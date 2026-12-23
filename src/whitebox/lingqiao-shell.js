(() => {
  const base = '/api/lingqiao/v5/';
  const params = new URLSearchParams(location.search);
  const aliases = { consumption: 'usage', assets: 'benchmarks' };
  const routes = { usage: '接口消耗看板', review: '成片审片墙', workflow: '五步白盒工作流', benchmarks: '爆款素材榜',
    evolution: 'AI 编导进化库', phone: '手机操控' };
  const icons = { usage: 'chart', review: 'film', workflow: 'layers', benchmarks: 'sparkles', evolution: 'evolution', phone: 'phone' };
  const requested = params.get('tab') || (/^\/benchmarks/.test(location.pathname) ? 'benchmarks' : 'usage');
  const tab = Object.hasOwn(routes, aliases[requested] || requested) ? aliases[requested] || requested : 'usage';
  const links = { usage: '/', review: '/studio?tab=review', workflow: '/studio?tab=workflow', benchmarks: '/studio?tab=benchmarks',
    evolution: '/studio?tab=evolution', phone: '/studio?tab=phone' };
  const title = routes[tab];
  const main = document.querySelector('#lingqiao-content');
  const node = (tag, value, className) => {
    const el = document.createElement(tag);
    if (value != null) el.textContent = value;
    if (className) el.className = className;
    return el;
  };
  const anchor = (value, href, className) => Object.assign(node('a', value, className), { href });
  const api = (path, ownSession = false) => fetch(window.StudioWhitebox.scoped(base + path), {
    credentials: ownSession ? 'same-origin' : 'omit', cache: 'no-store',
  }).then(response => {
    if (!response.ok) throw new Error(response.status === 404 ? '找不到可公开浏览的记录' : '暂时无法读取数据');
    return response.json();
  });
  const fmt = value => new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value);
  const when = value => value ? new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Shanghai' }).format(new Date(value)) : '暂无时间记录';
  document.title = title + ' · 随手记 Studio';
  document.querySelector('#lingqiao-title').textContent = title;
  const sections = { usage: '制片与验收', benchmarks: '素材与进化', phone: '终端协作' };
  for (const [key, iconName] of Object.entries(icons)) {
    if (sections[key]) document.querySelector('.lq-nav').append(node('p', sections[key], 'lq-nav-group'));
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
  function reviewActions(project, limit = 15) {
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
        const time = Object.assign(node('input'), { type: 'number', min: '0', max: String(limit), step: '0.01', required: action === 'note', placeholder: '秒，例如 2.25' });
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
    const trend = node('details', null, 'lq-stage lq-usage-trend');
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
          const breakdown = node('details', null, 'lq-provider-list');
          breakdown.append(node('summary', '供应商、模型与配额'));
          for (const resource of stats.resources || []) {
            if (resource.group !== group.id) continue;
            const item = node('section', null, 'lq-provider');
            item.append(node('strong', resource.name), node('p', resource.models.join(' · ') || '模型待核验', 'lq-muted'));
            const balance = resource.balance == null ? '余额缺失' : '余额 ' + fmt(resource.balance) + ' ' + (resource.unit || '');
            const usage = resource.metric?.value == null ? '调用量缺失' : fmt(resource.metric.value) + ' ' + resource.metric.unit;
            const sessions = resource.sessions == null ? '' : ' · ' + fmt(resource.sessions) + ' 次会话';
            item.append(node('small', usage + sessions + ' · ' + balance));
            if (resource.balanceAt) item.append(node('small', '余额观测 ' + when(resource.balanceAt), 'lq-muted'));
            for (const entry of resource.quota || []) item.append(node('small', entry.period + ' · ' +
              (entry.remainingPercent == null ? '配额缺失' : '剩余 ' + fmt(entry.remainingPercent) + '% · ' + when(entry.observedAt)), 'lq-muted'));
            breakdown.append(item);
          }
          card.append(breakdown);
          return card;
        }));
        const fields = [['date', '日期'], ['agTokens', 'Antigravity Token'], ['codexTokens', 'Codex Token'],
          ['flowCredits', 'Flow 积分'], ['audioCashCny', '音频 API'], ['dataCashCny', '数据接口'], ['apiCashCny', 'API 合计']];
        const table = node('table');
        const heading = node('tr');
        heading.append(...fields.map(([, label]) => Object.assign(node('th', label), { scope: 'col' })));
        const tbody = node('tbody');
        for (const point of [...(stats.trend || [])].reverse()) {
          const row = node('tr');
          row.append(...fields.map(([key]) => node('td', key === 'date' ? point.date : point[key] == null ? '缺失' : fmt(point[key]))));
          tbody.append(row);
        }
        const thead = node('thead');
        thead.append(heading);
        table.append(thead, tbody);
        const clip = node('div', null, 'lq-trend-scroll');
        clip.append(table);
        const hasValues = (stats.trend || []).some(point => fields.slice(1).some(([key]) => point[key] != null));
        const hasUse = (stats.trend || []).some(point => fields.slice(1).some(([key]) => point[key] > 0));
        trend.replaceChildren(node('summary', '逐日用量'),
          hasUse ? clip : node('p', hasValues ? '所选时段无消耗' : '所选时段缺少观测', 'lq-muted'));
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
    main.replaceChildren(tools, kpis, groups, trend);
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
      if (result?.interactions) detail.before(reviewActions(id, result.archived ? result.durationSec ?? 15 : 15));
      return;
    }
    main.replaceChildren(node('p', '正在读取白盒项目', 'lq-muted'));
    const { projects: list, lines, counts, restoreArchiveWall } = await api('projects');
    const drafts = list.filter(project => project.whiteboxPlayback === 'draft');
    const verified = list.filter(project => project.whiteboxPlayback === 'verified');
    const useUnifiedWall = restoreArchiveWall && tab === 'review';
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
      const choices = useUnifiedWall ? [['all', '全部'], ['whitebox', '五步白盒'], ['pending', '待审'], ['approved', '已过审']]
        : [['all', '全部'], ['pending', '待审'], ['draft', '草稿']];
      for (const [value, label] of choices) {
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
      if (useUnifiedWall) {
        const visible = list.filter(matches).filter(row => shelfFilter === 'all' ||
          (shelfFilter === 'whitebox' ? row.whiteboxPlayback !== 'archive' : row.reviewStatus === shelfFilter));
        reviewGrid.replaceChildren(...groupProjectCards(visible, tab));
        empty.replaceChildren(node('strong', '暂无匹配成片'));
        empty.hidden = visible.length > 0;
        return;
      }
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
  const frameJobs = new WeakMap();
  const frameQueue = [];
  let activeFrames = 0;
  const frameObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      frameObserver.unobserve(entry.target);
      frameQueue.push(entry.target);
    }
    loadPosterFrames();
  }, { rootMargin: '160px 0px' });
  function loadPosterFrames() {
    while (activeFrames < 2 && frameQueue.length) {
      const figure = frameQueue.shift();
      if (!figure.isConnected) continue;
      activeFrames++;
      capturePosterFrame(figure, frameJobs.get(figure)).finally(() => {
        activeFrames--;
        loadPosterFrames();
      });
    }
  }
  function capturePosterFrame(figure, url) {
    return new Promise(resolve => {
      const video = node('video');
      video.muted = true;
      video.preload = 'auto';
      let done = false;
      const finish = image => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        video.removeAttribute('src');
        video.load();
        if (image && figure.isConnected) figure.prepend(image);
        figure.dataset.posterState = image ? 'frame' : 'unavailable';
        resolve();
      };
      const timer = setTimeout(() => finish(null), 9000);
      video.addEventListener('error', () => finish(null), { once: true });
      video.addEventListener('loadedmetadata', () => {
        video.currentTime = Math.min(Number.isFinite(video.duration) ? video.duration / 3 : .15, .25);
      }, { once: true });
      video.addEventListener('seeked', () => {
        if (!video.videoWidth || !video.videoHeight) return finish(null);
        try {
          const frame = node('canvas');
          frame.setAttribute('aria-hidden', 'true');
          const scale = Math.min(1, 400 / video.videoWidth);
          frame.width = Math.round(video.videoWidth * scale);
          frame.height = Math.round(video.videoHeight * scale);
          frame.getContext('2d').drawImage(video, 0, 0, frame.width, frame.height);
          finish(frame);
        } catch { finish(null); }
      }, { once: true });
      video.src = url;
    });
  }
  function projectPoster(project, featured) {
    const figure = node('div', null, 'ssj-poster-9x16 lq-draft-cover');
    const missing = node('span', project.whiteboxPlayback === 'archive' ? '暂无已登记画面' : '封面待补', 'lq-poster-fallback');
    figure.append(missing);
    const showFallback = () => {
      const source = project.posterVideoUrl;
      if (!source?.startsWith(base + 'media?')) {
        figure.dataset.posterState = 'missing';
        return;
      }
      missing.textContent = '封面暂不可用，可打开原片';
      figure.dataset.posterState = 'loading';
      frameJobs.set(figure, source);
      frameObserver.observe(figure);
    };
    if (!project.coverUrl?.startsWith(base + 'media?')) {
      showFallback();
      return figure;
    }
    const image = Object.assign(node('img'), {
      alt: '', decoding: 'async', loading: featured ? 'eager' : 'lazy', fetchPriority: featured ? 'high' : 'auto',
    });
    figure.dataset.posterState = 'loading';
    image.addEventListener('load', () => {
      if (image.naturalWidth < 16 || image.naturalHeight < 16) {
        image.remove();
        showFallback();
      } else figure.dataset.posterState = 'image';
    }, { once: true });
    image.addEventListener('error', () => {
      image.remove();
      showFallback();
    }, { once: true });
    image.src = project.coverUrl;
    figure.prepend(image);
    return figure;
  }
  function groupProjectCards(rows, target) {
    const groups = new Map();
    const ordered = [...rows].sort((a, b) => (b.workDate || '').localeCompare(a.workDate || '') ||
      (b.posterPriority || 0) - (a.posterPriority || 0));
    for (const row of ordered) {
      const date = row.workDate || '日期待核';
      if (!groups.has(date)) groups.set(date, []);
      groups.get(date).push(row);
    }
    return [...groups].map(([date, projects], index) => {
      const group = node('section', null, 'lq-date-group');
      group.append(node('h2', date), createProjectCards(projects, target, index === 0));
      return group;
    });
  }
  function createProjectCards(rows, target, firstGroup = true) {
    const grid = node('div', null, 'ssj-review-grid lq-draft-grid');
    for (const [index, project] of rows.entries()) {
      const card = anchor(null, window.StudioWhitebox.scoped(links[target] + '&project=' + encodeURIComponent(project.id)), 'ssj-review-card lq-draft-card');
      const figure = projectPoster(project, firstGroup && index < 3);
      if (project.whiteboxPlayback === 'verified') {
        figure.append(node('span', project.reviewStatus === 'approved' ? '已过审 · 白盒' : '待审成片', 'ssj-poster-pill'));
        if (project.durationSec != null) figure.append(node('small', project.durationSec.toFixed(3) + ' 秒', 'lq-poster-duration'));
      } else if (project.whiteboxPlayback === 'archive') {
        figure.append(node('span', '历史', 'ssj-poster-pill'));
        figure.append(node('small', project.archivePlayable ? '播放原片' : '原片源未登记', 'lq-poster-duration'));
      } else figure.append(node('span', '白盒草稿'), node('small', '待补成片'));
      card.append(figure, node('strong', project.title), node('small', project.businessLineLabel || '归属待核验', 'lq-muted'));
      grid.append(card);
    }
    return grid;
  }

  async function benchmarks() {
    const bar = node('form', null, 'ssj-toolbar lq-toolbar');
    const search = Object.assign(node('input', null, 'ssj-search'), { type: 'search', placeholder: '搜索爆款素材', ariaLabel: '搜索爆款素材' });
    const select = (label, choices) => {
      const field = node('select', null, 'lq-line-select');
      field.setAttribute('aria-label', label);
      field.replaceChildren(...choices.map(([value, text]) => Object.assign(node('option', text), { value })));
      return field;
    };
    const platform = select('素材平台', [['', '全部平台'], ['douyin', '抖音'], ['xiaohongshu', '小红书'], ['bilibili', '哔哩哔哩'], ['tiktok', 'TikTok']]);
    const sort = select('素材排序', [['likes', '按点赞'], ['collects', '按收藏'], ['recent', '最新']]);
    const recommended = Object.assign(node('input'), { type: 'checkbox' });
    const label = node('label', null, 'lq-bench-toggle');
    label.append(recommended, node('span', '仅推荐'));
    bar.append(search, platform, sort, label, Object.assign(button('搜索'), { type: 'submit' }));
    const summary = node('p', '正在读取爆款素材', 'lq-muted');
    summary.setAttribute('role', 'status');
    const grid = node('section', null, 'ssj-review-grid lq-benchmark-grid');
    const pagination = node('nav', null, 'lq-action-row');
    pagination.setAttribute('aria-label', '素材分页');
    let requestNo = 0;
    async function load(page) {
      const requestId = ++requestNo;
      const query = new URLSearchParams({ page: String(page), q: search.value.trim(), platform: platform.value, sort: sort.value,
        recommended: recommended.checked ? '1' : '' });
      try {
        const data = await api('benchmarks?' + query);
        if (requestId !== requestNo) return;
        summary.textContent = data.total == null ? '素材总数待核验' : '共 ' + fmt(data.total) + ' 条爆款素材';
        const platformColors = { 抖音: 'douyin', douyin: 'douyin', 小红书: 'xiaohongshu', xiaohongshu: 'xiaohongshu',
          哔哩哔哩: 'bilibili', bilibili: 'bilibili', TikTok: 'tiktok', tiktok: 'tiktok' };
        const cards = data.items.map(item => {
          const card = node('article', null, 'lq-bench-card');
          const info = node('div', null, 'lq-bench-info');
          const platformBadge = node('span', item.platform || '来源待核验', 'lq-bench-platform');
          platformBadge.dataset.platform = Object.hasOwn(platformColors, item.platform) ? platformColors[item.platform] : '';
          const footer = node('div', null, 'lq-bench-footer');
          footer.append(node('small', [item.author, item.likes == null ? null : '点赞 ' + fmt(item.likes),
            item.collects == null ? null : '收藏 ' + fmt(item.collects)].filter(Boolean).join(' · '), 'lq-muted'));
          if (item.url) footer.append(Object.assign(anchor('查看原帖', item.url, 'lq-bench-link'), { target: '_blank', rel: 'noopener noreferrer' }));
          info.append(platformBadge, node('strong', item.title || '标题缺失'), footer);
          card.append(info);
          if (item.cover) {
            const image = Object.assign(node('img', null, 'lq-bench-image'), {
              alt: '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer',
            });
            image.addEventListener('load', () => {
              if (image.naturalWidth < 16 || image.naturalHeight < 16) {
                image.remove();
                return;
              }
              image.classList.add('is-ready');
              card.prepend(image);
            }, { once: true });
            image.addEventListener('error', () => image.remove(), { once: true });
            image.src = item.cover;
            // Attach the pending image so browser lazy loading can observe its viewport.
            card.append(image);
          }
          return card;
        });
        grid.replaceChildren(...(cards.length ? cards : [node('p', '暂无匹配素材', 'lq-muted')]));
        const prev = button('上一页'), next = button('下一页');
        prev.disabled = page <= 1;
        next.disabled = !data.totalPages || page >= data.totalPages;
        prev.addEventListener('click', () => load(page - 1));
        next.addEventListener('click', () => load(page + 1));
        pagination.replaceChildren(prev, node('span', page + ' / ' + (data.totalPages || 1)), next);
      } catch (error) {
        if (requestId === requestNo) { summary.textContent = '素材暂不可用 · ' + error.message; grid.replaceChildren(); pagination.replaceChildren(); }
      }
    }
    bar.addEventListener('submit', event => { event.preventDefault(); load(1); });
    for (const input of [platform, sort, recommended]) input.addEventListener('change', () => load(1));
    main.replaceChildren(bar, summary, grid, pagination);
    await load(1);
  }

  async function evolution() {
    const data = await api('evolution', true);
    const grid = node('div', null, 'ssj-kpi-row');
    for (const group of data.batches) {
      const card = node('section', null, 'ssj-kpi-card');
      card.append(node('h2', group.batch), node('strong', group.completed + ' / ' + group.total),
        node('small', '成片 / 样本 · ' + group.reviewed + ' 份终审 · ' + (group.average == null ? '暂无均分' : fmt(group.average) + ' 分'), 'lq-muted'));
      grid.append(card);
    }
    const ruleShelf = node('section', null, 'lq-stage');
    ruleShelf.append(node('h2', '制片规则'), node('p', data.activeRules + ' / ' + data.ruleCount + ' 条生效'));
    const status = node('p', null, 'lq-muted');
    status.setAttribute('role', 'status');
    const writeRule = async (id, method, input) => {
      const response = await fetch('/api/studio-v2/rules' + (id ? '/' + encodeURIComponent(id) : ''), {
        method, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error('规则未保存，当前会话需具备规则管理权限。');
      await evolution();
    };
    const rules = node('ul');
    for (const row of data.rules) {
      const rule = node('li');
      rule.append(node('strong', row.title || row.id), node('small', row.enabled ? '生效' : '停用', 'lq-muted'));
      if (row.rule || row.description || row.summary) rule.append(node('p', row.rule || row.description || row.summary));
      if (data.manageRules && row.id) {
        const toggle = button(row.enabled ? '停用' : '启用');
        toggle.addEventListener('click', async () => {
          toggle.disabled = true;
          try { await writeRule(row.id, 'PATCH', { enabled: !row.enabled }); }
          catch (error) { status.textContent = error.message; toggle.disabled = false; }
        });
        rule.append(toggle);
      }
      rules.append(rule);
    }
    if (rules.childElementCount) ruleShelf.append(rules);
    else ruleShelf.append(node('p', '规则正文按原有工作台授权展示。', 'lq-muted'));
    if (data.manageRules) {
      const form = node('form', null, 'lq-action-form');
      const title = Object.assign(node('input'), { placeholder: '规则标题', required: true, ariaLabel: '规则标题' });
      const text = Object.assign(noteBox('填写制片规则'), { required: true, ariaLabel: '制片规则正文' });
      form.append(title, text, Object.assign(button('新增规则'), { type: 'submit' }));
      form.addEventListener('submit', async event => {
        event.preventDefault();
        try { await writeRule('', 'POST', { title: title.value, rule: text.value, category: 'director', appliesTo: 'all' }); }
        catch (error) { status.textContent = error.message; }
      });
      ruleShelf.append(form);
    }
    ruleShelf.append(status);
    main.replaceChildren(grid, ruleShelf);
  }

  async function phone() {
    const [device, media] = await Promise.all([api('devices'), api('projects')]);
    const status = node('section', null, 'lq-stage');
    status.append(node('h2', '设备状态'),
      node('p', device.connected == null ? '当前缺少已授权设备桥接的在线回执。' :
        '在线 ' + fmt(device.connected) + ' 台 · Android ' + (device.android ?? '待核验') + ' · iPhone ' + (device.ios ?? '待核验')));
    if (device.observedAt) status.append(node('small', '最近观测 ' + when(device.observedAt), 'lq-muted'));
    const recent = media.projects.filter(row => row.whiteboxPlayback === 'verified' || row.archivePlayable).slice(0, 8);
    const cards = createProjectCards(recent, 'review');
    const handoff = node('section', null, 'lq-stage');
    handoff.append(node('h2', '手机审片'), anchor('打开成片审片墙', links.review, 'lq-primary'), cards);
    main.replaceChildren(status, handoff);
  }

  const load = { usage, benchmarks, evolution, phone }[tab] || projects;
  Promise.resolve(load()).catch(error => main.replaceChildren(node('p', error.message, 'lq-muted')));
})();
