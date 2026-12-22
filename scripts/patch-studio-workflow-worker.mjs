#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import { patchStudioWorkflowHtml, patchStudioWorkflowWorker } from '../src/workflow/patch.mjs';

const [mode, input, output] = process.argv.slice(2);
if (!['--worker', '--html'].includes(mode) || !input || !output || input === output) {
  throw new Error('用法：node scripts/patch-studio-workflow-worker.mjs --worker|--html <输入> <候选输出>');
}
const original = await readFile(input, 'utf8');
const patched = mode === '--worker' ? patchStudioWorkflowWorker(original) : patchStudioWorkflowHtml(original);
if (mode === '--html') {
  for (const [i, script] of [...patched.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].entries()) {
    if (script[0].startsWith('<script type="application/')) continue;
    new Script(script[1], { filename: 'studio-workflow-inline-' + (i + 1) + '.js' });
  }
}
await writeFile(output, patched, { flag: 'wx', mode: 0o600 });
const sha256 = source => createHash('sha256').update(source).digest('hex');
console.log(JSON.stringify({ from: sha256(original), to: sha256(patched), bytes: Buffer.byteLength(patched) }));
