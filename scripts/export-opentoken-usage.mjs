import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const homeDir = os.homedir();
const cacheDir = path.join(homeDir, '.opentoken', 'cache');
const orcaReadingsPath = path.join(homeDir, 'Library', 'Application Support', 'Orca', 'orca-usage-readings.json');
const deepseekConfigPath = path.join(homeDir, '.config', 'video-factory', 'deepseek.json');
const desktopVideoDir = path.join(homeDir, 'Desktop', '视频生成');
const SHANGHAI_OFFSET_MS = 8 * 3600 * 1000;
const nowMs = Date.now();
const nowSec = Math.floor(nowMs / 1000);
const threeDaysAgo = nowSec - 3 * 86400;
const sevenDaysAgo = nowSec - 7 * 86400;
const thirtyDaysAgo = nowSec - 30 * 86400;
const ninetyDaysAgo = nowSec - 90 * 86400;

function toShanghaiDateKey(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  return new Date(ms + SHANGHAI_OFFSET_MS).toISOString().slice(0, 10);
}

async function readJsonSafe(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

function sumLastDays(byDay, days) {
  const todayStr = toShanghaiDateKey(nowMs);
  const todayUtcMs = Date.parse(todayStr + 'T00:00:00Z');
  let total = 0;
  for (let i = 0; i < days; i++) {
    const dk = new Date(todayUtcMs - i * 86400000).toISOString().slice(0, 10);
    total += Number(byDay?.[dk]) || 0;
  }
  return total;
}

function summarizeAntigravity(doc) {
  let sessions = 0;
  let totalInput = 0, totalOutput = 0, totalCacheRead = 0;
  const models = new Set();
  const byModel = {};
  const byDay = {};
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
    if (mtimeSec > 0 && sum > 0) {
      const dk = toShanghaiDateKey(mtimeSec * 1000);
      if (dk) byDay[dk] = (byDay[dk] || 0) + sum;
    }
    if (mtimeSec >= thirtyDaysAgo) sessions++;
  }
  const modelList = Object.values(byModel).sort((a, b) => b.total - a.total);
  return {
    provider: {
      match: 'antigravity',
      last3dTokens: sumLastDays(byDay, 3),
      last7dTokens: sumLastDays(byDay, 7),
      last30dTokens: sumLastDays(byDay, 30),
      last90dTokens: sumLastDays(byDay, 90),
      sessions,
      models: [...models].slice(0, 8)
    },
    breakdown: { totalInput, totalOutput, totalCacheRead, totalAllTime: totalInput + totalOutput + totalCacheRead, models: modelList },
    byDay
  };
}

function summarizeCodex(doc) {
  let sessions = 0, allTimeTokens = 0, allTimeSessions = 0;
  const models = new Set();
  const byModel = {};
  const byDay = {};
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
        if (ts > 0 && tok > 0) {
          const dk = toShanghaiDateKey(ts * 1000);
          if (dk) byDay[dk] = (byDay[dk] || 0) + tok;
        }
        if (ts >= thirtyDaysAgo) hasRecent = true;
      }
    }
    if (hasRecent) sessions++;
  }
  const modelList = Object.values(byModel).sort((a, b) => b.total - a.total);
  return {
    provider: {
      match: 'chatgpt',
      last3dTokens: sumLastDays(byDay, 3),
      last7dTokens: sumLastDays(byDay, 7),
      last30dTokens: sumLastDays(byDay, 30),
      last90dTokens: sumLastDays(byDay, 90),
      sessions,
      models: [...models].slice(0, 8)
    },
    breakdown: { allTimeTokens, allTimeSessions, models: modelList },
    byDay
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

  // Prefer active Flow credits_ledger.json (20261222-suishouji-10连复刻-hiCreator) and also aggregate historical batch_ledger.json into daily Flow series.
  const flowByDay = {};
  const primaryFlowPath = path.join(desktopVideoDir, '20261222-suishouji-10连复刻-hiCreator', 'credits_ledger.json');
  const prevBatchPath = path.join(desktopVideoDir, 'anime-1to1-ruby-batch-01', 'batch_ledger.json');
  let flowBatchLedger = null;

  if (existsSync(prevBatchPath)) {
    const prev = await readJsonSafe(prevBatchPath);
    if (prev && typeof prev === 'object') {
      const spent = Number(prev.creditsSpent) || 0;
      const ms = Date.parse(prev.updatedAt || '');
      const dk = toShanghaiDateKey(ms);
      if (dk && spent > 0) flowByDay[dk] = (flowByDay[dk] || 0) + spent;
      const items = Object.values(prev.items || {});
      flowBatchLedger = {
        batchId: prev.batchId || 'anime-1to1-ruby-batch-01',
        status: prev.status || 'unknown',
        creditsSpent: spent,
        flowCreditsBalanceBefore: Number(prev.flowCreditsBalanceBefore) || null,
        flowCreditsBalanceAfter: Number(prev.flowCreditsBalanceAfter) || null,
        marginalCashSpentCny: Number(prev.marginalCashSpentCny) || 0,
        keyframesDone: items.filter(x => x.type === 'keyframe' && x.status === 'done').length,
        videosDone: items.filter(x => x.type === 'video' && x.status === 'done').length,
        updatedAt: prev.updatedAt || null
      };
    }
  }

  if (existsSync(primaryFlowPath)) {
    const fl = await readJsonSafe(primaryFlowPath);
    if (fl && typeof fl === 'object') {
      const entries = Array.isArray(fl.entries) ? fl.entries : [];
      for (const e of entries) {
        const spent = Number(e.creditsSpent) || 0;
        const ms = Date.parse(e.completedAt || fl.updatedAt || '');
        const dk = toShanghaiDateKey(ms);
        if (dk && spent > 0) flowByDay[dk] = (flowByDay[dk] || 0) + spent;
      }
      flowBatchLedger = {
        batchId: fl.batchId || '20261222-suishouji-10-hicreator',
        status: fl.status || 'running',
        initialBalance: Number(fl.initialBalance) || 23714,
        creditsSpent: Number(fl.totalCreditsSpent) || 0,
        flowCreditsBalanceBefore: Number(fl.initialBalance) || 23714,
        flowCreditsBalanceAfter: Number(fl.currentBalance) ?? null,
        creditsResetNote: fl.creditsResetNote || '',
        verifiedModel: fl.verifiedModelDisplayName || 'Omni 1.2 Flash',
        videosDone: entries.length,
        keyframesDone: 0,
        marginalCashSpentCny: 0,
        updatedAt: fl.updatedAt || null
      };
    }
  }

  return {
    localVideoCount: videoCount,
    localVideoBytes: totalBytes,
    deepseekConfigured,
    flowBatchLedger,
    flowByDay
  };
}

