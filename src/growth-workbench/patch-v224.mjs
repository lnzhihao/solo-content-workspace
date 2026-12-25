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

export async function patchV224WorkerAsync(source, opts = {}) {
  const gitSha = String(opts.gitSha || resolveGitSha()).slice(0, 7);
  const [growthCss, growthJsRaw, growthBackendRaw, methodologyRaw] = await Promise.all([
    readLocal('./growth-workbench.css'),
    readLocal('./growth-workbench.js'),
    readLocal('./growth-backend.mjs'),
    readLocal('./growth-methodology-data.js'),
  ]);

  const growthBackend = growthBackendRaw.replaceAll('__GW_GIT_SHA__', gitSha);
  const growthJs = growthJsRaw.replaceAll('__GW_GIT_SHA__', gitSha);
  // Ensure methodology data registers on globalThis in worker scope without CJS branch interference
  const backendMethodology = methodologyRaw.replace(
    /if\s*\(typeof module !== 'undefined' && module\.exports\)\s*\{[\s\S]*?\}\s*else\s*\{([\s\S]*?)\}/,
    '$1'
  );

  let out = source;

  // 1. Inject Methodology Data + Growth Workbench backend handlers before handleStudioV2
  const backendAnchor = 'async function handleStudioV2(request, env, url) {';
  if (!out.includes(backendAnchor)) {
    throw new Error('Missing backend anchor: handleStudioV2');
  }
  out = out.replace(backendAnchor, `${backendMethodology}\n${growthBackend}\n${backendAnchor}`);

  // 2. Route /api/growth/* & /api/studio-v2/growth/* endpoints right before /api/usage/summary
  const routeAnchor = "  if(url.pathname==='/api/usage/summary'&&request.method==='GET')return handleConsumptionSummary(request,env,url);";
  if (!out.includes(routeAnchor)) {
    throw new Error('Missing route anchor: /api/usage/summary');
  }
  out = out.replace(
    routeAnchor,
    `${routeAnchor}\n  if(url.pathname.startsWith('/api/growth/') || url.pathname.startsWith('/api/studio-v2/growth/')) return handleGrowthWorkbenchApi(request, env, url);`
  );

  // 3. Inject Lingqiao v5 Growth Workbench CSS + Methodology Data + JS right before v223 enhancements script
  const htmlAnchor = '<script id=\\"studio-v223-enhancements\\" data-version=\\"223\\">';
  if (!out.includes(htmlAnchor)) {
    throw new Error('Missing HTML anchor: studio-v223-enhancements');
  }
  const snippet = `<style id="growth-workbench-v224-css" data-version="228">\n${growthCss}\n</style>\n<script id="growth-methodology-v228-data">\n${methodologyRaw}\n</script>\n<script id="growth-workbench-v224-js" data-version="228">\n${growthJs}\n</script>\n`;
  const escapedSnippet = JSON.stringify(snippet).slice(1, -1);
  out = out.replaceAll(htmlAnchor, `${escapedSnippet}${htmlAnchor}`);

  return out;
}

// Keep synchronous export for backwards compatibility with existing scripts/tests
const _gitSha = resolveGitSha();
const _growthCss = await readLocal('./growth-workbench.css');
const _growthJsRaw = await readLocal('./growth-workbench.js');
const _growthBackendRaw = await readLocal('./growth-backend.mjs');
const _methodologyRaw = await readLocal('./growth-methodology-data.js');

export function patchV224Worker(source, opts = {}) {
  const gitSha = String(opts.gitSha || _gitSha).slice(0, 7);
  const growthBackend = _growthBackendRaw.replaceAll('__GW_GIT_SHA__', gitSha);
  const growthJs = _growthJsRaw.replaceAll('__GW_GIT_SHA__', gitSha);
  const backendMethodology = _methodologyRaw.replace(
    /if\s*\(typeof module !== 'undefined' && module\.exports\)\s*\{[\s\S]*?\}\s*else\s*\{([\s\S]*?)\}/,
    '$1'
  );

  let out = source;
  const backendAnchor = 'async function handleStudioV2(request, env, url) {';
  if (!out.includes(backendAnchor)) throw new Error('Missing backend anchor: handleStudioV2');
  out = out.replace(backendAnchor, `${backendMethodology}\n${growthBackend}\n${backendAnchor}`);

  const routeAnchor = "  if(url.pathname==='/api/usage/summary'&&request.method==='GET')return handleConsumptionSummary(request,env,url);";
  if (!out.includes(routeAnchor)) throw new Error('Missing route anchor: /api/usage/summary');
  out = out.replace(
    routeAnchor,
    `${routeAnchor}\n  if(url.pathname.startsWith('/api/growth/') || url.pathname.startsWith('/api/studio-v2/growth/')) return handleGrowthWorkbenchApi(request, env, url);`
  );

  const htmlAnchor = '<script id=\\"studio-v223-enhancements\\" data-version=\\"223\\">';
  if (!out.includes(htmlAnchor)) throw new Error('Missing HTML anchor: studio-v223-enhancements');
  const snippet = `<style id="growth-workbench-v224-css" data-version="228">\n${_growthCss}\n</style>\n<script id="growth-methodology-v228-data">\n${_methodologyRaw}\n</script>\n<script id="growth-workbench-v224-js" data-version="228">\n${growthJs}\n</script>\n`;
  const escapedSnippet = JSON.stringify(snippet).slice(1, -1);
  out = out.replaceAll(htmlAnchor, `${escapedSnippet}${htmlAnchor}`);

  return out;
}
