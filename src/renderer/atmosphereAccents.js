import * as THREE from 'three';
import { roadToWorld, createRng } from '../roadPath.js';
import {
  CROSS_SOUTH_Z,
  CROSS_NORTH_Z,
  WEST_LANE_X,
  EAST_AVE_X,
  CANAL_Z,
  BRIDGE_X,
} from '../townMap.js';

// =============================================================================
// 1. VOLUMETRIC STREETLAMP LIGHT CONES (Instanced, Soft Fresnel, Additive)
// =============================================================================

const CONE_VERT = /* glsl */ `
attribute vec3 aPos;
attribute vec3 aScale;   // x = bottomRadius, y = height, z = intensityBoost
attribute vec3 aColor;
attribute float aPhase;

uniform float uTime;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vColor;
varying float vT;        // 0.0 at lamp apex -> 1.0 at ground
varying float vBoost;
varying float vPhase;

void main() {
  // Base cylinder spans y in [-1.0, 0.0] with top radius ~0.16 and bottom radius 1.0
  vT = clamp(-position.y, 0.0, 1.0);
  vColor = aColor;
  vBoost = aScale.z;
  vPhase = aPhase;

  // Ultra-gentle humid-air sway near bottom of beam
  float sway = sin(uTime * 0.55 + aPhase) * 0.045 * vT * vT;
  float swayZ = cos(uTime * 0.48 + aPhase * 1.3) * 0.035 * vT * vT;

  vec3 localPos = vec3(
    position.x * aScale.x + sway,
    position.y * aScale.y,
    position.z * aScale.x + swayZ
  );

  // Exact inverse-transpose normal for smooth Fresnel silhouette edge fade
  vec3 scaledNorm = normalize(vec3(
    normal.x / max(aScale.x, 0.05),
    normal.y / max(aScale.y, 0.05),
    normal.z / max(aScale.x, 0.05)
  ));

  vec4 wp = modelMatrix * vec4(aPos + localPos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * scaledNorm);

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const CONE_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uOpacity;
uniform vec3 uTint;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vColor;
varying float vT;
varying float vBoost;
varying float vPhase;

void main() {
  if (uOpacity <= 0.001) discard;

  vec3 toCam = cameraPosition - vWorldPos;
  float distToCam = length(toCam);
  vec3 viewDir = toCam / max(distToCam, 0.0001);

  // Soft Fresnel edge falloff — eliminates hard cone borders completely
  float ndotv = abs(dot(normalize(vWorldNormal), viewDir));
  float fresnel = pow(ndotv, 1.95);

  // Vertical beam profile: gentle hood neck fade + natural inverse falloff + soft ground dissolve
  float neckFade = smoothstep(0.0, 0.13, vT);
  float verticalDecay = pow(1.0 - vT, 1.65);
  float groundFeather = smoothstep(1.0, 0.78, vT);
  float coreHotspot = exp(-vT * 5.2) * 0.38;

  // Camera near-fade (no harsh pop when walking under a lamp) + far distance fade
  float nearFade = smoothstep(0.55, 2.35, distToCam);
  float farFade = 1.0 - smoothstep(46.0, 88.0, distToCam);

  // Subtle drifting rain-mist turbulence catching light inside the cone
  float mist1 = sin(vWorldPos.y * 2.4 + uTime * 0.95 + vPhase + vWorldPos.x * 0.9);
  float mist2 = cos(vWorldPos.x * 1.7 - vWorldPos.z * 1.5 - uTime * 0.72 + vPhase * 1.7);
  float mistMod = 0.86 + 0.14 * (mist1 * 0.55 + mist2 * 0.45);

  float alpha = fresnel * neckFade * (verticalDecay * groundFeather + coreHotspot * fresnel)
    * nearFade * farFade * mistMod * uOpacity * vBoost;

  if (alpha < 0.002) discard;

  // Warmer brighter core near the bulb, softer deeper hue toward the street
  vec3 warmCore = mix(vColor, vec3(1.0, 0.92, 0.78), exp(-vT * 4.5) * 0.35);
  vec3 finalCol = warmCore * uTint;

  // Keep additive output strictly restrained so HDR bloom stays silky & never blows out
  gl_FragColor = vec4(finalCol, alpha);
}
`;

// =============================================================================
// 2. SOFT GROUND CONTACT LIGHT-POOL GLOWS (Instanced, Wet Puddle Sheen Rings)
// =============================================================================

