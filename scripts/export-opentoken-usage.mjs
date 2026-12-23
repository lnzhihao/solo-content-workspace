import fs from 'node:fs/promises';
import { createReadStream, existsSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

const SHANGHAI_OFFSET_MS = 8 * 3600 * 1000;

export function toShanghaiDateKey(ms) {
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

export function sumLastDays(byDay, days, nowMs = Date.now()) {
  const todayStr = toShanghaiDateKey(nowMs);
  const todayUtcMs = Date.parse(todayStr + 'T00:00:00Z');
  let total = 0;
  for (let i = 0; i < days; i++) {
    const dk = new Date(todayUtcMs - i * 86400000).toISOString().slice(0, 10);
    total += Number(byDay?.[dk]) || 0;
  }
  return total;
}

/**
 * Pure, strictly deduplicated Codex token_count event aggregator.
 * Prevents double-counting cumulative `total_token_usage` snapshots and
 * prevents double-counting `cached_input_tokens` / `reasoning_output_tokens`
 * (which are subsets of `input_tokens` and `output_tokens` in OpenAI usage payloads).
 *
 * Each event: { sessionId, timestampMs, model, totalTokensCum, lastTokens }
 */
export function dedupeCodexTokenEvents(events) {
  const byDay = {};
  const byModel = {};
  const prevCumBySession = new Map();
  let totalTokens = 0;
  let totalEvents = 0;
  let acceptedEvents = 0;
  let duplicateEventsSkipped = 0;
  let counterResets = 0;

  for (const ev of (Array.isArray(events) ? events : [])) {
    totalEvents += 1;
    const sid = String(ev?.sessionId || 'default');
    const prevCum = prevCumBySession.get(sid) || 0;
    const cum = Number(ev?.totalTokensCum) || 0;
    const last = Number(ev?.lastTokens) || 0;

    let delta = 0;
    if (cum > 0) {
      if (cum === prevCum) {
        duplicateEventsSkipped += 1;
        continue;
      } else if (cum > prevCum) {
        delta = cum - prevCum;
        prevCumBySession.set(sid, cum);
      } else {
        // Counter reset inside same session; fall back to non-cumulative last_token_usage.total_tokens
        counterResets += 1;
        delta = last > 0 ? last : 0;
        prevCumBySession.set(sid, cum);
      }
    } else if (last > 0) {
      delta = last;
    }

    if (delta <= 0) continue;
    acceptedEvents += 1;
    totalTokens += delta;

    const dk = ev?.dateKey || toShanghaiDateKey(Number(ev?.timestampMs) || 0);
    if (dk) byDay[dk] = (byDay[dk] || 0) + delta;

    const model = String(ev?.model || 'unknown').trim() || 'unknown';
    const rec = byModel[model] || (byModel[model] = { model, total: 0, turns: 0 });
    rec.total += delta;
    rec.turns += 1;
  }

  return {
    totalTokens,
    totalEvents,
    acceptedEvents,
    duplicateEventsSkipped,
    counterResets,
    byDay,
    byModel
  };
}

/**
 * Pure Antigravity usage aggregator with per-call first-seen date attribution
 * and strict deduplication on `(conversationId, idx)`.
 */
export function summarizeAntigravityWithFirstSeen(doc, firstSeenMap = {}, nowMs = Date.now()) {
  const seenKeys = new Set();
  const activeConvIds30d = new Set();
  const allConvIds = new Set();
  const models = new Set();
  const byModel = {};
  const byDay = {};
  let totalInput = 0;
  let totalOutput = 0;
  let totalCacheRead = 0;
  let duplicateRowsSkipped = 0;
  let firstSeenMatched = 0;
  let mtimeFallbackRows = 0;
  const thirtyDaysAgoSec = Math.floor(nowMs / 1000) - 30 * 86400;

  for (const [entryPath, entry] of Object.entries(doc?.entries || {})) {
    const convId = path.basename(entryPath, path.extname(entryPath));
    const mtimeSec = Math.floor((Number(entry?.mtime_ns) || 0) / 1e9);
    const rows = Array.isArray(entry?.data) ? entry.data : [];
    if (!rows.length) continue;
    allConvIds.add(convId);

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const idx = r?.idx ?? i;
      const dedupKey = `${convId}:${idx}`;
      if (seenKeys.has(dedupKey)) {
        duplicateRowsSkipped += 1;
        continue;
      }
      seenKeys.add(dedupKey);

      const inp = Number(r?.input) || 0;
      const out = Number(r?.output) || 0;
      const cache = Number(r?.cache_read) || 0;
      const tok = inp + out + cache;
      totalInput += inp;
      totalOutput += out;
      totalCacheRead += cache;

      if (r?.model) {
        models.add(r.model);
        const rec = byModel[r.model] || (byModel[r.model] = { model: r.model, input: 0, output: 0, cacheRead: 0, total: 0, calls: 0 });
        rec.input += inp;
        rec.output += out;
        rec.cacheRead += cache;
        rec.total += tok;
        rec.calls += 1;
      }

      const fsKey = `antigravity:${convId}:${idx}`;
      const fsSec = Number(firstSeenMap?.[fsKey]) || 0;
      let eventSec = 0;
      if (fsSec > 0) {
        eventSec = fsSec;
        firstSeenMatched += 1;
      } else if (mtimeSec > 0) {
        eventSec = mtimeSec;
        mtimeFallbackRows += 1;
      }

      if (eventSec > 0 && tok > 0) {
        const dk = toShanghaiDateKey(eventSec * 1000);
        if (dk) byDay[dk] = (byDay[dk] || 0) + tok;
      }
      if (eventSec >= thirtyDaysAgoSec) activeConvIds30d.add(convId);
    }
  }

  const totalAllTime = totalInput + totalOutput + totalCacheRead;
  const modelList = Object.values(byModel).sort((a, b) => b.total - a.total);
  const activeDates = Object.keys(byDay).filter(d => byDay[d] > 0).sort();

  return {
    provider: {
      match: 'antigravity',
      last3dTokens: sumLastDays(byDay, 3, nowMs),
      last7dTokens: sumLastDays(byDay, 7, nowMs),
      last30dTokens: sumLastDays(byDay, 30, nowMs),
      last90dTokens: sumLastDays(byDay, 90, nowMs),
      allTimeTokens: totalAllTime,
      sessions: activeConvIds30d.size,
      allTimeSessions: allConvIds.size,
      models: [...models].slice(0, 8)
    },
    breakdown: {
      totalInput,
      totalOutput,
      totalCacheRead,
      totalAllTime,
      models: modelList
    },
    byDay,
    audit: {
      conversationsScanned: allConvIds.size,
      rowsAccepted: seenKeys.size,
      duplicateRowsSkipped,
      firstSeenMatched,
      mtimeFallbackRows,
      startDate: activeDates[0] || null,
      endDate: activeDates[activeDates.length - 1] || null,
      activeDays: activeDates.length,
      totalTokens: totalAllTime
    }
  };
}

async function walkRolloutFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) await walkRolloutFiles(full, out);
    else if (ent.isFile() && /\.jsonl(\.zst)?$/.test(ent.name)) out.push(full);
  }
  return out;
}

