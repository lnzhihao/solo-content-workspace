const ASSETS = __ASSET_MAP__;
const GDRIVE_DB = (/*__GDRIVE_DB_CONFIG__*/{});
const response = (value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const empty=()=>({accounts:[],drafts:[],jobs:[],resources:[],notes:[],projects:[],projectItems:[],handoffs:[],referencePosts:[]});
function serveAsset(request,asset){
  if(!asset)return new Response('Not found',{status:404});
  const headers = new Headers({
    'content-type':asset.type,'cache-control':asset.type==='image/webp'?'public, max-age=600':'no-store',
    'x-content-type-options':'nosniff','referrer-policy':'no-referrer',
  });
  if(asset.encoding!=='base64')return new Response(request.method==='HEAD'?null:asset.body,{headers});
  const bytes = Uint8Array.from(atob(asset.body),char=>char.charCodeAt(0));
  headers.set('accept-ranges','bytes');
  headers.set('content-length',String(bytes.length));
  if(request.method==='HEAD')return new Response(null,{headers});
  const range=request.headers.get('range');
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
export default {async fetch(request,env){
  const url=new URL(request.url);
  if (url.pathname === "/mcp") return serveAssistant(request);
  if (request.method === 'GET' && url.pathname === '/portfolio') {
    return new Response(null, { status: 302, headers: { location: url.origin + '/#portfolio', 'cache-control': 'no-store' } });
  }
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
  if(request.method==='GET'&&url.hostname==='suishouji.wang'&&url.pathname==='/'){
    let html;
    try {
      const old = await fetch('https://suishouji.duibiao-ads.workers.dev/', {signal: AbortSignal.timeout(8000)});
      if (old.ok) html = await old.text();
    } catch { /* The standalone site can open independently of the legacy homepage. */ }
    if (!html?.includes('</body>')) {
      return new Response(null,{status:302,headers:{location:'https://work.suishouji.wang/','cache-control':'no-store'}});
    }
    const styles = ASSETS['/ip/sidebar.css'].body;
    const script = ASSETS['/workspace-shell.js'].body.replace(/<\/script/gi, '<\\/script');
    const page = html
      .replace(/<title>[^<]*<\/title>/i, '<title>内容中台</title>')
      .replace('</head>', () => '<style id="workspace-sidebar-style">'+styles+'</style></head>')
      .replace('</body>', () => '<script data-workspace-origin="'+WORKSPACE_FRAME_ORIGIN+'">'+script+'</script></body>');
    return new Response(page,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
  }
  if(!url.pathname.startsWith('/api/'))return serveAsset(request,ASSETS[url.pathname==='/'?'/index.html':url.pathname]);
  if(url.pathname.startsWith('/api/v2/'))return response({error:'IDENTITY_NOT_CONFIGURED',message:'可信登录与实体存储尚未配置'},503);
  if(url.pathname.startsWith('/api/media/gdrive-stream/')) return handleGdriveStream(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-stream/'.length)));
  if(url.pathname.startsWith('/api/media/gdrive-thumb/')) return handleGdriveThumb(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-thumb/'.length)));
  if(url.pathname === '/api/media/cover-proxy') return handleCoverProxy(request, url);
  if(!env.DB && !useGdriveStore(env))return response({error:'STORAGE_NOT_CONFIGURED',message:'云端数据库尚未接入'},503);
  if(url.pathname === DOUYIN_PREFIX + '/callback' && request.method === 'GET') return handleDouyinCallback(request,env);
  if(url.pathname.startsWith('/api/media/')) return handleMedia(request,env,url);
  if(url.pathname.startsWith('/api/canvas/')) return handleCanvas(request,env,url);
  if(url.pathname === '/api/conversations/progress') return handleConversationProgress(request,env,url);
  if(url.pathname === '/api/benchmarks' || url.pathname.startsWith('/api/benchmarks/')) return handleBenchmarks(request,env,url);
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
  if (origin && origin !== new URL(request.url).origin && origin !== 'https://suishouji.wang') return new Response('Forbidden',{status:403});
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

const MEDIA_PREFIX = '/api/media';
const MEDIA_CHUNK_SIZE = 307200;
const MEDIA_MAX_BYTES = 100 * 1024 * 1024;
const MEDIA_MAX_CHUNK_B64 = 600000;
const MEDIA_STATUSES = new Set(['待审片', '已通过', '需修改', '已发布', '已淘汰']);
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
    ['voice_track_json', "ALTER TABLE media_videos ADD COLUMN voice_track_json TEXT NOT NULL DEFAULT ''"]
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
  if (origin && origin !== url.origin && origin !== 'https://suishouji.wang' && origin !== 'https://work.suishouji.wang' && origin !== DOUYIN_WORKER_ORIGIN) {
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

async function handleGdriveStream(request, driveId) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  if (!GDRIVE_ID_RE.test(driveId)) {
    return new Response('Invalid Drive ID', { status: 400 });
  }
  const target = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`;
  const reqHeaders = new Headers({ 'user-agent': 'Mozilla/5.0' });
  const rawRange = request.headers.get('range');
  const MAX_CHUNK = 2 * 1024 * 1024; // 2MB fast-start streaming chunk
  if (rawRange) {
    const openMatch = /^bytes=(\d+)-$/i.exec(rawRange.trim());
    if (openMatch) {
      const start = Number(openMatch[1]);
      reqHeaders.set('range', `bytes=${start}-${start + MAX_CHUNK - 1}`);
    } else {
      reqHeaders.set('range', rawRange);
    }
  }

  let upstream;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers: reqHeaders,
      redirect: 'follow'
    });
  } catch {
    return response({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }, 502);
  }
  const ct = (upstream.headers.get('content-type') || '').toLowerCase();
  if ((upstream.status !== 200 && upstream.status !== 206) || ct.startsWith('text/html')) {
    return response({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }, 502);
  }

  const outHeaders = new Headers({
    'content-type': (!ct || ct === 'application/binary' || ct === 'application/octet-stream') ? 'video/mp4' : ct,
    'accept-ranges': upstream.headers.get('accept-ranges') || 'bytes',
    'cache-control': 'public, max-age=86400',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'access-control-allow-origin': '*'
  });
  for (const h of ['content-length', 'content-range', 'etag', 'last-modified']) {
    const val = upstream.headers.get(h);
    if (val) outHeaders.set(h, val);
  }
  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers: outHeaders
  });
}

async function handleGdriveThumb(request, driveId) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  if (!GDRIVE_ID_RE.test(driveId)) {
    return new Response('Invalid Drive ID', { status: 400 });
  }
  const target = `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w800`;
  let upstream;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers: { 'user-agent': 'Mozilla/5.0' },
      redirect: 'follow',
      cf: { cacheEverything: true, cacheTtl: 86400 }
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

const COVER_PROXY_HOST_SUFFIXES = [
  'douyinpic.com',
  'byteimg.com',
  'bytedance.com',
  'ibytedapm.com',
  'xhscdn.com',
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
    return handleGdriveStream(request, driveId);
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
    const prevRow = await env.DB.prepare('SELECT video_file_id, cover_file_id, bgm_track_json, voice_track_json FROM media_videos WHERE id=?').bind(id).first();
    const workDate = mediaDeriveWorkDate(body.workDate, id, null);
    const str = (v, max = 8000) => typeof v === 'string' ? v.slice(0, max) : '';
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
    await env.DB.prepare(
      'INSERT INTO media_videos(id,title,group_name,status,video_file_id,cover_file_id,duration_text,spec_text,douyin_title,douyin_body,douyin_tags,xhs_title,xhs_body,xhs_tags,notes,source_path,work_date,storage_provider,external_video_url,external_cover_url,external_download_url,file_size_bytes,bgm_track_json,voice_track_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET title=excluded.title,group_name=excluded.group_name,status=excluded.status,video_file_id=excluded.video_file_id,cover_file_id=excluded.cover_file_id,duration_text=excluded.duration_text,spec_text=excluded.spec_text,douyin_title=excluded.douyin_title,douyin_body=excluded.douyin_body,douyin_tags=excluded.douyin_tags,xhs_title=excluded.xhs_title,xhs_body=excluded.xhs_body,xhs_tags=excluded.xhs_tags,notes=excluded.notes,source_path=excluded.source_path,work_date=excluded.work_date,storage_provider=excluded.storage_provider,external_video_url=excluded.external_video_url,external_cover_url=excluded.external_cover_url,external_download_url=excluded.external_download_url,file_size_bytes=excluded.file_size_bytes,bgm_track_json=excluded.bgm_track_json,voice_track_json=excluded.voice_track_json,updated_at=CURRENT_TIMESTAMP'
    ).bind(
      id, title, groupName, status, videoFileId, coverFileId,
      str(body.durationText, 40), str(body.specText, 120),
      str(body.douyinTitle, 300), str(body.douyinBody, 4000), str(body.douyinTags, 500),
      str(body.xhsTitle, 300), str(body.xhsBody, 4000), str(body.xhsTags, 500),
      str(body.notes, 4000), str(body.sourcePath, 400), workDate,
      storageProvider, str(externalVideoUrl, 500), str(externalCoverUrl, 500), str(externalDownloadUrl, 500), fileSizeBytes, nextBgmJson, nextVoiceJson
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
      await env.DB.prepare(
        'UPDATE media_videos SET title=?,group_name=?,status=?,work_date=?,notes=?,douyin_title=?,douyin_body=?,douyin_tags=?,xhs_title=?,xhs_body=?,xhs_tags=?,bgm_track_json=?,voice_track_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?'
      ).bind(
        nextTitle, nextGroup, nextStatus, nextWorkDate, strOr(body.notes, existing.notes),
        strOr(body.douyinTitle, existing.douyin_title, 300), strOr(body.douyinBody, existing.douyin_body), strOr(body.douyinTags, existing.douyin_tags, 500),
        strOr(body.xhsTitle, existing.xhs_title, 300), strOr(body.xhsBody, existing.xhs_body), strOr(body.xhsTags, existing.xhs_tags, 500),
        nextBgmJson, nextVoiceJson, id
      ).run();
      const updated = await env.DB.prepare('SELECT mv.*, COALESCE(mf.size_bytes, 0) AS video_size_bytes FROM media_videos mv LEFT JOIN media_files mf ON mf.id = mv.video_file_id WHERE mv.id=?').bind(id).first();
      return response({ ok: true, video: mediaFormatVideo(updated) });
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
const CANVAS_STAGES = new Set(['queued', 'brief', 'deconstruct', 'script', 'image', 'video', 'voice', 'bgm', 'post', 'qa', 'done']);
const CANVAS_QUEUE_STATUSES = new Set(['queued', 'processing', 'waiting_review', 'paused', 'completed']);
const MANDATORY_CANVAS_STEPS = ['queued', 'deconstruct', 'script', 'image', 'video', 'voice', 'bgm', 'post', 'qa', 'done'];
const CANVAS_STEPS = new Set(MANDATORY_CANVAS_STEPS);
const CANVAS_MAX_BYTES = 512000;
const canvasReadyDatabases = new WeakSet();

function canvasNormalizeStep(step, stage) {
  if (typeof step === 'string' && CANVAS_STEPS.has(step)) return step;
  if (stage === 'brief') return 'script';
  if (typeof stage === 'string' && CANVAS_STEPS.has(stage)) return stage;
  return 'script';
}

function canvasNormalizeQueueStatus(queueStatus, stage, status) {
  if (typeof queueStatus === 'string' && CANVAS_QUEUE_STATUSES.has(queueStatus)) return queueStatus;
  if (stage === 'done' || status === '已出片') return 'completed';
  if (stage === 'queued') return 'queued';
  return 'processing';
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
  if (raw.minimaxChars !== undefined && raw.minimaxChars !== null) out.minimaxChars = Math.round(canvasNonNegNum(raw.minimaxChars, 0));
  if (raw.chanjingBeans !== undefined && raw.chanjingBeans !== null) out.chanjingBeans = canvasNonNegNum(raw.chanjingBeans, 0);
  if (raw.costUsd !== undefined && raw.costUsd !== null) out.costUsd = canvasNonNegNum(raw.costUsd, 0);
  if (raw.costCny !== undefined && raw.costCny !== null) out.costCny = canvasNonNegNum(raw.costCny, 0);
  if (raw.googleUltraIncluded !== undefined) out.googleUltraIncluded = Boolean(raw.googleUltraIncluded);
  return Object.keys(out).length ? out : null;
}

async function canvasSchema(db) {
  if (canvasReadyDatabases.has(db)) return;
  await db.batch([
    "CREATE TABLE IF NOT EXISTS canvas_projects(id TEXT PRIMARY KEY,title TEXT NOT NULL,work_date TEXT NOT NULL DEFAULT '',group_name TEXT NOT NULL DEFAULT '视频画布',stage TEXT NOT NULL DEFAULT 'script',status TEXT NOT NULL DEFAULT '进行中',linked_video_id TEXT NOT NULL DEFAULT '',payload_json TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    'CREATE INDEX IF NOT EXISTS canvas_projects_recent ON canvas_projects(work_date DESC, updated_at DESC, id DESC)'
  ].map(sql => db.prepare(sql)));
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

function inferDefaultSkillsForProject(p = {}) {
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
  const gates = parsed.gates && typeof parsed.gates === 'object' ? parsed.gates : {};
  const stage = CANVAS_STAGES.has(row.stage) ? row.stage : 'script';
  const status = row.status || '进行中';
  const queueOrder = Number.isSafeInteger(parsed.queueOrder) ? parsed.queueOrder : 1000;
  return {
    ...parsed,
    id: row.id,
    title: row.title,
    workDate: mediaDeriveWorkDate(row.work_date, row.id, row.created_at),
    groupName: row.group_name || '视频画布',
    stage,
    status,
    linkedVideoId: row.linked_video_id || '',
    queueStatus: canvasNormalizeQueueStatus(parsed.queueStatus, stage, status),
    queueOrder,
    currentStep: canvasNormalizeStep(parsed.currentStep, stage),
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
    leaseExpiresAt: typeof parsed.leaseExpiresAt === 'string' ? parsed.leaseExpiresAt.slice(0, 40) : '',
    runnerState: typeof parsed.runnerState === 'string' ? parsed.runnerState.slice(0, 32) : '',
    claimedStep: typeof parsed.claimedStep === 'string' ? parsed.claimedStep.slice(0, 40) : '',
    lastLog: typeof parsed.lastLog === 'string' ? parsed.lastLog.slice(0, 400) : '',
    needsApproval: Boolean(parsed.needsApproval),
    skillsUsed: canvasSanitizeSkillsUsed(parsed.skillsUsed).length ? canvasSanitizeSkillsUsed(parsed.skillsUsed) : inferDefaultSkillsForProject(parsed),
    requiredSteps: Array.isArray(parsed.requiredSteps) && parsed.requiredSteps.length === MANDATORY_CANVAS_STEPS.length
      ? parsed.requiredSteps
      : [...MANDATORY_CANVAS_STEPS],
    bgmTrack: canvasSanitizeBgmTrack(parsed.bgmTrack),
    voiceTrack: canvasSanitizeVoiceTrack(parsed.voiceTrack),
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
    return response({ projects });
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

    const workDate = mediaDeriveWorkDate(body.workDate, id, null);
    const groupName = typeof body.groupName === 'string' && body.groupName.trim() ? body.groupName.trim().slice(0, 60) : '视频画布';
    const stage = typeof body.stage === 'string' && CANVAS_STAGES.has(body.stage) ? body.stage : 'script';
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
    const currentStep = canvasNormalizeStep(body.currentStep, stage);

    const payload = {
      id,
      title,
      workDate,
      groupName,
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
      usageMetrics: canvasSanitizeUsage(body.usageMetrics),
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
      leaseExpiresAt: typeof body.leaseExpiresAt === 'string' ? body.leaseExpiresAt.slice(0, 40) : '',
      runnerState: typeof body.runnerState === 'string' ? body.runnerState.slice(0, 32) : '',
      claimedStep: typeof body.claimedStep === 'string' ? body.claimedStep.slice(0, 40) : '',
      lastLog: typeof body.lastLog === 'string' ? body.lastLog.slice(0, 400) : '',
      needsApproval: Boolean(body.needsApproval),
      aspect: typeof body.aspect === 'string' ? body.aspect.slice(0, 20) : '9:16',
      benchmark: typeof body.benchmark === 'string' ? body.benchmark.slice(0, 500) : '',
      productName: typeof body.productName === 'string' ? body.productName.slice(0, 120) : '',
      voiceSpec: typeof body.voiceSpec === 'string' ? body.voiceSpec.slice(0, 200) : '',
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 4000) : '',
      skillsUsed: canvasSanitizeSkillsUsed(body.skillsUsed).length ? canvasSanitizeSkillsUsed(body.skillsUsed) : inferDefaultSkillsForProject(body),
      bgmTrack: canvasSanitizeBgmTrack(body.bgmTrack),
      voiceTrack: canvasSanitizeVoiceTrack(body.voiceTrack),
      gates,
      voiceCast: Array.isArray(body.voiceCast) ? body.voiceCast.slice(0, 8) : [],
      directorChecks: body.directorChecks && typeof body.directorChecks === 'object' ? body.directorChecks : {},
      scriptTable: Array.isArray(body.scriptTable) ? body.scriptTable.slice(0, 40) : [],
      nodes: body.nodes,
      edges: body.edges
    };

    await env.DB.prepare(
      'INSERT INTO canvas_projects(id,title,work_date,group_name,stage,status,linked_video_id,payload_json) VALUES(?,?,?,?,?,?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET title=excluded.title,work_date=excluded.work_date,group_name=excluded.group_name,stage=excluded.stage,status=excluded.status,linked_video_id=excluded.linked_video_id,payload_json=excluded.payload_json,updated_at=CURRENT_TIMESTAMP'
    ).bind(id, title, workDate, groupName, stage, status, linkedVideoId, JSON.stringify(payload)).run();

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
  if (dashKey) {
    const model = typeof env.QWEN_MODEL === 'string' && env.QWEN_MODEL.trim() ? env.QWEN_MODEL.trim() : 'qwen3.7-plus';
    const upstream = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${dashKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: '你是短视频爆款拆解与脚本编辑。严禁编造未经核实的数据。' }, { role: 'user', content: prompt }] }),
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
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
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
  { id: 'kol', name: '海外达人 / KOL 建联', badge: '海外增长', terms: ['kol', '达人', '建联', '网红', '红人', '海外', '出海', 'tiktok', '跨境', '外贸', '带货', '种草', '营销', '创作者', '独立站', 'shopify', 'saas', '品牌出海', 'hicreator'] },
  { id: 'tools', name: 'AI 工具教程与实操', badge: '高频刚需', terms: ['教程', '实操', '提效', '办公', '神器', '提示词', 'prompt', 'excel', '表格', 'ppt', '豆包', 'kimi', '工具', '指南', '用法', '怎么用', '手把手'] },
  { id: 'coding', name: 'AI 编程与 Agent 开发', badge: '收藏率第一', terms: ['cursor', 'claude', 'codex', 'mcp', 'agent', '智能体', '编程', '代码', 'github', '开源', 'skill', 'openclaw', 'remotion'] },
  { id: 'workflow', name: 'AI 自动化工作流', badge: '一人提效', terms: ['工作流', 'workflow', 'coze', '扣子', 'n8n', 'dify', '自动化', 'ai员工', '多维表格', '流水线'] },
  { id: 'solo', name: 'AI 一人公司与变现', badge: '强商业变现', terms: ['一人公司', '副业', '变现', '创业', '矩阵', '自媒体', '商单', '小红书运营', '获客'] },
  { id: 'design', name: 'AI 绘画与视觉动效', badge: '质感出片', terms: ['绘画', '生图', 'comfyui', 'midjourney', 'flux', '设计', '海报', '即梦', '可灵', 'veo', 'sora', 'runway', '视觉', '动效'] },
  { id: 'frontier', name: 'AI 前沿与大模型测评', badge: '最热风口', terms: ['deepseek', 'openai', 'chatgpt', 'gemini', '大模型', '测评', '前沿', '算力', '发布'] }
];

const DRAMA_EXCLUDE_RE = /短剧|微短剧|漫剧|连续剧|网剧|小说推文|ai短片|ai电影|《[^》]{1,24}》/i;
const LIVE_ACTION_NOISE_RE = /三星堆|青铜|神明|历史|古风|玄幻|烟花|傻子|扫墓|万达|周年|相亲|街拍|颜值|穿搭|探店|vlog|生活记录|搞笑|娱乐|情感|吃播|婚礼|明星|综艺|电视剧|子弹要飞|财富觉醒|建鹏|小品|相声|萌娃|夫妻日常|手机剪辑|抖音ai创作大赛|ai创作浪潮|未来导演|抖音特效一键开启ai世界|乐队|幕后|好神经的ai|食物驯化/i;
const RELEVANT_BUSINESS_RE = /(?:^|[^a-z])ai(?:[^a-z]|$)|人工智能|大模型|chatgpt|openai|deepseek|gemini|claude|cursor|codex|agent|智能体|工作流|workflow|n8n|dify|coze|扣子|提示词|prompt|mcp|skill|remotion|kol|达人|建联|海外|出海|跨境|外贸|tiktok|一人公司|副业|变现|comfyui|midjourney|flux|即梦|可灵|豆包|kimi|sora|veo|runway|seedance|数字人|hicreator|独立站|shopify|saas|aigc|excel|ppt|自动化/i;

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
  const titleHay = `${row.title || ''} ${row.author || ''}`;
  if (LIVE_ACTION_NOISE_RE.test(titleHay)) return true;
  if (!RELEVANT_BUSINESS_RE.test(String(row.title || ''))) return true;
  return false;
}

function resolveBusinessCategory(row) {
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
      notes: 'AI博主强制深色曜石画面 + 沉稳男声 + 纯高密动态视觉（无数字人）。先文案定稿 → Gemini 文生图 → Google Flow 图生视频。'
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
      scriptContent: `【S01 开场钩子 0-3s】复刻对标前3秒痛点结论（≤14字）\n【S02 核心拆解 3-24s】提炼「${title.slice(0, 40)}」核心方法论与步骤演示\n【S03 转化收口 24-35s】引导评论区互动领取清单`,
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
  const scriptTable = [
    {
      shotNo: 'S01',
      duration: '0-3s',
      line: `开场钩子：对标「${title.slice(0, 28)}」核心痛点`,
      sceneDesc: '深色曜石网格背景 + 居中高密主题卡',
      motionDesc: '0.24s 弹簧切入 + 92→34Hz 重低音卡点',
      refFrameUrl: coverUrl,
      tuneNote: '首帧无冷淡入，字号≥56px',
      combinedPrompt: `【S01 文生图+动效】${title.slice(0, 48)} 暗黑科技开场卡`
    },
    {
      shotNo: 'S02',
      duration: '3-25s',
      line: '核心方法论拆解与实操步骤',
      sceneDesc: '多维卡片/终端日志/数据对比动态展示',
      motionDesc: '60FPS 物理弹簧推演 + Google Flow 3D 溶边素材',
      refFrameUrl: '',
      tuneNote: '单行安全区字幕 ≤14字，沉稳男声配音',
      combinedPrompt: `【S02 图生视频】基于首尾帧生成 3D 流畅数据流转镜头`
    }
  ];
  return { nodes, edges, scriptTable };
}

function matchTrackRow(row, track) {
  const titleLow = String(row?.title || '').toLowerCase();
  if (track.terms.some(t => titleLow.includes(t))) return true;
  return row?.category === track.name && RELEVANT_BUSINESS_RE.test(String(row?.title || ''));
}

function matchTrackText(text, track) {
  const low = String(text || '').toLowerCase();
  return track.terms.some(t => low.includes(t));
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
      'SELECT platform, author, title, keyword, category, likes, collects, publish_date FROM ai_benchmark_pool'
    ).all();
    const rawAll = rowsRes.results || [];
    const dramaExcludedCount = excludeDrama ? rawAll.filter(isDramaBenchmarkRow).length : 0;
    const afterDrama = excludeDrama ? rawAll.filter(r => !isDramaBenchmarkRow(r)) : rawAll;
    const offTopicExcludedCount = relevantOnly ? afterDrama.filter(isOffTopicOrLiveActionRow).length : 0;
    const all = relevantOnly ? afterDrama.filter(r => !isOffTopicOrLiveActionRow(r)) : afterDrama;
    const cutoff = new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10);
    const trackBuckets = BENCHMARK_TRACKS.map(t => ({ ...t, count: 0, tenK: 0, totalLikes: 0, totalCollects: 0, recent30d: 0 }));
    const tagMap = new Map();
    let recommendedCount = 0;
    let douyinCount = 0;
    let xhsCount = 0;
    const recTerms = ['kol', '达人', '建联', '海外', '出海', '智能体', 'agent', '工作流', '一人公司', 'gemini', 'skill', 'claude', 'codex', '提效', '教程'];

    for (const r of all) {
      if (r.platform === '抖音') douyinCount++;
      else if (r.platform === '小红书') xhsCount++;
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
    const matchedRows = (allRowsRes.results || []).filter(r => (!excludeDrama || !isDramaBenchmarkRow(r)) && (!relevantOnly || !isOffTopicOrLiveActionRow(r)));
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
        tenK: Number(statsRow?.tenK || 0)
      },
      items: paged.map(r => ({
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
        keyword: r.keyword,
        updatedAt: r.updated_at
      }))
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
    const queueStatus = body.queueStatus === 'processing' ? 'processing' : 'queued';
    const currentStep = queueStatus === 'processing' ? 'script' : 'queued';
    const statusLabel = queueStatus === 'processing' ? '进行中' : '待加工';
    const workDate = typeof body.workDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.workDate) ? body.workDate : mediaDeriveWorkDate('', '', null);

    const existingRows = await env.DB.prepare('SELECT id, payload_json FROM canvas_projects').all();
    const existingUrls = new Set();
    let maxOrder = 0;
    for (const r of (existingRows.results || [])) {
      try {
        const p = JSON.parse(r.payload_json || '{}');
        if (p.sourceUrl) existingUrls.add(String(p.sourceUrl).split('?')[0].replace(/\/+$/, ''));
        if (Number.isSafeInteger(p.queueOrder) && p.queueOrder > maxOrder) maxOrder = p.queueOrder;
      } catch { /* ignore */ }
    }

    let enqueued = 0;
    let skipped = 0;
    const createdIds = [];
    for (const bmId of ids) {
      const bm = await env.DB.prepare('SELECT * FROM ai_benchmark_pool WHERE id=?').bind(bmId).first();
      if (!bm) { skipped++; continue; }
      const normUrl = String(bm.source_url || '').split('?')[0].replace(/\/+$/, '');
      if (normUrl && existingUrls.has(normUrl)) { skipped++; continue; }
      const pid = ('cp-bm-' + bm.id.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 60)) || ('cp-' + crypto.randomUUID());
      maxOrder += 10;
      const title = (bm.author ? `@${bm.author} · ${bm.title}` : bm.title).slice(0, 160);
      const fullCanvas = buildFullCanvasNodesFromBenchmark(pid, bm, queueStatus, workDate);
      const defaultBgm = pickDefaultBgmTrack(null, `${title} ${bm.category || ''}`);
      const payload = {
        id: pid,
        title,
        workDate,
        groupName: bm.category || 'AI对标爆款',
        stage: queueStatus === 'processing' ? 'script' : 'queued',
        status: statusLabel,
        linkedVideoId: '',
        queueStatus,
        queueOrder: maxOrder,
        currentStep,
        stepNote: queueStatus === 'processing'
          ? `已进入加工中心 · 已预置配乐「${defaultBgm?.title || '轻音乐'}」`
          : `排队待制作 · ♥ ${Number(bm.likes || 0).toLocaleString('en-US')}`,
        sourceUrl: bm.source_url || '',
        sourceCoverUrl: bm.cover_url || '',
        sourceLikes: Number(bm.likes || 0),
        sourcePlatform: bm.platform || '抖音',
        sourceAuthor: bm.author || '',
        aspect: '9:16',
        benchmark: `${bm.platform} @${bm.author} (${bm.publish_date || '近期'})`,
        voiceSpec: 'MiniMax 固定男声 male-qn-jingying-jingpin（精英青年音色-beta）· 1.14x · -14.8 LUFS',
        voiceTrack: DEFAULT_PINNED_VOICE_TRACK,
        bgmTrack: defaultBgm,
        notes: `来源：AI爆款素材库 (${bm.keyword || bm.category})\n原链接：${bm.source_url || ''}\n点赞：${bm.likes} 评论：${bm.comments} 转发：${bm.shares}`,
        gates: { scriptApproved: false, imagesApproved: false, videoReady: false },
        scriptTable: fullCanvas.scriptTable,
        nodes: fullCanvas.nodes,
        edges: fullCanvas.edges
      };
      await env.DB.prepare(
        'INSERT INTO canvas_projects(id,title,work_date,group_name,stage,status,linked_video_id,payload_json) VALUES(?,?,?,?,?,?,?,?) ' +
        'ON CONFLICT(id) DO UPDATE SET title=excluded.title,payload_json=excluded.payload_json,updated_at=CURRENT_TIMESTAMP'
      ).bind(pid, title, workDate, payload.groupName, 'script', statusLabel, '', JSON.stringify(payload)).run();
      if (normUrl) existingUrls.add(normUrl);
      createdIds.push(pid);
      enqueued++;
    }
    return response({ ok: true, enqueued, skipped, createdIds });
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

const runnerReadyDatabases = new WeakSet();
async function runnerSchema(db) {
  if (runnerReadyDatabases.has(db)) return;
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS runner_heartbeats(runner_id TEXT PRIMARY KEY,hostname TEXT NOT NULL DEFAULT '',platform TEXT NOT NULL DEFAULT 'macos',status TEXT NOT NULL DEFAULT 'online',max_concurrency INTEGER NOT NULL DEFAULT 3,active_count INTEGER NOT NULL DEFAULT 0,active_ids_json TEXT NOT NULL DEFAULT '[]',capabilities_json TEXT NOT NULL DEFAULT '[]',last_log TEXT NOT NULL DEFAULT '',last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
  ).run();
  runnerReadyDatabases.add(db);
}

function canRunnerClaimProject(p, runnerId, nowMs, reclaim = false) {
  if (!p || p.queueStatus !== 'processing' || p.needsApproval) return false;
  const expMs = Date.parse(p.leaseExpiresAt || '');
  // Active lease blocks re-claiming even by the same runnerId (prevents 25s KV write storms)
  if (p.claimedBy && Number.isFinite(expMs) && expMs > nowMs) return false;
  if (!reclaim && p.claimedBy === runnerId && p.runnerState === 'claimed' && (!p.claimedStep || p.claimedStep === p.currentStep)) {
    return false;
  }
  return true;
}

function buildClaimedProjectUpdate(p, runnerId, hostLabel, leaseExpiresAt, updatedAt) {
  const label = hostLabel || runnerId;
  return {
    ...p,
    claimedBy: runnerId,
    leaseExpiresAt,
    runnerState: 'claimed',
    claimedStep: p.currentStep || '',
    lastLog: `[${label}] 已认领并落盘任务单，等待「推进」或对话分身执行 ${p.currentStep}`,
    ...(updatedAt ? { updatedAt } : {})
  };
}

async function handleRunner(request, env, url) {
  if (useGdriveStore(env)) return handleRunnerGdrive(request, env, url);
  await runnerSchema(env.DB);
  await canvasSchema(env.DB);
  const route = url.pathname.slice('/api/runner'.length);

  if (route === '/status' && request.method === 'GET') {
    const runnersRes = await env.DB.prepare('SELECT * FROM runner_heartbeats ORDER BY last_seen_at DESC LIMIT 10').all();
    const now = Date.now();
    const runners = (runnersRes.results || []).map(r => {
      const seenMs = Date.parse(r.last_seen_at || '');
      const ageSec = Number.isFinite(seenMs) ? Math.max(0, Math.round((now - seenMs) / 1000)) : 99999;
      let activeIds = [];
      let capabilities = [];
      try { activeIds = JSON.parse(r.active_ids_json || '[]'); } catch { activeIds = []; }
      try { capabilities = JSON.parse(r.capabilities_json || '[]'); } catch { capabilities = []; }
      return {
        runnerId: r.runner_id,
        hostname: r.hostname,
        platform: r.platform,
        online: ageSec <= 90,
        ageSec,
        status: ageSec <= 90 ? (r.status || 'online') : 'offline',
        maxConcurrency: Number(r.max_concurrency || 3),
        activeCount: Number(r.active_count || 0),
        activeIds: Array.isArray(activeIds) ? activeIds : [],
        capabilities: Array.isArray(capabilities) ? capabilities : [],
        lastLog: r.last_log || '',
        lastSeenAt: r.last_seen_at
      };
    });
    const projRes = await env.DB.prepare('SELECT * FROM canvas_projects').all();
    const projects = (projRes.results || []).map(canvasFormatProject);
    const counts = {
      queued: projects.filter(p => p.queueStatus === 'queued').length,
      processing: projects.filter(p => p.queueStatus === 'processing').length,
      waitingApproval: projects.filter(p => p.needsApproval).length,
      completed: projects.filter(p => p.queueStatus === 'completed').length
    };
    return response({ ok: true, onlineCount: runners.filter(r => r.online).length, runners, counts, serverTime: new Date().toISOString() });
  }

  const authError = mediaAuthorizeWrite(request, url);
  if (authError) return authError;

  if (route === '/heartbeat' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const runnerId = typeof body?.runnerId === 'string' && body.runnerId.trim() ? body.runnerId.trim().slice(0, 80) : '';
    if (!runnerId) return response({ error: 'INVALID_RUNNER', message: '缺少 runnerId' }, 400);
    const hostname = typeof body.hostname === 'string' ? body.hostname.trim().slice(0, 80) : runnerId;
    const platform = typeof body.platform === 'string' ? body.platform.trim().slice(0, 32) : 'macos';
    const status = typeof body.status === 'string' ? body.status.trim().slice(0, 24) : 'online';
    const maxConcurrency = Math.max(1, Math.min(10, Number(body.maxConcurrency || 3) || 3));
    const activeIds = Array.isArray(body.activeIds) ? body.activeIds.slice(0, 20).map(String) : [];
    const capabilities = Array.isArray(body.capabilities) ? body.capabilities.slice(0, 20).map(String) : [];
    const lastLog = typeof body.lastLog === 'string' ? body.lastLog.slice(0, 300) : '';
    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      'INSERT INTO runner_heartbeats(runner_id,hostname,platform,status,max_concurrency,active_count,active_ids_json,capabilities_json,last_log,last_seen_at) VALUES(?,?,?,?,?,?,?,?,?,?) ' +
      'ON CONFLICT(runner_id) DO UPDATE SET hostname=excluded.hostname,platform=excluded.platform,status=excluded.status,max_concurrency=excluded.max_concurrency,active_count=excluded.active_count,active_ids_json=excluded.active_ids_json,capabilities_json=excluded.capabilities_json,last_log=excluded.last_log,last_seen_at=excluded.last_seen_at'
    ).bind(runnerId, hostname, platform, status, maxConcurrency, activeIds.length, JSON.stringify(activeIds), JSON.stringify(capabilities), lastLog, nowIso).run();
    return response({ ok: true, runnerId, serverTime: nowIso });
  }

  if (route === '/claim' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const runnerId = typeof body?.runnerId === 'string' && body.runnerId.trim() ? body.runnerId.trim().slice(0, 80) : '';
    if (!runnerId) return response({ error: 'INVALID_RUNNER', message: '缺少 runnerId' }, 400);
    const hostLabel = typeof body?.hostname === 'string' && body.hostname.trim() ? body.hostname.trim().slice(0, 80) : runnerId;
    const reclaim = Boolean(body?.reclaim);
    const maxSlots = Math.max(1, Math.min(5, Number(body.maxSlots || 1) || 1));
    const leaseSec = Math.max(60, Math.min(600, Number(body.leaseSec || 180) || 180));
    const nowMs = Date.now();
    const leaseExpiresAt = new Date(nowMs + leaseSec * 1000).toISOString();

    const rowsRes = await env.DB.prepare('SELECT * FROM canvas_projects').all();
    const projects = (rowsRes.results || []).map(canvasFormatProject)
      .filter(p => p.queueStatus === 'processing' && !p.needsApproval)
      .sort((a, b) => (a.queueOrder - b.queueOrder) || String(a.updatedAt).localeCompare(String(b.updatedAt)));

    const claimed = [];
    for (const p of projects) {
      if (claimed.length >= maxSlots) break;
      if (!canRunnerClaimProject(p, runnerId, nowMs, reclaim)) continue;
      const updated = buildClaimedProjectUpdate(p, runnerId, hostLabel, leaseExpiresAt);
      await env.DB.prepare('UPDATE canvas_projects SET payload_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
        .bind(JSON.stringify(updated), p.id).run();
      claimed.push(updated);
    }
    return response({ ok: true, runnerId, claimed });
  }

  if (route === '/report' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const row = await env.DB.prepare('SELECT * FROM canvas_projects WHERE id=?').bind(id).first();
    if (!row) return response({ error: 'NOT_FOUND' }, 404);
    const current = canvasFormatProject(row);
    const nextStep = typeof body.currentStep === 'string' && CANVAS_STEPS.has(body.currentStep) ? body.currentStep : current.currentStep;
    const nextStage = typeof body.stage === 'string' && CANVAS_STAGES.has(body.stage) ? body.stage : current.stage;
    const nextQueueStatus = typeof body.queueStatus === 'string' && CANVAS_QUEUE_STATUSES.has(body.queueStatus) ? body.queueStatus : current.queueStatus;
    const nextStatus = typeof body.status === 'string' && body.status.trim() ? body.status.trim().slice(0, 40) : current.status;
    const updated = {
      ...current,
      stage: nextStage,
      status: nextStatus,
      queueStatus: nextQueueStatus,
      currentStep: nextStep,
      stepNote: typeof body.stepNote === 'string' ? body.stepNote.slice(0, 240) : current.stepNote,
      claimedBy: typeof body.claimedBy === 'string' ? body.claimedBy.slice(0, 80) : current.claimedBy,
      leaseExpiresAt: typeof body.leaseExpiresAt === 'string' ? body.leaseExpiresAt.slice(0, 40) : current.leaseExpiresAt,
      runnerState: typeof body.runnerState === 'string' ? body.runnerState.slice(0, 32) : current.runnerState,
      lastLog: typeof body.lastLog === 'string' ? body.lastLog.slice(0, 400) : current.lastLog,
      needsApproval: body.needsApproval !== undefined ? Boolean(body.needsApproval) : current.needsApproval
    };
    await env.DB.prepare(
      'UPDATE canvas_projects SET stage=?, status=?, payload_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=?'
    ).bind(nextStage, nextStatus, JSON.stringify(updated), id).run();
    return response({ ok: true, project: updated });
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

// ============================================================================
// Google Drive (20 TB) Primary JSON Store + Lightweight KV Write-Overlay Layer
// Active when env.STATE_KV is bound & GDRIVE_DB.files is configured (0 D1 reads)
// ============================================================================
const _gdriveJsonCache = new Map();
const _runnerMemHeartbeats = new Map();
let _lastRunnerKvPersistMs = 0;

function useGdriveStore(env) {
  return Boolean(env && env.STATE_KV && GDRIVE_DB && GDRIVE_DB.files && GDRIVE_DB.files.videos);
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
  const target = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t`;
  try {
    const res = await fetch(target, {
      headers: { 'user-agent': 'Mozilla/5.0' },
      redirect: 'follow',
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    _gdriveJsonCache.set(fileId, { data, expiresAt: now + ttlMs });
    return data;
  } catch {
    if (cached) return cached.data;
    return fallback;
  }
}

const _kvD1SchemaReady = new WeakSet();
const _kvWriteBlockedUntilByKv = new WeakMap();

async function kvD1Ensure(db) {
  if (!db || _kvD1SchemaReady.has(db)) return;
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS kv_overlay_store (k TEXT PRIMARY KEY, v_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)'
  ).run();
  _kvD1SchemaReady.add(db);
}

async function kvD1ReadOverlay(db, fullKey) {
  if (!db) return { found: false, value: null };
  try {
    await kvD1Ensure(db);
    const row = await db.prepare('SELECT v_json FROM kv_overlay_store WHERE k=?').bind(fullKey).first();
    if (row && typeof row.v_json === 'string') {
      return { found: true, value: JSON.parse(row.v_json) };
    }
  } catch { /* ignore D1 fallback read error */ }
  return { found: false, value: null };
}

async function kvD1WriteOverlay(db, fullKey, encoded) {
  await kvD1Ensure(db);
  await db.prepare(
    'INSERT INTO kv_overlay_store(k, v_json, updated_at) VALUES(?, ?, CURRENT_TIMESTAMP) ' +
    'ON CONFLICT(k) DO UPDATE SET v_json=excluded.v_json, updated_at=excluded.updated_at'
  ).bind(fullKey, encoded).run();
}

async function kvD1DeleteOverlay(db, fullKey) {
  if (!db) return;
  try {
    await kvD1Ensure(db);
    await db.prepare('DELETE FROM kv_overlay_store WHERE k=?').bind(fullKey).run();
  } catch { /* ignore */ }
}

async function kvReadJson(env, key, fallback) {
  const fullKey = 'v2db:' + key;
  const [kvVal, d1Res] = await Promise.all([
    env?.STATE_KV
      ? env.STATE_KV.get(fullKey, 'json').catch(() => null)
      : Promise.resolve(null),
    env?.DB ? kvD1ReadOverlay(env.DB, fullKey) : Promise.resolve({ found: false, value: null })
  ]);
  if (d1Res.found) return d1Res.value;
  return kvVal ?? fallback;
}

async function kvWriteJson(env, key, value) {
  const fullKey = 'v2db:' + key;
  const encoded = JSON.stringify(value);
  const kv = env?.STATE_KV;
  const now = Date.now();
  const blockedUntil = kv ? (_kvWriteBlockedUntilByKv.get(kv) || 0) : Number.MAX_SAFE_INTEGER;

  if (kv && now >= blockedUntil) {
    try {
      await kv.put(fullKey, encoded);
      if (env?.DB) await kvD1DeleteOverlay(env.DB, fullKey);
      return { backend: 'kv' };
    } catch (err) {
      _kvWriteBlockedUntilByKv.set(kv, now + 300_000);
      if (!env?.DB) throw err;
    }
  }

  if (env?.DB) {
    await kvD1WriteOverlay(env.DB, fullKey, encoded);
    return { backend: 'd1-overlay' };
  }
  throw new Error('STATE_KV write failed and DB fallback unavailable');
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
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const externalVideoUrl = typeof body.externalVideoUrl === 'string' ? body.externalVideoUrl.trim() : '';
    const externalCoverUrl = typeof body.externalCoverUrl === 'string' ? body.externalCoverUrl.trim() : '';
    const externalDownloadUrl = typeof body.externalDownloadUrl === 'string' ? body.externalDownloadUrl.trim() : '';
    if (!title || title.length > 160) return response({ error: 'INVALID_VIDEO', message: '视频标题无效' }, 400);
    if (!/^https:\/\/(drive\.google\.com|lh3\.googleusercontent\.com)\//i.test(externalVideoUrl)) {
      return response({ error: 'INVALID_EXTERNAL_URL', message: '请提供有效的 Google Drive 视频链接' }, 400);
    }
    if ((externalCoverUrl && !/^https:\/\//i.test(externalCoverUrl)) || (externalDownloadUrl && !/^https:\/\//i.test(externalDownloadUrl))) {
      return response({ error: 'INVALID_EXTERNAL_URL', message: '外部媒体链接须为 HTTPS' }, 400);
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
      createdAt: prev?.createdAt || nowIso,
      updatedAt: nowIso
    });
    overlay.upserts[id] = record;
    overlay.deletes = overlay.deletes.filter(x => x !== id);
    await kvWriteJson(env, 'media_overlay', overlay);
    return response({ ok: true, video: record });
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
        updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19)
      });
      overlay.upserts[id] = updated;
      overlay.deletes = overlay.deletes.filter(x => x !== id);
      await kvWriteJson(env, 'media_overlay', overlay);
      if (body.bgmTrack !== undefined || body.voiceTrack !== undefined) {
        try {
          const { projects: cProjs, overlay: cOverlay } = await loadMergedCanvasGdrive(env);
          let cDirty = false;
          for (const cp of cProjs) {
            if (cp.linkedVideoId === id) {
              const nextVoice = body.voiceTrack !== undefined ? updated.voiceTrack : cp.voiceTrack;
              const nextBgm = body.bgmTrack !== undefined ? updated.bgmTrack : cp.bgmTrack;
              const nextVoiceSpec = nextVoice
                ? `MiniMax ${nextVoice.pinned ? '固定男声 ' : ''}${nextVoice.id}（${nextVoice.name}）· ${nextVoice.speed || 1}x`
                : cp.voiceSpec;
              cOverlay.upserts[cp.id] = formatGdriveCanvasItem({ ...cp, bgmTrack: nextBgm, voiceTrack: nextVoice, voiceSpec: nextVoiceSpec, updatedAt: new Date().toISOString() });
              cDirty = true;
            }
          }
          if (cDirty) await kvWriteJson(env, 'canvas_overlay', cOverlay);
        } catch { /* non-blocking cross-sync */ }
      }
      return response({ ok: true, video: updated });
    }

    if (request.method === 'DELETE') {
      delete overlay.upserts[id];
      if (!overlay.deletes.includes(id)) overlay.deletes.push(id);
      await kvWriteJson(env, 'media_overlay', overlay);
      return response({ ok: true, id });
    }
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

function formatGdriveCanvasItem(p) {
  const gates = p.gates && typeof p.gates === 'object' ? p.gates : {};
  const stage = CANVAS_STAGES.has(p.stage) ? p.stage : 'script';
  const status = p.status || '进行中';
  const queueOrder = Number.isSafeInteger(p.queueOrder) ? p.queueOrder : 1000;
  return {
    ...p,
    id: p.id,
    title: p.title || p.id,
    workDate: mediaDeriveWorkDate(p.workDate, p.id, p.createdAt),
    groupName: p.groupName || '视频画布',
    stage,
    status,
    linkedVideoId: p.linkedVideoId || '',
    queueStatus: canvasNormalizeQueueStatus(p.queueStatus, stage, status),
    queueOrder,
    currentStep: canvasNormalizeStep(p.currentStep, stage),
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
    leaseExpiresAt: typeof p.leaseExpiresAt === 'string' ? p.leaseExpiresAt.slice(0, 40) : '',
    runnerState: typeof p.runnerState === 'string' ? p.runnerState.slice(0, 32) : '',
    claimedStep: typeof p.claimedStep === 'string' ? p.claimedStep.slice(0, 40) : '',
    lastLog: typeof p.lastLog === 'string' ? p.lastLog.slice(0, 400) : '',
    needsApproval: Boolean(p.needsApproval),
    skillsUsed: canvasSanitizeSkillsUsed(p.skillsUsed).length ? canvasSanitizeSkillsUsed(p.skillsUsed) : inferDefaultSkillsForProject(p),
    requiredSteps: Array.isArray(p.requiredSteps) && p.requiredSteps.length === MANDATORY_CANVAS_STEPS.length
      ? p.requiredSteps
      : [...MANDATORY_CANVAS_STEPS],
    bgmTrack: canvasSanitizeBgmTrack(p.bgmTrack),
    voiceTrack: canvasSanitizeVoiceTrack(p.voiceTrack),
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

async function loadMergedCanvasGdrive(env) {
  const [baseDoc, overlay] = await Promise.all([
    gdriveLoadJson(env, 'canvas', 45000, { projects: [] }),
    kvReadJson(env, 'canvas_overlay', { upserts: {}, deletes: [] })
  ]);
  const projects = mergeOverlayList(baseDoc?.projects || [], overlay).map(formatGdriveCanvasItem).sort((a, b) =>
    String(b.workDate).localeCompare(String(a.workDate)) ||
    String(b.updatedAt).localeCompare(String(a.updatedAt)) ||
    String(b.id).localeCompare(String(a.id))
  );
  return { projects, overlay: { upserts: { ...(overlay?.upserts || {}) }, deletes: Array.isArray(overlay?.deletes) ? [...overlay.deletes] : [] } };
}

async function handleCanvasGdrive(request, env, url) {
  const route = url.pathname.slice(CANVAS_PREFIX.length);
  if (route === '/projects' && request.method === 'GET') {
    const { projects } = await loadMergedCanvasGdrive(env);
    return response({ projects });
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
    const stage = typeof body.stage === 'string' && CANVAS_STAGES.has(body.stage) ? body.stage : 'script';
    const status = typeof body.status === 'string' && body.status.trim() ? body.status.trim().slice(0, 40) : '进行中';
    const gatesIn = body.gates && typeof body.gates === 'object' ? body.gates : {};
    const nowIso = new Date().toISOString();
    const project = formatGdriveCanvasItem({
      ...body,
      id,
      title,
      workDate: mediaDeriveWorkDate(body.workDate, id, prev?.createdAt || null),
      groupName: typeof body.groupName === 'string' && body.groupName.trim() ? body.groupName.trim().slice(0, 60) : '视频画布',
      stage,
      status,
      linkedVideoId: typeof body.linkedVideoId === 'string' && MEDIA_ID_RE.test(body.linkedVideoId.trim()) ? body.linkedVideoId.trim() : '',
      directorBriefPath: typeof body.directorBriefPath === 'string' ? body.directorBriefPath.slice(0, 400) : '',
      handoffJsonPath: typeof body.handoffJsonPath === 'string' ? body.handoffJsonPath.slice(0, 400) : '',
      stage1ConvId: typeof body.stage1ConvId === 'string' ? body.stage1ConvId.slice(0, 80) : '',
      stage2ConvId: typeof body.stage2ConvId === 'string' ? body.stage2ConvId.slice(0, 80) : '',
      directorApprovedAt: typeof body.directorApprovedAt === 'string' ? body.directorApprovedAt.slice(0, 40) : '',
      skillsUsed: canvasSanitizeSkillsUsed(body.skillsUsed).length ? canvasSanitizeSkillsUsed(body.skillsUsed) : inferDefaultSkillsForProject(body),
      bgmTrack: canvasSanitizeBgmTrack(body.bgmTrack),
      voiceTrack: canvasSanitizeVoiceTrack(body.voiceTrack),
      gates: {
        scriptApproved: Boolean(gatesIn.scriptApproved),
        imagesApproved: Boolean(gatesIn.scriptApproved) && Boolean(gatesIn.imagesApproved),
        videoReady: Boolean(gatesIn.scriptApproved) && Boolean(gatesIn.imagesApproved) && Boolean(gatesIn.videoReady)
      },
      voiceCast: Array.isArray(body.voiceCast) ? body.voiceCast.slice(0, 8) : [],
      directorChecks: body.directorChecks && typeof body.directorChecks === 'object' ? body.directorChecks : {},
      scriptTable: Array.isArray(body.scriptTable) ? body.scriptTable.slice(0, 40) : [],
      nodes: body.nodes,
      edges: body.edges,
      createdAt: prev?.createdAt || nowIso,
      updatedAt: nowIso
    });
    overlay.upserts[id] = project;
    overlay.deletes = overlay.deletes.filter(x => x !== id);
    await kvWriteJson(env, 'canvas_overlay', overlay);
    return response({ ok: true, project });
  }

  if (route.startsWith('/projects/') && request.method === 'DELETE') {
    const id = decodeURIComponent(route.slice('/projects/'.length));
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const { projects, overlay } = await loadMergedCanvasGdrive(env);
    if (!projects.some(x => x.id === id)) return response({ error: 'NOT_FOUND' }, 404);
    delete overlay.upserts[id];
    if (!overlay.deletes.includes(id)) overlay.deletes.push(id);
    await kvWriteJson(env, 'canvas_overlay', overlay);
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


async function loadMergedBenchmarksGdrive(env) {
  const [baseDoc, overlay] = await Promise.all([
    gdriveLoadJson(env, 'benchmarks', 600000, { items: [] }),
    kvReadJson(env, 'benchmarks_overlay', { upserts: {} })
  ]);
  const map = new Map();
  for (const r of (baseDoc?.items || [])) {
    if (r && r.id) map.set(r.id, r);
  }
  const upserts = overlay?.upserts && typeof overlay.upserts === 'object' ? overlay.upserts : {};
  for (const [id, r] of Object.entries(upserts)) {
    if (r) map.set(id, r);
  }
  return { items: [...map.values()], overlay: { upserts: { ...upserts } } };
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
    let recommendedCount = 0;
    let douyinCount = 0;
    let xhsCount = 0;
    const recTerms = ['kol', '达人', '建联', '海外', '出海', '智能体', 'agent', '工作流', '一人公司', 'gemini', 'skill', 'claude', 'codex', '提效', '教程'];
    for (const r of all) {
      if (r.platform === '抖音') douyinCount++;
      else if (r.platform === '小红书') xhsCount++;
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
      tracks,
      hotTags
    });
  }

  if ((route === '' || route === '/') && request.method === 'GET') {
    const excludeDrama = url.searchParams.get('excludeDrama') !== '0';
    const relevantOnly = url.searchParams.get('relevantOnly') !== '0';
    const { items: rawAll } = await loadMergedBenchmarksGdrive(env);
    const afterDrama = excludeDrama ? rawAll.filter(r => !isDramaBenchmarkRow(r)) : rawAll;
    const offTopicExcludedCount = relevantOnly ? afterDrama.filter(isOffTopicOrLiveActionRow).length : 0;
    const all = relevantOnly ? afterDrama.filter(r => !isOffTopicOrLiveActionRow(r)) : afterDrama;
    const page = Math.max(1, Math.min(1000, Number(url.searchParams.get('page') || 1) || 1));
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get('limit') || 30) || 30));
    const offset = (page - 1) * limit;
    const q = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 80);
    const platform = (url.searchParams.get('platform') || '').trim().slice(0, 30);
    const category = (url.searchParams.get('category') || '').trim().slice(0, 40);
    const author = (url.searchParams.get('author') || '').trim().toLowerCase().slice(0, 80);
    const trackId = (url.searchParams.get('track') || '').trim().slice(0, 24);
    const trackObj = trackId ? BENCHMARK_TRACKS.find(t => t.id === trackId) : null;
    const recommended = url.searchParams.get('recommended') === '1';
    const minLikes = Math.max(0, Number(url.searchParams.get('minLikes') || 0) || 0);
    const days = Math.max(0, Math.min(3650, Number(url.searchParams.get('days') || 0) || 0));
    const cutoffDay = days > 0 ? new Date(Date.now() - days * 86400 * 1000).toISOString().slice(0, 10) : '';
    const sortParam = url.searchParams.get('sort') || 'likes';
    const recTerms = ['kol', '达人', '建联', '海外', '出海', '智能体', 'agent', '工作流', '一人公司', '提效', '教程'];

    let douyin = 0, xiaohongshu = 0, tenK = 0;
    const catCount = new Map();
    const filtered = [];
    for (const r of all) {
      if (r.platform === '抖音') douyin++;
      if (r.platform === '小红书') xiaohongshu++;
      if ((r.likes || 0) >= 10000) tenK++;
      const cat = resolveBusinessCategory(r);
      catCount.set(cat, (catCount.get(cat) || 0) + 1);
      if (platform && r.platform !== platform) continue;
      if (category && cat !== category && r.category !== category) continue;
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
      filtered.push({ ...r, businessCategory: cat });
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
    return response({
      ok: true,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      excludeDrama,
      relevantOnly,
      offTopicExcludedCount,
      categories,
      stats: { total: rawAll.length, executableTotal: all.length, douyin, xiaohongshu, tenK },
      items: filtered.slice(offset, offset + limit)
    });
  }

  if (route === '/creators' && request.method === 'GET') {
    const excludeDrama = url.searchParams.get('excludeDrama') !== '0';
    const relevantOnly = url.searchParams.get('relevantOnly') !== '0';
    const { items: rawAll } = await loadMergedBenchmarksGdrive(env);
    const afterDrama = excludeDrama ? rawAll.filter(r => !isDramaBenchmarkRow(r)) : rawAll;
    const all = relevantOnly ? afterDrama.filter(r => !isOffTopicOrLiveActionRow(r)) : afterDrama;
    const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit') || 120) || 120));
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
          sampleId: '', sampleTitle: '', sampleUrl: '', sampleCover: '', topVideos: []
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
        category: cat, sourceUrl: r.sourceUrl || '', coverUrl: r.coverUrl || ''
      });
      if (likes > c.maxLikes) {
        c.maxLikes = likes;
        c.category = cat;
        c.sampleId = r.id;
        c.sampleTitle = r.title;
        c.sampleUrl = r.sourceUrl || '';
        c.sampleCover = r.coverUrl || '';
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
    const queueStatus = body.queueStatus === 'processing' ? 'processing' : 'queued';
    const currentStep = queueStatus === 'processing' ? 'script' : 'queued';
    const statusLabel = queueStatus === 'processing' ? '进行中' : '待加工';
    const workDate = typeof body.workDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.workDate) ? body.workDate : mediaDeriveWorkDate('', '', null);

    const [{ items: allBm }, { projects, overlay: canvasOverlay }, bgmDoc] = await Promise.all([
      loadMergedBenchmarksGdrive(env),
      loadMergedCanvasGdrive(env),
      gdriveLoadJson(env, 'bgm', 600000, null)
    ]);
    const bmMap = new Map(allBm.map(x => [x.id, x]));
    const existingUrls = new Set();
    let maxOrder = 0;
    for (const p of projects) {
      if (p.sourceUrl) existingUrls.add(String(p.sourceUrl).split('?')[0].replace(/\/+$/, ''));
      if (Number.isSafeInteger(p.queueOrder) && p.queueOrder > maxOrder) maxOrder = p.queueOrder;
    }

    let enqueued = 0, skipped = 0;
    const createdIds = [];
    const nowIso = new Date().toISOString();
    for (const bmId of ids) {
      const bm = bmMap.get(bmId);
      if (!bm) { skipped++; continue; }
      const normUrl = String(bm.sourceUrl || '').split('?')[0].replace(/\/+$/, '');
      if (normUrl && existingUrls.has(normUrl)) { skipped++; continue; }
      const pid = ('cp-bm-' + bm.id.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 60)) || ('cp-' + crypto.randomUUID());
      maxOrder += 10;
      const title = (bm.author ? `@${bm.author} · ${bm.title}` : bm.title).slice(0, 160);
      const fullCanvas = buildFullCanvasNodesFromBenchmark(pid, bm, queueStatus, workDate);
      const defaultBgm = pickDefaultBgmTrack(bgmDoc, `${title} ${bm.category || ''}`);
      const payload = formatGdriveCanvasItem({
        id: pid, title, workDate, groupName: bm.category || 'AI对标爆款',
        stage: queueStatus === 'processing' ? 'script' : 'queued',
        status: statusLabel, linkedVideoId: '', queueStatus, queueOrder: maxOrder, currentStep,
        stepNote: queueStatus === 'processing' ? `已进入加工中心 · 已预置配乐「${defaultBgm?.title || '轻音乐'}」` : `排队待制作 · ♥ ${Number(bm.likes || 0).toLocaleString('en-US')}`,
        sourceUrl: bm.sourceUrl || '', sourceCoverUrl: bm.coverUrl || '',
        sourceLikes: Number(bm.likes || 0), sourcePlatform: bm.platform || '抖音', sourceAuthor: bm.author || '',
        aspect: '9:16',
        benchmark: `${bm.platform} @${bm.author} (${bm.publishDate || '近期'})`,
        voiceSpec: 'MiniMax 固定男声 male-qn-jingying-jingpin（精英青年音色-beta）· 1.14x · -14.8 LUFS',
        voiceTrack: DEFAULT_PINNED_VOICE_TRACK,
        bgmTrack: defaultBgm,
        notes: `来源：AI爆款素材库 (${bm.keyword || bm.category})\n原链接：${bm.sourceUrl || ''}\n点赞：${bm.likes} 评论：${bm.comments} 转发：${bm.shares}`,
        gates: { scriptApproved: false, imagesApproved: false, videoReady: false },
        scriptTable: fullCanvas.scriptTable,
        nodes: fullCanvas.nodes,
        edges: fullCanvas.edges,
        createdAt: nowIso, updatedAt: nowIso
      });
      canvasOverlay.upserts[pid] = payload;
      canvasOverlay.deletes = canvasOverlay.deletes.filter(x => x !== pid);
      if (normUrl) existingUrls.add(normUrl);
      createdIds.push(pid);
      enqueued++;
    }
    if (enqueued) await kvWriteJson(env, 'canvas_overlay', canvasOverlay);
    return response({ ok: true, enqueued, skipped, createdIds });
  }

  return response({ error: 'NOT_FOUND' }, 404);
}

async function handleRunnerGdrive(request, env, url) {
  const route = url.pathname.slice('/api/runner'.length);
  if (route === '/status' && request.method === 'GET') {
    const [kvRunners, { projects }] = await Promise.all([
      kvReadJson(env, 'runner_heartbeats', {}),
      loadMergedCanvasGdrive(env)
    ]);
    const combined = { ...(kvRunners || {}) };
    for (const [k, v] of _runnerMemHeartbeats.entries()) {
      if (!combined[k] || Date.parse(v.lastSeenAt || '') >= Date.parse(combined[k].lastSeenAt || '')) {
        combined[k] = v;
      }
    }
    const now = Date.now();
    const runners = Object.values(combined).map(r => {
      const seenMs = Date.parse(r.lastSeenAt || '');
      const ageSec = Number.isFinite(seenMs) ? Math.max(0, Math.round((now - seenMs) / 1000)) : 99999;
      return {
        ...r,
        online: ageSec <= 240,
        ageSec,
        status: ageSec <= 240 ? (r.status || 'online') : 'offline'
      };
    }).sort((a, b) => String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || ''))).slice(0, 10);
    const counts = {
      queued: projects.filter(p => p.queueStatus === 'queued').length,
      processing: projects.filter(p => p.queueStatus === 'processing').length,
      waitingApproval: projects.filter(p => p.needsApproval).length,
      completed: projects.filter(p => p.queueStatus === 'completed').length
    };
    return response({ ok: true, onlineCount: runners.filter(r => r.online).length, runners, counts, serverTime: new Date().toISOString() });
  }

  const authError = mediaAuthorizeWrite(request, url);
  if (authError) return authError;

  if (route === '/heartbeat' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const runnerId = typeof body?.runnerId === 'string' && body.runnerId.trim() ? body.runnerId.trim().slice(0, 80) : '';
    if (!runnerId) return response({ error: 'INVALID_RUNNER', message: '缺少 runnerId' }, 400);
    const nowIso = new Date().toISOString();
    const entry = {
      runnerId,
      hostname: typeof body.hostname === 'string' ? body.hostname.trim().slice(0, 80) : runnerId,
      platform: typeof body.platform === 'string' ? body.platform.trim().slice(0, 32) : 'macos',
      status: typeof body.status === 'string' ? body.status.trim().slice(0, 24) : 'online',
      maxConcurrency: Math.max(1, Math.min(10, Number(body.maxConcurrency || 3) || 3)),
      activeIds: Array.isArray(body.activeIds) ? body.activeIds.slice(0, 20).map(String) : [],
      activeCount: Array.isArray(body.activeIds) ? Math.min(20, body.activeIds.length) : 0,
      capabilities: Array.isArray(body.capabilities) ? body.capabilities.slice(0, 20).map(String) : [],
      lastLog: typeof body.lastLog === 'string' ? body.lastLog.slice(0, 300) : '',
      lastSeenAt: nowIso
    };
    _runnerMemHeartbeats.set(runnerId, entry);
    // Throttle KV persistence to once per 180s to preserve KV free-tier daily write budget
    const nowMs = Date.now();
    let kvPersisted = false;
    if (nowMs - _lastRunnerKvPersistMs > 180000) {
      try {
        const existing = await kvReadJson(env, 'runner_heartbeats', {});
        existing[runnerId] = entry;
        await kvWriteJson(env, 'runner_heartbeats', existing);
        _lastRunnerKvPersistMs = nowMs;
        kvPersisted = true;
      } catch {
        // Never crash /heartbeat with 1101 if STATE_KV daily write quota or transient KV error occurs
        _lastRunnerKvPersistMs = nowMs;
      }
    }
    return response({ ok: true, runnerId, serverTime: nowIso, kvPersisted });
  }

  if (route === '/claim' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const runnerId = typeof body?.runnerId === 'string' && body.runnerId.trim() ? body.runnerId.trim().slice(0, 80) : '';
    if (!runnerId) return response({ error: 'INVALID_RUNNER', message: '缺少 runnerId' }, 400);
    const hostLabel = typeof body?.hostname === 'string' && body.hostname.trim() ? body.hostname.trim().slice(0, 80) : runnerId;
    const reclaim = Boolean(body?.reclaim);
    const maxSlots = Math.max(1, Math.min(5, Number(body.maxSlots || 1) || 1));
    const leaseSec = Math.max(60, Math.min(600, Number(body.leaseSec || 180) || 180));
    const nowMs = Date.now();
    const leaseExpiresAt = new Date(nowMs + leaseSec * 1000).toISOString();
    const { projects, overlay } = await loadMergedCanvasGdrive(env);
    const eligible = projects
      .filter(p => p.queueStatus === 'processing' && !p.needsApproval)
      .sort((a, b) => (a.queueOrder - b.queueOrder) || String(a.updatedAt).localeCompare(String(b.updatedAt)));
    const claimed = [];
    const nowIso = new Date().toISOString();
    for (const p of eligible) {
      if (claimed.length >= maxSlots) break;
      if (!canRunnerClaimProject(p, runnerId, nowMs, reclaim)) continue;
      const updated = buildClaimedProjectUpdate(p, runnerId, hostLabel, leaseExpiresAt, nowIso);
      overlay.upserts[p.id] = updated;
      claimed.push(updated);
    }
    if (claimed.length) await kvWriteJson(env, 'canvas_overlay', overlay);
    return response({ ok: true, runnerId, claimed });
  }

  if (route === '/report' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return response({ error: 'INVALID_JSON' }, 400); }
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!MEDIA_ID_RE.test(id)) return response({ error: 'INVALID_ID' }, 400);
    const { projects, overlay } = await loadMergedCanvasGdrive(env);
    const current = projects.find(p => p.id === id);
    if (!current) return response({ error: 'NOT_FOUND' }, 404);
    const updated = formatGdriveCanvasItem({
      ...current,
      stage: typeof body.stage === 'string' && CANVAS_STAGES.has(body.stage) ? body.stage : current.stage,
      status: typeof body.status === 'string' && body.status.trim() ? body.status.trim().slice(0, 40) : current.status,
      queueStatus: typeof body.queueStatus === 'string' && CANVAS_QUEUE_STATUSES.has(body.queueStatus) ? body.queueStatus : current.queueStatus,
      currentStep: typeof body.currentStep === 'string' && CANVAS_STEPS.has(body.currentStep) ? body.currentStep : current.currentStep,
      stepNote: typeof body.stepNote === 'string' ? body.stepNote.slice(0, 240) : current.stepNote,
      claimedBy: typeof body.claimedBy === 'string' ? body.claimedBy.slice(0, 80) : current.claimedBy,
      leaseExpiresAt: typeof body.leaseExpiresAt === 'string' ? body.leaseExpiresAt.slice(0, 40) : current.leaseExpiresAt,
      runnerState: typeof body.runnerState === 'string' ? body.runnerState.slice(0, 32) : current.runnerState,
      lastLog: typeof body.lastLog === 'string' ? body.lastLog.slice(0, 400) : current.lastLog,
      needsApproval: body.needsApproval !== undefined ? Boolean(body.needsApproval) : current.needsApproval,
      updatedAt: new Date().toISOString()
    });
    overlay.upserts[id] = updated;
    await kvWriteJson(env, 'canvas_overlay', overlay);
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
    version: 'v2026.12.09.20',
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
      version: 'v2026.12.09.20',
      endToEndFlow: [
        {
          step: '01 · 我发起需求',
          actor: '飞书发帖 / 1.1 爆款素材榜点「立即开跑」',
          storage: '飞书话题消息 + STATE_KV (v2db:canvas_overlay)',
          tone: 'feishu',
          detail: '你在飞书「视频制作分身」群发帖，或在爆款榜选中对标点「立即开跑」，系统幂等生成加工任务卡。'
        },
        {
          step: '02 · 巡检派单 / 入队',
          actor: 'patrol_board_gate.py / 1.2 待加工库',
          storage: '本机 patrol_board_state.json + STATE_KV',
          tone: 'kv',
          detail: '飞书每 10 分钟一帖一对话并行拉起，或本机执行器每 25s 从 /api/runner/claim 认领落盘任务单。'
        },
        {
          step: '03 · 10步加工与渲染',
          actor: '02 拉片 → 03 脚本 → 04 Gemini生图 → 05 Flow/60FPS → 06-09 配音混剪盲审',
          storage: '本机 ~/Desktop/视频生成/ & ~/Desktop/视频/runner-inbox/',
          tone: 'local',
          detail: '脚本、Gemini 首尾帧、Flow Veo 3.1 / Remotion 60FPS、MiniMax 男声与 FFmpeg -14.8 LUFS 终混在本机完成，盲审 <88 分打回重修。'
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
          name: '3. 10 步长方形圆环强制闭环与 Skill / BGM 挂载',
          summary: '1.1 爆款筛选（过滤短剧与无关实拍）→ 1.2 待加工排队 → 1.3 10 步长方形圆环全节点闭环 → 1.4 内容预览定版后入飞书留存表。',
          specs: ['10 步链路：入队 → 0积分拉片 → 脚本 → Gemini生图 → Flow/60FPS → 男声配音 → 2000首BGM → 混剪-14.8LUFS → 封面盲审≥88(不达标打回) → 预览', 'Skill 留痕：每片记录运用 Skill 并汇总至 /api/skills/leaderboard', 'BGM 硬规则：严禁程序合成杂乱音效，统一从 2000 首 CC 免费库选曲']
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
        name: '待加工库 & 加工中心流水线',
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
        kind: '1.3 加工中心音频底座',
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
    correction: '1.1 爆款素材榜与 1.2 待加工库已归位；加工中心直接呈现文生图/图生视频明细；移除我的产品与对话记录；代码仓库与 API 去假数据重构。',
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
        content: '# 个人工作台协同约定\n\n1. **1.1 爆款素材榜**：抓取并分类可做的 AI 话题爆款，一键选入待加工库。\n2. **1.2 待加工库**：只放选好排队等待制作的素材，放进来即进入制作队列。\n3. **1.3 加工中心**：清晰展示脚本、文生图、图生视频、配音混音每步进展与模型消耗。\n4. **1.4 内容预览**：成片走 Google Drive + Cloudflare 边缘流跨设备秒播，审片打点定版后再入飞书。'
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
