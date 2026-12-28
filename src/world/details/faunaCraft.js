import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../../roadPath.js';
import {
  CROSS_SOUTH_Z,
  CROSS_NORTH_Z,
  CANAL_Z,
  BRIDGE_X,
  EAST_AVE_X,
} from '../../townMap.js';

// =============================================================================
// GEOMETRY NORMALIZATION & MERGE HELPER (FOR LOW DRAW CALLS)
// =============================================================================

function mergeTransformedGeos(entries) {
  const prepared = [];
  const mat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scl = new THREE.Vector3();

  for (const e of entries) {
    const src = e.geo;
    const g = src.index ? src.toNonIndexed() : src.clone();
    pos.set(e.px || 0, e.py || 0, e.pz || 0);
    euler.set(e.rx || 0, e.ry || 0, e.rz || 0);
    quat.setFromEuler(euler);
    scl.set(e.sx ?? 1, e.sy ?? 1, e.sz ?? 1);
    mat.compose(pos, quat, scl);
    g.applyMatrix4(mat);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    prepared.push(g);
  }
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  return merged;
}

// =============================================================================
// PROCEDURAL CANVAS TEXTURES (KOI PATTERNS, CAT COATS & FELINE EYES)
// =============================================================================

/**
 * Procedural Koi Nishikigoi scale & dorsal pattern texture.
 * Mapped onto LatheGeometry rotated +PI/2 around X:
 * - canvas x = 0.5*W -> u = 0.5 -> dorsal back (+Y, clearly seen from Canal Bridge)
 * - canvas x = 0 / W -> u = 0 / 1 -> belly (-Y)
 * - canvas y = 0 -> v = 1 -> nose (+Z), canvas y = H -> v = 0 -> tail (-Z)
 */
