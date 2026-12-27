import * as THREE from 'three';

const SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vWorldDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_BAKE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const SKY_BAKE_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform float uEnvMode;
uniform vec3 uZenithCol;
uniform vec3 uUpperBlueCol;
uniform vec3 uLavenderCol;
uniform vec3 uRoseCol;
uniform vec3 uHorizonCol;
uniform vec3 uAntiHorizonCol;
uniform vec3 uSunGlowWide;
uniform vec3 uSunGlowTight;
uniform vec3 uCloudSunLow;
uniform vec3 uCloudSunHigh;
uniform vec3 uCloudAmbBase;
uniform vec3 uCloudAmbTop;
uniform vec3 uGroundBounce;
uniform float uStarIntensity;
uniform float uCloudCoverage;

varying vec2 vUv;

const float PI = 3.14159265359;

float hash31(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);

  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);

  return mix(nxy0, nxy1, u.z);
}

float fbmCloud(vec3 p) {
  float value = 0.0;
  float amp = 0.52;
  const mat3 rot = mat3(
     0.80,  0.60,  0.00,
    -0.60,  0.80,  0.00,
     0.00,  0.00,  1.00
  );
  for (int i = 0; i < 4; i++) {
    value += amp * noise3D(p);
    p = rot * p * 2.03 + vec3(17.1, 9.7, 23.4);
    amp *= 0.48;
  }
  return value;
}

float fbmFast(vec3 p) {
  float v = 0.65 * noise3D(p);
  v += 0.35 * noise3D(p * 2.07 + vec3(11.3, 5.1, 19.7));
  return v;
}

float phaseHG(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.001);
  return (1.0 - g2) / (4.0 * PI * pow(denom, 1.5));
}

float cloudPhase(float cosTheta) {
  float forward = phaseHG(cosTheta, 0.70);
  float medium  = phaseHG(cosTheta, 0.25);
  float back    = phaseHG(cosTheta, -0.22);
  return mix(mix(back, medium, 0.6), forward, 0.42);
}

vec3 computeSkyRadiance(vec3 dir, vec3 sunDir) {
  float elev = clamp(dir.y, 0.0, 1.0);
  float sunDot = dot(dir, sunDir);
  float sunAzimuth = clamp(
    dot(normalize(vec3(dir.x, 0.0, dir.z) + vec3(1e-5)), normalize(vec3(sunDir.x, 0.0, sunDir.z) + vec3(1e-5))),
    -1.0,
    1.0
  );
  float sunSide = smoothstep(-0.45, 0.95, sunAzimuth);

  vec3 solarSky = mix(uHorizonCol, uRoseCol, smoothstep(0.0, 0.12, elev));
  solarSky = mix(solarSky, uLavenderCol, smoothstep(0.09, 0.25, elev));
  solarSky = mix(solarSky, uUpperBlueCol, smoothstep(0.19, 0.44, elev));
  solarSky = mix(solarSky, uZenithCol, smoothstep(0.40, 0.88, elev));

  vec3 oppSky = mix(uAntiHorizonCol, uUpperBlueCol * 0.85, smoothstep(0.05, 0.36, elev));
  oppSky = mix(oppSky, uZenithCol, smoothstep(0.36, 0.88, elev));

  vec3 sky = mix(oppSky, solarSky, pow(sunSide, 1.35));

  float sunCos = max(sunDot, 0.0);
  float wideGlow  = pow(sunCos, 8.0)  * smoothstep(0.35 + sunDir.y * 0.7, 0.0, abs(elev - max(sunDir.y, 0.0)));
  float tightGlow = pow(sunCos, 64.0);
  float sunDisc   = smoothstep(0.9985, 0.9996, sunDot);

  sky += uSunGlowWide * wideGlow * 0.52;
  sky += uSunGlowTight * (tightGlow * 0.65 + sunDisc * 3.5);

  // Crisp smooth round starfield for Malam (Night) sky gaps
  if (uStarIntensity > 0.01 && elev > 0.08) {
    vec3 starPos = dir * 210.0;
    vec3 starCell = floor(starPos);
    vec3 starLocal = fract(starPos) - 0.5;
    float rnd = hash31(starCell);
    if (rnd > 0.992) {
      float distToStar = length(starLocal);
      float dotMask = smoothstep(0.26, 0.04, distToStar);
      float bright = smoothstep(0.992, 0.9995, rnd);
      vec3 starCol = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.92, 0.80), hash31(starCell + 7.1));
      sky += starCol * dotMask * bright * uStarIntensity * 1.4 * smoothstep(0.08, 0.32, elev);
    }
  }

  return sky;
}

