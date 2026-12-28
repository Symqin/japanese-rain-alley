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
import { buildSculptedVehicleGeometry } from './sculptedVehicles.js';
import { batchStaticGroup } from './optimizeStaticGroup.js';
import { createJapaneseMan } from './details/menDesigner.js';
import { createJapaneseWoman } from './details/womenDesigner.js';
import { createTownFauna } from './details/faunaCraft.js';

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
 * Brings the Japanese town to life with refined sculpted models & smooth animation:
 * - 12 articulated organic Japanese Men (pria) & Women (wanita) with distinct silhouettes,
 *   coats/skirts/hairstyles/bags, knee-bend gait, and curved dome umbrellas!
 * - 3 sculpted beveled cruising Japanese vehicles (Kei Van + Compact Hatchback + Sedan)
 * - 8 colorful Koi fish swimming in the Hori Canal
 * - 6 flapping crows / swallows circling overhead
 * - 2 alley cats with swaying tails & head tracking
 * - 6 fluttering Japanese nobori banners & rising warm kitchen/canal steam wisps
 */
export function createLivingWorld(textures = {}, lightPool = null) {
  const group = new THREE.Group();
  group.name = 'livingWorld';
  const rng = createRng(7741);

  // =========================================================================
  // SHARED MATERIALS
  // =========================================================================
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6c4a8, roughness: 0.70 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x18191f, roughness: 0.52, metalness: 0.15 });
  const hairBlackMat = new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.72 });
  const hairBrownMat = new THREE.MeshStandardMaterial({ color: 0x2c1f18, roughness: 0.70 });
  const bagLeatherMat = new THREE.MeshStandardMaterial({ color: 0x2a1d17, roughness: 0.58, metalness: 0.1 });
  const bagTanMat = new THREE.MeshStandardMaterial({ color: 0x8f623d, roughness: 0.65 });
  const shirtWhiteMat = new THREE.MeshStandardMaterial({ color: 0xdfe4ec, roughness: 0.82 });

  const mensCoatMats = [
    new THREE.MeshStandardMaterial({ color: 0x233044, roughness: 0.84 }), // navy commuter coat
    new THREE.MeshStandardMaterial({ color: 0x24262d, roughness: 0.82 }), // charcoal suit jacket
    new THREE.MeshStandardMaterial({ color: 0x3b483d, roughness: 0.85 }), // olive field jacket
    new THREE.MeshStandardMaterial({ color: 0x56483c, roughness: 0.86 }), // warm brown wool coat
  ];
  const mensPantsMats = [
    new THREE.MeshStandardMaterial({ color: 0x1c202a, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0x2b303a, roughness: 0.86 }),
  ];

  const womensCoatMats = [
    new THREE.MeshStandardMaterial({ color: 0xbfa78a, roughness: 0.82 }), // camel trench coat
    new THREE.MeshStandardMaterial({ color: 0x7a3238, roughness: 0.82 }), // wine-rose coat
    new THREE.MeshStandardMaterial({ color: 0x4b5c6e, roughness: 0.82 }), // slate-blue cardigan
    new THREE.MeshStandardMaterial({ color: 0xc9c4bc, roughness: 0.80 }), // ivory wool coat
    new THREE.MeshStandardMaterial({ color: 0x3a4a42, roughness: 0.84 }), // sage coat
  ];
  const womensSkirtMats = [
    new THREE.MeshStandardMaterial({ color: 0x242a3a, roughness: 0.84, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x5c3a32, roughness: 0.84, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x3d3834, roughness: 0.84, side: THREE.DoubleSide }),
  ];

  const clearUmbrellaMat = new THREE.MeshStandardMaterial({
    color: 0xdce8f5,
    roughness: 0.16,
    metalness: 0.06,
    transparent: true,
    opacity: 0.54,
    side: THREE.DoubleSide,
  });
  const darkUmbrellaMat = new THREE.MeshStandardMaterial({
    color: 0x1d2638,
    roughness: 0.44,
    side: THREE.DoubleSide,
  });
  const crimsonUmbrellaMat = new THREE.MeshStandardMaterial({
    color: 0x9e2a2e,
    roughness: 0.46,
    side: THREE.DoubleSide,
  });
  const pastelUmbrellaMat = new THREE.MeshStandardMaterial({
    color: 0xdca8b8,
    roughness: 0.42,
    side: THREE.DoubleSide,
  });

  const metalMat = new THREE.MeshStandardMaterial({ color: 0x78808a, roughness: 0.36, metalness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x14171d, roughness: 0.62, metalness: 0.22 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc4ceda, roughness: 0.18, metalness: 0.90 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x121418, roughness: 0.88 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0c1420, roughness: 0.08, metalness: 0.25 });
  const plateWhiteMat = new THREE.MeshStandardMaterial({ color: 0xdce0da, roughness: 0.5 });
  const plateYellowMat = new THREE.MeshStandardMaterial({ color: 0xe6c838, roughness: 0.5 });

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
  // 1. ORGANIC ARTICULATED JAPANESE MEN (PRIA) & WOMEN (WANITA) WITH UMBRELLAS
  // =========================================================================
  const walkers = [];
  const umbrellaNodes = [];
  const hairMats = [hairBlackMat, hairBrownMat];
  const bagMats = [bagLeatherMat, bagTanMat];
  const mensUmbrellaMats = [clearUmbrellaMat, darkUmbrellaMat];
  const womensUmbrellaMats = [clearUmbrellaMat, pastelUmbrellaMat, crimsonUmbrellaMat];

  function createPerson(waypoints, startT, speed, isFemale, archetype) {
    const person = isFemale
      ? createJapaneseWoman({
          rng,
          coatMats: womensCoatMats,
          skirtMats: womensSkirtMats,
          skinMat,
          shoeMat,
          hairMats,
          bagMats,
          shirtMat: shirtWhiteMat,
          umbrellaMats: womensUmbrellaMats,
          metalMat,
          archetype,
        })
      : createJapaneseMan({
          rng,
          coatMats: mensCoatMats,
          pantsMats: mensPantsMats,
          skinMat,
          shoeMat,
          hairMats,
          bagMats,
          shirtMat: shirtWhiteMat,
          umbrellaMats: mensUmbrellaMats,
          metalMat,
          archetype,
        });

    const { root, pelvis, legL, legR, armL, armR, umbGroup, head } = person;

    // Batch static sub-meshes per rigid bone (including hip/shoulder upper limbs!) so each articulated walker uses minimal draw calls
    legL.hip.userData.noMerge = true;
    legR.hip.userData.noMerge = true;
    armL.sh.userData.noMerge = true;
    armR.sh.userData.noMerge = true;
    legL.knee.userData.noMerge = true;
    legR.knee.userData.noMerge = true;
    armL.elbow.userData.noMerge = true;
    armR.elbow.userData.noMerge = true;
    if (head) head.userData.noMerge = true;
    if (umbGroup) umbGroup.userData.noMerge = true;

    batchStaticGroup(pelvis, { chunkSize: 0 });
    if (head) batchStaticGroup(head, { chunkSize: 0 });
    if (umbGroup) batchStaticGroup(umbGroup, { chunkSize: 0 });
    batchStaticGroup(legL.hip, { chunkSize: 0 });
    batchStaticGroup(legR.hip, { chunkSize: 0 });
    batchStaticGroup(armL.sh, { chunkSize: 0 });
    batchStaticGroup(armR.sh, { chunkSize: 0 });
    batchStaticGroup(legL.knee, { chunkSize: 0 });
    batchStaticGroup(legR.knee, { chunkSize: 0 });
    batchStaticGroup(armL.elbow, { chunkSize: 0 });
    batchStaticGroup(armR.elbow, { chunkSize: 0 });

    if (umbGroup) {
      umbrellaNodes.push(umbGroup);
    }
    group.add(root);

    // Precompute closed-loop segment lengths
    const pts = waypoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
    let totalLen = 0;
    const segLens = [];
    for (let i = 0; i < pts.length; i++) {
      const len = pts[i].distanceTo(pts[(i + 1) % pts.length]);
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
      head,
      isFemale,
      umbBaseRx: umbGroup ? umbGroup.rotation.x : 0.65,
      umbBaseRz: umbGroup ? umbGroup.rotation.z : 0.0,
      pts,
      segLens,
      totalLen,
      dist: startT * totalLen,
      speed,
      phase: rng() * Math.PI * 2,
    });
  }

  // Mix of 6 Men & 6 Women across all archetypes strolling naturally across all districts!
  const shotengaiLoop = [
    [-34, CROSS_SOUTH_Z - 2.3],
    [35, CROSS_SOUTH_Z - 2.3],
    [35, CROSS_SOUTH_Z + 2.3],
    [-34, CROSS_SOUTH_Z + 2.3],
  ];
  createPerson(shotengaiLoop, 0.08, 1.24, true, 0);
  createPerson(shotengaiLoop, 0.34, 1.18, false, 'salaryman');
  createPerson(shotengaiLoop, 0.62, 1.32, false, 'casual');
  createPerson(shotengaiLoop, 0.88, 1.15, true, 1);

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
  createPerson(alleyLoop, 0.14, 1.12, true, 2);
  createPerson(alleyLoop, 0.64, 1.22, false, 'salaryman');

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
  createPerson(shrineLoop, 0.18, 1.08, true, 1);
  createPerson(shrineLoop, 0.66, 1.14, false, 'elder');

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
  createPerson(eastLoop, 0.22, 1.28, false, 'casual');
  createPerson(eastLoop, 0.74, 1.14, true, 0);

  const westLoop = [
    [WEST_LANE_X - 1.4, 2.0],
    [WEST_LANE_X - 1.4, -55.0],
    [WEST_LANE_X + 1.4, -55.0],
    [WEST_LANE_X + 1.4, 2.0],
  ];
  createPerson(westLoop, 0.25, 1.14, true, 2);
  createPerson(westLoop, 0.78, 1.18, false, 'elder');

  // =========================================================================
  // 2. SCULPTED BEVELED CRUISING VEHICLES (Kei Van + Hatchback + Sedan)
  // =========================================================================
  const vehicles = [];
  const vehicleHalos = [];

  function createCruisingVehicle({ variant = 'hatchback', paintColor = 0xdce2e8, waypoints, startT, speed }) {
    const car = new THREE.Group();
    const paintMat = new THREE.MeshStandardMaterial({
      color: paintColor,
      metalness: 0.78,
      roughness: 0.20,
      envMapIntensity: 1.25,
    });

    const sculpted = buildSculptedVehicleGeometry({
      variant,
      paintMat,
      glassMat,
      trimMat,
      chromeMat,
      tireMat,
      headlightMat: movingHeadlightMat,
      taillightMat: movingTaillightMat,
      plateMat: variant === 'keivan' ? plateYellowMat : plateWhiteMat,
    });
    car.add(sculpted.bodyGroup);

    for (const off of sculpted.headLightOffsets) {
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
        sp.position.set(off.x, off.y, off.z + 0.08);
        sp.scale.set(0.85, 0.65, 1);
        sculpted.bodyGroup.add(sp);
        vehicleHalos.push(sp);
      }
    }

    group.add(car);

    const poolAnchor = lightPool
      ? lightPool.registerLight({
          position: new THREE.Vector3(0, -50, 0),
          color: 0xffe2aa,
          intensity: 17,
          distance: 19,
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
      wheels: sculpted.wheels,
      wheelR: variant === 'keivan' ? 0.265 : 0.295,
      poolAnchor,
      pts,
      segLens,
      totalLen,
      dist: startT * totalLen,
      speed,
      yaw: 0,
    });
  }

  const outerTrafficLoop = [
    [WEST_LANE_X, CROSS_SOUTH_Z + 0.9],
    [EAST_AVE_X - 1.5, CROSS_SOUTH_Z + 0.9],
    [EAST_AVE_X - 1.5, CROSS_NORTH_Z - 1.1],
    [WEST_LANE_X, CROSS_NORTH_Z - 1.1],
  ];
  createCruisingVehicle({
    variant: 'keivan',
    paintColor: 0xe6e8ec,
    waypoints: outerTrafficLoop,
    startT: 0.14, // Starts right along Shotengai so you see it glide past!
    speed: 4.8,
  });
  createCruisingVehicle({
    variant: 'sedan',
    paintColor: 0x263448,
    waypoints: outerTrafficLoop,
    startT: 0.46,
    speed: 5.4,
  });
  createCruisingVehicle({
    variant: 'hatchback',
    paintColor: 0x942d28,
    waypoints: outerTrafficLoop,
    startT: 0.80,
    speed: 5.1,
  });

  // =========================================================================
  // 3-5. SCULPTED JAPANESE TOWN FAUNA (Alley Cats, Nishikigoi Koi & Articulated Crows)
  // =========================================================================
  const fauna = createTownFauna(rng);
  group.add(fauna.group);

  // =========================================================================
  // 6. FLUTTERING JAPANESE NOBORI SHOP BANNERS
  // =========================================================================
  const noboriFlags = [];
  const noboriSpecs = [
    { x: -6.2, z: CROSS_SOUTH_Z + 3.55, yaw: 0.2, chars: 'ラーメン', bg: '#c2291f', fg: '#fff6de' },
    { x: 6.4, z: CROSS_SOUTH_Z + 3.55, yaw: -0.2, chars: '営業中', bg: '#167d52', fg: '#ffffff' },
    { x: 15.2, z: CROSS_SOUTH_Z + 3.55, yaw: 0.1, chars: 'コーヒー', bg: '#283c5e', fg: '#ffdf9e' },
    { x: -16.8, z: CROSS_SOUTH_Z - 3.55, yaw: Math.PI, chars: '居酒屋', bg: '#8a1f1c', fg: '#fff2d2' },
    { x: EAST_AVE_X - 4.0, z: -28.0, yaw: Math.PI * 0.5, chars: 'お弁当', bg: '#d9781e', fg: '#ffffff' },
    { x: EAST_AVE_X + 4.1, z: -25.5, yaw: -Math.PI * 0.5, chars: '焼きたて', bg: '#224a78', fg: '#fff6de' },
  ];

  const noboriPolesGroup = new THREE.Group();
  noboriPolesGroup.name = 'noboriStaticPoles';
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
    noboriPolesGroup.add(fg);

    const flagGeo = new THREE.PlaneGeometry(0.58, 1.68, 4, 6);
    flagGeo.translate(0.29, -0.84, 0);
    const flagMat = new THREE.MeshStandardMaterial({
      map: createNoboriTexture(ns.chars, ns.bg, ns.fg),
      roughness: 0.78,
      side: THREE.DoubleSide,
    });
    const cloth = new THREE.Mesh(flagGeo, flagMat);
    cloth.position.set(ns.x + Math.cos(ns.yaw) * 0.02, 2.32, ns.z - Math.sin(ns.yaw) * 0.02);
    cloth.rotation.y = ns.yaw;
    group.add(cloth);
    noboriFlags.push({ cloth, baseYaw: ns.yaw, phase: rng() * Math.PI * 2 });
  }
  batchStaticGroup(noboriPolesGroup, { chunkSize: 0, disposeSourceGeometries: true });
  group.add(noboriPolesGroup);

  // =========================================================================
  // 7. RISING WARM STEAM WISPS (Shared SpriteMaterial + Distance-Culled!)
  // =========================================================================
  const steamPuffs = [];
  const steamTex = createSteamPuffTexture();
  const sharedSteamMat = new THREE.SpriteMaterial({
    map: steamTex,
    color: 0xf4ebe2,
    transparent: true,
    opacity: 0.20,
    depthWrite: false,
  });
  const steamEmitters = [
    new THREE.Vector3(-8.2, 1.35, CROSS_SOUTH_Z + 3.7),
    new THREE.Vector3(-12.2, 0.12, CROSS_SOUTH_Z - 1.2),
    new THREE.Vector3(11.0, 1.25, CROSS_SOUTH_Z - 3.9),
    new THREE.Vector3(0.4, 0.08, -11.5),
    new THREE.Vector3(BRIDGE_X + 4.8, -0.32, CANAL_Z),
  ];

  for (const em of steamEmitters) {
    for (let k = 0; k < 2; k++) {
      const sp = new THREE.Sprite(sharedSteamMat);
      sp.position.copy(em);
      group.add(sp);
      steamPuffs.push({
        sprite: sp,
        origin: em.clone(),
        phase: k / 2 + rng() * 0.2,
        speed: 0.22 + rng() * 0.10,
        driftX: (rng() - 0.5) * 0.45,
        driftZ: (rng() - 0.5) * 0.45,
        baseScale: 0.80 + rng() * 0.50,
      });
    }
  }

  // =========================================================================
  // TIME-OF-DAY & FRAME UPDATE
  // =========================================================================
  let currentNightFactor = 1.0;
  let showUmbrellas = true;

  function setTimeOfDay(key, nightFactor) {
    currentNightFactor = Math.max(0, nightFactor);
    showUmbrellas = key !== 'siang';

    for (const u of umbrellaNodes) u.visible = showUmbrellas;
    fauna.setTimeOfDay(key, currentNightFactor);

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
    const camX = cameraPos ? cameraPos.x : 0;
    const camZ = cameraPos ? cameraPos.z : 0;

    // 1) Update articulated Men & Women walkers with knee-bend gait & 52m distance culling!
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      w.dist = (w.dist + w.speed * dt) % w.totalLen;
      sampleLoop(w.pts, w.segLens, w.totalLen, w.dist);

      const dx = tmpPos.x - camX;
      const dz = tmpPos.z - camZ;
      const visible = dx * dx + dz * dz < 2704; // 52m draw radius
      w.root.visible = visible;
      if (!visible) continue;

      const gy = getTownGroundHeight(tmpPos.x, tmpPos.z);
      w.root.position.set(tmpPos.x, gy, tmpPos.z);
      const targetYaw = Math.atan2(tmpDir.x, tmpDir.z);
      let dy = targetYaw - w.root.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      w.root.rotation.y += dy * Math.min(1, dt * 8);

      const strideRate = w.isFemale ? 4.55 : 4.10;
      const stride = time * (w.speed * strideRate) + w.phase;
      const swingAmp = w.isFemale ? 0.38 : 0.46;
      const swingL = Math.sin(stride) * swingAmp;
      const swingR = -swingL;

      w.legL.hip.rotation.x = swingL;
      w.legR.hip.rotation.x = swingR;
      // Natural trailing knee bend during swing phase
      w.legL.knee.rotation.x = Math.max(0, -Math.cos(stride) * (w.isFemale ? 0.48 : 0.56));
      w.legR.knee.rotation.x = Math.max(0, Math.cos(stride) * (w.isFemale ? 0.48 : 0.56));

      w.armL.sh.rotation.x = -swingL * (w.isFemale ? 0.48 : 0.58);
      w.armL.elbow.rotation.x = -0.18 - Math.max(0, -swingL) * 0.25;

      // Right arm holds curved umbrella upright with gentle step-synced bob when open, swings naturally in sunny Siang!
      if (showUmbrellas) {
        w.armR.sh.rotation.x = -0.32 + Math.sin(stride) * 0.035;
        w.armR.elbow.rotation.x = -0.58 + Math.cos(stride * 2.0) * 0.025;
        if (w.umbGroup) {
          w.umbGroup.rotation.x = w.umbBaseRx + Math.sin(stride * 2.0) * 0.025;
          w.umbGroup.rotation.z = w.umbBaseRz + Math.sin(stride) * 0.035;
        }
      } else {
        w.armR.sh.rotation.x = swingL * 0.55;
        w.armR.elbow.rotation.x = -0.18 - Math.max(0, swingL) * 0.25;
      }

      // Grounded vertical bounce + subtle hip sway + natural counter-twist
      w.pelvis.position.y = 0.80 + Math.abs(Math.sin(stride)) * (w.isFemale ? 0.024 : 0.030);
      w.pelvis.rotation.y = Math.sin(stride) * (w.isFemale ? 0.075 : 0.055);
      w.pelvis.rotation.z = Math.cos(stride) * (w.isFemale ? 0.028 : 0.016);

      // Gentle ambient head glance & step stabilization
      if (w.head) {
        w.head.rotation.y = Math.sin(time * 0.48 + w.phase) * 0.16 - w.pelvis.rotation.y * 0.6;
        w.head.rotation.x = Math.sin(stride * 2.0) * 0.022;
      }
    }

    // 2) Update sculpted cruising cars & Kei van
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

      const spin = (v.speed * dt) / v.wheelR;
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

    // 3-5) Sculpted Japanese Fauna (Koi fish, articulated crows, neighborhood alley cats)
    fauna.update(time, dt, cameraPos);

    // 6) Nobori flags
    for (let i = 0; i < noboriFlags.length; i++) {
      const nf = noboriFlags[i];
      nf.cloth.rotation.y =
        nf.baseYaw + Math.sin(time * 3.1 + nf.phase) * 0.16 + Math.sin(time * 5.7 + nf.phase) * 0.06;
      nf.cloth.rotation.z = Math.sin(time * 2.4 + nf.phase) * 0.04;
    }

    // 7) Rising warm steam wisps (distance-culled < 36m, shared material)
    sharedSteamMat.opacity = 0.14 + Math.min(0.14, currentNightFactor * 0.12);
    for (let i = 0; i < steamPuffs.length; i++) {
      const p = steamPuffs[i];
      const dx = p.origin.x - camX;
      const dz = p.origin.z - camZ;
      const vis = dx * dx + dz * dz < 1296;
      p.sprite.visible = vis;
      if (!vis) continue;
      const life = (time * p.speed + p.phase) % 1.0;
      p.sprite.position.set(
        p.origin.x + p.driftX * life + Math.sin(time * 1.4 + p.phase * 6.28) * 0.15 * life,
        p.origin.y + life * 2.35,
        p.origin.z + p.driftZ * life
      );
      const fade = Math.sin(life * Math.PI);
      const sc = p.baseScale * (0.45 + fade * 1.15);
      p.sprite.scale.set(sc, sc, 1);
    }
  }

  return { group, setTimeOfDay, update };
}
