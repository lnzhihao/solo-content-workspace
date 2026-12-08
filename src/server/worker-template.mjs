const ASSETS = __ASSET_MAP__;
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
      .replace(/<title>[^<]*<\/title>/i, '<title>个人助理</title>')
      .replace('</head>', () => '<style id="workspace-sidebar-style">'+styles+'</style></head>')
      .replace('</body>', () => '<script data-workspace-origin="'+WORKSPACE_FRAME_ORIGIN+'">'+script+'</script></body>');
    return new Response(page,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
  }
  if(!url.pathname.startsWith('/api/'))return serveAsset(request,ASSETS[url.pathname==='/'?'/index.html':url.pathname]);
  if(url.pathname.startsWith('/api/v2/'))return response({error:'IDENTITY_NOT_CONFIGURED',message:'可信登录与实体存储尚未配置'},503);
  if(url.pathname.startsWith('/api/media/gdrive-stream/')) return handleGdriveStream(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-stream/'.length)));
  if(url.pathname.startsWith('/api/media/gdrive-thumb/')) return handleGdriveThumb(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-thumb/'.length)));
  if(!env.DB)return response({error:'STORAGE_NOT_CONFIGURED',message:'云端数据库尚未接入'},503);
  if(url.pathname === DOUYIN_PREFIX + '/callback' && request.method === 'GET') return handleDouyinCallback(request,env);
  if(url.pathname.startsWith('/api/media/')) return handleMedia(request,env,url);
  if(url.pathname.startsWith('/api/canvas/')) return handleCanvas(request,env,url);
  const workspace=request.headers.get('x-workspace-id')||'';
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspace))return response({error:'UNAUTHORIZED',message:'当前浏览器工作区未初始化'},401);
  if(request.method==='POST'&&request.headers.get('origin')!==url.origin)return response({error:'UNAUTHORIZED',message:'请求来源不匹配'},401);
  if(url.pathname.startsWith(DOUYIN_PREFIX + '/')) return handleDouyin(request,env,workspace.toLowerCase());
  if(url.pathname==='/api/status'&&request.method==='GET')return response({everyinfra:false,bailian:false,storage:true});
  if(['/api/collect/user-posts','/api/generate'].includes(url.pathname))return response({error:'NOT_CONFIGURED',message:url.pathname.includes('generate')?'模型服务尚未配置':'万有引擎服务尚未配置'},503);
  if(url.pathname!=='/api/workspace')return response({error:'NOT_FOUND'},404);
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
const MEDIA_STATUSES = new Set(['待审片', '已通过', '需修改', '已发布']);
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
    ['file_size_bytes', 'ALTER TABLE media_videos ADD COLUMN file_size_bytes INTEGER NOT NULL DEFAULT 0']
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

function mediaFormatVideo(row) {
  if (!row) return null;
  const storageProvider = row.storage_provider || 'd1';
  const videoFileId = row.video_file_id || '';
  const coverFileId = row.cover_file_id || '';
  const videoUrl = row.external_video_url || (videoFileId ? MEDIA_PREFIX + '/file/' + encodeURIComponent(videoFileId) : '');
  const coverUrl = row.external_cover_url || (coverFileId ? MEDIA_PREFIX + '/file/' + encodeURIComponent(coverFileId) : '');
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
  const range = request.headers.get('range');
  if (range) reqHeaders.set('range', range);

  let upstream;
  try {
    upstream = await fetch(target, { method: request.method, headers: reqHeaders, redirect: 'follow' });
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
    upstream = await fetch(target, { method: request.method, headers: { 'user-agent': 'Mozilla/5.0' }, redirect: 'follow' });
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
    const prevRow = await env.DB.prepare('SELECT video_file_id, cover_file_id FROM media_videos WHERE id=?').bind(id).first();
    const workDate = mediaDeriveWorkDate(body.workDate, id, null);
    const str = (v, max = 8000) => typeof v === 'string' ? v.slice(0, max) : '';
    await env.DB.prepare(
      'INSERT INTO media_videos(id,title,group_name,status,video_file_id,cover_file_id,duration_text,spec_text,douyin_title,douyin_body,douyin_tags,xhs_title,xhs_body,xhs_tags,notes,source_path,work_date,storage_provider,external_video_url,external_cover_url,external_download_url,file_size_bytes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET title=excluded.title,group_name=excluded.group_name,status=excluded.status,video_file_id=excluded.video_file_id,cover_file_id=excluded.cover_file_id,duration_text=excluded.duration_text,spec_text=excluded.spec_text,douyin_title=excluded.douyin_title,douyin_body=excluded.douyin_body,douyin_tags=excluded.douyin_tags,xhs_title=excluded.xhs_title,xhs_body=excluded.xhs_body,xhs_tags=excluded.xhs_tags,notes=excluded.notes,source_path=excluded.source_path,work_date=excluded.work_date,storage_provider=excluded.storage_provider,external_video_url=excluded.external_video_url,external_cover_url=excluded.external_cover_url,external_download_url=excluded.external_download_url,file_size_bytes=excluded.file_size_bytes,updated_at=CURRENT_TIMESTAMP'
    ).bind(
      id, title, groupName, status, videoFileId, coverFileId,
      str(body.durationText, 40), str(body.specText, 120),
      str(body.douyinTitle, 300), str(body.douyinBody, 4000), str(body.douyinTags, 500),
      str(body.xhsTitle, 300), str(body.xhsBody, 4000), str(body.xhsTags, 500),
      str(body.notes, 4000), str(body.sourcePath, 400), workDate,
      storageProvider, str(externalVideoUrl, 500), str(externalCoverUrl, 500), str(externalDownloadUrl, 500), fileSizeBytes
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
      await env.DB.prepare(
        'UPDATE media_videos SET title=?,group_name=?,status=?,work_date=?,notes=?,douyin_title=?,douyin_body=?,douyin_tags=?,xhs_title=?,xhs_body=?,xhs_tags=?,updated_at=CURRENT_TIMESTAMP WHERE id=?'
      ).bind(
        nextTitle, nextGroup, nextStatus, nextWorkDate, strOr(body.notes, existing.notes),
        strOr(body.douyinTitle, existing.douyin_title, 300), strOr(body.douyinBody, existing.douyin_body), strOr(body.douyinTags, existing.douyin_tags, 500),
        strOr(body.xhsTitle, existing.xhs_title, 300), strOr(body.xhsBody, existing.xhs_body), strOr(body.xhsTags, existing.xhs_tags, 500),
        id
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
const CANVAS_STAGES = new Set(['queued', 'brief', 'script', 'image', 'video', 'post', 'done']);
const CANVAS_QUEUE_STATUSES = new Set(['queued', 'processing', 'waiting_review', 'paused', 'completed']);
const CANVAS_STEPS = new Set(['queued', 'script', 'image', 'video', 'post', 'done']);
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
      aspect: typeof body.aspect === 'string' ? body.aspect.slice(0, 20) : '9:16',
      benchmark: typeof body.benchmark === 'string' ? body.benchmark.slice(0, 500) : '',
      productName: typeof body.productName === 'string' ? body.productName.slice(0, 120) : '',
      voiceSpec: typeof body.voiceSpec === 'string' ? body.voiceSpec.slice(0, 200) : '',
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 4000) : '',
      gates,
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
