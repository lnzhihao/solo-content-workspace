import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { STUDIO_USAGE_ASSETS, readAssetRange, replaceUnique } from '../domain/usage-dashboard-four-groups-patch.mjs';
import { patchHandoffAsset } from '../workflow/patch.mjs';

export const V217_BASE_SHA = '70e5a22a844440967c18aaa93e27a6f61c715d31e7367bc373107e9e7adbe24c';

const readLocal = (rel) => readFile(new URL(rel, import.meta.url), 'utf8');
const skinCss = await readLocal('./lingqiao-v5-skin.css');
const backendCode = await readLocal('./backend-enhancements.mjs');
const frontendCode = await readLocal('./frontend-enhancements.js');
const markSvg = await readFile(new URL('../whitebox/lingqiao-mark.svg', import.meta.url), 'utf8');

const replace = (source, anchor, value) =>
  replaceUnique(source, anchor, typeof value === 'function' ? value : () => value, String(anchor).slice(0, 90));
const add = (source, anchor, value) => replace(source, anchor, () => anchor + value);

export function patchV223StudioHtml(html) {
  let out = html;

  // 1. Replace top-left green bar logo SVG with Lingqiao v5 obsidian geometric suishouji-mark.svg
  out = replace(
    out,
    `<span class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="15" height="15" aria-hidden="true">
              <defs><linearGradient id="ssj-green-g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#4ADE80"/><stop offset="1" stop-color="#16A34A"/></linearGradient></defs>
              <rect x="3" y="17" width="7" height="12" rx="3.5" fill="url(#ssj-green-g)"/>
              <rect x="12.5" y="10" width="7" height="19" rx="3.5" fill="url(#ssj-green-g)"/>
              <rect x="22" y="3" width="7" height="26" rx="3.5" fill="url(#ssj-green-g)"/>
            </svg>
          </span>`,
    `<span class="brand-mark" aria-hidden="true">${markSvg.trim()}</span>`
  );

  // 2. Add robots noindex meta & favicon cache-busting v=223 in <head>
  out = replace(
    out,
    '<meta name="viewport"',
    '<meta name="robots" content="noindex, nofollow">\n  <meta name="viewport"'
  );

  // 3. Ensure static asset references include ?v=223 to avoid stale caches
  out = out.replace(/\/ip\/(app-bundle\.(?:css|js)|sidebar\.css|route-host\.js)(?!\?)/g, '/ip/$1?v=223');

  // 4. Preserve hasWhitebox in SWR / lite project state & let xhscdn load directly (no-referrer) for instant covers
  out = add(
    out,
    '      const safeHref = (url) => {\n        const s = String(url || \'\').trim();',
    '\n        if (s.startsWith(\'/__whitebox_media/\')) return \'/api/media/whitebox/\' + encodeURIComponent(s.slice(\'/__whitebox_media/\'.length));'
  );
  out = replace(
    out,
    `      const coverProxySrc = (url) => {
        const clean = safeHref(url);
        if (!clean) return '';
        if (clean.startsWith('/api/media/')) return clean;
        return \`/api/media/cover-proxy?url=\${encodeURIComponent(clean)}\`;
      };`,
    `      const coverProxySrc = (url) => {
        const clean = safeHref(url);
        if (!clean) return '';
        if (clean.startsWith('/api/media/') || /^https:\\/\\/[^/]*\\.xhscdn\\.com\\//i.test(clean)) return clean;
        return \`/api/media/cover-proxy?url=\${encodeURIComponent(clean)}\`;
      };`
  );

  // 5. Append pure CSS Lingqiao v5 light skin & incremental v223 enhancements (whitebox 5-stem + benchmark drawer)
  out = replace(
    out,
    '</body>',
    `\n<style id="lingqiao-v5-skin-v223">\n${skinCss}\n</style>\n<script id="studio-v223-enhancements" data-version="223">\n${frontendCode}\n</script>\n</body>`
  );

  return out;
}

