import * as THREE from 'three';
import {
  getRoadHeight,
  roadToWorld,
  worldToRoad,
  WALK_HALF_WIDTH,
} from './roadPath.js';

/**
 * Shared layout constants & 2D walkable navigation map for the expanded
 * Japanese Town district (~120m x 110m explorable street loop + canal + shrine + park).
 */
export const CROSS_SOUTH_Z = -21.0; // Shotengai shopping crossroad (alley s ≈ 21)
export const CROSS_NORTH_Z = -56.5; // Canal & Shrine boulevard (alley s ≈ 56.5)
export const WEST_LANE_X = -38.0;   // Quiet western residential lane
export const EAST_AVE_X = 40.0;     // Wide eastern town avenue
export const CANAL_Z = -64.5;       // Calm rainwater canal running east-west
export const BRIDGE_X = -14.0;      // Traditional stone/timber bridge over canal

// Alley s-ranges where cross streets intersect the main alley (houses skip these gaps!)
export const ALLEY_CROSS_GAPS = [
  { sMin: 16.5, sMax: 25.5 }, // South Shotengai Crossroad
  { sMin: 51.5, sMax: 61.5 }, // North Canal Boulevard
];

export function isInAlleyCrossGap(s, halfLen = 0) {
  for (const g of ALLEY_CROSS_GAPS) {
    if (s + halfLen > g.sMin && s - halfLen < g.sMax) return true;
  }
  return false;
}

/**
 * Rectangular walkable town corridors, intersections, bridge, shrine plaza & pocket park.
 */
export const WALK_RECTS = [
  // South Shotengai Shopping Cross Street
  { name: 'Shotengai Crossroad', xMin: -42.5, xMax: 44.5, zMin: CROSS_SOUTH_Z - 2.9, zMax: CROSS_SOUTH_Z + 2.9, yBase: 0.02 },
  // North Canal Boulevard
  { name: 'Canal Boulevard', xMin: -42.5, xMax: 45.5, zMin: CROSS_NORTH_Z - 3.2, zMax: CROSS_NORTH_Z + 3.2, yBase: 0.02 },
  // West Backstreet connecting South & North roads
  { name: 'West Backstreet', xMin: WEST_LANE_X - 2.3, xMax: WEST_LANE_X + 2.3, zMin: CROSS_NORTH_Z - 3.2, zMax: 4.5, yBase: 0.02 },
  // East Town Avenue connecting South & North roads
  { name: 'East Avenue', xMin: EAST_AVE_X - 3.5, xMax: EAST_AVE_X + 3.5, zMin: CROSS_NORTH_Z - 3.2, zMax: 8.5, yBase: 0.02 },
  // Pedestrian Bridge crossing the canal toward the Shrine
  { name: 'Canal Bridge', xMin: BRIDGE_X - 2.0, xMax: BRIDGE_X + 2.0, zMin: -70.5, zMax: CROSS_NORTH_Z - 2.4, yBase: 0.06, isBridge: true },
  // Hillside Shinto Shrine Plaza north of the canal
  { name: 'Shrine Plaza', xMin: -25.0, xMax: -3.5, zMin: -83.5, zMax: -69.5, yBase: 0.05 },
  // East Neighborhood Pocket Park
  { name: 'East Pocket Park', xMin: EAST_AVE_X + 2.8, xMax: 55.0, zMin: -41.5, zMax: -27.0, yBase: 0.04 },
];

