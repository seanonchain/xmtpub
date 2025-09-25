/**
 * Comprehensive hexagon tiling system with axial and cube coordinates
 */

// ============================================================================
// COORDINATE TYPES
// ============================================================================

/**
 * Axial coordinate system (q, r)
 * Efficient for hexagonal grid navigation
 */
export interface AxialCoordinate {
  q: number; // Column
  r: number; // Row
}

/**
 * Cube coordinate system (q, r, s)
 * Constraint: q + r + s = 0
 */
export interface CubeCoordinate {
  q: number;
  r: number;
  s: number;
}

/**
 * Offset coordinate system (col, row)
 * Used for rectangular grid storage
 */
export interface OffsetCoordinate {
  col: number;
  row: number;
}

/**
 * World space coordinates (x, y, z)
 */
export interface WorldCoordinate {
  x: number;
  y: number;
  z?: number;
}

// ============================================================================
// HEXAGON ORIENTATION
// ============================================================================

export enum HexOrientation {
  FLAT_TOP = 'flat',    // Flat side on top (what we're using)
  POINTY_TOP = 'pointy' // Point on top
}

export interface HexLayout {
  orientation: HexOrientation;
  size: number;      // Radius from center to vertex
  origin: WorldCoordinate; // Origin point for the grid
}

// ============================================================================
// COORDINATE CONVERSIONS
// ============================================================================

/**
 * Convert axial to cube coordinates
 */
export function axialToCube(axial: AxialCoordinate): CubeCoordinate {
  const s = -axial.q - axial.r;
  return { q: axial.q, r: axial.r, s };
}

/**
 * Convert cube to axial coordinates
 */
export function cubeToAxial(cube: CubeCoordinate): AxialCoordinate {
  return { q: cube.q, r: cube.r };
}

/**
 * Convert axial to offset coordinates (even-r horizontal layout)
 */
export function axialToOffsetEvenR(axial: AxialCoordinate): OffsetCoordinate {
  const col = axial.q + (axial.r + (axial.r & 1)) / 2;
  const row = axial.r;
  return { col, row };
}

/**
 * Convert offset to axial coordinates (even-r horizontal layout)
 */
export function offsetEvenRToAxial(offset: OffsetCoordinate): AxialCoordinate {
  const q = offset.col - (offset.row + (offset.row & 1)) / 2;
  const r = offset.row;
  return { q, r };
}

/**
 * Convert axial to offset coordinates (odd-r horizontal layout)
 */
export function axialToOffsetOddR(axial: AxialCoordinate): OffsetCoordinate {
  const col = axial.q + (axial.r - (axial.r & 1)) / 2;
  const row = axial.r;
  return { col, row };
}

/**
 * Convert offset to axial coordinates (odd-r horizontal layout)
 */
export function offsetOddRToAxial(offset: OffsetCoordinate): AxialCoordinate {
  const q = offset.col - (offset.row - (offset.row & 1)) / 2;
  const r = offset.row;
  return { q, r };
}

// ============================================================================
// HEXAGON TO WORLD POSITION
// ============================================================================

/**
 * Convert hexagon coordinates to world position (flat-top orientation)
 */
export function hexToWorldFlatTop(
  hex: AxialCoordinate,
  size: number,
  origin: WorldCoordinate = { x: 0, y: 0 }
): WorldCoordinate {
  const x = size * (3/2 * hex.q);
  const y = size * (Math.sqrt(3) * hex.r + Math.sqrt(3)/2 * hex.q);
  return {
    x: x + origin.x,
    y: y + origin.y,
    z: origin.z || 0
  };
}

/**
 * Convert hexagon coordinates to world position (pointy-top orientation)
 */
export function hexToWorldPointyTop(
  hex: AxialCoordinate,
  size: number,
  origin: WorldCoordinate = { x: 0, y: 0 }
): WorldCoordinate {
  const x = size * (Math.sqrt(3) * hex.q + Math.sqrt(3)/2 * hex.r);
  const y = size * (3/2 * hex.r);
  return {
    x: x + origin.x,
    y: y + origin.y,
    z: origin.z || 0
  };
}

