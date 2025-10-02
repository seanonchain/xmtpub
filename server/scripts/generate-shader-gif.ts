#!/usr/bin/env bun
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { shaderGifRenderer } from '../src/shader-gif/renderer';
import type { RenderOptions } from '../src/shader-gif/renderer';

interface CliOptions extends RenderOptions {
  outputPath?: string;
}

type FlagMap = Record<string, string | boolean>;

function parseArgs(argv: string[]): FlagMap {
  const flags: FlagMap = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      flags[key] = true;
    } else {
      flags[key] = next;
      i++;
    }
  }
  return flags;
}

function toInt(value: string | boolean | undefined): number | undefined {
  if (typeof value !== 'string') return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function buildOptions(flags: FlagMap): CliOptions {
  return {
    shaderIndex: toInt(flags.shader),
    fps: toInt(flags.fps),
    durationSeconds: toInt(flags.duration),
    size: toInt(flags.size),
    outputPath: typeof flags.out === 'string' ? flags.out : undefined,
  };
}

function ensureDirectory(filePath: string) {
  const targetDir = dirname(filePath);
  if (!existsSync(targetDir)) {
    mkdirSync(targetDir, { recursive: true });
  }
}

async function main() {
  const flags = parseArgs(Bun.argv.slice(2));
  const options = buildOptions(flags);

  if (options.shaderIndex !== undefined && (options.shaderIndex < 0 || options.shaderIndex >= 14)) {
    console.error('Shader index must be between 0 and 13');
    process.exitCode = 1;
    return;
  }

  const result = await shaderGifRenderer.render(options);
  const metadata = result.metadata;

  const outputPath = resolve(
    options.outputPath ?? `./output/shader-${metadata.shaderIndex}-${Date.now()}.gif`,
  );
  ensureDirectory(outputPath);
  await Bun.write(outputPath, result.buffer);

  const summary = {
    shaderIndex: metadata.shaderIndex,
    shaderName: metadata.shaderName,
    colors: metadata.colorHexes,
    phases: metadata.phases.map((phase) => phase.toFixed(3)),
    fps: metadata.fps,
    durationSeconds: metadata.durationSeconds,
    size: metadata.size,
    outputPath,
  };

  console.table(summary);

  await shaderGifRenderer.close();
}

main().catch(async (error) => {
  console.error('Failed to generate shader GIF', error);
  await shaderGifRenderer.close();
  process.exitCode = 1;
});
