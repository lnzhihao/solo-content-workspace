#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { patchHandoffAsset, WORKFLOW_UI_MARKER } from '../src/workflow/patch.mjs';
import {
  readAssetRange, replaceUnique, STUDIO_USAGE_ASSETS, USAGE_DASHBOARD_CSS
} from '../src/domain/usage-dashboard-four-groups-patch.mjs';
import {
  buildLiveWorkerConsumptionTail, WARM_MINIMAL_CONSUMPTION_SCRIPT
} from '../src/domain/warm-minimal-shell-patch.mjs';
import { todayNewProjectKeys } from '../src/domain/studio-today-new.mjs';

const sha256 = value => createHash('sha256').update(value).digest('hex');
export const BASE_V215_SHA256 = '5bdf9052d5a9a8ae4ff92b9d725e1e2a75038be526efb3929e7429089d260d0f';
const read = file => readFile(new URL(file, import.meta.url), 'utf8');
const balanceCode = (await read('../src/server/usage-balances.mjs')).replace(/^export /gm, '');
const snapshotCode = (await read('../src/server/usage-snapshot.mjs')).replace(/^export /gm, '');
const handoffs = await read('../suishouji-preview/ip/handoff-releases.js');
const releaseLine = handoffs.split('\n').find(line => line.includes('"id":"workspace-20261223-usage-v215-refine"'));
const release = JSON.parse(releaseLine.trim().replace(/,$/, ''));
const handler = 'async function handleConsumptionSummary(request, env, url) {';

export function refineUsageHtml(html) {
  if (!html.includes(WORKFLOW_UI_MARKER)) throw new Error('工作流 v215 页面锚点异常');
  const script = WARM_MINIMAL_CONSUMPTION_SCRIPT.replace(
    "    evolution: 'AI 编导进化库',", "    evolution: 'AI 编导进化库',\n    workflow: '工作流看板',"
  );
  let updated = replaceUnique(html, /\/\* === STUDIO_USAGE_FOUR_GROUPS === \*\/[\s\S]*?<\/style>/,
    () => USAGE_DASHBOARD_CSS.trimStart() + '  </style>', '消耗看板四组样式');
  updated = replaceUnique(updated,
    /<script>\n\(\(\) => \{\n  const esc = s => String\(s \?\? ''\)[\s\S]*?window\.__renderConsumptionDashboard[\s\S]*?<\/script>/,
    () => script, '消耗看板脚本');
  updated = replaceUnique(updated, /(<button[^>]+data-tab="review"[^>]*>[\s\S]*?<\/button>)/,
    button => button.replaceAll('制片与验收', '审片'), '审片导航');
  updated = replaceUnique(updated, /const isProjectFresh24h = \(proj\) => \{[\s\S]*?\n      \};/,
    () => todayNewProjectKeys.toString() + '\n      const isProjectFresh24h = proj => todayNewProjectKeys([proj]).size > 0;', '今日成片过滤');
  updated = replaceUnique(updated, 'today_new: 0, pending: 0', 'today_new: todayNewProjectKeys(visibleBase).size, pending: 0', '今日成片计数');
  updated = replaceUnique(updated, '          if (isProjectFresh24h(p)) statusCounts.today_new += 1;\n', '', '旧成片计数');
  return updated;
}

export function patchUsageV215Worker(source) {
  if (sha256(source) !== BASE_V215_SHA256) throw new Error('生产模块与已核验的 v215 指纹不一致');
  const assets = STUDIO_USAGE_ASSETS.map(path => readAssetRange(source, path));
  for (const asset of assets.sort((a, b) => b.bodyStart - a.bodyStart)) {
    source = source.slice(0, asset.bodyStart) + JSON.stringify(refineUsageHtml(asset.html)) + source.slice(asset.bodyEnd);
  }
  source = patchHandoffAsset(source, release);
  source = replaceUnique(source, '      _lite: 1\n', `      ...(p.workDate ? { workDate: p.workDate } : {}),
      ...(p.videoId ? { videoId: p.videoId } : {}),
      _lite: 1\n`, '轻量项目生产日期和片号');
  source = replaceUnique(source, /(function studioV2SanitizeProject\(raw, existing = null\) \{[\s\S]*?\n)(    createdAt: studioV2TrimStr\(raw\.createdAt \|\| existing\?\.createdAt \|\| nowIso, 48\),)/,
    (_, prefix, anchor) => `${prefix}    workDate: [raw.workDate, existing?.workDate].find(value => typeof value === 'string' && /^\\d{4}-\\d{2}-\\d{2}$/.test(value)) || '',
    videoId: [raw.videoId, existing?.videoId].find(value => typeof value === 'string' && /^vid-\\d{8}-\\d+$/i.test(value)) || '',
${anchor}`, '保留项目生产日期和片号');
  const oldHandlerOffset = source.indexOf(handler);
  if (oldHandlerOffset < 0 || oldHandlerOffset !== source.lastIndexOf(handler)) throw new Error('消耗摘要接口锚点异常');
  const refreshed = buildLiveWorkerConsumptionTail({}, { includeProviderBalances: true, includeUsageSnapshot: true });
  const totals = 'function __ssjSliceTotals(';
  return source.slice(0, source.indexOf(totals)) + balanceCode + '\n' + snapshotCode + '\n' + refreshed.slice(refreshed.indexOf(totals));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output || input === output) {
    throw new Error('用法：node scripts/patch-studio-usage-v215.mjs <生产模块> <候选模块>');
  }
  const source = await readFile(input, 'utf8');
  const candidate = patchUsageV215Worker(source);
  await writeFile(output, candidate, { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ from: sha256(source), to: sha256(candidate), bytes: Buffer.byteLength(candidate) }));
}
