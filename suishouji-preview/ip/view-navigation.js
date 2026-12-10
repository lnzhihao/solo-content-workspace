(() => {
  const tabs = {data:'data-data-tab', 'script-factory':'data-sf-tab', 'processing-center':'data-pc-tab', 'sample-review':'data-sr-tab', 'publish-schedule':'data-ps-tab', materials:'data-phone-tab', generate:'data-generate-tab', distribution:'data-distribution-tab',
    projects:'data-projects-tab', handoffs:'data-handoffs-tab', skills:'data-skill-pane', notes:'data-note-kind',
    portfolio:'data-portfolio-tab'};
  const nav = [...document.querySelectorAll('aside .nav[data-view]')];
  const pageTabs = view => {
    const root = document.getElementById(view);
    return root ? [...root.querySelectorAll('button[' + tabs[view] + ']')] : [];
  };
  const selected = button => button.matches('[aria-current="page"],[aria-pressed="true"],[aria-selected="true"]');
  const origin = new URLSearchParams(location.search).get('host') === 'assistant' && !['127.0.0.1','localhost'].includes(location.hostname)
    ? 'https://suishouji.wang' : location.origin;
  const catalogs = {skills:'skill'};
  let revision, previous, restoring = false;
  let returningToList = false;
  document.addEventListener('click', event => {
    if (event.target.closest('.skill-return')) returningToList = true;
  },true);
  const offsets = new Map();
  const back = document.querySelector('.workspace-back');
  window.addEventListener('scroll', () => {
    if (previous && !restoring) offsets.set(previous,scrollY);
  },{passive:true});
  back.onclick = () => {
    if (parent !== window) parent.postMessage({type:'workspace:back',revision},origin);
    else if (history.state?.workspacePrevious) history.back();
    else {
      const [view,tab] = JSON.parse(previous);
      open(tab ? view : 'data','');
    }
  };
  function report(restored = false) {
    const view = nav.find(b => b.classList.contains('active'))?.dataset.view;
    if (!view) return;
    const buttons = pageTabs(view), active = buttons.find(selected);
    let tab = active && active !== buttons[0] ? active.getAttribute(tabs[view]) : '';
    const catalog = catalogs[view];
    if (!tab && catalog && document.getElementById(catalog+'-library')?.classList.contains('reading-skill')) {
      const item = document.querySelector('#'+catalog+'-results [aria-pressed="true"]');
      if (item) tab = item.dataset.agent ? 'workflow-'+item.dataset.agent : 'item-'+item.dataset.skill;
    }
    if (!tab && catalog) tab = {agent:'workflows',skill:'skills-only'}[document.getElementById('catalog-kind')?.value] || '';
    const toList = returningToList;
    returningToList = false;
    const key = JSON.stringify([view,tab]);
    if (!restored && previous === key) return;
    const last = previous;
    previous = key;
    back.hidden = (['data', 'overview', 'portfolio'].includes(view) && !tab);
    if (parent !== window && revision !== undefined)
      parent.postMessage({type:'workspace:view-changed',view,tab,revision,restored,toList},origin);
    else if (parent === window) {
      if (toList && history.state?.workspacePrevious === key) {history.back();return;}
      const url = new URL(location.href);
      url.searchParams.set('view',view);
      url.searchParams.delete('dataTab');url.searchParams.delete('distributionTab');
      if (tab) url.searchParams.set('tab',tab); else url.searchParams.delete('tab');
      if (url.href !== location.href) history[restored || toList ? 'replaceState':'pushState'](restored ? history.state : {workspacePrevious:last},'',url);
    }
  }
  function open(view,tab,restoreScroll = false) {
    if (view === 'phone-control') {
      view = 'materials';
    }
    if (view === 'agents') {
      view = 'skills';
      tab = tab?.startsWith('item-') ? 'workflow-'+tab.slice(5) : 'workflows';
    }
    const dest = nav.find(button => button.dataset.view === view);
    if (!dest) return;
    restoring = true;
    if (!dest.classList.contains('active')) dest.click();
    const buttons = pageTabs(view);
    const active = buttons.find(button => button.getAttribute(tabs[view]) === tab) || buttons[0];
    if (active && !selected(active)) active.click();
    const catalog = catalogs[view];
    if (catalog) {
      const library = document.getElementById(catalog+'-library');
      if (library) {
        const workflow = tab?.startsWith('workflow-');
        const code = workflow ? tab.slice(9) : tab?.startsWith('item-') ? tab.slice(5) : '';
        const known = (workflow ? AssistantAgents : AssistantSkills).some(entry => entry.code === code);
        if (known) {
          const selector = '[data-'+(workflow ? 'agent' : 'skill')+'="'+CSS.escape(code)+'"]';
          if (!library.querySelector(selector)) document.getElementById('skill-reset')?.click();
          library.querySelector(selector)?.click();
        } else {
          library.classList.remove('reading-skill');
          const filter = document.getElementById('catalog-kind');
          const kind = tab === 'workflows' ? 'agent' : tab === 'skills-only' ? 'skill' : '';
          if (filter && kind !== filter.value) { filter.value = kind; filter.onchange?.(); }
        }
      }
    }
    report(true);
    if (restoreScroll) window.scrollTo(0, offsets.get(previous) || 0);
    restoring = false;
  }
  for (const view of Object.keys(tabs)) {
    const buttons = pageTabs(view);
    if (!buttons.length) continue;
    const bar = buttons[0].parentElement;
    bar.classList.add('workspace-tabs');
    if (bar.getAttribute('role') === 'tablist') continue;
    bar.addEventListener('keydown', event => {
      const index = buttons.indexOf(event.target);
      if (index < 0 || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length-1 :
        (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next].focus();
      buttons[next].click();
    });
  }
  const observer = new MutationObserver(() => report());
  for (const catalog of Object.values(catalogs)) {
    const libEl = document.getElementById(catalog+'-library');
    const resEl = document.getElementById(catalog+'-results');
    if (libEl) observer.observe(libEl,{attributes:true,attributeFilter:['class']});
    if (resEl) observer.observe(resEl,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-pressed']});
  }
  for (const button of nav) observer.observe(button,{attributes:true,attributeFilter:['class']});
  for (const view of Object.keys(tabs)) for (const button of pageTabs(view))
    observer.observe(button,{attributes:true,attributeFilter:['aria-current','aria-selected','aria-pressed']});
  window.addEventListener('message',event => {
    if (event.source !== parent || event.origin !== origin || event.data?.type !== 'workspace:navigate') return;
    revision = event.data.revision;
    open(event.data.view,event.data.tab,event.data.restoreScroll);
  });
  if (parent === window) {
    const restore = () => {
      const params = new URLSearchParams(location.search), view = params.get('view') || 'data';
      if (view === 'data' && params.get('dataTab') === 'scys') open('skills','research');
      else open(view,params.get('tab') ?? params.get(view + 'Tab') ?? '',true);
    };
    restore();
    window.addEventListener('popstate',restore);
  }
})();
