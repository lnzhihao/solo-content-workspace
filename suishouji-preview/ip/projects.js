/* Project-owned UI. Shared persistence and the standalone handoff editor stay in knowledge.js. */
(() => {
 const root=$('#projects');
 const exportContext=$('#export-context').onclick;
 const tabs=[['directory','项目目录'],['materials','仓库资料'],['versions','版本与链接'],['handoffs','查找交接']];
 let tab='directory',project='',query='',kind='',editing=null,catalogKindFilter='';
 root.innerHTML=`
  <nav class="projects-tabs" aria-label="代码仓库内部导航">${tabs.map(([key,label])=>`<button type="button" data-projects-tab="${key}">${label}</button>`).join('')}</nav>
  <section class="panel projects-panel" aria-labelledby="projects-heading">
    <div class="projects-heading">
      <div><h2 id="projects-heading"></h2><p id="projects-count" role="status"></p></div>
      <button class="primary" id="projects-add" type="button">新建项目</button>
    </div>
    <div class="projects-filters">
      <label>搜索<input id="projects-search" type="search"></label>
      <label>所属项目<select id="projects-filter"><option value="">全部项目</option></select></label>
      <label id="projects-kind-label">资料类型<select id="projects-kind"><option value="">全部类型</option>${['仓库','分支 / 版本','线上 / 预览','API 接口','架构','部署 / 数据库','文档','其他'].map(k=>`<option>${k}</option>`).join('')}</select></label>
      <button class="secondary" id="projects-clear" type="button">清除筛选</button>
    </div>
    <div id="projects-synced-section"></div>
    <div id="projects-results" class="list"></div>
  </section>
  <div hidden><div id="project-list"></div><div id="item-list"></div><select id="item-project"></select></div><dialog id="projects-dialog" aria-labelledby="projects-dialog-title"><form id="projects-editor"><div class="dialog-head"><h2 id="projects-dialog-title"></h2><button type="button" class="secondary" id="projects-close" aria-label="关闭编辑">关闭</button></div><div id="projects-fields"></div><p id="projects-error" role="alert"></p><div class="actions"><button class="primary" type="submit">保存</button><button class="secondary" type="button" id="projects-cancel">取消</button></div></form></dialog>`;
 root.append(reference);
 const name=id=>state.projects.find(p=>p.id===id)?.name||'未知项目';
 const textMatch=x=>[name(x.projectId),...Object.values(x)].join(' ').toLocaleLowerCase().includes(query.toLocaleLowerCase());
 const link=value=>{try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?`<a class="secondary" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">打开链接 ↗</a>`:'';}catch{return '';}};
  const syncedCatalog = globalThis.SyncedCatalog || null;
  function renderSyncedCatalog(){
    const mount = $('#projects-synced-section');
    if (!mount) return;
    if (!syncedCatalog || !['directory','materials','versions'].includes(tab)) {
      mount.innerHTML = '';
      return;
    }
    const q = query.toLocaleLowerCase();
    const codeRepos = (syncedCatalog.codeRepos || []).filter(r =>
      (!catalogKindFilter || catalogKindFilter === 'code') &&
      (!q || [r.name, r.description, r.defaultBranch, r.localPath, r.url].join(' ').toLocaleLowerCase().includes(q))
    );
    const contentRepos = (syncedCatalog.contentRepos || []).filter(r =>
      (!catalogKindFilter || catalogKindFilter === 'content') &&
      (!q || [r.name, r.kind, r.stats, r.location, r.syncCmd].join(' ').toLocaleLowerCase().includes(q))
    );
    const syncedTime = syncedCatalog.syncedAt ? new Date(syncedCatalog.syncedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : '未知';
    const counts = syncedCatalog.counts || {};
    const sizeMb = ((counts.localVideoBytes || 0) / 1048576).toFixed(1);

    mount.innerHTML = `
      <div class="panel" style="margin-bottom:14px;background:#f7fbf8;">
        <div class="panel-head">
          <div>
            <h3>实时同步仓库总览 <span class="badge">自动同步 · ${esc(syncedTime)}</span></h3>
            <p>代码仓库 ${esc(String(counts.codeRepos || codeRepos.length))} 个（分支 <code>${esc(syncedCatalog.currentRepo?.branch || '')}</code> @ <code>${esc(syncedCatalog.currentRepo?.head || '')}</code>） · 内容仓库 ${esc(String(counts.contentRepos || contentRepos.length))} 个（本地 ${esc(String(counts.localVideos || 0))} 条/${esc(sizeMb)} MB · 线上 ${esc(String(counts.liveVideos || 0))} 条 · 画布 ${esc(String(counts.liveCanvasProjects || 0))} 条）</p>
          </div>
          <div class="row-actions">
            <select id="projects-catalog-filter" aria-label="筛选仓库大类">
              <option value="" ${catalogKindFilter === '' ? 'selected' : ''}>全部仓库</option>
              <option value="code" ${catalogKindFilter === 'code' ? 'selected' : ''}>仅代码仓库</option>
              <option value="content" ${catalogKindFilter === 'content' ? 'selected' : ''}>仅内容仓库</option>
            </select>
            <button type="button" class="secondary" id="projects-copy-sync">复制同步命令</button>
          </div>
        </div>
        ${codeRepos.length ? `<h4>代码仓库（GitHub + 本机规则仓）</h4><div class="list" style="margin-bottom:12px;">${codeRepos.map(r => `
          <article class="row">
            <div>
              <div class="row-title">${esc(r.name)} <span class="badge">${esc(r.visibility)} · ${esc(r.defaultBranch)}${r.commit ? ` (${esc(r.commit)})` : ''}</span></div>
              <small>${esc(r.description)}</small>
              ${r.localPath ? `<br><small>本机路径：<code>${esc(r.localPath)}</code></small>` : ''}
            </div>
            <div class="row-actions">${r.url ? link(r.url) : ''}</div>
          </article>
        `).join('')}</div>` : ''}
        ${contentRepos.length ? `<h4>实际内容仓库（Google Drive / 本地成片 / 飞书 / D1）</h4><div class="list">${contentRepos.map(r => `
          <article class="row">
            <div>
              <div class="row-title">${esc(r.name)} <span class="badge">${esc(r.kind)}</span></div>
              <small>${esc(r.stats)}</small><br>
              <small>位置：<code>${esc(r.location)}</code> · 同步：<code>${esc(r.syncCmd)}</code></small>
            </div>
            <div class="row-actions">${/^https?:\/\//i.test(r.location) ? link(r.location) : ''}</div>
          </article>
        `).join('')}</div>` : ''}
      </div>
    `;
    const cf = $('#projects-catalog-filter');
    if (cf) cf.onchange = e => { catalogKindFilter = e.target.value; renderSyncedCatalog(); };
    const copyBtn = $('#projects-copy-sync');
    if (copyBtn) {
      copyBtn.onclick = async () => {
        try {
          await navigator.clipboard.writeText('node /Users/linzhihao/Desktop/codex/solo-content-workspace/scripts/sync-workspace-catalog.mjs --build');
          toast('同步命令已复制，在终端运行即可刷新最新仓库与消耗');
        } catch {
          toast('复制失败');
        }
      };
    }
  }
 function draw(){
  renderSyncedCatalog();
  const filter=$('#projects-filter');filter.innerHTML='<option value="">全部项目</option>'+state.projects.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');if(!state.projects.some(p=>p.id===project))project='';filter.value=project;
  root.querySelectorAll('[data-projects-tab]').forEach(b=>{b.setAttribute('aria-current',b.dataset.projectsTab===tab?'page':'false');});
  $('#projects-kind-label').hidden=tab!=='materials';$('#projects-add').textContent=tab==='directory'?'新建项目':tab==='handoffs'?'打开交接工作台':'添加资料';
  let rows;
  if(tab==='directory') rows=state.projects.filter(p=>(!project||p.id===project)&&textMatch(p));
  else if(tab==='handoffs')rows=allHandoffs().filter(x=>(!project||x.projectId===project)&&textMatch(x)).sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||''));
  else rows=state.projectItems.filter(x=>(!project||x.projectId===project)&&textMatch(x)&&(tab==='versions'?['仓库','分支 / 版本','线上 / 预览'].includes(x.kind):(!kind||x.kind===kind)));
  const filtering = Boolean(query || project || (tab==='materials' && kind));
  $('#projects-heading').textContent=tabs.find(([key])=>key===tab)[1];
  $('#projects-search').placeholder={directory:'搜索项目名称',materials:'搜索资料标题或内容',versions:'搜索仓库、版本或链接',handoffs:'搜索交接标题或内容'}[tab];
  const unit=tab==='directory'?'个项目':tab==='handoffs'?'条交接':'条资料';
  $('#projects-count').textContent=rows.length || filtering ? (filtering?'找到 ':'共 ')+rows.length+' '+unit : '';
  root.querySelector('.projects-filters').hidden=!rows.length && !filtering && !(syncedCatalog && ['directory','materials','versions'].includes(tab));
  filter.parentElement.hidden=!project && (tab==='directory' || !state.projects.length);
  $('#projects-clear').hidden=!filtering;
  $('#projects-results').innerHTML=rows.map(x=>tab==='directory'?`<article class="row"><div><h3>${esc(x.name)}</h3><p>${state.projectItems.filter(i=>i.projectId===x.id).length} 条资料 · ${state.handoffs.filter(h=>h.projectId===x.id).length} 条交接</p></div><div class="row-actions"><button class="secondary" data-projects-open="${esc(x.id)}">查看资料</button><button class="secondary" data-projects-rename="${esc(x.id)}" aria-label="编辑项目 ${esc(x.name)}">编辑</button></div></article>`:tab==='handoffs'?`<article class="row"><div><h3>${esc(x.title)}</h3><p>${esc(name(x.projectId))} · ${esc(x.updatedAt||'未记录时间')}</p><p class="projects-value projects-excerpt">${esc(x.solution||x.goal||'暂无摘要')}</p><details><summary>展开交接内容</summary>${knowledgeFields.map(k=>`<h4>${knowledgeLabels[k]}</h4><p class="projects-value">${esc(x[k]||'未填写')}</p>`).join('')}</details></div><button class="secondary" data-projects-handoff="${esc(x.id)}">查看 / 编辑</button></article>`:`<article class="row"><div><h3>${esc(x.label)}</h3><p>${esc(name(x.projectId))} · ${esc(x.kind||'其他')}</p><p class="projects-value">${esc(x.value)}</p></div><div class="row-actions">${link(x.value)}<button class="secondary" data-projects-edit="${esc(x.id)}" aria-label="编辑资料 ${esc(x.label)}">编辑</button><button class="secondary" data-projects-delete="${esc(x.id)}" aria-label="删除资料 ${esc(x.label)}">删除</button></div></article>`).join('')||`<div class="empty"><h3>${filtering?'没有符合条件的记录':tab==='directory'?'还没有项目':tab==='handoffs'?'此处还没有交接记录':'还没有资料'}</h3><p>${filtering?'试试其他关键词，或清除筛选。':tab==='directory'?'创建项目后，可以把仓库链接、版本和交接记录放在一起。':tab==='handoffs'?'到交接工作台编写记录，保存后可在这里查找。':'点击“添加资料”，记录仓库、文档或版本说明。'}</p></div>`;
 }
 const originalRender=renderKnowledge;renderKnowledge=function(){originalRender();draw();};
 function openEditor(type,record){editing={type,id:record?.id};$('#projects-dialog-title').textContent=(record?'编辑':'新建')+(type==='project'?'项目':'资料');$('#projects-error').textContent='';$('#projects-fields').innerHTML=type==='project'?`<label>项目名称<input name="name" required maxlength="200" value="${esc(record?.name||'')}"></label>`:`<label>所属项目<select name="projectId" required>${state.projects.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label><label>资料类型<select name="kind">${['仓库','分支 / 版本','线上 / 预览','API 接口','架构','部署 / 数据库','文档','其他'].map(k=>`<option>${k}</option>`).join('')}</select></label><label>资料标题<input name="label" required maxlength="200" value="${esc(record?.label||'')}"></label><label>地址或说明<textarea name="value" required maxlength="10000" rows="5">${esc(record?.value||'')}</textarea><small>请勿填写密钥或密码。</small></label>`;
 if(type==='item'){const f=$('#projects-editor');f.elements.projectId.value=record?.projectId||project||state.projects[0]?.id||'';f.elements.kind.value=record?.kind||(tab==='versions'?'分支 / 版本':'仓库');}$('#projects-dialog').showModal();
 }
 $('#projects-add').onclick=()=>{if(tab==='handoffs'){document.querySelector('.nav[data-view="handoffs"]').click();if(project)$('#handoff-project').value=project;return;}if(tab!=='directory'&&!state.projects.length){toast('先新建一个项目，再添加资料');tab='directory';draw();openEditor('project');return;}openEditor(tab==='directory'?'project':'item');};
 $('#projects-close').onclick=$('#projects-cancel').onclick=()=>$('#projects-dialog').close();
 $('#projects-editor').onsubmit=e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.target));for(const k in values)values[k]=values[k].trim();if(Object.values(values).some(v=>!v)||unsafeKnowledge(JSON.stringify(values))){$('#projects-error').textContent='请填写完整内容，且不要包含密钥或密码。';return;}if(editing.type==='item'&&!state.projects.some(p=>p.id===values.projectId))return;const group=editing.type==='project'?state.projects:state.projectItems;const old=group.find(x=>x.id===editing.id);if(old)Object.assign(old,values,{updatedAt:new Date().toISOString()});else group.push({id:id(),...values,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});save();renderKnowledge();$('#projects-dialog').close();toast('已保存');};
 $('#projects-filter').onchange=e=>{project=e.target.value;draw();};$('#projects-search').oninput=e=>{query=e.target.value.trim();draw();};$('#projects-kind').onchange=e=>{kind=e.target.value;draw();};$('#projects-clear').onclick=()=>{project=query=kind='';$('#projects-search').value='';$('#projects-kind').value='';draw();};
 root.addEventListener('click',e=>{const d=e.target.closest('button')?.dataset;if(!d)return;if(d.projectsTab){tab=d.projectsTab;draw();}if(d.projectsOpen){project=d.projectsOpen;tab='materials';draw();}if(d.projectsRename)openEditor('project',state.projects.find(x=>x.id===d.projectsRename));if(d.projectsEdit)openEditor('item',state.projectItems.find(x=>x.id===d.projectsEdit));if(d.projectsDelete&&confirm('删除这条资料？')){state.projectItems=state.projectItems.filter(x=>x.id!==d.projectsDelete);save();renderKnowledge();}if(d.projectsHandoff){document.querySelector('.nav[data-view="handoffs"]').click();showHandoffRecord(d.projectsHandoff);}});

 $('#export-project-file').onclick=exportContext;
 draw();
 if(new URLSearchParams(location.search).get('view')==='projects')document.querySelector('.nav[data-view="projects"]').click();
 document.title='个人助理';
})();
