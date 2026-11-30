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
  if(request.method==='GET'&&url.hostname==='suishouji.wang'&&url.pathname==='/'){
    const old=await fetch('https://suishouji.duibiao-ads.workers.dev/');
    if(!old.ok)return new Response('旧随手记暂时不可用，请稍后重试',{status:502});
    const html=await old.text();if(!html.includes('</body>'))return new Response('旧随手记页面格式异常',{status:502});
    const page = html
      .replace(/<title>[^<]*<\/title>/i, '<title>个人助理</title>')
      .replace('</body>', '<script src="https://solo-content-workspace.duibiao-ads.workers.dev/workspace-shell.js"></script></body>');
    return new Response(page,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
  }
  if(!url.pathname.startsWith('/api/'))return serveAsset(request,ASSETS[url.pathname==='/'?'/index.html':url.pathname]);
  if(url.pathname.startsWith('/api/v2/'))return response({error:'IDENTITY_NOT_CONFIGURED',message:'可信登录与实体存储尚未配置'},503);
  if(!env.DB)return response({error:'STORAGE_NOT_CONFIGURED',message:'云端数据库尚未接入'},503);
  const workspace=request.headers.get('x-workspace-id')||'';
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspace))return response({error:'UNAUTHORIZED',message:'当前浏览器工作区未初始化'},401);
  if(request.method==='POST'&&request.headers.get('origin')!==url.origin)return response({error:'UNAUTHORIZED',message:'请求来源不匹配'},401);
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
