(() => {
  const shell = document.getElementById('shell');
  const main = shell?.querySelector('main');
  const oldNav = shell?.querySelector('#nav');
  const oldHome = main?.querySelector('#home');
  if (!main || !oldNav || !oldHome) return;

  const brand = '个人助理';
  document.title = brand;
  document.querySelectorAll('#shell .brand span, #login .brand span')
    .forEach(label => { label.textContent = brand; });

  const navigation = document.createElement('div');
  navigation.id = 'content-workspace-navigation';
  navigation.setAttribute('role', 'navigation');
  navigation.setAttribute('aria-label', '个人助理');
  const destination = ([view,title]) => `<button type="button" data-workspace-view="${view}">${title}</button>`;
  const group = (id, label, entries) => `
    <div class="pa-nav-section" role="group" aria-labelledby="nav-title-${id}">
      <h2 class="pa-nav-title" id="nav-title-${id}">${id === 'content' ? destination(['workbench',label]) : label}</h2>
      <div class="pa-nav-items">${entries.map(destination).join('')}</div>
    </div>`;
  const origin = document.currentScript.dataset?.workspaceOrigin || new URL(document.currentScript.src).origin;
  navigation.innerHTML = `<div class="pa-nav-links">
    <button type="button" data-workspace-view="home" aria-current="page">首页</button>
    ${group('content', '内容工作台', [
      ['data', '抓取看板'], ['generate', '内容生成'], ['preview', '批量预览'],
      ['distribution', '平台分发'], ['materials', '素材数据'], ['products', '我的产品']
    ])}
    ${group('skills', '技能中心', [
      ['skills', '技能与工作流'], ['projects', '代码仓库'], ['apis', 'API 接口']
    ])}
    ${group('system', '系统记录', [
      ['updates', '系统日志'], ['profile', '我的画像'], ['handoffs', '对话记录']
    ])}
    ${group('portfolio', '个人名片', [
      ['portfolio', '林志豪 · 作品集']
    ])}
    </div><div class="pa-nav-footer"><small class="pa-nav-group">v2026.12.05.1</small><a href="${origin}/connect" target="_blank" rel="noopener">连接 MCP ↗</a></div>`;

  const entry = document.createElement('div');
  entry.id = 'personal-assistant-entry';
  entry.innerHTML = `<button type="button" class="workspace-back" aria-label="返回上一页">‹ 返回</button><h1>系统日志</h1><div class="schedule-tabs">
    <button type="button" data-workspace-view="updates">更新记录</button>
    <span aria-current="page">日期安排</span></div>`;
  const frame = document.createElement('iframe');
  frame.id = 'content-workspace-frame';
  frame.allow = 'clipboard-write ' + origin + '; web-share ' + origin;
  frame.title = '个人助理工作台';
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
    #shell { --pa-accent: #176334; }
    #shell > main { padding-top: 36px; }
    #shell #nav, #shell .sidefoot { display: none; }
    #personal-assistant-entry[hidden] { display: none; }
    #content-workspace-navigation { display: grid; gap: 5px; overflow-y: auto; }
    #content-workspace-navigation .pa-nav-group { padding: 15px 12px 3px; font-size: 12px; color: #59695e; }
    #content-workspace-navigation button {
      min-height: 48px; font-size: 18px; font-weight: 650; text-align: left;
      padding: 8px 12px; border: 0; border-radius: 10px;
      background: transparent; color: #35453b; cursor: pointer;
    }
    #content-workspace-navigation button:hover, #content-workspace-navigation button[aria-current] { background: #edf6ef; color: var(--pa-accent); }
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
      position: fixed; z-index: 14; top: 0; left: var(--sidew, 236px);
      right: 0; width: calc(100% - var(--sidew, 236px));
      height: 100dvh; border: 0; background: #fff;
    }
    body.workspace-content { overflow: hidden; }
    body.workspace-content #shell > main { visibility: hidden; }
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
    @media (min-width: 761px) {
      #shell { --sidew: clamp(180px, 17vw, 220px); }
      #content-workspace-navigation { gap: 3px; }
      #content-workspace-navigation button {
        min-height: 38px; padding: 7px 12px; font-size: 15px; line-height: 1.45;
      }
      #content-workspace-navigation .pa-nav-group { padding-top: 12px; }
      #content-workspace-navigation button[aria-current] {
        box-shadow: inset 3px 0 var(--pa-accent);
      }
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
  menuToggle.onclick = () => {
    const open = shell.classList.toggle('workspace-menu-open');
    menuToggle.setAttribute('aria-expanded',String(open));
    if (open) navigation.querySelector('[aria-current]')?.focus();
  };
  narrowNav.addEventListener('change',closeMenu);
  document.addEventListener('keydown',event => {
    if (event.key === 'Escape' && shell.classList.contains('workspace-menu-open')) {
      closeMenu(); menuToggle.focus();
    }
  });
  document.addEventListener('pointerdown',event => {
    if (!menuToggle.parentElement.contains(event.target)) closeMenu();
  });
  window.addEventListener('blur',closeMenu);


  function highlight(view) {
    const active = navigation.querySelector('[data-workspace-view="'+view+'"]');
    menuToggle.textContent = (active?.textContent || '首页') + ' · 导航';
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

    highlight(target === 'overview' ? 'home' : target === 'notes' ? 'updates' : target);
    personalTools.open = false;
    entry.hidden = true;
    personalTools.hidden = true;
    main.inert = true;
    main.setAttribute('aria-hidden','true');
    shell.classList.remove('pa-home');
    document.body.classList.add('workspace-content');
    frame.hidden = false;
    alternative.href = 'https://work.suishouji.wang/'+location.hash;
    armRecovery();
  }
  const views = new Set([...navigation.querySelectorAll('[data-workspace-view]')].map(b=>b.dataset.workspaceView));
  views.delete('home'); views.add('overview'); views.add('notes');
  const dateViews = new Set([...oldNav.querySelectorAll('button[data-tab]')].map(b=>b.dataset.tab));
  const {open:select,back} = createWorkspaceNavigation({frame,origin,views,display,
    legacy:view=>view==='schedule'||dateViews.has(view),
    displayLegacy:view=>showDate(view==='schedule'?'home':view)});
  entry.addEventListener('click',event=>{if(event.target.closest('.workspace-back'))back();});
  const handleClick = event => {
    const view = event.target.closest('[data-workspace-view]')?.dataset.workspaceView;
    if (view) {
      const returnFocus = narrowNav.matches && shell.classList.contains('workspace-menu-open');
      closeMenu(); select(view === 'home' ? 'overview' : view);
      if (returnFocus) menuToggle.focus();
    }
  };
  navigation.addEventListener('click',handleClick);
  entry.addEventListener('click',handleClick);
})();