// Solid obstacle boxes (cars, park trees, benches, streetlamp, shrine pillars) so player walks smoothly around them
const OBSTACLES = [
  // Main alley car (parked slightly right around s = 44 so player can pass on left!)
  { cx: 3.1, cz: -44.0, rx: 1.05, rz: 2.35 },
  // East Avenue parked car
  { cx: EAST_AVE_X + 1.6, cz: -38.5, rx: 1.15, rz: 2.45 },
  // Sakura Pocket Park trees, benches & central lamp
  { cx: 54.2, cz: -39.2, rx: 0.72, rz: 0.72 },
  { cx: 54.5, cz: -28.8, rx: 0.72, rz: 0.72 },
  { cx: 46.8, cz: -39.5, rx: 0.70, rz: 0.70 },
  { cx: 49.5, cz: -34.2, rx: 0.34, rz: 0.34 },
  { cx: 53.2, cz: -38.5, rx: 0.45, rz: 0.98 },
  { cx: 53.2, cz: -34.0, rx: 0.45, rz: 0.98 },
  { cx: 53.2, cz: -29.5, rx: 0.45, rz: 0.98 },
  // Park border hedges & azalea cluster
  { cx: 50.2, cz: -41.4, rx: 5.8, rz: 0.52 },
  { cx: 50.2, cz: -27.0, rx: 5.8, rz: 0.52 },
  { cx: 46.2, cz: -28.5, rx: 0.85, rz: 0.85 },
  // Inari Shrine Torii pillars (±2.15, -71.5), stone toro lanterns (±3.6, -74.5 / -79.0) & flanking bushes
  { cx: BRIDGE_X - 2.15, cz: -71.5, rx: 0.38, rz: 0.38 },
  { cx: BRIDGE_X + 2.15, cz: -71.5, rx: 0.38, rz: 0.38 },
  { cx: BRIDGE_X - 3.6, cz: -74.5, rx: 0.42, rz: 0.42 },
  { cx: BRIDGE_X + 3.6, cz: -74.5, rx: 0.42, rz: 0.42 },
  { cx: BRIDGE_X - 3.6, cz: -79.0, rx: 0.42, rz: 0.42 },
  { cx: BRIDGE_X + 3.6, cz: -79.0, rx: 0.42, rz: 0.42 },
  { cx: BRIDGE_X - 5.2, cz: -76.5, rx: 1.15, rz: 1.15 },
  { cx: BRIDGE_X + 5.2, cz: -76.5, rx: 1.15, rz: 1.15 },
  { cx: BRIDGE_X - 6.8, cz: -82.5, rx: 1.05, rz: 1.05 },
  { cx: BRIDGE_X + 6.8, cz: -82.5, rx: 1.05, rz: 1.05 },
  { cx: BRIDGE_X - 7.4, cz: -71.2, rx: 3.15, rz: 0.55 },
  { cx: BRIDGE_X + 7.4, cz: -71.2, rx: 3.15, rz: 0.55 },
  // New floraCraft solid tree trunks inside Pocket Park & Shrine Plaza edges
  { cx: 49.5, cz: -40.5, rx: 0.62, rz: 0.62 },
  { cx: -4.2, cz: -72.2, rx: 0.62, rz: 0.62 },
  { cx: -23.8, cz: -72.2, rx: 0.62, rz: 0.62 },
  { cx: -23.5, cz: -83.0, rx: 0.62, rz: 0.62 },
  { cx: -4.6, cz: -82.8, rx: 0.62, rz: 0.62 },
  // Inari Shrine Chozuya Pavilion, Ema Rack & Twin Kitsune Fox Pedestals (well outside center path x in [-17.5, -10.5])
  { cx: -7.2, cz: -75.5, rx: 1.55, rz: 1.35 },
  { cx: -20.5, cz: -76.0, rx: 1.30, rz: 0.75 },
  { cx: -18.15, cz: -73.0, rx: 0.62, rz: 0.62 },
  { cx: -9.85, cz: -73.0, rx: 0.62, rz: 0.62 },
];

function hitsObstacle(x, z) {
  for (let i = 0; i < OBSTACLES.length; i++) {
    const o = OBSTACLES[i];
    if (Math.abs(x - o.cx) < o.rx && Math.abs(z - o.cz) < o.rz) {
      return true;
    }
  }
  return false;
}

export function isPointWalkable(x, z) {
  if (hitsObstacle(x, z)) return false;

  // Check rectangular town streets, bridge, plaza & park
  for (let i = 0; i < WALK_RECTS.length; i++) {
    const r = WALK_RECTS[i];
    if (x >= r.xMin && x <= r.xMax && z >= r.zMin && z <= r.zMax) {
      return true;
    }
  }

  // Check main curving rain alley
  const { s, offset } = worldToRoad(x, z);
  if (s >= -6.5 && s <= 65.0 && Math.abs(offset) <= WALK_HALF_WIDTH + 0.08) {
    return true;
  }

  return false;
}

