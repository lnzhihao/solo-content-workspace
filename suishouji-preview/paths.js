/* ═══════════════════════════════════════════════════════════════════
   随手记 · 变现路径（依赖 app.js 的 $ / $$ / api / toast / esc / S）
   2026-09-25 用户：「从我的能力和经验出发，生财里有哪些跑通的路径，按 平台 / 推广 / 产品 / 周期 看」
   内容 = bench_doc.paths（一个 JSON：能力清单 caps / 20 条路 paths / 排序 plan / 暂缓 hold / 红线 redlines / 案例 links）
   四个页签：怎么走（结论）/ 20 条路（可筛、点行展开）/ 我的牌（8 块能力）/ 案例链接
   ═══════════════════════════════════════════════════════════════════ */
'use strict';
(() => {
  const P = { d: null, loading: null, f: 'all', open: new Set() };
  const kpi = (l, v, s, c = '') => `<div class="kpi ${c}"><span>${l}</span><b>${v}</b><small>${s}</small></div>`;
  const stars = (p) => p ? `<span class="pt-stars">${'★'.repeat(p)}${'☆'.repeat(3 - p)}</span>` : '<span class="pt-warn">⚠ 慎重</span>';
  const idPill = (id, cls = '') => `<span class="pt-id ${cls}" data-pt-open="${esc(id)}">${esc(id)}</span>`;
  const byId = () => Object.fromEntries((P.d.paths || []).map((p) => [p.id, p]));

  function load() {
    if (P.d) return Promise.resolve();
    if (P.loading) return P.loading;
    P.loading = api('/bench').then((d) => { P.d = d.docs && d.docs.paths; P.loading = null; }).catch((e) => { P.loading = null; throw e; });
    return P.loading;
  }

  /* ════════ 页签 1：怎么走 ════════ */
  function renderTop() {
    const d = P.d, plan = d.plan || [];
    $('#ptHint').textContent = d.hint || '';
    const top = (d.paths || []).filter((p) => p.prio === 3).length;
    $('#ptCards').innerHTML =
      kpi('检索到的路', (d.paths || []).length, '分五组 A–E，每条都有人跑通') +
      kpi('我手里的牌', (d.caps || []).length + ' 块', '跨境 · AI 视频 · 矩阵 · 编程 …') +
      kpi('优先做的', top, '三星，其余排后面', 'acc') +
      kpi('近 30 天', (plan[0] ? plan[0].ids : []).join(' + ') || '—', plan[0] ? plan[0].title : '');
    $('#ptThesis').innerHTML = `<div class="sect">一句话结论 <span class="cnt">先看牌，再选路</span></div>
      <div class="pt-thesis">${d.thesis || ''}</div>
      <div class="pt-cons">${(d.constraints || []).map((c) => `<span class="pill gray">${esc(c)}</span>`).join('')}</div>`;
    $('#ptPlan').innerHTML = `<div class="sect">我的排序 <span class="cnt">不是清单，是先后 · 点编号看那条路的细节</span></div>
      <div class="pt-plan">${plan.map((s) => `<div class="pt-step"><span class="pt-when">${esc(s.when)}</span><b>${esc(s.title)}</b>
        <div class="pt-ids">${s.ids.map((i) => idPill(i)).join('')}</div><p>${esc(s.text)}</p></div>`).join('')}</div>`;
    $('#ptHold').innerHTML = `<div class="sect">暂缓 <span class="cnt">不是不行，是现在不合适</span></div>
      <ul class="pt-hold">${(d.hold || []).map((h) => `<li>${idPill(h.id)}<div><b>${esc(h.name)}</b> <span>${esc(h.why)}</span></div></li>`).join('')}</ul>`;
    $('#ptRed').innerHTML = `<div class="sect">两条红线 <span class="cnt">所有方案都得过这两关</span></div>
      <ul class="pt-red">${(d.redlines || []).map((r) => `<li><b>${esc(r.t)}</b><span>${esc(r.d)}</span></li>`).join('')}</ul>
      ${(d.resources || []).map((r) => `<div class="pt-src"><b>${esc(r.t)}</b> · ${esc(r.d)}</div>`).join('')}
      <div class="pt-src">${esc(d.source || '')}</div>`;
  }

  /* ════════ 页签 2：20 条路 ════════ */
  const F = {
    all: () => true, top: (p) => p.prio === 3, usd: (p) => p.tags.includes('usd'), cash: (p) => p.tags.includes('cash'), passive: (p) => p.tags.includes('passive'),
    A: (p) => p.g === 'A', B: (p) => p.g === 'B', C: (p) => p.g === 'C', D: (p) => p.g === 'D', E: (p) => p.g === 'E',
  };
  function detail(p) {
    const caps = P.d.caps || [], capName = (n) => { const c = caps.find((x) => x.n === n); return c ? `${n} ${c.name}` : String(n); };
    const links = (P.d.links || []).filter((l) => l.ids.includes(p.id));
    return `<div class="pt-dgrid">
      <div><span>用到我哪块能力</span><div class="pt-dcaps">${p.caps.map((n) => `<span class="pill gray">${esc(capName(n))}</span>`).join('')}</div></div>
      <div><span>跟坐班的兼容</span>${esc(p.compat)}</div>
      <div><span>红线 / 风险</span>${esc(p.risk)}</div>
      <div><span>周期</span>首单 ${esc(p.first)} → 回本 ${esc(p.back)} → 放大 ${esc(p.scale)}</div>
      <div class="wide"><span>一句话</span>${esc(p.tip)}</div>
      ${links.length ? `<div class="wide"><span>生财里谁走过（点开看原帖，要登录）</span><ul class="pt-dlinks">${links.map((l) => `<li><a href="${esc(l.u)}" target="_blank" rel="noopener">${esc(l.t)}</a><small>${esc(l.who)}${l.num && l.num !== '—' ? ' · ' + esc(l.num) : ''}</small></li>`).join('')}</ul></div>` : ''}
    </div>`;
  }
  function renderTable() {
    const d = P.d, all = d.paths || [], G = d.groups || {};
    const list = all.filter(F[P.f] || F.all);
    let html = `<thead><tr><th>#</th><th>方案</th><th>平台</th><th>推广方式</th><th>产品 / 收费</th><th>周期</th><th>生财参考</th><th>优先级</th></tr></thead><tbody>`;
    let lastG = '';
    for (const p of list) {
      if (P.f === 'all' && p.g !== lastG) { lastG = p.g; html += `<tr class="pt-g"><td colspan="8"><b>${esc(p.g)} · ${esc(G[p.g] ? G[p.g].name : '')}</b><small>${esc(G[p.g] ? G[p.g].sub : '')}</small></td></tr>`; }
      const open = P.open.has(p.id);
      html += `<tr class="pt-row${open ? ' open' : ''}" data-id="${esc(p.id)}">
        <td class="pt-c-id">${esc(p.id)}</td>
        <td class="pt-c-name">${esc(p.name)}<small>${esc(p.tip)}</small></td>
        <td class="pt-c-txt">${esc(p.plat)}</td>
        <td class="pt-c-txt">${esc(p.promo)}</td>
        <td class="pt-c-txt">${esc(p.product)}</td>
        <td class="pt-c-cyc"><b>${esc(p.first)}</b>回本 ${esc(p.back)}<br>放大 ${esc(p.scale)}</td>
        <td class="pt-c-txt">${esc(p.ref)}</td>
        <td class="pt-c-prio">${stars(p.prio)}<span class="pt-tag${p.prio === 3 ? ' hot' : ''}">${esc(p.tag)}</span></td></tr>`;
      if (open) html += `<tr class="pt-detail"><td colspan="8">${detail(p)}</td></tr>`;
    }
    $('#ptTable').innerHTML = html + '</tbody>';
    $('#ptNote').textContent = `${list.length} 条 · 点一行展开细节和原帖`;
    $$('#ptFilters .chip').forEach((c) => c.classList.toggle('on', c.dataset.f === P.f));
  }

  /* ════════ 页签 3：我的牌 ════════ */
  function renderCaps() {
    $('#ptCaps').innerHTML = (P.d.caps || []).map((c) => `<div class="card pt-cap">
      <div class="pt-caph"><span class="pt-capn">${c.n}</span><b>${esc(c.name)}</b></div>
      <p>${esc(c.what)}</p>
      <small>依据：${esc(c.basis)}</small>
      <div class="pt-ids">${c.used.map((i) => idPill(i)).join('')}</div></div>`).join('');
  }

  /* ════════ 页签 4：案例链接 ════════ */
  function renderLinks() {
    const ls = P.d.links || [];
    $('#ptLinks').innerHTML = `<div class="sect">生财里的对标案例 <span class="cnt">${ls.length} 条 · 点标题看原帖（生财有术要登录）</span></div>
      <table class="pt-lk"><thead><tr><th>对应方案</th><th>帖子 / 手册</th><th>作者</th><th>关键数字</th></tr></thead><tbody>${ls.map((l) =>
        `<tr><td>${l.ids.map((i) => /^[A-E]\d$/.test(i) ? idPill(i) : `<span class="pt-id g">${esc(i)}</span>`).join(' ')}</td><td><a href="${esc(l.u)}" target="_blank" rel="noopener">${esc(l.t)}</a></td><td>${esc(l.who)}</td><td class="pt-lk-num">${esc(l.num)}</td></tr>`).join('')}</tbody></table>`;
  }

  function render() {
    if (!P.d) { $('#ptThesis').innerHTML = '<div class="empty">还没有内容：先 PUT /api/bench/doc/paths</div>'; return; }
    renderTop(); renderTable(); renderCaps(); renderLinks();
  }

  /* ════════ 事件 ════════ */
  function showTab(id) {
    $$('#ptTabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === id));
    $$('#paths .tabp').forEach((p) => p.classList.toggle('on', p.id === id));
  }
  $('#paths').addEventListener('click', (e) => {
    const tb = e.target.closest('#ptTabs button[data-t]');
    if (tb) { showTab(tb.dataset.t); window.scrollTo(0, 0); return; }
    const pill = e.target.closest('[data-pt-open]');
    if (pill && !pill.classList.contains('g')) {             // 点编号：跳到「20 条路」并展开那一行
      const id = pill.dataset.ptOpen; P.f = 'all'; P.open.add(id); showTab('ptT2'); renderTable();
      const row = document.querySelector(`#ptTable tr.pt-row[data-id="${id}"]`); if (row) row.scrollIntoView({ block: 'center' });
      return;
    }
    const f = e.target.closest('#ptFilters .chip'); if (f) { P.f = f.dataset.f; renderTable(); return; }
    if (e.target.closest('a')) return;
    const row = e.target.closest('tr.pt-row'); if (row) { const id = row.dataset.id; P.open.has(id) ? P.open.delete(id) : P.open.add(id); renderTable(); }
  });

  function onTab(tab) {
    if (tab !== 'paths') return;
    load().then(render).catch((er) => { if (er.message !== '请先登录') toast(er.message, true); });
  }
  document.addEventListener('tabshow', (e) => onTab(e.detail));
  if (!$('#shell').hidden) setTimeout(() => onTab(S.tab), 0);
})();