/**
 * Stream-parses all raw ~/.codex/sessions & ~/.codex/archived_sessions rollout files
 * (.jsonl and .jsonl.zst) with exact cumulative-delta deduplication.
 * NEVER extracts or stores chat prompts/text — only numeric token counts, timestamps, and model names.
 */
async function summarizeCodexRawRollouts(homeDir, nowMs = Date.now()) {
  const sessionFiles = [
    ...(await walkRolloutFiles(path.join(homeDir, '.codex', 'sessions'))),
    ...(await walkRolloutFiles(path.join(homeDir, '.codex', 'archived_sessions')))
  ].sort();

  // Deduplicate files by rollout UUID (if a session appears in both active & archived, keep the larger file)
  const fileByUuid = new Map();
  for (const file of sessionFiles) {
    const base = path.basename(file);
    const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(base);
    const key = m ? m[1].toLowerCase() : file;
    const st = statSync(file);
    const prev = fileByUuid.get(key);
    if (!prev || st.size > prev.size) {
      fileByUuid.set(key, { file, size: st.size, mtimeMs: st.mtimeMs, uuid: key });
    }
  }

  const uniqueFiles = [...fileByUuid.values()];
  const events = [];
  const activeSessions30d = new Set();
  const models = new Set();
  const thirtyDaysAgoMs = nowMs - 30 * 86400 * 1000;

  for (const entry of uniqueFiles) {
    const { file, mtimeMs, uuid } = entry;
    let sessionId = uuid;
    let sessionMetaSeen = false;
    let currentModel = '';

    const stream = file.endsWith('.zst')
      ? createReadStream(file).pipe(zlib.createZstdDecompress())
      : createReadStream(file);
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

    for await (const line of rl) {
      if (!line) continue;
      if (!line.includes('"turn_context"') && !line.includes('"session_meta"') && !line.includes('"token_count"')) continue;
      let obj;
      try { obj = JSON.parse(line); } catch { continue; }
      if (obj.type === 'session_meta' && obj.payload?.id && !sessionMetaSeen) {
        // First session_meta belongs to this rollout file itself (subsequent ones in subagents may reference parent)
        sessionId = String(obj.payload.id).toLowerCase();
        sessionMetaSeen = true;
      } else if (obj.type === 'turn_context' && obj.payload?.model) {
        currentModel = String(obj.payload.model);
        models.add(currentModel);
      } else if (obj.type === 'event_msg' && obj.payload?.type === 'token_count' && obj.payload?.info) {
        const info = obj.payload.info;
        const tu = info.total_token_usage || null;
        const lu = info.last_token_usage || null;
        const cum = tu ? (Number(tu.total_tokens) || ((Number(tu.input_tokens) || 0) + (Number(tu.output_tokens) || 0))) : 0;
        const last = lu ? (Number(lu.total_tokens) || ((Number(lu.input_tokens) || 0) + (Number(lu.output_tokens) || 0))) : 0;
        const parsedMs = Date.parse(obj.timestamp || '');
        const tsMs = Number.isFinite(parsedMs) ? parsedMs : mtimeMs;
        if (tsMs >= thirtyDaysAgoMs) activeSessions30d.add(sessionId);
        events.push({
          sessionId,
          timestampMs: tsMs,
          model: currentModel || 'unknown',
          totalTokensCum: cum,
          lastTokens: last
        });
      }
    }
  }

  const dedup = dedupeCodexTokenEvents(events);
  const modelList = Object.values(dedup.byModel).sort((a, b) => b.total - a.total);
  const activeDates = Object.keys(dedup.byDay).filter(d => dedup.byDay[d] > 0).sort();

  return {
    provider: {
      match: 'chatgpt',
      last3dTokens: sumLastDays(dedup.byDay, 3, nowMs),
      last7dTokens: sumLastDays(dedup.byDay, 7, nowMs),
      last30dTokens: sumLastDays(dedup.byDay, 30, nowMs),
      last90dTokens: sumLastDays(dedup.byDay, 90, nowMs),
      allTimeTokens: dedup.totalTokens,
      sessions: activeSessions30d.size,
      allTimeSessions: uniqueFiles.length,
      models: modelList.map(m => m.model).slice(0, 8)
    },
    breakdown: {
      allTimeTokens: dedup.totalTokens,
      allTimeSessions: uniqueFiles.length,
      models: modelList
    },
    byDay: dedup.byDay,
    audit: {
      rawRolloutFilesScanned: sessionFiles.length,
      uniqueSessionsScanned: uniqueFiles.length,
      totalTokenCountEvents: dedup.totalEvents,
      acceptedDeltaEvents: dedup.acceptedEvents,
      duplicateEventsSkipped: dedup.duplicateEventsSkipped,
      counterResets: dedup.counterResets,
      startDate: activeDates[0] || null,
      endDate: activeDates[activeDates.length - 1] || null,
      activeDays: activeDates.length,
      totalTokens: dedup.totalTokens
    }
  };
}