/**
 * Generic hex to world conversion based on layout
 */
export function hexToWorld(
  hex: AxialCoordinate,
  layout: HexLayout
): WorldCoordinate {
  if (layout.orientation === HexOrientation.FLAT_TOP) {
    return hexToWorldFlatTop(hex, layout.size, layout.origin);
  } else {
    return hexToWorldPointyTop(hex, layout.size, layout.origin);
  }
}

// ============================================================================
// WORLD TO HEXAGON POSITION
// ============================================================================

/**
 * Convert world position to hex coordinates (flat-top)
 */
export function worldToHexFlatTop(
  world: WorldCoordinate,
  size: number,
  origin: WorldCoordinate = { x: 0, y: 0 }
): AxialCoordinate {
  const x = world.x - origin.x;
  const y = world.y - origin.y;
  
  const q = (2/3 * x) / size;
  const r = (-1/3 * x + Math.sqrt(3)/3 * y) / size;
  
  return roundHex({ q, r });
}

/**
 * Convert world position to hex coordinates (pointy-top)
 */
export function worldToHexPointyTop(
  world: WorldCoordinate,
  size: number,
  origin: WorldCoordinate = { x: 0, y: 0 }
): AxialCoordinate {
  const x = world.x - origin.x;
  const y = world.y - origin.y;
  
  const q = (Math.sqrt(3)/3 * x - 1/3 * y) / size;
  const r = (2/3 * y) / size;
  
  return roundHex({ q, r });
}

/**
 * Round fractional hex coordinates to nearest hex
 */
export function roundHex(hex: AxialCoordinate): AxialCoordinate {
  const cube = axialToCube(hex);
  
  let rq = Math.round(cube.q);
  let rr = Math.round(cube.r);
  let rs = Math.round(cube.s);
  
  const qDiff = Math.abs(rq - cube.q);
  const rDiff = Math.abs(rr - cube.r);
  const sDiff = Math.abs(rs - cube.s);
  
  if (qDiff > rDiff && qDiff > sDiff) {
    rq = -rr - rs;
  } else if (rDiff > sDiff) {
    rr = -rq - rs;
  } else {
    rs = -rq - rr;
  }
  
  return cubeToAxial({ q: rq, r: rr, s: rs });
}

// ============================================================================
// NEIGHBOR CALCULATIONS
// ============================================================================

/**
 * Direction vectors for hexagon neighbors (flat-top)
 */
const FLAT_TOP_DIRECTIONS: AxialCoordinate[] = [
  { q: 1, r: 0 },   // East
  { q: 1, r: -1 },  // Northeast
  { q: 0, r: -1 },  // Northwest
  { q: -1, r: 0 },  // West
  { q: -1, r: 1 },  // Southwest
  { q: 0, r: 1 }    // Southeast
];

/**
 * Direction vectors for hexagon neighbors (pointy-top)
 */
const POINTY_TOP_DIRECTIONS: AxialCoordinate[] = [
  { q: 1, r: 0 },   // Northeast
  { q: 0, r: 1 },   // East
  { q: -1, r: 1 },  // Southeast
  { q: -1, r: 0 },  // Southwest
  { q: 0, r: -1 },  // West
  { q: 1, r: -1 }   // Northwest
];

/**
 * Get a specific neighbor of a hexagon
 */
export function getNeighbor(
  hex: AxialCoordinate,
  direction: number,
  orientation: HexOrientation = HexOrientation.FLAT_TOP
): AxialCoordinate {
  const directions = orientation === HexOrientation.FLAT_TOP
    ? FLAT_TOP_DIRECTIONS
    : POINTY_TOP_DIRECTIONS;
  
  const dir = directions[direction % 6];
  return {
    q: hex.q + dir.q,
    r: hex.r + dir.r
  };
}

/**
 * Get all neighbors of a hexagon
 */
