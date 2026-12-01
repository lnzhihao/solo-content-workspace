(() => {
  const desk=document.getElementById('workbench');
  const modules=[
    ['data','抓取看板','浏览爆款素材，选取参考作品','materials'],
    ['generate','内容生成','建立选题、编辑剧情与草稿','brief'],
    ['preview','批量预览','逐篇审阅稿件，确认后交接'],
    ['distribution','平台分发','分配草稿、安排发布时间','drafts'],
    ['materials','素材数据','查找稿件并核对交接状态'],
    ['products','我的产品','维护产品链接，带入创作选题']
  ];
  function open(view,tab) {
    document.querySelector('.nav[data-view="'+view+'"]').click();
    if(tab) document.querySelector('[data-'+view+'-tab="'+tab+'"]')?.click();
  }
  const pending = job => !job.receipt?.status || job.receipt.status === 'pending';
  function queue(title,rows,action,button,empty){
    return '<section class="panel"><h2>'+title+' <small>'+rows.length+'</small></h2>'+
      (rows.length ? '<ul class="desk-queue">'+rows.slice(0,6).map(row=>'<li><div><strong>'+esc(row.topic||'未命名草稿')+'</strong><small>'+esc(row.time||row.scene||'')+'</small></div><button class="secondary" data-desk-'+action+'="'+esc(row.id)+'">'+button+'</button></li>').join('')+'</ul>' : '<p class="desk-empty">'+empty+'</p>')+
      (rows.length>6?'<button class="secondary" data-desk-view="distribution" data-tab="'+(action==='assign'?'drafts':'receipts')+'">查看全部</button>':'')+'</section>';
  }
  function renderDesk(){
    if(desk.hidden)return;
    const scheduled=new Set(state.jobs.filter(j=>j.receipt?.status!=='cancelled').map(j=>j.draftId));
    const drafts=state.drafts.filter(d=>!scheduled.has(d.id));
    const jobs=state.jobs.filter(pending).sort((a,b)=>String(a.time||'').localeCompare(String(b.time||'')));
    desk.innerHTML='<div class="desk-queues">'+queue('待分配草稿',drafts,'assign','安排排期','保存草稿或交接稿件后，会出现在这里。')+
      queue('待回传排期',jobs,'receipt','登记回传','目前没有待回传的排期。')+'</div><section class="panel"><h2>工作台入口</h2><div class="desk-modules">'+modules.map(([view,label,help,tab])=>'<button class="secondary" data-desk-view="'+view+'" data-tab="'+(tab||'')+'"><strong>'+label+'</strong><small>'+help+'</small></button>').join('')+'</div></section>';
  }
  desk.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.deskView){open(b.dataset.deskView,b.dataset.tab);return;}
    const assign=b.hasAttribute('data-desk-assign');
    const id=assign?b.dataset.deskAssign:b.dataset.deskReceipt;
    open('distribution',assign?'drafts':'receipts');
    if(!assign){const filter=document.querySelector('#desk-receipt-filter');filter.value='pending';filter.dispatchEvent(new Event('change'));}
    const attr=assign?'data-distribution-assign':'data-distribution-receipt';
    document.querySelector('#distribution ['+attr+'="'+CSS.escape(id)+'"]')?.click();
  };
  document.querySelector('.nav[data-view="workbench"]').addEventListener('click',renderDesk);
  document.addEventListener('workspace-loaded',renderDesk);
  renderDesk();
  if(parent!==window){
    const origin=new URLSearchParams(location.search).get('host')==='assistant' && !['127.0.0.1','localhost'].includes(location.hostname) ? 'https://suishouji.wang' : location.origin;
    document.querySelector('aside nav').addEventListener('click',e=>{
      const b=e.target.closest('.nav[data-view]');if(b)parent.postMessage({type:'workspace:view-changed',view:b.dataset.view},origin);
    });
  }

  const log=document.querySelector('#updates .panel');
  const versions=[...log.querySelectorAll('article')];
  const filter=document.createElement('label');filter.textContent='查找系统更新';
  const input=document.createElement('input');input.type='search';input.id='desk-log-search';input.placeholder='版本号或功能名称';
  filter.append(input);log.prepend(filter);
  const summary=document.createElement('p');summary.className='desk-empty';summary.setAttribute('role','status');filter.after(summary);
  input.oninput=()=>{
    const q=input.value.trim().toLowerCase();let n=0;
    for(const article of versions){article.hidden=!article.textContent.toLowerCase().includes(q);if(!article.hidden)n++;
      if(article.nextElementSibling?.tagName==='HR')article.nextElementSibling.hidden=article.hidden;}
    summary.textContent=q?'找到 '+n+' 条更新':'';
  };
})();
