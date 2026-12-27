import * as THREE from 'three';
import {
  getRoadFrame,
  roadToWorld,
  FENCE_OFFSET,
  createRng,
} from '../roadPath.js';
import { isInAlleyCrossGap } from '../townMap.js';

const UP = new THREE.Vector3(0, 1, 0);

function cloneTex(tex, repeatX = 1, repeatY = 1) {
  if (!tex) return null;
  const t = tex.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  return t;
}

function makeTiledMat(texSet, repeatX, repeatY, extra = {}) {
  const mat = new THREE.MeshStandardMaterial({
    map: cloneTex(texSet?.map, repeatX, repeatY),
    roughnessMap: cloneTex(texSet?.roughnessMap, repeatX, repeatY),
    normalMap: cloneTex(texSet?.normalMap, repeatX, repeatY),
    roughness: 0.92,
    metalness: 0.02,
    ...extra,
  });
  return mat;
}

/**
 * Create a gabled (kirizuma) or hipped (yosemune) Japanese kawara clay-tiled roof
 * with dark wooden eaves/rafters, overhanging soffits, roof ridge beam (mune),
 * end tiles (onigawara), and horizontal rain gutters (amadoi).
 */
function buildKawaraRoof({
  width,
  depth,
  ridgeHeight,
  overhangX = 0.42,
  overhangZ = 0.52,
  gableFacingAlley = false,
  roofMat,
  darkWoodMat,
  ridgeMat,
  gutterMat,
}) {
  const g = new THREE.Group();
  const rw = width + overhangX * 2;
  const rd = depth + overhangZ * 2;

  if (!gableFacingAlley) {
    // Ridge runs parallel to alley (along local X) — classic machiya / Showa silhouette!
    const halfSpan = rd * 0.5;
    const slopeLen = Math.hypot(halfSpan, ridgeHeight);
    const slopeAngle = Math.atan2(ridgeHeight, halfSpan);

    const panelGeo = new THREE.BoxGeometry(rw, 0.14, slopeLen);
    const soffitGeo = new THREE.BoxGeometry(rw - 0.02, 0.06, slopeLen - 0.04);

    // Front slope (facing alley +Z) + dark solid timber soffit underneath (no striped underside glare!)
    const frontSlope = new THREE.Mesh(panelGeo, roofMat);
    frontSlope.position.set(0, ridgeHeight * 0.5, halfSpan * 0.5);
    frontSlope.rotation.x = slopeAngle;
    frontSlope.castShadow = true;
    frontSlope.receiveShadow = true;
    g.add(frontSlope);

    const frontSoffit = new THREE.Mesh(soffitGeo, darkWoodMat);
    frontSoffit.position.set(0, ridgeHeight * 0.5 - 0.075, halfSpan * 0.5 - 0.02);
    frontSoffit.rotation.x = slopeAngle;
    g.add(frontSoffit);

    // Back slope
    const backSlope = new THREE.Mesh(panelGeo, roofMat);
    backSlope.position.set(0, ridgeHeight * 0.5, -halfSpan * 0.5);
    backSlope.rotation.x = -slopeAngle;
    backSlope.castShadow = true;
    backSlope.receiveShadow = true;
    g.add(backSlope);

    // Triangular gable end fillers (left and right walls under the ridge)
    const shape = new THREE.Shape();
    shape.moveTo(-depth * 0.5, 0);
    shape.lineTo(depth * 0.5, 0);
    shape.lineTo(0, ridgeHeight - 0.04);
    shape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(shape, { depth: width - 0.06, bevelEnabled: false });
    gableGeo.rotateY(Math.PI * 0.5);
    gableGeo.translate(-(width - 0.06) * 0.5, 0, 0);
    const gableMesh = new THREE.Mesh(gableGeo, darkWoodMat);
    gableMesh.castShadow = true;
    gableMesh.receiveShadow = true;
    g.add(gableMesh);

    // Main ridge beam (mune) + decorative end caps (onigawara)
    const ridgeMesh = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.12, 0.22, 0.24), ridgeMat);
    ridgeMesh.position.set(0, ridgeHeight + 0.08, 0);
    ridgeMesh.castShadow = true;
    g.add(ridgeMesh);

    for (const sx of [-1, 1]) {
      const oni = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.30), ridgeMat);
      oni.position.set(sx * (rw * 0.5 + 0.04), ridgeHeight + 0.12, 0);
      g.add(oni);
    }

    // Exposed wooden eave fascia & underside rafters facing the alley
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.02, 0.11, 0.07), darkWoodMat);
    fascia.position.set(0, -0.02, halfSpan);
    g.add(fascia);

    // Horizontal rain gutter (amadoi) along front eave
    const gutter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, rw + 0.06, 8),
      gutterMat
    );
    gutter.rotation.z = Math.PI * 0.5;
    gutter.position.set(0, -0.05, halfSpan + 0.06);
    g.add(gutter);
  } else {
    // Gable end faces alley (+Z) — creates dramatic triangular roofline variety (like ref image 1!)
    const halfSpan = rw * 0.5;
    const slopeLen = Math.hypot(halfSpan, ridgeHeight);
    const slopeAngle = Math.atan2(ridgeHeight, halfSpan);

    const panelGeo = new THREE.BoxGeometry(slopeLen, 0.14, rd);
    const soffitGeo = new THREE.BoxGeometry(slopeLen - 0.04, 0.06, rd - 0.02);

    const leftSlope = new THREE.Mesh(panelGeo, roofMat);
    leftSlope.position.set(-halfSpan * 0.5, ridgeHeight * 0.5, 0);
    leftSlope.rotation.z = slopeAngle;
    leftSlope.castShadow = true;
    leftSlope.receiveShadow = true;
    g.add(leftSlope);

    const leftSoffit = new THREE.Mesh(soffitGeo, darkWoodMat);
    leftSoffit.position.set(-halfSpan * 0.5, ridgeHeight * 0.5 - 0.075, 0);
    leftSoffit.rotation.z = slopeAngle;
    g.add(leftSoffit);

    const rightSlope = new THREE.Mesh(panelGeo, roofMat);
    rightSlope.position.set(halfSpan * 0.5, ridgeHeight * 0.5, 0);
    rightSlope.rotation.z = -slopeAngle;
    rightSlope.castShadow = true;
    rightSlope.receiveShadow = true;
    g.add(rightSlope);

    const rightSoffit = new THREE.Mesh(soffitGeo, darkWoodMat);
    rightSoffit.position.set(halfSpan * 0.5, ridgeHeight * 0.5 - 0.075, 0);
    rightSoffit.rotation.z = -slopeAngle;
    g.add(rightSoffit);

    // Triangular front/back gable wall prism
    const shape = new THREE.Shape();
    shape.moveTo(-width * 0.5, 0);
    shape.lineTo(width * 0.5, 0);
    shape.lineTo(0, ridgeHeight - 0.03);
    shape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(shape, { depth: depth - 0.04, bevelEnabled: false });
    gableGeo.translate(0, 0, -(depth - 0.04) * 0.5);
    const gableMesh = new THREE.Mesh(gableGeo, darkWoodMat);
    gableMesh.castShadow = true;
    gableMesh.receiveShadow = true;
    g.add(gableMesh);

    // Ridge beam running perpendicular to alley
    const ridgeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, rd + 0.14), ridgeMat);
    ridgeMesh.position.set(0, ridgeHeight + 0.08, 0);
    ridgeMesh.castShadow = true;
    g.add(ridgeMesh);

    const frontOni = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.36, 0.14), ridgeMat);
    frontOni.position.set(0, ridgeHeight + 0.14, rd * 0.5 + 0.05);
    g.add(frontOni);

    // Side bargeboards (hafu)
    for (const sx of [-1, 1]) {
      const barge = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.06, 0.15, 0.08), darkWoodMat);
      barge.position.set(sx * halfSpan * 0.5, ridgeHeight * 0.5 - 0.03, rd * 0.5);
      barge.rotation.z = -sx * slopeAngle;
      g.add(barge);
    }
  }

  return g;
}

