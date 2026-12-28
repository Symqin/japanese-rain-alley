import * as THREE from 'three';

/**
 * High-craft organic Japanese Male character designer (3 distinct archetypes).
 *
 * Archetypes:
 *  - 'salaryman': tailored mid-thigh commuter overcoat, crisp shirt V-collar,
 *      sculpted necktie & lapels, side-parted business hair, optional glasses,
 *      sculpted rounded leather briefcase in left hand.
 *  - 'casual': modern Tokyo layered zip hoodie / blouson parka with folded back hood,
 *      crew-neck collar & drawstrings, textured layered short hair, sneakers with
 *      contrast soles, ergonomic curved daypack with shoulder straps.
 *  - 'elder': relaxed neighborhood wool coat, cozy knitted neck scarf (muffler) with
 *      draped front tail, silver-grey combed hair or classic Japanese tweed flat cap
 *      (hanchingu), optional reading glasses, curved leather crossbody pouch.
 *
 * Every man carries a curved deep-dome Japanese umbrella (LatheGeometry canopy +
 * radial LineSegments ribs & inner stretchers + curved J-hook handle) attached
 * cleanly to `armR.elbow`.
 *
 * Performance: ~960–1,170 tris per character (< 1200 tris), static same-material
 * sub-parts pre-merged into module-cached indexed BufferGeometries (~21–25 draw calls).
 */

let sharedCache = null;

