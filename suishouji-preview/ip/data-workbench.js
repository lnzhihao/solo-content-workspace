/* Data-only composition; retains referencePosts and existing resource persistence. */
(() => {
  const utils = DataWorkbenchUtils;
  titles.data = ['爆款素材榜','汇总对标账号、爆款样本与当前在跑产线，一键送入待加工库。'];
  if (!$('#data').hidden) {$('#page-title').textContent=titles.data[0];$('#page-subtitle').textContent=titles.data[1];}
  const root = $('#data');
  // Remove static screenshot-derived placeholders; no observed account is prefilled.
  root.querySelectorAll(':scope > .panel, :scope > .notice').forEach(node => {
    if (node !== referencePanel && node !== resourcePanel && node !== collectionPanel) node.remove();
  });
  const navigation = document.createElement('nav');
  navigation.className = 'data-tabs';
  navigation.setAttribute('aria-label', '抓取看板二级导航');
  navigation.innerHTML = [['materials','爆款素材'],['accounts','对标账号'],['posts','作品资料'],['sources','数据源']].map(([key,label]) => `<button type="button" class="data-tab" data-data-tab="${key}" aria-controls="data-${key}">${label}</button>`).join('');
  const materialsPage = document.createElement('div');
  materialsPage.id = 'data-materials';
  const accountsPage = document.createElement('div');
  accountsPage.id = 'data-accounts';
  accountsPage.innerHTML = `<div class="panel"><div class="panel-head"><div><h2>对标账号</h2><p>先保存真实主页，再积累作品。这里的账号与发布账号分开管理。</p></div><button class="primary" id="data-account-add">添加对标账号</button></div><div class="data-filters"><label>搜索账号<input id="data-account-search" type="search" placeholder="名称、平台或研究方向"></label><label>平台<select id="data-account-platform-filter"><option value="">全部平台</option><option>抖音</option><option>小红书</option><option>视频号</option><option>其他</option></select></label></div><div id="data-account-summary" role="status"></div><div id="data-account-list" class="list"></div></div>`;
  const postsPage = document.createElement('div'); postsPage.id = 'data-posts';
  const sourcesPage = document.createElement('div'); sourcesPage.id = 'data-sources';
  sourcesPage.innerHTML = `<div class="panel"><div class="panel-head"><div><h2>采集服务</h2><p>手动作品资料可直接使用；自动采集需完成服务配置与费用授权。</p></div><button class="secondary" id="data-status-refresh">检查接入状态</button></div><p id="data-service-status" role="status">尚未检查接入状态，不会自动调用采集接口。</p></div>`;
  root.prepend(navigation, materialsPage, accountsPage, postsPage, sourcesPage);
  postsPage.append(referencePanel);
  sourcesPage.append(collectionPanel, resourcePanel);
  $('#collect-form').addEventListener('submit', event => {event.preventDefault();event.stopImmediatePropagation();toast('采集待配置与费用授权');}, true);
  collectionPanel.querySelector('button[type="submit"]').disabled = true;
  collectionPanel.querySelector('button[type="submit"]').textContent = '采集待授权';
  $('#collect-result').textContent = '尚未执行采集。完成服务配置和调用费用授权后，再开放实际采集。';
  const panels = {materials:materialsPage,accounts:accountsPage,posts:postsPage,sources:sourcesPage};
  let materialsMounted = false;
  function selectTab(tab) {
    if (!Object.hasOwn(panels,tab)) tab = 'materials';
    if (tab === 'materials' && !materialsMounted && !root.hidden) {
      MatrixBoard.mountMaterials(materialsPage);
      materialsMounted = true;
    }
    for (const [key,page] of Object.entries(panels)) page.hidden = key !== tab;
    navigation.querySelectorAll('button').forEach(button => {
      if (button.dataset.dataTab === tab) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });

    if (tab === 'accounts') renderAccounts();
    if (tab === 'posts') renderReferences();
  }
  navigation.onclick = event => {const tab = event.target.closest('[data-data-tab]')?.dataset.dataTab;if(tab)selectTab(tab);};
  const accountDialog = document.createElement('dialog');
  accountDialog.id = 'data-account-dialog';
  accountDialog.innerHTML = `<form id="data-account-form"><div class="dialog-head"><h2 id="data-account-heading">添加对标账号</h2><button type="button" class="close" id="data-account-close" aria-label="关闭">×</button></div><label>账号名称<input id="data-account-name" required maxlength="200"></label><label>平台<select id="data-account-platform"><option>抖音</option><option>小红书</option><option>视频号</option><option>其他</option></select></label><label>真实主页链接<input id="data-account-url" type="url" required maxlength="1000" placeholder="https://..."></label><label>研究方向<textarea id="data-account-focus" maxlength="500" rows="3" placeholder="记录关注的内容方向"></textarea></label><button type="submit" class="primary">保存对标账号</button></form>`;
  document.body.append(accountDialog);
  let editingAccountId = null;
  function openAccount(account) {
    editingAccountId = account?.id || null;
    $('#data-account-form').reset();
    $('#data-account-heading').textContent = account ? '编辑对标账号' : '添加对标账号';
    $('#data-account-name').value = account?.name || '';
    $('#data-account-platform').value = account?.platform || '抖音';
    $('#data-account-url').value = account?.purpose || '';
    $('#data-account-focus').value = account?.focus || '';
    accountDialog.showModal();
  }
  $('#data-account-add').onclick = () => openAccount();
  $('#data-account-close').onclick = () => accountDialog.close();
  $('#data-account-form').onsubmit = event => {
    event.preventDefault();
    const name = $('#data-account-name').value.trim(), url = utils.safeURL($('#data-account-url').value);
    if (!name || !url) return toast('请填写账号名称及不含凭据的 HTTP(S) 主页链接');
    const platform = $('#data-account-platform').value;
    if (utils.referenceAccounts(state.resources).some(x => x.id !== editingAccountId && x.platform === platform && (x.purpose === url || x.name === name))) return toast('该平台已有同名账号或相同主页，请编辑已有账号');
    const existing = state.resources.find(x => x.id === editingAccountId);
    const record = {type:'对标账号',name,platform,purpose:url,focus:$('#data-account-focus').value.trim(),status:'手动记录',updatedAt:new Date().toISOString()};
    if (existing) {
      // Keep the manual works linked when a saved display name/platform changes.
      for (const post of state.referencePosts) if (post.account === existing.name && post.platform === existing.platform) {post.account = name;post.platform = platform;}
      Object.assign(existing,record);
    } else state.resources.push({id:id(),...record});
    save(); renderAccounts(); renderReferences(); accountDialog.close(); toast('对标账号已保存');
  };
  function renderAccounts() {
    const query = $('#data-account-search').value.trim().toLocaleLowerCase(), platform = $('#data-account-platform-filter').value;
    const rows = utils.referenceAccounts(state.resources).filter(x => (!platform || x.platform === platform) && [x.name,x.platform,x.focus].some(v => String(v || '').toLocaleLowerCase().includes(query)));
    $('#data-account-summary').textContent = `显示 ${rows.length} / ${utils.referenceAccounts(state.resources).length} 个对标账号`;
    $('#data-account-list').innerHTML = rows.map(x => `<article class="row"><div><div class="row-title">${esc(x.name)}</div><small>${esc(x.platform || '未填平台')} · ${utils.postCount(state.referencePosts,x)} 条作品 · 手动记录</small><p>${esc(x.focus || '尚未填写研究方向')}</p>${utils.safeURL(x.purpose) ? `<a href="${esc(utils.safeURL(x.purpose))}" target="_blank" rel="noopener noreferrer">查看主页</a>` : '<small>主页链接需重新填写</small>'}</div><div class="row-actions"><button class="secondary" data-data-posts="${esc(x.id)}">查看作品</button><button class="secondary" data-data-edit="${esc(x.id)}">编辑</button><button class="secondary" data-data-delete="${esc(x.id)}">删除</button></div></article>`).join('') || '<div class="empty">暂无符合条件的对标账号<small>添加真实主页，或调整筛选条件</small></div>';
  }
  $('#data-account-search').oninput = renderAccounts;
  $('#data-account-platform-filter').onchange = renderAccounts;
  accountsPage.addEventListener('click', event => {
    const button = event.target.closest('button');if (!button) return;
    const key = button.dataset.dataEdit || button.dataset.dataDelete || button.dataset.dataPosts;
    const account = utils.referenceAccounts(state.resources).find(x => x.id === key);if (!account) return;
    if (button.dataset.dataEdit) openAccount(account);
    if (button.dataset.dataDelete && confirm('删除该对标账号？已有作品资料会保留。')) {state.resources = state.resources.filter(x => x.id !== account.id);save();renderAccounts();renderResources();}
    if (button.dataset.dataPosts) {resetFilters();$('#data-post-platform').value = account.platform;$('#data-post-account').value = account.name;$('#reference-account').value = account.name;$('#reference-platform').value = account.platform;selectTab('posts');}
  });
  // Retain the original editor and list; expand filtering/export without copying its CRUD.
  const heading = referencePanel.querySelector('.panel-head');
  const add = document.createElement('button');add.className = 'primary';add.type = 'button';add.id = 'data-post-add';add.textContent = '添加作品';heading.append(add);
  const editor = document.createElement('details');editor.id = 'data-post-editor';
  const summary = document.createElement('summary');summary.textContent = '作品录入与编辑';editor.append(summary,$('#reference-form'));heading.after(editor);
  add.onclick = () => {editingReference=null;$('#reference-form').reset();$('#reference-account').value=$('#data-post-account').value;const platform=$('#data-post-platform').value;if(platform)$('#reference-platform').value=platform;editor.open = true;$('#reference-title').focus();};
  referencePanel.addEventListener('click', event => {if(event.target.dataset.editReference) editor.open = true;},true);
  $('#reference-form').addEventListener('submit', () => {if (!editingReference && $('#reference-title').value === '') editor.open = false;renderAccounts();});
  const filters = document.createElement('div');filters.className = 'data-filters';
  filters.innerHTML = `<label>平台<select id="data-post-platform"><option value="">全部平台</option></select></label><label>账号<select id="data-post-account"><option value="">全部账号</option></select></label><label>点赞指标<select id="data-post-metric"><option value="">全部记录</option><option value="measured">已提供（含 0）</option><option value="unknown">未提供</option></select></label><label>最低点赞<input id="data-post-minimum" type="number" min="0" step="1" placeholder="不限制"></label><label>排序<select id="data-post-sort"><option value="updated">最近记录</option><option value="likes">点赞从高到低</option></select></label>`;
  $('#reference-search').parentElement.after(filters);
  const actions = document.createElement('div');actions.className = 'actions';
  actions.innerHTML = '<button class="secondary" id="data-filter-reset">清空筛选</button><button class="secondary" id="data-export-csv">导出当前结果 CSV</button>';
  filters.after(actions);
  function currentFilter() {return {query:$('#reference-search').value,platform:$('#data-post-platform').value,account:$('#data-post-account').value,metric:$('#data-post-metric').value,minimum:$('#data-post-minimum').value,sort:$('#data-post-sort').value};}
  function resetFilters() {$('#reference-search').value='';filters.querySelectorAll('input,select').forEach(el => {el.value = el.id === 'data-post-sort' ? 'updated' : '';});}
  function updateOptions(selector,values) {
    const element = $(selector), current = element.value;
    const all = selector.includes('platform') ? '全部平台' : '全部账号';
    element.innerHTML = `<option value="">${all}</option>` + [...new Set(values.filter(Boolean).concat(current ? [current] : []))].sort().map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join('');element.value = current;
  }
  const originalRender = renderReferences;
  renderReferences = function() {
    renderAccounts();
    updateOptions('#data-post-platform',state.referencePosts.map(x => x.platform).concat(utils.referenceAccounts(state.resources).map(x => x.platform)));
    updateOptions('#data-post-account',state.referencePosts.map(x => x.account).concat(utils.referenceAccounts(state.resources).map(x => x.name)));
    const rows = utils.filterPosts(state.referencePosts,currentFilter());
    const all = state.referencePosts;
    originalRender(rows);
    const rowsById = new Map(rows.map(row=>[row.id,row]));
    for (const article of $('#reference-list').querySelectorAll('article')) {
      const work = rowsById.get(article.querySelector('[data-edit-reference]')?.dataset.editReference);
      if (!work) continue;
      const details = document.createElement('details');
      details.className = 'reference-source';
      const summary = document.createElement('summary');
      summary.textContent = '采样依据与选题任务';
      const meta = document.createElement('p');
      meta.textContent = work.sourceWorkId ? '作品 ID '+work.sourceWorkId+' · 批次 '+(work.sourceBatchIds||[]).join('、') : '待补充原作品 ID 与采样批次';
      const source = document.createElement('p');
      source.textContent = work.materialText ? work.materialTextKind+' · '+work.materialText : '尚无文案或结构摘要，使用前请读原作。';
      const task = document.createElement('textarea');
      task.rows = 5;
      task.readOnly = true;
      task.hidden = true;
      task.setAttribute('aria-label','给 Codex 的选题任务');
      task.value = MatrixCore.topicTask(work);
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'secondary';
      copy.textContent = '复制选题任务';
      const status = document.createElement('span');
      status.setAttribute('role','status');
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(task.value);
          status.textContent = '已复制 · 在 Codex 中生成待选题';
        } catch {
          task.hidden = false;
          task.focus();
          task.select();
          status.textContent = '可手动复制选中的任务';
        }
      };
      details.append(summary,meta,source,copy,status,task);
      article.firstElementChild.append(details);
      const rowActions = article.querySelector('.row-actions');
      if (rowActions && !rowActions.querySelector('[data-ref-send-processing]')) {
        const sendBtn = document.createElement('button');
        sendBtn.type = 'button';
        sendBtn.className = 'primary';
        sendBtn.dataset.refSendProcessing = work.id;
        sendBtn.textContent = '送入待加工库';
        sendBtn.onclick = () => {
          if (globalThis.ProcessingCenter?.enqueueFromCapture) {
            const frameId = work.sourceWorkId && globalThis.MaterialFrameIds?.has(work.sourceWorkId) ? work.sourceWorkId : '';
            const sourceCoverUrl = work.coverPath || work.sourceCoverUrl || (frameId ? '/ip/frames/' + encodeURIComponent(frameId) + '.webp' : '');
            void globalThis.ProcessingCenter.enqueueFromCapture({
              title: work.title || '对标作品复刻',
              sourceUrl: work.sourceUrl || '',
              sourceCoverUrl,
              sourceLikes: Number.isSafeInteger(work.likes) && work.likes >= 0 ? work.likes : null,
              sourcePlatform: work.platform || '',
              sourceAuthor: work.account || '',
              stepNote: '来自爆款素材榜'
            }, { autoStart: false });
          }
        };
        rowActions.prepend(sendBtn);
      }
    }
    if ($('#data-post-sort').value === 'likes') {
      const articles = [...$('#reference-list').children];const byId = new Map(articles.map(node => [node.querySelector('[data-edit-reference]')?.dataset.editReference,node]));
      for (const row of rows) if(byId.has(row.id)) $('#reference-list').append(byId.get(row.id));
    }
    const measured = rows.filter(x => Number.isSafeInteger(x.likes));
    $('#reference-summary').textContent = `显示 ${rows.length} / ${all.length} 条作品 · 已提供点赞 ${measured.length} 条 · 未提供 ${rows.length-measured.length} 条 · 点赞合计 ${measured.length ? measured.reduce((sum,x) => sum+x.likes,0) : '未提供'}`;
    $('#reference-export').disabled = $('#data-export-csv').disabled = rows.length === 0;
  };
  filters.oninput = filters.onchange = renderReferences;
  $('#reference-search').oninput = renderReferences;
  $('#data-filter-reset').onclick = () => {resetFilters();renderReferences();};
  $('#reference-export').textContent = '导出当前结果 JSON';
  $('#reference-export').onclick = () => downloadKnowledge('作品筛选结果.json',JSON.stringify({format:'solo-reference-posts-v1',exportedAt:new Date().toISOString(),filters:currentFilter(),referencePosts:utils.filterPosts(state.referencePosts,currentFilter())},null,2),'application/json');
  $('#data-export-csv').onclick = () => downloadKnowledge('作品筛选结果.csv',utils.toCSV(utils.filterPosts(state.referencePosts,currentFilter())),'text/csv;charset=utf-8');
  $('#data-status-refresh').onclick = async () => {
    const button = $('#data-status-refresh');button.disabled = true;
    try {
      const response = await fetch('/api/status',{signal:AbortSignal.timeout(4000)});
      if (!response.ok) throw Error('状态接口暂不可用');
      const status = await response.json();
      if (typeof status.everyinfra !== 'boolean') throw Error('状态接口未返回采集服务状态');
      $('#data-service-status').textContent = status.everyinfra ? '服务已配置，实际采集仍待调用费用授权。' : '自动采集未配置 · 可使用手动作品资料，不会产生采集费用。';
    } catch {$('#data-service-status').textContent = '无法确认接入状态，请稍后重试。手动作品资料仍可使用。';}
    finally {button.disabled = false;}
  };
  document.querySelector('.nav[data-view="data"]').addEventListener('click',() => {
    if (!materialsMounted && !materialsPage.hidden) {
      MatrixBoard.mountMaterials(materialsPage);
      materialsMounted = true;
    }
    renderAccounts();
  });
  renderAccounts();renderReferences();selectTab(new URLSearchParams(location.search).get('dataTab'));
})();
