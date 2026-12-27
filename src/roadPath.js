import * as THREE from 'three';

/**
 * Shared geometric spine for the gently curving Japanese residential alley.
 * Coordinate convention:
 * - s: distance along the alley in meters, spanning [-14, 92].
 *   Player starts around s = 3.5 looking forward (+s, generally -Z).
 * - offset: lateral offset from road centerline in meters:
 *   negative = left side of alley, positive = right side of alley.
 * - y = 0: asphalt surface baseline (subtle crown raised ~0.025m at center).
 */

export const ALLEY_S_MIN = -14;
export const ALLEY_S_MAX = 92;

export const ROAD_HALF_WIDTH = 1.78;      // Total asphalt width ~3.56m
export const GUTTER_WIDTH = 0.34;         // U-shaped concrete channel each side
export const FENCE_OFFSET = 2.16;         // Concrete block / wood fence centerline
export const WALK_HALF_WIDTH = 1.48;      // Player walking collision margin
export const CAR_S = 44.0;                // Car position along the curve (leaves room to walk past to North Boulevard)

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Compute world X coordinate of alley centerline at distance s.
 * Nearly straight in foreground with subtle organic micro-sway,
 * then curves gently to the right (+X) past s = 22m so the distant car
 * sits framed at the bend and background houses close off the horizon.
 */
export function getCenterX(s) {
  const subtle = Math.sin(s * 0.085) * 0.12;
  const bend = Math.max(0, s - 22);
  const bendBlend = smoothstep(18, 34, s);
  const curve = bendBlend * (0.0046 * bend * bend + 0.000018 * bend * bend * bend);
  // Subtle S-curve behind spawn too
  const backBend = Math.max(0, -s - 2);
  const backCurve = -0.012 * backBend * backBend;
  return subtle + curve + backCurve;
}

/**
 * World Z coordinate (alley progresses into -Z).
 */
export function getCenterZ(s) {
  return -s;
}

/**
 * Subtle road crown height at lateral offset (meters).
 * Slight drainage slope toward both U-gutters.
 */
export function getRoadHeight(lateralOffset) {
  const u = Math.min(1, Math.abs(lateralOffset) / ROAD_HALF_WIDTH);
  return 0.028 * (1 - u * u);
}

/**
 * Returns local orthonormal frame at distance s along the alley:
 * - position: THREE.Vector3 on centerline (y = 0)
 * - tangent: unit forward vector (+s direction)
 * - right: unit lateral right vector (+offset direction)
 * - yaw: rotation around Y such that local +Z aligns with tangent
 */
export function getRoadFrame(s) {
  const eps = 0.05;
  const x0 = getCenterX(s - eps);
  const z0 = getCenterZ(s - eps);
  const x1 = getCenterX(s + eps);
  const z1 = getCenterZ(s + eps);

  const tangent = new THREE.Vector3(x1 - x0, 0, z1 - z0).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  // right = tangent x up (for tangent=(0,0,-1), right=(1,0,0))
  const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
  const position = new THREE.Vector3(getCenterX(s), 0, getCenterZ(s));
  const yaw = Math.atan2(tangent.x, tangent.z);

  return { position, tangent, right, yaw };
}

/**
 * Convert (s, lateralOffset, y) to world THREE.Vector3.
 */
export function roadToWorld(s, lateralOffset = 0, y = 0) {
  const { position, right } = getRoadFrame(s);
  return new THREE.Vector3(
    position.x + right.x * lateralOffset,
    y,
    position.z + right.z * lateralOffset
  );
}

/**
 * Accurate closest-point inverse: given world (x, z), return { s, offset, frame }.
 * Refines s via 3 Newton-like projection iterations along the curve tangent so
 * lateral clamping works smoothly even around the bend (s > 22) without snapping.
 */
export function worldToRoad(x, z) {
  let s = -z;
  let frame = getRoadFrame(s);
  for (let i = 0; i < 3; i++) {
    const dx = x - frame.position.x;
    const dz = z - frame.position.z;
    const along = dx * frame.tangent.x + dz * frame.tangent.z;
    // Scale step by 1 / |dp/ds| along tangent (since z = -s, tangent.z = -1 / |dp/ds|)
    const ds = along * Math.abs(frame.tangent.z);
    if (Math.abs(ds) < 1e-4) break;
    s += ds;
    frame = getRoadFrame(s);
  }
  const dx = x - frame.position.x;
  const dz = z - frame.position.z;
  const offset = dx * frame.right.x + dz * frame.right.z;
  return { s, offset, frame };
}

/**
 * Deterministic seeded PRNG (Mulberry32) so every procedural asset
 * is reproducible and stable across reloads.
 */
export function createRng(seed = 1337) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
