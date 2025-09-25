/**
 * Global WebGL context manager (per-canvas). Requires WebGL2.
 */

class WebGLContextManager {
  private contexts = new Map<HTMLCanvasElement, WebGL2RenderingContext>();

  /**
   * Get or create a WebGL2 context for a canvas
   */
  getContext(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
    const existing = this.contexts.get(canvas);
    if (existing && !existing.isContextLost()) return existing;

    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false }) as WebGL2RenderingContext | null;
    if (!gl) {
      console.error('[WebGLManager] WebGL2 not available');
      return null;
    }
    this.contexts.set(canvas, gl);
    return gl;
  }

  /**
   * Remove one canvas' context or all
   */
  cleanup(canvas?: HTMLCanvasElement) {
    if (canvas) {
      this.contexts.delete(canvas);
      return;
    }
    this.contexts.clear();
  }

  hasActiveContext(canvas: HTMLCanvasElement): boolean {
    const gl = this.contexts.get(canvas);
    return !!(gl && !gl.isContextLost());
  }
}

export const webGLManager = new WebGLContextManager();