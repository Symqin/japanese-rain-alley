import * as THREE from 'three';

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Pass 1: Anti-flicker 9-tap area-averaged log-luminance downsample into 16x16 meter grid.
// Sampling 9 points across each 1/16 cell + 8x8 bilinear read in ADAPT covers 100% of the frame smoothly!
const LOG_LUM_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
varying vec2 vUv;

void main() {
  const float cellStep = 1.0 / 48.0;
  float sumLum = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 sampleUv = clamp(vUv + vec2(float(x), float(y)) * cellStep, vec2(0.002), vec2(0.998));
      vec3 c = max(texture2D(tScene, sampleUv).rgb, vec3(0.0));
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // Soft-clamp extreme emissive/specular spikes per-tap so one lamp never pumps whole-scene exposure
      sumLum += clamp(l, 0.025, 2.0);
    }
  }
  float avgLum = sumLum / 9.0;
  float logLum = log2(max(avgLum, 0.025));
  gl_FragColor = vec4(logLum, avgLum, 0.0, 1.0);
}
`;

// Pass 2: 1x1 GPU Auto-Exposure adaptation ping-pong shader (smooth cinema iris, zero CPU stall)
const ADAPT_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tLogLum;
uniform sampler2D tPrevExposure;
uniform float uAdaptFactor;
uniform float uKeyValue;
uniform float uMinExposure;
uniform float uMaxExposure;
uniform float uInit;

void main() {
  // Wide smooth average across 8x8 tap grid over the 32x32 log-luminance buffer
  float sumLog = 0.0;
  float sumWeight = 0.0;
  for (int y = 0; y < 8; y++) {
    for (int x = 0; x < 8; x++) {
      vec2 uv = (vec2(float(x), float(y)) + 0.5) / 8.0;
      vec2 d = uv - 0.5;
      float w = exp(-dot(d, d) * 2.2);
      sumLog += texture2D(tLogLum, uv).r * w;
      sumWeight += w;
    }
  }
  float avgLogLum = sumLog / max(sumWeight, 0.001);
  float avgLum = exp2(avgLogLum);
  float targetExp = clamp(uKeyValue / max(avgLum, 0.03), uMinExposure, uMaxExposure);

  float prevExp = texture2D(tPrevExposure, vec2(0.5)).r;
  if (uInit > 0.5 || prevExp <= 0.001) {
    prevExp = targetExp;
  }
  float adapted = mix(prevExp, targetExp, uAdaptFactor);
  gl_FragColor = vec4(adapted, avgLum, targetExp, 1.0);
}
`;

// Pass 3: Anti-flicker 5-tap Karis-weighted soft-knee HDR bright extraction for bloom.
// Covers the full 4x4 source pixel footprint so thin bright lamps/puddle glints never strobe when walking!
const BRIGHT_EXTRACT_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
uniform sampler2D tExposure;
uniform vec2 uSrcTexelSize;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;