/**
 * Create a recessed Japanese window or sliding genkan entrance door with wooden/aluminum frame,
 * optional vertical wooden lattice (koushi), shutter box (amado-bukuro), and warm interior glow.
 */
function buildJapaneseOpening({
  w,
  h,
  isDoor = false,
  litMode = 'warm', // 'warm' | 'soft' | 'dark'
  hasKoushi = false,
  hasAmadoBox = false,
  frameMat,
  glassMats,
  shutterMat,
}) {
  const g = new THREE.Group();
  const frameDepth = 0.11;
  const bar = isDoor ? 0.065 : 0.05;

  // Outer recessed frame
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(w + bar * 2, bar, frameDepth), frameMat);
  topBar.position.set(0, h * 0.5 + bar * 0.5, 0.02);
  g.add(topBar);

  const botBar = new THREE.Mesh(new THREE.BoxGeometry(w + bar * 2, bar * 1.1, frameDepth + 0.04), frameMat);
  botBar.position.set(0, -h * 0.5 - bar * 0.4, 0.03);
  g.add(botBar);

  for (const sx of [-1, 1]) {
    const sideBar = new THREE.Mesh(new THREE.BoxGeometry(bar, h + bar * 2, frameDepth), frameMat);
    sideBar.position.set(sx * (w * 0.5 + bar * 0.5), 0, 0.02);
    g.add(sideBar);
  }

  // Center sliding mullion
  const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.038, h, 0.05), frameMat);
  centerMullion.position.set(0, 0, 0.015);
  g.add(centerMullion);

  if (isDoor) {
    // Transom bar & lower solid kick-panel wood for authentic Showa genkan door
    const transom = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, 0.05), frameMat);
    transom.position.set(0, h * 0.28, 0.02);
    g.add(transom);

    const kickPanel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, h * 0.20, 0.045), frameMat);
    kickPanel.position.set(0, -h * 0.40, 0.015);
    g.add(kickPanel);
  }

  // Frosted / lit / dark glass plane (pushed safely clear of wall face to prevent Z-fighting while walking)
  const glassMat =
    litMode === 'warm'
      ? glassMats.warm
      : litMode === 'soft'
        ? glassMats.soft
        : glassMats.dark;

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
  glass.position.set(0, 0, 0.022);
  g.add(glass);

  // Traditional wooden vertical grille (koushi)
  if (hasKoushi) {
    const slatCount = Math.max(5, Math.round(w / 0.11));
    const slatGeo = new THREE.BoxGeometry(0.024, h + 0.04, 0.035);
    for (let i = 0; i < slatCount; i++) {
      const lx = -w * 0.46 + (w * 0.92 * i) / (slatCount - 1);
      const slat = new THREE.Mesh(slatGeo, frameMat);
      slat.position.set(lx, 0, 0.075);
      slat.castShadow = true;
      g.add(slat);
    }
    for (const sy of [-0.36, 0.36]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.032, 0.045), frameMat);
      rail.position.set(0, sy * h, 0.065);
      g.add(rail);
    }
  }

  // Sliding storm shutter storage box (amado-bukuro) beside window
  if (hasAmadoBox) {
    const boxW = Math.min(0.46, w * 0.32);
    const box = new THREE.Mesh(new THREE.BoxGeometry(boxW, h + 0.08, 0.14), shutterMat);
    box.position.set(w * 0.5 + boxW * 0.5 + 0.05, 0, 0.05);
    box.castShadow = true;
    box.receiveShadow = true;
    g.add(box);
  }

  return g;
}

