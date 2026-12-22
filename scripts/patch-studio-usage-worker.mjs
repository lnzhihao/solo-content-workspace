#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import { patchStudioUsageHtml, patchStudioUsageWorker } from '../src/domain/usage-dashboard-four-groups-patch.mjs';

const [mode, input, output] = process.argv.slice(2);
if (!['--worker', '--html'].includes(mode) || !input || !output || input === output) {
  throw new Error('用法：node scripts/patch-studio-usage-worker.mjs --worker|--html <输入路径> <新输出路径>');
}

const original = await readFile(input, 'utf8');
const patched = mode === '--worker' ? patchStudioUsageWorker(original) : patchStudioUsageHtml(original);
if (mode === '--html') {
  for (const [i, script] of [...patched.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].entries()) {
    new Script(script[1], { filename: `studio-inline-${i + 1}.js` });
  }
}
await writeFile(output, patched, { flag: 'wx', mode: 0o600 });
const sha256 = value => createHash('sha256').update(value).digest('hex');
console.log(JSON.stringify({ from: sha256(original), to: sha256(patched), bytes: Buffer.byteLength(patched) }));
