import * as THREE from 'three';
import { createRng } from '../../roadPath.js';
import {
  CROSS_SOUTH_Z,
  CROSS_NORTH_Z,
  EAST_AVE_X,
  WEST_LANE_X,
} from '../../townMap.js';

// =============================================================================
// PROCEDURAL CANVAS TEXTURES FOR AUTHENTIC JAPANESE STREET FURNITURE
// =============================================================================

/**
 * Classic Japanese round blue-and-white bus stop sign disc (basutei).
 */
function createBusStopSignTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  // Deep municipal cobalt-blue background
  ctx.fillStyle = '#184b8c';
  ctx.fillRect(0, 0, S, S);

  // Outer white enamel ring
  ctx.strokeStyle = '#eef2f6';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, 114, 0, Math.PI * 2);
  ctx.stroke();

  // Inner white horizontal band across center for stop name
  ctx.save();
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, 108, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#f2f5f8';
  ctx.fillRect(0, 86, S, 84);

  // Subtle sky-blue accent stripe under header
  ctx.fillStyle = '#2d7bc4';
  ctx.fillRect(0, 82, S, 5);
  ctx.fillRect(0, 170, S, 5);

  // Simple crisp bus pictogram in upper blue semicircle
  ctx.fillStyle = '#f2f5f8';
  ctx.fillRect(98, 32, 60, 34);
  ctx.fillStyle = '#184b8c';
  ctx.fillRect(104, 38, 22, 14);
  ctx.fillRect(130, 38, 22, 14);
  // Headlights
  ctx.fillStyle = '#ffd978';
  ctx.fillRect(104, 57, 7, 5);
  ctx.fillRect(145, 57, 7, 5);
  // Wheels
  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(106, 66, 9, 6);
  ctx.fillRect(141, 66, 9, 6);

  // Stop name in kanji & romaji
  ctx.fillStyle = '#14263e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('桜町三丁目', S * 0.5, 118);

  ctx.fillStyle = '#2b4a70';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('SAKURAMACHI 3', S * 0.5, 150);

  // Bottom municipal label
  ctx.fillStyle = '#eef4fa';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('路線バス', S * 0.5, 200);
  ctx.font = '14px sans-serif';
  ctx.fillText('BUS STOP', S * 0.5, 222);

  ctx.restore();

  // Subtle rain weathering sheen
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, 'rgba(255,255,255,0.08)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.0)');
  g.addColorStop(1, 'rgba(12,18,28,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Japanese bus timetable box face (jikokuhyo) with route line & hour grid.
 */
function createTimetableTexture() {
  const W = 256;
  const H = 384;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Off-white paper backing
  ctx.fillStyle = '#ebeef2';
  ctx.fillRect(0, 0, W, H);

  // Top blue municipal header
  ctx.fillStyle = '#184b8c';
  ctx.fillRect(10, 10, W - 20, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('時 刻 表  (桜02系統)', W * 0.5, 33);

  // Mini route diagram bar
  ctx.fillStyle = '#d8e3f0';
  ctx.fillRect(10, 62, W - 20, 44);
  ctx.strokeStyle = '#1d6ec2';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(28, 84);
  ctx.lineTo(W - 28, 84);
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const sx = 28 + i * ((W - 56) / 4);
    ctx.fillStyle = i === 2 ? '#e03c28' : '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, 84, i === 2 ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#184b8c';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Schedule table columns (平日 / 土休日)
  ctx.fillStyle = '#243a54';
  ctx.fillRect(12, 114, 34, 22);
  ctx.fillStyle = '#2965a8';
  ctx.fillRect(48, 114, 112, 22);
  ctx.fillStyle = '#b84234';
  ctx.fillRect(162, 114, 82, 22);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('時', 29, 125);
  ctx.fillText('平 日', 104, 125);
  ctx.fillText('土・休日', 203, 125);

  ctx.textAlign = 'left';
  ctx.font = 'bold 12px monospace';
  const rows = [
    ['6', '12 34 52', '20 48'],
    ['7', '05 18 30 44 56', '14 38 55'],
    ['8', '08 20 32 45 58', '15 35 52'],
    ['9', '12 28 45', '12 34 54'],
    ['10', '06 26 48', '18 42'],
    ['12', '10 30 50', '15 40'],
    ['15', '08 28 46', '12 36 56'],
    ['17', '05 19 33 48', '14 36 54'],
    ['18', '04 18 32 46 58', '16 38 56'],
    ['20', '10 28 48', '18 44'],
    ['22', '08 32', '15 42'],
  ];

  for (let i = 0; i < rows.length; i++) {
    const ry = 140 + i * 21;
    ctx.fillStyle = i % 2 === 0 ? '#dfe6ee' : '#eef2f7';
    ctx.fillRect(12, ry, W - 24, 19);
    ctx.fillStyle = '#182433';
    ctx.fillText(rows[i][0].padStart(2, ' '), 18, ry + 10);
    ctx.fillStyle = '#1e3550';
    ctx.fillText(rows[i][1], 52, ry + 10);
    ctx.fillStyle = '#822c24';
    ctx.fillText(rows[i][2], 166, ry + 10);
  }

  ctx.strokeStyle = '#6c7c8e';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Softly glowing Japanese bus-shelter citylight advertisement poster texture.
 */
function createBusAdPosterTexture() {
  const W = 256;
  const H = 384;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Warm cream/blossom gradient (balanced luminance so it glows cleanly under HDR bloom!)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#f0d8d2');
  bg.addColorStop(0.55, '#f2e8da');
  bg.addColorStop(1, '#d8e4dc');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Decorative deep-teal Japanese circular emblem
  ctx.fillStyle = '#1e5c4c';
  ctx.beginPath();
  ctx.arc(W * 0.5, 168, 72, 0, Math.PI * 2);
  ctx.fill();

  // Stylized warm matcha / tea cup silhouette inside emblem
  ctx.fillStyle = '#f6efe4';
  ctx.beginPath();
  ctx.arc(W * 0.5, 178, 38, 0, Math.PI, false);
  ctx.lineTo(W * 0.5 - 38, 152);
  ctx.lineTo(W * 0.5 + 38, 152);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6fa85e';
  ctx.beginPath();
  ctx.ellipse(W * 0.5, 152, 36, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle floating sakura blossom accents
  const petals = [
    [42, 68, 12],
    [214, 92, 10],
    [54, 248, 9],
    [206, 224, 13],
    [186, 56, 8],
  ];
  ctx.fillStyle = '#e890a8';
  for (const [px, py, pr] of petals) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(
        px + Math.cos(a) * pr * 0.65,
        py + Math.sin(a) * pr * 0.65,
        pr * 0.52,
        pr * 0.34,
        a,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  // Crisp Japanese poster typography
  ctx.fillStyle = '#1c2b36';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('春の京都抹茶', W * 0.5, 48);

  ctx.fillStyle = '#b83c34';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('桜町商店街・期間限定', W * 0.5, 80);

  ctx.fillStyle = '#1b3d35';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('ほっと一息、雨の夕暮れに。', W * 0.5, 276);

  // Bottom dark info banner
  ctx.fillStyle = '#1e2c3a';
  ctx.fillRect(16, 314, W - 32, 52);
  ctx.fillStyle = '#f2e8d4';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('SAKURAMACHI TEA HOUSE', W * 0.5, 334);
  ctx.fillStyle = '#9ec4b8';
  ctx.font = '13px sans-serif';
  ctx.fillText('桜町三丁目バス停 徒歩2分', W * 0.5, 354);

  // Clean outer print frame
  ctx.strokeStyle = 'rgba(30,44,58,0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Yellow-and-black diagonal reflective warning wrap for convex mirror poles.
 */
function createMirrorPoleStripeTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#dca922';
  ctx.fillRect(0, 0, S, S);

  ctx.fillStyle = '#1a1c20';
  for (let i = -S; i < S * 2; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i + 16 + S, S);
    ctx.lineTo(i + S, S);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(20,22,26,0.22)';
  ctx.fillRect(0, S - 14, S, 14);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  return tex;
}

/**
 * Red-and-white Japanese "注意" (CAUTION) plate mounted under convex street mirrors.
 */
function createCautionPlateTexture() {
  const W = 128;
  const H = 64;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#eceef0';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#c82a20';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  ctx.fillStyle = '#c82a20';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('注 意', W * 0.5, H * 0.52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * White-and-red striped reflective bollard wrap texture.
 */
function createBollardStripeTexture() {
  const W = 128;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Enamel off-white steel base
  ctx.fillStyle = '#e5e8ec';
  ctx.fillRect(0, 0, W, H);

  // Three high-visibility crimson reflective rings
  ctx.fillStyle = '#cc261e';
  ctx.fillRect(0, 30, W, 38);
  ctx.fillRect(0, 108, W, 38);
  ctx.fillRect(0, 184, W, 28);

  // Subtle base splash grime
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0.06)');
  g.addColorStop(0.75, 'rgba(0,0,0,0.0)');
  g.addColorStop(1, 'rgba(20,22,26,0.32)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Japanese vending-machine recycling bin front label (空き缶・ペットボトル).
 */
function createRecycleBinFrontTexture() {
  const W = 128;
  const H = 192;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Clean light-grey/off-white enamel body
  ctx.fillStyle = '#d9dfe5';
  ctx.fillRect(0, 0, W, H);

  // Top green ecological header stripe
  ctx.fillStyle = '#1b7a4c';
  ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('リサイクルBOX', W * 0.5, 17);

  // Left (PET bottle - blue/green) & Right (Cans - red/orange) label badges
  ctx.fillStyle = '#1c6ab5';
  ctx.fillRect(10, 48, 50, 26);
  ctx.fillStyle = '#d44226';
  ctx.fillRect(68, 48, 50, 26);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('ペット', 35, 61);
  ctx.fillText('あきかん', 93, 61);

  // Lower recycling icon graphic & Japanese reminder text
  ctx.strokeStyle = '#1b7a4c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(W * 0.5, 122, 22, 0.3, Math.PI * 1.85);
  ctx.stroke();

  ctx.fillStyle = '#24303c';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('飲み残し禁止', W * 0.5, 166);

  // Subtle grime at bottom
  const g = ctx.createLinearGradient(0, 140, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(20,24,28,0.24)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 140, W, H - 140);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Blue-and-white Japanese bicycle parking sign (駐輪場).
 */
function createBikeParkingSignTexture() {
  const W = 128;
  const H = 160;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#1a569e';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#eef4fa';
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, W - 10, H - 10);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('P', W * 0.5, 42);

  // Mini bicycle pictogram
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(42, 92, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(86, 92, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(42, 92);
  ctx.lineTo(60, 74);
  ctx.lineTo(80, 74);
  ctx.lineTo(86, 92);
  ctx.moveTo(60, 74);
  ctx.lineTo(64, 92);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('駐輪場', W * 0.5, 132);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// =============================================================================
// MAIN STREET FURNITURE BUILDER
// =============================================================================

/**
 * Build grounded everyday Japanese neighborhood street furniture:
 * - Japanese Bus Stop Shelter (basutei) + opposing route pole on East Avenue
 * - White Japanese Steel Guardrail Fences (gadoreiru) along curved sidewalk corners
 * - Orange-rimmed Convex Street Safety Mirrors (kabu-mira) on tall striped poles
 * - Parked Japanese Mamachari Bicycles in neat side-street racks (Konbini & West Backstreet)
 * - Vending Machine Recycling Bins paired beside all town vending machines
 * - White-and-red striped street bollards protecting corner utility & signal poles
 */
export function createStreetProps(textures = {}, rng = createRng(5821), lightPool = null) {
  const group = new THREE.Group();
  group.name = 'streetProps';

  const rand = typeof rng === 'function' ? rng : createRng(5821);

  // =========================================================================
  // 1. SHARED PBR MATERIALS (batchStaticGroup-friendly!)
  // =========================================================================
  const concretePadMat = new THREE.MeshStandardMaterial({
    color: 0x80858c,
    map: textures.concreteGutter?.map || null,
    roughnessMap: textures.concreteGutter?.roughnessMap || null,
    normalMap: textures.concreteGutter?.normalMap || null,
    roughness: 0.86,
    metalness: 0.03,
  });

  const shelterSteelMat = new THREE.MeshStandardMaterial({
    color: 0x262d36,
    roughness: 0.42,
    metalness: 0.68,
  });

  const aluminumTrimMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4ae,
    roughness: 0.34,
    metalness: 0.76,
  });

  const galvSteelMat = new THREE.MeshStandardMaterial({
    color: 0x7e8790,
    roughness: 0.44,
    metalness: 0.66,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1b1f26,
    roughness: 0.50,
    metalness: 0.58,
  });

  const benchWoodMat = new THREE.MeshStandardMaterial({
    color: 0xb68b60,
    map: textures.woodPlankAged?.map || null,
    roughnessMap: textures.woodPlankAged?.roughnessMap || null,
    normalMap: textures.woodPlankAged?.normalMap || null,
    roughness: 0.78,
    metalness: 0.02,
  });

  const canopyGlassMat = new THREE.MeshStandardMaterial({
    color: 0x6f94b2,
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
  });

  const windbreakGlassMat = new THREE.MeshStandardMaterial({
    color: 0xc2d8ea,
    roughness: 0.10,
    metalness: 0.14,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });

  const frostedBandMat = new THREE.MeshStandardMaterial({
    color: 0xe4eef6,
    roughness: 0.45,
    metalness: 0.04,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
  });

  const whiteEnamelMat = new THREE.MeshStandardMaterial({
    color: 0xe6eaef,
    roughness: 0.36,
    metalness: 0.18,
  });

  const guardrailReflectRedMat = new THREE.MeshStandardMaterial({
    color: 0xd02a22,
    emissive: new THREE.Color(0x991812),
    emissiveIntensity: 0.06,
    roughness: 0.28,
    metalness: 0.15,
  });

  const safetyOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xd45218,
    roughness: 0.38,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });

  const convexMirrorMat = new THREE.MeshStandardMaterial({
    color: 0xdde5f0,
    roughness: 0.04,
    metalness: 0.96,
    envMapIntensity: 1.35,
  });

  const mirrorStripeMat = new THREE.MeshStandardMaterial({
    map: createMirrorPoleStripeTexture(),
    roughness: 0.50,
    metalness: 0.08,
  });

  const cautionPlateMat = new THREE.MeshStandardMaterial({
    map: createCautionPlateTexture(),
    roughness: 0.40,
    metalness: 0.12,
  });

  const busSignBlueMat = new THREE.MeshStandardMaterial({
    color: 0x174886,
    roughness: 0.36,
    metalness: 0.28,
  });

  const busSignFaceMat = new THREE.MeshStandardMaterial({
    map: createBusStopSignTexture(),
    roughness: 0.34,
    metalness: 0.12,
  });

  const timetableTex = createTimetableTexture();
  const timetableMat = new THREE.MeshStandardMaterial({
    map: timetableTex,
    emissive: new THREE.Color(0xdce8f8),
    emissiveMap: timetableTex,
    emissiveIntensity: 0.45,
    roughness: 0.30,
  });

  const busAdTex = createBusAdPosterTexture();
  const busAdPanelMat = new THREE.MeshStandardMaterial({
    map: busAdTex,
    emissive: new THREE.Color(0xffebd6),
    emissiveMap: busAdTex,
    emissiveIntensity: 1.35,
    roughness: 0.28,
  });

  const canopyLedMat = new THREE.MeshStandardMaterial({
    color: 0xfff4e0,
    emissive: new THREE.Color(0xffe0b0),
    emissiveIntensity: 5.5,
    roughness: 0.2,
  });

  const bollardStripeMat = new THREE.MeshStandardMaterial({
    map: createBollardStripeTexture(),
    roughness: 0.38,
    metalness: 0.14,
  });

  const bollardCapRedMat = new THREE.MeshStandardMaterial({
    color: 0xc8261e,
    roughness: 0.34,
    metalness: 0.16,
  });

  const recycleBodyMat = new THREE.MeshStandardMaterial({
    color: 0xd6dce2,
    roughness: 0.44,
    metalness: 0.16,
  });

  const recycleFrontMat = new THREE.MeshStandardMaterial({
    map: createRecycleBinFrontTexture(),
    roughness: 0.44,
    metalness: 0.10,
  });

  const recycleRingBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1b6db8,
    roughness: 0.42,
    metalness: 0.12,
  });

  const recycleRingRedMat = new THREE.MeshStandardMaterial({
    color: 0xd04026,
    roughness: 0.42,
    metalness: 0.12,
  });

  const darkHoleMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d12,
    roughness: 0.95,
  });

  const bikeParkingSignMat = new THREE.MeshStandardMaterial({
    map: createBikeParkingSignTexture(),
    roughness: 0.38,
    metalness: 0.14,
  });

  // Bicycle shared materials
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x17191e,
    roughness: 0.86,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xaab4be,
    roughness: 0.22,
    metalness: 0.86,
  });

  const saddleBrownMat = new THREE.MeshStandardMaterial({
    color: 0x4a2c1c,
    roughness: 0.68,
  });

  const bikeFrameMats = [
    new THREE.MeshStandardMaterial({ color: 0x263f5c, roughness: 0.34, metalness: 0.56 }), // deep navy
    new THREE.MeshStandardMaterial({ color: 0x7c262b, roughness: 0.34, metalness: 0.52 }), // burgundy red
    new THREE.MeshStandardMaterial({ color: 0x4d6b5e, roughness: 0.36, metalness: 0.48 }), // sage mint
    new THREE.MeshStandardMaterial({ color: 0xc2b9a7, roughness: 0.38, metalness: 0.42 }), // warm cream
    new THREE.MeshStandardMaterial({ color: 0x353a42, roughness: 0.34, metalness: 0.60 }), // graphite
  ];

  const dynamicSprites = [];

  // =========================================================================
  // 2. JAPANESE BUS STOP SHELTER (BASUTEI) + OPPOSING BUS POLE ON EAST AVENUE
  // =========================================================================

  /**
   * Build the iconic round blue-and-white Japanese bus-stop sign pole with
   * weighted concrete base and glass-fronted timetable box (jikokuhyo).
   */
  function buildBusStopPole() {
    const g = new THREE.Group();

    // Heavy weighted concrete/cast-iron base block
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.21, 0.24, 10),
      concretePadMat
    );
    base.position.y = 0.11;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.07, 0.06, 8),
      shelterSteelMat
    );
    collar.position.y = 0.25;
    g.add(collar);

    // Tall white-enameled steel sign post
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.032, 2.18, 10),
      whiteEnamelMat
    );
    pole.position.y = 1.32;
    pole.castShadow = true;
    g.add(pole);

    // Round double-sided blue-and-white Japanese bus-stop disc at top
    const discY = 2.24;
    const discRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.235, 0.235, 0.036, 20),
      busSignBlueMat
    );
    discRim.rotation.z = Math.PI * 0.5;
    discRim.position.y = discY;
    discRim.castShadow = true;
    g.add(discRim);

    const faceGeo = new THREE.CircleGeometry(0.222, 20);
    for (const sgn of [-1, 1]) {
      const face = new THREE.Mesh(faceGeo, busSignFaceMat);
      face.position.set(sgn * 0.020, discY, 0);
      face.rotation.y = sgn > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      g.add(face);
    }

    // Mid-height rectangular timetable box (jikokuhyo) facing toward street (+Z) & sidewalk (-Z)
    const boxY = 1.34;
    const ttBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.30, 0.44, 0.075),
      shelterSteelMat
    );
    ttBody.position.set(0, boxY, 0.035);
    ttBody.castShadow = true;
    g.add(ttBody);

    // Small rain hood over timetable box
    const ttHood = new THREE.Mesh(
      new THREE.BoxGeometry(0.33, 0.025, 0.11),
      aluminumTrimMat
    );
    ttHood.position.set(0, boxY + 0.23, 0.045);
    g.add(ttHood);

    const ttFace = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.39), timetableMat);
    ttFace.position.set(0, boxY, 0.076);
    g.add(ttFace);

    return g;
  }

  /**
   * Build the full East Avenue Japanese Bus Stop Shelter (basutei):
   * - Grounded concrete waiting pad (clear of Pocket Park & crosswalks)
   * - Glass/steel cantilevered rain canopy with LED ceiling strip
   * - Slatted cedar wooden waiting bench with center divider
   * - Softly glowing double-sided backlit ad panel (Citylight MUPI)
   * - Round blue-and-white Japanese bus stop pole sign with timetable box
   */
  function buildBusStopShelter() {
    const shelter = new THREE.Group();
    // Placed along East Avenue east verge at x = 44.62, z = -43.55
    // Clear of East Pocket Park (z >= -41.5), building north (z <= -45.3),
    // tree pit (z = -47.0), crosswalks (-25.2 / -52.1), and walkable lane (x <= 43.5).
    shelter.position.set(EAST_AVE_X + 4.62, 0, -43.55);
    // Rotate so local +Z faces -X (toward East Avenue) and local +X points north (-Z)
    shelter.rotation.y = -Math.PI * 0.5;

    const padH = 0.09;

    // 1. Grounded concrete waiting apron / curb platform
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(3.32, padH + 0.04, 1.72),
      concretePadMat
    );
    pad.position.set(0.05, padH * 0.5 - 0.02, 0.0);
    pad.receiveShadow = true;
    shelter.add(pad);

    // Tactile dark stone curb bevel along street-facing edge (+Z)
    const curbEdge = new THREE.Mesh(
      new THREE.BoxGeometry(3.34, padH + 0.01, 0.10),
      shelterSteelMat
    );
    curbEdge.position.set(0.05, padH * 0.5, 0.82);
    shelter.add(curbEdge);

    // 2. Dark steel rear structural posts & cantilevered canopy ribs
    const backZ = -0.52;
    const roofY = padH + 2.38;
    const postXs = [-1.18, 0.0, 1.12];

    for (const px of postXs) {
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 2.38, 0.075),
        shelterSteelMat
      );
      col.position.set(px, padH + 1.19, backZ);
      col.castShadow = true;
      col.receiveShadow = true;
      shelter.add(col);

      // Base anchor flange
      const flange = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.03, 0.14),
        darkMetalMat
      );
      flange.position.set(px, padH + 0.015, backZ);
      shelter.add(flange);

      // Cantilevered steel roof arm reaching over waiting area
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.075, 1.48),
        shelterSteelMat
      );
      rib.position.set(px, roofY - 0.02, 0.06);
      rib.rotation.x = -0.055; // Gentle rear rain runoff slope
      rib.castShadow = true;
      shelter.add(rib);

      // Diagonal knee brace supporting cantilever
      const brace = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.04, 0.56),
        shelterSteelMat
      );
      brace.position.set(px, roofY - 0.22, backZ + 0.24);
      brace.rotation.x = -0.68;
      shelter.add(brace);
    }

    // Horizontal steel beams & tempered glass rain canopy roof
    const roofFrameFront = new THREE.Mesh(
      new THREE.BoxGeometry(2.74, 0.085, 0.065),
      aluminumTrimMat
    );
    roofFrameFront.position.set(-0.03, roofY + 0.04, 0.78);
    shelter.add(roofFrameFront);

    const roofFrameBack = new THREE.Mesh(
      new THREE.BoxGeometry(2.74, 0.085, 0.065),
      shelterSteelMat
    );
    roofFrameBack.position.set(-0.03, roofY - 0.04, -0.66);
    shelter.add(roofFrameBack);

    for (const sx of [-1.37, 1.31]) {
      const sideTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.08, 1.50),
        aluminumTrimMat
      );
      sideTrim.position.set(sx, roofY, 0.06);
      sideTrim.rotation.x = -0.055;
      shelter.add(sideTrim);
    }

    // Tinted tempered glass canopy panes
    const canopyGlass = new THREE.Mesh(
      new THREE.BoxGeometry(2.64, 0.024, 1.42),
      canopyGlassMat
    );
    canopyGlass.position.set(-0.03, roofY + 0.02, 0.06);
    canopyGlass.rotation.x = -0.055;
    shelter.add(canopyGlass);

    // Under-canopy slim warm-white LED linear light bar
    const ledHousing = new THREE.Mesh(
      new THREE.BoxGeometry(1.72, 0.035, 0.08),
      aluminumTrimMat
    );
    ledHousing.position.set(0.02, roofY - 0.055, 0.16);
    shelter.add(ledHousing);

    const ledStrip = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, 0.018, 0.055),
      canopyLedMat
    );
    ledStrip.position.set(0.02, roofY - 0.075, 0.16);
    shelter.add(ledStrip);

    // 3. Rear glass windbreak panels with frosted safety stripe band
    const glassPanels = [
      { cx: -0.59, w: 1.08 },
      { cx: 0.56, w: 1.02 },
    ];
    for (const gp of glassPanels) {
      const pane = new THREE.Mesh(
        new THREE.BoxGeometry(gp.w, 1.88, 0.018),
        windbreakGlassMat
      );
      pane.position.set(gp.cx, padH + 1.18, backZ);
      shelter.add(pane);

      // Frosted eye-level safety stripe across glass
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(gp.w - 0.02, 0.14),
        frostedBandMat
      );
      stripe.position.set(gp.cx, padH + 1.24, backZ + 0.012);
      shelter.add(stripe);

      // Upper & lower horizontal transom rails
      for (const ty of [padH + 0.24, padH + 2.12]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(gp.w + 0.04, 0.04, 0.045),
          shelterSteelMat
        );
        rail.position.set(gp.cx, ty, backZ);
        shelter.add(rail);
      }
    }

    // 4. Slatted Wooden Waiting Bench (centered under canopy)
    const benchW = 1.66;
    const benchX = 0.20;
    const benchZ = -0.14;
    const seatY = padH + 0.45;

    // Steel bench legs
    for (const lx of [benchX - 0.66, benchX + 0.66]) {
      const legFront = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.45, 0.05),
        shelterSteelMat
      );
      legFront.position.set(lx, padH + 0.225, benchZ + 0.17);
      legFront.castShadow = true;
      shelter.add(legFront);

      const legBack = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.86, 0.05),
        shelterSteelMat
      );
      legBack.position.set(lx, padH + 0.43, benchZ - 0.19);
      legBack.castShadow = true;
      shelter.add(legBack);

      const crossbar = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.045, 0.40),
        shelterSteelMat
      );
      crossbar.position.set(lx, seatY - 0.03, benchZ - 0.01);
      shelter.add(crossbar);
    }

    // 4 slatted wooden seat planks
    for (let i = 0; i < 4; i++) {
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(benchW, 0.032, 0.088),
        benchWoodMat
      );
      plank.position.set(benchX, seatY, benchZ - 0.14 + i * 0.098);
      plank.castShadow = true;
      plank.receiveShadow = true;
      shelter.add(plank);
    }

    // 2 slatted wooden backrest planks
    for (let i = 0; i < 2; i++) {
      const backPlank = new THREE.Mesh(
        new THREE.BoxGeometry(benchW, 0.11, 0.028),
        benchWoodMat
      );
      backPlank.position.set(benchX, seatY + 0.22 + i * 0.14, benchZ - 0.195);
      backPlank.rotation.x = -0.10;
      backPlank.castShadow = true;
      shelter.add(backPlank);
    }

    // Classic Japanese center steel armrest divider loop
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(benchX, seatY + 0.01, benchZ + 0.16),
      new THREE.Vector3(benchX, seatY + 0.18, benchZ + 0.12),
      new THREE.Vector3(benchX, seatY + 0.20, benchZ - 0.12),
      new THREE.Vector3(benchX, seatY + 0.08, benchZ - 0.18),
    ]);
    const armLoop = new THREE.Mesh(
      new THREE.TubeGeometry(armCurve, 10, 0.015, 6, false),
      aluminumTrimMat
    );
    shelter.add(armLoop);

    // 5. Softly Glowing Vertical Backlit Advertisement Panel (Citylight MUPI) on south end (-X)
    const adX = -1.24;
    const adZ = 0.04;
    const adH = 1.74;
    const adD = 1.08;
    const adBaseY = padH + 0.28;

    // Support plinth legs
    for (const lz of [-0.36, 0.36]) {
      const foot = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.28, 0.10),
        shelterSteelMat
      );
      foot.position.set(adX, padH + 0.14, adZ + lz);
      shelter.add(foot);
    }

    // Slim aluminum lightbox cabinet
    const adCabinet = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, adH, adD),
      shelterSteelMat
    );
    adCabinet.position.set(adX, adBaseY + adH * 0.5, adZ);
    adCabinet.castShadow = true;
    shelter.add(adCabinet);

    // Metallic bezel trim
    const adTrimTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.045, adD + 0.03),
      aluminumTrimMat
    );
    adTrimTop.position.set(adX, adBaseY + adH + 0.01, adZ);
    shelter.add(adTrimTop);

    // Double-sided glowing backlit poster faces (visible walking north or south along East Ave!)
    const adFaceGeo = new THREE.PlaneGeometry(adD - 0.12, adH - 0.14);
    for (const sgn of [-1, 1]) {
      const poster = new THREE.Mesh(adFaceGeo, busAdPanelMat);
      poster.position.set(adX + sgn * 0.068, adBaseY + adH * 0.5, adZ);
      poster.rotation.y = sgn > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      shelter.add(poster);
    }

    // 6. Iconic Round Blue-and-White Japanese Bus-Stop Pole Sign with Timetable Box
    const busPole = buildBusStopPole();
    busPole.position.set(1.42, padH, 0.50);
    shelter.add(busPole);

    group.add(shelter);

    // Register soft warm-white bus shelter glow into LightPool (zero fixed shader overhead!)
    shelter.updateMatrixWorld(true);
    const shelterLightPos = new THREE.Vector3(0.0, roofY - 0.22, 0.25).applyMatrix4(
      shelter.matrixWorld
    );
    if (lightPool) {
      lightPool.registerLight({
        position: shelterLightPos,
        color: 0xffe4c4,
        intensity: 11.5,
        distance: 13.5,
        decay: 1.8,
        nightOnly: true,
        dayScale: 0.08,
      });
    }

    // Subtle night glow halo under the bus shelter LED bar
    if (textures.glowSprite) {
      const spMat = new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: 0xffdeb4,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spMat);
      sp.position.copy(shelterLightPos);
      sp.scale.set(1.5, 1.1, 1);
      sp.userData.noMerge = true;
      group.add(sp);
      dynamicSprites.push({ sprite: sp, baseOpacity: 0.42 });
    }

    // Opposing southbound bus-stop pole sign on the west curb of East Avenue
    // Nestled cleanly in the open verge gap at (36.05, 0.02, -36.4)
    const oppPole = buildBusStopPole();
    oppPole.position.set(EAST_AVE_X - 3.95, 0.02, -36.4);
    oppPole.rotation.y = Math.PI * 0.5; // Faces +X toward East Avenue
    group.add(oppPole);
  }

  buildBusStopShelter();

  // =========================================================================
  // 3. WHITE JAPANESE STEEL GUARDRAIL FENCES (GADOREIRU) AT CURVED CORNERS
  // =========================================================================
  const grPostGeo = new THREE.CylinderGeometry(0.030, 0.032, 0.82, 8);
  const grFlangeGeo = new THREE.CylinderGeometry(0.064, 0.070, 0.032, 8);
  const grCapGeo = new THREE.SphereGeometry(0.032, 8, 6);
  const grRedBandGeo = new THREE.CylinderGeometry(0.033, 0.033, 0.055, 8);
  const grPicketGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.38, 6);

  /**
   * Build an authentic white Japanese tubular steel pedestrian guardrail fence
   * following a smooth curved corner path in (x, z).
   */
  function addCurvedGuardrail(pointsXZ, baseY = 0.02) {
    if (!pointsXZ || pointsXZ.length < 2) return;

    const pts3 = pointsXZ.map(([x, z]) => new THREE.Vector3(x, baseY, z));
    const curve = new THREE.CatmullRomCurve3(pts3, false, 'centripetal', 0.45);
    const totalLen = curve.getLength();
    const segs = Math.max(10, Math.round(totalLen * 6));

    // Upper main white steel pipe rail (y = +0.76) & lower rail (y = +0.38) + slim middle bar (+0.57)
    const railSpecs = [
      { dy: 0.76, r: 0.026 },
      { dy: 0.57, r: 0.012 },
      { dy: 0.38, r: 0.022 },
    ];
    for (const rs of railSpecs) {
      const liftedPts = curve.getPoints(segs).map((p) => new THREE.Vector3(p.x, p.y + rs.dy, p.z));
      const railCurve = new THREE.CatmullRomCurve3(liftedPts);
      const railGeo = new THREE.TubeGeometry(railCurve, segs, rs.r, 7, false);
      const railMesh = new THREE.Mesh(railGeo, whiteEnamelMat);
      railMesh.castShadow = true;
      railMesh.receiveShadow = true;
      group.add(railMesh);
    }

    // Evenly spaced vertical posts with bolted base flanges, dome caps & red reflective end bands
    const postCount = Math.max(2, Math.round(totalLen / 1.25));

    for (let i = 0; i <= postCount; i++) {
      const t = i / postCount;
      const p = curve.getPointAt(t);

      const post = new THREE.Mesh(grPostGeo, whiteEnamelMat);
      post.position.set(p.x, p.y + 0.40, p.z);
      post.castShadow = true;
      post.receiveShadow = true;
      group.add(post);

      const flange = new THREE.Mesh(grFlangeGeo, darkMetalMat);
      flange.position.set(p.x, p.y + 0.012, p.z);
      group.add(flange);

      const cap = new THREE.Mesh(grCapGeo, whiteEnamelMat);
      cap.position.set(p.x, p.y + 0.81, p.z);
      group.add(cap);

      // Subtle Japanese red reflective safety collar on end posts
      if (i === 0 || i === postCount) {
        const band = new THREE.Mesh(grRedBandGeo, guardrailReflectRedMat);
        band.position.set(p.x, p.y + 0.71, p.z);
        group.add(band);
      }
    }

    // Subtle slim vertical picket balusters between posts (classic Japanese urban sidewalk rail motif)
    const picketCount = Math.max(3, Math.round(totalLen / 0.42));
    for (let i = 1; i < picketCount; i++) {
      const t = i / picketCount;
      const p = curve.getPointAt(t);
      const picket = new THREE.Mesh(grPicketGeo, whiteEnamelMat);
      picket.position.set(p.x, p.y + 0.57, p.z);
      group.add(picket);
    }
  }

  // --- Shotengai x East Avenue curved corners (clear of crosswalks, signals & tenji ramps) ---
  // NW corner
  addCurvedGuardrail(
    [
      [31.4, CROSS_SOUTH_Z - 3.65],
      [33.8, CROSS_SOUTH_Z - 3.65],
      [34.8, CROSS_SOUTH_Z - 4.10],
      [35.45, CROSS_SOUTH_Z - 5.05],
      [35.60, CROSS_SOUTH_Z - 6.45],
    ],
    0.04
  );
  // SE corner
  addCurvedGuardrail(
    [
      [EAST_AVE_X + 4.05, CROSS_SOUTH_Z + 6.6],
      [EAST_AVE_X + 4.10, CROSS_SOUTH_Z + 4.8],
      [EAST_AVE_X + 4.65, CROSS_SOUTH_Z + 3.9],
      [EAST_AVE_X + 5.65, CROSS_SOUTH_Z + 3.55],
      [EAST_AVE_X + 7.2, CROSS_SOUTH_Z + 3.52],
    ],
    0.02
  );
  // NE corner (stops cleanly before nobori at z = -25.5)
  addCurvedGuardrail(
    [
      [EAST_AVE_X + 7.2, CROSS_SOUTH_Z - 3.50],
      [EAST_AVE_X + 5.5, CROSS_SOUTH_Z - 3.52],
      [EAST_AVE_X + 4.6, CROSS_SOUTH_Z - 3.80],
      [EAST_AVE_X + 4.2, CROSS_SOUTH_Z - 4.15],
    ],
    0.02
  );

  // --- Shotengai x West Backstreet (all 4 curved corners!) ---
  // NE corner
  addCurvedGuardrail(
    [
      [WEST_LANE_X + 2.55, CROSS_SOUTH_Z - 6.5],
      [WEST_LANE_X + 2.58, CROSS_SOUTH_Z - 4.5],
      [WEST_LANE_X + 3.05, CROSS_SOUTH_Z - 3.70],
      [WEST_LANE_X + 4.05, CROSS_SOUTH_Z - 3.42],
      [WEST_LANE_X + 6.2, CROSS_SOUTH_Z - 3.42],
    ],
    0.02
  );
  // SE corner (ends cleanly west of utility pole at x = -34.0)
  addCurvedGuardrail(
    [
      [WEST_LANE_X + 2.55, CROSS_SOUTH_Z + 6.3],
      [WEST_LANE_X + 2.58, CROSS_SOUTH_Z + 4.5],
      [WEST_LANE_X + 2.98, CROSS_SOUTH_Z + 3.78],
      [WEST_LANE_X + 3.52, CROSS_SOUTH_Z + 3.45],
    ],
    0.02
  );
  // NW corner
  addCurvedGuardrail(
    [
      [WEST_LANE_X - 2.55, CROSS_SOUTH_Z - 6.3],
      [WEST_LANE_X - 2.58, CROSS_SOUTH_Z - 4.4],
      [WEST_LANE_X - 3.05, CROSS_SOUTH_Z - 3.68],
      [WEST_LANE_X - 3.95, CROSS_SOUTH_Z - 3.42],
      [WEST_LANE_X - 5.4, CROSS_SOUTH_Z - 3.42],
    ],
    0.02
  );
  // SW corner
  addCurvedGuardrail(
    [
      [WEST_LANE_X - 2.55, CROSS_SOUTH_Z + 6.1],
      [WEST_LANE_X - 2.58, CROSS_SOUTH_Z + 4.3],
      [WEST_LANE_X - 3.05, CROSS_SOUTH_Z + 3.68],
      [WEST_LANE_X - 3.95, CROSS_SOUTH_Z + 3.42],
      [WEST_LANE_X - 5.4, CROSS_SOUTH_Z + 3.42],
    ],
    0.02
  );

  // --- Shotengai x Main Alley compact curved corner guardrails (clear of crosswalks & tenji!) ---
  // NE corner wedge
  addCurvedGuardrail(
    [
      [2.38, CROSS_SOUTH_Z - 6.1],
      [2.42, CROSS_SOUTH_Z - 4.55],
      [2.82, CROSS_SOUTH_Z - 3.85],
      [3.55, CROSS_SOUTH_Z - 3.55],
    ],
    0.02
  );
  // SE corner wedge
  addCurvedGuardrail(
    [
      [2.38, CROSS_SOUTH_Z + 6.1],
      [2.42, CROSS_SOUTH_Z + 4.55],
      [2.82, CROSS_SOUTH_Z + 3.85],
      [3.55, CROSS_SOUTH_Z + 3.55],
    ],
    0.02
  );
  // SW corner wedge
  addCurvedGuardrail(
    [
      [-2.38, CROSS_SOUTH_Z + 6.1],
      [-2.42, CROSS_SOUTH_Z + 4.55],
      [-2.82, CROSS_SOUTH_Z + 3.85],
      [-3.45, CROSS_SOUTH_Z + 3.55],
    ],
    0.02
  );

  // --- Canal Boulevard curved corners (East Ave & West Backstreet) ---
  // East Ave x Canal Blvd SW corner (inside utility pole at 36.0, -52.9)
  addCurvedGuardrail(
    [
      [EAST_AVE_X - 4.35, CROSS_NORTH_Z + 6.9],
      [EAST_AVE_X - 4.40, CROSS_NORTH_Z + 5.0],
      [EAST_AVE_X - 4.95, CROSS_NORTH_Z + 4.10],
      [EAST_AVE_X - 6.0, CROSS_NORTH_Z + 3.78],
      [EAST_AVE_X - 8.5, CROSS_NORTH_Z + 3.76],
    ],
    0.04
  );
  // East Ave x Canal Blvd SE corner
  addCurvedGuardrail(
    [
      [EAST_AVE_X + 4.05, CROSS_NORTH_Z + 6.8],
      [EAST_AVE_X + 4.10, CROSS_NORTH_Z + 4.9],
      [EAST_AVE_X + 4.65, CROSS_NORTH_Z + 4.05],
      [EAST_AVE_X + 5.7, CROSS_NORTH_Z + 3.75],
      [EAST_AVE_X + 7.8, CROSS_NORTH_Z + 3.75],
    ],
    0.02
  );
  // West Backstreet x Canal Blvd SW corner
  addCurvedGuardrail(
    [
      [WEST_LANE_X - 2.55, CROSS_NORTH_Z + 6.8],
      [WEST_LANE_X - 2.60, CROSS_NORTH_Z + 4.9],
      [WEST_LANE_X - 3.15, CROSS_NORTH_Z + 4.05],
      [WEST_LANE_X - 4.2, CROSS_NORTH_Z + 3.75],
      [WEST_LANE_X - 6.2, CROSS_NORTH_Z + 3.75],
    ],
    0.02
  );

  // Mid-block Shotengai pedestrian curb pipe sections (clear of driveways & trees)
  addCurvedGuardrail(
    [
      [18.2, CROSS_SOUTH_Z + 3.50],
      [20.6, CROSS_SOUTH_Z + 3.50],
      [23.0, CROSS_SOUTH_Z + 3.50],
    ],
    0.085
  );
  addCurvedGuardrail(
    [
      [-25.8, CROSS_SOUTH_Z - 3.50],
      [-23.4, CROSS_SOUTH_Z - 3.50],
      [-21.0, CROSS_SOUTH_Z - 3.50],
    ],
    0.085
  );

  // =========================================================================
  // 4. ORANGE-RIMMED CONVEX STREET SAFETY MIRRORS (KABU-MIRA)
  // =========================================================================

  /**
   * Build a single convex mirror head assembly with safety-orange rim,
   * projecting rain visor hood, back shell, and high-gloss convex glass.
   */
  function createMirrorHead() {
    const head = new THREE.Group();

    // Bright safety-orange outer torus rim
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.30, 0.032, 8, 20),
      safetyOrangeMat
    );
    head.add(rim);

    // Projecting curved rain visor hood along the upper semicircle (+Y arch over +Z face)
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.325, 0.325, 0.14, 16, 1, true, Math.PI * 0.5, Math.PI),
      safetyOrangeMat
    );
    visor.rotation.x = Math.PI * 0.5;
    visor.position.z = 0.05;
    head.add(visor);

    // Ribbed orange rear dish housing
    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(0.30, 0.23, 0.065, 18),
      safetyOrangeMat
    );
    back.rotation.x = Math.PI * 0.5;
    back.position.z = -0.032;
    back.castShadow = true;
    head.add(back);

    // Steel mounting clamp behind mirror head
    const clamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.09, 0.12),
      galvSteelMat
    );
    clamp.position.z = -0.10;
    head.add(clamp);

    // High-gloss spherical convex mirror dish
    const mirrorGeo = new THREE.SphereGeometry(0.52, 18, 10, 0, Math.PI * 2, 0, 0.61);
    mirrorGeo.rotateX(Math.PI * 0.5);
    const mirror = new THREE.Mesh(mirrorGeo, convexMirrorMat);
    mirror.position.z = -0.425;
    head.add(mirror);

    return head;
  }

  /**
   * Build a tall striped Japanese convex street safety mirror pole (kabu-mira),
   * optionally with twin angled mirror heads for 4-way blind corners.
   */
  function addConvexSafetyMirror(x, z, yaw, dual = false) {
    const g = new THREE.Group();
    g.position.set(x, 0.02, z);
    g.rotation.y = yaw;

    // Grounded concrete collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.11, 0.18, 10),
      concretePadMat
    );
    collar.position.y = 0.06;
    g.add(collar);

    // Tall galvanized steel pole (y = 0 to 3.42)
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.044, 3.42, 10),
      galvSteelMat
    );
    pole.position.y = 1.71;
    pole.castShadow = true;
    g.add(pole);

    // Pole rain cap
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 8, 6),
      safetyOrangeMat
    );
    cap.position.y = 3.42;
    g.add(cap);

    // Yellow-and-black diagonal reflective stripe sleeve (y = 0.88 to 1.78)
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.048, 0.90, 10, 1, true),
      mirrorStripeMat
    );
    band.position.y = 1.33;
    g.add(band);

    // White-and-red Japanese "注意" (CAUTION) plate mounted beneath mirror head
    const plateBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.16, 0.016),
      whiteEnamelMat
    );
    plateBack.position.set(0, 2.38, 0.055);
    g.add(plateBack);

    const plateFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.30, 0.145),
      cautionPlateMat
    );
    plateFace.position.set(0, 2.38, 0.065);
    g.add(plateFace);

    if (dual) {
      // Twin-angle fork bracket for 4-way blind corner visibility
      const crossArm = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.045, 0.045),
        galvSteelMat
      );
      crossArm.position.set(0, 3.04, 0.04);
      g.add(crossArm);

      for (const sgn of [-1, 1]) {
        const head = createMirrorHead();
        head.position.set(sgn * 0.34, 3.06, 0.14);
        head.rotation.y = sgn * 0.48;
        head.rotation.x = 0.15;
        g.add(head);
      }
    } else {
      const head = createMirrorHead();
      head.position.set(0, 3.04, 0.14);
      head.rotation.x = 0.14;
      g.add(head);
    }

    group.add(g);
  }

  // Shotengai & West Backstreet corners (verified clear of signals, poles, nobori & walkable lanes!)
  addConvexSafetyMirror(WEST_LANE_X + 2.75, CROSS_SOUTH_Z - 3.55, -Math.PI * 0.75, true);  // Shotengai x West Backstreet NE (twin!)
  addConvexSafetyMirror(WEST_LANE_X - 2.75, CROSS_SOUTH_Z + 3.55, Math.PI * 0.25, false);  // Shotengai x West Backstreet SW
  addConvexSafetyMirror(-2.45, CROSS_SOUTH_Z - 3.55, Math.PI * 0.22, false);               // Shotengai x Main Alley NW
  addConvexSafetyMirror(EAST_AVE_X + 4.22, CROSS_SOUTH_Z - 3.45, -Math.PI * 0.72, false);  // Shotengai x East Ave NE
  addConvexSafetyMirror(WEST_LANE_X - 2.72, CROSS_NORTH_Z + 3.82, Math.PI * 0.24, true);   // West Backstreet x Canal Blvd SW (twin!)
  addConvexSafetyMirror(WEST_LANE_X + 2.72, -9.2, -Math.PI * 0.32, false);                 // West Backstreet south blind corner

  // =========================================================================
  // 5. PARKED JAPANESE MAMACHARI BICYCLES IN NEAT SIDE-STREET RACKS
  // =========================================================================
  const bikeWheelR = 0.31;
  const bikeTireGeo = new THREE.TorusGeometry(bikeWheelR - 0.020, 0.020, 6, 14);
  const bikeRimGeo = new THREE.TorusGeometry(bikeWheelR - 0.040, 0.007, 5, 14);
  const bikeSpokeGeo = new THREE.CylinderGeometry(0.0022, 0.0022, (bikeWheelR - 0.048) * 2, 4);
  const bikeFenderGeo = new THREE.TorusGeometry(bikeWheelR + 0.010, 0.015, 5, 10, Math.PI * 0.92);
  const bikeUnitTubeGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
  const bikeGripGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.10, 6);
  const bikeSaddleGeo = new THREE.BoxGeometry(0.22, 0.06, 0.16);
  const bikeBasketGeo = new THREE.BoxGeometry(0.25, 0.21, 0.31);
  const bikeBasketRimGeo = new THREE.BoxGeometry(0.27, 0.018, 0.33);
  const bikeRearRackGeo = new THREE.BoxGeometry(0.36, 0.022, 0.15);
  const bikeChainGuardGeo = new THREE.BoxGeometry(0.46, 0.10, 0.03);
  const rackHoopGeo = new THREE.TorusGeometry(0.16, 0.013, 6, 12, Math.PI);
  const rackSignPostGeo = new THREE.CylinderGeometry(0.018, 0.020, 1.38, 8);
  const rackSignBoardGeo = new THREE.BoxGeometry(0.28, 0.35, 0.018);
  const rackSignFaceGeo = new THREE.PlaneGeometry(0.26, 0.33);
  const UP_VEC = new THREE.Vector3(0, 1, 0);

  /**
   * Build a grounded Japanese mamachari commuter bicycle with step-through frame,
   * mudguard fenders, front wire shopping basket, rear rack & upright handlebars.
   */
  function buildMamachariBike(frameMat, leanSign = 1) {
    const bike = new THREE.Group();
    const wheelR = bikeWheelR;

    // Front (+X) & rear (-X) wheels grounded strictly at y = wheelR (bottom at y = 0)
    for (const wx of [-0.52, 0.52]) {
      const tire = new THREE.Mesh(bikeTireGeo, rubberMat);
      tire.position.set(wx, wheelR, 0);
      tire.castShadow = true;
      bike.add(tire);

      const rim = new THREE.Mesh(bikeRimGeo, chromeMat);
      rim.position.set(wx, wheelR, 0);
      bike.add(rim);

      for (let s = 0; s < 5; s++) {
        const sp = new THREE.Mesh(bikeSpokeGeo, chromeMat);
        sp.position.set(wx, wheelR, 0);
        sp.rotation.z = (s * Math.PI) / 5;
        bike.add(sp);
      }

      // Curved painted mudguard fender over each wheel
      const fender = new THREE.Mesh(bikeFenderGeo, frameMat);
      fender.position.set(wx, wheelR, 0);
      fender.rotation.z = wx < 0 ? 0.20 : -0.10;
      bike.add(fender);
    }

    const addTube = (p1, p2, r = 0.014, mat = frameMat) => {
      const v1 = new THREE.Vector3(...p1);
      const v2 = new THREE.Vector3(...p2);
      const len = v1.distanceTo(v2);
      const mesh = new THREE.Mesh(bikeUnitTubeGeo, mat);
      mesh.scale.set(r, len, r);
      mesh.position.copy(v1).add(v2).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(UP_VEC, v2.sub(v1).normalize());
      bike.add(mesh);
    };

    // Classic Japanese step-through mamachari frame geometry
    addTube([-0.52, wheelR, 0], [-0.15, 0.74, 0], 0.013); // seat stay
    addTube([-0.52, wheelR, 0], [-0.04, 0.29, 0], 0.013); // chain stay
    addTube([-0.04, 0.29, 0], [-0.18, 0.84, 0], 0.015);   // seat tube
    addTube([-0.04, 0.29, 0], [0.38, 0.66, 0], 0.016);    // low step-through down tube
    addTube([0.04, 0.44, 0], [0.40, 0.77, 0], 0.012);     // parallel upper step tube
    addTube([0.52, wheelR, 0], [0.38, 0.92, 0], 0.014);   // front fork + steerer

    // Swept-back upright commuter handlebars + rubber grips
    addTube([0.36, 0.92, -0.24], [0.36, 0.92, 0.24], 0.011, chromeMat);
    for (const gz of [-0.21, 0.21]) {
      const grip = new THREE.Mesh(bikeGripGeo, rubberMat);
      grip.rotation.x = Math.PI * 0.5;
      grip.position.set(0.32, 0.92, gz);
      grip.rotation.y = gz > 0 ? -0.35 : 0.35;
      bike.add(grip);
    }

    // Saddle
    const saddle = new THREE.Mesh(bikeSaddleGeo, saddleBrownMat);
    saddle.position.set(-0.20, 0.87, 0);
    bike.add(saddle);

    // Iconic front mesh shopping basket
    const basket = new THREE.Mesh(bikeBasketGeo, darkMetalMat);
    basket.position.set(0.54, 0.77, 0);
    basket.castShadow = true;
    bike.add(basket);

    // Chrome basket rim
    const basketRim = new THREE.Mesh(bikeBasketRimGeo, chromeMat);
    basketRim.position.set(0.54, 0.875, 0);
    bike.add(basketRim);

    // Rear steel luggage carrier rack
    const rearRack = new THREE.Mesh(bikeRearRackGeo, chromeMat);
    rearRack.position.set(-0.50, 0.67, 0);
    bike.add(rearRack);

    // Chain guard cover
    const chainGuard = new THREE.Mesh(bikeChainGuardGeo, frameMat);
    chainGuard.position.set(-0.27, 0.30, 0.035);
    bike.add(chainGuard);

    // Twin-leg kickstand grounded at rear hub
    for (const kz of [-0.11, 0.11]) {
      addTube([-0.52, wheelR, kz * 0.4], [-0.58, 0.01, kz], 0.008, chromeMat);
    }

    // Subtle natural lean inside wheel rack
    bike.rotation.x = leanSign * 0.04;
    return bike;
  }

  /**
   * Build a neat galvanized-steel Japanese side-street bicycle rack with
   * parked mamachari bikes and an optional blue "駐輪場" parking sign post.
   */
  function addBikeRackStation({
    x,
    z,
    yaw = 0,
    slots = 4,
    slotSpacing = 0.60,
    bikeAngle = 0,
    occupiedMask = null,
    withSign = true,
    baseY = 0.02,
  }) {
    const rack = new THREE.Group();
    rack.position.set(x, baseY, z);
    rack.rotation.y = yaw;

    const totalW = (slots - 1) * slotSpacing + 0.50;

    // Grounded galvanized base bar along local X
    const baseBar = new THREE.Mesh(
      new THREE.BoxGeometry(totalW, 0.032, 0.08),
      galvSteelMat
    );
    baseBar.position.set(0, 0.016, -0.46);
    baseBar.receiveShadow = true;
    rack.add(baseBar);

    const rearBar = new THREE.Mesh(
      new THREE.BoxGeometry(totalW, 0.024, 0.05),
      galvSteelMat
    );
    rearBar.position.set(0, 0.012, -0.64);
    rack.add(rearBar);

    // Individual U-shaped tubular wheel-holder hoops
    for (let i = 0; i < slots; i++) {
      const sx = (i - (slots - 1) * 0.5) * slotSpacing;

      const hoop = new THREE.Mesh(rackHoopGeo, galvSteelMat);
      hoop.position.set(sx, 0.02, -0.52);
      hoop.rotation.y = Math.PI * 0.5 + bikeAngle;
      rack.add(hoop);

      const isOccupied = occupiedMask ? occupiedMask[i] : rand() < 0.78;
      if (isOccupied) {
        const fMat = bikeFrameMats[Math.floor(rand() * bikeFrameMats.length)];
        const bike = buildMamachariBike(fMat, i % 2 === 0 ? 1 : -1);
        // Pivot around the front wheel (+0.52 in bike-local X) so the front tire sits dead-center in the hoop
        const theta = Math.PI * 0.5 + bikeAngle + (rand() - 0.5) * 0.06;
        bike.rotation.y = theta;
        bike.position.set(
          sx - 0.52 * Math.cos(theta),
          0,
          -0.52 + 0.52 * Math.sin(theta) + (rand() - 0.5) * 0.04
        );
        rack.add(bike);
      }
    }

    // Compact Japanese blue "駐輪場 / P" bicycle parking sign post at one end of rack
    if (withSign) {
      const signX = totalW * 0.5 + 0.14;
      const signZ = -0.52;
      const post = new THREE.Mesh(rackSignPostGeo, galvSteelMat);
      post.position.set(signX, 0.69, signZ);
      post.castShadow = true;
      rack.add(post);

      const board = new THREE.Mesh(rackSignBoardGeo, whiteEnamelMat);
      board.position.set(signX, 1.24, signZ);
      rack.add(board);

      for (const sgn of [-1, 1]) {
        const face = new THREE.Mesh(rackSignFaceGeo, bikeParkingSignMat);
        face.position.set(signX, 1.24, signZ + sgn * 0.011);
        face.rotation.y = sgn > 0 ? 0 : Math.PI;
        rack.add(face);
      }
    }

    group.add(rack);
  }

  // 1) Konbini East Side-Street Bike Rack (tucked neatly beside Konbini east wall x = 15.4,
  //    angled echelon so bikes fit cleanly inside x ∈ [15.45, 16.95], clear of bush at (16.8, -17.2)!)
  addBikeRackStation({
    x: 16.12,
    z: -14.75,
    yaw: Math.PI * 0.5, // Base rail along Konbini east wall (local -Z -> -X toward Konbini wall!)
    slots: 4,
    slotSpacing: 0.64,
    bikeAngle: -0.45, // Echelon angle keeping X footprint compact (~1.2m) & visible from Shotengai
    occupiedMask: [true, true, false, true],
    withSign: true,
    baseY: 0.02,
  });

  // 2) Shotengai North Side-Street Bike Rack (across from Konbini, tucked neatly in shop alley gap)
  addBikeRackStation({
    x: 15.88,
    z: -26.35,
    yaw: -Math.PI * 0.5,
    slots: 3,
    slotSpacing: 0.62,
    bikeAngle: 0.38,
    occupiedMask: [true, true, true],
    withSign: false,
    baseY: 0.02,
  });

  // 3) West Backstreet Bike Rack #1 (North of Shotengai, wide open east verge apron)
  addBikeRackStation({
    x: WEST_LANE_X + 3.55,
    z: -26.35,
    yaw: -Math.PI * 0.5, // Bikes face out toward West Backstreet (-X)
    slots: 4,
    slotSpacing: 0.60,
    bikeAngle: 0.0,
    occupiedMask: [true, true, false, true],
    withSign: true,
    baseY: 0.02,
  });

  // 4) West Backstreet Bike Rack #2 (South of Shotengai, east residential verge apron)
  addBikeRackStation({
    x: WEST_LANE_X + 3.55,
    z: -14.95,
    yaw: -Math.PI * 0.5,
    slots: 3,
    slotSpacing: 0.60,
    bikeAngle: 0.0,
    occupiedMask: [true, false, true],
    withSign: true,
    baseY: 0.02,
  });

  // 5) West Backstreet Residential Gap Rack (between north residential houses at z = -46.1)
  addBikeRackStation({
    x: WEST_LANE_X + 3.35,
    z: -46.15,
    yaw: -Math.PI * 0.5,
    slots: 2,
    slotSpacing: 0.58,
    bikeAngle: 0.0,
    occupiedMask: [true, true],
    withSign: false,
    baseY: 0.02,
  });

  // =========================================================================
  // 6. VENDING MACHINE RECYCLING BINS (RISAIKURU BOKKUSU)
  // =========================================================================
  const binPlinthGeo = new THREE.BoxGeometry(0.44, 0.09, 0.44);
  const binBodyGeo = new THREE.BoxGeometry(0.42, 0.68, 0.42);
  const binFrontGeo = new THREE.PlaneGeometry(0.39, 0.62);
  const binHoodGeo = new THREE.BoxGeometry(0.44, 0.24, 0.43);
  const binCapGeo = new THREE.BoxGeometry(0.46, 0.04, 0.46);
  const binRingGeo = new THREE.TorusGeometry(0.056, 0.012, 6, 14);
  const binHoleGeo = new THREE.CircleGeometry(0.050, 12);

  /**
   * Build an authentic Japanese beverage vending machine recycling bin with
   * sloped weather hood, twin color-coded PET/can circular drop holes & label.
   */
  function addVendingRecycleBin(x, z, yaw = 0, baseY = 0.02) {
    const bin = new THREE.Group();
    bin.position.set(x, baseY, z);
    bin.rotation.y = yaw;

    // Dark weighted rubber plinth (extends slightly below 0 so it never floats on sloped aprons)
    const plinth = new THREE.Mesh(binPlinthGeo, darkMetalMat);
    plinth.position.y = 0.025;
    bin.add(plinth);

    // Main off-white bin body
    const body = new THREE.Mesh(binBodyGeo, recycleBodyMat);
    body.position.y = 0.40;
    body.castShadow = true;
    body.receiveShadow = true;
    bin.add(body);

    // Crisp labeled front graphic panel (+Z)
    const frontLabel = new THREE.Mesh(binFrontGeo, recycleFrontMat);
    frontLabel.position.set(0, 0.40, 0.212);
    bin.add(frontLabel);

    // Sloped upper hood lid housing the twin bottle/can drop chutes
    const hood = new THREE.Mesh(binHoodGeo, recycleBodyMat);
    hood.position.set(0, 0.83, -0.01);
    hood.castShadow = true;
    bin.add(hood);

    // Slanted top rain cap
    const topCap = new THREE.Mesh(binCapGeo, galvSteelMat);
    topCap.position.set(0, 0.96, -0.01);
    topCap.rotation.x = 0.10;
    bin.add(topCap);

    // Twin round drop holes on upper front face: Left = PET (blue), Right = Can (red-orange)
    for (const [hx, rMat] of [
      [-0.105, recycleRingBlueMat],
      [0.105, recycleRingRedMat],
    ]) {
      const hole = new THREE.Mesh(binHoleGeo, darkHoleMat);
      hole.position.set(hx, 0.83, 0.207);
      bin.add(hole);

      const ring = new THREE.Mesh(binRingGeo, rMat);
      ring.position.set(hx, 0.83, 0.210);
      bin.add(ring);
    }

    group.add(bin);
  }

  // Paired neatly beside EVERY vending machine placed in townDistrict.js:
  addVendingRecycleBin(-2.92, CROSS_SOUTH_Z + 3.55, Math.PI, 0.02);          // Beside (-4.8 & -3.7, -17.45) pair
  addVendingRecycleBin(17.02, CROSS_SOUTH_Z - 3.55, 0, 0.085);               // Beside (16.2, -24.55) on Shotengai north curb
  addVendingRecycleBin(WEST_LANE_X + 2.95, -31.18, -Math.PI * 0.5, 0.02);    // Beside (-35.05, -32.0) on West Backstreet
  addVendingRecycleBin(EAST_AVE_X + 4.10, -26.38, -Math.PI * 0.5, 0.02);     // Beside (44.1, -27.2) on East Ave
  addVendingRecycleBin(EAST_AVE_X - 4.10, -45.18, Math.PI * 0.5, 0.02);      // Beside (35.9, -46.0) on East Ave west side
  addVendingRecycleBin(-5.68, CROSS_NORTH_Z + 3.80, Math.PI, 0.085);         // Beside (-6.5, -52.7) on Canal Blvd curb

  // =========================================================================
  // 7. WHITE-AND-RED STRIPED STREET BOLLARDS PROTECTING CORNER POLES
  // =========================================================================
  const bollardShaftGeo = new THREE.CylinderGeometry(0.048, 0.050, 0.72, 10);
  const bollardBaseGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.05, 10);
  const bollardDomeGeo = new THREE.SphereGeometry(0.049, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);

  function addStripedBollard(x, z, baseY = 0.02) {
    const b = new THREE.Group();
    b.position.set(x, baseY, z);

    const base = new THREE.Mesh(bollardBaseGeo, darkMetalMat);
    base.position.y = 0.01;
    b.add(base);

    const shaft = new THREE.Mesh(bollardShaftGeo, bollardStripeMat);
    shaft.position.y = 0.39;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    b.add(shaft);

    const dome = new THREE.Mesh(bollardDomeGeo, bollardCapRedMat);
    dome.position.y = 0.75;
    b.add(dome);

    group.add(b);
  }

  // Protective white-and-red bollard pairs flanking corner utility poles & traffic signals
  // (strictly outside walkable lanes and crosswalk openings!)
  const bollardPlacements = [
    // Shotengai x Main Alley NW traffic signal (-3.4, -24.4)
    [-3.08, CROSS_SOUTH_Z - 3.05, 0.02],
    [-3.74, CROSS_SOUTH_Z - 3.05, 0.02],
    // Shotengai x Main Alley SE traffic signal (4.2, -17.6)
    [3.88, CROSS_SOUTH_Z + 3.05, 0.02],
    [4.54, CROSS_SOUTH_Z + 3.05, 0.02],
    // Konbini corner utility pole (6.2, -17.7)
    [5.86, CROSS_SOUTH_Z + 3.05, 0.02],
    [6.54, CROSS_SOUTH_Z + 3.05, 0.02],
    // Shotengai x West Backstreet SE utility pole (-34.0, -17.7)
    [-34.36, CROSS_SOUTH_Z + 3.05, 0.02],
    [-33.64, CROSS_SOUTH_Z + 3.05, 0.02],
    // Shotengai x East Ave NW traffic signal (35.8, -24.6)
    [36.14, CROSS_SOUTH_Z - 3.22, 0.02],
    [35.46, CROSS_SOUTH_Z - 3.22, 0.02],
    // Shotengai x East Ave SE traffic signal (44.2, -17.4)
    [43.84, CROSS_SOUTH_Z + 3.22, 0.02],
    [44.52, CROSS_SOUTH_Z + 3.22, 0.02],
    // Shotengai x East Ave SW utility pole (36.2, -17.7)
    [36.38, CROSS_SOUTH_Z + 3.05, 0.02],
    [35.84, CROSS_SOUTH_Z + 3.05, 0.02],
    // East Ave utility pole near Pocket Park (44.0, -39.5)
    [EAST_AVE_X + 3.68, -39.14, 0.02],
    [EAST_AVE_X + 3.68, -39.86, 0.02],
    // Canal Blvd x East Ave SW utility pole (36.0, -52.9)
    [EAST_AVE_X - 3.68, CROSS_NORTH_Z + 3.35, 0.02],
    [EAST_AVE_X - 4.32, CROSS_NORTH_Z + 3.35, 0.02],
    // Canal Blvd x West Backstreet SE utility pole (-35.0, -52.9)
    [-35.36, CROSS_NORTH_Z + 3.35, 0.02],
    [-34.64, CROSS_NORTH_Z + 3.35, 0.02],
  ];

  for (const [bx, bz, by] of bollardPlacements) {
    addStripedBollard(bx, bz, by);
  }

  // =========================================================================
  // 8. TIME-OF-DAY LIGHTING CONTROLLER
  // =========================================================================
  function setNightFactor(nightFactor) {
    const f = Math.max(0, nightFactor);

    // Backlit bus shelter advertisement panel & timetable softly illuminate at dusk/night
    busAdPanelMat.emissiveIntensity = 0.20 + 1.35 * f;
    timetableMat.emissiveIntensity = 0.08 + 0.62 * f;
    canopyLedMat.emissiveIntensity = 0.15 + 6.0 * f;
    guardrailReflectRedMat.emissiveIntensity = 0.02 + 0.10 * f;

    const showSprites = f > 0.12;
    for (let i = 0; i < dynamicSprites.length; i++) {
      const ds = dynamicSprites[i];
      ds.sprite.visible = showSprites;
      ds.sprite.material.opacity = ds.baseOpacity * Math.min(1.2, f);
    }
  }

  return { group, setNightFactor };
}
