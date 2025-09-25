/**
 * Color generation utilities for hexagon shaders
 * Random, bright, high-saturation colors chosen by phase.
 */

import { phaseToRGB, rgbToString } from './phaseToRGB';

export interface HexagonColors {
  phases: number[];
  names: string[]; // We use hex strings so the swatch label reflects the chosen color
}

const TWO_PI = Math.PI * 2;

function clampPhase(p: number): number {
  // keep within [0, 2π)
  p %= TWO_PI;
  if (p < 0) p += TWO_PI;
  return p;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function isBrightAndVivid(phase: number): boolean {
  const { r, g, b } = phaseToRGB(phase);
  const maxc = Math.max(r, g, b);
  const minc = Math.min(r, g, b);
  const saturation = maxc - minc; // 0..255 range proxy for vividness
  // Use value (max channel) instead of luma to avoid green bias.
  // Accept either: bright + moderate saturation (for whitish yellows),
  // or very high saturation even if slightly darker (for deep blues/purples/reds).
  const brightAndColorful = maxc >= 190 && saturation >= 40; // includes whitish-yellows
  const deepAndVivid = maxc >= 150 && saturation >= 120;     // includes deep blues/purples/reds/pinks
  return brightAndColorful || deepAndVivid;
}

function randomBrightPhase(): number {
  for (let i = 0; i < 50; i++) {
    const p = Math.random() * TWO_PI;
    if (isBrightAndVivid(p)) return p;
  }
  // Fallback: pick a golden-angle phase to spread a bit
  return clampPhase(Math.random() * TWO_PI + 2.3999632297);
}

function phaseDistance(a: number, b: number): number {
  const d = Math.abs(clampPhase(a) - clampPhase(b));
  return Math.min(d, TWO_PI - d);
}

/**
 * Generate random bright colors for a hexagon
 * - Ensures high brightness/saturation
 * - Ensures distinct hues when multiple colors are requested
 */
export function generateHexagonColors(colorCount: number = 1): HexagonColors {
  const phases: number[] = [];
  const MIN_SEPARATION = 0.8; // ~46 degrees separation

  while (phases.length < colorCount) {
    const p = randomBrightPhase();
    if (phases.every((q) => phaseDistance(p, q) >= MIN_SEPARATION)) {
      phases.push(p);
    }
    // Safety valve
    if (phases.length === 0 && phases.length < colorCount) {
      phases.push(p);
    }
  }

  const names = phases.map((phase) => {
    const rgb = phaseToRGB(phase);
    return rgbToHex(rgb.r, rgb.g, rgb.b);
  });

  return { phases, names };
}

/**
 * Generate random bright colors for multiple hexagons
 */
export function generateMultipleHexagonColors(
  hexagonCount: number,
  colorsPerHexagon: number = 1
): HexagonColors[] {
  const results: HexagonColors[] = [];
  for (let i = 0; i < hexagonCount; i++) {
    results.push(generateHexagonColors(colorsPerHexagon));
  }
  return results;
}

/**
 * Get grayscale phases for blank/empty hexagons
 */
export function getGrayscalePhases(): number[] {
  return [0, 2.094, 4.188]; // Phases that produce gray when used
}
