/* The desktop popup is the only peer. Account credentials stay on this Mac. */
const MatrixConnection = (() => {
  const origin = 'http://127.0.0.1:4278';
  const pending = new Map();
  let popup = null, timer, started = 0;
  let phase = 'offline', message = '';

  function update(next, text = '') {
    phase = next;
    message = text;
    document.dispatchEvent(new Event('matrix-connection'));
  }

  function disconnect(text = '') {
    clearInterval(timer);
    if (popup && !popup.closed) popup.close();
    popup = null;
    for (const task of pending.values()) {
      clearTimeout(task.timeout);
      task.reject(new Error(text || '本机连接已关闭。'));
    }
    pending.clear();
    update('offline', text);
  }

  function connect() {
    if (popup && !popup.closed) { popup.focus(); return; }
    popup = window.open(origin + '/assistant-connect.html', '_blank', 'popup,width=560,height=530');
    if (!popup) { disconnect('浏览器拦截了连接窗口。请允许此网站打开弹窗，再点连接。'); return; }
    started = Date.now();
    update('waiting', '请在天体矩阵弹窗中允许本次连接。');
    const check = () => {
      if (popup.closed) { disconnect('连接窗口已关闭。'); return; }
      if (phase !== 'waiting') return;
      if (Date.now() - started > 90000) {
        disconnect('尚未连接，请在此 Mac 打开天体矩阵后重试。');
        return;
      }
      popup.postMessage({type:'assistant-matrix/hello'}, origin);
    };
    timer = setInterval(check, 500);
    check();
  }

  window.addEventListener('message', event => {
    if (event.origin !== origin || !popup || event.source !== popup) return;
    const data = event.data;
    if (data?.type === 'assistant-matrix/disconnected') {
      disconnect('本机连接已结束。');
    } else if (data?.type === 'assistant-matrix/connected' && phase === 'waiting') {
      update('online');
    } else if (data?.type === 'assistant-matrix/result' && phase === 'online') {
      const task = pending.get(data.id);
      if (!task) return;
      pending.delete(data.id);
      clearTimeout(task.timeout);
      if (data.ok === true) task.resolve(data.data);
      else task.reject(new Error(typeof data.error === 'string' ? data.error : '天体矩阵暂时无法完成操作。'));
    }
  });

  function request(action, fields = {}) {
    if (phase !== 'online' || !popup || popup.closed) return Promise.reject(new Error('请先连接本机天体矩阵。'));
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const timeout = setTimeout(() => {
        disconnect('本机连接超时。请重新连接并刷新，核对本机结果。');
      }, 20000);
      pending.set(id, {resolve,reject,timeout});
      popup.postMessage({...fields, type:'assistant-matrix/request', id, action}, origin);
    });
  }

  window.addEventListener('pagehide', () => disconnect());
  return {origin, connect, disconnect, request, get phase() { return phase; }, get message() { return message; }};
})();