float cumulusLobe(vec3 p, vec3 center, vec3 radii) {
  vec3 d = (p - center) / radii;
  return clamp(1.0 - dot(d, d), 0.0, 1.0);
}

float sampleCloudDensity(vec3 pos, float alt, vec3 rayDir, bool detailed) {
  vec3 p = vec3(pos.x, alt, pos.z);
  vec3 warpCoord = p * 0.32;
  vec3 warp = vec3(
    fbmFast(warpCoord + vec3(0.0, 1.7, 3.1)) - 0.5,
    fbmFast(warpCoord + vec3(5.2, 0.0, 2.4)) - 0.5,
    fbmFast(warpCoord + vec3(2.9, 4.3, 0.0)) - 0.5
  ) * 2.3;
  vec3 wp = p + warp;

  float heroShape = 0.0;
  heroShape = max(heroShape, cumulusLobe(wp, vec3( 2.9, 3.2, -10.5), vec3(3.5, 2.0, 3.4)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3( 1.8, 4.7, -10.8), vec3(2.3, 2.1, 2.6)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3( 3.8, 5.1, -11.2), vec3(2.1, 2.2, 2.4)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3( 0.5, 2.9, -11.8), vec3(2.1, 1.4, 2.3)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3(-3.4, 3.6, -11.0), vec3(3.0, 1.9, 3.0)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3(-2.1, 4.9, -11.6), vec3(1.9, 1.8, 2.2)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3(-4.8, 4.4, -10.5), vec3(2.3, 1.9, 2.6)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3(-0.3, 5.8, -9.2),  vec3(1.4, 1.2, 1.6)) * 0.78);

  float h = clamp((alt - 1.5) / 5.8, 0.0, 1.0);
  float heightProfile = smoothstep(0.0, 0.16, h) * smoothstep(1.0, 0.25, h);
  vec2 macroCoord = p.xz * 0.12 + vec2(2.3, -1.7);
  float macroNoise = noise3D(vec3(macroCoord, 0.5)) * 0.65 + noise3D(vec3(macroCoord * 2.1, 1.4)) * 0.35;
  vec2 horizDir = normalize(vec2(rayDir.x, rayDir.z) + vec2(1e-5));
  float inHeroWindow = smoothstep(0.55, 0.92, -horizDir.y) * smoothstep(0.55, 0.18, abs(horizDir.x));
  float ambientCloud = smoothstep(0.54, 0.80, macroNoise) * heightProfile * (1.0 - inHeroWindow * 0.80) * 0.85;

  float baseField = max(heroShape, ambientCloud) * uCloudCoverage;
  if (baseField <= 0.02) return 0.0;

  vec3 q = p * 0.48;
  float n1 = detailed ? fbmCloud(q) : fbmFast(q);
  float erosion = smoothstep(0.20, 0.80, n1);

  float density = baseField - (1.0 - erosion) * 0.58;
  if (detailed && density > 0.0) {
    float fineBillow = fbmFast(q * 2.8);
    density -= (1.0 - fineBillow) * 0.22;
  }

  return clamp(density * 3.2, 0.0, 2.3);
}

float intersectCloudShell(vec3 dir, float earthR, float shellR) {
  float b = earthR * dir.y;
  float c = shellR * shellR - earthR * earthR;
  return -b + sqrt(max(b * b + c, 0.0));
}