const POOL_VERT = /* glsl */ `
attribute vec3 aPos;
attribute vec3 aScale;   // x = radiusX, y = radiusZ, z = intensityBoost
attribute vec3 aColor;
attribute vec2 aStyle;   // x = sheenRingStrength, y = phase

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vColor;
varying float vBoost;
varying float vRingStrength;
varying float vPhase;

void main() {
  vUv = uv;
  vColor = aColor;
  vBoost = aScale.z;
  vRingStrength = aStyle.x;
  vPhase = aStyle.y;

  // Base plane lies flat on XZ spanning [-1, 1] with +Y normal
  vec3 localPos = vec3(position.x * aScale.x, 0.0, position.z * aScale.y);
  vec4 wp = modelMatrix * vec4(aPos + localPos, 1.0);
  vWorldPos = wp.xyz;

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const POOL_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uOpacity;
uniform float uRippleStrength;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vColor;
varying float vBoost;
varying float vRingStrength;
varying float vPhase;

void main() {
  // Automatically skip during underwater/planar-reflection mirrored camera pass
  if (uOpacity <= 0.001 || cameraPosition.y < 0.035) discard;

  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r >= 1.0) discard;

  vec3 toCam = cameraPosition - vWorldPos;
  float distToCam = length(toCam);
  vec3 viewDir = toCam / max(distToCam, 0.0001);

  // Grazing Fresnel boost: wet Japanese asphalt reflects light pools more vividly at shallow angles
  float ndotv = clamp(viewDir.y, 0.0, 1.0);
  float fresnelBoost = mix(0.68, 1.28, pow(1.0 - ndotv, 2.0));

  // Soft Gaussian contact center + subtle wet puddle sheen ring
  float centerPool = exp(-r * r * 3.85);
  float sheenRing = exp(-pow((r - 0.56) * 4.6, 2.0)) * 0.42 * vRingStrength;
  float outerHalo = exp(-r * r * 1.45) * 0.24;

  // Organic wet-asphalt puddle breakup (avoids stamped geometric circles)
  vec2 wp = vWorldPos.xz;
  float puddleNoise =
    0.52 * sin(wp.x * 1.45 + wp.y * 1.15 + vPhase) +
    0.32 * cos(wp.x * 2.85 - wp.y * 2.35 - vPhase * 0.7) +
    0.16 * sin(wp.x * 5.2 + wp.y * 4.4);
  float wetMask = 0.72 + 0.28 * puddleNoise;

  // Subtle concentric raindrop shimmer across puddle sheen ring
  float ripple = 0.5 + 0.5 * sin(r * 18.0 - uTime * 2.4 + vPhase * 3.0);
  float rippleBoost = mix(1.0, 0.88 + 0.24 * ripple, uRippleStrength * smoothstep(0.15, 0.75, r));

  // Soft edge feather so quad edges are 100% invisible
  float edgeFade = smoothstep(1.0, 0.28, r);
  float farFade = 1.0 - smoothstep(42.0, 82.0, distToCam);

  float shape = (centerPool + sheenRing * rippleBoost + outerHalo) * wetMask * edgeFade;
  float alpha = shape * fresnelBoost * farFade * uOpacity * vBoost;

  if (alpha < 0.002) discard;

  vec3 col = mix(vColor, vColor * 1.18 + vec3(0.06, 0.05, 0.03), centerPool * 0.45);
  gl_FragColor = vec4(col, alpha);
}
`;

// =============================================================================
// 3. LOW DRIFTING HORI CANAL MIST RIBBONS (Instanced, Soft Layered Vapor)
// =============================================================================

