import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const context={URL};vm.createContext(context);
vm.runInContext(await readFile(new URL('../suishouji-preview/ip/data-utils.js',import.meta.url),'utf8'),context);
const u=context.DataWorkbenchUtils;
const rows=[{id:'zero',title:'零值',platform:'抖音',account:'A',likes:0,comments:null,shares:null},{id:'unknown',title:'未知',platform:'抖音',account:'B',likes:null,comments:null,shares:null},{id:'high',title:'高值',platform:'小红书',account:'A',likes:12,comments:0,shares:null}];
test('zero is measured and unknown does not match minimum zero',()=>{
 assert.equal(u.filterPosts(rows,{minimum:'0'}).map(x=>x.id).join(','),'zero,high');
 assert.equal(u.filterPosts(rows,{metric:'unknown'}).map(x=>x.id).join(','),'unknown');
 assert.equal(u.filterPosts(rows,{metric:'measured',platform:'抖音',account:'A'}).length,1);
 assert.equal(u.filterPosts(rows,{query:'零值'}).length,1);
 assert.equal(u.filterPosts(rows,{minimum:'1'}).length,1);
 assert.equal(u.filterPosts(rows,{sort:'likes'}).map(x=>x.id).join(','),'high,zero,unknown');
});
test('CSV preserves empty unknown, escapes quotes and neutralizes formulas',()=>{
 const csv=u.toCSV([{title:'=SUM(1,2)',platform:'抖音',account:'"A"',likes:0,comments:null,shares:2,sourceUrl:'https://example.com'}]);
 assert.ok(csv.startsWith('\ufeff'));
 assert.ok(csv.includes('"\'=SUM(1,2)"'));
 assert.ok(csv.includes('"""A"""'));
 assert.ok(csv.includes('"0","","2"'));
});
test('homepage URLs exclude unsafe schemes and credentials',()=>{
 assert.equal(u.safeURL('javascript:alert(1)'),null);
 assert.equal(u.safeURL('https://u:p@example.com'),null);
 assert.equal(u.safeURL('https://example.com?access_token=x'),null);
 assert.equal(u.safeURL('https://example.com/?api-key=x'),null);
 assert.equal(u.safeURL(' https://example.com/u/1 '),'https://example.com/u/1');
});
test('reference accounts stay separate from publishing accounts and ordinary resources',()=>{
 assert.equal(u.referenceAccounts([{id:'a',type:'对标账号'},{id:'b',type:'API 接口'}]).length,1);
 assert.equal(u.postCount(rows,{name:'A',platform:'抖音'}),1);
});

test('reference accounts use existing resource snapshot and retain platform and homepage on reload',async()=>{
 const template=(await readFile(new URL('../src/server/worker-template.mjs',import.meta.url),'utf8')).replace('__ASSET_MAP__','{}');
 const worker=(await import(`data:text/javascript;base64,${Buffer.from(template).toString('base64')}`)).default;
 let stored;
 const DB={prepare(sql){let args;return {bind(...values){args=values;return this;},async first(){return stored || null;},async run(){if(sql.startsWith('INSERT')){stored={revision:1,state_json:args[1]};return {meta:{changes:1}};}return {meta:{changes:0}};}};}};
 const state={accounts:[],drafts:[],jobs:[],resources:[{id:'ref-a',type:'对标账号',name:'测试账号',platform:'抖音',purpose:'https://example.com/account',focus:'测试方向'}],notes:[],projects:[],projectItems:[],handoffs:[],referencePosts:rows.map(x=>({...x,sourceUrl:'https://example.com/'+x.id}))};
 const headers={'x-workspace-id':'12345678-1234-4123-8123-123456789abc','content-type':'application/json',origin:'https://preview.example'};
 const saved=await worker.fetch(new Request('https://preview.example/api/workspace',{method:'POST',headers,body:JSON.stringify({revision:0,state})}),{DB});assert.equal(saved.status,200);
 const result=await (await worker.fetch(new Request('https://preview.example/api/workspace',{headers}),{DB})).json();
 assert.equal(result.accounts.length,0);assert.equal(result.resources[0].platform,'抖音');assert.equal(result.resources[0].purpose,'https://example.com/account');assert.equal(result.referencePosts[0].likes,0);assert.equal(result.referencePosts[1].likes,null);
});

test('built data page serves all module dependencies and keeps site branding',async()=>{
 const worker=(await import('../build/online-worker.mjs?data-assets')).default;
 const html=await (await worker.fetch(new Request('https://preview.example/ip/index.html'),{})).text();
 assert.ok(html.includes('<title>内容中台</title>'));
 assert.ok(html.includes('href="app-bundle.css"'));
 assert.ok(html.includes('src="app-bundle.js"'));
 const bundleCssRes=await worker.fetch(new Request('https://preview.example/ip/app-bundle.css'),{});
 assert.equal(bundleCssRes.status,200);
 assert.ok((await bundleCssRes.text()).length>100);
 const bundleJsRes=await worker.fetch(new Request('https://preview.example/ip/app-bundle.js'),{});
 assert.equal(bundleJsRes.status,200);
 const bundleJs=await bundleJsRes.text();
 const dataUtilsPos=bundleJs.indexOf('globalThis.DataWorkbenchUtils = (() => {');
 const dataWorkbenchPos=bundleJs.indexOf('/* Data-only composition; retains referencePosts');
 assert.ok(dataUtilsPos!==-1&&dataWorkbenchPos!==-1&&dataUtilsPos<dataWorkbenchPos);
 for(const asset of ['data-utils.js','data-workbench.js','data-workbench.css']) {
  const response=await worker.fetch(new Request('https://preview.example/ip/'+asset),{});
  assert.equal(response.status,200);
  assert.ok((await response.text()).length>100);
 }
});

test('benchmark boards serve real covers for user-sent items and enforce 9:16 video-preview parity',async()=>{
 const worker=(await import('../build/online-worker.mjs?benchmark-covers')).default;
 for(const frame of ['feishulaomao01.webp','feishubigao02.webp','feishuxinlengleng03.webp','feishujinxu04.webp','feishuskills05.webp','feishuworkflow06.webp']){
  const res=await worker.fetch(new Request('https://preview.example/ip/frames/'+frame),{});
  assert.equal(res.status,200,frame+' should be bundled and served');
  assert.equal(res.headers.get('content-type'),'image/webp');
 }
 const dwJs=await (await worker.fetch(new Request('https://preview.example/ip/data-workbench.js'),{})).text();
 assert.ok(dwJs.includes('/ip/frames/feishulaomao01.webp'));
 assert.ok(dwJs.includes('data-us-preview'));
 assert.ok(dwJs.includes('creator-rich-card'));
 assert.ok(dwJs.includes('data-cloud-preview'));
 const dwCss=await (await worker.fetch(new Request('https://preview.example/ip/data-workbench.css'),{})).text();
 assert.ok(dwCss.includes('aspect-ratio:9/16')||dwCss.includes('aspect-ratio: 9 / 16'));
 assert.ok(dwCss.includes('is-landscape'));
 const pcJs=await (await worker.fetch(new Request('https://preview.example/ip/processing-center.js'),{})).text();
 assert.ok(pcJs.includes('openBenchmarkPreviewDialog'));
 assert.ok(pcJs.includes('data-bm-preview'));
 const pcCss=await (await worker.fetch(new Request('https://preview.example/ip/processing-center.css'),{})).text();
 assert.ok(pcCss.includes('aspect-ratio:9/16')||pcCss.includes('aspect-ratio: 9 / 16'));
 assert.ok(pcCss.includes('#pc-bm-preview-dialog'));
});
