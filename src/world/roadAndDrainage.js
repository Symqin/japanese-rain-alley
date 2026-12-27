import * as THREE from 'three';
import {
  getRoadFrame,
  roadToWorld,
  getRoadHeight,
  ROAD_HALF_WIDTH,
  GUTTER_WIDTH,
  ALLEY_S_MIN,
  ALLEY_S_MAX,
  createRng,
} from '../roadPath.js';
import { isInAlleyCrossGap } from '../townMap.js';

/**
 * Ensure texture repeat wrapping is enabled for world-scaled tiling.
 */
function ensureRepeatWrapping(texSet) {
  if (!texSet) return;
  for (const key of ['map', 'roughnessMap', 'normalMap', 'puddleMap', 'alphaMap']) {
    const t = texSet[key];
    if (t && t.isTexture) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.needsUpdate = true;
    }
  }
}

/**
 * Build a smooth curving ribbon BufferGeometry along the alley spine.
 * heightFn(lat, s) returns vertex Y; uvFn(s, lat, uNorm) returns [u, v].
 */
function buildCurvedRibbonGeometry({
  sMin,
  sMax,
  sSegments,
  latMin,
  latMax,
  latSegments,
  heightFn,
  uvFn,
  includeRoadCoord = false,
}) {
  const cols = latSegments + 1;
  const rows = sSegments + 1;
  const vertexCount = rows * cols;

  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const roadCoords = includeRoadCoord ? new Float32Array(vertexCount * 2) : null;
  const indices = new Uint32Array(sSegments * latSegments * 6);

  let vIdx = 0;
  for (let i = 0; i <= sSegments; i++) {
    const tS = i / sSegments;
    const s = sMin + (sMax - sMin) * tS;
    const { position, right } = getRoadFrame(s);

    for (let j = 0; j <= latSegments; j++) {
      const uNorm = j / latSegments;
      const lat = latMin + (latMax - latMin) * uNorm;
      const y = heightFn(lat, s);

      const wx = position.x + right.x * lat;
      const wz = position.z + right.z * lat;

      positions[vIdx * 3 + 0] = wx;
      positions[vIdx * 3 + 1] = y;
      positions[vIdx * 3 + 2] = wz;

      const [u, v] = uvFn(s, lat, uNorm);
      uvs[vIdx * 2 + 0] = u;
      uvs[vIdx * 2 + 1] = v;

      if (roadCoords) {
        roadCoords[vIdx * 2 + 0] = s;
        roadCoords[vIdx * 2 + 1] = lat;
      }

      vIdx++;
    }
  }

  let idx = 0;
  for (let i = 0; i < sSegments; i++) {
    for (let j = 0; j < latSegments; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      // Front-facing upward (+Y) given tangent=(0,0,-1) and right=(+1,0,0):
      // (b - a) = +X, (c - a) = -Z => cross(+X, -Z) = +Y.
      indices[idx++] = a;
      indices[idx++] = b;
      indices[idx++] = c;

      indices[idx++] = b;
      indices[idx++] = d;
      indices[idx++] = c;
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (roadCoords) {
    geom.setAttribute('aRoadCoord', new THREE.BufferAttribute(roadCoords, 2));
  }
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Build a solid curved rectangular curb/rail prism extruded along s.
 * Cross-section vertices are ordered CCW around +tangent so outward normals point cleanly.
 */
function buildCurvedCurbGeometry({
  sMin,
  sMax,
  sSegments,
  latInner,
  latOuter,
  yBottom,
  yTop,
  uvTile = 1.6,
}) {
  // Ensure lat0 < lat1 so winding is consistent regardless of left/right side
  const lat0 = Math.min(latInner, latOuter);
  const lat1 = Math.max(latInner, latOuter);
  const width = lat1 - lat0;
  const height = yTop - yBottom;

  // Build 3 visible faces: top, left wall (lat0), right wall (lat1) as separate quads
  // so normals are crisp hard edges on concrete curbs.
  const faces = [
    // Top face (normal +Y): p0=(lat0, yTop) -> p1=(lat1, yTop)
    { aLat: lat0, aY: yTop, bLat: lat1, bY: yTop, span: width },
    // Left vertical face (normal -right): p0=(lat0, yBottom) -> p1=(lat0, yTop)
    { aLat: lat0, aY: yBottom, bLat: lat0, bY: yTop, span: height },
    // Right vertical face (normal +right): p0=(lat1, yTop) -> p1=(lat1, yBottom)
    { aLat: lat1, aY: yTop, bLat: lat1, bY: yBottom, span: height },
  ];

  const vertsPerFace = (sSegments + 1) * 2;
  const totalVerts = vertsPerFace * faces.length;
  const totalIndices = sSegments * 6 * faces.length;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const face of faces) {
    const baseVertex = vOffset;
    for (let i = 0; i <= sSegments; i++) {
      const s = sMin + ((sMax - sMin) * i) / sSegments;
      const { position, right } = getRoadFrame(s);
      const vCoord = (s - sMin) / uvTile;

      // Vertex A
      positions[vOffset * 3 + 0] = position.x + right.x * face.aLat;
      positions[vOffset * 3 + 1] = face.aY;
      positions[vOffset * 3 + 2] = position.z + right.z * face.aLat;
      uvs[vOffset * 2 + 0] = 0;
      uvs[vOffset * 2 + 1] = vCoord;
      vOffset++;

      // Vertex B
      positions[vOffset * 3 + 0] = position.x + right.x * face.bLat;
      positions[vOffset * 3 + 1] = face.bY;
      positions[vOffset * 3 + 2] = position.z + right.z * face.bLat;
      uvs[vOffset * 2 + 0] = face.span / uvTile;
      uvs[vOffset * 2 + 1] = vCoord;
      vOffset++;
    }

    for (let i = 0; i < sSegments; i++) {
      const a = baseVertex + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;

      indices[iOffset++] = a;
      indices[iOffset++] = b;
      indices[iOffset++] = c;

      indices[iOffset++] = b;
      indices[iOffset++] = d;
      indices[iOffset++] = c;
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Create the wet asphalt MeshStandardMaterial enhanced with Three.js r188
 * onBeforeCompile for world-space multi-scale puddles, wet darkening,
 * normal flattening + raindrop micro-ripples, and HDR planar reflections.
 */
function createWetRoadMaterial(textures, planarReflection) {
  const asphalt = textures?.asphalt || {};
  ensureRepeatWrapping(asphalt);

  const uniforms = {
    uReflectionMap: { value: planarReflection?.renderTarget?.texture ?? null },
    uBlurredReflectionMap: { value: planarReflection?.blurredTarget?.texture ?? null },
    uTextureMatrix: { value: planarReflection?.textureMatrix ?? new THREE.Matrix4() },
    uPuddleMap: { value: asphalt.puddleMap ?? null },
    uHasReflection: { value: planarReflection?.renderTarget?.texture ? 1.0 : 0.0 },
    uHasBlurredReflection: { value: planarReflection?.blurredTarget?.texture ? 1.0 : 0.0 },
    uHasPuddleMap: { value: asphalt.puddleMap ? 1.0 : 0.0 },
    uTime: { value: 0.0 },
  };

  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x6e737c),
    map: asphalt.map || null,
    roughnessMap: asphalt.roughnessMap || null,
    normalMap: asphalt.normalMap || null,
    normalScale: new THREE.Vector2(2.2, 2.2),
    roughness: 1.0,
    metalness: 0.04,
    envMapIntensity: 0.55,
  });

  material.customProgramCacheKey = () => 'japanese-rain-alley-wet-asphalt-v2';

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    // --- Vertex shader: pass world position and curve-aligned road coordinates ---
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec2 aRoadCoord;
varying vec3 vWorldPos;
varying vec2 vRoadCoord;
varying vec2 vRoadUv;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 roadWorldPosition = modelMatrix * vec4( transformed, 1.0 );
vWorldPos = roadWorldPosition.xyz;
vRoadCoord = aRoadCoord;
vRoadUv = uv;`
      );

    // --- Fragment shader: world-space wetness, puddles, ripples, HDR planar reflections ---
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uReflectionMap;
uniform sampler2D uBlurredReflectionMap;
uniform mat4 uTextureMatrix;
uniform sampler2D uPuddleMap;
uniform float uHasReflection;
uniform float uHasBlurredReflection;
uniform float uHasPuddleMap;
uniform float uTime;

varying vec3 vWorldPos;
varying vec2 vRoadCoord;
varying vec2 vRoadUv;

float roadHash21( vec2 p ) {
  p = fract( p * vec2( 123.34, 456.21 ) );
  p += dot( p, p + 45.32 );
  return fract( p.x * p.y );
}

// Fast single-layer raindrop + breeze micro-ripples (only evaluated inside standing puddles!)
vec2 roadRipples( vec2 worldXZ, float t ) {
  float w1 = sin( worldXZ.x * 11.5 + worldXZ.y * 8.2 + t * 2.0 );
  float w2 = cos( worldXZ.x * 7.8 - worldXZ.y * 13.4 - t * 1.6 );
  vec2 grad = vec2( w1 * 0.14 + w2 * 0.09, w2 * 0.14 - w1 * 0.09 );

  vec2 uvR = worldXZ * 2.15 + vec2( 11.3, 5.7 );
  vec2 cell = floor( uvR );
  vec2 local = fract( uvR ) - 0.5;
  float rnd = roadHash21( cell );
  float phase = fract( t * ( 0.48 + rnd * 0.28 ) + rnd * 6.2831 );
  vec2 center = ( vec2( roadHash21( cell + 3.1 ), roadHash21( cell + 9.7 ) ) - 0.5 ) * 0.46;
  vec2 d = local - center;
  float dist = length( d );
  float radius = phase * 0.44;
  float delta = dist - radius;
  float ring = sin( delta * 34.0 ) * exp( -abs( delta ) * 16.0 ) * ( 1.0 - phase ) * smoothstep( 0.0, 0.08, phase );
  grad += ( d / max( dist, 0.001 ) ) * ring * 0.34;
  return grad;
}`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
// --- Fast texture-driven multi-scale world-space wetness & crisp puddles vs matte dry asphalt ---
float roadS = vRoadCoord.x;
float roadLat = vRoadCoord.y;
float absLat = abs( roadLat );

// Replace 13-octave per-pixel procedural FBM with 3 fast hardware-filtered texture lookups!
float nBroad = 0.5;
float nMed   = 0.5;
float dryPatchNoise = 0.5;
if ( uHasPuddleMap > 0.5 ) {
  nBroad        = texture2D( uPuddleMap, vWorldPos.xz * 0.075 + vec2( 0.17, 0.41 ) ).r;
  nMed          = texture2D( uPuddleMap, vWorldPos.xz * 0.21  + vec2( 0.63, 0.29 ) ).r;
  dryPatchNoise = texture2D( uPuddleMap, vWorldPos.xz * 0.11  + vec2( 0.48, 0.82 ) ).r;
}

// Natural pooling in wheel ruts & near gutters, with noticeably drier rough center crown & drying patches!
float gutterEdgePool = smoothstep( 1.05, 1.72, absLat ) * 0.22;
float wheelTrackL = exp( -pow( ( roadLat + 0.68 ) / 0.36, 2.0 ) );
float wheelTrackR = exp( -pow( ( roadLat - 0.66 ) / 0.36, 2.0 ) );
float wheelTrackPool = max( wheelTrackL, wheelTrackR ) * 0.16;
float crownDryBias = -exp( -pow( roadLat / 0.52, 2.0 ) ) * 0.20;

// Curated hero puddles (left foreground, right midground, wet track leading toward car headlights)
float pHero1 = exp( -pow( ( roadS - 9.2 ) / 2.2, 2.0 ) - pow( ( roadLat + 0.55 ) / 0.72, 2.0 ) ) * 0.34;
float pHero2 = exp( -pow( ( roadS - 13.5 ) / 2.8, 2.0 ) - pow( ( roadLat - 0.52 ) / 0.80, 2.0 ) ) * 0.34;
float pHero3 = exp( -pow( ( roadS - 23.0 ) / 4.2, 2.0 ) - pow( ( roadLat - 0.25 ) / 0.95, 2.0 ) ) * 0.28;
float pHero4 = exp( -pow( ( roadS - 38.0 ) / 5.5, 2.0 ) - pow( ( roadLat - 0.10 ) / 1.05, 2.0 ) ) * 0.24;

float dryIslandMask = smoothstep( 0.46, 0.72, dryPatchNoise );

float baseField = nBroad * 0.58 + nMed * 0.42;
float puddleField = baseField
  + gutterEdgePool
  + wheelTrackPool
  + crownDryBias
  + pHero1 + pHero2 + pHero3 + pHero4
  - dryIslandMask * 0.32;

// Sharp crisp puddle shoreline vs damp asphalt vs matte drying rough asphalt!
float roadPuddleMask = smoothstep( 0.64, 0.71, puddleField );
float roadWetness = clamp( smoothstep( 0.36, 0.69, puddleField ), 0.0, 1.0 );
float roadDampMask = smoothstep( 0.18, 0.62, roadWetness ) * ( 1.0 - roadPuddleMask );

// Real wet asphalt turns much darker (internal light scattering), while dry patches stay lighter matte grey!
float wetDarken = mix( 0.92, 0.42, roadWetness );
wetDarken = mix( wetDarken, 0.24, roadPuddleMask );
diffuseColor.rgb *= wetDarken;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
// Extreme photographic roughness contrast: matte drying asphalt (0.88-0.96) vs damp sheen (0.28-0.46) vs puddle mirror (0.025)
float texRough = clamp( roughnessFactor, 0.0, 1.0 );
float dryRough = mix( 0.88, 0.97, texRough );
float wetRough = mix( 0.26, 0.46, texRough );
roughnessFactor = mix( dryRough, wetRough, roadDampMask );
roughnessFactor = mix( roughnessFactor, 0.022, roadPuddleMask );`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
vec3 roadWorldUpView    = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
vec3 roadWorldRightView = normalize( ( viewMatrix * vec4( 1.0, 0.0, 0.0, 0.0 ) ).xyz );
vec3 roadWorldFwdView   = normalize( ( viewMatrix * vec4( 0.0, 0.0, 1.0, 0.0 ) ).xyz );

vec2 roadRippleGrad = vec2( 0.0 );
if ( roadPuddleMask > 0.02 ) {
  roadRippleGrad = roadRipples( vWorldPos.xz, uTime );
  vec3 roadPuddleNormal = normalize(
    roadWorldUpView + ( roadWorldRightView * roadRippleGrad.x + roadWorldFwdView * roadRippleGrad.y ) * 0.020
  );
  normal = normalize( mix( normal, roadPuddleNormal, roadPuddleMask * 0.97 ) );
} else if ( roadDampMask > 0.02 ) {
  normal = normalize( mix( normal, nonPerturbedNormal, roadDampMask * 0.16 ) );
}

vec2 roadWorldNormalXZ = vec2( dot( normal, roadWorldRightView ), dot( normal, roadWorldFwdView ) );`
      )
      .replace(
        'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',
        `vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
// --- HDR Planar Reflection + Schlick Fresnel ---
if ( uHasReflection > 0.5 ) {
  vec4 reflProj = uTextureMatrix * vec4( vWorldPos, 1.0 );
  if ( reflProj.w > 0.0001 ) {
    vec2 baseReflUv = reflProj.xy / reflProj.w;

    vec2 sharpOffset = roadWorldNormalXZ * mix( 0.045, 0.006, roadPuddleMask )
      + roadRippleGrad * 0.0032 * roadPuddleMask;
    vec2 dampOffset = roadWorldNormalXZ * 0.068;

    vec2 sharpUv = clamp( baseReflUv + sharpOffset, vec2( 0.002 ), vec2( 0.998 ) );
    vec2 blurUv  = clamp( baseReflUv + dampOffset,  vec2( 0.002 ), vec2( 0.998 ) );

    vec3 sharpRefl = min( texture2D( uReflectionMap, sharpUv ).rgb, vec3( 5.5 ) );
    vec3 blurRefl = sharpRefl;
    if ( uHasBlurredReflection > 0.5 ) {
      vec3 b0 = texture2D( uBlurredReflectionMap, blurUv ).rgb;
      vec3 b1 = texture2D( uBlurredReflectionMap, clamp( blurUv + vec2( 0.0,  0.015 ), vec2( 0.002 ), vec2( 0.998 ) ) ).rgb;
      vec3 b2 = texture2D( uBlurredReflectionMap, clamp( blurUv + vec2( 0.0, -0.015 ), vec2( 0.002 ), vec2( 0.998 ) ) ).rgb;
      blurRefl = min( b0 * 0.5 + ( b1 + b2 ) * 0.25, vec3( 4.5 ) );
    }

    vec3 worldViewDir = normalize( cameraPosition - vWorldPos );
    vec3 worldSurfNormal = normalize( vec3(
      roadWorldNormalXZ.x,
      max( dot( normal, roadWorldUpView ), 0.06 ),
      roadWorldNormalXZ.y
    ) );
    float ndotv = clamp( dot( worldSurfNormal, worldViewDir ), 0.0, 1.0 );
    float F0 = 0.025 + 0.035 * roadPuddleMask;
    float fresnel = F0 + ( 1.0 - F0 ) * pow( 1.0 - ndotv, 5.0 );

    // Crisp contrast: ZERO planar reflection on dry matte patches, subtle stretched sheen on damp asphalt,
    // strong dark-mirror reflection inside puddles!
    float dampWeight = roadDampMask * clamp( fresnel * 0.36 + 0.02, 0.0, 0.32 );
    float puddleWeight = clamp( fresnel * 1.15 + 0.14, 0.0, 0.90 );
    float reflStrength = mix( dampWeight, puddleWeight, roadPuddleMask );

    vec3 planarRefl = mix( blurRefl, sharpRefl, smoothstep( 0.25, 0.80, roadPuddleMask ) );

    // Energy-conserving reflection blend (preserves dark porous asphalt grain outside puddles!)
    outgoingLight = outgoingLight * ( 1.0 - reflStrength * 0.72 ) + planarRefl * reflStrength;
  }
}`
      );
  };

  return { material, uniforms };
}

