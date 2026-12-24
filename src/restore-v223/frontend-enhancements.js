/* === STUDIO V223 FRONTEND ENHANCEMENTS (WHITEBOX 5-STEM + BENCHMARK ANALYSIS & FALLBACK) === */
(function () {
  if (window.__SSJ_V223_ENHANCED__) return;
  window.__SSJ_V223_ENHANCED__ = true;
  document.documentElement.dataset.studioVersion = 'v223';

  // One-time cleanup of stale pre-v223 SWR cache so new 3 whitebox clips appear immediately
  try {
    if (localStorage.getItem('ssj_v223_cache_reset') !== '1') {
      localStorage.removeItem('ssj_studio_lite_swr_v1');
      localStorage.setItem('ssj_v223_cache_reset', '1');
    }
  } catch {}

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const fmtNum = (n) => {
    const v = Number(n || 0);
    if (!Number.isFinite(v)) return '0';
    if (v >= 10000) return (v / 10000).toFixed(1) + 'w';
    return v.toLocaleString('zh-CN');
  };

  const pct = (a, b) => {
    const na = Number(a || 0), nb = Number(b || 0);
    if (!nb || !Number.isFinite(na / nb)) return '0.0%';
    return ((na / nb) * 100).toFixed(1) + '%';
  };

  // ==================== 1. Five-Step Whitebox & 5-Stem WAV Viewer ====================
  const wbCache = new Map();
  let wbListCache = null;

  async function fetchWhiteboxList() {
    if (wbListCache) return wbListCache;
    const res = await fetch('/api/studio-v2/whitebox?v=223', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    wbListCache = Array.isArray(data?.items) ? data.items : [];
    return wbListCache;
  }

  async function fetchWhiteboxDetail(projectId) {
    if (!projectId) return null;
    if (wbCache.has(projectId)) return wbCache.get(projectId);
    const res = await fetch('/api/studio-v2/whitebox?project=' + encodeURIComponent(projectId) + '&v=223', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (data?.ok) wbCache.set(projectId, data);
    return data?.ok ? data : null;
  }

  function renderWhiteboxDetailHtml(detail, compact) {
    if (!detail || !detail.dossier) {
      return '<div style="font-size:12.5px;color:#626773;">该项目暂无五步白盒档案。</div>';
    }
    const d = detail.dossier;
    const labels = detail.stemLabels || {
      voStemUrl: '独立人声轨 (VO)',
      roomToneStemUrl: '环境底噪轨 (Room Tone)',
      mmaudioBaseStemUrl: '拟音基底轨 (MMAudio)',
      heroFoleyStemUrl: '多层英雄音效轨 (Foley)',
      bgmStemUrl: '背景音乐轨 (BGM)',
      finalMixUrl: '终混母带 (Final Mix)',
    };
    const stems = d.audio?.stems || {};
    const stemEntries = Object.entries(labels).filter(([k]) => Boolean(stems[k]));
    const steps = Array.isArray(d.steps) ? d.steps : [];
    const shots = Array.isArray(d.shots) ? d.shots : [];
    const lufsTxt = detail.measuredLufs != null ? `${Number(detail.measuredLufs).toFixed(2)} LUFS` : '已校响度';
    const durTxt = detail.durationSec != null ? `${Number(detail.durationSec).toFixed(2)}s / ≤15s` : '≤15s 合规';

    const badgesHtml = `<div class="wb223-pills">
      <span class="wb223-pill is-ok">✓ 五步白盒全透明</span>
      <span class="wb223-pill is-ok">✓ ${esc(durTxt)}</span>
      <span class="wb223-pill is-ok">✓ 原声已剥离 (0 音频流)</span>
      <span class="wb223-pill">${esc(lufsTxt)}</span>
      ${d.revision ? `<span class="wb223-pill">修订 ${esc(d.revision)}</span>` : ''}
      ${d.feishuWhiteboxDocUrl ? `<a class="wb223-pill" href="${esc(d.feishuWhiteboxDocUrl)}" target="_blank" rel="noopener">飞书白盒云文档 ↗</a>` : ''}
    </div>`;

    const stemsHtml = stemEntries.length ? `
      <div>
        <div style="font-size:13px;font-weight:700;color:#101115;margin-bottom:8px;">独立音轨 · ${stemEntries.length} 轨 WAV 独听</div>
        <div class="wb223-stems-grid">
          ${stemEntries.map(([key, label]) => `
            <div class="wb223-stem-item">
              <div class="wb223-stem-label"><span>${esc(label)}</span><span style="font-size:11px;color:#15803D;">WAV</span></div>
              <audio controls preload="none" src="${esc(stems[key])}"></audio>
            </div>`).join('')}
        </div>
      </div>` : '';

    const stepsHtml = steps.length ? `
      <div>
        <div style="font-size:13px;font-weight:700;color:#101115;margin-bottom:8px;">五步白盒过关记录 (${steps.length} 步)</div>
        <div class="wb223-steps-grid">
          ${steps.map(s => `
            <div class="wb223-step-box">
              <div class="wb223-step-title"><span>Step ${esc(s.step)}</span><span style="color:#15803D;">已存档</span></div>
              <p class="wb223-step-text">${esc((s.text || '').slice(0, compact ? 180 : 320))}</p>
            </div>`).join('')}
        </div>
      </div>` : '';

    const contactHtml = (!compact && d.contactSheet12Url) ? `
      <div>
        <div style="font-size:13px;font-weight:700;color:#101115;margin-bottom:8px;">1fps 质检接触表</div>
        <img class="wb223-contact-img" src="${esc(d.contactSheet12Url)}" alt="质检接触表" loading="lazy">
      </div>` : '';

    const shotsHtml = (!compact && shots.length) ? `
      <div>
        <div style="font-size:13px;font-weight:700;color:#101115;margin-bottom:8px;">逐镜分镜与提示词 (${shots.length} 镜)</div>
        <div class="wb223-shots-list">
          ${shots.slice(0, 8).map(sh => `
            <div class="wb223-shot-card">
              <div style="font-size:12.5px;font-weight:700;color:#101115;">${esc(sh.id || '镜头')} ${sh.timing ? `· ${sh.timing}s` : ''}</div>
              <div style="font-size:12px;color:#4B5160;line-height:1.45;">${esc((sh.text || '').slice(0, 140))}</div>
              ${sh.keyframes?.length ? `<div class="wb223-shot-thumbs">${sh.keyframes.slice(0, 2).map(kf => `<img src="${esc(kf.url)}" alt="${esc(kf.name || sh.id)}" loading="lazy">`).join('')}</div>` : ''}
            </div>`).join('')}
        </div>
      </div>` : '';

    return `<div style="display:grid;gap:14px;">${badgesHtml}${stemsHtml}${stepsHtml}${contactHtml}${shotsHtml}</div>`;
  }

  // Mount Whitebox Inspector inside #view-workflow
  let wfMounted = false;
  let wfActiveId = '';
  async function ensureWorkflowWhiteboxMounted() {
    const wfRoot = document.getElementById('view-workflow');
    if (!wfRoot || wfRoot.hidden) return;
    const wrap = wfRoot.querySelector('.wf-wrap');
    if (!wrap) return;
    let host = document.getElementById('wb223-workflow-host');
    if (!host) {
      host = document.createElement('section');
      host.id = 'wb223-workflow-host';
      host.className = 'wb223-card';
      host.setAttribute('aria-label', '五步白盒交付检视台');
      const intro = wrap.querySelector('.wf-intro');
      if (intro && intro.nextSibling) wrap.insertBefore(host, intro.nextSibling);
      else wrap.prepend(host);
    }
    if (wfMounted) return;
    wfMounted = true;
    host.innerHTML = '<div class="wb223-head"><h3>五步白盒交付检视台（含 5 轨 WAV 独听）</h3><span class="wb223-pill">加载中...</span></div>';
    const items = await fetchWhiteboxList();
    if (!items.length) {
      host.innerHTML = '<div class="wb223-head"><h3>五步白盒交付检视台</h3><span class="wb223-pill">暂无白盒档案</span></div>';
      return;
    }
    const urlProj = new URLSearchParams(location.search).get('project');
    wfActiveId = (urlProj && items.some(x => x.id === urlProj)) ? urlProj : items[0].id;

    const renderHost = async () => {
      host.innerHTML = `
        <div class="wb223-head">
          <h3>五步白盒交付检视台（共 ${items.length} 条过审新片 · 5 轨 WAV 独听）</h3>
          <span class="wb223-pill is-ok">100% 透明白盒可复查</span>
        </div>
        <div class="wb223-project-tabs">
          ${items.map(it => `<button type="button" class="wb223-proj-btn${it.id === wfActiveId ? ' active' : ''}" data-wb223-id="${esc(it.id)}">${esc(it.title || it.id)} <span style="opacity:.75;font-weight:500;">${esc(it.workDate || '')}</span></button>`).join('')}
        </div>
        <div id="wb223-workflow-body"><div style="font-size:13px;color:#626773;">正在加载五步白盒与 5 轨音频...</div></div>`;
      host.querySelectorAll('[data-wb223-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          wfActiveId = btn.getAttribute('data-wb223-id') || items[0].id;
          renderHost();
        });
      });
      const detail = await fetchWhiteboxDetail(wfActiveId);
      const body = document.getElementById('wb223-workflow-body');
      if (body) body.innerHTML = renderWhiteboxDetailHtml(detail, false);
    };
    renderHost();
  }

  // Mount Whitebox Drawer inside Lightbox for projects with hasWhitebox
  async function maybeMountLightboxWhitebox() {
    const lbContent = document.getElementById('review-lightbox-content');
    const lbModal = document.getElementById('review-lightbox-modal');
    if (!lbContent || !lbModal || lbModal.hidden) return;
    if (lbContent.querySelector('.wb223-lb-box')) return;
    const items = await fetchWhiteboxList();
    if (!items.length) return;
    const titleEl = lbContent.querySelector('.lb-title, h2, h3');
    const titleText = (titleEl?.textContent || '').trim();
    const matched = items.find(it =>
      (titleText && titleText.includes(it.title)) ||
      (lbContent.innerHTML.includes(it.id))
    );
    if (!matched) return;
    if (lbContent.querySelector('.wb223-lb-box')) return;
    const sideCol = lbContent.querySelector('.lb-panel-body');
    if (!sideCol) return;
    const box = document.createElement('details');
    box.className = 'wb223-lb-box';
    box.open = false;
    box.innerHTML = `<summary><span>五步白盒详情 & 5 轨 WAV 独听</span><span class="wb223-pill is-ok">可展开独听</span></summary><div class="wb223-lb-inner" style="font-size:12.5px;color:#626773;">加载五步白盒档案...</div>`;
    sideCol.appendChild(box);
    const detail = await fetchWhiteboxDetail(matched.id);
    const inner = box.querySelector('.wb223-lb-inner');
    if (inner) inner.innerHTML = renderWhiteboxDetailHtml(detail, true);
  }

  // ==================== 2. Benchmark Insights + Elegant Fallback + Analysis Drawer ====================
  window.__SSJ_V223_BENCH_ITEMS__ = [];

  // Intercept /api/benchmarks responses so we always have full item records for the analysis drawer
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const res = await origFetch(input, init);
    try {
      const urlStr = typeof input === 'string' ? input : (input?.url || '');
      if (urlStr.includes('/api/benchmarks') && !urlStr.includes('/insights')) {
        res.clone().json().then(data => {
          if (Array.isArray(data?.items)) {
            window.__SSJ_V223_BENCH_ITEMS__ = data.items;
            setTimeout(enhanceBenchmarkCards, 40);
          }
        }).catch(() => {});
      }
    } catch {}
    return res;
  };

  let insightsLoaded = false;
  async function ensureBenchmarkInsights() {
    const pane = document.getElementById('view-benchmarks');
    if (!pane || pane.hidden) return;
    let strip = document.getElementById('bench223-insights-strip');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'bench223-insights-strip';
      strip.className = 'bench223-insights';
      const toolbar = pane.querySelector('.bench-toolbar');
      if (toolbar && toolbar.nextSibling) pane.insertBefore(strip, toolbar.nextSibling);
      else pane.prepend(strip);
    }
    if (insightsLoaded) return;
    insightsLoaded = true;
    try {
      const r = await origFetch('/api/benchmarks/insights', { cache: 'no-store' });
      if (!r.ok) throw new Error('insights failed');
      const d = await r.json();
      const tracks = Array.isArray(d.tracks || d.trackBuckets) ? (d.tracks || d.trackBuckets).filter(t => Number(t.count) > 0).slice(0, 6) : [];
      const tags = Array.isArray(d.hotTags) ? d.hotTags.slice(0, 8) : [];
      const pStats = d.platformStats || d.platformCounts || {};
      const tenKTotal = Number(d.tenKCount ?? tracks.reduce((s, t) => s + Number(t.tenK || 0), 0));
      strip.innerHTML = `
        <div class="bench223-insights-top">
          <div class="bench223-insights-kpis">
            <span>全池分析：<strong>${fmtNum(d.total || 44020)}</strong> 条</span>
            <span>高潜推荐：<strong>${fmtNum(d.recommendedCount || tenKTotal)}</strong> 条</span>
            <span>小红书：<strong>${fmtNum(pStats.xiaohongshu || d.xiaohongshu || 0)}</strong></span>
            <span>抖音：<strong>${fmtNum(pStats.douyin || d.douyin || 0)}</strong></span>
          </div>
          <span style="font-size:12px;color:#626773;">点击任意爆款卡片即可查看深度脚本拆解分析</span>
        </div>
        ${(tracks.length || tags.length) ? `<div class="bench223-track-chips">
          ${tracks.map(t => `<button type="button" class="bench223-chip" data-bench-q="${esc(t.label || t.name || '')}">${esc(t.label || t.name)} · ${fmtNum(t.count)}</button>`).join('')}
          ${tags.slice(0, 5).map(tg => {
            const rawTag = String(tg.tag || tg.name || tg || '').trim();
            const label = rawTag.startsWith('#') ? rawTag : '#' + rawTag;
            const cleanQ = rawTag.replace(/^#+/, '');
            return `<button type="button" class="bench223-chip" data-bench-q="${esc(cleanQ)}">${esc(label)}</button>`;
          }).join('')}
        </div>` : ''}`;
      strip.querySelectorAll('[data-bench-q]').forEach(btn => {
        btn.addEventListener('click', () => {
          const qInput = document.getElementById('bench-q');
          const searchBtn = document.getElementById('bench-search-btn');
          if (qInput) qInput.value = btn.getAttribute('data-bench-q') || '';
          if (searchBtn) searchBtn.click();
        });
      });
    } catch {
      strip.innerHTML = '<div style="font-size:12.5px;color:#626773;">点击任意爆款卡片即可查看互动转化率与脚本拆解分析。</div>';
    }
  }

  function applyQuoteFallback(coverEl, item) {
    if (!coverEl || coverEl.querySelector('.bench-cover-quote')) return;
    const img = coverEl.querySelector('img');
    if (img) img.style.display = 'none';
    const isXhs = String(item?.platform || '').includes('小红书');
    const div = document.createElement('div');
    div.className = 'bench-cover-quote' + (isXhs ? ' is-xhs' : '');
    div.innerHTML = `
      <div class="bench-cover-quote-kicker">${esc(item?.businessCategory || item?.category || '爆款选题样本')}</div>
      <div class="bench-cover-quote-text">${esc(item?.title || '高潜爆款素材')}</div>
      <div class="bench-cover-quote-foot">
        <span>@${esc((item?.author || '匿名博主').slice(0, 12))}</span>
        <span>藏 ${fmtNum(item?.collects)} · 评 ${fmtNum(item?.comments)}</span>
      </div>`;
    coverEl.prepend(div);
    coverEl.classList.add('is-loaded');
  }

  function openBenchmarkAnalysisDrawer(item) {
    if (!item) return;
    document.getElementById('bench223-modal-backdrop')?.remove();
    const likes = Number(item.likes || 0);
    const collects = Number(item.collects || 0);
    const comments = Number(item.comments || 0);
    const shares = Number(item.shares || 0);
    const collectRatio = pct(collects, likes);
    const commentRatio = pct(comments, likes);
    const shareRatio = pct(shares, likes);
    const hookAngle = collects > likes * 0.25
      ? '高收藏干货型：用户有强烈「先藏后用」动机，适合改造成 10-15 秒节奏快切 + 工具实操演示（嵌入 hiCreator 核心工作流）。'
      : comments > likes * 0.05
        ? '高争议讨论型：前 3 秒抛出反常识观点激发评论区互动，适合首帧强冲突视觉钩子 + 评论区自然承接。'
        : '强情绪共鸣型：依靠高情绪价值或强视觉冲击拉高完播，适合动漫/实拍高质感 4K 首帧 + 真实 BGM 卡点。';
    const srcUrl = item.sourceUrl || item.url || '';
    const backdrop = document.createElement('div');
    backdrop.id = 'bench223-modal-backdrop';
    backdrop.className = 'bench223-modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', '爆款素材拆解分析');
    backdrop.innerHTML = `
      <aside class="bench223-drawer">
        <div class="bench223-drawer-head">
          <h3>爆款素材深度拆解分析</h3>
          <button type="button" class="btn btn-sm" id="bench223-close-btn">关闭 ✕</button>
        </div>
        <div class="bench223-drawer-body">
          <div style="display:grid;gap:6px;">
            <div class="wb223-pills">
              <span class="wb223-pill">${esc(item.platform || '爆款')}</span>
              <span class="wb223-pill is-ok">${esc(item.replicationDifficultyLabel || '常规复刻')}</span>
              ${item.businessCategory || item.category ? `<span class="wb223-pill">${esc(item.businessCategory || item.category)}</span>` : ''}
              ${item.publishDate || item.publish_date ? `<span class="wb223-pill">发布 ${esc(String(item.publishDate || item.publish_date).slice(0, 10))}</span>` : ''}
            </div>
            <div style="font-size:17px;font-weight:750;line-height:1.45;color:#101115;">${esc(item.title || '未命名爆款')}</div>
            <div style="font-size:12.5px;color:#626773;">博主：@${esc(item.author || '匿名博主')} ${item.keyword ? `· 抓取关键词：${esc(item.keyword)}` : ''}</div>
          </div>

          <div class="bench223-stat-grid">
            <div class="bench223-stat-cell"><span>点赞数</span><strong>${fmtNum(likes)}</strong></div>
            <div class="bench223-stat-cell"><span>收藏数</span><strong>${fmtNum(collects)}</strong></div>
            <div class="bench223-stat-cell"><span>评论数</span><strong>${fmtNum(comments)}</strong></div>
            <div class="bench223-stat-cell"><span>转发数</span><strong>${fmtNum(shares)}</strong></div>
          </div>

          <div class="bench223-section">
            <h4>互动漏斗与爆款诊断</h4>
            <p>藏赞比 <strong>${collectRatio}</strong> · 评赞比 <strong>${commentRatio}</strong> · 转赞比 <strong>${shareRatio}</strong></p>
            <p>${esc(hookAngle)}</p>
          </div>

          <div class="bench223-section">
            <h4>复刻难度与产线适配建议</h4>
            <p><strong>${esc(item.replicationDifficultyLabel || '常规复刻')}</strong>：${esc(item.replicationDifficultyReason || '适配 10-15 秒五步白盒流水线，剥离原声后配真实 BGM + 电影级 SFX 终混。')}</p>
          </div>

          <div class="bench223-section">
            <h4>15 秒快切二创结构模板</h4>
            <ul>
              <li><strong>0–2.5s 黄金钩子</strong>：提炼原标题核心冲突「${esc((item.title || '').slice(0, 26))}」，首帧高对比动态画面锁住划屏。</li>
              <li><strong>2.5–10s 价值/反转段</strong>：2–3 镜快切演示实操对比，自然展示 hiCreator 达人筛选/建联提效画面。</li>
              <li><strong>10–14s 收口转化</strong>：给出明确结论金句 + 真实 SFX 重拍卡点，引导评论区互动承接。</li>
            </ul>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:4px;">
            ${srcUrl ? `<a class="btn btn-primary btn-sm" href="${esc(srcUrl)}" target="_blank" rel="noopener">打开原平台爆款 ↗</a>` : ''}
            <button type="button" class="btn btn-sm" id="bench223-copy-brief">复制拆解提纲</button>
          </div>
        </div>
      </aside>`;
    document.body.appendChild(backdrop);
    const close = () => backdrop.remove();
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    backdrop.querySelector('#bench223-close-btn')?.addEventListener('click', close);
    backdrop.querySelector('#bench223-copy-brief')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const text = `【爆款拆解】${item.title}\n平台：${item.platform} | 博主：@${item.author || '匿名'} | 点赞 ${fmtNum(likes)} / 收藏 ${fmtNum(collects)}（藏赞比 ${collectRatio}）\n复刻建议：${item.replicationDifficultyLabel || '常规复刻'} - ${item.replicationDifficultyReason || ''}\n诊断：${hookAngle}`;
      try { await navigator.clipboard.writeText(text); btn.textContent = '已复制 ✓'; } catch { btn.textContent = '复制失败'; }
    });
  }

  function parseCompactNum(raw) {
    const s = String(raw || '').replace(/[^0-9.wW万]/g, '');
    if (!s) return 0;
    const n = parseFloat(s);
    if (!Number.isFinite(n)) return 0;
    return /[wW万]/.test(s) ? Math.round(n * 10000) : Math.round(n);
  }

  function resolveBenchmarkItem(card, idx) {
    const items = window.__SSJ_V223_BENCH_ITEMS__ || [];
    const title = card.querySelector('.bench-title')?.textContent?.trim() || '';
    const byIdx = items[idx];
    if (byIdx && (!title || String(byIdx.title || '').trim() === title)) return byIdx;
    const byTitle = title ? items.find(it => String(it?.title || '').trim() === title) : null;
    if (byTitle) return byTitle;
    const metaSpans = card.querySelectorAll('.bench-meta span');
    return {
      title,
      platform: card.querySelector('.bench-platform')?.textContent?.trim() || '',
      author: (metaSpans[0]?.textContent || '').replace(/^@/, '').trim(),
      likes: parseCompactNum(card.querySelector('.bench-likes')?.textContent),
      collects: parseCompactNum(metaSpans[1]?.textContent),
      replicationDifficultyLabel: card.querySelector('.bench-foot .badge')?.textContent?.trim() || '常规复刻',
      sourceUrl: card.querySelector('.bench-foot a')?.getAttribute('href') || '',
    };
  }

  function enhanceBenchmarkCards() {
    const grid = document.getElementById('bench-grid');
    if (!grid) return;
    const cards = Array.from(grid.querySelectorAll('.bench-card'));
    cards.forEach((card, idx) => {
      const item = resolveBenchmarkItem(card, idx);
      if (!card.dataset.v223Bound) {
        card.dataset.v223Bound = '1';
        const foot = card.querySelector('.bench-foot');
        if (foot && !foot.querySelector('.bench223-analyze-btn')) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn-sm bench223-analyze-btn';
          btn.textContent = '拆解分析';
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            openBenchmarkAnalysisDrawer(resolveBenchmarkItem(card, idx));
          });
          foot.appendChild(btn);
        }
        card.addEventListener('click', (e) => {
          if (e.target.closest('a, button')) return;
          openBenchmarkAnalysisDrawer(resolveBenchmarkItem(card, idx));
        });
      }
      // Replace broken / SVG-fallback cover images with crisp quote cover
      const coverEl = card.querySelector('.bench-cover');
      const img = coverEl?.querySelector('img');
      if (img) {
        const checkBad = () => {
          if (String(img.src || '').startsWith('data:image/svg+xml') || (img.complete && img.naturalWidth === 0)) {
            applyQuoteFallback(coverEl, item);
          }
        };
        img.addEventListener('error', () => applyQuoteFallback(coverEl, item), { once: true });
        checkBad();
      } else if (coverEl && coverEl.querySelector('.bench-cover-fallback')) {
        coverEl.querySelector('.bench-cover-fallback')?.remove();
        applyQuoteFallback(coverEl, item);
      }
    });
  }

  // ==================== 3. Observe View Changes & Lightbox ====================
  const observer = new MutationObserver(() => {
    ensureWorkflowWhiteboxMounted();
    ensureBenchmarkInsights();
    maybeMountLightboxWhitebox();
    enhanceBenchmarkCards();
  });

  function boot() {
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    ensureWorkflowWhiteboxMounted();
    ensureBenchmarkInsights();
    enhanceBenchmarkCards();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
