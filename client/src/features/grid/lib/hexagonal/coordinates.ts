/**
 * Hexagonal coordinate system using axial coordinates (q, r)
 * Now integrated with comprehensive hex tiling system
 */

import type {
  AxialCoordinate as HexCoordinate,
  WorldCoordinate as PixelCoordinate,
} from './hexTiling';
import {
  hexToWorldFlatTop,
  hexToWorldPointyTop,
  worldToHexFlatTop,
  worldToHexPointyTop,
  roundHex as roundHexCoord,
  hexDistance as calculateHexDistance,
} from './hexTiling';

// Re-export types for backward compatibility
export type { HexCoordinate, PixelCoordinate };

export interface HexagonLayout {
  size: number; // Size of hexagon (distance from center to vertex)
  orientation: 'pointy' | 'flat'; // Hexagon orientation
}

/**
 * Convert axial hexagon coordinates to pixel coordinates
 * Using flat-top orientation by default
 */
export function hexToPixel(
  hex: HexCoordinate,
  layout: HexagonLayout = { size: 100, orientation: 'flat' }
): PixelCoordinate {
  const origin = { x: 0, y: 0 };
  
  if (layout.orientation === 'pointy') {
    return hexToWorldPointyTop(hex, layout.size, origin);
  } else {
    return hexToWorldFlatTop(hex, layout.size, origin);
  }
}

/**
 * Convert pixel coordinates to axial hexagon coordinates
 * Using flat-top orientation by default
 */
export function pixelToHex(
  pixel: PixelCoordinate,
  layout: HexagonLayout = { size: 100, orientation: 'flat' }
): HexCoordinate {
  const origin = { x: 0, y: 0 };
  
  if (layout.orientation === 'pointy') {
    return worldToHexPointyTop(pixel, layout.size, origin);
  } else {
    return worldToHexFlatTop(pixel, layout.size, origin);
  }
}

/**
 * Round fractional hex coordinates to nearest hex
 */
export function roundHex(hex: HexCoordinate): HexCoordinate {
  return roundHexCoord(hex);
}

/**
 * Calculate distance between two hexagons
 */
export function hexDistance(a: HexCoordinate, b: HexCoordinate): number {
  return calculateHexDistance(a, b);
}

/**
 * Get the center hexagon positions for the initial pattern
 * Returns 19 hexagons: 1 center + 6 inner ring + 12 outer ring
 */
export function getCenterHexagonPositions(): HexCoordinate[] {
  return [
    // Center (index 0)
    { q: 0, r: 0 },
    
    // Inner ring - clockwise spiral starting from north (indices 1-6)
    { q: 0, r: -1 },  // 1: N (directly north of center)
    { q: 1, r: -1 },  // 2: NE (to the right of 1)
    { q: 1, r: 0 },   // 3: SE (below 2)
    { q: 0, r: 1 },   // 4: S (below center)
    { q: -1, r: 1 },  // 5: SW (to the left of 4)
    { q: -1, r: 0 },  // 6: NW (above 5)
    
    // Outer ring - 12 hexagons (indices 7-18)
    { q: 2, r: -2 },  // 7
    { q: 2, r: -1 },  // 8
    { q: 2, r: 0 },   // 9
    { q: 1, r: 1 },   // 10
    { q: 0, r: 2 },   // 11
    { q: -1, r: 2 },  // 12
    { q: -2, r: 2 },  // 13
    { q: -2, r: 1 },  // 14
    { q: -2, r: 0 },  // 15
    { q: -1, r: -1 }, // 16
    { q: 0, r: -2 },  // 17
    { q: 1, r: -2 },  // 18
  ];
}

/**
 * Generate a string key for a hex coordinate
 */
export function hexToKey(hex: HexCoordinate): string {
  return `${hex.q},${hex.r}`;
}

/**
 * Parse a string key back to hex coordinate
 */
export function keyToHex(key: string): HexCoordinate {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}
