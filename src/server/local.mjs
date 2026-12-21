import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {resolve, relative, extname} from 'node:path';
import {LocalRepository} from '../data/local-repository.mjs';
import {createApiHandler} from '../api.mjs';
import {createEntityApi} from '../security/entity-api.mjs';
import {EntityMigration} from '../data/entity-migration.mjs';
import {EntityWorkspace} from '../data/entity-workspace.mjs';

// Development-only loopback server. Do not expose this server to the internet.
const root=resolve('suishouji-preview'),dataDir=resolve(process.env.SOLO_DEV_DATA_DIR||'data'),host='127.0.0.1',port=Number(process.env.SOLO_DEV_PORT||8767);
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('SOLO_DEV_PORT must be between 1024 and 65535');
const origin=`http://${host}:${port}`;
await mkdir(dataDir,{recursive:true});
const repository=new LocalRepository(resolve(dataDir,'workspace.sqlite'));repository.migrate();
async function readLocalUsageSnapshot(){try{return JSON.parse(await readFile(resolve('..','..','ai-usage-snapshot.json'),'utf8'));}catch{return null;}}
const api=createApiHandler({repository,env:process.env,getUsageSnapshot:readLocalUsageSnapshot,authenticate:async request=>request.method==='GET' || request.headers.get('origin')===origin});
// The trusted identity provider is intentionally absent; v2 remains fail-closed.
const entityApi=createEntityApi({migration:new EntityMigration(repository.db),workspace:new EntityWorkspace(repository.db)});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webmanifest':'application/manifest+json'};
const pilotFiles={
  '/ip/pilot.mp4':{path:resolve('assets/pilot/aji-sample.mp4'),type:'video/mp4'},
  '/ip/pilot.srt':{path:resolve('assets/pilot/aji-sample.srt'),type:'application/x-subrip; charset=utf-8'},
};
createServer(async(req,res)=>{try{
  const url=new URL(req.url,origin);
  if(url.pathname.startsWith('/api/')){
    if(!['GET','POST'].includes(req.method)){res.writeHead(405);return res.end();}
    const limit=url.pathname==='/api/workspace'?2000000:40000;const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>limit){res.writeHead(413);return res.end();}chunks.push(chunk);}
    const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})});
    const response=await (url.pathname.startsWith('/api/v2/')?entityApi(request):api(request));res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()));
  }
  if(req.method!=='GET'){res.writeHead(405);return res.end();}
  if(Object.hasOwn(pilotFiles,url.pathname)){
    const pilot=pilotFiles[url.pathname];
    const body=await readFile(pilot.path);
    res.writeHead(200,{'Content-Type':pilot.type,'Content-Length':body.length,'Cache-Control':'no-store'});
    return res.end(body);
  }
  const path=resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname))),rel=relative(root,path);
  if(rel.startsWith('..')||rel.includes(':')){res.writeHead(403);return res.end();}
  try{const data=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);}catch{res.writeHead(404);res.end('Not found');}
}catch{if(!res.headersSent)res.writeHead(500);res.end('Local server error');}}).listen(port,host,()=>console.log(`Local prototype: ${origin}`));
