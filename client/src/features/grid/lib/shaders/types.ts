/**
 * Shader system type definitions
 */

export interface ShaderDefinition {
  name: string;
  scale: number;
  weight: number; // Percentage weight for random selection
  fragmentShader: string;
  // How many base colors this shader uses (1-3). 1 by default.
  colorCount?: number;
}

export interface ShaderUniforms {
  t: WebGLUniformLocation | null; // Time
  r: WebGLUniformLocation | null; // Resolution
  colorPhases: WebGLUniformLocation | null; // Color phases (vec3)
  colorPhases2?: WebGLUniformLocation | null; // Additional colors for some shaders
  slowTime: WebGLUniformLocation | null; // Slow rotation time
  scale: WebGLUniformLocation | null; // Shader scale factor
}

export interface ShaderProgram {
  program: WebGLProgram;
  uniforms: ShaderUniforms;
  vao: WebGLVertexArrayObject;
}

export interface ShaderContext {
  gl: WebGL2RenderingContext;
  canvas: HTMLCanvasElement;
  shaderProgram: ShaderProgram | null;
  startTime: number;
  isPaused: boolean;
  pausedTime: number;
  colors: number[]; // Phase values for colors
}

export interface ShaderRendererProps {
  shaderIndex: number;
  colors: number[];
  width: number;
  height: number;
  isPaused?: boolean;
  startTimeOffset?: number;
  className?: string;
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
