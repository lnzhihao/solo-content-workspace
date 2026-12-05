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
      .replace('</body>', () => '<script data-workspace-origin="'+DOUYIN_WORKER_ORIGIN+'">'+script+'</script></body>');
    return new Response(page,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
  }
  if(!url.pathname.startsWith('/api/'))return serveAsset(request,ASSETS[url.pathname==='/'?'/index.html':url.pathname]);
  if(url.pathname.startsWith('/api/v2/'))return response({error:'IDENTITY_NOT_CONFIGURED',message:'可信登录与实体存储尚未配置'},503);
  if(!env.DB)return response({error:'STORAGE_NOT_CONFIGURED',message:'云端数据库尚未接入'},503);
  if(url.pathname === DOUYIN_PREFIX + '/callback' && request.method === 'GET') return handleDouyinCallback(request,env);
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
