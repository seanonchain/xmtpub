import { Hono } from 'hono';
import type { Context } from 'hono';
import { shaderGifRenderer } from '../shader-gif/renderer';

function parseInteger(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

async function handleSingleCreate(c: Context) {
  const shaderParam = c.req.query('shader');
  const fpsParam = parseInteger(c.req.query('fps'));
  const durationParam = parseInteger(c.req.query('duration'));
  const sizeParam = parseInteger(c.req.query('size'));

  try {
    const result = await shaderGifRenderer.render({
      shaderIndex: parseInteger(shaderParam),
      fps: fpsParam,
      durationSeconds: durationParam,
      size: sizeParam,
    });

    const filename = `shader-${result.metadata.shaderIndex}-${Date.now()}.gif`;
    const payload: Uint8Array = result.buffer;
    const headers = {
      'Content-Type': 'image/gif',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Shader-Index': String(result.metadata.shaderIndex),
      'X-Shader-Name': result.metadata.shaderName,
      'X-Shader-Colors': result.metadata.colorHexes.join(','),
      'X-Shader-Phases': result.metadata.phases.join(','),
      'X-Shader-Fps': String(result.metadata.fps),
      'X-Shader-Duration': String(result.metadata.durationSeconds),
    } as const;

    const bufferCopy = new Uint8Array(payload.byteLength);
    bufferCopy.set(payload);
    return new Response(bufferCopy, { status: 200, headers });
  } catch (error) {
    console.error('[shaderGif] render failure', error);
    return c.json({ error: 'Failed to render shader GIF' }, 500);
  }
}

export function shaderGifRoute(app: Hono) {
  const router = new Hono();

  router.get('/create/:count', async (c) => {
    const countParam = c.req.param('count');
    const count = Number.parseInt(countParam, 10);
    if (!Number.isFinite(count) || count < 1) {
      return c.json({ error: 'count must be a positive integer' }, 400);
    }

    if (count !== 1) {
      return c.json({ error: 'Only count=1 is supported at this time' }, 400);
    }

    return handleSingleCreate(c);
  });

  router.get('/create', handleSingleCreate);

  app.route('/', router);
  app.route('/api/shader', router);
}

