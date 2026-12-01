(() => {
  const api = DouyinPublish;
  const root = document.getElementById('distribution-page-matrix');
  if (!root) return;
  root.innerHTML = `<div class="panel-head publish-header"><div><h2>抖音视频发布</h2><p id="publish-account" role="status">正在读取账号状态…</p></div>
    <div class="publish-actions"><button class="secondary" type="button" id="publish-bind" hidden>绑定抖音账号</button><button class="secondary" type="button" id="publish-refresh">刷新状态</button></div></div>
    <form id="publish-form"><fieldset id="publish-fields">
      <div class="publish-inputs"><label>视频文件<input id="publish-file" type="file" accept="video/mp4,.mp4"></label>
      <label>从草稿导入<select id="publish-draft"><option value="">直接填写</option></select></label></div>
      <video id="publish-preview" controls playsinline preload="metadata" aria-label="所选视频预览" hidden></video>
      <label>标题<input id="publish-title" type="text" placeholder="填写视频标题"></label>
      <label>正文<textarea id="publish-description" rows="3" placeholder="添加视频说明（选填）"></textarea></label>
      <label>话题<input id="publish-tags" type="text" placeholder="#话题一 #话题二"></label>
      <p class="publish-hint" id="publish-hint"></p>
      <div class="publish-actions"><button class="primary" id="publish-submit" type="submit" hidden>发布到抖音</button>
        <a href="${api.creator}" class="secondary" id="publish-creator" target="_blank" rel="noopener noreferrer">去抖音创作者中心发布</a>
        <button class="secondary" id="publish-copy" type="button">复制文案</button><button class="secondary" id="publish-share" type="button" hidden>分享视频</button></div>
    </fieldset></form><p id="publish-result" role="status" aria-live="polite"></p>
    <section class="publish-history"><div class="publish-history-head"><h3>抖音提交记录</h3><button id="publish-unbind" class="secondary" type="button" hidden>解除绑定</button></div>
      <div id="publish-receipts"></div></section>`;
  const field = id => root.querySelector('#publish-' + id);
  const fileInput = field('file'), title = field('title'), description = field('description'), topics = field('tags'), picker = field('draft');
  const result = field('result'), form = field('form'), submit = field('submit');
  const labels = {submitting:'提交中', submitted:'已提交抖音', failed:'提交失败', unknown:'结果待核实'};
  let status = null, fetchError = '', busy = false, refreshing = false, authWindow = null, binding = false, lastRecord = null;
  let currentAttempt = null, latestStatusRequest = 0, previewURL = null;
  const currentFile = () => fileInput.files?.[0];
  const caption = () => api.caption(title.value, description.value, topics.value);
  function attemptSignature() {
    const file = currentFile();
    return JSON.stringify([file?.name, file?.size, file?.lastModified, title.value.trim(), description.value.trim(), api.tags(topics.value)]);
  }
  function canShare(file) {
    try { return !!file && !!navigator.canShare?.({files:[file]}); } catch { return false; }
  }
  function controls() {
    const bound = status?.configured && status.bound;
    const file = currentFile(), error = api.videoError(file, status?.maxBytes || api.maxBytes);
    const same = currentAttempt?.signature === attemptSignature();
    const resolved = same && currentAttempt.finished;
    field('account').textContent = fetchError || (!status ? '正在读取账号状态…' : !status.configured ? '网站尚未开通抖音直发，可使用创作者中心投稿。' : bound ? '已绑定抖音账号' : '绑定抖音账号后即可在这里提交视频。');
    field('bind').hidden = !status?.configured || !!bound;
    field('bind').disabled = busy || binding;
    field('unbind').hidden = !bound;
    field('unbind').disabled = busy || binding;
    field('refresh').disabled = refreshing || busy;
    field('fields').disabled = busy;
    const captionLength = Array.from(caption()).length;
    submit.hidden = !bound;
    submit.disabled = busy || !bound || !!error || !title.value.trim() || captionLength > 1000 || resolved;
    submit.textContent = busy ? '正在提交…' : resolved ? (currentAttempt.status === 'submitted' ? '已提交抖音' : '等待核对结果') : '发布到抖音';
    const creator = field('creator');
    creator.className = bound ? 'secondary' : 'primary';
    field('copy').disabled = !caption();
    field('share').hidden = !canShare(file);
    const previous = !!file && title.value.trim() && status?.records?.some(r => r.title === title.value.trim() && ['submitted','submitting','unknown'].includes(r.status));
    field('hint').textContent = captionLength > 1000 ? '直发文案合计最多 1000 字，当前 ' + captionLength + ' 字。' : file && error ? error : previous ? '已有同标题的提交记录，请先在下方核对，以免重复发布。' : bound ? ('网站直发支持单个 MP4，最大 ' + ((status.maxBytes || api.maxBytes) / 1024 / 1024) + ' MB。') : '前往创作者中心时，请在抖音页面选择视频并粘贴文案。';
  }
  function receipts() {
    const wrap = field('receipts'), rows = Array.isArray(status?.records) ? [...status.records] : [];
    if (lastRecord && !rows.some(r => r.id === lastRecord.id)) rows.unshift(lastRecord);
    wrap.replaceChildren();
    if (!rows.length) {
      wrap.textContent = fetchError ? '暂时无法读取提交记录。' : status ? '暂无网站提交记录。' : '正在读取记录…';
      return;
    }
    const list = document.createElement('ul');
    for (const row of rows) {
      const line = document.createElement('li'), heading = document.createElement('strong'), detail = document.createElement('small');
      heading.textContent = row.title || '抖音视频';
      const date = new Date(row.createdAt || 0);
      detail.textContent = [labels[row.status] || '结果待核实', row.createdAt && !isNaN(date) ? date.toLocaleString('zh-CN', {hour12:false}) : '', row.itemId ? '作品编号 ' + row.itemId : '', row.message || ''].filter(Boolean).join(' · ');
      line.append(heading, detail); list.append(line);
    }
    wrap.append(list);
  }
  async function refresh() {
    const requestNumber = ++latestStatusRequest;
    refreshing = true; controls();
    try {
      const data = await api.request('status');
      if (requestNumber !== latestStatusRequest) return;
      if (typeof data.configured !== 'boolean' || typeof data.bound !== 'boolean') throw Error('暂时无法读取抖音授权状态。');
      status = data; fetchError = '';
    } catch (error) {
      if (requestNumber !== latestStatusRequest) return;
      status = null; fetchError = error.message || '无法读取抖音授权状态。';
    } finally {
      if (requestNumber === latestStatusRequest) {
        refreshing = false; controls(); receipts(); document.dispatchEvent(new Event('matrix-status'));
      }
    }
  }
  function loadDrafts() {
    const selected = picker.value;
    picker.replaceChildren(new Option('直接填写', ''));
    for (const draft of state.drafts) picker.add(new Option(draft.topic || '无标题草稿', draft.id));
    if (state.drafts.some(d => d.id === selected)) picker.value = selected;
  }
  function fillDraft(draft) {
    if (!draft) return;
    title.value = draft.topic || ''; description.value = draft.content || '';
    topics.value = Array.isArray(draft.tags) ? api.tags(draft.tags.join(' ')) : (typeof draft.tags === 'string' ? api.tags(draft.tags) : '');
    result.textContent = ''; controls();
  }
  function open(draft, job) {
    document.querySelector('.nav[data-view="distribution"]').click();
    document.getElementById('distribution-tab-matrix').click();
    if (draft || job) { picker.value = draft?.id || ''; fillDraft(draft || job); }
  }
  root.parentElement.addEventListener('click', e => {
    const button = e.target.closest('[data-matrix-draft],[data-matrix-job]');
    if (!button) return;
    const job = state.jobs.find(row => row.id === button.dataset.matrixJob);
    open(state.drafts.find(row => row.id === (job?.draftId || button.dataset.matrixDraft)), job);
  });
  field('bind').onclick = async () => {
    if (binding || busy) return;
    if (authWindow && !authWindow.closed) { authWindow.focus(); return; }
    authWindow = window.open('about:blank', '_blank', 'popup,width=620,height=720');
    if (!authWindow) {result.textContent = '请允许此网站弹出抖音授权窗口，再点绑定。'; return;}
    binding = true; controls();
    try {
      const {url} = await api.request('authorize', {method:'POST'});
      authWindow.location.replace(api.officialAuthorization(url));
      result.textContent = '请在抖音官方窗口确认授权。';
    } catch (error) { authWindow?.close(); authWindow = null; result.textContent = error.message; }
    finally { binding = false; controls(); }
  };
  window.addEventListener('message', async e => {
    const receipt = api.callbackReceipt(e, authWindow, location.origin);
    if (!receipt) return;
    const popup = authWindow;
    authWindow = null; binding = true; controls();
    try {
      await api.request('confirm', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({receipt})});
      result.textContent = '抖音账号已绑定。';
    } catch (error) { result.textContent = error.message; }
    finally { popup?.close(); binding = false; await refresh(); }
  });
  field('unbind').onclick = async () => {
    if (busy || binding || !window.confirm('解除此工作区的抖音账号绑定？')) return;
    binding = true; controls();
    try {
      await api.request('disconnect', {method:'POST'}); currentAttempt = null;
      result.textContent = '已解除抖音账号绑定。';
    } catch (error) { result.textContent = error.message; }
    finally { binding = false; await refresh(); }
  };
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.hidden || submit.disabled || busy) return;
    const signature = attemptSignature();
    if (currentAttempt?.signature !== signature) currentAttempt = {signature, key:crypto.randomUUID(), finished:false};
    const attempt = currentAttempt;
    const body = new FormData();
    body.set('video', currentFile()); body.set('title', title.value.trim());
    body.set('description', description.value.trim()); body.set('tags', api.tags(topics.value));
    busy = true; result.textContent = '正在上传视频，请保持页面打开。'; controls();
    try {
      const {record} = await api.request('publish', {method:'POST', headers:{'X-Idempotency-Key':attempt.key}, body});
      if (!record?.id) throw Error('未取得提交回执，请刷新记录核对。');
      lastRecord = record;
      attempt.status = record.status; attempt.finished = record.status !== 'failed';
      if (record.status === 'failed') currentAttempt = null;
      result.textContent = [labels[record.status] || '结果待核实', record.message].filter(Boolean).join(' · ');
    } catch (error) { result.textContent = error.message || '上传中断，请刷新记录核对后再试。'; }
    finally { busy = false; await refresh(); }
  });
  field('copy').onclick = async () => {
    const text = caption();
    try { await navigator.clipboard.writeText(text); result.textContent = '文案已复制。'; }
    catch {
      const copy = document.createElement('textarea'); copy.value = text;
      copy.setAttribute('aria-label','选择并复制文案'); result.replaceChildren(document.createTextNode('请复制下方文案。'), copy);
      copy.focus(); copy.select();
    }
  };
  field('share').onclick = async () => {
    const file = currentFile();
    if (!canShare(file)) return;
    try {
      await navigator.share({files:[file],title:title.value.trim(),text:caption()});
      result.textContent = '已交给所选应用，请在应用内确认发布。';
    } catch (error) { result.textContent = error.name === 'AbortError' ? '已取消分享。' : '当前设备无法分享此视频，请打开创作者中心。'; }
  };
  picker.onchange = () => fillDraft(state.drafts.find(d => d.id === picker.value));
  form.addEventListener('input', controls);
  function updatePreview() {
    const preview = field('preview'), file = currentFile();
    if (previewURL) { preview.removeAttribute('src'); preview.load(); URL.revokeObjectURL(previewURL); previewURL = null; }
    preview.hidden = !file;
    if (file) { previewURL = URL.createObjectURL(file); preview.src = previewURL; }
    controls();
  }
  fileInput.onchange = updatePreview;
  window.addEventListener('pagehide', event => {
    if (!event.persisted && previewURL) { URL.revokeObjectURL(previewURL); previewURL = null; }
  });
  field('refresh').onclick = refresh;
  document.addEventListener('workspace-loaded', loadDrafts);
  document.getElementById('distribution-tab-matrix').addEventListener('click', loadDrafts);
  window.MatrixDispatch = {open:() => open(), count:() => status ? Number(status.bound) : null};
  loadDrafts(); refresh();
})();
