import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const source=(await readFile(new URL('../src/server/worker-template.mjs',import.meta.url),'utf8')).replace('__ASSET_MAP__',()=>JSON.stringify({'/ip/sidebar.css':{body:'/* sidebar */'},'/workspace-shell.js':{body:'/* shell $& */'}}));
const worker=(await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)).default;
test('root shell uses the fixed original Worker and retains original html',async()=>{const old=globalThis.fetch;let target;globalThis.fetch=async url=>{target=String(url);return new Response('<html><head><title>随手记</title></head><body><main>原站</main></body></html>',{headers:{'content-type':'text/html'}})};try{const r=await worker.fetch(new Request('https://suishouji.wang/'),{}),html=await r.text();assert.equal(target,'https://suishouji.duibiao-ads.workers.dev/');assert.match(html,/<title>内容中台<\/title>/);assert.match(html,/原站/);assert.match(html,/data-workspace-origin="https:\/\/work\.suishouji\.wang"/);assert.ok(html.includes("/* shell $& */"));assert.ok(html.includes("/* sidebar */"));assert.equal(r.status,200);}finally{globalThis.fetch=old;}});

test('official shell opens the distribution URL on load and handles schedule and home hash changes',async()=>{
  const {runInNewContext}=await import('node:vm');
  const routes=await readFile(new URL('../suishouji-preview/ip/route-host.js',import.meta.url),'utf8');
  const script=routes+'\n'+await readFile(new URL('../online/workspace-shell.js',import.meta.url),'utf8');
  const location=new URL('https://suishouji.wang/?campaign=one#distribution');
  const window=new EventTarget();
  let timeout;
  window.scrollTo=()=>{};window.setTimeout=fn=>{timeout=fn;return 1;};window.clearTimeout=()=>{timeout=undefined;};
  const messages=[];
  const surfaces=new Map();
  class Element extends EventTarget {
    dataset={};
    classList={set:new Set(),add(c){this.set.add(c);},remove(c){this.set.delete(c);},toggle(c,f){if(f===undefined){if(this.set.has(c))this.set.delete(c);else this.set.add(c);}else if(f)this.set.add(c);else this.set.delete(c);},contains(c){return this.set.has(c);}};
    hidden=false;
    append(){} before(){} setAttribute(){} removeAttribute(){}
    hasAttribute(name){return name==='src' && Boolean(this.src);}
    querySelector(selector){return surfaces.get(selector) || null;}
    querySelectorAll(s){return this.id==='content-workspace-navigation' && s==='[data-workspace-view]' ? [{dataset:{workspaceView:'distribution'}}] : [];}
  }
  const document=new Element();
  document.head=new Element();
  document.body=new Element();
  document.currentScript={src:'https://solo-content-workspace.duibiao-ads.workers.dev/workspace-shell.js'};
  const shell=new Element();
  document.getElementById=(name)=>name==='shell'?shell:null;
  for (const selector of ['main','#nav','#home']) surfaces.set(selector,new Element());
  let frame;
  const created=[];
  document.createElement=tag=>{
    const node=new Element();created.push(node);
    if(tag==='iframe'){
      frame=node;
      node.contentWindow={postMessage(value){messages.push(value.view);}};
    }
    return node;
  };
  const history={replaceState(_data,_title,url){location.href=new URL(url,location).href;}};
  runInNewContext(script,{document,window,history,location,URL,URLSearchParams,matchMedia:()=>new EventTarget()});
  assert.equal(new URL(frame.src).searchParams.get('view'),'distribution');
  assert.ok(frame.allow.includes('web-share https://solo-content-workspace.duibiao-ads.workers.dev'));
  assert.equal(location.hash,'#distribution');
  const recovery=created.find(node=>node.id==='workspace-connection');
  assert.equal(recovery.hidden,true);
  timeout();
  assert.equal(recovery.hidden,false);
  const event=(source,origin)=>Object.assign(new Event('message'),{source,origin,data:{type:'workspace:view-changed',revision:1,view:'distribution',tab:'',restored:true}});
  window.dispatchEvent(event({},'https://solo-content-workspace.duibiao-ads.workers.dev'));
  assert.equal(recovery.hidden,false);
  window.dispatchEvent(event(frame.contentWindow,'https://solo-content-workspace.duibiao-ads.workers.dev'));
  assert.equal(recovery.hidden,true);
  assert.equal(timeout,undefined);

  function changeHash(hash){location.hash=hash;window.dispatchEvent(new Event('hashchange'));}
  changeHash('#schedule');
  assert.ok(frame.hidden);
  changeHash('#distribution');
  assert.equal(messages.at(-1),'distribution');
  assert.equal(frame.hidden,false);
  changeHash('');
  assert.equal(messages.at(-1),'data');
  assert.equal(location.search,'?campaign=one');
});

test('an unavailable legacy homepage leads to the standalone workbench', async () => {
  const original = globalThis.fetch;
  try {
    for (const get of [async()=>new Response('unavailable',{status:502}),async()=>new Response('invalid'),async()=>{throw new Error('offline');}]) {
      globalThis.fetch=get;
      const result=await worker.fetch(new Request('https://suishouji.wang/'),{});
      assert.equal(result.status,302);
      assert.equal(result.headers.get('location'),'https://work.suishouji.wang/');
    }
  } finally { globalThis.fetch=original; }
});

test('portfolio shortcut redirects to standalone #portfolio view', async () => {
  const result = await worker.fetch(new Request('https://suishouji.wang/portfolio'), {});
  assert.equal(result.status, 302);
  assert.equal(result.headers.get('location'), 'https://suishouji.wang/#portfolio');
});

