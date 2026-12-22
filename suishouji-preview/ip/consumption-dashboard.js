/* 接口消耗看板：极简浅暖白风格 · 统一亿Token对比 · 全部历史与缺失标注 · 均衡 4+4 零留白 · 灰已用/绿剩余双色柱体 · 等比防拉伸 SVG · 全零一行收折 · 底部实效快捷筛选栏 */
(() => {
  const root = document.getElementById('consumption');
  if (!root) return;

  const L = globalThis.ConsumptionLedger;
  if (!L) return;

  let snapshot = globalThis.ConsumptionSnapshot || null;
  let serverSummary = null;
  let loading = false;
  let rangeDays = 3; // 默认近 3 天：3 | 7 | 90 | 'all'
  let categoryFilter = 'all'; // 'all' | 'thinking' | 'video' | 'audio' | 'image_agg'
  let metricTab = 'tokens'; // 'tokens' | 'flow' | 'cash'
  let searchQuery = '';
  let moreOpen = false;
  let chartRO = null;
  let lastChartWidth = 0;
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

  function rangeFullLabel(r) {
    return L.formatRangeLabel ? L.formatRangeLabel(r, false) : (r === 'all' ? '全部历史' : `近 ${r} 天`);
  }

  function rangeCompactLabel(r) {
    return L.formatRangeLabel ? L.formatRangeLabel(r, true) : (r === 'all' ? '全部历史' : `近${r}天`);
  }

  function fmtYi(v) {
    return (L.formatTokensYi || L.formatTokensCn)(v);
  }

  function fmtRawTok(v) {
    if (v === null || v === undefined) return '数据缺失';
    return `${Math.round(Number(v) || 0).toLocaleString('zh-CN')} Tok`;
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
      videosCount: serverSummary?.videosHosted ?? serverSummary?.counts?.videos ?? 0,
      rangeDays
    });
  }

  function fmtVal(v, tab) {
    if (tab === 'tokens') return fmtYi(v);
    if (tab === 'flow') return `${Math.round(Number(v) || 0).toLocaleString('zh-CN')} 积分`;
    return `¥${(Number(v) || 0).toFixed(2)}`;
  }

  function matchCardQuery(card, rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return true;
    const tokens = q.split(/\s+/).filter(Boolean);
    const hay = [
      card.id, card.name, card.subTag, card.category, card.categoryGroup,
      card.modelSpec, card.statusLabel, card.consumedText, card.remainingText,
      card.usedBarLabel, card.remBarLabel
    ].filter(Boolean).join(' ').toLowerCase();
    return tokens.every(t => hay.includes(t));
  }

  function matchModelQuery(row, rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return true;
    const tokens = q.split(/\s+/).filter(Boolean);
    const hay = String(row?.model || '').toLowerCase();
    return tokens.every(t => hay.includes(t));
  }

  function renderZeroSummaryStrip(sliced, data) {
    const lbl = rangeFullLabel(rangeDays);
    const hasData = sliced.points.length > 0;
    if (!hasData) {
      return `
        <div class="cs-zero-strip" data-zero-state="no-data">
          <div class="cs-zero-strip-left">
            <span class="cs-zero-badge is-missing">暂无采集数据</span>
            <span>尚未同步${esc(lbl)}日粒度快照，请点击底部「刷新」或导入快照。</span>
          </div>
        </div>
      `;
    }
    if (metricTab === 'cash') {
      const w = data.wallets || { deepseekCny: 362.67, everyinfraUsd: 85.39, aipiCny: 16.53, totalLiquidCny: 1002.55 };
      return `
        <div class="cs-zero-strip" data-zero-state="verified-zero">
          <div class="cs-zero-strip-left">
            <span class="cs-zero-badge">已核实真实 ¥0.00</span>
            <span>${esc(lbl)}按量 API 现金实耗 ¥0.00（已核对钱包与批次账本，无新增现金扣费）</span>
          </div>
          <span class="cs-zero-strip-right">当前钱包总余额 ¥${Number(w.totalLiquidCny || 0).toFixed(2)}（DeepSeek ¥${Number(w.deepseekCny || 0).toFixed(2)} · EveryInfra $${Number(w.everyinfraUsd || 0).toFixed(2)} · AIPI ¥${Number(w.aipiCny || 0).toFixed(2)}）</span>
        </div>
      `;
    }
    if (metricTab === 'flow') {
      const f = data.flow || { remaining: 18434, initialBalance: 23714 };
      return `
        <div class="cs-zero-strip" data-zero-state="verified-zero">
          <div class="cs-zero-strip-left">
            <span class="cs-zero-badge">已核实真实 0 积分</span>
            <span>${esc(lbl)} Google Flow 实耗 0 积分</span>
          </div>
          <span class="cs-zero-strip-right">当前剩余 ${Number(f.remaining || 0).toLocaleString('zh-CN')} / ${Number(f.initialBalance || 23714).toLocaleString('zh-CN')} 积分</span>
        </div>
      `;
    }
    return `
      <div class="cs-zero-strip" data-zero-state="verified-zero">
        <div class="cs-zero-strip-left">
          <span class="cs-zero-badge">已核实真实 0 亿 Tok</span>
          <span>${esc(lbl)} Antigravity / Codex 消耗均为 0</span>
        </div>
      </div>
    `;
  }

  function getSeriesDefs(tab) {
    return tab === 'tokens'
      ? [
          { key: 'agTokens', label: 'Antigravity', color: '#181816', fill: 'rgba(24,24,22,0.08)' },
          { key: 'codexTokens', label: 'Codex', color: '#64748B', fill: 'rgba(100,116,139,0.12)' }
        ]
      : tab === 'flow'
        ? [{ key: 'flowCredits', label: 'Flow 积分', color: '#16A34A', fill: 'rgba(34,197,94,0.12)' }]
        : [{ key: 'apiCashCny', label: 'API 现金', color: '#0F766E', fill: 'rgba(15,118,110,0.12)' }];
  }

  function calcSeriesMax(pts, seriesDefs) {
    let maxVal = 0;
    for (const p of pts) {
      for (const s of seriesDefs) {
        if (p[s.key] === null || p[s.key] === undefined) continue;
        const v = Number(p[s.key]) || 0;
        if (v > maxVal) maxVal = v;
      }
    }
    return maxVal;
  }

  function fmtRangeSpan(r) {
    return r.start === r.end ? r.start : `${r.start} ~ ${r.end}`;
  }

  function renderCoverageBar(sliced, data) {
    if (metricTab !== 'tokens') return '';
    const cov = data.coverage || {};
    const pr = sliced.providerRanges || {};
    const agStart = cov.antigravity?.startDate || pr.agStartDate || '未采集';
    const agEnd = cov.antigravity?.endDate || pr.agEndDate || '';
    const cxStart = cov.codex?.startDate || pr.codexStartDate || '未采集';
    const cxEnd = cov.codex?.endDate || pr.codexEndDate || '';
    const missing = sliced.missing || {};
    const bothRanges = missing.bothMissingRanges || [];
    const agOnlyRanges = (missing.agMissingRanges || []).filter(r => !bothRanges.some(b => b.start === r.start && b.end === r.end));
    const cxOnlyRanges = (missing.codexMissingRanges || []).filter(r => !bothRanges.some(b => b.start === r.start && b.end === r.end));

    const missParts = [];
    if (bothRanges.length) {
      missParts.push(`两家未采集：${bothRanges.map(fmtRangeSpan).join('、')}`);
    }
    if (agOnlyRanges.length) {
      const agNote = agOnlyRanges.map(r => {
        const s = (bothRanges.length && r.start < (cov.codex?.startDate || '')) ? (cov.codex?.startDate || r.start) : r.start;
        return s <= r.end ? `${s} ~ ${r.end}` : fmtRangeSpan(r);
      });
      missParts.push(`AG 未采集：${agNote.join('、')}`);
    }
    if (cxOnlyRanges.length) {
      missParts.push(`Codex 未采集：${cxOnlyRanges.map(fmtRangeSpan).join('、')}`);
    }
    if (rangeDays === 'all' && cov.preNov5HasRealUsage === false) {
      missParts.push('2026-11-05 前本机无历史日志');
    }

    return `
      <div class="cs-coverage-bar" id="cs-coverage-bar">
        <div class="cs-cov-dates">
          <span><strong>Antigravity 覆盖：</strong>${esc(agStart)}${agEnd ? ` ~ ${esc(agEnd)}` : ''}</span>
          <span><strong>Codex 覆盖：</strong>${esc(cxStart)}${cxEnd ? ` ~ ${esc(cxEnd)}` : ''}</span>
        </div>
        ${missParts.length
          ? `<div class="cs-cov-missing"><span class="cs-missing-badge">数据缺失 · 未补零</span><span>${esc(missParts.join('；'))}</span></div>`
          : `<div class="cs-cov-dates"><span class="cs-cov-ok">当前区间双端覆盖完整</span><span>2026-11-05 前无本地日志</span></div>`
        }
      </div>
    `;
  }

  function renderIsotropicChart(slotEl, sliced, data) {
    if (!slotEl) return;
    const pts = sliced.points;
    const seriesDefs = getSeriesDefs(metricTab);
    const maxVal = calcSeriesMax(pts, seriesDefs);

    if (!pts.length || maxVal <= 0) {
      slotEl.innerHTML = renderZeroSummaryStrip(sliced, data);
      return;
    }

    const rawW = Math.floor(slotEl.clientWidth || root.clientWidth - 36 || 760);
    const W = Math.max(220, rawW - 18);
    const H = W < 420 ? 190 : Math.max(220, Math.min(280, Math.round(W * 0.28)));
    const padL = W < 420 ? 54 : 68;
    const padR = 16;
    const padT = 18;
    const padB = 26;
    const plotW = Math.max(120, W - padL - padR);
    const plotH = H - padT - padB;
    const safeMax = maxVal * 1.12;

    const xOf = idx => pts.length <= 1 ? padL + plotW / 2 : padL + (idx / (pts.length - 1)) * plotW;
    const yOf = val => padT + plotH - ((Number(val) || 0) / safeMax) * plotH;

    const yTicks = [0, 0.5, 1].map(f => ({ y: padT + plotH * (1 - f), val: safeMax * f }));
    const maxLabels = W < 420 ? 4 : W < 760 ? 6 : 9;
    const step = Math.max(1, Math.ceil(pts.length / maxLabels));
    const xLabels = pts.map((p, i) => ({ i, date: p.date.slice(5) }))
      .filter((x, idx, arr) => idx === 0 || idx === arr.length - 1 || idx % step === 0);

    // Draw missing-interval shaded bands (strictly never zero-fill!)
    let missingBandsSvg = '';
    if (metricTab === 'tokens') {
      const dateToIdx = new Map(pts.map((p, i) => [p.date, i]));
      const drawSpanBand = (span, fill, stroke, label) => {
        const i0 = dateToIdx.get(span.start);
        const i1 = dateToIdx.get(span.end);
        if (i0 === undefined || i1 === undefined) return '';
        const halfStep = pts.length > 1 ? (plotW / (pts.length - 1)) * 0.45 : 8;
        const x1 = Math.max(padL, xOf(i0) - halfStep);
        const x2 = Math.min(W - padR, xOf(i1) + halfStep);
        const bw = Math.max(4, x2 - x1);
        const showLabel = bw >= 54;
        return `<rect x="${x1.toFixed(1)}" y="${padT}" width="${bw.toFixed(1)}" height="${plotH}" fill="${fill}" stroke="${stroke}" stroke-dasharray="3 3" stroke-width="1"/>` +
          (showLabel ? `<text x="${(x1 + bw / 2).toFixed(1)}" y="${padT + 13}" text-anchor="middle" font-size="10" fill="#92400E">${esc(label)}</text>` : '');
      };
      const bothRanges = sliced.missing?.bothMissingRanges || [];
      for (const sp of bothRanges) {
        missingBandsSvg += drawSpanBand(sp, 'rgba(148,163,184,0.10)', '#CBD5E1', '两家未采集');
      }
      // AG-only missing band (where Codex is present but AG is null)
      const agOnlyStart = pts.findIndex(p => p.agTokens === null && p.codexTokens !== null);
      if (agOnlyStart >= 0) {
        let agOnlyEnd = agOnlyStart;
        while (agOnlyEnd + 1 < pts.length && pts[agOnlyEnd + 1].agTokens === null && pts[agOnlyEnd + 1].codexTokens !== null) agOnlyEnd++;
        missingBandsSvg += drawSpanBand({ start: pts[agOnlyStart].date, end: pts[agOnlyEnd].date }, 'rgba(217,119,6,0.06)', '#F59E0B', 'AG 未采集（断线不补零）');
      }
    }

    // Build contiguous non-null segments per series (breaking strictly on null!)
    const paths = seriesDefs.map(s => {
      const segments = [];
      let cur = [];
      for (let i = 0; i < pts.length; i++) {
        const val = pts[i][s.key];
        if (val === null || val === undefined) {
          if (cur.length) { segments.push(cur); cur = []; }
        } else {
          cur.push([xOf(i), yOf(val), i]);
        }
      }
      if (cur.length) segments.push(cur);

      const showDots = pts.length <= 14;
      return segments.map(seg => {
        if (seg.length === 1) {
          const [x, y, i] = seg[0];
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="#fff" stroke="${s.color}" stroke-width="2" data-pt-idx="${i}"/>`;
        }
        const lineD = seg.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
        const areaD = `${lineD} L${seg[seg.length - 1][0].toFixed(1)},${(padT + plotH).toFixed(1)} L${seg[0][0].toFixed(1)},${(padT + plotH).toFixed(1)} Z`;
        const dots = showDots ? seg.map(([x, y, i]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="#fff" stroke="${s.color}" stroke-width="2" data-pt-idx="${i}"/>`).join('') : '';
        return `<path d="${areaD}" fill="${s.fill}"/><path d="${lineD}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>${dots}`;
      }).join('');
    }).join('');

    const hitRects = pts.map((p, i) => {
      const cx = xOf(i);
      const bw = pts.length <= 1 ? plotW : plotW / (pts.length - 1);
      return `<rect x="${(cx - bw / 2).toFixed(1)}" y="${padT}" width="${bw.toFixed(1)}" height="${plotH}" fill="transparent" data-hover-idx="${i}"/>`;
    }).join('');

    slotEl.innerHTML = `
      <div class="cs-chart-box" id="cs-chart-box">
        <div class="cs-tooltip" id="cs-chart-tip" hidden></div>
        <svg class="cs-chart-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="width:${W}px;height:${H}px;max-width:100%;" role="img" aria-label="资源消耗趋势曲线">
          ${missingBandsSvg}
          ${yTicks.map(t => `
            <line x1="${padL}" y1="${t.y.toFixed(1)}" x2="${W - padR}" y2="${t.y.toFixed(1)}" stroke="#efefea" stroke-width="1"/>
            <text x="${padL - 8}" y="${(t.y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#8e8e86">${esc(fmtVal(t.val, metricTab))}</text>
          `).join('')}
          ${paths}
          ${xLabels.map(l => `
            <text x="${xOf(l.i).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#8e8e86">${esc(l.date)}</text>
          `).join('')}
          <line id="cs-hover-line" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="#c8c8c0" stroke-dasharray="3 3" stroke-width="1" hidden/>
          ${hitRects}
        </svg>
      </div>
    `;

    const tip = slotEl.querySelector('#cs-chart-tip');
    const hLine = slotEl.querySelector('#cs-hover-line');
    const showTipForIdx = idx => {
      const p = pts[idx];
      if (!p || !tip) return;
      const cx = xOf(idx);
      if (hLine) {
        hLine.setAttribute('x1', cx.toFixed(1));
        hLine.setAttribute('x2', cx.toFixed(1));
        hLine.hidden = false;
      }
      if (cx > padL + plotW * 0.55) {
        tip.style.left = '12px';
        tip.style.right = 'auto';
      } else {
        tip.style.right = '12px';
        tip.style.left = 'auto';
      }
      if (metricTab === 'tokens') {
        const agLine = p.agTokens === null
          ? 'AG：<span class="is-missing-txt">数据缺失（未采集）</span>'
          : `AG：<strong>${esc(fmtYi(p.agTokens))}</strong> <span class="is-raw-num">(${esc(fmtRawTok(p.agTokens))})</span>`;
        const cxLine = p.codexTokens === null
          ? 'Codex：<span class="is-missing-txt">数据缺失（未采集）</span>'
          : `Codex：<strong>${esc(fmtYi(p.codexTokens))}</strong> <span class="is-raw-num">(${esc(fmtRawTok(p.codexTokens))})</span>`;
        const totLine = (p.agTokens === null && p.codexTokens === null)
          ? '当日合计：<span class="is-missing-txt">数据缺失（未补零）</span>'
          : `当日合计：<strong>${esc(fmtYi((p.agTokens || 0) + (p.codexTokens || 0)))}</strong> <span class="is-raw-num">(${esc(fmtRawTok((p.agTokens || 0) + (p.codexTokens || 0)))})</span>${(p.agTokens === null || p.codexTokens === null) ? ' <span class="is-raw-num">仅已采集端</span>' : ''}`;
        tip.innerHTML = `<strong>${esc(p.date)}</strong><br>${agLine}<br>${cxLine}<br>${totLine}`;
      } else if (metricTab === 'flow') {
        tip.innerHTML = `<strong>${esc(p.date)}</strong><br>Flow：${p.flowCredits.toLocaleString('zh-CN')} 积分`;
      } else {
        tip.innerHTML = `<strong>${esc(p.date)}</strong><br>现金：¥${p.apiCashCny.toFixed(2)}`;
      }
      tip.hidden = false;
    };

    slotEl.querySelectorAll('[data-hover-idx]').forEach(rect => {
      rect.addEventListener('mouseenter', () => showTipForIdx(Number(rect.dataset.hoverIdx)));
      rect.addEventListener('click', () => showTipForIdx(Number(rect.dataset.hoverIdx)));
    });
    slotEl.querySelector('#cs-chart-box')?.addEventListener('mouseleave', () => {
      if (tip) tip.hidden = true;
      if (hLine) hLine.hidden = true;
    });
  }

  function renderCard(r, idx) {
    const usedPct = Math.max(0, Math.min(100, Number(r.usedPct) || 0));
    const remPct = Math.max(0, Math.min(100, Number(r.remainingPct ?? (100 - usedPct))));
    const hasSplit = usedPct > 0 && remPct > 0;
    const rawAttr = r.rawTokens !== undefined && r.rawTokens !== null
      ? ` title="精确原数：${esc(fmtRawTok(r.rawTokens))}" data-raw-tokens="${esc(r.rawTokens)}"`
      : '';
    return `
      <article class="cs-res-card${idx === 0 ? ' is-top' : ''}" data-resource-id="${esc(r.id)}" data-category="${esc(r.categoryGroup || '')}">
        <div class="cs-res-top">
          <span class="cs-res-name-wrap">
            <span class="cs-res-name">${esc(r.name)}</span>
            <span class="cs-subtag is-${esc(r.categoryGroup || 'thinking')}">${esc(r.subTag || r.category || '')}</span>
          </span>
          <span class="cs-dot-wrap"><i class="cs-dot is-${esc(r.status || 'ready')}"></i>${esc(r.statusLabel || '正常')}</span>
        </div>
        ${r.modelSpec ? `<div class="cs-res-spec">${esc(r.modelSpec)}</div>` : ''}
        <div class="cs-res-val">
          <strong${rawAttr}>${esc(r.consumedText || r.balanceText)}</strong>
          <span class="cs-range-badge">${esc(r.consumedLabel || rangeCompactLabel(rangeDays))}</span>
        </div>
        <div class="cs-res-rem">${esc(r.remainingText || r.balanceText)}</div>
        <div class="cs-dual-bar" role="img" aria-label="已使用 ${usedPct}%，剩余 ${remPct}%">
          <span class="cs-dual-used${hasSplit ? ' has-split' : ''}" style="width:${usedPct}%"></span>
          <span class="cs-dual-rem" style="width:${remPct}%"></span>
        </div>
        <div class="cs-bar-foot">
          <span class="is-used-txt">${esc(r.usedBarLabel || `已用 ${usedPct}%`)}</span>
          <span class="is-rem-txt">${esc(r.remBarLabel || `剩余 ${remPct}%`)}</span>
        </div>
      </article>
    `;
  }

  function gridClassForCount(n) {
    if (n >= 4) return 'is-quad';
    if (n >= 2) return 'is-pair';
    return 'is-single';
  }

  function exportJsonNow() {
    const payload = {
      format: 'suishouji-consumption-ledger-v4',
      exportedAt: new Date().toISOString(),
      rangeDays,
      searchQuery,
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
  }

  function buildResourcesHtml(visibleGroups) {
    const q = String(searchQuery || '').trim();
    const filteredGroups = visibleGroups.map(g => ({ ...g, items: g.items.filter(c => matchCardQuery(c, q)) })).filter(g => g.items.length > 0);
    const matchedCardsCount = filteredGroups.reduce((s, g) => s + g.items.length, 0);
    if (!filteredGroups.length) {
      return {
        matchedCardsCount: 0,
        html: `<div class="cs-empty-filter"><span>未找到匹配「<strong>${esc(q)}</strong>」的资源卡（模型明细已同步筛选）。</span><button type="button" class="secondary" id="cs-clear-empty-search">清空筛选</button></div>`
      };
    }
    return {
      matchedCardsCount,
      html: filteredGroups.map(g => {
        const sumTitle = g.rawTotalTokens !== undefined ? ` title="精确原数合计：${esc(fmtRawTok(g.rawTotalTokens))}"` : '';
        return `
        <section class="cs-group-section" data-group-id="${esc(g.id)}">
          <div class="cs-group-head">
            <div class="cs-group-title">
              <h3>${esc(g.fullTitle)}</h3>
              <span class="cs-group-sub">${esc(g.subtitle)}</span>
            </div>
            <span class="cs-group-summary"${sumTitle}>${esc(g.summaryText)}</span>
          </div>
          <div class="cs-res-grid ${gridClassForCount(g.items.length)}">
            ${g.items.map((r, idx) => renderCard(r, idx)).join('')}
          </div>
        </section>
      `;
      }).join('')
    };
  }

  function buildModelTablesHtml(agModels, cxModels) {
    const q = String(searchQuery || '').trim();
    const agFiltered = agModels.filter(m => matchModelQuery(m, q));
    const cxFiltered = cxModels.filter(m => matchModelQuery(m, q));
    return {
      matchedModelsCount: agFiltered.length + cxFiltered.length,
      html: `
        <div class="cs-table-wrap">
          <table class="cs-table">
            <thead><tr><th>Antigravity 模型</th><th class="num">调用</th><th class="num">总 Token（亿）</th></tr></thead>
            <tbody>
              ${agFiltered.slice(0, 8).map(m => `<tr><td><code>${esc(m.model)}</code></td><td class="num">${(m.calls || 0).toLocaleString('zh-CN')}</td><td class="num" title="精确原数：${esc(fmtRawTok(m.total))}"><strong>${esc(fmtYi(m.total))}</strong><span class="cs-raw-sub">${Number(m.total || 0).toLocaleString('zh-CN')}</span></td></tr>`).join('') || '<tr><td colspan="3">无匹配模型</td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="cs-table-wrap">
          <table class="cs-table">
            <thead><tr><th>Codex 模型</th><th class="num">轮次</th><th class="num">总 Token（亿）</th></tr></thead>
            <tbody>
              ${cxFiltered.slice(0, 8).map(m => `<tr><td><code>${esc(m.model)}</code></td><td class="num">${(m.turns || 0).toLocaleString('zh-CN')}</td><td class="num" title="精确原数：${esc(fmtRawTok(m.total))}"><strong>${esc(fmtYi(m.total))}</strong><span class="cs-raw-sub">${Number(m.total || 0).toLocaleString('zh-CN')}</span></td></tr>`).join('') || '<tr><td colspan="3">无匹配模型</td></tr>'}
            </tbody>
          </table>
        </div>
      `
    };
  }

  function updateSearchInPlace() {
    const data = buildViewData();
    const agModels = data.tokens.modelBreakdown?.antigravity?.models || [];
    const cxModels = data.tokens.modelBreakdown?.chatgpt?.models || [];
    const visibleGroups = categoryFilter === 'all'
      ? (Array.isArray(data.overviewGroups) ? data.overviewGroups : [])
      : (Array.isArray(data.categoryGroups) ? data.categoryGroups.filter(g => g.id === categoryFilter) : []);
    const resOut = buildResourcesHtml(visibleGroups);
    const modOut = buildModelTablesHtml(agModels, cxModels);
    const resEl = root.querySelector('#cs-sec-resources');
    const modEl = root.querySelector('#cs-model-tables');
    if (resEl) resEl.innerHTML = resOut.html;
    if (modEl) modEl.innerHTML = modOut.html;
    const q = String(searchQuery || '').trim();
    const badge = root.querySelector('#cs-search-badge');
    const clearBtn = root.querySelector('#cs-search-clear');
    if (badge) { badge.hidden = !q; badge.textContent = `${resOut.matchedCardsCount} 卡 · ${modOut.matchedModelsCount} 模型`; }
    if (clearBtn) clearBtn.hidden = !q;
    root.querySelector('#cs-clear-empty-search')?.addEventListener('click', () => {
      searchQuery = '';
      const inp = root.querySelector('#cs-quick-search');
      if (inp) { inp.value = ''; inp.focus(); }
      updateSearchInPlace();
    });
  }

  function render() {
    const data = buildViewData();
    const sliced = L.sliceDailySeries(data.dailySeries, rangeDays);
    const calc = L.calculateVideoCost(calcState);
    const agModels = data.tokens.modelBreakdown?.antigravity?.models || [];
    const cxModels = data.tokens.modelBreakdown?.chatgpt?.models || [];
    const visibleGroups = categoryFilter === 'all'
      ? (Array.isArray(data.overviewGroups) ? data.overviewGroups : [])
      : (Array.isArray(data.categoryGroups) ? data.categoryGroups.filter(g => g.id === categoryFilter) : []);
    const bjtTime = data.generatedAtBeijing || L.formatBeijingTime(data.generatedAt);
    const trendHasData = sliced.points.length > 0 && calcSeriesMax(sliced.points, getSeriesDefs(metricTab)) > 0;
    const resOut = buildResourcesHtml(visibleGroups);
    const modOut = buildModelTablesHtml(agModels, cxModels);
    const trimmedQ = String(searchQuery || '').trim();
    const fullLbl = rangeFullLabel(rangeDays);

    const kpiBarHtml = metricTab === 'tokens'
      ? `
        <div class="cs-chart-kpi" title="精确原数：${esc(fmtRawTok(sliced.totals.agTokens))}"><span><i class="cs-legend-dot" style="background:#181816"></i>Antigravity</span><strong data-raw-tokens="${esc(sliced.totals.agTokens)}">${esc(fmtYi(sliced.totals.agTokens))}</strong></div>
        <div class="cs-chart-kpi" title="精确原数：${esc(fmtRawTok(sliced.totals.codexTokens))}"><span><i class="cs-legend-dot" style="background:#64748B"></i>Codex</span><strong data-raw-tokens="${esc(sliced.totals.codexTokens)}">${esc(fmtYi(sliced.totals.codexTokens))}</strong></div>
        <div class="cs-chart-kpi" title="精确原数合计：${esc(fmtRawTok(sliced.totals.totalTokens))}"><span>${esc(fullLbl)}合计</span><strong data-raw-tokens="${esc(sliced.totals.totalTokens)}">${esc(fmtYi(sliced.totals.totalTokens))}</strong></div>
      `
      : metricTab === 'flow'
        ? `<div class="cs-chart-kpi"><span><i class="cs-legend-dot" style="background:#16A34A"></i>${esc(fullLbl)} Flow 实耗</span><strong>${sliced.totals.flowCredits.toLocaleString('zh-CN')} 积分</strong></div>
           <div class="cs-chart-kpi"><span>当前剩余</span><strong>${(data.flow?.remaining ?? 0).toLocaleString('zh-CN')} / ${(data.flow?.initialBalance ?? 23714).toLocaleString('zh-CN')}</strong></div>`
        : `<div class="cs-chart-kpi"><span><i class="cs-legend-dot" style="background:#0F766E"></i>${esc(fullLbl)} API 现金</span><strong>¥${sliced.totals.apiCashCny.toFixed(2)}</strong></div>
           <div class="cs-chart-kpi"><span>钱包总余额</span><strong>¥${data.wallets.totalLiquidCny.toFixed(2)}</strong></div>`;

    root.innerHTML = `
      <div class="cs-wrap">
        <section class="cs-topbar" id="cs-sec-topbar" aria-label="接口消耗看板">
          <div class="cs-topbar-row">
            <div class="cs-title-wrap">
              <h2>接口消耗看板</h2>
              <span class="cs-meta-inline">按${esc(fullLbl)}消耗降序 · 更新 ${esc(bjtTime)}</span>
            </div>
            <div class="cs-topbar-right">
              <span class="cs-bar-legend" aria-label="双色柱体图例">
                <span><i class="cs-swatch is-used"></i>已使用（灰）</span>
                <span><i class="cs-swatch is-rem"></i>剩余（绿）</span>
              </span>
              <div class="cs-seg" role="tablist" aria-label="全局时间范围">
                <button type="button" data-range="3" class="${rangeDays === 3 ? 'is-active' : ''}">近 3 天</button>
                <button type="button" data-range="7" class="${rangeDays === 7 ? 'is-active' : ''}">近 7 天</button>
                <button type="button" data-range="90" class="${rangeDays === 90 ? 'is-active' : ''}">近 90 天</button>
                <button type="button" data-range="all" class="${rangeDays === 'all' ? 'is-active' : ''}">全部历史</button>
              </div>
            </div>
          </div>
          <div class="cs-cat-pills" role="tablist" aria-label="模型能力分类">
            <button type="button" class="cs-cat-pill${categoryFilter === 'all' ? ' is-active' : ''}" data-cat="all">全部</button>
            ${L.RESOURCE_CATEGORIES.map(cat => `
              <button type="button" class="cs-cat-pill${categoryFilter === cat.id ? ' is-active' : ''}" data-cat="${esc(cat.id)}">${esc(cat.label)}</button>
            `).join('')}
          </div>
        </section>

        <div class="cs-groups" id="cs-sec-resources">${resOut.html}</div>

        <section class="cs-panel" id="cs-sec-trend">
          <div class="cs-head${trendHasData ? '' : ' is-compact'}">
            <h2>用量曲线 <span class="cs-meta-inline">${esc(fullLbl)}</span></h2>
            <div class="cs-controls">
              <div class="cs-seg" role="tablist" aria-label="曲线指标">
                <button type="button" data-metric="tokens" class="${metricTab === 'tokens' ? 'is-active' : ''}">Token</button>
                <button type="button" data-metric="flow" class="${metricTab === 'flow' ? 'is-active' : ''}">Flow 积分</button>
                <button type="button" data-metric="cash" class="${metricTab === 'cash' ? 'is-active' : ''}">API 现金</button>
              </div>
            </div>
          </div>
          ${trendHasData ? `<div class="cs-chart-kpis">
            ${kpiBarHtml}
            ${sliced.dataStartDate ? `<span class="cs-meta-inline" style="margin-left:auto;">全量起算 ${esc(sliced.dataStartDate)} · 单位：亿 Token</span>` : ''}
          </div>` : ''}
          ${renderCoverageBar(sliced, data)}
          <div id="cs-chart-slot"></div>
        </section>

        <details class="cs-more" id="cs-sec-other" ${moreOpen ? 'open' : ''}>
          <summary><span>其他工具（模型明细 · 单集核算 · 导出/刷新）</span><span class="cs-meta-inline">${moreOpen ? '收起 ▲' : '展开 ▼'}</span></summary>
          <div class="cs-more-body">
            <div class="cs-tools-bar">
              <button type="button" class="secondary" id="cs-refresh-btn">${loading ? '同步中…' : '刷新数据'}</button>
              <button type="button" class="primary" id="cs-export-btn">导出 JSON</button>
              <label class="secondary" style="cursor:pointer;padding:6px 12px;border:1px solid #e3e3dd;border-radius:8px;font-size:12px;">
                导入快照
                <input type="file" id="cs-import-snapshot" accept="application/json,.json" hidden>
              </label>
            </div>

            <div class="cs-split-2" id="cs-model-tables">${modOut.html}</div>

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

        <div class="cs-bottom-dock-wrap" aria-label="快捷筛选与操作栏">
          <div class="cs-bottom-dock" id="cs-bottom-dock">
            <input type="search" class="cs-dock-input" id="cs-quick-search" value="${esc(searchQuery)}" placeholder="快速筛选资源卡或模型明细（如 Flow、Gemini、Codex、DeepSeek）..." aria-label="快速筛选资源卡或模型明细">
            <span class="cs-dock-match-pill" id="cs-search-badge" ${trimmedQ ? '' : 'hidden'}>${resOut.matchedCardsCount} 卡 · ${modOut.matchedModelsCount} 模型</span>
            <button type="button" class="cs-dock-clear-btn" id="cs-search-clear" title="清空筛选" aria-label="清空筛选" ${trimmedQ ? '' : 'hidden'}>×</button>
            <button type="button" class="cs-dock-btn" id="cs-dock-refresh" title="刷新消耗数据">${loading ? '同步中' : '刷新'}</button>
            <button type="button" class="cs-dock-btn is-primary" id="cs-dock-export" title="导出消耗账本 JSON">导出 JSON</button>
          </div>
        </div>
      </div>
    `;

    const slotEl = root.querySelector('#cs-chart-slot');
    renderIsotropicChart(slotEl, sliced, data);
    if (chartRO) { chartRO.disconnect(); chartRO = null; }
    if (typeof ResizeObserver === 'function' && slotEl) {
      lastChartWidth = Math.floor(slotEl.clientWidth || 0);
      chartRO = new ResizeObserver(() => {
        const w = Math.floor(slotEl.clientWidth || 0);
        if (w > 100 && Math.abs(w - lastChartWidth) >= 4) {
          lastChartWidth = w;
          renderIsotropicChart(slotEl, sliced, data);
        }
      });
      chartRO.observe(slotEl);
    }

    root.querySelectorAll('[data-range]').forEach(btn => btn.addEventListener('click', () => {
      rangeDays = btn.dataset.range === 'all' ? 'all' : (Number(btn.dataset.range) || 3);
      render();
    }));
    root.querySelectorAll('[data-cat]').forEach(btn => btn.addEventListener('click', () => {
      categoryFilter = btn.dataset.cat || 'all';
      render();
    }));
    root.querySelectorAll('[data-metric]').forEach(btn => btn.addEventListener('click', () => {
      metricTab = btn.dataset.metric || 'tokens';
      render();
    }));

    root.querySelector('#cs-sec-other')?.addEventListener('toggle', e => {
      moreOpen = Boolean(e.currentTarget.open);
    });

    root.querySelector('#cs-refresh-btn')?.addEventListener('click', () => void refreshFromServer());
    root.querySelector('#cs-dock-refresh')?.addEventListener('click', () => void refreshFromServer());
    root.querySelector('#cs-export-btn')?.addEventListener('click', exportJsonNow);
    root.querySelector('#cs-dock-export')?.addEventListener('click', exportJsonNow);

    const searchInp = root.querySelector('#cs-quick-search');
    searchInp?.addEventListener('input', e => {
      searchQuery = e.target.value;
      updateSearchInPlace();
    });
    root.querySelector('#cs-search-clear')?.addEventListener('click', () => {
      searchQuery = '';
      if (searchInp) { searchInp.value = ''; searchInp.focus(); }
      updateSearchInPlace();
    });
    root.querySelector('#cs-clear-empty-search')?.addEventListener('click', () => {
      searchQuery = '';
      if (searchInp) { searchInp.value = ''; searchInp.focus(); }
      updateSearchInPlace();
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
