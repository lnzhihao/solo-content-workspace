/* ═══════════════════════════════════════════════════════════════════
   随手记 · 收入对标（依赖 app.js 的 $ / $$ / api / toast / esc / S）
   2026-09-24 用户：「接生财有术的 MCP 调研年收入过百万的人和项目，我应该如何调整行为和思想」
   2026-09-25 重排成四个页签：结论 / 三条路（七格对比表）/ 思维与行为 / 案例。内容存 bench_doc.main
   ═══════════════════════════════════════════════════════════════════ */
'use strict';
(() => {
  const B = { doc: null, loaded: false };
  const wan = (n) => { const w = n / 10000; return (Number.isInteger(w) ? w : w.toFixed(1)) + ' 万'; };
  const kpi = (label, v, sub, cls = '') => `<div class="kpi ${cls}"><span>${label}</span><b>${v}</b><small>${sub}</small></div>`;

  document.addEventListener('tabshow', (e) => { if (e.detail === 'bench') enter(); });
  if (S.tab === 'bench' && !$('#shell').hidden) setTimeout(enter, 0);

  async function enter() {
    if (B.loaded) return;
    try { const d = await api('/bench'); B.doc = d.doc; B.loaded = true; render(); }
    catch (e) { if (e.message !== '请先登录') $('#bcHead').innerHTML = `<div class="empty small">${esc(e.message)}</div>`; }
  }

  function render() {
    const d = B.doc;
    if (!d) { $('#bcHead').innerHTML = '<div class="empty">还没有对标内容</div>'; return; }
    const n = d.now, gap = n.target - n.income, sp = d.sprint;
    $('#bcHint').textContent = `对标生财有术里年入百万的人：看差距、选路、改习惯 · 资料更新于 ${d.updated}`;
    window.LIFE_MAIN = d; document.dispatchEvent(new CustomEvent('benchdoc'));

    /* ── 页签 1：结论 ── */
    $('#bcCards').innerHTML =
      kpi('现在年收入', wan(n.income), `${n.salary_share}% 来自工资`) +
      kpi('目标', wan(n.target), '3 ~ 5 年', 'bc-k-goal') +
      kpi('还差', wan(gap), `是现在的 ${(n.target / n.income).toFixed(1)} 倍`) +
      kpi('三个月冲刺', sp ? sp.targets[1].v : '—', '正常档 · 第 90 天那个月的副业', 'bc-k-hab');
    $('#bcHead').innerHTML = `<div class="bc-headline">${esc(n.headline)}</div><div class="bc-note">${esc(n.note)}</div><div class="hint" style="margin-top:8px">${esc(d.source)}</div>`;

    const L = d.ladder, max = Math.max(...L.steps.map((s) => s.side + s.salary));
    $('#bcLadder').innerHTML = `<div class="hint">${esc(L.note)}</div><div class="bc-steps">${L.steps.map((s) => {
      const tot = s.side + s.salary;
      return `<div class="bc-step"><div class="bc-yr">${esc(s.year)}</div>
        <div class="bc-bar"><i class="bc-sal" style="width:${s.salary / max * 100}%"></i><i class="bc-side" style="width:${s.side / max * 100}%"></i></div>
        <div class="bc-num"><b>${wan(tot)}</b><span>工资 ${wan(s.salary)} + 副业 ${wan(s.side)}</span></div>
        <div class="bc-focus">${esc(s.focus)}</div></div>`;
    }).join('')}</div><div class="bc-legend"><span><i class="bc-sal"></i>工资</span><span><i class="bc-side"></i>不来自工资的收入</span></div>`;

    if (sp) {
      $('#bcSprintTop').innerHTML = `<div class="sect">三个月冲刺 <span class="cnt">第 90 天那个月的副业</span></div>
        <div class="bc-sprintk">${sp.targets.map((t) => `<div class="bc-tgt"><span>${esc(t.k)}</span><b>${esc(t.v)}</b><small>${esc(t.sub)}</small></div>`).join('')}</div>
        <div class="lf-foot" style="margin-top:12px">最该走的一条：<b>${esc(sp.pick.name)}</b></div>`;
      $('#bcSprint').hidden = false;
      $('#bcSprint').innerHTML = `<div class="sect">${esc(sp.title)}</div><div class="bc-verdict">${esc(sp.verdict)}</div>
        <div class="g g-11" style="margin-top:14px">
          <div><div class="sect small">你手上已经有的</div><ul class="bc-traps">${sp.edge.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
          <div><div class="sect small">最该走的一条</div><div class="bc-pick"><b>${esc(sp.pick.name)}</b><p>${esc(sp.pick.why)}</p><p class="bc-price">${esc(sp.pick.price)}</p><p class="bc-alt">${esc(sp.pick.alt)}</p></div></div>
        </div>
        <div class="sect small">12 周怎么排</div>
        <table class="bc-ft bc-wk"><thead><tr><th>时间</th><th>做什么</th><th>算做到</th></tr></thead><tbody>${sp.weeks.map((w) => `<tr><td class="bc-yr">${esc(w.w)}</td><td>${esc(w.do)}</td><td class="bc-to">${esc(w.done)}</td></tr>`).join('')}</tbody></table>
        <div class="sect small">四条红线</div><ul class="bc-traps bc-red">${sp.redlines.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    }

    /* ── 页签 2：三条路 = 七格对比表 ── */
    const caseBy = Object.fromEntries(d.cases.map((c) => [c.who, c]));
    const link = (w) => caseBy[w] && caseBy[w].url ? `<a href="${esc(caseBy[w].url)}" target="_blank" rel="noopener">${esc(w)}</a>` : esc(w);
    const rows = [
      ['卖什么', 'sell'], ['卖给谁', 'who'], ['怎么定价', 'price', 'bc-hl'], ['第一单从哪来', 'first'],
      ['到 3 万 / 到 8 万', 'to3'], ['最大的风险', 'risk', 'bc-wn'],
    ];
    $('#bcPaths').innerHTML = `<div class="sect">三条路，同一个格子填 <span class="cnt">按跟你现在能力的贴合度排；三个月只能验证一条</span></div>
      <table class="bc-cmp"><thead><tr><th></th>${d.paths.map((p) => `<th><div class="bc-ph"><i>${p.rank}</i><b>${esc(p.name)}</b></div><span class="pill bc-tag">${esc(p.tag)}</span>${p.fit ? ` <span class="pill gray">${esc(p.fit)}</span>` : ''}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(([lab, k, cls]) => `<tr><td>${lab}</td>${d.paths.map((p) => `<td class="${cls || ''}"><p>${esc(p[k] || '')}</p></td>`).join('')}</tr>`).join('')}
      <tr><td>谁走过</td>${d.paths.map((p) => `<td><p>${p.cases.map(link).join('、')}</p><small>点名字看原帖（生财要登录）</small></td>`).join('')}</tr></tbody></table>`;

    /* ── 页签 3：思维与行为 ── */
    if (d.mindset) $('#bcMindset').innerHTML = `<div class="sect">年入百万和年入 30 万的人，思维上的 6 个差别 <span class="cnt">每条一句原话 + 一个本周就能做的检验</span></div>
      <table class="bc-ms"><thead><tr><th>#</th><th>年入 30 万的人</th><th>年入百万的人</th><th>本周检验</th></tr></thead><tbody>${d.mindset.map((m, i) =>
        `<tr><td>${String(i + 1).padStart(2, '0')}</td><td>${esc(m.from)}</td><td>${esc(m.to)}<small>「${esc(m.quote)}」— ${esc(m.src)}</small></td><td>${esc(m.test)}</td></tr>`).join('')}</tbody></table>`;
    const ft = (title, sub, list) => `<div class="sect">${title} <span class="cnt">${sub}</span></div>
      <table class="bc-ft"><thead><tr><th>现在</th><th></th><th>年入百万的人</th></tr></thead><tbody>${list.map((r) =>
        `<tr><td class="bc-from">${esc(r.from)}</td><td class="bc-arrow">→</td><td class="bc-to">${esc(r.to)}<small>${esc(r.src)}</small></td></tr>`).join('')}</tbody></table>`;
    $('#bcMind').innerHTML = ft('想法要换的', '来自亦仁', d.mind);
    $('#bcAct').innerHTML = ft('行为要换的', '不是加量，是先减量', d.act);
    $('#bcTraps').innerHTML = `<div class="sect">最容易踩的坑 <span class="cnt">亦仁：我最怕看到的几种走法</span></div>
      <ul class="bc-traps">${d.traps.map((t) => `<li>${esc(t.text)}<small>${esc(t.src)}</small></li>`).join('')}</ul>`;

    /* ── 页签 4：案例 ── */
    $('#bcCases').innerHTML = `<div class="sect">对标案例 <span class="cnt">${d.cases.length} 个，点名字看原帖（生财有术要登录）</span></div>
      <div class="bc-cases">${d.cases.map((c) => `<a class="bc-case" ${c.url ? `href="${esc(c.url)}" target="_blank" rel="noopener"` : ''}>
        <div class="bc-ch"><b>${esc(c.who)}</b><span class="pill bc-tag">${esc(c.tag)}</span></div>
        <div class="bc-cr">${esc(c.result)}</div><div class="bc-cl">${esc(c.lesson)}</div></a>`).join('')}</div>`;
  }

  $('#bcTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-t]'); if (!b) return;
    $$('#bcTabs button').forEach((x) => x.classList.toggle('on', x === b));
    $$('#bench .tabp').forEach((p) => p.classList.toggle('on', p.id === b.dataset.t));
    window.scrollTo(0, 0);
  });
})();