test('bare root shows 2-option entry portal and #portfolio enters standalone full-width mode', async () => {
  const {runInNewContext} = await import('node:vm');
  const routes = await readFile(new URL('../suishouji-preview/ip/route-host.js', import.meta.url), 'utf8');
  const script = routes + '\n' + await readFile(new URL('../online/workspace-shell.js', import.meta.url), 'utf8');
  const location = new URL('https://suishouji.wang/');
  const window = new EventTarget();
  window.scrollTo = () => {}; window.setTimeout = () => 1; window.clearTimeout = () => {};
  const surfaces = new Map();
  class Element extends EventTarget {
    dataset = {};
    classList = { set: new Set(), add(c){this.set.add(c);}, remove(c){this.set.delete(c);}, toggle(c,f){if(f)this.set.add(c);else this.set.delete(c);}, contains(c){return this.set.has(c);} };
    hidden = false;
    append(){} before(){} setAttribute(){} removeAttribute(){}
    hasAttribute(name){return name==='src' && Boolean(this.src);}
    querySelector(selector){return surfaces.get(selector) || null;}
    querySelectorAll(){return [];}
  }
  const document = new Element();
  document.head = new Element();
  document.body = new Element();
  document.currentScript = { src: 'https://solo-content-workspace.duibiao-ads.workers.dev/workspace-shell.js' };
  const shell = new Element();
  document.getElementById = name => name === 'shell' ? shell : null;
  for (const selector of ['main', '#nav', '#home']) surfaces.set(selector, new Element());
  const created = [];
  document.createElement = tag => {
    const node = new Element();
    created.push(node);
    if (tag === 'iframe') node.contentWindow = { postMessage(){} };
    return node;
  };
  const history = { replaceState(_d, _t, u){ location.href = new URL(u, location).href; }, pushState(_d, _t, u){ location.href = new URL(u, location).href; } };
  runInNewContext(script, { document, window, history, location, URL, URLSearchParams, matchMedia: () => new EventTarget() });
  const portal = created.find(n => n.id === 'pa-portal-gate');
  assert.ok(portal, 'portal gate exists');
  assert.equal(portal.hidden, true);
  assert.equal(document.body.classList.contains('pa-portfolio-standalone'), false);
  location.hash = '#portfolio';
  window.dispatchEvent(new Event('hashchange'));
  assert.equal(portal.hidden, true);
  assert.equal(document.body.classList.contains('pa-portfolio-standalone'), true);
});

test('sidebar navigation retains dashboard items (including processing-backlog, script-factory and processing-center) plus skills and system-records groups', async () => {
  const expectedLabels = [
    '爆款素材榜', '待加工库', '剧本加工厂', '视频加工厂', '样片审核', '成片待发布', '排期发布', '手机操控',
    '技能中心', 'Skill 仓库', '代码仓库', 'API 接口',
    '系统记录', '系统日志', '我的画像'
  ];
  const excludedLabels = ['选题排期', '分步合成', '内容生成', '平台分发', '我的产品', '对话记录'];

  const shellSource = await readFile(new URL('../online/workspace-shell.js', import.meta.url), 'utf8');
  const navMatch = shellSource.match(/navigation\.innerHTML = `([\s\S]*?)`;/);
  assert.ok(navMatch, 'workspace-shell navigation template found');
  const navHtml = navMatch[1];
  for (const label of expectedLabels) {
    assert.ok(navHtml.includes(label), `workspace-shell includes ${label}`);
  }
  assert.ok(navHtml.indexOf('爆款素材榜') < navHtml.indexOf('待加工库'));
  assert.ok(navHtml.indexOf('待加工库') < navHtml.indexOf('剧本加工厂'));
  assert.ok(navHtml.indexOf('剧本加工厂') < navHtml.indexOf('视频加工厂'));
  assert.ok(navHtml.indexOf('视频加工厂') < navHtml.indexOf('样片审核'));
  assert.ok(navHtml.indexOf('样片审核') < navHtml.indexOf('成片待发布'));
  assert.ok(navHtml.indexOf('成片待发布') < navHtml.indexOf('排期发布'));
  assert.ok(navHtml.indexOf('排期发布') < navHtml.indexOf('手机操控'));
  for (const removed of excludedLabels) {
    assert.equal(navHtml.includes(removed), false, `workspace-shell excludes ${removed}`);
  }

  const indexHtml = await readFile(new URL('../online/index.html', import.meta.url), 'utf8');
  const siteNavMatch = indexHtml.match(/<nav id="site-nav"[\s\S]*?<\/nav>/);
  assert.ok(siteNavMatch, 'online index site-nav found');
  const siteNav = siteNavMatch[0];
  for (const label of expectedLabels) {
    assert.ok(siteNav.includes(label), `online/index.html includes ${label}`);
  }
  assert.ok(siteNav.indexOf('爆款素材榜') < siteNav.indexOf('待加工库'));
  assert.ok(siteNav.indexOf('待加工库') < siteNav.indexOf('剧本加工厂'));
  assert.ok(siteNav.indexOf('剧本加工厂') < siteNav.indexOf('视频加工厂'));
  assert.ok(siteNav.indexOf('视频加工厂') < siteNav.indexOf('样片审核'));
  assert.ok(siteNav.indexOf('样片审核') < siteNav.indexOf('成片待发布'));
  assert.ok(siteNav.indexOf('成片待发布') < siteNav.indexOf('排期发布'));
  assert.ok(siteNav.indexOf('排期发布') < siteNav.indexOf('手机操控'));
  for (const removed of excludedLabels) {
    assert.equal(siteNav.includes(removed), false, `online/index.html excludes ${removed}`);
  }
});