function buildLatheProfile(points, radialSegs, scaleX = 1, scaleZ = 1) {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, radialSegs);
  if (scaleX !== 1 || scaleZ !== 1) {
    geo.scale(scaleX, 1, scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Merges an array of `{ geo, pos?, rot?, scale? }` into a single indexed BufferGeometry
 * (pure Three.js, zero external util imports) to cut draw calls on articulated characters.
 */
function mergeGeos(parts) {
  const prepared = [];
  let totalVerts = 0;
  let totalIndices = 0;
  const mat4 = new THREE.Matrix4();
  const posV = new THREE.Vector3();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const scaleV = new THREE.Vector3();

  for (const part of parts) {
    const g = part.geo.clone();
    if (part.pos || part.rot || part.scale) {
      posV.set(...(part.pos || [0, 0, 0]));
      euler.set(...(part.rot || [0, 0, 0]));
      quat.setFromEuler(euler);
      scaleV.set(...(part.scale || [1, 1, 1]));
      mat4.compose(posV, quat, scaleV);
      g.applyMatrix4(mat4);
    }
    const pAttr = g.getAttribute('position');
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const nAttr = g.getAttribute('normal');
    const idx = g.getIndex();
    const vCount = pAttr.count;
    const iCount = idx ? idx.count : vCount;
    prepared.push({ g, pAttr, nAttr, idx, vCount, iCount });
    totalVerts += vCount;
    totalIndices += iCount;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices =
    totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;
  for (const { g, pAttr, nAttr, idx, vCount, iCount } of prepared) {
    positions.set(pAttr.array, vOffset * 3);
    normals.set(nAttr.array, vOffset * 3);
    if (idx) {
      for (let i = 0; i < iCount; i++) {
        indices[iOffset + i] = idx.getX(i) + vOffset;
      }
    } else {
      for (let i = 0; i < vCount; i++) {
        indices[iOffset + i] = vOffset + i;
      }
    }
    vOffset += vCount;
    iOffset += iCount;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function createUmbrellaRibGeometry(domePts, radialSegs, domeY, runnerY) {
  const positions = [];
  const segCount = domePts.length - 1;
  const midPt = domePts[Math.min(2, segCount)];

  for (let i = 0; i < radialSegs; i++) {
    const a = (i / radialSegs) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);

    // Curved rib hugging the underside of the dome
    for (let j = 0; j < segCount; j++) {
      const [r0, y0] = domePts[j];
      const [r1, y1] = domePts[j + 1];
      const off = 0.0035;
      positions.push(
        ca * Math.max(0.001, r0 - off), domeY + y0 - off, sa * Math.max(0.001, r0 - off),
        ca * Math.max(0.001, r1 - off), domeY + y1 - off, sa * Math.max(0.001, r1 - off)
      );
    }

    // Inner stretcher strut from shaft runner up to mid-rib
    const strutR = midPt[0] - 0.004;
    const strutY = domeY + midPt[1] - 0.005;
    positions.push(
      ca * 0.012, runnerY, sa * 0.012,
      ca * strutR, strutY, sa * strutR
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

function getSharedResources() {
  if (sharedCache) return sharedCache;

  // --- Sculpted Organic Torso Silhouettes (LatheGeometry, sloped shoulders) ---
  const salarymanBaseTorso = buildLatheProfile(
    [
      [0.154, -0.17],  // inner hem return for fabric thickness
      [0.178, -0.17],  // mid-thigh tailored hem
      [0.162, 0.02],   // hip contour
      [0.150, 0.20],   // tailored waist taper
      [0.172, 0.40],   // structured chest
      [0.192, 0.505],  // broad male shoulders
      [0.130, 0.568],  // sloped trapezius shoulder line
      [0.056, 0.596],  // collar opening
    ],
    8,
    1.06,
    0.76
  );

  const lapelBase = new THREE.CylinderGeometry(0.016, 0.008, 0.18, 4, 1, true);
  lapelBase.scale(1.0, 1.0, 0.35);

  const salarymanTorsoGeo = mergeGeos([
    { geo: salarymanBaseTorso },
    { geo: lapelBase, pos: [-0.044, 0.495, 0.124], rot: [0, -0.18, -0.28] },
    { geo: lapelBase, pos: [0.044, 0.495, 0.124], rot: [0, 0.18, 0.28] },
  ]);
  salarymanBaseTorso.dispose();
  lapelBase.dispose();

  // Young Casual: hip-length zipped hoodie / urban parka blouson + folded back hood
  const casualBaseTorso = buildLatheProfile(
    [
      [0.132, -0.045], // inner hem return
      [0.150, -0.045], // ribbed waist cuff
      [0.164, 0.07],   // relaxed lower blouson
      [0.166, 0.26],   // mid torso
      [0.178, 0.42],   // chest
      [0.190, 0.505],  // sloped athletic shoulders
      [0.128, 0.568],  // smooth shoulder slope
      [0.060, 0.595],  // hood collar base
    ],
    8,
    1.04,
    0.74
  );
  const hoodCowlBase = new THREE.TorusGeometry(0.088, 0.032, 3, 7, Math.PI * 1.25);
  const hoodPocketBase = new THREE.SphereGeometry(0.068, 5, 3);
  hoodPocketBase.scale(1.18, 0.85, 0.52);

  const casualTorsoGeo = mergeGeos([
    { geo: casualBaseTorso },
    { geo: hoodCowlBase, pos: [0, 0.576, -0.012], rot: [Math.PI * 0.46, 0, Math.PI * 0.875] },
    { geo: hoodPocketBase, pos: [0, 0.535, -0.105], rot: [0.25, 0, 0] },
  ]);
  casualBaseTorso.dispose();
  hoodCowlBase.dispose();
  hoodPocketBase.dispose();

  // Elder Local: comfortable neighborhood wool half-coat / blazer
  const elderTorsoGeo = buildLatheProfile(
    [
      [0.144, -0.115], // inner hem return
      [0.168, -0.115], // mid-hip wool coat hem
      [0.170, 0.08],   // gentle relaxed waist
      [0.172, 0.28],   // warm chest/midsection
      [0.178, 0.435],  // upper chest
      [0.184, 0.500],  // gently sloped shoulders
      [0.124, 0.562],  // soft trapezius slope
      [0.056, 0.592],  // collar base
    ],
    8,
    1.03,
    0.76
  );

  // Pelvis trouser fill (prevents any gap under hip-length casual jacket)
  const pelvisFillGeo = new THREE.SphereGeometry(0.135, 6, 3);
  pelvisFillGeo.scale(1.06, 0.65, 0.78);

  // --- Collars, Ties & Scarves (Pre-merged per material) ---
  const collarGeo = new THREE.CylinderGeometry(0.052, 0.066, 0.058, 7, 1, true);
  const shirtBibBase = new THREE.CylinderGeometry(
    0.076,
    0.048,
    0.16,
    4,
    1,
    true,
    -Math.PI * 0.26,
    Math.PI * 0.52
  );
  const salarymanShirtGeo = mergeGeos([
    { geo: collarGeo, pos: [0, 0.602, 0.004] },
    { geo: shirtBibBase, pos: [0, 0.505, 0.056], rot: [0.14, 0, 0] },
  ]);
  shirtBibBase.dispose();

  const drawstringBase = new THREE.CylinderGeometry(0.004, 0.004, 0.12, 3, 1, true);
  const casualShirtGeo = mergeGeos([
    { geo: collarGeo, pos: [0, 0.602, 0.004] },
    { geo: drawstringBase, pos: [-0.028, 0.515, 0.132], rot: [0, 0, -0.08] },
    { geo: drawstringBase, pos: [0.028, 0.515, 0.132], rot: [0, 0, 0.08] },
  ]);
  drawstringBase.dispose();

  const elderCollarGeo = mergeGeos([{ geo: collarGeo, pos: [0, 0.602, 0.004] }]);
  collarGeo.dispose();

  const tieKnotBase = new THREE.SphereGeometry(0.016, 4, 3);
  tieKnotBase.scale(1.0, 1.15, 0.65);
  const tieBladeBase = new THREE.CylinderGeometry(0.009, 0.021, 0.19, 4, 1, true);
  tieBladeBase.scale(1.0, 1.0, 0.32);
  const tieGeo = mergeGeos([
    { geo: tieKnotBase, pos: [0, 0.568, 0.123] },
    { geo: tieBladeBase, pos: [0, 0.468, 0.130], rot: [-0.06, 0, 0] },
  ]);
  tieKnotBase.dispose();
  tieBladeBase.dispose();

  const scarfWrapBase = new THREE.TorusGeometry(0.074, 0.029, 3, 8);
  scarfWrapBase.rotateX(Math.PI * 0.5);
  scarfWrapBase.scale(1.06, 1.0, 1.02);
  const scarfTailBase = new THREE.CapsuleGeometry(0.028, 0.18, 1, 5);
  scarfTailBase.scale(1.15, 1.0, 0.42);
  const scarfGeo = mergeGeos([
    { geo: scarfWrapBase, pos: [0, 0.588, 0.005] },
    { geo: scarfTailBase, pos: [0.032, 0.465, 0.132], rot: [-0.08, 0, -0.09] },
  ]);
  scarfWrapBase.dispose();
  scarfTailBase.dispose();

  // --- Neck & Sculpted Head (Cranium + Jaw + Nose + Ears merged into 1 mesh!) ---
  const neckGeo = new THREE.CylinderGeometry(0.039, 0.047, 0.095, 6, 1, true);

  const craniumBase = buildLatheProfile(
    [
      [0.001, 0.000], // chin tip
      [0.064, 0.036], // jawline
      [0.089, 0.084], // cheeks
      [0.096, 0.134], // temples
      [0.081, 0.182], // upper crown
      [0.001, 0.214], // skull apex
    ],
    8,
    0.95,
    1.06
  );
  const noseBase = new THREE.ConeGeometry(0.013, 0.036, 4, 1, true);
  noseBase.rotateX(Math.PI * 0.42);
  const earBase = new THREE.SphereGeometry(0.019, 4, 3);
  earBase.scale(0.45, 1.15, 0.72);

  const headSkinGeo = mergeGeos([
    { geo: craniumBase },
    { geo: noseBase, pos: [0, 0.082, 0.096] },
    { geo: earBase, pos: [-0.088, 0.098, -0.004] },
    { geo: earBase, pos: [0.088, 0.098, -0.004] },
  ]);
  craniumBase.dispose();
  noseBase.dispose();
  earBase.dispose();

  // --- Hairstyles, Tweed Cap & Eyeglasses (Merged per style) ---
  const hairCrownNeatBase = new THREE.SphereGeometry(0.101, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.56);
  hairCrownNeatBase.scale(0.98, 1.02, 1.08);
  const hairNapeBase = new THREE.CylinderGeometry(
    0.094,
    0.072,
    0.085,
    6,
    1,
    true,
    Math.PI * 0.58,
    Math.PI * 0.84
  );
  const hairFringeNeatBase = new THREE.SphereGeometry(0.040, 5, 3);
  hairFringeNeatBase.scale(1.42, 0.46, 0.68);

  const salarymanHairGeo = mergeGeos([
    { geo: hairCrownNeatBase, pos: [0, 0.118, -0.006], rot: [-0.08, 0, 0] },
    { geo: hairNapeBase, pos: [0, 0.082, -0.014] },
    { geo: hairFringeNeatBase, pos: [0.018, 0.168, 0.072], rot: [0, -0.22, 0] },
  ]);

  const elderHairGeo = mergeGeos([
    { geo: hairCrownNeatBase, pos: [0, 0.120, -0.012], rot: [-0.14, 0, 0] },
    { geo: hairNapeBase, pos: [0, 0.080, -0.014] },
  ]);

  const elderNapeOnlyGeo = mergeGeos([{ geo: hairNapeBase, pos: [0, 0.080, -0.014] }]);

  const hairCrownCasualBase = new THREE.SphereGeometry(0.107, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.60);
  hairCrownCasualBase.scale(1.01, 1.04, 1.10);
  const hairBangsCasualBase = new THREE.SphereGeometry(0.046, 6, 3);
  hairBangsCasualBase.scale(1.52, 0.52, 0.72);

  const casualHairGeo = mergeGeos([
    { geo: hairCrownCasualBase, pos: [0, 0.116, -0.004], rot: [-0.04, 0, 0] },
    { geo: hairNapeBase, pos: [0, 0.078, -0.014] },
    { geo: hairBangsCasualBase, pos: [-0.008, 0.156, 0.082], rot: [0, 0.12, 0] },
  ]);

  hairCrownNeatBase.dispose();
  hairNapeBase.dispose();
  hairFringeNeatBase.dispose();
  hairCrownCasualBase.dispose();
  hairBangsCasualBase.dispose();

  const flatCapCrownBase = new THREE.SphereGeometry(0.107, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.44);
  flatCapCrownBase.scale(1.02, 0.76, 1.16);
  const flatCapBrimBase = new THREE.CylinderGeometry(
    0.095,
    0.102,
    0.012,
    6,
    1,
    false,
    -Math.PI * 0.36,
    Math.PI * 0.72
  );
  const flatCapGeo = mergeGeos([
    { geo: flatCapCrownBase, pos: [0, 0.146, 0.004], rot: [0.06, 0, 0] },
    { geo: flatCapBrimBase, pos: [0, 0.146, 0.042], rot: [0.12, 0, 0] },
  ]);
  flatCapCrownBase.dispose();
  flatCapBrimBase.dispose();

  const glassRimBase = new THREE.TorusGeometry(0.020, 0.0032, 3, 5);
  const glassBridgeBase = new THREE.CylinderGeometry(0.0025, 0.0025, 0.018, 4, 1, true);
  glassBridgeBase.rotateZ(Math.PI * 0.5);
  const glassesGeo = mergeGeos([
    { geo: glassRimBase, pos: [-0.028, 0.102, 0.095], rot: [0, -0.16, 0] },
    { geo: glassRimBase, pos: [0.028, 0.102, 0.095], rot: [0, 0.16, 0] },
    { geo: glassBridgeBase, pos: [0, 0.104, 0.098] },
  ]);
  glassRimBase.dispose();
  glassBridgeBase.dispose();

  // --- Articulated Limbs (Pre-merged joint fill + tapered segment per bone) ---
  const hipCapBase = new THREE.SphereGeometry(0.066, 5, 3);
  const thighBase = new THREE.CylinderGeometry(0.066, 0.050, 0.385, 6, 1, true);
  thighBase.translate(0, -0.1925, 0);
  thighBase.scale(0.96, 1.0, 1.04);
  const thighGeo = mergeGeos([{ geo: hipCapBase }, { geo: thighBase }]);
  hipCapBase.dispose();
  thighBase.dispose();

  const kneeCapBase = new THREE.SphereGeometry(0.049, 5, 3);
  const shinBase = new THREE.CylinderGeometry(0.048, 0.036, 0.38, 6, 1, true);
  shinBase.translate(0, -0.19, 0);
  const shinGeo = mergeGeos([{ geo: kneeCapBase }, { geo: shinBase }]);
  kneeCapBase.dispose();
  shinBase.dispose();

  // Sculpted leather dress shoe (almond profile) & sneaker + midsole
  const dressShoeGeo = new THREE.SphereGeometry(0.054, 6, 4);
  dressShoeGeo.scale(0.76, 0.555, 1.85);

  const sneakerUpperGeo = new THREE.SphereGeometry(0.055, 6, 4);
  sneakerUpperGeo.scale(0.82, 0.58, 1.76);
  const sneakerSoleGeo = new THREE.CylinderGeometry(0.044, 0.045, 0.018, 6, 1, true);
  sneakerSoleGeo.scale(0.98, 1.0, 2.02);

  // Arms: rounded deltoid shoulder + upperArm, elbow + foreArm, cuff, hand
  const shoulderCapBase = new THREE.SphereGeometry(0.059, 5, 4);
  shoulderCapBase.scale(0.96, 1.06, 0.96);
  const upperArmBase = new THREE.CylinderGeometry(0.049, 0.039, 0.275, 6, 1, true);
  upperArmBase.translate(0, -0.1375, 0);
  const upperArmGeo = mergeGeos([{ geo: shoulderCapBase }, { geo: upperArmBase }]);
  shoulderCapBase.dispose();
  upperArmBase.dispose();

  const elbowCapBase = new THREE.SphereGeometry(0.038, 5, 3);
  const foreArmBase = new THREE.CylinderGeometry(0.038, 0.030, 0.252, 6, 1, true);
  foreArmBase.translate(0, -0.126, 0);
  const foreArmGeo = mergeGeos([{ geo: elbowCapBase }, { geo: foreArmBase }]);
  elbowCapBase.dispose();
  foreArmBase.dispose();

  const cuffGeo = new THREE.CylinderGeometry(0.031, 0.029, 0.024, 6, 1, true);
  const handGeo = new THREE.SphereGeometry(0.031, 5, 4);
  handGeo.scale(0.76, 1.15, 1.06);

  // --- Organic Non-Boxy Bags (Pre-merged per material) ---
  // 1) Salaryman rounded commuter leather briefcase + arch handle + brass clasps
  const briefBodyBase = new THREE.CapsuleGeometry(0.042, 0.25, 1, 6);
  briefBodyBase.rotateX(Math.PI * 0.5);
  briefBodyBase.scale(1.0, 2.55, 1.0);
  const briefHandleBase = new THREE.TorusGeometry(0.044, 0.0075, 3, 5, Math.PI);
  briefHandleBase.rotateY(Math.PI * 0.5);
  const briefcaseBodyGeo = mergeGeos([
    { geo: briefBodyBase },
    { geo: briefHandleBase, pos: [0, 0.095, 0] },
  ]);
  briefBodyBase.dispose();
  briefHandleBase.dispose();

  const claspBase = new THREE.SphereGeometry(0.009, 4, 3);
  const briefcaseClaspsGeo = mergeGeos([
    { geo: claspBase, pos: [-0.042, 0.042, -0.075] },
    { geo: claspBase, pos: [-0.042, 0.042, 0.075] },
  ]);
  claspBase.dispose();

  // 2) Casual ergonomic curved daypack / backpack + front zip pocket + shoulder straps
  const packBodyBase = new THREE.CapsuleGeometry(0.112, 0.15, 1, 6);
  packBodyBase.scale(1.08, 1.0, 0.54);
  const packPocketBase = new THREE.SphereGeometry(0.088, 6, 4);
  packPocketBase.scale(1.08, 0.85, 0.42);
  const packStrapBase = new THREE.TorusGeometry(0.115, 0.011, 3, 5, Math.PI * 1.12);
  packStrapBase.rotateY(Math.PI * 0.5);
  packStrapBase.scale(0.85, 1.38, 1.0);
  const backpackGeo = mergeGeos([
    { geo: packBodyBase, pos: [0, 0.305, -0.155] },
    { geo: packPocketBase, pos: [0, 0.250, -0.207] },
    { geo: packStrapBase, pos: [-0.125, 0.373, -0.043] },
    { geo: packStrapBase, pos: [0.125, 0.373, -0.043] },
  ]);
  packBodyBase.dispose();
  packPocketBase.dispose();
  packStrapBase.dispose();

  // 3) Elder compact curved leather crossbody pouch + strap
  const pouchBase = new THREE.CapsuleGeometry(0.045, 0.11, 1, 6);
  pouchBase.rotateX(Math.PI * 0.5);
  pouchBase.scale(0.82, 1.65, 1.0);
  const crossbodyStrapBase = new THREE.TorusGeometry(0.245, 0.008, 3, 8);
  crossbodyStrapBase.scale(0.95, 1.24, 0.64);
  const crossbodyGeo = mergeGeos([
    { geo: pouchBase, pos: [-0.188, 0.03, -0.015], rot: [0, 0, 0.08] },
    { geo: crossbodyStrapBase, pos: [-0.02, 0.305, 0], rot: [0, 0, -0.62] },
  ]);
  pouchBase.dispose();
  crossbodyStrapBase.dispose();

  // --- Curved Deep-Dome Japanese Umbrella (LatheGeometry + LineSegments ribs + J-hook) ---
  // Classic Japanese 8-rib deep dome (konbini biniru-gasa / gentleman umbrella)
  const domeProfile = [
    [0.001, 0.232], // dome apex
    [0.155, 0.214], // upper curve
    [0.320, 0.165], // mid curve (stretcher attachment)
    [0.465, 0.092], // steep rain-shedding shoulder
    [0.568, 0.000], // outer scalloped rim
  ];
  const umbrellaDomeSegs = 8;
  const umbrellaDomeY = 0.815;
  const umbrellaRunnerY = 0.725;
  const umbrellaDomeGeo = buildLatheProfile(domeProfile, umbrellaDomeSegs);
  const umbrellaRibsGeo = createUmbrellaRibGeometry(
    domeProfile,
    umbrellaDomeSegs,
    umbrellaDomeY,
    umbrellaRunnerY
  );

  const shaftBase = new THREE.CylinderGeometry(0.0075, 0.0075, 0.90, 5, 1, true);
  const runnerBase = new THREE.CylinderGeometry(0.014, 0.014, 0.028, 5, 1, true);
  const ferruleBase = new THREE.ConeGeometry(0.0085, 0.078, 5, 1, true);
  const umbrellaMetalGeo = mergeGeos([
    { geo: shaftBase, pos: [0, 0.49, 0] },
    { geo: runnerBase, pos: [0, umbrellaRunnerY, 0] },
    { geo: ferruleBase, pos: [0, umbrellaDomeY + 0.255, 0] },
  ]);
  shaftBase.dispose();
  runnerBase.dispose();
  ferruleBase.dispose();

  const gripBase = new THREE.CylinderGeometry(0.011, 0.011, 0.115, 5, 1, true);
  const jHookBase = new THREE.TorusGeometry(0.039, 0.010, 3, 6, Math.PI);
  jHookBase.rotateY(Math.PI * 0.5);
  jHookBase.rotateX(Math.PI);
  const umbrellaHandleGeo = mergeGeos([
    { geo: gripBase, pos: [0, -0.015, 0] },
    { geo: jHookBase, pos: [0, -0.072, -0.039] },
  ]);
  gripBase.dispose();
  jHookBase.dispose();

  // --- Cached Accent & Fallback Materials ---
  const fallbackMaterials = {
    skinMat: new THREE.MeshStandardMaterial({ color: 0xe6c4a8, roughness: 0.70 }),
    shoeMat: new THREE.MeshStandardMaterial({ color: 0x18191f, roughness: 0.50, metalness: 0.15 }),
    shirtMat: new THREE.MeshStandardMaterial({ color: 0xe2e6ee, roughness: 0.82 }),
    metalMat: new THREE.MeshStandardMaterial({ color: 0x7c8490, roughness: 0.34, metalness: 0.75 }),
    coatMats: [
      new THREE.MeshStandardMaterial({ color: 0x233044, roughness: 0.84 }),
      new THREE.MeshStandardMaterial({ color: 0x24262d, roughness: 0.82 }),
      new THREE.MeshStandardMaterial({ color: 0x3b483d, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x56483c, roughness: 0.86 }),
    ],
    pantsMats: [
      new THREE.MeshStandardMaterial({ color: 0x1c202a, roughness: 0.86 }),
      new THREE.MeshStandardMaterial({ color: 0x2b303a, roughness: 0.86 }),
    ],
    hairMats: [
      new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.72 }),
      new THREE.MeshStandardMaterial({ color: 0x2a1f19, roughness: 0.72 }),
    ],
    bagMats: [
      new THREE.MeshStandardMaterial({ color: 0x281c16, roughness: 0.56, metalness: 0.10 }),
      new THREE.MeshStandardMaterial({ color: 0x4b3b30, roughness: 0.68 }),
    ],
    umbrellaMats: [
      new THREE.MeshStandardMaterial({
        color: 0xdce8f5,
        roughness: 0.16,
        metalness: 0.06,
        transparent: true,
        opacity: 0.54,
        side: THREE.DoubleSide,
      }),
      new THREE.MeshStandardMaterial({
        color: 0x1d2638,
        roughness: 0.44,
        side: THREE.DoubleSide,
      }),
    ],
  };

  const accentMaterials = {
    tieMats: [
      new THREE.MeshStandardMaterial({ color: 0x7a1f28, roughness: 0.58 }), // burgundy silk tie
      new THREE.MeshStandardMaterial({ color: 0x1c3a5e, roughness: 0.58 }), // deep navy tie
      new THREE.MeshStandardMaterial({ color: 0x3d4856, roughness: 0.60 }), // slate-silver tie
    ],
    scarfMats: [
      new THREE.MeshStandardMaterial({ color: 0x7d322c, roughness: 0.92 }), // warm autumn crimson wool
      new THREE.MeshStandardMaterial({ color: 0x8f6b3e, roughness: 0.92 }), // camel-ochre knit
      new THREE.MeshStandardMaterial({ color: 0x384d46, roughness: 0.92 }), // forest wool knit
    ],
    elderHairMat: new THREE.MeshStandardMaterial({ color: 0x8a8d94, roughness: 0.78 }),
    saltPepperHairMat: new THREE.MeshStandardMaterial({ color: 0x4b4e56, roughness: 0.76 }),
    tweedCapMats: [
      new THREE.MeshStandardMaterial({ color: 0x4f463c, roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ color: 0x343a44, roughness: 0.88 }),
    ],
    sneakerSoleMat: new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.78 }),
    glassFrameMat: new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.32, metalness: 0.65 }),
    ribLineMat: new THREE.LineBasicMaterial({
      color: 0x252b34,
      transparent: true,
      opacity: 0.78,
    }),
    handleDarkMat: new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.36, metalness: 0.10 }),
    handleWhiteMat: new THREE.MeshStandardMaterial({ color: 0xdce0e6, roughness: 0.34, metalness: 0.05 }),
    handleWoodMat: new THREE.MeshStandardMaterial({ color: 0x5c361e, roughness: 0.42, metalness: 0.06 }),
  };

  sharedCache = {
    geo: {
      salarymanTorsoGeo,
      casualTorsoGeo,
      elderTorsoGeo,
      pelvisFillGeo,
      salarymanShirtGeo,
      casualShirtGeo,
      elderCollarGeo,
      tieGeo,
      scarfGeo,
      neckGeo,
      headSkinGeo,
      salarymanHairGeo,
      casualHairGeo,
      elderHairGeo,
      elderNapeOnlyGeo,
      flatCapGeo,
      glassesGeo,
      thighGeo,
      shinGeo,
      dressShoeGeo,
      sneakerUpperGeo,
      sneakerSoleGeo,
      upperArmGeo,
      foreArmGeo,
      cuffGeo,
      handGeo,
      briefcaseBodyGeo,
      briefcaseClaspsGeo,
      backpackGeo,
      crossbodyGeo,
      umbrellaDomeGeo,
      umbrellaRibsGeo,
      umbrellaMetalGeo,
      umbrellaHandleGeo,
    },
    umbrellaDomeY,
    fallbackMaterials,
    accentMaterials,
  };

  return sharedCache;
}