export function patchV223Backend(source) {
  let out = source;

  // 1. Inject v223 helper functions right before handleStudioV2
  out = replace(
    out,
    'async function handleStudioV2(request, env, url) {',
    () => `${backendCode}\nasync function handleStudioV2(request, env, url) {`
  );

  // 2. Route /api/media/whitebox/:key and /api/usage/summary alias, plus X-Robots-Tag on all responses
  out = add(
    out,
    "  if(url.pathname.startsWith('/api/media/gdrive-thumb/')) return handleGdriveThumb(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-thumb/'.length)), ctx);",
    "\n  if(url.pathname.startsWith('/api/media/whitebox/')) return v223ServeStoredWhiteboxMedia(request, env, decodeURIComponent(url.pathname.slice('/api/media/whitebox/'.length)));"
  );
  out = add(
    out,
    "  if(url.pathname==='/api/consumption/summary'&&request.method==='GET')return handleConsumptionSummary(request,env,url);",
    "\n  if(url.pathname==='/api/usage/summary'&&request.method==='GET')return handleConsumptionSummary(request,env,url);"
  );

  // 3. No-login direct open: renderAdminPortal serves full studio HTML directly without passcode lock screen
  out = replace(
    out,
    `async function renderAdminPortal(request, env, url) {
  const gateUnlocked = typeof cVerifyAdminGateCookie === 'function' ? await cVerifyAdminGateCookie(request, env) : false;
  const sess = !gateUnlocked && typeof cReadSessionUser === 'function' ? await cReadSessionUser(request, env) : null;
  const sessionAdmin = Boolean(sess?.user && String(sess.user.role || '').toLowerCase() === 'admin');
  if (!gateUnlocked && !sessionAdmin) {
    return new Response(ADMIN_PASSCODE_GATE_HTML, {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff'
      }
    });
  }
  return serveCommercialPage(request, ASSETS['/admin.html'], {
    inlineCss: true,
    cssAssetKey: '/ip/commercial-admin.css',
    cacheControl: 'no-store'
  });
}`,
    `async function renderAdminPortal(request, env, url) {
  return serveCommercialPage(request, ASSETS['/admin.html'], {
    inlineCss: true,
    cssAssetKey: '/ip/commercial-admin.css',
    cacheControl: 'no-store'
  });
}`
  );

  // 4. work.suishouji.wang root & suishouji.wang/admin serve studio directly without bouncing to login/admin redirect
  out = replace(
    out,
    `  if (url.hostname === 'work.suishouji.wang') {
    if (url.pathname === '/' || url.pathname === '/desk' || url.pathname === '/portfolio' || url.pathname === '/admin') {
      const hash = url.pathname === '/portfolio' ? '#portfolio' : '';
      return new Response(null, { status: 302, headers: { location: 'https://admin.suishouji.wang/' + url.search + hash, 'cache-control': 'no-store' } });
    }
  }`,
    `  if (url.hostname === 'work.suishouji.wang') {
    if ((url.pathname === '/' || url.pathname === '/desk' || url.pathname === '/portfolio' || url.pathname === '/admin') && ASSETS['/console.html']) {
      return serveCommercialPage(request, ASSETS['/console.html'], { inlineCss: true, cacheControl: 'no-store' });
    }
  }`
  );
  out = replace(
    out,
    `    if (url.pathname === '/admin' || url.pathname === '/desk') {
      return new Response(null, { status: 302, headers: { location: 'https://admin.suishouji.wang/' + url.search, 'cache-control': 'no-store' } });
    }`,
    `    if ((url.pathname === '/admin' || url.pathname === '/desk') && ASSETS['/admin.html']) {
      return await renderAdminPortal(request, env, url);
    }`
  );

  // 5. Handle /api/studio-v2/whitebox, /whitebox-media, /whitebox-lines inside handleStudioV2
  out = add(
    out,
    "  const route = url.pathname.slice('/api/studio-v2'.length) || '/';",
    "\n  if (route === '/whitebox' || route === '/whitebox-media' || route === '/whitebox-lines') {\n    const wbRes = await v223HandleWhiteboxRoute(request, env, url, route);\n    if (wbRes) return wbRes;\n  }"
  );

  // 6. Preserve hasWhitebox in studioV2ProjectToLite and enrich all projects with whitebox URLs & covers
  out = replace(
    out,
    '      _lite: 1\n    };',
    '      ...(p.hasWhitebox ? { hasWhitebox: true } : {}),\n      ...(p.businessLine ? { businessLine: p.businessLine } : {}),\n      ...(p.product_code ? { product_code: p.product_code } : {}),\n      _lite: 1\n    };'
  );

  // Enrich project returned by GET /state?project=...
  out = replace(
    out,
    "    if (projectParam) {\n      const found = state.projects.find(p => p.id === projectParam);\n      if (!found) return response({ ok: false, error: 'NOT_FOUND', message: '未找到对应成片项目' }, 404);\n      return response({ ok: true, project: found, updatedAt: state.updatedAt || '' });\n    }",
    `    if (projectParam) {
      const found = state.projects.find(p => p.id === projectParam);
      if (!found) return response({ ok: false, error: 'NOT_FOUND', message: '未找到对应成片项目' }, 404);
      const wbMeta = await v223ReadWhiteboxMeta(env);
      return response({ ok: true, project: v223EnrichProjectForStudio(found, wbMeta), updatedAt: state.updatedAt || '' });
    }`
  );

  // Enrich project returned by GET /project/:id
  out = replace(
    out,
    "    const found = state.projects.find(p => p.id === pid);\n    if (!found) return response({ ok: false, error: 'NOT_FOUND', message: '未找到对应成片项目' }, 404);\n    return response({ ok: true, project: found, updatedAt: state.updatedAt || '' });",
    `    const found = state.projects.find(p => p.id === pid);
    if (!found) return response({ ok: false, error: 'NOT_FOUND', message: '未找到对应成片项目' }, 404);
    const wbMeta = await v223ReadWhiteboxMeta(env);
    return response({ ok: true, project: v223EnrichProjectForStudio(found, wbMeta), updatedAt: state.updatedAt || '' });`
  );

  // Enrich all projects returned by GET /state (both full and ?lite=1)
  out = replace(
    out,
    '    const sortedProjects = [...projects].sort(studioV2CompareProjects);',
    '    const wbMeta = await v223ReadWhiteboxMeta(env);\n    const sortedProjects = projects.map(p => v223EnrichProjectForStudio(p, wbMeta)).sort(studioV2CompareProjects);'
  );

  // Preserve whitebox fields during studioV2SanitizeProject so future syncs never wipe whitebox dossiers
  out = add(
    out,
    '    originSource,\n    feishuTopicId,\n    mergedClips,',
    `
    businessLine: studioV2TrimStr(raw.businessLine ?? existing?.businessLine, 50),
    product_code: studioV2TrimStr(raw.product_code ?? existing?.product_code, 20),
    ...(raw.whitebox && typeof raw.whitebox === 'object' ? { whitebox: raw.whitebox } : (existing?.whitebox ? { whitebox: existing.whitebox } : {})),`
  );

  // Allow /__whitebox_media/ in studioV2SafeUrl
  out = add(
    out,
    'function studioV2SafeUrl(val, maxLen = 1200) {\n  const s = studioV2TrimStr(val, maxLen);',
    "\n  if (s.startsWith('/__whitebox_media/') || s.startsWith('/api/media/whitebox/')) return s;"
  );

  // 7. Benchmarks: prioritize reliable non-expired covers on default mixed feed (both D1 & Gdrive paths)
  out = replace(
    out,
    '    const total = matchedRows.length;\n    const paged = matchedRows.slice(offset, offset + limit);',
    `    const prioritizeCovers = !platform && !q && (sortParam === 'likes' || sortParam === 'saves' || sortParam === 'recent');
    const orderedRows = prioritizeCovers
      ? [...matchedRows.filter(r => v223IsReliableBenchmarkCover(r.cover_url)), ...matchedRows.filter(r => !v223IsReliableBenchmarkCover(r.cover_url))]
      : matchedRows;
    const total = orderedRows.length;
    const paged = orderedRows.slice(offset, offset + limit);`
  );
  out = replace(
    out,
    '    const total = filtered.length;\n    const paged = filtered.slice(offset, offset + limit);',
    `    const prioritizeGdriveCovers = !platform && !q && (sortParam === 'likes' || sortParam === 'saves' || sortParam === 'recent');
    const isReliableRow = r => (r.coverUrl || r.cover) ? v223IsReliableBenchmarkCover(r.coverUrl || r.cover) : (r.platform && r.platform !== '抖音');
    const orderedFiltered = prioritizeGdriveCovers
      ? [...filtered.filter(isReliableRow), ...filtered.filter(r => !isReliableRow(r))]
      : filtered;
    const total = orderedFiltered.length;
    const paged = orderedFiltered.slice(offset, offset + limit);`
  );
  // Ensure lite state also carries playbook & v1Postmortem so AI 编导进化库 renders instantaneously
  out = replace(
    out,
    '        playbook: [], batchMetrics, categoryCounts, toolCounts, originCounts, v1VsV2Diff,\n        recentEvents: [], v1Postmortem: []',
    '        playbook: state.playbook, batchMetrics, categoryCounts, toolCounts, originCounts, v1VsV2Diff,\n        recentEvents: (state.recentEvents || []).slice(0, 40), v1Postmortem: state.v1Postmortem || []'
  );

  // 8. Wrap top-level fetch to enforce X-Robots-Tag: noindex, nofollow & no-store on HTML pages
  out = replace(
    out,
    'export default {async fetch(request,env,ctx){',
    'const __v223InnerWorker = {async fetch(request,env,ctx){'
  );
  out += `
export default {
  async fetch(request, env, ctx) {
    const res = await __v223InnerWorker.fetch(request, env, ctx);
    const headers = new Headers(res.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    const ct = headers.get('content-type') || '';
    if (ct.includes('text/html')) {
      headers.set('Cache-Control', 'no-store, must-revalidate');
    }
    return new Response(res.body, { status: res.status, headers });
  }
};
`;

  return out;
}

export function patchV223Worker(source, handoff) {
  const actualSha = createHash('sha256').update(source).digest('hex');
  if (actualSha !== V217_BASE_SHA) {
    throw new Error(`v217 基线指纹不匹配：期望 ${V217_BASE_SHA}，实际 ${actualSha}`);
  }
  let out = patchV223Backend(source);
  for (const asset of STUDIO_USAGE_ASSETS.map(path => readAssetRange(out, path)).sort((a, b) => b.bodyStart - a.bodyStart)) {
    out = out.slice(0, asset.bodyStart) + JSON.stringify(patchV223StudioHtml(asset.html)) + out.slice(asset.bodyEnd);
  }
  return handoff ? patchHandoffAsset(out, handoff) : out;
}