void main() {
  float phi = (vUv.x - 0.5) * 2.0 * PI;
  float theta = (vUv.y - 0.5) * PI;
  vec3 dir = normalize(vec3(cos(theta) * sin(phi), sin(theta), -cos(theta) * cos(phi)));
  vec3 sunDir = normalize(uSunDir);

  if (dir.y < 0.0) {
    vec3 horizonBase = computeSkyRadiance(normalize(vec3(dir.x, 0.001, dir.z)), sunDir);
    if (uEnvMode > 0.5) {
      float down = clamp(-dir.y, 0.0, 1.0);
      vec3 groundCol = mix(horizonBase * 0.35, uGroundBounce, smoothstep(0.0, 0.42, down));
      gl_FragColor = vec4(groundCol, 1.0);
    } else {
      vec3 below = mix(horizonBase * 0.48, uGroundBounce * 0.65, smoothstep(0.0, 0.18, -dir.y));
      gl_FragColor = vec4(below, 1.0);
    }
    return;
  }

  vec3 skyCol = computeSkyRadiance(dir, sunDir);

  const float EARTH_R = 60.0;
  const float CLOUD_BOT = 1.4;
  const float CLOUD_TOP = 7.4;

  float tStart = intersectCloudShell(dir, EARTH_R, EARTH_R + CLOUD_BOT);
  float tEnd   = intersectCloudShell(dir, EARTH_R, EARTH_R + CLOUD_TOP);
  float marchLen = min(tEnd - tStart, 18.0);

  const int STEPS = 24;
  float stepSize = marchLen / float(STEPS);
  float t = tStart + stepSize * 0.5;

  float cosTheta = dot(dir, sunDir);
  float phase = cloudPhase(cosTheta);

  vec3 cloudLight = vec3(0.0);
  float transmittance = 1.0;

  if (dir.y > 0.008) {
    vec3 camOrigin = vec3(0.0, EARTH_R, 0.0);
    vec3 lightMarchDir = normalize(vec3(sunDir.x, max(sunDir.y, -0.10), sunDir.z));

    for (int i = 0; i < STEPS; i++) {
      vec3 pos = camOrigin + dir * t;
      float alt = length(pos) - EARTH_R;
      float h = clamp((alt - CLOUD_BOT) / (CLOUD_TOP - CLOUD_BOT), 0.0, 1.0);

      float density = sampleCloudDensity(pos, alt, dir, true);

      if (density > 0.005) {
        float lightDepth = 0.0;
        float lightStep = 0.48;
        for (int j = 0; j < 4; j++) {
          vec3 lPos = pos + lightMarchDir * (lightStep * (float(j) + 0.5));
          float lAlt = length(lPos) - EARTH_R;
          if (lAlt > CLOUD_BOT && lAlt < CLOUD_TOP) {
            lightDepth += sampleCloudDensity(lPos, lAlt, dir, false) * lightStep;
          }
          lightStep *= 1.45;
        }

        float directTrans = exp(-lightDepth * 2.2);
        float multiScatter = exp(-lightDepth * 0.55) * 0.18;
        float beer = max(directTrans, multiScatter);
        float powder = mix(1.0, 1.0 - exp(-density * stepSize * 4.0), 0.52);

        vec3 sunColor = mix(uCloudSunLow, uCloudSunHigh, smoothstep(0.15, 0.78, h));
        float sunsetProximity = smoothstep(-0.35, 0.92, cosTheta);
        sunColor *= mix(0.55, 1.22, sunsetProximity);

        vec3 ambientColor = mix(uCloudAmbBase, uCloudAmbTop, smoothstep(0.08, 0.88, h));
        vec3 scattering = sunColor * (beer * (0.50 + phase * 1.65) * powder) + ambientColor;

        float sigmaT = 1.02;
        float stepTrans = exp(-density * stepSize * sigmaT);
        vec3 stepInteg = (scattering - scattering * stepTrans) / max(sigmaT, 0.001);

        cloudLight += transmittance * stepInteg;
        transmittance *= stepTrans;

        if (transmittance < 0.02) {
          transmittance = 0.0;
          break;
        }
      }

      t += stepSize;
    }
  }

  float cloudDistFade = smoothstep(0.01, 0.08, dir.y);
  vec3 finalColor = mix(skyCol, skyCol * transmittance + cloudLight, cloudDistFade);

  gl_FragColor = vec4(finalColor, 1.0);
}
`;

export const TIME_OF_DAY_PRESETS = {
  pagi: {
    key: 'pagi',
    label: 'Pagi',
    clockStartSeconds: 6 * 3600 + 25 * 60 + 10,
    isoLabel: 'ISO 200',
    nightFactor: 0.12,
    sunDir: new THREE.Vector3(0.66, 0.22, -0.72).normalize(),
    sky: {
      zenithCol: new THREE.Vector3(0.16, 0.42, 0.92),
      upperBlueCol: new THREE.Vector3(0.36, 0.64, 1.05),
      lavenderCol: new THREE.Vector3(0.68, 0.76, 0.98),
      roseCol: new THREE.Vector3(1.15, 0.78, 0.68),
      horizonCol: new THREE.Vector3(1.55, 1.02, 0.64),
      antiHorizonCol: new THREE.Vector3(0.54, 0.70, 0.92),
      sunGlowWide: new THREE.Vector3(1.10, 0.72, 0.36),
      sunGlowTight: new THREE.Vector3(2.20, 1.48, 0.82),
      cloudSunLow: new THREE.Vector3(1.95, 1.32, 0.88),
      cloudSunHigh: new THREE.Vector3(1.70, 1.50, 1.38),
      cloudAmbBase: new THREE.Vector3(0.28, 0.34, 0.50),
      cloudAmbTop: new THREE.Vector3(0.55, 0.65, 0.85),
      groundBounce: new THREE.Vector3(0.14, 0.14, 0.16),
      starIntensity: 0.0,
      cloudCoverage: 0.85,
    },
    envIntensity: 0.88,
    hemiSky: 0xa6c8f5,
    hemiGround: 0x4a453e,
    hemiIntensity: 0.92,
    sunColor: 0xffd2a0,
    sunIntensity: 1.75,
    fogColor: 0x8ea6c2,
    fogDensity: 0.0048,
    bgColor: 0x7b98b8,
    post: {
      keyValue: 0.22,
      minExposure: 0.42,
      maxExposure: 1.05,
      bloomThreshold: 1.45,
      bloomStrength: 0.14,
      grainIntensity: 0.006,
      shadowTint: new THREE.Vector3(0.96, 0.99, 1.05),
      highlightTint: new THREE.Vector3(1.04, 1.00, 0.94),
    },
  },
  siang: {
    key: 'siang',
    label: 'Siang',
    clockStartSeconds: 13 * 3600 + 20 * 60 + 5,
    isoLabel: 'ISO 100',
    nightFactor: 0.0,
    sunDir: new THREE.Vector3(0.32, 0.84, -0.44).normalize(),
    sky: {
      zenithCol: new THREE.Vector3(0.11, 0.38, 1.05),
      upperBlueCol: new THREE.Vector3(0.28, 0.66, 1.25),
      lavenderCol: new THREE.Vector3(0.56, 0.86, 1.22),
      roseCol: new THREE.Vector3(0.84, 1.02, 1.22),
      horizonCol: new THREE.Vector3(1.08, 1.18, 1.28),
      antiHorizonCol: new THREE.Vector3(0.78, 0.96, 1.18),
      sunGlowWide: new THREE.Vector3(0.95, 0.95, 0.88),
      sunGlowTight: new THREE.Vector3(2.40, 2.25, 1.95),
      cloudSunLow: new THREE.Vector3(2.25, 2.20, 2.12),
      cloudSunHigh: new THREE.Vector3(2.45, 2.42, 2.38),
      cloudAmbBase: new THREE.Vector3(0.42, 0.56, 0.78),
      cloudAmbTop: new THREE.Vector3(0.78, 0.88, 1.02),
      groundBounce: new THREE.Vector3(0.22, 0.23, 0.24),
      starIntensity: 0.0,
      cloudCoverage: 0.92,
    },
    envIntensity: 1.05,
    hemiSky: 0xbadcff,
    hemiGround: 0x5c5b58,
    hemiIntensity: 1.22,
    sunColor: 0xfff8ea,
    sunIntensity: 2.55,
    fogColor: 0x9ec0de,
    fogDensity: 0.0032,
    bgColor: 0x6ea6dc,
    post: {
      keyValue: 0.24,
      minExposure: 0.34,
      maxExposure: 0.95,
      bloomThreshold: 1.65,
      bloomStrength: 0.11,
      grainIntensity: 0.004,
      shadowTint: new THREE.Vector3(0.97, 1.00, 1.03),
      highlightTint: new THREE.Vector3(1.01, 1.01, 0.99),
    },
  },
  senja: {
    key: 'senja',
    label: 'Senja',
    clockStartSeconds: 17 * 3600 + 48 * 60 + 12,
    isoLabel: 'ISO 1600',
    nightFactor: 1.0,
    sunDir: new THREE.Vector3(-0.18, 0.09, -0.98).normalize(),
    sky: {
      zenithCol: new THREE.Vector3(0.014, 0.036, 0.135),
      upperBlueCol: new THREE.Vector3(0.038, 0.088, 0.275),
      lavenderCol: new THREE.Vector3(0.115, 0.105, 0.285),
      roseCol: new THREE.Vector3(0.420, 0.165, 0.275),
      horizonCol: new THREE.Vector3(1.050, 0.360, 0.120),
      antiHorizonCol: new THREE.Vector3(0.060, 0.085, 0.215),
      sunGlowWide: new THREE.Vector3(0.95, 0.32, 0.10),
      sunGlowTight: new THREE.Vector3(1.85, 0.72, 0.24),
      cloudSunLow: new THREE.Vector3(2.80, 0.66, 0.18),
      cloudSunHigh: new THREE.Vector3(1.55, 0.40, 0.52),
      cloudAmbBase: new THREE.Vector3(0.035, 0.030, 0.095),
      cloudAmbTop: new THREE.Vector3(0.105, 0.085, 0.220),
      groundBounce: new THREE.Vector3(0.032, 0.028, 0.036),
      starIntensity: 0.0,
      cloudCoverage: 1.0,
    },
    envIntensity: 0.52,
    hemiSky: 0x5272b8,
    hemiGround: 0x1e1816,
    hemiIntensity: 0.42,
    sunColor: 0xff8c52,
    sunIntensity: 0.72,
    fogColor: 0x161a2e,
    fogDensity: 0.0068,
    bgColor: 0x161b2e,
    post: {
      keyValue: 0.165,
      minExposure: 0.62,
      maxExposure: 1.38,
      bloomThreshold: 1.25,
      bloomStrength: 0.20,
      grainIntensity: 0.011,
      shadowTint: new THREE.Vector3(0.92, 0.96, 1.07),
      highlightTint: new THREE.Vector3(1.05, 1.00, 0.94),
    },
  },
  malam: {
    key: 'malam',
    label: 'Malam',
    clockStartSeconds: 21 * 3600 + 35 * 60 + 0,
    isoLabel: 'ISO 3200',
    nightFactor: 1.38,
    sunDir: new THREE.Vector3(-0.32, 0.56, -0.76).normalize(),
    sky: {
      zenithCol: new THREE.Vector3(0.003, 0.007, 0.022),
      upperBlueCol: new THREE.Vector3(0.008, 0.016, 0.048),
      lavenderCol: new THREE.Vector3(0.018, 0.024, 0.068),
      roseCol: new THREE.Vector3(0.035, 0.030, 0.075),
      horizonCol: new THREE.Vector3(0.068, 0.048, 0.082), // Subtle warm-violet Tokyo city skyglow!
      antiHorizonCol: new THREE.Vector3(0.018, 0.026, 0.056),
      sunGlowWide: new THREE.Vector3(0.08, 0.12, 0.24),
      sunGlowTight: new THREE.Vector3(0.35, 0.44, 0.65),
      cloudSunLow: new THREE.Vector3(0.11, 0.12, 0.22),
      cloudSunHigh: new THREE.Vector3(0.09, 0.14, 0.26),
      cloudAmbBase: new THREE.Vector3(0.008, 0.010, 0.024),
      cloudAmbTop: new THREE.Vector3(0.016, 0.022, 0.046),
      groundBounce: new THREE.Vector3(0.012, 0.012, 0.018),
      starIntensity: 1.65,
      cloudCoverage: 0.72,
    },
    envIntensity: 0.26,
    hemiSky: 0x263c6e,
    hemiGround: 0x100e14,
    hemiIntensity: 0.24,
    sunColor: 0x7da0dc,
    sunIntensity: 0.30,
    fogColor: 0x090e1c,
    fogDensity: 0.0084,
    bgColor: 0x070b16,
    post: {
      keyValue: 0.135,
      minExposure: 0.72,
      maxExposure: 1.60,
      bloomThreshold: 1.05,
      bloomStrength: 0.26,
      grainIntensity: 0.015,
      shadowTint: new THREE.Vector3(0.88, 0.94, 1.12),
      highlightTint: new THREE.Vector3(1.08, 0.98, 0.90),
    },
  },
};

export function createSkyAndEnvironment(renderer, scene, initialKey = 'senja') {
  const bakeScene = new THREE.Scene();
  const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bakeMat = new THREE.ShaderMaterial({
    vertexShader: SKY_BAKE_VERT,
    fragmentShader: SKY_BAKE_FRAG,
    uniforms: {
      uSunDir: { value: new THREE.Vector3() },
      uEnvMode: { value: 0.0 },
      uZenithCol: { value: new THREE.Vector3() },
      uUpperBlueCol: { value: new THREE.Vector3() },
      uLavenderCol: { value: new THREE.Vector3() },
      uRoseCol: { value: new THREE.Vector3() },
      uHorizonCol: { value: new THREE.Vector3() },
      uAntiHorizonCol: { value: new THREE.Vector3() },
      uSunGlowWide: { value: new THREE.Vector3() },
      uSunGlowTight: { value: new THREE.Vector3() },
      uCloudSunLow: { value: new THREE.Vector3() },
      uCloudSunHigh: { value: new THREE.Vector3() },
      uCloudAmbBase: { value: new THREE.Vector3() },
      uCloudAmbTop: { value: new THREE.Vector3() },
      uGroundBounce: { value: new THREE.Vector3() },
      uStarIntensity: { value: 0.0 },
      uCloudCoverage: { value: 1.0 },
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const bakeQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeMat);
  bakeScene.add(bakeQuad);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  // Cache baked HDR sky & PMREM per time-of-day so switching is instant after 1st click!
  const bakeCache = new Map();

  function getOrBakePreset(presetKey) {
    if (bakeCache.has(presetKey)) {
      return bakeCache.get(presetKey);
    }
    const p = TIME_OF_DAY_PRESETS[presetKey] || TIME_OF_DAY_PRESETS.senja;
    const s = p.sky;
    bakeMat.uniforms.uSunDir.value.copy(p.sunDir);
    bakeMat.uniforms.uZenithCol.value.copy(s.zenithCol);
    bakeMat.uniforms.uUpperBlueCol.value.copy(s.upperBlueCol);
    bakeMat.uniforms.uLavenderCol.value.copy(s.lavenderCol);
    bakeMat.uniforms.uRoseCol.value.copy(s.roseCol);
    bakeMat.uniforms.uHorizonCol.value.copy(s.horizonCol);
    bakeMat.uniforms.uAntiHorizonCol.value.copy(s.antiHorizonCol);
    bakeMat.uniforms.uSunGlowWide.value.copy(s.sunGlowWide);
    bakeMat.uniforms.uSunGlowTight.value.copy(s.sunGlowTight);
    bakeMat.uniforms.uCloudSunLow.value.copy(s.cloudSunLow);
    bakeMat.uniforms.uCloudSunHigh.value.copy(s.cloudSunHigh);
    bakeMat.uniforms.uCloudAmbBase.value.copy(s.cloudAmbBase);
    bakeMat.uniforms.uCloudAmbTop.value.copy(s.cloudAmbTop);
    bakeMat.uniforms.uGroundBounce.value.copy(s.groundBounce);
    bakeMat.uniforms.uStarIntensity.value = s.starIntensity;
    bakeMat.uniforms.uCloudCoverage.value = s.cloudCoverage;

    const skyRT = new THREE.WebGLRenderTarget(1024, 512, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    });
    skyRT.texture.wrapS = THREE.RepeatWrapping;
    skyRT.texture.wrapT = THREE.ClampToEdgeWrapping;
    skyRT.texture.generateMipmaps = false;

    const envRT = new THREE.WebGLRenderTarget(384, 192, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    });
    envRT.texture.mapping = THREE.EquirectangularReflectionMapping;

    const prevToneMapping = renderer.toneMapping;
    const prevTarget = renderer.getRenderTarget();
    renderer.toneMapping = THREE.NoToneMapping;

    bakeMat.uniforms.uEnvMode.value = 0.0;
    renderer.setRenderTarget(skyRT);
    renderer.render(bakeScene, bakeCam);

    bakeMat.uniforms.uEnvMode.value = 1.0;
    renderer.setRenderTarget(envRT);
    renderer.render(bakeScene, bakeCam);

    renderer.setRenderTarget(prevTarget);
    const pmremTarget = pmremGenerator.fromEquirectangular(envRT.texture);
    renderer.toneMapping = prevToneMapping;

    envRT.dispose();

    const entry = { skyRT, pmremTarget };
    bakeCache.set(presetKey, entry);
    return entry;
  }

  const FAST_SKY_FRAG = /* glsl */ `
    precision highp float;
    uniform sampler2D tSky;
    uniform float uDrift;
    varying vec3 vWorldDir;
    const float PI = 3.14159265359;
    void main() {
      vec3 d = normalize(vWorldDir);
      float phi = atan(d.x, -d.z);
      float theta = asin(clamp(d.y, -1.0, 1.0));
      float u = fract(phi / (2.0 * PI) + 0.5 + uDrift * smoothstep(0.02, 0.25, d.y));
      float v = clamp(theta / PI + 0.5, 0.001, 0.999);
      gl_FragColor = vec4(texture2D(tSky, vec2(u, v)).rgb, 1.0);
    }
  `;

  const skyGeometry = new THREE.SphereGeometry(430, 36, 24);
  const skyMaterial = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: FAST_SKY_FRAG,
    uniforms: {
      tSky: { value: null },
      uDrift: { value: 0.0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });

  const skyMesh = new THREE.Mesh(skyGeometry, skyMaterial);
  skyMesh.name = 'DynamicSkyDome';
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -100;
  scene.add(skyMesh);

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const hemiLight = new THREE.HemisphereLight(0x5272b8, 0x1e1816, 0.42);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xff8c52, 0.72);
  sunLight.target.position.set(0, 0, -34);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.bias = -0.0008;
  sunLight.shadow.normalBias = 0.035;
  sunLight.shadow.camera.left = -65;
  sunLight.shadow.camera.right = 65;
  sunLight.shadow.camera.top = 65;
  sunLight.shadow.camera.bottom = -65;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 190;
  sunLight.shadow.camera.updateProjectionMatrix();

  scene.add(sunLight);
  scene.add(sunLight.target);

  scene.fog = new THREE.FogExp2(0x161a2e, 0.0068);

  let activeKey = initialKey;

  function setTimeOfDay(presetKey) {
    const key = TIME_OF_DAY_PRESETS[presetKey] ? presetKey : 'senja';
    activeKey = key;
    const p = TIME_OF_DAY_PRESETS[key];
    const { skyRT, pmremTarget } = getOrBakePreset(key);

    skyMaterial.uniforms.tSky.value = skyRT.texture;
    scene.environment = pmremTarget.texture;
    scene.environmentIntensity = p.envIntensity;
    scene.background = new THREE.Color(p.bgColor);

    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;

    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = p.sunIntensity;
    sunLight.position.copy(sunLight.target.position).addScaledVector(p.sunDir, 85);

    scene.fog.color.setHex(p.fogColor);
    scene.fog.density = p.fogDensity;

    // Re-bake static shadows once for the new sun direction
    renderer.shadowMap.needsUpdate = true;

    return p;
  }

  // Initialize default time-of-day immediately
  setTimeOfDay(initialKey);

  function update(time, camera) {
    skyMaterial.uniforms.uDrift.value = time * 0.00025;
    if (camera) {
      skyMesh.position.set(camera.position.x, 0, camera.position.z);
    }
  }

  return {
    skyMesh,
    hemiLight,
    sunLight,
    setTimeOfDay,
    getTimeOfDay: () => activeKey,
    update,
  };
}
