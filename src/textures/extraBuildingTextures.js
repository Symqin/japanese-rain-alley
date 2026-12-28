import * as THREE from 'three';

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

// Periodic signed delta in [-0.5, 0.5] on a unit torus
function wrapDelta(a, b) {
  let d = a - b;
  if (d > 0.5) d -= 1;
  else if (d < -0.5) d += 1;
  return d;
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
    const yp1 = pow2H ? (y + 1) & hm : (y + 1 + h) % h;
    const rT = ym1 * w;
    const rM = y * w;
    const rB = yp1 * w;

    for (let x = 0; x < w; x++) {
      const xm1 = pow2W ? (x - 1) & wm : (x - 1 + w) % w;
      const xp1 = pow2W ? (x + 1) & wm : (x + 1 + w) % w;

      const tl = heightField[rT + xm1];
      const t = heightField[rT + x];
      const tr = heightField[rT + xp1];
      const l = heightField[rM + xm1];
      const r = heightField[rM + xp1];
      const bl = heightField[rB + xm1];
      const b = heightField[rB + x];
      const br = heightField[rB + xp1];

      // +X right, +Y up (Three.js CanvasTexture flipY = true)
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
// 1. CORRUGATED METAL SIDING (512x512) - Weathered Rusty Japanese "Totan"
// ---------------------------------------------------------------------------

function generateCorrugatedMetal(anisotropy) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;
  const seed = 7109;

  const numRibs = 16; // 32px per vertical sinusoidal corrugation wave
  const numRows = 2;  // 2 overlapping corrugated sheets vertically
  const TWO_PI = Math.PI * 2;

  const rustMacro = buildFbmGrid(G, 4, 4, seed + 17, 0.58);
  const rustDetail = buildFbmGrid(G, 16, 4, seed + 53, 0.56);
  const streakGrid = buildAnisoFbmGrid(G, 32, 2, 4, seed + 101, 0.58);
  const spangleGrid = buildFbmGrid(G, 32, 3, seed + 149, 0.52);

  // Per-rib subtle variation & rainwater drip intensities
  const ribShift = new Float32Array(numRibs);
  const ribDripLen = new Float32Array(numRibs);
  for (let i = 0; i < numRibs; i++) {
    ribShift[i] = (hash2i(i, 3, seed + 211) - 0.5) * 14;
    ribDripLen[i] = 0.28 + hash2i(i, 9, seed + 257) * 0.62;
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

  for (let y = 0; y < H; y++) {
    const v = y * invH;
    const rowF = v * numRows;
    const rowIdx = Math.floor(rowF);
    const rv = rowF - rowIdx; // [0, 1) within current overlapping sheet
    const row = y * W;

    // Horizontal sheet overlap seam near rv = 0 (cast lip shadow from upper sheet)
    const overlapStep = smoothstep(0.0, 0.022, rv);
    const overlapShadow = 1 - smoothstep(0.0, 0.048, rv);
    const bottomLip = smoothstep(0.955, 0.996, rv);
    // Rust accumulates heavily right below the horizontal sheet overlap & bottom hem
    const seamRustZone =
      Math.exp(-Math.pow((rv - 0.03) / 0.09, 2)) * 0.85 +
      Math.exp(-Math.pow((rv - 0.97) / 0.06, 2)) * 0.65;

    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const idx = row + x;
      const o = idx << 2;

      const ribF = u * numRibs;
      const ribIdx = Math.floor(ribF) & (numRibs - 1);
      const ribPhase = ribF * TWO_PI;

      // Deep vertical sinusoidal rib: +1 at crest (yama), -1 at valley trough (tani)
      const wave = Math.sin(ribPhase);
      const crest = wave * 0.5 + 0.5; // [0, 1]
      const valley = 1 - crest;       // [0, 1], highest inside rain channels

      // Subtle galvanized zinc spangle crystalline facets
      const spangleCell = hash2i(x >> 2, y >> 2, seed + 307);
      const spangleNoise = sampleGrid(spangleGrid, G, u, v);
      const spangle = (spangleCell * 0.55 + spangleNoise * 0.45 - 0.5) * 18;

      const rMacro = sampleGrid(rustMacro, G, u, v);
      const rDetail = sampleGrid(rustDetail, G, u, v);
      const streak = sampleGrid(streakGrid, G, u, v);
      const micro = (hash2i(x, y, seed + 409) - 0.5) * 10;

      // Fastener nail / umbrella washer heads on every 2nd crest right below the overlap line
      let nailDome = 0;
      let nailRust = 0;
      let nailDrip = 0;
      if ((ribIdx & 1) === 0) {
        const crestU = (ribIdx + 0.25) / numRibs; // where sin(phase) = +1
        const duNail = wrapDelta(u, crestU) * numRibs; // in rib widths
        const dvNail = rv - 0.055;
        const distNail = Math.hypot(duNail * 1.0, dvNail * 8.0);
        nailDome = 1 - smoothstep(0.06, 0.17, distNail);
        nailRust = Math.exp(-Math.pow(distNail / 0.34, 2)) * 0.85;
        if (dvNail > 0 && dvNail < 0.55) {
          const horiz = Math.exp(-Math.pow(duNail / 0.14, 2));
          const vert = Math.pow(1 - dvNail / 0.55, 1.35);
          nailDrip = horiz * vert * (0.55 + 0.45 * streak);
        }
      }

      // Gravity-driven vertical rust & oxide streaks descending from overlap seams into troughs
      const dLen = ribDripLen[ribIdx];
      const seamDripFade = rv < dLen ? Math.pow(1 - rv / dLen, 1.15) * smoothstep(0.0, 0.02, rv) : 0;
      const valleyDrip = seamDripFade * (0.35 + 0.65 * valley) * smoothstep(0.32, 0.78, streak);

      // Composite rust mask (heavy oxide crust + mid-stage orange rust + drip stains)
      const rustField =
        rMacro * 0.52 +
        rDetail * 0.34 +
        seamRustZone * 0.34 +
        valley * 0.14 +
        nailRust * 0.55 +
        valleyDrip * 0.38 +
        nailDrip * 0.52;
      const rustAmt = smoothstep(0.54, 0.84, rustField);
      const deepCrust = smoothstep(0.74, 0.96, rustField);
      const rustStain = smoothstep(0.40, 0.68, rustField) * (1 - rustAmt * 0.5);

      // Oxidized faded blue-grey Japanese galvanized totan zinc base
      const sheetTone = (hash2i(rowIdx, ribIdx >> 2, seed + 521) - 0.5) * 14 + ribShift[ribIdx] * 0.45;
      // Subtle ambient occlusion inside corrugated troughs + sheen highlight on crest
      const ribShade = lerp(0.76, 1.10, crest);

      let r = (116 + sheetTone + spangle + micro * 0.5) * ribShade;
      let g = (124 + sheetTone * 0.98 + spangle * 0.95 + micro * 0.5) * ribShade;
      let b = (130 + sheetTone * 0.95 + spangle * 1.05 + micro * 0.5) * ribShade;

      // Subtle pale teal-grey faded paint oxidation blotches
      const fadedPaint = smoothstep(0.52, 0.74, 1 - rMacro) * (1 - rustAmt);
      r = lerp(r, 144 * ribShade, fadedPaint * 0.35);
      g = lerp(g, 152 * ribShade, fadedPaint * 0.35);
      b = lerp(b, 154 * ribShade, fadedPaint * 0.35);

      // Warm amber rust wash / drip staining
      if (rustStain > 0.01) {
        r = lerp(r, 134 * ribShade, rustStain * 0.52);
        g = lerp(g, 76 * ribShade, rustStain * 0.52);
        b = lerp(b, 44 * ribShade, rustStain * 0.52);
      }

      // Rich orange-ochre to deep ferric red-brown rust blooms
      if (rustAmt > 0.01) {
        const oxideVar = clamp(rDetail * 0.75 + streak * 0.25, 0, 1);
        let rr = lerp(148, 86, deepCrust) + (oxideVar - 0.5) * 34;
        let rg = lerp(70, 38, deepCrust) + (oxideVar - 0.5) * 20;
        let rb = lerp(34, 22, deepCrust) + (oxideVar - 0.5) * 12;
        rr *= lerp(0.80, 1.05, crest);
        rg *= lerp(0.80, 1.05, crest);
        rb *= lerp(0.80, 1.05, crest);
        r = lerp(r, rr, rustAmt * 0.94);
        g = lerp(g, rg, rustAmt * 0.94);
        b = lerp(b, rb, rustAmt * 0.94);
      }

      // Wet rainwater channels pooled in vertical corrugated valleys & dripping streaks
      const wetGroove = clamp(
        Math.pow(valley, 1.6) * (0.58 + 0.42 * streak) +
          smoothstep(0.56, 0.84, streak) * 0.48,
        0,
        1
      );
      const wetDark = lerp(1.0, 0.64, wetGroove * (0.65 + 0.35 * rustAmt));
      r *= wetDark;
      g *= wetDark * 1.01;
      b *= wetDark * 1.04;

      // Fastener nail/washer metallic highlight & rim shadow
      if (nailDome > 0.01) {
        r = lerp(r, 94, nailDome * 0.75);
        g = lerp(g, 78, nailDome * 0.75);
        b = lerp(b, 68, nailDome * 0.75);
      }

      // Horizontal sheet overlap shadow & bright caught bottom edge
      const seamAO = 1 - overlapShadow * 0.58;
      r = r * seamAO + bottomLip * 14;
      g = g * seamAO + bottomLip * 14;
      b = b * seamAO + bottomLip * 15;

      aData[o] = clampByte(r);
      aData[o + 1] = clampByte(g);
      aData[o + 2] = clampByte(b);
      aData[o + 3] = 255;

      // Roughness:
      // - Oxidized zinc: semi-satin 0.42..0.56
      // - Heavy flaky rust: matte/rough 0.80..0.95
      // - Wet specular grooves in vertical valleys: glossy 0.14..0.28!
      let rough = lerp(0.46 + (spangleNoise - 0.5) * 0.14, 0.88 + (rDetail - 0.5) * 0.12, rustAmt);
      rough = lerp(rough, 0.16, wetGroove * (1 - deepCrust * 0.45));
      rough = clamp(rough + overlapShadow * 0.14, 0.14, 0.96);
      const rbByte = clampByte(rough * 255);
      rData[o] = rbByte;
      rData[o + 1] = rbByte;
      rData[o + 2] = rbByte;
      rData[o + 3] = 255;

      // High-relief height field: deep sinusoidal corrugation + sheet overlap step + nails + pitted rust
      const rustRelief = rustAmt * (0.045 + (rDetail - 0.5) * 0.11) - deepCrust * 0.035;
      heightField[idx] =
        0.50 +
        wave * 0.36 +
        overlapStep * 0.10 -
        bottomLip * 0.02 +
        nailDome * 0.16 +
        rustRelief +
        micro * 0.004;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, W, H, 3.6);

  return {
    map: makeTexture(albedoCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 2. NAMAKO-KABE WALL (512x512) - Traditional Japanese Diagonal Plaster Lattice
// ---------------------------------------------------------------------------

function generateNamakoWall(anisotropy) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;
  const seed = 7919;

  // 4 diagonal cycles across u+v and u-v -> 32 unique seamlessly tiled diamond tiles
  const diagCycles = 4;
  const ridgeHalfW = 0.145; // plump traditional "sea-cucumber" shikkui lime ridge width

  const blotchGrid = buildFbmGrid(G, 4, 4, seed + 19, 0.56);
  const plasterGrid = buildFbmGrid(G, 16, 4, seed + 61, 0.54);
  const streakGrid = buildAnisoFbmGrid(G, 32, 2, 4, seed + 113, 0.58);
  const warpGrid = buildFbmGrid(G, 8, 3, seed + 173, 0.52);
  const crazeGrid = buildWorleyEdgeGrid(G, 8, seed + 229, warpGrid, G, 0.06);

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

      const blotch = sampleGrid(blotchGrid, G, u, v);
      const plasterTex = sampleGrid(plasterGrid, G, u, v);
      const streak = sampleGrid(streakGrid, G, u, v);
      const warp = (sampleGrid(warpGrid, G, u, v) - 0.5) * 0.022;
      const crazeEdge = sampleGrid(crazeGrid, G, u, v);
      const micro = (hash2i(x, y, seed + 313) - 0.5) * 8;

      // Rotated 45-degree diamond lattice coordinates (mathematically 100% periodic on [0,1)^2)
      const s = (u + v) * diagCycles + warp;
      const t = (u - v) * diagCycles - warp * 0.85;
      const is = Math.floor(s);
      const it = Math.floor(t);
      const fs = s - is;
      const ft = t - it;

      // Periodic unique tile hash keys invariant under u+=1 (is+=4, it+=4) and v+=1 (is+=4, it-=4)
      const keyA = (is + it) & 7;
      const keyB = (is - it) & 7;
      const tileTone = (hash2i(keyA, keyB, seed + 419) - 0.5) * 18;
      const tileTint = (hash2i(keyA, keyB, seed + 463) - 0.5) * 7;

      // Distance from nearest diagonal lime-plaster ridge centerlines
      const ds = Math.min(fs, 1 - fs);
      const dt = Math.min(ft, 1 - ft);

      // Subtle hand-troweled variation in ridge width
      const localRidgeW = ridgeHalfW * (0.94 + 0.12 * plasterTex);

      // Semi-cylindrical convex "namako" lime plaster cross-section along both diagonals
      let profS = 0;
      if (ds < localRidgeW) {
        const ns = ds / localRidgeW;
        profS = Math.sqrt(Math.max(0, 1 - ns * ns));
      }
      let profT = 0;
      if (dt < localRidgeW) {
        const nt = dt / localRidgeW;
        profT = Math.sqrt(Math.max(0, 1 - nt * nt));
      }

      // Smoothly crowned intersection where the two diagonal ridges cross
      const ridgeProfile = Math.max(profS, profT) + Math.min(profS, profT) * 0.16;
      const minD = Math.min(ds, dt);
      const isRidge = 1 - smoothstep(localRidgeW - 0.016, localRidgeW + 0.008, minD);

      // Crisp contact groove & cast shadow right where the raised white lime meets the dark tile
      const contactGroove =
        Math.exp(-Math.pow((minD - (localRidgeW + 0.014)) / 0.022, 2)) * (1 - isRidge * 0.7);
      // Slight downward shadow cast under the lower-facing edge of the diagonal ridges (+v direction)
      const underShadow =
        (smoothstep(localRidgeW, localRidgeW + 0.02, fs) * (1 - smoothstep(localRidgeW + 0.02, localRidgeW + 0.075, fs)) +
          smoothstep(1 - localRidgeW - 0.075, 1 - localRidgeW - 0.02, ft) *
            (1 - smoothstep(1 - localRidgeW - 0.02, 1 - localRidgeW, ft))) *
        (1 - isRidge);

      // Rainwater weeping downward from the white plaster ridges over the dark slate tiles below
      const ridgeWeep =
        clamp(
          smoothstep(localRidgeW, localRidgeW + 0.18, fs) * (1 - smoothstep(localRidgeW + 0.18, 0.52, fs)) * 0.65 +
            smoothstep(0.48, 1 - localRidgeW - 0.16, ft) * (1 - smoothstep(1 - localRidgeW - 0.16, 1 - localRidgeW, ft)) * 0.65,
          0,
          1
        ) * smoothstep(0.42, 0.78, streak);

      // Hairline shikkui plaster crazing cracks
      const plasterCrack = (1 - smoothstep(0.004, 0.018, crazeEdge)) * smoothstep(0.45, 0.74, blotch) * isRidge;

      // Dark smoked-ceramic Japanese ibushi-kawara square tile albedo
      const tileCenterDist = Math.min(ds, dt);
      const tileEdgeBevel = smoothstep(localRidgeW, localRidgeW + 0.06, tileCenterDist);
      const tileBase = 64 + tileTone + (blotch - 0.5) * 16 + (plasterTex - 0.5) * 10 + micro * 0.55;
      let tr = tileBase * 0.96 + tileTint * 0.4;
      let tg = tileBase * 0.99;
      let tb = tileBase * 1.07 - tileTint * 0.3;

      // Faint pale mineral efflorescence (lime runoff haze) weeping slightly onto dark tiles
      const efflorescence = ridgeWeep * (0.22 + 0.25 * (1 - blotch));
      tr = lerp(tr, 128, efflorescence * 0.32);
      tg = lerp(tg, 128, efflorescence * 0.32);
      tb = lerp(tb, 126, efflorescence * 0.30);

      // Darken tile edges & contact shadow under raised plaster ridges
      const tileAO = lerp(0.68, 1.0, tileEdgeBevel) * (1 - underShadow * 0.36) * (1 - contactGroove * 0.32);
      tr *= tileAO;
      tg *= tileAO;
      tb *= tileAO;

      // Raised white Japanese shikkui lime plaster albedo (warm aged ivory with rainwater patina)
      const ridgeCrownShade = lerp(0.84, 1.06, clamp(ridgeProfile, 0, 1));
      let pr = (224 + (plasterTex - 0.5) * 18 + (blotch - 0.5) * 16 + micro * 0.45) * ridgeCrownShade;
      let pg = (220 + (plasterTex - 0.5) * 18 + (blotch - 0.5) * 16 + micro * 0.45) * ridgeCrownShade;
      let pb = (211 + (plasterTex - 0.5) * 17 + (blotch - 0.5) * 15 + micro * 0.45) * ridgeCrownShade;

      // Rainwater grey-olive streaks & aged dust staining on lime plaster
      const plasterStain = smoothstep(0.46, 0.82, streak * 0.65 + blotch * 0.35) * 0.46;
      pr = lerp(pr, 134, plasterStain);
      pg = lerp(pg, 132, plasterStain);
      pb = lerp(pb, 124, plasterStain);

      // Subtle hairline plaster crazing darkening
      const crackDark = 1 - plasterCrack * 0.45;
      pr *= crackDark;
      pg *= crackDark;
      pb *= crackDark;

      // Combine dark diamond tile & raised white lime plaster lattice
      let r = lerp(tr, pr, isRidge);
      let g = lerp(tg, pg, isRidge);
      let b = lerp(tb, pb, isRidge);

      // Post-rain vertical wet streaks darkening both tiles & plaster subtly
      const wetRunnel = smoothstep(0.55, 0.86, streak) * (0.65 + 0.35 * blotch);
      const wetDark = lerp(1.0, 0.74, wetRunnel * lerp(0.95, 0.55, isRidge));
      r *= wetDark;
      g *= wetDark * 1.01;
      b *= wetDark * 1.02;

      aData[o] = clampByte(r);
      aData[o + 1] = clampByte(g);
      aData[o + 2] = clampByte(b);
      aData[o + 3] = 255;

      // Roughness:
      // - Smoked dark ceramic tiles: damp satin 0.34..0.50 (wet runnels drop to 0.18..0.28!)
      // - White shikkui lime ridges: chalky matte 0.76..0.90 (damp streaks drop to 0.48..0.60)
      const tileRough = lerp(0.42 + (plasterTex - 0.5) * 0.12, 0.19, wetRunnel);
      const plasterRough = lerp(0.84 + (plasterTex - 0.5) * 0.10, 0.52, wetRunnel) + plasterCrack * 0.08;
      const rough = clamp(lerp(tileRough, plasterRough, isRidge) + contactGroove * 0.12, 0.18, 0.96);
      const rbByte = clampByte(rough * 255);
      rData[o] = rbByte;
      rData[o + 1] = rbByte;
      rData[o + 2] = rbByte;
      rData[o + 3] = 255;

      // High-relief height field: deeply arched cylindrical plaster ridges over recessed flat tiles
      const tileHeight = 0.24 + tileEdgeBevel * 0.04 + (plasterTex - 0.5) * 0.025 + tileTone * 0.0012;
      const ridgeHeight =
        0.26 +
        ridgeProfile * 0.56 +
        (plasterTex - 0.5) * 0.045 -
        plasterCrack * 0.16;
      heightField[idx] =
        lerp(tileHeight, ridgeHeight, isRidge) -
        contactGroove * 0.10 +
        micro * 0.002;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, W, H, 3.5);

  return {
    map: makeTexture(albedoCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 3. SHOPFRONT SHUTTER (512x512) - Weathered Japanese Rolling Steel "Shatta"
// ---------------------------------------------------------------------------

function generateShopShutter(anisotropy) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;
  const seed = 8317;

  const numSlats = 16; // 32px per horizontal interlocking steel shutter slat

  const grimeGrid = buildFbmGrid(G, 4, 4, seed + 23, 0.56);
  const chipGrid = buildFbmGrid(G, 16, 4, seed + 67, 0.58);
  const streakGrid = buildAnisoFbmGrid(G, 32, 2, 4, seed + 127, 0.58);
  const sprayGrid = buildFbmGrid(G, 8, 4, seed + 181, 0.54);
  const scuffGrid = buildAnisoFbmGrid(G, 64, 4, 3, seed + 239, 0.52);

  // Subtle weathered urban spray-paint ghost strokes (soft faded tags / mist, periodic wrapped)
  const rng = mulberry32(seed + 401);
  const sprayStrokes = [];
  const strokeCount = 7;
  for (let i = 0; i < strokeCount; i++) {
    const cx = 0.14 + rng() * 0.72;
    const cy = 0.24 + rng() * 0.54;
    const len = 0.07 + rng() * 0.13;
    const angle = (rng() - 0.5) * 1.35;
    const paletteRoll = rng();
    // Muted urban spray tones: faded cobalt-slate, weathered brick-red, charcoal-black
    let col;
    if (paletteRoll < 0.42) col = [52, 62, 76];
    else if (paletteRoll < 0.74) col = [118, 62, 54];
    else col = [42, 44, 48];
    const radius = 0.014 + rng() * 0.018;
    sprayStrokes.push({
      cx,
      cy,
      bound: len * 0.5 + radius * 3.5,
      x0: cx - Math.cos(angle) * len * 0.5,
      y0: cy - Math.sin(angle) * len * 0.5,
      x1: cx + Math.cos(angle) * len * 0.5,
      y1: cy + Math.sin(angle) * len * 0.5,
      radius,
      strength: 0.22 + rng() * 0.24,
      col,
    });
  }

  // Per-slat subtle tone & bending wear
  const slatShift = new Float32Array(numSlats);
  for (let s = 0; s < numSlats; s++) {
    slatShift[s] = (hash2i(s, 5, seed + 509) - 0.5) * 11;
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

  for (let y = 0; y < H; y++) {
    const v = y * invH;
    const slatF = v * numSlats;
    const slatIdx = Math.floor(slatF) & (numSlats - 1);
    const sv = slatF - Math.floor(slatF); // [0, 1) top-to-bottom across single steel slat
    const row = y * W;

    // Sculpted interlocking steel rolling-shutter slat cross-section:
    // - 0.00..0.14: deep recessed hinge shadow groove
    // - 0.14..0.34: convex rolled upper curl bead
    // - 0.34..0.82: gently arched main corrugated face with subtle center stiffening rib
    // - 0.82..1.00: beveled bottom lip dropping into next slat's hinge
    const hingeGroove = 1 - smoothstep(0.0, 0.13, sv) + smoothstep(0.91, 1.0, sv) * 0.85;
    const upperBead = Math.exp(-Math.pow((sv - 0.23) / 0.085, 2));
    const midRib = Math.exp(-Math.pow((sv - 0.56) / 0.13, 2)) * 0.55;
    const mainFace = smoothstep(0.11, 0.24, sv) * (1 - smoothstep(0.84, 0.96, sv));
    const slatProfile =
      mainFace * 0.42 +
      upperBead * 0.34 +
      midRib * 0.18 -
      clamp(hingeGroove, 0, 1) * 0.48;

    // Subtle specular highlight catch on upper rolled bead & shading near groove
    const slatShade = lerp(0.68, 1.08, clamp(0.45 + slatProfile * 0.72, 0, 1));

    // Ventilation perforation slat (slat #3 — classic Japanese shop shutter air-vent row)
    const isVentSlat = slatIdx === 3;

    // Rainwater weeping downward from every horizontal slat hinge lip
    const lipWeep = Math.exp(-sv / 0.32) * smoothstep(0.06, 0.18, sv);

    for (let x = 0; x < W; x++) {
      const u = x * invW;
      const idx = row + x;
      const o = idx << 2;

      const grime = sampleGrid(grimeGrid, G, u, v);
      const chip = sampleGrid(chipGrid, G, u, v);
      const streak = sampleGrid(streakGrid, G, u, v);
      const sprayN = sampleGrid(sprayGrid, G, u, v);
      const scuff = sampleGrid(scuffGrid, G, u, v);
      const micro = (hash2i(x, y, seed + 613) - 0.5) * 7;

      // Vertical roller abrasion wear bands (shiny scuffed stripes from years of rolling up/down)
      const rollerTrack =
        Math.exp(-Math.pow(wrapDelta(u, 0.18) / 0.032, 2)) +
        Math.exp(-Math.pow(wrapDelta(u, 0.82) / 0.032, 2));
      const verticalScuff = rollerTrack * smoothstep(0.32, 0.76, scuff);

      // Oblong stamped ventilation slots on the vent slat
      let ventHole = 0;
      let ventRim = 0;
      if (isVentSlat && sv > 0.34 && sv < 0.76) {
        const slotF = u * 12;
        const sf = slotF - Math.floor(slotF);
        const dxSlot = Math.abs(sf - 0.5);
        const dySlot = Math.abs(sv - 0.55) * 0.65;
        const slotDist = Math.hypot(Math.max(0, dxSlot - 0.22), Math.max(0, dySlot - 0.04));
        ventHole = 1 - smoothstep(0.055, 0.085, slotDist);
        ventRim = smoothstep(0.075, 0.11, slotDist) * (1 - smoothstep(0.11, 0.15, slotDist));
      }

      // Showa-era painted dusty steel-grey / warm stone-grey enamel base
      const baseTone = 132 + slatShift[slatIdx] + (grime - 0.5) * 26 + micro * 0.55;
      let r = (baseTone * 0.99) * slatShade;
      let g = (baseTone * 1.01) * slatShade;
      let b = (baseTone * 1.03) * slatShade;

      // Partially rolled-over mismatch grey paint cover-up patch (classic urban shutter maintenance!)
      const patchU = wrapDelta(u, 0.58);
      const patchV = wrapDelta(v, 0.52);
      const patchMask =
        (1 - smoothstep(0.14, 0.175, Math.abs(patchU) + (sprayN - 0.5) * 0.015)) *
        (1 - smoothstep(0.13, 0.165, Math.abs(patchV) + (grime - 0.5) * 0.015));
      if (patchMask > 0.01) {
        r = lerp(r, 118 * slatShade, patchMask * 0.52);
        g = lerp(g, 123 * slatShade, patchMask * 0.52);
        b = lerp(b, 128 * slatShade, patchMask * 0.52);
      }

      // Subtle faded spray-paint ghost weathering & mist overspray
      let sprayAmount = 0;
      for (let i = 0; i < strokeCount; i++) {
        const st = sprayStrokes[i];
        if (Math.abs(wrapDelta(u, st.cx)) > st.bound || Math.abs(wrapDelta(v, st.cy)) > st.bound) {
          continue;
        }
        const vx = st.x1 - st.x0;
        const vy = st.y1 - st.y0;
        const wx = wrapDelta(u, st.x0);
        const wy = wrapDelta(v, st.y0);
        const segLenSq = vx * vx + vy * vy + 1e-6;
        const proj = clamp((wx * vx + wy * vy) / segLenSq, 0, 1);
        const px = wx - vx * proj;
        const py = wy - vy * proj;
        const distSq = px * px + py * py;
        const rEff = st.radius * (0.75 + 0.55 * sprayN);
        const softEdge = Math.exp(-distSq / (rEff * rEff));
        // Speckled spray-mist falloff
        const mist = softEdge * st.strength * (0.55 + 0.45 * sprayN);
        if (mist > 0.01) {
          // Slightly fades across the rolled-over cover patch
          const fade = mist * (1 - patchMask * 0.48);
          r = lerp(r, st.col[0] * slatShade, fade);
          g = lerp(g, st.col[1] * slatShade, fade);
          b = lerp(b, st.col[2] * slatShade, fade);
          sprayAmount = Math.max(sprayAmount, fade);
        }
      }

      // Scuffed bare-steel roller abrasion bands
      if (verticalScuff > 0.01) {
        r = lerp(r, 152 * slatShade, verticalScuff * 0.48);
        g = lerp(g, 156 * slatShade, verticalScuff * 0.48);
        b = lerp(b, 160 * slatShade, verticalScuff * 0.48);
      }

      // Rust & chipped enamel concentrated along horizontal interlocking hinge seams
      const seamRustPotential =
        clamp(hingeGroove, 0, 1) * 0.65 +
        lipWeep * 0.25 +
        chip * 0.55 +
        (1 - grime) * 0.20;
      const rustChip = smoothstep(0.76, 0.98, seamRustPotential);
      if (rustChip > 0.01) {
        const rr = lerp(112, 74, chip) * slatShade;
        const rg = lerp(58, 38, chip) * slatShade;
        const rb = lerp(34, 24, chip) * slatShade;
        r = lerp(r, rr, rustChip * 0.88);
        g = lerp(g, rg, rustChip * 0.88);
        b = lerp(b, rb, rustChip * 0.88);
      }

      // Vertical rainwater grime streaks weeping across slats
      const waterStreak = clamp(
        smoothstep(0.46, 0.84, streak) * (0.52 + 0.48 * grime) +
          lipWeep * smoothstep(0.40, 0.78, streak) * 0.58,
        0,
        1
      );
      const streakDark = lerp(1.0, 0.58, waterStreak * 0.85);
      r *= streakDark;
      g *= streakDark * 1.01;
      b *= streakDark * 1.02;

      // Recessed hinge shadow & ventilation slot darkness
      const grooveAO = 1 - clamp(hingeGroove, 0, 1) * 0.54;
      r *= grooveAO;
      g *= grooveAO;
      b *= grooveAO;

      if (ventRim > 0.01) {
        r += ventRim * 14;
        g += ventRim * 14;
        b += ventRim * 15;
      }
      if (ventHole > 0.01) {
        r = lerp(r, 16, ventHole * 0.94);
        g = lerp(g, 18, ventHole * 0.94);
        b = lerp(b, 20, ventHole * 0.94);
      }

      aData[o] = clampByte(r);
      aData[o + 1] = clampByte(g);
      aData[o + 2] = clampByte(b);
      aData[o + 3] = 255;

      // Roughness:
      // - Weathered painted steel enamel: 0.52..0.68
      // - Scuffed roller tracks: slicker metal 0.34..0.44
      // - Wet rainwater streaks: glossy 0.20..0.34!
      // - Spray-paint matte overspray & seam rust: rougher 0.74..0.92
      let rough = 0.58 + (grime - 0.5) * 0.16;
      rough = lerp(rough, 0.36, verticalScuff * 0.75);
      rough = lerp(rough, 0.74, sprayAmount * 0.75);
      rough = lerp(rough, 0.88, rustChip);
      rough = lerp(rough, 0.22, waterStreak * (1 - rustChip * 0.45));
      rough = clamp(rough + clamp(hingeGroove, 0, 1) * 0.16 + ventHole * 0.25, 0.18, 0.96);
      const rbByte = clampByte(rough * 255);
      rData[o] = rbByte;
      rData[o + 1] = rbByte;
      rData[o + 2] = rbByte;
      rData[o + 3] = 255;

      // High-relief height field: interlocking horizontal shutter slats + hinge grooves + vent slots
      heightField[idx] =
        0.52 +
        slatProfile * 0.56 -
        ventHole * 0.42 +
        ventRim * 0.05 -
        rustChip * 0.045 +
        (chip - 0.5) * 0.025 +
        micro * 0.002;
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
// 4. STONE MASONRY (512x512) - Mossy Kyoto Cut-Stone Embankment "Ishigaki"
// ---------------------------------------------------------------------------

function generateStoneMasonry(anisotropy) {
  const W = 512;
  const H = 512;
  const invW = 1 / W;
  const invH = 1 / H;
  const G = 128;
  const seed = 9157;

  // Build 8 seamlessly tiling irregular cut-stone courses (Kirikomihagi / Uchikomihagi)
  const rng = mulberry32(seed + 13);
  const numCourses = 8;
  const rawHeights = [];
  let sumH = 0;
  for (let r = 0; r < numCourses; r++) {
    const h = 0.84 + rng() * 0.34;
    rawHeights.push(h);
    sumH += h;
  }
  const courseY = new Float32Array(numCourses + 1);
  courseY[0] = 0;
  for (let r = 0; r < numCourses; r++) {
    courseY[r + 1] = courseY[r] + rawHeights[r] / sumH;
  }
  courseY[numCourses] = 1.0;

  // Partition each course into 4..6 hand-cut granite blocks with staggered vertical joints
  const courses = [];
  for (let r = 0; r < numCourses; r++) {
    const count = 4 + (r % 3 === 0 ? 1 : r % 3 === 1 ? 0 : 2);
    const rawW = [];
    let sumW = 0;
    for (let c = 0; c < count; c++) {
      const bw = 0.72 + rng() * 0.58;
      rawW.push(bw);
      sumW += bw;
    }
    const edges = new Float32Array(count + 1);
    edges[0] = 0;
    for (let c = 0; c < count; c++) {
      edges[c + 1] = edges[c] + rawW[c] / sumW;
    }
    edges[count] = 1.0;
    // Stagger row offset so vertical joints never stack across adjacent courses
    const offset = ((r * 0.37 + rng() * 0.14) % 1 + 1) % 1;
    courses.push({
      y0: courseY[r],
      y1: courseY[r + 1],
      h: courseY[r + 1] - courseY[r],
      count,
      edges,
      offset,
    });
  }

  // Tileable multi-scale grids for stone grain, chisel warp, moss, lichen & seepage
  const warpGrid = buildFbmGrid(G, 8, 3, seed + 41, 0.52);
  const stoneTexGrid = buildFbmGrid(G, 16, 4, seed + 89, 0.58);
  const chiselGrid = buildAnisoFbmGrid(G, 16, 32, 3, seed + 139, 0.52);
  const mossGrid = buildFbmGrid(G, 8, 4, seed + 197, 0.60);
  const lichenGrid = buildFbmGrid(G, 16, 4, seed + 251, 0.56);
  const seepGrid = buildAnisoFbmGrid(G, 24, 2, 4, seed + 307, 0.58);
  const crackGrid = buildWorleyEdgeGrid(G, 6, seed + 373, warpGrid, G, 0.08);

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

      // Subtle organic domain warp so cut-stone seams look hand-chiseled, never mechanical
      const wx = (sampleGrid(warpGrid, G, u, v) - 0.5) * 0.014;
      const wy = (sampleGrid(warpGrid, G, u + 0.43, v + 0.29) - 0.5) * 0.011;
      let wu = (u + wx) % 1;
      if (wu < 0) wu += 1;
      let wv = (v + wy) % 1;
      if (wv < 0) wv += 1;

      // Locate stone course
      let cRow = numCourses - 1;
      for (let r = 0; r < numCourses; r++) {
        if (wv >= courses[r].y0 && wv < courses[r].y1) {
          cRow = r;
          break;
        }
      }
      const course = courses[cRow];
      const dvTop = wv - course.y0;
      const dvBot = course.y1 - wv;
      const distV = Math.min(dvTop, dvBot);

      // Locate block within course (wrapped modulo 1)
      let lu = (wu - course.offset) % 1;
      if (lu < 0) lu += 1;
      let cCol = course.count - 1;
      for (let c = 0; c < course.count; c++) {
        if (lu >= course.edges[c] && lu < course.edges[c + 1]) {
          cCol = c;
          break;
        }
      }
      const u0 = course.edges[cCol];
      const u1 = course.edges[cCol + 1];
      const blockW = u1 - u0;
      const distU = Math.min(lu - u0, u1 - lu);

      // Rounded chiseled corner distance field (in normalized texture space)
      const cornerR = 0.020;
      const cx = Math.max(0, cornerR - distU);
      const cy = Math.max(0, cornerR - distV);
      const edgeDist =
        cx > 0 && cy > 0
          ? cornerR - Math.hypot(cx, cy)
          : Math.min(distU, distV);

      // Deep cut-stone joint mask & sculpted pillowed bevel
      const jointHalfW = 0.0075;
      const isJoint = 1 - smoothstep(jointHalfW - 0.0025, jointHalfW + 0.0045, edgeDist);
      const stoneBevel = smoothstep(jointHalfW, jointHalfW + 0.022, edgeDist);

      // Subtle convex pillow dome across each dressed stone face
      const normU = ((lu - u0) / blockW) * 2 - 1;
      const normV = (dvTop / course.h) * 2 - 1;
      const pillowDome = clamp(1 - (normU * normU * 0.42 + normV * normV * 0.52), 0, 1);

      // Deterministic per-stone mineral palette (Shirakawa grey granite, warm buff granite, dark basalt)
      const hTone = hash2i(cCol, cRow, seed + 433);
      const hWarm = hash2i(cCol, cRow, seed + 487);
      const hTiltX = (hash2i(cCol, cRow, seed + 541) - 0.5) * 0.08;
      const hTiltY = (hash2i(cCol, cRow, seed + 599) - 0.5) * 0.08;
      const hDepth = (hash2i(cCol, cRow, seed + 647) - 0.5) * 0.10;

      const sTex = sampleGrid(stoneTexGrid, G, u, v);
      const chisel = sampleGrid(chiselGrid, G, u, v);
      const mossN = sampleGrid(mossGrid, G, u, v);
      const lichenN = sampleGrid(lichenGrid, G, u, v);
      const seepN = sampleGrid(seepGrid, G, u, v);
      const crackE = sampleGrid(crackGrid, G, u, v);

      // Fine crystalline granite speckle (quartz bright flecks + dark biotite mica specks)
      const gFine1 = hash2i(x, y, seed + 701);
      const gFine2 = hash2i(x >> 1, y >> 1, seed + 757);
      const graniteSpeck = (gFine1 * 0.55 + gFine2 * 0.45 - 0.5) * 24;
      const micaSpeck = gFine1 < 0.09 ? -18 : gFine1 > 0.92 ? 14 : 0;

      // Subtle stone micro-fracture lines inside individual blocks
      const stoneCrack = (1 - smoothstep(0.003, 0.015, crackE)) * smoothstep(0.50, 0.78, sTex) * stoneBevel;

      // Per-block base granite/andesite RGB
      let baseR;
      let baseG;
      let baseB;
      if (hWarm < 0.32) {
        // Cool Kyoto blue-grey granite
        baseR = 98 + hTone * 26;
        baseG = 103 + hTone * 26;
        baseB = 109 + hTone * 27;
      } else if (hWarm < 0.68) {
        // Warm Shirakawa weathered granite
        baseR = 114 + hTone * 26;
        baseG = 110 + hTone * 24;
        baseB = 102 + hTone * 22;
      } else {
        // Darker wet river-andesite / basalt
        baseR = 84 + hTone * 22;
        baseG = 87 + hTone * 22;
        baseB = 90 + hTone * 23;
      }

      const faceGrain = (sTex - 0.5) * 30 + (chisel - 0.5) * 14 + graniteSpeck + micaSpeck;
      let r = baseR + faceGrain;
      let g = baseG + faceGrain * 0.98;
      let b = baseB + faceGrain * 0.96;

      // Crustose pale sage & ochre lichen patches dappled on dry weathered stone centers
      const lichenSpot =
        smoothstep(0.65, 0.77, lichenN * 0.72 + sTex * 0.28) *
        smoothstep(0.018, 0.042, edgeDist) *
        (0.55 + 0.45 * (1 - seepN));
      if (lichenSpot > 0.01) {
        const lWarm = smoothstep(0.45, 0.75, mossN);
        const lr = lerp(128, 146, lWarm) + (gFine2 - 0.5) * 16;
        const lg = lerp(140, 138, lWarm) + (gFine2 - 0.5) * 16;
        const lb = lerp(110, 96, lWarm) + (gFine2 - 0.5) * 12;
        r = lerp(r, lr, lichenSpot * 0.76);
        g = lerp(g, lg, lichenSpot * 0.76);
        b = lerp(b, lb, lichenSpot * 0.76);
      }

      // Deep dark mortar/earth shadow inside cut-stone joints
      const jointAO = lerp(0.32, 1.0, stoneBevel);
      r *= jointAO;
      g *= jointAO;
      b *= jointAO;

      // Darken fine interior cracks
      const crackDark = 1 - stoneCrack * 0.52;
      r *= crackDark;
      g *= crackDark;
      b *= crackDark;

      // Post-rain water seepage weeping downward from horizontal joints onto stone faces below
      const jointSeep =
        Math.exp(-dvTop / (course.h * 0.55)) * smoothstep(0.36, 0.78, seepN) * 0.78 +
        smoothstep(0.52, 0.86, seepN) * 0.52;
      const wetness = clamp(jointSeep * (0.65 + 0.35 * (1 - hTone)) + isJoint * 0.45, 0, 1);

      // Wet darkening (wet Kyoto stone drops diffuse reflectance significantly & cools slightly)
      const wetDark = lerp(1.0, 0.48, wetness);
      r *= wetDark;
      g *= wetDark * 1.02;
      b *= wetDark * 1.05;

      // Lush Kyoto velvet moss (koke) thriving in deep joints & spilling over upper damp ledges
      const ledgeMoss = Math.exp(-dvTop / (course.h * 0.28)) * 0.55;
      const creviceMoss = (1 - smoothstep(0.004, 0.026, edgeDist)) * 0.92;
      const mossPotential = Math.max(creviceMoss, ledgeMoss * 0.75, wetness * 0.38);
      const mossMask =
        smoothstep(0.46, 0.72, mossN * 0.64 + mossPotential * 0.56) *
        smoothstep(0.14, 0.45, mossPotential + (mossN - 0.5) * 0.34);

      if (mossMask > 0.01) {
        const mVar = clamp(mossN * 0.6 + gFine2 * 0.4, 0, 1);
        const mr = lerp(32, 62, mVar);
        const mg = lerp(52, 86, mVar);
        const mb = lerp(22, 36, mVar);
        // Slightly darken moss deep inside the recessed joint crevice
        const mShade = lerp(0.62, 1.0, smoothstep(0.002, 0.016, edgeDist));
        r = lerp(r, mr * mShade, mossMask * 0.92);
        g = lerp(g, mg * mShade, mossMask * 0.92);
        b = lerp(b, mb * mShade, mossMask * 0.92);
      }

      aData[o] = clampByte(r);
      aData[o + 1] = clampByte(g);
      aData[o + 2] = clampByte(b);
      aData[o + 3] = 255;

      // Roughness:
      // - Dry chiseled granite: 0.66..0.82
      // - Wet seeped dark stone: glossy 0.22..0.38!
      // - Lichen & velvety Kyoto moss: matte 0.86..0.97
      let rough = lerp(0.74 + (sTex - 0.5) * 0.14, 0.24, wetness * 0.92);
      rough = lerp(rough, 0.88, lichenSpot * 0.80);
      rough = lerp(rough, 0.95, mossMask);
      rough = clamp(rough + isJoint * 0.12, 0.20, 0.98);
      const rbByte = clampByte(rough * 255);
      rData[o] = rbByte;
      rData[o + 1] = rbByte;
      rData[o + 2] = rbByte;
      rData[o + 3] = 255;

      // High-relief height field: deep cut-stone joints, pillowed chiseled faces, moss tufts
      const tilt = normU * hTiltX + normV * hTiltY;
      const stoneHeight =
        lerp(0.14, 0.70 + hDepth, stoneBevel) +
        pillowDome * 0.14 * stoneBevel +
        tilt * stoneBevel +
        (sTex - 0.5) * 0.10 * stoneBevel +
        (chisel - 0.5) * 0.06 * stoneBevel +
        (gFine1 - 0.5) * 0.03 -
        stoneCrack * 0.24 +
        mossMask * (0.09 + (gFine2 - 0.5) * 0.07);
      heightField[idx] = stoneHeight;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, W, H, 3.8);

  return {
    map: makeTexture(albedoCanvas, { isColor: true, repeat: true, anisotropy }),
    roughnessMap: makeTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    normalMap: makeTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// Public Entry Point
// ---------------------------------------------------------------------------

export function createExtraBuildingTextures(renderer) {
  const maxAniso =
    renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function'
      ? Math.min(8, renderer.capabilities.getMaxAnisotropy())
      : 4;

  const corrugatedMetal = generateCorrugatedMetal(maxAniso);
  const namakoWall = generateNamakoWall(maxAniso);
  const shopShutter = generateShopShutter(maxAniso);
  const stoneMasonry = generateStoneMasonry(maxAniso);

  return {
    corrugatedMetal,
    namakoWall,
    shopShutter,
    stoneMasonry,
  };
}
