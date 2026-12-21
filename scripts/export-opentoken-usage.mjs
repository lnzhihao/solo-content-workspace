import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const homeDir = os.homedir();
const cacheDir = path.join(homeDir, '.opentoken', 'cache');
const orcaReadingsPath = path.join(homeDir, 'Library', 'Application Support', 'Orca', 'orca-usage-readings.json');
const deepseekConfigPath = path.join(homeDir, '.config', 'video-factory', 'deepseek.json');
const desktopVideoDir = path.join(homeDir, 'Desktop', '视频生成');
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
  let totalInput = 0, totalOutput = 0, totalCacheRead = 0;
  const models = new Set();
  const byModel = {};
  for (const entry of Object.values(doc?.entries || {})) {
    const mtimeSec = Math.floor((entry.mtime_ns || 0) / 1e9);
    const rows = Array.isArray(entry.data) ? entry.data : [];
    if (!rows.length) continue;
    let sum = 0;
    for (const r of rows) {
      const inp = Number(r.input) || 0;
      const out = Number(r.output) || 0;
      const cache = Number(r.cache_read) || 0;
      const tok = inp + out + cache;
      sum += tok;
      totalInput += inp;
      totalOutput += out;
      totalCacheRead += cache;
      if (r.model) {
        models.add(r.model);
        const rec = byModel[r.model] || (byModel[r.model] = { model: r.model, input: 0, output: 0, cacheRead: 0, total: 0, calls: 0 });
        rec.input += inp;
        rec.output += out;
        rec.cacheRead += cache;
        rec.total += tok;
        rec.calls += 1;
      }
    }
    if (mtimeSec >= thirtyDaysAgo) {
      last30d += sum;
      sessions++;
    }
    if (mtimeSec >= sevenDaysAgo) last7d += sum;
  }
  const modelList = Object.values(byModel).sort((a, b) => b.total - a.total);
  return {
    provider: { match: 'antigravity', last7dTokens: last7d, last30dTokens: last30d, sessions, models: [...models].slice(0, 8) },
    breakdown: { totalInput, totalOutput, totalCacheRead, totalAllTime: totalInput + totalOutput + totalCacheRead, models: modelList }
  };
}

function summarizeCodex(doc) {
  let last7d = 0, last30d = 0, sessions = 0, allTimeTokens = 0, allTimeSessions = 0;
  const models = new Set();
  const byModel = {};
  for (const entry of Object.values(doc?.entries || {})) {
    const data = entry.data || {};
    if (data.m) models.add(data.m);
    const list = Array.isArray(data.l) ? data.l : [];
    if (list.length) allTimeSessions++;
    let hasRecent = false;
    for (const item of list) {
      const m = item?.U?.m || data.m || '';
      if (m) models.add(m);
      if (item?.K && Array.isArray(item.K.u)) {
        const ts = Number(item.K.t) || Math.floor((entry.mtime_ns || 0) / 1e9);
        const tok = item.K.u.reduce((a, b) => a + (Number(b) || 0), 0);
        allTimeTokens += tok;
        if (m) {
          const rec = byModel[m] || (byModel[m] = { model: m, total: 0, turns: 0 });
          rec.total += tok;
          rec.turns += 1;
        }
        if (ts >= thirtyDaysAgo) { last30d += tok; hasRecent = true; }
        if (ts >= sevenDaysAgo) last7d += tok;
      }
    }
    if (hasRecent) sessions++;
  }
  const modelList = Object.values(byModel).sort((a, b) => b.total - a.total);
  return {
    provider: { match: 'chatgpt', last7dTokens: last7d, last30dTokens: last30d, sessions, models: [...models].slice(0, 8) },
    breakdown: { allTimeTokens, allTimeSessions, models: modelList }
  };
}

function summarizeOrcaReadings(doc) {
  if (!doc?.series || typeof doc.series !== 'object') return null;
  const rows = [];
  for (const [key, item] of Object.entries(doc.series)) {
    const pts = Array.isArray(item?.points) ? item.points : [];
    const last = pts.length ? pts[pts.length - 1] : null;
    rows.push({
      key,
      windowMinutes: Number(item?.windowMinutes) || 0,
      latestValue: last ? Number(last[1]) || 0 : 0,
      pointsCount: pts.length
    });
  }
  return rows;
}

