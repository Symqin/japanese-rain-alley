import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../../roadPath.js';
import { CANAL_Z, BRIDGE_X } from '../../townMap.js';
import { batchStaticGroup } from '../optimizeStaticGroup.js';

// Canal layout constants matching src/world/townDistrict.js
const WATER_Y = -0.58;
const CANAL_HALF_D = 3.8; // canalD = 7.6
const BANK_HALF_THICK = 0.34; // bank thickness = 0.68
const SOUTH_WALL_Z = CANAL_Z + CANAL_HALF_D - BANK_HALF_THICK; // -61.04 (faces -Z)
const NORTH_WALL_Z = CANAL_Z - CANAL_HALF_D + BANK_HALF_THICK; // -67.96 (faces +Z)
const GUARDRAIL_Z = CANAL_Z + CANAL_HALF_D - 0.05; // -60.75
const BRIDGE_Z0 = -70.5;
const BRIDGE_Z1 = -59.0;

/**
 * Bridge deck top Y at world Z, matching townMap.js & townDistrict.js.
 */
function getBridgeDeckY(z) {
  const t = THREE.MathUtils.clamp((z - BRIDGE_Z0) / (BRIDGE_Z1 - BRIDGE_Z0), 0, 1);
  return 0.04 + Math.sin(t * Math.PI) * 0.34;
}

/**
 * Clone a procedural texture with custom repeat tiling.
 */
function makeTiledMat(texSet, rx, ry, extra = {}) {
  const clone = (t) => {
    if (!t) return null;
    const c = t.clone();
    c.wrapS = THREE.RepeatWrapping;
    c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    return c;
  };
  return new THREE.MeshStandardMaterial({
    map: clone(texSet?.map),
    roughnessMap: clone(texSet?.roughnessMap),
    normalMap: clone(texSet?.normalMap),
    roughness: 0.88,
    metalness: 0.02,
    ...extra,
  });
}

/**
 * Procedural seamless dark damp waterline & creeping canal moss staining strip
 * applied along the inner faces of the stone canal embankments.
 */
