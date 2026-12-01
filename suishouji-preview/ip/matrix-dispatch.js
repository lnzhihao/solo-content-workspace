(() => {
  const link = MatrixConnection;
  const root = document.getElementById('distribution-page-matrix');
  const platforms = {douyin:'抖音',xhs:'小红书',wechat:'视频号',kuaishou:'快手',bilibili:'B站',x:'X',facebook:'Facebook',instagram:'Instagram',youtube:'YouTube'};
  const statusNames = {ready:'已绑定',checking:'检测中',action_required:'待绑定或检测',missing:'工具未安装'};
  const receipts = {draft:'待准备',unverified:'待核对',submitted:'已提交平台',ready:'待确认提交',queued:'等待处理',sending:'提交中',checking:'检测中',skipped:'已跳过',failed:'失败',unknown:'待核对',pending:'待提交'};
  const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
  let accounts = null, results = new Map(), generation = 0, sending = false, refreshing = false;
  let receiptError = '';
  root.innerHTML = `<div class="panel-head"><div><h2>多端派发</h2><p>在这台 Mac 打开天体矩阵，连接已绑定的平台账号。</p></div><div class="matrix-controls"><button type="button" id="matrix-connect" class="primary">连接本机</button><button type="button" id="matrix-refresh" class="secondary" hidden>刷新状态</button><button type="button" id="matrix-disconnect" class="secondary" hidden>断开</button></div></div>
    <p id="matrix-connection-status" role="status"></p>
    <section id="matrix-accounts" hidden><div class="matrix-heading"><h3>本机平台账号</h3><a class="secondary" href="${link.origin}/?view=authorization" target="_blank" rel="noopener noreferrer">管理授权</a></div><ul id="matrix-platforms"></ul></section>
    <section><h3>交接草稿</h3><form id="matrix-draft-form"><label>内容草稿<select id="matrix-draft" required></select></label><label>目标平台<select id="matrix-platform"><option value="">到天体矩阵选择</option></select></label><button class="primary" type="submit">送入天体矩阵</button></form>
    <p id="matrix-send-message" role="status"></p><p class="matrix-help">交接标题和正文后，在天体矩阵添加素材、核对账号并确认发布。</p></section>
    <section><h3>本机派发记录</h3><div id="matrix-receipts" class="list"></div></section>`;
  const picker = $('#matrix-draft'), target = $('#matrix-platform'), form = $('#matrix-draft-form');
  const send = form.querySelector('button');
  for (const [value,label] of Object.entries(platforms)) target.add(new Option(label,value));
  const personal = $('#account-platform');
  for (const label of Object.values(platforms)) if (![...personal.options].some(x=>x.text===label)) personal.add(new Option(label,label));
  const connectionStatus = $('#matrix-connection-status');
  const resultMessage = $('#matrix-send-message');
  const byPlatform = text => Object.keys(platforms).find(key => platforms[key] === text || key === String(text||'').toLowerCase()) || '';

  function publicUrl(value) {
    try {const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''; } catch { return ''; }
  }

  function projectAnchor(projectId, title = '打开项目') {
    if (typeof projectId !== 'string' || !/^[a-z\d_-]{1,100}$/i.test(projectId)) return '';
    const url = new URL('/', link.origin);
    url.search = new URLSearchParams({view:'publish',project:projectId});
    return '<a class="secondary" target="_blank" rel="noopener noreferrer" href="'+esc(url.href)+'">'+title+'</a>';
  }

  function renderPicker() {
    const before = picker.value;
    picker.replaceChildren(new Option(state.drafts.length ? '请选择已保存的草稿' : '请先在内容生成中保存草稿',''));
    for (const draft of state.drafts) picker.add(new Option(draft.topic || '未命名草稿',draft.id));
    if (state.drafts.some(d=>d.id===before)) picker.value = before;
  }

  function buttons() {
    $('#matrix-connect').hidden = link.phase === 'online';
    $('#matrix-connect').textContent = link.phase === 'waiting' ? '查看连接窗口' : '连接本机';
    $('#matrix-disconnect').hidden = link.phase === 'offline';
    $('#matrix-refresh').hidden = link.phase !== 'online';
    $('#matrix-refresh').disabled = refreshing;
    send.disabled = sending || !picker.value || link.phase !== 'online';
    send.textContent = sending ? '正在交接…' : '送入天体矩阵';
  }

  function renderReceipts() {
    const out = $('#matrix-receipts');
    if (link.phase !== 'online') { out.textContent = '连接本机后可查看已交接草稿的提交结果。'; return; }
    if (receiptError) { out.textContent = receiptError; return; }
    const rows = state.drafts.filter(d => results.has(d.matrixDispatchId));
    if (!rows.length) { out.textContent = refreshing ? '正在读取本机记录…' : '这台 Mac 尚无当前工作区的交接记录。'; return; }
    out.innerHTML = rows.map(draft => {
      const item = results.get(draft.matrixDispatchId);
      const statuses = item.targets.map(row => {
        const url = publicUrl(row.url);
        return '<li>'+esc(platforms[row.platform] || row.platform)+' · '+esc(receipts[row.status] || '待核对')+
          (url?' <a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">查看作品</a>':'')+'</li>';
      }).join('');
      return '<div class="row"><div><div class="row-title">'+esc(draft.topic)+'</div>'+
        (statuses?'<ul>'+statuses+'</ul>':'<small>草稿已交接，暂无平台提交回执</small>')+'</div>'+projectAnchor(item.projectId)+'</div>';
    }).join('');
  }

  function renderAccounts() {
    $('#matrix-accounts').hidden = link.phase !== 'online';
    $('#matrix-platforms').innerHTML = accounts ? accounts.map(row=>'<li><span>'+esc(platforms[row.key] || row.name)+'</span><small data-ready="'+(row.connection==='ready')+'">'+esc(statusNames[row.connection] || '待核对')+'</small></li>').join('') : '';
    document.dispatchEvent(new Event('matrix-status'));
  }

  async function refresh() {
    const run = ++generation;
    refreshing = true;
    buttons();
    let accountsVerified = false;
    try {
      const data = await link.request('status');
      if (run !== generation) return;
      if (!Array.isArray(data?.platforms)) throw Error('未取得平台账号状态，请刷新重试。');
      const reported = data.platforms.filter(row => row && Object.hasOwn(platforms,row.key));
      if (new Set(reported.map(row=>row.key)).size !== Object.keys(platforms).length || reported.length !== Object.keys(platforms).length) throw Error('平台状态不完整，请刷新重试。');
      accounts = reported;
      accountsVerified = true;
      connectionStatus.textContent = '已连接本机天体矩阵。';
      renderAccounts();
      const ids = [...new Set(state.drafts.map(d=>d.matrixDispatchId).filter(id=>uuid.test(id)))];
      const found = new Map();
      for (let i=0; i<ids.length; i+=100) {
        const requested = ids.slice(i,i+100);
        const response = await link.request('receipts',{draftIds:requested});
        if (run !== generation) return;
        if (!Array.isArray(response?.items)) throw Error('未取得草稿回执，请刷新重试。');
        for (const item of response.items) if (requested.includes(item?.draftId) && Array.isArray(item.targets)) found.set(item.draftId,item);
      }
      receiptError = '';
      results = found;
    } catch (error) {
      if (run !== generation) return;
      connectionStatus.textContent = error.message;
      if (!accountsVerified) accounts = null;
      results.clear();
      receiptError = '本机记录暂不可用，请刷新重试。';
      renderAccounts();
    } finally {
      if (run === generation) { refreshing = false; buttons(); renderReceipts(); }
    }
  }

  document.addEventListener('matrix-connection', () => {
    ++generation;
    accounts = null;
    results.clear();
    refreshing=false;
    receiptError='';
    resultMessage.replaceChildren();
    connectionStatus.textContent = link.message || (link.phase==='online' ? '正在读取本机状态…' : '本机尚未连接。');
    renderAccounts(); renderReceipts(); buttons();
    if (link.phase==='online') void refresh();
  });

  function sourceId(draft) {
    const assign = () => {
      const stored = JSON.parse(localStorage.getItem(key) || '{}').drafts?.find(d=>d.id===draft.id);
      if (!uuid.test(draft.matrixDispatchId)) draft.matrixDispatchId = uuid.test(stored?.matrixDispatchId) ? stored.matrixDispatchId : crypto.randomUUID();
      if (stored?.matrixDispatchId !== draft.matrixDispatchId) save();
      const verified = JSON.parse(localStorage.getItem(key) || '{}').drafts?.find(d=>d.id===draft.id);
      if (verified?.matrixDispatchId !== draft.matrixDispatchId) throw Error('草稿交接编号未能保存，请检查浏览器存储后再试。');
      return draft.matrixDispatchId;
    };
    return navigator.locks ? navigator.locks.request('matrix-dispatch-'+draft.id,assign) : assign();
  }

  form.addEventListener('submit',async event => {
    event.preventDefault();
    if (sending || link.phase!=='online') return;
    const draft = state.drafts.find(d=>d.id===picker.value);
    if (!draft) return;
    const platform = target.value;
    sending = true; buttons(); resultMessage.textContent = '正在将草稿交给本机…';
    try {
      const source = await sourceId(draft);
      const data = await link.request('draft',{draft:{id:source,title:draft.topic,description:String(draft.content||''),...(platform?{platform}:{})}});
      const anchor = projectAnchor(data?.projectId,'打开项目核对');
      if (!anchor) throw Error('交接结果待核对，请刷新本机记录。');
      resultMessage.innerHTML = (data.truncated ? '已交接，文案已按长度限制截短。 ' : '已交接。 ') + anchor;
      await refresh();
    } catch (error) { resultMessage.textContent = error.message; }
    finally { sending=false; buttons(); }
  });

  function selectDraft(draftId, platform, account) {
    document.querySelector('.nav[data-view="distribution"]').click();
    $('#distribution-tab-matrix').click();
    renderPicker();
    picker.value = draftId || '';
    target.value = byPlatform(platform);
    resultMessage.textContent = account ? '排期账号为「'+account+'」，请在天体矩阵核对实际发布账号。' : '';
    buttons();
  }

  root.parentElement.addEventListener('click',event=>{
    const button=event.target.closest('[data-matrix-draft],[data-matrix-job]');
    if (!button) return;
    if (button.hasAttribute('data-matrix-job')) {
      const job=state.jobs.find(j=>j.id===button.dataset.matrixJob);
      if(job) selectDraft(job.draftId,job.platform,job.account);
    } else {
      const draft=state.drafts.find(d=>d.id===button.dataset.matrixDraft);
      if(draft) selectDraft(draft.id,state.accounts.find(a=>a.id===draft.accountId)?.platform);
    }
  });
  $('#matrix-connect').onclick = link.connect;
  $('#matrix-disconnect').onclick = () => link.disconnect();
  $('#matrix-refresh').onclick = () => void refresh();
  picker.onchange = () => { resultMessage.replaceChildren(); buttons(); };
  const updateDrafts = () => { renderPicker(); renderReceipts(); buttons(); };
  document.addEventListener('workspace-loaded',updateDrafts);
  $('#distribution-tab-matrix').addEventListener('click',updateDrafts);
  document.querySelector('.nav[data-view="distribution"]').addEventListener('click',updateDrafts);
  window.MatrixDispatch = {
    open:() => selectDraft(''),
    count:() => accounts ? accounts.filter(row=>row.connection==='ready').length : null
  };
  connectionStatus.textContent='本机尚未连接。';
  updateDrafts();
})();
