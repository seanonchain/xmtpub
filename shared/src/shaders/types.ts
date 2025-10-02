/**
 * Shared shader metadata types (DOM-agnostic)
 */

export interface ShaderDefinition {
  name: string;
  scale: number;
  weight: number; // Percentage weight for random selection
  fragmentShader: string;
  /** How many base colors this shader uses (1-3). Defaults to 1 when omitted. */
  colorCount?: number;
}

// Shader names as const for type safety
export const SHADER_NAMES = [
  'Blank',
  'Phosphor',
  'Siri',
  'Quantum',
  'Nebula',
  'Accretion',
  'Cube',
  'Orbital',
  'Orb',
  'Radiant',
  'Gimbal',
  'Cosmic',
  'Auroral',
  'Storm'
] as const;

export type ShaderName = typeof SHADER_NAMES[number];
