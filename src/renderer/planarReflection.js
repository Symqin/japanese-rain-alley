import * as THREE from 'three';

const BLUR_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const BLUR_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D tInput;
uniform vec2 uDirection;
uniform vec2 uTexelSize;
varying vec2 vUv;

void main() {
  // 9-tap separable Gaussian blur in linear HDR space
  vec2 stepUv = uDirection * uTexelSize;
  vec3 sum = texture2D(tInput, vUv).rgb * 0.2270270270;
  sum += texture2D(tInput, clamp(vUv + stepUv * 1.3846153846, 0.001, 0.999)).rgb * 0.3162162162;
  sum += texture2D(tInput, clamp(vUv - stepUv * 1.3846153846, 0.001, 0.999)).rgb * 0.3162162162;
  sum += texture2D(tInput, clamp(vUv + stepUv * 3.2307692308, 0.001, 0.999)).rgb * 0.0702702703;
  sum += texture2D(tInput, clamp(vUv - stepUv * 3.2307692308, 0.001, 0.999)).rgb * 0.0702702703;
  gl_FragColor = vec4(sum, 1.0);
}
`;

/**
 * Real-time HDR planar reflection renderer for wet asphalt & puddles.
 * Renders the mirrored 3D scene across y = planeY with oblique near-plane clipping
 * into a HalfFloat HDR target, plus a separable-blurred copy for damp asphalt stretch.
 * Supports dynamic quality scaling, enable toggle, and stationary-camera frame skipping.
 */
export function createPlanarReflection(renderer, options = {}) {
  const planeY = options.planeY ?? 0.015;
  const clipBias = options.clipBias ?? 0.004;
  let scale = options.scale ?? 0.32;
  let maxDim = options.maxDim ?? 576;
  let enabled = options.enabled ?? true;
  let updateInterval = options.updateInterval ?? 1; // 1 = every frame when moving, 2 = alternate frames

  let lastViewW = 1280;
  let lastViewH = 720;

  const sizeVec = new THREE.Vector2();
  renderer.getDrawingBufferSize(sizeVec);
  if (sizeVec.x > 0 && sizeVec.y > 0) {
    lastViewW = sizeVec.x;
    lastViewH = sizeVec.y;
  }

  function computeTargetDims(w, h) {
    const rw = Math.max(192, Math.min(maxDim, Math.round(w * scale)));
    const rh = Math.max(128, Math.min(maxDim, Math.round(h * scale)));
    return { rw, rh };
  }

  let { rw, rh } = computeTargetDims(lastViewW, lastViewH);

  const rtOpts = {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false,
  };

  const blurRtOpts = {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    stencilBuffer: false,
  };

  const renderTarget = new THREE.WebGLRenderTarget(rw, rh, rtOpts);
  renderTarget.texture.generateMipmaps = false;

  const tempBlurTarget = new THREE.WebGLRenderTarget(
    Math.max(96, rw >> 1),
    Math.max(64, rh >> 1),
    blurRtOpts
  );
  tempBlurTarget.texture.generateMipmaps = false;

  const blurredTarget = new THREE.WebGLRenderTarget(
    Math.max(96, rw >> 1),
    Math.max(64, rh >> 1),
    blurRtOpts
  );
  blurredTarget.texture.generateMipmaps = false;

  const virtualCamera = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();

  // Fullscreen blur quad resources
  const blurScene = new THREE.Scene();
  const blurCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: BLUR_VERTEX,
    fragmentShader: BLUR_FRAGMENT,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tInput: { value: null },
      uDirection: { value: new THREE.Vector2(1, 0) },
      uTexelSize: { value: new THREE.Vector2(1 / (rw >> 1), 1 / (rh >> 1)) },
    },
  });
  const blurQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMat);
  blurScene.add(blurQuad);

  // Reusable math temporaries
  const normal = new THREE.Vector3(0, 1, 0);
  const reflectorPos = new THREE.Vector3(0, planeY, 0);
  const camWorldPos = new THREE.Vector3();
  const camQuat = new THREE.Quaternion();
  const prevCamPos = new THREE.Vector3(Infinity, Infinity, Infinity);
  const prevCamQuat = new THREE.Quaternion();
  const camForward = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const clipPlane = new THREE.Plane();
  const clipVec = new THREE.Vector4();
  const qVec = new THREE.Vector4();

  let frameCounter = 0;
  let forceNext = true;
  let lastCalls = 0;
  let lastTriangles = 0;

  function applyResize() {
    const dims = computeTargetDims(lastViewW, lastViewH);
    rw = dims.rw;
    rh = dims.rh;
    renderTarget.setSize(rw, rh);
    const bw = Math.max(96, rw >> 1);
    const bh = Math.max(64, rh >> 1);
    tempBlurTarget.setSize(bw, bh);
    blurredTarget.setSize(bw, bh);
    blurMat.uniforms.uTexelSize.value.set(1 / bw, 1 / bh);
    forceNext = true;
  }

  function setSize(w, h) {
    lastViewW = Math.max(320, w);
    lastViewH = Math.max(240, h);
    applyResize();
  }

  function configure(opts = {}) {
    let needResize = false;
    if (typeof opts.enabled === 'boolean') enabled = opts.enabled;
    if (typeof opts.scale === 'number' && opts.scale !== scale) {
      scale = opts.scale;
      needResize = true;
    }
    if (typeof opts.maxDim === 'number' && opts.maxDim !== maxDim) {
      maxDim = opts.maxDim;
      needResize = true;
    }
    if (typeof opts.updateInterval === 'number') {
      updateInterval = Math.max(1, opts.updateInterval);
    }
    if (needResize) applyResize();
    forceNext = true;
  }

  function isEnabled() {
    return enabled;
  }

  function update(scene, mainCamera, hiddenObjects = []) {
    if (!enabled) return;

    mainCamera.updateMatrixWorld();
    camWorldPos.setFromMatrixPosition(mainCamera.matrixWorld);

    // If camera is below reflection plane, skip rendering reflection
    if (camWorldPos.y <= planeY + 0.01) {
      return;
    }

    mainCamera.getWorldQuaternion(camQuat);

    // Check if camera is essentially stationary so we can skip redundant full-scene reflection passes
    const posMoved = camWorldPos.distanceToSquared(prevCamPos) > 1e-6;
    const rotMoved = 1.0 - Math.abs(camQuat.dot(prevCamQuat)) > 1e-6;
    const isMoving = posMoved || rotMoved;

    frameCounter++;
    const effectiveInterval = isMoving ? updateInterval : Math.max(3, updateInterval * 2);
    if (!forceNext && frameCounter % effectiveInterval !== 0) {
      lastCalls = 0;
      lastTriangles = 0;
      return;
    }
    forceNext = false;
    prevCamPos.copy(camWorldPos);
    prevCamQuat.copy(camQuat);

    camForward.set(0, 0, -1).applyQuaternion(camQuat);
    camUp.set(0, 1, 0).applyQuaternion(camQuat);

    // Mirror camera position, forward target, and up vector across horizontal plane y = planeY
    virtualCamera.position.set(
      camWorldPos.x,
      2.0 * planeY - camWorldPos.y,
      camWorldPos.z
    );
    lookTarget.set(
      camWorldPos.x + camForward.x,
      2.0 * planeY - (camWorldPos.y + camForward.y),
      camWorldPos.z + camForward.z
    );
    virtualCamera.up.set(camUp.x, -camUp.y, camUp.z);
    virtualCamera.fov = mainCamera.fov;
    virtualCamera.aspect = mainCamera.aspect;
    virtualCamera.near = mainCamera.near;
    virtualCamera.far = Math.min(mainCamera.far, 180);
    virtualCamera.lookAt(lookTarget);
    virtualCamera.updateMatrixWorld();
    virtualCamera.updateProjectionMatrix();

    textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);

    // Oblique near-plane clipping (Lengyel) so geometry below y = planeY never leaks into reflection
    clipPlane.setFromNormalAndCoplanarPoint(normal, reflectorPos);
    clipPlane.applyMatrix4(virtualCamera.matrixWorldInverse);

    clipVec.set(
      clipPlane.normal.x,
      clipPlane.normal.y,
      clipPlane.normal.z,
      clipPlane.constant + clipBias
    );

    const proj = virtualCamera.projectionMatrix;
    qVec.x = (Math.sign(clipVec.x) + proj.elements[8]) / proj.elements[0];
    qVec.y = (Math.sign(clipVec.y) + proj.elements[9]) / proj.elements[5];
    qVec.z = -1.0;
    qVec.w = (1.0 + proj.elements[10]) / proj.elements[14];

    const dotCQ = clipVec.dot(qVec);
    if (Math.abs(dotCQ) > 1e-4) {
      clipVec.multiplyScalar(2.0 / dotCQ);
      proj.elements[2] = clipVec.x;
      proj.elements[6] = clipVec.y;
      proj.elements[10] = clipVec.z + 1.0;
      proj.elements[14] = clipVec.w;
    }

    // Hide road/gutter geometry during reflection pass to prevent self-feedback & skip wasted draw calls
    const prevVisibility = [];
    for (let i = 0; i < hiddenObjects.length; i++) {
      const obj = hiddenObjects[i];
      prevVisibility.push(obj ? obj.visible : false);
      if (obj) obj.visible = false;
    }

    const prevTarget = renderer.getRenderTarget();
    const prevXr = renderer.xr.enabled;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;

    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;

    // 1) Render sharp HDR reflection
    renderer.setRenderTarget(renderTarget);
    renderer.clear();
    renderer.render(scene, virtualCamera);
    lastCalls = renderer.info.render.calls;
    lastTriangles = renderer.info.render.triangles;

    // 2) Separable Gaussian blur pass (slightly stronger vertically for wet asphalt streak stretch)
    blurMat.uniforms.tInput.value = renderTarget.texture;
    blurMat.uniforms.uDirection.value.set(1.3, 0.0);
    renderer.setRenderTarget(tempBlurTarget);
    renderer.render(blurScene, blurCam);

    blurMat.uniforms.tInput.value = tempBlurTarget.texture;
    blurMat.uniforms.uDirection.value.set(0.0, 2.2);
    renderer.setRenderTarget(blurredTarget);
    renderer.render(blurScene, blurCam);

    // Restore renderer & object state
    renderer.setRenderTarget(prevTarget);
    renderer.xr.enabled = prevXr;
    renderer.shadowMap.autoUpdate = prevShadowAuto;

    for (let i = 0; i < hiddenObjects.length; i++) {
      if (hiddenObjects[i]) hiddenObjects[i].visible = prevVisibility[i];
    }
  }

  function dispose() {
    renderTarget.dispose();
    tempBlurTarget.dispose();
    blurredTarget.dispose();
    blurQuad.geometry.dispose();
    blurMat.dispose();
  }

  function getStats() {
    return { calls: lastCalls, triangles: lastTriangles };
  }

  return {
    renderTarget,
    blurredTarget,
    textureMatrix,
    update,
    setSize,
    configure,
    isEnabled,
    getStats,
    dispose,
  };
}
