/* Distribution owns its secondary pages; existing workspace persistence stays authoritative. */
(() => {
 const root=$('#distribution');
 const accountPanel=$('#accounts').closest('.panel'),jobPanel=$('#jobs').closest('.panel');
 accountPanel.dataset.distributionPage='accounts';jobPanel.dataset.distributionPage='schedule';
 root.querySelector('.stats').hidden=true;
 root.querySelector('.notice').textContent='排期使用北京时间。';
 const tabs=document.createElement('div');tabs.className='distribution-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','平台分发工作页');
 const pages=[['matrix','多端派发'],['onefish','一鱼三吃包装'],['accounts','账号与人设'],['drafts','草稿分配'],['schedule','发布排期'],['receipts','回传状态']];
 tabs.innerHTML=pages.map(([key,name])=>`<button type="button" role="tab" id="distribution-tab-${key}" aria-controls="distribution-page-${key}" data-distribution-tab="${key}">${name}</button>`).join('');
 root.prepend(tabs);
 const matrixPanel=document.createElement('div');matrixPanel.className='panel matrix-dispatch';matrixPanel.dataset.distributionPage='matrix';root.append(matrixPanel);
 const onefishPanel=document.createElement('div');onefishPanel.className='panel';onefishPanel.dataset.distributionPage='onefish';onefishPanel.innerHTML='<div class="panel-head"><div><h2>抖音 / 小红书 / 视频号 · 一鱼三吃差异化包装</h2><p>同源母片按三端角色拆解封装；小红书严格遵循正文中立去品牌、评论区自然承接 hiCreator 合规铁律。</p></div><select id="onefish-project-select" aria-label="选择合成项目" style="width:auto;min-width:260px;margin:0;"></select></div><div id="onefish-cards" class="oft-grid"></div>';root.append(onefishPanel);
 const draftPanel=document.createElement('div');draftPanel.className='panel';draftPanel.dataset.distributionPage='drafts';draftPanel.innerHTML='<div class="panel-head"><div><h2>草稿分配</h2><p>选择已保存的内容，分配发布账号并安排时间。</p></div><button class="secondary" id="distribution-create">前往内容生成</button></div><div id="distribution-drafts" class="list"></div>';root.append(draftPanel);
 const receiptPanel=document.createElement('div');receiptPanel.className='panel';receiptPanel.dataset.distributionPage='receipts';receiptPanel.innerHTML='<div class="panel-head"><div><h2>回传状态</h2><p>登记人工确认的作品链接和阅读数。抖音网站提交记录可在「多端派发」查看。</p></div></div><div id="distribution-receipts" class="list"></div>';root.append(receiptPanel);
 for(const panel of root.querySelectorAll('[data-distribution-page]')){panel.id='distribution-page-'+panel.dataset.distributionPage;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby','distribution-tab-'+panel.dataset.distributionPage);}
 jobPanel.querySelector('.panel-head p').textContent='按计划时间排序，可修改账号和时间。';
 const dialog=document.createElement('dialog');dialog.id='distribution-dialog';dialog.innerHTML=`<form id="distribution-schedule-form"><div class="dialog-head"><h2>安排发布排期</h2><button type="button" class="close" aria-label="关闭排期">×</button></div><p id="distribution-topic"></p><label>发布账号<select id="distribution-account" required></select></label><label>计划发布时间 · 北京时间<input id="distribution-time" type="datetime-local" required></label><p id="distribution-error" role="alert"></p><button class="primary wide" type="submit">保存排期</button></form>`;document.body.append(dialog);
 const receiptDialog=document.createElement('dialog');receiptDialog.id='distribution-receipt-dialog';receiptDialog.innerHTML=`<form id="distribution-receipt-form"><div class="dialog-head"><h2>登记人工回传</h2><button type="button" class="close" aria-label="关闭回传">×</button></div><p id="distribution-receipt-topic"></p><label>状态<select id="distribution-status"><option value="pending">待发布</option><option value="published">已发布（人工确认）</option><option value="failed">发布失败</option><option value="cancelled">已取消</option></select></label><label>作品链接（已发布必填）<input id="distribution-url" type="url" maxlength="2000" placeholder="https://"></label><label>作品类型<select id="receipt-kind"><option value="">未标注</option><option value="video">视频</option><option value="note">图文</option></select></label><label>阅读数（选填）<input id="receipt-reads" type="number" min="0" step="1" placeholder="按平台显示的阅读数填写"></label><label>备注<textarea id="distribution-note" maxlength="1000" rows="3"></textarea></label><p id="distribution-receipt-error" role="alert"></p><button class="primary wide" type="submit">保存人工回传</button></form>`;document.body.append(receiptDialog);
 let active='matrix',draftId=null,jobId=null,receiptId=null;
 const statusText=j=>({pending:'待发布',published:'已发布 · 人工确认',failed:'发布失败 · 人工记录',cancelled:'已取消'}[j.receipt?.status]||'待授权 · 未发布');
 function showTab(key){active=pages.some(p=>p[0]===key)?key:'matrix';root.querySelector('.notice').hidden=active==='matrix';tabs.querySelectorAll('button').forEach(b=>{const selected=b.dataset.distributionTab===active;b.setAttribute('aria-selected',selected);b.tabIndex=selected?0:-1;});root.querySelectorAll('[data-distribution-page]').forEach(p=>p.hidden=p.dataset.distributionPage!==active);}
 tabs.addEventListener('click',e=>{const b=e.target.closest('[data-distribution-tab]');if(b)showTab(b.dataset.distributionTab);});
 tabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const index=pages.findIndex(p=>p[0]===active);const next=e.key==='Home'?0:e.key==='End'?pages.length-1:(index+(e.key==='ArrowRight'?1:-1)+pages.length)%pages.length;showTab(pages[next][0]);tabs.querySelector('[aria-selected="true"]').focus();});
 const filter=document.createElement('label');filter.textContent='筛选回传状态';
 const receiptFilter=document.createElement('select');receiptFilter.id='desk-receipt-filter';
 for(const [key,text] of [['','全部状态'],['pending','待发布'],['published','已发布'],['failed','发布失败'],['cancelled','已取消']])receiptFilter.add(new Option(text,key));
 filter.append(receiptFilter);$('#distribution-receipts').before(filter);
 receiptFilter.onchange=renderDistribution;
 function renderDistribution(){
  $('#distribution-drafts').innerHTML=state.drafts.length?state.drafts.map(d=>`<div class="row"><div><div class="row-title">${esc(d.topic)}</div><small>${esc(state.accounts.find(a=>a.id===d.accountId)?.name||'尚未关联账号')} · ${esc(d.scene||'未设置场景')}</small><p>${/^\/ip\/note-covers\/\d+\.webp$/.test(d.coverPath||'')?'<a href="'+esc(d.coverPath)+'" target="_blank" rel="noopener noreferrer">打开派发封面</a>':''}</p><p class="distribution-preview">${esc(String(d.content||'').slice(0,160))}</p></div><div class="row-actions"><button class="secondary" data-matrix-draft="${esc(d.id)}">用此稿发抖音</button><button class="secondary" data-distribution-assign="${esc(d.id)}">选择账号并排期</button></div></div>`).join(''):'<div class="empty">还没有可分配的草稿<small>先在内容生成中保存草稿，再回到这里安排。</small></div>';
  const jobs=[...state.jobs].sort((a,b)=>String(a.scheduledAt||a.time).localeCompare(String(b.scheduledAt||b.time)));
  $('#jobs').innerHTML=jobs.length?jobs.map(j=>`<div class="row"><div><div class="row-title">${esc(j.topic)}</div><small>${esc(state.accounts.find(a=>a.id===j.accountId)?.name||j.account||'原账号已删除')} · ${esc(String(j.time||'时间待补充').replace('T',' '))} 北京时间</small></div><div class="row-actions"><span class="badge">${statusText(j)}</span>${!['published','cancelled'].includes(j.receipt?.status)?'<button class="secondary" data-matrix-job="'+esc(j.id)+'">用此稿发抖音</button>':''}<button class="secondary" data-distribution-edit="${esc(j.id)}">编辑排期</button><button class="secondary" data-distribution-receipt="${esc(j.id)}">登记回传</button><button class="secondary" data-remove-job="${esc(j.id)}">移除</button></div></div>`).join(''):'<div class="empty">暂无发布排期<small>打开草稿分配，选择账号与发布时间。</small><button class="secondary" data-distribution-go="drafts">去分配草稿</button></div>';
  const filtered=jobs.filter(j=>!receiptFilter.value || (j.receipt?.status||'pending')===receiptFilter.value);
  $('#distribution-receipts').innerHTML=filtered.length?filtered.map(j=>`<div class="row"><div><div class="row-title">${esc(j.topic)}</div><small>${esc(j.account)} · ${statusText(j)}</small>${j.receipt?.url?`<a class="secondary" href="${esc(safeLink(j.receipt.url))}" target="_blank" rel="noopener noreferrer">查看作品</a>`:''}${j.receipt?.kind?'<small> · '+(j.receipt.kind==='video'?'视频':'图文')+'</small>':''}${Number.isSafeInteger(j.receipt?.reads)?'<small> · 阅读 '+j.receipt.reads.toLocaleString('zh-CN')+'</small>':''}${j.receipt?.note?`<p class="distribution-preview">${esc(j.receipt.note)}</p>`:''}</div><button class="secondary" data-distribution-receipt="${esc(j.id)}">${j.receipt?'编辑人工回传':'登记人工回传'}</button></div>`).join(''):jobs.length?'<p class="empty">没有此状态的排期</p>':'<div class="empty">还没有发布结果<small>创建排期后，可在这里人工登记结果。</small></div>';
  renderOneFish();
 }
 function renderOneFish(){
  const sel=document.getElementById('onefish-project-select');
  const box=document.getElementById('onefish-cards');
  if(!sel||!box||!globalThis.StudioUtils)return;
  const projects=globalThis.VideoStudioWorkbench?globalThis.VideoStudioWorkbench.getProjects():globalThis.StudioUtils.DEFAULT_STUDIO_PROJECTS;
  const current=sel.value;
  sel.innerHTML=projects.map(p=>`<option value="${esc(p.id)}">${esc((p.code?p.code+' · ':'')+p.title)}</option>`).join('');
  if(projects.some(p=>p.id===current))sel.value=current;
  const picked=projects.find(p=>p.id===sel.value)||projects[0];
  if(!picked){box.innerHTML='<p class="empty">请先在剪辑工作台创建项目</p>';return;}
  const pack=globalThis.StudioUtils.buildThreePlatformPack(picked);
  box.innerHTML=[
    ['douyin',pack.douyin],
    ['xiaohongshu',pack.xiaohongshu],
    ['channels',pack.channels]
  ].map(([key,item])=>`
    <article class="oft-card">
      <div class="topic-card-top"><strong>${esc(item.platform)}</strong><button type="button" class="secondary" data-copy-oft="${esc(key)}">复制文案</button></div>
      <small style="color:#475569;">${esc(item.pacing)}</small>
      <div class="oft-rule">${esc(item.compliance)}</div>
      <pre>${esc(item.copy)}</pre>
      ${item.commentLead?`<div><small style="font-weight:700;color:#176334;">评论区承接话术（点击可复制）</small><pre>${esc(item.commentLead)}</pre><button type="button" class="secondary" style="margin-top:6px;" data-copy-oft-comment="1">复制小红书评论话术</button></div>`:''}
    </article>
  `).join('');
 }
 document.addEventListener('change',e=>{if(e.target.id==='onefish-project-select')renderOneFish();});
 document.addEventListener('click',async e=>{
  const copyKey=e.target.closest('[data-copy-oft]')?.dataset.copyOft;
  const copyComment=e.target.closest('[data-copy-oft-comment]');
  if(!copyKey&&!copyComment)return;
  const sel=document.getElementById('onefish-project-select');
  const projects=globalThis.VideoStudioWorkbench?globalThis.VideoStudioWorkbench.getProjects():globalThis.StudioUtils?.DEFAULT_STUDIO_PROJECTS||[];
  const picked=projects.find(p=>p.id===sel?.value)||projects[0];
  if(!picked||!globalThis.StudioUtils)return;
  const pack=globalThis.StudioUtils.buildThreePlatformPack(picked);
  const text=copyComment?pack.xiaohongshu.commentLead:pack[copyKey]?.copy;
  if(!text)return;
  try{await navigator.clipboard.writeText(text);toast('已复制三端包装文案');}catch{toast('复制失败，请手动选中复制');}
 });
 function safeLink(value){try{const url=new URL(value);if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password)return url.href;}catch{}return '#';}
 function openSchedule(draft,job){if(!draft){toast('原草稿不存在，无法编辑此排期');return;}if(!state.accounts.length){toast('请先在账号与人设中添加账号');showTab('accounts');return;}draftId=draft.id;jobId=job?.id||null;$('#distribution-topic').textContent=draft.topic;$('#distribution-account').innerHTML='<option value="">请选择发布账号</option>'+state.accounts.map(a=>`<option value="${esc(a.id)}">${esc(a.name)} · ${esc(a.platform)}</option>`).join('');$('#distribution-account').value=job?.accountId||draft.accountId||'';$('#distribution-time').value=job?.time?.replace(' ','T').slice(0,16)||'';$('#distribution-error').textContent='';dialog.showModal();}
 // Capture legacy schedule actions so the original prompt handler never runs.
 document.addEventListener('click',e=>{const target=e.target.closest('[data-schedule],[data-distribution-assign],[data-distribution-edit],[data-distribution-receipt],[data-distribution-go]');if(!target)return;e.stopImmediatePropagation();if(target.dataset.distributionGo){showTab(target.dataset.distributionGo);return;}const edit=target.dataset.distributionEdit,receipt=target.dataset.distributionReceipt;
  if(receipt){const job=state.jobs.find(j=>j.id===receipt);if(!job)return;receiptId=receipt;$('#distribution-receipt-topic').textContent=job.topic;$('#distribution-status').value=job.receipt?.status||'pending';$('#distribution-url').value=job.receipt?.url||'';$('#distribution-note').value=job.receipt?.note||'';$('#receipt-kind').value=job.receipt?.kind||'';$('#receipt-reads').value=job.receipt?.reads??'';$('#distribution-receipt-error').textContent='';receiptDialog.showModal();return;}
  const job=edit?state.jobs.find(j=>j.id===edit):null;openSchedule(state.drafts.find(d=>d.id===(job?.draftId||target.dataset.distributionAssign||target.dataset.schedule)),job);
 },true);
 $('#distribution-create').onclick=()=>document.querySelector('.nav[data-view="generate"]').click();
 dialog.querySelector('.close').onclick=()=>dialog.close();receiptDialog.querySelector('.close').onclick=()=>receiptDialog.close();
 $('#distribution-schedule-form').onsubmit=e=>{e.preventDefault();try{const data=DistributionUtils.validateSchedule({id:jobId,draftId,accountId:$('#distribution-account').value,time:$('#distribution-time').value},state);const job=state.jobs.find(j=>j.id===jobId);if(job)Object.assign(job,data);else state.jobs.push({id:id(),...data});save();render();dialog.close();document.querySelector('.nav[data-view="distribution"]').click();showTab('schedule');toast('排期已保存，尚未自动发布');}catch(error){$('#distribution-error').textContent=error.message;}};
 $('#distribution-receipt-form').onsubmit=e=>{e.preventDefault();try{const job=state.jobs.find(j=>j.id===receiptId);if(!job)throw Error('排期已不存在');job.receipt=DistributionUtils.validateReceipt({status:$('#distribution-status').value,url:$('#distribution-url').value,kind:$('#receipt-kind').value,reads:$('#receipt-reads').value,note:$('#distribution-note').value});save();render();receiptDialog.close();showTab('receipts');toast('人工回传已保存');}catch(error){$('#distribution-receipt-error').textContent=error.message;}};
 const originalRender=render;render=function(){originalRender();renderDistribution();};
 renderDistribution();showTab(new URLSearchParams(location.search).get('distributionTab')||'matrix');
})();