function asMatArray(val, fallback) {
  if (Array.isArray(val) && val.length > 0) return val;
  if (val && val.isMaterial) return [val];
  return fallback;
}

function pick(arr, rng) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

/**
 * Creates a sculpted, articulated organic Japanese Man with curved dome umbrella.
 *
 * @param {Object} params
 * @param {Function} [params.rng] - deterministic RNG returning [0, 1)
 * @param {THREE.Material[]} [params.coatMats]
 * @param {THREE.Material[]} [params.pantsMats]
 * @param {THREE.Material} [params.skinMat]
 * @param {THREE.Material} [params.shoeMat]
 * @param {THREE.Material[]} [params.hairMats]
 * @param {THREE.Material[]} [params.bagMats]
 * @param {THREE.Material} [params.shirtMat]
 * @param {THREE.Material[]} [params.umbrellaMats]
 * @param {THREE.Material} [params.metalMat]
 * @param {'salaryman'|'casual'|'elder'} [params.archetype] - optional explicit archetype
 * @returns {{ root: THREE.Group, pelvis: THREE.Group, legL: { hip: THREE.Group, knee: THREE.Group }, legR: { hip: THREE.Group, knee: THREE.Group }, armL: { sh: THREE.Group, elbow: THREE.Group }, armR: { sh: THREE.Group, elbow: THREE.Group }, umbGroup: THREE.Group, head: THREE.Group }}
 */
