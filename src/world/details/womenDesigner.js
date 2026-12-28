import * as THREE from 'three';

// ============================================================================
// MODULE-LEVEL CACHED GEOMETRIES & HELPERS (Shared across all walkers for 60 FPS)
// ============================================================================

const doubleSidedCache = new WeakMap();
let sharedCache = null;

function getDoubleSidedMat(mat) {
  if (!mat || mat.side === THREE.DoubleSide) return mat;
  let cached = doubleSidedCache.get(mat);
  if (!cached) {
    cached = mat.clone();
    cached.side = THREE.DoubleSide;
    doubleSidedCache.set(mat, cached);
  }
  return cached;
}

function pickFrom(list, fallback, rng) {
  if (Array.isArray(list) && list.length > 0) {
    return list[Math.floor(rng() * list.length) % list.length];
  }
  if (list && typeof list === 'object' && list.isMaterial) {
    return list;
  }
  return fallback;
}

function createLathe(points, segments = 9, phiStart = 0, phiLength = Math.PI * 2) {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, segments, phiStart, phiLength);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a gracefully pleated midi-skirt with alternating sinusoidal radial folds
 * baked into a lightweight mesh so streetlights & rain catch realistic pleat highlights.
 */
function createPleatedSkirtGeometry() {
  const radialSegs = 16; // 8 crisp pleats around the circumference
  const rings = [
    { y: 0.16, r: 0.122, pleat: 0.015 },
    { y: -0.02, r: 0.172, pleat: 0.045 },
    { y: -0.42, r: 0.242, pleat: 0.075 },
  ];

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy < rings.length; iy++) {
    const ring = rings[iy];
    const v = iy / (rings.length - 1);
    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const phi = u * Math.PI * 2;
      const fold = (ix % 2 === 0 ? 1 : -1) * ring.pleat;
      const r = ring.r * (1 + fold);
      const x = Math.sin(phi) * r * 1.02;
      const z = Math.cos(phi) * r * 0.80;
      positions.push(x, ring.y, z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let iy = 0; iy < rings.length - 1; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds curved dome umbrella geometry + matching 0-triangle radial rib & stretcher lines.
 */
function createUmbrellaGeometries() {
  const panels = 12;
  const profile = [
    [0.0, 0.235],
    [0.175, 0.212],
    [0.345, 0.156],
    [0.482, 0.078],
    [0.555, -0.01],
  ];

  const domeGeo = createLathe(profile, panels);

  // Radial rib arcs hugging the underside of the dome + 6 diagonal stretcher struts
  const ribVerts = [];
  const runnerY = -0.06;
  for (let p = 0; p < panels; p++) {
    const phi = (p / panels) * Math.PI * 2;
    const sx = Math.sin(phi);
    const cz = Math.cos(phi);

    for (let k = 0; k < profile.length - 1; k++) {
      const [r0, y0] = profile[k];
      const [r1, y1] = profile[k + 1];
      ribVerts.push(
        sx * r0 * 0.985, y0 - 0.005, cz * r0 * 0.985,
        sx * r1 * 0.985, y1 - 0.005, cz * r1 * 0.985
      );
    }

    if (p % 2 === 0) {
      const [rm, ym] = profile[2];
      ribVerts.push(
        0, runnerY, 0,
        sx * rm * 0.98, ym - 0.006, cz * rm * 0.98
      );
    }
  }
  const ribsGeo = new THREE.BufferGeometry();
  ribsGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribVerts, 3));

  const shaftGeo = new THREE.CylinderGeometry(0.0075, 0.0075, 1.12, 5, 1, true);
  const runnerGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.036, 6, 1, true);
  const ferruleGeo = new THREE.CylinderGeometry(0.0035, 0.0105, 0.075, 5, 1, true);

  // Iconic curved J-hook umbrella handle
  const jHookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.055, 0),
    new THREE.Vector3(0, -0.045, 0),
    new THREE.Vector3(0, -0.095, -0.022),
    new THREE.Vector3(0, -0.098, -0.068),
    new THREE.Vector3(0, -0.052, -0.078),
  ]);
  const jHookGeo = new THREE.TubeGeometry(jHookCurve, 7, 0.0115, 4, false);

  return { domeGeo, ribsGeo, shaftGeo, runnerGeo, ferruleGeo, jHookGeo };
}

