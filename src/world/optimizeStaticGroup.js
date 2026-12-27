import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Normalize a BufferGeometry into world-transformed non-indexed form with
 * consistent (position, normal, uv) attributes so mergeGeometries succeeds cleanly.
 */
function prepareGeometryForMerge(mesh, inverseRootMatrix) {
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
  return geom;
}

/**
 * Batch static Mesh children within a rootGroup by shared Material (and optional spatial
 * Z-chunk so frustum culling discards geometry behind the camera and far down the alley),
 * preserving Lights, Sprites, SkinnedMeshes, and subtrees tagged with `userData.noMerge = true`.
 */
export function batchStaticGroup(rootGroup, options = {}) {
  const chunkSize = options.chunkSize ?? 26; // meters along Z; 0 disables spatial chunking

  rootGroup.updateMatrixWorld(true);
  const inverseRoot = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();

  const buckets = new Map(); // key -> { material, castShadow, receiveShadow, geos: [] }
  const meshesToRemove = [];
  const tmpPos = new THREE.Vector3();

  function walk(node) {
    if (node !== rootGroup && node.userData && node.userData.noMerge) {
      // Optionally batch INSIDE a dynamic subtree (e.g. a swaying tree canopy) locally!
      if (node.userData.batchInternally) {
        batchStaticGroup(node, { chunkSize: 0 });
      }
      return;
    }

    // Copy children array since we may mutate later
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
        const prepared = prepareGeometryForMerge(child, inverseRoot);
        if (prepared) {
          const mat = child.material;
          let chunkIdx = 0;
          if (chunkSize > 0) {
            tmpPos.setFromMatrixPosition(child.matrixWorld);
            chunkIdx = Math.floor(tmpPos.z / chunkSize);
          }
          const key = `${mat.uuid}_${child.castShadow ? 1 : 0}_${child.receiveShadow ? 1 : 0}_${chunkIdx}`;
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

  for (const m of meshesToRemove) {
    if (m.parent) m.parent.remove(m);
  }

  return mergedCount;
}
