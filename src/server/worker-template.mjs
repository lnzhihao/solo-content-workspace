const ASSETS = __ASSET_MAP__;
const BUNDLE_SLICES = (/*__BUNDLE_SLICES__*/{});
const GDRIVE_DB = (/*__GDRIVE_DB_CONFIG__*/{});
const ASSET_ETAG = 'W/"v2026.12.11.01"';
let _legacyHtmlCache = { html: '', expiresAt: 0 };
function resolveAsset(assetKey) {
  if (ASSETS[assetKey]) return ASSETS[assetKey];
  const slice = BUNDLE_SLICES[assetKey];
  if (!Array.isArray(slice) || slice.length < 4) return null;
  const bundleAsset = ASSETS[slice[0]];
  if (!bundleAsset || typeof bundleAsset.body !== 'string') return null;
  return { body: bundleAsset.body.slice(slice[1], slice[2]), type: slice[3] };
}
const response = (value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const empty=()=>({accounts:[],drafts:[],jobs:[],resources:[],notes:[],projects:[],projectItems:[],handoffs:[],referencePosts:[]});
function getEdgeCache() {
  return (typeof caches !== 'undefined' && caches && caches.default) ? caches.default : null;
}
function defaultAssetCacheControl(type) {
  if (type === 'image/webp') return 'public, max-age=600, stale-while-revalidate=86400';
  if (String(type || '').startsWith('text/html')) return 'no-cache';
  return 'public, max-age=300, stale-while-revalidate=86400';
}
function serveAsset(request, asset, options = {}) {
  if(!asset)return new Response('Not found',{status:404});
  const cacheControl = options.cacheControl || defaultAssetCacheControl(asset.type);
  const headers = new Headers({
    'content-type':asset.type,'cache-control':cacheControl,'etag':ASSET_ETAG,
    'x-content-type-options':'nosniff','referrer-policy':'no-referrer',
  });
  const range=request.headers.get('range');
  if(!range && request.method==='GET' && request.headers.get('if-none-match')===ASSET_ETAG){
    return new Response(null,{status:304,headers:{'etag':ASSET_ETAG,'cache-control':cacheControl,'x-content-type-options':'nosniff'}});
  }
  const body = options.bodyOverride !== undefined ? options.bodyOverride : asset.body;
  if(asset.encoding!=='base64')return new Response(request.method==='HEAD'?null:body,{headers});
  const bytes = Uint8Array.from(atob(body),char=>char.charCodeAt(0));
  headers.set('accept-ranges','bytes');
  headers.set('content-length',String(bytes.length));
  if(request.method==='HEAD')return new Response(null,{headers});
  if(!range)return new Response(bytes,{headers});
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  const start=match?.[1] ? Number(match[1]) : Math.max(0,bytes.length-Number(match?.[2]));
  const end=match?.[1]&&match[2] ? Math.min(Number(match[2]),bytes.length-1) : bytes.length-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end){
    headers.delete('content-length');
    headers.set('content-range',`bytes */${bytes.length}`);
    return new Response(null,{status:416,headers});
  }
  headers.set('content-length',String(end-start+1));
  headers.set('content-range',`bytes ${start}-${end}/${bytes.length}`);
  return new Response(bytes.slice(start,end+1),{status:206,headers});
}
function serveCommercialPage(request, asset, { inlineCss = false, cssAssetKey = '/ip/commercial-console.css', cacheControl = 'public, max-age=60, stale-while-revalidate=600' } = {}) {
  if (!asset) return new Response('Not found', { status: 404 });
  if (request.method === 'GET' && request.headers.get('if-none-match') === ASSET_ETAG) {
    return new Response(null, { status: 304, headers: { 'etag': ASSET_ETAG, 'cache-control': cacheControl, 'x-content-type-options': 'nosniff' } });
  }
  let html = String(asset.body || '');
  if (inlineCss && ASSETS[cssAssetKey]?.body) {
    html = html.replace(
      `<link rel="stylesheet" href="${cssAssetKey}">`,
      () => `<style>${ASSETS[cssAssetKey].body}</style>`
    );
  }
  if (typeof cBuildPublicCatalog === 'function') {
    const payload = JSON.stringify(cBuildPublicCatalog()).replace(/</g, '\\u003c');
    html = html.replace('</body>', () => `<script>window.__SSJ_CATALOG__=${payload};</script></body>`);
  }
  return serveAsset(request, asset, { cacheControl, bodyOverride: html });
}
const ADMIN_FORBIDDEN_HTML = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>无权访问 · 运营后台</title><style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#F8F9FA;color:#111;font:14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC",system-ui,sans-serif}.card{width:min(440px,92vw);background:#fff;border:1px solid #E5E7EB;border-radius:16px;padding:28px;display:grid;gap:12px}h1{margin:0;font-size:20px}p{margin:0;color:#6B7280}.row{display:flex;gap:10px;flex-wrap:wrap;margin-top:6px}a{padding:9px 15px;border-radius:10px;text-decoration:none;font-weight:600;font-size:13px}.pri{background:#111;color:#fff}.sec{border:1px solid #DCDCD6;color:#111;background:#fff}</style></head><body><div class="card"><h1>403 · 仅限管理员访问</h1><p>当前登录账号无运营后台权限。请返回客户控制台，或切换管理员账号登录。</p><div class="row"><a class="pri" href="https://app.suishouji.wang/">前往客户控制台</a><a class="sec" href="/login?switch=1&next=%2F">切换管理员账号</a></div></div></body></html>`;
async function renderAdminPortal(request, env, url) {
  const sess = typeof cReadSessionUser === 'function' ? await cReadSessionUser(request, env) : null;
  if (!sess?.user) {
    const nextPath = url.hostname === 'admin.suishouji.wang' ? '/' : (url.pathname + url.search);
    return new Response(null, {
      status: 302,
      headers: { location: '/login?next=' + encodeURIComponent(nextPath), 'cache-control': 'no-store' }
    });
  }
  if (sess.user.role !== 'admin') {
    return new Response(ADMIN_FORBIDDEN_HTML, {
      status: 403,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  }
  return serveCommercialPage(request, ASSETS['/admin.html'], {
    inlineCss: true,
    cssAssetKey: '/ip/commercial-admin.css',
    cacheControl: 'no-store'
  });
}
async function withEdgeCache(request, pathname, ctx, producer) {
  const edge = getEdgeCache();
  if (!edge || request.method !== 'GET' || request.headers.get('range') || request.headers.get('if-none-match')) {
    return await producer();
  }
  const cacheReq = new Request('https://edge-cache.suishouji.wang/v2026.12.11.01' + pathname, { method: 'GET' });
  try {
    const hit = await edge.match(cacheReq);
    if (hit) return hit;
  } catch { /* ignore cache read error */ }
  const res = await producer();
  if (res && res.status === 200) {
    try {
      const p = edge.put(cacheReq, res.clone()).catch(() => {});
      if (ctx?.waitUntil) ctx.waitUntil(p);
    } catch { /* ignore cache put error */ }
  }
  return res;
}
export default {async fetch(request,env,ctx){
  const url=new URL(request.url);
  if (url.pathname === "/mcp") return serveAssistant(request);
  if (url.pathname === "/mcp/handoff") return serveHandoffMcp(request);
  if (url.pathname === "/mcp/video" && typeof handleCommercialMcp === 'function') return handleCommercialMcp(request, env, url);
  if (url.hostname === 'suishouji.wang' && url.pathname.startsWith(DOUYIN_PREFIX + '/callback')) {
    if (url.pathname !== DOUYIN_PREFIX + '/callback') {
      url.hostname = 'suishouji.duibiao-ads.workers.dev';
      return fetch(new Request(url,request));
    }
    if (request.method !== 'GET') return response({error:'METHOD_NOT_ALLOWED'},405);
    const callback = new URL(DOUYIN_PREFIX + '/callback',DOUYIN_WORKER_ORIGIN);
    for (const key of ['state','code','error']) {
      const value = url.searchParams.get(key);
      if (value && value.length <= 2000) callback.searchParams.set(key,value);
    }
    return new Response(null,{status:302,headers:{location:callback.href,'cache-control':'no-store','referrer-policy':'no-referrer'}});
  }
  if (url.hostname === 'admin.suishouji.wang') {
    if ((url.pathname === '/' || url.pathname === '/admin') && ASSETS['/admin.html']) {
      return await renderAdminPortal(request, env, url);
    }
    if (url.pathname === '/app' || url.pathname === '/console' || url.pathname === '/billing') {
      return new Response(null, { status: 302, headers: { location: 'https://app.suishouji.wang/', 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/product' || url.pathname === '/home') {
      return new Response(null, { status: 302, headers: { location: 'https://suishouji.wang/', 'cache-control': 'no-store' } });
    }
  }
  if (url.hostname === 'app.suishouji.wang') {
    if ((url.pathname === '/' || url.pathname === '/app' || url.pathname === '/console' || url.pathname === '/billing') && ASSETS['/console.html']) {
      return serveCommercialPage(request, ASSETS['/console.html'], { inlineCss: true, cacheControl: 'no-cache' });
    }
    if (url.pathname === '/product' || url.pathname === '/home') {
      return new Response(null, { status: 302, headers: { location: 'https://suishouji.wang/', 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/admin') {
      return new Response(null, { status: 302, headers: { location: 'https://admin.suishouji.wang/', 'cache-control': 'no-store' } });
    }
  }
  if (url.hostname === 'suishouji.wang' || url.hostname === 'www.suishouji.wang') {
    if ((url.pathname === '/' || url.pathname === '/product' || url.pathname === '/home') && ASSETS['/product.html']) {
      return withEdgeCache(request, '/product', ctx, () => serveCommercialPage(request, ASSETS['/product.html']));
    }
    if (url.pathname === '/app' || url.pathname === '/console' || url.pathname === '/billing') {
      const hash = url.pathname === '/billing' ? '#billing' : '';
      return new Response(null, { status: 302, headers: { location: 'https://app.suishouji.wang/' + url.search + hash, 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/admin') {
      return new Response(null, { status: 302, headers: { location: 'https://admin.suishouji.wang/', 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/desk') {
      return new Response(null, { status: 302, headers: { location: 'https://work.suishouji.wang/', 'cache-control': 'no-store' } });
    }
    if (request.method === 'GET' && url.pathname === '/portfolio') {
      return new Response(null, { status: 302, headers: { location: 'https://work.suishouji.wang/#portfolio', 'cache-control': 'no-store' } });
    }
  }
  if ((url.pathname === '/product' || url.pathname === '/home') && ASSETS['/product.html']) {
    return withEdgeCache(request, '/product', ctx, () => serveCommercialPage(request, ASSETS['/product.html']));
  }
  if ((url.pathname === '/app' || url.pathname === '/console' || url.pathname === '/billing') && ASSETS['/console.html']) {
    return serveCommercialPage(request, ASSETS['/console.html'], { inlineCss: true, cacheControl: 'no-cache' });
  }
  if (url.pathname === '/admin' && ASSETS['/admin.html']) {
    return await renderAdminPortal(request, env, url);
  }
  if ((url.pathname === '/login' || url.pathname === '/register' || url.pathname === '/sign-in') && ASSETS['/login.html']) {
    return serveAsset(request, ASSETS['/login.html'], { cacheControl: 'public, max-age=60, stale-while-revalidate=600' });
  }
  if (url.pathname === '/pricing' && ASSETS['/pricing.html']) {
    return withEdgeCache(request, '/pricing', ctx, () => serveCommercialPage(request, ASSETS['/pricing.html']));
  }
  if (url.pathname === '/docs' && ASSETS['/docs.html']) {
    return withEdgeCache(request, '/docs', ctx, () => serveAsset(request, ASSETS['/docs.html'], { cacheControl: 'public, max-age=60, stale-while-revalidate=600' }));
  }
  if (url.pathname === '/status' && ASSETS['/status.html']) return serveAsset(request, ASSETS['/status.html'], { cacheControl: 'no-cache' });
  if ((url.pathname === '/legal/terms' || url.pathname === '/legal/privacy' || url.pathname === '/legal/refund') && ASSETS['/legal.html']) {
    return withEdgeCache(request, url.pathname, ctx, () => serveAsset(request, ASSETS['/legal.html'], { cacheControl: 'public, max-age=60, stale-while-revalidate=600' }));
  }
  if (request.method === 'GET' && url.pathname === '/portfolio') {
    return new Response(null, { status: 302, headers: { location: url.origin + '/#portfolio', 'cache-control': 'no-store' } });
  }
  if(!url.pathname.startsWith('/api/')){
    const assetKey = url.pathname==='/'?'/index.html':url.pathname;
    const asset = resolveAsset(assetKey);
    if (asset) {
      return withEdgeCache(request, assetKey, ctx, () => serveAsset(request, asset));
    }
    if (url.hostname === 'suishouji.wang' && !url.pathname.startsWith('/mcp')) {
      try {
        const upstreamUrl = new URL(url.pathname + url.search, 'https://suishouji.duibiao-ads.workers.dev');
        const fwdHeaders = new Headers();
        for (const h of ['accept', 'accept-encoding', 'if-none-match', 'if-modified-since', 'range']) {
          const v = request.headers.get(h);
          if (v) fwdHeaders.set(h, v);
        }
        const isStaticGet = (request.method === 'GET' || request.method === 'HEAD') && /\.(js|css|png|webp|svg|ico|woff2?)$/i.test(url.pathname);
        const upstreamRes = await fetch(upstreamUrl.href, {
          method: request.method,
          headers: fwdHeaders,
          body: (request.method === 'GET' || request.method === 'HEAD') ? undefined : request.body,
          ...(isStaticGet ? { cf: { cacheTtl: 3600, cacheEverything: true } } : {}),
          signal: AbortSignal.timeout(8000)
        });
        if (isStaticGet && upstreamRes.ok) {
          const outHeaders = new Headers(upstreamRes.headers);
          outHeaders.set('cache-control', 'public, max-age=3600, stale-while-revalidate=86400');
          return new Response(upstreamRes.body, { status: upstreamRes.status, headers: outHeaders });
        }
        return upstreamRes;
      } catch { /* fall through to 404 */ }
    }
    return serveAsset(request, null);
  }
  if(url.pathname.startsWith('/api/v2/'))return response({error:'IDENTITY_NOT_CONFIGURED',message:'可信登录与实体存储尚未配置'},503);
  if(url.pathname.startsWith('/api/media/gdrive-stream/')) return handleGdriveStream(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-stream/'.length)), env, ctx);
  if(url.pathname === '/api/media/edge-video') return handleEdgeVideoProxy(request, env, ctx);
  if(url.pathname.startsWith('/api/media/gdrive-thumb/')) return handleGdriveThumb(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-thumb/'.length)), ctx);
  if(url.pathname === '/api/media/cover-proxy') return handleCoverProxy(request, url);
  if(url.pathname==='/api/studio/status'&&request.method==='GET')return response({everyinfra:Boolean(env.EVERYINFRA_API_KEY&&String(env.EVERYINFRA_API_KEY).trim()),bailian:Boolean((env.DASHSCOPE_API_KEY&&String(env.DASHSCOPE_API_KEY).trim())||(env.GEMINI_API_KEY&&String(env.GEMINI_API_KEY).trim())),storage:Boolean(env.DB||useGdriveStore(env)),lingqiao:Boolean(env.LINGQIAO_API_BASE_URL&&String(env.LINGQIAO_API_BASE_URL).trim()&&((env.LINGQIAO_INTEGRATION_TEST_KEY&&String(env.LINGQIAO_INTEGRATION_TEST_KEY).trim())||(env.LINGQIAO_TEST_API_KEY&&String(env.LINGQIAO_TEST_API_KEY).trim())))});
  if(typeof handleLingqiaoIntegrationApi==='function' && (url.pathname.startsWith('/api/integrations/lingqiao/') || url.pathname.startsWith('/api/studio-v2/integrations/lingqiao/'))) return handleLingqiaoIntegrationApi(request,env,url);
  if(url.pathname==='/api/studio/sync-status'&&request.method==='GET')return response({ok:true,mode:'primary',upstreamBase:'self',storageBackend:useGdriveStore(env)?'gdrive+kv':(env.DB?'d1':'none'),dualTargetConfigured:Boolean(env.XHS_BOARD_SYNC_URL&&env.XHS_BOARD_SYNC_TOKEN)});
  if(url.pathname==='/api/consumption/summary'&&request.method==='GET')return handleConsumptionSummary(request,env,url);
  if(typeof handleCommercialApi==='function' && (
    url.pathname === '/api/health' ||
    url.pathname.startsWith('/api/commercial/') ||
    url.pathname.startsWith('/api/auth/') ||
    url.pathname === '/api/keys' || url.pathname.startsWith('/api/keys/') ||
    url.pathname.startsWith('/api/billing/') ||
    url.pathname.startsWith('/api/market/') ||
    url.pathname.startsWith('/api/playground/') ||
    url.pathname.startsWith('/api/admin/') ||
    url.pathname === '/api/stripe/webhook'
  )) {
    if (url.pathname === '/api/market/catalog' && request.method === 'GET') {
      return withEdgeCache(request, '/api/market/catalog', ctx, () => handleCommercialApi(request, env, url));
    }
    return handleCommercialApi(request, env, url);
  }
  if(!env.DB && !useGdriveStore(env))return response({error:'STORAGE_NOT_CONFIGURED',message:'云端数据库尚未接入'},503);
  if(url.pathname === DOUYIN_PREFIX + '/callback' && request.method === 'GET') return handleDouyinCallback(request,env);
  if(url.pathname.startsWith('/api/media/')) return handleMedia(request,env,url);
  if(url.pathname.startsWith('/api/canvas/')) return handleCanvas(request,env,url);
  if(url.pathname === '/api/conversations/progress') return handleConversationProgress(request,env,url);
  if(url.pathname === '/api/credits/live') return handleCreditsLive(request,env,url);
  if(url.pathname === '/api/benchmarks' || url.pathname.startsWith('/api/benchmarks/')) return handleBenchmarks(request,env,url);
  if(url.pathname === '/api/materials/search-images') return handleMaterialImageSearch(request,env,url);
  if(url.pathname.startsWith('/api/runner/')) return handleRunner(request,env,url);
  if(url.pathname === '/api/system/catalog') return handleSystemCatalog(request,env);
  if(url.pathname === '/api/system/logs') return handleSystemLogs(request,env,url);
  if(url.pathname === '/api/profile') return handleUserProfile(request,env,url);
  if(url.pathname === '/api/bgm/library') return handleBgmLibrary(request,env,url);
  if(url.pathname === '/api/skills/github') return handleSkillsGithub(request,env,url);
  if(url.pathname === '/api/skills/leaderboard' || url.pathname === '/api/skills/track') return handleSkillsLeaderboard(request,env,url);
  const workspace=request.headers.get('x-workspace-id')||'';
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspace))return response({error:'UNAUTHORIZED',message:'当前浏览器工作区未初始化'},401);
  if(request.method==='POST'&&request.headers.get('origin')!==url.origin)return response({error:'UNAUTHORIZED',message:'请求来源不匹配'},401);
  if(url.pathname.startsWith(DOUYIN_PREFIX + '/')) return handleDouyin(request,env,workspace.toLowerCase());
  if(url.pathname==='/api/status'&&request.method==='GET')return response({everyinfra:Boolean(env.EVERYINFRA_API_KEY&&String(env.EVERYINFRA_API_KEY).trim()),bailian:Boolean((env.DASHSCOPE_API_KEY&&String(env.DASHSCOPE_API_KEY).trim())||(env.GEMINI_API_KEY&&String(env.GEMINI_API_KEY).trim())),storage:true});
  if(url.pathname==='/api/collect/user-posts'&&request.method==='POST') return handleWorkerCollectUserPosts(request,env);
  if(url.pathname==='/api/generate'&&request.method==='POST') return handleWorkerGenerate(request,env);
  if(url.pathname!=='/api/workspace')return response({error:'NOT_FOUND'},404);
  if(useGdriveStore(env))return handleWorkspaceKv(request,env,workspace);
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS prototype_workspaces (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, state_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)').run();
  if(request.method==='GET'){const row=await env.DB.prepare('SELECT revision,state_json FROM prototype_workspaces WHERE id=?').bind(workspace).first();return response(row?{revision:row.revision,...empty(),...JSON.parse(row.state_json)}:{revision:0,...empty()});}
  if(request.method!=='POST')return response({error:'METHOD_NOT_ALLOWED'},405);
  if(!(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))return response({error:'INVALID_CONTENT_TYPE'},415);
  const contentLength=Number(request.headers.get('content-length')||0);if(contentLength>2000000)return response({error:'PAYLOAD_TOO_LARGE'},413);
  const text=await request.text();if(text.length>2000000)return response({error:'PAYLOAD_TOO_LARGE'},413);
  let payload;try{payload=JSON.parse(text);}catch{return response({error:'INVALID_JSON'},400);}
  const fields=['accounts','drafts','jobs','resources','notes','projects','projectItems','handoffs','referencePosts'];
  if(!Number.isSafeInteger(payload?.revision)||payload.revision<0||!payload.state||fields.some(k=>!Array.isArray(payload.state[k])||payload.state[k].length>5000))return response({error:'INVALID_WORKSPACE',message:'工作区数据格式错误'},400);
  const state=Object.fromEntries(fields.map(k=>[k,payload.state[k]]));
  if(fields.some(k=>state[k].some(x=>!x||typeof x!=='object'||typeof x.id!=='string'||x.id.length>100)))return response({error:'INVALID_WORKSPACE'},400);
  if(fields.some(k=>new Set(state[k].map(x=>x.id)).size!==state[k].length))return response({error:'INVALID_WORKSPACE'},400);
  const projects=new Set(state.projects.map(x=>x.id));
  if(state.projects.some(x=>typeof x.name!=='string'||!x.name.trim())||state.projectItems.some(x=>!projects.has(x.projectId)||typeof x.label!=='string'||typeof x.value!=='string')||state.handoffs.some(x=>!projects.has(x.projectId)||typeof x.title!=='string'))return response({error:'INVALID_WORKSPACE',message:'项目资料或交接记录无效'},400);
  if(state.referencePosts.some(x=>typeof x.title!=='string'||!x.title.trim()||typeof x.sourceUrl!=='string'||!/^https?:\/\//i.test(x.sourceUrl)||['likes','comments','shares'].some(k=>x[k]!==null&&(!Number.isSafeInteger(x[k])||x[k]<0))))return response({error:'INVALID_WORKSPACE',message:'作品资料无效'},400);
  const encoded=JSON.stringify(state);
  if(payload.revision===0){const insert=await env.DB.prepare('INSERT OR IGNORE INTO prototype_workspaces(id,revision,state_json) VALUES(?,1,?)').bind(workspace,encoded).run();if(insert.meta.changes===1)return response({revision:1});}
  else {const update=await env.DB.prepare('UPDATE prototype_workspaces SET revision=revision+1,state_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?').bind(encoded,workspace,payload.revision).run();if(update.meta.changes===1)return response({revision:payload.revision+1});}
  return response({error:'REVISION_CONFLICT',message:'数据已在其他页面变更，请先导出备份再刷新'},409);
}};

const DOUYIN_PREFIX = '/api/distribution/douyin';
const DOUYIN_SCOPE = 'video.create.bind';
const DOUYIN_LIMIT = 12 * 1024 * 1024;
const DOUYIN_WORKER_ORIGIN = 'https://solo-content-workspace.duibiao-ads.workers.dev';
const WORKSPACE_FRAME_ORIGIN = 'https://work.suishouji.wang';
const DOUYIN_DEFAULT_CALLBACK = 'https://suishouji.wang' + DOUYIN_PREFIX + '/callback';
function dyAppOrigin(env) {
  const callback = new URL(env.DOUYIN_REDIRECT_URI || DOUYIN_DEFAULT_CALLBACK);
  return callback.origin === 'https://suishouji.wang' ? DOUYIN_WORKER_ORIGIN : callback.origin;
}
const DOUYIN_UUID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const dyError = (message, status) => response({message}, status);
function dyConfigured(env) {
  try {
    const redirect = new URL(env.DOUYIN_REDIRECT_URI || DOUYIN_DEFAULT_CALLBACK);
    return !!(env.DOUYIN_CLIENT_KEY && env.DOUYIN_CLIENT_SECRET && atob(env.DISTRIBUTION_ENCRYPTION_KEY).length === 32 &&
      redirect.protocol === 'https:' && redirect.pathname === DOUYIN_PREFIX+'/callback' && !redirect.search && !redirect.hash);
  } catch { return false; }
}
// Cache only completed setup. Worker I/O promises belong to their originating request.
const dyReadyDatabases = new WeakSet();
async function dySchema(db) {
  if(dyReadyDatabases.has(db)) return;
  await db.batch([
    'CREATE TABLE IF NOT EXISTS dy_oauth(workspace TEXT PRIMARY KEY,state TEXT NOT NULL UNIQUE,expires INTEGER NOT NULL,receipt TEXT,grant_cipher TEXT,grant_until INTEGER)',
    'CREATE INDEX IF NOT EXISTS dy_oauth_expiry ON dy_oauth(expires)',
    'CREATE TABLE IF NOT EXISTS dy_grants(workspace TEXT PRIMARY KEY,cipher TEXT NOT NULL,valid_until INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS dy_dispatch(workspace TEXT NOT NULL,id TEXT NOT NULL,fingerprint TEXT NOT NULL,title TEXT NOT NULL,status TEXT NOT NULL,item_id TEXT,created_at INTEGER NOT NULL,message TEXT NOT NULL,PRIMARY KEY(workspace,id))',
    'CREATE INDEX IF NOT EXISTS dy_dispatch_recent ON dy_dispatch(workspace,created_at DESC)'
  ].map(sql=>db.prepare(sql)));
  dyReadyDatabases.add(db);
}
function dyBase64(bytes) { return btoa(String.fromCharCode(...bytes)); }
function dyBytes(base64) { return Uint8Array.from(atob(base64), c=>c.charCodeAt(0)); }
async function dyCrypto(env, workspace, value, encrypt) {
  const key = await crypto.subtle.importKey('raw',dyBytes(env.DISTRIBUTION_ENCRYPTION_KEY),'AES-GCM',false,[encrypt?'encrypt':'decrypt']);
  const encoder = new TextEncoder(), additionalData = encoder.encode('douyin:' + workspace);
  if(encrypt) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,encoder.encode(JSON.stringify(value)));
    return dyBase64(iv)+'.'+dyBase64(new Uint8Array(cipher));
  }
  const [iv,cipher] = value.split('.');
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:dyBytes(iv),additionalData},key,dyBytes(cipher))));
}
function dyRecord(row) {
  if(!row) return null;
  const stale = row.status === 'submitting' && Date.now() - row.created_at > 180000;
  return {id:row.id,title:row.title,status:stale?'unknown':row.status,itemId:row.item_id||null,createdAt:new Date(row.created_at).toISOString(),message:stale?'提交结果待核对，请查看抖音创作者中心。':row.message};
}
async function dyAPI(path, options) {
  const upstream = await fetch('https://open.douyin.com' + path, {...options, redirect:'error',signal:AbortSignal.timeout(45000)});
  const data = (await upstream.json()).data;
  if(!upstream.ok || !data || typeof data.error_code === 'undefined') throw Error('invalid response');
  if(Number(data.error_code)!==0) {
    const failure = Error('provider rejected');
    failure.platformCode = Number(data.error_code);
    throw failure;
  }
  return data;
}
function dyScope(scope) { return typeof scope==='string' && scope.split(/[,\s]+/).includes(DOUYIN_SCOPE); }
function dyGrant(data, previous, now) {
  if (!data.access_token || !(Number(data.expires_in)>0) || !(data.open_id || previous?.open_id) ||
      (data.open_id && previous && data.open_id !== previous.open_id) || !dyScope(data.scope ?? previous?.scope)) throw Error('grant unavailable');
  return {
    access_token:data.access_token,open_id:data.open_id||previous.open_id,scope:data.scope??previous.scope,
    expires:now+Number(data.expires_in)*1000,refresh_token:data.refresh_token||previous?.refresh_token||'',
    refreshExpires:Number(data.refresh_expires_in)>0 ? now+Number(data.refresh_expires_in)*1000 : previous?.refreshExpires||0
  };
}
const dyRefreshUntil = grant => Math.max(grant.expires, grant.refresh_token ? grant.refreshExpires : 0);
async function dyAccess(env,workspace) {
  const db=env.DB;
  const row=await db.prepare('SELECT cipher,valid_until FROM dy_grants WHERE workspace=?').bind(workspace).first();
  if(!row || row.valid_until <= Date.now()) return null;
  const grant=await dyCrypto(env,workspace,row.cipher,false);
  if(grant.expires > Date.now()+30000) return grant;
  if(!grant.refresh_token || grant.refreshExpires <= Date.now()) return null;
  try {
    const fresh=dyGrant(await dyAPI('/oauth/refresh_token/',{method:'POST',body:new URLSearchParams({
      client_key:env.DOUYIN_CLIENT_KEY,grant_type:'refresh_token',refresh_token:grant.refresh_token
    })}),grant,Date.now());
    const updated=await db.prepare('UPDATE dy_grants SET cipher=?,valid_until=? WHERE workspace=? AND cipher=?')
      .bind(await dyCrypto(env,workspace,fresh,true),dyRefreshUntil(fresh),workspace,row.cipher).run();
    if(updated.meta.changes) return fresh;
    // A concurrent disconnect or account replacement wins over this refresh.
    return null;
  } catch(error) {
    if([10008,10010,2190008,28001003,28001008].includes(error.platformCode)) {
      await db.prepare('DELETE FROM dy_grants WHERE workspace=? AND cipher=?').bind(workspace,row.cipher).run();
      return null;
    }
    throw error;
  }
}
function dyAuthPage(message,receipt='') {
  // No provider-supplied text is inserted into the response.
  const nonce = crypto.randomUUID();
  const script = receipt ? '<script nonce="'+nonce+'">if(window.opener){window.opener.postMessage({type:"douyin:authorization",receipt:'+JSON.stringify(receipt)+'},location.origin);}</script>' : '';
  return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>抖音授权</title><h1>抖音授权</h1><p>'+message+'</p>'+script+'</html>',{headers:{
    'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; script-src 'nonce-"+nonce+"'"
  }});
}
async function handleDouyinCallback(request,env) {
  const url = new URL(request.url), state = url.searchParams.get('state'), code=url.searchParams.get('code');
  if(!dyConfigured(env) || !DOUYIN_UUID.test(state) || !code || code.length>2000 ||
     url.origin !== dyAppOrigin(env)) return dyAuthPage('授权未完成，请返回平台分发重新绑定。');
  try {
    await dySchema(env.DB);
    // One callback can exchange this code. Keep the in-flight row so disconnect and rebind can invalidate it.
    const claim=crypto.randomUUID(), now=Date.now();
    const row=await env.DB.prepare('UPDATE dy_oauth SET state=? WHERE state=? AND expires>? RETURNING workspace').bind(claim,state,now).first();
    if(!row) return dyAuthPage('二维码已失效，请返回平台分发重新绑定。');
    const data=await dyAPI('/oauth/access_token/',{method:'POST',body:new URLSearchParams({
      client_key:env.DOUYIN_CLIENT_KEY,client_secret:env.DOUYIN_CLIENT_SECRET,code,grant_type:'authorization_code'
    })});
    const grant=dyGrant(data,null,now), receipt=crypto.randomUUID();
    const result=await env.DB.prepare('UPDATE dy_oauth SET receipt=?,grant_cipher=?,grant_until=? WHERE workspace=? AND state=? AND expires>?')
      .bind(receipt,await dyCrypto(env,row.workspace,grant,true),dyRefreshUntil(grant),row.workspace,claim,Date.now()).run();
    if(!result.meta.changes) return dyAuthPage('授权已取消，请返回平台分发重新绑定。');
    return dyAuthPage('请返回刚才打开的「平台分发」查看绑定结果。',receipt);
  } catch {return dyAuthPage('授权未完成，请确认已向本网站授予抖音投稿权限，再返回平台分发重试。');}
}
async function dyReadLimited(request,limit) {
  const tooLarge=()=>Object.assign(Error(),{status:413});
  if (Number(request.headers.get('content-length'))>limit) throw tooLarge();
  if(!request.body) throw Error('missing body');
  const reader=request.body.getReader(),chunks=[];let size=0;
  for(;;) {
    const {done,value}=await reader.read();
    if(done) break;
    size+=value.byteLength;
    if(size>limit) {await reader.cancel();throw tooLarge();}
    chunks.push(value);
  }
  return new Response(new Blob(chunks),{headers:{'content-type':request.headers.get('content-type')||''}});
}
async function dyPublish(request,env,workspace) {
  const id=request.headers.get('x-idempotency-key')||'';
  if(!DOUYIN_UUID.test(id)) return dyError('缺少有效的投稿编号，请重新提交。',400);
  if(!request.headers.get('content-type')?.startsWith('multipart/form-data')) return dyError('请选择 MP4 视频。',415);
  const grant=await dyAccess(env,workspace);
  if(!grant) return dyError('请先在网站绑定抖音账号。',409);
  let form;
  try {form=await (await dyReadLimited(request,DOUYIN_LIMIT+16384)).formData();} catch(e){return dyError(e.status===413?'视频超过 12 MiB。':'视频表单无效。',e.status||400);}
  const video=form.get('video'), title=form.get('title'), description=form.get('description')||'', tags=form.get('tags')||'';
  if(typeof title!=='string'||!title.trim()||typeof description!=='string'||typeof tags!=='string') return dyError('请填写标题并检查文案。',400);
  const hashtags=Array.from(new Set(tags.split(/[\s#＃,，、]+/u).filter(Boolean)), t=>'#'+t);
  const text=[title.trim(),description.trim(),hashtags.join(' ')].filter(Boolean).join('\n');
  if([...text].length>1000) return dyError('标题、正文和话题合计最多 1000 字。',400);
  if(!(video instanceof Blob)||video.size<12||video.size>DOUYIN_LIMIT) return dyError('请选择 12 MiB 以内的 MP4 视频。',video?.size>DOUYIN_LIMIT?413:400);
  if(await video.slice(4,8).text()!=='ftyp') return dyError('文件内容无法识别为 MP4 视频。',415);
  const fingerprint=dyBase64(new Uint8Array(await crypto.subtle.digest('SHA-256',await video.arrayBuffer())))+'\n'+text;
  const db=env.DB, lookup=()=>db.prepare('SELECT * FROM dy_dispatch WHERE workspace=? AND id=?').bind(workspace,id).first();
  const claim=await db.prepare('INSERT OR IGNORE INTO dy_dispatch(workspace,id,fingerprint,title,status,created_at,message) VALUES(?,?,?,?,?,?,?)')
    .bind(workspace,id,fingerprint,title.trim(),'submitting',Date.now(),'正在提交至抖音。').run();
  if(!claim.meta.changes){
    const existing=await lookup();
    if(existing?.fingerprint!==fingerprint) return dyError('此投稿编号已用于不同内容，请刷新记录后再试。',409);
    return response({record:dyRecord(existing)});
  }
  let creating=false,itemId=null,status,message;
  try {
    const headers={'access-token':grant.access_token}, query='?open_id='+encodeURIComponent(grant.open_id);
    const multipart=new FormData();multipart.append('video',video,'video.mp4');
    const uploaded=await dyAPI('/api/douyin/v1/video/upload_video/'+query,{method:'POST',headers,body:multipart});
    if(!uploaded.video?.video_id) throw Error('missing uploaded ID');
    creating=true;
    const created=await dyAPI('/api/douyin/v1/video/create_video/'+query,{method:'POST',headers:{...headers,'content-type':'application/json'},
      body:JSON.stringify({video_id:uploaded.video.video_id,text})});
    if(!created.item_id) throw Error('missing item ID');
    itemId=String(created.item_id);status='submitted';message='抖音已接收，作品可见性以平台审核为准。';
  } catch(e) {
    // Transport and provider-side network/internal errors can follow a successful create.
    const ambiguousError=!e.platformCode || [2100004,28001005,28001006].includes(e.platformCode);
    status=creating&&ambiguousError?'unknown':'failed';
    message=status==='unknown'?'抖音提交结果待核对，请到创作者中心查看。':
      e.platformCode?'抖音返回错误 '+e.platformCode+'，请检查账号授权与投稿要求。':'视频上传失败，请重试。';
    if([10008,2190008,28001003,28001008].includes(e.platformCode)) {
      const row=await db.prepare('SELECT cipher FROM dy_grants WHERE workspace=?').bind(workspace).first();
      if(row && (await dyCrypto(env,workspace,row.cipher,false)).access_token===grant.access_token)
        await db.prepare('DELETE FROM dy_grants WHERE workspace=? AND cipher=?').bind(workspace,row.cipher).run();
    }
  }
  await db.prepare('UPDATE dy_dispatch SET status=?,message=?,item_id=? WHERE workspace=? AND id=?').bind(status,message,itemId,workspace,id).run();
  return response({record:dyRecord(await lookup())});
}
async function handleDouyin(request,env,workspace) {
  const url=new URL(request.url), route=url.pathname.slice(DOUYIN_PREFIX.length), configured=dyConfigured(env);
  const unavailable=()=>dyError('本站尚未开通抖音官方投稿权限。',503);
  try {
    if(!configured && route!=='/status' && route!=='/disconnect') return unavailable();
    await dySchema(env.DB);
    if(request.method==='GET' && route==='/status') {
      const grant=await env.DB.prepare('SELECT valid_until FROM dy_grants WHERE workspace=?').bind(workspace).first();
      const rows=await env.DB.prepare('SELECT id,title,status,item_id,created_at,message FROM dy_dispatch WHERE workspace=? ORDER BY created_at DESC LIMIT 50').bind(workspace).all();
      return response({configured,bound:!!(configured&&grant&&grant.valid_until>Date.now()),maxBytes:DOUYIN_LIMIT,records:rows.results.map(dyRecord)});
    }
    if(request.method!=='POST') return response({error:'METHOD_NOT_ALLOWED'},405);
    if(route==='/authorize') {
      const redirect=new URL(env.DOUYIN_REDIRECT_URI||DOUYIN_DEFAULT_CALLBACK);
      if(dyAppOrigin(env)!==url.origin) return dyError('授权回调域名与工作台不一致。',503);
      const state=crypto.randomUUID(),now=Date.now();
      await env.DB.batch([
        env.DB.prepare('DELETE FROM dy_oauth WHERE expires<?').bind(now),
        env.DB.prepare('INSERT OR REPLACE INTO dy_oauth(workspace,state,expires) VALUES(?,?,?)').bind(workspace,state,now+600000)
      ]);
      const auth=new URL('https://open.douyin.com/platform/oauth/connect/');
      auth.search=new URLSearchParams({client_key:env.DOUYIN_CLIENT_KEY,response_type:'code',scope:DOUYIN_SCOPE,redirect_uri:redirect.href,state});
      return response({url:auth.href});
    }
    if(route==='/confirm') {
      let receipt;
      try {receipt=(await (await dyReadLimited(request,300)).json()).receipt;}catch{return dyError('绑定校验码无效。',400);}
      if(!DOUYIN_UUID.test(receipt)) return dyError('绑定校验码无效。',400);
      const [insert]=await env.DB.batch([
        env.DB.prepare('INSERT INTO dy_grants(workspace,cipher,valid_until) SELECT workspace,grant_cipher,grant_until FROM dy_oauth WHERE workspace=? AND receipt=? AND expires>? AND grant_cipher IS NOT NULL ON CONFLICT(workspace) DO UPDATE SET cipher=excluded.cipher,valid_until=excluded.valid_until').bind(workspace,receipt,Date.now()),
        env.DB.prepare('DELETE FROM dy_oauth WHERE workspace=? AND receipt=?').bind(workspace,receipt)
      ]);
      return insert.meta.changes?response({bound:true}):dyError('绑定窗口已失效，请重新扫码。',409);
    }
    if(route==='/disconnect') {
      await env.DB.batch(['DELETE FROM dy_grants WHERE workspace=?','DELETE FROM dy_oauth WHERE workspace=?'].map(sql=>env.DB.prepare(sql).bind(workspace)));
      return response({bound:false});
    }
    if(route==='/publish') return await dyPublish(request,env,workspace);
    return response({error:'NOT_FOUND'},404);
  } catch {return dyError('抖音服务暂时不可用，请刷新发布记录确认状态。',503);}
}

async function serveAssistant(request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin && !['https://suishouji.wang', 'https://app.suishouji.wang', 'https://admin.suishouji.wang', 'https://work.suishouji.wang'].includes(origin)) return new Response('Forbidden',{status:403});
  if (request.method !== 'POST') return new Response(null,{status:405,headers:{Allow:'POST'}});
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return new Response(null,{status:415});
  const version = request.headers.get('MCP-Protocol-Version');
  if (version && !['2025-11-25','2025-06-18','2025-03-26','2024-11-05'].includes(version)) return new Response('Unsupported protocol version',{status:400});
  const reader = request.body?.getReader();
  let bytes = 0, input = '';
  const decoder = new TextDecoder();
  if (reader) {
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 65536) { await reader.cancel(); return new Response(null,{status:413}); }
      input += decoder.decode(value,{stream:true});
    }
    input += decoder.decode();
  }
  let message;
  try { message = JSON.parse(input); }
  catch { return Response.json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},{status:400}); }
  const reply = respondAssistant(message);
  return reply ? Response.json(reply,{headers:{'cache-control':'no-store'}}) : new Response(null,{status:202});
}

async function serveHandoffMcp(request) {
  const url = new URL(request.url);
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, mcp-protocol-version',
    'cache-control': 'no-store',
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method === 'GET') {
    return Response.json(
      {
        ok: true,
        name: HANDOFF_BUNDLE?.name || 'computer-handoff',
        title: HANDOFF_BUNDLE?.displayName || '电脑交接 MCP',
        version: HANDOFF_BUNDLE?.version || '1.0.0',
        updatedAt: HANDOFF_BUNDLE?.updatedAt || '',
        concurrencyLimit: HANDOFF_BUNDLE?.meta?.concurrencyLimit || 3,
        feishuDocUrl: HANDOFF_BUNDLE?.meta?.feishuDocUrl || '',
        endpoint: url.origin + '/mcp/handoff',
        stdioDownload: url.origin + '/computer-handoff-mcp.mjs',
        guide: url.origin + '/docs/computer-handoff-mcp.md',
        modules: (HANDOFF_BUNDLE?.modules || []).map(m => ({ id: m.id, title: m.title, category: m.category, chars: m.chars })),
        tools: ['handoff_get_overview', 'handoff_list_modules', 'handoff_read_module', 'handoff_search_rules'],
      },
      { headers: cors },
    );
  }
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...cors, Allow: 'GET, POST, OPTIONS' } });
  const ctype = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (ctype && ctype !== 'application/json') return new Response(null, { status: 415, headers: cors });
  const version = request.headers.get('MCP-Protocol-Version');
  if (version && !['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'].includes(version)) {
    return new Response('Unsupported protocol version', { status: 400, headers: cors });
  }
  const reader = request.body?.getReader();
  let bytes = 0, input = '';
  const decoder = new TextDecoder();
  if (reader) {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 65536) {
        await reader.cancel();
        return new Response(null, { status: 413, headers: cors });
      }
      input += decoder.decode(value, { stream: true });
    }
    input += decoder.decode();
  }
  let message;
  try {
    message = JSON.parse(input);
  } catch {
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400, headers: cors });
  }
  if (Array.isArray(message)) {
    const replies = message.map(item => respondHandoff(item)).filter(Boolean);
    return replies.length ? Response.json(replies, { headers: cors }) : new Response(null, { status: 202, headers: cors });
  }
  const reply = respondHandoff(message);
  return reply ? Response.json(reply, { headers: cors }) : new Response(null, { status: 202, headers: cors });
}

const MEDIA_PREFIX = '/api/media';
const MEDIA_CHUNK_SIZE = 307200;
const MEDIA_MAX_BYTES = 100 * 1024 * 1024;
const MEDIA_MAX_CHUNK_B64 = 600000;
const MEDIA_STATUSES = new Set(['待审片', '审核通过', '已通过', '需修改', '已排期', '已发布', '已淘汰']);
const MEDIA_MIME_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'image/png', 'image/jpeg', 'image/webp']);
const MEDIA_ID_RE = /^[a-z0-9_-]{3,80}$/i;
const MEDIA_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MEDIA_D1_LIMIT_BYTES = 500 * 1024 * 1024;
const MEDIA_GDRIVE_LIMIT_BYTES = 20 * 1024 * 1024 * 1024 * 1024;
const MEDIA_STORAGE_PROVIDERS = new Set(['d1', 'gdrive', 'r2']);
const mediaReadyDatabases = new WeakSet();

function mediaFormatBeijingDate(input) {
  let ms = Date.now();
  if (input) {
    const raw = String(input).trim();
    const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw) ? raw.replace(' ', 'T') + 'Z' : raw;
    const parsed = Date.parse(iso);
    if (Number.isFinite(parsed)) ms = parsed;
  }
  return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function mediaDeriveWorkDate(workDate, id, createdAt) {
  if (typeof workDate === 'string' && MEDIA_DATE_RE.test(workDate.trim())) {
    return workDate.trim();
  }
  const idMatch = typeof id === 'string' ? /(?:^|-)(\d{4})(\d{2})(\d{2})(?:-|$)/.exec(id) : null;
  if (idMatch) {
    return `${idMatch[1]}-${idMatch[2]}-${idMatch[3]}`;
  }
  return mediaFormatBeijingDate(createdAt);
}

function mediaNormalizeRequester(rawRequester, context = {}) {
  const explicit = typeof rawRequester === 'string' ? rawRequester.trim() : '';
  const sender = typeof context?.sender === 'string' ? context.sender.trim() : '';
  const feishuSender = typeof context?.feishuOrigin?.sender === 'string' ? context.feishuOrigin.sender.trim() : '';
  const direct = explicit || sender || feishuSender;
  if (direct) {
    if (/\bruby\b/i.test(direct)) return 'ruby';
    if (/(?:^|[^a-z0-9])pp(?:$|[^a-z0-9])/i.test(direct)) return 'pp';
    return 'xisha';
  }
  const haystack = [context?.groupName, context?.title, context?.notes, context?.id].filter(Boolean).join(' ');
  if (/团队派单\s*[·:：]\s*ruby|\bruby\b/i.test(haystack)) return 'ruby';
  if (/团队派单\s*[·:：]\s*pp|(?:^|[^a-z0-9])pp(?:$|[^a-z0-9])/i.test(haystack)) return 'pp';
  return 'xisha';
}

function mediaParseDurationSeconds(durationText, specText) {
  const d = String(durationText || '').trim();
  if (d) {
    const parts = d.split(':').map(Number);
    if (parts.length === 2 && parts.every(Number.isFinite)) return parts[0] * 60 + parts[1];
    if (parts.length === 3 && parts.every(Number.isFinite)) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    const m = /([\d.]+)\s*s/i.exec(d);
    if (m) return Number(m[1]) || 0;
  }
  const s = /([\d.]+)\s*s\b/i.exec(String(specText || ''));
  return s ? (Number(s[1]) || 0) : 0;
}

function mediaEstimateCredits(video = {}) {
  const rawActual = video.actualCredits ?? video.actual_credits;
  const rawNote = typeof (video.estimatedCreditsNote ?? video.estimated_credits_note) === 'string'
    ? String(video.estimatedCreditsNote ?? video.estimated_credits_note).trim()
    : '';
  if (rawActual !== undefined && rawActual !== null && rawActual !== '' && Number.isFinite(Number(rawActual)) && Number(rawActual) >= 0) {
    const val = Math.round(Number(rawActual));
    return {
      actualCredits: val,
      estimatedCredits: val,
      creditsSource: 'actual',
      estimatedCreditsNote: rawNote || (val === 0 ? 'Google One 实耗 0 积分（代码动效/套餐内）' : `Google One 实耗 ${val} 积分`)
    };
  }
  const raw = video.estimatedCredits ?? video.estimated_credits;
  if (raw !== undefined && raw !== null && raw !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 0) {
    const val = Math.round(Number(raw));
    const creditsSource = video.creditsSource === 'actual' || video.credits_source === 'actual' ? 'actual' : 'estimated';
    return {
      actualCredits: creditsSource === 'actual' ? val : null,
      estimatedCredits: val,
      creditsSource,
      estimatedCreditsNote: rawNote || (val === 0 ? '0 Flow 积分（Ultra 套餐 · TTS约¥0.30）' : `约 ${val} Flow 积分`)
    };
  }
  const text = [video.groupName ?? video.group_name, video.title, video.specText ?? video.spec_text].filter(Boolean).join(' ');
  if (/google\s*flow\s*3d资产|\+\s*google\s*flow\s*3d/i.test(text) || video.id === 'vid-20261208-62') {
    return { actualCredits: null, estimatedCredits: 10, creditsSource: 'estimated', estimatedCreditsNote: '约 10 Flow 积分（1个 Flow 3D 镜头 + Remotion）' };
  }
  if (/\bveo\s*3\.?1\b|google\s*flow|flow\s*1:1|猫狗bd|ai太极|ai漫剧与拟人动画|ai视频与短剧特效|ai绘画与视觉设计/i.test(text)) {
    const durSec = mediaParseDurationSeconds(video.durationText ?? video.duration_text, video.specText ?? video.spec_text);
    const shots = Math.max(2, Math.min(20, Math.round((durSec || 16) / 8)));
    const credits = shots * 10;
    return { actualCredits: null, estimatedCredits: credits, creditsSource: 'estimated', estimatedCreditsNote: `约 ${credits} Flow 积分（${shots}镜 × 10分）` };
  }
  return { actualCredits: null, estimatedCredits: 0, creditsSource: 'estimated', estimatedCreditsNote: '0 Flow 积分（Ultra 套餐 · TTS约¥0.30）' };
}

function mediaFormatProductionTime(video = {}) {
  const explicit = typeof (video.productionTime ?? video.production_time) === 'string'
    ? String(video.productionTime ?? video.production_time).trim()
    : '';
  if (explicit) {
    const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(explicit);
    if (m && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(explicit)) return `${m[1]} ${m[2]}`;
    const parsedExplicit = Date.parse(explicit);
    if (Number.isFinite(parsedExplicit)) {
      return new Date(parsedExplicit + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
    }
    return explicit.slice(0, 32);
  }
  const raw = String(video.createdAt ?? video.created_at ?? video.updatedAt ?? video.updated_at ?? '').trim();
  if (raw) {
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(raw)) {
      const normalized = raw.length === 16 ? raw + ':00' : raw;
      const utcMs = Date.parse(normalized.replace(' ', 'T') + 'Z');
      const rawUpdated = String(video.updatedAt ?? video.updated_at ?? '').trim();
      const updatedIso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(rawUpdated)
        ? (rawUpdated.length === 16 ? rawUpdated + ':00' : rawUpdated).replace(' ', 'T') + 'Z'
        : rawUpdated;
      const updatedMs = rawUpdated ? Date.parse(updatedIso) : NaN;
      if (Number.isFinite(utcMs)) {
        // Legacy writers occasionally stored Beijing local time without timezone; detect if UTC interpretation exceeds updatedAt by >1h or is in the future.
        if (utcMs > Date.now() + 300_000 || (Number.isFinite(updatedMs) && utcMs > updatedMs + 3600_000)) {
          return raw.slice(0, 16);
        }
        return new Date(utcMs + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
      }
    }
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) {
      return new Date(parsed + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
    }
  }
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
}

async function mediaSchema(db) {
  if (mediaReadyDatabases.has(db)) return;
  await db.batch([
    'CREATE TABLE IF NOT EXISTS media_files(id TEXT PRIMARY KEY,mime_type TEXT NOT NULL,filename TEXT NOT NULL,size_bytes INTEGER NOT NULL,chunk_size INTEGER NOT NULL,chunk_count INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)',
    'CREATE TABLE IF NOT EXISTS media_chunks(file_id TEXT NOT NULL,chunk_index INTEGER NOT NULL,data_b64 TEXT NOT NULL,PRIMARY KEY(file_id,chunk_index))',
    'CREATE TABLE IF NOT EXISTS media_videos(id TEXT PRIMARY KEY,title TEXT NOT NULL,group_name TEXT NOT NULL DEFAULT \'成片\',status TEXT NOT NULL DEFAULT \'待审片\',video_file_id TEXT NOT NULL,cover_file_id TEXT NOT NULL DEFAULT \'\',duration_text TEXT NOT NULL DEFAULT \'\',spec_text TEXT NOT NULL DEFAULT \'\',douyin_title TEXT NOT NULL DEFAULT \'\',douyin_body TEXT NOT NULL DEFAULT \'\',douyin_tags TEXT NOT NULL DEFAULT \'\',xhs_title TEXT NOT NULL DEFAULT \'\',xhs_body TEXT NOT NULL DEFAULT \'\',xhs_tags TEXT NOT NULL DEFAULT \'\',notes TEXT NOT NULL DEFAULT \'\',source_path TEXT NOT NULL DEFAULT \'\',work_date TEXT NOT NULL DEFAULT \'\',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)',
    'CREATE INDEX IF NOT EXISTS media_videos_recent ON media_videos(created_at DESC,id ASC)'
  ].map(sql => db.prepare(sql)));
  const cols = await db.prepare('PRAGMA table_info(media_videos)').all();
  const colNames = new Set((cols.results || []).map(c => c.name));
  const migrations = [
    ['work_date', "ALTER TABLE media_videos ADD COLUMN work_date TEXT NOT NULL DEFAULT ''"],
    ['storage_provider', "ALTER TABLE media_videos ADD COLUMN storage_provider TEXT NOT NULL DEFAULT 'd1'"],
    ['external_video_url', "ALTER TABLE media_videos ADD COLUMN external_video_url TEXT NOT NULL DEFAULT ''"],
    ['external_cover_url', "ALTER TABLE media_videos ADD COLUMN external_cover_url TEXT NOT NULL DEFAULT ''"],
    ['external_download_url', "ALTER TABLE media_videos ADD COLUMN external_download_url TEXT NOT NULL DEFAULT ''"],
    ['file_size_bytes', 'ALTER TABLE media_videos ADD COLUMN file_size_bytes INTEGER NOT NULL DEFAULT 0'],
    ['bgm_track_json', "ALTER TABLE media_videos ADD COLUMN bgm_track_json TEXT NOT NULL DEFAULT ''"],
    ['voice_track_json', "ALTER TABLE media_videos ADD COLUMN voice_track_json TEXT NOT NULL DEFAULT ''"],
    ['featured', 'ALTER TABLE media_videos ADD COLUMN featured INTEGER NOT NULL DEFAULT 0'],
    ['priority_label', "ALTER TABLE media_videos ADD COLUMN priority_label TEXT NOT NULL DEFAULT ''"],
    ['requester', "ALTER TABLE media_videos ADD COLUMN requester TEXT NOT NULL DEFAULT ''"],
    ['estimated_credits', 'ALTER TABLE media_videos ADD COLUMN estimated_credits INTEGER'],
    ['estimated_credits_note', "ALTER TABLE media_videos ADD COLUMN estimated_credits_note TEXT NOT NULL DEFAULT ''"],
    ['actual_credits', 'ALTER TABLE media_videos ADD COLUMN actual_credits INTEGER'],
    ['credits_source', "ALTER TABLE media_videos ADD COLUMN credits_source TEXT NOT NULL DEFAULT ''"],
    ['production_time', "ALTER TABLE media_videos ADD COLUMN production_time TEXT NOT NULL DEFAULT ''"],
    ['review_feedback', "ALTER TABLE media_videos ADD COLUMN review_feedback TEXT NOT NULL DEFAULT ''"],
    ['approved_by', "ALTER TABLE media_videos ADD COLUMN approved_by TEXT NOT NULL DEFAULT ''"],
    ['approved_at', "ALTER TABLE media_videos ADD COLUMN approved_at TEXT NOT NULL DEFAULT ''"],
    ['publish_platform', "ALTER TABLE media_videos ADD COLUMN publish_platform TEXT NOT NULL DEFAULT ''"],
    ['publish_schedule_at', "ALTER TABLE media_videos ADD COLUMN publish_schedule_at TEXT NOT NULL DEFAULT ''"],
    ['publish_account', "ALTER TABLE media_videos ADD COLUMN publish_account TEXT NOT NULL DEFAULT ''"],
    ['published_url', "ALTER TABLE media_videos ADD COLUMN published_url TEXT NOT NULL DEFAULT ''"],
    ['published_at', "ALTER TABLE media_videos ADD COLUMN published_at TEXT NOT NULL DEFAULT ''"],
    ['qa_summary', "ALTER TABLE media_videos ADD COLUMN qa_summary TEXT NOT NULL DEFAULT ''"]
  ];
  for (const [name, sql] of migrations) {
    if (!colNames.has(name)) {
      await db.prepare(sql).run();
    }
  }
  await db.prepare('CREATE INDEX IF NOT EXISTS media_videos_work_date ON media_videos(work_date DESC, created_at DESC, id ASC)').run();
  mediaReadyDatabases.add(db);
}

function mediaDecodeB64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function mediaExtractDriveId(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = /\/file\/d\/([a-zA-Z0-9_-]{15,})|[?&]id=([a-zA-Z0-9_-]{15,})|\/gdrive-(?:stream|thumb)\/([a-zA-Z0-9_-]{15,})/.exec(s);
  return m ? (m[1] || m[2] || m[3] || '') : '';
}

function mediaFormatVideo(row) {
  if (!row) return null;
  const storageProvider = row.storage_provider || 'd1';
  const videoFileId = row.video_file_id || '';
  const coverFileId = row.cover_file_id || '';
  const videoUrl = row.external_video_url || (videoFileId ? MEDIA_PREFIX + '/file/' + encodeURIComponent(videoFileId) : '');
  const videoDriveId = mediaExtractDriveId(videoUrl);
  const coverUrl = row.external_cover_url
    || (coverFileId ? MEDIA_PREFIX + '/file/' + encodeURIComponent(coverFileId) : '')
    || (videoDriveId ? MEDIA_PREFIX + '/gdrive-thumb/' + encodeURIComponent(videoDriveId) : '');
  const downloadUrl = row.external_download_url || (videoFileId ? MEDIA_PREFIX + '/file/' + encodeURIComponent(videoFileId) : videoUrl);
  const creditInfo = mediaEstimateCredits(row);
  return {
    id: row.id,
    title: row.title,
    groupName: row.group_name,
    status: row.status,
    storageProvider,
    workDate: mediaDeriveWorkDate(row.work_date, row.id, row.created_at),
    videoSizeBytes: Number(row.file_size_bytes || row.video_size_bytes || 0),
    videoFileId,
    coverFileId,
    videoUrl,
    coverUrl,
    downloadUrl,
    durationText: row.duration_text || '',
    specText: row.spec_text || '',
    douyinTitle: row.douyin_title || '',
    douyinBody: row.douyin_body || '',
    douyinTags: row.douyin_tags || '',
    xhsTitle: row.xhs_title || '',
    xhsBody: row.xhs_body || '',
    xhsTags: row.xhs_tags || '',
    notes: row.notes || '',
    sourcePath: row.source_path || '',
    bgmTrack: (() => { try { return row.bgm_track_json ? canvasSanitizeBgmTrack(JSON.parse(row.bgm_track_json)) : null; } catch { return null; } })(),
    voiceTrack: (() => { try { return row.voice_track_json ? canvasSanitizeVoiceTrack(JSON.parse(row.voice_track_json)) : null; } catch { return null; } })(),
    featured: Boolean(Number(row.featured || 0)),
    priorityLabel: row.priority_label || '',
    requester: mediaNormalizeRequester(row.requester, row),
    actualCredits: creditInfo.actualCredits,
    creditsSource: creditInfo.creditsSource,
    estimatedCredits: creditInfo.estimatedCredits,
    estimatedCreditsNote: creditInfo.estimatedCreditsNote,
    productionTime: mediaFormatProductionTime(row),
    reviewFeedback: row.review_feedback || '',
    approvedBy: row.approved_by || '',
    approvedAt: row.approved_at || '',
    publishPlatform: row.publish_platform || '',
    publishScheduleAt: row.publish_schedule_at || '',
    publishAccount: row.publish_account || '',
    publishedUrl: row.published_url || '',
    publishedAt: row.published_at || '',
    qaSummary: row.qa_summary || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mediaAuthorizeWrite(request, url) {
  const workspace = request.headers.get('x-workspace-id') || '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspace)) {
    return response({ error: 'UNAUTHORIZED', message: '当前浏览器工作区未初始化' }, 401);
  }
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin && origin !== 'https://suishouji.wang' && origin !== 'https://app.suishouji.wang' && origin !== 'https://admin.suishouji.wang' && origin !== 'https://work.suishouji.wang' && origin !== DOUYIN_WORKER_ORIGIN) {
    return response({ error: 'UNAUTHORIZED', message: '请求来源不匹配' }, 401);
  }
  return null;
}

async function mediaReadChunks(db, fileId, fromChunk, toChunk) {
  const map = new Map();
  for (let idx = fromChunk; idx <= toChunk; idx += 2) {
    const end = Math.min(toChunk, idx + 1);
    const rows = await db.prepare('SELECT chunk_index,data_b64 FROM media_chunks WHERE file_id=? AND chunk_index>=? AND chunk_index<=? ORDER BY chunk_index ASC')
      .bind(fileId, idx, end).all();
    for (const r of rows.results || []) map.set(r.chunk_index, r.data_b64);
  }
  return map;
}

async function handleMediaFile(request, env, fileId) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  if (!MEDIA_ID_RE.test(fileId)) return new Response('Not found', { status: 404 });
  const file = await env.DB.prepare('SELECT id,mime_type,filename,size_bytes,chunk_size,chunk_count FROM media_files WHERE id=?').bind(fileId).first();
  if (!file) return new Response('Not found', { status: 404 });

  const size = Number(file.size_bytes);
  const headers = new Headers({
    'content-type': file.mime_type,
    'accept-ranges': 'bytes',
    'cache-control': 'public, max-age=86400',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer'
  });

  if (request.method === 'HEAD') {
    headers.set('content-length', String(size));
    return new Response(null, { status: 200, headers });
  }

  const range = request.headers.get('range');
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match || (!match[1] && !match[2])) {
      headers.set('content-range', `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const rawEnd = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(rawEnd) || start < 0 || start >= size || start > rawEnd) {
      headers.set('content-range', `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    const chunkSize = Number(file.chunk_size);
    const windowEnd = Math.min(rawEnd, start + 4 * chunkSize - 1);
    const firstChunk = Math.floor(start / chunkSize);
    const lastChunk = Math.floor(windowEnd / chunkSize);
    const map = await mediaReadChunks(env.DB, file.id, firstChunk, lastChunk);
    const totalLen = windowEnd - start + 1;
    const out = new Uint8Array(totalLen);
    let offset = 0;
    for (let idx = firstChunk; idx <= lastChunk; idx++) {
      const b64 = map.get(idx);
      if (typeof b64 !== 'string') return new Response('Corrupt media chunk', { status: 500 });
      const chunkBytes = mediaDecodeB64(b64);
      const chunkStartByte = idx * chunkSize;
      const sliceStart = Math.max(0, start - chunkStartByte);
      const sliceEnd = Math.min(chunkBytes.length, windowEnd - chunkStartByte + 1);
      if (sliceEnd > sliceStart) {
        out.set(chunkBytes.subarray(sliceStart, sliceEnd), offset);
        offset += sliceEnd - sliceStart;
      }
    }
    headers.set('content-range', `bytes ${start}-${windowEnd}/${size}`);
    headers.set('content-length', String(totalLen));
    return new Response(out, { status: 206, headers });
  }

  headers.set('content-length', String(size));
  let nextIdx = 0;
  const chunkCount = Number(file.chunk_count);
  const stream = new ReadableStream({
    async pull(controller) {
      if (nextIdx >= chunkCount) { controller.close(); return; }
      const endIdx = Math.min(chunkCount - 1, nextIdx + 1);
      const rows = await env.DB.prepare('SELECT chunk_index,data_b64 FROM media_chunks WHERE file_id=? AND chunk_index>=? AND chunk_index<=? ORDER BY chunk_index ASC')
        .bind(file.id, nextIdx, endIdx).all();
      const map = new Map((rows.results || []).map(r => [r.chunk_index, r.data_b64]));
      for (let i = nextIdx; i <= endIdx; i++) {
        const b64 = map.get(i);
        if (typeof b64 !== 'string') { controller.error(new Error('Missing chunk ' + i)); return; }
        controller.enqueue(mediaDecodeB64(b64));
      }
      nextIdx = endIdx + 1;
    }
  });
  return new Response(stream, { status: 200, headers });
}

async function mediaCleanupFileIfUnused(db, fileId) {
  if (!fileId) return;
  const ref = await db.prepare('SELECT id FROM media_videos WHERE video_file_id=? OR cover_file_id=? LIMIT 1').bind(fileId, fileId).first();
  if (ref) return;
  await db.batch([
    db.prepare('DELETE FROM media_chunks WHERE file_id=?').bind(fileId),
    db.prepare('DELETE FROM media_files WHERE id=?').bind(fileId)
  ]);
}

const GDRIVE_ID_RE = /^[A-Za-z0-9_-]{15,80}$/;

async function handleGdriveStream(request, driveId, env = null, ctx = null) {
  /* === VIDEO_PLAYBACK_ACCEL_V209 === */
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  if (!GDRIVE_ID_RE.test(driveId)) {
    return new Response('Invalid Drive ID', { status: 400 });
  }
  const BLOCK_SIZE = 4 * 1024 * 1024;
  const SMALL_PROBE_BYTES = 256 * 1024;
  const url = new URL(request.url);
  const isDownload = url.searchParams.get('download') === '1' || url.searchParams.get('dl') === '1';
  const downloadFilename = url.searchParams.get('filename') || '';
  const edgeCache = env?.EDGE_CACHE || (typeof caches !== 'undefined' && caches?.default ? caches.default : null);

  const normalizeMime = (rawCt) => {
    const c = String(rawCt || '').toLowerCase().split(';')[0].trim();
    return (!c || c === 'application/binary' || c === 'application/octet-stream') ? 'video/mp4' : c;
  };
  const makeEtag = (tot, upEtag) => (upEtag && String(upEtag).trim()) ? String(upEtag).trim() : `W/"gdrive-${driveId}-${tot || 0}"`;
  const parseCR = (raw) => {
    const m = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(String(raw || '').trim());
    return m ? { start: Number(m[1]), end: Number(m[2]), total: m[3] === '*' ? 0 : Number(m[3]) } : null;
  };
  const parseRng = (raw) => {
    if (!raw || typeof raw !== 'string') return null;
    const t = raw.trim();
    if (!/^bytes=/i.test(t)) return null;
    const sp = t.slice(6).trim();
    if (!sp || sp.includes(',')) return { multi: true };
    const om = /^(\d+)-$/.exec(sp);
    if (om) return { start: Number(om[1]), end: null, open: true };
    const cm = /^(\d+)-(\d+)$/.exec(sp);
    if (cm) {
      const s = Number(cm[1]), e = Number(cm[2]);
      return e < s ? { invalid: true } : { start: s, end: e, open: false };
    }
    const sm = /^-(\d+)$/.exec(sp);
    if (sm) return { suffix: true };
    return { invalid: true };
  };
  const buildDisp = (rawName) => {
    const clean = String(rawName || '').replace(/[\r\n"\\]/g, '').replace(/[\/:*?<>|]+/g, '_').trim() || `${driveId}.mp4`;
    const fname = /\.[a-z0-9]{2,5}$/i.test(clean) ? clean : `${clean}.mp4`;
    const ascii = fname.replace(/[^\x20-\x7e]/g, '_').replace(/_{2,}/g, '_') || `${driveId}.mp4`;
    return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fname)}`;
  };
  const scheduleBg = (p) => {
    const safe = Promise.resolve(p).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(safe);
  };
  const blockKey = (bIdx) => new Request(`https://suishouji.wang/__ssj_gdrive_block/v2/${encodeURIComponent(driveId)}/b${bIdx}?bs=${BLOCK_SIZE}`, { method: 'GET' });
  const metaKey = () => new Request(`https://suishouji.wang/__ssj_gdrive_meta/v2/${encodeURIComponent(driveId)}`, { method: 'GET' });

  const fetchDrive = async (method, rangeVal) => {
    const target = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`;
    const reqHeaders = new Headers({ 'user-agent': 'Mozilla/5.0' });
    if (rangeVal) reqHeaders.set('range', rangeVal);
    let upstream = null;
    try {
      upstream = await fetch(target, { method, headers: reqHeaders, redirect: 'follow' });
    } catch {
      upstream = null;
    }
    let ct = (upstream?.headers?.get('content-type') || '').toLowerCase();
    if (!upstream || (upstream.status !== 200 && upstream.status !== 206 && upstream.status !== 416) || ct.startsWith('text/html')) {
      const credCfg = env ? resolveDriveCredentialConfig(env) : null;
      if (credCfg?.configured) {
        try {
          const fetcher = typeof env?.DRIVE_FETCH === 'function' ? env.DRIVE_FETCH : fetch;
          const accessToken = await getRunnerDriveAccessToken(env, credCfg, fetcher);
          const oauthHeaders = new Headers({ Authorization: `Bearer ${accessToken}` });
          if (rangeVal) oauthHeaders.set('range', rangeVal);
          const oauthRes = await fetcher(
            `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveId)}?alt=media&supportsAllDrives=true`,
            { method, headers: oauthHeaders, redirect: 'follow' }
          );
          const oauthCt = (oauthRes?.headers?.get('content-type') || '').toLowerCase();
          if (oauthRes && (oauthRes.status === 200 || oauthRes.status === 206 || oauthRes.status === 416) && !oauthCt.startsWith('text/html')) {
            upstream = oauthRes;
          }
        } catch { /* fall through */ }
      }
    }
    return upstream;
  };

  const readMeta = async () => {
    if (!edgeCache) return null;
    try {
      const hit = await edgeCache.match(metaKey());
      return hit ? await hit.json() : null;
    } catch { return null; }
  };
  const writeMeta = async (meta) => {
    if (!edgeCache || !meta?.totalBytes) return;
    try {
      await edgeCache.put(metaKey(), new Response(JSON.stringify(meta), {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=86400' }
      }));
    } catch {}
  };
  const warmBlock = async (bIdx, knownTotal) => {
    if (!edgeCache || bIdx < 0) return;
    const bStart = bIdx * BLOCK_SIZE;
    if (knownTotal > 0 && bStart >= knownTotal) return;
    const k = blockKey(bIdx);
    try { if (await edgeCache.match(k)) return; } catch {}
    const bEnd = knownTotal > 0 ? Math.min(knownTotal - 1, bStart + BLOCK_SIZE - 1) : (bStart + BLOCK_SIZE - 1);
    const up = await fetchDrive('GET', `bytes=${bStart}-${bEnd}`);
    const uct = (up?.headers?.get('content-type') || '').toLowerCase();
    if (!up || (up.status !== 200 && up.status !== 206) || uct.startsWith('text/html')) return;
    const cr = parseCR(up.headers.get('content-range'));
    const totalBytes = cr?.total || knownTotal || Number(up.headers.get('content-length') || 0) || 0;
    const aStart = cr ? cr.start : bStart;
    const aEnd = cr ? cr.end : Math.min(bEnd, totalBytes > 0 ? totalBytes - 1 : bEnd);
    const aLen = aEnd - aStart + 1;
    if (aStart !== bStart || aLen <= 0 || aLen > BLOCK_SIZE) {
      try { await up.body?.cancel?.(); } catch {}
      return;
    }
    const ct = normalizeMime(uct);
    const etag = makeEtag(totalBytes, up.headers.get('etag'));
    try {
      await edgeCache.put(k, new Response(up.body, {
        status: 200,
        headers: {
          'content-type': ct,
          'content-length': String(aLen),
          'cache-control': 'public, max-age=604800, immutable',
          'etag': etag,
          'x-ssj-total-bytes': String(totalBytes),
          'x-ssj-block-start': String(aStart),
          'x-ssj-block-end': String(aEnd)
        }
      }));
    } catch {}
    if (totalBytes > 0) await writeMeta({ totalBytes, contentType: ct, etag });
  };

  const mkHeaders = ({ ct, length, start, end, totalBytes, etag, cacheState, lastModified = '' }) => {
    const h = new Headers({
      'content-type': ct || 'video/mp4',
      'accept-ranges': 'bytes',
      'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
      'etag': etag || makeEtag(totalBytes, ''),
      'x-ssj-edge-cache': cacheState || 'MISS',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'Content-Range, Content-Length, Accept-Ranges, ETag, X-SSJ-Edge-Cache'
    });
    if (Number.isFinite(length) && length >= 0) h.set('content-length', String(length));
    if (Number.isFinite(start) && Number.isFinite(end) && totalBytes > 0) {
      h.set('content-range', `bytes ${start}-${end}/${totalBytes}`);
    }
    if (lastModified) h.set('last-modified', lastModified);
    if (isDownload) h.set('content-disposition', buildDisp(downloadFilename));
    return h;
  };

  if (isDownload) {
    const rawRange = request.headers.get('range') || '';
    const up = await fetchDrive(request.method, rawRange);
    const uct = (up?.headers?.get('content-type') || '').toLowerCase();
    if (!up) return response({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }, 502);
    if ((up.status !== 200 && up.status !== 206) || uct.startsWith('text/html')) {
      return response({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }, 502);
    }
    const cr = parseCR(up.headers.get('content-range'));
    const cl = Number(up.headers.get('content-length') || 0);
    const totalBytes = cr?.total || cl || 0;
    const h = mkHeaders({
      ct: normalizeMime(uct),
      length: cl || (cr ? (cr.end - cr.start + 1) : undefined),
      start: cr ? cr.start : undefined,
      end: cr ? cr.end : undefined,
      totalBytes,
      etag: makeEtag(totalBytes, up.headers.get('etag')),
      cacheState: 'BYPASS-DOWNLOAD',
      lastModified: up.headers.get('last-modified') || ''
    });
    return new Response(request.method === 'HEAD' ? null : up.body, { status: up.status, headers: h });
  }

  if (request.method === 'HEAD') {
    const cachedMeta = await readMeta();
    if (cachedMeta?.totalBytes) {
      return new Response(null, {
        status: 200,
        headers: mkHeaders({
          ct: cachedMeta.contentType || 'video/mp4',
          length: cachedMeta.totalBytes,
          totalBytes: cachedMeta.totalBytes,
          etag: cachedMeta.etag,
          cacheState: 'HIT-META'
        })
      });
    }
    const probe = await fetchDrive('GET', 'bytes=0-0');
    const pct = (probe?.headers?.get('content-type') || '').toLowerCase();
    if (!probe) return response({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }, 502);
    if ((probe.status !== 200 && probe.status !== 206) || pct.startsWith('text/html')) {
      return response({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }, 502);
    }
    try { await probe.body?.cancel?.(); } catch {}
    const cr = parseCR(probe.headers.get('content-range'));
    const totalBytes = cr?.total || Number(probe.headers.get('content-length') || 0) || 0;
    const ct = normalizeMime(pct);
    const etag = makeEtag(totalBytes, probe.headers.get('etag'));
    if (totalBytes > 0) scheduleBg(writeMeta({ totalBytes, contentType: ct, etag }));
    return new Response(null, {
      status: 200,
      headers: mkHeaders({ ct, length: totalBytes || undefined, totalBytes, etag, cacheState: 'MISS-META' })
    });
  }

  const rawRange = request.headers.get('range');
  const rng = parseRng(rawRange);
  if (!rng || rng.multi || rng.suffix || rng.invalid) {
    if (rng?.invalid) return new Response('Invalid Range', { status: 416 });
    const up = await fetchDrive('GET', rawRange || '');
    const uct = (up?.headers?.get('content-type') || '').toLowerCase();
    if (!up) return response({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }, 502);
    if ((up.status !== 200 && up.status !== 206) || uct.startsWith('text/html')) {
      return response({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }, 502);
    }
    const cr = parseCR(up.headers.get('content-range'));
    const cl = Number(up.headers.get('content-length') || 0);
    const totalBytes = cr?.total || cl || 0;
    return new Response(up.body, {
      status: up.status,
      headers: mkHeaders({
        ct: normalizeMime(uct),
        length: cl || undefined,
        start: cr ? cr.start : undefined,
        end: cr ? cr.end : undefined,
        totalBytes,
        etag: makeEtag(totalBytes, up.headers.get('etag')),
        cacheState: 'BYPASS',
        lastModified: up.headers.get('last-modified') || ''
      })
    });
  }

  const cachedMeta = await readMeta();
  const knownTotal = Number(cachedMeta?.totalBytes || 0);
  if (knownTotal > 0 && rng.start >= knownTotal) {
    return new Response(null, { status: 416, headers: { 'content-range': `bytes */${knownTotal}`, 'accept-ranges': 'bytes' } });
  }
  const blockIdx = Math.floor(rng.start / BLOCK_SIZE);
  const blockStart = blockIdx * BLOCK_SIZE;
  const blockEnd = knownTotal > 0 ? Math.min(knownTotal - 1, blockStart + BLOCK_SIZE - 1) : (blockStart + BLOCK_SIZE - 1);
  let reqEnd = rng.open ? blockEnd : (knownTotal > 0 ? Math.min(rng.end, knownTotal - 1) : rng.end);
  if (reqEnd > blockEnd) reqEnd = blockEnd;
  const isSmallHeadProbe = !rng.open && rng.start === 0 && (reqEnd - rng.start + 1) <= SMALL_PROBE_BYTES;

  const bKey = blockKey(blockIdx);
  const cachedBlock = edgeCache ? await edgeCache.match(bKey).catch(() => null) : null;
  if (cachedBlock && cachedBlock.status === 200) {
    const totalBytes = Number(cachedBlock.headers.get('x-ssj-total-bytes') || knownTotal || 0);
    const bStart = Number(cachedBlock.headers.get('x-ssj-block-start') || blockStart);
    const bEnd = Number(cachedBlock.headers.get('x-ssj-block-end') || blockEnd);
    if (totalBytes > 0 && rng.start >= totalBytes) {
      return new Response(null, { status: 416, headers: { 'content-range': `bytes */${totalBytes}`, 'accept-ranges': 'bytes' } });
    }
    const effEnd = Math.min(reqEnd, bEnd);
    const localStart = Math.max(0, rng.start - bStart);
    const localEnd = Math.max(localStart, effEnd - bStart);
    const blockLen = bEnd - bStart + 1;
    const outLen = localEnd - localStart + 1;
    const ct = normalizeMime(cachedBlock.headers.get('content-type'));
    const etag = cachedBlock.headers.get('etag') || makeEtag(totalBytes, '');
    if (edgeCache) {
      scheduleBg(warmBlock(blockIdx + 1, totalBytes));
      if (blockIdx === 0) scheduleBg(warmBlock(2, totalBytes));
    }
    const h = mkHeaders({ ct, length: outLen, start: rng.start, end: effEnd, totalBytes, etag, cacheState: 'HIT' });
    if (localStart === 0 && outLen === blockLen) {
      return new Response(cachedBlock.body, { status: 206, headers: h });
    }
    const buf = await cachedBlock.arrayBuffer();
    return new Response(buf.slice(localStart, localEnd + 1), { status: 206, headers: h });
  }

  if (isSmallHeadProbe) {
    const up = await fetchDrive('GET', `bytes=${rng.start}-${reqEnd}`);
    const uct = (up?.headers?.get('content-type') || '').toLowerCase();
    if (!up) return response({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }, 502);
    if ((up.status !== 200 && up.status !== 206) || uct.startsWith('text/html')) {
      return response({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }, 502);
    }
    const cr = parseCR(up.headers.get('content-range'));
    const totalBytes = cr?.total || knownTotal || Number(up.headers.get('content-length') || 0) || 0;
    const ct = normalizeMime(uct);
    const etag = makeEtag(totalBytes, up.headers.get('etag'));
    if (edgeCache) {
      scheduleBg(warmBlock(0, totalBytes));
      scheduleBg(warmBlock(1, totalBytes));
    }
    const oStart = cr ? cr.start : rng.start;
    const oEnd = cr ? cr.end : reqEnd;
    return new Response(up.body, {
      status: up.status,
      headers: mkHeaders({ ct, length: oEnd - oStart + 1, start: oStart, end: oEnd, totalBytes, etag, cacheState: 'MISS-PROBE' })
    });
  }

  const up = await fetchDrive('GET', `bytes=${rng.start}-${reqEnd}`);
  const uct = (up?.headers?.get('content-type') || '').toLowerCase();
  if (!up) return response({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }, 502);
  if (up.status === 416) {
    return new Response(null, { status: 416, headers: { 'content-range': up.headers.get('content-range') || `bytes */${knownTotal || '*'}`, 'accept-ranges': 'bytes' } });
  }
  if ((up.status !== 200 && up.status !== 206) || uct.startsWith('text/html')) {
    return response({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }, 502);
  }
  const cr = parseCR(up.headers.get('content-range'));
  const totalBytes = cr?.total || knownTotal || Number(up.headers.get('content-length') || 0) || 0;
  const aStart = cr ? cr.start : rng.start;
  const aEnd = cr ? cr.end : (totalBytes > 0 ? Math.min(reqEnd, totalBytes - 1) : reqEnd);
  const aLen = Math.max(0, aEnd - aStart + 1);
  const ct = normalizeMime(uct);
  const etag = makeEtag(totalBytes, up.headers.get('etag'));

  let clientBody = up.body;
  const canCacheFull = Boolean(
    edgeCache &&
    up.body &&
    typeof up.body.tee === 'function' &&
    aStart === blockStart &&
    aLen > 0 &&
    aLen <= BLOCK_SIZE &&
    (aEnd === blockStart + BLOCK_SIZE - 1 || (totalBytes > 0 && aEnd === totalBytes - 1))
  );
  if (canCacheFull) {
    const [brClient, brCache] = up.body.tee();
    clientBody = brClient;
    scheduleBg(edgeCache.put(bKey, new Response(brCache, {
      status: 200,
      headers: {
        'content-type': ct,
        'content-length': String(aLen),
        'cache-control': 'public, max-age=604800, immutable',
        'etag': etag,
        'x-ssj-total-bytes': String(totalBytes),
        'x-ssj-block-start': String(aStart),
        'x-ssj-block-end': String(aEnd)
      }
    })));
  }
  if (edgeCache && totalBytes > 0) {
    scheduleBg(writeMeta({ totalBytes, contentType: ct, etag }));
    scheduleBg(warmBlock(blockIdx + 1, totalBytes));
    if (blockIdx === 0 || aStart > blockStart) scheduleBg(warmBlock(blockIdx + 2, totalBytes));
  }
  return new Response(clientBody, {
    status: 206,
    headers: mkHeaders({
      ct,
      length: aLen,
      start: aStart,
      end: aEnd,
      totalBytes,
      etag,
      cacheState: canCacheFull ? 'MISS-CACHED' : 'MISS',
      lastModified: up.headers.get('last-modified') || ''
    })
  });
}

async function handleEdgeVideoProxy(request, env = null, ctx = null) {
  /* === EDGE_VIDEO_206_V209B === */
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const reqUrl = new URL(request.url);
  const rawTarget = (reqUrl.searchParams.get('url') || '').trim();
  let targetUrl;
  try {
    targetUrl = new URL(rawTarget);
  } catch {
    return new Response('Forbidden edge-video url', { status: 403 });
  }
  const host = targetUrl.hostname.toLowerCase();
  const hostOk = targetUrl.protocol === 'https:' && (
    host === 'solostack-workbench.pages.dev' ||
    host.endsWith('.solostack-workbench.pages.dev') ||
    host === 'suishouji.wang' ||
    host === 'work.suishouji.wang'
  );
  if (!hostOk || !/\.(?:mp4|mov|webm|m4v)$/i.test(targetUrl.pathname)) {
    return new Response('Forbidden edge-video url', { status: 403 });
  }

  const BLOCK_SIZE = 4 * 1024 * 1024;
  const MAX_CACHE_BYTES = 32 * 1024 * 1024;
  const isDownload = reqUrl.searchParams.get('download') === '1' || reqUrl.searchParams.get('dl') === '1';
  const downloadFilename = reqUrl.searchParams.get('filename') || targetUrl.pathname.split('/').pop() || 'video.mp4';
  const edgeCache = env?.EDGE_CACHE || (typeof caches !== 'undefined' && caches?.default ? caches.default : null);
  const cKey = new Request(`https://suishouji.wang/__ssj_edge_video/v1?u=${encodeURIComponent(targetUrl.href)}`, { method: 'GET' });
  const scheduleBg = (p) => {
    const safe = Promise.resolve(p).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(safe);
  };
  const normalizeMime = (rawCt) => {
    const c = String(rawCt || '').toLowerCase().split(';')[0].trim();
    return (!c || c === 'application/octet-stream' || c === 'application/binary') ? 'video/mp4' : c;
  };
  const buildDisp = (rawName) => {
    const clean = String(rawName || '').replace(/[\r\n"\\]/g, '').replace(/[\/:*?<>|]+/g, '_').trim() || 'video.mp4';
    const fname = /\.[a-z0-9]{2,5}$/i.test(clean) ? clean : `${clean}.mp4`;
    const ascii = fname.replace(/[^\x20-\x7e]/g, '_').replace(/_{2,}/g, '_') || 'video.mp4';
    return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fname)}`;
  };
  const mkHeaders = ({ ct, length, start, end, totalBytes, etag, cacheState }) => {
    const h = new Headers({
      'content-type': ct || 'video/mp4',
      'accept-ranges': 'bytes',
      'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
      'etag': etag || `W/"edgevid-${totalBytes || 0}"`,
      'x-ssj-edge-cache': cacheState || 'MISS',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'Content-Range, Content-Length, Accept-Ranges, ETag, X-SSJ-Edge-Cache'
    });
    if (Number.isFinite(length) && length >= 0) h.set('content-length', String(length));
    if (Number.isFinite(start) && Number.isFinite(end) && totalBytes > 0) {
      h.set('content-range', `bytes ${start}-${end}/${totalBytes}`);
    }
    if (isDownload) h.set('content-disposition', buildDisp(downloadFilename));
    return h;
  };

  const cachedRes = edgeCache ? await edgeCache.match(cKey).catch(() => null) : null;
  const cacheHit = Boolean(cachedRes && cachedRes.status === 200);
  if (request.method === 'HEAD' && cacheHit) {
    const totalBytes = Number(cachedRes.headers.get('content-length') || 0);
    return new Response(null, {
      status: 200,
      headers: mkHeaders({
        ct: normalizeMime(cachedRes.headers.get('content-type')),
        length: totalBytes || undefined,
        totalBytes,
        etag: cachedRes.headers.get('etag') || '',
        cacheState: 'HIT-META'
      })
    });
  }

  let fullBuf = null;
  let ct = 'video/mp4';
  let etag = '';
  if (cacheHit) {
    ct = normalizeMime(cachedRes.headers.get('content-type'));
    etag = cachedRes.headers.get('etag') || '';
    if (isDownload && !request.headers.get('range')) {
      const totalBytes = Number(cachedRes.headers.get('content-length') || 0);
      return new Response(cachedRes.body, {
        status: 200,
        headers: mkHeaders({ ct, length: totalBytes || undefined, totalBytes, etag, cacheState: 'HIT-DOWNLOAD' })
      });
    }
    fullBuf = new Uint8Array(await cachedRes.arrayBuffer());
  } else {
    const up = await fetch(targetUrl.href, {
      method: 'GET',
      headers: { 'user-agent': 'Mozilla/5.0' },
      redirect: 'follow'
    }).catch(() => null);
    if (!up || !up.ok) {
      return response({ error: 'UPSTREAM_UNAVAILABLE', message: '视频源拉取失败' }, 502);
    }
    ct = normalizeMime(up.headers.get('content-type'));
    const clHeader = Number(up.headers.get('content-length') || 0);
    if (clHeader > MAX_CACHE_BYTES) {
      return new Response(request.method === 'HEAD' ? null : up.body, {
        status: up.status,
        headers: mkHeaders({ ct, length: clHeader, totalBytes: clHeader, etag: up.headers.get('etag') || '', cacheState: 'BYPASS-LARGE' })
      });
    }
    fullBuf = new Uint8Array(await up.arrayBuffer());
    const totalBytes = fullBuf.byteLength;
    etag = (up.headers.get('etag') || '').trim() || `W/"edgevid-${totalBytes}"`;
    if (edgeCache && totalBytes > 0 && totalBytes <= MAX_CACHE_BYTES) {
      scheduleBg(edgeCache.put(cKey, new Response(fullBuf.slice(0), {
        status: 200,
        headers: {
          'content-type': ct,
          'content-length': String(totalBytes),
          'cache-control': 'public, max-age=604800, immutable',
          'etag': etag
        }
      })));
    }
  }

  const totalBytes = fullBuf.byteLength;
  if (!etag) etag = `W/"edgevid-${totalBytes}"`;
  if (request.method === 'HEAD') {
    return new Response(null, {
      status: 200,
      headers: mkHeaders({ ct, length: totalBytes, totalBytes, etag, cacheState: cacheHit ? 'HIT-META' : 'MISS-CACHED' })
    });
  }

  const rawRange = request.headers.get('range');
  if (!rawRange) {
    return new Response(fullBuf, {
      status: 200,
      headers: mkHeaders({ ct, length: totalBytes, totalBytes, etag, cacheState: cacheHit ? (isDownload ? 'HIT-DOWNLOAD' : 'HIT') : 'MISS-CACHED' })
    });
  }
  const t = rawRange.trim();
  if (!/^bytes=/i.test(t) || t.includes(',')) {
    return new Response(null, { status: 416, headers: { 'content-range': `bytes */${totalBytes}`, 'accept-ranges': 'bytes' } });
  }
  const sp = t.slice(6).trim();
  let start = 0;
  let end = totalBytes - 1;
  const om = /^(\d+)-$/.exec(sp);
  const cm = /^(\d+)-(\d+)$/.exec(sp);
  const sm = /^-(\d+)$/.exec(sp);
  if (om) {
    start = Number(om[1]);
    if (start >= totalBytes) {
      return new Response(null, { status: 416, headers: { 'content-range': `bytes */${totalBytes}`, 'accept-ranges': 'bytes' } });
    }
    end = Math.min(totalBytes - 1, start + BLOCK_SIZE - 1);
  } else if (cm) {
    start = Number(cm[1]);
    end = Math.min(totalBytes - 1, Number(cm[2]));
    if (start >= totalBytes || end < start) {
      return new Response(null, { status: 416, headers: { 'content-range': `bytes */${totalBytes}`, 'accept-ranges': 'bytes' } });
    }
  } else if (sm) {
    const len = Math.min(totalBytes, Number(sm[1]));
    start = Math.max(0, totalBytes - len);
    end = totalBytes - 1;
  } else {
    return new Response(null, { status: 416, headers: { 'content-range': `bytes */${totalBytes}`, 'accept-ranges': 'bytes' } });
  }

  const slice = fullBuf.subarray(start, end + 1);
  return new Response(slice, {
    status: 206,
    headers: mkHeaders({
      ct,
      length: slice.byteLength,
      start,
      end,
      totalBytes,
      etag,
      cacheState: cacheHit ? 'HIT' : 'MISS-CACHED'
    })
  });
}


async function handleGdriveThumb(request, driveId, ctx = null) {
  /* === THUMB_EDGE_CACHE_V211 === */
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  if (!GDRIVE_ID_RE.test(driveId)) {
    return new Response('Invalid Drive ID', { status: 400 });
  }
  const reqUrl = new URL(request.url);
  const rawSz = String(reqUrl.searchParams.get('sz') || 'w400').trim();
  const sz = /^w(?:320|400|480|600|800)$/.test(rawSz) ? rawSz : 'w400';
  const edgeCache = (typeof caches !== 'undefined' && caches?.default) ? caches.default : null;
  const cKey = new Request(`https://suishouji.wang/__ssj_gdrive_thumb/v2/${encodeURIComponent(driveId)}?sz=${sz}`, { method: 'GET' });
  if (edgeCache) {
    const hit = await edgeCache.match(cKey).catch(() => null);
    if (hit && hit.status === 200) {
      const h = new Headers(hit.headers);
      h.set('x-ssj-edge-cache', 'HIT');
      return new Response(request.method === 'HEAD' ? null : hit.body, { status: 200, headers: h });
    }
  }
  const target = `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=${sz}`;
  let upstream;
  try {
    upstream = await fetch(target, {
      method: 'GET',
      headers: { 'user-agent': 'Mozilla/5.0' },
      redirect: 'follow',
      cf: { cacheEverything: true, cacheTtl: 604800 }
    });
  } catch {
    return new Response(null, { status: 502 });
  }
  const ct = (upstream.headers.get('content-type') || '').toLowerCase();
  if (!upstream.ok || !ct.startsWith('image/')) {
    return new Response(null, { status: 502 });
  }
  const outHeaders = new Headers({
    'content-type': ct,
    'cache-control': 'public, max-age=604800, immutable',
    'x-ssj-edge-cache': 'MISS-CACHED',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'access-control-allow-origin': '*'
  });
  const cl = upstream.headers.get('content-length');
  if (cl) outHeaders.set('content-length', cl);
  if (edgeCache && upstream.body && typeof upstream.body.tee === 'function') {
    const [brClient, brCache] = upstream.body.tee();
    const putP = edgeCache.put(cKey, new Response(brCache, { status: 200, headers: outHeaders })).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(putP);
    return new Response(request.method === 'HEAD' ? null : brClient, { status: 200, headers: outHeaders });
  }
  return new Response(request.method === 'HEAD' ? null : upstream.body, { status: 200, headers: outHeaders });
}

const COVER_PROXY_HOST_SUFFIXES = [
  'douyinpic.com',
  'byteimg.com',
  'bytedance.com',
  'ibytedapm.com',
  'xhscdn.com',
  'xhscdn.net',
  'rednotecdn.com',
  'xiaohongshu.com',
  'drive.google.com',
  'googleusercontent.com',
  'twimg.com',
  'ytimg.com',
  'hdslb.com',
  'bilivideo.com'
];

function isAllowedCoverProxyHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return COVER_PROXY_HOST_SUFFIXES.some(suffix => host === suffix || host.endsWith('.' + suffix));
}

async function handleCoverProxy(request, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const rawUrl = (url.searchParams.get('url') || '').trim();
  if (!rawUrl || rawUrl.length > 2000) {
    return new Response('Missing url', { status: 400 });
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return new Response('Invalid url', { status: 400 });
  }
  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !isAllowedCoverProxyHost(parsed.hostname)) {
    return new Response('Forbidden host', { status: 403 });
  }
  const driveId = mediaExtractDriveId(rawUrl);
  if (driveId) {
    return handleGdriveThumb(request, driveId);
  }

  const lower = rawUrl.toLowerCase();
  const needsTranscode = /\.heic(?:$|\?)|\.heif(?:$|\?)|format=heic|tplv-dy-resize/.test(lower);
  if (needsTranscode) {
    return new Response(null, {
      status: 302,
      headers: {
        location: `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&output=webp&w=540&q=80`,
        'cache-control': 'public, max-age=604800',
        'referrer-policy': 'no-referrer',
        'access-control-allow-origin': '*'
      }
    });
  }

  try {
    const upstream = await fetch(rawUrl, {
      method: request.method,
      headers: {
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'accept': 'image/avif,image/webp,image/apng,image/jpeg,image/png,*/*;q=0.8'
      },
      redirect: 'follow'
    });
    const ct = (upstream.headers.get('content-type') || '').toLowerCase();
    if (upstream.ok && ct.startsWith('image/') && !ct.includes('heic') && !ct.includes('heif')) {
      const outHeaders = new Headers({
        'content-type': ct,
        'cache-control': 'public, max-age=604800',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        'access-control-allow-origin': '*'
      });
      const cl = upstream.headers.get('content-length');
      if (cl) outHeaders.set('content-length', cl);
      return new Response(request.method === 'HEAD' ? null : upstream.body, {
        status: 200,
        headers: outHeaders
      });
    }
  } catch {
    // fallback to wsrv.nl redirect below
  }
  return new Response(null, {
    status: 302,
    headers: {
      location: `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&output=webp&w=540&q=80`,
      'cache-control': 'public, max-age=3600',
      'referrer-policy': 'no-referrer',
      'access-control-allow-origin': '*'
    }
  });
}

async function handleMedia(request, env, url) {
  const route = url.pathname.slice(MEDIA_PREFIX.length);

  if (route.startsWith('/gdrive-stream/')) {
    const driveId = decodeURIComponent(route.slice('/gdrive-stream/'.length));
    return handleGdriveStream(request, driveId, env);
  }

  if (route.startsWith('/gdrive-thumb/')) {
    const driveId = decodeURIComponent(route.slice('/gdrive-thumb/'.length));
    return handleGdriveThumb(request, driveId);
  }

  if (useGdriveStore(env)) return handleMediaGdrive(request, env, url, route);

  await mediaSchema(env.DB);

  if (route.startsWith('/file/')) {
    const fileId = decodeURIComponent(route.slice('/file/'.length));
    return handleMediaFile(request, env, fileId);
  }

  if (route === '/videos' && request.method === 'GET') {
    const [listRes, sizeRow] = await Promise.all([
      env.DB.prepare('SELECT mv.*, COALESCE(mf.size_bytes, 0) AS video_size_bytes FROM media_videos mv LEFT JOIN media_files mf ON mf.id = mv.video_file_id').all(),
      env.DB.prepare('SELECT COALESCE(SUM(size_bytes),0) AS total_bytes FROM media_files').first()
    ]);
    const formatted = (listRes.results || []).map(mediaFormatVideo).sort((a, b) =>
      b.workDate.localeCompare(a.workDate) ||
      String(b.createdAt).localeCompare(String(a.createdAt)) ||
      b.id.localeCompare(a.id)
    );
    const d1Bytes = Number(sizeRow?.total_bytes || 0);
    const externalBytes = formatted.reduce((sum, v) => sum + (v.storageProvider !== 'd1' ? Number(v.videoSizeBytes || 0) : 0), 0);
    const hasGdrive = formatted.some(v => v.storageProvider === 'gdrive');
    const storage = env.MEDIA_BUCKET ? 'r2' : (d1Bytes === 0 && hasGdrive ? 'gdrive' : 'd1');
    const storageLimitBytes = storage === 'gdrive' ? MEDIA_GDRIVE_LIMIT_BYTES : MEDIA_D1_LIMIT_BYTES;
    const totalBytes = storage === 'gdrive' ? externalBytes : (d1Bytes + externalBytes);
    return response({
      storage,
      storageLimitBytes,
      totalBytes,
      d1Bytes,
      videos: formatted
    });
  }

  const authError = mediaAuthorizeWrite(request, url);
  if (authError) return authError;

  let body = {};
  if (request.method === 'POST' || request.method === 'PATCH') {
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
      return response({ error: 'INVALID_CONTENT_TYPE' }, 415);
    }
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
  }

  if (route === '/upload/init' && request.method === 'POST') {
    const filename = typeof body.filename === 'string' ? body.filename.trim() : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    const sizeBytes = Number(body.sizeBytes);
    if (!filename || filename.length > 200 || !MEDIA_MIME_TYPES.has(mimeType) || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > MEDIA_MAX_BYTES) {
      return response({ error: 'INVALID_MEDIA_FILE', message: '文件格式或大小不合法（单文件上限 100 MB）' }, 400);
    }
    const fileId = typeof body.fileId === 'string' && MEDIA_ID_RE.test(body.fileId) ? body.fileId : 'mf-' + crypto.randomUUID();
    const chunkCount = Math.ceil(sizeBytes / MEDIA_CHUNK_SIZE);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM media_chunks WHERE file_id=?').bind(fileId),
      env.DB.prepare('INSERT OR REPLACE INTO media_files(id,mime_type,filename,size_bytes,chunk_size,chunk_count) VALUES(?,?,?,?,?,?)')
        .bind(fileId, mimeType, filename, sizeBytes, MEDIA_CHUNK_SIZE, chunkCount)
    ]);
    return response({ ok: true, fileId, chunkSize: MEDIA_CHUNK_SIZE, chunkCount });
  }

  if (route === '/upload/chunk' && request.method === 'POST') {
    const fileId = typeof body.fileId === 'string' ? body.fileId : '';
    const chunkIndex = Number(body.chunkIndex);
    const dataB64 = typeof body.dataB64 === 'string' ? body.dataB64 : '';
    if (!MEDIA_ID_RE.test(fileId) || !Number.isInteger(chunkIndex) || chunkIndex < 0 || !dataB64 || dataB64.length > MEDIA_MAX_CHUNK_B64) {
      return response({ error: 'INVALID_CHUNK', message: '分片参数或体积不合法' }, 400);
    }
    const file = await env.DB.prepare('SELECT chunk_count FROM media_files WHERE id=?').bind(fileId).first();
    if (!file || chunkIndex >= Number(file.chunk_count)) {
      return response({ error: 'FILE_OR_CHUNK_NOT_FOUND', message: '目标媒体文件不存在或分片越界' }, 404);
    }
    await env.DB.prepare('INSERT OR REPLACE INTO media_chunks(file_id,chunk_index,data_b64) VALUES(?,?,?)')
      .bind(fileId, chunkIndex, dataB64).run();
    return response({ ok: true, fileId, chunkIndex });
  }

  if (route === '/cleanup-orphans' && request.method === 'POST') {
    const orphans = await env.DB.prepare(
      'SELECT id FROM media_files WHERE id NOT IN (SELECT video_file_id FROM media_videos WHERE video_file_id != \'\' UNION SELECT cover_file_id FROM media_videos WHERE cover_file_id != \'\')'
    ).all();
    const ids = (orphans.results || []).map(r => r.id);
    if (ids.length) {
      const stmts = [];
      for (const fid of ids) {
        stmts.push(env.DB.prepare('DELETE FROM media_chunks WHERE file_id=?').bind(fid));
        stmts.push(env.DB.prepare('DELETE FROM media_files WHERE id=?').bind(fid));
      }
      await env.DB.batch(stmts);
    }
    const sizeRow = await env.DB.prepare('SELECT COALESCE(SUM(size_bytes),0) AS total_bytes FROM media_files').first();
    return response({ ok: true, deletedFiles: ids.length, d1Bytes: Number(sizeRow?.total_bytes || 0) });
  }

  if (route === '/videos' && request.method === 'POST') {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const storageProvider = typeof body.storageProvider === 'string' && MEDIA_STORAGE_PROVIDERS.has(body.storageProvider) ? body.storageProvider : 'd1';
    const videoFileId = typeof body.videoFileId === 'string' ? body.videoFileId.trim() : '';
    const coverFileId = typeof body.coverFileId === 'string' ? body.coverFileId.trim() : '';
    const externalVideoUrl = typeof body.externalVideoUrl === 'string' ? body.externalVideoUrl.trim() : '';
    const externalCoverUrl = typeof body.externalCoverUrl === 'string' ? body.externalCoverUrl.trim() : '';
    const externalDownloadUrl = typeof body.externalDownloadUrl === 'string' ? body.externalDownloadUrl.trim() : '';
    const fileSizeBytes = Number.isSafeInteger(Number(body.fileSizeBytes)) && Number(body.fileSizeBytes) >= 0 ? Number(body.fileSizeBytes) : 0;
    const status = typeof body.status === 'string' && MEDIA_STATUSES.has(body.status) ? body.status : '待审片';
    const groupName = typeof body.groupName === 'string' && body.groupName.trim() ? body.groupName.trim().slice(0, 60) : '成片';

    if (!title || title.length > 160) {
      return response({ error: 'INVALID_VIDEO', message: '视频标题无效' }, 400);
    }
    if (storageProvider === 'd1') {
      if (!MEDIA_ID_RE.test(videoFileId) || (coverFileId && !MEDIA_ID_RE.test(coverFileId))) {
        return response({ error: 'INVALID_VIDEO', message: '视频标题或关联文件 ID 无效' }, 400);
      }
      const videoFile = await env.DB.prepare('SELECT id FROM media_files WHERE id=?').bind(videoFileId).first();
      if (!videoFile) return response({ error: 'VIDEO_FILE_NOT_FOUND', message: '视频文件尚未上传完成' }, 400);
      if (coverFileId) {
        const coverFile = await env.DB.prepare('SELECT id FROM media_files WHERE id=?').bind(coverFileId).first();
        if (!coverFile) return response({ error: 'COVER_FILE_NOT_FOUND', message: '封面文件尚未上传完成' }, 400);
      }
    } else {
      if (!/^https:\/\/(drive\.google\.com|lh3\.googleusercontent\.com)\//i.test(externalVideoUrl)) {
        return response({ error: 'INVALID_EXTERNAL_URL', message: '请提供有效的 Google Drive 视频链接' }, 400);
      }
      if ((externalCoverUrl && !/^https:\/\//i.test(externalCoverUrl)) || (externalDownloadUrl && !/^https:\/\//i.test(externalDownloadUrl))) {
        return response({ error: 'INVALID_EXTERNAL_URL', message: '外部媒体链接须为 HTTPS' }, 400);
      }
    }

    const id = typeof body.id === 'string' && MEDIA_ID_RE.test(body.id) ? body.id : 'vid-' + crypto.randomUUID();
    const prevRow = await env.DB.prepare('SELECT video_file_id, cover_file_id, bgm_track_json, voice_track_json, featured, priority_label, requester, estimated_credits, estimated_credits_note, actual_credits, credits_source, production_time, review_feedback, approved_by, approved_at, publish_platform, publish_schedule_at, publish_account, published_url, published_at, qa_summary, created_at FROM media_videos WHERE id=?').bind(id).first();
    const workDate = mediaDeriveWorkDate(body.workDate, id, null);
    const str = (v, max = 8000) => typeof v === 'string' ? v.slice(0, max) : '';
    const keepOrStr = (val, prevVal, max = 2000) => val !== undefined ? str(val, max) : (typeof prevVal === 'string' ? prevVal.slice(0, max) : '');
    let nextBgmJson = prevRow?.bgm_track_json || '';
    if (body.bgmTrack !== undefined) {
      const sanitizedBgm = canvasSanitizeBgmTrack(body.bgmTrack);
      nextBgmJson = sanitizedBgm ? JSON.stringify(sanitizedBgm) : '';
    }
    let nextVoiceJson = prevRow?.voice_track_json || '';
    if (body.voiceTrack !== undefined) {
      const sanitizedVoice = canvasSanitizeVoiceTrack(body.voiceTrack);
      nextVoiceJson = sanitizedVoice ? JSON.stringify(sanitizedVoice) : '';
    }
    const nextFeatured = body.featured !== undefined ? (body.featured ? 1 : 0) : Number(prevRow?.featured || 0);
    const nextPriorityLabel = body.priorityLabel !== undefined ? str(body.priorityLabel, 40) : (prevRow?.priority_label || '');
    const nextRequester = mediaNormalizeRequester(
      body.requester !== undefined ? body.requester : prevRow?.requester,
      { groupName, title, notes: str(body.notes, 4000), id, sender: body.sender }
    );
    const rawActualCredits = body.actualCredits !== undefined ? body.actualCredits : prevRow?.actual_credits;
    const hasExplicitActual = rawActualCredits !== undefined && rawActualCredits !== null && rawActualCredits !== '' && Number.isFinite(Number(rawActualCredits)) && Number(rawActualCredits) >= 0;
    const rawEstCredits = body.estimatedCredits !== undefined ? body.estimatedCredits : prevRow?.estimated_credits;
    const hasExplicitCredits = rawEstCredits !== undefined && rawEstCredits !== null && rawEstCredits !== '' && Number.isFinite(Number(rawEstCredits)) && Number(rawEstCredits) >= 0;
    const creditInfo = mediaEstimateCredits({
      id,
      title,
      groupName,
      durationText: str(body.durationText, 40),
      specText: str(body.specText, 120),
      notes: str(body.notes, 4000),
      actualCredits: hasExplicitActual ? Math.round(Number(rawActualCredits)) : null,
      creditsSource: body.creditsSource !== undefined ? str(body.creditsSource, 24) : (hasExplicitActual ? 'actual' : (prevRow?.credits_source || '')),
      estimatedCredits: hasExplicitCredits ? Math.round(Number(rawEstCredits)) : null,
      estimatedCreditsNote: body.estimatedCreditsNote !== undefined ? str(body.estimatedCreditsNote, 120) : (prevRow?.estimated_credits_note || '')
    });
    const nextProductionTime = mediaFormatProductionTime({
      productionTime: body.productionTime !== undefined ? str(body.productionTime, 32) : (prevRow?.production_time || ''),
      createdAt: prevRow?.created_at || new Date().toISOString()
    });
    const nextReviewFeedback = keepOrStr(body.reviewFeedback, prevRow?.review_feedback, 2000);
    const nextApprovedBy = keepOrStr(body.approvedBy, prevRow?.approved_by, 80);
    const nextApprovedAt = keepOrStr(body.approvedAt, prevRow?.approved_at, 40)
      || ((status === '审核通过' || status === '已通过') ? new Date().toISOString() : '');
    const nextPublishPlatform = keepOrStr(body.publishPlatform, prevRow?.publish_platform, 40);
    const nextPublishScheduleAt = keepOrStr(body.publishScheduleAt, prevRow?.publish_schedule_at, 40);
    const nextPublishAccount = keepOrStr(body.publishAccount, prevRow?.publish_account, 80);
    const nextPublishedUrl = keepOrStr(body.publishedUrl, prevRow?.published_url, 500);
    const nextPublishedAt = keepOrStr(body.publishedAt, prevRow?.published_at, 40)
      || (status === '已发布' ? new Date().toISOString() : '');
    const nextQaSummary = keepOrStr(body.qaSummary, prevRow?.qa_summary, 2000);
    await env.DB.prepare(
      'INSERT INTO media_videos(id,title,group_name,status,video_file_id,cover_file_id,duration_text,spec_text,douyin_title,douyin_body,douyin_tags,xhs_title,xhs_body,xhs_tags,notes,source_path,work_date,storage_provider,external_video_url,external_cover_url,external_download_url,file_size_bytes,bgm_track_json,voice_track_json,featured,priority_label,requester,estimated_credits,estimated_credits_note,actual_credits,credits_source,production_time,review_feedback,approved_by,approved_at,publish_platform,publish_schedule_at,publish_account,published_url,published_at,qa_summary) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET title=excluded.title,group_name=excluded.group_name,status=excluded.status,video_file_id=excluded.video_file_id,cover_file_id=excluded.cover_file_id,duration_text=excluded.duration_text,spec_text=excluded.spec_text,douyin_title=excluded.douyin_title,douyin_body=excluded.douyin_body,douyin_tags=excluded.douyin_tags,xhs_title=excluded.xhs_title,xhs_body=excluded.xhs_body,xhs_tags=excluded.xhs_tags,notes=excluded.notes,source_path=excluded.source_path,work_date=excluded.work_date,storage_provider=excluded.storage_provider,external_video_url=excluded.external_video_url,external_cover_url=excluded.external_cover_url,external_download_url=excluded.external_download_url,file_size_bytes=excluded.file_size_bytes,bgm_track_json=excluded.bgm_track_json,voice_track_json=excluded.voice_track_json,featured=excluded.featured,priority_label=excluded.priority_label,requester=excluded.requester,estimated_credits=excluded.estimated_credits,estimated_credits_note=excluded.estimated_credits_note,actual_credits=excluded.actual_credits,credits_source=excluded.credits_source,production_time=excluded.production_time,review_feedback=excluded.review_feedback,approved_by=excluded.approved_by,approved_at=excluded.approved_at,publish_platform=excluded.publish_platform,publish_schedule_at=excluded.publish_schedule_at,publish_account=excluded.publish_account,published_url=excluded.published_url,published_at=excluded.published_at,qa_summary=excluded.qa_summary,updated_at=CURRENT_TIMESTAMP'
    ).bind(
      id, title, groupName, status, videoFileId, coverFileId,
      str(body.durationText, 40), str(body.specText, 120),
      str(body.douyinTitle, 300), str(body.douyinBody, 4000), str(body.douyinTags, 500),
      str(body.xhsTitle, 300), str(body.xhsBody, 4000), str(body.xhsTags, 500),
      str(body.notes, 4000), str(body.sourcePath, 400), workDate,
      storageProvider, str(externalVideoUrl, 500), str(externalCoverUrl, 500), str(externalDownloadUrl, 500), fileSizeBytes, nextBgmJson, nextVoiceJson, nextFeatured, nextPriorityLabel,
      nextRequester, creditInfo.estimatedCredits, creditInfo.estimatedCreditsNote, creditInfo.actualCredits, creditInfo.creditsSource, nextProductionTime,
      nextReviewFeedback, nextApprovedBy, nextApprovedAt, nextPublishPlatform, nextPublishScheduleAt, nextPublishAccount, nextPublishedUrl, nextPublishedAt, nextQaSummary
    ).run();

    if (prevRow) {
      if (prevRow.video_file_id && prevRow.video_file_id !== videoFileId) {
        await mediaCleanupFileIfUnused(env.DB, prevRow.video_file_id);
      }
      if (prevRow.cover_file_id && prevRow.cover_file_id !== coverFileId) {
        await mediaCleanupFileIfUnused(env.DB, prevRow.cover_file_id);
      }
    }
    const saved = await env.DB.prepare('SELECT mv.*, COALESCE(mf.size_bytes, 0) AS video_size_bytes FROM media_videos mv LEFT JOIN media_files mf ON mf.id = mv.video_file_id WHERE mv.id=?').bind(id).first();
    return response({ ok: true, video: mediaFormatVideo(saved) });
  }

  if (route.startsWith('/videos/')) {
    const id = decodeURIComponent(route.slice('/videos/'.length));
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const existing = await env.DB.prepare('SELECT * FROM media_videos WHERE id=?').bind(id).first();
    if (!existing) return response({ error: 'NOT_FOUND' }, 404);

    if (request.method === 'PATCH') {
      const nextStatus = body.status !== undefined ? (MEDIA_STATUSES.has(body.status) ? body.status : null) : existing.status;
      if (!nextStatus) return response({ error: 'INVALID_STATUS' }, 400);
      let nextWorkDate = existing.work_date || mediaDeriveWorkDate('', existing.id, existing.created_at);
      if (body.workDate !== undefined) {
        const candidate = typeof body.workDate === 'string' ? body.workDate.trim() : '';
        if (!MEDIA_DATE_RE.test(candidate)) return response({ error: 'INVALID_WORK_DATE', message: '生产日期格式须为 YYYY-MM-DD' }, 400);
        nextWorkDate = candidate;
      }
      const nextTitle = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 160) : existing.title;
      const nextGroup = typeof body.groupName === 'string' && body.groupName.trim() ? body.groupName.trim().slice(0, 60) : existing.group_name;
      const strOr = (v, fb, max = 4000) => typeof v === 'string' ? v.slice(0, max) : fb;
      let nextBgmJson = existing.bgm_track_json || '';
      if (body.bgmTrack !== undefined) {
        const sanitizedBgm = canvasSanitizeBgmTrack(body.bgmTrack);
        nextBgmJson = sanitizedBgm ? JSON.stringify(sanitizedBgm) : '';
      }
      let nextVoiceJson = existing.voice_track_json || '';
      if (body.voiceTrack !== undefined) {
        const sanitizedVoice = canvasSanitizeVoiceTrack(body.voiceTrack);
        nextVoiceJson = sanitizedVoice ? JSON.stringify(sanitizedVoice) : '';
      }
      const nextFeatured = body.featured !== undefined ? (body.featured ? 1 : 0) : Number(existing.featured || 0);
      const nextPriorityLabel = body.priorityLabel !== undefined ? strOr(body.priorityLabel, existing.priority_label || '', 40) : (existing.priority_label || '');
      const nextNotes = strOr(body.notes, existing.notes);
      const nextRequester = mediaNormalizeRequester(
        body.requester !== undefined ? body.requester : existing.requester,
        { groupName: nextGroup, title: nextTitle, notes: nextNotes, id, sender: body.sender }
      );
      const rawActualCredits = body.actualCredits !== undefined ? body.actualCredits : existing.actual_credits;
      const hasExplicitActual = rawActualCredits !== undefined && rawActualCredits !== null && rawActualCredits !== '' && Number.isFinite(Number(rawActualCredits)) && Number(rawActualCredits) >= 0;
      const rawEstCredits = body.estimatedCredits !== undefined ? body.estimatedCredits : existing.estimated_credits;
      const hasExplicitCredits = rawEstCredits !== undefined && rawEstCredits !== null && rawEstCredits !== '' && Number.isFinite(Number(rawEstCredits)) && Number(rawEstCredits) >= 0;
      const creditInfo = mediaEstimateCredits({
        id,
        title: nextTitle,
        groupName: nextGroup,
        durationText: existing.duration_text,
        specText: existing.spec_text,
        notes: nextNotes,
        actualCredits: hasExplicitActual ? Math.round(Number(rawActualCredits)) : null,
        creditsSource: body.creditsSource !== undefined ? strOr(body.creditsSource, '', 24) : (hasExplicitActual ? 'actual' : (body.actualCredits === null || body.actualCredits === '' ? 'estimated' : (existing.credits_source || ''))),
        estimatedCredits: hasExplicitCredits ? Math.round(Number(rawEstCredits)) : null,
        estimatedCreditsNote: body.estimatedCreditsNote !== undefined ? strOr(body.estimatedCreditsNote, existing.estimated_credits_note || '', 120) : (body.actualCredits !== undefined && hasExplicitActual ? '' : (existing.estimated_credits_note || ''))
      });
      const nextProductionTime = mediaFormatProductionTime({
        productionTime: body.productionTime !== undefined ? strOr(body.productionTime, existing.production_time || '', 32) : (existing.production_time || ''),
        createdAt: existing.created_at
      });
      const nextReviewFeedback = body.reviewFeedback !== undefined ? strOr(body.reviewFeedback, existing.review_feedback || '', 2000) : (existing.review_feedback || '');
      const nextApprovedBy = body.approvedBy !== undefined ? strOr(body.approvedBy, existing.approved_by || '', 80) : ((nextStatus === '审核通过' || nextStatus === '已通过') ? (existing.approved_by || '我') : (existing.approved_by || ''));
      const nextApprovedAt = body.approvedAt !== undefined ? strOr(body.approvedAt, existing.approved_at || '', 40) : ((nextStatus === '审核通过' || nextStatus === '已通过') ? (existing.approved_at || new Date().toISOString()) : (existing.approved_at || ''));
      const nextPublishPlatform = body.publishPlatform !== undefined ? strOr(body.publishPlatform, existing.publish_platform || '', 40) : (existing.publish_platform || '');
      const nextPublishScheduleAt = body.publishScheduleAt !== undefined ? strOr(body.publishScheduleAt, existing.publish_schedule_at || '', 40) : (existing.publish_schedule_at || '');
      const nextPublishAccount = body.publishAccount !== undefined ? strOr(body.publishAccount, existing.publish_account || '', 80) : (existing.publish_account || '');
      const nextPublishedUrl = body.publishedUrl !== undefined ? strOr(body.publishedUrl, existing.published_url || '', 500) : (existing.published_url || '');
      const nextPublishedAt = body.publishedAt !== undefined ? strOr(body.publishedAt, existing.published_at || '', 40) : (nextStatus === '已发布' ? (existing.published_at || new Date().toISOString()) : (existing.published_at || ''));
      const nextQaSummary = body.qaSummary !== undefined ? strOr(body.qaSummary, existing.qa_summary || '', 2000) : (existing.qa_summary || '');
      await env.DB.prepare(
        'UPDATE media_videos SET title=?,group_name=?,status=?,work_date=?,notes=?,douyin_title=?,douyin_body=?,douyin_tags=?,xhs_title=?,xhs_body=?,xhs_tags=?,bgm_track_json=?,voice_track_json=?,featured=?,priority_label=?,requester=?,estimated_credits=?,estimated_credits_note=?,actual_credits=?,credits_source=?,production_time=?,review_feedback=?,approved_by=?,approved_at=?,publish_platform=?,publish_schedule_at=?,publish_account=?,published_url=?,published_at=?,qa_summary=?,updated_at=CURRENT_TIMESTAMP WHERE id=?'
      ).bind(
        nextTitle, nextGroup, nextStatus, nextWorkDate, nextNotes,
        strOr(body.douyinTitle, existing.douyin_title, 300), strOr(body.douyinBody, existing.douyin_body), strOr(body.douyinTags, existing.douyin_tags, 500),
        strOr(body.xhsTitle, existing.xhs_title, 300), strOr(body.xhsBody, existing.xhs_body), strOr(body.xhsTags, existing.xhs_tags, 500),
        nextBgmJson, nextVoiceJson, nextFeatured, nextPriorityLabel,
        nextRequester, creditInfo.estimatedCredits, creditInfo.estimatedCreditsNote, creditInfo.actualCredits, creditInfo.creditsSource, nextProductionTime,
        nextReviewFeedback, nextApprovedBy, nextApprovedAt, nextPublishPlatform, nextPublishScheduleAt, nextPublishAccount, nextPublishedUrl, nextPublishedAt, nextQaSummary, id
      ).run();
      let credits = null;
      if (body.syncGoogleOneLedger === true && creditInfo.actualCredits !== null && creditInfo.actualCredits > 0) {
        try {
          credits = await applyCreditsMutation(env, 'deduct', {
            source: 'Google Flow credits',
            delta: -creditInfo.actualCredits,
            videoId: id,
            videoTitle: nextTitle,
            detail: strOr(body.creditsNote, `单视频实耗确认（${nextTitle}）`, 160),
            skipVideoSync: true
          });
        } catch { /* non-blocking */ }
      }
      const updated = await env.DB.prepare('SELECT mv.*, COALESCE(mf.size_bytes, 0) AS video_size_bytes FROM media_videos mv LEFT JOIN media_files mf ON mf.id = mv.video_file_id WHERE mv.id=?').bind(id).first();
      return response({ ok: true, video: mediaFormatVideo(updated), ...(credits ? { credits } : {}) });
    }

    if (request.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM media_videos WHERE id=?').bind(id).run();
      await mediaCleanupFileIfUnused(env.DB, existing.video_file_id);
      if (existing.cover_file_id) await mediaCleanupFileIfUnused(env.DB, existing.cover_file_id);
      return response({ ok: true, id });
    }
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

const CANVAS_PREFIX = '/api/canvas';
const CANVAS_TASK_TYPES = new Set(['video', 'graphic']);
const CANVAS_DISPATCH_MODES = new Set(['auto', 'pinned']);
const CANVAS_STAGES = new Set(['queued', 'brief', 'deconstruct', 'script', 'copy', 'image', 'video', 'voice', 'bgm', 'post', 'qa', 'excel', 'done']);
const CANVAS_QUEUE_STATUSES = new Set(['queued', 'processing', 'waiting_review', 'paused', 'completed']);
const MANDATORY_CANVAS_STEPS = ['queued', 'deconstruct', 'script', 'image', 'video', 'voice', 'bgm', 'post', 'qa', 'done'];
const MANDATORY_GRAPHIC_STEPS = ['queued', 'deconstruct', 'copy', 'image', 'excel', 'done'];
const CANVAS_STEPS = new Set([...MANDATORY_CANVAS_STEPS, ...MANDATORY_GRAPHIC_STEPS]);
const PAID_VIDEO_STEPS = new Set(['image', 'video']);
const CANVAS_MAX_BYTES = 512000;
const canvasReadyDatabases = new WeakSet();

function canvasNormalizeTaskType(raw) {
  return raw === 'graphic' ? 'graphic' : 'video';
}

function canvasNormalizeDispatchMode(raw) {
  return raw === 'pinned' ? 'pinned' : 'auto';
}

function canvasNormalizeStep(step, stage, taskType = 'video') {
  const tt = canvasNormalizeTaskType(taskType);
  const validSet = tt === 'graphic' ? new Set(MANDATORY_GRAPHIC_STEPS) : CANVAS_STEPS;
  if (typeof step === 'string' && validSet.has(step)) return step;
  if (stage === 'brief') return tt === 'graphic' ? 'deconstruct' : 'script';
  if (typeof stage === 'string' && validSet.has(stage)) return stage;
  return tt === 'graphic' ? 'deconstruct' : 'script';
}

function canvasNormalizeQueueStatus(queueStatus, stage, status) {
  if (typeof queueStatus === 'string' && CANVAS_QUEUE_STATUSES.has(queueStatus)) return queueStatus;
  if (stage === 'done' || status === '已出片') return 'completed';
  if (stage === 'queued') return 'queued';
  return 'processing';
}

function canvasSanitizeGraphicMeta(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const sourceImages = Array.isArray(raw.sourceImages)
    ? raw.sourceImages.map((img, idx) => {
        if (typeof img === 'string') {
          const url = canvasSanitizeCoverUrl(img);
          return url ? { order: idx + 1, url, name: `orig-${idx + 1}` } : null;
        }
        if (!img || typeof img !== 'object') return null;
        const url = canvasSanitizeCoverUrl(img.url || img.src || '');
        const name = typeof img.name === 'string' ? img.name.trim().slice(0, 120) : `orig-${idx + 1}`;
        const sha256 = typeof img.sha256 === 'string' ? img.sha256.trim().slice(0, 64) : '';
        if (!url && !name) return null;
        return { order: Number.isSafeInteger(img.order) ? img.order : idx + 1, url, name, sha256 };
      }).filter(Boolean).slice(0, 20)
    : [];
  const variantCountNum = Number(raw.variantCount);
  const variantCount = Number.isFinite(variantCountNum) ? Math.max(1, Math.min(10, Math.round(variantCountNum))) : 3;
  return {
    sourceNoteId: typeof raw.sourceNoteId === 'string' ? raw.sourceNoteId.trim().slice(0, 80) : '',
    sourceImages,
    variantCount,
    targetTopic: typeof raw.targetTopic === 'string' ? raw.targetTopic.trim().slice(0, 200) : '',
    ratio34Verified: Boolean(raw.ratio34Verified),
    zeroAdVerified: Boolean(raw.zeroAdVerified),
    excelUrl: canvasSanitizeHttpUrl(raw.excelUrl),
    excelColumns: Array.isArray(raw.excelColumns) && raw.excelColumns.length
      ? raw.excelColumns.map(c => String(c || '').slice(0, 40)).slice(0, 6)
      : ['标题', '正文', '标签', '评论任务兼职', '兼职大号评论1', '兼职小号评论2'],
    deliverables: Array.isArray(raw.deliverables) ? raw.deliverables.slice(0, 30) : [],
    notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 2000) : ''
  };
}

function canvasSanitizeFeishuOrigin(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const threadId = typeof raw.threadId === 'string' ? raw.threadId.trim().slice(0, 80) : '';
  const messageId = typeof raw.messageId === 'string' ? raw.messageId.trim().slice(0, 80) : '';
  if (!threadId && !messageId) return null;
  return {
    chatId: typeof raw.chatId === 'string' ? raw.chatId.trim().slice(0, 80) : '',
    threadId,
    messageId,
    rootMessageId: typeof raw.rootMessageId === 'string' ? raw.rootMessageId.trim().slice(0, 80) : '',
    sender: typeof raw.sender === 'string' ? raw.sender.trim().slice(0, 60) : '',
    singleReplyGateway: typeof raw.singleReplyGateway === 'string' && raw.singleReplyGateway.trim()
      ? raw.singleReplyGateway.trim().slice(0, 40)
      : 'home-air',
    notifiedAt: typeof raw.notifiedAt === 'string' ? raw.notifiedAt.trim().slice(0, 40) : '',
    replyMessageId: typeof raw.replyMessageId === 'string' ? raw.replyMessageId.trim().slice(0, 80) : ''
  };
}

function canvasSanitizeArtifactManifest(raw) {
  if (!raw || typeof raw !== 'object') return { steps: {} };
  const stepsIn = raw.steps && typeof raw.steps === 'object' ? raw.steps : {};
  const steps = {};
  for (const [k, v] of Object.entries(stepsIn)) {
    if (!CANVAS_STEPS.has(k) || !v || typeof v !== 'object') continue;
    const files = Array.isArray(v.files)
      ? v.files.map(f => {
          if (!f || typeof f !== 'object') return null;
          const name = typeof f.name === 'string' ? f.name.trim().slice(0, 160) : '';
          if (!name) return null;
          return {
            name,
            role: typeof f.role === 'string' ? f.role.trim().slice(0, 40) : 'artifact',
            cloudUrl: canvasSanitizeHttpUrl(f.cloudUrl || f.url),
            gdrivePath: typeof f.gdrivePath === 'string' ? f.gdrivePath.trim().slice(0, 300) : '',
            sha256: typeof f.sha256 === 'string' ? f.sha256.trim().slice(0, 64) : '',
            bytes: Number.isFinite(Number(f.bytes)) && Number(f.bytes) >= 0 ? Math.round(Number(f.bytes)) : 0,
            width: Number.isFinite(Number(f.width)) && Number(f.width) >= 0 ? Math.round(Number(f.width)) : 0,
            height: Number.isFinite(Number(f.height)) && Number(f.height) >= 0 ? Math.round(Number(f.height)) : 0
          };
        }).filter(Boolean).slice(0, 30)
      : [];
    steps[k] = {
      completedAt: typeof v.completedAt === 'string' ? v.completedAt.slice(0, 40) : '',
      runnerId: typeof v.runnerId === 'string' ? v.runnerId.slice(0, 80) : '',
      leaseEpoch: Number.isSafeInteger(v.leaseEpoch) ? v.leaseEpoch : 0,
      verified: Boolean(v.verified),
      files
    };
  }
  return { steps };
}

function canvasMergeArtifactManifest(prevRaw, patchRaw) {
  const prev = canvasSanitizeArtifactManifest(prevRaw);
  const patch = canvasSanitizeArtifactManifest(patchRaw);
  const mergedSteps = { ...prev.steps };
  for (const [stepKey, stepData] of Object.entries(patch.steps)) {
    const existing = mergedSteps[stepKey];
    if (!existing) {
      mergedSteps[stepKey] = stepData;
      continue;
    }
    const fileMap = new Map();
    for (const f of existing.files || []) fileMap.set(`${f.role}::${f.name}`, f);
    for (const f of stepData.files || []) fileMap.set(`${f.role}::${f.name}`, f);
    mergedSteps[stepKey] = {
      completedAt: stepData.completedAt || existing.completedAt,
      runnerId: stepData.runnerId || existing.runnerId,
      leaseEpoch: stepData.leaseEpoch || existing.leaseEpoch,
      verified: stepData.verified || existing.verified,
      files: [...fileMap.values()].slice(0, 30)
    };
  }
  return { steps: mergedSteps };
}

function canonicalSortJson(value) {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map(canonicalSortJson);
  if (typeof value === 'object') {
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      if (value[key] === undefined) continue;
      sorted[key] = canonicalSortJson(value[key]);
    }
    return sorted;
  }
  return value;
}

function canvasSanitizeLayerPrioritySpec(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const interval = Number(src.carouselIntervalSec);
  const maxHold = Number(src.maxStaticBgHoldSec);
  return {
    separateBackgroundAndMotion: src.separateBackgroundAndMotion !== false,
    motionPriority: typeof src.motionPriority === 'string' && src.motionPriority.trim() ? src.motionPriority.trim().slice(0, 16) : 'P0',
    motionPriorityRank: Number.isFinite(Number(src.motionPriorityRank)) ? Math.max(1, Math.round(Number(src.motionPriorityRank))) : 1,
    bgCarouselPriority: typeof src.bgCarouselPriority === 'string' && src.bgCarouselPriority.trim() ? src.bgCarouselPriority.trim().slice(0, 16) : 'P0',
    bgCarouselPriorityRank: Number.isFinite(Number(src.bgCarouselPriorityRank)) ? Math.max(1, Math.round(Number(src.bgCarouselPriorityRank))) : 1,
    carouselIntervalSec: Number.isFinite(interval) && interval > 0 ? Math.min(8, Math.max(1.5, Math.round(interval * 10) / 10)) : 3.5,
    maxStaticBgHoldSec: Number.isFinite(maxHold) && maxHold > 0 ? Math.min(10, Math.max(2, Math.round(maxHold * 10) / 10)) : 4.5
  };
}

function canvasSanitizeMotionDeconstruction(raw, fallbackTitle = '') {
  const src = raw && typeof raw === 'object' ? raw : {};
  const str = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const layers = Array.isArray(src.layers) && src.layers.length
    ? src.layers.slice(0, 12).map((l, idx) => ({
        layerName: str(l?.layerName, 60) || `动效层${idx + 1}`,
        role: str(l?.role, 80) || 'UI/景深动态表达',
        priority: str(l?.priority, 16) || 'P0',
        enterTiming: str(l?.enterTiming, 40) || '0.00s',
        animationSpec: str(l?.animationSpec, 160) || '阻尼弹簧入场 + 局部放大',
        easingOrSpring: str(l?.easingOrSpring, 80) || 'spring(ω=14.5, ζ=0.72)',
        sfxSync: str(l?.sfxSync, 80) || 'whoosh/click ±16ms'
      }))
    : [
        { layerName: '顶层进度HUD层', role: '章节进度条与节点状态', priority: 'P0', enterTiming: '0.00s', animationSpec: '顶部由上及下滑入 + 金色进度流动', easingOrSpring: 'easeOutCubic', sfxSync: 'ding 卡点' },
        { layerName: '主舞台UI交互层', role: '数据卡片/终端/弹窗动效', priority: 'P0', enterTiming: '0.12s', animationSpec: '错峰弹簧弹出 + 光标波纹聚焦', easingOrSpring: 'spring(ω=14.5, ζ=0.72)', sfxSync: 'click/pop ±16ms' },
        { layerName: '转场与光效层', role: '切镜动势与微景深分离', priority: 'P0', enterTiming: '切镜前0.16s', animationSpec: '0.16s 横移/擦除转场（零叠化重影）', easingOrSpring: 'cubic-bezier(0.22,1,0.36,1)', sfxSync: 'whoosh/impact' }
      ];
  const keyMoments = Array.isArray(src.keyMoments)
    ? src.keyMoments.slice(0, 60).map((m, idx) => ({
        shotNo: str(m?.shotNo, 16) || `S${String(idx + 1).padStart(2, '0')}`,
        timecode: str(m?.timecode, 32) || '',
        visualCue: str(m?.visualCue, 160) || '',
        semanticIntent: str(m?.semanticIntent, 200) || '',
        motionType: str(m?.motionType, 80) || '由上及下弹簧动效',
        priority: str(m?.priority, 16) || 'P0',
        params: str(m?.params, 160) || 'spring(ω=14.5, ζ=0.72)'
      }))
    : [];
  const transSec = Number(src.targetTransitionSec);
  return {
    motionPriority: str(src.motionPriority, 16) || 'P0',
    benchmarkVisualLogic: str(src.benchmarkVisualLogic, 1500) || (fallbackTitle ? `围绕「${String(fallbackTitle).slice(0, 60)}」对标画面切镜节奏与语义重心拆解动效层级，动效独立于静态背景图优先驱动视线聚焦。` : '根据对标画面语义与节奏独立拆解动效层级、弹簧曲线与转场参数。'),
    targetTransitionSec: Number.isFinite(transSec) && transSec > 0 ? Math.min(2, Math.max(0.08, Math.round(transSec * 100) / 100)) : 0.18,
    layers,
    keyMoments
  };
}

function canvasSanitizeBackgroundCore(raw, fallbackTitle = '') {
  const src = raw && typeof raw === 'object' ? raw : {};
  const str = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const interval = Number(src.carouselIntervalSec);
  const maxHold = Number(src.maxHoldSec);
  const extractedKeywords = Array.isArray(src.extractedKeywords) && src.extractedKeywords.length
    ? [...new Set(src.extractedKeywords.map(k => str(String(k || ''), 40)).filter(Boolean))].slice(0, 30)
    : extractMaterialKeywordsServer(fallbackTitle).slice(0, 12);
  const searchSources = Array.isArray(src.searchSources) && src.searchSources.length
    ? src.searchSources.map(s => str(String(s || ''), 40)).filter(Boolean).slice(0, 8)
    : ['benchmarks_pool', 'media_videos', 'material_frames', 'everyinfra_media'];
  const slots = Array.isArray(src.slots)
    ? src.slots.slice(0, 60).map((s, idx) => ({
        shotNo: str(s?.shotNo, 16) || `S${String(idx + 1).padStart(2, '0')}`,
        duration: str(s?.duration, 32) || '',
        keywords: Array.isArray(s?.keywords) ? s.keywords.map(k => str(String(k || ''), 40)).filter(Boolean).slice(0, 12) : [],
        bgDesc: str(s?.bgDesc, 260) || '',
        matchedImageUrl: canvasSanitizeCoverUrl(s?.matchedImageUrl || ''),
        matchedTitle: str(s?.matchedTitle, 140) || '',
        matchedSource: str(s?.matchedSource, 40) || '',
        matchScore: Number.isFinite(Number(s?.matchScore)) ? Number(s.matchScore) : 0,
        carouselOrder: Number.isSafeInteger(Number(s?.carouselOrder)) ? Number(s.carouselOrder) : idx + 1,
        carouselSec: Number.isFinite(Number(s?.carouselSec)) && Number(s.carouselSec) > 0 ? Math.min(8, Math.max(1.5, Number(s.carouselSec))) : 3.5,
        status: str(s?.status, 24) || (s?.matchedImageUrl ? 'filled' : 'pending')
      }))
    : [];
  const candidateGallery = Array.isArray(src.candidateGallery)
    ? src.candidateGallery.slice(0, 40).map(c => ({
        id: str(c?.id, 80),
        title: str(c?.title, 140),
        imageUrl: canvasSanitizeCoverUrl(c?.imageUrl || c?.coverUrl || ''),
        source: str(c?.source, 40),
        score: Number.isFinite(Number(c?.score)) ? Number(c.score) : 0,
        keywordsMatched: Array.isArray(c?.keywordsMatched) ? c.keywordsMatched.map(k => str(String(k || ''), 40)).filter(Boolean).slice(0, 8) : []
      })).filter(c => c.imageUrl)
    : [];
  return {
    carouselPriority: str(src.carouselPriority, 16) || 'P0',
    carouselIntervalSec: Number.isFinite(interval) && interval > 0 ? Math.min(8, Math.max(1.5, Math.round(interval * 10) / 10)) : 3.5,
    maxHoldSec: Number.isFinite(maxHold) && maxHold > 0 ? Math.min(10, Math.max(2, Math.round(maxHold * 10) / 10)) : 4.5,
    autoKeywordExtract: src.autoKeywordExtract !== false,
    extractedKeywords,
    searchSources,
    slots,
    candidateGallery
  };
}

function canvasSanitizeRollArchitecture(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const str = (v, max = 160) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const tracks = Array.isArray(raw.tracks)
    ? raw.tracks.slice(0, 12).map(t => ({
        key: str(t?.key, 32),
        code: str(t?.code, 24),
        kind: str(t?.kind, 16),
        mode: str(t?.mode, 24),
        priority: str(t?.priority, 12),
        label: str(t?.label, 80),
        hint: str(t?.hint, 160)
      }))
    : [];
  const kn = raw.keyNodes && typeof raw.keyNodes === 'object' ? raw.keyNodes : {};
  const toSecs = arr => (Array.isArray(arr) ? arr.slice(0, 120).map(n => Number(n)).filter(n => Number.isFinite(n) && n >= 0) : []);
  return {
    standard: str(raw.standard, 40) || 'jianying_multi_track_v2',
    granularitySec: 1,
    durationSec: Math.max(1, Math.min(120, Number(raw.durationSec || 30))),
    tracks,
    continuousTracks: Array.isArray(raw.continuousTracks) ? raw.continuousTracks.slice(0, 10).map(x => str(String(x || ''), 24)) : ['A-Roll', 'E-Roll', 'F-Roll', 'VO', 'BGM'],
    triggerTracks: Array.isArray(raw.triggerTracks) ? raw.triggerTracks.slice(0, 10).map(x => str(String(x || ''), 24)) : ['B-Roll', 'C-Roll', 'D-Roll', 'R-Roll', 'SFX'],
    keyNodes: {
      sfxTriggerSecs: toSecs(kn.sfxTriggerSecs),
      carouselFlipSecs: toSecs(kn.carouselFlipSecs),
      textEnterSecs: toSecs(kn.textEnterSecs),
      textExitSecs: toSecs(kn.textExitSecs)
    },
    tokenBudget: raw.tokenBudget && typeof raw.tokenBudget === 'object' ? {
      durationSec: Number(raw.tokenBudget.durationSec || 30),
      contactSheetCount: Number(raw.tokenBudget.contactSheetCount || 2),
      totalEstimatedTokens: Number(raw.tokenBudget.totalEstimatedTokens || 0),
      savedPercent: Number(raw.tokenBudget.savedPercent || 85),
      summary: str(raw.tokenBudget.summary, 200)
    } : null
  };
}

function canvasSanitizeBeatSyncSpec(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const toNums = (arr, limit) => (Array.isArray(arr) ? arr.slice(0, limit).map(n => Number(n)).filter(n => Number.isFinite(n) && n >= 0) : []);
  const bpmNum = Number(raw.bpm || 120);
  return {
    engine: str(raw.engine, 40) || 'bpm-grid-predictor',
    mode: str(raw.mode, 32) || 'downbeat_cut',
    bpm: Number.isFinite(bpmNum) ? Math.min(200, Math.max(55, Math.round(bpmNum * 10) / 10)) : 120,
    meter: str(raw.meter, 16) || '4/4',
    durationSec: Math.max(1, Math.min(120, Number(raw.durationSec || 30))),
    beats: toNums(raw.beats, 320),
    downbeats: toNums(raw.downbeats, 120),
    onsets: toNums(raw.onsets, 240),
    sceneCuts: toNums(raw.sceneCuts, 120),
    secondBeats: Array.isArray(raw.secondBeats)
      ? raw.secondBeats.slice(0, 120).map(b => ({
          sec: Math.max(0, Math.min(120, Number(b?.sec || 0))),
          action: str(b?.action, 32),
          beatCue: str(b?.beatCue, 160),
          downbeats: toNums(b?.downbeats, 8),
          beats: toNums(b?.beats, 8)
        }))
      : [],
    cliCommand: str(raw.cliCommand, 300)
  };
}

function canvasSanitizeStoryboardGrid(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const mode = raw.gridMode === '9grid' ? '9grid' : '15grid';
  const cols = mode === '9grid' ? 3 : 5;
  const rows = 3;
  const cellsPerGrid = cols * rows;
  const segmentSec = Math.max(9, Math.min(15, Number(raw.segmentSec || (mode === '9grid' ? 9 : 15)) || 15));
  const totalDurationSec = Math.max(15, Math.min(300, Number(raw.totalDurationSec || 30) || 30));
  const groups = Array.isArray(raw.groups)
    ? raw.groups.slice(0, 20).map((g, gi) => ({
        groupIndex: Number.isSafeInteger(Number(g?.groupIndex)) ? Number(g.groupIndex) : gi + 1,
        timeRange: str(g?.timeRange, 32),
        startSec: Number(g?.startSec || 0),
        endSec: Number(g?.endSec || 0),
        cells: Array.isArray(g?.cells)
          ? g.cells.slice(0, 15).map((c, ci) => ({
              cellNo: Number.isSafeInteger(Number(c?.cellNo)) ? Number(c.cellNo) : ci + 1,
              secOffset: Number(c?.secOffset || 0),
              timecode: str(c?.timecode, 16),
              shotNo: str(c?.shotNo, 20),
              primaryRoll: str(c?.primaryRoll, 24),
              visualPrompt: str(c?.visualPrompt, 160),
              audioCue: str(c?.audioCue, 160),
              sfxCue: str(c?.sfxCue, 80),
              rRollNote: str(c?.rRollNote, 120),
              bgImageUrl: canvasSanitizeCoverUrl(c?.bgImageUrl || '')
            }))
          : []
      }))
    : [];
  const lv = raw.logicValidation && typeof raw.logicValidation === 'object' ? raw.logicValidation : {};
  return {
    gridMode: mode,
    cols,
    rows,
    cellsPerGrid,
    segmentSec,
    totalDurationSec,
    groupCount: Math.max(groups.length, Number(raw.groupCount || 1) || 1),
    selectedGroupIndex: Math.max(0, Number(raw.selectedGroupIndex || 0) || 0),
    approved: Boolean(raw.approved),
    renderedImageUrl: canvasSanitizeCoverUrl(raw.renderedImageUrl || ''),
    groups,
    logicValidation: {
      ok: lv.ok !== false,
      issueCount: Number(lv.issueCount || 0) || 0,
      p0Count: Number(lv.p0Count || 0) || 0,
      summary: str(lv.summary, 180)
    }
  };
}

function canvasSanitizeSecondTimeline(rows) {
  if (!Array.isArray(rows)) return [];
  const str = (v, max = 280) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  return rows.slice(0, 120).map((t, idx) => ({
    sec: Number.isFinite(Number(t?.sec)) ? Math.max(0, Math.min(120, Number(t.sec))) : idx,
    timeRange: str(t?.timeRange, 24),
    shotNo: str(t?.shotNo, 20) || 'S01',
    beatCue: str(t?.beatCue, 160),
    frameComposition: str(t?.frameComposition, 280),
    visualElements: str(t?.visualElements, 220),
    animationSpec: str(t?.animationSpec, 240),
    motionSpec: str(t?.motionSpec, 260),
    aRoll: str(t?.aRoll, 220),
    bRoll: str(t?.bRoll, 220),
    cRoll: str(t?.cRoll, 220),
    dRoll: str(t?.dRoll, 220),
    eRoll: str(t?.eRoll, 160),
    fRoll: str(t?.fRoll, 160),
    rRoll: str(t?.rRoll, 180),
    audioVO: str(t?.audioVO, 220),
    audioBGM: str(t?.audioBGM, 200),
    audioSFX: str(t?.audioSFX, 200),
    actionNote: str(t?.actionNote, 180)
  }));
}

function canvasSanitizeScriptTable(rows) {
  if (!Array.isArray(rows)) return [];
  const str = (v, max = 800) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  return rows.slice(0, 60).map((r, idx) => {
    const row = r && typeof r === 'object' ? r : {};
    const bgIn = row.backgroundLayer && typeof row.backgroundLayer === 'object' ? row.backgroundLayer : {};
    const motIn = row.motionLayer && typeof row.motionLayer === 'object' ? row.motionLayer : {};
    const bgImageUrl = canvasSanitizeCoverUrl(row.bgImageUrl || bgIn.imageUrl || row.refFrameUrl || '');
    const bgKeywordsRaw = Array.isArray(row.bgKeywords)
      ? row.bgKeywords
      : (Array.isArray(bgIn.keywords) ? bgIn.keywords : (typeof (row.bgKeywords || bgIn.keywords) === 'string' ? String(row.bgKeywords || bgIn.keywords).split(/[,，、\s]+/) : []));
    const bgKeywords = [...new Set(bgKeywordsRaw.map(k => str(String(k || ''), 40)).filter(Boolean))].slice(0, 12);
    const bgDesc = str(row.bgDesc || bgIn.desc || row.sceneDesc, 500);
    const carouselSecRaw = Number(row.bgCarouselSec ?? bgIn.carouselSec);
    const bgCarouselSec = Number.isFinite(carouselSecRaw) && carouselSecRaw > 0 ? Math.min(8, Math.max(1.5, Math.round(carouselSecRaw * 10) / 10)) : 3.5;
    const bgCarouselOrder = Number.isSafeInteger(Number(row.bgCarouselOrder ?? bgIn.carouselOrder)) ? Number(row.bgCarouselOrder ?? bgIn.carouselOrder) : idx + 1;
    const bgSource = str(row.bgSource || bgIn.source, 40) || (bgImageUrl ? 'manual' : '');

    const motionPriority = str(row.motionPriority || motIn.priority, 16) || 'P0';
    const motionHierarchy = str(row.motionHierarchy || motIn.hierarchy, 200) || '顶层进度HUD → 中层动态UI → 底层微景深';
    const motionRhythm = str(row.motionRhythm || motIn.rhythm, 240) || '0.0s 弹簧入场 → 局部放大聚焦 → 0.16s 干脆转场';
    const motionParams = str(row.motionParams || motIn.params, 200) || 'spring(ω=14.5, ζ=0.72) · 60fps';
    const uiMotionDesc = str(row.uiMotionDesc || row.motionDesc || motIn.desc, 500);

    return {
      ...row,
      shotNo: str(row.shotNo, 20) || `S${String(idx + 1).padStart(2, '0')}`,
      duration: str(row.duration, 40),
      shotScale: str(row.shotScale || row.frameRatioDesc, 160),
      frameRatioDesc: str(row.frameRatioDesc || row.shotScale, 160),
      sampleTimeSec: str(row.sampleTimeSec, 40),
      refFrameUrl: canvasSanitizeCoverUrl(row.refFrameUrl || bgImageUrl || ''),
      sceneDesc: bgDesc || str(row.sceneDesc, 500),
      speakerRole: str(row.speakerRole, 80),
      line: str(row.line || row.adaptedLine, 500),
      lipSyncNote: str(row.lipSyncNote, 160),
      musicCue: str(row.musicCue, 240),
      uiMotionDesc,
      motionDesc: uiMotionDesc,
      tuneNote: str(row.tuneNote, 200),
      combinedPrompt: str(row.combinedPrompt, 800),
      bgDesc,
      bgKeywords,
      bgImageUrl,
      bgCarouselSec,
      bgCarouselOrder,
      bgSource,
      motionPriority,
      motionHierarchy,
      motionRhythm,
      motionParams,
      backgroundLayer: {
        desc: bgDesc,
        keywords: bgKeywords,
        imageUrl: bgImageUrl,
        carouselSec: bgCarouselSec,
        carouselOrder: bgCarouselOrder,
        source: bgSource
      },
      motionLayer: {
        priority: motionPriority,
        hierarchy: motionHierarchy,
        rhythm: motionRhythm,
        params: motionParams,
        desc: uiMotionDesc
      }
    };
  });
}

function buildCanonicalDispatchEnvelope(p = {}) {
  const taskType = canvasNormalizeTaskType(p.taskType);
  const gates = p.gates && typeof p.gates === 'object' ? p.gates : {};
  return canonicalSortJson({
    id: String(p.id || ''),
    title: String(p.title || ''),
    workDate: String(p.workDate || ''),
    groupName: String(p.groupName || ''),
    taskType,
    dispatchMode: canvasNormalizeDispatchMode(p.dispatchMode),
    targetRunnerId: String(p.targetRunnerId || ''),
    stage: String(p.stage || ''),
    queueStatus: String(p.queueStatus || ''),
    currentStep: String(p.currentStep || ''),
    aspect: String(p.aspect || (taskType === 'graphic' ? '3:4' : '9:16')),
    benchmark: String(p.benchmark || ''),
    productName: String(p.productName || ''),
    notes: String(p.notes || ''),
    sourceUrl: String(p.sourceUrl || ''),
    sourceCoverUrl: String(p.sourceCoverUrl || ''),
    sourceLikes: p.sourceLikes ?? null,
    sourcePlatform: String(p.sourcePlatform || ''),
    sourceAuthor: String(p.sourceAuthor || ''),
    voiceSpec: String(p.voiceSpec || ''),
    voiceTrack: p.voiceTrack || null,
    bgmTrack: p.bgmTrack || null,
    skillsUsed: Array.isArray(p.skillsUsed) ? p.skillsUsed : [],
    requiredSteps: Array.isArray(p.requiredSteps) ? p.requiredSteps : (taskType === 'graphic' ? [...MANDATORY_GRAPHIC_STEPS] : [...MANDATORY_CANVAS_STEPS]),
    gates: {
      scriptApproved: Boolean(gates.scriptApproved),
      imagesApproved: Boolean(gates.imagesApproved),
      videoReady: Boolean(gates.videoReady)
    },
    layerPrioritySpec: canvasSanitizeLayerPrioritySpec(p.layerPrioritySpec),
    motionDeconstruction: canvasSanitizeMotionDeconstruction(p.motionDeconstruction, p.title || ''),
    backgroundCore: canvasSanitizeBackgroundCore(p.backgroundCore, p.title || ''),
    scriptTable: canvasSanitizeScriptTable(p.scriptTable),
    embedHiCreator: canvasNormalizeEmbedHiCreator(p.embedHiCreator),
    selectionBrief: canvasSanitizeSelectionBrief(p.selectionBrief),
    scriptPlan: canvasSanitizeScriptPlan(p.scriptPlan),
    rollArchitecture: canvasSanitizeRollArchitecture(p.rollArchitecture),
    beatSyncSpec: canvasSanitizeBeatSyncSpec(p.beatSyncSpec),
    secondTimeline: canvasSanitizeSecondTimeline(p.secondTimeline),
    storyboardGrid: canvasSanitizeStoryboardGrid(p.storyboardGrid),
    nodes: Array.isArray(p.nodes) ? p.nodes : [],
    edges: Array.isArray(p.edges) ? p.edges : [],
    graphicMeta: canvasSanitizeGraphicMeta(p.graphicMeta),
    feishuOrigin: canvasSanitizeFeishuOrigin(p.feishuOrigin),
    directorBriefPath: String(p.directorBriefPath || ''),
    handoffJsonPath: String(p.handoffJsonPath || '')
  });
}

async function computeEnvelopeSha256(envelope) {
  const bytes = new TextEncoder().encode(JSON.stringify(canonicalSortJson(envelope)));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

async function stampDispatchEnvelope(project, prev = null) {
  const envelope = buildCanonicalDispatchEnvelope(project);
  const sha = await computeEnvelopeSha256(envelope);
  const prevSha = prev?.envelopeSha256 || '';
  const prevVer = Number.isSafeInteger(prev?.envelopeVersion) ? prev.envelopeVersion : (Number.isSafeInteger(project.envelopeVersion) ? project.envelopeVersion : 1);
  const nextVer = prev ? (prevSha && prevSha !== sha ? prevVer + 1 : prevVer) : Math.max(1, prevVer);
  return {
    ...project,
    envelopeVersion: nextVer,
    envelopeSha256: sha
  };
}

function canvasSanitizeHttpUrl(raw) {
  const s = typeof raw === 'string' ? raw.trim().slice(0, 1000) : '';
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : '';
}

function canvasSanitizeCoverUrl(raw) {
  const s = typeof raw === 'string' ? raw.trim().slice(0, 1000) : '';
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^\/ip\/[A-Za-z0-9_./%-]+$/.test(s)) return s;
  return '';
}

function canvasNonNegNum(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function canvasSanitizeUsage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  if (raw.tokensIn !== undefined && raw.tokensIn !== null) out.tokensIn = Math.round(canvasNonNegNum(raw.tokensIn, 0));
  if (raw.tokensOut !== undefined && raw.tokensOut !== null) out.tokensOut = Math.round(canvasNonNegNum(raw.tokensOut, 0));
  if (raw.totalTokens !== undefined && raw.totalTokens !== null) out.totalTokens = Math.round(canvasNonNegNum(raw.totalTokens, 0));
  if (raw.apiCalls !== undefined && raw.apiCalls !== null) out.apiCalls = Math.round(canvasNonNegNum(raw.apiCalls, 0));
  if (raw.flowCredits !== undefined && raw.flowCredits !== null) out.flowCredits = canvasNonNegNum(raw.flowCredits, 0);
  if (raw.geminiCalls !== undefined && raw.geminiCalls !== null) out.geminiCalls = Math.round(canvasNonNegNum(raw.geminiCalls, 0));
  if (raw.minimaxChars !== undefined && raw.minimaxChars !== null) out.minimaxChars = Math.round(canvasNonNegNum(raw.minimaxChars, 0));
  if (raw.chanjingBeans !== undefined && raw.chanjingBeans !== null) out.chanjingBeans = canvasNonNegNum(raw.chanjingBeans, 0);
  if (raw.costUsd !== undefined && raw.costUsd !== null) out.costUsd = canvasNonNegNum(raw.costUsd, 0);
  if (raw.costCny !== undefined && raw.costCny !== null) out.costCny = canvasNonNegNum(raw.costCny, 0);
  if (raw.googleUltraIncluded !== undefined) out.googleUltraIncluded = Boolean(raw.googleUltraIncluded);
  if (raw.creditsConfirmed !== undefined) out.creditsConfirmed = Boolean(raw.creditsConfirmed);
  if (typeof raw.creditsNote === 'string' && raw.creditsNote.trim()) out.creditsNote = raw.creditsNote.trim().slice(0, 160);
  return Object.keys(out).length ? out : null;
}

async function canvasSchema(db) {
  if (canvasReadyDatabases.has(db)) return;
  await db.batch([
    "CREATE TABLE IF NOT EXISTS canvas_projects(id TEXT PRIMARY KEY,title TEXT NOT NULL,work_date TEXT NOT NULL DEFAULT '',group_name TEXT NOT NULL DEFAULT '视频画布',stage TEXT NOT NULL DEFAULT 'script',status TEXT NOT NULL DEFAULT '进行中',linked_video_id TEXT NOT NULL DEFAULT '',payload_json TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    'CREATE INDEX IF NOT EXISTS canvas_projects_recent ON canvas_projects(work_date DESC, updated_at DESC, id DESC)',
    "CREATE TABLE IF NOT EXISTS dispatch_events(id TEXT PRIMARY KEY,project_id TEXT NOT NULL,event_type TEXT NOT NULL,runner_id TEXT NOT NULL DEFAULT '',lease_epoch INTEGER NOT NULL DEFAULT 0,step_key TEXT NOT NULL DEFAULT '',envelope_sha256 TEXT NOT NULL DEFAULT '',payload_json TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    'CREATE INDEX IF NOT EXISTS idx_dispatch_events_project_time ON dispatch_events(project_id, created_at DESC)'
  ].map(sql => db.prepare(sql)));
  const alterCols = [
    "ALTER TABLE canvas_projects ADD COLUMN task_type TEXT NOT NULL DEFAULT 'video'",
    "ALTER TABLE canvas_projects ADD COLUMN dispatch_mode TEXT NOT NULL DEFAULT 'auto'",
    "ALTER TABLE canvas_projects ADD COLUMN target_runner_id TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE canvas_projects ADD COLUMN lease_epoch INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE canvas_projects ADD COLUMN envelope_version INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE canvas_projects ADD COLUMN envelope_sha256 TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE canvas_projects ADD COLUMN artifact_manifest_json TEXT NOT NULL DEFAULT '{}'",
    "ALTER TABLE canvas_projects ADD COLUMN graphic_meta_json TEXT NOT NULL DEFAULT '{}'"
  ];
  for (const sql of alterCols) {
    try { await db.prepare(sql).run(); } catch { /* ignore duplicate column */ }
  }
  canvasReadyDatabases.add(db);
}

function canvasSanitizeSkillsUsed(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map(x => String(x || '').trim().slice(0, 80)).filter(Boolean).slice(0, 16);
}

const DEFAULT_PINNED_VOICE_TRACK = {
  id: 'male-qn-jingying-jingpin',
  name: '精英青年音色-beta',
  lang: '中文',
  gender: '男声',
  scene: '商业干货/个人IP',
  pinned: true,
  speed: 1.14
};

const DEFAULT_PROCESSING_BGM_POOL = [
  { id: 'bgm-0505', title: 'Plukx - Anyone can play guitar', artist: 'Plukx', style: '科技极简干货', mood: '清爽干货', durationText: '01:00', audioUrl: 'https://archive.org/download/IEAAP12/12Plukx-AnyoneCanPlayGuitar.mp3' },
  { id: 'bgm-0001', title: 'April Showers', artist: 'ProleteR', style: 'Lo-Fi 轻松律动', mood: '松弛律动', durationText: '04:29', audioUrl: 'https://archive.org/download/DWK123/ProleteR_-_01_-_April_Showers.mp3' },
  { id: 'bgm-0227', title: 'autoscopy', artist: 'Keiichi Nosaka', style: '暗黑质感卡点', mood: '暗黑高密', durationText: '04:39', audioUrl: 'https://archive.org/download/Works_for_MySpace/01_autoscopy.mp3' },
  { id: 'bgm-0094', title: 'today i go for the gusto', artist: '3x!13', style: '抖音爆款节奏', mood: '节奏卡点', durationText: '03:56', audioUrl: 'https://archive.org/download/3x13_-_a_summer_spent_inside/3x.13_-_a_summer_spent_inside_-_cd1_02_-_gusto.mp3' },
  { id: 'bgm-0624', title: 'Laws', artist: 'East Forest', style: '治愈轻音乐钢琴', mood: '治愈舒缓', durationText: '04:20', audioUrl: 'https://archive.org/download/EastForest-TheEducationOfTheIndividualSoul/0110Laws.mp3' }
];

function canvasSanitizeVoiceTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim().slice(0, 80) : '';
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : '';
  if (!id && !name) return null;
  const spd = Number(raw.speed);
  return {
    id,
    name: name || id || '固定男声',
    lang: typeof raw.lang === 'string' && raw.lang.trim() ? raw.lang.trim().slice(0, 24) : '中文',
    gender: typeof raw.gender === 'string' && raw.gender.trim() ? raw.gender.trim().slice(0, 24) : '男声',
    scene: typeof raw.scene === 'string' ? raw.scene.trim().slice(0, 60) : '商业干货/个人IP',
    pinned: Boolean(raw.pinned),
    speed: Number.isFinite(spd) && spd >= 0.5 && spd <= 2.0 ? Math.round(spd * 100) / 100 : 1.0
  };
}

function canvasSanitizeBgmTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 120) : '';
  const audioUrl = canvasSanitizeHttpUrl(raw.audioUrl);
  if (!title && !audioUrl) return null;
  return {
    id: typeof raw.id === 'string' ? raw.id.trim().slice(0, 40) : '',
    title: title || '默认轻音乐',
    artist: typeof raw.artist === 'string' ? raw.artist.trim().slice(0, 80) : '',
    style: typeof raw.style === 'string' ? raw.style.trim().slice(0, 40) : '科技极简干货',
    durationText: typeof raw.durationText === 'string' ? raw.durationText.trim().slice(0, 16) : '',
    audioUrl
  };
}

function pickDefaultBgmTrack(bgmDoc, contextText = '') {
  const hay = String(contextText || '').toLowerCase();
  let preferredStyle = 'Lo-Fi 轻松律动';
  if (/暗黑|编程|agent|代码|claude|deepseek|技术|硬核|excel|看板/.test(hay)) preferredStyle = '科技极简干货';
  else if (/爆款|变现|流量|节奏|卡点|带货/.test(hay)) preferredStyle = '抖音爆款节奏';
  else if (/治愈|故事|日常|情感|宠物|猫/.test(hay)) preferredStyle = '治愈轻音乐钢琴';
  const items = Array.isArray(bgmDoc?.items) && bgmDoc.items.length ? bgmDoc.items : DEFAULT_PROCESSING_BGM_POOL;
  const match = items.find(t => t.style === preferredStyle && t.audioUrl) ||
    DEFAULT_PROCESSING_BGM_POOL.find(t => t.style === preferredStyle) ||
    items[0] ||
    DEFAULT_PROCESSING_BGM_POOL[0];
  return canvasSanitizeBgmTrack(match);
}

function canvasNormalizeEmbedHiCreator(val) {
  if (val === true) return true;
  if (val === false) return false;
  return null;
}

const SELECTION_TIER_VALUES = new Set(['', 'S', 'A', 'B']);
const SELECTION_DECISION_VALUES = new Set(['pending', 'approved_script', 'preserve_script', 'approved_video', 'hold']);

function canvasSanitizeSelectionBrief(raw = null) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const tierRaw = String(src.tier || '').trim().toUpperCase();
  const decisionRaw = String(src.decision || '').trim();
  return {
    tier: SELECTION_TIER_VALUES.has(tierRaw) ? tierRaw : '',
    series: typeof src.series === 'string' ? src.series.trim().slice(0, 60) : '',
    hookAngle: typeof src.hookAngle === 'string' ? src.hookAngle.trim().slice(0, 200) : '',
    targetAudience: typeof src.targetAudience === 'string' ? src.targetAudience.trim().slice(0, 120) : '',
    selectionNote: typeof src.selectionNote === 'string' ? src.selectionNote.trim().slice(0, 400) : '',
    decision: SELECTION_DECISION_VALUES.has(decisionRaw) ? decisionRaw : 'pending',
    reviewedAt: typeof src.reviewedAt === 'string' ? src.reviewedAt.trim().slice(0, 40) : ''
  };
}

function canvasSanitizeScriptPlan(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const coverIn = raw.coverSpec && typeof raw.coverSpec === 'object' ? raw.coverSpec : {};
  const copyIn = raw.publishCopy && typeof raw.publishCopy === 'object' ? raw.publishCopy : {};
  const tags = Array.isArray(copyIn.tags)
    ? copyIn.tags.map(t => String(t || '').trim().slice(0, 40)).filter(Boolean).slice(0, 16)
    : [];
  const plan = {
    theme: typeof raw.theme === 'string' ? raw.theme.trim().slice(0, 200) : '',
    hookStrategy: typeof raw.hookStrategy === 'string' ? raw.hookStrategy.trim().slice(0, 600) : '',
    hiCreatorPlan: typeof raw.hiCreatorPlan === 'string' ? raw.hiCreatorPlan.trim().slice(0, 600) : '',
    fullVoiceover: typeof raw.fullVoiceover === 'string' ? raw.fullVoiceover.trim().slice(0, 4000) : '',
    reconstructedAt: typeof raw.reconstructedAt === 'string' ? raw.reconstructedAt.trim().slice(0, 40) : '',
    coverSpec: {
      headline: typeof coverIn.headline === 'string' ? coverIn.headline.trim().slice(0, 80) : '',
      subline: typeof coverIn.subline === 'string' ? coverIn.subline.trim().slice(0, 120) : '',
      style: typeof coverIn.style === 'string' ? coverIn.style.trim().slice(0, 120) : ''
    },
    publishCopy: {
      douyinTitle: typeof copyIn.douyinTitle === 'string' ? copyIn.douyinTitle.trim().slice(0, 200) : '',
      xhsTitle: typeof copyIn.xhsTitle === 'string' ? copyIn.xhsTitle.trim().slice(0, 200) : '',
      tags,
      pinnedComment: typeof copyIn.pinnedComment === 'string' ? copyIn.pinnedComment.trim().slice(0, 600) : ''
    }
  };
  const hasAny = Boolean(plan.theme || plan.hookStrategy || plan.hiCreatorPlan || plan.fullVoiceover || plan.coverSpec.headline || plan.publishCopy.douyinTitle);
  return hasAny ? plan : null;
}

function inferDefaultSkillsForProject(p = {}) {
  if (p.taskType === 'graphic') {
    return ['skill-1', 'herness', 'xhs-34-layout', 'excel-6col-delivery'];
  }
  const hay = `${p.title || ''} ${p.activeModel || ''} ${p.groupName || ''} ${p.stepNote || ''}`.toLowerCase();
  const set = new Set(['video-1to1-iteration-engine', 'herness']);
  if (/remotion|60fps|代码动效|标杆/.test(hay)) set.add('remotion-best-practices');
  if (/veo|flow|图生视频/.test(hay) || !/remotion/.test(hay)) set.add('google-flow-veo');
  set.add('gemini-image-gen');
  set.add('minimax-male-tts');
  set.add('guizang-social-card');
  set.add('bgm-light-music-2000');
  return [...set];
}

function canvasFormatProject(row) {
  if (!row) return null;
  let parsed = {};
  try {
    parsed = JSON.parse(row.payload_json || '{}') || {};
  } catch {
    parsed = {};
  }
  const taskType = canvasNormalizeTaskType(parsed.taskType || row.task_type);
  const dispatchMode = canvasNormalizeDispatchMode(parsed.dispatchMode || row.dispatch_mode);
  const targetRunnerId = typeof (parsed.targetRunnerId ?? row.target_runner_id) === 'string'
    ? String(parsed.targetRunnerId ?? row.target_runner_id).trim().slice(0, 80)
    : '';
  const leaseEpoch = Number.isSafeInteger(Number(parsed.leaseEpoch ?? row.lease_epoch))
    ? Math.max(0, Number(parsed.leaseEpoch ?? row.lease_epoch))
    : 0;
  const envelopeVersion = Number.isSafeInteger(Number(parsed.envelopeVersion ?? row.envelope_version))
    ? Math.max(1, Number(parsed.envelopeVersion ?? row.envelope_version))
    : 1;
  const envelopeSha256 = typeof (parsed.envelopeSha256 ?? row.envelope_sha256) === 'string'
    ? String(parsed.envelopeSha256 ?? row.envelope_sha256).trim().slice(0, 64)
    : '';
  let rowManifest = {};
  try { rowManifest = row.artifact_manifest_json ? JSON.parse(row.artifact_manifest_json) : {}; } catch { rowManifest = {}; }
  let rowGraphicMeta = {};
  try { rowGraphicMeta = row.graphic_meta_json ? JSON.parse(row.graphic_meta_json) : {}; } catch { rowGraphicMeta = {}; }
  const gates = parsed.gates && typeof parsed.gates === 'object' ? parsed.gates : {};
  const stage = CANVAS_STAGES.has(row.stage) ? row.stage : (taskType === 'graphic' ? 'deconstruct' : 'script');
  const status = row.status || '进行中';
  const queueOrder = Number.isSafeInteger(parsed.queueOrder) ? parsed.queueOrder : 1000;
  const expectedSteps = taskType === 'graphic' ? MANDATORY_GRAPHIC_STEPS : MANDATORY_CANVAS_STEPS;
  return {
    ...parsed,
    id: row.id,
    title: row.title,
    workDate: mediaDeriveWorkDate(row.work_date, row.id, row.created_at),
    groupName: row.group_name || (taskType === 'graphic' ? '小红书图文' : '视频画布'),
    taskType,
    dispatchMode,
    targetRunnerId,
    leaseEpoch,
    envelopeVersion,
    envelopeSha256,
    artifactManifest: canvasSanitizeArtifactManifest(parsed.artifactManifest || rowManifest),
    graphicMeta: taskType === 'graphic' ? canvasSanitizeGraphicMeta(parsed.graphicMeta || rowGraphicMeta) : (parsed.graphicMeta ? canvasSanitizeGraphicMeta(parsed.graphicMeta) : {}),
    feishuOrigin: canvasSanitizeFeishuOrigin(parsed.feishuOrigin),
    stage,
    status,
    linkedVideoId: row.linked_video_id || '',
    queueStatus: canvasNormalizeQueueStatus(parsed.queueStatus, stage, status),
    queueOrder,
    currentStep: canvasNormalizeStep(parsed.currentStep, stage, taskType),
    stepNote: typeof parsed.stepNote === 'string' ? parsed.stepNote.slice(0, 240) : '',
    activeModel: typeof parsed.activeModel === 'string' ? parsed.activeModel.slice(0, 100) : '',
    activeApi: typeof parsed.activeApi === 'string' ? parsed.activeApi.slice(0, 160) : '',
    sourceUrl: canvasSanitizeHttpUrl(parsed.sourceUrl),
    sourceCoverUrl: canvasSanitizeCoverUrl(parsed.sourceCoverUrl || parsed.coverUrl),
    sourceLikes: Number.isSafeInteger(parsed.sourceLikes) && parsed.sourceLikes >= 0 ? parsed.sourceLikes : null,
    sourcePlatform: typeof parsed.sourcePlatform === 'string' ? parsed.sourcePlatform.slice(0, 40) : '',
    sourceAuthor: typeof parsed.sourceAuthor === 'string' ? parsed.sourceAuthor.slice(0, 100) : '',
    usageMetrics: canvasSanitizeUsage(parsed.usageMetrics),
    startedAt: typeof parsed.startedAt === 'string' ? parsed.startedAt.slice(0, 40) : '',
    completedAt: typeof parsed.completedAt === 'string' ? parsed.completedAt.slice(0, 40) : '',
    conversationId: typeof parsed.conversationId === 'string' ? parsed.conversationId.slice(0, 80) : '',
    directorBriefPath: typeof parsed.directorBriefPath === 'string' ? parsed.directorBriefPath.slice(0, 400) : '',
    handoffJsonPath: typeof parsed.handoffJsonPath === 'string' ? parsed.handoffJsonPath.slice(0, 400) : '',
    stage1ConvId: typeof parsed.stage1ConvId === 'string' ? parsed.stage1ConvId.slice(0, 80) : '',
    stage2ConvId: typeof parsed.stage2ConvId === 'string' ? parsed.stage2ConvId.slice(0, 80) : '',
    directorApprovedAt: typeof parsed.directorApprovedAt === 'string' ? parsed.directorApprovedAt.slice(0, 40) : '',
    localVideoPath: typeof parsed.localVideoPath === 'string' ? parsed.localVideoPath.slice(0, 400) : '',
    claimedBy: typeof parsed.claimedBy === 'string' ? parsed.claimedBy.slice(0, 80) : '',
    claimedAlias: typeof parsed.claimedAlias === 'string' && parsed.claimedAlias ? parsed.claimedAlias.slice(0, 80) : (parsed.claimedBy ? resolveDefaultRunnerAlias(parsed.claimedBy, parsed.claimedBy) : ''),
    claimedConvId: typeof parsed.claimedConvId === 'string' ? parsed.claimedConvId.slice(0, 80) : '',
    claimedConvTitle: typeof parsed.claimedConvTitle === 'string' ? parsed.claimedConvTitle.slice(0, 120) : '',
    claimedAt: typeof parsed.claimedAt === 'string' ? parsed.claimedAt.slice(0, 40) : '',
    leaseExpiresAt: typeof parsed.leaseExpiresAt === 'string' ? parsed.leaseExpiresAt.slice(0, 40) : '',
    runnerState: typeof parsed.runnerState === 'string' ? parsed.runnerState.slice(0, 32) : '',
    claimedStep: typeof parsed.claimedStep === 'string' ? parsed.claimedStep.slice(0, 40) : '',
    lastLog: typeof parsed.lastLog === 'string' ? parsed.lastLog.slice(0, 400) : '',
    needsApproval: Boolean(parsed.needsApproval),
    skillsUsed: canvasSanitizeSkillsUsed(parsed.skillsUsed).length ? canvasSanitizeSkillsUsed(parsed.skillsUsed) : inferDefaultSkillsForProject({ ...parsed, taskType }),
    requiredSteps: Array.isArray(parsed.requiredSteps) && parsed.requiredSteps.length === expectedSteps.length
      ? parsed.requiredSteps
      : [...expectedSteps],
    bgmTrack: canvasSanitizeBgmTrack(parsed.bgmTrack),
    voiceTrack: canvasSanitizeVoiceTrack(parsed.voiceTrack),
    characterSpec: parsed.characterSpec && typeof parsed.characterSpec === 'object' ? parsed.characterSpec : { mode: 'single', castCount: 1, lipSyncRule: '单人旁白限定嘴型' },
    sliceSpec: parsed.sliceSpec && typeof parsed.sliceSpec === 'object' ? parsed.sliceSpec : { totalDurationSec: 30, sliceSec: 5, sampleSec: 3, maxSliceSec: 15 },
    audioTrackMode: typeof parsed.audioTrackMode === 'string' && parsed.audioTrackMode ? parsed.audioTrackMode.slice(0, 40) : 'continuous_full_track',
    layerPrioritySpec: canvasSanitizeLayerPrioritySpec(parsed.layerPrioritySpec),
    motionDeconstruction: canvasSanitizeMotionDeconstruction(parsed.motionDeconstruction, row.title),
    backgroundCore: canvasSanitizeBackgroundCore(parsed.backgroundCore, row.title),
    scriptTable: canvasSanitizeScriptTable(parsed.scriptTable),
    embedHiCreator: canvasNormalizeEmbedHiCreator(parsed.embedHiCreator),
    selectionBrief: canvasSanitizeSelectionBrief(parsed.selectionBrief),
    scriptPlan: canvasSanitizeScriptPlan(parsed.scriptPlan),
    rollArchitecture: canvasSanitizeRollArchitecture(parsed.rollArchitecture),
    beatSyncSpec: canvasSanitizeBeatSyncSpec(parsed.beatSyncSpec),
    secondTimeline: canvasSanitizeSecondTimeline(parsed.secondTimeline),
    storyboardGrid: canvasSanitizeStoryboardGrid(parsed.storyboardGrid),
    gates: {
      scriptApproved: Boolean(gates.scriptApproved),
      imagesApproved: Boolean(gates.imagesApproved),
      videoReady: Boolean(gates.videoReady)
    },
    nodes: Array.isArray(parsed.nodes) ? parsed.nodes : [],
    edges: Array.isArray(parsed.edges) ? parsed.edges : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

const CANVAS_HEAVY_FIELDS = [
  'scriptTable',
  'secondTimeline',
  'backgroundCore',
  'nodes',
  'edges',
  'motionDeconstruction',
  'beatSyncSpec',
  'artifactManifest',
  'dispatchEnvelope',
  'rollArchitecture',
  'storyboardGrid',
  'layerPrioritySpec',
  'scriptPlan'
];
function summarizeCanvasProject(p) {
  if (!p || typeof p !== 'object') return p;
  const out = { ...p, _summary: true };
  out.scriptTableCount = Array.isArray(p.scriptTable) ? p.scriptTable.length : Number(p.scriptTableCount || 0);
  out.secondTimelineCount = Array.isArray(p.secondTimeline) ? p.secondTimeline.length : Number(p.secondTimelineCount || 0);
  out.nodesCount = Array.isArray(p.nodes) ? p.nodes.length : Number(p.nodesCount || 0);
  out.edgesCount = Array.isArray(p.edges) ? p.edges.length : Number(p.edgesCount || 0);
  out.storyboardGridCount = Array.isArray(p.storyboardGrid) ? p.storyboardGrid.length : Number(p.storyboardGridCount || 0);
  for (const k of CANVAS_HEAVY_FIELDS) delete out[k];
  return out;
}

async function handleCanvas(request, env, url) {
  if (useGdriveStore(env)) return handleCanvasGdrive(request, env, url);
  await canvasSchema(env.DB);
  const route = url.pathname.slice(CANVAS_PREFIX.length);

  if (route === '/projects' && request.method === 'GET') {
    const res = await env.DB.prepare('SELECT * FROM canvas_projects').all();
    const projects = (res.results || []).map(canvasFormatProject).sort((a, b) =>
      String(b.workDate).localeCompare(String(a.workDate)) ||
      String(b.updatedAt).localeCompare(String(a.updatedAt)) ||
      String(b.id).localeCompare(String(a.id))
    );
    if (url.searchParams.get('summary') === '1') {
      return response({ projects: projects.map(summarizeCanvasProject), summary: true });
    }
    return response({ projects });
  }

  if (route.startsWith('/projects/') && route.endsWith('/dispatch') && request.method === 'GET') {
    const id = decodeURIComponent(route.slice('/projects/'.length, -'/dispatch'.length));
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const row = await env.DB.prepare('SELECT * FROM canvas_projects WHERE id=?').bind(id).first();
    if (!row) return response({ error: 'NOT_FOUND' }, 404);
    const project = await stampDispatchEnvelope(canvasFormatProject(row));
    const events = await loadDispatchEventsD1(env.DB, id);
    return response({
      ok: true,
      projectId: project.id,
      taskType: project.taskType,
      dispatchMode: project.dispatchMode,
      targetRunnerId: project.targetRunnerId,
      claimedBy: project.claimedBy,
      leaseEpoch: project.leaseEpoch,
      envelopeVersion: project.envelopeVersion,
      envelopeSha256: project.envelopeSha256,
      envelope: buildCanonicalDispatchEnvelope(project),
      artifactManifest: project.artifactManifest,
      graphicMeta: project.graphicMeta,
      events
    });
  }

  if (route.startsWith('/projects/') && !route.endsWith('/dispatch') && request.method === 'GET') {
    const id = decodeURIComponent(route.slice('/projects/'.length));
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const row = await env.DB.prepare('SELECT * FROM canvas_projects WHERE id=?').bind(id).first();
    if (!row) return response({ error: 'NOT_FOUND' }, 404);
    return response({ ok: true, project: canvasFormatProject(row) });
  }

  const authError = mediaAuthorizeWrite(request, url);
  if (authError) return authError;

  if (route === '/projects' && request.method === 'POST') {
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
      return response({ error: 'INVALID_CONTENT_TYPE' }, 415);
    }
    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > CANVAS_MAX_BYTES) {
      return response({ error: 'PAYLOAD_TOO_LARGE', message: '画布数据体积超限（上限 500 KB）' }, 413);
    }
    const rawText = await request.text();
    if (rawText.length > CANVAS_MAX_BYTES) {
      return response({ error: 'PAYLOAD_TOO_LARGE', message: '画布数据体积超限（上限 500 KB）' }, 413);
    }
    let body;
    try { body = JSON.parse(rawText); } catch { return response({ error: 'INVALID_JSON' }, 400); }

    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    if (!title || title.length > 160) {
      return response({ error: 'INVALID_CANVAS', message: '画布项目标题无效（1-160字）' }, 400);
    }
    if (!Array.isArray(body.nodes) || body.nodes.length > 100 || !Array.isArray(body.edges) || body.edges.length > 200) {
      return response({ error: 'INVALID_CANVAS', message: '画布节点（≤100）或连线（≤200）格式无效' }, 400);
    }

    const id = typeof body.id === 'string' && body.id.trim()
      ? (MEDIA_ID_RE.test(body.id.trim()) ? body.id.trim() : '')
      : 'cp-' + crypto.randomUUID();
    if (!id) {
      return response({ error: 'INVALID_ID', message: '画布项目 ID 格式无效' }, 400);
    }

    const existingRow = await env.DB.prepare('SELECT * FROM canvas_projects WHERE id=?').bind(id).first();
    const prev = existingRow ? canvasFormatProject(existingRow) : null;
    const taskType = canvasNormalizeTaskType(body.taskType ?? prev?.taskType);
    const dispatchMode = canvasNormalizeDispatchMode(body.dispatchMode ?? prev?.dispatchMode);
    const targetRunnerId = typeof (body.targetRunnerId ?? prev?.targetRunnerId) === 'string'
      ? String(body.targetRunnerId ?? prev?.targetRunnerId).trim().slice(0, 80)
      : '';
    const workDate = mediaDeriveWorkDate(body.workDate, id, prev?.createdAt || null);
    const groupName = typeof body.groupName === 'string' && body.groupName.trim() ? body.groupName.trim().slice(0, 60) : (taskType === 'graphic' ? '小红书图文' : '视频画布');
    const stage = typeof body.stage === 'string' && CANVAS_STAGES.has(body.stage) ? body.stage : (taskType === 'graphic' ? 'deconstruct' : 'script');
    const status = typeof body.status === 'string' && body.status.trim() ? body.status.trim().slice(0, 40) : '进行中';
    const linkedVideoId = typeof body.linkedVideoId === 'string' && MEDIA_ID_RE.test(body.linkedVideoId.trim()) ? body.linkedVideoId.trim() : '';
    const gatesIn = body.gates && typeof body.gates === 'object' ? body.gates : {};
    const gates = {
      scriptApproved: Boolean(gatesIn.scriptApproved),
      imagesApproved: Boolean(gatesIn.scriptApproved) && Boolean(gatesIn.imagesApproved),
      videoReady: Boolean(gatesIn.scriptApproved) && Boolean(gatesIn.imagesApproved) && Boolean(gatesIn.videoReady)
    };
    const queueStatus = canvasNormalizeQueueStatus(body.queueStatus, stage, status);
    const queueOrder = Number.isSafeInteger(body.queueOrder) ? body.queueOrder : 1000;
    const currentStep = canvasNormalizeStep(body.currentStep, stage, taskType);
    const artifactManifest = body.artifactManifest !== undefined
      ? canvasMergeArtifactManifest(prev?.artifactManifest, body.artifactManifest)
      : (prev?.artifactManifest || { steps: {} });
    const graphicMeta = body.graphicMeta !== undefined
      ? canvasSanitizeGraphicMeta(body.graphicMeta)
      : (prev?.graphicMeta || {});
    const feishuOrigin = body.feishuOrigin !== undefined
      ? canvasSanitizeFeishuOrigin({ ...(prev?.feishuOrigin || {}), ...(body.feishuOrigin || {}) })
      : (prev?.feishuOrigin || null);
    const leaseEpoch = prev ? prev.leaseEpoch : (Number.isSafeInteger(body.leaseEpoch) ? body.leaseEpoch : 0);

    const rawPayload = {
      id,
      title,
      workDate,
      groupName,
      taskType,
      dispatchMode,
      targetRunnerId,
      leaseEpoch,
      artifactManifest,
      graphicMeta,
      feishuOrigin,
      stage,
      status,
      linkedVideoId,
      queueStatus,
      queueOrder,
      currentStep,
      stepNote: typeof body.stepNote === 'string' ? body.stepNote.slice(0, 240) : '',
      activeModel: typeof body.activeModel === 'string' ? body.activeModel.slice(0, 100) : '',
      activeApi: typeof body.activeApi === 'string' ? body.activeApi.slice(0, 160) : '',
      sourceUrl: canvasSanitizeHttpUrl(body.sourceUrl),
      sourceCoverUrl: canvasSanitizeCoverUrl(body.sourceCoverUrl || body.coverUrl),
      sourceLikes: Number.isSafeInteger(body.sourceLikes) && body.sourceLikes >= 0 ? body.sourceLikes : null,
      sourcePlatform: typeof body.sourcePlatform === 'string' ? body.sourcePlatform.slice(0, 40) : '',
      sourceAuthor: typeof body.sourceAuthor === 'string' ? body.sourceAuthor.slice(0, 100) : '',
      usageMetrics: canvasSanitizeUsage(body.usageMetrics !== undefined ? body.usageMetrics : prev?.usageMetrics),
      startedAt: typeof body.startedAt === 'string' ? body.startedAt.slice(0, 40) : '',
      completedAt: typeof body.completedAt === 'string' ? body.completedAt.slice(0, 40) : '',
      conversationId: typeof body.conversationId === 'string' ? body.conversationId.slice(0, 80) : '',
      directorBriefPath: typeof body.directorBriefPath === 'string' ? body.directorBriefPath.slice(0, 400) : '',
      handoffJsonPath: typeof body.handoffJsonPath === 'string' ? body.handoffJsonPath.slice(0, 400) : '',
      stage1ConvId: typeof body.stage1ConvId === 'string' ? body.stage1ConvId.slice(0, 80) : '',
      stage2ConvId: typeof body.stage2ConvId === 'string' ? body.stage2ConvId.slice(0, 80) : '',
      directorApprovedAt: typeof body.directorApprovedAt === 'string' ? body.directorApprovedAt.slice(0, 40) : '',
      localVideoPath: typeof body.localVideoPath === 'string' ? body.localVideoPath.slice(0, 400) : '',
      claimedBy: typeof body.claimedBy === 'string' ? body.claimedBy.slice(0, 80) : '',
      claimedAlias: typeof body.claimedAlias === 'string' ? body.claimedAlias.slice(0, 80) : '',
      claimedConvId: typeof body.claimedConvId === 'string' ? body.claimedConvId.slice(0, 80) : (prev?.claimedConvId || ''),
      claimedConvTitle: typeof body.claimedConvTitle === 'string' ? body.claimedConvTitle.slice(0, 120) : (prev?.claimedConvTitle || ''),
      claimedAt: typeof body.claimedAt === 'string' ? body.claimedAt.slice(0, 40) : (prev?.claimedAt || ''),
      leaseExpiresAt: typeof body.leaseExpiresAt === 'string' ? body.leaseExpiresAt.slice(0, 40) : '',
      runnerState: typeof body.runnerState === 'string' ? body.runnerState.slice(0, 32) : '',
      claimedStep: typeof body.claimedStep === 'string' ? body.claimedStep.slice(0, 40) : '',
      lastLog: typeof body.lastLog === 'string' ? body.lastLog.slice(0, 400) : '',
      needsApproval: Boolean(body.needsApproval),
      aspect: typeof body.aspect === 'string' ? body.aspect.slice(0, 20) : (taskType === 'graphic' ? '3:4' : '9:16'),
      benchmark: typeof body.benchmark === 'string' ? body.benchmark.slice(0, 500) : '',
      productName: typeof body.productName === 'string' ? body.productName.slice(0, 120) : '',
      voiceSpec: typeof body.voiceSpec === 'string' ? body.voiceSpec.slice(0, 200) : '',
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 4000) : '',
      skillsUsed: canvasSanitizeSkillsUsed(body.skillsUsed).length ? canvasSanitizeSkillsUsed(body.skillsUsed) : inferDefaultSkillsForProject({ ...body, taskType }),
      requiredSteps: taskType === 'graphic' ? [...MANDATORY_GRAPHIC_STEPS] : [...MANDATORY_CANVAS_STEPS],
      bgmTrack: canvasSanitizeBgmTrack(body.bgmTrack),
      voiceTrack: canvasSanitizeVoiceTrack(body.voiceTrack),
      gates,
      voiceCast: Array.isArray(body.voiceCast) ? body.voiceCast.slice(0, 8) : [],
      directorChecks: body.directorChecks && typeof body.directorChecks === 'object' ? body.directorChecks : {},
      characterSpec: body.characterSpec && typeof body.characterSpec === 'object' ? body.characterSpec : { mode: 'single', castCount: 1, lipSyncRule: '单人旁白限定嘴型' },
      sliceSpec: body.sliceSpec && typeof body.sliceSpec === 'object' ? body.sliceSpec : { totalDurationSec: 30, sliceSec: 5, sampleSec: 3, maxSliceSec: 15 },
      audioTrackMode: typeof body.audioTrackMode === 'string' && body.audioTrackMode ? body.audioTrackMode.slice(0, 40) : 'continuous_full_track',
      layerPrioritySpec: canvasSanitizeLayerPrioritySpec(body.layerPrioritySpec ?? prev?.layerPrioritySpec),
      motionDeconstruction: canvasSanitizeMotionDeconstruction(body.motionDeconstruction ?? prev?.motionDeconstruction, title),
      backgroundCore: canvasSanitizeBackgroundCore(body.backgroundCore ?? prev?.backgroundCore, title),
      scriptTable: canvasSanitizeScriptTable(body.scriptTable !== undefined ? body.scriptTable : prev?.scriptTable),
      embedHiCreator: body.embedHiCreator !== undefined ? canvasNormalizeEmbedHiCreator(body.embedHiCreator) : canvasNormalizeEmbedHiCreator(prev?.embedHiCreator),
      selectionBrief: body.selectionBrief !== undefined ? canvasSanitizeSelectionBrief(body.selectionBrief) : canvasSanitizeSelectionBrief(prev?.selectionBrief),
      scriptPlan: body.scriptPlan !== undefined ? canvasSanitizeScriptPlan(body.scriptPlan) : (prev?.scriptPlan || null),
      rollArchitecture: body.rollArchitecture !== undefined ? canvasSanitizeRollArchitecture(body.rollArchitecture) : canvasSanitizeRollArchitecture(prev?.rollArchitecture),
      beatSyncSpec: body.beatSyncSpec !== undefined ? canvasSanitizeBeatSyncSpec(body.beatSyncSpec) : canvasSanitizeBeatSyncSpec(prev?.beatSyncSpec),
      secondTimeline: body.secondTimeline !== undefined ? canvasSanitizeSecondTimeline(body.secondTimeline) : canvasSanitizeSecondTimeline(prev?.secondTimeline),
      storyboardGrid: body.storyboardGrid !== undefined ? canvasSanitizeStoryboardGrid(body.storyboardGrid) : canvasSanitizeStoryboardGrid(prev?.storyboardGrid),
      nodes: body.nodes,
      edges: body.edges
    };
    const payload = await stampDispatchEnvelope(rawPayload, prev);

    await env.DB.prepare(
      'INSERT INTO canvas_projects(id,title,work_date,group_name,stage,status,linked_video_id,task_type,dispatch_mode,target_runner_id,lease_epoch,envelope_version,envelope_sha256,artifact_manifest_json,graphic_meta_json,payload_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET title=excluded.title,work_date=excluded.work_date,group_name=excluded.group_name,stage=excluded.stage,status=excluded.status,linked_video_id=excluded.linked_video_id,task_type=excluded.task_type,dispatch_mode=excluded.dispatch_mode,target_runner_id=excluded.target_runner_id,lease_epoch=excluded.lease_epoch,envelope_version=excluded.envelope_version,envelope_sha256=excluded.envelope_sha256,artifact_manifest_json=excluded.artifact_manifest_json,graphic_meta_json=excluded.graphic_meta_json,payload_json=excluded.payload_json,updated_at=CURRENT_TIMESTAMP'
    ).bind(
      id, title, workDate, groupName, stage, status, linkedVideoId,
      taskType, dispatchMode, targetRunnerId, leaseEpoch, payload.envelopeVersion, payload.envelopeSha256,
      JSON.stringify(artifactManifest), JSON.stringify(graphicMeta), JSON.stringify(payload)
    ).run();

    if (!prev || prev.envelopeSha256 !== payload.envelopeSha256) {
      await appendDispatchEventD1(env.DB, {
        projectId: id,
        eventType: prev ? 'ENVELOPE_UPDATED' : 'ENQUEUED',
        runnerId: targetRunnerId || '',
        leaseEpoch,
        stepKey: currentStep,
        envelopeSha256: payload.envelopeSha256,
        payload: { taskType, dispatchMode, targetRunnerId, envelopeVersion: payload.envelopeVersion }
      });
    }

    const saved = await env.DB.prepare('SELECT * FROM canvas_projects WHERE id=?').bind(id).first();
    return response({ ok: true, project: canvasFormatProject(saved) });
  }

  if (route.startsWith('/projects/') && request.method === 'DELETE') {
    const id = decodeURIComponent(route.slice('/projects/'.length));
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const existing = await env.DB.prepare('SELECT id FROM canvas_projects WHERE id=?').bind(id).first();
    if (!existing) return response({ error: 'NOT_FOUND' }, 404);
    await env.DB.prepare('DELETE FROM canvas_projects WHERE id=?').bind(id).run();
    return response({ ok: true, id });
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

async function conversationProgressSchema(db) {
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS conversation_progress_snapshots (' +
    'id TEXT PRIMARY KEY, payload_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)'
  ).run();
}

async function handleConversationProgress(request, env, url) {
  if (useGdriveStore(env)) return handleConversationProgressGdrive(request, env, url);
  await conversationProgressSchema(env.DB);
  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT payload_json, updated_at FROM conversation_progress_snapshots WHERE id=?').bind('latest').first();
    if (!row) {
      return response({
        ok: true,
        source: 'cloud',
        updatedAt: '',
        summary: { total: 0, running: 0, blocked: 0, review: 0, done: 0 },
        items: [],
        activeLocks: {},
        projects: {}
      });
    }
    let payload = {};
    try { payload = JSON.parse(row.payload_json || '{}'); } catch { payload = {}; }
    return response({
      ok: true,
      source: 'cloud',
      updatedAt: payload.updatedAt || row.updated_at || '',
      summary: payload.summary || { total: (payload.items || []).length, running: 0, blocked: 0, review: 0, done: 0 },
      items: Array.isArray(payload.items) ? payload.items : [],
      activeLocks: payload.activeLocks && typeof payload.activeLocks === 'object' ? payload.activeLocks : {},
      projects: payload.projects && typeof payload.projects === 'object' ? payload.projects : {},
      apiCosts: payload.apiCosts && typeof payload.apiCosts === 'object' ? payload.apiCosts : null,
      credits: payload.credits && typeof payload.credits === 'object' ? payload.credits : null
    });
  }

  if (request.method === 'POST') {
    const authError = mediaAuthorizeWrite(request, url);
    if (authError) return authError;
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
      return response({ error: 'INVALID_CONTENT_TYPE' }, 415);
    }
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    if (!Array.isArray(body.items) || body.items.length > 60) {
      return response({ error: 'INVALID_ITEMS', message: '对话进度列表格式无效（最多 60 条）' }, 400);
    }
    const cleanStr = (v, max = 300) => typeof v === 'string' ? v.trim().slice(0, max) : '';
    const allowedTones = new Set(['running', 'blocked', 'review', 'done', 'idle']);
    const items = body.items.map(it => ({
      id: cleanStr(it?.id, 80),
      title: cleanStr(it?.title, 120) || '未命名对话',
      status: cleanStr(it?.status, 24) || '进行中',
      tone: allowedTones.has(it?.tone) ? it.tone : 'idle',
      runState: cleanStr(it?.runState, 32),
      pinned: Boolean(it?.pinned),
      progress: cleanStr(it?.progress, 320),
      nextStep: cleanStr(it?.nextStep, 240),
      updatedAt: cleanStr(it?.updatedAt, 40)
    }));
    const summary = {
      total: items.length,
      running: items.filter(i => i.tone === 'running').length,
      blocked: items.filter(i => i.tone === 'blocked').length,
      review: items.filter(i => i.tone === 'review').length,
      done: items.filter(i => i.tone === 'done').length
    };
    const updatedAt = cleanStr(body.updatedAt, 40) || new Date().toISOString();
    const payload = {
      updatedAt,
      summary,
      items,
      activeLocks: body.activeLocks && typeof body.activeLocks === 'object' ? body.activeLocks : {},
      projects: body.projects && typeof body.projects === 'object' ? body.projects : {},
      apiCosts: body.apiCosts && typeof body.apiCosts === 'object' ? body.apiCosts : null,
      credits: body.credits && typeof body.credits === 'object' ? body.credits : null
    };
    await env.DB.prepare(
      'INSERT INTO conversation_progress_snapshots(id, payload_json) VALUES(?, ?) ' +
      'ON CONFLICT(id) DO UPDATE SET payload_json=excluded.payload_json, updated_at=CURRENT_TIMESTAMP'
    ).bind('latest', JSON.stringify(payload)).run();
    return response({ ok: true, count: items.length, updatedAt, summary });
  }

  return response({ error: 'METHOD_NOT_ALLOWED' }, 405);
}

async function loadBaseProgressPayload(env) {
  if (useGdriveStore(env)) {
    const kv = await kvReadJson(env, 'conversations', null);
    if (kv && typeof kv === 'object') return kv;
    const gd = await gdriveLoadJson(env, 'conversations', 45000, null);
    return gd && typeof gd === 'object' ? gd : {};
  }
  if (!env.DB) return {};
  try {
    await conversationProgressSchema(env.DB);
    const row = await env.DB.prepare('SELECT payload_json FROM conversation_progress_snapshots WHERE id=?').bind('latest').first();
    return row ? JSON.parse(row.payload_json || '{}') : {};
  } catch {
    return {};
  }
}

function parseCreditDeltaNumber(deltaStr) {
  const s = String(deltaStr || '').trim();
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(s)) return 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function mergeCreditsWithLive(baseCredits = {}, liveState = null) {
  const base = baseCredits && typeof baseCredits === 'object' ? baseCredits : {};
  const live = liveState && typeof liveState === 'object' ? liveState : {};
  const baseMeta = base.googleMeta && typeof base.googleMeta === 'object' ? base.googleMeta : {};
  const liveMeta = live.googleMeta && typeof live.googleMeta === 'object' ? live.googleMeta : {};
  const baseSyncMs = Date.parse(baseMeta.syncedAt || base.updatedAt || '');
  const liveSyncMs = Date.parse(liveMeta.syncedAt || live.updatedAt || '');
  const useLiveMeta = Number.isFinite(Number(liveMeta.remaining)) && (!Number.isFinite(baseSyncMs) || (Number.isFinite(liveSyncMs) && liveSyncMs >= baseSyncMs));
  const picked = useLiveMeta ? liveMeta : baseMeta;
  const remRaw = Number(picked.remaining);
  const quotaRaw = Number(picked.monthlyQuota || baseMeta.monthlyQuota || 25000);
  const remaining = Number.isFinite(remRaw) ? Math.max(0, Math.round(remRaw)) : 25000;
  const monthlyQuota = Math.max(remaining, Number.isFinite(quotaRaw) && quotaRaw > 0 ? Math.round(quotaRaw) : 25000);
  const monthlyUsed = Math.max(0, monthlyQuota - remaining);
  const mergedMeta = {
    account: String(liveMeta.account || baseMeta.account || 'lnzhihao01@gmail.com'),
    remaining,
    monthlyQuota,
    dailyRemaining: Number.isFinite(Number(picked.dailyRemaining)) ? Math.max(0, Math.round(Number(picked.dailyRemaining))) : Number(baseMeta.dailyRemaining || 0),
    dailyQuota: Number.isFinite(Number(picked.dailyQuota)) ? Math.max(0, Math.round(Number(picked.dailyQuota))) : (Number(baseMeta.dailyQuota || 50) || 50),
    aiCredits: Number(picked.aiCredits || 0),
    refreshDate: String(liveMeta.refreshDate || baseMeta.refreshDate || ''),
    syncedAt: String((useLiveMeta ? liveMeta.syncedAt : baseMeta.syncedAt) || live.updatedAt || base.updatedAt || ''),
    activityUrl: String(liveMeta.activityUrl || baseMeta.activityUrl || 'https://one.google.com/ai/activity')
  };
  const shToday = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  const liveFlowBurnToday = live.burnDate === shToday ? Math.max(0, Number(live.flowBurnToday || 0)) : 0;
  const geminiCallsToday = live.burnDate === shToday ? Math.max(0, Number(live.geminiCallsToday || 0)) : 0;
  const ledger = Array.isArray(live.ledger) ? live.ledger.slice(0, 40) : [];
  const baseAct = Array.isArray(base.googleActivity) ? base.googleActivity : [];
  const seen = new Set();
  const dedupedActivity = [];
  for (const item of [...ledger, ...baseAct]) {
    if (!item || typeof item !== 'object') continue;
    const sig = `${item.time || ''}|${item.source || ''}|${item.delta || ''}|${item.projectId || ''}|${item.videoId || ''}|${item.detail || ''}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    dedupedActivity.push(item);
  }
  const mergedActivity = dedupedActivity.slice(0, 20);
  let activityBurnToday = 0;
  const perVideoMap = new Map();
  for (const item of dedupedActivity) {
    const src = String(item.source || '');
    const isCalibrate = src === '余额校准' || /校准/.test(src);
    const isOtherProvider = /minimax|tts|everyinfra/i.test(src);
    if (isCalibrate || isOtherProvider) continue;
    const deltaVal = parseCreditDeltaNumber(item.delta);
    const timeStr = String(item.time || '');
    if (timeStr.startsWith(shToday) && deltaVal < 0) {
      activityBurnToday += Math.abs(deltaVal);
    }
    const projectId = typeof item.projectId === 'string' ? item.projectId.trim() : '';
    const videoId = typeof item.videoId === 'string' ? item.videoId.trim() : '';
    const videoTitle = typeof item.videoTitle === 'string' ? item.videoTitle.trim() : '';
    if (!projectId && !videoId && !videoTitle) continue;
    const key = videoId ? `vid:${videoId}` : (projectId ? `proj:${projectId}` : `title:${videoTitle}`);
    const existing = perVideoMap.get(key) || {
      key,
      projectId,
      videoId,
      videoTitle: videoTitle || projectId || videoId,
      credits: 0,
      geminiCalls: 0,
      count: 0,
      lastTime: '',
      detail: ''
    };
    if (!existing.projectId && projectId) existing.projectId = projectId;
    if (!existing.videoId && videoId) existing.videoId = videoId;
    if (videoTitle && (!existing.videoTitle || existing.videoTitle === existing.projectId || existing.videoTitle === existing.videoId)) {
      existing.videoTitle = videoTitle;
    }
    if (deltaVal < 0) existing.credits += Math.abs(Math.round(deltaVal));
    const itemGemini = Number(item.geminiCalls || 0);
    if (Number.isFinite(itemGemini) && itemGemini > 0) {
      existing.geminiCalls += Math.round(itemGemini);
    } else if (/gemini/i.test(src)) {
      const mCalls = /^(\d+)\s*次$/.exec(String(item.delta || '').trim());
      existing.geminiCalls += mCalls ? (Number(mCalls[1]) || 1) : 1;
    }
    existing.count += 1;
    if (timeStr && (!existing.lastTime || timeStr > existing.lastTime)) {
      existing.lastTime = timeStr;
      if (item.detail) existing.detail = String(item.detail);
    } else if (!existing.detail && item.detail) {
      existing.detail = String(item.detail);
    }
    perVideoMap.set(key, existing);
  }
  const flowBurnToday = Math.max(liveFlowBurnToday, Math.round(activityBurnToday));
  const perVideoCredits = [...perVideoMap.values()]
    .sort((a, b) => String(b.lastTime || '').localeCompare(String(a.lastTime || '')))
    .slice(0, 20);
  const syncMs = Date.parse(mergedMeta.syncedAt || '');
  const staleMinutes = Number.isFinite(syncMs) ? Math.max(0, Math.round((Date.now() - syncMs) / 60000)) : null;
  return {
    ...base,
    updatedAt: live.updatedAt || base.updatedAt || new Date().toISOString(),
    ultraCredits: `剩余 ${mergedMeta.remaining.toLocaleString('en-US')} / ${mergedMeta.monthlyQuota.toLocaleString('en-US')}`,
    monthlyUsed,
    flowBurnToday,
    geminiCallsToday,
    staleMinutes,
    googleMeta: mergedMeta,
    googleActivity: mergedActivity,
    perVideoCredits,
    ledger
  };
}

async function syncCreditsToProjectAndVideo(env, { projectId = '', videoId = '', burnCredits = 0, geminiCalls = 0, detail = '', skipProjectSync = false, skipVideoSync = false } = {}) {
  const burn = Math.max(0, Math.round(Number(burnCredits || 0)));
  const gem = Math.max(0, Math.round(Number(geminiCalls || 0)));
  if (burn <= 0 && gem <= 0) return;

  if (projectId && !skipProjectSync) {
    try {
      if (useGdriveStore(env)) {
        const { projects, overlay } = await loadMergedCanvasGdrive(env);
        const target = projects.find(p => p.id === projectId);
        if (target) {
          const prevU = target.usageMetrics || {};
          const nextUsage = canvasSanitizeUsage({
            ...prevU,
            flowCredits: Math.round(Number(prevU.flowCredits || 0)) + burn,
            geminiCalls: Math.round(Number(prevU.geminiCalls || 0)) + gem,
            creditsConfirmed: true,
            creditsNote: detail || prevU.creditsNote || 'Google One 实耗已确认'
          });
          const updatedProj = formatGdriveCanvasItem({ ...target, usageMetrics: nextUsage, updatedAt: new Date().toISOString() });
          await writeCanvasOverlayMonotonic(env, { [projectId]: updatedProj });
        }
      } else if (env?.DB) {
        await canvasSchema(env.DB);
        const row = await env.DB.prepare('SELECT * FROM canvas_projects WHERE id=?').bind(projectId).first();
        if (row) {
          const current = canvasFormatProject(row);
          const prevU = current.usageMetrics || {};
          const nextUsage = canvasSanitizeUsage({
            ...prevU,
            flowCredits: Math.round(Number(prevU.flowCredits || 0)) + burn,
            geminiCalls: Math.round(Number(prevU.geminiCalls || 0)) + gem,
            creditsConfirmed: true,
            creditsNote: detail || prevU.creditsNote || 'Google One 实耗已确认'
          });
          const updated = { ...current, usageMetrics: nextUsage };
          await env.DB.prepare('UPDATE canvas_projects SET payload_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
            .bind(JSON.stringify(updated), projectId).run();
        }
      }
    } catch { /* non-blocking project usage sync */ }
  }

  if (videoId && !skipVideoSync) {
    try {
      if (useGdriveStore(env)) {
        const { videos } = await loadMergedVideosGdrive(env);
        const target = videos.find(v => v.id === videoId);
        if (target) {
          const baseActual = target.actualCredits !== null && target.actualCredits !== undefined ? Number(target.actualCredits) : 0;
          const nextActual = Math.max(0, Math.round(baseActual)) + burn;
          const patchedVideo = formatGdriveVideoItem({
            ...target,
            actualCredits: nextActual,
            creditsSource: 'actual',
            estimatedCreditsNote: detail || `Google One 实耗 ${nextActual} 积分`,
            updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19)
          });
          await writeMediaOverlayAtomic(env, { [videoId]: patchedVideo });
        }
      } else if (env?.DB) {
        await mediaSchema(env.DB);
        const row = await env.DB.prepare('SELECT * FROM media_videos WHERE id=?').bind(videoId).first();
        if (row) {
          const baseActual = row.actual_credits !== null && row.actual_credits !== undefined ? Number(row.actual_credits) : 0;
          const nextActual = Math.max(0, Math.round(baseActual)) + burn;
          const nextNote = detail || `Google One 实耗 ${nextActual} 积分`;
          await env.DB.prepare('UPDATE media_videos SET actual_credits=?, credits_source=?, estimated_credits=?, estimated_credits_note=?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
            .bind(nextActual, 'actual', nextActual, nextNote, videoId).run();
        }
      }
    } catch { /* non-blocking video usage sync */ }
  }
}

async function applyCreditsMutation(env, mode, body = {}) {
  const [basePayload, existingLive] = await Promise.all([
    loadBaseProgressPayload(env),
    kvReadJson(env, 'credits_live', null)
  ]);
  const currentMerged = mergeCreditsWithLive(basePayload?.credits || {}, existingLive);
  const meta = { ...currentMerged.googleMeta };
  const nowIso = new Date().toISOString();
  const shTime = new Date(Date.now() + 8 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
  const shToday = shTime.slice(0, 10);
  const prevBurnToday = existingLive?.burnDate === shToday ? Math.max(0, Number(existingLive.flowBurnToday || 0)) : 0;
  const prevGeminiToday = existingLive?.burnDate === shToday ? Math.max(0, Number(existingLive.geminiCallsToday || 0)) : 0;
  const prevLedger = Array.isArray(existingLive?.ledger) ? existingLive.ledger : [];
  let flowBurnToday = prevBurnToday;
  let geminiCallsToday = prevGeminiToday;
  const runnerId = typeof body.runnerId === 'string' ? body.runnerId.trim().slice(0, 80) : '';
  const projectId = typeof body.projectId === 'string' ? body.projectId.trim().slice(0, 80) : '';
  const videoId = typeof body.videoId === 'string' ? body.videoId.trim().slice(0, 80) : '';
  const videoTitle = typeof body.videoTitle === 'string' ? body.videoTitle.trim().slice(0, 160) : '';
  const detailText = typeof body.detail === 'string' && body.detail.trim()
    ? body.detail.trim().slice(0, 160)
    : (typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 160) : '');

  let entry = null;
  let burnApplied = 0;
  let geminiApplied = 0;
  let isGoogleOneDeduct = false;
  if (mode === 'calibrate') {
    const nextRem = Number(body.remaining);
    if (!Number.isFinite(nextRem) || nextRem < 0) throw new Error('INVALID_REMAINING');
    const prevRem = meta.remaining;
    const nextQuota = Number.isFinite(Number(body.monthlyQuota)) && Number(body.monthlyQuota) > 0
      ? Math.max(Math.round(nextRem), Math.round(Number(body.monthlyQuota)))
      : Math.max(Math.round(nextRem), meta.monthlyQuota);
    meta.remaining = Math.round(nextRem);
    meta.monthlyQuota = nextQuota;
    if (body.dailyRemaining !== undefined && Number.isFinite(Number(body.dailyRemaining))) {
      meta.dailyRemaining = Math.max(0, Math.round(Number(body.dailyRemaining)));
    }
    if (body.dailyQuota !== undefined && Number.isFinite(Number(body.dailyQuota))) {
      meta.dailyQuota = Math.max(0, Math.round(Number(body.dailyQuota)));
    }
    if (typeof body.refreshDate === 'string' && body.refreshDate.trim()) meta.refreshDate = body.refreshDate.trim().slice(0, 60);
    if (typeof body.account === 'string' && body.account.trim()) meta.account = body.account.trim().slice(0, 120);
    meta.syncedAt = nowIso;
    const diff = meta.remaining - prevRem;
    entry = {
      id: 'cr-' + crypto.randomUUID().slice(0, 8),
      time: shTime,
      source: '余额校准',
      delta: diff === 0 ? '0' : (diff > 0 ? `+${diff}` : String(diff)),
      projectId,
      videoId,
      videoTitle,
      runnerId,
      detail: detailText || `校准为 ${meta.remaining.toLocaleString('en-US')} / ${meta.monthlyQuota.toLocaleString('en-US')}`
    };
  } else {
    const source = typeof body.source === 'string' && body.source.trim() ? body.source.trim().slice(0, 60) : 'Google Flow credits';
    const rawDelta = body.delta !== undefined ? Number(body.delta) : -Math.abs(Number(body.flowCreditsUsed || 0));
    const geminiCalls = Number.isFinite(Number(body.geminiCalls)) && Number(body.geminiCalls) > 0
      ? Math.round(Number(body.geminiCalls))
      : (/gemini/i.test(source) ? 1 : 0);
    const deltaInt = Number.isFinite(rawDelta) ? Math.round(rawDelta) : 0;
    if (deltaInt === 0 && geminiCalls <= 0) throw new Error('INVALID_DELTA');
    if (deltaInt < 0 && !/minimax|tts|everyinfra/i.test(source)) {
      const burn = Math.abs(deltaInt);
      meta.remaining = Math.max(0, meta.remaining - burn);
      flowBurnToday += burn;
      burnApplied = burn;
      isGoogleOneDeduct = true;
    } else if (deltaInt > 0 && !/minimax|tts|everyinfra/i.test(source)) {
      meta.remaining = Math.min(meta.monthlyQuota, meta.remaining + deltaInt);
    }
    if (geminiCalls > 0) {
      geminiCallsToday += geminiCalls;
      geminiApplied = geminiCalls;
      if (!/minimax|tts|everyinfra/i.test(source)) isGoogleOneDeduct = true;
    }
    meta.syncedAt = nowIso;
    entry = {
      id: 'cr-' + crypto.randomUUID().slice(0, 8),
      time: shTime,
      source,
      delta: deltaInt !== 0 ? (deltaInt > 0 ? `+${deltaInt}` : String(deltaInt)) : `${geminiCalls}次`,
      projectId,
      videoId,
      videoTitle,
      geminiCalls: geminiApplied,
      runnerId,
      detail: detailText || (videoTitle ? `《${videoTitle}》实耗记账` : (projectId ? `任务 ${projectId} 实耗记账` : '工作台实时记账'))
    };
  }

  const nextLive = {
    updatedAt: nowIso,
    burnDate: shToday,
    flowBurnToday,
    geminiCallsToday,
    googleMeta: meta,
    ledger: [entry, ...prevLedger].slice(0, 40)
  };
  await kvWriteJson(env, 'credits_live', nextLive);
  if (isGoogleOneDeduct && (projectId || videoId)) {
    await syncCreditsToProjectAndVideo(env, {
      projectId,
      videoId,
      burnCredits: burnApplied,
      geminiCalls: geminiApplied,
      detail: detailText,
      skipProjectSync: Boolean(body.skipProjectSync),
      skipVideoSync: Boolean(body.skipVideoSync)
    });
  }
  return mergeCreditsWithLive(basePayload?.credits || {}, nextLive);
}

async function recordRunnerCreditUsage(env, runnerId, projectId, body = {}) {
  const hasDelta = body.creditsDelta !== undefined && Number.isFinite(Number(body.creditsDelta)) && Number(body.creditsDelta) !== 0;
  const hasFlow = Number(body.flowCreditsUsed || 0) > 0;
  const hasGemini = Number(body.geminiCalls || 0) > 0;
  if (!hasDelta && !hasFlow && !hasGemini) return null;
  try {
    return await applyCreditsMutation(env, 'deduct', {
      source: hasFlow || hasDelta ? 'Google Flow credits' : 'Gemini Ultra',
      delta: hasDelta ? Number(body.creditsDelta) : -Math.abs(Number(body.flowCreditsUsed || 0)),
      geminiCalls: Number(body.geminiCalls || 0),
      runnerId,
      projectId,
      videoId: typeof body.videoId === 'string' ? body.videoId : '',
      videoTitle: typeof body.videoTitle === 'string' ? body.videoTitle : '',
      skipProjectSync: Boolean(body.skipProjectSync),
      detail: typeof body.creditsDetail === 'string' ? body.creditsDetail : `[${runnerId}] 执行 ${body.currentStep || ''} 实耗记账`
    });
  } catch {
    return null;
  }
}

async function handleConsumptionSummary(request, env, url) {
  const monthlyRaw = Number(url?.searchParams?.get('monthlyVideos') || 60);
  const monthlyVideos = Number.isFinite(monthlyRaw) && monthlyRaw > 0 ? Math.min(500, Math.round(monthlyRaw)) : 60;
  const rateRaw = Number(url?.searchParams?.get('usdToCny') || 7.3);
  const exchangeRate = Number.isFinite(rateRaw) && rateRaw > 0 ? rateRaw : 7.3;
  const rangeParam = String(url?.searchParams?.get('rangeDays') || '3').trim().toLowerCase();
  const rangeDays = rangeParam === 'all' ? 'all' : ([3, 7, 90].includes(Number(rangeParam)) ? Number(rangeParam) : 3);
  let videosCount = 0;
  let videosBytes = 0;
  if (useGdriveStore(env)) {
    try {
      const vRes = await loadMergedVideosGdrive(env);
      const list = Array.isArray(vRes?.videos) ? vRes.videos : [];
      videosCount = list.length;
      videosBytes = list.reduce((s, v) => s + Number(v.videoSizeBytes || 0), 0);
    } catch { /* keep defaults */ }
  } else if (env.DB) {
    try {
      await mediaSchema(env.DB);
      const row = await env.DB.prepare('SELECT COUNT(*) AS cnt, COALESCE(SUM(file_size_bytes), 0) AS bytes FROM media_videos').first();
      videosCount = Number(row?.cnt || 0);
      videosBytes = Number(row?.bytes || 0);
    } catch { /* keep defaults */ }
  }
  const snapshot = globalThis.ConsumptionSnapshot || null;
  const ledger = globalThis.ConsumptionLedger;
  const summary = ledger && typeof ledger.summarizeConsumption === 'function'
    ? ledger.summarizeConsumption({ snapshot, monthlyVideos, exchangeRate, videosCount, rangeDays })
    : { generatedAt: new Date().toISOString(), videosHosted: videosCount, unitCosts: {}, resources: [] };
  return response({
    ok: true,
    ...summary,
    providerBalances: await readStudioUsageBalances(request, env),
    counts: { videos: videosCount, videosBytes },
    deepseekConfigured: Boolean((env.DEEPSEEK_API_KEY && String(env.DEEPSEEK_API_KEY).trim()) || snapshot?.localAssets?.deepseekConfigured),
    snapshot
  });
}

async function handleCreditsLive(request, env, url) {
  if (request.method === 'GET') {
    const [basePayload, liveState] = await Promise.all([
      loadBaseProgressPayload(env),
      kvReadJson(env, 'credits_live', null)
    ]);
    const credits = mergeCreditsWithLive(basePayload?.credits || {}, liveState);
    return response({
      ok: true,
      credits,
      apiCosts: basePayload?.apiCosts || null,
      serverTime: new Date().toISOString()
    });
  }
  if (request.method === 'POST') {
    const authError = mediaAuthorizeWrite(request, url);
    if (authError) return authError;
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const mode = body?.mode === 'calibrate' ? 'calibrate' : 'deduct';
    try {
      const credits = await applyCreditsMutation(env, mode, body);
      return response({ ok: true, mode, credits, serverTime: new Date().toISOString() });
    } catch (err) {
      return response({ error: err?.message || 'CREDITS_UPDATE_FAILED', message: '积分参数无效，请检查后重试' }, 400);
    }
  }
  return response({ error: 'METHOD_NOT_ALLOWED' }, 405);
}


async function handleWorkerCollectUserPosts(request, env) {
  const apiKey = typeof env.EVERYINFRA_API_KEY === 'string' ? env.EVERYINFRA_API_KEY.trim() : '';
  if (!apiKey) return response({ error: 'NOT_CONFIGURED', message: '万有引擎服务尚未配置' }, 503);
  let body = {};
  try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
  const userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
  if (!userId || userId.length > 500) return response({ error: 'INVALID_INPUT', message: '请输入有效的抖音用户 ID 或主页链接' }, 400);
  const params = { user_id: userId };
  if (typeof body.pageToken === 'string' && body.pageToken.trim()) params.page_token = body.pageToken.trim();
  let upstream;
  try {
    upstream = await fetch('https://api.everyinfra.com/api/v1/social', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform: 'douyin', action: 'user_posts', params }),
      signal: AbortSignal.timeout(25000)
    });
  } catch {
    return response({ error: 'NETWORK_ERROR', message: '万有引擎请求超时或网络异常' }, 502);
  }
  if (!upstream.ok) return response({ error: 'UPSTREAM_ERROR', message: `万有引擎返回 HTTP ${upstream.status}` }, 502);
  let data = {};
  try { data = await upstream.json(); } catch { return response({ error: 'INVALID_RESPONSE', message: '万有引擎返回格式无法解析' }, 502); }
  const rows = Array.isArray(data?.data) ? data.data : Array.isArray(data?.results) ? data.results : Array.isArray(data?.items) ? data.items : [];
  const results = rows.map(r => {
    const id = String(r?.aweme_id || r?.id || r?.video_id || '').trim();
    const url = String(r?.url || r?.share_url || (id ? `https://www.douyin.com/video/${id}` : '')).trim();
    const title = String(r?.desc || r?.title || r?.text || '').trim();
    return {
      id,
      url,
      title,
      text: title,
      cover: String(r?.cover || r?.cover_url || r?.video_cover || '').trim(),
      author: String(r?.author_name || r?.author?.nickname || r?.nickname || '').trim(),
      like_count: Number(r?.digg_count ?? r?.like_count ?? r?.likes ?? 0) || 0,
      comment_count: Number(r?.comment_count ?? r?.comments ?? 0) || 0,
      share_count: Number(r?.share_count ?? r?.shares ?? 0) || 0
    };
  }).filter(r => r.url || r.title);
  return response({
    ok: true,
    nextPageToken: typeof data?.next_page_token === 'string' ? data.next_page_token : null,
    results
  });
}

async function handleWorkerGenerate(request, env) {
  const dashKey = typeof env.DASHSCOPE_API_KEY === 'string' ? env.DASHSCOPE_API_KEY.trim() : '';
  const gemKey = typeof env.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
  if (!dashKey && !gemKey) return response({ error: 'NOT_CONFIGURED', message: '模型服务尚未配置' }, 503);
  let body = {};
  try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 12000) return response({ error: 'INVALID_INPUT', message: '请输入 1-12000 字的内容要求' }, 400);
  const scriptSystemRule = '你是短视频爆款拆解与脚本编辑。严禁编造未经核实的数据。硬性脚本规则：所有产出的内容脚本必须在核心解法或结尾转折自然嵌入 hiCreator 的广告点与核心功能点（如海外达人池精准筛选、多邮箱自动化建联、回复率与 ROI 追踪），并在口播文案中拆空格写作 Hi Creator（防 TTS 吞音）。';
  if (dashKey) {
    const model = typeof env.QWEN_MODEL === 'string' && env.QWEN_MODEL.trim() ? env.QWEN_MODEL.trim() : 'qwen3.7-plus';
    const upstream = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${dashKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: scriptSystemRule }, { role: 'user', content: prompt }] }),
      signal: AbortSignal.timeout(25000)
    });
    if (!upstream.ok) return response({ error: 'UPSTREAM_ERROR', message: `模型服务返回 HTTP ${upstream.status}` }, 502);
    const data = await upstream.json();
    const content = data?.choices?.[0]?.message?.content || '';
    return response({ ok: true, content, model: data?.model || model, usage: data?.usage ?? null });
  }
  const gemModel = typeof env.GEMINI_MODEL === 'string' && env.GEMINI_MODEL.trim() ? env.GEMINI_MODEL.trim() : 'gemini-2.5-flash';
  const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(gemModel)}:generateContent?key=${encodeURIComponent(gemKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: `${scriptSystemRule}\n\n${prompt}` }] }] }),
    signal: AbortSignal.timeout(25000)
  });
  if (!upstream.ok) return response({ error: 'UPSTREAM_ERROR', message: `Gemini 返回 HTTP ${upstream.status}` }, 502);
  const data = await upstream.json();
  const content = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
  return response({ ok: true, content, model: gemModel, usage: data?.usageMetadata ?? null });
}

const benchmarkReadyDatabases = new WeakSet();
async function benchmarkSchema(db) {
  if (benchmarkReadyDatabases.has(db)) return;
  await db.batch([
    "CREATE TABLE IF NOT EXISTS ai_benchmark_pool(id TEXT PRIMARY KEY,platform TEXT NOT NULL DEFAULT '抖音',author TEXT NOT NULL DEFAULT '',author_id TEXT NOT NULL DEFAULT '',title TEXT NOT NULL,source_url TEXT NOT NULL DEFAULT '',cover_url TEXT NOT NULL DEFAULT '',likes INTEGER NOT NULL DEFAULT 0,comments INTEGER NOT NULL DEFAULT 0,shares INTEGER NOT NULL DEFAULT 0,collects INTEGER NOT NULL DEFAULT 0,publish_date TEXT NOT NULL DEFAULT '',category TEXT NOT NULL DEFAULT 'AI博主',keyword TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    'CREATE INDEX IF NOT EXISTS ai_bm_likes ON ai_benchmark_pool(likes DESC, publish_date DESC)',
    'CREATE INDEX IF NOT EXISTS ai_bm_date ON ai_benchmark_pool(publish_date DESC, likes DESC)',
    'CREATE INDEX IF NOT EXISTS ai_bm_platform ON ai_benchmark_pool(platform, likes DESC)',
    'CREATE INDEX IF NOT EXISTS ai_bm_author_likes ON ai_benchmark_pool(platform, author, likes DESC)'
  ].map(sql => db.prepare(sql)));
  benchmarkReadyDatabases.add(db);
}

const BENCHMARK_TRACKS = [
  { id: 'kol', name: '海外达人 / KOL 建联', badge: '海外增长', categories: ['海外达人建联与BD', 'AI出海与跨界应用'], terms: ['kol', 'koc', 'bd', '达人', '建联', '网红', '红人', '海外', '出海', 'tiktok', '跨境', '外贸', 'youtube', 'instagram', 'amazon', '亚马逊', 'ugc', '联盟', '开发信', '邀约', '带货', '种草', '营销', '创作者', '独立站', 'shopify', 'saas', '品牌出海', 'hicreator'] },
  { id: 'pets', name: '猫猫狗狗对话', badge: '萌宠高爆', categories: ['猫猫狗狗对话'], terms: ['猫', '喵', '狗', '汪', '修勾', '柯基', '橘猫', '柴犬', '哈士奇', '金毛', '布偶', '宠物', '萌宠', '猫咪说话', '拟人宠物'] },
  { id: 'portrait', name: 'AI 人像对话', badge: '角色对口型', categories: ['AI人像对话'], terms: ['双人对话', '人像', '数字人', '古人', '老祖宗', '对口型', '虚拟人', '角色对话', '人物访谈', '对话视频'] },
  { id: 'tools', name: 'AI 工具教程与实操', badge: '高频刚需', categories: ['纯AI博主', 'AI办公与效率神器', 'AI工具与提效教程'], terms: ['教程', '实操', '提效', '办公', '神器', '提示词', 'prompt', 'excel', '表格', 'ppt', 'wps', 'word', '飞书', '多维表格', '周报', '纪要', '豆包', 'kimi', '工具', '指南', '用法', '怎么用', '手把手'] },
  { id: 'coding', name: 'AI 编程与 Agent 开发', badge: '收藏率第一', categories: ['AI编程与Agent开发'], terms: ['cursor', 'claude', 'codex', 'mcp', 'agent', '智能体', '编程', '代码', 'github', '开源', 'skill', 'openclaw', 'remotion', 'vibe coding'] },
  { id: 'workflow', name: 'AI 自动化工作流', badge: '一人提效', categories: ['AI自动化工作流'], terms: ['工作流', 'workflow', 'coze', '扣子', 'n8n', 'dify', '自动化', 'ai员工', '多维表格', '流水线'] },
  { id: 'solo', name: 'AI 一人公司与变现', badge: '强商业变现', categories: ['AI一人公司与变现'], terms: ['一人公司', '副业', '变现', '创业', '矩阵', '自媒体', '起号', '商单', '小红书运营', '获客', '独立开发', '接单'] },
  { id: 'design', name: 'AI 绘画与视觉动效', badge: '质感出片', categories: ['AI电商与视觉设计', 'AI绘画与视觉设计', 'AI数字人与爆款剪辑'], terms: ['商拍', '模特', '换装', '海报', '主图', '详情页', '电商', '美工', '修图', '绘画', '生图', 'comfyui', 'midjourney', 'flux', '设计', '即梦', '可灵', 'veo', 'sora', 'runway', '视觉', '动效'] },
  { id: 'picturebook', name: 'AI 绘本与治愈科普', badge: '治愈高完播', categories: ['AI绘本与治愈科普'], terms: ['绘本', '治愈', '插画', '心理', '哲学', '冷知识', '科普', '寓言', '认知', '睡前故事'] },
  { id: 'frontier', name: 'AI 前沿与大模型测评', badge: '最热风口', categories: ['AI前沿测评与大模型对比', 'AI前沿资讯与大模型测评'], terms: ['deepseek', 'openai', 'chatgpt', 'gemini', '大模型', '测评', '评测', '对比', '前沿', '算力', '多模态', '发布'] },
  { id: 'music', name: 'AI 音乐与创意短片', badge: '创意奇观', categories: ['AI音乐与创意短片'], terms: ['音乐', 'suno', 'udio', '翻唱', '微缩', '解压', '裸眼3d', '奇观', '脑洞', '创意短片', 'ai音乐'] }
];

const DRAMA_EXCLUDE_RE = /短剧|微短剧|漫剧|连续剧|网剧|小说推文|ai短剧|ai漫剧|ai电影|穿越剧|重生剧|反转剧/i;
const LIVE_ACTION_TITLE_NOISE_RE = /三星堆|青铜|神明|烟花|傻子|扫墓|万达|周年|相亲|街拍|探店|吃播|婚礼|明星|综艺|电视剧|子弹要飞|财富觉醒|建鹏|小品|相声|萌娃|夫妻日常|抖音ai创作大赛|ai创作浪潮|未来导演|抖音特效一键开启ai世界|乐队|幕后|好神经的ai|食物驯化|理想L9|理想i9|护卫犬|动物园|灰熊|奇妙的动物|二手车|水稻|寻亲|末法外传|驱魔/i;
const LIVE_ACTION_AUTHOR_NOISE_RE = /建鹏|动物园|灰熊|奇妙的动物|护卫犬|德牧|理想L9|理想i9|旧梦留声机|京东|邓超|央视|新华社|人民日报|二手车|水稻|末法外传|驱魔/i;
const RELEVANT_BUSINESS_RE = /(?:^|[^a-z])ai(?:[^a-z]|$)|人工智能|大模型|chatgpt|openai|deepseek|gemini|claude|cursor|codex|agent|智能体|工作流|workflow|n8n|dify|coze|扣子|提示词|prompt|mcp|skill|remotion|kol|koc|bd|达人|建联|网红|红人|海外|出海|跨境|外贸|tiktok|youtube|instagram|amazon|亚马逊|ugc|联盟|开发信|邀约|带货|一人公司|副业|变现|自媒体|起号|获客|comfyui|midjourney|flux|即梦|可灵|豆包|kimi|sora|veo|runway|seedance|数字人|hicreator|独立站|shopify|saas|aigc|excel|ppt|wps|飞书|多维表格|自动化|教程|神器|效率|办公|猫|喵|狗|汪|萌宠|拟人|对口型|双人对话|人像|绘本|治愈|心理|科普|商拍|换装|海报|主图|详情页|电商|音乐|suno|udio|微缩|裸眼3d|创意短片/i;

function isDramaBenchmarkRow(row) {
  if (!row) return false;
  if (row.category === 'AI漫剧与拟人动画' || row.category === 'AI短剧与漫剧') return true;
  const hay = `${row.title || ''} ${row.keyword || ''}`;
  if (DRAMA_EXCLUDE_RE.test(hay)) return true;
  if (row.category === 'AI视频与短剧特效' && /短剧|剧情|短片|电影|小说|穿越|重生|反转剧/i.test(hay)) return true;
  return false;
}

function isOffTopicOrLiveActionRow(row) {
  if (!row) return true;
  const titleStr = String(row.title || '');
  const authorStr = String(row.author || '');
  if (LIVE_ACTION_TITLE_NOISE_RE.test(titleStr)) return true;
  if (LIVE_ACTION_AUTHOR_NOISE_RE.test(authorStr)) return true;
  const matchHay = `${titleStr} ${row.keyword || ''}`;
  if (!RELEVANT_BUSINESS_RE.test(matchHay)) return true;
  return false;
}

function resolveBusinessCategory(row) {
  const rawCat = String(row?.category || '').trim();
  if (rawCat) {
    for (const t of BENCHMARK_TRACKS) {
      if (Array.isArray(t.categories) && t.categories.includes(rawCat)) return t.name;
    }
  }
  const titleLow = String(row?.title || '').toLowerCase();
  for (const t of BENCHMARK_TRACKS) {
    if (t.terms.some(term => titleLow.includes(term))) return t.name;
  }
  const kwLow = String(row?.keyword || '').toLowerCase();
  for (const t of BENCHMARK_TRACKS) {
    if (t.terms.some(term => kwLow.includes(term))) return t.name;
  }
  return 'AI 工具教程与实操';
}

function buildFullCanvasNodesFromBenchmark(pid, bm, queueStatus, workDate) {
  const title = bm?.title || 'AI 爆款复刻';
  const coverUrl = bm?.coverUrl || bm?.cover_url || '';
  const sourceUrl = bm?.sourceUrl || bm?.source_url || '';
  const platform = bm?.platform || '抖音';
  const author = bm?.author || '对标博主';
  const aspect = '9:16';
  const stage = queueStatus === 'processing' ? 'script' : 'queued';
  const nBrief = `${pid}-brief`;
  const nScript = `${pid}-script`;
  const nImg1 = `${pid}-img1`;
  const nImg2 = `${pid}-img2`;
  const nClip1 = `${pid}-clip1`;
  const nFinal = `${pid}-final`;

  const nodes = [
    {
      id: nBrief,
      kind: 'brief',
      title: '对标输入与硬约束',
      status: '已定稿',
      x: 44,
      y: 60,
      benchmark: `${platform} @${author} (${sourceUrl || '云端素材库'})`,
      productName: 'hiCreator（读作 Hi Creator）',
      aspect,
      channels: '抖音 / 小红书（严格去品牌）/ 视频号',
      voiceSpec: 'MiniMax 沉稳磁性男声 male-qn-jingying-jingpin · -14.8 LUFS',
      notes: 'AI博主强制深色曜石画面 + 沉稳男声 + 纯高密动态视觉（无数字人）。脚本规则：所有产出的内容必嵌 hiCreator 广告点与功能点（海外达人精准筛选 / 多邮箱自动建联 / ROI 追踪，口播拆空格写作 Hi Creator）。先文案定稿 → Gemini 文生图 → Google Flow 图生视频。'
    },
    {
      id: nScript,
      kind: 'script',
      title: '① 1:1 复刻文案与逐镜脚本',
      status: '待定稿',
      x: 374,
      y: 60,
      hookText: `对标拆解：${title.slice(0, 60)}`,
      shotCount: 3,
      totalDuration: '35s',
      scriptContent: `【S01 开场钩子 0-3s】复刻对标前3秒痛点结论（≤14字）\n【S02 核心拆解 3-24s】提炼「${title.slice(0, 40)}」核心方法论与步骤演示\n【S03 hiCreator 功能植入与转化收口 24-35s】自然嵌入 Hi Creator 广告点与功能点（海外达人精准筛选 + 多邮箱自动建联 + ROI 追踪），引导评论区互动领取清单`,
      voiceLine: ''
    },
    {
      id: nImg1,
      kind: 'image',
      title: '② 文生图 · 首帧关键视觉（Gemini）',
      status: stage === 'queued' ? '已锁定' : '待生成',
      x: 704,
      y: 36,
      frameRole: '首帧',
      driveId: '',
      imageUrl: coverUrl,
      prompt: `【Gemini 文生图首帧】主题：${title.slice(0, 80)}；暗黑曜石质感 #06080F + 拉丝香槟金视觉聚焦 + 高密终端/信息卡片，无数字人无水印，9:16 手机安全区构图。`,
      qaChecks: { overlay: false, grayscale: false, noFloatingHands: true }
    },
    {
      id: nImg2,
      kind: 'image',
      title: '② 文生图 · 尾帧关键视觉（Gemini）',
      status: stage === 'queued' ? '已锁定' : '待生成',
      x: 704,
      y: 376,
      frameRole: '尾帧',
      driveId: '',
      imageUrl: '',
      prompt: `【Gemini 文生图尾帧】承接首帧光影与暗黑曜石配色，展示最终结构化成果看板或 3D 动效收束画面，保持色彩 100% 一致。`,
      qaChecks: { overlay: false, grayscale: false, noFloatingHands: true }
    },
    {
      id: nClip1,
      kind: 'clip',
      title: '③ 图生视频 · Flow Veo 3.1 / 60FPS 动效',
      status: stage === 'queued' ? '已锁定' : '待生成',
      x: 1044,
      y: 160,
      frameRange: '首帧 → 尾帧',
      modelSpec: `Google Flow Frames to Video · Veo 3.1 Fast + Remotion 60FPS`,
      driveId: '',
      videoUrl: '',
      downloadUrl: '',
      coverUrl,
      prompt: `【Google Flow 图生视频】基于首尾帧生成流畅物理推拉与粒子扫光动效，前0.2s稳锁首帧，末0.3s稳锁尾帧，无字幕无水印。`
    },
    {
      id: nFinal,
      kind: 'final',
      title: '④ 配音混音 & ⑤ 内容预览交付',
      status: '待生成',
      x: 1384,
      y: 160,
      linkedVideoId: '',
      groupName: bm?.category || 'AI对标爆款',
      workDate,
      specText: '1080×1920 · 真60FPS · -14.8 LUFS · 盲审≥88分',
      driveId: '',
      videoUrl: '',
      downloadUrl: '',
      coverDriveId: '',
      coverUrl,
      douyinPackage: '',
      xhsPackage: ''
    }
  ];
  const edges = [
    { id: `${pid}-e1`, from: nBrief, to: nScript },
    { id: `${pid}-e2`, from: nScript, to: nImg1 },
    { id: `${pid}-e3`, from: nScript, to: nImg2 },
    { id: `${pid}-e4`, from: nImg1, to: nClip1 },
    { id: `${pid}-e5`, from: nImg2, to: nClip1 },
    { id: `${pid}-e6`, from: nClip1, to: nFinal }
  ];
  const extractedKw = extractMaterialKeywordsServer(`${title} ${bm?.keyword || ''} ${bm?.category || ''}`);
  const layerPrioritySpec = canvasSanitizeLayerPrioritySpec({});
  const motionDeconstruction = canvasSanitizeMotionDeconstruction({
    motionPriority: 'P0',
    benchmarkVisualLogic: `对标「${title.slice(0, 50)}」视觉与节奏：背景层保持每 3.5s 高频轮播（${coverUrl ? '已填充首张封面参考' : '待关键词填充'}），动效层以 P0 最高优先级独立叠加顶栏进度、弹簧卡片与局部放大聚焦。`,
    keyMoments: [
      { shotNo: 'S01', timecode: '0-3s', visualCue: '开场痛点主题与视觉锚点', semanticIntent: '3秒强钩子立住主题', motionType: '弹簧切入+关键词高亮', priority: 'P0', params: 'spring(ω=14.5, ζ=0.72)' },
      { shotNo: 'S02', timecode: '3-25s', visualCue: '多维卡片/实操界面与流程推演', semanticIntent: '高密度拆解步骤与对比数据', motionType: '局部放大聚焦+逐字敲击', priority: 'P0', params: 'cubic-bezier(0.22,1,0.36,1)' }
    ]
  }, title);
  const backgroundCore = canvasSanitizeBackgroundCore({
    carouselPriority: 'P0',
    carouselIntervalSec: 3.5,
    maxHoldSec: 4.5,
    extractedKeywords: extractedKw,
    slots: [
      { shotNo: 'S01', duration: '0-3s', keywords: extractedKw.slice(0, 4), bgDesc: '深色曜石网格背景 + 居中高密主题底板', matchedImageUrl: coverUrl, matchedTitle: title.slice(0, 60), matchedSource: 'benchmark_cover', matchScore: coverUrl ? 95 : 0, carouselOrder: 1, carouselSec: 3.0, status: coverUrl ? 'filled' : 'pending' },
      { shotNo: 'S02', duration: '3-25s', keywords: extractedKw.slice(0, 6), bgDesc: '深色实操/终端/数据对比背景底图（按文案关键词轮播切换）', matchedImageUrl: '', matchedTitle: '', matchedSource: '', matchScore: 0, carouselOrder: 2, carouselSec: 3.5, status: 'pending' }
    ]
  }, title);
  const scriptTable = canvasSanitizeScriptTable([
    {
      shotNo: 'S01',
      duration: '0-3s',
      line: `开场钩子：对标「${title.slice(0, 28)}」核心痛点`,
      sceneDesc: '深色曜石网格背景底图 + 居中高密视觉锚点（纯背景层，不含动效）',
      bgDesc: '深色曜石网格背景底图 + 居中高密视觉锚点',
      bgKeywords: extractedKw.slice(0, 4),
      bgImageUrl: coverUrl,
      bgCarouselSec: 3.0,
      bgCarouselOrder: 1,
      bgSource: coverUrl ? 'benchmark_cover' : '',
      motionPriority: 'P0',
      motionHierarchy: '顶层进度HUD → 中层弹簧主题卡 → 底层微推镜',
      motionRhythm: '0.0s 弹簧切入 + 92→34Hz 重低音卡点',
      motionParams: 'spring(ω=14.5, ζ=0.72) · 60fps',
      uiMotionDesc: '0.24s 弹簧切入 + 92→34Hz 重低音卡点',
      motionDesc: '0.24s 弹簧切入 + 92→34Hz 重低音卡点',
      refFrameUrl: coverUrl,
      tuneNote: '首帧无冷淡入，字号≥56px',
      combinedPrompt: `【S01 背景+P0动效】背景：${title.slice(0, 32)} 暗黑曜石底图；动效(P0)：0.24s 弹簧切入`
    },
    {
      shotNo: 'S02',
      duration: '3-25s',
      line: '核心方法论拆解与实操步骤',
      sceneDesc: '多维卡片/终端日志/数据对比背景图层（按关键词每3.5s轮播切换）',
      bgDesc: '多维卡片/终端日志/数据对比背景图层（按关键词每3.5s轮播切换）',
      bgKeywords: extractedKw.slice(0, 6),
      bgImageUrl: '',
      bgCarouselSec: 3.5,
      bgCarouselOrder: 2,
      bgSource: '',
      motionPriority: 'P0',
      motionHierarchy: 'UI卡片物理弹簧层 → 局部放大聚焦 → 0.16s擦除转场',
      motionRhythm: '每3.5s随背景轮播同步微互动与光标波纹',
      motionParams: '60FPS 物理弹簧推演 + Google Flow 3D 溶边素材',
      uiMotionDesc: '60FPS 物理弹簧推演 + Google Flow 3D 溶边素材',
      motionDesc: '60FPS 物理弹簧推演 + Google Flow 3D 溶边素材',
      refFrameUrl: '',
      tuneNote: '单行安全区字幕 ≤14字，沉稳男声配音',
      combinedPrompt: '【S02 背景轮播+P0动效】按关键词填充背景轮播，叠加60FPS弹簧与局部聚焦'
    },
    {
      shotNo: 'S03',
      duration: '25-35s',
      line: '必嵌 Hi Creator 广告点与功能点：海外达人精准筛选 + 多邮箱自动化建联 + 回复率与 ROI 追踪',
      sceneDesc: 'hiCreator 真实工作台暗黑实操画面（达人筛选列表 + 自动建联邮件队列 + ROI 看板）',
      bgDesc: 'hiCreator 真实工作台暗黑实操画面（达人筛选列表 + 自动建联邮件队列 + ROI 看板）',
      bgKeywords: ['hiCreator', '海外达人', '邮件建联', 'ROI看板'],
      bgImageUrl: '',
      bgCarouselSec: 3.5,
      bgCarouselOrder: 3,
      bgSource: '',
      motionPriority: 'P0',
      motionHierarchy: '顶层进度HUD → hiCreator 功能卡片放大聚焦 → 评论区转化卡',
      motionRhythm: '60FPS 高倍放大聚焦筛选/自动建联/ROI 追踪操作',
      motionParams: 'spring(ω=14.5, ζ=0.72) · 60fps',
      uiMotionDesc: '60FPS 高倍放大聚焦 hiCreator 筛选/自动建联/ROI 追踪操作 + 评论区转化卡',
      motionDesc: '60FPS 高倍放大聚焦 hiCreator 筛选/自动建联/ROI 追踪操作 + 评论区转化卡',
      refFrameUrl: '',
      tuneNote: '口播清晰读作 Hi Creator，禁紧接中文冒号防吞音',
      combinedPrompt: '【S03 hiCreator 广告与功能点植入】展示 Hi Creator 达人筛选与自动建联真实功能并完成转化收口'
    }
  ]);
  return { nodes, edges, scriptTable, layerPrioritySpec, motionDeconstruction, backgroundCore };
}

function resolveEnqueueFactoryTarget(body = {}) {
  const embedHiCreator = canvasNormalizeEmbedHiCreator(body?.embedHiCreator);
  const targetFactory = ['backlog', 'script', 'video'].includes(body?.targetFactory)
    ? body.targetFactory
    : (body?.queueStatus === 'processing' ? 'script' : 'backlog');
  if (targetFactory === 'video') {
    return {
      targetFactory,
      embedHiCreator,
      queueStatus: 'processing',
      currentStep: 'image',
      stage: 'image',
      statusLabel: '视频加工中',
      gates: { scriptApproved: true, imagesApproved: false, videoReady: false }
    };
  }
  if (targetFactory === 'script') {
    return {
      targetFactory,
      embedHiCreator,
      queueStatus: 'processing',
      currentStep: 'deconstruct',
      stage: 'deconstruct',
      statusLabel: '剧本加工中',
      gates: { scriptApproved: false, imagesApproved: false, videoReady: false }
    };
  }
  return {
    targetFactory: 'backlog',
    embedHiCreator,
    queueStatus: 'queued',
    currentStep: 'queued',
    stage: 'queued',
    statusLabel: '待加工',
    gates: { scriptApproved: false, imagesApproved: false, videoReady: false }
  };
}

function describeProjectFactoryLocation(p = {}) {
  if (p.queueStatus === 'completed' || p.stage === 'done' || p.status === '已出片' || p.status === '已交付') return '视频加工厂';
  if (p.queueStatus === 'queued' || p.queueStatus === 'paused' || p.stage === 'queued') return '待加工库';
  const step = p.currentStep || p.stage || 'script';
  if (['image', 'video', 'voice', 'bgm', 'post', 'qa', 'excel', 'done'].includes(step)) return '视频加工厂';
  return '剧本加工厂';
}

function buildUpgradedBenchmarkPayload(existing, bm, spec, defaultBgm, nowIso = new Date().toISOString()) {
  const { targetFactory, queueStatus, currentStep, stage, statusLabel, gates, embedHiCreator } = spec;
  const nextNodes = targetFactory === 'video' && Array.isArray(existing.nodes)
    ? existing.nodes.map(n => (n && n.kind === 'script' ? { ...n, status: '已定稿' } : n))
    : existing.nodes;
  const resolvedEmbed = embedHiCreator !== null ? embedHiCreator : canvasNormalizeEmbedHiCreator(existing.embedHiCreator);
  return {
    ...existing,
    stage,
    status: statusLabel,
    queueStatus,
    currentStep,
    embedHiCreator: resolvedEmbed,
    gates: { ...(existing.gates || {}), ...gates },
    voiceTrack: existing.voiceTrack || DEFAULT_PINNED_VOICE_TRACK,
    bgmTrack: defaultBgm,
    startedAt: existing.startedAt || nowIso,
    updatedAt: nowIso,
    nodes: nextNodes,
    stepNote: targetFactory === 'video'
      ? `已从待加工库放入视频加工厂（04 锁图起步） · 配乐「${defaultBgm?.title || '轻音乐'}」`
      : `已从待加工库放入剧本加工厂（02 每3s截帧拉片） · 配乐「${defaultBgm?.title || '轻音乐'}」`
  };
}

function buildBenchmarkCanvasPayload(pid, bm, spec, maxOrder, workDate, defaultBgm, nowIso = '') {
  const { targetFactory, queueStatus, currentStep, stage, statusLabel, gates } = spec;
  const sourceUrl = bm.source_url ?? bm.sourceUrl ?? '';
  const coverUrl = bm.cover_url ?? bm.coverUrl ?? '';
  const publishDate = bm.publish_date ?? bm.publishDate ?? '近期';
  const title = (bm.author ? `@${bm.author} · ${bm.title}` : bm.title).slice(0, 160);
  const fullCanvas = buildFullCanvasNodesFromBenchmark(pid, bm, queueStatus, workDate);
  if (targetFactory === 'video' && Array.isArray(fullCanvas.nodes)) {
    fullCanvas.nodes = fullCanvas.nodes.map(n => (n && n.kind === 'script' ? { ...n, status: '已定稿' } : n));
  }
  const stepNote = targetFactory === 'video'
    ? `已直接放入视频加工厂 · 已预置配乐「${defaultBgm?.title || '轻音乐'}」`
    : targetFactory === 'script'
      ? `已放入剧本加工厂（02 每3s截帧拉片） · 已预置配乐「${defaultBgm?.title || '轻音乐'}」`
      : `排队待加工 · ♥ ${Number(bm.likes || 0).toLocaleString('en-US')}`;
  const out = {
    id: pid,
    title,
    workDate,
    groupName: bm.category || 'AI对标爆款',
    stage,
    status: statusLabel,
    linkedVideoId: '',
    queueStatus,
    queueOrder: maxOrder,
    currentStep,
    stepNote,
    sourceUrl,
    sourceCoverUrl: coverUrl,
    sourceLikes: Number(bm.likes || 0),
    sourcePlatform: bm.platform || '抖音',
    sourceAuthor: bm.author || '',
    aspect: '9:16',
    benchmark: `${bm.platform} @${bm.author} (${publishDate})`,
    voiceSpec: 'MiniMax 固定男声 male-qn-jingying-jingpin（精英青年音色-beta）· 1.14x · -14.8 LUFS',
    voiceTrack: DEFAULT_PINNED_VOICE_TRACK,
    bgmTrack: defaultBgm,
    embedHiCreator: spec.embedHiCreator ?? null,
    notes: `来源：AI爆款素材库 (${bm.keyword || bm.category})\n原链接：${sourceUrl}\n点赞：${bm.likes} 评论：${bm.comments} 转发：${bm.shares}`,
    gates,
    layerPrioritySpec: fullCanvas.layerPrioritySpec,
    motionDeconstruction: fullCanvas.motionDeconstruction,
    backgroundCore: fullCanvas.backgroundCore,
    scriptTable: fullCanvas.scriptTable,
    nodes: fullCanvas.nodes,
    edges: fullCanvas.edges
  };
  if (nowIso) {
    out.createdAt = nowIso;
    out.updatedAt = nowIso;
  }
  return out;
}

function matchTrackRow(row, track) {
  if (Array.isArray(track.categories) && track.categories.includes(row?.category)) return true;
  if (row?.category === track.name) return true;
  const hayLow = `${row?.title || ''} ${row?.keyword || ''}`.toLowerCase();
  return track.terms.some(t => hayLow.includes(t));
}

function matchTrackText(text, track) {
  const low = String(text || '').toLowerCase();
  return track.terms.some(t => low.includes(t));
}

const BENCHMARK_DIFFICULTY_LEVELS = {
  easy: { key: 'easy', label: '简单复刻', reason: '图文/清单/模板/排版类高复用结构，适合 0 积分极速复刻' },
  standard: { key: 'standard', label: '常规复刻', reason: '标准 AI 工具/海外达人/工作流口播结构，适配 6 板块双分离流水线' },
  hard: { key: 'hard', label: '难以复刻', reason: '含复杂 3D/多角色动画/重特效或超长结构，需 Flow 分镜深精修' },
  extreme: { key: 'extreme', label: '极难复刻', reason: '含强真人实拍/外景/多机位元素，建议提炼观点改写或参考学习' }
};

function normalizeBenchmarkDifficultyParam(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s === 'easy' || s === '简单复刻' || s === '简单') return 'easy';
  if (s === 'standard' || s === 'normal' || s === '常规复刻' || s === '常规') return 'standard';
  if (s === 'hard' || s === '难以复刻' || s === '较难' || s === '难') return 'hard';
  if (s === 'extreme' || s === 'impossible' || s === '极难复刻' || s === '不可复刻' || s === '极难') return 'extreme';
  return '';
}

function classifyBenchmarkReplicationDifficulty(row = {}) {
  const preset = normalizeBenchmarkDifficultyParam(row.replicationDifficulty || row.replication_difficulty || '');
  if (preset && BENCHMARK_DIFFICULTY_LEVELS[preset]) {
    const meta = BENCHMARK_DIFFICULTY_LEVELS[preset];
    return { level: meta.key, label: meta.label, reason: row.replicationDifficultyReason || meta.reason };
  }
  const srcUrl = String(row.sourceUrl || row.source_url || '');
  const isGraphic = row.mediaType === '图文' || /\/note\//.test(srcUrl);
  const text = `${row.title || ''} ${row.keyword || ''} ${row.category || ''} ${row.businessCategory || ''} ${srcUrl}`.toLowerCase();
  if (/(实拍|vlog|探店|街采|访谈|现场|路人|颜值|穿搭|美食|健身|自拍|剧组|明星|综艺|采访)/.test(text)) {
    return { level: 'extreme', label: '极难复刻', reason: BENCHMARK_DIFFICULTY_LEVELS.extreme.reason };
  }
  if (/(3d|blender|ue5|虚幻|c4d|ae特效|漫剧|短剧|动漫|动画|mv|大片|电影感|多角色|长视频|深度评测|全集|纪录片)/.test(text)) {
    return { level: 'hard', label: '难以复刻', reason: BENCHMARK_DIFFICULTY_LEVELS.hard.reason };
  }
  if (isGraphic || /(ppt|excel|表格|排版|清单|合集|汇总|提示词|prompt|壁纸|封面|模板|对比图|海报|图文|笔记|书单|资料)/.test(text)) {
    return { level: 'easy', label: '简单复刻', reason: BENCHMARK_DIFFICULTY_LEVELS.easy.reason };
  }
  return { level: 'standard', label: '常规复刻', reason: BENCHMARK_DIFFICULTY_LEVELS.standard.reason };
}

function buildTrackWhereSql(trackId) {
  const tr = BENCHMARK_TRACKS.find(t => t.id === trackId);
  if (!tr) return null;
  const clauses = tr.terms.map(() => '(LOWER(title) LIKE ? OR LOWER(keyword) LIKE ? OR LOWER(category) LIKE ?)');
  const binds = [];
  for (const t of tr.terms) { const p = `%${t}%`; binds.push(p, p, p); }
  return { sql: `(${clauses.join(' OR ')})`, binds };
}

async function handleBenchmarks(request, env, url) {
  if (useGdriveStore(env)) return handleBenchmarksGdrive(request, env, url);
  await benchmarkSchema(env.DB);
  const route = url.pathname.slice('/api/benchmarks'.length);

  if (route === '/insights' && request.method === 'GET') {
    const excludeDrama = url.searchParams.get('excludeDrama') !== '0';
    const relevantOnly = url.searchParams.get('relevantOnly') !== '0';
    const rowsRes = await env.DB.prepare(
      'SELECT platform, author, title, source_url, keyword, category, likes, collects, publish_date FROM ai_benchmark_pool'
    ).all();
    const rawAll = rowsRes.results || [];
    const dramaExcludedCount = excludeDrama ? rawAll.filter(isDramaBenchmarkRow).length : 0;
    const afterDrama = excludeDrama ? rawAll.filter(r => !isDramaBenchmarkRow(r)) : rawAll;
    const offTopicExcludedCount = relevantOnly ? afterDrama.filter(isOffTopicOrLiveActionRow).length : 0;
    const all = relevantOnly ? afterDrama.filter(r => !isOffTopicOrLiveActionRow(r)) : afterDrama;
    const cutoff = new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10);
    const trackBuckets = BENCHMARK_TRACKS.map(t => ({ ...t, count: 0, tenK: 0, totalLikes: 0, totalCollects: 0, recent30d: 0 }));
    const tagMap = new Map();
    const difficultyStats = { easy: 0, standard: 0, hard: 0, extreme: 0 };
    let recommendedCount = 0;
    let douyinCount = 0;
    let xhsCount = 0;
    const recTerms = ['kol', '达人', '建联', '海外', '出海', '智能体', 'agent', '工作流', '一人公司', 'gemini', 'skill', 'claude', 'codex', '提效', '教程'];

    for (const r of all) {
      if (r.platform === '抖音') douyinCount++;
      else if (r.platform === '小红书') xhsCount++;
      const diff = classifyBenchmarkReplicationDifficulty(r);
      difficultyStats[diff.level] = (difficultyStats[diff.level] || 0) + 1;
      const txt = `${r.title || ''} ${r.keyword || ''}`;
      const low = txt.toLowerCase();
      const likes = Number(r.likes || 0);
      const collects = Number(r.collects || 0);
      const isRecent = String(r.publish_date || '') >= cutoff;
      const isTenK = likes >= 10000;
      if (likes >= 3000 && ((likes > 0 && collects / likes >= 0.3) || recTerms.some(k => low.includes(k)))) {
        recommendedCount++;
      }
      for (const b of trackBuckets) {
        if (matchTrackRow(r, b)) {
          b.count++;
          if (isTenK) b.tenK++;
          b.totalLikes += likes;
          b.totalCollects += collects;
          if (isRecent) b.recent30d++;
        }
      }
      const tags = String(r.title || '').match(/#[^\s#]{2,18}/g) || [];
      for (const tag of tags) {
        const k = tag.toLowerCase();
        let entry = tagMap.get(k);
        if (!entry) { entry = { tag, count: 0, tenK: 0, likes: 0 }; tagMap.set(k, entry); }
        entry.count++;
        if (isTenK) entry.tenK++;
        entry.likes += likes;
      }
    }

    const tracks = trackBuckets.map(b => ({
      id: b.id,
      name: b.name,
      badge: b.badge,
      count: b.count,
      tenK: b.tenK,
      tenKRate: b.count ? +(b.tenK / b.count * 100).toFixed(1) : 0,
      avgLikes: b.count ? Math.round(b.totalLikes / b.count) : 0,
      saveRatio: b.totalLikes > 0 ? +(b.totalCollects / b.totalLikes * 100).toFixed(1) : 0,
      recent30d: b.recent30d
    }));

    const hotTags = [...tagMap.values()]
      .filter(t => t.count >= 20 && t.tenK > 0)
      .map(t => ({
        tag: t.tag,
        count: t.count,
        tenK: t.tenK,
        tenKRate: +(t.tenK / t.count * 100).toFixed(1),
        avgLikes: Math.round(t.likes / t.count)
      }))
      .sort((a, b) => b.tenKRate - a.tenKRate || b.count - a.count)
      .slice(0, 14);

    return response({
      ok: true,
      total: all.length,
      rawTotal: rawAll.length,
      dramaExcludedCount,
      offTopicExcludedCount,
      excludeDrama,
      relevantOnly,
      recommendedCount,
      platformStats: { douyin: douyinCount, xiaohongshu: xhsCount },
      difficultyStats,
      tracks,
      hotTags
    });
  }

  if ((route === '' || route === '/') && request.method === 'GET') {
    const excludeDrama = url.searchParams.get('excludeDrama') !== '0';
    const relevantOnly = url.searchParams.get('relevantOnly') !== '0';
    const page = Math.max(1, Math.min(500, Number(url.searchParams.get('page') || 1) || 1));
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get('limit') || 30) || 30));
    const offset = (page - 1) * limit;
    const q = (url.searchParams.get('q') || '').trim().slice(0, 80);
    const platform = (url.searchParams.get('platform') || '').trim().slice(0, 30);
    const category = (url.searchParams.get('category') || '').trim().slice(0, 40);
    const author = (url.searchParams.get('author') || '').trim().slice(0, 80);
    const track = (url.searchParams.get('track') || '').trim().slice(0, 24);
    const difficultyFilter = normalizeBenchmarkDifficultyParam(url.searchParams.get('difficulty') || '');
    const recommended = url.searchParams.get('recommended') === '1';
    const minLikes = Math.max(0, Number(url.searchParams.get('minLikes') || 0) || 0);
    const days = Math.max(0, Math.min(3650, Number(url.searchParams.get('days') || 0) || 0));
    const sortParam = url.searchParams.get('sort') || 'likes';
    const sort = sortParam === 'scraped'
      ? "COALESCE(NULLIF(updated_at,''), publish_date) DESC, likes DESC"
      : sortParam === 'recent'
        ? 'publish_date DESC, likes DESC'
        : sortParam === 'saves'
          ? 'collects DESC, likes DESC'
          : recommended
            ? '(collects * 2 + likes) DESC, publish_date DESC'
            : 'likes DESC, publish_date DESC';

    const where = [];
    const binds = [];
    if (platform) { where.push('platform = ?'); binds.push(platform); }
    if (category) { where.push('category = ?'); binds.push(category); }
    if (author) { where.push('author LIKE ?'); binds.push(`%${author}%`); }
    if (minLikes > 0) { where.push('likes >= ?'); binds.push(minLikes); }
    if (days > 0) {
      const cutoffDay = new Date(Date.now() - days * 86400 * 1000).toISOString().slice(0, 10);
      where.push("SUBSTR(COALESCE(NULLIF(updated_at,''), publish_date), 1, 10) >= ?");
      binds.push(cutoffDay);
    }
    if (track) {
      const tw = buildTrackWhereSql(track);
      if (tw) { where.push(tw.sql); binds.push(...tw.binds); }
    }
    if (recommended) {
      where.push('likes >= 3000 AND ((collects * 100 >= likes * 30) OR LOWER(title) LIKE ? OR LOWER(title) LIKE ? OR LOWER(title) LIKE ? OR LOWER(title) LIKE ? OR LOWER(title) LIKE ? OR LOWER(title) LIKE ?)');
      binds.push('%智能体%', '%agent%', '%工作流%', '%一人公司%', '%出海%', '%提效%');
    }
    if (q) {
      where.push('(title LIKE ? OR author LIKE ? OR keyword LIKE ?)');
      const pat = `%${q}%`;
      binds.push(pat, pat, pat);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const allRowsRes = await env.DB.prepare(
      `SELECT id,platform,author,author_id,title,source_url,cover_url,likes,comments,shares,collects,publish_date,category,keyword,updated_at FROM ai_benchmark_pool ${whereSql} ORDER BY ${sort}`
    ).bind(...binds).all();
    const baseMatched = (allRowsRes.results || []).filter(r => (!excludeDrama || !isDramaBenchmarkRow(r)) && (!relevantOnly || !isOffTopicOrLiveActionRow(r)));
    const difficultyStats = { easy: 0, standard: 0, hard: 0, extreme: 0 };
    const matchedRows = [];
    for (const r of baseMatched) {
      const diff = classifyBenchmarkReplicationDifficulty(r);
      difficultyStats[diff.level] = (difficultyStats[diff.level] || 0) + 1;
      if (difficultyFilter && diff.level !== difficultyFilter) continue;
      matchedRows.push({ ...r, _diff: diff });
    }
    const total = matchedRows.length;
    const paged = matchedRows.slice(offset, offset + limit);
    const statsRow = await env.DB.prepare(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN platform='抖音' THEN 1 ELSE 0 END) AS douyin, SUM(CASE WHEN platform='小红书' THEN 1 ELSE 0 END) AS xiaohongshu, SUM(CASE WHEN likes >= 10000 THEN 1 ELSE 0 END) AS tenK FROM ai_benchmark_pool"
    ).first();

    const catMap = new Map();
    for (const r of matchedRows) {
      const cat = r.category || 'AI博主';
      catMap.set(cat, (catMap.get(cat) || 0) + 1);
    }
    const categories = [...catMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

    return response({
      ok: true,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      excludeDrama,
      relevantOnly,
      categories,
      stats: {
        total: Number(statsRow?.total || 0),
        executableTotal: total,
        douyin: Number(statsRow?.douyin || 0),
        xiaohongshu: Number(statsRow?.xiaohongshu || 0),
        tenK: Number(statsRow?.tenK || 0),
        difficultyStats
      },
      items: paged.map(r => {
        const diff = r._diff || classifyBenchmarkReplicationDifficulty(r);
        return {
          id: r.id,
          platform: r.platform,
          author: r.author,
          authorId: r.author_id,
          title: r.title,
          sourceUrl: r.source_url,
          coverUrl: r.cover_url,
          likes: Number(r.likes || 0),
          comments: Number(r.comments || 0),
          shares: Number(r.shares || 0),
          collects: Number(r.collects || 0),
          publishDate: r.publish_date,
          category: r.category,
          businessCategory: resolveBusinessCategory(r),
          replicationDifficulty: diff.level,
          replicationDifficultyLabel: diff.label,
          replicationDifficultyReason: diff.reason,
          keyword: r.keyword,
          updatedAt: r.updated_at
        };
      })
    });
  }

  if (route === '/creators' && request.method === 'GET') {
    const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit') || 120) || 120));
    const q = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 80);
    const platform = (url.searchParams.get('platform') || '').trim().slice(0, 30);
    const category = (url.searchParams.get('category') || '').trim().slice(0, 40);
    const minLikes = Math.max(0, Number(url.searchParams.get('minLikes') || 0) || 0);
    const sortParam = url.searchParams.get('sort') || 'likes';
    const rowsRes = await env.DB.prepare(
      'SELECT id,platform,author,author_id,title,source_url,cover_url,likes,collects,category,publish_date,updated_at FROM ai_benchmark_pool WHERE author != \'\''
    ).all();
    const byCreator = new Map();
    const catCount = new Map();
    for (const r of rowsRes.results || []) {
      const cat = r.category || 'AI博主';
      catCount.set(cat, (catCount.get(cat) || 0) + 1);
      if (platform && r.platform !== platform) continue;
      const key = `${r.platform}::${r.author}`;
      let c = byCreator.get(key);
      if (!c) {
        c = {
          platform: r.platform, author: r.author, authorId: r.author_id || '',
          postCount: 0, totalLikes: 0, maxLikes: -1, category: cat,
          categories: [], _catSet: new Set(), latestDate: '', latestScrapedAt: '',
          sampleId: '', sampleTitle: '', sampleUrl: '', sampleCover: '', topVideos: []
        };
        byCreator.set(key, c);
      }
      c.postCount++;
      const likes = Number(r.likes || 0);
      c.totalLikes += likes;
      c._catSet.add(cat);
      if (r.author_id && !c.authorId) c.authorId = r.author_id;
      const scrapedAt = String(r.updated_at || r.publish_date || '');
      if (String(r.publish_date || '') > c.latestDate) c.latestDate = r.publish_date || '';
      if (scrapedAt > c.latestScrapedAt) c.latestScrapedAt = scrapedAt;
      c.topVideos.push({
        id: r.id, title: r.title, likes, collects: Number(r.collects || 0),
        publishDate: r.publish_date || '', updatedAt: r.updated_at || '',
        category: cat, sourceUrl: r.source_url || '', coverUrl: r.cover_url || ''
      });
      if (likes > c.maxLikes) {
        c.maxLikes = likes;
        c.category = cat;
        c.sampleId = r.id;
        c.sampleTitle = r.title;
        c.sampleUrl = r.source_url || '';
        c.sampleCover = r.cover_url || '';
      }
    }
    const filtered = [...byCreator.values()].map(c => {
      c.categories = [...c._catSet].slice(0, 4);
      delete c._catSet;
      c.topVideos.sort((a, b) => b.likes - a.likes);
      c.topVideos = c.topVideos.slice(0, 3);
      return c;
    }).filter(c => {
      if (category && !c.categories.includes(category) && c.category !== category) return false;
      if (minLikes > 0 && c.totalLikes < minLikes) return false;
      if (q && !`${c.author} ${c.category} ${c.categories.join(' ')} ${c.sampleTitle} ${c.topVideos.map(v => v.title).join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
    filtered.sort((a, b) => {
      if (sortParam === 'scraped') return String(b.latestScrapedAt || b.latestDate).localeCompare(String(a.latestScrapedAt || a.latestDate)) || (b.totalLikes - a.totalLikes);
      if (sortParam === 'posts') return (b.postCount - a.postCount) || (b.totalLikes - a.totalLikes);
      return (b.totalLikes - a.totalLikes) || (b.postCount - a.postCount);
    });
    const categories = [...catCount.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
    return response({ ok: true, total: filtered.length, categories, items: filtered.slice(0, limit) });
  }

  const authError = mediaAuthorizeWrite(request, url);
  if (authError) return authError;

  if (route === '/batch' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const items = Array.isArray(body?.items) ? body.items.slice(0, 250) : [];
    if (!items.length) return response({ error: 'INVALID_ITEMS', message: 'items 不能为空' }, 400);
    const stmts = [];
    for (const raw of items) {
      const id = typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : '';
      const title = typeof raw?.title === 'string' ? raw.title.trim().slice(0, 220) : '';
      if (!id || !title) continue;
      const platform = typeof raw.platform === 'string' && raw.platform.trim() ? raw.platform.trim().slice(0, 24) : '抖音';
      const author = typeof raw.author === 'string' ? raw.author.trim().slice(0, 100) : '';
      const authorId = typeof raw.authorId === 'string' ? raw.authorId.trim().slice(0, 120) : '';
      const sourceUrl = canvasSanitizeHttpUrl(raw.sourceUrl || raw.url);
      const coverUrl = canvasSanitizeCoverUrl(raw.coverUrl || raw.cover);
      const likes = Math.max(0, Math.round(Number(raw.likes || 0) || 0));
      const comments = Math.max(0, Math.round(Number(raw.comments || 0) || 0));
      const shares = Math.max(0, Math.round(Number(raw.shares || 0) || 0));
      const collects = Math.max(0, Math.round(Number(raw.collects || 0) || 0));
      const publishDate = typeof raw.publishDate === 'string' ? raw.publishDate.trim().slice(0, 20) : '';
      const category = typeof raw.category === 'string' && raw.category.trim() ? raw.category.trim().slice(0, 40) : 'AI博主';
      const keyword = typeof raw.keyword === 'string' ? raw.keyword.trim().slice(0, 60) : '';
      stmts.push(env.DB.prepare(
        'INSERT INTO ai_benchmark_pool(id,platform,author,author_id,title,source_url,cover_url,likes,comments,shares,collects,publish_date,category,keyword) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ' +
        'ON CONFLICT(id) DO UPDATE SET platform=excluded.platform,author=excluded.author,author_id=excluded.author_id,title=excluded.title,source_url=excluded.source_url,cover_url=excluded.cover_url,likes=MAX(ai_benchmark_pool.likes,excluded.likes),comments=MAX(ai_benchmark_pool.comments,excluded.comments),shares=MAX(ai_benchmark_pool.shares,excluded.shares),collects=MAX(ai_benchmark_pool.collects,excluded.collects),publish_date=CASE WHEN excluded.publish_date!=\'\' THEN excluded.publish_date ELSE ai_benchmark_pool.publish_date END,category=excluded.category,keyword=excluded.keyword,updated_at=CURRENT_TIMESTAMP'
      ).bind(id, platform, author, authorId, title, sourceUrl, coverUrl, likes, comments, shares, collects, publishDate, category, keyword));
    }
    if (stmts.length) await env.DB.batch(stmts);
    const cnt = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM ai_benchmark_pool').first();
    return response({ ok: true, upserted: stmts.length, total: Number(cnt?.cnt || 0) });
  }

  if (route === '/enqueue' && request.method === 'POST') {
    await canvasSchema(env.DB);
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const ids = Array.isArray(body?.ids) ? body.ids.map(x => String(x || '').trim()).filter(Boolean).slice(0, 50) : [];
    if (!ids.length) return response({ error: 'INVALID_IDS', message: '请提供要送入待加工库的素材 ID' }, 400);
    const spec = resolveEnqueueFactoryTarget(body);
    const { targetFactory, stage, statusLabel } = spec;
    const workDate = typeof body.workDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.workDate) ? body.workDate : mediaDeriveWorkDate('', '', null);

    const existingRows = await env.DB.prepare('SELECT id, payload_json FROM canvas_projects').all();
    const existingByUrl = new Map();
    const existingById = new Map();
    let maxOrder = 0;
    for (const r of (existingRows.results || [])) {
      try {
        const p = JSON.parse(r.payload_json || '{}');
        if (p.id) existingById.set(p.id, p);
        if (p.sourceUrl) {
          const nu = String(p.sourceUrl).split('?')[0].replace(/\/+$/, '');
          if (nu) existingByUrl.set(nu, p);
        }
        if (Number.isSafeInteger(p.queueOrder) && p.queueOrder > maxOrder) maxOrder = p.queueOrder;
      } catch { /* ignore */ }
    }

    let enqueued = 0;
    let upgraded = 0;
    let skipped = 0;
    const createdIds = [];
    const upgradedIds = [];
    const existingLocations = [];
    for (const bmId of ids) {
      const bm = await env.DB.prepare('SELECT * FROM ai_benchmark_pool WHERE id=?').bind(bmId).first();
      if (!bm) { skipped++; continue; }
      const normUrl = String(bm.source_url || '').split('?')[0].replace(/\/+$/, '');
      const fallbackPid = 'cp-bm-' + bm.id.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 60);
      const existing = (normUrl && existingByUrl.get(normUrl)) || existingById.get(fallbackPid) || null;
      if (existing) {
        const exIsBacklog = existing.queueStatus === 'queued' || existing.queueStatus === 'paused' || existing.stage === 'queued';
        if (exIsBacklog && (targetFactory === 'script' || targetFactory === 'video')) {
          const defaultBgm = existing.bgmTrack?.title ? existing.bgmTrack : pickDefaultBgmTrack(null, `${existing.title || bm.title} ${bm.category || ''}`);
          const upgradedPayload = buildUpgradedBenchmarkPayload(existing, bm, spec, defaultBgm);
          await env.DB.prepare(
            'UPDATE canvas_projects SET stage=?,status=?,payload_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?'
          ).bind(stage, statusLabel, JSON.stringify(upgradedPayload), existing.id).run();
          if (normUrl) existingByUrl.set(normUrl, upgradedPayload);
          existingById.set(existing.id, upgradedPayload);
          upgradedIds.push(existing.id);
          upgraded++;
          continue;
        }
        existingLocations.push({
          id: existing.id,
          title: existing.title || bm.title,
          location: describeProjectFactoryLocation(existing)
        });
        skipped++;
        continue;
      }
      const pid = fallbackPid || ('cp-' + crypto.randomUUID());
      maxOrder += 10;
      const title = (bm.author ? `@${bm.author} · ${bm.title}` : bm.title).slice(0, 160);
      const defaultBgm = pickDefaultBgmTrack(null, `${title} ${bm.category || ''}`);
      const payload = buildBenchmarkCanvasPayload(pid, bm, spec, maxOrder, workDate, defaultBgm);
      await env.DB.prepare(
        'INSERT INTO canvas_projects(id,title,work_date,group_name,stage,status,linked_video_id,payload_json) VALUES(?,?,?,?,?,?,?,?) ' +
        'ON CONFLICT(id) DO UPDATE SET title=excluded.title,payload_json=excluded.payload_json,updated_at=CURRENT_TIMESTAMP'
      ).bind(pid, payload.title, workDate, payload.groupName, stage, statusLabel, '', JSON.stringify(payload)).run();
      if (normUrl) existingByUrl.set(normUrl, payload);
      existingById.set(pid, payload);
      createdIds.push(pid);
      enqueued++;
    }
    return response({ ok: true, enqueued, upgraded, skipped, createdIds, upgradedIds, existingLocations });
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

const runnerReadyDatabases = new WeakSet();
async function runnerSchema(db) {
  if (runnerReadyDatabases.has(db)) return;
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS runner_heartbeats(runner_id TEXT PRIMARY KEY,hostname TEXT NOT NULL DEFAULT '',platform TEXT NOT NULL DEFAULT 'macos',status TEXT NOT NULL DEFAULT 'online',max_concurrency INTEGER NOT NULL DEFAULT 3,active_count INTEGER NOT NULL DEFAULT 0,active_ids_json TEXT NOT NULL DEFAULT '[]',capabilities_json TEXT NOT NULL DEFAULT '[]',last_log TEXT NOT NULL DEFAULT '',last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
  ).run();
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS runner_configs(runner_id TEXT PRIMARY KEY,display_name TEXT NOT NULL DEFAULT '',max_concurrency INTEGER NOT NULL DEFAULT 3,accepted_types_json TEXT NOT NULL DEFAULT '[\"video\",\"graphic\"]',paused INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
  ).run();
  const alterCols = [
    "ALTER TABLE runner_heartbeats ADD COLUMN display_name TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE runner_heartbeats ADD COLUMN accepted_types_json TEXT NOT NULL DEFAULT '[\"video\",\"graphic\"]'",
    "ALTER TABLE runner_heartbeats ADD COLUMN paused INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE runner_heartbeats ADD COLUMN sys_metrics_json TEXT NOT NULL DEFAULT '{}'",
    "ALTER TABLE runner_heartbeats ADD COLUMN workspace_root TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE runner_heartbeats ADD COLUMN runner_version TEXT NOT NULL DEFAULT ''"
  ];
  for (const sql of alterCols) {
    try { await db.prepare(sql).run(); } catch { /* ignore duplicate column */ }
  }
  runnerReadyDatabases.add(db);
}

async function appendDispatchEventD1(db, evt) {
  try {
    await canvasSchema(db);
    await db.prepare(
      'INSERT INTO dispatch_events(id,project_id,event_type,runner_id,lease_epoch,step_key,envelope_sha256,payload_json,created_at) VALUES(?,?,?,?,?,?,?,?,?)'
    ).bind(
      'de-' + crypto.randomUUID(),
      String(evt.projectId || ''),
      String(evt.eventType || 'EVENT'),
      String(evt.runnerId || ''),
      Number(evt.leaseEpoch || 0),
      String(evt.stepKey || ''),
      String(evt.envelopeSha256 || ''),
      JSON.stringify(evt.payload || {}),
      new Date().toISOString()
    ).run();
  } catch { /* non-blocking audit log */ }
}

async function loadDispatchEventsD1(db, projectId) {
  try {
    await canvasSchema(db);
    const res = await db.prepare('SELECT * FROM dispatch_events WHERE project_id=? ORDER BY created_at DESC LIMIT 50').bind(projectId).all();
    return (res.results || []).map(r => {
      let payload = {};
      try { payload = JSON.parse(r.payload_json || '{}'); } catch { payload = {}; }
      return {
        id: r.id,
        projectId: r.project_id,
        eventType: r.event_type,
        runnerId: r.runner_id,
        leaseEpoch: Number(r.lease_epoch || 0),
        stepKey: r.step_key,
        envelopeSha256: r.envelope_sha256,
        payload,
        createdAt: r.created_at
      };
    });
  } catch {
    return [];
  }
}

function sanitizeAcceptedTypes(raw, fallback = ['video', 'graphic']) {
  const arr = Array.isArray(raw) ? raw.map(x => String(x || '').trim()).filter(x => x === 'video' || x === 'graphic') : [];
  const unique = [...new Set(arr)];
  return unique.length ? unique : [...fallback];
}

function resolveDefaultRunnerAlias(runnerId = '', hostname = '') {
  const rid = String(runnerId || '').trim();
  if (rid.startsWith('human:')) return '人工 · ' + rid.slice(6);
  const hay = `${runnerId} ${hostname}`.toLowerCase();
  if (hay.includes('linzhihaodemacbook-air') || hay.includes('mac-home-air') || hay.includes('clone-1')) {
    return '视频分身 1 号 · 家里 Air';
  }
  if (hay.includes('macdemacbook-pro') || hay.includes('mac-office-mbp') || hay.includes('clone-2')) {
    return '视频分身 2 号 · 公司 MBP';
  }
  if (hay.includes('mac-home-2') || hay.includes('clone-3')) {
    return '视频分身 3 号 · Ruby 电脑';
  }
  return hostname || runnerId;
}

function normalizeRunnerAliasText(rawName = '', runnerId = '', hostname = '') {
  const name = String(rawName || '').trim();
  if (name === '视频分身 3 号 · 家里 Mac #2') return '视频分身 3 号 · Ruby 电脑';
  if (name === '视频分身 2 号 · 本机 MBP') return '视频分身 2 号 · 公司 MBP';
  if (name && name !== hostname && name !== runnerId) return name;
  return resolveDefaultRunnerAlias(runnerId, hostname);
}

function sanitizeRunnerConfig(raw = {}, runnerId = '') {
  const maxConcNum = Number(raw.maxConcurrency);
  return {
    runnerId: String(raw.runnerId || runnerId || '').trim().slice(0, 80),
    displayName: typeof raw.displayName === 'string' ? raw.displayName.trim().slice(0, 60) : '',
    maxConcurrency: Number.isFinite(maxConcNum) && maxConcNum > 0 ? Math.max(1, Math.min(8, Math.round(maxConcNum))) : 3,
    acceptedTypes: sanitizeAcceptedTypes(raw.acceptedTypes),
    paused: Boolean(raw.paused),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
  };
}

function mergeRunnerWithConfig(entry, cfg) {
  const acceptedTypes = cfg ? sanitizeAcceptedTypes(cfg.acceptedTypes) : sanitizeAcceptedTypes(entry.acceptedTypes);
  const paused = cfg ? Boolean(cfg.paused) : Boolean(entry.paused);
  const maxConcurrency = cfg && Number.isFinite(Number(cfg.maxConcurrency))
    ? Math.max(1, Math.min(8, Number(cfg.maxConcurrency)))
    : Math.max(1, Math.min(8, Number(entry.maxConcurrency || 3)));
  const rawName = (cfg && cfg.displayName) || entry.displayName || '';
  const displayName = normalizeRunnerAliasText(rawName, entry.runnerId, entry.hostname);
  return {
    ...entry,
    displayName,
    acceptedTypes,
    paused,
    maxConcurrency,
    status: entry.online ? (paused ? 'paused' : (entry.status || 'online')) : 'offline'
  };
}

function computeRunnerClusterStats(runners = [], projects = []) {
  const onlineRunners = runners.filter(r => r.online);
  const activeRunners = onlineRunners.filter(r => !r.paused);
  const clusterMax = activeRunners.reduce((sum, r) => sum + Math.max(1, Number(r.maxConcurrency || 3)), 0);
  const activeProjects = projects.filter(p => p.queueStatus === 'processing');
  const nowMs = Date.now();
  const claimedActiveCount = activeProjects.filter(p => Boolean(p.claimedBy) && (!p.leaseExpiresAt || Date.parse(p.leaseExpiresAt) > nowMs)).length;
  const runnersActiveSum = activeRunners.reduce((sum, r) => sum + Math.max(0, Number(r.activeCount || 0)), 0);
  const runningSlots = Math.max(runnersActiveSum, claimedActiveCount);
  const waitingClaimCount = Math.max(0, activeProjects.length - runningSlots);
  const countBy = list => ({
    queued: list.filter(p => p.queueStatus === 'queued').length,
    processing: list.filter(p => p.queueStatus === 'processing').length,
    waitingReview: list.filter(p => p.queueStatus === 'waiting_review').length,
    waitingApproval: list.filter(p => p.needsApproval).length,
    completed: list.filter(p => p.queueStatus === 'completed').length
  });
  const videoProjects = projects.filter(p => canvasNormalizeTaskType(p.taskType) === 'video');
  const graphicProjects = projects.filter(p => canvasNormalizeTaskType(p.taskType) === 'graphic');
  return {
    cluster: {
      onlineCount: onlineRunners.length,
      totalCount: runners.length,
      pausedCount: runners.filter(r => r.paused).length,
      activeConcurrency: activeProjects.length,
      runningSlots,
      waitingClaimCount,
      maxConcurrency: clusterMax || 3
    },
    counts: countBy(projects),
    countsByType: {
      video: countBy(videoProjects),
      graphic: countBy(graphicProjects)
    },
    consensusSkillUrl: '/skills/three-mac-cluster/SKILL.md',
    consensusDocUrl: '/docs/three-mac-consensus.md'
  };
}

function isPaidStepForProject(p) {
  return PAID_VIDEO_STEPS.has(p?.currentStep);
}

function validateRunnerReportAccess(current, body) {
  const reqRunnerId = typeof body.runnerId === 'string' ? body.runnerId.trim().slice(0, 80) : '';
  const boardOverride = Boolean(body.boardOverride);
  if (body.leaseEpoch !== undefined && body.leaseEpoch !== null) {
    const reqEpoch = Number(body.leaseEpoch);
    if ((!boardOverride && reqRunnerId && current.claimedBy && current.claimedBy !== reqRunnerId) || reqEpoch !== Number(current.leaseEpoch || 0)) {
      return {
        ok: false,
        err: { error: 'LEASE_LOST', code: 'LEASE_LOST', message: '任务已被其他电脑接管或租约已失效', currentEpoch: current.leaseEpoch, claimedBy: current.claimedBy }
      };
    }
  } else if (!boardOverride && reqRunnerId && current.claimedBy && current.claimedBy !== reqRunnerId && Date.parse(current.leaseExpiresAt || '') > Date.now()) {
    return {
      ok: false,
      err: { error: 'LEASE_LOST', code: 'LEASE_LOST', message: '任务已被其他电脑认领', currentEpoch: current.leaseEpoch, claimedBy: current.claimedBy }
    };
  }
  if (typeof body.expectedEnvelopeSha256 === 'string' && body.expectedEnvelopeSha256 && current.envelopeSha256 && body.expectedEnvelopeSha256 !== current.envelopeSha256) {
    return {
      ok: false,
      err: { error: 'ENVELOPE_CHANGED', code: 'ENVELOPE_CHANGED', message: '任务内容已更新，请重新拉取最新派单包', latestEnvelopeSha256: current.envelopeSha256 }
    };
  }
  const baseGates = current.gates && typeof current.gates === 'object' ? current.gates : {};
  const gatesIn = body.gates && typeof body.gates === 'object' ? body.gates : null;
  const mergedGates = gatesIn ? {
    scriptApproved: gatesIn.scriptApproved !== undefined ? Boolean(gatesIn.scriptApproved) : Boolean(baseGates.scriptApproved),
    imagesApproved: gatesIn.imagesApproved !== undefined ? Boolean(gatesIn.imagesApproved) : Boolean(baseGates.imagesApproved),
    videoReady: gatesIn.videoReady !== undefined ? Boolean(gatesIn.videoReady) : Boolean(baseGates.videoReady)
  } : baseGates;
  const directorApprovedAt = (mergedGates.scriptApproved && !current.directorApprovedAt)
    ? new Date().toISOString()
    : (typeof body.directorApprovedAt === 'string' ? body.directorApprovedAt.slice(0, 40) : current.directorApprovedAt);
  return { ok: true, reqRunnerId, mergedGates, directorApprovedAt };
}

function buildBoardClaimFields(current, body) {
  const reqRunner = typeof body.runnerId === 'string' ? body.runnerId.trim().slice(0, 80) : '';
  const opName = typeof body.operatorName === 'string' && body.operatorName.trim() ? body.operatorName.trim().slice(0, 40) : '看板成员';
  const claimantId = reqRunner || `human:${opName}`;
  const claimantAlias = reqRunner ? resolveDefaultRunnerAlias(reqRunner, opName || reqRunner) : `人工 · ${opName}`;
  const expMs = Date.parse(current.leaseExpiresAt || '');
  const activeOther = Boolean(current.claimedBy && current.claimedBy !== claimantId && Number.isFinite(expMs) && expMs > Date.now());
  if (activeOther && isPaidStepForProject(current) && !body.forcePaid) {
    return {
      ok: false,
      err: { error: 'PAID_STEP_ACTIVE', code: 'PAID_STEP_ACTIVE', message: `任务正由 ${current.claimedAlias || current.claimedBy} 执行付费步骤(${current.currentStep})且租约未过期，确认强行认领请传 forcePaid=true` }
    };
  }
  const prevEpoch = Number(current.leaseEpoch || 0);
  const nextEpoch = prevEpoch + 1;
  const leaseSecNum = Number(body.leaseSec);
  const leaseSec = Number.isFinite(leaseSecNum) ? Math.max(300, Math.min(86400, Math.round(leaseSecNum))) : 21600;
  const nowIso = new Date().toISOString();
  const leaseExpiresAt = new Date(Date.now() + leaseSec * 1000).toISOString();
  const convTitle = typeof body.convTitle === 'string' ? body.convTitle.trim().slice(0, 120) : '';
  return {
    ok: true,
    prevEpoch,
    nextEpoch,
    claimantId,
    claimantAlias,
    fields: {
      ...current,
      dispatchMode: 'pinned',
      targetRunnerId: claimantId,
      claimedBy: claimantId,
      claimedAlias: claimantAlias,
      claimedConvId: '',
      claimedConvTitle: convTitle,
      claimedAt: nowIso,
      leaseEpoch: nextEpoch,
      leaseExpiresAt,
      runnerState: 'executing',
      claimedStep: current.currentStep || '',
      queueStatus: current.queueStatus === 'queued' ? 'processing' : current.queueStatus,
      lastLog: `[看板直领] ${claimantAlias} 已在看板认领任务 (epoch #${nextEpoch})`,
      updatedAt: nowIso
    }
  };
}

function evaluateRunnerClaimEligibility(p, runnerId, nowMs, reclaim = false, runnerCfg = null) {
  if (!p || p.queueStatus !== 'processing' || p.needsApproval) return { ok: false, reason: 'not_eligible' };
  if (p.runnerState === 'waiting_credentials' || p.runnerState === 'stalled') {
    return { ok: false, reason: p.runnerState };
  }
  const cfg = runnerCfg || { paused: false, acceptedTypes: ['video', 'graphic'] };
  if (cfg.paused) return { ok: false, reason: 'runner_paused' };
  const tt = canvasNormalizeTaskType(p.taskType);
  if (!sanitizeAcceptedTypes(cfg.acceptedTypes).includes(tt)) return { ok: false, reason: 'type_filtered' };
  if (p.dispatchMode === 'pinned' && p.targetRunnerId && p.targetRunnerId !== runnerId) {
    return { ok: false, reason: 'pinned_other' };
  }
  const expMs = Date.parse(p.leaseExpiresAt || '');
  if (p.claimedBy && Number.isFinite(expMs) && expMs > nowMs) {
    return { ok: false, reason: 'active_lease' };
  }
  if (p.claimedBy && p.claimedBy !== runnerId && (!Number.isFinite(expMs) || expMs <= nowMs) && isPaidStepForProject(p) && p.runnerState && p.runnerState !== 'claimed') {
    return { ok: false, reason: 'paid_expired', paidExpired: true };
  }
  if (!reclaim && p.claimedBy === runnerId && (p.runnerState === 'claimed' || p.runnerState === 'executing' || p.runnerState === 'running') && (!p.claimedStep || p.claimedStep === p.currentStep)) {
    return { ok: false, reason: 'already_claimed_step' };
  }
  return { ok: true };
}

function canRunnerClaimProject(p, runnerId, nowMs, reclaim = false, runnerCfg = null) {
  return evaluateRunnerClaimEligibility(p, runnerId, nowMs, reclaim, runnerCfg).ok;
}

function sortClaimCandidates(projects = [], runnerId = '') {
  return [...projects].sort((a, b) => {
    const aPinned = a.dispatchMode === 'pinned' && a.targetRunnerId === runnerId ? 0 : 1;
    const bPinned = b.dispatchMode === 'pinned' && b.targetRunnerId === runnerId ? 0 : 1;
    if (aPinned !== bPinned) return aPinned - bPinned;
    return (Number(a.queueOrder || 1000) - Number(b.queueOrder || 1000)) || String(a.updatedAt || '').localeCompare(String(b.updatedAt || ''));
  });
}

const RUNNER_ORPHAN_CLAIM_TIMEOUT_MS = 15 * 60 * 1000;
const RUNNER_STALLED_CLAIM_TIMEOUT_MS = 90 * 60 * 1000;

function buildClaimedProjectUpdate(p, runnerId, hostLabel, leaseExpiresAt, updatedAt, convInfo = {}) {
  const label = hostLabel || resolveDefaultRunnerAlias(runnerId, runnerId);
  const nextEpoch = Math.max(0, Number(p.leaseEpoch || 0)) + 1;
  const claimedConvId = typeof convInfo.claimedConvId === 'string' && convInfo.claimedConvId.trim()
    ? convInfo.claimedConvId.trim().slice(0, 80)
    : (p.claimedConvId || p.stage2ConvId || p.stage1ConvId || p.conversationId || '');
  const claimedConvTitle = typeof convInfo.claimedConvTitle === 'string' && convInfo.claimedConvTitle.trim()
    ? convInfo.claimedConvTitle.trim().slice(0, 120)
    : (p.claimedConvTitle || '');
  const convLabel = claimedConvTitle ? ` · 对话「${claimedConvTitle}」` : (claimedConvId ? ` · 对话(${claimedConvId.slice(0, 8)})` : '');
  const claimedAt = updatedAt || new Date().toISOString();
  return {
    ...p,
    claimedBy: runnerId,
    claimedAlias: label,
    claimedConvId,
    claimedConvTitle,
    claimedAt,
    leaseExpiresAt,
    leaseEpoch: nextEpoch,
    runnerState: 'claimed',
    claimedStep: p.currentStep || '',
    lastLog: `[${label}${convLabel}] 已认领并落盘任务单 (epoch #${nextEpoch})，等待/执行 ${p.currentStep}`,
    ...(updatedAt ? { updatedAt } : {})
  };
}

function buildReleasedProjectUpdate(current, nextEpoch, logMsg, options = {}) {
  const keepTarget = Boolean(options.keepTarget);
  return {
    ...current,
    dispatchMode: keepTarget ? canvasNormalizeDispatchMode(current.dispatchMode) : 'auto',
    targetRunnerId: keepTarget ? (current.targetRunnerId || '') : '',
    claimedBy: '',
    claimedAlias: '',
    claimedConvId: '',
    claimedConvTitle: '',
    claimedAt: '',
    leaseExpiresAt: '',
    leaseEpoch: nextEpoch,
    runnerState: options.runnerState || (keepTarget ? 'handoff_ready' : 'released'),
    claimedStep: '',
    lastLog: logMsg
  };
}

function classifyHeartbeatRevokeReason(proj, runnerId) {
  if (!proj) return { reason: 'not_found', queueStatus: '', currentStep: '', runnerState: '', claimedBy: '', leaseEpoch: 0 };
  let reason = 'queue_changed';
  if (proj.queueStatus === 'completed' || proj.currentStep === 'done' || proj.stage === 'done') {
    reason = 'already_completed';
  } else if (!proj.claimedBy && proj.runnerState === 'handoff_ready') {
    reason = 'handoff_completed';
  } else if (proj.runnerState === 'waiting_credentials') {
    reason = 'waiting_credentials';
  } else if (proj.claimedBy && proj.claimedBy !== runnerId) {
    reason = 'reassigned_to_other';
  } else if (proj.runnerState === 'stale_released' || proj.runnerState === 'released') {
    reason = proj.runnerState;
  }
  return {
    reason,
    queueStatus: proj.queueStatus || '',
    currentStep: proj.currentStep || '',
    runnerState: proj.runnerState || '',
    claimedBy: proj.claimedBy || '',
    leaseEpoch: Number(proj.leaseEpoch || 0)
  };
}

function evaluateHeartbeatLeaseAction(proj, runnerId, nowMs) {
  if (!proj || proj.claimedBy !== runnerId || proj.queueStatus !== 'processing') {
    return { action: 'revoke' };
  }
  if (proj.runnerState === 'claimed' && !isPaidStepForProject(proj)) {
    if (!proj.claimedAt && !proj.claimedConvId) {
      return { action: 'renew', stampClaimedAt: true };
    }
    const baseMs = Date.parse(proj.claimedAt || proj.updatedAt || '');
    const timeoutMs = proj.claimedConvId ? RUNNER_STALLED_CLAIM_TIMEOUT_MS : RUNNER_ORPHAN_CLAIM_TIMEOUT_MS;
    if (Number.isFinite(baseMs) && (nowMs - baseMs) >= timeoutMs) {
      return { action: 'stale_release', timeoutMs, hasConv: Boolean(proj.claimedConvId) };
    }
  }
  return { action: 'renew', stampClaimedAt: false };
}

async function handleRunner(request, env, url) {
  if (useGdriveStore(env)) return handleRunnerGdrive(request, env, url);
  await runnerSchema(env.DB);
  await canvasSchema(env.DB);
  const route = url.pathname.slice('/api/runner'.length);

  if (route === '/status' && request.method === 'GET') {
    const [runnersRes, cfgRes, projRes] = await Promise.all([
      env.DB.prepare('SELECT * FROM runner_heartbeats ORDER BY last_seen_at DESC LIMIT 12').all(),
      env.DB.prepare('SELECT * FROM runner_configs').all(),
      env.DB.prepare('SELECT * FROM canvas_projects').all()
    ]);
    const cfgMap = new Map();
    for (const c of cfgRes.results || []) {
      let acceptedTypes = ['video', 'graphic'];
      try { acceptedTypes = JSON.parse(c.accepted_types_json || '["video","graphic"]'); } catch { /* ignore */ }
      cfgMap.set(c.runner_id, sanitizeRunnerConfig({
        runnerId: c.runner_id,
        displayName: c.display_name,
        maxConcurrency: c.max_concurrency,
        acceptedTypes,
        paused: Boolean(c.paused),
        updatedAt: c.updated_at
      }, c.runner_id));
    }
    const now = Date.now();
    const runners = (runnersRes.results || []).map(r => {
      const seenMs = Date.parse(r.last_seen_at || '');
      const ageSec = Number.isFinite(seenMs) ? Math.max(0, Math.round((now - seenMs) / 1000)) : 99999;
      let activeIds = [];
      let capabilities = [];
      let acceptedTypes = ['video', 'graphic'];
      let sysMetrics = null;
      try { activeIds = JSON.parse(r.active_ids_json || '[]'); } catch { activeIds = []; }
      try { capabilities = JSON.parse(r.capabilities_json || '[]'); } catch { capabilities = []; }
      try { acceptedTypes = JSON.parse(r.accepted_types_json || '["video","graphic"]'); } catch { acceptedTypes = ['video', 'graphic']; }
      try { sysMetrics = r.sys_metrics_json ? JSON.parse(r.sys_metrics_json) : null; } catch { sysMetrics = null; }
      const base = {
        runnerId: r.runner_id,
        hostname: r.hostname,
        displayName: r.display_name || r.hostname || r.runner_id,
        platform: r.platform,
        online: ageSec <= 240,
        ageSec,
        status: ageSec <= 240 ? (r.status || 'online') : 'offline',
        maxConcurrency: Number(r.max_concurrency || 3),
        activeCount: Number(r.active_count || 0),
        activeIds: Array.isArray(activeIds) ? activeIds : [],
        capabilities: Array.isArray(capabilities) ? capabilities : [],
        acceptedTypes: sanitizeAcceptedTypes(acceptedTypes),
        paused: Boolean(r.paused),
        sysMetrics,
        workspaceRoot: r.workspace_root || '',
        runnerVersion: r.runner_version || '',
        lastLog: r.last_log || '',
        lastSeenAt: r.last_seen_at
      };
      return mergeRunnerWithConfig(base, cfgMap.get(r.runner_id));
    });
    const projects = (projRes.results || []).map(canvasFormatProject);
    const stats = computeRunnerClusterStats(runners, projects);
    return response({ ok: true, onlineCount: stats.cluster.onlineCount, runners, ...stats, serverTime: new Date().toISOString() });
  }

  const authError = mediaAuthorizeWrite(request, url);
  if (authError) return authError;

  if (route === '/tts' && request.method === 'POST') return handleRunnerTtsProxy(request, env);
  if (route === '/tts' && request.method === 'POST') return handleRunnerTtsProxy(request, env);
  if (route.startsWith('/drive/') && request.method === 'POST') return handleRunnerDriveProxy(request, env, route);

  if (route === '/config' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const runnerId = typeof body?.runnerId === 'string' && body.runnerId.trim() ? body.runnerId.trim().slice(0, 80) : '';
    if (!runnerId) return response({ error: 'INVALID_RUNNER', message: '缺少 runnerId' }, 400);
    const existingCfg = await env.DB.prepare('SELECT * FROM runner_configs WHERE runner_id=?').bind(runnerId).first();
    let prevTypes = ['video', 'graphic'];
    if (existingCfg?.accepted_types_json) {
      try { prevTypes = JSON.parse(existingCfg.accepted_types_json); } catch { /* ignore */ }
    }
    const cfg = sanitizeRunnerConfig({
      runnerId,
      displayName: body.displayName !== undefined ? body.displayName : (existingCfg?.display_name || ''),
      maxConcurrency: body.maxConcurrency !== undefined ? body.maxConcurrency : (existingCfg?.max_concurrency || 3),
      acceptedTypes: body.acceptedTypes !== undefined ? body.acceptedTypes : prevTypes,
      paused: body.paused !== undefined ? body.paused : Boolean(existingCfg?.paused),
      updatedAt: new Date().toISOString()
    }, runnerId);
    await env.DB.prepare(
      'INSERT INTO runner_configs(runner_id,display_name,max_concurrency,accepted_types_json,paused,updated_at) VALUES(?,?,?,?,?,?) ' +
      'ON CONFLICT(runner_id) DO UPDATE SET display_name=excluded.display_name,max_concurrency=excluded.max_concurrency,accepted_types_json=excluded.accepted_types_json,paused=excluded.paused,updated_at=excluded.updated_at'
    ).bind(cfg.runnerId, cfg.displayName, cfg.maxConcurrency, JSON.stringify(cfg.acceptedTypes), cfg.paused ? 1 : 0, cfg.updatedAt).run();
    await env.DB.prepare('UPDATE runner_heartbeats SET display_name=?, max_concurrency=?, accepted_types_json=?, paused=? WHERE runner_id=?')
      .bind(cfg.displayName, cfg.maxConcurrency, JSON.stringify(cfg.acceptedTypes), cfg.paused ? 1 : 0, cfg.runnerId).run();
    return response({ ok: true, config: cfg });
  }

  if (route === '/heartbeat' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const runnerId = typeof body?.runnerId === 'string' && body.runnerId.trim() ? body.runnerId.trim().slice(0, 80) : '';
    if (!runnerId) return response({ error: 'INVALID_RUNNER', message: '缺少 runnerId' }, 400);
    const hostname = typeof body.hostname === 'string' ? body.hostname.trim().slice(0, 80) : runnerId;
    const platform = typeof body.platform === 'string' ? body.platform.trim().slice(0, 32) : 'macos';
    const existingCfgRow = await env.DB.prepare('SELECT * FROM runner_configs WHERE runner_id=?').bind(runnerId).first();
    let cfgTypes = null;
    if (existingCfgRow?.accepted_types_json) {
      try { cfgTypes = JSON.parse(existingCfgRow.accepted_types_json); } catch { /* ignore */ }
    }
    const displayName = (existingCfgRow?.display_name) || (typeof body.displayName === 'string' ? body.displayName.trim().slice(0, 60) : '') || hostname;
    const paused = existingCfgRow ? Boolean(existingCfgRow.paused) : Boolean(body.paused);
    const maxConcurrency = existingCfgRow ? Number(existingCfgRow.max_concurrency || 3) : Math.max(1, Math.min(8, Number(body.maxConcurrency || 3) || 3));
    const acceptedTypes = cfgTypes ? sanitizeAcceptedTypes(cfgTypes) : sanitizeAcceptedTypes(body.acceptedTypes);
    const status = paused ? 'paused' : (typeof body.status === 'string' ? body.status.trim().slice(0, 24) : 'online');
    const activeIds = Array.isArray(body.activeIds) ? body.activeIds.slice(0, 20).map(String) : [];
    const capabilities = Array.isArray(body.capabilities) ? body.capabilities.slice(0, 20).map(String) : [];
    const sysMetrics = body.sysMetrics && typeof body.sysMetrics === 'object' ? body.sysMetrics : {};
    const workspaceRoot = typeof body.workspaceRoot === 'string' ? body.workspaceRoot.trim().slice(0, 200) : '';
    const runnerVersion = typeof body.runnerVersion === 'string' ? body.runnerVersion.trim().slice(0, 40) : '';
    const lastLog = typeof body.lastLog === 'string' ? body.lastLog.slice(0, 300) : '';
    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      'INSERT INTO runner_heartbeats(runner_id,hostname,display_name,platform,status,max_concurrency,active_count,active_ids_json,capabilities_json,accepted_types_json,paused,sys_metrics_json,workspace_root,runner_version,last_log,last_seen_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ' +
      'ON CONFLICT(runner_id) DO UPDATE SET hostname=excluded.hostname,display_name=excluded.display_name,platform=excluded.platform,status=excluded.status,max_concurrency=excluded.max_concurrency,active_count=excluded.active_count,active_ids_json=excluded.active_ids_json,capabilities_json=excluded.capabilities_json,accepted_types_json=excluded.accepted_types_json,paused=excluded.paused,sys_metrics_json=excluded.sys_metrics_json,workspace_root=excluded.workspace_root,runner_version=excluded.runner_version,last_log=excluded.last_log,last_seen_at=excluded.last_seen_at'
    ).bind(
      runnerId, hostname, displayName, platform, status, maxConcurrency, activeIds.length,
      JSON.stringify(activeIds), JSON.stringify(capabilities), JSON.stringify(acceptedTypes),
      paused ? 1 : 0, JSON.stringify(sysMetrics), workspaceRoot, runnerVersion, lastLog, nowIso
    ).run();

    const revokedIds = [];
    const revokedDetails = {};
    const nowMs = Date.now();
    const nextLeaseIso = new Date(nowMs + 300 * 1000).toISOString();
    for (const aid of activeIds) {
      const row = await env.DB.prepare('SELECT * FROM canvas_projects WHERE id=?').bind(aid).first();
      if (!row) {
        revokedIds.push(aid);
        revokedDetails[aid] = classifyHeartbeatRevokeReason(null, runnerId);
        continue;
      }
      const proj = canvasFormatProject(row);
      const leaseAct = evaluateHeartbeatLeaseAction(proj, runnerId, nowMs);
      if (leaseAct.action === 'revoke') {
        revokedIds.push(aid);
        revokedDetails[aid] = classifyHeartbeatRevokeReason(proj, runnerId);
      } else if (leaseAct.action === 'stale_release') {
        const nextEpoch = Number(proj.leaseEpoch || 0) + 1;
        const staleMinutes = Math.round(leaseAct.timeoutMs / 60000);
        const logMsg = `[看板自愈] 原认领(${runnerId}) ${leaseAct.hasConv ? '对话停滞' : '无对话孤儿'}占槽超 ${staleMinutes} 分钟，僵尸占槽超时自动释放 (epoch #${nextEpoch})`;
        const released = await stampDispatchEnvelope(
          buildReleasedProjectUpdate(proj, nextEpoch, logMsg, { keepTarget: true, runnerState: 'stale_released' }),
          proj
        );
        await env.DB.prepare(
          'UPDATE canvas_projects SET lease_epoch=?, envelope_version=?, envelope_sha256=?, payload_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=?'
        ).bind(nextEpoch, released.envelopeVersion, released.envelopeSha256, JSON.stringify(released), aid).run();
        await appendDispatchEventD1(env.DB, {
          projectId: aid,
          eventType: 'RELEASED',
          runnerId,
          leaseEpoch: nextEpoch,
          stepKey: proj.currentStep,
          envelopeSha256: released.envelopeSha256,
          payload: { reason: 'stale_released', hasConv: leaseAct.hasConv }
        });
        revokedIds.push(aid);
        revokedDetails[aid] = classifyHeartbeatRevokeReason(released, runnerId);
      } else {
        const renewed = {
          ...proj,
          leaseExpiresAt: nextLeaseIso,
          ...(leaseAct.stampClaimedAt ? { claimedAt: nowIso } : {})
        };
        await env.DB.prepare('UPDATE canvas_projects SET payload_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND lease_epoch=?')
          .bind(JSON.stringify(renewed), aid, Number(proj.leaseEpoch || 0)).run();
      }
    }

    return response({
      ok: true,
      runnerId,
      serverTime: nowIso,
      serverConfig: { displayName, paused, maxConcurrency, acceptedTypes },
      revokedIds,
      revokedDetails
    });
  }

  if (route === '/claim' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const runnerId = typeof body?.runnerId === 'string' && body.runnerId.trim() ? body.runnerId.trim().slice(0, 80) : '';
    if (!runnerId) return response({ error: 'INVALID_RUNNER', message: '缺少 runnerId' }, 400);
    const hostLabel = typeof body?.displayName === 'string' && body.displayName.trim()
      ? body.displayName.trim().slice(0, 60)
      : (typeof body?.hostname === 'string' && body.hostname.trim() && body.hostname.trim() !== runnerId ? body.hostname.trim().slice(0, 80) : resolveDefaultRunnerAlias(runnerId, body?.hostname || runnerId));
    const convInfo = {
      claimedConvId: typeof body?.convId === 'string' ? body.convId : (typeof body?.claimedConvId === 'string' ? body.claimedConvId : ''),
      claimedConvTitle: typeof body?.convTitle === 'string' ? body.convTitle : (typeof body?.claimedConvTitle === 'string' ? body.claimedConvTitle : '')
    };
    const reclaim = Boolean(body?.reclaim);
    const maxSlots = Math.max(1, Math.min(5, Number(body.maxSlots || 1) || 1));
    const leaseSec = Math.max(60, Math.min(600, Number(body.leaseSec || 300) || 300));
    const existingCfgRow = await env.DB.prepare('SELECT * FROM runner_configs WHERE runner_id=?').bind(runnerId).first();
    let cfgTypes = null;
    if (existingCfgRow?.accepted_types_json) {
      try { cfgTypes = JSON.parse(existingCfgRow.accepted_types_json); } catch { /* ignore */ }
    }
    const runnerCfg = {
      paused: existingCfgRow ? Boolean(existingCfgRow.paused) : Boolean(body.paused),
      acceptedTypes: cfgTypes ? sanitizeAcceptedTypes(cfgTypes) : sanitizeAcceptedTypes(body.acceptedTypes),
      maxConcurrency: existingCfgRow ? Number(existingCfgRow.max_concurrency || 3) : Math.max(1, Math.min(8, Number(body.maxConcurrency || 3) || 3))
    };
    if (runnerCfg.paused) {
      return response({ ok: true, runnerId, claimed: [], dispatchEnvelopes: {}, reason: 'paused' });
    }

    const nowMs = Date.now();
    const leaseExpiresAt = new Date(nowMs + leaseSec * 1000).toISOString();
    const rowsRes = await env.DB.prepare('SELECT * FROM canvas_projects').all();
    const allProjects = (rowsRes.results || []).map(canvasFormatProject);
    const activeOwned = allProjects.filter(p => p.queueStatus === 'processing' && p.claimedBy === runnerId && Date.parse(p.leaseExpiresAt || '') > nowMs).length;
    if (activeOwned >= runnerCfg.maxConcurrency) {
      return response({ ok: true, runnerId, claimed: [], dispatchEnvelopes: {}, reason: 'full' });
    }

    const candidates = sortClaimCandidates(allProjects.filter(p => p.queueStatus === 'processing' && !p.needsApproval), runnerId);
    const claimed = [];
    const dispatchEnvelopes = {};
    const remainingCap = Math.max(0, Math.min(maxSlots, runnerCfg.maxConcurrency - activeOwned));

    for (const p of candidates) {
      if (claimed.length >= remainingCap) break;
      const elig = evaluateRunnerClaimEligibility(p, runnerId, nowMs, reclaim, runnerCfg);
      if (!elig.ok) {
        if (elig.paidExpired && p.runnerState !== 'lease_expired_paid') {
          const flagged = { ...p, runnerState: 'lease_expired_paid', lastLog: `[${p.claimedBy}] 付费步(${p.currentStep})租约已过期，等待人工确认后转交` };
          await env.DB.prepare('UPDATE canvas_projects SET payload_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND lease_epoch=?')
            .bind(JSON.stringify(flagged), p.id, Number(p.leaseEpoch || 0)).run();
          await appendDispatchEventD1(env.DB, {
            projectId: p.id, eventType: 'LEASE_EXPIRED', runnerId: p.claimedBy, leaseEpoch: p.leaseEpoch,
            stepKey: p.currentStep, envelopeSha256: p.envelopeSha256, payload: { paidProtected: true }
          });
        }
        continue;
      }
      const prevEpoch = Number(p.leaseEpoch || 0);
      const stamped = await stampDispatchEnvelope(buildClaimedProjectUpdate(p, runnerId, hostLabel, leaseExpiresAt, undefined, convInfo));
      const res = await env.DB.prepare(
        'UPDATE canvas_projects SET lease_epoch=lease_epoch+1, envelope_version=?, envelope_sha256=?, payload_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND lease_epoch=?'
      ).bind(stamped.envelopeVersion, stamped.envelopeSha256, JSON.stringify(stamped), p.id, prevEpoch).run();
      if (res.meta?.changes !== 1) continue;
      claimed.push(stamped);
      dispatchEnvelopes[stamped.id] = buildCanonicalDispatchEnvelope(stamped);
      await appendDispatchEventD1(env.DB, {
        projectId: stamped.id, eventType: 'CLAIMED', runnerId, leaseEpoch: stamped.leaseEpoch,
        stepKey: stamped.currentStep, envelopeSha256: stamped.envelopeSha256, payload: { hostLabel }
      });
    }
    return response({ ok: true, runnerId, claimed, dispatchEnvelopes });
  }

  if (route === '/report' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const row = await env.DB.prepare('SELECT * FROM canvas_projects WHERE id=?').bind(id).first();
    if (!row) return response({ error: 'NOT_FOUND' }, 404);
    const current = canvasFormatProject(row);
    const access = validateRunnerReportAccess(current, body);
    if (!access.ok) return response(access.err, 409);
    const { reqRunnerId, mergedGates, directorApprovedAt } = access;

    const nextStep = typeof body.currentStep === 'string' && CANVAS_STEPS.has(body.currentStep) ? body.currentStep : current.currentStep;
    const nextStage = typeof body.stage === 'string' && CANVAS_STAGES.has(body.stage) ? body.stage : current.stage;
    const nextQueueStatus = typeof body.queueStatus === 'string' && CANVAS_QUEUE_STATUSES.has(body.queueStatus) ? body.queueStatus : current.queueStatus;
    const nextStatus = typeof body.status === 'string' && body.status.trim() ? body.status.trim().slice(0, 40) : current.status;
    const mergedManifest = body.artifactManifest !== undefined
      ? canvasMergeArtifactManifest(current.artifactManifest, body.artifactManifest)
      : current.artifactManifest;
    const mergedGraphicMeta = body.graphicMeta !== undefined
      ? canvasSanitizeGraphicMeta({ ...current.graphicMeta, ...body.graphicMeta })
      : current.graphicMeta;
    const mergedFeishuOrigin = body.feishuOrigin !== undefined
      ? canvasSanitizeFeishuOrigin({ ...(current.feishuOrigin || {}), ...(body.feishuOrigin || {}) })
      : (current.feishuOrigin || null);
    const burnFlow = body.creditsDelta !== undefined && Number.isFinite(Number(body.creditsDelta)) && Number(body.creditsDelta) < 0
      ? Math.abs(Math.round(Number(body.creditsDelta)))
      : (Number(body.flowCreditsUsed || 0) > 0 ? Math.round(Number(body.flowCreditsUsed)) : 0);
    const addGemini = Number.isFinite(Number(body.geminiCalls)) && Number(body.geminiCalls) > 0 ? Math.round(Number(body.geminiCalls)) : 0;
    const prevUsage = current.usageMetrics || {};
    const nextUsageMetrics = (burnFlow > 0 || addGemini > 0)
      ? canvasSanitizeUsage({
          ...prevUsage,
          flowCredits: Math.round(Number(prevUsage.flowCredits || 0)) + burnFlow,
          geminiCalls: Math.round(Number(prevUsage.geminiCalls || 0)) + addGemini,
          creditsConfirmed: true,
          creditsNote: typeof body.creditsDetail === 'string' && body.creditsDetail.trim()
            ? body.creditsDetail.trim().slice(0, 160)
            : (prevUsage.creditsNote || 'Google One 实耗已确认')
        })
      : prevUsage;
    const nextLinkedVideoIdD1 = [
      body.linkedVideoId,
      body.videoId,
      body.artifactManifest?.linkedVideoId,
      mergedManifest?.linkedVideoId,
      current.linkedVideoId
    ].find(v => typeof v === 'string' && MEDIA_ID_RE.test(v.trim()))?.trim() || '';
    const updatedRaw = {
      ...current,
      linkedVideoId: nextLinkedVideoIdD1,
      dispatchMode: body.dispatchMode !== undefined ? canvasNormalizeDispatchMode(body.dispatchMode) : current.dispatchMode,
      targetRunnerId: typeof body.targetRunnerId === 'string' ? body.targetRunnerId.trim().slice(0, 80) : current.targetRunnerId,
      stage: nextStage,
      status: nextStatus,
      queueStatus: nextQueueStatus,
      currentStep: nextStep,
      stepNote: typeof body.stepNote === 'string' ? body.stepNote.slice(0, 240) : current.stepNote,
      claimedBy: typeof body.claimedBy === 'string' ? body.claimedBy.slice(0, 80) : current.claimedBy,
      claimedAlias: body.claimedBy === ''
        ? ''
        : (typeof body.claimedAlias === 'string' ? body.claimedAlias.slice(0, 80) : (reqRunnerId ? resolveDefaultRunnerAlias(reqRunnerId, reqRunnerId) : current.claimedAlias)),
      claimedConvId: typeof body.claimedConvId === 'string' ? body.claimedConvId.slice(0, 80) : (typeof body.convId === 'string' ? body.convId.slice(0, 80) : current.claimedConvId),
      claimedConvTitle: typeof body.claimedConvTitle === 'string' ? body.claimedConvTitle.slice(0, 120) : (typeof body.convTitle === 'string' ? body.convTitle.slice(0, 120) : current.claimedConvTitle),
      claimedAt: body.claimedBy === '' ? '' : (current.claimedAt || ''),
      leaseExpiresAt: typeof body.leaseExpiresAt === 'string' ? body.leaseExpiresAt.slice(0, 40) : current.leaseExpiresAt,
      runnerState: typeof body.runnerState === 'string' ? body.runnerState.slice(0, 32) : current.runnerState,
      claimedStep: body.claimedBy === '' ? '' : (typeof body.claimedStep === 'string' ? body.claimedStep.slice(0, 40) : current.claimedStep),
      lastLog: typeof body.lastLog === 'string' ? body.lastLog.slice(0, 400) : current.lastLog,
      needsApproval: body.needsApproval !== undefined ? Boolean(body.needsApproval) : current.needsApproval,
      gates: mergedGates,
      directorApprovedAt,
      embedHiCreator: body.embedHiCreator !== undefined ? canvasNormalizeEmbedHiCreator(body.embedHiCreator) : current.embedHiCreator,
      selectionBrief: body.selectionBrief !== undefined ? canvasSanitizeSelectionBrief(body.selectionBrief) : canvasSanitizeSelectionBrief(current.selectionBrief),
      scriptPlan: body.scriptPlan !== undefined ? canvasSanitizeScriptPlan(body.scriptPlan) : current.scriptPlan,
      usageMetrics: nextUsageMetrics,
      artifactManifest: mergedManifest,
      graphicMeta: mergedGraphicMeta,
      feishuOrigin: mergedFeishuOrigin
    };
    const updated = await stampDispatchEnvelope(updatedRaw, current);
    await env.DB.prepare(
      'UPDATE canvas_projects SET stage=?, status=?, linked_video_id=?, dispatch_mode=?, target_runner_id=?, envelope_version=?, envelope_sha256=?, artifact_manifest_json=?, graphic_meta_json=?, payload_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=?'
    ).bind(
      nextStage, nextStatus, updated.linkedVideoId || '', updated.dispatchMode, updated.targetRunnerId, updated.envelopeVersion, updated.envelopeSha256,
      JSON.stringify(updated.artifactManifest), JSON.stringify(updated.graphicMeta), JSON.stringify(updated), id
    ).run();
    await appendDispatchEventD1(env.DB, {
      projectId: id,
      eventType: nextStep === 'done' || nextQueueStatus === 'completed' ? 'COMPLETED' : (body.artifactManifest ? 'ARTIFACT_RECORDED' : 'STEP_COMPLETED'),
      runnerId: reqRunnerId || updated.claimedBy,
      leaseEpoch: updated.leaseEpoch,
      stepKey: nextStep,
      envelopeSha256: updated.envelopeSha256,
      payload: { runnerState: updated.runnerState, lastLog: updated.lastLog }
    });
    const credits = await recordRunnerCreditUsage(env, reqRunnerId || updated.claimedBy, id, {
      ...body,
      videoId: updated.linkedVideoId || body.videoId || '',
      videoTitle: updated.title,
      skipProjectSync: true
    });
    return response({ ok: true, project: updated, ...(credits ? { credits } : {}) });
  }

  if (route === '/takeover' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const row = await env.DB.prepare('SELECT * FROM canvas_projects WHERE id=?').bind(id).first();
    if (!row) return response({ error: 'NOT_FOUND' }, 404);
    const current = canvasFormatProject(row);
    const expMs = Date.parse(current.leaseExpiresAt || '');
    const activeLease = Boolean(current.claimedBy && Number.isFinite(expMs) && expMs > Date.now());
    if (activeLease && isPaidStepForProject(current) && !body.forcePaid) {
      return response({ error: 'PAID_STEP_ACTIVE', code: 'PAID_STEP_ACTIVE', message: `任务正由 ${current.claimedBy} 执行付费步骤(${current.currentStep})且租约未过期，确认强行抢占请传 forcePaid=true` }, 409);
    }
    const targetRunnerId = typeof body.targetRunnerId === 'string' ? body.targetRunnerId.trim().slice(0, 80) : '';
    const dispatchMode = targetRunnerId ? 'pinned' : (body.dispatchMode === 'pinned' ? 'pinned' : 'auto');
    const nextEpoch = Number(current.leaseEpoch || 0) + 1;
    const prevOwner = current.claimedBy || '未认领';
    const updated = await stampDispatchEnvelope({
      ...current,
      dispatchMode,
      targetRunnerId,
      claimedBy: '',
      claimedAlias: '',
      claimedConvId: '',
      claimedConvTitle: '',
      leaseExpiresAt: '',
      leaseEpoch: nextEpoch,
      runnerState: 'handoff_ready',
      claimedStep: '',
      lastLog: targetRunnerId
        ? `[看板调度] 已从 ${prevOwner} 转交至 ${targetRunnerId} (epoch #${nextEpoch})，保留全部历史工件`
        : `[看板调度] 已从 ${prevOwner} 释放至集群公池 (epoch #${nextEpoch})，保留全部历史工件`
    }, current);
    await env.DB.prepare(
      'UPDATE canvas_projects SET dispatch_mode=?, target_runner_id=?, lease_epoch=?, envelope_version=?, envelope_sha256=?, payload_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=?'
    ).bind(dispatchMode, targetRunnerId, nextEpoch, updated.envelopeVersion, updated.envelopeSha256, JSON.stringify(updated), id).run();
    await appendDispatchEventD1(env.DB, {
      projectId: id, eventType: 'TAKEN_OVER', runnerId: targetRunnerId || '', leaseEpoch: nextEpoch,
      stepKey: current.currentStep, envelopeSha256: updated.envelopeSha256, payload: { from: prevOwner, to: targetRunnerId || 'auto_pool' }
    });
    return response({ ok: true, project: updated });
  }

  if (route === '/release' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const row = await env.DB.prepare('SELECT * FROM canvas_projects WHERE id=?').bind(id).first();
    if (!row) return response({ error: 'NOT_FOUND' }, 404);
    const current = canvasFormatProject(row);
    const nextEpoch = Number(current.leaseEpoch || 0) + 1;
    const prevOwner = current.claimedBy || '';
    const keepTarget = Boolean(body?.keepTarget);
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 80) : '';
    const reasonNote = reason ? `（原因：${reason}）` : '';
    const logMsg = keepTarget
      ? `[看板调度] 已释放原租约 (${prevOwner || '空闲'}) 并保留定向目标 ${current.targetRunnerId || 'auto'}${reasonNote} (epoch #${nextEpoch})`
      : `[看板调度] 已释放原租约 (${prevOwner || '空闲'}) 回公池等待任意在线 Mac 接单${reasonNote} (epoch #${nextEpoch})`;
    const updated = await stampDispatchEnvelope(
      buildReleasedProjectUpdate(current, nextEpoch, logMsg, { keepTarget, runnerState: keepTarget ? 'handoff_ready' : 'released' }),
      current
    );
    await env.DB.prepare(
      'UPDATE canvas_projects SET dispatch_mode=?, target_runner_id=?, lease_epoch=?, envelope_version=?, envelope_sha256=?, payload_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=?'
    ).bind(updated.dispatchMode, updated.targetRunnerId, nextEpoch, updated.envelopeVersion, updated.envelopeSha256, JSON.stringify(updated), id).run();
    await appendDispatchEventD1(env.DB, {
      projectId: id, eventType: 'RELEASED', runnerId: prevOwner, leaseEpoch: nextEpoch,
      stepKey: current.currentStep, envelopeSha256: updated.envelopeSha256, payload: { prevOwner, keepTarget, reason }
    });
    return response({ ok: true, project: updated });
  }

  if (route === '/board-claim' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const row = await env.DB.prepare('SELECT * FROM canvas_projects WHERE id=?').bind(id).first();
    if (!row) return response({ error: 'NOT_FOUND' }, 404);
    const current = canvasFormatProject(row);
    const claimRes = buildBoardClaimFields(current, body);
    if (!claimRes.ok) return response(claimRes.err, 409);
    const updated = await stampDispatchEnvelope(claimRes.fields, current);
    const casRes = await env.DB.prepare(
      'UPDATE canvas_projects SET dispatch_mode=?, target_runner_id=?, lease_epoch=?, envelope_version=?, envelope_sha256=?, payload_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND lease_epoch=?'
    ).bind('pinned', claimRes.claimantId, claimRes.nextEpoch, updated.envelopeVersion, updated.envelopeSha256, JSON.stringify(updated), id, claimRes.prevEpoch).run();
    if (casRes.meta?.changes !== 1) {
      return response({ error: 'LEASE_LOST', code: 'LEASE_LOST', message: '任务已被其他人抢先认领或状态已变更，请刷新重试' }, 409);
    }
    await appendDispatchEventD1(env.DB, {
      projectId: id, eventType: 'CLAIMED', runnerId: claimRes.claimantId, leaseEpoch: claimRes.nextEpoch,
      stepKey: updated.currentStep, envelopeSha256: updated.envelopeSha256, payload: { boardClaim: true, hostLabel: claimRes.claimantAlias }
    });
    return response({ ok: true, project: updated });
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

// ============================================================================
// Google Drive (20 TB) Primary JSON Store + Lightweight KV Write-Overlay Layer
// Active when env.STATE_KV is bound & GDRIVE_DB.files is configured (0 D1 reads)
// ============================================================================
const _gdriveJsonCache = new Map();
const _gdriveShardCache = new Map();
const MAX_GDRIVE_SHARD_CACHE = 2;
const _runnerMemHeartbeats = new Map();
const _lastRunnerKvPersistById = new Map();
const _kvOverlayMemCache = new Map();
const _testStateByEnv = new WeakMap();
const _KV_CACHE_KEYS = new Set(['runner_heartbeats']);
const KV_OVERLAY_CACHE_TTL_MS = 10_000;
const RUNNER_TTS_ALLOWED_MODELS = new Set(['speech-2.8-turbo', 'speech-2.8-hd', 'speech-2.6-turbo', 'speech-2.6-hd']);
const RUNNER_TTS_ALLOWED_FORMATS = new Set(['mp3', 'wav', 'pcm']);

function resolveRunnerStateMaps(env) {
  if (env?.GDRIVE_FETCH_OVERRIDE) {
    const scope = env.DB || env.STATE_KV || env;
    let state = _testStateByEnv.get(scope);
    if (!state) {
      state = {
        memHeartbeats: new Map(),
        lastPersistById: new Map(),
        kvCache: null
      };
      _testStateByEnv.set(scope, state);
    }
    return state;
  }
  return {
    memHeartbeats: _runnerMemHeartbeats,
    lastPersistById: _lastRunnerKvPersistById,
    kvCache: _kvOverlayMemCache
  };
}

function constantTimeEqual(a, b) {
  const bytesA = new TextEncoder().encode(String(a || ''));
  const bytesB = new TextEncoder().encode(String(b || ''));
  const maxLen = Math.max(bytesA.length, bytesB.length, 1);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < maxLen; i++) {
    const ba = i < bytesA.length ? bytesA[i] : 0;
    const bb = i < bytesB.length ? bytesB[i] : 0;
    diff |= (ba ^ bb);
  }
  return diff === 0;
}

function hexToUint8Array(hexStr) {
  const clean = String(hexStr || '').trim();
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function handleRunnerTtsProxy(request, env) {
  const expectedToken = typeof env?.RUNNER_TTS_TOKEN === 'string' ? env.RUNNER_TTS_TOKEN.trim() : '';
  const minimaxKey = typeof env?.MINIMAX_API_KEY === 'string' ? env.MINIMAX_API_KEY.trim() : '';
  if (!expectedToken || !minimaxKey) {
    return response({ error: 'TTS_PROXY_NOT_CONFIGURED', message: '云端 TTS 代理尚未配置密钥或访问令牌' }, 503);
  }

  const headerToken = (request.headers.get('x-runner-tts-token') || '').trim();
  const authHeader = (request.headers.get('authorization') || '').trim();
  const bearerToken = /^Bearer\s+(.+)$/i.test(authHeader) ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';
  const providedToken = headerToken || bearerToken;
  if (!providedToken || !constantTimeEqual(providedToken, expectedToken)) {
    return response({ error: 'INVALID_TTS_TOKEN', message: 'TTS 代理令牌无效或缺失' }, 401);
  }

  let body = {};
  try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }

  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > 8000) {
    return response({ error: 'INVALID_TEXT', message: 'text 不能为空且长度不可超过 8000 字符' }, 400);
  }

  const rawVoiceId = typeof body?.voiceId === 'string' && body.voiceId.trim()
    ? body.voiceId.trim()
    : (typeof body?.voice_id === 'string' && body.voice_id.trim() ? body.voice_id.trim() : 'male-qn-jingying-jingpin');
  if (rawVoiceId.toLowerCase() === 'xisha_ip_20261208') {
    return response({ error: 'VOICE_DEPRECATED', message: '音色 xisha_ip_20261208 已停用，请改用 male-qn-jingying-jingpin' }, 400);
  }
  if (!/^[A-Za-z0-9_(). -]{2,90}$/.test(rawVoiceId)) {
    return response({ error: 'INVALID_VOICE_ID', message: 'voiceId 格式不合法' }, 400);
  }

  const model = typeof body?.model === 'string' && body.model.trim() ? body.model.trim() : 'speech-2.8-turbo';
  if (!RUNNER_TTS_ALLOWED_MODELS.has(model)) {
    return response({ error: 'INVALID_MODEL', message: `不支持的 TTS 模型: ${model}` }, 400);
  }

  const format = typeof body?.format === 'string' && body.format.trim() ? body.format.trim().toLowerCase() : 'mp3';
  if (!RUNNER_TTS_ALLOWED_FORMATS.has(format)) {
    return response({ error: 'INVALID_FORMAT', message: `不支持的音频格式: ${format}` }, 400);
  }

  const rawSpeed = body?.speed !== undefined ? Number(body.speed) : 1.14;
  const speed = Number.isFinite(rawSpeed) ? Math.min(2.0, Math.max(0.5, rawSpeed)) : 1.14;
  const rawVol = body?.vol !== undefined ? Number(body.vol) : 1.0;
  const vol = Number.isFinite(rawVol) ? Math.min(5.0, Math.max(0.1, rawVol)) : 1.0;
  const rawPitch = body?.pitch !== undefined ? Number(body.pitch) : 0;
  const pitch = Number.isFinite(rawPitch) ? Math.min(12, Math.max(-12, Math.round(rawPitch))) : 0;
  const rawSampleRate = body?.sample_rate !== undefined ? Number(body.sample_rate) : 32000;
  const sampleRate = [16000, 22050, 24000, 32000, 44100].includes(rawSampleRate) ? rawSampleRate : 32000;
  const rawBitrate = body?.bitrate !== undefined ? Number(body.bitrate) : 128000;
  const bitrate = [32000, 64000, 128000, 256000].includes(rawBitrate) ? rawBitrate : 128000;
  const channel = Number(body?.channel) === 2 ? 2 : 1;
  const languageBoost = typeof body?.language_boost === 'string' && body.language_boost.trim()
    ? body.language_boost.trim().slice(0, 32)
    : '';
  const subtitleEnable = Boolean(body?.subtitleEnable ?? body?.subtitle_enable);
  const responseFormat = body?.responseFormat === 'json' ? 'json' : 'binary';

  const baseUrl = (typeof env?.MINIMAX_BASE_URL === 'string' && env.MINIMAX_BASE_URL.trim()
    ? env.MINIMAX_BASE_URL.trim()
    : 'https://api.minimaxi.com/v1').replace(/\/+$/, '');
  const payload = {
    model,
    text,
    stream: false,
    ...(subtitleEnable ? { subtitle_enable: true } : {}),
    voice_setting: {
      voice_id: rawVoiceId,
      speed,
      vol,
      pitch
    },
    audio_setting: {
      sample_rate: sampleRate,
      bitrate,
      format,
      channel
    },
    ...(languageBoost ? { language_boost: languageBoost } : {})
  };

  const fetcher = typeof env?.TTS_FETCH === 'function' ? env.TTS_FETCH : fetch;
  let mmRes;
  try {
    mmRes = await fetcher(`${baseUrl}/t2a_v2`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${minimaxKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45000)
    });
  } catch (err) {
    return response({ error: 'TTS_UPSTREAM_TIMEOUT', message: err?.message || '上游 TTS 请求异常' }, 502);
  }

  let mmJson = null;
  try {
    mmJson = await mmRes.json();
  } catch {
    return response({ error: 'TTS_UPSTREAM_INVALID_JSON', status: mmRes.status }, 502);
  }

  const audioHex = typeof mmJson?.data?.audio === 'string' ? mmJson.data.audio.trim() : '';
  const subtitleFile = typeof mmJson?.data?.subtitle_file === 'string' ? mmJson.data.subtitle_file.trim() : '';
  const baseResp = mmJson?.base_resp || null;
  if (!mmRes.ok || !audioHex) {
    return response({
      error: 'TTS_UPSTREAM_FAILED',
      status: mmRes.status,
      baseResp: baseResp ? { statusCode: baseResp.status_code ?? null, statusMsg: String(baseResp.status_msg || '').slice(0, 160) } : null
    }, 502);
  }

  if (responseFormat === 'json') {
    return response({
      ok: true,
      model,
      voiceId: rawVoiceId,
      format,
      audioHex,
      ...(subtitleFile ? { subtitleFile } : {}),
      extraInfo: mmJson?.extra_info || null
    });
  }

  const audioBytes = hexToUint8Array(audioHex);
  if (!audioBytes) {
    return response({ error: 'TTS_INVALID_AUDIO_HEX' }, 502);
  }
  const contentType = format === 'wav' ? 'audio/wav' : (format === 'pcm' ? 'audio/pcm' : 'audio/mpeg');
  const durationMs = mmJson?.extra_info?.audio_length ? String(mmJson.extra_info.audio_length) : '';
  return new Response(audioBytes, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
      'X-TTS-Voice-Id': rawVoiceId,
      'X-TTS-Model': model,
      ...(durationMs ? { 'X-TTS-Duration-Ms': durationMs } : {}),
      ...(subtitleFile ? { 'X-TTS-Subtitle-File': subtitleFile } : {})
    }
  });
}

const DEFAULT_PREVIEW_DRIVE_FOLDER_ID = '1ltcdd4og1PctipggHrzv5RxlTThfjbzi';
const DEFAULT_STUDIO_DRIVE_FOLDER_ID = '1DSf73WGCPsU0r3VjFaMGHaIZiZBa8cPs';
const _driveAccessTokenCache = new Map();

function driveBase64UrlEncode(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function resolveDriveCredentialConfig(env) {
  const driveTok = typeof env?.RUNNER_DRIVE_TOKEN === 'string' ? env.RUNNER_DRIVE_TOKEN.trim() : '';
  const ttsTok = typeof env?.RUNNER_TTS_TOKEN === 'string' ? env.RUNNER_TTS_TOKEN.trim() : '';
  const expectedToken = driveTok || ttsTok;
  const clientId = (
    (typeof env?.GDRIVE_OAUTH_CLIENT_ID === 'string' && env.GDRIVE_OAUTH_CLIENT_ID.trim()) ||
    (typeof env?.GOOGLE_DRIVE_CLIENT_ID === 'string' && env.GOOGLE_DRIVE_CLIENT_ID.trim()) ||
    ''
  );
  const clientSecret = (
    (typeof env?.GDRIVE_OAUTH_CLIENT_SECRET === 'string' && env.GDRIVE_OAUTH_CLIENT_SECRET.trim()) ||
    (typeof env?.GOOGLE_DRIVE_CLIENT_SECRET === 'string' && env.GOOGLE_DRIVE_CLIENT_SECRET.trim()) ||
    ''
  );
  const refreshToken = (
    (typeof env?.GDRIVE_OAUTH_REFRESH_TOKEN === 'string' && env.GDRIVE_OAUTH_REFRESH_TOKEN.trim()) ||
    (typeof env?.GOOGLE_DRIVE_REFRESH_TOKEN === 'string' && env.GOOGLE_DRIVE_REFRESH_TOKEN.trim()) ||
    ''
  );

  let saEmail = typeof env?.GOOGLE_SERVICE_ACCOUNT_EMAIL === 'string' ? env.GOOGLE_SERVICE_ACCOUNT_EMAIL.trim() : '';
  let saKey = typeof env?.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY === 'string' ? env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.replace(/\\n/g, '\n').trim() : '';
  const saJsonRaw = typeof env?.GOOGLE_SERVICE_ACCOUNT_JSON === 'string' ? env.GOOGLE_SERVICE_ACCOUNT_JSON.trim() : '';
  if (saJsonRaw && (!saEmail || !saKey)) {
    try {
      const parsed = JSON.parse(saJsonRaw);
      if (typeof parsed?.client_email === 'string') saEmail = parsed.client_email.trim();
      if (typeof parsed?.private_key === 'string') saKey = parsed.private_key.replace(/\\n/g, '\n').trim();
    } catch { /* ignore malformed service account json */ }
  }

  const hasOauth = Boolean(clientId && clientSecret && refreshToken);
  const hasServiceAccount = Boolean(saEmail && saKey);
  const missingEnv = [];
  if (!expectedToken) missingEnv.push('RUNNER_DRIVE_TOKEN');
  if (!hasOauth && !hasServiceAccount) {
    if (!clientId) missingEnv.push('GDRIVE_OAUTH_CLIENT_ID');
    if (!clientSecret) missingEnv.push('GDRIVE_OAUTH_CLIENT_SECRET');
    if (!refreshToken) missingEnv.push('GDRIVE_OAUTH_REFRESH_TOKEN');
  }
  return {
    expectedToken,
    mode: hasOauth ? 'oauth_refresh' : (hasServiceAccount ? 'service_account' : 'unconfigured'),
    configured: Boolean(expectedToken && (hasOauth || hasServiceAccount)),
    missingEnv,
    oauth: { clientId, clientSecret, refreshToken },
    serviceAccount: { email: saEmail, privateKeyPem: saKey }
  };
}

async function importPkcs8PrivateKey(pem) {
  const b64 = String(pem || '')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(b64);
  const der = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) der[i] = bin.charCodeAt(i);
  return crypto.subtle.importKey('pkcs8', der.buffer, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

async function getRunnerDriveAccessToken(env, credCfg, fetcher) {
  const cacheKey = credCfg.mode === 'oauth_refresh'
    ? `oauth:${credCfg.oauth.clientId}:${credCfg.oauth.refreshToken.slice(-8)}`
    : `sa:${credCfg.serviceAccount.email}`;
  const cached = _driveAccessTokenCache.get(cacheKey);
  const now = Date.now();
  if (cached && cached.expiresAtMs > now + 60_000 && !env?.DRIVE_FETCH) {
    return cached.accessToken;
  }

  let tokenBody;
  if (credCfg.mode === 'oauth_refresh') {
    tokenBody = new URLSearchParams({
      client_id: credCfg.oauth.clientId,
      client_secret: credCfg.oauth.clientSecret,
      refresh_token: credCfg.oauth.refreshToken,
      grant_type: 'refresh_token'
    });
  } else {
    const iat = Math.floor(now / 1000);
    const header = driveBase64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = driveBase64UrlEncode(JSON.stringify({
      iss: credCfg.serviceAccount.email,
      scope: 'https://www.googleapis.com/auth/drive',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp: iat + 3600
    }));
    const signingInput = `${header}.${claims}`;
    const key = await importPkcs8PrivateKey(credCfg.serviceAccount.privateKeyPem);
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(signingInput));
    const assertion = `${signingInput}.${driveBase64UrlEncode(sig)}`;
    tokenBody = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    });
  }

  const tokRes = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: tokenBody.toString(),
    signal: AbortSignal.timeout(15000)
  });
  const tokJson = await tokRes.json().catch(() => ({}));
  const accessToken = typeof tokJson?.access_token === 'string' ? tokJson.access_token.trim() : '';
  if (!tokRes.ok || !accessToken) {
    throw new Error(`DRIVE_OAUTH_FAILED:${tokRes.status}:${tokJson?.error || 'token_exchange_failed'}`);
  }
  const expiresIn = Math.max(300, Number(tokJson.expires_in || 3600));
  if (!env?.DRIVE_FETCH) {
    _driveAccessTokenCache.set(cacheKey, { accessToken, expiresAtMs: now + expiresIn * 1000 });
  }
  return accessToken;
}

function sanitizeDriveSubpathSegments(subpath) {
  const raw = String(subpath || '').trim();
  if (!raw) return [];
  const parts = raw.split('/').map(s => s.trim()).filter(Boolean);
  if (parts.length > 6) throw new Error('INVALID_SUBPATH');
  for (const p of parts) {
    if (p === '.' || p === '..' || /[\r\n\0'"]/.test(p) || p.length > 100) {
      throw new Error('INVALID_SUBPATH');
    }
  }
  return parts;
}

async function resolveDriveFolderBySubpath(accessToken, rootFolderId, subpath, { createIfMissing = true, fetcher = fetch } = {}) {
  let currentId = rootFolderId;
  const segments = sanitizeDriveSubpathSegments(subpath);
  for (const name of segments) {
    const escaped = name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const q = `name='${escaped}' and '${currentId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    const listUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5&supportsAllDrives=true&includeItemsFromAllDrives=true`;
    const res = await fetcher(listUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15000)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`DRIVE_FOLDER_LOOKUP_FAILED:${res.status}`);
    const found = Array.isArray(data?.files) && data.files[0]?.id ? data.files[0].id : '';
    if (found) {
      currentId = found;
      continue;
    }
    if (!createIfMissing) return { exists: false, folderId: '' };
    const createRes = await fetcher('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [currentId]
      }),
      signal: AbortSignal.timeout(15000)
    });
    const created = await createRes.json().catch(() => ({}));
    if (!createRes.ok || !created?.id) throw new Error(`DRIVE_FOLDER_CREATE_FAILED:${createRes.status}`);
    currentId = created.id;
  }
  return { exists: true, folderId: currentId };
}

async function handleRunnerDriveProxy(request, env, route) {
  const credCfg = resolveDriveCredentialConfig(env);
  if (!credCfg.expectedToken) {
    return response({
      error: 'DRIVE_PROXY_NOT_CONFIGURED',
      message: '云端 Drive 上传代理尚未配置访问令牌（RUNNER_DRIVE_TOKEN）',
      missingEnv: credCfg.missingEnv
    }, 503);
  }
  const headerToken = (
    request.headers.get('x-runner-drive-token') ||
    request.headers.get('x-runner-token') ||
    request.headers.get('x-runner-tts-token') ||
    ''
  ).trim();
  const authHeader = (request.headers.get('authorization') || '').trim();
  const bearerToken = /^Bearer\s+(.+)$/i.test(authHeader) ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';
  const providedToken = headerToken || bearerToken;
  if (!providedToken || !constantTimeEqual(providedToken, credCfg.expectedToken)) {
    return response({ error: 'INVALID_DRIVE_TOKEN', message: 'Drive 代理令牌无效或缺失' }, 401);
  }

  let body = {};
  try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
  const fetcher = typeof env?.DRIVE_FETCH === 'function' ? env.DRIVE_FETCH : fetch;

  if (route === '/drive/status') {
    const result = {
      ok: credCfg.configured,
      configured: credCfg.configured,
      mode: credCfg.mode,
      missing: credCfg.missingEnv,
      missingEnv: credCfg.missingEnv,
      defaultPreviewFolderId: DEFAULT_PREVIEW_DRIVE_FOLDER_ID,
      defaultStudioFolderId: DEFAULT_STUDIO_DRIVE_FOLDER_ID
    };
    if (body?.verifyToken && credCfg.configured) {
      try {
        const accessToken = await getRunnerDriveAccessToken(env, credCfg, fetcher);
        const aboutRes = await fetcher('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName),storageQuota(limit,usage)', {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(12000)
        });
        const about = await aboutRes.json().catch(() => ({}));
        result.tokenVerified = aboutRes.ok;
        result.accountEmail = about?.user?.emailAddress || '';
        result.storageQuota = about?.storageQuota || null;
      } catch (err) {
        result.tokenVerified = false;
        result.verifyError = err?.message || String(err);
      }
    }
    return response(result, credCfg.configured ? 200 : 503);
  }

  if (!credCfg.configured) {
    return response({
      error: 'DRIVE_PROXY_NOT_CONFIGURED',
      message: '云端 Drive 上传代理尚未配置 Google OAuth Refresh Token 或 Service Account 密钥',
      mode: credCfg.mode,
      missing: credCfg.missingEnv,
      missingEnv: credCfg.missingEnv,
      setupHint: '需写入 Worker Secrets: GDRIVE_OAUTH_CLIENT_ID / GDRIVE_OAUTH_CLIENT_SECRET / GDRIVE_OAUTH_REFRESH_TOKEN'
    }, 503);
  }

  let accessToken;
  try {
    accessToken = await getRunnerDriveAccessToken(env, credCfg, fetcher);
  } catch (err) {
    return response({ error: 'DRIVE_AUTH_FAILED', message: err?.message || 'Google Drive 令牌交换失败' }, 502);
  }

  if (route === '/drive/init-upload') {
    const fileName = typeof body?.fileName === 'string' ? body.fileName.replace(/[\r\n\x00-\x1f/\\]/g, '_').trim().slice(0, 200) : '';
    if (!fileName) {
      return response({ error: 'INVALID_FILE_NAME', message: 'fileName 不能为空' }, 400);
    }
    const mimeType = typeof body?.mimeType === 'string' && body.mimeType.trim()
      ? body.mimeType.trim().slice(0, 120)
      : 'application/octet-stream';
    const rawSizeVal = body?.fileSizeBytes !== undefined ? body.fileSizeBytes : body?.sizeBytes;
    const rawSize = rawSizeVal !== undefined ? Number(rawSizeVal) : 0;
    const fileSizeBytes = Number.isFinite(rawSize) && rawSize > 0 ? Math.floor(rawSize) : 0;
    const rawFolderId = typeof body?.folderId === 'string' ? body.folderId.trim() : '';
    const rawParentId = typeof body?.parentFolderId === 'string' ? body.parentFolderId.trim() : '';
    const subpath = typeof body?.subpath === 'string' ? body.subpath.trim() : '';
    if (rawFolderId && !GDRIVE_ID_RE.test(rawFolderId)) {
      return response({ error: 'INVALID_FOLDER_ID', message: 'folderId 格式无效' }, 400);
    }
    if (rawParentId && !GDRIVE_ID_RE.test(rawParentId)) {
      return response({ error: 'INVALID_PARENT_FOLDER_ID', message: 'parentFolderId 格式无效' }, 400);
    }

    const defaultFolder = (typeof env?.GDRIVE_UPLOAD_DEFAULT_FOLDER_ID === 'string' && env.GDRIVE_UPLOAD_DEFAULT_FOLDER_ID.trim())
      || DEFAULT_PREVIEW_DRIVE_FOLDER_ID;
    let targetFolderId = rawFolderId || defaultFolder;
    if (subpath && !rawFolderId) {
      try {
        const resolved = await resolveDriveFolderBySubpath(
          accessToken,
          rawParentId || DEFAULT_STUDIO_DRIVE_FOLDER_ID,
          subpath,
          { createIfMissing: true, fetcher }
        );
        targetFolderId = resolved.folderId;
      } catch (err) {
        return response({ error: 'DRIVE_FOLDER_ERROR', message: err?.message || '目标目录解析失败' }, 400);
      }
    }

    const initHeaders = {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': mimeType
    };
    if (fileSizeBytes > 0) {
      initHeaders['X-Upload-Content-Length'] = String(fileSizeBytes);
    }
    const initRes = await fetcher('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true', {
      method: 'POST',
      headers: initHeaders,
      body: JSON.stringify({
        name: fileName,
        parents: [targetFolderId],
        mimeType
      }),
      signal: AbortSignal.timeout(15000)
    });
    const uploadUrl = initRes.headers.get('location') || '';
    if (!initRes.ok || !uploadUrl) {
      const errText = await initRes.text().catch(() => '');
      return response({
        error: 'DRIVE_INIT_UPLOAD_FAILED',
        status: initRes.status,
        message: errText.slice(0, 240) || '申请 Resumable Upload Session 失败'
      }, 502);
    }
    return response({
      ok: true,
      uploadUrl,
      folderId: targetFolderId,
      targetFolderId,
      fileName,
      mimeType,
      fileSizeBytes,
      chunkHintBytes: 8 * 1024 * 1024,
      expiresHintSec: 3600
    });
  }

  if (route === '/drive/finalize') {
    const fileId = typeof body?.fileId === 'string' ? body.fileId.trim() : '';
    const videoFileId = typeof body?.videoFileId === 'string' ? body.videoFileId.trim() : fileId;
    const coverFileId = typeof body?.coverFileId === 'string' ? body.coverFileId.trim() : '';
    const targetIds = [...new Set([fileId, videoFileId, coverFileId].filter(Boolean))];
    if (!targetIds.length || targetIds.some(id => !GDRIVE_ID_RE.test(id))) {
      return response({ error: 'INVALID_DRIVE_ID', message: '请提供有效的 fileId / videoFileId' }, 400);
    }
    const shareAnyoneReader = body?.shareAnyoneReader !== false && body?.makePublic !== false;
    const fileDetails = {};
    for (const id of targetIds) {
      if (shareAnyoneReader) {
        const permRes = await fetcher(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}/permissions?supportsAllDrives=true`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ role: 'reader', type: 'anyone' }),
          signal: AbortSignal.timeout(15000)
        });
        if (!permRes.ok) {
          const errText = await permRes.text().catch(() => '');
          return response({
            error: 'DRIVE_SHARE_FAILED',
            fileId: id,
            status: permRes.status,
            message: errText.slice(0, 240) || '设置 anyone: reader 权限失败'
          }, 502);
        }
      }
      const metaRes = await fetcher(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,size,mimeType,webViewLink,webContentLink&supportsAllDrives=true`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(15000)
      });
      const meta = await metaRes.json().catch(() => ({ id }));
      if (!metaRes.ok) {
        return response({ error: 'DRIVE_META_FAILED', fileId: id, status: metaRes.status }, 502);
      }
      fileDetails[id] = {
        id: meta.id || id,
        name: meta.name || '',
        sizeBytes: Number(meta.size || 0),
        mimeType: meta.mimeType || '',
        webViewLink: meta.webViewLink || '',
        webContentLink: meta.webContentLink || ''
      };
    }

    const primaryId = videoFileId || targetIds[0];
    const primaryMeta = fileDetails[primaryId] || {};
    const coverMeta = coverFileId ? (fileDetails[coverFileId] || {}) : null;
    const externalVideoUrl = `https://drive.google.com/file/d/${primaryId}/preview`;
    const externalDownloadUrl = `https://drive.google.com/uc?export=download&id=${primaryId}`;
    const externalCoverUrl = coverFileId ? `https://drive.google.com/thumbnail?id=${coverFileId}&sz=w800` : '';
    const totalSizeBytes = Number(primaryMeta.sizeBytes || 0) + Number(coverMeta?.sizeBytes || 0);

    let registeredVideo = null;
    if (body?.registerVideo && typeof body.registerVideo === 'object') {
      if (!useGdriveStore(env)) {
        return response({ error: 'STORAGE_NOT_CONFIGURED', message: '当前存储后端不支持 GDrive 预览直登' }, 503);
      }
      const regPayload = {
        ...body.registerVideo,
        externalVideoUrl: body.registerVideo.externalVideoUrl || externalVideoUrl,
        externalDownloadUrl: body.registerVideo.externalDownloadUrl || externalDownloadUrl,
        externalCoverUrl: body.registerVideo.externalCoverUrl || externalCoverUrl,
        fileSizeBytes: body.registerVideo.fileSizeBytes !== undefined ? body.registerVideo.fileSizeBytes : totalSizeBytes
      };
      const upserted = await upsertGdriveVideoRecord(env, regPayload);
      if (upserted.error) {
        return response(upserted.error, upserted.status || 400);
      }
      registeredVideo = upserted.video;
    }

    return response({
      ok: true,
      fileId: primaryId,
      driveFileId: primaryId,
      coverDriveId: coverFileId || '',
      publicReadable: shareAnyoneReader,
      sharedAnyoneReader: shareAnyoneReader,
      streamUrl: `/api/media/gdrive-stream/${encodeURIComponent(primaryId)}`,
      thumbUrl: `/api/media/gdrive-thumb/${encodeURIComponent(coverFileId || primaryId)}`,
      driveUrl: `https://drive.google.com/file/d/${encodeURIComponent(primaryId)}/view`,
      externalVideoUrl,
      externalDownloadUrl,
      externalCoverUrl,
      fileSizeBytes: totalSizeBytes,
      files: fileDetails,
      ...(registeredVideo ? { video: registeredVideo } : {})
    });
  }

  if (route === '/drive/list') {
    const rawFolderId = typeof body?.folderId === 'string' ? body.folderId.trim() : '';
    const rawParentId = typeof body?.parentFolderId === 'string' ? body.parentFolderId.trim() : '';
    const subpath = typeof body?.subpath === 'string' ? body.subpath.trim() : '';
    if (rawFolderId && !GDRIVE_ID_RE.test(rawFolderId)) {
      return response({ error: 'INVALID_FOLDER_ID', message: 'folderId 格式无效' }, 400);
    }
    if (rawParentId && !GDRIVE_ID_RE.test(rawParentId)) {
      return response({ error: 'INVALID_PARENT_FOLDER_ID', message: 'parentFolderId 格式无效' }, 400);
    }
    let targetFolderId = rawFolderId || DEFAULT_STUDIO_DRIVE_FOLDER_ID;
    if (subpath && !rawFolderId) {
      try {
        const resolved = await resolveDriveFolderBySubpath(
          accessToken,
          rawParentId || DEFAULT_STUDIO_DRIVE_FOLDER_ID,
          subpath,
          { createIfMissing: Boolean(body?.createIfMissing), fetcher }
        );
        if (!resolved.exists) {
          return response({ ok: true, exists: false, folderId: '', files: [] });
        }
        targetFolderId = resolved.folderId;
      } catch (err) {
        return response({ error: 'DRIVE_FOLDER_ERROR', message: err?.message || '目录查询失败' }, 400);
      }
    }
    const pageSize = Math.min(200, Math.max(1, Number(body?.pageSize || 100) || 100));
    const q = `'${targetFolderId}' in parents and trashed=false`;
    const listUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,size,mimeType,modifiedTime)&pageSize=${pageSize}&supportsAllDrives=true&includeItemsFromAllDrives=true`;
    const listRes = await fetcher(listUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15000)
    });
    const listData = await listRes.json().catch(() => ({}));
    if (!listRes.ok) {
      return response({ error: 'DRIVE_LIST_FAILED', status: listRes.status }, 502);
    }
    const files = (Array.isArray(listData?.files) ? listData.files : []).map(f => ({
      id: f.id,
      name: f.name || '',
      sizeBytes: Number(f.size || 0),
      mimeType: f.mimeType || '',
      modifiedTime: f.modifiedTime || '',
      streamUrl: `/api/media/gdrive-stream/${encodeURIComponent(f.id)}`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(f.id)}`
    }));
    return response({ ok: true, exists: true, folderId: targetFolderId, files });
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

function useGdriveStore(env) {
  return Boolean(env && env.STATE_KV && GDRIVE_DB && GDRIVE_DB.files && GDRIVE_DB.files.videos);
}

async function fetchGdriveJsonDirect(fileId, ttlSec = 600) {
  const target = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t`;
  const edgeCache = typeof caches !== 'undefined' && caches?.default ? caches.default : null;
  const cacheReq = edgeCache ? new Request(`https://cache.suishouji.internal/gdrive/${encodeURIComponent(fileId)}`, { method: 'GET' }) : null;
  if (edgeCache && cacheReq) {
    try {
      const hit = await edgeCache.match(cacheReq);
      if (hit && hit.ok) return await hit.json();
    } catch { /* ignore edge cache read errors */ }
  }
  const res = await fetch(target, {
    headers: { 'user-agent': 'Mozilla/5.0' },
    redirect: 'follow',
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const text = await res.text();
  const data = JSON.parse(text);
  if (edgeCache && cacheReq && text.length < 20 * 1024 * 1024) {
    try {
      await edgeCache.put(cacheReq, new Response(text, {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': `public, max-age=${Math.max(60, Number(ttlSec || 600))}`
        }
      }));
    } catch { /* ignore edge cache put errors */ }
  }
  return data;
}

async function gdriveLoadJson(env, fileKey, ttlMs = 45000, fallback = {}) {
  if (env && env.GDRIVE_FETCH_OVERRIDE && Object.prototype.hasOwnProperty.call(env.GDRIVE_FETCH_OVERRIDE, fileKey)) {
    return env.GDRIVE_FETCH_OVERRIDE[fileKey];
  }
  const fileId = GDRIVE_DB?.files?.[fileKey];
  if (!fileId) return fallback;
  const now = Date.now();
  const cached = _gdriveJsonCache.get(fileId);
  if (cached && cached.expiresAt > now) return cached.data;
  try {
    const data = await fetchGdriveJsonDirect(fileId, Math.round(ttlMs / 1000));
    _gdriveJsonCache.set(fileId, { data, expiresAt: now + ttlMs });
    return data;
  } catch {
    if (cached) return cached.data;
    return fallback;
  }
}

async function gdriveLoadBenchmarkShard(env, shardIdx, shardId) {
  const overrideKey = `benchmark_shard_${shardIdx}`;
  if (env && env.GDRIVE_FETCH_OVERRIDE && Object.prototype.hasOwnProperty.call(env.GDRIVE_FETCH_OVERRIDE, overrideKey)) {
    return env.GDRIVE_FETCH_OVERRIDE[overrideKey];
  }
  if (!shardId) return null;
  const now = Date.now();
  const cached = _gdriveShardCache.get(shardId);
  if (cached && cached.expiresAt > now) {
    _gdriveShardCache.delete(shardId);
    _gdriveShardCache.set(shardId, cached);
    return cached.data;
  }
  try {
    const data = await fetchGdriveJsonDirect(shardId, 600);
    if (_gdriveShardCache.size >= MAX_GDRIVE_SHARD_CACHE) {
      const oldestKey = _gdriveShardCache.keys().next().value;
      if (oldestKey) _gdriveShardCache.delete(oldestKey);
    }
    _gdriveShardCache.set(shardId, { data, expiresAt: now + 600000 });
    return data;
  } catch {
    return cached ? cached.data : null;
  }
}

const _kvD1SchemaReady = new WeakSet();
const _kvWriteBlockedUntilByKv = new WeakMap();

const _d1ParsedCacheByDb = new WeakMap();
const _canvasMergedCacheByDb = new WeakMap();

function getD1ParsedCache(db) {
  let m = _d1ParsedCacheByDb.get(db);
  if (!m) {
    m = new Map();
    _d1ParsedCacheByDb.set(db, m);
  }
  return m;
}

async function kvD1Ensure(db) {
  if (!db || _kvD1SchemaReady.has(db)) return;
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS kv_overlay_store (k TEXT PRIMARY KEY, v_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)'
  ).run();
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS canvas_overlay_rows (project_id TEXT PRIMARY KEY, deleted INTEGER NOT NULL DEFAULT 0, lease_epoch INTEGER NOT NULL DEFAULT 0, payload_json TEXT NOT NULL DEFAULT \'{}\', updated_at TEXT NOT NULL)'
  ).run();
  _kvD1SchemaReady.add(db);
}

async function kvD1ReadOverlay(db, fullKey) {
  if (!db) return { found: false, value: null, updatedAt: '' };
  try {
    await kvD1Ensure(db);
    const cache = getD1ParsedCache(db);
    const cached = cache.get(fullKey);
    if (cached) {
      const metaRow = await db.prepare('SELECT updated_at FROM kv_overlay_store WHERE k=?').bind(fullKey).first();
      if (!metaRow) {
        cache.delete(fullKey);
        return { found: false, value: null, updatedAt: '' };
      }
      if ((metaRow.updated_at || '') === cached.updatedAt) {
        return { found: true, value: cached.value, updatedAt: cached.updatedAt };
      }
    }
    const row = await db.prepare('SELECT v_json, updated_at FROM kv_overlay_store WHERE k=?').bind(fullKey).first();
    if (row && typeof row.v_json === 'string') {
      const parsed = JSON.parse(row.v_json);
      const stamp = row.updated_at || '';
      cache.set(fullKey, { value: parsed, updatedAt: stamp });
      return { found: true, value: parsed, updatedAt: stamp };
    }
  } catch { /* ignore D1 fallback read error */ }
  return { found: false, value: null, updatedAt: '' };
}

async function kvD1WriteOverlay(db, fullKey, encoded, expectedUpdatedAt = undefined, parsedValue = undefined) {
  await kvD1Ensure(db);
  const nextStamp = `${new Date().toISOString()}_${crypto.randomUUID().slice(0, 8)}`;
  const cache = getD1ParsedCache(db);
  if (expectedUpdatedAt === null) {
    const res = await db.prepare(
      'INSERT OR IGNORE INTO kv_overlay_store(k, v_json, updated_at) VALUES(?, ?, ?)'
    ).bind(fullKey, encoded, nextStamp).run();
    if (Number(res?.meta?.changes || 0) === 0) return { ok: false, conflict: true };
    if (parsedValue !== undefined) cache.set(fullKey, { value: parsedValue, updatedAt: nextStamp });
    else cache.delete(fullKey);
    return { ok: true, updatedAt: nextStamp };
  }
  if (typeof expectedUpdatedAt === 'string') {
    const res = await db.prepare(
      'UPDATE kv_overlay_store SET v_json=?, updated_at=? WHERE k=? AND updated_at=?'
    ).bind(encoded, nextStamp, fullKey, expectedUpdatedAt).run();
    if (Number(res?.meta?.changes || 0) === 0) return { ok: false, conflict: true };
    if (parsedValue !== undefined) cache.set(fullKey, { value: parsedValue, updatedAt: nextStamp });
    else cache.delete(fullKey);
    return { ok: true, updatedAt: nextStamp };
  }
  await db.prepare(
    'INSERT INTO kv_overlay_store(k, v_json, updated_at) VALUES(?, ?, ?) ' +
    'ON CONFLICT(k) DO UPDATE SET v_json=excluded.v_json, updated_at=excluded.updated_at'
  ).bind(fullKey, encoded, nextStamp).run();
  if (parsedValue !== undefined) cache.set(fullKey, { value: parsedValue, updatedAt: nextStamp });
  else cache.delete(fullKey);
  return { ok: true, updatedAt: nextStamp };
}

async function kvD1DeleteOverlay(db, fullKey, env = null) {
  const cache = env ? resolveRunnerStateMaps(env).kvCache : _kvOverlayMemCache;
  if (cache) cache.delete(fullKey);
  if (!db) return;
  _d1ParsedCacheByDb.get(db)?.delete(fullKey);
  try {
    await kvD1Ensure(db);
    await db.prepare('DELETE FROM kv_overlay_store WHERE k=?').bind(fullKey).run();
  } catch { /* ignore */ }
}

async function kvReadJson(env, key, fallback) {
  const fullKey = 'v2db:' + key;
  const cache = _KV_CACHE_KEYS.has(key) ? resolveRunnerStateMaps(env).kvCache : null;
  if (cache) {
    const hit = cache.get(fullKey);
    if (hit && hit.expiresAt > Date.now()) return hit.value;
  }
  if (env?.DB) {
    const d1Res = await kvD1ReadOverlay(env.DB, fullKey);
    if (d1Res.found) {
      if (cache) cache.set(fullKey, { value: d1Res.value, expiresAt: Date.now() + KV_OVERLAY_CACHE_TTL_MS });
      return d1Res.value;
    }
  }
  if (env?.STATE_KV) {
    const kvVal = await env.STATE_KV.get(fullKey, 'json').catch(() => null);
    if (kvVal !== null && kvVal !== undefined) {
      if (cache) cache.set(fullKey, { value: kvVal, expiresAt: Date.now() + KV_OVERLAY_CACHE_TTL_MS });
      return kvVal;
    }
  }
  return fallback;
}

async function kvWriteJson(env, key, value) {
  const fullKey = 'v2db:' + key;
  const encoded = JSON.stringify(value);
  const cache = _KV_CACHE_KEYS.has(key) ? resolveRunnerStateMaps(env).kvCache : null;
  if (env?.DB) {
    try {
      await kvD1WriteOverlay(env.DB, fullKey, encoded, undefined, value);
      if (cache) cache.set(fullKey, { value, expiresAt: Date.now() + KV_OVERLAY_CACHE_TTL_MS });
      return { backend: 'd1-overlay' };
    } catch (d1Err) {
      if (!env?.STATE_KV) throw d1Err;
    }
  }

  const kv = env?.STATE_KV;
  const now = Date.now();
  const blockedUntil = kv ? (_kvWriteBlockedUntilByKv.get(kv) || 0) : Number.MAX_SAFE_INTEGER;
  if (kv && now >= blockedUntil) {
    try {
      await kv.put(fullKey, encoded);
      if (cache) cache.set(fullKey, { value, expiresAt: Date.now() + KV_OVERLAY_CACHE_TTL_MS });
      return { backend: 'kv' };
    } catch (err) {
      _kvWriteBlockedUntilByKv.set(kv, now + 300_000);
      throw err;
    }
  }
  throw new Error('DB and STATE_KV write both unavailable');
}

async function readCanvasOverlay(env) {
  if (!env?.DB) {
    return kvReadJson(env, 'canvas_overlay', { upserts: {}, deletes: [] });
  }
  await kvD1Ensure(env.DB);
  const [legacyMeta, revMeta] = await Promise.all([
    env.DB.prepare('SELECT updated_at FROM kv_overlay_store WHERE k=?').bind('v2db:canvas_overlay').first().catch(() => null),
    env.DB.prepare('SELECT updated_at FROM kv_overlay_store WHERE k=?').bind('v2db:canvas_overlay_rows_rev').first().catch(() => null)
  ]);
  const legacyStamp = legacyMeta?.updated_at || '';
  const rowsStamp = revMeta?.updated_at || '';
  const cached = _canvasMergedCacheByDb.get(env.DB);
  if (cached && cached.legacyStamp === legacyStamp && cached.rowsStamp === rowsStamp) {
    return cached.overlay;
  }

  let base = { upserts: {}, deletes: [] };
  const d1Legacy = await kvD1ReadOverlay(env.DB, 'v2db:canvas_overlay');
  if (d1Legacy.found && d1Legacy.value && typeof d1Legacy.value === 'object') {
    base = d1Legacy.value;
  } else if (env?.STATE_KV) {
    const kvVal = await env.STATE_KV.get('v2db:canvas_overlay', 'json').catch(() => null);
    if (kvVal && typeof kvVal === 'object') base = kvVal;
  }

  const next = {
    upserts: { ...(base?.upserts && typeof base.upserts === 'object' ? base.upserts : {}) },
    deletes: Array.isArray(base?.deletes) ? [...base.deletes] : []
  };
  const delSet = new Set(next.deletes);

  const rowsRes = await env.DB.prepare('SELECT project_id, deleted, payload_json FROM canvas_overlay_rows').all().catch(() => ({ results: [] }));
  for (const row of (rowsRes?.results || [])) {
    const pid = String(row?.project_id || '').trim();
    if (!pid) continue;
    if (Number(row?.deleted || 0) === 1) {
      delete next.upserts[pid];
      delSet.add(pid);
    } else if (typeof row?.payload_json === 'string') {
      try {
        const parsed = JSON.parse(row.payload_json);
        if (parsed && typeof parsed === 'object') {
          next.upserts[pid] = parsed;
          delSet.delete(pid);
        }
      } catch { /* ignore malformed row */ }
    }
  }
  next.deletes = [...delSet];
  _canvasMergedCacheByDb.set(env.DB, { legacyStamp, rowsStamp, overlay: next });
  return next;
}

async function writeCanvasOverlayMonotonic(env, mutatedUpserts = {}, mutatedDeletes = [], options = {}) {
  const allowDowngrade = Boolean(options?.allowEpochDowngrade);
  const mergePayload = latest => {
    const next = {
      upserts: { ...(latest?.upserts && typeof latest.upserts === 'object' ? latest.upserts : {}) },
      deletes: Array.isArray(latest?.deletes) ? [...latest.deletes] : []
    };
    for (const [pid, incoming] of Object.entries(mutatedUpserts || {})) {
      if (!pid || !incoming) continue;
      const existing = next.upserts[pid];
      if (existing && !allowDowngrade && Number(incoming?.leaseEpoch || 0) < Number(existing?.leaseEpoch || 0)) {
        continue;
      }
      next.upserts[pid] = incoming;
      next.deletes = next.deletes.filter(x => x !== pid);
    }
    for (const delId of (Array.isArray(mutatedDeletes) ? mutatedDeletes : [])) {
      if (!delId) continue;
      delete next.upserts[delId];
      if (!next.deletes.includes(delId)) next.deletes.push(delId);
    }
    return next;
  };

  if (env?.DB) {
    await kvD1Ensure(env.DB);
    const cachedOverlay = _canvasMergedCacheByDb.get(env.DB)?.overlay || null;
    let legacyOverlay = null;
    const ensureLegacyOverlay = async () => {
      if (legacyOverlay) return legacyOverlay;
      if (cachedOverlay) {
        legacyOverlay = cachedOverlay;
        return legacyOverlay;
      }
      const d1Legacy = await kvD1ReadOverlay(env.DB, 'v2db:canvas_overlay');
      legacyOverlay = d1Legacy.found ? d1Legacy.value : { upserts: {}, deletes: [] };
      return legacyOverlay;
    };

    const nowStamp = `${new Date().toISOString()}_${crypto.randomUUID().slice(0, 8)}`;
    const appliedUpserts = {};
    const appliedDeletes = [];

    for (const [pid, incoming] of Object.entries(mutatedUpserts || {})) {
      if (!pid || !incoming) continue;
      const incomingEpoch = Math.max(0, Number(incoming?.leaseEpoch || 0));
      let existingEpoch = null;
      const rowMeta = await env.DB.prepare('SELECT deleted, lease_epoch FROM canvas_overlay_rows WHERE project_id=?').bind(pid).first().catch(() => null);
      if (rowMeta) {
        if (Number(rowMeta.deleted || 0) === 0) {
          existingEpoch = Number(rowMeta.lease_epoch || 0);
        }
      } else {
        const leg = await ensureLegacyOverlay();
        if (leg?.upserts?.[pid]) {
          existingEpoch = Number(leg.upserts[pid]?.leaseEpoch || 0);
        }
      }
      if (existingEpoch !== null && !allowDowngrade && incomingEpoch < existingEpoch) {
        continue;
      }
      await env.DB.prepare(
        'INSERT INTO canvas_overlay_rows(project_id, deleted, lease_epoch, payload_json, updated_at) VALUES(?, 0, ?, ?, ?) ' +
        'ON CONFLICT(project_id) DO UPDATE SET deleted=0, lease_epoch=excluded.lease_epoch, payload_json=excluded.payload_json, updated_at=excluded.updated_at'
      ).bind(pid, incomingEpoch, JSON.stringify(incoming), nowStamp).run();
      appliedUpserts[pid] = incoming;
    }

    for (const delId of (Array.isArray(mutatedDeletes) ? mutatedDeletes : [])) {
      if (!delId) continue;
      await env.DB.prepare(
        'INSERT INTO canvas_overlay_rows(project_id, deleted, lease_epoch, payload_json, updated_at) VALUES(?, 1, 0, ?, ?) ' +
        'ON CONFLICT(project_id) DO UPDATE SET deleted=1, lease_epoch=0, payload_json=excluded.payload_json, updated_at=excluded.updated_at'
      ).bind(delId, '{}', nowStamp).run();
      appliedDeletes.push(delId);
    }

    if (Object.keys(appliedUpserts).length || appliedDeletes.length) {
      await kvD1WriteOverlay(env.DB, 'v2db:canvas_overlay_rows_rev', JSON.stringify({ rev: nowStamp }), undefined, { rev: nowStamp });
    }

    const baseForNext = cachedOverlay || await readCanvasOverlay(env);
    const next = {
      upserts: { ...(baseForNext?.upserts || {}) },
      deletes: Array.isArray(baseForNext?.deletes) ? [...baseForNext.deletes] : []
    };
    const delSet = new Set(next.deletes);
    for (const [pid, item] of Object.entries(appliedUpserts)) {
      next.upserts[pid] = item;
      delSet.delete(pid);
    }
    for (const delId of appliedDeletes) {
      delete next.upserts[delId];
      delSet.add(delId);
    }
    next.deletes = [...delSet];

    const [legacyMeta, revMeta] = await Promise.all([
      env.DB.prepare('SELECT updated_at FROM kv_overlay_store WHERE k=?').bind('v2db:canvas_overlay').first().catch(() => null),
      env.DB.prepare('SELECT updated_at FROM kv_overlay_store WHERE k=?').bind('v2db:canvas_overlay_rows_rev').first().catch(() => null)
    ]);
    _canvasMergedCacheByDb.set(env.DB, {
      legacyStamp: legacyMeta?.updated_at || '',
      rowsStamp: revMeta?.updated_at || nowStamp,
      overlay: next
    });
    return next;
  }

  const latest = await kvReadJson(env, 'canvas_overlay', { upserts: {}, deletes: [] });
  const next = mergePayload(latest);
  await kvWriteJson(env, 'canvas_overlay', next);
  return next;
}

async function writeMediaOverlayAtomic(env, mutatedUpserts = {}, mutatedDeletes = []) {
  const applyMutation = base => {
    const next = {
      upserts: { ...(base?.upserts && typeof base.upserts === 'object' ? base.upserts : {}) },
      deletes: Array.isArray(base?.deletes) ? [...base.deletes] : []
    };
    for (const [vid, item] of Object.entries(mutatedUpserts || {})) {
      if (!vid || !item) continue;
      next.upserts[vid] = item;
      next.deletes = next.deletes.filter(x => x !== vid);
    }
    for (const delId of (Array.isArray(mutatedDeletes) ? mutatedDeletes : [])) {
      if (!delId) continue;
      delete next.upserts[delId];
      if (!next.deletes.includes(delId)) next.deletes.push(delId);
    }
    return next;
  };

  if (env?.DB) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const d1Res = await kvD1ReadOverlay(env.DB, 'v2db:media_overlay');
      const expectedStamp = d1Res.found ? d1Res.updatedAt : null;
      const base = d1Res.found ? d1Res.value : await kvReadJson(env, 'media_overlay', { upserts: {}, deletes: [] });
      const next = applyMutation(base);
      try {
        const wr = await kvD1WriteOverlay(env.DB, 'v2db:media_overlay', JSON.stringify(next), expectedStamp, next);
        if (wr.ok) return next;
      } catch (err) {
        if (!env?.STATE_KV) throw err;
        break;
      }
    }
    const d1Final = await kvD1ReadOverlay(env.DB, 'v2db:media_overlay');
    if (d1Final.found) {
      const next = applyMutation(d1Final.value);
      try {
        await kvD1WriteOverlay(env.DB, 'v2db:media_overlay', JSON.stringify(next), undefined, next);
        return next;
      } catch (err) {
        if (!env?.STATE_KV) throw err;
      }
    }
  }

  const latest = await kvReadJson(env, 'media_overlay', { upserts: {}, deletes: [] });
  const next = applyMutation(latest);
  await kvWriteJson(env, 'media_overlay', next);
  return next;
}

function mergeOverlayList(baseList, overlay) {
  const map = new Map();
  for (const item of (Array.isArray(baseList) ? baseList : [])) {
    if (item && item.id) map.set(item.id, item);
  }
  const deletes = new Set(Array.isArray(overlay?.deletes) ? overlay.deletes : []);
  for (const id of deletes) map.delete(id);
  const upserts = overlay?.upserts && typeof overlay.upserts === 'object' ? overlay.upserts : {};
  for (const [id, item] of Object.entries(upserts)) {
    if (item && !deletes.has(id)) map.set(id, item);
  }
  return [...map.values()];
}

function formatGdriveVideoItem(v) {
  const videoUrl = v.videoUrl || v.externalVideoUrl || '';
  const videoDriveId = mediaExtractDriveId(videoUrl);
  const coverUrl = v.coverUrl || v.externalCoverUrl || (videoDriveId ? MEDIA_PREFIX + '/gdrive-thumb/' + encodeURIComponent(videoDriveId) : '');
  const downloadUrl = v.downloadUrl || v.externalDownloadUrl || videoUrl;
  const creditInfo = mediaEstimateCredits(v);
  return {
    id: v.id,
    title: v.title || v.id,
    groupName: v.groupName || '成片',
    status: MEDIA_STATUSES.has(v.status) ? v.status : '待审片',
    storageProvider: 'gdrive',
    workDate: mediaDeriveWorkDate(v.workDate, v.id, v.createdAt),
    videoSizeBytes: Number(v.videoSizeBytes || v.fileSizeBytes || 0),
    videoFileId: '',
    coverFileId: '',
    videoUrl,
    coverUrl,
    downloadUrl,
    durationText: v.durationText || '',
    specText: v.specText || '',
    douyinTitle: v.douyinTitle || '',
    douyinBody: v.douyinBody || '',
    douyinTags: v.douyinTags || '',
    xhsTitle: v.xhsTitle || '',
    xhsBody: v.xhsBody || '',
    xhsTags: v.xhsTags || '',
    notes: v.notes || '',
    sourcePath: v.sourcePath || '',
    bgmTrack: canvasSanitizeBgmTrack(v.bgmTrack),
    voiceTrack: canvasSanitizeVoiceTrack(v.voiceTrack),
    featured: Boolean(v.featured),
    priorityLabel: typeof v.priorityLabel === 'string' ? v.priorityLabel.slice(0, 40) : '',
    requester: mediaNormalizeRequester(v.requester, v),
    actualCredits: creditInfo.actualCredits,
    creditsSource: creditInfo.creditsSource,
    estimatedCredits: creditInfo.estimatedCredits,
    estimatedCreditsNote: creditInfo.estimatedCreditsNote,
    productionTime: mediaFormatProductionTime(v),
    reviewFeedback: typeof v.reviewFeedback === 'string' ? v.reviewFeedback : '',
    approvedBy: typeof v.approvedBy === 'string' ? v.approvedBy : '',
    approvedAt: typeof v.approvedAt === 'string' ? v.approvedAt : '',
    publishPlatform: typeof v.publishPlatform === 'string' ? v.publishPlatform : '',
    publishScheduleAt: typeof v.publishScheduleAt === 'string' ? v.publishScheduleAt : '',
    publishAccount: typeof v.publishAccount === 'string' ? v.publishAccount : '',
    publishedUrl: typeof v.publishedUrl === 'string' ? v.publishedUrl : '',
    publishedAt: typeof v.publishedAt === 'string' ? v.publishedAt : '',
    qaSummary: typeof v.qaSummary === 'string' ? v.qaSummary : '',
    createdAt: v.createdAt || new Date().toISOString(),
    updatedAt: v.updatedAt || new Date().toISOString()
  };
}

async function loadMergedVideosGdrive(env) {
  const [baseDoc, overlay] = await Promise.all([
    gdriveLoadJson(env, 'videos', 45000, { videos: [] }),
    kvReadJson(env, 'media_overlay', { upserts: {}, deletes: [] })
  ]);
  const merged = mergeOverlayList(baseDoc?.videos || [], overlay).map(formatGdriveVideoItem).sort((a, b) =>
    b.workDate.localeCompare(a.workDate) ||
    String(b.createdAt).localeCompare(String(a.createdAt)) ||
    b.id.localeCompare(a.id)
  );
  return { videos: merged, overlay: { upserts: { ...(overlay?.upserts || {}) }, deletes: Array.isArray(overlay?.deletes) ? [...overlay.deletes] : [] } };
}

async function upsertGdriveVideoRecord(env, body = {}) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const externalVideoUrl = typeof body.externalVideoUrl === 'string' ? body.externalVideoUrl.trim() : '';
  const externalCoverUrl = typeof body.externalCoverUrl === 'string' ? body.externalCoverUrl.trim() : '';
  const externalDownloadUrl = typeof body.externalDownloadUrl === 'string' ? body.externalDownloadUrl.trim() : '';
  if (!title || title.length > 160) return { error: { error: 'INVALID_VIDEO', message: '视频标题无效' }, status: 400 };
  if (!/^https:\/\/(drive\.google\.com|lh3\.googleusercontent\.com)\//i.test(externalVideoUrl)) {
    return { error: { error: 'INVALID_EXTERNAL_URL', message: '请提供有效的 Google Drive 视频链接' }, status: 400 };
  }
  if ((externalCoverUrl && !/^https:\/\//i.test(externalCoverUrl)) || (externalDownloadUrl && !/^https:\/\//i.test(externalDownloadUrl))) {
    return { error: { error: 'INVALID_EXTERNAL_URL', message: '外部媒体链接须为 HTTPS' }, status: 400 };
  }
  const id = typeof body.id === 'string' && MEDIA_ID_RE.test(body.id) ? body.id : 'vid-' + crypto.randomUUID();
  const status = typeof body.status === 'string' && MEDIA_STATUSES.has(body.status) ? body.status : '待审片';
  const groupName = typeof body.groupName === 'string' && body.groupName.trim() ? body.groupName.trim().slice(0, 60) : '成片';
  const fileSizeBytes = Number.isSafeInteger(Number(body.fileSizeBytes)) && Number(body.fileSizeBytes) >= 0 ? Number(body.fileSizeBytes) : 0;
  const str = (v, max = 8000) => typeof v === 'string' ? v.slice(0, max) : '';
  const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const { videos, overlay } = await loadMergedVideosGdrive(env);
  const prev = videos.find(v => v.id === id);
  const record = formatGdriveVideoItem({
    id,
    title,
    groupName,
    status,
    storageProvider: 'gdrive',
    workDate: mediaDeriveWorkDate(body.workDate, id, prev?.createdAt || null),
    videoSizeBytes: fileSizeBytes || prev?.videoSizeBytes || 0,
    videoUrl: str(externalVideoUrl, 500),
    coverUrl: str(externalCoverUrl, 500),
    downloadUrl: str(externalDownloadUrl, 500),
    durationText: str(body.durationText, 40),
    specText: str(body.specText, 120),
    douyinTitle: str(body.douyinTitle, 300),
    douyinBody: str(body.douyinBody, 4000),
    douyinTags: str(body.douyinTags, 500),
    xhsTitle: str(body.xhsTitle, 300),
    xhsBody: str(body.xhsBody, 4000),
    xhsTags: str(body.xhsTags, 500),
    notes: str(body.notes, 4000),
    sourcePath: str(body.sourcePath, 400),
    bgmTrack: canvasSanitizeBgmTrack(body.bgmTrack !== undefined ? body.bgmTrack : prev?.bgmTrack),
    voiceTrack: canvasSanitizeVoiceTrack(body.voiceTrack !== undefined ? body.voiceTrack : prev?.voiceTrack),
    featured: body.featured !== undefined ? Boolean(body.featured) : Boolean(prev?.featured),
    priorityLabel: body.priorityLabel !== undefined ? str(body.priorityLabel, 40) : (prev?.priorityLabel || ''),
    requester: mediaNormalizeRequester(body.requester !== undefined ? body.requester : prev?.requester, { groupName, title, notes: str(body.notes, 4000), id, sender: body.sender }),
    actualCredits: body.actualCredits !== undefined ? body.actualCredits : prev?.actualCredits,
    creditsSource: body.creditsSource !== undefined ? str(body.creditsSource, 24) : prev?.creditsSource,
    estimatedCredits: body.estimatedCredits !== undefined ? body.estimatedCredits : prev?.estimatedCredits,
    estimatedCreditsNote: body.estimatedCreditsNote !== undefined ? str(body.estimatedCreditsNote, 120) : (prev?.estimatedCreditsNote || ''),
    productionTime: body.productionTime !== undefined ? str(body.productionTime, 32) : (prev?.productionTime || ''),
    reviewFeedback: body.reviewFeedback !== undefined ? str(body.reviewFeedback, 2000) : (prev?.reviewFeedback || ''),
    approvedBy: body.approvedBy !== undefined ? str(body.approvedBy, 80) : (prev?.approvedBy || ''),
    approvedAt: body.approvedAt !== undefined ? str(body.approvedAt, 40) : ((status === '审核通过' || status === '已通过') ? (prev?.approvedAt || new Date().toISOString()) : (prev?.approvedAt || '')),
    publishPlatform: body.publishPlatform !== undefined ? str(body.publishPlatform, 40) : (prev?.publishPlatform || ''),
    publishScheduleAt: body.publishScheduleAt !== undefined ? str(body.publishScheduleAt, 40) : (prev?.publishScheduleAt || ''),
    publishAccount: body.publishAccount !== undefined ? str(body.publishAccount, 80) : (prev?.publishAccount || ''),
    publishedUrl: body.publishedUrl !== undefined ? str(body.publishedUrl, 500) : (prev?.publishedUrl || ''),
    publishedAt: body.publishedAt !== undefined ? str(body.publishedAt, 40) : (status === '已发布' ? (prev?.publishedAt || new Date().toISOString()) : (prev?.publishedAt || '')),
    qaSummary: body.qaSummary !== undefined ? str(body.qaSummary, 2000) : (prev?.qaSummary || ''),
    createdAt: prev?.createdAt || nowIso,
    updatedAt: nowIso
  });
  await writeMediaOverlayAtomic(env, { [id]: record });
  return { video: record };
}

async function handleMediaGdrive(request, env, url, route) {
  if (route === '/videos' && request.method === 'GET') {
    const { videos } = await loadMergedVideosGdrive(env);
    const totalBytes = videos.reduce((sum, v) => sum + Number(v.videoSizeBytes || 0), 0);
    return response({
      storage: 'gdrive',
      storageLimitBytes: MEDIA_GDRIVE_LIMIT_BYTES,
      totalBytes,
      d1Bytes: 0,
      videos
    });
  }

  const authError = mediaAuthorizeWrite(request, url);
  if (authError) return authError;

  let body = {};
  if (request.method === 'POST' || request.method === 'PATCH') {
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
      return response({ error: 'INVALID_CONTENT_TYPE' }, 415);
    }
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
  }

  if (route === '/cleanup-orphans' && request.method === 'POST') {
    return response({ ok: true, deletedFiles: 0, d1Bytes: 0 });
  }

  if (route === '/videos' && request.method === 'POST') {
    const upserted = await upsertGdriveVideoRecord(env, body);
    if (upserted.error) return response(upserted.error, upserted.status || 400);
    return response({ ok: true, video: upserted.video });
  }

  if (route.startsWith('/videos/')) {
    const id = decodeURIComponent(route.slice('/videos/'.length));
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const { videos, overlay } = await loadMergedVideosGdrive(env);
    const existing = videos.find(v => v.id === id);
    if (!existing) return response({ error: 'NOT_FOUND' }, 404);

    if (request.method === 'PATCH') {
      const nextStatus = body.status !== undefined ? (MEDIA_STATUSES.has(body.status) ? body.status : null) : existing.status;
      if (!nextStatus) return response({ error: 'INVALID_STATUS' }, 400);
      let nextWorkDate = existing.workDate;
      if (body.workDate !== undefined) {
        const candidate = typeof body.workDate === 'string' ? body.workDate.trim() : '';
        if (!MEDIA_DATE_RE.test(candidate)) return response({ error: 'INVALID_WORK_DATE', message: '生产日期格式须为 YYYY-MM-DD' }, 400);
        nextWorkDate = candidate;
      }
      const nextTitle = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 160) : existing.title;
      const nextGroup = typeof body.groupName === 'string' && body.groupName.trim() ? body.groupName.trim().slice(0, 60) : existing.groupName;
      const strOr = (v, fb, max = 4000) => typeof v === 'string' ? v.slice(0, max) : fb;
      const hasActualBody = body.actualCredits !== undefined;
      const nextActualCredits = hasActualBody
        ? (body.actualCredits === null || body.actualCredits === '' ? null : (Number.isFinite(Number(body.actualCredits)) && Number(body.actualCredits) >= 0 ? Math.round(Number(body.actualCredits)) : existing.actualCredits))
        : existing.actualCredits;
      const nextCreditsSource = body.creditsSource !== undefined
        ? strOr(body.creditsSource, '', 24)
        : (hasActualBody ? (nextActualCredits !== null ? 'actual' : 'estimated') : existing.creditsSource);
      const updated = formatGdriveVideoItem({
        ...existing,
        title: nextTitle,
        groupName: nextGroup,
        status: nextStatus,
        workDate: nextWorkDate,
        notes: strOr(body.notes, existing.notes),
        douyinTitle: strOr(body.douyinTitle, existing.douyinTitle, 300),
        douyinBody: strOr(body.douyinBody, existing.douyinBody),
        douyinTags: strOr(body.douyinTags, existing.douyinTags, 500),
        xhsTitle: strOr(body.xhsTitle, existing.xhsTitle, 300),
        xhsBody: strOr(body.xhsBody, existing.xhsBody),
        xhsTags: strOr(body.xhsTags, existing.xhsTags, 500),
        bgmTrack: body.bgmTrack !== undefined ? canvasSanitizeBgmTrack(body.bgmTrack) : canvasSanitizeBgmTrack(existing.bgmTrack),
        voiceTrack: body.voiceTrack !== undefined ? canvasSanitizeVoiceTrack(body.voiceTrack) : canvasSanitizeVoiceTrack(existing.voiceTrack),
        featured: body.featured !== undefined ? Boolean(body.featured) : Boolean(existing.featured),
        priorityLabel: body.priorityLabel !== undefined ? strOr(body.priorityLabel, existing.priorityLabel || '', 40) : (existing.priorityLabel || ''),
        requester: mediaNormalizeRequester(body.requester !== undefined ? body.requester : existing.requester, { groupName: nextGroup, title: nextTitle, notes: strOr(body.notes, existing.notes), id, sender: body.sender }),
        actualCredits: nextActualCredits,
        creditsSource: nextCreditsSource,
        estimatedCredits: body.estimatedCredits !== undefined ? body.estimatedCredits : existing.estimatedCredits,
        estimatedCreditsNote: body.estimatedCreditsNote !== undefined ? strOr(body.estimatedCreditsNote, existing.estimatedCreditsNote || '', 120) : (hasActualBody && nextActualCredits !== null ? '' : (existing.estimatedCreditsNote || '')),
        productionTime: body.productionTime !== undefined ? strOr(body.productionTime, existing.productionTime || '', 32) : (existing.productionTime || ''),
        reviewFeedback: body.reviewFeedback !== undefined ? strOr(body.reviewFeedback, existing.reviewFeedback || '', 2000) : (existing.reviewFeedback || ''),
        approvedBy: body.approvedBy !== undefined ? strOr(body.approvedBy, existing.approvedBy || '', 80) : ((nextStatus === '审核通过' || nextStatus === '已通过') ? (existing.approvedBy || '我') : (existing.approvedBy || '')),
        approvedAt: body.approvedAt !== undefined ? strOr(body.approvedAt, existing.approvedAt || '', 40) : ((nextStatus === '审核通过' || nextStatus === '已通过') ? (existing.approvedAt || new Date().toISOString()) : (existing.approvedAt || '')),
        publishPlatform: body.publishPlatform !== undefined ? strOr(body.publishPlatform, existing.publishPlatform || '', 40) : (existing.publishPlatform || ''),
        publishScheduleAt: body.publishScheduleAt !== undefined ? strOr(body.publishScheduleAt, existing.publishScheduleAt || '', 40) : (existing.publishScheduleAt || ''),
        publishAccount: body.publishAccount !== undefined ? strOr(body.publishAccount, existing.publishAccount || '', 80) : (existing.publishAccount || ''),
        publishedUrl: body.publishedUrl !== undefined ? strOr(body.publishedUrl, existing.publishedUrl || '', 500) : (existing.publishedUrl || ''),
        publishedAt: body.publishedAt !== undefined ? strOr(body.publishedAt, existing.publishedAt || '', 40) : (nextStatus === '已发布' ? (existing.publishedAt || new Date().toISOString()) : (existing.publishedAt || '')),
        qaSummary: body.qaSummary !== undefined ? strOr(body.qaSummary, existing.qaSummary || '', 2000) : (existing.qaSummary || ''),
        updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19)
      });
      await writeMediaOverlayAtomic(env, { [id]: updated });
      let credits = null;
      if (body.syncGoogleOneLedger === true && updated.actualCredits !== null && updated.actualCredits > 0) {
        try {
          credits = await applyCreditsMutation(env, 'deduct', {
            source: 'Google Flow credits',
            delta: -updated.actualCredits,
            videoId: id,
            videoTitle: nextTitle,
            detail: strOr(body.creditsNote, `单视频实耗确认（${nextTitle}）`, 160),
            skipVideoSync: true
          });
        } catch { /* non-blocking */ }
      }
      const requeuedProjectIds = [];
      if (nextStatus === '需修改' && body.requeueCanvas !== false) {
        try {
          const { projects: cProjs } = await loadMergedCanvasGdrive(env);
          const revUpserts = {};
          const feedbackText = updated.reviewFeedback || '人工要求修改';
          const nowIso = new Date().toISOString();
          for (const cp of cProjs) {
            if (cp.linkedVideoId === id || cp.artifactManifest?.linkedVideoId === id) {
              const nextEpoch = Math.max(0, Number(cp.leaseEpoch || 0)) + 1;
              const formattedRev = formatGdriveCanvasItem({
                ...cp,
                queueStatus: 'processing',
                stage: 'video',
                currentStep: 'video',
                status: '返工修改',
                dispatchMode: 'auto',
                targetRunnerId: '',
                claimedBy: '',
                claimedAlias: '',
                claimedConvId: '',
                claimedConvTitle: '',
                claimedAt: '',
                leaseExpiresAt: '',
                claimedStep: '',
                leaseEpoch: nextEpoch,
                runnerState: 'revision_requested',
                stepNote: `[审片退回] ${feedbackText}`.slice(0, 240),
                lastLog: `[样片审核退回修改] 已自动重入 1.3 加工队列：${feedbackText}`.slice(0, 400),
                updatedAt: nowIso
              });
              revUpserts[cp.id] = await stampDispatchEnvelope(formattedRev, cp);
              requeuedProjectIds.push(cp.id);
            }
          }
          if (requeuedProjectIds.length) {
            await writeCanvasOverlayMonotonic(env, revUpserts);
          }
        } catch { /* non-blocking revision requeue */ }
      }
      if (body.bgmTrack !== undefined || body.voiceTrack !== undefined) {
        try {
          const { projects: cProjs } = await loadMergedCanvasGdrive(env);
          const cUpserts = {};
          let cDirty = false;
          for (const cp of cProjs) {
            if (cp.linkedVideoId === id) {
              const nextVoice = body.voiceTrack !== undefined ? updated.voiceTrack : cp.voiceTrack;
              const nextBgm = body.bgmTrack !== undefined ? updated.bgmTrack : cp.bgmTrack;
              const nextVoiceSpec = nextVoice
                ? `MiniMax ${nextVoice.pinned ? '固定男声 ' : ''}${nextVoice.id}（${nextVoice.name}）· ${nextVoice.speed || 1}x`
                : cp.voiceSpec;
              cUpserts[cp.id] = formatGdriveCanvasItem({ ...cp, bgmTrack: nextBgm, voiceTrack: nextVoice, voiceSpec: nextVoiceSpec, updatedAt: new Date().toISOString() });
              cDirty = true;
            }
          }
          if (cDirty) await writeCanvasOverlayMonotonic(env, cUpserts);
        } catch { /* non-blocking cross-sync */ }
      }
      return response({ ok: true, video: updated, ...(requeuedProjectIds.length ? { requeuedProjectIds } : {}), ...(credits ? { credits } : {}) });
    }

    if (request.method === 'DELETE') {
      await writeMediaOverlayAtomic(env, {}, [id]);
      return response({ ok: true, id });
    }
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

async function appendDispatchEventGdrive(env, evt) {
  if (env?.DB) {
    return appendDispatchEventD1(env.DB, evt);
  }
  try {
    const pid = String(evt?.projectId || '').trim();
    if (!pid) return;
    const store = await kvReadJson(env, 'dispatch_events', {});
    const list = Array.isArray(store[pid]) ? store[pid] : [];
    list.unshift({
      id: 'de-' + crypto.randomUUID(),
      projectId: pid,
      eventType: String(evt.eventType || 'EVENT'),
      runnerId: String(evt.runnerId || ''),
      leaseEpoch: Number(evt.leaseEpoch || 0),
      stepKey: String(evt.stepKey || ''),
      envelopeSha256: String(evt.envelopeSha256 || ''),
      payload: evt.payload && typeof evt.payload === 'object' ? evt.payload : {},
      createdAt: new Date().toISOString()
    });
    store[pid] = list.slice(0, 35);
    await kvWriteJson(env, 'dispatch_events', store);
  } catch { /* non-blocking audit log */ }
}

async function loadDispatchEventsGdrive(env, projectId) {
  if (env?.DB) {
    const d1Events = await loadDispatchEventsD1(env.DB, projectId);
    if (d1Events.length) return d1Events;
  }
  try {
    const store = await kvReadJson(env, 'dispatch_events', {});
    return Array.isArray(store?.[projectId]) ? store[projectId] : [];
  } catch {
    return [];
  }
}

const KNOWN_CANVAS_COVER_RULES = [
  { matchIds: ['cp-20261209-aczc', 'cp-20261209-cats-lipsync'], urlTokens: ['uRIXQ1efrpU'], coverUrl: '/ip/frames/feishulaomao01.webp', linkedVideoId: 'vid-20261209-03' },
  { matchIds: ['cp-20261209-iq0z', 'cp-20261209-bigao-1to1-master'], urlTokens: ['7716212854219083362', '7716733857524993306'], coverUrl: '/ip/frames/feishubigao02.webp', linkedVideoId: 'vid-20261208-62' },
  { matchIds: [], urlTokens: ['KBaZLmAl1Z4'], coverUrl: '/ip/frames/feishuxinlengleng03.webp', linkedVideoId: '' },
  { matchIds: [], urlTokens: ['DyajGy4Syys'], coverUrl: '/ip/frames/feishujinxu04.webp', linkedVideoId: '' },
  { matchIds: [], urlTokens: ['TeiQ6kuq-6s'], coverUrl: '/ip/frames/feishuskills05.webp', linkedVideoId: '' },
  { matchIds: [], urlTokens: ['JVH698m2Dms'], coverUrl: '/ip/frames/feishuworkflow06.webp', linkedVideoId: '' },
  { matchIds: ['taolu-anime-20261209'], urlTokens: ['gQIUkn7c0wM'], coverUrl: '/ip/frames/feishutaolu07.webp', linkedVideoId: '' },
  { matchIds: ['remake-omt-187c8631970fdce5-v2'], urlTokens: [], coverUrl: '', linkedVideoId: 'vid-20261209-ruby-kol-doraemon' },
  { matchIds: ['cp-20261209-slice-compare-30s'], urlTokens: [], coverUrl: '', linkedVideoId: 'vid-20261209-slice-test-10s' },
  { matchIds: ['cp-20261209-cu33bxgaknm'], urlTokens: ['cu33bxGaknM'], coverUrl: '', linkedVideoId: 'vid-20261209-childhood-flow' },
  { matchIds: ['cp-20261209-dsphere-1to1'], urlTokens: ['7708950192862612787'], coverUrl: '', linkedVideoId: 'vid-20261209-dsphere-v3' }
];

function matchKnownCanvasCoverRule(p = {}) {
  const pid = String(p.id || '').trim();
  const rawUrl = String(p.sourceUrl || p.benchmark || '').trim();
  for (const r of KNOWN_CANVAS_COVER_RULES) {
    if (pid && r.matchIds.includes(pid)) return r;
    if (rawUrl && r.urlTokens.some(tok => rawUrl.includes(tok))) return r;
  }
  return null;
}

function resolveCanvasFallbackCover(p = {}, mediaById = null, bmByUrl = null) {
  const direct = canvasSanitizeCoverUrl(p.sourceCoverUrl || p.coverUrl);
  if (direct) return direct;
  const rule = matchKnownCanvasCoverRule(p);
  const lid = String(p.linkedVideoId || rule?.linkedVideoId || '').trim();
  if (lid && mediaById && mediaById.has(lid)) {
    const vid = mediaById.get(lid);
    const vCov = canvasSanitizeCoverUrl(vid?.coverUrl || (vid?.coverDriveId ? `https://drive.google.com/thumbnail?id=${vid.coverDriveId}&sz=w800` : ''));
    if (vCov) return vCov;
  }
  if (bmByUrl && p.sourceUrl) {
    const raw = String(p.sourceUrl || '').trim();
    const norm = raw.split('?')[0].replace(/\/+$/, '');
    const bm = bmByUrl.get(raw) || bmByUrl.get(norm);
    const bCov = canvasSanitizeCoverUrl(bm?.coverUrl || bm?.sourceCoverUrl);
    if (bCov) return bCov;
  }
  for (const n of p.nodes || []) {
    const nCov = canvasSanitizeCoverUrl(n?.coverUrl || n?.imageUrl);
    if (nCov) return nCov;
  }
  const gCov = canvasSanitizeCoverUrl(p.graphicMeta?.sourceImages?.[0]?.url);
  if (gCov) return gCov;
  return canvasSanitizeCoverUrl(rule?.coverUrl || '');
}

function formatGdriveCanvasItem(p) {
  const taskType = canvasNormalizeTaskType(p.taskType);
  const dispatchMode = canvasNormalizeDispatchMode(p.dispatchMode);
  const targetRunnerId = typeof p.targetRunnerId === 'string' ? p.targetRunnerId.trim().slice(0, 80) : '';
  const leaseEpoch = Number.isSafeInteger(Number(p.leaseEpoch)) ? Math.max(0, Number(p.leaseEpoch)) : 0;
  const envelopeVersion = Number.isSafeInteger(Number(p.envelopeVersion)) ? Math.max(1, Number(p.envelopeVersion)) : 1;
  const envelopeSha256 = typeof p.envelopeSha256 === 'string' ? p.envelopeSha256.trim().slice(0, 64) : '';
  const gates = p.gates && typeof p.gates === 'object' ? p.gates : {};
  const stage = CANVAS_STAGES.has(p.stage) ? p.stage : (taskType === 'graphic' ? 'deconstruct' : 'script');
  const status = p.status || '进行中';
  const queueOrder = Number.isSafeInteger(p.queueOrder) ? p.queueOrder : 1000;
  const expectedSteps = taskType === 'graphic' ? MANDATORY_GRAPHIC_STEPS : MANDATORY_CANVAS_STEPS;
  return {
    ...p,
    id: p.id,
    title: p.title || p.id,
    workDate: mediaDeriveWorkDate(p.workDate, p.id, p.createdAt),
    groupName: p.groupName || (taskType === 'graphic' ? '小红书图文' : '视频画布'),
    taskType,
    dispatchMode,
    targetRunnerId,
    leaseEpoch,
    envelopeVersion,
    envelopeSha256,
    artifactManifest: canvasSanitizeArtifactManifest(p.artifactManifest),
    graphicMeta: taskType === 'graphic' ? canvasSanitizeGraphicMeta(p.graphicMeta) : (p.graphicMeta ? canvasSanitizeGraphicMeta(p.graphicMeta) : {}),
    feishuOrigin: canvasSanitizeFeishuOrigin(p.feishuOrigin),
    stage,
    status,
    linkedVideoId: p.linkedVideoId || '',
    queueStatus: canvasNormalizeQueueStatus(p.queueStatus, stage, status),
    queueOrder,
    currentStep: canvasNormalizeStep(p.currentStep, stage, taskType),
    stepNote: typeof p.stepNote === 'string' ? p.stepNote.slice(0, 240) : '',
    activeModel: typeof p.activeModel === 'string' ? p.activeModel.slice(0, 100) : '',
    activeApi: typeof p.activeApi === 'string' ? p.activeApi.slice(0, 160) : '',
    sourceUrl: canvasSanitizeHttpUrl(p.sourceUrl),
    sourceCoverUrl: canvasSanitizeCoverUrl(p.sourceCoverUrl || p.coverUrl),
    sourceLikes: Number.isSafeInteger(p.sourceLikes) && p.sourceLikes >= 0 ? p.sourceLikes : null,
    sourcePlatform: typeof p.sourcePlatform === 'string' ? p.sourcePlatform.slice(0, 40) : '',
    sourceAuthor: typeof p.sourceAuthor === 'string' ? p.sourceAuthor.slice(0, 100) : '',
    usageMetrics: canvasSanitizeUsage(p.usageMetrics),
    startedAt: typeof p.startedAt === 'string' ? p.startedAt.slice(0, 40) : '',
    completedAt: typeof p.completedAt === 'string' ? p.completedAt.slice(0, 40) : '',
    conversationId: typeof p.conversationId === 'string' ? p.conversationId.slice(0, 80) : '',
    directorBriefPath: typeof p.directorBriefPath === 'string' ? p.directorBriefPath.slice(0, 400) : '',
    handoffJsonPath: typeof p.handoffJsonPath === 'string' ? p.handoffJsonPath.slice(0, 400) : '',
    stage1ConvId: typeof p.stage1ConvId === 'string' ? p.stage1ConvId.slice(0, 80) : '',
    stage2ConvId: typeof p.stage2ConvId === 'string' ? p.stage2ConvId.slice(0, 80) : '',
    directorApprovedAt: typeof p.directorApprovedAt === 'string' ? p.directorApprovedAt.slice(0, 40) : '',
    localVideoPath: typeof p.localVideoPath === 'string' ? p.localVideoPath.slice(0, 400) : '',
    claimedBy: typeof p.claimedBy === 'string' ? p.claimedBy.slice(0, 80) : '',
    claimedAlias: typeof p.claimedAlias === 'string' && p.claimedAlias ? p.claimedAlias.slice(0, 80) : (p.claimedBy ? resolveDefaultRunnerAlias(p.claimedBy, p.claimedBy) : ''),
    claimedConvId: typeof p.claimedConvId === 'string' ? p.claimedConvId.slice(0, 80) : '',
    claimedConvTitle: typeof p.claimedConvTitle === 'string' ? p.claimedConvTitle.slice(0, 120) : '',
    claimedAt: typeof p.claimedAt === 'string' ? p.claimedAt.slice(0, 40) : '',
    leaseExpiresAt: typeof p.leaseExpiresAt === 'string' ? p.leaseExpiresAt.slice(0, 40) : '',
    runnerState: typeof p.runnerState === 'string' ? p.runnerState.slice(0, 32) : '',
    claimedStep: typeof p.claimedStep === 'string' ? p.claimedStep.slice(0, 40) : '',
    lastLog: typeof p.lastLog === 'string' ? p.lastLog.slice(0, 400) : '',
    needsApproval: Boolean(p.needsApproval),
    skillsUsed: canvasSanitizeSkillsUsed(p.skillsUsed).length ? canvasSanitizeSkillsUsed(p.skillsUsed) : inferDefaultSkillsForProject({ ...p, taskType }),
    requiredSteps: Array.isArray(p.requiredSteps) && p.requiredSteps.length === expectedSteps.length
      ? p.requiredSteps
      : [...expectedSteps],
    bgmTrack: canvasSanitizeBgmTrack(p.bgmTrack),
    voiceTrack: canvasSanitizeVoiceTrack(p.voiceTrack),
    characterSpec: p.characterSpec && typeof p.characterSpec === 'object' ? p.characterSpec : { mode: 'single', castCount: 1, lipSyncRule: '单人旁白限定嘴型' },
    sliceSpec: p.sliceSpec && typeof p.sliceSpec === 'object' ? p.sliceSpec : { totalDurationSec: 30, sliceSec: 5, sampleSec: 3, maxSliceSec: 15 },
    audioTrackMode: typeof p.audioTrackMode === 'string' && p.audioTrackMode ? p.audioTrackMode.slice(0, 40) : 'continuous_full_track',
    layerPrioritySpec: canvasSanitizeLayerPrioritySpec(p.layerPrioritySpec),
    motionDeconstruction: canvasSanitizeMotionDeconstruction(p.motionDeconstruction, p.title || p.id),
    backgroundCore: canvasSanitizeBackgroundCore(p.backgroundCore, p.title || p.id),
    scriptTable: canvasSanitizeScriptTable(p.scriptTable),
    embedHiCreator: canvasNormalizeEmbedHiCreator(p.embedHiCreator),
    selectionBrief: canvasSanitizeSelectionBrief(p.selectionBrief),
    scriptPlan: canvasSanitizeScriptPlan(p.scriptPlan),
    rollArchitecture: canvasSanitizeRollArchitecture(p.rollArchitecture),
    beatSyncSpec: canvasSanitizeBeatSyncSpec(p.beatSyncSpec),
    secondTimeline: canvasSanitizeSecondTimeline(p.secondTimeline),
    storyboardGrid: canvasSanitizeStoryboardGrid(p.storyboardGrid),
    gates: {
      scriptApproved: Boolean(gates.scriptApproved),
      imagesApproved: Boolean(gates.imagesApproved),
      videoReady: Boolean(gates.videoReady)
    },
    nodes: Array.isArray(p.nodes) ? p.nodes : [],
    edges: Array.isArray(p.edges) ? p.edges : [],
    createdAt: p.createdAt || new Date().toISOString(),
    updatedAt: p.updatedAt || new Date().toISOString()
  };
}

const _canvasItemFormatCache = new Map();

function formatGdriveCanvasItemCached(p) {
  if (!p || !p.id) return formatGdriveCanvasItem(p);
  const key = `${p.id}|${p.updatedAt || ''}|${p.leaseEpoch || 0}|${p.runnerState || ''}|${p.claimedBy || ''}|${p.targetRunnerId || ''}|${p.dispatchMode || ''}|${p.status || ''}|${p.queueStatus || ''}|${p.stage || ''}|${p.currentStep || ''}|${p.sourceCoverUrl ? 1 : 0}`;
  const hit = _canvasItemFormatCache.get(key);
  if (hit) return hit;
  const formatted = formatGdriveCanvasItem(p);
  if (_canvasItemFormatCache.size >= 500) _canvasItemFormatCache.clear();
  _canvasItemFormatCache.set(key, formatted);
  return formatted;
}

function formatGdriveCanvasLightweight(p = {}) {
  const workDate = typeof p.workDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.workDate)
    ? p.workDate
    : mediaDeriveWorkDate(p.title || '', p.id || '', null);
  return {
    ...p,
    workDate,
    taskType: p.taskType === 'graphic' ? 'graphic' : 'video',
    dispatchMode: p.dispatchMode === 'pinned' ? 'pinned' : 'auto',
    targetRunnerId: typeof p.targetRunnerId === 'string' ? p.targetRunnerId : '',
    leaseEpoch: Number.isSafeInteger(Number(p.leaseEpoch)) ? Math.max(0, Number(p.leaseEpoch)) : 0,
    needsApproval: Boolean(p.needsApproval),
    queueStatus: p.queueStatus || (p.stage === 'done' || p.status === '已出片' ? 'completed' : 'queued'),
    stage: p.stage || 'queued',
    currentStep: p.currentStep || p.stage || 'queued',
    updatedAt: p.updatedAt || ''
  };
}

const _mergedCanvasCacheByScope = new WeakMap();

async function loadMergedCanvasGdrive(env, options = {}) {
  const lightweight = Boolean(options?.lightweight);
  const [baseDoc, overlay] = await Promise.all([
    gdriveLoadJson(env, 'canvas', 45000, { projects: [] }),
    readCanvasOverlay(env)
  ]);
  const scope = env && typeof env === 'object' ? (env.DB || env.STATE_KV || env) : null;
  let scopeCache = scope ? _mergedCanvasCacheByScope.get(scope) : null;
  if (!scopeCache) {
    scopeCache = {};
    if (scope) _mergedCanvasCacheByScope.set(scope, scopeCache);
  }
  const slotKey = lightweight ? 'light' : 'full';
  const hit = scopeCache[slotKey];
  const overlayView = {
    upserts: { ...(overlay?.upserts || {}) },
    deletes: Array.isArray(overlay?.deletes) ? [...overlay.deletes] : []
  };
  if (hit && hit.baseDoc === baseDoc && hit.overlay === overlay) {
    return { projects: [...hit.projects], overlay: overlayView };
  }
  const mergedRaw = mergeOverlayList(baseDoc?.projects || [], overlay);
  if (lightweight) {
    const projects = mergedRaw.map(formatGdriveCanvasLightweight).sort((a, b) =>
      String(b.workDate).localeCompare(String(a.workDate)) ||
      String(b.updatedAt).localeCompare(String(a.updatedAt)) ||
      String(b.id).localeCompare(String(a.id))
    );
    scopeCache.light = { baseDoc, overlay, projects };
    return { projects: [...projects], overlay: overlayView };
  }
  const rawProjects = mergedRaw.map(formatGdriveCanvasItemCached);
  let mediaById = null;
  if (rawProjects.some(p => !p.sourceCoverUrl && (p.linkedVideoId || matchKnownCanvasCoverRule(p)?.linkedVideoId))) {
    const { videos } = await loadMergedVideosGdrive(env);
    mediaById = new Map(videos.map(v => [v.id, v]));
  }
  const projects = rawProjects.map(p => {
    if (p.sourceCoverUrl) return p;
    const fallbackCover = resolveCanvasFallbackCover(p, mediaById, null);
    return fallbackCover ? { ...p, sourceCoverUrl: fallbackCover } : p;
  }).sort((a, b) =>
    String(b.workDate).localeCompare(String(a.workDate)) ||
    String(b.updatedAt).localeCompare(String(a.updatedAt)) ||
    String(b.id).localeCompare(String(a.id))
  );
  scopeCache.full = { baseDoc, overlay, projects };
  return { projects: [...projects], overlay: overlayView };
}

async function handleCanvasGdrive(request, env, url) {
  const route = url.pathname.slice(CANVAS_PREFIX.length);
  if (route === '/projects' && request.method === 'GET') {
    const { projects } = await loadMergedCanvasGdrive(env);
    if (url.searchParams.get('summary') === '1') {
      return response({ projects: projects.map(summarizeCanvasProject), summary: true });
    }
    return response({ projects });
  }

  if (route.startsWith('/projects/') && route.endsWith('/dispatch') && request.method === 'GET') {
    const id = decodeURIComponent(route.slice('/projects/'.length, -'/dispatch'.length));
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const { projects } = await loadMergedCanvasGdrive(env);
    const found = projects.find(x => x.id === id);
    if (!found) return response({ error: 'NOT_FOUND' }, 404);
    const project = await stampDispatchEnvelope(found);
    const events = await loadDispatchEventsGdrive(env, id);
    return response({
      ok: true,
      projectId: project.id,
      taskType: project.taskType,
      dispatchMode: project.dispatchMode,
      targetRunnerId: project.targetRunnerId,
      claimedBy: project.claimedBy,
      leaseEpoch: project.leaseEpoch,
      envelopeVersion: project.envelopeVersion,
      envelopeSha256: project.envelopeSha256,
      envelope: buildCanonicalDispatchEnvelope(project),
      artifactManifest: project.artifactManifest,
      graphicMeta: project.graphicMeta,
      events
    });
  }

  if (route.startsWith('/projects/') && !route.endsWith('/dispatch') && request.method === 'GET') {
    const id = decodeURIComponent(route.slice('/projects/'.length));
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const { projects } = await loadMergedCanvasGdrive(env);
    const project = projects.find(x => x.id === id);
    if (!project) return response({ error: 'NOT_FOUND' }, 404);
    return response({ ok: true, project });
  }

  const authError = mediaAuthorizeWrite(request, url);
  if (authError) return authError;

  if (route === '/projects' && request.method === 'POST') {
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
      return response({ error: 'INVALID_CONTENT_TYPE' }, 415);
    }
    const rawText = await request.text();
    if (rawText.length > CANVAS_MAX_BYTES) return response({ error: 'PAYLOAD_TOO_LARGE', message: '画布数据体积超限（上限 500 KB）' }, 413);
    let body;
    try { body = JSON.parse(rawText); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    if (!title || title.length > 160) return response({ error: 'INVALID_CANVAS', message: '画布项目标题无效（1-160字）' }, 400);
    if (!Array.isArray(body.nodes) || body.nodes.length > 100 || !Array.isArray(body.edges) || body.edges.length > 200) {
      return response({ error: 'INVALID_CANVAS', message: '画布节点（≤100）或连线（≤200）格式无效' }, 400);
    }
    const id = typeof body.id === 'string' && body.id.trim()
      ? (MEDIA_ID_RE.test(body.id.trim()) ? body.id.trim() : '')
      : 'cp-' + crypto.randomUUID();
    if (!id) return response({ error: 'INVALID_ID', message: '画布项目 ID 格式无效' }, 400);

    const { projects, overlay } = await loadMergedCanvasGdrive(env);
    const prev = projects.find(x => x.id === id);
    const taskType = canvasNormalizeTaskType(body.taskType ?? prev?.taskType);
    const dispatchMode = canvasNormalizeDispatchMode(body.dispatchMode ?? prev?.dispatchMode);
    const targetRunnerId = typeof (body.targetRunnerId ?? prev?.targetRunnerId) === 'string'
      ? String(body.targetRunnerId ?? prev?.targetRunnerId).trim().slice(0, 80)
      : '';
    const stage = typeof body.stage === 'string' && CANVAS_STAGES.has(body.stage) ? body.stage : (taskType === 'graphic' ? 'deconstruct' : 'script');
    const status = typeof body.status === 'string' && body.status.trim() ? body.status.trim().slice(0, 40) : '进行中';
    const gatesIn = body.gates && typeof body.gates === 'object' ? body.gates : {};
    const nowIso = new Date().toISOString();
    const artifactManifest = body.artifactManifest !== undefined
      ? canvasMergeArtifactManifest(prev?.artifactManifest, body.artifactManifest)
      : (prev?.artifactManifest || { steps: {} });
    const graphicMeta = body.graphicMeta !== undefined
      ? canvasSanitizeGraphicMeta(body.graphicMeta)
      : (prev?.graphicMeta || {});
    const feishuOrigin = body.feishuOrigin !== undefined
      ? canvasSanitizeFeishuOrigin({ ...(prev?.feishuOrigin || {}), ...(body.feishuOrigin || {}) })
      : (prev?.feishuOrigin || null);
    const leaseEpoch = prev ? prev.leaseEpoch : (Number.isSafeInteger(body.leaseEpoch) ? body.leaseEpoch : 0);

    const resolvedLinkedVideoId = body.linkedVideoId !== undefined
      ? (typeof body.linkedVideoId === 'string' && MEDIA_ID_RE.test(body.linkedVideoId.trim()) ? body.linkedVideoId.trim() : '')
      : (prev?.linkedVideoId || '');
    let resolvedSourceCoverUrl = canvasSanitizeCoverUrl(body.sourceCoverUrl || body.coverUrl) || prev?.sourceCoverUrl || '';
    if (!resolvedSourceCoverUrl) {
      let mediaById = null;
      let bmByUrl = null;
      const rule = matchKnownCanvasCoverRule({ id, sourceUrl: body.sourceUrl || prev?.sourceUrl, benchmark: body.benchmark || prev?.benchmark });
      if (resolvedLinkedVideoId || rule?.linkedVideoId) {
        const { videos } = await loadMergedVideosGdrive(env);
        mediaById = new Map(videos.map(v => [v.id, v]));
      }
      resolvedSourceCoverUrl = resolveCanvasFallbackCover({
        ...body,
        id,
        sourceUrl: body.sourceUrl || prev?.sourceUrl || '',
        linkedVideoId: resolvedLinkedVideoId,
        graphicMeta
      }, mediaById, null);
      if (!resolvedSourceCoverUrl && (body.sourceUrl || prev?.sourceUrl)) {
        const { items: bmItems, shardIds } = await loadMergedBenchmarksGdrive(env);
        const normTargetUrl = String(body.sourceUrl || prev?.sourceUrl || '').split('?')[0].replace(/\/+$/, '');
        const hitBm = bmItems.find(bm => {
          const u = String(bm?.sourceUrl || '').trim();
          return u && (u === body.sourceUrl || u === prev?.sourceUrl || u.split('?')[0].replace(/\/+$/, '') === normTargetUrl);
        });
        bmByUrl = new Map();
        if (hitBm) {
          await hydrateBenchmarkItemsGdrive(env, shardIds, [hitBm]);
          const u = String(hitBm.sourceUrl || '').trim();
          if (u) {
            bmByUrl.set(u, hitBm);
            bmByUrl.set(u.split('?')[0].replace(/\/+$/, ''), hitBm);
          }
        }
        resolvedSourceCoverUrl = resolveCanvasFallbackCover({
          ...body,
          id,
          sourceUrl: body.sourceUrl || prev?.sourceUrl || '',
          linkedVideoId: resolvedLinkedVideoId,
          graphicMeta
        }, mediaById, bmByUrl);
      }
    }

    const formatted = formatGdriveCanvasItem({
      ...body,
      id,
      title,
      workDate: mediaDeriveWorkDate(body.workDate, id, prev?.createdAt || null),
      groupName: typeof body.groupName === 'string' && body.groupName.trim() ? body.groupName.trim().slice(0, 60) : (taskType === 'graphic' ? '小红书图文' : '视频画布'),
      taskType,
      dispatchMode,
      targetRunnerId,
      leaseEpoch,
      artifactManifest,
      graphicMeta,
      feishuOrigin,
      aspect: typeof body.aspect === 'string' ? body.aspect.slice(0, 20) : (taskType === 'graphic' ? '3:4' : '9:16'),
      stage,
      status,
      linkedVideoId: resolvedLinkedVideoId,
      usageMetrics: body.usageMetrics !== undefined ? body.usageMetrics : prev?.usageMetrics,
      sourceCoverUrl: resolvedSourceCoverUrl,
      directorBriefPath: typeof body.directorBriefPath === 'string' ? body.directorBriefPath.slice(0, 400) : '',
      handoffJsonPath: typeof body.handoffJsonPath === 'string' ? body.handoffJsonPath.slice(0, 400) : '',
      stage1ConvId: typeof body.stage1ConvId === 'string' ? body.stage1ConvId.slice(0, 80) : '',
      stage2ConvId: typeof body.stage2ConvId === 'string' ? body.stage2ConvId.slice(0, 80) : '',
      directorApprovedAt: typeof body.directorApprovedAt === 'string' ? body.directorApprovedAt.slice(0, 40) : '',
      skillsUsed: canvasSanitizeSkillsUsed(body.skillsUsed).length ? canvasSanitizeSkillsUsed(body.skillsUsed) : inferDefaultSkillsForProject({ ...body, taskType }),
      requiredSteps: taskType === 'graphic' ? [...MANDATORY_GRAPHIC_STEPS] : [...MANDATORY_CANVAS_STEPS],
      bgmTrack: canvasSanitizeBgmTrack(body.bgmTrack),
      voiceTrack: canvasSanitizeVoiceTrack(body.voiceTrack),
      gates: {
        scriptApproved: Boolean(gatesIn.scriptApproved),
        imagesApproved: Boolean(gatesIn.scriptApproved) && Boolean(gatesIn.imagesApproved),
        videoReady: Boolean(gatesIn.scriptApproved) && Boolean(gatesIn.imagesApproved) && Boolean(gatesIn.videoReady)
      },
      voiceCast: Array.isArray(body.voiceCast) ? body.voiceCast.slice(0, 8) : [],
      directorChecks: body.directorChecks && typeof body.directorChecks === 'object' ? body.directorChecks : {},
      characterSpec: body.characterSpec && typeof body.characterSpec === 'object' ? body.characterSpec : { mode: 'single', castCount: 1, lipSyncRule: '单人旁白限定嘴型' },
      sliceSpec: body.sliceSpec && typeof body.sliceSpec === 'object' ? body.sliceSpec : { totalDurationSec: 30, sliceSec: 5, sampleSec: 3, maxSliceSec: 15 },
      audioTrackMode: typeof body.audioTrackMode === 'string' && body.audioTrackMode ? body.audioTrackMode.slice(0, 40) : 'continuous_full_track',
      layerPrioritySpec: canvasSanitizeLayerPrioritySpec(body.layerPrioritySpec ?? prev?.layerPrioritySpec),
      motionDeconstruction: canvasSanitizeMotionDeconstruction(body.motionDeconstruction ?? prev?.motionDeconstruction, title),
      backgroundCore: canvasSanitizeBackgroundCore(body.backgroundCore ?? prev?.backgroundCore, title),
      scriptTable: canvasSanitizeScriptTable(body.scriptTable !== undefined ? body.scriptTable : prev?.scriptTable),
      embedHiCreator: body.embedHiCreator !== undefined ? canvasNormalizeEmbedHiCreator(body.embedHiCreator) : canvasNormalizeEmbedHiCreator(prev?.embedHiCreator),
      selectionBrief: body.selectionBrief !== undefined ? canvasSanitizeSelectionBrief(body.selectionBrief) : canvasSanitizeSelectionBrief(prev?.selectionBrief),
      scriptPlan: body.scriptPlan !== undefined ? canvasSanitizeScriptPlan(body.scriptPlan) : (prev?.scriptPlan || null),
      rollArchitecture: body.rollArchitecture !== undefined ? canvasSanitizeRollArchitecture(body.rollArchitecture) : canvasSanitizeRollArchitecture(prev?.rollArchitecture),
      beatSyncSpec: body.beatSyncSpec !== undefined ? canvasSanitizeBeatSyncSpec(body.beatSyncSpec) : canvasSanitizeBeatSyncSpec(prev?.beatSyncSpec),
      secondTimeline: body.secondTimeline !== undefined ? canvasSanitizeSecondTimeline(body.secondTimeline) : canvasSanitizeSecondTimeline(prev?.secondTimeline),
      storyboardGrid: body.storyboardGrid !== undefined ? canvasSanitizeStoryboardGrid(body.storyboardGrid) : canvasSanitizeStoryboardGrid(prev?.storyboardGrid),
      nodes: body.nodes,
      edges: body.edges,
      createdAt: prev?.createdAt || nowIso,
      updatedAt: nowIso
    });
    const project = await stampDispatchEnvelope(formatted, prev);
    await writeCanvasOverlayMonotonic(env, { [id]: project });
    if (!prev || prev.envelopeSha256 !== project.envelopeSha256) {
      await appendDispatchEventGdrive(env, {
        projectId: id,
        eventType: prev ? 'ENVELOPE_UPDATED' : 'ENQUEUED',
        runnerId: targetRunnerId || '',
        leaseEpoch,
        stepKey: project.currentStep,
        envelopeSha256: project.envelopeSha256,
        payload: { taskType, dispatchMode, targetRunnerId, envelopeVersion: project.envelopeVersion }
      });
    }
    return response({ ok: true, project });
  }

  if (route.startsWith('/projects/') && request.method === 'DELETE') {
    const id = decodeURIComponent(route.slice('/projects/'.length));
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const { projects } = await loadMergedCanvasGdrive(env);
    if (!projects.some(x => x.id === id)) return response({ error: 'NOT_FOUND' }, 404);
    await writeCanvasOverlayMonotonic(env, {}, [id]);
    return response({ ok: true, id });
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

async function handleConversationProgressGdrive(request, env, url) {
  if (request.method === 'GET') {
    let payload = await kvReadJson(env, 'conversations', null);
    if (!payload) {
      payload = await gdriveLoadJson(env, 'conversations', 45000, null);
    }
    if (!payload) {
      return response({
        ok: true,
        source: 'gdrive',
        updatedAt: '',
        summary: { total: 0, running: 0, blocked: 0, review: 0, done: 0 },
        items: [],
        activeLocks: {},
        projects: {}
      });
    }
    return response({
      ok: true,
      source: 'gdrive',
      updatedAt: payload.updatedAt || '',
      summary: payload.summary || { total: (payload.items || []).length, running: 0, blocked: 0, review: 0, done: 0 },
      items: Array.isArray(payload.items) ? payload.items : [],
      activeLocks: payload.activeLocks && typeof payload.activeLocks === 'object' ? payload.activeLocks : {},
      projects: payload.projects && typeof payload.projects === 'object' ? payload.projects : {},
      apiCosts: payload.apiCosts && typeof payload.apiCosts === 'object' ? payload.apiCosts : null,
      credits: payload.credits && typeof payload.credits === 'object' ? payload.credits : null
    });
  }

  if (request.method === 'POST') {
    const authError = mediaAuthorizeWrite(request, url);
    if (authError) return authError;
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
      return response({ error: 'INVALID_CONTENT_TYPE' }, 415);
    }
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    if (!Array.isArray(body.items) || body.items.length > 60) {
      return response({ error: 'INVALID_ITEMS', message: '对话进度列表格式无效（最多 60 条）' }, 400);
    }
    const cleanStr = (v, max = 300) => typeof v === 'string' ? v.trim().slice(0, max) : '';
    const allowedTones = new Set(['running', 'blocked', 'review', 'done', 'idle']);
    const items = body.items.map(it => ({
      id: cleanStr(it?.id, 80),
      title: cleanStr(it?.title, 120) || '未命名对话',
      status: cleanStr(it?.status, 24) || '进行中',
      tone: allowedTones.has(it?.tone) ? it.tone : 'idle',
      runState: cleanStr(it?.runState, 32),
      pinned: Boolean(it?.pinned),
      progress: cleanStr(it?.progress, 320),
      nextStep: cleanStr(it?.nextStep, 240),
      updatedAt: cleanStr(it?.updatedAt, 40)
    }));
    const summary = {
      total: items.length,
      running: items.filter(i => i.tone === 'running').length,
      blocked: items.filter(i => i.tone === 'blocked').length,
      review: items.filter(i => i.tone === 'review').length,
      done: items.filter(i => i.tone === 'done').length
    };
    const updatedAt = cleanStr(body.updatedAt, 40) || new Date().toISOString();
    const payload = {
      updatedAt,
      summary,
      items,
      activeLocks: body.activeLocks && typeof body.activeLocks === 'object' ? body.activeLocks : {},
      projects: body.projects && typeof body.projects === 'object' ? body.projects : {},
      apiCosts: body.apiCosts && typeof body.apiCosts === 'object' ? body.apiCosts : null,
      credits: body.credits && typeof body.credits === 'object' ? body.credits : null
    };
    await kvWriteJson(env, 'conversations', payload);
    return response({ ok: true, count: items.length, updatedAt, summary });
  }

  return response({ error: 'METHOD_NOT_ALLOWED' }, 405);
}


const BENCHMARK_DIFF_CODE_LABELS = ['简单复刻', '常规复刻', '难以复刻', '极难复刻'];

function deriveBenchmarkSourceUrl(id) {
  const s = String(id || '');
  if (s.startsWith('dy-')) return `https://www.douyin.com/video/${s.slice(3)}`;
  if (s.startsWith('xhs-')) return `https://www.xiaohongshu.com/explore/${s.slice(4)}`;
  return '';
}

function decodeBenchmarksBaseDoc(baseDoc) {
  if (baseDoc?.format === 'compact-v2' && Array.isArray(baseDoc.rows)) {
    const cats = Array.isArray(baseDoc.cats) ? baseDoc.cats : [];
    const shardIds = Array.isArray(baseDoc.shardIds) && baseDoc.shardIds.length
      ? baseDoc.shardIds
      : (Array.isArray(GDRIVE_DB?.files?.benchmarkShards) ? GDRIVE_DB.files.benchmarkShards : []);
    const items = new Array(baseDoc.rows.length);
    for (let i = 0; i < baseDoc.rows.length; i++) {
      const row = baseDoc.rows[i];
      if (!Array.isArray(row) || !row[0]) continue;
      const id = String(row[0]);
      const diffCode = Number(row[14]);
      const rec = {
        id,
        platform: row[1] === 1 ? '小红书' : '抖音',
        author: row[2] || '',
        authorId: '',
        title: row[3] || '',
        sourceUrl: deriveBenchmarkSourceUrl(id),
        coverUrl: '',
        likes: Number(row[4] || 0),
        collects: Number(row[5] || 0),
        comments: Number(row[6] || 0),
        shares: Number(row[7] || 0),
        publishDate: row[8] || '',
        category: cats[Number(row[9] || 0)] || 'AI博主',
        keyword: row[10] || '',
        updatedAt: row[11] || '',
        _shard: Number.isInteger(row[13]) ? row[13] : -1
      };
      if (row[12] === 1) rec.isVideo = true;
      else if (row[12] === 0) rec.isVideo = false;
      if (diffCode >= 0 && BENCHMARK_DIFF_CODE_LABELS[diffCode]) {
        rec.replicationDifficulty = BENCHMARK_DIFF_CODE_LABELS[diffCode];
      }
      items[i] = rec;
    }
    return { items: items.filter(Boolean), shardIds };
  }
  return {
    items: Array.isArray(baseDoc?.items) ? baseDoc.items : [],
    shardIds: Array.isArray(baseDoc?.shardIds) ? baseDoc.shardIds : []
  };
}

async function loadMergedBenchmarksGdrive(env) {
  let baseDoc = null;
  if (env?.GDRIVE_FETCH_OVERRIDE && Object.prototype.hasOwnProperty.call(env.GDRIVE_FETCH_OVERRIDE, 'benchmarks')) {
    baseDoc = env.GDRIVE_FETCH_OVERRIDE.benchmarks;
  } else if (GDRIVE_DB?.files?.benchmarksV2) {
    baseDoc = await gdriveLoadJson(env, 'benchmarksV2', 600000, null);
  }
  if (!baseDoc) {
    baseDoc = await gdriveLoadJson(env, 'benchmarks', 600000, { items: [] });
  }
  const [{ items: baseItems, shardIds }, overlay] = await Promise.all([
    Promise.resolve(decodeBenchmarksBaseDoc(baseDoc)),
    kvReadJson(env, 'benchmarks_overlay', { upserts: {} })
  ]);
  const map = new Map();
  for (const r of baseItems) {
    if (r && r.id) map.set(r.id, r);
  }
  const upserts = overlay?.upserts && typeof overlay.upserts === 'object' ? overlay.upserts : {};
  for (const [id, r] of Object.entries(upserts)) {
    if (r) map.set(id, r);
  }
  return { items: [...map.values()], overlay: { upserts: { ...upserts } }, shardIds };
}

async function hydrateBenchmarkItemsGdrive(env, shardIds, list) {
  if (!Array.isArray(list) || !list.length) return list;
  const hasShards = Array.isArray(shardIds) && shardIds.length > 0;
  const hasOverride = Boolean(env?.GDRIVE_FETCH_OVERRIDE);
  if (!hasShards && !hasOverride) {
    for (const r of list) {
      if (r && Object.prototype.hasOwnProperty.call(r, '_shard')) delete r._shard;
    }
    return list;
  }
  const needed = new Set();
  for (const r of list) {
    if (r && Number.isInteger(r._shard) && r._shard >= 0 && (!r.coverUrl || !r.authorId)) {
      needed.add(r._shard);
    }
  }
  if (needed.size) {
    const loaded = new Map();
    await Promise.all([...needed].map(async sIdx => {
      const shardDoc = await gdriveLoadBenchmarkShard(env, sIdx, hasShards ? shardIds[sIdx] : '');
      if (shardDoc && shardDoc.items && typeof shardDoc.items === 'object') {
        loaded.set(sIdx, shardDoc.items);
      }
    }));
    for (const r of list) {
      if (!r || !Number.isInteger(r._shard) || r._shard < 0) continue;
      const metaMap = loaded.get(r._shard);
      const entry = metaMap ? metaMap[r.id] : null;
      if (Array.isArray(entry)) {
        if (!r.coverUrl && entry[0]) r.coverUrl = entry[0];
        if (!r.authorId && entry[1]) r.authorId = entry[1];
        if (entry[2]) r.sourceUrl = entry[2];
      } else if (entry && typeof entry === 'object') {
        if (!r.coverUrl && entry.coverUrl) r.coverUrl = entry.coverUrl;
        if (!r.authorId && entry.authorId) r.authorId = entry.authorId;
        if (entry.sourceUrl) r.sourceUrl = entry.sourceUrl;
      }
    }
  }
  for (const r of list) {
    if (r && Object.prototype.hasOwnProperty.call(r, '_shard')) delete r._shard;
  }
  return list;
}

async function handleBenchmarksGdrive(request, env, url) {
  const route = url.pathname.slice('/api/benchmarks'.length);

  if (route === '/insights' && request.method === 'GET') {
    const excludeDrama = url.searchParams.get('excludeDrama') !== '0';
    const relevantOnly = url.searchParams.get('relevantOnly') !== '0';
    const { items: rawAll } = await loadMergedBenchmarksGdrive(env);
    const dramaExcludedCount = excludeDrama ? rawAll.filter(isDramaBenchmarkRow).length : 0;
    const afterDrama = excludeDrama ? rawAll.filter(r => !isDramaBenchmarkRow(r)) : rawAll;
    const offTopicExcludedCount = relevantOnly ? afterDrama.filter(isOffTopicOrLiveActionRow).length : 0;
    const all = relevantOnly ? afterDrama.filter(r => !isOffTopicOrLiveActionRow(r)) : afterDrama;
    const cutoff = new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10);
    const trackBuckets = BENCHMARK_TRACKS.map(t => ({ ...t, count: 0, tenK: 0, totalLikes: 0, totalCollects: 0, recent30d: 0 }));
    const tagMap = new Map();
    const difficultyStats = { easy: 0, standard: 0, hard: 0, extreme: 0 };
    let recommendedCount = 0;
    let douyinCount = 0;
    let xhsCount = 0;
    const recTerms = ['kol', '达人', '建联', '海外', '出海', '智能体', 'agent', '工作流', '一人公司', 'gemini', 'skill', 'claude', 'codex', '提效', '教程'];
    for (const r of all) {
      if (r.platform === '抖音') douyinCount++;
      else if (r.platform === '小红书') xhsCount++;
      const diff = classifyBenchmarkReplicationDifficulty(r);
      difficultyStats[diff.level] = (difficultyStats[diff.level] || 0) + 1;
      const low = `${r.title || ''} ${r.keyword || ''}`.toLowerCase();
      const likes = Number(r.likes || 0);
      const collects = Number(r.collects || 0);
      const isRecent = String(r.publishDate || '') >= cutoff;
      const isTenK = likes >= 10000;
      if (likes >= 3000 && ((likes > 0 && collects / likes >= 0.3) || recTerms.some(k => low.includes(k)))) recommendedCount++;
      for (const b of trackBuckets) {
        if (matchTrackRow(r, b)) {
          b.count++;
          if (isTenK) b.tenK++;
          b.totalLikes += likes;
          b.totalCollects += collects;
          if (isRecent) b.recent30d++;
        }
      }
      const tags = String(r.title || '').match(/#[^\s#]{2,18}/g) || [];
      for (const tag of tags) {
        const k = tag.toLowerCase();
        let entry = tagMap.get(k);
        if (!entry) { entry = { tag, count: 0, tenK: 0, likes: 0 }; tagMap.set(k, entry); }
        entry.count++;
        if (isTenK) entry.tenK++;
        entry.likes += likes;
      }
    }
    const tracks = trackBuckets.map(b => ({
      id: b.id, name: b.name, badge: b.badge, count: b.count, tenK: b.tenK,
      tenKRate: b.count ? +(b.tenK / b.count * 100).toFixed(1) : 0,
      avgLikes: b.count ? Math.round(b.totalLikes / b.count) : 0,
      saveRatio: b.totalLikes > 0 ? +(b.totalCollects / b.totalLikes * 100).toFixed(1) : 0,
      recent30d: b.recent30d
    }));
    const hotTags = [...tagMap.values()]
      .filter(t => t.count >= 20 && t.tenK > 0)
      .map(t => ({ tag: t.tag, count: t.count, tenK: t.tenK, tenKRate: +(t.tenK / t.count * 100).toFixed(1), avgLikes: Math.round(t.likes / t.count) }))
      .sort((a, b) => b.tenKRate - a.tenKRate || b.count - a.count)
      .slice(0, 14);
    return response({
      ok: true,
      total: all.length,
      rawTotal: rawAll.length,
      dramaExcludedCount,
      offTopicExcludedCount,
      excludeDrama,
      relevantOnly,
      recommendedCount,
      platformStats: { douyin: douyinCount, xiaohongshu: xhsCount },
      difficultyStats,
      tracks,
      hotTags
    });
  }

  if ((route === '' || route === '/') && request.method === 'GET') {
    const excludeDrama = url.searchParams.get('excludeDrama') !== '0';
    const relevantOnly = url.searchParams.get('relevantOnly') !== '0';
    const { items: rawAll, shardIds } = await loadMergedBenchmarksGdrive(env);
    const dramaExcludedCount = excludeDrama ? rawAll.filter(isDramaBenchmarkRow).length : 0;
    const afterDrama = excludeDrama ? rawAll.filter(r => !isDramaBenchmarkRow(r)) : rawAll;
    const offTopicExcludedCount = relevantOnly ? afterDrama.filter(isOffTopicOrLiveActionRow).length : 0;
    const all = relevantOnly ? afterDrama.filter(r => !isOffTopicOrLiveActionRow(r)) : afterDrama;
    const page = Math.max(1, Math.min(5000, Number(url.searchParams.get('page') || 1) || 1));
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get('limit') || 30) || 30));
    const offset = (page - 1) * limit;
    const q = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 80);
    const platform = (url.searchParams.get('platform') || '').trim().slice(0, 30);
    const category = (url.searchParams.get('category') || '').trim().slice(0, 40);
    const author = (url.searchParams.get('author') || '').trim().toLowerCase().slice(0, 80);
    const trackId = (url.searchParams.get('track') || '').trim().slice(0, 24);
    const trackObj = trackId ? BENCHMARK_TRACKS.find(t => t.id === trackId) : null;
    const difficultyFilter = normalizeBenchmarkDifficultyParam(url.searchParams.get('difficulty') || '');
    const recommended = url.searchParams.get('recommended') === '1';
    const minLikes = Math.max(0, Number(url.searchParams.get('minLikes') || 0) || 0);
    const days = Math.max(0, Math.min(3650, Number(url.searchParams.get('days') || 0) || 0));
    const cutoffDay = days > 0 ? new Date(Date.now() - days * 86400 * 1000).toISOString().slice(0, 10) : '';
    const sortParam = url.searchParams.get('sort') || 'likes';
    const recTerms = ['kol', '达人', '建联', '海外', '出海', '智能体', 'agent', '工作流', '一人公司', '提效', '教程', '跨境', '猫', '绘本'];

    let douyin = 0, xiaohongshu = 0, tenK = 0;
    const difficultyStats = { easy: 0, standard: 0, hard: 0, extreme: 0 };
    const catCount = new Map();
    const filtered = [];
    for (const r of all) {
      if (r.platform === '抖音') douyin++;
      if (r.platform === '小红书') xiaohongshu++;
      if ((r.likes || 0) >= 10000) tenK++;
      const cat = resolveBusinessCategory(r);
      const diff = classifyBenchmarkReplicationDifficulty({ ...r, businessCategory: cat });
      difficultyStats[diff.level] = (difficultyStats[diff.level] || 0) + 1;
      catCount.set(cat, (catCount.get(cat) || 0) + 1);
      if (platform && r.platform !== platform) continue;
      if (category && cat !== category && r.category !== category) continue;
      if (difficultyFilter && diff.level !== difficultyFilter) continue;
      if (author && !String(r.author || '').toLowerCase().includes(author)) continue;
      if (minLikes > 0 && (r.likes || 0) < minLikes) continue;
      if (cutoffDay && String(r.updatedAt || r.publishDate || '').slice(0, 10) < cutoffDay) continue;
      if (trackObj && !matchTrackRow(r, trackObj)) continue;
      if (recommended) {
        const lk = r.likes || 0;
        const cl = r.collects || 0;
        const lowT = String(r.title || '').toLowerCase();
        if (!(lk >= 3000 && ((cl * 100 >= lk * 30) || recTerms.some(k => lowT.includes(k))))) continue;
      }
      if (q) {
        const hay = `${r.title || ''} ${r.author || ''} ${r.keyword || ''} ${cat} ${r.category || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      filtered.push({
        ...r,
        businessCategory: cat,
        replicationDifficulty: diff.level,
        replicationDifficultyLabel: diff.label,
        replicationDifficultyReason: diff.reason
      });
    }

    filtered.sort((a, b) => {
      if (sortParam === 'scraped') return String(b.updatedAt || b.publishDate || '').localeCompare(String(a.updatedAt || a.publishDate || '')) || (b.likes - a.likes);
      if (sortParam === 'recent') return String(b.publishDate || '').localeCompare(String(a.publishDate || '')) || (b.likes - a.likes);
      if (sortParam === 'saves') return (b.collects - a.collects) || (b.likes - a.likes);
      if (recommended) return ((b.collects * 2 + b.likes) - (a.collects * 2 + a.likes)) || String(b.publishDate || '').localeCompare(String(a.publishDate || ''));
      return (b.likes - a.likes) || String(b.publishDate || '').localeCompare(String(a.publishDate || ''));
    });

    const categories = [...catCount.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
    const total = filtered.length;
    const paged = filtered.slice(offset, offset + limit);
    await hydrateBenchmarkItemsGdrive(env, shardIds, paged);
    return response({
      ok: true,
      total,
      rawTotal: rawAll.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      excludeDrama,
      relevantOnly,
      dramaExcludedCount,
      offTopicExcludedCount,
      categories,
      stats: { total: rawAll.length, executableTotal: all.length, douyin, xiaohongshu, tenK, difficultyStats },
      items: paged
    });
  }

  if (route === '/creators' && request.method === 'GET') {
    const excludeDrama = url.searchParams.get('excludeDrama') !== '0';
    const relevantOnly = url.searchParams.get('relevantOnly') !== '0';
    const { items: rawAll, shardIds } = await loadMergedBenchmarksGdrive(env);
    const afterDrama = excludeDrama ? rawAll.filter(r => !isDramaBenchmarkRow(r)) : rawAll;
    const all = relevantOnly ? afterDrama.filter(r => !isOffTopicOrLiveActionRow(r)) : afterDrama;
    const limit = Math.max(1, Math.min(500, Number(url.searchParams.get('limit') || 120) || 120));
    const q = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 80);
    const platform = (url.searchParams.get('platform') || '').trim().slice(0, 30);
    const category = (url.searchParams.get('category') || '').trim().slice(0, 40);
    const minLikes = Math.max(0, Number(url.searchParams.get('minLikes') || 0) || 0);
    const sortParam = url.searchParams.get('sort') || 'likes';
    const byCreator = new Map();
    const catCount = new Map();
    for (const r of all) {
      if (!r.author) continue;
      const cat = r.category || 'AI博主';
      catCount.set(cat, (catCount.get(cat) || 0) + 1);
      if (platform && r.platform !== platform) continue;
      const key = `${r.platform}::${r.author}`;
      let c = byCreator.get(key);
      if (!c) {
        c = {
          platform: r.platform, author: r.author, authorId: r.authorId || '',
          postCount: 0, totalLikes: 0, maxLikes: -1, category: cat,
          categories: [], _catSet: new Set(), latestDate: '', latestScrapedAt: '',
          sampleId: '', sampleTitle: '', sampleUrl: '', sampleCover: '', _sampleShard: -1, topVideos: []
        };
        byCreator.set(key, c);
      }
      c.postCount++;
      const likes = Number(r.likes || 0);
      c.totalLikes += likes;
      c._catSet.add(cat);
      if (r.authorId && !c.authorId) c.authorId = r.authorId;
      const scrapedAt = String(r.updatedAt || r.publishDate || '');
      if (String(r.publishDate || '') > c.latestDate) c.latestDate = r.publishDate || '';
      if (scrapedAt > c.latestScrapedAt) c.latestScrapedAt = scrapedAt;
      c.topVideos.push({
        id: r.id, title: r.title, likes, collects: Number(r.collects || 0),
        publishDate: r.publishDate || '', updatedAt: r.updatedAt || '',
        category: cat, sourceUrl: r.sourceUrl || '', coverUrl: r.coverUrl || '',
        _shard: Number.isInteger(r._shard) ? r._shard : -1
      });
      if (likes > c.maxLikes) {
        c.maxLikes = likes;
        c.category = cat;
        c.sampleId = r.id;
        c.sampleTitle = r.title;
        c.sampleUrl = r.sourceUrl || '';
        c.sampleCover = r.coverUrl || '';
        c._sampleShard = Number.isInteger(r._shard) ? r._shard : -1;
      }
    }
    const filtered = [...byCreator.values()].map(c => {
      c.categories = [...c._catSet].slice(0, 4);
      delete c._catSet;
      c.topVideos.sort((a, b) => b.likes - a.likes);
      c.topVideos = c.topVideos.slice(0, 3);
      return c;
    }).filter(c => {
      if (category && !c.categories.includes(category) && c.category !== category) return false;
      if (minLikes > 0 && c.totalLikes < minLikes) return false;
      if (q && !`${c.author} ${c.category} ${c.categories.join(' ')} ${c.sampleTitle} ${c.topVideos.map(v => v.title).join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
    filtered.sort((a, b) => {
      if (sortParam === 'scraped') return String(b.latestScrapedAt || b.latestDate).localeCompare(String(a.latestScrapedAt || a.latestDate)) || (b.totalLikes - a.totalLikes);
      if (sortParam === 'posts') return (b.postCount - a.postCount) || (b.totalLikes - a.totalLikes);
      return (b.totalLikes - a.totalLikes) || (b.postCount - a.postCount);
    });
    const topCreators = filtered.slice(0, limit);
    const toHydrate = [];
    for (const c of topCreators) {
      for (const v of c.topVideos) toHydrate.push(v);
    }
    await hydrateBenchmarkItemsGdrive(env, shardIds, toHydrate);
    for (const c of topCreators) {
      const lead = c.topVideos.find(v => v.id === c.sampleId) || c.topVideos[0];
      if (lead) {
        if (!c.sampleCover && lead.coverUrl) c.sampleCover = lead.coverUrl;
        if (!c.sampleUrl && lead.sourceUrl) c.sampleUrl = lead.sourceUrl;
      }
      delete c._sampleShard;
    }
    const categories = [...catCount.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
    return response({ ok: true, total: filtered.length, rawTotal: rawAll.length, categories, items: topCreators });
  }

  const authError = mediaAuthorizeWrite(request, url);
  if (authError) return authError;

  if (route === '/batch' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const items = Array.isArray(body?.items) ? body.items.slice(0, 250) : [];
    if (!items.length) return response({ error: 'INVALID_ITEMS', message: 'items 不能为空' }, 400);
    const { items: all, overlay } = await loadMergedBenchmarksGdrive(env);
    const existingMap = new Map(all.map(x => [x.id, x]));
    let upserted = 0;
    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
    for (const raw of items) {
      const id = typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : '';
      const title = typeof raw?.title === 'string' ? raw.title.trim().slice(0, 220) : '';
      if (!id || !title) continue;
      const prev = existingMap.get(id);
      const next = {
        id,
        platform: typeof raw.platform === 'string' && raw.platform.trim() ? raw.platform.trim().slice(0, 24) : '抖音',
        author: typeof raw.author === 'string' ? raw.author.trim().slice(0, 100) : '',
        authorId: typeof raw.authorId === 'string' ? raw.authorId.trim().slice(0, 120) : '',
        title,
        sourceUrl: canvasSanitizeHttpUrl(raw.sourceUrl || raw.url),
        coverUrl: canvasSanitizeCoverUrl(raw.coverUrl || raw.cover),
        likes: Math.max(prev?.likes || 0, Math.round(Number(raw.likes || 0) || 0)),
        comments: Math.max(prev?.comments || 0, Math.round(Number(raw.comments || 0) || 0)),
        shares: Math.max(prev?.shares || 0, Math.round(Number(raw.shares || 0) || 0)),
        collects: Math.max(prev?.collects || 0, Math.round(Number(raw.collects || 0) || 0)),
        publishDate: (typeof raw.publishDate === 'string' && raw.publishDate.trim()) ? raw.publishDate.trim().slice(0, 20) : (prev?.publishDate || ''),
        category: typeof raw.category === 'string' && raw.category.trim() ? raw.category.trim().slice(0, 40) : 'AI博主',
        keyword: typeof raw.keyword === 'string' ? raw.keyword.trim().slice(0, 60) : '',
        updatedAt: nowIso
      };
      overlay.upserts[id] = next;
      existingMap.set(id, next);
      upserted++;
    }
    if (upserted) await kvWriteJson(env, 'benchmarks_overlay', overlay);
    return response({ ok: true, upserted, total: existingMap.size });
  }

  if (route === '/enqueue' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const ids = Array.isArray(body?.ids) ? body.ids.map(x => String(x || '').trim()).filter(Boolean).slice(0, 50) : [];
    if (!ids.length) return response({ error: 'INVALID_IDS', message: '请提供要送入待加工库的素材 ID' }, 400);
    const spec = resolveEnqueueFactoryTarget(body);
    const { targetFactory } = spec;
    const workDate = typeof body.workDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.workDate) ? body.workDate : mediaDeriveWorkDate('', '', null);

    const [{ items: allBm, shardIds }, { projects, overlay: canvasOverlay }, bgmDoc] = await Promise.all([
      loadMergedBenchmarksGdrive(env),
      loadMergedCanvasGdrive(env),
      gdriveLoadJson(env, 'bgm', 600000, null)
    ]);
    const bmMap = new Map(allBm.map(x => [x.id, x]));
    const matchedBm = ids.map(bmId => bmMap.get(bmId)).filter(Boolean);
    await hydrateBenchmarkItemsGdrive(env, shardIds, matchedBm);
    const existingByUrl = new Map();
    const existingById = new Map();
    let maxOrder = 0;
    for (const p of projects) {
      if (p.id) existingById.set(p.id, p);
      if (p.sourceUrl) {
        const nu = String(p.sourceUrl).split('?')[0].replace(/\/+$/, '');
        if (nu) existingByUrl.set(nu, p);
      }
      if (Number.isSafeInteger(p.queueOrder) && p.queueOrder > maxOrder) maxOrder = p.queueOrder;
    }

    let enqueued = 0, upgraded = 0, skipped = 0;
    const createdIds = [];
    const upgradedIds = [];
    const existingLocations = [];
    const mutatedCanvasUpserts = {};
    const nowIso = new Date().toISOString();
    for (const bmId of ids) {
      const bm = bmMap.get(bmId);
      if (!bm) { skipped++; continue; }
      const normUrl = String(bm.sourceUrl || '').split('?')[0].replace(/\/+$/, '');
      const fallbackPid = 'cp-bm-' + bm.id.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 60);
      const existing = (normUrl && existingByUrl.get(normUrl)) || existingById.get(fallbackPid) || null;
      if (existing) {
        const exIsBacklog = existing.queueStatus === 'queued' || existing.queueStatus === 'paused' || existing.stage === 'queued';
        if (exIsBacklog && (targetFactory === 'script' || targetFactory === 'video')) {
          const defaultBgm = existing.bgmTrack?.title ? existing.bgmTrack : pickDefaultBgmTrack(bgmDoc, `${existing.title || bm.title} ${bm.category || ''}`);
          const upgradedPayload = formatGdriveCanvasItem(buildUpgradedBenchmarkPayload(existing, bm, spec, defaultBgm, nowIso));
          mutatedCanvasUpserts[existing.id] = upgradedPayload;
          if (normUrl) existingByUrl.set(normUrl, upgradedPayload);
          existingById.set(existing.id, upgradedPayload);
          upgradedIds.push(existing.id);
          upgraded++;
          continue;
        }
        existingLocations.push({
          id: existing.id,
          title: existing.title || bm.title,
          location: describeProjectFactoryLocation(existing)
        });
        skipped++;
        continue;
      }
      const pid = fallbackPid || ('cp-' + crypto.randomUUID());
      maxOrder += 10;
      const title = (bm.author ? `@${bm.author} · ${bm.title}` : bm.title).slice(0, 160);
      const defaultBgm = pickDefaultBgmTrack(bgmDoc, `${title} ${bm.category || ''}`);
      const payload = formatGdriveCanvasItem(buildBenchmarkCanvasPayload(pid, bm, spec, maxOrder, workDate, defaultBgm, nowIso));
      mutatedCanvasUpserts[pid] = payload;
      if (normUrl) existingByUrl.set(normUrl, payload);
      existingById.set(pid, payload);
      createdIds.push(pid);
      enqueued++;
    }
    if (enqueued || upgraded) await writeCanvasOverlayMonotonic(env, mutatedCanvasUpserts);
    return response({ ok: true, enqueued, upgraded, skipped, createdIds, upgradedIds, existingLocations });
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

async function handleRunnerGdrive(request, env, url) {
  const route = url.pathname.slice('/api/runner'.length);
  if (route === '/status' && request.method === 'GET') {
    const [kvRunners, kvConfigs, { projects }] = await Promise.all([
      kvReadJson(env, 'runner_heartbeats', {}),
      kvReadJson(env, 'runner_configs', {}),
      loadMergedCanvasGdrive(env, { lightweight: true })
    ]);
    const { memHeartbeats } = resolveRunnerStateMaps(env);
    const combined = { ...(kvRunners || {}) };
    for (const [k, v] of memHeartbeats.entries()) {
      if (!combined[k] || Date.parse(v.lastSeenAt || '') >= Date.parse(combined[k].lastSeenAt || '')) {
        combined[k] = v;
      }
    }
    const cfgObj = kvConfigs && typeof kvConfigs === 'object' ? kvConfigs : {};
    for (const [rid, cfg] of Object.entries(cfgObj)) {
      if (!combined[rid]) {
        combined[rid] = {
          runnerId: rid,
          hostname: rid,
          displayName: cfg.displayName || rid,
          platform: 'macos',
          status: 'offline',
          maxConcurrency: cfg.maxConcurrency || 3,
          activeIds: [],
          activeCount: 0,
          capabilities: [],
          acceptedTypes: sanitizeAcceptedTypes(cfg.acceptedTypes),
          paused: Boolean(cfg.paused),
          lastLog: '',
          lastSeenAt: ''
        };
      }
    }
    const now = Date.now();
    const runners = Object.values(combined).map(r => {
      const seenMs = Date.parse(r.lastSeenAt || '');
      const ageSec = Number.isFinite(seenMs) ? Math.max(0, Math.round((now - seenMs) / 1000)) : 99999;
      const base = {
        ...r,
        online: ageSec <= 240,
        ageSec,
        status: ageSec <= 240 ? (r.status || 'online') : 'offline'
      };
      return mergeRunnerWithConfig(base, cfgObj[r.runnerId]);
    }).sort((a, b) => Number(b.online) - Number(a.online) || String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || ''))).slice(0, 12);
    const stats = computeRunnerClusterStats(runners, projects);
    return response({ ok: true, onlineCount: stats.cluster.onlineCount, runners, ...stats, serverTime: new Date().toISOString() });
  }

  const authError = mediaAuthorizeWrite(request, url);
  if (authError) return authError;

  if (route === '/tts' && request.method === 'POST') return handleRunnerTtsProxy(request, env);
  if (route === '/tts' && request.method === 'POST') return handleRunnerTtsProxy(request, env);
  if (route.startsWith('/drive/') && request.method === 'POST') return handleRunnerDriveProxy(request, env, route);

  if (route === '/config' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const runnerId = typeof body?.runnerId === 'string' && body.runnerId.trim() ? body.runnerId.trim().slice(0, 80) : '';
    if (!runnerId) return response({ error: 'INVALID_RUNNER', message: '缺少 runnerId' }, 400);
    const existingConfigs = { ...((await kvReadJson(env, 'runner_configs', {})) || {}) };
    const prevCfg = existingConfigs[runnerId] || {};
    const nextCfg = sanitizeRunnerConfig({
      runnerId,
      displayName: body.displayName !== undefined ? body.displayName : prevCfg.displayName,
      maxConcurrency: body.maxConcurrency !== undefined ? body.maxConcurrency : prevCfg.maxConcurrency,
      acceptedTypes: body.acceptedTypes !== undefined ? body.acceptedTypes : prevCfg.acceptedTypes,
      paused: body.paused !== undefined ? body.paused : prevCfg.paused,
      updatedAt: new Date().toISOString()
    }, runnerId);
    existingConfigs[runnerId] = nextCfg;
    await kvWriteJson(env, 'runner_configs', existingConfigs);
    const { memHeartbeats } = resolveRunnerStateMaps(env);
    const mem = memHeartbeats.get(runnerId);
    if (mem) {
      memHeartbeats.set(runnerId, {
        ...mem,
        displayName: nextCfg.displayName || mem.displayName,
        maxConcurrency: nextCfg.maxConcurrency,
        acceptedTypes: nextCfg.acceptedTypes,
        paused: nextCfg.paused
      });
    }
    return response({ ok: true, config: nextCfg });
  }

  if (route === '/heartbeat' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const runnerId = typeof body?.runnerId === 'string' && body.runnerId.trim() ? body.runnerId.trim().slice(0, 80) : '';
    if (!runnerId) return response({ error: 'INVALID_RUNNER', message: '缺少 runnerId' }, 400);
    const activeIds = Array.isArray(body.activeIds) ? body.activeIds.slice(0, 20).map(String) : [];
    const existingConfigs = await kvReadJson(env, 'runner_configs', {});
    let projects = [];
    let overlay = null;
    if (activeIds.length > 0) {
      ({ projects, overlay } = await loadMergedCanvasGdrive(env, { lightweight: true }));
    }
    const cloudCfg = existingConfigs?.[runnerId] || null;
    const hostname = typeof body.hostname === 'string' ? body.hostname.trim().slice(0, 80) : runnerId;
    const displayName = (cloudCfg?.displayName) || (typeof body.displayName === 'string' ? body.displayName.trim().slice(0, 60) : '') || hostname;
    const paused = cloudCfg ? Boolean(cloudCfg.paused) : Boolean(body.paused);
    const maxConcurrency = cloudCfg ? Number(cloudCfg.maxConcurrency || 3) : Math.max(1, Math.min(8, Number(body.maxConcurrency || 3) || 3));
    const acceptedTypes = cloudCfg ? sanitizeAcceptedTypes(cloudCfg.acceptedTypes) : sanitizeAcceptedTypes(body.acceptedTypes);
    const nowIso = new Date().toISOString();
    const entry = {
      runnerId,
      hostname,
      displayName,
      platform: typeof body.platform === 'string' ? body.platform.trim().slice(0, 32) : 'macos',
      status: paused ? 'paused' : (typeof body.status === 'string' ? body.status.trim().slice(0, 24) : 'online'),
      maxConcurrency,
      activeIds,
      activeCount: activeIds.length,
      capabilities: Array.isArray(body.capabilities) ? body.capabilities.slice(0, 20).map(String) : [],
      acceptedTypes,
      paused,
      sysMetrics: body.sysMetrics && typeof body.sysMetrics === 'object' ? body.sysMetrics : null,
      workspaceRoot: typeof body.workspaceRoot === 'string' ? body.workspaceRoot.trim().slice(0, 200) : '',
      runnerVersion: typeof body.runnerVersion === 'string' ? body.runnerVersion.trim().slice(0, 40) : '',
      lastLog: typeof body.lastLog === 'string' ? body.lastLog.slice(0, 300) : '',
      lastSeenAt: nowIso
    };
    const { memHeartbeats, lastPersistById } = resolveRunnerStateMaps(env);
    memHeartbeats.set(runnerId, entry);

    const revokedIds = [];
    const revokedDetails = {};
    const nowMs = Date.now();
    const nextLeaseIso = new Date(nowMs + 360 * 1000).toISOString();
    const hbUpserts = {};
    let leaseRenewed = false;
    if (activeIds.length > 0) {
      const projById = new Map(projects.map(x => [x.id, x]));
      for (const aid of activeIds) {
        const p = projById.get(aid);
        if (!p) {
          revokedIds.push(aid);
          revokedDetails[aid] = classifyHeartbeatRevokeReason(null, runnerId);
          continue;
        }
        const leaseAct = evaluateHeartbeatLeaseAction(p, runnerId, nowMs);
        if (leaseAct.action === 'revoke') {
          revokedIds.push(aid);
          revokedDetails[aid] = classifyHeartbeatRevokeReason(p, runnerId);
        } else if (leaseAct.action === 'stale_release') {
          const nextEpoch = Number(p.leaseEpoch || 0) + 1;
          const staleMinutes = Math.round(leaseAct.timeoutMs / 60000);
          const logMsg = `[看板自愈] 原认领(${runnerId}) ${leaseAct.hasConv ? '对话停滞' : '无对话孤儿'}占槽超 ${staleMinutes} 分钟，僵尸占槽超时自动释放 (epoch #${nextEpoch})`;
          const formattedBase = formatGdriveCanvasItem(p);
          const released = await stampDispatchEnvelope(
            {
              ...buildReleasedProjectUpdate(formattedBase, nextEpoch, logMsg, { keepTarget: true, runnerState: 'stale_released' }),
              updatedAt: nowIso
            },
            formattedBase
          );
          hbUpserts[aid] = released;
          leaseRenewed = true;
          await appendDispatchEventGdrive(env, {
            projectId: aid,
            eventType: 'RELEASED',
            runnerId,
            leaseEpoch: nextEpoch,
            stepKey: p.currentStep,
            envelopeSha256: released.envelopeSha256,
            payload: { reason: 'stale_released', hasConv: leaseAct.hasConv }
          });
          revokedIds.push(aid);
          revokedDetails[aid] = classifyHeartbeatRevokeReason(released, runnerId);
        } else {
          const expMs = Date.parse(p.leaseExpiresAt || '');
          if (leaseAct.stampClaimedAt || !Number.isFinite(expMs) || expMs < nowMs + 90_000) {
            hbUpserts[aid] = formatGdriveCanvasItem({
              ...p,
              leaseExpiresAt: nextLeaseIso,
              ...(leaseAct.stampClaimedAt ? { claimedAt: nowIso } : {}),
              updatedAt: nowIso
            });
            leaseRenewed = true;
          }
        }
      }
    }
    if (leaseRenewed) {
      await writeCanvasOverlayMonotonic(env, hbUpserts).catch(() => {});
    }

    // Throttle KV persistence per runnerId (60s) and merge all in-memory runner heartbeats to prevent cross-Mac overwrite
    let kvPersisted = false;
    const lastPersistMs = lastPersistById.get(runnerId) || 0;
    if (nowMs - lastPersistMs > 60000) {
      try {
        const prev = await kvReadJson(env, 'runner_heartbeats', {});
        const existing = { ...(prev && typeof prev === 'object' ? prev : {}) };
        for (const [rid, memEntry] of memHeartbeats.entries()) {
          if (!existing[rid] || Date.parse(memEntry.lastSeenAt || '') >= Date.parse(existing[rid].lastSeenAt || '')) {
            existing[rid] = memEntry;
          }
        }
        existing[runnerId] = entry;
        await kvWriteJson(env, 'runner_heartbeats', existing);
        lastPersistById.set(runnerId, nowMs);
        kvPersisted = true;
      } catch {
        // Never crash /heartbeat with 1101 if STATE_KV daily write quota or transient KV error occurs
        lastPersistById.set(runnerId, nowMs);
      }
    }
    return response({
      ok: true,
      runnerId,
      serverTime: nowIso,
      kvPersisted,
      serverConfig: { displayName, paused, maxConcurrency, acceptedTypes },
      revokedIds,
      revokedDetails
    });
  }

  if (route === '/claim' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const runnerId = typeof body?.runnerId === 'string' && body.runnerId.trim() ? body.runnerId.trim().slice(0, 80) : '';
    if (!runnerId) return response({ error: 'INVALID_RUNNER', message: '缺少 runnerId' }, 400);
    const hostLabel = typeof body?.displayName === 'string' && body.displayName.trim()
      ? body.displayName.trim().slice(0, 60)
      : (typeof body?.hostname === 'string' && body.hostname.trim() && body.hostname.trim() !== runnerId ? body.hostname.trim().slice(0, 80) : resolveDefaultRunnerAlias(runnerId, body?.hostname || runnerId));
    const convInfo = {
      claimedConvId: typeof body?.convId === 'string' ? body.convId : (typeof body?.claimedConvId === 'string' ? body.claimedConvId : ''),
      claimedConvTitle: typeof body?.convTitle === 'string' ? body.convTitle : (typeof body?.claimedConvTitle === 'string' ? body.claimedConvTitle : '')
    };
    const reclaim = Boolean(body?.reclaim);
    const maxSlots = Math.max(1, Math.min(5, Number(body.maxSlots || 1) || 1));
    const leaseSec = Math.max(60, Math.min(600, Number(body.leaseSec || 300) || 300));
    const [existingConfigs, existingHeartbeats, { projects, overlay }] = await Promise.all([
      kvReadJson(env, 'runner_configs', {}),
      kvReadJson(env, 'runner_heartbeats', {}),
      loadMergedCanvasGdrive(env, { lightweight: true })
    ]);
    const { memHeartbeats } = resolveRunnerStateMaps(env);
    const mergedHeartbeats = { ...(existingHeartbeats && typeof existingHeartbeats === 'object' ? existingHeartbeats : {}) };
    for (const [rid, memEntry] of memHeartbeats.entries()) {
      if (!mergedHeartbeats[rid] || Date.parse(memEntry.lastSeenAt || '') >= Date.parse(mergedHeartbeats[rid].lastSeenAt || '')) {
        mergedHeartbeats[rid] = memEntry;
      }
    }
    const cloudCfg = existingConfigs?.[runnerId] || null;
    const runnerCfg = {
      paused: cloudCfg ? Boolean(cloudCfg.paused) : Boolean(body.paused),
      acceptedTypes: cloudCfg ? sanitizeAcceptedTypes(cloudCfg.acceptedTypes) : sanitizeAcceptedTypes(body.acceptedTypes),
      maxConcurrency: cloudCfg ? Number(cloudCfg.maxConcurrency || 3) : Math.max(1, Math.min(8, Number(body.maxConcurrency || 3) || 3))
    };
    if (runnerCfg.paused) {
      return response({ ok: true, runnerId, claimed: [], dispatchEnvelopes: {}, reason: 'paused' });
    }

    const nowMs = Date.now();
    const activeOwned = projects.filter(p => p.queueStatus === 'processing' && p.claimedBy === runnerId && Date.parse(p.leaseExpiresAt || '') > nowMs).length;
    if (activeOwned >= runnerCfg.maxConcurrency) {
      return response({ ok: true, runnerId, claimed: [], dispatchEnvelopes: {}, reason: 'full' });
    }

    const leaseExpiresAt = new Date(nowMs + leaseSec * 1000).toISOString();
    const nowIso = new Date().toISOString();
    const claimUpserts = {};
    let dirty = false;

    const preparedProcessing = projects.filter(p => p.queueStatus === 'processing' && !p.needsApproval).map(p => {
      if (p.dispatchMode !== 'pinned' || !p.targetRunnerId || p.targetRunnerId === runnerId || p.targetRunnerId.startsWith('human:')) {
        return p;
      }
      const expMs = Date.parse(p.leaseExpiresAt || '');
      if (p.claimedBy && Number.isFinite(expMs) && expMs > nowMs) {
        return p;
      }
      const tCfg = existingConfigs?.[p.targetRunnerId] || null;
      const tHb = mergedHeartbeats[p.targetRunnerId] || null;
      if (!tCfg && !tHb) return p;
      const seenMs = Date.parse(tHb?.lastSeenAt || '');
      const offlineOver15m = !tHb || !Number.isFinite(seenMs) || (nowMs - seenMs) > 15 * 60 * 1000;
      const targetPaused = Boolean(tCfg?.paused || tHb?.paused);
      if (!targetPaused && !offlineOver15m) return p;
      const reasonText = targetPaused ? '已暂停' : '离线超15分钟';
      const unbound = formatGdriveCanvasItem({
        ...p,
        dispatchMode: 'auto',
        targetRunnerId: '',
        lastLog: `[看板自愈] 定向目标(${p.targetRunnerId})${reasonText}，自动解绑回归公池`,
        updatedAt: nowIso
      });
      claimUpserts[p.id] = unbound;
      dirty = true;
      return unbound;
    });

    const eligible = sortClaimCandidates(preparedProcessing, runnerId);
    const claimed = [];
    const dispatchEnvelopes = {};
    const remainingCap = Math.max(0, Math.min(maxSlots, runnerCfg.maxConcurrency - activeOwned));

    for (const p of eligible) {
      if (claimed.length >= remainingCap) break;
      const elig = evaluateRunnerClaimEligibility(p, runnerId, nowMs, reclaim, runnerCfg);
      if (!elig.ok) {
        if (elig.paidExpired && p.runnerState !== 'lease_expired_paid') {
          claimUpserts[p.id] = formatGdriveCanvasItem({
            ...p,
            runnerState: 'lease_expired_paid',
            lastLog: `[${p.claimedBy}] 付费步(${p.currentStep})租约已过期，等待人工确认后转交`,
            updatedAt: nowIso
          });
          dirty = true;
          await appendDispatchEventGdrive(env, {
            projectId: p.id, eventType: 'LEASE_EXPIRED', runnerId: p.claimedBy, leaseEpoch: p.leaseEpoch,
            stepKey: p.currentStep, envelopeSha256: p.envelopeSha256, payload: { paidProtected: true }
          });
        }
        continue;
      }
      const formattedP = formatGdriveCanvasItem(p);
      const updated = await stampDispatchEnvelope(buildClaimedProjectUpdate(formattedP, runnerId, hostLabel, leaseExpiresAt, nowIso, convInfo));
      claimUpserts[p.id] = updated;
      dirty = true;
      claimed.push(updated);
      dispatchEnvelopes[updated.id] = buildCanonicalDispatchEnvelope(updated);
      await appendDispatchEventGdrive(env, {
        projectId: updated.id, eventType: 'CLAIMED', runnerId, leaseEpoch: updated.leaseEpoch,
        stepKey: updated.currentStep, envelopeSha256: updated.envelopeSha256, payload: { hostLabel }
      });
    }
    if (dirty) await writeCanvasOverlayMonotonic(env, claimUpserts);
    return response({ ok: true, runnerId, claimed, dispatchEnvelopes });
  }

  if (route === '/report' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const { projects } = await loadMergedCanvasGdrive(env);
    const current = projects.find(p => p.id === id);
    if (!current) return response({ error: 'NOT_FOUND' }, 404);
    const access = validateRunnerReportAccess(current, body);
    if (!access.ok) return response(access.err, 409);
    const { reqRunnerId, mergedGates, directorApprovedAt } = access;

    const mergedManifest = body.artifactManifest !== undefined
      ? canvasMergeArtifactManifest(current.artifactManifest, body.artifactManifest)
      : current.artifactManifest;
    const mergedGraphicMeta = body.graphicMeta !== undefined
      ? canvasSanitizeGraphicMeta({ ...current.graphicMeta, ...body.graphicMeta })
      : current.graphicMeta;
    const mergedFeishuOrigin = body.feishuOrigin !== undefined
      ? canvasSanitizeFeishuOrigin({ ...(current.feishuOrigin || {}), ...(body.feishuOrigin || {}) })
      : (current.feishuOrigin || null);
    const nextStep = typeof body.currentStep === 'string' && CANVAS_STEPS.has(body.currentStep) ? body.currentStep : current.currentStep;
    const nextQueueStatus = typeof body.queueStatus === 'string' && CANVAS_QUEUE_STATUSES.has(body.queueStatus) ? body.queueStatus : current.queueStatus;
    const burnFlow = body.creditsDelta !== undefined && Number.isFinite(Number(body.creditsDelta)) && Number(body.creditsDelta) < 0
      ? Math.abs(Math.round(Number(body.creditsDelta)))
      : (Number(body.flowCreditsUsed || 0) > 0 ? Math.round(Number(body.flowCreditsUsed)) : 0);
    const addGemini = Number.isFinite(Number(body.geminiCalls)) && Number(body.geminiCalls) > 0 ? Math.round(Number(body.geminiCalls)) : 0;
    const prevUsage = current.usageMetrics || {};
    const nextUsageMetrics = (burnFlow > 0 || addGemini > 0)
      ? canvasSanitizeUsage({
          ...prevUsage,
          flowCredits: Math.round(Number(prevUsage.flowCredits || 0)) + burnFlow,
          geminiCalls: Math.round(Number(prevUsage.geminiCalls || 0)) + addGemini,
          creditsConfirmed: true,
          creditsNote: typeof body.creditsDetail === 'string' && body.creditsDetail.trim()
            ? body.creditsDetail.trim().slice(0, 160)
            : (prevUsage.creditsNote || 'Google One 实耗已确认')
        })
      : prevUsage;
    const nextLinkedVideoId = [
      body.linkedVideoId,
      body.videoId,
      body.artifactManifest?.linkedVideoId,
      mergedManifest?.linkedVideoId,
      current.linkedVideoId
    ].find(v => typeof v === 'string' && MEDIA_ID_RE.test(v.trim()))?.trim() || '';
    const formatted = formatGdriveCanvasItem({
      ...current,
      dispatchMode: body.dispatchMode !== undefined ? canvasNormalizeDispatchMode(body.dispatchMode) : current.dispatchMode,
      targetRunnerId: typeof body.targetRunnerId === 'string' ? body.targetRunnerId.trim().slice(0, 80) : current.targetRunnerId,
      stage: typeof body.stage === 'string' && CANVAS_STAGES.has(body.stage) ? body.stage : current.stage,
      status: typeof body.status === 'string' && body.status.trim() ? body.status.trim().slice(0, 40) : current.status,
      linkedVideoId: nextLinkedVideoId,
      queueStatus: nextQueueStatus,
      currentStep: nextStep,
      stepNote: typeof body.stepNote === 'string' ? body.stepNote.slice(0, 240) : current.stepNote,
      claimedBy: typeof body.claimedBy === 'string' ? body.claimedBy.slice(0, 80) : current.claimedBy,
      claimedAlias: body.claimedBy === ''
        ? ''
        : (typeof body.claimedAlias === 'string' ? body.claimedAlias.slice(0, 80) : (reqRunnerId ? resolveDefaultRunnerAlias(reqRunnerId, reqRunnerId) : current.claimedAlias)),
      claimedConvId: typeof body.claimedConvId === 'string' ? body.claimedConvId.slice(0, 80) : (typeof body.convId === 'string' ? body.convId.slice(0, 80) : current.claimedConvId),
      claimedConvTitle: typeof body.claimedConvTitle === 'string' ? body.claimedConvTitle.slice(0, 120) : (typeof body.convTitle === 'string' ? body.convTitle.slice(0, 120) : current.claimedConvTitle),
      claimedAt: body.claimedBy === '' ? '' : (current.claimedAt || ''),
      leaseExpiresAt: typeof body.leaseExpiresAt === 'string' ? body.leaseExpiresAt.slice(0, 40) : current.leaseExpiresAt,
      runnerState: typeof body.runnerState === 'string' ? body.runnerState.slice(0, 32) : current.runnerState,
      claimedStep: body.claimedBy === '' ? '' : (typeof body.claimedStep === 'string' ? body.claimedStep.slice(0, 40) : current.claimedStep),
      lastLog: typeof body.lastLog === 'string' ? body.lastLog.slice(0, 400) : current.lastLog,
      needsApproval: body.needsApproval !== undefined ? Boolean(body.needsApproval) : current.needsApproval,
      gates: mergedGates,
      directorApprovedAt,
      embedHiCreator: body.embedHiCreator !== undefined ? canvasNormalizeEmbedHiCreator(body.embedHiCreator) : current.embedHiCreator,
      selectionBrief: body.selectionBrief !== undefined ? canvasSanitizeSelectionBrief(body.selectionBrief) : canvasSanitizeSelectionBrief(current.selectionBrief),
      scriptPlan: body.scriptPlan !== undefined ? canvasSanitizeScriptPlan(body.scriptPlan) : current.scriptPlan,
      usageMetrics: nextUsageMetrics,
      artifactManifest: mergedManifest,
      graphicMeta: mergedGraphicMeta,
      feishuOrigin: mergedFeishuOrigin,
      updatedAt: new Date().toISOString()
    });
    const updated = await stampDispatchEnvelope(formatted, current);
    await writeCanvasOverlayMonotonic(env, { [id]: updated });
    await appendDispatchEventGdrive(env, {
      projectId: id,
      eventType: nextStep === 'done' || nextQueueStatus === 'completed' ? 'COMPLETED' : (body.artifactManifest ? 'ARTIFACT_RECORDED' : 'STEP_COMPLETED'),
      runnerId: reqRunnerId || updated.claimedBy,
      leaseEpoch: updated.leaseEpoch,
      stepKey: nextStep,
      envelopeSha256: updated.envelopeSha256,
      payload: { runnerState: updated.runnerState, lastLog: updated.lastLog }
    });
    const credits = await recordRunnerCreditUsage(env, reqRunnerId || updated.claimedBy, id, {
      ...body,
      videoId: updated.linkedVideoId || body.videoId || '',
      videoTitle: updated.title,
      skipProjectSync: true
    });
    return response({ ok: true, project: updated, ...(credits ? { credits } : {}) });
  }

  if (route === '/takeover' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const { projects, overlay } = await loadMergedCanvasGdrive(env);
    const current = projects.find(p => p.id === id);
    if (!current) return response({ error: 'NOT_FOUND' }, 404);
    const expMs = Date.parse(current.leaseExpiresAt || '');
    const activeLease = Boolean(current.claimedBy && Number.isFinite(expMs) && expMs > Date.now());
    if (activeLease && isPaidStepForProject(current) && !body.forcePaid) {
      return response({ error: 'PAID_STEP_ACTIVE', code: 'PAID_STEP_ACTIVE', message: `任务正由 ${current.claimedBy} 执行付费步骤(${current.currentStep})且租约未过期，确认强行抢占请传 forcePaid=true` }, 409);
    }
    const targetRunnerId = typeof body.targetRunnerId === 'string' ? body.targetRunnerId.trim().slice(0, 80) : '';
    const dispatchMode = targetRunnerId ? 'pinned' : (body.dispatchMode === 'pinned' ? 'pinned' : 'auto');
    const nextEpoch = Number(current.leaseEpoch || 0) + 1;
    const prevOwner = current.claimedBy || '未认领';
    const updated = await stampDispatchEnvelope(formatGdriveCanvasItem({
      ...current,
      dispatchMode,
      targetRunnerId,
      claimedBy: '',
      claimedAlias: '',
      claimedConvId: '',
      claimedConvTitle: '',
      leaseExpiresAt: '',
      leaseEpoch: nextEpoch,
      runnerState: 'handoff_ready',
      claimedStep: '',
      lastLog: targetRunnerId
        ? `[看板调度] 已从 ${prevOwner} 转交至 ${targetRunnerId} (epoch #${nextEpoch})，保留全部历史工件`
        : `[看板调度] 已从 ${prevOwner} 释放至集群公池 (epoch #${nextEpoch})，保留全部历史工件`,
      updatedAt: new Date().toISOString()
    }), current);
    await writeCanvasOverlayMonotonic(env, { [id]: updated });
    await appendDispatchEventGdrive(env, {
      projectId: id, eventType: 'TAKEN_OVER', runnerId: targetRunnerId || '', leaseEpoch: nextEpoch,
      stepKey: current.currentStep, envelopeSha256: updated.envelopeSha256, payload: { from: prevOwner, to: targetRunnerId || 'auto_pool' }
    });
    return response({ ok: true, project: updated });
  }

  if (route === '/release' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const { projects } = await loadMergedCanvasGdrive(env);
    const current = projects.find(p => p.id === id);
    if (!current) return response({ error: 'NOT_FOUND' }, 404);
    const nextEpoch = Number(current.leaseEpoch || 0) + 1;
    const prevOwner = current.claimedBy || '';
    const keepTarget = Boolean(body?.keepTarget);
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 80) : '';
    const reasonNote = reason ? `（原因：${reason}）` : '';
    const logMsg = keepTarget
      ? `[看板调度] 已释放原租约 (${prevOwner || '空闲'}) 并保留定向目标 ${current.targetRunnerId || 'auto'}${reasonNote} (epoch #${nextEpoch})`
      : `[看板调度] 已释放原租约 (${prevOwner || '空闲'}) 回公池等待任意在线 Mac 接单${reasonNote} (epoch #${nextEpoch})`;
    const updated = await stampDispatchEnvelope(
      formatGdriveCanvasItem({
        ...buildReleasedProjectUpdate(current, nextEpoch, logMsg, { keepTarget, runnerState: keepTarget ? 'handoff_ready' : 'released' }),
        updatedAt: new Date().toISOString()
      }),
      current
    );
    await writeCanvasOverlayMonotonic(env, { [id]: updated });
    await appendDispatchEventGdrive(env, {
      projectId: id, eventType: 'RELEASED', runnerId: prevOwner, leaseEpoch: nextEpoch,
      stepKey: current.currentStep, envelopeSha256: updated.envelopeSha256, payload: { prevOwner, keepTarget, reason }
    });
    return response({ ok: true, project: updated });
  }

  if (route === '/board-claim' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const { projects } = await loadMergedCanvasGdrive(env);
    const current = projects.find(p => p.id === id);
    if (!current) return response({ error: 'NOT_FOUND' }, 404);
    const claimRes = buildBoardClaimFields(current, body);
    if (!claimRes.ok) return response(claimRes.err, 409);
    const updated = await stampDispatchEnvelope(formatGdriveCanvasItem(claimRes.fields), current);
    await writeCanvasOverlayMonotonic(env, { [id]: updated });
    await appendDispatchEventGdrive(env, {
      projectId: id, eventType: 'CLAIMED', runnerId: claimRes.claimantId, leaseEpoch: claimRes.nextEpoch,
      stepKey: updated.currentStep, envelopeSha256: updated.envelopeSha256, payload: { boardClaim: true, hostLabel: claimRes.claimantAlias }
    });
    return response({ ok: true, project: updated });
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

async function handleWorkspaceKv(request, env, workspace) {
  const key = 'ws:' + workspace;
  const current = await kvReadJson(env, key, null);
  if (request.method === 'GET') {
    return response(current ? { revision: current.revision, ...empty(), ...current.state } : { revision: 0, ...empty() });
  }
  if (request.method !== 'POST') return response({ error: 'METHOD_NOT_ALLOWED' }, 405);
  if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return response({ error: 'INVALID_CONTENT_TYPE' }, 415);
  const text = await request.text();
  if (text.length > 2000000) return response({ error: 'PAYLOAD_TOO_LARGE' }, 413);
  let payload;
  try { payload = JSON.parse(text); } catch { return response({ error: 'INVALID_JSON' }, 400); }
  const fields = ['accounts', 'drafts', 'jobs', 'resources', 'notes', 'projects', 'projectItems', 'handoffs', 'referencePosts'];
  if (!Number.isSafeInteger(payload?.revision) || payload.revision < 0 || !payload.state || fields.some(k => !Array.isArray(payload.state[k]) || payload.state[k].length > 5000)) {
    return response({ error: 'INVALID_WORKSPACE', message: '工作区数据格式错误' }, 400);
  }
  const curRev = current ? current.revision : 0;
  if (payload.revision !== curRev) {
    return response({ error: 'REVISION_CONFLICT', message: '数据已在其他页面变更，请先导出备份再刷新' }, 409);
  }
  const nextRev = curRev + 1;
  const state = Object.fromEntries(fields.map(k => [k, payload.state[k]]));
  await kvWriteJson(env, key, { revision: nextRev, state, updatedAt: new Date().toISOString() });
  return response({ revision: nextRev });
}

const DEFAULT_SYSTEM_LOGS = [
  {
    id: 'log-20261211-01',
    ts: '2026-12-11T00:40:00+08:00',
    category: '架构与UI升级',
    title: 'v2026.12.11.01 · 官网/控制台/运营后台/内部中台四端域分离 + 账单页重构',
    detail: '1) suishouji.wang/ 回归对外产品官网，app.suishouji.wang 承载纯客户控制台（零管理员代码），admin.suishouji.wang 独立承载服务端强鉴权运营后台，work.suishouji.wang 专注内部生产中台；2) Session Cookie 升级 .suishouji.wang 跨子域单点登录；3) 客户控制台全面升级单色线性 SVG 图标与三栏分段账单页（隐藏底层 env 提示，补齐月度阶梯进度条）。'
  },
  {
    id: 'log-20261210-22',
    ts: '2026-12-11T00:15:00+08:00',
    category: 'MCP闭环',
    title: 'v2026.12.10.22 · 管理员全权限免扣费 + /app 成片播放器 + 商业 MCP 一键出片交付闭环',
    detail: '1) admin 角色调用 /mcp/video 与 Playground 免每日 200 次限制且 0 扣费；2) 新增 /api/admin/bootstrap-owner 与 /api/commercial/jobs/:id/deliver 将本机 60FPS 一键视频工厂成片（Cloudflare 流直链 + Google Drive + QA评分）实时回传任务中心与 MCP video_job_status；3) /app 任务详情弹窗内置原生 HTML5 视频播放器支持直接审片播放。'
  },
  {
    id: 'log-20261210-21',
    ts: '2026-12-10T23:45:00+08:00',
    category: '架构升级',
    title: 'v2026.12.10.21 · 对外品牌升级「视频生成引擎」+ 内外入口隔离 + 76合2静态打包 + 画布接口瘦身93%',
    detail: '1) 对外站全面更名「视频生成引擎 / Video Generation Engine」，商业控制台仅管理员登录时展示内部工作台入口；2) work.suishouji.wang 76 个散落 JS/CSS 合并为 app-bundle.css + app-bundle.js（零重复 BUNDLE_SLICES 兼容单文件路由）；3) /api/canvas/projects?summary=1 首屏列表瘦身与单条按需详情接口落地；4) 移除 iframe 静态 autofocus 消除控制台报错并补齐 EN 全量双语卡片。'
  },
  {
    id: 'log-20261210-20',
    ts: '2026-12-10T23:10:00+08:00',
    category: '性能优化',
    title: 'v2026.12.10.20 · 全站边缘缓存 + ETag/304 + SSR 预注入 + 零 D1 快速通道极速优化',
    detail: '1) serveAsset 分级启用 Cache-Control (JS/CSS 300s、公开页 60s、stale-while-revalidate) 与版本级 ETag/304，叠加 Cloudflare caches.default 边缘 PoP 缓存；2) /pricing、/product、/app 服务端 SSR 预注入 window.__SSJ_CATALOG__ 且 /app 内联 CSS，消除首屏串行瀑布；3) /api/auth/me 与未登录商业接口跳过 D1 DDL 零查询快返，登录后 /api/billing/overview 单次带回 keys/jobs/tickets；4) suishouji.wang/ 旧壳 HTML 边缘与实例缓存提速。'
  },
  {
    id: 'log-20261210-19',
    ts: '2026-12-10T22:55:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.19 · 独立站全套商业化打磨：产品落地页 (/product) + 任务中心 + 工单支持 + 免登录预览 + 双语',
    detail: '1) 新增独立对外产品落地页 /product 与 /home，升级 /pricing（消除双 $、千分位逗号、Pro 高亮、/app?buy= 直达、FAQ 与免登录 0 扣费试跑）；2) 商业控制台新增持久化「任务中心」(commercial_jobs + MCP video_job_status)、「支持工单」(commercial_tickets)、MCP 一键连通测试与「上线就绪体检」；3) 绑定 EVERYINFRA_API_KEY 并支持 Gemini 真实生稿与中/EN 双语切换。'
  },
  {
    id: 'log-20261210-18',
    ts: '2026-12-10T22:35:00+08:00',
    category: '故障修复',
    title: 'v2026.12.10.18 · 修复主站 /app* 路由拦截 /app.js 白屏卡死，增补根站资产回源兜底与启动自愈',
    detail: '1) 修复 Cloudflare Zone 路由冲突与 /portfolio 跳转；2) Worker 对未内置的 suishouji.wang 根站静态资源自动回源代理 suishouji.duibiao-ads.workers.dev 防 404；3) workspace-shell.js 新增 2.5s 启动自愈防止 #boot 绿条无限加载；4) deploy-online.mjs 增补 /app.js、/app 与 /api/commercial/health 发布后巡检。'
  },
  {
    id: 'log-20261210-17',
    ts: '2026-12-10T22:10:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.17 · 双平台内容中心双向同步 + 前端 x-workspace-id 写入守卫 + GDrive DB 快速同步',
    detail: '1) 新增 dual-sync-targets.mjs 打通内容中台与数据看板内容中心双备份双向同步；2) 修复前端 app.js、knowledge.js、publish-schedule.js、sample-review.js、video-canvas.js、video-preview.js 等写操作 x-workspace-id 传递；3) 同步 GDrive DB (105 视频 / 72 任务) 并新增 dual-sync.test.mjs 回归测试。'
  },
  {
    id: 'log-20261210-16',
    ts: '2026-12-10T20:00:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.16 · 上下文 BGM 与鼓点画布动效升级 + 可选 hiCreator 原文 1:1 模式 + 简化 3 步流程与状态恢复',
    detail: '1) 升级 make_video.mjs 与 scene_engine.html 上下文 BGM 自动选曲与鼓点触发画布动效；2) 新增可选 hiCreator 原文 1:1 复刻模式；3) 简化加工中心 3 步流程并强化刷新后状态恢复。'
  },
  {
    id: 'log-20261210-15',
    ts: '2026-12-10T19:00:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.15 · 上线商业控制台 (/app)、账号登录 (/login)、Stripe 税票收银台与商业视频 MCP (/mcp/video)',
    detail: '1) 上线 EveryInfra 风格浅色商业控制台 (/app) 与独立登录注册页 (/login)，注册即送 \$1.00 体验金并自动签发 sk_ssj_... 密钥；2) 接入 Stripe Checkout + 自动发票 PDF + Stripe Tax + Customer Portal + HMAC 验签 Webhook，支持 9/8/7 折月度阶梯与 Pro 月卡；3) 新增商业计量 MCP (/mcp/video)、在线 Playground、公开定价/文档/合规/状态页与管理员运营后台。'
  },
  {
    id: 'log-20261210-14',
    ts: '2026-12-10T18:30:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.14 · 上线电脑交接 MCP（/mcp/handoff）与 3 视频并发排队同步',
    detail: '1) 新增「电脑交接 MCP（computer-handoff）」Streamable HTTP (/mcp/handoff) 与零依赖单文件 stdio (/computer-handoff-mcp.mjs)，完整封装全部脱敏 Harness 规范与夜间跨机接手 SOP；2) 更新飞书巡检门卫与多机共识：同时并发上限严格锁死 3 个视频，超 3 自动回复「排队中」并完 1 补 1；3) 在 /connect 页接入一键复制 MCP 配置与公司飞书交接文档直链。'
  },
  {
    id: 'log-20261210-13',
    ts: '2026-12-10T17:50:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.13 · 移除看板无回读意义的账单/积分监控入口，改由每日 21:00 飞书汇报大概花费',
    detail: '1) 移除顶栏 Google One 积分监控胶囊、单视频积分记实耗弹窗、内容预览积分实耗栏与 API 接口页 /api/credits/live 展示卡（替换为「每日花费简报 · 每日 21:00」），保留右上角 1/2/3 号机状态条与后端接口兼容；2) 每日 21:00 复盘自动化脚本升级为自动计算并私聊飞书汇报当日大概花费估算。'
  },
  {
    id: 'log-20261210-12',
    ts: '2026-12-10T16:50:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.12 · 全量 47,002 条爆款分片上云 + 11 赛道防误杀 + main 多机协作流水线',
    detail: '1) sync-gdrive-db 接入全量 47,002 条素材（compact-v2 轻量索引 + 8 个元数据分片），消除 28,000 截断与 Worker 内存超限；2) 修复去短剧《...》误杀与强相关漏杀（覆盖猫猫狗狗对话/AI绘本/AI音乐/AI商拍/海外达人建联等 11 大赛道），总览新增「全库总归档 47,002 / 强相关可执行」双口径切换；3) 统一 main 主干与多机自动测试部署工作流。'
  },
  {
    id: 'log-20261210-11',
    ts: '2026-12-10T15:55:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.11 · 待加工库1-20排期窗口+剧本加工厂5并发+可编辑多宫格提示词图画布',
    detail: '1) 待加工库接入 1-20 排期窗口与 #21+ 递进补位；2) 剧本加工厂新增独立 5 并发上限与顺位补齐调度；3) 剧本加工厂与视频画布联动升级为可编辑 9/15 宫格提示词图画布。'
  },
  {
    id: 'log-20261210-10',
    ts: '2026-12-10T15:20:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.10 · 全链路巡检修复(D1按行overlay消1102+防双开+linkedVideoId+CAS+退回返工+Drive兜底)与公开仓库清理',
    detail: '1) 新增 D1 canvas_overlay_rows 按行增量存储，彻底消除 2.9MB 整包序列化引起的 Worker Error 1102；2) 修复心跳中断后同机 executing/running 重抢与本地并发拦截，拉起对话后实时回写 ACTIVE_TASKS.json；3) 修复 /api/runner/report 顶层 linkedVideoId 持久化并打通「样片审核退回修改 → 自动重入 1.3 队列」；4) media_overlay 升级 D1 CAS 乐观锁防并发覆盖，离线/暂停节点 pinned 任务超 15 分钟自动解绑；5) 补全 waitingReview 与离线 pausedCount 统计口径，upload-preview-gdrive 强化权限校验与批量代理支持，upload-drive 分片断点查偏续传，gdrive-stream 增补 OAuth 回源兜底。'
  },
  {
    id: 'log-20261210-09',
    ts: '2026-12-10T15:05:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.09 · 样片审核/成片待发布调转改名 + 待加工库排期3步流 + R-Roll防错校验与动态EQ',
    detail: '1) 样片审核与成片待发布菜单顺序调转并优化流转体验；2) 待加工库排期接入连贯 3 步流（剧本→9/15宫格分镜→视频制作）；3) 新增 R-Roll 音画防错校验；4) 开放女声口播测试与 make_video.mjs 动态 EQ 混音。'
  },
  {
    id: 'log-20261210-08',
    ts: '2026-12-10T13:26:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.08 · 细化 A-F+R Roll 10 轨工程拆解、逐秒 6 要素全显性输出与 make_video 鼓点对齐',
    detail: '1) 升级 A-F+R Roll 10 轨工程定义与逐秒时间轴 6 要素（画面组成/动作/动画/动效/音效/音频）全显性输出；2) ScriptLayersStudio 同步展示完整 6 要素细颗粒标签与视觉层级；3) make_video.mjs 接入鼓点节拍吸附与 SFX/BGM 节奏对齐。'
  },
  {
    id: 'log-20261210-07',
    ts: '2026-12-10T13:18:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.07 · 三机全量最新制片规则同步上线（样片审核自评分 + TTS/Drive 全链路兜底）',
    detail: '1) 同步升级线上 /skills/three-mac-cluster/SKILL.md (v2026.12.10.07)：固化「样片审核 → 排期发布」人工终审流程、make_video.mjs 一键成片与 5 维参考自评、D1 updated_at 乐观锁 CAS + 零陈旧缓存防 1102 协议与 .revoked 防误杀细则；2) 仓库收录 scripts/mac-runner/minimax_tts_cli.py 并接入 sync-peer-bundle.sh 一键同步 2/3 号机。'
  },
  {
    id: 'log-20261210-06',
    ts: '2026-12-10T13:10:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.06 · 根治 Error 1102 CPU 超限（D1 stamp 零陈旧解析缓存）+ 样片自带评分徽章',
    detail: '1) kvD1ReadOverlay 升级为 SELECT updated_at 校验型解析缓存，并叠加 loadMergedCanvasGdrive 引用级合并缓存，将 2.5MB canvas_overlay 高频重复 JSON.parse 开销降至接近 0ms（彻底消除 Cloudflare Worker 10ms CPU limit Error 1102）且保持严格零陈旧强一致；2) upload-preview-gdrive.mjs 在云端 Drive Proxy 返回 503/未配置时自动无缝回退本地 gdrive CLI 上传；3) 一键成片引擎 make_video.mjs 新增 5 维质量参考自评分（自评 XX/100），样片审核板块支持评分徽章与评分高→低排序。'
  },
  {
    id: 'log-20261210-05',
    ts: '2026-12-10T12:55:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.05 · 集群租约零误杀 CAS 自愈 + 「样片审核 / 排期发布」双板块 + 一键成片引擎',
    detail: '1) 彻底清除 _KV_CACHE_KEYS 中的 canvas_overlay/runner_configs 跨请求缓存，升级 writeCanvasOverlayMonotonic 为 D1 updated_at 乐观锁 CAS 重试，修复 /release 覆盖写与 waiting_credentials 重复抢单，heartbeat 新增 revokedDetails 防止已完成任务误写 .revoked；2) /api/runner/tts 新增 subtitleEnable/subtitleFile 精确句级时间轴透传；3) 侧栏数据看板新增「样片审核」（人工终审通过/退回修改/淘汰）与「排期发布」（仅审核通过成片可排期分发），取代机器盲审拦截；4) 配套一键端到端成片工具 make_video.mjs。'
  },
  {
    id: 'log-20261210-04',
    ts: '2026-12-10T12:45:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.04 · 受鉴权 Google Drive Resumable 上传代理 + 部署防覆盖基线校验',
    detail: '1) 新增 /api/runner/drive/status、/api/runner/drive/init-upload、/api/runner/drive/finalize 与 /api/runner/drive/list 四端受鉴权代理，由客户端直传大文件到 Google Resumable Upload Session（零 Worker 带宽/CPU）并自动设 anyone: reader 与直登内容预览；2) 提供 scripts/upload-drive.mjs 并升级 upload-preview-gdrive.mjs 与 mac-runner.mjs（强制 suishouji-runner/1.0 UA 规避 Cloudflare 1010 拦截）；3) deploy-online.mjs 新增部署前 git fetch 落后检查与线上版本防降级覆盖门禁。'
  },
  {
    id: 'log-20261210-03',
    ts: '2026-12-10T11:55:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.03 · 根治 KV 租约回滚 409 LEASE_LOST + 看板直领与回传交互闭环',
    detail: '1) kvWriteJson 切换为 D1 kv_overlay_store 强一致优先写入，新增 writeCanvasOverlayMonotonic 与 D1 CAS 校验，彻底消除 Cloudflare KV 边缘旧缓存回滚 leaseEpoch 导致的 409 LEASE_LOST；2) mac-runner.mjs 新增 .runner.lock.json 单实例 PID 锁防并发重抢；3) 服务端新增 /api/runner/board-claim 与 /api/runner/report(boardOverride) 能力，1.2 剧本加工厂与 1.3 视频加工厂任务卡直出「认领 / 回传」互动弹窗，支持成员直接在看板锁单、交接 Stage2 或回传 Drive 成片链接，替代飞书刷群领单。'
  },
  {
    id: 'log-20261210-02',
    ts: '2026-12-10T11:50:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.02 · 视频分身 3 号（Ruby 电脑）免 clone 单行接入 + 复制给 AI 一键排产',
    detail: '1) 网站新增托管 /runner/install.sh、/runner/mac-runner.mjs、/runner/com.suishouji.mac-runner.plist.template 与 /runner/slot3.md，支持 3 号机免 git clone 单行命令常驻后台（每 25s 持续收单落盘）；2) 顶栏 1/2/3 号机状态浮层、加工厂接入弹窗与 /connect 页面均上线「复制给 AI（推荐）」一键提示词，粘贴到 3 号机 Antigravity 即可一步捕获 ls-env.json 打通自动拉起新对话排产；3) 保持全站白绿浅色圆润卡片与弹窗风格。'
  },
  {
    id: 'log-20261210-01',
    ts: '2026-12-10T00:38:00+08:00',
    category: '版本发布',
    title: 'v2026.12.10.01 · 全站 11 页 UI 圆润极简重构与冗余按钮文字清零',
    detail: '1) 统一全站白绿浅色圆润卡片/胶囊/输入框系统（20px 卡片、999px 胶囊按钮、12px 输入框光晕），隐藏多余内嵌返回按钮并移除右上角「存储说明」；2) 待加工库/剧本加工厂/视频加工厂 3 机集群控台默认收起为单行状态条，删除与侧栏重复的跳转钮与装饰性标签，视频加工厂单卡默认折叠明细与 Skill 胶囊（按钮量瘦身超 70%）；3) 爆款素材榜合并平台筛选到顶部 KPI 卡并去重难度按钮；内容预览/手机操控/Skill 仓库/代码仓库/API 接口/系统日志/我的画像全量精简冗长说明并移除「原有 50 篇图文留存库」等失效块。'
  },
  {
    id: 'log-20261209-35',
    ts: '2026-12-09T23:59:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.35 · 右上角 Google One 积分消耗监控 + 1/2/3 号机状态常态化 + 单视频实耗确认',
    detail: '1) 右上角常态化展示「1号 / 2号 / 3号机」在线/暂停/运行槽位状态条与快速控台浮层（全站每 15s 自动刷新）；2) 右上角 Google One 胶囊直显本月已耗、今日实耗（自动累加今日活动扣分）与剩余额度，展开面板支持单条视频积分明细与单视频实时记账；3) 待加工库、剧本加工厂、视频加工厂与内容预览全链路支持单视频 Google One 实耗/预估积分确认与持久化；4) 删除无意义的通用单条预估胶囊（pc-cost-orb）、其他平台余额核账明细与跳转入口。'
  },
  {
    id: 'log-20261209-34',
    ts: '2026-12-09T23:56:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.34 · 增量合入 xhs-viral-cover-lab（85 张小红书爆款封面拆解 Skill + 看板「爆款封面样式库」）',
    detail: '1) 线上托管 /skills/xhs-viral-cover-lab/SKILL.md 与 /docs/xhs-viral-cover-lab.md（同步 2 号机交付的 85 张真实小红书爆款拆解样式库）；2) Skill 仓库新增第 4 个 Tab「爆款封面样式库」（cover-styles.js + 8 套样机卡片 + 3:4/9:16 安全区切换 + 6 大爆款钩子公式 + 一键复制 Prompt/CSS）；3) 完整保留 v2026.12.09.30–33 内容中台、Ruby 电脑、实时积分、A-F Roll 时间轴与鼓点卡点。'
  },
  {
    id: 'log-20261209-33',
    ts: '2026-12-09T23:35:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.33 · 3 号机改名 Ruby 电脑 + Gemini/Flow 实时积分系统 + 看板控台与对话体检重构',
    detail: '1) 3 号机全站称谓升级为「视频分身 3 号 · Ruby 电脑」（2 号机「公司 MBP」，1 号机「家里 Air」维持暂停）；2) 新增 /api/credits/live 实时积分校准/扣分记账 API（runner/report 自动联动），顶部 HUD 支持 25s 实时刷新、余额进度条与快捷校准/记账；3) 修复集群「总并发」误报，升级为「执行中 X/3 · 待领排队 Y」，新增「一键全部待领派给 2 号机」与「对话与派单健康体检条」；4) 修复历史对话误报 blocked 并完成 Skill 矩阵网格重构。'
  },
  {
    id: 'log-20261209-32',
    ts: '2026-12-09T23:05:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.32 · 剪映多轨 A-F Roll 逐秒时间轴 + 开源鼓点卡点对齐 + 开源视频 Skill 矩阵 + 素材库 4 级复刻难度分类',
    detail: '1) 剧本加工厂升级剪映工程级多轨拆解（A/B/C/D/E/F-Roll 6视觉轨 + VO/BGM贯穿 + SFX节点触发）与 1s 逐秒颗粒度时间轴表（支持行内编辑与导出逐秒多轨 CSV，1fps 接触表省 85% Token）；2) 集成 GitHub 开源 librosa + PySceneDetect 鼓点强拍卡点引擎（beat_rhythm_align.py）并嵌入 11 项开源视频 Skill 矩阵；3) 爆款素材库全量标定「简单复刻 / 常规复刻 / 难以复刻 / 极难复刻」四类难度并支持总览分布与工具栏直筛；4) 修复「03 剧本 进行」窄胶囊文字挤压与门户脚标版本号。'
  },
  {
    id: 'log-20261209-31',
    ts: '2026-12-09T22:35:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.31 · 修复待加工库/加工厂部分素材无封面问题（补齐 feishutaolu07.webp + 前后端兜底映射）',
    detail: '1) 补齐 assets/material-frames/feishutaolu07.webp 关键帧资产；2) 完善待加工库与加工厂前后端封面兜底映射、rednotecdn.com 代理白名单与 POST 防丢封面保护。'
  },
  {
    id: 'log-20261209-30',
    ts: '2026-12-09T22:30:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.30 · 合入产出内容强制嵌入 hiCreator 广告点与功能点全链路规则与质检',
    detail: '1) 将「产出内容必嵌 hiCreator 广告点与功能点（口播写为带空格的 Hi Creator 防吞音）」固化至三机共识文档、加工厂 6 板块模板、AI 生稿系统提示、mac-runner / upsert 脚本与质检门禁；2) 完整保留背景/动效双分离（T25）与待入库 embedHiCreator 显式开关（v28）。'
  },
  {
    id: 'log-20261209-29',
    ts: '2026-12-09T22:25:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.29 · 合入背景层/动效层双分离工程（T25）+ hiCreator 嵌入确认与一键查看完整剧本方案',
    detail: '1) T25 背景层与动效层彻底分离持久化（layerPrioritySpec / backgroundLayer / motionLayer），动效与背景轮播双 P0 优先级（≤3.5–4.5s 切换），新增 /api/materials/search-images 与前端 ScriptLayersStudio 增强文案关键词搜图与轮播自动填图，在剧本加工厂新增「对标画面理解与动效拆解」与「背景图核心工程与填充」两大板块（兼容 6+3 列 CSV 导出）；2) 保留 v2026.12.09.28 待入库 hiCreator 嵌入确认按钮、重构弹窗确认与一键查看完整剧本方案；3) 同步 PromptSkillLibrary（bigao-v3 / vertical-9x16-v3）内置 hiCreator 规范。'
  },
  {
    id: 'log-20261209-28',
    ts: '2026-12-09T22:20:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.28 · 待入库 hiCreator 嵌入确认按钮 + 重构前弹窗确认 + 剧本加工厂一键查看完整剧本方案',
    detail: '1) 爆款素材榜、我发给你的爆款、对标账号、手动新建与待加工库全面配备「嵌入/不嵌入 hiCreator」小开关按钮（embedHiCreator 状态全链路持久化）；2) 待加工库重构全部或单项放入剧本加工前弹出轻量确认弹窗，逐条确认是否嵌入 hiCreator 后再生成配套完整剧本方案；3) 剧本加工厂与各卡片上线「📖 查看剧本」一键弹窗，集中展示完整口播定稿、6板块分镜拆解、9:16 封面与双端发布文案/置顶评论，并支持 Markdown/Excel 导出与一键定稿入视频加工厂。'
  },
  {
    id: 'log-20261209-27',
    ts: '2026-12-09T22:04:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.27 · 恢复「待加工库」+ 纯化「剧本加工厂」与「视频加工厂」全链路闭环',
    detail: '1) 侧栏闭环恢复：爆款素材榜 → 待加工库 → 剧本加工厂 → 视频加工厂 → 内容预览；2) 待加工库专职原料暂存与分流（提供「▶ 放入剧本加工」与「🎬 放入视频加工」双入口）；3) 剧本加工厂独立成页（专职 01-03 每3s截帧+6板块 Excel 剧本工作台与定稿交接）；4) 视频加工厂与生产画布彻底移除剧本环节，专职 04 锁图→10 预览出片；5) /api/benchmarks/enqueue 支持目标工厂直达与待加工库原地升级闭环。'
  },
  {
    id: 'log-20261209-26',
    ts: '2026-12-09T22:02:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.26 · 修复内容预览制作时间 UTC+8 转换与 bigao-v6 零积分识别',
    detail: '修复内容预览制作时间 UTC+8 转换（兼容无时区/本地遗留时间）以及 notes 误判 bigao-v6 积分问题，完成回归测试与线上发布。'
  },
  {
    id: 'log-20261209-25',
    ts: '2026-12-09T21:58:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.25 · 精简内容预览卡片底部信息（标号标题 + 需求人 + 预估积分 + 制作时间）',
    detail: '合入内容预览卡片精简改造：卡片底部仅保留标号标题、需求人（仅 ruby/pp 外默认 xisha）、预估积分与制作时间，同步打通前后端及 Google Drive 上传/同步脚本。'
  },
  {
    id: 'log-20261209-24',
    ts: '2026-12-09T21:45:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.24 · 双加工厂常驻 3 机集群控制 + 飞书单口收发 + agentapi 自动拉起与 3 号机接入',
    detail: '1) 剧本加工厂与视频加工厂顶部全量常驻 3 机集群状态与一键暂停/恢复；2) 落地飞书单口收发（feishuOrigin）+ 线上统一抢单 + agentapi 自动拉起执行；3) 补齐视频分身 3 号（RUNNER_SLOT=3）一键接入。'
  },
  {
    id: 'log-20261209-23',
    ts: '2026-12-09T21:30:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.23 · 双工厂架构（剧本加工厂→视频加工厂）+ 6板块Excel剧本框架 + 内容预览标重点',
    detail: '1) 正式拆分为「1.2 剧本加工厂」（原待加工库）与「1.3 视频加工厂」（原加工中心）；2) 焊死 6 大板块 Excel 结构化剧本框架（画面比例与时间裁剪→每3s截图→画面文字描述→口播与嘴型→音乐→UI由上及下动效）、自适应切片规则（≤15s→3s、16-60s→5s、>60s→10s，硬上限≤15s）与整条连贯音轨直出模式，支持一键导出 Excel (.csv)；3) 内容预览上线「🔥 重点查看」标重点置顶与独立筛选。'
  },
  {
    id: 'log-20261209-22',
    ts: '2026-12-09T21:22:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.22 · 爆款素材榜全量升级 9:16 实图封面、防裁切与完整预览弹窗',
    detail: '合入爆款素材榜（我发给你的爆款/系统抓取爆款/对标账号库）9:16 竖屏封面适配、6 张飞书实拍封面帧资源、横图防裁切适配及与内容预览一致的完整预览弹窗。'
  },
  {
    id: 'log-20261209-21',
    ts: '2026-12-09T21:15:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.21 · 合入三台 Mac 并行集群、视频/图文双产线、网站三机共识 Skill 与全链路无损派发',
    detail: '1) 基于 v2026.12.09.20（内容中台更名、9:16 封面防裁切/上传门禁与 KV 写配额零成本根治）完整合入三机协同体系；2) 上线三台 Mac 集群调度、视频 10 步 + 小红书图文 6 步双产线、SHA-256 无损派发包、leaseEpoch 租约防脑裂、付费步保护与 dispatch_events 审计链；3) 网站托管三机唯一共识 Skill（/skills/three-mac-cluster/SKILL.md 与 /docs/three-mac-consensus.md）并配套 scripts/mac-runner 一键接入。'
  },
  {
    id: 'log-20261209-20',
    ts: '2026-12-09T20:52:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.20 · 工作台品牌统一更名为「内容中台」',
    detail: '将侧栏品牌、页面标题、iframe 标题与工作站入口文案统一由「个人助理」更名为「内容中台」，保持其余布局与功能不变并同步更新壳层及数据页单测。'
  },
  {
    id: 'log-20261209-19',
    ts: '2026-12-09T20:42:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.19 · 内容预览横图防裁切适配与 9:16 封面上传强制校验门禁',
    detail: '1) video-preview 前端对横图自动附加 .is-landscape 类以防 9:16 容器强裁切，无显式封面条目显示「待补封面」角标；2) upload-preview-gdrive.mjs 新增 9:16 竖版封面尺寸校验门禁（缺失或横图直接拦截，除非显式传 allowLandscapeCover）并同步完善单测。'
  },
  {
    id: 'log-20261209-18',
    ts: '2026-12-09T19:40:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.18 · 零成本根治 KV 写配额打满（D1 单行 overlay 降级 + 修复 runner 25s 重复认领）',
    detail: '1) kvWriteJson 在 KV 日写配额打满或写入异常时无缝降级写入 D1 单行 kv_overlay_store，并在读取时按最新时间戳融合 D1 与 KV 数据，避免数据回退或 500；2) 为 canvas project 增加 claimedStep 字段与 canRunnerClaimProject 校验，阻止同一 runner 在 25s tick 或租约过期后对同一环节重复认领与无效 KV 写入，仅在状态变化时上报 /api/runner/report。'
  },
  {
    id: 'log-20261209-17',
    ts: '2026-12-09T18:40:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.17 · 两段式编导定稿与生成出片看板节奏（01-03 → 交接断点 → 04-10）',
    detail: '1) 加工中心 10 步圆环升级为两段式编导定稿（01 入队→02 0积分拉片→03 脚本定稿）与生成出片（04 生图→10 预览定版），并在 03→04 间增加「编导完结｜1→2」显式交接闸门与指令复制；2) 新增 directorBriefPath、handoffJsonPath、stage1ConvId、stage2ConvId、directorApprovedAt 持久化字段与 21:00 每日复盘节奏标识；3) 保留 v2026.12.09.16 固定男声固化与自动 BGM 预置逻辑。'
  },
  {
    id: 'log-20261209-16',
    ts: '2026-12-09T18:35:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.16 · 固定男声固化、内容预览音色/音乐双选与加工自动配乐',
    detail: '1) 将 #64 实测认可的 male-qn-jingying-jingpin（精英青年音色-beta）正式固化为固定男声之一，同步写入音色库置顶快捷选择与全局偏好；2) 内容预览看板审片弹窗/上传弹窗全面优化音色选择（固定男声一键切换 + 327款音色库 + 指令写入）与音乐选择（2000首库曲风快筛 + 一键匹配 + 试听/清除 + 同步画布）；3) 待加工库入队、开跑及加工中心出片强制自动预置并合入 BGM（-28 LUFS 侧链闪避至 -14.8 LUFS）。'
  },
  {
    id: 'log-20261209-15',
    ts: '2026-12-09T17:45:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.15 · 加工中心卡住诊断修复、爆款榜尺寸重构、Skill榜单前置与代码仓流程图',
    detail: '1) 修复 /api/runner/heartbeat 在 STATE_KV 写限额/异常时抛 1101(HTTP 500) 的问题，并在加工中心卡片直显本机执行器认领与等待状态；2) 修复爆款素材榜工具栏按钮高度不一致、搜索框换行偏移及「匹配 X 条」拥挤裁切，压实总览区与卡片比例；3) Skill 仓库将「Skill 调用榜单」调至首位并设为默认页，移除「生财方法」Tab；4) 代码仓库新增「从我要求制作片子开始」图形化端到端流程图与四区存储全景图。'
  },
  {
    id: 'log-20261209-14',
    ts: '2026-12-09T13:35:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.14 · 加工中心 10 步长方形圆环闭环与身份规范固化',
    detail: '1) 加工中心全面重构为 10 步标准长方形圆环闭环（入队→0积分拉片→脚本→生图→Flow/60FPS→男声配音→2000首免费BGM→混剪-14.8LUFS→封面盲审≥88→预览定版），左侧支持盲审<88打回循环，环内嵌 10 步交互详情面板，默认强制走完全部节点；2) 飞书「视频制作分身」群统一前缀规范写回全局规则。'
  },
  {
    id: 'log-20261209-13',
    ts: '2026-12-09T13:05:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.13 · 全量需求闭环与 2000 首免费 BGM 库上线',
    detail: '1) 关掉右上角无用「对话」入口与全站 127.0.0.1 本机内存条；2) 爆款素材榜对齐数据看板样式、折叠筛选、过滤无关真人实拍并突出「海外达人/KOL建联」与「AI工具教程与实操」；3) 加工中心精简顶部并做细 6 步闭环 + Skill 追踪 + 2,000 首免费轻音乐/抖音风 BGM 库；4) 重构内容预览审片弹窗；5) 改名「Skill 仓库」接入 GitHub 实时有用 Skill 与调用榜单；6) 代码仓库写清看板运行方案，API 接口 UI 全面重塑。'
  },
  {
    id: 'log-20261209-11',
    ts: '2026-12-09T11:05:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.11 · 工作台全量重构上线',
    detail: '1) 纠偏 1.1 爆款素材榜与 1.2 待加工库位置并默认过滤不可做短剧/漫剧；2) 加工中心直显文生图/图生视频流程与昨晚至今优化；3) 移除「我的产品」「对话记录」；4) 技能库与代码仓库/API接口去假数据重构；5) 系统日志实时化 + 我的画像支持喜好清单与 Markdown (.md) 存储。'
  },
  {
    id: 'log-20261209-10',
    ts: '2026-12-09T06:10:00+08:00',
    category: '版本发布',
    title: 'v2026.12.09.10 · 三足鼎立黄金母版与 60FPS 产线升级',
    detail: '上线 16:9 暖白(92分)、16:9 暗黑(92-96分)、9:16 竖屏真口型(94分) 三大母版，AI 博主切换沉稳磁性男声 + 深色曜石科技视觉（停用数字人 PiP 与尖锐个人音色）。'
  },
  {
    id: 'log-20261209-07',
    ts: '2026-12-09T01:30:00+08:00',
    category: '系统架构',
    title: 'v2026.12.09.07 · Google Drive 20 TB + Cloudflare KV 零 D1 读迁移',
    detail: '全面迁移至 Google Drive 20 TB 主数据 + STATE_KV 增量层（d1Bytes=0），支持 /api/media/gdrive-stream 跨设备免登录秒播。'
  }
];

async function handleSystemCatalog(request, env) {
  if (request.method !== 'GET') return response({ error: 'METHOD_NOT_ALLOWED' }, 405);
  let videos = [];
  let projects = [];
  let benchmarks = [];
  if (useGdriveStore(env)) {
    const [vRes, cRes, bRes] = await Promise.all([
      loadMergedVideosGdrive(env),
      loadMergedCanvasGdrive(env),
      loadMergedBenchmarksGdrive(env)
    ]);
    videos = vRes.videos || [];
    projects = cRes.projects || [];
    benchmarks = bRes.items || [];
  } else if (env.DB) {
    try {
      await mediaSchema(env.DB);
      await canvasSchema(env.DB);
      await benchmarkSchema(env.DB);
      const [vRows, cRows, bCnt] = await Promise.all([
        env.DB.prepare('SELECT id, file_size_bytes FROM media_videos').all(),
        env.DB.prepare('SELECT id, payload_json FROM canvas_projects').all(),
        env.DB.prepare('SELECT COUNT(*) AS cnt FROM ai_benchmark_pool').first()
      ]);
      videos = (vRows.results || []).map(r => ({ id: r.id, videoSizeBytes: Number(r.file_size_bytes || 0) }));
      projects = (cRows.results || []).map(canvasFormatProject);
      benchmarks = new Array(Number(bCnt?.cnt || 0)).fill(null);
    } catch { /* fallback empty */ }
  }
  const executableBenchmarks = benchmarks[0]
    ? benchmarks.filter(r => !isDramaBenchmarkRow(r) && !isOffTopicOrLiveActionRow(r)).length
    : benchmarks.length;
  const bgmCount = Number(GDRIVE_DB?.counts?.bgm || 2000);
  const queuedCount = projects.filter(p => p.queueStatus === 'queued' || p.queueStatus === 'paused').length;
  const processingCount = projects.filter(p => p.queueStatus === 'processing' || p.queueStatus === 'waiting_review').length;
  const completedCount = projects.filter(p => p.queueStatus === 'completed').length;
  const videosBytes = videos.reduce((sum, v) => sum + Number(v.videoSizeBytes || 0), 0);

  return response({
    ok: true,
    checkedAt: new Date().toISOString(),
    version: 'v2026.12.10.22',
    storageBackend: useGdriveStore(env) ? 'Google Drive 20 TB + Cloudflare STATE_KV' : 'Cloudflare D1',
    counts: {
      videos: videos.length,
      videosBytes,
      canvasProjects: projects.length,
      queuedProjects: queuedCount,
      processingProjects: processingCount,
      completedProjects: completedCount,
      benchmarksTotal: benchmarks.length,
      benchmarksExecutable: executableBenchmarks,
      bgm: bgmCount
    },
    architectureBlueprint: {
      title: '个人助理看板 · 线上零数据库读架构与自动化运行方案',
      version: 'v2026.12.10.22',
      endToEndFlow: [
        {
          step: '01 · 爆款选片入库',
          actor: '飞书发帖 / 1.1 爆款素材榜「+ 放入待加工库 / 放入剧本加工」',
          storage: '飞书话题消息 + STATE_KV (v2db:canvas_overlay)',
          tone: 'feishu',
          detail: '在爆款素材榜挑选素材放入「待加工库」或直接送入「剧本加工厂」；重复点击时待加工库素材自动升级流转。'
        },
        {
          step: '02 · 待加工库分流与剧本定稿',
          actor: '1.2 待加工库 → 1.3 剧本加工厂（01-03 + 6板块 Excel 剧本表）',
          storage: '本机 patrol_board_state.json + STATE_KV',
          tone: 'kv',
          detail: '待加工库统一排期分流；剧本加工厂专职 0 积分每3s截帧拉片、人物限定与 6 板块 Excel 结构化剧本定稿。'
        },
        {
          step: '03 · 视频加工厂出片（04-10）',
          actor: '1.4 视频加工厂（04 Gemini锁图 → 05 Flow≤15s切片 → 06-09 整条音轨/BGM/盲审）',
          storage: '本机 ~/Desktop/视频生成/ & ~/Desktop/视频/runner-inbox/',
          tone: 'local',
          detail: '视频加工厂专注 04-10 生产出片，不再混杂剧本编辑；Gemini 锁图 + Flow ≤15s 切片 + 整条连贯音轨 + -14.8 LUFS 终混，盲审 <88 分打回重修。'
        },
        {
          step: '04 · 上传云端与索引',
          actor: 'upload-preview-gdrive.mjs 一键回传',
          storage: 'Google Drive 20TB (MP4/封面) + STATE_KV (v2db:media_overlay)',
          tone: 'drive',
          detail: '成片 MP4 与 9:16 封面上传至 Google Drive 20TB「suishouji-内容预览」目录，Worker 代码包绝不塞大视频。'
        },
        {
          step: '05 · 1.4 内容预览审片',
          actor: 'Cloudflare 边缘流 /api/media/gdrive-stream/<id>',
          storage: 'Google Drive 20TB (Range 206 流) + STATE_KV (审片意见)',
          tone: 'drive',
          detail: '任意设备免登录 206 秒开审片、打点改片（v1→v2→v3），未定版绝不污染飞书留存表。'
        },
        {
          step: '06 · 定版同步飞书',
          actor: 'lark-cli --as user 写入留存表',
          storage: '飞书《西沙预制笔记 · 总留存视频笔记》(Y8QTCK)',
          tone: 'feishu',
          detail: '你在工作台确认定版后，成片、封面、标题正文与三轮评论图回写飞书总留存表并原帖汇报。'
        }
      ],
      storageZones: [
        {
          id: 'zone-kv',
          badge: '热数据 & 增量状态',
          name: 'Cloudflare Worker + STATE_KV (d1Bytes = 0)',
          location: 'Cloudflare 全球边缘 · 绑定 STATE_KV',
          stores: ['加工中心 10 步任务增量 (v2db:canvas_overlay)', '内容预览成片索引 (v2db:media_overlay)', '爆款榜新增/编辑增量 (v2db:benchmarks_overlay)', 'Skill 调用统计 (v2db:skill_usage_stats)、我的画像、系统日志'],
          notStored: '不存 MP4 视频本体，彻底绕开 D1 免费行读上限'
        },
        {
          id: 'zone-drive',
          badge: '大文件 & 全量基线',
          name: 'Google Drive 20 TB 云端仓库',
          location: '目录 ID: 1ltcdd4og1PctipggHrzv5RxlTThfjbzi (anyone: reader)',
          stores: [`全部 ${videos.length} 条成片 MP4（${(videosBytes / 1048576).toFixed(1)} MB）与 9:16 封面图`, `全量 JSON 基线库：benchmarks (${benchmarks.length.toLocaleString('en-US')} 条)、bgm (${bgmCount} 首)、canvas、videos`],
          notStored: '不存本机运行日志与临时草稿；通过 /api/media/gdrive-stream 边缘代理免登录秒播'
        },
        {
          id: 'zone-local',
          badge: '源码 & 渲染工作区',
          name: '本机 Mac 硬盘 (NVMe)',
          location: '/Users/linzhihao/Desktop/codex/solo-content-workspace + ~/Desktop/视频生成',
          stores: ['工作台与 Worker 全部源码、单测与 deploy-online.mjs', '~/.gemini/config/skills/（herness 红线、video-1to1-iteration-engine、Remotion）', '成片备份 ~/Desktop/视频生成/<标题>.mp4 与认领单 ~/Desktop/视频/runner-inbox/'],
          notStored: '公网前端绝不请求 127.0.0.1（防浏览器本地网络弹窗）'
        },
        {
          id: 'zone-github-feishu',
          badge: '代码版本 & 业务归档',
          name: 'GitHub 仓库 + 飞书看板/留存表',
          location: 'GitHub lnzhihao/solo-content-workspace · 飞书 Y8QTCK',
          stores: ['GitHub：全部代码提交历史与分支（codex/ip-workbench-prototype）', '飞书群 oc_1b6969995615888e1d5d965c45af4774：需求发帖与汇报', '飞书总留存表 Y8QTCK：仅存放已审片定版的成品档案'],
          notStored: '未定版废片/中间改版绝不写入飞书留存表'
        }
      ],
      layers: [
        {
          id: 'edge-portal',
          name: '1. 访问入口与 Cloudflare Worker 边缘层',
          summary: 'suishouji.wang 壳层 + work.suishouji.wang 工作台统一由单文件 Worker (build/online-worker.mjs) 托管，全球边缘直连免本机服务。',
          specs: ['入口：https://suishouji.wang/ & https://work.suishouji.wang/', '构建发布：node scripts/deploy-online.mjs（3 秒 CLI 直发）', '零本地网络弹窗：公网严禁请求 127.0.0.1 / localhost']
        },
        {
          id: 'storage-gdrive-kv',
          name: '2. Google Drive 20 TB + STATE_KV 零 D1 存储方案',
          summary: '全量 JSON 主表与 MP4/封面托管在 Google Drive 20 TB，高频增量与日志/画像走 Cloudflare STATE_KV（d1Bytes = 0）。',
          specs: ['视频边播边缓：/api/media/gdrive-stream/<id>（Range 206 秒开）', '四大云端 JSON 库：videos / canvas / benchmarks / bgm(2000首)', '增量合并：KV overlay 合并回读，跨设备免登录一致']
        },
        {
          id: 'video-pipeline',
          name: '3. 四段闭环产线（待加工库 → 剧本加工厂 → 视频加工厂 → 内容预览）',
          summary: '爆款素材榜 → 待加工库（排期分流）→ 剧本加工厂（01-03 6板块Excel剧本）→ 视频加工厂（04-10 锁图切片与整条音轨直出）→ 内容预览定版入飞书。',
          specs: ['剧本加工厂：01 入厂 → 02 每3s截帧拉片 → 03 6板块Excel剧本表与定稿交接', '视频加工厂：04 Gemini锁图 → 05 Flow≤15s切片 → 06 整条连贯音轨 → 07 2000首BGM → 08 混剪-14.8LUFS → 09 封面盲审≥88 → 10 预览', 'BGM 硬规则：严禁程序合成杂乱音效，统一从 2000 首 CC 免费库选曲']
        },
        {
          id: 'compute-patrol',
          name: '4. 算力免费优先与飞书 30 分钟巡检闭环',
          summary: '优先用满 Google AI Ultra（Gemini + Flow 25,000 月积分 + Drive 20 TB），LibTV 严格 480p 首6折并先报价确认。',
          specs: ['积分透明：顶栏实时展示 Flow / Gemini 积分与单条视频生成前预估', '飞书协同：lark-cli --as user 双路巡检，原话题直复并回读确认', '多对话零冲突：conv_coordinator.py worktree 隔离先修 + 单锁集中直发']
        }
      ]
    },
    codeRepos: [
      {
        id: 'solo-content-workspace',
        name: 'solo-content-workspace（个人助理工作台）',
        branch: 'codex/ip-workbench-prototype',
        visibility: '核心线上源码',
        localPath: '/Users/linzhihao/Desktop/codex/solo-content-workspace',
        url: 'https://github.com/lnzhihao/solo-content-workspace',
        liveUrl: 'https://suishouji.wang/',
        deployCmd: 'node /Users/linzhihao/Desktop/codex/solo-content-workspace/scripts/deploy-online.mjs',
        description: 'Cloudflare Worker + 前端工作台源码，改完直接跑 deploy-online.mjs 一键部署线上。'
      },
      {
        id: 'herness-and-skills',
        name: 'herness & video-1to1-iteration-engine（规范与产线引擎）',
        branch: 'local-ssot',
        visibility: '本机核心 Skill 仓',
        localPath: '/Users/linzhihao/.gemini/config/skills',
        url: '',
        liveUrl: '',
        deployCmd: 'ls -la ~/.gemini/config/skills/herness ~/.gemini/config/skills/video-1to1-iteration-engine',
        description: '包含用户红线黑名单、60FPS 渲染引擎、演播室终混、ROI 质检与飞书协同脚本。'
      }
    ],
    contentStores: [
      {
        id: 'store-benchmarks',
        name: 'AI 爆款素材库（云端池）',
        kind: '1.1 爆款素材榜数据源',
        stats: `总收录 ${benchmarks.length.toLocaleString('en-US')} 条 · 过滤短剧后可复刻 ${executableBenchmarks.toLocaleString('en-US')} 条`,
        location: 'https://work.suishouji.wang/#data',
        endpoint: '/api/benchmarks'
      },
      {
        id: 'store-canvas',
        name: '剧本加工厂 & 视频加工厂流水线',
        kind: '1.2 / 1.3 队列与画布状态',
        stats: `排队待加工 ${queuedCount} 条 · 加工中 ${processingCount} 条 · 已出片 ${completedCount} 条`,
        location: 'https://work.suishouji.wang/#processing-center',
        endpoint: '/api/canvas/projects'
      },
      {
        id: 'store-gdrive',
        name: 'Google Drive 20 TB · 内容预览库',
        kind: '1.4 成片流与封面存储',
        stats: `线上托管 ${videos.length} 条成片 · 总体积 ${(videosBytes / 1048576).toFixed(1)} MB · D1 占 0 B`,
        location: 'https://drive.google.com/drive/folders/1ltcdd4og1PctipggHrzv5RxlTThfjbzi',
        endpoint: '/api/media/videos'
      },
      {
        id: 'store-bgm',
        name: '免费轻音乐 / 抖音风 BGM 库（2,000 首）',
        kind: '1.3 视频加工厂音频底座',
        stats: `已收录 ${bgmCount.toLocaleString('en-US')} 首免费可商用轻音乐与卡点节奏 MP3 直链`,
        location: 'https://work.suishouji.wang/#processing-center',
        endpoint: '/api/bgm/library'
      },
      {
        id: 'store-feishu',
        name: '飞书看板与留存总表（仅定版后同步）',
        kind: 'Feishu Bitable + Sheet',
        stats: '个人助理看板群 (oc_1b6969995615888e1d5d965c45af4774) + 西沙预制笔记留存表',
        location: 'https://superlinear.feishu.cn/base/GWj3bk1hfa5gRTslHjecCTEwnpc',
        endpoint: 'lark-cli --as user'
      }
    ]
  });
}

async function handleSystemLogs(request, env, url) {
  const readLogs = async () => {
    if (useGdriveStore(env)) {
      const saved = await kvReadJson(env, 'system_logs', null);
      if (Array.isArray(saved) && saved.length) return saved;
      return [...DEFAULT_SYSTEM_LOGS];
    }
    if (env.DB) {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS system_logs (id TEXT PRIMARY KEY, ts TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL, detail TEXT NOT NULL)').run();
      const rows = await env.DB.prepare('SELECT id, ts, category, title, detail FROM system_logs ORDER BY ts DESC LIMIT 120').all();
      if (rows.results?.length) return rows.results;
    }
    return [...DEFAULT_SYSTEM_LOGS];
  };

  if (request.method === 'GET') {
    const items = await readLogs();
    return response({ ok: true, items: items.slice(0, 120) });
  }
  if (request.method === 'POST') {
    const authError = mediaAuthorizeWrite(request, url);
    if (authError) return authError;
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 160) : '';
    const detail = typeof body?.detail === 'string' ? body.detail.trim().slice(0, 2000) : '';
    const category = typeof body?.category === 'string' && body.category.trim() ? body.category.trim().slice(0, 40) : '巡检记录';
    if (!title) return response({ error: 'INVALID_LOG', message: '请填写日志标题' }, 400);
    const entry = {
      id: 'log-' + crypto.randomUUID().slice(0, 12),
      ts: new Date(Date.now() + 8 * 3600 * 1000).toISOString().replace('Z', '+08:00'),
      category,
      title,
      detail
    };
    if (useGdriveStore(env)) {
      const prev = await readLogs();
      const next = [entry, ...prev].slice(0, 120);
      await kvWriteJson(env, 'system_logs', next);
      return response({ ok: true, item: entry, items: next });
    }
    if (env.DB) {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS system_logs (id TEXT PRIMARY KEY, ts TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL, detail TEXT NOT NULL)').run();
      await env.DB.prepare('INSERT INTO system_logs(id, ts, category, title, detail) VALUES(?,?,?,?,?)')
        .bind(entry.id, entry.ts, entry.category, entry.title, entry.detail).run();
      return response({ ok: true, item: entry });
    }
    return response({ error: 'STORAGE_NOT_CONFIGURED' }, 503);
  }
  return response({ error: 'METHOD_NOT_ALLOWED' }, 405);
}


async function handleUserProfile(request, env, url) {
  const defaultProfile = {
    version: 1,
    updatedAt: '2026-12-09T11:05:00+08:00',
    goal: '打造高完播 AI 博主矩阵与自动化 1:1 复刻产线，优先跑通 AI 工具/Agent/出海等可量产赛道（暂不做短剧/漫剧）。',
    style: '工作台保持清爽白绿浅色；AI 博主成片强制沉稳磁性男声 + 深色曜石画面 + 纯高密动态（无数字人）；回复直给结果少废话。',
    correction: '爆款素材榜 → 待加工库 → 剧本加工厂 → 视频加工厂 → 内容预览 全链路闭环已重构；剧本加工厂专职 6 板块 Excel 剧本，视频加工厂专职 04-10 锁图切片与整条连贯音轨出片（无剧本冗余环节）。',
    preferences: [
      '工作台 UI：白色/浅色白绿风格，禁黑底重工程块',
      '固定男声：male-qn-jingying-jingpin（精英青年音色-beta，#64标杆实测认可）为主力固定男声之一，配沉稳高管/播报男声',
      'AI 博主视频：固定沉稳男声 + 深色画面 + 零数字人 + 加工必带入 2000 首免费库 BGM',
      '算力策略：优先用满 Google AI Ultra（Gemini / Flow / Drive 20TB），LibTV 必先报价确认',
      '素材筛选：爆款榜默认隐藏暂不可做的短剧/漫剧',
      '交付顺序：先上 suishouji.wang 内容预览审片定版，定版后再入飞书留存表'
    ],
    markdownDocs: [
      {
        id: 'md-preferences',
        title: '个人偏好与禁用红线',
        filename: 'dislikes-blacklist.md',
        updatedAt: '2026-12-09T11:05:00+08:00',
        content: '# xisha 核心偏好与禁用红线\n\n- **界面风格**：工作台保持白绿浅色，不要黑灰后台感；列表带封面图与原作直达链接。\n- **AI 博主视频**：一律沉稳磁性男声 + 深色曜石科技画面（#06080F + 香槟金）+ 100% 纯动态视觉（禁女声、禁浅色底板、禁数字人/虚拟人像）。\n- **暂不承接品类**：AI 短剧 / 漫剧 / 多角色剧情短片当前能力不足，爆款榜默认隐藏。\n- **产线标准**：先文案定稿 → Gemini 文生图（首尾帧）→ Google Flow 图生视频 / 60FPS 渲染 → 演播室终混（-14.8 LUFS）→ 内容预览审片定版。\n- **算力优先级**：Google AI Ultra（0 额外积分）> 本地 0 积分渲染 > MiniMax TTS > 第三方付费（LibTV 480p 必先报价确认）。'
      },
      {
        id: 'md-workflow',
        title: '个人工作台协同约定',
        filename: 'workspace-workflow.md',
        updatedAt: '2026-12-09T11:05:00+08:00',
        content: '# 个人工作台协同约定\n\n1. **爆款素材榜**：抓取并分类可做的 AI 话题爆款，一键「+ 放入待加工库」或「放入剧本加工」。\n2. **待加工库**：统一暂存原料、日期排期与拖拽排序，支持「▶ 放入剧本加工」与「🎬 放入视频加工」双入口分流。\n3. **剧本加工厂**：完成每 3 秒截图、人物限定、画面比例拆解与 6 板块 Excel 结构化分镜表（≤15s 短切片）并定稿交接。\n4. **视频加工厂**：专注 04 Gemini 锁图 → 05 Flow 短切片 → 整条连贯音轨对齐 → BGM/终混/盲审出片（不含剧本编辑）。\n5. **内容预览**：成片走 Google Drive + Cloudflare 边缘流跨设备秒播，支持标重点置顶，审片打点定版后再入飞书。'
      }
    ]
  };

  if (request.method === 'GET') {
    if (useGdriveStore(env)) {
      const saved = await kvReadJson(env, 'user_profile', null);
      return response({ ok: true, profile: saved || defaultProfile });
    }
    if (env.DB) {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS user_profile_store (id TEXT PRIMARY KEY, payload_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)').run();
      const row = await env.DB.prepare('SELECT payload_json FROM user_profile_store WHERE id=?').bind('primary').first();
      if (row) {
        try { return response({ ok: true, profile: JSON.parse(row.payload_json) }); } catch { /* fallback */ }
      }
    }
    return response({ ok: true, profile: defaultProfile });
  }

  if (request.method === 'POST') {
    const authError = mediaAuthorizeWrite(request, url);
    if (authError) return authError;
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const str = (v, max = 4000) => typeof v === 'string' ? v.trim().slice(0, max) : '';
    const prefs = Array.isArray(body.preferences)
      ? body.preferences.map(x => str(String(x || ''), 200)).filter(Boolean).slice(0, 60)
      : defaultProfile.preferences;
    const docs = Array.isArray(body.markdownDocs)
      ? body.markdownDocs.slice(0, 30).map((d, i) => ({
          id: str(d?.id, 60) || `md-${i + 1}`,
          title: str(d?.title, 120) || '未命名文档',
          filename: str(d?.filename, 120) || 'note.md',
          updatedAt: str(d?.updatedAt, 40) || new Date().toISOString(),
          content: typeof d?.content === 'string' ? d.content.slice(0, 30000) : ''
        }))
      : defaultProfile.markdownDocs;
    const nextProfile = {
      version: Math.max(1, Number(body.version || 1) || 1),
      updatedAt: new Date(Date.now() + 8 * 3600 * 1000).toISOString().replace('Z', '+08:00'),
      goal: str(body.goal, 2000),
      style: str(body.style, 2000),
      correction: str(body.correction, 2000),
      preferences: prefs,
      markdownDocs: docs
    };
    if (useGdriveStore(env)) {
      await kvWriteJson(env, 'user_profile', nextProfile);
      return response({ ok: true, profile: nextProfile });
    }
    if (env.DB) {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS user_profile_store (id TEXT PRIMARY KEY, payload_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)').run();
      await env.DB.prepare(
        'INSERT INTO user_profile_store(id, payload_json, updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET payload_json=excluded.payload_json, updated_at=CURRENT_TIMESTAMP'
      ).bind('primary', JSON.stringify(nextProfile)).run();
      return response({ ok: true, profile: nextProfile });
    }
    return response({ error: 'STORAGE_NOT_CONFIGURED' }, 503);
  }
  return response({ error: 'METHOD_NOT_ALLOWED' }, 405);
}

const BGM_SAMPLE_FALLBACK = [
  { id: 'bgm-0001', title: 'April Showers', artist: 'ProleteR', style: 'Lo-Fi 轻松律动', mood: '松弛律动', durationSec: 269, durationText: '04:29', bpm: 88, license: 'CC BY-NC-SA', audioUrl: 'https://archive.org/download/DWK123/ProleteR_-_01_-_April_Showers.mp3', sourceUrl: 'https://archive.org/details/DWK123', tags: ['lofi', 'chill', '轻音乐'] },
  { id: 'bgm-0002', title: '600 Light Years', artist: 'Macroform', style: '温暖电影氛围', mood: '沉浸氛围', durationSec: 215, durationText: '03:35', bpm: 92, license: 'CC BY', audioUrl: 'https://archive.org/download/Macroform2011/Macroform-600LightYears.mp3', sourceUrl: 'https://archive.org/details/Macroform2011', tags: ['ambient', 'cinematic'] }
];

async function handleBgmLibrary(request, env, url) {
  if (request.method !== 'GET') return response({ error: 'METHOD_NOT_ALLOWED' }, 405);
  let doc = null;
  if (useGdriveStore(env) || (env?.GDRIVE_FETCH_OVERRIDE && env.GDRIVE_FETCH_OVERRIDE.bgm)) {
    doc = await gdriveLoadJson(env, 'bgm', 600000, null);
  }
  const all = Array.isArray(doc?.items) && doc.items.length ? doc.items : BGM_SAMPLE_FALLBACK;
  const q = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 80);
  const style = (url.searchParams.get('style') || '').trim().slice(0, 40);
  const randomMode = url.searchParams.get('random') === '1';
  const page = Math.max(1, Math.min(500, Number(url.searchParams.get('page') || 1) || 1));
  const limit = Math.max(1, Math.min(100, Number(url.searchParams.get('limit') || 24) || 24));

  const styleMap = new Map();
  const filtered = [];
  for (const t of all) {
    const st = t.style || '轻音乐';
    styleMap.set(st, (styleMap.get(st) || 0) + 1);
    if (style && st !== style) continue;
    if (q) {
      const hay = `${t.title || ''} ${t.artist || ''} ${st} ${t.mood || ''} ${(t.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    filtered.push(t);
  }

  let itemsOut = filtered;
  if (randomMode && filtered.length > limit) {
    const seed = Math.floor(Date.now() / 5000);
    itemsOut = [...filtered].sort((a, b) => ((a.id.charCodeAt(4) * 31 + seed) % 97) - ((b.id.charCodeAt(4) * 31 + seed) % 97));
  }
  const total = itemsOut.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * limit;
  const styles = [...styleMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

  return response({
    ok: true,
    total: all.length,
    matched: total,
    page: safePage,
    limit,
    totalPages,
    styles,
    items: itemsOut.slice(offset, offset + limit)
  });
}

const GITHUB_SKILL_QUERIES = {
  all: 'remotion OR "mcp server" OR "claude skills" OR n8n',
  agent: '"claude skills" OR "agent skills" OR "codex" OR "cursor rules"',
  video: 'remotion OR "ffmpeg" OR "video automation" OR "subtitle"',
  outreach: '"tiktok" scraper OR "influencer" OR "creator" outreach',
  workflow: '"mcp server" OR n8n OR dify OR coze'
};

const GITHUB_SKILL_CURATED_FALLBACK = [
  { fullName: 'remotion-dev/remotion', description: 'Make videos programmatically with React (60FPS 代码动效核心引擎)', stars: 23000, language: 'TypeScript', url: 'https://github.com/remotion-dev/remotion', topics: ['video', 'react', 'remotion'], category: 'video', fitReason: '加工中心 60FPS 代码动效渲染底座' },
  { fullName: 'remotion-dev/skills', description: 'Official Agent Skills for Remotion motion graphics, captions, and OpenTimelineIO', stars: 4800, language: 'TypeScript', url: 'https://github.com/remotion-dev/skills', topics: ['remotion', 'agent-skills', 'video'], category: 'video', fitReason: '官方代码动效与词级字幕规范（已装本机）' },
  { fullName: 'vidmoat/skills', description: 'Open Agent Skills for video editing: caption-styling & audio-ducking', stars: 1600, language: 'Markdown', url: 'https://github.com/vidmoat/skills', topics: ['caption-styling', 'audio-ducking', 'agent-skills'], category: 'video', fitReason: '社媒动态花字样式与人声侧链闪避混音参考' },
  { fullName: 'kajisho5/ffmpeg-skill', description: '41 atomic FFmpeg utilities designed for coding agents (silence removal, probe, verify)', stars: 1200, language: 'Python', url: 'https://github.com/kajisho5/ffmpeg-skill', topics: ['ffmpeg', 'agent-skills', 'video-editing'], category: 'video', fitReason: '本地 FFmpeg 剪气口、探测与质检原子契约' },
  { fullName: 'tenfoldmarc/video-edit-skill', description: 'Turn raw 9:16 talking-head clips into Reels/Shorts with dead-air cuts & kinetic captions', stars: 950, language: 'Python', url: 'https://github.com/tenfoldmarc/video-edit-skill', topics: ['shorts', '9x16', 'video-editing'], category: 'video', fitReason: '9:16 竖屏节奏卡点、4K 推拉与安全区排版参考' },
  { fullName: 'browser-use/video-use', description: 'Agentic video editing workflow: yt-dlp, transcript, edl.json, Remotion/HyperFrames', stars: 3200, language: 'Python', url: 'https://github.com/browser-use/video-use', topics: ['edl', 'video-agent', 'remotion'], category: 'video', fitReason: 'EDL 剪辑决策表驱动自动化渲染工作流参考' },
  { fullName: 'GuanYixuan/pyJianYingDraft', description: 'Programmatic JianYing / CapCut multi-track draft generator in Python', stars: 3800, language: 'Python', url: 'https://github.com/GuanYixuan/pyJianYingDraft', topics: ['jianying', 'capcut', 'timeline'], category: 'video', fitReason: '支持将 A-F Roll 多轨逐秒脚本编译为剪映工程草稿' },
  { fullName: 'librosa/librosa', description: 'Python library for music and audio analysis (BPM, beat_track, onset_detect)', stars: 7600, language: 'Python', url: 'https://github.com/librosa/librosa', topics: ['audio', 'beat-detection', 'mir'], category: 'video', fitReason: '已集成至本机 beat_rhythm_align.py，实测音乐 BPM 与强拍卡点' },
  { fullName: 'Breakthrough/PySceneDetect', description: 'Python and OpenCV-based scene cut/transition detection tool', stars: 3900, language: 'Python', url: 'https://github.com/Breakthrough/PySceneDetect', topics: ['scene-detection', 'video', 'ffmpeg'], category: 'video', fitReason: '已集成至本机 beat_rhythm_align.py，反推对标片切镜节奏点' },
  { fullName: 'CPJKU/beat_this', description: 'SOTA Transformer-based music beat and downbeat tracker without DBN', stars: 980, language: 'Python', url: 'https://github.com/CPJKU/beat_this', topics: ['beat-tracking', 'downbeat', 'pytorch'], category: 'video', fitReason: '高阶 4/4 强拍 Downbeat 预测参考模型' },
  { fullName: 'mir-aidj/all-in-one', description: 'Joint music structure analysis: tempo, beats, downbeats, and song sections', stars: 1400, language: 'Python', url: 'https://github.com/mir-aidj/all-in-one', topics: ['music-structure', 'beats', 'chorus'], category: 'video', fitReason: '副歌高潮识别与音画结构联动参考' },
  { fullName: 'anthropics/skills', description: 'Public repository for Agent Skills specifications and reusable workflows', stars: 15000, language: 'Python', url: 'https://github.com/anthropics/skills', topics: ['agent-skills', 'claude', 'workflow'], category: 'agent', fitReason: '标准 SKILL.md 技能沉淀规范与模板' },
  { fullName: 'modelcontextprotocol/servers', description: 'Model Context Protocol servers for connecting tools, Drive, GitHub, and data sources', stars: 45000, language: 'TypeScript', url: 'https://github.com/modelcontextprotocol/servers', topics: ['mcp', 'agent', 'automation'], category: 'workflow', fitReason: '打通外部数据源、云盘与自动化采集工具' },
  { fullName: 'n8n-io/n8n', description: 'Fair-code workflow automation platform with native AI capabilities', stars: 80000, language: 'TypeScript', url: 'https://github.com/n8n-io/n8n', topics: ['workflow', 'automation', 'ai'], category: 'workflow', fitReason: '海外达人建联、邮件触达与素材自动入库编排' }
];

async function handleSkillsGithub(request, env, url) {
  if (request.method !== 'GET') return response({ error: 'METHOD_NOT_ALLOWED' }, 405);
  const category = (url.searchParams.get('category') || 'all').trim();
  const q = (url.searchParams.get('q') || '').trim().slice(0, 80);
  const refresh = url.searchParams.get('refresh') === '1';
  const cacheKey = `github_skills_v1:${category}:${q.toLowerCase()}`;

  if (!refresh && useGdriveStore(env)) {
    const cached = await kvReadJson(env, cacheKey, null);
    if (cached && cached.expiresAt > Date.now() && Array.isArray(cached.items)) {
      return response({ ok: true, source: 'github-kv-cache', syncedAt: cached.syncedAt, category, items: cached.items });
    }
  }

  const baseQuery = GITHUB_SKILL_QUERIES[category] || GITHUB_SKILL_QUERIES.all;
  const finalQuery = q ? `${q} ${baseQuery}` : baseQuery;
  const ghUrl = `https://api.github.com/search/repositories?q=${encodeURIComponent(finalQuery)}&sort=stars&order=desc&per_page=18`;
  try {
    const ghRes = await fetch(ghUrl, {
      headers: {
        'User-Agent': 'solo-content-workspace-skill-radar/1.0',
        'Accept': 'application/vnd.github+json'
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!ghRes.ok) throw new Error(`GitHub HTTP ${ghRes.status}`);
    const data = await ghRes.json();
    const items = (data.items || []).map(r => {
      const text = `${r.full_name} ${r.description || ''} ${(r.topics || []).join(' ')}`.toLowerCase();
      let fitReason = '高星实用开源技能，可直接接入工作台或脚本化复用';
      if (/remotion|video|ffmpeg|subtitle/.test(text)) fitReason = '可用于 1.3 加工中心视频渲染、动效与字幕流水线';
      else if (/mcp|n8n|dify|workflow/.test(text)) fitReason = '可用于自动化抓取、飞书联动与海外达人建联工作流';
      else if (/tiktok|influencer|creator|outreach|scrape/.test(text)) fitReason = '可用于海外达人 / KOL 建联、账号抓取与线索挖掘';
      else if (/skill|claude|codex|agent/.test(text)) fitReason = '可直接沉淀为本地 SKILL.md 提升 Agent 执行稳定性';
      return {
        fullName: r.full_name,
        name: r.name,
        description: (r.description || '').slice(0, 240),
        stars: Number(r.stargazers_count || 0),
        forks: Number(r.forks_count || 0),
        language: r.language || 'Markdown',
        updatedAt: r.pushed_at || r.updated_at || '',
        url: r.html_url,
        topics: Array.isArray(r.topics) ? r.topics.slice(0, 6) : [],
        category,
        fitReason
      };
    });
    const syncedAt = new Date().toISOString();
    if (!items.length) throw new Error('GitHub 返回空结果');
    if (useGdriveStore(env)) {
      await kvWriteJson(env, cacheKey, { syncedAt, expiresAt: Date.now() + 1800 * 1000, items }).catch(() => {});
    }
    return response({ ok: true, source: 'github-live', syncedAt, category, items });
  } catch (err) {
    const filteredFallback = GITHUB_SKILL_CURATED_FALLBACK.filter(it => category === 'all' || it.category === category);
    return response({
      ok: true,
      source: 'curated-fallback',
      warning: err?.message || 'GitHub API 暂时不可达',
      syncedAt: new Date().toISOString(),
      category,
      items: filteredFallback.length ? filteredFallback : GITHUB_SKILL_CURATED_FALLBACK
    });
  }
}

const SKILL_DISPLAY_META = {
  'video-1to1-iteration-engine': { name: 'video-1to1-iteration-engine v4', category: '视频产线', desc: '0 积分拆镜、三大黄金母版、演播室终混与盲审打回引擎' },
  'remotion-best-practices': { name: 'remotion-best-practices (60FPS)', category: '动效渲染', desc: '60FPS 物理弹簧动效、分屏数据卡与 Annex-B 无漂移渲染' },
  'google-flow-veo': { name: 'Google Flow Veo 3.1 图生视频', category: 'Google Ultra', desc: '依托 AI Ultra 套餐 0 额外付费生成首尾帧高清转场镜头' },
  'gemini-image-gen': { name: 'Gemini 文生图关键视觉', category: 'Google Ultra', desc: '生成首尾帧深色曜石视觉与结构化卡片图，保持色彩一致' },
  'minimax-male-tts': { name: 'MiniMax 沉稳磁性男声', category: '配音混音', desc: 'AI 博主统一男声 male-qn-jingying-jingpin + -14.8 LUFS 终混' },
  'guizang-social-card': { name: 'guizang-social-card 极简封面', category: '封面设计', desc: '9:16 极简杂志感封图，字≤2块，绝不遮脸或堆胶囊' },
  'bgm-light-music-2000': { name: '免费轻音乐 / 抖音风 BGM 库', category: '音频底座', desc: '2,000 首 CC 免费轻音乐与卡点节奏直链选曲，禁杂乱合成音' },
  'herness': { name: 'herness 全局基线与协同规范', category: '协同总控', desc: '防黑名单红线、飞书回读闭环与多对话 Worktree 并行调度' }
};

async function handleSkillsLeaderboard(request, env, url) {
  if (request.method === 'POST') {
    const authError = mediaAuthorizeWrite(request, url);
    if (authError) return authError;
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const skillCode = typeof body?.skillCode === 'string' ? body.skillCode.trim().slice(0, 80) : '';
    if (!skillCode) return response({ error: 'INVALID_SKILL' }, 400);
    if (useGdriveStore(env)) {
      const stats = await kvReadJson(env, 'skill_usage_stats', {});
      const prev = stats[skillCode] || { calls: 0, lastUsedAt: '' };
      stats[skillCode] = { calls: Number(prev.calls || 0) + 1, lastUsedAt: new Date().toISOString() };
      await kvWriteJson(env, 'skill_usage_stats', stats);
      return response({ ok: true, skillCode, calls: stats[skillCode].calls });
    }
    return response({ ok: true, skillCode, calls: 1 });
  }
  if (request.method !== 'GET') return response({ error: 'METHOD_NOT_ALLOWED' }, 405);

  let projects = [];
  let videos = [];
  let kvStats = {};
  if (useGdriveStore(env)) {
    const [cRes, vRes, st] = await Promise.all([
      loadMergedCanvasGdrive(env),
      loadMergedVideosGdrive(env),
      kvReadJson(env, 'skill_usage_stats', {})
    ]);
    projects = cRes.projects || [];
    videos = vRes.videos || [];
    kvStats = st && typeof st === 'object' ? st : {};
  } else if (env.DB) {
    try {
      await canvasSchema(env.DB);
      await mediaSchema(env.DB);
      const [cRows, vRows] = await Promise.all([
        env.DB.prepare('SELECT * FROM canvas_projects').all(),
        env.DB.prepare('SELECT id, title, group_name, spec_text, updated_at FROM media_videos').all()
      ]);
      projects = (cRows.results || []).map(canvasFormatProject);
      videos = (vRows.results || []).map(r => ({ id: r.id, title: r.title, groupName: r.group_name, specText: r.spec_text, updatedAt: r.updated_at }));
    } catch { /* fallback */ }
  }

  const agg = new Map();
  const addHit = (code, refTitle, ts) => {
    if (!code) return;
    let entry = agg.get(code);
    if (!entry) {
      const meta = SKILL_DISPLAY_META[code] || { name: code, category: '工作流技能', desc: '工作台调用沉淀技能' };
      entry = { code, name: meta.name, category: meta.category, desc: meta.desc, callCount: 0, videoSet: new Set(), lastUsedAt: '' };
      agg.set(code, entry);
    }
    entry.callCount += 1;
    if (refTitle) entry.videoSet.add(refTitle);
    if (ts && String(ts) > entry.lastUsedAt) entry.lastUsedAt = String(ts);
  };

  for (const p of projects) {
    const skills = Array.isArray(p.skillsUsed) && p.skillsUsed.length ? p.skillsUsed : inferDefaultSkillsForProject(p);
    for (const sk of skills) addHit(sk, p.title, p.updatedAt);
  }
  for (const v of videos) {
    const skills = inferDefaultSkillsForProject({ title: v.title, groupName: v.groupName, activeModel: v.specText });
    for (const sk of skills) addHit(sk, v.title, v.updatedAt);
  }
  for (const [code, st] of Object.entries(kvStats)) {
    const extra = Number(st?.calls || 0);
    if (extra <= 0) continue;
    addHit(code, '', st.lastUsedAt || '');
    const entry = agg.get(code);
    if (entry && extra > 1) entry.callCount += extra - 1;
  }

  const items = [...agg.values()]
    .map(e => ({
      code: e.code,
      name: e.name,
      category: e.category,
      desc: e.desc,
      callCount: e.callCount,
      videoCount: e.videoSet.size,
      recentVideos: [...e.videoSet].slice(0, 3),
      lastUsedAt: e.lastUsedAt || new Date().toISOString()
    }))
    .sort((a, b) => b.callCount - a.callCount || b.videoCount - a.videoCount)
    .map((item, idx) => ({ rank: idx + 1, ...item }));

  return response({
    ok: true,
    totalCalls: items.reduce((s, x) => s + x.callCount, 0),
    projectCount: projects.length,
    videoCount: videos.length,
    items
  });
}

const MATERIAL_STOPWORDS = new Set([
  '的', '了', '在', '是', '我', '你', '他', '她', '它', '们', '这', '那', '有', '和', '与', '或',
  '也', '都', '就', '会', '要', '把', '被', '让', '给', '到', '从', '向', '对', '把', '用', '做',
  '一个', '怎么', '如何', '为什么', '每天', '今天', '现在', '已经', '可以', '需要', '进行', '通过',
  '关于', '以及', '还有', '然后', '或者', '但是', '如果', '这个', '那个', '一些', '全部', '所有',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'how', 'why', 'what', 'you', 'are', 'can'
]);

const MATERIAL_DOMAIN_TERMS = [
  'hicreator', 'kol', 'agent', 'ai', 'excel', 'ppt', 'saas', 'api', 'mcp', 'n8n', 'coze', 'dify',
  'cursor', 'claude', 'codex', 'deepseek', 'gemini', 'openai', 'chatgpt', 'remotion', 'flow', 'veo',
  'shopify', 'tiktok', 'youtube', 'github', 'workflow', 'crm', 'roi', 'edm',
  '海外达人', '达人建联', '海外增长', '一人公司', '自动化', '工作流', '智能体', '提示词',
  '爆款', '复刻', '代码', '终端', '表格', '看板', '邮箱', '邮件', '剪辑', '动效', '口播', '配音',
  '字幕', '封面', '背景', '数据', '漏斗', '转化', '收益', '时钟', '跨时区', '品牌', '出海', '跨境',
  '独立站', '自媒体', '小红书', '抖音', '视频', '教程', '实操', '工具', '神器', '清单', '模板'
];

function extractMaterialKeywordsServer(text = '', extraKeywords = []) {
  const scores = new Map();
  const addKw = (raw, weight = 1) => {
    const k = String(raw || '').trim();
    if (!k || k.length < 2 || k.length > 36) return;
    const low = k.toLowerCase();
    if (MATERIAL_STOPWORDS.has(low)) return;
    scores.set(low, { term: k, score: (scores.get(low)?.score || 0) + weight });
  };

  const extraList = Array.isArray(extraKeywords)
    ? extraKeywords
    : String(extraKeywords || '').split(/[,，、;；|\s]+/);
  for (const ek of extraList) addKw(ek, 5);

  const rawText = String(text || '');
  const lowText = rawText.toLowerCase();
  for (const dt of MATERIAL_DOMAIN_TERMS) {
    if (lowText.includes(dt)) addKw(dt, 4);
  }
  for (const en of rawText.match(/[A-Za-z][A-Za-z0-9_.-]{1,24}/g) || []) {
    addKw(en, 3);
  }
  for (const zhSeg of rawText.match(/[\u4e00-\u9fa5]{2,12}/g) || []) {
    if (zhSeg.length <= 4) {
      addKw(zhSeg, 2);
    } else {
      for (let i = 0; i <= zhSeg.length - 2; i++) {
        addKw(zhSeg.slice(i, i + 2), 1.5);
        if (i <= zhSeg.length - 3) addKw(zhSeg.slice(i, i + 3), 2);
      }
    }
  }
  return [...scores.values()]
    .sort((a, b) => b.score - a.score || b.term.length - a.term.length)
    .map(x => x.term)
    .slice(0, 24);
}

function scoreMaterialCandidateServer(item, keywords = []) {
  const titleLow = String(item?.title || '').toLowerCase();
  const kwLow = String(item?.keyword || item?.tagsText || '').toLowerCase();
  const catLow = String(item?.category || item?.groupName || '').toLowerCase();
  const authorLow = String(item?.author || '').toLowerCase();
  let score = 0;
  const matched = [];
  for (const rawKw of keywords) {
    const k = String(rawKw || '').trim().toLowerCase();
    if (!k) continue;
    if (titleLow.includes(k)) {
      score += 12 + Math.min(6, k.length);
      matched.push(rawKw);
    } else if (kwLow.includes(k) || catLow.includes(k)) {
      score += 8;
      matched.push(rawKw);
    } else if (authorLow.includes(k)) {
      score += 5;
      matched.push(rawKw);
    }
  }
  const likes = Math.max(0, Number(item?.likes || 0) || 0);
  if (score > 0 && likes > 0) {
    score += Math.min(6, Math.round(Math.log10(likes + 10) * 1.2 * 10) / 10);
  }
  return { score: Math.round(score * 10) / 10, keywordsMatched: [...new Set(matched)].slice(0, 8) };
}

function matchSlotsToMaterialCandidates(lines = [], candidates = [], carouselIntervalSec = 3.5) {
  const pool = Array.isArray(candidates) ? candidates.filter(c => c && c.imageUrl) : [];
  if (!Array.isArray(lines) || !lines.length || !pool.length) return [];
  const usedCounts = new Map();
  let prevUrl = '';
  return lines.map((lineObj, idx) => {
    const shotNo = String(lineObj?.shotNo || `S${String(idx + 1).padStart(2, '0')}`);
    const duration = String(lineObj?.duration || '');
    const shotText = [lineObj?.line, lineObj?.bgDesc, lineObj?.sceneDesc, lineObj?.title].filter(Boolean).join(' ');
    const shotKws = extractMaterialKeywordsServer(shotText, lineObj?.keywords || lineObj?.bgKeywords || []);
    const ranked = pool.map(cand => {
      const scored = scoreMaterialCandidateServer(cand, shotKws);
      const useCnt = usedCounts.get(cand.imageUrl) || 0;
      const sameAsPrevPenalty = cand.imageUrl === prevUrl && pool.length > 1 ? 50 : 0;
      const repeatPenalty = useCnt * 14;
      const effective = scored.score + (cand.baseScore || 0) * 0.25 - sameAsPrevPenalty - repeatPenalty;
      return { cand, effective, matched: scored.keywordsMatched };
    }).sort((a, b) => b.effective - a.effective);

    const best = ranked[0];
    const picked = best?.cand || pool[idx % pool.length];
    prevUrl = picked.imageUrl;
    usedCounts.set(picked.imageUrl, (usedCounts.get(picked.imageUrl) || 0) + 1);
    return {
      shotNo,
      duration,
      keywords: shotKws.slice(0, 6),
      matchedImageUrl: picked.imageUrl,
      matchedTitle: picked.title || '',
      matchedSource: picked.source || 'benchmarks_pool',
      matchScore: Math.max(1, Math.round(best?.effective || 1)),
      keywordsMatched: best?.matched?.length ? best.matched : shotKws.slice(0, 3),
      carouselOrder: idx + 1,
      carouselSec: carouselIntervalSec,
      status: 'filled'
    };
  });
}

async function handleMaterialImageSearch(request, env, url) {
  if (request.method !== 'GET' && request.method !== 'POST') {
    return response({ error: 'METHOD_NOT_ALLOWED' }, 405);
  }
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch { body = {}; }
  }
  const q = String(body.q ?? url.searchParams.get('q') ?? '').trim().slice(0, 120);
  const scriptText = String(body.scriptText ?? url.searchParams.get('scriptText') ?? '').trim().slice(0, 8000);
  const rawKeywords = body.keywords ?? url.searchParams.get('keywords') ?? '';
  const lines = Array.isArray(body.lines) ? body.lines.slice(0, 60) : [];
  const excludeDrama = (body.excludeDrama ?? url.searchParams.get('excludeDrama')) !== '0';
  const includeWeb = body.includeWeb === true || body.includeWeb === 1 || url.searchParams.get('includeWeb') === '1';
  const limit = Math.max(1, Math.min(60, Number(body.limit ?? url.searchParams.get('limit') ?? 24) || 24));
  const carouselIntervalSec = Math.min(8, Math.max(1.5, Number(body.carouselIntervalSec || 3.5) || 3.5));

  const combinedText = [q, scriptText, ...lines.map(l => `${l?.line || ''} ${l?.bgDesc || ''}`)].filter(Boolean).join(' ');
  let queryKeywords = extractMaterialKeywordsServer(combinedText, rawKeywords);
  if (!queryKeywords.length) queryKeywords = ['AI', '工作流', '数据'];

  const rawCandidates = [];

  if (useGdriveStore(env)) {
    const [{ items: bmItems, shardIds }, { videos }] = await Promise.all([
      loadMergedBenchmarksGdrive(env),
      loadMergedVideosGdrive(env)
    ]);
    const scoredBm = [];
    for (const r of bmItems || []) {
      if (!r?.id) continue;
      if (!r.coverUrl && !Number.isInteger(r._shard)) continue;
      if (excludeDrama && isDramaBenchmarkRow(r)) continue;
      const hay = `${r.title || ''} ${r.keyword || ''} ${r.category || ''} ${r.author || ''}`.toLowerCase();
      let hits = 0;
      for (const kw of queryKeywords) {
        if (hay.includes(String(kw || '').toLowerCase())) hits++;
      }
      if (hits === 0 && scoredBm.length >= 60) continue;
      scoredBm.push({ r, score: hits * 1000000 + Number(r.likes || 0) });
    }
    scoredBm.sort((a, b) => b.score - a.score);
    const topBm = scoredBm.slice(0, 60).map(x => x.r);
    await hydrateBenchmarkItemsGdrive(env, shardIds, topBm);
    for (const r of topBm) {
      if (!r?.coverUrl) continue;
      rawCandidates.push({
        id: r.id || '',
        title: r.title || '',
        keyword: r.keyword || '',
        category: r.category || '',
        author: r.author || '',
        platform: r.platform || '抖音',
        likes: Number(r.likes || 0),
        imageUrl: r.coverUrl,
        sourceUrl: r.sourceUrl || '',
        source: 'benchmarks_pool',
        sourceLabel: '爆款素材池'
      });
    }
    for (const v of videos || []) {
      const cov = v?.coverUrl || (v?.videoFileId ? '' : '');
      if (!cov) continue;
      rawCandidates.push({
        id: v.id || '',
        title: v.title || v.douyinTitle || v.xhsTitle || '',
        keyword: `${v.groupName || ''} ${v.douyinTags || ''}`,
        category: v.groupName || '成片参考',
        author: v.requester || 'xisha',
        platform: '内容预览',
        likes: v.featured ? 50000 : 5000,
        imageUrl: cov,
        sourceUrl: v.videoUrl || '',
        source: 'media_videos',
        sourceLabel: '成片封面库'
      });
    }
  } else if (env.DB) {
    try {
      await benchmarkSchema(env.DB);
      const bmRows = await env.DB.prepare(
        "SELECT id,platform,author,title,source_url,cover_url,likes,category,keyword FROM ai_benchmark_pool WHERE cover_url != '' ORDER BY likes DESC LIMIT 600"
      ).all();
      for (const r of bmRows.results || []) {
        if (excludeDrama && isDramaBenchmarkRow(r)) continue;
        rawCandidates.push({
          id: r.id || '',
          title: r.title || '',
          keyword: r.keyword || '',
          category: r.category || '',
          author: r.author || '',
          platform: r.platform || '抖音',
          likes: Number(r.likes || 0),
          imageUrl: r.cover_url,
          sourceUrl: r.source_url || '',
          source: 'benchmarks_pool',
          sourceLabel: '爆款素材池'
        });
      }
    } catch { /* fallback if benchmark table absent */ }
    try {
      await mediaSchema(env.DB);
      const vRows = await env.DB.prepare(
        "SELECT id,title,group_name,external_cover_url,douyin_title,xhs_title,featured FROM media_videos WHERE external_cover_url != '' ORDER BY updated_at DESC LIMIT 120"
      ).all();
      for (const v of vRows.results || []) {
        rawCandidates.push({
          id: v.id || '',
          title: v.title || v.douyin_title || v.xhs_title || '',
          keyword: v.group_name || '',
          category: v.group_name || '成片参考',
          author: '内容预览',
          platform: '内容预览',
          likes: v.featured ? 50000 : 5000,
          imageUrl: v.external_cover_url,
          sourceUrl: '',
          source: 'media_videos',
          sourceLabel: '成片封面库'
        });
      }
    } catch { /* fallback if media_videos absent */ }
  }

  // Bundled note-edition cover assets (if bundled in ASSETS)
  try {
    const notesAsset = ASSETS?.['/ip/notes-batch.json']?.body;
    if (notesAsset) {
      const notesList = JSON.parse(notesAsset);
      if (Array.isArray(notesList)) {
        for (const n of notesList) {
          const coverKey = `/ip/note-covers/${n?.id}.webp`;
          if (!n?.id || !ASSETS?.[coverKey]) continue;
          rawCandidates.push({
            id: `note-${n.id}`,
            title: n.title || '',
            keyword: Array.isArray(n.tags) ? n.tags.join(' ') : '',
            category: '小红书图文封面',
            author: '内置素材帧',
            platform: '小红书',
            likes: Number(n?.benchmark?.likes || 500),
            imageUrl: coverKey,
            sourceUrl: n.sourceUrl || '',
            source: 'material_frames',
            sourceLabel: '内置素材帧'
          });
        }
      }
    }
  } catch { /* ignore bundled parse errors */ }

  // Optional live web image search via EveryInfra Search media tool
  const everyInfraKey = typeof env?.EVERYINFRA_API_KEY === 'string' ? env.EVERYINFRA_API_KEY.trim() : '';
  if (includeWeb && everyInfraKey) {
    try {
      const searchQ = (q || queryKeywords.slice(0, 4).join(' ')).trim();
      const eiRes = await fetch('https://api.everyinfra.com/api/v1/search', {
        method: 'POST',
        headers: { Authorization: `Bearer ${everyInfraKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'media', params: { q: searchQ, num: 12 } }),
        signal: AbortSignal.timeout(12000)
      });
      if (eiRes.ok) {
        const eiData = await eiRes.json();
        const eiList = Array.isArray(eiData?.images) ? eiData.images : (Array.isArray(eiData?.results) ? eiData.results : []);
        for (let i = 0; i < eiList.length; i++) {
          const r = eiList[i];
          const imgUrl = canvasSanitizeHttpUrl(r?.imageUrl || r?.image_url || r?.thumbnailUrl || r?.thumbnail || r?.url);
          if (!imgUrl) continue;
          rawCandidates.push({
            id: `ei-${i + 1}-${crypto.randomUUID().slice(0, 6)}`,
            title: String(r?.title || searchQ).slice(0, 140),
            keyword: searchQ,
            category: '全网图搜',
            author: String(r?.source || r?.domain || 'EveryInfra'),
            platform: '全网图搜',
            likes: 1000,
            imageUrl: imgUrl,
            sourceUrl: canvasSanitizeHttpUrl(r?.link || r?.pageUrl || r?.url),
            source: 'everyinfra_media',
            sourceLabel: 'EveryInfra 全网图搜'
          });
        }
      }
    } catch { /* graceful fallback to cloud/local pool */ }
  }

  const scoredList = [];
  const seenUrls = new Set();
  for (const cand of rawCandidates) {
    const cleanUrl = String(cand.imageUrl || '').trim();
    if (!cleanUrl || seenUrls.has(cleanUrl)) continue;
    const scored = scoreMaterialCandidateServer(cand, queryKeywords);
    const hasFilterText = Boolean(q || scriptText || rawKeywords);
    if (hasFilterText && scored.score <= 0 && rawCandidates.length > limit) continue;
    seenUrls.add(cleanUrl);
    scoredList.push({
      id: cand.id,
      title: cand.title,
      imageUrl: cleanUrl,
      rawCoverUrl: cleanUrl,
      source: cand.source,
      sourceLabel: cand.sourceLabel,
      platform: cand.platform,
      author: cand.author,
      category: cand.category,
      likes: cand.likes,
      sourceUrl: cand.sourceUrl,
      keywordsMatched: scored.keywordsMatched,
      score: scored.score || 1,
      baseScore: scored.score || 1
    });
  }

  // If strict keyword filter returned too few, top up with top-scored fallback items from pool
  if (scoredList.length < Math.min(6, limit) && rawCandidates.length > scoredList.length) {
    for (const cand of rawCandidates) {
      if (scoredList.length >= limit) break;
      const cleanUrl = String(cand.imageUrl || '').trim();
      if (!cleanUrl || seenUrls.has(cleanUrl)) continue;
      seenUrls.add(cleanUrl);
      scoredList.push({
        id: cand.id,
        title: cand.title,
        imageUrl: cleanUrl,
        rawCoverUrl: cleanUrl,
        source: cand.source,
        sourceLabel: cand.sourceLabel,
        platform: cand.platform,
        author: cand.author,
        category: cand.category,
        likes: cand.likes,
        sourceUrl: cand.sourceUrl,
        keywordsMatched: [],
        score: 0.5,
        baseScore: 0.5
      });
    }
  }

  scoredList.sort((a, b) => b.score - a.score || b.likes - a.likes);
  const items = scoredList.slice(0, limit);
  const slotMatches = lines.length ? matchSlotsToMaterialCandidates(lines, items, carouselIntervalSec) : [];

  return response({
    ok: true,
    queryKeywords,
    total: scoredList.length,
    includeWebUsed: Boolean(includeWeb && everyInfraKey),
    items,
    slotMatches
  });
}