function createKoiPatternTexture(variety, seed) {
  const W = 192;
  const H = 192;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const rng = createRng(seed);

  // Base coat
  if (variety === 'yamabuki') {
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0.0, '#f4d97c');
    grad.addColorStop(0.28, '#f6c844');
    grad.addColorStop(0.5, '#f2b11e');
    grad.addColorStop(0.72, '#f6c844');
    grad.addColorStop(1.0, '#f4d97c');
    ctx.fillStyle = grad;
  } else {
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0.0, '#e8e4dc');
    grad.addColorStop(0.25, '#faf7f1');
    grad.addColorStop(0.5, '#fffdf8');
    grad.addColorStop(0.75, '#faf7f1');
    grad.addColorStop(1.0, '#e8e4dc');
    ctx.fillStyle = grad;
  }
  ctx.fillRect(0, 0, W, H);

  // Subtle overlapping carp scale mesh across dorsal & flanks
  ctx.strokeStyle =
    variety === 'yamabuki' ? 'rgba(182, 114, 14, 0.24)' : 'rgba(175, 165, 152, 0.16)';
  ctx.lineWidth = 1.1;
  const stepY = 12;
  const stepX = 14;
  for (let row = 1; row < H / stepY; row++) {
    const py = row * stepY;
    const xOff = (row % 2) * (stepX * 0.5);
    for (let col = -1; col <= W / stepX + 1; col++) {
      const px = col * stepX + xOff;
      ctx.beginPath();
      ctx.arc(px, py, 7.2, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  const paintBlob = (cx, cy, rx, ry, rot, fillStyle) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Organic secondary lobes so blotches never look like geometric ovals
    for (let k = 0; k < 3; k++) {
      const ox = (rng() - 0.5) * rx * 0.9;
      const oy = (rng() - 0.5) * ry * 0.9;
      ctx.beginPath();
      ctx.ellipse(ox, oy, rx * (0.45 + rng() * 0.35), ry * (0.45 + rng() * 0.35), rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  if (variety === 'kohaku') {
    // Classic Kohaku: vivid vermilion-crimson (hi) dorsal saddles + crown patch
    const redHex = rng() < 0.5 ? '#e32e18' : '#ec3e1c';
    paintBlob(W * 0.5 + (rng() - 0.5) * 10, H * 0.17, 16 + rng() * 8, 18 + rng() * 6, (rng() - 0.5) * 0.4, redHex);
    paintBlob(W * 0.5 + (rng() - 0.5) * 16, H * 0.43, 28 + rng() * 12, 26 + rng() * 10, (rng() - 0.5) * 0.5, redHex);
    paintBlob(W * 0.5 + (rng() - 0.5) * 18, H * 0.72, 22 + rng() * 10, 22 + rng() * 8, (rng() - 0.5) * 0.5, redHex);
  } else if (variety === 'sanke') {
    // Taisho Sanke: porcelain white + vibrant orange-red saddles + crisp ink-black (sumi) spots
    const redHex = '#e63a18';
    paintBlob(W * 0.5 + (rng() - 0.5) * 14, H * 0.24, 24 + rng() * 8, 20 + rng() * 8, (rng() - 0.5) * 0.5, redHex);
    paintBlob(W * 0.5 + (rng() - 0.5) * 16, H * 0.56, 26 + rng() * 10, 24 + rng() * 8, (rng() - 0.5) * 0.5, redHex);
    paintBlob(W * 0.5 + (rng() - 0.5) * 12, H * 0.80, 14 + rng() * 6, 14 + rng() * 5, (rng() - 0.5) * 0.4, redHex);
    for (let s = 0; s < 5; s++) {
      const sx = W * (0.32 + rng() * 0.36);
      const sy = H * (0.28 + rng() * 0.56);
      paintBlob(sx, sy, 8 + rng() * 7, 7 + rng() * 7, rng() * Math.PI, '#161920');
    }
  } else {
    // Yamabuki Ogon: luminous metallic gold dorsal shimmer
    const dorsalGlow = ctx.createLinearGradient(W * 0.28, 0, W * 0.72, 0);
    dorsalGlow.addColorStop(0.0, 'rgba(255, 226, 110, 0.0)');
    dorsalGlow.addColorStop(0.5, 'rgba(255, 242, 165, 0.38)');
    dorsalGlow.addColorStop(1.0, 'rgba(255, 226, 110, 0.0)');
    ctx.fillStyle = dorsalGlow;
    ctx.fillRect(W * 0.28, 0, W * 0.44, H);
  }

  // Glossy dark eyes on upper lateral head (v ≈ 0.875 -> y ≈ 0.125*H, u ≈ 0.35 & 0.65)
  for (const ux of [0.35, 0.65]) {
    ctx.fillStyle = '#d8b468';
    ctx.beginPath();
    ctx.arc(W * ux, H * 0.125, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0d1016';
    ctx.beginPath();
    ctx.arc(W * ux, H * 0.125, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(W * ux - 1.0, H * 0.12, 1.0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Procedural Japanese cat fur CanvasTexture (calico, ginger tabby, or black shrine cat).
 */
function createCatFurTexture(coatType, seed) {
  const S = 192;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const rng = createRng(seed);

  if (coatType === 'calico') {
    ctx.fillStyle = '#f2ece2';
    ctx.fillRect(0, 0, S, S);
    const drawPatch = (x, y, rx, ry, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    };
    for (let i = 0; i < 9; i++) {
      drawPatch(rng() * S, rng() * S, 18 + rng() * 24, 14 + rng() * 20, '#d8762d');
    }
    for (let i = 0; i < 8; i++) {
      drawPatch(rng() * S, rng() * S, 16 + rng() * 22, 13 + rng() * 18, '#23242a');
    }
  } else if (coatType === 'ginger') {
    const grad = ctx.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0.0, '#d87d32');
    grad.addColorStop(0.5, '#e28f42');
    grad.addColorStop(1.0, '#f0d8b6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);

    ctx.strokeStyle = 'rgba(138, 62, 16, 0.56)';
    for (let i = 0; i < 16; i++) {
      const x = (i / 16) * S + (rng() - 0.5) * 6;
      ctx.lineWidth = 4 + rng() * 5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x + (rng() - 0.5) * 18, S * 0.5, x + (rng() - 0.5) * 10, S);
      ctx.stroke();
    }
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0.0, '#1a1c24');
    grad.addColorStop(0.5, '#13151b');
    grad.addColorStop(1.0, '#22242d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);
  }

  for (let i = 0; i < 420; i++) {
    const x = rng() * S;
    const y = rng() * S;
    ctx.fillStyle =
      coatType === 'black'
        ? `rgba(68, 72, 86, ${(0.05 + rng() * 0.08).toFixed(2)})`
        : `rgba(255, 248, 238, ${(0.05 + rng() * 0.09).toFixed(2)})`;
    ctx.fillRect(x, y, 1.5, 4 + rng() * 5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Crisp feline eye CanvasTexture (luminous iris + vertical slit pupil + catchlight).
 */
function createCatEyeTexture(irisHex) {
  const S = 64;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  ctx.fillStyle = irisHex;
  ctx.fillRect(0, 0, S, S);

  const grad = ctx.createRadialGradient(S * 0.5, S * 0.5, 4, S * 0.5, S * 0.5, S * 0.48);
  grad.addColorStop(0.0, '#fff7cc');
  grad.addColorStop(0.55, irisHex);
  grad.addColorStop(1.0, '#1c1812');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  ctx.fillStyle = '#090a0d';
  ctx.beginPath();
  ctx.ellipse(S * 0.5, S * 0.5, 4.5, 19.0, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(S * 0.42, S * 0.36, 3.2, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// =============================================================================
// SHARED SCULPTED GEOMETRY BUILDERS
// =============================================================================

function remapGeoV(geo, vMin, vMax) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const v = uv.getY(i);
    uv.setY(i, vMin + v * (vMax - vMin));
  }
  uv.needsUpdate = true;
  return geo;
}

function buildKoiGeometries() {
  // Smooth fusiform front body (Lathe from mid-seam y=-0.05 to snout y=+0.23, rotated to +Z)
  const headTorsoPts = [
    new THREE.Vector2(0.044, -0.05),
    new THREE.Vector2(0.060, 0.00),
    new THREE.Vector2(0.072, 0.06),
    new THREE.Vector2(0.068, 0.12),
    new THREE.Vector2(0.052, 0.178),
    new THREE.Vector2(0.028, 0.214),
    new THREE.Vector2(0.003, 0.230),
  ];
  const headTorsoGeo = new THREE.LatheGeometry(headTorsoPts, 10);
  headTorsoGeo.rotateX(Math.PI * 0.5);
  headTorsoGeo.scale(0.86, 1.04, 1.0);
  remapGeoV(headTorsoGeo, 0.38, 1.0);

  // Articulated rear body tapering gracefully to caudal peduncle (pivoted at z = -0.04)
  const rearPts = [
    new THREE.Vector2(0.012, -0.19),
    new THREE.Vector2(0.022, -0.14),
    new THREE.Vector2(0.035, -0.085),
    new THREE.Vector2(0.045, -0.03),
    new THREE.Vector2(0.048, 0.01),
  ];
  const rearBodyGeo = new THREE.LatheGeometry(rearPts, 8);
  rearBodyGeo.rotateX(Math.PI * 0.5);
  rearBodyGeo.scale(0.84, 1.02, 1.0);
  remapGeoV(rearBodyGeo, 0.0, 0.42);

  // Forked translucent fan caudal fin (extends along -Z from pivot)
  const caudalShape = new THREE.Shape();
  caudalShape.moveTo(0.0, 0.012);
  caudalShape.quadraticCurveTo(0.065, 0.068, 0.155, 0.082);
  caudalShape.quadraticCurveTo(0.125, 0.026, 0.088, 0.0);
  caudalShape.quadraticCurveTo(0.125, -0.026, 0.155, -0.082);
  caudalShape.quadraticCurveTo(0.065, -0.068, 0.0, -0.012);
  caudalShape.closePath();
  const caudalFinGeo = new THREE.ShapeGeometry(caudalShape, 5);
  caudalFinGeo.rotateY(Math.PI * 0.5);

  // Swept dorsal fin ridge along back
  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(-0.075, 0.0);
  dorsalShape.quadraticCurveTo(-0.02, 0.056, 0.065, 0.052);
  dorsalShape.quadraticCurveTo(0.082, 0.025, 0.058, 0.0);
  dorsalShape.closePath();
  const dorsalFinGeo = new THREE.ShapeGeometry(dorsalShape, 5);
  dorsalFinGeo.rotateY(Math.PI * 0.5);

  // Rounded fan pectoral fin extending outward & sweeping gracefully backward (side = +1 right, -1 left)
  const makePectoralGeo = (side) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.014);
    sh.quadraticCurveTo(side * 0.075, -0.022, side * 0.125, 0.024);
    sh.quadraticCurveTo(side * 0.105, 0.082, side * 0.032, 0.072);
    sh.quadraticCurveTo(side * 0.006, 0.042, 0, 0.016);
    sh.closePath();
    const g = new THREE.ShapeGeometry(sh, 5);
    g.rotateX(-Math.PI * 0.5);
    return g;
  };

  return {
    headTorsoGeo,
    rearBodyGeo,
    caudalFinGeo,
    dorsalFinGeo,
    pectoralFinR: makePectoralGeo(1),
    pectoralFinL: makePectoralGeo(-1),
  };
}

function buildCatGeometries() {
  // Smooth upright seated feline torso (pear-shaped rump -> slim proud chest)
  const torsoPts = [
    new THREE.Vector2(0.003, 0.008),
    new THREE.Vector2(0.072, 0.026),
    new THREE.Vector2(0.092, 0.082),
    new THREE.Vector2(0.084, 0.148),
    new THREE.Vector2(0.069, 0.214),
    new THREE.Vector2(0.044, 0.262),
    new THREE.Vector2(0.006, 0.275),
  ];
  const torsoRaw = new THREE.LatheGeometry(torsoPts, 10);
  torsoRaw.scale(0.92, 1.0, 1.08);

  // Smooth curled haunches (left & right tucked thighs)
  const haunchRaw = new THREE.SphereGeometry(0.068, 10, 8);
  haunchRaw.scale(0.76, 1.02, 1.28);

  // Slender front legs + tucked oval paws
  const frontLegRaw = new THREE.CylinderGeometry(0.023, 0.018, 0.185, 8);
  const pawRaw = new THREE.SphereGeometry(0.023, 8, 6);
  pawRaw.scale(1.0, 0.60, 1.40);

  // Merged rigid lower body (torso + curled haunches + front legs + optional paws) = 1 draw call!
  const bodyCoreParts = [
    { geo: torsoRaw, py: 0, pz: -0.015, rx: 0.18 },
    { geo: haunchRaw, px: -0.062, py: 0.068, pz: -0.052, ry: -0.22 },
    { geo: haunchRaw, px: 0.062, py: 0.068, pz: -0.052, ry: 0.22 },
    { geo: frontLegRaw, px: -0.036, py: 0.105, pz: 0.068, rx: -0.10 },
    { geo: frontLegRaw, px: 0.036, py: 0.105, pz: 0.068, rx: -0.10 },
  ];
  const bodyNoPawsGeo = mergeTransformedGeos(bodyCoreParts);
  const bodyWithPawsGeo = mergeTransformedGeos([
    ...bodyCoreParts,
    { geo: pawRaw, px: -0.036, py: 0.014, pz: 0.090 },
    { geo: pawRaw, px: 0.036, py: 0.014, pz: 0.090 },
  ]);
  const pawsPairGeo = mergeTransformedGeos([
    { geo: pawRaw, px: -0.036, py: 0.014, pz: 0.090 },
    { geo: pawRaw, px: 0.036, py: 0.014, pz: 0.090 },
  ]);

  torsoRaw.dispose();
  haunchRaw.dispose();
  frontLegRaw.dispose();
  pawRaw.dispose();

  // Sculpted feline head, muzzle & nose
  const skullGeo = new THREE.SphereGeometry(0.068, 10, 8);
  skullGeo.scale(1.06, 0.92, 0.96);

  const muzzleGeo = new THREE.SphereGeometry(0.032, 8, 6);
  muzzleGeo.scale(1.24, 0.72, 0.86);

  const skullWithMuzzleGeo = mergeTransformedGeos([
    { geo: skullGeo, py: 0.044 },
    { geo: muzzleGeo, py: 0.022, pz: 0.054 },
  ]);
  const skullOnlyGeo = mergeTransformedGeos([{ geo: skullGeo, py: 0.044 }]);
  const muzzleOnlyGeo = mergeTransformedGeos([{ geo: muzzleGeo, py: 0.022, pz: 0.054 }]);
  skullGeo.dispose();
  muzzleGeo.dispose();

  const noseGeo = new THREE.ConeGeometry(0.010, 0.011, 3);
  noseGeo.rotateX(Math.PI * 0.5);

  // Perched pointed ears (outer + inner pink cavity)
  const earOuterGeo = new THREE.ConeGeometry(0.028, 0.066, 4);
  earOuterGeo.scale(0.88, 1.0, 0.56);
  earOuterGeo.translate(0, 0.030, 0);

  const earInnerGeo = new THREE.ConeGeometry(0.018, 0.046, 3);
  earInnerGeo.scale(0.82, 1.0, 0.35);
  earInnerGeo.translate(0, 0.024, 0.008);

  // Merged pair of almond-shaped feline eyes (UV center u=0.5 faces +Z) = 1 draw call per cat!
  const eyeRaw = new THREE.SphereGeometry(0.0145, 8, 6);
  eyeRaw.rotateY(-Math.PI * 0.5);
  eyeRaw.scale(1.18, 0.86, 0.55);
  const eyePairGeo = mergeTransformedGeos([
    { geo: eyeRaw, px: -0.028, py: 0.052, pz: 0.056, ry: -0.24 },
    { geo: eyeRaw, px: 0.028, py: 0.052, pz: 0.056, ry: 0.24 },
  ]);
  eyeRaw.dispose();

  // 3 articulated tail segments (pivot at base of each segment)
  const tailSeg1Geo = new THREE.CylinderGeometry(0.016, 0.020, 0.13, 7);
  tailSeg1Geo.translate(0, 0.065, 0);
  const tailSeg2Geo = new THREE.CylinderGeometry(0.013, 0.016, 0.125, 7);
  tailSeg2Geo.translate(0, 0.0625, 0);
  const tailSeg3Geo = new THREE.CapsuleGeometry(0.011, 0.088, 4, 7);
  tailSeg3Geo.translate(0, 0.052, 0);

  // Shrine cat collar & tiny brass bell
  const collarGeo = new THREE.TorusGeometry(0.048, 0.0075, 6, 14);
  collarGeo.rotateX(Math.PI * 0.5);
  const bellGeo = new THREE.SphereGeometry(0.012, 7, 6);

  return {
    bodyWithPawsGeo,
    bodyNoPawsGeo,
    pawsPairGeo,
    skullWithMuzzleGeo,
    skullOnlyGeo,
    muzzleOnlyGeo,
    noseGeo,
    earOuterGeo,
    earInnerGeo,
    eyePairGeo,
    tailSeg1Geo,
    tailSeg2Geo,
    tailSeg3Geo,
    collarGeo,
    bellGeo,
  };
}

function buildCrowGeometries() {
  // Sleek aerodynamic crow fuselage (Lathe along +Z)
  const bodyPts = [
    new THREE.Vector2(0.008, -0.20),
    new THREE.Vector2(0.036, -0.12),
    new THREE.Vector2(0.064, -0.02),
    new THREE.Vector2(0.070, 0.07),
    new THREE.Vector2(0.052, 0.145),
    new THREE.Vector2(0.016, 0.175),
  ];
  const bodyGeo = new THREE.LatheGeometry(bodyPts, 8);
  bodyGeo.rotateX(Math.PI * 0.5);
  bodyGeo.scale(0.88, 0.96, 1.0);

  const headGeo = new THREE.SphereGeometry(0.050, 8, 6);
  headGeo.scale(0.92, 0.96, 1.12);

  // Merged flying crow body + head = 1 instanced draw call for all 7 crows!
  const flyingFuselageGeo = mergeTransformedGeos([
    { geo: bodyGeo },
    { geo: headGeo, py: 0.036, pz: 0.175 },
  ]);

  // Distinctive stout Japanese Jungle Crow (Hashibuto-garasu) beak
  const beakGeo = new THREE.ConeGeometry(0.021, 0.105, 5);
  beakGeo.rotateX(Math.PI * 0.5);
  beakGeo.scale(0.75, 0.92, 1.0);

  // Fan-shaped wedge crow tail extending toward -Z
  const tailShape = new THREE.Shape();
  tailShape.moveTo(-0.024, 0.0);
  tailShape.lineTo(0.024, 0.0);
  tailShape.quadraticCurveTo(0.068, 0.12, 0.076, 0.22);
  tailShape.quadraticCurveTo(0.0, 0.255, -0.076, 0.22);
  tailShape.quadraticCurveTo(-0.068, 0.12, -0.024, 0.0);
  tailShape.closePath();
  const tailGeo = new THREE.ShapeGeometry(tailShape, 4);
  tailGeo.rotateX(-Math.PI * 0.5);

  // Multi-segment swept wings (inner secondary section + outer primary finger-feather section)
  const makeInnerWingGeo = (side) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.065);
    sh.quadraticCurveTo(side * 0.13, -0.085, side * 0.26, -0.045);
    sh.lineTo(side * 0.26, 0.115);
    sh.quadraticCurveTo(side * 0.12, 0.145, 0, 0.105);
    sh.closePath();
    const g = new THREE.ShapeGeometry(sh, 4);
    g.rotateX(-Math.PI * 0.5);
    return g;
  };

  const makeOuterWingGeo = (side) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.045);
    sh.quadraticCurveTo(side * 0.16, -0.032, side * 0.30, 0.032);
    sh.lineTo(side * 0.255, 0.068);
    sh.lineTo(side * 0.285, 0.095);
    sh.lineTo(side * 0.225, 0.118);
    sh.quadraticCurveTo(side * 0.11, 0.142, 0, 0.115);
    sh.closePath();
    const g = new THREE.ShapeGeometry(sh, 4);
    g.rotateX(-Math.PI * 0.5);
    return g;
  };

  // Perched crow merged static parts (body + folded wings = 1 draw call; legs + feet = 1 draw call; eyes = 1 draw call)
  const foldedWingRaw = new THREE.SphereGeometry(0.052, 8, 6);
  foldedWingRaw.scale(0.42, 1.15, 2.85);
  const perchedBodyGeo = mergeTransformedGeos([
    { geo: bodyGeo },
    { geo: foldedWingRaw, px: -0.056, py: 0.008, pz: -0.035, ry: -0.08 },
    { geo: foldedWingRaw, px: 0.056, py: 0.008, pz: -0.035, ry: 0.08 },
  ]);
  foldedWingRaw.dispose();
  bodyGeo.dispose();

  const legRaw = new THREE.CylinderGeometry(0.008, 0.007, 0.115, 5);
  const footRaw = new THREE.BoxGeometry(0.032, 0.010, 0.046);
  const perchedLegsGeo = mergeTransformedGeos([
    { geo: legRaw, px: -0.032, py: 0.062, rx: 0.12 },
    { geo: legRaw, px: 0.032, py: 0.062, rx: 0.12 },
    { geo: footRaw, px: -0.032, py: 0.005, pz: 0.012 },
    { geo: footRaw, px: 0.032, py: 0.005, pz: 0.012 },
  ]);
  legRaw.dispose();
  footRaw.dispose();

  const crowEyeRaw = new THREE.SphereGeometry(0.009, 6, 5);
  const perchedEyesGeo = mergeTransformedGeos([
    { geo: crowEyeRaw, px: -0.034, py: 0.012, pz: 0.028 },
    { geo: crowEyeRaw, px: 0.034, py: 0.012, pz: 0.028 },
  ]);
  crowEyeRaw.dispose();

  return {
    flyingFuselageGeo,
    perchedBodyGeo,
    perchedLegsGeo,
    perchedEyesGeo,
    headGeo,
    beakGeo,
    tailGeo,
    wingInnerR: makeInnerWingGeo(1),
    wingInnerL: makeInnerWingGeo(-1),
    wingOuterR: makeOuterWingGeo(1),
    wingOuterL: makeOuterWingGeo(-1),
  };
}

// =============================================================================
// MAIN TOWN FAUNA FACTORY
// =============================================================================

/**
 * Lightweight, high-craft Japanese town wildlife module (~68 draw calls total, zero per-frame GC):
 * - 10 vivid patterned Koi fish (Kohaku, Sanke, Yamabuki) in Hori Canal near Canal Bridge
 * - 3 sculpted Japanese alley cats (Ginger Tabby at Izakaya, Black Shrine Cat at Inari Shrine steps,
 *   Calico on Sakura Pocket Park bench) with night eye glint, multi-segment swaying tails & camera tracking
 * - 7 instanced circling sculpted Japanese crows (karasu) with multi-segment flapping/gliding wings
 *   + 1 perched crow scanning Shotengai from the Izakaya roof ridge
 */
export function createTownFauna(rng, config = {}) {
  const rand = typeof rng === 'function' ? rng : createRng(config?.seed ?? 7741);

  const group = new THREE.Group();
  group.name = 'townFaunaCraft';

  // ===========================================================================
  // 1. 10 VIVID PATTERNED KOI FISH (NISHIKIGOI) IN HORI CANAL
  // ===========================================================================
  const koiGeos = buildKoiGeometries();

  // Cached procedural Nishikigoi textures (5 crisp patterns shared across 10 koi)
  const koiTextureSpecs = [
    { variety: 'kohaku', seed: 1103, finHex: 0xfff3e6, glowHex: 0xff7848 },
    { variety: 'sanke', seed: 2207, finHex: 0xf7efe4, glowHex: 0xff804a },
    { variety: 'yamabuki', seed: 3313, finHex: 0xffe48a, glowHex: 0xffc842 },
    { variety: 'kohaku', seed: 4421, finHex: 0xfff5ea, glowHex: 0xff6e3e },
    { variety: 'sanke', seed: 5527, finHex: 0xf5ede2, glowHex: 0xff8a54 },
  ];

  const koiBodyMats = koiTextureSpecs.map((spec) => {
    const tex = createKoiPatternTexture(spec.variety, spec.seed);
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(spec.glowHex),
      emissiveMap: tex,
      emissiveIntensity: 0.28,
      roughness: 0.20,
      metalness: spec.variety === 'yamabuki' ? 0.22 : 0.06,
    });
  });

  // Single shared silky fin material tinted per koi via InstancedMesh.setColorAt (4 draw calls for all 40 fins!)
  const koiFinSharedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xff9a62),
    emissiveIntensity: 0.16,
    roughness: 0.26,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });

  // Curated orbits concentrated near Canal Bridge (BRIDGE_X = -14, CANAL_Z = -64.5)
  const koiOrbits = [
    { cx: BRIDGE_X - 4.8, cz: CANAL_Z + 0.3, rx: 3.1, rz: 1.5, y: -0.46, speed: 0.36, fig8: false, sc: 1.24, matIdx: 0 },
    { cx: BRIDGE_X + 4.9, cz: CANAL_Z - 0.2, rx: 3.2, rz: 1.6, y: -0.45, speed: -0.34, fig8: false, sc: 1.28, matIdx: 2 },
    { cx: BRIDGE_X - 0.4, cz: CANAL_Z + 0.5, rx: 5.4, rz: 1.7, y: -0.48, speed: 0.28, fig8: true, sc: 1.18, matIdx: 1 },
    { cx: BRIDGE_X + 0.8, cz: CANAL_Z - 0.6, rx: 5.8, rz: 1.6, y: -0.50, speed: -0.26, fig8: true, sc: 1.22, matIdx: 3 },
    { cx: BRIDGE_X - 7.6, cz: CANAL_Z - 0.4, rx: 2.8, rz: 1.7, y: -0.47, speed: -0.38, fig8: false, sc: 1.10, matIdx: 4 },
    { cx: BRIDGE_X + 8.0, cz: CANAL_Z + 0.4, rx: 3.0, rz: 1.6, y: -0.49, speed: 0.35, fig8: false, sc: 1.15, matIdx: 0 },
    { cx: BRIDGE_X - 3.2, cz: CANAL_Z - 1.1, rx: 2.4, rz: 1.1, y: -0.52, speed: 0.42, fig8: false, sc: 1.02, matIdx: 2 },
    { cx: BRIDGE_X + 3.4, cz: CANAL_Z + 1.0, rx: 2.6, rz: 1.1, y: -0.44, speed: -0.40, fig8: false, sc: 1.08, matIdx: 1 },
    { cx: BRIDGE_X - 10.5, cz: CANAL_Z + 0.1, rx: 3.6, rz: 1.8, y: -0.51, speed: 0.30, fig8: true, sc: 1.20, matIdx: 3 },
    { cx: BRIDGE_X + 11.2, cz: CANAL_Z - 0.3, rx: 3.8, rz: 1.7, y: -0.53, speed: -0.31, fig8: true, sc: 1.14, matIdx: 2 },
  ];

  const koiCount = Math.min(koiOrbits.length, config?.koiCount ?? 10);
  const koiList = [];

  const koiDorsalInst = new THREE.InstancedMesh(koiGeos.dorsalFinGeo, koiFinSharedMat, koiCount);
  const koiPecLInst = new THREE.InstancedMesh(koiGeos.pectoralFinL, koiFinSharedMat, koiCount);
  const koiPecRInst = new THREE.InstancedMesh(koiGeos.pectoralFinR, koiFinSharedMat, koiCount);
  const koiCaudalInst = new THREE.InstancedMesh(koiGeos.caudalFinGeo, koiFinSharedMat, koiCount);
  for (const im of [koiDorsalInst, koiPecLInst, koiPecRInst, koiCaudalInst]) {
    im.frustumCulled = false;
    group.add(im);
  }

  const tmpColor = new THREE.Color();
  for (let i = 0; i < koiCount; i++) {
    const orb = koiOrbits[i];
    const specIdx = orb.matIdx % koiBodyMats.length;
    const bodyMat = koiBodyMats[specIdx];

    tmpColor.setHex(koiTextureSpecs[specIdx].finHex);
    koiDorsalInst.setColorAt(i, tmpColor);
    koiPecLInst.setColorAt(i, tmpColor);
    koiPecRInst.setColorAt(i, tmpColor);
    koiCaudalInst.setColorAt(i, tmpColor);

    const kRoot = new THREE.Group();
    kRoot.scale.setScalar(orb.sc);
    kRoot.add(new THREE.Mesh(koiGeos.headTorsoGeo, bodyMat));

    const rearPivot = new THREE.Group();
    rearPivot.position.set(0, 0, -0.04);
    rearPivot.add(new THREE.Mesh(koiGeos.rearBodyGeo, bodyMat));
    kRoot.add(rearPivot);

    // Lightweight non-rendering transform anchors for instanced fins (zero extra draw calls!)
    const dorsalAnchor = new THREE.Object3D();
    dorsalAnchor.position.set(0, 0.055, 0.03);
    kRoot.add(dorsalAnchor);

    const pecRAnchor = new THREE.Object3D();
    pecRAnchor.position.set(0.048, -0.012, 0.092);
    pecRAnchor.rotation.z = -0.18;
    kRoot.add(pecRAnchor);

    const pecLAnchor = new THREE.Object3D();
    pecLAnchor.position.set(-0.048, -0.012, 0.092);
    pecLAnchor.rotation.z = 0.18;
    kRoot.add(pecLAnchor);

    const caudalAnchor = new THREE.Object3D();
    caudalAnchor.position.set(0, 0, -0.18);
    rearPivot.add(caudalAnchor);

    group.add(kRoot);

    koiList.push({
      root: kRoot,
      rearPivot,
      dorsalAnchor,
      pecLAnchor,
      pecRAnchor,
      caudalAnchor,
      centerX: orb.cx,
      centerZ: orb.cz,
      radiusX: orb.rx,
      radiusZ: orb.rz,
      baseY: orb.y,
      speed: orb.speed,
      fig8: orb.fig8,
      phase: (i / koiCount) * Math.PI * 2 + rand() * 0.9,
      wiggleFreq: 6.2 + rand() * 2.2,
    });
  }
  if (koiDorsalInst.instanceColor) {
    koiDorsalInst.instanceColor.needsUpdate = true;
    koiPecLInst.instanceColor.needsUpdate = true;
    koiPecRInst.instanceColor.needsUpdate = true;
    koiCaudalInst.instanceColor.needsUpdate = true;
  }

  // ===========================================================================
  // 2. 3 SCULPTED JAPANESE ALLEY CATS (IZAKAYA, SHRINE STEPS & POCKET PARK BENCH)
  // ===========================================================================
  const catGeos = buildCatGeometries();

  const innerEarMat = new THREE.MeshStandardMaterial({ color: 0xdca09c, roughness: 0.85 });
  const nosePinkMat = new THREE.MeshStandardMaterial({ color: 0xc97b7a, roughness: 0.52 });
  const noseDarkMat = new THREE.MeshStandardMaterial({ color: 0x221d1f, roughness: 0.45 });
  const creamMuzzleMat = new THREE.MeshStandardMaterial({ color: 0xf0e8dc, roughness: 0.86 });
  const shrineCollarMat = new THREE.MeshStandardMaterial({ color: 0xb8241c, roughness: 0.65 });
  const bellGoldMat = new THREE.MeshStandardMaterial({ color: 0xdcb448, roughness: 0.28, metalness: 0.82 });

  const catSpecs = [
    {
      // Ginger Tabby (Chatora) sitting warmly on the raised sidewalk curb right under Izakaya lanterns
      name: 'izakayaGingerCat',
      coatType: 'ginger',
      seed: 6101,
      x: -7.6,
      y: 0.09,
      z: CROSS_SOUTH_Z + 3.60,
      yaw: Math.PI + 0.32,
      scale: 1.04,
      eyeHex: '#e6a828',
      eyeGlowHex: 0xffbe38,
      hasCollar: false,
      muzzleCream: true,
      creamPaws: false,
    },
    {
      // Black Shrine Cat (Kuro-neko) perched regally on the Inari Shrine Haiden stone podium step
      name: 'shrineBlackCat',
      coatType: 'black',
      seed: 6203,
      x: BRIDGE_X + 2.6,
      y: 0.595,
      z: -81.42,
      yaw: -0.35,
      scale: 1.06,
      eyeHex: '#b8dc38',
      eyeGlowHex: 0xc8ff48,
      hasCollar: true,
      muzzleCream: false,
      creamPaws: false,
    },
    {
      // Calico (Mike-neko) lounging on the middle wooden bench of Sakura Pocket Park
      name: 'parkCalicoCat',
      coatType: 'calico',
      seed: 6307,
      x: EAST_AVE_X + 13.11,
      y: 0.51,
      z: -33.55,
      yaw: -Math.PI * 0.5 + 0.22,
      scale: 1.02,
      eyeHex: '#68c87a',
      eyeGlowHex: 0x7eff96,
      hasCollar: true,
      muzzleCream: true,
      creamPaws: true,
    },
  ];

  const cats = [];
  const catEyeMats = [];

  for (const spec of catSpecs) {
    const furTex = createCatFurTexture(spec.coatType, spec.seed);
    const coatMat = new THREE.MeshStandardMaterial({
      map: furTex,
      roughness: spec.coatType === 'black' ? 0.72 : 0.86,
      metalness: spec.coatType === 'black' ? 0.06 : 0.01,
    });

    const eyeTex = createCatEyeTexture(spec.eyeHex);
    const eyeMat = new THREE.MeshStandardMaterial({
      map: eyeTex,
      emissive: new THREE.Color(spec.eyeGlowHex),
      emissiveMap: eyeTex,
      emissiveIntensity: 0.65,
      roughness: 0.14,
      metalness: 0.12,
    });
    catEyeMats.push(eyeMat);

    const catRoot = new THREE.Group();
    catRoot.name = spec.name;
    catRoot.position.set(spec.x, spec.y, spec.z);
    catRoot.rotation.y = spec.yaw;
    catRoot.scale.setScalar(spec.scale);

    // Merged seated body (torso + curled haunches + front legs + paws) = 1-2 draw calls!
    const bodyGroup = new THREE.Group();
    catRoot.add(bodyGroup);

    const bodyMesh = new THREE.Mesh(
      spec.creamPaws ? catGeos.bodyNoPawsGeo : catGeos.bodyWithPawsGeo,
      coatMat
    );
    bodyMesh.castShadow = true;
    bodyGroup.add(bodyMesh);

    if (spec.creamPaws) {
      bodyGroup.add(new THREE.Mesh(catGeos.pawsPairGeo, creamMuzzleMat));
    }

    if (spec.hasCollar) {
      const collar = new THREE.Mesh(catGeos.collarGeo, shrineCollarMat);
      collar.position.set(0, 0.245, 0.038);
      collar.rotation.x = 0.28;
      bodyGroup.add(collar);

      const bell = new THREE.Mesh(catGeos.bellGeo, bellGoldMat);
      bell.position.set(0, 0.228, 0.088);
      bodyGroup.add(bell);
    }

    // Articulated head for smooth camera tracking & subtle ear twitches
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.278, 0.052);
    bodyGroup.add(headPivot);

    if (spec.muzzleCream) {
      const skull = new THREE.Mesh(catGeos.skullOnlyGeo, coatMat);
      skull.castShadow = true;
      headPivot.add(skull);
      headPivot.add(new THREE.Mesh(catGeos.muzzleOnlyGeo, creamMuzzleMat));
    } else {
      const skullMuzzle = new THREE.Mesh(catGeos.skullWithMuzzleGeo, coatMat);
      skullMuzzle.castShadow = true;
      headPivot.add(skullMuzzle);
    }

    const nose = new THREE.Mesh(
      catGeos.noseGeo,
      spec.coatType === 'black' ? noseDarkMat : nosePinkMat
    );
    nose.position.set(0, 0.032, 0.080);
    headPivot.add(nose);

    // Perched pointed ears (pivoted for occasional micro-twitches)
    const earPivots = [];
    for (const sx of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(sx * 0.044, 0.092, -0.004);
      earPivot.rotation.set(0.08, -sx * 0.16, -sx * 0.25);
      earPivot.add(new THREE.Mesh(catGeos.earOuterGeo, coatMat));
      earPivot.add(new THREE.Mesh(catGeos.earInnerGeo, innerEarMat));
      headPivot.add(earPivot);
      earPivots.push(earPivot);
    }

    // Subtle night-glowing feline eyes (merged pair = 1 draw call!)
    headPivot.add(new THREE.Mesh(catGeos.eyePairGeo, eyeMat));

    // 3-segment articulated tail curving gracefully from rump
    const tailSeg1 = new THREE.Group();
    tailSeg1.position.set(0, 0.045, -0.112);
    tailSeg1.rotation.x = -0.92;
    tailSeg1.add(new THREE.Mesh(catGeos.tailSeg1Geo, coatMat));

    const tailSeg2 = new THREE.Group();
    tailSeg2.position.set(0, 0.122, 0);
    tailSeg2.rotation.x = 0.44;
    tailSeg2.add(new THREE.Mesh(catGeos.tailSeg2Geo, coatMat));
    tailSeg1.add(tailSeg2);

    const tailSeg3 = new THREE.Group();
    tailSeg3.position.set(0, 0.118, 0);
    tailSeg3.rotation.x = 0.36;
    tailSeg3.add(new THREE.Mesh(catGeos.tailSeg3Geo, coatMat));
    tailSeg2.add(tailSeg3);

    catRoot.add(tailSeg1);
    group.add(catRoot);

    cats.push({
      root: catRoot,
      bodyGroup,
      headPivot,
      earL: earPivots[0],
      earR: earPivots[1],
      tailSeg1,
      tailSeg2,
      tailSeg3,
      baseYaw: spec.yaw,
      curHeadYaw: 0,
      curHeadPitch: 0,
      phase: rand() * Math.PI * 2,
      swaySpeed: 1.55 + rand() * 0.45,
    });
  }

  // ===========================================================================
  // 3. 7 INSTANCED CIRCLING JAPANESE CROWS (KARASU) + 1 PERCHED ROOF CROW
  // ===========================================================================
  const crowGeos = buildCrowGeometries();

  const crowFeatherMat = new THREE.MeshStandardMaterial({
    color: 0x11141c,
    roughness: 0.42,
    metalness: 0.22,
    side: THREE.DoubleSide,
  });
  const crowBeakMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e26,
    roughness: 0.34,
    metalness: 0.14,
  });
  const crowEyeMat = new THREE.MeshStandardMaterial({
    color: 0x0a0c10,
    roughness: 0.12,
    metalness: 0.35,
  });

  // 7 circling flight orbits covering Inari Shrine, Hori Canal, Shotengai & East Avenue
  const crowOrbits = [
    { cx: BRIDGE_X - 2.0, cz: -72.0, rx: 14.5, rz: 11.5, alt: 14.2, speed: 0.25, sc: 1.08 },
    { cx: BRIDGE_X + 5.5, cz: -66.0, rx: 17.0, rz: 13.5, alt: 16.8, speed: -0.22, sc: 1.02 },
    { cx: BRIDGE_X - 7.0, cz: -76.5, rx: 19.5, rz: 15.0, alt: 19.0, speed: 0.20, sc: 1.12 },
    { cx: -4.0, cz: CROSS_SOUTH_Z - 4.0, rx: 18.0, rz: 15.0, alt: 15.2, speed: 0.24, sc: 1.05 },
    { cx: 12.0, cz: -34.0, rx: 22.0, rz: 17.5, alt: 18.2, speed: -0.21, sc: 1.10 },
    { cx: EAST_AVE_X - 6.0, cz: -36.0, rx: 16.5, rz: 14.0, alt: 16.4, speed: 0.26, sc: 1.00 },
    { cx: 2.0, cz: CROSS_NORTH_Z + 8.0, rx: 24.0, rz: 19.0, alt: 20.8, speed: -0.19, sc: 1.14 },
  ];

  const crowCount = Math.min(crowOrbits.length, config?.crowCount ?? 7);

  // All 7 multi-segment circling crows rendered in just 7 InstancedMesh draw calls total!
  const crowFuselageInst = new THREE.InstancedMesh(crowGeos.flyingFuselageGeo, crowFeatherMat, crowCount);
  const crowBeakInst = new THREE.InstancedMesh(crowGeos.beakGeo, crowBeakMat, crowCount);
  const crowTailInst = new THREE.InstancedMesh(crowGeos.tailGeo, crowFeatherMat, crowCount);
  const crowWingInnerRInst = new THREE.InstancedMesh(crowGeos.wingInnerR, crowFeatherMat, crowCount);
  const crowWingOuterRInst = new THREE.InstancedMesh(crowGeos.wingOuterR, crowFeatherMat, crowCount);
  const crowWingInnerLInst = new THREE.InstancedMesh(crowGeos.wingInnerL, crowFeatherMat, crowCount);
  const crowWingOuterLInst = new THREE.InstancedMesh(crowGeos.wingOuterL, crowFeatherMat, crowCount);

  const crowInstMeshes = [
    crowFuselageInst,
    crowBeakInst,
    crowTailInst,
    crowWingInnerRInst,
    crowWingOuterRInst,
    crowWingInnerLInst,
    crowWingOuterLInst,
  ];
  for (const im of crowInstMeshes) {
    im.frustumCulled = false;
    group.add(im);
  }

  // Reusable non-rendering bone rig evaluated per crow in update() (zero GC allocations!)
  const crowRigRoot = new THREE.Object3D();
  const crowRigBeak = new THREE.Object3D();
  crowRigBeak.position.set(0, 0.028, 0.252);
  crowRigBeak.rotation.x = 0.10;
  crowRigRoot.add(crowRigBeak);

  const crowRigTail = new THREE.Object3D();
  crowRigTail.position.set(0, 0.008, -0.165);
  crowRigRoot.add(crowRigTail);

  const crowRigInnerR = new THREE.Object3D();
  crowRigInnerR.position.set(0.048, 0.022, 0.035);
  crowRigRoot.add(crowRigInnerR);
  const crowRigOuterR = new THREE.Object3D();
  crowRigOuterR.position.set(0.255, 0, 0);
  crowRigInnerR.add(crowRigOuterR);

  const crowRigInnerL = new THREE.Object3D();
  crowRigInnerL.position.set(-0.048, 0.022, 0.035);
  crowRigRoot.add(crowRigInnerL);
  const crowRigOuterL = new THREE.Object3D();
  crowRigOuterL.position.set(-0.255, 0, 0);
  crowRigInnerL.add(crowRigOuterL);

  const flyingCrows = [];
  for (let i = 0; i < crowCount; i++) {
    const orb = crowOrbits[i];
    flyingCrows.push({
      centerX: orb.cx,
      centerZ: orb.cz,
      radiusX: orb.rx,
      radiusZ: orb.rz,
      altitude: orb.alt,
      speed: orb.speed,
      scale: orb.sc,
      phase: (i / crowCount) * Math.PI * 2 + rand() * 0.8,
      flapFreq: 5.8 + rand() * 1.4,
      glideCycleFreq: 0.42 + rand() * 0.18,
      glideOffset: rand() * Math.PI * 2,
    });
  }

  // Subtle perched Japanese crow resting on top of the Izakaya dark metal kawara roof ridge
  // (Izakaya at x=-10.4, z=-13.8, ridge top y=6.90; clear silhouette from Shotengai Crossroad!)
  const perchedCrow = (() => {
    const pRoot = new THREE.Group();
    pRoot.name = 'perchedRoofCrow';
    pRoot.position.set(-7.8, 6.90, -13.8);
    pRoot.rotation.y = Math.PI - 0.35;
    pRoot.scale.setScalar(1.12);

    pRoot.add(new THREE.Mesh(crowGeos.perchedLegsGeo, crowBeakMat));

    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.145, 0.01);
    bodyPivot.rotation.x = -0.52;
    pRoot.add(bodyPivot);

    bodyPivot.add(new THREE.Mesh(crowGeos.perchedBodyGeo, crowFeatherMat));

    const tail = new THREE.Mesh(crowGeos.tailGeo, crowFeatherMat);
    tail.position.set(0, -0.01, -0.17);
    tail.rotation.x = -0.18;
    bodyPivot.add(tail);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.055, 0.165);
    headPivot.rotation.x = 0.48;
    bodyPivot.add(headPivot);

    headPivot.add(new THREE.Mesh(crowGeos.headGeo, crowFeatherMat));

    const beak = new THREE.Mesh(crowGeos.beakGeo, crowBeakMat);
    beak.position.set(0, -0.006, 0.078);
    beak.rotation.x = 0.14;
    headPivot.add(beak);

    headPivot.add(new THREE.Mesh(crowGeos.perchedEyesGeo, crowEyeMat));

    group.add(pRoot);
    return {
      root: pRoot,
      bodyPivot,
      headPivot,
      tail,
      phase: rand() * Math.PI * 2,
    };
  })();

  // ===========================================================================
  // TIME-OF-DAY RESPONSE & FRAME ANIMATION
  // ===========================================================================
  let currentNightFactor = 0.78;
  let showFlyingCrows = true;

  function setTimeOfDay(key, nightFactor) {
    let nf = nightFactor;
    let timeKey = typeof key === 'string' ? key : 'senja';
    if (typeof key === 'number' && nf === undefined) {
      nf = key;
      timeKey = nf > 0.85 ? 'malam' : nf < 0.15 ? 'siang' : 'senja';
    }
    if (typeof nf !== 'number' || Number.isNaN(nf)) {
      nf = timeKey === 'malam' ? 1.0 : timeKey === 'senja' ? 0.78 : timeKey === 'pagi' ? 0.18 : 0.0;
    }
    currentNightFactor = THREE.MathUtils.clamp(nf, 0, 1.25);

    // Flying crows soar through pagi, siang & iconic yuyake senja; roost quietly at deep night
    showFlyingCrows = timeKey !== 'malam';
    for (let i = 0; i < crowInstMeshes.length; i++) {
      crowInstMeshes[i].visible = showFlyingCrows;
    }

    // Subtle feline tapetum-lucidum eye glint at dusk & night (realistic glossy eyes by day)
    const eyeGlow = 0.06 + Math.pow(Math.min(1.1, currentNightFactor), 1.35) * 1.18;
    for (let i = 0; i < catEyeMats.length; i++) {
      catEyeMats[i].emissiveIntensity = eyeGlow;
    }

    // Keep Koi scales vivid & softly readable under warm bridge lantern light at night
    const koiGlow = 0.14 + Math.min(0.32, currentNightFactor * 0.28);
    for (let i = 0; i < koiBodyMats.length; i++) {
      koiBodyMats[i].emissiveIntensity = koiGlow;
    }
    koiFinSharedMat.emissiveIntensity = koiGlow * 0.65;
  }

  function update(time = 0, dt = 0.016, cameraPos = null) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.1);

    // 1) Update 10 patterned Koi fish gliding gracefully in Hori Canal
    for (let i = 0; i < koiList.length; i++) {
      const k = koiList[i];
      const ang = time * k.speed + k.phase;

      let nx;
      let nz;
      let vx;
      let vz;
      if (k.fig8) {
        nx = k.centerX + Math.sin(ang) * k.radiusX;
        nz = k.centerZ + Math.sin(ang * 2.0) * (k.radiusZ * 0.68);
        vx = Math.cos(ang) * k.radiusX * k.speed;
        vz = Math.cos(ang * 2.0) * 2.0 * (k.radiusZ * 0.68) * k.speed;
      } else {
        nx = k.centerX + Math.cos(ang) * k.radiusX;
        nz = k.centerZ + Math.sin(ang) * k.radiusZ;
        vx = -Math.sin(ang) * k.radiusX * k.speed;
        vz = Math.cos(ang) * k.radiusZ * k.speed;
      }

      nz = THREE.MathUtils.clamp(nz, CANAL_Z - 2.65, CANAL_Z + 2.65);
      const ny = THREE.MathUtils.clamp(
        k.baseY + Math.sin(time * 1.15 + k.phase * 1.7) * 0.022,
        -0.54,
        -0.44
      );

      k.root.position.set(nx, ny, nz);
      k.root.rotation.y = Math.atan2(vx, vz);

      const swimPhase = time * k.wiggleFreq + k.phase;
      k.rearPivot.rotation.y = Math.sin(swimPhase) * 0.24;
      k.caudalAnchor.rotation.y = Math.sin(swimPhase - 0.95) * 0.42;
      k.dorsalAnchor.rotation.z = Math.sin(swimPhase - 0.4) * 0.14;

      const row = Math.sin(swimPhase * 0.55) * 0.28;
      k.pecRAnchor.rotation.y = -0.18 + row;
      k.pecLAnchor.rotation.y = 0.18 - row;
      k.root.rotation.z = Math.sin(swimPhase) * 0.045;

      // Update local hierarchy matrices once & write all 4 instanced fins
      k.root.updateMatrixWorld(true);
      koiDorsalInst.setMatrixAt(i, k.dorsalAnchor.matrixWorld);
      koiPecLInst.setMatrixAt(i, k.pecLAnchor.matrixWorld);
      koiPecRInst.setMatrixAt(i, k.pecRAnchor.matrixWorld);
      koiCaudalInst.setMatrixAt(i, k.caudalAnchor.matrixWorld);
    }
    koiDorsalInst.instanceMatrix.needsUpdate = true;
    koiPecLInst.instanceMatrix.needsUpdate = true;
    koiPecRInst.instanceMatrix.needsUpdate = true;
    koiCaudalInst.instanceMatrix.needsUpdate = true;

    // 2) Update 3 sculpted Japanese alley cats (breathing, multi-segment tail sway, camera tracking)
    const trackLerp = Math.min(1, safeDt * 4.5);
    for (let i = 0; i < cats.length; i++) {
      const c = cats[i];

      const breath = Math.sin(time * 1.9 + c.phase);
      c.bodyGroup.scale.set(1.0 + breath * 0.012, 1.0 + breath * 0.014, 1.0 + breath * 0.010);

      const tw = time * c.swaySpeed + c.phase;
      c.tailSeg1.rotation.z = Math.sin(tw) * 0.20;
      c.tailSeg2.rotation.z = Math.sin(tw - 0.85) * 0.30;
      c.tailSeg3.rotation.z = Math.sin(tw - 1.70) * 0.38;
      c.tailSeg2.rotation.x = 0.44 + Math.cos(tw * 0.7) * 0.06;

      const twitchPulse = Math.pow(Math.max(0, Math.sin(time * 0.65 + c.phase * 2.3)), 28.0);
      c.earR.rotation.z = -0.25 - twitchPulse * 0.24;
      c.earL.rotation.z = 0.25 + Math.pow(Math.max(0, Math.sin(time * 0.52 + c.phase + 1.9)), 32.0) * 0.20;

      let targetYaw = Math.sin(time * 0.45 + c.phase) * 0.18;
      let targetPitch = Math.sin(time * 0.32 + c.phase) * 0.05;
      if (cameraPos) {
        const dx = cameraPos.x - c.root.position.x;
        const dy = cameraPos.y - (c.root.position.y + 0.32);
        const dz = cameraPos.z - c.root.position.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < 256 && distSq > 0.09) {
          let relYaw = Math.atan2(dx, dz) - c.baseYaw;
          while (relYaw > Math.PI) relYaw -= Math.PI * 2;
          while (relYaw < -Math.PI) relYaw += Math.PI * 2;
          if (Math.abs(relYaw) < 2.25) {
            targetYaw = THREE.MathUtils.clamp(relYaw, -0.82, 0.82);
            const horizDist = Math.sqrt(distSq);
            targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, horizDist) * 0.65, -0.45, 0.25);
          }
        }
      }
      c.curHeadYaw += (targetYaw - c.curHeadYaw) * trackLerp;
      c.curHeadPitch += (targetPitch - c.curHeadPitch) * trackLerp;
      c.headPivot.rotation.y = c.curHeadYaw;
      c.headPivot.rotation.x = c.curHeadPitch;
    }

    // 3) Update 7 instanced circling Japanese crows (alternating active wingbeats & thermal glides)
    if (showFlyingCrows) {
      for (let i = 0; i < flyingCrows.length; i++) {
        const b = flyingCrows[i];
        const ang = time * b.speed + b.phase;
        const x = b.centerX + Math.cos(ang) * b.radiusX;
        const z = b.centerZ + Math.sin(ang) * b.radiusZ;
        const vx = -Math.sin(ang) * b.radiusX * b.speed;
        const vz = Math.cos(ang) * b.radiusZ * b.speed;

        const glideWave = Math.sin(time * b.glideCycleFreq + b.glideOffset);
        const flapBlend = THREE.MathUtils.smoothstep(glideWave, -0.15, 0.45);
        const wingCycle = time * b.flapFreq + b.phase;
        const innerBeat = Math.sin(wingCycle);
        const outerBeat = Math.sin(wingCycle - 0.65);

        const y =
          b.altitude +
          Math.sin(time * 0.55 + b.phase) * 1.45 -
          innerBeat * 0.08 * flapBlend;

        crowRigRoot.position.set(x, y, z);
        crowRigRoot.scale.setScalar(b.scale);
        crowRigRoot.rotation.y = Math.atan2(vx, vz);

        const bankSign = b.speed >= 0 ? -1 : 1;
        crowRigRoot.rotation.z = bankSign * (0.20 + (1.0 - flapBlend) * 0.14);
        crowRigRoot.rotation.x = Math.cos(time * 0.55 + b.phase) * -0.07;

        const innerAngle = THREE.MathUtils.lerp(0.14, 0.08 + innerBeat * 0.48, flapBlend);
        const outerAngle = THREE.MathUtils.lerp(-0.22, -0.10 + outerBeat * 0.46, flapBlend);

        crowRigInnerR.rotation.z = innerAngle;
        crowRigOuterR.rotation.z = outerAngle;
        crowRigInnerL.rotation.z = -innerAngle;
        crowRigOuterL.rotation.z = -outerAngle;
        crowRigTail.rotation.x = -0.05 + (1.0 - flapBlend) * 0.06;

        crowRigRoot.updateMatrixWorld(true);
        crowFuselageInst.setMatrixAt(i, crowRigRoot.matrixWorld);
        crowBeakInst.setMatrixAt(i, crowRigBeak.matrixWorld);
        crowTailInst.setMatrixAt(i, crowRigTail.matrixWorld);
        crowWingInnerRInst.setMatrixAt(i, crowRigInnerR.matrixWorld);
        crowWingOuterRInst.setMatrixAt(i, crowRigOuterR.matrixWorld);
        crowWingInnerLInst.setMatrixAt(i, crowRigInnerL.matrixWorld);
        crowWingOuterLInst.setMatrixAt(i, crowRigOuterL.matrixWorld);
      }
      for (let m = 0; m < crowInstMeshes.length; m++) {
        crowInstMeshes[m].instanceMatrix.needsUpdate = true;
      }
    }

    // 4) Update subtle perched crow on Izakaya roof ridge (curious scanning head turns & tail settle)
    const pRate = showFlyingCrows ? 1.0 : 0.35;
    const scanStep = Math.sin(time * 0.72 * pRate + perchedCrow.phase);
    const lookYaw = THREE.MathUtils.clamp(scanStep * 1.4, -0.68, 0.68);
    const headTilt = Math.sin(time * 1.15 * pRate + perchedCrow.phase) * 0.14;
    perchedCrow.headPivot.rotation.y = lookYaw;
    perchedCrow.headPivot.rotation.z = headTilt;
    perchedCrow.tail.rotation.x = -0.18 + Math.sin(time * 1.6 * pRate + perchedCrow.phase) * 0.05;
  }

  return {
    group,
    setTimeOfDay,
    update,
  };
}
