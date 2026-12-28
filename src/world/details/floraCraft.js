import * as THREE from 'three';
import { createRng } from '../../roadPath.js';
import {
  CROSS_SOUTH_Z,
  CROSS_NORTH_Z,
  CANAL_Z,
  BRIDGE_X,
  getTownGroundHeight,
} from '../../townMap.js';

// =============================================================================
// PROCEDURAL BOTANICAL & STONE TEXTURES (256px crisp mipmapped CanvasTextures)
// =============================================================================

function finalizeCanvasTexture(canvas, isColor = true, repeat = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draw a delicate 7-lobed Japanese maple (momiji / Acer palmatum) palmate leaf.
 */
function drawMomijiLeaf(ctx, cx, cy, radius, angle, fillStyle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  const lobes = 7;
  const spread = Math.PI * 1.48;
  const startA = -spread * 0.5 - Math.PI * 0.5;
  ctx.moveTo(0, radius * 0.25);
  for (let i = 0; i < lobes; i++) {
    const u = i / (lobes - 1);
    const a = startA + u * spread;
    // Center lobes longer than side lobes
    const centerWeight = 1.0 - Math.abs(u - 0.5) * 1.1;
    const tipR = radius * (0.58 + centerWeight * 0.52);
    const baseR = radius * 0.26;
    const halfSpan = (spread / lobes) * 0.44;
    ctx.lineTo(Math.cos(a - halfSpan) * baseR, Math.sin(a - halfSpan) * baseR);
    ctx.lineTo(Math.cos(a) * tipR, Math.sin(a) * tipR);
    ctx.lineTo(Math.cos(a + halfSpan) * baseR, Math.sin(a + halfSpan) * baseR);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Japanese Maple (momiji) spray texture: rich post-rain olive-jade interior
 * leaves transitioning to subtle crimson, russet, and burgundy tips.
 */
function createMomijiFoliageTextures() {
  const S = 256;
  const mapC = document.createElement('canvas');
  mapC.width = S;
  mapC.height = S;
  const ctx = mapC.getContext('2d');

  const alpC = document.createElement('canvas');
  alpC.width = S;
  alpC.height = S;
  const aCtx = alpC.getContext('2d');
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, S, S);

  const rng = createRng(4109);

  // Fine woody twigs fanning from center-bottom
  ctx.strokeStyle = '#33241e';
  aCtx.strokeStyle = '#ffffff';
  for (let i = 0; i < 6; i++) {
    const ang = -Math.PI * 0.5 + (i - 2.5) * 0.42 + (rng() - 0.5) * 0.16;
    const len = 68 + rng() * 52;
    ctx.lineWidth = 3.2;
    aCtx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(S * 0.5, S * 0.62);
    ctx.lineTo(S * 0.5 + Math.cos(ang) * len, S * 0.62 + Math.sin(ang) * len);
    ctx.stroke();
    aCtx.beginPath();
    aCtx.moveTo(S * 0.5, S * 0.62);
    aCtx.lineTo(S * 0.5 + Math.cos(ang) * len, S * 0.62 + Math.sin(ang) * len);
    aCtx.stroke();
  }

  // Deep interior green leaves first, then subtle crimson/burgundy tips along outer fringe
  const innerPalette = ['#2d4724', '#39552a', '#4a5c28', '#5c4b26', '#663c28'];
  const tipPalette = ['#8f2c26', '#a83428', '#78222a', '#b6462e', '#6d262b'];

  for (let i = 0; i < 68; i++) {
    const rNorm = Math.sqrt(rng());
    const r = rNorm * 98;
    const th = rng() * Math.PI * 2;
    const x = S * 0.5 + Math.cos(th) * r;
    const y = S * 0.5 + Math.sin(th) * r * 0.88;
    const rad = 14 + rng() * 14;
    const rot = th + Math.PI * 0.5 + (rng() - 0.5) * 0.8;
    const isCrimsonTip = rNorm > 0.54 ? rng() < 0.72 : rng() < 0.25;
    const pal = isCrimsonTip ? tipPalette : innerPalette;
    const col = pal[Math.floor(rng() * pal.length)];

    drawMomijiLeaf(ctx, x, y, rad, rot, col);
    drawMomijiLeaf(aCtx, x, y, rad, rot, '#ffffff');
  }

  return {
    map: finalizeCanvasTexture(mapC, true),
    alphaMap: finalizeCanvasTexture(alpC, false),
  };
}

/**
 * Weeping Sakura (shidare-zakura) cascading vertical curtain texture:
 * slender drooping twigs draped with soft shell-pink & pale ivory petals.
 */
function createWeepingSakuraCurtainTextures() {
  const W = 256;
  const H = 384;
  const mapC = document.createElement('canvas');
  mapC.width = W;
  mapC.height = H;
  const ctx = mapC.getContext('2d');

  const alpC = document.createElement('canvas');
  alpC.width = W;
  alpC.height = H;
  const aCtx = alpC.getContext('2d');
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, W, H);

  const rng = createRng(5281);
  const petalPalette = ['#eab0c4', '#f5c7d8', '#fde1ec', '#d989a8', '#fff0f5'];
  const budGreen = '#5b7a48';

  const strands = 9;
  for (let s = 0; s < strands; s++) {
    const baseX = 24 + (s / (strands - 1)) * (W - 48) + (rng() - 0.5) * 14;
    const strandLen = H * (0.58 + rng() * 0.36);
    const sway = (rng() - 0.5) * 26;

    // Slender hanging twig
    ctx.strokeStyle = '#47332e';
    ctx.lineWidth = 2.4;
    aCtx.strokeStyle = '#ffffff';
    aCtx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(baseX, 8);
    ctx.quadraticCurveTo(baseX + sway * 0.5, strandLen * 0.55, baseX + sway, strandLen);
    ctx.stroke();
    aCtx.beginPath();
    aCtx.moveTo(baseX, 8);
    aCtx.quadraticCurveTo(baseX + sway * 0.5, strandLen * 0.55, baseX + sway, strandLen);
    aCtx.stroke();

    // Cascading blossom clusters denser toward top, delicate trailing tips below
    const steps = 16;
    for (let k = 0; k < steps; k++) {
      const t = k / (steps - 1);
      const px = baseX + sway * t * t + (rng() - 0.5) * (18 * (1 - t * 0.45));
      const py = 14 + t * (strandLen - 18);
      const clusterCount = t < 0.65 ? 3 : 2;
      for (let c = 0; c < clusterCount; c++) {
        const ox = px + (rng() - 0.5) * 18;
        const oy = py + (rng() - 0.5) * 14;
        const rad = (5.5 + rng() * 7.5) * (1.05 - t * 0.35);
        ctx.fillStyle =
          rng() < 0.08 ? budGreen : petalPalette[Math.floor(rng() * petalPalette.length)];
        ctx.beginPath();
        ctx.ellipse(ox, oy, rad, rad * 0.78, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();

        aCtx.fillStyle = '#ffffff';
        aCtx.beginPath();
        aCtx.ellipse(ox, oy, rad, rad * 0.78, rng() * Math.PI, 0, Math.PI * 2);
        aCtx.fill();
      }
    }
  }

  return {
    map: finalizeCanvasTexture(mapC, true),
    alphaMap: finalizeCanvasTexture(alpC, false),
  };
}

/**
 * Soft Sakura crown canopy cluster for the arched umbrella dome of weeping sakura.
 */
function createSakuraCrownTextures() {
  const S = 256;
  const mapC = document.createElement('canvas');
  mapC.width = S;
  mapC.height = S;
  const ctx = mapC.getContext('2d');

  const alpC = document.createElement('canvas');
  alpC.width = S;
  alpC.height = S;
  const aCtx = alpC.getContext('2d');
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, S, S);

  const rng = createRng(6317);
  const palette = ['#e492b0', '#f4b5cb', '#fad0df', '#ffe6f0', '#d87a9c'];

  for (let i = 0; i < 140; i++) {
    const r = Math.sqrt(rng()) * 100;
    const th = rng() * Math.PI * 2;
    const x = S * 0.5 + Math.cos(th) * r;
    const y = S * 0.5 + Math.sin(th) * r;
    const rad = 7 + rng() * 11;
    const ang = rng() * Math.PI;
    ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
    ctx.beginPath();
    ctx.ellipse(x, y, rad, rad * 0.74, ang, 0, Math.PI * 2);
    ctx.fill();

    aCtx.fillStyle = '#ffffff';
    aCtx.beginPath();
    aCtx.ellipse(x, y, rad, rad * 0.74, ang, 0, Math.PI * 2);
    aCtx.fill();
  }

  return {
    map: finalizeCanvasTexture(mapC, true),
    alphaMap: finalizeCanvasTexture(alpC, false),
  };
}

/**
 * Flowering Japanese Azalea (tsutsuji) foliage card: dense wet dark-emerald
 * leaves studded with vibrant post-rain rose-magenta & blush blossoms.
 */
function createAzaleaTextures() {
  const S = 256;
  const mapC = document.createElement('canvas');
  mapC.width = S;
  mapC.height = S;
  const ctx = mapC.getContext('2d');

  const alpC = document.createElement('canvas');
  alpC.width = S;
  alpC.height = S;
  const aCtx = alpC.getContext('2d');
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, S, S);

  const rng = createRng(7411);
  const leafCols = ['#1b351b', '#234222', '#2c4f26', '#182c18'];
  const bloomCols = ['#d43b7a', '#e65a96', '#b82a64', '#f28ab4', '#f7d4e2'];

  // Dense leafy cushion base
  for (let i = 0; i < 135; i++) {
    const r = Math.sqrt(rng()) * 102;
    const th = rng() * Math.PI * 2;
    const x = S * 0.5 + Math.cos(th) * r;
    const y = S * 0.52 + Math.sin(th) * r * 0.85;
    const rx = 8 + rng() * 10;
    const ry = rx * 0.56;
    const ang = rng() * Math.PI;
    ctx.fillStyle = leafCols[Math.floor(rng() * leafCols.length)];
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    ctx.fill();
    aCtx.fillStyle = '#ffffff';
    aCtx.beginPath();
    aCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Azalea blossoms clustered over the upper leaves
  for (let b = 0; b < 32; b++) {
    const r = Math.sqrt(rng()) * 86;
    const th = rng() * Math.PI * 2;
    const bx = S * 0.5 + Math.cos(th) * r;
    const by = S * 0.48 + Math.sin(th) * r * 0.78;
    const col = bloomCols[Math.floor(rng() * bloomCols.length)];
    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * Math.PI * 2 + rng() * 0.2;
      const px = bx + Math.cos(pa) * 5.2;
      const py = by + Math.sin(pa) * 5.2;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(px, py, 5.4, 3.8, pa, 0, Math.PI * 2);
      ctx.fill();
      aCtx.fillStyle = '#ffffff';
      aCtx.beginPath();
      aCtx.ellipse(px, py, 5.4, 3.8, pa, 0, Math.PI * 2);
      aCtx.fill();
    }
    ctx.fillStyle = '#ffe5f0';
    ctx.beginPath();
    ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: finalizeCanvasTexture(mapC, true),
    alphaMap: finalizeCanvasTexture(alpC, false),
  };
}

