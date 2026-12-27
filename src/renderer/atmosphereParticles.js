import * as THREE from 'three';
import { createRng } from '../roadPath.js';

const RAIN_VERT = /* glsl */ `
attribute vec3 aSeed;
attribute float aSpeed;
uniform float uTime;
uniform vec3 uCameraPos;
uniform vec3 uBoxSize;
uniform float uStreakScale;
varying float vAlpha;

void main() {
  // Wrap particle seamlessly inside a 3D box centered around the camera (zero CPU work!)
  vec3 pos = aSeed;
  pos.y -= uTime * aSpeed;
  pos.x += sin(uTime * 0.7 + aSeed.z * 0.5) * 0.45 + uTime * 0.35;

  vec3 rel = pos - uCameraPos;
  rel = mod(rel + uBoxSize * 0.5, uBoxSize) - uBoxSize * 0.5;
  vec3 worldCenter = uCameraPos + rel;

  // Keep rain strictly above ground y = 0.05
  float groundMask = smoothstep(0.05, 0.65, worldCenter.y);
  float distFade = 1.0 - smoothstep(12.0, 26.0, length(rel.xz));
  float nearFade = smoothstep(0.6, 1.8, length(rel));
  vAlpha = groundMask * distFade * nearFade;

  // Billboard thin raindrop streak facing camera horizontally while slanted slightly in wind
  vec3 toCam = normalize(vec3(uCameraPos.x - worldCenter.x, 0.0, uCameraPos.z - worldCenter.z) + vec3(0.0001));
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
  vec3 up = normalize(vec3(0.05, 1.0, 0.02));

  vec3 worldPos = worldCenter
    + right * (position.x * 0.011)
    + up * (position.y * 0.38 * uStreakScale);

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const RAIN_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;

void main() {
  float a = vAlpha * uOpacity;
  if (a < 0.005) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

const PETAL_VERT = /* glsl */ `
attribute vec3 aSeed;
attribute vec3 aPhase;
uniform float uTime;
uniform vec3 uCameraPos;
uniform vec3 uBoxSize;
uniform float uSizeScale;
uniform float uFallSpeed;
uniform float uDriftSpeed;
varying vec2 vUv;
varying float vAlpha;
varying float vShimmer;

