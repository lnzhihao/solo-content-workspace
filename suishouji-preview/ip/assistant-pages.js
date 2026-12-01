(() => {
  const get = id => document.getElementById(id);
  const profileKey = 'personal-assistant.profile.v1';
  const fields = {goal:'当前目标',style:'表达与工作偏好',correction:'最近纠正过的理解'};
  const profile = get('profile');
  profile.innerHTML = '<div class="panel assistant-section"><h2>给 AI 的协作说明</h2><p>保存在此浏览器。复制 Skill 任务时，可选择附上已确认的画像。</p><form id="profile-form">'+Object.entries(fields).map(([id,name])=>'<label>'+name+'<textarea name="'+id+'" maxlength="1800"></textarea></label>').join('')+'<button class="primary">保存我的画像</button></form><p role="status" id="profile-status"></p></div>';
  const form=get('profile-form');
  function readProfile(){try{return JSON.parse(localStorage.getItem(profileKey)||'{}')||{};}catch{return {};}}
  const saved=readProfile();
  for(const key of Object.keys(fields))form.elements[key].value=saved[key]||'';
  const versionText=p=>p.version?'已保存第 '+p.version+' 版 · '+new Date(p.updatedAt).toLocaleString('zh-CN'):'尚未填写';
  get('profile-status').textContent=versionText(saved);
  form.onsubmit=e=>{
    e.preventDefault();const old=readProfile(), values=Object.fromEntries(new FormData(form));
    for(const key of Object.keys(fields))values[key]=values[key].trim();
    if(Object.keys(fields).every(key=>(old[key]||'')===values[key])){get('profile-status').textContent='已是当前版本';return;}
    const next={...values,version:(Number(old.version)||0)+1,updatedAt:new Date().toISOString()};
    try{localStorage.setItem(profileKey,JSON.stringify(next));get('profile-status').textContent=versionText(next);}catch{get('profile-status').textContent='保存失败，请检查浏览器存储。';}
  };
  get('agents').append(MatrixBoard.createWorkflows());
  const products=get('products');
  products.innerHTML='<section class="panel"><div class="list" id="product-list"></div><details class="product-add"><summary>添加产品</summary><form id="product-form"><label>产品名称<input name="name" maxlength="100" required></label><label>产品链接<input type="url" name="url" maxlength="1000" required placeholder="https://"></label><button class="primary">保存产品</button><p role="status" id="product-feedback"></p></form></details></section>';
  function productLink(value){
    try {const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password ? u.href : '';} catch {return '';}
  }
  function renderProducts(){
    const rows=state.resources.filter(r=>r.type==='产品');
    get('product-list').innerHTML=rows.map(r=>{
      const url=productLink(r.purpose);
      return '<div class="row"><strong>'+esc(r.name)+'</strong>'+(url?'<a class="secondary" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">打开产品 ↗</a>':'')+'</div>';
    }).join('')||'<p class="empty">还没有产品</p>';
  }
  get('product-form').onsubmit=e=>{
    e.preventDefault();const form=e.currentTarget,name=form.elements.name.value.trim(),url=productLink(form.elements.url.value);
    const feedback=get('product-feedback');
    if(!name||!url){feedback.textContent='请填写产品名称和有效的网址';return;}
    if(state.resources.some(r=>r.type==='产品'&&productLink(r.purpose)===url)){feedback.textContent='这个产品链接已保存';return;}
    state.resources.push({id:crypto.randomUUID(),type:'产品',name,purpose:url,status:'已记录',updatedAt:new Date().toISOString()});
    save();renderProducts();form.reset();feedback.textContent='已保存产品';
  };
  document.querySelector('.nav[data-view="products"]').addEventListener('click',renderProducts);
  document.addEventListener('workspace-loaded',renderProducts);
  renderProducts();
  const endpoints=[
    ['GET','/api/status','查看服务状态'],
    ['GET','/api/workspace','读取当前工作区'],
    ['POST','/api/workspace','按版本保存工作区'],
    ['POST','/api/collect/user-posts','采集作品 · 待配置'],
    ['POST','/api/generate','生成内容 · 待配置']
  ];
  get('apis').innerHTML='<div class="panel"><table class="api-table"><thead><tr><th>方法</th><th>路径</th><th>用途</th></tr></thead><tbody>'+
    endpoints.map(([method,path,purpose])=>'<tr><td>'+method+'</td><td><code>'+path+'</code></td><td>'+purpose+'</td></tr>').join('')+'</tbody></table></div>';
  const skills=get('skills');
  skills.innerHTML='<div class="data-tabs"><button class="data-tab" data-skill-pane="library">Skill 库</button><button class="data-tab" data-skill-pane="research">生财方法</button></div><section class="panel" id="skill-library"><div class="panel-head"><div><h2>Skill 库</h2><p>复制任务后，在本机 Codex 执行。</p></div></div><label>搜索 Skill<input type="search" id="skill-search" placeholder="名称、用途或所需素材"></label><label><input id="use-profile" style="width:auto" type="checkbox"> 复制任务时附上我的画像</label><div class="assistant-grid" id="skill-results"></div><p id="skill-feedback" role="status"></p></section><div id="skill-research"></div>';
  const library=get('skill-library'), research=get('skill-research'), methods=get('data-scys');
  function showSkills(pane){
    library.hidden=pane!=='library';research.hidden=pane!=='research';
    for(const b of skills.querySelectorAll('[data-skill-pane]')){if(b.dataset.skillPane===pane)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
    if(pane==='research'){research.append(methods);methods.hidden=false;}
  }
  for(const b of skills.querySelectorAll('[data-skill-pane]'))b.onclick=()=>showSkills(b.dataset.skillPane);
  document.querySelector('.nav[data-view="skills"]').addEventListener('click',()=>showSkills(research.hidden?'library':'research'));
  function renderSkills(){
    const q=get('skill-search').value.trim().toLowerCase();
    const rows=AssistantSkills.filter(x=>[x.name,x.code,x.summary,x.inputs,x.outputs,x.module].join(' ').toLowerCase().includes(q));
    get('skill-results').innerHTML=rows.map(x=>'<article><small>'+esc(x.module)+' · v'+esc(x.version)+'</small><h3>'+esc(x.name)+'</h3><p>'+esc(x.summary)+'</p><p>输入 · '+esc(x.inputs)+'<br>输出 · '+esc(x.outputs)+'</p><div class="actions"><a href="'+esc(x.sourceUrl)+'" target="_blank" rel="noopener noreferrer">来源</a><button class="secondary" data-copy-skill="'+esc(x.code)+'">复制任务</button></div></article>').join('')||'<p>没有匹配的 Skill</p>';
  }
  get('skill-search').oninput=renderSkills;
  skills.addEventListener('click',async e=>{
    const x=AssistantSkills.find(s=>s.code===e.target.dataset.copySkill);if(!x)return;
    const p=readProfile();let task=x.prompt;
    if(get('use-profile').checked&&p.version){task+='\n\n我的画像 v'+p.version+'\n'+Object.entries(fields).filter(([k])=>p[k]).map(([k,label])=>label+'：'+p[k]).join('\n');}
    try{await navigator.clipboard.writeText(task);get('skill-feedback').textContent='已复制「'+x.name+'」任务';}catch{get('skill-feedback').textContent=task;}
  });
  showSkills(window.ScysResearch?.openInitially?'research':'library');renderSkills();
  globalThis.NoteEdition??=[];globalThis.EditionCoverIds??=new Set();
  const preview=get('preview');
  preview.innerHTML='<div class="panel"><div class="panel-head"><div><h2>小红书笔记</h2><p id="preview-count" aria-live="polite"></p></div><button class="secondary" id="handoff-edition" disabled>交接全部待交接稿</button></div><p role="status" id="handoff-feedback"></p><details class="matrix-method"><summary>素材导入</summary><p>选择笔记 JSON。每篇需含标题、正文、话题、方法来源及对标作品；相同编号和内容会跳过。导入稿仅保存在本浏览器。</p><input type="file" accept=".json,application/json" id="edition-import"><a href="/ip/notes-batch.json" download>下载本批稿件</a><p role="status" id="edition-import-status"></p></details><div class="matrix-filters"><label>搜索内容<input type="search" id="preview-search" placeholder="编号、标题、正文或标签"></label><label>派发进度<select id="preview-stage"><option value="">全部</option><option value="ready">待交接</option><option value="sent">已交分发</option></select></label></div><table class="edition-table"><thead><tr><th scope="col">稿件</th><th scope="col">话题</th><th scope="col">分发状态</th></tr></thead><tbody id="edition-cards"></tbody></table><dialog id="edition-detail" aria-labelledby="edition-dialog-title"><button class="secondary" id="edition-close">关闭</button><div id="edition-body"></div></dialog></div>';
  const copyText=n=>[n.title,n.body,n.tags.map(tag=>'#'+tag.replace(/^#/, '')).join(' ')].join('\n\n');
  const draftId=n=>'xhs-edition-20261201-'+n.id;
  const handed=n=>state.drafts.some(d=>d.id===draftId(n));
  const toDraft=n=>({id:draftId(n),topic:n.title,content:copyText(n),scene:'小红书笔记',sourceUrl:n.benchmark.url,coverPath:EditionCoverIds.has(n.id)?'/ip/note-covers/'+n.id+'.webp':'',sourceDate:n.benchmark.postedAt??null,sourceObservedAt:n.benchmark.observedAt||null,methodUrl:n.sourceUrl,methodDate:n.sourceDate,createdAt:new Date().toISOString()});
  let editionReady=false;
  function visibleNotes() {
    const query=get('preview-search').value.trim().toLowerCase();
    const stage=get('preview-stage').value;
    return EditionStore.all().filter(note=>{
      if(stage && (stage==='sent')!==handed(note))return false;
      return [String(note.id).padStart(3,'0'),note.title,note.body,...note.tags,note.benchmark.title]
        .join(' ').toLowerCase().includes(query);
    });
  }
  function renderPreview(){
    if(!editionReady)return;
    const rows=visibleNotes();
    const waiting=rows.filter(n=>!handed(n)).length;
    const handoff=get('handoff-edition');
    handoff.disabled=waiting===0;
    handoff.textContent=waiting?'交接当前 '+waiting+' 篇':'无待交接稿';
    get('preview-count').textContent='共 '+EditionStore.all().length+' 篇 · 当前显示 '+rows.length+' 篇';
    get('edition-cards').innerHTML=rows.map(note=>{
      const number=String(note.id).padStart(3,'0');
      const cover=EditionCoverIds.has(note.id)
        ? '<img loading="lazy" decoding="async" alt="" src="/ip/note-covers/'+note.id+'.webp">'
        : '<span class="text-cover" aria-hidden="true">文</span>';
      const sent=handed(note);
      return '<tr><td><button type="button" class="edition-open" data-preview-note="'+note.id+'">'+cover+
        '<span><small>稿件 '+number+'</small><strong>'+esc(note.title)+'</strong></span></button></td>'+
        '<td>'+esc(note.tags[0]||'—')+'</td><td><span class="edition-stage" data-sent="'+sent+'">'+
        (sent?'已交分发':'待交接')+'</span></td></tr>';
    }).join('')||'<tr><td colspan="3" class="edition-empty">没有符合条件的笔记</td></tr>';
  }
  function detail(n){
    const b=n.benchmark;
    get('edition-body').innerHTML='<h2 id="edition-dialog-title">'+esc(n.title)+ '</h2>'+(EditionCoverIds.has(n.id)?'<a class="edition-detail-cover" href="/ip/note-covers/'+n.id+'.webp" download><img alt="下载本篇原创封面" src="/ip/note-covers/'+n.id+'.webp"></a>':'')+'<p class="edition-text">'+esc(n.body)+'</p><p>'+esc(n.tags.join(' · '))+'</p><details><summary>对标与方法出处</summary><p><a href="'+esc(b.url)+'" target="_blank" rel="noopener noreferrer">'+esc(b.title)+'</a><br>采样 '+esc(new Date(b.observedAt).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'}))+' · 赞 '+esc(b.likes??'未知')+'<br>'+esc(b.structure)+'<br>本篇改写 · '+esc(b.adaptation)+'</p><a href="'+esc(n.sourceUrl)+'" target="_blank" rel="noopener noreferrer">'+(n.sourceUrl.includes('scys.com/')?'生财方法':'对标原文')+' · '+esc(n.sourceDate||b.dateLabel||'发帖日期未知')+'</a></details><div class="actions"><button class="secondary" data-note-copy="'+n.id+'">复制笔记</button><button class="primary" data-note-handoff="'+n.id+'">'+(handed(n)?'已交分发':'交给平台分发')+'</button></div><p id="edition-feedback" role="status"></p>';
  }
  preview.addEventListener('click',async e=>{
    const el=e.target.closest('button');if(!el)return;const n=EditionStore.all().find(row=>String(row.id)===(el.dataset.previewNote||el.dataset.noteCopy||el.dataset.noteHandoff));if(!n)return;
    if(el.dataset.previewNote){detail(n);get('edition-detail').showModal();return;}
    if(el.dataset.noteCopy){try{await navigator.clipboard.writeText(copyText(n));get('edition-feedback').textContent='已复制笔记';}catch{get('edition-feedback').textContent='请选取正文复制';}return;}
    if(!handed(n)){state.drafts.unshift(toDraft(n));save();renderPreview();detail(n);}
    get('edition-feedback').textContent='可到「平台分发 → 草稿分配」选择账号和排期。';
  });
  get('handoff-edition').onclick=()=>{
    if(!editionReady)return;
    const all=EditionStore.all();
    const incoming=visibleNotes().filter(n=>!handed(n));
    if(!incoming.length)return;
    state.drafts.unshift(...incoming.map(toDraft));
    save();
    renderPreview();
    get('handoff-feedback').textContent='新增 '+incoming.length+' 篇分发草稿，共 '+all.filter(handed).length+' 篇已交接。到平台分发选择账号和排期。';
  };
  get('edition-import').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    try{if(file.size>2000000)throw Error('文件超过2MB');const r=EditionStore.ingest(JSON.parse(await file.text()));get('edition-import-status').textContent='导入 '+r.added+' 篇，重复 '+r.skipped+' 篇';renderPreview();}catch(err){get('edition-import-status').textContent='导入失败：'+err.message;}e.target.value='';
  };
  get('edition-close').onclick=()=>get('edition-detail').close();const filterChanged=()=>{get('handoff-feedback').textContent='';renderPreview();};get('preview-search').oninput=filterChanged;get('preview-stage').onchange=filterChanged;
  const materials=get('materials');
  materials.innerHTML='<div class="panel"><p id="material-count" role="status">正在读取稿件…</p><table class="api-table material-table"><thead><tr><th>稿件</th><th>交接</th><th>排期记录</th><th>人工回传</th></tr></thead><tbody id="material-rows"></tbody></table></div>';
  function renderMaterials(){
    if(!editionReady||materials.hidden)return;
    const notes=EditionStore.all();
    const receipts={pending:'待发布',published:'已发布',failed:'失败',cancelled:'已取消'};
    get('material-count').textContent='共 '+notes.length+' 篇 · 已交分发 '+notes.filter(handed).length+' 篇';
    get('material-rows').innerHTML=notes.map(n=>{
      const jobs=state.jobs.filter(j=>j.draftId===draftId(n));
      const statuses=jobs.map(j=>receipts[j.receipt?.status]||'未回传');
      return '<tr><td>'+esc(String(n.id).padStart(3,'0')+' · '+n.title)+'</td><td>'+(handed(n)?'已交分发':'待交接')+
        '</td><td>'+jobs.length+'</td><td>'+esc(statuses.join('、')||'未回传')+'</td></tr>';
    }).join('');
  }
  document.addEventListener('workspace-loaded',renderMaterials);
  let editionLoad;
  async function openPreview(){
    if(!editionLoad){
      get('preview-count').textContent='正在载入本批笔记…';
      get('edition-import').disabled=true;
      get('handoff-edition').disabled=true;
      editionLoad=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.onload=resolve;
        script.onerror=()=>{script.remove();reject(Error('笔记批次加载失败'));};
        script.src='note-edition.js';document.head.append(script);
      });
    }
    try{
      await editionLoad;editionReady=true;get('edition-import').disabled=false;renderPreview();renderMaterials();
    }catch{
      get('material-count').textContent='载入失败，请重新打开素材数据';editionLoad=null;get('preview-count').textContent='载入失败，请重新点开批量预览。';
    }
  }
  document.querySelector('.nav[data-view="preview"]').addEventListener('click',openPreview);
  document.querySelector('.nav[data-view="materials"]').addEventListener('click',openPreview);
  if(!preview.hidden||!materials.hidden)openPreview();
  const log=get('updates');log.innerHTML='<section class="panel"><article><small>2026 年 12 月 1 日 · v2026.12.01.7</small><h3>内容工作台合并分组</h3><p>六个入口归入内容工作台。侧栏用组标题和缩进区分两级，系统分组更名为系统记录。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.6</small><h3>内容看板整理</h3><p>笔记列表可按编号查找，交接范围跟随筛选。技能中心集中管理工具。平台分发、素材数据和我的产品依次排在侧栏底部。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.5</small><h3>稿件交接与对标出处</h3><p>批量交接包含导入稿，按当前待交接总数显示。作品资料保留采样依据，可复制 Codex 选题任务。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.4</small><h3>窄屏筛选与预览图片加载</h3><p>素材筛选随可用宽度换列，内容生成分页在小屏内滚动。公开作品缩略图可短时缓存。仅在打开内容预览时载入整批笔记。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.3</small><h3>对标笔记与派发交接</h3><p>每篇笔记有原创标题封面，可查对标作品与生财方法。稿件支持批次导入、去重、预览及交接。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.2</small><h3>个人助理与内容预览</h3><p>首页加入随手记。新增 Skill 蒸馏、我的画像和内容预览。素材支持原作缩略图，已核对的笔记可交给内容分发。</p></article><hr><article><small>2026 年 12 月 1 日 · 历史版本</small><h3>六模块统一入口</h3><p>接入对标作品、生成样片、工作笔记与项目交接。</p></article></section>';
})();
