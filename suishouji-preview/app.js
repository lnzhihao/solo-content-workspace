/* ═══════════════════════════════════════════════════════════════════
   随手记 · 前端
   · 条目一次全拉进内存（个人量级几千条没问题），四个页面都从 S.items 现算
   · 增删改走 /api，成功后就地更新再整体重画；切回页面 / 每 5 分钟按 updated_at 增量同步（手机、电脑两边改都能对上）
   · 想干的事：日期 = 排期 due（哪天干），日历上显示成一条
   · 生活 / 趣事：日期 = 记录日 created_at（哪天的事，可以补记以前），日历格子右上角只标「✎N」
   ═══════════════════════════════════════════════════════════════════ */
'use strict';
const $  = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const KIND = {
  todo: { name: '想干的事', cls: 'k-todo' },
  fun:  { name: '趣事',     cls: 'k-fun'  },
  life: { name: '生活',     cls: 'k-life' },
};
const WD = ['日', '一', '二', '三', '四', '五', '六'];
const TABS = ['home', 'bloggers', 'tracks', 'paths', 'life', 'bench', 'money', 'todo', 'cal', 'travel', 'kb'];   // 2026-09-24 用户划掉了 习惯 / 时间线 / 周回顾
const TOUCH = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && matchMedia('(max-width: 760px)').matches); // 手机 / 平板：回车换行，点按钮保存
const _n = new Date();
const S = {
  items: [], syncAt: null, tab: 'home',
  capKind: KIND[localStorage.getItem('capKind')] ? localStorage.getItem('capKind') : 'todo',
  capDue: null, capTime: '', capManual: false,
  cal: { y: _n.getFullYear(), m: _n.getMonth() }, calSel: null,
  todoF: 'open', todoQ: '', lineK: '', lineTag: '', lineQ: '',
};

/* ───────── 日期工具 ───────── */
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const dayDiff = (a, b) => Math.round((parseYmd(a) - parseYmd(b)) / 864e5); // a - b（天）
const localDay = (iso) => ymd(new Date(iso));
const fmtTime = (iso) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
// 选中的某一天 + 现在的时分秒 → ISO（补记用）
const isoAt = (day, ref = new Date()) => { const d = parseYmd(day); d.setHours(ref.getHours(), ref.getMinutes(), ref.getSeconds()); return d.toISOString(); };
// 排期怎么念：今天 / 明天 / 后天 / 周五 / 9/30 周三 / 2027/1/2 周六
function fmtDue(due) {
  const diff = dayDiff(due, today()), d = parseYmd(due), wd = '周' + WD[d.getDay()];
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === 2) return '后天';
  if (diff === -1) return '昨天';
  if (diff === -2) return '前天';
  if (diff > 2 && diff < 14) { // 这周的说「周五」，下周的说「下周三」
    const mon = (x) => addDays(x, -((x.getDay() + 6) % 7));
    const wk = Math.round((mon(d) - mon(parseYmd(today()))) / (7 * 864e5));
    if (wk === 0) return wd;
    if (wk === 1) return '下' + wd;
  }
  const y = d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() + '/' : '';
  return `${y}${d.getMonth() + 1}/${d.getDate()} ${wd}`;
}
// 记录日标题：今天 / 昨天 / 9月22日 周二 / 2025年12月31日 周三
function dayTitle(key) {
  const diff = dayDiff(key, today()), d = parseYmd(key);
  if (diff === 0) return '今天';
  if (diff === -1) return '昨天';
  const y = d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() + '年' : '';
  return `${y}${d.getMonth() + 1}月${d.getDate()}日 周${WD[d.getDay()]}`;
}
function dayRel(key) {
  const diff = dayDiff(key, today());
  if (diff === 0 || diff === -1) return '周' + WD[parseYmd(key).getDay()];
  return diff < 0 ? `${-diff} 天前` : `${diff} 天后`;
}
const fmtWhen = (iso) => `${dayTitle(localDay(iso)).replace(/ 周./, '')} ${fmtTime(iso)}`;

