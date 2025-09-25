/**
 * Hexagon neighbor calculation utilities
 */

import type { HexCoordinate } from './coordinates';

/**
 * Direction vectors for hexagon neighbors (pointy-top orientation)
 */
const NEIGHBOR_DIRECTIONS: HexCoordinate[] = [
  { q: 0, r: -1 },   // Top
  { q: 1, r: -1 },   // Top-right
  { q: 1, r: 0 },    // Bottom-right
  { q: 0, r: 1 },    // Bottom
  { q: -1, r: 1 },   // Bottom-left
  { q: -1, r: 0 }    // Top-left
];

/**
 * Get all neighbors of a hexagon
 */
export function getHexNeighbors(hex: HexCoordinate): HexCoordinate[] {
  return NEIGHBOR_DIRECTIONS.map(dir => ({
    q: hex.q + dir.q,
    r: hex.r + dir.r
  }));
}

/**
 * Get a specific neighbor by direction index (0-5)
 */
export function getHexNeighbor(hex: HexCoordinate, direction: number): HexCoordinate {
  const dir = NEIGHBOR_DIRECTIONS[direction % 6];
  return {
    q: hex.q + dir.q,
    r: hex.r + dir.r
  };
}

/**
 * Check if two hexagons are neighbors
 */
export function areNeighbors(a: HexCoordinate, b: HexCoordinate): boolean {
  const neighbors = getHexNeighbors(a);
  return neighbors.some(n => n.q === b.q && n.r === b.r);
}

/**
 * Get all hexagons within a certain radius
 */
export function getHexagonsInRadius(center: HexCoordinate, radius: number): HexCoordinate[] {
  const hexagons: HexCoordinate[] = [];
  
  for (let q = -radius; q <= radius; q++) {
    for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) {
      hexagons.push({
        q: center.q + q,
        r: center.r + r
      });
    }
  }
  
  return hexagons;
}

/**
 * Get hexagons forming a ring at a specific radius
 */
export function getHexagonRing(center: HexCoordinate, radius: number): HexCoordinate[] {
  if (radius === 0) return [center];
  
  const ring: HexCoordinate[] = [];
  let hex = {
    q: center.q + radius * NEIGHBOR_DIRECTIONS[4].q,
    r: center.r + radius * NEIGHBOR_DIRECTIONS[4].r
  };
  
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < radius; j++) {
      ring.push({ ...hex });
      hex = getHexNeighbor(hex, i);
    }
  }
  
  return ring;
}

/**
 * Find blank hexagons (purchasable) based on active hexagons
 * Returns all hexagons that are neighbors of active hexagons but not active themselves
 */
export function findBlankHexagons(activeHexagons: Set<string>): Set<string> {
  const blankHexagons = new Set<string>();
  
  activeHexagons.forEach(key => {
    const [q, r] = key.split(',').map(Number);
    const neighbors = getHexNeighbors({ q, r });
    
    neighbors.forEach(neighbor => {
      const neighborKey = `${neighbor.q},${neighbor.r}`;
      if (!activeHexagons.has(neighborKey)) {
        blankHexagons.add(neighborKey);
      }
    });
  });
  
  return blankHexagons;
}