function buildDailySeries(agByDay, cxByDay, flowByDay, days = 90) {
  const todayStr = toShanghaiDateKey(nowMs);
  const allActiveDates = [...new Set([
    ...Object.keys(agByDay || {}),
    ...Object.keys(cxByDay || {}),
    ...Object.keys(flowByDay || {})
  ])].filter(Boolean).sort();
  const dataStartDate = allActiveDates[0] || todayStr;

  // Generate exact calendar dates for the last `days` days ending today (Asia/Shanghai), zero-filled with real data only.
  const todayUtcMs = Date.parse(todayStr + 'T00:00:00Z');
  const series = [];
  for (let i = days - 1; i >= 0; i--) {
    const dStr = new Date(todayUtcMs - i * 86400000).toISOString().slice(0, 10);
    const agTokens = Number(agByDay?.[dStr]) || 0;
    const codexTokens = Number(cxByDay?.[dStr]) || 0;
    const flowCredits = Number(flowByDay?.[dStr]) || 0;
    series.push({
      date: dStr,
      agTokens,
      codexTokens,
      totalTokens: agTokens + codexTokens,
      flowCredits,
      apiCashCny: 0
    });
  }
  return { dataStartDate, endDate: todayStr, series };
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
const daily = buildDailySeries(agRes.byDay, cxRes.byDay, localAssets.flowByDay, 90);
const { flowByDay: _omitFlowByDay, ...cleanLocalAssets } = localAssets;

const out = {
  format: 'ai-usage-snapshot-v1',
  generatedAt: new Date().toISOString(),
  source: 'local ~/.opentoken/cache + Flow credits_ledger.json',
  providers: [agRes.provider, cxRes.provider].filter(p => p.last90dTokens > 0 || p.last30dTokens > 0 || p.sessions > 0),
  modelBreakdown: {
    antigravity: agRes.breakdown,
    chatgpt: cxRes.breakdown
  },
  dailyRange: {
    dataStartDate: daily.dataStartDate,
    endDate: daily.endDate,
    days: daily.series.length
  },
  dailySeries: daily.series,
  orcaReadings: summarizeOrcaReadings(orcaDoc),
  localAssets: cleanLocalAssets
};

await fs.writeFile(outPath, JSON.stringify(out, null, 2));
if (workspaceJsPath) {
  const jsBody = `/* Auto-generated by scripts/export-opentoken-usage.mjs — safe usage metrics only, no credentials. */\nglobalThis.ConsumptionSnapshot = ${JSON.stringify(out, null, 2)};\n`;
  await fs.writeFile(workspaceJsPath, jsBody, 'utf8');
}
console.log(JSON.stringify({
  outPath,
  workspaceJsPath: workspaceJsPath || null,
  providers: out.providers,
  dailyRange: out.dailyRange,
  flowBatchLedger: cleanLocalAssets.flowBatchLedger
}, null, 2));
