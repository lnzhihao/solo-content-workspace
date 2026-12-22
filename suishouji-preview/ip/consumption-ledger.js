/* Shared pure consumption & unit-video cost ledger (browser IIFE + Node ESM compatible, zero credentials). */
(() => {
  const DEFAULT_EXCHANGE_RATE_USD_CNY = 7.3;
  // Google AI Ultra 20x ($199.99) + ChatGPT / Codex ($20) + SuperGrok ($30)
  const ANTIGRAVITY_MONTHLY_USD = 199.99;
  const CODEX_MONTHLY_USD = 20;
  const SUPERGROK_MONTHLY_USD = 30;
  const SUBSCRIPTION_MONTHLY_USD = round2(ANTIGRAVITY_MONTHLY_USD + CODEX_MONTHLY_USD + SUPERGROK_MONTHLY_USD);
  const SHANGHAI_OFFSET_MS = 8 * 3600 * 1000;

  const RESOURCE_CATEGORIES = [
    { id: 'thinking', label: '思维模型', fullTitle: '思维模型', subtitle: '推理 / 文本 / 代码' },
    { id: 'video', label: '视频', fullTitle: '多模态 · 视频', subtitle: '视频生成 / 积分池' },
    { id: 'audio', label: '音频 / 声音', fullTitle: '多模态 · 音频 / 声音', subtitle: '配音 / 音效 / 声音合成' },
    { id: 'image_agg', label: '图像 / 聚合', fullTitle: '多模态 · 图像 / 数据聚合', subtitle: '图像接口 / 媒体与社媒聚合' }
  ];

  const OVERVIEW_GROUPS = [
    { id: 'thinking', fullTitle: '思维模型', subtitle: '推理 / 文本 / 代码', matchCategories: ['thinking'] },
    { id: 'multimodal', fullTitle: '多模态模型', subtitle: '视频 · 音频/声音 · 图像/聚合', matchCategories: ['video', 'audio', 'image_agg'] }
  ];

  const VIDEO_COST_PROFILES = [
    {
      id: 'anime_1to1_lite',
      name: 'anime-1to1-factory（Veo 3.1 Lite · 5分/镜）',
      badge: '40–50 积分/集',
      defaultShots: 9,
      minShots: 6,
      maxShots: 12,
      creditsPerShot: 5,
      keyframeCredits: 0,
      deepseekCnyPerVideo: 0.06,
      deepseekRangeCny: '¥0.03–¥0.12',
      ttsCnyPerVideo: 0.3,
      defaultIncludeTts: false,
      outputSpec: '16:9 + 9:16',
      note: '首帧 0 分 + Veo Lite 5 分/镜 + DeepSeek ¥0.06'
    },
    {
      id: 'flow_omni_12',
      name: 'Flow 最高画质（Omni 1.2 Flash · 24分/镜）',
      badge: '72 分/镜(x3)',
      defaultShots: 14,
      minShots: 4,
      maxShots: 20,
      creditsPerShot: 72,
      keyframeCredits: 0,
      deepseekCnyPerVideo: 0.06,
      deepseekRangeCny: '¥0.03–¥0.12',
      ttsCnyPerVideo: 0.3,
      defaultIncludeTts: true,
      outputSpec: '9:16 720p/4K',
      note: 'Omni 1.2 Flash x3 抽选 72 分/镜 + 4K 放大 +50 分'
    },
    {
      id: 'flow_fast_remotion',
      name: 'Flow 标准流（Veo 3.1 Fast · 10分/镜）',
      badge: '80–100 积分/集',
      defaultShots: 9,
      minShots: 4,
      maxShots: 15,
      creditsPerShot: 10,
      keyframeCredits: 0,
      deepseekCnyPerVideo: 0.06,
      deepseekRangeCny: '¥0.03–¥0.12',
      ttsCnyPerVideo: 0.3,
      defaultIncludeTts: true,
      outputSpec: '9:16 / 16:9 60FPS',
      note: 'Veo Fast 10 分/镜 + MiniMax TTS'
    },
    {
      id: 'code_remotion_zero',
      name: '纯代码动画（Remotion / HyperFrames）',
      badge: '0 积分',
      defaultShots: 0,
      minShots: 0,
      maxShots: 0,
      creditsPerShot: 0,
      keyframeCredits: 0,
      deepseekCnyPerVideo: 0.04,
      deepseekRangeCny: '¥0.02–¥0.08',
      ttsCnyPerVideo: 0.3,
      defaultIncludeTts: true,
      outputSpec: '1080×1920 60FPS',
      note: '0 Flow 积分，仅 DeepSeek + 可选 TTS'
    },
    {
      id: 'libtv_480p_backup',
      name: 'LibTV 480p 备用通道',
      badge: '备用',
      defaultShots: 6,
      minShots: 1,
      maxShots: 12,
      creditsPerShot: 0,
      keyframeCredits: 0,
      deepseekCnyPerVideo: 0.05,
      deepseekRangeCny: '¥0.03–¥0.10',
      ttsCnyPerVideo: 0.3,
      defaultIncludeTts: false,
      outputSpec: '480p 试片',
      note: '先报价确认再扣分'
    }
  ];

  const DEFAULT_RESOURCE_INVENTORY = [
    {
      id: 'res-antigravity',
      name: 'Antigravity',
      category: '思维模型',
      categoryGroup: 'thinking',
      subTag: '推理 / 代码',
      modelSpec: 'Gemini 4 Neon / Hydrogen / Carbon',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '$199.99/月',
      detail: 'Ultra 20x 算力池'
    },
    {
      id: 'res-chatgpt-codex',
      name: 'ChatGPT / Codex',
      category: '思维模型',
      categoryGroup: 'thinking',
      subTag: '代码 / 推理',
      modelSpec: 'GPT-6.2 / 6.3-Astra',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '$20/月',
      detail: '周限额刷新'
    },
    {
      id: 'res-deepseek',
      name: 'DeepSeek API',
      category: '思维模型',
      categoryGroup: 'thinking',
      subTag: '剧本 / 文本 API',
      modelSpec: '按量计费 · 约 ¥0.06/集',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '¥362.67',
      detail: '约 ¥0.06/集'
    },
    {
      id: 'res-supergrok',
      name: 'SuperGrok',
      category: '思维模型',
      categoryGroup: 'thinking',
      subTag: '搜索 / 推理',
      modelSpec: 'DeepSearch · 不限量订阅',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '$30/月',
      detail: 'DeepSearch'
    },
    {
      id: 'res-google-flow',
      name: 'Google Flow',
      category: '多模态 · 视频',
      categoryGroup: 'video',
      subTag: '视频直出',
      modelSpec: 'Veo 3.1 / Omni 1.2 Flash · 与 Whisk 共享 25,000 池',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '剩 18,434 / 23,714',
      detail: '1月8日 20:25 重置'
    },
    {
      id: 'res-aipi',
      name: 'AIPI / AI 派',
      category: '多模态 · 视频',
      categoryGroup: 'video',
      subTag: '多模态视频按次',
      modelSpec: '按次计费钱包',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '¥16.53',
      detail: '按次计费'
    },
    {
      id: 'res-minimax',
      name: 'MiniMax TTS',
      category: '多模态 · 音频 / 声音',
      categoryGroup: 'audio',
      subTag: '配音 / 声音合成',
      modelSpec: 'speech-2.8-turbo · 代理就绪',
      status: 'ready',
      statusLabel: '就绪',
      balanceText: '¥0.30/条',
      detail: 'speech-2.8-turbo'
    },
    {
      id: 'res-everyinfra',
      name: '万有引擎 EveryInfra',
      category: '多模态 · 图像 / 数据聚合',
      categoryGroup: 'image_agg',
      subTag: '媒体 / 社媒接口聚合',
      modelSpec: '180 RPM · 图像与数据聚合',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '$85.39',
      detail: '180 RPM'
    }
  ];

  const RUBY_TRIAL_PLAN = [
    { ep: 'EP01', pillar: 'family_warm', pillarLabel: '家庭温馨', style: '暖光绘本', topic: '《小暖猫的睡前热牛奶》', shots: 9, flowCredits: 45, deepseekCny: 0.06, ttsCny: 0.0, compliance: '全年龄' },
    { ep: 'EP02', pillar: 'kids_edu', pillarLabel: '儿童教育', style: '2D 赛璐璐', topic: '《Rainy Day Umbrella》', shots: 8, flowCredits: 40, deepseekCny: 0.06, ttsCny: 0.0, compliance: '泛英语' },
    { ep: 'EP03', pillar: 'comedy_gag', pillarLabel: '搞笑反转', style: '黏土定格', topic: '《橘猫主厨的防盗警报》', shots: 9, flowCredits: 45, deepseekCny: 0.06, ttsCny: 0.0, compliance: '强反转' }
  ];

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function round1(n) {
    return Math.round((Number(n) || 0) * 10) / 10;
  }

  function clampPct(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return 0;
    return Math.max(0, Math.min(100, round1(v)));
  }

  function formatBeijingTime(iso) {
    if (!iso) return '';
    const ms = Date.parse(String(iso));
    if (!Number.isFinite(ms)) return String(iso).slice(0, 16).replace('T', ' ');
    const d = new Date(ms + SHANGHAI_OFFSET_MS);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mi = String(d.getUTCMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${mi} +08:00`;
  }

  function formatTokensYi(num) {
    if (num === null || num === undefined) return '数据缺失';
    const n = Number(num);
    if (!Number.isFinite(n)) return '数据缺失';
    if (n === 0) return '0 亿';
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    const yi = abs / 1e8;
    let formatted;
    if (yi >= 0.1) {
      formatted = yi.toFixed(2);
    } else if (yi >= 0.01) {
      formatted = yi.toFixed(3);
    } else if (yi >= 0.001) {
      formatted = yi.toFixed(4);
    } else if (yi >= 0.0001) {
      formatted = yi.toFixed(5);
    } else if (yi >= 0.000001) {
      formatted = yi.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
      if (Number(formatted) === 0) formatted = yi.toFixed(6);
    } else {
      formatted = yi.toFixed(8).replace(/0+$/, '').replace(/\.$/, '');
      if (Number(formatted) === 0) formatted = yi.toExponential(2);
    }
    return `${sign}${formatted} 亿`;
  }

  function formatTokensCn(num) {
    return formatTokensYi(num);
  }

  function normalizeRangeKey(range) {
    if (String(range || '').toLowerCase() === 'all') return 'all';
    const n = Number(range);
    return [3, 7, 90].includes(n) ? n : 3;
  }

  function formatRangeLabel(range, compact = false) {
    const key = normalizeRangeKey(range);
    if (key === 'all') return '全部历史';
    return compact ? `近${key}天` : `近 ${key} 天`;
  }

  function formatResetNoteCn(note) {
    const s = String(note || '').trim();
    if (!s) return '1月8日 20:25 北京时间重置';
    if (/Jan\s*8\s*at\s*8:25\s*PM/i.test(s)) return '1月8日 20:25 北京时间重置';
    if (/Jan\s*8/i.test(s)) return '1月8日北京时间重置';
    return s;
  }

  function getVideoCostProfile(profileId) {
    return VIDEO_COST_PROFILES.find(p => p.id === profileId) || VIDEO_COST_PROFILES[0];
  }

  function calculateVideoCost({
    profileId = 'anime_1to1_lite',
    shots,
    includeTts,
    monthlyVideos = 60,
    usdToCny = DEFAULT_EXCHANGE_RATE_USD_CNY,
    subscriptionUsd = SUBSCRIPTION_MONTHLY_USD
  } = {}) {
    const profile = getVideoCostProfile(profileId);
    const safeRate = Number.isFinite(Number(usdToCny)) && Number(usdToCny) > 0 ? Number(usdToCny) : DEFAULT_EXCHANGE_RATE_USD_CNY;
    const safeMonthly = Number.isFinite(Number(monthlyVideos)) && Number(monthlyVideos) > 0 ? Math.round(Number(monthlyVideos)) : 60;
    const rawShots = shots === undefined || shots === null ? profile.defaultShots : Number(shots);
    const safeShots = Number.isFinite(rawShots) ? Math.max(profile.minShots, Math.min(profile.maxShots, Math.round(rawShots))) : profile.defaultShots;
    const withTts = typeof includeTts === 'boolean' ? includeTts : profile.defaultIncludeTts;

    const flowCredits = profile.keyframeCredits + safeShots * profile.creditsPerShot;
    const deepseekCny = round2(profile.deepseekCnyPerVideo);
    const ttsCny = withTts ? round2(profile.ttsCnyPerVideo) : 0;
    const marginalCny = round2(deepseekCny + ttsCny);
    const marginalUsd = round2(marginalCny / safeRate);

    const safeSubUsd = Number.isFinite(Number(subscriptionUsd)) && Number(subscriptionUsd) >= 0 ? Number(subscriptionUsd) : SUBSCRIPTION_MONTHLY_USD;
    const subAmortizedUsd = round2(safeSubUsd / safeMonthly);
    const subAmortizedCny = round2(subAmortizedUsd * safeRate);

    const allInCny = round2(marginalCny + subAmortizedCny);
    const allInUsd = round2(marginalUsd + subAmortizedUsd);

    return {
      profileId: profile.id,
      profileName: profile.name,
      shots: safeShots,
      includeTts: withTts,
      monthlyVideos: safeMonthly,
      usdToCny: safeRate,
      flowCredits,
      deepseekCny,
      ttsCny,
      marginalCny,
      marginalUsd,
      subAmortizedCny,
      subAmortizedUsd,
      allInCny,
      allInUsd,
      batch3: {
        count: 3,
        flowCredits: flowCredits * 3,
        marginalCny: round2(marginalCny * 3),
        allInCny: round2(allInCny * 3)
      },
      batch30: {
        count: 30,
        flowCredits: flowCredits * 30,
        marginalCny: round2(marginalCny * 30),
        allInCny: round2(allInCny * 30)
      }
    };
  }

  function collectNullRanges(points, key) {
    const ranges = [];
    let start = null;
    let prev = null;
    for (const p of points) {
      if (p[key] === null) {
        if (!start) start = p.date;
        prev = p.date;
      } else if (start) {
        ranges.push({ start, end: prev });
        start = null;
        prev = null;
      }
    }
    if (start) ranges.push({ start, end: prev });
    return ranges;
  }

  function toNullableTokenCount(val) {
    if (val === null || val === undefined) return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }

  function sliceDailySeries(dailySeries, range = 3) {
    const raw = Array.isArray(dailySeries) ? dailySeries : [];
    const isAll = String(range || '').toLowerCase() === 'all';
    const safeDays = isAll ? 'all' : Math.max(1, Math.min(3650, Math.round(Number(range) || 3)));
    if (!raw.length) {
      return {
        days: safeDays,
        points: [],
        totals: { agTokens: 0, codexTokens: 0, totalTokens: 0, flowCredits: 0, apiCashCny: 0 },
        missing: { agMissingDays: 0, codexMissingDays: 0, bothMissingDays: 0, agMissingRanges: [], codexMissingRanges: [], bothMissingRanges: [] },
        providerRanges: { agStartDate: null, agEndDate: null, codexStartDate: null, codexEndDate: null },
        dataStartDate: null,
        endDate: null
      };
    }
    const sorted = [...raw].sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).map(p => {
      const agTokens = toNullableTokenCount(p.agTokens);
      const codexTokens = toNullableTokenCount(p.codexTokens);
      const totalTokens = (agTokens === null && codexTokens === null)
        ? null
        : (toNullableTokenCount(p.totalTokens) ?? ((agTokens || 0) + (codexTokens || 0)));
      const flowCredits = Number(p.flowCredits) || 0;
      const apiCashCny = round2(p.apiCashCny || 0);
      return {
        date: String(p.date || ''),
        agTokens,
        codexTokens,
        totalTokens,
        agStatus: p.agStatus || (agTokens === null ? 'missing' : (agTokens > 0 ? 'recorded' : 'zero')),
        codexStatus: p.codexStatus || (codexTokens === null ? 'missing' : (codexTokens > 0 ? 'recorded' : 'zero')),
        flowCredits,
        apiCashCny
      };
    });

    const firstAgIdx = sorted.findIndex(p => p.agTokens !== null && p.agTokens > 0);
    const firstCxIdx = sorted.findIndex(p => p.codexTokens !== null && p.codexTokens > 0);
    const firstAnyActiveIdx = sorted.findIndex(p =>
      (p.agTokens !== null && p.agTokens > 0) ||
      (p.codexTokens !== null && p.codexTokens > 0) ||
      p.flowCredits > 0 ||
      p.apiCashCny > 0
    );
    const firstNonMissingIdx = sorted.findIndex(p => p.agTokens !== null || p.codexTokens !== null || p.flowCredits > 0 || p.apiCashCny > 0);

    const agCoveredPts = sorted.filter(p => p.agTokens !== null);
    const cxCoveredPts = sorted.filter(p => p.codexTokens !== null);
    const providerRanges = {
      agStartDate: firstAgIdx >= 0 ? sorted[firstAgIdx].date : (agCoveredPts[0]?.date || null),
      agEndDate: agCoveredPts.length ? agCoveredPts[agCoveredPts.length - 1].date : null,
      codexStartDate: firstCxIdx >= 0 ? sorted[firstCxIdx].date : (cxCoveredPts[0]?.date || null),
      codexEndDate: cxCoveredPts.length ? cxCoveredPts[cxCoveredPts.length - 1].date : null
    };

    const points = isAll
      ? (firstNonMissingIdx >= 0 ? sorted.slice(firstNonMissingIdx) : [])
      : sorted.slice(-safeDays);

    // Sum raw integer tokens FIRST before any unit conversion
    const totals = points.reduce((acc, p) => {
      if (p.agTokens !== null) acc.agTokens += p.agTokens;
      if (p.codexTokens !== null) acc.codexTokens += p.codexTokens;
      acc.flowCredits += p.flowCredits;
      acc.apiCashCny = round2(acc.apiCashCny + p.apiCashCny);
      return acc;
    }, { agTokens: 0, codexTokens: 0, totalTokens: 0, flowCredits: 0, apiCashCny: 0 });
    totals.totalTokens = totals.agTokens + totals.codexTokens;

    const agMissingRanges = collectNullRanges(points, 'agTokens');
    const codexMissingRanges = collectNullRanges(points, 'codexTokens');
    const bothMissingRanges = collectNullRanges(points, 'totalTokens');

    return {
      days: safeDays,
      points,
      totals,
      missing: {
        agMissingDays: points.filter(p => p.agTokens === null).length,
        codexMissingDays: points.filter(p => p.codexTokens === null).length,
        bothMissingDays: points.filter(p => p.totalTokens === null).length,
        agMissingRanges,
        codexMissingRanges,
        bothMissingRanges
      },
      providerRanges,
      dataStartDate: firstAnyActiveIdx >= 0 ? sorted[firstAnyActiveIdx].date : (sorted[0]?.date || null),
      endDate: points[points.length - 1]?.date || null
    };
  }

  function sortResourcesByConsumption(cards) {
    return [...(Array.isArray(cards) ? cards : [])].sort((a, b) => {
      const diff = (Number(b.consumptionScore) || 0) - (Number(a.consumptionScore) || 0);
      if (diff !== 0) return diff;
      return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN');
    });
  }

  function resolveWindowMetrics(ag, cx, flowLedger, dailySeries, rangeDays) {
    const safeRange = normalizeRangeKey(rangeDays);
    const hasDaily = Array.isArray(dailySeries) && dailySeries.length > 0;
    const sliced = sliceDailySeries(dailySeries, safeRange);

    const agFallback = safeRange === 'all'
      ? (Number(ag?.allTimeTokens) || Number(ag?.last90dTokens) || Number(ag?.last30dTokens) || 0)
      : safeRange === 3
        ? (Number(ag?.last3dTokens) || 0)
        : safeRange === 7
          ? (Number(ag?.last7dTokens) || 0)
          : (Number(ag?.last90dTokens) || Number(ag?.last30dTokens) || 0);
    const cxFallback = safeRange === 'all'
      ? (Number(cx?.allTimeTokens) || Number(cx?.last90dTokens) || Number(cx?.last30dTokens) || 0)
      : safeRange === 3
        ? (Number(cx?.last3dTokens) || 0)
        : safeRange === 7
          ? (Number(cx?.last7dTokens) || 0)
          : (Number(cx?.last90dTokens) || Number(cx?.last30dTokens) || 0);
    const flowLedgerSpent = Number(flowLedger?.creditsSpent ?? flowLedger?.totalCreditsSpent) || 0;

    return {
      rangeDays: safeRange,
      rangeTag: formatRangeLabel(safeRange, true),
      agTokens: hasDaily ? sliced.totals.agTokens : agFallback,
      codexTokens: hasDaily ? sliced.totals.codexTokens : cxFallback,
      flowWindowCredits: hasDaily ? sliced.totals.flowCredits : flowLedgerSpent,
      apiCashCny: hasDaily ? sliced.totals.apiCashCny : 0,
      sliced
    };
  }

  function buildRankedResourceCards({
    ag,
    cx,
    flowLedger,
    orcaReadings,
    wallets,
    deepseekConfigured = true,
    dailySeries = [],
    rangeDays = 3
  }) {
    const win = resolveWindowMetrics(ag, cx, flowLedger, dailySeries, rangeDays);
    const rangeTag = win.rangeTag;

    const agWeeklyReading = Array.isArray(orcaReadings)
      ? orcaReadings.find(r => r.key === 'local|antigravity|default|gemini-weekly')
      : null;
    const ag5hReading = Array.isArray(orcaReadings)
      ? orcaReadings.find(r => r.key === 'local|antigravity|default|gemini-5h')
      : null;
    const cxWeeklyReading = Array.isArray(orcaReadings)
      ? orcaReadings.find(r => r.key === 'local|codex|default|weekly')
      : null;

    const flowInitial = Number(flowLedger?.initialBalance || flowLedger?.flowCreditsBalanceBefore) || 23714;
    const flowSpent = Number(flowLedger?.creditsSpent ?? flowLedger?.totalCreditsSpent) || 0;
    const flowRem = Number.isFinite(Number(flowLedger?.flowCreditsBalanceAfter))
      ? Number(flowLedger.flowCreditsBalanceAfter)
      : Math.max(0, flowInitial - flowSpent);
    const flowUsedPct = flowInitial > 0 ? clampPct((flowSpent / flowInitial) * 100) : 0;
    const flowRemPct = round1(100 - flowUsedPct);

    const agUsedPct = agWeeklyReading ? clampPct(agWeeklyReading.latestValue) : 0;
    const agRemPct = round1(100 - agUsedPct);
    const ag5hVal = ag5hReading ? clampPct(ag5hReading.latestValue) : null;

    const cxUsedPct = cxWeeklyReading ? clampPct(cxWeeklyReading.latestValue) : 0;
    const cxRemPct = round1(100 - cxUsedPct);

    const dsBal = round2(wallets?.deepseekCny || 0);
    const dsSpent = round2(win.apiCashCny || 0);
    const dsUsedPct = (dsBal + dsSpent) > 0 ? clampPct((dsSpent / (dsBal + dsSpent)) * 100) : 0;
    const dsRemPct = dsBal > 0 ? round1(100 - dsUsedPct) : 0;

    const evBal = round2(wallets?.everyinfraUsd || 0);
    const evUsedPct = 0;
    const evRemPct = evBal > 0 ? 100 : 0;

    const aipiBal = round2(wallets?.aipiCny || 0);
    const aipiUsedPct = 0;
    const aipiRemPct = aipiBal > 0 ? 100 : 0;

    const resetLabel = formatResetNoteCn(flowLedger?.creditsResetNote);

    const cards = [
      {
        id: 'res-antigravity',
        name: 'Antigravity',
        category: '思维模型',
        categoryGroup: 'thinking',
        subTag: '推理 / 代码',
        modelSpec: 'Gemini 4 Neon / Hydrogen / Carbon',
        status: 'ready',
        statusLabel: '正常',
        consumedLabel: rangeTag,
        consumedText: formatTokensYi(win.agTokens) + ' Tok',
        rawTokens: win.agTokens,
        remainingText: `$${ANTIGRAVITY_MONTHLY_USD.toFixed(2)}/月 · Ultra 20x`,
        usedPct: agUsedPct,
        remainingPct: agRemPct,
        progressPct: agUsedPct,
        usedBarLabel: `周滚动已用 ${agUsedPct}%` + (ag5hVal !== null ? ` (5h ${ag5hVal}%)` : ''),
        remBarLabel: `可用余量 ${agRemPct}%`,
        consumptionScore: (win.agTokens / 1e6) + 0.02,
        balanceText: `$${ANTIGRAVITY_MONTHLY_USD.toFixed(2)}/月`,
        detail: `${rangeTag} ${formatTokensYi(win.agTokens)} Tok`
      },
      {
        id: 'res-chatgpt-codex',
        name: 'ChatGPT / Codex',
        category: '思维模型',
        categoryGroup: 'thinking',
        subTag: '代码 / 推理',
        modelSpec: 'GPT-6.2 / 6.3-Astra',
        status: 'ready',
        statusLabel: '正常',
        consumedLabel: rangeTag,
        consumedText: formatTokensYi(win.codexTokens) + ' Tok',
        rawTokens: win.codexTokens,
        remainingText: `$${CODEX_MONTHLY_USD}/月 · 滚动周限额`,
        usedPct: cxUsedPct,
        remainingPct: cxRemPct,
        progressPct: cxUsedPct,
        usedBarLabel: `周滚动已用 ${cxUsedPct}%`,
        remBarLabel: `可用余量 ${cxRemPct}%`,
        consumptionScore: (win.codexTokens / 1e6) + 0.01,
        balanceText: `$${CODEX_MONTHLY_USD}/月`,
        detail: `${rangeTag} ${formatTokensYi(win.codexTokens)} Tok`
      },
      {
        id: 'res-deepseek',
        name: 'DeepSeek API',
        category: '思维模型',
        categoryGroup: 'thinking',
        subTag: '剧本 / 文本 API',
        modelSpec: '约 ¥0.06/集 · 按量计费',
        status: deepseekConfigured ? 'ready' : 'action_needed',
        statusLabel: deepseekConfigured ? '正常' : '待配',
        consumedLabel: rangeTag,
        consumedText: `¥${dsSpent.toFixed(2)}`,
        remainingText: `余 ¥${dsBal.toFixed(2)}`,
        usedPct: dsUsedPct,
        remainingPct: dsRemPct,
        progressPct: dsUsedPct,
        usedBarLabel: `已用 ¥${dsSpent.toFixed(2)}`,
        remBarLabel: `剩余 ¥${dsBal.toFixed(2)}`,
        consumptionScore: dsSpent * 100 + 0.005,
        balanceText: `¥${dsBal.toFixed(2)}`,
        detail: `余 ¥${dsBal.toFixed(2)}`
      },
      {
        id: 'res-supergrok',
        name: 'SuperGrok',
        category: '思维模型',
        categoryGroup: 'thinking',
        subTag: '搜索 / 推理',
        modelSpec: 'DeepSearch · 不限量订阅',
        status: 'ready',
        statusLabel: '正常',
        consumedLabel: rangeTag,
        consumedText: `$${SUPERGROK_MONTHLY_USD}/月`,
        remainingText: '不限量订阅 · 满额可用',
        usedPct: 0,
        remainingPct: 100,
        progressPct: 0,
        usedBarLabel: '不限量包月',
        remBarLabel: '剩余可用 100%',
        consumptionScore: 0.001,
        balanceText: `$${SUPERGROK_MONTHLY_USD}/月`,
        detail: '包月不限量'
      },
      {
        id: 'res-google-flow',
        name: 'Google Flow',
        category: '多模态 · 视频',
        categoryGroup: 'video',
        subTag: '视频 · 视频直出',
        modelSpec: `Veo 3.1 / Omni 1.2 Flash · 与 Whisk 共享 25,000 池`,
        status: flowLedger?.status === 'paused_auth_401' ? 'action_needed' : 'ready',
        statusLabel: flowLedger?.status === 'paused_auth_401' ? '需重登' : '正常',
        consumedLabel: rangeTag,
        consumedText: `${win.flowWindowCredits.toLocaleString('zh-CN')} 积分`,
        remainingText: `剩 ${flowRem.toLocaleString('zh-CN')} 积分 · ${resetLabel}`,
        usedPct: flowUsedPct,
        remainingPct: flowRemPct,
        progressPct: flowUsedPct,
        usedBarLabel: `已耗 ${flowSpent.toLocaleString('zh-CN')} (${flowUsedPct}%)`,
        remBarLabel: `剩余 ${flowRem.toLocaleString('zh-CN')} / ${flowInitial.toLocaleString('zh-CN')}`,
        consumptionScore: (win.flowWindowCredits || flowSpent) * 0.45 + 1,
        balanceText: `剩 ${flowRem.toLocaleString('zh-CN')} / ${flowInitial.toLocaleString('zh-CN')} 积分`,
        detail: `已耗 ${flowSpent.toLocaleString('zh-CN')} · 剩 ${flowRem.toLocaleString('zh-CN')} · ${resetLabel}`
      },
      {
        id: 'res-aipi',
        name: 'AIPI / AI 派',
        category: '多模态 · 视频',
        categoryGroup: 'video',
        subTag: '视频 · 按次',
        modelSpec: '多模态视频按次计费钱包',
        status: 'ready',
        statusLabel: '正常',
        consumedLabel: rangeTag,
        consumedText: '¥0.00',
        remainingText: `余 ¥${aipiBal.toFixed(2)}`,
        usedPct: aipiUsedPct,
        remainingPct: aipiRemPct,
        progressPct: aipiUsedPct,
        usedBarLabel: '已用 ¥0.00',
        remBarLabel: `剩余 ¥${aipiBal.toFixed(2)}`,
        consumptionScore: 0.1,
        balanceText: `¥${aipiBal.toFixed(2)}`,
        detail: `余 ¥${aipiBal.toFixed(2)}`
      },
      {
        id: 'res-minimax',
        name: 'MiniMax TTS',
        category: '多模态 · 音频 / 声音',
        categoryGroup: 'audio',
        subTag: '音频·声音',
        modelSpec: 'speech-2.8-turbo · 代理就绪',
        status: 'ready',
        statusLabel: '就绪',
        consumedLabel: rangeTag,
        consumedText: '¥0.00',
        remainingText: '¥0.30/条 · 代理就绪',
        usedPct: 0,
        remainingPct: 100,
        progressPct: 0,
        usedBarLabel: '已用 ¥0.00',
        remBarLabel: '代理就绪 · 按量可用',
        consumptionScore: 0.05,
        balanceText: '¥0.30/条',
        detail: 'speech-2.8-turbo'
      },
      {
        id: 'res-everyinfra',
        name: '万有引擎 EveryInfra',
        category: '多模态 · 图像 / 数据聚合',
        categoryGroup: 'image_agg',
        subTag: '图像·聚合',
        modelSpec: '180 RPM · 媒体与社媒接口聚合',
        status: 'ready',
        statusLabel: '正常',
        consumedLabel: rangeTag,
        consumedText: '$0.00',
        remainingText: `余 $${evBal.toFixed(2)}`,
        usedPct: evUsedPct,
        remainingPct: evRemPct,
        progressPct: evUsedPct,
        usedBarLabel: '已用 $0.00',
        remBarLabel: `剩余 $${evBal.toFixed(2)}`,
        consumptionScore: 0.2,
        balanceText: `$${evBal.toFixed(2)}`,
        detail: `余 $${evBal.toFixed(2)}`
      }
    ];

    return sortResourcesByConsumption(cards);
  }

  function buildCategoryGroups(cards, { rangeDays = 3, sliced = null, wallets = {}, flow = {} } = {}) {
    const safeRange = normalizeRangeKey(rangeDays);
    const tag = formatRangeLabel(safeRange, true);
    const totals = sliced?.totals || { agTokens: 0, codexTokens: 0, totalTokens: 0, flowCredits: 0, apiCashCny: 0 };

    return RESOURCE_CATEGORIES.map(cat => {
      const items = sortResourcesByConsumption((Array.isArray(cards) ? cards : []).filter(c => c.categoryGroup === cat.id));
      let summaryText = '';
      if (cat.id === 'thinking') {
        summaryText = `${tag} ${formatTokensYi(totals.totalTokens)} Tok · 余额 ¥${Number(wallets.deepseekCny || 0).toFixed(2)} · 订阅 $${SUBSCRIPTION_MONTHLY_USD.toFixed(2)}/月`;
      } else if (cat.id === 'video') {
        summaryText = `${tag} ${Math.round(Number(totals.flowCredits) || 0).toLocaleString('zh-CN')} 积分 · 剩 ${Number(flow.remaining || 0).toLocaleString('zh-CN')} 积分 · 余额 ¥${Number(wallets.aipiCny || 0).toFixed(2)}`;
      } else if (cat.id === 'audio') {
        summaryText = `${tag} ¥0.00 · ¥0.30/条 · 代理就绪`;
      } else if (cat.id === 'image_agg') {
        summaryText = `${tag} $0.00 · 余额 $${Number(wallets.everyinfraUsd || 0).toFixed(2)}`;
      }
      return {
        ...cat,
        summaryText,
        rawTotalTokens: cat.id === 'thinking' ? totals.totalTokens : undefined,
        items
      };
    });
  }

  function buildOverviewGroups(cards, { rangeDays = 3, sliced = null, wallets = {}, flow = {} } = {}) {
    const safeRange = normalizeRangeKey(rangeDays);
    const tag = formatRangeLabel(safeRange, true);
    const totals = sliced?.totals || { agTokens: 0, codexTokens: 0, totalTokens: 0, flowCredits: 0, apiCashCny: 0 };

    return OVERVIEW_GROUPS.map(grp => {
      const items = sortResourcesByConsumption(
        (Array.isArray(cards) ? cards : []).filter(c => grp.matchCategories.includes(c.categoryGroup))
      );
      const summaryText = grp.id === 'thinking'
        ? `${tag} ${formatTokensYi(totals.totalTokens)} Tok · 余额 ¥${Number(wallets.deepseekCny || 0).toFixed(2)} · 订阅 $${SUBSCRIPTION_MONTHLY_USD.toFixed(2)}/月`
        : `${tag} ${Math.round(Number(totals.flowCredits) || 0).toLocaleString('zh-CN')} 积分 · 剩 ${Number(flow.remaining || 0).toLocaleString('zh-CN')} 积分 · 余额 $${Number(wallets.everyinfraUsd || 0).toFixed(2)} + ¥${Number(wallets.aipiCny || 0).toFixed(2)}`;
      return {
        ...grp,
        summaryText,
        rawTotalTokens: grp.id === 'thinking' ? totals.totalTokens : undefined,
        items
      };
    });
  }

  function summarizeConsumption({
    snapshot = null,
    exchangeRate = DEFAULT_EXCHANGE_RATE_USD_CNY,
    monthlyVideos = 60,
    everyinfraBalanceUsd = 85.386375,
    aipiBalanceCny = 16.53,
    deepseekBalanceCny = 362.67,
    videosCount = 0,
    rangeDays = 3
  } = {}) {
    const providers = Array.isArray(snapshot?.providers) ? snapshot.providers : [];
    const ag = providers.find(p => p.match === 'antigravity') || { last3dTokens: 0, last7dTokens: 0, last30dTokens: 0, last90dTokens: 0, sessions: 0, models: [] };
    const cx = providers.find(p => p.match === 'chatgpt') || { last3dTokens: 0, last7dTokens: 0, last30dTokens: 0, last90dTokens: 0, sessions: 0, models: [] };

    const dailySeries = Array.isArray(snapshot?.dailySeries) ? snapshot.dailySeries : [];
    const hasDaily = dailySeries.length > 0;
    const s3 = sliceDailySeries(dailySeries, 3);
    const s7 = sliceDailySeries(dailySeries, 7);
    const s30 = sliceDailySeries(dailySeries, 30);
    const s90 = sliceDailySeries(dailySeries, 90);
    const sAll = sliceDailySeries(dailySeries, 'all');

    const ag3d = hasDaily ? s3.totals.agTokens : (Number(ag.last3dTokens) || 0);
    const ag7d = hasDaily ? s7.totals.agTokens : (Number(ag.last7dTokens) || 0);
    const ag30d = hasDaily ? s30.totals.agTokens : (Number(ag.last30dTokens) || 0);
    const ag90d = hasDaily ? s90.totals.agTokens : (Number(ag.last90dTokens) || Number(ag.last30dTokens) || 0);
    const agAll = hasDaily ? sAll.totals.agTokens : (Number(ag.allTimeTokens) || ag90d);

    const cx3d = hasDaily ? s3.totals.codexTokens : (Number(cx.last3dTokens) || 0);
    const cx7d = hasDaily ? s7.totals.codexTokens : (Number(cx.last7dTokens) || 0);
    const cx30d = hasDaily ? s30.totals.codexTokens : (Number(cx.last30dTokens) || 0);
    const cx90d = hasDaily ? s90.totals.codexTokens : (Number(cx.last90dTokens) || Number(cx.last30dTokens) || 0);
    const cxAll = hasDaily ? sAll.totals.codexTokens : (Number(cx.allTimeTokens) || cx90d);

    const total3dTokens = ag3d + cx3d;
    const total7dTokens = ag7d + cx7d;
    const total30dTokens = ag30d + cx30d;
    const total90dTokens = ag90d + cx90d;
    const totalAllTokens = agAll + cxAll;
    const totalSessions = (Number(ag.sessions) || 0) + (Number(cx.sessions) || 0);

    const animeUnit = calculateVideoCost({
      profileId: 'anime_1to1_lite',
      shots: 9,
      includeTts: false,
      monthlyVideos,
      usdToCny: exchangeRate
    });

    const animeWithTtsUnit = calculateVideoCost({
      profileId: 'anime_1to1_lite',
      shots: 9,
      includeTts: true,
      monthlyVideos,
      usdToCny: exchangeRate
    });

    const wallets = {
      everyinfraUsd: round2(everyinfraBalanceUsd),
      aipiCny: round2(aipiBalanceCny),
      deepseekCny: round2(deepseekBalanceCny),
      totalLiquidCny: round2(everyinfraBalanceUsd * exchangeRate + aipiBalanceCny + deepseekBalanceCny)
    };

    const flowLedger = snapshot?.localAssets?.flowBatchLedger || snapshot?.flowBatchLedger || {
      batchId: '20261222-suishouji-10-hicreator',
      status: 'running',
      initialBalance: 23714,
      creditsSpent: 5280,
      flowCreditsBalanceBefore: 23714,
      flowCreditsBalanceAfter: 18434,
      creditsResetNote: 'Resets Jan 8 at 8:25 PM'
    };

    const flow = {
      initialBalance: Number(flowLedger.initialBalance || flowLedger.flowCreditsBalanceBefore) || 23714,
      spent: Number(flowLedger.creditsSpent ?? flowLedger.totalCreditsSpent) || 0,
      remaining: Number.isFinite(Number(flowLedger.flowCreditsBalanceAfter))
        ? Number(flowLedger.flowCreditsBalanceAfter)
        : 18434,
      batchId: flowLedger.batchId || '20261222-suishouji-10-hicreator',
      resetNote: flowLedger.creditsResetNote || 'Resets Jan 8 at 8:25 PM',
      resetNoteCn: formatResetNoteCn(flowLedger.creditsResetNote)
    };

    const deepseekConfigured = snapshot?.localAssets?.deepseekConfigured !== false;
    const safeRange = normalizeRangeKey(rangeDays);
    const activeSlice = sliceDailySeries(dailySeries, safeRange);

    const rankedResources = buildRankedResourceCards({
      ag,
      cx,
      flowLedger,
      orcaReadings: snapshot?.orcaReadings || [],
      wallets,
      deepseekConfigured,
      dailySeries,
      rangeDays: safeRange
    });

    const categoryGroups = buildCategoryGroups(rankedResources, {
      rangeDays: safeRange,
      sliced: activeSlice,
      wallets,
      flow
    });

    const overviewGroups = buildOverviewGroups(rankedResources, {
      rangeDays: safeRange,
      sliced: activeSlice,
      wallets,
      flow
    });

    const generatedAt = snapshot?.generatedAt || new Date().toISOString();

    return {
      generatedAt,
      generatedAtBeijing: formatBeijingTime(generatedAt),
      rangeDays: safeRange,
      source: snapshot?.source || 'local ~/.codex/sessions + ~/.opentoken/cache/antigravity.json + Flow credits_ledger.json',
      subscriptionsMonthlyUsd: SUBSCRIPTION_MONTHLY_USD,
      subscriptionsMonthlyCny: round2(SUBSCRIPTION_MONTHLY_USD * exchangeRate),
      wallets,
      flow,
      tokens: {
        antigravity3d: ag3d,
        antigravity7d: ag7d,
        antigravity30d: ag30d,
        antigravity90d: ag90d,
        antigravityAll: agAll,
        antigravitySessions: Number(ag.sessions) || 0,
        codex3d: cx3d,
        codex7d: cx7d,
        codex30d: cx30d,
        codex90d: cx90d,
        codexAll: cxAll,
        codexSessions: Number(cx.sessions) || 0,
        total3dTokens,
        total7dTokens,
        total30dTokens,
        total90dTokens,
        totalAllTokens,
        totalSessions,
        modelBreakdown: snapshot?.modelBreakdown || null,
        orcaReadings: snapshot?.orcaReadings || null
      },
      coverage: snapshot?.coverage || null,
      dailyRange: snapshot?.dailyRange || null,
      dailySeries,
      unitCosts: {
        animeSilentOrEn: animeUnit,
        animeCnVoice: animeWithTtsUnit
      },
      videosHosted: Number(videosCount) || 0,
      localAssets: snapshot?.localAssets || null,
      flowBatchLedger: flowLedger,
      categories: RESOURCE_CATEGORIES,
      overviewGroups,
      categoryGroups,
      resources: rankedResources,
      rubyTrialPlan: RUBY_TRIAL_PLAN
    };
  }

  globalThis.ConsumptionLedger = {
    DEFAULT_EXCHANGE_RATE_USD_CNY,
    ANTIGRAVITY_MONTHLY_USD,
    CODEX_MONTHLY_USD,
    SUBSCRIPTION_MONTHLY_USD,
    RESOURCE_CATEGORIES,
    OVERVIEW_GROUPS,
    VIDEO_COST_PROFILES,
    DEFAULT_RESOURCE_INVENTORY,
    RUBY_TRIAL_PLAN,
    formatBeijingTime,
    formatResetNoteCn,
    getVideoCostProfile,
    calculateVideoCost,
    normalizeRangeKey,
    formatRangeLabel,
    sliceDailySeries,
    sortResourcesByConsumption,
    buildRankedResourceCards,
    buildCategoryGroups,
    buildOverviewGroups,
    summarizeConsumption,
    formatTokensYi,
    formatTokensCn
  };
})();
