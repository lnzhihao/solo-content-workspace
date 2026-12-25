import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const readLocal = (rel) => readFile(new URL(rel, import.meta.url), 'utf8');

function resolveGitSha() {
  if (process.env.GW_GIT_SHA?.trim()) return process.env.GW_GIT_SHA.trim().slice(0, 7);
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim().slice(0, 7) || 'dev';
  } catch {
    return 'dev';
  }
}

function buildDatasetScript(datasetJsonRaw) {
  const safeJson = datasetJsonRaw.replace(/<\/script/gi, '<\\/script');
  return `globalThis.__SSJ_GROWTH_DATASET__ = ${safeJson};`;
}

// Purge all residual green theme hex codes across the entire bundle, unifying on Lingqiao v5 SaaS light palette
function purgeLegacyGreenHexes(code) {
  return code
    .replace(/#(?:ecfdf5|ecfdf3|f0fdf4|e8f7ee|eaf6ee)\b/gi, '#EFF6FF')
    .replace(/#(?:059669|15803d|166534|2f855a|1f9a45)\b/gi, '#1D4ED8')
    .replace(/#(?:16a34a|22c55e|10b981|4ade80|1b6f3d|5ed07a|34d399)\b/gi, '#2563EB')
    .replace(/#(?:bbf7d0|7ac493|a7f3d0|86efac|cbe7d4)\b/gi, '#CBD5E1')
    .replace(/rgba\(\s*(?:22\s*,\s*163\s*,\s*74|34\s*,\s*197\s*,\s*94|74\s*,\s*222\s*,\s*128|122\s*,\s*196\s*,\s*147)\s*,/gi, 'rgba(37, 99, 235,');
}

const OBSIDIAN_FAVICON_HREF = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 28' fill='none'%3E%3Crect width='28' height='28' rx='7' fill='%230A0A0A'/%3E%3Cpath d='M6 8.5H18.5L16.25 13H6V8.5Z' fill='%23FFFFFF'/%3E%3Cpath d='M11.75 15H22V19.5H9.5L11.75 15Z' fill='%23D4D4D8'/%3E%3C/svg%3E";

function applyV228Patch(source, { gitSha, growthCss, growthJsRaw, growthBackendRaw, datasetRaw }) {
  const growthBackend = growthBackendRaw.replaceAll('__GW_GIT_SHA__', gitSha);
  const growthJs = growthJsRaw.replaceAll('__GW_GIT_SHA__', gitSha);
  const datasetScript = buildDatasetScript(datasetRaw);

  let out = source;

  // 1. Inject Real Dataset + Growth Workbench backend handlers before handleStudioV2
  const backendAnchor = 'async function handleStudioV2(request, env, url) {';
  if (!out.includes(backendAnchor)) {
    throw new Error('Missing backend anchor: handleStudioV2');
  }
  out = out.replace(backendAnchor, `${datasetScript}\n${growthBackend}\n${backendAnchor}`);

  // 2. Route read-only /api/local-videos, GET /api/studio-v2/rules, and /api/growth/* right before /api/usage/summary
  const routeAnchor = "  if(url.pathname==='/api/usage/summary'&&request.method==='GET')return handleConsumptionSummary(request,env,url);";
  if (!out.includes(routeAnchor)) {
    throw new Error('Missing route anchor: /api/usage/summary');
  }
  out = out.replace(
    routeAnchor,
    `${routeAnchor}\n  if((url.pathname==='/api/local-videos' || url.pathname==='/api/studio-v2/rules') && request.method==='GET') return handleGrowthCompatReadApi(request, env, url);\n  if(url.pathname.startsWith('/api/growth/') || url.pathname.startsWith('/api/studio-v2/growth/')) return handleGrowthWorkbenchApi(request, env, url);`
  );

  // 3. Inject Lingqiao v5 Growth Workbench CSS + Real Dataset + JS right before v223 enhancements script
  const htmlAnchor = '<script id=\\"studio-v223-enhancements\\" data-version=\\"223\\">';
  if (!out.includes(htmlAnchor)) {
    throw new Error('Missing HTML anchor: studio-v223-enhancements');
  }
  const snippet = `<style id="growth-workbench-v224-css" data-version="228">\n${growthCss}\n</style>\n<script id="growth-methodology-v228-data">\n${datasetScript}\n</script>\n<script id="growth-workbench-v224-js" data-version="228">\n${growthJs}\n</script>\n`;
  const escapedSnippet = JSON.stringify(snippet).slice(1, -1);
  out = out.replaceAll(htmlAnchor, `${escapedSnippet}${htmlAnchor}`);

  // 3b. Replace page <title> & green bar favicon with Lingqiao v5 obsidian geometric favicon + 增长看板 title
  out = out.replaceAll('<title>随手记 · AI 编导工坊</title>', '<title>增长看板</title>');
  out = out.replace(
    /<link rel=\\"icon\\" type=\\"image\/svg\+xml\\" href=\\"data:image\/svg\+xml,[^\\"]+\\">/g,
    `<link rel=\\"icon\\" type=\\"image/svg+xml\\" href=\\"${OBSIDIAN_FAVICON_HREF}\\">`
  );

  // 4. Purge all residual green hex colors so build & rendered HTML contain 0 legacy green theme colors
  out = purgeLegacyGreenHexes(out);

  return out;
}

export async function patchV224WorkerAsync(source, opts = {}) {
  const gitSha = String(opts.gitSha || resolveGitSha()).slice(0, 7);
  const [growthCss, growthJsRaw, growthBackendRaw, datasetRaw] = await Promise.all([
    readLocal('./growth-workbench.css'),
    readLocal('./growth-workbench.js'),
    readLocal('./growth-backend.mjs'),
    readLocal('./suishouji-growth-dataset.json'),
  ]);
  return applyV228Patch(source, { gitSha, growthCss, growthJsRaw, growthBackendRaw, datasetRaw });
}

const _gitSha = resolveGitSha();
const _growthCss = await readLocal('./growth-workbench.css');
const _growthJsRaw = await readLocal('./growth-workbench.js');
const _growthBackendRaw = await readLocal('./growth-backend.mjs');
const _datasetRaw = await readLocal('./suishouji-growth-dataset.json');

export function patchV224Worker(source, opts = {}) {
  const gitSha = String(opts.gitSha || _gitSha).slice(0, 7);
  return applyV228Patch(source, {
    gitSha,
    growthCss: _growthCss,
    growthJsRaw: _growthJsRaw,
    growthBackendRaw: _growthBackendRaw,
    datasetRaw: _datasetRaw,
  });
}
