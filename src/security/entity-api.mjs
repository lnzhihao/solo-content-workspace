const json=(body,status)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
/** verifyIdentity must validate a real server-side session; no default verifier exists. */
export function createEntityApi({verifyIdentity,migration,workspace}={}){
  return async request=>{
    if(typeof verifyIdentity!=='function')return json({error:'IDENTITY_NOT_CONFIGURED',message:'可信登录尚未配置'},503);
    let identity;try{identity=await verifyIdentity(request);}catch{return json({error:'UNAUTHORIZED'},401);}
    if(!identity||typeof identity.principalId!=='string'||!identity.principalId)return json({error:'UNAUTHORIZED'},401);
    const url=new URL(request.url);
    if(url.pathname==='/api/v2/identity'&&request.method==='GET')return json({authenticated:true},200);
    const notes=/^\/api\/v2\/workspaces\/([a-zA-Z0-9_-]{1,100})\/notes(?:\/([a-zA-Z0-9_-]{1,100}))?$/.exec(url.pathname);
    if(notes){
      try{
        if(!workspace)return json({error:'STORAGE_NOT_CONFIGURED'},503);
        const args={principalId:identity.principalId,workspaceId:notes[1]};
        if(request.method==='GET'&&!notes[2])return json({notes:workspace.listNotes(args)},200);
        if(request.method!=='POST'||!notes[2])return json({error:'METHOD_NOT_ALLOWED'},405);
        if(request.headers.get('origin')!==url.origin)return json({error:'ORIGIN_MISMATCH'},403);
        if(!(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))return json({error:'INVALID_CONTENT_TYPE'},415);
        let body;try{const raw=await request.text();if(raw.length>20000)return json({error:'PAYLOAD_TOO_LARGE'},413);body=JSON.parse(raw);}catch{return json({error:'INVALID_JSON'},400);}
        return json(workspace.updateNote({...args,noteId:notes[2],version:body?.version,text:body?.text}),200);
      }catch(error){const code=['FORBIDDEN','NOT_FOUND','VERSION_CONFLICT','INVALID_INPUT'].includes(error?.message)?error.message:'INTERNAL_ERROR';return json({error:code},code==='FORBIDDEN'?403:code==='NOT_FOUND'?404:code==='VERSION_CONFLICT'?409:code==='INVALID_INPUT'?400:500);}
    }
    const match=/^\/api\/v2\/workspaces\/([a-zA-Z0-9_-]{1,100})\/snapshot\/(preview|import|rollback)$/.exec(url.pathname);
    if(!match)return json({error:'NOT_FOUND'},404);
    if(request.method!=='POST')return json({error:'METHOD_NOT_ALLOWED'},405);
    if(request.headers.get('origin')!==url.origin)return json({error:'ORIGIN_MISMATCH'},403);
    if(!(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))return json({error:'INVALID_CONTENT_TYPE'},415);
    let body;try{const raw=await request.text();if(raw.length>4096)return json({error:'PAYLOAD_TOO_LARGE'},413);body=JSON.parse(raw);}catch{return json({error:'INVALID_JSON'},400);}
    try {const args={principalId:identity.principalId,workspaceId:match[1],sourceId:body?.sourceId};
      const result=match[2]==='preview'?migration.preview(args):match[2]==='import'?migration.commit({...args,revision:body?.revision,digest:body?.digest}):migration.rollback({...args,digest:body?.digest});return json(result,200);
    }catch(error){const code=['FORBIDDEN','INVALID_SOURCE','SOURCE_NOT_FOUND','INVALID_SNAPSHOT','SOURCE_CHANGED','TARGET_NOT_EMPTY','IMPORT_NOT_FOUND','ENTITY_CHANGED'].includes(error?.message)?error.message:'INTERNAL_ERROR';const status=code==='FORBIDDEN'?403:['SOURCE_NOT_FOUND','IMPORT_NOT_FOUND'].includes(code)?404:['SOURCE_CHANGED','TARGET_NOT_EMPTY','ENTITY_CHANGED'].includes(code)?409:code==='INTERNAL_ERROR'?500:400;return json({error:code},status);}
  };
}
