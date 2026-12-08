(() => {
  const overview = document.getElementById('overview');
  const number = value => value.toLocaleString('zh-CN');
  const samples = MatrixCore.dedupe(MatrixSamples.flatMap(batch => batch.items)).length;
  const host = new URLSearchParams(location.search).get('host') === 'assistant';

  function metric(label,value,detail) {
    return `<article class="overview-metric"><h2>${label}</h2><strong>${value}</strong><small>${detail}</small></article>`;
  }

  function showOverview() {
    if (overview.hidden) return;
    const published = DistributionUtils.publishedWorks(state.jobs);
    const videos = published.filter(row => row.kind === 'video').length;
    const unknown = published.filter(row => !row.kind).length;
    const measured = published.filter(row => Number.isSafeInteger(row.reads) && row.reads >= 0);
    const reads = measured.reduce((sum,row) => sum + BigInt(row.reads), 0n);
    const statuses = {pending:0,published:0,failed:0,cancelled:0};
    for (const job of state.jobs) {
      const status = job.receipt?.status;
      statuses[Object.hasOwn(statuses,status) ? status : 'pending']++;
    }
    const flow = [['pending','待发布'],['published','已发布'],['failed','失败'],['cancelled','已取消']];
    const bound=window.MatrixDispatch?.count() ?? null;
    const assets = [['爆款素材榜','去重素材',samples],['内容生成','工作区草稿',state.drafts.length],
      ['技能与工作流','目录条目',AssistantSkills.length + AssistantAgents.length],['我的产品','已登记产品',state.resources.filter(r=>r.type==='产品').length]];
    overview.innerHTML = `
      <div class="overview-metrics">
        ${metric('绑定账号数',bound===null?'—':number(bound),bound===null?'等待网站授权状态':'已绑定的网站抖音账号')}
        ${metric('已登记账号',number(state.accounts.length),'平台分发 · 账号与人设')}
        ${metric('已发布作品',number(published.length),'人工确认 · 按作品链接去重')}
        ${metric('已发布视频',unknown === published.length && unknown ? '—' : number(videos),unknown ? unknown+' 篇待补作品类型' : '已发布作品中标记为视频')}
        ${metric('累计阅读',measured.length ? number(reads) : '—',measured.length ? '已回填 '+measured.length+' / '+published.length+' 篇' : '暂无阅读回传')}
      </div>
      <div class="overview-panels"><section class="panel"><h2>发布排期</h2>
        <dl class="overview-flow">${flow.map(([key,label])=>`<div><dt>${label}</dt><dd>${number(statuses[key])}</dd></div>`).join('')}</dl>
      </section><section class="panel"><h2>内容与工具</h2>
        <dl class="overview-assets">${assets.map(([name,label,value])=>`<div><dt>${name}<small>${label}</small></dt><dd>${number(value)}</dd></div>`).join('')}<div><dt>多端派发<small>抖音视频投稿</small></dt><dd><button type="button" class="secondary" data-overview-matrix>进入</button></dd></div></dl>
      </section></div>
      ${serverEnabled ? '' : '<p class="overview-status" role="status">显示本浏览器记录，云端数据尚未同步。</p>'}`;
    document.dispatchEvent(new Event('overview-rendered'));
  }
  document.querySelector('.nav[data-view="overview"]').addEventListener('click', showOverview);
  document.addEventListener('workspace-loaded',showOverview);
  document.addEventListener('matrix-status',showOverview);
  overview.addEventListener('click',event => { if(event.target.closest('[data-overview-matrix]')) window.MatrixDispatch.open(); });
  const log = document.getElementById('updates');
  log.insertAdjacentHTML('afterbegin','<div class="data-tabs" aria-label="系统日志"><button class="data-tab" aria-current="page">更新记录</button><a class="data-tab" id="open-date-plan" href="https://suishouji.wang/#schedule" target="_top">日期安排</a></div>');
  if (host) document.getElementById('open-date-plan').onclick = event => {
    event.preventDefault();
    const target = ['localhost','127.0.0.1'].includes(location.hostname) ? location.origin : 'https://suishouji.wang';
    parent.postMessage({type:'workspace:open-schedule'}, target);
  };
})();
