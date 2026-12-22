(() => {
  const shell = document.getElementById('shell');
  const main = shell?.querySelector('main');
  const oldNav = shell?.querySelector('#nav');
  const oldHome = main?.querySelector('#home');
  if (!main || !oldNav || !oldHome) return;

  const brand = '内容中台';
  document.title = brand;
  document.querySelectorAll('#shell .brand span, #login .brand span')
    .forEach(label => { label.textContent = brand; });

  const navigation = document.createElement('div');
  navigation.id = 'content-workspace-navigation';
  navigation.setAttribute('role', 'navigation');
  navigation.setAttribute('aria-label', '内容中台');
  const destination = ([view,title]) => `<button type="button" data-workspace-view="${view}">${title}</button>`;
  const group = (id, label, entries) => `
    <div class="pa-nav-section" role="group" aria-labelledby="nav-title-${id}">
      <h2 class="pa-nav-title" id="nav-title-${id}">${id === 'content' ? destination(['workbench',label]) : label}</h2>
      <div class="pa-nav-items">${entries.map(destination).join('')}</div>
    </div>`;
  const origin = document.currentScript.dataset?.workspaceOrigin || new URL(document.currentScript.src).origin;
  navigation.innerHTML = `<div class="pa-nav-links">
    ${group('dashboard', '数据看板', [
      ['data', '爆款素材榜'],
      ['consumption', '接口消耗看板'],
      ['processing-backlog', '待加工库'],
      ['script-factory', '剧本加工厂'],
      ['processing-center', '视频加工厂'],
      ['video-preview', '样片审核'],
      ['sample-review', '成片待发布'],
      ['publish-schedule', '排期发布'],
      ['materials', '手机操控']
    ])}
    ${group('skills', '技能中心', [
      ['skills', 'Skill 仓库'],
      ['projects', '代码仓库'],
      ['apis', 'API 接口']
    ])}
    ${group('system', '系统记录', [
      ['updates', '系统日志'],
      ['profile', '我的画像']
    ])}
    </div><div class="pa-nav-footer" style="display:grid;gap:4px;"><a class="pa-nav-console-link" href="https://app.suishouji.wang/" style="display:block;margin:8px 10px 4px;padding:8px 10px;border-radius:10px;background:#111111;color:#ffffff;font-size:12.5px;font-weight:600;text-decoration:none;text-align:center;white-space:nowrap;">视频生成引擎 · 控制台 ↗</a><a class="pa-nav-admin-link" href="https://admin.suishouji.wang/" style="display:block;margin:0 10px 4px;padding:6px 10px;border-radius:10px;border:1px solid #d4e3d8;background:#ffffff;color:#193226;font-size:12px;font-weight:600;text-decoration:none;text-align:center;white-space:nowrap;">运营后台 ↗</a><small class="pa-nav-group" style="display:block;padding:4px 12px 2px;">v2026.12.11.01</small></div>`;

  const entry = document.createElement('div');
  entry.id = 'personal-assistant-entry';
  entry.innerHTML = `<button type="button" class="workspace-back" aria-label="返回上一页">‹ 返回</button><h1>系统日志</h1><div class="schedule-tabs">
    <button type="button" data-workspace-view="updates">更新记录</button>
    <span aria-current="page">日期安排</span></div>`;
  const frame = document.createElement('iframe');
  frame.id = 'content-workspace-frame';
  frame.allow = 'autoplay ' + origin + '; fullscreen ' + origin + '; clipboard-write ' + origin + '; web-share ' + origin;
  frame.title = '内容中台工作台';
  frame.hidden = true;

  const personalTools = document.createElement('details');
  personalTools.id = 'pa-personal-tools';
  personalTools.hidden = false;
  const toolsLabel = document.createElement('summary');
  toolsLabel.textContent = '生活工具';
  personalTools.append(toolsLabel);
  const workspaceNotes=document.createElement('button');
  workspaceNotes.type='button';workspaceNotes.textContent='工作台笔记（独立保存）';
  workspaceNotes.onclick=()=>select('notes'); personalTools.append(workspaceNotes);
  const maintenance=document.createElement('a');
  maintenance.href='https://github.com/lnzhihao/solo-content-workspace/blob/codex/ip-workbench-prototype/docs/看板维护指南.md'; maintenance.target='_blank'; maintenance.rel='noopener noreferrer'; maintenance.textContent='看板维护指南 ↗';
  personalTools.append(maintenance);
  for (const original of oldNav.querySelectorAll('button[data-tab]')) {
    if (original.dataset.tab === 'home') continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = original.querySelector('span')?.textContent || original.textContent.trim();
    button.onclick = () => {
      personalTools.open = false;
      select(original.dataset.tab);
    };
    personalTools.append(button);
  }
  for (const [selector,label] of [['.exportBtn','导出备份'],['.importBtn','导入']]) {
    const original = shell.querySelector('.sidefoot '+selector);
    if (!original) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = () => original.click();
    personalTools.append(button);
  }

  const style = document.createElement('style');
  style.textContent = `
    #shell { --pa-accent: #155c30; }
    #shell > aside { background: #ffffff; border-right: 1px solid #e6eee9; }
    #shell > main { padding-top: 36px; }
    #shell #nav, #shell .sidefoot { display: none; }
    #personal-assistant-entry[hidden] { display: none; }
    #content-workspace-navigation { display: grid; gap: 5px; overflow-y: auto; }
    #content-workspace-navigation .pa-nav-group { padding: 15px 12px 3px; font-size: 12px; color: #59695e; }
    #content-workspace-navigation button {
      min-height: 48px; font-size: 18px; font-weight: 650; text-align: left;
      padding: 8px 12px; border: 0; border-radius: 12px;
      background: transparent; color: #35453b; cursor: pointer;
      transition: background .16s ease, color .16s ease;
    }
    #content-workspace-navigation button:hover { background: #f2f7f4; color: var(--pa-accent); }
    #content-workspace-navigation button[aria-current] { background: #e8f5ec; color: var(--pa-accent); box-shadow: none; }
    #pa-personal-tools { margin: 0 0 20px; color: #35453b; }
    #pa-personal-tools summary { cursor: pointer; font-weight: 650; width: max-content; }
    #pa-personal-tools button {
      padding: 5px 12px; margin: 6px 6px 0 0; border: 1px solid #d9e6db; border-radius: 8px; background: white; cursor: pointer;
    }
    #personal-assistant-entry { display:block; margin:0 0 16px; padding:10px 0 16px; border-bottom:1px solid #dae6dc; color:#153823; }
    #personal-assistant-entry h1 {
      margin: 0; font-size: clamp(22px, 2.6vw, 36px); line-height: 1.16; font-weight: 800;
    }
    #personal-assistant-entry p {
      margin: 15px 0 0; color: #405d4a; font-size: clamp(14px, 1.5vw, 18px); line-height: 1.7;
    }
    #personal-assistant-entry .pa-action-card {
      display: grid; gap: 12px; padding: clamp(18px, 2.4vw, 32px); border: 1px solid #e0eae3;
      border-radius: 18px; background: #fff; box-shadow: 0 10px 30px #22482e0d;
    }
    #personal-assistant-entry h2 { margin: 0 0 4px; font-size: 19px; font-weight: 700; }
    #personal-assistant-entry button {
      width: 100%; min-height: 44px; padding: 8px 14px; border-radius: 9px;
      border: 1px solid #ccdcd0; font-weight: 600; cursor: pointer;
    }
    #personal-assistant-entry .pa-primary {
      display: flex; justify-content: space-between; align-items: center;
      border-color: var(--pa-accent); background: var(--pa-accent); color: #fff;
    }
    #personal-assistant-entry .pa-primary:hover { background: #124f2a; }
    #personal-assistant-entry .pa-secondary { background: #fff; color: var(--pa-accent); }
    #personal-assistant-entry .pa-secondary:hover { background: #f2f8f4; }
    #personal-assistant-entry button:focus-visible, #content-workspace-navigation button:focus-visible, #pa-personal-tools summary:focus-visible {
      outline: 2px solid var(--pa-accent); outline-offset: -2px;
    }
    #personal-assistant-entry .pa-primary:focus-visible { outline-color: #fff; outline-offset: -4px; }
    :is(#content-workspace-frame,#workspace-connection) {
      position: fixed; z-index: 14; top: 0; left: var(--sidew, clamp(180px, 17vw, 220px));
      right: 0; width: calc(100% - var(--sidew, clamp(180px, 17vw, 220px)));
      height: 100dvh; border: 0; background: #fff;
    }
    body.workspace-content { overflow: hidden; }
    body.workspace-content #shell > main { visibility: hidden; }
    body.pa-portfolio-standalone #shell > aside { display: none !important; }
    body.pa-portfolio-standalone #content-workspace-frame {
      top: 0 !important; left: 0 !important; width: 100% !important; height: 100dvh !important;
    }
    .pa-nav-switch { display: flex; gap: 6px; margin-bottom: 8px; }
    .pa-nav-switch button {
      flex: 1; min-height: 32px !important; padding: 4px 8px !important;
      font-size: 12px !important; font-weight: 600 !important; text-align: center !important;
      border: 1px solid #d4e3d8 !important; border-radius: 8px !important;
      background: #f5faf6 !important; color: #1b5c34 !important; cursor: pointer;
    }
    .pa-nav-switch button:hover { background: #e5f3e9 !important; }
    #pa-portal-gate {
      position: fixed; inset: 0; z-index: 60; overflow-y: auto;
      display: grid; place-items: center; padding: clamp(20px, 4vw, 48px);
      background: linear-gradient(148deg, #f3f9f5 0%, #ffffff 55%, #eaf5ee 100%);
      color: #163623; font: 15px/1.6 ui-rounded, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
    }
    #pa-portal-gate[hidden] { display: none; }
    .pa-portal-wrap { width: min(920px, 100%); display: grid; gap: 28px; }
    .pa-portal-head { text-align: center; display: grid; gap: 8px; justify-items: center; }
    .pa-portal-logo {
      width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center;
      background: linear-gradient(135deg, #176334 0%, #37945a 100%); color: #fff;
      font-size: 24px; font-weight: 800; box-shadow: 0 10px 24px rgba(23, 99, 52, 0.22);
    }
    .pa-portal-head h1 { margin: 4px 0 0; font-size: clamp(24px, 3vw, 34px); line-height: 1.2; color: #12331f; }
    .pa-portal-head p { margin: 0; color: #546b5d; font-size: 15px; }
    .pa-portal-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
    .pa-portal-card {
      display: flex; flex-direction: column; gap: 14px; text-align: left;
      padding: clamp(22px, 2.8vw, 32px); border: 1px solid #e4ece7; border-radius: 24px;
      background: #fff; box-shadow: 0 4px 20px rgba(20, 62, 37, 0.05);
      cursor: pointer; transition: transform .16s ease, border-color .16s ease, box-shadow .16s ease;
    }
    .pa-portal-card:hover {
      transform: translateY(-3px); border-color: #2b8a51;
      box-shadow: 0 12px 32px rgba(20, 62, 37, 0.10);
    }
    .pa-portal-badge {
      width: fit-content; padding: 4px 11px; border-radius: 999px;
      background: #eaf5ee; color: #155c30; font-size: 12px; font-weight: 700;
    }
    .pa-portal-card[data-portal-enter="portfolio"] .pa-portal-badge {
      background: #e9f2f7; color: #1d5770;
    }
    .pa-portal-card h2 { margin: 0; font-size: clamp(20px, 2.2vw, 25px); color: #133521; }
    .pa-portal-card p { margin: 0; color: #4d6456; font-size: 14px; line-height: 1.7; }
    .pa-portal-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
    .pa-portal-chips span {
      padding: 3px 10px; border-radius: 999px; background: #f2f7f4; color: #395444; font-size: 12px; font-weight: 600;
    }
    .pa-portal-cta {
      margin-top: auto; padding-top: 8px; display: inline-flex; align-items: center; justify-content: center;
      min-height: 44px; border-radius: 999px; font-size: 15px; font-weight: 700;
      background: #1b6f3d; color: #fff; transition: background .16s ease;
    }
    .pa-portal-card[data-portal-enter="portfolio"] .pa-portal-cta { background: #1d5d73; }
    .pa-portal-foot { text-align: center; font-size: 12px; color: #6a7f72; }
    @media (max-width: 720px) { .pa-portal-grid { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 960px) {
      #personal-assistant-entry { grid-template-columns: minmax(0, 1fr); min-height: auto; }
    }
    @media (max-width: 760px) {
      #shell > main { padding-top: 18px; }
      #content-workspace-navigation { display: flex; overflow-x: auto; }
      #content-workspace-navigation .pa-nav-group { display: none; }
      #content-workspace-navigation button { flex: none; font-size: 14px; }
      :is(#content-workspace-frame,#workspace-connection) { left: 0; width: 100%; height: calc(100dvh - 60px); }
      #personal-assistant-entry { margin-bottom: 12px; }
    }
    @media (min-width: 901px) {
      #shell { --sidew: clamp(180px, 17vw, 220px); }
      #shell > aside { width: var(--sidew); padding: 22px 14px; }
      #content-workspace-navigation { gap: 8px; }
    }
    @media (min-width: 761px) {
      #shell.pa-home > main { padding-top: 24px; }
      #shell.pa-home #pa-personal-tools { float: right; margin: 0 0 8px 12px; }
      #shell.pa-home #pa-personal-tools[open] { float: none; margin: 0 0 12px; }
      #shell.pa-home #pa-personal-tools summary {
        margin-left: auto; padding: 7px 12px; border: 1px solid #dae6dc;
        border-radius: 8px; background: #fff; font-size: 14px;
      }
      #shell.pa-home #home .pagehd { margin-bottom: 14px; }
      #shell.pa-home #home .capture { clear: both; border-color: #cbded0; }
      #shell.pa-home #home #capText:focus-visible {
        outline: 2px solid var(--pa-accent); outline-offset: 2px; border-radius: 4px;
      }
      #shell.pa-home #home #homeStats .kpi { padding: 8px clamp(8px, 1.4vw, 20px); }
      #shell.pa-home #home #homeStats .kpi b { display: inline-block; font-size: 26px; }
      #shell.pa-home #home #homeStats .kpi small { display: inline; margin-left: 5px; }
      #shell.pa-home #home > .g-21 {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start;
      }
    }
  `;
  style.textContent += `
    #personal-assistant-entry { padding:0; margin:0 0 18px; border:0; }
    #personal-assistant-entry h1 { font-size:clamp(24px,2.4vw,32px); }
    .schedule-tabs { display:flex; gap:22px; margin-top:12px; border-bottom:1px solid #dce6df; }
    #personal-assistant-entry .schedule-tabs > * { width:auto; padding:9px 2px; min-height:38px; border:0; background:none; border-radius:0; font:inherit; }
    #personal-assistant-entry .schedule-tabs [aria-current] { border-bottom:3px solid #237342; color:#176334; font-weight:650; }
  `;
  document.head.append(style);
  if (!document.getElementById('workspace-sidebar-style')) {
    const sidebarStyle = document.createElement('link');
    sidebarStyle.rel = 'stylesheet';
    sidebarStyle.href = new URL('/ip/sidebar.css', origin).href;
    document.head.append(sidebarStyle);
  }
  oldHome.before(entry, personalTools);
  oldNav.before(navigation);
  shell.append(frame);

  const connection = document.createElement('section');
  connection.id = 'workspace-connection';
  connection.hidden = true;
  const status = document.createElement('p');
  status.setAttribute('role','status');
  const alternative = document.createElement('a');
  alternative.textContent = '打开备用工作台';
  const hint = document.createElement('p');
  hint.textContent = '备用入口使用单独的浏览器工作区。查看原有记录可重试当前连接。';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = '重试当前连接';
  connection.append(status,alternative,hint,retry);
  shell.append(connection);
  style.textContent += `
    #workspace-connection { padding:clamp(24px,5vw,64px); box-sizing:border-box; z-index:15; }
    #workspace-connection[hidden] {display:none}
    #workspace-connection p {max-width:38em; line-height:1.6}
    #workspace-connection a,#workspace-connection button {font:inherit; color:#176334}
    #workspace-connection button {padding:8px 14px; border:1px solid #c5d4ca; border-radius:8px; background:white; cursor:pointer}
    @media (max-width:900px) { #workspace-connection { top:54px; left:0; width:100%; height:calc(100dvh - 54px) } }
  `;
  let connected = false, timer, retried = false;
  function reconnect() {
    if (frame.hidden || connected) return;
    frame.src = frame.src;
    status.textContent = '正在重新连接工作台…';
    armRecovery();
  }
  function armRecovery() {
    if (timer || connected) return;
    timer = window.setTimeout(() => {
      timer = undefined;
      if (frame.hidden || connected) return;
      connection.hidden = false;
      alternative.href = 'https://work.suishouji.wang/'+location.hash;
      if (!retried) { retried = true; reconnect(); }
      else status.textContent = '当前工作区暂时连不上。';
    }, 6500);
  }
  retry.onclick = reconnect;
  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.origin !== origin || event.data?.type !== 'workspace:view-changed') return;
    connected = true;
    window.clearTimeout(timer);
    timer = undefined;
    connection.hidden = true;
  });

  const menuToggle = document.createElement('button');
  menuToggle.id = 'workspace-menu-toggle';
  menuToggle.type = 'button';
  menuToggle.setAttribute('aria-controls',navigation.id);
  menuToggle.setAttribute('aria-expanded','false');
  menuToggle.textContent = '导航';
  navigation.before(menuToggle);
  const narrowNav = matchMedia('(max-width: 900px)');
  function closeMenu() {
    shell.classList.remove('workspace-menu-open');
    menuToggle.setAttribute('aria-expanded','false');
  }
  function closeDrawers(except) {
    for (const d of navigation.querySelectorAll?.('.pa-rail-drawer[open]') || []) {
      if (d !== except) d.open = false;
    }
  }
  menuToggle.onclick = () => {
    const open = shell.classList.toggle('workspace-menu-open');
    menuToggle.setAttribute('aria-expanded',String(open));
    if (open) navigation.querySelector('[aria-current]')?.focus();
  };
  narrowNav.addEventListener('change',closeMenu);
  document.addEventListener('keydown',event => {
    if (event.key === 'Escape') {
      closeDrawers();
      if (shell.classList.contains('workspace-menu-open')) { closeMenu(); menuToggle.focus(); }
    }
  });
  document.addEventListener('pointerdown',event => {
    if (!menuToggle.parentElement?.contains?.(event.target)) closeMenu();
    if (!event.target.closest?.('.pa-rail-drawer')) closeDrawers();
  });
  for (const d of navigation.querySelectorAll?.('.pa-rail-drawer') || []) {
    d.addEventListener('toggle', () => { if (d.open) closeDrawers(d); });
  }
  window.addEventListener('blur',() => { closeMenu(); closeDrawers(); });


  function highlight(view) {
    const active = navigation.querySelector('[data-workspace-view="'+view+'"]');
    menuToggle.textContent = (active?.textContent || '爆款素材榜') + ' · 导航';
    for (const button of navigation.querySelectorAll('button')) {
      if (button.dataset.workspaceView === view) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
  }
  function showDate(tab = 'home') {


    frame.hidden = true;
    connection.hidden = true;
    main.inert = false;
    main.removeAttribute('aria-hidden');
    entry.hidden = false;
    personalTools.hidden = false;
    personalTools.open = false;
    document.body.classList.remove('workspace-content');
    shell.classList.add('pa-home');
    highlight('updates');
    const original = [...oldNav.querySelectorAll('[data-tab]')].find(button => button.dataset.tab === tab);
    original?.click();

    window.scrollTo(0,0);
  }
  function display(target) {

    highlight(target);
    personalTools.open = false;
    entry.hidden = true;
    personalTools.hidden = true;
    main.inert = true;
    main.setAttribute('aria-hidden','true');
    shell.classList.remove('pa-home');
    document.body.classList.add('workspace-content');
    document.body.classList.toggle('pa-portfolio-standalone', target === 'portfolio');
    frame.hidden = false;
    alternative.href = 'https://work.suishouji.wang/'+location.hash;
    armRecovery();
  }
  const portal = document.createElement('section');
  portal.id = 'pa-portal-gate';
  portal.setAttribute('aria-label', '选择入口');
  portal.innerHTML = `<div class="pa-portal-wrap">
    <div class="pa-portal-head">
      <div class="pa-portal-logo" aria-hidden="true">✳</div>
      <h1>林志豪 · 个人主页与助理平台</h1>
      <p>请选择要进入的模块：日常工作站或独立履历作品集</p>
    </div>
    <div class="pa-portal-grid">
      <button type="button" class="pa-portal-card" data-portal-enter="workspace">
        <span class="pa-portal-badge">日常办公 · AI 工具中枢</span>
        <h2>进入工作站</h2>
        <p>聚合爆款素材榜、待加工库（排期分流）、剧本加工厂（含 9/15 宫格分镜生成）、视频加工厂、样片审核、成片待发布与排期发布。</p>
        <div class="pa-portal-chips"><span>爆款素材榜</span><span>待加工库</span><span>剧本加工厂</span><span>视频加工厂</span><span>样片审核</span><span>成片待发布</span></div>
        <span class="pa-portal-cta">进入内容中台工作站 →</span>
      </button>
      <button type="button" class="pa-portal-card" data-portal-enter="portfolio">
        <span class="pa-portal-badge">独立全宽页 · 可直接分享</span>
        <h2>进入作品集</h2>
        <p>独立沉浸式个人主页（隐藏工作站侧栏），系统介绍林志豪的个人背景、核心能力、项目履历与代表作品集，支持对外展示与一键复制简介。</p>
        <div class="pa-portal-chips"><span>自我介绍</span><span>核心履历</span><span>代表作品</span><span>对外展示模式</span></div>
        <span class="pa-portal-cta">进入林志豪作品集 →</span>
      </button>
    </div>
    <div class="pa-portal-foot">v2026.12.11.01 · 直达作品集链接：work.suishouji.wang/#portfolio</div>
  </div>`;
  const initialHash = location.hash;
  portal.hidden = initialHash !== '#portal';
  document.body.append(portal);

  const views = new Set([...navigation.querySelectorAll('[data-workspace-view]')].map(b=>b.dataset.workspaceView));
  for (const v of ['data', 'processing-backlog', 'script-factory', 'processing-center', 'video-preview', 'sample-review', 'publish-schedule', 'materials', 'portfolio']) views.add(v);
  const dateViews = new Set([...oldNav.querySelectorAll('button[data-tab]')].map(b=>b.dataset.tab));
  const {open:select,back} = createWorkspaceNavigation({frame,origin,views,display,defaultView:'data',
    legacy:view=>view==='schedule'||dateViews.has(view),
    displayLegacy:view=>{ portal.hidden = true; document.body.classList.remove('pa-portfolio-standalone'); showDate(view==='schedule'?'home':view); }});
  entry.addEventListener('click',event=>{if(event.target.closest('.workspace-back'))back();});
  portal.addEventListener('click', event => {
    const choice = event.target.closest('[data-portal-enter]')?.dataset.portalEnter;
    if (!choice) return;
    portal.hidden = true;
    if (choice === 'portfolio') select('portfolio');
    else { document.body.classList.remove('pa-portfolio-standalone'); select('data'); }
  });
  navigation.querySelector('#pa-switch-portal')?.addEventListener('click', () => {
    closeMenu();
    document.body.classList.remove('pa-portfolio-standalone');
    portal.hidden = false;
  });
  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.origin !== origin || !event.data) return;
    if (event.data.type === 'workspace:open-portal') {
      document.body.classList.remove('pa-portfolio-standalone');
      portal.hidden = false;
    } else if (event.data.type === 'workspace:enter-workspace') {
      portal.hidden = true;
      document.body.classList.remove('pa-portfolio-standalone');
      select('data');
    }
  });
  window.addEventListener('hashchange', () => {
    if (location.hash === '#portal') {
      document.body.classList.remove('pa-portfolio-standalone');
      portal.hidden = false;
    } else if (location.hash) {
      portal.hidden = true;
    }
  });
  const handleClick = event => {
    const view = event.target.closest('[data-workspace-view]')?.dataset.workspaceView;
    if (view) {
      const returnFocus = narrowNav.matches && shell.classList.contains('workspace-menu-open');
      portal.hidden = true;
      closeMenu(); select(view === 'home' ? 'data' : view);
      if (returnFocus) menuToggle.focus();
    }
  };
  navigation.addEventListener('click',handleClick);
  entry.addEventListener('click',handleClick);

  const bootEl = document.getElementById('boot');
  const loginEl = document.getElementById('login');
  if (bootEl && shell) {
    window.setTimeout(() => {
      if (!bootEl.hidden && shell.hidden && (!loginEl || loginEl.hidden) && !bootEl.querySelector('.empty')) {
        bootEl.hidden = true;
        shell.hidden = false;
      }
    }, 2500);
  }
})();
