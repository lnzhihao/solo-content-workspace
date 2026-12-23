import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { prepareUsageSnapshot } from './prepare-studio-usage-snapshot.mjs';
import { USAGE_SNAPSHOT_KV_KEY, USAGE_SNAPSHOT_STATUS_KEY } from '../src/server/usage-snapshot.mjs';

const run = promisify(execFile);
const domains = ['https://suishouji.wang', 'https://work.suishouji.wang'];
const collectScript = fileURLToPath(new URL('./export-opentoken-usage.mjs', import.meta.url));
const quota = ['local|antigravity|default|gemini-weekly', 'local|antigravity|default|gemini-5h', 'local|codex|default|weekly'];
const hasTokens = (rows, key) => rows.some(row => Number.isFinite(row[key]) && row[key] > 0);

export async function refreshUsageSnapshot({ collect, read, put, verify, timestamp = () => new Date().toISOString() }) {
  const previous = await read(USAGE_SNAPSHOT_KV_KEY);
  if (previous?.format !== 'ai-usage-snapshot-v1' || !Array.isArray(previous.dailySeries)
      || !Array.isArray(previous.orcaReadings) || !Number.isFinite(Date.parse(previous.generatedAt))) {
    throw new Error('invalid_previous_snapshot');
  }
  let reason = 'collection_failed';
  let published = previous;
  try {
    const fresh = await collect();
    if (fresh?.format !== 'ai-usage-snapshot-v1' || !(Date.parse(fresh.generatedAt) > Date.parse(previous.generatedAt))
        || !Array.isArray(fresh.dailySeries) || !Array.isArray(fresh.orcaReadings)
        || !hasTokens(fresh.dailySeries, 'agTokens') || !hasTokens(fresh.dailySeries, 'codexTokens')) {
      throw new Error('incomplete_collection');
    }
    const priorQuotas = new Map(previous.orcaReadings.map(row => [row.key, row]));
    const observedQuotas = new Map(fresh.orcaReadings.map(row => [row.key, row]));
    if (!quota.every(key => Number.isFinite(Date.parse(observedQuotas.get(key)?.observedAt)))) {
      throw new Error('incomplete_quota_observations');
    }
    for (const [key, prior] of priorQuotas) {
      if (!(Date.parse(observedQuotas.get(key)?.observedAt) >= Date.parse(prior.observedAt))) {
        if (Number.isFinite(Date.parse(prior.observedAt))) observedQuotas.set(key, prior);
      }
    }
    const next = prepareUsageSnapshot(previous, { ...fresh, orcaReadings: [...observedQuotas.values()] });
    const previousDays = new Map(previous.dailySeries.map(day => [day.date, day]));
    const newTokens = next.dailySeries.some(day => ['agTokens', 'codexTokens'].some(key =>
      Number.isFinite(day[key]) && day[key] !== (previousDays.get(day.date)?.[key] ?? null)));
    const newQuota = next.orcaReadings.some(row => Date.parse(row.observedAt) > (Date.parse(priorQuotas.get(row.key)?.observedAt) || 0));
    if (!newTokens && !newQuota) {
      reason = 'no_new_observations';
      throw new Error(reason);
    }
    reason = 'publish_failed';
    if ((await read(USAGE_SNAPSHOT_KV_KEY))?.generatedAt !== previous.generatedAt) throw new Error('snapshot_changed');
    await put(USAGE_SNAPSHOT_KV_KEY, next);
    published = next;
    reason = 'verification_failed';
    const checks = await verify(next);
    await put(USAGE_SNAPSHOT_STATUS_KEY, { state: 'ok', checkedAt: timestamp(), snapshotAt: next.generatedAt });
    return { before: previous.generatedAt, after: next.generatedAt, source: next.source, checks };
  } catch (error) {
    await put(USAGE_SNAPSHOT_STATUS_KEY, { state: 'stale', reason, checkedAt: timestamp(), snapshotAt: published.generatedAt }).catch(() => {});
    throw new Error(reason, { cause: error });
  }
}

export async function usageSnapshotProbe(origin, fetchImpl = fetch) {
  let res = await fetchImpl(origin + '/api/lingqiao/v5/usage', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
  if (res.status === 404) {
    res = await fetchImpl(origin + '/api/consumption/summary', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    const data = await res.json();
    return { origin, status: res.status, generatedAt: data.generatedAt, mode: data.usageSnapshotSource };
  }
  const data = await res.json();
  return { origin, status: res.status, generatedAt: data.observedAt, mode: data.source };
}

async function verifyDomains(snapshot) {
  for (let attempt = 0; attempt < 18; attempt++) {
    const checks = await Promise.all(domains.map(async origin => {
      try {
        return await usageSnapshotProbe(origin);
      } catch { return { origin, status: 0 }; }
    }));
    if (checks.every(check => check.status === 200 && check.generatedAt === snapshot.generatedAt && check.mode === 'kv')) return checks;
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  throw new Error('dual_domain_readback_timeout');
}

async function main() {
  const [namespaceId, legacyPath] = process.argv.slice(2);
  if (!namespaceId || !legacyPath) throw new Error('用法：refresh-studio-usage-snapshot.mjs <KV 命名空间> <本地旧快照路径>');
  const temp = await mkdtemp(join(os.tmpdir(), 'ssj-usage-refresh-'));
  const cf = join(os.homedir(), '.local/bin/cf');
  const env = { ...process.env, PATH: join(os.homedir(), '.local/bin') + ':/usr/bin:/bin:/usr/sbin:/sbin' };
  const cfKey = (verb, key, ...args) => run(cf, ['kv', 'keys', verb, key, '--namespace-id', namespaceId, ...args], {
    env, timeout: 40000, maxBuffer: 2 * 1024 * 1024
  });
  try {
    const result = await refreshUsageSnapshot({
      collect: async () => {
        const freshPath = join(temp, 'collected.json');
        await run(process.execPath, [collectScript, freshPath], { timeout: 180000 });
        const fresh = JSON.parse(await readFile(freshPath));
        if (Array.isArray(fresh.providers) && fresh.providers.length >= 2) {
          const localTemp = join(dirname(legacyPath), '.' + basename(legacyPath) + '.' + process.pid);
          const { format, generatedAt, source, providers } = fresh;
          await writeFile(localTemp, JSON.stringify({ format, generatedAt, source, providers }) + '\n', { mode: 0o600 });
          await rename(localTemp, legacyPath);
        }
        return fresh;
      },
      read: async key => JSON.parse((await cfKey('get', key, '--text')).stdout),
      put: async (key, value) => {
        const file = join(temp, key + '.json');
        await writeFile(file, JSON.stringify(value), { mode: 0o600 });
        await cfKey('put', key, '--file', file);
      },
      verify: verifyDomains
    });
    console.log(JSON.stringify({ state: 'ok', checkedAt: new Date().toISOString(), ...result }));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    const reason = /^[a-z_]+$/.test(error.message) ? error.message : 'refresh_command_failed';
    console.error(JSON.stringify({ state: 'stale', checkedAt: new Date().toISOString(), reason }));
    process.exitCode = reason === 'no_new_observations' ? 0 : 1;
  });
}
