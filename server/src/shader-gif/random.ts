import { shaderDefinitions, getWeightedRandomShader } from '@shared/shaders/shaderDefinitions';
import type { ShaderDefinition, ShaderName } from '@shared/shaders/types';
import { SHADER_NAMES } from '@shared/shaders/types';
import { generateHexagonColors } from '@shared/shaders/colorGenerator';

export interface ShaderSelection {
  shaderIndex: number;
  shader: ShaderDefinition;
  shaderName: ShaderName;
  phases: number[];
  colorHexes: string[];
  canvasSize: number;
}

function resolveCanvasSize(shaderIndex: number): number {
  // Mirrors the client heuristic in useShaderAnimation.ts
  if (shaderIndex === 0 || shaderIndex === 7 || shaderIndex === 11) {
    return 360;
  }
  return 288;
}

export function selectShader(shaderIndex?: number): ShaderSelection {
  const index = typeof shaderIndex === 'number' ? shaderIndex : getWeightedRandomShader();
  const shader = shaderDefinitions[index];
  if (!shader) {
    throw new Error(`Shader index ${index} is not defined`);
  }
  const shaderName = (SHADER_NAMES[index] ?? "Blank") as ShaderName;
  const colorCount = shader.colorCount && shader.colorCount > 0 ? shader.colorCount : 1;
  const colors = generateHexagonColors(colorCount);

  return {
    shaderIndex: index,
    shader,
    shaderName,
    phases: colors.phases,
    colorHexes: colors.names,
    canvasSize: resolveCanvasSize(index),
  };
}
