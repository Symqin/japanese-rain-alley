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
    // Keep aRoadCoord lateral within [-1.4, 1.4] so town streets share realistic puddles & dry patches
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
    roughness: 0.92,
    metalness: 0.02,
    ...extra,
  });
}

function createVendingDisplayTexture(isRed) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = isRed ? '#2c1414' : '#102234';
  ctx.fillRect(0, 0, 128, 192);
  // Bright backlit showcase rows
  ctx.fillStyle = '#eaf4ff';
  ctx.fillRect(10, 14, 108, 108);
  const colors = ['#d93829', '#2575c7', '#2fa35a', '#f2b824', '#f0f2f5', '#2a9cb5'];
  for (let row = 0; row < 3; row++) {
    const ry = 22 + row * 34;
    ctx.fillStyle = '#334150';
    ctx.fillRect(12, ry + 22, 104, 5);
    for (let col = 0; col < 6; col++) {
      ctx.fillStyle = colors[(row * 3 + col) % colors.length];
      ctx.fillRect(16 + col * 16, ry, 10, 20);
      // Tiny glowing selection button underneath
      ctx.fillStyle = col % 2 === 0 ? '#68d0ff' : '#ff6b57';
      ctx.fillRect(17 + col * 16, ry + 23, 8, 3);
    }
  }
  // Lower pickup slot
  ctx.fillStyle = isRed ? '#b62626' : '#f2f4f8';
  ctx.fillRect(0, 126, 128, 66);
  ctx.fillStyle = '#15181e';
  ctx.fillRect(16, 144, 96, 28);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createKonbiniFasciaTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4f7fb';
  ctx.fillRect(0, 0, 512, 96);
  // Iconic Japanese 24h convenience store tricolor stripe
  ctx.fillStyle = '#148554';
  ctx.fillRect(0, 12, 512, 16);
  ctx.fillStyle = '#f2871d';
  ctx.fillRect(0, 32, 512, 14);
  ctx.fillStyle = '#1e6ec7';
  ctx.fillRect(0, 52, 512, 16);
  ctx.fillStyle = '#1c2b3a';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ROJI MART  24H', 256, 86);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkylineWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090c14';
  ctx.fillRect(0, 0, 256, 256);
  const rng = createRng(7717);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 8; col++) {
      if (rng() < 0.36) {
        const warm = rng() < 0.65;
        ctx.fillStyle = warm ? '#ffca82' : '#c6e2ff';
        ctx.fillRect(col * 32 + 5, row * 16 + 4, 20, 7);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Create the expanded walkable Japanese town surrounding the main rain alley:
 * - South Shotengai Crossroad (konbini, izakaya, vending machines, machiya shops)
 * - West Backstreet & East Town Avenue (forming a complete walkable town block loop)
 * - North Canal Boulevard + Hori Rain Canal + Arched Stone/Timber Bridge
 * - Inari Hillside Shinto Shrine Plaza (vermilion Torii gate, Haiden, Toro lanterns)
 * - Sakura Pocket Park
 * - Distant Japanese City Skyline + Red-and-White Steel Radio Tower
 */
export function createTownDistrict(textures = {}, roadMaterial, lightPool = null) {
  const staticGroup = new THREE.Group();
  staticGroup.name = 'townDistrictStatic';

  const roadGroup = new THREE.Group();
  roadGroup.name = 'townDistrictRoads';

  const dynamicSprites = [];
  const rng = createRng(2026);

  // =========================================================================
  // 1. SHARED MATERIALS
  // =========================================================================
  const wallMats = [
    makeTiledMat(textures.plasterWarm, 2.4, 2.0, { color: 0x948b7e, roughness: 0.94 }),
    makeTiledMat(textures.plasterGrey, 2.4, 2.0, { color: 0x7e8590, roughness: 0.94 }),
    makeTiledMat(textures.plasterOchre, 2.4, 2.0, { color: 0x8e826e, roughness: 0.94 }),
    makeTiledMat(textures.woodPlankDark, 2.5, 2.0, { color: 0x4b3b30, roughness: 0.88 }),
    makeTiledMat(textures.woodPlankAged, 2.5, 2.0, { color: 0x5c4f44, roughness: 0.90 }),
  ];
  const roofMat = makeTiledMat(textures.kawaraTile, 3.2, 2.2, {
    color: 0x2d3441,
    roughness: 0.44,
    metalness: 0.08,
  });
  const concreteMat = makeTiledMat(textures.concreteGutter, 2.0, 2.0, {
    color: 0x676c72,
    roughness: 0.88,
  });
  const blockMat = makeTiledMat(textures.concreteBlock, 2.2, 1.2, {
    color: 0x7a7e79,
    roughness: 0.94,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x2a1f18,
    roughness: 0.86,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x22262e,
    roughness: 0.48,
    metalness: 0.62,
  });
  const vermilionMat = new THREE.MeshStandardMaterial({
    color: 0xb82e1e,
    roughness: 0.56,
    metalness: 0.04,
  });
  const norenBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1c2f4f,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const stoneShrineMat = makeTiledMat(textures.concreteGutter, 1.8, 1.8, {
    color: 0x83857e,
    roughness: 0.92,
  });
  const roadMarkingMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4dc,
    roughness: 0.78,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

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
    color: 0x111722,
    roughness: 0.24,
    metalness: 0.08,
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
  const vendBlueTex = createVendingDisplayTexture(false);
  const vendRedTex = createVendingDisplayTexture(true);
  const vendBlueMat = new THREE.MeshStandardMaterial({
    map: vendBlueTex,
    emissive: new THREE.Color(0xdcf2ff),
    emissiveMap: vendBlueTex,
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });
  const vendRedMat = new THREE.MeshStandardMaterial({
    map: vendRedTex,
    emissive: new THREE.Color(0xffe8da),
    emissiveMap: vendRedTex,
    emissiveIntensity: 1.7,
    roughness: 0.25,
  });
  const skylineWinTex = createSkylineWindowTexture();
  const skylineTowerMat = new THREE.MeshStandardMaterial({
    color: 0x1c212c,
    emissive: new THREE.Color(0xffc988),
    emissiveMap: skylineWinTex,
    emissiveIntensity: 1.5,
    roughness: 0.78,
  });
  const towerRedMat = new THREE.MeshStandardMaterial({
    color: 0xb83528,
    roughness: 0.62,
    metalness: 0.25,
  });
  const towerWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xcfd4dc,
    roughness: 0.62,
    metalness: 0.25,
  });
  const beaconRedMat = new THREE.MeshStandardMaterial({
    color: 0xff3b2f,
    emissive: new THREE.Color(0xff2a1e),
    emissiveIntensity: 8.0,
    roughness: 0.2,
  });
  const pineLeafMat = new THREE.MeshStandardMaterial({
    color: 0x1f3520,
    map: textures.foliagePine?.map || null,
    alphaMap: textures.foliagePine?.alphaMap || null,
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    roughness: 0.90,
  });
  const broadLeafMat = new THREE.MeshStandardMaterial({
    color: 0x284022,
    map: textures.foliageBroadleaf?.map || null,
    alphaMap: textures.foliageBroadleaf?.alphaMap || null,
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    roughness: 0.88,
  });

  // =========================================================================
  // 2. CROSS-TOWN WET ASPHALT STREETS & GROUND APRONS (hidden in reflection pass)
  // =========================================================================
  const addRoadStrip = (cx, cz, w, l, y = 0.022) => {
    const geo = makeRoadPlane(w, l, cz, 4, Math.max(6, Math.round(l / 4)));
    const mesh = new THREE.Mesh(geo, roadMaterial);
    mesh.position.set(cx, y, cz);
    mesh.receiveShadow = true;
    roadGroup.add(mesh);
  };

  // South Shotengai Crossroad (East-West)
  addRoadStrip(1.0, CROSS_SOUTH_Z, 92.0, 6.4, 0.021);
  // North Canal Boulevard (East-West)
  addRoadStrip(1.5, CROSS_NORTH_Z, 94.0, 7.0, 0.021);
  // West Backstreet (North-South)
  addRoadStrip(WEST_LANE_X, -26.5, 5.4, 68.0, 0.020);
  // East Town Avenue (North-South)
  addRoadStrip(EAST_AVE_X, -24.5, 7.6, 72.0, 0.020);

  // Vast subtle dark-concrete town ground slab underneath city blocks (y = -0.02)
  const townBaseGeo = new THREE.PlaneGeometry(340, 340);
  townBaseGeo.rotateX(-Math.PI * 0.5);
  const townBase = new THREE.Mesh(townBaseGeo, concreteMat);
  townBase.position.set(0, -0.03, -45);
  townBase.receiveShadow = true;
  roadGroup.add(townBase);

  // Crosswalk Zebra Stripes at main intersections
  const addCrosswalk = (cx, cz, horizontal = true, width = 5.0) => {
    const count = 6;
    const stripeW = horizontal ? 0.42 : 1.75;
    const stripeL = horizontal ? 1.75 : 0.42;
    const geo = new THREE.PlaneGeometry(stripeW, stripeL);
    geo.rotateX(-Math.PI * 0.5);
    for (let i = 0; i < count; i++) {
      const t = (i / (count - 1) - 0.5) * (width - 0.7);
      const m = new THREE.Mesh(geo, roadMarkingMat);
      m.position.set(
        horizontal ? cx + t : cx,
        0.032,
        horizontal ? cz : cz + t
      );
      roadGroup.add(m);
    }
  };

  // Shotengai x Main Alley crosswalks
  addCrosswalk(0.2, CROSS_SOUTH_Z - 3.6, true, 3.6);
  addCrosswalk(0.2, CROSS_SOUTH_Z + 3.6, true, 3.6);
  addCrosswalk(-3.6, CROSS_SOUTH_Z, false, 5.2);
  addCrosswalk(4.0, CROSS_SOUTH_Z, false, 5.2);
  // Shotengai x East Avenue crosswalks
  addCrosswalk(EAST_AVE_X, CROSS_SOUTH_Z - 4.2, true, 6.2);
  addCrosswalk(EAST_AVE_X - 4.8, CROSS_SOUTH_Z, false, 5.2);
  // Canal Blvd x Main Alley & East Ave
  addCrosswalk(6.2, CROSS_NORTH_Z + 4.2, true, 3.8);
  addCrosswalk(EAST_AVE_X, CROSS_NORTH_Z + 4.4, true, 6.2);

  // East Avenue dashed center lane line
  const dashGeo = new THREE.PlaneGeometry(0.14, 2.2);
  dashGeo.rotateX(-Math.PI * 0.5);
  for (let z = -51; z <= 6; z += 4.6) {
    if (Math.abs(z - CROSS_SOUTH_Z) < 5.5) continue;
    const dash = new THREE.Mesh(dashGeo, roadMarkingMat);
    dash.position.set(EAST_AVE_X, 0.030, z);
    roadGroup.add(dash);
  }

  // =========================================================================
  // 3. HELPERS: MODULAR BUILDINGS, LAMPS, VENDING MACHINES & TREES
  // =========================================================================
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
        intensity: 6.5,
        distance: 10.5,
        decay: 1.9,
        nightOnly: true,
        dayScale: 0.08,
      });
    }
  }

  function addSimpleTree(x, z, scale = 1.0, isPine = false) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const trunkH = 3.2 * scale;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.16 * scale, trunkH, 6),
      darkWoodMat
    );
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    g.add(trunk);

    const leafMat = isPine ? pineLeafMat : broadLeafMat;
    const cardGeo = new THREE.PlaneGeometry(1.85 * scale, 1.75 * scale);
    const count = 8;
    for (let i = 0; i < count; i++) {
      const card = new THREE.Mesh(cardGeo, leafMat);
      const ang = (i / count) * Math.PI * 2 + rng() * 0.4;
      const rad = (0.35 + rng() * 0.55) * scale;
      card.position.set(
        Math.cos(ang) * rad,
        trunkH * (0.72 + rng() * 0.48),
        Math.sin(ang) * rad
      );
      card.rotation.set((rng() - 0.5) * 0.65, ang, (rng() - 0.5) * 0.45);
      g.add(card);
    }
    staticGroup.add(g);
  }

  function addTownBuilding(cx, cz, w, d, h, yaw = 0, isShop = false) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = yaw;

    const wallMat = wallMats[Math.floor(rng() * wallMats.length)];
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Gabled kawara roof
    const ridgeH = 1.2 + rng() * 0.55;
    const halfD = (d + 0.7) * 0.5;
    const slopeLen = Math.hypot(halfD, ridgeH);
    const angle = Math.atan2(ridgeH, halfD);
    const panelGeo = new THREE.BoxGeometry(w + 0.6, 0.14, slopeLen);
    for (const sgn of [-1, 1]) {
      const slope = new THREE.Mesh(panelGeo, roofMat);
      slope.position.set(0, h + ridgeH * 0.5, sgn * halfD * 0.5);
      slope.rotation.x = sgn * angle;
      slope.castShadow = true;
      g.add(slope);
    }
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.22, 0.24), darkMetalMat);
    ridge.position.set(0, h + ridgeH + 0.05, 0);
    g.add(ridge);

    // Front (+Z) hisashi awning
    const eave = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.1, 0.72), darkWoodMat);
    eave.position.set(0, 2.75, d * 0.5 + 0.30);
    eave.rotation.x = 0.20;
    g.add(eave);

    // Ground-floor storefront / door + 2nd-floor windows (safely +0.05m proud of wall = zero Z-fighting)
    const gfLit = isShop || rng() < 0.58;
    const gfWin = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(w * 0.68, isShop ? 3.8 : 2.1), isShop ? 2.0 : 1.55),
      gfLit ? winWarmMat : winDarkMat
    );
    gfWin.position.set(0, isShop ? 1.15 : 1.35, d * 0.5 + 0.05);
    g.add(gfWin);

    if (h > 4.6) {
      const f2Lit = rng() < 0.42;
      const f2Win = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(w * 0.55, 2.2), 1.2),
        f2Lit ? winSoftMat : winDarkMat
      );
      f2Win.position.set((rng() - 0.5) * 0.5, h - 1.35, d * 0.5 + 0.05);
      g.add(f2Win);
    }

    // Shop noren curtain or hanging red lantern
    if (isShop && rng() < 0.55) {
      const noren = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.65), norenBlueMat);
      noren.position.set(0, 2.05, d * 0.5 + 0.18);
      g.add(noren);
    }

    staticGroup.add(g);
  }

  // =========================================================================
  // 4. SIGNATURE LANDMARK 1: CORNER KONBINI (24H CONVENIENCE STORE)
  //    Located on NE corner of Shotengai x Main Alley (x = 9.8, z = -14.2)
  // =========================================================================
  {
    const kg = new THREE.Group();
    kg.position.set(10.8, 0, -13.6);
    kg.rotation.y = Math.PI; // Faces -Z toward South Shotengai Crossroad!

    const w = 9.2, h = 3.8, d = 6.2;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMats[1]);
    shell.position.y = h * 0.5;
    shell.castShadow = true;
    shell.receiveShadow = true;
    kg.add(shell);

    // Bright tricolor illuminated fascia sign
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.92, 0.26), konbiniSignMat);
    fascia.position.set(0, 3.22, d * 0.5 + 0.12);
    kg.add(fascia);

    // Wide bright glowing convenience store glass front
    const glassFront = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.9, 2.45), konbiniGlassMat);
    glassFront.position.set(0, 1.32, d * 0.5 + 0.05);
    kg.add(glassFront);

    // Mullion pillars across storefront
    for (const mx of [-2.4, -0.7, 0.7, 2.4]) {
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, 0.1), darkMetalMat);
      mul.position.set(mx, 1.32, d * 0.5 + 0.08);
      kg.add(mul);
    }

    staticGroup.add(kg);

    if (lightPool) {
      lightPool.registerLight({
        position: new THREE.Vector3(10.8, 2.6, -17.8),
        color: 0xdff2ff,
        intensity: 18,
        distance: 18,
        decay: 1.8,
        nightOnly: true,
        dayScale: 0.05,
      });
    }
  }

  // =========================================================================
  // 5. SIGNATURE LANDMARK 2: TRADITIONAL CORNER IZAKAYA WITH RED LANTERNS
  //    Located on NW corner of Shotengai x Main Alley (x = -10.4, z = -13.8)
  // =========================================================================
  {
    const ig = new THREE.Group();
    ig.position.set(-10.4, 0, -13.8);
    ig.rotation.y = Math.PI; // Faces -Z toward Shotengai Crossroad!

    const w = 8.4, h = 5.4, d = 6.0;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMats[3]);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    ig.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.25, d + 1.0), roofMat);
    roof.position.set(0, h + 0.15, 0);
    ig.add(roof);

    const eave = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.12, 0.95), darkWoodMat);
    eave.position.set(0, 2.68, d * 0.5 + 0.42);
    eave.rotation.x = 0.22;
    ig.add(eave);

    const win = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.95), winWarmMat);
    win.position.set(0, 1.25, d * 0.5 + 0.05);
    ig.add(win);

    // Indigo noren doorway curtain
    const noren = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.72), norenBlueMat);
    noren.position.set(0, 2.1, d * 0.5 + 0.24);
    ig.add(noren);

    // 4 glowing red paper chochin lanterns hanging under the eave!
    for (const lx of [-2.8, -1.35, 1.35, 2.8]) {
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.42, 10), redLanternMat);
      lantern.position.set(lx, 2.26, d * 0.5 + 0.58);
      ig.add(lantern);
    }

    staticGroup.add(ig);

    if (lightPool) {
      lightPool.registerLight({
        position: new THREE.Vector3(-10.4, 2.4, -17.8),
        color: 0xff6e3b,
        intensity: 14,
        distance: 16,
        decay: 1.85,
        nightOnly: true,
      });
    }
  }

  // =========================================================================
  // 6. POPULATE SHOTENGAI, WEST BACKSTREET, EAST AVENUE & CANAL BOULEVARD
  // =========================================================================
  // South Shotengai buildings (north & south sides, avoiding intersections at x≈-38, x≈0, x≈40)
  const shotengaiXSlots = [-29.5, -21.5, 20.5, 29.0];
  for (const sx of shotengaiXSlots) {
    addTownBuilding(sx, CROSS_SOUTH_Z + 6.8, 6.8, 6.2, 5.2 + rng() * 1.4, Math.PI, true);
    addTownBuilding(sx, CROSS_SOUTH_Z - 6.8, 6.8, 6.2, 5.0 + rng() * 1.6, 0, true);
  }
  // Extra Shotengai shops north side near Main Alley
  addTownBuilding(-11.2, CROSS_SOUTH_Z - 6.8, 7.2, 6.0, 5.4, 0, true);
  addTownBuilding(11.4, CROSS_SOUTH_Z - 6.8, 7.2, 6.0, 5.2, 0, true);

  // West Backstreet houses (west & east sides, avoiding South & North crossroads)
  for (let z = -50.0; z <= 3.0; z += 7.8) {
    if (Math.abs(z - CROSS_SOUTH_Z) < 6.8) continue;
    addTownBuilding(WEST_LANE_X - 6.2, z, 6.6, 5.8, 4.9 + rng() * 1.2, Math.PI * 0.5, false);
    if (z < -28.0 || z > -13.0) {
      addTownBuilding(WEST_LANE_X + 6.2, z, 6.4, 5.6, 5.0 + rng() * 1.1, -Math.PI * 0.5, false);
    }
  }

  // East Town Avenue buildings (west side & east side outside Pocket Park z ∈ [-42, -26])
  for (let z = -49.0; z <= 5.0; z += 8.4) {
    if (Math.abs(z - CROSS_SOUTH_Z) < 7.2) continue;
    addTownBuilding(EAST_AVE_X - 7.4, z, 7.2, 6.4, 5.6 + rng() * 2.2, Math.PI * 0.5, true);
    if (z < -43.5 || z > -25.0) {
      addTownBuilding(EAST_AVE_X + 7.6, z, 7.4, 6.4, 5.8 + rng() * 2.4, -Math.PI * 0.5, true);
    }
  }

  // South side of North Canal Boulevard (avoiding Main Alley x≈6, West Lane x=-38, East Ave x=40)
  for (const cx of [-29.0, -20.5, -11.5, -3.0, 16.5, 25.0, 32.5]) {
    addTownBuilding(cx, CROSS_NORTH_Z + 7.2, 7.2, 6.2, 5.2 + rng() * 1.5, Math.PI, false);
  }

  // Japanese Beverage Vending Machines across town corners!
  addVendingMachine(-4.8, CROSS_SOUTH_Z + 3.45, Math.PI, false);
  addVendingMachine(-3.7, CROSS_SOUTH_Z + 3.45, Math.PI, true);
  addVendingMachine(16.2, CROSS_SOUTH_Z - 3.45, 0, false);
  addVendingMachine(WEST_LANE_X + 2.95, -32.0, -Math.PI * 0.5, true);
  addVendingMachine(EAST_AVE_X + 4.1, -27.2, -Math.PI * 0.5, false);
  addVendingMachine(EAST_AVE_X - 4.1, -46.0, Math.PI * 0.5, true);
  addVendingMachine(-6.5, CROSS_NORTH_Z + 3.7, Math.PI, false);

  // Town Streetlamps along every avenue (all pooled into 6 GPU PointLights!)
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

  // =========================================================================
  // 7. HORI RAIN CANAL & TRADITIONAL ARCHED BRIDGE (z = -64.5, bridge x = -14)
  // =========================================================================
  {
    const canalW = 114.0;
    const canalD = 7.4;

    // Dark mirror-like rainwater canal surface
    const canalWaterMat = new THREE.MeshStandardMaterial({
      color: 0x0b1420,
      roughness: 0.05,
      metalness: 0.18,
      envMapIntensity: 1.45,
    });
    const waterGeo = new THREE.PlaneGeometry(canalW, canalD);
    waterGeo.rotateX(-Math.PI * 0.5);
    const canalWater = new THREE.Mesh(waterGeo, canalWaterMat);
    canalWater.position.set(2, -0.62, CANAL_Z);
    roadGroup.add(canalWater);

    // Stone embankment walls (south & north banks)
    const bankGeo = new THREE.BoxGeometry(canalW, 1.0, 0.65);
    const southBank = new THREE.Mesh(bankGeo, stoneShrineMat);
    southBank.position.set(2, -0.42, CANAL_Z + canalD * 0.5);
    staticGroup.add(southBank);

    const northBank = new THREE.Mesh(bankGeo, stoneShrineMat);
    northBank.position.set(2, -0.42, CANAL_Z - canalD * 0.5);
    staticGroup.add(northBank);

    // Riverside safety railings along Canal Boulevard (with opening at BRIDGE_X)
    const railSegments = [
      { x0: -48, x1: BRIDGE_X - 2.3 },
      { x0: BRIDGE_X + 2.3, x1: 52 },
    ];
    for (const seg of railSegments) {
      const len = seg.x1 - seg.x0;
      const cx = (seg.x0 + seg.x1) * 0.5;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.06), darkMetalMat);
      topBar.position.set(cx, 0.92, CANAL_Z + canalD * 0.5 - 0.05);
      staticGroup.add(topBar);

      const midBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.04), darkMetalMat);
      midBar.position.set(cx, 0.52, CANAL_Z + canalD * 0.5 - 0.05);
      staticGroup.add(midBar);

      const postCount = Math.floor(len / 3.2);
      for (let i = 0; i <= postCount; i++) {
        const px = seg.x0 + (len * i) / Math.max(1, postCount);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.96, 0.07), darkMetalMat);
        post.position.set(px, 0.48, CANAL_Z + canalD * 0.5 - 0.05);
        staticGroup.add(post);
      }
    }

    // Arched Stone & Vermilion Timber Bridge (hashi) at x = BRIDGE_X (-14)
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

      // Vermilion bridge railings on left & right sides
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
        intensity: 14,
        distance: 16,
        decay: 1.85,
        nightOnly: true,
      });
    }

    // Overhanging canal-side trees along the northern embankment
    for (const tx of [-42, -32, 0, 12, 24, 38, 48]) {
      addSimpleTree(tx, CANAL_Z - 4.8, 1.2 + rng() * 0.35, rng() < 0.45);
    }
  }

  // =========================================================================
  // 8. INARI HILLSIDE SHINTO SHRINE PLAZA (x = -14, z = -70 .. -85)
  // =========================================================================
  {
    // Stone terrace & sando walkway
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(24, 0.12, 16), stoneShrineMat);
    plaza.position.set(BRIDGE_X, -0.01, -77.5);
    plaza.receiveShadow = true;
    staticGroup.add(plaza);

    // Iconic Vermilion Torii Gate at entrance (z = -71.5)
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

    // Flanking Stone Toro Lanterns along the sando approach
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

    // Wooden Shinto Haiden Pavilion at back of plaza (z = -84.2)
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

    // Sweeping wide shrine roof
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
        intensity: 16,
        distance: 19,
        decay: 1.8,
        nightOnly: true,
      });
    }

    // Sacred shrine cedar/pine grove framing the plaza
    for (const [tx, tz] of [
      [-26, -73], [-25, -81], [-22, -88], [-14, -90], [-5, -88], [-2, -80], [-2, -73],
    ]) {
      addSimpleTree(tx, tz, 1.35 + rng() * 0.4, true);
    }
  }

  // =========================================================================
  // 9. SAKURA POCKET PARK (East side of East Avenue: x = 44..56, z = -41..-27)
  // =========================================================================
  {
    const parkGround = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.08, 15.0), stoneShrineMat);
    parkGround.position.set(50.2, 0.0, -34.2);
    parkGround.receiveShadow = true;
    staticGroup.add(parkGround);

    // Perimeter low block wall on north/south/east edges
    const wallE = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.3, 15.0), blockMat);
    wallE.position.set(56.8, 0.65, -34.2);
    staticGroup.add(wallE);

    // 3 wooden benches
    for (const bz of [-38.5, -34.0, -29.5]) {
      const bench = new THREE.Group();
      bench.position.set(53.2, 0.04, bz);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 1.65), darkWoodMat);
      seat.position.y = 0.44;
      bench.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 1.65), darkWoodMat);
      back.position.set(0.22, 0.68, 0);
      bench.add(back);
      staticGroup.add(bench);
    }

    addTownStreetlamp(49.5, -34.2, Math.PI, 0xffb262, 15);
    addSimpleTree(54.2, -39.2, 1.25, false);
    addSimpleTree(54.5, -28.8, 1.15, true);
    addSimpleTree(46.8, -39.5, 1.10, false);
  }

  // =========================================================================
  // 10. DISTANT JAPANESE CITY SKYLINE & RED/WHITE STEEL RADIO TOWER
  // =========================================================================
  {
    const skylineRng = createRng(8842);
    for (let i = 0; i < 38; i++) {
      const angle = (i / 38) * Math.PI * 2 + (skylineRng() - 0.5) * 0.12;
      const dist = 78 + skylineRng() * 92;
      const bx = Math.cos(angle) * dist;
      const bz = -36 + Math.sin(angle) * dist;
      const bw = 9 + skylineRng() * 14;
      const bd = 9 + skylineRng() * 14;
      const bh = 14 + skylineRng() * 32;

      const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), skylineTowerMat);
      tower.position.set(bx, bh * 0.5 - 0.5, bz);
      tower.rotation.y = (skylineRng() - 0.5) * 0.4;
      staticGroup.add(tower);

      // Rooftop water tank / penthouse silhouette
      const pent = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.35, 2.6, bd * 0.35),
        darkMetalMat
      );
      pent.position.set(bx, bh + 0.8, bz);
      staticGroup.add(pent);

      // Occasional red aviation beacon on tallest towers
      if (bh > 34) {
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), beaconRedMat);
        beacon.position.set(bx, bh + 2.6, bz);
        staticGroup.add(beacon);
      }
    }

    // Iconic Japanese Red-and-White Steel Communications Tower (Tokyo Tower silhouette!)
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
    // Main observation deck box
    const deck1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.6, 8.2), towerWhiteMat);
    deck1.position.y = 33;
    radioTower.add(deck1);
    const deckGlow = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.3, 8.5), winWarmMat);
    deckGlow.position.y = 33;
    radioTower.add(deckGlow);

    const tipBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), beaconRedMat);
    tipBeacon.position.y = 77.5;
    radioTower.add(tipBeacon);

    staticGroup.add(radioTower);
  }

  function setNightFactor(nightFactor) {
    const f = Math.max(0, nightFactor);
    const dayMode = f < 0.2;
    winWarmMat.emissiveIntensity = 3.2 * f;
    winSoftMat.emissiveIntensity = 1.9 * f;
    winWarmMat.color.setHex(dayMode ? 0x16202e : 0x4a311c);
    winSoftMat.color.setHex(dayMode ? 0x182230 : 0x3f3224);

    konbiniSignMat.emissiveIntensity = 0.25 + 1.55 * f;
    konbiniGlassMat.emissiveIntensity = 0.20 + 2.1 * f;
    redLanternMat.emissiveIntensity = 0.15 + 4.6 * f;
    stoneLanternGlowMat.emissiveIntensity = 0.1 + 5.2 * f;
    streetBulbMat.emissiveIntensity = 12.0 * f;
    vendBlueMat.emissiveIntensity = 0.35 + 1.65 * f;
    vendRedMat.emissiveIntensity = 0.35 + 1.55 * f;
    skylineTowerMat.emissiveIntensity = 1.65 * Math.max(0, f - 0.15);
    beaconRedMat.emissiveIntensity = 1.5 + 7.5 * f;

    const showSprites = f > 0.12;
    for (let i = 0; i < dynamicSprites.length; i++) {
      const ds = dynamicSprites[i];
      ds.sprite.visible = showSprites;
      ds.sprite.material.opacity = ds.baseOpacity * Math.min(1.25, f);
    }
  }

  return {
    staticGroup,
    roadGroup,
    setNightFactor,
  };
}
