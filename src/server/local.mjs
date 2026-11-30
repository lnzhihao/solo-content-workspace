import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {resolve, relative, extname} from 'node:path';
import {LocalRepository} from '../data/local-repository.mjs';
import {createApiHandler} from '../api.mjs';

// Development-only loopback server. Do not expose this server to the internet.
const root=resolve('suishouji-preview'),dataDir=resolve('data'),host='127.0.0.1',port=8767,origin=`http://${host}:${port}`;
await mkdir(dataDir,{recursive:true});
const repository=new LocalRepository(resolve(dataDir,'workspace.sqlite'));repository.migrate();
const api=createApiHandler({repository,env:process.env,authenticate:async request=>request.method==='GET' || request.headers.get('origin')===origin});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webmanifest':'application/manifest+json'};
createServer(async(req,res)=>{try{
  const url=new URL(req.url,origin);
  if(url.pathname.startsWith('/api/')){
    if(!['GET','POST'].includes(req.method)){res.writeHead(405);return res.end();}
    const limit=url.pathname==='/api/workspace'?2000000:40000;const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>limit){res.writeHead(413);return res.end();}chunks.push(chunk);}
    const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})});
    const response=await api(request);res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()));
  }
  if(req.method!=='GET'){res.writeHead(405);return res.end();}
  const path=resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname))),rel=relative(root,path);
  if(rel.startsWith('..')||rel.includes(':')){res.writeHead(403);return res.end();}
  try{const data=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);}catch{res.writeHead(404);res.end('Not found');}
}catch{if(!res.headersSent)res.writeHead(500);res.end('Local server error');}}).listen(port,host,()=>console.log(`Local prototype: ${origin}`));
