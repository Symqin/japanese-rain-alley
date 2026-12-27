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

  // Shared smooth organic limb & body geometries (NO blocky boxes!)
  const headGeo = new THREE.SphereGeometry(0.105, 12, 10);
  const neckGeo = new THREE.CylinderGeometry(0.042, 0.048, 0.09, 8);
  const shoulderGeo = new THREE.SphereGeometry(0.062, 8, 6);
  const upperArmGeo = new THREE.CylinderGeometry(0.048, 0.040, 0.29, 8);
  upperArmGeo.translate(0, -0.145, 0);
  const foreArmGeo = new THREE.CylinderGeometry(0.038, 0.030, 0.26, 8);
  foreArmGeo.translate(0, -0.13, 0);
  const handGeo = new THREE.SphereGeometry(0.034, 7, 6);

  const thighGeo = new THREE.CylinderGeometry(0.068, 0.052, 0.40, 9);
  thighGeo.translate(0, -0.20, 0);
  const shinGeo = new THREE.CylinderGeometry(0.048, 0.036, 0.39, 9);
  shinGeo.translate(0, -0.195, 0);
  const shoeGeo = new THREE.SphereGeometry(0.056, 8, 6);
  shoeGeo.scale(0.85, 0.55, 1.85);

  // Curved dome Japanese umbrella (LatheGeometry arc — smooth rounded dome, NOT a sharp cone!)
  const domePts = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const rad = Math.sin(t * Math.PI * 0.5) * 0.58;
    const y = Math.cos(t * Math.PI * 0.5) * 0.22;
    domePts.push(new THREE.Vector2(rad, y));
  }
  const umbrellaDomeGeo = new THREE.LatheGeometry(domePts, 12);
  const umbrellaShaftGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.90, 6);

  // Smooth LatheGeometry tailored coats / dresses (organic waist & flare!)
  const maleTorsoGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.145, -0.10), // coat hem below hips
      new THREE.Vector2(0.148, 0.08),
      new THREE.Vector2(0.155, 0.28),
      new THREE.Vector2(0.185, 0.50),  // broader athletic male shoulders
      new THREE.Vector2(0.120, 0.58),
      new THREE.Vector2(0.055, 0.60),
    ],
    12
  );
  maleTorsoGeo.scale(1.08, 1.0, 0.66);

  const femaleTorsoGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.165, -0.02), // gentle hip curve
      new THREE.Vector2(0.118, 0.22),  // slim tailored waist
      new THREE.Vector2(0.148, 0.44),  // softer narrower female shoulders
      new THREE.Vector2(0.112, 0.54),
      new THREE.Vector2(0.048, 0.56),
    ],
    12
  );
  femaleTorsoGeo.scale(1.02, 1.0, 0.68);

  const femaleSkirtGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.245, -0.44), // graceful A-line midi skirt / coat flare
      new THREE.Vector2(0.205, -0.22),
      new THREE.Vector2(0.155, 0.02),
    ],
    14
  );
  femaleSkirtGeo.scale(1.02, 1.0, 0.78);

  function createPerson(waypoints, startT, speed, isFemale) {
    const root = new THREE.Group();
    const scale = isFemale ? 0.90 + rng() * 0.08 : 0.98 + rng() * 0.09;
    root.scale.setScalar(scale);

    const coatMat = isFemale
      ? womensCoatMats[Math.floor(rng() * womensCoatMats.length)]
      : mensCoatMats[Math.floor(rng() * mensCoatMats.length)];
    const legMat = isFemale
      ? skinMat // stockings / ankles below midi skirt
      : mensPantsMats[Math.floor(rng() * mensPantsMats.length)];
    const hairMat = isFemale && rng() < 0.45 ? hairBrownMat : hairBlackMat;

    const pelvis = new THREE.Group();
    pelvis.position.y = 0.80;
    root.add(pelvis);

    // Sculpted upper body + shirt collar
    const torso = new THREE.Mesh(isFemale ? femaleTorsoGeo : maleTorsoGeo, coatMat);
    torso.castShadow = true;
    pelvis.add(torso);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.072, 0.06, 10),
      shirtWhiteMat
    );
    collar.position.y = isFemale ? 0.56 : 0.60;
    pelvis.add(collar);

    // Flowing A-line skirt / belted trench hem for women
    let skirtMesh = null;
    if (isFemale) {
      const skMat = rng() < 0.55 ? coatMat : womensSkirtMats[Math.floor(rng() * womensSkirtMats.length)];
      skirtMesh = new THREE.Mesh(femaleSkirtGeo, skMat);
      skirtMesh.position.y = 0.04;
      skirtMesh.castShadow = true;
      pelvis.add(skirtMesh);
    }

    // Neck + rounded head + distinct hairstyle
    const neckY = isFemale ? 0.60 : 0.64;
    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.position.y = neckY;
    pelvis.add(neck);

    const head = new THREE.Mesh(headGeo, skinMat);
    head.scale.set(0.92, 1.06, 0.96);
    head.position.y = neckY + 0.12;
    pelvis.add(head);

    if (isFemale) {
      // Sculpted female hair: rounded crown + either long flowing back hair or sleek ponytail!
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(0.114, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.68),
        hairMat
      );
      crown.position.set(0, neckY + 0.13, -0.01);
      pelvis.add(crown);

      if (rng() < 0.58) {
        // Long shoulder-length hair curtain
        const backHair = new THREE.Mesh(
          new THREE.CylinderGeometry(0.105, 0.125, 0.28, 10, 1, false, Math.PI * 0.45, Math.PI * 1.1),
          hairMat
        );
        backHair.position.set(0, neckY - 0.01, -0.02);
        pelvis.add(backHair);
      } else {
        // Cute sleek ponytail
        const pony = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 8), hairMat);
        pony.position.set(0, neckY + 0.04, -0.14);
        pony.rotation.x = 0.42;
        pelvis.add(pony);
      }

      // Shoulder tote handbag on left hip
      const bag = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.24, 0.26),
        rng() < 0.5 ? bagTanMat : bagLeatherMat
      );
      bag.position.set(-0.20, 0.05, -0.02);
      pelvis.add(bag);
    } else {
      // Short styled Japanese men's hair
      const capHair = new THREE.Mesh(
        new THREE.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
        hairMat
      );
      capHair.position.set(0, neckY + 0.135, -0.01);
      pelvis.add(capHair);

      // Commuter backpack or briefcase
      if (rng() < 0.55) {
        const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.13), bagLeatherMat);
        pack.position.set(0, 0.32, -0.16);
        pelvis.add(pack);
      }
    }

    // Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Shoe!)
    const hipX = isFemale ? 0.075 : 0.09;
    const makeLeg = (sideX) => {
      const hip = new THREE.Group();
      hip.position.set(sideX, 0.0, 0);
      const thigh = new THREE.Mesh(thighGeo, isFemale ? coatMat : legMat);
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.39, 0);
      const shin = new THREE.Mesh(shinGeo, legMat);
      shin.castShadow = true;
      knee.add(shin);

      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.position.set(0, -0.39, 0.035);
      knee.add(shoe);

      hip.add(knee);
      pelvis.add(hip);
      return { hip, knee };
    };
    const legL = makeLeg(-hipX);
    const legR = makeLeg(hipX);

    // Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
    const shX = isFemale ? 0.175 : 0.21;
    const shY = isFemale ? 0.48 : 0.52;
    const makeArm = (sideX) => {
      const sh = new THREE.Group();
      sh.position.set(sideX, shY, 0);
      const cap = new THREE.Mesh(shoulderGeo, coatMat);
      sh.add(cap);
      const uArm = new THREE.Mesh(upperArmGeo, coatMat);
      sh.add(uArm);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.28, 0);
      const fArm = new THREE.Mesh(foreArmGeo, coatMat);
      elbow.add(fArm);
      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.set(0, -0.26, 0);
      elbow.add(hand);

      sh.add(elbow);
      pelvis.add(sh);
      return { sh, elbow };
    };
    const armL = makeArm(-shX);
    const armR = makeArm(shX);

    // Commuter briefcase in left hand for some men
    if (!isFemale && rng() < 0.5) {
      const brief = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.38), bagLeatherMat);
      brief.position.set(0, -0.38, 0.02);
      armL.elbow.add(brief);
    }

    // Curved Dome Japanese Umbrella held cleanly in right hand
    const umbGroup = new THREE.Group();
    umbGroup.position.set(0, -0.25, 0.03);
    umbGroup.rotation.x = 0.52; // compensates arm lift so umbrella stands upright/slightly tilted forward!
    const shaft = new THREE.Mesh(umbrellaShaftGeo, metalMat);
    shaft.position.y = 0.42;
    umbGroup.add(shaft);
    const umbMat = isFemale
      ? rng() < 0.50
        ? clearUmbrellaMat
        : rng() < 0.55
          ? pastelUmbrellaMat
          : crimsonUmbrellaMat
      : rng() < 0.55
        ? clearUmbrellaMat
        : darkUmbrellaMat;
    const dome = new THREE.Mesh(umbrellaDomeGeo, umbMat);
    dome.position.y = 0.72;
    umbGroup.add(dome);
    armR.elbow.add(umbGroup);
    umbrellaNodes.push(umbGroup);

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
      pts,
      segLens,
      totalLen,
      dist: startT * totalLen,
      speed,
      phase: rng() * Math.PI * 2,
    });
  }

  // Mix of 6 Men & 6 Women strolling naturally across all districts!
  const shotengaiLoop = [
    [-34, CROSS_SOUTH_Z - 2.3],
    [35, CROSS_SOUTH_Z - 2.3],
    [35, CROSS_SOUTH_Z + 2.3],
    [-34, CROSS_SOUTH_Z + 2.3],
  ];
  createPerson(shotengaiLoop, 0.08, 1.24, true);
  createPerson(shotengaiLoop, 0.34, 1.18, false);
  createPerson(shotengaiLoop, 0.62, 1.32, false);
  createPerson(shotengaiLoop, 0.88, 1.15, true);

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
  createPerson(alleyLoop, 0.14, 1.12, true);
  createPerson(alleyLoop, 0.64, 1.22, false);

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
  createPerson(shrineLoop, 0.18, 1.08, true);
  createPerson(shrineLoop, 0.66, 1.20, false);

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
  createPerson(eastLoop, 0.22, 1.28, false);
  createPerson(eastLoop, 0.74, 1.14, true);

  const westLoop = [
    [WEST_LANE_X - 1.4, 2.0],
    [WEST_LANE_X - 1.4, -55.0],
    [WEST_LANE_X + 1.4, -55.0],
    [WEST_LANE_X + 1.4, 2.0],
  ];
  createPerson(westLoop, 0.25, 1.14, true);
  createPerson(westLoop, 0.78, 1.25, false);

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
  // 3. COLORFUL KOI FISH SWIMMING IN HORI RAIN CANAL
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

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.12, 6, 8), cMat);
    body.position.y = 0.14;
    cg.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.27, 0.09);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), cMat);
    head.add(skull);
    for (const ex of [-0.045, 0.045]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 4), cMat);
      ear.position.set(ex, 0.075, 0);
      head.add(ear);
    }
    cg.add(head);

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.018, 0.28, 5), cMat);
    tail.geometry.translate(0, 0.14, 0);
    tail.position.set(0, 0.10, -0.10);
    tail.rotation.x = -0.58;
    cg.add(tail);

    group.add(cg);
    cats.push({ group: cg, head, tail, phase: rng() * Math.PI * 2 });
  }

  addAlleyCat(-5.4, 0.06, CROSS_SOUTH_Z + 3.25, -0.8, 0xd48b44);
  addAlleyCat(BRIDGE_X + 2.6, 0.06, -73.8, -0.6, 0x22242a);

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
  // 7. RISING WARM STEAM WISPS
  // =========================================================================
  const steamPuffs = [];
  const steamTex = createSteamPuffTexture();
  const steamEmitters = [
    new THREE.Vector3(-8.2, 1.35, CROSS_SOUTH_Z + 3.7),
    new THREE.Vector3(-12.2, 0.12, CROSS_SOUTH_Z - 1.2),
    new THREE.Vector3(11.0, 1.25, CROSS_SOUTH_Z - 3.9),
    new THREE.Vector3(0.4, 0.08, -11.5),
    new THREE.Vector3(BRIDGE_X, 0.15, CANAL_Z),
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
        phase: k / 4 + rng() * 0.2,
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

    for (const u of umbrellaNodes) u.visible = showUmbrellas;
    for (const b of birds) b.group.visible = showBirds;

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
    // 1) Update articulated Men & Women walkers with knee-bend gait!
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
      const swingL = Math.sin(stride) * 0.44;
      const swingR = -swingL;

      w.legL.hip.rotation.x = swingL;
      w.legR.hip.rotation.x = swingR;
      // Natural trailing knee bend during swing phase
      w.legL.knee.rotation.x = Math.max(0, -Math.cos(stride) * 0.55);
      w.legR.knee.rotation.x = Math.max(0, Math.cos(stride) * 0.55);

      w.armL.sh.rotation.x = -swingL * 0.55;
      w.armL.elbow.rotation.x = -0.18 - Math.max(0, -swingL) * 0.25;

      // Right arm holds curved umbrella upright when open, swings naturally in sunny Siang!
      if (showUmbrellas) {
        w.armR.sh.rotation.x = -0.32 + Math.sin(stride) * 0.04;
        w.armR.elbow.rotation.x = -0.58;
      } else {
        w.armR.sh.rotation.x = swingL * 0.55;
        w.armR.elbow.rotation.x = -0.18 - Math.max(0, swingL) * 0.25;
      }

      w.pelvis.position.y = 0.80 + Math.abs(Math.sin(stride)) * 0.028;
      w.pelvis.rotation.y = Math.sin(stride) * 0.055;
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

    // 3) Swimming Koi fish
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

    // 4) Flapping crows overhead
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

    // 5) Alley cats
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

    // 6) Nobori flags
    for (let i = 0; i < noboriFlags.length; i++) {
      const nf = noboriFlags[i];
      nf.cloth.rotation.y = Math.sin(time * 3.1 + nf.phase) * 0.16 + Math.sin(time * 5.7 + nf.phase) * 0.06;
      nf.cloth.rotation.z = Math.sin(time * 2.4 + nf.phase) * 0.04;
    }

    // 7) Rising warm steam wisps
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
