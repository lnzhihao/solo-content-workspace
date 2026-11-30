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

  const views = [
    ['distribution', '内容分发'],
    ['data', '抓取看板'],
    ['generate', '内容生成'],
    ['notes', '随手记录'],
    ['projects', '代码仓库'],
    ['handoffs', 'Coders 交接记录'],
  ];
  const navigation = document.createElement('div');
  navigation.id = 'content-workspace-tabs';
  navigation.setAttribute('role', 'navigation');
  navigation.setAttribute('aria-label', '个人助理');
  navigation.innerHTML = `
    <button type="button" data-workspace-view="home" aria-current="page">首页</button>
    ${views.map(([view, title]) => `<button type="button" data-workspace-view="${view}">${title}</button>`).join('')}`;

  const entry = document.createElement('div');
  entry.id = 'personal-assistant-entry';
  entry.innerHTML = `
    <div class="pa-intro">
      <h1>个人助理</h1>
      <p>从选题、创作到发布，也把日常随手记下来。</p>
    </div>
    <div class="pa-action-card">
      <h2>内容工作台</h2>
      <button type="button" class="pa-primary" data-workspace-view="distribution">进入工作台 <span aria-hidden="true">→</span></button>
      <button type="button" class="pa-secondary" data-workspace-view="notes">打开随手记录</button>
    </div>`;

  const frame = document.createElement('iframe');
  frame.id = 'content-workspace-frame';
  frame.title = '个人助理工作台';
  frame.hidden = true;
  const origin = new URL(document.currentScript.src).origin;

  const style = document.createElement('style');
  style.textContent = `
    #shell { --pa-nav-height: 64px; --pa-accent: #176334; }
    #shell > main { padding-top: calc(var(--pa-nav-height) + 28px); }
    #content-workspace-tabs {
      position: fixed; z-index: 15; top: 0; left: var(--sidew, 236px); right: 0;
      height: var(--pa-nav-height); display: flex; align-items: stretch; gap: 24px;
      padding: 0 30px; overflow-x: auto; background: #fff; border-bottom: 1px solid #e8ebe8;
      scrollbar-width: thin;
    }
    #content-workspace-tabs button {
      position: relative; flex: none; font-size: 14px; white-space: nowrap;
      padding: 0; border: 0; background: transparent; color: #4e5d53; cursor: pointer;
    }
    #content-workspace-tabs button:hover, #content-workspace-tabs button[aria-current] {
      color: var(--pa-accent);
    }
    #content-workspace-tabs button[aria-current] { font-weight: 700; }
    #content-workspace-tabs button[aria-current]::after {
      content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 2px;
      border-radius: 2px; background: var(--pa-accent);
    }
    #content-workspace-tabs button[data-workspace-view="projects"] { margin-left: auto; }
    #personal-assistant-entry {
      display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(240px, .75fr);
      align-items: center; gap: clamp(24px, 5vw, 68px);
      min-height: 330px; margin-bottom: 34px; padding: clamp(26px, 5vw, 66px);
      border: 1px solid #dcebe0; border-radius: 24px;
      background: radial-gradient(ellipse at 22% 100%, #d9eede 0, transparent 66%), #f5f9f6;
      color: #153823;
    }
    #personal-assistant-entry h1 {
      margin: 0; font-size: clamp(38px, 5vw, 64px); line-height: 1.16; font-weight: 800;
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
    #personal-assistant-entry button:focus-visible, #content-workspace-tabs button:focus-visible {
      outline: 2px solid var(--pa-accent); outline-offset: -2px;
    }
    #personal-assistant-entry .pa-primary:focus-visible { outline-color: #fff; outline-offset: -4px; }
    #content-workspace-frame {
      position: fixed; z-index: 14; top: var(--pa-nav-height); left: var(--sidew, 236px);
      right: 0; width: calc(100% - var(--sidew, 236px));
      height: calc(100dvh - var(--pa-nav-height)); border: 0; background: #fff;
    }
    body.workspace-content { overflow: hidden; }
    body.workspace-content #shell > main { visibility: hidden; }
    @media (max-width: 960px) {
      #personal-assistant-entry { grid-template-columns: minmax(0, 1fr); min-height: auto; }
    }
    @media (max-width: 760px) {
      #shell { --pa-nav-height: 52px; --pa-bottom-height: calc(60px + env(safe-area-inset-bottom)); }
      #shell > main { padding-top: calc(var(--pa-nav-height) + 14px); padding-bottom: calc(var(--pa-bottom-height) + 20px); }
      #content-workspace-tabs { left: 0; gap: 19px; padding: 0 16px; }
      #content-workspace-frame { left: 0; width: 100%; height: calc(100dvh - var(--pa-nav-height) - var(--pa-bottom-height)); }
      #shell > aside { height: var(--pa-bottom-height); padding: 4px 8px env(safe-area-inset-bottom); }
      #shell #nav { overflow-x: auto; align-items: center; gap: 4px; scrollbar-width: thin; }
      #shell #nav .ng { display: none; }
      #shell #nav button {
        flex: none; width: auto; height: 43px; padding: 3px 10px; gap: 3px;
        font-size: 11px; white-space: nowrap;
      }
      #personal-assistant-entry { margin-bottom: 24px; border-radius: 18px; }
    }
  `;
  document.head.append(style);
  oldHome.before(entry);
  shell.append(navigation, frame);

  let pendingView;
  const highlight = view => {
    navigation.querySelectorAll('button').forEach(button => {
      if (button.dataset.workspaceView === view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  };
  const showOriginal = view => {
    frame.hidden = true;
    document.body.classList.remove('workspace-content');
    entry.hidden = view !== 'home';
    highlight(view);
  };
  const select = view => {
    if (view === 'home' || view === 'notes') {
      oldNav.querySelector('[data-tab="home"]')?.click();
      showOriginal(view);
      window.scrollTo(0, 0);
      return;
    }
    highlight(view);
    pendingView = view;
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
    showOriginal(event.detail === 'home' ? 'home' : undefined);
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
