import * as THREE from 'three';
import {
  CROSS_SOUTH_Z,
  CROSS_NORTH_Z,
  WEST_LANE_X,
  EAST_AVE_X,
  BRIDGE_X,
  getTownGroundHeight,
} from '../../townMap.js';
import {
  getRoadHeight,
  roadToWorld,
  ROAD_HALF_WIDTH,
  createRng,
} from '../../roadPath.js';

// =============================================================================
// PROCEDURAL CANVAS TEXTURES (Worn Road Paint, Grates, Tenji, Bike Lane, Petals)
// =============================================================================

function applyRoadWear(ctx, w, h, rng, speckleCount = 700, crackCount = 6) {
  // Subtle rubber tire-track grime along longitudinal wheel bands
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (const bandX of [w * 0.28, w * 0.72]) {
    const grad = ctx.createLinearGradient(bandX - w * 0.14, 0, bandX + w * 0.14, 0);
    grad.addColorStop(0, 'rgba(20,23,28,0)');
    grad.addColorStop(0.5, 'rgba(20,23,28,0.20)');
    grad.addColorStop(1, 'rgba(20,23,28,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(bandX - w * 0.14, 0, w * 0.28, h);
  }
  ctx.restore();

  // Asphalt aggregate chipping & worn thermo-plastic paint speckles
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < speckleCount; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const inTrack =
      Math.abs(x - w * 0.28) < w * 0.11 || Math.abs(x - w * 0.72) < w * 0.11;
    const alpha = (inTrack ? 0.22 : 0.08) + rng() * (inTrack ? 0.45 : 0.26);
    const rw = 1.5 + rng() * (inTrack ? 5.5 : 3.5);
    const rh = 1.5 + rng() * (inTrack ? 7.5 : 4.5);
    ctx.fillStyle = `rgba(0,0,0,${alpha.toFixed(2)})`;
    ctx.fillRect(x, y, rw, rh);
  }

  // Hairline asphalt weathering cracks cutting across paint
  ctx.strokeStyle = 'rgba(0,0,0,0.48)';
  for (let c = 0; c < crackCount; c++) {
    ctx.lineWidth = 1.2 + rng() * 1.4;
    ctx.beginPath();
    let cx = rng() * w;
    let cy = rng() * h;
    ctx.moveTo(cx, cy);
    const segs = 4 + Math.floor(rng() * 5);
    for (let s = 0; s < segs; s++) {
      cx += (rng() - 0.5) * w * 0.22;
      cy += (rng() - 0.5) * h * 0.16;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Authentic Japanese red-triangle + white "止まれ" (STOP) road stencil texture.
 * Top of canvas points forward toward the stop line / crosswalk.
 */
function createTomareStencilTexture(rng) {
  const W = 512;
  const H = 768;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // 1. Iconic Japanese inverted red warning triangle (▽) with crisp white border
  const topY = 44;
  const apexY = 398;
  const leftX = 56;
  const rightX = W - 56;
  const midX = W * 0.5;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Outer white thermo-plastic border
  ctx.beginPath();
  ctx.moveTo(leftX, topY);
  ctx.lineTo(rightX, topY);
  ctx.lineTo(midX, apexY);
  ctx.closePath();
  ctx.fillStyle = '#dde1e8';
  ctx.fill();
  ctx.lineWidth = 26;
  ctx.strokeStyle = '#dde1e8';
  ctx.stroke();

  // Inner red STOP triangle fill (classic weathered Japanese traffic crimson)
  const rGrad = ctx.createLinearGradient(0, topY, 0, apexY);
  rGrad.addColorStop(0, '#c02b24');
  rGrad.addColorStop(0.55, '#ad231d');
  rGrad.addColorStop(1, '#981e19');
  ctx.beginPath();
  ctx.moveTo(leftX + 26, topY + 18);
  ctx.lineTo(rightX - 26, topY + 18);
  ctx.lineTo(midX, apexY - 28);
  ctx.closePath();
  ctx.fillStyle = rGrad;
  ctx.fill();

  // Crisp white "止まれ" inside the upper band of the red triangle
  ctx.fillStyle = '#e7ebf0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 84px "Yu Gothic", "Hiragino Kaku Gothic ProN", "Meiryo", sans-serif';
  ctx.fillText('止まれ', midX, topY + 118);
  ctx.restore();

  // 2. Bold elongated Japanese white road-paint "止まれ" directly beneath triangle
  // (elongated vertically along driving direction for clear foreshortened readability!)
  ctx.save();
  ctx.translate(midX, 586);
  ctx.scale(0.96, 1.48);
  ctx.fillStyle = '#dfe3ea';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 132px "Yu Gothic", "Hiragino Kaku Gothic ProN", "Meiryo", sans-serif';
  ctx.fillText('止まれ', 0, 0);
  ctx.restore();

  // Weathering: tire wear tracks, chipped asphalt aggregate & hairline cracks
  applyRoadWear(ctx, W, H, rng, 950, 8);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Recessed galvanized steel storm drain grate (細目グレーチング) with crisp alpha slots.
 */
function createStormDrainGrateTexture(rng) {
  const W = 256;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // Outer galvanized steel frame
  ctx.fillStyle = '#757f89';
  ctx.fillRect(0, 0, W, H);

  // Inner metallic highlight bevel
  ctx.strokeStyle = '#9aa4ae';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  // Center spine bar
  ctx.fillStyle = '#68717b';
  ctx.fillRect(0, H * 0.5 - 5, W, 10);

  // Cut out crisp longitudinal drainage slots (2 rows x 12 columns)
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const cols = 12;
  const marginX = 16;
  const innerW = W - marginX * 2;
  const cellW = innerW / cols;
  const slotW = cellW * 0.54;

  for (let col = 0; col < cols; col++) {
    const sx = marginX + col * cellW + (cellW - slotW) * 0.5;
    // Upper row slots
    ctx.fillRect(sx, 14, slotW, H * 0.5 - 22);
    // Lower row slots
    ctx.fillRect(sx, H * 0.5 + 8, slotW, H * 0.5 - 22);
  }
  ctx.restore();

  // Subtle cross-bar anti-slip ridges & galvanized metal patina
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.strokeStyle = 'rgba(215, 224, 232, 0.28)';
  ctx.lineWidth = 2;
  for (let y = 26; y < H - 20; y += 18) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(W - 10, y);
    ctx.stroke();
  }
  // Damp rust/grime speckles near frame edges
  for (let i = 0; i < 160; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const isRust = rng() < 0.35;
    ctx.fillStyle = isRust
      ? `rgba(92, 58, 36, ${(0.12 + rng() * 0.25).toFixed(2)})`
      : `rgba(26, 30, 36, ${(0.10 + rng() * 0.24).toFixed(2)})`;
    ctx.fillRect(x, y, 2 + rng() * 6, 2 + rng() * 4);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Authentic Japanese yellow tactile Braille paving (tenji burokku):
 * - 'dots': Warning pad (警告ブロック) 5x5 raised blister domes
 * - 'bars': Guidance strip (誘導ブロック) 4 parallel raised directional ribs
 */
function createTenjiPavingTexture(mode, rng) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  // Authentic safety-yellow tactile concrete base
  ctx.fillStyle = '#c99f22';
  ctx.fillRect(0, 0, S, S);

  // Subtle wet aggregate mottling
  for (let i = 0; i < 480; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const dark = rng() < 0.55;
    ctx.fillStyle = dark ? 'rgba(65,48,10,0.09)' : 'rgba(250,224,120,0.08)';
    ctx.fillRect(x, y, 2 + rng() * 5, 2 + rng() * 5);
  }

  // Tile perimeter bevel & dark recessed grout seam
  ctx.strokeStyle = 'rgba(42, 34, 12, 0.55)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, S - 6, S - 6);
  ctx.strokeStyle = 'rgba(246, 214, 96, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(7, 7, S - 14, S - 14);

  if (mode === 'dots') {
    // 5x5 raised Braille warning blisters
    for (let r = 0; r < 5; r++) {
      for (let col = 0; col < 5; col++) {
        const cx = 32 + col * 48;
        const cy = 32 + r * 48;
        // Drop shadow
        ctx.fillStyle = 'rgba(62, 46, 8, 0.62)';
        ctx.beginPath();
        ctx.arc(cx + 3, cy + 3.5, 13.5, 0, Math.PI * 2);
        ctx.fill();
        // Raised dome body
        const dg = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 13);
        dg.addColorStop(0, '#f5d252');
        dg.addColorStop(0.65, '#ddb12c');
        dg.addColorStop(1, '#9e7a16');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(cx, cy, 12.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // 4 parallel raised directional guidance ribs running along X (u axis)
    const barPositions = [38, 98, 158, 218];
    for (const by of barPositions) {
      // Shadow underside
      ctx.fillStyle = 'rgba(64, 48, 8, 0.58)';
      ctx.fillRect(14, by - 9, S - 28, 23);
      // Raised bar gradient
      const bg = ctx.createLinearGradient(0, by - 12, 0, by + 11);
      bg.addColorStop(0, '#f4d154');
      bg.addColorStop(0.55, '#dfb32c');
      bg.addColorStop(1, '#987414');
      ctx.fillStyle = bg;
      ctx.fillRect(14, by - 11, S - 28, 20);
      // Crisp bevel specular line
      ctx.fillStyle = 'rgba(255, 240, 168, 0.48)';
      ctx.fillRect(16, by - 10, S - 32, 3);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Authentic Japanese Bicycle Lane Navigation Mark (自転車ナビマーク):
 * Traffic-blue painted directional arrow patch + white bicycle pictogram & chevron.
 * Top of canvas points forward in cycling direction (-Z at rotY = 0).
 */
function createBikeLaneMarkingTexture(rng) {
  const W = 256;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // Classic Japanese traffic-blue chevron-tipped lane patch
  ctx.save();
  ctx.fillStyle = '#1e62a8';
  ctx.beginPath();
  ctx.moveTo(W * 0.5, 18);
  ctx.lineTo(W - 24, 132);
  ctx.lineTo(W - 24, H - 22);
  ctx.lineTo(24, H - 22);
  ctx.lineTo(24, 132);
  ctx.closePath();
  ctx.fill();

  // Crisp inner white border line
  ctx.strokeStyle = 'rgba(232, 238, 246, 0.85)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(W * 0.5, 32);
  ctx.lineTo(W - 36, 138);
  ctx.lineTo(W - 36, H - 34);
  ctx.lineTo(36, H - 34);
  ctx.lineTo(36, 138);
  ctx.closePath();
  ctx.stroke();

  // Upper bold white directional chevron (▲)
  ctx.strokeStyle = '#e6ecf4';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 198);
  ctx.lineTo(W * 0.5, 102);
  ctx.lineTo(W - 64, 198);
  ctx.stroke();

  // Japanese road-stencil white bicycle pictogram (clean geometric side profile)
  const bx = W * 0.5;
  const wheelY = 398;
  const wheelR = 34;
  const rearX = bx - 50;
  const frontX = bx + 50;
  const crankX = bx - 4;
  const crankY = wheelY + 2;
  const seatX = bx - 22;
  const seatY = 318;
  const headX = bx + 34;
  const headY = 314;

  ctx.strokeStyle = '#e6ecf4';
  ctx.lineWidth = 10;
  // Wheels
  ctx.beginPath();
  ctx.arc(rearX, wheelY, wheelR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(frontX, wheelY, wheelR, 0, Math.PI * 2);
  ctx.stroke();

  // Diamond bicycle frame
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(rearX, wheelY);
  ctx.lineTo(crankX, crankY);
  ctx.lineTo(headX, headY + 12);
  ctx.lineTo(seatX, seatY + 10);
  ctx.closePath();
  ctx.stroke();

  // Seat tube + fork + handlebars
  ctx.beginPath();
  ctx.moveTo(crankX, crankY);
  ctx.lineTo(seatX - 4, seatY - 6);
  ctx.moveTo(seatX - 20, seatY - 6);
  ctx.lineTo(seatX + 12, seatY - 6); // saddle
  ctx.moveTo(frontX, wheelY);
  ctx.lineTo(headX, headY - 12);
  ctx.lineTo(headX + 16, headY - 18); // handlebar curve
  ctx.stroke();
  ctx.restore();

  applyRoadWear(ctx, W, H, rng, 460, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Delicate notched pink sakura petal texture (wet post-rain cherry blossom petal).
 */
function createSakuraPetalTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(64, 114);
  ctx.bezierCurveTo(22, 96, 12, 46, 36, 18);
  ctx.bezierCurveTo(46, 8, 58, 16, 64, 30); // Iconic sakura tip notch!
  ctx.bezierCurveTo(70, 16, 82, 8, 92, 18);
  ctx.bezierCurveTo(116, 46, 106, 96, 64, 114);
  ctx.closePath();

  const g = ctx.createLinearGradient(64, 114, 64, 14);
  g.addColorStop(0, '#d87696');
  g.addColorStop(0.35, '#f2a9c2');
  g.addColorStop(0.8, '#fdd8e6');
  g.addColorStop(1, '#fff0f6');
  ctx.fillStyle = g;
  ctx.fill();

  // Delicate center vein tint
  ctx.strokeStyle = 'rgba(204, 106, 140, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 108);
  ctx.lineTo(64, 38);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Wet fallen autumn/broadleaf leaf texture (neutral light base tinted per instance).
 */
function createWetLeafTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  ctx.save();
  // Stem
  ctx.strokeStyle = '#9c9288';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 118);
  ctx.lineTo(64, 98);
  ctx.stroke();

  // Organic 3-lobed Japanese maple / wet broadleaf silhouette
  ctx.beginPath();
  ctx.moveTo(64, 100);
  ctx.bezierCurveTo(32, 98, 14, 72, 22, 52);
  ctx.bezierCurveTo(34, 58, 42, 54, 44, 44);
  ctx.bezierCurveTo(40, 26, 52, 12, 64, 8);
  ctx.bezierCurveTo(76, 12, 88, 26, 84, 44);
  ctx.bezierCurveTo(86, 54, 94, 58, 106, 52);
  ctx.bezierCurveTo(114, 72, 96, 98, 64, 100);
  ctx.closePath();

  const g = ctx.createLinearGradient(64, 102, 64, 10);
  g.addColorStop(0, '#b8aea2');
  g.addColorStop(0.55, '#dcd4ca');
  g.addColorStop(1, '#ede7df');
  ctx.fillStyle = g;
  ctx.fill();

  // Subtle leaf veins
  ctx.strokeStyle = 'rgba(70, 58, 48, 0.42)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(64, 98);
  ctx.lineTo(64, 18);
  ctx.moveTo(64, 72);
  ctx.lineTo(34, 60);
  ctx.moveTo(64, 72);
  ctx.lineTo(94, 60);
  ctx.moveTo(64, 48);
  ctx.lineTo(48, 34);
  ctx.moveTo(64, 48);
  ctx.lineTo(80, 34);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Subtle worn white stop-bar texture matching townDistrict stop lines.
 */
function createStopBarTexture(rng) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d4d9e0';
  ctx.fillRect(0, 0, 64, 256);
  applyRoadWear(ctx, 64, 256, rng, 220, 3);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Authentic Japanese white elongated ◇ diamond road marking ("横断歩道あり" — crosswalk ahead).
 */
function createCrosswalkDiamondTexture(rng) {
  const W = 256;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  ctx.save();
  ctx.strokeStyle = '#dde2ea';
  ctx.lineWidth = 30;
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(W * 0.5, 28);
  ctx.lineTo(W - 36, H * 0.5);
  ctx.lineTo(W * 0.5, H - 28);
  ctx.lineTo(36, H * 0.5);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  applyRoadWear(ctx, W, H, rng, 340, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// =============================================================================
// GEOMETRY HELPERS
// =============================================================================

/**
 * Create a curved-alley-conforming decal plane so road markings on the crowned
 * main rain alley follow getRoadHeight(lat) without floating or clipping.
 */
function createAlleyConformingPlane(sCenter, latCenter, width, length, yLift = 0.008) {
  const segW = 6;
  const segL = 8;
  const geo = new THREE.PlaneGeometry(width, length, segW, segL);
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    // local -Z points +s (forward down the alley), local +X points +lat
    const s = sCenter - lz;
    const lat = latCenter + lx;
    const wp = roadToWorld(s, lat, getRoadHeight(lat) + yLift);
    pos.setXYZ(i, wp.x, THREE.MathUtils.clamp(wp.y, 0.025, 0.095), wp.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a BoxGeometry whose top/bottom UVs tile at world scale `tileStep` so
 * all tenji strips & pads share a single Material instance for optimal static batching!
 */
function createTiledTenjiBoxGeometry(lenX, heightY, widthZ, tileStep = 0.34) {
  const geo = new THREE.BoxGeometry(lenX, heightY, widthZ);
  const repX = Math.max(1, Math.round(lenX / tileStep));
  const repZ = Math.max(1, Math.round(widthZ / tileStep));
  const uv = geo.attributes.uv;
  const norm = geo.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.5) {
      // Top & bottom faces: u along X, v along Z
      uv.setXY(i, uv.getX(i) * repX, uv.getY(i) * repZ);
    } else {
      // Thin edge bevel faces
      uv.setXY(i, uv.getX(i) * repX, uv.getY(i) * 0.15);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

// =============================================================================
// MAIN EXPORT: createRoadDetails(textures, rng)
// =============================================================================

export function createRoadDetails(textures = {}, rng = createRng(5419)) {
  const roadGroup = new THREE.Group();
  roadGroup.name = 'roadDetailsSurface';

  const staticGroup = new THREE.Group();
  staticGroup.name = 'roadDetailsStatic';

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // ===========================================================================
  // 1. AUTHENTIC JAPANESE RED-TRIANGLE / WHITE "止まれ" (STOP) ROAD STENCILS
  // ===========================================================================
  const tomareTex = createTomareStencilTexture(rng);
  const tomareMat = new THREE.MeshStandardMaterial({
    map: tomareTex,
    transparent: true,
    alphaTest: 0.08,
    depthWrite: false,
    roughness: 0.48,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  const stopBarTex = createStopBarTexture(rng);
  const stopBarMat = new THREE.MeshStandardMaterial({
    map: stopBarTex,
    transparent: true,
    alphaTest: 0.08,
    depthWrite: false,
    roughness: 0.52,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  const tomareFlatGeo = new THREE.PlaneGeometry(1.75, 2.55);
  tomareFlatGeo.rotateX(-Math.PI * 0.5);

  // Major Shotengai, East Avenue & Canal Boulevard crosswalk approaches
  // rotY convention: 0 = Northbound (-Z), PI = Southbound (+Z), -PI/2 = Eastbound (+X), +PI/2 = Westbound (-X)
  const tomarePlacements = [
    // Shotengai Eastbound ahead of Main Alley west crosswalk stop line (-5.4, -19.6)
    { x: -7.9, z: CROSS_SOUTH_Z + 1.4, rotY: -Math.PI * 0.5, scale: 1.0 },
    // Shotengai Westbound ahead of Main Alley east crosswalk stop line (5.8, -22.4)
    { x: 8.3, z: CROSS_SOUTH_Z - 1.4, rotY: Math.PI * 0.5, scale: 1.0 },
    // Shotengai Eastbound ahead of East Avenue crosswalk stop line (33.2, -19.6)
    { x: 30.6, z: CROSS_SOUTH_Z + 1.4, rotY: -Math.PI * 0.5, scale: 1.0 },
    // Shotengai Westbound approaching West Backstreet
    { x: -31.8, z: CROSS_SOUTH_Z - 1.4, rotY: Math.PI * 0.5, scale: 0.94 },
    // East Avenue Southbound ahead of Shotengai north crosswalk stop line (38.4, -27.0)
    { x: EAST_AVE_X - 1.65, z: CROSS_SOUTH_Z - 8.5, rotY: Math.PI, scale: 1.04 },
    // East Avenue Northbound approaching Shotengai intersection
    { x: EAST_AVE_X + 1.65, z: CROSS_SOUTH_Z + 7.4, rotY: 0, scale: 1.04 },
    // Canal Boulevard Eastbound approaching East Avenue
    { x: 33.0, z: CROSS_NORTH_Z + 1.5, rotY: -Math.PI * 0.5, scale: 0.98 },
  ];

  const tomareInst = new THREE.InstancedMesh(
    tomareFlatGeo,
    tomareMat,
    tomarePlacements.length
  );
  tomareInst.name = 'tomareRoadStencils';
  tomareInst.receiveShadow = true;

  for (let i = 0; i < tomarePlacements.length; i++) {
    const tp = tomarePlacements[i];
    dummy.position.set(tp.x, 0.033, tp.z);
    dummy.rotation.set(0, tp.rotY, 0);
    dummy.scale.set(tp.scale, 1, tp.scale);
    dummy.updateMatrix();
    tomareInst.setMatrixAt(i, dummy.matrix);
  }
  tomareInst.instanceMatrix.needsUpdate = true;
  roadGroup.add(tomareInst);

  // Main Rain Alley Northbound approach to Shotengai crosswalk (conforms smoothly to alley crown!)
  const alleyTomareGeo = createAlleyConformingPlane(13.6, 0.0, 1.56, 2.30, 0.008);
  const alleyTomareMesh = new THREE.Mesh(alleyTomareGeo, tomareMat);
  alleyTomareMesh.receiveShadow = true;
  roadGroup.add(alleyTomareMesh);

  // Matching worn white stop bars for approaches that didn't already have one in townDistrict
  const alleyStopGeo = createAlleyConformingPlane(15.65, 0.0, 2.85, 0.30, 0.007);
  const alleyStopMesh = new THREE.Mesh(alleyStopGeo, stopBarMat);
  alleyStopMesh.receiveShadow = true;
  roadGroup.add(alleyStopMesh);

  const extraStopBarGeo = new THREE.PlaneGeometry(0.32, 2.7);
  extraStopBarGeo.rotateX(-Math.PI * 0.5);
  const extraStopBars = [
    [EAST_AVE_X + 1.65, CROSS_SOUTH_Z + 5.0, Math.PI * 0.5],
    [35.4, CROSS_NORTH_Z + 1.5, 0],
    [-34.2, CROSS_SOUTH_Z - 1.4, 0],
  ];
  const stopBarInst = new THREE.InstancedMesh(
    extraStopBarGeo,
    stopBarMat,
    extraStopBars.length
  );
  stopBarInst.name = 'extraStopBars';
  stopBarInst.receiveShadow = true;
  for (let i = 0; i < extraStopBars.length; i++) {
    const [sx, sz, rotY] = extraStopBars[i];
    dummy.position.set(sx, 0.032, sz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    stopBarInst.setMatrixAt(i, dummy.matrix);
  }
  stopBarInst.instanceMatrix.needsUpdate = true;
  roadGroup.add(stopBarInst);

  // Authentic Japanese white ◇ advance crosswalk warning diamonds (横断歩道あり)
  const diamondTex = createCrosswalkDiamondTexture(rng);
  const diamondMat = new THREE.MeshStandardMaterial({
    map: diamondTex,
    transparent: true,
    alphaTest: 0.08,
    depthWrite: false,
    roughness: 0.50,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const diamondGeo = new THREE.PlaneGeometry(1.15, 2.55);
  diamondGeo.rotateX(-Math.PI * 0.5);
  const diamondPlacements = [
    // Shotengai Eastbound & Westbound approaches (strictly clear of manholes!)
    { x: -13.5, z: CROSS_SOUTH_Z + 1.4, rotY: -Math.PI * 0.5 },
    { x: 14.5, z: CROSS_SOUTH_Z - 1.4, rotY: Math.PI * 0.5 },
    { x: 24.5, z: CROSS_SOUTH_Z + 1.4, rotY: -Math.PI * 0.5 },
    { x: -24.5, z: CROSS_SOUTH_Z - 1.4, rotY: Math.PI * 0.5 },
    // East Avenue Southbound & Northbound crosswalk approaches
    { x: EAST_AVE_X - 1.45, z: -36.5, rotY: Math.PI },
    { x: EAST_AVE_X + 1.45, z: -8.5, rotY: 0 },
    // Canal Boulevard approaches
    { x: 24.0, z: CROSS_NORTH_Z + 1.5, rotY: -Math.PI * 0.5 },
    { x: -2.0, z: CROSS_NORTH_Z - 1.5, rotY: Math.PI * 0.5 },
  ];
  const diamondInst = new THREE.InstancedMesh(
    diamondGeo,
    diamondMat,
    diamondPlacements.length
  );
  diamondInst.name = 'crosswalkAdvanceDiamonds';
  diamondInst.receiveShadow = true;
  for (let i = 0; i < diamondPlacements.length; i++) {
    const dp = diamondPlacements[i];
    dummy.position.set(dp.x, 0.031, dp.z);
    dummy.rotation.set(0, dp.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    diamondInst.setMatrixAt(i, dummy.matrix);
  }
  diamondInst.instanceMatrix.needsUpdate = true;
  roadGroup.add(diamondInst);

  // ===========================================================================
  // 2. RECESSED ROADSIDE STEEL STORM DRAIN GRATES (Shotengai, Canal Blvd, East Ave)
  // ===========================================================================
  const drainGrateTex = createStormDrainGrateTexture(rng);
  const drainLocations = [];

  // Shotengai South curb edge (z ≈ -18.06)
  for (const x of [-32.0, -25.0, -18.0, -11.5, 11.5, 18.5, 25.5, 31.0]) {
    drainLocations.push({ x, z: CROSS_SOUTH_Z + 2.94, yaw: 0 });
  }
  // Shotengai North curb edge (z ≈ -23.94)
  for (const x of [-30.5, -22.5, -14.5, -8.5, 9.5, 16.5, 23.5, 29.8]) {
    drainLocations.push({ x, z: CROSS_SOUTH_Z - 2.94, yaw: 0 });
  }
  // Canal Boulevard South curb edge (z ≈ -53.26)
  for (const x of [-32.5, -24.5, -17.0, -9.5, -3.5, 15.0, 23.0, 31.0]) {
    drainLocations.push({ x, z: CROSS_NORTH_Z + 3.24, yaw: 0 });
  }
  // Canal Boulevard North promenade curb edge (skipping bridge x ∈ [-17.5, -10.5])
  for (const x of [-31.0, -22.5, -6.5, 3.0, 14.5, 25.0, 34.0]) {
    drainLocations.push({ x, z: CROSS_NORTH_Z - 3.28, yaw: 0 });
  }
  // East Avenue West curb edge (x = 36.46)
  for (const z of [3.5, -4.5, -11.8, -30.5, -38.5, -46.5]) {
    drainLocations.push({ x: EAST_AVE_X - 3.54, z, yaw: Math.PI * 0.5 });
  }
  // East Avenue East curb edge (x = 43.54, clear of Pocket Park & parked car)
  for (const z of [3.5, -4.5, -11.8, -46.5]) {
    drainLocations.push({ x: EAST_AVE_X + 3.54, z, yaw: Math.PI * 0.5 });
  }

  const drainCount = drainLocations.length;

  // Layer A: Dark glossy wet catch-basin void beneath slotted steel bars
  const basinGeo = new THREE.PlaneGeometry(0.90, 0.31);
  basinGeo.rotateX(-Math.PI * 0.5);
  const basinMat = new THREE.MeshStandardMaterial({
    color: 0x090c10,
    roughness: 0.14,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const basinInst = new THREE.InstancedMesh(basinGeo, basinMat, drainCount);
  basinInst.name = 'stormDrainBasins';
  basinInst.receiveShadow = true;

  // Layer B: Thin recessed galvanized steel frame collar (sits at y = 0.025..0.033)
  const frameGeo = new THREE.BoxGeometry(0.98, 0.008, 0.37);
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x4b535c,
    map: textures.rustyMetal?.map || null,
    roughness: 0.48,
    metalness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const frameInst = new THREE.InstancedMesh(frameGeo, frameMat, drainCount);
  frameInst.name = 'stormDrainFrames';
  frameInst.receiveShadow = true;

  // Layer C: Slotted steel grate deck (alpha cutouts reveal wet basin underneath!)
  const grateGeo = new THREE.PlaneGeometry(0.92, 0.32);
  grateGeo.rotateX(-Math.PI * 0.5);
  const grateMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4ae,
    map: drainGrateTex,
    transparent: false,
    alphaTest: 0.42,
    roughness: 0.36,
    metalness: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const grateInst = new THREE.InstancedMesh(grateGeo, grateMat, drainCount);
  grateInst.name = 'stormDrainGrates';
  grateInst.receiveShadow = true;

  for (let i = 0; i < drainCount; i++) {
    const d = drainLocations[i];
    dummy.rotation.set(0, d.yaw, 0);
    dummy.scale.set(1, 1, 1);

    dummy.position.set(d.x, 0.026, d.z);
    dummy.updateMatrix();
    basinInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(d.x, 0.029, d.z);
    dummy.updateMatrix();
    frameInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(d.x, 0.034, d.z);
    dummy.updateMatrix();
    grateInst.setMatrixAt(i, dummy.matrix);
  }
  basinInst.instanceMatrix.needsUpdate = true;
  frameInst.instanceMatrix.needsUpdate = true;
  grateInst.instanceMatrix.needsUpdate = true;
  roadGroup.add(basinInst, frameInst, grateInst);

  // ===========================================================================
  // 3. CORNER YELLOW TACTILE BRAILLE PAVING (TENJI BUROKKU: L-STRIPS + DOTTED PADS)
  // ===========================================================================
  // Strictly 2 shared materials (dots + bars) with UV-tiled geometry so batchStaticGroup merges cleanly!
  const tenjiDotsMat = new THREE.MeshStandardMaterial({
    map: createTenjiPavingTexture('dots', rng),
    roughness: 0.66,
    metalness: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const tenjiBarsMat = new THREE.MeshStandardMaterial({
    map: createTenjiPavingTexture('bars', rng),
    roughness: 0.66,
    metalness: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  /**
   * Place a single yellow tactile Braille paving pad or strip strictly in y ∈ [0.028, 0.095].
   * lenX runs along local X (direction of parallel guidance ribs when mode === 'bars').
   */
  function addTenjiTile(x, z, lenX, widthZ, yCenter, rotY = 0, mode = 'bars') {
    const clampedY = THREE.MathUtils.clamp(yCenter, 0.028, 0.092);
    const mat = mode === 'dots' ? tenjiDotsMat : tenjiBarsMat;
    const geo = createTiledTenjiBoxGeometry(lenX, 0.006, widthZ, 0.34);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, clampedY, z);
    m.rotation.y = rotY;
    m.receiveShadow = true;
    staticGroup.add(m);
  }

  /**
   * Build an authentic Japanese L-shaped tenji burokku corner assembly:
   * - Square 0.64m x 0.64m dotted warning corner pad (keikoku burokku)
   * - Arm along X (guidance bars) + Arm along Z (guidance bars)
   * - Optional crosswalk-lip warning dots at arm ends
   */
  function addTenjiCornerL({
    cx,
    cz,
    dirX, // +1 or -1
    dirZ, // +1 or -1
    lenX = 3.2,
    lenZ = 2.4,
    yCorner = 0.092,
    yArmX = null,
    yArmZ = null,
  }) {
    const padSize = 0.60;
    const stripW = 0.34;
    const yX = yArmX ?? yCorner;
    const yZ = yArmZ ?? yCorner;

    // Corner dotted warning node (where pedestrian pauses & turns 90 deg)
    addTenjiTile(cx, cz, padSize, padSize, yCorner, 0, 'dots');

    // X-direction guidance strip (parallel ribs along X)
    if (lenX > 0.3) {
      addTenjiTile(
        cx + dirX * (padSize * 0.5 + lenX * 0.5),
        cz,
        lenX,
        stripW,
        yX,
        0,
        'bars'
      );
    }

    // Z-direction guidance strip (rotated 90 deg so parallel ribs run along Z)
    if (lenZ > 0.3) {
      addTenjiTile(
        cx,
        cz + dirZ * (padSize * 0.5 + lenZ * 0.5),
        lenZ,
        stripW,
        yZ,
        Math.PI * 0.5,
        'bars'
      );
      // Terminal dotted warning pad at crosswalk lip
      addTenjiTile(
        cx,
        cz + dirZ * (padSize * 0.5 + lenZ + 0.24),
        0.48,
        0.48,
        yZ,
        0,
        'dots'
      );
    }
  }

  // --- A. Main Alley x Shotengai (4 corners on Shotengai raised curbs, top = 0.090) ---
  // Curb spans x ∈ [-35.5, -6.5] & [6.5, 35.5], z ∈ [-17.875, -17.025] & [-24.975, -24.125]
  // Cleanly positioned at x = ±7.0 so they link right up to townDistrict's existing crosswalk pads!
  addTenjiCornerL({
    cx: -7.1,
    cz: CROSS_SOUTH_Z + 3.50,
    dirX: -1,
    dirZ: 1,
    lenX: 4.4,
    lenZ: 0,
    yCorner: 0.092,
  });
  addTenjiCornerL({
    cx: 7.1,
    cz: CROSS_SOUTH_Z + 3.50,
    dirX: 1,
    dirZ: 1,
    lenX: 4.4,
    lenZ: 0,
    yCorner: 0.092,
  });
  addTenjiCornerL({
    cx: -7.1,
    cz: CROSS_SOUTH_Z - 3.50,
    dirX: -1,
    dirZ: -1,
    lenX: 4.4,
    lenZ: 0,
    yCorner: 0.092,
  });
  addTenjiCornerL({
    cx: 7.1,
    cz: CROSS_SOUTH_Z - 3.50,
    dirX: 1,
    dirZ: -1,
    lenX: 4.4,
    lenZ: 0,
    yCorner: 0.092,
  });
  // Dotted warning pads right at Main Alley mouth beside crosswalks (y = 0.034 on street apron)
  addTenjiTile(-2.35, CROSS_SOUTH_Z + 3.50, 0.54, 0.54, 0.035, 0, 'dots');
  addTenjiTile(2.75, CROSS_SOUTH_Z + 3.50, 0.54, 0.54, 0.035, 0, 'dots');
  addTenjiTile(-2.35, CROSS_SOUTH_Z - 3.50, 0.54, 0.54, 0.035, 0, 'dots');
  addTenjiTile(2.75, CROSS_SOUTH_Z - 3.50, 0.54, 0.54, 0.035, 0, 'dots');

  // --- B. East Avenue x Shotengai (all 4 intersection corners!) ---
  // SW corner (butts cleanly against townDistrict existing crosswalk strip at x = 34.3)
  addTenjiCornerL({
    cx: 33.95,
    cz: CROSS_SOUTH_Z + 3.52,
    dirX: -1,
    dirZ: 1,
    lenX: 4.2,
    lenZ: 0,
    yCorner: 0.092,
  });
  // Turn south along East Ave west sidewalk apron
  addTenjiTile(35.65, CROSS_SOUTH_Z + 5.6, 2.8, 0.34, 0.034, Math.PI * 0.5, 'bars');
  addTenjiTile(35.65, CROSS_SOUTH_Z + 4.0, 0.56, 0.56, 0.034, 0, 'dots');

  // NW corner (butts cleanly against townDistrict existing crosswalk strip at x = 34.3)
  addTenjiCornerL({
    cx: 33.95,
    cz: CROSS_SOUTH_Z - 3.52,
    dirX: -1,
    dirZ: -1,
    lenX: 4.2,
    lenZ: 0,
    yCorner: 0.092,
  });
  addTenjiTile(35.65, CROSS_SOUTH_Z - 6.0, 2.8, 0.34, 0.034, Math.PI * 0.5, 'bars');
  addTenjiTile(35.65, CROSS_SOUTH_Z - 4.3, 0.56, 0.56, 0.034, 0, 'dots');

  // SE corner (East Ave east side south of Shotengai)
  addTenjiCornerL({
    cx: EAST_AVE_X + 4.35,
    cz: CROSS_SOUTH_Z + 3.65,
    dirX: 1,
    dirZ: 1,
    lenX: 2.1,
    lenZ: 2.8,
    yCorner: 0.034,
  });
  // NE corner (East Ave east side north of Shotengai)
  addTenjiCornerL({
    cx: EAST_AVE_X + 4.35,
    cz: CROSS_SOUTH_Z - 3.95,
    dirX: 1,
    dirZ: -1,
    lenX: 2.1,
    lenZ: 2.6,
    yCorner: 0.034,
  });

  // --- C. West Backstreet x Shotengai (4 corners!) ---
  // SE & NE corners on Shotengai west curb ends (x = -35.5)
  addTenjiCornerL({
    cx: -34.85,
    cz: CROSS_SOUTH_Z + 3.52,
    dirX: 1,
    dirZ: 1,
    lenX: 3.6,
    lenZ: 0,
    yCorner: 0.092,
  });
  addTenjiTile(-35.2, CROSS_SOUTH_Z + 5.4, 2.4, 0.34, 0.034, Math.PI * 0.5, 'bars');
  addTenjiCornerL({
    cx: -34.85,
    cz: CROSS_SOUTH_Z - 3.52,
    dirX: 1,
    dirZ: -1,
    lenX: 3.6,
    lenZ: 0,
    yCorner: 0.092,
  });
  addTenjiTile(-35.2, CROSS_SOUTH_Z - 5.4, 2.4, 0.34, 0.034, Math.PI * 0.5, 'bars');
  // SW & NW corners across West Backstreet
  addTenjiCornerL({
    cx: WEST_LANE_X - 2.9,
    cz: CROSS_SOUTH_Z + 3.52,
    dirX: -1,
    dirZ: 1,
    lenX: 1.6,
    lenZ: 2.0,
    yCorner: 0.034,
  });
  addTenjiCornerL({
    cx: WEST_LANE_X - 2.9,
    cz: CROSS_SOUTH_Z - 3.52,
    dirX: -1,
    dirZ: -1,
    lenX: 1.6,
    lenZ: 2.0,
    yCorner: 0.034,
  });

  // --- D. Canal Boulevard Major Intersections & Bridge Approach ---
  // Main Alley x Canal Blvd (west curb ends at x = -1.0, east curb starts at x = 12.0)
  addTenjiCornerL({
    cx: -1.6,
    cz: CROSS_NORTH_Z + 3.82,
    dirX: -1,
    dirZ: 1,
    lenX: 4.0,
    lenZ: 0,
    yCorner: 0.092,
  });
  addTenjiCornerL({
    cx: 12.6,
    cz: CROSS_NORTH_Z + 3.82,
    dirX: 1,
    dirZ: 1,
    lenX: 4.0,
    lenZ: 0,
    yCorner: 0.092,
  });
  // Crosswalk threshold warning pads flanking alley mouth at Canal Blvd
  addTenjiTile(3.6, CROSS_NORTH_Z + 4.15, 0.62, 0.62, 0.034, 0, 'dots');
  addTenjiTile(8.8, CROSS_NORTH_Z + 4.15, 0.62, 0.62, 0.034, 0, 'dots');

  // East Avenue x Canal Blvd (south curb ends at x = 36.0)
  addTenjiCornerL({
    cx: 35.3,
    cz: CROSS_NORTH_Z + 3.82,
    dirX: -1,
    dirZ: 1,
    lenX: 4.2,
    lenZ: 0,
    yCorner: 0.092,
  });
  addTenjiTile(35.65, CROSS_NORTH_Z + 5.8, 2.6, 0.34, 0.034, Math.PI * 0.5, 'bars');
  addTenjiCornerL({
    cx: EAST_AVE_X + 4.35,
    cz: CROSS_NORTH_Z + 4.15,
    dirX: 1,
    dirZ: 1,
    lenX: 1.8,
    lenZ: 2.6,
    yCorner: 0.034,
  });

  // West Backstreet x Canal Blvd
  addTenjiCornerL({
    cx: -34.3,
    cz: CROSS_NORTH_Z + 3.82,
    dirX: 1,
    dirZ: 1,
    lenX: 3.4,
    lenZ: 0,
    yCorner: 0.092,
  });
  addTenjiTile(-35.2, CROSS_NORTH_Z + 5.5, 2.2, 0.34, 0.034, Math.PI * 0.5, 'bars');

  // Hori Canal Bridge South Approach warning pad + L-guidance along canal promenade
  addTenjiTile(BRIDGE_X, -59.55, 3.0, 0.42, 0.036, 0, 'dots');
  addTenjiTile(BRIDGE_X - 2.6, -59.82, 2.2, 0.34, 0.034, 0, 'bars');
  addTenjiTile(BRIDGE_X + 2.6, -59.82, 2.2, 0.34, 0.034, 0, 'bars');

  // Sakura Pocket Park entrance tactile threshold
  addTenjiTile(EAST_AVE_X + 4.25, -34.2, 0.42, 2.4, 0.044, 0, 'dots');

  // ===========================================================================
  // 4. CONCRETE CURBSTONE BLOCK SEAM DETAILS & SEGMENTED EAST AVE CURBSTONES
  // ===========================================================================
  const seamPositions = [];
  const capBlockPositions = [];

  // Add precast concrete mortar expansion seams & weathered cap blocks along existing Shotengai & Canal Blvd curbs
  const existingCurbRuns = [
    // Shotengai South curb (road edge z = -17.875)
    { x0: -35.2, x1: -6.8, z: CROSS_SOUTH_Z + 3.55, lipZ: CROSS_SOUTH_Z + 3.21 },
    { x0: 6.8, x1: 35.2, z: CROSS_SOUTH_Z + 3.55, lipZ: CROSS_SOUTH_Z + 3.21 },
    // Shotengai North curb (road edge z = -24.125)
    { x0: -35.2, x1: -6.8, z: CROSS_SOUTH_Z - 3.55, lipZ: CROSS_SOUTH_Z - 3.21 },
    { x0: 6.8, x1: 35.2, z: CROSS_SOUTH_Z - 3.55, lipZ: CROSS_SOUTH_Z - 3.21 },
    // Canal Boulevard South curb (road edge z = -53.075)
    { x0: -34.7, x1: -1.3, z: CROSS_NORTH_Z + 3.85, lipZ: CROSS_NORTH_Z + 3.51 },
    { x0: 12.3, x1: 35.7, z: CROSS_NORTH_Z + 3.85, lipZ: CROSS_NORTH_Z + 3.51 },
  ];

  const curbStep = 0.65;
  for (const run of existingCurbRuns) {
    for (let x = run.x0; x <= run.x1; x += curbStep) {
      seamPositions.push({ x, z: run.z, yaw: 0 });
      if (x + curbStep * 0.5 <= run.x1) {
        capBlockPositions.push({
          x: x + curbStep * 0.5,
          z: run.lipZ,
          yaw: 0,
          shade: 0.84 + rng() * 0.24,
        });
      }
    }
  }

  // Instanced dark recessed concrete expansion joints along existing curbs (y ∈ [0.025, 0.092])
  const seamGeo = new THREE.BoxGeometry(0.020, 0.067, 0.86);
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0x2c3036,
    roughness: 0.94,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const seamInst = new THREE.InstancedMesh(seamGeo, seamMat, seamPositions.length);
  seamInst.name = 'curbBlockSeams';
  seamInst.receiveShadow = true;

  for (let i = 0; i < seamPositions.length; i++) {
    const sp = seamPositions[i];
    dummy.position.set(sp.x, 0.0585, sp.z);
    dummy.rotation.set(0, sp.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    seamInst.setMatrixAt(i, dummy.matrix);
  }
  seamInst.instanceMatrix.needsUpdate = true;
  staticGroup.add(seamInst);

  // Instanced precast chamfered granite-concrete curbstone lip caps (adds authentic per-block color variation!)
  const capGeo = new THREE.BoxGeometry(curbStep - 0.024, 0.007, 0.16);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x8e9399,
    map: textures.concreteGutter?.map || null,
    roughnessMap: textures.concreteGutter?.roughnessMap || null,
    roughness: 0.84,
    metalness: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const capInst = new THREE.InstancedMesh(capGeo, capMat, capBlockPositions.length);
  capInst.name = 'curbLipBlocks';
  capInst.receiveShadow = true;

  for (let i = 0; i < capBlockPositions.length; i++) {
    const cb = capBlockPositions[i];
    dummy.position.set(cb.x, 0.0885, cb.z);
    dummy.rotation.set(0, cb.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    capInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setRGB(cb.shade, cb.shade * 0.99, cb.shade * 0.97);
    capInst.setColorAt(i, tmpColor);
  }
  capInst.instanceMatrix.needsUpdate = true;
  if (capInst.instanceColor) capInst.instanceColor.needsUpdate = true;
  staticGroup.add(capInst);

  // Physical segmented precast concrete curbstones (縁石) along East Avenue & Canal north edge
  const eastCurbBlocks = [];
  const pushCurbLineZ = (x, z0, z1) => {
    for (let z = z0; z <= z1; z += curbStep) {
      eastCurbBlocks.push({ x, z, yaw: 0, shade: 0.82 + rng() * 0.26 });
    }
  };
  const pushCurbLineX = (z, x0, x1) => {
    for (let x = x0; x <= x1; x += curbStep) {
      eastCurbBlocks.push({ x, z, yaw: Math.PI * 0.5, shade: 0.82 + rng() * 0.26 });
    }
  };

  // East Avenue West curb (cleanly broken at Shotengai & Canal Blvd intersections)
  pushCurbLineZ(EAST_AVE_X - 3.82, -51.4, -26.8);
  pushCurbLineZ(EAST_AVE_X - 3.82, -15.6, 6.8);
  // East Avenue East curb (broken at Shotengai & Pocket Park entrance z ∈ [-41.6, -27.0])
  pushCurbLineZ(EAST_AVE_X + 3.82, -51.4, -42.0);
  pushCurbLineZ(EAST_AVE_X + 3.82, -15.6, 6.8);
  // Canal Boulevard North roadside curb (broken at Hori Canal Bridge x ∈ [-16.6, -11.4])
  pushCurbLineX(CROSS_NORTH_Z - 3.65, -42.0, -17.0);
  pushCurbLineX(CROSS_NORTH_Z - 3.65, -11.0, 44.5);

  const curbBlockGeo = new THREE.BoxGeometry(0.24, 0.080, curbStep - 0.018);
  const curbBlockMat = new THREE.MeshStandardMaterial({
    color: 0x868b92,
    map: textures.concreteGutter?.map || null,
    roughnessMap: textures.concreteGutter?.roughnessMap || null,
    normalMap: textures.concreteGutter?.normalMap || null,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.82,
    metalness: 0.03,
  });
  const eastCurbInst = new THREE.InstancedMesh(
    curbBlockGeo,
    curbBlockMat,
    eastCurbBlocks.length
  );
  eastCurbInst.name = 'segmentedCurbstones';
  eastCurbInst.receiveShadow = true;
  eastCurbInst.castShadow = true;

  for (let i = 0; i < eastCurbBlocks.length; i++) {
    const b = eastCurbBlocks[i];
    dummy.position.set(b.x, 0.042, b.z);
    dummy.rotation.set(0, b.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    eastCurbInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setRGB(b.shade, b.shade * 0.99, cbTint(b.shade));
    eastCurbInst.setColorAt(i, tmpColor);
  }
  eastCurbInst.instanceMatrix.needsUpdate = true;
  if (eastCurbInst.instanceColor) eastCurbInst.instanceColor.needsUpdate = true;
  staticGroup.add(eastCurbInst);

  // ===========================================================================
  // 5. PAINTED JAPANESE BICYCLE LANE MARKINGS ALONG EAST AVENUE (自転車ナビマーク)
  // ===========================================================================
  const bikeMarkTex = createBikeLaneMarkingTexture(rng);
  const bikeMarkMat = new THREE.MeshStandardMaterial({
    map: bikeMarkTex,
    transparent: true,
    alphaTest: 0.08,
    depthWrite: false,
    roughness: 0.46,
    metalness: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  const bikeMarkGeo = new THREE.PlaneGeometry(0.92, 1.84);
  bikeMarkGeo.rotateX(-Math.PI * 0.5);

  // Authentic Japanese left-hand-drive bike lane symbols:
  // West edge = Southbound (+Z, rotY = PI); East edge = Northbound (-Z, rotY = 0)
  const bikeIconPlacements = [
    // Southbound lane (west edge x = 37.18)
    { x: EAST_AVE_X - 2.82, z: -46.2, rotY: Math.PI },
    { x: EAST_AVE_X - 2.82, z: -35.2, rotY: Math.PI },
    { x: EAST_AVE_X - 2.82, z: -11.4, rotY: Math.PI },
    { x: EAST_AVE_X - 2.82, z: -1.8, rotY: Math.PI },
    // Northbound lane (east edge x = 42.82, clear of parked car at z ≈ -38.5)
    { x: EAST_AVE_X + 2.82, z: 2.2, rotY: 0 },
    { x: EAST_AVE_X + 2.82, z: -9.2, rotY: 0 },
    { x: EAST_AVE_X + 2.82, z: -30.6, rotY: 0 },
    { x: EAST_AVE_X + 2.82, z: -45.6, rotY: 0 },
  ];

  const bikeIconInst = new THREE.InstancedMesh(
    bikeMarkGeo,
    bikeMarkMat,
    bikeIconPlacements.length
  );
  bikeIconInst.name = 'eastAveBikeMarkings';
  bikeIconInst.receiveShadow = true;

  for (let i = 0; i < bikeIconPlacements.length; i++) {
    const bp = bikeIconPlacements[i];
    dummy.position.set(bp.x, 0.032, bp.z);
    dummy.rotation.set(0, bp.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bikeIconInst.setMatrixAt(i, dummy.matrix);
  }
  bikeIconInst.instanceMatrix.needsUpdate = true;
  roadGroup.add(bikeIconInst);

  // Painted Japanese traffic-blue dashed bicycle corridor edge stripes along East Avenue
  const bikeStripePlacements = [];
  for (const side of [-1, 1]) {
    const sx = EAST_AVE_X + side * 2.32; // inner lane separator between car lane & bike lane
    for (let z = -50.2; z <= 6.2; z += 2.4) {
      // Skip Shotengai intersection
      if (z > CROSS_SOUTH_Z - 5.6 && z < CROSS_SOUTH_Z + 5.6) continue;
      // Skip right beside parked East Ave car on east side
      if (side === 1 && z > -41.4 && z < -35.6) continue;
      bikeStripePlacements.push({ x: sx, z });
    }
  }

  const bikeDashGeo = new THREE.PlaneGeometry(0.13, 1.35);
  bikeDashGeo.rotateX(-Math.PI * 0.5);
  const bikeDashMat = new THREE.MeshStandardMaterial({
    color: 0x266db3,
    roughness: 0.48,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const bikeDashInst = new THREE.InstancedMesh(
    bikeDashGeo,
    bikeDashMat,
    bikeStripePlacements.length
  );
  bikeDashInst.name = 'eastAveBikeLaneDashes';
  bikeDashInst.receiveShadow = true;

  for (let i = 0; i < bikeStripePlacements.length; i++) {
    const sp = bikeStripePlacements[i];
    dummy.position.set(sp.x, 0.030, sp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bikeDashInst.setMatrixAt(i, dummy.matrix);
  }
  bikeDashInst.instanceMatrix.needsUpdate = true;
  roadGroup.add(bikeDashInst);

  // ===========================================================================
  // 6. SCATTERED FALLEN WET SAKURA PETALS & AUTUMN/WET LEAVES (2 DRAW CALLS!)
  // ===========================================================================
  const petalList = [];
  const leafList = [];

  const pushDebris = (target, x, y, z, minSize, maxSize, shadePalette) => {
    const clampedY = THREE.MathUtils.clamp(y, 0.025, 0.095);
    const sz = minSize + rng() * (maxSize - minSize);
    const hex = shadePalette[Math.floor(rng() * shadePalette.length)];
    target.push({
      x,
      y: clampedY,
      z,
      sx: sz * (0.85 + rng() * 0.35),
      sz: sz * (0.85 + rng() * 0.35),
      rotY: rng() * Math.PI * 2,
      tiltX: (rng() - 0.5) * 0.05,
      tiltZ: (rng() - 0.5) * 0.05,
      hex,
    });
  };

  const sakuraPalette = [0xffd8e6, 0xf8b2ca, 0xffe6f0, 0xe892b0, 0xfbc4d8];
  const leafPalette = [0x783e24, 0xa86c28, 0x8f3028, 0x5c4c2c, 0xc29230, 0x62341e];

  // A. Clinging drifts around every roadside storm drain grate (rainwater wash accumulation!)
  for (const d of drainLocations) {
    const isNearSakura =
      Math.abs(d.z - CROSS_NORTH_Z) < 6.0 ||
      (Math.abs(d.x - (-18.2)) < 6.5 && Math.abs(d.z - CROSS_SOUTH_Z) < 5.0) ||
      (d.x > 34.0 && d.z > -44.0 && d.z < -8.0);

    const pCount = isNearSakura ? 5 : 2;
    for (let k = 0; k < pCount; k++) {
      const ox = (rng() - 0.5) * 1.35;
      const oz = (rng() - 0.5) * 0.65;
      pushDebris(petalList, d.x + ox, 0.036 + rng() * 0.004, d.z + oz, 0.05, 0.095, sakuraPalette);
    }

    const lCount = 3 + Math.floor(rng() * 3);
    for (let k = 0; k < lCount; k++) {
      const ox = (rng() - 0.5) * 1.25;
      const oz = (rng() - 0.5) * 0.58;
      pushDebris(leafList, d.x + ox, 0.036 + rng() * 0.004, d.z + oz, 0.08, 0.145, leafPalette);
    }
  }

  // B. Canal Bridge approaches (both South Canal Blvd entry & North Shrine entry)
  for (let i = 0; i < 85; i++) {
    const isNorth = i < 35;
    const x = BRIDGE_X + (rng() - 0.5) * 7.5;
    const z = isNorth
      ? -70.6 - rng() * 2.2
      : -59.2 + rng() * 3.4;
    const baseY = getTownGroundHeight(x, z);
    const y = Math.min(0.088, baseY + 0.009);
    if (rng() < 0.72) {
      pushDebris(petalList, x, y, z, 0.052, 0.098, sakuraPalette);
    } else {
      pushDebris(leafList, x, y, z, 0.085, 0.14, leafPalette);
    }
  }

  // C. Canal Boulevard promenade & south curbs (under the canal sakura trees)
  for (let i = 0; i < 110; i++) {
    const northEdge = rng() < 0.62;
    const x = -38.0 + rng() * 80.0;
    const z = northEdge
      ? CROSS_NORTH_Z - 3.35 + rng() * 1.15
      : CROSS_NORTH_Z + 3.15 - rng() * 0.95;
    if (rng() < 0.78) {
      pushDebris(petalList, x, 0.029 + rng() * 0.005, z, 0.05, 0.095, sakuraPalette);
    } else {
      pushDebris(leafList, x, 0.029 + rng() * 0.005, z, 0.08, 0.14, leafPalette);
    }
  }

  // D. Shotengai curbs & East Avenue / Sakura Pocket Park threshold
  for (let i = 0; i < 90; i++) {
    const side = rng() < 0.5 ? 1 : -1;
    const x = -33.0 + rng() * 68.0;
    if (Math.abs(x) < 5.5) continue;
    const z = CROSS_SOUTH_Z + side * (2.65 + rng() * 0.52);
    if (rng() < 0.56) {
      pushDebris(petalList, x, 0.029 + rng() * 0.005, z, 0.048, 0.09, sakuraPalette);
    } else {
      pushDebris(leafList, x, 0.029 + rng() * 0.005, z, 0.08, 0.135, leafPalette);
    }
  }

  // Sakura Pocket Park spill onto East Avenue curbs
  for (let i = 0; i < 75; i++) {
    const z = -42.5 + rng() * 16.5;
    const onParkEdge = rng() < 0.72;
    const x = onParkEdge
      ? EAST_AVE_X + 2.95 + rng() * 3.4
      : EAST_AVE_X - 3.45 + rng() * 0.9;
    const y = x > EAST_AVE_X + 3.6 ? 0.048 : 0.030 + rng() * 0.004;
    if (rng() < 0.78) {
      pushDebris(petalList, x, y, z, 0.052, 0.098, sakuraPalette);
    } else {
      pushDebris(leafList, x, y, z, 0.085, 0.14, leafPalette);
    }
  }

  // E. Main Rain Alley gutter shoulders (following road crown via roadPath!)
  for (let i = 0; i < 95; i++) {
    const s = -2.0 + rng() * 52.0;
    if (Math.abs(s - 21.0) < 3.5) continue;
    const side = rng() < 0.5 ? -1 : 1;
    const lat = side * (ROAD_HALF_WIDTH - 0.08 - rng() * 0.42);
    const wp = roadToWorld(s, lat, getRoadHeight(lat) + 0.008);
    if (rng() < 0.52) {
      pushDebris(petalList, wp.x, wp.y, wp.z, 0.046, 0.088, sakuraPalette);
    } else {
      pushDebris(leafList, wp.x, wp.y, wp.z, 0.075, 0.13, leafPalette);
    }
  }

  // Shared unit flat quad geometry for instanced petals & leaves
  const debrisQuadGeo = new THREE.PlaneGeometry(1.0, 1.0);
  debrisQuadGeo.rotateX(-Math.PI * 0.5);

  // InstancedMesh 1: Fallen Wet Pink Sakura Petals (1 draw call)
  const petalMat = new THREE.MeshStandardMaterial({
    map: createSakuraPetalTexture(),
    alphaTest: 0.35,
    roughness: 0.24,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const petalInst = new THREE.InstancedMesh(debrisQuadGeo, petalMat, petalList.length);
  petalInst.name = 'fallenSakuraPetals';
  petalInst.receiveShadow = true;

  for (let i = 0; i < petalList.length; i++) {
    const p = petalList[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.tiltX, p.rotY, p.tiltZ);
    dummy.scale.set(p.sx, 1, p.sz);
    dummy.updateMatrix();
    petalInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(p.hex);
    petalInst.setColorAt(i, tmpColor);
  }
  petalInst.instanceMatrix.needsUpdate = true;
  if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;
  roadGroup.add(petalInst);

  // InstancedMesh 2: Fallen Wet Autumn / Broadleaf Leaves (1 draw call)
  const leafMat = new THREE.MeshStandardMaterial({
    map: createWetLeafTexture(),
    alphaTest: 0.35,
    roughness: 0.20,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const leafInst = new THREE.InstancedMesh(debrisQuadGeo, leafMat, leafList.length);
  leafInst.name = 'fallenWetLeaves';
  leafInst.receiveShadow = true;

  for (let i = 0; i < leafList.length; i++) {
    const l = leafList[i];
    dummy.position.set(l.x, l.y, l.z);
    dummy.rotation.set(l.tiltX, l.rotY, l.tiltZ);
    dummy.scale.set(l.sx, 1, l.sz);
    dummy.updateMatrix();
    leafInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(l.hex);
    leafInst.setColorAt(i, tmpColor);
  }
  leafInst.instanceMatrix.needsUpdate = true;
  if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
  roadGroup.add(leafInst);

  return { roadGroup, staticGroup };
}

function cbTint(shade) {
  return Math.min(1.0, shade * 0.96);
}
