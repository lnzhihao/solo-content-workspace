/* 消费看板：手头资源盘点、Token/积分消耗汇总与单集视频成本核算 */
(() => {
  const root = document.getElementById('consumption');
  if (!root) return;

  const L = globalThis.ConsumptionLedger;
  if (!L) return;

  let snapshot = globalThis.ConsumptionSnapshot || null;
  let serverSummary = null;
  let loading = false;
  let calcState = {
    profileId: 'anime_1to1_lite',
    shots: 9,
    includeTts: false,
    monthlyVideos: 60,
    usdToCny: L.DEFAULT_EXCHANGE_RATE_USD_CNY
  };

  function getHeaders() {
    return { 'x-workspace-id': globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001' };
  }

  async function refreshFromServer() {
    if (loading) return;
    loading = true;
    render();
    try {
      const res = await fetch('/api/consumption/summary', { cache: 'no-store', headers: getHeaders() });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok) {
          serverSummary = data;
          if (data.snapshot) snapshot = data.snapshot;
        }
      }
    } catch {
      /* Fallback to bundled ConsumptionSnapshot. */
    } finally {
      loading = false;
      render();
    }
  }

  function buildViewData() {
    const base = L.summarizeConsumption({
      snapshot,
      exchangeRate: calcState.usdToCny,
      monthlyVideos: calcState.monthlyVideos,
      everyinfraBalanceUsd: serverSummary?.wallets?.everyinfraUsd ?? 85.386375,
      aipiBalanceCny: serverSummary?.wallets?.aipiCny ?? 16.53,
      deepseekBalanceCny: serverSummary?.wallets?.deepseekCny ?? 362.67,
      videosCount: serverSummary?.videosHosted ?? serverSummary?.counts?.videos ?? 127
    });

    const resources = base.resources.map(r => {
      if (r.id === 'res-deepseek' && serverSummary?.deepseekConfigured) {
        return { ...r, status: 'ready', statusLabel: '已配置 · 余额充足', balanceText: `¥${Number(base.wallets.deepseekCny || 362.67).toFixed(2)} CNY（实充）` };
      }
      if (r.id === 'res-google-ultra') {
        const videosTotal = serverSummary?.counts?.videos ?? base.videosHosted;
        const sizeMb = serverSummary?.counts?.videosBytes ? (serverSummary.counts.videosBytes / 1048576).toFixed(0) : '2579';
        const fl = base.flowBatchLedger;
        const batchTxt = fl
          ? ` 实测批次 ${fl.batchId}：首帧 ${fl.keyframesDone || 0} 张 + 视频镜 ${fl.videosDone || 0} 条（实耗 ${fl.creditsSpent || 0} 积分，余 ${fl.flowCreditsBalanceAfter ?? '未知'} 积分）。`
          : ' Chrome 需登录公司独立 Ultra 账号核对 Flow 剩余积分。';
        return {
          ...r,
          detail: `包含 Antigravity + Gemini / Nano Banana Pro（0 分生图）+ Google Flow（Veo 3.1 Lite 5 分/镜）+ 20 TB 云盘（已托管 ${videosTotal} 条成片 / ${sizeMb} MB）；${batchTxt}`
        };
      }
      return r;
    });

    return { ...base, resources };
  }

  function formatTime(iso) {
    if (!iso) return '本地快照';
    try {
      return new Date(iso).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
    } catch {
      return String(iso);
    }
  }

  function renderCalculatorCard(data) {
    const profile = L.getVideoCostProfile(calcState.profileId);
    const calc = L.calculateVideoCost(calcState);
    const shotsDisabled = profile.maxShots === 0;
    return `
      <section class="cs-panel">
        <div class="cs-head">
          <div>
            <h2>每个视频多少钱（单集成本核算器）</h2>
            <p class="cs-sub">按「边际现金成本」与「含月订阅摊销全成本」双口径透明核算，避免低估订阅固定成本</p>
          </div>
          <span class="cs-pill is-ready">${esc(profile.badge)}</span>
        </div>
        <div class="cs-calc-layout">
          <div class="cs-form-box">
            <label>生产模式 / Skill 路线
              <select id="cs-profile-select">
                ${L.VIDEO_COST_PROFILES.map(p => `<option value="${esc(p.id)}" ${p.id === calcState.profileId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
              </select>
            </label>
            <div class="cs-form-row">
              <label>Flow 动态镜头数（${profile.minShots}–${profile.maxShots} 镜）
                <input type="number" id="cs-shots-input" min="${profile.minShots}" max="${profile.maxShots}" value="${calc.shots}" ${shotsDisabled ? 'disabled' : ''}>
              </label>
              <label>月均出片量（摊销 $${L.SUBSCRIPTION_MONTHLY_USD}/月）
                <input type="number" id="cs-monthly-input" min="1" max="500" value="${calc.monthlyVideos}">
              </label>
            </div>
            <div class="cs-form-row">
              <label>美元汇率（USD → CNY）
                <input type="number" id="cs-rate-input" min="1" max="20" step="0.1" value="${calc.usdToCny}">
              </label>
              <label class="cs-check">
                <input type="checkbox" id="cs-tts-check" ${calc.includeTts ? 'checked' : ''}>
                <span>叠加 MiniMax 中文配音（+¥0.30/集）</span>
              </label>
            </div>
            <div class="cs-calc-note">
              <strong>交付规格：</strong>${esc(profile.outputSpec)}<br>
              <strong>口径说明：</strong>${esc(profile.note)}
            </div>
          </div>

          <div class="cs-result-grid">
            <article class="cs-res-card is-highlight">
              <span>单集边际现金成本</span>
              <strong>¥${calc.marginalCny.toFixed(2)} / 集</strong>
              <small>DeepSeek ¥${calc.deepseekCny.toFixed(2)} + 配音 ¥${calc.ttsCny.toFixed(2)}（≈ $${calc.marginalUsd.toFixed(3)}）</small>
            </article>
            <article class="cs-res-card is-highlight">
              <span>单集 Flow 积分消耗</span>
              <strong>${calc.flowCredits} 积分 / 集</strong>
              <small>${calc.shots} 镜 × ${profile.creditsPerShot} 分/镜 + 首帧 0 分</small>
            </article>
            <article class="cs-res-card">
              <span>单集含月租摊销全成本</span>
              <strong>¥${calc.allInCny.toFixed(2)} / 集</strong>
              <small>含订阅摊销 ¥${calc.subAmortizedCny.toFixed(2)}（按月产 ${calc.monthlyVideos} 集折算，≈ $${calc.allInUsd.toFixed(2)}）</small>
            </article>
            <article class="cs-res-card">
              <span>3 条 Ruby 试产预算</span>
              <strong>${calc.batch3.flowCredits} 积分 + ¥${calc.batch3.marginalCny.toFixed(2)}</strong>
              <small>含订阅摊销折合 ¥${calc.batch3.allInCny.toFixed(2)}（3 条）</small>
            </article>
            <article class="cs-res-card">
              <span>30 条月批产预算</span>
              <strong>${calc.batch30.flowCredits} 积分 + ¥${calc.batch30.marginalCny.toFixed(2)}</strong>
              <small>含订阅摊销折合 ¥${calc.batch30.allInCny.toFixed(2)}（30 条）</small>
            </article>
          </div>
        </div>
      </section>
    `;
  }

  function renderTokenPanel(data) {
    const t = data.tokens;
    const agModels = t.modelBreakdown?.antigravity?.models || [];
    const cxModels = t.modelBreakdown?.chatgpt?.models || [];
    const orcaReadings = Array.isArray(t.orcaReadings) ? t.orcaReadings : [];

    return `
      <section class="cs-panel">
        <div class="cs-head">
          <div>
            <h2>整体 Token 与本机算力消耗（~/.opentoken/cache）</h2>
            <p class="cs-sub">统计来源：${esc(data.source)} · 更新时间：${esc(formatTime(data.generatedAt))}</p>
          </div>
          <div class="cs-actions">
            <label class="secondary" style="display:inline-flex;align-items:center;padding:7px 14px;cursor:pointer;margin:0;border:1px solid #dbe6df;">
              导入用量快照 JSON
              <input type="file" id="cs-import-snapshot" accept="application/json,.json" hidden>
            </label>
          </div>
        </div>

        <div class="cs-kpi-grid" style="margin-bottom:14px;">
          <article class="cs-kpi">
            <span>Antigravity 近 7 天 / 30 天</span>
            <strong>${esc(L.formatTokensCn(t.antigravity7d))} / ${esc(L.formatTokensCn(t.antigravity30d))}</strong>
            <small>${t.antigravitySessions} 个会话 · Input ${esc(L.formatTokensCn(t.modelBreakdown?.antigravity?.totalInput || 0))} / Out ${esc(L.formatTokensCn(t.modelBreakdown?.antigravity?.totalOutput || 0))} / Cache ${esc(L.formatTokensCn(t.modelBreakdown?.antigravity?.totalCacheRead || 0))}</small>
          </article>
          <article class="cs-kpi">
            <span>Codex 近 7 天 / 30 天</span>
            <strong>${esc(L.formatTokensCn(t.codex7d))} / ${esc(L.formatTokensCn(t.codex30d))}</strong>
            <small>近 30 天 ${t.codexSessions} 个会话 · 全库累计 ${esc(L.formatTokensCn(t.modelBreakdown?.chatgpt?.allTimeTokens || t.codex30d))}</small>
          </article>
          <article class="cs-kpi">
            <span>Orca 实时窗口读数</span>
            <strong>${orcaReadings.length ? orcaReadings.map(r => `${r.key.split('|').slice(1).join('·')}: ${r.latestValue}`).slice(0, 2).join(' | ') : '等待读取'}</strong>
            <small>${orcaReadings.length ? orcaReadings.map(r => `${r.key.split('|').slice(1).join('·')}=${r.latestValue}`).join(' · ') : 'orca-usage-readings.json'}</small>
          </article>
        </div>

        <div class="cs-split-2">
          <div class="cs-table-wrap">
            <table class="cs-table">
              <thead><tr><th>Antigravity 模型</th><th class="num">调用数</th><th class="num">Input+Out</th><th class="num">Cache Read</th><th class="num">总 Tokens</th></tr></thead>
              <tbody>
                ${agModels.length ? agModels.map(m => `
                  <tr>
                    <td><code>${esc(m.model)}</code></td>
                    <td class="num">${Number(m.calls || 0).toLocaleString('zh-CN')}</td>
                    <td class="num">${esc(L.formatTokensCn((m.input || 0) + (m.output || 0)))}</td>
                    <td class="num">${esc(L.formatTokensCn(m.cacheRead || 0))}</td>
                    <td class="num"><strong>${esc(L.formatTokensCn(m.total || 0))}</strong></td>
                  </tr>
                `).join('') : '<tr><td colspan="5">暂无分模型缓存明细，可运行下方导出脚本刷新。</td></tr>'}
              </tbody>
            </table>
          </div>
          <div class="cs-table-wrap">
            <table class="cs-table">
              <thead><tr><th>Codex 模型</th><th class="num">轮次</th><th class="num">累计 Tokens</th></tr></thead>
              <tbody>
                ${cxModels.length ? cxModels.map(m => `
                  <tr>
                    <td><code>${esc(m.model)}</code></td>
                    <td class="num">${Number(m.turns || 0).toLocaleString('zh-CN')}</td>
                    <td class="num"><strong>${esc(L.formatTokensCn(m.total || 0))}</strong></td>
                  </tr>
                `).join('') : '<tr><td colspan="3">暂无 Codex 模型缓存明细。</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
        <div class="cs-cmd-hint">本机一键刷新命令：<code>node scripts/export-opentoken-usage.mjs ../ai-usage-snapshot.json --workspace-js suishouji-preview/ip/consumption-snapshot.js</code></div>
      </section>
    `;
  }

  function renderRubyPlanPanel(data) {
    const rows = data.rubyTrialPlan || [];
    const totalCredits = rows.reduce((s, r) => s + (Number(r.flowCredits) || 0), 0);
    const totalMarginal = rows.reduce((s, r) => s + (Number(r.deepseekCny) || 0) + (Number(r.ttsCny) || 0), 0);
    return `
      <section class="cs-panel">
        <div class="cs-head">
          <div>
            <h2>待确认试产：先给 Ruby 产出的 3 条 anime-1to1-factory 动画方案</h2>
            <p class="cs-sub">需先完成 DeepSeek Key 配置 + Chrome Google AI Ultra 登录与扣分预算确认后方可执行实拍（当前跑批保护：paused）</p>
          </div>
          <span class="cs-pill is-action_needed">总预算：${totalCredits} 积分（120–150 分）+ 边际 ¥${totalMarginal.toFixed(2)}</span>
        </div>
        <div class="cs-table-wrap">
          <table class="cs-table">
            <thead><tr><th>编号</th><th>高变现赛道</th><th>画风与画幅</th><th>选题构思（1 场景 4 机位）</th><th class="num">镜头 / 积分</th><th>合规与变现要点</th></tr></thead>
            <tbody>
              ${rows.map(r => `
                <tr>
                  <td><strong>${esc(r.ep)}</strong></td>
                  <td>${esc(r.pillarLabel)}</td>
                  <td>${esc(r.style)}</td>
                  <td>${esc(r.topic)}</td>
                  <td class="num">${r.shots} 镜 / <strong>${r.flowCredits} 分</strong></td>
                  <td>${esc(r.compliance)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function render() {
    const data = buildViewData();
    const u = data.unitCosts.animeSilentOrEn;
    const uTts = data.unitCosts.animeCnVoice;
    const readyCount = data.resources.filter(r => r.status === 'ready').length;
    const actionCount = data.resources.filter(r => r.status === 'action_needed').length;

    root.innerHTML = `
      <section class="cs-panel">
        <div class="cs-head">
          <div>
            <h2>消费看板 · 资源总览与成本中心</h2>
            <p class="cs-sub">核清手头全部订阅、API 钱包、本机 Token 消耗与每集动画成本 · 仅展示安全汇总指标，绝不存写密钥</p>
          </div>
          <div class="cs-actions">
            <button type="button" class="secondary" id="cs-refresh-btn">${loading ? '同步中…' : '刷新数据'}</button>
            <button type="button" class="primary" id="cs-export-btn">导出消费账本 JSON</button>
          </div>
        </div>

        <div class="cs-kpi-grid">
          <article class="cs-kpi is-accent">
            <span>手头现金钱包 + 月度订阅池</span>
            <strong>$${data.wallets.everyinfraUsd.toFixed(2)} + ¥${(data.wallets.aipiCny + data.wallets.deepseekCny).toFixed(2)}</strong>
            <small>万有引擎 + AIPI + DeepSeek 约 ¥${data.wallets.totalLiquidCny.toFixed(2)} · 订阅 $${data.subscriptionsMonthlyUsd}/月（≈ ¥${data.subscriptionsMonthlyCny.toFixed(0)}）</small>
          </article>
          <article class="cs-kpi">
            <span>近 30 天本机 Token 总消耗</span>
            <strong>${esc(L.formatTokensCn(data.tokens.total30dTokens))}</strong>
            <small>近 7 天 ${esc(L.formatTokensCn(data.tokens.total7dTokens))} · 共 ${data.tokens.totalSessions} 个近期会话</small>
          </article>
          <article class="cs-kpi is-accent">
            <span>单集成本（anime-1to1-factory）</span>
            <strong>40–50 积分 + ¥${u.marginalCny.toFixed(2)}~¥${uTts.marginalCny.toFixed(2)}</strong>
            <small>Veo 3.1 Lite 5 分/镜；含订阅摊销 ¥${u.allInCny.toFixed(2)}/集（按月产 ${calcState.monthlyVideos} 集）</small>
          </article>
          <article class="cs-kpi">
            <span>产线与资源健康度</span>
            <strong>${readyCount} 就绪 / ${actionCount} 待配置</strong>
            <small>${data.videosHosted ? `线上 ${data.videosHosted} 条成片 · ` : ''}本机 ${data.localAssets?.localVideoCount ?? 0} 条 MP4 · 待配 DeepSeek Key &amp; 核 Ultra 登录态</small>
          </article>
        </div>
      </section>

      ${renderCalculatorCard(data)}

      <section class="cs-panel">
        <div class="cs-head">
          <div>
            <h2>手头现有资源盘点（${data.resources.length} 项）</h2>
            <p class="cs-sub">覆盖包月订阅、按量 API 钱包、云盘存储与单机环境准备状态</p>
          </div>
        </div>
        <div class="cs-resource-grid">
          ${data.resources.map(r => `
            <article class="cs-res-item">
              <div class="cs-res-top">
                <strong>${esc(r.name)}</strong>
                <span class="cs-pill is-${esc(r.status)}">${esc(r.statusLabel)}</span>
              </div>
              <div class="cs-res-bal">${esc(r.balanceText)}</div>
              <div class="cs-res-meta">${esc(r.category)} · ${esc(r.detail)}</div>
            </article>
          `).join('')}
        </div>
      </section>

      ${renderTokenPanel(data)}
      ${renderRubyPlanPanel(data)}
    `;

    root.querySelector('#cs-refresh-btn')?.addEventListener('click', () => void refreshFromServer());
    root.querySelector('#cs-export-btn')?.addEventListener('click', () => {
      const payload = {
        format: 'suishouji-consumption-ledger-v1',
        exportedAt: new Date().toISOString(),
        summary: buildViewData(),
        calculator: L.calculateVideoCost(calcState)
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `consumption-ledger-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('已导出消费账本 JSON');
    });

    const profileSel = root.querySelector('#cs-profile-select');
    const shotsIn = root.querySelector('#cs-shots-input');
    const monthlyIn = root.querySelector('#cs-monthly-input');
    const rateIn = root.querySelector('#cs-rate-input');
    const ttsChk = root.querySelector('#cs-tts-check');

    profileSel?.addEventListener('change', () => {
      const nextProf = L.getVideoCostProfile(profileSel.value);
      calcState.profileId = nextProf.id;
      calcState.shots = nextProf.defaultShots;
      calcState.includeTts = nextProf.defaultIncludeTts;
      render();
    });
    shotsIn?.addEventListener('change', () => {
      calcState.shots = Number(shotsIn.value) || 0;
      render();
    });
    monthlyIn?.addEventListener('change', () => {
      calcState.monthlyVideos = Math.max(1, Number(monthlyIn.value) || 60);
      render();
    });
    rateIn?.addEventListener('change', () => {
      const v = Number(rateIn.value);
      if (Number.isFinite(v) && v > 0) calcState.usdToCny = v;
      render();
    });
    ttsChk?.addEventListener('change', () => {
      calcState.includeTts = Boolean(ttsChk.checked);
      render();
    });

    const snapInput = root.querySelector('#cs-import-snapshot');
    snapInput?.addEventListener('change', async e => {
      const file = e.target.files?.[0];
      snapInput.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (parsed?.format !== 'ai-usage-snapshot-v1' || !Array.isArray(parsed.providers)) {
          throw new Error('请上传有效的 ai-usage-snapshot-v1 JSON');
        }
        snapshot = parsed;
        render();
        toast('已导入本机 Token 用量快照');
      } catch (err) {
        toast('导入失败：' + (err?.message || '格式无效'));
      }
    });
  }

  document.querySelector('.nav[data-view="consumption"]')?.addEventListener('click', () => {
    render();
    if (!serverSummary) void refreshFromServer();
  });

  if (!root.hidden || new URLSearchParams(location.search).get('view') === 'consumption') {
    render();
    void refreshFromServer();
  } else {
    render();
  }

  globalThis.ConsumptionDashboard = { render, refreshFromServer };
})();
