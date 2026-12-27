import * as THREE from 'three';
import {
  getRoadFrame,
  roadToWorld,
  getRoadHeight,
  CAR_S,
} from '../roadPath.js';

const HEADLIGHT_BEAM_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;
void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mvPos.xyz;
  vNormalView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPos;
}
`;

const HEADLIGHT_BEAM_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;

void main() {
  // Cone UV: vUv.y goes 1 at tip (lamp) down to 0 at wide end
  float along = smoothstep(0.0, 0.85, vUv.y);
  float nearLampFade = smoothstep(1.0, 0.92, vUv.y);
  vec3 viewDir = normalize(vViewPos);
  float edgeSoft = pow(abs(dot(normalize(vNormalView), viewDir)), 1.65);
  float alpha = along * along * nearLampFade * edgeSoft * uOpacity;
  gl_FragColor = vec4(uColor * alpha * 1.4, alpha);
}
`;

/**
 * Create a detailed Japanese compact sedan idling at the curve end of the alley,
 * facing back toward the approaching viewer with glowing HDR halogen headlights,
 * volumetric light beams, and forward spotlights reflecting down the wet asphalt!
 */
export function createDistantCar(textures = {}, options = {}) {
  const group = new THREE.Group();
  group.name = options.name || 'distantCar';

  if (options.position) {
    group.position.copy(options.position);
    group.rotation.y = options.yaw || 0;
  } else {
    const carOffset = 0.56; // Parked slightly right so player can walk past to North Boulevard!
    const frame = getRoadFrame(CAR_S);
    const roadY = getRoadHeight(carOffset);
    const carPos = roadToWorld(CAR_S, carOffset, roadY);

    // Car local space: +Z faces FRONT (toward approaching player = -frame.tangent), +Y is UP
    const forwardToViewer = frame.tangent.clone().negate();
    const carYaw = Math.atan2(forwardToViewer.x, forwardToViewer.z);

    group.position.copy(carPos);
    group.rotation.y = carYaw;
  }

  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  // Materials (Standard PBR instead of Physical clearcoat to avoid extra heavy uber-shader)
  const paintMat = new THREE.MeshStandardMaterial({
    color: options.paintColor ?? 0x5c6470,
    metalness: 0.82,
    roughness: 0.18,
    envMapIntensity: 1.25,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0a101a,
    metalness: 0.20,
    roughness: 0.06,
    envMapIntensity: 1.4,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.62,
    metalness: 0.22,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xbac4d0,
    roughness: 0.18,
    metalness: 0.90,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0e1014,
    roughness: 0.88,
    metalness: 0.04,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff2d2,
    emissive: new THREE.Color(0xffdc96),
    emissiveIntensity: 14.0,
    roughness: 0.14,
  });

  const amberAccentMat = new THREE.MeshStandardMaterial({
    color: 0xff9a22,
    emissive: new THREE.Color(0xff7d12),
    emissiveIntensity: 5.5,
    roughness: 0.2,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x881414,
    emissive: new THREE.Color(0xff2218),
    emissiveIntensity: 6.0,
    roughness: 0.22,
  });

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xd8dcd6,
    emissive: new THREE.Color(0xffeed0),
    emissiveIntensity: 0.45,
    roughness: 0.50,
  });

  // Dimensions: compact Japanese sedan/hatchback (Honda Fit / Toyota Corolla scale)
  // W = 1.68m, L = 4.18m, H = 1.48m, wheelR = 0.29m
  const wheelR = 0.29;

  // 0. Dark grounded undercarriage & subtle contact shadow plane right beneath car
  const underbody = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 0.16, 3.78),
    trimMat
  );
  underbody.position.set(0, 0.24, 0.0);
  bodyGroup.add(underbody);

  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.05, 4.45),
    new THREE.MeshBasicMaterial({
      color: 0x020306,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  contactShadow.rotation.x = -Math.PI * 0.5;
  contactShadow.position.set(0, 0.018, 0.0);
  group.add(contactShadow);

  // 1. Lower sculpted chassis body (z from -2.06 to +2.08)
  const lowerBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.66, 0.52, 4.02),
    paintMat
  );
  lowerBody.position.set(0, 0.56, 0.0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  bodyGroup.add(lowerBody);

  // Sloped front hood wedge
  const hood = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 0.17, 1.24),
    paintMat
  );
  hood.position.set(0, 0.82, 1.30);
  hood.rotation.x = 0.14;
  hood.castShadow = true;
  bodyGroup.add(hood);

  // Front & rear bumpers
  const frontBumper = new THREE.Mesh(
    new THREE.BoxGeometry(1.66, 0.30, 0.20),
    paintMat
  );
  frontBumper.position.set(0, 0.38, 2.04);
  bodyGroup.add(frontBumper);

  const lowerGrille = new THREE.Mesh(
    new THREE.BoxGeometry(1.22, 0.15, 0.08),
    trimMat
  );
  lowerGrille.position.set(0, 0.31, 2.12);
  bodyGroup.add(lowerGrille);

  const upperGrille = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.16, 0.07),
    trimMat
  );
  upperGrille.position.set(0, 0.62, 2.06);
  bodyGroup.add(upperGrille);

  const chromeBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.032, 0.04),
    chromeMat
  );
  chromeBar.position.set(0, 0.67, 2.085);
  bodyGroup.add(chromeBar);

  const rearBumper = new THREE.Mesh(
    new THREE.BoxGeometry(1.66, 0.32, 0.20),
    paintMat
  );
  rearBumper.position.set(0, 0.40, -2.02);
  bodyGroup.add(rearBumper);

  // 2. Cabin greenhouse (tapered roof & sloped front/rear windshields)
  const cabinRoof = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 0.09, 1.76),
    paintMat
  );
  cabinRoof.position.set(0, 1.39, -0.22);
  cabinRoof.castShadow = true;
  bodyGroup.add(cabinRoof);

  // Side glass & greenhouse core
  const cabinGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.38, 0.50, 1.84),
    glassMat
  );
  cabinGlass.position.set(0, 1.09, -0.22);
  bodyGroup.add(cabinGlass);

  // Sloped front windshield
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(1.34, 0.60, 0.06),
    glassMat
  );
  windshield.position.set(0, 1.09, 0.84);
  windshield.rotation.x = -0.68;
  bodyGroup.add(windshield);

  // A-pillars flanking windshield
  for (const sx of [-1, 1]) {
    const aPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.64, 0.08),
      paintMat
    );
    aPillar.position.set(sx * 0.67, 1.10, 0.84);
    aPillar.rotation.x = -0.68;
    bodyGroup.add(aPillar);

    // Side mirrors
    const mirror = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.10, 0.11),
      paintMat
    );
    mirror.position.set(sx * 0.88, 0.89, 0.64);
    bodyGroup.add(mirror);
  }

  // Sloped rear window
  const rearGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 0.54, 0.06),
    glassMat
  );
  rearGlass.position.set(0, 1.11, -1.32);
  rearGlass.rotation.x = 0.62;
  bodyGroup.add(rearGlass);

  // Japanese front & rear license plates
  const frontPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.33, 0.165, 0.02),
    plateMat
  );
  frontPlate.position.set(0, 0.42, 2.155);
  bodyGroup.add(frontPlate);

  const rearPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.33, 0.165, 0.02),
    plateMat
  );
  rearPlate.position.set(0, 0.56, -2.12);
  bodyGroup.add(rearPlate);

  // 3. Four grounded wheels (touching y = 0 cleanly!)
  const wheelPositions = [
    [-0.78, wheelR, 1.24],
    [0.78, wheelR, 1.24],
    [-0.78, wheelR, -1.24],
    [0.78, wheelR, -1.24],
  ];
  for (const [wx, wy, wz] of wheelPositions) {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wy, wz);

    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelR, wheelR, 0.21, 18),
      tireMat
    );
    tire.rotation.z = Math.PI * 0.5;
    tire.castShadow = true;
    group.add(wGroup);
    wGroup.add(tire);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelR * 0.58, wheelR * 0.58, 0.22, 12),
      chromeMat
    );
    rim.rotation.z = Math.PI * 0.5;
    wGroup.add(rim);
  }

  // 4. Glowing HDR Headlights + Crisp Glare Sprites + Volumetric Beams + SpotLights
  const headLights = [];

  const beamMat = new THREE.ShaderMaterial({
    vertexShader: HEADLIGHT_BEAM_VERT,
    fragmentShader: HEADLIGHT_BEAM_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0xffe0a6) },
      uOpacity: { value: 0.12 },
    },
  });

  const beamGeo = new THREE.ConeGeometry(1.55, 11.5, 18, 1, true);
  beamGeo.translate(0, -11.5 * 0.5, 0);
  beamGeo.rotateX(-Math.PI * 0.5);

  const spriteMat = new THREE.SpriteMaterial({
    map: textures.glowSprite || null,
    color: new THREE.Color(0xffd896),
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const halos = [];
  const beams = [];

  for (const sx of [-1, 1]) {
    const lx = sx * 0.61;
    const ly = 0.62;
    const lz = 2.04;

    // Bright halogen headlight lens
    const lens = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.12, 0.08),
      headlightMat
    );
    lens.position.set(lx, ly, lz);
    lens.rotation.y = sx * 0.16;
    bodyGroup.add(lens);

    // Subtle amber outer corner parking marker
    const marker = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.10, 0.08),
      amberAccentMat
    );
    marker.position.set(sx * 0.77, ly, lz - 0.04);
    bodyGroup.add(marker);

    // Tight crisp optical halo sprite (keeps left & right headlights cleanly separated!)
    const halo = new THREE.Sprite(spriteMat);
    halo.position.set(lx, ly, lz + 0.09);
    halo.scale.set(0.68, 0.54, 1.0);
    bodyGroup.add(halo);
    halos.push(halo);

    // Volumetric translucent light beam cone cutting through damp twilight air
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(lx, ly, lz + 0.05);
    beam.rotation.x = 0.06;
    beam.rotation.y = sx * 0.04;
    bodyGroup.add(beam);
    beams.push(beam);

    // Red rear taillight
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.14, 0.06),
      taillightMat
    );
    tail.position.set(sx * 0.64, 0.74, -2.02);
    bodyGroup.add(tail);
  }

  // Register car headlight glow into dynamic LightPool if provided, else use a single SpotLight
  if (options.lightPool) {
    group.updateMatrixWorld(true);
    const beamWorld = new THREE.Vector3(0, 0.72, 4.2).applyMatrix4(group.matrixWorld);
    options.lightPool.registerLight({
      position: beamWorld,
      color: 0xffe2ae,
      intensity: 20,
      distance: 22,
      decay: 1.75,
      nightOnly: true,
    });
  } else {
    const headSpot = new THREE.SpotLight(0xffe2ae, 68, 38, 0.54, 0.72, 1.7);
    headSpot.position.set(0, 0.64, 2.25);
    headSpot.target.position.set(0, 0.08, 17.5);
    headSpot.castShadow = false;
    bodyGroup.add(headSpot);
    bodyGroup.add(headSpot.target);
    headLights.push(headSpot);
  }

  function setNightFactor(nightFactor) {
    const f = Math.max(0, nightFactor);
    headlightMat.emissiveIntensity = 14.0 * f;
    amberAccentMat.emissiveIntensity = 5.5 * f;
    taillightMat.emissiveIntensity = 6.0 * f;
    plateMat.emissiveIntensity = 0.45 * f;
    beamMat.uniforms.uOpacity.value = 0.11 * Math.min(1.25, f);
    const show = f > 0.12;
    for (const h of halos) h.visible = show;
    for (const b of beams) b.visible = show;
    for (const l of headLights) l.intensity = 68 * f;
  }

  function update() {
    // Keep headlights & SpotLight rock-steady so wet road reflections never jitter/flicker
  }

  return { group, headLights, setNightFactor, update };
}