/* ───────── 文本工具 ───────── */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TAG_RE = /#([^\s#，,。.!！?？&;<>()（）]+)/g;
const extractTags = (text) => [...new Set([...String(text).matchAll(TAG_RE)].map((m) => m[1]))];
// 正文：转义 → 网址变链接 → #标签 变可点
function fmtText(text) {
  return String(text).split(/(https?:\/\/[^\s<>"']+)/g).map((seg, i) => i % 2
    ? `<a href="${esc(seg)}" target="_blank" rel="noopener">${esc(seg.length > 48 ? seg.slice(0, 46) + '…' : seg)}</a>`
    : esc(seg).replace(TAG_RE, (m, t) => `<a class="tg" data-tag="${t}">#${t}</a>`)
  ).join('');
}

/* ───────── 自然语言日期（只给「想干的事」用）：明天 / 周五 / 下周三 / 周末 / 9月30日 / 10/1 / 3天后 / 下午3点半 / 15:00 ───────── */
function parseDate(raw) {
  const text = String(raw).replace(/https?:\/\/\S+/g, ' '); // 网址里的 /1/2 不算日期
  const t = new Date(), base = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  const cur = base.getDay() || 7; // 周一=1 … 周日=7
  let due = null, time = null, m;
  const rel = { 大后天: 3, 后天: 2, 明天: 1, 明早: 1, 明晚: 1, 今天: 0, 今晚: 0, 今早: 0 };
  for (const k in rel) if (text.includes(k)) { due = addDays(base, rel[k]); break; }
  if (!due && (m = text.match(/(\d{1,2})\s*天后/))) due = addDays(base, +m[1]);
  if (!due && (m = text.match(/(上上周|下下周|上周|下周|这周|本周|周|星期|礼拜)([一二三四五六日天])/))) {
    const w = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 }[m[2]];
    const week = { 上上周: -2, 上周: -1, 下下周: 2, 下周: 1, 这周: 0, 本周: 0 }[m[1]];
    due = addDays(base, week === undefined ? (w - cur + 7) % 7 : w - cur + week * 7); // 光说「周五」= 最近的一个周五（含今天）
  }
  if (!due && (m = text.match(/(下下|下|这|本)?周末/))) {
    const week = { 下下: 2, 下: 1, 这: 0, 本: 0 }[m[1]] ?? 0;
    due = addDays(base, cur >= 6 && !week ? 0 : 6 - cur + week * 7); // 周末 = 周六；今天已经是周末就算今天
  }
  if (!due && (m = text.match(/(?:^|[^\d])(\d{1,2})(?:月|\/)(\d{1,2})(?:日|号)?(?![\d:：])/))) {
    const mo = +m[1], da = +m[2];
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
      let d = new Date(t.getFullYear(), mo - 1, da);
      if ((base - d) / 864e5 > 60) d = new Date(t.getFullYear() + 1, mo - 1, da); // 两个月以前的日子 → 说的是明年
      due = d;
    }
  }
  if ((m = text.match(/(\d{1,2})[:：](\d{2})/))) { if (+m[1] < 24 && +m[2] < 60) time = `${pad(+m[1])}:${m[2]}`; }
  else if ((m = text.match(/(凌晨|早上|上午|中午|下午|晚上|傍晚|夜里)?\s*(\d{1,2})\s*点\s*(半|\d{1,2}分?)?/))) {
    let h = +m[2]; const ap = m[1] || '';
    if (/下午|晚上|傍晚|夜里/.test(ap) && h < 12) h += 12;
    if (ap === '中午' && h < 11) h += 12;
    const mi = m[3] === '半' ? 30 : m[3] ? parseInt(m[3]) : 0;
    if (h <= 24 && mi < 60) time = `${pad(h % 24)}:${pad(mi)}`;
  }
  if (time && !due) due = base; // 只说了几点 → 就是今天
  return { due: due ? ymd(due) : null, time };
}

