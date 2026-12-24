#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { patchV224Worker } from '../src/growth-workbench/patch-v224.mjs';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  throw new Error('用法：node scripts/patch-studio-v224-worker.mjs <v223-worker.js> <output-worker.js>');
}

const source = await readFile(input, 'utf8');
const candidate = patchV224Worker(source);
await mkdir(dirname(output), { recursive: true });
await writeFile(output, candidate, { mode: 0o600 });

console.log(JSON.stringify({
  ok: true,
  output,
  sha256: createHash('sha256').update(candidate).digest('hex'),
  bytes: Buffer.byteLength(candidate),
}));