function createWaterlineStainTexture(rng) {
  const w = 512;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Base vertical wetness gradient: deep dark wet silt at bottom (y=h) fading out near top (y=0)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, 'rgba(18, 22, 18, 0.0)');
  baseGrad.addColorStop(0.28, 'rgba(16, 23, 17, 0.16)');
  baseGrad.addColorStop(0.56, 'rgba(14, 24, 16, 0.56)');
  baseGrad.addColorStop(0.76, 'rgba(11, 19, 13, 0.82)');
  baseGrad.addColorStop(1.0, 'rgba(8, 12, 10, 0.94)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Irregular high-tide wet line & mossy organic blotches (wrapped seamlessly in X)
  for (let i = 0; i < 160; i++) {
    const x = rng() * w;
    const y = h * (0.42 + rng() * 0.52);
    const rx = 8 + rng() * 24;
    const ry = 4 + rng() * 12;
    const isMoss = rng() < 0.58;
    const alpha = isMoss ? 0.22 + rng() * 0.34 : 0.24 + rng() * 0.36;
    const col = isMoss
      ? `rgba(${24 + Math.floor(rng() * 22)}, ${46 + Math.floor(rng() * 30)}, ${20 + Math.floor(rng() * 14)}, ${alpha.toFixed(2)})`
      : `rgba(10, 14, 12, ${alpha.toFixed(2)})`;
    ctx.fillStyle = col;
    for (const ox of [0, -w, w]) {
      ctx.beginPath();
      ctx.ellipse(x + ox, y, rx, ry, (rng() - 0.5) * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Vertical rainwater seepage streaks dripping down from coping joints
  for (let i = 0; i < 42; i++) {
    const x = rng() * w;
    const sw = 2 + rng() * 7;
    const topY = rng() * 28;
    const streakGrad = ctx.createLinearGradient(0, topY, 0, h);
    streakGrad.addColorStop(0, 'rgba(14, 18, 16, 0.32)');
    streakGrad.addColorStop(0.65, 'rgba(18, 28, 18, 0.24)');
    streakGrad.addColorStop(1, 'rgba(10, 14, 12, 0.0)');
    ctx.fillStyle = streakGrad;
    ctx.fillRect(x, topY, sw, h - topY);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(16, 1);
  return tex;
}

/**
 * Procedural vertical rust & wet algae runoff stain texture beneath concrete storm outfall pipes.
 */
function createOutfallRunoffTexture() {
  const w = 64;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const g = ctx.createRadialGradient(w * 0.5, 16, 4, w * 0.5, h * 0.58, h * 0.55);
  g.addColorStop(0.0, 'rgba(22, 18, 12, 0.85)');
  g.addColorStop(0.35, 'rgba(34, 28, 16, 0.62)');
  g.addColorStop(0.72, 'rgba(20, 32, 18, 0.34)');
  g.addColorStop(1.0, 'rgba(14, 20, 14, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(14, 16, 12, 0.42)';
  for (const sx of [20, 28, 34, 42]) {
    ctx.fillRect(sx, 14, 3, h - 22);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural traditional Japanese riverside washi paper lantern (chochin) texture
 * with warm bamboo ribbing, delicate vertical calligraphy motif, and warm inner shading.
 */
function createCanalLanternTexture() {
  const w = 128;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Warm illuminated washi paper gradient (brighter amber core, slightly softer top/bottom)
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, '#c87234');
  g.addColorStop(0.18, '#f4bc6a');
  g.addColorStop(0.50, '#ffe4a8');
  g.addColorStop(0.82, '#f2b664');
  g.addColorStop(1.0, '#bd672c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Fine horizontal bamboo frame ribs
  ctx.strokeStyle = 'rgba(72, 34, 14, 0.36)';
  ctx.lineWidth = 1.6;
  for (let y = 12; y < h - 8; y += 11) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Subtle decorative crimson border bands near top & bottom
  ctx.fillStyle = 'rgba(168, 36, 26, 0.65)';
  ctx.fillRect(0, 6, w, 5);
  ctx.fillRect(0, h - 11, w, 5);

  // Classic vertical brush calligraphy (堀川 — Hori Canal) on two opposite sides
  ctx.fillStyle = 'rgba(36, 20, 14, 0.82)';
  ctx.font = 'bold 24px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const cx of [32, 96]) {
    ctx.fillText('堀', cx, 46);
    ctx.fillText('川', cx, 80);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Custom BufferGeometry for a delicate notched cherry blossom (sakura) petal.
 * Lightweight (6 triangles), gently cupped, zero alpha-sorting artifacts!
 */
function createSakuraPetalGeometry() {
  const positions = new Float32Array([
    0.0, 0.002, -0.042,    // 0: stem base
    -0.032, 0.006, -0.012, // 1: left flank
    -0.024, 0.010, 0.036,  // 2: left lobe tip
    0.0, 0.005, 0.020,     // 3: center V-notch
    0.024, 0.010, 0.036,   // 4: right lobe tip
    0.032, 0.006, -0.012,  // 5: right flank
    0.0, 0.0, 0.0,         // 6: center belly
  ]);
  const indices = [
    6, 0, 1,
    6, 1, 2,
    6, 2, 3,
    6, 3, 4,
    6, 4, 5,
    6, 5, 0,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted traditional Japanese bronze giboshi (擬宝珠) onion-dome bridge finial via LatheGeometry.
 */
function createGiboshiGeometry(scale = 1.0) {
  const pts = [
    new THREE.Vector2(0.068 * scale, 0.0),
    new THREE.Vector2(0.072 * scale, 0.022 * scale),
    new THREE.Vector2(0.056 * scale, 0.040 * scale), // lower collar step
    new THREE.Vector2(0.050 * scale, 0.075 * scale), // tapered waist
    new THREE.Vector2(0.068 * scale, 0.095 * scale), // lotus ring flange
    new THREE.Vector2(0.062 * scale, 0.112 * scale),
    new THREE.Vector2(0.084 * scale, 0.150 * scale), // bulbous jewel belly
    new THREE.Vector2(0.082 * scale, 0.186 * scale),
    new THREE.Vector2(0.058 * scale, 0.222 * scale), // ogive shoulder
    new THREE.Vector2(0.026 * scale, 0.252 * scale),
    new THREE.Vector2(0.008 * scale, 0.278 * scale), // pointed finial spire
    new THREE.Vector2(0.001 * scale, 0.292 * scale),
  ];
  return new THREE.LatheGeometry(pts, 12);
}

/**
 * Traditional oval ribbed paper chochin lantern geometry via LatheGeometry,
 * pre-translated in local pivot space so the lantern hangs cleanly below y = 0.
 */
function createChochinBodyGeometry() {
  const pts = [
    new THREE.Vector2(0.055, -0.175),
    new THREE.Vector2(0.086, -0.145),
    new THREE.Vector2(0.112, -0.095),
    new THREE.Vector2(0.124, -0.035),
    new THREE.Vector2(0.124, 0.035),
    new THREE.Vector2(0.112, 0.095),
    new THREE.Vector2(0.086, 0.145),
    new THREE.Vector2(0.055, 0.175),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.translate(0, -0.33, 0);
  return geo;
}

/**
 * Single merged dark-lacquer hardware geometry (cord + rain hood + top/bottom rings)
 * for instanced hanging lanterns (1 draw call for all 12 lantern frames!).
 */
function createLanternFrameGeometry() {
  const parts = [];
  const prep = (g) => (g.index ? g.toNonIndexed() : g);

  const cord = new THREE.CylinderGeometry(0.007, 0.007, 0.12, 5);
  cord.translate(0, -0.06, 0);
  parts.push(prep(cord));

  const hood = new THREE.ConeGeometry(0.185, 0.09, 4);
  hood.rotateY(Math.PI * 0.25);
  hood.translate(0, -0.115, 0);
  parts.push(prep(hood));

  const topRing = new THREE.CylinderGeometry(0.068, 0.068, 0.028, 10);
  topRing.translate(0, -0.155, 0);
  parts.push(prep(topRing));

  const botRing = new THREE.CylinderGeometry(0.068, 0.068, 0.028, 10);
  botRing.translate(0, -0.505, 0);
  parts.push(prep(botRing));

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  cord.dispose();
  hood.dispose();
  topRing.dispose();
  botRing.dispose();
  return merged;
}

/**
 * Custom animated concentric dripping water ring ShaderMaterial for drainage outfalls.
 * Renders crisp expanding wet ripple rings directly on the canal surface in a single draw call!
 */
function createDripRingMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    uniforms: {
      uTime: { value: 0 },
      uNightFactor: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uNightFactor;
      varying vec2 vUv;
      varying float vPhase;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        float speed = 0.58;
        float accum = 0.0;

        // 3 staggered expanding concentric water ripple waves per outfall
        for (int i = 0; i < 3; i++) {
          float fi = float(i) / 3.0;
          float t = fract(uTime * speed + vPhase + fi);
          float ringR = 0.06 + pow(t, 0.78) * 0.88;
          float thickness = mix(0.036, 0.068, t);
          float band = exp(-pow((r - ringR) / thickness, 2.0));
          float fade = smoothstep(0.0, 0.08, t) * pow(1.0 - t, 1.35);
          accum += band * fade;
        }

        // Tiny bright impact splash dot right as each drop hits center
        float dropT = fract(uTime * speed + vPhase);
        float splash = exp(-r * r * 95.0) * smoothstep(0.14, 0.0, dropT) * 0.9;
        float alpha = clamp((accum * 0.55 + splash) * smoothstep(1.0, 0.82, r), 0.0, 0.78);
        if (alpha < 0.01) discard;

        vec3 dayCol = vec3(0.76, 0.88, 0.96);
        vec3 nightCol = vec3(0.95, 0.80, 0.58);
        vec3 col = mix(dayCol, nightCol, clamp(uNightFactor * 0.65, 0.0, 0.75));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Build a rich Japanese Hori Canal detail module:
 * - Mossy stone water steps descending into the canal on both east & west sides of the bridge,
 *   plus seamless dark damp waterline & moss staining along both stone canal embankments
 * - Concrete storm-water drainage outfall pipes emerging from the stone walls with iron grates,
 *   runoff streaks, falling drip droplets, and animated concentric water ripple rings
 * - 260 instanced drifting fallen sakura petals floating eastward along the canal (1 draw call)
 * - Ornate bronze giboshi finials & curved under-arch timber ribs supporting the arched bridge,
 *   plus warm instanced hanging riverside paper lanterns along the canal guardrail
 */
export function createCanalDetails(textures = {}, rng = createRng(6451)) {
  const group = new THREE.Group();
  group.name = 'canalCraftDetails';

  const staticGroup = new THREE.Group();
  staticGroup.name = 'canalCraftStatic';

  // Track source geometries used solely to feed batchStaticGroup so we can dispose them cleanly
  const staticSourceGeos = [];
  const trackGeo = (g) => {
    staticSourceGeos.push(g);
    return g;
  };
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));

  function addStaticBox(w, h, d, mat, x, y, z, rx = 0, castShadow = false, receiveShadow = false) {
    const m = new THREE.Mesh(unitBoxGeo, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    if (rx !== 0) m.rotation.x = rx;
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    staticGroup.add(m);
    return m;
  }

  // =========================================================================
  // 1. SHARED MATERIALS
  // =========================================================================
  const dryGraniteMat = makeTiledMat(textures.concreteGutter, 1.8, 1.8, {
    color: 0x7c7f78,
    roughness: 0.86,
    metalness: 0.03,
  });

  const wetGraniteMat = makeTiledMat(textures.concreteGutter, 1.8, 1.8, {
    color: 0x3b403c,
    roughness: 0.30,
    metalness: 0.06,
  });

  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x2f4d27,
    map: textures.foliageBroadleaf?.map || null,
    roughness: 0.92,
    metalness: 0.01,
  });

  const wetMossMat = new THREE.MeshStandardMaterial({
    color: 0x20391b,
    roughness: 0.58,
    metalness: 0.02,
  });

  const pipeConcreteMat = makeTiledMat(textures.concreteBlock, 1.2, 1.2, {
    color: 0x626668,
    roughness: 0.82,
    metalness: 0.03,
  });

  const pipeBoreMat = new THREE.MeshStandardMaterial({
    color: 0x090c0f,
    roughness: 0.96,
    metalness: 0.0,
  });

  const rustyIronMat = makeTiledMat(textures.rustyMetal, 1.2, 1.2, {
    color: 0x524842,
    roughness: 0.64,
    metalness: 0.45,
  });

  const darkCedarMat = makeTiledMat(textures.woodPlankDark, 1.6, 1.6, {
    color: 0x2c1d15,
    roughness: 0.74,
    metalness: 0.04,
  });

  const vermilionTrimMat = new THREE.MeshStandardMaterial({
    color: 0xb22c1d,
    roughness: 0.50,
    metalness: 0.06,
  });

  // Aged patinated bronze (verdigris-warm Japanese temple/bridge bronze) for giboshi finials
  const bronzeGiboshiMat = new THREE.MeshStandardMaterial({
    color: 0x4f5f4d,
    normalMap: textures.rustyMetal?.normalMap || null,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.36,
    metalness: 0.74,
  });

  const brassAccentMat = new THREE.MeshStandardMaterial({
    color: 0xb68d46,
    roughness: 0.30,
    metalness: 0.80,
  });

  const wroughtIronMat = new THREE.MeshStandardMaterial({
    color: 0x1d2128,
    roughness: 0.46,
    metalness: 0.68,
  });

  const lacquerBlackMat = new THREE.MeshStandardMaterial({
    color: 0x161414,
    roughness: 0.34,
    metalness: 0.16,
  });

  const crimsonTasselMat = new THREE.MeshStandardMaterial({
    color: 0xa42220,
    roughness: 0.78,
  });

  const lanternTex = createCanalLanternTexture();
  const lanternPaperMat = new THREE.MeshStandardMaterial({
    map: lanternTex,
    color: 0xffe4be,
    emissive: new THREE.Color(0xff9636),
    emissiveMap: lanternTex,
    emissiveIntensity: 3.4,
    roughness: 0.52,
  });

  const waterlineTex = createWaterlineStainTexture(rng);
  const waterlineStainMat = new THREE.MeshStandardMaterial({
    map: waterlineTex,
    transparent: true,
    opacity: 0.92,
    roughness: 0.24,
    metalness: 0.06,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const outfallRunoffMat = new THREE.MeshStandardMaterial({
    map: createOutfallRunoffTexture(),
    transparent: true,
    opacity: 0.90,
    roughness: 0.22,
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  // =========================================================================
  // 2. DARK DAMP WATERLINE STAINING, NORTH COPING & MOSSY STONE WATER STEPS
  // =========================================================================
  {
    const stainLen = 116.0;
    const stainH = 0.68;
    const stainY = WATER_Y + stainH * 0.5 - 0.02; // spans y = -0.60 .. +0.08

    // South bank inner water-facing wall (faces -Z)
    const southStainGeo = trackGeo(new THREE.PlaneGeometry(stainLen, stainH));
    southStainGeo.rotateY(Math.PI);
    const southStain = new THREE.Mesh(southStainGeo, waterlineStainMat);
    southStain.position.set(2.0, stainY, SOUTH_WALL_Z - 0.012);
    staticGroup.add(southStain);

    // North bank inner water-facing wall (faces +Z)
    const northStainGeo = trackGeo(new THREE.PlaneGeometry(stainLen, stainH));
    const northStain = new THREE.Mesh(northStainGeo, waterlineStainMat);
    northStain.position.set(2.0, stainY, NORTH_WALL_Z + 0.012);
    staticGroup.add(northStain);

    // Granite stone coping cap along the north canal embankment (split cleanly around bridge!)
    const northCapZ = CANAL_Z - CANAL_HALF_D;
    const westCapLen = (BRIDGE_X - 2.28) - (-56.0);
    const eastCapLen = 60.0 - (BRIDGE_X + 2.28);
    addStaticBox(westCapLen, 0.10, 0.78, dryGraniteMat, -56.0 + westCapLen * 0.5, 0.14, northCapZ, 0, false, true);
    addStaticBox(eastCapLen, 0.10, 0.78, dryGraniteMat, BRIDGE_X + 2.28 + eastCapLen * 0.5, 0.14, northCapZ, 0, false, true);

    // Scatter organic velvety moss cushions clinging near the waterline along both walls
    const mossPillowGeo = trackGeo(new THREE.DodecahedronGeometry(0.18, 1));
    for (let i = 0; i < 48; i++) {
      const mx = -44 + rng() * 92;
      if (Math.abs(mx - BRIDGE_X) < 2.4) continue;
      const isNorth = rng() < 0.55;
      const mz = isNorth ? NORTH_WALL_Z + 0.05 : SOUTH_WALL_Z - 0.05;
      const my = WATER_Y + 0.05 + rng() * 0.34;
      const m = new THREE.Mesh(mossPillowGeo, my < WATER_Y + 0.20 ? wetMossMat : mossMat);
      m.position.set(mx, my, mz);
      m.scale.set(1.2 + rng() * 2.2, 0.32 + rng() * 0.42, 0.38 + rng() * 0.28);
      m.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI, (rng() - 0.5) * 0.25);
      staticGroup.add(m);
    }

    const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.10, 0.125, 0.42, 8));
    const mooringRingGeo = trackGeo(new THREE.TorusGeometry(0.065, 0.014, 6, 12));

    /**
     * Build a weathered mossy stone canal water-landing staircase (mizu-ba)
     * hugging an embankment wall and descending cleanly below the canal waterline.
     */
    function addMossyWaterSteps({ xStart, dirX, wallZ, inwardZ }) {
      const stepCount = 5;
      const treadW = 0.58;
      const stairDepth = 1.02;
      const topY = 0.06;
      const botY = WATER_Y - 0.06; // -0.64, submerged just beneath waterline

      const centerZ = wallZ + inwardZ * (stairDepth * 0.5);

      for (let i = 0; i < stepCount; i++) {
        const frac = i / (stepCount - 1);
        const treadTopY = THREE.MathUtils.lerp(topY, botY, frac);
        const blockH = treadTopY - (WATER_Y - 0.26);
        const sx = xStart + dirX * (i * treadW + treadW * 0.5);
        const isWet = treadTopY < WATER_Y + 0.24;
        const stepMat = isWet ? wetGraniteMat : dryGraniteMat;

        addStaticBox(treadW + 0.02, blockH, stairDepth, stepMat, sx, treadTopY - blockH * 0.5, centerZ, 0, true, true);
        // Chiseled granite nosing slab overhanging slightly on each tread
        addStaticBox(treadW + 0.04, 0.055, stairDepth + 0.05, stepMat, sx, treadTopY - 0.024, centerZ + inwardZ * 0.02, 0, false, true);

        // Moss tufts nestled along inner wall seam & step risers
        for (let mIdx = 0; mIdx < 2; mIdx++) {
          const moss = new THREE.Mesh(mossPillowGeo, isWet ? wetMossMat : mossMat);
          moss.position.set(
            sx + (rng() - 0.5) * 0.32,
            treadTopY + 0.02,
            wallZ + inwardZ * (mIdx === 0 ? 0.10 : stairDepth - 0.08)
          );
          moss.scale.set(0.7 + rng() * 0.8, 0.22 + rng() * 0.22, 0.45 + rng() * 0.4);
          moss.rotation.y = rng() * Math.PI;
          staticGroup.add(moss);
        }
      }

      // Lower stone water landing platform half-submerged at the foot of the steps
      const landLen = 0.85;
      const landX = xStart + dirX * (stepCount * treadW + landLen * 0.5);
      const landTopY = WATER_Y + 0.05;
      const landH = 0.34;
      addStaticBox(
        landLen,
        landH,
        stairDepth + 0.14,
        wetGraniteMat,
        landX,
        landTopY - landH * 0.5,
        wallZ + inwardZ * ((stairDepth + 0.14) * 0.5),
        0,
        false,
        true
      );

      // Low stepped granite retaining cheek-wall on the upper approach side
      const cheekX = xStart - dirX * 0.14;
      addStaticBox(0.28, 0.84, stairDepth + 0.06, dryGraniteMat, cheekX, -0.26, centerZ, 0, true, true);

      // Weathered stone mooring bollard & rusted iron ring at the top of the cheek-wall
      const bollard = new THREE.Mesh(bollardGeo, dryGraniteMat);
      bollard.position.set(cheekX, 0.34, wallZ + inwardZ * (stairDepth - 0.22));
      bollard.castShadow = true;
      staticGroup.add(bollard);

      const ring = new THREE.Mesh(mooringRingGeo, rustyIronMat);
      ring.position.set(cheekX + dirX * 0.10, 0.34, wallZ + inwardZ * (stairDepth - 0.22));
      ring.rotation.y = Math.PI * 0.5;
      staticGroup.add(ring);

      // Moss cushion on the wet landing edge
      const landMoss = new THREE.Mesh(mossPillowGeo, wetMossMat);
      landMoss.position.set(landX + dirX * 0.22, landTopY + 0.025, wallZ + inwardZ * 0.18);
      landMoss.scale.set(1.3, 0.24, 0.75);
      staticGroup.add(landMoss);
    }

    // West of bridge (north embankment, descending eastward toward bridge)
    addMossyWaterSteps({
      xStart: BRIDGE_X - 6.4, // -20.4 descending toward -17.0
      dirX: 1,
      wallZ: NORTH_WALL_Z,
      inwardZ: 1,
    });

    // East of bridge (south embankment, descending eastward right beside the bridge)
    addMossyWaterSteps({
      xStart: BRIDGE_X + 3.4, // -10.6 descending toward -7.2
      dirX: 1,
      wallZ: SOUTH_WALL_Z,
      inwardZ: -1,
    });
  }

  // =========================================================================
  // 3. CONCRETE STORM-WATER DRAINAGE OUTFALL PIPES & ANIMATED DRIPPING RINGS
  // =========================================================================
  const outfallSpecs = [
    { x: -33.5, wallZ: NORTH_WALL_Z, dirZ: 1, phase: 0.12 },
    { x: -24.8, wallZ: NORTH_WALL_Z, dirZ: 1, phase: 0.47 },
    { x: -8.2, wallZ: NORTH_WALL_Z, dirZ: 1, phase: 0.81 },
    { x: 5.4, wallZ: NORTH_WALL_Z, dirZ: 1, phase: 0.26 },
    { x: -21.5, wallZ: SOUTH_WALL_Z, dirZ: -1, phase: 0.63 },
    { x: 2.6, wallZ: SOUTH_WALL_Z, dirZ: -1, phase: 0.94 },
  ];

  const pipeY = -0.26;
  const dripRingGeos = [];
  const dripOrigins = [];

  {
    const outerPipeGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.34, 12));
    outerPipeGeo.rotateX(Math.PI * 0.5);
    const collarRimGeo = trackGeo(new THREE.TorusGeometry(0.165, 0.026, 6, 12));
    const boreGeo = trackGeo(new THREE.CylinderGeometry(0.135, 0.135, 0.30, 10));
    boreGeo.rotateX(Math.PI * 0.5);
    const grateBarGeo = trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.27, 5));
    const streakGeo = trackGeo(new THREE.PlaneGeometry(0.42, 0.44));

    for (let i = 0; i < outfallSpecs.length; i++) {
      const { x, wallZ, dirZ, phase } = outfallSpecs[i];

      // Recessed square concrete headwall surround
      addStaticBox(0.56, 0.54, 0.14, pipeConcreteMat, x, pipeY, wallZ + dirZ * 0.04);

      // Protruding concrete culvert pipe
      const pipe = new THREE.Mesh(outerPipeGeo, pipeConcreteMat);
      pipe.position.set(x, pipeY, wallZ + dirZ * 0.17);
      pipe.castShadow = true;
      staticGroup.add(pipe);

      // Thick beveled pipe lip rim
      const rim = new THREE.Mesh(collarRimGeo, wetGraniteMat);
      rim.position.set(x, pipeY, wallZ + dirZ * 0.33);
      staticGroup.add(rim);

      // Deep dark hollow pipe interior bore
      const bore = new THREE.Mesh(boreGeo, pipeBoreMat);
      bore.position.set(x, pipeY, wallZ + dirZ * 0.195);
      staticGroup.add(bore);

      // 3 rusty iron debris grate bars across the outfall mouth
      for (const gx of [-0.068, 0.0, 0.068]) {
        const bar = new THREE.Mesh(grateBarGeo, rustyIronMat);
        bar.position.set(x + gx, pipeY, wallZ + dirZ * 0.31);
        staticGroup.add(bar);
      }

      // Dark wet rust & algae runoff stain below pipe mouth on stone embankment
      const streak = new THREE.Mesh(streakGeo, outfallRunoffMat);
      streak.position.set(x, pipeY - 0.18, wallZ + dirZ * 0.018);
      if (dirZ < 0) streak.rotation.y = Math.PI;
      staticGroup.add(streak);

      // Drip impact coordinate on the canal surface directly beneath the pipe lip
      const dripZ = wallZ + dirZ * 0.35;
      dripOrigins.push({ x, z: dripZ, phase });

      // Concentric water ripple quad (merged into 1 draw call!)
      const rGeo = new THREE.PlaneGeometry(1.38, 1.38);
      rGeo.rotateX(-Math.PI * 0.5);
      rGeo.translate(x, WATER_Y + 0.012, dripZ);
      const vCount = rGeo.attributes.position.count;
      const phases = new Float32Array(vCount);
      phases.fill(phase);
      rGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
      dripRingGeos.push(rGeo);
    }
  }

  // Merge all outfall water ripple quads into a single ShaderMaterial mesh (1 draw call)
  const dripRingMat = createDripRingMaterial();
  const dripRingsMesh = (() => {
    const posArr = [];
    const uvArr = [];
    const phaseArr = [];
    const idxArr = [];
    let vertexOffset = 0;

    for (const g of dripRingGeos) {
      const pos = g.attributes.position.array;
      const uv = g.attributes.uv.array;
      const ph = g.attributes.aPhase.array;
      const idx = g.index.array;
      for (let k = 0; k < pos.length; k++) posArr.push(pos[k]);
      for (let k = 0; k < uv.length; k++) uvArr.push(uv[k]);
      for (let k = 0; k < ph.length; k++) phaseArr.push(ph[k]);
      for (let k = 0; k < idx.length; k++) idxArr.push(idx[k] + vertexOffset);
      vertexOffset += g.attributes.position.count;
      g.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    merged.setAttribute('aPhase', new THREE.Float32BufferAttribute(phaseArr, 1));
    merged.setIndex(idxArr);
    const m = new THREE.Mesh(merged, dripRingMat);
    m.name = 'canalOutfallDripRings';
    m.userData.noMerge = true;
    return m;
  })();
  group.add(dripRingsMesh);

  // Tiny falling glistening water droplets synced to the ripple rings (1 instanced draw call)
  const dropGeo = new THREE.SphereGeometry(0.016, 6, 6);
  dropGeo.scale(0.85, 1.85, 0.85);
  const dropMat = new THREE.MeshStandardMaterial({
    color: 0xcfe8ff,
    emissive: new THREE.Color(0x6c8ca8),
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.78,
  });
  const dripDropsMesh = new THREE.InstancedMesh(dropGeo, dropMat, dripOrigins.length);
  dripDropsMesh.name = 'canalOutfallDroplets';
  dripDropsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dripDropsMesh.userData.noMerge = true;
  group.add(dripDropsMesh);

  // =========================================================================
  // 4. DRIFTING FALLEN SAKURA PETALS ON HORI CANAL WATER (INSTANCED, 1 DRAW CALL)
  // =========================================================================
  const PETAL_COUNT = 260;
  const PETAL_X_MIN = -46.0;
  const PETAL_X_MAX = 46.0;
  const PETAL_SPAN_X = PETAL_X_MAX - PETAL_X_MIN;
  const PETAL_Z_MIN = NORTH_WALL_Z + 0.34;
  const PETAL_Z_MAX = SOUTH_WALL_Z - 0.34;

  const petalGeo = createSakuraPetalGeometry();
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0x522638),
    emissiveIntensity: 0.30,
    roughness: 0.42,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const petalInstanced = new THREE.InstancedMesh(petalGeo, petalMat, PETAL_COUNT);
  petalInstanced.name = 'canalDriftingSakuraPetals';
  petalInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  petalInstanced.userData.noMerge = true;

  const petalPalette = [
    new THREE.Color(0xffd8e6),
    new THREE.Color(0xf9b8ce),
    new THREE.Color(0xf09bb9),
    new THREE.Color(0xffe6ef),
    new THREE.Color(0xe684a7),
  ];

  // Build gentle organic petal ribbons / swirls (hanaikada) floating eastward
  const petalData = new Array(PETAL_COUNT);
  for (let i = 0; i < PETAL_COUNT; i++) {
    const inCluster = rng() < 0.65;
    const baseX = inCluster
      ? PETAL_X_MIN + ((Math.floor(rng() * 9) / 9) * PETAL_SPAN_X + (rng() - 0.5) * 6.5 + PETAL_SPAN_X) % PETAL_SPAN_X
      : PETAL_X_MIN + rng() * PETAL_SPAN_X;
    const baseZ = THREE.MathUtils.lerp(PETAL_Z_MIN, PETAL_Z_MAX, 0.08 + rng() * 0.84);

    petalData[i] = {
      x0: baseX,
      z0: baseZ,
      speedX: 0.24 + rng() * 0.28, // eastward drift (+X)
      swayAmp: 0.08 + rng() * 0.16,
      swayFreq: 0.35 + rng() * 0.55,
      phase: rng() * Math.PI * 2,
      spinRate: (rng() - 0.5) * 0.55,
      yaw0: rng() * Math.PI * 2,
      scale: 0.82 + rng() * 0.62,
    };

    petalInstanced.setColorAt(i, petalPalette[Math.floor(rng() * petalPalette.length)]);
  }
  if (petalInstanced.instanceColor) {
    petalInstanced.instanceColor.needsUpdate = true;
  }
  group.add(petalInstanced);

  // =========================================================================
  // 5. ORNATE BRONZE GIBOSHI FINIALS & CURVED UNDER-ARCH TIMBER BRIDGE RIBS
  // =========================================================================
  {
    const giboshiRailGeo = trackGeo(createGiboshiGeometry(0.95));
    const giboshiCrownGeo = trackGeo(createGiboshiGeometry(1.10));
    const brassBandGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.022, 12));
    const bossGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.024, 8));
    bossGeo.rotateZ(Math.PI * 0.5);

    // A) Intermediate bridge rail balusters (matching townDistrict.js i = 2, 4, 6, 8)
    const bridgeSteps = 10;
    for (const i of [2, 4, 6, 8]) {
      const t = (i + 0.5) / bridgeSteps;
      const zMid = BRIDGE_Z0 + (BRIDGE_Z1 - BRIDGE_Z0) * t;
      const yDeck = getBridgeDeckY(zMid);
      const railTopY = yDeck + 0.975;

      for (const sx of [-2.05, 2.05]) {
        const px = BRIDGE_X + sx;

        // Stepped dark-bronze sleeve capping the vermilion rail intersection
        addStaticBox(0.145, 0.055, 0.145, bronzeGiboshiMat, px, railTopY + 0.022, zMid);

        // Brushed brass ring accent at base of finial
        const band = new THREE.Mesh(brassBandGeo, brassAccentMat);
        band.position.set(px, railTopY + 0.062, zMid);
        staticGroup.add(band);

        // Sculpted onion-dome bronze giboshi finial
        const giboshi = new THREE.Mesh(giboshiRailGeo, bronzeGiboshiMat);
        giboshi.position.set(px, railTopY + 0.052, zMid);
        giboshi.castShadow = true;
        staticGroup.add(giboshi);

        // Ornamental brass bolt bosses (kugi-kakushi) on outer face of rail post
        const boss = new THREE.Mesh(bossGeo, brassAccentMat);
        boss.position.set(px + Math.sign(sx) * 0.062, yDeck + 0.92, zMid);
        staticGroup.add(boss);
      }
    }

    // B) Grand crowning bronze giboshi finials & corner bands atop all 4 stone bridge end pillars
    for (const sx of [-2.05, 2.05]) {
      for (const bz of [BRIDGE_Z0 + 0.3, BRIDGE_Z1 - 0.3]) {
        const px = BRIDGE_X + sx;

        const crown = new THREE.Mesh(giboshiCrownGeo, bronzeGiboshiMat);
        crown.position.set(px, 1.73, bz);
        crown.castShadow = true;
        staticGroup.add(crown);

        const crownRing = new THREE.Mesh(brassBandGeo, brassAccentMat);
        crownRing.position.set(px, 1.75, bz);
        crownRing.scale.setScalar(1.12);
        staticGroup.add(crownRing);

        // Decorative bronze framing collars below & above the glowing lantern box
        for (const by of [1.34, 1.60]) {
          addStaticBox(0.258, 0.032, 0.258, bronzeGiboshiMat, px, by, bz);
        }
      }
    }

    // C) Decorative Curved Under-Arch Timber Ribs, Spandrel Struts & Stone Corbel Abutments
    const archZ0 = NORTH_WALL_Z + 0.02; // -67.94
    const archZ1 = SOUTH_WALL_Z - 0.02; // -61.06
    const archSpan = archZ1 - archZ0; // ~6.88m
    const archSegments = 12;
    const archSpringY = -0.42; // safely above water (-0.58)
    const archRise = 0.47; // peaks at y = +0.05 right beneath bridge crown soffit (+0.14)

    const ribOffsetsX = [-2.06, -1.03, 0.0, 1.03, 2.06];

    for (const dx of ribOffsetsX) {
      const rx = BRIDGE_X + dx;
      const isOuter = Math.abs(dx) > 1.8;
      const ribW = isOuter ? 0.16 : 0.13;
      const ribH = isOuter ? 0.17 : 0.14;

      // Stone abutment corbel seats anchored into both embankments
      for (const endZ of [archZ0, archZ1]) {
        addStaticBox(0.32, 0.30, 0.34, wetGraniteMat, rx, archSpringY - 0.05, endZ);
      }

      // Segmented curved timber arch beam
      for (let s = 0; s < archSegments; s++) {
        const u0 = s / archSegments;
        const u1 = (s + 1) / archSegments;
        const zA = archZ0 + archSpan * u0;
        const zB = archZ0 + archSpan * u1;
        const yA = archSpringY + Math.sin(u0 * Math.PI) * archRise;
        const yB = archSpringY + Math.sin(u1 * Math.PI) * archRise;

        const segLen = Math.hypot(zB - zA, yB - yA) + 0.025;
        const pitch = Math.atan2(yB - yA, zB - zA);
        const zMid = (zA + zB) * 0.5;
        const yMid = (yA + yB) * 0.5;

        addStaticBox(ribW, ribH, segLen, darkCedarMat, rx, yMid, zMid, -pitch, isOuter, false);

        // Decorative outer vermilion molding strip & bronze joint clasps
        if (isOuter) {
          addStaticBox(ribW + 0.035, 0.038, segLen, vermilionTrimMat, rx, yMid + ribH * 0.44, zMid, -pitch);

          if (s === 3 || s === 6 || s === 9) {
            addStaticBox(ribW + 0.05, ribH + 0.03, 0.09, bronzeGiboshiMat, rx, yA, zA, -pitch);
          }
        }
      }

      // Vertical timber spandrel struts connecting the curved arch up to the bridge soffit
      for (const u of [0.14, 0.28, 0.72, 0.86]) {
        const sz = archZ0 + archSpan * u;
        const yArch = archSpringY + Math.sin(u * Math.PI) * archRise;
        const ySoffit = getBridgeDeckY(sz) - 0.22;
        const strutH = ySoffit - yArch;
        if (strutH > 0.06) {
          addStaticBox(
            isOuter ? 0.11 : 0.09,
            strutH,
            0.11,
            isOuter ? vermilionTrimMat : darkCedarMat,
            rx,
            yArch + strutH * 0.5,
            sz
          );
        }
      }
    }

    // Transverse horizontal timber tie beams bracing all 5 ribs beneath the bridge
    for (const u of [0.22, 0.50, 0.78]) {
      const tz = archZ0 + archSpan * u;
      const ty = archSpringY + Math.sin(u * Math.PI) * archRise - 0.02;
      addStaticBox(4.24, 0.10, 0.11, darkCedarMat, BRIDGE_X, ty, tz);
    }
  }

  // =========================================================================
  // 6. WARM HANGING RIVERSIDE PAPER LANTERNS ALONG THE CANAL GUARDRAIL
  // =========================================================================
  // Positions aligned precisely with existing south guardrail posts in townDistrict.js!
  const lanternPostXs = [
    // West of bridge (post spacing 3.17m from -48 to -16.3)
    -38.49, -32.15, -25.81, -22.64, -19.47, -16.30,
    // East of bridge (post spacing 3.033m from -11.7 to 52)
    -11.70, -8.67, -5.63, 0.43, 6.50, 12.57,
  ];
  const LANTERN_COUNT = lanternPostXs.length;

  // 3 InstancedMeshes for all 12 swaying lanterns (3 draw calls total instead of 72!)
  const lanternFrameGeo = createLanternFrameGeometry();
  const lanternFrameInst = new THREE.InstancedMesh(lanternFrameGeo, lacquerBlackMat, LANTERN_COUNT);
  lanternFrameInst.name = 'canalLanternFrames';
  lanternFrameInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  lanternFrameInst.userData.noMerge = true;

  const chochinGeo = createChochinBodyGeometry();
  const lanternBodyInst = new THREE.InstancedMesh(chochinGeo, lanternPaperMat, LANTERN_COUNT);
  lanternBodyInst.name = 'canalLanternBodies';
  lanternBodyInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  lanternBodyInst.userData.noMerge = true;

  const tasselGeo = new THREE.ConeGeometry(0.022, 0.10, 6);
  tasselGeo.translate(0, -0.56, 0);
  const lanternTasselInst = new THREE.InstancedMesh(tasselGeo, crimsonTasselMat, LANTERN_COUNT);
  lanternTasselInst.name = 'canalLanternTassels';
  lanternTasselInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  lanternTasselInst.userData.noMerge = true;

  group.add(lanternFrameInst, lanternBodyInst, lanternTasselInst);

  // Single shared SpriteMaterial for all 12 warm lantern atmospheric halos
  const lanternHaloBaseOpacity = 0.44;
  const lanternHaloMat = textures.glowSprite
    ? new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: 0xffa648,
        transparent: true,
        opacity: lanternHaloBaseOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    : null;
  const lanternHaloGroup = new THREE.Group();
  lanternHaloGroup.name = 'canalLanternHalos';
  lanternHaloGroup.userData.noMerge = true;

  const hangingLanterns = new Array(LANTERN_COUNT);

  {
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.90, 0),
      new THREE.Vector3(0, 1.48, -0.02),
      new THREE.Vector3(0, 1.72, -0.22),
      new THREE.Vector3(0, 1.66, -0.44),
      new THREE.Vector3(0, 1.56, -0.46),
    ]);
    const hookGeo = trackGeo(new THREE.TubeGeometry(hookCurve, 12, 0.016, 6, false));
    const scrollGeo = trackGeo(new THREE.TorusGeometry(0.09, 0.012, 5, 10, Math.PI));

    for (let i = 0; i < LANTERN_COUNT; i++) {
      const lx = lanternPostXs[i];

      // Static mounting clamp & arched iron gooseneck bracket cantilevered canal-ward (-Z)
      addStaticBox(0.095, 0.14, 0.095, wroughtIronMat, lx, 0.94, GUARDRAIL_Z);

      const hook = new THREE.Mesh(hookGeo, wroughtIronMat);
      hook.position.set(lx, 0, GUARDRAIL_Z);
      hook.castShadow = true;
      staticGroup.add(hook);

      const scroll = new THREE.Mesh(scrollGeo, wroughtIronMat);
      scroll.position.set(lx, 1.38, GUARDRAIL_Z - 0.11);
      scroll.rotation.y = Math.PI * 0.5;
      staticGroup.add(scroll);

      const pivotZ = GUARDRAIL_Z - 0.46;
      const pivotY = 1.56;

      let haloSprite = null;
      if (lanternHaloMat) {
        haloSprite = new THREE.Sprite(lanternHaloMat);
        haloSprite.position.set(lx, pivotY - 0.33, pivotZ);
        haloSprite.scale.set(1.25, 1.25, 1);
        lanternHaloGroup.add(haloSprite);
      }

      hangingLanterns[i] = {
        x: lx,
        y: pivotY,
        z: pivotZ,
        phase: rng() * Math.PI * 2,
        freq: 1.15 + rng() * 0.45,
        amp: 0.045 + rng() * 0.025,
        haloSprite,
      };
    }
  }

  if (lanternHaloMat) {
    group.add(lanternHaloGroup);
  }

  // Batch all static canal craft geometry internally, then dispose temporary source geometries
  batchStaticGroup(staticGroup, { chunkSize: 0 });
  for (let i = 0; i < staticSourceGeos.length; i++) {
    staticSourceGeos[i].dispose();
  }
  staticGroup.userData.noMerge = true;
  group.add(staticGroup);

  // =========================================================================
  // 7. ANIMATION & TIME-OF-DAY CONTROL
  // =========================================================================
  let currentNightFactor = 1.0;

  // Reusable scratch objects for zero per-frame allocations
  const tmpMatrix = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const tmpScale = new THREE.Vector3();
  const unitScale = new THREE.Vector3(1, 1, 1);

  function setNightFactor(nightFactor, timeKey = 'senja') {
    const f = Math.max(0, Number.isFinite(nightFactor) ? nightFactor : 1.0);
    currentNightFactor = f;

    // Lantern paper glows warmly at dusk/night, stays natural cream washi by day
    lanternPaperMat.emissiveIntensity = 0.20 + 3.45 * f;
    lanternPaperMat.color.setHex(f < 0.2 ? 0xf2dfc2 : 0xffe4be);

    // Subtle petal visibility lift on dark night canal water
    petalMat.emissiveIntensity = 0.06 + 0.28 * f;

    // Sync dripping water ring reflection color to time of day
    dripRingMat.uniforms.uNightFactor.value = timeKey === 'siang' ? 0.0 : f;
    dropMat.emissiveIntensity = 0.15 + 0.35 * f;

    if (lanternHaloMat) {
      lanternHaloGroup.visible = f > 0.12;
      lanternHaloMat.opacity = lanternHaloBaseOpacity * Math.min(1.25, f);
    }
  }

  function update(time) {
    // 1) Update outfall concentric water ripple rings
    dripRingMat.uniforms.uTime.value = time;

    // 2) Update falling water droplets synchronized with outfall ripple spawning
    const dropSpeed = 0.58;
    const lipY = pipeY - 0.15;
    const fallDist = lipY - WATER_Y;
    for (let i = 0; i < dripOrigins.length; i++) {
      const d = dripOrigins[i];
      const rawCycle = (time * dropSpeed + d.phase) % 1.0;
      const cycle = rawCycle < 0 ? rawCycle + 1.0 : rawCycle;
      const fallStart = 0.78;
      if (cycle >= fallStart) {
        const u = (cycle - fallStart) / (1.0 - fallStart);
        const y = lipY - u * u * fallDist;
        const sc = 0.75 + 0.35 * u;
        tmpPos.set(d.x, y, d.z);
        tmpQuat.identity();
        tmpScale.set(sc, sc, sc);
      } else {
        const grow = Math.min(1, cycle / fallStart);
        tmpPos.set(d.x, lipY, d.z);
        tmpQuat.identity();
        const sc = 0.35 + 0.45 * grow;
        tmpScale.set(sc, sc * 0.7, sc);
      }
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      dripDropsMesh.setMatrixAt(i, tmpMatrix);
    }
    dripDropsMesh.instanceMatrix.needsUpdate = true;

    // 3) Animate 260 instanced drifting fallen sakura petals floating eastward (+X)
    for (let i = 0; i < PETAL_COUNT; i++) {
      const p = petalData[i];
      const wrappedX =
        PETAL_X_MIN + (((p.x0 - PETAL_X_MIN + time * p.speedX) % PETAL_SPAN_X) + PETAL_SPAN_X) % PETAL_SPAN_X;
      const z = THREE.MathUtils.clamp(
        p.z0 + Math.sin(time * p.swayFreq + p.phase) * p.swayAmp,
        PETAL_Z_MIN,
        PETAL_Z_MAX
      );
      const bobY = WATER_Y + 0.013 + Math.sin(wrappedX * 2.1 + time * 1.45 + p.phase) * 0.004;
      const yaw = p.yaw0 + time * p.spinRate;
      const rockX = Math.sin(time * 1.8 + p.phase) * 0.09;
      const rockZ = Math.cos(time * 1.5 + p.phase) * 0.09;

      tmpPos.set(wrappedX, bobY, z);
      tmpEuler.set(rockX, yaw, rockZ);
      tmpQuat.setFromEuler(tmpEuler);
      tmpScale.setScalar(p.scale);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      petalInstanced.setMatrixAt(i, tmpMatrix);
    }
    petalInstanced.instanceMatrix.needsUpdate = true;

    // 4) Gentle riverside rain-breeze sway & warm candle flicker on 12 instanced paper lanterns
    for (let i = 0; i < LANTERN_COUNT; i++) {
      const hl = hangingLanterns[i];
      const swayZ = Math.sin(time * hl.freq + hl.phase) * hl.amp;
      const swayX = Math.cos(time * hl.freq * 0.78 + hl.phase) * hl.amp * 0.65;

      tmpPos.set(hl.x, hl.y, hl.z);
      tmpEuler.set(swayX, 0, swayZ);
      tmpQuat.setFromEuler(tmpEuler);
      tmpMatrix.compose(tmpPos, tmpQuat, unitScale);

      lanternFrameInst.setMatrixAt(i, tmpMatrix);
      lanternBodyInst.setMatrixAt(i, tmpMatrix);
      lanternTasselInst.setMatrixAt(i, tmpMatrix);

      if (hl.haloSprite) {
        // Offset halo subtly along pendulum arc at lantern center (0.33m below hook)
        hl.haloSprite.position.set(
          hl.x + Math.sin(swayZ) * 0.33,
          hl.y - 0.33,
          hl.z - Math.sin(swayX) * 0.33
        );
      }
    }
    lanternFrameInst.instanceMatrix.needsUpdate = true;
    lanternBodyInst.instanceMatrix.needsUpdate = true;
    lanternTasselInst.instanceMatrix.needsUpdate = true;

    if (currentNightFactor > 0.12) {
      const flicker = 0.96 + 0.04 * Math.sin(time * 5.2) * Math.cos(time * 3.1);
      lanternPaperMat.emissiveIntensity = (0.20 + 3.45 * currentNightFactor) * flicker;
    }
  }

  // Initialize default lighting state and instanced transforms so frame 0 is fully posed
  setNightFactor(1.0, 'senja');
  update(0);

  return {
    group,
    update,
    setNightFactor,
  };
}