async function scanLocalAssets() {
  let videoCount = 0;
  let totalBytes = 0;
  if (existsSync(desktopVideoDir)) {
    const walk = async dir => {
      const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const ent of entries) {
        if (ent.name.startsWith('.')) continue;
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) await walk(full);
        else if (ent.isFile() && /\.(mp4|mov|m4v)$/i.test(ent.name)) {
          const st = await fs.stat(full).catch(() => null);
          if (st) {
            videoCount += 1;
            totalBytes += st.size;
          }
        }
      }
    };
    await walk(desktopVideoDir);
  }
  let deepseekConfigured = false;
  if (existsSync(deepseekConfigPath)) {
    const ds = await readJsonSafe(deepseekConfigPath);
    deepseekConfigured = Boolean(ds && typeof ds.apiKey === 'string' && ds.apiKey.trim() && !ds.apiKey.includes('填入'));
  }
  const batchLedgerPath = path.join(desktopVideoDir, 'anime-1to1-ruby-batch-01', 'batch_ledger.json');
  let flowBatchLedger = null;
  if (existsSync(batchLedgerPath)) {
    const bl = await readJsonSafe(batchLedgerPath);
    if (bl && typeof bl === 'object') {
      const items = Object.values(bl.items || {});
      flowBatchLedger = {
        batchId: bl.batchId || 'anime-1to1-ruby-batch-01',
        status: bl.status || 'unknown',
        creditsSpent: Number(bl.creditsSpent) || 0,
        flowCreditsBalanceBefore: Number(bl.flowCreditsBalanceBefore) || null,
        flowCreditsBalanceAfter: Number(bl.flowCreditsBalanceAfter) || null,
        marginalCashSpentCny: Number(bl.marginalCashSpentCny) || 0,
        keyframesDone: items.filter(x => x.type === 'keyframe' && x.status === 'done').length,
        videosDone: items.filter(x => x.type === 'video' && x.status === 'done').length,
        updatedAt: bl.updatedAt || null,
        blockerSummary: bl.blocker?.message || null
      };
    }
  }
  return {
    localVideoCount: videoCount,
    localVideoBytes: totalBytes,
    deepseekConfigured,
    flowBatchLedger
  };
}

const args = process.argv.slice(2);
let outPath = '';
let workspaceJsPath = '';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--workspace-js') workspaceJsPath = args[++i] || '';
  else if (!outPath) outPath = args[i];
}
if (!outPath) outPath = path.join(process.cwd(), 'ai-usage-snapshot.json');

const [ag, cx, orcaDoc, localAssets] = await Promise.all([
  readJsonSafe(path.join(cacheDir, 'antigravity.json')),
  readJsonSafe(path.join(cacheDir, 'codex.json')),
  readJsonSafe(orcaReadingsPath),
  scanLocalAssets()
]);

const agRes = summarizeAntigravity(ag);
const cxRes = summarizeCodex(cx);

const out = {
  format: 'ai-usage-snapshot-v1',
  generatedAt: new Date().toISOString(),
  source: 'local ~/.opentoken/cache',
  providers: [agRes.provider, cxRes.provider].filter(p => p.last30dTokens > 0 || p.sessions > 0),
  modelBreakdown: {
    antigravity: agRes.breakdown,
    chatgpt: cxRes.breakdown
  },
  orcaReadings: summarizeOrcaReadings(orcaDoc),
  localAssets
};

await fs.writeFile(outPath, JSON.stringify(out, null, 2));
if (workspaceJsPath) {
  const jsBody = `/* Auto-generated by scripts/export-opentoken-usage.mjs — safe usage metrics only, no credentials. */\nglobalThis.ConsumptionSnapshot = ${JSON.stringify(out, null, 2)};\n`;
  await fs.writeFile(workspaceJsPath, jsBody, 'utf8');
}
console.log(JSON.stringify({ outPath, workspaceJsPath: workspaceJsPath || null, providers: out.providers, localAssets }, null, 2));
