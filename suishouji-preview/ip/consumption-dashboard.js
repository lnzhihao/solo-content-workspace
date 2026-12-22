/* 接口消耗看板：老板自用极简纯数字三段式（1.资源消耗降序卡片 → 2.近3天/7天/90天用量曲线 → 3.底部低频工具） */
(() => {
  const root = document.getElementById('consumption');
  if (!root) return;

  const L = globalThis.ConsumptionLedger;
  if (!L) return;

  let snapshot = globalThis.ConsumptionSnapshot || null;
  let serverSummary = null;
  let loading = false;
  let rangeDays = 7; // 3 | 7 | 90
  let metricTab = 'tokens'; // 'tokens' | 'flow' | 'cash'
  let moreOpen = false;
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
      /* fallback to bundled ConsumptionSnapshot */
    } finally {
      loading = false;
      render();
    }
  }

  function buildViewData() {
    return L.summarizeConsumption({
      snapshot,
      exchangeRate: calcState.usdToCny,
      monthlyVideos: calcState.monthlyVideos,
      everyinfraBalanceUsd: serverSummary?.wallets?.everyinfraUsd ?? 85.386375,
      aipiBalanceCny: serverSummary?.wallets?.aipiCny ?? 16.53,
      deepseekBalanceCny: serverSummary?.wallets?.deepseekCny ?? 362.67,
      videosCount: serverSummary?.videosHosted ?? serverSummary?.counts?.videos ?? 0
    });
  }

  function fmtVal(v, tab) {
    if (tab === 'tokens') return L.formatTokensCn(v);
    if (tab === 'flow') return `${Math.round(Number(v) || 0).toLocaleString('zh-CN')} 积分`;
    return `¥${(Number(v) || 0).toFixed(2)}`;
  }

  function renderSvgChart(sliced) {
    const pts = sliced.points;
    if (!pts.length) {
      return '<div class="cs-chart-box" style="padding:28px;text-align:center;color:#647b6d;font-size:12.5px;">暂无日粒度数据</div>';
    }
    const W = 760, H = 200, padL = 52, padR = 14, padT = 16, padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const seriesDefs = metricTab === 'tokens'
      ? [
          { key: 'agTokens', label: 'Antigravity', color: '#1B6F3D', fill: 'rgba(27,111,61,0.12)' },
          { key: 'codexTokens', label: 'Codex', color: '#2563EB', fill: 'rgba(37,99,235,0.10)' }
        ]
      : metricTab === 'flow'
        ? [{ key: 'flowCredits', label: 'Flow 积分', color: '#D97706', fill: 'rgba(217,119,6,0.14)' }]
        : [{ key: 'apiCashCny', label: 'API 现金', color: '#0F766E', fill: 'rgba(15,118,110,0.14)' }];

    let maxVal = 0;
    for (const p of pts) {
      for (const s of seriesDefs) {
        const v = Number(p[s.key]) || 0;
        if (v > maxVal) maxVal = v;
      }
    }
    const safeMax = maxVal > 0 ? maxVal * 1.12 : 1;
    const xOf = idx => pts.length <= 1 ? padL + plotW / 2 : padL + (idx / (pts.length - 1)) * plotW;
    const yOf = val => padT + plotH - ((Number(val) || 0) / safeMax) * plotH;

    const yTicks = [0, 0.5, 1].map(f => ({ y: padT + plotH * (1 - f), val: safeMax * f }));
    const step = Math.max(1, Math.ceil(pts.length / 7));
    const xLabels = pts.map((p, i) => ({ i, date: p.date.slice(5) }))
      .filter((x, idx, arr) => idx === 0 || idx === arr.length - 1 || idx % step === 0);

    const paths = seriesDefs.map(s => {
      const coords = pts.map((p, i) => [xOf(i), yOf(p[s.key])]);
      const lineD = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
      const areaD = `${lineD} L${coords[coords.length - 1][0].toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0][0].toFixed(1)},${(padT + plotH).toFixed(1)} Z`;
      const showDots = pts.length <= 14;
      const dots = showDots ? coords.map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="#fff" stroke="${s.color}" stroke-width="2" data-pt-idx="${i}"/>`).join('') : '';
      return `<path d="${areaD}" fill="${s.fill}"/><path d="${lineD}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>${dots}`;
    }).join('');

    const hitRects = pts.map((p, i) => {
      const cx = xOf(i);
      const bw = pts.length <= 1 ? plotW : plotW / (pts.length - 1);
      return `<rect x="${(cx - bw / 2).toFixed(1)}" y="${padT}" width="${bw.toFixed(1)}" height="${plotH}" fill="transparent" data-hover-idx="${i}"/>`;
    }).join('');

    return `
      <div class="cs-chart-box" id="cs-chart-box">
        <div class="cs-tooltip" id="cs-chart-tip" hidden></div>
        <svg class="cs-chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="资源消耗趋势曲线">
          ${yTicks.map(t => `
            <line x1="${padL}" y1="${t.y.toFixed(1)}" x2="${W - padR}" y2="${t.y.toFixed(1)}" stroke="#e6efe9" stroke-width="1"/>
            <text x="${padL - 6}" y="${(t.y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#6b8173">${esc(fmtVal(t.val, metricTab))}</text>
          `).join('')}
          ${paths}
          ${xLabels.map(l => `
            <text x="${xOf(l.i).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10.5" fill="#6b8173">${esc(l.date)}</text>
          `).join('')}
          <line id="cs-hover-line" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="#9ec8ae" stroke-dasharray="3 3" stroke-width="1" hidden/>
          ${hitRects}
        </svg>
      </div>
    `;
  }

  function render() {
    const data = buildViewData();
    const resources = Array.isArray(data.resources) ? data.resources : [];
    const sliced = L.sliceDailySeries(data.dailySeries, rangeDays);
    const calc = L.calculateVideoCost(calcState);
    const agModels = data.tokens.modelBreakdown?.antigravity?.models || [];
    const cxModels = data.tokens.modelBreakdown?.chatgpt?.models || [];

    const kpiBarHtml = metricTab === 'tokens'
      ? `
        <div class="cs-chart-kpi"><span><i class="cs-legend-dot" style="background:#1B6F3D"></i>Antigravity</span><strong>${esc(L.formatTokensCn(sliced.totals.agTokens))}</strong></div>
        <div class="cs-chart-kpi"><span><i class="cs-legend-dot" style="background:#2563EB"></i>Codex</span><strong>${esc(L.formatTokensCn(sliced.totals.codexTokens))}</strong></div>
        <div class="cs-chart-kpi"><span>合计</span><strong>${esc(L.formatTokensCn(sliced.totals.totalTokens))}</strong></div>
      `
      : metricTab === 'flow'
        ? `<div class="cs-chart-kpi"><span><i class="cs-legend-dot" style="background:#D97706"></i>近 ${rangeDays} 天 Flow 实耗</span><strong>${sliced.totals.flowCredits.toLocaleString('zh-CN')} 积分</strong></div>
           <div class="cs-chart-kpi"><span>当前剩余</span><strong>${(data.flow?.remaining ?? 0).toLocaleString('zh-CN')} / ${(data.flow?.initialBalance ?? 23714).toLocaleString('zh-CN')}</strong></div>`
        : `<div class="cs-chart-kpi"><span><i class="cs-legend-dot" style="background:#0F766E"></i>近 ${rangeDays} 天 API 现金</span><strong>¥${sliced.totals.apiCashCny.toFixed(2)}</strong></div>
           <div class="cs-chart-kpi"><span>钱包总余额</span><strong>¥${data.wallets.totalLiquidCny.toFixed(2)}</strong></div>`;

    root.innerHTML = `
      <div class="cs-wrap">
        <!-- 第一部分：资源卡片（按近期消耗严格降序） -->
        <section class="cs-panel" id="cs-sec-resources">
          <div class="cs-head">
            <h2>资源消耗排行</h2>
            <span class="cs-meta-inline">按消耗降序 · 更新 ${esc(String(data.generatedAt || '').slice(0, 16).replace('T', ' '))}</span>
          </div>
          <div class="cs-res-grid">
            ${resources.map((r, idx) => `
              <article class="cs-res-card${idx < 2 ? ' is-top' : ''}" data-resource-id="${esc(r.id)}">
                <div class="cs-res-top">
                  <span class="cs-res-name">${esc(r.name)}</span>
                  <span class="cs-dot-wrap"><i class="cs-dot is-${esc(r.status)}"></i>${esc(r.statusLabel)}</span>
                </div>
                <div class="cs-res-val">
                  <strong>${esc(r.consumedText || r.balanceText)}</strong>
                  <span>${esc(r.consumedLabel || '')}</span>
                </div>
                <div class="cs-res-rem">${esc(r.remainingText || r.balanceText)}</div>
                <div class="cs-bar"><i class="is-${esc(r.progressTone || 'green')}" style="width:${Math.max(0, Math.min(100, Number(r.progressPct) || 0))}%"></i></div>
              </article>
            `).join('')}
          </div>
        </section>

        <!-- 第二部分：资源使用曲线看板（近 3 天 / 近 7 天 / 近 90 天） -->
        <section class="cs-panel" id="cs-sec-trend">
          <div class="cs-head">
            <h2>用量曲线</h2>
            <div class="cs-controls">
              <div class="cs-seg" role="tablist" aria-label="曲线指标">
                <button type="button" data-metric="tokens" class="${metricTab === 'tokens' ? 'is-active' : ''}">Token</button>
                <button type="button" data-metric="flow" class="${metricTab === 'flow' ? 'is-active' : ''}">Flow 积分</button>
                <button type="button" data-metric="cash" class="${metricTab === 'cash' ? 'is-active' : ''}">API 现金</button>
              </div>
              <div class="cs-seg" role="tablist" aria-label="时间范围">
                <button type="button" data-range="3" class="${rangeDays === 3 ? 'is-active' : ''}">近 3 天</button>
                <button type="button" data-range="7" class="${rangeDays === 7 ? 'is-active' : ''}">近 7 天</button>
                <button type="button" data-range="90" class="${rangeDays === 90 ? 'is-active' : ''}">近 90 天</button>
              </div>
            </div>
          </div>
          <div class="cs-chart-kpis">
            ${kpiBarHtml}
            ${sliced.dataStartDate ? `<span class="cs-meta-inline" style="margin-left:auto;">起算 ${esc(sliced.dataStartDate)}</span>` : ''}
          </div>
          ${renderSvgChart(sliced)}
        </section>

        <!-- 第三部分：其他低频工具（默认折叠下沉） -->
        <details class="cs-more" id="cs-sec-other" ${moreOpen ? 'open' : ''}>
          <summary><span>其他工具（模型明细 · 单集核算 · 导出/刷新）</span><span class="cs-meta-inline">${moreOpen ? '收起 ▲' : '展开 ▼'}</span></summary>
          <div class="cs-more-body">
            <div class="cs-tools-bar">
              <button type="button" class="secondary" id="cs-refresh-btn">${loading ? '同步中…' : '刷新数据'}</button>
              <button type="button" class="primary" id="cs-export-btn">导出 JSON</button>
              <label class="secondary" style="cursor:pointer;padding:6px 12px;border:1px solid #d4e3d8;border-radius:8px;font-size:12px;">
                导入快照
                <input type="file" id="cs-import-snapshot" accept="application/json,.json" hidden>
              </label>
            </div>

            <div class="cs-split-2">
              <div class="cs-table-wrap">
                <table class="cs-table">
                  <thead><tr><th>Antigravity 模型</th><th class="num">调用</th><th class="num">总 Token</th></tr></thead>
                  <tbody>
                    ${agModels.slice(0, 8).map(m => `<tr><td><code>${esc(m.model)}</code></td><td class="num">${(m.calls || 0).toLocaleString('zh-CN')}</td><td class="num"><strong>${esc(L.formatTokensCn(m.total))}</strong></td></tr>`).join('') || '<tr><td colspan="3">0</td></tr>'}
                  </tbody>
                </table>
              </div>
              <div class="cs-table-wrap">
                <table class="cs-table">
                  <thead><tr><th>Codex 模型</th><th class="num">轮次</th><th class="num">总 Token</th></tr></thead>
                  <tbody>
                    ${cxModels.slice(0, 8).map(m => `<tr><td><code>${esc(m.model)}</code></td><td class="num">${(m.turns || 0).toLocaleString('zh-CN')}</td><td class="num"><strong>${esc(L.formatTokensCn(m.total))}</strong></td></tr>`).join('') || '<tr><td colspan="3">0</td></tr>'}
                  </tbody>
                </table>
              </div>
            </div>

            <div class="cs-calc-grid">
              <label>模式
                <select id="cs-profile-select">
                  ${L.VIDEO_COST_PROFILES.map(p => `<option value="${esc(p.id)}" ${p.id === calcState.profileId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
                </select>
              </label>
              <label>镜头数
                <input type="number" id="cs-shots-input" min="0" max="30" value="${calc.shots}">
              </label>
              <label>月产量
                <input type="number" id="cs-monthly-input" min="1" max="500" value="${calc.monthlyVideos}">
              </label>
              <label>汇率
                <input type="number" id="cs-rate-input" min="1" max="20" step="0.1" value="${calc.usdToCny}">
              </label>
              <label style="display:flex;align-items:center;gap:6px;padding-bottom:6px;">
                <input type="checkbox" id="cs-tts-check" style="width:auto;" ${calc.includeTts ? 'checked' : ''}> 中文配音 (+¥0.30)
              </label>
            </div>
            <div class="cs-calc-out">
              <span>单集 Flow：<strong>${calc.flowCredits} 积分</strong></span>
              <span>边际现金：<strong>¥${calc.marginalCny.toFixed(2)}</strong></span>
              <span>含订阅摊销：<strong>¥${calc.allInCny.toFixed(2)}</strong></span>
              <span>30 集：<strong>${calc.batch30.flowCredits} 积分 + ¥${calc.batch30.marginalCny.toFixed(2)}</strong></span>
            </div>
          </div>
        </details>
      </div>
    `;

    root.querySelectorAll('[data-range]').forEach(btn => btn.addEventListener('click', () => {
      rangeDays = Number(btn.dataset.range) || 7;
      render();
    }));
    root.querySelectorAll('[data-metric]').forEach(btn => btn.addEventListener('click', () => {
      metricTab = btn.dataset.metric || 'tokens';
      render();
    }));

    const tip = root.querySelector('#cs-chart-tip');
    const hLine = root.querySelector('#cs-hover-line');
    const pts = sliced.points;
    const W = 760, padL = 52, padR = 14, plotW = W - padL - padR;
    root.querySelectorAll('[data-hover-idx]').forEach(rect => {
      rect.addEventListener('mouseenter', () => {
        const idx = Number(rect.dataset.hoverIdx);
        const p = pts[idx];
        if (!p || !tip) return;
        const cx = pts.length <= 1 ? padL + plotW / 2 : padL + (idx / (pts.length - 1)) * plotW;
        if (hLine) {
          hLine.setAttribute('x1', cx.toFixed(1));
          hLine.setAttribute('x2', cx.toFixed(1));
          hLine.hidden = false;
        }
        if (metricTab === 'tokens') {
          tip.innerHTML = `<strong>${esc(p.date)}</strong><br>AG：${esc(L.formatTokensCn(p.agTokens))}<br>Codex：${esc(L.formatTokensCn(p.codexTokens))}`;
        } else if (metricTab === 'flow') {
          tip.innerHTML = `<strong>${esc(p.date)}</strong><br>Flow：${p.flowCredits.toLocaleString('zh-CN')} 积分`;
        } else {
          tip.innerHTML = `<strong>${esc(p.date)}</strong><br>现金：¥${p.apiCashCny.toFixed(2)}`;
        }
        tip.hidden = false;
      });
    });
    root.querySelector('#cs-chart-box')?.addEventListener('mouseleave', () => {
      if (tip) tip.hidden = true;
      if (hLine) hLine.hidden = true;
    });

    root.querySelector('#cs-sec-other')?.addEventListener('toggle', e => {
      moreOpen = Boolean(e.currentTarget.open);
    });

    root.querySelector('#cs-refresh-btn')?.addEventListener('click', () => void refreshFromServer());
    root.querySelector('#cs-export-btn')?.addEventListener('click', () => {
      const payload = {
        format: 'suishouji-consumption-ledger-v2',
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
      if (typeof toast === 'function') toast('已导出 JSON');
    });

    root.querySelector('#cs-profile-select')?.addEventListener('change', e => {
      const nextProf = L.getVideoCostProfile(e.target.value);
      calcState.profileId = nextProf.id;
      calcState.shots = nextProf.defaultShots;
      calcState.includeTts = nextProf.defaultIncludeTts;
      render();
    });
    root.querySelector('#cs-shots-input')?.addEventListener('change', e => { calcState.shots = Number(e.target.value) || 0; render(); });
    root.querySelector('#cs-monthly-input')?.addEventListener('change', e => { calcState.monthlyVideos = Math.max(1, Number(e.target.value) || 60); render(); });
    root.querySelector('#cs-rate-input')?.addEventListener('change', e => { const v = Number(e.target.value); if (v > 0) calcState.usdToCny = v; render(); });
    root.querySelector('#cs-tts-check')?.addEventListener('change', e => { calcState.includeTts = Boolean(e.target.checked); render(); });
    root.querySelector('#cs-import-snapshot')?.addEventListener('change', async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (parsed?.format !== 'ai-usage-snapshot-v1' || !Array.isArray(parsed.providers)) throw new Error('格式无效');
        snapshot = parsed;
        render();
        if (typeof toast === 'function') toast('已导入快照');
      } catch (err) {
        if (typeof toast === 'function') toast('导入失败：' + (err?.message || '格式无效'));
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
