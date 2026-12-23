(() => {
  const base = '/api/lingqiao/v5/';
  const params = new URLSearchParams(location.search);
  const aliases = { consumption: 'usage', evolution: 'workflow', assets: 'benchmarks' };
  const routes = { usage: '接口消耗看板', review: '成片审片墙', workflow: '五步白盒工作流', benchmarks: '爆款素材库', phone: '手机操控' };
  const icons = { usage: 'chart', review: 'film', workflow: 'layers', benchmarks: 'sparkles' };
  const requested = params.get('tab') || (/^\/benchmarks/.test(location.pathname) ? 'benchmarks' : 'usage');
  const tab = Object.hasOwn(routes, aliases[requested] || requested) ? aliases[requested] || requested : 'usage';
  const links = { usage: '/', review: '/studio?tab=review', workflow: '/studio?tab=workflow', benchmarks: '/studio?tab=assets', phone: '/studio?tab=phone' };
  const title = routes[tab];
  const main = document.querySelector('#lingqiao-content');
  const node = (tag, value, className) => {
    const el = document.createElement(tag);
    if (value != null) el.textContent = value;
    if (className) el.className = className;
    return el;
  };
  const anchor = (value, href, className) => Object.assign(node('a', value, className), { href });
  const api = path => fetch(window.StudioWhitebox.scoped(base + path), { credentials: 'omit', cache: 'no-store' }).then(response => {
    if (!response.ok) throw new Error(response.status === 404 ? '找不到可公开浏览的记录' : '暂时无法读取数据');
    return response.json();
  });
  const fmt = value => new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value);
  const when = value => value ? new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Shanghai' }).format(new Date(value)) : '暂无时间记录';
  document.title = title + ' · 随手记 Studio';
  document.querySelector('#lingqiao-title').textContent = title;
  for (const [key, iconName] of Object.entries(icons)) {
    const label = routes[key];
    const link = anchor(label, window.StudioWhitebox.scoped(links[key]), 'lq-nav-link');
    const icon = Object.assign(node('img', null, 'ssj-icon'), { src: '/_lingqiao/v5/' + iconName + '.svg', alt: '', width: 18, height: 18 });
    link.prepend(icon);
    if (tab === key) link.setAttribute('aria-current', 'page');
    document.querySelector('.lq-nav').append(link);
  }
  const button = (label, classes = 'ssj-btn') => Object.assign(node('button', label, classes), { type: 'button' });
  const noteBox = placeholder => Object.assign(node('textarea'), { placeholder, maxLength: 1000, rows: 3 });
  async function submit(project, values, requestId = crypto.randomUUID()) {
    const response = await fetch(window.StudioWhitebox.scoped(base + 'interactions'), { method: 'POST', credentials: 'omit',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: requestId, project, ...values }) });
    const payload = await response.json();
    if (!response.ok) {
      const notes = payload.missing?.slice(0, 3).map(line => line.label).filter(Boolean).join('；');
      throw new Error([payload.message || '保存失败，请稍后重试。', notes].filter(Boolean).join(' '));
    }
    return payload;
  }
  const savedKey = project => 'lq-v5-receipts:' + project;
  function saved(project) {
    try { return JSON.parse(sessionStorage.getItem(savedKey(project))) || []; } catch { return []; }
  }
  function remember(project, id) {
    try { sessionStorage.setItem(savedKey(project), JSON.stringify([...new Set([id, ...saved(project)])].slice(0, 16))); } catch { /* result remains visible */ }
  }
  function receiptRow(receipt) {
    const { action, payload, actor, createdAt } = receipt;
    const label = action === 'decision' ? (payload.decision === 'pass' ? '审片意见 · 通过' : '审片意见 · 打回')
      : action === 'note' ? '改片意见 · ' + fmt(payload.timeSec) + ' 秒' : '制作需求 · 待授权执行';
    const row = node('li');
    row.append(node('strong', label), node('small', actor + ' · ' + when(createdAt), 'lq-muted'));
    if (payload.text) row.append(node('p', payload.text));
    return row;
  }
  function reviewActions(project) {
    const area = node('section', null, 'lq-review-actions');
    area.append(node('h2', '审片与改片意见'));
    const actions = node('div', null, 'lq-action-row');
    const form = node('form', null, 'lq-action-form');
    form.hidden = true;
    const feedback = node('p', null, 'lq-operation-status');
    feedback.setAttribute('role', 'status');
    const receipts = node('ul', null, 'lq-receipts');
    const check = button('入墙预检');
    const controls = [['审片通过', 'decision', 'pass'], ['打回修改', 'decision', 'return'], ['添加时间码意见', 'note', null]];
    for (const [label, action, decision] of controls) {
      const toggle = button(label, decision === 'pass' ? 'ssj-btn is-dark' : 'ssj-btn');
      toggle.addEventListener('click', () => {
        const text = noteBox(action === 'decision' && decision === 'pass' ? '补充说明（可选）' : '填写具体修改意见');
        text.setAttribute('aria-label', '审片与改片意见');
        text.required = action === 'note' || decision === 'return';
        const time = Object.assign(node('input'), { type: 'number', min: '0', max: '15', step: '0.01', required: action === 'note', placeholder: '秒，例如 2.25' });
        time.setAttribute('aria-label', '时间码（秒）');
        const send = Object.assign(button('提交' + label, 'ssj-btn is-dark'), { type: 'submit' });
        const requestId = crypto.randomUUID();
        form.replaceChildren(...(action === 'note' ? [time] : []), text, send);
        form.hidden = false;
        feedback.textContent = '';
        (action === 'note' ? time : text).focus();
        form.onsubmit = async event => {
          event.preventDefault();
          send.disabled = true;
          try {
            const receipt = await submit(project, { action, text: text.value, ...(action === 'note' ? { timeSec: time.valueAsNumber } : { decision }) }, requestId);
            remember(project, receipt.id);
            receipts.prepend(receiptRow(receipt));
            feedback.textContent = '已保存为未具名记录，独立签字与项目状态保持原样。';
            form.hidden = true;
            toggle.focus();
          } catch (error) { feedback.textContent = error.message; }
          finally { send.disabled = false; }
        };
      });
      actions.append(toggle);
    }
    check.addEventListener('click', async () => {
      feedback.textContent = '正在核对入墙门禁';
      try { await submit(project, { action: 'publication-check' }); }
      catch (error) { feedback.textContent = error.message; }
    });
    actions.append(check);
    area.append(actions, form, feedback, receipts);
    Promise.allSettled(saved(project).map(id => api('interactions?' + new URLSearchParams({ id, project })))).then(rows => {
      for (const result of rows) if (result.status === 'fulfilled') receipts.append(receiptRow(result.value));
    });
    return area;
  }
  document.querySelector('#lq-refresh').addEventListener('click', () => location.reload());
  document.querySelector('#lq-intake').addEventListener('click', async () => {
    const drawer = document.querySelector('#lq-intake-drawer');
    const title = node('h2', '上传 / 合成');
    title.id = 'lq-intake-title';
    const close = button('关闭');
    close.addEventListener('click', () => drawer.close());
    const head = node('div', null, 'lq-crumb');
    head.append(title, close);
    const feedback = node('p', '正在读取可提交的草稿');
    feedback.setAttribute('role', 'status');
    drawer.replaceChildren(head, feedback);
    drawer.showModal();
    try {
      const listing = await api('projects');
      const eligible = listing.projects.filter(project => project.interactions);
      if (!eligible.length) { feedback.textContent = '当前业务线没有开放提交的草稿。'; return; }
      const project = node('select');
      project.setAttribute('aria-label', '制作项目');
      project.append(...eligible.map(item => Object.assign(node('option', item.title), { value: item.id })));
      if (eligible.some(item => item.id === params.get('project'))) project.value = params.get('project');
      const files = Object.assign(node('input'), { type: 'file', accept: 'video/*,image/*,audio/*', multiple: true });
      files.setAttribute('aria-label', '选择本地参考文件');
      files.hidden = true;
      const picker = button('选择本地参考文件');
      const selection = node('span', '未选择文件', 'lq-muted');
      picker.addEventListener('click', () => files.click());
      files.addEventListener('change', () => { selection.textContent = files.files.length ? '已选择 ' + files.files.length + ' 个文件' : '未选择文件'; });
      const text = noteBox('说明需要上传或合成的内容');
      text.required = true;
      text.setAttribute('aria-label', '制作需求');
      const send = Object.assign(button('提交制作需求', 'ssj-btn is-dark'), { type: 'submit' });
      const form = node('form', null, 'lq-action-form');
      const requestId = crypto.randomUUID();
      form.append(project, files, picker, selection, text, send);
      feedback.textContent = '执行器暂停。这里保存需求和文件名，文件保留在本机，待授权后执行。';
      drawer.insertBefore(form, feedback);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        send.disabled = true;
        try {
          const receipt = await submit(project.value, { action: 'intake', text: text.value, files: [...files.files].map(file => file.name) }, requestId);
          remember(project.value, receipt.id);
          feedback.textContent = '需求已保存 · 待授权执行。';
        } catch (error) { feedback.textContent = error.message; send.disabled = false; }
      });
    } catch (error) { feedback.textContent = error.message; }
  });
  function usage() {
    const tools = node('div', null, 'lq-toolbar');
    const periods = node('div', null, 'lq-segment');
    periods.setAttribute('aria-label', '用量统计时段');
    const date = node('p', null, 'lq-snapshot');
    date.setAttribute('role', 'status');
    const kpis = node('section', null, 'ssj-kpi-row');
    kpis.setAttribute('aria-label', '汇总指标');
    const groups = node('section', null, 'ssj-api-grid lq-usage-grid');
    let active = '3';
    let requestNo = 0;
    async function refresh(range) {
      active = range;
      const id = ++requestNo;
      periods.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.value === active)));
      date.textContent = '正在读取用量快照';
      try {
        const stats = await api('usage?range=' + range);
        if (id !== requestNo) return;
        date.replaceChildren(node('span', stats.stale ? '快照陈旧' : '快照有效', stats.stale ? 'lq-status is-stale' : 'lq-status'),
          node('span', when(stats.observedAt) + ' · 每 ' + stats.intervalHours + ' 小时采集'));
        kpis.replaceChildren(...stats.kpis.map(metric => {
          const card = node('article', null, 'ssj-kpi-card');
          card.append(node('span', metric.name, 'ssj-kpi-label'),
            node('strong', metric.value == null ? '数据缺失' : fmt(metric.value), metric.value == null ? 'ssj-kpi-sub' : 'ssj-kpi-val'));
          if (metric.value != null) card.append(node('small', metric.unit, 'ssj-kpi-sub'));
          return card;
        }));
        groups.replaceChildren(...stats.groups.map(group => {
          const card = node('article', null, 'ssj-api-card lq-group');
          card.dataset.groupId = group.id;
          card.append(node('h2', group.name));
          const rows = node('div', null, 'lq-usage-rows');
          if (group.metrics.every(metric => metric.value === 0)) rows.append(node('p', '所选时段无消耗', 'ssj-zero-summary'));
          else for (const metric of group.metrics) {
            const row = node('div', null, 'lq-metric');
            row.append(node('span', metric.name), node('strong', metric.value == null ? '数据缺失' : fmt(metric.value) + ' ' + metric.unit,
              metric.value == null ? 'ssj-missing-note' : null));
            rows.append(row);
          }
          card.append(rows);
          const series = group.metrics.find(metric => metric.daily?.some(value => value > 0))?.daily;
          if (series) {
            const bars = node('div', null, 'ssj-mini-bars');
            bars.setAttribute('aria-label', '最近七天用量');
            const peak = Math.max(...series);
            for (const value of series) {
              const bar = node('i', null, value === peak ? 'is-peak' : null);
              bar.style.height = value == null ? '0px' : Math.max(4, Math.round(value / peak * 35)) + 'px';
              if (value == null) bar.style.visibility = 'hidden';
              bars.append(bar);
            }
            card.append(bars);
          }
          return card;
        }));
      } catch (error) {
        if (id === requestNo) date.textContent = error.message;
      }
    }
    for (const [range, label] of [['3', '近 3 天'], ['7', '近 7 天'], ['90', '近 90 天'], ['all', '全部']]) {
      const button = Object.assign(node('button', label), { type: 'button', value: range });
      button.addEventListener('click', () => refresh(range));
      periods.append(button);
    }
    tools.append(periods, date);
    main.replaceChildren(tools, kpis, groups);
    refresh(active);
  }
  async function projects() {
    const id = params.get('project');
    if (id && ['review', 'workflow'].includes(tab)) {
      const crumb = node('div', null, 'lq-crumb');
      crumb.append(anchor(tab === 'review' ? '← 返回审片' : '← 返回工作流', window.StudioWhitebox.scoped(links[tab])),
        anchor(tab === 'review' ? '打开工作流' : '打开审片', window.StudioWhitebox.scoped((tab === 'review' ? links.workflow : links.review) + '&project=' + encodeURIComponent(id))));
      const detail = node('div');
      main.replaceChildren(crumb, detail);
      const result = await window.StudioWhitebox.mount(detail, id, '白盒项目', base + 'detail');
      if (result?.interactions) detail.before(reviewActions(id));
      return;
    }
    main.replaceChildren(node('p', '正在读取白盒项目', 'lq-muted'));
    const { projects: list, lines, counts } = await api('projects');
    const drafts = list.filter(project => project.whiteboxPlayback === 'draft');
    const verified = list.filter(project => project.whiteboxPlayback === 'verified');
    if (tab === 'benchmarks') {
      const grid = createProjectCards([...verified, ...drafts], 'workflow');
      main.replaceChildren(node('p', '已公开的项目对标拆解。', 'lq-muted'), grid);
      return;
    }
    const toolbar = node('div', null, 'ssj-toolbar lq-toolbar');
    const input = Object.assign(node('input', null, 'ssj-search'), { type: 'search', placeholder: '搜索项目', ariaLabel: '搜索项目' });
    const empty = node('section', null, 'ssj-empty-state lq-empty');
    const shelf = node('div', null, 'lq-archives');
    const grid = node('section', null, 'lq-drafts');
    const reviewGrid = node('section', null, 'lq-reviews');
    const countsLabel = node('p', '待审 ' + counts.verified + ' · 草稿 ' + counts.draft + ' · 归档 ' + counts.archive, 'lq-muted lq-counts');
    const line = node('select', null, 'lq-line-select');
    line.setAttribute('aria-label', '业务线');
    line.append(Object.assign(node('option', '全部业务线'), { value: '' }), ...lines.map(row =>
      Object.assign(node('option', row.label), { value: row.businessLine })));
    line.value = params.get('businessLine') || '';
    line.addEventListener('change', () => {
      const locationForTab = new URL(links[tab], location.origin);
      const selected = lines.find(row => row.businessLine === line.value);
      if (selected) {
        locationForTab.searchParams.set('businessLine', selected.businessLine);
        locationForTab.searchParams.set('product_code', selected.product_code);
      }
      location.assign(locationForTab);
    });
    const filters = node('div', null, 'ssj-seg lq-segment');
    let shelfFilter = 'all';
    if (tab === 'review') {
      for (const [value, label] of [['all', '全部'], ['pending', '待审'], ['draft', '草稿']]) {
        const filter = button(label);
        filter.value = value;
        filter.setAttribute('aria-pressed', String(shelfFilter === value));
        filter.addEventListener('click', () => {
          shelfFilter = value;
          filters.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item.value === value)));
          paint();
        });
        filters.append(filter);
      }
    }
    toolbar.append(input, line, filters);
    function paint() {
      const query = input.value.trim().toLocaleLowerCase();
      const matches = row => (row.title + ' ' + row.id).toLocaleLowerCase().includes(query);
      const cards = shelfFilter === 'pending' ? [] : drafts.filter(matches);
      const reviewCards = shelfFilter === 'draft' ? [] : verified.filter(matches);
      reviewGrid.replaceChildren(...(reviewCards.length ? [createProjectCards(reviewCards, tab)] : []));
      const wasOpen = grid.querySelector('details')?.open;
      const draftShelf = node('details', null, 'ssj-archive-details lq-draft-shelf');
      draftShelf.open = shelfFilter === 'draft' || (wasOpen ?? tab === 'workflow');
      draftShelf.append(node('summary', '待补白盒草稿（' + cards.length + ' 条）'), createProjectCards(cards, tab));
      grid.replaceChildren(...(cards.length ? [draftShelf] : []));
      window.StudioWhitebox.renderShelves(shelf, shelfFilter === 'all' ? list.filter(row => row.whiteboxPlayback === 'archive') : [], query, tab);
      empty.replaceChildren(node('strong', shelfFilter === 'draft' ? '暂无匹配草稿' : query ? '暂无匹配的待审成片' : '暂无待审成片'));
      if (!query && shelfFilter !== 'draft') empty.append(node('span', '验收通过的成片将在这里显示。'));
      empty.hidden = shelfFilter === 'draft' ? cards.length > 0 : reviewCards.length > 0;
    }
    main.replaceChildren(toolbar, countsLabel);
    if (tab === 'workflow') {
      const steps = node('div', null, 'lq-workflow-start');
      steps.innerHTML = window.StudioWhitebox.workflowOverview();
      main.append(steps);
    } else main.append(empty);
    main.append(reviewGrid, grid, shelf);
    input.addEventListener('input', paint);
    paint();
  }
  function createProjectCards(rows, target) {
    const grid = node('div', null, 'ssj-review-grid lq-draft-grid');
    for (const project of rows) {
      const card = anchor(null, window.StudioWhitebox.scoped(links[target] + '&project=' + encodeURIComponent(project.id)), 'ssj-review-card lq-draft-card');
      const figure = node('div', null, 'ssj-poster-9x16 lq-draft-cover');
      if (project.coverUrl) figure.append(Object.assign(node('img'), { src: project.coverUrl, alt: '', loading: 'lazy' }));
      if (project.whiteboxPlayback === 'verified') {
        figure.append(node('span', '待审成片', 'ssj-poster-pill'));
        if (project.durationSec != null) figure.append(node('small', project.durationSec.toFixed(3) + ' 秒', 'lq-poster-duration'));
      } else figure.append(node('span', '白盒草稿'), node('small', '待补成片'));
      card.append(figure, node('strong', project.title), node('small', project.businessLineLabel || '归属待核验', 'lq-muted'));
      grid.append(card);
    }
    return grid;
  }
  if (tab === 'usage') usage();
  else if (tab === 'phone') {
    main.replaceChildren(node('p', '播放与审阅可在手机完成。设备指令由已授权的操作端执行。', 'lq-muted'),
      anchor('在手机打开审片', links.review, 'lq-primary'));
  } else projects().catch(error => main.replaceChildren(node('p', error.message, 'lq-muted')));
})();
