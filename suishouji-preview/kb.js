/* ═══════════════════════════════════════════════════════════════════
   随手记 · 知识库页（依赖 app.js 里的 $ / $$ / api / toast / esc / go / S / authHeaders / showLogin）
   · 传文件：原件整个 POST 给服务器（存 KV + 抽文字），图片再缩一下让 GLM 看图转写
   · 建索引在浏览器这边切片、12 段一批发过去（免费版 Worker 每个请求只有 10ms CPU，大文件不能一口气在服务器切）
   · 问 AI：/api/kb/ask 回 SSE —— 先来一条 sources（出处），再是模型一个字一个字的流
   ═══════════════════════════════════════════════════════════════════ */
'use strict';
(() => {
  const K = { docs: [], kind: '', filter: '', chat: [], asking: false, loaded: false, syncing: false, queue: Promise.resolve(), stats: null };
  const MAX = 25 * 1024 * 1024, BATCH = 12;
  const kindName = { file: '文件', url: '网页', note: '笔记' };
  const fmtN = (n) => (n || 0).toLocaleString('zh-CN');
  const fmtSize = (b) => !b ? '' : b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
  const dayOf = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}`; };
  // 类型角标：统一灰底两个字，不用 emoji（2026-09-24 用户要「标准的颜色和标准的内容」）
  const icon = (d) => d.kind === 'url' ? '网页' : d.kind === 'note' ? '笔记' : /^image\//.test(d.mime || '') ? '图片' : /pdf/.test(d.mime || '') ? 'PDF'
    : /sheet|excel|csv/.test(d.mime || '') ? '表格' : /word|document/.test(d.mime || '') ? '文档' : /presentation|powerpoint/.test(d.mime || '') ? '幻灯' : '文件';

  // 和服务器 src/kb.js 的 chunkText 一样：连续切（拼回去就是原文），尽量断在空行 / 换行 / 句号上
  function chunkText(text, size = 700) {
    const out = [], n = text.length, SEPS = ['\n\n', '\n', '。', '！', '？', '. ', '；', '，', ' '];
    let i = 0;
    while (i < n) {
      let end = Math.min(n, i + size);
      if (end < n) {
        const from = i + Math.floor(size * 0.5), win = text.slice(from, end);
        for (const sep of SEPS) { const k = win.lastIndexOf(sep); if (k >= 0) { end = from + k + sep.length; break; } }
      }
      out.push(text.slice(i, end));
      i = end;
    }
    return out;
  }

  /* ───────── 载入 ───────── */
  document.addEventListener('tabshow', (e) => { if (e.detail === 'kb') enter(); });
  // app.js 的 boot() 可能在 kb.js 下载完之前就派发过 tabshow（网络慢时两个脚本之间会插进 fetch 回调），这里自己补一次
  if (S.tab === 'kb' && !$('#shell').hidden) setTimeout(enter, 0);
  async function enter() {
    if (!K.loaded) { K.loaded = true; renderChat(); }
    await Promise.all([loadDocs(), loadStats()]);
    syncEntries();
  }
  async function loadDocs() {
    try { K.docs = (await api('/kb/docs')).items; renderDocs(); }
    catch (e) { if (e.message !== '请先登录') $('#kbDocs').innerHTML = `<div class="empty small">${esc(e.message)}</div>`; }
  }
  async function loadStats() {
    try { K.stats = await api('/kb/stats'); renderStats(); } catch (_) { /* 算了 */ }
  }
  // 随手记条目补进 AI 索引（新记的条目服务器会自己补，这里兜历史 / 导入的）
  async function syncEntries() {
    if (K.syncing) return;
    K.syncing = true;
    try {
      for (let k = 0; k < 60; k++) {
        const r = await api('/kb/sync-entries', { method: 'POST' });
        if (K.stats) { K.stats.entries_indexed = Math.min(K.stats.entries, K.stats.entries - r.remaining); renderStats(); }
        if (!r.remaining || !r.done) break;
      }
    } catch (_) { /* 下次打开再补 */ }
    K.syncing = false;
    loadStats();
  }
  const upsertDoc = (d) => { const i = K.docs.findIndex((x) => x.id === d.id); if (i >= 0) K.docs[i] = d; else K.docs.unshift(d); renderDocs(); };

  /* ───────── 资料列表 ───────── */
  const STATUS = { extracting: ['抽取中', 'gray'], indexing: ['索引没建完', 'amber'], file_only: ['只存了原件', 'gray'], error: ['失败', 'bad'] };
  function renderDocs() {
    const f = K.filter.trim().toLowerCase();
    let list = K.docs;
    if (K.kind) list = list.filter((d) => d.kind === K.kind);
    if (f) list = list.filter((d) => `${d.title} ${d.file_name || ''} ${d.source_url || ''}`.toLowerCase().includes(f));
    $$('#kbKinds .chip').forEach((c) => c.classList.toggle('on', c.dataset.k === K.kind));
    $('#kbCount').textContent = K.docs.length || '';
    $('#kbDocs').innerHTML = list.length ? `<div class="list">${list.map((d) => {
      const st = STATUS[d.status];
      const meta = [kindName[d.kind], d.kind === 'file' ? fmtSize(d.size) : d.kind === 'url' ? esc((d.source_url || '').replace(/^https?:\/\//, '').slice(0, 40)) : '', d.chars ? fmtN(d.chars) + ' 字' : '', dayOf(d.created_at)].filter(Boolean).join(' · ');
      return `<div class="it kbdoc" data-doc="${d.id}"><span class="dicon">${icon(d)}</span>
        <div class="body"><div class="tx">${esc(d.title)}</div><div class="meta">${st ? `<span class="pill ${st[1]}" title="${esc(d.error || '')}">${st[0]}</span>` : ''}<span>${meta}</span></div></div>
        <div class="acts">${d.status === 'indexing' || d.status === 'error' ? '<button class="ib" data-kb="retry" title="重新建索引">↻</button>' : ''}<button class="ib" data-kb="del" title="删除">✕</button></div></div>`;
    }).join('')}</div>` : `<div class="empty small">${K.docs.length ? '没有符合的资料' : '还没有资料 · 右边拖个文件、贴段笔记或存个网页试试'}</div>`;
  }
  $('#kbKinds').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) { K.kind = c.dataset.k; renderDocs(); } });
  $('#kbFilter').addEventListener('input', (e) => { K.filter = e.target.value; renderDocs(); });
  $('#kbDocs').addEventListener('click', async (e) => {
    const row = e.target.closest('.kbdoc'); if (!row) return;
    const d = K.docs.find((x) => x.id === row.dataset.doc); if (!d) return;
    const b = e.target.closest('[data-kb]');
    if (!b) return openDoc(d.id);
    if (b.dataset.kb === 'del') return delDoc(d);
    if (b.dataset.kb === 'retry') {
      const job = addJob(d.title);
      try { const r = await api(`/kb/docs/${d.id}/reindex`, { method: 'POST' }); upsertDoc(r.doc); await indexText(r.doc, r.text, job); }
      catch (er) { setJob(job, '失败：' + er.message, 100, 'bad'); }
      loadStats();
    }
  });
  async function delDoc(d) {
    if (!confirm(`删掉《${d.title}》？原件、文字和索引会一起删掉`)) return;
    try { await api('/kb/docs/' + d.id, { method: 'DELETE' }); K.docs = K.docs.filter((x) => x.id !== d.id); renderDocs(); closeModal(); loadStats(); toast('删掉了'); }
    catch (e) { toast(e.message, true); }
  }

  /* ───────── 放东西进来 ───────── */
  $('#kbAddTabs').addEventListener('click', (e) => {
    const c = e.target.closest('.chip'); if (!c) return;
    $$('#kbAddTabs .chip').forEach((x) => x.classList.toggle('on', x === c));
    $$('.kbpane').forEach((p) => (p.hidden = p.dataset.pane !== c.dataset.t));
    const f = { note: '#kbNoteText', url: '#kbUrl' }[c.dataset.t]; if (f) $(f).focus();
  });
  const drop = $('#kbDrop');
  $('#kbFile').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
  ['dragenter', 'dragover'].forEach((t) => $('#kb').addEventListener(t, (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); drop.classList.add('over'); } }));
  $('#kb').addEventListener('dragleave', (e) => { if (!$('#kb').contains(e.relatedTarget)) drop.classList.remove('over'); });
  $('#kb').addEventListener('drop', (e) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); drop.classList.remove('over'); addFiles([...e.dataTransfer.files]); });
  document.addEventListener('paste', (e) => {   // 在知识库页（不在输入框里）⌘V 贴截图 / 文件
    if (S.tab !== 'kb' || $('#shell').hidden) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    const files = [...(e.clipboardData?.files || [])];
    if (!files.length) return;
    e.preventDefault();
    addFiles(files.map((f, i) => (f.name && f.name !== 'image.png') ? f : new File([f], `截图-${new Date().toLocaleString('zh-CN', { hour12: false }).replace(/[/:\s]/g, '').slice(0, 12)}${i ? '-' + i : ''}.png`, { type: f.type || 'image/png' })));
  });

  function addFiles(files) {
    for (const f of files) {
      if (f.size > MAX) { toast(`${f.name} 超过 25MB，没传`, true); continue; }
      if (!f.size) { toast(`${f.name} 是空文件`, true); continue; }
      const job = addJob(f.name);
      K.queue = K.queue.then(() => processFile(f, job));
    }
  }
  const TYPE_BY_EXT = { md: 'text/markdown', txt: 'text/plain', csv: 'text/csv', json: 'application/json', pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', html: 'text/html', htm: 'text/html', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', heic: 'image/heic' };
  const guessType = (name) => TYPE_BY_EXT[(name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
  async function processFile(f, job) {
    try {
      setJob(job, '上传中…', 8);
      const r = await fetch('/api/kb/upload', { method: 'POST', credentials: 'same-origin', body: f,
        headers: { ...authHeaders(), 'content-type': f.type || guessType(f.name), 'x-file-name': encodeURIComponent(f.name) } });
      if (r.status === 401) { showLogin(); throw new Error('请先登录'); }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || '上传失败（HTTP ' + r.status + '）');
      let doc = d.doc, text = d.text;
      upsertDoc(doc);
      if (d.need_vision) {
        setJob(job, 'AI 在看图…', 25);
        const img = await shrinkImage(f).catch(() => null);
        const v = await api(`/kb/docs/${doc.id}/vision`, { method: 'POST', body: { image: img } });
        doc = v.doc; text = v.text; upsertDoc(doc);
      } else setJob(job, '抽出文字了', 30);
      if (!text) { setJob(job, `只存了原件${doc.error ? '：' + doc.error : ''}`, 100, 'warn'); return; }
      await indexText(doc, text, job);
    } catch (e) { setJob(job, '失败：' + e.message, 100, 'bad'); }
    finally { loadStats(); }
  }
  // 截图常常又长又大：按像素总数缩（≤300 万像素、长边 ≤4096），字还看得清
  async function shrinkImage(file) {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, Math.sqrt(3e6 / (bmp.width * bmp.height)), 4096 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.86);
  }
  async function indexText(doc, text, job) {
    const chunks = chunkText(text);
    for (let i = 0; i < chunks.length; i += BATCH) {
      setJob(job, `建索引 ${Math.min(i + BATCH, chunks.length)} / ${chunks.length} 段`, 35 + 62 * (i / chunks.length));
      let tries = 0;
      for (;;) {
        try { await api(`/kb/docs/${doc.id}/chunks`, { method: 'POST', body: { start: i, chunks: chunks.slice(i, i + BATCH) } }); break; }
        catch (e) { if (++tries >= 3 || e.message === '请先登录') throw e; await new Promise((r) => setTimeout(r, 1200 * tries)); }
      }
    }
    const f = await api(`/kb/docs/${doc.id}/finish`, { method: 'POST', body: { total: chunks.length } });
    upsertDoc(f.doc);
    setJob(job, `好了 · ${fmtN(f.doc.chars)} 字 · ${f.doc.chunks} 段`, 100, 'ok');
  }
  $('#kbNoteSave').addEventListener('click', async () => {
    const content = $('#kbNoteText').value.trim(); if (!content) return $('#kbNoteText').focus();
    const title = $('#kbNoteTitle').value.trim(), job = addJob(title || content.split('\n')[0].slice(0, 30));
    $('#kbNoteSave').disabled = true;
    try {
      const r = await api('/kb/note', { method: 'POST', body: { title, content } });
      $('#kbNoteText').value = ''; $('#kbNoteTitle').value = '';
      upsertDoc(r.doc); await indexText(r.doc, r.text, job);
    } catch (e) { setJob(job, '失败：' + e.message, 100, 'bad'); }
    finally { $('#kbNoteSave').disabled = false; loadStats(); }
  });
  async function saveUrl() {
    const url = $('#kbUrl').value.trim(); if (!url) return $('#kbUrl').focus();
    const job = addJob(url.replace(/^https?:\/\//, '').slice(0, 40));
    $('#kbUrlSave').disabled = true;
    try {
      setJob(job, '抓网页中…', 15);
      const r = await api('/kb/url', { method: 'POST', body: { url } });
      $('#kbUrl').value = ''; upsertDoc(r.doc);
      if (!r.text) { setJob(job, '只存了链接：' + (r.doc.error || '没抓到正文'), 100, 'warn'); return; }
      setJob(job, `抓到《${r.doc.title}》`, 30);
      await indexText(r.doc, r.text, job);
    } catch (e) { setJob(job, '失败：' + e.message, 100, 'bad'); }
    finally { $('#kbUrlSave').disabled = false; loadStats(); }
  }
  $('#kbUrlSave').addEventListener('click', saveUrl);
  $('#kbUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); saveUrl(); } });

  // 进度条：每个在处理的东西一行，好了 6 秒后自己消失
  let jobN = 0;
  function addJob(name) {
    const id = 'job' + (++jobN);
    $('#kbJobs').insertAdjacentHTML('afterbegin', `<div class="job" id="${id}"><div class="jn">${esc(name)}</div><div class="js">排队中…</div><i style="width:3%"></i></div>`);
    return id;
  }
  function setJob(id, text, pct, cls) {
    const el = document.getElementById(id); if (!el) return;
    $('.js', el).textContent = text; $('i', el).style.width = Math.max(3, Math.min(100, pct)) + '%';
    if (cls) { el.classList.add(cls); if (cls === 'ok') setTimeout(() => el.remove(), 6000); }
  }

  /* ───────── 统计 + Hermes ───────── */
  function renderStats() {
    const s = K.stats; if (!s) return;
    $('#kbModel').textContent = `${s.model || 'GLM-4.7'} · 只根据你的资料回答`;
    const used = s.vectors || 0, pct = Math.min(100, Math.round(100 * used / (s.quota || 9700)));
    $('#kbStats').innerHTML = `<div class="sect">AI 能翻到的</div>
      <div class="kbnums"><div><b>${fmtN(s.docs)}</b><span>份资料</span></div><div><b>${fmtN(s.chunks)}</b><span>段文字</span></div><div><b>${fmtN(s.entries_indexed)}<small>/${fmtN(s.entries)}</small></b><span>条随手记${K.syncing ? '（同步中）' : ''}</span></div></div>
      <div class="kbq-line"><span>向量额度</span><span class="bar"><i style="width:${Math.max(1, pct)}%"></i></span><span>${fmtN(used)} / ${fmtN(s.quota)}</span></div>
      <div class="hint">原件共 ${fmtSize(s.bytes) || '0 B'}（免费 1GB）· 问答 ${esc(s.model || 'GLM-4.7')} · 看图 Llama 4 · 向量 Qwen3 · 都在 Cloudflare 免费额度里</div>`;
  }
  $('#kbHermesBtn').addEventListener('click', async () => {
    try {
      const h = await api('/kb/hermes');
      openModal({ title: '接入 Hermes', meta: 'Hermes 通过 MCP 直接查 / 写你的随手记和知识库', body: `
        <ol class="steps">
          <li>在跑 Hermes 的那台机器上打开 <code>~/.hermes/config.yaml</code>，把下面这段加进去（已经有 <code>mcp_servers:</code> 的话只加 <code>suishouji</code> 那几行）：</li>
        </ol>
        <pre class="yaml" id="hmYaml">${esc(h.yaml)}</pre>
        <div class="row"><button class="btn primary" id="hmCopy">复制配置</button><span class="hint">里面带着接口密钥，别发到群里</span></div>
        <ol class="steps" start="2">
          <li>在 Hermes 里发 <code>/reload-mcp</code>（或重启 Hermes）。</li>
          <li>之后直接跟它说：「查一下我知识库里关于 xx 的资料」「帮我记一下周五下午三点开会」「我这周排了什么」。它能用 9 个工具：搜索、问答、读全文、列资料、存笔记、存网页、记随手记、查日历、勾掉待办。</li>
        </ol>
        <div class="advice">⚠️ 现在的地址是 <code>${esc(h.url)}</code>。<b>workers.dev 在国内被墙</b>：Hermes 如果跑在国内服务器上会连不上，得先绑自己的域名（项目里的 <code>绑定域名.sh</code>），再把上面的 url 换成新域名。</div>` });
      $('#hmCopy').onclick = async () => { try { await navigator.clipboard.writeText(h.yaml); toast('复制好了'); } catch (_) { toast('复制失败，手动选中复制吧', true); } };
    } catch (e) { toast(e.message, true); }
  });

  /* ───────── 看资料全文 ───────── */
  async function openDoc(id) {
    try {
      const { doc: d, text } = await api('/kb/docs/' + id);
      const acts = [];
      if (d.has_file) acts.push(`<a class="btn" href="/api/kb/docs/${d.id}/file?download=1">下载原件</a>`);
      if (d.source_url) acts.push(`<a class="btn" href="${esc(d.source_url)}" target="_blank" rel="noopener">打开原网页</a>`);
      acts.push(`<button class="btn" id="mdDel">删除</button>`);
      const img = d.has_file && /^image\//.test(d.mime || '') ? `<img class="mdimg" src="/api/kb/docs/${d.id}/file" alt="">` : '';
      openModal({ title: d.title, meta: [kindName[d.kind], d.file_name || '', fmtSize(d.size), d.chars ? fmtN(d.chars) + ' 字' : '', d.chunks ? d.chunks + ' 段' : '', new Date(d.created_at).toLocaleString('zh-CN', { hour12: false })].filter(Boolean).join(' · '),
        acts: acts.join(''), body: img + (text ? `<div class="mdtext">${esc(text.length > 300000 ? text.slice(0, 300000) + '\n\n……（太长了，只显示前 30 万字）' : text)}</div>` : `<div class="empty small">${esc(d.error || '这份资料没有抽出文字，只存了原件')}</div>`) });
      $('#mdDel').onclick = () => delDoc(d);
    } catch (e) { toast(e.message, true); }
  }
  function openModal({ title, meta = '', acts = '', body = '' }) {
    $('#mdTitle').textContent = title; $('#mdMeta').textContent = meta; $('#mdActs').innerHTML = acts; $('#mdBody').innerHTML = body;
    $('#modal').hidden = false; $('#mdBody').scrollTop = 0;
  }
  function closeModal() { $('#modal').hidden = true; $('#mdBody').innerHTML = ''; }
  $('#mdClose').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

  /* ───────── 问 AI ───────── */
  function md(s) {   // 够用的一点点 markdown：粗体、标题、列表、[n] 引用
    return esc(s).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm, '<b>$1</b>')
      .replace(/^(\s*)[-*]\s+/gm, '$1• ').replace(/[\[【](\d{1,2})[\]】]/g, '<a class="cite" data-n="$1">$1</a>');
  }
  // 出处只列回答里真引用到的；一个都没标就列最相关的 3 条
  function shownSources(m) {
    const cited = new Set([...String(m.content || '').matchAll(/[\[【](\d{1,2})[\]】]/g)].map((x) => +x[1]));
    const list = cited.size ? m.sources.filter((s) => cited.has(s.n)) : m.sources.slice(0, 3);
    return list.length ? list : m.sources.slice(0, 3);
  }
  let chatT = 0;
  function renderChat() {
    chatT = 0;
    const box = $('#kbChat');
    if (!K.chat.length) {
      box.innerHTML = `<div class="kbhello"><b>问你自己存过的东西</b><span>比如：</span>
        ${['我存过的资料里，海外达人报价一般怎么算？', '我这周和下周排了哪些事？', '我之前记过哪些好玩的事？'].map((q) => `<button class="chip ex" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>`;
      return;
    }
    box.innerHTML = K.chat.map((m, i) => m.role === 'user' ? `<div class="qa-q">${esc(m.content)}</div>`
      : `<div class="qa-a" data-i="${i}">${m.content ? md(m.content) : m.error ? '' : '<span class="dots3"><i></i><i></i><i></i></span>'}${m.error ? `<div class="qa-err">${esc(m.error)}</div>` : ''}
        ${m.sources && m.sources.length && !m.pending ? `<div class="srcs">${shownSources(m).map((s) => `<button class="src" data-i="${i}" data-n="${s.n}" title="${esc(s.snippet)}"><b>${s.n}</b>${esc(s.type === 'doc' ? '《' + s.title + '》' : s.title.replace(/^随手记 · /, ''))}</button>`).join('')}</div>` : ''}</div>`).join('');
    box.scrollTop = box.scrollHeight;
  }
  const renderSoon = () => { if (!chatT) chatT = requestAnimationFrame(renderChat); };
  async function ask(q) {
    if (K.asking) return;
    K.asking = true; $('#kbAskBtn').disabled = true;
    const history = K.chat.filter((m) => !m.error && m.content).map(({ role, content }) => ({ role, content })).slice(-6);
    K.chat.push({ role: 'user', content: q });
    const a = { role: 'assistant', content: '', sources: [], pending: true };
    K.chat.push(a); renderChat();
    try {
      const r = await fetch('/api/kb/ask', { method: 'POST', credentials: 'same-origin', headers: { ...authHeaders(), 'content-type': 'application/json' }, body: JSON.stringify({ question: q, history }) });
      if (r.status === 401) { showLogin(); throw new Error('请先登录'); }
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || '出错了（HTTP ' + r.status + '）'); }
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true }).replace(/\r/g, '');
        let k;
        while ((k = buf.indexOf('\n\n')) >= 0) { onEvent(buf.slice(0, k), a); buf = buf.slice(k + 2); }
      }
      if (buf.trim()) onEvent(buf, a);
      if (!a.content && !a.error) a.error = 'AI 没有回答，换个问法试试';
    } catch (e) { a.error = e.message; }
    a.pending = false; K.asking = false; $('#kbAskBtn').disabled = false;
    renderChat();
  }
  function onEvent(ev, a) {
    let type = 'message', data = '';
    for (const line of ev.split('\n')) { if (line.startsWith('event:')) type = line.slice(6).trim(); else if (line.startsWith('data:')) data += line.slice(5).trim(); }
    if (!data || data === '[DONE]') return;
    try {
      const j = JSON.parse(data);
      if (type === 'sources') { a.sources = j; return; }
      if (type === 'error') { a.error = '出错了：' + j.error; return; }
      const t = j.choices?.[0]?.delta?.content ?? j.response ?? '';
      if (t) { a.content += t; renderSoon(); }
    } catch (_) { /* 半截数据，丢掉 */ }
  }
  const qBox = $('#kbQ');
  const growQ = () => { qBox.style.height = 'auto'; qBox.style.height = Math.min(qBox.scrollHeight + 2, 160) + 'px'; };
  qBox.addEventListener('input', growQ);
  qBox.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); $('#kbAskForm').requestSubmit(); } });
  $('#kbAskForm').addEventListener('submit', (e) => { e.preventDefault(); const q = qBox.value.trim(); if (!q || K.asking) return; qBox.value = ''; growQ(); ask(q); });
  $('#kbClear').addEventListener('click', () => { if (K.asking) return; K.chat = []; renderChat(); });
  $('#kbChat').addEventListener('click', (e) => {
    const ex = e.target.closest('.ex'); if (ex) { ask(ex.dataset.q); return; }
    const c = e.target.closest('.cite, .src'); if (!c) return;
    const box = c.closest('.qa-a'), m = box && K.chat[+box.dataset.i], s = m && m.sources.find((x) => x.n === +c.dataset.n);
    if (!s) return;
    if (s.type === 'doc') openDoc(s.id);
    else {
      const it = S.items.find((x) => x.id === s.id);
      openModal({ title: s.title.replace(/^随手记 · /, '随手记 · '), meta: it ? `记于 ${new Date(it.created_at).toLocaleString('zh-CN', { hour12: false })}` : '',
        acts: `<button class="btn" id="mdGo">去时间线看</button>`, body: `<div class="mdtext">${esc(it ? it.text : s.snippet)}</div>` });
      $('#mdGo').onclick = () => { closeModal(); go('line'); };
    }
  });
})();
