import * as THREE from 'three';
import { batchStaticGroup } from './optimizeStaticGroup.js';

/**
 * Smoothstep helper for organic automotive body contours.
 */
function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Gaussian bump helper for sculpted fender haunches and hood power domes.
 */
function gauss(x, center, sigma) {
  const d = (x - center) / sigma;
  return Math.exp(-0.5 * d * d);
}

/**
 * Linear interpolation helper.
 */
function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Build a watertight, indexed, smooth-normal lofted BufferGeometry from
 * longitudinal cross-section rings ordered from rear (-Z) to front (+Z).
 * Each ring is an array of [x, y, z] ordered clockwise around +Z starting
 * at top-center (x=0, +y) -> +X side -> bottom-center -> -X side so all
 * triangle normals point strictly outward.
 */
function buildLoftedGeometry(rings, rearCenter, frontCenter) {
  const numRings = rings.length;
  const ringLen = rings[0].length;
  const positions = [];
  const indices = [];

  for (let i = 0; i < numRings; i++) {
    const ring = rings[i];
    for (let j = 0; j < ringLen; j++) {
      const p = ring[j];
      positions.push(p[0], p[1], p[2]);
    }
  }

  for (let i = 0; i < numRings - 1; i++) {
    const rowA = i * ringLen;
    const rowB = (i + 1) * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const jNext = (j + 1) % ringLen;
      const a = rowA + j;
      const b = rowB + j;
      const c = rowB + jNext;
      const d = rowA + jNext;
      indices.push(a, b, c, a, c, d);
    }
  }

  if (rearCenter) {
    const rearIdx = positions.length / 3;
    positions.push(rearCenter[0], rearCenter[1], rearCenter[2]);
    for (let j = 0; j < ringLen; j++) {
      const jNext = (j + 1) % ringLen;
      indices.push(rearIdx, j, jNext);
    }
  }

  if (frontCenter) {
    const frontIdx = positions.length / 3;
    positions.push(frontCenter[0], frontCenter[1], frontCenter[2]);
    const lastRow = (numRings - 1) * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const jNext = (j + 1) % ringLen;
      indices.push(frontIdx, lastRow + jNext, lastRow + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Cached procedural Japanese license plate materials (256x128 crisp CanvasTexture).
 * - Compact / Sedan: deep green kanji & digits on reflective white plate
 * - Kei Van: crisp black kanji & digits on authentic Kei golden-yellow plate
 */
const plateMaterialCache = new Map();

function getJapanesePlateMaterial(variant, fallbackMat) {
  if (typeof document === 'undefined') return fallbackMat;

  const key = variant === 'keivan' ? 'keivan' : variant === 'sedan' ? 'sedan' : 'hatchback';
  if (plateMaterialCache.has(key)) return plateMaterialCache.get(key);

  const isKei = key === 'keivan';
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Authentic plate enamel background with subtle sheen
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 128);
  if (isKei) {
    bgGrad.addColorStop(0, '#f7d234');
    bgGrad.addColorStop(0.55, '#ecc01c');
    bgGrad.addColorStop(1, '#d8aa14');
  } else {
    bgGrad.addColorStop(0, '#f7f9f4');
    bgGrad.addColorStop(0.6, '#ecefe8');
    bgGrad.addColorStop(1, '#dce0d8');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 256, 128);

  const inkColor = isKei ? '#16181c' : '#0e6936';

  // Crisp stamped outer border
  ctx.strokeStyle = isKei ? '#302a14' : '#2c5a3e';
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, 246, 118);

  ctx.strokeStyle = isKei ? 'rgba(255,248,210,0.45)' : 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(8, 8, 240, 112);

  // Mounting bolts + authentic left regional aluminum seal cap
  ctx.fillStyle = '#9aa2ab';
  ctx.beginPath();
  ctx.arc(44, 24, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5a626b';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#757d86';
  ctx.beginPath();
  ctx.arc(212, 24, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Authentic Japanese plate text per variant
  const plates = {
    keivan: { region: '練馬 580', kana: 'あ', num: '19-84' },
    sedan: { region: '品川 302', kana: 'さ', num: '48-19' },
    hatchback: { region: '新宿 500', kana: 'の', num: '72-35' },
  };
  const spec = plates[key];

  ctx.fillStyle = inkColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Top row: Regional Kanji + 3-digit class code
  ctx.font = '700 28px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", sans-serif';
  ctx.fillText(spec.region, 130, 31);

  // Bottom-left: Hiragana character
  ctx.font = '700 32px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", sans-serif';
  ctx.fillText(spec.kana, 35, 86);

  // Bottom-center/right: Bold 4-digit hyphenated serial number
  ctx.font = '800 54px "Arial Narrow", "Impact", "Helvetica Neue", sans-serif';
  ctx.fillText(spec.num, 146, 86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex,
    emissive: new THREE.Color(isKei ? 0xffeb9c : 0xfff6e6),
    emissiveMap: tex,
    emissiveIntensity: 0.30,
    roughness: 0.36,
    metalness: 0.06,
  });

  plateMaterialCache.set(key, mat);
  return mat;
}

/**
 * Build a single smooth curved horizontal bar mesh following the front nose contour
 * z(x) = -noseSweep * (x / halfW)^2 (1 draw call instead of segmented boxes).
 */
function createCurvedFrontBarGeo(width, height, depth, noseSweep, halfW, segs = 8) {
  const hh = height * 0.5;
  const hd = depth * 0.5;
  const positions = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = -width * 0.5 + t * width;
    const xn = Math.min(1, Math.abs(x) / halfW);
    const zc = -noseSweep * xn * xn;
    // 4 cross-section corners: top-front, bottom-front, bottom-back, top-back
    positions.push(
      x, hh, zc + hd,
      x, -hh, zc + hd,
      x, -hh, zc - hd,
      x, hh, zc - hd
    );
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    for (let s = 0; s < 4; s++) {
      const sNext = (s + 1) % 4;
      indices.push(a + s, a + sNext, b + sNext, a + s, b + sNext, b + s);
    }
  }
  // Left cap (i = 0) & right cap (i = segs)
  indices.push(0, 3, 2, 0, 2, 1);
  const last = segs * 4;
  indices.push(last, last + 1, last + 2, last, last + 2, last + 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a single merged 5-spoke sporty alloy star geometry (1 draw call per wheel).
 */
const spokeStarCache = new Map();
function getSpokeStarGeo(wheelR, sx, spokeX) {
  const key = `${wheelR.toFixed(3)}_${sx}_${spokeX.toFixed(3)}`;
  if (spokeStarCache.has(key)) return spokeStarCache.get(key);

  const positions = [];
  const indices = [];
  const innerR = wheelR * 0.14;
  const outerR = wheelR * 0.61;
  const halfWIn = 0.022;
  const halfWOut = 0.015;
  const halfT = 0.012;

  for (let sp = 0; sp < 5; sp++) {
    const ang = (sp / 5) * Math.PI * 2;
    const cy = Math.cos(ang);
    const cz = Math.sin(ang);
    // Tangent perpendicular to spoke in YZ plane
    const ty = -cz;
    const tz = cy;

    const base = positions.length / 3;
    const xOut = spokeX + halfT;
    const xIn = spokeX - halfT;
    const pts = [
      [xOut, cy * innerR - ty * halfWIn, cz * innerR - tz * halfWIn],
      [xOut, cy * innerR + ty * halfWIn, cz * innerR + tz * halfWIn],
      [xOut, cy * outerR + ty * halfWOut, cz * outerR + tz * halfWOut],
      [xOut, cy * outerR - ty * halfWOut, cz * outerR - tz * halfWOut],
      [xIn, cy * innerR - ty * halfWIn, cz * innerR - tz * halfWIn],
      [xIn, cy * innerR + ty * halfWIn, cz * innerR + tz * halfWIn],
      [xIn, cy * outerR + ty * halfWOut, cz * outerR + tz * halfWOut],
      [xIn, cy * outerR - ty * halfWOut, cz * outerR - tz * halfWOut],
    ];
    for (const p of pts) positions.push(p[0], p[1], p[2]);

    // +X face, -X face, and 4 side walls
    indices.push(
      base + 0, base + 1, base + 2, base + 0, base + 2, base + 3,
      base + 4, base + 6, base + 5, base + 4, base + 7, base + 6,
      base + 0, base + 4, base + 5, base + 0, base + 5, base + 1,
      base + 1, base + 5, base + 6, base + 1, base + 6, base + 2,
      base + 2, base + 6, base + 7, base + 2, base + 7, base + 3,
      base + 3, base + 7, base + 4, base + 3, base + 4, base + 0
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  spokeStarCache.set(key, geo);
  return geo;
}

/**
 * Shared sculpted rounded-sidewall tire geometry cache per radius.
 */
const tireGeoCache = new Map();
function getRoundedTireGeo(wheelR, width) {
  const key = `${wheelR.toFixed(3)}_${width.toFixed(3)}`;
  if (tireGeoCache.has(key)) return tireGeoCache.get(key);

  const hw = width * 0.5;
  const rimR = wheelR * 0.63;
  // Lathe profile rotated around Y, then rotated Z by PI/2 so axle is along X
  const pts = [
    new THREE.Vector2(rimR, -hw * 0.86),
    new THREE.Vector2(wheelR * 0.84, -hw * 1.00),
    new THREE.Vector2(wheelR * 0.96, -hw * 0.92),
    new THREE.Vector2(wheelR, -hw * 0.68),
    new THREE.Vector2(wheelR, 0),
    new THREE.Vector2(wheelR, hw * 0.68),
    new THREE.Vector2(wheelR * 0.96, hw * 0.92),
    new THREE.Vector2(wheelR * 0.84, hw * 1.00),
    new THREE.Vector2(rimR, hw * 0.86),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.rotateZ(Math.PI * 0.5);
  geo.computeVertexNormals();
  tireGeoCache.set(key, geo);
  return geo;
}

/**
 * Shared sleek aerodynamic shark-fin roof antenna geometry.
 */
let cachedSharkFinGeo = null;
function getSharkFinGeo() {
  if (cachedSharkFinGeo) return cachedSharkFinGeo;
  const s = new THREE.Shape();
  s.moveTo(-0.085, 0.0);
  s.lineTo(0.085, 0.0);
  s.quadraticCurveTo(0.025, 0.028, -0.055, 0.072);
  s.quadraticCurveTo(-0.080, 0.074, -0.082, 0.052);
  s.quadraticCurveTo(-0.072, 0.024, -0.085, 0.0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -0.008);
  geo.rotateY(-Math.PI * 0.5); // 2D +X -> 3D +Z (front)
  geo.computeVertexNormals();
  cachedSharkFinGeo = geo;
  return geo;
}

/**
 * Build a sleek, curved, non-boxy 3D Japanese vehicle body with:
 * - Parametric sculpted monocoque lower body (curved hood crown, fender contours, plan-view aero nose/tail, recessed wheel wells)
 * - Tapered wraparound greenhouse glass & curved painted roof cap
 * - Visible dark A/B/C(/D) window pillar dividers conforming cleanly over the glass
 * - Raised wheel-arch fender flares & 5-spoke alloy wheels with rounded tires
 * - Windshield wiper blades, roof shark-fin antenna, rear hatch/trunk spoiler
 * - Curved front grille with chrome slats & emblem, lower fog-light recesses, sculpted headlights/taillights
 * - Chrome rear exhaust pipe tip & crisp procedural Japanese CanvasTexture license plates
 *
 * Local space: +Z = front, +Y = up, centered at X = 0, wheels touching y = 0 cleanly.
 */
export function buildSculptedVehicleGeometry({
  variant = 'hatchback', // 'hatchback' | 'sedan' | 'keivan'
  paintMat,
  glassMat,
  trimMat,
  chromeMat,
  tireMat,
  headlightMat,
  amberMat,
  taillightMat,
  plateMat,
}) {
  const bodyGroup = new THREE.Group();
  const wheels = [];

  const isKei = variant === 'keivan';
  const isSedan = variant === 'sedan';

  // =========================================================================
  // 1. VARIANT PROPORTIONS & PARAMETRIC AUTOMOTIVE SURFACE DEFINITIONS
  // =========================================================================
  const bodyWidth = isKei ? 1.46 : isSedan ? 1.68 : 1.66;
  const halfW = bodyWidth * 0.5;
  const frontZ = isKei ? 1.72 : isSedan ? 2.14 : 2.06;
  const rearZ = isKei ? -1.68 : isSedan ? -2.10 : -1.98;
  const wheelR = isKei ? 0.265 : 0.295;
  const wheelBaseF = isKei ? 1.08 : isSedan ? 1.28 : 1.24;
  const wheelBaseR = isKei ? -1.06 : isSedan ? -1.26 : -1.22;
  const wheelX = halfW - 0.075;
  const noseSweep = isKei ? 0.105 : isSedan ? 0.165 : 0.155;
  const tailSweep = isKei ? 0.085 : isSedan ? 0.135 : 0.125;

  // Plan-view front & rear surface Z for any lateral x
  function frontNoseZ(x) {
    const xn = Math.min(1, Math.abs(x) / halfW);
    return frontZ - noseSweep * xn * xn;
  }
  function rearTailZ(x) {
    const xn = Math.min(1, Math.abs(x) / halfW);
    return rearZ + tailSweep * xn * xn;
  }

  // Smooth lower-body height, width, hood crown, and fender shoulder functions along Z
  function sampleLowerBody(z) {
    const uFront = smoothstep(frontZ - 0.56, frontZ, z);
    const uRear = smoothstep(rearZ + 0.50, rearZ, z);

    // Ground clearance rises gently at front chin & rear diffuser
    const yBot = (isKei ? 0.26 : 0.24) + uFront * 0.095 + uRear * 0.085;

    // Beltline / hood / trunk top silhouette
    let yTop;
    let hoodCrown = 0.015;
    let fenderRise = 0.012;

    if (isKei) {
      // Short curved nose -> tall beltline -> gently curved rear
      const hoodDrop = smoothstep(1.26, frontZ, z);
      const noseRound = smoothstep(1.50, frontZ, z);
      const rearDrop = smoothstep(-1.54, rearZ, z);
      yTop = 1.04 - hoodDrop * 0.16 - noseRound * 0.16 - rearDrop * 0.08;
      hoodCrown = 0.022 * smoothstep(1.15, 1.48, z) * (1 - noseRound * 0.6) + 0.008;
      fenderRise = 0.022 * gauss(z, wheelBaseF, 0.34) + 0.018 * gauss(z, wheelBaseR, 0.34);
    } else if (isSedan) {
      // Low aerodynamic nose -> sculpted sloping hood -> poised beltline -> defined trunk deck
      const hoodZone = smoothstep(0.88, frontZ, z);
      const noseTip = smoothstep(1.78, frontZ, z);
      const trunkZone = smoothstep(-1.26, rearZ, z);
      const rearTip = smoothstep(-1.86, rearZ, z);
      const beltSlope = lerp(0.95, 0.90, smoothstep(-1.2, 0.95, z));
      yTop =
        beltSlope -
        hoodZone * 0.16 -
        noseTip * 0.18 -
        trunkZone * 0.055 -
        rearTip * 0.12;
      hoodCrown = 0.044 * smoothstep(0.82, 1.35, z) * (1 - smoothstep(1.88, frontZ, z)) + 0.016 * trunkZone;
      fenderRise =
        0.036 * gauss(z, wheelBaseF + 0.04, 0.42) +
        0.030 * gauss(z, wheelBaseR - 0.02, 0.44);
    } else {
      // Sleek wedge hatchback: curved front nose -> dynamic rising beltline -> muscular rear haunch
      const hoodZone = smoothstep(0.84, frontZ, z);
      const noseTip = smoothstep(1.72, frontZ, z);
      const rearTip = smoothstep(-1.74, rearZ, z);
      const beltSlope = lerp(0.99, 0.91, smoothstep(-1.4, 0.90, z));
      yTop = beltSlope - hoodZone * 0.15 - noseTip * 0.18 - rearTip * 0.11;
      hoodCrown = 0.042 * smoothstep(0.78, 1.32, z) * (1 - smoothstep(1.82, frontZ, z)) + 0.012;
      fenderRise =
        0.034 * gauss(z, wheelBaseF + 0.04, 0.40) +
        0.034 * gauss(z, wheelBaseR - 0.02, 0.42);
    }

    // Plan-view width taper at front & rear corners + muscular subtle fender swell over arches
    const archSwell =
      0.018 * gauss(z, wheelBaseF, 0.30) + 0.020 * gauss(z, wheelBaseR, 0.30);
    const noseTaper = 1.0 - (isKei ? 0.13 : 0.19) * uFront * uFront;
    const tailTaper = 1.0 - (isKei ? 0.10 : 0.16) * uRear * uRear;
    const w = halfW * noseTaper * tailTaper + archSwell;

    return { yBot, yTop, w, hoodCrown, fenderRise, uFront, uRear };
  }

  // =========================================================================
  // 2. SCULPTED MONOCOQUE LOWER BODY LOFT (CURVED HOOD, FENDERS & BUMPERS)
  // =========================================================================
  const zStationsRaw = [];
  // Generate dense stations especially across front/rear curves and wheel arches
  const numZ = 26;
  for (let i = 0; i <= numZ; i++) {
    const t = i / numZ;
    // Slight cosine clustering near front & rear bumper corners
    const tc = 0.5 - 0.5 * Math.cos(t * Math.PI);
    const zVal = lerp(rearZ, frontZ, lerp(t, tc, 0.45));
    zStationsRaw.push(zVal);
  }

  // Build 20-point symmetric cross-section ring at each Z station
  const bodyRings = [];
  for (let i = 0; i < zStationsRaw.length; i++) {
    const zBase = zStationsRaw[i];
    const p = sampleLowerBody(zBase);

    // Smoothly pinch cross-section on the very first & last 2 rings for rounded bumper lips
    let endScaleY = 1.0;
    let endScaleW = 1.0;
    if (i === 0 || i === zStationsRaw.length - 1) {
      endScaleY = 0.52;
      endScaleW = 0.72;
    } else if (i === 1 || i === zStationsRaw.length - 2) {
      endScaleY = 0.84;
      endScaleW = 0.91;
    }

    const midY = (p.yBot + p.yTop) * 0.5;
    const halfH = (p.yTop - p.yBot) * 0.5 * endScaleY;
    const yB = midY - halfH;
    const yT = midY + halfH;
    const w = p.w * endScaleW;
    const hCrown = p.hoodCrown * endScaleY;
    const fRise = p.fenderRise * endScaleY;

    // 11 half-profile points from top-center (j=0) down +X flank to bottom-center (j=10)
    const halfPts = [
      [0.0, yT + hCrown], // 0: hood / deck center crown
      [w * 0.30, yT + hCrown * 0.72], // 1: hood contour crease
      [w * 0.56, yT + hCrown * 0.14], // 2: hood-to-fender valley
      [w * 0.78, yT + fRise], // 3: sculpted raised fender crest
      [w * 0.93, yT - 0.048 * endScaleY + fRise * 0.35], // 4: rolled fender shoulder
      [w * 1.00, lerp(yB, yT, 0.72)], // 5: upper beltline flank
      [w * 0.995, lerp(yB, yT, 0.48)], // 6: sculpted convex door skin
      [w * 0.965, lerp(yB, yT, 0.25)], // 7: lower door curve
      [w * 0.88, yB + 0.05 * endScaleY], // 8: rocker sill tuck-in
      [w * 0.66, yB], // 9: underbody edge
      [0.0, yB], // 10: underbody centerline
    ];

    const ring = [];
    for (let j = 0; j < 20; j++) {
      let x, y;
      if (j <= 10) {
        x = halfPts[j][0];
        y = halfPts[j][1];
      } else {
        const mj = 20 - j;
        x = -halfPts[mj][0];
        y = halfPts[mj][1];
      }

      // Plan-view front nose & rear bumper wraparound curvature
      const xn = Math.min(1, Math.abs(x) / halfW);
      let z =
        zBase -
        p.uFront * noseSweep * xn * xn +
        p.uRear * tailSweep * xn * xn;

      // Subtle aerodynamic forward lean on very nose tip & rear tip
      if (i === 0) z -= 0.015;
      if (i === zStationsRaw.length - 1) z += 0.015;

      // Recess lower flank cleanly inside the 4 wheel-arch openings so wheels sit in real pockets
      if (Math.abs(x) > halfW * 0.62 && y < wheelR * 2.08) {
        for (const wz of [wheelBaseF, wheelBaseR]) {
          const dz = z - wz;
          const dy = Math.max(0, y - wheelR * 0.96);
          const dist = Math.sqrt(dz * dz + dy * dy);
          const archOuter = wheelR + 0.088;
          if (dist < archOuter) {
            const k = smoothstep(archOuter, wheelR + 0.01, dist);
            const sx = Math.sign(x);
            x -= sx * 0.145 * k;
          }
        }
      }

      ring.push([x, y, z]);
    }
    bodyRings.push(ring);
  }

  const rearP = sampleLowerBody(rearZ);
  const frontP = sampleLowerBody(frontZ);
  const rearCenter = [0, (rearP.yBot + rearP.yTop) * 0.5, rearZ - 0.024];
  const frontCenter = [0, (frontP.yBot + frontP.yTop) * 0.5, frontZ + 0.024];

  const chassisGeo = buildLoftedGeometry(bodyRings, rearCenter, frontCenter);
  const chassisMesh = new THREE.Mesh(chassisGeo, paintMat);
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  bodyGroup.add(chassisMesh);

  // =========================================================================
  // 3. TAPERED WRAPAROUND GREENHOUSE GLASS + SCULPTED CURVED ROOF CAP
  // =========================================================================
  const cab = isKei
    ? {
        zRearBot: -1.62,
        zRearTop: -1.46,
        zFrontTop: 0.94,
        zFrontBot: 1.32,
        roofPeakY: 1.75,
        roofFrontY: 1.71,
        roofRearY: 1.72,
        tumble: 0.86, // subtle refined taper on Kei tall-wagon
        wScale: 0.90,
      }
    : isSedan
      ? {
          zRearBot: -1.42,
          zRearTop: -0.78,
          zFrontTop: 0.34,
          zFrontBot: 0.98,
          roofPeakY: 1.44,
          roofFrontY: 1.39,
          roofRearY: 1.38,
          tumble: 0.77, // sleek sports-sedan tumblehome
          wScale: 0.89,
        }
      : {
          zRearBot: -1.86,
          zRearTop: -1.42,
          zFrontTop: 0.24,
          zFrontBot: 0.94,
          roofPeakY: 1.47,
          roofFrontY: 1.41,
          roofRearY: 1.38,
          tumble: 0.78, // athletic hatchback tumblehome
          wScale: 0.89,
        };

  // Evaluate greenhouse roof height & beltline height at any z in [zRearBot, zFrontBot]
  function sampleGreenhouse(z) {
    const lb = sampleLowerBody(z);
    const yBot = lb.yTop - 0.035; // tucked slightly inside sculpted shoulder
    const wBot = lb.w * cab.wScale;

    let yRoofEdge;
    let glassRatio; // 0 at windshield/rear base, 1 along roof span
    if (z > cab.zFrontTop) {
      // Raked curved front windshield slope
      const t = Math.max(0, Math.min(1, (cab.zFrontBot - z) / (cab.zFrontBot - cab.zFrontTop)));
      // Gentle convex windshield arch
      const tCurved = Math.pow(t, 0.88);
      yRoofEdge = lerp(yBot + 0.02, cab.roofFrontY, tCurved);
      glassRatio = tCurved;
    } else if (z < cab.zRearTop) {
      // Sloped curved rear window / hatchback tailgate glass
      const t = Math.max(0, Math.min(1, (z - cab.zRearBot) / (cab.zRearTop - cab.zRearBot)));
      const tCurved = Math.pow(t, 0.86);
      yRoofEdge = lerp(yBot + 0.02, cab.roofRearY, tCurved);
      glassRatio = tCurved;
    } else {
      // Smooth arched roofline crown between zRearTop and zFrontTop
      const u = (z - cab.zRearTop) / (cab.zFrontTop - cab.zRearTop);
      const arch = Math.sin(u * Math.PI);
      const baseLine = lerp(cab.roofRearY, cab.roofFrontY, u);
      yRoofEdge = baseLine + (cab.roofPeakY - baseLine) * arch;
      glassRatio = 1.0;
    }

    const wTop = wBot * lerp(0.95, cab.tumble, glassRatio);
    const crown = (isKei ? 0.032 : 0.042) * glassRatio;
    const zSweepF = smoothstep(cab.zFrontTop - 0.15, cab.zFrontBot, z) * (isKei ? 0.075 : 0.115);
    const zSweepR = smoothstep(cab.zRearTop + 0.15, cab.zRearBot, z) * (isKei ? 0.060 : 0.095);

    return { yBot, yRoofEdge, wBot, wTop, crown, glassRatio, zSweepF, zSweepR };
  }

  // Build wraparound dark greenhouse glass loft
  const glassZs = [];
  const numGlassZ = 16;
  for (let i = 0; i <= numGlassZ; i++) {
    glassZs.push(lerp(cab.zRearBot, cab.zFrontBot, i / numGlassZ));
  }

  const glassRings = [];
  for (let i = 0; i < glassZs.length; i++) {
    const zb = glassZs[i];
    const g = sampleGreenhouse(zb);
    const yT = g.yRoofEdge - 0.015; // just under painted roof skin
    const yB = g.yBot;
    const yMid = lerp(yB, yT, 0.52);
    // Outward convex camber on curved side windows
    const wMid = lerp(g.wBot, g.wTop, 0.46) + 0.024 * g.glassRatio;

    const halfPts = [
      [0.0, yT + g.crown * 0.7],
      [g.wTop * 0.52, yT + g.crown * 0.45],
      [g.wTop * 0.96, yT - 0.005],
      [wMid, yMid],
      [g.wBot * 1.01, lerp(yB, yT, 0.14)],
      [g.wBot * 0.96, yB],
      [0.0, yB],
    ];

    const ring = [];
    for (let j = 0; j < 12; j++) {
      let x, y;
      if (j <= 6) {
        x = halfPts[j][0];
        y = halfPts[j][1];
      } else {
        const mj = 12 - j;
        x = -halfPts[mj][0];
        y = halfPts[mj][1];
      }
      const xn = Math.min(1, Math.abs(x) / Math.max(0.1, g.wBot));
      const z = zb - g.zSweepF * xn * xn + g.zSweepR * xn * xn;
      ring.push([x, y, z]);
    }
    glassRings.push(ring);
  }

  const gRear = sampleGreenhouse(cab.zRearBot);
  const gFront = sampleGreenhouse(cab.zFrontBot);
  const glassGeo = buildLoftedGeometry(
    glassRings,
    [0, gRear.yBot + 0.02, cab.zRearBot],
    [0, gFront.yBot + 0.02, cab.zFrontBot]
  );
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  bodyGroup.add(glassMesh);

  // Build sculpted painted roof cap sitting cleanly atop the greenhouse
  const roofRings = [];
  const numRoofZ = 10;
  const roofStart = cab.zRearTop - 0.05;
  const roofEnd = cab.zFrontTop + 0.05;
  for (let i = 0; i <= numRoofZ; i++) {
    const zb = lerp(roofStart, roofEnd, i / numRoofZ);
    const g = sampleGreenhouse(zb);
    const endTaper = i === 0 || i === numRoofZ ? 0.95 : 1.0;
    const rw = (g.wTop + 0.018) * endTaper;
    const yEdge = g.yRoofEdge - 0.008;
    const yCrown = g.yRoofEdge + g.crown + 0.012;
    const yUnder = yEdge - 0.028;

    const halfPts = [
      [0.0, yCrown],
      [rw * 0.45, lerp(yEdge, yCrown, 0.80)],
      [rw * 0.84, lerp(yEdge, yCrown, 0.34)],
      [rw * 1.00, yEdge],
      [rw * 0.92, yUnder],
      [0.0, yUnder],
    ];

    const ring = [];
    for (let j = 0; j < 10; j++) {
      let x, y;
      if (j <= 5) {
        x = halfPts[j][0];
        y = halfPts[j][1];
      } else {
        const mj = 10 - j;
        x = -halfPts[mj][0];
        y = halfPts[mj][1];
      }
      const xn = Math.min(1, Math.abs(x) / Math.max(0.1, rw));
      const z = zb - g.zSweepF * xn * xn + g.zSweepR * xn * xn;
      ring.push([x, y, z]);
    }
    roofRings.push(ring);
  }
  const rStartG = sampleGreenhouse(roofStart);
  const rEndG = sampleGreenhouse(roofEnd);
  const roofGeo = buildLoftedGeometry(
    roofRings,
    [0, rStartG.yRoofEdge + rStartG.crown * 0.3, roofStart - 0.015],
    [0, rEndG.yRoofEdge + rEndG.crown * 0.3, roofEnd + 0.015]
  );
  const roofMesh = new THREE.Mesh(roofGeo, paintMat);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  bodyGroup.add(roofMesh);

  // =========================================================================
  // 4. VISIBLE A / B / C (/ D) DARK WINDOW PILLAR DIVIDERS OVER GLASS
  // =========================================================================
  // Evaluate exact point on the curved side-glass surface at (z, v in [0..1])
  function sampleGlassSidePoint(sx, z, v, outOffset = 0.013) {
    const g = sampleGreenhouse(z);
    const yB = g.yBot + 0.025;
    const yT = g.yRoofEdge - 0.005;
    const y = lerp(yB, yT, v);
    const camber = Math.sin(v * Math.PI) * 0.024 * g.glassRatio;
    const xAbs = lerp(g.wBot * 1.005, g.wTop * 0.975, v) + camber + outOffset;
    const xn = Math.min(1, xAbs / Math.max(0.1, g.wBot));
    const zCurved = z - g.zSweepF * xn * xn + g.zSweepR * xn * xn;
    return new THREE.Vector3(sx * xAbs, y, zCurved);
  }

  // Build a curved ribbon pillar hugging the glass tumblehome with zero z-fighting
  function addCurvedPillar(sx, zBot, zTop, widthBot, widthTop, mat = trimMat, outOffset = 0.014) {
    const segs = 5;
    const thick = 0.016;
    const positions = [];
    const indices = [];

    for (let i = 0; i <= segs; i++) {
      const v = i / segs;
      const zMid = lerp(zBot, zTop, v);
      const halfSpan = lerp(widthBot, widthTop, v) * 0.5;
      const pFront = sampleGlassSidePoint(sx, zMid + halfSpan, v, outOffset);
      const pRear = sampleGlassSidePoint(sx, zMid - halfSpan, v, outOffset);
      const inset = -sx * thick;

      // 4 corners around pillar cross-section: outerRear, outerFront, innerFront, innerRear
      positions.push(
        pRear.x, pRear.y, pRear.z,
        pFront.x, pFront.y, pFront.z,
        pFront.x + inset, pFront.y, pFront.z,
        pRear.x + inset, pRear.y, pRear.z
      );
    }

    for (let i = 0; i < segs; i++) {
      const a = i * 4;
      const b = (i + 1) * 4;
      for (let side = 0; side < 4; side++) {
        const sNext = (side + 1) % 4;
        if (sx > 0) {
          indices.push(a + side, b + side, b + sNext, a + side, b + sNext, a + sNext);
        } else {
          indices.push(a + side, b + sNext, b + side, a + side, a + sNext, b + sNext);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    bodyGroup.add(new THREE.Mesh(geo, mat));
  }

  // Define authentic Japanese pillar placements per variant
  const pillarSpecs = isKei
    ? [
        // A-pillar, B-pillar, C-pillar (sliding door rear), D-pillar (rear quarter)
        { zBot: 1.24, zTop: 0.93, wB: 0.085, wT: 0.072 },
        { zBot: 0.22, zTop: 0.18, wB: 0.088, wT: 0.076 },
        { zBot: -0.68, zTop: -0.71, wB: 0.088, wT: 0.076 },
        { zBot: -1.46, zTop: -1.39, wB: 0.115, wT: 0.095 },
      ]
    : isSedan
      ? [
          // Sleek raked A-pillar, blacked-out B-pillar, sweeping C-pillar
          { zBot: 0.90, zTop: 0.34, wB: 0.085, wT: 0.070 },
          { zBot: -0.16, zTop: -0.22, wB: 0.092, wT: 0.080 },
          { zBot: -1.16, zTop: -0.78, wB: 0.145, wT: 0.110 },
        ]
      : [
          // Cab-forward A-pillar, sporty B-pillar, bold hatchback C-pillar
          { zBot: 0.87, zTop: 0.25, wB: 0.085, wT: 0.070 },
          { zBot: -0.14, zTop: -0.22, wB: 0.090, wT: 0.078 },
          { zBot: -1.24, zTop: -1.04, wB: 0.135, wT: 0.105 },
          { zBot: -1.72, zTop: -1.40, wB: 0.085, wT: 0.072 },
        ];

  for (const sx of [-1, 1]) {
    for (const ps of pillarSpecs) {
      addCurvedPillar(sx, ps.zBot, ps.zTop, ps.wB, ps.wT, trimMat, 0.015);
    }

    // Sleek window beltline trim strip hugging the base of the side glass
    const stripStart = isKei ? -1.44 : isSedan ? -1.14 : -1.56;
    const stripEnd = isKei ? 1.18 : 0.82;
    const stripSegs = 6;
    const beltPts = [];
    for (let i = 0; i <= stripSegs; i++) {
      const z = lerp(stripStart, stripEnd, i / stripSegs);
      beltPts.push(sampleGlassSidePoint(sx, z, 0.02, 0.018));
    }
    const beltCurve = new THREE.CatmullRomCurve3(beltPts);
    const beltGeo = new THREE.TubeGeometry(beltCurve, 10, 0.011, 5, false);
    bodyGroup.add(new THREE.Mesh(beltGeo, chromeMat));
  }

  // =========================================================================
  // 5. WINDSHIELD WIPER BLADES (FRONT TWIN + REAR ON HATCHBACK/KEIVAN)
  // =========================================================================
  {
    // Exact front windshield pitch from cowl to roof header
    const wBaseZ = cab.zFrontBot - 0.04;
    const wTopZ = cab.zFrontTop;
    const gBase = sampleGreenhouse(wBaseZ);
    const gTop = sampleGreenhouse(wTopZ);
    const dz = wBaseZ - wTopZ;
    const dy = gTop.yRoofEdge - (gBase.yBot + 0.05);
    const glassSlopeAngle = Math.atan2(dz, dy); // tilt backward from vertical

    const wiperPivotOffsets = isKei ? [-0.36, 0.08] : [-0.42, 0.06];
    const bladeLen = isKei ? 0.36 : 0.44;
    const armLen = isKei ? 0.24 : 0.30;

    for (let wi = 0; wi < wiperPivotOffsets.length; wi++) {
      const px = wiperPivotOffsets[wi];
      const wGroup = new THREE.Group();
      const xn = Math.abs(px) / halfW;
      const pz = wBaseZ - gBase.zSweepF * xn * xn + 0.015;
      const py = gBase.yBot + 0.068;
      wGroup.position.set(px, py, pz);
      // Lie flush against the raked windshield plane
      wGroup.rotation.x = -glassSlopeAngle;

      // Wiper pivot boss
      const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.02, 8), trimMat);
      boss.rotation.x = Math.PI * 0.5;
      wGroup.add(boss);

      // Articulated wiper arm sweeping gently across +X (Japanese RHD rest angle)
      const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.011, 0.012), trimMat);
      arm.position.set(armLen * 0.48, 0.042, 0.010);
      arm.rotation.z = 0.16;
      wGroup.add(arm);

      // Curved rubber wiper blade
      const blade = new THREE.Mesh(new THREE.BoxGeometry(bladeLen, 0.014, 0.016), trimMat);
      blade.position.set(armLen * 0.88, 0.072, 0.008);
      blade.rotation.z = 0.10;
      wGroup.add(blade);

      bodyGroup.add(wGroup);
    }

    // Compact rear windshield wiper on hatchback and keivan
    if (!isSedan) {
      const rBaseZ = cab.zRearBot + 0.05;
      const rTopZ = cab.zRearTop;
      const grBase = sampleGreenhouse(rBaseZ);
      const grTop = sampleGreenhouse(rTopZ);
      const rSlope = Math.atan2(rTopZ - rBaseZ, grTop.yRoofEdge - (grBase.yBot + 0.04));
      const rWiper = new THREE.Group();
      rWiper.position.set(0.0, grBase.yBot + 0.065, rBaseZ - 0.018);
      rWiper.rotation.x = rSlope;
      const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.014), trimMat);
      rArm.position.set(0.12, 0.015, -0.01);
      rWiper.add(rArm);
      bodyGroup.add(rWiper);
    }
  }

  // =========================================================================
  // 6. ROOF SHARK-FIN ANTENNA & REAR SPOILER / TRUNK LIP
  // =========================================================================
  {
    const finZ = isKei ? cab.zRearTop + 0.24 : isSedan ? cab.zRearTop + 0.20 : cab.zRearTop + 0.26;
    const fg = sampleGreenhouse(finZ);
    const sharkFin = new THREE.Mesh(getSharkFinGeo(), paintMat);
    sharkFin.position.set(0, fg.yRoofEdge + fg.crown + 0.006, finZ);
    bodyGroup.add(sharkFin);

    if (!isSedan && !isKei) {
      // Prominent sculpted roof-edge rear spoiler on hatchback
      const spWidth = (sampleGreenhouse(cab.zRearTop).wTop * 2.0) + 0.02;
      const spShape = new THREE.Shape();
      spShape.moveTo(0.0, 0.0);
      spShape.lineTo(0.24, 0.022);
      spShape.quadraticCurveTo(0.27, 0.042, 0.22, 0.054);
      spShape.quadraticCurveTo(0.10, 0.058, 0.0, 0.036);
      spShape.closePath();

      const spGeo = new THREE.ExtrudeGeometry(spShape, {
        depth: spWidth - 0.06,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.012,
        bevelSegments: 2,
        curveSegments: 6,
      });
      spGeo.translate(0, 0, -(spWidth - 0.06) * 0.5);
      spGeo.rotateY(Math.PI * 0.5); // extends rearward (-Z)
      spGeo.computeVertexNormals();

      const spMesh = new THREE.Mesh(spGeo, paintMat);
      spMesh.position.set(0, cab.roofRearY - 0.005, cab.zRearTop + 0.02);
      spMesh.castShadow = true;
      bodyGroup.add(spMesh);

      // Center high-mount LED brake strip tucked under hatch spoiler
      const chmsl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.018, 0.022), taillightMat);
      chmsl.position.set(0, cab.roofRearY + 0.015, cab.zRearTop - 0.22);
      bodyGroup.add(chmsl);
    } else if (isSedan) {
      // Subtle sculpted trunk-edge ducktail lip spoiler on sedan
      const lipW = sampleLowerBody(-1.92).w * 1.62;
      const lip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.028, lipW, 8),
        paintMat
      );
      lip.rotation.z = Math.PI * 0.5;
      lip.scale.set(1.0, 1.0, 1.6);
      lip.position.set(0, sampleLowerBody(-1.90).yTop + 0.022, -1.91);
      bodyGroup.add(lip);
    } else {
      // Subtle curved rear roof visor lip on Kei van
      const visorW = sampleGreenhouse(cab.zRearTop).wTop * 1.92;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(visorW, 0.035, 0.11), paintMat);
      visor.position.set(0, cab.roofRearY + 0.005, cab.zRearTop - 0.045);
      visor.rotation.x = 0.16;
      bodyGroup.add(visor);
    }
  }

  // =========================================================================
  // 7. UNDERCARRIAGE, RAISED WHEEL-ARCH FENDER FLARES & 5-SPOKE ALLOY WHEELS
  // =========================================================================
  const under = new THREE.Mesh(
    new THREE.BoxGeometry(bodyWidth - 0.28, 0.10, frontZ - rearZ - 0.56),
    trimMat
  );
  under.position.set(0, 0.23, (frontZ + rearZ) * 0.5);
  bodyGroup.add(under);

  // Upper half-arch recessed dark wheel-well liner (strictly above ground y >= 0.22!)
  const archLinerGeo = new THREE.CylinderGeometry(
    wheelR + 0.062,
    wheelR + 0.062,
    0.22,
    12,
    1,
    false,
    -0.06,
    Math.PI + 0.12
  );
  archLinerGeo.rotateZ(Math.PI * 0.5);

  // Sculpted raised curved wheel-arch fender flare lip hugging upper half of each arch
  const flareGeo = new THREE.TorusGeometry(wheelR + 0.076, 0.026, 6, 12, Math.PI * 1.04);
  flareGeo.rotateY(Math.PI * 0.5);
  flareGeo.rotateX(-0.02 * Math.PI);

  const tireWidth = isKei ? 0.185 : 0.21;
  const tireGeo = getRoundedTireGeo(wheelR, tireWidth);
  const rimBarrelGeo = new THREE.CylinderGeometry(wheelR * 0.64, wheelR * 0.64, tireWidth * 0.88, 12);
  rimBarrelGeo.rotateZ(Math.PI * 0.5);
  const rotorBackingGeo = new THREE.CylinderGeometry(wheelR * 0.56, wheelR * 0.56, tireWidth * 0.80, 10);
  rotorBackingGeo.rotateZ(Math.PI * 0.5);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.18, wheelR * 0.18, tireWidth * 0.96, 8);
  hubGeo.rotateZ(Math.PI * 0.5);

  for (const sx of [-1, 1]) {
    const spokeX = sx * (tireWidth * 0.44);
    const spokeStarGeo = getSpokeStarGeo(wheelR, sx, spokeX);

    for (const wz of [wheelBaseF, wheelBaseR]) {
      // Dark recessed upper wheel-well liner
      const archLiner = new THREE.Mesh(archLinerGeo, trimMat);
      archLiner.position.set(sx * (wheelX - 0.06), wheelR + 0.015, wz);
      bodyGroup.add(archLiner);

      // Raised body-colored fender flare arch lip
      const flare = new THREE.Mesh(flareGeo, paintMat);
      flare.scale.set(0.76, 1.0, 1.04);
      flare.position.set(sx * (halfW - 0.004), wheelR + 0.008, wz);
      bodyGroup.add(flare);

      // Articulated wheel group (spins cleanly around X in livingWorld.js)
      const wGroup = new THREE.Group();
      wGroup.position.set(sx * wheelX, wheelR, wz);

      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      wGroup.add(tire);

      const rotor = new THREE.Mesh(rotorBackingGeo, trimMat);
      wGroup.add(rotor);

      const rim = new THREE.Mesh(rimBarrelGeo, chromeMat);
      wGroup.add(rim);

      // Single merged 5-spoke sporty Japanese alloy wheel star
      const spokes = new THREE.Mesh(spokeStarGeo, chromeMat);
      wGroup.add(spokes);

      const hub = new THREE.Mesh(hubGeo, trimMat);
      wGroup.add(hub);

      bodyGroup.add(wGroup);
      wheels.push(wGroup);
    }

    // Sculpted aerodynamic side mirrors on slim angled stalks
    const mZ = isKei ? 1.10 : isSedan ? 0.68 : 0.65;
    const mY = sampleLowerBody(mZ).yTop + 0.055;
    const mX = sampleLowerBody(mZ).w;

    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.020, 0.095, 6), trimMat);
    stalk.position.set(sx * (mX + 0.018), mY - 0.012, mZ);
    stalk.rotation.z = -sx * 0.92;
    bodyGroup.add(stalk);

    const mirrorCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), paintMat);
    mirrorCap.scale.set(1.38, 0.72, 0.92);
    mirrorCap.position.set(sx * (mX + 0.078), mY + 0.015, mZ - 0.01);
    mirrorCap.rotation.y = -sx * 0.16;
    bodyGroup.add(mirrorCap);

    const mirrorBase = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), trimMat);
    mirrorBase.scale.set(1.32, 0.42, 0.88);
    mirrorBase.position.set(sx * (mX + 0.076), mY - 0.008, mZ - 0.012);
    mirrorBase.rotation.y = -sx * 0.16;
    bodyGroup.add(mirrorBase);

    // Sculpted front & rear chrome door handles
    const handleZs = isKei ? [0.46, -0.46] : [0.06, -0.78];
    for (const hz of handleZs) {
      const hSurf = sampleLowerBody(hz);
      const hy = hSurf.yTop - 0.12;
      const hx = hSurf.w + 0.004;

      const cup = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.044, 0.14), trimMat);
      cup.position.set(sx * (hx - 0.004), hy, hz);
      bodyGroup.add(cup);

      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.135, 6), chromeMat);
      grip.rotation.x = Math.PI * 0.5;
      grip.scale.set(1.2, 1.0, 0.85);
      grip.position.set(sx * (hx + 0.010), hy, hz);
      bodyGroup.add(grip);
    }
  }

  // =========================================================================
  // 8. FRONT FASCIA: CURVED GRILLE + CHROME SLATS & EMBLEM + FOG LIGHTS + HEADLIGHTS
  // =========================================================================
  const grilleY = isKei ? 0.59 : isSedan ? 0.53 : 0.55;
  const grilleW = bodyWidth * (isKei ? 0.56 : 0.52);
  const grilleH = isKei ? 0.18 : 0.15;

  // Single-mesh curved horizontal bar helper following front nose contour
  function createCurvedFrontBar(width, height, depth, y, zOffset, mat, segs = 6) {
    const geo = createCurvedFrontBarGeo(width, height, depth, noseSweep, halfW, segs);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, y, frontZ + zOffset);
    return mesh;
  }

  // Dark recessed upper grille opening
  bodyGroup.add(createCurvedFrontBar(grilleW, grilleH, 0.055, grilleY, -0.012, trimMat, 6));

  // Horizontal chrome grille slats (3 crisp sculpted bars)
  for (let si = -1; si <= 1; si++) {
    const sy = grilleY + si * (grilleH * 0.27);
    const sw = grilleW * (si === 1 ? 1.02 : si === 0 ? 0.96 : 0.88);
    bodyGroup.add(createCurvedFrontBar(sw, 0.014, 0.024, sy, 0.012, chromeMat, 6));
  }

  // Sleek upper chrome grille wing connecting headlights
  bodyGroup.add(
    createCurvedFrontBar(grilleW * 1.18, 0.022, 0.028, grilleY + grilleH * 0.52, 0.010, chromeMat, 8)
  );

  // Centered Chrome Front Emblem (oval chrome badge ring + inner bar)
  {
    const embZ = frontZ + 0.026;
    const embRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.009, 6, 14), chromeMat);
    embRing.scale.set(1.28, 0.86, 0.75);
    embRing.position.set(0, grilleY + 0.015, embZ);
    bodyGroup.add(embRing);

    const embBar = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.014, 0.014), chromeMat);
    embBar.position.set(0, grilleY + 0.015, embZ);
    bodyGroup.add(embBar);
  }

  // Lower bumper air intake dam + horizontal louver
  const intakeY = isKei ? 0.36 : 0.33;
  bodyGroup.add(createCurvedFrontBar(bodyWidth * 0.50, 0.11, 0.05, intakeY, -0.014, trimMat, 6));
  bodyGroup.add(createCurvedFrontBar(bodyWidth * 0.46, 0.012, 0.022, intakeY, 0.008, trimMat, 6));

  // Front Lower Fog-Light Recesses + Chrome Bezel Rings + Lenses + Sculpted Headlights
  const headLightOffsets = [];
  const hlY = isKei ? 0.72 : isSedan ? 0.62 : 0.65;
  const hlX = bodyWidth * 0.36;
  const fogX = bodyWidth * 0.36;
  const fogY = isKei ? 0.37 : 0.35;

  for (const sx of [-1, 1]) {
    // 1) Lower bumper fog-light recessed housing + chrome ring + glowing fog lens
    const fz = frontNoseZ(sx * fogX);
    const fYaw = sx * Math.atan2((2 * noseSweep * fogX) / (halfW * halfW), 1);

    const fogGroup = new THREE.Group();
    fogGroup.position.set(sx * fogX, fogY, fz - 0.008);
    fogGroup.rotation.y = fYaw;

    // Angled dark fog-light bezel recess
    const fogRecess = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.095, 0.045), trimMat);
    fogGroup.add(fogRecess);

    // Chrome circular fog bezel ring
    const fogBezel = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 6, 12), chromeMat);
    fogBezel.position.set(sx * 0.02, 0, 0.022);
    fogGroup.add(fogBezel);

    // Recessed fog lens
    const fogLens = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.016, 10), headlightMat);
    fogLens.rotation.x = Math.PI * 0.5;
    fogLens.position.set(sx * 0.02, 0, 0.018);
    fogGroup.add(fogLens);

    bodyGroup.add(fogGroup);

    // 2) Sleek sculpted wraparound multi-element headlight cluster
    const hz = frontNoseZ(sx * hlX);
    const hYaw = sx * Math.atan2((2 * noseSweep * hlX) / (halfW * halfW), 1);

    const hlGroup = new THREE.Group();
    hlGroup.position.set(sx * hlX, hlY, hz - 0.025);
    hlGroup.rotation.y = hYaw;

    // Dark smoked inner headlamp bezel
    const hlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.115, 0.075), trimMat);
    hlGroup.add(hlHousing);

    // Glowing main LED/halogen lens contoured slightly swept-back
    const hlLens = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.082, 0.042), headlightMat);
    hlLens.position.set(-sx * 0.01, 0.004, 0.024);
    hlGroup.add(hlLens);

    // Crisp lower LED daytime-running-light accent strip
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.016, 0.032), headlightMat);
    drl.position.set(0, -0.042, 0.028);
    hlGroup.add(drl);

    // Wraparound amber turn-signal corner marker
    if (amberMat) {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.068, 0.055), amberMat);
      marker.position.set(sx * 0.145, 0.005, -0.002);
      marker.rotation.y = sx * 0.28;
      hlGroup.add(marker);
    }

    bodyGroup.add(hlGroup);
    headLightOffsets.push(new THREE.Vector3(sx * hlX, hlY, hz + 0.035));

    // 3) Sculpted wraparound red LED rear taillight cluster
    const tz = rearTailZ(sx * hlX);
    const tYaw = -sx * Math.atan2((2 * tailSweep * hlX) / (halfW * halfW), 1);
    const tY = isKei ? 0.72 : isSedan ? 0.76 : 0.78;

    const tlGroup = new THREE.Group();
    tlGroup.position.set(sx * hlX, tY, tz + 0.022);
    tlGroup.rotation.y = tYaw;

    const tlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.125, 0.062), trimMat);
    tlGroup.add(tlHousing);

    const tlBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.092, 0.040), taillightMat);
    tlBar.position.set(0, 0.006, -0.018);
    tlGroup.add(tlBar);

    // Crisp clear/chrome reverse-lamp accent insert
    const revLens = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.030, 0.042), chromeMat);
    revLens.position.set(-sx * 0.08, -0.026, -0.020);
    tlGroup.add(revLens);

    bodyGroup.add(tlGroup);
  }

  // =========================================================================
  // 9. REAR DETAILS: CHROME GARNISH, EMBLEM, EXHAUST PIPE TIP & LICENSE PLATES
  // =========================================================================
  // Rear chrome trunk garnish bar + center chrome emblem
  {
    const rGarY = isKei ? 0.66 : isSedan ? 0.74 : 0.72;
    const rGarZ = rearZ - 0.012;
    const rGarnish = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.022, 0.024), chromeMat);
    rGarnish.position.set(0, rGarY, rGarZ);
    bodyGroup.add(rGarnish);

    const rEmb = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.008, 6, 12), chromeMat);
    rEmb.scale.set(1.25, 0.88, 0.75);
    rEmb.position.set(0, rGarY + 0.055, rGarZ - 0.004);
    bodyGroup.add(rEmb);
  }

  // Rear lower diffuser trim + polished chrome exhaust pipe tip (right side, hollow bore)
  {
    const diffY = 0.29;
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.62, 0.085, 0.055), trimMat);
    diffuser.position.set(0, diffY, rearZ + 0.035);
    bodyGroup.add(diffuser);

    const exX = -bodyWidth * 0.27;
    const exZ = rearTailZ(exX) + 0.02;
    const exGroup = new THREE.Group();
    exGroup.position.set(exX, 0.245, exZ);

    const pipeOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.036, 0.16, 10),
      chromeMat
    );
    pipeOuter.rotation.x = Math.PI * 0.5;
    exGroup.add(pipeOuter);

    const pipeBore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.03, 10),
      trimMat
    );
    pipeBore.rotation.x = Math.PI * 0.5;
    pipeBore.position.z = -0.072;
    exGroup.add(pipeBore);

    bodyGroup.add(exGroup);
  }

  // Crisp procedural Japanese License Plates (green on white for compact/sedan, black on yellow for keivan)
  {
    const jpPlateMat = getJapanesePlateMaterial(variant, plateMat);
    const plateHolderGeo = new THREE.BoxGeometry(0.344, 0.178, 0.018);
    const plateFaceGeo = new THREE.PlaneGeometry(0.33, 0.165);

    // Front license plate
    const fPlateGroup = new THREE.Group();
    fPlateGroup.position.set(0, isKei ? 0.42 : 0.40, frontZ + 0.024);
    fPlateGroup.add(new THREE.Mesh(plateHolderGeo, trimMat));
    const fFace = new THREE.Mesh(plateFaceGeo, jpPlateMat);
    fFace.position.z = 0.0105;
    fPlateGroup.add(fFace);
    bodyGroup.add(fPlateGroup);

    // Rear license plate (rotated PI so Japanese kanji/numbers read correctly from behind!)
    const rPlateGroup = new THREE.Group();
    rPlateGroup.position.set(0, isKei ? 0.53 : isSedan ? 0.58 : 0.55, rearZ - 0.020);
    rPlateGroup.rotation.y = Math.PI;
    rPlateGroup.add(new THREE.Mesh(plateHolderGeo, trimMat));
    const rFace = new THREE.Mesh(plateFaceGeo, jpPlateMat);
    rFace.position.z = 0.0105;
    rPlateGroup.add(rFace);
    bodyGroup.add(rPlateGroup);
  }

  // Merge static car chassis/trim/chrome/glass/lights/plates by material while keeping spinning wheels independent!
  for (let i = 0; i < wheels.length; i++) {
    wheels[i].userData.noMerge = true;
    wheels[i].userData.batchInternally = true;
  }
  batchStaticGroup(bodyGroup, { chunkSize: 0 });

  return { bodyGroup, wheels, headLightOffsets, frontZ, rearZ };
}