export function createJapaneseMan({
  rng = Math.random,
  coatMats,
  pantsMats,
  skinMat,
  shoeMat,
  hairMats,
  bagMats,
  shirtMat,
  umbrellaMats,
  metalMat,
  archetype,
} = {}) {
  const { geo, umbrellaDomeY, fallbackMaterials, accentMaterials } = getSharedResources();

  const coats = asMatArray(coatMats, fallbackMaterials.coatMats);
  const pants = asMatArray(pantsMats, fallbackMaterials.pantsMats);
  const hairs = asMatArray(hairMats, fallbackMaterials.hairMats);
  const bags = asMatArray(bagMats, fallbackMaterials.bagMats);
  const umbs = asMatArray(umbrellaMats, fallbackMaterials.umbrellaMats);

  const skin = skinMat || fallbackMaterials.skinMat;
  const shoe = shoeMat || fallbackMaterials.shoeMat;
  const shirt = shirtMat || fallbackMaterials.shirtMat;
  const metal = metalMat || fallbackMaterials.metalMat;

  // Select 1 of 3 distinct Japanese male archetypes
  let kind = archetype;
  if (!kind) {
    const roll = rng();
    kind = roll < 0.40 ? 'salaryman' : roll < 0.74 ? 'casual' : 'elder';
  }

  let coatMat;
  if (kind === 'salaryman') {
    coatMat = coats[Math.floor(rng() * Math.min(2, coats.length))];
  } else if (kind === 'casual') {
    coatMat = coats[Math.floor(rng() * coats.length)];
  } else {
    coatMat = coats[coats.length > 2 ? Math.floor(rng() * (coats.length - 1)) + 1 : 0];
  }
  const pantsMat = pick(pants, rng);
  const bagMat = pick(bags, rng);
  const baseHairMat = pick(hairs, rng);

  const root = new THREE.Group();
  root.name = `japaneseMan_${kind}`;
  root.userData.archetype = kind;

  const heightScale =
    kind === 'salaryman'
      ? 0.99 + rng() * 0.07
      : kind === 'casual'
        ? 0.97 + rng() * 0.08
        : 0.93 + rng() * 0.06;
  root.scale.setScalar(heightScale);

  // Pelvis anchor (livingWorld.js animates pelvis.position.y around 0.80)
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.80;
  root.add(pelvis);

  // =========================================================================
  // 1. SCULPTED TORSO, COLLAR & ARCHETYPE GARMENT DETAILS
  // =========================================================================
  const torsoGeo =
    kind === 'salaryman'
      ? geo.salarymanTorsoGeo
      : kind === 'casual'
        ? geo.casualTorsoGeo
        : geo.elderTorsoGeo;

  const torso = new THREE.Mesh(torsoGeo, coatMat);
  torso.castShadow = true;
  pelvis.add(torso);

  if (kind === 'casual') {
    const hipCore = new THREE.Mesh(geo.pelvisFillGeo, pantsMat);
    hipCore.position.y = -0.015;
    pelvis.add(hipCore);
  }

  const shirtGeo =
    kind === 'salaryman'
      ? geo.salarymanShirtGeo
      : kind === 'casual'
        ? geo.casualShirtGeo
        : geo.elderCollarGeo;
  pelvis.add(new THREE.Mesh(shirtGeo, shirt));

  if (kind === 'salaryman') {
    const tie = new THREE.Mesh(geo.tieGeo, pick(accentMaterials.tieMats, rng));
    pelvis.add(tie);
  } else if (kind === 'elder') {
    const scarf = new THREE.Mesh(geo.scarfGeo, pick(accentMaterials.scarfMats, rng));
    pelvis.add(scarf);
  }

  // =========================================================================
  // 2. NECK, SCULPTED HEAD, FACIAL FEATURES & HAIRSTYLES
  // =========================================================================
  const neck = new THREE.Mesh(geo.neckGeo, skin);
  neck.position.set(0, 0.635, kind === 'elder' ? 0.008 : 0.0);
  pelvis.add(neck);

  // `head` is a dedicated Group so callers can animate head turns/nods cleanly
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.665, kind === 'elder' ? 0.012 : 0.002);
  pelvis.add(head);

  const headSkin = new THREE.Mesh(geo.headSkinGeo, skin);
  headSkin.castShadow = true;
  head.add(headSkin);

  const hairMat =
    kind === 'elder'
      ? rng() < 0.62
        ? accentMaterials.elderHairMat
        : accentMaterials.saltPepperHairMat
      : baseHairMat;

  if (kind === 'salaryman') {
    head.add(new THREE.Mesh(geo.salarymanHairGeo, hairMat));
  } else if (kind === 'casual') {
    head.add(new THREE.Mesh(geo.casualHairGeo, hairMat));
  } else {
    const wearCap = rng() < 0.52;
    if (wearCap) {
      head.add(new THREE.Mesh(geo.elderNapeOnlyGeo, hairMat));
      head.add(new THREE.Mesh(geo.flatCapGeo, pick(accentMaterials.tweedCapMats, rng)));
    } else {
      head.add(new THREE.Mesh(geo.elderHairGeo, hairMat));
    }
  }

  const wearGlasses =
    (kind === 'salaryman' && rng() < 0.48) || (kind === 'elder' && rng() < 0.44);
  if (wearGlasses) {
    head.add(new THREE.Mesh(geo.glassesGeo, accentMaterials.glassFrameMat));
  }

  // =========================================================================
  // 3. ARTICULATED LEGS (Hip -> Thigh -> Knee -> Shin -> Shoe)
  // =========================================================================
  const hipX = 0.090;
  const makeLeg = (sideX) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, 0.0, 0);

    const thigh = new THREE.Mesh(geo.thighGeo, pantsMat);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.385, 0);

    const shin = new THREE.Mesh(geo.shinGeo, pantsMat);
    shin.castShadow = true;
    knee.add(shin);

    if (kind === 'casual') {
      const sneaker = new THREE.Mesh(geo.sneakerUpperGeo, shoe);
      sneaker.position.set(0, -0.380, 0.036);
      knee.add(sneaker);

      const sole = new THREE.Mesh(geo.sneakerSoleGeo, accentMaterials.sneakerSoleMat);
      sole.position.set(0, -0.406, 0.036);
      knee.add(sole);
    } else {
      const dressShoe = new THREE.Mesh(geo.dressShoeGeo, shoe);
      dressShoe.position.set(0, -0.385, 0.038);
      knee.add(dressShoe);
    }

    hip.add(knee);
    pelvis.add(hip);
    return { hip, knee };
  };

  const legL = makeLeg(-hipX);
  const legR = makeLeg(hipX);

  // =========================================================================
  // 4. ARTICULATED ARMS (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
  // =========================================================================
  const shX = kind === 'elder' ? 0.194 : 0.204;
  const shY = 0.504;

  const makeArm = (sideX) => {
    const sh = new THREE.Group();
    sh.position.set(sideX, shY, 0);

    const uArm = new THREE.Mesh(geo.upperArmGeo, coatMat);
    uArm.castShadow = true;
    sh.add(uArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.275, 0);

    const fArm = new THREE.Mesh(geo.foreArmGeo, coatMat);
    fArm.castShadow = true;
    elbow.add(fArm);

    if (kind === 'salaryman') {
      const cuff = new THREE.Mesh(geo.cuffGeo, shirt);
      cuff.position.set(0, -0.248, 0);
      elbow.add(cuff);
    }

    const hand = new THREE.Mesh(geo.handGeo, skin);
    hand.position.set(0, -0.268, 0.008);
    elbow.add(hand);

    sh.add(elbow);
    pelvis.add(sh);
    return { sh, elbow };
  };

  const armL = makeArm(-shX);
  const armR = makeArm(shX);

  // =========================================================================
  // 5. ORGANIC BAGS (Briefcase / Ergonomic Backpack / Crossbody Pouch)
  // =========================================================================
  if (kind === 'salaryman') {
    const briefGroup = new THREE.Group();
    briefGroup.position.set(-0.015, -0.375, 0.015);

    const briefBody = new THREE.Mesh(geo.briefcaseBodyGeo, bagMat);
    briefBody.castShadow = true;
    briefGroup.add(briefBody);

    briefGroup.add(new THREE.Mesh(geo.briefcaseClaspsGeo, metal));
    armL.elbow.add(briefGroup);
  } else if (kind === 'casual') {
    const pack = new THREE.Mesh(geo.backpackGeo, bagMat);
    pack.castShadow = true;
    pelvis.add(pack);
  } else if (rng() < 0.72) {
    const crossbody = new THREE.Mesh(geo.crossbodyGeo, bagMat);
    crossbody.castShadow = true;
    pelvis.add(crossbody);
  }

  // =========================================================================
  // 6. CURVED DOME JAPANESE UMBRELLA ATTACHED TO `armR.elbow`
  // =========================================================================
  const umbGroup = new THREE.Group();
  umbGroup.name = 'umbrella';
  umbGroup.position.set(0.004, -0.258, 0.025);
  // Compensates arm lift (armR.sh.rx ≈ -0.32, armR.elbow.rx ≈ -0.58) so dome hovers
  // cleanly over the head with a natural forward rain-shield tilt & slight inward angle
  umbGroup.rotation.set(0.74, 0, 0.13);

  const umbMat =
    kind === 'elder' && umbs.length > 1
      ? umbs[1 + Math.floor(rng() * (umbs.length - 1))]
      : pick(umbs, rng);

  const isClearVinyl = Boolean(umbMat && umbMat.transparent);
  const handleMat =
    kind === 'elder'
      ? accentMaterials.handleWoodMat
      : isClearVinyl
        ? rng() < 0.55
          ? accentMaterials.handleWhiteMat
          : accentMaterials.handleDarkMat
        : accentMaterials.handleDarkMat;

  umbGroup.add(new THREE.Mesh(geo.umbrellaHandleGeo, handleMat));
  umbGroup.add(new THREE.Mesh(geo.umbrellaMetalGeo, metal));

  const dome = new THREE.Mesh(geo.umbrellaDomeGeo, umbMat);
  dome.position.y = umbrellaDomeY;
  dome.castShadow = true;
  umbGroup.add(dome);

  // Crisp radial rib lines + inner stretcher struts (0 triangles, 1 draw call!)
  umbGroup.add(new THREE.LineSegments(geo.umbrellaRibsGeo, accentMaterials.ribLineMat));

  armR.elbow.add(umbGroup);

  return {
    root,
    pelvis,
    legL,
    legR,
    armL,
    armR,
    umbGroup,
    head,
  };
}
