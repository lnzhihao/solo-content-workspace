import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readAssetRange, replaceUnique, STUDIO_USAGE_ASSETS } from '../src/domain/usage-dashboard-four-groups-patch.mjs';
import { patchHandoffAsset } from '../src/workflow/patch.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const baseSha = '924075694ec4090c090bc3b44636321a24d55267adc9b35db4e790bc341ecce0';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const snapshotCode = (await read('../src/server/usage-snapshot.mjs')).replace(/^export /gm, '');
const handoff = (await read('../suishouji-preview/ip/handoff-releases.js')).split('\n')
  .find(line => line.includes('"id":"workspace-20261223-studio-usage-refresh"'));

export function patchUsageStaleness(source) {
  if (sha(source) !== baseSha) throw new Error('生产模块与已核验 v216 指纹不一致');
  const assets = STUDIO_USAGE_ASSETS.map(path => readAssetRange(source, path));
  for (const { html, bodyStart, bodyEnd } of assets.sort((a, b) => b.bodyStart - a.bodyStart)) {
    const revised = replaceUnique(html, "(data ? '更新 ' + bjtTime : '同步中');",
      "(data ? (d.usageSnapshotStatus?.stale ? '快照陈旧 · 上次有效更新 ' : '更新 ') + bjtTime : '同步中');",
      '快照陈旧状态');
    source = source.slice(0, bodyStart) + JSON.stringify(revised) + source.slice(bodyEnd);
  }
  source = patchHandoffAsset(source, JSON.parse(handoff.trim().replace(/,$/, '')));
  source = replaceUnique(source,
    /const USAGE_SNAPSHOT_KV_KEY = 'studio_usage_snapshot_v216';[\s\S]*?(?=function __ssjSliceTotals\()/,
    () => snapshotCode + '\n', '快照读回状态');
  return replaceUnique(source, "    usageSnapshotSource: snapshot === __SSJ_CONSUMPTION_SNAPSHOT ? 'bundled' : 'kv',",
    anchor => anchor + '\n    usageSnapshotStatus: await describeStudioUsageSnapshot(env, snapshot, __SSJ_CONSUMPTION_SNAPSHOT),',
    '摘要快照状态');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input, output] = process.argv.slice(2);
  const original = await readFile(input, 'utf8');
  const candidate = patchUsageStaleness(original);
  await writeFile(output, candidate, { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ from: sha(original), to: sha(candidate), bytes: Buffer.byteLength(candidate) }));
}
