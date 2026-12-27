import * as THREE from 'three';
import {
  getRoadFrame,
  roadToWorld,
  FENCE_OFFSET,
  createRng,
} from '../roadPath.js';

/**
 * Build an authentic weathered Japanese outdoor AC condenser unit (shitsugaiki)
 * resting on twin concrete blocks (grounded strictly at y = 0), with recessed
 * circular fan grille, fan blades, rust weathering, and insulated refrigerant piping.
 */
function buildOutdoorAcUnit(materials, rng) {
  const g = new THREE.Group();

  // Twin concrete mounting blocks (y = 0 to 0.10)
  for (const bx of [-0.26, 0.26]) {
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.10, 0.32),
      materials.concrete
    );
    block.position.set(bx, 0.05, 0);
    block.castShadow = true;
    block.receiveShadow = true;
    g.add(block);
  }

  // Main sheet-metal housing (0.76m W x 0.55m H x 0.28m D)
  const bodyW = 0.76;
  const bodyH = 0.55;
  const bodyD = 0.28;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW, bodyH, bodyD),
    materials.acMetal
  );
  body.position.set(0, 0.10 + bodyH * 0.5, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Top overhanging metal lid
  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW + 0.025, 0.028, bodyD + 0.025),
    materials.acMetal
  );
  lid.position.set(0, 0.10 + bodyH + 0.01, 0);
  g.add(lid);

  // Dark recessed circular fan housing on front (+Z face)
  const fanX = -0.10;
  const fanY = 0.10 + bodyH * 0.50;
  const fanZ = bodyD * 0.5 + 0.004;

  const fanCavity = new THREE.Mesh(
    new THREE.CircleGeometry(0.20, 12),
    materials.darkRecess
  );
  fanCavity.position.set(fanX, fanY, fanZ);
  g.add(fanCavity);

  // Concentric wire fan grille rings + crossbars
  for (const r of [0.065, 0.13, 0.20]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.0045, 4, 12),
      materials.darkMetal
    );
    ring.position.set(fanX, fanY, fanZ + 0.008);
    g.add(ring);
  }
  for (let a = 0; a < 4; a++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.40, 0.006, 0.006),
      materials.darkMetal
    );
    spoke.position.set(fanX, fanY, fanZ + 0.009);
    spoke.rotation.z = (a * Math.PI) / 4;
    g.add(spoke);
  }

  // Right side control panel louver & valve box
  const valveBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.20, 0.14),
    materials.darkMetal
  );
  valveBox.position.set(bodyW * 0.5 + 0.02, 0.25, -0.02);
  g.add(valveBox);

  // Taped insulated refrigerant conduit snaking from right side up the adjacent wall
  const pipeH = 1.65 + rng() * 0.85;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(bodyW * 0.5 + 0.03, 0.22, -0.02),
    new THREE.Vector3(bodyW * 0.5 + 0.14, 0.26, -0.08),
    new THREE.Vector3(bodyW * 0.5 + 0.15, 0.75, -0.14),
    new THREE.Vector3(bodyW * 0.5 + 0.14, pipeH, -0.14),
    new THREE.Vector3(bodyW * 0.5 + 0.10, pipeH + 0.08, -0.22),
  ]);
  const pipeGeo = new THREE.TubeGeometry(curve, 14, 0.026, 6, false);
  const pipe = new THREE.Mesh(pipeGeo, materials.tapeWhite);
  pipe.castShadow = true;
  g.add(pipe);

  return g;
}

/**
 * Build a grounded cluster of terracotta pots & plastic planters with lush leafy shrubs.
 */
