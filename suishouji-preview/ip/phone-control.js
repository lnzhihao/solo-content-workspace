(() => {
  const root = document.getElementById('materials');
  if (!root) return;

  const BRIDGE_BASE = 'http://127.0.0.1:18765';
  const DEVICE_TYPE = '手机设备';
  const TASK_TYPE = '手机发布任务';

  // Preserve original 50-note table inside a collapsible section so existing handlers remain intact.
  const legacyPanel = root.querySelector(':scope > .panel');
  const legacyDetails = document.createElement('details');
  legacyDetails.id = 'phone-legacy-notes';
  legacyDetails.className = 'ph-legacy-notes';
  legacyDetails.innerHTML = '<summary>原有 50 篇图文留存库（折叠保留，仍可筛选交接）</summary>';
  if (legacyPanel) {
    legacyDetails.append(legacyPanel);
  }

  const shell = document.createElement('div');
  shell.className = 'ph-shell';
  root.prepend(shell, legacyDetails);

  let activeTab = 'devices';
  let bridgeHealth = null;
  let bridgeDevices = [];
  let bridgeError = '';
  let scanning = false;
  let mediaVideos = [];
  let mediaLoaded = false;

  const deviceDialog = document.createElement('dialog');
  deviceDialog.id = 'ph-device-dialog';
  deviceDialog.innerHTML = `
    <form id="ph-device-form">
      <div class="dialog-head">
        <h2 id="ph-device-title">登记手机设备</h2>
        <button type="button" class="close" id="ph-device-close" aria-label="关闭">×</button>
      </div>
      <label>设备别名<input id="ph-in-alias" required maxlength="60" placeholder="例如：主力机 01 / 小红书号 A"></label>
      <label>ADB 序列号 / IP:Port<input id="ph-in-serial" required maxlength="120" placeholder="例如：192.168.1.50:5555 或 USB serial"></label>
      <label>型号说明<input id="ph-in-model" maxlength="80" placeholder="例如：Xiaomi 14 / Pixel 8"></label>
      <label>主发平台<select id="ph-in-platform"><option>抖音</option><option>小红书</option><option>视频号</option><option>多平台</option></select></label>
      <label>绑定账号名称<input id="ph-in-account" maxlength="80" placeholder="例如：xisha出海日记"></label>
      <button type="submit" class="primary">保存设备</button>
    </form>
  `;
  document.body.append(deviceDialog);

  let editingDeviceId = '';

  function savedDevices() {
    return (globalThis.state?.resources || []).filter(r => r.type === DEVICE_TYPE);
  }

  function savedTasks() {
    return (globalThis.state?.resources || []).filter(r => r.type === TASK_TYPE);
  }

  function mergedDevices() {
    const saved = savedDevices();
    const bySerial = new Map(saved.map(d => [String(d.serial || d.purpose || '').trim(), d]));
    const list = [];
    const seen = new Set();

    for (const live of bridgeDevices) {
      const bound = bySerial.get(live.serial);
      seen.add(live.serial);
      list.push({
        id: bound?.id || '',
        serial: live.serial,
        alias: bound?.name || live.model || live.serial,
        model: bound?.model || live.model || '',
        platform: bound?.platform || '多平台',
        accountName: bound?.accountName || '未绑定账号',
        online: Boolean(live.online),
        adbState: live.state || 'device',
        resolution: live.resolution || '',
        battery: live.battery,
        bound: Boolean(bound)
      });
    }

    for (const s of saved) {
      const serial = String(s.serial || s.purpose || '').trim();
      if (!serial || seen.has(serial)) continue;
      list.push({
        id: s.id,
        serial,
        alias: s.name || serial,
        model: s.model || '',
        platform: s.platform || '多平台',
        accountName: s.accountName || '未绑定账号',
        online: false,
        adbState: 'offline',
        resolution: '',
        battery: null,
        bound: true
      });
    }
    return list;
  }

  async function refreshBridge() {
    const h = String(globalThis.location?.hostname || '');
    const allowLocal = h === 'localhost' || h === '127.0.0.1';
    if (!allowLocal) {
      try { localStorage.removeItem('pa-enable-local-accel'); } catch { /* ignore */ }
      scanning = false;
      bridgeHealth = null;
      bridgeDevices = [];
      bridgeError = '公网模式已禁用本机 127.0.0.1 探测，杜绝浏览器设备访问弹窗';
      render();
      return;
    }
    scanning = true;
    render();
    try {
      const [hRes, dRes] = await Promise.all([
        fetch(`${BRIDGE_BASE}/health`, { signal: AbortSignal.timeout(2500) }),
        fetch(`${BRIDGE_BASE}/api/devices`, { signal: AbortSignal.timeout(3500) })
      ]);
      bridgeHealth = hRes.ok ? await hRes.json() : null;
      const dData = dRes.ok ? await dRes.json() : { devices: [] };
      bridgeDevices = Array.isArray(dData.devices) ? dData.devices : [];
      bridgeError = '';
    } catch {
      bridgeHealth = null;
      bridgeDevices = [];
      bridgeError = '未检测到本机桥接（127.0.0.1:18765）';
    } finally {
      scanning = false;
      render();
    }
  }

  async function ensureMediaLoaded() {
    if (mediaLoaded) return;
    try {
      const res = await fetch('/api/media/videos', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.videos)) {
        mediaVideos = data.videos;
        mediaLoaded = true;
        render();
      }
    } catch {
      /* ignore */
    }
  }

  function openDeviceDialog(dev = null) {
    editingDeviceId = dev?.id || '';
    document.getElementById('ph-device-title').textContent = dev?.id ? '编辑手机设备' : '登记手机设备';
    document.getElementById('ph-in-alias').value = dev?.alias || '';
    document.getElementById('ph-in-serial').value = dev?.serial || '';
    document.getElementById('ph-in-model').value = dev?.model || '';
    document.getElementById('ph-in-platform').value = dev?.platform || '抖音';
    document.getElementById('ph-in-account').value = dev?.accountName === '未绑定账号' ? '' : (dev?.accountName || '');
    deviceDialog.showModal();
  }

  document.getElementById('ph-device-close').onclick = () => deviceDialog.close();
  document.getElementById('ph-device-form').onsubmit = e => {
    e.preventDefault();
    const alias = document.getElementById('ph-in-alias').value.trim();
    const serial = document.getElementById('ph-in-serial').value.trim();
    const model = document.getElementById('ph-in-model').value.trim();
    const platform = document.getElementById('ph-in-platform').value;
    const accountName = document.getElementById('ph-in-account').value.trim();
    if (!alias || !serial) return;

    const record = {
      type: DEVICE_TYPE,
      name: alias,
      serial,
      purpose: serial,
      model,
      platform,
      accountName,
      status: '已登记',
      updatedAt: new Date().toISOString()
    };
    const existing = state.resources.find(r => r.id === editingDeviceId)
      || state.resources.find(r => r.type === DEVICE_TYPE && (r.serial === serial || r.purpose === serial));
    if (existing) Object.assign(existing, record);
    else state.resources.push({ id: id(), ...record });
    save();
    deviceDialog.close();
    render();
    toast('手机设备已保存');
  };

  async function callBridge(path, payload) {
    const h = String(globalThis.location?.hostname || '');
    if (h !== 'localhost' && h !== '127.0.0.1') {
      throw new Error('公网模式已禁用本机 127.0.0.1 桥接请求（防浏览器弹窗）');
    }
    const res = await fetch(`${BRIDGE_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    });
    const data = await res.json();
    if (!res.ok || data.ok === false) throw new Error(data.error || '桥接调用失败');
    return data;
  }

  function buildPlatformCopy(video, platform) {
    if (!video) return '';
    if (platform === '小红书') {
      return [video.xhsTitle || video.title, video.xhsBody || '', video.xhsTags || ''].filter(Boolean).join('\n\n');
    }
    return [video.douyinTitle || video.title, video.douyinBody || '', video.douyinTags || ''].filter(Boolean).join('\n\n');
  }

  function renderDevicesTab() {
    const devices = mergedDevices();
    const onlineCount = devices.filter(d => d.online).length;
    const tools = bridgeHealth?.tools;

    return `
      <section class="ph-status-bar">
        <div class="ph-status-meta">
          <div class="ph-status-line">
            <span class="ph-dot ${bridgeHealth?.ok ? 'is-online' : ''}"></span>
            <span>${bridgeHealth?.ok ? `本机手机桥接已连接 · 在线 ${onlineCount} 台 / 已登记 ${devices.length} 台` : (bridgeError || '正在检测本机手机桥接…')}</span>
          </div>
          <div class="ph-chip-row">
            <span class="ph-chip ${tools?.adb?.available ? 'is-ok' : ''}">ADB：${esc(tools?.adb?.available ? tools.adb.version : '已预装 ~/.local/bin/adb（需启动桥接检测）')}</span>
            <span class="ph-chip ${tools?.scrcpy?.available ? 'is-ok' : ''}">scrcpy：${esc(tools?.scrcpy?.available ? tools.scrcpy.version : '已预装 ~/.local/bin/scrcpy')}</span>
            <span class="ph-chip ${tools?.mobileCli?.available ? 'is-ok' : ''}">操控 CLI：${esc(tools?.mobileCli?.available ? tools.mobileCli.name : 'scrcpy + ADB 直控')}</span>
          </div>
        </div>
        <div class="ph-actions">
          <button type="button" class="secondary" id="ph-scan-btn">${scanning ? '扫描中…' : '刷新扫描'}</button>
          <button type="button" class="secondary" id="ph-mirror-grid-btn">一键多机平铺投屏</button>
          <button type="button" class="primary" id="ph-add-device-btn">＋ 登记手机</button>
        </div>
      </section>

      <div class="ph-grid">
        ${devices.length ? devices.map(d => `
          <article class="ph-card">
            <div class="ph-card-head">
              <div>
                <h3 class="ph-card-title">${esc(d.alias)}</h3>
                <small>${esc(d.platform)} · ${esc(d.accountName)}</small>
              </div>
              <span class="ph-badge ${d.online ? 'is-online' : ''}">${d.online ? '在线 ADB' : '离线 / 待连 USB'}</span>
            </div>
            <div class="ph-meta">
              <span>序列号：<code>${esc(d.serial)}</code></span>
              <span>机型：${esc(d.model || '未填')}${d.resolution ? ` · ${esc(d.resolution)}` : ''}${Number.isFinite(d.battery) ? ` · 电量 ${d.battery}%` : ''}</span>
            </div>
            <div class="ph-actions">
              <button type="button" class="primary" data-ph-mirror="${esc(d.serial)}" ${d.online ? '' : 'disabled'}>桌面投屏</button>
              <button type="button" class="secondary" data-ph-open-app="${esc(d.serial)}:douyin" ${d.online ? '' : 'disabled'}>开抖音</button>
              <button type="button" class="secondary" data-ph-open-app="${esc(d.serial)}:xhs" ${d.online ? '' : 'disabled'}>开小红书</button>
              <button type="button" class="secondary" data-ph-edit-dev="${esc(d.serial)}">${d.bound ? '编辑' : '绑定'}</button>
              ${d.id ? `<button type="button" class="secondary" data-ph-del-dev="${esc(d.id)}">移除</button>` : ''}
            </div>
          </article>
        `).join('') : '<div class="empty">暂无已连接的手机或已登记设备。<small>用 USB 或无线 ADB 连接手机后点击「刷新扫描」，或点「登记手机」提前录入设备与账号映射。</small></div>'}
      </div>
    `;
  }

  function renderQueueTab() {
    const devices = mergedDevices();
    const tasks = savedTasks().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    const firstVideo = mediaVideos[0];

    return `
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>多机内容推送与发布队列</h2>
            <p>直连「1.4 内容预览」成片库（${mediaVideos.length} 条），推片到指定手机相册并自动复制对应平台文案（小红书严格去品牌）。</p>
          </div>
          <button type="button" class="secondary" id="ph-reload-media">刷新成片库</button>
        </div>
        <form id="ph-task-form">
          <div class="ph-form-grid">
            <label>选择成片
              <select id="ph-task-video" required>
                ${mediaVideos.length
                  ? mediaVideos.map(v => `<option value="${esc(v.id)}">${esc(v.workDate || '')} · ${esc(v.title)}</option>`).join('')
                  : '<option value="">正在加载内容预览成片…</option>'}
              </select>
            </label>
            <label>目标手机
              <select id="ph-task-device" required>
                ${devices.length
                  ? devices.map(d => `<option value="${esc(d.serial)}">${esc(d.alias)} (${esc(d.platform)} · ${d.online ? '在线' : '离线'})</option>`).join('')
                  : '<option value="manual">本机手动传片（未连 ADB）</option>'}
              </select>
            </label>
            <label>发布平台
              <select id="ph-task-platform"><option>抖音</option><option>小红书</option><option>视频号</option></select>
            </label>
          </div>
          <label>平台文案预览（推送时自动复制）
            <textarea id="ph-task-copy" class="ph-copy-preview" rows="4">${esc(buildPlatformCopy(firstVideo, '抖音'))}</textarea>
          </label>
          <div class="ph-actions">
            <button type="submit" class="primary">＋ 加入多机发布队列</button>
          </div>
        </form>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div><h2>待发与回执记录（${tasks.length}）</h2></div>
        </div>
        <div class="list">
          ${tasks.length ? tasks.map(t => `
            <article class="row">
              <div>
                <div class="row-title">${esc(t.name)} <span class="ph-badge ${t.status === '已发布' ? 'is-published' : t.status === '失败' ? 'is-failed' : ''}">${esc(t.status || '待推送')}</span></div>
                <small>${esc(t.platform || '抖音')} · 手机 ${esc(t.deviceName || t.serial || '未指定')} · 源文件 ${esc(t.sourcePath || '仅云端链接')}</small>
              </div>
              <div class="ph-actions">
                <button type="button" class="primary" data-ph-push-task="${esc(t.id)}">推片并复制文案</button>
                <button type="button" class="secondary" data-ph-copy-task="${esc(t.id)}">复制文案</button>
                <button type="button" class="secondary" data-ph-mark-task="${esc(t.id)}:已发布">已发布</button>
                <button type="button" class="secondary" data-ph-mark-task="${esc(t.id)}:失败">失败</button>
                <button type="button" class="secondary" data-ph-del-task="${esc(t.id)}">删除</button>
              </div>
            </article>
          `).join('') : '<div class="empty">发布队列为空，可从上方选择成片加入指定手机的发布队列。</div>'}
        </div>
      </section>
    `;
  }

  function renderSetupTab() {
    const startCmd = 'node /Users/linzhihao/Desktop/codex/solo-content-workspace/scripts/phone-bridge.mjs';
    return `
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>本机手机操控环境与桌面同屏指南</h2>
            <p>已在本机预装 Google 官方 ADB（37.0.3）与 Genymobile scrcpy（5.0.1），支持多台手机 USB / Wi-Fi 同时投屏到 Mac 桌面。</p>
          </div>
          <button type="button" class="primary" id="ph-copy-bridge-cmd">复制启动桥接命令</button>
        </div>
        <pre class="ph-guide-pre">1. 启动本机手机桥接服务（监听 127.0.0.1:18765）：
${startCmd}

2. 连接多台 Android 手机（USB 调试已开启，或同局域网无线配对）：
adb devices -l
# 若切无线多机调试（插线一次后即可拔线）：
adb -s &lt;设备序列号&gt; tcpip 5555
adb connect &lt;手机局域网IP&gt;:5555

3. 桌面平铺同屏操控（或在「多机设备池」点一键平铺）：
scrcpy -s &lt;设备序列号&gt; --max-size 960 --window-title "手机01"</pre>
        <div class="notice">
          <strong>安全与合规边界：</strong>本模块仅提供本地多机桌面同屏（scrcpy）与本人账号成片文件推送/文案复制，供您在 Mac 桌面上同时直操多台真机手动刷号、养号与确认发布；<strong>不包含</strong>任何模拟点击或绕过平台风控的自动养号脚本。
        </div>
      </section>
    `;
  }

  function render() {
    if (root.hidden) return;
    shell.innerHTML = `
      <nav class="ph-tabs" aria-label="手机操控子页签">
        <button type="button" data-phone-tab="devices" aria-current="${activeTab === 'devices' ? 'page' : 'false'}">多机设备池 & 投屏</button>
        <button type="button" data-phone-tab="queue" aria-current="${activeTab === 'queue' ? 'page' : 'false'}">多机发布队列</button>
        <button type="button" data-phone-tab="setup" aria-current="${activeTab === 'setup' ? 'page' : 'false'}">工具与连接指南</button>
      </nav>
      ${activeTab === 'devices' ? renderDevicesTab() : activeTab === 'queue' ? renderQueueTab() : renderSetupTab()}
    `;

    shell.querySelectorAll('[data-phone-tab]').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.phoneTab;
        if (activeTab === 'queue' && !mediaLoaded) void ensureMediaLoaded();
        render();
      };
    });

    const scanBtn = shell.querySelector('#ph-scan-btn');
    if (scanBtn) scanBtn.onclick = () => void refreshBridge();
    const gridBtn = shell.querySelector('#ph-mirror-grid-btn');
    if (gridBtn) {
      gridBtn.onclick = async () => {
        try {
          const res = await callBridge('/api/devices/mirror-grid', { cols: 3 });
          toast(`已拉起 ${res.launched?.length || 0} 台手机桌面窗口`);
        } catch (err) {
          toast(err.message);
        }
      };
    }
    const addBtn = shell.querySelector('#ph-add-device-btn');
    if (addBtn) addBtn.onclick = () => openDeviceDialog();

    shell.querySelectorAll('[data-ph-mirror]').forEach(btn => {
      btn.onclick = async () => {
        try {
          await callBridge(`/api/devices/${encodeURIComponent(btn.dataset.phMirror)}/mirror`, {});
          toast('已拉起 scrcpy 投屏窗口');
        } catch (err) {
          toast(err.message);
        }
      };
    });

    shell.querySelectorAll('[data-ph-open-app]').forEach(btn => {
      btn.onclick = async () => {
        const [serial, app] = btn.dataset.phOpenApp.split(':');
        try {
          await callBridge(`/api/devices/${encodeURIComponent(serial)}/launch-app`, { app });
          toast(`已在手机打开 ${app === 'douyin' ? '抖音' : app === 'xhs' ? '小红书' : '微信'}`);
        } catch (err) {
          toast(err.message);
        }
      };
    });

    shell.querySelectorAll('[data-ph-edit-dev]').forEach(btn => {
      btn.onclick = () => {
        const dev = mergedDevices().find(d => d.serial === btn.dataset.phEditDev);
        if (dev) openDeviceDialog(dev);
      };
    });

    shell.querySelectorAll('[data-ph-del-dev]').forEach(btn => {
      btn.onclick = () => {
        if (!confirm('从设备池移除该手机记录？')) return;
        state.resources = state.resources.filter(r => r.id !== btn.dataset.phDelDev);
        save();
        render();
      };
    });

    const reloadMediaBtn = shell.querySelector('#ph-reload-media');
    if (reloadMediaBtn) {
      reloadMediaBtn.onclick = () => { mediaLoaded = false; void ensureMediaLoaded(); };
    }

    const vidSel = shell.querySelector('#ph-task-video');
    const platSel = shell.querySelector('#ph-task-platform');
    const copyBox = shell.querySelector('#ph-task-copy');
    const syncCopyPreview = () => {
      const v = mediaVideos.find(x => x.id === vidSel?.value);
      if (copyBox && v) copyBox.value = buildPlatformCopy(v, platSel?.value || '抖音');
    };
    if (vidSel) vidSel.onchange = syncCopyPreview;
    if (platSel) platSel.onchange = syncCopyPreview;

    const taskForm = shell.querySelector('#ph-task-form');
    if (taskForm) {
      taskForm.onsubmit = e => {
        e.preventDefault();
        const v = mediaVideos.find(x => x.id === vidSel?.value);
        if (!v) return toast('请先选择成片');
        const serial = shell.querySelector('#ph-task-device')?.value || 'manual';
        const dev = mergedDevices().find(d => d.serial === serial);
        const platform = platSel?.value || '抖音';
        state.resources.push({
          id: id(),
          type: TASK_TYPE,
          name: v.title,
          videoId: v.id,
          sourcePath: v.sourcePath || '',
          externalDownloadUrl: v.externalDownloadUrl || '',
          serial,
          deviceName: dev?.alias || '本机手动',
          platform,
          copyText: copyBox?.value || buildPlatformCopy(v, platform),
          status: '待推送',
          updatedAt: new Date().toISOString()
        });
        save();
        render();
        toast('已加入多机发布队列');
      };
    }

    shell.querySelectorAll('[data-ph-copy-task]').forEach(btn => {
      btn.onclick = async () => {
        const task = savedTasks().find(t => t.id === btn.dataset.phCopyTask);
        if (!task) return;
        try {
          await navigator.clipboard.writeText(task.copyText || task.name);
          toast('平台文案已复制');
        } catch {
          toast('复制失败，请手动复制');
        }
      };
    });

    shell.querySelectorAll('[data-ph-push-task]').forEach(btn => {
      btn.onclick = async () => {
        const task = savedTasks().find(t => t.id === btn.dataset.phPushTask);
        if (!task) return;
        try {
          await navigator.clipboard.writeText(task.copyText || task.name);
        } catch { /* ignore clipboard errors */ }
        if (!task.serial || task.serial === 'manual') {
          toast('已复制文案（当前为手动传片模式，请先绑定 ADB 设备）');
          return;
        }
        if (!task.sourcePath) {
          toast('已复制文案；该片未登记本地路径，可从「内容预览」下载原片');
          return;
        }
        try {
          const appKey = task.platform === '小红书' ? 'xhs' : task.platform === '视频号' ? 'weixin' : 'douyin';
          await callBridge(`/api/devices/${encodeURIComponent(task.serial)}/push-video`, {
            filePath: task.sourcePath,
            launchApp: appKey
          });
          task.status = '已推片待发';
          task.updatedAt = new Date().toISOString();
          save();
          render();
          toast('成片已推送至手机相册并复制文案');
        } catch (err) {
          toast(err.message);
        }
      };
    });

    shell.querySelectorAll('[data-ph-mark-task]').forEach(btn => {
      btn.onclick = () => {
        const [tid, status] = btn.dataset.phMarkTask.split(':');
        const task = savedTasks().find(t => t.id === tid);
        if (!task) return;
        task.status = status;
        task.updatedAt = new Date().toISOString();
        save();
        render();
      };
    });

    shell.querySelectorAll('[data-ph-del-task]').forEach(btn => {
      btn.onclick = () => {
        state.resources = state.resources.filter(r => r.id !== btn.dataset.phDelTask);
        save();
        render();
      };
    });

    const copyBridgeBtn = shell.querySelector('#ph-copy-bridge-cmd');
    if (copyBridgeBtn) {
      copyBridgeBtn.onclick = async () => {
        try {
          await navigator.clipboard.writeText('node /Users/linzhihao/Desktop/codex/solo-content-workspace/scripts/phone-bridge.mjs');
          toast('启动命令已复制');
        } catch {
          toast('复制失败');
        }
      };
    }
  }

  document.querySelector('.nav[data-view="materials"]')?.addEventListener('click', () => {
    void refreshBridge();
    void ensureMediaLoaded();
    render();
  });
  document.addEventListener('workspace-loaded', render);
  if (!root.hidden) {
    void refreshBridge();
    void ensureMediaLoaded();
  }
  render();
})();
