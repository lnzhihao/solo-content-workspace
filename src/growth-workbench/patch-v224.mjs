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
    .replace(/#(?:ecfdf5|ecfdf3|f0fdf4|e8f7ee)\b/gi, '#EFF6FF')
    .replace(/#(?:059669|15803d|166534)\b/gi, '#1D4ED8')
    .replace(/#(?:16a34a|22c55e|10b981|4ade80|1b6f3d)\b/gi, '#2563EB')
    .replace(/#bbf7d0\b/gi, '#BFDBFE')
    .replace(/rgba\(\s*(?:22\s*,\s*163\s*,\s*74|34\s*,\s*197\s*,\s*94|74\s*,\s*222\s*,\s*128)\s*,/gi, 'rgba(37, 99, 235,');
}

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