function getSharedCache() {
  if (sharedCache) return sharedCache;

  // --- Organic Head & Neck ---
  const neckGeo = new THREE.CylinderGeometry(0.035, 0.042, 0.088, 6, 1, true);
  // Sculpted feminine head profile with delicate chin/jawline & rounded cranium
  const headGeo = createLathe(
    [
      [0.0, -0.092],
      [0.046, -0.078],
      [0.082, -0.032],
      [0.092, 0.022],
      [0.078, 0.076],
      [0.0, 0.102],
    ],
    8
  );
  headGeo.scale(0.90, 1.0, 0.96);

  // --- Hairstyles (all in head local space; +Z is face) ---
  const hairCrownGeo = new THREE.SphereGeometry(0.098, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.62);
  hairCrownGeo.scale(0.95, 1.04, 1.02);

  // Soft curved forehead fringe bangs (centered around +Z, phi = 0)
  const hairBangsGeo = createLathe(
    [
      [0.096, 0.016],
      [0.099, 0.052],
      [0.086, 0.082],
    ],
    5,
    -Math.PI * 0.28,
    Math.PI * 0.56
  );

  // Style 0: Sleek Japanese Bob Cut (curving inward softly at chin/jaw)
  const hairBobGeo = createLathe(
    [
      [0.090, -0.118],
      [0.106, -0.045],
      [0.100, 0.028],
    ],
    8,
    Math.PI * 0.27,
    Math.PI * 1.46
  );

  // Style 1: Long Flowing Back & Side Hair Curtain
  const hairLongGeo = createLathe(
    [
      [0.104, -0.31],
      [0.124, -0.20],
      [0.116, -0.075],
      [0.100, 0.025],
    ],
    8,
    Math.PI * 0.34,
    Math.PI * 1.32
  );

  // Style 2a: Sleek Flowing Ponytail + Hair Tie
  const hairPonytailGeo = createLathe(
    [
      [0.008, -0.24],
      [0.038, -0.155],
      [0.045, -0.065],
      [0.022, 0.0],
    ],
    6
  );
  const hairTieGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.018, 6, 1, true);

  // Style 2b: Elegant Chignon Bun + Hairpin
  const hairBunGeo = new THREE.SphereGeometry(0.054, 6, 5);
  hairBunGeo.scale(1.12, 0.90, 0.86);
  const hairPinGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.135, 4, 1, true);

  // --- Articulated Limbs ---
  const thighGeo = new THREE.CylinderGeometry(0.058, 0.043, 0.39, 6, 1, true);
  thighGeo.translate(0, -0.195, 0);

  // Sculpted feminine calf tapering to a slim ankle
  const shinGeo = createLathe(
    [
      [0.025, -0.375],
      [0.031, -0.27],
      [0.045, -0.12],
      [0.043, 0.015],
    ],
    7
  );

  // Sleek low-heel commuter pump / loafer
  const shoeVampGeo = new THREE.SphereGeometry(0.043, 6, 4);
  shoeVampGeo.scale(0.84, 0.56, 1.88);
  const shoeHeelGeo = new THREE.CylinderGeometry(0.014, 0.011, 0.034, 5, 1, true);

  // Chic ankle boot shaft (layered over lower shin)
  const bootShaftGeo = new THREE.CylinderGeometry(0.035, 0.031, 0.115, 6, 1, true);

  // Slender sculpted arms
  const shoulderCapGeo = new THREE.SphereGeometry(0.048, 5, 4);
  const upperArmGeo = new THREE.CylinderGeometry(0.041, 0.033, 0.265, 6, 1, true);
  upperArmGeo.translate(0, -0.13, 0);
  const foreArmGeo = new THREE.CylinderGeometry(0.033, 0.027, 0.235, 6, 1, true);
  foreArmGeo.translate(0, -0.115, 0);
  const cuffGeo = new THREE.CylinderGeometry(0.030, 0.033, 0.032, 6, 1, true);
  const handGeo = new THREE.SphereGeometry(0.028, 5, 4);
  handGeo.scale(0.84, 1.12, 0.94);

  // --- Archetype 0: Belted Trench Coat Commuter ---
  const trenchCoatGeo = createLathe(
    [
      [0.215, -0.41], // subtle inward hem fold
      [0.246, -0.43], // graceful flared A-line trench hem
      [0.210, -0.21],
      [0.168, -0.01], // gentle hip curve
      [0.118, 0.175], // slim belted waist
      [0.146, 0.345], // soft bust contour
      [0.148, 0.455], // softer female shoulders
      [0.048, 0.555], // neckline
    ],
    9
  );
  trenchCoatGeo.scale(1.0, 1.0, 0.72);

  // Trench storm capelet / shoulder yoke
  const trenchYokeGeo = createLathe(
    [
      [0.158, 0.385],
      [0.142, 0.48],
      [0.056, 0.55],
    ],
    9
  );
  trenchYokeGeo.scale(1.02, 1.0, 0.76);

  // Cinched waist belt + trailing belt tie + buckle
  const trenchBeltGeo = createLathe(
    [
      [0.124, 0.155],
      [0.128, 0.175],
      [0.124, 0.195],
    ],
    9
  );
  trenchBeltGeo.scale(1.01, 1.0, 0.74);
  const beltSashGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.20, 4, 1, true);
  const beltBuckleGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.012, 4);

  // --- Archetype 1: Pleated Midi-Skirt & Cardigan ---
  const cardiganTorsoGeo = createLathe(
    [
      [0.130, 0.13], // neat cropped cardigan waist hem
      [0.116, 0.21], // slim waist
      [0.145, 0.35], // soft bust
      [0.146, 0.455], // soft shoulders
      [0.050, 0.555], // neckline
    ],
    9
  );
  cardiganTorsoGeo.scale(1.0, 1.0, 0.71);

  const pleatedSkirtGeo = createPleatedSkirtGeometry();
  const skirtWaistbandGeo = createLathe(
    [
      [0.125, 0.145],
      [0.125, 0.175],
    ],
    10
  );
  skirtWaistbandGeo.scale(1.02, 1.0, 0.78);

  // --- Archetype 2: Modern Casual Long Coat with Scarf ---
  const longCoatGeo = createLathe(
    [
      [0.196, -0.45], // subtle inward hem
      [0.218, -0.47], // tailored chic long coat hem
      [0.205, -0.22],
      [0.174, 0.02],
      [0.142, 0.21], // relaxed modern waist drape
      [0.154, 0.445], // soft dropped shoulder cocoon
      [0.052, 0.555],
    ],
    9
  );
  longCoatGeo.scale(1.01, 1.0, 0.74);

  // Cozy knit wrapped scarf + draped front tail
  const scarfWrapGeo = new THREE.TorusGeometry(0.072, 0.032, 5, 8);
  const scarfTailGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.24, 5, 1, true);
  scarfTailGeo.scale(1.0, 1.0, 0.36);

  // Shared inner blouse collar & subtle coat lapel V-accent
  const collarGeo = new THREE.CylinderGeometry(0.050, 0.064, 0.048, 7, 1, true);
  const lapelGeo = new THREE.PlaneGeometry(0.046, 0.145);

  // --- Handbags (Organic Tapered Tote & Crossbody Saddle Bag) ---
  const toteBodyGeo = createLathe(
    [
      [0.0, -0.105],
      [0.088, -0.105],
      [0.106, 0.105],
      [0.0, 0.105],
    ],
    8
  );
  toteBodyGeo.scale(0.50, 1.0, 1.15);

  const toteStrapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.13, 0.06),
    new THREE.Vector3(-0.17, 0.32, 0.05),
    new THREE.Vector3(-0.125, 0.50, 0.0),
    new THREE.Vector3(-0.17, 0.32, -0.08),
    new THREE.Vector3(-0.18, 0.13, -0.09),
  ]);
  const toteStrapGeo = new THREE.TubeGeometry(toteStrapCurve, 6, 0.0075, 4, false);

  const crossbodyBodyGeo = new THREE.SphereGeometry(0.082, 6, 4);
  crossbodyBodyGeo.scale(0.52, 0.92, 1.24);
  const crossbodyClaspGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.010, 4);
  const crossbodyStrapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.185, 0.09, 0.01),
    new THREE.Vector3(-0.075, 0.24, 0.122),
    new THREE.Vector3(0.085, 0.45, 0.095),
    new THREE.Vector3(0.115, 0.50, -0.03),
    new THREE.Vector3(-0.025, 0.28, -0.118),
    new THREE.Vector3(-0.185, 0.09, -0.03),
  ]);
  const crossbodyStrapGeo = new THREE.TubeGeometry(crossbodyStrapCurve, 8, 0.0065, 3, false);

  // --- Curved Dome Umbrella ---
  const umbrella = createUmbrellaGeometries();

  // --- Shared Subtle Accent Materials (Created once) ---
  const ribLineMat = new THREE.LineBasicMaterial({
    color: 0x3b434f,
    transparent: true,
    opacity: 0.72,
  });
  const vinylHandleMat = new THREE.MeshStandardMaterial({
    color: 0xeaeef2,
    roughness: 0.32,
    metalness: 0.05,
  });
  const scarfMats = [
    new THREE.MeshStandardMaterial({ color: 0xdfd3c2, roughness: 0.90 }), // warm oatmeal knit
    new THREE.MeshStandardMaterial({ color: 0x8f424c, roughness: 0.90 }), // muted wine rose
    new THREE.MeshStandardMaterial({ color: 0xb68a54, roughness: 0.90 }), // autumn camel
    new THREE.MeshStandardMaterial({ color: 0x354b47, roughness: 0.90 }), // pine teal
  ];

  // Fallback defaults in case caller omits optional materials
  const fallbacks = {
    coatMat: new THREE.MeshStandardMaterial({ color: 0xbfa78a, roughness: 0.82 }),
    skirtMat: new THREE.MeshStandardMaterial({ color: 0x242a3a, roughness: 0.84, side: THREE.DoubleSide }),
    skinMat: new THREE.MeshStandardMaterial({ color: 0xe6c4a8, roughness: 0.70 }),
    shoeMat: new THREE.MeshStandardMaterial({ color: 0x18191f, roughness: 0.52, metalness: 0.15 }),
    hairMat: new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.72 }),
    bagMat: new THREE.MeshStandardMaterial({ color: 0x7b5234, roughness: 0.62 }),
    shirtMat: new THREE.MeshStandardMaterial({ color: 0xdfe4ec, roughness: 0.82 }),
    umbrellaMat: new THREE.MeshStandardMaterial({
      color: 0xdce8f5,
      roughness: 0.16,
      metalness: 0.06,
      transparent: true,
      opacity: 0.54,
      side: THREE.DoubleSide,
    }),
    metalMat: new THREE.MeshStandardMaterial({ color: 0x78808a, roughness: 0.36, metalness: 0.72 }),
  };

  sharedCache = {
    neckGeo,
    headGeo,
    hairCrownGeo,
    hairBangsGeo,
    hairBobGeo,
    hairLongGeo,
    hairPonytailGeo,
    hairTieGeo,
    hairBunGeo,
    hairPinGeo,
    thighGeo,
    shinGeo,
    shoeVampGeo,
    shoeHeelGeo,
    bootShaftGeo,
    shoulderCapGeo,
    upperArmGeo,
    foreArmGeo,
    cuffGeo,
    handGeo,
    trenchCoatGeo,
    trenchYokeGeo,
    trenchBeltGeo,
    beltSashGeo,
    beltBuckleGeo,
    cardiganTorsoGeo,
    pleatedSkirtGeo,
    skirtWaistbandGeo,
    longCoatGeo,
    scarfWrapGeo,
    scarfTailGeo,
    collarGeo,
    lapelGeo,
    toteBodyGeo,
    toteStrapGeo,
    crossbodyBodyGeo,
    crossbodyClaspGeo,
    crossbodyStrapGeo,
    umbrella,
    ribLineMat,
    vinylHandleMat,
    scarfMats,
    fallbacks,
  };

  return sharedCache;
}