/* ───────── API ───────── */
async function api(path, opt = {}) {
  const headers = { 'content-type': 'application/json' };
  const tok = localStorage.getItem('sid');
  if (tok) headers.authorization = 'Bearer ' + tok;
  const r = await fetch('/api' + path, { method: opt.method || 'GET', headers, credentials: 'same-origin', body: opt.body !== undefined ? JSON.stringify(opt.body) : undefined });
  if (r.status === 401 && path !== '/login') { showLogin(); throw new Error('请先登录'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || '出错了（HTTP ' + r.status + '）');
  return d;
}
let msgT;
function toast(text, bad) {
  const m = $('#msg'); m.textContent = text; m.className = 'msg on' + (bad ? ' bad' : '');
  clearTimeout(msgT); msgT = setTimeout(() => (m.className = 'msg'), bad ? 3200 : 2000);
}
function upsert(item) { const i = S.items.findIndex((x) => x.id === item.id); if (i >= 0) S.items[i] = item; else S.items.unshift(item); }
async function create(data) { const d = await api('/entries', { method: 'POST', body: data }); upsert(d.item); renderAll(); return d.item; }
async function patch(id, data)  { const d = await api('/entries/' + id, { method: 'PATCH', body: data }); upsert(d.item); renderAll(); return d.item; }
async function remove(id) { await api('/entries/' + id, { method: 'DELETE' }); S.items = S.items.filter((x) => x.id !== id); renderAll(); }

/* ───────── 登录 / 启动 / 同步 ───────── */
function showLogin() { $('#boot').hidden = true; $('#login').hidden = false; $('#shell').hidden = true; setTimeout(() => $('#pw').focus(), 50); }
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#loginBtn'); btn.disabled = true; $('#loginErr').textContent = '';
  try {
    const d = await api('/login', { method: 'POST', body: { password: $('#pw').value } });
    if (d.token) localStorage.setItem('sid', d.token);
    $('#pw').value = '';
    await boot();
  } catch (err) { $('#loginErr').textContent = err.message; }
  finally { btn.disabled = false; }
});
async function boot() {
  try { const me = await api('/me'); document.body.classList.toggle('public', !!me.public); } catch (_) { /* 看不出来就按要登录处理 */ }
  let d;
  try { d = await api('/entries'); }
  catch (e) {
    if (e.message === '请先登录') return;
    $('#boot').hidden = false;
    $('#boot').innerHTML = `<div class="empty">连不上服务器<br><small>${esc(e.message)}</small><br><button class="btn" onclick="location.reload()">再试一次</button></div>`;
    return;
  }
  S.items = d.items; S.syncAt = d.now;
  $('#boot').hidden = true; $('#login').hidden = true; $('#shell').hidden = false;
  renderAll();
  document.dispatchEvent(new CustomEvent('tabshow', { detail: S.tab }));
  if (S.tab === 'home' && !TOUCH) $('#capText').focus();
}
async function sync() {
  if (!S.syncAt || $('#shell').hidden || document.querySelector('textarea.edit, .duepick')) return;
  try {
    const d = await api('/entries?since=' + encodeURIComponent(S.syncAt));
    S.syncAt = d.now;
    if (!d.items.length) return;
    const map = new Map(S.items.map((i) => [i.id, i]));
    for (const it of d.items) { if (it.deleted_at) map.delete(it.id); else map.set(it.id, it); }
    S.items = [...map.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
    renderAll();
  } catch (_) { /* 断网就算了，下次再同步 */ }
}
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (TABS.includes(h) && h !== S.tab) go(h); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
setInterval(sync, 5 * 60 * 1000);

/* ───────── 渲染 ───────── */
const byDue  = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.due_time || '99').localeCompare(b.due_time || '99') || b.created_at.localeCompare(a.created_at);
const byTime = (a, b) => (a.due_time || '99').localeCompare(b.due_time || '99') || a.created_at.localeCompare(b.created_at);
const byNew  = (a, b) => b.created_at.localeCompare(a.created_at);
function dueCls(it) { const t = today(); if (it.done) return 'gray'; if (it.due < t) return 'late'; if (it.due === t) return 'now'; return ''; }

// o.showKind 显示类型标签 · o.hideDue 所在页面已经是那一天（只显示时间 / 「改期」）· o.when(it) 右侧的时间文字
function itemHtml(it, o = {}) {
  const k = KIND[it.kind] || KIND.life;
  const tags = it.tags.filter((t) => !it.text.includes('#' + t)).map((t) => `<a class="tg" data-tag="${esc(t)}">#${esc(t)}</a>`).join('');
  let due = '';
  if (it.due && !o.hideDue) due = `<button class="pill due ${dueCls(it)}" data-act="due" title="改日期">${fmtDue(it.due)}${it.due_time ? ' ' + it.due_time : ''}</button>`;
  else if (it.due && it.due_time) due = `<button class="pill due ${dueCls(it)}" data-act="due" title="改日期 / 时间">${it.due_time}</button>`;
  else if (it.due) due = `<button class="pill ghost" data-act="due" title="改到别的日子 / 加个时间">改期</button>`;
  else if (it.kind === 'todo' && !it.done) due = `<button class="pill ghost" data-act="due">+ 排期</button>`;
  const lead = it.kind === 'todo'
    ? `<button class="ck" data-act="toggle" title="${it.done ? '标回没干' : '干成了'}">${it.done ? '✓' : ''}</button>`
    : `<span class="dot"></span>`;
  const when = o.when ? `<span class="when">${o.when(it)}</span>` : '';
  return `<div class="it ${it.done ? 'done' : ''} ${k.cls}" data-id="${it.id}">${lead}
    <div class="body"><div class="tx">${fmtText(it.text)}</div>
      <div class="meta">${o.showKind ? `<span class="pill ${k.cls}">${k.name}</span>` : ''}${due}${tags}${when}</div></div>
    <div class="acts"><button class="ib" data-act="edit" title="编辑">✎</button><button class="ib" data-act="del" title="删除">✕</button></div></div>`;
}
const listHtml = (arr, o, empty) => `<div class="list">${arr.length ? arr.map((i) => itemHtml(i, o)).join('') : `<div class="empty small">${empty}</div>`}</div>`;
const kpi = (label, n, unit, cls = '') => `<div class="kpi ${cls}"><span>${label}</span><b>${n}</b><small>${unit}</small></div>`;

function calcStreak(items) {
  const days = new Set(items.map((i) => localDay(i.created_at)));
  let d = new Date(); if (!days.has(ymd(d))) d = addDays(d, -1);
  let n = 0; while (days.has(ymd(d))) { n++; d = addDays(d, -1); }
  return n;
}

function renderAll() { renderNav(); renderHome(); renderTodo(); renderCal(); if ($('#line')) renderLine(); }