/**
 * Create a Japanese residential perimeter fence along local z = 0:
 * either a weathered mossy concrete block wall (burokku-bei) with decorative breeze blocks,
 * or a weathered cedar slat fence, with an entrance gate opening, gateposts, nameplate & mailbox.
 */
function buildFenceAndGate({
  lotW,
  gateX,
  gateW,
  fenceType, // 'block' | 'wood'
  fenceHeight,
  blockMat,
  copingMat,
  woodMat,
  darkMetalMat,
  nameplateMat,
  rustMat,
}) {
  const g = new THREE.Group();
  const halfW = lotW * 0.5;
  const gateLeft = Math.max(-halfW + 0.35, gateX - gateW * 0.5);
  const gateRight = Math.min(halfW - 0.35, gateX + gateW * 0.5);

  const segments = [
    { x0: -halfW, x1: gateLeft },
    { x0: gateRight, x1: halfW },
  ];

  for (const seg of segments) {
    const segW = seg.x1 - seg.x0;
    if (segW < 0.25) continue;
    const cx = (seg.x0 + seg.x1) * 0.5;

    if (fenceType === 'block') {
      // Concrete block wall grounded to y = -0.20
      const mainH = fenceHeight - 0.26;
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(segW, mainH + 0.20, 0.16),
        blockMat
      );
      wall.position.set(cx, (mainH - 0.20) * 0.5, 0);
      wall.castShadow = true;
      wall.receiveShadow = true;
      g.add(wall);

      // Decorative pierced breeze-block band near top (classic Japanese sukashi-burokku!)
      const bandY = mainH + 0.10;
      const cellCount = Math.max(1, Math.floor(segW / 0.42));
      const postW = 0.08;
      for (let i = 0; i <= cellCount; i++) {
        const px = seg.x0 + (segW * i) / cellCount;
        const pier = new THREE.Mesh(new THREE.BoxGeometry(postW, 0.20, 0.16), blockMat);
        pier.position.set(px, bandY, 0);
        pier.castShadow = true;
        g.add(pier);
      }
      // Subtle recessed decorative diamond/arch bar inside each breeze block
      for (let i = 0; i < cellCount; i++) {
        const bx = seg.x0 + (segW * (i + 0.5)) / cellCount;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.08), copingMat);
        bar.rotation.z = Math.PI * 0.25;
        bar.position.set(bx, bandY, 0);
        g.add(bar);
      }

      // Mossy concrete coping capstone on top
      const coping = new THREE.Mesh(
        new THREE.BoxGeometry(segW + 0.04, 0.075, 0.21),
        copingMat
      );
      coping.position.set(cx, fenceHeight - 0.02, 0);
      coping.castShadow = true;
      coping.receiveShadow = true;
      g.add(coping);
    } else {
      // Concrete curb base + aged vertical wooden slat fence
      const baseH = 0.42;
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(segW, baseH + 0.20, 0.16),
        copingMat
      );
      base.position.set(cx, (baseH - 0.20) * 0.5, 0);
      base.castShadow = true;
      base.receiveShadow = true;
      g.add(base);

      const slatH = fenceHeight - baseH;
      const slatCount = Math.max(3, Math.floor(segW / 0.13));
      const slatGeo = new THREE.BoxGeometry(0.105, slatH, 0.028);
      for (let i = 0; i < slatCount; i++) {
        const sx = seg.x0 + (segW * (i + 0.5)) / slatCount;
        const slat = new THREE.Mesh(slatGeo, woodMat);
        slat.position.set(sx, baseH + slatH * 0.5, 0);
        slat.castShadow = true;
        slat.receiveShadow = true;
        g.add(slat);
      }

      // Horizontal rails + top wooden cap
      for (const ry of [baseH + 0.18, fenceHeight - 0.16]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.055, 0.065), woodMat);
        rail.position.set(cx, ry, -0.02);
        g.add(rail);
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(segW + 0.04, 0.05, 0.10), woodMat);
      cap.position.set(cx, fenceHeight + 0.01, 0);
      g.add(cap);
    }
  }

  // Gateposts (monchu) flanking entrance
  const postH = fenceHeight + 0.18;
  for (const [idx, px] of [
    [0, gateLeft],
    [1, gateRight],
  ]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, postH + 0.2, 0.24), blockMat);
    post.position.set(px, (postH - 0.2) * 0.5, 0.02);
    post.castShadow = true;
    post.receiveShadow = true;
    g.add(post);

    const postCap = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.07, 0.29), copingMat);
    postCap.position.set(px, postH + 0.02, 0.02);
    g.add(postCap);

    // Nameplate (hyousatsu) & house number plate on right gatepost, mailbox slot on left
    if (idx === 1) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.20, 0.02), nameplateMat);
      plate.position.set(px, 1.32, 0.145);
      g.add(plate);
      const addrBadge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.12, 0.015), darkMetalMat);
      addrBadge.position.set(px, 1.06, 0.145);
      g.add(addrBadge);
    } else {
      const mailbox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.16), rustMat);
      mailbox.position.set(px - 0.24, 1.18, 0.06);
      mailbox.castShadow = true;
      g.add(mailbox);
    }
  }

  // Dark slatted metal/wooden residential gate inside opening (slightly ajar or closed)
  const actualGateW = gateRight - gateLeft - 0.26;
  if (actualGateW > 0.45) {
    const gateH = fenceHeight - 0.22;
    const gateGroup = new THREE.Group();
    const topR = new THREE.Mesh(new THREE.BoxGeometry(actualGateW, 0.04, 0.04), darkMetalMat);
    topR.position.y = gateH - 0.04;
    gateGroup.add(topR);
    const botR = new THREE.Mesh(new THREE.BoxGeometry(actualGateW, 0.04, 0.04), darkMetalMat);
    botR.position.y = 0.08;
    gateGroup.add(botR);

    const barCount = Math.max(5, Math.floor(actualGateW / 0.095));
    const barGeo = new THREE.BoxGeometry(0.022, gateH - 0.08, 0.028);
    for (let i = 0; i < barCount; i++) {
      const bx = -actualGateW * 0.47 + (actualGateW * 0.94 * i) / (barCount - 1);
      const b = new THREE.Mesh(barGeo, darkMetalMat);
      b.position.set(bx, gateH * 0.5, 0);
      gateGroup.add(b);
    }
    gateGroup.position.set((gateLeft + gateRight) * 0.5, 0.02, -0.02);
    g.add(gateGroup);
  }

  return g;
}

