import * as THREE from 'three';
import { createRng } from '../roadPath.js';
import {
  CROSS_SOUTH_Z,
  CROSS_NORTH_Z,
  WEST_LANE_X,
  EAST_AVE_X,
  CANAL_Z,
  BRIDGE_X,
} from '../townMap.js';

// =============================================================================
// GEOMETRY & TEXTURE HELPERS
// =============================================================================

class CatenaryCurve extends THREE.Curve {
  constructor(p0, p1, sag) {
    super();
    this.p0 = p0.clone();
    this.p1 = p1.clone();
    this.sag = sag;
  }
  getPoint(t, target = new THREE.Vector3()) {
    target.lerpVectors(this.p0, this.p1, t);
    target.y -= 4 * this.sag * t * (1 - t);
    return target;
  }
}

function makeRoadPlane(w, l, sBase, segW = 4, segL = 16) {
  const geo = new THREE.PlaneGeometry(w, l, segW, segL);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  const uvs = geo.attributes.uv;
  const roadCoords = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    uvs.setXY(i, (px + w * 0.5) / 3.8, (pz + l * 0.5) / 3.8);
    roadCoords[i * 2 + 0] = sBase + pz;
    roadCoords[i * 2 + 1] = THREE.MathUtils.clamp((px / (w * 0.5)) * 1.45, -1.65, 1.65);
  }
  geo.setAttribute('aRoadCoord', new THREE.BufferAttribute(roadCoords, 2));
  return geo;
}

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
    roughness: 0.90,
    metalness: 0.02,
    ...extra,
  });
}

