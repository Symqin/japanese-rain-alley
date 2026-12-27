import * as THREE from 'three';
import {
  getRoadFrame,
  roadToWorld,
  createRng,
} from '../roadPath.js';

/**
 * Custom parabolic catenary curve for realistic hanging power & telecom wires.
 */
class CatenaryCurve extends THREE.Curve {
  constructor(p0, p1, sag) {
    super();
    this.p0 = p0.clone();
    this.p1 = p1.clone();
    this.sag = sag;
  }

  getPoint(t, optionalTarget = new THREE.Vector3()) {
    optionalTarget.lerpVectors(this.p0, this.p1, t);
    optionalTarget.y -= 4 * this.sag * t * (1 - t);
    return optionalTarget;
  }
}

/**
 * Lightweight merger for indexed/non-indexed BufferGeometries sharing a material.
 * Keeps wire network draw calls minimal while preserving 3D tubular geometry.
 */
function mergeSimpleGeometries(geometries) {
  if (!geometries.length) return null;

  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geometries) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  let vertOffset = 0;
  let idxOffset = 0;

  for (const g of geometries) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    positions.set(pos.array, vertOffset * 3);
    if (norm) {
      normals.set(norm.array, vertOffset * 3);
    }

    if (g.index) {
      const idxArr = g.index.array;
      for (let i = 0; i < idxArr.length; i++) {
        indices[idxOffset + i] = idxArr[i] + vertOffset;
      }
      idxOffset += idxArr.length;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[idxOffset + i] = i + vertOffset;
      }
      idxOffset += pos.count;
    }

    vertOffset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function cloneTexture(tex, repeatX = 1, repeatY = 1) {
  if (!tex) return null;
  const cloned = tex.clone();
  cloned.wrapS = THREE.RepeatWrapping;
  cloned.wrapT = THREE.RepeatWrapping;
  cloned.repeat.set(repeatX, repeatY);
  cloned.needsUpdate = true;
  return cloned;
}

/**
 * Procedural weathered yellow-and-black Japanese utility pole hazard band texture.
 */
function createWarningWrapTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Base muted weathered safety yellow
  ctx.fillStyle = '#d9ac28';
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal black chevron stripes
  ctx.fillStyle = '#1b1c1e';
  const stripeW = 34;
  for (let i = -256; i < 512; i += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + stripeW, 0);
    ctx.lineTo(i + stripeW + 256, 256);
    ctx.lineTo(i + 256, 256);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle top/bottom reflective white trim borders
  ctx.fillStyle = '#c8c4b8';
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillRect(0, 246, 256, 10);

  // Rain grime & weathering overlay
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(20, 22, 24, 0.30)');
  grad.addColorStop(0.25, 'rgba(30, 28, 22, 0.08)');
  grad.addColorStop(0.75, 'rgba(25, 25, 22, 0.12)');
  grad.addColorStop(1, 'rgba(15, 16, 18, 0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Fine water streak marks
  ctx.fillStyle = 'rgba(18, 20, 22, 0.16)';
  for (let x = 8; x < 256; x += 19) {
    ctx.fillRect(x, 0, 2 + (x % 3), 180 + ((x * 13) % 76));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Procedural Japanese vertical pole street-address / utility ID plate texture.
 */
function createAddressPlateTexture(blockNum, lotNum) {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  // Slightly weathered off-white enamel plate
  ctx.fillStyle = '#dddad0';
  ctx.fillRect(0, 0, 96, 320);

  // Subtle dark border & corner rust
  ctx.strokeStyle = '#384654';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 88, 312);

  // Top blue municipal header band
  ctx.fillStyle = '#244b7a';
  ctx.fillRect(8, 8, 80, 46);
  ctx.fillStyle = '#e8e6de';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('桜町', 48, 32);

  // Vertical block numbers
  ctx.fillStyle = '#1b2430';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(`${blockNum}`, 48, 92);
  ctx.fillText('丁', 48, 126);
  ctx.fillText('目', 48, 158);

  // Divider
  ctx.fillStyle = '#244b7a';
  ctx.fillRect(18, 182, 60, 3);

  // Lot & pole code
  ctx.fillStyle = '#20262e';
  ctx.font = 'bold 24px monospace';
  ctx.fillText(`${lotNum}`, 48, 218);
  ctx.font = '15px monospace';
  ctx.fillStyle = '#4a525c';
  ctx.fillText(`N-${blockNum}${lotNum}`, 48, 268);

  // Rain dirt gradient
  const grime = ctx.createLinearGradient(0, 0, 0, 320);
  grime.addColorStop(0, 'rgba(30,28,24,0.18)');
  grime.addColorStop(0.5, 'rgba(30,28,24,0.04)');
  grime.addColorStop(1, 'rgba(20,18,16,0.28)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 0, 96, 320);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build a stacked porcelain bell insulator mesh group.
 */
function createBellInsulator(porcelainMat, metalMat) {
  const g = new THREE.Group();
  const pin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.016, 0.14, 6),
    metalMat
  );
  pin.position.y = 0.05;
  g.add(pin);

  const skirtLower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.054, 0.045, 10),
    porcelainMat
  );
  skirtLower.position.y = 0.11;
  g.add(skirtLower);

  const skirtUpper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.044, 0.04, 10),
    porcelainMat
  );
  skirtUpper.position.y = 0.15;
  g.add(skirtUpper);

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.028, 8, 6),
    porcelainMat
  );
  cap.position.y = 0.175;
  g.add(cap);

  return g;
}

