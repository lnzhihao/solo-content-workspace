/* Handoffs enhancement: preserve the existing knowledge model and editor. */
(()=>{
 const root=$('#handoffs'), originalList=$('#handoff-list').closest('.panel');
 originalList.hidden=true;
 const board=document.createElement('div'); board.className='handoffs-board';
 board.innerHTML=`<div class="panel-head"><div><h2>把项目接着做下去</h2><p>先看进度，再找下一步。交接由人工维护。</p></div><button class="primary" id="handoffs-new">新增交接</button></div><nav class="handoffs-tabs" aria-label="交接工作页"><button type="button" data-handoffs-tab="overview" aria-current="page">交接概览</button><button type="button" data-handoffs-tab="next">下一步</button><button type="button" data-handoffs-tab="history">历史查找</button></nav><div class="panel handoffs-filters"><label>所属项目<select id="handoffs-filter"></select></label><label>查找交接<input id="handoffs-query" type="search" placeholder="项目名、标题、版本或内容"></label></div><p id="handoffs-count" role="status"></p><div id="handoffs-results"></div>`;
 root.prepend(board);
 const filters=board.querySelector('.handoffs-filters');
 let tab='overview';
 const displayDate=value=>{const time=Date.parse(value);return Number.isFinite(time)?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'}).format(time)+'（北京时间）':'未记录时间';};
 const releases=()=>typeof releasedHandoffs==='undefined'?[]:releasedHandoffs;
 const records=()=>{const published=releases();return [...published,...state.handoffs.filter(row=>!published.some(r=>r.id===row.id))];};
 const isPublished=row=>releases().some(r=>r.id===row.id);
 const projectName=row=>state.projects.find(p=>p.id===row.projectId)?.name||(row.projectId===archiveProject.id?archiveProject.name:'项目资料缺失');
 const section=(label,value)=>`<div class="handoffs-section"><h3>${label}</h3><p>${esc(value||'待补充')}</p></div>`;
 function draw(){
  originalList.hidden=tab!=='history'; filters.hidden=tab==='history';
  $('#handoffs-count').hidden=$('#handoffs-results').hidden=tab==='history';
  $('#handoffs-new').hidden=tab==='history'; if(tab==='history'){renderHandoffs();return;}
  const filter=$('#handoffs-filter'), selected=filter.value;
  filter.innerHTML='<option value="">全部项目</option>'+state.projects.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  if(state.projects.some(p=>p.id===selected))filter.value=selected;
  const all=HandoffTools.find(records(),state.projects,{projectId:filter.value,query:$('#handoffs-query').value});
  const seen=new Set(); const rows=tab==='history'?all:all.filter(row=>{if(seen.has(row.projectId))return false;seen.add(row.projectId);return true;});
  $('#handoffs-count').textContent=`找到 ${all.length} 条交接 · ${tab==='history'?'显示全部历史':'每个项目显示最新一条'}`;
  $('#handoffs-new').disabled=!state.projects.length;
  $('#handoffs-results').innerHTML=rows.map(row=>`<article class="panel handoffs-record"><div class="panel-head"><div><small>${esc(projectName(row))} · ${esc(displayDate(row.updatedAt||row.createdAt))}</small><h2>${esc(row.title)}</h2></div>${isPublished(row)?'<span class="handoffs-state">随版本发布 · 只读</span>':`<button class="secondary" data-edit-handoff="${esc(row.id)}">编辑交接</button>`}</div><p class="handoffs-state">${row.openIssues?'有待解决事项':row.nextSteps?'已写下一步':'待补充下一步'}</p>${tab==='next'?section('下一步',row.nextSteps)+section('阻碍与未解决',row.openIssues)+section('当前进度',row.solution):section('当前进度',row.solution||row.goal)+section('下一步',row.nextSteps)+section('阻碍与未解决',row.openIssues)}<details><summary>所属项目材料</summary>${state.projectItems.filter(item=>item.projectId===row.projectId).map(item=>section(item.label,item.value)).join('')||'<p>尚未关联项目资料，可在代码仓库补充来源、脚本、成片与排期地址。</p>'}</details><details><summary>交接详情与验证依据</summary>${['goal','principles','tradeoffs','modules','version','tests','api','minutes','source'].map(k=>section(knowledgeLabels[k]||({api:'接口与调用状态',minutes:'决策记录',source:'来源'})[k],row[k])).join('')}</details><div class="handoffs-footer"><button class="secondary" data-handoffs-project="${esc(row.projectId)}">查看项目资料</button><button class="secondary" data-handoffs-md="${esc(row.id)}">导出 Markdown</button>${isPublished(row)?'':`<button class="secondary" data-json-handoff="${esc(row.id)}">JSON</button><button class="secondary" data-delete-handoff="${esc(row.id)}">删除</button>`}</div></article>`).join('')||`<div class="panel empty">${!state.projects.length?'先添加项目，再写第一条交接。':!records().length?'还没有交接记录，点击「新增交接」开始。':'没有匹配的记录，请调整项目或关键词。'}${!state.projects.length?'<button class="secondary" data-handoffs-project="">前往代码仓库添加项目</button>':''}</div>`;
 }
 const previousRender=renderKnowledge;
 renderKnowledge=function(){previousRender();draw();};
 $('#handoffs-filter').onchange=draw; $('#handoffs-query').oninput=draw;
 $('#handoffs-new').onclick=()=>{openHandoffEditor();if($('#handoffs-filter').value)$('#handoff-project').value=$('#handoffs-filter').value;};
 root.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  if(button.dataset.handoffsTab){tab=button.dataset.handoffsTab;root.querySelectorAll('[data-handoffs-tab]').forEach(b=>{if(b===button)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});draw();}
  if(button.dataset.editHandoff)openHandoffEditor(state.handoffs.find(r=>r.id===button.dataset.editHandoff));
  if(button.dataset.jsonHandoff){const r=state.handoffs.find(v=>v.id===button.dataset.jsonHandoff);if(r)downloadKnowledge('交接记录.json',JSON.stringify(r,null,2),'application/json');}
  if(button.dataset.deleteHandoff&&confirm('删除这条记录？')){state.handoffs=state.handoffs.filter(v=>v.id!==button.dataset.deleteHandoff);save();renderKnowledge();}
  if('handoffsProject' in button.dataset){document.querySelector('.nav[data-view="projects"]').click();const project=state.projects.find(p=>p.id===button.dataset.handoffsProject);if(project){const filter=$('#projects-filter');filter.value=project.id;filter.dispatchEvent(new Event('change'));toast(`项目：${project.name}`);}}
  if(button.dataset.handoffsMd){const row=records().find(x=>x.id===button.dataset.handoffsMd);if(row)downloadKnowledge('交接记录.md',HandoffTools.markdown(row,state.projects),'text/markdown');}
 });
 const oldTitle=document.title,eyebrow=document.querySelector('.eyebrow'),oldEyebrow=eyebrow?.innerHTML;
 const syncTheme=()=>{const active=!root.hidden;document.body.classList.toggle('handoffs-active',active);document.title=active?'Coders 交接记录 · 个人助手看板':oldTitle;if(eyebrow)eyebrow.innerHTML=active?'个人助手看板 <span>/</span> Coders 交接记录':oldEyebrow;};
 new MutationObserver(syncTheme).observe(root,{attributes:true,attributeFilter:['hidden']});syncTheme();draw();
 $('#handoff-form').addEventListener('submit',draw);
})();
// Later-loaded work pages must be selected after knowledge markup exists.
if(new URLSearchParams(location.search).get('view')==='handoffs')document.querySelector('.nav[data-view="handoffs"]').click();

function showHandoffRecord(id){
 document.querySelector('[data-handoffs-tab="history"]').click();
 selectedHandoff=id; $('#handoff-search').value=''; $('#handoff-filter').value='all';renderHandoffs();
}