function renderNav() {
  $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
  $$('main > section').forEach((s) => s.classList.toggle('on', s.id === S.tab));
  const open = S.items.filter((i) => i.kind === 'todo' && !i.done).length;
  $('#navTodoN').textContent = open || '';
  const done = S.items.filter((i) => i.kind === 'todo' && i.done).length;
  $('#sideStats').innerHTML = `累计 <b>${S.items.length}</b> 条 · 干成 <b>${done}</b> 件`;
}
function go(tab) {
  if (!TABS.includes(tab)) tab = 'home';
  S.tab = tab; history.replaceState(null, '', '#' + tab);
  renderNav(); window.scrollTo(0, 0);
  document.dispatchEvent(new CustomEvent('tabshow', { detail: tab }));   // 知识库页（kb.js）靠这个知道自己被打开了
}
const authHeaders = () => { const t = localStorage.getItem('sid'); return t ? { authorization: 'Bearer ' + t } : {}; };

function renderHome() {
  const t = today(), d = new Date(), items = S.items, mon = t.slice(0, 7);
  $('#todayTitle').textContent = `今天 · ${d.getMonth() + 1}月${d.getDate()}日 周${WD[d.getDay()]}`;
  const openTodo = items.filter((i) => i.kind === 'todo' && !i.done).length;
  const doneMonth = items.filter((i) => i.kind === 'todo' && i.done && i.done_at && localDay(i.done_at).slice(0, 7) === mon).length;
  const monthN = items.filter((i) => localDay(i.created_at).slice(0, 7) === mon).length;
  const streak = calcStreak(items);
  $('#homeStats').innerHTML = kpi('连续记录', streak, '天', 'acc') + kpi('这个月记了', monthN, '条') + kpi('想干的事', openTodo, '件还没干') + kpi('这个月干成', doneMonth, '件');
  $('#todaySub').textContent = !items.length ? '第一条就从今天开始写'
    : streak >= 2 ? `已经连着记了 ${streak} 天` + (items.some((i) => localDay(i.created_at) === t) ? '，想到什么再补' : '，今天也写一句')
    : items.some((i) => localDay(i.created_at) === t) ? '今天记过了，想到什么再补' : '今天还没记，写一句就好';

  const todayList = items.filter((i) => i.due === t).sort(byTime);
  const overdue = items.filter((i) => i.kind === 'todo' && !i.done && i.due && i.due < t).sort(byDue);
  $('#homeToday').innerHTML = `<div class="sect">今天的排期 <span class="cnt">${todayList.length || ''}</span></div>`
    + listHtml(todayList, { showKind: true, hideDue: true }, '今天没排东西，随便过')
    + (overdue.length ? `<div class="sect warn">过期还没干的 <span class="cnt">${overdue.length}</span></div>` + listHtml(overdue, {}, '') : '');

  const next = items.filter((i) => i.due && i.due > t && dayDiff(i.due, t) <= 7 && !(i.kind === 'todo' && i.done)).sort(byDue);
  $('#homeNext').innerHTML = `<div class="sect">接下来 7 天 <span class="cnt">${next.length || ''}</span></div>`
    + listHtml(next, { showKind: true }, '一周内没排东西 · 去<a data-go="cal">日历</a>排一排');

  const recent = items.filter((i) => i.kind !== 'todo').sort(byNew).slice(0, 12);
  $('#homeRecent').innerHTML = `<div class="sect">最近记下的</div>`
    + listHtml(recent, { showKind: true, when: (i) => fmtWhen(i.created_at) }, '还没有生活记录 · 上面选「趣事」或「生活」写一句');
  document.dispatchEvent(new CustomEvent('homerender'));   // life.js 接着画轮盘 / 本周三件 / 习惯
}

const TODO_ORDER = ['过期了', '今天', '明天', '一周内', '一个月内', '更远', '还没排期', '干成了'];
function bucket(i) {
  if (i.done) return '干成了';
  if (!i.due) return '还没排期';
  const d = dayDiff(i.due, today());
  return d < 0 ? '过期了' : d === 0 ? '今天' : d === 1 ? '明天' : d <= 7 ? '一周内' : d <= 30 ? '一个月内' : '更远';
}
function renderTodo() {
  const q = S.todoQ.trim().toLowerCase();
  const all = S.items.filter((i) => i.kind === 'todo');
  const F = { open: (i) => !i.done, sched: (i) => !i.done && !!i.due, nodate: (i) => !i.done && !i.due, done: (i) => i.done, all: () => true };
  $$('#todoFilters .chip').forEach((c) => { c.classList.toggle('on', c.dataset.f === S.todoF); $('.c', c).textContent = all.filter(F[c.dataset.f]).length || ''; });
  let list = all.filter(F[S.todoF] || F.open);
  if (q) list = list.filter((i) => (i.text + ' ' + i.tags.join(' ')).toLowerCase().includes(q));
  const groups = {};
  for (const i of list) (groups[bucket(i)] ||= []).push(i);
  let html = '';
  for (const g of TODO_ORDER) {
    if (!groups[g]) continue;
    const arr = groups[g].sort(g === '干成了' ? (a, b) => (b.done_at || '').localeCompare(a.done_at || '') : byDue);
    html += `<div class="card"><div class="sect ${g === '过期了' ? 'warn' : ''}">${g} <span class="cnt">${arr.length}</span></div>${listHtml(arr, {}, '')}</div>`;
  }
  $('#todoList').innerHTML = html || `<div class="card"><div class="empty">${q ? '没搜到' : S.todoF === 'done' ? '还没干成过一件，去勾一个' : all.length ? '这里空着' : '还没有想干的事 · 去<a data-go="home">今天</a>写一条'}</div></div>`;
}

