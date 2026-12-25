/* === GLOBAL GROWTH WORKBENCH FRONTEND (V228 · LINGQIAO V5 DESKTOP + 80KB REAL DATASET) === */
(function () {
  if (window.__SSJ_GROWTH_V224__) return;
  window.__SSJ_GROWTH_V224__ = true;

  const VERSION = 'v228';
  const GIT_SHA = '__GW_GIT_SHA__';
  const VERSION_LABEL = `${VERSION} · ${GIT_SHA}`;
  const THREADS_LIMIT = 500;
  document.documentElement.dataset.growthVersion = VERSION;
  document.documentElement.dataset.studioVersion = VERSION;
  document.documentElement.dataset.growthCommit = GIT_SHA;

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const NAV_SVGS = {
    overseas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19"/><path d="M12 2.5a14.5 14.5 0 0 1 0 19 14.5 14.5 0 0 1 0-19z"/></svg>',
    domestic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>',
    'assets-output': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><polygon points="10 9 15.5 12 10 15 10 9"/></svg>',
    'assets-studio': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>',
  };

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

  const PRODUCT_FILTER = [
    { id: 'all', label: '全部产品' },
    { id: 'lingqiao', label: '灵桥 Lingqiao', domain: 'https://lingqiao.dev', campaign: 'threads_lingqiao_v228' },
    { id: 'hicreator', label: 'hiCreator', domain: 'https://hicreator.ai', campaign: 'threads_hicreator_v228' },
    { id: 'aipi', label: 'AIPI', domain: 'https://aipi.so', campaign: 'threads_aipi_v228' },
    { id: 'ip', label: '个人 IP', domain: 'https://suishouji.wang', campaign: 'threads_personal_ip_v228' },
  ];

  const GEO_PROFILES = {
    lingqiao: { label: '灵桥 Lingqiao（样板）', total: 100, core: 38, platforms: 42, blog: 20, zh: 50, en: 50, badge: '第 1 号样板 · 首批 100 页就绪', ready: true },
    hicreator: { label: 'hiCreator（实战母本）', total: 0, core: 0, platforms: 0, blog: 0, zh: 0, en: 0, badge: '15 周周报实证 · 待接入直连', ready: false },
    aipi: { label: 'AIPI（待接入）', total: 0, core: 0, platforms: 0, blog: 0, zh: 0, en: 0, badge: '待接入 · 复用 product_code', ready: false },
    ip: { label: '个人 IP（待接入）', total: 0, core: 0, platforms: 0, blog: 0, zh: 0, en: 0, badge: '待接入 · 复用 product_code', ready: false },
  };

  const PRIMARY_TABS = [
    { id: 'overseas', label: '海外增长', count: '17' },
    { id: 'domestic', label: '国内增长', count: '11' },
    { id: 'assets-output', label: '素材产出', count: '72+' },
    { id: 'assets-studio', label: '素材制作', count: '18+' },
  ];

  const ASSETS_OUTPUT_SUBS = [
    { id: 'review', label: '视频审片墙（五步白盒置顶）', count: '72+' },
    { id: 'cards', label: 'Threads 串文与 3:4/4:5 图文墙', count: 'P0' },
    { id: 'benchmarks', label: '爆款素材榜（深度拆解）', count: '44k+' },
  ];

  const ASSETS_STUDIO_SUBS = [
    { id: 'composer', label: '串文 / 图文制作台（一源多端）', count: 'Threads' },
    { id: 'workflow', label: '五步白盒模具与工作流', count: '5轨WAV' },
    { id: 'evolution', label: 'AI 编导进化库', count: '18+规则' },
  ];

  // 100% real audited KPIs directly from suishouji_growth_methodology_dataset.json (concise single-line titles at 1440px)
  const OVERSEAS_KPIS = [
    { label: 'GEO 注册率', value: '12.2%', tag: '4× SEO', tone: 'ok', sub: '11/24 实测：GEO 66/541（$79）vs SEO 2.9%（$20）' },
    { label: '非品牌周注册', value: '297 人', tag: '+123.3%', tone: 'ok', sub: '12/22 周报：曝光 45,325 · 点击 3,080 · 注册率 9.64%' },
    { label: 'Ahrefs DR', value: 'DR 25.0', tag: 'PH 滞后兑现', tone: 'ok', sub: 'DR 16→21→25.0 · 域名 56→222 · 头部工具页 8 升 0 降' },
    { label: '跨站工具导流', value: '36.8%', tag: 'Lessie→hiC', tone: 'dark', sub: '12/22 单周导流翻倍至 123 人 · Lessie 实付 $100' },
    { label: '灵桥首批就绪', value: '100 页', tag: '待实战验证', tone: 'neutral', sub: 'core 38 · platforms 42 · blog 20（中 50 / 英 50）' },
  ];

  const DOMESTIC_KPIS = [
    { label: '视频号过百率', value: '92%', tag: '已获实战验证', tone: 'ok', sub: '1214–1220：总播 10.67 万 · 均播 4,446.5 · 中位数 396' },
    { label: '双端过百率', value: '63%', tag: '小红书/抖音', tone: 'ok', sub: 'XHS 中位数 124.5（¥11.01/篇）· 抖音中位数 217' },
    { label: '高价达人效率', value: '3.31×', tag: '+5.3% 预算', tone: 'ok', sub: '12/23 实证：高单价垂直组自然阅读为低价组 3.31 倍' },
    { label: 'AIPI Threads', value: '50%', tag: '4 注册 2 付费', tone: 'dark', sub: '12/24–25 实证：实收 ¥38 · Agent 场景串文冷启动' },
    { label: '反羊毛红线', value: '0.8%', tag: '硬红线', tone: 'warn', sub: '注册双送仅 0.8% 付费→改实付返奖 · 线索 ROAS 0.096 停投' },
  ];

  const cardThumb = (title, sub, accent) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><rect width="320" height="320" rx="24" fill="#F9FAFB"/><rect x="20" y="20" width="280" height="280" rx="18" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="2"/><rect x="44" y="48" width="64" height="24" rx="12" fill="${accent}"/><text x="76" y="64" font-family="sans-serif" font-size="11" font-weight="700" fill="#FFFFFF" text-anchor="middle">THREAD</text><text x="44" y="132" font-family="sans-serif" font-size="24" font-weight="800" fill="#0A0A0A">${title}</text><text x="44" y="170" font-family="sans-serif" font-size="14" fill="#64748B">${sub}</text><rect x="44" y="236" width="232" height="8" rx="4" fill="#ECEEF2"/><rect x="44" y="236" width="148" height="8" rx="4" fill="${accent}"/></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };

  const state = {
    mode: 'overseas', // 'overseas' | 'domestic' | 'assets-output' | 'assets-studio' | 'native'
    nativeTab: 'consumption',
    productFilter: 'all',
    overseasL2: 'geo',
    overseasL3: 'geo_roi_baseline',
    overseasBottomTab: 'timeseries', // 'timeseries' | 'plan30d' | 'geo_ledger' | 'docs20'
    domesticL2: 'social_ugc',
    domesticL3: 'dom_search_reach_model',
    domesticBottomTab: 'matrix11', // 'matrix11' | 'referral'
    outputSub: 'review',
    studioSub: 'composer',
    lang: 'zh',
    product: 'hicreator',
    geoProductCode: 'lingqiao',
    wallPlatform: 'all',
    wallQuery: '',
    campaign: 'threads_hicreator_v228',
    targetUrl: 'https://hicreator.ai',
    firstReplyZh: '免费体验入口放这里（主帖不放外链防限流）：',
    firstReplyEn: 'Try the full workflow here (link in first reply):',
    floors: [
      {
        id: 'f1',
        zh: '为什么别人 10 分钟就能出一条高转化短片，你还在熬夜改剪辑？\n差别不在剪辑软件，而在于把「选题 → 双语文案 → 配图 → 多端发布」跑成了流水线。',
        en: 'Why do some teams ship high-converting shorts in 10 minutes while others stay up editing?\nThe edge is not the editor — it is turning hook, copy, cards, and publishing into one pipeline.',
        mediaUrl: cardThumb('10 min / post', 'Hook · Copy · Multi-platform', '#0A0A0A'),
      },
      {
        id: 'f2',
        zh: '同一条母稿只写一次：自动拆成 Threads 串文、X Thread、小红书图文和抖音开场。\n不用来回复制粘贴，品牌调性和核心卖点始终一致。',
        en: 'Write your master angle once and map it into Threads, X, Xiaohongshu, and short video hooks.\nZero copy-paste chaos. One consistent message across every channel.',
        mediaUrl: cardThumb('1 Source -> 6', 'Threads · X · XHS · Shorts', '#1D4ED8'),
      },
      {
        id: 'f3',
        zh: '外链统一放在首评并带 UTM 归因，主帖专注把痛点和案例讲透。\n你最想先跑通哪个平台的内容获客？评论区告诉我。',
        en: 'Keep external links in the first reply with clean UTM tracking so the main thread keeps full reach.\nWhich platform are you growing first this month? Reply below.',
        mediaUrl: cardThumb('UTM Reply', 'Keep reach · Track conversions', '#2563EB'),
      },
    ],
    posts: [],
    postsLoaded: false,
    apiMode: 'dry_run',
    apiLog: '等待操作：可点击「API 预演连发」验证 Meta Threads 官方 Graph API 底座。',
  };

  let internalNativeSwitch = false;

  function getDataset() {
    return window.__SSJ_GROWTH_DATASET__ || null;
  }

  function getL1FromDataset(domainKey) {
    const ds = getDataset();
    if (!ds || !Array.isArray(ds.l1_tabs)) return null;
    const id = domainKey === 'overseas' ? 'overseas_growth' : 'domestic_growth';
    return ds.l1_tabs.find((t) => t.id === id) || null;
  }

  function shortL2Label(name) {
    return String(name || '').replace(/（.*?）/g, '').trim();
  }

  function formatMaturity(maturity) {
    const raw = String(maturity || '已核实').trim();
    const parts = raw.split('_').map((s) => s.trim()).filter(Boolean);
    const head = parts[0] || raw;
    const tail = parts.slice(1).join(' · ');

    const primaryMap = {
      '已获hiCreator实战验证': { label: '已获实战验证', tone: 'ok' },
      '已获hiCreator实战复盘验证': { label: '已获复盘验证', tone: 'ok' },
      '已获AIPI首日实战验证': { label: '已获首日实证', tone: 'ok' },
      '已获hiCreator功能上线公告验证': { label: '已获公告验证', tone: 'ok' },
      '已获hiCreator实战规划验证': { label: '已获规划验证', tone: 'ok' },
      '已获hiCreator实战规范固化': { label: '已获规范固化', tone: 'ok' },
      '已获hiCreator实战观察': { label: '已获实战观察', tone: 'ok' },
      '本地预检47/47通过': { label: '预检 47/47', tone: 'ok' },
      '事实库已同步12-25最新公告': { label: '事实库已同步', tone: 'ok' },
      '现有资产持续复用': { label: '现有资产复用', tone: 'neutral' },
      '已固化执行': { label: '已固化执行', tone: 'ok' },
    };

    const mapped = primaryMap[head] || {
      label: head.replace(/hiCreator/gi, '').slice(0, 12) || '已核实',
      tone: head.includes('待') ? 'warn' : (head.includes('已获') || head.includes('已固化') ? 'ok' : 'neutral'),
    };
    const tailTone = tail.includes('待') ? 'warn' : 'neutral';
    return { primary: mapped.label, tone: mapped.tone, note: tail, noteTone: tailTone };
  }

  function renderMaturityBadges(maturity, compact = false) {
    const m = formatMaturity(maturity);
    if (compact || !m.note) {
      return `<span class="gb-tag ${esc(m.tone)}"${m.note ? ` title="${esc(m.note)}"` : ''}>${esc(m.primary)}</span>`;
    }
    return `<span class="gb-tag-pair"><span class="gb-tag ${esc(m.tone)}">${esc(m.primary)}</span><span class="gb-tag ${esc(m.noteTone)}">${esc(m.note)}</span></span>`;
  }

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

  function renderChrome() {
    const chrome = document.getElementById('gw228-chrome');
    if (!chrome) return;
    if (state.mode === 'native') {
      chrome.classList.remove('is-visible');
      chrome.innerHTML = '';
      return;
    }

    chrome.classList.add('is-visible');
    let title = '';
    let sub = '';
    let ctaLabel = '';
    let ctaAction = '';
    let l2Html = '';

    if (state.mode === 'overseas' || state.mode === 'domestic') {
      const l1 = getL1FromDataset(state.mode);
      const l2Key = state.mode === 'overseas' ? 'overseasL2' : 'domesticL2';
      const cats = l1?.l2_categories || [];
      const activeL2 = cats.find((c) => c.id === state[l2Key]) || cats[0];
      if (activeL2) state[l2Key] = activeL2.id;

      title = state.mode === 'overseas' ? '海外增长' : '国内增长';
      sub = state.mode === 'overseas'
        ? 'GEO / SEO / 官号运营 / 外链与工具页增长 · Hanson 15 周实战方法论沉淀'
        : '社媒 UGC / 官号运营 / 广告投放 · 1,929 条社媒记录与 35 份周报实证';
      ctaLabel = '转入素材制作 →';
      ctaAction = 'jump-studio';

      l2Html = cats.map((c) => `
        <button type="button" class="gb-l2-tab ${c.id === activeL2?.id ? 'is-active' : ''}" role="tab" aria-selected="${c.id === activeL2?.id}" data-domain-l2="${esc(state.mode)}:${esc(c.id)}">
          <span>${esc(shortL2Label(c.name))}</span>
          <small>${(c.l3_tags || []).length}项</small>
        </button>
      `).join('');
    } else if (state.mode === 'assets-output') {
      title = '素材产出';
      sub = '完整保留 72+ 条可播视频审片墙、五步白盒置顶、Threads 串文与 44,020+ 爆款素材榜';
      ctaLabel = '+ 去制作新素材';
      ctaAction = 'jump-studio';
      l2Html = ASSETS_OUTPUT_SUBS.map((it) => `
        <button type="button" class="gb-l2-tab ${it.id === state.outputSub ? 'is-active' : ''}" role="tab" aria-selected="${it.id === state.outputSub}" data-subbar-switch="assets-output:${esc(it.id)}">
          <span>${esc(it.label)}</span>
          <small>${esc(it.count)}</small>
        </button>
      `).join('');
    } else if (state.mode === 'assets-studio') {
      title = '素材制作';
      sub = '一源多端串文图文制作台 · 五步白盒模具（5 轨 WAV 独听）· 18+ AI 编导进化库';
      ctaLabel = '查看素材产出 →';
      ctaAction = 'jump-output';
      l2Html = ASSETS_STUDIO_SUBS.map((it) => `
        <button type="button" class="gb-l2-tab ${it.id === state.studioSub ? 'is-active' : ''}" role="tab" aria-selected="${it.id === state.studioSub}" data-subbar-switch="assets-studio:${esc(it.id)}">
          <span>${esc(it.label)}</span>
          <small>${esc(it.count)}</small>
        </button>
      `).join('');
    }

    chrome.innerHTML = `
      <div class="gb-topbar">
        <div class="gb-topbar-l">
          <h1>${esc(title)}</h1>
          <span>${esc(sub)}</span>
        </div>
        <div class="gb-topbar-r">
          <div class="gb-seg" role="group" aria-label="产品线切换">
            ${PRODUCT_FILTER.map((pf) => `<button type="button" class="${state.productFilter === pf.id ? 'is-active' : ''}" data-global-prod="${esc(pf.id)}">${esc(pf.label)}</button>`).join('')}
          </div>
          <button type="button" class="gb-cta" data-chrome-cta="${esc(ctaAction)}">${esc(ctaLabel)}</button>
        </div>
      </div>
      <div class="gb-l2-bar" role="tablist" aria-label="${esc(title)}二级导航">
        ${l2Html}
      </div>
    `;

    chrome.querySelectorAll('[data-global-prod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.globalProd;
        state.productFilter = id;
        if (id !== 'all') {
          state.geoProductCode = id;
          const pf = PRODUCT_FILTER.find((x) => x.id === id);
          if (pf?.domain) {
            state.product = id;
            state.targetUrl = pf.domain;
            state.campaign = pf.campaign;
          }
        }
        renderChrome();
        renderView();
      });
    });

    chrome.querySelectorAll('[data-domain-l2]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [dom, l2] = String(btn.dataset.domainL2 || '').split(':');
        const l1 = getL1FromDataset(dom);
        const cat = (l1?.l2_categories || []).find((c) => c.id === l2);
        if (!cat) return;
        if (dom === 'overseas') {
          state.overseasL2 = l2;
          state.overseasL3 = cat.l3_tags?.[0]?.id || '';
        } else {
          state.domesticL2 = l2;
          state.domesticL3 = cat.l3_tags?.[0]?.id || '';
        }
        syncUrl();
        renderChrome();
        renderView();
      });
    });

    chrome.querySelectorAll('[data-subbar-switch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [m, sub] = String(btn.dataset.subbarSwitch || '').split(':');
        activatePrimary(m, { sub });
      });
    });

    const ctaBtn = chrome.querySelector('[data-chrome-cta]');
    if (ctaBtn) {
      ctaBtn.addEventListener('click', () => {
        if (ctaBtn.dataset.chromeCta === 'jump-studio') activatePrimary('assets-studio', { sub: 'composer' });
        else activatePrimary('assets-output', { sub: 'review' });
      });
    }
  }

  function renderOverseasBottomPanel(ds) {
    const tab = state.overseasBottomTab;
    const series = ds?.seo_weekly_timeseries || [];
    const plan = ds?.our_products_30d_action_plan || {};
    const docs = ds?.meta?.audit_coverage?.hanson_docs || [];
    const gp = GEO_PROFILES[state.geoProductCode] || GEO_PROFILES.lingqiao;
    const pct = (n) => (gp.total > 0 ? Math.round((n / gp.total) * 100) : 0);

    let bodyHtml = '';
    if (tab === 'timeseries') {
      bodyHtml = `
        <div class="gb-table-wrap">
          <table class="gb-table">
            <thead><tr><th style="width:120px;">统计周期</th><th style="width:190px;">Hanson 周报 / 复盘</th><th>核心量化发现与拐点（100% 一手实盘数据）</th></tr></thead>
            <tbody>
              ${series.map((row) => `
                <tr>
                  <td><strong style="font-family:var(--gb-mono);font-size:11.5px;">${esc(row.period)}</strong></td>
                  <td><span class="gb-tag">${esc(row.doc)}</span></td>
                  <td>${esc(row.highlight)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (tab === 'plan30d') {
      bodyHtml = `
        <div class="gb-table-wrap">
          <table class="gb-table">
            <thead><tr><th style="width:68px;">优先级</th><th style="width:160px;">落地模块</th><th>我方产品（灵桥 / 随手记 / hiCreator）30 天可执行动作</th><th style="width:150px;">成熟度标注</th></tr></thead>
            <tbody>
              ${(plan.priorities || []).map((p) => `
                <tr>
                  <td><span class="gb-tag ${p.priority === 'P0' ? 'dark' : ''}">${esc(p.priority)}</span></td>
                  <td><strong>${esc(p.area)}</strong></td>
                  <td>${esc(p.action)}</td>
                  <td><span class="gb-tag warn">${esc(plan.maturity || '待实战验证 / 仅实验建议')}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (tab === 'geo_ledger') {
      bodyHtml = `
        <div class="gb-card-body">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <div class="gb-l3-pills">
              ${Object.keys(GEO_PROFILES).map((code) => `<button type="button" class="gb-pill ${state.geoProductCode === code ? 'is-active' : ''}" data-geo-code="${esc(code)}">${esc(GEO_PROFILES[code].label)}</button>`).join('')}
            </div>
            <span class="gb-tag ${gp.ready ? 'ok' : ''}">${esc(gp.badge)} · 总计 ${gp.total} 页（中 ${gp.zh} / 英 ${gp.en}）</span>
          </div>
          <div class="gb-grid-3" style="margin-bottom:12px;">
            <div class="gw226-stat-box">
              <div class="gw226-stat-box-num">${gp.core}</div>
              <div class="gw226-stat-box-label">core 核心产品 / 功能页（${pct(gp.core)}%）</div>
            </div>
            <div class="gw226-stat-box">
              <div class="gw226-stat-box-num">${gp.platforms}</div>
              <div class="gw226-stat-box-label">platforms 平台落地页（${pct(gp.platforms)}%）</div>
            </div>
            <div class="gw226-stat-box">
              <div class="gw226-stat-box-num">${gp.blog}</div>
              <div class="gw226-stat-box-label">blog 深度指南博客页（${pct(gp.blog)}%）</div>
            </div>
          </div>
          <div class="gb-grid-4">
            <div class="gw226-stat-box"><div class="gw226-stat-box-num">0</div><div class="gw226-stat-box-label">GSC 收录数（待接入）</div></div>
            <div class="gw226-stat-box"><div class="gw226-stat-box-num">0</div><div class="gw226-stat-box-label">搜索展现（待接入）</div></div>
            <div class="gw226-stat-box"><div class="gw226-stat-box-num">0</div><div class="gw226-stat-box-label">自然点击（待接入）</div></div>
            <div class="gw226-stat-box"><div class="gw226-stat-box-num">0</div><div class="gw226-stat-box-label">AI 引用追踪（待接入）</div></div>
          </div>
          <div class="gw226-empty-box">暂无灵桥线上真实收录/点击回流；接入 GSC / Bing Webmaster 后按 product_code 自动回填，严禁造假。</div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="gb-table-wrap">
          <table class="gb-table">
            <thead><tr><th style="width:150px;">周期</th><th>Hanson 核心文档标题（20 篇一手真源）</th><th style="width:150px;">来源群</th><th style="width:90px;">飞书原稿</th></tr></thead>
            <tbody>
              ${docs.map((d) => `
                <tr>
                  <td style="font-family:var(--gb-mono);font-size:11.5px;">${esc(d.period)}</td>
                  <td><strong>${esc(d.title)}</strong></td>
                  <td><span class="gb-tag">${esc(d.source_group)}</span></td>
                  <td><a class="gb-source-link" href="${esc(d.url)}" target="_blank" rel="noopener">查看 ↗</a></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    return `
      <section class="gb-card">
        <div class="gb-card-hd">
          <h2>海外增长实盘演进与多产品落地执行表</h2>
          <div class="gb-card-tabs" role="tablist">
            <button type="button" class="gb-card-tab ${tab === 'timeseries' ? 'is-active' : ''}" data-overseas-bottom="timeseries">Hanson 15 周时间轴 (${series.length})</button>
            <button type="button" class="gb-card-tab ${tab === 'plan30d' ? 'is-active' : ''}" data-overseas-bottom="plan30d">我方产品 30 天落地表 (${(plan.priorities || []).length})</button>
            <button type="button" class="gb-card-tab ${tab === 'geo_ledger' ? 'is-active' : ''}" data-overseas-bottom="geo_ledger">多产品 100 页就绪台账</button>
            <button type="button" class="gb-card-tab ${tab === 'docs20' ? 'is-active' : ''}" data-overseas-bottom="docs20">Hanson 20 篇真源索引</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function renderDomesticBottomPanel(l1) {
    const tab = state.domesticBottomTab;
    const allRows = [];
    for (const cat of (l1?.l2_categories || [])) {
      for (const l3 of (cat.l3_tags || [])) {
        allRows.push({ l2Id: cat.id, l2Name: shortL2Label(cat.name), l3 });
      }
    }

    const bodyHtml = tab === 'matrix11'
      ? `
        <div class="gb-table-wrap">
          <table class="gb-table">
            <thead><tr><th style="width:96px;">二级模块</th><th style="width:220px;">三级方法论模块</th><th>核心实证结论摘要</th><th style="width:160px;">成熟度</th><th style="width:110px;">动作</th></tr></thead>
            <tbody>
              ${allRows.map(({ l2Id, l2Name, l3 }) => `
                <tr>
                  <td><span class="gb-tag dark">${esc(l2Name)}</span></td>
                  <td><strong>${esc(l3.name)}</strong></td>
                  <td>${esc((l3.key_metrics?.[0] || l3.methodology || '').slice(0, 96))}</td>
                  <td>${renderMaturityBadges(l3.maturity)}</td>
                  <td><button type="button" class="gb-inline-action" data-send-to-studio="${esc(l3.name)}|${esc(l3.methodology || '')}">转入素材制作 →</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `
      : `
        <div class="gb-card-body">
          <div class="gb-grid-4" style="margin-bottom:10px;">
            <div class="gw226-stat-box"><div class="gw226-stat-box-num">0</div><div class="gw226-stat-box-label">邀请人数（真实空态）</div></div>
            <div class="gw226-stat-box"><div class="gw226-stat-box-num">0</div><div class="gw226-stat-box-label">激活人数（真实空态）</div></div>
            <div class="gw226-stat-box"><div class="gw226-stat-box-num">0</div><div class="gw226-stat-box-label">付费转化（真实空态）</div></div>
            <div class="gw226-stat-box"><div class="gw226-stat-box-num">¥0.00</div><div class="gw226-stat-box-label">累计奖励（实付才返奖）</div></div>
          </div>
          <div class="gw226-empty-box">防薅羊毛铁律：hiCreator 实证「注册双送积分」付费率仅 0.8%，已强制锁死「被邀请人实付后返奖 + B2B 分销按年阶梯分佣（KEVIN9 ¥1,998 / CXQ665 ¥1,298）」。当前本看板为真实空态 / 0，接入回调后自动展示。</div>
        </div>
      `;

    return `
      <section class="gb-card">
        <div class="gb-card-hd">
          <h2>国内社媒方法论全景库与「转入素材制作」联动</h2>
          <div class="gb-card-tabs" role="tablist">
            <button type="button" class="gb-card-tab ${tab === 'matrix11' ? 'is-active' : ''}" data-domestic-bottom="matrix11">全部 11 项三级方法论</button>
            <button type="button" class="gb-card-tab ${tab === 'referral' ? 'is-active' : ''}" data-domestic-bottom="referral">转介绍空态看板（0 / 防羊毛）</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function renderMethodologyDomain(domainKey) {
    const ds = getDataset();
    const l1 = getL1FromDataset(domainKey);
    if (!ds || !l1) return '<section class="gb-card"><div class="gb-card-body">方法论数据集未加载。</div></section>';

    const l2Key = domainKey === 'overseas' ? 'overseasL2' : 'domesticL2';
    const l3Key = domainKey === 'overseas' ? 'overseasL3' : 'domesticL3';
    const cats = l1.l2_categories || [];
    const activeL2 = cats.find((c) => c.id === state[l2Key]) || cats[0];
    state[l2Key] = activeL2.id;
    const l3List = activeL2.l3_tags || [];
    const activeL3 = l3List.find((t) => t.id === state[l3Key]) || l3List[0];
    state[l3Key] = activeL3.id;

    const kpis = domainKey === 'overseas' ? OVERSEAS_KPIS : DOMESTIC_KPIS;
    const metrics = activeL3.key_metrics || [];
    const sops = activeL3.actionable_sop || [];
    const sources = activeL3.sources || [];
    const windowNote = domainKey === 'overseas'
      ? `实证源：Hanson 15 周 20 篇核心周报 · ${ds.meta?.audit_coverage?.overseas_group?.date_range || '08-25 ~ 12-22'}`
      : `实证源：国内社媒 1,929 帖 + 35 篇文档 + AIPI Threads · ${ds.meta?.audit_coverage?.domestic_group?.date_range || '08-15 ~ 12-25'}`;

    return `
      <div class="gb-l3-row">
        <div class="gb-l3-pills" role="tablist" aria-label="${esc(activeL2.name)}三级方法论胶囊">
          ${l3List.map((t) => `
            <button type="button" class="gb-pill ${t.id === activeL3.id ? 'is-active' : ''}" role="tab" aria-selected="${t.id === activeL3.id}" data-domain-l3="${esc(domainKey)}:${esc(t.id)}">
              <span>${esc(t.name)}</span>
            </button>
          `).join('')}
        </div>
        <span class="gb-source-tag">${esc(windowNote)}</span>
      </div>

      <div class="gb-funnel-5" aria-label="${esc(l1.name)}五列核心指标漏斗">
        ${kpis.map((k) => `
          <div class="gb-kpi">
            <div class="gb-kpi-k">
              <span>${esc(k.label)}</span>
              <span class="gb-tag ${esc(k.tone)}">${esc(k.tag)}</span>
            </div>
            <div class="gb-kpi-v">${esc(k.value)}</div>
            <div class="gb-kpi-sub">${esc(k.sub)}</div>
          </div>
        `).join('')}
      </div>

      <div class="gb-grid-7-5">
        <section class="gb-card">
          <div class="gb-card-hd">
            <h2>${esc(shortL2Label(activeL2.name))} · ${esc(activeL3.name)}</h2>
            ${renderMaturityBadges(activeL3.maturity)}
          </div>
          <p class="gb-method-quote"><strong>核心方法论：</strong>${esc(activeL3.methodology || activeL2.summary || '')}</p>
          <div class="gb-table-wrap">
            <table class="gb-table">
              <thead><tr><th style="width:52px;">#</th><th>一手实证数据与量化证据（零编造）</th></tr></thead>
              <tbody>
                ${metrics.map((m, idx) => `
                  <tr>
                    <td style="font-family:var(--gb-mono);color:var(--gb-ink-3);">0${idx + 1}</td>
                    <td><strong>${esc(m)}</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${sources.length ? `
            <div class="gb-sources-bar">
              <span style="font-size:11px;color:var(--gb-ink-3);font-weight:600;">飞书真源：</span>
              ${sources.map((s) => s.url
                ? `<a class="gb-source-link" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)} · ${esc(s.date || '')} ↗</a>`
                : `<span class="gb-source-link">${esc(s.title)} · ${esc(s.date || '')}</span>`
              ).join('')}
            </div>
          ` : ''}
        </section>

        <section class="gb-card">
          <div class="gb-card-hd">
            <h2>可执行 SOP 清单</h2>
            <span>${esc(domainKey === 'overseas' ? '可复用于灵桥 / hiCreator / AIPI' : '可直接下发兼职与内容产线')}</span>
          </div>
          <div class="gb-sop-list">
            ${sops.map((step, i) => `
              <div class="gb-sop-item">
                <div class="gb-sop-l">
                  <span class="gb-step-num">${i + 1}</span>
                  <div>
                    <b>${esc(step)}</b>
                    <span>模块：${esc(activeL3.name)}</span>
                  </div>
                </div>
                <span class="gb-tag ${i === 0 ? 'dark' : ''}">${i === 0 ? '优先执行' : 'SOP'}</span>
              </div>
            `).join('')}
            <div class="gb-sop-item" style="background:#FFFFFF;">
              <div class="gb-sop-l">
                <span class="gb-step-num" style="background:#F1F5F9;color:#0A0A0A;">→</span>
                <div>
                  <b>一键带入「素材制作」生成多端内容</b>
                  <span>自动填充本条方法论切入角度到 Threads / X / 小红书母稿</span>
                </div>
              </div>
              <button type="button" class="gb-inline-action" data-send-to-studio="${esc(activeL3.name)}|${esc(activeL3.methodology || '')}">转入制作 →</button>
            </div>
          </div>
        </section>
      </div>

      ${domainKey === 'overseas' ? renderOverseasBottomPanel(ds) : renderDomesticBottomPanel(l1)}
    `;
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
          <div style="color:#475569;">${esc((f1.en || f1.zh).slice(0, 120))}…</div>
          <div style="margin-top:4px;font-size:11px;color:#64748B;">首评 UTM: ${esc(utmX.slice(0, 48))}…</div>
        </div>
        <div class="gw224-map-card">
          <div style="display:flex;align-items:center;gap:6px;font-weight:700;margin-bottom:5px;">
            <span style="width:14px;height:14px;display:inline-flex;">${PLATFORM_SVGS.xiaohongshu}</span> 小红书图文（主文零品牌）
          </div>
          <div style="color:#475569;">${esc((f1.zh || f1.en).slice(0, 88))}</div>
          <div style="margin-top:4px;font-size:11px;color:#64748B;">首评软承接: ${esc(utmXhs.slice(0, 42))}…</div>
        </div>
        <div class="gw224-map-card">
          <div style="display:flex;align-items:center;gap:6px;font-weight:700;margin-bottom:5px;">
            <span style="width:14px;height:14px;display:inline-flex;">${PLATFORM_SVGS.douyin}</span> 抖音 12s 口播 Hook
          </div>
          <div style="color:#475569;">【开场】${esc((f1.zh || '').split('\n')[0] || '直接给结论')}</div>
          <div style="margin-top:4px;font-size:11px;color:#64748B;">中段: ${esc(rest.slice(0, 56))}…</div>
        </div>
        <div class="gw224-map-card">
          <div style="display:flex;align-items:center;gap:6px;font-weight:700;margin-bottom:5px;">
            <span style="width:14px;height:14px;display:inline-flex;">${PLATFORM_SVGS.youtube}</span> Shorts / TikTok 英文版
          </div>
          <div style="color:#475569;">${esc((f1.en || f1.zh).slice(0, 96))}…</div>
          <div style="margin-top:4px;font-size:11px;color:#64748B;">建议节奏: ≤15s 快切</div>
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
      return '<div class="gw226-empty-box">当前筛选下暂无内容卡，可在「素材制作 → 串文 / 图文制作台」保存一条新串文。</div>';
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
            <span class="gb-tag ${p.priority === 'P0' ? 'dark' : ''}">${p.pinned ? '置顶 ' : ''}${esc(p.priority || 'P1')}</span>
          </div>
          <div style="font-size:13px;font-weight:700;line-height:1.38;">${esc(title)}</div>
          <div class="gw224-post-body">${esc(body)}</div>
          <div class="gw224-post-meta">
            <span>${esc(p.floorsCount || 1)} 楼</span>
            <span>·</span>
            <span>${p.status === 'ready' ? '待发' : '草稿'}</span>
            ${p.utmUrl ? '<span>·</span><span style="color:#1D4ED8;font-weight:600;">UTM</span>' : ''}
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

  function renderCardsOutputView() {
    return `
      <section class="gb-card">
        <div class="gb-card-hd">
          <h2>
            <span style="width:15px;height:15px;display:inline-flex;">${PLATFORM_SVGS.threads}</span>
            Threads 多楼层串文与 3:4/4:5 图文成果墙（共 ${state.posts.length || 7} 张 · 官方矢量 SVG）
          </h2>
          <div style="display:flex;align-items:center;gap:8px;">
            <div class="gb-seg" role="tablist" aria-label="语言模式">
              <button type="button" data-lang="zh" class="${state.lang === 'zh' ? 'is-active' : ''}">中文</button>
              <button type="button" data-lang="en" class="${state.lang === 'en' ? 'is-active' : ''}">EN</button>
              <button type="button" data-lang="bi" class="${state.lang === 'bi' ? 'is-active' : ''}">双语</button>
            </div>
            <input type="text" class="gw224-input" id="gw224-wall-search" style="width:220px;" value="${esc(state.wallQuery)}" placeholder="搜索标题 / 正文…">
          </div>
        </div>
        <div class="gb-card-body">
          <div class="gw224-wall-filters">
            ${Object.keys(PLATFORM_NAMES).map((key) => `
              <button type="button" class="gw224-plat-chip ${state.wallPlatform === key ? 'is-active' : ''}" data-wall-plat="${key}">
                ${PLATFORM_SVGS[key]} ${esc(PLATFORM_NAMES[key])}
              </button>
            `).join('')}
          </div>
          <div id="gw224-wall-container">${renderWallHtml()}</div>
        </div>
      </section>
    `;
  }

  function renderComposerStudioView() {
    const utmUrl = buildUtmUrl('threads');
    const firstReplyText = state.lang === 'en' ? state.firstReplyEn : state.firstReplyZh;
    return `
      <div class="gb-l3-row">
        <div class="gb-l3-pills" role="group" aria-label="推广标的">
          ${PRODUCT_FILTER.filter((p) => p.id !== 'all').map((pl) => `<button type="button" class="gb-pill ${state.product === pl.id ? 'is-active' : ''}" data-product-line="${esc(pl.id)}">${esc(pl.label)}</button>`).join('')}
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div class="gb-seg" role="tablist" aria-label="语言模式">
            <button type="button" data-lang="zh" class="${state.lang === 'zh' ? 'is-active' : ''}">中文</button>
            <button type="button" data-lang="en" class="${state.lang === 'en' ? 'is-active' : ''}">EN</button>
            <button type="button" data-lang="bi" class="${state.lang === 'bi' ? 'is-active' : ''}">双语</button>
          </div>
          <button type="button" class="gw224-btn" id="gw224-add-floor">+ 新增楼层</button>
          <button type="button" class="gw224-btn" id="gw224-save-post">存入图文墙</button>
          <button type="button" class="gw224-btn is-primary" id="gw224-dryrun-api">API 预演连发</button>
        </div>
      </div>

      <div class="gb-grid-7-5">
        <div style="display:flex;flex-direction:column;gap:14px;">
          <section class="gb-card">
            <div class="gb-card-hd">
              <h2>
                <span style="width:15px;height:15px;display:inline-flex;">${PLATFORM_SVGS.threads}</span>
                Threads 多楼层串文编排（${state.floors.length} 楼）
              </h2>
              <span class="gb-tag ok">主帖禁外链 · 每楼 ≤500 字</span>
            </div>
            <div class="gb-card-body" id="gw224-floors-container">${renderFloorsHtml()}</div>
          </section>

          <section class="gb-card">
            <div class="gb-card-hd">
              <h2>一源多端自动映射</h2>
              <span>Threads → X / 小红书 / 抖音 / Shorts</span>
            </div>
            <div class="gb-card-body">${renderMultiPlatformPreview()}</div>
          </section>
        </div>

        <aside style="display:flex;flex-direction:column;gap:14px;">
          <section class="gb-card">
            <div class="gb-card-hd">
              <h2>首评防降权 UTM 短链</h2>
              <span class="gb-tag ok">utm_source=threads</span>
            </div>
            <div class="gb-card-body">
              <div style="display:grid;gap:8px;margin-bottom:10px;">
                <input type="text" class="gw224-input" id="gw224-target-url" value="${esc(state.targetUrl)}" placeholder="目标落地页 URL">
                <input type="text" class="gw224-input" id="gw224-campaign" value="${esc(state.campaign)}" placeholder="utm_campaign 标识">
                <textarea class="gw224-textarea" style="min-height:52px;" id="gw224-first-reply" placeholder="首评引导文案...">${esc(firstReplyText)}</textarea>
              </div>
              <div class="gw224-utm-box" id="gw224-utm-preview">${esc(firstReplyText)} ${esc(utmUrl)}</div>
              <div style="display:flex;gap:8px;margin-top:10px;">
                <button type="button" class="gw224-btn is-primary" id="gw224-copy-reply" style="flex:1;">复制首评 + UTM</button>
                <button type="button" class="gw224-btn" id="gw224-copy-thread" style="flex:1;">复制全楼串文</button>
              </div>
            </div>
          </section>

          <section class="gb-card">
            <div class="gb-card-hd">
              <h2>官方 Threads API 连发底座</h2>
              <span class="gb-tag ${state.apiMode === 'live' ? 'ok' : 'warn'}" id="gw224-api-mode">${state.apiMode === 'live' ? '已接通官方 API' : '预演模式 (Dry-Run)'}</span>
            </div>
            <div class="gb-card-body">
              <div class="gw224-log" id="gw224-api-log">${esc(state.apiLog)}</div>
            </div>
          </section>
        </aside>
      </div>
    `;
  }

  function renderView() {
    const view = document.getElementById('view-growth-v224');
    if (!view) return;
    if (state.mode === 'overseas') {
      view.innerHTML = renderMethodologyDomain('overseas');
    } else if (state.mode === 'domestic') {
      view.innerHTML = renderMethodologyDomain('domestic');
    } else if (state.mode === 'assets-output' && state.outputSub === 'cards') {
      view.innerHTML = renderCardsOutputView();
    } else if (state.mode === 'assets-studio' && state.studioSub === 'composer') {
      view.innerHTML = renderComposerStudioView();
    } else {
      return;
    }
    bindViewEvents(view);
  }

  function bindViewEvents(view) {
    view.querySelectorAll('[data-domain-l3]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [dom, l3] = String(btn.dataset.domainL3 || '').split(':');
        if (dom === 'overseas') state.overseasL3 = l3;
        else state.domesticL3 = l3;
        syncUrl();
        renderView();
      });
    });

    view.querySelectorAll('[data-overseas-bottom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.overseasBottomTab = btn.dataset.overseasBottom;
        renderView();
      });
    });

    view.querySelectorAll('[data-domestic-bottom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.domesticBottomTab = btn.dataset.domesticBottom;
        renderView();
      });
    });

    view.querySelectorAll('[data-geo-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.geoProductCode = btn.dataset.geoCode;
        renderView();
      });
    });

    view.querySelectorAll('[data-send-to-studio]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [topic, angle] = String(btn.dataset.sendToStudio || '').split('|');
        if (topic) {
          state.floors[0].zh = `【实测方法论】${topic}\n${(angle || '').slice(0, 220)}`;
        }
        activatePrimary('assets-studio', { sub: 'composer' });
      });
    });

    view.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => { state.lang = btn.dataset.lang; renderView(); });
    });

    view.querySelectorAll('[data-product-line]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pl = PRODUCT_FILTER.find((x) => x.id === btn.dataset.productLine);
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
      inp.addEventListener('change', () => { state.floors[Number(inp.dataset.floorMedia)].mediaUrl = inp.value.trim(); renderView(); });
    });

    view.querySelectorAll('[data-floor-file]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const file = inp.files?.[0];
        if (!file) return;
        const idx = Number(inp.dataset.floorFile);
        const reader = new FileReader();
        reader.onload = () => { state.floors[idx].mediaUrl = String(reader.result || ''); renderView(); };
        reader.readAsDataURL(file);
      });
    });

    view.querySelectorAll('[data-del-media]').forEach((btn) => {
      btn.addEventListener('click', () => { state.floors[Number(btn.dataset.delMedia)].mediaUrl = ''; renderView(); });
    });

    view.querySelectorAll('[data-del-floor]').forEach((btn) => {
      btn.addEventListener('click', () => { state.floors.splice(Number(btn.dataset.delFloor), 1); renderView(); });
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
        platform: 'threads', priority: 'P0', pinned: true,
        lang: state.lang === 'bi' ? 'bilingual' : state.lang,
        titleZh: (state.floors[0]?.zh || 'Threads 串文草稿').split('\n')[0].slice(0, 60),
        titleEn: (state.floors[0]?.en || 'Threads Draft').split('\n')[0].slice(0, 70),
        bodyZh: state.floors.map((f) => f.zh).filter(Boolean).join('\n\n'),
        bodyEn: state.floors.map((f) => f.en).filter(Boolean).join('\n\n'),
        firstReplyZh: state.firstReplyZh, firstReplyEn: state.firstReplyEn,
        targetUrl: state.targetUrl, campaign: state.campaign,
        floorsCount: state.floors.length, status: 'ready',
      };
      const res = await fetch('/api/studio-v2/growth/posts', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
      }).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (data?.ok && data.item) {
        state.posts = [data.item, ...state.posts.filter((p) => p.id !== data.item.id)];
        state.apiLog = `已存入多平台图文墙（id: ${data.item.id}，persisted: ${Boolean(data.persisted)}）。`;
        const logEl = view.querySelector('#gw224-api-log');
        if (logEl) logEl.textContent = state.apiLog;
      }
    });

    const dryrunBtn = view.querySelector('#gw224-dryrun-api');
    if (dryrunBtn) dryrunBtn.addEventListener('click', async () => {
      const floors = state.floors.map((f) => ({
        text: state.lang === 'en' ? (f.en || f.zh) : (f.zh || f.en),
        mediaUrl: f.mediaUrl || '',
      }));
      const res = await fetch('/api/studio-v2/growth/threads/publish', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          floors,
          firstReply: state.lang === 'en' ? state.firstReplyEn : state.firstReplyZh,
          targetUrl: state.targetUrl, campaign: state.campaign,
        }),
      }).catch(() => null);
      const data = await res?.json().catch(() => null);
      state.apiLog = JSON.stringify(data || { ok: false, error: 'network_error' }, null, 2);
      const logEl = view.querySelector('#gw224-api-log');
      if (logEl) logEl.textContent = state.apiLog;
    });

    view.querySelectorAll('[data-wall-plat]').forEach((btn) => {
      btn.addEventListener('click', () => { state.wallPlatform = btn.dataset.wallPlat; renderView(); });
    });

    const searchInp = view.querySelector('#gw224-wall-search');
    if (searchInp) searchInp.addEventListener('input', () => {
      state.wallQuery = searchInp.value;
      const box = view.querySelector('#gw224-wall-container');
      if (box) box.innerHTML = renderWallHtml();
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
      if (Array.isArray(p?.items)) { state.posts = p.items; state.postsLoaded = true; }
      if (h?.ok) state.apiMode = h.mode === 'live' ? 'live' : 'dry_run';
      const modeEl = document.getElementById('gw224-api-mode');
      if (modeEl && h?.ok) {
        modeEl.textContent = h.mode === 'live' ? '已接通官方 API' : '预演模式 (Dry-Run)';
        modeEl.className = h.mode === 'live' ? 'gb-tag ok' : 'gb-tag warn';
      }
      const wallBox = document.getElementById('gw224-wall-container');
      if (wallBox) wallBox.innerHTML = renderWallHtml();
    } catch {}
  }

  function triggerNativeTab(tabName) {
    const nativeBtn = document.querySelector(`.studio-sidebar .nav-pill[data-tab="${tabName}"]`);
    if (nativeBtn) {
      internalNativeSwitch = true;
      try { nativeBtn.click(); } finally { internalNativeSwitch = false; }
    }
    document.querySelectorAll('.view-pane').forEach((el) => { el.hidden = el.dataset.view !== tabName; });
    const sideFilters = document.getElementById('sidebar-review-filters');
    if (sideFilters) sideFilters.hidden = tabName !== 'review';
  }

  function hideAllNativeViews() {
    document.querySelectorAll('.view-pane').forEach((el) => { el.hidden = true; });
    const sideFilters = document.getElementById('sidebar-review-filters');
    if (sideFilters) sideFilters.hidden = true;
  }

  function updateSidebarHighlights() {
    const isPrimary = state.mode !== 'native';
    document.body.classList.toggle('gw-primary-active', isPrimary);
    document.querySelectorAll('.gw228-nav-btn').forEach((btn) => {
      const active = isPrimary && btn.dataset.gwPrimary === state.mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  function syncUrl() {
    try {
      const sp = new URLSearchParams();
      if (state.mode === 'overseas') {
        sp.set('tab', 'overseas');
        if (state.overseasL2) sp.set('l2', state.overseasL2);
        if (state.overseasL3) sp.set('l3', state.overseasL3);
      } else if (state.mode === 'domestic') {
        sp.set('tab', 'domestic');
        if (state.domesticL2) sp.set('l2', state.domesticL2);
        if (state.domesticL3) sp.set('l3', state.domesticL3);
      } else if (state.mode === 'assets-output') {
        sp.set('tab', 'assets-output');
        sp.set('sub', state.outputSub);
      } else if (state.mode === 'assets-studio') {
        sp.set('tab', 'assets-studio');
        sp.set('sub', state.studioSub);
      } else {
        sp.set('tab', state.nativeTab || 'consumption');
      }
      history.replaceState(null, '', `${location.pathname}?${sp.toString()}`);
    } catch {}
  }

  function activatePrimary(mode, opts = {}) {
    state.mode = mode;
    if (opts.l2) {
      if (mode === 'overseas') state.overseasL2 = opts.l2;
      if (mode === 'domestic') state.domesticL2 = opts.l2;
    }
    if (opts.l3) {
      if (mode === 'overseas') state.overseasL3 = opts.l3;
      if (mode === 'domestic') state.domesticL3 = opts.l3;
    }
    if (mode === 'assets-output' && opts.sub) state.outputSub = opts.sub;
    if (mode === 'assets-studio' && opts.sub) state.studioSub = opts.sub;

    const view = document.getElementById('view-growth-v224');
    updateSidebarHighlights();
    renderChrome();

    if (mode === 'overseas' || mode === 'domestic') {
      hideAllNativeViews();
      if (view) view.classList.add('is-active');
      renderView();
    } else if (mode === 'assets-output') {
      if (state.outputSub === 'cards') {
        hideAllNativeViews();
        if (view) view.classList.add('is-active');
        renderView();
        if (!state.postsLoaded) loadGrowthData();
      } else {
        if (view) view.classList.remove('is-active');
        triggerNativeTab(state.outputSub === 'benchmarks' ? 'benchmarks' : 'review');
      }
    } else if (mode === 'assets-studio') {
      if (state.studioSub === 'composer') {
        hideAllNativeViews();
        if (view) view.classList.add('is-active');
        renderView();
        if (!state.postsLoaded) loadGrowthData();
      } else {
        if (view) view.classList.remove('is-active');
        triggerNativeTab(state.studioSub === 'evolution' ? 'evolution' : 'workflow');
      }
    }

    if (!opts.skipUrl) syncUrl();
  }

  function activateNative(tabName, opts = {}) {
    state.mode = 'native';
    state.nativeTab = tabName;
    const view = document.getElementById('view-growth-v224');
    if (view) view.classList.remove('is-active');
    renderChrome();
    updateSidebarHighlights();
    if (!opts.alreadyTriggered) triggerNativeTab(tabName);
    if (!opts.skipUrl) syncUrl();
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

  function applyInitialRoute() {
    const sp = new URLSearchParams(location.search);
    const rawTab = (sp.get('tab') || '').toLowerCase();
    const l2 = sp.get('l2') || '';
    const l3 = sp.get('l3') || '';
    const sub = (sp.get('sub') || '').toLowerCase();
    const hasProjectOrSeries = Boolean(sp.get('project') || sp.get('series'));

    if (hasProjectOrSeries || rawTab === 'review') {
      activatePrimary('assets-output', { sub: 'review', skipUrl: hasProjectOrSeries });
    } else if (rawTab === 'benchmarks') {
      activatePrimary('assets-output', { sub: 'benchmarks' });
    } else if (rawTab === 'workflow') {
      activatePrimary('assets-studio', { sub: 'workflow' });
    } else if (rawTab === 'evolution') {
      activatePrimary('assets-studio', { sub: 'evolution' });
    } else if (rawTab === 'consumption' || rawTab === 'usage') {
      activateNative('consumption');
    } else if (rawTab === 'phone') {
      activateNative('phone');
    } else if (rawTab === 'domestic') {
      activatePrimary('domestic', { l2, l3 });
    } else if (rawTab === 'assets-output') {
      activatePrimary('assets-output', { sub: ['review', 'cards', 'benchmarks'].includes(sub) ? sub : 'review' });
    } else if (rawTab === 'assets-studio') {
      activatePrimary('assets-studio', { sub: ['composer', 'workflow', 'evolution'].includes(sub) ? sub : 'composer' });
    } else {
      activatePrimary('overseas', { l2, l3, skipUrl: !rawTab });
    }
  }

  function mount() {
    document.title = '增长看板';
    const brandTitle = document.querySelector('.brand-title');
    if (brandTitle) brandTitle.textContent = '增长看板';
    if (!document.getElementById('gw224-version-pill')) {
      const badge = document.createElement('span');
      badge.id = 'gw224-version-pill';
      badge.className = 'gw228-version-badge';
      badge.innerHTML = `<span class="gw228-version-dot"></span>${esc(VERSION_LABEL)}`;
      const brand = document.querySelector('.brand, .studio-brand, .studio-sidebar-head');
      if (brand) brand.appendChild(badge);
    }

    const nav = document.querySelector('.studio-sidebar .nav-pills, .studio-sidebar nav');
    if (nav && !document.getElementById('gw228-primary-group')) {
      nav.querySelectorAll('.nav-group-label').forEach((el) => el.classList.add('gw-legacy-hidden'));
      ['review', 'workflow', 'benchmarks', 'evolution'].forEach((t) => {
        const el = nav.querySelector(`.nav-pill[data-tab="${t}"]`);
        if (el) el.classList.add('gw-legacy-hidden');
      });

      const primaryWrap = document.createElement('div');
      primaryWrap.id = 'gw228-primary-group';
      primaryWrap.innerHTML = `
        <div class="gw228-nav-group-label" aria-hidden="true">核心增长与素材</div>
        ${PRIMARY_TABS.map((t) => `
          <button type="button" class="gw228-nav-btn" id="gw-nav-${esc(t.id)}" data-gw-primary="${esc(t.id)}" role="tab" aria-selected="false">
            <span class="gw228-nav-l">
              <span class="gw228-nav-ico" aria-hidden="true">${NAV_SVGS[t.id]}</span>
              <span>${esc(t.label)}</span>
            </span>
            <span class="gw228-nav-count">${esc(t.count)}</span>
          </button>
        `).join('')}
        <div class="gw228-rail-div" aria-hidden="true"></div>
        <div class="gw228-nav-group-label" aria-hidden="true">底座与终端</div>
      `;
      nav.insertBefore(primaryWrap, nav.firstChild);

      primaryWrap.querySelectorAll('.gw228-nav-btn').forEach((btn) => {
        btn.addEventListener('click', () => activatePrimary(btn.dataset.gwPrimary));
      });

      nav.querySelectorAll('.nav-pill[data-tab="consumption"], .nav-pill[data-tab="phone"]').forEach((pill) => {
        pill.addEventListener('click', () => {
          if (internalNativeSwitch) return;
          activateNative(pill.dataset.tab, { alreadyTriggered: true });
        });
      });
    }

    const benchJumpCard = document.getElementById('kpi-bench-card');
    if (benchJumpCard) {
      benchJumpCard.addEventListener('click', () => {
        if (state.mode === 'assets-output') {
          state.outputSub = 'benchmarks';
          renderChrome();
          syncUrl();
        }
      });
    }

    const host = document.querySelector('.studio-content, .studio-main, main') || document.body;
    if (!document.getElementById('gw228-chrome')) {
      const chrome = document.createElement('div');
      chrome.id = 'gw228-chrome';
      chrome.className = 'gw228-chrome';
      host.insertBefore(chrome, host.firstChild);
    }
    if (!document.getElementById('view-growth-v224')) {
      const section = document.createElement('section');
      section.id = 'view-growth-v224';
      section.className = 'gw224-view';
      section.setAttribute('aria-label', '海内外增长方法论与素材工作台');
      const chrome = document.getElementById('gw228-chrome');
      if (chrome && chrome.nextSibling) host.insertBefore(section, chrome.nextSibling);
      else host.appendChild(section);
    }

    setTimeout(applyInitialRoute, 0);
    loadGrowthData();
    shortenAntigravitySublabel();
    setTimeout(shortenAntigravitySublabel, 500);
    setTimeout(shortenAntigravitySublabel, 1400);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
