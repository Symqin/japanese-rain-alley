import * as THREE from 'three';
import { createExtraBuildingTextures } from './extraBuildingTextures.js';

// ---------------------------------------------------------------------------
// Deterministic PRNG & Fast Tileable Noise Primitives
// ---------------------------------------------------------------------------

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fast deterministic integer 2D hash -> [0, 1)
function hash2i(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function clampByte(v) {
  return v <= 0 ? 0 : v >= 255 ? 255 : (v + 0.5) | 0;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Power-of-two seamlessly tileable 2D value noise on [0, 1) x [0, 1)
function tileValueNoise(u, v, period, seed) {
  const mask = period - 1;
  const x = u * period;
  const y = v * period;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const sx = xf * xf * (3 - 2 * xf);
  const sy = yf * yf * (3 - 2 * yf);

  const x0 = xi & mask;
  const x1 = (x0 + 1) & mask;
  const y0 = yi & mask;
  const y1 = (y0 + 1) & mask;

  const n00 = hash2i(x0, y0, seed);
  const n10 = hash2i(x1, y0, seed);
  const n01 = hash2i(x0, y1, seed);
  const n11 = hash2i(x1, y1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

// Tileable fBm (basePeriod must be power of 2; each octave doubles period)
function tileFbm(u, v, basePeriod, octaves, seed, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += tileValueNoise(u, v, period, seed + o * 97) * amp;
    norm += amp;
    amp *= gain;
    period <<= 1;
  }
  return sum / norm;
}

// Precompute a tileable fBm Float32Array grid for ultra-fast upsampling
function buildFbmGrid(gridSize, basePeriod, octaves, seed, gain = 0.5) {
  const grid = new Float32Array(gridSize * gridSize);
  const inv = 1 / gridSize;
  for (let y = 0; y < gridSize; y++) {
    const v = y * inv;
    const row = y * gridSize;
    for (let x = 0; x < gridSize; x++) {
      grid[row + x] = tileFbm(x * inv, v, basePeriod, octaves, seed, gain);
    }
  }
  return grid;
}

// Precompute a tileable anisotropic fBm Float32Array grid (different X/Y base periods)
function buildAnisoFbmGrid(gridSize, periodX, periodY, octaves, seed, gain = 0.5) {
  const grid = new Float32Array(gridSize * gridSize);
  const inv = 1 / gridSize;
  for (let y = 0; y < gridSize; y++) {
    const v = y * inv;
    const row = y * gridSize;
    for (let x = 0; x < gridSize; x++) {
      const u = x * inv;
      let sum = 0;
      let amp = 1;
      let norm = 0;
      let px = periodX;
      let py = periodY;
      for (let o = 0; o < octaves; o++) {
        const mx = px - 1;
        const my = py - 1;
        const fx = u * px;
        const fy = v * py;
        const xi = Math.floor(fx);
        const yi = Math.floor(fy);
        const tx = fx - xi;
        const ty = fy - yi;
        const sx = tx * tx * (3 - 2 * tx);
        const sy = ty * ty * (3 - 2 * ty);
        const x0 = xi & mx;
        const x1 = (x0 + 1) & mx;
        const y0 = yi & my;
        const y1 = (y0 + 1) & my;
        const s = seed + o * 131;
        const n00 = hash2i(x0, y0, s);
        const n10 = hash2i(x1, y0, s);
        const n01 = hash2i(x0, y1, s);
        const n11 = hash2i(x1, y1, s);
        const nx0 = n00 + (n10 - n00) * sx;
        const nx1 = n01 + (n11 - n01) * sx;
        sum += (nx0 + (nx1 - nx0) * sy) * amp;
        norm += amp;
        amp *= gain;
        px <<= 1;
        py <<= 1;
      }
      grid[row + x] = sum / norm;
    }
  }
  return grid;
}

// Bilinear sample from a power-of-two seamless grid at u, v in any real range
function sampleGrid(grid, gridSize, u, v) {
  const mask = gridSize - 1;
  const x = u * gridSize;
  const y = v * gridSize;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const x0 = xi & mask;
  const x1 = (x0 + 1) & mask;
  const y0 = yi & mask;
  const y1 = (y0 + 1) & mask;
  const r0 = y0 * gridSize;
  const r1 = y1 * gridSize;
  const a = grid[r0 + x0];
  const b = grid[r0 + x1];
  const c = grid[r1 + x0];
  const d = grid[r1 + x1];
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

// Precompute seamlessly tileable Worley edge distance (f2 - f1) with optional domain warp
function buildWorleyEdgeGrid(gridSize, period, seed, warpGrid = null, warpSize = 0, warpAmp = 0) {
  const ptsX = new Float32Array(period * period);
  const ptsY = new Float32Array(period * period);
  for (let cy = 0; cy < period; cy++) {
    for (let cx = 0; cx < period; cx++) {
      const idx = cy * period + cx;
      ptsX[idx] = 0.14 + 0.72 * hash2i(cx, cy, seed);
      ptsY[idx] = 0.14 + 0.72 * hash2i(cx, cy, seed + 503);
    }
  }

  const out = new Float32Array(gridSize * gridSize);
  const inv = 1 / gridSize;
  const mask = period - 1;
  const isPow2 = (period & mask) === 0;

  for (let y = 0; y < gridSize; y++) {
    const v0 = y * inv;
    const row = y * gridSize;
    for (let x = 0; x < gridSize; x++) {
      let u = x * inv;
      let v = v0;
      if (warpGrid) {
        const wx = sampleGrid(warpGrid, warpSize, u, v) - 0.5;
        const wy = sampleGrid(warpGrid, warpSize, u + 0.37, v + 0.61) - 0.5;
        u += wx * warpAmp;
        v += wy * warpAmp;
      }
      const px = u * period;
      const py = v * period;
      const ix = Math.floor(px);
      const iy = Math.floor(py);

      let d1 = 1e9;
      let d2 = 1e9;

      for (let oy = -1; oy <= 1; oy++) {
        const ny = iy + oy;
        const wy = isPow2 ? ny & mask : ((ny % period) + period) % period;
        const wRow = wy * period;
        for (let ox = -1; ox <= 1; ox++) {
          const nx = ix + ox;
          const wx = isPow2 ? nx & mask : ((nx % period) + period) % period;
          const idx = wRow + wx;
          const dx = nx + ptsX[idx] - px;
          const dy = ny + ptsY[idx] - py;
          const d = dx * dx + dy * dy;
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) {
            d2 = d;
          }
        }
      }
      out[row + x] = Math.sqrt(d2) - Math.sqrt(d1);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Canvas & Texture Helpers
// ---------------------------------------------------------------------------

function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function makeTexture(canvas, { isColor = false, repeat = true, anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Sobel height-to-normal conversion (OpenGL tangent-space convention for Three.js)
// Optional flattenField (0..1) smoothly flattens normals to neutral (128, 128, 255)
function heightToNormalCanvas(heightField, w, h, strength, flattenField = null) {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const wm = w - 1;
  const hm = h - 1;
  const pow2W = (w & wm) === 0;
  const pow2H = (h & hm) === 0;

  for (let y = 0; y < h; y++) {
    const ym1 = pow2H ? (y - 1) & hm : (y - 1 + h) % h;
    const yp1 = pow2H ? (y + 1) & hm : (y + 1) % h;
    const rT = ym1 * w;
    const rM = y * w;
    const rB = yp1 * w;

    for (let x = 0; x < w; x++) {
      const xm1 = pow2W ? (x - 1) & wm : (x - 1 + w) % w;
      const xp1 = pow2W ? (x + 1) & wm : (x + 1) % w;

      const tl = heightField[rT + xm1];
      const t = heightField[rT + x];
      const tr = heightField[rT + xp1];
      const l = heightField[rM + xm1];
      const r = heightField[rM + xp1];
      const bl = heightField[rB + xm1];
      const b = heightField[rB + x];
      const br = heightField[rB + xp1];

      // +X right, +Y up (since Three.js CanvasTexture flipY = true)
      const dX = (tl + 2 * l + bl) - (tr + 2 * r + br);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = dX * strength;
      let ny = dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + 1.0);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      if (flattenField) {
        const fl = flattenField[rM + x];
        if (fl > 0) {
          const keep = 1 - fl;
          nx *= keep;
          ny *= keep;
          nz = nz * keep + fl;
          const il = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
          nx *= il;
          ny *= il;
          nz *= il;
        }
      }

      const o = (rM + x) << 2;
      data[o] = clampByte((nx * 0.5 + 0.5) * 255);
      data[o + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      data[o + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ---------------------------------------------------------------------------
// 1. ASPHALT (1024x1024) - Wet Japanese Alley Road with Puddles & Cracks
// ---------------------------------------------------------------------------

function generateAsphalt(anisotropy) {
  const W = 1024;
  const H = 1024;
  const invW = 1 / W;
  const invH = 1 / H;

  // Low/mid-frequency fields precomputed at 256x256 (zero visual loss, 16x faster)
  const G = 256;
  const puddleBase = buildFbmGrid(G, 2, 4, 101, 0.54);
  const warpGrid = buildFbmGrid(G, 4, 3, 211, 0.5);
  const macroTone = buildFbmGrid(G, 4, 4, 307, 0.52);
  const medGrit = buildFbmGrid(G, 32, 2, 409, 0.5);
  const stressMask = buildFbmGrid(G, 2, 3, 521, 0.55);

  // Organic alligator cracks via domain-warped Worley edge fields
  const crackMajor = buildWorleyEdgeGrid(G, 6, 613, warpGrid, G, 0.085);
  const crackMinor = buildWorleyEdgeGrid(G, 14, 727, warpGrid, G, 0.045);

  const albedoCanvas = createCanvas(W, H);
  const roughCanvas = createCanvas(W, H);
  const puddleCanvas = createCanvas(W, H);

  const aCtx = albedoCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const pCtx = puddleCanvas.getContext('2d');

  const aImg = aCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const pImg = pCtx.createImageData(W, H);

  const aData = aImg.data;
  const rData = rImg.data;
  const pData = pImg.data;

  const heightField = new Float32Array(W * H);
  const flattenField = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y * invH;
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const idx = row + x;
      const o = idx << 2;

      // Sample macro & medium fields
      const wx = sampleGrid(warpGrid, G, u, v) - 0.5;
      const wy = sampleGrid(warpGrid, G, u + 0.41, v + 0.29) - 0.5;

      // Subtle wheel-track/drainage channel bias makes puddles elongate naturally along the alley
      const trackBias = 0.06 * Math.sin(u * Math.PI * 4 + wx * 1.6) + 0.03 * Math.cos(v * Math.PI * 2);
      const rawPuddle = sampleGrid(puddleBase, G, u + wx * 0.06, v + wy * 0.06) + trackBias;

      // High-frequency aggregate stone grain (1px + 2px scale)
      const h1 = hash2i(x, y, 811);
      const h2 = hash2i(x >> 1, y >> 1, 919);
      const h3 = hash2i(x >> 2, y >> 2, 1021);
      const mg = sampleGrid(medGrit, G, u, v);
      const aggregate = h1 * 0.38 + h2 * 0.37 + h3 * 0.15 + mg * 0.1;

      // Rectangular Japanese utility repair patches (seamlessly inside tile)
      // Patch A: utility trench cut along u in [0.10, 0.34], v in [0.16, 0.78]
      const duA = Math.min(Math.abs(u - 0.10), Math.abs(u - 0.34));
      const dvA = Math.min(Math.abs(v - 0.16), Math.abs(v - 0.78));
      const inPatchA = u > 0.10 && u < 0.34 && v > 0.16 && v < 0.78;
      const borderDistA = inPatchA
        ? Math.min(duA, dvA)
        : Math.hypot(Math.max(0.10 - u, u - 0.34, 0), Math.max(0.16 - v, v - 0.78, 0));

      // Patch B: smaller manhole/pipe patch u in [0.62, 0.86], v in [0.54, 0.88]
      const duB = Math.min(Math.abs(u - 0.62), Math.abs(u - 0.86));
      const dvB = Math.min(Math.abs(v - 0.54), Math.abs(v - 0.88));
      const inPatchB = u > 0.62 && u < 0.86 && v > 0.54 && v < 0.88;
      const borderDistB = inPatchB
        ? Math.min(duB, dvB)
        : Math.hypot(Math.max(0.62 - u, u - 0.86, 0), Math.max(0.54 - v, v - 0.88, 0));

      const seamJitter = (wx * 0.0045 + (mg - 0.5) * 0.0022);
      const minSeamDist = Math.min(borderDistA, borderDistB) + seamJitter;
      const tarSeam = 1 - smoothstep(0.002, 0.0075, Math.abs(minSeamDist));
      const seamCrack = 1 - smoothstep(0.0005, 0.0024, Math.abs(minSeamDist));

      // Alligator cracks & dark tar crack-filler lines
      const stress = smoothstep(0.38, 0.66, sampleGrid(stressMask, G, u, v));
      const eMaj = sampleGrid(crackMajor, G, u, v);
      const eMin = sampleGrid(crackMinor, G, u, v);

      const majCrack = (1 - smoothstep(0.006, 0.024, eMaj)) * (0.55 + 0.45 * stress);
      const majTarBand = (1 - smoothstep(0.014, 0.044, eMaj)) * smoothstep(0.45, 0.72, stress);
      const minCrack = (1 - smoothstep(0.004, 0.017, eMin)) * stress * 0.85;
      const crackDepth = clamp(Math.max(majCrack, minCrack * 0.75, seamCrack * 0.9), 0, 1);
      const tarFactor = clamp(Math.max(tarSeam * 0.9, majTarBand * 0.75), 0, 1);

      // Puddle map classification:
      // Puddles: 220..255 | Damp wet margins: 100..180 | Drier matte patches: 0..40
      const pEdgeNoise = (aggregate - 0.5) * 0.045 + crackDepth * 0.05;
      const pVal = rawPuddle + pEdgeNoise;

      let puddleByte;
      let roughness;
      let wetness;
      let flatten = 0;

      if (pVal > 0.575) {
        // Organic connected puddle interior (220..255)
        const t = smoothstep(0.575, 0.625, pVal);
        puddleByte = 220 + t * 35;
        // Mirror-smooth 0.04 inside puddle, smooth shoreline meniscus
        roughness = lerp(0.14, 0.04, t);
        wetness = 1.0;
        flatten = smoothstep(0.575, 0.605, pVal);
      } else if (pVal > 0.44) {
        // Damp dark-wet margin sheen zone (100..180)
        const t = (pVal - 0.44) / (0.575 - 0.44);
        puddleByte = 100 + t * 80;
        // Wet sheen 0.24..0.42 modulated by aggregate micro-pebbles
        roughness = lerp(0.42, 0.24, t) + (aggregate - 0.5) * 0.09;
        wetness = lerp(0.62, 0.95, t);
      } else {
        // Drier matte asphalt patches (0..40)
        const t = smoothstep(0.32, 0.44, pVal);
        puddleByte = t * 40;
        // Rough drying matte 0.84..0.96
        roughness = lerp(0.95, 0.84, t) + (aggregate - 0.5) * 0.06;
        wetness = lerp(0.08, 0.35, t);
      }

      // Smooth transition bridge right around 0.44 so there's no hard step
      if (pVal > 0.42 && pVal < 0.46) {
        const b = smoothstep(0.42, 0.46, pVal);
        const dryR = 0.85 + (aggregate - 0.5) * 0.06;
        const wetR = 0.42 + (aggregate - 0.5) * 0.09;
        roughness = lerp(dryR, wetR, b);
        wetness = lerp(0.32, 0.64, b);
      }

      // Glossy tar filler & seam strips have smoother bituminous sheen when not submerged
      if (tarFactor > 0.05 && flatten < 0.9) {
        roughness = lerp(roughness, 0.28 + (h1 - 0.5) * 0.06, tarFactor * (1 - flatten));
      }
      // Deep crack crevices are slightly rougher/shadowed
      roughness = clamp(roughness + crackDepth * 0.14 * (1 - flatten), 0.035, 0.98);

      // Albedo synthesis: porous charcoal-grey aggregate + mineral speckles + wet darkening
      const tone = sampleGrid(macroTone, G, u, v);
      let baseLum = 44 + (tone - 0.5) * 14 + (aggregate - 0.5) * 26;

      // Patched asphalt sections have distinct age/aggregate shading
      if (inPatchA) baseLum -= 5.5;
      if (inPatchB) baseLum += 4.5;

      // Subtle warm/cool mineral speckles (quartz, feldspar, basalt)
      let rC = baseLum;
      let gC = baseLum + 1.0;
      let bC = baseLum + 3.2;

      if (h1 > 0.925) {
        // Warm granite/quartz mineral fleck
        const sp = (h1 - 0.925) * 260;
        rC += sp * 1.15;
        gC += sp * 0.95;
        bC += sp * 0.72;
      } else if (h1 < 0.075) {
        // Dark basalt pit
        const dp = (0.075 - h1) * 190;
        rC -= dp;
        gC -= dp;
        bC -= dp * 0.85;
      } else if (h2 > 0.88 && h1 > 0.55) {
        // Cool silvery mica speckle
        rC += 10;
        gC += 11;
        bC += 13;
      }

      // Wet darkening (real wet asphalt drops diffuse reflectance dramatically)
      const wetDark = lerp(1.0, 0.46, wetness);
      rC *= wetDark;
      gC *= wetDark * 1.01;
      bC *= wetDark * 1.05;

      // Subtle silt ring right around puddle edge
      const ring = Math.exp(-Math.pow((pVal - 0.57) / 0.018, 2));
      rC -= ring * 3.5;
      gC -= ring * 3.0;
      bC -= ring * 2.5;

      // Dark tar filler & deep crack interior shadow
      if (tarFactor > 0) {
        rC = lerp(rC, 12, tarFactor * 0.82);
        gC = lerp(gC, 13, tarFactor * 0.82);
        bC = lerp(bC, 15, tarFactor * 0.82);
      }
      if (crackDepth > 0) {
        const darken = 1 - crackDepth * 0.78;
        rC *= darken;
        gC *= darken;
        bC *= darken;
      }

      aData[o] = clampByte(rC);
      aData[o + 1] = clampByte(gC);
      aData[o + 2] = clampByte(bC);
      aData[o + 3] = 255;

      const rb = clampByte(roughness * 255);
      rData[o] = rb;
      rData[o + 1] = rb;
      rData[o + 2] = rb;
      rData[o + 3] = 255;

      const pb = clampByte(puddleByte);
      pData[o] = pb;
      pData[o + 1] = pb;
      pData[o + 2] = pb;
      pData[o + 3] = 255;

      // Height field: bumpy stone aggregate + crisp crack grooves + subtle raised tar lip
      heightField[idx] =
        0.55 +
        (aggregate - 0.5) * 0.34 +
        (tone - 0.5) * 0.08 +
        tarFactor * 0.045 -
        crackDepth * 0.42;
      flattenField[idx] = flatten;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  pCtx.putImageData(pImg, 0, 0);

  const normalCanvas = heightToNormalCanvas(heightField, W, H, 2.2, flattenField);

  return {
    map: makeTexture(albedoCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
    puddleMap: makeTexture(puddleCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 2. JAPANESE MORUTARU PLASTER & SIDING PANELS (512x512) - High-Relief Weathered
// ---------------------------------------------------------------------------

function generatePlaster({ baseRGB, stainRGB, seed, anisotropy }) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;

  const blotchGrid = buildFbmGrid(G, 4, 4, seed + 17, 0.58);
  const trowelGrid = buildAnisoFbmGrid(G, 8, 4, 4, seed + 53, 0.55);
  const streakGrid = buildAnisoFbmGrid(G, 32, 2, 3, seed + 89, 0.56);
  const warpGrid = buildFbmGrid(G, 4, 3, seed + 137, 0.52);
  const crackGrid = buildWorleyEdgeGrid(G, 4, seed + 193, warpGrid, G, 0.09);

  // Precompute 1D horizontal rainwater drip lengths from eaves/window sills
  const dripLen = new Float32Array(W);
  const dripStr = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const u = x * invW;
    const n1 = tileFbm(u, 0.13, 16, 3, seed + 251, 0.58);
    const n2 = tileFbm(u, 0.77, 32, 2, seed + 311, 0.55);
    const peak = smoothstep(0.46, 0.78, n1 * 0.65 + n2 * 0.35);
    dripLen[x] = 0.14 + peak * 0.68;
    dripStr[x] = peak;
  }

  const albedoCanvas = createCanvas(W, H);
  const roughCanvas = createCanvas(W, H);
  const aCtx = albedoCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const aImg = aCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const aData = aImg.data;
  const rData = rImg.data;
  const heightField = new Float32Array(W * H);

  const [br, bg, bb] = baseRGB;
  const [sr, sg, sb] = stainRGB;

  // Architectural Japanese mortar control-joint grid (meji expansion seams: 2x4 panels)
  const panelW = W / 2;
  const panelH = H / 4;

  for (let y = 0; y < H; y++) {
    const v = y * invH; // 0 = top, 1 = bottom
    const row = y * W;
    const py = y % panelH;
    const dyJoint = Math.min(py, panelH - 1 - py);
    const hJoint = 1 - smoothstep(1.0, 2.8, dyJoint);
    const hLip = smoothstep(2.2, 4.5, py) * (1 - smoothstep(4.5, 7.5, py));

    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const idx = row + x;
      const o = idx << 2;

      const px = x % panelW;
      const dxJoint = Math.min(px, panelW - 1 - px);
      const vJoint = 1 - smoothstep(0.9, 2.5, dxJoint);
      const joint = Math.max(hJoint, vJoint * 0.85);
      const panelIdxX = Math.floor(x / panelW);
      const panelIdxY = Math.floor(y / panelH);
      const panelTone = (hash2i(panelIdxX, panelIdxY, seed + 709) - 0.5) * 16;

      const blotch = sampleGrid(blotchGrid, G, u, v);
      const trowel = sampleGrid(trowelGrid, G, u, v);
      const streak = sampleGrid(streakGrid, G, u, v);

      // Bold tactile Japanese "lysin" / morutaru sprayed stucco aggregate relief
      const sand1 = hash2i(x, y, seed + 401);
      const sand2 = hash2i(x >> 1, y >> 1, seed + 439);
      const sand3 = hash2i(x >> 2, y >> 2, seed + 467);
      const stucco = sand1 * 0.42 + sand2 * 0.38 + sand3 * 0.20;

      // Vertical rainwater drip streaks descending from top eave & panel joints
      const dL = dripLen[x];
      const dS = dripStr[x];
      const topFade = v < dL ? Math.pow(1 - v / dL, 0.75) * smoothstep(0.0, 0.015, v) : 0;
      const jointDrip = py < 36 ? (1 - py / 36) * smoothstep(0.45, 0.78, streak) * 0.45 : 0;
      const drip = clamp(dS * topFade * (0.75 + 0.55 * streak) + jointDrip, 0, 1);

      // Damp darker splashback & mossy grime along lower wall edge
      const splashLine = 0.72 + (blotch - 0.5) * 0.16 + (streak - 0.5) * 0.08;
      const splash = smoothstep(splashLine, 0.99, v);

      // Visible weathered hairline & settling cracks
      const cEdge = sampleGrid(crackGrid, G, u, v);
      const hairline = (1 - smoothstep(0.002, 0.015, cEdge)) * smoothstep(0.42, 0.68, blotch);

      // Weathered patchy plaster wear (exposes slightly darker aged concrete underneath)
      const peelPatch = smoothstep(0.68, 0.80, blotch * 0.75 + trowel * 0.25);

      // High-contrast tactile albedo (reads crisply even under diffuse ambient sky!)
      const toneShift =
        panelTone +
        (blotch - 0.5) * 44 +
        (trowel - 0.5) * 28 +
        (stucco - 0.5) * 34 +
        hLip * 10;
      let r = br + toneShift;
      let g = bg + toneShift * 0.97;
      let b = bb + toneShift * 0.93;

      if (peelPatch > 0.01) {
        r = lerp(r, sr * 1.15, peelPatch * 0.45);
        g = lerp(g, sg * 1.12, peelPatch * 0.45);
        b = lerp(b, sb * 1.08, peelPatch * 0.45);
      }

      // Bold rainwater drip streaks
      const dripAmt = drip * 0.62;
      r = lerp(r, sr * 0.86, dripAmt);
      g = lerp(g, sg * 0.88, dripAmt);
      b = lerp(b, sb * 0.86, dripAmt);

      // Bottom splashback & olive-brown damp moss tint
      if (splash > 0) {
        const spAmt = splash * (0.64 + 0.22 * blotch);
        r = lerp(r, sr * 0.65, spAmt);
        g = lerp(g, sg * 0.74, spAmt);
        b = lerp(b, sb * 0.58, spAmt);
      }

      // Recessed control-joint & hairline crack ambient occlusion
      const grooveDark = 1 - Math.max(joint * 0.55, hairline * 0.68);
      r *= grooveDark;
      g *= grooveDark;
      b *= grooveDark;

      aData[o] = clampByte(r);
      aData[o + 1] = clampByte(g);
      aData[o + 2] = clampByte(b);
      aData[o + 3] = 255;

      // Post-rain roughness contrast: matte dry stucco (0.86..0.96) vs glossy damp rain streaks (0.40..0.58)!
      const wetStreak = clamp(drip * 0.95 + splash * 0.65, 0, 1);
      const rough = clamp(
        lerp(0.90 + (stucco - 0.5) * 0.12, 0.42, wetStreak) + joint * 0.08,
        0.38,
        0.98
      );
      const rb = clampByte(rough * 255);
      rData[o] = rb;
      rData[o + 1] = rb;
      rData[o + 2] = rb;
      rData[o + 3] = 255;

      // Strong height field for unmistakable 3D relief normalMap
      heightField[idx] =
        0.60 +
        (stucco - 0.5) * 0.34 +
        (trowel - 0.5) * 0.28 +
        (blotch - 0.5) * 0.10 -
        peelPatch * 0.14 -
        joint * 0.48 -
        hairline * 0.44;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, W, H, 3.0);

  return {
    map: makeTexture(albedoCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 3. JAPANESE VERTICAL CEDAR SIDING (512x512) - Dark & Aged Shitami-ita
// ---------------------------------------------------------------------------

function generateWoodPlanks({ dark, seed, anisotropy }) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;

  const numPlanks = 8;
  const plankW = W / numPlanks;

  // Vertically stretched wood grain & weathering grids
  const grainGrid = buildAnisoFbmGrid(G, 32, 4, 4, seed + 19, 0.54);
  const fineFiber = buildAnisoFbmGrid(G, 64, 8, 2, seed + 61, 0.5);
  const weatherGrid = buildAnisoFbmGrid(G, 8, 2, 3, seed + 109, 0.55);

  // Per-plank deterministic variation + wood knots
  const rng = mulberry32(seed + 777);
  const plankShift = new Float32Array(numPlanks);
  const plankOffsetV = new Float32Array(numPlanks);
  const plankWarmth = new Float32Array(numPlanks);
  for (let p = 0; p < numPlanks; p++) {
    plankShift[p] = (rng() - 0.5) * 18;
    plankOffsetV[p] = rng();
    plankWarmth[p] = (rng() - 0.5) * 10;
  }

  // Generate 6 subtle elliptical cedar knots
  const knots = [];
  for (let k = 0; k < 6; k++) {
    const pIdx = Math.floor(rng() * numPlanks);
    knots.push({
      u: (pIdx + 0.25 + rng() * 0.5) / numPlanks,
      v: 0.1 + rng() * 0.8,
      rx: 0.011 + rng() * 0.009,
      ry: 0.032 + rng() * 0.034,
    });
  }

  const albedoCanvas = createCanvas(W, H);
  const roughCanvas = createCanvas(W, H);
  const aCtx = albedoCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const aImg = aCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const aData = aImg.data;
  const rData = rImg.data;
  const heightField = new Float32Array(W * H);

  // Richer per-plank contrast + base palettes (tuned so wood grain & plank bevels read clearly!)
  const baseR = dark ? 86 : 138;
  const baseG = dark ? 68 : 124;
  const baseB = dark ? 56 : 110;

  for (let p = 0; p < numPlanks; p++) {
    plankShift[p] = (rng() - 0.5) * 32;
    plankOffsetV[p] = rng();
    plankWarmth[p] = (rng() - 0.5) * 16;
  }

  for (let y = 0; y < H; y++) {
    const v = y * invH;
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const idx = row + x;
      const o = idx << 2;

      const plankIdx = Math.floor(x / plankW);
      const px = x - plankIdx * plankW; // [0, plankW)
      const distEdge = Math.min(px, plankW - 1 - px);

      // Beveled vertical seam gap between cedar boards
      const seamGap = 1 - smoothstep(0.6, 2.2, distEdge);
      const bevel = smoothstep(1.5, 5.5, distEdge);

      // Per-plank offset UV so grain does not cross seams continuously
      const pv = (v + plankOffsetV[plankIdx]) % 1;
      const pu = u;

      // Knot distortion
      let knotDark = 0;
      let knotWarp = 0;
      for (let k = 0; k < knots.length; k++) {
        const kn = knots[k];
        let du = u - kn.u;
        if (du > 0.5) du -= 1;
        else if (du < -0.5) du += 1;
        let dv = v - kn.v;
        if (dv > 0.5) dv -= 1;
        else if (dv < -0.5) dv += 1;
        const d = Math.hypot(du / kn.rx, dv / kn.ry);
        if (d < 2.2) {
          knotWarp += Math.exp(-d * d * 0.9) * 0.85;
          if (d < 1.15) {
            knotDark = Math.max(knotDark, 1 - smoothstep(0.2, 1.15, d));
          }
        }
      }

      const gNoise = sampleGrid(grainGrid, G, pu, pv);
      const fNoise = sampleGrid(fineFiber, G, pu, pv);
      const weather = sampleGrid(weatherGrid, G, u, v);

      // Growth ring contours + fine longitudinal cedar fibers
      const ringPhase = (px * 0.28 + gNoise * 7.5 + knotWarp * 3.8);
      const rings = 0.5 + 0.5 * Math.sin(ringPhase);
      const sharpRing = Math.pow(rings, 1.6);
      const microFiber = hash2i(x, y >> 2, seed + 601) * 0.5 + fNoise * 0.5;

      // Subtle damp rainwater wear & silver-grey weathering patina
      const dampStreak = smoothstep(0.56, 0.84, weather) * (0.55 + 0.45 * v);
      const silverPatina = dark
        ? smoothstep(0.62, 0.88, gNoise) * 0.16
        : smoothstep(0.42, 0.78, gNoise) * 0.34;

      // Tiny weathered nail-head rust stains at v ~ 0.25 and 0.75
      let nailStain = 0;
      const centerX = Math.abs(px - plankW * 0.5);
      if (centerX < 4.5) {
        for (let nh = 0; nh < 2; nh++) {
          const nv = nh === 0 ? 0.25 : 0.75;
          const dv = v - nv;
          if (dv > -0.008 && dv < 0.055) {
            const stainShape = Math.exp(-(centerX * centerX) / 4.5) * Math.exp(-Math.max(0, dv) * 48);
            nailStain = Math.max(nailStain, stainShape * 0.65);
          }
        }
      }

      // Compute high-contrast tactile cedar wood albedo + horizontal timber cross-batten shadow
      const grainDelta = (sharpRing - 0.5) * (dark ? 38 : 42) + (microFiber - 0.5) * 22;
      let r = baseR + plankShift[plankIdx] + plankWarmth[plankIdx] + grainDelta;
      let g = baseG + plankShift[plankIdx] * 0.92 + grainDelta * 0.88;
      let b = baseB + plankShift[plankIdx] * 0.84 - plankWarmth[plankIdx] * 0.4 + grainDelta * 0.78;

      // Subtle horizontal cedar cross-batten strips (y = 0.02 and y = 0.52) for real Showa timber structure
      const dBat = Math.min(Math.abs(v - 0.03), Math.abs(v - 0.52));
      const batten = 1 - smoothstep(0.012, 0.022, dBat);
      const battenShadow = smoothstep(0.020, 0.055, dBat) * (1 - smoothstep(0.055, 0.075, dBat));
      if (batten > 0.01) {
        r = lerp(r, r * 0.82 + 8, batten);
        g = lerp(g, g * 0.82 + 6, batten);
        b = lerp(b, b * 0.82 + 5, batten);
      }
      if (battenShadow > 0.01) {
        const bs = 1 - battenShadow * 0.35;
        r *= bs;
        g *= bs;
        b *= bs;
      }

      // Silvery weathered patina on raised dry grain
      if (silverPatina > 0) {
        const sil = dark ? 112 : 162;
        r = lerp(r, sil, silverPatina * 1.2);
        g = lerp(g, sil + 1, silverPatina * 1.2);
        b = lerp(b, sil + 4, silverPatina * 1.2);
      }

      // Knot darkening
      if (knotDark > 0) {
        const kd = 1 - knotDark * 0.66;
        r *= kd;
        g *= kd * 0.94;
        b *= kd * 0.88;
      }

      // Dark rainwater wear streaks
      const rainDark = 1 - dampStreak * 0.46;
      r *= rainDark;
      g *= rainDark;
      b *= rainDark * 1.02;

      // Nail rust drip
      if (nailStain > 0) {
        r = lerp(r, 38, nailStain);
        g = lerp(g, 26, nailStain);
        b = lerp(b, 20, nailStain);
      }

      // Bold bevel shading & deep dark vertical plank seam
      const gapShade = (0.68 + 0.32 * bevel) * (1 - seamGap * 0.90);
      r *= gapShade;
      g *= gapShade;
      b *= gapShade;

      aData[o] = clampByte(r);
      aData[o + 1] = clampByte(g);
      aData[o + 2] = clampByte(b);
      aData[o + 3] = 255;

      // Post-rain weathered wood roughness (0.84 dry grain vs 0.38 glossy damp streaks!)
      const rough = clamp(
        lerp(0.84 + (1 - sharpRing) * 0.08 + (microFiber - 0.5) * 0.08, 0.38, dampStreak * 0.92) +
          seamGap * 0.12,
        0.36,
        0.96
      );
      const rb = clampByte(rough * 255);
      rData[o] = rb;
      rData[o + 1] = rb;
      rData[o + 2] = rb;
      rData[o + 3] = 255;

      // Strong height field: plank bevel + deep vertical seam + raised batten + crisp wood fiber grooves
      heightField[idx] =
        0.68 * bevel -
        seamGap * 0.65 +
        batten * 0.24 +
        (sharpRing - 0.5) * 0.20 +
        (microFiber - 0.5) * 0.15 -
        knotDark * 0.10;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, W, H, 3.2);

  return {
    map: makeTexture(albedoCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 4. JAPANESE CONCRETE BLOCK FENCE (512x512) - Burokku-bei with Moss & Drips
// ---------------------------------------------------------------------------

function generateConcreteBlock(anisotropy) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;

  const cols = 4; // 128px wide
  const rows = 8; // 64px tall -> exact 2:1 Japanese concrete block aspect ratio
  const blockW = W / cols;
  const blockH = H / rows;
  const mortarHalf = 2.6;

  const blotchGrid = buildFbmGrid(G, 4, 4, 2111, 0.55);
  const mossGrid = buildFbmGrid(G, 8, 4, 2221, 0.58);
  const dripGrid = buildAnisoFbmGrid(G, 32, 2, 3, 2333, 0.52);

  const albedoCanvas = createCanvas(W, H);
  const roughCanvas = createCanvas(W, H);
  const aCtx = albedoCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const aImg = aCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const aData = aImg.data;
  const rData = rImg.data;
  const heightField = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y * invH;
    const rowIdx = Math.floor(y / blockH);
    const localY = y - rowIdx * blockH;
    const stagger = (rowIdx & 1) ? blockW * 0.5 : 0;
    const row = y * W;

    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const idx = row + x;
      const o = idx << 2;

      const sx = (x + stagger) % W;
      const colIdx = Math.floor(sx / blockW);
      const localX = sx - colIdx * blockW;

      // Distance to nearest recessed mortar joint
      const dxEdge = Math.min(localX, blockW - 1 - localX);
      const dyEdge = Math.min(localY, blockH - 1 - localY);
      const minEdge = Math.min(dxEdge, dyEdge);

      const blotch = sampleGrid(blotchGrid, G, u, v);
      const mossN = sampleGrid(mossGrid, G, u, v);
      const dripN = sampleGrid(dripGrid, G, u, v);

      // Slight organic chipping/roughness along block edges
      const edgeJitter = (blotch - 0.5) * 1.4;
      const isMortar = 1 - smoothstep(mortarHalf - 0.8, mortarHalf + 1.1, minEdge + edgeJitter);
      const edgeBevel = smoothstep(mortarHalf, mortarHalf + 3.8, minEdge + edgeJitter);

      // Per-block tonal variation
      const blockTone = (hash2i(colIdx, rowIdx, 2441) - 0.5) * 18;

      // Coarse porous concrete block aggregate & air-pocket pinholes
      const p1 = hash2i(x, y, 2557);
      const p2 = hash2i(x >> 1, y >> 1, 2663);
      const pinhole = p1 < 0.045 ? (0.045 - p1) * 12 : 0;
      const grit = (p1 * 0.55 + p2 * 0.45 - 0.5) * 26;

      // Rainwater drips descending from top coping & from horizontal mortar joints
      const topDrip = Math.max(0, 1 - v / (0.14 + dripN * 0.34)) * smoothstep(0.45, 0.78, dripN);
      const jointDrip =
        dyEdge < 14 && localY < 14
          ? (1 - localY / 14) * smoothstep(0.5, 0.8, dripN) * 0.45
          : 0;
      const wetDrip = clamp(topDrip + jointDrip, 0, 1);

      // Lush realistic dark-green/olive moss patches near top coping, bottom damp base, and mortar crevices
      const topMossZone = smoothstep(0.24, 0.0, v);
      const botMossZone = smoothstep(0.72, 0.99, v);
      const mortarMossZone = isMortar * 0.35 * (0.4 + 0.6 * v);
      const mossPotential = Math.max(topMossZone * 0.95, botMossZone * 1.05, mortarMossZone);
      const moss = smoothstep(0.44, 0.68, mossN * 0.68 + mossPotential * 0.52) *
        smoothstep(0.08, 0.35, mossPotential + (mossN - 0.5) * 0.35);

      // Concrete base color
      let baseC = isMortar > 0.5
        ? 110 + grit * 0.85 + (blotch - 0.5) * 16
        : 126 + blockTone + grit + (blotch - 0.5) * 24 - pinhole * 45;

      // Slight warm/cool concrete tint
      let r = baseC * 0.99;
      let g = baseC * 1.0;
      let b = baseC * 0.98;

      // Darken mortar joints & recessed edges (AO)
      const ao = lerp(0.76, 1.0, edgeBevel);
      r *= ao;
      g *= ao;
      b *= ao;

      // Dark rainwater drips
      const dripDark = 1 - wetDrip * 0.42;
      r *= dripDark;
      g *= dripDark * 1.01;
      b *= dripDark * 0.99;

      // Damp bottom darkening
      const dampBot = smoothstep(0.68, 0.99, v) * 0.28;
      r *= 1 - dampBot;
      g *= 1 - dampBot * 0.94;
      b *= 1 - dampBot * 1.04;

      // Blend velvety dark-green / olive moss
      if (moss > 0.01) {
        const mossVar = p2 * 0.5 + mossN * 0.5;
        const mr = lerp(34, 68, mossVar);
        const mg = lerp(48, 86, mossVar);
        const mb = lerp(22, 36, mossVar);
        r = lerp(r, mr, moss * 0.92);
        g = lerp(g, mg, moss * 0.92);
        b = lerp(b, mb, moss * 0.92);
      }

      aData[o] = clampByte(r);
      aData[o + 1] = clampByte(g);
      aData[o + 2] = clampByte(b);
      aData[o + 3] = 255;

      // Roughness: concrete 0.72..0.90, wet drips 0.50..0.64, velvety moss 0.92..0.98
      let rough = lerp(0.84 + (p1 - 0.5) * 0.1, 0.54, wetDrip * 0.85);
      rough = lerp(rough, 0.95, moss);
      const rb = clampByte(clamp(rough, 0.48, 0.98) * 255);
      rData[o] = rb;
      rData[o + 1] = rb;
      rData[o + 2] = rb;
      rData[o + 3] = 255;

      // Height: raised porous blocks, deeply recessed mortar joints, bumpy moss clusters
      heightField[idx] =
        lerp(0.22, 0.72, edgeBevel) +
        (p1 * 0.5 + p2 * 0.5 - 0.5) * 0.14 -
        pinhole * 0.18 +
        moss * (0.12 + (p1 - 0.5) * 0.09);
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, W, H, 2.4);

  return {
    map: makeTexture(albedoCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 5. KAWARA CLAY ROOF TILES (512x512) - Wet Japanese Ibushi-Kawara
// ---------------------------------------------------------------------------

function generateKawaraTile(anisotropy) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;

  const cols = 8;
  const rows = 6;

  const weatherGrid = buildFbmGrid(G, 4, 4, 3109, 0.54);
  const sheenGrid = buildFbmGrid(G, 8, 3, 3221, 0.5);

  const albedoCanvas = createCanvas(W, H);
  const roughCanvas = createCanvas(W, H);
  const aCtx = albedoCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const aImg = aCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const aData = aImg.data;
  const rData = rImg.data;
  const heightField = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y * invH;
    const rowF = v * rows;
    const rowIdx = Math.floor(rowF);
    const rv = rowF - rowIdx; // [0, 1) from top to bottom of tile course
    const row = y * W;

    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const colF = u * cols;
      const colIdx = Math.floor(colF);
      const cu = colF - colIdx; // [0, 1) across single kawara flute
      const idx = row + x;
      const o = idx << 2;

      // S-wave traditional Japanese kawara profile:
      // Left ~32%: raised rounded overlapping ridge (yama); Right ~68%: concave water trough (tani)
      let fluteH;
      let sideLip = 0;
      if (cu < 0.34) {
        const t = cu / 0.34;
        fluteH = 0.5 + 0.5 * Math.sin(t * Math.PI); // arched cap ridge
        if (cu < 0.05) sideLip = 1 - cu / 0.05;
      } else {
        const t = (cu - 0.34) / 0.66;
        fluteH = 0.15 + 0.35 * Math.pow(Math.cos((t - 0.5) * Math.PI * 0.9), 2);
        fluteH = 0.5 - fluteH; // gentle concave trough
      }

      // Horizontal course overlap: tile slopes slightly down toward bottom lip (rv -> 1)
      // Sharp step drop at rv near 0 (cast shadow from course above)
      const overlapShadow = 1 - smoothstep(0.0, 0.16, rv);
      const bottomLip = smoothstep(0.86, 0.97, rv);
      const courseSlope = rv * 0.24;

      // Subtle per-tile firing mineral variation
      const tileTone = (hash2i(colIdx, rowIdx, 3331) - 0.5) * 14;
      const tileBlue = (hash2i(colIdx, rowIdx, 3449) - 0.5) * 8;
      const weather = sampleGrid(weatherGrid, G, u, v);
      const sheen = sampleGrid(sheenGrid, G, u, v);
      const grain = (hash2i(x, y, 3557) - 0.5) * 6;

      // Dark blue-charcoal smoked clay (ibushi-kawara)
      let r = 48 + tileTone + (weather - 0.5) * 12 + fluteH * 15 + grain;
      let g = 53 + tileTone + (weather - 0.5) * 12 + fluteH * 16 + grain;
      let b = 63 + tileTone + tileBlue + (weather - 0.5) * 14 + fluteH * 19 + grain;

      // Subtle dusty mineral sheen along exposed ridge crests
      const crest = smoothstep(0.65, 0.98, fluteH) * (0.4 + 0.6 * sheen);
      r += crest * 9;
      g += crest * 10;
      b += crest * 12;

      // Crisp under-lip overlap ambient occlusion & dark wet trough
      const shadowMul = (1 - overlapShadow * 0.62) * (1 - sideLip * 0.38) * (1 - bottomLip * 0.12);
      r *= shadowMul;
      g *= shadowMul;
      b *= shadowMul;

      // Tiny touch of pale dusty lichen/grime tucked under overlaps
      const grime = overlapShadow * smoothstep(0.58, 0.82, weather) * 0.35;
      if (grime > 0) {
        r = lerp(r, 74, grime);
        g = lerp(g, 78, grime);
        b = lerp(b, 66, grime);
      }

      aData[o] = clampByte(r);
      aData[o + 1] = clampByte(g);
      aData[o + 2] = clampByte(b);
      aData[o + 3] = 255;

      // Wet post-rain roughness (0.28..0.58) so curved roofs catch twilight sky sheen!
      const rough = clamp(
        0.34 +
          (1 - fluteH) * 0.12 +
          overlapShadow * 0.16 +
          (sheen - 0.5) * 0.1 +
          (weather - 0.5) * 0.08,
        0.28,
        0.58
      );
      const rb = clampByte(rough * 255);
      rData[o] = rb;
      rData[o + 1] = rb;
      rData[o + 2] = rb;
      rData[o + 3] = 255;

      // Strong height ridges for crisp cylindrical normalMap + overlap step
      heightField[idx] =
        fluteH * 0.62 +
        courseSlope -
        overlapShadow * 0.32 -
        sideLip * 0.16 +
        (weather - 0.5) * 0.04;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, W, H, 3.4);

  return {
    map: makeTexture(albedoCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 6. CONCRETE GUTTER (512x512) - Cast Weathered Roadside Concrete Channel
// ---------------------------------------------------------------------------

function generateConcreteGutter(anisotropy) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;

  const grimeGrid = buildFbmGrid(G, 4, 4, 4111, 0.55);
  const wetGrid = buildAnisoFbmGrid(G, 4, 8, 3, 4219, 0.52);
  const mossGrid = buildFbmGrid(G, 8, 3, 4337, 0.55);

  const albedoCanvas = createCanvas(W, H);
  const roughCanvas = createCanvas(W, H);
  const aCtx = albedoCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const aImg = aCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const aData = aImg.data;
  const rData = rImg.data;
  const heightField = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y * invH;
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const idx = row + x;
      const o = idx << 2;

      const grime = sampleGrid(grimeGrid, G, u, v);
      const wetN = sampleGrid(wetGrid, G, u, v);
      const mossN = sampleGrid(mossGrid, G, u, v);
      const grit = hash2i(x, y, 4441) * 0.55 + hash2i(x >> 1, y >> 1, 4549) * 0.45;

      // Cast-concrete transverse expansion joints at v = 0.0 / 0.5 (2 precast gutter slabs per tile)
      const dvJoint = Math.min(v, 1 - v, Math.abs(v - 0.5));
      const jointJitter = (grime - 0.5) * 0.004;
      const joint = 1 - smoothstep(0.003, 0.011, dvJoint + jointJitter);
      const jointBevel = smoothstep(0.005, 0.022, dvJoint + jointJitter);

      // Wet runoff darkening
      const damp = smoothstep(0.35, 0.72, wetN * 0.75 + grime * 0.25);

      // Subtle moss tucked in expansion joints & wet grime pockets
      const moss =
        smoothstep(0.54, 0.78, mossN) * clamp(joint * 1.15 + smoothstep(0.65, 0.9, grime) * 0.45, 0, 1);

      let c = 104 + (grime - 0.5) * 28 + (grit - 0.5) * 22;
      c *= lerp(1.0, 0.66, damp);
      c *= lerp(0.55, 1.0, jointBevel);

      let r = c * 0.97;
      let g = c * 0.99;
      let b = c * 1.02;

      if (moss > 0.01) {
        r = lerp(r, 42, moss * 0.82);
        g = lerp(g, 58, moss * 0.82);
        b = lerp(b, 28, moss * 0.82);
      }

      aData[o] = clampByte(r);
      aData[o + 1] = clampByte(g);
      aData[o + 2] = clampByte(b);
      aData[o + 3] = 255;

      // Roughness 0.45..0.85
      let rough = lerp(0.83, 0.46, damp) + (grit - 0.5) * 0.08;
      rough = lerp(rough, 0.9, moss);
      const rb = clampByte(clamp(rough, 0.45, 0.88) * 255);
      rData[o] = rb;
      rData[o + 1] = rb;
      rData[o + 2] = rb;
      rData[o + 3] = 255;

      heightField[idx] =
        0.55 * jointBevel - joint * 0.38 + (grit - 0.5) * 0.22 + (grime - 0.5) * 0.12 + moss * 0.06;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, W, H, 2.2);

  return {
    map: makeTexture(albedoCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 7. METAL DRAINAGE GRATE (256x256) - Galvanized Steel U-Gutter Grating
// ---------------------------------------------------------------------------

function generateMetalGrate(anisotropy) {
  const W = 256;
  const H = 256;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 64;

  const zincGrid = buildFbmGrid(G, 8, 3, 5113, 0.55);
  const rustGrid = buildFbmGrid(G, 4, 3, 5227, 0.55);

  const albedoCanvas = createCanvas(W, H);
  const roughCanvas = createCanvas(W, H);
  const alphaCanvas = createCanvas(W, H);

  const aCtx = albedoCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const alCtx = alphaCanvas.getContext('2d');

  const aImg = aCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const alImg = alCtx.createImageData(W, H);

  const aData = aImg.data;
  const rData = rImg.data;
  const alData = alImg.data;
  const heightField = new Float32Array(W * H);

  const numBars = 8; // 32px pitch
  const numRibs = 4; // 64px pitch
  const barPitch = W / numBars;
  const ribPitch = H / numRibs;

  for (let y = 0; y < H; y++) {
    const v = y * invH;
    const ribLocal = y % ribPitch;
    const ribDist = Math.abs(ribLocal - ribPitch * 0.5);
    const row = y * W;

    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const barLocal = x % barPitch;
      const barDist = Math.abs(barLocal - barPitch * 0.5);
      const idx = row + x;
      const o = idx << 2;

      // Bearing bar (width ~9px) & twisted cross-rib (width ~6px)
      const barMask = 1 - smoothstep(3.8, 4.9, barDist);
      const ribMask = 1 - smoothstep(2.4, 3.5, ribDist);
      const solid = Math.max(barMask, ribMask);

      const barBevel = 1 - smoothstep(1.4, 4.6, barDist);
      const ribRound = Math.sqrt(Math.max(0, 1 - Math.min(1, ribDist / 3.4) ** 2));

      // Subtle anti-slip serration notches along top of steel bearing bars
      const serration = barMask > 0.5 ? 0.5 + 0.5 * Math.sin(y * Math.PI * 0.5) : 0;

      const zinc = sampleGrid(zincGrid, G, u, v);
      const rustN = sampleGrid(rustGrid, G, u, v);
      const fine = (hash2i(x, y, 5333) - 0.5) * 14;

      if (solid > 0.02) {
        // Galvanized steel with wet top highlight & slight rust/grime near welds
        const isWeld = barMask * ribMask;
        const metalH = Math.max(barMask * (0.72 + 0.24 * barBevel + 0.04 * serration), ribMask * (0.48 + 0.34 * ribRound));
        const spangle = 118 + (zinc - 0.5) * 34 + fine + (metalH - 0.6) * 45;
        let r = spangle * 0.98;
        let g = spangle * 1.0;
        let b = spangle * 1.04;

        // Touch of orange-brown rust near cross-rib junctions & edges
        const rustAmt = smoothstep(0.56, 0.8, rustN + isWeld * 0.22) * (0.35 + 0.5 * (1 - barBevel));
        if (rustAmt > 0) {
          r = lerp(r, 118, rustAmt);
          g = lerp(g, 66, rustAmt);
          b = lerp(b, 38, rustAmt);
        }

        // Blend cleanly into dark void at the 1px antialiased rim
        r = lerp(12, r, solid);
        g = lerp(14, g, solid);
        b = lerp(18, b, solid);

        aData[o] = clampByte(r);
        aData[o + 1] = clampByte(g);
        aData[o + 2] = clampByte(b);
        aData[o + 3] = 255;

        // Wet specular highlights on bar tops (0.20..0.34), rougher grime/rust on sides
        const rough = clamp(
          lerp(0.56, 0.24, barBevel) + rustAmt * 0.42 + (zinc - 0.5) * 0.08,
          0.18,
          0.84
        );
        const rb = clampByte(rough * 255);
        rData[o] = rb;
        rData[o + 1] = rb;
        rData[o + 2] = rb;
        rData[o + 3] = 255;

        heightField[idx] = metalH;
      } else {
        // Dark shadowed drainage opening
        aData[o] = 10;
        aData[o + 1] = 12;
        aData[o + 2] = 15;
        aData[o + 3] = 255;

        rData[o] = 220;
        rData[o + 1] = 220;
        rData[o + 2] = 220;
        rData[o + 3] = 255;

        heightField[idx] = 0.0;
      }

      const ab = clampByte(solid * 255);
      alData[o] = ab;
      alData[o + 1] = ab;
      alData[o + 2] = ab;
      alData[o + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  alCtx.putImageData(alImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, W, H, 2.8);

  return {
    map: makeTexture(albedoCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
    alphaMap: makeTexture(alphaCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 8. SHOWA-ERA WINDOWS (512x512) - LitWarm, LitSoft, Dark
// ---------------------------------------------------------------------------

// Shared frame mask helper for exact pixel alignment across map / emissive / roughness / normal
function computeWindowFrameField(W, H, cols, rows, outerW, stileW, mullionW) {
  const frameMask = new Float32Array(W * H);
  const frameHeight = new Float32Array(W * H);
  const innerX0 = outerW;
  const innerX1 = W - outerW;
  const innerY0 = outerW;
  const innerY1 = H - outerW;
  const innerW = innerX1 - innerX0;
  const innerH = innerY1 - innerY0;
  const midX = W * 0.5;

  for (let y = 0; y < H; y++) {
    const row = y * W;
    const dOuterY = Math.min(y, H - 1 - y);
    const inOuterY = y < innerY0 || y >= innerY1;

    // Horizontal mullion positions
    let minHoriz = 1e9;
    for (let r = 1; r < rows; r++) {
      const my = innerY0 + (innerH * r) / rows;
      minHoriz = Math.min(minHoriz, Math.abs(y - my));
    }

    for (let x = 0; x < W; x++) {
      const dOuterX = Math.min(x, W - 1 - x);
      const inOuterX = x < innerX0 || x >= innerX1;

      if (inOuterX || inOuterY) {
        const edge = Math.min(dOuterX, dOuterY);
        const innerEdge = Math.min(
          Math.abs(x - innerX0),
          Math.abs(x - innerX1),
          Math.abs(y - innerY0),
          Math.abs(y - innerY1)
        );
        frameMask[row + x] = 1.0;
        frameHeight[row + x] = 0.85 + 0.15 * smoothstep(0, 4, Math.min(edge, innerEdge));
        continue;
      }

      // Central sliding sash overlap stile (hikido)
      const dStile = Math.abs(x - midX);
      if (dStile < stileW * 0.5) {
        frameMask[row + x] = 1.0;
        frameHeight[row + x] = 0.72 + 0.16 * (1 - smoothstep(0, stileW * 0.5, dStile));
        continue;
      }

      // Vertical mullions
      let minVert = 1e9;
      for (let c = 1; c < cols; c++) {
        if (c * 2 === cols) continue; // handled by central stile
        const mx = innerX0 + (innerW * c) / cols;
        minVert = Math.min(minVert, Math.abs(x - mx));
      }

      const dMull = Math.min(minVert, minHoriz);
      if (dMull < mullionW * 0.5) {
        const mSoft = 1 - smoothstep(mullionW * 0.35, mullionW * 0.55, dMull);
        frameMask[row + x] = mSoft;
        frameHeight[row + x] = 0.55 * mSoft;
      } else {
        frameMask[row + x] = 0.0;
        frameHeight[row + x] = 0.0;
      }
    }
  }
  return { frameMask, frameHeight };
}

function generateLitWindow({ warm, seed, anisotropy }) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;

  const cols = warm ? 4 : 4;
  const rows = warm ? 4 : 3;
  const { frameMask } = computeWindowFrameField(W, H, cols, rows, 18, 16, 7);

  // Subtle frosted/textured Showa glass (surigarasu / katagarasu)
  const frostGrid = buildFbmGrid(G, 32, 3, seed + 17, 0.55);
  const interiorGrid = buildFbmGrid(G, 4, 3, seed + 59, 0.5);
  const rainStreak = buildAnisoFbmGrid(G, 32, 2, 2, seed + 113, 0.5);

  const mapCanvas = createCanvas(W, H);
  const emiCanvas = createCanvas(W, H);
  const roughCanvas = createCanvas(W, H);

  const mCtx = mapCanvas.getContext('2d');
  const eCtx = emiCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  const mImg = mCtx.createImageData(W, H);
  const eImg = eCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);

  const mData = mImg.data;
  const eData = eImg.data;
  const rData = rImg.data;

  // Color temperatures:
  // windowLitWarm (~2700K cozy amber-gold), windowLitSoft (~3100K soft cream-peach)
  const coreRGB = warm ? [255, 206, 128] : [255, 228, 184];
  const edgeRGB = warm ? [210, 124, 50] : [198, 152, 108];
  const frameRGB = warm ? [42, 34, 30] : [52, 48, 46];

  for (let y = 0; y < H; y++) {
    const v = y * invH;
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const idx = row + x;
      const o = idx << 2;

      const fMask = frameMask[idx];
      const frost = sampleGrid(frostGrid, G, u, v);
      const roomN = sampleGrid(interiorGrid, G, u, v);
      const streak = sampleGrid(rainStreak, G, u, v);
      const fineFrost = hash2i(x >> 1, y >> 1, seed + 211);

      // Interior ceiling lamp radial glow (slightly off-center upper-middle so it feels real)
      const lx = warm ? 0.46 : 0.56;
      const ly = warm ? 0.34 : 0.38;
      const distLamp = Math.hypot((u - lx) * 1.15, (v - ly) * 1.05);
      const lampFalloff = Math.exp(-distLamp * distLamp * (warm ? 2.1 : 1.75));

      // Frame edge ambient vignette so window NEVER looks like a flat yellow rectangle
      const vigX = Math.sin(clamp((u - 0.03) / 0.94, 0, 1) * Math.PI);
      const vigY = Math.sin(clamp((v - 0.03) / 0.94, 0, 1) * Math.PI);
      const vignette = Math.pow(vigX * vigY, 0.34);

      // Subtle translucent curtains / interior room silhouettes behind frosted glass
      let interiorOcc = 1.0;
      if (warm) {
        // Soft draped lace curtain along left and right edges + faint bookshelf/table silhouette near bottom
        const curtainLeft = smoothstep(0.32, 0.04, u) * (0.28 + 0.14 * Math.sin(u * 68 + v * 2.5));
        const curtainRight = smoothstep(0.72, 0.96, u) * (0.24 + 0.12 * Math.sin(u * 62 - v * 2.0));
        const furnitureBot =
          smoothstep(0.74, 0.92, v) * smoothstep(0.35, 0.65, roomN) * 0.42;
        interiorOcc = 1.0 - clamp(curtainLeft + curtainRight + furnitureBot, 0, 0.68);
      } else {
        // Soft horizontal shoji/blind slats subtly visible + warm hanging curtain on right side
        const blindWave = 0.07 * (0.5 + 0.5 * Math.sin(v * Math.PI * 36));
        const sideCurtain = smoothstep(0.58, 0.94, u) * (0.26 + 0.1 * Math.sin(u * 54 + 0.6));
        const upperValance = smoothstep(0.16, 0.04, v) * 0.25;
        interiorOcc = 1.0 - clamp(blindWave + sideCurtain + upperValance, 0, 0.62);
      }

      // Subtle frosted glass micro-variation (katagarasu pebbled diffusion)
      const glassTex = 0.91 + frost * 0.14 + (fineFrost - 0.5) * 0.05;

      const glowT = clamp(lampFalloff * 0.78 + 0.22 * vignette, 0, 1);
      const intensity = clamp((0.36 + 0.64 * lampFalloff) * vignette * interiorOcc * glassTex, 0.08, 1.05);

      let gr = lerp(edgeRGB[0], coreRGB[0], glowT) * intensity;
      let gg = lerp(edgeRGB[1], coreRGB[1], glowT) * intensity;
      let gb = lerp(edgeRGB[2], coreRGB[2], glowT) * intensity;

      // Subtle lower-pane extra frosting on Showa windows (lower half often has privacy pattern)
      if (v > 0.52) {
        const lowerFrost = smoothstep(0.52, 0.56, v) * 0.08 * (frost - 0.4);
        gr *= 1 - lowerFrost;
        gg *= 1 - lowerFrost;
        gb *= 1 - lowerFrost;
      }

      // Frame wood/aluminum detail
      const fGrain = (hash2i(x >> 1, y >> 1, seed + 307) - 0.5) * 10;
      const fr = frameRGB[0] + fGrain;
      const fg = frameRGB[1] + fGrain;
      const fb = frameRGB[2] + fGrain;

      // Albedo map: frame + warm lit glass
      mData[o] = clampByte(lerp(gr, fr, fMask));
      mData[o + 1] = clampByte(lerp(gg, fg, fMask));
      mData[o + 2] = clampByte(lerp(gb, fb, fMask));
      mData[o + 3] = 255;

      // Emissive map: mullions & frame stay dark so they silhouette crisply!
      const emiMask = 1 - fMask;
      eData[o] = clampByte(gr * emiMask);
      eData[o + 1] = clampByte(gg * emiMask);
      eData[o + 2] = clampByte(gb * emiMask);
      eData[o + 3] = 255;

      // Roughness: textured frosted glass (0.20..0.34) with rain streaks vs matte frames (0.74..0.84)
      const glassRough = 0.22 + frost * 0.1 + (1 - streak) * 0.04;
      const rough = lerp(glassRough, 0.78 + (fineFrost - 0.5) * 0.08, fMask);
      const rb = clampByte(clamp(rough, 0.15, 0.9) * 255);
      rData[o] = rb;
      rData[o + 1] = rb;
      rData[o + 2] = rb;
      rData[o + 3] = 255;
    }
  }

  mCtx.putImageData(mImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: makeTexture(mapCanvas, { isColor: true, repeat: true, anisotropy }),
    emissiveMap: makeTexture(emiCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

function generateDarkWindow(anisotropy) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;

  const { frameMask, frameHeight } = computeWindowFrameField(W, H, 4, 3, 18, 16, 7);
  const waveGrid = buildFbmGrid(G, 4, 3, 6101, 0.5);
  const rainGrid = buildAnisoFbmGrid(G, 48, 4, 2, 6217, 0.5);

  const mapCanvas = createCanvas(W, H);
  const roughCanvas = createCanvas(W, H);
  const mCtx = mapCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const mImg = mCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const mData = mImg.data;
  const rData = rImg.data;
  const heightField = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y * invH;
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const idx = row + x;
      const o = idx << 2;

      const fMask = frameMask[idx];
      const wave = sampleGrid(waveGrid, G, u, v);
      const rain = sampleGrid(rainGrid, G, u, v);
      const fine = (hash2i(x, y, 6323) - 0.5) * 6;

      // Dimly visible interior curtains / Venetian blinds behind dark reflective glass
      const curtainFold = 0.5 + 0.5 * Math.sin(u * 44 + (wave - 0.5) * 2.2);
      const curtainMask = smoothstep(0.18, 0.82, u) < 0.7 ? 1 : 0.7;
      const interiorShade = curtainFold * 8 * curtainMask + (1 - v) * 6;

      // Deep twilight blue-slate reflective glass
      const gr = 15 + interiorShade * 0.85 + (wave - 0.5) * 4;
      const gg = 21 + interiorShade * 0.95 + (wave - 0.5) * 5;
      const gb = 32 + interiorShade * 1.1 + (wave - 0.5) * 6;

      // Weathered dark anodized aluminum / painted wood frame
      const fr = 44 + fine;
      const fg = 46 + fine;
      const fb = 51 + fine;

      mData[o] = clampByte(lerp(gr, fr, fMask));
      mData[o + 1] = clampByte(lerp(gg, fg, fMask));
      mData[o + 2] = clampByte(lerp(gb, fb, fMask));
      mData[o + 3] = 255;

      // Very low glass roughness (0.08..0.16) to mirror twilight sky + faint rain streaks
      const glassRough = 0.085 + rain * 0.055 + (wave - 0.5) * 0.025;
      const rough = lerp(glassRough, 0.72 + (hash2i(x >> 1, y >> 1, 6421) - 0.5) * 0.08, fMask);
      const rb = clampByte(clamp(rough, 0.08, 0.85) * 255);
      rData[o] = rb;
      rData[o + 1] = rb;
      rData[o + 2] = rb;
      rData[o + 3] = 255;

      // Subtle old-glass distortion + rain tracks on glass, crisp beveled frame
      const glassH = (wave - 0.5) * 0.045 + smoothstep(0.68, 0.92, rain) * 0.03;
      heightField[idx] = lerp(glassH, frameHeight[idx], fMask);
    }
  }

  mCtx.putImageData(mImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, W, H, 2.2);

  return {
    map: makeTexture(mapCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 9. RUSTY PAINTED METAL (512x512) - AC Units, Shutter Boxes, Pipes
// ---------------------------------------------------------------------------

function generateRustyMetal(anisotropy) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;

  const rustGrid = buildFbmGrid(G, 4, 4, 7109, 0.56);
  const rustFine = buildFbmGrid(G, 16, 3, 7213, 0.55);
  const dripGrid = buildAnisoFbmGrid(G, 32, 2, 3, 7321, 0.52);

  const albedoCanvas = createCanvas(W, H);
  const roughCanvas = createCanvas(W, H);
  const aCtx = albedoCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const aImg = aCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const aData = aImg.data;
  const rData = rImg.data;
  const heightField = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y * invH;
    const row = y * W;
    // Pressed sheet-metal panel seams at v = 0, 0.5
    const dvSeam = Math.min(v, 1 - v, Math.abs(v - 0.5));
    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const idx = row + x;
      const o = idx << 2;

      const duSeam = Math.min(u, 1 - u, Math.abs(u - 0.5));
      const dSeam = Math.min(duSeam, dvSeam);
      const seamGroove = 1 - smoothstep(0.002, 0.007, dSeam);
      const nearSeam = 1 - smoothstep(0.0, 0.095, dSeam);

      const rN = sampleGrid(rustGrid, G, u, v);
      const rF = sampleGrid(rustFine, G, u, v);
      const dripN = sampleGrid(dripGrid, G, u, v);
      const micro = hash2i(x, y, 7433);

      // Rust concentrates organically along seams, corners, and damp pockets
      const rustScore = rN * 0.62 + rF * 0.38 + nearSeam * 0.24;
      const rustCore = smoothstep(0.68, 0.82, rustScore);
      const rustEdge = smoothstep(0.59, 0.72, rustScore);

      // Vertical water-drip rust & grime bleeding downward below horizontal seams
      const belowSeam = v < 0.5 ? v : v - 0.5;
      const drip =
        belowSeam < 0.24
          ? (1 - belowSeam / 0.24) * smoothstep(0.48, 0.8, dripN) * 0.68
          : 0;

      // Aged off-white / pale grey enamel paint
      let r = 176 + (rN - 0.5) * 16 + (micro - 0.5) * 8;
      let g = 178 + (rN - 0.5) * 15 + (micro - 0.5) * 8;
      let b = 172 + (rN - 0.5) * 14 + (micro - 0.5) * 8;

      // Grime / water-drip staining
      if (drip > 0) {
        r = lerp(r, 108, drip * 0.55);
        g = lerp(g, 92, drip * 0.6);
        b = lerp(b, 76, drip * 0.65);
      }

      // Layered orange-brown rust (ochre bleed -> ferric orange -> dark burnt umber core)
      if (rustEdge > 0) {
        const ochreR = 166 + (micro - 0.5) * 18;
        const ochreG = 104 + (micro - 0.5) * 14;
        const ochreB = 54 + (micro - 0.5) * 10;
        r = lerp(r, ochreR, rustEdge * 0.75);
        g = lerp(g, ochreG, rustEdge * 0.75);
        b = lerp(b, ochreB, rustEdge * 0.75);
      }
      if (rustCore > 0) {
        const darkMix = smoothstep(0.4, 0.85, rF);
        const cr = lerp(136, 72, darkMix) + (micro - 0.5) * 20;
        const cg = lerp(60, 32, darkMix) + (micro - 0.5) * 12;
        const cb = lerp(28, 18, darkMix) + (micro - 0.5) * 8;
        r = lerp(r, cr, rustCore * 0.92);
        g = lerp(g, cg, rustCore * 0.92);
        b = lerp(b, cb, rustCore * 0.92);
      }

      // Pressed seam shadow
      const seamShade = 1 - seamGroove * 0.58;
      r *= seamShade;
      g *= seamShade;
      b *= seamShade;

      aData[o] = clampByte(r);
      aData[o + 1] = clampByte(g);
      aData[o + 2] = clampByte(b);
      aData[o + 3] = 255;

      // Strong roughness contrast: semi-gloss weathered paint (0.36..0.48) vs matte flaky rust (0.84..0.96)
      let rough = 0.40 + (rN - 0.5) * 0.1 + drip * 0.22;
      rough = lerp(rough, 0.88 + (micro - 0.5) * 0.1, clamp(rustEdge * 0.6 + rustCore * 0.65, 0, 1));
      const rb = clampByte(clamp(rough, 0.30, 0.97) * 255);
      rData[o] = rb;
      rData[o + 1] = rb;
      rData[o + 2] = rb;
      rData[o + 3] = 255;

      // Height: smooth painted panel, pressed seam groove, pitted/blistered rust
      heightField[idx] =
        0.55 -
        seamGroove * 0.36 +
        (rN - 0.5) * 0.05 +
        rustEdge * 0.04 +
        rustCore * ((micro - 0.5) * 0.24 - 0.05);
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, W, H, 2.1);

  return {
    map: makeTexture(albedoCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 10. FOLIAGE CARDS (512x512) - Japanese Black Pine (Matsu) & Broadleaf
// ---------------------------------------------------------------------------

function generateFoliagePine(anisotropy) {
  const W = 512;
  const H = 512;
  const rng = mulberry32(8111);

  const mapCanvas = createCanvas(W, H);
  const alphaCanvas = createCanvas(W, H);
  const mCtx = mapCanvas.getContext('2d');
  const aCtx = alphaCanvas.getContext('2d');

  // Fill map background with deep pine green to prevent black/white halo bleeding in mipmaps!
  mCtx.fillStyle = '#182c1c';
  mCtx.fillRect(0, 0, W, H);
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, W, H);

  mCtx.lineCap = 'round';
  aCtx.lineCap = 'round';

  // Helper to stroke identical geometry on both color and crisp alpha canvases
  const drawBranch = (x0, y0, cx, cy, x1, y1, width, color) => {
    mCtx.strokeStyle = color;
    mCtx.lineWidth = width;
    mCtx.beginPath();
    mCtx.moveTo(x0, y0);
    mCtx.quadraticCurveTo(cx, cy, x1, y1);
    mCtx.stroke();

    aCtx.strokeStyle = '#ffffff';
    aCtx.lineWidth = width;
    aCtx.beginPath();
    aCtx.moveTo(x0, y0);
    aCtx.quadraticCurveTo(cx, cy, x1, y1);
    aCtx.stroke();
  };

  // Build organic branching Japanese black pine (kuromatsu) twig skeleton
  const tuftNodes = [];
  const mainBranches = [
    { x0: 256, y0: 472, cx: 248, cy: 360, x1: 252, y1: 168, w: 11 },
    { x0: 252, y0: 380, cx: 184, cy: 340, x1: 112, y1: 256, w: 8.5 },
    { x0: 254, y0: 365, cx: 332, cy: 330, x1: 406, y1: 242, w: 8.5 },
    { x0: 252, y0: 280, cx: 192, cy: 224, x1: 138, y1: 142, w: 6.5 },
    { x0: 252, y0: 270, cx: 318, cy: 215, x1: 376, y1: 138, w: 6.5 },
    { x0: 162, y0: 306, cx: 120, cy: 298, x1: 86, y1: 326, w: 5.0 },
    { x0: 348, y0: 292, cx: 392, cy: 296, x1: 428, y1: 322, w: 5.0 },
    { x0: 252, y0: 204, cx: 222, cy: 142, x1: 204, y1: 92, w: 5.0 },
    { x0: 252, y0: 204, cx: 284, cy: 142, x1: 306, y1: 94, w: 5.0 },
  ];

  // Collect rosette tuft attachment points along branches
  for (const b of mainBranches) {
    drawBranch(b.x0, b.y0, b.cx, b.cy, b.x1, b.y1, b.w, '#31231b');
    // Bark highlight ridge on upper side of twig
    mCtx.strokeStyle = '#473428';
    mCtx.lineWidth = Math.max(1.5, b.w * 0.35);
    mCtx.beginPath();
    mCtx.moveTo(b.x0 - 1, b.y0 - 1);
    mCtx.quadraticCurveTo(b.cx - 1, b.cy - 1, b.x1 - 1, b.y1 - 1);
    mCtx.stroke();

    const stops = [0.45, 0.72, 0.92, 1.0];
    for (const t of stops) {
      const mt = 1 - t;
      const px = mt * mt * b.x0 + 2 * mt * t * b.cx + t * t * b.x1;
      const py = mt * mt * b.y0 + 2 * mt * t * b.cy + t * t * b.y1;
      // Tangent angle
      const tx = 2 * mt * (b.cx - b.x0) + 2 * t * (b.x1 - b.cx);
      const ty = 2 * mt * (b.cy - b.y0) + 2 * t * (b.y1 - b.cy);
      tuftNodes.push({
        x: px + (rng() - 0.5) * 14,
        y: py + (rng() - 0.5) * 14,
        dir: Math.atan2(ty, tx),
        scale: 0.72 + t * 0.36 + rng() * 0.16,
      });
    }
  }

  // Render pine needle rosettes in 3 depth passes (back dark -> mid emerald -> front wet-tip jade)
  const layers = [
    { count: 16, width: 2.6, lenMul: 1.04, r: 16, g: 36, b: 22 },
    { count: 16, width: 2.1, lenMul: 0.94, r: 28, g: 60, b: 36 },
    { count: 12, width: 1.6, lenMul: 0.82, r: 46, g: 86, b: 50 },
  ];

  for (let l = 0; l < layers.length; l++) {
    const lay = layers[l];
    for (const node of tuftNodes) {
      for (let i = 0; i < lay.count; i++) {
        // Fan radiating outward around branch direction (spread ~250 deg)
        const spread = (rng() - 0.5) * Math.PI * 1.45;
        const ang = node.dir + spread;
        const len = (26 + rng() * 28) * node.scale * lay.lenMul;
        const bend = (rng() - 0.5) * 0.24;

        const ex = clamp(node.x + Math.cos(ang) * len, 14, W - 14);
        const ey = clamp(node.y + Math.sin(ang) * len, 14, H - 14);
        const mx = (node.x + ex) * 0.5 + Math.cos(ang + Math.PI * 0.5) * len * bend;
        const my = (node.y + ey) * 0.5 + Math.sin(ang + Math.PI * 0.5) * len * bend;

        const vShift = (rng() - 0.5) * 16;
        const nr = clampByte(lay.r + vShift * 0.6);
        const ng = clampByte(lay.g + vShift);
        const nb = clampByte(lay.b + vShift * 0.6);

        // Subtle brighter tip along each needle
        const grad = mCtx.createLinearGradient(node.x, node.y, ex, ey);
        grad.addColorStop(0, `rgb(${clampByte(nr * 0.72)},${clampByte(ng * 0.74)},${clampByte(nb * 0.72)})`);
        grad.addColorStop(1, `rgb(${clampByte(nr * 1.18)},${clampByte(ng * 1.18)},${clampByte(nb * 1.1)})`);

        mCtx.strokeStyle = grad;
        mCtx.lineWidth = lay.width;
        mCtx.beginPath();
        mCtx.moveTo(node.x, node.y);
        mCtx.quadraticCurveTo(mx, my, ex, ey);
        mCtx.stroke();

        aCtx.strokeStyle = '#ffffff';
        aCtx.lineWidth = lay.width + 0.25;
        aCtx.beginPath();
        aCtx.moveTo(node.x, node.y);
        aCtx.quadraticCurveTo(mx, my, ex, ey);
        aCtx.stroke();
      }

      // Tiny woody bud at rosette center on middle layer
      if (l === 1) {
        mCtx.fillStyle = '#4c3829';
        mCtx.beginPath();
        mCtx.arc(node.x, node.y, 2.4, 0, Math.PI * 2);
        mCtx.fill();
      }
    }
  }

  return {
    map: makeTexture(mapCanvas, { isColor: true, repeat: false, anisotropy }),
    alphaMap: makeTexture(alphaCanvas, { isColor: false, repeat: false, anisotropy }),
  };
}

function generateFoliageBroadleaf(anisotropy) {
  const W = 512;
  const H = 512;
  const rng = mulberry32(9221);

  const mapCanvas = createCanvas(W, H);
  const alphaCanvas = createCanvas(W, H);
  const mCtx = mapCanvas.getContext('2d');
  const aCtx = alphaCanvas.getContext('2d');

  // Matching deep foliage green background for halo-free mipmaps
  mCtx.fillStyle = '#192f1c';
  mCtx.fillRect(0, 0, W, H);
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, W, H);

  mCtx.lineCap = 'round';
  aCtx.lineCap = 'round';

  // Draw woody courtyard shrub twigs
  const stems = [
    { x0: 256, y0: 486, cx: 250, cy: 340, x1: 256, y1: 120, w: 6.5 },
    { x0: 254, y0: 410, cx: 188, cy: 360, x1: 108, y1: 274, w: 5.0 },
    { x0: 254, y0: 392, cx: 330, cy: 348, x1: 410, y1: 266, w: 5.0 },
    { x0: 254, y0: 300, cx: 186, cy: 230, x1: 128, y1: 146, w: 4.0 },
    { x0: 256, y0: 286, cx: 326, cy: 226, x1: 388, y1: 148, w: 4.0 },
    { x0: 176, y0: 322, cx: 124, cy: 334, x1: 84, y1: 366, w: 3.2 },
    { x0: 338, y0: 314, cx: 390, cy: 326, x1: 428, y1: 358, w: 3.2 },
  ];

  const leaves = [];
  for (const s of stems) {
    mCtx.strokeStyle = '#362a20';
    mCtx.lineWidth = s.w;
    mCtx.beginPath();
    mCtx.moveTo(s.x0, s.y0);
    mCtx.quadraticCurveTo(s.cx, s.cy, s.x1, s.y1);
    mCtx.stroke();

    aCtx.strokeStyle = '#ffffff';
    aCtx.lineWidth = s.w;
    aCtx.beginPath();
    aCtx.moveTo(s.x0, s.y0);
    aCtx.quadraticCurveTo(s.cx, s.cy, s.x1, s.y1);
    aCtx.stroke();

    // Generate phyllotaxis leaf clusters along each stem
    const count = 10;
    for (let i = 0; i < count; i++) {
      const t = 0.2 + (i / (count - 1)) * 0.8;
      const mt = 1 - t;
      const px = mt * mt * s.x0 + 2 * mt * t * s.cx + t * t * s.x1;
      const py = mt * mt * s.y0 + 2 * mt * t * s.cy + t * t * s.y1;
      const tx = 2 * mt * (s.cx - s.x0) + 2 * t * (s.x1 - s.cx);
      const ty = 2 * mt * (s.cy - s.y0) + 2 * t * (s.y1 - s.cy);
      const baseAng = Math.atan2(ty, tx);

      const side = (i & 1) ? 1 : -1;
      const ang = baseAng + side * (0.45 + rng() * 0.72);
      const len = (36 + rng() * 28) * (1.12 - t * 0.25);
      const wid = len * (0.44 + rng() * 0.14);

      leaves.push({
        x: clamp(px + (rng() - 0.5) * 14, 48, W - 48),
        y: clamp(py + (rng() - 0.5) * 14, 48, H - 48),
        ang,
        len,
        wid,
        depth: rng(), // sort back-to-front for natural layering
        hueShift: rng(),
      });
    }
  }

  // Sort back-to-front so foreground leaves overlap background leaves cleanly
  leaves.sort((a, b) => a.depth - b.depth);

  const traceLeafPath = (ctx, len, wid) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.25, -wid * 0.85, len * 0.72, -wid * 0.62, len, 0);
    ctx.bezierCurveTo(len * 0.72, wid * 0.62, len * 0.25, wid * 0.85, 0, 0);
    ctx.closePath();
  };

  for (const lf of leaves) {
    const shade = 0.62 + lf.depth * 0.52;
    // Varied Japanese courtyard camellia / olive / dark-emerald palette
    const baseR = clampByte((22 + lf.hueShift * 26) * shade);
    const baseG = clampByte((52 + lf.hueShift * 34) * shade);
    const baseB = clampByte((26 + (1 - lf.hueShift) * 20) * shade);

    const tipR = clampByte(baseR * 1.28 + 8);
    const tipG = clampByte(baseG * 1.24 + 10);
    const tipB = clampByte(baseB * 1.16 + 6);

    // Subtle dark shadow cast onto underlying leaves
    mCtx.save();
    mCtx.translate(lf.x + 2.5, lf.y + 3.5);
    mCtx.rotate(lf.ang);
    traceLeafPath(mCtx, lf.len, lf.wid);
    mCtx.fillStyle = 'rgba(6, 14, 8, 0.34)';
    mCtx.fill();
    mCtx.restore();

    // Draw leaf on color canvas
    mCtx.save();
    mCtx.translate(lf.x, lf.y);
    mCtx.rotate(lf.ang);

    const grad = mCtx.createLinearGradient(0, -lf.wid * 0.5, lf.len, lf.wid * 0.5);
    grad.addColorStop(0, `rgb(${clampByte(baseR * 0.78)},${clampByte(baseG * 0.8)},${clampByte(baseB * 0.78)})`);
    grad.addColorStop(0.55, `rgb(${baseR},${baseG},${baseB})`);
    grad.addColorStop(1, `rgb(${tipR},${tipG},${tipB})`);

    traceLeafPath(mCtx, lf.len, lf.wid);
    mCtx.fillStyle = grad;
    mCtx.fill();

    // Subtle wet sky-sheen highlight on upper blade half
    if (lf.depth > 0.45) {
      mCtx.beginPath();
      mCtx.moveTo(lf.len * 0.1, 0);
      mCtx.bezierCurveTo(lf.len * 0.32, -lf.wid * 0.62, lf.len * 0.68, -lf.wid * 0.45, lf.len * 0.88, -1);
      mCtx.lineTo(lf.len * 0.1, 0);
      mCtx.fillStyle = `rgba(148, 192, 178, ${(lf.depth - 0.4) * 0.16})`;
      mCtx.fill();
    }

    // Midrib vein & subtle lateral veins
    mCtx.strokeStyle = `rgba(${clampByte(tipR + 24)}, ${clampByte(tipG + 28)}, ${clampByte(tipB + 12)}, 0.42)`;
    mCtx.lineWidth = 1.1;
    mCtx.beginPath();
    mCtx.moveTo(2, 0);
    mCtx.lineTo(lf.len * 0.9, 0);
    mCtx.stroke();

    mCtx.lineWidth = 0.75;
    for (let v = 1; v <= 3; v++) {
      const vx = lf.len * (0.22 * v);
      const vl = lf.wid * (0.58 - v * 0.08);
      mCtx.beginPath();
      mCtx.moveTo(vx, 0);
      mCtx.lineTo(vx + lf.len * 0.14, -vl);
      mCtx.moveTo(vx, 0);
      mCtx.lineTo(vx + lf.len * 0.14, vl);
      mCtx.stroke();
    }
    mCtx.restore();

    // Exact matching crisp white silhouette on alphaMap
    aCtx.save();
    aCtx.translate(lf.x, lf.y);
    aCtx.rotate(lf.ang);
    traceLeafPath(aCtx, lf.len, lf.wid);
    aCtx.fillStyle = '#ffffff';
    aCtx.fill();
    aCtx.restore();
  }

  return {
    map: makeTexture(mapCanvas, { isColor: true, repeat: false, anisotropy }),
    alphaMap: makeTexture(alphaCanvas, { isColor: false, repeat: false, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 11. GLOW SPRITE (256x256) - Physically-Inspired Radial Optical Halo
// ---------------------------------------------------------------------------

function generateGlowSprite(anisotropy) {
  const S = 256;
  const half = S * 0.5;
  const invHalf = 1 / half;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(S, S);
  const data = img.data;

  const k = 20.0; // Inverse-square atmospheric scattering steepness

  for (let y = 0; y < S; y++) {
    const dy = (y + 0.5 - half) * invHalf;
    const row = y * S;
    for (let x = 0; x < S; x++) {
      const dx = (x + 0.5 - half) * invHalf;
      const r2 = dx * dx + dy * dy;
      const o = (row + x) << 2;

      if (r2 >= 1.0) {
        data[o] = 0;
        data[o + 1] = 0;
        data[o + 2] = 0;
        data[o + 3] = 0;
        continue;
      }

      // Smooth physically-inspired 1 / (1 + k * r^2) + tight pinpoint core,
      // smoothly windowed to exact 0 at r = 1
      const win = (1 - r2) * (1 - r2);
      const halo = (1 / (1 + k * r2)) * win;
      const core = 0.35 * Math.exp(-r2 * 52.0);
      const val = clamp(halo * 0.85 + core, 0, 1);
      const b = clampByte(val * 255);

      data[o] = b;
      data[o + 1] = b;
      data[o + 2] = b;
      data[o + 3] = b;
    }
  }

  ctx.putImageData(img, 0, 0);
  return makeTexture(canvas, { isColor: true, repeat: false, anisotropy });
}

// ---------------------------------------------------------------------------
// 12. JAPANESE CERAMIC FACADE TILES (512x512) - Wet Glazed Gaikei-Tairu
// ---------------------------------------------------------------------------

function generateJapaneseTileWall({ baseRGB, seed, anisotropy }) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;

  const cols = 8;
  const rows = 16; // Classic slender 2:1 Japanese exterior ceramic bricks/tiles!
  const tileW = W / cols;
  const tileH = H / rows;

  const grimeGrid = buildFbmGrid(G, 4, 4, seed + 31, 0.55);
  const dripGrid = buildAnisoFbmGrid(G, 32, 2, 3, seed + 97, 0.55);

  const albedoCanvas = createCanvas(W, H);
  const roughCanvas = createCanvas(W, H);
  const aCtx = albedoCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const aImg = aCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const aData = aImg.data;
  const rData = rImg.data;
  const heightField = new Float32Array(W * H);

  const [br, bg, bb] = baseRGB;

  for (let y = 0; y < H; y++) {
    const v = y * invH;
    const rowIdx = Math.floor(y / tileH);
    const ly = y - rowIdx * tileH;
    const stagger = (rowIdx & 1) ? tileW * 0.5 : 0;
    const row = y * W;

    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const idx = row + x;
      const o = idx << 2;

      const sx = (x + stagger) % W;
      const colIdx = Math.floor(sx / tileW);
      const lx = sx - colIdx * tileW;

      const dx = Math.min(lx, tileW - 1 - lx);
      const dy = Math.min(ly, tileH - 1 - ly);
      const minEdge = Math.min(dx, dy);

      const isGrout = 1 - smoothstep(1.3, 2.6, minEdge);
      const bevel = smoothstep(2.0, 4.8, minEdge);

      const tileTone = (hash2i(colIdx, rowIdx, seed + 211) - 0.5) * 30;
      const tileWarm = (hash2i(colIdx + 17, rowIdx + 5, seed + 307) - 0.5) * 14;
      const grime = sampleGrid(grimeGrid, G, u, v);
      const dripN = sampleGrid(dripGrid, G, u, v);
      const micro = (hash2i(x, y, seed + 409) - 0.5) * 10;

      const rainDrip = smoothstep(0.48, 0.80, dripN) * (1 - v * 0.55);
      const botDamp = smoothstep(0.75, 0.99, v);

      let r, g, b;
      if (isGrout > 0.5) {
        const gr = 64 + (grime - 0.5) * 20 + micro;
        r = gr;
        g = gr * 0.99;
        b = gr * 0.97;
      } else {
        r = br + tileTone + tileWarm + (grime - 0.5) * 22 + micro;
        g = bg + tileTone + (grime - 0.5) * 20 + micro;
        b = bb + tileTone - tileWarm * 0.5 + (grime - 0.5) * 18 + micro;
      }

      const ao = lerp(0.64, 1.0, bevel);
      const dark = (1 - rainDrip * 0.36) * (1 - botDamp * 0.32) * ao;
      r *= dark;
      g *= dark;
      b *= dark;

      aData[o] = clampByte(r);
      aData[o + 1] = clampByte(g);
      aData[o + 2] = clampByte(b);
      aData[o + 3] = 255;

      // Wet glazed ceramic tiles catch crisp streetlight & sky reflections (0.28..0.48) vs matte grout (0.94)!
      const tileRough = clamp(0.42 - rainDrip * 0.16 + (grime - 0.5) * 0.14, 0.24, 0.62);
      const rough = lerp(tileRough, 0.94, isGrout);
      const rb = clampByte(rough * 255);
      rData[o] = rb;
      rData[o + 1] = rb;
      rData[o + 2] = rb;
      rData[o + 3] = 255;

      heightField[idx] = lerp(0.18, 0.78, bevel) + (micro / 100);
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, W, H, 3.0);

  return {
    map: makeTexture(albedoCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// Public Factory Export
// ---------------------------------------------------------------------------

export function createProceduralTextures(renderer) {
  const maxAniso =
    renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function'
      ? Math.min(8, renderer.capabilities.getMaxAnisotropy())
      : 4;

  const asphalt = generateAsphalt(maxAniso);

  const plasterWarm = generatePlaster({
    baseRGB: [176, 163, 144],
    stainRGB: [64, 58, 50],
    seed: 1103,
    anisotropy: maxAniso,
  });

  const plasterGrey = generatePlaster({
    baseRGB: [142, 146, 152],
    stainRGB: [52, 56, 62],
    seed: 1307,
    anisotropy: maxAniso,
  });

  const plasterOchre = generatePlaster({
    baseRGB: [180, 156, 118],
    stainRGB: [68, 58, 42],
    seed: 1511,
    anisotropy: maxAniso,
  });

  const woodPlankDark = generateWoodPlanks({
    dark: true,
    seed: 1709,
    anisotropy: maxAniso,
  });

  const woodPlankAged = generateWoodPlanks({
    dark: false,
    seed: 1907,
    anisotropy: maxAniso,
  });

  const tileWallWarm = generateJapaneseTileWall({
    baseRGB: [148, 122, 102],
    seed: 6113,
    anisotropy: maxAniso,
  });

  const tileWallSlate = generateJapaneseTileWall({
    baseRGB: [116, 124, 134],
    seed: 6329,
    anisotropy: maxAniso,
  });

  const concreteBlock = generateConcreteBlock(maxAniso);
  const kawaraTile = generateKawaraTile(maxAniso);
  const concreteGutter = generateConcreteGutter(maxAniso);
  const metalGrate = generateMetalGrate(maxAniso);

  const windowLitWarm = generateLitWindow({ warm: true, seed: 5711, anisotropy: maxAniso });
  const windowLitSoft = generateLitWindow({ warm: false, seed: 5903, anisotropy: maxAniso });
  const windowDark = generateDarkWindow(maxAniso);

  const rustyMetal = generateRustyMetal(maxAniso);
  const foliagePine = generateFoliagePine(maxAniso);
  const foliageBroadleaf = generateFoliageBroadleaf(maxAniso);
  const glowSprite = generateGlowSprite(maxAniso);
  const extraBuildings = createExtraBuildingTextures(renderer);

  return {
    asphalt,
    plasterWarm,
    plasterGrey,
    plasterOchre,
    woodPlankDark,
    woodPlankAged,
    tileWallWarm,
    tileWallSlate,
    corrugatedMetal: extraBuildings.corrugatedMetal,
    namakoWall: extraBuildings.namakoWall,
    shopShutter: extraBuildings.shopShutter,
    stoneMasonry: extraBuildings.stoneMasonry,
    concreteBlock,
    kawaraTile,
    concreteGutter,
    metalGrate,
    windowLitWarm,
    windowLitSoft,
    windowDark,
    rustyMetal,
    foliagePine,
    foliageBroadleaf,
    glowSprite,
  };
}
