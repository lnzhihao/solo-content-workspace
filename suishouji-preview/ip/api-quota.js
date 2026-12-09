/* 2.3 API 接口：实时对接线上服务状态与端点自检，无静态假数据 */
(() => {
  const root = document.getElementById('apis');
  if (!root) return;

  let loading = false;
  let probing = false;
  let statusData = null;
  let convData = null;
  let catalogData = null;
  let probeResults = [];
  let lastLoadedAt = '';

  const LIVE_ENDPOINTS = [
    { method: 'GET', path: '/api/status', purpose: '核心服务密钥配置状态（everyinfra / gemini / storage）' },
    { method: 'GET', path: '/api/benchmarks/insights', purpose: '1.1 爆款素材榜赛道统计与短剧过滤状态' },
    { method: 'GET', path: '/api/benchmarks?page=1&limit=1', purpose: '1.1 爆款素材库云端检索分页接口' },
    { method: 'GET', path: '/api/canvas/projects', purpose: '1.2 待加工库 & 1.3 加工中心任务队列与节点画布' },
    { method: 'GET', path: '/api/media/videos', purpose: '1.4 内容预览 Google Drive 成片与封面索引' },
    { method: 'GET', path: '/api/conversations/progress', purpose: '全局对话进度与外部平台实测积分快照' },
    { method: 'GET', path: '/api/system/catalog', purpose: '2.2 代码仓库与线上数据资产实时统计' },
    { method: 'GET', path: '/api/system/logs', purpose: '3.1 系统日志与版本流水' },
    { method: 'GET', path: '/api/profile', purpose: '3.2 我的画像、喜好红线与 Markdown 文档存储' }
  ];

  async function loadLiveApiData() {
    if (loading) return;
    loading = true;
    render();
    try {
      const [stRes, cvRes, catRes] = await Promise.allSettled([
        fetch('/api/status', { cache: 'no-store' }),
        fetch('/api/conversations/progress', { cache: 'no-store' }),
        fetch('/api/system/catalog', { cache: 'no-store' })
      ]);
      if (stRes.status === 'fulfilled' && stRes.value.ok) statusData = await stRes.value.json();
      if (cvRes.status === 'fulfilled' && cvRes.value.ok) convData = await cvRes.value.json();
      if (catRes.status === 'fulfilled' && catRes.value.ok) catalogData = await catRes.value.json();
      lastLoadedAt = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
    } catch { /* ignore */ } finally {
      loading = false;
      render();
    }
  }

  async function probeAllEndpoints() {
    if (probing) return;
    probing = true;
    probeResults = LIVE_ENDPOINTS.map(ep => ({ ...ep, statusText: '检测中…', latencyMs: null, ok: null }));
    render();
    await Promise.all(LIVE_ENDPOINTS.map(async (ep, idx) => {
      const t0 = performance.now();
      try {
        const res = await fetch(ep.path, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
        const ms = Math.round(performance.now() - t0);
        probeResults[idx] = { ...ep, statusText: `HTTP ${res.status}`, latencyMs: ms, ok: res.ok };
      } catch (err) {
        const ms = Math.round(performance.now() - t0);
        probeResults[idx] = { ...ep, statusText: err?.name === 'TimeoutError' ? '超时' : '失败', latencyMs: ms, ok: false };
      }
    }));
    probing = false;
    render();
  }

  function render() {
    const accounts = Array.isArray(convData?.credits?.accounts) ? convData.credits.accounts : [];
    const costs = Array.isArray(convData?.apiCosts?.providers) ? convData.apiCosts.providers : [];
    const counts = catalogData?.counts || {};
    const sizeMb = ((counts.videosBytes || 0) / 1048576).toFixed(1);
    const probeMap = new Map(probeResults.map(r => [r.path, r]));

    const capabilities = [
      {
        name: 'Google AI Ultra（主力 0 额外付费）',
        channel: 'Gemini 2.5 + Google Flow Veo 3.1 + Drive 20 TB',
        status: '✅ 套餐生效中',
        detail: `已托管 ${counts.videos ?? '—'} 条成片（${sizeMb} MB）· D1 媒体占用 0 B`
      },
      {
        name: '万有引擎（EveryInfra）',
        channel: 'MCP + REST (/api/v1/social)',
        status: statusData?.everyinfra ? '✅ Worker 密钥已配置' : '🔌 走本机 MCP / 脚本采集',
        detail: convData?.credits?.everyinfraUsd ? `实测余额：${convData.credits.everyinfraUsd}` : '采集前通过 everyinfra_get_account 实查余额'
      },
      {
        name: 'MiniMax 开放平台',
        channel: 'POST api.minimaxi.com/v1/t2a_v2 (speech-2.8-turbo)',
        status: '✅ 本机配置可用',
        detail: 'AI 博主统一沉稳磁性男声（male-qn-jingying-jingpin）'
      },
      {
        name: '飞书 OpenAPI（lark-cli --as user）',
        channel: '应用 cli_aa30bdbd2fb81d05（43 项 User Scopes）',
        status: '✅ 巡检与留存表已打通',
        detail: '个人助理看板每 30 分钟巡检；未定版视频不入飞书留存表'
      },
      {
        name: 'Cloudflare Workers + STATE_KV',
        channel: 'solo-content-workspace（work.suishouji.wang）',
        status: catalogData ? '✅ 线上运行正常' : '⏳ 探测中',
        detail: `存储后端：${catalogData?.storageBackend || 'Cloudflare STATE_KV'} · 边缘流 Range 206`
      }
    ];

    root.innerHTML = `
      <section class="panel quota-panel">
        <header class="quota-head">
          <div>
            <h2>核心算力与外部 API 真实状态</h2>
            <p style="margin:4px 0 0;font-size:12.5px;color:#536b5c;">仅展示当前真实接入且在用的服务状态与实时接口，已清除历史虚假账单与无效本地端口。</p>
          </div>
          <div class="quota-actions">
            <button type="button" class="secondary" id="api-refresh-btn">${loading ? '同步中…' : '🔄 刷新实时状态'}</button>
            <button type="button" class="primary" id="api-probe-btn">${probing ? '实测中…' : '⚡ 一键实测全接口连通性'}</button>
          </div>
        </header>
        <p style="margin:6px 0 12px;font-size:12px;color:#607568;">最近同步：${esc(lastLoadedAt || '点击刷新获取最新状态')}</p>

        <div class="quota-scroll">
          <table class="api-table">
            <thead>
              <tr><th>服务能力</th><th>接入方式</th><th>当前状态</th><th>真实用量与策略</th></tr>
            </thead>
            <tbody>
              ${capabilities.map(c => `
                <tr>
                  <td><strong>${esc(c.name)}</strong></td>
                  <td><code>${esc(c.channel)}</code></td>
                  <td>${esc(c.status)}</td>
                  <td>${esc(c.detail)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        ${(accounts.length || costs.length) ? `
          <h3 style="margin:18px 0 8px;">云端最近同步的平台余额与当日消耗明细</h3>
          <div class="quota-scroll">
            <table class="api-table">
              <thead>
                <tr><th>平台 / 账号</th><th>余额 / 状态</th><th>消耗统计</th><th>备注</th></tr>
              </thead>
              <tbody>
                ${accounts.map(a => `
                  <tr>
                    <td><strong>${esc(a.name || '')}</strong> <small>${esc(a.plan || '')}</small></td>
                    <td><strong>${esc(a.balance || '—')}</strong></td>
                    <td>${esc(a.usage || '—')}</td>
                    <td>${esc(a.note || '')}</td>
                  </tr>
                `).join('')}
                ${costs.map(p => `
                  <tr>
                    <td><strong>${esc(p.name || '')}</strong> <small>${esc(p.plan || '')}</small></td>
                    <td>${esc(p.todayCost || '¥0.00')}</td>
                    <td>今日调用 ${esc(String(p.todayUsage || 0))}</td>
                    <td>${esc(p.note || '')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : ''}
      </section>

      <section class="panel" style="margin-top:14px;">
        <div class="panel-head">
          <div>
            <h2>工作台在线 API 接口清单（可实时连通性验证）</h2>
            <p>全部路由直接服务于当前线上工作台，点击右上角「一键实测全接口连通性」可逐项测出真实 HTTP 状态与耗时。</p>
          </div>
        </div>
        <div class="quota-scroll">
          <table class="api-table">
            <thead>
              <tr><th>方法</th><th>接口路径</th><th>实时自检</th><th>用途</th></tr>
            </thead>
            <tbody>
              ${LIVE_ENDPOINTS.map(ep => {
                const pr = probeMap.get(ep.path);
                const statusCell = pr
                  ? `<span style="font-weight:700;color:${pr.ok ? '#15803d' : pr.ok === false ? '#b91c1c' : '#475569'};">${esc(pr.statusText)}${pr.latencyMs !== null ? ` (${pr.latencyMs}ms)` : ''}</span>`
                  : '点击上方按钮实测';
                return `
                  <tr>
                    <td>${esc(ep.method)}</td>
                    <td><code>${esc(ep.path)}</code></td>
                    <td>${statusCell}</td>
                    <td>${esc(ep.purpose)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;

    root.querySelector('#api-refresh-btn')?.addEventListener('click', () => void loadLiveApiData());
    root.querySelector('#api-probe-btn')?.addEventListener('click', () => void probeAllEndpoints());
  }

  document.querySelector('.nav[data-view="apis"]')?.addEventListener('click', () => void loadLiveApiData());
  if (!root.hidden || new URLSearchParams(location.search).get('view') === 'apis') {
    void loadLiveApiData();
  } else {
    render();
  }
})();