function buildPottedPlantCluster(materials, rng) {
  const g = new THREE.Group();
  const count = 2 + Math.floor(rng() * 3);

  for (let i = 0; i < count; i++) {
    const sub = new THREE.Group();
    const isPlanterBox = rng() < 0.35;
    const ox = (i - (count - 1) * 0.5) * (0.28 + rng() * 0.12);
    const oz = (rng() - 0.5) * 0.14;
    sub.position.set(ox, 0, oz);
    sub.rotation.y = (rng() - 0.5) * 0.5;

    let potH = 0.22;
    let potR = 0.12;

    if (isPlanterBox) {
      const pw = 0.38 + rng() * 0.18;
      potH = 0.16 + rng() * 0.06;
      const pd = 0.17 + rng() * 0.05;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(pw, potH, pd),
        rng() < 0.5 ? materials.terracotta : materials.plasticPot
      );
      box.position.y = potH * 0.5;
      box.castShadow = true;
      box.receiveShadow = true;
      sub.add(box);

      const soil = new THREE.Mesh(
        new THREE.BoxGeometry(pw - 0.03, 0.02, pd - 0.03),
        materials.soil
      );
      soil.position.y = potH - 0.015;
      sub.add(soil);
      potR = pw * 0.42;
    } else {
      potH = 0.18 + rng() * 0.15;
      potR = 0.095 + rng() * 0.065;
      const potMat =
        rng() < 0.6
          ? materials.terracotta
          : rng() < 0.5
            ? materials.ceramicPot
            : materials.plasticPot;
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(potR, potR * 0.74, potH, 8),
        potMat
      );
      pot.position.y = potH * 0.5;
      pot.castShadow = true;
      pot.receiveShadow = true;
      sub.add(pot);

      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(potR, 0.014, 5, 8),
        potMat
      );
      rim.rotation.x = Math.PI * 0.5;
      rim.position.y = potH - 0.01;
      sub.add(rim);

      const soil = new THREE.Mesh(
        new THREE.CylinderGeometry(potR * 0.9, potR * 0.9, 0.02, 8),
        materials.soil
      );
      soil.position.y = potH - 0.015;
      sub.add(soil);
    }

    // Crossed alpha-cutout leafy plant cards sprouting from the pot
    const foliageScale = 0.34 + rng() * 0.44;
    const cardCount = 3 + Math.floor(rng() * 3);
    const leafGeo = new THREE.PlaneGeometry(foliageScale, foliageScale * 1.15);
    for (let c = 0; c < cardCount; c++) {
      const card = new THREE.Mesh(leafGeo, materials.broadleaf);
      card.position.set(
        (rng() - 0.5) * potR * 0.7,
        potH + foliageScale * (0.34 + rng() * 0.16),
        (rng() - 0.5) * potR * 0.6
      );
      card.rotation.set(
        (rng() - 0.5) * 0.55,
        (c / cardCount) * Math.PI + (rng() - 0.5) * 0.4,
        (rng() - 0.5) * 0.35
      );
      card.castShadow = false;
      sub.add(card);
    }

    g.add(sub);
  }

  return g;
}

/**
 * Build a Japanese wall-mounted gas & electric meter box with steel conduit.
 */
function buildUtilityMeters(materials) {
  const g = new THREE.Group();

  // Electric meter (glass dome box) at y = 1.65
  const eBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.22, 0.12),
    materials.darkMetal
  );
  eBox.position.set(-0.14, 1.68, 0.06);
  g.add(eBox);

  const eDome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.06, 10),
    materials.meterGlass
  );
  eDome.rotation.x = Math.PI * 0.5;
  eDome.position.set(-0.14, 1.66, 0.13);
  g.add(eDome);

  // Off-white gas meter beside it
  const gBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.24, 0.14),
    materials.acMetal
  );
  gBox.position.set(0.12, 1.54, 0.07);
  g.add(gBox);

  // Twin vertical conduits running up & down wall
  for (const cx of [-0.14, 0.12]) {
    const conduit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.013, 2.2, 6),
      materials.darkMetal
    );
    conduit.position.set(cx, 1.1, 0.03);
    g.add(conduit);
  }

  return g;
}

/**
 * Build a grounded Japanese mamachari city bicycle with front basket, fenders, and handlebars.
 */
