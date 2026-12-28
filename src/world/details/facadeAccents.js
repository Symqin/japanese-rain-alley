import * as THREE from 'three';
import { createRng } from '../../roadPath.js';
import {
  CROSS_SOUTH_Z,
  CROSS_NORTH_Z,
  WEST_LANE_X,
  EAST_AVE_X,
} from '../../townMap.js';

// =============================================================================
// PROCEDURAL CANVAS TEXTURES (Shared across all facade accents for batching)
// =============================================================================

/**
 * Weathered riveted Japanese rooftop steel water tank (chokusui-so) texture:
 * horizontal bolted steel courses, rainwater rust streaks, and crisp 受水槽 stencil.
 */
function createWaterTankTexture() {
  if (typeof document === 'undefined') return null;
  const W = 256;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const r = createRng(4109);

  // Weathered zinc-grey painted industrial steel base
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#96a0ab');
  bg.addColorStop(0.5, '#a8b0b8');
  bg.addColorStop(1, '#7c858e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Horizontal bolted steel panel seams + rivet dots
  for (const y of [48, 108, 168, 224]) {
    ctx.fillStyle = 'rgba(30, 36, 44, 0.45)';
    ctx.fillRect(0, y, W, 3);
    ctx.fillStyle = 'rgba(220, 228, 236, 0.35)';
    ctx.fillRect(0, y + 3, W, 2);
    for (let x = 8; x < W; x += 16) {
      ctx.fillStyle = 'rgba(42, 48, 56, 0.55)';
      ctx.beginPath();
      ctx.arc(x, y - 5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle vertical rainwater & rust-drip streaks from upper seams
  for (let i = 0; i < 42; i++) {
    const sx = r() * W;
    const sy = r() < 0.5 ? 0 : 48 + Math.floor(r() * 3) * 60;
    const len = 24 + r() * 95;
    const sw = 1.5 + r() * 4.5;
    const isRust = r() < 0.45;
    ctx.fillStyle = isRust
      ? `rgba(116, 68, 42, ${(0.08 + r() * 0.14).toFixed(2)})`
      : `rgba(38, 44, 52, ${(0.06 + r() * 0.12).toFixed(2)})`;
    ctx.fillRect(sx, sy, sw, len);
  }

  // Subtle blue-grey industrial band + Japanese 受水槽 (water tank) stencil
  ctx.fillStyle = 'rgba(38, 72, 108, 0.42)';
  ctx.fillRect(0, 118, W, 36);
  ctx.fillStyle = 'rgba(232, 238, 244, 0.78)';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('受 水 槽', 64, 136);
  ctx.fillText('受 水 槽', 192, 136);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * 6-column pastel Japanese hanging laundry fabric atlas (single shared draw call!):
 * Column 0: clean off-white cotton
 * Column 1: soft sky-blue towel/shirt
 * Column 2: pale sakura-pink cotton
 * Column 3: warm cream / ivory
 * Column 4: soft pale mint / sage
 * Column 5: classic Japanese navy-and-white striped bath towel
 * Top edge (v = 1) has subtle clothespin fold shadow; bottom (v = 0) has stitched hem.
 */
function createLaundryAtlasTexture() {
  if (typeof document === 'undefined') return null;
  const W = 384;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const cols = 6;
  const cw = W / cols;

  const palettes = [
    { base: '#eceae2', stripe: null, hem: '#d4d0c5' },
    { base: '#b8d4ea', stripe: null, hem: '#98b8d2' },
    { base: '#ecc4d0', stripe: null, hem: '#d4a6b4' },
    { base: '#ece0c4', stripe: null, hem: '#d2c4a4' },
    { base: '#c2dcc8', stripe: null, hem: '#a2c2aa' },
    { base: '#e8eaee', stripe: '#385880', hem: '#2d4666' },
  ];

  for (let i = 0; i < cols; i++) {
    const x0 = i * cw;
    const p = palettes[i];
    ctx.fillStyle = p.base;
    ctx.fillRect(x0, 0, cw, H);

    // Optional classic striped bath towel pattern
    if (p.stripe) {
      ctx.fillStyle = p.stripe;
      for (let y = 14; y < H - 14; y += 16) {
        ctx.fillRect(x0, y, cw, 6);
      }
    }

    // Subtle woven cotton vertical & horizontal grain
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let x = x0 + 2; x < x0 + cw; x += 6) {
      ctx.fillRect(x, 0, 1, H);
    }
    ctx.fillStyle = 'rgba(20,25,35,0.06)';
    for (let y = 0; y < H; y += 5) {
      ctx.fillRect(x0, y, cw, 1);
    }

    // Soft top drape shadow near laundry pole (top of canvas = uv.y 1.0)
    const topGrad = ctx.createLinearGradient(0, 0, 0, 22);
    topGrad.addColorStop(0, 'rgba(30, 35, 48, 0.22)');
    topGrad.addColorStop(1, 'rgba(30, 35, 48, 0.0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(x0, 0, cw, 22);

    // Stitched bottom hem band
    ctx.fillStyle = p.hem;
    ctx.fillRect(x0, H - 12, cw, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x0, H - 13, cw, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Japanese wall-mounted electric (TEPCO) & gas utility meter face texture:
 * circular glass kWh dial, rolling black/red counter window, warning badge & seam.
 */
function createUtilityMeterTexture() {
  if (typeof document === 'undefined') return null;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  // Weathered light-grey Japanese outdoor meter enclosure
  ctx.fillStyle = '#adb2b8';
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = '#5c636c';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, S - 8, S - 8);

  // Recessed upper glass dial housing
  ctx.fillStyle = '#252c34';
  ctx.beginPath();
  ctx.arc(64, 52, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7c848e';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Inner pale dial plate + spinning aluminum disc slit
  ctx.fillStyle = '#cfd5dc';
  ctx.beginPath();
  ctx.arc(64, 52, 27, 0, Math.PI * 2);
  ctx.fill();

  // Digital/drum kWh register window
  ctx.fillStyle = '#181c22';
  ctx.fillRect(42, 38, 44, 13);
  ctx.fillStyle = '#e6ecf2';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('0482', 59, 48);
  ctx.fillStyle = '#c83428';
  ctx.fillRect(75, 39, 10, 11);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('7', 80, 48);

  // Horizontal aluminum meter rotor slot
  ctx.fillStyle = '#3c444e';
  ctx.fillRect(44, 58, 40, 5);
  ctx.fillStyle = '#c9ccd2';
  ctx.fillRect(46, 59.5, 36, 2);

  // Bottom terminal cover seam + tiny yellow safety sticker
  ctx.fillStyle = '#8b929a';
  ctx.fillRect(12, 92, 104, 24);
  ctx.fillStyle = '#d4a62a';
  ctx.fillRect(18, 98, 22, 12);
  ctx.fillStyle = '#1e2228';
  ctx.fillRect(48, 101, 56, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// =============================================================================
// CUSTOM UV-REMAPPED DRAPED CLOTH GEOMETRY HELPER
// =============================================================================

/**
 * Build a gently draped hanging cloth sheet (3x3 subdivisions) with soft breeze billow,
 * mapped cleanly to column `colIdx` (0..5) of the 6-column pastel laundry atlas.
 * Top edge is at y = 0 (uv.y = 1.0, pinned to pole); bottom hem is at y = -height (uv.y = 0.0).
 */
function createDrapedClothGeo(width, height, colIdx, billow = 0.045, tiltZ = 0.03) {
  const geo = new THREE.PlaneGeometry(width, height, 3, 4);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  const uMin = (colIdx + 0.06) / 6;
  const uMax = (colIdx + 0.94) / 6;

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    // Shift so top edge sits at local y = 0 and cloth hangs downward to y = -height
    const yDown = py - height * 0.5;
    const t = THREE.MathUtils.clamp(-yDown / height, 0, 1); // 0 at top, 1 at bottom
    const xNorm = width > 0 ? px / (width * 0.5) : 0;

    // Subtle organic drape folds + gentle breeze billow along +Z
    const fold = Math.sin(xNorm * Math.PI * 1.15) * 0.014 * t;
    const breeze = Math.sin(t * Math.PI * 0.85) * billow + t * t * tiltZ;
    // Slight pinch at top where clothespins grip
    const xPinch = px * (0.94 + 0.06 * t);

    pos.setXYZ(i, xPinch, yDown, fold + breeze);

    // Remap UV.x into the selected pastel palette column, preserve UV.y (1 = top, 0 = bottom)
    const uOrig = uv.getX(i);
    const vOrig = uv.getY(i);
    uv.setXY(i, uMin + uOrig * (uMax - uMin), vOrig);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a folded futon/quilt draped over a 2nd-floor balcony railing (top-rounded arch + front/back flaps).
 */
function createDrapedFutonGeo(width, dropFront, dropBack, colIdx) {
  const geo = new THREE.PlaneGeometry(width, dropFront + dropBack + 0.16, 4, 6);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const uMin = (colIdx + 0.06) / 6;
  const uMax = (colIdx + 0.94) / 6;

  const totalLen = dropFront + dropBack + 0.16;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    // s goes 0 (bottom of back flap) -> 1 (bottom of front flap)
    const s = (py + totalLen * 0.5) / totalLen;
    let y;
    let z;
    let vMapped;
    const backFrac = dropBack / totalLen;
    const topFrac = (dropBack + 0.16) / totalLen;

    if (s < backFrac) {
      const f = s / backFrac; // 0 at bottom back -> 1 at top back
      y = -(1 - f) * dropBack;
      z = -0.055 - (1 - f) * 0.02;
      vMapped = 0.25 + f * 0.75;
    } else if (s <= topFrac) {
      const f = (s - backFrac) / (topFrac - backFrac); // 0 -> 1 over rail
      const ang = (1 - f) * Math.PI;
      y = Math.sin(ang) * 0.065;
      z = Math.cos(ang) * -0.055;
      vMapped = 1.0; // pinned at rail top so wind shader does not detach top arch
    } else {
      const f = (s - topFrac) / (1 - topFrac); // 0 at top front -> 1 at bottom front
      y = -f * dropFront;
      z = 0.055 + Math.sin(f * Math.PI * 0.8) * 0.025;
      vMapped = 1.0 - f * 0.85;
    }

    const puff = Math.cos((px / (width * 0.5)) * Math.PI * 0.5) * 0.022;
    pos.setXYZ(i, px, y, z + (s > topFrac ? puff : -puff * 0.5));
    uv.setXY(i, uMin + uv.getX(i) * (uMax - uMin), THREE.MathUtils.clamp(vMapped, 0, 1));
  }
  geo.computeVertexNormals();
  return geo;
}

// =============================================================================
// MAIN MODULE EXPORT
// =============================================================================

/**
 * Build authentic Japanese residential & Showa rooftop/facade silhouette accents:
 * - Rooftop Yagi-Uda TV antennas (+ occasional BS parabolic satellite dish)
 * - Rooftop cylindrical steel water tanks (chokusui-so) on steel stilts
 * - Hanging laundry poles (monohoshizao) with pastel towels, shirts & draped futons
 * - Exterior steel zigzag & spiral fire-escape stairs on East Avenue commercial buildings
 * - Wall-mounted utility meter clusters & bundled vertical piping along street corners
 *
 * Ultra-lightweight: only 6 shared materials across the entire town, fully batchable via
 * `batchStaticGroup(group)`. Returns `{ group, update }` (compatible with `{ group }`).
 */
export function createFacadeAccents(textures = {}, rng = null) {
  const rand = typeof rng === 'function' ? rng : createRng(5519);

  const group = new THREE.Group();
  group.name = 'facadeAccents';

  // Shared wind time uniform for gentle laundry sway (0 extra draw calls, works after batchStaticGroup!)
  const windTimeUniform = { value: 0 };

  // =========================================================================
  // 1. ULTRA-LEAN SHARED MATERIALS (6 materials total for minimal draw calls!)
  // =========================================================================
  const galvSteelMat = new THREE.MeshStandardMaterial({
    name: 'FacadeGalvSteel',
    color: 0x9098a2,
    roughness: 0.44,
    metalness: 0.72,
  });

  const darkIronMat = new THREE.MeshStandardMaterial({
    name: 'FacadeDarkIron',
    color: 0x262c34,
    roughness: 0.50,
    metalness: 0.66,
  });

  const tankDrumTex = createWaterTankTexture();
  const tankDrumMat = new THREE.MeshStandardMaterial({
    name: 'FacadeWaterTankDrum',
    color: 0xb6bec6,
    map: tankDrumTex,
    roughnessMap: textures?.rustyMetal?.roughnessMap || null,
    roughness: 0.64,
    metalness: 0.48,
  });

  const laundryAtlasTex = createLaundryAtlasTexture();
  const laundryFabricMat = new THREE.MeshStandardMaterial({
    name: 'FacadeLaundryFabric',
    color: 0xffffff,
    map: laundryAtlasTex,
    roughness: 0.90,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  laundryFabricMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTimeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uWindTime;'
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float clothPin = pow(clamp(1.0 - uv.y, 0.0, 1.0), 1.55);
         float clothPhase = uWindTime * 1.85 + position.x * 1.15 + position.z * 0.95;
         float clothSway = (sin(clothPhase) * 0.052 + sin(clothPhase * 2.3 + 1.1) * 0.016) * clothPin;
         transformed.x += clothSway * 0.65;
         transformed.z += clothSway * 0.85;
         transformed.y += abs(clothSway) * 0.10;`
      );
  };
  laundryFabricMat.customProgramCacheKey = () => 'facade_laundry_breeze_v1';

  const meterTex = createUtilityMeterTexture();
  const meterBoxMat = new THREE.MeshStandardMaterial({
    name: 'FacadeUtilityMeter',
    color: 0xd0d4da,
    map: meterTex,
    roughness: 0.56,
    metalness: 0.24,
  });

  const pvcConduitMat = new THREE.MeshStandardMaterial({
    name: 'FacadePvcConduit',
    color: 0x9ea39d,
    roughness: 0.66,
    metalness: 0.14,
  });

  // =========================================================================
  // 2. ROOFTOP YAGI TV ANTENNAS (Silhouetted cleanly against sky)
  // =========================================================================
  const sharedBsDishGeo = (() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.11, 0.02),
      new THREE.Vector2(0.21, 0.075),
      new THREE.Vector2(0.26, 0.12),
    ];
    return new THREE.LatheGeometry(pts, 10);
  })();

  function addYagiAntenna(x, y, z, yaw, hasVhf = false, hasBsDish = false) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;

    const mastH = 2.15 + rand() * 0.65;

    // 4-leg roof tripod (yane-uma) anchored 0.24m into roof ridge/parapet (never floats!)
    const legGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.72, 4);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const leg = new THREE.Mesh(legGeo, darkIronMat);
      leg.position.set(Math.cos(a) * 0.18, 0.08, Math.sin(a) * 0.18);
      leg.rotation.z = Math.cos(a) * 0.42;
      leg.rotation.x = -Math.sin(a) * 0.42;
      g.add(leg);
    }

    // Main vertical galvanized mast
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.020, 0.026, mastH + 0.18, 5),
      galvSteelMat
    );
    mast.position.y = mastH * 0.5 - 0.04;
    g.add(mast);

    // 3 crisp diagonal guy-wire struts anchored cleanly from mast down to roofline
    const upAxis = new THREE.Vector3(0, 1, 0);
    const mastAttachY = mastH * 0.62;
    const guyRadius = 0.72;
    const guyLen = Math.hypot(guyRadius, mastAttachY);
    const guyGeo = new THREE.CylinderGeometry(0.006, 0.006, guyLen, 3);
    const guyDir = new THREE.Vector3();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const ax = Math.cos(a) * guyRadius;
      const az = Math.sin(a) * guyRadius;
      const guy = new THREE.Mesh(guyGeo, darkIronMat);
      guy.position.set(ax * 0.5, mastAttachY * 0.5, az * 0.5);
      guyDir.set(-ax, mastAttachY, -az).normalize();
      guy.quaternion.setFromUnitVectors(upAxis, guyDir);
      g.add(guy);
    }

    // Upper UHF Yagi-Uda fishbone boom (along local +Z)
    const boomLen = 1.55 + rand() * 0.35;
    const boomY = mastH - 0.14;
    const boom = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.024, boomLen),
      galvSteelMat
    );
    boom.position.set(0, boomY, 0.18);
    g.add(boom);

    // Rear corner reflector grid (2 stacked angled crossbars at back end of boom)
    const rearZ = 0.18 - boomLen * 0.48;
    const reflPost = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.46, 0.018),
      galvSteelMat
    );
    reflPost.position.set(0, boomY, rearZ);
    g.add(reflPost);
    for (const dy of [-0.18, 0.0, 0.18]) {
      const reflBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.014, 0.014),
        galvSteelMat
      );
      reflBar.position.set(0, boomY + dy, rearZ - Math.abs(dy) * 0.25);
      g.add(reflBar);
    }

    // Driven dipole + 7 progressively tapering director elements (iconic fishbone silhouette!)
    const elemCount = 8;
    for (let e = 0; e < elemCount; e++) {
      const frac = e / (elemCount - 1);
      const ez = rearZ + 0.20 + frac * (boomLen - 0.26);
      const ew = 0.58 - frac * 0.28;
      const el = new THREE.Mesh(
        new THREE.BoxGeometry(ew, 0.015, 0.015),
        galvSteelMat
      );
      el.position.set(0, boomY, ez);
      g.add(el);
    }

    // Optional lower VHF 3-element crossbar array (Showa rooftop double-tier silhouette!)
    if (hasVhf) {
      const vhfY = mastH - 0.72;
      const vhfBoom = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.022, 1.15),
        galvSteelMat
      );
      vhfBoom.position.set(0, vhfY, 0.05);
      g.add(vhfBoom);
      for (const [vz, vw] of [
        [-0.46, 1.28],
        [0.02, 1.08],
        [0.52, 0.88],
      ]) {
        const vb = new THREE.Mesh(
          new THREE.BoxGeometry(vw, 0.015, 0.015),
          galvSteelMat
        );
        vb.position.set(0, vhfY, vz);
        g.add(vb);
      }
    }

    // Optional small Japanese off-white parabolic BS/CS satellite dish mid-mast
    if (hasBsDish) {
      const dishY = mastH * 0.46;
      const dishPivot = new THREE.Group();
      dishPivot.position.set(0.14, dishY, 0.06);
      dishPivot.rotation.set(Math.PI * 0.34, 0.55, 0);

      const dish = new THREE.Mesh(sharedBsDishGeo, pvcConduitMat);
      dishPivot.add(dish);

      const feedArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.28, 4),
        darkIronMat
      );
      feedArm.position.set(0, 0.14, 0);
      dishPivot.add(feedArm);

      const lnb = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.022, 0.07, 6),
        darkIronMat
      );
      lnb.position.set(0, 0.27, 0);
      dishPivot.add(lnb);

      g.add(dishPivot);
    }

    group.add(g);
  }

  // 20 Rooftop Yagi TV Antennas anchored precisely to building ridges & flat roofs
  const yagiSpecs = [
    // Shotengai landmarks & shops
    { x: -12.6, y: 6.78, z: -13.8, yaw: 0.42, vhf: true, bs: true },   // Izakaya ridge
    { x: 13.8, y: 4.00, z: -11.6, yaw: 0.52, vhf: false, bs: true },   // Konbini flat roof
    { x: -21.5, y: 8.38, z: -14.8, yaw: 0.35, vhf: true, bs: false },  // Shotengai-S gabled
    { x: -21.5, y: 7.46, z: -27.2, yaw: 0.48, vhf: false, bs: true },  // Shotengai-N gabled
    { x: -13.0, y: 7.44, z: -28.1, yaw: 0.40, vhf: true, bs: true },   // Shotengai-N near alley
    { x: 29.0, y: 7.38, z: -14.6, yaw: 0.55, vhf: false, bs: false },  // Shotengai-S east
    { x: 27.6, y: 7.10, z: -28.1, yaw: 0.45, vhf: true, bs: false },   // Shotengai-N east
    // West Backstreet quiet residential rooftops
    { x: -44.3, y: 6.92, z: -48.6, yaw: 0.38, vhf: true, bs: false },
    { x: -31.7, y: 7.52, z: -40.8, yaw: 0.46, vhf: false, bs: true },
    { x: -44.3, y: 7.54, z: -35.6, yaw: 0.50, vhf: true, bs: true },
    { x: -44.3, y: 7.66, z: -9.8, yaw: 0.42, vhf: false, bs: true },
    { x: -31.7, y: 7.72, z: -4.5, yaw: 0.36, vhf: true, bs: false },
    // East Avenue rooflines
    { x: 32.5, y: 7.78, z: -39.2, yaw: 0.52, vhf: true, bs: true },
    { x: 33.4, y: 9.56, z: -32.2, yaw: 0.44, vhf: false, bs: true },
    { x: 32.5, y: 8.68, z: -8.4, yaw: 0.48, vhf: true, bs: false },
    { x: 47.6, y: 7.59, z: -47.6, yaw: 0.40, vhf: false, bs: true },
    // Canal Boulevard rooftops framing canal & shrine horizon
    { x: -29.0, y: 8.08, z: -48.2, yaw: 0.45, vhf: true, bs: false },
    { x: -1.4, y: 7.79, z: -49.1, yaw: 0.50, vhf: true, bs: true },
    { x: 16.5, y: 7.86, z: -48.0, yaw: 0.38, vhf: false, bs: true },
    { x: 26.4, y: 8.06, z: -49.1, yaw: 0.44, vhf: true, bs: false },
  ];
  for (const ys of yagiSpecs) {
    addYagiAntenna(ys.x, ys.y, ys.z, ys.yaw, ys.vhf, ys.bs);
  }

  // =========================================================================
  // 3. ROOFTOP CYLINDRICAL STEEL WATER TANKS (Chokusui-so on Stilts)
  // =========================================================================
  function addRooftopWaterTank(x, roofY, z, radius = 0.86, tankH = 1.85, yaw = 0) {
    const g = new THREE.Group();
    g.position.set(x, roofY, z);
    g.rotation.y = yaw;

    const stiltH = 1.32;
    const legOff = radius * 0.72;
    const embed = 0.32; // Penetrates cleanly into flat roof deck so never floats

    // 4 steel support stilts + base footplates
    const legGeo = new THREE.CylinderGeometry(0.052, 0.058, stiltH + embed, 6);
    const footGeo = new THREE.BoxGeometry(0.22, 0.06, 0.22);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, darkIronMat);
        leg.position.set(sx * legOff, (stiltH - embed) * 0.5, sz * legOff);
        leg.castShadow = true;
        g.add(leg);

        const foot = new THREE.Mesh(footGeo, darkIronMat);
        foot.position.set(sx * legOff, 0.03, sz * legOff);
        g.add(foot);
      }
    }

    // Horizontal steel platform ring beams + diagonal X-bracing
    const span = legOff * 2;
    const beamXGeo = new THREE.BoxGeometry(span + 0.14, 0.09, 0.09);
    const beamZGeo = new THREE.BoxGeometry(0.09, 0.09, span + 0.14);
    for (const sgn of [-1, 1]) {
      const bx = new THREE.Mesh(beamXGeo, darkIronMat);
      bx.position.set(0, stiltH - 0.04, sgn * legOff);
      g.add(bx);

      const bz = new THREE.Mesh(beamZGeo, darkIronMat);
      bz.position.set(sgn * legOff, stiltH - 0.04, 0);
      g.add(bz);
    }

    // Diagonal cross-braces on front & back stilt bays
    const braceLen = Math.hypot(span, stiltH - 0.18);
    const braceAng = Math.atan2(span, stiltH - 0.18);
    const braceGeo = new THREE.CylinderGeometry(0.022, 0.022, braceLen, 4);
    for (const sz of [-1, 1]) {
      for (const dir of [-1, 1]) {
        const br = new THREE.Mesh(braceGeo, darkIronMat);
        br.position.set(0, stiltH * 0.48, sz * legOff);
        br.rotation.z = dir * braceAng;
        g.add(br);
      }
    }

    // Cylindrical riveted steel water tank drum (textured)
    const drumY = stiltH + tankH * 0.5;
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, tankH, 14),
      tankDrumMat
    );
    drum.position.y = drumY;
    drum.castShadow = true;
    drum.receiveShadow = true;
    g.add(drum);

    // Slightly conical riveted roof cap + top inspection hatch + gooseneck breather vent
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, radius + 0.06, 0.28, 12),
      tankDrumMat
    );
    cap.position.y = stiltH + tankH + 0.14;
    cap.castShadow = true;
    cap.receiveShadow = true;
    g.add(cap);

    const hatch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.10, 8),
      darkIronMat
    );
    hatch.position.set(radius * 0.35, stiltH + tankH + 0.20, 0.12);
    g.add(hatch);

    const ventPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.36, 6),
      galvSteelMat
    );
    ventPipe.position.set(-0.04, stiltH + tankH + 0.40, 0);
    g.add(ventPipe);
    const ventCap = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.07, 6),
      darkIronMat
    );
    ventCap.position.set(-0.04, stiltH + tankH + 0.60, 0);
    g.add(ventCap);

    // 2 dark steel tension hoop bands wrapping the cylinder
    const hoopGeo = new THREE.TorusGeometry(radius + 0.015, 0.020, 4, 14);
    hoopGeo.rotateX(Math.PI * 0.5);
    for (const fy of [0.28, 0.72]) {
      const hoop = new THREE.Mesh(hoopGeo, darkIronMat);
      hoop.position.y = stiltH + tankH * fy;
      g.add(hoop);
    }

    // Vertical steel maintenance ladder along +X face of tank
    const ladderH = stiltH + tankH + 0.18;
    const ladderX = radius + 0.14;
    const railGeo = new THREE.CylinderGeometry(0.016, 0.016, ladderH, 4);
    for (const lz of [-0.17, 0.17]) {
      const rail = new THREE.Mesh(railGeo, darkIronMat);
      rail.position.set(ladderX, ladderH * 0.5, lz);
      g.add(rail);
    }
    const rungGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.34, 4);
    rungGeo.rotateX(Math.PI * 0.5);
    const rungCount = Math.floor(ladderH / 0.38);
    for (let r = 1; r <= rungCount; r++) {
      const rung = new THREE.Mesh(rungGeo, darkIronMat);
      rung.position.set(ladderX, r * 0.36, 0);
      g.add(rung);
    }

    // Supply & overflow vertical galvanized pipes dropping cleanly into roof deck
    for (const [px, pz, rad] of [
      [-0.22, 0.24, 0.042],
      [-0.38, 0.24, 0.028],
    ]) {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(rad, rad, stiltH + embed + 0.10, 6),
        galvSteelMat
      );
      pipe.position.set(px, (stiltH - embed) * 0.5 + 0.05, pz);
      g.add(pipe);
    }

    group.add(g);
  }

  // 9 Cylindrical Steel Water Tanks placed on flat-roof Showa commercial buildings
  // (placed on opposite half from townDistrict.js's roofUnit so zero overlap!)
  const waterTankSpecs = [
    { x: -28.0, y: 9.77, z: CROSS_SOUTH_Z + 6.8, r: 0.86, h: 1.85, yaw: 0.2 },     // Shotengai-S Showa Biru
    { x: -31.0, y: 9.23, z: CROSS_SOUTH_Z - 6.8, r: 0.82, h: 1.75, yaw: 1.4 },     // Shotengai-N Showa Biru
    { x: 9.8, y: 9.15, z: CROSS_SOUTH_Z - 6.8, r: 0.88, h: 1.90, yaw: -0.6 },      // Shotengai-N central Showa Biru
    { x: 22.0, y: 10.20, z: CROSS_SOUTH_Z + 6.8, r: 0.92, h: 2.00, yaw: 0.9 },     // Shotengai-S east Showa Biru
    { x: EAST_AVE_X - 7.2, y: 9.36, z: -47.4, r: 0.86, h: 1.85, yaw: 0.0 },        // East Ave W Showa Biru
    { x: EAST_AVE_X + 7.3, y: 8.97, z: -8.6, r: 0.85, h: 1.80, yaw: Math.PI },     // East Ave E Showa Biru (N)
    { x: EAST_AVE_X + 7.3, y: 10.02, z: -0.2, r: 0.94, h: 2.05, yaw: 2.4 },        // East Ave E Showa Biru (S)
    { x: -18.9, y: 9.98, z: CROSS_NORTH_Z + 7.1, r: 0.88, h: 1.90, yaw: -1.1 },    // Canal Blvd Showa Biru W
    { x: -9.9, y: 10.09, z: CROSS_NORTH_Z + 7.1, r: 0.82, h: 1.75, yaw: 0.5 },     // Canal Blvd Showa Biru E
  ];
  for (const wt of waterTankSpecs) {
    addRooftopWaterTank(wt.x, wt.y, wt.z, wt.r, wt.h, wt.yaw);
  }

  // =========================================================================
  // 4. HANGING LAUNDRY POLES (Monohoshizao) ON 2ND-FLOOR BALCONIES
  // =========================================================================
  /**
   * Mounts a realistic Japanese 2nd-floor balcony laundry pole (monohoshizao) with
   * wall-bolted angled steel brackets (monohoshi-kanagu), galvanized drying pole,
   * hanging pastel towels, T-shirts on wire hangers, and optional draped balcony futon!
   *
   * `cx, cz, d, yaw` are the exact townDistrict building center, depth, and facing yaw.
   * Balcony floor is always y = 3.27m; top rail is at y = 4.15m, local z = d * 0.5 + 0.50.
   */
  function addBalconyLaundry(cx, cz, d, yaw, withFuton = false) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = yaw;

    const wallZ = d * 0.5 - 0.13; // 2nd-floor exterior wall plane
    const poleY = 4.66;
    const poleZ = d * 0.5 + 0.42; // Just inside/over balcony railing, 0.55m clear of wall
    const poleLen = 2.48;

    // 2 wall-mounted angled steel laundry bracket arms (monohoshi-kanagu)
    const armLen = poleZ - wallZ + 0.08;
    const armGeo = new THREE.BoxGeometry(0.032, 0.032, armLen);
    const strutGeo = new THREE.BoxGeometry(0.024, 0.024, 0.42);
    for (const bx of [-1.05, 1.05]) {
      const arm = new THREE.Mesh(armGeo, darkIronMat);
      arm.position.set(bx, poleY - 0.02, wallZ + armLen * 0.5 - 0.03);
      g.add(arm);

      // Diagonal lower brace against wall
      const strut = new THREE.Mesh(strutGeo, darkIronMat);
      strut.position.set(bx, poleY - 0.16, wallZ + 0.18);
      strut.rotation.x = -0.78;
      g.add(strut);
    }

    // Horizontal galvanized steel / bamboo-style drying pole (monohoshizao)
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017, 0.017, poleLen, 6),
      galvSteelMat
    );
    pole.rotation.z = Math.PI * 0.5;
    pole.position.set(0, poleY, poleZ);
    g.add(pole);

    // 4 to 5 hanging pastel towels & shirts spaced organically along the pole
    const itemCount = 4 + (rand() < 0.55 ? 1 : 0);
    const startX = -0.96;
    const stepX = 1.92 / Math.max(1, itemCount - 1);
    const pinGeo = new THREE.BoxGeometry(0.022, 0.055, 0.032);

    for (let i = 0; i < itemCount; i++) {
      const ix = startX + i * stepX + (rand() - 0.5) * 0.07;
      const colIdx = Math.floor(rand() * 6);
      const isShirt = rand() < 0.45;
      const billow = 0.035 + rand() * 0.035;
      const tiltZ = 0.02 + rand() * 0.035;

      if (isShirt) {
        // Wire coat hanger + sculpted pastel shirt (body + twin short sleeves)
        const hangerY = poleY - 0.08;
        const hook = new THREE.Mesh(
          new THREE.CylinderGeometry(0.006, 0.006, 0.10, 4),
          galvSteelMat
        );
        hook.position.set(ix, poleY - 0.04, poleZ);
        g.add(hook);

        const shoulderBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.012, 0.012),
          galvSteelMat
        );
        shoulderBar.position.set(ix, hangerY - 0.02, poleZ);
        g.add(shoulderBar);

        const shirtW = 0.34 + rand() * 0.07;
        const shirtH = 0.52 + rand() * 0.12;
        const bodyMesh = new THREE.Mesh(
          createDrapedClothGeo(shirtW, shirtH, colIdx, billow, tiltZ),
          laundryFabricMat
        );
        bodyMesh.position.set(ix, hangerY - 0.02, poleZ);
        bodyMesh.castShadow = true;
        g.add(bodyMesh);

        // Twin angled short sleeves for instant shirt silhouette!
        const sleeveGeo = createDrapedClothGeo(0.13, 0.18, colIdx, billow * 0.5, tiltZ * 0.6);
        for (const sgn of [-1, 1]) {
          const sl = new THREE.Mesh(sleeveGeo, laundryFabricMat);
          sl.position.set(ix + sgn * (shirtW * 0.5 + 0.02), hangerY - 0.03, poleZ);
          sl.rotation.z = sgn * 0.32;
          sl.castShadow = true;
          g.add(sl);
        }
      } else {
        // Folded/hanging Japanese bath towel or face towel clipped directly to pole
        const towelW = 0.28 + rand() * 0.14;
        const towelH = 0.50 + rand() * 0.24;
        const towel = new THREE.Mesh(
          createDrapedClothGeo(towelW, towelH, colIdx, billow, tiltZ),
          laundryFabricMat
        );
        towel.position.set(ix, poleY - 0.01, poleZ);
        towel.castShadow = true;
        g.add(towel);

        // Pair of tiny plastic clothespins gripping the top edge of the towel
        for (const px of [-towelW * 0.32, towelW * 0.32]) {
          const pin = new THREE.Mesh(pinGeo, pvcConduitMat);
          pin.position.set(ix + px, poleY + 0.02, poleZ);
          g.add(pin);
        }
      }
    }

    // Optional folded pastel futon/quilt airing neatly over the balcony railing (y = 4.15m)
    if (withFuton) {
      const futonCol = rand() < 0.5 ? 3 : rand() < 0.5 ? 0 : 2; // cream, white, or soft sakura
      const futon = new THREE.Mesh(
        createDrapedFutonGeo(1.05, 0.56, 0.36, futonCol),
        laundryFabricMat
      );
      futon.position.set((rand() < 0.5 ? -1 : 1) * 0.52, 4.16, d * 0.5 + 0.50);
      futon.castShadow = true;
      g.add(futon);
    }

    group.add(g);
  }

  // 17 Confirmed 2nd-floor balcony laundry installations across West Backstreet, Canal Blvd, Shotengai & East Ave
  const laundrySpecs = [
    // West Backstreet (quiet residential neighborhood heart!)
    { cx: WEST_LANE_X - 6.3, cz: -50.0, d: 5.8, yaw: Math.PI * 0.5, futon: false },
    { cx: WEST_LANE_X + 6.3, cz: -50.0, d: 5.6, yaw: -Math.PI * 0.5, futon: true },
    { cx: WEST_LANE_X + 6.3, cz: -42.2, d: 5.6, yaw: -Math.PI * 0.5, futon: false },
    { cx: WEST_LANE_X - 6.3, cz: -34.4, d: 5.8, yaw: Math.PI * 0.5, futon: true },
    { cx: WEST_LANE_X + 6.3, cz: -34.4, d: 5.6, yaw: -Math.PI * 0.5, futon: false },
    { cx: WEST_LANE_X - 6.3, cz: -11.0, d: 5.8, yaw: Math.PI * 0.5, futon: false },
    { cx: WEST_LANE_X + 6.3, cz: -11.0, d: 5.6, yaw: -Math.PI * 0.5, futon: true },
    { cx: WEST_LANE_X - 6.3, cz: -3.2, d: 5.8, yaw: Math.PI * 0.5, futon: false },
    { cx: WEST_LANE_X + 6.3, cz: -3.2, d: 5.6, yaw: -Math.PI * 0.5, futon: false },
    // Canal Boulevard residential 2nd floors overlooking Hori Canal
    { cx: -29.0, cz: CROSS_NORTH_Z + 7.4, d: 6.2, yaw: Math.PI, futon: false },
    { cx: -3.0, cz: CROSS_NORTH_Z + 7.4, d: 6.2, yaw: Math.PI, futon: true },
    { cx: 16.5, cz: CROSS_NORTH_Z + 7.4, d: 6.2, yaw: Math.PI, futon: false },
    // Shotengai 2nd-floor apartments above shops
    { cx: -11.2, cz: CROSS_SOUTH_Z - 7.1, d: 6.0, yaw: 0, futon: false },
    { cx: -21.5, cz: CROSS_SOUTH_Z - 7.1, d: 6.2, yaw: 0, futon: false },
    { cx: 29.0, cz: CROSS_SOUTH_Z - 7.1, d: 6.2, yaw: 0, futon: false },
    // East Avenue upper residential balconies
    { cx: EAST_AVE_X - 7.5, cz: -40.6, d: 6.4, yaw: Math.PI * 0.5, futon: false },
    { cx: EAST_AVE_X - 7.5, cz: -7.0, d: 6.4, yaw: Math.PI * 0.5, futon: false },
  ];
  for (const ls of laundrySpecs) {
    addBalconyLaundry(ls.cx, ls.cz, ls.d, ls.yaw, ls.futon);
  }

  // =========================================================================
  // 5. EXTERIOR STEEL ZIGZAG & SPIRAL FIRE-ESCAPE STAIRS (East Avenue!)
  // =========================================================================

  /**
   * Exterior Steel Zigzag Fire-Escape Staircase bolted flush to a tall commercial wall.
   * Local +Z projects outward from the wall plane (wall is at local z = 0).
   */
  function addZigzagFireEscape(wallX, wallZ, yaw, floors = 3) {
    const g = new THREE.Group();
    g.position.set(wallX, 0, wallZ);
    g.rotation.y = yaw;

    const totalW = 3.50;
    const deckD = 1.05;
    const floorStep = 2.85;
    const topY = floors * floorStep;

    // 2 outer steel corner support columns grounded at y = 0 up to top handrail
    const colGeo = new THREE.BoxGeometry(0.075, topY + 0.96, 0.075);
    for (const sx of [-1, 1]) {
      const col = new THREE.Mesh(colGeo, darkIronMat);
      col.position.set(sx * (totalW * 0.5), (topY + 0.96) * 0.5, deckD);
      col.castShadow = true;
      g.add(col);
    }

    // Wall anchor ledger brackets at each floor (extended 0.10m into -Z to engage recessed upper floor walls cleanly)
    const bracketGeo = new THREE.BoxGeometry(0.06, 0.08, deckD + 0.16);
    const treadGeo = new THREE.BoxGeometry(0.24, 0.032, 0.72);
    const doorFrameGeo = new THREE.BoxGeometry(0.94, 1.98, 0.12);
    const doorPanelGeo = new THREE.BoxGeometry(0.84, 1.88, 0.08);

    for (let f = 1; f <= floors; f++) {
      const ly = f * floorStep;

      // Landing platform deck + wall-bolted ledger brackets
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(totalW, 0.075, deckD + 0.10),
        darkIronMat
      );
      deck.position.set(0, ly, (deckD - 0.10) * 0.5);
      deck.castShadow = true;
      g.add(deck);

      for (const bx of [-totalW * 0.46, 0, totalW * 0.46]) {
        const br = new THREE.Mesh(bracketGeo, darkIronMat);
        br.position.set(bx, ly - 0.06, (deckD - 0.14) * 0.5);
        g.add(br);
      }

      // Steel perimeter landing handrails (front + both ends) + vertical balusters
      const frontRail = new THREE.Mesh(
        new THREE.BoxGeometry(totalW + 0.06, 0.04, 0.04),
        darkIronMat
      );
      frontRail.position.set(0, ly + 0.96, deckD);
      g.add(frontRail);

      const midRail = new THREE.Mesh(
        new THREE.BoxGeometry(totalW + 0.04, 0.025, 0.025),
        darkIronMat
      );
      midRail.position.set(0, ly + 0.50, deckD);
      g.add(midRail);

      for (const sx of [-1, 1]) {
        const sideRail = new THREE.Mesh(
          new THREE.BoxGeometry(0.04, 0.04, deckD),
          darkIronMat
        );
        sideRail.position.set(sx * (totalW * 0.5), ly + 0.96, deckD * 0.5);
        g.add(sideRail);
      }

      const balCount = 8;
      const balGeo = new THREE.BoxGeometry(0.02, 0.94, 0.02);
      for (let b = 1; b < balCount; b++) {
        const bx = -totalW * 0.5 + (totalW * b) / balCount;
        const bal = new THREE.Mesh(balGeo, darkIronMat);
        bal.position.set(bx, ly + 0.48, deckD);
        g.add(bal);
      }

      // Steel fire-exit doorway framed onto the building wall at each upper landing
      if (f < floors || floors === 2) {
        const doorX = (f % 2 === 1 ? -1 : 1) * (totalW * 0.28);
        const frame = new THREE.Mesh(doorFrameGeo, darkIronMat);
        frame.position.set(doorX, ly + 1.02, -0.04);
        g.add(frame);
        const panel = new THREE.Mesh(doorPanelGeo, galvSteelMat);
        panel.position.set(doorX, ly + 1.00, -0.01);
        g.add(panel);
      }

      // Diagonal zigzag stair flight descending from landing `f` to `f - 1`
      const yBot = f === 1 ? 0.06 : (f - 1) * floorStep;
      const yTop = ly;
      const dir = f % 2 === 1 ? 1 : -1;
      const xStart = -dir * (totalW * 0.36);
      const xEnd = dir * (totalW * 0.36);
      const runX = xEnd - xStart;
      const riseY = yTop - yBot;
      const flightLen = Math.hypot(runX, riseY);
      const flightAng = Math.atan2(riseY, runX);

      // Twin inclined steel stringers
      const stringerGeo = new THREE.BoxGeometry(flightLen, 0.14, 0.036);
      for (const sz of [0.22, 0.90]) {
        const str = new THREE.Mesh(stringerGeo, darkIronMat);
        str.position.set((xStart + xEnd) * 0.5, (yBot + yTop) * 0.5, sz);
        str.rotation.z = flightAng;
        str.castShadow = true;
        g.add(str);
      }

      // Inclined stair handrail
      const stairRail = new THREE.Mesh(
        new THREE.BoxGeometry(flightLen, 0.036, 0.036),
        darkIronMat
      );
      stairRail.position.set((xStart + xEnd) * 0.5, (yBot + yTop) * 0.5 + 0.92, 0.94);
      stairRail.rotation.z = flightAng;
      g.add(stairRail);

      // 9 stepped steel treads per flight
      const steps = 9;
      for (let s = 1; s <= steps; s++) {
        const t = s / (steps + 1);
        const tread = new THREE.Mesh(treadGeo, darkIronMat);
        tread.position.set(
          xStart + runX * t,
          yBot + riseY * t,
          0.56
        );
        g.add(tread);
      }
    }

    group.add(g);
  }

  /**
   * Exterior Steel Spiral Fire-Escape Staircase (rasen-kaidan) bolted to a tall commercial wall.
   * `centerX, centerZ` is the vertical central steel column coordinate; `wallYaw` points from
   * the wall outward toward the spiral column so steel access bridges bolt cleanly into the wall!
   */
  function addSpiralFireEscape(centerX, centerZ, wallYaw, floors = 3) {
    const g = new THREE.Group();
    g.position.set(centerX, 0, centerZ);
    g.rotation.y = wallYaw; // Local -Z points back into the building wall!

    const radius = 0.86;
    const floorStep = 2.85;
    const topY = floors * floorStep - 0.55;

    // Central heavy steel column grounded cleanly at y = 0
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.095, topY + 1.05, 8),
      darkIronMat
    );
    column.position.y = (topY + 1.05) * 0.5;
    column.castShadow = true;
    g.add(column);

    const basePlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.08, 8),
      darkIronMat
    );
    basePlate.position.y = 0.04;
    g.add(basePlate);

    // Helical fanned steel treads + outer vertical railing posts + continuous spiral handrail
    const stepCount = floors * 10;
    const treadGeo = new THREE.BoxGeometry(radius - 0.08, 0.035, 0.28);
    const postGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.96, 4);
    const railPts = [];

    for (let i = 0; i <= stepCount; i++) {
      const frac = i / stepCount;
      const y = 0.22 + frac * (topY - 0.22);
      const ang = frac * Math.PI * 2 * (floors * 0.78);

      const tread = new THREE.Mesh(treadGeo, darkIronMat);
      tread.position.set(
        Math.cos(ang) * (radius * 0.5),
        y,
        Math.sin(ang) * (radius * 0.5)
      );
      tread.rotation.y = -ang;
      tread.castShadow = true;
      g.add(tread);

      const ox = Math.cos(ang) * (radius - 0.03);
      const oz = Math.sin(ang) * (radius - 0.03);
      railPts.push(new THREE.Vector3(ox, y + 0.92, oz));

      if (i % 2 === 0) {
        const post = new THREE.Mesh(postGeo, darkIronMat);
        post.position.set(ox, y + 0.48, oz);
        g.add(post);
      }
    }

    // Continuous smooth spiral steel handrail tube
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const spiralHandrail = new THREE.Mesh(
      new THREE.TubeGeometry(railCurve, stepCount * 2, 0.022, 5, false),
      darkIronMat
    );
    g.add(spiralHandrail);

    // Wall-bolted landing bridges connecting spiral column to building wall at each upper floor
    for (let f = 1; f < floors; f++) {
      const ly = f * floorStep;
      const bridge = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.075, radius + 0.35),
        darkIronMat
      );
      bridge.position.set(0, ly, -(radius + 0.25) * 0.5);
      bridge.castShadow = true;
      g.add(bridge);

      for (const sx of [-0.48, 0.48]) {
        const brRail = new THREE.Mesh(
          new THREE.BoxGeometry(0.032, 0.035, radius + 0.30),
          darkIronMat
        );
        brRail.position.set(sx, ly + 0.94, -(radius + 0.22) * 0.5);
        g.add(brRail);
        const brPost = new THREE.Mesh(postGeo, darkIronMat);
        brPost.position.set(sx, ly + 0.48, -radius * 0.65);
        g.add(brPost);
      }

      // Steel emergency exit doorway frame bolted cleanly into upper floor wall
      const exitDoor = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 1.90, 0.14),
        galvSteelMat
      );
      exitDoor.position.set(0, ly + 0.98, -radius - 0.22);
      g.add(exitDoor);
    }

    group.add(g);
  }

  // 4 Exterior Fire-Escape Stairs cleanly attached to tall East Avenue commercial buildings:
  // 1) East-E (47.6, -7.0) Showa Biru exposed North wall facing Shotengai intersection (3-story zigzag)
  addZigzagFireEscape(EAST_AVE_X + 7.5, -10.7, Math.PI, 3);
  // 2) East-W (32.5, -32.2) exposed South wall facing Shotengai intersection (3-story spiral)
  addSpiralFireEscape(EAST_AVE_X - 5.6, -27.55, 0, 3);
  // 3) East-E (47.6, -49.0) exposed South wall overlooking Sakura Pocket Park (2-story zigzag)
  addZigzagFireEscape(EAST_AVE_X + 7.6, -45.3, 0, 2);
  // 4) East-E (47.6, 1.4) tall Showa Biru exposed South wall (3-story spiral)
  addSpiralFireEscape(EAST_AVE_X + 6.8, 6.15, 0, 3);

  // =========================================================================
  // 6. WALL-MOUNTED UTILITY METER CLUSTERS & BUNDLED PIPING AT STREET CORNERS
  // =========================================================================
  /**
   * Flush wall-mounted Japanese electric/gas meter cluster + bundled vertical conduits
   * running from ground (y = 0) up to the 2nd-floor belt course (y = 3.05m).
   * Wall plane is at local z = 0; cluster protrudes only ~0.16m along local +Z.
   */
  function addUtilityMeterCluster(x, z, yaw, isDouble = true) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;

    // Steel wall mounting backboard frame
    const boardW = isDouble ? 0.68 : 0.42;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(boardW, 0.56, 0.03),
      darkIronMat
    );
    board.position.set(0, 1.56, 0.015);
    g.add(board);

    // 1 or 2 textured Japanese kWh electric meters
    const meterGeo = new THREE.BoxGeometry(0.24, 0.34, 0.13);
    if (isDouble) {
      for (const mx of [-0.16, 0.16]) {
        const meter = new THREE.Mesh(meterGeo, meterBoxMat);
        meter.position.set(mx, 1.58, 0.09);
        g.add(meter);
      }
    } else {
      const meter = new THREE.Mesh(meterGeo, meterBoxMat);
      meter.position.set(0, 1.58, 0.09);
      g.add(meter);
    }

    // Lower grey Japanese city-gas meter box (with twin top union pipes)
    const gasBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.30, 0.16),
      pvcConduitMat
    );
    gasBox.position.set(-0.08, 0.96, 0.095);
    g.add(gasBox);

    const gasFace = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.12, 0.02),
      meterBoxMat
    );
    gasFace.position.set(-0.08, 1.00, 0.175);
    g.add(gasFace);

    // Bundled vertical piping (3 galvanized/PVC conduits from ground y = 0 up to y = 3.05m)
    const pipeSpecs = [
      { px: boardW * 0.5 + 0.06, rad: 0.028, h: 3.05, mat: pvcConduitMat },
      { px: boardW * 0.5 + 0.13, rad: 0.020, h: 3.12, mat: galvSteelMat },
      { px: boardW * 0.5 + 0.185, rad: 0.015, h: 2.95, mat: galvSteelMat },
      { px: -0.14, rad: 0.016, h: 1.42, mat: galvSteelMat }, // Gas riser into lower gas meter
    ];
    for (const ps of pipeSpecs) {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(ps.rad, ps.rad, ps.h, 6),
        ps.mat
      );
      pipe.position.set(ps.px, ps.h * 0.5, 0.055);
      g.add(pipe);

      // Top 90-degree entry elbow turning cleanly into the wall
      if (ps.h > 2.5) {
        const elbow = new THREE.Mesh(
          new THREE.CylinderGeometry(ps.rad * 1.05, ps.rad * 1.05, 0.11, 5),
          ps.mat
        );
        elbow.rotation.x = Math.PI * 0.5;
        elbow.position.set(ps.px, ps.h - 0.02, 0.02);
        g.add(elbow);
      }
    }

    // Horizontal steel strap clamps (sadoru) banding the bundled vertical conduits
    const clampGeo = new THREE.BoxGeometry(0.22, 0.028, 0.095);
    for (const cy of [0.58, 1.38, 2.18, 2.86]) {
      const clamp = new THREE.Mesh(clampGeo, darkIronMat);
      clamp.position.set(boardW * 0.5 + 0.12, cy, 0.052);
      g.add(clamp);
    }

    // Small weatherproof conduit junction box above the meters
    const jbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.16, 0.09),
      darkIronMat
    );
    jbox.position.set(boardW * 0.5 + 0.09, 2.34, 0.065);
    g.add(jbox);

    group.add(g);
  }

  // 14 Street-corner Utility Meter Clusters & Bundled Piping flush against real building walls
  const meterSpecs = [
    // Main Alley <-> Shotengai landmark corners (hero close-up detail!)
    { x: -6.20, z: -15.6, yaw: Math.PI * 0.5, dbl: true },               // Izakaya East corner
    { x: 6.20, z: -15.4, yaw: -Math.PI * 0.5, dbl: true },               // Konbini West corner
    { x: 15.40, z: -15.4, yaw: Math.PI * 0.5, dbl: false },              // Konbini East corner
    { x: -7.60, z: -26.2, yaw: Math.PI * 0.5, dbl: true },               // Shotengai-N alley west corner
    { x: 7.80, z: -26.2, yaw: -Math.PI * 0.5, dbl: true },               // Shotengai-N alley east corner
    // Shotengai <-> West Backstreet corners
    { x: -32.95, z: -15.8, yaw: -Math.PI * 0.5, dbl: true },             // Shotengai-S west corner
    { x: -32.95, z: -26.2, yaw: -Math.PI * 0.5, dbl: false },            // Shotengai-N west corner
    { x: -42.4, z: -14.3, yaw: Math.PI, dbl: false },                    // West-W corner north
    { x: -42.4, z: -31.1, yaw: 0, dbl: false },                          // West-W corner south
    // East Avenue commercial corners (all checked clear of AC units & pots!)
    { x: EAST_AVE_X - 4.3, z: -29.0, yaw: Math.PI * 0.5, dbl: true },    // East-W Shotengai corner
    { x: EAST_AVE_X + 5.0, z: -10.7, yaw: Math.PI, dbl: true },          // East-E north corner beside fire escape
    { x: EAST_AVE_X + 5.0, z: -45.3, yaw: 0, dbl: true },                // East-E park corner beside fire escape
    // Canal Boulevard corners
    { x: -15.1, z: -51.2, yaw: -Math.PI * 0.5, dbl: true },              // Canal-S side corner by bridge approach
    { x: 12.9, z: -50.8, yaw: -Math.PI * 0.5, dbl: false },              // Canal-S corner by alley exit
  ];
  for (const ms of meterSpecs) {
    addUtilityMeterCluster(ms.x, ms.z, ms.yaw, ms.dbl);
  }

  // Uniform shadow flags per material so batchStaticGroup merges each material into a single draw call per chunk
  group.traverse((obj) => {
    if (!obj.isMesh) return;
    if (obj.material === darkIronMat) {
      obj.castShadow = true;
      obj.receiveShadow = false;
    } else if (obj.material === tankDrumMat) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    } else if (obj.material === laundryFabricMat) {
      obj.castShadow = true;
      obj.receiveShadow = false;
    } else {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });

  function update(time) {
    windTimeUniform.value = time;
  }

  return {
    group,
    update,
  };
}