/**
 * Create utility poles (denchu), crisscrossing catenary power/telecom wires,
 * house drop wires, and retro residential streetlights.
 */
export function createUtilities(textures = {}, houseDropAnchors = [], lightPool = null) {
  const group = new THREE.Group();
  group.name = 'Utilities';

  const rng = createRng(4091);

  // Shared PBR materials
  const poleConcreteMap = cloneTexture(textures.concreteGutter?.map, 2, 10);
  const poleConcreteRough = cloneTexture(textures.concreteGutter?.roughnessMap, 2, 10);
  const poleConcreteNormal = cloneTexture(textures.concreteGutter?.normalMap, 2, 10);

  const concretePoleMat = new THREE.MeshStandardMaterial({
    color: 0x8b8e90,
    map: poleConcreteMap,
    roughnessMap: poleConcreteRough,
    normalMap: poleConcreteNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.72,
    metalness: 0.04,
  });

  const rustyMap = cloneTexture(textures.rustyMetal?.map, 2, 2);
  const rustyRough = cloneTexture(textures.rustyMetal?.roughnessMap, 2, 2);
  const rustyNormal = cloneTexture(textures.rustyMetal?.normalMap, 2, 2);

  const galvSteelMat = new THREE.MeshStandardMaterial({
    color: 0x7e858c,
    map: rustyMap,
    roughnessMap: rustyRough,
    normalMap: rustyNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.52,
    metalness: 0.68,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f35,
    roughness: 0.48,
    metalness: 0.62,
  });

  const transformerMat = new THREE.MeshStandardMaterial({
    color: 0x6c757d,
    map: rustyMap,
    roughnessMap: rustyRough,
    roughness: 0.56,
    metalness: 0.45,
  });

  const porcelainWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xdcdad2,
    roughness: 0.22,
    metalness: 0.05,
  });

  const porcelainBrownMat = new THREE.MeshStandardMaterial({
    color: 0x5c3626,
    roughness: 0.24,
    metalness: 0.08,
  });

  const spliceBoxMat = new THREE.MeshStandardMaterial({
    color: 0x1d2024,
    roughness: 0.46,
    metalness: 0.25,
  });

  const hoodOuterMat = new THREE.MeshStandardMaterial({
    color: 0x252d36,
    map: rustyMap,
    roughness: 0.44,
    metalness: 0.58,
  });

  const hoodInnerMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d4,
    emissive: 0xffa84a,
    emissiveIntensity: 1.6,
    roughness: 0.3,
    metalness: 0.1,
    side: THREE.BackSide, // Inside face only so it never Z-fights through the outer metal hood!
  });

  const warningWrapTex = createWarningWrapTexture();
  const warningWrapMat = new THREE.MeshStandardMaterial({
    map: warningWrapTex,
    roughness: 0.55,
    metalness: 0.05,
  });

  // Wire materials: razor-sharp dark silhouette against sunset clouds
  const hvWireMat = new THREE.MeshStandardMaterial({
    color: 0x14171c,
    roughness: 0.45,
    metalness: 0.35,
  });

  const telecomWireMat = new THREE.MeshStandardMaterial({
    color: 0x181a1f,
    roughness: 0.55,
    metalness: 0.2,
  });

  // Utility pole layout along the curving alley
  const poleSpecs = [
    { s: -6.5, side: -1, height: 10.1, hasStreetLight: true, hasPointLight: false, hasTransformer: false, isHero: false },
    { s: 13.5, side: -1, height: 10.45, hasStreetLight: true, hasPointLight: true, hasTransformer: true, isHero: true },
    { s: 28.0, side: 1, height: 10.2, hasStreetLight: true, hasPointLight: true, hasTransformer: false, isHero: false },
    { s: 42.5, side: -1, height: 10.55, hasStreetLight: true, hasPointLight: true, hasTransformer: true, isHero: false },
    { s: 58.0, side: 1, height: 10.05, hasStreetLight: true, hasPointLight: true, hasTransformer: true, isHero: false },
    { s: 74.0, side: -1, height: 10.25, hasStreetLight: false, hasPointLight: false, hasTransformer: false, isHero: false },
    { s: 86.0, side: 1, height: 9.85, hasStreetLight: false, hasPointLight: false, hasTransformer: false, isHero: false },
  ];

  const polesData = [];
  const streetLights = [];

  for (let i = 0; i < poleSpecs.length; i++) {
    const spec = poleSpecs[i];
    const frame = getRoadFrame(spec.s);
    const offset = spec.side * 1.98;
    const basePos = roadToWorld(spec.s, offset, 0);

    // Direction pointing INTO the alley from the pole
    const inward = frame.right.clone().multiplyScalar(-spec.side).normalize();
    // Orient poleGroup so local +Z aligns with inward (toward road centerline)
    const poleYaw = Math.atan2(inward.x, inward.z);

    const poleGroup = new THREE.Group();
    poleGroup.position.copy(basePos);
    poleGroup.rotation.y = poleYaw;
    group.add(poleGroup);

    const h = spec.height;
    const bury = 0.25;
    const rBase = 0.15;
    const rTop = 0.095;

    // Helper: pole shaft radius at height y
    const radiusAtY = (y) => {
      const t = Math.max(0, Math.min(1, (y + bury) / (h + bury)));
      return rBase + (rTop - rBase) * t;
    };

    // 1. Main tapered concrete pole shaft (y = -0.25 to h)
    const shaftGeo = new THREE.CylinderGeometry(rTop, rBase, h + bury, 14, 1);
    const shaft = new THREE.Mesh(shaftGeo, concretePoleMat);
    shaft.position.y = (h - bury) * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    poleGroup.add(shaft);

    // Pole top rain cap
    const topCap = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop * 0.92, rTop * 1.06, 0.08, 12),
      galvSteelMat
    );
    topCap.position.y = h + 0.03;
    poleGroup.add(topCap);

    // Concrete base collar grounding firmly into gutter edge
    const baseCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(rBase + 0.02, rBase + 0.045, 0.24, 12),
      concretePoleMat
    );
    baseCollar.position.y = 0.02;
    baseCollar.receiveShadow = true;
    poleGroup.add(baseCollar);

    // 2. Iconic yellow-and-black diagonal hazard warning wrap (y = 1.12 to 1.98)
    const wrapBot = 1.12;
    const wrapTop = 1.98;
    const wrapGeo = new THREE.CylinderGeometry(
      radiusAtY(wrapTop) + 0.005,
      radiusAtY(wrapBot) + 0.005,
      wrapTop - wrapBot,
      14,
      1,
      true
    );
    const wrapMesh = new THREE.Mesh(wrapGeo, warningWrapMat);
    wrapMesh.position.y = (wrapBot + wrapTop) * 0.5;
    poleGroup.add(wrapMesh);

    // 3. White Japanese street address / pole ID plate (y ≈ 2.02–2.44) facing alley (+Z)
    const plateTex = createAddressPlateTexture(2 + (i % 3), 11 + i * 3);
    const plateMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.42,
      metalness: 0.12,
    });
    const plateY = 2.24;
    const plateR = radiusAtY(plateY);
    const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.42, 0.012), plateMat);
    plateMesh.position.set(0, plateY, plateR + 0.01);
    poleGroup.add(plateMesh);

    // Mounting straps for address plate
    for (const sy of [plateY - 0.17, plateY + 0.17]) {
      const strap = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusAtY(sy) + 0.008, radiusAtY(sy) + 0.008, 0.018, 12),
        galvSteelMat
      );
      strap.position.y = sy;
      poleGroup.add(strap);
    }

    // 4. Alternating galvanized climbing step pegs (y = 2.45 to 8.35)
    // Placed on local +/-X sides (along alley tangent)
    const pegGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.17, 6);
    pegGeo.rotateZ(Math.PI * 0.5);
    const pegTipGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.04, 6);
    let pegFlip = 1;
    for (let py = 2.5; py <= 8.35; py += 0.44) {
      const pr = radiusAtY(py);
      const peg = new THREE.Mesh(pegGeo, galvSteelMat);
      peg.position.set(pegFlip * (pr + 0.07), py, 0);
      poleGroup.add(peg);

      const tip = new THREE.Mesh(pegTipGeo, galvSteelMat);
      tip.position.set(pegFlip * (pr + 0.15), py + 0.018, 0);
      poleGroup.add(tip);
      pegFlip *= -1;
    }

    // 5. Dark steel vertical conduit pipes strapped to back/side of pole
    const conduitTop = 6.65;
    const conduit1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, conduitTop + 0.2, 8),
      darkSteelMat
    );
    conduit1.position.set(0.085, (conduitTop - 0.2) * 0.5, -0.115);
    poleGroup.add(conduit1);

    const conduit2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, conduitTop - 0.6, 6),
      darkSteelMat
    );
    conduit2.position.set(-0.095, (conduitTop - 0.8) * 0.5, -0.105);
    poleGroup.add(conduit2);

    // Periodic conduit tie bands
    for (let by = 0.9; by < conduitTop; by += 1.35) {
      const br = radiusAtY(by) + 0.012;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(br, br, 0.022, 12),
        darkSteelMat
      );
      band.position.y = by;
      poleGroup.add(band);
    }

    // 6. Upper galvanized steel crossarms (udegi) oriented perpendicular to alley
    // In poleGroup local space, +Z is inward toward alley, -Z is toward house wall,
    // so crossarm extending along Z sits perpendicular to the alley tangent!
    const upperArmY = h - 0.65;  // ~9.4m
    const lowerArmY = h - 1.48;  // ~8.6m
    const upperPinsWorld = [];
    const lowerPinsWorld = [];
    const telecomPinsWorld = [];

    const addCrossarm = (armY, armLen, zShift, pinOffsets, isUpper, outWorldPins) => {
      // Steel mounting collar
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusAtY(armY) + 0.018, radiusAtY(armY) + 0.018, 0.09, 12),
        galvSteelMat
      );
      collar.position.y = armY;
      poleGroup.add(collar);

      // Horizontal steel channel beam extending along local Z (cross-alley)
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(0.065, 0.075, armLen),
        galvSteelMat
      );
      beam.position.set(0.055, armY, zShift);
      beam.castShadow = true;
      poleGroup.add(beam);

      // Diagonal V-brace struts supporting crossarm
      const braceStart = new THREE.Vector3(0.04, armY - 0.52, 0);
      for (const bz of [zShift - armLen * 0.34, zShift + armLen * 0.34]) {
        const braceEnd = new THREE.Vector3(0.055, armY - 0.02, bz);
        const diff = new THREE.Vector3().subVectors(braceEnd, braceStart);
        const len = diff.length();
        const strut = new THREE.Mesh(
          new THREE.BoxGeometry(0.022, len, 0.022),
          galvSteelMat
        );
        strut.position.copy(braceStart).addScaledVector(diff, 0.5);
        strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
        poleGroup.add(strut);
      }

      // Porcelain bell insulators on the crossarm
      const insMat = isUpper ? porcelainWhiteMat : porcelainBrownMat;
      for (const pz of pinOffsets) {
        const ins = createBellInsulator(insMat, galvSteelMat);
        ins.position.set(0.055, armY + 0.035, zShift + pz);
        poleGroup.add(ins);

        const localTip = new THREE.Vector3(0.055, armY + 0.21, zShift + pz);
        poleGroup.updateMatrixWorld(true);
        outWorldPins.push(localTip.applyMatrix4(poleGroup.matrixWorld));
      }
    };

    // Upper crossarm: 3 high-voltage insulators
    addCrossarm(upperArmY, 1.56, 0.22, [-0.64, 0.0, 0.64], true, upperPinsWorld);
    // Secondary crossarm: 2-3 distribution insulators
    addCrossarm(lowerArmY, 1.32, 0.16, [-0.52, 0.52], false, lowerPinsWorld);

    // 7. Cylindrical grey distribution transformer (henatsuki) on 3 poles
    if (spec.hasTransformer) {
      const txY = 7.45;
      const txGroup = new THREE.Group();
      // Mount slightly toward alley/side so it silhouettes well
      txGroup.position.set(0.24, txY, -0.26);
      poleGroup.add(txGroup);

      // Heavy steel pole straps & bracket
      for (const sy of [-0.26, 0.26]) {
        const strap = new THREE.Mesh(
          new THREE.CylinderGeometry(radiusAtY(txY + sy) + 0.02, radiusAtY(txY + sy) + 0.02, 0.05, 12),
          galvSteelMat
        );
        strap.position.y = txY + sy;
        poleGroup.add(strap);

        const lug = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.18), galvSteelMat);
        lug.position.set(0.12, txY + sy, -0.12);
        poleGroup.add(lug);
      }

      // Main transformer drum
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.23, 0.22, 0.78, 16),
        transformerMat
      );
      drum.castShadow = true;
      txGroup.add(drum);

      // Top lid rim
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.25, 0.05, 16),
        transformerMat
      );
      lid.position.y = 0.40;
      txGroup.add(lid);

      // Cooling fins on transformer sides
      for (let f = 0; f < 4; f++) {
        const ang = (f / 4) * Math.PI * 2 + 0.4;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.52, 0.08), transformerMat);
        fin.position.set(Math.cos(ang) * 0.24, 0, Math.sin(ang) * 0.24);
        fin.rotation.y = -ang;
        txGroup.add(fin);
      }

      // Ceramic HV bushings on top + curved feeder jumper wires up to lower crossarm
      for (const bx of [-0.09, 0.09]) {
        const bushing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.032, 0.22, 8),
          porcelainBrownMat
        );
        bushing.position.set(bx, 0.52, 0.02);
        bushing.rotation.z = bx * -1.4;
        txGroup.add(bushing);

        const leadStart = new THREE.Vector3(0.24 + bx, txY + 0.62, -0.24);
        const leadMid = new THREE.Vector3(0.18 + bx * 1.4, txY + 0.98, -0.05);
        const leadEnd = new THREE.Vector3(0.055, lowerArmY + 0.05, bx > 0 ? 0.48 : -0.28);
        const leadCurve = new THREE.CatmullRomCurve3([leadStart, leadMid, leadEnd]);
        const leadWire = new THREE.Mesh(
          new THREE.TubeGeometry(leadCurve, 10, 0.011, 4, false),
          hvWireMat
        );
        poleGroup.add(leadWire);
      }
    }

    // 8. Mid-height telecom mounting brackets & fiber splice box (y ≈ 6.3–6.8m)
    const teleY = 6.55 + (rng() - 0.5) * 0.22;
    const teleArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.055, 0.96),
      galvSteelMat
    );
    teleArm.position.set(-0.04, teleY, 0.14);
    poleGroup.add(teleArm);

    const teleCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusAtY(teleY) + 0.016, radiusAtY(teleY) + 0.016, 0.08, 12),
      galvSteelMat
    );
    teleCollar.position.y = teleY;
    poleGroup.add(teleCollar);

    // Vertical 4-spool secondary rack bracket on alley-facing side for house drops
    const rackBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.54, 0.05), galvSteelMat);
    rackBar.position.set(0, teleY - 0.35, radiusAtY(teleY) + 0.05);
    poleGroup.add(rackBar);

    for (let r = 0; r < 4; r++) {
      const sy = teleY - 0.15 - r * 0.14;
      const spool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.05, 8),
        porcelainWhiteMat
      );
      spool.position.set(0, sy, radiusAtY(sy) + 0.09);
      poleGroup.add(spool);
    }

    // Black cylindrical telecom fiber splice closure box hanging beside the bracket
    const spliceBox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.44, 10),
      spliceBoxMat
    );
    spliceBox.rotation.x = Math.PI * 0.5;
    spliceBox.position.set(-0.18, teleY - 0.08, 0.32);
    poleGroup.add(spliceBox);

    // Record 5 world-space telecom attachment pins
    poleGroup.updateMatrixWorld(true);
    const localTeleOffsets = [
      new THREE.Vector3(-0.04, teleY + 0.04, -0.28),
      new THREE.Vector3(-0.04, teleY + 0.04, 0.02),
      new THREE.Vector3(-0.04, teleY + 0.04, 0.30),
      new THREE.Vector3(-0.04, teleY + 0.04, 0.54),
      new THREE.Vector3(0.0, teleY - 0.28, radiusAtY(teleY) + 0.10),
    ];
    for (const lp of localTeleOffsets) {
      telecomPinsWorld.push(lp.clone().applyMatrix4(poleGroup.matrixWorld));
    }

    // 9. Retro Japanese Alley Streetlight (y ≈ 4.9m, reaching ~0.85m into alley)
    if (spec.hasStreetLight) {
      const lampMountY = 4.88;
      const lampR = radiusAtY(lampMountY);

      // Pole mounting collar bands for lamp bracket
      for (const dy of [-0.14, 0.14]) {
        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(lampR + 0.015, lampR + 0.015, 0.032, 12),
          galvSteelMat
        );
        band.position.y = lampMountY + dy;
        poleGroup.add(band);
      }

      // Curved swan-neck galvanized steel pipe reaching ~0.85m out over alley (+Z)
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, lampMountY - 0.04, lampR),
        new THREE.Vector3(0, lampMountY + 0.16, lampR + 0.24),
        new THREE.Vector3(0, lampMountY + 0.26, lampR + 0.58),
        new THREE.Vector3(0, lampMountY + 0.14, lampR + 0.84),
      ]);
      const armPipe = new THREE.Mesh(
        new THREE.TubeGeometry(armCurve, 14, 0.019, 8, false),
        galvSteelMat
      );
      armPipe.castShadow = false;
      poleGroup.add(armPipe);

      // Diagonal under-brace bar
      const braceP0 = new THREE.Vector3(0, lampMountY - 0.16, lampR + 0.01);
      const braceP1 = new THREE.Vector3(0, lampMountY + 0.20, lampR + 0.44);
      const braceDiff = new THREE.Vector3().subVectors(braceP1, braceP0);
      const lampBrace = new THREE.Mesh(
        new THREE.CylinderGeometry(0.009, 0.009, braceDiff.length(), 6),
        galvSteelMat
      );
      lampBrace.position.copy(braceP0).addScaledVector(braceDiff, 0.5);
      lampBrace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), braceDiff.normalize());
      poleGroup.add(lampBrace);

      // Lamp fixture head at tip of swan-neck
      const headX = 0;
      const headY = lampMountY + 0.09;
      const headZ = lampR + 0.85;

      const headGroup = new THREE.Group();
      headGroup.position.set(headX, headY, headZ);
      poleGroup.add(headGroup);

      // Neck socket housing
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.055, 0.10, 10),
        hoodOuterMat
      );
      neck.position.y = 0.04;
      headGroup.add(neck);

      // Retro fluted conical enameled metal hood
      const hoodOuter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.22, 0.12, 16, 1, true),
        hoodOuterMat
      );
      hoodOuter.position.y = -0.04;
      headGroup.add(hoodOuter);

      // Bright warm reflective enamel underside (separated cleanly inside outer hood)
      const hoodInner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.050, 0.202, 0.110, 16, 1, true),
        hoodInnerMat
      );
      hoodInner.position.y = -0.046;
      headGroup.add(hoodInner);

      // Frosted glass bulb / rounded retro lantern diffuser with HDR amber emissive
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xffd79a,
        emissive: 0xffb355,
        emissiveIntensity: 14.0,
        roughness: 0.25,
        metalness: 0.0,
      });
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.088, 12, 10),
        bulbMat
      );
      bulb.scale.set(1.0, 1.25, 1.0);
      bulb.position.y = -0.105;
      headGroup.add(bulb);

      // Additive optical glow sprites
      let glowSprite = null;
      let innerGlowSprite = null;
      if (textures.glowSprite) {
        const outerSpriteMat = new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: 0xff9f45,
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        glowSprite = new THREE.Sprite(outerSpriteMat);
        glowSprite.position.y = -0.11;
        glowSprite.scale.set(1.85, 1.85, 1);
        headGroup.add(glowSprite);

        const innerSpriteMat = new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: 0xffd592,
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        innerGlowSprite = new THREE.Sprite(innerSpriteMat);
        innerGlowSprite.position.y = -0.11;
        innerGlowSprite.scale.set(0.72, 0.72, 1);
        headGroup.add(innerGlowSprite);
      }

      // Register warm streetlight into dynamic LightPool (zero fixed per-pixel shader overhead!)
      poleGroup.updateMatrixWorld(true);
      const worldLightPos = new THREE.Vector3(0, -0.26, 0).applyMatrix4(headGroup.matrixWorld);
      if (spec.hasPointLight && lightPool) {
        lightPool.registerLight({
          position: worldLightPos,
          color: 0xff9d42,
          intensity: spec.isHero ? 16.5 : 15.0,
          distance: 18,
          decay: 1.85,
          nightOnly: true,
        });
      }

      streetLights.push({
        light: null,
        position: worldLightPos,
        s: spec.s,
        side: spec.side,
        bulbMaterial: bulbMat,
        glowSprite,
        innerGlowSprite,
        baseIntensity: spec.isHero ? 16.5 : 15.0,
        phase: rng() * Math.PI * 2,
      });
    }

    polesData.push({
      spec,
      basePos,
      upperPins: upperPinsWorld,
      lowerPins: lowerPinsWorld,
      telecomPins: telecomPinsWorld,
    });
  }

  // =========================================================================
  // COMPLEX CRISSCROSSING POWER LINES, TELECOM BUNDLES & HOUSE DROP WIRES
  // =========================================================================
  const hvWireGeoms = [];
  const telecomWireGeoms = [];

  const addWire = (p0, p1, sag, radius, targetArr, tubularSegs = 14, radialSegs = 4) => {
    if (p0.distanceToSquared(p1) < 0.04) return;
    const curve = new CatenaryCurve(p0, p1, sag);
    const geom = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
    targetArr.push(geom);
  };

  // A. Pole-to-pole spanning wires
  for (let i = 0; i < polesData.length - 1; i++) {
    const a = polesData[i];
    const b = polesData[i + 1];
    const spanDist = a.basePos.distanceTo(b.basePos);
    const baseSag = Math.max(0.32, Math.min(0.88, spanDist * 0.032));

    // 3 Upper high-voltage lines (note: when sides flip, reverse pin order slightly or let them cross naturally!)
    for (let k = 0; k < 3; k++) {
      const pA = a.upperPins[k];
      const pB = b.upperPins[a.spec.side === b.spec.side ? k : 2 - k];
      addWire(pA, pB, baseSag * (0.92 + k * 0.08), 0.014, hvWireGeoms, 16, 4);
    }

    // 2 Secondary upper distribution lines
    for (let k = 0; k < 2; k++) {
      const pA = a.lowerPins[k];
      const pB = b.lowerPins[a.spec.side === b.spec.side ? k : 1 - k];
      addWire(pA, pB, baseSag * (1.05 + k * 0.12), 0.013, hvWireGeoms, 14, 4);
    }

    // 5 Mid-level telecom / coaxial bundle cables with varied sag & crossover angles
    for (let k = 0; k < 5; k++) {
      const pA = a.telecomPins[k];
      const bIdx = (a.spec.side === b.spec.side) ? k : Math.min(4, Math.max(0, 4 - k));
      const pB = b.telecomPins[bIdx];
      const radius = k === 1 || k === 3 ? 0.017 : 0.012;
      const sagVar = baseSag * (1.1 + (k % 3) * 0.18 + (rng() - 0.5) * 0.12);
      addWire(pA, pB, sagVar, radius, telecomWireGeoms, 15, 4);
    }

    // Extra diagonal crossover telecom wire for classic dense Japanese alley look
    if (i < polesData.length - 1) {
      const crossA = a.telecomPins[0];
      const crossB = b.telecomPins[3];
      addWire(crossA, crossB, baseSag * 1.38, 0.012, telecomWireGeoms, 14, 3);
    }
  }

  // B. Extra long diagonal cross-alley feeder spans skipping a pole or crossing between opposite-side poles
  for (let i = 0; i < polesData.length - 2; i++) {
    const a = polesData[i];
    const c = polesData[i + 2];
    if (a.spec.side !== c.spec.side && a.basePos.distanceTo(c.basePos) < 36) {
      addWire(a.telecomPins[2], c.telecomPins[1], 0.95, 0.013, telecomWireGeoms, 16, 3);
    }
  }

  // C. Dense House Drop Wires from nearest utility poles to every houseDropAnchor
  let dropAnchors = Array.isArray(houseDropAnchors) ? [...houseDropAnchors] : [];

  // Fallback / enrichment anchors if caller passed empty or sparse array
  if (dropAnchors.length < 10) {
    for (let s = -2; s <= 80; s += 6.5) {
      for (const side of [-1, 1]) {
        const sJit = s + (rng() - 0.5) * 2.4;
        const yPos = 4.75 + rng() * 0.85;
        const pos = roadToWorld(sJit, side * (3.65 + rng() * 0.45), yPos);
        dropAnchors.push({ position: pos, side, s: sJit });
      }
    }
  }

  for (const anchor of dropAnchors) {
    if (!anchor || !anchor.position) continue;

    // Find closest utility pole along the alley (favoring within ~20m)
    let bestPole = polesData[0];
    let bestScore = Infinity;
    for (const p of polesData) {
      const dist = p.basePos.distanceTo(anchor.position);
      // Slight preference for poles near the anchor's s coordinate
      const score = dist + (p.spec.side === anchor.side ? -1.5 : 0.8);
      if (score < bestScore) {
        bestScore = score;
        bestPole = p;
      }
    }

    const pinChoice = bestPole.telecomPins[Math.floor(rng() * bestPole.telecomPins.length)];
    const span = pinChoice.distanceTo(anchor.position);
    const dropSag = Math.max(0.14, Math.min(0.55, span * 0.036));

    // Pair of parallel/twisted drop lines per house anchor
    const p0a = pinChoice.clone();
    const p1a = anchor.position.clone();
    addWire(p0a, p1a, dropSag, 0.011, telecomWireGeoms, 12, 3);

    const p0b = pinChoice.clone().add(new THREE.Vector3(0, -0.09, 0));
    const p1b = anchor.position.clone().add(new THREE.Vector3(0, -0.055, 0));
    addWire(p0b, p1b, dropSag * 1.14, 0.010, telecomWireGeoms, 12, 3);

    // Occasional upper-power drop to select houses for extra multi-height crisscrossing
    if (rng() < 0.35) {
      const hiPin = bestPole.lowerPins[Math.floor(rng() * bestPole.lowerPins.length)];
      const p1c = anchor.position.clone().add(new THREE.Vector3(0, 0.14, 0));
      addWire(hiPin, p1c, dropSag * 0.95, 0.011, hvWireGeoms, 12, 3);
    }
  }

  // Merge wire geometries into 2 draw-call-efficient meshes
  const hvMerged = mergeSimpleGeometries(hvWireGeoms);
  if (hvMerged) {
    const hvMesh = new THREE.Mesh(hvMerged, hvWireMat);
    hvMesh.castShadow = false;
    hvMesh.receiveShadow = false;
    group.add(hvMesh);
  }

  const teleMerged = mergeSimpleGeometries(telecomWireGeoms);
  if (teleMerged) {
    const teleMesh = new THREE.Mesh(teleMerged, telecomWireMat);
    teleMesh.castShadow = false;
    teleMesh.receiveShadow = false;
    group.add(teleMesh);
  }

  function setNightFactor(nightFactor) {
    const f = Math.max(0, nightFactor);
    hoodInnerMat.emissiveIntensity = 1.6 * f;
    for (let i = 0; i < streetLights.length; i++) {
      const sl = streetLights[i];
      sl.bulbMaterial.emissiveIntensity = 14.0 * f;
      const showGlow = f > 0.08;
      if (sl.glowSprite) {
        sl.glowSprite.visible = showGlow;
        sl.glowSprite.material.opacity = 0.65 * Math.min(1.2, f);
      }
      if (sl.innerGlowSprite) {
        sl.innerGlowSprite.visible = showGlow;
        sl.innerGlowSprite.material.opacity = 0.50 * Math.min(1.2, f);
      }
    }
  }

  // Steady, rock-solid warm streetlight glow (no high-frequency flicker when walking)
  function update() {}

  return { group, streetLights, setNightFactor, update };
}