/**
 * Compute smooth ground elevation Y at any walkable (x, z) coordinate
 * (includes gentle road crown on main alley and slight arch over canal bridge).
 */
export function getTownGroundHeight(x, z) {
  // Subtle arch over the canal bridge
  if (x >= BRIDGE_X - 2.3 && x <= BRIDGE_X + 2.3 && z >= -70.5 && z <= -59.0) {
    const t = THREE.MathUtils.clamp((z - -70.5) / (-59.0 - -70.5), 0, 1);
    return 0.04 + Math.sin(t * Math.PI) * 0.34;
  }

  // Shrine plaza slightly raised stone terrace
  if (x >= -26.0 && x <= -3.0 && z >= -85.0 && z <= -69.5) {
    return 0.05;
  }

  // Check if on main alley
  const { s, offset } = worldToRoad(x, z);
  if (s >= -12 && s <= 74 && Math.abs(offset) <= 2.0) {
    return getRoadHeight(offset);
  }

  return 0.022;
}

/**
 * Return the human-readable neighborhood district name for HUD display.
 */
export function getDistrictName(x, z) {
  if (z < -69.0) return 'Inari Shrine Plaza';
  if (x >= BRIDGE_X - 2.5 && x <= BRIDGE_X + 2.5 && z <= -59.0 && z >= -70.5) return 'Hori Canal Bridge';
  if (z <= CROSS_NORTH_Z + 4.0 && z >= CROSS_NORTH_Z - 4.0) return 'Canal Boulevard';
  if (x >= EAST_AVE_X + 2.5 && z <= -26.5 && z >= -42.0) return 'Sakura Pocket Park';
  if (x >= EAST_AVE_X - 4.5) return 'East Town Avenue';
  if (x <= WEST_LANE_X + 4.0) return 'West Backstreet';
  if (z <= CROSS_SOUTH_Z + 3.8 && z >= CROSS_SOUTH_Z - 3.8) return 'Shotengai Crossroad';
  return 'Roji Rain Alley';
}

/**
 * Smooth 2D wall-sliding collision resolver across the entire connected Japanese town.
 * Never snags at intersections or snaps along curves!
 */
export function resolveTownMovement(prevX, prevZ, nextX, nextZ) {
  if (isPointWalkable(nextX, nextZ)) {
    return { x: nextX, z: nextZ, blockedX: false, blockedZ: false };
  }

  // Try sliding along X or Z independently
  const canSlideX = isPointWalkable(nextX, prevZ);
  const canSlideZ = isPointWalkable(prevX, nextZ);

  if (canSlideX && !canSlideZ) {
    return { x: nextX, z: prevZ, blockedX: false, blockedZ: true };
  }
  if (canSlideZ && !canSlideX) {
    return { x: prevX, z: nextZ, blockedX: true, blockedZ: false };
  }
  if (canSlideX && canSlideZ) {
    // Pick whichever axis moved farther
    if (Math.abs(nextX - prevX) >= Math.abs(nextZ - prevZ)) {
      return { x: nextX, z: prevZ, blockedX: false, blockedZ: true };
    }
    return { x: prevX, z: nextZ, blockedX: true, blockedZ: false };
  }

  // Fallback: if inside main alley curve edge, project cleanly onto alley boundary
  const { s, offset } = worldToRoad(nextX, nextZ);
  if (s >= -7.0 && s <= 65.5 && Math.abs(offset) < 3.2) {
    const cs = THREE.MathUtils.clamp(s, -6.4, 64.8);
    const co = THREE.MathUtils.clamp(offset, -WALK_HALF_WIDTH, WALK_HALF_WIDTH);
    const p = roadToWorld(cs, co, 0);
    if (!hitsObstacle(p.x, p.z)) {
      return { x: p.x, z: p.z, blockedX: true, blockedZ: true };
    }
  }

  return { x: prevX, z: prevZ, blockedX: true, blockedZ: true };
}
