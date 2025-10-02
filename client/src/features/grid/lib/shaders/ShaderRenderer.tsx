/**
 * React component for rendering WebGL shaders
 */

import React, { useRef, useEffect, useCallback, useState } from 'react';
import type { ShaderRendererProps, ShaderContext } from './types';
import { shaderDefinitions } from '@shared/shaders/shaderDefinitions';
import { setupShaderProgram, cleanupWebGL, resizeCanvas, VERTEX_SHADER_SOURCE, detectWebGLVersion } from './webglUtils';
import { webGLManager } from './globalWebGLManager';
import { cn } from '@/lib/utils';

export const ShaderRenderer: React.FC<ShaderRendererProps> = ({
  shaderIndex,
  colors,
  width,
  height,
  isPaused = false,
  startTimeOffset = 0,
  className
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contextRef = useRef<ShaderContext | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize WebGL context
  const initializeWebGL = useCallback(() => {
    if (!canvasRef.current || contextRef.current) {
      return;
    }

    const canvas = canvasRef.current;
    
    // Require WebGL2 via the manager
    const gl = webGLManager.getContext(canvas);
    
    if (!gl) {
      console.error('[ShaderRenderer] Failed to get WebGL context from manager');
      return;
    }

    // Double-check version (defensive)
    if (detectWebGLVersion(gl) !== 2) {
      console.warn('[ShaderRenderer] WebGL2 required but not available');
      setIsLoading(false);
      return;
    }

    // Get shader definition
    const shaderDef = shaderDefinitions[shaderIndex];
    if (!shaderDef) {
      console.error(`[ShaderRenderer] Invalid shader index: ${shaderIndex}`);
      return;
    }

    // Setup shader program
    const shaderProgram = setupShaderProgram(gl, VERTEX_SHADER_SOURCE, shaderDef.fragmentShader);
    if (!shaderProgram) {
      console.error(`[ShaderRenderer] Failed to setup shader program`);
      return;
    }

    // Initialize context
    contextRef.current = {
      gl,
      canvas,
      shaderProgram,
      startTime: Date.now() - (startTimeOffset * 1000),
      isPaused,
      pausedTime: startTimeOffset,
      colors
    };

    // Set initial canvas size
    resizeCanvas(canvas, width, height);
    gl.viewport(0, 0, canvas.width, canvas.height);

    setIsInitialized(true);
    setIsLoading(false);
  }, [shaderIndex, colors, width, height, startTimeOffset, isPaused]);

  // Render frame
  const renderFrame = useCallback(() => {
    const context = contextRef.current;
    if (!context || !context.shaderProgram || context.isPaused) {
      return;
    }

    const { gl, canvas, shaderProgram, startTime } = context;
    const shaderDef = shaderDefinitions[shaderIndex];

    // Calculate time
    const elapsedTime = (Date.now() - startTime) * 0.001 + startTimeOffset;
    const currentTime = elapsedTime;
    const slowRotation = currentTime;

    // Clear canvas to fully transparent
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    
    // Enable blending for transparency
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Use shader program
    gl.useProgram(shaderProgram.program);
    gl.bindVertexArray(shaderProgram.vao);

    // Set uniforms
    const { uniforms } = shaderProgram;
    if (uniforms.t) gl.uniform1f(uniforms.t, currentTime);
    if (uniforms.slowTime) gl.uniform1f(uniforms.slowTime, slowRotation);
    if (uniforms.r) gl.uniform2f(uniforms.r, canvas.width, canvas.height);
    // Expand base color phases into tri-phase (phase, phase+2.094, phase+4.188)
    const def = shaderDefinitions[shaderIndex];
    const base1 = colors[0] ?? 0;
    const tri1: [number, number, number] = [base1, base1 + 2.094, base1 + 4.188];
    if (uniforms.colorPhases) {
      gl.uniform3f(uniforms.colorPhases, tri1[0], tri1[1], tri1[2]);
    }
    if (uniforms.colorPhases2 && (def as any)?.colorCount >= 2 && colors.length >= 2) {
      const base2 = colors[1] ?? 0;
      const tri2: [number, number, number] = [base2, base2 + 2.094, base2 + 4.188];
      gl.uniform3f(uniforms.colorPhases2, tri2[0], tri2[1], tri2[2]);
    }
    if (uniforms.scale) gl.uniform1f(uniforms.scale, shaderDef.scale);

    // Draw
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Schedule next frame
    animationFrameRef.current = requestAnimationFrame(renderFrame);
  }, [shaderIndex, colors, startTimeOffset]);

  // Handle pause/resume
  useEffect(() => {
    if (!contextRef.current) return;
    
    contextRef.current.isPaused = isPaused;
    
    if (isPaused) {
      // Store paused time
      const elapsed = (Date.now() - contextRef.current.startTime) * 0.001;
      contextRef.current.pausedTime = elapsed + startTimeOffset;
      
      // Cancel animation frame
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    } else {
      // Resume from paused time
      contextRef.current.startTime = Date.now() - (contextRef.current.pausedTime * 1000);
      
      // Start rendering
      if (!animationFrameRef.current) {
        animationFrameRef.current = requestAnimationFrame(renderFrame);
      }
    }
  }, [isPaused, renderFrame, startTimeOffset]);

  // Handle resize
  useEffect(() => {
    if (!contextRef.current) return;
    
    const { gl, canvas } = contextRef.current;
    resizeCanvas(canvas, width, height);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }, [width, height]);

  // Initialize on mount and cleanup on unmount
  useEffect(() => {
    initializeWebGL();
    
    return () => {
      // Cleanup on unmount to prevent memory leaks
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      
      if (contextRef.current) {
        const { gl, shaderProgram, canvas } = contextRef.current;
        cleanupWebGL(gl, shaderProgram);
        // Remove only this canvas' context
        webGLManager.cleanup(canvas);
        contextRef.current = null;
      }
      
      setIsInitialized(false);
    };
  }, [initializeWebGL]);

  // Start/stop rendering based on initialization and pause state
  useEffect(() => {
    if (isInitialized && !isPaused && !animationFrameRef.current) {
      // Draw immediately once to avoid any first-frame delay
      renderFrame();
    }
    
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, [isInitialized, isPaused, renderFrame]);

  return (
    <>
      {isLoading && (
        <div 
          className="shader-skeleton"
          style={{
            position: 'absolute',
            width: `${width}px`,
            height: `${height}px`,
            background: 'linear-gradient(90deg, #1a1a1a 0%, #2a2a2a 50%, #1a1a1a 100%)',
            backgroundSize: '200% 100%',
            animation: 'shimmerSkeleton 1.5s ease-in-out infinite',
            borderRadius: 'inherit',
            zIndex: 9
          }}
        />
      )}
      <canvas
        ref={canvasRef}
        className={cn('block w-full h-full', className)}
        style={{ 
          width: `${width}px`, 
          height: `${height}px`,
          opacity: isLoading ? 0 : 1,
          transition: 'opacity 0.3s ease-in-out'
        }}
      />
    </>
  );
};

export default ShaderRenderer;