const MIST_VERT = /* glsl */ `
attribute vec3 aPos;     // base x, y, z along canal
attribute vec3 aScale;   // x = lengthX, y = widthZ, z = tiltRad
attribute vec3 aMotion;  // x = driftSpeed, y = phase, z = opacityWeight

uniform float uTime;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vEdgeFade;
varying float vWeight;
varying float vPhase;

void main() {
  vUv = uv;
  vWeight = aMotion.z;
  vPhase = aMotion.y;

  // Seamlessly wrap continuous gentle downstream drift along Hori Canal (x in [-52, 54])
  float span = 106.0;
  float minX = -52.0;
  float driftedX = mod(aPos.x - minX + uTime * aMotion.x, span) + minX;

  // Fade ribbon smoothly as it approaches either wrap boundary
  vEdgeFade = smoothstep(minX, minX + 9.0, driftedX) * smoothstep(minX + span, minX + span - 9.0, driftedX);

  // Subtle bridge clearance dip so mist gracefully flows beneath the arched stone bridge (BRIDGE_X = -14)
  float dxBridge = abs(driftedX - (-14.0));
  float underBridgeDip = smoothstep(5.5, 1.8, dxBridge) * 0.16;

  // Organic ribbon undulation along length & gentle cross-canal breathing
  float waveY =
    sin(position.x * 5.2 + uTime * 0.55 + aMotion.y) * 0.055 +
    cos(position.x * 2.8 - uTime * 0.38 + aMotion.y * 1.7) * 0.035;
  float swayZ = sin(uTime * 0.30 + aMotion.y) * 0.22;

  float lx = position.x * aScale.x;
  float lz = position.z * aScale.y;
  float ct = cos(aScale.z);
  float st = sin(aScale.z);

  // Gently tilt ribbon around X so mist has soft vertical volume from pedestrian eye level
  vec3 localPos = vec3(
    lx,
    waveY + lz * st,
    lz * ct + swayZ
  );
  vec3 localNorm = normalize(vec3(0.0, ct, -st));

  vec3 center = vec3(driftedX, clamp(aPos.y - underBridgeDip, -0.40, 0.25), aPos.z);
  vec4 wp = modelMatrix * vec4(center + localPos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * localNorm);

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const MIST_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uOpacity;
uniform vec3 uColorCool;
uniform vec3 uColorWarm;
uniform float uLanternScatter;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vEdgeFade;
varying float vWeight;
varying float vPhase;

float mistNoise(vec2 p) {
  float n1 = sin(p.x * 1.35 + sin(p.y * 1.9 + uTime * 0.22)) * 0.5 + 0.5;
  float n2 = cos(p.x * 2.7 - p.y * 2.4 - uTime * 0.31) * 0.5 + 0.5;
  float n3 = sin(p.x * 5.1 + p.y * 3.8 + uTime * 0.44) * 0.5 + 0.5;
  return n1 * 0.50 + n2 * 0.32 + n3 * 0.18;
}

void main() {
  if (uOpacity <= 0.001) discard;

  vec2 centered = vUv * 2.0 - 1.0;
  float ellip = dot(centered, centered);
  if (ellip >= 1.0) discard;

  vec3 toCam = cameraPosition - vWorldPos;
  float distToCam = length(toCam);
  vec3 viewDir = toCam / max(distToCam, 0.0001);

  // Soft Fresnel grazing attenuation so tilted mist ribbons never show razor-sharp edges
  float ndotv = abs(dot(normalize(vWorldNormal), viewDir));
  float softAngle = smoothstep(0.03, 0.34, ndotv);

  // Smooth elliptical ribbon feathering
  float maskX = smoothstep(1.0, 0.15, abs(centered.x));
  float maskZ = smoothstep(1.0, 0.12, abs(centered.y));
  float ovalMask = pow(1.0 - ellip, 1.35) * maskX * maskZ;

  // Flowing multi-octave silky vapor filaments
  vec2 flowUv = vec2(vWorldPos.x * 0.24 - uTime * 0.08, vWorldPos.z * 0.55 + vPhase);
  float wisp = mistNoise(flowUv);
  float wispDetail = mistNoise(flowUv * 1.95 + vec2(4.2, -2.7));
  float density = smoothstep(0.24, 0.88, wisp * 0.65 + wispDetail * 0.35);

  float nearFade = smoothstep(0.8, 3.2, distToCam);
  float farFade = 1.0 - smoothstep(55.0, 105.0, distToCam);

  // Subtle warm lantern glow bleeding into mist near the arched Canal Bridge (x = -14)
  float dxBridge = vWorldPos.x - (-14.0);
  float bridgeWarmth = exp(-dxBridge * dxBridge * 0.016) * uLanternScatter;

  vec3 col = mix(uColorCool, uColorWarm, clamp(bridgeWarmth + wispDetail * 0.20, 0.0, 1.0));
  float alpha = ovalMask * density * softAngle * nearFade * farFade * vEdgeFade * uOpacity * vWeight;

  if (alpha < 0.002) discard;

  gl_FragColor = vec4(col, alpha);
}
`;

// =============================================================================
// 4. VOLUMETRIC DAWN & TWILIGHT SUNBEAM SHAFTS (Instanced, Soft Fresnel, Additive)
// =============================================================================

const SHAFT_VERT = /* glsl */ `
attribute vec3 aPos;     // upper anchor where shaft enters between eaves
attribute vec3 aScale;   // x = radius, y = length, z = weight
attribute float aPhase;

uniform vec3 uShaftDir;  // unit vector pointing downward along sun ray

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vT;
varying float vWeight;
varying float vPhase;

void main() {
  vT = clamp(-position.y, 0.0, 1.0);
  vWeight = aScale.z;
  vPhase = aPhase;

  // Build right-handed orthonormal frame (det = +1) with +axisY pointing back up toward the sun
  // so position.y in [-1, 0] advances downward along uShaftDir while preserving FrontSide winding
  vec3 axisY = -normalize(uShaftDir);
  vec3 refUp = abs(axisY.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 axisX = normalize(cross(axisY, refUp));
  vec3 axisZ = cross(axisX, axisY);

  vec3 localScaled = vec3(
    position.x * aScale.x,
    position.y * aScale.y,
    position.z * aScale.x
  );
  vec3 worldOffset = axisX * localScaled.x + axisY * localScaled.y + axisZ * localScaled.z;

  vec3 nLocal = normalize(vec3(
    normal.x / max(aScale.x, 0.1),
    normal.y / max(aScale.y, 0.1),
    normal.z / max(aScale.x, 0.1)
  ));
  vec3 worldNorm = normalize(axisX * nLocal.x + axisY * nLocal.y + axisZ * nLocal.z);

  vec4 wp = modelMatrix * vec4(aPos + worldOffset, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * worldNorm);

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SHAFT_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uOpacity;
uniform vec3 uColor;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vT;
varying float vWeight;
varying float vPhase;

void main() {
  if (uOpacity <= 0.001) discard;

  vec3 toCam = cameraPosition - vWorldPos;
  float distToCam = length(toCam);
  vec3 viewDir = toCam / max(distToCam, 0.0001);

  float ndotv = abs(dot(normalize(vWorldNormal), viewDir));
  float fresnel = pow(ndotv, 2.25);

  float topFade = smoothstep(0.0, 0.22, vT);
  float botFade = smoothstep(1.0, 0.65, vT);
  float groundClip = smoothstep(0.05, 1.2, vWorldPos.y);
  float nearFade = smoothstep(2.2, 6.2, distToCam);
  float farFade = 1.0 - smoothstep(52.0, 96.0, distToCam);

  float shimmer = 0.88 + 0.12 * sin(vWorldPos.y * 0.9 - uTime * 0.42 + vPhase);

  float alpha = fresnel * topFade * botFade * groundClip * nearFade * farFade * shimmer * uOpacity * vWeight;
  if (alpha < 0.002) discard;

  gl_FragColor = vec4(uColor, alpha);
}
`;

