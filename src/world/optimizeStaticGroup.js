import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Normalize a BufferGeometry into world-transformed non-indexed form with
 * consistent (position, normal, uv[, color]) attributes so mergeGeometries succeeds cleanly.
 */
function prepareGeometryForMerge(mesh, inverseRootMatrix, bakeColor = null) {
  let geom = mesh.geometry;
  if (!geom || !geom.attributes || !geom.attributes.position) return null;

  geom = geom.index ? geom.toNonIndexed() : geom.clone();

  // Compute transform relative to rootGroup
  const relMatrix = new THREE.Matrix4().multiplyMatrices(inverseRootMatrix, mesh.matrixWorld);
  geom.applyMatrix4(relMatrix);

  if (!geom.attributes.normal) {
    geom.computeVertexNormals();
  }
  const count = geom.attributes.position.count;
  if (!geom.attributes.uv) {
    geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }

  // Keep only the standard attributes shared across primitive geometries
  for (const attrName of Object.keys(geom.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geom.deleteAttribute(attrName);
    }
  }

  // Bake linear material color into vertex colors so dozens of solid-color materials merge into 1 draw call!
  if (bakeColor) {
    const colors = new Float32Array(count * 3);
    const r = bakeColor.r;
    const g = bakeColor.g;
    const b = bakeColor.b;
    for (let i = 0; i < count; i++) {
      colors[i * 3 + 0] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  return geom;
}

/**
 * Classify plain solid-color untextured MeshStandardMaterials (no maps, no animated emissives,
 * no transparency, no custom shaders) into coarse PBR roughness/metalness tiers so their
 * albedo color can be baked into vertexColors and merged into ~6–8 canonical draw calls!
 */
function getVertexColorTier(mat) {
  if (!mat || !mat.isMeshStandardMaterial) return null;
  if (
    mat.map ||
    mat.normalMap ||
    mat.roughnessMap ||
    mat.metalnessMap ||
    mat.emissiveMap ||
    mat.alphaMap ||
    mat.aoMap ||
    mat.bumpMap ||
    mat.transparent ||
    mat.alphaTest > 0 ||
    mat.polygonOffset ||
    mat.vertexColors ||
    mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
    (mat.emissiveIntensity && mat.emissiveIntensity > 0.001 && mat.emissive && mat.emissive.getHex() !== 0)
  ) {
    return null;
  }
  // Quantize into 4 roughness tiers × 3 metalness tiers for faithful PBR shading in minimal draw calls
  const rawR = mat.roughness ?? 0.5;
  const rawM = mat.metalness ?? 0.0;
  const rTier = rawR < 0.30 ? 0 : rawR < 0.58 ? 1 : rawR < 0.80 ? 2 : 3;
  const mTier = rawM < 0.18 ? 0 : rawM < 0.55 ? 1 : 2;
  const rVal = [0.20, 0.45, 0.70, 0.88][rTier];
  const mVal = [0.04, 0.34, 0.78][mTier];
  return {
    key: `solidVC_${rTier}_${mTier}_${mat.side}`,
    roughness: rVal,
    metalness: mVal,
    side: mat.side,
  };
}

/**
 * Batch static Mesh children within a rootGroup by shared Material (plus vertex-color
 * consolidation for solid untextured PBR materials) and optional 2D spatial (X, Z) chunking,
 * preserving Lights, Sprites, SkinnedMeshes, and subtrees tagged with `userData.noMerge = true`.
 */
export function batchStaticGroup(rootGroup, options = {}) {
  const chunkSize = options.chunkSize ?? 30; // meters along X & Z; 0 disables spatial chunking
  const dedupMaterials = options.dedupMaterials ?? true;
  const disposeSourceGeometries = options.disposeSourceGeometries ?? false;

  rootGroup.updateMatrixWorld(true);
  const inverseRoot = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();

  const buckets = new Map(); // key -> { material, castShadow, receiveShadow, geos: [] }
  const vcMatCanonical = new Map(); // tier.key -> canonical vertexColors MeshStandardMaterial
  const meshesToRemove = [];
  const tmpPos = new THREE.Vector3();

  function walk(node) {
    if (node !== rootGroup && node.userData && node.userData.noMerge) {
      if (node.userData.batchInternally) {
        batchStaticGroup(node, { chunkSize: 0, dedupMaterials });
      }
      return;
    }

    const children = node.children.slice();
    for (const child of children) {
      if (
        child.isMesh &&
        !child.isInstancedMesh &&
        !child.isSkinnedMesh &&
        !Array.isArray(child.material) &&
        child.material &&
        !(child.userData && child.userData.noMerge)
      ) {
        let mat = child.material;
        let matKey = mat.uuid;
        let bakeColor = null;

        if (dedupMaterials) {
          const tier = getVertexColorTier(mat);
          if (tier) {
            bakeColor = mat.color || new THREE.Color(0xffffff);
            let canon = vcMatCanonical.get(tier.key);
            if (!canon) {
              canon = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                vertexColors: true,
                roughness: tier.roughness,
                metalness: tier.metalness,
                side: tier.side,
                name: tier.key,
              });
              vcMatCanonical.set(tier.key, canon);
            }
            mat = canon;
            matKey = tier.key;
          }
        }

        const prepared = prepareGeometryForMerge(child, inverseRoot, bakeColor);
        if (prepared) {
          let chunkKey = '0_0';
          if (chunkSize > 0) {
            tmpPos.setFromMatrixPosition(child.matrixWorld);
            const cx = Math.floor(tmpPos.x / chunkSize);
            const cz = Math.floor(tmpPos.z / chunkSize);
            chunkKey = `${cx}_${cz}`;
          }
          const key = `${matKey}_${child.castShadow ? 1 : 0}_${child.receiveShadow ? 1 : 0}_${chunkKey}`;
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = {
              material: mat,
              castShadow: child.castShadow,
              receiveShadow: child.receiveShadow,
              geos: [],
            };
            buckets.set(key, bucket);
          }
          bucket.geos.push(prepared);
          meshesToRemove.push(child);
        }
      } else {
        walk(child);
      }
    }
  }

  walk(rootGroup);

  if (meshesToRemove.length === 0) return 0;

  let mergedCount = 0;
  for (const bucket of buckets.values()) {
    if (bucket.geos.length === 0) continue;
    const mergedGeo = mergeGeometries(bucket.geos, false);
    for (const g of bucket.geos) g.dispose();
    if (!mergedGeo) continue;

    mergedGeo.computeBoundingBox();
    mergedGeo.computeBoundingSphere();
    const mergedMesh = new THREE.Mesh(mergedGeo, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.name = `Batched_${bucket.material.name || mergedCount}`;
    rootGroup.add(mergedMesh);
    mergedCount++;
  }

  const candidateGeos = disposeSourceGeometries ? new Set() : null;
  for (const m of meshesToRemove) {
    if (candidateGeos && m.geometry) candidateGeos.add(m.geometry);
    if (m.parent) m.parent.remove(m);
  }

  if (candidateGeos && candidateGeos.size > 0) {
    const stillUsed = new Set();
    rootGroup.traverse((o) => {
      if (o.geometry) stillUsed.add(o.geometry);
    });
    for (const g of candidateGeos) {
      if (!stillUsed.has(g)) g.dispose();
    }
  }

  return mergedCount;
}