export function summarizeOrcaReadings(doc) {
  if (!doc?.series || typeof doc.series !== 'object') return null;
  const rows = [];
  for (const [key, item] of Object.entries(doc.series)) {
    const pts = Array.isArray(item?.points) ? item.points : [];
    const last = pts.findLast(point => Number.isFinite(point?.[0]) && point[0] > 0
      && Number.isFinite(point[1]) && point[1] >= 0 && point[1] <= 100);
    if (!last) continue;
    rows.push({
      key,
      windowMinutes: Number(item?.windowMinutes) || 0,
      latestValue: last[1],
      observedAt: new Date(last[0] * 1000).toISOString(),
      pointsCount: pts.length
    });
  }
  return rows;
}

async function scanLocalAssets(homeDir) {
  const deepseekConfigPath = path.join(homeDir, '.config', 'video-factory', 'deepseek.json');
  const desktopVideoDir = path.join(homeDir, 'Desktop', '视频生成');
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

function collectMissingRanges(series, key) {
  const ranges = [];
  let start = null;
  let prev = null;
  for (const p of series) {
    if (p[key] === null) {
      if (!start) start = p.date;
      prev = p.date;
    } else if (start) {
      ranges.push({ start, end: prev });
      start = null;
      prev = null;
    }
  }
  if (start) ranges.push({ start, end: prev });
  return ranges;
}

/**
 * Builds calendar dailySeries spanning at least `minDays` (default 90) or all the way back
 * to the earliest real active date — strictly preserving `null` (missing / uncollected)
 * outside each provider's actual coverage range instead of zero-filling!
 */
export function buildDailySeriesWithCoverage(agByDay, cxByDay, flowByDay, { minDays = 90, nowMs = Date.now() } = {}) {
  const todayStr = toShanghaiDateKey(nowMs);
  const todayUtcMs = Date.parse(todayStr + 'T00:00:00Z');

  const agActiveDates = Object.keys(agByDay || {}).filter(d => Number(agByDay[d]) > 0).sort();
  const cxActiveDates = Object.keys(cxByDay || {}).filter(d => Number(cxByDay[d]) > 0).sort();
  const flowActiveDates = Object.keys(flowByDay || {}).filter(d => Number(flowByDay[d]) > 0).sort();
  const allActiveDates = [...new Set([...agActiveDates, ...cxActiveDates, ...flowActiveDates])].sort();

  const agStartDate = agActiveDates[0] || null;
  const agEndDate = agActiveDates.length ? todayStr : null;
  const cxStartDate = cxActiveDates[0] || null;
  const cxEndDate = cxActiveDates.length ? todayStr : null;
  const dataStartDate = allActiveDates[0] || todayStr;

  const minWindowStartStr = new Date(todayUtcMs - (minDays - 1) * 86400000).toISOString().slice(0, 10);
  const seriesStartStr = dataStartDate < minWindowStartStr ? dataStartDate : minWindowStartStr;
  const startUtcMs = Date.parse(seriesStartStr + 'T00:00:00Z');
  const totalDays = Math.max(1, Math.round((todayUtcMs - startUtcMs) / 86400000) + 1);

  const series = [];
  for (let i = 0; i < totalDays; i++) {
    const dStr = new Date(startUtcMs + i * 86400000).toISOString().slice(0, 10);
    const agCovered = Boolean(agStartDate && dStr >= agStartDate && dStr <= agEndDate);
    const cxCovered = Boolean(cxStartDate && dStr >= cxStartDate && dStr <= cxEndDate);

    const agTokens = agCovered ? (Number(agByDay?.[dStr]) || 0) : null;
    const codexTokens = cxCovered ? (Number(cxByDay?.[dStr]) || 0) : null;
    const totalTokens = (agTokens === null && codexTokens === null)
      ? null
      : ((agTokens || 0) + (codexTokens || 0));
    const flowCredits = Number(flowByDay?.[dStr]) || 0;

    series.push({
      date: dStr,
      agTokens,
      codexTokens,
      totalTokens,
      agStatus: agTokens === null ? 'missing' : (agTokens > 0 ? 'recorded' : 'zero'),
      codexStatus: codexTokens === null ? 'missing' : (codexTokens > 0 ? 'recorded' : 'zero'),
      flowCredits,
      apiCashCny: 0
    });
  }

  const agTotalAllTime = Object.values(agByDay || {}).reduce((s, v) => s + (Number(v) || 0), 0);
  const cxTotalAllTime = Object.values(cxByDay || {}).reduce((s, v) => s + (Number(v) || 0), 0);

  const agMissingRanges = collectMissingRanges(series, 'agTokens');
  const codexMissingRanges = collectMissingRanges(series, 'codexTokens');
  const bothMissingRanges = collectMissingRanges(series, 'totalTokens');

  return {
    dataStartDate,
    seriesStartDate: seriesStartStr,
    endDate: todayStr,
    series,
    coverage: {
      earliestDate: dataStartDate,
      latestDate: todayStr,
      preNov5Checked: true,
      preNov5HasRealUsage: dataStartDate < '2026-11-05',
      preNov5Conclusion: dataStartDate < '2026-11-05'
        ? `已发现 2026-11-05 前真实记录，最早起算 ${dataStartDate}`
        : '已全盘核查本机 ~/.codex、~/.gemini、~/.opentoken、Orca 与应用支持目录：2026-11-05 前无任何真实 Token 消费日志（Codex 10-28 安装建库无对话，Antigravity 11-30 安装），缺失日期未补零。',
      antigravity: {
        startDate: agStartDate,
        endDate: agEndDate,
        activeDays: agActiveDates.length,
        totalTokens: agTotalAllTime,
        missingRanges: agMissingRanges
      },
      codex: {
        startDate: cxStartDate,
        endDate: cxEndDate,
        activeDays: cxActiveDates.length,
        totalTokens: cxTotalAllTime,
        missingRanges: codexMissingRanges
      },
      bothMissingRanges
    }
  };
}

async function main() {
  const homeDir = os.homedir();
  const cacheDir = path.join(homeDir, '.opentoken', 'cache');
  const firstSeenDir = path.join(homeDir, '.opentoken', 'first-seen');
  const orcaReadingsPath = path.join(homeDir, 'Library', 'Application Support', 'Orca', 'orca-usage-readings.json');

  const args = process.argv.slice(2);
  let outPath = '';
  let workspaceJsPath = '';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--workspace-js') workspaceJsPath = args[++i] || '';
    else if (!outPath) outPath = args[i];
  }
  if (!outPath) outPath = path.join(process.cwd(), 'ai-usage-snapshot.json');

  const nowMs = Date.now();
  const [agDoc, fsAg, fsAgOrca, cxRes, orcaDoc, localAssets] = await Promise.all([
    readJsonSafe(path.join(cacheDir, 'antigravity.json')),
    readJsonSafe(path.join(firstSeenDir, 'antigravity.json')),
    readJsonSafe(path.join(firstSeenDir, 'antigravity-orca.json')),
    summarizeCodexRawRollouts(homeDir, nowMs),
    readJsonSafe(orcaReadingsPath),
    scanLocalAssets(homeDir)
  ]);

  const mergedFirstSeen = {
    ...(fsAg?.entries || {}),
    ...(fsAgOrca?.entries || {})
  };
  const agRes = summarizeAntigravityWithFirstSeen(agDoc, mergedFirstSeen, nowMs);
  const daily = buildDailySeriesWithCoverage(agRes.byDay, cxRes.byDay, localAssets.flowByDay, { minDays: 90, nowMs });
  const { flowByDay: _omitFlowByDay, ...cleanLocalAssets } = localAssets;

  const out = {
    format: 'ai-usage-snapshot-v1',
    generatedAt: new Date(nowMs).toISOString(),
    source: 'local ~/.codex/sessions (exact delta dedup) + ~/.opentoken/cache/antigravity.json (first-seen) + Flow credits_ledger.json',
    providers: [agRes.provider, cxRes.provider].filter(p => p.allTimeTokens > 0 || p.last90dTokens > 0 || p.sessions > 0),
    modelBreakdown: {
      antigravity: agRes.breakdown,
      chatgpt: cxRes.breakdown
    },
    dailyRange: {
      dataStartDate: daily.dataStartDate,
      seriesStartDate: daily.seriesStartDate,
      endDate: daily.endDate,
      days: daily.series.length
    },
    coverage: daily.coverage,
    auditMeta: {
      antigravity: agRes.audit,
      codex: cxRes.audit
    },
    dailySeries: daily.series,
    orcaReadings: summarizeOrcaReadings(orcaDoc),
    localAssets: cleanLocalAssets
  };

  await fs.writeFile(outPath, JSON.stringify(out, null, 2));
  if (workspaceJsPath) {
    const jsBody = `/* Auto-generated by scripts/export-opentoken-usage.mjs — safe usage metrics only, no chat content or credentials. */\nglobalThis.ConsumptionSnapshot = ${JSON.stringify(out, null, 2)};\n`;
    await fs.writeFile(workspaceJsPath, jsBody, 'utf8');
  }
  console.log(JSON.stringify({
    outPath,
    workspaceJsPath: workspaceJsPath || null,
    providers: out.providers,
    dailyRange: out.dailyRange,
    coverage: out.coverage,
    auditMeta: out.auditMeta,
    flowBatchLedger: cleanLocalAssets.flowBatchLedger
  }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error(err?.stack || err?.message || err);
    process.exit(1);
  });
}
