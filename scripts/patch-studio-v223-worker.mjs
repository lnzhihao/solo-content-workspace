#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { patchV223Worker } from '../src/restore-v223/patch-v223.mjs';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  throw new Error('用法：node scripts/patch-studio-v223-worker.mjs <v217-worker.mjs> <output-worker.mjs>');
}

const source = await readFile(input, 'utf8');
const release = await readFile(new URL('../suishouji-preview/ip/handoff-releases.js', import.meta.url), 'utf8');
const entry = release.split('\n').find(line => line.trimStart().startsWith('{"id":'));
const handoff = entry ? JSON.parse(entry.trim().replace(/,$/, '')) : null;

const candidate = patchV223Worker(source, handoff);
await mkdir(dirname(output), { recursive: true });
await writeFile(output, candidate, { mode: 0o600 });

console.log(JSON.stringify({
  ok: true,
  output,
  sha256: createHash('sha256').update(candidate).digest('hex'),
  bytes: Buffer.byteLength(candidate),
}));