function buildMamachariBicycle(materials, frameColor = 0x3b4d63) {
  const g = new THREE.Group();
  const wheelR = 0.32;
  const frameMat = new THREE.MeshStandardMaterial({
    color: frameColor,
    roughness: 0.34,
    metalness: 0.55,
  });

  // Front and rear wheels grounded strictly at y = wheelR (tire bottom at y = 0)
  for (const wx of [-0.54, 0.54]) {
    const tire = new THREE.Mesh(
      new THREE.TorusGeometry(wheelR - 0.022, 0.022, 6, 14),
      materials.rubber
    );
    tire.position.set(wx, wheelR, 0);
    tire.castShadow = true;
    g.add(tire);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(wheelR - 0.045, 0.008, 5, 14),
      materials.chrome
    );
    rim.position.set(wx, wheelR, 0);
    g.add(rim);

    // Subtle spokes
    for (let s = 0; s < 6; s++) {
      const sp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0025, 0.0025, (wheelR - 0.05) * 2, 4),
        materials.chrome
      );
      sp.position.set(wx, wheelR, 0);
      sp.rotation.z = (s * Math.PI) / 6;
      g.add(sp);
    }
  }

  // Step-through frame tubes
  const addTube = (p1, p2, r = 0.015, mat = frameMat) => {
    const v1 = new THREE.Vector3(...p1);
    const v2 = new THREE.Vector3(...p2);
    const len = v1.distanceTo(v2);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
    mesh.position.copy(v1).add(v2).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      v2.clone().sub(v1).normalize()
    );
    g.add(mesh);
  };

  addTube([-0.54, wheelR, 0], [-0.14, 0.78, 0], 0.014); // seat stay
  addTube([-0.54, wheelR, 0], [-0.05, 0.30, 0], 0.014); // chain stay
  addTube([-0.05, 0.30, 0], [-0.18, 0.86, 0], 0.016);  // seat tube
  addTube([-0.05, 0.30, 0], [0.42, 0.78, 0], 0.017);   // down tube
  addTube([0.54, wheelR, 0], [0.40, 0.94, 0], 0.015);  // front fork
  addTube([0.38, 0.94, -0.24], [0.38, 0.94, 0.24], 0.012, materials.chrome); // handlebars

  // Saddle
  const saddle = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.06, 0.16),
    materials.rubber
  );
  saddle.position.set(-0.20, 0.89, 0);
  g.add(saddle);

  // Iconic mamachari front wire basket
  const basket = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.22, 0.32),
    materials.darkMetal
  );
  basket.position.set(0.56, 0.80, 0);
  g.add(basket);

  // Rear luggage rack
  const rack = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.025, 0.14),
    materials.chrome
  );
  rack.position.set(-0.52, 0.68, 0);
  g.add(rack);

  // Slight natural lean against wall/kickstand
  g.rotation.x = -0.10;
  return g;
}

/**
 * Build an iconic Japanese orange-rimmed street corner convex safety mirror (kabu-mira).
 */
function buildConvexStreetMirror(materials) {
  const g = new THREE.Group();

  // Steel mounting pole grounded at y = -0.2
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.042, 3.35, 10),
    materials.mirrorPole
  );
  pole.position.y = 1.48;
  pole.castShadow = true;
  g.add(pole);

  // Yellow-black reflective stripe sleeve near base
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.65, 10),
    materials.warningYellow
  );
  band.position.y = 1.15;
  g.add(band);

  // Mirror head assembly facing slightly down & toward approaching traffic
  const head = new THREE.Group();
  head.position.set(0, 2.88, 0.12);
  head.rotation.x = 0.14;

  // Bright safety-orange rim hood
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.30, 0.032, 10, 24),
    materials.safetyOrange
  );
  head.add(rim);

  // Backing shell
  const back = new THREE.Mesh(
    new THREE.CylinderGeometry(0.30, 0.25, 0.06, 20),
    materials.safetyOrange
  );
  back.rotation.x = Math.PI * 0.5;
  back.position.z = -0.03;
  head.add(back);

  // Convex mirror glass
  const mirrorGeo = new THREE.SphereGeometry(0.52, 20, 12, 0, Math.PI * 2, 0, 0.62);
  mirrorGeo.rotateX(Math.PI * 0.5);
  const mirror = new THREE.Mesh(mirrorGeo, materials.convexMirror);
  mirror.position.z = -0.42;
  head.add(mirror);

  g.add(head);
  return g;
}