function createVendingDisplayTexture(isRed) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = isRed ? '#2a1212' : '#122234';
  ctx.fillRect(0, 0, 128, 192);
  // Crisp balanced showcase backing (calibrated so drinks stay sharp & colorful under HDR bloom at all times of day!)
  ctx.fillStyle = '#8b99aa';
  ctx.fillRect(10, 14, 108, 108);
  const colors = ['#d92e22', '#1d6bc2', '#26964e', '#e5a41c', '#3c495a', '#1b8ea8'];
  for (let row = 0; row < 3; row++) {
    const ry = 22 + row * 34;
    ctx.fillStyle = '#24303e';
    ctx.fillRect(12, ry + 21, 104, 6);
    for (let col = 0; col < 6; col++) {
      ctx.fillStyle = colors[(row * 3 + col) % colors.length];
      ctx.fillRect(15 + col * 16, ry, 11, 20);
      // Drink can label highlight
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(16 + col * 16, ry + 5, 9, 4);
      // Glowing cold/hot button strip
      ctx.fillStyle = col % 2 === 0 ? '#3bb8ff' : '#ff4c38';
      ctx.fillRect(16 + col * 16, ry + 23, 9, 3);
    }
  }
  ctx.fillStyle = isRed ? '#a82222' : '#d6dce4';
  ctx.fillRect(0, 126, 128, 66);
  ctx.fillStyle = '#15181e';
  ctx.fillRect(16, 144, 96, 28);
  ctx.fillStyle = '#28303b';
  ctx.fillRect(20, 148, 88, 20);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWornPaintTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const rng = createRng(3319);
  ctx.fillStyle = '#d4d8df';
  ctx.fillRect(0, 0, 128, 256);
  // Subtle tire wear & asphalt aggregate chipping along edges
  for (let i = 0; i < 420; i++) {
    const x = rng() * 128;
    const y = rng() * 256;
    const edgeBias = Math.abs(x - 64) / 64;
    ctx.fillStyle = `rgba(34, 38, 46, ${(0.08 + edgeBias * 0.28 + rng() * 0.22).toFixed(2)})`;
    ctx.fillRect(x, y, 2 + rng() * 6, 2 + rng() * 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTenjiBlockTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c89e22';
  ctx.fillRect(0, 0, 128, 128);
  // Iconic Japanese yellow raised tactile Braille dots (tenji burokku)
  ctx.strokeStyle = 'rgba(40,32,12,0.4)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 124, 124);
  for (let r = 0; r < 5; r++) {
    for (let col = 0; col < 5; col++) {
      const cx = 16 + col * 24;
      const cy = 16 + r * 24;
      ctx.fillStyle = '#8a6b12';
      ctx.beginPath();
      ctx.arc(cx + 1.5, cy + 2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e6be38';
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createManholeTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3239';
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = '#535a64';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  for (const r of [16, 30, 44]) {
    ctx.beginPath();
    ctx.arc(64, 64, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 16, 64 + Math.sin(a) * 16);
    ctx.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStripedAwningTexture(hexA, hexB) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  for (let x = 0; x < 128; x += 16) {
    ctx.fillStyle = (x / 16) % 2 === 0 ? hexA : hexB;
    ctx.fillRect(x, 0, 16, 64);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 52, 128, 12);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createKonbiniFasciaTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f6f9fc';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#148554';
  ctx.fillRect(0, 10, 512, 16);
  ctx.fillStyle = '#f2871d';
  ctx.fillRect(0, 30, 512, 14);
  ctx.fillStyle = '#1e6ec7';
  ctx.fillRect(0, 48, 512, 16);
  ctx.fillStyle = '#172330';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ROJI MART  24H  コンビニ', 256, 86);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural glowing Japanese vertical shop signboard (kanji/katakana).
 */
function createVerticalShopSignTexture(chars, bgHex, fgHex, accentHex) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 320;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 96, 320);

  // Subtle frame border
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 86, 310);

  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const list = Array.from(chars);
  const step = 260 / Math.max(1, list.length);
  ctx.font = `bold ${Math.min(54, Math.floor(step * 0.78))}px sans-serif`;
  for (let i = 0; i < list.length; i++) {
    ctx.fillText(list[i], 48, 34 + step * (i + 0.5));
  }

  // Subtle weathered rain streak overlay
  const g = ctx.createLinearGradient(0, 0, 0, 320);
  g.addColorStop(0, 'rgba(0,0,0,0.16)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.0)');
  g.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 96, 320);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Rich multi-story Japanese apartment & office skyline facade textures:
 * - map: realistic daytime concrete panels, horizontal balcony slabs, recessed blue-grey glass windows & grime
 * - emissiveMap: realistic warm/cool lit apartment & office windows at dusk & night
 */
function createSkylineFacadeTextures() {
  const w = 512;
  const h = 512;
  const mapC = document.createElement('canvas');
  mapC.width = w;
  mapC.height = h;
  const ctx = mapC.getContext('2d');

  const emC = document.createElement('canvas');
  emC.width = w;
  emC.height = h;
  const eCtx = emC.getContext('2d');

  // Concrete & tiled Japanese mid-rise facade base
  ctx.fillStyle = '#8b9098';
  ctx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  const rng = createRng(7717);
  const floors = 12;
  const cols = 8;
  const fh = h / floors;
  const cw = w / cols;

  for (let r = 0; r < floors; r++) {
    const y = r * fh;
    // Floor slab ledge & balcony shadow band (gives rich depth even in daytime!)
    ctx.fillStyle = '#a4a9b2';
    ctx.fillRect(0, y, w, 6);
    ctx.fillStyle = '#5e646e';
    ctx.fillRect(0, y + 6, w, 4);
    // Subtle vertical concrete panel seams
    ctx.fillStyle = 'rgba(40,45,52,0.22)';
    for (let c = 0; c < cols; c++) {
      ctx.fillRect(c * cw, y, 2, fh);
    }

    // Balcony railing bar & recessed windows per apartment unit
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const wx = x + 7;
      const wy = y + 11;
      const ww = cw - 14;
      const wh = fh - 19;

      // Dark reflective glass pane
      ctx.fillStyle = rng() < 0.5 ? '#263448' : '#1e2b3d';
      ctx.fillRect(wx, wy, ww, wh);
      // Window frame & center mullion
      ctx.strokeStyle = '#6f7782';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.fillStyle = '#6f7782';
      ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
      // Balcony parapet slab below window
      ctx.fillStyle = '#7e848e';
      ctx.fillRect(x + 3, y + fh - 9, cw - 6, 8);

      // Night/dusk lit window on emissive map
      if (rng() < 0.42) {
        const warm = rng() < 0.68;
        eCtx.fillStyle = warm ? '#ffc578' : '#bfe0ff';
        eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        // Subtle curtain division
        eCtx.fillStyle = '#000000';
        eCtx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
      }
    }
  }

  // Subtle vertical rain-weathering grime
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(30, 34, 42, 0.08)';
    ctx.fillRect(rng() * w, 0, 4 + rng() * 12, h);
  }

  const map = new THREE.CanvasTexture(mapC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  return { map, emissiveMap };
}

/**
 * Procedural lush Japanese Sakura (cherry blossom) foliage cluster texture + alphaMap.
 */
function createSakuraFoliageTextures() {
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

  const rng = createRng(9931);

  // Dark woody twigs beneath blossoms
  ctx.strokeStyle = '#3b2b27';
  aCtx.strokeStyle = '#ffffff';
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + rng() * 0.4;
    const len = 55 + rng() * 52;
    ctx.lineWidth = 4;
    aCtx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(S * 0.5, S * 0.5);
    ctx.lineTo(S * 0.5 + Math.cos(ang) * len, S * 0.5 + Math.sin(ang) * len);
    ctx.stroke();
    aCtx.beginPath();
    aCtx.moveTo(S * 0.5, S * 0.5);
    aCtx.lineTo(S * 0.5 + Math.cos(ang) * len, S * 0.5 + Math.sin(ang) * len);
    aCtx.stroke();
  }

  // Dense layered delicate sakura petals (deep rose -> soft pastel pink -> pale cream tips)
  const palette = ['#e489a6', '#f2a9c0', '#fac4d6', '#ffdce8', '#d67494'];
  for (let i = 0; i < 150; i++) {
    const r = Math.sqrt(rng()) * 102;
    const th = rng() * Math.PI * 2;
    const x = S * 0.5 + Math.cos(th) * r;
    const y = S * 0.5 + Math.sin(th) * r;
    const rad = 7 + rng() * 11;
    ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
    ctx.beginPath();
    ctx.ellipse(x, y, rad, rad * 0.72, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    aCtx.fillStyle = '#ffffff';
    aCtx.beginPath();
    aCtx.ellipse(x, y, rad, rad * 0.72, rng() * Math.PI, 0, Math.PI * 2);
    aCtx.fill();
  }

  const map = new THREE.CanvasTexture(mapC);
  map.colorSpace = THREE.SRGBColorSpace;
  const alphaMap = new THREE.CanvasTexture(alpC);
  return { map, alphaMap };
}

function createWarningWrapTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d4a626';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#1b1c1f';
  for (let i = -128; i < 256; i += 36) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 18, 0);
    ctx.lineTo(i + 146, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Custom animated flowing reflective rainwater shader for the Hori Canal!
 */
function createCanalWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSkyColor: { value: new THREE.Color(0x5272b8) },
      uHorizonColor: { value: new THREE.Color(0xff9c66) },
      uDeepColor: { value: new THREE.Color(0x0a1622) },
      uLanternGlow: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uDeepColor;
      uniform float uLanternGlow;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec2 p = vWorldPos.xz;
        float t = uTime;

        // Multi-directional flowing canal ripples
        float w1 = sin(p.x * 2.1 + t * 1.45 + sin(p.y * 1.8) * 0.6);
        float w2 = cos(p.x * 3.7 - p.y * 2.9 - t * 1.85);
        float w3 = sin(p.x * 7.5 + p.y * 6.2 + t * 2.6);
        vec3 n = normalize(vec3(
          (w1 * 0.05 + w2 * 0.04 + w3 * 0.025),
          1.0,
          (w2 * 0.06 - w1 * 0.04 + w3 * 0.02)
        ));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(n, viewDir), 0.0, 1.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.2);

        // Sky & horizon mirror tint with shimmering ripple highlights
        vec3 reflCol = mix(uSkyColor, uHorizonColor, smoothstep(0.0, 0.75, 1.0 - ndotv));
        float sparkle = pow(max(0.0, w1 * 0.5 + w3 * 0.5), 5.0) * 0.25;

        // Warm reflected lantern columns near the arched bridge (x ≈ -14)
        float dxBridge = abs(p.x - (-14.0));
        float bridgeStreak = exp(-dxBridge * dxBridge * 0.045) * (0.65 + 0.35 * sin(p.y * 4.5 + t * 2.2));
        vec3 lanternRefl = vec3(1.45, 0.72, 0.26) * bridgeStreak * uLanternGlow * 0.75;

        // Subtle stone bank darkening along north/south edges (vUv.y near 0 or 1)
        float edgeDist = min(vUv.y, 1.0 - vUv.y);
        float bankAO = smoothstep(0.0, 0.16, edgeDist);

        vec3 col = mix(uDeepColor, reflCol * 0.72, clamp(fresnel * 1.15, 0.12, 0.92));
        col += reflCol * sparkle + lanternRefl;
        col *= mix(0.45, 1.0, bankAO);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

// =============================================================================
// MAIN TOWN BUILDER
// =============================================================================

export function createTownDistrict(textures = {}, roadMaterial, lightPool = null) {
  const staticGroup = new THREE.Group();
  staticGroup.name = 'townDistrictStatic';

  const roadGroup = new THREE.Group();
  roadGroup.name = 'townDistrictRoads';

  const dynamicSprites = [];
  const rng = createRng(2026);

  // =========================================================================
  // 1. RICH SHARED MATERIALS
  // =========================================================================
  // High-relief PBR wall palette: plaster panels, charred/aged cedar cladding, wet glazed ceramic tiles, corrugated totan & Kyoto namako-kabe!
  const wallMats = [
    makeTiledMat(textures.plasterWarm, 2.2, 1.0, { color: 0xb6ada0, roughness: 1.0, normalScale: new THREE.Vector2(2.3, 2.3) }),
    makeTiledMat(textures.plasterGrey, 2.2, 1.0, { color: 0xa6acb6, roughness: 1.0, normalScale: new THREE.Vector2(2.3, 2.3) }),
    makeTiledMat(textures.plasterOchre, 2.2, 1.0, { color: 0xb4a68e, roughness: 1.0, normalScale: new THREE.Vector2(2.3, 2.3) }),
    makeTiledMat(textures.woodPlankDark, 2.6, 1.0, { color: 0xb8aaa0, roughness: 1.0, normalScale: new THREE.Vector2(2.5, 2.5) }),
    makeTiledMat(textures.woodPlankAged, 2.6, 1.0, { color: 0xc0b6ac, roughness: 1.0, normalScale: new THREE.Vector2(2.4, 2.4) }),
    makeTiledMat(textures.tileWallWarm, 2.4, 1.1, { color: 0xc4b8ac, roughness: 1.0, normalScale: new THREE.Vector2(2.3, 2.3) }),
    makeTiledMat(textures.tileWallSlate, 2.4, 1.1, { color: 0xbac2cc, roughness: 1.0, normalScale: new THREE.Vector2(2.3, 2.3) }),
    makeTiledMat(textures.corrugatedMetal || textures.rustyMetal, 2.4, 1.2, { color: 0xb8bec6, roughness: 0.86, metalness: 0.34, normalScale: new THREE.Vector2(2.4, 2.4) }),
    makeTiledMat(textures.namakoWall || textures.plasterWarm, 2.4, 1.2, { color: 0xd0cec8, roughness: 0.94, normalScale: new THREE.Vector2(2.4, 2.4) }),
  ];
  const roofMat = makeTiledMat(textures.kawaraTile, 3.2, 2.2, {
    color: 0x2d3441,
    roughness: 0.44,
    metalness: 0.08,
    normalScale: new THREE.Vector2(1.3, 1.3),
  });
  const concreteMat = makeTiledMat(textures.concreteGutter, 2.0, 2.0, {
    color: 0x676c72,
    roughness: 0.88,
  });
  const sidewalkMat = makeTiledMat(textures.concreteGutter, 3.0, 3.0, {
    color: 0x7e8389,
    roughness: 0.84,
  });
  const blockMat = makeTiledMat(textures.concreteBlock, 2.2, 1.2, {
    color: 0x7a7e79,
    roughness: 0.94,
    normalScale: new THREE.Vector2(1.4, 1.4),
  });
  const rustyMat = makeTiledMat(textures.rustyMetal, 1.5, 1.5, {
    color: 0x78736d,
    roughness: 0.72,
    metalness: 0.28,
  });
  const shopShutterMat = makeTiledMat(textures.shopShutter || textures.rustyMetal, 1.4, 1.0, {
    color: 0xaab2bc,
    roughness: 0.70,
    metalness: 0.44,
    normalScale: new THREE.Vector2(2.4, 2.4),
  });
  const acMetalMat = makeTiledMat(textures.rustyMetal, 1.0, 1.0, {
    color: 0xa49e94,
    roughness: 0.78,
    metalness: 0.18,
  });
  const darkWoodMat = makeTiledMat(textures.woodPlankDark, 1.5, 1.5, {
    color: 0x2a1f18,
    roughness: 0.86,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x22262e,
    roughness: 0.48,
    metalness: 0.62,
  });
  const galvMat = new THREE.MeshStandardMaterial({
    color: 0x7f8790,
    roughness: 0.48,
    metalness: 0.65,
  });
  const vermilionMat = new THREE.MeshStandardMaterial({
    color: 0xc22a1c,
    normalMap: textures.woodPlankAged?.normalMap || null,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.44,
    metalness: 0.04,
  });
  const norenBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1c2f4f,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const norenRedMat = new THREE.MeshStandardMaterial({
    color: 0x7a1f1b,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const crateBlueMat = new THREE.MeshStandardMaterial({
    color: 0x24568a,
    roughness: 0.65,
  });
  const terracottaMat = new THREE.MeshStandardMaterial({
    color: 0x764228,
    roughness: 0.88,
  });
  const stoneShrineMat = makeTiledMat(textures.stoneMasonry || textures.concreteGutter, 2.6, 2.0, {
    color: 0x9ea29c,
    roughness: 0.94,
    normalScale: new THREE.Vector2(2.3, 2.3),
  });
  const warningWrapMat = new THREE.MeshStandardMaterial({
    map: createWarningWrapTexture(),
    roughness: 0.55,
  });
  const wireMat = new THREE.MeshStandardMaterial({
    color: 0x15181e,
    roughness: 0.48,
    metalness: 0.30,
  });
  const roadMarkingMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4dc,
    map: createWornPaintTexture(),
    roughness: 0.56,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const tenjiTex = createTenjiBlockTexture();
  tenjiTex.repeat.set(4, 1);
  const tenjiMat = new THREE.MeshStandardMaterial({
    map: tenjiTex,
    roughness: 0.72,
    metalness: 0.02,
  });
  const manholeMat = new THREE.MeshStandardMaterial({
    map: createManholeTexture(),
    roughness: 0.44,
    metalness: 0.72,
  });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x1e1712, roughness: 0.96 });
  const hedgeMat = new THREE.MeshStandardMaterial({
    color: 0x253e22,
    map: textures.foliageBroadleaf?.map || null,
    roughness: 0.90,
  });
  const awningMats = [
    new THREE.MeshStandardMaterial({ map: createStripedAwningTexture('#9c2924', '#e8e2d5'), roughness: 0.85, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ map: createStripedAwningTexture('#1d4b3a', '#e6e4da'), roughness: 0.85, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ map: createStripedAwningTexture('#243b64', '#e4e8ef'), roughness: 0.85, side: THREE.DoubleSide }),
  ];

  // Emissive night-controlled materials
  const winWarmMat = new THREE.MeshStandardMaterial({
    color: 0x4a311c,
    map: textures.windowLitWarm?.map || null,
    emissive: new THREE.Color(0xff963c),
    emissiveMap: textures.windowLitWarm?.emissiveMap || null,
    emissiveIntensity: 3.2,
    roughness: 0.28,
  });
  const winSoftMat = new THREE.MeshStandardMaterial({
    color: 0x3f3224,
    map: textures.windowLitSoft?.map || null,
    emissive: new THREE.Color(0xffac5a),
    emissiveMap: textures.windowLitSoft?.emissiveMap || null,
    emissiveIntensity: 1.9,
    roughness: 0.30,
  });
  const winDarkMat = new THREE.MeshStandardMaterial({
    color: 0x121926,
    roughness: 0.22,
    metalness: 0.10,
  });
  const konbiniFasciaTex = createKonbiniFasciaTexture();
  const konbiniSignMat = new THREE.MeshStandardMaterial({
    map: konbiniFasciaTex,
    emissive: new THREE.Color(0xeef6ff),
    emissiveMap: konbiniFasciaTex,
    emissiveIntensity: 1.6,
    roughness: 0.32,
  });
  const konbiniGlassMat = new THREE.MeshStandardMaterial({
    color: 0x9ec0d8,
    emissive: new THREE.Color(0xdcf0ff),
    emissiveIntensity: 2.2,
    roughness: 0.18,
    metalness: 0.05,
  });
  const redLanternMat = new THREE.MeshStandardMaterial({
    color: 0xc83022,
    emissive: new THREE.Color(0xff4222),
    emissiveIntensity: 4.5,
    roughness: 0.4,
  });
  const stoneLanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd596,
    emissive: new THREE.Color(0xffa03c),
    emissiveIntensity: 5.0,
    roughness: 0.3,
  });
  const streetBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffdca4,
    emissive: new THREE.Color(0xffb458),
    emissiveIntensity: 12.0,
    roughness: 0.25,
  });
  const signalGreenMat = new THREE.MeshStandardMaterial({
    color: 0x16cc88,
    emissive: new THREE.Color(0x18ffa4),
    emissiveIntensity: 6.5,
    roughness: 0.2,
  });
  const signalRedMat = new THREE.MeshStandardMaterial({
    color: 0xdd2822,
    emissive: new THREE.Color(0xff3024),
    emissiveIntensity: 6.5,
    roughness: 0.2,
  });

  // Vertical backlit Japanese shop sign materials
  const signSpecs = [
    { chars: 'ラーメン', bg: '#b8251e', fg: '#fff6de', ac: '#f2b824', glow: 0xff7048 },
    { chars: '居酒屋', bg: '#1b2c44', fg: '#fff4d6', ac: '#d94832', glow: 0xffa852 },
    { chars: '喫茶店', bg: '#2e241b', fg: '#ffe9be', ac: '#c78a40', glow: 0xffb868 },
    { chars: '薬局', bg: '#f2f7fa', fg: '#15754b', ac: '#15754b', glow: 0xbef5dc },
    { chars: '書店', bg: '#f4eedc', fg: '#1e2c44', ac: '#2c548c', glow: 0xdceeff },
    { chars: '酒・惣菜', bg: '#261f24', fg: '#ffdf9e', ac: '#c94128', glow: 0xff9248 },
  ];
  const shopSignMats = signSpecs.map((s) => {
    const t = createVerticalShopSignTexture(s.chars, s.bg, s.fg, s.ac);
    return new THREE.MeshStandardMaterial({
      map: t,
      emissive: new THREE.Color(s.glow),
      emissiveMap: t,
      emissiveIntensity: 1.8,
      roughness: 0.34,
    });
  });

  // Balanced vending machine glow so every drink can & glowing button stays crisp (never blown-out white!)
  const vendBlueTex = createVendingDisplayTexture(false);
  const vendRedTex = createVendingDisplayTexture(true);
  const vendBlueMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4b2,
    map: vendBlueTex,
    emissive: new THREE.Color(0xbce0ff),
    emissiveMap: vendBlueTex,
    emissiveIntensity: 0.48,
    roughness: 0.26,
  });
  const vendRedMat = new THREE.MeshStandardMaterial({
    color: 0xa49c96,
    map: vendRedTex,
    emissive: new THREE.Color(0xffd6c2),
    emissiveMap: vendRedTex,
    emissiveIntensity: 0.46,
    roughness: 0.26,
  });

  // 4 distinct Japanese skyline apartment/office facade variants (varied tints, UV offsets & window warmth!)
  const skylineTex = createSkylineFacadeTextures();
  const skylineVariants = [
    { color: 0xb6bcc6, emissive: 0xffc988, ox: 0.0, oy: 0.0, rx: 1.0, ry: 1.0, rough: 0.72 },
    { color: 0x9aa8ba, emissive: 0xffe4b8, ox: 0.31, oy: 0.17, rx: 1.25, ry: 1.15, rough: 0.56 },
    { color: 0xc2b5a4, emissive: 0xffb874, ox: 0.63, oy: 0.41, rx: 0.85, ry: 1.0, rough: 0.78 },
    { color: 0x8e96a0, emissive: 0xd8ecff, ox: 0.19, oy: 0.73, rx: 1.1, ry: 1.3, rough: 0.62 },
  ];
  const skylineTowerMats = skylineVariants.map((sv) => {
    const mMap = skylineTex.map.clone();
    mMap.offset.set(sv.ox, sv.oy);
    mMap.repeat.set(sv.rx, sv.ry);
    mMap.needsUpdate = true;
    const eMap = skylineTex.emissiveMap.clone();
    eMap.offset.set(sv.ox, sv.oy);
    eMap.repeat.set(sv.rx, sv.ry);
    eMap.needsUpdate = true;
    return new THREE.MeshStandardMaterial({
      color: sv.color,
      map: mMap,
      emissive: new THREE.Color(sv.emissive),
      emissiveMap: eMap,
      emissiveIntensity: 1.6,
      roughness: sv.rough,
      metalness: 0.16,
    });
  });
  const towerRedMat = new THREE.MeshStandardMaterial({
    color: 0xc23828,
    roughness: 0.56,
    metalness: 0.28,
  });
  const towerWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xd8dde4,
    roughness: 0.56,
    metalness: 0.25,
  });
  const beaconRedMat = new THREE.MeshStandardMaterial({
    color: 0xff3b2f,
    emissive: new THREE.Color(0xff2a1e),
    emissiveIntensity: 8.5,
    roughness: 0.2,
  });
  const pineLeafMat = new THREE.MeshStandardMaterial({
    color: 0x203821,
    map: textures.foliagePine?.map || null,
    alphaMap: textures.foliagePine?.alphaMap || null,
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    roughness: 0.90,
  });
  const broadLeafMat = new THREE.MeshStandardMaterial({
    color: 0x2a4524,
    map: textures.foliageBroadleaf?.map || null,
    alphaMap: textures.foliageBroadleaf?.alphaMap || null,
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    roughness: 0.88,
  });
  const sakuraTex = createSakuraFoliageTextures();
  const sakuraLeafMat = new THREE.MeshStandardMaterial({
    color: 0xffe4ee,
    map: sakuraTex.map,
    alphaMap: sakuraTex.alphaMap,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0.0,
  });

  // =========================================================================
  // 2. CROSS-TOWN WET ASPHALT STREETS, SIDEWALKS & MARKINGS
  // =========================================================================
  const addRoadStrip = (cx, cz, w, l, y = 0.022) => {
    const geo = makeRoadPlane(w, l, cz, 4, Math.max(6, Math.round(l / 4)));
    const mesh = new THREE.Mesh(geo, roadMaterial);
    mesh.position.set(cx, y, cz);
    mesh.receiveShadow = true;
    roadGroup.add(mesh);
  };

  addRoadStrip(1.0, CROSS_SOUTH_Z, 92.0, 6.4, 0.021);
  addRoadStrip(1.5, CROSS_NORTH_Z, 94.0, 7.0, 0.021);
  addRoadStrip(WEST_LANE_X, -26.5, 5.4, 68.0, 0.020);
  addRoadStrip(EAST_AVE_X, -24.5, 7.6, 72.0, 0.020);

  // Sidewalk curb aprons + iconic Japanese yellow Braille tenji blocks at crosswalks + cast-iron manholes!
  const addCurb = (x, z, w, l) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.11, l), sidewalkMat);
    m.position.set(x, 0.035, z);
    m.receiveShadow = true;
    staticGroup.add(m);
  };
  addCurb(-21, CROSS_SOUTH_Z + 3.55, 29, 0.85);
  addCurb(21, CROSS_SOUTH_Z + 3.55, 29, 0.85);
  addCurb(-21, CROSS_SOUTH_Z - 3.55, 29, 0.85);
  addCurb(21, CROSS_SOUTH_Z - 3.55, 29, 0.85);
  addCurb(-18, CROSS_NORTH_Z + 3.85, 34, 0.85);
  addCurb(24, CROSS_NORTH_Z + 3.85, 24, 0.85);

  // Iconic yellow tactile Braille sidewalk tiles (tenji burokku) at crosswalk approaches!
  const addTenjiStrip = (x, z, len, rotY = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.015, 0.34), tenjiMat);
    m.position.set(x, 0.095, z);
    m.rotation.y = rotY;
    staticGroup.add(m);
  };
  addTenjiStrip(-4.8, CROSS_SOUTH_Z + 3.32, 2.4, 0);
  addTenjiStrip(5.0, CROSS_SOUTH_Z + 3.32, 2.4, 0);
  addTenjiStrip(-4.8, CROSS_SOUTH_Z - 3.32, 2.4, 0);
  addTenjiStrip(5.0, CROSS_SOUTH_Z - 3.32, 2.4, 0);
  addTenjiStrip(EAST_AVE_X - 4.4, CROSS_SOUTH_Z + 3.32, 2.6, 0);
  addTenjiStrip(EAST_AVE_X - 4.4, CROSS_SOUTH_Z - 3.32, 2.6, 0);

  // Circular cast-iron Japanese manhole covers (manhoru) along the streets
  const manholeGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.016, 16);
  for (const [mx, mz] of [
    [0.2, CROSS_SOUTH_Z + 0.1],
    [-16.0, CROSS_SOUTH_Z - 0.8],
    [18.5, CROSS_SOUTH_Z + 0.6],
    [EAST_AVE_X - 1.2, -32.0],
    [EAST_AVE_X + 1.1, -48.0],
    [-8.5, CROSS_NORTH_Z + 0.5],
    [14.0, CROSS_NORTH_Z - 0.6],
    [WEST_LANE_X + 0.2, -36.0],
  ]) {
    const mh = new THREE.Mesh(manholeGeo, manholeMat);
    mh.position.set(mx, 0.028, mz);
    roadGroup.add(mh);
  }

  // Crisp white stop lines (teishisen) ahead of crosswalks
  const stopLineGeo = new THREE.PlaneGeometry(0.32, 2.8);
  stopLineGeo.rotateX(-Math.PI * 0.5);
  for (const [sx, sz, rot] of [
    [-5.4, CROSS_SOUTH_Z + 1.4, 0],
    [5.8, CROSS_SOUTH_Z - 1.4, 0],
    [EAST_AVE_X - 6.8, CROSS_SOUTH_Z + 1.4, 0],
    [EAST_AVE_X - 1.6, CROSS_SOUTH_Z - 6.0, Math.PI * 0.5],
  ]) {
    const sl = new THREE.Mesh(stopLineGeo, roadMarkingMat);
    sl.position.set(sx, 0.031, sz);
    sl.rotation.y = rot;
    roadGroup.add(sl);
  }

  const townBaseGeo = new THREE.PlaneGeometry(360, 360);
  townBaseGeo.rotateX(-Math.PI * 0.5);
  const townBase = new THREE.Mesh(townBaseGeo, concreteMat);
  townBase.position.set(0, -0.03, -45);
  townBase.receiveShadow = true;
  roadGroup.add(townBase);

  const addCrosswalk = (cx, cz, horizontal = true, width = 5.0) => {
    const count = 6;
    const stripeW = horizontal ? 0.42 : 1.75;
    const stripeL = horizontal ? 1.75 : 0.42;
    const geo = new THREE.PlaneGeometry(stripeW, stripeL);
    geo.rotateX(-Math.PI * 0.5);
    for (let i = 0; i < count; i++) {
      const t = (i / (count - 1) - 0.5) * (width - 0.7);
      const m = new THREE.Mesh(geo, roadMarkingMat);
      m.position.set(horizontal ? cx + t : cx, 0.032, horizontal ? cz : cz + t);
      roadGroup.add(m);
    }
  };

  addCrosswalk(0.2, CROSS_SOUTH_Z - 3.6, true, 3.6);
  addCrosswalk(0.2, CROSS_SOUTH_Z + 3.6, true, 3.6);
  addCrosswalk(-3.6, CROSS_SOUTH_Z, false, 5.2);
  addCrosswalk(4.0, CROSS_SOUTH_Z, false, 5.2);
  addCrosswalk(EAST_AVE_X, CROSS_SOUTH_Z - 4.2, true, 6.2);
  addCrosswalk(EAST_AVE_X - 4.8, CROSS_SOUTH_Z, false, 5.2);
  addCrosswalk(6.2, CROSS_NORTH_Z + 4.2, true, 3.8);
  addCrosswalk(EAST_AVE_X, CROSS_NORTH_Z + 4.4, true, 6.2);

  const dashGeo = new THREE.PlaneGeometry(0.14, 2.2);
  dashGeo.rotateX(-Math.PI * 0.5);
  for (let z = -51; z <= 6; z += 4.6) {
    if (Math.abs(z - CROSS_SOUTH_Z) < 5.5) continue;
    const dash = new THREE.Mesh(dashGeo, roadMarkingMat);
    dash.position.set(EAST_AVE_X, 0.030, z);
    roadGroup.add(dash);
  }

  // =========================================================================
  // 3. DETAILED PROPS, TREES, UTILITY POLES, TRAFFIC LIGHTS & BUILDINGS
  // =========================================================================
  function addSmallAC(parent, x, y, z) {
    // Twin concrete mounting blocks (kuro-burokku) seated solidly on ground y
    for (const fx of [-0.24, 0.24]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.34), concreteMat);
      foot.position.set(x + fx, y + 0.04, z);
      parent.add(foot);
    }
    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.54, 0.28), acMetalMat);
    ac.position.set(x, y + 0.35, z);
    ac.castShadow = true;
    parent.add(ac);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 10), darkMetalMat);
    fan.rotation.x = Math.PI * 0.5;
    fan.position.set(x - 0.1, y + 0.35, z + 0.145);
    parent.add(fan);
    // Insulated copper conduit pipe entering wall behind unit
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.58, 6), concreteMat);
    pipe.position.set(x + 0.34, y + 0.58, z - 0.10);
    parent.add(pipe);
  }

  function addPottedCluster(parent, x, z) {
    for (let i = 0; i < 2; i++) {
      const px = x + i * 0.30;
      const pz = z + (i % 2) * 0.08;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.24, 8), terracottaMat);
      pot.position.set(px, 0.12, pz);
      parent.add(pot);
      for (let c = 0; c < 3; c++) {
        const bush = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.46), broadLeafMat);
        bush.position.set(px, 0.38, pz);
        bush.rotation.y = i * 1.1 + c * (Math.PI / 3);
        parent.add(bush);
      }
    }
  }

  function addTownStreetlamp(x, z, yaw = 0, poolColor = 0xffa046, intensity = 16) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 5.4, 8), darkMetalMat);
    pole.position.y = 2.7;
    pole.castShadow = true;
    g.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.95), darkMetalMat);
    arm.position.set(0, 5.28, 0.45);
    g.add(arm);

    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.21, 0.12, 10), darkMetalMat);
    hood.position.set(0, 5.22, 0.88);
    g.add(hood);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), streetBulbMat);
    bulb.position.set(0, 5.13, 0.88);
    g.add(bulb);

    staticGroup.add(g);

    g.updateMatrixWorld(true);
    const bulbWorld = new THREE.Vector3(0, 5.05, 0.88).applyMatrix4(g.matrixWorld);
    if (lightPool) {
      lightPool.registerLight({
        position: bulbWorld,
        color: poolColor,
        intensity,
        distance: 19,
        decay: 1.85,
        nightOnly: true,
      });
    }

    if (textures.glowSprite) {
      const spMat = new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: poolColor,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spMat);
      sp.position.copy(bulbWorld);
      sp.scale.set(1.75, 1.75, 1);
      sp.userData.noMerge = true;
      staticGroup.add(sp);
      dynamicSprites.push({ sprite: sp, baseOpacity: 0.58 });
    }
  }

  // Japanese Concrete Utility Pole (denchu) returning top wire anchor pins!
  function addTownUtilityPole(x, z, yaw = 0, hasTransformer = false) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;

    const h = 9.8;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.15, h, 10), concreteMat);
    shaft.position.y = h * 0.5;
    shaft.castShadow = true;
    g.add(shaft);

    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.148, 0.85, 10, 1, true), warningWrapMat);
    wrap.position.y = 1.55;
    g.add(wrap);

    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 1.6), galvMat);
    arm1.position.set(0, h - 0.65, 0.1);
    g.add(arm1);

    const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 1.25), galvMat);
    arm2.position.set(0, h - 1.55, 0.08);
    g.add(arm2);

    if (hasTransformer) {
      const tx = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.21, 0.76, 10), galvMat);
      tx.position.set(0.24, 7.2, -0.22);
      g.add(tx);
    }

    staticGroup.add(g);
    g.updateMatrixWorld(true);

    return [
      new THREE.Vector3(0, h - 0.52, -0.62).applyMatrix4(g.matrixWorld),
      new THREE.Vector3(0, h - 0.52, 0.08).applyMatrix4(g.matrixWorld),
      new THREE.Vector3(0, h - 0.52, 0.78).applyMatrix4(g.matrixWorld),
      new THREE.Vector3(0, h - 1.42, -0.45).applyMatrix4(g.matrixWorld),
      new THREE.Vector3(0, h - 1.42, 0.55).applyMatrix4(g.matrixWorld),
    ];
  }

  // Japanese Intersection Traffic Signal (Shingoki)
  function addTrafficSignal(x, z, yaw = 0, isGreen = true) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.10, 5.8, 8), galvMat);
    pole.position.y = 2.9;
    pole.castShadow = true;
    g.add(pole);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 3.2, 6), galvMat);
    arm.rotation.z = Math.PI * 0.5;
    arm.position.set(1.55, 5.45, 0);
    g.add(arm);

    // Signal housing box
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.34, 0.28), galvMat);
    box.position.set(2.35, 5.28, 0);
    g.add(box);

    // 3 light lenses (green, amber off, red)
    const lensGeo = new THREE.CylinderGeometry(0.10, 0.10, 0.06, 10);
    lensGeo.rotateX(Math.PI * 0.5);
    const l0 = new THREE.Mesh(lensGeo, isGreen ? signalGreenMat : darkMetalMat);
    l0.position.set(2.02, 5.28, 0.14);
    g.add(l0);
    const l1 = new THREE.Mesh(lensGeo, darkMetalMat);
    l1.position.set(2.35, 5.28, 0.14);
    g.add(l1);
    const l2 = new THREE.Mesh(lensGeo, isGreen ? darkMetalMat : signalRedMat);
    l2.position.set(2.68, 5.28, 0.14);
    g.add(l2);

    staticGroup.add(g);
  }

  function addVendingMachine(x, z, yaw = 0, isRed = false) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 1.84, 0.68),
      isRed ? towerRedMat : towerWhiteMat
    );
    body.position.y = 0.92;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const front = new THREE.Mesh(
      new THREE.PlaneGeometry(0.94, 1.72),
      isRed ? vendRedMat : vendBlueMat
    );
    front.position.set(0, 0.94, 0.345);
    g.add(front);

    staticGroup.add(g);

    if (lightPool) {
      g.updateMatrixWorld(true);
      const glowPos = new THREE.Vector3(0, 1.15, 0.85).applyMatrix4(g.matrixWorld);
      lightPool.registerLight({
        position: glowPos,
        color: isRed ? 0xffd2be : 0xbce6ff,
        intensity: 7.0,
        distance: 11.5,
        decay: 1.85,
        nightOnly: true,
        dayScale: 0.08,
      });
    }
  }

  // Lush sculpted organic multi-branch tree planted inside a grounded stone/soil planter pit (uekomi)!
  function addTownTree(x, z, scale = 1.0, style = 'broadleaf', withPlanter = true) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    // Grounded stone curb tree pit + dark damp soil (no bare cylinder sticking out of concrete!)
    if (withPlanter) {
      const pit = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 1.18), stoneShrineMat);
      pit.position.y = 0.08;
      pit.receiveShadow = true;
      g.add(pit);
      const soil = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.17, 0.98), soilMat);
      soil.position.y = 0.085;
      g.add(soil);
    }

    const trunkH = 3.4 * scale;
    const leanX = (rng() - 0.5) * 0.55 * scale;
    const leanZ = (rng() - 0.5) * 0.55 * scale;
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.05, 0),
      new THREE.Vector3(leanX * 0.35, trunkH * 0.36, leanZ * 0.35),
      new THREE.Vector3(leanX * 0.85, trunkH * 0.72, leanZ * 0.72),
      new THREE.Vector3(leanX, trunkH, leanZ),
    ]);
    const trunkGeo = new THREE.TubeGeometry(trunkCurve, 10, 0.14 * scale, 7, false);
    const tAttr = trunkGeo.attributes.position;
    for (let i = 0; i < tAttr.count; i++) {
      const vy = tAttr.getY(i);
      const frac = THREE.MathUtils.clamp(vy / trunkH, 0, 1);
      const cPt = trunkCurve.getPointAt(frac);
      const taper = 1.15 - frac * 0.72;
      tAttr.setXYZ(
        i,
        cPt.x + (tAttr.getX(i) - cPt.x) * taper,
        vy,
        cPt.z + (tAttr.getZ(i) - cPt.z) * taper
      );
    }
    trunkGeo.computeVertexNormals();
    const trunk = new THREE.Mesh(trunkGeo, darkWoodMat);
    trunk.castShadow = true;
    g.add(trunk);

    const leafMat =
      style === 'sakura'
        ? sakuraLeafMat
        : style === 'pine'
          ? pineLeafMat
          : broadLeafMat;
    const cardGeo = new THREE.PlaneGeometry(1.0, 1.0);

    // 4 curved organic boughs with dense enveloping foliage clouds
    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2 + rng() * 0.55;
      const attach = trunkCurve.getPointAt(0.58 + b * 0.09);
      const reach = (1.15 + rng() * 0.45) * scale;
      const lift = (0.65 + rng() * 0.55) * scale;
      const mid = new THREE.Vector3(
        attach.x + Math.cos(ang) * reach * 0.55,
        attach.y + lift * 0.55,
        attach.z + Math.sin(ang) * reach * 0.55
      );
      const tip = new THREE.Vector3(
        attach.x + Math.cos(ang) * reach,
        attach.y + lift,
        attach.z + Math.sin(ang) * reach
      );
      const bCurve = new THREE.CatmullRomCurve3([attach, mid, tip]);
      const bGeo = new THREE.TubeGeometry(bCurve, 6, 0.045 * scale, 5, false);
      const bough = new THREE.Mesh(bGeo, darkWoodMat);
      g.add(bough);

      const padCards = style === 'sakura' ? 5 : 4;
      for (let c = 0; c < padCards; c++) {
        const card = new THREE.Mesh(cardGeo, leafMat);
        const sCard = (style === 'sakura' ? 1.55 : 1.45) * scale * (0.76 + rng() * 0.40);
        card.scale.set(sCard, sCard * 0.92, 1);
        card.position.set(
          tip.x + (rng() - 0.5) * 0.95 * scale,
          tip.y + (rng() - 0.35) * 0.72 * scale,
          tip.z + (rng() - 0.5) * 0.95 * scale
        );
        card.rotation.set((rng() - 0.5) * 0.85, rng() * Math.PI * 2, (rng() - 0.5) * 0.5);
        g.add(card);
      }
    }

    // Lush upper crown cluster
    const topPt = trunkCurve.getPointAt(0.98);
    for (let c = 0; c < 6; c++) {
      const card = new THREE.Mesh(cardGeo, leafMat);
      const sCard = 1.65 * scale * (0.78 + rng() * 0.42);
      card.scale.set(sCard, sCard * 0.9, 1);
      card.position.set(
        topPt.x + (rng() - 0.5) * 1.15 * scale,
        topPt.y + (rng() - 0.25) * 0.85 * scale,
        topPt.z + (rng() - 0.5) * 1.15 * scale
      );
      card.rotation.set((rng() - 0.5) * 0.8, rng() * Math.PI * 2, (rng() - 0.5) * 0.5);
      g.add(card);
    }

    staticGroup.add(g);
  }

  // Sculpted Japanese Shrubs, Azalea Bushes (tsutsuji) & Trimmed Hedges (ikegaki)
  function addBushCluster(x, z, count = 4, spread = 1.2, hasBlossoms = false) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const bushGeo = new THREE.DodecahedronGeometry(0.42, 1);
    for (let i = 0; i < count; i++) {
      const sx = (rng() - 0.5) * spread;
      const sz = (rng() - 0.5) * spread;
      const sc = 0.65 + rng() * 0.55;
      const m = new THREE.Mesh(bushGeo, hedgeMat);
      m.scale.set(sc * 1.25, sc * 0.82, sc * 1.15);
      m.position.set(sx, sc * 0.28, sz);
      m.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);

      // Soft leafy alpha-cutout fringe cards so shrubs look fluffy and organic, never polygonal!
      for (let c = 0; c < 3; c++) {
        const card = new THREE.Mesh(
          new THREE.PlaneGeometry(0.85 * sc, 0.72 * sc),
          hasBlossoms && c === 0 ? sakuraLeafMat : broadLeafMat
        );
        card.position.set(sx + (rng() - 0.5) * 0.32, sc * 0.44, sz + (rng() - 0.5) * 0.32);
        card.rotation.set((rng() - 0.5) * 0.5, (c / 3) * Math.PI + rng() * 0.5, (rng() - 0.5) * 0.3);
        g.add(card);
      }
    }
    staticGroup.add(g);
  }

  function addTrimmedHedge(x, z, lenX, lenZ, height = 0.78) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    // Stone curb base + trimmed leafy hedge body + organic top leaf cards
    const curb = new THREE.Mesh(new THREE.BoxGeometry(lenX + 0.14, 0.16, lenZ + 0.14), stoneShrineMat);
    curb.position.y = 0.08;
    g.add(curb);
    const body = new THREE.Mesh(new THREE.BoxGeometry(lenX, height, lenZ), hedgeMat);
    body.position.y = 0.16 + height * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const steps = Math.max(2, Math.round(Math.max(lenX, lenZ) / 0.9));
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps - 0.5;
      const card = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.75), broadLeafMat);
      card.position.set(lenX >= lenZ ? t * lenX : 0, 0.16 + height * 0.82, lenZ > lenX ? t * lenZ : 0);
      card.rotation.set((rng() - 0.5) * 0.4, rng() * Math.PI, (rng() - 0.5) * 0.3);
      g.add(card);
    }
    staticGroup.add(g);
  }

  /**
   * Richly detailed 2-story Japanese Machiya / Shotengai building with:
   * - Concrete plinth, 2-tone plaster/wood floors, horizontal belt course
   * - 3D recessed window frames, mullions, koushi wooden slats, shutter boxes
   * - 2nd-floor drying balcony with metal railing
   * - Rain downspout, overhanging kawara roof & timber fascia
   * - Projecting vertical glowing Japanese kanji shop sign, noren curtain, AC unit & planters!
   */
  function addTownBuilding(cx, cz, w, d, h, yaw = 0, isShop = false) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = yaw;

    const isShowaBiru = isShop && rng() < 0.34; // 3-story narrow Showa commercial building (flat parapet roof!)
    const h1 = 2.85;
    const h2 = isShowaBiru ? 5.2 + rng() * 1.4 : Math.max(2.1, h - h1);
    const totalH = h1 + h2;
    const lowerRoll = rng();
    const lowerMat = isShop
      ? lowerRoll < 0.44
        ? wallMats[5 + Math.floor(rng() * 2)] // glazed ceramic tiles
        : lowerRoll < 0.66
          ? wallMats[8] // traditional Kyoto namako-kabe diamond plaster
          : wallMats[Math.floor(rng() * 3)]
      : lowerRoll < 0.24
        ? wallMats[8] // namako-kabe lower base
        : wallMats[Math.floor(rng() * 3)];

    const upperRoll = rng();
    const upperMat = isShowaBiru
      ? upperRoll < 0.62
        ? wallMats[5 + Math.floor(rng() * 2)]
        : wallMats[7] // weathered Showa corrugated totan cladding
      : upperRoll < 0.36
        ? wallMats[3 + Math.floor(rng() * 2)] // dark/aged cedar siding
        : upperRoll < 0.60
          ? wallMats[7] // corrugated metal totan upper story
          : wallMats[Math.floor(rng() * 3)];

    // Concrete foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.36, d + 0.08), concreteMat);
    plinth.position.y = 0.14;
    g.add(plinth);

    // Ground floor & upper volume
    const floor1 = new THREE.Mesh(new THREE.BoxGeometry(w, h1, d), lowerMat);
    floor1.position.y = 0.24 + h1 * 0.5;
    floor1.castShadow = true;
    floor1.receiveShadow = true;
    g.add(floor1);

    const floor2 = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, h2, d - 0.15), upperMat);
    floor2.position.set(0, 0.24 + h1 + h2 * 0.5, -0.05);
    floor2.castShadow = true;
    floor2.receiveShadow = true;
    g.add(floor2);

    const f2HalfW = (w - 0.12) * 0.5;
    const f2FrontZ = (d - 0.15) * 0.5 - 0.05;

    // Dark timber belt course wrapping front AND side walls + corner pilasters
    const belt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.14, d + 0.10), darkWoodMat);
    belt.position.set(0, 0.24 + h1, 0);
    g.add(belt);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.12, totalH + 0.2, 0.12), darkWoodMat);
        pilaster.position.set(sx * (w * 0.5 - 0.01), totalH * 0.5 + 0.1, sz * (d * 0.5 - 0.01));
        g.add(pilaster);
      }
      // Seated flush on floor2 side wall (f2HalfW) so zero floating gap!
      const sideFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.06, 1.28), darkWoodMat);
      sideFrame.position.set(sx * (f2HalfW + 0.025), 0.24 + h1 + 1.3, 0.35);
      g.add(sideFrame);
      const sideWin = new THREE.Mesh(
        new THREE.PlaneGeometry(1.14, 0.92),
        rng() < 0.38 ? winSoftMat : winDarkMat
      );
      sideWin.position.set(sx * (f2HalfW + 0.058), 0.24 + h1 + 1.3, 0.35);
      sideWin.rotation.y = sx * Math.PI * 0.5;
      g.add(sideWin);
    }

    if (isShowaBiru) {
      // Showa 3-story narrow commercial building: parapet wall, rooftop water tank/AC, 3rd floor window!
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.58, d + 0.12), concreteMat);
      parapet.position.set(0, 0.24 + totalH + 0.26, -0.04);
      g.add(parapet);
      const roofUnit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.95, 1.2), wallMats[7]);
      roofUnit.position.set(w * 0.2, 0.24 + totalH + 0.8, -0.6);
      g.add(roofUnit);
      // 3rd floor horizontal ribbon window seated flush on floor2FrontZ
      const f3W = Math.min(w * 0.68, 3.2);
      const f3Frame = new THREE.Mesh(new THREE.BoxGeometry(f3W + 0.12, 1.28, 0.08), darkMetalMat);
      f3Frame.position.set(0, 0.24 + h1 + h2 * 0.76, f2FrontZ + 0.03);
      g.add(f3Frame);
      const f3Win = new THREE.Mesh(
        new THREE.PlaneGeometry(f3W, 1.16),
        rng() < 0.5 ? winSoftMat : winDarkMat
      );
      f3Win.position.set(0, 0.24 + h1 + h2 * 0.76, f2FrontZ + 0.074);
      g.add(f3Win);
    } else {
      // Enclosed Kawara gabled roof (with solid triangular gable wall filler — ZERO hollow black gaps!)
      const gableFacing = rng() < 0.36;
      const ridgeH = 1.25 + rng() * 0.55;
      const rw = w + 0.72;
      const rd = d + 0.85;
      const roofBaseY = 0.24 + totalH;

      if (!gableFacing) {
        const halfD = rd * 0.5;
        const slopeLen = Math.hypot(halfD, ridgeH);
        const angle = Math.atan2(ridgeH, halfD);
        const panelGeo = new THREE.BoxGeometry(rw, 0.14, slopeLen);
        for (const sgn of [-1, 1]) {
          const slope = new THREE.Mesh(panelGeo, roofMat);
          slope.position.set(0, roofBaseY + ridgeH * 0.5, sgn * halfD * 0.5);
          slope.rotation.x = sgn * angle;
          slope.castShadow = true;
          g.add(slope);
        }
        // Solid triangular gable filler closing left & right ends cleanly!
        const gShape = new THREE.Shape();
        gShape.moveTo(-(d - 0.15) * 0.5, 0);
        gShape.lineTo((d - 0.15) * 0.5, 0);
        gShape.lineTo(0, ridgeH - 0.02);
        gShape.closePath();
        const gableFill = new THREE.ExtrudeGeometry(gShape, { depth: w - 0.14, bevelEnabled: false });
        gableFill.rotateY(Math.PI * 0.5);
        gableFill.translate(-(w - 0.14) * 0.5, roofBaseY, -0.05);
        g.add(new THREE.Mesh(gableFill, darkWoodMat));

        const ridge = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.12, 0.24, 0.24), darkMetalMat);
        ridge.position.set(0, roofBaseY + ridgeH + 0.05, 0);
        g.add(ridge);
        // Sculpted onigawara ridge end caps + front/back eave fascia & rain gutters (noki-doi)
        for (const sx of [-1, 1]) {
          const oni = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.34), darkMetalMat);
          oni.position.set(sx * (rw * 0.5 + 0.04), roofBaseY + ridgeH + 0.12, 0);
          g.add(oni);
        }
        for (const sz of [-1, 1]) {
          const fascia = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.06, 0.12, 0.08), darkWoodMat);
          fascia.position.set(0, roofBaseY - 0.02, sz * (halfD - 0.02));
          g.add(fascia);
          const gutter = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, rw + 0.14, 6), darkMetalMat);
          gutter.rotation.z = Math.PI * 0.5;
          gutter.position.set(0, roofBaseY - 0.06, sz * (halfD + 0.04));
          g.add(gutter);
        }
      } else {
        // Gable end facing the street (classic tsumairi silhouette!)
        const halfW = rw * 0.5;
        const slopeLen = Math.hypot(halfW, ridgeH);
        const angle = Math.atan2(ridgeH, halfW);
        const panelGeo = new THREE.BoxGeometry(slopeLen, 0.14, rd);
        for (const sgn of [-1, 1]) {
          const slope = new THREE.Mesh(panelGeo, roofMat);
          slope.position.set(sgn * halfW * 0.5, roofBaseY + ridgeH * 0.5, 0);
          slope.rotation.z = -sgn * angle;
          slope.castShadow = true;
          g.add(slope);
        }
        const gShape = new THREE.Shape();
        gShape.moveTo(-(w - 0.12) * 0.5, 0);
        gShape.lineTo((w - 0.12) * 0.5, 0);
        gShape.lineTo(0, ridgeH - 0.02);
        gShape.closePath();
        const gableFill = new THREE.ExtrudeGeometry(gShape, { depth: d - 0.16, bevelEnabled: false });
        gableFill.translate(0, roofBaseY, -(d - 0.16) * 0.5 - 0.05);
        g.add(new THREE.Mesh(gableFill, upperMat));

        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, rd + 0.14), darkMetalMat);
        ridge.position.set(0, roofBaseY + ridgeH + 0.05, 0);
        g.add(ridge);
        // Sculpted onigawara ridge end caps + side eave gutters (noki-doi)
        for (const sz of [-1, 1]) {
          const oni = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.38, 0.14), darkMetalMat);
          oni.position.set(0, roofBaseY + ridgeH + 0.12, sz * (rd * 0.5 + 0.05));
          g.add(oni);
        }
        for (const sx of [-1, 1]) {
          const gutter = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, rd + 0.12, 6), darkMetalMat);
          gutter.rotation.x = Math.PI * 0.5;
          gutter.position.set(sx * (halfW + 0.04), roofBaseY - 0.06, 0);
          g.add(gutter);
        }
      }
    }

    // Vertical rain downspout (tate-doi)
    const dsSide = rng() < 0.5 ? -1 : 1;
    const downspout = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, totalH + 0.2, 6), darkMetalMat);
    downspout.position.set(dsSide * (w * 0.46), (totalH + 0.2) * 0.5, d * 0.5 + 0.07);
    g.add(downspout);

    // Front (+Z) striped Japanese shop canopy (tento) OR traditional wooden hisashi eave!
    if (isShop && rng() < 0.48) {
      const awningMat = awningMats[Math.floor(rng() * awningMats.length)];
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.06, 1.05), awningMat);
      canopy.position.set(0, 2.74, d * 0.5 + 0.48);
      canopy.rotation.x = 0.34;
      canopy.castShadow = true;
      g.add(canopy);
    } else {
      const eave = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, 0.09, 0.82), darkWoodMat);
      eave.position.set(0, 2.86, d * 0.5 + 0.36);
      eave.rotation.x = 0.22;
      eave.castShadow = true;
      g.add(eave);
    }

    // Ground-floor 3D framed storefront/door + wooden koushi lattice OR rolled steel Showa shop shutter (shatta)!
    const gfW = Math.min(w * 0.68, isShop ? 3.8 : 2.2);
    const gfH = isShop ? 2.15 : 1.75;
    const gfY = isShop ? 1.24 : 1.38;
    const hasClosedShutter = isShop && rng() < 0.24;
    const hasHalfShutter = isShop && !hasClosedShutter && rng() < 0.32;
    const gfLit = !hasClosedShutter && (isShop || rng() < 0.62);

    const gfGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(gfW, gfH),
      hasClosedShutter ? shopShutterMat : gfLit ? winWarmMat : winDarkMat
    );
    gfGlass.position.set(0, gfY, d * 0.5 + 0.045);
    g.add(gfGlass);

    if (hasClosedShutter || hasHalfShutter) {
      // Steel roller-shutter housing box mounted cleanly above the storefront lintel
      const shBox = new THREE.Mesh(new THREE.BoxGeometry(gfW + 0.18, 0.24, 0.20), darkMetalMat);
      shBox.position.set(0, gfY + gfH * 0.5 + 0.16, d * 0.5 + 0.10);
      g.add(shBox);
      if (hasHalfShutter) {
        // Partially lowered steel shutter apron seated cleanly proud of doorway mullions
        const apronH = gfH * 0.34;
        const apron = new THREE.Mesh(new THREE.PlaneGeometry(gfW - 0.04, apronH), shopShutterMat);
        apron.position.set(0, gfY + gfH * 0.5 - apronH * 0.5, d * 0.5 + 0.105);
        g.add(apron);
      }
    }

    // 3D Wooden Frame + Mullion around ground-floor opening
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(gfW + 0.14, 0.07, 0.11), darkWoodMat);
    frameTop.position.set(0, gfY + gfH * 0.5 + 0.03, d * 0.5 + 0.05);
    g.add(frameTop);
    const frameBot = new THREE.Mesh(new THREE.BoxGeometry(gfW + 0.14, 0.07, 0.12), darkWoodMat);
    frameBot.position.set(0, gfY - gfH * 0.5 - 0.03, d * 0.5 + 0.05);
    g.add(frameBot);
    for (const fx of [-gfW * 0.5 - 0.03, 0, gfW * 0.5 + 0.03]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, gfH + 0.1, 0.10), darkWoodMat);
      post.position.set(fx, gfY, d * 0.5 + 0.05);
      g.add(post);
    }

    // 2nd-floor recessed framed window + shutter box + drying balcony railing (flush on floor2FrontZ!)
    const f2W = Math.min(w * 0.58, 2.45);
    const f2H = 1.28;
    const f2Y = 0.24 + h1 + h2 * 0.48;
    const f2Lit = rng() < 0.45;
    const f2Frame = new THREE.Mesh(new THREE.BoxGeometry(f2W + 0.14, f2H + 0.12, 0.08), darkMetalMat);
    f2Frame.position.set(0, f2Y, f2FrontZ + 0.03);
    g.add(f2Frame);
    const f2Glass = new THREE.Mesh(new THREE.PlaneGeometry(f2W, f2H), f2Lit ? winSoftMat : winDarkMat);
    f2Glass.position.set(0, f2Y, f2FrontZ + 0.075);
    g.add(f2Glass);

    // Storm shutter storage box (amado-bukuro) mounted flush beside 2nd floor window
    const amado = new THREE.Mesh(new THREE.BoxGeometry(0.42, f2H + 0.10, 0.14), rustyMat);
    amado.position.set(f2W * 0.5 + 0.26, f2Y, f2FrontZ + 0.06);
    g.add(amado);

    // 2nd-floor balcony deck & railing on ~60% of buildings
    if (rng() < 0.65) {
      const balW = f2W + 0.65;
      const balY = 0.24 + h1 + 0.18;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(balW, 0.08, 0.62), darkMetalMat);
      deck.position.set(0, balY, d * 0.5 + 0.22);
      g.add(deck);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(balW, 0.035, 0.035), darkMetalMat);
      rail.position.set(0, balY + 0.88, d * 0.5 + 0.50);
      g.add(rail);
      for (let i = -3; i <= 3; i++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.86, 0.02), darkMetalMat);
        sp.position.set((balW * 0.46 * i) / 3, balY + 0.44, d * 0.5 + 0.50);
        g.add(sp);
      }
    }

    // Shop details: projecting glowing vertical kanji signboard + noren curtain + lanterns/crates!
    if (isShop) {
      const signSide = rng() < 0.5 ? -1 : 1;
      const signMat = shopSignMats[Math.floor(rng() * shopSignMats.length)];
      const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.85, 0.58), signMat);
      signBox.position.set(signSide * (w * 0.42), 4.05, d * 0.5 + 0.48);
      g.add(signBox);

      // Steel mounting brackets for projecting sign
      for (const by of [3.45, 4.65]) {
        const brk = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.36), darkMetalMat);
        brk.position.set(signSide * (w * 0.42), by, d * 0.5 + 0.16);
        g.add(brk);
      }

      if (rng() < 0.65) {
        const norenPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.02, 6), darkWoodMat);
        norenPole.rotation.z = Math.PI * 0.5;
        norenPole.position.set(0, 2.55, d * 0.5 + 0.24);
        g.add(norenPole);
        const noren = new THREE.Mesh(
          new THREE.PlaneGeometry(1.85, 0.66),
          rng() < 0.55 ? norenBlueMat : norenRedMat
        );
        noren.position.set(0, 2.22, d * 0.5 + 0.24);
        g.add(noren);
      }

      if (rng() < 0.55) {
        const lx = -signSide * (gfW * 0.42);
        const lz = d * 0.5 + 0.50;
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 5), darkMetalMat);
        cord.position.set(lx, 2.72, lz);
        g.add(cord);
        const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.38, 8), redLanternMat);
        lantern.position.set(lx, 2.38, lz);
        g.add(lantern);
      }

      // Stacked Japanese shop delivery crates beside entrance
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.34), crateBlueMat);
      crate.position.set(-dsSide * (w * 0.38), 0.18, d * 0.5 + 0.26);
      g.add(crate);
    }

    // Ground-level outdoor AC unit & terracotta potted plants on every building!
    addSmallAC(g, dsSide * (w * 0.36), 0, d * 0.5 + 0.20);
    addPottedCluster(g, -dsSide * (w * 0.32), d * 0.5 + 0.24);

    staticGroup.add(g);
  }

  // =========================================================================
  // 4. SIGNATURE LANDMARK 1: CORNER KONBINI (24H CONVENIENCE STORE)
  // =========================================================================
  {
    const kg = new THREE.Group();
    kg.position.set(10.8, 0, -13.6);
    kg.rotation.y = Math.PI; // Faces -Z toward South Shotengai Crossroad!

    const w = 9.2, h = 4.0, d = 6.2;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMats[1]);
    shell.position.y = h * 0.5;
    shell.castShadow = true;
    shell.receiveShadow = true;
    kg.add(shell);

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.96, 0.28), konbiniSignMat);
    fascia.position.set(0, 3.32, d * 0.5 + 0.14);
    kg.add(fascia);

    // Side projecting 24H vertical sign facing the intersection (with mounting brackets!)
    const sideSign = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.1, 0.62), shopSignMats[3]);
    sideSign.position.set(w * 0.5 + 0.35, 3.3, d * 0.5 - 0.5);
    kg.add(sideSign);
    for (const sy of [2.6, 3.9]) {
      const kBrk = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.05), darkMetalMat);
      kBrk.position.set(w * 0.5 + 0.16, sy, d * 0.5 - 0.5);
      kg.add(kBrk);
    }

    const glassFront = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.9, 2.5), konbiniGlassMat);
    glassFront.position.set(0, 1.32, d * 0.5 + 0.05);
    kg.add(glassFront);

    for (const mx of [-2.4, -0.7, 0.7, 2.4]) {
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.55, 0.11), darkMetalMat);
      mul.position.set(mx, 1.32, d * 0.5 + 0.08);
      kg.add(mul);
    }

    // Outdoor trash bin & magazine stand detail
    const bin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.45), towerWhiteMat);
    bin.position.set(-3.6, 0.42, d * 0.5 + 0.32);
    kg.add(bin);

    staticGroup.add(kg);

    if (lightPool) {
      lightPool.registerLight({
        position: new THREE.Vector3(10.8, 2.7, -17.8),
        color: 0xdff2ff,
        intensity: 19,
        distance: 20,
        decay: 1.75,
        nightOnly: true,
        dayScale: 0.05,
      });
    }
  }

  // =========================================================================
  // 5. SIGNATURE LANDMARK 2: TRADITIONAL CORNER IZAKAYA WITH RED LANTERNS
  // =========================================================================
  {
    const ig = new THREE.Group();
    ig.position.set(-10.4, 0, -13.8);
    ig.rotation.y = Math.PI;

    const w = 8.4, h = 5.4, d = 6.0;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMats[3]);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    ig.add(body);

    // Timber belt course, corner posts & 2nd-floor shoji windows on Izakaya (no flat blank upper wall!)
    const izaBelt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.16, d + 0.14), darkWoodMat);
    izaBelt.position.y = 2.86;
    ig.add(izaBelt);

    for (const wx of [-2.1, 1.6]) {
      const uFrame = new THREE.Mesh(new THREE.BoxGeometry(2.16, 1.40, 0.07), darkWoodMat);
      uFrame.position.set(wx, 4.12, d * 0.5 + 0.015);
      ig.add(uFrame);
      const uWin = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.24), winSoftMat);
      uWin.position.set(wx, 4.12, d * 0.5 + 0.056);
      ig.add(uWin);
      for (let s = -2; s <= 2; s++) {
        const kBar = new THREE.Mesh(new THREE.BoxGeometry(0.032, 1.28, 0.045), darkWoodMat);
        kBar.position.set(wx + s * 0.36, 4.12, d * 0.5 + 0.075);
        ig.add(kBar);
      }
    }

    // Gabled kawara roof on Izakaya with SOLID triangular gable end filler (zero hollow black gaps!)
    const izaSlopeLen = Math.hypot((d + 0.9) * 0.5, 1.35);
    const izaAng = Math.atan2(1.35, (d + 0.9) * 0.5);
    const izaSlopeGeo = new THREE.BoxGeometry(w + 0.85, 0.15, izaSlopeLen);
    for (const sgn of [-1, 1]) {
      const sl = new THREE.Mesh(izaSlopeGeo, roofMat);
      sl.position.set(0, h + 0.68, sgn * (d + 0.9) * 0.25);
      sl.rotation.x = sgn * izaAng;
      ig.add(sl);
    }
    const izaGableShape = new THREE.Shape();
    izaGableShape.moveTo(-d * 0.5, 0);
    izaGableShape.lineTo(d * 0.5, 0);
    izaGableShape.lineTo(0, 1.34);
    izaGableShape.closePath();
    const izaGableGeo = new THREE.ExtrudeGeometry(izaGableShape, { depth: w, bevelEnabled: false });
    izaGableGeo.rotateY(Math.PI * 0.5);
    izaGableGeo.translate(-w * 0.5, h, 0);
    ig.add(new THREE.Mesh(izaGableGeo, darkWoodMat));

    const izaRidge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.95, 0.24, 0.26), darkMetalMat);
    izaRidge.position.set(0, h + 1.38, 0);
    ig.add(izaRidge);

    const eave = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.12, 0.98), darkWoodMat);
    eave.position.set(0, 2.72, d * 0.5 + 0.44);
    eave.rotation.x = 0.22;
    ig.add(eave);

    const win = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.98), winWarmMat);
    win.position.set(0, 1.25, d * 0.5 + 0.05);
    ig.add(win);

    // Wooden koushi slats across izakaya facade
    for (let i = -8; i <= 8; i++) {
      if (Math.abs(i) <= 2) continue; // doorway gap
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.98, 0.05), darkWoodMat);
      slat.position.set(i * 0.32, 1.25, d * 0.5 + 0.09);
      ig.add(slat);
    }

    const izaNorenPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.28, 6), darkWoodMat);
    izaNorenPole.rotation.z = Math.PI * 0.5;
    izaNorenPole.position.set(0, 2.48, d * 0.5 + 0.24);
    ig.add(izaNorenPole);
    const noren = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.72), norenBlueMat);
    noren.position.set(0, 2.12, d * 0.5 + 0.24);
    ig.add(noren);

    // Vertical projecting Izakaya sign with mounting brackets
    const izaSign = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.1, 0.62), shopSignMats[1]);
    izaSign.position.set(-w * 0.44, 4.1, d * 0.5 + 0.52);
    ig.add(izaSign);
    for (const iy of [3.4, 4.8]) {
      const iBrk = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.48), darkMetalMat);
      iBrk.position.set(-w * 0.44, iy, d * 0.5 + 0.22);
      ig.add(iBrk);
    }

    for (const lx of [-2.8, -1.35, 1.35, 2.8]) {
      const lCord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.36, 5), darkMetalMat);
      lCord.position.set(lx, 2.62, d * 0.5 + 0.60);
      ig.add(lCord);
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.44, 10), redLanternMat);
      lantern.position.set(lx, 2.28, d * 0.5 + 0.60);
      ig.add(lantern);
    }

    staticGroup.add(ig);

    if (lightPool) {
      lightPool.registerLight({
        position: new THREE.Vector3(-10.4, 2.4, -17.8),
        color: 0xff6e3b,
        intensity: 15,
        distance: 17,
        decay: 1.8,
        nightOnly: true,
      });
    }
  }

  // =========================================================================
  // 6. POPULATE SHOTENGAI, WEST BACKSTREET, EAST AVENUE & CANAL BOULEVARD
  // =========================================================================
  const shotengaiXSlots = [-29.5, -21.5, 20.5, 29.0];
  for (const sx of shotengaiXSlots) {
    addTownBuilding(sx, CROSS_SOUTH_Z + 7.1, 6.9, 6.2, 5.4 + rng() * 1.4, Math.PI, true);
    addTownBuilding(sx, CROSS_SOUTH_Z - 7.1, 6.9, 6.2, 5.2 + rng() * 1.6, 0, true);
  }
  addTownBuilding(-11.2, CROSS_SOUTH_Z - 7.1, 7.2, 6.0, 5.6, 0, true);
  addTownBuilding(11.4, CROSS_SOUTH_Z - 7.1, 7.2, 6.0, 5.4, 0, true);

  for (let z = -50.0; z <= 3.0; z += 7.8) {
    if (Math.abs(z - CROSS_SOUTH_Z) < 6.8) continue;
    addTownBuilding(WEST_LANE_X - 6.3, z, 6.6, 5.8, 5.0 + rng() * 1.2, Math.PI * 0.5, false);
    if (z < -28.0 || z > -13.0) {
      addTownBuilding(WEST_LANE_X + 6.3, z, 6.4, 5.6, 5.1 + rng() * 1.1, -Math.PI * 0.5, false);
    }
  }

  for (let z = -49.0; z <= 5.0; z += 8.4) {
    if (Math.abs(z - CROSS_SOUTH_Z) < 7.2) continue;
    addTownBuilding(EAST_AVE_X - 7.5, z, 7.2, 6.4, 5.8 + rng() * 2.2, Math.PI * 0.5, true);
    if (z < -43.5 || z > -25.0) {
      addTownBuilding(EAST_AVE_X + 7.6, z, 7.4, 6.4, 6.0 + rng() * 2.4, -Math.PI * 0.5, true);
    }
  }

  for (const cx of [-29.0, -20.5, -11.5, -3.0, 16.5, 25.0, 32.5]) {
    addTownBuilding(cx, CROSS_NORTH_Z + 7.4, 7.2, 6.2, 5.3 + rng() * 1.5, Math.PI, rng() < 0.45);
  }

  // Japanese Beverage Vending Machines across town corners
  addVendingMachine(-4.8, CROSS_SOUTH_Z + 3.55, Math.PI, false);
  addVendingMachine(-3.7, CROSS_SOUTH_Z + 3.55, Math.PI, true);
  addVendingMachine(16.2, CROSS_SOUTH_Z - 3.55, 0, false);
  addVendingMachine(WEST_LANE_X + 2.95, -32.0, -Math.PI * 0.5, true);
  addVendingMachine(EAST_AVE_X + 4.1, -27.2, -Math.PI * 0.5, false);
  addVendingMachine(EAST_AVE_X - 4.1, -46.0, Math.PI * 0.5, true);
  addVendingMachine(-6.5, CROSS_NORTH_Z + 3.8, Math.PI, false);

  // Town Streetlamps
  addTownStreetlamp(-26.0, CROSS_SOUTH_Z - 3.3, 0);
  addTownStreetlamp(-14.0, CROSS_SOUTH_Z + 3.3, Math.PI);
  addTownStreetlamp(14.5, CROSS_SOUTH_Z + 3.3, Math.PI);
  addTownStreetlamp(28.0, CROSS_SOUTH_Z - 3.3, 0);
  addTownStreetlamp(WEST_LANE_X - 2.6, -8.0, Math.PI * 0.5);
  addTownStreetlamp(WEST_LANE_X + 2.6, -38.0, -Math.PI * 0.5);
  addTownStreetlamp(EAST_AVE_X - 3.9, -8.0, Math.PI * 0.5);
  addTownStreetlamp(EAST_AVE_X + 3.9, -34.0, -Math.PI * 0.5);
  addTownStreetlamp(EAST_AVE_X - 3.9, -49.0, Math.PI * 0.5);
  addTownStreetlamp(-30.0, CROSS_NORTH_Z + 3.6, Math.PI);
  addTownStreetlamp(-4.0, CROSS_NORTH_Z + 3.6, Math.PI);
  addTownStreetlamp(22.0, CROSS_NORTH_Z + 3.6, Math.PI);
  addTownStreetlamp(38.0, CROSS_NORTH_Z + 3.6, Math.PI);

  // Intersection Traffic Lights (Shingoki)
  addTrafficSignal(-3.4, CROSS_SOUTH_Z - 3.4, 0, true);
  addTrafficSignal(4.2, CROSS_SOUTH_Z + 3.4, Math.PI, false);
  addTrafficSignal(EAST_AVE_X - 4.2, CROSS_SOUTH_Z - 3.6, 0, true);
  addTrafficSignal(EAST_AVE_X + 4.2, CROSS_SOUTH_Z + 3.6, Math.PI, true);

  // Overhead Japanese Utility Poles (denchu) + Crisscrossing Catenary Power Lines across Town!
  const wirePolylines = [];
  const addWireSpan = (pinsA, pinsB) => {
    for (let k = 0; k < Math.min(pinsA.length, pinsB.length); k++) {
      const sag = 0.42 + (k % 3) * 0.14;
      const curve = new CatenaryCurve(pinsA[k], pinsB[k], sag);
      wirePolylines.push(new THREE.TubeGeometry(curve, 10, 0.015, 3, false));
    }
  };

  // Shotengai East-West power line chain
  const southPoles = [
    addTownUtilityPole(-34, CROSS_SOUTH_Z + 3.3, Math.PI, true),
    addTownUtilityPole(-17, CROSS_SOUTH_Z - 3.3, 0, false),
    addTownUtilityPole(6.2, CROSS_SOUTH_Z + 3.3, Math.PI, true),
    addTownUtilityPole(24, CROSS_SOUTH_Z - 3.3, 0, false),
    addTownUtilityPole(36.2, CROSS_SOUTH_Z + 3.3, Math.PI, true),
  ];
  for (let i = 0; i < southPoles.length - 1; i++) {
    addWireSpan(southPoles[i], southPoles[i + 1]);
  }

  // East Avenue North-South power line chain
  const eastPoles = [
    addTownUtilityPole(EAST_AVE_X - 4.0, 2.0, Math.PI * 0.5, false),
    southPoles[4],
    addTownUtilityPole(EAST_AVE_X + 4.0, -39.5, -Math.PI * 0.5, true),
    addTownUtilityPole(EAST_AVE_X - 4.0, CROSS_NORTH_Z + 3.6, Math.PI * 0.5, false),
  ];
  for (let i = 0; i < eastPoles.length - 1; i++) {
    addWireSpan(eastPoles[i], eastPoles[i + 1]);
  }

  // Canal Boulevard East-West power line chain
  const northPoles = [
    addTownUtilityPole(-35, CROSS_NORTH_Z + 3.6, Math.PI, false),
    addTownUtilityPole(-19.5, CROSS_NORTH_Z + 3.6, Math.PI, true),
    addTownUtilityPole(-2.5, CROSS_NORTH_Z + 3.6, Math.PI, false),
    addTownUtilityPole(19.5, CROSS_NORTH_Z + 3.6, Math.PI, true),
    eastPoles[3],
  ];
  for (let i = 0; i < northPoles.length - 1; i++) {
    addWireSpan(northPoles[i], northPoles[i + 1]);
  }

  for (const wg of wirePolylines) {
    const wm = new THREE.Mesh(wg, wireMat);
    staticGroup.add(wm);
  }

  // =========================================================================
  // 7. HORI RAIN CANAL (CUSTOM ANIMATED WATER SHADER) & ARCHED BRIDGE
  // =========================================================================
  const canalWaterMat = createCanalWaterMaterial();
  {
    const canalW = 118.0;
    const canalD = 7.6;

    const waterGeo = new THREE.PlaneGeometry(canalW, canalD, 16, 4);
    waterGeo.rotateX(-Math.PI * 0.5);
    const canalWater = new THREE.Mesh(waterGeo, canalWaterMat);
    canalWater.position.set(2, -0.58, CANAL_Z);
    roadGroup.add(canalWater);

    // Textured stone embankment walls
    const bankGeo = new THREE.BoxGeometry(canalW, 1.05, 0.68);
    const southBank = new THREE.Mesh(bankGeo, blockMat);
    southBank.position.set(2, -0.40, CANAL_Z + canalD * 0.5);
    staticGroup.add(southBank);

    const northBank = new THREE.Mesh(bankGeo, blockMat);
    northBank.position.set(2, -0.40, CANAL_Z - canalD * 0.5);
    staticGroup.add(northBank);

    // Stone coping cap along canal walls
    const capGeo = new THREE.BoxGeometry(canalW, 0.10, 0.78);
    const sCap = new THREE.Mesh(capGeo, stoneShrineMat);
    sCap.position.set(2, 0.14, CANAL_Z + canalD * 0.5);
    staticGroup.add(sCap);

    // Riverside guardrails
    const railSegments = [
      { x0: -48, x1: BRIDGE_X - 2.3 },
      { x0: BRIDGE_X + 2.3, x1: 52 },
    ];
    for (const seg of railSegments) {
      const len = seg.x1 - seg.x0;
      const cx = (seg.x0 + seg.x1) * 0.5;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.06), darkMetalMat);
      topBar.position.set(cx, 0.94, CANAL_Z + canalD * 0.5 - 0.05);
      staticGroup.add(topBar);
      const midBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.04), darkMetalMat);
      midBar.position.set(cx, 0.54, CANAL_Z + canalD * 0.5 - 0.05);
      staticGroup.add(midBar);
      const postCount = Math.floor(len / 3.0);
      for (let i = 0; i <= postCount; i++) {
        const px = seg.x0 + (len * i) / Math.max(1, postCount);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.96, 0.07), darkMetalMat);
        post.position.set(px, 0.48, CANAL_Z + canalD * 0.5 - 0.05);
        staticGroup.add(post);
      }
    }

    // Arched Stone & Vermilion Timber Bridge (hashi)
    const bridgeZ0 = -70.5;
    const bridgeZ1 = -59.0;
    const bridgeSteps = 10;
    const segLen = (bridgeZ1 - bridgeZ0) / bridgeSteps;
    for (let i = 0; i < bridgeSteps; i++) {
      const t = (i + 0.5) / bridgeSteps;
      const zMid = bridgeZ0 + (bridgeZ1 - bridgeZ0) * t;
      const yDeck = 0.04 + Math.sin(t * Math.PI) * 0.34;
      const slope = Math.cos(t * Math.PI) * 0.09;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, segLen + 0.08), stoneShrineMat);
      deck.position.set(BRIDGE_X, yDeck - 0.12, zMid);
      deck.rotation.x = -slope;
      deck.receiveShadow = true;
      staticGroup.add(deck);

      for (const sx of [-2.05, 2.05]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, segLen + 0.06), vermilionMat);
        rail.position.set(BRIDGE_X + sx, yDeck + 0.92, zMid);
        rail.rotation.x = -slope;
        staticGroup.add(rail);
        if (i % 2 === 0) {
          const bal = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.94, 0.10), vermilionMat);
          bal.position.set(BRIDGE_X + sx, yDeck + 0.46, zMid);
          staticGroup.add(bal);
        }
      }
    }

    // 4 Glowing Bridge End-Post Lanterns (giboshi)
    for (const sx of [-2.05, 2.05]) {
      for (const bz of [bridgeZ0 + 0.3, bridgeZ1 - 0.3]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.35, 0.24), stoneShrineMat);
        pillar.position.set(BRIDGE_X + sx, 0.68, bz);
        staticGroup.add(pillar);
        const glow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.18), stoneLanternGlowMat);
        glow.position.set(BRIDGE_X + sx, 1.48, bz);
        staticGroup.add(glow);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 4), stoneShrineMat);
        cap.rotation.y = Math.PI * 0.25;
        cap.position.set(BRIDGE_X + sx, 1.68, bz);
        staticGroup.add(cap);
      }
    }

    if (lightPool) {
      lightPool.registerLight({
        position: new THREE.Vector3(BRIDGE_X, 2.1, CANAL_Z),
        color: 0xffa64a,
        intensity: 15,
        distance: 17,
        decay: 1.85,
        nightOnly: true,
      });
    }

    // Blooming Pink Sakura & Pine Trees + lush canal-bank bushes softening the stone embankment!
    const canalTrees = [
      { x: -42, style: 'sakura' },
      { x: -33, style: 'broadleaf' },
      { x: -24, style: 'sakura' },
      { x: -5, style: 'sakura' },
      { x: 5, style: 'pine' },
      { x: 16, style: 'sakura' },
      { x: 27, style: 'broadleaf' },
      { x: 38, style: 'sakura' },
      { x: 48, style: 'pine' },
    ];
    for (const ct of canalTrees) {
      addTownTree(ct.x, CANAL_Z - 4.9, 1.25 + rng() * 0.35, ct.style, false);
      addBushCluster(ct.x + 2.2, CANAL_Z - 4.2, 4, 2.0, ct.style === 'sakura');
    }
    // Low roadside hedges & azalea shrubs along Canal Boulevard south railing
    addTrimmedHedge(-27, CANAL_Z + 4.35, 7.5, 0.65, 0.62);
    addTrimmedHedge(14, CANAL_Z + 4.35, 8.5, 0.65, 0.62);
    addBushCluster(BRIDGE_X - 3.8, CANAL_Z + 4.3, 4, 1.5, true);
    addBushCluster(BRIDGE_X + 3.8, CANAL_Z + 4.3, 4, 1.5, true);
  }

  // =========================================================================
  // 8. INARI HILLSIDE SHINTO SHRINE PLAZA (x = -14, z = -70 .. -85)
  // =========================================================================
  {
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(26, 0.12, 18), stoneShrineMat);
    plaza.position.set(BRIDGE_X, -0.01, -78.0);
    plaza.receiveShadow = true;
    staticGroup.add(plaza);

    // Low stone perimeter wall behind & flanking the shrine
    const shrineWallBack = new THREE.Mesh(new THREE.BoxGeometry(26, 1.4, 0.3), blockMat);
    shrineWallBack.position.set(BRIDGE_X, 0.7, -87.0);
    staticGroup.add(shrineWallBack);

    // Iconic Vermilion Torii Gate
    const torii = new THREE.Group();
    torii.position.set(BRIDGE_X, 0.05, -71.5);
    for (const sx of [-2.15, 2.15]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.55, 10), darkMetalMat);
      base.position.set(sx, 0.27, 0);
      torii.add(base);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 5.1, 10), vermilionMat);
      pillar.position.set(sx, 2.75, 0);
      pillar.castShadow = true;
      torii.add(pillar);
    }
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.24, 0.24), vermilionMat);
    nuki.position.set(0, 4.35, 0);
    torii.add(nuki);
    const kasagi = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.30, 0.38), vermilionMat);
    kasagi.position.set(0, 5.25, 0);
    torii.add(kasagi);
    const kasagiCap = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.12, 0.44), darkMetalMat);
    kasagiCap.position.set(0, 5.44, 0);
    torii.add(kasagiCap);
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.08), darkMetalMat);
    plaque.position.set(0, 4.78, 0.05);
    torii.add(plaque);
    staticGroup.add(torii);

    // Stone Toro Lanterns
    for (const sx of [-3.6, 3.6]) {
      for (const lz of [-74.5, -79.0]) {
        const lg = new THREE.Group();
        lg.position.set(BRIDGE_X + sx, 0.05, lz);
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.3, 8), stoneShrineMat);
        ped.position.y = 0.65;
        lg.add(ped);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), stoneLanternGlowMat);
        box.position.y = 1.48;
        lg.add(box);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 4), stoneShrineMat);
        roof.rotation.y = Math.PI * 0.25;
        roof.position.y = 1.78;
        lg.add(roof);
        staticGroup.add(lg);
      }
    }

    // Wooden Shinto Haiden Pavilion
    const haiden = new THREE.Group();
    haiden.position.set(BRIDGE_X, 0.05, -84.2);

    const podium = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.55, 6.2), stoneShrineMat);
    podium.position.y = 0.27;
    haiden.add(podium);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.8, 4.8), wallMats[3]);
    hall.position.y = 2.45;
    hall.castShadow = true;
    haiden.add(hall);
    const innerGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.2), winWarmMat);
    innerGlow.position.set(0, 1.85, 2.45);
    haiden.add(innerGlow);
    const offerBox = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.72, 0.75), darkWoodMat);
    offerBox.position.set(0, 0.85, 2.85);
    haiden.add(offerBox);
    const sSlopeGeo = new THREE.BoxGeometry(10.6, 0.18, 4.6);
    for (const sgn of [-1, 1]) {
      const s = new THREE.Mesh(sSlopeGeo, roofMat);
      s.position.set(0, 5.15, sgn * 1.9);
      s.rotation.x = sgn * 0.44;
      haiden.add(s);
    }
    const sRidge = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.32, 0.36), darkMetalMat);
    sRidge.position.set(0, 6.08, 0);
    haiden.add(sRidge);
    staticGroup.add(haiden);

    if (lightPool) {
      lightPool.registerLight({
        position: new THREE.Vector3(BRIDGE_X, 2.4, -79.5),
        color: 0xff9b3e,
        intensity: 17,
        distance: 20,
        decay: 1.8,
        nightOnly: true,
      });
    }

    // Sacred shrine sakura & cedar/pine grove + trimmed hedges & azalea bushes flanking Torii!
    for (const [tx, tz, st] of [
      [-26, -73, 'sakura'],
      [-25, -81, 'pine'],
      [-21, -88, 'pine'],
      [-14, -90, 'pine'],
      [-6, -88, 'sakura'],
      [-2, -80, 'pine'],
      [-2, -73, 'sakura'],
    ]) {
      addTownTree(tx, tz, 1.4 + rng() * 0.4, st, false);
    }
    addTrimmedHedge(BRIDGE_X - 7.4, -71.2, 6.2, 0.78, 0.85);
    addTrimmedHedge(BRIDGE_X + 7.4, -71.2, 6.2, 0.78, 0.85);
    addBushCluster(BRIDGE_X - 5.2, -76.5, 5, 2.2, true);
    addBushCluster(BRIDGE_X + 5.2, -76.5, 5, 2.2, true);
    addBushCluster(BRIDGE_X - 6.8, -82.5, 4, 2.0, false);
    addBushCluster(BRIDGE_X + 6.8, -82.5, 4, 2.0, false);
  }

  // =========================================================================
  // 9. SAKURA POCKET PARK (East Avenue)
  // =========================================================================
  {
    const parkGround = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.08, 15.0), stoneShrineMat);
    parkGround.position.set(50.2, 0.0, -34.2);
    parkGround.receiveShadow = true;
    staticGroup.add(parkGround);

    const wallE = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.35, 15.0), blockMat);
    wallE.position.set(56.8, 0.68, -34.2);
    staticGroup.add(wallE);

    for (const bz of [-38.5, -34.0, -29.5]) {
      const bench = new THREE.Group();
      bench.position.set(53.2, 0.04, bz);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 1.65), darkWoodMat);
      seat.position.y = 0.44;
      bench.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 1.65), darkWoodMat);
      back.position.set(0.22, 0.68, 0);
      bench.add(back);
      // Grounded cast-iron bench legs + back braces (zero floating!)
      for (const lz of [-0.66, 0.66]) {
        const legFront = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.44, 0.055), darkMetalMat);
        legFront.position.set(-0.18, 0.22, lz);
        bench.add(legFront);
        const legBack = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.86, 0.055), darkMetalMat);
        legBack.position.set(0.20, 0.43, lz);
        bench.add(legBack);
        const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.05), darkMetalMat);
        crossbar.position.set(0.01, 0.20, lz);
        bench.add(crossbar);
      }
      staticGroup.add(bench);
    }

    addTownStreetlamp(49.5, -34.2, Math.PI, 0xffb262, 15);
    addTownTree(54.2, -39.2, 1.35, 'sakura', true);
    addTownTree(54.5, -28.8, 1.25, 'sakura', true);
    addTownTree(46.8, -39.5, 1.15, 'broadleaf', true);

    // Park border hedges, flowering azalea clusters & street-corner greenery across town!
    addTrimmedHedge(50.2, -41.4, 11.5, 0.72, 0.78);
    addTrimmedHedge(50.2, -27.0, 11.5, 0.72, 0.78);
    addBushCluster(55.4, -34.2, 5, 2.4, true);
    addBushCluster(46.2, -28.5, 4, 1.6, true);

    // Street-corner planter trees & low shrubs along Shotengai & East Avenue
    addTownTree(-18.2, CROSS_SOUTH_Z + 3.85, 0.95, 'sakura', true);
    addTownTree(19.0, CROSS_SOUTH_Z - 3.85, 0.98, 'broadleaf', true);
    addTownTree(EAST_AVE_X - 4.4, -12.0, 1.02, 'sakura', true);
    addTownTree(EAST_AVE_X + 4.5, -47.0, 1.05, 'broadleaf', true);
    addBushCluster(-15.5, CROSS_SOUTH_Z + 3.8, 3, 1.2, true);
    addBushCluster(16.8, CROSS_SOUTH_Z + 3.8, 3, 1.2, false);
  }

  // =========================================================================
  // 10. ARCHITECTURAL JAPANESE CITY SKYLINE & STEEL RADIO TOWER
  // =========================================================================
  {
    const skylineRng = createRng(8842);
    for (let i = 0; i < 42; i++) {
      const angle = (i / 42) * Math.PI * 2 + (skylineRng() - 0.5) * 0.11;
      const dist = 76 + skylineRng() * 94;
      const bx = Math.cos(angle) * dist;
      const bz = -36 + Math.sin(angle) * dist;
      const bw = 10 + skylineRng() * 14;
      const bd = 10 + skylineRng() * 14;
      const bh = 15 + skylineRng() * 34;

      const bg = new THREE.Group();
      bg.position.set(bx, 0, bz);
      bg.rotation.y = (skylineRng() - 0.5) * 0.45;

      const towerMat = skylineTowerMats[i % skylineTowerMats.length];
      const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), towerMat);
      tower.position.y = bh * 0.5 - 0.5;
      bg.add(tower);

      // Rooftop parapet rim + stepped mechanical penthouse + water tower
      const rim = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.4, 0.65, bd + 0.4), concreteMat);
      rim.position.y = bh - 0.2;
      bg.add(rim);

      const pent = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.42, 3.2, bd * 0.42),
        concreteMat
      );
      pent.position.set(bw * 0.1, bh + 1.3, 0);
      bg.add(pent);

      // Occasional rooftop vertical illuminated billboard on skyline towers
      if (skylineRng() < 0.35) {
        const billMat = shopSignMats[Math.floor(skylineRng() * shopSignMats.length)];
        const bill = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.55, 4.2, 0.4), billMat);
        bill.position.set(0, bh + 2.1, bd * 0.48);
        bg.add(bill);
      }

      if (bh > 32) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 6.5, 5), darkMetalMat);
        mast.position.set(-bw * 0.15, bh + 3.2, 0);
        bg.add(mast);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), beaconRedMat);
        beacon.position.set(-bw * 0.15, bh + 6.6, 0);
        bg.add(beacon);
      }

      staticGroup.add(bg);
    }

    // Iconic Japanese Red-and-White Steel Communications Tower (Tokyo Tower homage)
    const radioTower = new THREE.Group();
    radioTower.position.set(-76, 0, -148);
    const tiers = [
      { y: 12, rBot: 7.5, rTop: 4.2, h: 24, mat: towerRedMat },
      { y: 31, rBot: 4.2, rTop: 2.8, h: 14, mat: towerWhiteMat },
      { y: 45, rBot: 2.8, rTop: 1.6, h: 14, mat: towerRedMat },
      { y: 58, rBot: 1.6, rTop: 0.7, h: 12, mat: towerWhiteMat },
      { y: 70, rBot: 0.45, rTop: 0.12, h: 14, mat: towerRedMat },
    ];
    for (const tr of tiers) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(tr.rTop, tr.rBot, tr.h, 4), tr.mat);
      m.rotation.y = Math.PI * 0.25;
      m.position.y = tr.y;
      radioTower.add(m);
    }
    const deck1 = new THREE.Mesh(new THREE.BoxGeometry(8.4, 3.6, 8.4), towerWhiteMat);
    deck1.position.y = 33;
    radioTower.add(deck1);
    const deckGlow = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.35, 8.6), winWarmMat);
    deckGlow.position.y = 33;
    radioTower.add(deckGlow);

    const deck2 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 4.4), towerWhiteMat);
    deck2.position.y = 55;
    radioTower.add(deck2);

    const tipBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), beaconRedMat);
    tipBeacon.position.y = 77.5;
    radioTower.add(tipBeacon);

    staticGroup.add(radioTower);
  }

  let lastNightFactor = 1.0;

  function setNightFactor(nightFactor, timeKey = 'senja') {
    const f = Math.max(0, nightFactor);
    lastNightFactor = f;
    const dayMode = f < 0.2;
    winWarmMat.emissiveIntensity = 3.2 * f;
    winSoftMat.emissiveIntensity = 1.9 * f;
    winWarmMat.color.setHex(dayMode ? 0x182334 : 0x4a311c);
    winSoftMat.color.setHex(dayMode ? 0x1a2636 : 0x3f3224);

    konbiniSignMat.emissiveIntensity = 0.28 + 1.65 * f;
    konbiniGlassMat.emissiveIntensity = 0.22 + 2.2 * f;
    redLanternMat.emissiveIntensity = 0.18 + 4.8 * f;
    stoneLanternGlowMat.emissiveIntensity = 0.12 + 5.2 * f;
    streetBulbMat.emissiveIntensity = 12.0 * f;
    vendBlueMat.emissiveIntensity = 0.08 + 0.42 * f;
    vendRedMat.emissiveIntensity = 0.08 + 0.40 * f;
    for (let s = 0; s < skylineTowerMats.length; s++) {
      skylineTowerMats[s].emissiveIntensity = (1.65 + (s % 2) * 0.35) * Math.max(0, f - 0.12);
    }
    beaconRedMat.emissiveIntensity = 1.6 + 8.0 * f;
    for (const sm of shopSignMats) {
      sm.emissiveIntensity = 0.18 + 1.85 * f;
    }

    // Sync canal water shader palette to Pagi / Siang / Senja / Malam!
    canalWaterMat.uniforms.uLanternGlow.value = 0.15 + f;
    if (timeKey === 'pagi') {
      canalWaterMat.uniforms.uSkyColor.value.setHex(0x8bb6e6);
      canalWaterMat.uniforms.uHorizonColor.value.setHex(0xffcca0);
      canalWaterMat.uniforms.uDeepColor.value.setHex(0x1b3346);
    } else if (timeKey === 'siang') {
      canalWaterMat.uniforms.uSkyColor.value.setHex(0x529ce6);
      canalWaterMat.uniforms.uHorizonColor.value.setHex(0xcbe2f6);
      canalWaterMat.uniforms.uDeepColor.value.setHex(0x16384d);
    } else if (timeKey === 'malam') {
      canalWaterMat.uniforms.uSkyColor.value.setHex(0x122244);
      canalWaterMat.uniforms.uHorizonColor.value.setHex(0x282644);
      canalWaterMat.uniforms.uDeepColor.value.setHex(0x050912);
    } else {
      canalWaterMat.uniforms.uSkyColor.value.setHex(0x3a5296);
      canalWaterMat.uniforms.uHorizonColor.value.setHex(0xe87a52);
      canalWaterMat.uniforms.uDeepColor.value.setHex(0x0c1422);
    }

    const showSprites = f > 0.12;
    for (let i = 0; i < dynamicSprites.length; i++) {
      const ds = dynamicSprites[i];
      ds.sprite.visible = showSprites;
      ds.sprite.material.opacity = ds.baseOpacity * Math.min(1.25, f);
    }
  }

  function update(time) {
    canalWaterMat.uniforms.uTime.value = time;
    // Rhythmic pulsing aviation warning beacons on Tokyo Tower & tallest skyscrapers
    const beaconPulse = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(time * 2.8), 2.0);
    beaconRedMat.emissiveIntensity = (1.6 + 8.5 * lastNightFactor) * beaconPulse;
    // Subtle traffic signal green/red pulse cycle at Shotengai intersections
    const cycle = (time * 0.14) % 1.0;
    const isGreenPhase = cycle < 0.55;
    signalGreenMat.emissiveIntensity = isGreenPhase ? 6.5 : 0.25;
    signalRedMat.emissiveIntensity = isGreenPhase ? 0.25 : 6.5;
  }

  return {
    staticGroup,
    roadGroup,
    setNightFactor,
    update,
  };
}