vec3 extractBright(vec3 hdr) {
  float br = max(hdr.r, max(hdr.g, hdr.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = (soft * soft) / (4.0 * uKnee + 0.00001);
  float contrib = max(soft, br - uThreshold) / max(br, 0.0001);
  return min(hdr * max(contrib, 0.0), vec3(8.0));
}

float karisWeight(vec3 c) {
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return 1.0 / (1.0 + luma);
}

void main() {
  float exposure = texture2D(tExposure, vec2(0.5)).r;
  vec2 d = uSrcTexelSize * 1.25;

  vec3 c0 = max(texture2D(tScene, vUv).rgb, vec3(0.0)) * exposure;
  vec3 c1 = max(texture2D(tScene, clamp(vUv + vec2(-d.x, -d.y), 0.001, 0.999)).rgb, vec3(0.0)) * exposure;
  vec3 c2 = max(texture2D(tScene, clamp(vUv + vec2( d.x, -d.y), 0.001, 0.999)).rgb, vec3(0.0)) * exposure;
  vec3 c3 = max(texture2D(tScene, clamp(vUv + vec2(-d.x,  d.y), 0.001, 0.999)).rgb, vec3(0.0)) * exposure;
  vec3 c4 = max(texture2D(tScene, clamp(vUv + vec2( d.x,  d.y), 0.001, 0.999)).rgb, vec3(0.0)) * exposure;

  vec3 b0 = extractBright(c0);
  vec3 b1 = extractBright(c1);
  vec3 b2 = extractBright(c2);
  vec3 b3 = extractBright(c3);
  vec3 b4 = extractBright(c4);

  float w0 = karisWeight(b0) * 0.40;
  float w1 = karisWeight(b1) * 0.15;
  float w2 = karisWeight(b2) * 0.15;
  float w3 = karisWeight(b3) * 0.15;
  float w4 = karisWeight(b4) * 0.15;

  vec3 bloom = (b0 * w0 + b1 * w1 + b2 * w2 + b3 * w3 + b4 * w4) / max(w0 + w1 + w2 + w3 + w4, 0.0001);
  gl_FragColor = vec4(bloom, 1.0);
}
`;

// Pass 4: Separable Gaussian blur for multi-scale bloom pyramid
const BLOOM_BLUR_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tInput;
uniform vec2 uDirection;
uniform vec2 uTexelSize;
varying vec2 vUv;

void main() {
  vec2 stepUv = uDirection * uTexelSize;
  vec3 sum = texture2D(tInput, vUv).rgb * 0.2270270270;
  sum += texture2D(tInput, clamp(vUv + stepUv * 1.3846153846, 0.001, 0.999)).rgb * 0.3162162162;
  sum += texture2D(tInput, clamp(vUv - stepUv * 1.3846153846, 0.001, 0.999)).rgb * 0.3162162162;
  sum += texture2D(tInput, clamp(vUv + stepUv * 3.2307692308, 0.001, 0.999)).rgb * 0.0702702703;
  sum += texture2D(tInput, clamp(vUv - stepUv * 3.2307692308, 0.001, 0.999)).rgb * 0.0702702703;
  gl_FragColor = vec4(sum, 1.0);
}
`;

// Pass 5: Bodycam Final Composite (optional crisp FXAA when MSAA=0, subtle barrel distortion, CA,
// Auto-Exposure, crisp multi-scale Bloom, AgX Filmic, Grain, Vignette)
const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
uniform sampler2D tBloom0;
uniform sampler2D tBloom1;
uniform sampler2D tBloom2;
uniform sampler2D tExposure;
uniform vec2 uResolution;
uniform float uTime;
uniform float uBloomStrength;
uniform vec3 uBloomWeights;
uniform float uDistortion;
uniform float uChromaticAberration;
uniform float uGrainIntensity;
uniform float uVignetteStrength;
uniform float uUseFxaa;
uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;

varying vec2 vUv;

// Subtle wide-angle lens barrel distortion (zoomed slightly to eliminate black edges)
vec2 distortUv(vec2 uv, float k1) {
  vec2 centered = uv * 2.0 - 1.0;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 scaled = vec2(centered.x * aspect, centered.y);
  float r2 = dot(scaled, scaled) / (aspect * aspect + 1.0);
  float zoom = 1.0 / (1.0 + k1 * 0.85);
  vec2 d = centered * (1.0 + k1 * r2) * zoom;
  return d * 0.5 + 0.5;
}

// Lightweight edge-directed FXAA in HDR space (active only on Fast mode where MSAA=0; preserves detail!)
vec3 sampleSceneFxaa(vec2 uv) {
  vec2 px = 1.0 / max(uResolution, vec2(1.0));
  vec3 rgbM  = max(texture2D(tScene, uv).rgb, vec3(0.0));
  vec3 rgbNW = max(texture2D(tScene, clamp(uv + vec2(-px.x, -px.y), 0.001, 0.999)).rgb, vec3(0.0));
  vec3 rgbNE = max(texture2D(tScene, clamp(uv + vec2( px.x, -px.y), 0.001, 0.999)).rgb, vec3(0.0));
  vec3 rgbSW = max(texture2D(tScene, clamp(uv + vec2(-px.x,  px.y), 0.001, 0.999)).rgb, vec3(0.0));
  vec3 rgbSE = max(texture2D(tScene, clamp(uv + vec2( px.x,  px.y), 0.001, 0.999)).rgb, vec3(0.0));

  vec3 lumaW = vec3(0.299, 0.587, 0.114);
  // Tone-compress luma for edge detection so HDR lights don't over-blur
  float lumaM  = dot(rgbM  / (1.0 + rgbM),  lumaW);
  float lumaNW = dot(rgbNW / (1.0 + rgbNW), lumaW);
  float lumaNE = dot(rgbNE / (1.0 + rgbNE), lumaW);
  float lumaSW = dot(rgbSW / (1.0 + rgbSW), lumaW);
  float lumaSE = dot(rgbSE / (1.0 + rgbSE), lumaW);

  float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
  float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
  float range = lumaMax - lumaMin;
  if (range < max(0.06, lumaMax * 0.14)) {
    return rgbM;
  }

  vec2 dir;
  dir.x = -((lumaNW + lumaNE) - (lumaSW + lumaSE));
  dir.y =  ((lumaNW + lumaSW) - (lumaNE + lumaSE));
  float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
  float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
  dir = clamp(dir * rcpDirMin, vec2(-4.0), vec2(4.0)) * px;

  vec3 rgbA = 0.5 * (
    max(texture2D(tScene, clamp(uv + dir * (1.0 / 3.0 - 0.5), 0.001, 0.999)).rgb, vec3(0.0)) +
    max(texture2D(tScene, clamp(uv + dir * (2.0 / 3.0 - 0.5), 0.001, 0.999)).rgb, vec3(0.0))
  );
  return mix(rgbM, rgbA, 0.72);
}

// AgX-inspired Filmic Tone Mapping (preserves glowing warm sunset & tungsten hues without clipping to flat yellow)
vec3 agxDefaultContrastApprox(vec3 x) {
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return + 15.5     * x4 * x2
         - 40.14    * x4 * x
         + 31.96    * x4
         - 6.868    * x2 * x
         + 0.4298   * x2
         + 0.1191   * x
         - 0.00232;
}

vec3 toneMapAgX(vec3 val) {
  const mat3 agx_mat = mat3(
    0.842479062253094, 0.0423282422610123, 0.0423756549057051,
    0.0784335999999992, 0.878468636469772, 0.0784336,
    0.0792237451477643, 0.0791661274605434, 0.879142973793104
  );
  const mat3 agx_mat_inv = mat3(
    1.19687900512017, -0.0528968517574562, -0.0529716355144438,
    -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
    -0.0990297440797205, -0.0989611768448433, 1.15107367264116
  );

  val = max(val, vec3(0.0));
  val = agx_mat * val;
  const float minEv = -12.47393;
  const float maxEv = 4.026069;
  val = clamp(log2(max(val, vec3(1e-6))), minEv, maxEv);
  val = (val - minEv) / (maxEv - minEv);
  val = agxDefaultContrastApprox(val);
  val = agx_mat_inv * val;
  return clamp(val, 0.0, 1.0);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uv = distortUv(vUv, uDistortion);
  vec2 centered = uv * 2.0 - 1.0;
  float r2 = dot(centered, centered);

  // Subtle lateral chromatic aberration toward frame edges
  vec2 caOffset = centered * (uChromaticAberration * r2);
  vec2 uvR = clamp(uv + caOffset, 0.001, 0.999);
  vec2 uvG = clamp(uv, 0.001, 0.999);
  vec2 uvB = clamp(uv - caOffset, 0.001, 0.999);

  float exposure = texture2D(tExposure, vec2(0.5)).r;

  vec3 hdrColor;
  if (uUseFxaa > 0.5) {
    vec3 base = sampleSceneFxaa(uvG);
    hdrColor.r = mix(base.r, max(texture2D(tScene, uvR).r, 0.0), 0.5);
    hdrColor.g = base.g;
    hdrColor.b = mix(base.b, max(texture2D(tScene, uvB).b, 0.0), 0.5);
  } else {
    hdrColor.r = texture2D(tScene, uvR).r;
    hdrColor.g = texture2D(tScene, uvG).g;
    hdrColor.b = texture2D(tScene, uvB).b;
  }
  hdrColor = max(hdrColor, vec3(0.0)) * exposure;

  // Crisp multi-scale optical bloom (balanced weights so 2-level & 3-level never double-count)
  vec3 b0 = texture2D(tBloom0, uvG).rgb;
  vec3 b1 = texture2D(tBloom1, uvG).rgb;
  vec3 b2 = texture2D(tBloom2, uvG).rgb;
  vec3 bloom = b0 * uBloomWeights.x + b1 * uBloomWeights.y + b2 * uBloomWeights.z;

  hdrColor += bloom * uBloomStrength;

  // AgX Filmic tone mapping (outputs display-referred [0,1])
  vec3 col = toneMapAgX(hdrColor);

  // Photographic twilight color grading: deep crisp shadows, rich warm highlights, vibrant magic-hour color separation
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, 1.18);
  col = max(col - vec3(0.012), vec3(0.0)) * 1.04;

  col *= mix(uShadowTint, uHighlightTint, smoothstep(0.06, 0.72, luma));

  // Crisp photographic S-curve contrast
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.28);

  // Optical lens vignette
  float vig = 1.0 - smoothstep(0.42, 1.50, r2) * uVignetteStrength;
  col *= vig;

  // Natural animated ISO-1600 bodycam film grain (stronger in shadows, subtle in highlights)
  vec2 grainSeed = floor(gl_FragCoord.xy) + vec2(fract(uTime * 23.7) * 517.0, fract(uTime * 17.3) * 311.0);
  float n1 = hash12(grainSeed);
  float n2 = hash12(grainSeed + vec2(17.1, 31.7));
  float grain = (n1 + n2 - 1.0);
  float shadowWeight = mix(1.45, 0.30, smoothstep(0.04, 0.72, luma));
  col += grain * uGrainIntensity * shadowWeight;

  // Linear -> sRGB encoding
  col = clamp(col, 0.0, 1.0);
  vec3 srgb = mix(
    col * 12.92,
    1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055,
    step(vec3(0.0031308), col)
  );

  gl_FragColor = vec4(srgb, 1.0);
}
`;

export function createPostProcessor(renderer, width, height, initialSamples = 2) {
  renderer.toneMapping = THREE.NoToneMapping;

  let curW = Math.max(2, Math.round(width));
  let curH = Math.max(2, Math.round(height));
  let curSamples = renderer.capabilities.isWebGL2 ? initialSamples : 0;

  const config = {
    keyValue: 0.165,
    minExposure: 0.62,
    maxExposure: 1.38,
    adaptSpeedUp: 0.85,
    adaptSpeedDown: 1.15,
    bloomThreshold: 1.25,
    bloomKnee: 0.42,
    bloomStrength: 0.20,
    distortion: 0.036,
    chromaticAberration: 0.0011,
    grainIntensity: 0.011,
    vignetteStrength: 0.32,
    bloomLevelsActive: 3, // 2 or 3
  };

  function makeSceneTarget(tw, th, samples) {
    return new THREE.WebGLRenderTarget(tw, th, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      samples,
    });
  }

  // Main MSAA HDR target (WebGL2)
  let sceneTarget = makeSceneTarget(curW, curH, curSamples);

  // 16x16 log-luminance target (8x8 bilinear read in ADAPT covers 100% of texels with zero gaps)
  const logLumTarget = new THREE.WebGLRenderTarget(16, 16, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  });

  // 1x1 ping-pong exposure targets
  const adaptTargets = [
    new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    }),
    new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    }),
  ];
  let adaptIndex = 0;
  let needsAdaptInit = true;

  // 3-level bloom pyramid starting at 1/4 res (1/4, 1/8, 1/16)
  function makeBloomPair(bw, bh) {
    const opts = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    };
    return {
      a: new THREE.WebGLRenderTarget(Math.max(2, bw), Math.max(2, bh), opts),
      b: new THREE.WebGLRenderTarget(Math.max(2, bw), Math.max(2, bh), opts),
    };
  }

  const bloomLevels = [
    makeBloomPair(curW >> 2, curH >> 2),
    makeBloomPair(curW >> 3, curH >> 3),
    makeBloomPair(curW >> 4, curH >> 4),
  ];

  // Fullscreen pass helpers
  const fsScene = new THREE.Scene();
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  fsScene.add(fsQuad);

  const logLumMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: LOG_LUM_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: { tScene: { value: sceneTarget.texture } },
  });

  const adaptMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: ADAPT_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tLogLum: { value: logLumTarget.texture },
      tPrevExposure: { value: adaptTargets[0].texture },
      uAdaptFactor: { value: 0.05 },
      uKeyValue: { value: config.keyValue },
      uMinExposure: { value: config.minExposure },
      uMaxExposure: { value: config.maxExposure },
      uInit: { value: 1.0 },
    },
  });

  const brightMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BRIGHT_EXTRACT_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tScene: { value: sceneTarget.texture },
      tExposure: { value: adaptTargets[0].texture },
      uSrcTexelSize: { value: new THREE.Vector2(1 / curW, 1 / curH) },
      uThreshold: { value: config.bloomThreshold },
      uKnee: { value: config.bloomKnee },
    },
  });

  const blurMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BLOOM_BLUR_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tInput: { value: null },
      uDirection: { value: new THREE.Vector2(1, 0) },
      uTexelSize: { value: new THREE.Vector2(1 / Math.max(2, curW >> 2), 1 / Math.max(2, curH >> 2)) },
    },
  });

  const compositeMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: COMPOSITE_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tScene: { value: sceneTarget.texture },
      tBloom0: { value: bloomLevels[0].a.texture },
      tBloom1: { value: bloomLevels[1].a.texture },
      tBloom2: { value: bloomLevels[2].a.texture },
      tExposure: { value: adaptTargets[0].texture },
      uResolution: { value: new THREE.Vector2(curW, curH) },
      uTime: { value: 0 },
      uBloomStrength: { value: config.bloomStrength },
      uBloomWeights: { value: new THREE.Vector3(0.45, 0.35, 0.25) },
      uDistortion: { value: config.distortion },
      uChromaticAberration: { value: config.chromaticAberration },
      uGrainIntensity: { value: config.grainIntensity },
      uVignetteStrength: { value: config.vignetteStrength },
      uUseFxaa: { value: curSamples === 0 ? 1.0 : 0.0 },
      uShadowTint: { value: new THREE.Vector3(0.92, 0.96, 1.07) },
      uHighlightTint: { value: new THREE.Vector3(1.05, 1.00, 0.94) },
    },
  });

  let elapsed = 0;
  let hudExposure = 1.0;
  let hudSampleTimer = 0;
  let lastSceneCalls = 0;
  let lastSceneTriangles = 0;
  const tmpForward = new THREE.Vector3();

  function renderPass(material, target) {
    fsQuad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(fsScene, fsCam);
  }

  function setSize(nw, nh) {
    curW = Math.max(2, Math.round(nw));
    curH = Math.max(2, Math.round(nh));
    sceneTarget.setSize(curW, curH);
    bloomLevels[0].a.setSize(Math.max(2, curW >> 2), Math.max(2, curH >> 2));
    bloomLevels[0].b.setSize(Math.max(2, curW >> 2), Math.max(2, curH >> 2));
    bloomLevels[1].a.setSize(Math.max(2, curW >> 3), Math.max(2, curH >> 3));
    bloomLevels[1].b.setSize(Math.max(2, curW >> 3), Math.max(2, curH >> 3));
    bloomLevels[2].a.setSize(Math.max(2, curW >> 4), Math.max(2, curH >> 4));
    bloomLevels[2].b.setSize(Math.max(2, curW >> 4), Math.max(2, curH >> 4));
    brightMat.uniforms.uSrcTexelSize.value.set(1 / curW, 1 / curH);
    compositeMat.uniforms.uResolution.value.set(curW, curH);
  }

  function setSamples(samples) {
    const nextSamples = renderer.capabilities.isWebGL2 ? samples : 0;
    compositeMat.uniforms.uUseFxaa.value = nextSamples === 0 ? 1.0 : 0.0;
    if (nextSamples === curSamples) return;
    curSamples = nextSamples;
    const oldTarget = sceneTarget;
    sceneTarget = makeSceneTarget(curW, curH, curSamples);
    oldTarget.dispose();
  }

  function setConfig(partial) {
    Object.assign(config, partial);
    adaptMat.uniforms.uKeyValue.value = config.keyValue;
    adaptMat.uniforms.uMinExposure.value = config.minExposure;
    adaptMat.uniforms.uMaxExposure.value = config.maxExposure;
    brightMat.uniforms.uThreshold.value = config.bloomThreshold;
    brightMat.uniforms.uKnee.value = config.bloomKnee;
    compositeMat.uniforms.uBloomStrength.value = config.bloomStrength;
    compositeMat.uniforms.uDistortion.value = config.distortion;
    compositeMat.uniforms.uChromaticAberration.value = config.chromaticAberration;
    compositeMat.uniforms.uGrainIntensity.value = config.grainIntensity;
    compositeMat.uniforms.uVignetteStrength.value = config.vignetteStrength;
    if (partial.shadowTint) {
      compositeMat.uniforms.uShadowTint.value.copy(partial.shadowTint);
    }
    if (partial.highlightTint) {
      compositeMat.uniforms.uHighlightTint.value.copy(partial.highlightTint);
    }
    if (partial.resetExposure) {
      needsAdaptInit = true;
    }
    if (config.bloomLevelsActive <= 1) {
      compositeMat.uniforms.uBloomWeights.value.set(0.72, 0.0, 0.0);
    } else if (config.bloomLevelsActive <= 2) {
      compositeMat.uniforms.uBloomWeights.value.set(0.55, 0.35, 0.0);
    } else {
      compositeMat.uniforms.uBloomWeights.value.set(0.42, 0.34, 0.24);
    }
  }

  function render(scene, camera, dt = 0.016) {
    elapsed += dt;
    hudSampleTimer += dt;

    // 1) Render 3D scene into HDR buffer
    renderer.setRenderTarget(sceneTarget);
    renderer.clear();
    renderer.render(scene, camera);
    lastSceneCalls = renderer.info.render.calls;
    lastSceneTriangles = renderer.info.render.triangles;

    // 2) Downsample anti-flicker area-averaged log-luminance
    logLumMat.uniforms.tScene.value = sceneTarget.texture;
    renderPass(logLumMat, logLumTarget);

    // 3) Update 1x1 GPU Auto-Exposure ping-pong target
    const prevAdapt = adaptTargets[adaptIndex];
    const nextAdapt = adaptTargets[1 - adaptIndex];
    adaptMat.uniforms.tPrevExposure.value = prevAdapt.texture;
    adaptMat.uniforms.uAdaptFactor.value = 1.0 - Math.exp(-dt * config.adaptSpeedUp);
    adaptMat.uniforms.uInit.value = needsAdaptInit ? 1.0 : 0.0;
    renderPass(adaptMat, nextAdapt);
    adaptIndex = 1 - adaptIndex;
    needsAdaptInit = false;

    const currentExpTex = adaptTargets[adaptIndex].texture;

    // Lightweight HUD exposure estimate
    if (hudSampleTimer > 0.08) {
      hudSampleTimer = 0;
      tmpForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const pitchBias = THREE.MathUtils.clamp(tmpForward.y, -0.5, 0.7);
      const estTarget = THREE.MathUtils.clamp(
        1.10 - pitchBias * 0.55,
        config.minExposure,
        config.maxExposure
      );
      hudExposure = THREE.MathUtils.lerp(hudExposure, estTarget, 0.12);
    }

    // 4) Extract HDR bright areas with 5-tap Karis anti-flicker box filter into bloom level 0
    brightMat.uniforms.tScene.value = sceneTarget.texture;
    brightMat.uniforms.tExposure.value = currentExpTex;
    renderPass(brightMat, bloomLevels[0].a);

    // 5) Separable Gaussian blur pyramid
    const activeLevels = Math.max(1, Math.min(bloomLevels.length, config.bloomLevelsActive));
    for (let i = 0; i < activeLevels; i++) {
      const lvl = bloomLevels[i];
      const srcTex = i === 0 ? lvl.a.texture : bloomLevels[i - 1].a.texture;
      const texW = lvl.a.width;
      const texH = lvl.a.height;
      const spread = 1.05 + i * 0.30;

      blurMat.uniforms.tInput.value = srcTex;
      blurMat.uniforms.uTexelSize.value.set(1 / texW, 1 / texH);
      blurMat.uniforms.uDirection.value.set(spread, 0);
      renderPass(blurMat, lvl.b);

      blurMat.uniforms.tInput.value = lvl.b.texture;
      blurMat.uniforms.uDirection.value.set(0, spread);
      renderPass(blurMat, lvl.a);
    }

    // 6) Final Bodycam Composite to screen
    compositeMat.uniforms.tScene.value = sceneTarget.texture;
    compositeMat.uniforms.tBloom0.value = bloomLevels[0].a.texture;
    compositeMat.uniforms.tBloom1.value = bloomLevels[Math.min(1, activeLevels - 1)].a.texture;
    compositeMat.uniforms.tBloom2.value = bloomLevels[activeLevels - 1].a.texture;
    compositeMat.uniforms.tExposure.value = currentExpTex;
    compositeMat.uniforms.uTime.value = elapsed;
    renderPass(compositeMat, null);
  }

  function getExposure() {
    return hudExposure;
  }

  function dispose() {
    sceneTarget.dispose();
    logLumTarget.dispose();
    adaptTargets[0].dispose();
    adaptTargets[1].dispose();
    for (const lvl of bloomLevels) {
      lvl.a.dispose();
      lvl.b.dispose();
    }
    fsQuad.geometry.dispose();
    logLumMat.dispose();
    adaptMat.dispose();
    brightMat.dispose();
    blurMat.dispose();
    compositeMat.dispose();
  }

  function getStats() {
    return { calls: lastSceneCalls, triangles: lastSceneTriangles };
  }

  return {
    get sceneTarget() {
      return sceneTarget;
    },
    render,
    setSize,
    setSamples,
    getExposure,
    getStats,
    setConfig,
    dispose,
  };
}
