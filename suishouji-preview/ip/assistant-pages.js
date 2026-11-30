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
  const skills=get('skills');
  skills.innerHTML='<div class="data-tabs"><button class="data-tab" data-skill-pane="library">Skill 库</button><button class="data-tab" data-skill-pane="research">生财方法</button></div><section class="panel" id="skill-library"><div class="panel-head"><div><h2>Skill 库</h2><p>找到合适的 Skill，复制任务后交给本机 Codex 执行。</p></div></div><label>搜索 Skill<input type="search" id="skill-search" placeholder="名称、用途或所需素材"></label><label><input id="use-profile" style="width:auto" type="checkbox"> 复制任务时附上我的画像</label><div class="assistant-grid" id="skill-results"></div><p id="skill-feedback" role="status"></p></section><div id="skill-research"></div>';
  const library=get('skill-library'), research=get('skill-research'), methods=get('data-scys');
  function showSkills(pane){
    library.hidden=pane!=='library';research.hidden=pane!=='research';
    for(const b of skills.querySelectorAll('[data-skill-pane]')){if(b.dataset.skillPane===pane)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
    if(pane==='research'){research.append(methods);methods.hidden=false;}
  }
  for(const b of skills.querySelectorAll('[data-skill-pane]'))b.onclick=()=>showSkills(b.dataset.skillPane);
  document.querySelector('.nav[data-view="data"]').addEventListener('click',()=>{
    if(research.contains(methods)){get('data').append(methods);methods.hidden=!document.querySelector('[data-data-tab="scys"][aria-current="page"]');}
  });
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
  showSkills('library');renderSkills();
  globalThis.NoteEdition??=[];globalThis.EditionCoverIds??=new Set();
  const preview=get('preview');
  preview.innerHTML='<div class="panel"><div class="panel-head"><div><h2>小红书笔记</h2><p id="preview-count" aria-live="polite"></p></div><button class="secondary" id="handoff-edition" disabled>交接全部待交接稿</button></div><p role="status" id="handoff-feedback"></p><details class="matrix-method"><summary>素材导入</summary><p>选择笔记 JSON。每篇需含标题、正文、话题、方法来源及对标作品；相同编号和内容会跳过。导入稿仅保存在本浏览器。</p><input type="file" accept=".json,application/json" id="edition-import"><a href="/ip/notes-batch.json" download>下载本批稿件</a><p role="status" id="edition-import-status"></p></details><div class="matrix-filters"><label>搜索内容<input type="search" id="preview-search" placeholder="标题、正文、标签或对标作品"></label><label>派发进度<select id="preview-stage"><option value="">全部</option><option value="ready">待交接</option><option value="sent">已交分发</option></select></label></div><div id="edition-cards" class="edition-grid"></div><dialog id="edition-detail" aria-labelledby="edition-dialog-title"><button class="secondary" id="edition-close">关闭</button><div id="edition-body"></div></dialog></div>';
  const copyText=n=>[n.title,n.body,n.tags.map(tag=>'#'+tag.replace(/^#/, '')).join(' ')].join('\n\n');
  const draftId=n=>'xhs-edition-20261201-'+n.id;
  const handed=n=>state.drafts.some(d=>d.id===draftId(n));
  const toDraft=n=>({id:draftId(n),topic:n.title,content:copyText(n),scene:'小红书笔记',sourceUrl:n.benchmark.url,coverPath:EditionCoverIds.has(n.id)?'/ip/note-covers/'+n.id+'.webp':'',sourceDate:n.benchmark.postedAt??null,sourceObservedAt:n.benchmark.observedAt||null,methodUrl:n.sourceUrl,methodDate:n.sourceDate,createdAt:new Date().toISOString()});
  let editionReady=false;
  function renderPreview(){
    if(!editionReady)return;
    const q=get('preview-search').value.trim().toLowerCase(),stage=get('preview-stage').value;
    const all=EditionStore.all();
    const rows=all.filter(n=>(!stage||(stage==='sent')===handed(n))&&[n.title,n.body,...n.tags,n.benchmark.title].join(' ').toLowerCase().includes(q));
    const waiting=all.filter(n=>!handed(n)).length;
    const handoff=get('handoff-edition');
    handoff.disabled=waiting===0;
    handoff.textContent='交接全部待交接稿'+(waiting?'（'+waiting+'）':'');
    get('preview-count').textContent='共 '+all.length+' 篇 · 当前显示 '+rows.length+' 篇';
    get('edition-cards').innerHTML=rows.map(n=>'<button class="edition-card" data-preview-note="'+n.id+'">'+(EditionCoverIds.has(n.id)?'<img class="edition-cover" loading="lazy" decoding="async" src="/ip/note-covers/'+n.id+'.webp" alt="'+esc(n.title)+'">':'<span class="edition-paper"><small>小红书 · 文字稿</small><strong>'+esc(n.title)+'</strong></span>')+'<small>'+esc(n.tags[0]||'')+' · '+(handed(n)?'已交分发':'待交接')+'</small></button>').join('')||'<p>没有符合条件的笔记。</p>';
  }
  function detail(n){
    const b=n.benchmark;
    get('edition-body').innerHTML='<h2 id="edition-dialog-title">'+esc(n.title)+ '</h2>'+(EditionCoverIds.has(n.id)?'<a class="edition-detail-cover" href="/ip/note-covers/'+n.id+'.webp" download><img alt="下载本篇原创封面" src="/ip/note-covers/'+n.id+'.webp"></a>':'')+'<p class="edition-text">'+esc(n.body)+'</p><p>'+esc(n.tags.join(' · '))+'</p><details><summary>对标与方法出处</summary><p><a href="'+esc(b.url)+'" target="_blank" rel="noopener noreferrer">'+esc(b.title)+'</a><br>采样 '+esc(new Date(b.observedAt).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'}))+' · 赞 '+esc(b.likes??'未知')+'<br>'+esc(b.structure)+'<br>本篇改写 · '+esc(b.adaptation)+'</p><a href="'+esc(n.sourceUrl)+'" target="_blank" rel="noopener noreferrer">'+(n.sourceUrl.includes('scys.com/')?'生财方法':'对标原文')+' · '+esc(n.sourceDate||b.dateLabel||'发帖日期未知')+'</a></details><div class="actions"><button class="secondary" data-note-copy="'+n.id+'">复制笔记</button><button class="primary" data-note-handoff="'+n.id+'">'+(handed(n)?'已交分发':'交给内容分发')+'</button></div><p id="edition-feedback" role="status"></p>';
  }
  preview.addEventListener('click',async e=>{
    const el=e.target.closest('button');if(!el)return;const n=EditionStore.all().find(row=>String(row.id)===(el.dataset.previewNote||el.dataset.noteCopy||el.dataset.noteHandoff));if(!n)return;
    if(el.dataset.previewNote){detail(n);get('edition-detail').showModal();return;}
    if(el.dataset.noteCopy){try{await navigator.clipboard.writeText(copyText(n));get('edition-feedback').textContent='已复制笔记';}catch{get('edition-feedback').textContent='请选取正文复制';}return;}
    if(!handed(n)){state.drafts.unshift(toDraft(n));save();renderPreview();detail(n);}
    get('edition-feedback').textContent='可到「内容分发 → 草稿分配」选择账号和排期。';
  });
  get('handoff-edition').onclick=()=>{
    if(!editionReady)return;
    const all=EditionStore.all();
    const incoming=all.filter(n=>!handed(n));
    if(!incoming.length)return;
    state.drafts.unshift(...incoming.map(toDraft));
    save();
    renderPreview();
    get('handoff-feedback').textContent='新增 '+incoming.length+' 篇分发草稿，共 '+all.filter(handed).length+' 篇已交接。到内容分发选择账号和排期。';
  };
  get('edition-import').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    try{if(file.size>2000000)throw Error('文件超过2MB');const r=EditionStore.ingest(JSON.parse(await file.text()));get('edition-import-status').textContent='导入 '+r.added+' 篇，重复 '+r.skipped+' 篇';renderPreview();}catch(err){get('edition-import-status').textContent='导入失败：'+err.message;}e.target.value='';
  };
  get('edition-close').onclick=()=>get('edition-detail').close();get('preview-search').oninput=renderPreview;get('preview-stage').onchange=renderPreview;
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
      await editionLoad;editionReady=true;get('edition-import').disabled=false;renderPreview();
    }catch{
      editionLoad=null;get('preview-count').textContent='载入失败，请重新点开内容预览。';
    }
  }
  document.querySelector('.nav[data-view="preview"]').addEventListener('click',openPreview);
  if(!preview.hidden)openPreview();
  const log=get('updates');log.innerHTML='<section class="panel"><h2>系统更新日志</h2><article><small>2026 年 12 月 1 日 · v2026.12.01.5</small><h3>稿件交接与对标出处</h3><p>批量交接包含导入稿，按当前待交接总数显示。作品资料保留采样依据，可复制 Codex 选题任务。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.4</small><h3>窄屏筛选与预览图片加载</h3><p>素材筛选随可用宽度换列，内容生成分页在小屏内滚动。公开作品缩略图可短时缓存。仅在打开内容预览时载入整批笔记。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.3</small><h3>对标笔记与派发交接</h3><p>每篇笔记有原创标题封面，可查对标作品与生财方法。稿件支持批次导入、去重、预览及交接。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.2</small><h3>个人助理与内容预览</h3><p>首页加入随手记。新增 Skill 蒸馏、我的画像和内容预览。素材支持原作缩略图，已核对的笔记可交给内容分发。</p></article><hr><article><small>2026 年 12 月 1 日 · 历史版本</small><h3>六模块统一入口</h3><p>接入对标作品、生成样片、工作笔记与项目交接。</p></article></section>';
})();
