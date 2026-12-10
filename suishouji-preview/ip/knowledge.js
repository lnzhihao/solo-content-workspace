// The preview workspace is capability-isolated, not an authenticated secret vault.
const knowledgeFields=['goal','solution','openIssues','principles','tradeoffs','modules','version','tests','nextSteps'];
const knowledgeLabels={goal:'目标与原问题',solution:'解决方案',openIssues:'未解决',principles:'决策依据',tradeoffs:'实现取舍',modules:'改动模块',version:'提交 / PR / 部署版本',tests:'测试证据',nextSteps:'后续步骤与阻碍'};
$('#projects').innerHTML=`<div class="notice">这是体验工作区，浏览器标识不等于正式登录。普通网址和配置说明可以记录；请勿填写密码、API 密钥或 Token。</div><div class="panel"><div class="panel-head"><div><h2>项目资料中心</h2><p>记录仓库、架构、数据库、接口及部署说明。</p></div><button class="secondary" id="export-context">导出项目上下文 JSON</button></div><form id="project-form"><label>项目名称<input id="project-name" maxlength="200" required></label><button class="primary" type="submit">添加项目</button></form><div id="project-list" class="list"></div></div><div class="panel"><h2>添加或编辑资料</h2><form id="item-form"><label>所属项目<select id="item-project" required></select></label><label>类型<select id="item-kind"><option>仓库</option><option>分支 / 版本</option><option>线上 / 预览</option><option>API 接口</option><option>架构</option><option>部署 / 数据库</option><option>文档</option><option>其他</option></select></label><label>资料标题<input id="item-label" maxlength="200" required></label><label>地址或说明<textarea id="item-value" rows="4" maxlength="10000" required></textarea></label><button class="primary" type="submit">保存资料</button><button class="secondary" id="item-cancel" type="button">取消编辑</button></form><div id="item-list" class="list"></div></div>`;
const repoAddress = 'https://github.com/lnzhihao/solo-content-workspace';
const reference = document.createElement('details');
reference.className = 'panel projects-tools';
reference.innerHTML = `<summary>导出与维护</summary>
  <div class="projects-tool-list">
    <div><h3>项目上下文</h3><p>将全部项目、资料、交接和待办导出为 JSON。</p><button class="secondary" id="export-project-file" type="button">导出 JSON</button></div>
    <div><h3>跨电脑接手</h3><ul>
      <li><a href="${repoAddress}/blob/codex/ip-workbench-prototype/docs/看板维护指南.md" target="_blank" rel="noopener noreferrer">看板维护指南 ↗</a><small>源码、构建与回滚</small></li>
      <li><a href="${repoAddress}" target="_blank" rel="noopener noreferrer">个人助理的 GitHub 仓库 ↗</a><small>发布分支 codex/ip-workbench-prototype</small></li>
      <li><a href="${repoAddress}/blob/codex/ip-workbench-prototype/AGENTS.md" target="_blank" rel="noopener noreferrer">架构与发布规则 ↗</a></li>
      <li><a href="https://everyinfra.com/douyin-api" target="_blank" rel="noopener noreferrer">万有引擎接口文档 ↗</a><small>POST https://api.everyinfra.com/api/v1/social · 自动采集待接入</small></li>
    </ul></div>
  </div>`;
$('#projects').prepend(reference);
let editingItem=null;
function unsafeKnowledge(value){return /(?:api[_ -]?key|access[_ -]?token|secret|password|密码|密钥)\s*[:=：]\s*\S+/i.test(value)||/\bsk-[A-Za-z0-9_-]{16,}/.test(value)||/[?&](?:token|secret|api[_-]?key|password)=/i.test(value)||/https?:\/\/[^\s/@]+:[^\s/@]+@/i.test(value);}
function downloadKnowledge(name,body,type){const url=URL.createObjectURL(new Blob([body],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function initializeKnowledge(){
 renderKnowledge();
}
function renderKnowledge(){
 const options=state.projects.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');for(const selector of ['#item-project']){const el=$(selector);if(!el)continue;const previous=el.value;el.innerHTML=options;if(state.projects.some(x=>x.id===previous))el.value=previous;}
 const projectList=$('#project-list'),itemList=$('#item-list');
 if(projectList)projectList.innerHTML=state.projects.map(x=>`<div class="row"><div><div class="row-title">${esc(x.name)}</div><small>ID: ${esc(x.id)}</small></div></div>`).join('')||'<div class="empty">暂无项目</div>';
 if(itemList)itemList.innerHTML=state.projectItems.map(x=>`<div class="row"><div><div class="row-title">${esc(x.label)} <span class="muted">· ${esc(x.kind)}</span></div><small>${esc(x.value)}</small><br><small>项目: ${esc(state.projects.find(p=>p.id===x.projectId)?.name||'未知')}</small></div><div class="row-actions"><button class="secondary" data-edit-item="${esc(x.id)}">编辑</button><button class="secondary" data-delete-item="${esc(x.id)}">删除</button></div></div>`).join('')||'<div class="empty">暂无资料</div>';
 renderHandoffs();
}
$('#project-form').onsubmit=e=>{e.preventDefault();const name=$('#project-name').value.trim();if(unsafeKnowledge(name)){toast('请勿填写密钥或密码');return;}state.projects.push({id:id(),name,createdAt:new Date().toISOString()});save();e.target.reset();renderKnowledge();toast('项目已保存');};
$('#item-form').onsubmit=e=>{e.preventDefault();const values={projectId:$('#item-project').value,kind:$('#item-kind').value,label:$('#item-label').value.trim(),value:$('#item-value').value.trim(),updatedAt:new Date().toISOString()};if(!values.projectId||!values.label||!values.value)return;if(unsafeKnowledge(JSON.stringify(values))){toast('请勿填写密钥或密码');return;}const old=state.projectItems.find(x=>x.id===editingItem);if(old)Object.assign(old,values);else state.projectItems.push({id:id(),...values});editingItem=null;save();e.target.reset();renderKnowledge();toast('资料已保存');};
$('#item-cancel').onclick=()=>{editingItem=null;$('#item-form').reset();};
$('#export-context').onclick=()=>{const result={format:'solo-project-context-v1',exportedAt:new Date().toISOString(),projects:state.projects.some(p=>p.id===archiveProject.id)?state.projects:[archiveProject,...state.projects],projectItems:state.projectItems,handoffs:allHandoffs(),notes:state.notes.filter(n=>n.kind==='待办')};downloadKnowledge('项目上下文.json',JSON.stringify(result,null,2),'application/json');};
document.addEventListener('click',e=>{const t=e.target;if(t.dataset.editItem){const x=state.projectItems.find(v=>v.id===t.dataset.editItem);if(!x)return;editingItem=x.id;for(const k of ['project','kind','label','value'])$(`#item-${k}`).value=x[k==='project'?'projectId':k];$('#item-form').scrollIntoView();}if(t.dataset.deleteItem&&confirm('删除这条资料？')){state.projectItems=state.projectItems.filter(x=>x.id!==t.dataset.deleteItem);save();renderKnowledge();}});