/**
 * Japanese Roadside Fern (shida) pinnate frond texture.
 */
function createFernFrondTextures() {
  const W = 128;
  const H = 256;
  const mapC = document.createElement('canvas');
  mapC.width = W;
  mapC.height = H;
  const ctx = mapC.getContext('2d');

  const alpC = document.createElement('canvas');
  alpC.width = W;
  alpC.height = H;
  const aCtx = alpC.getContext('2d');
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, W, H);

  // Central rachis stem
  ctx.strokeStyle = '#2b4720';
  ctx.lineWidth = 3.2;
  aCtx.strokeStyle = '#ffffff';
  aCtx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(W * 0.5, H - 6);
  ctx.lineTo(W * 0.5, 14);
  ctx.stroke();
  aCtx.beginPath();
  aCtx.moveTo(W * 0.5, H - 6);
  aCtx.lineTo(W * 0.5, 14);
  aCtx.stroke();

  const pairs = 15;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const y = H - 22 - t * (H - 42);
    // Natural lance-shaped silhouette: widest near lower-middle, tapering to tip
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.94 + 0.14);
    const len = 10 + env * 44;
    const width = 4.5 + env * 3.8;

    const r = Math.round(34 + t * 28);
    const g = Math.round(68 + t * 44);
    const b = Math.round(28 + t * 14);
    const col = `rgb(${r},${g},${b})`;

    for (const side of [-1, 1]) {
      const ang = side * (0.42 + t * 0.25);
      const px = W * 0.5 + side * len * 0.52;
      const py = y - len * 0.22;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(px, py, len * 0.54, width, -ang, 0, Math.PI * 2);
      ctx.fill();

      aCtx.fillStyle = '#ffffff';
      aCtx.beginPath();
      aCtx.ellipse(px, py, len * 0.54, width, -ang, 0, Math.PI * 2);
      aCtx.fill();
    }
  }

  return {
    map: finalizeCanvasTexture(mapC, true),
    alphaMap: finalizeCanvasTexture(alpC, false),
  };
}

/**
 * Post-rain Hydrangea (ajisai) cluster texture: rich serrated dark-green leaves
 * framing spherical mophead flower umbels in blue-periwinkle or violet-lilac!
 */
function createHydrangeaTextures(variant = 'blue') {
  const S = 256;
  const mapC = document.createElement('canvas');
  mapC.width = S;
  mapC.height = S;
  const ctx = mapC.getContext('2d');

  const alpC = document.createElement('canvas');
  alpC.width = S;
  alpC.height = S;
  const aCtx = alpC.getContext('2d');
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, S, S);

  const rng = createRng(variant === 'blue' ? 8123 : 8741);

  // Broad damp green hydrangea leaves around base & perimeter
  const leafCols = ['#1f3e20', '#294d27', '#19321b', '#325a2c'];
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2 + rng() * 0.2;
    const dist = 42 + rng() * 58;
    const x = S * 0.5 + Math.cos(ang) * dist;
    const y = S * 0.56 + Math.sin(ang) * dist * 0.78;
    const rx = 20 + rng() * 14;
    const ry = 13 + rng() * 8;
    ctx.fillStyle = leafCols[Math.floor(rng() * leafCols.length)];
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    ctx.fill();
    aCtx.fillStyle = '#ffffff';
    aCtx.beginPath();
    aCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    aCtx.fill();
  }

  // 3 spherical hydrangea mophead flower umbels composed of tiny 4-petal florets
  const bluePalette = ['#4b78d6', '#6994eb', '#82a9f5', '#3d5eb8', '#9ebcf7', '#6c79df'];
  const purplePalette = ['#7d5fd1', '#9a7ae6', '#b896f2', '#6448b5', '#c88ce3', '#8c7be8'];
  const pal = variant === 'blue' ? bluePalette : purplePalette;

  const umbels = [
    { cx: S * 0.50, cy: S * 0.40, rad: 48 },
    { cx: S * 0.30, cy: S * 0.54, rad: 38 },
    { cx: S * 0.71, cy: S * 0.52, rad: 38 },
  ];

  for (const u of umbels) {
    // Dark floral shadow backing inside umbel
    ctx.fillStyle = variant === 'blue' ? '#25396e' : '#3a2666';
    ctx.beginPath();
    ctx.arc(u.cx, u.cy, u.rad * 0.85, 0, Math.PI * 2);
    ctx.fill();
    aCtx.fillStyle = '#ffffff';
    aCtx.beginPath();
    aCtx.arc(u.cx, u.cy, u.rad * 0.90, 0, Math.PI * 2);
    aCtx.fill();

    // Dense 4-petal florets
    for (let f = 0; f < 46; f++) {
      const rr = Math.sqrt(rng()) * u.rad * 0.94;
      const th = rng() * Math.PI * 2;
      const fx = u.cx + Math.cos(th) * rr;
      const fy = u.cy + Math.sin(th) * rr;
      const col = pal[Math.floor(rng() * pal.length)];
      const fSize = 4.2 + rng() * 3.4;
      for (let p = 0; p < 4; p++) {
        const pa = (p / 4) * Math.PI * 2 + (rng() - 0.5) * 0.35;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(
          fx + Math.cos(pa) * fSize * 0.65,
          fy + Math.sin(pa) * fSize * 0.65,
          fSize * 0.62,
          fSize * 0.48,
          pa,
          0,
          Math.PI * 2
        );
        ctx.fill();
        aCtx.fillStyle = '#ffffff';
        aCtx.beginPath();
        aCtx.ellipse(
          fx + Math.cos(pa) * fSize * 0.65,
          fy + Math.sin(pa) * fSize * 0.65,
          fSize * 0.62,
          fSize * 0.48,
          pa,
          0,
          Math.PI * 2
        );
        aCtx.fill();
      }
    }
  }

  return {
    map: finalizeCanvasTexture(mapC, true),
    alphaMap: finalizeCanvasTexture(alpC, false),
  };
}

/**
 * Damp Japanese garden stone (niwa-ishi) texture with velvety olive-emerald
 * Kyoto moss (koke) blotches across the upper surface.
 */
function createMossyBoulderTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const rng = createRng(9347);

  // Wet charcoal-granite base
  ctx.fillStyle = '#474c4c';
  ctx.fillRect(0, 0, S, S);

  // Granite mineral speckle & darker damp crevices
  for (let i = 0; i < 650; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const rad = 2 + rng() * 14;
    const v = Math.floor(42 + rng() * 56);
    ctx.fillStyle = `rgba(${v}, ${v + 3}, ${v + 2}, ${(0.12 + rng() * 0.25).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rad, rad * (0.6 + rng() * 0.6), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Velvety Kyoto moss patches concentrated thickly across the upper half of UV
  const mossPalette = [
    'rgba(44, 84, 30, 0.72)',
    'rgba(58, 104, 38, 0.66)',
    'rgba(34, 68, 24, 0.76)',
    'rgba(78, 118, 44, 0.54)',
  ];
  for (let m = 0; m < 160; m++) {
    const x = rng() * S;
    const y = rng() * S * 0.58;
    const rad = 8 + rng() * 24;
    ctx.fillStyle = mossPalette[Math.floor(rng() * mossPalette.length)];
    ctx.beginPath();
    ctx.ellipse(x, y, rad, rad * 0.72, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle damp rain-darkening band near stone base
  const grad = ctx.createLinearGradient(0, S * 0.65, 0, S);
  grad.addColorStop(0, 'rgba(14, 18, 16, 0)');
  grad.addColorStop(1, 'rgba(14, 18, 16, 0.52)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, S * 0.65, S, S * 0.35);

  return finalizeCanvasTexture(c, true, true);
}

// =============================================================================
// ORGANIC GEOMETRY HELPERS (Tapering Sinuous Tubes, Arched Ferns, Sculpted Rocks)
// =============================================================================

/**
 * Build an organically tapering curved tube along any 3D CatmullRomCurve3.
 * Uses exact Frenet ring indices so horizontal and drooping branches taper cleanly!
 */
function buildTaperedCurveGeo(
  curve,
  tubularSegs,
  rStart,
  rEnd,
  radialSegs = 6,
  rootFlare = false
) {
  const geo = new THREE.TubeGeometry(curve, tubularSegs, 1.0, radialSegs, false);
  const pos = geo.attributes.position;
  const vertsPerRing = radialSegs + 1;
  const center = new THREE.Vector3();

  for (let ring = 0; ring <= tubularSegs; ring++) {
    const u = ring / tubularSegs;
    curve.getPointAt(u, center);
    let r = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(u, 0.85));
    if (rootFlare && u < 0.22) {
      const f = 1.0 - u / 0.22;
      r *= 1.0 + f * f * 0.42;
    }
    const baseIdx = ring * vertsPerRing;
    for (let j = 0; j < vertsPerRing; j++) {
      const idx = baseIdx + j;
      pos.setXYZ(
        idx,
        center.x + (pos.getX(idx) - center.x) * r,
        center.y + (pos.getY(idx) - center.y) * r,
        center.z + (pos.getZ(idx) - center.z) * r
      );
    }
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a curved, gently arching fern frond plane (origin at stem base).
 */
function createArchedFernGeo(width = 0.32, length = 0.58) {
  const geo = new THREE.PlaneGeometry(width, length, 1, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + length * 0.5; // shift so base is at y = 0
    const t = THREE.MathUtils.clamp(y / length, 0, 1);
    // Arch upward then droop gracefully outward along +Z
    const archedY = Math.sin(t * Math.PI * 0.68) * length * 0.72;
    const archedZ = Math.pow(t, 1.15) * length * 0.85;
    pos.setXYZ(i, x, archedY, archedZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a straight cylindrical timber strut connecting point A to point B.
 */
function createPoleMesh(pA, pB, rBottom, rTop, material, castShadow = true) {
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const len = dir.length();
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBottom, len, 7),
    material
  );
  mesh.position.copy(pA).add(pB).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build an authentic black palm-fiber rope binding ring (shuro-nawa) at a timber joint.
 */
function createRopeLashing(center, radius, material) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.014, 5, 10), material);
  m.position.copy(center);
  m.rotation.x = Math.PI * 0.5;
  return m;
}

// =============================================================================
// TREE-SUPPORT CRUTCHES (SHICHU / HOOZUE)
// =============================================================================

/**
 * Build a classic 3-legged Japanese tripod tree-support crutch (mitsumata-shichu /
 * yatsugake) propping a young street tree or garden maple, complete with triangular
 * horizontal braces, protective cedar-bark trunk wrap, and black shuro-nawa twine!
 */
function buildTripodShichu(trunkAnchor, groundY, radius, materials, yawOffset = 0) {
  const g = new THREE.Group();
  const claspH = trunkAnchor.y;
  const braceH = groundY + (claspH - groundY) * 0.52;

  // Protective dark-bark/straw cushion collar (sugikawa / komo) clasping trunk
  const wrap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.118, 0.24, 9),
    materials.rope
  );
  wrap.position.set(trunkAnchor.x, claspH, trunkAnchor.z);
  g.add(wrap);

  const bracePts = [];
  for (let i = 0; i < 3; i++) {
    const a = yawOffset + (i / 3) * Math.PI * 2;
    const foot = new THREE.Vector3(
      trunkAnchor.x * 0.3 + Math.cos(a) * radius,
      groundY - 0.04,
      trunkAnchor.z * 0.3 + Math.sin(a) * radius
    );
    // Pole leans smoothly past the trunk collar by 0.12m (authentic crossed tips!)
    const collarTarget = new THREE.Vector3(
      trunkAnchor.x + Math.cos(a) * 0.085,
      claspH + 0.04,
      trunkAnchor.z + Math.sin(a) * 0.085
    );
    const poleDir = new THREE.Vector3().subVectors(collarTarget, foot).normalize();
    const topTip = collarTarget.clone().addScaledVector(poleDir, 0.12);

    g.add(createPoleMesh(foot, topTip, 0.036, 0.028, materials.crutchWood, true));

    // Lashing ring where pole meets trunk wrap
    g.add(createRopeLashing(collarTarget, 0.048, materials.rope));

    // Point along leg for triangular mid-brace
    const tMid = (braceH - foot.y) / Math.max(0.1, topTip.y - foot.y);
    bracePts.push(new THREE.Vector3().lerpVectors(foot, topTip, tMid));
  }

  // Horizontal triangular bracing bars connecting all 3 legs
  for (let i = 0; i < 3; i++) {
    const p0 = bracePts[i];
    const p1 = bracePts[(i + 1) % 3];
    const extDir = new THREE.Vector3().subVectors(p1, p0).normalize();
    const a = p0.clone().addScaledVector(extDir, -0.07);
    const b = p1.clone().addScaledVector(extDir, 0.07);
    g.add(createPoleMesh(a, b, 0.022, 0.022, materials.crutchWood, false));
    g.add(createRopeLashing(p0, 0.036, materials.rope));
  }

  return g;
}

/**
 * Build a traditional twin-legged A-frame pine bough crutch (hoozue) planted
 * cleanly beneath a sweeping horizontal Japanese black pine bough!
 */
function buildPineBoughHoozue(boughPoint, boughDir, groundY, materials) {
  const g = new THREE.Group();

  // Horizontal direction perpendicular to the bough so the two crutch legs straddle it
  const side = new THREE.Vector3(-boughDir.z, 0, boughDir.x);
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();

  const legSpread = 0.34;
  const topY = boughPoint.y - 0.03;
  const footA = new THREE.Vector3(
    boughPoint.x + side.x * legSpread,
    groundY - 0.05,
    boughPoint.z + side.z * legSpread
  );
  const footB = new THREE.Vector3(
    boughPoint.x - side.x * legSpread,
    groundY - 0.05,
    boughPoint.z - side.z * legSpread
  );

  // Legs converge into a crossed cradle supporting the bough
  const topA = new THREE.Vector3(
    boughPoint.x - side.x * 0.14,
    topY + 0.16,
    boughPoint.z - side.z * 0.14
  );
  const topB = new THREE.Vector3(
    boughPoint.x + side.x * 0.14,
    topY + 0.16,
    boughPoint.z + side.z * 0.14
  );

  g.add(createPoleMesh(footA, topA, 0.038, 0.030, materials.crutchWood, true));
  g.add(createPoleMesh(footB, topB, 0.038, 0.030, materials.crutchWood, true));

  // Horizontal saddle cross-bar (nuki) immediately beneath the pine bough
  const saddleA = new THREE.Vector3(
    boughPoint.x + side.x * 0.24,
    topY - 0.02,
    boughPoint.z + side.z * 0.24
  );
  const saddleB = new THREE.Vector3(
    boughPoint.x - side.x * 0.24,
    topY - 0.02,
    boughPoint.z - side.z * 0.24
  );
  g.add(createPoleMesh(saddleA, saddleB, 0.028, 0.028, materials.crutchWood, true));

  // Protective bark cushion & black shuro-nawa lashing at the cradle point
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.068, 0.16, 8),
    materials.rope
  );
  pad.position.set(boughPoint.x, boughPoint.y + 0.01, boughPoint.z);
  pad.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(boughDir.x, boughDir.y, boughDir.z).normalize()
  );
  g.add(pad);

  // Lower bracing cross-rung for visual solidity
  const midY = THREE.MathUtils.lerp(groundY, topY, 0.42);
  const rungSpread = legSpread * 0.72;
  const rungA = new THREE.Vector3(
    boughPoint.x + side.x * rungSpread,
    midY,
    boughPoint.z + side.z * rungSpread
  );
  const rungB = new THREE.Vector3(
    boughPoint.x - side.x * rungSpread,
    midY,
    boughPoint.z - side.z * rungSpread
  );
  g.add(createPoleMesh(rungA, rungB, 0.022, 0.022, materials.crutchWood, false));

  return g;
}

// =============================================================================
// SCULPTED JAPANESE TREES (MATSU BLACK PINE, MOMIJI MAPLE, WEEPING SAKURA)
// =============================================================================

function addTreePlanterPit(parent, size, materials) {
  const rimH = 0.16;
  const curb = new THREE.Mesh(
    new THREE.BoxGeometry(size, rimH, size),
    materials.kadanConcrete
  );
  curb.position.y = rimH * 0.5 - 0.02;
  curb.receiveShadow = true;
  parent.add(curb);

  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(size - 0.20, rimH + 0.01, size - 0.20),
    materials.soil
  );
  soil.position.y = rimH * 0.5 - 0.015;
  soil.receiveShadow = true;
  parent.add(soil);
}

/**
 * Cloud-pruned Japanese Black Pine (kuromatsu) with sinuous gnarled trunk,
 * sweeping arched boughs, layered tamamono needle pads, and optional wooden
 * hoozue bough crutch or tripod shichu!
 */
function buildJapaneseBlackPine({
  scale = 1.0,
  leanYaw = 0,
  withHoozue = true,
  withTripod = false,
  withPit = false,
  materials,
  cardGeo,
  rng,
}) {
  const g = new THREE.Group();
  g.rotation.y = leanYaw;

  const baseY = withPit ? 0.14 : 0.0;
  if (withPit) {
    addTreePlanterPit(g, 1.32, materials);
  }

  const trunkH = 3.9 * scale;
  // Classic sinuous S-curve Japanese pine trunk
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, baseY - 0.08, 0),
    new THREE.Vector3(0.26 * scale, baseY + trunkH * 0.28, 0.22 * scale),
    new THREE.Vector3(-0.14 * scale, baseY + trunkH * 0.62, 0.52 * scale),
    new THREE.Vector3(0.18 * scale, baseY + trunkH * 0.88, 0.72 * scale),
    new THREE.Vector3(0.06 * scale, baseY + trunkH, 0.64 * scale),
  ]);

  const trunkMesh = new THREE.Mesh(
    buildTaperedCurveGeo(trunkCurve, 10, 0.155 * scale, 0.042 * scale, 6, true),
    materials.bark
  );
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  g.add(trunkMesh);

  // 4 sweeping asymmetric horizontal-arched pine boughs
  const boughSpecs = [
    { t: 0.44, ang: 0.12, reach: 2.05, lift: 0.18, droop: -0.14, propTarget: true },
    { t: 0.62, ang: 2.25, reach: 1.55, lift: 0.34, droop: 0.08, propTarget: false },
    { t: 0.76, ang: -1.65, reach: 1.48, lift: 0.42, droop: 0.12, propTarget: false },
    { t: 0.88, ang: 0.85, reach: 1.25, lift: 0.48, droop: 0.15, propTarget: false },
  ];

  for (const spec of boughSpecs) {
    const attach = trunkCurve.getPointAt(spec.t);
    const a = spec.ang + (rng() - 0.5) * 0.24;
    const reach = spec.reach * scale;
    const dx = Math.sin(a) * reach;
    const dz = Math.cos(a) * reach;

    const p1 = new THREE.Vector3(
      attach.x + dx * 0.36,
      attach.y + spec.droop * scale,
      attach.z + dz * 0.36
    );
    const p2 = new THREE.Vector3(
      attach.x + dx * 0.72,
      attach.y + spec.lift * 0.52 * scale,
      attach.z + dz * 0.72
    );
    const tip = new THREE.Vector3(
      attach.x + dx,
      attach.y + spec.lift * scale,
      attach.z + dz
    );

    const bCurve = new THREE.CatmullRomCurve3([attach, p1, p2, tip]);
    const bMesh = new THREE.Mesh(
      buildTaperedCurveGeo(bCurve, 6, 0.062 * scale, 0.015 * scale, 4, false),
      materials.bark
    );
    bMesh.castShadow = true;
    g.add(bMesh);

    // Optional authentic wooden hoozue crutch cradling the lowest sweeping bough!
    if (withHoozue && spec.propTarget) {
      const propPt = bCurve.getPointAt(0.58);
      const propTan = bCurve.getTangentAt(0.58);
      g.add(buildPineBoughHoozue(propPt, propTan, baseY, materials));
    }

    // Sculpted cloud-pruned pine needle pad (wider & flatter than broadleaf canopies)
    const padCenters = [tip, p2];
    for (let k = 0; k < padCenters.length; k++) {
      const center = padCenters[k];
      const count = k === 0 ? 3 : 2;
      for (let c = 0; c < count; c++) {
        const card = new THREE.Mesh(cardGeo, materials.pineLeaf);
        const w = (1.28 + rng() * 0.38) * scale;
        const h = w * (0.64 + rng() * 0.14);
        card.scale.set(w, h, 1);
        card.position.set(
          center.x + (rng() - 0.5) * 0.72 * scale,
          center.y + 0.12 * scale + (rng() - 0.35) * 0.32 * scale,
          center.z + (rng() - 0.5) * 0.72 * scale
        );
        // Gently pitched cloud pad planes so foliage reads full from street eye-level
        card.rotation.set(
          (rng() - 0.5) * 0.65,
          (c / count) * Math.PI + rng() * 0.7,
          (rng() - 0.5) * 0.35
        );
        g.add(card);
      }
    }
  }

  // Crown pine cloud cap
  const crown = trunkCurve.getPointAt(0.98);
  for (let c = 0; c < 5; c++) {
    const card = new THREE.Mesh(cardGeo, materials.pineLeaf);
    const w = (1.30 + rng() * 0.42) * scale;
    card.scale.set(w, w * 0.68, 1);
    card.position.set(
      crown.x + (rng() - 0.5) * 0.85 * scale,
      crown.y + (rng() - 0.2) * 0.45 * scale,
      crown.z + (rng() - 0.5) * 0.85 * scale
    );
    card.rotation.set((rng() - 0.5) * 0.65, (c / 5) * Math.PI + rng() * 0.5, (rng() - 0.5) * 0.35);
    g.add(card);
  }

  if (withTripod) {
    const claspPt = trunkCurve.getPointAt(0.42);
    g.add(buildTripodShichu(claspPt, baseY, 0.50 * scale, materials, rng() * Math.PI));
  }

  return g;
}

/**
 * Sculpted Japanese Maple (momiji) with slender curving dual-leader trunk,
 * airy tiered palmate leaf sprays (jade interior + subtle crimson/burgundy tips),
 * and optional wooden tripod shichu support!
 */
function buildJapaneseMaple({
  scale = 1.0,
  leanYaw = 0,
  withTripod = false,
  withPit = false,
  materials,
  cardGeo,
  rng,
}) {
  const g = new THREE.Group();
  g.rotation.y = leanYaw;

  const baseY = withPit ? 0.14 : 0.0;
  if (withPit) {
    addTreePlanterPit(g, 1.24, materials);
  }

  const trunkH = 3.55 * scale;
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, baseY - 0.08, 0),
    new THREE.Vector3(-0.14 * scale, baseY + trunkH * 0.32, 0.16 * scale),
    new THREE.Vector3(0.18 * scale, baseY + trunkH * 0.68, 0.38 * scale),
    new THREE.Vector3(0.04 * scale, baseY + trunkH, 0.52 * scale),
  ]);

  const trunkMesh = new THREE.Mesh(
    buildTaperedCurveGeo(trunkCurve, 9, 0.115 * scale, 0.030 * scale, 6, true),
    materials.bark
  );
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  g.add(trunkMesh);

  // 4 delicate graceful arching maple boughs forming horizontal tiers
  for (let b = 0; b < 4; b++) {
    const tAttach = 0.50 + b * 0.13;
    const attach = trunkCurve.getPointAt(Math.min(0.95, tAttach));
    const ang = (b / 4) * Math.PI * 2 + 0.45 + (rng() - 0.5) * 0.45;
    const reach = (1.28 + rng() * 0.40) * scale;
    const lift = (0.58 + rng() * 0.35) * scale;

    const mid = new THREE.Vector3(
      attach.x + Math.cos(ang) * reach * 0.52,
      attach.y + lift * 0.68,
      attach.z + Math.sin(ang) * reach * 0.52
    );
    const tip = new THREE.Vector3(
      attach.x + Math.cos(ang) * reach,
      attach.y + lift * 0.90,
      attach.z + Math.sin(ang) * reach
    );

    const bCurve = new THREE.CatmullRomCurve3([attach, mid, tip]);
    const bMesh = new THREE.Mesh(
      buildTaperedCurveGeo(bCurve, 5, 0.042 * scale, 0.012 * scale, 4, false),
      materials.bark
    );
    bMesh.castShadow = true;
    g.add(bMesh);

    for (let c = 0; c < 3; c++) {
      const card = new THREE.Mesh(cardGeo, materials.momijiLeaf);
      const s = (1.26 + rng() * 0.38) * scale;
      card.scale.set(s, s * 0.88, 1);
      const anchor = c < 2 ? tip : mid;
      card.position.set(
        anchor.x + (rng() - 0.5) * 0.72 * scale,
        anchor.y + (rng() - 0.30) * 0.46 * scale,
        anchor.z + (rng() - 0.5) * 0.72 * scale
      );
      card.rotation.set(
        (rng() - 0.5) * 0.75,
        (c / 3) * Math.PI + rng() * 0.6,
        (rng() - 0.5) * 0.45
      );
      g.add(card);
    }
  }

  // Airy crimson-tipped upper crown
  const topPt = trunkCurve.getPointAt(0.98);
  for (let c = 0; c < 4; c++) {
    const card = new THREE.Mesh(cardGeo, materials.momijiLeaf);
    const s = (1.22 + rng() * 0.38) * scale;
    card.scale.set(s, s * 0.90, 1);
    card.position.set(
      topPt.x + (rng() - 0.5) * 0.95 * scale,
      topPt.y + (rng() - 0.25) * 0.58 * scale,
      topPt.z + (rng() - 0.5) * 0.95 * scale
    );
    card.rotation.set((rng() - 0.5) * 0.7, (c / 5) * Math.PI + rng() * 0.5, (rng() - 0.5) * 0.4);
    g.add(card);
  }

  if (withTripod) {
    const claspPt = trunkCurve.getPointAt(0.45);
    g.add(buildTripodShichu(claspPt, baseY, 0.48 * scale, materials, rng() * Math.PI));
  }

  return g;
}

/**
 * Sculpted Weeping Sakura (shidare-zakura) with leaning sinuous trunk,
 * high umbrella-arched boughs, soft blossom dome, and cascading vertical
 * cherry blossom curtains!
 */
function buildWeepingSakura({
  scale = 1.0,
  leanYaw = 0,
  withTripod = false,
  withPit = false,
  materials,
  cardGeo,
  curtainGeo,
  rng,
}) {
  const g = new THREE.Group();
  g.rotation.y = leanYaw;

  const baseY = withPit ? 0.14 : 0.0;
  if (withPit) {
    addTreePlanterPit(g, 1.28, materials);
  }

  const trunkH = 3.85 * scale;
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, baseY - 0.08, 0),
    new THREE.Vector3(0.12 * scale, baseY + trunkH * 0.34, 0.30 * scale),
    new THREE.Vector3(-0.08 * scale, baseY + trunkH * 0.70, 0.74 * scale),
    new THREE.Vector3(0.05 * scale, baseY + trunkH, 1.05 * scale),
  ]);

  const trunkMesh = new THREE.Mesh(
    buildTaperedCurveGeo(trunkCurve, 9, 0.145 * scale, 0.038 * scale, 6, true),
    materials.bark
  );
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  g.add(trunkMesh);

  // 4 umbrella-arched boughs curving UP then gently DOWN at tips
  const boughCount = 4;
  for (let b = 0; b < boughCount; b++) {
    const tAttach = 0.68 + (b / (boughCount - 1)) * 0.28;
    const attach = trunkCurve.getPointAt(Math.min(0.97, tAttach));
    const ang = (b / boughCount) * Math.PI * 2 + (rng() - 0.5) * 0.32;
    const reach = (1.60 + rng() * 0.45) * scale;
    const apexLift = (0.72 + rng() * 0.30) * scale;

    const apex = new THREE.Vector3(
      attach.x + Math.cos(ang) * reach * 0.55,
      attach.y + apexLift,
      attach.z + Math.sin(ang) * reach * 0.55
    );
    const tip = new THREE.Vector3(
      attach.x + Math.cos(ang) * reach,
      attach.y + apexLift * 0.38,
      attach.z + Math.sin(ang) * reach
    );

    const bCurve = new THREE.CatmullRomCurve3([attach, apex, tip]);
    const bMesh = new THREE.Mesh(
      buildTaperedCurveGeo(bCurve, 6, 0.048 * scale, 0.012 * scale, 4, false),
      materials.bark
    );
    bMesh.castShadow = true;
    g.add(bMesh);

    // Upper blossom dome card at apex
    const domeCard = new THREE.Mesh(cardGeo, materials.sakuraCrown);
    const ds = (1.48 + rng() * 0.35) * scale;
    domeCard.scale.set(ds, ds * 0.86, 1);
    domeCard.position.set(apex.x, apex.y + 0.16 * scale, apex.z);
    domeCard.rotation.set((rng() - 0.5) * 0.55, rng() * Math.PI * 2, (rng() - 0.5) * 0.35);
    g.add(domeCard);

    // 3 cascading weeping blossom curtain veils hanging from tip & outer arc
    const curtainAnchors = [tip, tip, bCurve.getPointAt(0.70)];
    for (let k = 0; k < curtainAnchors.length; k++) {
      const anchorPt = curtainAnchors[k];
      const curtainW = (1.18 + rng() * 0.34) * scale;
      const curtainH = (1.72 + rng() * 0.48) * scale;
      const veil = new THREE.Mesh(curtainGeo, materials.weepingSakura);
      veil.scale.set(curtainW, curtainH, 1);
      veil.position.set(
        anchorPt.x + (rng() - 0.5) * 0.20 * scale,
        anchorPt.y - curtainH * 0.44,
        anchorPt.z + (rng() - 0.5) * 0.20 * scale
      );
      veil.rotation.set(
        (rng() - 0.5) * 0.14,
        ang + (k * Math.PI) / 3 + (rng() - 0.5) * 0.30,
        (rng() - 0.5) * 0.12
      );
      g.add(veil);
    }
  }

  // Crown canopy dome
  const crown = trunkCurve.getPointAt(0.98);
  for (let c = 0; c < 4; c++) {
    const card = new THREE.Mesh(cardGeo, materials.sakuraCrown);
    const s = (1.45 + rng() * 0.35) * scale;
    card.scale.set(s, s * 0.86, 1);
    card.position.set(
      crown.x + (rng() - 0.5) * 0.90 * scale,
      crown.y + 0.35 * scale + (rng() - 0.3) * 0.45 * scale,
      crown.z + (rng() - 0.5) * 0.90 * scale
    );
    card.rotation.set((rng() - 0.5) * 0.6, (c / 4) * Math.PI + rng() * 0.4, (rng() - 0.5) * 0.3);
    g.add(card);
  }

  if (withTripod) {
    const claspPt = trunkCurve.getPointAt(0.42);
    g.add(buildTripodShichu(claspPt, baseY, 0.50 * scale, materials, rng() * Math.PI));
  }

  return g;
}

// =============================================================================
// MOSSY GARDEN BOULDERS (NIWA-ISHI), AZALEAS (TSUTSUJI) & ROADSIDE FERNS
// =============================================================================

/**
 * Build a grounded, organically faceted Japanese garden boulder (niwa-ishi)
 * with subtle Kyoto moss patches and flattened base so it sits firmly in earth.
 */
function buildMossyBoulder(rx, ry, rz, materials, rng) {
  const geo = new THREE.IcosahedronGeometry(1.0, 1);
  const pos = geo.attributes.position;
  const seedA = rng() * 10;
  const seedB = rng() * 10;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const n1 = Math.sin(x * 2.9 + seedA) * Math.cos(z * 2.7 + seedB) * 0.16;
    const n2 = Math.sin((x + y) * 4.3 + seedB) * 0.08;
    const f = 1.0 + n1 + n2;
    x *= rx * f;
    y *= ry * f;
    z *= rz * f;
    // Gently flatten underside so boulder embeds solidly into ground
    if (y < -ry * 0.25) {
      y = -ry * 0.25 + (y + ry * 0.25) * 0.25;
    }
    pos.setXYZ(i, x, y + ry * 0.30, z);
  }
  geo.computeVertexNormals();

  const boulder = new THREE.Mesh(geo, materials.mossyStone);
  boulder.castShadow = true;
  boulder.receiveShadow = true;
  return boulder;
}

/**
 * Build a rosette of arching Japanese roadside fern fronds (shida).
 */
function buildFernRosette(scale, materials, fernGeo, rng) {
  const g = new THREE.Group();
  const fronds = 4;
  for (let i = 0; i < fronds; i++) {
    const f = new THREE.Mesh(fernGeo, materials.fern);
    const s = scale * (0.86 + rng() * 0.34);
    f.scale.set(s, s, s);
    f.rotation.y = (i / fronds) * Math.PI * 2 + (rng() - 0.5) * 0.4;
    f.rotation.x = 0.08 + rng() * 0.20;
    g.add(f);
  }
  return g;
}

/**
 * Build a lush flowering Japanese azalea bush (tsutsuji) — rounded dark foliage
 * core enveloped by fluffy flowering blossom cards.
 */
function buildAzaleaBush(scale, materials, coreGeo, cardGeo, rng) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(coreGeo, materials.azaleaCore);
  core.scale.set(scale * 1.18, scale * 0.72, scale * 1.08);
  core.position.y = scale * 0.26;
  core.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI, (rng() - 0.5) * 0.3);
  core.castShadow = true;
  core.receiveShadow = true;
  g.add(core);

  for (let c = 0; c < 3; c++) {
    const card = new THREE.Mesh(cardGeo, materials.azaleaLeaf);
    const sc = scale * (1.06 + rng() * 0.26);
    card.scale.set(sc, sc * 0.84, 1);
    card.position.set(
      (rng() - 0.5) * scale * 0.36,
      scale * (0.34 + rng() * 0.14),
      (rng() - 0.5) * scale * 0.36
    );
    card.rotation.set(
      (rng() - 0.5) * 0.50,
      (c / 3) * Math.PI + rng() * 0.45,
      (rng() - 0.5) * 0.28
    );
    g.add(card);
  }
  return g;
}

/**
 * Build a traditional Japanese rockery vignette (san-zon-seki mossy boulders
 * nestled inside flowering azalea bushes & damp roadside ferns).
 */
function buildGardenRockery({
  x,
  z,
  y = 0.03,
  boulderCount = 2,
  azaleaCount = 2,
  fernCount = 3,
  spread = 1.25,
  scale = 1.0,
  materials,
  coreGeo,
  cardGeo,
  fernGeo,
  rng,
}) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  // Mossy niwa-ishi boulders (1 dominant guardian stone + reclining companions)
  for (let i = 0; i < boulderCount; i++) {
    const isHero = i === 0;
    const rx = (isHero ? 0.54 : 0.34 + rng() * 0.18) * scale;
    const ry = (isHero ? 0.44 : 0.22 + rng() * 0.14) * scale;
    const rz = (isHero ? 0.46 : 0.30 + rng() * 0.16) * scale;
    const rock = buildMossyBoulder(rx, ry, rz, materials, rng);
    const ang = i * 2.1 + rng() * 0.6;
    const dist = isHero ? 0 : (0.48 + rng() * 0.34) * spread * 0.65;
    rock.position.set(Math.cos(ang) * dist, -0.02, Math.sin(ang) * dist);
    rock.rotation.y = rng() * Math.PI * 2;
    g.add(rock);
  }

  // Flowering azalea bushes hugging the boulders
  for (let i = 0; i < azaleaCount; i++) {
    const a = (i / Math.max(1, azaleaCount)) * Math.PI * 2 + 0.55 + rng() * 0.5;
    const dist = (0.46 + rng() * 0.36) * spread;
    const bush = buildAzaleaBush(
      (0.68 + rng() * 0.36) * scale,
      materials,
      coreGeo,
      cardGeo,
      rng
    );
    bush.position.set(Math.cos(a) * dist, 0, Math.sin(a) * dist);
    g.add(bush);
  }

  // Damp roadside fern rosettes tucking into rock crevices
  for (let i = 0; i < fernCount; i++) {
    const a = (i / Math.max(1, fernCount)) * Math.PI * 2 + rng() * 0.7;
    const dist = (0.36 + rng() * 0.48) * spread;
    const fern = buildFernRosette((0.72 + rng() * 0.38) * scale, materials, fernGeo, rng);
    fern.position.set(Math.cos(a) * dist, 0.01, Math.sin(a) * dist);
    g.add(fern);
  }

  return g;
}

// =============================================================================
// CONCRETE STREET-SIDE FLOWERBED PLANTERS (KADAN) WITH POST-RAIN HYDRANGEAS
// =============================================================================

/**
 * Build an authentic Japanese concrete roadside flowerbed planter (kadan)
 * with recessed damp soil bed, coping lip, lush blue-purple post-rain
 * hydrangeas (ajisai), and spilling roadside fern accents!
 */
function buildConcreteKadanPlanter({
  x,
  z,
  length = 2.2,
  depth = 0.62,
  height = 0.42,
  yaw = 0,
  materials,
  coreGeo,
  cardGeo,
  fernGeo,
  rng,
}) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;

  const wallT = 0.085;
  const baseY = -0.02;
  const wallY = baseY + height * 0.5;

  // 4 concrete curb walls forming a true hollow recessed planter bed
  const frontWall = new THREE.Mesh(
    new THREE.BoxGeometry(length, height, wallT),
    materials.kadanConcrete
  );
  frontWall.position.set(0, wallY, depth * 0.5 - wallT * 0.5);
  frontWall.castShadow = true;
  frontWall.receiveShadow = true;
  g.add(frontWall);

  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(length, height, wallT),
    materials.kadanConcrete
  );
  backWall.position.set(0, wallY, -depth * 0.5 + wallT * 0.5);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  g.add(backWall);

  const innerD = Math.max(0.1, depth - wallT * 2);
  for (const side of [-1, 1]) {
    const endWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallT, height, innerD),
      materials.kadanConcrete
    );
    endWall.position.set(side * (length * 0.5 - wallT * 0.5), wallY, 0);
    endWall.castShadow = true;
    endWall.receiveShadow = true;
    g.add(endWall);
  }

  // Slight chamfered top stone coping rim lip around the concrete curb
  const lipH = 0.045;
  const lipY = baseY + height + lipH * 0.4;
  for (const sgn of [-1, 1]) {
    const lipLong = new THREE.Mesh(
      new THREE.BoxGeometry(length + 0.05, lipH, wallT + 0.03),
      materials.kadanConcrete
    );
    lipLong.position.set(0, lipY, sgn * (depth * 0.5 - wallT * 0.5));
    lipLong.receiveShadow = true;
    g.add(lipLong);

    const lipShort = new THREE.Mesh(
      new THREE.BoxGeometry(wallT + 0.03, lipH, depth + 0.04),
      materials.kadanConcrete
    );
    lipShort.position.set(sgn * (length * 0.5 - wallT * 0.5), lipY, 0);
    lipShort.receiveShadow = true;
    g.add(lipShort);
  }

  // Dark damp recessed garden soil inside the concrete planter
  const soilH = height - 0.06;
  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(length - wallT * 1.9, soilH, innerD + 0.01),
    materials.soil
  );
  soil.position.set(0, baseY + soilH * 0.5, 0);
  soil.receiveShadow = true;
  g.add(soil);

  const soilTopY = baseY + soilH;

  // Lush post-rain Hydrangea (ajisai) blooms packed cleanly along the planter length
  const clumps = Math.max(2, Math.round(length / 0.78));
  for (let i = 0; i < clumps; i++) {
    const t = clumps === 1 ? 0 : i / (clumps - 1) - 0.5;
    const cx = t * (length - 0.68) + (rng() - 0.5) * 0.08;
    const cz = (rng() - 0.5) * (innerD * 0.35);

    // Leafy hydrangea mound core
    const mound = new THREE.Mesh(coreGeo, materials.azaleaCore);
    const ms = 0.52 + rng() * 0.18;
    mound.scale.set(ms * 1.15, ms * 0.75, ms * 0.92);
    mound.position.set(cx, soilTopY + ms * 0.22, cz);
    mound.rotation.y = rng() * Math.PI;
    mound.castShadow = true;
    g.add(mound);

    // Crossed blue-purple ajisai flower cards bursting above the foliage
    const useBlue = (i + Math.floor(rng() * 2)) % 2 === 0;
    const bloomMat = useBlue ? materials.hydrangeaBlue : materials.hydrangeaPurple;
    for (let c = 0; c < 2; c++) {
      const card = new THREE.Mesh(cardGeo, bloomMat);
      const sc = 0.74 + rng() * 0.22;
      card.scale.set(sc, sc * 0.92, 1);
      card.position.set(
        cx + (rng() - 0.5) * 0.14,
        soilTopY + 0.32 + rng() * 0.12,
        cz + (rng() - 0.5) * 0.12
      );
      card.rotation.set(
        (rng() - 0.5) * 0.38,
        (c / 2) * Math.PI + rng() * 0.45,
        (rng() - 0.5) * 0.22
      );
      g.add(card);
    }
  }

  // Delicate fern accent spilling gently from one end of the planter
  const fernSide = rng() < 0.5 ? -1 : 1;
  const fern = buildFernRosette(0.56 + rng() * 0.14, materials, fernGeo, rng);
  fern.position.set(fernSide * (length * 0.38), soilTopY + 0.02, (rng() - 0.5) * 0.08);
  g.add(fern);

  return g;
}

// =============================================================================
// MAIN EXPORT: createTownFloraDetails(textures, rng)
// =============================================================================

export function createTownFloraDetails(textures = {}, rng = null) {
  const rand = typeof rng === 'function' ? rng : createRng(4821);
  const group = new THREE.Group();
  group.name = 'townFloraDetails';

  // Synthesize bespoke botanical & stone textures once and share materials so
  // batchStaticGroup collapses the entire flora layer into minimal draw calls!
  const momijiTex = createMomijiFoliageTextures();
  const weepingTex = createWeepingSakuraCurtainTextures();
  const sakuraCrownTex = createSakuraCrownTextures();
  const azaleaTex = createAzaleaTextures();
  const fernTex = createFernFrondTextures();
  const hydrangeaBlueTex = createHydrangeaTextures('blue');
  const hydrangeaPurpleTex = createHydrangeaTextures('purple');
  const mossyBoulderMap = createMossyBoulderTexture();

  const materials = {
    bark: new THREE.MeshStandardMaterial({
      name: 'floraBark',
      color: 0x332720,
      map: textures.woodPlankDark?.map || null,
      roughness: 0.90,
      metalness: 0.02,
    }),
    crutchWood: new THREE.MeshStandardMaterial({
      name: 'floraCrutchCedar',
      color: 0x8d6e4c,
      map: textures.woodPlankAged?.map || null,
      roughness: 0.86,
      metalness: 0.02,
    }),
    rope: new THREE.MeshStandardMaterial({
      name: 'floraShuroNawa',
      color: 0x1c1713,
      roughness: 0.96,
      metalness: 0.0,
    }),
    pineLeaf: new THREE.MeshStandardMaterial({
      name: 'floraMatsuPine',
      color: 0x203b22,
      map: textures.foliagePine?.map || null,
      alphaMap: textures.foliagePine?.alphaMap || null,
      alphaTest: 0.44,
      side: THREE.DoubleSide,
      roughness: 0.90,
      metalness: 0.0,
    }),
    momijiLeaf: new THREE.MeshStandardMaterial({
      name: 'floraMomijiMaple',
      color: 0xe6ddd6,
      map: momijiTex.map,
      alphaMap: momijiTex.alphaMap,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0,
    }),
    weepingSakura: new THREE.MeshStandardMaterial({
      name: 'floraWeepingSakura',
      color: 0xffe8f0,
      map: weepingTex.map,
      alphaMap: weepingTex.alphaMap,
      alphaTest: 0.40,
      side: THREE.DoubleSide,
      roughness: 0.80,
      metalness: 0.0,
    }),
    sakuraCrown: new THREE.MeshStandardMaterial({
      name: 'floraSakuraCrown',
      color: 0xffe6ef,
      map: sakuraCrownTex.map,
      alphaMap: sakuraCrownTex.alphaMap,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.0,
    }),
    azaleaCore: new THREE.MeshStandardMaterial({
      name: 'floraAzaleaCore',
      color: 0x213b1f,
      map: textures.foliageBroadleaf?.map || null,
      roughness: 0.92,
      metalness: 0.0,
    }),
    azaleaLeaf: new THREE.MeshStandardMaterial({
      name: 'floraAzaleaBloom',
      color: 0xeae4e6,
      map: azaleaTex.map,
      alphaMap: azaleaTex.alphaMap,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0,
    }),
    fern: new THREE.MeshStandardMaterial({
      name: 'floraRoadsideFern',
      color: 0xcfe0c4,
      map: fernTex.map,
      alphaMap: fernTex.alphaMap,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.0,
    }),
    hydrangeaBlue: new THREE.MeshStandardMaterial({
      name: 'floraAjisaiBlue',
      color: 0xebf0ff,
      map: hydrangeaBlueTex.map,
      alphaMap: hydrangeaBlueTex.alphaMap,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.0,
    }),
    hydrangeaPurple: new THREE.MeshStandardMaterial({
      name: 'floraAjisaiPurple',
      color: 0xf4ebff,
      map: hydrangeaPurpleTex.map,
      alphaMap: hydrangeaPurpleTex.alphaMap,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.0,
    }),
    mossyStone: new THREE.MeshStandardMaterial({
      name: 'floraNiwaIshi',
      color: 0xb0b8b0,
      map: mossyBoulderMap,
      roughnessMap: textures.concreteGutter?.roughnessMap || null,
      normalMap: textures.concreteGutter?.normalMap || null,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.82,
      metalness: 0.04,
    }),
    kadanConcrete: new THREE.MeshStandardMaterial({
      name: 'floraKadanConcrete',
      color: 0x7e8386,
      map: textures.concreteBlock?.map || textures.concreteGutter?.map || null,
      roughnessMap: textures.concreteBlock?.roughnessMap || null,
      normalMap: textures.concreteBlock?.normalMap || null,
      roughness: 0.90,
      metalness: 0.02,
    }),
    soil: new THREE.MeshStandardMaterial({
      name: 'floraDampSoil',
      color: 0x1c1510,
      roughness: 0.96,
      metalness: 0.0,
    }),
  };

  // Shared primitive geometries for foliage cards, shrub cores, and fern fronds
  const cardGeo = new THREE.PlaneGeometry(1.0, 1.0);
  const curtainGeo = new THREE.PlaneGeometry(1.0, 1.0);
  const coreGeo = new THREE.DodecahedronGeometry(0.42, 0);
  const fernGeo = createArchedFernGeo(0.32, 0.58);

  // =========================================================================
  // 1. SCULPTED TREES (MATSU BLACK PINE, MOMIJI MAPLE, WEEPING SAKURA)
  //    + WOODEN TRIPOD CRUTCHES (SHICHU) & PINE BOUGH PROPS (HOOZUE)
  // =========================================================================
  const treePlacements = [
    // --- Sakura Pocket Park (East Avenue, perimeter nooks clear of walkways & benches) ---
    { kind: 'matsu', x: 45.4, z: -28.0, scale: 1.06, yaw: 2.35, withHoozue: true, withPit: false },
    { kind: 'weeping', x: 55.2, z: -31.8, scale: 1.08, yaw: -1.55, withPit: false },
    { kind: 'momiji', x: 55.2, z: -36.4, scale: 1.02, yaw: -1.65, withTripod: true, withPit: false },
    { kind: 'momiji', x: 49.5, z: -40.5, scale: 0.92, yaw: 0.15, withTripod: true, withPit: false },

    // --- Inari Shrine Approaches & Sanctuary Flanks (keeping center path x in [-17.5, -10.5] clear) ---
    { kind: 'matsu', x: -4.2, z: -72.2, scale: 1.12, yaw: -1.95, withHoozue: true, withPit: false },
    { kind: 'momiji', x: -23.8, z: -72.2, scale: 1.08, yaw: 1.45, withTripod: false, withPit: false },
    { kind: 'weeping', x: -23.5, z: -83.0, scale: 1.15, yaw: 1.10, withPit: false },
    { kind: 'momiji', x: -4.6, z: -82.8, scale: 1.06, yaw: -1.20, withTripod: true, withPit: false },
    { kind: 'matsu', x: -20.2, z: -69.4, scale: 1.05, yaw: -1.75, withHoozue: true, withPit: false },

    // --- Hori Canal Embankments (north bank leaning poetically over the rainwater reflections) ---
    { kind: 'weeping', x: -8.2, z: -68.9, scale: 1.14, yaw: -0.15, withPit: false },
    { kind: 'weeping', x: 10.5, z: -69.1, scale: 1.18, yaw: 0.08, withPit: false },
    { kind: 'matsu', x: 21.8, z: -69.3, scale: 1.10, yaw: 1.48, withHoozue: true, withPit: false },
    { kind: 'momiji', x: -28.6, z: -69.1, scale: 1.12, yaw: 0.20, withPit: false },
    { kind: 'weeping', x: 32.8, z: -69.1, scale: 1.12, yaw: -0.05, withPit: false },

    // --- Open Town Corners (young street trees with authentic shichu tripod crutches & stone pits!) ---
    { kind: 'momiji', x: -34.6, z: CROSS_SOUTH_Z - 4.4, scale: 0.88, yaw: 0.75, withTripod: true, withPit: true },
    { kind: 'matsu', x: -34.7, z: CROSS_SOUTH_Z + 5.2, scale: 0.86, yaw: -0.65, withHoozue: false, withTripod: true, withPit: true },
    { kind: 'momiji', x: 34.4, z: CROSS_SOUTH_Z - 5.2, scale: 0.90, yaw: -0.75, withTripod: true, withPit: true },
    { kind: 'matsu', x: 47.8, z: CROSS_NORTH_Z, scale: 1.04, yaw: -2.20, withHoozue: true, withPit: true },
    { kind: 'momiji', x: -44.2, z: CROSS_NORTH_Z, scale: 0.96, yaw: 1.50, withTripod: true, withPit: true },
    { kind: 'weeping', x: 35.2, z: 6.6, scale: 0.94, yaw: 1.15, withTripod: true, withPit: true },
  ];

  for (const tp of treePlacements) {
    let tree;
    if (tp.kind === 'matsu') {
      tree = buildJapaneseBlackPine({
        scale: tp.scale,
        leanYaw: tp.yaw,
        withHoozue: Boolean(tp.withHoozue),
        withTripod: Boolean(tp.withTripod),
        withPit: Boolean(tp.withPit),
        materials,
        cardGeo,
        rng: rand,
      });
    } else if (tp.kind === 'weeping') {
      tree = buildWeepingSakura({
        scale: tp.scale,
        leanYaw: tp.yaw,
        withTripod: Boolean(tp.withTripod),
        withPit: Boolean(tp.withPit),
        materials,
        cardGeo,
        curtainGeo,
        rng: rand,
      });
    } else {
      tree = buildJapaneseMaple({
        scale: tp.scale,
        leanYaw: tp.yaw,
        withTripod: Boolean(tp.withTripod),
        withPit: Boolean(tp.withPit),
        materials,
        cardGeo,
        rng: rand,
      });
    }
    const groundY = tp.z < -69.5 ? 0.05 : Math.max(0.02, getTownGroundHeight(tp.x, tp.z));
    tree.position.set(tp.x, groundY, tp.z);
    group.add(tree);
  }

  // =========================================================================
  // 2. MOSSY GARDEN BOULDERS (NIWA-ISHI), AZALEAS (TSUTSUJI) & ROADSIDE FERNS
  //    (Inari Shrine Sanctuary, Bridge Approaches, Pocket Park & Canal Bank)
  // =========================================================================
  const rockeries = [
    // Inari Shrine Plaza perimeter vignettes (clear of Ema rack, Chozuya & center walkway!)
    { x: -24.2, z: -72.0, y: 0.05, boulderCount: 3, azaleaCount: 3, fernCount: 4, spread: 1.35, scale: 1.05 },
    { x: -3.8, z: -72.0, y: 0.05, boulderCount: 3, azaleaCount: 3, fernCount: 4, spread: 1.35, scale: 1.05 },
    { x: -24.8, z: -78.6, y: 0.05, boulderCount: 2, azaleaCount: 2, fernCount: 3, spread: 1.10, scale: 0.95 },
    { x: -3.2, z: -78.6, y: 0.05, boulderCount: 2, azaleaCount: 2, fernCount: 3, spread: 1.10, scale: 0.95 },
    { x: -23.2, z: -83.4, y: 0.05, boulderCount: 3, azaleaCount: 3, fernCount: 4, spread: 1.30, scale: 1.02 },
    { x: -4.8, z: -83.4, y: 0.05, boulderCount: 3, azaleaCount: 3, fernCount: 4, spread: 1.30, scale: 1.02 },

    // North canal bridge landing rockeries flanking the Torii approach
    { x: BRIDGE_X - 5.5, z: -69.2, y: 0.04, boulderCount: 2, azaleaCount: 2, fernCount: 4, spread: 1.15, scale: 0.92 },
    { x: BRIDGE_X + 5.5, z: -69.2, y: 0.04, boulderCount: 2, azaleaCount: 2, fernCount: 4, spread: 1.15, scale: 0.92 },

    // Sakura Pocket Park mossy garden boulder beds & flowering azaleas
    { x: 45.4, z: -28.0, y: 0.04, boulderCount: 3, azaleaCount: 3, fernCount: 4, spread: 1.30, scale: 1.00 },
    { x: 50.2, z: -27.4, y: 0.04, boulderCount: 2, azaleaCount: 2, fernCount: 3, spread: 1.05, scale: 0.88 },
    { x: 45.6, z: -40.5, y: 0.04, boulderCount: 2, azaleaCount: 2, fernCount: 3, spread: 1.15, scale: 0.92 },
    { x: 51.2, z: -40.6, y: 0.04, boulderCount: 2, azaleaCount: 2, fernCount: 3, spread: 1.05, scale: 0.88 },
    { x: 55.4, z: -36.4, y: 0.04, boulderCount: 2, azaleaCount: 2, fernCount: 3, spread: 1.00, scale: 0.86 },
    { x: 55.4, z: -31.8, y: 0.04, boulderCount: 2, azaleaCount: 2, fernCount: 3, spread: 1.00, scale: 0.86 },

    // Damp canal-bank mossy boulder & fern accents
    { x: -28.4, z: CANAL_Z - 4.4, y: 0.02, boulderCount: 2, azaleaCount: 1, fernCount: 4, spread: 1.10, scale: 0.85 },
    { x: 10.8, z: CANAL_Z - 4.4, y: 0.02, boulderCount: 2, azaleaCount: 1, fernCount: 4, spread: 1.10, scale: 0.85 },
    { x: 21.8, z: CANAL_Z - 4.4, y: 0.02, boulderCount: 2, azaleaCount: 1, fernCount: 4, spread: 1.10, scale: 0.85 },
  ];

  for (const rk of rockeries) {
    group.add(
      buildGardenRockery({
        ...rk,
        materials,
        coreGeo,
        cardGeo,
        fernGeo,
        rng: rand,
      })
    );
  }

  // =========================================================================
  // 3. CONCRETE STREET-SIDE FLOWERBED PLANTERS (KADAN) WITH POST-RAIN
  //    BLUE-PURPLE HYDRANGEAS (AJISAI) ALONG SHOTENGAI & CANAL BOULEVARD
  // =========================================================================
  const kadanPlacements = [
    // Shotengai Crossroad south sidewalk curb (z = -17.40, strictly outside walkable [-23.9, -18.1])
    { x: -23.0, z: CROSS_SOUTH_Z + 3.60, length: 2.2, depth: 0.62, yaw: 0 },
    { x: -29.8, z: CROSS_SOUTH_Z + 3.60, length: 2.2, depth: 0.62, yaw: 0 },
    { x: 21.8, z: CROSS_SOUTH_Z + 3.60, length: 2.2, depth: 0.62, yaw: 0 },
    { x: 29.2, z: CROSS_SOUTH_Z + 3.60, length: 2.2, depth: 0.62, yaw: 0 },

    // Shotengai Crossroad north sidewalk curb (z = -24.60, strictly outside walkable [-23.9, -18.1])
    { x: -21.2, z: CROSS_SOUTH_Z - 3.60, length: 2.2, depth: 0.62, yaw: Math.PI },
    { x: -12.2, z: CROSS_SOUTH_Z - 3.60, length: 2.2, depth: 0.62, yaw: Math.PI },
    { x: 11.2, z: CROSS_SOUTH_Z - 3.60, length: 2.2, depth: 0.62, yaw: Math.PI },
    { x: 31.6, z: CROSS_SOUTH_Z - 3.60, length: 2.0, depth: 0.62, yaw: Math.PI },

    // Canal Boulevard south sidewalk curb (z = -52.65, strictly outside walkable [-59.7, -53.3])
    { x: -24.8, z: CROSS_NORTH_Z + 3.85, length: 2.4, depth: 0.64, yaw: 0 },
    { x: -14.2, z: CROSS_NORTH_Z + 3.85, length: 2.4, depth: 0.64, yaw: 0 },
    { x: 15.2, z: CROSS_NORTH_Z + 3.85, length: 2.2, depth: 0.64, yaw: 0 },
    { x: 26.8, z: CROSS_NORTH_Z + 3.85, length: 2.4, depth: 0.64, yaw: 0 },

    // Canal Boulevard north railing edge (z = -60.20, tucked neatly against canal guardrail!)
    { x: -34.8, z: CANAL_Z + 4.30, length: 2.2, depth: 0.58, yaw: Math.PI },
    { x: 24.5, z: CANAL_Z + 4.30, length: 2.4, depth: 0.58, yaw: Math.PI },
  ];

  for (const kp of kadanPlacements) {
    group.add(
      buildConcreteKadanPlanter({
        ...kp,
        height: 0.42,
        materials,
        coreGeo,
        cardGeo,
        fernGeo,
        rng: rand,
      })
    );
  }

  return { group };
}