function renderCal() {
  const { y, m } = S.cal, t = today();
  $('#calTitle').textContent = `${y}年${m + 1}月`;
  const first = new Date(y, m, 1), offset = (first.getDay() + 6) % 7; // 周一起
  const rows = Math.ceil((offset + new Date(y, m + 1, 0).getDate()) / 7);
  const start = addDays(first, -offset);
  const byDay = {}, logs = {};
  for (const i of S.items) {
    if (i.due) (byDay[i.due] ||= []).push(i);
    if (i.kind !== 'todo') { const k = localDay(i.created_at); if (i.due !== k) logs[k] = (logs[k] || 0) + 1; }
  }
  let html = '<div class="wk">' + ['一', '二', '三', '四', '五', '六', '日'].map((w) => `<div>周${w}</div>`).join('') + '</div><div class="days">';
  for (let k = 0; k < rows * 7; k++) {
    const d = addDays(start, k), key = ymd(d), list = (byDay[key] || []).sort(byTime);
    const cls = ['dy', d.getMonth() !== m && 'out', key === t && 'today', key === S.calSel && 'sel', (d.getDay() === 0 || d.getDay() === 6) && 'wkend'].filter(Boolean).join(' ');
    html += `<div class="${cls}" data-day="${key}"><div class="n"><b>${d.getDate()}</b>${key === t ? '<em>今天</em>' : ''}${logs[key] ? `<span class="lg" title="这天记了 ${logs[key]} 条生活 / 趣事">✎${logs[key]}</span>` : ''}</div>`
      + list.slice(0, 3).map((i) => `<div class="ev ${KIND[i.kind].cls} ${i.done ? 'done' : ''}" draggable="true" data-id="${i.id}" title="${esc(i.text)}">${i.due_time ? `<b>${i.due_time}</b>` : ''}${esc(i.text)}</div>`).join('')
      + (list.length > 3 ? `<div class="more">还有 ${list.length - 3} 条</div>` : '')
      + (list.length ? `<div class="dots">${list.slice(0, 6).map((i) => `<i class="${i.done ? 'done' : KIND[i.kind].cls}"></i>`).join('')}</div>` : '')
      + '</div>';
  }
  $('#calGrid').innerHTML = html + '</div>';
  renderCalDay();
}
function renderCalDay() {
  const key = S.calSel || today(), d = parseYmd(key), diff = dayDiff(key, today());
  const rel = diff === 0 ? '今天' : diff === 1 ? '明天' : diff === -1 ? '昨天' : diff > 0 ? `${diff} 天后` : `${-diff} 天前`;
  const list = S.items.filter((i) => i.due === key).sort(byTime);
  const wrote = S.items.filter((i) => localDay(i.created_at) === key && i.due !== key).sort(byNew);
  const keep = $('#dayAddKind') ? $('#dayAddKind').value : 'todo';
  $('#calDay').innerHTML = `<div class="dayhd"><b>${d.getMonth() + 1}月${d.getDate()}日</b><span>周${WD[d.getDay()]}</span><span class="hint">${rel}</span></div>
    <div class="dayadd"><input id="dayAdd" placeholder="给这天排一件事，回车保存" autocomplete="off" enterkeyhint="done"><select id="dayAddKind"><option value="todo">想干的事</option><option value="life">生活</option><option value="fun">趣事</option></select></div>
    ${listHtml(list, { showKind: true, hideDue: true }, '这天还没排东西')}
    ${wrote.length ? `<div class="sect small">这天记下的 <span class="cnt">${wrote.length}</span></div>${listHtml(wrote, { showKind: true, when: (i) => fmtTime(i.created_at) }, '')}` : ''}`;
  $('#dayAddKind').value = keep;
}