export function getAllNeighbors(
  hex: AxialCoordinate,
  orientation: HexOrientation = HexOrientation.FLAT_TOP
): AxialCoordinate[] {
  const neighbors: AxialCoordinate[] = [];
  for (let i = 0; i < 6; i++) {
    neighbors.push(getNeighbor(hex, i, orientation));
  }
  return neighbors;
}

/**
 * Calculate distance between two hexagons
 */
export function hexDistance(a: AxialCoordinate, b: AxialCoordinate): number {
  const ac = axialToCube(a);
  const bc = axialToCube(b);
  return (Math.abs(ac.q - bc.q) + Math.abs(ac.r - bc.r) + Math.abs(ac.s - bc.s)) / 2;
}

/**
 * Get all hexagons within a certain distance
 */
export function getHexagonsInRange(
  center: AxialCoordinate,
  range: number
): AxialCoordinate[] {
  const results: AxialCoordinate[] = [];
  
  for (let q = -range; q <= range; q++) {
    for (let r = Math.max(-range, -q - range); r <= Math.min(range, -q + range); r++) {
      results.push({
        q: center.q + q,
        r: center.r + r
      });
    }
  }
  
  return results;
}

/**
 * Get hexagons in a ring at a specific distance
 */
export function getHexagonRing(
  center: AxialCoordinate,
  radius: number,
  orientation: HexOrientation = HexOrientation.FLAT_TOP
): AxialCoordinate[] {
  if (radius === 0) return [center];
  
  const results: AxialCoordinate[] = [];
  let hex = {
    q: center.q - radius,
    r: center.r + radius
  };
  
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < radius; j++) {
      results.push({ ...hex });
      hex = getNeighbor(hex, i, orientation);
    }
  }
  
  return results;
}

// ============================================================================
// GRID GENERATION
// ============================================================================

/**
 * Generate a rectangular grid of hexagons
 */
export function generateRectangularGrid(
  width: number,
  height: number,
  orientation: HexOrientation = HexOrientation.FLAT_TOP
): AxialCoordinate[] {
  const hexagons: AxialCoordinate[] = [];
  
  if (orientation === HexOrientation.FLAT_TOP) {
    for (let r = 0; r < height; r++) {
      const rOffset = Math.floor(r / 2);
      for (let q = -rOffset; q < width - rOffset; q++) {
        hexagons.push({ q, r });
      }
    }
  } else {
    for (let q = 0; q < width; q++) {
      const qOffset = Math.floor(q / 2);
      for (let r = -qOffset; r < height - qOffset; r++) {
        hexagons.push({ q, r });
      }
    }
  }
  
  return hexagons;
}

/**
 * Generate a hexagonal-shaped grid
 */
export function generateHexagonalGrid(radius: number): AxialCoordinate[] {
  const hexagons: AxialCoordinate[] = [];
  
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r++) {
      hexagons.push({ q, r });
    }
  }
  
  return hexagons;
}

/**
 * Generate a spiral pattern of hexagons
 */
export function generateSpiralGrid(
  rings: number,
  orientation: HexOrientation = HexOrientation.FLAT_TOP
): AxialCoordinate[] {
  const hexagons: AxialCoordinate[] = [];
  const center = { q: 0, r: 0 };
  
  for (let ring = 0; ring <= rings; ring++) {
    const ringHexes = getHexagonRing(center, ring, orientation);
    hexagons.push(...ringHexes);
  }
  
  return hexagons;
}

// ============================================================================
// LINE DRAWING
// ============================================================================

/**
 * Linear interpolation
 */
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Get all hexagons along a line between two hexagons
 */
export function hexLineDraw(
  a: AxialCoordinate,
  b: AxialCoordinate
): AxialCoordinate[] {
  const distance = hexDistance(a, b);
  const results: AxialCoordinate[] = [];
  
  for (let i = 0; i <= distance; i++) {
    const t = distance === 0 ? 0 : i / distance;
    const q = lerp(a.q, b.q, t);
    const r = lerp(a.r, b.r, t);
    results.push(roundHex({ q, r }));
  }
  
  return results;
}

