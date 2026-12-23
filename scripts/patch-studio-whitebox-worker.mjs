#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { patchWhiteboxWorker } from '../src/whitebox/patch.mjs';

const [input, output] = process.argv.slice(2);
if (!input || !output) throw Error('参数：正式 v217 模块与候选模块路径');
const source = await readFile(input, 'utf8');
const release = await readFile(new URL('../suishouji-preview/ip/handoff-releases.js', import.meta.url), 'utf8');
const entry = release.split('\n').find(line => line.includes('"id":"workspace-20261223-studio-whitebox-recheck"'));
if (!entry) throw Error('缺白盒候选交接记录');
const candidate = patchWhiteboxWorker(source, JSON.parse(entry.trim().replace(/,$/, '')));
await writeFile(output, candidate, { mode: 0o600, flag: 'wx' });
console.log(JSON.stringify({ sha256: createHash('sha256').update(candidate).digest('hex'), bytes: Buffer.byteLength(candidate) }));