void main() {
  vUv = uv;

  // Organic swirling wind motion in 3D wrapped continuously around camera
  float t = uTime;
  vec3 pos = aSeed;
  pos.y -= t * (uFallSpeed * (0.65 + aPhase.x * 0.7));
  pos.x += t * uDriftSpeed + sin(t * (0.8 + aPhase.y * 0.6) + aPhase.z * 6.2831) * 1.4;
  pos.z += cos(t * (0.7 + aPhase.x * 0.5) + aPhase.y * 6.2831) * 1.1;

  vec3 rel = pos - uCameraPos;
  rel = mod(rel + uBoxSize * 0.5, uBoxSize) - uBoxSize * 0.5;
  vec3 worldCenter = uCameraPos + rel;

  float groundMask = smoothstep(0.15, 1.1, worldCenter.y);
  float distFade = 1.0 - smoothstep(14.0, 28.0, length(rel.xz));
  float nearFade = smoothstep(0.7, 2.0, length(rel));
  vAlpha = groundMask * distFade * nearFade;
  vShimmer = 0.55 + 0.45 * sin(t * (2.2 + aPhase.x * 2.5) + aPhase.z * 12.0);

  // Tumbling flutter orientation
  float ang = t * (1.8 + aPhase.y * 1.6) + aPhase.z * 6.2831;
  float ca = cos(ang);
  float sa = sin(ang);
  vec2 rotPos = vec2(position.x * ca - position.y * sa, position.x * sa + position.y * ca);
  float size = (0.042 + aPhase.x * 0.036) * uSizeScale;

  // Camera-facing flutter billboard
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 worldPos = worldCenter + (camRight * rotPos.x + camUp * rotPos.y) * size;

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const PETAL_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uOpacity;
uniform float uGlowMode; // 0.0 = soft sakura petal shape, 1.0 = warm glowing firefly/mist mote
varying vec2 vUv;
varying float vAlpha;
varying float vShimmer;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);

  float shape;
  if (uGlowMode > 0.5) {
    // Soft glowing firefly / lantern mote orb
    shape = exp(-r * r * 5.2);
  } else {
    // Tapered organic sakura petal silhouette
    vec2 sp = vec2(p.x * 1.35, p.y);
    float d = length(sp);
    float notch = smoothstep(0.0, 0.35, abs(p.x) + (0.65 - p.y));
    shape = smoothstep(0.95, 0.35, d) * notch;
  }

  float a = shape * vAlpha * uOpacity * (uGlowMode > 0.5 ? vShimmer : 1.0);
  if (a < 0.01) discard;

  vec3 col = mix(uColorA, uColorB, vShimmer);
  if (uGlowMode > 0.5) {
    col *= 2.2; // HDR glow for bloom!
  }
  gl_FragColor = vec4(col, a);
}
`;

/**
 * Lightweight 2-draw-call GPU atmospheric particle system wrapping smoothly around
 * the camera across the entire Japanese town:
 * - Fine post-rain drizzle / rain streaks (Senja, Malam, subtle Pagi mist)
 * - Swirling Sakura petals (Pagi, Siang, Senja) that transform into warm glowing
 *   fireflies / lantern dust motes at night (Malam)!
 */
export function createAtmosphereParticles(scene) {
  const group = new THREE.Group();
  group.name = 'atmosphereParticles';
  const rng = createRng(5521);

  // 1) Instanced thin rain / post-rain drizzle streaks (1 draw call!)
  const rainCount = 900;
  const rainBase = new THREE.PlaneGeometry(1, 1);
  const rainGeo = new THREE.InstancedBufferGeometry();
  rainGeo.index = rainBase.index;
  rainGeo.attributes.position = rainBase.attributes.position;

  const rainSeeds = new Float32Array(rainCount * 3);
  const rainSpeeds = new Float32Array(rainCount);
  const rainBox = new THREE.Vector3(38, 16, 38);

  for (let i = 0; i < rainCount; i++) {
    rainSeeds[i * 3 + 0] = (rng() - 0.5) * rainBox.x;
    rainSeeds[i * 3 + 1] = rng() * rainBox.y;
    rainSeeds[i * 3 + 2] = (rng() - 0.5) * rainBox.z;
    rainSpeeds[i] = 6.5 + rng() * 4.5;
  }
  rainGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(rainSeeds, 3));
  rainGeo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(rainSpeeds, 1));
  rainGeo.instanceCount = rainCount;

  const rainMat = new THREE.ShaderMaterial({
    vertexShader: RAIN_VERT,
    fragmentShader: RAIN_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uCameraPos: { value: new THREE.Vector3() },
      uBoxSize: { value: rainBox },
      uStreakScale: { value: 1.0 },
      uColor: { value: new THREE.Color(0x9ab8e8) },
      uOpacity: { value: 0.22 },
    },
  });

  const rainMesh = new THREE.Mesh(rainGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 25;
  group.add(rainMesh);

  // 2) Instanced swirling Sakura petals / glowing night fireflies & lantern motes (1 draw call!)
  const petalCount = 420;
  const petalBase = new THREE.PlaneGeometry(1, 1);
  const petalGeo = new THREE.InstancedBufferGeometry();
  petalGeo.index = petalBase.index;
  petalGeo.attributes.position = petalBase.attributes.position;
  petalGeo.attributes.uv = petalBase.attributes.uv;

  const petalSeeds = new Float32Array(petalCount * 3);
  const petalPhases = new Float32Array(petalCount * 3);
  const petalBox = new THREE.Vector3(42, 13, 42);

  for (let i = 0; i < petalCount; i++) {
    petalSeeds[i * 3 + 0] = (rng() - 0.5) * petalBox.x;
    petalSeeds[i * 3 + 1] = rng() * petalBox.y;
    petalSeeds[i * 3 + 2] = (rng() - 0.5) * petalBox.z;
    petalPhases[i * 3 + 0] = rng();
    petalPhases[i * 3 + 1] = rng();
    petalPhases[i * 3 + 2] = rng();
  }
  petalGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(petalSeeds, 3));
  petalGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(petalPhases, 3));
  petalGeo.instanceCount = petalCount;

  const petalMat = new THREE.ShaderMaterial({
    vertexShader: PETAL_VERT,
    fragmentShader: PETAL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCameraPos: { value: new THREE.Vector3() },
      uBoxSize: { value: petalBox },
      uSizeScale: { value: 1.0 },
      uFallSpeed: { value: 0.52 },
      uDriftSpeed: { value: 0.42 },
      uColorA: { value: new THREE.Color(0xffb7ce) },
      uColorB: { value: new THREE.Color(0xffe2ec) },
      uOpacity: { value: 0.85 },
      uGlowMode: { value: 0.0 },
    },
  });

  const petalMesh = new THREE.Mesh(petalGeo, petalMat);
  petalMesh.frustumCulled = false;
  petalMesh.renderOrder = 26;
  group.add(petalMesh);

  scene.add(group);

  function setTimeOfDay(key) {
    if (key === 'pagi') {
      // Crisp sunlit morning: delicate mist drizzle + drifting soft pink sakura petals!
      rainMat.uniforms.uColor.value.setHex(0xffe6cc);
      rainMat.uniforms.uOpacity.value = 0.08;
      rainMat.uniforms.uStreakScale.value = 0.7;

      petalMat.blending = THREE.NormalBlending;
      petalMat.uniforms.uGlowMode.value = 0.0;
      petalMat.uniforms.uColorA.value.setHex(0xffb4ca);
      petalMat.uniforms.uColorB.value.setHex(0xfff0f4);
      petalMat.uniforms.uSizeScale.value = 1.25;
      petalMat.uniforms.uFallSpeed.value = 0.50;
      petalMat.uniforms.uDriftSpeed.value = 0.55;
      petalMat.uniforms.uOpacity.value = 0.90;
    } else if (key === 'siang') {
      // Clear breezy summer day: zero rain, lively floating sakura petals in sunlight!
      rainMat.uniforms.uOpacity.value = 0.0;

      petalMat.blending = THREE.NormalBlending;
      petalMat.uniforms.uGlowMode.value = 0.0;
      petalMat.uniforms.uColorA.value.setHex(0xff9eb9);
      petalMat.uniforms.uColorB.value.setHex(0xffe8ef);
      petalMat.uniforms.uSizeScale.value = 1.35;
      petalMat.uniforms.uFallSpeed.value = 0.56;
      petalMat.uniforms.uDriftSpeed.value = 0.68;
      petalMat.uniforms.uOpacity.value = 0.92;
    } else if (key === 'malam') {
      // Moody rainy Tokyo night: visible shimmering night rain + warm glowing fireflies & lantern motes!
      rainMat.uniforms.uColor.value.setHex(0x88b2f2);
      rainMat.uniforms.uOpacity.value = 0.30;
      rainMat.uniforms.uStreakScale.value = 1.25;

      petalMat.blending = THREE.AdditiveBlending;
      petalMat.uniforms.uGlowMode.value = 1.0;
      petalMat.uniforms.uColorA.value.setHex(0xffb44c);
      petalMat.uniforms.uColorB.value.setHex(0xffe89e);
      petalMat.uniforms.uSizeScale.value = 1.65;
      petalMat.uniforms.uFallSpeed.value = -0.14; // Gently rising warm firefly motes!
      petalMat.uniforms.uDriftSpeed.value = 0.22;
      petalMat.uniforms.uOpacity.value = 0.78;
    } else {
      // Senja (Twilight): fine post-rain drizzle + warm sunset-lit floating sakura petals!
      rainMat.uniforms.uColor.value.setHex(0xdcb4d8);
      rainMat.uniforms.uOpacity.value = 0.18;
      rainMat.uniforms.uStreakScale.value = 1.0;

      petalMat.blending = THREE.NormalBlending;
      petalMat.uniforms.uGlowMode.value = 0.0;
      petalMat.uniforms.uColorA.value.setHex(0xff9bb4);
      petalMat.uniforms.uColorB.value.setHex(0xffd2be);
      petalMat.uniforms.uSizeScale.value = 1.25;
      petalMat.uniforms.uFallSpeed.value = 0.48;
      petalMat.uniforms.uDriftSpeed.value = 0.45;
      petalMat.uniforms.uOpacity.value = 0.85;
    }
    petalMat.needsUpdate = true;
  }

  function update(time, cameraPos) {
    rainMat.uniforms.uTime.value = time;
    rainMat.uniforms.uCameraPos.value.copy(cameraPos);
    petalMat.uniforms.uTime.value = time;
    petalMat.uniforms.uCameraPos.value.copy(cameraPos);
  }

  return { group, setTimeOfDay, update };
}