// ============================================================================
// PATH FINDING (Simple implementation)
// ============================================================================

/**
 * Find if a hexagon is passable (you can customize this)
 */
export type PassableCheck = (hex: AxialCoordinate) => boolean;

/**
 * Simple breadth-first search pathfinding
 */
export function findPath(
  start: AxialCoordinate,
  goal: AxialCoordinate,
  isPassable: PassableCheck,
  orientation: HexOrientation = HexOrientation.FLAT_TOP
): AxialCoordinate[] | null {
  const frontier: AxialCoordinate[] = [start];
  const cameFrom = new Map<string, AxialCoordinate | null>();
  const key = (h: AxialCoordinate) => `${h.q},${h.r}`;
  
  cameFrom.set(key(start), null);
  
  while (frontier.length > 0) {
    const current = frontier.shift()!;
    
    if (current.q === goal.q && current.r === goal.r) {
      // Reconstruct path
      const path: AxialCoordinate[] = [];
      let step: AxialCoordinate | null = goal;
      
      while (step) {
        path.unshift(step);
        step = cameFrom.get(key(step)) || null;
      }
      
      return path;
    }
    
    const neighbors = getAllNeighbors(current, orientation);
    for (const next of neighbors) {
      const nextKey = key(next);
      
      if (!cameFrom.has(nextKey) && isPassable(next)) {
        frontier.push(next);
        cameFrom.set(nextKey, current);
      }
    }
  }
  
  return null; // No path found
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Create a unique string key for a hexagon
 */
export function hexToKey(hex: AxialCoordinate): string {
  return `${hex.q},${hex.r}`;
}

/**
 * Parse a string key back to hexagon coordinates
 */
export function keyToHex(key: string): AxialCoordinate {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}

/**
 * Check if two hexagons are equal
 */
export function hexEquals(a: AxialCoordinate, b: AxialCoordinate): boolean {
  return a.q === b.q && a.r === b.r;
}

/**
 * Add two hexagon coordinates
 */
export function hexAdd(a: AxialCoordinate, b: AxialCoordinate): AxialCoordinate {
  return { q: a.q + b.q, r: a.r + b.r };
}

/**
 * Subtract two hexagon coordinates
 */
export function hexSubtract(a: AxialCoordinate, b: AxialCoordinate): AxialCoordinate {
  return { q: a.q - b.q, r: a.r - b.r };
}

/**
 * Multiply hexagon coordinates by a scalar
 */
export function hexScale(hex: AxialCoordinate, factor: number): AxialCoordinate {
  return { q: hex.q * factor, r: hex.r * factor };
}

/**
 * Rotate a hexagon around the origin
 */
export function hexRotateLeft(hex: AxialCoordinate): AxialCoordinate {
  const cube = axialToCube(hex);
  return cubeToAxial({ q: -cube.s, r: -cube.q, s: -cube.r });
}

export function hexRotateRight(hex: AxialCoordinate): AxialCoordinate {
  const cube = axialToCube(hex);
  return cubeToAxial({ q: -cube.r, r: -cube.s, s: -cube.q });
}

/**
 * Get the center point of a hexagon's edge
 */
export function getHexCorner(
  center: WorldCoordinate,
  size: number,
  corner: number,
  orientation: HexOrientation
): WorldCoordinate {
  const angleDeg = orientation === HexOrientation.FLAT_TOP
    ? 60 * corner
    : 60 * corner + 30;
  const angleRad = Math.PI / 180 * angleDeg;
  
  return {
    x: center.x + size * Math.cos(angleRad),
    y: center.y + size * Math.sin(angleRad),
    z: center.z
  };
}

/**
 * Get all corner points of a hexagon
 */
export function getHexCorners(
  center: WorldCoordinate,
  size: number,
  orientation: HexOrientation
): WorldCoordinate[] {
  const corners: WorldCoordinate[] = [];
  for (let i = 0; i < 6; i++) {
    corners.push(getHexCorner(center, size, i, orientation));
  }
  return corners;
}