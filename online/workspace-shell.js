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
      <h2 class="pa-nav-title" id="nav-title-${id}">${label}</h2>
      <div class="pa-nav-items">${entries.map(destination).join('')}</div>
    </div>`;
  navigation.innerHTML = `
    <button type="button" data-workspace-view="home" aria-current="page">首页</button>
    ${group('content', '内容工作台', [
      ['data', '抓取看板'], ['generate', '内容生成'], ['preview', '批量预览'],
      ['distribution', '平台分发'], ['materials', '素材数据'], ['products', '我的产品']
    ])}
    ${group('skills', '技能中心', [
      ['skills', 'Skill 合集'], ['projects', '代码仓库'], ['apis', 'API 接口'], ['agents', 'Agent 合集']
    ])}
    ${group('system', '系统记录', [
      ['updates', '系统日志'], ['profile', '我的画像'], ['handoffs', '对话记录']
    ])}
    <small class="pa-nav-group">v2026.12.01.8</small>`;

  const entry = document.createElement('div');
  entry.id = 'personal-assistant-entry';
  entry.innerHTML = `
    <div class="pa-intro">
      <h1>个人助理</h1>
      <p>记录一件事，或从左侧继续制作与分发。</p>
    </div>
`;

  const frame = document.createElement('iframe');
  frame.id = 'content-workspace-frame';
  frame.allow = 'clipboard-write '+new URL(document.currentScript.src).origin;
  frame.title = '个人助理工作台';
  frame.hidden = true;
  const origin = new URL(document.currentScript.src).origin;

  const personalTools = document.createElement('details');
  personalTools.id = 'pa-personal-tools';
  personalTools.hidden = false;
  const toolsLabel = document.createElement('summary');
  toolsLabel.textContent = '生活工具';
  personalTools.append(toolsLabel);
  const workspaceNotes=document.createElement('button');
  workspaceNotes.type='button';workspaceNotes.textContent='工作台笔记（独立保存）';
  workspaceNotes.onclick=()=>select('workspace-notes'); personalTools.append(workspaceNotes);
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
      original.click();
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
    #content-workspace-frame {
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
      #content-workspace-frame { left: 0; width: 100%; height: calc(100dvh - 60px); }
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
      #shell.pa-home #personal-assistant-entry {
        position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
        overflow: hidden; clip-path: inset(50%); border: 0;
      }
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
  const sidebarStyle = document.createElement('link');
  sidebarStyle.rel = 'stylesheet';
  sidebarStyle.href = new URL('/ip/sidebar.css', origin).href;
  document.head.append(style, sidebarStyle);
  oldHome.before(entry, personalTools);
  oldNav.before(navigation);
  shell.append(frame);

  let pendingView;
  let personalView = false;
  shell.classList.add('pa-home');
  const highlight = view => {
    navigation.querySelectorAll('button').forEach(button => {
      if (button.dataset.workspaceView === view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  };
  const showOriginal = view => {
    frame.hidden = true;
    document.body.classList.remove('workspace-content');
    shell.classList.toggle('pa-home', view === 'home');
    entry.hidden = view !== 'home';
    personalTools.hidden = false;
    highlight(view === 'notes' ? 'home' : view);
  };
  const select = view => {
    if (view === 'home' || view === 'notes') {
      personalView = false;
      personalTools.open = false;
      oldNav.querySelector('[data-tab="home"]')?.click();
      showOriginal('home');
      if(view === 'notes'){document.getElementById('capText')?.focus();}else window.scrollTo(0,0);
      return;
    }
    highlight(view==='workspace-notes'?'home':view);
    if(view==='workspace-notes')view='notes';
    pendingView = view;
    shell.classList.remove('pa-home');
    document.body.classList.add('workspace-content');
    frame.hidden = false;
    if (!frame.hasAttribute('src')) {
      const url = new URL('/ip/index.html', origin);
      url.search = new URLSearchParams({view, embed: '1', shell: '1'});
      frame.src = url.href;
    } else {
      frame.contentWindow?.postMessage({type: 'workspace:navigate', view}, origin);
    }
  };
  const handleClick = event => {
    const view = event.target.closest('button[data-workspace-view]')?.dataset.workspaceView;
    if (!view) return;
    select(view);
    if (event.currentTarget === entry) {
      navigation.querySelector('[aria-current="page"]')?.focus({preventScroll: true});
    }
  };
  navigation.addEventListener('click', handleClick);
  entry.addEventListener('click', handleClick);
  frame.addEventListener('load', () => {
    if (pendingView) frame.contentWindow?.postMessage({type: 'workspace:navigate', view: pendingView}, origin);
  });
  document.addEventListener('tabshow', event => {
    if (typeof event.detail !== 'string') return;
    showOriginal(event.detail === 'home' && !personalView ? 'home' : 'notes');
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented && event.key.toLowerCase() === 'n' && !entry.hidden && shell.classList.contains('pa-home')) {
      select('notes');
      document.getElementById('capText')?.focus();
    }
  });
  document.addEventListener('tabshow', event => {
    if (event.detail !== 'home') return;
    requestAnimationFrame(() => {
      if (entry.hidden || document.body.classList.contains('workspace-content')) return;
      if (document.activeElement?.id === 'capText') document.activeElement.blur();
      window.scrollTo(0, 0);
    });
  }, {once: true});
})();