/**
 * Create wet asphalt road, edge shoulders, underground light-blocker plane,
 * and both left & right U-shaped Japanese roadside drainage gutters (U-ji-kou)
 * with concrete cover slabs and recessed galvanized steel drainage grates.
 */
export function createRoadAndDrainage(textures, planarReflection) {
  const group = new THREE.Group();
  group.name = 'roadAndDrainage';

  const rng = createRng(1989);

  // ---------------------------------------------------------------------------
  // 1. Curving Wet Asphalt Road
  // ---------------------------------------------------------------------------
  const roadGeometry = buildCurvedRibbonGeometry({
    sMin: ALLEY_S_MIN,
    sMax: ALLEY_S_MAX,
    sSegments: 180,
    latMin: -ROAD_HALF_WIDTH,
    latMax: ROAD_HALF_WIDTH,
    latSegments: 20,
    heightFn: (lat) => getRoadHeight(lat),
    uvFn: (s, lat, uNorm) => [uNorm, (s - ALLEY_S_MIN) / 3.8],
    includeRoadCoord: true,
  });

  const { material: roadMaterial, uniforms: roadUniforms } = createWetRoadMaterial(
    textures,
    planarReflection
  );

  const roadMesh = new THREE.Mesh(roadGeometry, roadMaterial);
  roadMesh.name = 'wetAsphaltRoad';
  roadMesh.receiveShadow = true;
  roadMesh.castShadow = false;
  group.add(roadMesh);

  // ---------------------------------------------------------------------------
  // 2. Subtle Wet Asphalt Edge Shoulders & Under-Ground Light-Catch Plane
  // ---------------------------------------------------------------------------
  const asphalt = textures?.asphalt || {};
  const shoulderMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x464a50),
    map: asphalt.map || null,
    roughnessMap: asphalt.roughnessMap || null,
    normalMap: asphalt.normalMap || null,
    roughness: 0.42,
    metalness: 0.04,
  });

  for (const side of [-1, 1]) {
    const innerLat = side * (ROAD_HALF_WIDTH - 0.03);
    const outerLat = side * (ROAD_HALF_WIDTH + 0.04);
    const shoulderGeom = buildCurvedRibbonGeometry({
      sMin: ALLEY_S_MIN,
      sMax: ALLEY_S_MAX,
      sSegments: 120,
      latMin: Math.min(innerLat, outerLat),
      latMax: Math.max(innerLat, outerLat),
      latSegments: 2,
      heightFn: (lat) => {
        const dist = Math.abs(lat);
        if (dist <= ROAD_HALF_WIDTH) return getRoadHeight(lat) - 0.002;
        return -0.015;
      },
      uvFn: (s, _lat, uNorm) => [uNorm * 0.12, (s - ALLEY_S_MIN) / 3.8],
    });
    const shoulderMesh = new THREE.Mesh(shoulderGeom, shoulderMat);
    shoulderMesh.receiveShadow = true;
    group.add(shoulderMesh);
  }

  // Dark under-ground catch plane below y = -0.35 so zero void/sky leaks under buildings or gutters
  const catchGeom = buildCurvedRibbonGeometry({
    sMin: ALLEY_S_MIN - 10,
    sMax: ALLEY_S_MAX + 18,
    sSegments: 64,
    latMin: -28,
    latMax: 28,
    latSegments: 4,
    heightFn: () => -0.35,
    uvFn: (s, lat) => [lat * 0.1, s * 0.1],
  });
  const catchMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x0d0f12),
    roughness: 0.96,
    metalness: 0.0,
  });
  const catchMesh = new THREE.Mesh(catchGeom, catchMat);
  catchMesh.name = 'undergroundCatchPlane';
  catchMesh.receiveShadow = false;
  group.add(catchMesh);

  // Dark wet dirt/concrete courtyard ground aprons extending under fences & houses
  const concreteGutter = textures?.concreteGutter || {};
  ensureRepeatWrapping(concreteGutter);

  const apronMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x494d52),
    map: concreteGutter.map || null,
    roughnessMap: concreteGutter.roughnessMap || null,
    normalMap: concreteGutter.normalMap || null,
    roughness: 0.58,
    metalness: 0.02,
  });

  for (const side of [-1, 1]) {
    const startLat = side * (ROAD_HALF_WIDTH + GUTTER_WIDTH - 0.02);
    const endLat = side * 14.0;
    const apronGeom = buildCurvedRibbonGeometry({
      sMin: ALLEY_S_MIN - 2,
      sMax: ALLEY_S_MAX + 8,
      sSegments: 90,
      latMin: Math.min(startLat, endLat),
      latMax: Math.max(startLat, endLat),
      latSegments: 3,
      heightFn: (lat) => {
        // Gentle rise away from gutter into residential yards
        const d = Math.max(0, Math.abs(lat) - (ROAD_HALF_WIDTH + GUTTER_WIDTH));
        return 0.008 + Math.min(0.04, d * 0.012);
      },
      uvFn: (s, lat) => [lat / 2.2, (s - ALLEY_S_MIN) / 2.2],
    });
    const apronMesh = new THREE.Mesh(apronGeom, apronMat);
    apronMesh.receiveShadow = true;
    group.add(apronMesh);
  }

  // ---------------------------------------------------------------------------
  // 3. Roadside U-Shaped Drainage Channels (U-ji-kou) on Both Sides
  // ---------------------------------------------------------------------------
  const gutterConcreteMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x9a9ea2),
    map: concreteGutter.map || null,
    roughnessMap: concreteGutter.roughnessMap || null,
    normalMap: concreteGutter.normalMap || null,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.52,
    metalness: 0.03,
  });

  const slabConcreteMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x8e9397),
    map: concreteGutter.map || null,
    roughnessMap: concreteGutter.roughnessMap || null,
    normalMap: concreteGutter.normalMap || null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.44,
    metalness: 0.04,
  });

  // Wet dark water running inside the recessed U-channel
  const gutterWaterMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x0c1117),
    roughness: 0.06,
    metalness: 0.12,
    envMapIntensity: 1.2,
  });

  const metalGrate = textures?.metalGrate || {};
  ensureRepeatWrapping(metalGrate);

  const grateTopMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x9aa4ae),
    map: metalGrate.map || null,
    roughnessMap: metalGrate.roughnessMap || null,
    normalMap: metalGrate.normalMap || null,
    alphaMap: metalGrate.alphaMap || null,
    alphaTest: metalGrate.alphaMap ? 0.35 : 0.0,
    roughness: 0.36,
    metalness: 0.72,
    side: THREE.DoubleSide,
  });

  const grateFrameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x636b73),
    map: textures?.rustyMetal?.map || metalGrate.map || null,
    roughnessMap: textures?.rustyMetal?.roughnessMap || metalGrate.roughnessMap || null,
    normalMap: textures?.rustyMetal?.normalMap || metalGrate.normalMap || null,
    roughness: 0.42,
    metalness: 0.76,
  });

  const curbThicknessInner = 0.042;
  const curbThicknessOuter = 0.052;
  const gutterInnerWallLat = ROAD_HALF_WIDTH;
  const gutterOuterWallLat = ROAD_HALF_WIDTH + GUTTER_WIDTH;
  const coverCenterOffset = ROAD_HALF_WIDTH + GUTTER_WIDTH * 0.5;
  const coverWidth = GUTTER_WIDTH - curbThicknessInner - curbThicknessOuter + 0.012;

  for (const side of [-1, 1]) {
    // Inner concrete U-channel lip (roadside edge)
    const innerCurbGeom = buildCurvedCurbGeometry({
      sMin: ALLEY_S_MIN,
      sMax: ALLEY_S_MAX,
      sSegments: 140,
      latInner: side * gutterInnerWallLat,
      latOuter: side * (gutterInnerWallLat + curbThicknessInner),
      yBottom: -0.18,
      yTop: 0.013,
      uvTile: 1.4,
    });
    const innerCurb = new THREE.Mesh(innerCurbGeom, gutterConcreteMat);
    innerCurb.receiveShadow = true;
    innerCurb.castShadow = true;
    group.add(innerCurb);

    // Outer concrete U-channel lip (fence/house edge)
    const outerCurbGeom = buildCurvedCurbGeometry({
      sMin: ALLEY_S_MIN,
      sMax: ALLEY_S_MAX,
      sSegments: 140,
      latInner: side * (gutterOuterWallLat - curbThicknessOuter),
      latOuter: side * gutterOuterWallLat,
      yBottom: -0.18,
      yTop: 0.022,
      uvTile: 1.4,
    });
    const outerCurb = new THREE.Mesh(outerCurbGeom, gutterConcreteMat);
    outerCurb.receiveShadow = true;
    outerCurb.castShadow = true;
    group.add(outerCurb);

    // Recessed wet dark water ribbon at the bottom of the U-channel
    const wLat0 = side * (gutterInnerWallLat + curbThicknessInner - 0.005);
    const wLat1 = side * (gutterOuterWallLat - curbThicknessOuter + 0.005);
    const waterGeom = buildCurvedRibbonGeometry({
      sMin: ALLEY_S_MIN,
      sMax: ALLEY_S_MAX,
      sSegments: 110,
      latMin: Math.min(wLat0, wLat1),
      latMax: Math.max(wLat0, wLat1),
      latSegments: 2,
      heightFn: () => -0.072,
      uvFn: (s, _lat, uNorm) => [uNorm, (s - ALLEY_S_MIN) * 0.5],
    });
    const waterMesh = new THREE.Mesh(waterGeom, gutterWaterMat);
    waterMesh.receiveShadow = true;
    group.add(waterMesh);
  }

  // ---------------------------------------------------------------------------
  // 4. Segmented Precast Concrete Cover Slabs & Recessed Galvanized Steel Grates
  // ---------------------------------------------------------------------------
  const slabPlacements = [];
  const gratePlacements = [];

  for (const side of [-1, 1]) {
    // Stagger grate spacing naturally between left and right sides
    let nextGrateS = ALLEY_S_MIN + (side === -1 ? 4.2 : 6.8) + rng() * 1.4;
    let sCursor = ALLEY_S_MIN + 0.35;

    while (sCursor < ALLEY_S_MAX - 0.5) {
      const f = getRoadFrame(sCursor);
      // Approximate local world length per 1.0 unit of s along this lateral offset
      const p0 = roadToWorld(sCursor, side * coverCenterOffset, 0);
      const p1 = roadToWorld(sCursor + 0.5, side * coverCenterOffset, 0);
      const scalePerS = p0.distanceTo(p1) / 0.5;

      const sMidCheck = sCursor + 0.4;
      if (isInAlleyCrossGap(sMidCheck, 0.35)) {
        sCursor += 0.6;
        continue;
      }

      const isGrate = sCursor >= nextGrateS;
      if (isGrate) {
        const grateLen = 0.94;
        const deltaS = grateLen / Math.max(0.85, scalePerS);
        const sMid = sCursor + deltaS * 0.5;
        const midFrame = getRoadFrame(sMid);
        const pos = roadToWorld(sMid, side * coverCenterOffset, 0);
        gratePlacements.push({
          pos,
          yaw: midFrame.yaw,
          length: grateLen - 0.014,
          width: coverWidth,
        });
        sCursor += deltaS + 0.016 / Math.max(0.85, scalePerS);
        nextGrateS = sCursor + 4.5 + rng() * 1.6;
      } else {
        const slabLen = 0.60;
        const deltaS = slabLen / Math.max(0.85, scalePerS);
        const sMid = sCursor + deltaS * 0.5;
        const midFrame = getRoadFrame(sMid);
        const pos = roadToWorld(sMid, side * coverCenterOffset, 0);
        // Subtle real-world weathering tint & micro-tilt per concrete slab
        slabPlacements.push({
          pos,
          yaw: midFrame.yaw,
          length: slabLen - 0.016,
          width: coverWidth,
          tiltX: (rng() - 0.5) * 0.008,
          tiltZ: (rng() - 0.5) * 0.008,
          yJitter: (rng() - 0.5) * 0.004,
          shade: 0.86 + rng() * 0.22,
        });
        sCursor += deltaS;
      }
    }
  }

  // Instanced precast concrete cover slabs
  const slabGeom = new THREE.BoxGeometry(coverWidth, 0.048, 0.584);
  const slabInstanced = new THREE.InstancedMesh(slabGeom, slabConcreteMat, slabPlacements.length);
  slabInstanced.name = 'gutterConcreteSlabs';
  slabInstanced.receiveShadow = true;
  slabInstanced.castShadow = true;

  // Dark finger-lift slots (notches) on precast concrete covers
  const notchGeom = new THREE.BoxGeometry(0.055, 0.006, 0.022);
  const notchMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x16191d),
    roughness: 0.9,
    metalness: 0.0,
  });
  const notchInstanced = new THREE.InstancedMesh(
    notchGeom,
    notchMat,
    slabPlacements.length * 2
  );

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  slabPlacements.forEach((p, idx) => {
    dummy.position.set(p.pos.x, -0.011 + p.yJitter, p.pos.z);
    dummy.rotation.set(p.tiltX, p.yaw, p.tiltZ);
    dummy.scale.set(1, 1, p.length / 0.584);
    dummy.updateMatrix();
    slabInstanced.setMatrixAt(idx, dummy.matrix);
    colorTmp.setRGB(p.shade, p.shade * 0.99, p.shade * 0.97);
    slabInstanced.setColorAt(idx, colorTmp);

    // Two subtle hand-lift cutouts at front/back edge of each slab
    const fwdX = Math.sin(p.yaw);
    const fwdZ = Math.cos(p.yaw);
    const halfOff = p.length * 0.43;
    for (let k = 0; k < 2; k++) {
      const sign = k === 0 ? -1 : 1;
      dummy.position.set(
        p.pos.x + fwdX * halfOff * sign,
        0.012 + p.yJitter,
        p.pos.z + fwdZ * halfOff * sign
      );
      dummy.rotation.set(p.tiltX, p.yaw, p.tiltZ);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      notchInstanced.setMatrixAt(idx * 2 + k, dummy.matrix);
    }
  });
  slabInstanced.instanceMatrix.needsUpdate = true;
  if (slabInstanced.instanceColor) slabInstanced.instanceColor.needsUpdate = true;
  notchInstanced.instanceMatrix.needsUpdate = true;

  group.add(slabInstanced);
  group.add(notchInstanced);

  // Instanced galvanized steel drainage grates (frame + textured grate top + physical bearing bars)
  const grateCount = gratePlacements.length;
  const grateTopGeom = new THREE.PlaneGeometry(coverWidth - 0.022, 0.92);
  grateTopGeom.rotateX(-Math.PI / 2);
  // Tile metalGrate nicely across the grate rectangle
  const gtUv = grateTopGeom.attributes.uv;
  for (let i = 0; i < gtUv.count; i++) {
    gtUv.setXY(i, gtUv.getX(i) * 1.0, gtUv.getY(i) * 3.0);
  }
  const grateTopInstanced = new THREE.InstancedMesh(grateTopGeom, grateTopMat, grateCount);
  grateTopInstanced.name = 'gutterMetalGrates';
  grateTopInstanced.receiveShadow = true;

  // Frame rails (2 side rails + 2 end rails per grate) + 7 physical cross-bars per grate
  const barsPerGrate = 7;
  const sideRailGeom = new THREE.BoxGeometry(0.018, 0.032, 0.926);
  const endRailGeom = new THREE.BoxGeometry(coverWidth, 0.032, 0.018);
  const crossBarGeom = new THREE.BoxGeometry(coverWidth - 0.024, 0.022, 0.011);

  const sideRailsInst = new THREE.InstancedMesh(sideRailGeom, grateFrameMat, grateCount * 2);
  const endRailsInst = new THREE.InstancedMesh(endRailGeom, grateFrameMat, grateCount * 2);
  const crossBarsInst = new THREE.InstancedMesh(
    crossBarGeom,
    grateFrameMat,
    grateCount * barsPerGrate
  );
  sideRailsInst.receiveShadow = true;
  endRailsInst.receiveShadow = true;
  crossBarsInst.receiveShadow = true;

  gratePlacements.forEach((g, idx) => {
    const fwdX = Math.sin(g.yaw);
    const fwdZ = Math.cos(g.yaw);
    const rightX = Math.cos(g.yaw);
    const rightZ = -Math.sin(g.yaw);
    const grateY = 0.008;

    // Top textured grate sheet
    dummy.position.set(g.pos.x, grateY, g.pos.z);
    dummy.rotation.set(0, g.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    grateTopInstanced.setMatrixAt(idx, dummy.matrix);

    // Side rails along +/- local X
    const halfW = g.width * 0.5 - 0.009;
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const sgn = sIdx === 0 ? -1 : 1;
      dummy.position.set(
        g.pos.x + rightX * halfW * sgn,
        grateY - 0.014,
        g.pos.z + rightZ * halfW * sgn
      );
      dummy.rotation.set(0, g.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sideRailsInst.setMatrixAt(idx * 2 + sIdx, dummy.matrix);
    }

    // End rails along +/- local Z
    const halfL = 0.454;
    for (let eIdx = 0; eIdx < 2; eIdx++) {
      const sgn = eIdx === 0 ? -1 : 1;
      dummy.position.set(
        g.pos.x + fwdX * halfL * sgn,
        grateY - 0.014,
        g.pos.z + fwdZ * halfL * sgn
      );
      dummy.rotation.set(0, g.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      endRailsInst.setMatrixAt(idx * 2 + eIdx, dummy.matrix);
    }

    // Cross bearing bars inside grate
    for (let b = 0; b < barsPerGrate; b++) {
      const t = ((b + 1) / (barsPerGrate + 1) - 0.5) * 0.88;
      dummy.position.set(g.pos.x + fwdX * t, grateY - 0.010, g.pos.z + fwdZ * t);
      dummy.rotation.set(0, g.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      crossBarsInst.setMatrixAt(idx * barsPerGrate + b, dummy.matrix);
    }
  });

  grateTopInstanced.instanceMatrix.needsUpdate = true;
  sideRailsInst.instanceMatrix.needsUpdate = true;
  endRailsInst.instanceMatrix.needsUpdate = true;
  crossBarsInst.instanceMatrix.needsUpdate = true;

  group.add(grateTopInstanced);
  group.add(sideRailsInst);
  group.add(endRailsInst);
  group.add(crossBarsInst);

  // ---------------------------------------------------------------------------
  // 5. Frame Update
  // ---------------------------------------------------------------------------
  function update(time) {
    roadUniforms.uTime.value = time;
    if (planarReflection && planarReflection.isEnabled()) {
      if (planarReflection.renderTarget?.texture) {
        roadUniforms.uReflectionMap.value = planarReflection.renderTarget.texture;
        roadUniforms.uHasReflection.value = 1.0;
      }
      if (planarReflection.blurredTarget?.texture) {
        roadUniforms.uBlurredReflectionMap.value = planarReflection.blurredTarget.texture;
        roadUniforms.uHasBlurredReflection.value = 1.0;
      }
      if (planarReflection.textureMatrix) {
        roadUniforms.uTextureMatrix.value = planarReflection.textureMatrix;
      }
    } else {
      roadUniforms.uHasReflection.value = 0.0;
      roadUniforms.uHasBlurredReflection.value = 0.0;
    }
  }

  // Expand underground catch plane so it covers the whole Japanese town cleanly
  catchMesh.scale.set(4.5, 1, 2.5);

  return { group, roadMesh, roadMaterial, roadUniforms, update };
}
