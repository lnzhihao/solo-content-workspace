/* ═══════════════════════════════════════════════════════════════════
   随手记 · 财务板块（依赖 app.js 的 $ / $$ / api / toast / esc / S / authHeaders / showLogin）
   照用户 2026-09-24 给的「年度财务规划表」做：
   · 上面一张年度现金流表：12 行月份 × 收入(主动/被动) + 支出四块，右边 收入/支出/节余/净资产
   · 下面资产负债表：左资产右负债，净资产 = 资产 − 负债
   · 每月没填过实际值就显示计划值（淡灰），填了就是黑字；点格子直接改，回车或失焦保存
   ═══════════════════════════════════════════════════════════════════ */
'use strict';
(() => {
  const M = { conf: {}, items: [], assets: [], debts: [], act: new Map(), year: 0, loaded: false, editing: false };
  const EB = [['fixed', '① 固定支出'], ['life', '② 生活所需'], ['fun', '③ 娱乐玩耍'], ['special', '④ 特殊事项']];
  const IB = [['active', '主动收入'], ['passive', '被动收入']];
  const AB = [['liquid', '流动性资产', '能随时变现的，留着应急'], ['invest', '投资性资产', '有收益但不是想取就能取'], ['own', '自用性资产', '自己在用的']];
  const DB = [['consume', '消费性负债', '信用卡、消费贷'], ['invest', '投资性负债', '为投资借的钱'], ['own', '自用性负债', '房贷、车贷、装修贷']];
  const BNAME = Object.fromEntries([...EB, ...IB, ...AB.map(a => [a[0], a[1]]), ...DB.map(d => [d[0], d[1]])]);
  const fmt = (n) => (n || 0).toLocaleString('zh-CN');
  const signed = (n) => (n > 0 ? '+' : '') + fmt(n);
  const key = (mo, id) => `${mo}:${id}`;
  const monthsOf = (y) => Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`);
  // 某月某项的值：填过实际就用实际，没填就用计划
  const val = (mo, it) => { const a = M.act.get(key(mo, it.id)); return a === undefined ? (it.plan || 0) : a; };
  const isReal = (mo, it) => M.act.has(key(mo, it.id));
  const sumBy = (mo, arr) => arr.reduce((s, it) => s + val(mo, it), 0);
  const inc = () => M.items.filter((i) => i.kind === 'income');
  const exp = () => M.items.filter((i) => i.kind === 'expense');
  const blk = (b) => M.items.filter((i) => i.block === b && i.kind === (IB.some(x => x[0] === b) ? 'income' : 'expense'));

  document.addEventListener('tabshow', (e) => { if (e.detail === 'money') enter(); });
  if (S.tab === 'money' && !$('#shell').hidden) setTimeout(enter, 0);

  async function enter() {
    if (!M.year) M.year = new Date().getFullYear();
    await load();
  }
  async function load() {
    try {
      const d = await api('/money?year=' + M.year);
      M.conf = d.conf; M.items = d.items; M.assets = d.assets; M.debts = d.debts;
      M.act = new Map(d.actuals.map((a) => [key(a.month, a.item_id), a.amount]));
      M.year = +d.conf.year || M.year; M.loaded = true;
      render();
    } catch (e) {
      if (e.message !== '请先登录') $('#mnFlow').innerHTML = `<tr><td class="empty small">${esc(e.message)}</td></tr>`;
    }
  }

  /* ───────── 渲染 ───────── */
  function render() { renderCards(); renderFlow(); renderBS(); }

  function renderCards() {
    const ms = monthsOf(M.year), I = inc(), E = exp();
    const yIn = ms.reduce((s, mo) => s + sumBy(mo, I), 0);
    const yOut = ms.reduce((s, mo) => s + sumBy(mo, E), 0);
    const open = +M.conf.opening || 0;
    const A = M.assets.reduce((s, a) => s + a.amount, 0), D = M.debts.reduce((s, d) => s + d.amount, 0);
    const kpi = (label, v, sub, cls = '') => `<div class="kpi ${cls}"><span>${label}</span><b>${v}</b><small>${sub}</small></div>`;
    $('#mnCards').innerHTML =
      kpi('全年收入', '¥' + fmt(yIn), `月均 ${fmt(Math.round(yIn / 12))}`, 'mn-in') +
      kpi('全年支出', '¥' + fmt(yOut), `月均 ${fmt(Math.round(yOut / 12))}`, 'mn-out') +
      kpi('全年节余', '¥' + fmt(yIn - yOut), yIn ? `存下收入的 ${Math.round((yIn - yOut) / yIn * 100)}%` : '', 'mn-save') +
      kpi('年末净资产', '¥' + fmt(open + yIn - yOut), `年初 ${fmt(open)}`, 'mn-net-k');
    $('#mnFlowHint').textContent = `${M.year} 年 · 灰字是按计划算的，填了实际就变黑`;
    $('#mnYear').textContent = M.year + ' 年';
  }

  function renderFlow() {
    const ms = monthsOf(M.year), I = inc(), E = exp();
    const cols = [...I, ...EB.flatMap(([b]) => blk(b))];
    // 两层表头：第一层是大分组，第二层是具体项目
    let h1 = `<tr><th class="mn-t" rowspan="2">时间</th><th class="mn-h-in" colspan="${I.length}">收入</th>`;
    h1 += `<th class="mn-h-ex" colspan="${E.length}">支出</th>`;
    h1 += `<th class="mn-h-sum" rowspan="2">收入</th><th class="mn-h-sum" rowspan="2">支出</th><th class="mn-h-sum" rowspan="2">节余</th><th class="mn-h-sum" rowspan="2">净资产</th></tr>`;
    let h2 = '<tr>';
    for (const it of I) h2 += `<th class="mn-h-in2" title="${esc(it.note)}">${esc(it.name)}</th>`;
    for (const [b, label] of EB) {
      const list = blk(b);
      if (!list.length) continue;
      list.forEach((it, i) => { h2 += `<th class="mn-h-ex2${i === 0 ? ' mn-bl' : ''}" title="${esc(label + ' · ' + it.note)}">${esc(it.name)}</th>`; });
    }
    h2 += '</tr>';
    // 大分组那一行要按每块实际项目数拆开
    h1 = `<tr><th class="mn-t" rowspan="2">时间</th><th class="mn-h-in" colspan="${I.length}">收入</th>` +
      EB.filter(([b]) => blk(b).length).map(([b, label]) => `<th class="mn-h-ex" colspan="${blk(b).length}">${label}</th>`).join('') +
      `<th class="mn-h-sum" rowspan="2">收入</th><th class="mn-h-sum" rowspan="2">支出</th><th class="mn-h-sum" rowspan="2">节余</th><th class="mn-h-sum" rowspan="2">净资产</th></tr>`;

    const now = new Date(), thisMo = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let net = +M.conf.opening || 0, body = '';
    for (const mo of ms) {
      const mIn = sumBy(mo, I), mOut = sumBy(mo, E), save = mIn - mOut;
      net += save;
      const cls = mo === thisMo ? ' mn-now' : (mo > thisMo ? ' mn-future' : '');
      body += `<tr class="${cls.trim()}"><td class="mn-t">${+mo.slice(5)} 月${mo === thisMo ? '<i>本月</i>' : ''}</td>`;
      for (const it of cols) {
        const v = val(mo, it), real = isReal(mo, it);
        body += `<td class="mn-c${real ? '' : ' mn-plan'}" data-mo="${mo}" data-it="${it.id}" title="${esc(it.name)}｜点一下改">${v ? fmt(v) : '0'}</td>`;
      }
      body += `<td class="mn-s mn-s-in">${fmt(mIn)}</td><td class="mn-s mn-s-out">${fmt(mOut)}</td>`;
      body += `<td class="mn-s mn-s-save${save < 0 ? ' mn-neg' : ''}">${fmt(save)}</td><td class="mn-s mn-s-net">${fmt(net)}</td></tr>`;
    }
    const tIn = ms.reduce((s, mo) => s + sumBy(mo, I), 0), tOut = ms.reduce((s, mo) => s + sumBy(mo, E), 0);
    let foot = `<tr class="mn-tot"><td class="mn-t">总计</td>`;
    for (const it of cols) foot += `<td>${fmt(ms.reduce((s, mo) => s + val(mo, it), 0))}</td>`;
    foot += `<td>${fmt(tIn)}</td><td>${fmt(tOut)}</td><td class="${tIn - tOut < 0 ? 'mn-neg' : ''}">${fmt(tIn - tOut)}</td><td>${fmt(net)}</td></tr>`;
    $('#mnFlow').innerHTML = `<thead>${h1}${h2}</thead><tbody>${body}${foot}</tbody>`;
  }

  function renderBS() {
    const rows = (list, groups, kind) => groups.map(([b, label, tip]) => {
      const arr = list.filter((x) => x.block === b);
      const sub = arr.reduce((s, x) => s + x.amount, 0);
      return `<tr class="mn-g"><td colspan="4">${label}<span>${esc(tip)}</span><b>${fmt(sub)}</b></td></tr>` +
        (arr.length ? arr.map((x) => `<tr data-bs="${kind}" data-id="${x.id}">
          <td class="mn-n" data-f="name" title="点一下改名字">${esc(x.name)}</td>
          <td class="mn-a" data-f="amount" title="点一下改金额">${fmt(x.amount)}</td>
          <td class="mn-ac" data-f="account" title="在哪个账户 / 哪家银行">${esc(x.account) || '<i>—</i>'}</td>
          <td class="mn-x"><button class="ib" data-mndel="${kind}" title="删掉这一项">✕</button></td></tr>`).join('')
          : `<tr><td colspan="4" class="mn-empty">还没有，点右上角「+ 加一项」</td></tr>`);
    }).join('');
    const head = `<thead><tr><th>名称</th><th class="mn-a">金额</th><th>账户 / 备注</th><th></th></tr></thead>`;
    const A = M.assets.reduce((s, a) => s + a.amount, 0), D = M.debts.reduce((s, d) => s + d.amount, 0);
    $('#mnAssets').innerHTML = head + `<tbody>${rows(M.assets, AB, 'assets')}<tr class="mn-tot"><td>资产总计</td><td class="mn-a">${fmt(A)}</td><td colspan="2"></td></tr></tbody>`;
    $('#mnDebts').innerHTML = head + `<tbody>${rows(M.debts, DB, 'debts')}<tr class="mn-tot"><td>负债总计</td><td class="mn-a">${fmt(D)}</td><td colspan="2"></td></tr></tbody>`;
    $('#mnNet').innerHTML = `<div class="mn-netrow"><span>净资产</span><b>¥${fmt(A - D)}</b><small>资产 ${fmt(A)} − 负债 ${fmt(D)}</small></div>
      <div class="mn-goalrow"><span>今年小目标</span><span class="mn-goal" id="mnGoal" title="点一下改">${esc(M.conf.goal || '还没写')}</span>
        <span class="mn-opening">年初净资产 <b id="mnOpening" title="点一下改">${fmt(+M.conf.opening || 0)}</b></span></div>`;
  }

  /* ───────── 改数字：点一下变输入框 ───────── */
  function editCell(td, cur, save, { num = true } = {}) {
    if (td.querySelector('input')) return;
    const old = td.innerHTML;
    td.innerHTML = `<input type="${num ? 'text' : 'text'}" value="${esc(cur)}" ${num ? 'inputmode="numeric"' : ''}>`;
    const inp = td.querySelector('input');
    inp.focus(); inp.select();
    let done = false;
    const finish = async (ok) => {
      if (done) return; done = true;
      const v = inp.value.trim();
      if (!ok) { td.innerHTML = old; return; }
      try { await save(v); } catch (e) { toast(e.message, true); td.innerHTML = old; }
    };
    inp.addEventListener('blur', () => finish(true));
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
  }
  const parseMoney = (v) => { const t = String(v).replace(/[,，\s¥￥元]/g, ''); return t === '' ? null : (Number.isFinite(+t) ? Math.round(+t) : NaN); };

  $('#mnFlow').addEventListener('click', (e) => {
    const td = e.target.closest('.mn-c'); if (!td) return;
    const mo = td.dataset.mo, id = td.dataset.it;
    const it = M.items.find((x) => x.id === id); if (!it) return;
    editCell(td, isReal(mo, it) ? val(mo, it) : '', async (v) => {
      const n = parseMoney(v);
      if (Number.isNaN(n)) throw new Error('填数字，比如 3500');
      await api('/money/actual', { method: 'PUT', body: { month: mo, item_id: id, amount: n } });
      if (n === null) M.act.delete(key(mo, id)); else M.act.set(key(mo, id), n);
      render();
    });
  });

  for (const [sel, kind] of [['#mnAssets', 'assets'], ['#mnDebts', 'debts']]) {
    $(sel).addEventListener('click', async (e) => {
      const del = e.target.closest('[data-mndel]');
      const tr = e.target.closest('tr[data-bs]'); if (!tr) return;
      const id = tr.dataset.id, list = kind === 'assets' ? M.assets : M.debts;
      const row = list.find((x) => x.id === id); if (!row) return;
      if (del) {
        if (!confirm(`删掉「${row.name}」？`)) return;
        try { await api(`/money/${kind}/${id}`, { method: 'DELETE' }); const i = list.indexOf(row); list.splice(i, 1); renderBS(); toast('删掉了'); }
        catch (er) { toast(er.message, true); }
        return;
      }
      const td = e.target.closest('td[data-f]'); if (!td) return;
      const f = td.dataset.f, isNum = f === 'amount';
      editCell(td, isNum ? row.amount : (row[f] || ''), async (v) => {
        let body;
        if (isNum) { const n = parseMoney(v); if (n === null || Number.isNaN(n)) throw new Error('填数字'); body = { amount: n }; }
        else { if (f === 'name' && !v) throw new Error('名字不能为空'); body = { [f]: v }; }
        const r = await api(`/money/${kind}/${id}`, { method: 'PATCH', body });
        Object.assign(row, r.item); renderBS(); renderCards();
      }, { num: isNum });
    });
  }

  $('#money').addEventListener('click', async (e) => {
    const add = e.target.closest('[data-mnadd]');
    if (add) {
      const kind = add.dataset.mnadd, groups = kind === 'assets' ? AB : DB;
      const name = prompt(`加一项${kind === 'assets' ? '资产' : '负债'}，写名字：`);
      if (!name || !name.trim()) return;
      const bl = prompt(`归到哪一类？输入序号：\n${groups.map((g, i) => `${i + 1}. ${g[1]}（${g[2]}）`).join('\n')}`, '1');
      const g = groups[(+bl || 1) - 1] || groups[0];
      try {
        const r = await api(`/money/${kind}`, { method: 'POST', body: { block: g[0], name: name.trim(), amount: 0, sort: 99 } });
        (kind === 'assets' ? M.assets : M.debts).push(r.item); renderBS(); toast('加好了，点金额填数');
      } catch (er) { toast(er.message, true); }
      return;
    }
    const goal = e.target.closest('#mnGoal');
    if (goal) return editCell(goal, M.conf.goal || '', async (v) => {
      await api('/money/conf', { method: 'PATCH', body: { goal: v } }); M.conf.goal = v; renderBS();
    }, { num: false });
    const op = e.target.closest('#mnOpening');
    if (op) return editCell(op, +M.conf.opening || 0, async (v) => {
      const n = parseMoney(v); if (n === null || Number.isNaN(n)) throw new Error('填数字');
      await api('/money/conf', { method: 'PATCH', body: { opening: String(n) } }); M.conf.opening = String(n); render();
    });
  });

  $('#mnPrev').addEventListener('click', () => { M.year--; load(); });
  $('#mnNext').addEventListener('click', () => { M.year++; load(); });

  /* ───────── 管理条目：改名 / 改计划值 / 加 / 删 ───────── */
  $('#mnEdit').addEventListener('click', () => {
    const line = (it) => `<tr data-eid="${it.id}"><td>${esc(BNAME[it.block] || it.block)}</td>
      <td class="mn-n" data-ef="name">${esc(it.name)}</td>
      <td class="mn-a" data-ef="plan">${fmt(it.plan)}</td>
      <td class="mn-ac" data-ef="note">${esc(it.note) || '<i>—</i>'}</td>
      <td class="mn-x"><button class="ib" data-eidel="${it.id}" title="删掉">✕</button></td></tr>`;
    const body = `<p class="hint">这里改的是「每月计划值」。某个月实际花多少，直接在上面那张表里点格子填。</p>
      <table class="mn-bt mn-edit"><thead><tr><th>分类</th><th>名称</th><th class="mn-a">每月计划</th><th>备注</th><th></th></tr></thead>
      <tbody>${inc().map(line).join('')}${EB.flatMap(([b]) => blk(b)).map(line).join('')}</tbody></table>
      <div class="row" style="margin-top:12px"><button class="btn" data-eadd="income">+ 加一项收入</button><button class="btn" data-eadd="expense">+ 加一项支出</button></div>`;
    openMn('管理收支条目', body);
  });

  function openMn(title, body) {
    $('#mdTitle').textContent = title; $('#mdMeta').textContent = ''; $('#mdActs').innerHTML = '';
    $('#mdBody').innerHTML = body; $('#modal').hidden = false; $('#mdBody').scrollTop = 0;
  }
  $('#mdBody').addEventListener('click', async (e) => {
    const addb = e.target.closest('[data-eadd]');
    if (addb) {
      const kind = addb.dataset.eadd, groups = kind === 'income' ? IB : EB;
      const name = prompt('名称：'); if (!name || !name.trim()) return;
      const bl = prompt(`归到哪一块？输入序号：\n${groups.map((g, i) => `${i + 1}. ${g[1]}`).join('\n')}`, '1');
      const g = groups[(+bl || 1) - 1] || groups[0];
      const amt = parseMoney(prompt('每月计划多少钱？', '0') || '0') || 0;
      try {
        const r = await api('/money/items', { method: 'POST', body: { kind, block: g[0], name: name.trim(), plan: amt, sort: 99 } });
        M.items.push(r.item); render(); $('#mnEdit').click(); toast('加好了');
      } catch (er) { toast(er.message, true); }
      return;
    }
    const del = e.target.closest('[data-eidel]');
    if (del) {
      const it = M.items.find((x) => x.id === del.dataset.eidel); if (!it) return;
      if (!confirm(`删掉「${it.name}」？这一项在所有月份填过的数也会一起删掉。`)) return;
      try {
        await api('/money/items/' + it.id, { method: 'DELETE' });
        M.items = M.items.filter((x) => x.id !== it.id);
        [...M.act.keys()].forEach((k) => { if (k.endsWith(':' + it.id)) M.act.delete(k); });
        render(); $('#mnEdit').click(); toast('删掉了');
      } catch (er) { toast(er.message, true); }
      return;
    }
    const tr = e.target.closest('tr[data-eid]'), td = e.target.closest('td[data-ef]');
    if (!tr || !td) return;
    const it = M.items.find((x) => x.id === tr.dataset.eid); if (!it) return;
    const f = td.dataset.ef, isNum = f === 'plan';
    editCell(td, isNum ? it.plan : (it[f] || ''), async (v) => {
      let body;
      if (isNum) { const n = parseMoney(v); if (n === null || Number.isNaN(n)) throw new Error('填数字'); body = { plan: n }; }
      else { if (f === 'name' && !v) throw new Error('名字不能为空'); body = { [f]: v }; }
      const r = await api('/money/items/' + it.id, { method: 'PATCH', body });
      Object.assign(it, r.item); render(); $('#mnEdit').click();
    }, { num: isNum });
  });
})();
