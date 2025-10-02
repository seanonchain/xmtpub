import { chromium, type Browser } from 'playwright-core';
import GIFEncoder from 'gif-encoder-2';
import { selectShader, type ShaderSelection } from './random';

const VERTEX_SHADER_SOURCE = `#version 300 es
in vec2 position;
void main() {
    gl_Position = vec4(position, 0.0, 1.0);
}`;

export interface RenderOptions {
  shaderIndex?: number;
  durationSeconds?: number;
  fps?: number;
  size?: number;
}

export interface RenderMetadata {
  shaderIndex: number;
  shaderName: string;
  colorHexes: string[];
  phases: number[];
  durationSeconds: number;
  fps: number;
  size: number;
}

export interface RenderResult {
  buffer: Buffer;
  metadata: RenderMetadata;
}

class ShaderGifRenderer {
  private browserPromise: Promise<Browser> | null = null;
  private queue: Promise<void> = Promise.resolve();

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const previous = this.queue;
    let resolveCurrent: () => void;
    this.queue = new Promise<void>((resolve) => {
      resolveCurrent = resolve;
    });

    return previous
      .catch(() => undefined)
      .then(async () => {
        try {
          return await fn();
        } finally {
          resolveCurrent();
        }
      });
  }

  private async ensureBrowser(): Promise<Browser> {
    if (!this.browserPromise) {
      this.browserPromise = chromium.launch({ headless: true });
    }
    return this.browserPromise;
  }

  async close(): Promise<void> {
    if (this.browserPromise) {
      const browser = await this.browserPromise;
      await browser.close();
      this.browserPromise = null;
    }
  }

  async render(options: RenderOptions = {}): Promise<RenderResult> {
    return this.enqueue(() => this.renderInternal(options));
  }

  private async renderInternal(options: RenderOptions): Promise<RenderResult> {
    const durationSeconds = options.durationSeconds ?? 5;
    const fps = options.fps ?? 30;
    const selection = selectShader(options.shaderIndex);
    const size = options.size ?? selection.canvasSize;

    const browser = await this.ensureBrowser();
    const context = await browser.newContext({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const html = `<html><body style="margin:0;background:black;display:flex;align-items:center;justify-content:center;">
      <canvas id="shaderCanvas" width="${size}" height="${size}" style="display:block"></canvas>
    </body></html>`;
    await page.setContent(html, { waitUntil: 'domcontentloaded' });

    const framePayload = await page.evaluate(
      async ({
        fragmentShader,
        vertexShaderSource,
        width,
        height,
        duration,
        fps: framesPerSecond,
        phases,
        colorCount,
        scale,
      }) => {
        const canvas = document.getElementById('shaderCanvas') as HTMLCanvasElement | null;
        if (!canvas) {
          throw new Error('Shader canvas not found');
        }
        const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false }) as WebGL2RenderingContext | null;
        if (!gl) {
          throw new Error('WebGL2 not available in headless Chromium');
        }
        const glCtx: WebGL2RenderingContext = gl;

        function compileShader(glCtx: WebGL2RenderingContext, type: number, source: string): WebGLShader {
          const shader = glCtx.createShader(type);
          if (!shader) {
            throw new Error('Unable to create shader');
          }
          glCtx.shaderSource(shader, source);
          glCtx.compileShader(shader);
          if (!glCtx.getShaderParameter(shader, glCtx.COMPILE_STATUS)) {
            const log = glCtx.getShaderInfoLog(shader);
            glCtx.deleteShader(shader);
            throw new Error(`Shader compilation failed: ${log ?? 'unknown error'}`);
          }
          return shader;
        }

        function createProgram(glCtx: WebGL2RenderingContext, vertexSource: string, fragmentSource: string) {
          const vertexShader = compileShader(glCtx, glCtx.VERTEX_SHADER, vertexSource);
          const fragmentShaderObj = compileShader(glCtx, glCtx.FRAGMENT_SHADER, fragmentSource);
          const program = glCtx.createProgram();
          if (!program) {
            throw new Error('Unable to create shader program');
          }
          glCtx.attachShader(program, vertexShader);
          glCtx.attachShader(program, fragmentShaderObj);
          glCtx.linkProgram(program);
          if (!glCtx.getProgramParameter(program, glCtx.LINK_STATUS)) {
            const log = glCtx.getProgramInfoLog(program);
            glCtx.deleteProgram(program);
            throw new Error(`Program link failed: ${log ?? 'unknown error'}`);
          }

          glCtx.deleteShader(vertexShader);
          glCtx.deleteShader(fragmentShaderObj);

          const positionLocation = glCtx.getAttribLocation(program, 'position');
          const vao = glCtx.createVertexArray();
          if (!vao) {
            throw new Error('Unable to create VAO');
          }
          glCtx.bindVertexArray(vao);
          const buffer = glCtx.createBuffer();
          glCtx.bindBuffer(glCtx.ARRAY_BUFFER, buffer);
          const positions = new Float32Array([
            -1, -1,
             1, -1,
            -1,  1,
             1,  1,
          ]);
          glCtx.bufferData(glCtx.ARRAY_BUFFER, positions, glCtx.STATIC_DRAW);
          glCtx.enableVertexAttribArray(positionLocation);
          glCtx.vertexAttribPointer(positionLocation, 2, glCtx.FLOAT, false, 0, 0);
          glCtx.bindVertexArray(null);

          const uniforms = {
            t: glCtx.getUniformLocation(program, 't'),
            r: glCtx.getUniformLocation(program, 'r'),
            slowTime: glCtx.getUniformLocation(program, 'slowTime'),
            colorPhases: glCtx.getUniformLocation(program, 'colorPhases'),
            colorPhases2: glCtx.getUniformLocation(program, 'colorPhases2'),
            scale: glCtx.getUniformLocation(program, 'scale'),
          };

          return { program, vao, uniforms } as const;
        }

        const shaderProgram = createProgram(glCtx, vertexShaderSource, fragmentShader);
        const totalFrames = Math.max(1, Math.round(duration * framesPerSecond));
        const frames: number[][] = [];
        const pixelBuffer = new Uint8Array(width * height * 4);

        glCtx.viewport(0, 0, width, height);
        glCtx.disable(glCtx.DEPTH_TEST);
        glCtx.enable(glCtx.BLEND);
        glCtx.blendFunc(glCtx.SRC_ALPHA, glCtx.ONE_MINUS_SRC_ALPHA);

        for (let frame = 0; frame < totalFrames; frame++) {
          const currentTime = frame / framesPerSecond;
          glCtx.clearColor(0, 0, 0, 0);
          glCtx.clear(glCtx.COLOR_BUFFER_BIT);

          glCtx.useProgram(shaderProgram.program);
          glCtx.bindVertexArray(shaderProgram.vao);

          const uniforms = shaderProgram.uniforms;
          if (uniforms.t) glCtx.uniform1f(uniforms.t, currentTime);
          if (uniforms.slowTime) glCtx.uniform1f(uniforms.slowTime, currentTime);
          if (uniforms.r) glCtx.uniform2f(uniforms.r, width, height);
          if (uniforms.scale) glCtx.uniform1f(uniforms.scale, scale);
          if (uniforms.colorPhases) {
            const base = phases[0] ?? 0;
            glCtx.uniform3f(uniforms.colorPhases, base, base + 2.094, base + 4.188);
          }
          if (uniforms.colorPhases2 && colorCount >= 2) {
            const base = phases[1] ?? phases[0] ?? 0;
            glCtx.uniform3f(uniforms.colorPhases2, base, base + 2.094, base + 4.188);
          }

          glCtx.drawArrays(glCtx.TRIANGLE_STRIP, 0, 4);
          glCtx.readPixels(0, 0, width, height, glCtx.RGBA, glCtx.UNSIGNED_BYTE, pixelBuffer);
          frames.push(Array.from(pixelBuffer));
        }

        glCtx.bindVertexArray(null);
        glCtx.useProgram(null);
        glCtx.deleteVertexArray(shaderProgram.vao);
        glCtx.deleteProgram(shaderProgram.program);

        return { frames, width, height };
      },
      {
        fragmentShader: selection.shader.fragmentShader,
        vertexShaderSource: VERTEX_SHADER_SOURCE,
        width: size,
        height: size,
        duration: durationSeconds,
        fps,
        phases: selection.phases,
        colorCount: selection.shader.colorCount ?? 1,
        scale: selection.shader.scale,
      }
    );

    await page.close();
    await context.close();

    const encoder = new GIFEncoder(framePayload.width, framePayload.height, 'neuquant', true, framePayload.frames.length);
    encoder.start();
    encoder.setRepeat(0);
    encoder.setFramesPerSecond(fps);
    encoder.setQuality(10);
    encoder.setThreshold(95);

    for (const frame of framePayload.frames) {
      const buffer = Buffer.from(frame);
      const flipped = flipAndFlatten(buffer, framePayload.width, framePayload.height);
      encoder.addFrame(flipped);
    }

    encoder.finish();
    const resultBuffer = Buffer.from(encoder.out.getData());

    return {
      buffer: resultBuffer,
      metadata: {
        shaderIndex: selection.shaderIndex,
        shaderName: selection.shaderName,
        colorHexes: selection.colorHexes,
        phases: selection.phases,
        durationSeconds,
        fps,
        size,
      },
    };
  }
}

function flipAndFlatten(frame: Buffer, width: number, height: number): Buffer {
  const rowSize = width * 4;
  const output = Buffer.allocUnsafe(frame.length);
  for (let y = 0; y < height; y++) {
    const srcStart = y * rowSize;
    const destStart = (height - 1 - y) * rowSize;
    frame.copy(output, destStart, srcStart, srcStart + rowSize);
  }

  for (let i = 0; i < output.length; i += 4) {
    const r = output[i];
    const g = output[i + 1];
    const b = output[i + 2];
    const alphaByte = output[i + 3];
    if (r === undefined || g === undefined || b === undefined || alphaByte === undefined) {
      continue;
    }

    const alpha = alphaByte / 255;
    output[i] = Math.round(r * alpha);
    output[i + 1] = Math.round(g * alpha);
    output[i + 2] = Math.round(b * alpha);
    output[i + 3] = 255;
  }

  return output;
}

export const shaderGifRenderer = new ShaderGifRenderer();
