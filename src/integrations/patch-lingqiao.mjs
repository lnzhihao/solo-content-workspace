import { readFile } from 'node:fs/promises';

const clientRaw = await readFile(new URL('./lingqiao-client.mjs', import.meta.url), 'utf8');
const clientBundled = clientRaw.replace(/^export /gm, '');

const MARKER = '/* === LINGQIAO INTEGRATION PROXY (ITEM-288) === */';
const ROUTE_SNIPPET =
  "  if(typeof handleLingqiaoIntegrationApi==='function' && (url.pathname.startsWith('/api/integrations/lingqiao/') || url.pathname.startsWith('/api/studio-v2/integrations/lingqiao/'))) return handleLingqiaoIntegrationApi(request,env,url);";

export function patchLingqiaoWorker(source) {
  let out = String(source || '');
  if (out.includes(MARKER) || out.includes('async function handleLingqiaoIntegrationApi(')) return out;

  const backendAnchors = [
    'async function handleStudioV2(request, env, url) {',
    'export default {async fetch('
  ];
  const backendAnchor = backendAnchors.find(a => out.includes(a));
  if (!backendAnchor) {
    throw new Error('Missing backend injection anchor in worker bundle');
  }
  out = out.replace(backendAnchor, `${MARKER}\n${clientBundled}\n${backendAnchor}`);

  if (!out.includes("url.pathname.startsWith('/api/integrations/lingqiao/')")) {
    const routeAnchors = [
      "  if(url.pathname==='/api/studio/status'&&request.method==='GET')",
      "  if(url.pathname==='/api/usage/summary'&&request.method==='GET')",
      "  if(url.pathname.startsWith('/api/v2/'))"
    ];
    const routeAnchor = routeAnchors.find(a => out.includes(a));
    if (!routeAnchor) {
      throw new Error('Missing route injection anchor in worker bundle');
    }
    out = out.replace(routeAnchor, `${ROUTE_SNIPPET}\n${routeAnchor}`);
  }

  return out;
}
