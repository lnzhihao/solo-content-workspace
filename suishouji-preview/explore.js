/* ═══════════════════════════════════════════════════════════════════
   随手记 · 对标与放松（依赖 app.js 的 $ / $$ / api / toast / esc / S / create / patch）
   2026-09-25 用户定的板块顺序：① 博主成长记录 ② 平台规则与生财赛道成功率 … ⑤ 旅游放松
   博主 = bench_doc.bloggers，赛道 = bench_doc.tracks；旅游 = 带 #旅行 的想干的事
   ═══════════════════════════════════════════════════════════════════ */
'use strict';
(() => {
  const X = { bl: null, tk: null, loading: null, tkF: 'fit', tkSort: 'cases' };
  const mono = (n) => `<span class="num">${n}</span>`;
  const wanR = (lo, hi) => `${(lo / 10000).toFixed(lo >= 10000 ? 1 : 2).replace(/\.?0+$/, '')}–${(hi / 10000).toFixed(hi >= 10000 ? 1 : 2).replace(/\.?0+$/, '')} 万`;
  const kpi = (l, v, s, c = '') => `<div class="kpi ${c}"><span>${l}</span><b>${v}</b><small>${s}</small></div>`;

  function load() {
    if (X.bl && X.tk) return Promise.resolve();
    if (X.loading) return X.loading;
    X.loading = api('/bench').then((d) => { X.bl = d.docs && d.docs.bloggers; X.tk = d.docs && d.docs.tracks; X.loading = null; }).catch((e) => { X.loading = null; throw e; });
    return X.loading;
  }

  /* ════════ 博主成长 ════════ */
  function renderBloggers() {
    const d = X.bl;
    if (!d) { $('#bgList').innerHTML = '<div class="card"><div class="empty">还没有博主资料</div></div>'; return; }
    $('#bgHint').textContent = d.note;
    const posts = d.list.reduce((n, b) => n + b.timeline.length, 0), stars = d.list.reduce((n, b) => n + b.timeline.filter((t) => t.s).length, 0);
    $('#bgCards').innerHTML = kpi('跟踪的博主', d.list.length, '路线跟你最像的') + kpi('关键节点', posts, `其中 ${stars} 篇精华`, 'acc') + kpi('最快跑通第一单', '13 天', '石榴爸爸：看到超级标到收款') + kpi('从 3 万到 10 万', '换结构', '不是加量：砍代运营 / 组团队 / 堆号');
    $('#bgCommon').innerHTML = `<div class="sect">他们的共同点 <span class="cnt">${d.list.length} 个人的时间线放在一起看</span></div><ol class="lf-ol">${d.common.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>`;
    $('#bgList').innerHTML = d.list.map((b) => `<div class="card bg-card">
      <div class="bg-hd"><div class="bg-av">${esc(b.name[0])}</div><div><b>${esc(b.name)}</b><span class="pill gray">${esc(b.tag)}</span></div></div>
      <div class="bg-stats">${b.stats.map(([k, v]) => `<div><b>${esc(v)}</b>${esc(k)}</div>`).join('')}</div>
      <div class="bg-ft"><span>起点</span><div>${esc(b.from)}</div><span>现在</span><div class="bg-now">${esc(b.now)}</div></div>
      <div class="bg-tl">${b.timeline.map((t) => `<div class="bg-ti${t.m ? ' m' : ''}"><time>${esc(t.d)}</time><i></i><p>${t.u ? `<a href="${esc(t.u)}" target="_blank" rel="noopener">${esc(t.t)}</a>` : esc(t.t)}${t.s ? '<span class="bg-s">★</span>' : ''}${t.m ? `<span class="bg-m">${esc(t.m)}</span>` : ''}</p></div>`).join('')}</div>
      <div class="bg-lesson"><b>对你</b>${esc(b.lesson)}</div>
    </div>`).join('');
  }

  /* ════════ 赛道与平台 ════════ */
  const F = {
    fit: (t) => t.fit >= 1, xhs: (t) => t.plat.includes('小红书'), ai: (t) => t.plat.includes('AI'),
    code: (t) => t.crowd.includes('编程技术'), all: () => true,
  };
  function renderTracks() {
    const d = X.tk;
    if (!d) { $('#tkTable').innerHTML = ''; return; }
    const its = d.items, xhs = its.filter(F.xhs).length, fit = its.filter(F.fit).length, sup = its.filter((t) => t.super).length;
    $('#tkCards').innerHTML = kpi('项目库赛道', d.total, '生财官方公开的') + kpi('热度前 50 里跟你贴合的', fit, '小红书 / AI / 服务 / 编程', 'acc') + kpi('小红书能做的', xhs, '前 50 里') + kpi('超级标', sup, '亦仁点名的大方向');
    let list = its.filter(F[X.tkF] || F.all);
    const key = X.tkSort, dir = key === 'name' ? 1 : -1;
    list = list.slice().sort((a, b) => key === 'name' ? a.name.localeCompare(b.name, 'zh') : ((b[key] || 0) - (a[key] || 0)) * -dir * -1);
    if (key !== 'name') list.sort((a, b) => (b[key] || 0) - (a[key] || 0));
    const maxCase = Math.max(...its.map((t) => t.cases));
    const th = (k, label, cls = '') => `<th class="${cls}${X.tkSort === k ? ' on' : ''}" data-sort="${k}">${label}${X.tkSort === k ? ' ↓' : ''}</th>`;
    $('#tkTable').innerHTML = `<thead><tr>${th('name', '赛道')}${th('fit', '贴合度')}${th('cases', '案例数（跑出结果的人）', 'num')}${th('hi', '月收入区间', 'num')}${th('cost', '启动资金', 'num')}${th('mins', '每天投入', 'num')}${th('likes', '热度', 'num')}<th>平台 · 变现 · 门槛</th></tr></thead>
      <tbody>${list.map((t) => `<tr>
        <td class="tk-n">${esc(t.name)}${t.super ? '<span class="tk-sup">超级标</span>' : ''}</td>
        <td><span class="tk-fit">${'★'.repeat(t.fit)}${'☆'.repeat(3 - t.fit)}</span></td>
        <td class="num"><span class="tk-bar" style="width:${Math.max(4, t.cases / maxCase * 60)}px"></span>${t.cases}</td>
        <td class="num">${wanR(t.lo, t.hi)}</td>
        <td class="num">${t.cost ? t.cost.toLocaleString() + ' 元' : '0'}</td>
        <td class="num">${t.mins >= 60 ? (t.mins / 60).toFixed(t.mins % 60 ? 1 : 0) + ' h' : t.mins + ' 分'}</td>
        <td class="num">${t.likes}</td>
        <td class="tk-tags">${[...t.plat, ...t.mon, ...t.crowd].map(esc).join(' · ')}</td></tr>`).join('')}</tbody>`;
    $('#tkNote').textContent = `${list.length} 个 · 点表头排序 · 案例数 = 生财里真跑出结果的人数`;
    $$('#tkFilters .chip').forEach((c) => c.classList.toggle('on', c.dataset.f === X.tkF));
    $('#tkHint').textContent = d.source;

    $('#tkSupers').innerHTML = `<div class="sect">超级标 <span class="cnt">亦仁公开点名、生财重点带的大方向；跟你贴合度我打了星</span></div>
      <div class="tk-sups">${d.supers.map((s) => `<div class="tk-sup-row"><div><b>${esc(s.n)}</b></div><div>${esc(s.d)}</div><div><small>走过的人：</small>${esc(s.who)}</div><div class="tk-fit">${'★'.repeat(s.fit)}${'☆'.repeat(3 - s.fit)}</div></div>`).join('')}</div>`;
    $('#tkRules').innerHTML = d.rules.map((r) => `<div class="card tk-rule"><div class="sect">${esc(r.p)}</div><ul>${r.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><div class="src">来源：${esc(r.src)}</div></div>`).join('');
  }

  /* ════════ 旅游放松 ════════ */
  function renderTravel() {
    const all = S.items.filter((i) => i.kind === 'todo' && i.tags.includes('旅行'));
    const want = all.filter((i) => !i.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')), done = all.filter((i) => i.done);
    const yr = String(new Date().getFullYear()), thisYear = done.filter((i) => (i.done_at || '').startsWith(yr)).length;
    $('#tvCards').innerHTML = kpi('想去的地方', want.length, '还没去') + kpi('去过了', done.length, '勾掉的', 'acc') + kpi('今年去了', thisYear, '次') + kpi('下一次', want.find((i) => i.due) ? want.find((i) => i.due).due : '—', want.find((i) => i.due) ? esc(want.find((i) => i.due).text.replace(/#旅行/g, '').trim()) : '排一个日期');
    const row = (i) => `<div class="tv-it"><button class="ck" data-tv-done="${i.id}" title="去过了"></button><span>${esc(i.text.replace(/#旅行/g, '').trim())}</span><small>${i.due ? i.due : '还没排期'}</small></div>`;
    $('#tvList').innerHTML = `<div class="sect">想去的地方 <span class="cnt">${want.length}</span></div>${want.length ? `<div class="tv-list">${want.map(row).join('')}</div>` : '<div class="empty small">点右上角「想去一个地方」加第一个；写上日期就会进日历</div>'}`;
    $('#tvRest').innerHTML = `<div class="sect">放松的节律 <span class="cnt">从人生系统「衡」「美」抄来的</span></div><ul class="tv-rest">
      <li>每周留半天完全空白，不安排任何事</li><li>每周 1 小时不带手机的爱好：散步、拍照、做饭、听整张专辑</li><li>每月一次不带手机的约会或出城半天</li><li>每季一次 2–3 天的短途，回来写一条趣事</li><li>每年一次 7 天以上的长途，提前半年排进日历</li></ul>
      <div class="hint" style="margin-top:10px">生财项目库里「旅游贴图号」月入 1000–3 万，伊犁小团 7899 元已验证——旅行也可以顺手变成内容。</div>`;
    $('#tvDone').innerHTML = `<div class="sect">去过的 <span class="cnt">${done.length}</span></div>${done.length ? `<div class="tv-list">${done.sort((a, b) => (b.done_at || '').localeCompare(a.done_at || '')).map((i) => `<div class="tv-it"><span>${esc(i.text.replace(/#旅行/g, '').trim())}</span><small>${(i.done_at || '').slice(0, 10)}</small></div>`).join('')}</div>` : '<div class="empty small">还没有</div>'}`;
  }

  /* ════════ 事件 ════════ */
  $('#tracks').addEventListener('click', (e) => {
    const tb = e.target.closest('#tkTabs button[data-t]');
    if (tb) { $$('#tkTabs button').forEach((c) => c.classList.toggle('on', c === tb)); $$('#tracks .tabp').forEach((p) => p.classList.toggle('on', p.id === tb.dataset.t)); return; }
    const f = e.target.closest('#tkFilters .chip'); if (f) { X.tkF = f.dataset.f; renderTracks(); return; }
    const th = e.target.closest('th[data-sort]'); if (th) { X.tkSort = th.dataset.sort; renderTracks(); }
  });
  $('#travel').addEventListener('click', async (e) => {
    if (e.target.closest('#tvAdd')) {
      const t = prompt('想去哪？（可以带日期，比如「11 月 15 日 去大理」）'); if (!t || !t.trim()) return;
      const body = { kind: 'todo', text: t.trim() + ' #旅行', tags: ['旅行'] };
      const p = typeof parseWhen === 'function' ? parseWhen(t) : null; if (p && p.date) body.due = p.date;
      try { await create(body); toast('记下了'); } catch (er) { toast(er.message, true); }
      return;
    }
    const ck = e.target.closest('[data-tv-done]'); if (ck) { try { await patch(ck.dataset.tvDone, { done: true }); toast('去过了 ✓'); } catch (er) { toast(er.message, true); } }
  });

  function onTab(tab) {
    if (tab === 'travel') return renderTravel();
    if (tab !== 'bloggers' && tab !== 'tracks') return;
    load().then(() => (tab === 'bloggers' ? renderBloggers() : renderTracks())).catch((er) => { if (er.message !== '请先登录') toast(er.message, true); });
  }
  document.addEventListener('tabshow', (e) => onTab(e.detail));
  document.addEventListener('homerender', () => { if (S.tab === 'travel') renderTravel(); });
  if (!$('#shell').hidden) setTimeout(() => onTab(S.tab), 0);
})();
