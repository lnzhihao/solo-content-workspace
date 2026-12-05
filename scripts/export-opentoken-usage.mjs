import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const cacheDir = path.join(os.homedir(), '.opentoken', 'cache');
const nowSec = Math.floor(Date.now() / 1000);
const sevenDaysAgo = nowSec - 7 * 86400;
const thirtyDaysAgo = nowSec - 30 * 86400;

async function readJsonSafe(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

function summarizeAntigravity(doc) {
  let last7d = 0, last30d = 0, sessions = 0;
  const models = new Set();
  for (const entry of Object.values(doc?.entries || {})) {
    const mtimeSec = Math.floor((entry.mtime_ns || 0) / 1e9);
    const rows = Array.isArray(entry.data) ? entry.data : [];
    if (!rows.length) continue;
    let sum = 0;
    for (const r of rows) {
      sum += (Number(r.input) || 0) + (Number(r.output) || 0) + (Number(r.cache_read) || 0);
      if (r.model) models.add(r.model);
    }
    if (mtimeSec >= thirtyDaysAgo) {
      last30d += sum;
      sessions++;
    }
    if (mtimeSec >= sevenDaysAgo) last7d += sum;
  }
  return { match: 'antigravity', last7dTokens: last7d, last30dTokens: last30d, sessions, models: [...models].slice(0, 6) };
}

function summarizeCodex(doc) {
  let last7d = 0, last30d = 0, sessions = 0;
  const models = new Set();
  for (const entry of Object.values(doc?.entries || {})) {
    const data = entry.data || {};
    if (data.m) models.add(data.m);
    const list = Array.isArray(data.l) ? data.l : [];
    let hasRecent = false;
    for (const item of list) {
      if (item?.U?.m) models.add(item.U.m);
      if (item?.K && Array.isArray(item.K.u)) {
        const ts = Number(item.K.t) || Math.floor((entry.mtime_ns || 0) / 1e9);
        const tok = item.K.u.reduce((a, b) => a + (Number(b) || 0), 0);
        if (ts >= thirtyDaysAgo) { last30d += tok; hasRecent = true; }
        if (ts >= sevenDaysAgo) last7d += tok;
      }
    }
    if (hasRecent) sessions++;
  }
  return { match: 'chatgpt', last7dTokens: last7d, last30dTokens: last30d, sessions, models: [...models].slice(0, 6) };
}

const ag = await readJsonSafe(path.join(cacheDir, 'antigravity.json'));
const cx = await readJsonSafe(path.join(cacheDir, 'codex.json'));
const out = {
  format: 'ai-usage-snapshot-v1',
  generatedAt: new Date().toISOString(),
  source: 'local ~/.opentoken/cache',
  providers: [summarizeAntigravity(ag), summarizeCodex(cx)].filter(p => p.last30dTokens > 0 || p.sessions > 0)
};
const outPath = process.argv[2] || path.join(process.cwd(), 'ai-usage-snapshot.json');
await fs.writeFile(outPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ outPath, providers: out.providers }, null, 2));
