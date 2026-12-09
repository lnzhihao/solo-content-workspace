// Both site entrances keep one browser history entry per visible page or tab.
function createWorkspaceNavigation({frame, origin, views, display, legacy, displayLegacy, defaultView = 'overview'}) {
  let current = '', revision = 0, pending;
  const send = () => {
    if (pending) frame.contentWindow?.postMessage({type:'workspace:navigate', ...pending, revision}, origin);
  };
  const hashFor = (view,tab) => (view === defaultView ? '' : '#' + view) + (tab ? '/' + encodeURIComponent(tab) : '');
  const write = (hash,replace) => {
    if (location.hash !== hash) {
      const state = replace ? history.state : {...history.state, workspacePrevious:current};
      history[replace ? 'replaceState' : 'pushState'](state,'',location.pathname + location.search + hash);
    }
    current = hash;
  };
  function open(view,tab = '',replace = false,restoreScroll = false) {
    if (view === 'phone-control') {
      view = 'materials';
    }
    if (view === 'agents') {
      view = 'skills';
      tab = tab?.startsWith('item-') ? 'workflow-'+tab.slice(5) : 'workflows';
    }
    if (!views.has(view) && !legacy?.(view)) { view = defaultView; tab = ''; }
    write(hashFor(view,tab),replace);
    revision++;
    if (!views.has(view)) {
      pending = null;
      const state = history.state;
      displayLegacy(view);
      // The original calendar also writes its own fragment when a tab opens.
      history.replaceState(state,'',location.pathname + location.search + hashFor(view,''));
      current = hashFor(view,'');
      return;
    }
    pending = {view,tab,restoreScroll};
    display(view);
    if (!frame.hasAttribute('src')) {
      const url = new URL('/ip/index.html',origin);
      url.search = new URLSearchParams({view,embed:'1',shell:'1',host:'assistant'});
      frame.src = url.href;
    } else send();
  }
  function restore() {
    const [view,rawTab] = location.hash.slice(1).split('/');
    let tab = '';
    try { tab = decodeURIComponent(rawTab || ''); } catch {}
    open(view === 'home' || !view ? defaultView : view,tab,true,true);
  }
  function back() {
    if (typeof history.state?.workspacePrevious === 'string') { history.back(); return; }
    if (!pending) open('updates','',true);
    else if (pending.tab) open(pending.view,'',true);
    else open(views.has('workbench') && ['data','processing-backlog','script-factory','processing-center','topics','studio','generate','video-preview','preview','distribution','materials','products'].includes(pending.view) ? 'workbench' : defaultView,'',true);
  }
  frame.addEventListener('load',send);
  window.addEventListener('hashchange',restore);
  window.addEventListener('message',event => {
    const message = event.data;
    if (event.source !== frame.contentWindow || event.origin !== origin || !pending || !message) return;
    if (message.type === 'workspace:back' && message.revision === revision) {back();return;}
    if (message.type === 'workspace:open-schedule' && legacy?.('schedule')) {open('schedule'); return;}
    if (message.type !== 'workspace:view-changed' || message.revision !== revision || !views.has(message.view)) return;
    const tab = typeof message.tab === 'string' ? message.tab : '';
    const hash = hashFor(message.view,tab);
    if (message.toList && history.state?.workspacePrevious === hash) {history.back();return;}
    if (hash !== current) {
      pending = {view:message.view, tab};
      display(message.view);
      write(hash,Boolean(message.restored || message.toList));
    }
  });
  restore();
  return {open,back};
}
