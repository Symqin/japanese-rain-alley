import * as THREE from 'three';

const SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldDir;

void main() {
  vWorldDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform float uTime;
uniform float uEnvMode;

varying vec3 vWorldDir;

const float PI = 3.14159265359;

// Fast, artifact-free 3D hash (Dave Hoskins)
float hash31(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

// Smooth 3D value noise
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

// 4-octave FBM with domain rotation to break axis alignment
float fbmCloud(vec3 p) {
  float value = 0.0;
  float amp = 0.52;
  // Orthogonal-ish rotation per octave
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

// Fast 2-octave FBM for directional shadow march
float fbmFast(vec3 p) {
  float v = 0.65 * noise3D(p);
  v += 0.35 * noise3D(p * 2.07 + vec3(11.3, 5.1, 19.7));
  return v;
}

// Interleaved gradient noise for banding-free raymarch jitter
float interleavedGradientNoise(vec2 screenPos) {
  vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
  return fract(magic.z * fract(dot(screenPos, magic.xy)));
}

// Henyey-Greenstein phase function
float phaseHG(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.001);
  return (1.0 - g2) / (4.0 * PI * pow(denom, 1.5));
}

// Dual-lobe cloud phase function (strong silver-lining forward scatter + soft backscatter)
float cloudPhase(float cosTheta) {
  float forward = phaseHG(cosTheta, 0.72);
  float medium  = phaseHG(cosTheta, 0.25);
  float back    = phaseHG(cosTheta, -0.22);
  return mix(mix(back, medium, 0.6), forward, 0.42);
}

// Twilight HDR sky gradient (linear space, >1.0 near sunset horizon)
vec3 computeSkyRadiance(vec3 dir, vec3 sunDir) {
  float elev = clamp(dir.y, 0.0, 1.0);
  float sunDot = dot(dir, sunDir);
  float sunAzimuth = clamp(dot(normalize(vec3(dir.x, 0.0, dir.z) + vec3(1e-5)), normalize(vec3(sunDir.x, 0.0, sunDir.z))), -1.0, 1.0);
  float sunSide = smoothstep(-0.45, 0.95, sunAzimuth);

  // Twilight vertical palette: crisp deep cobalt-indigo zenith transitioning through violet & rose to warm golden-coral horizon
  vec3 zenithCol     = vec3(0.014, 0.036, 0.135); // Deep crisp blue-indigo twilight zenith
  vec3 upperBlueCol  = vec3(0.038, 0.088, 0.275); // Clear post-rain twilight cobalt blue (visible in sky gaps!)
  vec3 lavenderCol   = vec3(0.115, 0.105, 0.285); // Cool twilight violet-blue band
  vec3 rosePinkCol   = vec3(0.420, 0.165, 0.275); // Magic-hour rose-pink lower band
  vec3 coralAmberCol = vec3(1.050, 0.360, 0.120); // Warm glowing coral-orange sunset horizon
  vec3 antiHorizon   = vec3(0.060, 0.085, 0.215); // Cool blue-slate opposite sun

  // Keep the upper twilight sky cleanly blue-indigo so orange/purple cumulus clouds POP against it!
  vec3 solarSky = mix(coralAmberCol, rosePinkCol, smoothstep(0.0, 0.11, elev));
  solarSky = mix(solarSky, lavenderCol, smoothstep(0.08, 0.23, elev));
  solarSky = mix(solarSky, upperBlueCol, smoothstep(0.18, 0.42, elev));
  solarSky = mix(solarSky, zenithCol, smoothstep(0.38, 0.88, elev));

  vec3 oppSky = mix(antiHorizon, upperBlueCol * 0.82, smoothstep(0.04, 0.34, elev));
  oppSky = mix(oppSky, zenithCol, smoothstep(0.34, 0.88, elev));

  vec3 sky = mix(oppSky, solarSky, pow(sunSide, 1.45));

  // Subtle low horizon golden afterglow peeking behind distant rooftops
  float sunCos = max(sunDot, 0.0);
  float wideGlow   = pow(sunCos, 8.0)  * smoothstep(0.24, 0.0, elev);
  float tightGlow  = pow(sunCos, 42.0) * smoothstep(0.18, 0.0, elev);
  sky += vec3(0.95, 0.32, 0.10) * wideGlow * 0.55;
  sky += vec3(1.85, 0.72, 0.24) * tightGlow * 0.65;

  return sky;
}

// Helper: smooth volumetric 3D ellipsoid lobe for sculpted towering cumulus thunderheads
float cumulusLobe(vec3 p, vec3 center, vec3 radii) {
  vec3 d = (p - center) / radii;
  float r2 = dot(d, d);
  return clamp(1.0 - r2, 0.0, 1.0);
}

// Volumetric 3D cumulus density field: sculpted towering hero cumulus thunderheads directly
// down the alley (-Z) + scattered twilight puffs across the dome, leaving crisp blue sky gaps!
float sampleCloudDensity(vec3 pos, float alt, vec3 rayDir, bool detailed) {
  vec3 wind = vec3(uTime * 0.010, 0.0, uTime * 0.006);
  // Local sky coordinates centered above the camera (alt = height above ground in cloud-shell units)
  vec3 p = vec3(pos.x, alt, pos.z);

  // 3D FBM domain-warping turns smooth ellipsoid lobes into photographic turbulent cauliflower cumulus billows!
  vec3 warpCoord = p * 0.32 + wind;
  vec3 warp = vec3(
    fbmFast(warpCoord + vec3(0.0, 1.7, 3.1)) - 0.5,
    fbmFast(warpCoord + vec3(5.2, 0.0, 2.4)) - 0.5,
    fbmFast(warpCoord + vec3(2.9, 4.3, 0.0)) - 0.5
  ) * 2.35;
  vec3 wp = p + warp;

  // 1) Sculpted hero towering cumulus cluster rising dramatically in the forward alley sky (-Z)
  float heroShape = 0.0;
  heroShape = max(heroShape, cumulusLobe(wp, vec3( 2.9, 3.2, -10.5), vec3(3.5, 2.0, 3.4)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3( 1.8, 4.7, -10.8), vec3(2.3, 2.1, 2.6)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3( 3.8, 5.1, -11.2), vec3(2.1, 2.2, 2.4)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3( 0.5, 2.9, -11.8), vec3(2.1, 1.4, 2.3)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3(-3.4, 3.6, -11.0), vec3(3.0, 1.9, 3.0)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3(-2.1, 4.9, -11.6), vec3(1.9, 1.8, 2.2)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3(-4.8, 4.4, -10.5), vec3(2.3, 1.9, 2.6)));
  heroShape = max(heroShape, cumulusLobe(wp, vec3(-0.3, 5.8, -9.2),  vec3(1.4, 1.2, 1.6)) * 0.78);

  // 2) Scattered natural cumulus clouds elsewhere around the 360-deg sky
  float h = clamp((alt - 1.5) / 5.8, 0.0, 1.0);
  float heightProfile = smoothstep(0.0, 0.16, h) * smoothstep(1.0, 0.25, h);
  vec2 macroCoord = p.xz * 0.12 + vec2(2.3, -1.7);
  float macroNoise = noise3D(vec3(macroCoord, 0.5)) * 0.65 + noise3D(vec3(macroCoord * 2.1, 1.4)) * 0.35;
  vec2 horizDir = normalize(vec2(rayDir.x, rayDir.z) + vec2(1e-5));
  float inHeroWindow = smoothstep(0.55, 0.92, -horizDir.y) * smoothstep(0.55, 0.18, abs(horizDir.x));
  float ambientCloud = smoothstep(0.56, 0.80, macroNoise) * heightProfile * (1.0 - inHeroWindow * 0.85) * 0.82;

  float baseField = max(heroShape, ambientCloud);
  if (baseField <= 0.02) return 0.0;

  // 3) Crisp multi-scale cauliflower FBM edge erosion!
  vec3 q = p * 0.48 + wind;
  float n1 = detailed ? fbmCloud(q) : fbmFast(q);
  float erosion = smoothstep(0.20, 0.80, n1);

  float density = baseField - (1.0 - erosion) * 0.58;
  if (detailed && density > 0.0) {
    float fineBillow = fbmFast(q * 2.8 - wind * 1.5);
    density -= (1.0 - fineBillow) * 0.24;
  }

  return clamp(density * 3.4, 0.0, 2.4);
}

// Compute sphere intersection distance from camera at (0, earthR, 0) along ray dir
float intersectCloudShell(vec3 dir, float earthR, float shellR) {
  float b = earthR * dir.y;
  float c = shellR * shellR - earthR * earthR;
  return -b + sqrt(max(b * b + c, 0.0));
}

void main() {
  vec3 dir = normalize(vWorldDir);
  vec3 sunDir = normalize(uSunDir);

  // Below horizon handling
  if (dir.y < 0.0) {
    vec3 horizonBase = computeSkyRadiance(normalize(vec3(dir.x, 0.001, dir.z)), sunDir);
    if (uEnvMode > 0.5) {
      float down = clamp(-dir.y, 0.0, 1.0);
      vec3 dampAsphalt = vec3(0.022, 0.020, 0.028);
      float wallSide = pow(abs(dir.x), 1.6) * smoothstep(0.85, 0.05, down);
      vec3 warmBounce = vec3(0.16, 0.08, 0.032) * wallSide;
      vec3 groundCol = mix(horizonBase * 0.24, dampAsphalt, smoothstep(0.0, 0.38, down)) + warmBounce;
      gl_FragColor = vec4(groundCol, 1.0);
    } else {
      vec3 fogBase = vec3(0.018, 0.022, 0.048);
      vec3 below = mix(horizonBase * 0.38, fogBase, smoothstep(0.0, 0.16, -dir.y));
      gl_FragColor = vec4(below, 1.0);
    }
    return;
  }

  vec3 skyCol = computeSkyRadiance(dir, sunDir);

  // Volumetric cloud shell raymarch spanning the sculpted cumulus altitudes
  const float EARTH_R = 60.0;
  const float CLOUD_BOT = 1.4;
  const float CLOUD_TOP = 7.4;

  float tStart = intersectCloudShell(dir, EARTH_R, EARTH_R + CLOUD_BOT);
  float tEnd   = intersectCloudShell(dir, EARTH_R, EARTH_R + CLOUD_TOP);
  float marchLen = min(tEnd - tStart, 18.0);

  const int STEPS = 20;
  float stepSize = marchLen / float(STEPS);

  float jitter = (uEnvMode > 0.5) ? 0.5 : interleavedGradientNoise(gl_FragCoord.xy);
  float t = tStart + stepSize * jitter;

  float cosTheta = dot(dir, sunDir);
  float phase = cloudPhase(cosTheta);

  // Dramatic magic-hour cumulus shading: fiery coral-orange & rose-pink lit edges vs rich deep purple-indigo cores!
  vec3 sunWarmLow  = vec3(2.80, 0.66, 0.18); // Fiery orange-gold lower/sunlit rims
  vec3 sunPinkHigh = vec3(1.55, 0.40, 0.52); // Rose-magenta lit upper cumulus peaks
  vec3 ambBase     = vec3(0.035, 0.030, 0.095); // Deep moody stormy violet-indigo shadowed belly
  vec3 ambTop      = vec3(0.105, 0.085, 0.220); // Rich slate-violet mid-upper shadow

  vec3 cloudLight = vec3(0.0);
  float transmittance = 1.0;

  if (dir.y > 0.008) {
    vec3 camOrigin = vec3(0.0, EARTH_R, 0.0);

    for (int i = 0; i < STEPS; i++) {
      vec3 pos = camOrigin + dir * t;
      float alt = length(pos) - EARTH_R;
      float h = clamp((alt - CLOUD_BOT) / (CLOUD_TOP - CLOUD_BOT), 0.0, 1.0);

      float density = sampleCloudDensity(pos, alt, dir, true);

      if (density > 0.005) {
        // 4-step directional light march from lower-left for sculpted dramatic 3D billow contrast!
        float lightDepth = 0.0;
        float lightStep = 0.45;
        vec3 cloudSunDir = normalize(vec3(-0.62, -0.10, -0.78));
        for (int j = 0; j < 4; j++) {
          vec3 lPos = pos + cloudSunDir * (lightStep * (float(j) + 0.5));
          float lAlt = length(lPos) - EARTH_R;
          if (lAlt > CLOUD_BOT && lAlt < CLOUD_TOP) {
            lightDepth += sampleCloudDensity(lPos, lAlt, dir, false) * lightStep;
          }
          lightStep *= 1.48;
        }

        // High-contrast volumetric self-shadowing: deep stormy violet crevices vs glowing orange-pink sunlit flanks!
        float directTrans = exp(-lightDepth * 2.45);
        float multiScatter = exp(-lightDepth * 0.55) * 0.14;
        float beer = max(directTrans, multiScatter);
        float powder = mix(1.0, 1.0 - exp(-density * stepSize * 4.2), 0.55);

        vec3 sunColor = mix(sunWarmLow, sunPinkHigh, smoothstep(0.15, 0.78, h));
        float sunsetProximity = smoothstep(-0.35, 0.92, cosTheta);
        sunColor *= mix(0.45, 1.25, sunsetProximity);

        vec3 ambientColor = mix(ambBase, ambTop, smoothstep(0.08, 0.88, h));
        ambientColor += vec3(0.15, 0.042, 0.068) * (1.0 - h) * smoothstep(0.0, 0.85, sunsetProximity);

        vec3 scattering = sunColor * (beer * (0.48 + phase * 1.90) * powder) + ambientColor;

        float sigmaT = 1.05;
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

  // Subtle upper-sky cirrus wisps catching rose-amber afterglow
  if (dir.y > 0.05) {
    float tCirrus = intersectCloudShell(dir, EARTH_R, EARTH_R + 9.2);
    vec3 cPos = dir * tCirrus;
    vec3 cCoord = vec3(cPos.xz * 0.09 + vec2(uTime * 0.004, -uTime * 0.003), 3.7);
    float wisp = fbmFast(cCoord * vec3(1.8, 0.7, 1.0));
    float wispMask = smoothstep(0.60, 0.86, wisp) * smoothstep(0.05, 0.22, dir.y) * smoothstep(0.90, 0.30, dir.y);
    vec3 cirrusCol = mix(vec3(0.38, 0.16, 0.32), vec3(1.45, 0.52, 0.28), smoothstep(-0.2, 0.85, cosTheta));
    skyCol = mix(skyCol, cirrusCol, wispMask * 0.25);
  }

  float cloudDistFade = smoothstep(0.01, 0.08, dir.y);
  vec3 finalColor = mix(skyCol, skyCol * transmittance + cloudLight, cloudDistFade);

  gl_FragColor = vec4(finalColor, 1.0);
}
`;

/**
 * Creates the twilight HDR volumetric sky dome, baked HDR PMREM environment map,
 * hemisphere indirect fill light, directional sunset key light with soft shadows,
 * and exponential twilight atmospheric fog.
 *
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Scene} scene
 * @returns {{
 *   skyMesh: THREE.Mesh,
 *   envMap: THREE.Texture,
 *   sunDirection: THREE.Vector3,
 *   hemiLight: THREE.HemisphereLight,
 *   sunLight: THREE.DirectionalLight,
 *   update: (time: number, camera?: THREE.Camera) => void
 * }}
 */
export function createSkyAndEnvironment(renderer, scene) {
  // Low golden-to-blue-hour sun behind the distant alley horizon (-Z)
  const sunDirection = new THREE.Vector3(-0.18, 0.09, -0.98).normalize();

  // Pre-bake the 3D volumetric twilight cumulus cloud sky ONCE into a high-res HDR equirectangular texture
  // so both main camera & planar reflection pass sample it in 0.1ms at 60 FPS with zero raymarch dithering!
  const BAKE_VERT = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  // Equirectangular wrapper around SKY_FRAGMENT_SHADER: maps uv -> spherical direction
  const bakeFragment = SKY_FRAGMENT_SHADER
    .replace('varying vec3 vWorldDir;', 'varying vec2 vUv;')
    .replace(
      'vec3 dir = normalize(vWorldDir);',
      `float phi = (vUv.x - 0.5) * 2.0 * PI;
  float theta = (vUv.y - 0.5) * PI;
  vec3 dir = normalize(vec3(cos(theta) * sin(phi), sin(theta), -cos(theta) * cos(phi)));`
    )
    .replace('const int STEPS = 20;', 'const int STEPS = 28;')
    .replace(
      'float jitter = (uEnvMode > 0.5) ? 0.5 : interleavedGradientNoise(gl_FragCoord.xy);',
      'float jitter = 0.5;'
    );

  const skyBakeRT = new THREE.WebGLRenderTarget(1536, 768, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    stencilBuffer: false,
  });
  skyBakeRT.texture.wrapS = THREE.RepeatWrapping;
  skyBakeRT.texture.wrapT = THREE.ClampToEdgeWrapping;
  skyBakeRT.texture.generateMipmaps = false;

  const bakeScene = new THREE.Scene();
  const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bakeMat = new THREE.ShaderMaterial({
    vertexShader: BAKE_VERT,
    fragmentShader: bakeFragment,
    uniforms: {
      uSunDir: { value: sunDirection.clone() },
      uTime: { value: 0.0 },
      uEnvMode: { value: 0.0 },
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const bakeQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeMat);
  bakeScene.add(bakeQuad);

  const prevToneMapping = renderer.toneMapping;
  const prevTarget = renderer.getRenderTarget();
  renderer.toneMapping = THREE.NoToneMapping;

  // 1) Bake display sky dome HDR equirectangular map
  renderer.setRenderTarget(skyBakeRT);
  renderer.render(bakeScene, bakeCam);

  // 2) Bake PMREM environment map (with warm damp alley bounce in lower hemisphere)
  const envBakeRT = new THREE.WebGLRenderTarget(512, 256, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    stencilBuffer: false,
  });
  envBakeRT.texture.mapping = THREE.EquirectangularReflectionMapping;
  bakeMat.uniforms.uEnvMode.value = 1.0;
  renderer.setRenderTarget(envBakeRT);
  renderer.render(bakeScene, bakeCam);

  renderer.setRenderTarget(prevTarget);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();
  const pmremTarget = pmremGenerator.fromEquirectangular(envBakeRT.texture);
  const envMap = pmremTarget.texture;
  scene.environment = envMap;

  renderer.toneMapping = prevToneMapping;

  // Clean up temporary bake helpers (keep skyBakeRT & pmremTarget alive)
  pmremGenerator.dispose();
  envBakeRT.dispose();
  bakeQuad.geometry.dispose();
  bakeMat.dispose();

  // Lightning-fast HDR equirectangular sky dome sampling the pre-baked 3D cumulus sky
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

  const skyGeometry = new THREE.SphereGeometry(450, 40, 28);
  const skyMaterial = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: FAST_SKY_FRAG,
    uniforms: {
      tSky: { value: skyBakeRT.texture },
      uDrift: { value: 0.0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });

  const skyMesh = new THREE.Mesh(skyGeometry, skyMaterial);
  skyMesh.name = 'TwilightVolumetricSky';
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -100;
  scene.add(skyMesh);

  // Deep moody blue-hour IBL intensity so shadowed facades stay atmospheric while wet reflections pop
  scene.environmentIntensity = 0.52;

  // Enable soft shadows on renderer
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // Cool crisp twilight sky / dark damp ground indirect fill
  const hemiLight = new THREE.HemisphereLight(0x5272b8, 0x1e1816, 0.42);
  hemiLight.name = 'TwilightHemiLight';
  scene.add(hemiLight);

  // Low grazing warm sunset directional key light positioned along sunDirection * 60
  const sunLight = new THREE.DirectionalLight(0xff8c52, 0.72);
  sunLight.name = 'SunsetDirectionalLight';
  sunLight.target.position.set(3, 0, -20);
  sunLight.position.copy(sunLight.target.position).addScaledVector(sunDirection, 60);
  sunLight.castShadow = true;

  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.bias = -0.0008;
  sunLight.shadow.normalBias = 0.035;
  sunLight.shadow.camera.left = -30;
  sunLight.shadow.camera.right = 35;
  sunLight.shadow.camera.top = 30;
  sunLight.shadow.camera.bottom = -30;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 140;
  sunLight.shadow.camera.updateProjectionMatrix();

  scene.add(sunLight);
  scene.add(sunLight.target);

  // Subtle deep twilight atmospheric haze (keeps foreground crisp & rich)
  scene.fog = new THREE.FogExp2(0x161a2e, 0.0075);

  function update(time, camera) {
    // Ultra-subtle slow cloud drift across the sky
    skyMaterial.uniforms.uDrift.value = time * 0.00025;
    if (camera) {
      skyMesh.position.set(camera.position.x, 0, camera.position.z);
    }
  }

  return {
    skyMesh,
    envMap,
    sunDirection,
    hemiLight,
    sunLight,
    update,
  };
}

