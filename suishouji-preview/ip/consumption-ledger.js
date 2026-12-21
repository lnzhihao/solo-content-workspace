/* Shared pure consumption & unit-video cost ledger (browser IIFE + Node ESM compatible, zero credentials). */
(() => {
  const DEFAULT_EXCHANGE_RATE_USD_CNY = 7.3;
  const SUBSCRIPTION_MONTHLY_USD = 149.99;

  const VIDEO_COST_PROFILES = [
    {
      id: 'anime_1to1_lite',
      name: 'anime-1to1-factory（Veo 3.1 Lite · 双画幅 20 镜）',
      badge: '推荐 · 单集 40–50 积分',
      defaultShots: 9,
      minShots: 6,
      maxShots: 12,
      creditsPerShot: 5,
      keyframeCredits: 0,
      deepseekCnyPerVideo: 0.06,
      deepseekRangeCny: '¥0.03–¥0.12',
      ttsCnyPerVideo: 0.3,
      defaultIncludeTts: false,
      outputSpec: '16:9 横屏 + 9:16 竖屏双画幅（45–60s · 20 镜快剪）',
      note: 'Nano Banana Pro 链式首帧 0 积分 + Veo 3.1 Lite 5 分/镜 + DeepSeek 纯文本编导；保留英文原生/Foley 则 0 配音费，叠加 MiniMax 中文精配约 +¥0.30/集。'
    },
    {
      id: 'flow_fast_remotion',
      name: 'Flow 标准流（Veo 3.1 Fast · 10 分/镜）',
      badge: '标准 · 单集 80–100 积分',
      defaultShots: 9,
      minShots: 4,
      maxShots: 15,
      creditsPerShot: 10,
      keyframeCredits: 0,
      deepseekCnyPerVideo: 0.06,
      deepseekRangeCny: '¥0.03–¥0.12',
      ttsCnyPerVideo: 0.3,
      defaultIncludeTts: true,
      outputSpec: '9:16 竖屏 / 16:9 横屏 60FPS 成片',
      note: '使用 Veo 3.1 Fast（10 分/镜）实拍 + MiniMax 男声终混，成本约为 Lite 模式的 2 倍。'
    },
    {
      id: 'code_remotion_zero',
      name: '纯代码动画（Remotion / HyperFrames · 0 Flow 积分）',
      badge: '极省 · 0 积分',
      defaultShots: 0,
      minShots: 0,
      maxShots: 0,
      creditsPerShot: 0,
      keyframeCredits: 0,
      deepseekCnyPerVideo: 0.04,
      deepseekRangeCny: '¥0.02–¥0.08',
      ttsCnyPerVideo: 0.3,
      defaultIncludeTts: true,
      outputSpec: '1080×1920 / 1920×1080 60FPS 动效成片',
      note: '不消耗 Google Flow 积分，仅消耗 DeepSeek/本地算力与可选 MiniMax TTS（¥0.30/集）。'
    },
    {
      id: 'libtv_480p_backup',
      name: 'LibTV 480p 备用通道（先报总积分确认）',
      badge: '备用 · 须报价确认',
      defaultShots: 6,
      minShots: 1,
      maxShots: 12,
      creditsPerShot: 0,
      keyframeCredits: 0,
      deepseekCnyPerVideo: 0.05,
      deepseekRangeCny: '¥0.03–¥0.10',
      ttsCnyPerVideo: 0.3,
      defaultIncludeTts: false,
      outputSpec: '480p 试片 / Seedance 2.5 Flash',
      note: '受省分硬闸门保护：优先用满 Google Ultra，需使用 LibTV 时须先单独核价并经人工确认。'
    }
  ];

  const DEFAULT_RESOURCE_INVENTORY = [
    {
      id: 'res-google-ultra',
      name: 'Google AI Ultra（套餐订阅）',
      category: '包月算力订阅',
      status: 'ready',
      statusLabel: '生效中 · 待核 Flow',
      balanceText: '$99.99 / 月 · 20 TB Drive',
      detail: '包含 Antigravity + Gemini / Nano Banana Pro（0 分生图）+ Google Flow（Veo 3.1 Lite 5 分/镜）+ 20 TB 云盘；Chrome 需登录公司独立 Ultra 账号后在 Flow 页核对实时剩余积分。'
    },
    {
      id: 'res-chatgpt-codex',
      name: 'ChatGPT / Codex 会员',
      category: '包月算力订阅',
      status: 'ready',
      statusLabel: '生效中',
      balanceText: '$20.00 / 月（周限额刷新）',
      detail: '承担独立脚本重构、单测审查与复杂数据处理分流；近 30 天本机实测已消耗 134.25 亿 tokens。'
    },
    {
      id: 'res-supergrok',
      name: 'SuperGrok Bot',
      category: '包月算力订阅',
      status: 'ready',
      statusLabel: '生效中',
      balanceText: '$30.00 / 月',
      detail: '桌面 Grok Bot，适合 X / 海外热点实时检索与 DeepSearch。'
    },
    {
      id: 'res-everyinfra',
      name: '万有引擎（EveryInfra）',
      category: '按量 API 钱包',
      status: 'ready',
      statusLabel: '余额充足',
      balanceText: '$85.39 USD（实充 $85.3864）',
      detail: '2026-12-21 实测：近 24h 消耗 $0.00；180 RPM，小红书单条 $0.0056、抖音单条 $0.00056。'
    },
    {
      id: 'res-aipi',
      name: 'AIPI / AI 派',
      category: '按量 API 钱包',
      status: 'ready',
      statusLabel: '可用',
      balanceText: '¥16.53 CNY',
      detail: 'Superlinear · xisha 账户，覆盖小红书/抖音等 1,301 项采集能力（¥0.004/次起）。'
    },
    {
      id: 'res-deepseek',
      name: 'DeepSeek API（编导纯文本大脑）',
      category: '按量 API 钱包',
      status: 'ready',
      statusLabel: '已配置 · 余额充足',
      balanceText: '¥362.67 CNY（实充 ¥362.67）',
      detail: '2026-12-21 实测可用，~/.config/video-factory/deepseek.json（权限 600）；按 ¥0.06/集估算可支撑约 6,000 集纯文本剧本与三平台文案。'
    },
    {
      id: 'res-minimax',
      name: 'MiniMax 语音代理（speech-2.8-turbo）',
      category: '按量 API 钱包',
      status: 'ready',
      statusLabel: '已配置代理',
      balanceText: '约 ¥0.30 / 条中文配音',
      detail: '本机 ~/.config/suishouji-runner/tts-proxy.json 已就绪；anime-1to1 英文原生/Foley 模式可省去此项费用。'
    },
    {
      id: 'res-local-mac',
      name: '公司 MBP 单机产线与 Orca 环境',
      category: '本机硬件与安全闸门',
      status: 'paused',
      statusLabel: '已就绪 · 跑批保护 paused',
      balanceText: 'Node v22.23.5 + ffmpeg 9.1',
      detail: 'anime-1to1-factory 已装入 Antigravity / Codex / Orca；wrangler 未安装（仅 CF Pages 可选）；suishouji-runner 保持 paused: true 防误扣分。'
    }
  ];

  const RUBY_TRIAL_PLAN = [
    {
      ep: 'EP01',
      pillar: 'family_warm',
      pillarLabel: '🥇 T1 #1 家庭温馨系',
      style: '暖光绘本 × 柔毛毡亲子风（16:9 + 9:16）',
      topic: '《小暖猫的睡前热牛奶》：毛毡质感小猫与家人共享深夜暖心时刻，自然带出居家细节',
      shots: 9,
      flowCredits: 45,
      deepseekCny: 0.06,
      ttsCny: 0.0,
      compliance: '全年龄温馨题材，YouTube 不踩 COPPA，商单预算池最大'
    },
    {
      ep: 'EP02',
      pillar: 'kids_edu',
      pillarLabel: '🥈 T1 #2 儿童教育系',
      style: '2D 欧美绘本赛璐璐 + 片尾 5s 纯白词卡彩蛋（16:9 + 9:16）',
      topic: '《Rainy Day Umbrella》：亮黄雨衣小狐狸与圆眼镜小熊雨天互助英语启蒙剧场',
      shots: 8,
      flowCredits: 40,
      deepseekCny: 0.06,
      ttsCny: 0.0,
      compliance: 'YouTube 面向泛英语学习者，严禁误标 Made for Kids 防 RPM 暴跌'
    },
    {
      ep: 'EP03',
      pillar: 'comedy_gag',
      pillarLabel: 'T3 #4 搞笑反转系',
      style: '高频 12fps 真黏土 × 毛毡定格喜剧（16:9 + 9:16）',
      topic: '《橘猫主厨的偷吃防盗警报》：绿领巾橘猫与柴犬搭档厨房乌龙反转 + Foley 滑稽拟音',
      shots: 9,
      flowCredits: 45,
      deepseekCny: 0.06,
      ttsCny: 0.0,
      compliance: '1 场景 4 机位循环，强赞转涨粉核弹 + 解压小物 CPS'
    }
  ];

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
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

  function summarizeConsumption({
    snapshot = null,
    resources = DEFAULT_RESOURCE_INVENTORY,
    exchangeRate = DEFAULT_EXCHANGE_RATE_USD_CNY,
    monthlyVideos = 60,
    everyinfraBalanceUsd = 85.386375,
    aipiBalanceCny = 16.53,
    deepseekBalanceCny = 362.67,
    videosCount = 0
  } = {}) {
    const providers = Array.isArray(snapshot?.providers) ? snapshot.providers : [];
    const ag = providers.find(p => p.match === 'antigravity') || { last7dTokens: 0, last30dTokens: 0, sessions: 0, models: [] };
    const cx = providers.find(p => p.match === 'chatgpt') || { last7dTokens: 0, last30dTokens: 0, sessions: 0, models: [] };

    const total7dTokens = (Number(ag.last7dTokens) || 0) + (Number(cx.last7dTokens) || 0);
    const total30dTokens = (Number(ag.last30dTokens) || 0) + (Number(cx.last30dTokens) || 0);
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

    const flowLedger = snapshot?.localAssets?.flowBatchLedger || snapshot?.flowBatchLedger || null;
    const resolvedResources = resources.map(item => {
      if (item.id === 'res-deepseek' && snapshot?.localAssets?.deepseekConfigured === false) {
        return {
          ...item,
          status: 'action_needed',
          statusLabel: '待配置 Key',
          balanceText: '待写入 ~/.config/video-factory/deepseek.json'
        };
      }
      if (item.id === 'res-google-ultra' && flowLedger) {
        const rem = Number(flowLedger.flowCreditsBalanceAfter);
        const spent = Number(flowLedger.creditsSpent) || 0;
        const isPaused = flowLedger.status === 'paused_auth_401';
        return {
          ...item,
          status: isPaused ? 'action_needed' : item.status,
          statusLabel: isPaused ? '需 Chrome 重登 Ultra' : item.statusLabel,
          balanceText: Number.isFinite(rem) ? `${rem.toLocaleString('zh-CN')} Flow 积分 · $99.99/月` : item.balanceText,
          detail: `${item.detail} 实测批次 ${flowLedger.batchId}：已完成 ${flowLedger.keyframesDone || 0} 张首帧 + ${flowLedger.videosDone || 0} 条视频镜（实耗 ${spent} Flow 积分，剩 ${Number.isFinite(rem) ? rem.toLocaleString('zh-CN') : '未知'} 积分）。`
        };
      }
      return item;
    });

    return {
      generatedAt: snapshot?.generatedAt || new Date().toISOString(),
      source: snapshot?.source || 'local ~/.opentoken/cache',
      subscriptionsMonthlyUsd: SUBSCRIPTION_MONTHLY_USD,
      subscriptionsMonthlyCny: round2(SUBSCRIPTION_MONTHLY_USD * exchangeRate),
      wallets: {
        everyinfraUsd: round2(everyinfraBalanceUsd),
        aipiCny: round2(aipiBalanceCny),
        deepseekCny: round2(deepseekBalanceCny),
        totalLiquidCny: round2(everyinfraBalanceUsd * exchangeRate + aipiBalanceCny + deepseekBalanceCny)
      },
      tokens: {
        antigravity7d: Number(ag.last7dTokens) || 0,
        antigravity30d: Number(ag.last30dTokens) || 0,
        antigravitySessions: Number(ag.sessions) || 0,
        codex7d: Number(cx.last7dTokens) || 0,
        codex30d: Number(cx.last30dTokens) || 0,
        codexSessions: Number(cx.sessions) || 0,
        total7dTokens,
        total30dTokens,
        totalSessions,
        modelBreakdown: snapshot?.modelBreakdown || null,
        orcaReadings: snapshot?.orcaReadings || null
      },
      unitCosts: {
        animeSilentOrEn: animeUnit,
        animeCnVoice: animeWithTtsUnit
      },
      videosHosted: Number(videosCount) || 0,
      localAssets: snapshot?.localAssets || null,
      flowBatchLedger: flowLedger,
      resources: resolvedResources,
      rubyTrialPlan: RUBY_TRIAL_PLAN
    };
  }

  function formatTokensCn(num) {
    const n = Number(num) || 0;
    if (n >= 1e8) return (n / 1e8).toFixed(2) + ' 亿';
    if (n >= 1e6) return (n / 1e6).toFixed(1) + ' M';
    if (n >= 1e4) return (n / 1e4).toFixed(1) + ' 万';
    return n.toLocaleString('zh-CN');
  }

  globalThis.ConsumptionLedger = {
    DEFAULT_EXCHANGE_RATE_USD_CNY,
    SUBSCRIPTION_MONTHLY_USD,
    VIDEO_COST_PROFILES,
    DEFAULT_RESOURCE_INVENTORY,
    RUBY_TRIAL_PLAN,
    getVideoCostProfile,
    calculateVideoCost,
    summarizeConsumption,
    formatTokensCn
  };
})();
