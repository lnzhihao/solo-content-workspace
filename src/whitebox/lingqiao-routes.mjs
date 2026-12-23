const LINGQIAO_SHELL_PATHS = new Set([
  '/', '/studio', '/studio/', '/studio.html', '/studio-unified.html', '/portal', '/portal/', '/portal.html',
  '/desk', '/portfolio', '/app', '/app/', '/console', '/console/', '/console.html', '/billing', '/admin', '/admin.html',
  '/benchmarks', '/benchmarks/', '/login', '/register', '/sign-in',
]);
const LINGQIAO_IMAGE_HOSTS = LINGQIAO_BENCHMARK_CDNS.flatMap(host => ['https://' + host, 'https://*.' + host]).join(' ');
const LINGQIAO_SHELL_DOCUMENT = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow">' +
  '<title>随手记 Studio</title><link rel="icon" href="/_lingqiao/v5/mark.svg"><link rel="stylesheet" href="' + LINGQIAO_WEB_ENTRYPOINTS['main.css'] + '">' +
  '<script defer src="' + LINGQIAO_WEB_ENTRYPOINTS['whitebox.js'] + '"></script><script defer src="' + LINGQIAO_WEB_ENTRYPOINTS['shell.js'] + '"></script></head>' +
  '<body><a class="lq-skip" href="#lingqiao-content">跳到正文</a><div class="ssj-shell lq-shell"><aside class="ssj-rail lq-sidebar">' +
  '<div class="ssj-rail-top"><a class="ssj-brand" href="/"><img src="/_lingqiao/v5/mark.svg" width="26" height="26" alt=""><strong>随手记</strong><span class="ssj-brand-tag">Studio</span></a></div>' +
  '<button type="button" class="ssj-primary-pill" id="lq-intake">＋ 上传 / 合成</button><nav class="ssj-nav lq-nav" aria-label="工作台"></nav>' +
  '<div class="ssj-rail-foot"><div class="ssj-mode-card"><span class="ssj-mode-head"><span><i class="ssj-live-dot"></i>免登录工作台</span></span></div></div></aside>' +
  '<main class="ssj-main lq-main"><header class="ssj-page-head lq-page-head"><h1 id="lingqiao-title">随手记 Studio</h1><button type="button" class="ssj-btn" id="lq-refresh">刷新数据</button></header>' +
  '<div id="lingqiao-content" tabindex="-1"></div></main></div><dialog class="lq-intake-drawer" id="lq-intake-drawer" aria-labelledby="lq-intake-title"></dialog></body></html>';

async function lingqiaoRoute(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path.startsWith(LINGQIAO_PUBLIC_API)) return handleLingqiaoPublicApi(request, env, url, path.slice(LINGQIAO_PUBLIC_API.length), ctx);
  if (path === '/api/usage/summary') return handleLingqiaoPublicApi(request, env, url, 'usage', ctx);
  const read = request.method === 'GET' || request.method === 'HEAD';
  if (read && (LINGQIAO_SHELL_PATHS.has(path) || Object.hasOwn(LINGQIAO_WEB_ASSETS, path))) {
    const asset = LINGQIAO_WEB_ASSETS[path] || { body: LINGQIAO_SHELL_DOCUMENT, type: 'text/html; charset=utf-8' };
    const headers = lingqiaoHeaders({ 'content-type': asset.type });
    if (asset.immutable) headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    if (asset.type.startsWith('text/html')) headers.set('Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: " + LINGQIAO_IMAGE_HOSTS +
      "; media-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    return new Response(request.method === 'HEAD' ? null : asset.body, { headers });
  }
  if (read && (path.startsWith('/api/studio-v2/') || path === '/api/consumption/summary' ||
      /^\/api\/media\/(?:gdrive|edge-video|cover-proxy)/.test(path) || path.startsWith('/__whitebox_media/'))) {
    if (path.startsWith('/__whitebox_media/')) return lingqiaoJson({ error: 'NOT_FOUND' }, 404);
    const admin = env.AUTH_SESSION_SECRET ? await cAuthorizeAdmin(request, env) : null;
    if (!admin) return lingqiaoJson({ error: 'NOT_FOUND' }, path === '/api/studio-v2/whitebox' || path === '/api/studio-v2/whitebox-media' ? 401 : 404);
  }
  const existing = await lingqiaoLegacyWorker.fetch(request, env, ctx);
  const headers = new Headers(existing.headers);
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(existing.body, { status: existing.status, headers });
}

export default { fetch: lingqiaoRoute };