function renderLine() {
  const q = S.lineQ.trim().toLowerCase();
  let list = S.items.slice().sort(byNew);
  if (S.lineK) list = list.filter((i) => i.kind === S.lineK);
  if (S.lineTag) list = list.filter((i) => i.tags.includes(S.lineTag));
  if (q) list = list.filter((i) => (i.text + ' ' + i.tags.join(' ')).toLowerCase().includes(q));
  $$('#lineKinds .chip').forEach((c) => c.classList.toggle('on', c.dataset.k === S.lineK));
  const tc = {};
  for (const i of S.items) for (const t of i.tags) tc[t] = (tc[t] || 0) + 1;
  $('#lineTags').innerHTML = Object.entries(tc).sort((a, b) => b[1] - a[1]).slice(0, 24)
    .map(([t, n]) => `<button class="chip ${S.lineTag === t ? 'on' : ''}" data-tag="${esc(t)}">#${esc(t)}<span class="c">${n}</span></button>`).join('');
  $('#lineSub').textContent = list.length === S.items.length ? `共 ${list.length} 条` : `${list.length} 条 / 共 ${S.items.length} 条`;
  const groups = new Map();
  for (const i of list) { const k = localDay(i.created_at); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
  let html = '';
  for (const [k, arr] of groups) {
    html += `<div class="day"><b>${dayTitle(k)}</b><span>${dayRel(k)} · ${arr.length} 条</span></div><div class="card">${listHtml(arr, { showKind: true, when: (i) => fmtTime(i.created_at) }, '')}</div>`;
  }
  $('#lineList').innerHTML = html || `<div class="card"><div class="empty">${S.items.length ? '没找到' : '还没有记录 · 去<a data-go="home">今天</a>写第一条'}</div></div>`;
}

/* ───────── 交互：条目上的动作（四个页面共用，事件委托到 main） ───────── */
$('#nav').addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) go(b.dataset.tab); });
$('main').addEventListener('click', (e) => {
  if (e.target.closest('a[href]')) return;
  const g = e.target.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
  const tg = e.target.closest('.tg'); if (tg) { if (!$('#line')) return; S.lineTag = tg.dataset.tag; S.lineK = ''; S.lineQ = ''; $('#lineQ').value = ''; renderLine(); go('line'); return; }
  const act = e.target.closest('[data-act]');
  if (act) {
    const row = act.closest('.it'), it = row && S.items.find((x) => x.id === row.dataset.id);
    if (it) doAct(act.dataset.act, it, row, act);
    return;
  }
  const dy = e.target.closest('.dy'); if (dy) { S.calSel = dy.dataset.day; renderCal(); if (matchMedia('(max-width:1000px)').matches) $('#calDay').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
});
async function doAct(act, it, row, btn) {
  try {
    if (act === 'toggle') { await patch(it.id, { done: !it.done }); if (!it.done) toast('干成了 ✓'); }
    else if (act === 'del') { if (confirm('删掉这条？')) { await remove(it.id); toast('删掉了'); } }
    else if (act === 'edit') startEdit(it, row);
    else if (act === 'save') await saveEdit(it, row);
    else if (act === 'cancel') renderAll();
    else if (act === 'due') showDuePicker(it, btn);
    else if (act === 'due-clear') { await patch(it.id, { due: null, due_time: null }); toast('不排期了'); }
  } catch (err) { toast(err.message, true); }
}
function autoGrow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 300) + 'px'; }
function startEdit(it, row) {
  if ($('textarea.edit', row)) return;
  const tx = $('.tx', row);
  tx.innerHTML = `<textarea class="edit">${esc(it.text)}</textarea><div class="editrow"><select class="editkind">${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${k === it.kind ? 'selected' : ''}>${v.name}</option>`).join('')}</select><label class="editday" title="这条记在哪一天（时间线按这个排）">记在 <input type="date" value="${localDay(it.created_at)}" max="${today()}"></label><span class="grow"></span><button class="btn mini" data-act="cancel">取消</button><button class="btn mini primary" data-act="save">保存</button></div>`;
  const ta = $('textarea', tx); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); autoGrow(ta);
  ta.addEventListener('input', () => autoGrow(ta));
  ta.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') saveEdit(it, row).catch((er) => toast(er.message, true));
    if (e.key === 'Escape') renderAll();
  });
}
async function saveEdit(it, row) {
  const ta = $('textarea.edit', row); if (!ta) return;
  const text = ta.value.trim(); if (!text) return toast('内容不能为空', true);
  const body = { text, kind: $('.editkind', row).value, tags: extractTags(text) };
  const day = $('.editday input', row).value;
  if (day && day !== localDay(it.created_at)) body.created_at = isoAt(day, new Date(it.created_at));
  await patch(it.id, body);
  toast('改好了');
}
function showDuePicker(it, btn) {
  const wrap = document.createElement('span'); wrap.className = 'duepick';
  wrap.innerHTML = `<input type="date" value="${it.due || today()}"><input type="time" value="${it.due_time || ''}"><button class="btn mini primary" data-act="due-ok">好</button>${it.due ? '<button class="btn mini" data-act="due-clear">不排了</button>' : ''}<button class="btn mini" data-act="cancel">算了</button>`;
  btn.replaceWith(wrap);
  const [d, tm] = $$('input', wrap);
  d.focus();
  const ok = () => { if (!d.value) return; patch(it.id, { due: d.value, due_time: tm.value || null }).then(() => toast('排到 ' + fmtDue(d.value))).catch((er) => toast(er.message, true)); };
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-act="due-ok"]')) { e.stopPropagation(); ok(); } });
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } if (e.key === 'Escape') renderAll(); });
}

/* ───────── 随手写 ───────── */
const cap = { text: $('#capText'), date: $('#capDate'), time: $('#capTime'), meta: $('#capMeta'), save: $('#capSave'), lbl: $('#capDateLbl') };
cap.text.placeholder = TOUCH ? '随手写一句…' : '随手写一句…  比如「周五晚上和小王吃火锅 #吃」—— 回车保存，Shift+回车 换行';
const CAP_HINT = {
  todo: '带上「明天 / 周五 / 9月30日 / 下午3点」会自动排进日历',
  fun:  '今天有什么好玩的、好笑的，记一句 · 补记以前的点「哪天」',
  life: '记一下今天的生活 · 想归类就加 #标签',
};
function reparse() {
  if (S.capManual) return;
  if (S.capKind === 'todo') { const p = parseDate(cap.text.value); S.capDue = p.due; S.capTime = p.time || ''; }
  else { S.capDue = null; S.capTime = ''; }
}
function renderCapMeta() {
  const isTodo = S.capKind === 'todo', t = today();
  $$('#capKinds .chip').forEach((x) => x.classList.toggle('on', x.dataset.kind === S.capKind));
  let h = '';
  if (S.capDue) {
    const cls = isTodo ? (S.capDue < t ? 'late' : S.capDue === t ? 'now' : '') : 'gray';
    const label = isTodo ? `${S.capManual ? '' : '识别到 · '}排到 ${fmtDue(S.capDue)}${S.capTime ? ' ' + S.capTime : ''}` : `记在 ${fmtDue(S.capDue)}`;
    h += `<span class="pill due ${cls}">${label}<button class="x" type="button" title="${isTodo ? '不排期' : '就记在今天'}">✕</button></span>`;
  }
  h += extractTags(cap.text.value).map((tg) => `<span class="pill gray">#${esc(tg)}</span>`).join('');
  cap.meta.innerHTML = h || `<span class="hint">${CAP_HINT[S.capKind]}</span>`;
  cap.date.value = S.capDue || ''; cap.time.value = S.capTime || '';
  cap.date.max = isTodo ? '' : t; // 生活 / 趣事只能记今天或以前
  cap.lbl.textContent = S.capDue ? fmtDue(S.capDue) : isTodo ? '排期' : '哪天';
  cap.time.hidden = !isTodo;
}
$('#capKinds').addEventListener('click', (e) => {
  const c = e.target.closest('.chip'); if (!c) return;
  const wasTodo = S.capKind === 'todo';
  S.capKind = c.dataset.kind; localStorage.setItem('capKind', S.capKind);
  if (wasTodo !== (S.capKind === 'todo')) { S.capDue = null; S.capTime = ''; S.capManual = false; } // 排期 ↔ 记录日 语义不同，切换时清掉
  reparse(); renderCapMeta(); cap.text.focus();
});
cap.text.addEventListener('input', () => { autoGrow(cap.text); reparse(); renderCapMeta(); });
cap.text.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return; // 拼音输入法选词的回车不算
  if (e.metaKey || e.ctrlKey || (!TOUCH && !e.shiftKey)) { e.preventDefault(); saveCapture(); }
});
cap.date.addEventListener('click', () => { try { cap.date.showPicker(); } catch (_) { /* 老浏览器点一下自己会弹 */ } });
cap.date.addEventListener('change', () => { S.capDue = cap.date.value || null; S.capManual = true; if (!S.capDue) S.capTime = ''; renderCapMeta(); });
cap.time.addEventListener('change', () => { S.capTime = cap.time.value || ''; S.capManual = true; if (S.capTime && !S.capDue) S.capDue = today(); renderCapMeta(); });
cap.meta.addEventListener('click', (e) => { if (e.target.closest('.x')) { S.capDue = null; S.capTime = ''; S.capManual = true; renderCapMeta(); cap.text.focus(); } });
cap.save.addEventListener('click', saveCapture);
async function saveCapture() {
  const text = cap.text.value.trim(); if (!text) { cap.text.focus(); return; }
  const isTodo = S.capKind === 'todo', t = today();
  const body = { kind: S.capKind, text, tags: extractTags(text) };
  let done;
  if (isTodo) {
    body.due = S.capDue; body.due_time = S.capDue ? S.capTime || null : null;
    done = S.capDue ? `排到 ${fmtDue(S.capDue)}${S.capTime ? ' ' + S.capTime : ''} 了` : '记下了，想干的事 +1';
  } else if (S.capDue && S.capDue !== t) {
    body.created_at = isoAt(S.capDue); done = `补记到 ${fmtDue(S.capDue)}`;
  } else done = '记下了';
  cap.save.disabled = true;
  try {
    await create(body);
    cap.text.value = ''; S.capDue = null; S.capTime = ''; S.capManual = false;
    autoGrow(cap.text); renderCapMeta(); toast(done);
  } catch (err) { toast(err.message, true); }
  finally { cap.save.disabled = false; if (!TOUCH) cap.text.focus(); }
}

