/**
 * WebGL utility functions for shader compilation and management
 */

import type { ShaderProgram, ShaderUniforms } from './types';

export function createShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shaderType = type === gl.VERTEX_SHADER ? 'VERTEX' : 'FRAGMENT';
  console.log(`[WebGL] Creating ${shaderType} shader...`);
  
  const shader = gl.createShader(type);
  if (!shader) {
    console.error(`[WebGL] Failed to create shader object`);
    return null;
  }
  
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  
  const compiled = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
  if (!compiled) {
    const error = gl.getShaderInfoLog(shader);
    console.error(`[WebGL] ${shaderType} shader compilation failed`);
    console.error('Compilation status:', compiled);
    console.error('Error message:', error || 'No error message available');
    
    // Check for WebGL error
    const glError = gl.getError();
    if (glError !== gl.NO_ERROR) {
      console.error('WebGL error code:', glError);
    }
    
    // Try to parse line number from error
    if (error) {
      const lineMatch = error.match(/ERROR: \d+:(\d+):/);
      if (lineMatch) {
        const lineNum = parseInt(lineMatch[1]);
        const lines = source.split('\n');
        console.error(`Error at line ${lineNum}:`, lines[lineNum - 1]);
        if (lineNum > 1) console.error(`Previous line:`, lines[lineNum - 2]);
        if (lineNum < lines.length) console.error(`Next line:`, lines[lineNum]);
      }
    }
    
    console.error('Shader source preview (first 500 chars):', source.substring(0, 500) + '...');
    gl.deleteShader(shader);
    return null;
  }
  console.log(`[WebGL] ${shaderType} shader compiled successfully`);
  
  return shader;
}

export function createProgram(
  gl: WebGL2RenderingContext,
  vertexShader: WebGLShader,
  fragmentShader: WebGLShader
): WebGLProgram | null {
  console.log('[WebGL] Creating shader program...');
  const program = gl.createProgram();
  if (!program) return null;
  
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const error = gl.getProgramInfoLog(program);
    console.error('[WebGL] Program linking error:', error);
    gl.deleteProgram(program);
    return null;
  }
  console.log('[WebGL] Shader program linked successfully');
  
  return program;
}

export function detectWebGLVersion(gl: WebGLRenderingContext | WebGL2RenderingContext): 1 | 2 {
  // Check if it's WebGL2 by looking for WebGL2-specific methods
  if ('createVertexArray' in gl && typeof gl.createVertexArray === 'function') {
    return 2;
  }
  return 1;
}

export function testShaderCompilation(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  console.log('[WebGL] Testing shader compilation...');
  const version = detectWebGLVersion(gl);
  console.log(`[WebGL] Detected WebGL version: ${version}`);
  
  // Simple test shaders
  const testVertex = version === 2 
    ? `#version 300 es
      in vec2 position;
      void main() { gl_Position = vec4(position, 0.0, 1.0); }`
    : `attribute vec2 position;
      void main() { gl_Position = vec4(position, 0.0, 1.0); }`;
      
  const testFragment = version === 2
    ? `#version 300 es
      precision highp float;
      out vec4 fragColor;
      void main() { fragColor = vec4(1.0, 0.0, 0.0, 1.0); }`
    : `precision highp float;
      void main() { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); }`;
  
  const vertexShader = createShader(gl as WebGL2RenderingContext, gl.VERTEX_SHADER, testVertex);
  const fragmentShader = createShader(gl as WebGL2RenderingContext, gl.FRAGMENT_SHADER, testFragment);
  
  if (vertexShader && fragmentShader) {
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    console.log('[WebGL] Test shader compilation successful');
    return true;
  }
  
  console.error('[WebGL] Test shader compilation failed');
  return false;
}

export function setupShaderProgram(
  gl: WebGL2RenderingContext,
  vertexShaderSource: string,
  fragmentShaderSource: string
): ShaderProgram | null {
  console.log('[WebGL] Setting up shader program...');
  
  const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
  const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
  
  if (!vertexShader || !fragmentShader) {
    return null;
  }
  
  const program = createProgram(gl, vertexShader, fragmentShader);
  if (!program) {
    return null;
  }
  
  // Get attribute and uniform locations
  console.log('[WebGL] Getting attribute and uniform locations...');
  const positionAttributeLocation = gl.getAttribLocation(program, 'position');
  
  const uniforms: ShaderUniforms = {
    t: gl.getUniformLocation(program, 't'),
    r: gl.getUniformLocation(program, 'r'),
    colorPhases: gl.getUniformLocation(program, 'colorPhases'),
    colorPhases2: gl.getUniformLocation(program, 'colorPhases2'),
    slowTime: gl.getUniformLocation(program, 'slowTime'),
    scale: gl.getUniformLocation(program, 'scale')
  };
  
  const foundUniforms = Object.entries(uniforms)
    .filter((entry) => entry[1] !== null)
    .map(([name]) => name);
  console.log('[WebGL] Found uniforms:', foundUniforms.join(', '));
  
  // Create and bind VAO
  console.log('[WebGL] Creating Vertex Array Object...');
  const vao = gl.createVertexArray();
  if (!vao) {
    console.error('[WebGL] Failed to create VAO');
    gl.deleteProgram(program);
    return null;
  }
  
  gl.bindVertexArray(vao);
  
  // Create position buffer
  const positionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  
  const positions = new Float32Array([
    -1, -1,
     1, -1,
    -1,  1,
     1,  1,
  ]);
  gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
  
  gl.enableVertexAttribArray(positionAttributeLocation);
  gl.vertexAttribPointer(positionAttributeLocation, 2, gl.FLOAT, false, 0, 0);
  
  // Unbind VAO
  gl.bindVertexArray(null);
  
  // Clean up shaders (they're linked to the program now)
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  
  console.log('[WebGL] Shader program setup complete');
  
  return {
    program,
    uniforms,
    vao
  };
}

export function cleanupWebGL(
  gl: WebGL2RenderingContext,
  shaderProgram: ShaderProgram | null
) {
  if (!shaderProgram) return;
  console.log('[WebGL] Cleaning up WebGL resources...');
  
  gl.deleteVertexArray(shaderProgram.vao);
  gl.deleteProgram(shaderProgram.program);
  
  // Don't forcibly lose the context - let the browser manage it
  // Losing context prevents reuse of the canvas
  console.log('[WebGL] Cleanup complete');
}

export function resizeCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  devicePixelRatio: number = window.devicePixelRatio || 1
) {
  console.log(`[WebGL] Resizing canvas to ${width}x${height} (DPR: ${devicePixelRatio})`);
  canvas.width = width * devicePixelRatio;
  canvas.height = height * devicePixelRatio;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}

// Vertex shader shared by all fragment shaders
// Using WebGL2 syntax - will need to be adapted for WebGL1 if needed
export const VERTEX_SHADER_SOURCE = `#version 300 es
in vec2 position;
void main() {
    gl_Position = vec4(position, 0.0, 1.0);
}`;

// WebGL1 fallback vertex shader
export const VERTEX_SHADER_SOURCE_WEBGL1 = `
attribute vec2 position;
void main() {
    gl_Position = vec4(position, 0.0, 1.0);
}`;
