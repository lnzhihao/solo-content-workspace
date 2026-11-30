/* ═══════════════════════════════════════════════════════════════════
   随手记 · 人生系统（依赖 app.js 的 $ / $$ / api / toast / esc / S / create / patch / today）
   2026-09-24 用户：「整个网站的架构重新探索：我的人生是几部分、什么特别重要」
   八个维度 德智体美财业亲衡：内容在 bench_doc.lifeos（一个 JSON），自评分在 bench_doc.scores
   这个文件管四块：总览上那一行（轮盘 / 本周三件 / 习惯）、人生系统页、习惯页、周回顾页
   配色沿用生财有术绿（--sc）
   ═══════════════════════════════════════════════════════════════════ */
'use strict';
(() => {
  const L = { doc: null, scores: {}, habits: [], loaded: false, loading: null, open: {} };
  const SC = (getComputedStyle(document.documentElement).getPropertyValue('--sc') || '#2fae4f').trim();
  const SC_FILL = 'rgba(47,174,79,.14)';

  function load(force) {
    if (L.loaded && !force) return Promise.resolve(L);
    if (L.loading) return L.loading;
    L.loading = api('/bench').then((d) => {
      L.doc = (d.docs && d.docs.lifeos) || null;
      L.scores = (d.docs && d.docs.scores) || {};
      L.habits = d.habits || [];
      L.loaded = true; L.loading = null; return L;
    }).catch((e) => { L.loading = null; throw e; });
    return L.loading;
  }
  const dims = () => (L.doc && L.doc.dims) || [];
  const score = (id) => L.scores[id] != null ? L.scores[id] : (L.doc && L.doc.default_scores && L.doc.default_scores[id]) || 5;
  const scored = () => Object.keys(L.scores).length > 0;
  const lowest = (n = 2) => dims().slice().sort((a, b) => (score(a.id) - a.target) - (score(b.id) - b.target)).slice(0, n);
  const fmt = (v) => (Number.isInteger(v) ? v : v.toFixed(1));

  /* ── 轮盘：8 根轴，实心绿 = 现在，虚线 = 目标 ── */
  function wheel(size) {
    const D = dims(), n = D.length || 8, c = size / 2, r = size / 2 - 48;   // 留 48px 给外圈的「德 6」标签，不然左右两个会被裁
    const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [c + Math.cos(a) * r * v / 10, c + Math.sin(a) * r * v / 10]; };
    const ring = (v) => D.map((_, i) => pt(i, v).join(',')).join(' ');
    let s = `<svg class="lf-wheel" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="人生八维">`;
    for (const v of [10, 7.5, 5, 2.5]) s += `<polygon points="${ring(v)}" fill="${v === 10 ? '#f5f8f7' : 'none'}" stroke="#e1e8e5"/>`;
    D.forEach((_, i) => { const [x, y] = pt(i, 10); s += `<line x1="${c}" y1="${c}" x2="${x}" y2="${y}" stroke="#e1e8e5"/>`; });
    s += `<polygon points="${D.map((d, i) => pt(i, d.target).join(',')).join(' ')}" fill="none" stroke="#b5c3bd" stroke-dasharray="4 3"/>`;
    s += `<polygon points="${D.map((d, i) => pt(i, score(d.id)).join(',')).join(' ')}" fill="${SC_FILL}" stroke="${SC}" stroke-width="2" stroke-linejoin="round"/>`;
    D.forEach((d, i) => {
      const [x, y] = pt(i, score(d.id)); s += `<circle cx="${x}" cy="${y}" r="3.5" fill="${SC}"/>`;
      const [lx, ly] = pt(i, 12.4);
      s += `<text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="middle" class="lf-wl"><tspan class="lf-wt">${d.tag}</tspan><tspan dx="3">${fmt(score(d.id))}</tspan></text>`;
    });
    return s + '</svg>';
  }

  /* ════════ 总览那一行 ════════ */
  function renderHomeRow() {
    if (!L.doc) return;
    const low = lowest(2);
    $('#lfHomeWheel').innerHTML = `<div class="sect">人生八维 <span class="cnt">${scored() ? '最缺：' + low.map((d) => d.tag).join('、') : '还没打分，先用预填'}</span><a class="more" data-go="life">去打分 ›</a></div>
      <div class="lf-wheelwrap">${wheel(230)}</div>`;

    const musts = S.items.filter((i) => i.kind === 'todo' && !i.done && i.tags.includes('本周必须')).slice(0, 3);
    $('#lfHomeMusts').innerHTML = `<div class="sect">本周三件必须 <span class="cnt">${musts.length} / 3</span>${musts.length < 3 ? '<a class="more" id="lfAddMust">+ 加一件</a>' : ''}</div>
      ${musts.length ? `<div class="lf-musts">${musts.map((m, i) => `<div class="lf-must"><i>${i + 1}</i><span>${esc(m.text.replace(/#本周必须/g, '').trim())}</span><button class="ck" data-lf-must="${m.id}" title="干成了"></button></div>`).join('')}</div>`
        : '<div class="empty small">《四千周》：一周只选三件。想干的事里加 #本周必须 就会出现在这里</div>'}
      <div class="lf-foot">最低两维要补的：${low.map((d) => `<b>${d.tag}</b> ${esc(d.weekly[0])}`).join('<br>')}</div>`;

    const H = L.habits, done = H.filter((h) => h.done).length, todo = H.filter((h) => !h.done).slice(0, 4);
    if ($('#lfHomeHabits')) $('#lfHomeHabits').innerHTML = `<div class="sect">习惯 <span class="cnt">${done} / ${H.length} 做到了</span><a class="more" data-go="habits">全部 ›</a></div>
      <div class="lf-prog"><i style="width:${H.length ? (done / H.length) * 100 : 0}%"></i></div>
      ${todo.length ? `<div class="lf-hablist">${todo.map((h) => `<div class="lf-hab"><button class="ck" data-lf-hab="${h.id}" title="做到了"></button><span>${esc(h.text)}</span></div>`).join('')}</div>` : '<div class="empty small">都做到了</div>'}`;
    const n = $('#navHabitN'); if (n) n.textContent = H.length - done || '';
  }

  /* ════════ 人生系统页 ════════ */
  function renderLife() {
    const d = L.doc;
    if (!d) { $('#lfTop').innerHTML = '<div class="card"><div class="empty">还没有内容</div></div>'; return; }
    const D = d.dims, low = lowest(2);
    $('#lfHint').textContent = `八个维度，每季打一次分，最低的两项就是下一季要补的 · 资料更新于 ${d.updated}`;

    // 北极星 + 轮盘 + 打分表
    $('#lfTop').innerHTML = `
      <div class="card lf-hero"><div class="lf-hero-t">${esc(d.north.title)}</div><div class="lf-hero-l">${esc(d.north.line)}</div><div class="lf-src">${esc(d.north.from)}</div></div>
      <div class="lf-topgrid">
        <div class="card lf-wheelcard"><div class="sect">现在的形状 <span class="cnt">实线现在 · 虚线目标</span></div><div class="lf-wheelwrap">${wheel(340)}</div>
          <div class="hint lf-center">${scored() ? '拖右边的滑条改分，自动保存' : '下面是我按你的情况预填的，拖滑条改成你自己的'}</div></div>
        <div class="card">
          <div class="sect">打分 <span class="cnt">0 = 完全失控，10 = 不用再管</span></div>
          <table class="lf-score">${D.map((x) => `<tr data-dim="${x.id}"><td class="lf-tag"><i>${x.tag}</i></td><td class="lf-nm"><b>${esc(x.name)}</b><small>${esc(x.one)}</small></td>
            <td class="lf-sl"><input type="range" min="0" max="10" step="0.5" value="${score(x.id)}" data-lf-score="${x.id}"><b class="lf-val">${fmt(score(x.id))}</b><span class="lf-tg">/ ${x.target}</span></td></tr>`).join('')}</table>
          <div class="lf-season"><div class="sect small">这一季先补这两个</div>${low.map((x) => `<div class="lf-seas"><i>${x.tag}</i><div><b>${esc(x.name)}</b> · 现在 ${fmt(score(x.id))}，目标 ${x.target}<ul>${x.weekly.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div></div>`).join('')}</div>
        </div>
      </div>
      <div class="lf-stack">
        <div class="lf-stack-l">底座</div><div class="lf-stack-r">${['body', 'balance'].map(chip).join('')}<span>身体和时间是所有计划的地基。哈佛 85 年追踪 + Attia：没有这两个，上面全塌</span></div>
        <div class="lf-stack-l">承重</div><div class="lf-stack-r">${['family', 'wealth', 'work'].map(chip).join('')}<span>Gallup 150 国调查的五要素里占了三个：关系、钱、事业</span></div>
        <div class="lf-stack-l">上层</div><div class="lf-stack-r">${['mind', 'virtue', 'taste'].map(chip).join('')}<span>决定你能走多远、走得好不好看：判断力、信用、品味</span></div>
      </div>`;
    function chip(id) { const x = D.find((y) => y.id === id); return x ? `<b class="lf-chip"><i>${x.tag}</i>${esc(x.name)}</b>` : ''; }

    // 八个维度：折叠卡，点标题展开
    $('#lfDims').innerHTML = `<div class="sect lf-h">八个维度 <span class="cnt">点一张展开：为什么重要、按什么原则、每周做什么、读什么</span><a class="more" id="lfToggleAll">全部展开</a></div>
      <div class="lf-dims">${D.map((x) => `<div class="card lf-dim${L.open[x.id] ? ' open' : ''}" data-dimcard="${x.id}">
        <div class="lf-dh"><i class="lf-dtag">${x.tag}</i><div class="lf-dt"><b>${esc(x.name)}</b><span>${esc(x.one)}</span></div><b class="lf-dscore">${fmt(score(x.id))}<small>/ ${x.target}</small></b><span class="lf-chev">›</span></div>
        <div class="lf-db">
          <div class="lf-why">${esc(x.why)}</div>
          <div class="sect small">原则</div>
          <div class="lf-prs">${x.principles.map((p) => `<div class="lf-pr"><b>${esc(p.t)}</b><p>${esc(p.d)}</p><small>${esc(p.from)}</small></div>`).join('')}</div>
          <div class="lf-cols">
            <div><div class="sect small">每周做</div><ul class="lf-ul">${x.weekly.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>
            <div><div class="sect small">怎么量</div><ul class="lf-ul">${x.measure.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>
          </div>
          <div class="sect small">读什么</div>
          <div class="lf-reads">${x.reads.map((r) => `<div class="lf-rd">${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener"><b>${esc(r.t)}</b></a>` : `<b>${esc(r.t)}</b>`}<small>${esc(r.by)}</small><p>${esc(r.why)}</p></div>`).join('')}</div>
          <div class="lf-foot">对标：${x.models.map(esc).join('、')} · 在本站：${esc(x.site)}</div>
        </div></div>`).join('')}</div>`;

    // 底层视角
    $('#lfPrin').innerHTML = `<div class="sect lf-h">底层视角 <span class="cnt">12 条，横跨八个维度；每季读一遍</span></div>
      <div class="lf-prin">${d.principles.map((p, i) => `<div class="card lf-p"><i>${String(i + 1).padStart(2, '0')}</i><b>${esc(p.t)}</b><p>${esc(p.d)}</p><div class="lf-mean">${esc(p.mean)}</div><small>${esc(p.from)}</small></div>`).join('')}</div>`;

    // 知识库怎么建
    const K = d.kb;
    $('#lfKb').innerHTML = `<div class="sect lf-h">知识库怎么建 <span class="cnt">CODE 四步 + PARA + 费曼 12 问</span></div>
      <div class="card"><div class="lf-intro">${esc(K.intro)}</div>
        <div class="lf-flow">${K.flow.map((f) => `<div class="lf-step"><i>${f.n}</i><b>${esc(f.name)}</b><p>${esc(f.what)}</p><small>在本站：${esc(f.here)}</small></div>`).join('<span class="lf-arrow">→</span>')}</div></div>
      <div class="lf-two">
        <div class="card"><div class="sect">PARA 四个抽屉</div><table class="lf-tb">${K.para.map((p) => `<tr><td class="lf-k">${esc(p.k)}</td><td>${esc(p.d)}<small>${esc(p.eg)}</small></td></tr>`).join('')}</table>
          <div class="sect small" style="margin-top:14px">使用规则</div><ul class="lf-ul">${K.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>
        <div class="card"><div class="sect">我的 12 个问题 <span class="cnt">费曼：新知识往这些问题上挂</span></div><ol class="lf-ol">${K.problems.map((q) => `<li>${esc(q)}</li>`).join('')}</ol></div>
      </div>`;

    // 节律
    $('#lfCad').innerHTML = `<div class="sect lf-h">节律 <span class="cnt">日 / 周 / 月 / 季 / 年 各做什么，在本站哪里做</span></div>
      <div class="card"><table class="lf-tb lf-cad"><thead><tr><th>多久</th><th>花多长</th><th>做什么</th><th>在哪</th></tr></thead><tbody>${d.cadence.map((c) => `<tr><td class="lf-k">${esc(c.when)}</td><td class="lf-dim2">${esc(c.time)}</td><td><ul class="lf-ul">${c.do.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></td><td class="lf-dim2">${esc(c.where)}</td></tr>`).join('')}</tbody></table></div>`;

    // 阅读清单
    const tagOf = Object.fromEntries(D.map((x) => [x.tag, x.name]));
    $('#lfReads').innerHTML = `<div class="sect lf-h">阅读清单 <span class="cnt">${d.reads.length} 本 / 个，按这个顺序读；仓库直接点开</span></div>
      <div class="card"><table class="lf-tb lf-rt"><thead><tr><th>#</th><th>读什么</th><th>类型</th><th>维度</th><th>为什么读</th></tr></thead><tbody>${d.reads.slice().sort((a, b) => a.o - b.o).map((r) => `<tr><td class="lf-no">${r.o}</td><td>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.t)}</a>` : esc(r.t)}${r.stars ? `<small class="lf-star">★ ${esc(r.stars)}</small>` : ''}</td><td><span class="pill ${r.kind === '仓库' ? 'lf-repo' : 'gray'}">${esc(r.kind)}</span></td><td><i class="lf-dtag sm" title="${esc(tagOf[r.dim] || '')}">${esc(r.dim)}</i></td><td class="lf-dim2">${esc(r.why)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  /* ════════ 习惯页 ════════ */
  function renderHabits() {
    const H = L.habits, done = H.filter((h) => h.done).length;
    const kpi = (l, v, s, c = '') => `<div class="kpi ${c}"><span>${l}</span><b>${v}</b><small>${s}</small></div>`;
    $('#hbStats').innerHTML = kpi('这一年要养成', H.length, '条') + kpi('做到了', done, '条', 'lf-k-ok') + kpi('还在练', H.length - done, '条') + kpi('进度', H.length ? Math.round((done / H.length) * 100) + '%' : '—', '不做 streak');
    $('#hbList').innerHTML = `<div class="card"><div class="lf-prog"><i style="width:${H.length ? (done / H.length) * 100 : 0}%"></i></div>
      ${H.length ? `<div class="list">${H.map((h) => `<div class="it lf-habrow${h.done ? ' done' : ''}" data-hid="${h.id}">
        <button class="ck" data-hb="toggle" title="${h.done ? '标回没做到' : '做到了'}">${h.done ? '✓' : ''}</button>
        <div class="body"><div class="tx">${esc(h.text)}</div>${h.why ? `<div class="meta"><span class="when">${esc(h.why)}</span></div>` : ''}</div>
        <div class="acts"><button class="ib" data-hb="del" title="删掉">✕</button></div></div>`).join('')}</div>` : '<div class="empty">还没有习惯，右上角加一条</div>'}</div>`;
  }
  async function addHabit() {
    const text = prompt('要养成什么习惯？'); if (!text || !text.trim()) return;
    const why = prompt('为什么（可不填）') || '';
    try { const r = await api('/bench/habits', { method: 'POST', body: { text: text.trim(), why: why.trim() } }); L.habits.push({ ...r.item, done: !!r.item.done }); renderHabits(); renderHomeRow(); toast('加好了'); }
    catch (er) { toast(er.message, true); }
  }
  async function toggleHabit(id) {
    const h = L.habits.find((x) => x.id === id); if (!h) return;
    try { const r = await api('/bench/habits/' + id, { method: 'PATCH', body: { done: !h.done } }); Object.assign(h, r.item, { done: !!r.item.done }); renderHabits(); renderHomeRow(); if (h.done) toast('做到了 ✓'); }
    catch (er) { toast(er.message, true); }
  }

  /* ════════ 周回顾页 ════════ */
  function weekInfo() {
    const d = new Date(), day = (d.getDay() + 6) % 7;           // 周一 = 0
    const mon = new Date(d); mon.setDate(d.getDate() - day); const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
    const jan4 = new Date(d.getFullYear(), 0, 4), wk = Math.round(((mon - jan4) / 86400000 + ((jan4.getDay() + 6) % 7)) / 7) + 1;
    const f = (x) => `${x.getMonth() + 1}/${x.getDate()}`;
    return { label: `${d.getFullYear()} 年第 ${wk} 周`, range: `${f(mon)} – ${f(sun)}`, key: `${d.getFullYear()}-W${String(wk).padStart(2, '0')}` };
  }
  function renderReview() {
    const w = weekInfo(), qs = (L.doc && L.doc.kb.review) || [];
    $('#rvWeek').textContent = `${w.label} · ${w.range}`;
    const past = S.items.filter((i) => i.tags.includes('周回顾')).sort((a, b) => b.created_at.localeCompare(a.created_at));
    const doneThis = past.some((i) => i.text.includes(w.key));
    $('#rvForm').innerHTML = `<div class="sect">${doneThis ? '这周已经回顾过了，再写一份也行' : '这周的回顾'} <span class="cnt">8 问，能答几个答几个</span></div>
      <div class="lf-rv">${qs.map((q, i) => `<label class="lf-q"><span><i>${i + 1}</i>${esc(q)}</span><textarea rows="2" data-rv="${i}" placeholder="…"></textarea></label>`).join('')}</div>
      <div class="row" style="margin-top:10px"><span class="hint">存成一条带 #周回顾 的生活记录，时间线里也能翻到</span><span class="grow"></span><button class="btn primary" id="rvSave">存下这周</button></div>`;
    $('#rvPast').innerHTML = `<div class="sect">以前的回顾 <span class="cnt">${past.length || ''}</span></div>
      ${past.length ? past.slice(0, 20).map((p) => `<details class="lf-past"><summary>${esc(p.text.split('\n')[0])}<small>${p.created_at.slice(0, 10)}</small></summary><pre>${esc(p.text.split('\n').slice(1).join('\n').trim())}</pre></details>`).join('') : '<div class="empty small">还没有。周日晚上回来填第一份</div>'}`;
  }
  async function saveReview() {
    const w = weekInfo(), qs = L.doc.kb.review;
    const answers = $$('#rvForm textarea').map((t, i) => ({ q: qs[i], a: t.value.trim() })).filter((x) => x.a);
    if (!answers.length) return toast('一个都没答', true);
    const text = `#周回顾 ${w.label}（${w.key} · ${w.range}）\n\n` + answers.map((x, i) => `${i + 1}. ${x.q}\n   ${x.a}`).join('\n\n');
    const btn = $('#rvSave'); btn.disabled = true;
    try { await create({ kind: 'life', text, tags: ['周回顾'] }); toast('存好了'); renderReview(); }
    catch (er) { toast(er.message, true); btn.disabled = false; }
  }

  /* ════════ 事件 ════════ */
  const saveScore = (() => { let t = null, pending = {}; return (id, v) => { pending[id] = v; clearTimeout(t); t = setTimeout(async () => { const b = pending; pending = {}; try { const r = await api('/bench/scores', { method: 'PATCH', body: b }); L.scores = r.scores; } catch (er) { toast(er.message, true); } }, 500); }; })();

  $('#life').addEventListener('input', (e) => {
    const inp = e.target.closest('[data-lf-score]'); if (!inp) return;
    const id = inp.dataset.lfScore, v = Number(inp.value);
    L.scores[id] = v; $('.lf-val', inp.parentElement).textContent = fmt(v);
    const wrap = $('#lfTop .lf-wheelwrap'); if (wrap) wrap.innerHTML = wheel(340);
    const card = $(`[data-dimcard="${id}"] .lf-dscore`); if (card) card.firstChild.textContent = fmt(v);
    saveScore(id, v);
  });
  $('#life').addEventListener('change', (e) => { if (e.target.closest('[data-lf-score]')) renderLife(); });   // 松手后重算「这一季先补哪两个」
  $('#life').addEventListener('click', (e) => {
    const tb = e.target.closest('#lfSub button[data-t]');
    if (tb) { $$('#lfSub button').forEach((c) => c.classList.toggle('on', c === tb)); $$('#life .tabp').forEach((p) => p.classList.toggle('on', p.id === tb.dataset.t)); window.scrollTo(0, 0); return; }
    if (e.target.closest('#lfToggleAll')) { const all = dims().every((d) => L.open[d.id]); dims().forEach((d) => { L.open[d.id] = !all; }); renderLife(); return; }
    const hd = e.target.closest('.lf-dh');
    if (hd) { const card = hd.closest('[data-dimcard]'); L.open[card.dataset.dimcard] = !L.open[card.dataset.dimcard]; card.classList.toggle('open'); }
  });
  $('#home').addEventListener('click', async (e) => {
    const m = e.target.closest('[data-lf-must]'); if (m) { try { await patch(m.dataset.lfMust, { done: true }); toast('干成了 ✓'); } catch (er) { toast(er.message, true); } return; }
    const h = e.target.closest('[data-lf-hab]'); if (h) return toggleHabit(h.dataset.lfHab);
    if (e.target.closest('#lfAddMust')) { const t = prompt('这周必须干成的一件事'); if (!t || !t.trim()) return; try { await create({ kind: 'todo', text: t.trim() + ' #本周必须', tags: ['本周必须'] }); } catch (er) { toast(er.message, true); } }
  });
  if ($('#habits')) $('#habits').addEventListener('click', async (e) => {
    if (e.target.closest('#hbAdd')) return addHabit();
    const act = e.target.closest('[data-hb]'); if (!act) return;
    const id = act.closest('[data-hid]').dataset.hid;
    if (act.dataset.hb === 'toggle') return toggleHabit(id);
    const h = L.habits.find((x) => x.id === id);
    if (!confirm(`删掉「${h ? h.text : ''}」？`)) return;
    try { await api('/bench/habits/' + id, { method: 'DELETE' }); L.habits = L.habits.filter((x) => x.id !== id); renderHabits(); renderHomeRow(); } catch (er) { toast(er.message, true); }
  });
  if ($('#review')) $('#review').addEventListener('click', (e) => { if (e.target.closest('#rvSave')) saveReview(); });

  function onTab(tab) {
    const fn = { home: renderHomeRow, life: renderLife, habits: renderHabits, review: renderReview }[tab];
    if ((tab === 'habits' || tab === 'review') && !$('#' + tab)) return;
    if (!fn) return;
    load().then(fn).catch((er) => { if (er.message !== '请先登录') toast(er.message, true); });
  }
  document.addEventListener('tabshow', (e) => onTab(e.detail));
  document.addEventListener('homerender', () => { if (S.tab === 'home') onTab('home'); if (S.tab === 'review') onTab('review'); });
  document.addEventListener('benchdoc', () => { load(true).then(() => { if (S.tab === 'home') renderHomeRow(); }); });
  if (!$('#shell').hidden) setTimeout(() => onTab(S.tab), 0);
})();
