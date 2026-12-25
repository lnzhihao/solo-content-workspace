#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { patchV224WorkerAsync } from '../src/growth-workbench/patch-v224.mjs';
import { patchLingqiaoWorker } from '../src/integrations/patch-lingqiao.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

const DEFAULT_BASE_CANDIDATES = [
  process.env.V223_BASE_WORKER || '',
  '/Users/mac/orca/workspaces/solo-content-workspace/suishouji-v223-full-restore/build/v223-private/worker.js',
  resolve(REPO_ROOT, 'build/v223-private/worker.js'),
].filter(Boolean);

const baseInput = process.argv[2] || DEFAULT_BASE_CANDIDATES.find((p) => existsSync(p));
const output = process.argv[3] || resolve(REPO_ROOT, 'build/v228-staging/worker.js');

if (!baseInput || !existsSync(baseInput)) {
  throw new Error('未找到 v223 基础 Worker 文件，请传入路径：node scripts/build-v228-staging.mjs <v223-worker.js> [output-worker.js]');
}

let gitSha = process.env.GW_GIT_SHA?.trim() || '';
if (!gitSha) {
  try {
    gitSha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
  } catch {
    gitSha = 'dev';
  }
}

const baseSource = await readFile(baseInput, 'utf8');
const withGrowthV228 = await patchV224WorkerAsync(baseSource, { gitSha });
const candidate = patchLingqiaoWorker(withGrowthV228);

await mkdir(dirname(output), { recursive: true });
await writeFile(output, candidate, { mode: 0o600 });

// Emit isolated staging wrangler.jsonc next to worker.js (NEVER binds production suishouji.wang)
const stagingConfigPath = resolve(dirname(output), 'wrangler.jsonc');
const stagingConfigRaw = await readFile(resolve(REPO_ROOT, 'wrangler.staging.jsonc'), 'utf8');
const stagingConfig = stagingConfigRaw.replace('"main": "build/v228-staging/worker.js"', '"main": "worker.js"');
await writeFile(stagingConfigPath, stagingConfig, 'utf8');

execFileSync(process.execPath, ['--check', output], { stdio: 'inherit' });

console.log(JSON.stringify({
  ok: true,
  version: 'v228',
  gitSha,
  versionLabel: `v228 · ${gitSha}`,
  baseInput,
  output,
  sha256: createHash('sha256').update(candidate).digest('hex'),
  bytes: Buffer.byteLength(candidate),
}, null, 2));
