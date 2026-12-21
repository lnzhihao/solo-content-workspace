import { fetchDouyinPosts, generateScript, ProviderError } from './providers.mjs';
import { collectPage } from './domain/collect-service.mjs';
import { summarizeConsumption } from './domain/consumption-ledger.mjs';

const json = (value, status = 200) => new Response(JSON.stringify(value), {status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
/** Integrator must provide verified server-side authentication; absent means deny. */
export function createApiHandler({authenticate, env = {}, fetcher = fetch, repository = null, getUsageSnapshot = null} = {}) {
  return async function handle(request) {
    const url = new URL(request.url);
    if (!['/api/status','/api/consumption/summary','/api/workspace','/api/collect/user-posts','/api/generate'].includes(url.pathname)) return json({error:'NOT_FOUND'},404);
    let permitted=false;try{permitted=typeof authenticate==='function' && Boolean(await authenticate(request));}catch{permitted=false;}
    if (!permitted) return json({error:'UNAUTHORIZED',message:'请先完成服务授权'},401);
    if (url.pathname === '/api/status') {
      if (request.method !== 'GET') return json({error:'METHOD_NOT_ALLOWED'},405);
      return json({everyinfra: Boolean(env.EVERYINFRA_API_KEY), bailian: Boolean(env.DASHSCOPE_API_KEY)});
    }
    if (url.pathname === '/api/consumption/summary') {
      if (request.method !== 'GET') return json({error:'METHOD_NOT_ALLOWED'},405);
      const snapshot = typeof getUsageSnapshot === 'function' ? await getUsageSnapshot() : null;
      const monthlyRaw = Number(url.searchParams.get('monthlyVideos') || 60);
      const monthlyVideos = Number.isFinite(monthlyRaw) && monthlyRaw > 0 ? Math.min(500, Math.round(monthlyRaw)) : 60;
      const summary = summarizeConsumption({ snapshot, monthlyVideos });
      return json({
        ok: true,
        ...summary,
        deepseekConfigured: Boolean((env.DEEPSEEK_API_KEY && String(env.DEEPSEEK_API_KEY).trim()) || snapshot?.localAssets?.deepseekConfigured),
        snapshot
      });
    }
    if(url.pathname==='/api/workspace'&&request.method==='GET')return repository?json(repository.loadWorkspace()):json({error:'STORAGE_NOT_CONFIGURED',message:'存储尚未接入'},503);
    if (request.method !== 'POST') return json({error:'METHOD_NOT_ALLOWED'},405);
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return json({error:'INVALID_CONTENT_TYPE'},415);
    const limit=url.pathname==='/api/workspace'?2000000:40000;const size=Number(request.headers.get('content-length')||0);
    if (size > limit) return json({error:'PAYLOAD_TOO_LARGE'},413);
    try {
      const text=await request.text();if(text.length>limit) return json({error:'PAYLOAD_TOO_LARGE'},413);
      let body;try{body=JSON.parse(text);}catch{return json({error:'INVALID_JSON',message:'请求数据格式错误'},400);}
      if (!body || typeof body!=='object' || Array.isArray(body)) return json({error:'INVALID_INPUT'},400);
      if(url.pathname==='/api/workspace'){
        if(!repository)return json({error:'STORAGE_NOT_CONFIGURED',message:'存储尚未接入'},503);
        try{return json({revision:repository.saveWorkspace(body.state,body.revision)});}catch(e){return e.message==='REVISION_CONFLICT'?json({error:'REVISION_CONFLICT',message:'数据已在其他页面变更，请先导出备份再刷新'},409):json({error:'INVALID_WORKSPACE',message:'保存失败，请检查内容和关联'},400);}
      }
      if(url.pathname==='/api/collect/user-posts') {
        if(!repository)return json({error:'STORAGE_NOT_CONFIGURED',message:'采集存储尚未接入'},503);
        const result=await collectPage({repo:repository,userId:body.userId,pageToken:body.pageToken,fetchPage:args=>fetchDouyinPosts({apiKey:env.EVERYINFRA_API_KEY,...args,fetcher})});
        return json({runId:result.runId,nextPageToken:result.nextPageToken,results:result.items.map(p=>({id:p.platformPostId,url:p.sourceUrl,title:p.title,text:p.description,like_count:p.metrics.likes,comment_count:p.metrics.comments,share_count:p.metrics.shares}))});
      }
      return json(await generateScript({apiKey:env.DASHSCOPE_API_KEY,model:env.QWEN_MODEL||'qwen3.7-plus',prompt:body.prompt,fetcher}));
    } catch(error) {
      if(error instanceof ProviderError){const status=error.code==='INVALID_INPUT'?400:error.code==='NOT_CONFIGURED'?503:502;return json({error:error.code,message:error.message},status);}
      return json({error:'INTERNAL_ERROR',message:'服务暂时不可用'},500);
    }
  };
}