/**
 * Creates a gracefully proportioned, articulated Japanese woman pedestrian (< 1200 tris)
 * with 3 distinct fashion archetypes, 3 sculpted hairstyles, organic handbags,
 * and a curved-dome Japanese umbrella attached cleanly to the right hand (`armR.elbow`).
 *
 * Archetypes:
 *   0 — Belted trench coat commuter (flared trench, storm yoke, cinched belt, shoulder tote, heels)
 *   1 — Pleated midi-skirt & cardigan (cropped knit cardigan, 8-pleat midi-skirt, crossbody bag, loafers)
 *   2 — Modern casual long coat with scarf (cocoon wool long coat, wrapped knit scarf, shoulder tote, ankle boots)
 *
 * Hairstyles:
 *   0 — Sleek Japanese bob cut
 *   1 — Long flowing back hair
 *   2 — Sleek ponytail or elegant chignon bun with hairpin
 *
 * @param {object} opts
 * @returns {{ root: THREE.Group, pelvis: THREE.Group, legL: { hip: THREE.Group, knee: THREE.Group }, legR: { hip: THREE.Group, knee: THREE.Group }, armL: { sh: THREE.Group, elbow: THREE.Group }, armR: { sh: THREE.Group, elbow: THREE.Group }, umbGroup: THREE.Group, head: THREE.Group }}
 */
