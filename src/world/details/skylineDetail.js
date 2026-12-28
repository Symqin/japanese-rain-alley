import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Distant Japanese Urban Skyline Detail Layer (`skylineDetail.js`)
 * ---------------------------------------------------------------------------
 * Builds a lean (< 15 draw calls — 11 draw calls total) atmospheric skyline
 * layer designed to frame the northern/panoramic horizon of Roji Town:
 *   1. Elevated Concrete Commuter Train Viaduct (`kouka`) at z = -112, y = 10.5,
 *      spanning x = -140..+140 with reinforced concrete piers, sound-barrier
 *      parapets, twin steel rails, galvanized portal catenary masts & wires.
 *   2. Animated 4-Car JR/Yamanote-style Japanese Commuter Train (`densha`)
 *      with brushed stainless-steel & green/orange livery, roof HVAC, scissor
 *      pantographs, warm glowing passenger cabin windows (with subtle commuter
 *      & strap silhouettes), and directional front headlights / rear taillights,
 *      gliding smoothly across the viaduct every ~18 seconds.
 *   3. Distant Neon Rooftop Skyscraper Signs (cyan / amber / rose Japanese
 *      kanji & katakana billboards on steel rooftop trusses) anchored solidly
 *      onto the deterministic far-horizon skyscrapers.
 */

// ---------------------------------------------------------------------------
// Local Fallback PRNG (Mulberry32)
// ---------------------------------------------------------------------------

function createFallbackRng(seed = 8419) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Geometry Batching & UV Helpers
// ---------------------------------------------------------------------------

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3(1, 1, 1);

function composeMatrix(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _pos.set(x, y, z);
  _euler.set(rx, ry, rz);
  _quat.setFromEuler(_euler);
  _scale.set(sx, sy, sz);
  return _mat4.compose(_pos, _quat, _scale);
}

function remapUV(geo, u0, v0, u1, v1) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  const du = u1 - u0;
  const dv = v1 - v0;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, u0 + uv.getX(i) * du, v0 + uv.getY(i) * dv);
  }
  uv.needsUpdate = true;
  return geo;
}

function scaleUV(geo, sx, sy) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  }
  uv.needsUpdate = true;
  return geo;
}

function pushGeo(bucket, rawGeo, matrix = null) {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (matrix) {
    geo.applyMatrix4(matrix);
  }
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  if (!geo.attributes.uv) {
    const count = geo.attributes.position.count;
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const attr of Object.keys(geo.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      geo.deleteAttribute(attr);
    }
  }
  bucket.push(geo);
  rawGeo.dispose();
}

function pushBox(bucket, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, uvRect = null, uvScale = null) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (uvRect) {
    remapUV(geo, uvRect[0], uvRect[1], uvRect[2], uvRect[3]);
  } else if (uvScale) {
    scaleUV(geo, uvScale[0], uvScale[1]);
  }
  pushGeo(bucket, geo, composeMatrix(x, y, z, rx, ry, rz));
}