// =============================================================================
// INSTANCED GEOMETRY BUILDERS
// =============================================================================

function createInstancedFromBase(baseGeo) {
  const geo = new THREE.InstancedBufferGeometry();
  if (baseGeo.index) geo.index = baseGeo.index.clone();
  for (const key of Object.keys(baseGeo.attributes)) {
    geo.setAttribute(key, baseGeo.attributes[key].clone());
  }
  baseGeo.dispose();
  return geo;
}

/**
 * Lightweight atmospheric lighting & depth accents for Roji Town:
 * - Draw Call 1: Soft volumetric streetlamp & bridge lantern light cones (Fresnel additive)
 * - Draw Call 2: Soft ground contact light-pool glows & wet puddle sheen rings (y = 0.035)
 * - Draw Call 3: Low drifting Hori Canal mist ribbons (CANAL_Z = -64.5, y = -0.35..+0.25)
 * - Draw Call 4: Subtle golden/rose dawn & twilight volumetric atmospheric sun shafts
 * Total <= 4 draw calls (0 in Siang, 3 in Malam, 4 in Pagi/Senja), zero extra PointLights.
 */
export function createAtmosphereAccents(textures = {}) {
  void textures; // 100% crisp procedural shaders (zero extra texture memory)

  const group = new THREE.Group();
  group.name = 'atmosphereAccents';
  const rng = createRng(8421);

  // ===========================================================================
  // COLLECT HERO LIGHT ANCHORS MATCHING utilities.js & townDistrict.js
  // ===========================================================================
  const coneSpecs = [];
  const poolSpecs = [];

  const warmAmber = new THREE.Color(0xffaa4c);
  const warmSodium = new THREE.Color(0xffa042);
  const warmLantern = new THREE.Color(0xff9c3e);
  const warmIzakaya = new THREE.Color(0xff6c38);
  const coolKonbini = new THREE.Color(0xbce8ff);
  const coolVendBlue = new THREE.Color(0x9ed8ff);
  const warmVendRed = new THREE.Color(0xffcbb8);

  // 1A. Rain Alley hero streetlamps (utilities.js poleSpecs with hasStreetLight: true)
  const alleyLamps = [
    { s: -6.5, side: -1, boost: 0.90, radius: 2.05 },
    { s: 13.5, side: -1, boost: 1.15, radius: 2.30 }, // Foreground hero streetlamp
    { s: 28.0, side: 1, boost: 1.02, radius: 2.18 },
    { s: 42.5, side: -1, boost: 1.06, radius: 2.22 },
    { s: 58.0, side: 1, boost: 0.96, radius: 2.15 },
  ];
  for (const lamp of alleyLamps) {
    // Lamp head sits ~0.97m inward from pole (offset = side * 1.98) -> lateral offset ≈ side * 1.01
    const apex = roadToWorld(lamp.s, lamp.side * 1.01, 4.84);
    coneSpecs.push({
      x: apex.x,
      y: apex.y,
      z: apex.z,
      radius: lamp.radius,
      height: 4.72,
      boost: lamp.boost,
      color: warmAmber,
      phase: rng() * Math.PI * 2,
    });
    poolSpecs.push({
      x: apex.x,
      y: 0.035,
      z: apex.z,
      rx: lamp.radius * 1.18,
      rz: lamp.radius * 1.32,
      boost: lamp.boost * 1.02,
      color: warmSodium,
      ring: 1.05,
      phase: rng() * Math.PI * 2,
    });
  }

  // 1B. Town Streetlamps (Shotengai Crossroad, Canal Boulevard, East Avenue, West Backstreet)
  // Exact bulb transform from townDistrict.js addTownStreetlamp(x, z, yaw):
  // bulbWorld = (x + sin(yaw) * 0.88, 5.05, z + cos(yaw) * 0.88)
  const townLamps = [
    // Shotengai Crossroad
    { x: -26.0, z: CROSS_SOUTH_Z - 3.3, yaw: 0, radius: 2.55, boost: 0.95 },
    { x: -14.0, z: CROSS_SOUTH_Z + 3.3, yaw: Math.PI, radius: 2.68, boost: 1.10 },
    { x: 14.5, z: CROSS_SOUTH_Z + 3.3, yaw: Math.PI, radius: 2.68, boost: 1.10 },
    { x: 28.0, z: CROSS_SOUTH_Z - 3.3, yaw: 0, radius: 2.55, boost: 0.95 },
    // Canal Boulevard
    { x: -30.0, z: CROSS_NORTH_Z + 3.6, yaw: Math.PI, radius: 2.55, boost: 0.94 },
    { x: -4.0, z: CROSS_NORTH_Z + 3.6, yaw: Math.PI, radius: 2.68, boost: 1.08 },
    { x: 22.0, z: CROSS_NORTH_Z + 3.6, yaw: Math.PI, radius: 2.55, boost: 0.96 },
    { x: 38.0, z: CROSS_NORTH_Z + 3.6, yaw: Math.PI, radius: 2.55, boost: 0.94 },
    // East Avenue
    { x: EAST_AVE_X - 3.9, z: -8.0, yaw: Math.PI * 0.5, radius: 2.75, boost: 1.00 },
    { x: EAST_AVE_X + 3.9, z: -34.0, yaw: -Math.PI * 0.5, radius: 2.78, boost: 1.08 },
    { x: EAST_AVE_X - 3.9, z: -49.0, yaw: Math.PI * 0.5, radius: 2.75, boost: 1.00 },
    // West Backstreet
    { x: WEST_LANE_X - 2.6, z: -8.0, yaw: Math.PI * 0.5, radius: 2.25, boost: 0.88 },
    { x: WEST_LANE_X + 2.6, z: -38.0, yaw: -Math.PI * 0.5, radius: 2.25, boost: 0.88 },
  ];
  for (const tl of townLamps) {
    const bx = tl.x + Math.sin(tl.yaw) * 0.88;
    const bz = tl.z + Math.cos(tl.yaw) * 0.88;
    coneSpecs.push({
      x: bx,
      y: 5.05,
      z: bz,
      radius: tl.radius,
      height: 4.94,
      boost: tl.boost,
      color: warmAmber,
      phase: rng() * Math.PI * 2,
    });
    poolSpecs.push({
      x: bx,
      y: 0.035,
      z: bz,
      rx: tl.radius * 1.15,
      rz: tl.radius * 1.15,
      boost: tl.boost,
      color: warmSodium,
      ring: 1.0,
      phase: rng() * Math.PI * 2,
    });
  }

  // 1C. Canal Bridge 4 Giboshi End-Post Lanterns (subtle petite downward lantern cones)
  for (const sx of [-2.05, 2.05]) {
    for (const bz of [-70.2, -59.3]) {
      coneSpecs.push({
        x: BRIDGE_X + sx,
        y: 1.56,
        z: bz,
        radius: 1.12,
        height: 1.44,
        boost: 0.78,
        color: warmLantern,
        phase: rng() * Math.PI * 2,
      });
    }
  }
  // Soft warm ground contact pools at Canal Bridge approaches
  poolSpecs.push(
    { x: BRIDGE_X, y: 0.055, z: -59.35, rx: 2.45, rz: 1.55, boost: 0.85, color: warmLantern, ring: 0.85, phase: rng() * 6.28 },
    { x: BRIDGE_X, y: 0.068, z: -70.15, rx: 2.45, rz: 1.55, boost: 0.85, color: warmLantern, ring: 0.85, phase: rng() * 6.28 }
  );

  // 1D. Key Landmark Ground Contact Puddle Sheens (Konbini, Izakaya, Vending Machines, Shrine)
  // Corner Konbini (cool crisp fluorescent sheen spilling onto Shotengai wet asphalt)
  poolSpecs.push({
    x: 10.8,
    y: 0.035,
    z: -18.0,
    rx: 4.65,
    rz: 2.85,
    boost: 1.12,
    color: coolKonbini,
    ring: 1.18,
    phase: rng() * Math.PI * 2,
  });

  // Corner Izakaya (warm red-amber lantern puddle glow)
  poolSpecs.push({
    x: -10.4,
    y: 0.035,
    z: -18.0,
    rx: 4.15,
    rz: 2.60,
    boost: 1.04,
    color: warmIzakaya,
    ring: 1.05,
    phase: rng() * Math.PI * 2,
  });

  // 7 Japanese Beverage Vending Machines (matching townDistrict.js lines 1747-1753)
  const vendingPools = [
    { x: -4.8, z: CROSS_SOUTH_Z + 2.72, isRed: false },
    { x: -3.7, z: CROSS_SOUTH_Z + 2.72, isRed: true },
    { x: 16.2, z: CROSS_SOUTH_Z - 2.72, isRed: false },
    { x: WEST_LANE_X + 2.15, z: -32.0, isRed: true },
    { x: EAST_AVE_X + 3.28, z: -27.2, isRed: false },
    { x: EAST_AVE_X - 3.28, z: -46.0, isRed: true },
    { x: -6.5, z: CROSS_NORTH_Z + 2.98, isRed: false },
  ];
  for (const vp of vendingPools) {
    poolSpecs.push({
      x: vp.x,
      y: 0.035,
      z: vp.z,
      rx: 1.65,
      rz: 1.45,
      boost: 0.92,
      color: vp.isRed ? warmVendRed : coolVendBlue,
      ring: 1.25,
      phase: rng() * Math.PI * 2,
    });
  }

  // Inari Shrine Plaza Stone Toro Lanterns & Haiden warm ground contact glow (y = 0.072 above 0.05 terrace)
  for (const sx of [-3.6, 3.6]) {
    for (const lz of [-74.5, -79.0]) {
      poolSpecs.push({
        x: BRIDGE_X + sx,
        y: 0.072,
        z: lz,
        rx: 1.45,
        rz: 1.45,
        boost: 0.82,
        color: warmLantern,
        ring: 0.78,
        phase: rng() * Math.PI * 2,
      });
    }
  }
  poolSpecs.push({
    x: BRIDGE_X,
    y: 0.072,
    z: -80.2,
    rx: 3.1,
    rz: 2.1,
    boost: 0.88,
    color: warmLantern,
    ring: 0.82,
    phase: rng() * Math.PI * 2,
  });

  // ===========================================================================
  // DRAW CALL #1: VOLUMETRIC STREETLAMP CONES MESH
  // ===========================================================================
  const coneBase = new THREE.CylinderGeometry(0.14, 1.0, 1.0, 20, 8, true);
  coneBase.translate(0, -0.5, 0);
  const coneGeo = createInstancedFromBase(coneBase);

  const coneCount = coneSpecs.length;
  const conePosArr = new Float32Array(coneCount * 3);
  const coneScaleArr = new Float32Array(coneCount * 3);
  const coneColorArr = new Float32Array(coneCount * 3);
  const conePhaseArr = new Float32Array(coneCount);

  for (let i = 0; i < coneCount; i++) {
    const c = coneSpecs[i];
    conePosArr[i * 3 + 0] = c.x;
    conePosArr[i * 3 + 1] = c.y;
    conePosArr[i * 3 + 2] = c.z;
    coneScaleArr[i * 3 + 0] = c.radius;
    coneScaleArr[i * 3 + 1] = c.height;
    coneScaleArr[i * 3 + 2] = c.boost;
    coneColorArr[i * 3 + 0] = c.color.r;
    coneColorArr[i * 3 + 1] = c.color.g;
    coneColorArr[i * 3 + 2] = c.color.b;
    conePhaseArr[i] = c.phase;
  }

  coneGeo.setAttribute('aPos', new THREE.InstancedBufferAttribute(conePosArr, 3));
  coneGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(coneScaleArr, 3));
  coneGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(coneColorArr, 3));
  coneGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(conePhaseArr, 1));
  coneGeo.instanceCount = coneCount;

  const coneMat = new THREE.ShaderMaterial({
    vertexShader: CONE_VERT,
    fragmentShader: CONE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.22 },
      uTint: { value: new THREE.Color(0xffffff) },
    },
  });

  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.name = 'volumetricStreetlampCones';
  coneMesh.frustumCulled = false;
  coneMesh.renderOrder = 18;
  group.add(coneMesh);

  // ===========================================================================
  // DRAW CALL #2: SOFT GROUND CONTACT LIGHT-POOL GLOWS MESH
  // ===========================================================================
  const poolBase = new THREE.PlaneGeometry(2, 2, 1, 1);
  poolBase.rotateX(-Math.PI * 0.5);
  const poolGeo = createInstancedFromBase(poolBase);

  const poolCount = poolSpecs.length;
  const poolPosArr = new Float32Array(poolCount * 3);
  const poolScaleArr = new Float32Array(poolCount * 3);
  const poolColorArr = new Float32Array(poolCount * 3);
  const poolStyleArr = new Float32Array(poolCount * 2);

  for (let i = 0; i < poolCount; i++) {
    const p = poolSpecs[i];
    poolPosArr[i * 3 + 0] = p.x;
    poolPosArr[i * 3 + 1] = p.y;
    poolPosArr[i * 3 + 2] = p.z;
    poolScaleArr[i * 3 + 0] = p.rx;
    poolScaleArr[i * 3 + 1] = p.rz;
    poolScaleArr[i * 3 + 2] = p.boost;
    poolColorArr[i * 3 + 0] = p.color.r;
    poolColorArr[i * 3 + 1] = p.color.g;
    poolColorArr[i * 3 + 2] = p.color.b;
    poolStyleArr[i * 2 + 0] = p.ring;
    poolStyleArr[i * 2 + 1] = p.phase;
  }

  poolGeo.setAttribute('aPos', new THREE.InstancedBufferAttribute(poolPosArr, 3));
  poolGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(poolScaleArr, 3));
  poolGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(poolColorArr, 3));
  poolGeo.setAttribute('aStyle', new THREE.InstancedBufferAttribute(poolStyleArr, 2));
  poolGeo.instanceCount = poolCount;

  const poolMat = new THREE.ShaderMaterial({
    vertexShader: POOL_VERT,
    fragmentShader: POOL_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.28 },
      uRippleStrength: { value: 0.65 },
    },
  });

  const poolMesh = new THREE.Mesh(poolGeo, poolMat);
  poolMesh.name = 'groundLightPools';
  poolMesh.frustumCulled = false;
  poolMesh.renderOrder = 12;
  group.add(poolMesh);

  // ===========================================================================
  // DRAW CALL #3: LOW DRIFTING HORI CANAL MIST RIBBONS
  // ===========================================================================
  const mistBase = new THREE.PlaneGeometry(1, 1, 12, 3);
  mistBase.rotateX(-Math.PI * 0.5);
  const mistGeo = createInstancedFromBase(mistBase);

  const mistCount = 30;
  const mistPosArr = new Float32Array(mistCount * 3);
  const mistScaleArr = new Float32Array(mistCount * 3);
  const mistMotionArr = new Float32Array(mistCount * 3);

  for (let i = 0; i < mistCount; i++) {
    const frac = (i + rng() * 0.75) / mistCount;
    const mx = -50.0 + frac * 102.0;
    // Hover delicately above Hori Canal water (water y = -0.58) within y = -0.35..+0.25
    const my = -0.35 + rng() * 0.60;
    const mz = CANAL_Z + (rng() - 0.5) * 4.6;

    const lenX = 10.5 + rng() * 9.5;
    const widthZ = 2.0 + rng() * 1.9;
    const tiltRad = (rng() - 0.5) * 0.28; // gentle 3D volume roll

    const driftSpeed = 0.28 + rng() * 0.34;
    const phase = rng() * Math.PI * 2;
    const weight = 0.72 + rng() * 0.45;

    mistPosArr[i * 3 + 0] = mx;
    mistPosArr[i * 3 + 1] = my;
    mistPosArr[i * 3 + 2] = mz;
    mistScaleArr[i * 3 + 0] = lenX;
    mistScaleArr[i * 3 + 1] = widthZ;
    mistScaleArr[i * 3 + 2] = tiltRad;
    mistMotionArr[i * 3 + 0] = driftSpeed;
    mistMotionArr[i * 3 + 1] = phase;
    mistMotionArr[i * 3 + 2] = weight;
  }

  mistGeo.setAttribute('aPos', new THREE.InstancedBufferAttribute(mistPosArr, 3));
  mistGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(mistScaleArr, 3));
  mistGeo.setAttribute('aMotion', new THREE.InstancedBufferAttribute(mistMotionArr, 3));
  mistGeo.instanceCount = mistCount;

  const mistMat = new THREE.ShaderMaterial({
    vertexShader: MIST_VERT,
    fragmentShader: MIST_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.20 },
      uColorCool: { value: new THREE.Color(0x9ab4dc) },
      uColorWarm: { value: new THREE.Color(0xffb478) },
      uLanternScatter: { value: 0.85 },
    },
  });

  const mistMesh = new THREE.Mesh(mistGeo, mistMat);
  mistMesh.name = 'canalMistRibbons';
  mistMesh.frustumCulled = false;
  mistMesh.renderOrder = 19;
  group.add(mistMesh);

  // ===========================================================================
  // DRAW CALL #4: SUBTLE VOLUMETRIC DAWN & TWILIGHT SUNBEAM SHAFTS
  // ===========================================================================
  const shaftBase = new THREE.CylinderGeometry(0.45, 1.15, 1.0, 14, 4, true);
  shaftBase.translate(0, -0.5, 0);
  const shaftGeo = createInstancedFromBase(shaftBase);

  const alleyMid1 = roadToWorld(10.0, 0.2, 9.5);
  const alleyMid2 = roadToWorld(29.0, -0.3, 9.8);
  const alleyMid3 = roadToWorld(46.0, 0.4, 9.6);

  const shaftSpecs = [
    { x: alleyMid1.x, y: 9.8, z: alleyMid1.z, r: 1.55, len: 12.0, w: 0.92 },
    { x: alleyMid2.x, y: 10.2, z: alleyMid2.z, r: 1.70, len: 12.5, w: 0.98 },
    { x: alleyMid3.x, y: 10.0, z: alleyMid3.z, r: 1.65, len: 12.2, w: 0.90 },
    { x: -4.0, y: 11.0, z: CROSS_SOUTH_Z, r: 2.35, len: 14.0, w: 1.05 },
    { x: 11.5, y: 11.2, z: CROSS_SOUTH_Z - 1.5, r: 2.45, len: 14.2, w: 0.95 },
    { x: BRIDGE_X, y: 11.5, z: CANAL_Z - 1.5, r: 2.65, len: 14.5, w: 1.12 },
    { x: BRIDGE_X, y: 11.8, z: -76.5, r: 2.40, len: 14.5, w: 1.02 },
    { x: EAST_AVE_X + 3.5, y: 11.5, z: -33.5, r: 2.55, len: 14.0, w: 0.96 },
  ];

  const shaftCount = shaftSpecs.length;
  const shaftPosArr = new Float32Array(shaftCount * 3);
  const shaftScaleArr = new Float32Array(shaftCount * 3);
  const shaftPhaseArr = new Float32Array(shaftCount);

  for (let i = 0; i < shaftCount; i++) {
    const s = shaftSpecs[i];
    shaftPosArr[i * 3 + 0] = s.x;
    shaftPosArr[i * 3 + 1] = s.y;
    shaftPosArr[i * 3 + 2] = s.z;
    shaftScaleArr[i * 3 + 0] = s.r;
    shaftScaleArr[i * 3 + 1] = s.len;
    shaftScaleArr[i * 3 + 2] = s.w;
    shaftPhaseArr[i] = rng() * Math.PI * 2;
  }

  shaftGeo.setAttribute('aPos', new THREE.InstancedBufferAttribute(shaftPosArr, 3));
  shaftGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(shaftScaleArr, 3));
  shaftGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(shaftPhaseArr, 1));
  shaftGeo.instanceCount = shaftCount;

  const shaftMat = new THREE.ShaderMaterial({
    vertexShader: SHAFT_VERT,
    fragmentShader: SHAFT_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.11 },
      uColor: { value: new THREE.Color(0xffa06a) },
      uShaftDir: { value: new THREE.Vector3(0.24, -0.78, 0.58).normalize() },
    },
  });

  const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
  shaftMesh.name = 'volumetricSunShafts';
  shaftMesh.frustumCulled = false;
  shaftMesh.renderOrder = 17;
  group.add(shaftMesh);

  // ===========================================================================
  // TIME-OF-DAY CONTROLLER (Pagi / Siang / Senja / Malam)
  // ===========================================================================
  function setTimeOfDay(key = 'senja') {
    const k = typeof key === 'string' ? key.toLowerCase() : 'senja';

    if (k === 'siang') {
      // Clear midday sun: lamps & canal mist off, keep subtle crisp steep midday sunbeams (1 draw call!)
      coneMat.uniforms.uOpacity.value = 0.0;
      coneMesh.visible = false;

      poolMat.uniforms.uOpacity.value = 0.0;
      poolMesh.visible = false;

      mistMat.uniforms.uOpacity.value = 0.0;
      mistMesh.visible = false;

      shaftMat.uniforms.uOpacity.value = 0.05;
      shaftMat.uniforms.uColor.value.setHex(0xfff4df);
      shaftMat.uniforms.uShaftDir.value.set(-0.28, -0.92, 0.27).normalize();
      shaftMesh.visible = true;
      return;
    }

    if (k === 'pagi') {
      // Crisp golden morning: lamps practically off, delicate cool-gold canal mist + slanting morning sunbeams
      coneMat.uniforms.uOpacity.value = 0.0;
      coneMesh.visible = false;

      poolMat.uniforms.uOpacity.value = 0.04;
      poolMat.uniforms.uRippleStrength.value = 0.25;
      poolMesh.visible = true;

      mistMat.uniforms.uOpacity.value = 0.16;
      mistMat.uniforms.uColorCool.value.setHex(0xc8dff4);
      mistMat.uniforms.uColorWarm.value.setHex(0xffe4be);
      mistMat.uniforms.uLanternScatter.value = 0.18;
      mistMesh.visible = true;

      // Matches morning sunDir (0.66, 0.22, -0.72) projected gracefully downward between roofs
      shaftMat.uniforms.uOpacity.value = 0.09;
      shaftMat.uniforms.uColor.value.setHex(0xffd6a2);
      shaftMat.uniforms.uShaftDir.value.set(-0.46, -0.74, 0.49).normalize();
      shaftMesh.visible = true;
      return;
    }

    if (k === 'malam') {
      // Rainy Tokyo night: rich atmospheric streetlamp cones, wet puddle sheen rings & moonlit canal mist
      coneMat.uniforms.uOpacity.value = 0.22;
      coneMat.uniforms.uTint.value.setHex(0xfff0dc);
      coneMesh.visible = true;

      poolMat.uniforms.uOpacity.value = 0.20;
      poolMat.uniforms.uRippleStrength.value = 0.90;
      poolMesh.visible = true;

      mistMat.uniforms.uOpacity.value = 0.18;
      mistMat.uniforms.uColorCool.value.setHex(0x6e94cc);
      mistMat.uniforms.uColorWarm.value.setHex(0xffaa5c);
      mistMat.uniforms.uLanternScatter.value = 1.05;
      mistMesh.visible = true;

      shaftMat.uniforms.uOpacity.value = 0.0;
      shaftMesh.visible = false;
      return;
    }

    // Default: 'senja' (Post-rain Twilight)
    coneMat.uniforms.uOpacity.value = 0.14;
    coneMat.uniforms.uTint.value.setHex(0xffe4c4);
    coneMesh.visible = true;

    poolMat.uniforms.uOpacity.value = 0.15;
    poolMat.uniforms.uRippleStrength.value = 0.65;
    poolMesh.visible = true;

    mistMat.uniforms.uOpacity.value = 0.14;
    mistMat.uniforms.uColorCool.value.setHex(0xb49ec8);
    mistMat.uniforms.uColorWarm.value.setHex(0xffa86a);
    mistMat.uniforms.uLanternScatter.value = 0.85;
    mistMesh.visible = true;

    // Warm rose-amber twilight shafts echoing senja sunDir (-0.18, 0.09, -0.98)
    shaftMat.uniforms.uOpacity.value = 0.08;
    shaftMat.uniforms.uColor.value.setHex(0xff9b68);
    shaftMat.uniforms.uShaftDir.value.set(0.16, -0.76, 0.63).normalize();
    shaftMesh.visible = true;
  }

  // Initialize to default 'senja'
  setTimeOfDay('senja');

  // Zero-allocation per-frame uniform update (compatible with update(elapsed) or update(elapsed, dt, cameraPos))
  function update(time = 0) {
    const t = typeof time === 'number' ? time : 0;
    if (coneMesh.visible) coneMat.uniforms.uTime.value = t;
    if (poolMesh.visible) poolMat.uniforms.uTime.value = t;
    if (mistMesh.visible) mistMat.uniforms.uTime.value = t;
    if (shaftMesh.visible) shaftMat.uniforms.uTime.value = t;
  }

  function dispose() {
    coneGeo.dispose();
    coneMat.dispose();
    poolGeo.dispose();
    poolMat.dispose();
    mistGeo.dispose();
    mistMat.dispose();
    shaftGeo.dispose();
    shaftMat.dispose();
  }

  return { group, setTimeOfDay, update, dispose };
}