/**
 * Create densely packed old 2-story Japanese houses, fences, gates, rain gutters,
 * warm interior spillover lights, overhead wire drop anchors, and grounded street prop zones.
 */
export function createHousesAndFences(textures = {}, lightPool = null) {
  const group = new THREE.Group();
  group.name = 'housesAndFences';

  const houseDropAnchors = [];
  const windowLights = [];
  const propZones = [];

  const rng = createRng(4207);

  // High-relief PBR wall palette: weathered morutaru plaster panels, ceramic facade tiles, and tactile cedar planks!
  // roughness: 1.0 lets roughnessMap drive crisp wet-streak vs matte-stucco contrast; repeatY = 1.0 anchors top drips & bottom splash!
  const wallMats = [
    makeTiledMat(textures.plasterWarm, 2.0, 1.0, {
      color: 0xb4ab9e,
      roughness: 1.0,
      normalScale: new THREE.Vector2(2.2, 2.2),
    }),
    makeTiledMat(textures.plasterGrey, 2.0, 1.0, {
      color: 0xa4aab4,
      roughness: 1.0,
      normalScale: new THREE.Vector2(2.2, 2.2),
    }),
    makeTiledMat(textures.plasterOchre, 2.0, 1.0, {
      color: 0xb2a48c,
      roughness: 1.0,
      normalScale: new THREE.Vector2(2.2, 2.2),
    }),
    makeTiledMat(textures.woodPlankDark, 2.4, 1.0, {
      color: 0xb6a89c,
      roughness: 1.0,
      normalScale: new THREE.Vector2(2.4, 2.4),
    }),
    makeTiledMat(textures.woodPlankAged, 2.4, 1.0, {
      color: 0xbdb4aa,
      roughness: 1.0,
      normalScale: new THREE.Vector2(2.3, 2.3),
    }),
    makeTiledMat(textures.tileWallWarm, 2.2, 1.1, {
      color: 0xc2b6aa,
      roughness: 1.0,
      normalScale: new THREE.Vector2(2.2, 2.2),
    }),
    makeTiledMat(textures.tileWallSlate, 2.2, 1.1, {
      color: 0xb8c0ca,
      roughness: 1.0,
      normalScale: new THREE.Vector2(2.2, 2.2),
    }),
  ];

  const roofMat = makeTiledMat(textures.kawaraTile, 3.6, 2.4, {
    color: 0x2e3542,
    roughness: 0.42,
    metalness: 0.08,
    envMapIntensity: 0.85,
    normalScale: new THREE.Vector2(1.4, 1.4),
  });

  const ridgeMat = new THREE.MeshStandardMaterial({
    color: 0x1c2028,
    roughness: 0.44,
    metalness: 0.08,
  });

  const darkWoodMat = makeTiledMat(textures.woodPlankDark, 1.5, 1.5, {
    color: 0x2e221a,
    roughness: 0.88,
  });

  const agedWoodMat = makeTiledMat(textures.woodPlankAged, 2.0, 1.2, {
    color: 0x4d3f34,
    roughness: 0.90,
  });

  const blockWallMat = makeTiledMat(textures.concreteBlock, 2.2, 1.2, {
    color: 0x7f827c,
    roughness: 0.95,
    normalScale: new THREE.Vector2(1.5, 1.5),
  });

  const concreteBaseMat = makeTiledMat(textures.concreteGutter, 1.8, 0.8, {
    color: 0x626664,
    roughness: 0.90,
  });

  const gutterMat = new THREE.MeshStandardMaterial({
    color: 0x30333a,
    roughness: 0.50,
    metalness: 0.35,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d22,
    roughness: 0.48,
    metalness: 0.58,
  });

  const rustMat = makeTiledMat(textures.rustyMetal, 1.0, 1.0, {
    color: 0x7a7168,
    roughness: 0.80,
    metalness: 0.20,
  });

  const polycarbMat = new THREE.MeshStandardMaterial({
    color: 0x5c6674,
    roughness: 0.38,
    metalness: 0.04,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
  });

  const nameplateMat = new THREE.MeshStandardMaterial({
    color: 0xb8b2a6,
    roughness: 0.68,
    metalness: 0.05,
  });

  // Glowing warm interior frosted-glass window & genkan door materials (rich warm HDR tungsten!)
  const glassMats = {
    warm: new THREE.MeshStandardMaterial({
      color: 0x4a311c,
      map: textures.windowLitWarm?.map || null,
      emissive: new THREE.Color(0xff9438),
      emissiveMap: textures.windowLitWarm?.emissiveMap || null,
      emissiveIntensity: 3.4,
      roughness: 0.28,
      metalness: 0.04,
    }),
    soft: new THREE.MeshStandardMaterial({
      color: 0x403224,
      map: textures.windowLitSoft?.map || null,
      emissive: new THREE.Color(0xffa955),
      emissiveMap: textures.windowLitSoft?.emissiveMap || null,
      emissiveIntensity: 2.0,
      roughness: 0.30,
      metalness: 0.04,
    }),
    dark: new THREE.MeshStandardMaterial({
      color: 0x0d121d,
      map: textures.windowDark?.map || null,
      roughnessMap: textures.windowDark?.roughnessMap || null,
      roughness: 0.26,
      metalness: 0.05,
      envMapIntensity: 0.35,
    }),
  };

  let pointLightBudget = 3;

  function placeLot(side, sStart, lotW, lotIdx) {
    const sCenter = sStart + lotW * 0.5;
    const frame = getRoadFrame(sCenter);

    // Local basis: +Z points into alley, +Y is UP, +X = UP x (+Z)
    const inwardZ = frame.right.clone().multiplyScalar(-side);
    const alongX = new THREE.Vector3().crossVectors(UP, inwardZ).normalize();
    const basisMat = new THREE.Matrix4().makeBasis(alongX, UP, inwardZ);

    const lotGroup = new THREE.Group();
    lotGroup.position.copy(roadToWorld(sCenter, side * FENCE_OFFSET, 0));
    lotGroup.quaternion.setFromRotationMatrix(basisMat);

    // Determine architectural archetype
    const isHeroFg = sCenter > 2 && sCenter < 24;
    const hasFence = rng() < 0.72;
    const setback = hasFence ? 0.72 + rng() * 0.58 : 0.18 + rng() * 0.22;
    const houseW = lotW - (0.35 + rng() * 0.45);
    const houseD = 5.2 + rng() * 2.2;
    const h1 = 2.65 + rng() * 0.25;
    const h2 = 2.35 + rng() * 0.35;
    const totalH = h1 + h2;
    const ridgeH = 1.25 + rng() * 0.55;
    const gableFacingAlley = rng() < 0.38;

    const lowerWallMat =
      rng() < 0.30 ? wallMats[5 + Math.floor(rng() * 2)] : wallMats[Math.floor(rng() * 3)]; // plaster or ceramic tile lower!
    const upperWallMat =
      rng() < 0.48 ? wallMats[3 + Math.floor(rng() * 2)] : wallMats[Math.floor(rng() * 3)]; // timber or plaster 2nd floor!

    // 1. Grounded courtyard/lot concrete slab (prevents any seam gaps under fences/houses)
    const yardSlab = new THREE.Mesh(
      new THREE.BoxGeometry(lotW + 0.15, 0.28, houseD + setback + 1.0),
      concreteBaseMat
    );
    yardSlab.position.set(0, -0.14, -(houseD + setback) * 0.5 + 0.04);
    yardSlab.receiveShadow = true;
    lotGroup.add(yardSlab);

    // 2. House concrete foundation plinth (kiso)
    const houseCenterZ = -setback - houseD * 0.5;
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(houseW + 0.08, 0.45, houseD + 0.08),
      concreteBaseMat
    );
    plinth.position.set(0, 0.08, houseCenterZ);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    lotGroup.add(plinth);

    // 3. Ground floor volume
    const floor1 = new THREE.Mesh(
      new THREE.BoxGeometry(houseW, h1, houseD),
      lowerWallMat
    );
    floor1.position.set(0, 0.22 + h1 * 0.5, houseCenterZ);
    floor1.castShadow = true;
    floor1.receiveShadow = true;
    lotGroup.add(floor1);

    // 4. Upper floor volume (sometimes slightly stepped back for authentic Japanese roofline layering!)
    const upperStepBack = rng() < 0.35 ? 0.45 : 0.0;
    const upperD = houseD - upperStepBack;
    const upperW = houseW - (rng() < 0.25 ? 0.35 : 0.0);
    const upperCenterZ = -setback - upperStepBack - upperD * 0.5;

    const floor2 = new THREE.Mesh(
      new THREE.BoxGeometry(upperW, h2, upperD),
      upperWallMat
    );
    floor2.position.set(0, 0.22 + h1 + h2 * 0.5, upperCenterZ);
    floor2.castShadow = true;
    floor2.receiveShadow = true;
    lotGroup.add(floor2);

    // Dark wooden corner trim pilasters & horizontal belt course between floors
    const beltCourse = new THREE.Mesh(
      new THREE.BoxGeometry(houseW + 0.10, 0.11, 0.10),
      darkWoodMat
    );
    beltCourse.position.set(0, 0.22 + h1, -setback + 0.02);
    lotGroup.add(beltCourse);

    // 5. Lower overhanging eave roof (hisashi) above ground floor (dark timber soffit + dark tile top, no striped moire!)
    const hisashiDepth = 0.72 + (upperStepBack > 0 ? upperStepBack : 0);
    const hisashi = new THREE.Mesh(
      new THREE.BoxGeometry(houseW + 0.28, 0.085, hisashiDepth),
      darkWoodMat
    );
    hisashi.position.set(0, 0.22 + h1 - 0.08, -setback + hisashiDepth * 0.5 - upperStepBack * 0.5 - 0.12);
    hisashi.rotation.x = 0.24;
    hisashi.castShadow = true;
    hisashi.receiveShadow = true;
    lotGroup.add(hisashi);

    const hisashiTop = new THREE.Mesh(
      new THREE.BoxGeometry(houseW + 0.30, 0.035, hisashiDepth + 0.04),
      ridgeMat
    );
    hisashiTop.position.set(0, 0.22 + h1 - 0.03, -setback + hisashiDepth * 0.5 - upperStepBack * 0.5 - 0.12);
    hisashiTop.rotation.x = 0.24;
    lotGroup.add(hisashiTop);

    // 6. Main upper Kawara clay-tiled roof
    const mainRoof = buildKawaraRoof({
      width: upperW,
      depth: upperD,
      ridgeHeight: ridgeH,
      overhangX: 0.42,
      overhangZ: 0.55,
      gableFacingAlley,
      roofMat,
      darkWoodMat,
      ridgeMat,
      gutterMat,
    });
    mainRoof.position.set(0, 0.22 + totalH - 0.04, upperCenterZ);
    lotGroup.add(mainRoof);

    // 7. Rain downspout (tate-doi) descending down front corner into roadside U-gutter
    const pipeX = (rng() < 0.5 ? -1 : 1) * (houseW * 0.48);
    const pipeH = totalH + 0.15;
    const downspout = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, pipeH, 8),
      gutterMat
    );
    downspout.position.set(pipeX, pipeH * 0.5, -setback + 0.06);
    downspout.castShadow = true;
    lotGroup.add(downspout);

    // Lower elbow feeding into street drainage
    const elbowLen = setback + 0.18;
    const elbow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, elbowLen, 8),
      gutterMat
    );
    elbow.rotation.x = Math.PI * 0.5;
    elbow.position.set(pipeX, 0.06, -setback + elbowLen * 0.5);
    lotGroup.add(elbow);

    // 8. Ground-floor sliding genkan entrance door & ground-floor window
    const doorSide = rng() < 0.5 ? -1 : 1;
    const doorX = doorSide * (houseW * 0.23);
    const doorW = 1.38;
    const doorH = 2.08;
    const isDoorLit = isHeroFg ? rng() < 0.72 : rng() < 0.52;

    const genkanDoor = buildJapaneseOpening({
      w: doorW,
      h: doorH,
      isDoor: true,
      litMode: isDoorLit ? 'warm' : 'dark',
      hasKoushi: false,
      hasAmadoBox: false,
      frameMat: darkWoodMat,
      glassMats,
      shutterMat: rustMat,
    });
    genkanDoor.position.set(doorX, 0.18 + doorH * 0.5, -setback + 0.022);
    lotGroup.add(genkanDoor);

    // Small entryway porch lantern above lit genkan door
    if (isDoorLit) {
      const porchLamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.18, 0.12),
        glassMats.warm
      );
      porchLamp.position.set(doorX + doorW * 0.42, 0.18 + doorH + 0.12, -setback + 0.08);
      lotGroup.add(porchLamp);
    }

    // Ground-floor window on opposite half of facade
    const win1X = -doorSide * (houseW * 0.24);
    const win1W = 1.45;
    const win1H = 1.22;
    const win1Lit = rng() < 0.58 ? (rng() < 0.55 ? 'warm' : 'soft') : 'dark';
    const win1 = buildJapaneseOpening({
      w: win1W,
      h: win1H,
      isDoor: false,
      litMode: win1Lit,
      hasKoushi: rng() < 0.65,
      hasAmadoBox: rng() < 0.45,
      frameMat: darkWoodMat,
      glassMats,
      shutterMat: rustMat,
    });
    win1.position.set(win1X, 1.38, -setback + 0.022);
    lotGroup.add(win1);

    // 9. Second-floor sliding windows + optional Japanese drying balcony with polycarbonate awning
    const win2W = Math.min(2.1, upperW * 0.48);
    const win2H = 1.28;
    const win2Lit = rng() < 0.36 ? 'soft' : 'dark';
    const win2 = buildJapaneseOpening({
      w: win2W,
      h: win2H,
      isDoor: false,
      litMode: win2Lit,
      hasKoushi: false,
      hasAmadoBox: rng() < 0.6,
      frameMat: darkMetalMat,
      glassMats,
      shutterMat: rustMat,
    });
    win2.position.set((rng() - 0.5) * 0.6, 0.22 + h1 + h2 * 0.50, -setback - upperStepBack + 0.022);
    lotGroup.add(win2);

    if (rng() < 0.45) {
      const balcW = win2W + 0.55;
      const balcD = 0.62;
      const balcY = 0.22 + h1 + 0.14;
      const balcZ = -setback - upperStepBack + balcD * 0.5;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.08, balcD), darkMetalMat);
      deck.position.set(win2.position.x, balcY, balcZ);
      lotGroup.add(deck);

      // Railing top bar & vertical spindles
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.035, 0.035), darkMetalMat);
      topRail.position.set(win2.position.x, balcY + 0.92, balcZ + balcD * 0.48);
      lotGroup.add(topRail);

      const spindleCount = Math.max(6, Math.floor(balcW / 0.18));
      const spindleGeo = new THREE.BoxGeometry(0.018, 0.90, 0.018);
      for (let i = 0; i <= spindleCount; i++) {
        const sx = win2.position.x - balcW * 0.5 + (balcW * i) / spindleCount;
        const sp = new THREE.Mesh(spindleGeo, darkMetalMat);
        sp.position.set(sx, balcY + 0.46, balcZ + balcD * 0.48);
        lotGroup.add(sp);
      }

      // Sloped translucent corrugated awning roof above balcony
      const awning = new THREE.Mesh(new THREE.BoxGeometry(balcW + 0.2, 0.03, 0.85), polycarbMat);
      awning.position.set(win2.position.x, balcY + 2.02, balcZ + 0.08);
      awning.rotation.x = 0.22;
      lotGroup.add(awning);
    }

    // 10. Perimeter fence & gate along local z = 0
    if (hasFence) {
      const fenceType = rng() < 0.72 ? 'block' : 'wood';
      const fenceHeight = 1.44 + rng() * 0.24;
      const fence = buildFenceAndGate({
        lotW,
        gateX: doorX,
        gateW: 1.18,
        fenceType,
        fenceHeight,
        blockMat: blockWallMat,
        copingMat: concreteBaseMat,
        woodMat: agedWoodMat,
        darkMetalMat,
        nameplateMat,
        rustMat,
      });
      lotGroup.add(fence);
    }

    // Add lotGroup and compute its world matrix for exact anchor/prop coordinates
    group.add(lotGroup);
    lotGroup.updateMatrixWorld(true);

    const toWorld = (lx, ly, lz) =>
      new THREE.Vector3(lx, ly, lz).applyMatrix4(lotGroup.matrixWorld);

    // 11. Warm interior spillover light (registered into dynamic LightPool for 60 FPS!)
    if (
      pointLightBudget > 0 &&
      sCenter >= 5 &&
      sCenter <= 50 &&
      (isDoorLit || win1Lit === 'warm') &&
      lotIdx % 2 === (side === -1 ? 1 : 0)
    ) {
      const lightLocalX = isDoorLit ? doorX : win1X;
      const lightLocalY = isDoorLit ? 1.55 : 1.48;
      const lightWorld = toWorld(lightLocalX, lightLocalY, -setback + 0.55);
      if (lightPool) {
        lightPool.registerLight({
          position: lightWorld,
          color: isDoorLit ? 0xff9a44 : 0xffb060,
          intensity: isDoorLit ? 4.4 : 3.4,
          distance: 11.5,
          decay: 1.85,
          nightOnly: true,
        });
      }
      pointLightBudget--;
    }

    // 12. Overhead house drop wire attachment anchor on upper alley-facing eave
    if (sCenter >= -8 && sCenter <= 78) {
      const anchorLocalX = (rng() - 0.5) * (houseW * 0.45);
      const anchorLocalY = Math.min(5.6, 0.22 + h1 + h2 * 0.85);
      const anchorWorld = toWorld(anchorLocalX, anchorLocalY, -setback + 0.14);
      houseDropAnchors.push({
        position: anchorWorld,
        side,
        s: sCenter,
      });
    }

    // 13. Register grounded street-level propZones (AC units, potted plants, meters, bikes, courtyard trees)
    const yawFacingAlley = Math.atan2(inwardZ.x, inwardZ.z);

    // Outdoor AC condenser unit zone (flush against house wall or tight fence edge)
    if (sCenter >= 0 && sCenter <= 64 && rng() < 0.72) {
      const acX = -doorSide * (houseW * 0.34);
      const acZ = hasFence ? 0.14 : -setback + 0.20;
      propZones.push({
        position: toWorld(acX, 0, acZ),
        wallPos: toWorld(acX, 0, hasFence ? 0.0 : -setback),
        normal: inwardZ.clone(),
        yaw: yawFacingAlley,
        side,
        s: sCenter,
        kind: 'ac',
      });
    }

    // Potted plants right beside gates & along concrete block wall
    if (sCenter >= -2 && sCenter <= 62) {
      const plantOffsets = [doorX + 0.88, doorX - 0.88, -doorX * 0.6];
      for (const px of plantOffsets) {
        if (Math.abs(px) < lotW * 0.45 && rng() < 0.78) {
          propZones.push({
            position: toWorld(px, 0, 0.18),
            normal: inwardZ.clone(),
            yaw: yawFacingAlley,
            side,
            s: sCenter,
            kind: 'plants',
          });
        }
      }
    }

    // Wall electric/gas meter spot
    if (sCenter >= 2 && sCenter <= 48 && rng() < 0.58) {
      propZones.push({
        position: toWorld(doorX * 0.45, 0, hasFence ? -setback + 0.08 : -setback + 0.06),
        normal: inwardZ.clone(),
        yaw: yawFacingAlley,
        side,
        s: sCenter,
        kind: 'meter',
      });
    }

    // Parked bicycle zone near occasional recessed entrance
    if (sCenter >= 10 && sCenter <= 38 && rng() < 0.25) {
      propZones.push({
        position: toWorld(doorX * 0.85, 0, 0.22),
        normal: inwardZ.clone(),
        yaw: yawFacingAlley,
        side,
        s: sCenter,
        kind: 'bike',
      });
    }

    // Courtyard tree zones tucked in occasional backyard gaps so sky corridor stays wide open!
    if (sCenter >= 16 && sCenter <= 64 && rng() < 0.14) {
      const treeX = (rng() < 0.5 ? -1 : 1) * (lotW * 0.40);
      propZones.push({
        position: toWorld(treeX, 0, -1.65 - rng() * 0.65),
        normal: inwardZ.clone(),
        yaw: yawFacingAlley,
        side,
        s: sCenter,
        kind: 'tree',
      });
    }
  }

  // Populate BOTH sides of the main alley densely from s = -12 to s = 82,
  // leaving clean openings at the South Shotengai & North Canal cross-streets!
  for (const side of [-1, 1]) {
    let sCursor = -12.0 + (side === 1 ? 1.4 : 0.0);
    let lotIdx = 0;
    while (sCursor < 80.0) {
      const lotW = 5.4 + rng() * 1.8;
      const sCenter = sCursor + lotW * 0.5;
      if (!isInAlleyCrossGap(sCenter, lotW * 0.48)) {
        placeLot(side, sCursor, lotW, lotIdx);
      }
      sCursor += lotW + 0.12;
      lotIdx++;
    }
  }

  // Background horizon-closing houses across the far bend (s = 82..94) so no empty void is ever visible
  for (let i = -2; i <= 3; i++) {
    const sBack = 86 + i * 1.8;
    const frame = getRoadFrame(Math.min(90, sBack));
    const lat = i * 4.2 - 1.5;
    const pos = roadToWorld(Math.min(90, sBack), lat, 0);
    const bgW = 5.8 + rng() * 2.0;
    const bgH = 5.4 + rng() * 1.8;
    const bgD = 5.5;

    const bgGroup = new THREE.Group();
    bgGroup.position.copy(pos);
    bgGroup.rotation.y = Math.atan2(-frame.tangent.x, -frame.tangent.z);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(bgW, bgH + 0.4, bgD),
      wallMats[Math.floor(rng() * wallMats.length)]
    );
    body.position.y = bgH * 0.5 - 0.1;
    bgGroup.add(body);

    const bgRoof = buildKawaraRoof({
      width: bgW,
      depth: bgD,
      ridgeHeight: 1.4,
      gableFacingAlley: rng() < 0.5,
      roofMat,
      darkWoodMat,
      ridgeMat,
      gutterMat,
    });
    bgRoof.position.y = bgH;
    bgGroup.add(bgRoof);

    // Occasional distant warm window glow at the bend (clear of wall face to avoid Z-fighting)
    if (rng() < 0.65) {
      const wMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.1), glassMats.soft);
      wMesh.position.set(0, 2.2, bgD * 0.5 + 0.06);
      bgGroup.add(wMesh);
    }

    group.add(bgGroup);
  }

  function setNightFactor(nightFactor) {
    // At daytime (0.0), house interiors look like dark reflective glass; at dusk/night they glow warmly!
    const f = Math.max(0, nightFactor);
    glassMats.warm.emissiveIntensity = 3.4 * f;
    glassMats.soft.emissiveIntensity = 2.0 * f;
    const dayDark = 1.0 - Math.min(1, f * 1.5);
    glassMats.warm.color.setHex(dayDark > 0.5 ? 0x16202e : 0x4a311c);
    glassMats.soft.color.setHex(dayDark > 0.5 ? 0x182230 : 0x403224);
  }

  return {
    group,
    houseDropAnchors,
    windowLights,
    propZones,
    setNightFactor,
  };
}
