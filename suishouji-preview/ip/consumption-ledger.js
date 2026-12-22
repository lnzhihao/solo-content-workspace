/* Shared pure consumption & unit-video cost ledger (browser IIFE + Node ESM compatible, zero credentials). */
(() => {
  const DEFAULT_EXCHANGE_RATE_USD_CNY = 7.3;
  const SUBSCRIPTION_MONTHLY_USD = 149.99;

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
      name: 'Antigravity (Google Ultra)',
      category: '订阅算力',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '$99.99/月',
      detail: 'Gemini / Claude 算力池'
    },
    {
      id: 'res-google-flow',
      name: 'Google Flow 积分',
      category: '视频积分',
      status: 'ready',
      statusLabel: '运行中',
      balanceText: '剩 18,434 / 23,714',
      detail: 'Omni 1.2 Flash'
    },
    {
      id: 'res-chatgpt-codex',
      name: 'ChatGPT / Codex',
      category: '订阅算力',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '$20/月',
      detail: '周限额刷新'
    },
    {
      id: 'res-deepseek',
      name: 'DeepSeek API',
      category: '按量钱包',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '¥362.67',
      detail: '约 ¥0.06/集'
    },
    {
      id: 'res-everyinfra',
      name: '万有引擎 EveryInfra',
      category: '按量钱包',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '$85.39',
      detail: '180 RPM'
    },
    {
      id: 'res-aipi',
      name: 'AIPI / AI 派',
      category: '按量钱包',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '¥16.53',
      detail: '按次计费'
    },
    {
      id: 'res-supergrok',
      name: 'SuperGrok',
      category: '订阅算力',
      status: 'ready',
      statusLabel: '正常',
      balanceText: '$30/月',
      detail: 'DeepSearch'
    },
    {
      id: 'res-minimax',
      name: 'MiniMax TTS',
      category: '语音代理',
      status: 'ready',
      statusLabel: '就绪',
      balanceText: '¥0.30/条',
      detail: 'speech-2.8-turbo'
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

  function formatTokensCn(num) {
    const n = Number(num) || 0;
    if (n >= 1e8) return (n / 1e8).toFixed(2) + ' 亿';
    if (n >= 1e6) return (n / 1e6).toFixed(1) + ' M';
    if (n >= 1e4) return (n / 1e4).toFixed(1) + ' 万';
    return n.toLocaleString('zh-CN');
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

  function sliceDailySeries(dailySeries, days = 7) {
    const raw = Array.isArray(dailySeries) ? dailySeries : [];
    const safeDays = Math.max(1, Math.min(365, Math.round(Number(days) || 7)));
    if (!raw.length) {
      return {
        days: safeDays,
        points: [],
        totals: { agTokens: 0, codexTokens: 0, totalTokens: 0, flowCredits: 0, apiCashCny: 0 },
        dataStartDate: null,
        endDate: null
      };
    }
    const sorted = [...raw].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const firstActive = sorted.find(p => ((Number(p.totalTokens) || ((Number(p.agTokens) || 0) + (Number(p.codexTokens) || 0))) > 0) || (Number(p.flowCredits) || 0) > 0 || (Number(p.apiCashCny) || 0) > 0);
    const points = sorted.slice(-safeDays).map(p => {
      const agTokens = Number(p.agTokens) || 0;
      const codexTokens = Number(p.codexTokens) || 0;
      const totalTokens = Number(p.totalTokens) || (agTokens + codexTokens);
      const flowCredits = Number(p.flowCredits) || 0;
      const apiCashCny = round2(p.apiCashCny || 0);
      return { date: String(p.date || ''), agTokens, codexTokens, totalTokens, flowCredits, apiCashCny };
    });
    const totals = points.reduce((acc, p) => {
      acc.agTokens += p.agTokens;
      acc.codexTokens += p.codexTokens;
      acc.totalTokens += p.totalTokens;
      acc.flowCredits += p.flowCredits;
      acc.apiCashCny = round2(acc.apiCashCny + p.apiCashCny);
      return acc;
    }, { agTokens: 0, codexTokens: 0, totalTokens: 0, flowCredits: 0, apiCashCny: 0 });
    return {
      days: safeDays,
      points,
      totals,
      dataStartDate: firstActive?.date || sorted[0]?.date || null,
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

  function buildRankedResourceCards({
    ag,
    cx,
    flowLedger,
    orcaReadings,
    wallets,
    deepseekConfigured = true,
    dailySeries = []
  }) {
    const ag7d = Number(ag?.last7dTokens) || 0;
    const ag30d = Number(ag?.last30dTokens) || 0;
    const cx7d = Number(cx?.last7dTokens) || 0;
    const cx30d = Number(cx?.last30dTokens) || 0;

    const agWeeklyReading = Array.isArray(orcaReadings)
      ? orcaReadings.find(r => r.key === 'local|antigravity|default|gemini-weekly')
      : null;
    const cxWeeklyReading = Array.isArray(orcaReadings)
      ? orcaReadings.find(r => r.key === 'local|codex|default|weekly')
      : null;

    const flowInitial = Number(flowLedger?.initialBalance || flowLedger?.flowCreditsBalanceBefore) || 23714;
    const flowSpent = Number(flowLedger?.creditsSpent ?? flowLedger?.totalCreditsSpent) || 0;
    const flowRem = Number.isFinite(Number(flowLedger?.flowCreditsBalanceAfter))
      ? Number(flowLedger.flowCreditsBalanceAfter)
      : Math.max(0, flowInitial - flowSpent);
    const flowPct = flowInitial > 0 ? Math.min(100, Math.max(0, round2((flowSpent / flowInitial) * 100))) : 0;

    const agPct = agWeeklyReading
      ? Math.min(100, Math.max(0, Number(agWeeklyReading.latestValue) || 0))
      : Math.min(100, round2((ag7d / Math.max(1, ag30d || ag7d)) * 100));
    const cxPct = cxWeeklyReading
      ? Math.min(100, Math.max(0, Number(cxWeeklyReading.latestValue) || 0))
      : Math.min(100, round2((cx7d / Math.max(1, cx30d || cx7d)) * 100));

    const recent7 = sliceDailySeries(dailySeries, 7).totals;
    const apiCash7d = recent7.apiCashCny || 0;

    // Unified consumptionScore guarantees highest actively burned resources sit at the top.
    // Tokens in millions + Flow credits weighted by active video spend + cash spend in CNY.
    const cards = [
      {
        id: 'res-antigravity',
        name: 'Antigravity',
        status: 'ready',
        statusLabel: '正常',
        consumedLabel: '近7天',
        consumedText: formatTokensCn(ag7d) + ' Tok',
        remainingText: `30天 ${formatTokensCn(ag30d)} · $99.99/月`,
        progressPct: agPct,
        progressTone: 'green',
        consumptionScore: (ag7d / 1e6) + (ag30d / 1e8),
        balanceText: `$99.99/月 · 30天 ${formatTokensCn(ag30d)}`,
        category: '订阅算力',
        detail: `7天 ${formatTokensCn(ag7d)} / 30天 ${formatTokensCn(ag30d)}`
      },
      {
        id: 'res-google-flow',
        name: 'Google Flow',
        status: flowLedger?.status === 'paused_auth_401' ? 'action_needed' : 'ready',
        statusLabel: flowLedger?.status === 'paused_auth_401' ? '需重登' : '正常',
        consumedLabel: '已耗积分',
        consumedText: `${flowSpent.toLocaleString('zh-CN')} 积分`,
        remainingText: `剩 ${flowRem.toLocaleString('zh-CN')} / ${flowInitial.toLocaleString('zh-CN')}`,
        progressPct: flowPct,
        progressTone: 'amber',
        consumptionScore: flowSpent * 0.45,
        balanceText: `剩 ${flowRem.toLocaleString('zh-CN')} / ${flowInitial.toLocaleString('zh-CN')} 积分`,
        category: '视频积分',
        detail: `已耗 ${flowSpent.toLocaleString('zh-CN')} · 剩 ${flowRem.toLocaleString('zh-CN')}`
      },
      {
        id: 'res-chatgpt-codex',
        name: 'ChatGPT / Codex',
        status: 'ready',
        statusLabel: '正常',
        consumedLabel: '近7天',
        consumedText: formatTokensCn(cx7d) + ' Tok',
        remainingText: `30天 ${formatTokensCn(cx30d)} · $20/月`,
        progressPct: cxPct,
        progressTone: 'blue',
        consumptionScore: (cx7d / 1e6) + (cx30d / 1e8),
        balanceText: `$20/月 · 30天 ${formatTokensCn(cx30d)}`,
        category: '订阅算力',
        detail: `7天 ${formatTokensCn(cx7d)} / 30天 ${formatTokensCn(cx30d)}`
      },
      {
        id: 'res-deepseek',
        name: 'DeepSeek API',
        status: deepseekConfigured ? 'ready' : 'action_needed',
        statusLabel: deepseekConfigured ? '正常' : '待配',
        consumedLabel: '近7天',
        consumedText: `¥${apiCash7d.toFixed(2)}`,
        remainingText: `余 ¥${Number(wallets.deepseekCny || 0).toFixed(2)}`,
        progressPct: deepseekConfigured ? Math.min(100, round2((apiCash7d / Math.max(1, (wallets.deepseekCny || 0) + apiCash7d)) * 100)) : 0,
        progressTone: 'green',
        consumptionScore: apiCash7d * 100 + 3.6,
        balanceText: `¥${Number(wallets.deepseekCny || 0).toFixed(2)}`,
        category: '按量钱包',
        detail: `余 ¥${Number(wallets.deepseekCny || 0).toFixed(2)}`
      },
      {
        id: 'res-everyinfra',
        name: '万有引擎 EveryInfra',
        status: 'ready',
        statusLabel: '正常',
        consumedLabel: '24h',
        consumedText: '$0.00',
        remainingText: `余 $${Number(wallets.everyinfraUsd || 0).toFixed(2)}`,
        progressPct: 0,
        progressTone: 'green',
        consumptionScore: 2.5,
        balanceText: `$${Number(wallets.everyinfraUsd || 0).toFixed(2)}`,
        category: '按量钱包',
        detail: `余 $${Number(wallets.everyinfraUsd || 0).toFixed(2)}`
      },
      {
        id: 'res-aipi',
        name: 'AIPI / AI 派',
        status: 'ready',
        statusLabel: '正常',
        consumedLabel: '近期',
        consumedText: '¥0.00',
        remainingText: `余 ¥${Number(wallets.aipiCny || 0).toFixed(2)}`,
        progressPct: 0,
        progressTone: 'green',
        consumptionScore: 1.5,
        balanceText: `¥${Number(wallets.aipiCny || 0).toFixed(2)}`,
        category: '按量钱包',
        detail: `余 ¥${Number(wallets.aipiCny || 0).toFixed(2)}`
      },
      {
        id: 'res-supergrok',
        name: 'SuperGrok',
        status: 'ready',
        statusLabel: '正常',
        consumedLabel: '包月',
        consumedText: '$30/月',
        remainingText: '不限量订阅',
        progressPct: 100,
        progressTone: 'muted',
        consumptionScore: 1.0,
        balanceText: '$30/月',
        category: '订阅算力',
        detail: '包月订阅'
      },
      {
        id: 'res-minimax',
        name: 'MiniMax TTS',
        status: 'ready',
        statusLabel: '就绪',
        consumedLabel: '单价',
        consumedText: '¥0.30/条',
        remainingText: '代理就绪',
        progressPct: 0,
        progressTone: 'muted',
        consumptionScore: 0.5,
        balanceText: '¥0.30/条',
        category: '语音代理',
        detail: 'speech-2.8-turbo'
      }
    ];

    return sortResourcesByConsumption(cards);
  }

  function summarizeConsumption({
    snapshot = null,
    exchangeRate = DEFAULT_EXCHANGE_RATE_USD_CNY,
    monthlyVideos = 60,
    everyinfraBalanceUsd = 85.386375,
    aipiBalanceCny = 16.53,
    deepseekBalanceCny = 362.67,
    videosCount = 0
  } = {}) {
    const providers = Array.isArray(snapshot?.providers) ? snapshot.providers : [];
    const ag = providers.find(p => p.match === 'antigravity') || { last3dTokens: 0, last7dTokens: 0, last30dTokens: 0, last90dTokens: 0, sessions: 0, models: [] };
    const cx = providers.find(p => p.match === 'chatgpt') || { last3dTokens: 0, last7dTokens: 0, last30dTokens: 0, last90dTokens: 0, sessions: 0, models: [] };

    const total3dTokens = (Number(ag.last3dTokens) || 0) + (Number(cx.last3dTokens) || 0);
    const total7dTokens = (Number(ag.last7dTokens) || 0) + (Number(cx.last7dTokens) || 0);
    const total30dTokens = (Number(ag.last30dTokens) || 0) + (Number(cx.last30dTokens) || 0);
    const total90dTokens = (Number(ag.last90dTokens) || 0) + (Number(cx.last90dTokens) || 0);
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
      flowCreditsBalanceAfter: 18434
    };

    const dailySeries = Array.isArray(snapshot?.dailySeries) ? snapshot.dailySeries : [];
    const deepseekConfigured = snapshot?.localAssets?.deepseekConfigured !== false;

    const rankedResources = buildRankedResourceCards({
      ag,
      cx,
      flowLedger,
      orcaReadings: snapshot?.orcaReadings || [],
      wallets,
      deepseekConfigured,
      dailySeries
    });

    return {
      generatedAt: snapshot?.generatedAt || new Date().toISOString(),
      source: snapshot?.source || 'local ~/.opentoken/cache + Flow credits_ledger.json',
      subscriptionsMonthlyUsd: SUBSCRIPTION_MONTHLY_USD,
      subscriptionsMonthlyCny: round2(SUBSCRIPTION_MONTHLY_USD * exchangeRate),
      wallets,
      flow: {
        initialBalance: Number(flowLedger.initialBalance || flowLedger.flowCreditsBalanceBefore) || 23714,
        spent: Number(flowLedger.creditsSpent ?? flowLedger.totalCreditsSpent) || 0,
        remaining: Number.isFinite(Number(flowLedger.flowCreditsBalanceAfter))
          ? Number(flowLedger.flowCreditsBalanceAfter)
          : 18434,
        batchId: flowLedger.batchId || '20261222-suishouji-10-hicreator',
        resetNote: flowLedger.creditsResetNote || 'Resets Jan 8'
      },
      tokens: {
        antigravity3d: Number(ag.last3dTokens) || 0,
        antigravity7d: Number(ag.last7dTokens) || 0,
        antigravity30d: Number(ag.last30dTokens) || 0,
        antigravity90d: Number(ag.last90dTokens) || 0,
        antigravitySessions: Number(ag.sessions) || 0,
        codex3d: Number(cx.last3dTokens) || 0,
        codex7d: Number(cx.last7dTokens) || 0,
        codex30d: Number(cx.last30dTokens) || 0,
        codex90d: Number(cx.last90dTokens) || 0,
        codexSessions: Number(cx.sessions) || 0,
        total3dTokens,
        total7dTokens,
        total30dTokens,
        total90dTokens,
        totalSessions,
        modelBreakdown: snapshot?.modelBreakdown || null,
        orcaReadings: snapshot?.orcaReadings || null
      },
      dailyRange: snapshot?.dailyRange || null,
      dailySeries,
      unitCosts: {
        animeSilentOrEn: animeUnit,
        animeCnVoice: animeWithTtsUnit
      },
      videosHosted: Number(videosCount) || 0,
      localAssets: snapshot?.localAssets || null,
      flowBatchLedger: flowLedger,
      resources: rankedResources,
      rubyTrialPlan: RUBY_TRIAL_PLAN
    };
  }

  globalThis.ConsumptionLedger = {
    DEFAULT_EXCHANGE_RATE_USD_CNY,
    SUBSCRIPTION_MONTHLY_USD,
    VIDEO_COST_PROFILES,
    DEFAULT_RESOURCE_INVENTORY,
    RUBY_TRIAL_PLAN,
    getVideoCostProfile,
    calculateVideoCost,
    sliceDailySeries,
    sortResourcesByConsumption,
    summarizeConsumption,
    formatTokensCn
  };
})();
