/**
 * Color phase conversion utilities
 */

export interface RGB {
  r: number;
  g: number;
  b: number;
}

/**
 * Convert a phase value to RGB color
 * @param phase - Phase value (typically 0-2π)
 * @returns RGB color values (0-255)
 */
export function phaseToRGB(phase: number): RGB {
  const r = Math.floor((Math.cos(phase) * 0.5 + 0.5) * 255);
  const g = Math.floor((Math.cos(phase + 2.094) * 0.5 + 0.5) * 255);
  const b = Math.floor((Math.cos(phase + 4.188) * 0.5 + 0.5) * 255);
  return { r, g, b };
}

/**
 * Convert RGB to CSS color string
 */
export function rgbToString(rgb: RGB, alpha: number = 1): string {
  if (alpha < 1) {
    return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
  }
  return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
}

/**
 * Convert phase directly to CSS color string
 */
export function phaseToColorString(phase: number, alpha: number = 1): string {
  const rgb = phaseToRGB(phase);
  return rgbToString(rgb, alpha);
}