/**
 * Build a sculptural Japanese Black Pine (matsu) or Broadleaf courtyard tree
 * with organically curved, tapering boughs tucked cleanly into dense deep-green
 * foliage pads (never bare horizontal sticks!), framing the alley edges while
 * keeping the central twilight sky & cumulus cloud corridor wide open!
 */
function buildCourtyardTree({ isPine, scale = 1.0, leanIntoAlley = 0.75, materials, rng }) {
  const treeGroup = new THREE.Group();
  const canopyGroup = new THREE.Group();
  canopyGroup.userData.noMerge = true;
  canopyGroup.userData.batchInternally = true;
  treeGroup.add(canopyGroup);

  const barkMat = materials.bark;
  const leafMat = isPine ? materials.pine : materials.broadleaf;

  const trunkH = (isPine ? 3.9 : 4.2) * scale;

  // Organically sinuous trunk curving gracefully upward from backyard toward fence edge
  const trunkPts = [
    new THREE.Vector3(0, -0.25, 0),
    new THREE.Vector3((rng() - 0.5) * 0.22, trunkH * 0.34, leanIntoAlley * 0.20),
    new THREE.Vector3((rng() - 0.5) * 0.30, trunkH * 0.68, leanIntoAlley * 0.55),
    new THREE.Vector3((rng() - 0.5) * 0.24, trunkH, leanIntoAlley * 0.78),
  ];
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 12, 0.13 * scale, 7, false);
  const posAttr = trunkGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vy = posAttr.getY(i);
    const t = THREE.MathUtils.clamp(vy / trunkH, 0, 1);
    const center = trunkCurve.getPointAt(t);
    const taper = 1.0 - t * 0.68;
    posAttr.setXYZ(
      i,
      center.x + (posAttr.getX(i) - center.x) * taper,
      vy,
      center.z + (posAttr.getZ(i) - center.z) * taper
    );
  }
  trunkGeo.computeVertexNormals();
  const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  treeGroup.add(trunkMesh);

  // Build naturally curved upward-arcing boughs that taper cleanly inside layered foliage pads
  const branchCount = isPine ? 4 : 5;
  const leafCardGeo = new THREE.PlaneGeometry(1.0, 1.0);

  for (let b = 0; b < branchCount; b++) {
    const tAttach = 0.54 + (b / Math.max(1, branchCount - 1)) * 0.42;
    const attachPt = trunkCurve.getPointAt(Math.min(0.96, tAttach));
    const sideSign = b % 2 === 0 ? 1 : -1;
    const reachZ = (isPine ? 0.85 : 0.72) * scale * (0.75 + rng() * 0.40);
    const reachX = sideSign * (0.68 + rng() * 0.48) * scale;
    const liftY = (isPine ? 0.55 : 0.85) * scale * (0.7 + rng() * 0.5);

    // Arched S-curve branch (never a straight 90-degree rod!)
    const p1 = new THREE.Vector3(
      attachPt.x + reachX * 0.35,
      attachPt.y + liftY * 0.25,
      attachPt.z + reachZ * 0.38
    );
    const p2 = new THREE.Vector3(
      attachPt.x + reachX * 0.72,
      attachPt.y + liftY * 0.78,
      attachPt.z + reachZ * 0.74
    );
    const tipPt = new THREE.Vector3(
      attachPt.x + reachX,
      attachPt.y + liftY,
      attachPt.z + reachZ
    );

    const bCurve = new THREE.CatmullRomCurve3([attachPt, p1, p2, tipPt]);
    const baseR = 0.044 * scale * (1.05 - tAttach * 0.38);
    const bGeo = new THREE.TubeGeometry(bCurve, 8, baseR, 5, false);
    // Smoothly taper branch radius down to a delicate twig tip hidden inside foliage
    const bAttr = bGeo.attributes.position;
    for (let i = 0; i < bAttr.count; i++) {
      const ringIdx = Math.floor(i / 6);
      const frac = Math.min(1, ringIdx / 8);
      const cPt = bCurve.getPointAt(frac);
      const tScale = Math.max(0.18, 1.0 - frac * 0.82);
      bAttr.setXYZ(
        i,
        cPt.x + (bAttr.getX(i) - cPt.x) * tScale,
        cPt.y + (bAttr.getY(i) - cPt.y) * tScale,
        cPt.z + (bAttr.getZ(i) - cPt.z) * tScale
      );
    }
    bGeo.computeVertexNormals();
    const bMesh = new THREE.Mesh(bGeo, barkMat);
    bMesh.castShadow = true;
    canopyGroup.add(bMesh);

    // Rich foliage cloud enveloping p2 and tipPt so branches emerge naturally from leaves
    const clusterCenters = [tipPt, p2];
    for (const cPos of clusterCenters) {
      const cardsInPad = isPine ? 6 : 7;
      for (let c = 0; c < cardsInPad; c++) {
        const card = new THREE.Mesh(leafCardGeo, leafMat);
        const sCard = (isPine ? 1.02 : 0.98) * scale * (0.74 + rng() * 0.44);
        card.scale.set(sCard, sCard * (isPine ? 0.76 : 0.96), 1);

        const rSpread = (isPine ? 0.48 : 0.52) * scale;
        card.position.set(
          cPos.x + (rng() - 0.5) * rSpread * 1.8,
          cPos.y + (rng() - 0.35) * rSpread * (isPine ? 0.75 : 1.05),
          cPos.z + (rng() - 0.5) * rSpread * 1.6
        );
        // Gentle angles (avoid grazing edge-on white cards)
        card.rotation.set(
          (rng() - 0.5) * 0.85,
          rng() * Math.PI * 2,
          (rng() - 0.5) * 0.55
        );
        card.castShadow = true;
        canopyGroup.add(card);
      }
    }
  }

  // Crown foliage cluster at top of trunk
  const crownPt = trunkCurve.getPointAt(0.98);
  for (let c = 0; c < 10; c++) {
    const card = new THREE.Mesh(leafCardGeo, leafMat);
    const sCard = 0.98 * scale * (0.78 + rng() * 0.45);
    card.scale.set(sCard, sCard * (isPine ? 0.80 : 0.96), 1);
    card.position.set(
      crownPt.x + (rng() - 0.5) * 1.15 * scale,
      crownPt.y + (rng() - 0.25) * 0.85 * scale,
      crownPt.z + (rng() - 0.4) * 1.10 * scale
    );
    card.rotation.set((rng() - 0.5) * 0.9, rng() * Math.PI * 2, (rng() - 0.5) * 0.5);
    card.castShadow = true;
    canopyGroup.add(card);
  }

  return { treeGroup, canopyGroup, phase: rng() * Math.PI * 2 };
}

