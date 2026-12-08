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
  const products=get('products');
  products.innerHTML='<section class="panel"><details class="product-add"><summary>添加产品</summary><form id="product-form"><label>产品名称<input name="name" maxlength="100" required></label><label>产品链接<input type="url" name="url" maxlength="1000" required placeholder="https://"></label><button class="primary">保存产品</button><p role="status" id="product-feedback"></p></form></details><div class="list" id="product-list"></div></section>';
  function productLink(value){
    try {const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password ? u.href : '';} catch {return '';}
  }
  const BUILTIN_PRODUCTS = [
    {
      id: 'builtin-hicreator',
      name: 'hiCreator（海外达人营销与建联平台）',
      url: 'https://hicreator.ai/',
      desc: '主打海外达人搜寻、受众报告核验、建联触达、寄样履约与 ROI 复盘；所有短视频中读音统一为「Hi Creator」，小红书文案严格去品牌。'
    },
    {
      id: 'builtin-suishouji',
      name: '个人助理内容工厂（suishouji.wang）',
      url: 'https://suishouji.wang/',
      desc: '聚合爆款素材榜、待加工库、加工中心（6 节点流水线）、Google Drive 20 TB 内容预览、多机手机操控与 13 家 API 核账中台。'
    }
  ];
  function renderProducts(){
    const rows=state.resources.filter(r=>r.type==='产品');
    const builtinHtml = BUILTIN_PRODUCTS.map(p =>
      '<div class="row"><div><div class="row-title">'+esc(p.name)+' <span class="badge">核心产品</span></div><small>'+esc(p.desc)+'</small></div><div class="row-actions"><a class="secondary" target="_blank" rel="noopener noreferrer" href="'+esc(p.url)+'">打开产品 ↗</a><button type="button" class="secondary" data-builtin-product="'+esc(p.id)+'">用产品写内容</button></div></div>'
    ).join('');
    const customHtml = rows.map(r=>{
      const url=productLink(r.purpose);
      return '<div class="row"><strong>'+esc(r.name)+'</strong>'+(url?'<a class="secondary" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">打开产品 ↗</a><button type="button" class="secondary" data-product-brief="'+esc(r.id)+'">用产品写内容</button>':'')+'</div>';
    }).join('');
    get('product-list').innerHTML = builtinHtml + customHtml;
  }
  get('product-list').onclick=e=>{
    const builtinBtn=e.target.closest('[data-builtin-product]');
    if(builtinBtn){
      const p=BUILTIN_PRODUCTS.find(x=>x.id===builtinBtn.dataset.builtinProduct);
      if(p)document.dispatchEvent(new CustomEvent('compose-with-source',{detail:{productName:p.name,productUrl:p.url}}));
      return;
    }
    const button=e.target.closest('[data-product-brief]');if(!button)return;
    const r=state.resources.find(x=>x.type==='产品'&&x.id===button.dataset.productBrief);
    if(r)document.dispatchEvent(new CustomEvent('compose-with-source',{detail:{productName:r.name,productUrl:r.purpose}}));
  };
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
  const endpointGroups=[
    {
      title: '工作台核心 & MCP 接口（Cloudflare Worker）',
      rows: [
        ['GET','/api/status','已在线','查看服务接入与存储状态'],
        ['GET','/api/workspace','已在线','按 X-Workspace-Id 读取当前浏览器工作区快照'],
        ['POST','/api/workspace','已在线','带 revision 乐观锁保存工作区（accounts/drafts/jobs/resources/projects）'],
        ['POST','/mcp','已在线','个人助理 MCP JSON-RPC 2.0 服务（tools/list · personal_assistant）'],
        ['GET','/portfolio','已在线','跳转独立全宽履历作品集页 /#portfolio']
      ]
    },
    {
      title: '内容预览 & 加工中心画布 API（D1 + Google Drive 20 TB）',
      rows: [
        ['GET','/api/media/videos','已在线','列出内容预览成片、生产日期 workDate 汇总与 Drive/D1 存储占用'],
        ['POST / PATCH / DELETE','/api/media/videos(/:id)','已在线','登记 Google Drive 成片/封面、更新审片标态（待审片/已通过/需修改/已发布）与改片批注'],
        ['POST','/api/media/cleanup-orphans','已在线','清理迁移至 Google Drive 后遗留的 D1 孤儿媒体分片'],
        ['GET / POST / DELETE','/api/canvas/projects(/:id)','已在线','读写加工中心 6 节点流程、阶段闸门、activeModel/activeApi 与 usageMetrics 消耗明细']
      ]
    },
    {
      title: '平台分发 & 本机手机操控 / 1000x 媒体加速桥接 API',
      rows: [
        ['GET / POST','/api/distribution/douyin/*','待授权配置','抖音 OAuth 授权、回调、确认与视频投稿（status/authorize/callback/confirm/publish）'],
        ['GET','http://127.0.0.1:8769/health / /system','本机脚本','1000x 本地 NVMe 流式加速（Range 206 + 自动封面）与实时 macOS 内存/算力监控（scripts/local-media-accelerator.mjs）'],
        ['GET','http://127.0.0.1:18765/health','本机脚本','检测本机 adb / scrcpy / 操控 CLI 工具版本与在线设备数（scripts/phone-bridge.mjs）'],
        ['GET','http://127.0.0.1:18765/api/devices','本机脚本','枚举 USB / Wi-Fi ADB 手机列表、型号、分辨率与电量'],
        ['POST','http://127.0.0.1:18765/api/devices/mirror-grid','本机脚本','一键拉起多台手机桌面 scrcpy 平铺窗口'],
        ['POST','http://127.0.0.1:18765/api/devices/:serial/push-video','本机脚本','安全白名单推片到手机相册并刷新媒体库 + 可选唤起抖音/小红书']
      ]
    },
    {
      title: '已挂载外部 MCP / CLI 工具链',
      rows: [
        ['MCP (43 工具)','chanjing','已接通','蝉镜数字人定制形象/音色/视频合成与蝉豆余额消耗查询（get_user_duration / consume_detail）'],
        ['MCP (12 工具)','everyinfra','已接通','万有引擎社媒实时采集（抖音/小红书搜索与主页抓取）与余额/流水查询'],
        ['CLI (v1.0.100)','lark-cli --as user','已接通','飞书 43 项 User Scopes（Bitable 6 表、Sheet 17 表、IM 群聊消息）'],
        ['CLI + Plugin','gdrive / ego-browser / opentoken','已接通','Google Drive 20 TB 上传检索、Ego Lite 网页自动化（Flow/飞书）、本机 Token 统计']
      ]
    }
  ];
  get('apis').innerHTML=endpointGroups.map(g=>'<div class="panel"><h2>'+esc(g.title)+'</h2><div class="quota-scroll"><table class="api-table"><thead><tr><th>方法 / 形态</th><th>路径 / 工具名</th><th>状态</th><th>用途</th></tr></thead><tbody>'+
    g.rows.map(([method,path,status,purpose])=>'<tr><td>'+esc(method)+'</td><td><code>'+esc(path)+'</code></td><td>'+esc(status)+'</td><td>'+esc(purpose)+'</td></tr>').join('')+'</tbody></table></div></div>').join('');
  const skills = get('skills');
  const skillTypes = ['文案', '视频', '图片', '调研与运营', '通用工具'];
  const skillsByType = new Map(skillTypes.map(type => [type, []]));
  for (const skill of [...AssistantSkills, ...AssistantAgents]) {
    const type = skill.contentType || '通用工具';
    if (!skillsByType.has(type)) skillsByType.set(type, []);
    skillsByType.get(type).push(skill);
  }
  const catalogSkills = [...skillsByType.values()].flat();
  skills.innerHTML = `
    <div class="data-tabs"><button class="data-tab" data-skill-pane="library">全部目录</button><button class="data-tab" data-skill-pane="research">生财方法</button></div>
    <section class="panel" id="skill-library">
      <div class="catalog-filters">
        <label>搜索目录<input type="search" id="skill-search" placeholder="名称、用途或关联技能"></label>
        <label>内容类型<select id="skill-category"><option value="">全部类型</option>${[...skillsByType.keys()].filter(type => skillsByType.get(type).length).map(name => '<option>'+esc(name)+'</option>').join('')}</select></label>
        <label>条目类型<select id="catalog-kind"><option value="">全部条目</option><option value="skill">技能</option><option value="agent">工作流</option></select></label>
      </div>
      <div class="filter-summary"><span id="skill-count" role="status"></span><button class="secondary" id="skill-reset" hidden>清除筛选</button></div>
      <div class="skill-browser"><div id="skill-results" aria-label="目录列表" role="group"></div><article id="skill-detail" tabindex="-1" aria-label="条目详情"></article></div>
    </section><div id="skill-research"></div>`;
  const library = get('skill-library'), research = get('skill-research'), methods = get('data-scys');
  function showSkills(pane) {
    library.hidden = pane !== 'library';
    research.hidden = pane !== 'research';
    for (const button of skills.querySelectorAll('[data-skill-pane]')) {
      if (button.dataset.skillPane === pane) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
    if (pane === 'research') { research.append(methods); methods.hidden = false; }
  }
  for (const button of skills.querySelectorAll('[data-skill-pane]')) button.onclick = () => showSkills(button.dataset.skillPane);
  document.querySelector('.nav[data-view="skills"]').addEventListener('click', () => showSkills(research.hidden ? 'library' : 'research'));
  const favoriteKey='personal-assistant.favorite-skills.v1';
  let favorites;
  try {const value=JSON.parse(localStorage.getItem(favoriteKey)||'[]');favorites=new Set(Array.isArray(value)?value:[]);}catch{favorites=new Set();}
  const starred=document.createElement('button');starred.type='button';starred.className='secondary';starred.id='skill-starred';starred.textContent='仅看常用';starred.setAttribute('aria-pressed','false');
  get('skill-count').after(starred);
  starred.onclick=()=>{starred.setAttribute('aria-pressed',String(starred.getAttribute('aria-pressed')!=='true'));renderSkills();};
  let activeSkill;
  let attachProfile = false;
  const entryKind = entry => entry.links ? 'agent' : 'skill';
  const favoriteId = entry => entry.links ? 'workflow:'+entry.code : entry.code;
  function skillTask(skill) {
    const profile = readProfile();
    const task = skill.links ? workflowGuide(skill) : skill.prompt;
    if (!attachProfile || !profile.version) return task;
    return task + '\n\n我的画像 v' + profile.version + '\n' + Object.entries(fields)
      .filter(([key]) => profile[key]).map(([key,label]) => label+'：'+profile[key]).join('\n');
  }
  function showSkill(skill) {
    activeSkill = skill;
    const detail = get('skill-detail');
    detail.hidden = !skill;
    for (const button of get('skill-results').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.entry === skill?.code));
    }
    if (!skill) { library.classList.remove('reading-skill'); detail.replaceChildren(); return; }
    detail.innerHTML = `
      <button type="button" class="secondary skill-return">返回目录</button>
      <div class="skill-meta">${esc(skill.contentType)} · ${skill.links ? '工作流 · '+esc(skill.category) : '技能 · v'+esc(skill.version)}</div>
      <h2>${esc(skill.name)}</h2><p>${esc(skill.summary)}</p>
      <dl><dt>所需材料</dt><dd>${esc(skill.inputs)}</dd><dt>产出</dt><dd>${esc(skill.outputs)}</dd></dl>
      <section class="skill-guide"><h3>怎么用</h3><ol>${skill.steps.map(step => '<li>'+esc(step)+'</li>').join('')}</ol></section>
      ${skill.links ? workflowLinks(skill) : '<section class="skill-example"><h3>示例提问</h3><p>'+esc(skill.example)+'</p></section>'}
      <p class="skill-launch">复制到 Codex 并附上所需材料。</p>
      <details class="skill-prompt"><summary>任务文本</summary><pre></pre></details>
      <label class="profile-option" ${readProfile().version ? '' : 'hidden'}><input type="checkbox" id="use-profile" ${attachProfile ? 'checked' : ''}>附上我的画像</label>
      <div class="actions"><button class="primary" id="copy-active-skill">${skill.links ? '复制工作流' : '复制任务'}</button><button class="secondary" id="favorite-skill" aria-pressed="${favorites.has(favoriteId(skill))}">${favorites.has(favoriteId(skill))?'移出常用':'设为常用'}</button><a href="${esc(skill.sourceUrl || "https://github.com/lnzhihao/solo-content-workspace/blob/codex/ip-workbench-prototype/.agents/skills/dashboard-distillation/SKILL.md")}" target="_blank" rel="noopener noreferrer">${skill.links ? '项目规范' : '查看来源'} ↗</a></div>
      <p role="status" id="skill-feedback"></p>`;
    detail.querySelector('.skill-return').onclick = () => {
      library.classList.remove('reading-skill');
      get('skill-results').querySelector('[aria-pressed="true"]')?.focus();
    };
    const prompt = detail.querySelector('pre');
    prompt.textContent = skillTask(skill);
    get('use-profile').onchange = e => {
      attachProfile = e.target.checked;
      prompt.textContent = skillTask(skill);
      get('skill-feedback').textContent = '';
    };
    get('favorite-skill').onclick=()=>{
      const next=new Set(favorites);if(next.has(favoriteId(skill)))next.delete(favoriteId(skill));else next.add(favoriteId(skill));
      try{localStorage.setItem(favoriteKey,JSON.stringify([...next]));favorites=next;renderSkills();}
      catch{get('skill-feedback').textContent='当前浏览器无法保存常用技能';}
    };
    get('copy-active-skill').onclick = async () => {
      const feedback = get('skill-feedback');
      prompt.textContent = skillTask(skill);
      try {
        await navigator.clipboard.writeText(prompt.textContent);
        feedback.textContent = '已复制，可粘贴到 Codex';
      } catch {
        detail.querySelector('details').open = true;
        const range = document.createRange();
        range.selectNodeContents(prompt);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        feedback.textContent = '已选中任务文本，请使用系统复制';
      }
    };
  }
  function renderSkills() {
    const words = get('skill-search').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const category = get('skill-category').value;
    const kind = get('catalog-kind').value;
    const rows = catalogSkills.filter(skill => {
      const related = skill.links ? skill.links.map(link => [link.code, workflowSkillNames.get(link.code), link.use].join(' ')) :
        AssistantAgents.filter(agent => agent.links.some(link => link.code === skill.code)).map(agent => agent.name);
      const text = [...related,skill.category,skill.tags,skill.prompt,skill.name,skill.code,skill.summary,skill.inputs,skill.outputs,skill.module,skill.contentType,skill.example,...skill.steps].join(' ').toLowerCase();
      return (!kind || kind === entryKind(skill)) && (starred.getAttribute('aria-pressed')!=='true'||favorites.has(favoriteId(skill))) && (!category || (skill.contentType || '通用工具') === category) && words.every(word => text.includes(word));
    });
    get('skill-reset').hidden = !words.length && !category && !kind && starred.getAttribute('aria-pressed')!=='true';
    const workflows = rows.filter(row => row.links).length;
    get('skill-count').textContent = '共 '+rows.length+' 项 · '+(rows.length-workflows)+' 项技能 · '+workflows+' 个工作流';
    get('skill-results').innerHTML = [...skillsByType.keys()].map(type => {
      const matches = rows.filter(skill => (skill.contentType || '通用工具') === type);
      if (!matches.length) return '';
      const entries = matches.map(skill => `
        <h3 class="skill-entry"><button type="button" data-entry="${esc(skill.code)}" data-${entryKind(skill)}="${esc(skill.code)}" aria-controls="skill-detail"><span>${esc(skill.name)}</span><small>${skill.links ? '工作流' : '技能'}</small></button></h3>`).join('');
      return `<section class="skill-type"><h2>${esc(type)} <small>${matches.length} 项</small></h2>${entries}</section>`;
    }).join('') || '<p class="empty">没有匹配的条目</p>';
    showSkill(rows.find(skill => skill.code === activeSkill?.code) || rows[0]);
  }
  get('skill-results').onclick = e => {
    const button = e.target.closest('[data-entry]');
    if (!button) return;
    showSkill(catalogSkills.find(skill => skill.code === button.dataset.entry));
    library.classList.add('reading-skill');
    if (matchMedia('(max-width:650px)').matches) {
      get('skill-detail').focus();
    }
  };
  get('skill-search').oninput = renderSkills;
  get('skill-category').onchange = renderSkills;
  get('catalog-kind').onchange = () => {library.classList.remove('reading-skill'); renderSkills();};
  get('skill-reset').onclick = () => {
    starred.setAttribute('aria-pressed','false');get('skill-search').value = ''; get('skill-category').value = ''; get('catalog-kind').value = '';
    renderSkills(); get('skill-search').focus();
  };
  document.querySelector('.nav[data-view="skills"]').addEventListener('click', renderSkills);
  showSkills(window.ScysResearch?.openInitially ? 'research' : 'library');
  renderSkills();
  get('skill-detail').addEventListener('click', event => {
    const link = event.target.closest('[data-related-skill]');
    if (!link) return;
    const code = link.dataset.relatedSkill;
    const selector = '[data-skill="'+code+'"]';
    if (!get('skill-results').querySelector(selector)) get('skill-reset').click();
    const option = get('skill-results').querySelector(selector);
    option.click();
    get('skill-detail').focus();
  });
  globalThis.NoteEdition??=[];globalThis.EditionCoverIds??=new Set();
  const preview=get('preview');
  preview.innerHTML='<div class="panel"><div class="panel-head"><div><h2>小红书笔记</h2><p id="preview-count" aria-live="polite"></p></div><button class="secondary" id="handoff-edition" disabled>交接全部待交接稿</button></div><p role="status" id="handoff-feedback"></p><details class="matrix-method"><summary>素材导入</summary><p>选择笔记 JSON。每篇需含标题、正文、话题、方法来源及对标作品；相同编号和内容会跳过。导入稿仅保存在本浏览器。</p><input type="file" accept=".json,application/json" id="edition-import"><a href="/ip/notes-batch.json" download>下载本批稿件</a><p role="status" id="edition-import-status"></p></details><div class="matrix-filters"><label>搜索内容<input type="search" id="preview-search" placeholder="编号、标题、正文或标签"></label><label>派发进度<select id="preview-stage"><option value="">全部</option><option value="ready">待交接</option><option value="sent">已交分发</option></select></label></div><div class="filter-summary preview-filter-actions"><button class="secondary" id="preview-reset" hidden>清除筛选</button></div><div class="edition-gallery" id="edition-cards"></div><dialog id="edition-detail" aria-labelledby="edition-dialog-title"><header class="edition-reader-head"><h2 id="edition-dialog-title"></h2><div class="edition-controls"><button type="button" class="secondary" id="edition-prev">上一篇</button><span id="edition-position" role="status"></span><button type="button" class="secondary" id="edition-next">下一篇</button><button type="button" class="secondary" id="edition-close" autofocus>关闭</button></div></header><div class="edition-reader-layout"><nav id="edition-queue" aria-label="当前筛选的稿件"></nav><div id="edition-body"></div></div></dialog></div>';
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
  function editionCard(note) {
    const number = String(note.id).padStart(3,'0');
    const cover = EditionCoverIds.has(note.id)
      ? `<img src="/ip/note-covers/${note.id}.webp" alt="" loading="lazy" decoding="async">`
      : '<span class="edition-no-cover">纯文字稿</span>';
    return `<article class="edition-tile"><button type="button" data-preview-note="${note.id}" aria-label="预览：${esc(note.title)}">
      <span class="edition-art">${cover}</span><span class="edition-caption">
      <small>第 ${number} 篇</small><strong>${esc(note.title)}</strong>
      <span class="edition-bottom"><span>${esc(note.tags[0] || '')}</span><span class="edition-stage" data-sent="${handed(note)}">${handed(note) ? '已交分发' : '待交接'}</span></span>
      </span></button></article>`;
  }
  function renderPreview(){
    if(!editionReady)return;
    const rows = visibleNotes();
    get('preview-reset').hidden = !get('preview-search').value && !get('preview-stage').value;
    const waiting = rows.filter(n => !handed(n)).length;
    const handoff = get('handoff-edition');
    handoff.disabled = waiting === 0;
    handoff.textContent = waiting ? '交接当前 '+waiting+' 篇' : '无待交接稿';
    const total = EditionStore.all().length;
    get('preview-count').textContent = rows.length === total ? '共 '+total+' 篇' : '显示 '+rows.length+' / '+total+' 篇';
    get('edition-cards').innerHTML = rows.map(editionCard).join('') || '<p class="empty">没有符合条件的笔记</p>';
  }
  const dialog = get('edition-detail');
  document.body.append(dialog);
  let readingQueue = [];
  let readingIndex = -1;
  let openedNoteId;
  function displayNote(index) {
    const note = readingQueue[index];
    if (!note) return;
    readingIndex = index;
    const benchmark = note.benchmark;
    get('edition-dialog-title').textContent = note.title;
    get('edition-position').textContent = (index+1)+' / '+readingQueue.length;
    get('edition-prev').disabled = index === 0;
    get('edition-next').disabled = index === readingQueue.length-1;
    for (const button of get('edition-queue').querySelectorAll('button')) {
      if (Number(button.dataset.queueIndex) === index) button.setAttribute('aria-current','true');
      else button.removeAttribute('aria-current');
    }
    const active = get('edition-queue').querySelector('[aria-current]');
    if (dialog.open) active?.scrollIntoView({block:'nearest'});
    const cover = EditionCoverIds.has(note.id)
      ? `<a class="edition-full-cover" href="/ip/note-covers/${note.id}.webp" download aria-label="下载原创封面"><img src="/ip/note-covers/${note.id}.webp" alt="${esc(note.title)}原创封面"></a>` : '';
    get('edition-body').innerHTML = `${cover}<div class="edition-copy-panel"><div class="edition-byline">
      第 ${String(note.id).padStart(3,'0')} 篇 · ${cover ? '图文' : '文字'} · ${handed(note) ? '已交分发' : '待交接'}</div>
      <p class="edition-text">${esc(note.body)}</p><p class="edition-tags">${note.tags.map(tag=>'#'+esc(tag.replace(/^#/,''))).join(' ')}</p>
      <details><summary>对标与方法出处</summary><p><a href="${esc(benchmark.url)}" target="_blank" rel="noopener noreferrer">${esc(benchmark.title)}</a><br>
      采样 ${esc(new Date(benchmark.observedAt).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'}))} · 赞 ${esc(benchmark.likes ?? '未知')}<br>${esc(benchmark.structure)}<br>本篇改写 · ${esc(benchmark.adaptation)}</p>
      <a href="${esc(note.sourceUrl)}" target="_blank" rel="noopener noreferrer">${note.sourceUrl.includes('scys.com/') ? '生财方法' : '对标原文'} · ${esc(note.sourceDate || benchmark.dateLabel || '发帖日期未知')}</a></details>
      <div class="actions"><button class="secondary" data-note-copy="${note.id}">复制笔记</button><button class="primary" data-note-handoff="${note.id}" ${handed(note) ? 'disabled' : ''}>${handed(note) ? '已交分发' : '交给平台分发'}</button></div>
      <p role="status" id="edition-feedback"></p></div>`;
    get('edition-body').scrollTop = 0;
  }
  let readerOrigin=null;
  function openNote(id,queue=visibleNotes(),origin=null) {
    readingQueue = queue;readerOrigin=origin;
    const index = readingQueue.findIndex(note=>note.id === id);
    if (index < 0) return;
    openedNoteId = id;
    get('edition-queue').innerHTML = readingQueue.map((note,i)=>`<button type="button" data-queue-index="${i}"><small>${String(note.id).padStart(3,'0')}</small><span>${esc(note.title)}</span></button>`).join('');
    dialog.showModal();
    displayNote(index);
  }
  get('edition-queue').onclick = e => {
    const button = e.target.closest('button[data-queue-index]');
    if (button) displayNote(Number(button.dataset.queueIndex));
  };
  get('edition-prev').onclick = () => displayNote(readingIndex-1);
  get('edition-next').onclick = () => displayNote(readingIndex+1);
  dialog.addEventListener('close', () => {
    if(readerOrigin) renderMaterials();
    const target = (readerOrigin && (get('material-rows').querySelector('[data-read-material="'+openedNoteId+'"]')||get('material-search'))) || get('edition-cards').querySelector('[data-preview-note="'+openedNoteId+'"]') || get('preview-search');
    target.focus({preventScroll:true});
    readerOrigin=null;readingQueue = []; readingIndex = -1;
  });
  async function handlePreviewAction(e){
    const el=e.target.closest('button');if(!el)return;const n=EditionStore.all().find(row=>String(row.id)===(el.dataset.previewNote||el.dataset.noteCopy||el.dataset.noteHandoff));if(!n)return;
    if(el.dataset.previewNote){openNote(n.id);return;}
    if(el.dataset.noteCopy){try{await navigator.clipboard.writeText(copyText(n));get('edition-feedback').textContent='已复制笔记';}catch{get('edition-feedback').textContent='请选取正文复制';}return;}
    if(!handed(n)){state.drafts.unshift(toDraft(n));save();renderPreview();displayNote(readingIndex);}
    get('edition-feedback').textContent='可到「平台分发 → 草稿分配」选择账号和排期。';
  }
  preview.addEventListener('click',handlePreviewAction);dialog.addEventListener('click',handlePreviewAction);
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
  get('preview-reset').onclick = () => {
    get('preview-search').value = ''; get('preview-stage').value = ''; filterChanged(); get('preview-search').focus();
  };
  const materials=get('materials');
  materials.innerHTML='<div class="panel"><div class="catalog-filters"><label>搜索稿件<input id="material-search" type="search" placeholder="编号或标题"></label><label>交接状态<select id="material-stage"><option value="">全部状态</option><option value="ready">待交接</option><option value="sent">已交分发</option></select></label></div><div class="filter-summary"><span id="material-count" role="status">正在读取稿件…</span><button id="material-reset" class="secondary" hidden>清除筛选</button></div><table class="api-table material-table"><thead><tr><th>稿件</th><th>交接</th><th>排期记录</th><th>人工回传</th></tr></thead><tbody id="material-rows"></tbody></table></div>';
  let materialQueue=[];
  function renderMaterials(){
    if(!editionReady||materials.hidden)return;
    const notes=EditionStore.all();
    const receipts={pending:'待发布',published:'已发布',failed:'失败',cancelled:'已取消'};
    const query = get('material-search').value.trim().toLowerCase();
    const stage = get('material-stage').value;
    const rows = notes.filter(note => (!stage || (stage==='sent') === handed(note)) &&
      (String(note.id).padStart(3,'0')+' '+note.title).toLowerCase().includes(query));
    materialQueue=rows;
    get('material-reset').hidden = !query && !stage;
    get('material-count').textContent = query || stage ? '显示 '+rows.length+' / '+notes.length+' 篇' : '共 '+notes.length+' 篇 · 已交分发 '+notes.filter(handed).length+' 篇';
    get('material-rows').innerHTML=rows.map(n=>{
      const jobs=state.jobs.filter(j=>j.draftId===draftId(n));
      const statuses=jobs.map(j=>receipts[j.receipt?.status]||'未回传');
      return '<tr><td><button type="button" class="desk-material-link" data-read-material="'+esc(n.id)+'">'+esc(String(n.id).padStart(3,'0')+' · '+n.title)+'</button></td><td>'+(handed(n)?'已交分发':'待交接')+
        '</td><td>'+jobs.length+'</td><td>'+esc(statuses.join('、')||'—')+'</td></tr>';
    }).join('') || '<tr><td colspan="4" class="empty">没有符合条件的稿件</td></tr>';
  }
  get('material-rows').onclick=e=>{
    const button=e.target.closest('[data-read-material]');if(!button)return;
    openNote(Number(button.dataset.readMaterial),materialQueue,button);
  };
  get('material-search').oninput = renderMaterials;
  get('material-stage').onchange = renderMaterials;
  get('material-reset').onclick = () => {
    get('material-search').value = ''; get('material-stage').value = ''; renderMaterials(); get('material-search').focus();
  };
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
  const log=get('updates');log.innerHTML='<section class="panel"><article><small>2026 年 12 月 8 日 · v2026.12.08.11</small><h3>全量云端边缘直连流（跨电脑免登录直看视频与封面）</h3><p>新增 Cloudflare Worker `/api/media/gdrive-stream/`（HTTP 206 Range 流式直出）与 `/api/media/gdrive-thumb/` 边缘封面代理，配合 Google Drive `anyone: reader` 凭链接共享；「1.4 内容预览」默认走原生 `&lt;video&gt;` 云端直连秒播，合伙人在任意其他电脑无需登录谷歌账号即可流畅看片与打点审片。</p></article><hr><article><small>2026 年 12 月 8 日 · v2026.12.08.10</small><h3>1000x 本地加速播放引擎、本机内存监控与卡片化待加工库</h3><p>新增本机 NVMe 加速服务（127.0.0.1:8769）提供 HTTP 206 流式秒开与 macOS 内存/算力监控；重构「1.2 待加工库」为 3–4 列封面网格卡片；升级「1.3 加工中心」日期操控总览工作台（4 张 KPI 卡 + 实时内存卡 + Google 套餐直出筛选）；升级「1.4 内容预览」SWR 秒开、本地极速直连、精确 [mm:ss] 时间码与 J/K 连播倍速审片；同步上线「1.5 手机操控」多机投屏推片工作台。</p></article><hr><article><small>2026 年 12 月 8 日 · v2026.12.08.1</small><h3>接入飞书三大云端真源与跨设备内容工厂</h3><p>保留白绿编号分组大侧边栏与默认账号算力总览（隐藏开屏弹窗直达工作站），将「1.2 选题排期」「1.3 分步合成」纳入内容工作台，并打通飞书多维表格排期库、在线总文档与 11 条成片云盘文件夹直达入口。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.26</small><h3>恢复正式入口的工作台连接</h3><p>首页随响应送达导航脚本和样式。工作台首次连接超时自动重试，并可从原页面进入独立域名的备用工作区。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.25</small><h3>合并技能与工作流目录</h3><p>Skill 和 Agent 共用搜索、用途分组与详情入口。工作流展示所用技能，可直接进入技能详情。已有收藏与旧链接继续可用。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.24</small><h3>服务商密钥与基础调用</h3><p>余额表为五家服务商提供密钥录入、复制、可选本机加密保存、基础调用与 Codex 指令。服务商密钥与工作区账单分别存放。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.23</small><h3>整理代码仓库的目录和操作</h3><p>四个页签位于页面标题下方，各自的主要操作紧邻二级标题。空目录隐藏无用筛选，导出与维护按需展开。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.22</small><h3>按内容类型浏览技能</h3><p>Skill 合集按文案、视频、图片和通用工具分组。类型作为一级分组，技能名称作为可进入详情的二级条目，支持按类型筛选。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.21</small><h3>统一工作台页面入口与返回</h3><p>侧栏和快捷入口共用页面地址，页签支持刷新、后退和前进。返回按钮优先回到上一工作位置。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.20</small><h3>稳定页内导航与个人助理 MCP</h3><p>修正长短面板切换时的垂直偏移，侧栏底部提供版本和 MCP 入口。一个工具按任务组合技能与工作流。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.19</small><h3>按用途浏览 Agent</h3><p>五个工作流按用途分组，详情包含适用场景、所需材料、使用步骤和可打开的关联 Skill。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.18</small><h3>页面留白与字体层级</h3><p>调整工作台的内边距、行距和分层圆角。手机上点开技能即可阅读详情，返回后继续浏览原分类。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.17</small><h3>按用途浏览 Skill</h3><p>8 项技能按用途分组，每项附上具体步骤、示例提问和可复制的任务。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.16</small><h3>侧栏分组导航</h3><p>按编号查找工作台、技能和系统记录入口，浅绿色标出当前页面。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.14</small><h3>内容工作台与选题交接</h3><p>打开内容工作台查看待办，带入参考作品和关联产品写稿，从素材数据预览并交接，按状态筛选回传。支持常用技能和版本检索。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.13</small><h3>余额与模型消耗对比</h3><p>对照各服务商的剩余金额和期间消耗，可登记账单与分模型费用。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.12</small><h3>DeepSeek 模型额度</h3><p>API 接口支持按账单币种查看余额、费用与模型 Token 明细。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.11</small><h3>API 额度核账</h3><p>技能中心可查看服务商余额、统计时段、接口调用和费用明细。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.10</small><h3>首页运营数据与日期安排</h3><p>首页汇总发布、阅读与内容资产。原随手记移入系统日志的日期安排。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.9</small><h3>批量预览改为封面卡片</h3><p>按封面选稿，在同一窗口连续查看正文、话题和对标出处。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.8</small><h3>技能目录与稿件筛选</h3><p>按用途查找技能，核对任务后复制。素材数据支持按编号、标题和交接状态筛选。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.7</small><h3>内容工作台合并分组</h3><p>六个入口归入内容工作台。侧栏用组标题和缩进区分两级，系统分组更名为系统记录。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.6</small><h3>内容看板整理</h3><p>笔记列表可按编号查找，交接范围跟随筛选。技能中心集中管理工具。平台分发、素材数据和我的产品依次排在侧栏底部。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.5</small><h3>稿件交接与对标出处</h3><p>批量交接包含导入稿，按当前待交接总数显示。作品资料保留采样依据，可复制 Codex 选题任务。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.4</small><h3>窄屏筛选与预览图片加载</h3><p>素材筛选随可用宽度换列，内容生成分页在小屏内滚动。公开作品缩略图可短时缓存。仅在打开内容预览时载入整批笔记。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.3</small><h3>对标笔记与派发交接</h3><p>每篇笔记有原创标题封面，可查对标作品与生财方法。稿件支持批次导入、去重、预览及交接。</p></article><hr><article><small>2026 年 12 月 1 日 · v2026.12.01.2</small><h3>个人助理与内容预览</h3><p>首页加入随手记。新增 Skill 蒸馏、我的画像和内容预览。素材支持原作缩略图，已核对的笔记可交给内容分发。</p></article><hr><article><small>2026 年 12 月 1 日 · 历史版本</small><h3>六模块统一入口</h3><p>接入对标作品、生成样片、工作笔记与项目交接。</p></article></section>';
})();
