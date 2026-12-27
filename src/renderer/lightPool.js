import * as THREE from 'three';

/**
 * Dynamic GPU-friendly PointLight Pool.
 * Allows the entire Japanese town to have 35+ glowing streetlamps, izakaya lanterns,
 * vending machines, and shrine lanterns while the WebGL fragment shader ONLY ever
 * evaluates `poolSize` (default 6) real-time PointLights per pixel!
 */
export function createLightPool(scene, poolSize = 6) {
  const pool = [];
  for (let i = 0; i < poolSize; i++) {
    const light = new THREE.PointLight(0xffa44a, 0, 18, 1.85);
    light.castShadow = false;
    light.position.set(0, -100, 0);
    scene.add(light);
    pool.push(light);
  }

  const anchors = [];
  const scored = [];
  const maxActiveDistSq = 44 * 44;

  function registerLight({
    position,
    color = 0xff9d42,
    intensity = 15,
    distance = 17,
    decay = 1.85,
    nightOnly = true,
    dayScale = 0.0,
  }) {
    const entry = {
      position: position.clone(),
      color: new THREE.Color(color),
      intensity,
      distance,
      decay,
      nightOnly,
      dayScale,
      distSq: 0,
    };
    anchors.push(entry);
    scored.push(entry);
    return entry;
  }

  function update(cameraPos, nightFactor = 1.0) {
    const cx = cameraPos.x;
    const cy = cameraPos.y;
    const cz = cameraPos.z;

    let activeCount = 0;
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const dx = a.position.x - cx;
      const dy = a.position.y - cy;
      const dz = a.position.z - cz;
      const dSq = dx * dx + dy * dy + dz * dz;
      a.distSq = dSq;

      const timeMult = a.nightOnly
        ? THREE.MathUtils.lerp(a.dayScale, 1.0, nightFactor)
        : 1.0;

      if (dSq < maxActiveDistSq && timeMult > 0.02) {
        scored[activeCount++] = a;
      }
    }

    // Partial selection sort for top `poolSize` closest lights (zero allocations!)
    const pick = Math.min(poolSize, activeCount);
    for (let i = 0; i < pick; i++) {
      let minIdx = i;
      let minDist = scored[i].distSq;
      for (let j = i + 1; j < activeCount; j++) {
        if (scored[j].distSq < minDist) {
          minDist = scored[j].distSq;
          minIdx = j;
        }
      }
      if (minIdx !== i) {
        const tmp = scored[i];
        scored[i] = scored[minIdx];
        scored[minIdx] = tmp;
      }
    }

    for (let i = 0; i < poolSize; i++) {
      const light = pool[i];
      if (i < pick) {
        const a = scored[i];
        const dist = Math.sqrt(a.distSq);
        // Smooth distance fade between 30m and 44m so lights glide in/out seamlessly
        const distFade = 1.0 - THREE.MathUtils.smoothstep(dist, 30, 44);
        const timeMult = a.nightOnly
          ? THREE.MathUtils.lerp(a.dayScale, 1.0, nightFactor)
          : 1.0;
        light.position.copy(a.position);
        light.color.copy(a.color);
        light.distance = a.distance;
        light.decay = a.decay;
        light.intensity = a.intensity * distFade * timeMult;
      } else {
        light.intensity = 0;
      }
    }
  }

  return {
    registerLight,
    update,
    pool,
    anchors,
  };
}
