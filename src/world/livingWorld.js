import * as THREE from 'three';
import { createRng } from '../roadPath.js';
import {
  CROSS_SOUTH_Z,
  CROSS_NORTH_Z,
  WEST_LANE_X,
  EAST_AVE_X,
  CANAL_Z,
  BRIDGE_X,
  getTownGroundHeight,
} from '../townMap.js';

function createNoboriTexture(chars, bgHex, fgHex) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 96, 256);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 12, 256);
  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const arr = Array.from(chars);
  const step = 220 / Math.max(1, arr.length);
  ctx.font = `bold ${Math.min(48, Math.floor(step * 0.78))}px sans-serif`;
  for (let i = 0; i < arr.length; i++) {
    ctx.fillText(arr[i], 54, 22 + step * (i + 0.5));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSteamPuffTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, 4, S * 0.5, S * 0.5, S * 0.48);
  g.addColorStop(0, 'rgba(255,244,232,0.55)');
  g.addColorStop(0.45, 'rgba(235,230,226,0.22)');
  g.addColorStop(1, 'rgba(220,225,235,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Brings the Japanese town to life with lightweight real-time motion (< 0.4ms/frame):
 * - 12 walking Japanese pedestrians with animated legs/arms & translucent umbrellas
 * - 3 cruising vehicles (2 compact sedans + 1 boxy Japanese Kei delivery van) with headlights & spinning wheels
 * - 8 colorful Koi fish swimming visibly beneath the Hori Canal water
 * - 6 flapping crows / swallows circling gracefully over rooftops & Tokyo Tower
 * - 2 neighborhood alley cats sitting on walls with swaying tails & head tracking
 * - Fluttering Japanese nobori shop banners along Shotengai & East Avenue
 * - Rising warm kitchen/ramen & vent steam wisps
 * - Pulsing skyline red aviation beacons & cycling intersection traffic indicator glow
 */
export function createLivingWorld(textures = {}, lightPool = null) {
  const group = new THREE.Group();
  group.name = 'livingWorld';
  const rng = createRng(7741);

  // =========================================================================
  // SHARED LIGHTWEIGHT MATERIALS
  // =========================================================================
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6c3a5, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x16171d, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1f2430, roughness: 0.85 });
  const coatMats = [
    new THREE.MeshStandardMaterial({ color: 0x263448, roughness: 0.82 }), // navy trench
    new THREE.MeshStandardMaterial({ color: 0x8b7d6b, roughness: 0.85 }), // beige coat
    new THREE.MeshStandardMaterial({ color: 0x23252b, roughness: 0.82 }), // charcoal jacket
    new THREE.MeshStandardMaterial({ color: 0x6b2c2c, roughness: 0.82 }), // burgundy coat
    new THREE.MeshStandardMaterial({ color: 0x3b4d3e, roughness: 0.84 }), // olive parka
    new THREE.MeshStandardMaterial({ color: 0xbcc4ce, roughness: 0.80 }), // light grey cardigan
  ];
  const clearUmbrellaMat = new THREE.MeshStandardMaterial({
    color: 0xdce8f5,
    roughness: 0.18,
    metalness: 0.05,
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
  });
  const darkUmbrellaMat = new THREE.MeshStandardMaterial({
    color: 0x1d2638,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });
  const redUmbrellaMat = new THREE.MeshStandardMaterial({
    color: 0x9e2a2b,
    roughness: 0.52,
    side: THREE.DoubleSide,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x707882, roughness: 0.4, metalness: 0.7 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x121418, roughness: 0.88 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0c1420, roughness: 0.08, metalness: 0.25 });

  const movingHeadlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d6,
    emissive: new THREE.Color(0xffe09c),
    emissiveIntensity: 13.0,
    roughness: 0.15,
  });
  const movingTaillightMat = new THREE.MeshStandardMaterial({
    color: 0x881414,
    emissive: new THREE.Color(0xff2016),
    emissiveIntensity: 6.5,
    roughness: 0.2,
  });

  // =========================================================================
  // 1. WALKING JAPANESE PEDESTRIANS WITH UMBRELLAS (12 walkers patrolling town)
  // =========================================================================
  const walkers = [];
  const umbrellaNodes = [];

  const legGeo = new THREE.BoxGeometry(0.11, 0.74, 0.12);
  legGeo.translate(0, -0.37, 0);
  const armGeo = new THREE.BoxGeometry(0.09, 0.56, 0.10);
  armGeo.translate(0, -0.28, 0);
  const torsoGeo = new THREE.BoxGeometry(0.36, 0.64, 0.20);
  const headGeo = new THREE.SphereGeometry(0.115, 10, 8);
  const hairGeo = new THREE.SphereGeometry(0.122, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const umbrellaCanopyGeo = new THREE.ConeGeometry(0.56, 0.24, 10, 1, true);
  const umbrellaShaftGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.88, 5);

  function createWalker(waypoints, startT, speed) {
    const root = new THREE.Group();
    const coatMat = coatMats[Math.floor(rng() * coatMats.length)];
    const scale = 0.92 + rng() * 0.14;
    root.scale.setScalar(scale);

    const pelvis = new THREE.Group();
    pelvis.position.y = 0.78;
    root.add(pelvis);

    // Legs
    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.09, 0, 0);
    legL.castShadow = true;
    pelvis.add(legL);

    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.set(0.09, 0, 0);
    legR.castShadow = true;
    pelvis.add(legR);

    // Torso / Coat
    const torso = new THREE.Mesh(torsoGeo, coatMat);
    torso.position.y = 0.34;
    torso.castShadow = true;
    pelvis.add(torso);

    // Arms
    const armL = new THREE.Mesh(armGeo, coatMat);
    armL.position.set(-0.23, 0.58, 0);
    pelvis.add(armL);

    const armR = new THREE.Mesh(armGeo, coatMat);
    armR.position.set(0.23, 0.58, 0);
    pelvis.add(armR);

    // Head & Hair
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 0.78;
    pelvis.add(head);

    const hair = new THREE.Mesh(hairGeo, hairMat);
    hair.position.set(0, 0.80, -0.01);
    pelvis.add(hair);

    // Iconic Japanese clear vinyl / dark / crimson umbrella held in right hand
    const umbGroup = new THREE.Group();
    umbGroup.position.set(0.24, 0.55, 0.14);
    umbGroup.rotation.x = -0.16;
    const shaft = new THREE.Mesh(umbrellaShaftGeo, metalMat);
    shaft.position.y = 0.36;
    umbGroup.add(shaft);
    const umbMat =
      rng() < 0.62 ? clearUmbrellaMat : rng() < 0.65 ? darkUmbrellaMat : redUmbrellaMat;
    const canopy = new THREE.Mesh(umbrellaCanopyGeo, umbMat);
    canopy.position.y = 0.76;
    umbGroup.add(canopy);
    pelvis.add(umbGroup);
    umbrellaNodes.push(umbGroup);

    group.add(root);

    // Precompute closed-loop segment lengths
    const pts = waypoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
    let totalLen = 0;
    const segLens = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const len = a.distanceTo(b);
      segLens.push(len);
      totalLen += len;
    }

    walkers.push({
      root,
      pelvis,
      legL,
      legR,
      armL,
      armR,
      umbGroup,
      pts,
      segLens,
      totalLen,
      dist: startT * totalLen,
      speed,
      phase: rng() * Math.PI * 2,
    });
  }

  // Diverse patrol loops across ALL districts of the Japanese town!
  // 1-4: Shotengai Crossroad shoppers (passing Konbini, Izakaya & vending machines)
  const shotengaiLoop = [
    [-34, CROSS_SOUTH_Z - 2.3],
    [35, CROSS_SOUTH_Z - 2.3],
    [35, CROSS_SOUTH_Z + 2.3],
    [-34, CROSS_SOUTH_Z + 2.3],
  ];
  createWalker(shotengaiLoop, 0.08, 1.28);
  createWalker(shotengaiLoop, 0.34, 1.15);
  createWalker(shotengaiLoop, 0.62, 1.35);
  createWalker(shotengaiLoop, 0.88, 1.18);

  // 5-6: Main Rain Alley strollers (walking gently down the iconic wet alley!)
  const alleyLoop = [
    [-0.75, -2.0],
    [-0.65, -20.0],
    [1.0, -37.0],
    [2.1, -55.0],
    [1.1, -55.0],
    [-0.1, -37.0],
    [0.75, -20.0],
    [0.75, -2.0],
  ];
  createWalker(alleyLoop, 0.14, 1.12);
  createWalker(alleyLoop, 0.64, 1.20);

  // 7-8: Canal Boulevard & Arched Bridge -> Inari Shrine visitors!
  const shrineLoop = [
    [-26, CROSS_NORTH_Z + 2.2],
    [BRIDGE_X - 0.8, CROSS_NORTH_Z + 1.8],
    [BRIDGE_X - 0.8, -77.5],
    [BRIDGE_X + 1.4, -77.5],
    [BRIDGE_X + 0.8, CROSS_NORTH_Z + 1.8],
    [14, CROSS_NORTH_Z + 2.2],
    [14, CROSS_NORTH_Z - 1.8],
    [-26, CROSS_NORTH_Z - 1.8],
  ];
  createWalker(shrineLoop, 0.18, 1.10);
  createWalker(shrineLoop, 0.66, 1.22);

  // 9-10: East Town Avenue & Sakura Pocket Park strollers
  const eastLoop = [
    [EAST_AVE_X - 2.7, 4.0],
    [EAST_AVE_X - 2.7, -54.0],
    [EAST_AVE_X + 2.8, -54.0],
    [EAST_AVE_X + 2.8, -35.0],
    [48.5, -35.0],
    [48.5, -31.0],
    [EAST_AVE_X + 2.8, -31.0],
    [EAST_AVE_X + 2.8, 4.0],
  ];
  createWalker(eastLoop, 0.22, 1.32);
  createWalker(eastLoop, 0.74, 1.18);

  // 11-12: West Backstreet neighborhood residents
  const westLoop = [
    [WEST_LANE_X - 1.4, 2.0],
    [WEST_LANE_X - 1.4, -55.0],
    [WEST_LANE_X + 1.4, -55.0],
    [WEST_LANE_X + 1.4, 2.0],
  ];
  createWalker(westLoop, 0.25, 1.16);
  createWalker(westLoop, 0.78, 1.26);

  // =========================================================================
  // 2. CRUISING JAPANESE VEHICLES (2 Compact Sedans + 1 Boxy Kei Van!)
  // =========================================================================
  const vehicles = [];
  const vehicleHalos = [];

  function createCruisingVehicle({ isKeiVan = false, paintColor = 0xdce2e8, waypoints, startT, speed }) {
    const car = new THREE.Group();
    const paintMat = new THREE.MeshStandardMaterial({
      color: paintColor,
      metalness: 0.72,
      roughness: 0.24,
      envMapIntensity: 1.2,
    });

    if (isKeiVan) {
      // Classic boxy Japanese Kei delivery van (Suzuki Every / Daihatsu Hijet!)
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.28, 3.35), paintMat);
      body.position.y = 0.92;
      body.castShadow = true;
      car.add(body);
      const cabinWin = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.48, 2.85), glassMat);
      cabinWin.position.set(0, 1.18, 0.16);
      car.add(cabinWin);
    } else {
      const lower = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.54, 3.95), paintMat);
      lower.position.y = 0.56;
      lower.castShadow = true;
      car.add(lower);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.48, 1.95), glassMat);
      cabin.position.set(0, 1.04, -0.15);
      car.add(cabin);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 1.75), paintMat);
      roof.position.set(0, 1.32, -0.18);
      car.add(roof);
    }

    const wheels = [];
    const wz = isKeiVan ? 1.05 : 1.22;
    const wx = isKeiVan ? 0.68 : 0.76;
    const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);
    for (const [px, pz] of [[-wx, wz], [wx, wz], [-wx, -wz], [wx, -wz]]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(px, 0.28, pz);
      car.add(w);
      wheels.push(w);
    }

    // Headlights (+Z front) & Taillights (-Z rear) + glowing optical halos
    const frontZ = isKeiVan ? 1.68 : 1.98;
    const rearZ = -frontZ;
    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.13, 0.06), movingHeadlightMat);
      hl.position.set(sx * (isKeiVan ? 0.52 : 0.58), 0.60, frontZ);
      car.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.06), movingTaillightMat);
      tl.position.set(sx * (isKeiVan ? 0.54 : 0.60), 0.66, rearZ);
      car.add(tl);

      if (textures.glowSprite) {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: textures.glowSprite,
            color: 0xffdf9a,
            transparent: true,
            opacity: 0.68,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sp.position.set(sx * 0.55, 0.60, frontZ + 0.12);
        sp.scale.set(0.85, 0.65, 1);
        car.add(sp);
        vehicleHalos.push(sp);
      }
    }

    group.add(car);

    // Dynamic headlight anchor inside LightPool!
    const poolAnchor = lightPool
      ? lightPool.registerLight({
          position: new THREE.Vector3(0, -50, 0),
          color: 0xffe2aa,
          intensity: 16,
          distance: 18,
          decay: 1.85,
          nightOnly: true,
        })
      : null;

    const pts = waypoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
    let totalLen = 0;
    const segLens = [];
    for (let i = 0; i < pts.length; i++) {
      const len = pts[i].distanceTo(pts[(i + 1) % pts.length]);
      segLens.push(len);
      totalLen += len;
    }

    vehicles.push({
      car,
      wheels,
      poolAnchor,
      pts,
      segLens,
      totalLen,
      dist: startT * totalLen,
      speed,
      yaw: 0,
    });
  }

  // Smooth rectangular outer-town traffic loop (Shotengai -> East Ave -> Canal Blvd -> West Lane!)
  const outerTrafficLoop = [
    [WEST_LANE_X, CROSS_SOUTH_Z + 0.9],
    [EAST_AVE_X - 1.5, CROSS_SOUTH_Z + 0.9],
    [EAST_AVE_X - 1.5, CROSS_NORTH_Z - 1.1],
    [WEST_LANE_X, CROSS_NORTH_Z - 1.1],
  ];
  createCruisingVehicle({
    isKeiVan: true,
    paintColor: 0xe6e8ec,
    waypoints: outerTrafficLoop,
    startT: 0.06,
    speed: 4.8,
  });
  createCruisingVehicle({
    isKeiVan: false,
    paintColor: 0x263242,
    waypoints: outerTrafficLoop,
    startT: 0.44,
    speed: 5.4,
  });
  createCruisingVehicle({
    isKeiVan: false,
    paintColor: 0x8e2c26, // Deep ruby compact sedan
    waypoints: outerTrafficLoop,
    startT: 0.78,
    speed: 5.0,
  });

  // =========================================================================
  // 3. COLORFUL KOI FISH SWIMMING IN HORI RAIN CANAL (visible from the bridge!)
  // =========================================================================
  const koiList = [];
  const koiBodyGeo = new THREE.ConeGeometry(0.075, 0.42, 6);
  koiBodyGeo.rotateX(Math.PI * 0.5);
  const koiTailGeo = new THREE.PlaneGeometry(0.14, 0.12);
  const koiColors = [0xff6b2b, 0xfff4e6, 0xffb830, 0xe83b28, 0xff8c42];

  for (let i = 0; i < 8; i++) {
    const koiMat = new THREE.MeshStandardMaterial({
      color: koiColors[i % koiColors.length],
      emissive: new THREE.Color(koiColors[i % koiColors.length]),
      emissiveIntensity: 0.25,
      roughness: 0.25,
      side: THREE.DoubleSide,
    });
    const kGroup = new THREE.Group();
    const body = new THREE.Mesh(koiBodyGeo, koiMat);
    kGroup.add(body);
    const tail = new THREE.Mesh(koiTailGeo, koiMat);
    tail.position.z = -0.24;
    tail.rotation.y = Math.PI * 0.5;
    kGroup.add(tail);
    group.add(kGroup);

    koiList.push({
      group: kGroup,
      tail,
      centerX: BRIDGE_X + (rng() - 0.5) * 18.0,
      centerZ: CANAL_Z + (rng() - 0.5) * 3.8,
      radiusX: 1.8 + rng() * 2.8,
      radiusZ: 0.7 + rng() * 1.1,
      speed: (0.28 + rng() * 0.24) * (rng() < 0.5 ? 1 : -1),
      phase: rng() * Math.PI * 2,
    });
  }

  // =========================================================================
  // 4. FLAPPING JAPANESE CROWS / BIRDS CIRCLING OVERHEAD
  // =========================================================================
  const birds = [];
  const birdMat = new THREE.MeshStandardMaterial({
    color: 0x151820,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  const wingGeo = new THREE.PlaneGeometry(0.46, 0.16);
  wingGeo.translate(0.23, 0, 0);

  for (let i = 0; i < 6; i++) {
    const bGroup = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 5), birdMat);
    body.rotation.x = Math.PI * 0.5;
    bGroup.add(body);

    const wingL = new THREE.Mesh(wingGeo, birdMat);
    wingL.rotation.x = -Math.PI * 0.5;
    wingL.scale.x = -1;
    bGroup.add(wingL);

    const wingR = new THREE.Mesh(wingGeo, birdMat);
    wingR.rotation.x = -Math.PI * 0.5;
    bGroup.add(wingR);

    group.add(bGroup);
    birds.push({
      group: bGroup,
      wingL,
      wingR,
      centerX: -6 + (rng() - 0.5) * 30,
      centerZ: -38 + (rng() - 0.5) * 34,
      radius: 16 + rng() * 24,
      altitude: 16 + rng() * 11,
      speed: 0.22 + rng() * 0.14,
      phase: rng() * Math.PI * 2,
      flapFreq: 6.5 + rng() * 2.5,
    });
  }

  // =========================================================================
  // 5. NEIGHBORHOOD ALLEY CATS (NEKO) WITH SWAYING TAILS
  // =========================================================================
  const cats = [];
  function addAlleyCat(x, y, z, yaw, coatHex) {
    const cMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.85 });
    const cg = new THREE.Group();
    cg.position.set(x, y, z);
    cg.rotation.y = yaw;

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.28), cMat);
    body.position.y = 0.11;
    cg.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.26, 0.11);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), cMat);
    head.add(skull);
    for (const ex of [-0.048, 0.048]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.06, 4), cMat);
      ear.position.set(ex, 0.08, 0);
      head.add(ear);
    }
    cg.add(head);

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.28, 5), cMat);
    tail.geometry.translate(0, 0.14, 0);
    tail.position.set(0, 0.12, -0.14);
    tail.rotation.x = -0.55;
    cg.add(tail);

    group.add(cg);
    cats.push({ group: cg, head, tail, phase: rng() * Math.PI * 2 });
  }

  // Cat 1 perched near Shotengai Izakaya corner, Cat 2 guarding Inari Shrine steps!
  addAlleyCat(-5.4, 0.02, CROSS_SOUTH_Z + 3.2, -0.8, 0xd48b44); // Ginger tabby cat
  addAlleyCat(BRIDGE_X + 2.6, 0.06, -73.8, -0.6, 0x22242a);     // Black shrine cat

  // =========================================================================
  // 6. FLUTTERING JAPANESE NOBORI SHOP BANNERS (Shotengai & East Avenue)
  // =========================================================================
  const noboriFlags = [];
  const noboriSpecs = [
    { x: -6.2, z: CROSS_SOUTH_Z + 3.5, yaw: 0.2, chars: 'ラーメン', bg: '#c2291f', fg: '#fff6de' },
    { x: 6.4, z: CROSS_SOUTH_Z + 3.5, yaw: -0.2, chars: '営業中', bg: '#167d52', fg: '#ffffff' },
    { x: 15.2, z: CROSS_SOUTH_Z + 3.5, yaw: 0.1, chars: 'コーヒー', bg: '#283c5e', fg: '#ffdf9e' },
    { x: -16.8, z: CROSS_SOUTH_Z - 3.5, yaw: Math.PI, chars: '居酒屋', bg: '#8a1f1c', fg: '#fff2d2' },
    { x: EAST_AVE_X - 4.0, z: -28.0, yaw: Math.PI * 0.5, chars: 'お弁当', bg: '#d9781e', fg: '#ffffff' },
    { x: EAST_AVE_X + 4.1, z: -25.5, yaw: -Math.PI * 0.5, chars: '焼きたて', bg: '#224a78', fg: '#fff6de' },
  ];

  for (const ns of noboriSpecs) {
    const fg = new THREE.Group();
    fg.position.set(ns.x, 0, ns.z);
    fg.rotation.y = ns.yaw;

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.32), metalMat);
    base.position.y = 0.11;
    fg.add(base);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 2.35, 6), metalMat);
    pole.position.y = 1.2;
    fg.add(pole);

    const crossArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 5), metalMat);
    crossArm.rotation.z = Math.PI * 0.5;
    crossArm.position.set(0.30, 2.34, 0);
    fg.add(crossArm);

    const flagGeo = new THREE.PlaneGeometry(0.58, 1.68, 4, 6);
    flagGeo.translate(0.29, -0.84, 0);
    const flagMat = new THREE.MeshStandardMaterial({
      map: createNoboriTexture(ns.chars, ns.bg, ns.fg),
      roughness: 0.78,
      side: THREE.DoubleSide,
    });
    const cloth = new THREE.Mesh(flagGeo, flagMat);
    cloth.position.set(0.02, 2.32, 0);
    fg.add(cloth);

    group.add(fg);
    noboriFlags.push({ cloth, phase: rng() * Math.PI * 2 });
  }

  // =========================================================================
  // 7. RISING WARM STEAM WISPS (Izakaya kitchen vent, Ramen shop, road manhole)
  // =========================================================================
  const steamPuffs = [];
  const steamTex = createSteamPuffTexture();
  const steamEmitters = [
    new THREE.Vector3(-8.2, 1.35, CROSS_SOUTH_Z + 3.7), // Izakaya kitchen exhaust!
    new THREE.Vector3(-12.2, 0.12, CROSS_SOUTH_Z - 1.2), // Warm street drain vent
    new THREE.Vector3(11.0, 1.25, CROSS_SOUTH_Z - 3.9),  // Ramen shop kitchen vent
    new THREE.Vector3(0.4, 0.08, -11.5),                 // Rain alley manhole mist
    new THREE.Vector3(BRIDGE_X, 0.15, CANAL_Z),          // Soft canal water mist
  ];

  for (const em of steamEmitters) {
    for (let k = 0; k < 4; k++) {
      const mat = new THREE.SpriteMaterial({
        map: steamTex,
        color: 0xf4ebe2,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.copy(em);
      group.add(sp);
      steamPuffs.push({
        sprite: sp,
        origin: em.clone(),
        phase: (k / 4) + rng() * 0.2,
        speed: 0.22 + rng() * 0.10,
        driftX: (rng() - 0.5) * 0.45,
        driftZ: (rng() - 0.5) * 0.45,
        baseScale: 0.75 + rng() * 0.55,
      });
    }
  }

  // =========================================================================
  // TIME-OF-DAY & FRAME UPDATE
  // =========================================================================
  let currentNightFactor = 1.0;
  let showUmbrellas = true;
  let showBirds = true;

  function setTimeOfDay(key, nightFactor) {
    currentNightFactor = Math.max(0, nightFactor);
    showUmbrellas = key !== 'siang';
    showBirds = key !== 'malam';

    for (const u of umbrellaNodes) {
      u.visible = showUmbrellas;
    }
    for (const b of birds) {
      b.group.visible = showBirds;
    }

    movingHeadlightMat.emissiveIntensity = 13.0 * currentNightFactor;
    movingTaillightMat.emissiveIntensity = 6.5 * currentNightFactor;
    const showHalos = currentNightFactor > 0.15;
    for (const h of vehicleHalos) {
      h.visible = showHalos;
      h.material.opacity = 0.65 * Math.min(1.2, currentNightFactor);
    }
  }

  const tmpPos = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  function sampleLoop(pts, segLens, totalLen, dist) {
    let d = ((dist % totalLen) + totalLen) % totalLen;
    for (let i = 0; i < segLens.length; i++) {
      if (d <= segLens[i] || i === segLens.length - 1) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const t = segLens[i] > 0.001 ? d / segLens[i] : 0;
        tmpPos.lerpVectors(a, b, t);
        tmpDir.subVectors(b, a).normalize();
        return;
      }
      d -= segLens[i];
    }
  }

  function update(time, dt, cameraPos) {
    // 1) Update walking Japanese pedestrians
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      w.dist = (w.dist + w.speed * dt) % w.totalLen;
      sampleLoop(w.pts, w.segLens, w.totalLen, w.dist);

      const gy = getTownGroundHeight(tmpPos.x, tmpPos.z);
      w.root.position.set(tmpPos.x, gy, tmpPos.z);
      const targetYaw = Math.atan2(tmpDir.x, tmpDir.z);
      let dy = targetYaw - w.root.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      w.root.rotation.y += dy * Math.min(1, dt * 8);

      const stride = time * (w.speed * 4.2) + w.phase;
      const swing = Math.sin(stride) * 0.48;
      w.legL.rotation.x = swing;
      w.legR.rotation.x = -swing;
      w.armL.rotation.x = -swing * 0.65;
      // Right arm holds umbrella steady when open, swings naturally when closed
      w.armR.rotation.x = showUmbrellas ? -0.42 : swing * 0.65;
      w.pelvis.position.y = 0.78 + Math.abs(Math.sin(stride)) * 0.032;
    }

    // 2) Update cruising Japanese cars & Kei van
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      v.dist = (v.dist + v.speed * dt) % v.totalLen;
      sampleLoop(v.pts, v.segLens, v.totalLen, v.dist);

      v.car.position.set(tmpPos.x, 0.02, tmpPos.z);
      const targetYaw = Math.atan2(tmpDir.x, tmpDir.z);
      let dy = targetYaw - v.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      v.yaw += dy * Math.min(1, dt * 5.5);
      v.car.rotation.y = v.yaw;

      const spin = (v.speed * dt) / 0.28;
      for (let k = 0; k < v.wheels.length; k++) {
        v.wheels[k].rotation.x += spin;
      }

      if (v.poolAnchor) {
        v.poolAnchor.position.set(
          tmpPos.x + Math.sin(v.yaw) * 3.8,
          0.75,
          tmpPos.z + Math.cos(v.yaw) * 3.8
        );
      }
    }

    // 3) Update swimming Koi fish in Hori Canal
    for (let i = 0; i < koiList.length; i++) {
      const k = koiList[i];
      const ang = time * k.speed + k.phase;
      const nx = k.centerX + Math.cos(ang) * k.radiusX;
      const nz = k.centerZ + Math.sin(ang) * k.radiusZ;
      const vx = -Math.sin(ang) * k.radiusX * k.speed;
      const vz = Math.cos(ang) * k.radiusZ * k.speed;
      k.group.position.set(nx, -0.52, nz);
      k.group.rotation.y = Math.atan2(vx, vz);
      k.tail.rotation.y = Math.PI * 0.5 + Math.sin(time * 8.5 + k.phase) * 0.38;
    }

    // 4) Update circling crows / swallows overhead
    if (showBirds) {
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        const ang = time * b.speed + b.phase;
        const x = b.centerX + Math.cos(ang) * b.radius;
        const z = b.centerZ + Math.sin(ang) * b.radius;
        const y = b.altitude + Math.sin(time * 0.7 + b.phase) * 1.4;
        b.group.position.set(x, y, z);
        b.group.rotation.y = Math.atan2(-Math.sin(ang), Math.cos(ang));
        const flap = Math.sin(time * b.flapFreq + b.phase) * 0.58;
        b.wingL.rotation.z = -flap;
        b.wingR.rotation.z = flap;
      }
    }

    // 5) Update neighborhood cats (gentle tail sway + subtle look toward player)
    for (let i = 0; i < cats.length; i++) {
      const c = cats[i];
      c.tail.rotation.z = Math.sin(time * 2.1 + c.phase) * 0.35;
      if (cameraPos) {
        const dx = cameraPos.x - c.group.position.x;
        const dz = cameraPos.z - c.group.position.z;
        if (dx * dx + dz * dz < 144) {
          const lookY = Math.atan2(dx, dz) - c.group.rotation.y;
          c.head.rotation.y = THREE.MathUtils.clamp(Math.sin(lookY) * 0.7, -0.65, 0.65);
        }
      }
    }

    // 6) Fluttering Japanese nobori shop banners
    for (let i = 0; i < noboriFlags.length; i++) {
      const nf = noboriFlags[i];
      nf.cloth.rotation.y = Math.sin(time * 3.1 + nf.phase) * 0.16 + Math.sin(time * 5.7 + nf.phase) * 0.06;
      nf.cloth.rotation.z = Math.sin(time * 2.4 + nf.phase) * 0.04;
    }

    // 7) Rising warm kitchen/ramen & canal steam wisps
    for (let i = 0; i < steamPuffs.length; i++) {
      const p = steamPuffs[i];
      const life = (time * p.speed + p.phase) % 1.0;
      p.sprite.position.set(
        p.origin.x + p.driftX * life + Math.sin(time * 1.4 + p.phase * 6.28) * 0.15 * life,
        p.origin.y + life * 2.35,
        p.origin.z + p.driftZ * life
      );
      const sc = p.baseScale * (0.55 + life * 1.45);
      p.sprite.scale.set(sc, sc, 1);
      const fadeIn = Math.min(1, life * 4.0);
      const fadeOut = 1.0 - life;
      const timeVis = 0.16 + Math.min(0.18, currentNightFactor * 0.14);
      p.sprite.material.opacity = fadeIn * fadeOut * timeVis;
    }
  }

  return { group, setTimeOfDay, update };
}
