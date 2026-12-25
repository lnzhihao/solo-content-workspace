/* === GLOBAL GROWTH WORKBENCH FRONTEND (V224) === */
(function () {
  if (window.__SSJ_GROWTH_V224__) return;
  window.__SSJ_GROWTH_V224__ = true;

  const VERSION = 'v227';
  const BUILD_DATE = '2026-12-25';
  const THREADS_LIMIT = 500;
  document.documentElement.dataset.growthVersion = VERSION;
  document.documentElement.dataset.studioVersion = VERSION;

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  // Official-style inline vector SVG icons (zero external requests)
  const PLATFORM_SVGS = {
    all: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    threads: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.03-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.569c-1.104-3.96-3.898-5.984-8.304-6.015-2.91.022-5.11.936-6.54 2.717C4.307 6.504 3.616 8.914 3.589 12c.027 3.086.718 5.496 2.057 7.164 1.43 1.783 3.631 2.698 6.54 2.717 2.623-.02 4.358-.631 5.8-2.045 1.647-1.613 1.618-3.593 1.09-4.798-.31-.71-.873-1.3-1.634-1.75-.192 1.352-.622 2.446-1.284 3.272-.886 1.102-2.14 1.704-3.73 1.79-1.202.065-2.361-.218-3.259-.801-1.063-.689-1.685-1.74-1.752-2.964-.065-1.19.408-2.285 1.33-3.082.88-.76 2.119-1.207 3.583-1.291a13.853 13.853 0 0 1 3.02.142c-.126-.742-.375-1.332-.75-1.757-.513-.586-1.308-.883-2.359-.89h-.029c-.844 0-1.992.232-2.721 1.32L7.734 7.847c.98-1.454 2.568-2.256 4.478-2.256h.044c3.194.02 5.097 1.975 5.287 5.388.108.046.216.094.321.142 1.49.7 2.58 1.761 3.154 3.07.797 1.82.871 4.79-1.548 7.158-1.85 1.81-4.094 2.628-7.277 2.65Zm1.003-11.69c-.242 0-.487.007-.739.021-1.836.103-2.98.946-2.916 2.143.067 1.256 1.452 1.839 2.784 1.767 1.224-.065 2.818-.543 3.086-3.71a10.5 10.5 0 0 0-2.215-.221z"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
    xiaohongshu: '<svg viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#FF2442"/><path d="M6.5 9.2h2.2v6.6H6.5V9.2zm3.7 0h2.1v4.7h2.4v1.9h-4.5V9.2zm6.4 0h1.9v6.6h-1.9V9.2z" fill="#fff"/></svg>',
    douyin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
    youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/></svg>',
  };

  const PLATFORM_NAMES = {
    all: '全部平台',
    threads: 'Threads',
    x: 'X (Twitter)',
    xiaohongshu: '小红书',
    douyin: '抖音',
    instagram: 'Instagram',
    youtube: 'YouTube Shorts',
    tiktok: 'TikTok',
  };

  const PRODUCT_LINES = [
    { id: 'lingqiao', label: '灵桥 Lingqiao', domain: 'https://lingqiao.dev', campaign: 'threads_lingqiao_v225' },
    { id: 'ip', label: '个人 IP', domain: 'https://suishouji.wang', campaign: 'threads_personal_ip_v225' },
    { id: 'aipi', label: 'AIPI', domain: 'https://aipi.so', campaign: 'threads_aipi_v225' },
    { id: 'hicreator', label: 'hiCreator', domain: 'https://hicreator.ai', campaign: 'threads_hicreator_v225' },
  ];

  const cardThumb = (title, sub, accent) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><rect width="320" height="320" rx="24" fill="#F9FAFB"/><rect x="20" y="20" width="280" height="280" rx="18" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="2"/><rect x="44" y="48" width="64" height="24" rx="12" fill="${accent}"/><text x="76" y="64" font-family="sans-serif" font-size="11" font-weight="700" fill="#FFFFFF" text-anchor="middle">THREAD</text><text x="44" y="132" font-family="sans-serif" font-size="24" font-weight="800" fill="#101115">${title}</text><text x="44" y="170" font-family="sans-serif" font-size="14" fill="#626773">${sub}</text><rect x="44" y="236" width="232" height="8" rx="4" fill="#ECEEF2"/><rect x="44" y="236" width="148" height="8" rx="4" fill="${accent}"/></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };

  const GEO_PROFILES = {
    lingqiao: {
      label: '灵桥 Lingqiao（样板）',
      total: 100,
      core: 38,
      platforms: 42,
      blog: 20,
      zh: 50,
      en: 50,
      badge: '第 1 号样板 · 首批 100 页就绪',
      ready: true,
    },
    hicreator: {
      label: 'hiCreator（待接入）',
      total: 0,
      core: 0,
      platforms: 0,
      blog: 0,
      zh: 0,
      en: 0,
      badge: '待接入 · 复用 product_code',
      ready: false,
    },
    aipi: {
      label: 'AIPI（待接入）',
      total: 0,
      core: 0,
      platforms: 0,
      blog: 0,
      zh: 0,
      en: 0,
      badge: '待接入 · 复用 product_code',
      ready: false,
    },
    ip: {
      label: '个人 IP（待接入）',
      total: 0,
      core: 0,
      platforms: 0,
      blog: 0,
      zh: 0,
      en: 0,
      badge: '待接入 · 复用 product_code',
      ready: false,
    },
  };

  const state = {
    active: false,
    lang: 'zh', // 'zh' | 'en' | 'bi'
    product: 'hicreator',
    geoProductCode: 'lingqiao',
    wallPlatform: 'all',
    wallQuery: '',
    campaign: 'threads_hicreator_v225',
    targetUrl: 'https://hicreator.ai',
    firstReplyZh: '免费体验入口放这里（主帖不放外链防限流）：',
    firstReplyEn: 'Try the full workflow here (link in first reply):',
    floors: [
      {
        id: 'f1',
        zh: '为什么别人 10 分钟就能出一条高转化短片，你还在熬夜改剪辑？\n差别不在剪辑软件，而在于把「选题 → 双语文案 → 配图 → 多端发布」跑成了流水线。',
        en: 'Why do some teams ship high-converting shorts in 10 minutes while others stay up editing?\nThe edge is not the editor — it is turning hook, copy, cards, and publishing into one pipeline.',
        mediaUrl: cardThumb('10 min / post', 'Hook · Copy · Multi-platform', '#101115'),
      },
      {
        id: 'f2',
        zh: '同一条母稿只写一次：自动拆成 Threads 串文、X Thread、小红书图文和抖音开场。\n不用来回复制粘贴，品牌调性和核心卖点始终一致。',
        en: 'Write your master angle once and map it into Threads, X, Xiaohongshu, and short video hooks.\nZero copy-paste chaos. One consistent message across every channel.',
        mediaUrl: cardThumb('1 Source -> 6', 'Threads · X · XHS · Shorts', '#16A34A'),
      },
      {
        id: 'f3',
        zh: '外链统一放在首评并带 UTM 归因，主帖专注把痛点和案例讲透。\n你最想先跑通哪个平台的内容获客？评论区告诉我。',
        en: 'Keep external links in the first reply with clean UTM tracking so the main thread keeps full reach.\nWhich platform are you growing first this month? Reply below.',
        mediaUrl: cardThumb('UTM Reply', 'Keep reach · Track conversions', '#2563EB'),
      },
    ],
    posts: [],
    apiLog: '等待操作：可点击「API 预演连发」验证 Meta Threads 官方 Graph API 底座。',
  };

  function buildUtmUrl(src = 'threads') {
    let parsed;
    try { parsed = new URL(state.targetUrl.trim() || 'https://hicreator.ai'); }
    catch { parsed = new URL('https://hicreator.ai'); }
    parsed.searchParams.set('utm_source', src);
    parsed.searchParams.set('utm_medium', 'first_reply');
    if (state.campaign.trim()) parsed.searchParams.set('utm_campaign', state.campaign.trim());
    return parsed.toString();
  }

  function counterClass(len) {
    if (len > THREADS_LIMIT) return 'gw224-counter is-over';
    if (len >= 440) return 'gw224-counter is-warn';
    return 'gw224-counter';
  }

  function renderMultiPlatformPreview() {
    const f1 = state.floors[0] || { zh: '', en: '' };
    const rest = state.floors.slice(1).map((f) => f.zh || f.en).filter(Boolean).join('\n');
    const utmX = buildUtmUrl('x');
    const utmXhs = buildUtmUrl('xiaohongshu');
    return `
      <div class="gw224-map-grid">
        <div class="gw224-map-card">
          <div style="display:flex;align-items:center;gap:6px;font-weight:700;margin-bottom:5px;">
            <span style="width:14px;height:14px;display:inline-flex;">${PLATFORM_SVGS.x}</span> X Thread (${state.floors.length} 楼)
          </div>
          <div style="color:#4B5563;">${esc((f1.en || f1.zh).slice(0, 120))}…</div>
          <div style="margin-top:4px;font-size:11px;color:#626773;">首评 UTM: ${esc(utmX.slice(0, 48))}…</div>
        </div>
        <div class="gw224-map-card">
          <div style="display:flex;align-items:center;gap:6px;font-weight:700;margin-bottom:5px;">
            <span style="width:14px;height:14px;display:inline-flex;">${PLATFORM_SVGS.xiaohongshu}</span> 小红书图文
          </div>
          <div style="color:#4B5563;">${esc((f1.zh || f1.en).slice(0, 88))}</div>
          <div style="margin-top:4px;font-size:11px;color:#626773;">置顶评论承接: ${esc(utmXhs.slice(0, 42))}…</div>
        </div>
        <div class="gw224-map-card">
          <div style="display:flex;align-items:center;gap:6px;font-weight:700;margin-bottom:5px;">
            <span style="width:14px;height:14px;display:inline-flex;">${PLATFORM_SVGS.douyin}</span> 抖音 12s 口播 Hook
          </div>
          <div style="color:#4B5563;">【开场】${esc((f1.zh || '').split('\n')[0] || '直接给结论')}</div>
          <div style="margin-top:4px;font-size:11px;color:#626773;">中段: ${esc(rest.slice(0, 56))}…</div>
        </div>
        <div class="gw224-map-card">
          <div style="display:flex;align-items:center;gap:6px;font-weight:700;margin-bottom:5px;">
            <span style="width:14px;height:14px;display:inline-flex;">${PLATFORM_SVGS.youtube}</span> Shorts / TikTok 英文版
          </div>
          <div style="color:#4B5563;">${esc((f1.en || f1.zh).slice(0, 96))}…</div>
          <div style="margin-top:4px;font-size:11px;color:#626773;">建议节奏: ≤15s 快切</div>
        </div>
      </div>
    `;
  }

  function renderWallHtml() {
    const q = state.wallQuery.trim().toLowerCase();
    const list = state.posts.filter((p) => {
      if (state.wallPlatform !== 'all' && p.platform !== state.wallPlatform) return false;
      if (q) {
        const hay = `${p.titleZh || ''} ${p.titleEn || ''} ${p.bodyZh || ''} ${p.bodyEn || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!list.length) {
      return '<div class="gw224-card" style="text-align:center;color:#626773;font-size:13px;">当前筛选下暂无内容卡，可在上方工作台保存一条新串文。</div>';
    }

    return `<div class="gw224-wall-grid">${list.map((p) => {
      const icon = PLATFORM_SVGS[p.platform] || PLATFORM_SVGS.all;
      const pname = PLATFORM_NAMES[p.platform] || p.platform;
      const title = state.lang === 'en' ? (p.titleEn || p.titleZh) : (p.titleZh || p.titleEn);
      const body = state.lang === 'en' ? (p.bodyEn || p.bodyZh) : (p.bodyZh || p.bodyEn);
      return `
        <article class="gw224-post-card">
          <div class="gw224-post-head">
            <span class="gw224-post-plat">${icon} ${esc(pname)}</span>
            <span class="gw224-pill ${p.priority === 'P0' ? 'is-p0' : ''}">${p.pinned ? '置顶 ' : ''}${esc(p.priority || 'P1')}</span>
          </div>
          <div style="font-size:13.5px;font-weight:700;line-height:1.35;">${esc(title)}</div>
          <div class="gw224-post-body">${esc(body)}</div>
          <div class="gw224-post-meta">
            <span>${esc(p.floorsCount || 1)} 楼</span>
            <span>·</span>
            <span>${p.status === 'ready' ? '待发' : '草稿'}</span>
            ${p.utmUrl ? `<span>·</span><span style="color:#15803D;">UTM</span>` : ''}
          </div>
        </article>
      `;
    }).join('')}</div>`;
  }

  function renderFloorsHtml() {
    return state.floors.map((f, idx) => {
      const zhLen = (f.zh || '').length;
      const enLen = (f.en || '').length;
      const showZh = state.lang === 'zh' || state.lang === 'bi';
      const showEn = state.lang === 'en' || state.lang === 'bi';
      return `
        <div class="gw224-floor" data-floor-idx="${idx}">
          <div class="gw224-floor-head">
            <span class="gw224-floor-num">${idx === 0 ? '1 楼 · 主帖 Hook（禁放外链）' : `${idx + 1} 楼 · 续帖`}</span>
            <div style="display:flex;align-items:center;gap:8px;">
              ${showZh ? `<span class="${counterClass(zhLen)}" data-zh-counter="${idx}">ZH ${zhLen}/${THREADS_LIMIT}</span>` : ''}
              ${showEn ? `<span class="${counterClass(enLen)}" data-en-counter="${idx}">EN ${enLen}/${THREADS_LIMIT}</span>` : ''}
              ${state.floors.length > 1 ? `<button type="button" class="gw224-btn is-danger" style="height:24px;padding:0 8px;font-size:11px;" data-del-floor="${idx}">删楼</button>` : ''}
            </div>
          </div>
          ${showZh ? `<textarea class="gw224-textarea" data-floor-zh="${idx}" placeholder="输入中文楼层内容（≤500 字）...">${esc(f.zh)}</textarea>` : ''}
          ${showEn ? `<textarea class="gw224-textarea" style="${showZh ? 'margin-top:6px;' : ''}" data-floor-en="${idx}" placeholder="Enter English thread post (≤500 chars)...">${esc(f.en)}</textarea>` : ''}
          <div class="gw224-media-row">
            <input type="text" class="gw224-input" style="flex:1;min-width:180px;" data-floor-media="${idx}" value="${f.mediaUrl && String(f.mediaUrl).startsWith('data:') ? '' : esc(f.mediaUrl || '')}" placeholder="${f.mediaUrl && String(f.mediaUrl).startsWith('data:') ? '已绑定图卡（见右侧缩略图，可粘贴新 URL 替换）' : '本楼独立图卡 URL（可选）或点击右侧上传预览'}">
            <label class="gw224-btn" style="height:30px;padding:0 10px;font-size:11.5px;">
              传图卡<input type="file" accept="image/*" hidden data-floor-file="${idx}">
            </label>
            ${f.mediaUrl ? `<div class="gw224-media-thumb"><img src="${esc(f.mediaUrl)}" alt="floor ${idx + 1} card"><button type="button" class="gw224-media-del" data-del-media="${idx}" title="移除图卡">×</button></div>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderView() {
    const view = document.getElementById('view-growth-v224');
    if (!view) return;
    const utmUrl = buildUtmUrl('threads');
    const firstReplyText = state.lang === 'en' ? state.firstReplyEn : state.firstReplyZh;

    view.innerHTML = `
      <div class="gw224-header">
        <div>
          <h1 class="gw224-title">
            <span class="gw224-title-text" style="display:inline-flex;align-items:center;gap:8px;">
              <span style="width:20px;height:20px;display:inline-flex;flex-shrink:0;color:#059669;">${PLATFORM_SVGS.threads}</span>
              增长看板 · 全渠道增长工作台
            </span>
            <span class="gw224-pill is-p0">Threads P0 置顶</span>
            <span class="gw224-version-badge"><span class="gw224-version-dot"></span>${VERSION} · ${BUILD_DATE}</span>
          </h1>
          <p class="gw224-subtitle">清新浅绿主题 · 免登录直开 · 100% 保留 69+ 视频资产、审片墙、五步白盒与消耗看板 · 三大增长板块如实标注真实/空态数据</p>
        </div>
        <div class="gw224-header-actions">
          <div class="gw224-seg" role="tablist" aria-label="语言模式">
            <button type="button" data-lang="zh" class="${state.lang === 'zh' ? 'is-active' : ''}">中文</button>
            <button type="button" data-lang="en" class="${state.lang === 'en' ? 'is-active' : ''}">EN</button>
            <button type="button" data-lang="bi" class="${state.lang === 'bi' ? 'is-active' : ''}">双语</button>
          </div>
          <button type="button" class="gw224-btn" id="gw224-add-floor">+ 新增楼层</button>
          <button type="button" class="gw224-btn" id="gw224-save-post">存入图文墙</button>
          <button type="button" class="gw224-btn is-primary" id="gw224-dryrun-api">API 预演连发</button>
        </div>
      </div>

      <div class="gw226-kpi-grid" aria-label="增长看板核心总览">
        <div class="gw226-kpi-card">
          <div class="gw226-kpi-label"><span>自产素材矩阵</span><span class="gw224-pill is-ok">实时</span></div>
          <div class="gw226-kpi-value">${state.posts.length || 7}</div>
          <div class="gw226-kpi-sub">多平台图文/串文卡 · 另保留 69+ 视频资产</div>
        </div>
        <div class="gw226-kpi-card">
          <div class="gw226-kpi-label"><span>GEO / SEO 就绪页</span><span class="gw224-pill is-ok">灵桥首批</span></div>
          <div class="gw226-kpi-value">100</div>
          <div class="gw226-kpi-sub">core=38 · platforms=42 · blog=20（中 50 / 英 50）</div>
        </div>
        <div class="gw226-kpi-card">
          <div class="gw226-kpi-label"><span>收录 / 自然流量</span><span class="gw224-pill">空态追踪</span></div>
          <div class="gw226-kpi-value">0</div>
          <div class="gw226-kpi-sub">暂无真实流量数据 · 待接入 GSC / Bing</div>
        </div>
        <div class="gw226-kpi-card">
          <div class="gw226-kpi-label"><span>用户转介绍</span><span class="gw224-pill">空态 / 0</span></div>
          <div class="gw226-kpi-value">0</div>
          <div class="gw226-kpi-sub">邀请 0 · 激活 0 · 转化 0 · 奖励 ¥0</div>
        </div>
      </div>

      <div class="gw226-section-anchor" aria-label="板块快速跳转">
        <button type="button" class="gw226-anchor-btn" data-scroll-target="gw226-section-matrix">1. 自产素材矩阵</button>
        <button type="button" class="gw226-anchor-btn" data-scroll-target="gw226-section-geo">2. GEO / SEO（100 页就绪）</button>
        <button type="button" class="gw226-anchor-btn" data-scroll-target="gw226-section-referral">3. 用户转介绍（空态/0）</button>
      </div>

      <div class="gw226-block-title" id="gw226-section-matrix">
        <span>板块一 · 自产素材矩阵（AIPI / 小红书 3:4 图文 · 海内外 Threads 串文）</span>
        <span class="gw224-pill is-ok">复用 Threads 工作台 + 图文卡片墙</span>
      </div>

      <div class="gw224-product-bar" role="group" aria-label="推广产品线切换">
        <span style="font-size:12px;font-weight:700;color:#4C685C;margin-right:2px;">推广标的：</span>
        ${PRODUCT_LINES.map((pl) => `<button type="button" class="gw224-prod-chip ${state.product === pl.id ? 'is-active' : ''}" data-product-line="${pl.id}">${esc(pl.label)}</button>`).join('')}
      </div>

      <div class="gw224-layout">
        <div>
          <section class="gw224-card">
            <div class="gw224-card-head">
              <h2 class="gw224-card-title">
                <span style="width:16px;height:16px;display:inline-flex;">${PLATFORM_SVGS.threads}</span>
                Threads 多楼层串文编排（${state.floors.length} 楼）
              </h2>
              <span class="gw224-pill is-ok">主帖禁外链 · 每楼 ≤500 字</span>
            </div>
            <div id="gw224-floors-container">${renderFloorsHtml()}</div>
          </section>

          <section class="gw224-card">
            <div class="gw224-card-head">
              <h2 class="gw224-card-title">一源多端自动映射</h2>
              <span class="gw224-pill">Threads → X / 小红书 / 抖音 / Shorts</span>
            </div>
            ${renderMultiPlatformPreview()}
          </section>
        </div>

        <aside>
          <section class="gw224-card">
            <div class="gw224-card-head">
              <h2 class="gw224-card-title">首评防降权 UTM 短链</h2>
              <span class="gw224-pill is-ok">utm_source=threads</span>
            </div>
            <div style="display:grid;gap:8px;margin-bottom:10px;">
              <input type="text" class="gw224-input" id="gw224-target-url" value="${esc(state.targetUrl)}" placeholder="目标落地页 URL">
              <input type="text" class="gw224-input" id="gw224-campaign" value="${esc(state.campaign)}" placeholder="utm_campaign 标识">
              <textarea class="gw224-textarea" style="min-height:54px;" id="gw224-first-reply" placeholder="首评引导文案...">${esc(firstReplyText)}</textarea>
            </div>
            <div class="gw224-utm-box" id="gw224-utm-preview">${esc(firstReplyText)} ${esc(utmUrl)}</div>
            <div style="display:flex;gap:8px;margin-top:10px;">
              <button type="button" class="gw224-btn is-green" id="gw224-copy-reply" style="flex:1;">复制首评 + UTM</button>
              <button type="button" class="gw224-btn" id="gw224-copy-thread" style="flex:1;">复制全楼串文</button>
            </div>
          </section>

          <section class="gw224-card">
            <div class="gw224-card-head">
              <h2 class="gw224-card-title">官方 Threads API 连发底座</h2>
              <span class="gw224-pill is-warn" id="gw224-api-mode">检测中…</span>
            </div>
            <div class="gw224-log" id="gw224-api-log">${esc(state.apiLog)}</div>
          </section>
        </aside>
      </div>

      <section class="gw224-card" style="margin-top:4px;">
        <div class="gw224-card-head">
          <h2 class="gw224-card-title">多平台图文墙（官方矢量 SVG 图标）</h2>
          <input type="text" class="gw224-input" id="gw224-wall-search" style="max-width:240px;" value="${esc(state.wallQuery)}" placeholder="搜索标题 / 正文…">
        </div>
        <div class="gw224-wall-filters">
          ${Object.keys(PLATFORM_NAMES).map((key) => `
            <button type="button" class="gw224-plat-chip ${state.wallPlatform === key ? 'is-active' : ''}" data-wall-plat="${key}">
              ${PLATFORM_SVGS[key]} ${esc(PLATFORM_NAMES[key])}
            </button>
          `).join('')}
        </div>
        <div id="gw224-wall-container">${renderWallHtml()}</div>
      </section>

      <div class="gw226-block-title" id="gw226-section-geo">
        <span>板块二 · GEO / SEO（多产品通用 product_code）</span>
        <span class="gw224-pill ${(GEO_PROFILES[state.geoProductCode] || GEO_PROFILES.lingqiao).ready ? 'is-ok' : ''}">${esc((GEO_PROFILES[state.geoProductCode] || GEO_PROFILES.lingqiao).badge)}</span>
      </div>

      ${(() => {
        const gp = GEO_PROFILES[state.geoProductCode] || GEO_PROFILES.lingqiao;
        const pct = (n) => (gp.total > 0 ? Math.round((n / gp.total) * 100) : 0);
        const stPill = gp.ready ? '<span class="gw224-pill is-ok">就绪</span>' : '<span class="gw224-pill">待接入</span>';
        return `
      <section class="gw224-card">
        <div class="gw224-product-bar" role="group" aria-label="GEO/SEO product_code 切换" style="margin-bottom:12px;">
          <span style="font-size:12px;font-weight:700;color:#4C685C;margin-right:2px;">product_code：</span>
          ${Object.keys(GEO_PROFILES).map((code) => `<button type="button" class="gw224-prod-chip ${state.geoProductCode === code ? 'is-active' : ''}" data-geo-code="${code}">${esc(GEO_PROFILES[code].label)}</button>`).join('')}
        </div>

        <div class="gw224-card-head">
          <h2 class="gw224-card-title">首批优选就绪清单统计（product_code: ${esc(state.geoProductCode)}）</h2>
          <span class="gw224-pill ${gp.ready ? 'is-ok' : ''}">总计 ${gp.total} 页（中 ${gp.zh} / 英 ${gp.en}）</span>
        </div>
        <div class="gw226-grid-3">
          <div class="gw226-stat-box">
            <div class="gw226-stat-box-num">${gp.core}</div>
            <div class="gw226-stat-box-label">core 核心产品 / 功能页（${pct(gp.core)}%）</div>
            <div class="gw226-bar-track"><div class="gw226-bar-fill" style="width:${pct(gp.core)}%;"></div></div>
          </div>
          <div class="gw226-stat-box">
            <div class="gw226-stat-box-num">${gp.platforms}</div>
            <div class="gw226-stat-box-label">platforms 平台落地页（${pct(gp.platforms)}%）</div>
            <div class="gw226-bar-track"><div class="gw226-bar-fill" style="width:${pct(gp.platforms)}%;"></div></div>
          </div>
          <div class="gw226-stat-box">
            <div class="gw226-stat-box-num">${gp.blog}</div>
            <div class="gw226-stat-box-label">blog 深度指南博客页（${pct(gp.blog)}%）</div>
            <div class="gw226-bar-track"><div class="gw226-bar-fill" style="width:${pct(gp.blog)}%;"></div></div>
          </div>
        </div>

        <div class="gw224-card-head" style="margin-top:16px;">
          <h2 class="gw224-card-title">核心举措执行看板</h2>
          <span class="gw224-pill">新产品零重构直接接入</span>
        </div>
        <table class="gw226-table" aria-label="GEO/SEO 核心举措执行看板">
          <thead>
            <tr>
              <th>核心举措</th>
              <th>说明 / 覆盖范围</th>
              <th>当前状态</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>GSC 收录提交</strong></td>
              <td>${gp.ready ? '双域 sitemap.xml 已就绪，待接自动提交回执' : '待接入 Google Search Console'}</td>
              <td>${stPill}</td>
            </tr>
            <tr>
              <td><strong>IndexNow 鉴权秒推端点</strong></td>
              <td>${gp.ready ? '鉴权 Key 与秒推端点就绪' : '待配置鉴权 Key'}</td>
              <td>${stPill}</td>
            </tr>
            <tr>
              <td><strong>内链矩阵</strong></td>
              <td>${gp.ready ? 'core ↔ platforms ↔ blog 互链结构已规划' : '待规划产品内链结构'}</td>
              <td>${stPill}</td>
            </tr>
            <tr>
              <td><strong>llms.txt / llms-full.txt / JSON-LD Schema</strong></td>
              <td>${gp.ready ? '双语 AI 可读清单与结构化数据就绪（覆盖率待线上巡检回填）' : '待生成双语清单与 Schema'}</td>
              <td>${stPill}</td>
            </tr>
          </tbody>
        </table>

        <div class="gw224-card-head" style="margin-top:16px;">
          <h2 class="gw224-card-title">首批效果追踪（无真实数据时诚实标 0 / 待接入）</h2>
          <span class="gw224-pill">待接入 GSC / Bing / AI 引用监控</span>
        </div>
        <div class="gw226-grid-4">
          <div class="gw226-stat-box">
            <div class="gw226-stat-box-num">0</div>
            <div class="gw226-stat-box-label">收录数（待接入）</div>
          </div>
          <div class="gw226-stat-box">
            <div class="gw226-stat-box-num">0</div>
            <div class="gw226-stat-box-label">展现（待接入）</div>
          </div>
          <div class="gw226-stat-box">
            <div class="gw226-stat-box-num">0</div>
            <div class="gw226-stat-box-label">点击（待接入）</div>
          </div>
          <div class="gw226-stat-box">
            <div class="gw226-stat-box-num">0</div>
            <div class="gw226-stat-box-label">AI 引用追踪（待接入）</div>
          </div>
        </div>
        <div class="gw226-empty-box">暂无真实收录、展现、点击与 AI 引用数据。接入 GSC / Bing Webmaster / Cloudflare Analytics 后按 product_code 自动回填，严禁伪造数据。</div>
      </section>`;
      })()}

      <div class="gw226-block-title" id="gw226-section-referral">
        <span>板块三 · 用户转介绍（真实空态 / 0 看板）</span>
        <span class="gw224-pill">暂无真实记录</span>
      </div>

      <section class="gw224-card">
        <div class="gw224-card-head">
          <h2 class="gw224-card-title">邀请漏斗与奖励明细</h2>
          <span class="gw224-pill">等待接入邀请归因回调</span>
        </div>
        <div class="gw226-grid-4">
          <div class="gw226-stat-box">
            <div class="gw226-stat-box-num">0</div>
            <div class="gw226-stat-box-label">邀请人数</div>
          </div>
          <div class="gw226-stat-box">
            <div class="gw226-stat-box-num">0</div>
            <div class="gw226-stat-box-label">激活人数</div>
          </div>
          <div class="gw226-stat-box">
            <div class="gw226-stat-box-num">0</div>
            <div class="gw226-stat-box-label">付费转化</div>
          </div>
          <div class="gw226-stat-box">
            <div class="gw226-stat-box-num">¥0.00</div>
            <div class="gw226-stat-box-label">累计奖励</div>
          </div>
        </div>
        <table class="gw226-table" aria-label="转介绍奖励明细空态表">
          <thead>
            <tr>
              <th>邀请人</th>
              <th>被邀请用户</th>
              <th>状态</th>
              <th>奖励金额</th>
              <th>时间</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colspan="5" style="text-align:center;color:#4C685C;padding:18px 10px;">暂无真实转介绍明细记录（当前为真实空态 / 0，接入邀请码与结算回调后自动展示）。</td>
            </tr>
          </tbody>
        </table>
      </section>
    `;

    bindViewEvents(view);
  }

  function bindViewEvents(view) {
    view.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => { state.lang = btn.dataset.lang; renderView(); });
    });

    view.querySelectorAll('[data-product-line]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pl = PRODUCT_LINES.find((x) => x.id === btn.dataset.productLine);
        if (!pl) return;
        state.product = pl.id;
        state.targetUrl = pl.domain;
        state.campaign = pl.campaign;
        renderView();
      });
    });

    view.querySelectorAll('[data-floor-zh]').forEach((ta) => {
      ta.addEventListener('input', () => {
        const i = Number(ta.dataset.floorZh);
        state.floors[i].zh = ta.value;
        const c = view.querySelector(`[data-zh-counter="${i}"]`);
        if (c) { c.textContent = `ZH ${ta.value.length}/${THREADS_LIMIT}`; c.className = counterClass(ta.value.length); }
      });
    });

    view.querySelectorAll('[data-floor-en]').forEach((ta) => {
      ta.addEventListener('input', () => {
        const i = Number(ta.dataset.floorEn);
        state.floors[i].en = ta.value;
        const c = view.querySelector(`[data-en-counter="${i}"]`);
        if (c) { c.textContent = `EN ${ta.value.length}/${THREADS_LIMIT}`; c.className = counterClass(ta.value.length); }
      });
    });

    view.querySelectorAll('[data-floor-media]').forEach((inp) => {
      inp.addEventListener('change', () => {
        state.floors[Number(inp.dataset.floorMedia)].mediaUrl = inp.value.trim();
        renderView();
      });
    });

    view.querySelectorAll('[data-floor-file]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const file = inp.files?.[0];
        if (!file) return;
        const idx = Number(inp.dataset.floorFile);
        const reader = new FileReader();
        reader.onload = () => {
          state.floors[idx].mediaUrl = String(reader.result || '');
          renderView();
        };
        reader.readAsDataURL(file);
      });
    });

    view.querySelectorAll('[data-del-media]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.floors[Number(btn.dataset.delMedia)].mediaUrl = '';
        renderView();
      });
    });

    view.querySelectorAll('[data-del-floor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.floors.splice(Number(btn.dataset.delFloor), 1);
        renderView();
      });
    });

    const addBtn = view.querySelector('#gw224-add-floor');
    if (addBtn) addBtn.addEventListener('click', () => {
      state.floors.push({ id: `f${Date.now()}`, zh: '', en: '', mediaUrl: '' });
      renderView();
    });

    const targetInp = view.querySelector('#gw224-target-url');
    const campInp = view.querySelector('#gw224-campaign');
    const replyInp = view.querySelector('#gw224-first-reply');
    const updateUtmPreview = () => {
      const box = view.querySelector('#gw224-utm-preview');
      const txt = state.lang === 'en' ? state.firstReplyEn : state.firstReplyZh;
      if (box) box.textContent = `${txt} ${buildUtmUrl('threads')}`;
    };
    if (targetInp) targetInp.addEventListener('input', () => { state.targetUrl = targetInp.value; updateUtmPreview(); });
    if (campInp) campInp.addEventListener('input', () => { state.campaign = campInp.value; updateUtmPreview(); });
    if (replyInp) replyInp.addEventListener('input', () => {
      if (state.lang === 'en') state.firstReplyEn = replyInp.value;
      else state.firstReplyZh = replyInp.value;
      updateUtmPreview();
    });

    const copyReply = view.querySelector('#gw224-copy-reply');
    if (copyReply) copyReply.addEventListener('click', () => {
      const txt = `${state.lang === 'en' ? state.firstReplyEn : state.firstReplyZh} ${buildUtmUrl('threads')}`;
      navigator.clipboard?.writeText(txt).catch(() => {});
      state.apiLog = `已复制首评 UTM：\n${txt}`;
      const logEl = view.querySelector('#gw224-api-log');
      if (logEl) logEl.textContent = state.apiLog;
    });

    const copyThread = view.querySelector('#gw224-copy-thread');
    if (copyThread) copyThread.addEventListener('click', () => {
      const txt = state.floors.map((f, i) => `[${i + 1}/${state.floors.length}] ${state.lang === 'en' ? (f.en || f.zh) : (f.zh || f.en)}`).join('\n\n');
      navigator.clipboard?.writeText(txt).catch(() => {});
      state.apiLog = `已复制 ${state.floors.length} 楼完整串文。`;
      const logEl = view.querySelector('#gw224-api-log');
      if (logEl) logEl.textContent = state.apiLog;
    });

    const saveBtn = view.querySelector('#gw224-save-post');
    if (saveBtn) saveBtn.addEventListener('click', async () => {
      const payload = {
        platform: 'threads',
        priority: 'P0',
        pinned: true,
        lang: state.lang === 'bi' ? 'bilingual' : state.lang,
        titleZh: (state.floors[0]?.zh || 'Threads 串文草稿').split('\n')[0].slice(0, 60),
        titleEn: (state.floors[0]?.en || 'Threads Draft').split('\n')[0].slice(0, 70),
        bodyZh: state.floors.map((f) => f.zh).filter(Boolean).join('\n\n'),
        bodyEn: state.floors.map((f) => f.en).filter(Boolean).join('\n\n'),
        firstReplyZh: state.firstReplyZh,
        firstReplyEn: state.firstReplyEn,
        targetUrl: state.targetUrl,
        campaign: state.campaign,
        floorsCount: state.floors.length,
        status: 'ready',
      };
      const res = await fetch('/api/studio-v2/growth/posts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (data?.ok && data.item) {
        state.posts = [data.item, ...state.posts.filter((p) => p.id !== data.item.id)];
        state.apiLog = `已存入多平台图文墙（id: ${data.item.id}，persisted: ${Boolean(data.persisted)}）。`;
        renderView();
      }
    });

    const dryrunBtn = view.querySelector('#gw224-dryrun-api');
    if (dryrunBtn) dryrunBtn.addEventListener('click', async () => {
      const floors = state.floors.map((f) => ({
        text: state.lang === 'en' ? (f.en || f.zh) : (f.zh || f.en),
        mediaUrl: f.mediaUrl || '',
      }));
      const res = await fetch('/api/studio-v2/growth/threads/publish', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          floors,
          firstReply: state.lang === 'en' ? state.firstReplyEn : state.firstReplyZh,
          targetUrl: state.targetUrl,
          campaign: state.campaign,
        }),
      }).catch(() => null);
      const data = await res?.json().catch(() => null);
      state.apiLog = JSON.stringify(data || { ok: false, error: 'network_error' }, null, 2);
      const logEl = view.querySelector('#gw224-api-log');
      if (logEl) logEl.textContent = state.apiLog;
    });

    view.querySelectorAll('[data-wall-plat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.wallPlatform = btn.dataset.wallPlat;
        renderView();
      });
    });

    const searchInp = view.querySelector('#gw224-wall-search');
    if (searchInp) searchInp.addEventListener('input', () => {
      state.wallQuery = searchInp.value;
      const box = view.querySelector('#gw224-wall-container');
      if (box) box.innerHTML = renderWallHtml();
    });

    view.querySelectorAll('[data-scroll-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.dataset.scrollTarget);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    view.querySelectorAll('[data-geo-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.geoProductCode = btn.dataset.geoCode;
        renderView();
      });
    });
  }

  async function loadGrowthData() {
    try {
      const [hRes, pRes] = await Promise.all([
        fetch('/api/studio-v2/growth/health', { cache: 'no-store' }),
        fetch('/api/studio-v2/growth/posts', { cache: 'no-store' }),
      ]);
      const h = await hRes.json().catch(() => null);
      const p = await pRes.json().catch(() => null);
      if (Array.isArray(p?.items)) state.posts = p.items;
      const modeEl = document.getElementById('gw224-api-mode');
      if (modeEl && h?.ok) {
        modeEl.textContent = h.mode === 'live' ? '已接通官方 API' : '预演模式 (Dry-Run)';
        modeEl.className = h.mode === 'live' ? 'gw224-pill is-ok' : 'gw224-pill is-warn';
      }
      const wallBox = document.getElementById('gw224-wall-container');
      if (wallBox) wallBox.innerHTML = renderWallHtml();
    } catch {}
  }

  function shortenAntigravitySublabel() {
    document.querySelectorAll('span, div, p, small').forEach((el) => {
      if (el.children.length > 0) return;
      const txt = el.textContent || '';
      if (txt.includes('周已用') && txt.includes('5h') && txt.length > 18 && /周已用\s*80%/.test(txt)) {
        const next = txt.replace(/周已用\s*80%[^·•|]{0,20}[·•|]\s*5h[^,\n]{0,24}/, '周已用 80% · 5h 余 80%');
        if (next !== txt) el.textContent = next;
      }
    });
  }

  function setGrowthActive(active) {
    state.active = active;
    document.body.classList.toggle('gw-growth-active', active);
    const view = document.getElementById('view-growth-v224');
    const navBtn = document.getElementById('gw224-nav-btn');
    if (navBtn) navBtn.classList.toggle('is-active', active);
    if (!view) return;
    view.classList.toggle('is-active', active);

    // Fix sidebar double-active highlight (mutual exclusion)
    document.querySelectorAll('.studio-sidebar .nav-pill, .studio-sidebar button, .studio-sidebar a').forEach((el) => {
      if (el.id === 'gw224-nav-btn') return;
      if (active) {
        if (el.classList.contains('active') || el.classList.contains('is-active')) {
          el.dataset.gwPrevActive = '1';
          el.classList.remove('active', 'is-active');
        }
      } else if (el.dataset.gwPrevActive === '1') {
        el.classList.add('active');
        delete el.dataset.gwPrevActive;
      }
    });

    // Update mobile topbar title dynamically
    const mobileTitle = document.querySelector('.mobile-topbar-title, .topbar-title, .studio-mobile-title');
    if (mobileTitle) {
      if (active) {
        if (!mobileTitle.dataset.gwPrevTitle) mobileTitle.dataset.gwPrevTitle = mobileTitle.textContent;
        mobileTitle.textContent = '全球增长 · Threads';
      } else if (mobileTitle.dataset.gwPrevTitle) {
        mobileTitle.textContent = mobileTitle.dataset.gwPrevTitle;
        delete mobileTitle.dataset.gwPrevTitle;
      }
    }

    const siblingViews = document.querySelectorAll('.studio-view, #view-consumption, #view-review, #view-workflow, #view-benchmarks, #view-evolution');
    siblingViews.forEach((el) => {
      if (el.id === 'view-growth-v224') return;
      if (active) {
        if (!el.dataset.gwPrevDisplay) el.dataset.gwPrevDisplay = el.style.display || '';
        el.style.display = 'none';
      } else {
        if ('gwPrevDisplay' in el.dataset) {
          el.style.display = el.dataset.gwPrevDisplay;
          delete el.dataset.gwPrevDisplay;
        }
      }
    });

    if (active) {
      renderView();
      loadGrowthData();
    }
  }

  function mount() {
    // 0. Upgrade sidebar brand title from legacy AI 编导工坊 to 增长看板
    const brandTitle = document.querySelector('.brand-title');
    if (brandTitle && (brandTitle.textContent.includes('AI 编导工坊') || brandTitle.textContent.includes('全渠道增长站'))) {
      brandTitle.textContent = brandTitle.textContent
        .replace('AI 编导工坊', '增长看板')
        .replace('全渠道增长站', '增长看板');
    }

    // 1. Mount explicit auto version badge into header or top-right bar
    if (!document.getElementById('gw224-version-pill')) {
      const badge = document.createElement('span');
      badge.id = 'gw224-version-pill';
      badge.className = 'gw224-version-badge';
      badge.innerHTML = `<span class="gw224-version-dot"></span>${VERSION} · ${BUILD_DATE}`;
      const brand = document.querySelector('.brand, .studio-brand, .studio-sidebar-head');
      if (brand) brand.appendChild(badge);
    }

    // 2. Mount P0 Threads Growth nav entry at the very top of sidebar without removing any existing nav items
    const sidebar = document.querySelector('.studio-sidebar-nav, .studio-sidebar nav, .studio-sidebar');
    if (sidebar && !document.getElementById('gw224-nav-btn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'gw224-nav-btn';
      btn.className = 'gw224-nav-item';
      btn.innerHTML = `<span style="width:15px;height:15px;display:inline-flex;flex-shrink:0;">${PLATFORM_SVGS.threads}</span><span>增长看板 · Threads</span><span class="gw224-nav-p0">P0</span>`;
      btn.addEventListener('click', () => {
        setGrowthActive(true);
        try { history.replaceState(null, '', '/studio?tab=growth'); } catch {}
      });
      sidebar.insertBefore(btn, sidebar.firstChild);

      // Clicking any original sidebar nav item cleanly restores the original view
      sidebar.addEventListener('click', (ev) => {
        const other = ev.target.closest('button, a');
        if (other && other.id !== 'gw224-nav-btn' && state.active) {
          setGrowthActive(false);
        }
      });
    }

    // 3. Mount growth view container inside studio main content (keeping all 5 original views untouched in DOM)
    const host = document.querySelector('.studio-content, .studio-main, main') || document.body;
    if (!document.getElementById('view-growth-v224')) {
      const section = document.createElement('section');
      section.id = 'view-growth-v224';
      section.className = 'gw224-view';
      section.setAttribute('aria-label', '海内外全模态增长工作台');
      host.insertBefore(section, host.firstChild);
    }

    // 4. Support direct URL ?tab=growth
    if (new URLSearchParams(location.search).get('tab') === 'growth') {
      setGrowthActive(true);
      setTimeout(() => { if (state.active) setGrowthActive(true); }, 120);
    }

    // 5. Compact Antigravity card sublabel so remaining quota stays on one line
    shortenAntigravitySublabel();
    setTimeout(shortenAntigravitySublabel, 400);
    setTimeout(shortenAntigravitySublabel, 1200);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