function pushBarBetween(bucket, p0, p1, thickness, uvRect = null) {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;

  const geo = new THREE.BoxGeometry(thickness, len, thickness);
  if (uvRect) {
    remapUV(geo, uvRect[0], uvRect[1], uvRect[2], uvRect[3]);
  }

  const dir = new THREE.Vector3(dx / len, dy / len, dz / len);
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
  const mid = new THREE.Vector3((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5, (p0.z + p1.z) * 0.5);
  const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
  pushGeo(bucket, geo, m);
}

function buildMergedMesh(bucket, material, name) {
  const merged = mergeGeometries(bucket, false);
  for (let i = 0; i < bucket.length; i++) {
    bucket[i].dispose();
  }
  bucket.length = 0;
  if (!merged) return null;
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  const mesh = new THREE.Mesh(merged, material);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures
// ---------------------------------------------------------------------------

/**
 * 512x256 texture atlas for the 4-car JR/Yamanote-style commuter train:
 * - Top half (y: 0..128 -> UV v: 0.50..1.00): Brushed stainless car side with
 *   horizontal corrugation flutes, 4 sliding door bays, window surrounds, and
 *   iconic JR Yamanote lime-green + Chuo orange-amber livery stripes.
 * - Bottom-left (x: 0..256, y: 128..256 -> UV u: 0..0.5, v: 0..0.5):
 *   Brushed aluminum roof & HVAC panel metal.
 * - Bottom-right (x: 256..512, y: 128..256 -> UV u: 0.5..1.0, v: 0..0.5):
 *   Dark gunmetal cab nose trim, underbody bogies, gangway bellows & pantograph.
 */
function createTrainAtlasTexture() {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // --- TOP HALF: Commuter Car Side Livery ---
  const sideH = 128;
  const bodyGrad = ctx.createLinearGradient(0, 0, 0, sideH);
  bodyGrad.addColorStop(0.0, '#c6cdd6');
  bodyGrad.addColorStop(0.28, '#dce2ea');
  bodyGrad.addColorStop(0.55, '#b8c0ca');
  bodyGrad.addColorStop(0.85, '#cfd6df');
  bodyGrad.addColorStop(1.0, '#8d96a2');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, W, sideH);

  // Subtle horizontal brushed stainless-steel flutes
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let y = 4; y < sideH; y += 6) {
    ctx.fillRect(0, y, W, 1);
  }
  ctx.fillStyle = 'rgba(30,38,48,0.12)';
  for (let y = 7; y < sideH; y += 6) {
    ctx.fillRect(0, y, W, 1);
  }

  // Iconic upper header stripe (JR Yamanote lime green + thin warm orange accent)
  ctx.fillStyle = '#6ec928';
  ctx.fillRect(0, 6, W, 9);
  ctx.fillStyle = '#f28c24';
  ctx.fillRect(0, 15, W, 3);

  // Iconic waist livery stripe (bold Yamanote green + crisp Chuo orange band)
  ctx.fillStyle = '#6cc626';
  ctx.fillRect(0, 79, W, 16);
  ctx.fillStyle = '#f48d22';
  ctx.fillRect(0, 95, W, 5);
  ctx.fillStyle = '#2d3540';
  ctx.fillRect(0, 100, W, 2);

  // Recessed dark window band & 4 stainless double-leaf commuter sliding doors
  const doorCenters = [72, 194, 318, 440];
  ctx.fillStyle = '#26303d';
  ctx.fillRect(10, 23, W - 20, 49);

  for (let i = 0; i < doorCenters.length; i++) {
    const cx = doorCenters[i];
    const dw = 40;
    const dx = cx - dw * 0.5;
    // Metallic door leaves over the dark window band
    ctx.fillStyle = '#cfd6df';
    ctx.fillRect(dx, 19, dw, 104);
    // Green door accent band (E235 signature vertical touch + waist continuity)
    ctx.fillStyle = '#6cc626';
    ctx.fillRect(dx + 2, 79, dw - 4, 16);
    ctx.fillStyle = '#f48d22';
    ctx.fillRect(dx + 2, 95, dw - 4, 5);
    // Twin door window frames
    ctx.fillStyle = '#222b38';
    ctx.fillRect(dx + 4, 26, 14, 38);
    ctx.fillRect(dx + 22, 26, 14, 38);
    // Crisp door seam lines
    ctx.strokeStyle = '#535e6c';
    ctx.lineWidth = 2;
    ctx.strokeRect(dx, 19, dw, 104);
    ctx.beginPath();
    ctx.moveTo(cx, 19);
    ctx.lineTo(cx, 123);
    ctx.stroke();
  }

  // Subtle side LED destination display frame above middle doors
  ctx.fillStyle = '#141920';
  ctx.fillRect(236, 16, 40, 8);
  ctx.fillStyle = '#ff9d3b';
  ctx.fillRect(240, 18, 32, 4);

  // --- BOTTOM-LEFT: Roof & HVAC Brushed Metallic Grey ---
  ctx.fillStyle = '#9aa3ae';
  ctx.fillRect(0, sideH, W * 0.5, sideH);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  for (let y = sideH + 8; y < H; y += 14) {
    ctx.fillRect(0, y, W * 0.5, 2);
  }
  ctx.fillStyle = 'rgba(25,30,38,0.18)';
  for (let x = 24; x < W * 0.5; x += 48) {
    ctx.fillRect(x, sideH, 3, sideH);
  }

  // --- BOTTOM-RIGHT: Dark Gunmetal Cab Mask, Bogies & Pantographs ---
  ctx.fillStyle = '#1f242c';
  ctx.fillRect(W * 0.5, sideH, W * 0.5, sideH);
  ctx.fillStyle = 'rgba(130,150,175,0.12)';
  for (let y = sideH + 10; y < H; y += 16) {
    ctx.fillRect(W * 0.5, y, W * 0.5, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Warm illuminated commuter train passenger cabin window texture with
 * ceiling fluorescent gradient, subtle hanging straps (`tsurikawa`), mullions,
 * and faint silhouettes of evening Tokyo commuters.
 */
function createTrainWindowTexture() {
  const W = 256;
  const H = 96;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Warm cabin fluorescent-to-amber interior glow
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, '#fff7e0');
  g.addColorStop(0.32, '#ffe09c');
  g.addColorStop(0.75, '#f2b15a');
  g.addColorStop(1.0, '#b57232');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal upper transom bar
  ctx.fillStyle = 'rgba(55, 42, 32, 0.35)';
  ctx.fillRect(0, 18, W, 3);

  // Hanging commuter straps (tsurikawa) silhouette row
  ctx.strokeStyle = 'rgba(48, 36, 28, 0.45)';
  ctx.lineWidth = 2;
  for (let x = 22; x < W; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 22);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, 26, 4.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft distant commuter silhouettes inside cabin
  ctx.fillStyle = 'rgba(45, 32, 26, 0.42)';
  const silhouettes = [
    { x: 46, r: 9, h: 42 },
    { x: 112, r: 10, h: 48 },
    { x: 178, r: 9, h: 40 },
    { x: 218, r: 10, h: 46 },
  ];
  for (const s of silhouettes) {
    ctx.beginPath();
    ctx.arc(s.x, H - s.h - s.r * 0.7, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(s.x, H - s.h * 0.35, s.r * 1.55, s.h * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dark aluminum window frame & center mullion
  ctx.strokeStyle = '#252c36';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, W - 6, H - 6);
  ctx.fillStyle = '#2a323e';
  ctx.fillRect(W * 0.5 - 3, 0, 6, H);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Soft additive radial glow texture for the commuter train's warm window/headlight wash
 * (used if textures.glowSprite is not provided).
 */
function createSoftGlowTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, 2, S * 0.5, S * 0.5, S * 0.5);
  g.addColorStop(0.0, 'rgba(255, 232, 185, 1.0)');
  g.addColorStop(0.32, 'rgba(255, 195, 115, 0.45)');
  g.addColorStop(0.7, 'rgba(255, 150, 72, 0.12)');
  g.addColorStop(1.0, 'rgba(255, 120, 45, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 512x512 3-slot vertical atlas of glowing Japanese rooftop skyscraper neon signs
 * for a given color theme (cyan, amber, or rose).
 * Each slot draws authentic bold kanji/katakana skyline branding with glowing
 * neon borders, subtle sub-copy, and dark architectural sign panel backing.
 */
function createNeonSignAtlas(entries, theme) {
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = theme.bgDark;
  ctx.fillRect(0, 0, W, H);

  const slotH = H / 3;

  for (let i = 0; i < 3; i++) {
    const entry = entries[i % entries.length];
    const y0 = i * slotH;

    // Deep glossy architectural backing gradient
    const bg = ctx.createLinearGradient(0, y0, 0, y0 + slotH);
    bg.addColorStop(0.0, theme.bgTop);
    bg.addColorStop(0.5, theme.bgMid);
    bg.addColorStop(1.0, theme.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(6, y0 + 6, W - 12, slotH - 12);

    // Subtle horizontal neon louver / LED matrix bars
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let ly = y0 + 12; ly < y0 + slotH - 10; ly += 8) {
      ctx.fillRect(10, ly, W - 20, 2);
    }

    // Outer glowing neon tube frame
    ctx.save();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 6;
    ctx.shadowColor = theme.glow;
    ctx.shadowBlur = 16;
    ctx.strokeRect(14, y0 + 14, W - 28, slotH - 28);
    ctx.restore();

    // Inner bright core border line
    ctx.strokeStyle = theme.core;
    ctx.lineWidth = 2;
    ctx.strokeRect(18, y0 + 18, W - 36, slotH - 36);

    // Corner emblem / Japanese corporate geometric mark on left
    ctx.save();
    ctx.strokeStyle = theme.accent;
    ctx.fillStyle = theme.accent;
    ctx.shadowColor = theme.glow;
    ctx.shadowBlur = 12;
    ctx.lineWidth = 4;
    const emblemX = 64;
    const emblemY = y0 + slotH * 0.48;
    if (i === 0) {
      ctx.beginPath();
      ctx.arc(emblemX, emblemY, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(emblemX, emblemY, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (i === 1) {
      ctx.strokeRect(emblemX - 20, emblemY - 20, 40, 40);
      ctx.fillRect(emblemX - 9, emblemY - 9, 18, 18);
    } else {
      ctx.beginPath();
      ctx.moveTo(emblemX, emblemY - 24);
      ctx.lineTo(emblemX + 24, emblemY);
      ctx.lineTo(emblemX, emblemY + 24);
      ctx.lineTo(emblemX - 24, emblemY);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();

    // Bold glowing Japanese Kanji / Katakana headline
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 66px "Yu Gothic", "Hiragino Kaku Gothic ProN", "Meiryo", sans-serif';
    ctx.shadowColor = theme.glow;
    ctx.shadowBlur = 22;
    ctx.fillStyle = theme.textGlow;
    ctx.fillText(entry.jp, W * 0.56, y0 + slotH * 0.44);
    // Crisp luminous white-tinted core pass for crisp skyline legibility
    ctx.shadowBlur = 6;
    ctx.fillStyle = theme.core;
    ctx.fillText(entry.jp, W * 0.56, y0 + slotH * 0.44);
    ctx.restore();

    // Clean katakana / Romanized subtitle strip along bottom
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 21px "Segoe UI", sans-serif';
    ctx.fillStyle = theme.accent;
    ctx.shadowColor = theme.glow;
    ctx.shadowBlur = 8;
    ctx.fillText(entry.sub, W * 0.56, y0 + slotH * 0.78);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// ---------------------------------------------------------------------------
// Main Export: createSkylineDetails(textures, rng)
// ---------------------------------------------------------------------------

export function createSkylineDetails(textures = {}, rng = null) {
  const rand = typeof rng === 'function' ? rng : createFallbackRng(8419);

  const group = new THREE.Group();
  group.name = 'skylineDetails';

  // Keep static skyline pre-merged & prevent parent batchStaticGroup from freezing the animated train
  const staticGroup = new THREE.Group();
  staticGroup.name = 'skylineStatic';
  staticGroup.userData.noMerge = true;
  group.add(staticGroup);

  const trainGroup = new THREE.Group();
  trainGroup.name = 'skylineCommuterTrain';
  trainGroup.userData.noMerge = true;
  group.add(trainGroup);

  // =========================================================================
  // 1. SHARED MATERIALS (11 draw calls total!)
  // =========================================================================

  const concreteTex = textures.concreteGutter || textures.concreteBlock || textures.plasterGrey;
  const cloneRepeat = (t, rx, ry) => {
    if (!t) return null;
    const c = t.clone();
    c.wrapS = THREE.RepeatWrapping;
    c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    return c;
  };

  const viaductConcreteMat = new THREE.MeshStandardMaterial({
    name: 'SkylineViaductConcrete',
    color: 0x7d838c,
    map: cloneRepeat(concreteTex?.map, 1, 1),
    roughnessMap: cloneRepeat(concreteTex?.roughnessMap, 1, 1),
    normalMap: cloneRepeat(concreteTex?.normalMap, 1, 1),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.92,
    metalness: 0.04,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    name: 'SkylineSteelStructure',
    color: 0x2f3640,
    roughness: 0.58,
    metalness: 0.62,
  });

  const viaductSignalMat = new THREE.MeshStandardMaterial({
    name: 'SkylineViaductSignals',
    color: 0x2a4a38,
    emissive: new THREE.Color(0x4eff9c),
    emissiveIntensity: 3.4,
    roughness: 0.25,
    metalness: 0.1,
  });

  const trainAtlasTex = createTrainAtlasTexture();
  const trainBodyMat = new THREE.MeshStandardMaterial({
    name: 'SkylineTrainBody',
    map: trainAtlasTex,
    color: 0xdce4ec,
    roughness: 0.34,
    metalness: 0.68,
  });

  const trainWindowTex = createTrainWindowTexture();
  const trainWindowMat = new THREE.MeshStandardMaterial({
    name: 'SkylineTrainWindows',
    map: trainWindowTex,
    emissive: new THREE.Color(0xffdfa6),
    emissiveMap: trainWindowTex,
    emissiveIntensity: 4.2,
    roughness: 0.18,
    metalness: 0.15,
  });

  const trainHeadlightMat = new THREE.MeshStandardMaterial({
    name: 'SkylineTrainHeadlights',
    color: 0xfff8e8,
    emissive: new THREE.Color(0xfff1cc),
    emissiveIntensity: 7.5,
    roughness: 0.12,
    metalness: 0.1,
  });

  const trainTaillightMat = new THREE.MeshStandardMaterial({
    name: 'SkylineTrainTaillights',
    color: 0xff3b3b,
    emissive: new THREE.Color(0xff2a26),
    emissiveIntensity: 6.2,
    roughness: 0.15,
    metalness: 0.1,
  });

  const glowTex = textures.glowSprite || createSoftGlowTexture();
  const trainHaloMat = new THREE.MeshBasicMaterial({
    name: 'SkylineTrainGlowHalo',
    map: glowTex,
    color: 0xffb866,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // 3 Color-Themed Rooftop Skyscraper Neon Sign Atlases (Cyan, Amber, Rose)
  const cyanAtlas = createNeonSignAtlas(
    [
      { jp: '東京電気', sub: 'TOKYO ELECTRIC CORP.' },
      { jp: '新都銀行', sub: 'SHINTO BANK  24H' },
      { jp: '未来通信', sub: 'MIRAI TELECOM' },
    ],
    {
      bgDark: '#071b28',
      bgTop: '#0a293d',
      bgMid: '#071c2b',
      bgBot: '#05121d',
      border: '#35e4ff',
      glow: '#18d4ff',
      textGlow: '#5ceeff',
      core: '#e6fcff',
      accent: '#68e8ff',
    }
  );

  const amberAtlas = createNeonSignAtlas(
    [
      { jp: '太陽百貨', sub: 'TAIYO DEPARTMENT' },
      { jp: '朝日証券', sub: 'ASAHI SECURITIES' },
      { jp: '京浜急行', sub: 'KEIHIN EXPRESS' },
    ],
    {
      bgDark: '#261406',
      bgTop: '#381e09',
      bgMid: '#241306',
      bgBot: '#180c04',
      border: '#ffb83c',
      glow: '#ff961e',
      textGlow: '#ffc44d',
      core: '#fff4d6',
      accent: '#ffba52',
    }
  );

  const roseAtlas = createNeonSignAtlas(
    [
      { jp: '桜タワー', sub: 'SAKURA SKY TOWER' },
      { jp: '銀座プラザ', sub: 'GINZA PLAZA' },
      { jp: 'ネオン劇場', sub: 'NEON THEATER' },
    ],
    {
      bgDark: '#280a19',
      bgTop: '#3d1028',
      bgMid: '#260a18',
      bgBot: '#190610',
      border: '#ff5298',
      glow: '#ff2c82',
      textGlow: '#ff6ba8',
      core: '#ffe6f2',
      accent: '#ff7eb4',
    }
  );

  const neonCyanMat = new THREE.MeshStandardMaterial({
    name: 'SkylineNeonCyan',
    map: cyanAtlas,
    emissive: new THREE.Color(0x6cf0ff),
    emissiveMap: cyanAtlas,
    emissiveIntensity: 3.6,
    roughness: 0.25,
    metalness: 0.08,
  });

  const neonAmberMat = new THREE.MeshStandardMaterial({
    name: 'SkylineNeonAmber',
    map: amberAtlas,
    emissive: new THREE.Color(0xffbe5c),
    emissiveMap: amberAtlas,
    emissiveIntensity: 3.5,
    roughness: 0.25,
    metalness: 0.08,
  });

  const neonRoseMat = new THREE.MeshStandardMaterial({
    name: 'SkylineNeonRose',
    map: roseAtlas,
    emissive: new THREE.Color(0xff68a8),
    emissiveMap: roseAtlas,
    emissiveIntensity: 3.6,
    roughness: 0.25,
    metalness: 0.08,
  });

  // =========================================================================
  // 2. ELEVATED CONCRETE COMMUTER TRAIN VIADUCT (`kouka`)
  //    Span: x = -140 .. +140, z = -112, deck top y = 10.5
  // =========================================================================

  const VIADUCT_Z = -112.0;
  const DECK_Y = 10.5;
  const SPAN_X_MIN = -140.0;
  const SPAN_X_MAX = 140.0;
  const SPAN_LEN = SPAN_X_MAX - SPAN_X_MIN; // 280m
  const TRACK_SOUTH_Z = VIADUCT_Z + 1.65; // -110.35 (Westbound — Japanese left-hand running!)
  const TRACK_NORTH_Z = VIADUCT_Z - 1.65; // -113.65 (Eastbound)
  const CONTACT_WIRE_Y = DECK_Y + 4.92;   // 15.42m (exact pantograph contact height)

  const concreteBucket = [];
  const steelBucket = [];
  const signalBucket = [];

  // 2a. Main box-girder viaduct deck & cantilevered walkway ledges
  pushBox(concreteBucket, SPAN_LEN, 1.55, 6.8, 0, DECK_Y - 0.775, VIADUCT_Z, 0, 0, 0, null, [28, 1]);
  pushBox(concreteBucket, SPAN_LEN, 0.30, 7.5, 0, DECK_Y - 0.15, VIADUCT_Z, 0, 0, 0, null, [28, 0.5]);

  // Center track divider ballast curb
  pushBox(concreteBucket, SPAN_LEN, 0.26, 0.55, 0, DECK_Y + 0.13, VIADUCT_Z, 0, 0, 0, null, [24, 0.4]);

  // South & North acoustic sound-barrier parapet walls (0.95m tall so full train windows shine clearly!)
  for (const sgn of [-1, 1]) {
    const pz = VIADUCT_Z + sgn * 3.55;
    pushBox(concreteBucket, SPAN_LEN, 0.95, 0.36, 0, DECK_Y + 0.475, pz, 0, 0, 0, null, [28, 0.8]);
    // Chamfered coping cap ledge on top of sound barrier
    pushBox(concreteBucket, SPAN_LEN, 0.14, 0.50, 0, DECK_Y + 1.02, pz, 0, 0, 0, null, [28, 0.3]);
  }

  // Periodic vertical concrete pilasters / acoustic panel relief ribs along south outer viaduct face
  for (let x = SPAN_X_MIN + 4; x <= SPAN_X_MAX - 4; x += 8.0) {
    pushBox(concreteBucket, 0.42, 2.35, 0.24, x, DECK_Y - 0.15, VIADUCT_Z + 3.74, 0, 0, 0, null, [0.3, 1.2]);
  }

  // 2b. Reinforced Concrete Bridge Piers (`hashira`) — cleanly spaced to clear horizon towers
  const pierXs = [
    -136, -118, -102, -86, -70, -54, -38, -22, -6, 6.5, 24, 40, 56, 72, 88, 104, 118, 136,
  ];

  for (let i = 0; i < pierXs.length; i++) {
    const px = pierXs[i];
    // Twin vertical concrete columns rooted deeply into ground (y = -1.5 .. 7.95)
    for (const sz of [-2.1, 2.1]) {
      pushBox(concreteBucket, 1.20, 9.45, 1.35, px, 3.225, VIADUCT_Z + sz, 0, 0, 0, null, [0.8, 3.2]);
      // Ground footing collar plinth
      pushBox(concreteBucket, 1.65, 2.2, 1.80, px, -0.3, VIADUCT_Z + sz, 0, 0, 0, null, [1, 1]);
    }
    // Horizontal seismic tie-beam connecting twin columns at mid-height
    pushBox(concreteBucket, 0.92, 0.72, 4.1, px, 4.4, VIADUCT_Z, 0, 0, 0, null, [1.2, 0.5]);
    // Flared T-shaped concrete pier cap crossbeam supporting the box girder (y = 7.95 .. 8.95)
    pushBox(concreteBucket, 1.55, 1.05, 6.9, px, 8.45, VIADUCT_Z, 0, 0, 0, null, [2, 0.6]);
    // Rubber/steel elastomeric bearing pads between pier cap and box girder
    for (const sz of [-2.3, 2.3]) {
      pushBox(steelBucket, 0.72, 0.16, 0.72, px, 8.98, VIADUCT_Z + sz);
    }
  }

  // 2c. Twin Pairs of Steel Running Rails (4 continuous rails across 280m)
  for (const trackZ of [TRACK_SOUTH_Z, TRACK_NORTH_Z]) {
    for (const gauge of [-0.54, 0.54]) {
      pushBox(steelBucket, SPAN_LEN, 0.14, 0.10, 0, DECK_Y + 0.07, trackZ + gauge);
    }
  }

  // Continuous steel maintenance safety railing along south parapet top
  pushBox(steelBucket, SPAN_LEN, 0.06, 0.06, 0, DECK_Y + 1.48, VIADUCT_Z + 3.68);

  // 2d. Galvanized Steel Portal Catenary Masts (`kasenchuu`), Overhead Trusses & Wires
  const mastXs = [];
  for (let x = -136; x <= 136; x += 16) {
    mastXs.push(x);
  }

  const MAST_TOP_Y = DECK_Y + 7.15;      // 17.65m
  const PORTAL_UPPER_Y = DECK_Y + 6.65;  // 17.15m
  const PORTAL_LOWER_Y = DECK_Y + 5.65;  // 16.15m
  const MESSENGER_PEAK_Y = DECK_Y + 5.85; // 16.35m
  const MESSENGER_SAG = 0.65;

  for (let i = 0; i < mastXs.length; i++) {
    const mx = mastXs[i];
    // Twin vertical H-beam poles mounted solidly into south & north parapet walls
    for (const sgn of [-1, 1]) {
      const mz = VIADUCT_Z + sgn * 3.55;
      pushBox(steelBucket, 0.24, 6.6, 0.24, mx, DECK_Y + 4.35, mz);
      // Base mounting flange plate
      pushBox(steelBucket, 0.44, 0.14, 0.44, mx, DECK_Y + 1.12, mz);
    }
    // Upper & lower horizontal steel portal beams spanning both tracks
    pushBox(steelBucket, 0.18, 0.20, 7.3, mx, PORTAL_UPPER_Y, VIADUCT_Z);
    pushBox(steelBucket, 0.14, 0.14, 7.2, mx, PORTAL_LOWER_Y, VIADUCT_Z);

    // Internal portal truss vertical struts + angled diagonal knee braces
    for (const tz of [-2.4, 0, 2.4]) {
      pushBox(steelBucket, 0.10, PORTAL_UPPER_Y - PORTAL_LOWER_Y, 0.10, mx, (PORTAL_UPPER_Y + PORTAL_LOWER_Y) * 0.5, VIADUCT_Z + tz);
    }
    for (const sgn of [-1, 1]) {
      const outer = new THREE.Vector3(mx, PORTAL_LOWER_Y - 1.1, VIADUCT_Z + sgn * 3.52);
      const inner = new THREE.Vector3(mx, PORTAL_LOWER_Y, VIADUCT_Z + sgn * 2.2);
      pushBarBetween(steelBucket, outer, inner, 0.09);
    }

    // Insulator dropper arms down to contact wire over both tracks
    for (const trackZ of [TRACK_SOUTH_Z, TRACK_NORTH_Z]) {
      pushBox(steelBucket, 0.08, PORTAL_LOWER_Y - CONTACT_WIRE_Y, 0.08, mx, (PORTAL_LOWER_Y + CONTACT_WIRE_Y) * 0.5, trackZ);
    }

    // Railway block-signal heads & subtle night maintenance beacon on every 3rd portal
    if (i % 3 === 1) {
      pushBox(steelBucket, 0.36, 1.15, 0.34, mx + 0.32, DECK_Y + 4.35, VIADUCT_Z + 3.55);
      // Glowing green railway signal aspect facing camera & west/east
      pushBox(signalBucket, 0.22, 0.24, 0.40, mx + 0.32, DECK_Y + 4.62, VIADUCT_Z + 3.56);
    }
  }

  // Continuous horizontal contact wires & gently sagging parabolic messenger cables
  for (const trackZ of [TRACK_SOUTH_Z, TRACK_NORTH_Z]) {
    // Straight taut lower contact wire
    pushBox(steelBucket, SPAN_LEN - 8, 0.045, 0.045, 0, CONTACT_WIRE_Y, trackZ);

    // Parabolic sagging upper messenger cable + dropper hangers between adjacent masts
    const segs = 4;
    for (let i = 0; i < mastXs.length - 1; i++) {
      const x0 = mastXs[i];
      const x1 = mastXs[i + 1];
      for (let s = 0; s < segs; s++) {
        const t0 = s / segs;
        const t1 = (s + 1) / segs;
        const xa = x0 + (x1 - x0) * t0;
        const xb = x0 + (x1 - x0) * t1;
        const ya = MESSENGER_PEAK_Y - 4 * MESSENGER_SAG * t0 * (1 - t0);
        const yb = MESSENGER_PEAK_Y - 4 * MESSENGER_SAG * t1 * (1 - t1);
        pushBarBetween(
          steelBucket,
          new THREE.Vector3(xa, ya, trackZ),
          new THREE.Vector3(xb, yb, trackZ),
          0.042
        );
        // Vertical dropper wire at interior span points
        if (s > 0) {
          pushBox(
            steelBucket,
            0.032,
            Math.max(0.08, ya - CONTACT_WIRE_Y),
            0.032,
            xa,
            (ya + CONTACT_WIRE_Y) * 0.5,
            trackZ
          );
        }
      }
    }
  }

  // =========================================================================
  // 3. DISTANT NEON ROOFTOP SKYSCRAPER SIGNS (9 Landmark Horizon Signs)
  //    Physically anchored onto exact deterministic far-horizon towers from
  //    townDistrict.js (seed 8842, verified hasBill === false, zero floating!)
  // =========================================================================

  const cyanBucket = [];
  const amberBucket = [];
  const roseBucket = [];

  // Exact tower rooftop specs: { bx, bz, bw, bd, bh, towerRy, faceAngle, width, height, color, slot }
  const rooftopSigns = [
    // Northern & Northwestern skyline (right behind the train viaduct!)
    {
      bx: -44.9, bz: -122.7, bw: 22.1, bd: 18.9, bh: 48.6, towerRy: 0.02,
      faceAngle: 0.14, width: 15.8, height: 4.8, color: 'rose', slot: 0, // 桜タワー (Tallest NNW anchor)
    },
    {
      bx: 8.0, bz: -141.3, bw: 21.1, bd: 11.9, bh: 24.6, towerRy: 0.04,
      faceAngle: -0.05, width: 14.8, height: 4.4, color: 'cyan', slot: 0, // 東京電気 (Dead-center north of Rain Alley)
    },
    {
      bx: -4.4, bz: -190.4, bw: 23.1, bd: 19.5, bh: 42.2, towerRy: 0.11,
      faceAngle: 0.02, width: 17.0, height: 5.3, color: 'amber', slot: 0, // 太陽百貨 (Deep far-horizon anchor)
    },
    {
      bx: -79.2, bz: -128.5, bw: 22.2, bd: 23.2, bh: 33.0, towerRy: -0.07,
      faceAngle: 0.34, width: 15.2, height: 4.6, color: 'cyan', slot: 1, // 新都銀行 (NW near Tokyo Tower)
    },
    {
      bx: -46.2, bz: -150.5, bw: 19.9, bd: 21.3, bh: 44.7, towerRy: 0.13,
      faceAngle: 0.18, width: 14.2, height: 4.5, color: 'amber', slot: 1, // 朝日証券 (Second-layer NNW tower)
    },
    {
      bx: 47.1, bz: -161.7, bw: 10.6, bd: 17.5, bh: 40.2, towerRy: -0.08,
      faceAngle: -0.26, width: 10.4, height: 4.8, color: 'rose', slot: 1, // 銀座プラザ (NE along East Avenue)
    },
    {
      bx: 64.7, bz: -145.4, bw: 17.2, bd: 11.2, bh: 27.5, towerRy: -0.14,
      faceAngle: -0.32, width: 12.6, height: 4.1, color: 'cyan', slot: 2, // 未来通信 (NE skyline)
    },
    // Western & Eastern panoramic skyline anchors (visible along Shotengai Crossroad & East Avenue)
    {
      bx: -88.2, bz: -27.6, bw: 13.6, bd: 20.8, bh: 42.4, towerRy: 0.07,
      faceAngle: 1.65, width: 13.6, height: 4.4, color: 'amber', slot: 2, // 京浜急行 (West horizon facing town)
    },
    {
      bx: 77.7, bz: 1.8, bw: 21.9, bd: 18.4, bh: 34.9, towerRy: -0.06,
      faceAngle: -2.01, width: 14.2, height: 4.5, color: 'rose', slot: 2, // ネオン劇場 (East horizon facing town)
    },
  ];

  // Slight deterministic micro-jitter on support truss placement using rng so nothing feels robotic
  for (let i = 0; i < rooftopSigns.length; i++) {
    const s = rooftopSigns[i];
    const roofY = s.bh - 0.5; // Exact top slab of tower in townDistrict.js
    const baseElev = 1.45 + (rand() - 0.5) * 0.15;
    const signCenterY = roofY + baseElev + s.height * 0.5;

    // Offset sign toward the town-facing roof edge (clears rooftop penthouse at center!)
    const forwardDist = Math.min(s.bw, s.bd) * 0.34;
    const sinA = Math.sin(s.faceAngle);
    const cosA = Math.cos(s.faceAngle);
    const sx = s.bx + sinA * forwardDist;
    const sz = s.bz + cosA * forwardDist;

    const signMatrix = composeMatrix(sx, signCenterY, sz, 0, s.faceAngle, 0);

    // Dark steel backing cabinet behind the glowing face (merged into steelBucket — 0 extra draw calls!)
    const cabinetGeo = new THREE.BoxGeometry(s.width + 0.5, s.height + 0.45, 0.44);
    pushGeo(steelBucket, cabinetGeo, signMatrix);

    // Rooftop steel support truss legs rooted 0.7m into the roof slab (ZERO floating!)
    const legH = baseElev + s.height * 0.78 + 0.7;
    const legCenterY = roofY - 0.7 + legH * 0.5;
    const legOffsets = [-s.width * 0.38, 0, s.width * 0.38];
    for (let k = 0; k < legOffsets.length; k++) {
      const lx = legOffsets[k];
      // Vertical steel stanchion behind cabinet
      const legMat = composeMatrix(
        sx + cosA * lx - sinA * 0.28,
        legCenterY,
        sz - sinA * lx - cosA * 0.28,
        0,
        s.faceAngle,
        0
      );
      pushGeo(steelBucket, new THREE.BoxGeometry(0.28, legH, 0.28), legMat);

      // Rear angled structural truss brace anchored back into the roof slab
      const topPt = new THREE.Vector3(
        sx + cosA * lx - sinA * 0.32,
        roofY + baseElev + s.height * 0.62,
        sz - sinA * lx - cosA * 0.32
      );
      const botPt = new THREE.Vector3(
        sx + cosA * lx - sinA * 2.55,
        roofY - 0.25,
        sz - sinA * lx - cosA * 2.55
      );
      pushBarBetween(steelBucket, topPt, botPt, 0.20);
    }

    // Illuminated front neon sign face (offset +0.25m in front of cabinet to eliminate any Z-fighting!)
    const faceGeo = new THREE.PlaneGeometry(s.width, s.height);
    // Canvas y=0 (slot 0) is UV v=2/3..1.0; slot 1 is 1/3..2/3; slot 2 is 0..1/3 (inset by 0.01)
    const v1 = 1.0 - s.slot / 3 - 0.01;
    const v0 = 1.0 - (s.slot + 1) / 3 + 0.01;
    remapUV(faceGeo, 0.01, v0, 0.99, v1);

    const faceMat = composeMatrix(
      sx + sinA * 0.26,
      signCenterY,
      sz + cosA * 0.26,
      0,
      s.faceAngle,
      0
    );

    if (s.color === 'cyan') {
      pushGeo(cyanBucket, faceGeo, faceMat);
    } else if (s.color === 'amber') {
      pushGeo(amberBucket, faceGeo, faceMat);
    } else {
      pushGeo(roseBucket, faceGeo, faceMat);
    }
  }

  // Finalize static merged meshes (6 draw calls: Concrete, Steel, Signals, Cyan, Amber, Rose)
  const viaductConcreteMesh = buildMergedMesh(concreteBucket, viaductConcreteMat, 'SkylineViaductConcrete');
  const steelMesh = buildMergedMesh(steelBucket, darkSteelMat, 'SkylineSteelAndTrusses');
  const signalMesh = buildMergedMesh(signalBucket, viaductSignalMat, 'SkylineViaductSignals');
  const cyanNeonMesh = buildMergedMesh(cyanBucket, neonCyanMat, 'SkylineNeonSignsCyan');
  const amberNeonMesh = buildMergedMesh(amberBucket, neonAmberMat, 'SkylineNeonSignsAmber');
  const roseNeonMesh = buildMergedMesh(roseBucket, neonRoseMat, 'SkylineNeonSignsRose');

  for (const m of [viaductConcreteMesh, steelMesh, signalMesh, cyanNeonMesh, amberNeonMesh, roseNeonMesh]) {
    if (m) staticGroup.add(m);
  }

  // =========================================================================
  // 4. ANIMATED 4-CAR JAPANESE COMMUTER TRAIN (`densha`)
  //    5 draw calls: Body/Livery/Roof/Pantographs, Glowing Cabin Windows,
  //    Front Headlights, Rear Taillights, Soft Warm Glow Halo.
  //    Local +X is train forward nose; rotating trainGroup.rotation.y by Math.PI
  //    flips direction cleanly with headlights leading and taillights trailing!
  // =========================================================================

  const trainBodyBucket = [];
  const trainWinBucket = [];
  const trainHeadBucket = [];
  const trainTailBucket = [];
  const trainHaloBucket = [];

  // UV atlas regions inside trainAtlasTex (512x256)
  const UV_SIDE = [0.005, 0.515, 0.995, 0.992];
  const UV_ROOF = [0.02, 0.02, 0.48, 0.48];
  const UV_DARK = [0.52, 0.02, 0.98, 0.48];

  const CAR_COUNT = 4;
  const CAR_LEN = 14.6;
  const CAR_GAP = 0.72;
  const CAR_W = 2.94;
  const CAR_H = 2.86;
  const RAIL_TOP_Y = DECK_Y + 0.14; // 10.64m
  const BODY_BOT_Y = RAIL_TOP_Y + 0.64; // 11.28m
  const BODY_MID_Y = BODY_BOT_Y + CAR_H * 0.5; // 12.71m
  const ROOF_Y = BODY_BOT_Y + CAR_H; // 14.14m

  const TOTAL_TRAIN_LEN = CAR_COUNT * CAR_LEN + (CAR_COUNT - 1) * CAR_GAP; // 60.56m
  const firstCarCenterX = -TOTAL_TRAIN_LEN * 0.5 + CAR_LEN * 0.5;

  for (let c = 0; c < CAR_COUNT; c++) {
    const cx = firstCarCenterX + c * (CAR_LEN + CAR_GAP);

    // Main car body (side livery mapped cleanly across ±Z walls)
    pushBox(trainBodyBucket, CAR_LEN, CAR_H, CAR_W, cx, BODY_MID_Y, 0, 0, 0, 0, UV_SIDE);

    // Clean metallic roof crown cap (covers +Y top so roof is brushed grey, never green-striped)
    pushBox(trainBodyBucket, CAR_LEN + 0.04, 0.24, CAR_W - 0.12, cx, ROOF_Y + 0.10, 0, 0, 0, 0, UV_ROOF);
    // Slightly narrower raised roof crown ridge
    pushBox(trainBodyBucket, CAR_LEN - 0.3, 0.12, CAR_W - 0.72, cx, ROOF_Y + 0.26, 0, 0, 0, 0, UV_ROOF);

    // 2 Roof-mounted HVAC air-conditioning units per car
    for (const hx of [-3.6, 3.6]) {
      pushBox(trainBodyBucket, 3.2, 0.38, 1.55, cx + hx, ROOF_Y + 0.46, 0, 0, 0, 0, UV_ROOF);
    }

    // Dark underbody equipment & bogie skirts (y = 10.72 .. 11.28)
    pushBox(trainBodyBucket, CAR_LEN - 0.6, 0.56, CAR_W - 0.44, cx, RAIL_TOP_Y + 0.36, 0, 0, 0, 0, UV_DARK);
    // Twin wheel bogie frames per car
    for (const bx of [-4.6, 4.6]) {
      pushBox(trainBodyBucket, 2.5, 0.44, CAR_W - 0.24, cx + bx, RAIL_TOP_Y + 0.26, 0, 0, 0, 0, UV_DARK);
    }

    // Inter-car dark accordion gangway bellows (`horo`) connecting adjacent cars
    if (c < CAR_COUNT - 1) {
      const gx = cx + CAR_LEN * 0.5 + CAR_GAP * 0.5;
      pushBox(trainBodyBucket, CAR_GAP + 0.14, CAR_H - 0.32, CAR_W - 0.84, gx, BODY_MID_Y - 0.04, 0, 0, 0, 0, UV_DARK);
    }

    // Single-arm scissor pantographs on Car 1 and Car 2 reaching up to exact contact wire (15.42m)
    if (c === 1 || c === 2) {
      const pBaseY = ROOF_Y + 0.32;
      const pMidY = (pBaseY + CONTACT_WIRE_Y) * 0.5 + 0.12;
      const pTopY = CONTACT_WIRE_Y - 0.04;
      const px = cx + (c === 1 ? -1.4 : 1.4);
      // Base insulator frame
      pushBox(trainBodyBucket, 1.2, 0.12, 1.1, px, pBaseY + 0.06, 0, 0, 0, 0, UV_DARK);
      // Lower & upper articulated pantograph arms (twin side bars)
      for (const pz of [-0.42, 0.42]) {
        const bPt = new THREE.Vector3(px - 0.55, pBaseY + 0.10, pz);
        const kPt = new THREE.Vector3(px + 0.62, pMidY, pz);
        const tPt = new THREE.Vector3(px - 0.08, pTopY, pz);
        pushBarBetween(trainBodyBucket, bPt, kPt, 0.06, UV_DARK);
        pushBarBetween(trainBodyBucket, kPt, tPt, 0.055, UV_DARK);
      }
      // Carbon collector shoe strip kissing the overhead contact wire
      pushBox(trainBodyBucket, 0.14, 0.07, 1.45, px - 0.08, pTopY, 0, 0, 0, 0, UV_DARK);
    }

    // Glowing warm passenger cabin windows aligned strictly between the 4 sliding door bays
    // Positioned at z = ±(CAR_W * 0.5 + 0.025) so ZERO Z-fighting against car body!
    const winBays = [
      { x: -6.48, w: 1.04 },
      { x: -3.51, w: 1.98 },
      { x: 0.0, w: 2.06 },
      { x: 3.51, w: 1.98 },
      { x: 6.48, w: 1.04 },
    ];
    const winH = 1.04;
    const winY = BODY_BOT_Y + 1.80; // 13.08m — cleanly inside painted window band, above green/orange stripe!
    for (let w = 0; w < winBays.length; w++) {
      const bay = winBays[w];
      const wx = cx + bay.x;
      for (const sgn of [-1, 1]) {
        const wz = sgn * (CAR_W * 0.5 + 0.025);
        const q = new THREE.PlaneGeometry(bay.w, winH);
        const ry = sgn > 0 ? 0 : Math.PI;
        pushGeo(trainWinBucket, q, composeMatrix(wx, winY, wz, 0, ry, 0));
      }
    }

    // Glowing sliding-door glass panes (4 doors per side)
    const doorXs = [-5.25, -1.77, 1.77, 5.25];
    for (let d = 0; d < doorXs.length; d++) {
      const dx = cx + doorXs[d];
      for (const sgn of [-1, 1]) {
        const wz = sgn * (CAR_W * 0.5 + 0.025);
        const dq = new THREE.PlaneGeometry(0.84, 0.82);
        const ry = sgn > 0 ? 0 : Math.PI;
        pushGeo(trainWinBucket, dq, composeMatrix(dx, winY + 0.06, wz, 0, ry, 0));
      }
    }

    // Soft warm glow halo plane centered along each car side (additive, depthWrite=false)
    for (const sgn of [-1, 1]) {
      const hq = new THREE.PlaneGeometry(CAR_LEN * 1.12, 4.2);
      pushGeo(trainHaloBucket, hq, composeMatrix(cx, winY + 0.05, sgn * (CAR_W * 0.5 + 0.18), 0, sgn > 0 ? 0 : Math.PI, 0));
    }
  }

  // Leading Cab Nose (+X end, Car 3) & Trailing Cab Nose (-X end, Car 0)
  const frontX = TOTAL_TRAIN_LEN * 0.5;
  const rearX = -TOTAL_TRAIN_LEN * 0.5;

  // Sleek dark commuter cab face fascia masks (front & rear)
  pushBox(trainBodyBucket, 0.18, CAR_H - 0.10, CAR_W - 0.10, frontX + 0.06, BODY_MID_Y, 0, 0, 0, 0, UV_DARK);
  pushBox(trainBodyBucket, 0.18, CAR_H - 0.10, CAR_W - 0.10, rearX - 0.06, BODY_MID_Y, 0, 0, 0, 0, UV_DARK);

  // Subtle glowing cab windshields (front & rear)
  pushBox(trainWinBucket, 0.08, 0.92, CAR_W - 0.56, frontX + 0.16, BODY_BOT_Y + 1.82, 0);
  pushBox(trainWinBucket, 0.08, 0.92, CAR_W - 0.56, rearX - 0.16, BODY_BOT_Y + 1.82, 0);

  // Leading Cab Front Headlights (warm-white dual LEDs + glowing upper headsign)
  for (const lz of [-0.94, 0.94]) {
    pushBox(trainHeadBucket, 0.14, 0.24, 0.38, frontX + 0.18, BODY_BOT_Y + 0.88, lz);
  }
  pushBox(trainHeadBucket, 0.10, 0.24, 1.35, frontX + 0.18, ROOF_Y - 0.22, 0);

  // Forward headlight glow flare (both forward-facing and town-side visible glow wash)
  const headFlareFront = new THREE.PlaneGeometry(4.4, 3.6);
  pushGeo(trainHaloBucket, headFlareFront, composeMatrix(frontX + 0.65, BODY_BOT_Y + 0.95, 0, 0, Math.PI * 0.5, 0));
  for (const sgn of [-1, 1]) {
    const headBeamSide = new THREE.PlaneGeometry(5.6, 2.8);
    pushGeo(trainHaloBucket, headBeamSide, composeMatrix(frontX + 2.2, BODY_BOT_Y + 0.92, sgn * 1.55, 0, sgn > 0 ? 0 : Math.PI, 0));
  }

  // Trailing Cab Rear Taillights (vivid ruby-red dual LEDs)
  for (const lz of [-0.94, 0.94]) {
    pushBox(trainTailBucket, 0.14, 0.22, 0.36, rearX - 0.18, BODY_BOT_Y + 0.88, lz);
  }

  // Finalize train merged meshes (5 draw calls total)
  const trainBodyMesh = buildMergedMesh(trainBodyBucket, trainBodyMat, 'SkylineTrainBody');
  const trainWinMesh = buildMergedMesh(trainWinBucket, trainWindowMat, 'SkylineTrainWindows');
  const trainHeadMesh = buildMergedMesh(trainHeadBucket, trainHeadlightMat, 'SkylineTrainHeadlights');
  const trainTailMesh = buildMergedMesh(trainTailBucket, trainTaillightMat, 'SkylineTrainTaillights');
  const trainHaloMesh = buildMergedMesh(trainHaloBucket, trainHaloMat, 'SkylineTrainGlowHalo');

  for (const m of [trainBodyMesh, trainWinMesh, trainHeadMesh, trainTailMesh, trainHaloMesh]) {
    if (m) trainGroup.add(m);
  }

  // Place train on initial south track
  trainGroup.position.set(0, 0, TRACK_SOUTH_Z);

  // =========================================================================
  // 5. DYNAMIC TIME-OF-DAY & ANIMATION CONTROLLER (Zero Per-Frame Allocations!)
  // =========================================================================

  let currentNightFactor = 1.0;

  // Train schedule constants (~18 seconds per commuter pass, alternating directions!)
  const TRAIN_CYCLE_SEC = 18.0;
  const TRAIN_CROSS_SEC = 14.4; // Smooth ~24.5 m/s (~88 km/h) commuter cruise across 352m
  const TRAIN_EDGE_X = 176.0;   // Fully clears the ±140m viaduct ends (half train length ≈ 30.3m)
  // Start offset so the first glowing train is gracefully crossing the central vista on load!
  const INITIAL_PHASE_SEC = 7.0;

  function setNightFactor(nightFactor) {
    const f = Math.max(0, Number.isFinite(nightFactor) ? nightFactor : 1.0);
    currentNightFactor = f;
    const dayMode = f < 0.18;

    // Rooftop neon signs: crisp enamel signage in Siang, radiant Tokyo neon glow in Senja & Malam
    neonCyanMat.emissiveIntensity = 0.16 + 3.45 * f;
    neonAmberMat.emissiveIntensity = 0.16 + 3.35 * f;
    neonRoseMat.emissiveIntensity = 0.16 + 3.45 * f;

    // Glowing commuter train passenger windows: warm golden cabin ribbon at dusk/night
    trainWindowMat.emissiveIntensity = 0.28 + 3.95 * f;
    trainWindowMat.color.setHex(dayMode ? 0x3b4d63 : 0xffe4b8);

    // Front headlights & rear taillights stay visible even in rain/daylight, brighter at night
    trainHeadlightMat.emissiveIntensity = 1.8 + 5.8 * f;
    trainTaillightMat.emissiveIntensity = 1.1 + 5.1 * f;

    // Viaduct railway block signals
    viaductSignalMat.emissiveIntensity = 1.1 + 3.4 * f;

    // Soft additive warm window glow halo (faded out cleanly in daytime)
    if (trainHaloMesh) {
      const haloAlpha = Math.max(0, (f - 0.15) * 0.42);
      trainHaloMat.opacity = Math.min(0.58, haloAlpha);
      trainHaloMesh.visible = haloAlpha > 0.02;
    }
  }

  function update(time) {
    const t = Number.isFinite(time) ? time : 0;

    // --- Smooth Commuter Train Gliding Animation (every ~18s, alternating tracks!) ---
    const total = t + INITIAL_PHASE_SEC;
    const passIndex = Math.floor(total / TRAIN_CYCLE_SEC);
    const localT = total - passIndex * TRAIN_CYCLE_SEC;

    if (localT <= TRAIN_CROSS_SEC) {
      const u = localT / TRAIN_CROSS_SEC;
      // Gentle ease at far hidden edges, steady realistic commuter cruise across visible horizon
      const ease = u < 0.06
        ? (u * u) / 0.06
        : u > 0.94
          ? 1.0 - ((1.0 - u) * (1.0 - u)) / 0.06
          : u;
      const smoothU = u * 0.85 + ease * 0.15;

      // Authentic Japanese left-hand rail running:
      // Pass 0 (even): Westbound (dir = -1) on closer South track (-110.35)
      // Pass 1 (odd):  Eastbound (dir = +1) on North track (-113.65)
      const isEastbound = (passIndex & 1) === 1;
      const xPos = isEastbound
        ? -TRAIN_EDGE_X + smoothU * (TRAIN_EDGE_X * 2)
        : TRAIN_EDGE_X - smoothU * (TRAIN_EDGE_X * 2);

      trainGroup.visible = true;
      trainGroup.position.x = xPos;
      // Subtle micro-vibration from welded rail joints
      trainGroup.position.y = Math.sin(t * 21.0) * 0.008;
      trainGroup.position.z = isEastbound ? TRACK_NORTH_Z : TRACK_SOUTH_Z;
      trainGroup.rotation.y = isEastbound ? 0 : Math.PI;
    } else {
      trainGroup.visible = false;
    }

    // --- Subtle Organic Skyline Neon Shimmer & Signal Pulse (Dusk/Night only) ---
    if (currentNightFactor > 0.15) {
      const f = currentNightFactor;
      const shimCyan = 0.97 + 0.03 * Math.sin(t * 2.1 + 0.4);
      const shimAmber = 0.97 + 0.03 * Math.sin(t * 1.7 + 2.1);
      const shimRose = 0.96 + 0.04 * Math.sin(t * 2.6 + 4.3);
      neonCyanMat.emissiveIntensity = (0.16 + 3.45 * f) * shimCyan;
      neonAmberMat.emissiveIntensity = (0.16 + 3.35 * f) * shimAmber;
      neonRoseMat.emissiveIntensity = (0.16 + 3.45 * f) * shimRose;

      const sigPulse = 0.82 + 0.18 * Math.sin(t * 1.8);
      viaductSignalMat.emissiveIntensity = (1.1 + 3.4 * f) * sigPulse;
    }
  }

  // Initialize materials & initial train pose cleanly
  setNightFactor(1.0);
  update(0);

  return {
    group,
    setNightFactor,
    update,
  };
}