/**
 * Create all street-level lived-in props (AC units, potted plants, meters,
 * bicycles, convex corner mirror) and overhanging Japanese pine & broadleaf trees.
 */
export function createPropsAndFoliage(textures = {}, propZones = []) {
  const group = new THREE.Group();
  group.name = 'propsAndFoliage';

  const rng = createRng(9103);
  const animatedCanopies = [];

  const materials = {
    concrete: new THREE.MeshStandardMaterial({
      color: 0x606462,
      map: textures.concreteGutter?.map || null,
      roughnessMap: textures.concreteGutter?.roughnessMap || null,
      roughness: 0.92,
    }),
    acMetal: new THREE.MeshStandardMaterial({
      color: 0xa69f95,
      map: textures.rustyMetal?.map || null,
      roughnessMap: textures.rustyMetal?.roughnessMap || null,
      normalMap: textures.rustyMetal?.normalMap || null,
      roughness: 0.78,
      metalness: 0.16,
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0x1c1e24,
      roughness: 0.52,
      metalness: 0.55,
    }),
    darkRecess: new THREE.MeshStandardMaterial({
      color: 0x090b0f,
      roughness: 0.95,
      metalness: 0.05,
    }),
    tapeWhite: new THREE.MeshStandardMaterial({
      color: 0x9c968a,
      roughness: 0.88,
      metalness: 0.04,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      color: 0x6f3e27,
      map: textures.concreteGutter?.map || null,
      roughnessMap: textures.concreteGutter?.roughnessMap || null,
      normalMap: textures.concreteGutter?.normalMap || null,
      roughness: 0.90,
      metalness: 0.02,
    }),
    ceramicPot: new THREE.MeshStandardMaterial({
      color: 0x2f3e44,
      roughness: 0.36,
      metalness: 0.06,
    }),
    plasticPot: new THREE.MeshStandardMaterial({
      color: 0x3b4045,
      map: textures.concreteGutter?.map || null,
      roughness: 0.72,
      metalness: 0.04,
    }),
    soil: new THREE.MeshStandardMaterial({
      color: 0x1a1410,
      roughness: 0.96,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x15171b,
      roughness: 0.88,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0x9ca4ae,
      roughness: 0.24,
      metalness: 0.85,
    }),
    meterGlass: new THREE.MeshStandardMaterial({
      color: 0x9aa8b8,
      roughness: 0.18,
      metalness: 0.12,
      transparent: true,
      opacity: 0.55,
    }),
    mirrorPole: new THREE.MeshStandardMaterial({
      color: 0x767c84,
      roughness: 0.46,
      metalness: 0.58,
    }),
    warningYellow: new THREE.MeshStandardMaterial({
      color: 0xb88c1a,
      roughness: 0.56,
      metalness: 0.08,
    }),
    safetyOrange: new THREE.MeshStandardMaterial({
      color: 0xb84616,
      roughness: 0.40,
      metalness: 0.12,
    }),
    convexMirror: new THREE.MeshStandardMaterial({
      color: 0xd8e0ec,
      roughness: 0.05,
      metalness: 0.96,
      envMapIntensity: 1.25,
    }),
    bark: new THREE.MeshStandardMaterial({
      color: 0x28201a,
      map: textures.woodPlankDark?.map || null,
      roughness: 0.86,
      metalness: 0.02,
    }),
    pine: new THREE.MeshStandardMaterial({
      color: 0x1c2f1c,
      map: textures.foliagePine?.map || null,
      alphaMap: textures.foliagePine?.alphaMap || null,
      alphaTest: 0.44,
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.22,
    }),
    broadleaf: new THREE.MeshStandardMaterial({
      color: 0x22381e,
      map: textures.foliageBroadleaf?.map || null,
      alphaMap: textures.foliageBroadleaf?.alphaMap || null,
      alphaTest: 0.44,
      side: THREE.DoubleSide,
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.24,
    }),
  };

  // Place props from house-registered grounded propZones
  let bikeCount = 0;
  for (const zone of propZones) {
    if (!zone || !zone.position) continue;

    if (zone.kind === 'ac') {
      const ac = buildOutdoorAcUnit(materials, rng);
      ac.position.set(zone.position.x, 0, zone.position.z);
      ac.rotation.y = zone.yaw;
      group.add(ac);
    } else if (zone.kind === 'plants') {
      const cluster = buildPottedPlantCluster(materials, rng);
      cluster.position.set(zone.position.x, 0, zone.position.z);
      cluster.rotation.y = zone.yaw;
      group.add(cluster);
    } else if (zone.kind === 'meter') {
      const meter = buildUtilityMeters(materials);
      meter.position.set(zone.position.x, 0, zone.position.z);
      meter.rotation.y = zone.yaw;
      group.add(meter);
    } else if (zone.kind === 'bike' && bikeCount < 3) {
      const bike = buildMamachariBicycle(
        materials,
        bikeCount === 0 ? 0x2d3f50 : bikeCount === 1 ? 0x592626 : 0x3b4934
      );
      // Place neatly parallel right outside the fence/gutter edge (shifted slightly inward along normal)
      bike.position.set(
        zone.position.x + zone.normal.x * 0.14,
        0,
        zone.position.z + zone.normal.z * 0.14
      );
      bike.rotation.y = zone.yaw + (rng() - 0.5) * 0.14;
      group.add(bike);
      bikeCount++;
    } else if (zone.kind === 'tree') {
      const isPine = rng() < 0.45;
      const scale = 0.78 + rng() * 0.32;
      const { treeGroup, canopyGroup, phase } = buildCourtyardTree({
        isPine,
        scale,
        leanIntoAlley: 0.55 + rng() * 0.35,
        materials,
        rng,
      });
      treeGroup.position.set(zone.position.x, 0, zone.position.z);
      treeGroup.rotation.y = zone.yaw;
      group.add(treeGroup);
      animatedCanopies.push({ canopyGroup, phase, amp: 0.006 + rng() * 0.004 });
    }
  }

  // Art-directed courtyard trees framing the alley EDGES (matching Ref Image 1!)
  // Left foreground pine frames upper-left; right broadleaf frames upper-right;
  // CENTER SKY CORRIDOR STAYS WIDE OPEN so towering orange/purple cumulus clouds & power lines dominate!
  const heroTrees = [
    { s: 7.2, side: -1, latExtra: 1.45, isPine: true, scale: 1.08, lean: 0.95 },
    { s: 12.6, side: 1, latExtra: 1.40, isPine: false, scale: 0.92, lean: 0.72 },
    { s: 24.5, side: 1, latExtra: 1.65, isPine: true, scale: 1.00, lean: 0.78 },
    { s: 32.0, side: -1, latExtra: 1.75, isPine: false, scale: 1.05, lean: 0.70 },
    { s: 54.0, side: 1, latExtra: 1.60, isPine: true, scale: 1.10, lean: 0.80 },
  ];

  for (const ht of heroTrees) {
    const frame = getRoadFrame(ht.s);
    const inwardZ = frame.right.clone().multiplyScalar(-ht.side);
    const yawFacingAlley = Math.atan2(inwardZ.x, inwardZ.z);
    const pos = roadToWorld(ht.s, ht.side * (FENCE_OFFSET + ht.latExtra), 0);

    const { treeGroup, canopyGroup, phase } = buildCourtyardTree({
      isPine: ht.isPine,
      scale: ht.scale,
      leanIntoAlley: ht.lean,
      materials,
      rng,
    });
    treeGroup.position.copy(pos);
    treeGroup.rotation.y = yawFacingAlley;
    group.add(treeGroup);
    animatedCanopies.push({ canopyGroup, phase, amp: 0.007 });
  }

  // Place iconic Japanese convex street safety mirror near the alley curve (s = 36.5, right side)
  const mirrorFrame = getRoadFrame(36.5);
  const mirrorPos = roadToWorld(36.5, 2.02, 0);
  const mirror = buildConvexStreetMirror(materials);
  mirror.position.copy(mirrorPos);
  // Orient mirror head toward approaching viewer (-tangent + slightly inward)
  mirror.rotation.y = Math.atan2(-mirrorFrame.tangent.x, -mirrorFrame.tangent.z) - 0.35;
  group.add(mirror);

  function update(time) {
    // Ultra-subtle natural post-rain breeze sway on overhanging tree canopies
    for (let i = 0; i < animatedCanopies.length; i++) {
      const c = animatedCanopies[i];
      c.canopyGroup.rotation.z = Math.sin(time * 0.75 + c.phase) * c.amp;
      c.canopyGroup.rotation.x = Math.cos(time * 0.58 + c.phase * 1.3) * (c.amp * 0.65);
    }
  }

  return { group, update };
}