export function createJapaneseWoman({
  rng = Math.random,
  coatMats,
  skirtMats,
  skinMat,
  shoeMat,
  hairMats,
  bagMats,
  shirtMat,
  umbrellaMats,
  metalMat,
  archetype: forcedArchetype,
} = {}) {
  const c = getSharedCache();

  const coatMat = pickFrom(coatMats, c.fallbacks.coatMat, rng);
  const skirtMat = getDoubleSidedMat(pickFrom(skirtMats, c.fallbacks.skirtMat, rng));
  const resolvedSkinMat = skinMat || c.fallbacks.skinMat;
  const resolvedShoeMat = shoeMat || c.fallbacks.shoeMat;
  const hairMat = pickFrom(hairMats, c.fallbacks.hairMat, rng);
  const hairDoubleMat = getDoubleSidedMat(hairMat);
  const bagMat = pickFrom(bagMats, c.fallbacks.bagMat, rng);
  const resolvedShirtMat = shirtMat || c.fallbacks.shirtMat;
  const umbMat = getDoubleSidedMat(pickFrom(umbrellaMats, c.fallbacks.umbrellaMat, rng));
  const resolvedMetalMat = metalMat || c.fallbacks.metalMat;

  // Choose archetype (0: trench, 1: cardigan+pleated skirt, 2: long coat+scarf) & hairstyle (0: bob, 1: long, 2: ponytail/bun)
  const archetype =
    typeof forcedArchetype === 'number'
      ? ((forcedArchetype % 3) + 3) % 3
      : Math.floor(rng() * 3) % 3;
  const hairStyle = Math.floor(rng() * 3) % 3;
  const useBun = hairStyle === 2 && rng() < 0.45;
  const useBoots = archetype === 2 || (archetype === 0 && rng() < 0.35);

  const root = new THREE.Group();
  root.name = 'japaneseWoman';
  const scale = 0.90 + rng() * 0.075;
  root.scale.setScalar(scale);

  // Pelvis anchor at y = 0.80 to match livingWorld.js gait bobbing
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.80;
  root.add(pelvis);

  // =========================================================================
  // 1. OUTFIT SILHOUETTE (3 Distinct Japanese Female Archetypes)
  // =========================================================================
  const coatDoubleMat = getDoubleSidedMat(coatMat);

  if (archetype === 0) {
    // --- Archetype 0: Belted Trench Coat Commuter ---
    const trench = new THREE.Mesh(c.trenchCoatGeo, coatDoubleMat);
    trench.castShadow = true;
    pelvis.add(trench);

    const yoke = new THREE.Mesh(c.trenchYokeGeo, coatMat);
    pelvis.add(yoke);

    const belt = new THREE.Mesh(c.trenchBeltGeo, coatMat);
    pelvis.add(belt);

    const buckle = new THREE.Mesh(c.beltBuckleGeo, resolvedMetalMat);
    buckle.rotation.x = Math.PI * 0.5;
    buckle.position.set(0, 0.175, 0.095);
    pelvis.add(buckle);

    const sash = new THREE.Mesh(c.beltSashGeo, coatMat);
    sash.position.set(-0.068, 0.085, 0.088);
    sash.rotation.set(-0.14, 0, -0.18);
    pelvis.add(sash);

    const collar = new THREE.Mesh(c.collarGeo, resolvedShirtMat);
    collar.position.y = 0.555;
    pelvis.add(collar);

    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(c.lapelGeo, coatDoubleMat);
      lapel.position.set(side * 0.042, 0.455, 0.098);
      lapel.rotation.set(-0.14, side * 0.24, side * -0.22);
      pelvis.add(lapel);
    }
  } else if (archetype === 1) {
    // --- Archetype 1: Pleated Midi-Skirt & Cardigan ---
    const cardigan = new THREE.Mesh(c.cardiganTorsoGeo, coatMat);
    cardigan.castShadow = true;
    pelvis.add(cardigan);

    const skirt = new THREE.Mesh(c.pleatedSkirtGeo, skirtMat);
    skirt.castShadow = true;
    pelvis.add(skirt);

    const waistband = new THREE.Mesh(c.skirtWaistbandGeo, skirtMat);
    pelvis.add(waistband);

    const blouseCollar = new THREE.Mesh(c.collarGeo, resolvedShirtMat);
    blouseCollar.position.y = 0.555;
    pelvis.add(blouseCollar);
  } else {
    // --- Archetype 2: Modern Casual Long Coat with Scarf ---
    const longCoat = new THREE.Mesh(c.longCoatGeo, coatDoubleMat);
    longCoat.castShadow = true;
    pelvis.add(longCoat);

    const collar = new THREE.Mesh(c.collarGeo, resolvedShirtMat);
    collar.position.y = 0.552;
    pelvis.add(collar);

    const scarfMat = c.scarfMats[Math.floor(rng() * c.scarfMats.length) % c.scarfMats.length];
    const scarfWrap = new THREE.Mesh(c.scarfWrapGeo, scarfMat);
    scarfWrap.rotation.x = Math.PI * 0.5 + 0.14;
    scarfWrap.position.set(0, 0.535, 0.015);
    pelvis.add(scarfWrap);

    const scarfTail = new THREE.Mesh(c.scarfTailGeo, scarfMat);
    scarfTail.position.set(-0.048, 0.395, 0.114);
    scarfTail.rotation.set(-0.10, 0.12, -0.14);
    pelvis.add(scarfTail);
  }

  // =========================================================================
  // 2. NECK, SCULPTED HEAD & 3 HAIRSTYLES (All parented to `head` group)
  // =========================================================================
  const neck = new THREE.Mesh(c.neckGeo, resolvedSkinMat);
  neck.position.set(0, 0.585, 0.004);
  pelvis.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.695, 0.006);
  pelvis.add(head);

  const headMesh = new THREE.Mesh(c.headGeo, resolvedSkinMat);
  headMesh.castShadow = true;
  head.add(headMesh);

  const crown = new THREE.Mesh(c.hairCrownGeo, hairMat);
  crown.position.set(0, 0.008, -0.008);
  head.add(crown);

  const bangs = new THREE.Mesh(c.hairBangsGeo, hairDoubleMat);
  bangs.position.set(0, 0.008, 0.004);
  head.add(bangs);

  if (hairStyle === 0) {
    // Sleek Japanese Bob Cut
    const bob = new THREE.Mesh(c.hairBobGeo, hairDoubleMat);
    bob.position.set(0, 0.0, -0.006);
    head.add(bob);
  } else if (hairStyle === 1) {
    // Long Flowing Back Hair
    const longHair = new THREE.Mesh(c.hairLongGeo, hairDoubleMat);
    longHair.position.set(0, 0.0, -0.016);
    longHair.rotation.x = 0.14; // sweeps cleanly behind shoulders & coat back
    head.add(longHair);
  } else if (useBun) {
    // Elegant Low/Mid Chignon Bun with decorative hairpin
    const bun = new THREE.Mesh(c.hairBunGeo, hairMat);
    bun.position.set(0, -0.006, -0.112);
    head.add(bun);

    const tie = new THREE.Mesh(c.hairTieGeo, resolvedMetalMat);
    tie.rotation.x = Math.PI * 0.5;
    tie.position.set(0, -0.004, -0.095);
    head.add(tie);

    const pin = new THREE.Mesh(c.hairPinGeo, resolvedMetalMat);
    pin.position.set(0, -0.005, -0.118);
    pin.rotation.set(0.12, 0.15, 0.88);
    head.add(pin);
  } else {
    // Sleek High/Mid Ponytail with ribbon band
    const tie = new THREE.Mesh(c.hairTieGeo, bagMat);
    tie.rotation.x = Math.PI * 0.5;
    tie.position.set(0, 0.014, -0.098);
    head.add(tie);

    const pony = new THREE.Mesh(c.hairPonytailGeo, hairMat);
    pony.position.set(0, 0.012, -0.104);
    pony.rotation.x = 0.42;
    head.add(pony);
  }

  // =========================================================================
  // 3. HANDBAG (Shoulder Tote or Crossbody Saddle Bag on left hip)
  // =========================================================================
  if (archetype === 1) {
    // Chic Crossbody Handbag with diagonal chest strap
    const purse = new THREE.Mesh(c.crossbodyBodyGeo, bagMat);
    purse.position.set(-0.188, 0.015, 0.005);
    purse.rotation.z = -0.08;
    pelvis.add(purse);

    const clasp = new THREE.Mesh(c.crossbodyClaspGeo, resolvedMetalMat);
    clasp.rotation.z = Math.PI * 0.5;
    clasp.position.set(-0.232, 0.025, 0.012);
    pelvis.add(clasp);

    const strap = new THREE.Mesh(c.crossbodyStrapGeo, bagMat);
    pelvis.add(strap);
  } else {
    // Structured Shoulder Tote Handbag on left shoulder/hip
    const tote = new THREE.Mesh(c.toteBodyGeo, bagMat);
    tote.position.set(-0.186, 0.025, -0.015);
    tote.rotation.z = -0.07;
    pelvis.add(tote);

    const strap = new THREE.Mesh(c.toteStrapGeo, bagMat);
    pelvis.add(strap);
  }

  // =========================================================================
  // 4. ARTICULATED LEGS (Hip -> Thigh -> Knee -> Sculpted Shin -> Shoe/Boot)
  // =========================================================================
  const thighMat = archetype === 1 ? skirtMat : coatMat;
  const hipX = 0.068;

  const makeLeg = (sideX) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, 0.0, 0);

    const thigh = new THREE.Mesh(c.thighGeo, thighMat);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.39, 0);

    const shin = new THREE.Mesh(c.shinGeo, resolvedSkinMat);
    shin.castShadow = true;
    knee.add(shin);

    if (useBoots) {
      const bootShaft = new THREE.Mesh(c.bootShaftGeo, resolvedShoeMat);
      bootShaft.position.set(0, -0.325, 0);
      knee.add(bootShaft);
    }

    const vamp = new THREE.Mesh(c.shoeVampGeo, resolvedShoeMat);
    vamp.position.set(0, -0.386, 0.036);
    knee.add(vamp);

    const heel = new THREE.Mesh(c.shoeHeelGeo, resolvedShoeMat);
    heel.position.set(0, -0.393, -0.024);
    knee.add(heel);

    hip.add(knee);
    pelvis.add(hip);
    return { hip, knee };
  };

  const legL = makeLeg(-hipX);
  const legR = makeLeg(hipX);

  // =========================================================================
  // 5. ARTICULATED ARMS (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
  // =========================================================================
  const shX = 0.156;
  const shY = 0.465;

  const makeArm = (sideX) => {
    const sh = new THREE.Group();
    sh.position.set(sideX, shY, 0);

    const cap = new THREE.Mesh(c.shoulderCapGeo, coatMat);
    sh.add(cap);

    const uArm = new THREE.Mesh(c.upperArmGeo, coatMat);
    uArm.castShadow = true;
    sh.add(uArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.255, 0);

    const fArm = new THREE.Mesh(c.foreArmGeo, coatMat);
    fArm.castShadow = true;
    elbow.add(fArm);

    const cuff = new THREE.Mesh(c.cuffGeo, coatMat);
    cuff.position.set(0, -0.212, 0);
    elbow.add(cuff);

    const hand = new THREE.Mesh(c.handGeo, resolvedSkinMat);
    hand.position.set(0, -0.24, 0);
    elbow.add(hand);

    sh.add(elbow);
    pelvis.add(sh);
    return { sh, elbow };
  };

  const armL = makeArm(-shX);
  const armR = makeArm(shX);

  // =========================================================================
  // 6. CURVED DOME JAPANESE UMBRELLA (Attached cleanly to right hand `armR.elbow`)
  // =========================================================================
  const umbGroup = new THREE.Group();
  umbGroup.name = 'umbrella';
  umbGroup.position.set(0, -0.24, 0.025);
  // Compensates armR lift (-0.32 shoulder, -0.58 elbow) so umbrella stands gracefully upright
  // and tilts slightly inward over her head & hair
  umbGroup.rotation.set(0.86, 0, 0.14);

  const shaft = new THREE.Mesh(c.umbrella.shaftGeo, resolvedMetalMat);
  shaft.position.y = 0.55;
  umbGroup.add(shaft);

  const runner = new THREE.Mesh(c.umbrella.runnerGeo, resolvedMetalMat);
  runner.position.y = 0.84;
  umbGroup.add(runner);

  const ferrule = new THREE.Mesh(c.umbrella.ferruleGeo, resolvedMetalMat);
  ferrule.position.y = 1.155;
  umbGroup.add(ferrule);

  const handleMat = umbMat.transparent ? c.vinylHandleMat : resolvedShoeMat;
  const jHook = new THREE.Mesh(c.umbrella.jHookGeo, handleMat);
  umbGroup.add(jHook);

  const dome = new THREE.Mesh(c.umbrella.domeGeo, umbMat);
  dome.position.y = 0.90;
  dome.castShadow = true;
  umbGroup.add(dome);

  const ribs = new THREE.LineSegments(c.umbrella.ribsGeo, c.ribLineMat);
  ribs.position.y = 0.90;
  umbGroup.add(ribs);

  armR.elbow.add(umbGroup);

  return { root, pelvis, legL, legR, armL, armR, umbGroup, head };
}
