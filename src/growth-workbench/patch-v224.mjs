import { readFile } from 'node:fs/promises';

const readLocal = (rel) => readFile(new URL(rel, import.meta.url), 'utf8');
const growthCss = await readLocal('./growth-workbench.css');
const growthJs = await readLocal('./growth-workbench.js');
const growthBackend = await readLocal('./growth-backend.mjs');

export function patchV224Worker(source) {
  let out = source;

  // 1. Inject Growth Workbench backend handlers before handleStudioV2
  const backendAnchor = 'async function handleStudioV2(request, env, url) {';
  if (!out.includes(backendAnchor)) {
    throw new Error('Missing backend anchor: handleStudioV2');
  }
  out = out.replace(backendAnchor, `${growthBackend}\n${backendAnchor}`);

  // 2. Route /api/growth/* endpoints right before /api/usage/summary
  const routeAnchor = "  if(url.pathname==='/api/usage/summary'&&request.method==='GET')return handleConsumptionSummary(request,env,url);";
  if (!out.includes(routeAnchor)) {
    throw new Error('Missing route anchor: /api/usage/summary');
  }
  out = out.replace(
    routeAnchor,
    `${routeAnchor}\n  if(url.pathname.startsWith('/api/growth/') || url.pathname.startsWith('/api/studio-v2/growth/')) return handleGrowthWorkbenchApi(request, env, url);`
  );

  // 3. Inject Lingqiao v5 Global Growth Workbench CSS + JS right before v223 closing script/body
  const htmlAnchor = '<script id=\\"studio-v223-enhancements\\" data-version=\\"223\\">';
  if (!out.includes(htmlAnchor)) {
    throw new Error('Missing HTML anchor: studio-v223-enhancements');
  }
  const snippet = `<style id="growth-workbench-v224-css">\n${growthCss}\n</style>\n<script id="growth-workbench-v224-js" data-version="224">\n${growthJs}\n</script>\n`;
  const escapedSnippet = JSON.stringify(snippet).slice(1, -1);
  out = out.replaceAll(htmlAnchor, `${escapedSnippet}${htmlAnchor}`);

  return out;
}
