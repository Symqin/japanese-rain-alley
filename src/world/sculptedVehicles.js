import * as THREE from 'three';

/**
 * Build a smooth, beveled, non-boxy 3D Japanese vehicle body using ExtrudeGeometry
 * along the car's authentic 2D side silhouette (sloped hood, raked windshield, curved roof,
 * sculpted bumpers & recessed wheel arches).
 * Local space: +Z = front, +Y = up, centered at X = 0, wheels touching y = 0 cleanly.
 */
export function buildSculptedVehicleGeometry({
  variant = 'hatchback', // 'hatchback' | 'sedan' | 'keivan'
  paintMat,
  glassMat,
  trimMat,
  chromeMat,
  tireMat,
  headlightMat,
  amberMat,
  taillightMat,
  plateMat,
}) {
  const bodyGroup = new THREE.Group();
  const wheels = [];

  const isKei = variant === 'keivan';
  const isSedan = variant === 'sedan';
  const bodyWidth = isKei ? 1.44 : 1.62;
  const extrudeDepth = bodyWidth - 0.14; // bevel adds 0.07 on each side -> exact bodyWidth

  // 1) Sculpted 2D side-view chassis profile (X in 2D shape = Z in 3D car space, Y = height)
  const s = new THREE.Shape();
  if (isKei) {
    // Classic Japanese Kei Micro-Van (Honda N-Box / Suzuki Every): softly rounded nose & tall cabin
    s.moveTo(-1.62, 0.28);
    s.lineTo(1.52, 0.28);
    s.quadraticCurveTo(1.68, 0.30, 1.70, 0.50);
    s.lineTo(1.66, 0.86);
    s.quadraticCurveTo(1.62, 0.98, 1.38, 1.04); // short stubby hood
    s.lineTo(1.02, 1.62); // sloped windshield
    s.quadraticCurveTo(0.92, 1.74, 0.72, 1.75);
    s.lineTo(-1.38, 1.74); // gently arched tall roof
    s.quadraticCurveTo(-1.60, 1.72, -1.64, 1.50);
    s.lineTo(-1.68, 0.44);
    s.quadraticCurveTo(-1.68, 0.28, -1.62, 0.28);
  } else if (isSedan) {
    // Sleek Japanese Compact Sedan (Toyota Corolla / Civic profile)
    s.moveTo(-2.02, 0.26);
    s.lineTo(1.94, 0.26);
    s.quadraticCurveTo(2.12, 0.28, 2.12, 0.48);
    s.quadraticCurveTo(2.10, 0.72, 1.92, 0.78); // front nose & bumper
    s.quadraticCurveTo(1.42, 0.88, 1.02, 0.92); // sloped aerodynamic hood
    s.lineTo(0.42, 1.38); // raked A-pillar windshield
    s.quadraticCurveTo(0.24, 1.47, -0.08, 1.47); // curved roof crown
    s.quadraticCurveTo(-0.56, 1.46, -0.82, 1.36);
    s.lineTo(-1.38, 0.96); // sloped rear window
    s.quadraticCurveTo(-1.82, 0.94, -2.04, 0.84); // trunk deck
    s.quadraticCurveTo(-2.12, 0.76, -2.10, 0.42);
    s.quadraticCurveTo(-2.08, 0.26, -2.02, 0.26);
  } else {
    // Sleek Japanese Compact Hatchback (Honda Fit / Toyota Yaris / Aqua profile)
    s.moveTo(-1.90, 0.26);
    s.lineTo(1.88, 0.26);
    s.quadraticCurveTo(2.06, 0.28, 2.06, 0.48);
    s.quadraticCurveTo(2.04, 0.70, 1.84, 0.78);
    s.quadraticCurveTo(1.36, 0.89, 0.96, 0.94); // smooth wedge hood
    s.lineTo(0.32, 1.42); // sleek cab-forward windshield
    s.quadraticCurveTo(0.05, 1.50, -0.58, 1.48); // arched roof
    s.quadraticCurveTo(-1.18, 1.44, -1.52, 1.32);
    s.lineTo(-1.92, 0.88); // curved hatchback tailgate
    s.quadraticCurveTo(-2.02, 0.76, -1.98, 0.42);
    s.quadraticCurveTo(-1.96, 0.26, -1.90, 0.26);
  }

  const chassisGeo = new THREE.ExtrudeGeometry(s, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: 0.075,
    bevelSize: 0.065,
    bevelSegments: 3,
    curveSegments: 10,
  });
  // Rotate so 2D X -> 3D +Z (front), 2D Y -> 3D +Y (up), Extrude depth -> 3D X centered at 0
  chassisGeo.translate(0, 0, -extrudeDepth * 0.5);
  chassisGeo.rotateY(-Math.PI * 0.5);
  chassisGeo.computeVertexNormals();

  const chassisMesh = new THREE.Mesh(chassisGeo, paintMat);
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  bodyGroup.add(chassisMesh);

  // 2) Tapered dark greenhouse glass band (recessed wraparound windshield + side/rear windows!)
  const gShape = new THREE.Shape();
  if (isKei) {
    gShape.moveTo(-1.42, 1.06);
    gShape.lineTo(1.30, 1.06);
    gShape.lineTo(0.98, 1.60);
    gShape.lineTo(-1.40, 1.60);
    gShape.closePath();
  } else if (isSedan) {
    gShape.moveTo(-1.28, 0.94);
    gShape.lineTo(0.96, 0.94);
    gShape.lineTo(0.38, 1.36);
    gShape.lineTo(-0.78, 1.35);
    gShape.closePath();
  } else {
    gShape.moveTo(-1.72, 0.94);
    gShape.lineTo(0.90, 0.94);
    gShape.lineTo(0.28, 1.39);
    gShape.lineTo(-1.42, 1.30);
    gShape.closePath();
  }

  const glassDepth = bodyWidth - 0.16;
  const glassGeo = new THREE.ExtrudeGeometry(gShape, {
    depth: glassDepth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 6,
  });
  glassGeo.translate(0, 0, -glassDepth * 0.5);
  glassGeo.rotateY(-Math.PI * 0.5);
  // Slightly wider than tapered cabin sides so glossy glass cleanly wraps windshield, side & rear!
  glassGeo.scale(1.06, 0.96, 1.02);
  glassGeo.computeVertexNormals();
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  bodyGroup.add(glassMesh);

  // 3) Dark undercarriage + dark recessed wheel-well arches
  const frontZ = isKei ? 1.72 : isSedan ? 2.13 : 2.06;
  const rearZ = isKei ? -1.68 : isSedan ? -2.10 : -1.98;
  const wheelR = isKei ? 0.26 : 0.29;
  const wheelBaseF = isKei ? 1.06 : 1.24;
  const wheelBaseR = isKei ? -1.06 : -1.24;
  const wheelX = bodyWidth * 0.5 - 0.06;

  const under = new THREE.Mesh(
    new THREE.BoxGeometry(bodyWidth - 0.18, 0.14, frontZ - rearZ - 0.45),
    trimMat
  );
  under.position.set(0, 0.24, (frontZ + rearZ) * 0.5);
  bodyGroup.add(under);

  // Sculpted wheel-well arches + 4 wheels with multi-spoke chrome rims
  const archGeo = new THREE.CylinderGeometry(wheelR + 0.065, wheelR + 0.065, 0.18, 14);
  archGeo.rotateZ(Math.PI * 0.5);
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.20, 16);
  tireGeo.rotateZ(Math.PI * 0.5);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.62, wheelR * 0.62, 0.215, 12);
  rimGeo.rotateZ(Math.PI * 0.5);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.22, wheelR * 0.22, 0.23, 8);
  hubGeo.rotateZ(Math.PI * 0.5);

  for (const sx of [-1, 1]) {
    for (const wz of [wheelBaseF, wheelBaseR]) {
      const arch = new THREE.Mesh(archGeo, trimMat);
      arch.position.set(sx * (wheelX - 0.05), wheelR + 0.03, wz);
      bodyGroup.add(arch);

      const wGroup = new THREE.Group();
      wGroup.position.set(sx * wheelX, wheelR, wz);
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      wGroup.add(tire);
      const rim = new THREE.Mesh(rimGeo, chromeMat);
      wGroup.add(rim);
      const hub = new THREE.Mesh(hubGeo, trimMat);
      wGroup.add(hub);
      bodyGroup.add(wGroup);
      wheels.push(wGroup);
    }

    // Sculpted aerodynamic side mirrors
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), paintMat);
    mirror.scale.set(1.25, 0.72, 0.85);
    mirror.position.set(sx * (bodyWidth * 0.5 + 0.06), isKei ? 1.12 : 0.96, isKei ? 1.12 : 0.64);
    bodyGroup.add(mirror);

    // Chrome door handles
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.14), chromeMat);
    handle.position.set(sx * (bodyWidth * 0.5 + 0.01), isKei ? 0.94 : 0.80, 0.05);
    bodyGroup.add(handle);
  }

  // 4) Front grille, chrome trim bar, sculpted angled headlights & Japanese license plates
  const grilleY = isKei ? 0.56 : 0.54;
  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(bodyWidth * 0.58, 0.16, 0.07),
    trimMat
  );
  grille.position.set(0, grilleY, frontZ - 0.01);
  bodyGroup.add(grille);

  const lowerIntake = new THREE.Mesh(
    new THREE.BoxGeometry(bodyWidth * 0.68, 0.12, 0.06),
    trimMat
  );
  lowerIntake.position.set(0, 0.34, frontZ - 0.01);
  bodyGroup.add(lowerIntake);

  const chromeTrim = new THREE.Mesh(
    new THREE.BoxGeometry(bodyWidth * 0.56, 0.028, 0.04),
    chromeMat
  );
  chromeTrim.position.set(0, grilleY + 0.08, frontZ + 0.015);
  bodyGroup.add(chromeTrim);

  // Japanese plates (white compact or yellow Kei!)
  const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.165, 0.02), plateMat);
  fPlate.position.set(0, 0.40, frontZ + 0.03);
  bodyGroup.add(fPlate);
  const rPlate = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.165, 0.02), plateMat);
  rPlate.position.set(0, 0.56, rearZ - 0.03);
  bodyGroup.add(rPlate);

  const headLightOffsets = [];
  const hlY = isKei ? 0.68 : 0.62;
  const hlX = bodyWidth * 0.37;
  for (const sx of [-1, 1]) {
    // Sleek angled wraparound halogen headlight housing
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.10), headlightMat);
    lens.position.set(sx * hlX, hlY, frontZ - 0.06);
    lens.rotation.y = sx * 0.24;
    bodyGroup.add(lens);
    headLightOffsets.push(new THREE.Vector3(sx * hlX, hlY, frontZ + 0.04));

    if (amberMat) {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.09), amberMat);
      marker.position.set(sx * (hlX + 0.14), hlY, frontZ - 0.12);
      marker.rotation.y = sx * 0.35;
      bodyGroup.add(marker);
    }

    // Wraparound red LED rear taillight bar
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.08), taillightMat);
    tail.position.set(sx * hlX, isKei ? 0.72 : 0.74, rearZ + 0.04);
    tail.rotation.y = -sx * 0.18;
    bodyGroup.add(tail);
  }

  return { bodyGroup, wheels, headLightOffsets, frontZ, rearZ };
}
