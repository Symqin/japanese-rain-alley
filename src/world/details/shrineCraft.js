import * as THREE from 'three';
import { createRng } from '../../roadPath.js';
import { BRIDGE_X } from '../../townMap.js';

// =============================================================================
// PROCEDURAL SHRINE TEXTURES (CANVAS-BASED, LIGHTWEIGHT & CRISP)
// =============================================================================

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

function createBraidedStrawTexture() {
  const w = 128;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const localRng = createRng(4117);

  ctx.fillStyle = '#c5a86b';
  ctx.fillRect(0, 0, w, h);

  // Diagonal braided rice-straw strands
  for (let i = -h; i < w + h; i += 8) {
    ctx.strokeStyle = 'rgba(110, 82, 38, 0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h, h);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(235, 212, 152, 0.36)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(i + 3, 0);
    ctx.lineTo(i + 3 + h, h);
    ctx.stroke();
  }

  // Fine dried straw fibers
  for (let i = 0; i < 260; i++) {
    const x = localRng() * w;
    const y = localRng() * h;
    const len = 8 + localRng() * 14;
    ctx.strokeStyle =
      localRng() < 0.5
        ? 'rgba(92, 68, 30, 0.28)'
        : 'rgba(244, 224, 170, 0.30)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len * 0.72, y + len * 0.68);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  return tex;
}

function createBambooTexture() {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const localRng = createRng(5231);

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, '#62783e');
  grad.addColorStop(0.35, '#8ca052');
  grad.addColorStop(0.7, '#758b45');
  grad.addColorStop(1.0, '#5a6e37');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical bamboo fibers
  for (let i = 0; i < 120; i++) {
    const x = localRng() * w;
    ctx.fillStyle =
      localRng() < 0.5
        ? 'rgba(42, 54, 22, 0.18)'
        : 'rgba(204, 214, 146, 0.16)';
    ctx.fillRect(x, 0, 1 + localRng() * 1.5, h);
  }

  // Iconic horizontal bamboo joint node rings
  for (const ny of [46, 128, 210]) {
    ctx.fillStyle = 'rgba(54, 48, 22, 0.62)';
    ctx.fillRect(0, ny - 3, w, 4);
    ctx.fillStyle = 'rgba(222, 218, 168, 0.55)';
    ctx.fillRect(0, ny + 1, w, 3);
    ctx.fillStyle = 'rgba(44, 52, 20, 0.35)';
    ctx.fillRect(0, ny + 4, w, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createBasinWaterTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  // Deep clear mountain-spring stone-tinted water
  const bg = ctx.createRadialGradient(S * 0.5, S * 0.5, 10, S * 0.5, S * 0.5, S * 0.62);
  bg.addColorStop(0.0, '#5a9096');
  bg.addColorStop(0.55, '#2f5a64');
  bg.addColorStop(1.0, '#162d36');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Delicate concentric ripples radiating from the bamboo spout splash point
  const sx = S * 0.5;
  const sy = S * 0.56;
  for (let r = 8; r < 140; r += 13) {
    const alpha = Math.max(0.04, 0.38 * (1 - r / 145));
    ctx.strokeStyle = `rgba(218, 245, 250, ${alpha.toFixed(3)})`;
    ctx.lineWidth = r < 30 ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Bright soft foam highlight right under the water stream
  const splash = ctx.createRadialGradient(sx, sy, 1, sx, sy, 16);
  splash.addColorStop(0, 'rgba(242, 252, 255, 0.85)');
  splash.addColorStop(0.45, 'rgba(180, 228, 238, 0.35)');
  splash.addColorStop(1, 'rgba(180, 228, 238, 0.0)');
  ctx.fillStyle = splash;
  ctx.beginPath();
  ctx.arc(sx, sy, 16, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEmaPlaqueTexture() {
  const w = 160;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const localRng = createRng(7741);

  // Warm raw hinoki cypress wood surface
  ctx.fillStyle = '#e2c593';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal wood grain streaks
  for (let i = 0; i < 65; i++) {
    const y = localRng() * h;
    ctx.fillStyle =
      localRng() < 0.5
        ? 'rgba(148, 108, 60, 0.16)'
        : 'rgba(255, 242, 212, 0.16)';
    ctx.fillRect(0, y, w, 1 + localRng() * 2);
  }

  // Painted vermilion border accent along lower half
  ctx.strokeStyle = '#b93224';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 34, w - 16, h - 42);

  // Hanging cord hole + vermilion cord at top peak
  ctx.fillStyle = '#3b2416';
  ctx.beginPath();
  ctx.arc(w * 0.5, 16, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#cc2a1e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 0);
  ctx.lineTo(w * 0.5, 15);
  ctx.stroke();

  // Painted mini Vermilion Torii motif on the left side
  ctx.fillStyle = '#c82b1d';
  ctx.fillRect(22, 54, 42, 5);
  ctx.fillRect(26, 63, 34, 3.5);
  ctx.fillRect(30, 58, 5, 42);
  ctx.fillRect(51, 58, 5, 42);

  // Gold sun disc & pink sakura blossom accents
  ctx.fillStyle = '#e5a82e';
  ctx.beginPath();
  ctx.arc(43, 46, 7, 0, Math.PI * 2);
  ctx.fill();

  for (const [px, py] of [
    [26, 92],
    [60, 86],
    [72, 48],
  ]) {
    ctx.fillStyle = '#f29ab4';
    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Handwritten sumi-ink prayer calligraphy strokes on right half
  ctx.fillStyle = '#201b18';
  ctx.font = 'bold 20px serif';
  ctx.textAlign = 'center';
  ctx.fillText('願', 112, 62);
  ctx.font = 'bold 17px serif';
  ctx.fillText('叶', 112, 84);
  ctx.fillText('福', 112, 106);

  ctx.font = '13px serif';
  ctx.fillStyle = '#3a322c';
  ctx.fillText('家内安全', 136, 78);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRedFabricBibTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const localRng = createRng(8209);

  // Deep vermilion/crimson shrine cotton cloth
  ctx.fillStyle = '#c9211b';
  ctx.fillRect(0, 0, S, S);

  // Subtle woven linen cross-hatch texture
  for (let i = 0; i < S; i += 4) {
    ctx.fillStyle = 'rgba(70, 8, 6, 0.14)';
    ctx.fillRect(0, i, S, 1);
    ctx.fillRect(i, 0, 1, S);
  }
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle =
      localRng() < 0.5
        ? 'rgba(255, 110, 88, 0.08)'
        : 'rgba(65, 6, 6, 0.10)';
    ctx.fillRect(localRng() * S, localRng() * S, 3, 2);
  }

  // Gold embroidered lower edge & subtle Inari crest motif
  ctx.strokeStyle = '#e5b84b';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, S - 12, S - 12);

  // Gold sacred jewel emblem at center of bib
  ctx.fillStyle = '#e9bd52';
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.56, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(S * 0.5 - 12, S * 0.52);
  ctx.lineTo(S * 0.5, S * 0.30);
  ctx.lineTo(S * 0.5 + 12, S * 0.52);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShrineSignTexture(text, {
  w = 128,
  h = 256,
  bg = '#1b1816',
  fg = '#e4be5c',
  border = '#c99e3e',
  vertical = true,
  fontSize = 44,
} = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = Math.max(3, Math.round(Math.min(w, h) * 0.045));
    ctx.strokeRect(5, 5, w - 10, h - 10);
  }

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${fontSize}px serif`;

  if (vertical) {
    const chars = Array.from(text);
    const pad = h * 0.14;
    const span = h - pad * 2;
    const step = span / Math.max(1, chars.length);
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], w * 0.5, pad + step * (i + 0.5));
    }
  } else {
    ctx.fillText(text, w * 0.5, h * 0.52);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChochinTexture(text = '奉納') {
  const w = 128;
  const h = 192;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Warm cream-ivory washi paper lantern with vermilion top/bottom bands
  ctx.fillStyle = '#fff0cf';
  ctx.fillRect(0, 0, w, h);

  // Horizontal bamboo ribbing rings
  ctx.strokeStyle = 'rgba(138, 92, 46, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 16; y < h; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Red ornamental collar bands
  ctx.fillStyle = '#c42b1c';
  ctx.fillRect(0, 0, w, 20);
  ctx.fillRect(0, h - 20, w, 20);

  // Crisp black calligraphy on front & back faces of the cylinder
  ctx.fillStyle = '#181412';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 42px serif';
  const chars = Array.from(text);
  for (const cx of [w * 0.25, w * 0.75]) {
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cx, 66 + i * 56);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// =============================================================================
// CUSTOM SCULPTED GEOMETRY BUILDERS
// =============================================================================

/**
 * Build a ceremonial tapered, 3-strand helically twisted Shimenawa straw rope
 * along any 3D CatmullRomCurve3.
 */
function buildShimenawaGeometry(curve, tubularSegs = 28, radialSegs = 10, maxR = 0.12, endR = 0.036) {
  const geo = new THREE.TubeGeometry(curve, tubularSegs, 1.0, radialSegs, false);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const tmpCenter = new THREE.Vector3();
  const tmpPt = new THREE.Vector3();
  const tmpOffset = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const u = THREE.MathUtils.clamp(uv.getX(i), 0, 1);
    const v = uv.getY(i);
    curve.getPointAt(u, tmpCenter);
    tmpPt.fromBufferAttribute(pos, i);
    tmpOffset.subVectors(tmpPt, tmpCenter);

    // Ceremonial thick center bulge tapering cleanly toward tied ends
    const bulge = Math.pow(Math.sin(u * Math.PI), 0.72);
    const baseR = endR + (maxR - endR) * bulge;
    // 3-strand helical twist ridge
    const theta = v * Math.PI * 2;
    const braid = 1.0 + 0.15 * Math.sin(3.0 * theta + u * Math.PI * 22.0);
    const r = baseR * braid;

    tmpOffset.multiplyScalar(r);
    pos.setXYZ(
      i,
      tmpCenter.x + tmpOffset.x,
      tmpCenter.y + tmpOffset.y,
      tmpCenter.z + tmpOffset.z
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build an authentic 3D folded zigzag white washi paper Shide streamer
 * hanging downward from local origin (0, 0, 0).
 */
function createShideGeometry(scale = 1.0) {
  const s = scale;
  const positions = [];
  const uvs = [];

  // 4 alternating folded paper segments forming the iconic Shinto lightning silhouette
  const segs = [
    { x0: -0.028, y0: 0.0, z0: 0.0, x1: 0.028, y1: -0.095, z1: 0.012, w: 0.044 },
    { x0: 0.028, y0: -0.088, z0: 0.012, x1: -0.044, y1: -0.185, z1: -0.010, w: 0.048 },
    { x0: -0.044, y0: -0.178, z0: -0.010, x1: 0.042, y1: -0.285, z1: 0.012, w: 0.052 },
    { x0: 0.042, y0: -0.278, z0: 0.012, x1: -0.026, y1: -0.385, z1: -0.008, w: 0.056 },
  ];

  for (const seg of segs) {
    const hw = seg.w * 0.5 * s;
    const ax = (seg.x0 - hw) * s, ay = seg.y0 * s, az = seg.z0 * s;
    const bx = (seg.x0 + hw) * s, by = seg.y0 * s, bz = seg.z0 * s;
    const cx = (seg.x1 + hw) * s, cy = seg.y1 * s, cz = seg.z1 * s;
    const dx = (seg.x1 - hw) * s, dy = seg.y1 * s, dz = seg.z1 * s;

    positions.push(
      ax, ay, az, bx, by, bz, cx, cy, cz,
      ax, ay, az, cx, cy, cz, dx, dy, dz
    );
    uvs.push(
      0, 1, 1, 1, 1, 0,
      0, 1, 1, 0, 0, 0
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a crisp pentagonal house-shaped wooden Ema prayer plaque geometry
 * with normalized [0..1] UVs so painted Torii/kanji art maps cleanly on both sides.
 */
function createEmaPlaqueGeometry() {
  const hw = 0.068;
  const hSide = 0.072;
  const hPeak = 0.108;
  const depth = 0.012;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, hSide);
  shape.lineTo(0, hPeak);
  shape.lineTo(-hw, hSide);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
  });
  geo.translate(0, -hPeak, -depth * 0.5); // Pivot near top peak where the hanging cord attaches

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const u = THREE.MathUtils.clamp((px + hw) / (hw * 2), 0, 1);
    const v = THREE.MathUtils.clamp((py + hPeak) / hPeak, 0, 1);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a gracefully tapered upright Kitsune fox flame-tail geometry.
 */
function createKitsuneTailGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.10, -0.15),
    new THREE.Vector3(0, 0.22, -0.33),
    new THREE.Vector3(0, 0.48, -0.37),
    new THREE.Vector3(0, 0.76, -0.27),
    new THREE.Vector3(0, 0.94, -0.20),
  ]);
  const geo = new THREE.TubeGeometry(curve, 18, 1.0, 9, false);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const center = new THREE.Vector3();
  const pt = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const u = THREE.MathUtils.clamp(uv.getX(i), 0, 1);
    curve.getPointAt(u, center);
    pt.fromBufferAttribute(pos, i).sub(center);

    // Slender base -> lush plush mid-tail -> sharp sacred jewel/flame point at tip
    let r;
    if (u < 0.55) {
      r = THREE.MathUtils.lerp(0.044, 0.118, Math.sin((u / 0.55) * Math.PI * 0.5));
    } else {
      const t = (u - 0.55) / 0.45;
      r = THREE.MathUtils.lerp(0.118, 0.010, Math.pow(t, 1.35));
    }
    pt.multiplyScalar(r);
    pos.setXYZ(i, center.x + pt.x, center.y + pt.y, center.z + pt.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a curved draped crimson fabric bib (yodarekake) that wraps snugly over
 * the Kitsune's chest.
 */
function createKitsuneBibGeometry() {
  const segX = 6;
  const segY = 6;
  const geo = new THREE.PlaneGeometry(0.26, 0.29, segX, segY);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i); // 0..1 across width
    const v = uv.getY(i); // 0 bottom .. 1 top (neck)
    const xNorm = (u - 0.5) * 2; // -1..+1

    // Classic rounded apron shape: narrower at neck, widest at mid-chest, rounded V at bottom
    const widthProfile =
      v > 0.72
        ? THREE.MathUtils.lerp(1.0, 0.68, (v - 0.72) / 0.28)
        : Math.pow(Math.max(0.04, Math.sin(v * Math.PI * 0.68 + 0.12)), 0.55);

    const x = xNorm * 0.135 * widthProfile;
    const y = (v - 1.0) * 0.29; // hangs from y = 0 down to -0.29
    // Wrap gracefully backward around chest cylinder + natural outward drape over belly
    const wrapZ = -xNorm * xNorm * 0.055 * widthProfile;
    const drapeZ = Math.sin(v * Math.PI) * 0.028 + (1.0 - v) * 0.022;

    pos.setXYZ(i, x, y, wrapZ + drapeZ);
  }
  geo.computeVertexNormals();
  return geo;
}

// =============================================================================
// MAIN EXPORTED SHRINE CRAFT BUILDER
// =============================================================================

export function createShrineDetails(textures = {}, rng = null, lightPool = null) {
  const rand = typeof rng === 'function' ? rng : createRng(9041);
  const group = new THREE.Group();
  group.name = 'shrineCraftDetails';

  const PLAZA_Y = 0.05;
  const dynamicSprites = [];

  // ===========================================================================
  // 1. SHARED CURATED KYOTO SHRINE MATERIALS
  // ===========================================================================
  const cedarMat = makeTiledMat(textures.woodPlankAged, 1.4, 1.4, {
    color: 0xc29e76,
    roughness: 0.84,
    normalScale: new THREE.Vector2(1.4, 1.4),
  });
  const darkTimberMat = makeTiledMat(textures.woodPlankDark, 1.5, 1.5, {
    color: 0x3b2a1e,
    roughness: 0.86,
  });
  const roofTileMat = makeTiledMat(textures.kawaraTile, 2.2, 1.8, {
    color: 0x2b3240,
    roughness: 0.42,
    metalness: 0.08,
    normalScale: new THREE.Vector2(1.3, 1.3),
  });
  const graniteMat = makeTiledMat(textures.concreteGutter, 1.8, 1.8, {
    color: 0x878a82,
    roughness: 0.88,
  });
  const wetGravelMat = makeTiledMat(textures.concreteBlock, 2.8, 2.8, {
    color: 0x2e3338,
    roughness: 0.46,
    metalness: 0.05,
  });
  const kitsuneStoneMat = makeTiledMat(textures.plasterWarm || textures.concreteGutter, 1.6, 1.6, {
    color: 0xd6d2c5,
    roughness: 0.80,
    metalness: 0.02,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x232730,
    roughness: 0.46,
    metalness: 0.68,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a83a,
    roughness: 0.26,
    metalness: 0.86,
  });
  const bambooMat = new THREE.MeshStandardMaterial({
    map: createBambooTexture(),
    roughness: 0.42,
    metalness: 0.04,
  });
  const ladleWoodMat = new THREE.MeshStandardMaterial({
    color: 0xdcc08e,
    roughness: 0.68,
    metalness: 0.02,
  });
  const basinWaterMat = new THREE.MeshStandardMaterial({
    map: createBasinWaterTexture(),
    color: 0xaadbe2,
    roughness: 0.07,
    metalness: 0.16,
    transparent: true,
    opacity: 0.88,
  });
  const waterStreamMat = new THREE.MeshStandardMaterial({
    color: 0xd8f4fa,
    roughness: 0.06,
    metalness: 0.10,
    transparent: true,
    opacity: 0.66,
  });
  const bibCrimsonMat = new THREE.MeshStandardMaterial({
    map: createRedFabricBibTexture(),
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const ropeRedMat = new THREE.MeshStandardMaterial({
    color: 0xc2241c,
    roughness: 0.88,
    metalness: 0.02,
  });
  const ropeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xeee8da,
    roughness: 0.88,
    metalness: 0.02,
  });
  const strawMat = new THREE.MeshStandardMaterial({
    map: createBraidedStrawTexture(),
    color: 0xd8be82,
    roughness: 0.90,
    metalness: 0.02,
  });
  const shidePaperMat = new THREE.MeshStandardMaterial({
    color: 0xf7f4eb,
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const emaInstancedMat = new THREE.MeshStandardMaterial({
    map: createEmaPlaqueTexture(),
    color: 0xffffff, // Multiplied by per-instance hinoki wood tint
    roughness: 0.78,
    metalness: 0.02,
  });

  // Procedural calligraphy plaque materials (polygonOffset guarantees zero Z-fighting on flush faces)
  const toriiPlaqueMat = new THREE.MeshStandardMaterial({
    map: createShrineSignTexture('稲荷神社', {
      w: 128,
      h: 220,
      bg: '#161414',
      fg: '#ecc358',
      border: '#d6a63e',
      vertical: true,
      fontSize: 42,
    }),
    roughness: 0.36,
    metalness: 0.22,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const chozuyaStoneSignMat = new THREE.MeshStandardMaterial({
    map: createShrineSignTexture('洗心', {
      w: 192,
      h: 96,
      bg: '#7d8078',
      fg: '#2d312c',
      border: '#5a5e56',
      vertical: false,
      fontSize: 52,
    }),
    roughness: 0.90,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const emaHeaderMat = new THREE.MeshStandardMaterial({
    map: createShrineSignTexture('絵馬掛', {
      w: 220,
      h: 72,
      bg: '#422d1e',
      fg: '#efe0be',
      border: '#b89460',
      vertical: false,
      fontSize: 40,
    }),
    roughness: 0.78,
  });
  const pedestalKanjiMat = new THREE.MeshStandardMaterial({
    map: createShrineSignTexture('奉納', {
      w: 112,
      h: 196,
      bg: '#7e8179',
      fg: '#333630',
      border: '#60635b',
      vertical: true,
      fontSize: 52,
    }),
    roughness: 0.90,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const saisenPlaqueMat = new THREE.MeshStandardMaterial({
    map: createShrineSignTexture('賽銭', {
      w: 160,
      h: 80,
      bg: '#322217',
      fg: '#f0e2be',
      border: '#c29944',
      vertical: false,
      fontSize: 42,
    }),
    roughness: 0.75,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  // Emissive warm shrine lantern materials controlled by setNightFactor
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b0,
    emissive: new THREE.Color(0xff9a3c),
    emissiveIntensity: 3.4,
    roughness: 0.35,
  });
  const chochinTex = createChochinTexture('奉納');
  const haidenChochinMat = new THREE.MeshStandardMaterial({
    map: chochinTex,
    emissive: new THREE.Color(0xff9238),
    emissiveMap: chochinTex,
    emissiveIntensity: 2.2,
    roughness: 0.42,
  });

  // Reusable small glow sprite helper
  function addGlowSprite(worldPos, colorHex, scale, baseOpacity) {
    if (!textures.glowSprite) return;
    const spMat = new THREE.SpriteMaterial({
      map: textures.glowSprite,
      color: colorHex,
      transparent: true,
      opacity: baseOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(spMat);
    sp.position.copy(worldPos);
    sp.scale.set(scale, scale, 1);
    sp.userData.noMerge = true;
    group.add(sp);
    dynamicSprites.push({ sprite: sp, baseOpacity });
  }

  // Reusable wooden gabled mini-roof builder (solid gable fillers, zero hollow gaps!)
  function buildGabledRoof(parent, width, depth, eaveY, rise) {
    const halfD = depth * 0.5;
    const slopeLen = Math.hypot(halfD + 0.14, rise);
    const slopeAng = Math.atan2(rise, halfD);

    const slopeGeo = new THREE.BoxGeometry(width, 0.09, slopeLen);
    for (const sgn of [-1, 1]) {
      const sl = new THREE.Mesh(slopeGeo, roofTileMat);
      sl.position.set(0, eaveY + rise * 0.5, sgn * halfD * 0.5);
      sl.rotation.x = sgn * slopeAng;
      sl.castShadow = true;
      sl.receiveShadow = true;
      parent.add(sl);

      // Exposed timber fascia bar along eave edge
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.075, 0.06), darkTimberMat);
      fascia.position.set(0, eaveY - 0.02, sgn * (halfD + 0.04));
      parent.add(fascia);
    }

    // Solid wooden gable triangle ends
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-halfD + 0.05, 0);
    gableShape.lineTo(halfD - 0.05, 0);
    gableShape.lineTo(0, rise - 0.03);
    gableShape.closePath();
    const gableDepth = Math.max(0.12, width - 0.44);
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
      depth: gableDepth,
      bevelEnabled: false,
    });
    gableGeo.rotateY(Math.PI * 0.5);
    gableGeo.translate(-gableDepth * 0.5, eaveY - 0.02, 0);
    parent.add(new THREE.Mesh(gableGeo, cedarMat));

    // Raised dark tile ridge beam + upturned Kyoto onigawara end caps
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.15, 0.18), darkIronMat);
    ridge.position.set(0, eaveY + rise + 0.05, 0);
    parent.add(ridge);

    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.22), darkIronMat);
      cap.position.set(sx * (width * 0.5 + 0.08), eaveY + rise + 0.10, 0);
      parent.add(cap);
    }
  }

  // ===========================================================================
  // 2. CHOZUYA (WATER PURIFICATION PAVILION) — Right side (x = -7.2, z = -75.5)
  // ===========================================================================
  {
    const cz = new THREE.Group();
    cz.name = 'chozuyaPavilion';
    cz.position.set(-7.2, PLAZA_Y, -75.5);
    // Face -X toward the central stone approach path (x = -14)
    cz.rotation.y = -Math.PI * 0.5;

    // Wet granite drainage apron & dark pebble trough bed
    const apronOuter = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.09, 2.08), graniteMat);
    apronOuter.position.y = 0.045;
    apronOuter.receiveShadow = true;
    cz.add(apronOuter);

    const pebbleBed = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.06, 1.66), wetGravelMat);
    pebbleBed.position.y = 0.068;
    pebbleBed.receiveShadow = true;
    cz.add(pebbleBed);

    // 4 Carved stone pillar footing blocks (soseki) + 4 sturdy cedar pillars + iron collars
    const postPositions = [
      [-1.08, -0.78],
      [1.08, -0.78],
      [-1.08, 0.78],
      [1.08, 0.78],
    ];
    const postH = 2.28;
    for (const [px, pz] of postPositions) {
      const footing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.26), graniteMat);
      footing.position.set(px, 0.14, pz);
      cz.add(footing);

      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.14, 0.165), darkIronMat);
      collar.position.set(px, 0.28, pz);
      cz.add(collar);

      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, postH, 0.14), cedarMat);
      pillar.position.set(px, 0.22 + postH * 0.5, pz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      cz.add(pillar);

      // Decorative upper bracket block (to-kyou)
      const brk = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.24), darkTimberMat);
      brk.position.set(px, 2.38, pz);
      cz.add(brk);
    }

    // Perimeter upper tie beams (keta & hari) + overhead cross rafters
    for (const pz of [-0.78, 0.78]) {
      const beamX = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.12, 0.12), cedarMat);
      beamX.position.set(0, 2.34, pz);
      cz.add(beamX);
    }
    for (const px of [-1.08, 1.08]) {
      const beamZ = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.94), cedarMat);
      beamZ.position.set(px, 2.40, 0);
      cz.add(beamZ);
    }
    const centerBeam = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1.66), darkTimberMat);
    centerBeam.position.set(0, 2.42, 0);
    cz.add(centerBeam);

    // Gabled kawara mini-roof overhanging the pavilion cleanly
    buildGabledRoof(cz, 3.06, 2.38, 2.48, 0.78);

    // Carved Granite Water Basin (Tsukubai / Chozubachi) — genuinely hollow trough!
    const basinPed = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 0.74), graniteMat);
    basinPed.position.set(0, 0.18, 0.04);
    cz.add(basinPed);

    // Basin bottom slab
    const basinBase = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 0.88), graniteMat);
    basinBase.position.set(0, 0.36, 0.04);
    basinBase.castShadow = true;
    basinBase.receiveShadow = true;
    cz.add(basinBase);

    // 4 thick carved granite basin walls creating a true recessed water well
    const wallH = 0.48;
    const wallY = 0.45 + wallH * 0.5;
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(1.42, wallH, 0.14), graniteMat);
    frontWall.position.set(0, wallY, 0.41);
    frontWall.castShadow = true;
    cz.add(frontWall);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.42, wallH, 0.14), graniteMat);
    backWall.position.set(0, wallY, -0.33);
    backWall.castShadow = true;
    cz.add(backWall);

    for (const sx of [-0.64, 0.64]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, wallH, 0.60), graniteMat);
      sideWall.position.set(sx, wallY, 0.04);
      sideWall.castShadow = true;
      cz.add(sideWall);
    }

    // Carved '洗心' (Cleanse the Heart) stone plaque on front face of the basin
    const basinSign = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.28), chozuyaStoneSignMat);
    basinSign.position.set(0, 0.68, 0.485);
    cz.add(basinSign);

    // Shimmering spring water surface filling the basin interior
    const waterSurf = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.60), basinWaterMat);
    waterSurf.rotation.x = -Math.PI * 0.5;
    waterSurf.position.set(0, 0.855, 0.04);
    cz.add(waterSurf);

    // Bamboo Water Spout (Kakehi): vertical feeder pipe, crossbar & horizontal pouring bamboo pipe
    const feedPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 1.18, 9), bambooMat);
    feedPipe.position.set(0, 0.64, -0.44);
    cz.add(feedPipe);

    const spoutSupport = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.10, 8), bambooMat);
    spoutSupport.rotation.z = Math.PI * 0.5;
    spoutSupport.position.set(0, 1.06, -0.34);
    cz.add(spoutSupport);

    const spoutPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.54, 9), bambooMat);
    spoutPipe.rotation.x = Math.PI * 0.5 + 0.12;
    spoutPipe.position.set(0, 1.11, -0.22);
    cz.add(spoutPipe);

    // Black hemp twine lashing binding the bamboo spout joint
    const twine = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.011, 6, 10), darkIronMat);
    twine.position.set(0, 1.09, -0.34);
    cz.add(twine);

    // Falling translucent water stream arcing into the basin water surface
    const streamGeo = new THREE.CylinderGeometry(0.009, 0.014, 0.24, 7);
    const stream = new THREE.Mesh(streamGeo, waterStreamMat);
    stream.position.set(0, 0.96, 0.065);
    stream.rotation.x = -0.14;
    cz.add(stream);

    // Parallel bamboo ladle rest rails (take-sunoko) + 3 wooden ladles (hishaku)
    for (const rz of [0.22, 0.36]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.38, 7), bambooMat);
      rail.rotation.z = Math.PI * 0.5;
      rail.position.set(0, 0.945, rz);
      cz.add(rail);
    }

    const ladleSlots = [
      { x: -0.38, yaw: 0.14 },
      { x: 0.04, yaw: -0.06 },
      { x: 0.42, yaw: -0.18 },
    ];
    for (const slot of ladleSlots) {
      const lg = new THREE.Group();
      lg.position.set(slot.x, 0.98, 0.29);
      lg.rotation.y = slot.yaw;

      // Wooden ladle cup resting face-down neatly over the rails
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.046, 0.072, 10), ladleWoodMat);
      cup.position.set(0, 0.02, -0.04);
      lg.add(cup);

      // Subtle dark bamboo hoop band around cup
      const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.049, 0.012, 10), darkTimberMat);
      hoop.position.set(0, 0.03, -0.04);
      lg.add(hoop);

      // Slender wooden hishaku handle extending forward over the front rim
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.44, 6), ladleWoodMat);
      handle.rotation.x = Math.PI * 0.5;
      handle.position.set(0, 0.026, 0.17);
      lg.add(handle);

      cz.add(lg);
    }

    // Hanging wooden shrine lantern (tsuri-doro) tucked softly under the Chozuya ridge
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 5), darkIronMat);
    chain.position.set(0, 2.28, 0.12);
    cz.add(chain);
    const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.09, 4), darkIronMat);
    lCap.rotation.y = Math.PI * 0.25;
    lCap.position.set(0, 2.10, 0.12);
    cz.add(lCap);
    const lCore = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.19, 0.15), lanternGlowMat);
    lCore.position.set(0, 1.98, 0.12);
    cz.add(lCore);
    const lBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.18), darkIronMat);
    lBase.position.set(0, 1.87, 0.12);
    cz.add(lBase);

    group.add(cz);

    const chozuyaLightPos = new THREE.Vector3(-7.2, PLAZA_Y + 1.96, -75.5);
    addGlowSprite(chozuyaLightPos, 0xffa64a, 0.95, 0.42);
    if (lightPool) {
      lightPool.registerLight({
        position: chozuyaLightPos,
        color: 0xffa44a,
        intensity: 8.5,
        distance: 11,
        decay: 1.85,
        nightOnly: true,
        dayScale: 0.0,
      });
    }
  }

  // ===========================================================================
  // 3. EMA WOODEN PRAYER PLAQUE RACK (EMA-KAKE) — Left side (x = -20.5, z = -76.0)
  // ===========================================================================
  {
    const emaGroup = new THREE.Group();
    emaGroup.name = 'emaPrayerRack';
    emaGroup.position.set(-20.5, PLAZA_Y, -76.0);
    // Angled facing south-east toward approaching visitors along the center path
    emaGroup.rotation.y = Math.PI * 0.38;

    const rackW = 2.68;
    const postX = 1.18;
    const postH = 2.16;

    // Grounded stone footings + twin main cedar posts + stabilizing foot skids & knee braces
    for (const sx of [-postX, postX]) {
      const stonePad = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.72), graniteMat);
      stonePad.position.set(sx, 0.06, 0);
      stonePad.receiveShadow = true;
      emaGroup.add(stonePad);

      const skid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.68), darkTimberMat);
      skid.position.set(sx, 0.17, 0);
      emaGroup.add(skid);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, postH, 0.13), cedarMat);
      post.position.set(sx, 0.12 + postH * 0.5, 0);
      post.castShadow = true;
      post.receiveShadow = true;
      emaGroup.add(post);

      // Diagonal timber knee-braces stabilizing the posts front & back
      for (const sz of [-1, 1]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.44, 0.07), darkTimberMat);
        brace.position.set(sx, 0.34, sz * 0.17);
        brace.rotation.x = sz * 0.62;
        emaGroup.add(brace);
      }

      // Upper eave corbel bracket
      const topBrk = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.82), darkTimberMat);
      topBrk.position.set(sx, 2.22, 0);
      emaGroup.add(topBrk);
    }

    // Bottom sill, top lintel, and 4 horizontal hanging rails for the ema plaques
    const botSill = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.10, 0.11), darkTimberMat);
    botSill.position.set(0, 0.54, 0);
    emaGroup.add(botSill);

    const topLintel = new THREE.Mesh(new THREE.BoxGeometry(rackW + 0.14, 0.12, 0.13), cedarMat);
    topLintel.position.set(0, 2.16, 0);
    emaGroup.add(topLintel);

    const railHeights = [0.88, 1.18, 1.48, 1.78];
    for (const ry of railHeights) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(postX * 2 - 0.06, 0.042, 0.055), darkTimberMat);
      rail.position.set(0, ry, 0);
      emaGroup.add(rail);
    }

    // Wooden '絵馬掛' signboard mounted centered under the front eave
    const emaHeader = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.21, 0.045), emaHeaderMat);
    emaHeader.position.set(0, 2.02, 0.085);
    emaGroup.add(emaHeader);

    // Gabled kawara mini-roof sheltering the wooden wish plaques from Kyoto rain
    buildGabledRoof(emaGroup, rackW + 0.46, 1.06, 2.28, 0.42);

    // Subtle warm lantern hanging under the front eave of the Ema rack
    const emaLampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 5), darkIronMat);
    emaLampStem.position.set(0, 2.24, 0.34);
    emaGroup.add(emaLampStem);
    const emaLampGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.17, 8), lanternGlowMat);
    emaLampGlow.position.set(0, 2.09, 0.34);
    emaGroup.add(emaLampGlow);
    const emaLampCap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.04, 8), darkIronMat);
    emaLampCap.position.set(0, 2.19, 0.34);
    emaGroup.add(emaLampCap);

    // Dozens of instanced painted wooden pentagonal EMA wish plaques (1 draw call!)
    const emaGeo = createEmaPlaqueGeometry();
    const plaques = [];
    const colsPerRow = 10;
    const spanX = postX * 2 - 0.34;

    for (let r = 0; r < railHeights.length; r++) {
      const ry = railHeights[r];
      for (const face of [1, -1]) {
        for (let col = 0; col < colsPerRow; col++) {
          // Leave occasional natural empty spots so it feels organically filled by locals
          if (rand() < 0.14) continue;
          const u = (col + 0.5) / colsPerRow - 0.5;
          const px = u * spanX + (rand() - 0.5) * 0.055;
          const py = ry - 0.015 - rand() * 0.028;
          const pz = face * (0.042 + rand() * 0.018);

          plaques.push({
            pos: new THREE.Vector3(px, py, pz),
            rotX: face * (0.04 + rand() * 0.08),
            rotY: (face === 1 ? 0 : Math.PI) + (rand() - 0.5) * 0.32,
            rotZ: (rand() - 0.5) * 0.18,
            scale: 0.92 + rand() * 0.18,
          });
        }
      }
    }

    const emaInst = new THREE.InstancedMesh(emaGeo, emaInstancedMat, plaques.length);
    emaInst.name = 'emaPlaquesInstanced';
    const dummy = new THREE.Object3D();
    const tintPalette = [0xffffff, 0xfff3de, 0xf8e6c6, 0xffe8d2, 0xedd6b4, 0xfff8eb];
    const tmpColor = new THREE.Color();

    for (let i = 0; i < plaques.length; i++) {
      const p = plaques[i];
      dummy.position.copy(p.pos);
      dummy.rotation.set(p.rotX, p.rotY, p.rotZ);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      emaInst.setMatrixAt(i, dummy.matrix);

      tmpColor.setHex(tintPalette[Math.floor(rand() * tintPalette.length)]);
      emaInst.setColorAt(i, tmpColor);
    }
    emaInst.instanceMatrix.needsUpdate = true;
    if (emaInst.instanceColor) emaInst.instanceColor.needsUpdate = true;
    emaGroup.add(emaInst);

    group.add(emaGroup);

    emaGroup.updateMatrixWorld(true);
    const emaLightWorld = new THREE.Vector3(0, 2.06, 0.38).applyMatrix4(emaGroup.matrixWorld);
    addGlowSprite(emaLightWorld, 0xffa44c, 0.85, 0.38);
    if (lightPool) {
      lightPool.registerLight({
        position: emaLightWorld,
        color: 0xffa248,
        intensity: 7.5,
        distance: 10.5,
        decay: 1.85,
        nightOnly: true,
        dayScale: 0.0,
      });
    }
  }

  // ===========================================================================
  // 4. TWIN SCULPTED KITSUNE FOX GUARDIAN STATUES (OINARI-SAN)
  //    Flanking the Torii/Haiden approach, well clear of center path [-17.5, -10.5]
  // ===========================================================================
  {
    const tailGeo = createKitsuneTailGeometry();
    const bibGeo = createKitsuneBibGeometry();

    function buildKitsuneGuardian(x, z, yaw, side) {
      const kg = new THREE.Group();
      kg.name = side < 0 ? 'kitsuneGuardianLeft' : 'kitsuneGuardianRight';
      kg.position.set(x, PLAZA_Y, z);
      kg.rotation.y = yaw;

      // Multi-tiered Carved Kyoto Stone Pedestal (Daiza), total height = 1.24m
      const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.18, 0.90), graniteMat);
      basePlinth.position.y = 0.09;
      basePlinth.castShadow = true;
      basePlinth.receiveShadow = true;
      kg.add(basePlinth);

      const stepTier = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.76), graniteMat);
      stepTier.position.y = 0.25;
      stepTier.castShadow = true;
      kg.add(stepTier);

      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.72, 0.60), graniteMat);
      shaft.position.y = 0.68;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      kg.add(shaft);

      // Carved front '奉納' (Dedicated) kanji inscription on pedestal shaft
      const kanPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.56), pedestalKanjiMat);
      kanPanel.position.set(0, 0.68, 0.305);
      kg.add(kanPanel);

      const lotusMolding = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.76), graniteMat);
      lotusMolding.position.y = 1.09;
      lotusMolding.castShadow = true;
      kg.add(lotusMolding);

      const topSlab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.10, 0.68), graniteMat);
      topSlab.position.y = 1.19;
      topSlab.receiveShadow = true;
      kg.add(topSlab);

      // Sculpted Proud Seated Kitsune Statue atop pedestal (local y = 1.24)
      const fox = new THREE.Group();
      fox.position.set(0, 1.24, 0);

      // Seated hindquarters & folded hind thighs
      const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), kitsuneStoneMat);
      haunch.scale.set(0.95, 1.08, 1.18);
      haunch.position.set(0, 0.16, -0.05);
      haunch.castShadow = true;
      fox.add(haunch);

      for (const sx of [-1, 1]) {
        const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), kitsuneStoneMat);
        thigh.scale.set(0.85, 1.15, 1.25);
        thigh.position.set(sx * 0.13, 0.12, -0.02);
        fox.add(thigh);

        const hindPaw = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), kitsuneStoneMat);
        hindPaw.scale.set(0.9, 0.55, 1.5);
        hindPaw.position.set(sx * 0.12, 0.028, 0.10);
        fox.add(hindPaw);
      }

      // Proud arched upright torso & chest
      const chest = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), kitsuneStoneMat);
      chest.scale.set(0.92, 1.48, 0.96);
      chest.position.set(0, 0.36, 0.02);
      chest.rotation.x = 0.14;
      chest.castShadow = true;
      fox.add(chest);

      // Slender upright forelegs planted neatly together
      for (const sx of [-1, 1]) {
        const foreleg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.043, 0.36, 8), kitsuneStoneMat);
        foreleg.position.set(sx * 0.072, 0.18, 0.125);
        foreleg.rotation.x = -0.10;
        foreleg.castShadow = true;
        fox.add(foreleg);

        const frontPaw = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), kitsuneStoneMat);
        frontPaw.scale.set(0.95, 0.62, 1.48);
        frontPaw.position.set(sx * 0.072, 0.025, 0.175);
        fox.add(frontPaw);
      }

      // Regal slender neck
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.102, 0.22, 10), kitsuneStoneMat);
      neck.position.set(0, 0.56, 0.055);
      neck.rotation.x = 0.16;
      neck.castShadow = true;
      fox.add(neck);

      // Sculpted Fox Head (turned subtly inward toward shrine visitors)
      const head = new THREE.Group();
      head.position.set(0, 0.68, 0.088);
      head.rotation.y = -side * 0.14;

      const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.105, 11, 9), kitsuneStoneMat);
      cranium.scale.set(0.96, 0.88, 1.18);
      cranium.castShadow = true;
      head.add(cranium);

      // Sculpted cheek ruffs
      for (const sx of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 7), kitsuneStoneMat);
        cheek.scale.set(1.12, 0.72, 1.05);
        cheek.position.set(sx * 0.075, -0.02, 0.005);
        cheek.rotation.y = sx * 0.35;
        head.add(cheek);
      }

      // Pointed elongated fox snout + lower jaw + dark carved nose tip
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.066, 0.21, 9), kitsuneStoneMat);
      snout.rotation.x = Math.PI * 0.5 + 0.08;
      snout.position.set(0, -0.015, 0.17);
      snout.castShadow = true;
      head.add(snout);

      const lowerJaw = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.15, 8), kitsuneStoneMat);
      lowerJaw.rotation.x = Math.PI * 0.5 + 0.16;
      lowerJaw.position.set(0, -0.045, 0.14);
      head.add(lowerJaw);

      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 7, 6), darkIronMat);
      nose.position.set(0, -0.024, 0.275);
      head.add(nose);

      // Carved almond stone eyes
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), darkIronMat);
        eye.scale.set(1.2, 0.6, 0.7);
        eye.position.set(sx * 0.056, 0.022, 0.082);
        eye.rotation.z = sx * -0.25;
        head.add(eye);
      }

      // Tall swept-back pointed Kitsune fox ears
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.20, 5), kitsuneStoneMat);
        ear.scale.set(0.85, 1.0, 0.52);
        ear.position.set(sx * 0.062, 0.138, -0.018);
        ear.rotation.z = sx * -0.22;
        ear.rotation.x = 0.16;
        ear.castShadow = true;
        head.add(ear);
      }

      // Authentic Inari sacred emblem held in mouth: Key (left) & Wish Jewel (right)
      if (side < 0) {
        // Sacred brass granary key (Kagi)
        const keyGroup = new THREE.Group();
        keyGroup.position.set(0, -0.036, 0.205);
        keyGroup.rotation.z = 0.12;
        const keyShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 7), brassMat);
        keyShaft.rotation.z = Math.PI * 0.5;
        keyGroup.add(keyShaft);
        const keyBow = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 6, 10), brassMat);
        keyBow.position.set(-0.135, 0, 0);
        keyGroup.add(keyBow);
        const keyTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.048, 0.016), brassMat);
        keyTeeth.position.set(0.095, -0.025, 0);
        keyGroup.add(keyTeeth);
        head.add(keyGroup);
      } else {
        // Sacred brass wish-fulfilling flame jewel (Hoju)
        const jewelGroup = new THREE.Group();
        jewelGroup.position.set(0, -0.034, 0.215);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), brassMat);
        jewelGroup.add(orb);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.062, 8), brassMat);
        tip.position.y = 0.056;
        jewelGroup.add(tip);
        head.add(jewelGroup);
      }

      fox.add(head);

      // Sweeping Upright Flame-Tipped Kitsune Tail rising proudly behind the back
      const tail = new THREE.Mesh(tailGeo, kitsuneStoneMat);
      tail.castShadow = true;
      fox.add(tail);

      // Bright Red Fabric Bib (Yodarekake) draped snugly around neck & chest
      const bibCollar = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.018, 7, 14), ropeRedMat);
      bibCollar.rotation.x = Math.PI * 0.5 + 0.20;
      bibCollar.position.set(0, 0.525, 0.065);
      fox.add(bibCollar);

      const bibApron = new THREE.Mesh(bibGeo, bibCrimsonMat);
      bibApron.position.set(0, 0.52, 0.152);
      bibApron.rotation.x = -0.10;
      fox.add(bibApron);

      // Tied red ribbon knot tails at the nape of the neck
      for (const sx of [-1, 1]) {
        const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.11, 0.008), ropeRedMat);
        ribbon.position.set(sx * 0.024, 0.46, -0.042);
        ribbon.rotation.z = sx * 0.28;
        ribbon.rotation.x = 0.24;
        fox.add(ribbon);
      }

      kg.add(fox);
      group.add(kg);
    }

    // Twin Kitsune Guardians flanking the Torii/Haiden approach cleanly outside [-17.5, -10.5]
    buildKitsuneGuardian(-18.15, -73.0, 0.36, -1);
    buildKitsuneGuardian(-9.85, -73.0, -0.36, 1);
  }

  // ===========================================================================
  // 5. SHIMENAWA BRAIDED STRAW ROPES + ZIGZAG WHITE SHIDE + SUZU BELL & ROPE
  // ===========================================================================
  {
    const shideGeoLarge = createShideGeometry(1.18);
    const shideGeoMed = createShideGeometry(0.92);

    // Helper: hang a Shimenawa rope with symmetric zigzag Shide & braided straw tassels
    function addShimenawaSpan({
      pLeft,
      pRight,
      sag,
      maxR,
      endR,
      shideCount,
      shideGeo,
      tasselCount = 3,
      zForward = 0.06,
    }) {
      const mid = new THREE.Vector3().lerpVectors(pLeft, pRight, 0.5);
      mid.y -= sag;
      const q1 = new THREE.Vector3().lerpVectors(pLeft, pRight, 0.25);
      q1.y -= sag * 0.72;
      const q3 = new THREE.Vector3().lerpVectors(pLeft, pRight, 0.75);
      q3.y -= sag * 0.72;

      const curve = new THREE.CatmullRomCurve3([pLeft, q1, mid, q3, pRight]);
      const ropeGeo = buildShimenawaGeometry(curve, 28, 10, maxR, endR);
      const ropeMesh = new THREE.Mesh(ropeGeo, strawMat);
      ropeMesh.castShadow = true;
      group.add(ropeMesh);

      // Neat dark twine binding rings at both anchor ends
      for (const u of [0.04, 0.96]) {
        const pt = curve.getPointAt(u);
        const bind = new THREE.Mesh(new THREE.TorusGeometry(endR * 1.15, 0.014, 6, 10), darkIronMat);
        bind.position.copy(pt);
        bind.rotation.y = Math.PI * 0.5;
        group.add(bind);
      }

      // Hanging crisp white zigzag paper Shide
      for (let i = 0; i < shideCount; i++) {
        const u = 0.16 + (0.68 * i) / Math.max(1, shideCount - 1);
        const pt = curve.getPointAt(u);
        const shide = new THREE.Mesh(shideGeo, shidePaperMat);
        shide.position.set(pt.x, pt.y - maxR * 0.45, pt.z + zForward);
        shide.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.16;
        group.add(shide);
      }

      // Hanging conical straw tassels (shimenoko) tucked between the shide
      for (let i = 0; i < tasselCount; i++) {
        const u = 0.26 + (0.48 * i) / Math.max(1, tasselCount - 1);
        const pt = curve.getPointAt(u);
        const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.24, 7), strawMat);
        tassel.rotation.x = Math.PI;
        tassel.position.set(pt.x, pt.y - maxR * 0.55 - 0.10, pt.z - 0.01);
        group.add(tassel);
      }
    }

    // (A) Torii Gate Shimenawa beneath the nuki beam (Torii at BRIDGE_X = -14, z = -71.5)
    addShimenawaSpan({
      pLeft: new THREE.Vector3(BRIDGE_X - 1.98, PLAZA_Y + 4.18, -71.34),
      pRight: new THREE.Vector3(BRIDGE_X + 1.98, PLAZA_Y + 4.18, -71.34),
      sag: 0.34,
      maxR: 0.088,
      endR: 0.034,
      shideCount: 5,
      shideGeo: shideGeoMed,
      tasselCount: 3,
      zForward: 0.055,
    });

    // Gold-lettered '稲荷神社' shrine name plaque face fitted cleanly onto the existing Torii plaque
    const toriiNameFace = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.68), toriiPlaqueMat);
    toriiNameFace.position.set(BRIDGE_X, PLAZA_Y + 4.78, -71.404);
    group.add(toriiNameFace);

    // Solid timber gable triangle closure sealing the Haiden roof ends (zero hollow roof gaps!)
    const haidenGableShape = new THREE.Shape();
    haidenGableShape.moveTo(-3.45, 0);
    haidenGableShape.lineTo(3.45, 0);
    haidenGableShape.lineTo(0, 1.62);
    haidenGableShape.closePath();
    const haidenGableGeo = new THREE.ExtrudeGeometry(haidenGableShape, {
      depth: 8.16,
      bevelEnabled: false,
    });
    haidenGableGeo.rotateY(Math.PI * 0.5);
    haidenGableGeo.translate(BRIDGE_X - 4.08, PLAZA_Y + 4.32, -84.2);
    const haidenGableMesh = new THREE.Mesh(haidenGableGeo, darkTimberMat);
    haidenGableMesh.castShadow = true;
    group.add(haidenGableMesh);

    // Carved 3-tier Kyoto granite entrance steps leading up to the Haiden podium & offering box
    const stepSpecs = [
      { w: 2.8, h: 0.54, d: 0.30, z: -80.82 },
      { w: 3.0, h: 0.36, d: 0.28, z: -80.54 },
      { w: 3.2, h: 0.18, d: 0.28, z: -80.26 },
    ];
    for (const st of stepSpecs) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(st.w, st.h, st.d), graniteMat);
      step.position.set(BRIDGE_X, PLAZA_Y + st.h * 0.5, st.z);
      step.receiveShadow = true;
      step.castShadow = true;
      group.add(step);
    }
    for (const sx of [-1.62, 1.62]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.90), graniteMat);
      cheek.position.set(BRIDGE_X + sx, PLAZA_Y + 0.28, -80.56);
      cheek.receiveShadow = true;
      cheek.castShadow = true;
      group.add(cheek);
    }

    // (B) Grand Ceremonial Haiden Eaves Shimenawa across the front eaves (Haiden at z = -84.2)
    //     Roof eave lip sits at world y ≈ 4.22, z ≈ -80.22; hang cleanly under front overhang at z = -80.82
    const haidenLeft = new THREE.Vector3(BRIDGE_X - 3.85, PLAZA_Y + 4.10, -80.82);
    const haidenRight = new THREE.Vector3(BRIDGE_X + 3.85, PLAZA_Y + 4.10, -80.82);
    addShimenawaSpan({
      pLeft: haidenLeft,
      pRight: haidenRight,
      sag: 0.56,
      maxR: 0.135,
      endR: 0.044,
      shideCount: 5,
      shideGeo: shideGeoLarge,
      tasselCount: 3,
      zForward: 0.075,
    });

    // Timber hanging brackets anchoring the Haiden Shimenawa up into the roof eaves
    for (const sx of [-3.85, 3.85]) {
      const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.11), darkTimberMat);
      hanger.position.set(BRIDGE_X + sx, PLAZA_Y + 4.28, -80.82);
      group.add(hanger);
    }

    // Twin warm glowing Kyoto Chochin lanterns flanking the Haiden front eaves
    for (const sx of [-2.65, 2.65]) {
      const lx = BRIDGE_X + sx;
      const lz = -81.12;
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.72, 5), darkIronMat);
      cord.position.set(lx, PLAZA_Y + 4.02, lz);
      group.add(cord);

      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 0.05, 10), darkIronMat);
      capTop.position.set(lx, PLAZA_Y + 3.66, lz);
      group.add(capTop);

      const chochin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.46, 12), haidenChochinMat);
      chochin.position.set(lx, PLAZA_Y + 3.41, lz);
      group.add(chochin);

      const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.045, 10), darkIronMat);
      capBot.position.set(lx, PLAZA_Y + 3.16, lz);
      group.add(capBot);

      addGlowSprite(new THREE.Vector3(lx, PLAZA_Y + 3.41, lz + 0.05), 0xff983c, 1.15, 0.44);
    }

    // (C) Brass Shrine Bell (Suzu) & Thick Red-and-White Braided Bell Rope (Suzu-o)
    //     Centered directly above the existing offering box (x = -14.0, z = -81.35, top y = 1.26)
    const bellGroup = new THREE.Group();
    bellGroup.name = 'shrineBellAndRope';
    bellGroup.position.set(BRIDGE_X, PLAZA_Y, -81.35);

    // Timber crossbeam tucked beneath the Haiden front overhang supporting the bell mount
    const bellBeam = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.13, 0.14), darkTimberMat);
    bellBeam.position.set(0, 4.18, 0);
    bellGroup.add(bellBeam);

    for (const sx of [-1.15, 1.15]) {
      const bellStrut = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.52, 0.11), darkTimberMat);
      bellStrut.position.set(sx, 4.44, 0);
      bellGroup.add(bellStrut);
    }

    // Iron suspension bracket & brass hanger ring
    const bellHook = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 6), darkIronMat);
    bellHook.position.set(0, 4.02, 0);
    bellGroup.add(bellHook);

    const bellRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 7, 12), brassMat);
    bellRing.position.set(0, 3.88, 0);
    bellGroup.add(bellRing);

    // Main Burnished Brass Shrine Bell (Suzu) — oblate hollow-slit jingle bell
    const suzuSphere = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), brassMat);
    suzuSphere.scale.set(1.12, 0.94, 1.12);
    suzuSphere.position.set(0, 3.68, 0);
    suzuSphere.castShadow = true;
    bellGroup.add(suzuSphere);

    // Equatorial raised brass seam flange
    const suzuFlange = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.022, 8, 18), brassMat);
    suzuFlange.rotation.x = Math.PI * 0.5;
    suzuFlange.position.set(0, 3.68, 0);
    bellGroup.add(suzuFlange);

    // Dark sound slit along the bottom underside of the suzu
    const suzuSlit = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.026, 0.045), darkIronMat);
    suzuSlit.position.set(0, 3.49, 0);
    bellGroup.add(suzuSlit);

    // Twin smaller decorative brass side-bells flanking the main suzu
    for (const sx of [-0.38, 0.38]) {
      const miniDrop = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.34, 5), darkIronMat);
      miniDrop.position.set(sx, 3.98, 0);
      bellGroup.add(miniDrop);
      const miniBell = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), brassMat);
      miniBell.scale.set(1.08, 0.92, 1.08);
      miniBell.position.set(sx, 3.76, 0);
      bellGroup.add(miniBell);
    }

    // Thick 3-Strand Twisted Red-and-White Ceremonial Bell Rope (Suzu-o)
    // Hanging cleanly from beneath the suzu (y = 3.48) down to y = 1.62 above the offering box (y = 1.21 local)
    const ropeTopY = 3.48;
    const ropeBotY = 1.64;
    const ropeSegs = 22;
    const strandSpecs = [
      { phase: 0, mat: ropeRedMat },
      { phase: (Math.PI * 2) / 3, mat: ropeWhiteMat },
      { phase: (Math.PI * 4) / 3, mat: ropeRedMat },
    ];

    for (const st of strandSpecs) {
      const pts = [];
      for (let k = 0; k <= ropeSegs; k++) {
        const t = k / ropeSegs;
        const y = THREE.MathUtils.lerp(ropeTopY, ropeBotY, t);
        // Subtle ergonomic thickening around hand-pull grip zone (t ≈ 0.75)
        const gripSwell = 1.0 + 0.35 * Math.exp(-Math.pow((t - 0.76) / 0.14, 2));
        const spiralR = 0.034 * gripSwell;
        const ang = st.phase + t * Math.PI * 9.5;
        pts.push(new THREE.Vector3(Math.cos(ang) * spiralR, y, Math.sin(ang) * spiralR));
      }
      const strandCurve = new THREE.CatmullRomCurve3(pts);
      const strandGeo = new THREE.TubeGeometry(strandCurve, 26, 0.036, 7, false);
      const strandMesh = new THREE.Mesh(strandGeo, st.mat);
      strandMesh.castShadow = true;
      bellGroup.add(strandMesh);
    }

    // Ornate crimson-and-brass binding collars along the bell rope
    for (const cy of [3.38, 2.55, 1.72]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.075, 10), ropeRedMat);
      band.position.set(0, cy, 0);
      bellGroup.add(band);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.073, 0.011, 6, 12), brassMat);
      trim.rotation.x = Math.PI * 0.5;
      trim.position.set(0, cy, 0);
      bellGroup.add(trim);
    }

    // Lush crimson & brass hanging tassel (fusa) at the bottom of the bell rope
    const tasselCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 9, 7), brassMat);
    tasselCap.position.set(0, 1.62, 0);
    bellGroup.add(tasselCap);

    const tasselSkirt = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.22, 10), ropeRedMat);
    tasselSkirt.position.set(0, 1.49, 0);
    bellGroup.add(tasselSkirt);

    // Authentic wooden coin-grate bars & '賽銭' plaque detailing on the existing Haiden offering box
    // (Existing offerBox in townDistrict.js sits at local y = 0.85, height = 0.72 -> top = 1.21, depth = 0.75)
    for (let i = -3; i <= 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.035, 0.042), cedarMat);
      slat.position.set(0, 1.225, i * 0.088);
      bellGroup.add(slat);
    }
    const saisenPlaque = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.26), saisenPlaqueMat);
    saisenPlaque.position.set(0, 0.96, 0.382);
    bellGroup.add(saisenPlaque);

    group.add(bellGroup);
  }

  // ===========================================================================
  // 6. DAY / DUSK / NIGHT CONTROLLER
  // ===========================================================================
  function setNightFactor(nightFactor = 1.0) {
    const f = Math.max(0, nightFactor);
    lanternGlowMat.emissiveIntensity = 0.16 + 3.6 * f;
    haidenChochinMat.emissiveIntensity = 0.14 + 2.4 * f;

    const showSprites = f > 0.12;
    for (let i = 0; i < dynamicSprites.length; i++) {
      const ds = dynamicSprites[i];
      ds.sprite.visible = showSprites;
      ds.sprite.material.opacity = ds.baseOpacity * Math.min(1.25, f);
    }
  }

  return {
    group,
    setNightFactor,
  };
}
