/* Content generation owns only #generate; workspace persistence stays in app.js. */
(() => {
 const root=$('#generate');if(!root)return;
 const errors={EMPTY_TOPIC:'请填写事件主题',TOPIC_LIMIT:'事件主题最多 80 字',EMPTY_DRAFT:'草稿正文不能为空',CONTENT_LIMIT:'正文最多 10000 字，请缩短后保存',MISSING_ACCOUNT:'对应账号不存在，请先恢复账号',INVALID_TIME:'请选择有效的计划时间',PAST_TIME:'计划时间应晚于当前时间'};
 const report=error=>toast(errors[error.message]||'操作未完成，请重试');
 let changed=false,active='brief',savedSignature='',pendingHandoff=null;
 const signature=d=>JSON.stringify([d?.topic,d?.content]);
 const permit=()=>!changed||confirm('当前草稿尚未保存，放弃这些修改？');
 const notice=root.querySelector('.notice');notice.innerHTML='编导 SOP 规范：4 段公式（0-3s 黄金钩子 → 3-12s 痛点放大 → 12-45s 8-14字短句实操 → 45-60s 总结 CTA）· 品牌词 <code>hiCreator</code> 强制按 <code>Hi Creator</code> 分词并先听写验音轨再驱口型。<button type="button" class="secondary" id="generate-sync-studio" style="margin-left:10px;padding:4px 10px;">同步到剪辑工作台 →</button>';
 root.addEventListener('click', e => {
   if (e.target.id !== 'generate-sync-studio') return;
   const title = $('#generate-draft-topic')?.value?.trim() || $('#topic')?.value?.trim() || '新建分步口播稿';
   const content = $('#draft-content')?.value?.trim() || '';
   const lines = content.split(/\n+/).map(x => x.trim()).filter(Boolean).slice(0, 6);
   if (globalThis.VideoStudioWorkbench) {
     globalThis.VideoStudioWorkbench.createFromTopic({ code: 'TP-NEW', title, ratio: '50% 干货', hook: lines[0] || title });
     toast('已推送到剪辑分步合成工作台');
   }
 });
 root.classList.add('generate-workspace');
 const tabs=document.createElement('div');tabs.className='generate-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','内容生成工作标签');
 const definitions=[['brief','主题与人设'],['editor','剧情编辑'],['library','草稿库'],['models','模型接入']];
 const panes={};
 for(const [name,title] of definitions){
  const button=document.createElement('button');button.type='button';button.id=`generate-tab-${name}`;button.textContent=title;button.dataset.generateTab=name;button.setAttribute('role','tab');button.setAttribute('aria-controls',`generate-pane-${name}`);tabs.append(button);
  const pane=document.createElement('section');pane.id=`generate-pane-${name}`;pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',button.id);panes[name]=pane;
 }
 const form=$('#generate-form'),formPanel=form.closest('.panel'),outputPanel=$('#output').closest('.panel'),libraryPanel=$('#drafts').closest('.panel');
 panes.brief.append(formPanel,MatrixBoard.createPilot());panes.editor.append(outputPanel);panes.library.append(libraryPanel);panes.models.append(modelPanel);
 root.querySelector('.split')?.remove();root.replaceChildren(tabs,notice,...Object.values(panes));
 function select(name,focus=false){active=name;for(const button of tabs.children){const selected=button.dataset.generateTab===name;button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;if(selected&&focus)button.focus();}for(const [key,pane] of Object.entries(panes))pane.hidden=key!==name;}
 tabs.addEventListener('click',e=>{const name=e.target.closest('[data-generate-tab]')?.dataset.generateTab;if(name)select(name);});
 tabs.addEventListener('keydown',e=>{const keys=['ArrowLeft','ArrowRight','Home','End'];if(!keys.includes(e.key))return;e.preventDefault();const index=definitions.findIndex(x=>x[0]===active),next=e.key==='Home'?0:e.key==='End'?3:(index+(e.key==='ArrowRight'?1:3))%4;select(definitions[next][0],true);});
 formPanel.querySelector('h2').textContent='从一个日常冲突开始';
 formPanel.querySelector('.panel-head p').textContent='选好账号，确认角色，再写下这次发生的事。';
 form.querySelector('[type=submit]').textContent='生成模板初稿 →';
 $('#persona').maxLength=2000;
 const personaNote=document.createElement('small');personaNote.className='generate-help';personaNote.textContent='默认带入账号人设；本次修改只用于当前草稿。';$('#persona').after(personaNote);
 let briefContext={};
 const contextBox=document.createElement('div');contextBox.className='desk-context';form.prepend(contextBox);
 function renderContext(){
   contextBox.replaceChildren();
   for(const [kind,title] of [['source','参考作品'],['product','关联产品']]){
     const item=briefContext[kind];if(!item)continue;
     const line=document.createElement('div'),a=document.createElement('a'),clear=document.createElement('button');
     a.textContent=title+' · '+item.title;a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';
     clear.type='button';clear.className='secondary';clear.textContent='移除';clear.setAttribute('aria-label','移除'+title);
     clear.onclick=()=>{delete briefContext[kind];renderContext();};line.append(a,clear);contextBox.append(line);
   }
 }
 document.addEventListener('compose-with-source',e=>{
   const d=e.detail,product=!!d.productUrl,title=product?d.productName:d.sourceTitle;
   const raw=product?d.productUrl:d.sourceUrl;
   let url;try{url=new URL(raw);}catch{return;}
   if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return;
   const kind=product?'product':'source';
   const topic=$('#topic');
   if(!topic.value.trim()||topic.value===briefContext[kind]?.title.slice(0,80))topic.value=title.slice(0,80);
   briefContext[kind]={title,url:url.href};renderContext();
   document.querySelector('.nav[data-view="generate"]').click();select('brief');topic.focus();
 });
 function syncPersona(){const account=state.accounts.find(a=>a.id===$('#gen-account').value);$('#persona').value=account?.persona||'';}
 $('#gen-account').addEventListener('change',syncPersona);syncPersona();
 const missing=document.createElement('div');missing.className='generate-account-empty';missing.innerHTML='<p>先建立一个发布账号，之后可带入人设并交给分发。</p><button type="button" class="secondary">去添加账号</button>';formPanel.prepend(missing);
 missing.querySelector('button').onclick=()=>{document.querySelector('.nav[data-view="distribution"]').click();$('#add-account').click();};
 function refreshAccounts(){missing.hidden=state.accounts.length>0;form.querySelector('[type=submit]').disabled=!state.accounts.length;}
 new MutationObserver(()=>{refreshAccounts();if(!$('#persona').value)syncPersona();}).observe($('#gen-account'),{childList:true});refreshAccounts();
 outputPanel.querySelector('h2').textContent='剧情编辑';outputPanel.querySelector('.panel-head p').textContent='修改对白、释义与分镜，保存后再交给分发。';
 const status=document.createElement('p');status.id='generate-edit-status';status.className='generate-help';status.setAttribute('role','status');outputPanel.querySelector('.panel-head').after(status);
 function updateStatus(){changed=!!currentDraft&&signature(currentDraft)!==savedSignature;status.textContent=currentDraft?(changed?'有未保存的修改':'草稿已保存到工作区'):'尚未生成草稿';}
 showDraft=function(d){
  if(!permit())return false;
  currentDraft=DraftEditing.clone(d);savedSignature=state.drafts.some(x=>x.id===d.id)?signature(d):'';
  const output=$('#output');output.classList.remove('empty');output.replaceChildren();
  const context=document.createElement('p');context.className='generate-help';context.textContent=`${state.accounts.find(a=>a.id===d.accountId)?.name||'账号已删除'} · ${d.scene||'未设置场景'}`;
  for (const [label,link] of [[d.sourceTitle||'参考作品',d.sourceUrl],[d.productName||'关联产品',d.productUrl]]) {
    if(!link)continue;
    let url;try{url=new URL(link);}catch{continue;}
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password)continue;
    const a=document.createElement('a');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=label;context.append(' · ',a);
  }
  const topicLabel=document.createElement('label');topicLabel.textContent='草稿主题';const topic=document.createElement('input');topic.id='generate-draft-topic';topic.maxLength=80;topic.value=d.topic;topicLabel.append(topic);
  const contentLabel=document.createElement('label');contentLabel.textContent='正文 · 粤语对白、普通话释义与分镜';const area=document.createElement('textarea');area.id='draft-content';area.rows=20;area.value=d.content;contentLabel.append(area);
  const count=document.createElement('small');count.className='generate-help';
  const edit=()=>{currentDraft.topic=topic.value;currentDraft.content=area.value;count.textContent=`${area.value.length} / 10000 字`;count.classList.toggle('generate-invalid',area.value.length>10000);updateStatus();};
  topic.addEventListener('input',edit);area.addEventListener('input',edit);output.append(context,topicLabel,contentLabel,count);$('#output-actions').hidden=false;edit();select('editor');return true;
 };
 function persist(){if(!currentDraft)return false;try{GenerateWorkspace.save(state.drafts,currentDraft);}catch(error){report(error);return false;}savedSignature=signature(currentDraft);changed=false;save();render();updateStatus();toast('草稿已保存到工作区');return true;}
 $('#save-draft').onclick=persist;
 $('#copy-draft').onclick=async()=>{if(!currentDraft)return;try{await navigator.clipboard.writeText(currentDraft.content);toast('已复制当前编辑内容');}catch{toast('复制失败，请手动选择正文复制');}};
 form.addEventListener('submit',e=>{
  e.preventDefault();e.stopImmediatePropagation();if(!permit())return;
  const account=state.accounts.find(a=>a.id===$('#gen-account').value),topic=$('#topic').value.trim();if(!account||!topic){toast('请先选择账号并填写主题');return;}
  const scene=$('#scene').value,persona=$('#persona').value.trim()||account.persona||'嘴硬心软的街坊猫';
  // showDraft handles replacement confirmation above; reset only after approval.
  changed=false;showDraft({id:id(),accountId:account.id,topic,scene,persona,...(briefContext.source?{sourceTitle:briefContext.source.title,sourceUrl:briefContext.source.url}:{}),...(briefContext.product?{productName:briefContext.product.title,productUrl:briefContext.product.url}:{}),content:GenerateWorkspace.template({topic,scene,persona})});
 },true);
 const toDistribution=document.createElement('button');toDistribution.type='button';toDistribution.className='secondary';toDistribution.textContent='保存并交给分发';$('#output-actions').append(toDistribution);
 const search=document.createElement('label');search.textContent='查找草稿';const query=document.createElement('input');query.type='search';query.id='generate-draft-search';query.placeholder='搜索主题、正文或账号';search.append(query);libraryPanel.querySelector('.panel-head').after(search);
 const summary=document.createElement('p');summary.className='generate-help';search.after(summary);
 const noMatches=document.createElement('p');noMatches.className='empty';noMatches.textContent='没有匹配的草稿，试试其他关键词。';$('#drafts').after(noMatches);
 function filter(){const q=query.value.trim().toLocaleLowerCase();let count=0;const rows=$('#drafts').querySelectorAll('.row');for(const row of rows){const draft=state.drafts.find(d=>d.id===row.querySelector('[data-open-draft]')?.dataset.openDraft);const matched=!q||[draft?.topic,draft?.content,state.accounts.find(a=>a.id===draft?.accountId)?.name].join(' ').toLocaleLowerCase().includes(q);row.hidden=!matched;if(matched)count++;const open=row.querySelector('[data-open-draft]');if(open)open.textContent='编辑';const schedule=row.querySelector('[data-schedule],[data-generate-handoff]');if(schedule){schedule.dataset.generateHandoff=schedule.dataset.schedule||schedule.dataset.generateHandoff;delete schedule.dataset.schedule;schedule.textContent='交给分发';}}summary.textContent=`共 ${state.drafts.length} 条草稿${q?` · 找到 ${count} 条`:''}`;noMatches.hidden=!rows.length||count>0;}
 query.addEventListener('input',filter);new MutationObserver(filter).observe($('#drafts'),{childList:true});filter();
 libraryPanel.querySelector('.panel-head p').textContent='编辑已保存的剧情，或选择时间交给分发。';
 const create=document.createElement('button');create.type='button';create.className='primary';create.textContent='新建剧情';create.onclick=()=>select('brief');libraryPanel.querySelector('.panel-head').append(create);
 const dialog=document.createElement('dialog');dialog.id='generate-handoff';dialog.innerHTML='<form><div class="dialog-head"><h2>交给分发</h2><button type="button" class="close" aria-label="关闭排期">×</button></div><p id="generate-handoff-summary"></p><label>计划发布时间 · 北京时间<input id="generate-handoff-time" type="datetime-local" required></label><p class="generate-help">保存当前正文到排期。平台待授权，不会自动发布。</p><button class="primary wide" type="submit">加入分发排期</button></form>';document.body.append(dialog);dialog.querySelector('.close').onclick=()=>dialog.close();
 function handoff(d){if(!state.accounts.some(a=>a.id===d.accountId)){toast(errors.MISSING_ACCOUNT);return;}pendingHandoff=DraftEditing.clone(d);$('#generate-handoff-summary').textContent=`${d.topic} · ${state.accounts.find(a=>a.id===d.accountId).name}`;$('#generate-handoff-time').value='';dialog.showModal();}
 toDistribution.onclick=()=>{if(persist())handoff(currentDraft);};
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();try{const job=GenerateWorkspace.handoff({draft:pendingHandoff,accounts:state.accounts,time:$('#generate-handoff-time').value,id:id()});if(state.jobs.some(j=>j.draftId===job.draftId&&j.accountId===job.accountId&&!['published','cancelled'].includes(j.receipt?.status))){toast('该草稿已有待处理排期，请在平台分发编辑原排期');return;}state.jobs.push(job);save();render();dialog.close();toast('已加入分发排期，等待平台授权');document.querySelector('.nav[data-view="distribution"]').click();document.querySelector('#distribution-tab-schedule')?.click();}catch(error){report(error);}};
 root.addEventListener('click',e=>{const button=e.target.closest('button');if(!button)return;if(button.dataset.openDraft){e.stopPropagation();const d=state.drafts.find(x=>x.id===button.dataset.openDraft);if(d)showDraft(d);}if(button.dataset.generateHandoff){e.stopPropagation();const d=state.drafts.find(x=>x.id===button.dataset.generateHandoff);if(d){if(currentDraft?.id===d.id&&changed){toast('请先保存正在编辑的草稿');select('editor');return;}handoff(d);}}if(button.dataset.deleteDraft&&currentDraft?.id===button.dataset.deleteDraft){if(!permit()){e.stopPropagation();return;}/* the existing delete handler owns confirmation and persistence */}},false);
 new MutationObserver(()=>{if(!currentDraft){changed=false;status.textContent='尚未生成草稿';}}).observe($('#output'),{childList:true});
 window.addEventListener('beforeunload',e=>{if(changed){e.preventDefault();e.returnValue='';}});
 // Live model calls require a separate service connection and user authorization.
 aiBtn.disabled=true;aiBtn.textContent='AI 生成 · 待接入授权';aiBtn.title='当前请使用模板初稿；接入模型并授权后再开启服务调用。';
 const pricing=modelPanel.querySelector('.notice');if(pricing)pricing.textContent='文本、图像、配音与视频模型均待接入。费用、可用模型和音色请在服务商官方文档核实；本页不会发起付费调用。';
 modelPanel.querySelector('h2').textContent='模型接入';modelPanel.querySelector('.panel-head p').textContent='接入后再逐项验证剧情、图像、粤语配音和视频效果。';
  function brand(){document.body.classList.add('light-workspace');document.title='个人助理';$('#page-title').textContent='创作｜编导分镜脚本';$('#page-subtitle').textContent='按 8-14 字短句撰写口播稿、核验 Hi Creator 音轨读音，再送入剪辑分步合成。';}
 document.querySelector('.nav[data-view="generate"]').addEventListener('click',brand);
 if(!root.hidden)brand();
 select('brief');updateStatus();
})();