/* ───────── 想干的事 / 时间线 的筛选 ───────── */
$('#todoFilters').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) { S.todoF = c.dataset.f; renderTodo(); } });
$('#todoQ').addEventListener('input', (e) => { S.todoQ = e.target.value; renderTodo(); });
if ($('#line')) {   // 时间线页 2026-09-24 被用户划掉了，DOM 里没有就跳过
  $('#lineKinds').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) { S.lineK = c.dataset.k; renderLine(); } });
  $('#lineTags').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) { S.lineTag = S.lineTag === c.dataset.tag ? '' : c.dataset.tag; renderLine(); } });
  $('#lineQ').addEventListener('input', (e) => { S.lineQ = e.target.value; renderLine(); });
}

/* ───────── 日历：翻月 / 拖拽改期 / 当天快速加 ───────── */
$('#calPrev').addEventListener('click', () => { S.cal.m--; if (S.cal.m < 0) { S.cal.m = 11; S.cal.y--; } renderCal(); });
$('#calNext').addEventListener('click', () => { S.cal.m++; if (S.cal.m > 11) { S.cal.m = 0; S.cal.y++; } renderCal(); });
$('#calToday').addEventListener('click', () => { const n = new Date(); S.cal = { y: n.getFullYear(), m: n.getMonth() }; S.calSel = today(); renderCal(); });
const grid = $('#calGrid');
grid.addEventListener('dragstart', (e) => { const ev = e.target.closest('.ev'); if (!ev) return; e.dataTransfer.setData('text/plain', ev.dataset.id); e.dataTransfer.effectAllowed = 'move'; });
grid.addEventListener('dragover', (e) => { const dy = e.target.closest('.dy'); if (!dy) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (!dy.classList.contains('over')) { $$('.dy.over', grid).forEach((x) => x.classList.remove('over')); dy.classList.add('over'); } });
grid.addEventListener('dragleave', (e) => { const dy = e.target.closest('.dy'); if (dy && !dy.contains(e.relatedTarget)) dy.classList.remove('over'); });
grid.addEventListener('drop', async (e) => {
  const dy = e.target.closest('.dy'); if (!dy) return;
  e.preventDefault(); dy.classList.remove('over');
  const id = e.dataTransfer.getData('text/plain'), it = S.items.find((x) => x.id === id);
  if (!it || it.due === dy.dataset.day) return;
  try { S.calSel = dy.dataset.day; await patch(id, { due: dy.dataset.day }); toast('挪到 ' + fmtDue(dy.dataset.day)); } catch (er) { toast(er.message, true); }
});
$('#calDay').addEventListener('keydown', async (e) => {
  if (e.target.id !== 'dayAdd' || e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
  const text = e.target.value.trim(); if (!text) return;
  e.preventDefault();
  const kind = $('#dayAddKind').value, p = parseDate(text);
  try {
    await create({ kind, text, due: S.calSel || today(), due_time: p.time, tags: extractTags(text) });
    toast('排好了');
    const inp = $('#dayAdd'); if (inp) inp.focus();
  } catch (er) { toast(er.message, true); }
});

/* ───────── 备份 / 导入 / 退出 ───────── */
$$('.exportBtn').forEach((b) => b.addEventListener('click', async () => {
  try {
    const tok = localStorage.getItem('sid');
    const r = await fetch('/api/export', { headers: tok ? { authorization: 'Bearer ' + tok } : {}, credentials: 'same-origin' });
    if (!r.ok) throw new Error('导出失败');
    const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = `随手记-备份-${today()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('备份文件已下载');
  } catch (e) { toast(e.message, true); }
}));
$$('.importBtn').forEach((b) => b.addEventListener('click', () => $('#importFile').click()));
$('#importFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text()), items = Array.isArray(d) ? d : d.items;
    if (!Array.isArray(items)) throw new Error('这不是随手记的备份文件');
    if (!confirm(`导入 ${items.length} 条？同一条（id 相同）会被文件里的覆盖`)) return;
    const r = await api('/import', { method: 'POST', body: { items } });
    toast(`导入了 ${r.imported} 条`); await boot();
  } catch (er) { toast(er.message, true); }
});
$$('.logoutBtn').forEach((b) => b.addEventListener('click', async () => {
  if (!confirm('退出登录？下次打开要重新输密码')) return;
  try { await api('/logout', { method: 'POST' }); } catch (_) {}
  localStorage.removeItem('sid'); S.items = []; showLogin();
}));

/* ───────── 键盘：不在打字时按 N 随时开写，Esc 收起编辑 ───────── */
document.addEventListener('keydown', (e) => {
  if ($('#shell').hidden || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); go('home'); cap.text.focus(); }
});

/* ───────── 启动 ───────── */
(function init() {
  const h = location.hash.slice(1); if (TABS.includes(h)) S.tab = h;
  S.calSel = today();
  renderCapMeta();
  boot();
})();
