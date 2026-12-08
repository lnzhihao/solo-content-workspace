(() => {
  const RESOURCE_TYPE = 'AI 会员';
  const SNAPSHOT_FORMAT = 'ai-usage-snapshot-v1';
  const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

  const CYCLES = {
    monthly: '按月重置',
    weekly: '按周重置',
    daily: '每日刷新',
    rolling5h: '5小时滚动',
    balance: '按量余额'
  };

  const UNITS = {
    percent: { label: '百分比 (%)', suffix: '%', step: 10 },
    count: { label: '次数 (次)', suffix: '次', step: 5 },
    currency: { label: '金额 ($/¥)', suffix: '', step: 5 },
    ktokens: { label: 'Token (万)', suffix: '万', step: 50 }
  };

  const CURRENCIES = {
    USD: '$',
    CNY: '¥',
    EUR: '€',
    HKD: 'HK$'
  };

  const DEFAULT_MEMBERSHIPS = [
    {
      id: 'ai-member-antigravity',
      name: 'Antigravity',
      provider: 'Google AI Ultra',
      tier: 'Google AI Ultra (20 TB)',
      cost: 99.99,
      currency: 'USD',
      cycle: 'monthly',
      resetDay: 5,
      unit: 'percent',
      used: 20,
      limit: 100,
      quotaLabel: 'Antigravity + Gemini 1:1 生图 + Google Flow（Veo 3.1 / Omni 1.2 视频直出）',
      bestFor: 'Antigravity + Gemini 1:1 生图 + Google Flow（Veo 3.1 / Omni 1.2 视频直出）· 20 TB 云盘预览库',
      appUrl: 'https://antigravity.google/',
      usageUrl: 'https://one.google.com/settings',
      notes: '每月 5 日自动续订（$99.99/月），含 Antigravity + Gemini 1:1 生图 + Google Flow（Veo 3.1 / Omni 1.2 视频直出）与 20 TB Google Drive。',
      active: true,
      tokenStats: null
    },
    {
      id: 'ai-member-gpt',
      name: 'ChatGPT / Codex',
      provider: 'OpenAI',
      tier: 'GPT 会员 / Codex',
      cost: 20,
      currency: 'USD',
      cycle: 'weekly',
      resetDay: 1,
      unit: 'percent',
      used: 35,
      limit: 100,
      quotaLabel: '周/窗口限额',
      bestFor: '日常问答、Codex CLI 协作、长文总结与多模态分析',
      appUrl: 'https://chatgpt.com/',
      usageUrl: 'https://chatgpt.com/#settings/Subscription',
      notes: '含桌面端 ChatGPT 与 Codex；周限额与 5 小时窗口定期刷新，记得把主力问答切进来',
      active: true,
      tokenStats: null
    },
    {
      id: 'ai-member-grokbot',
      name: 'Grok Bot',
      provider: 'xAI / Grok',
      tier: 'SuperGrok 会员',
      cost: 30,
      currency: 'USD',
      cycle: 'monthly',
      resetDay: 1,
      unit: 'percent',
      used: 15,
      limit: 100,
      quotaLabel: '对话与 DeepSearch 额度',
      bestFor: 'X / 海外热点检索、DeepSearch 深度搜索与创意发散',
      appUrl: 'https://grok.com/',
      usageUrl: 'https://x.com/i/grok',
      notes: '本机已安装 Grok Bot 桌面端，适合实时资讯、海外趋势调研与多轮快问',
      active: true,
      tokenStats: null
    },
    {
      id: 'ai-member-deepseek',
      name: 'DeepSeek',
      provider: 'DeepSeek',
      tier: '会员 / API 余额',
      cost: 0,
      currency: 'CNY',
      cycle: 'balance',
      resetDay: 1,
      unit: 'currency',
      used: 0,
      limit: 100,
      quotaLabel: 'API 预算余额',
      bestFor: '高性价比中文长文、批量文案改写与结构化整理',
      appUrl: 'https://chat.deepseek.com/',
      usageUrl: 'https://platform.deepseek.com/usage',
      notes: '余额不自动清零，优先先把会按月/按周清零的订阅制会员额度用满',
      active: true,
      tokenStats: null
    }
  ];

  function safeUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const u = new URL(value.trim());
      return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u.href : '';
    } catch {
      return '';
    }
  }

  function shanghaiParts(date) {
    const shifted = new Date(date.getTime() + SHANGHAI_OFFSET_MS);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      weekday: shifted.getUTCDay() === 0 ? 7 : shifted.getUTCDay(),
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes()
    };
  }

  function daysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  function shanghaiDateMs(year, month, day) {
    return Date.UTC(year, month - 1, day) - SHANGHAI_OFFSET_MS;
  }

  function clampNumber(value, fallback = 0, min = 0) {
    const n = Number(value);
    return Number.isFinite(n) && n >= min ? n : fallback;
  }

  function normalizeItem(raw = {}) {
    const cycle = Object.hasOwn(CYCLES, raw.cycle) ? raw.cycle : 'monthly';
    const unit = Object.hasOwn(UNITS, raw.unit) ? raw.unit : 'percent';
    const currency = Object.hasOwn(CURRENCIES, raw.currency) ? raw.currency : 'USD';
    const limitDefault = unit === 'percent' ? 100 : 100;
    const limit = clampNumber(raw.limit, limitDefault, 0.0001);
    const used = Math.min(limit * 5, clampNumber(raw.used, 0, 0));
    const maxDay = cycle === 'weekly' ? 7 : 31;
    const resetDay = Math.min(maxDay, Math.max(1, Math.round(clampNumber(raw.resetDay, 1, 1))));
    return {
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 100) : 'ai-member-' + Math.random().toString(36).slice(2, 10),
      name: String(raw.name || '').trim().slice(0, 80),
      provider: String(raw.provider || '').trim().slice(0, 80),
      tier: String(raw.tier || '').trim().slice(0, 80),
      cost: clampNumber(raw.cost, 0, 0),
      currency,
      cycle,
      resetDay,
      unit,
      used: Math.round(used * 100) / 100,
      limit: Math.round(limit * 100) / 100,
      quotaLabel: String(raw.quotaLabel || '').trim().slice(0, 60) || '本期额度',
      bestFor: String(raw.bestFor || '').trim().slice(0, 200),
      appUrl: safeUrl(raw.appUrl || ''),
      usageUrl: safeUrl(raw.usageUrl || ''),
      notes: String(raw.notes || '').trim().slice(0, 400),
      active: raw.active !== false,
      updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : new Date().toISOString(),
      tokenStats: raw.tokenStats && typeof raw.tokenStats === 'object' ? {
        last7dTokens: clampNumber(raw.tokenStats.last7dTokens, 0, 0),
        last30dTokens: clampNumber(raw.tokenStats.last30dTokens, 0, 0),
        sessions: clampNumber(raw.tokenStats.sessions, 0, 0),
        models: Array.isArray(raw.tokenStats.models) ? raw.tokenStats.models.slice(0, 6).map(x => String(x).slice(0, 50)) : [],
        asOf: typeof raw.tokenStats.asOf === 'string' ? raw.tokenStats.asOf.slice(0, 40) : ''
      } : null
    };
  }

  function usagePercent(item) {
    const limit = clampNumber(item.limit, 100, 0.0001);
    const used = clampNumber(item.used, 0, 0);
    return Math.min(100, Math.max(0, Math.round((used / limit) * 1000) / 10));
  }

  function cycleStatus(item, now = new Date()) {
    const p = shanghaiParts(now);
    const nowMs = now.getTime();
    if (item.cycle === 'balance') {
      return {
        cycleLabel: CYCLES.balance,
        timePct: null,
        daysLeft: null,
        nextResetLabel: '按余额扣减 · 不自动清零'
      };
    }
    if (item.cycle === 'rolling5h') {
      const slotMs = 5 * 60 * 60 * 1000;
      const elapsed = nowMs % slotMs;
      const timePct = Math.round((elapsed / slotMs) * 100);
      const minsLeft = Math.max(1, Math.ceil((slotMs - elapsed) / 60000));
      const h = Math.floor(minsLeft / 60);
      const m = minsLeft % 60;
      return {
        cycleLabel: CYCLES.rolling5h,
        timePct,
        daysLeft: 0.2,
        nextResetLabel: `滚动窗口 · 约 ${h ? h + '小时' : ''}${m}分刷新`
      };
    }
    if (item.cycle === 'daily') {
      const elapsedMin = p.hour * 60 + p.minute;
      const timePct = Math.round((elapsedMin / 1440) * 100);
      const leftHours = Math.max(1, Math.ceil((1440 - elapsedMin) / 60));
      return {
        cycleLabel: CYCLES.daily,
        timePct,
        daysLeft: Number(((1440 - elapsedMin) / 1440).toFixed(2)),
        nextResetLabel: `今日剩约 ${leftHours} 小时重置`
      };
    }
    if (item.cycle === 'weekly') {
      const resetWeekday = Math.min(7, Math.max(1, item.resetDay || 1));
      const weekNames = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
      const daysSince = (p.weekday - resetWeekday + 7) % 7;
      const elapsedFrac = (daysSince + (p.hour * 60 + p.minute) / 1440) / 7;
      const daysLeft = Math.max(0.1, Math.round((7 - elapsedFrac * 7) * 10) / 10);
      return {
        cycleLabel: `每${weekNames[resetWeekday]}重置`,
        timePct: Math.min(100, Math.round(elapsedFrac * 100)),
        daysLeft,
        nextResetLabel: `每${weekNames[resetWeekday]}重置 · 剩 ${daysLeft < 1 ? '不到 1 天' : Math.ceil(daysLeft) + ' 天'}`
      };
    }
    // monthly
    const targetDay = Math.min(31, Math.max(1, item.resetDay || 1));
    const curMonthResetDay = Math.min(targetDay, daysInMonth(p.year, p.month));
    let startYear = p.year, startMonth = p.month, startDay = curMonthResetDay;
    let nextYear = p.year, nextMonth = p.month, nextDay = curMonthResetDay;
    if (p.day >= curMonthResetDay) {
      nextMonth = p.month === 12 ? 1 : p.month + 1;
      nextYear = p.month === 12 ? p.year + 1 : p.year;
      nextDay = Math.min(targetDay, daysInMonth(nextYear, nextMonth));
    } else {
      startMonth = p.month === 1 ? 12 : p.month - 1;
      startYear = p.month === 1 ? p.year - 1 : p.year;
      startDay = Math.min(targetDay, daysInMonth(startYear, startMonth));
    }
    const startMs = shanghaiDateMs(startYear, startMonth, startDay);
    const nextMs = shanghaiDateMs(nextYear, nextMonth, nextDay);
    const totalMs = Math.max(86400000, nextMs - startMs);
    const elapsedMs = Math.max(0, nowMs - startMs);
    const timePct = Math.min(100, Math.round((elapsedMs / totalMs) * 100));
    const daysLeft = Math.max(0, Math.ceil((nextMs - nowMs) / 86400000));
    return {
      cycleLabel: `每月 ${targetDay} 日重置`,
      timePct,
      daysLeft,
      nextResetLabel: `${nextMonth}月${nextDay}日重置 · 剩 ${daysLeft} 天`
    };
  }

  function pacingAdvice(item, now = new Date()) {
    const usedPct = usagePercent(item);
    const remainingPct = Math.max(0, Math.round((100 - usedPct) * 10) / 10);
    const cycle = cycleStatus(item, now);
    if (!item.active) {
      return {
        level: 'paused',
        badge: '已暂停',
        score: -10,
        usedPct,
        remainingPct,
        cycle,
        text: '已暂停统计，不计入防浪费优先推荐。'
      };
    }
    if (cycle.timePct === null) {
      return {
        level: 'balance',
        badge: '按量可控',
        score: 10,
        usedPct,
        remainingPct,
        cycle,
        text: `按量余额（已用 ${usedPct}%），优先把会按期清零的包月/包周会员先用完。`
      };
    }
    const gap = Math.round((cycle.timePct - usedPct) * 10) / 10;
    if (usedPct >= 88) {
      return {
        level: 'nearfull',
        badge: '接近用满',
        score: 5,
        usedPct,
        remainingPct,
        cycle,
        text: `本期已用 ${usedPct}%，剩余 ${remainingPct}%，可把新任务切给其他余额充足的工具。`
      };
    }
    if (cycle.daysLeft !== null && cycle.daysLeft <= 5 && usedPct < 75) {
      const score = 100 + remainingPct + (item.cost > 0 ? Math.min(30, item.cost / 5) : 0);
      return {
        level: 'urgent',
        badge: '即将清零 · 优先用',
        score,
        usedPct,
        remainingPct,
        cycle,
        text: `距重置仅剩 ${cycle.daysLeft < 1 ? '不到 1 天' : Math.ceil(cycle.daysLeft) + ' 天'}，仍有 ${remainingPct}% 未用，建议立刻优先调度！`
      };
    }
    if (gap >= 15 && usedPct < 85) {
      const score = 60 + gap + remainingPct * 0.3;
      return {
        level: 'behind',
        badge: '进度偏慢 · 可多用',
        score,
        usedPct,
        remainingPct,
        cycle,
        text: `周期已走 ${cycle.timePct}%，当前仅用 ${usedPct}%（落后 ${gap}%），建议提高使用占比。`
      };
    }
    return {
      level: 'healthy',
      badge: '节奏健康',
      score: 25 + remainingPct * 0.2,
      usedPct,
      remainingPct,
      cycle,
      text: `周期 ${cycle.timePct}% / 已用 ${usedPct}%，剩余 ${remainingPct}%，整体消耗节奏平稳。`
    };
  }

  function formatQuota(item) {
    const used = item.used;
    const limit = item.limit;
    const rem = Math.max(0, Math.round((limit - used) * 100) / 100);
    if (item.unit === 'percent') {
      return { usedText: `${used}%`, limitText: '100%', remainingText: `${rem}%` };
    }
    if (item.unit === 'currency') {
      const sym = CURRENCIES[item.currency] || '$';
      return { usedText: `${sym}${used}`, limitText: `${sym}${limit}`, remainingText: `${sym}${rem}` };
    }
    const suffix = UNITS[item.unit]?.suffix || '';
    return { usedText: `${used}${suffix}`, limitText: `${limit}${suffix}`, remainingText: `${rem}${suffix}` };
  }

  function formatCost(cost, currency) {
    if (!cost) return '按量 / ¥0';
    const sym = CURRENCIES[currency] || '$';
    return `${sym}${Number(cost).toLocaleString('en-US', { minimumFractionDigits: cost % 1 ? 2 : 0, maximumFractionDigits: 2 })}/月`;
  }

  function formatTokens(n) {
    const num = Number(n || 0);
    if (!Number.isFinite(num) || num <= 0) return '—';
    if (num >= 1e8) return (num / 1e8).toFixed(2) + ' 亿';
    if (num >= 1e4) return (num / 1e4).toFixed(1) + ' 万';
    return num.toLocaleString('zh-CN');
  }

  function summarize(items, now = new Date()) {
    const active = items.filter(x => x.active !== false);
    const enriched = items.map(item => ({ item, advice: pacingAdvice(item, now) }));
    const activeEnriched = enriched.filter(x => x.item.active !== false);

    const totalsByCurrency = {};
    for (const item of active) {
      if (item.cost > 0) {
        totalsByCurrency[item.currency] = Math.round(((totalsByCurrency[item.currency] || 0) + item.cost) * 100) / 100;
      }
    }
    const costParts = Object.entries(totalsByCurrency).map(([cur, val]) => `${CURRENCIES[cur] || cur}${val.toLocaleString('en-US', { minimumFractionDigits: val % 1 ? 2 : 0, maximumFractionDigits: 2 })}`);
    const expiring = activeEnriched.filter(x => x.advice.cycle.timePct !== null);
    const avgUsedPct = expiring.length
      ? Math.round((expiring.reduce((sum, x) => sum + x.advice.usedPct, 0) / expiring.length) * 10) / 10
      : 0;
    const attentionCount = activeEnriched.filter(x => ['urgent', 'behind'].includes(x.advice.level)).length;
    const ranked = [...activeEnriched].sort((a, b) => b.advice.score - a.advice.score);
    const recommended = ranked.find(x => x.advice.usedPct < 88 && x.advice.cycle.timePct !== null) || ranked[0] || null;

    return {
      totalCount: items.length,
      activeCount: active.length,
      costText: costParts.length ? costParts.join(' + ') : '¥0',
      totalsByCurrency,
      avgUsedPct,
      attentionCount,
      recommended,
      enriched,
      ranked
    };
  }

  function parseUsageSnapshot(payload) {
    if (!payload || payload.format !== SNAPSHOT_FORMAT || !Array.isArray(payload.providers)) {
      throw new Error('请使用有效的 ai-usage-snapshot-v1 JSON 文件');
    }
    return payload.providers
      .filter(p => p && typeof p.match === 'string' && p.match.trim())
      .map(p => ({
        match: p.match.trim().toLowerCase(),
        last7dTokens: clampNumber(p.last7dTokens, 0, 0),
        last30dTokens: clampNumber(p.last30dTokens, 0, 0),
        sessions: clampNumber(p.sessions, 0, 0),
        models: Array.isArray(p.models) ? p.models.slice(0, 6).map(String) : [],
        asOf: typeof payload.generatedAt === 'string' ? payload.generatedAt : new Date().toISOString()
      }));
  }

  globalThis.AiMembershipsUtils = {
    RESOURCE_TYPE,
    SNAPSHOT_FORMAT,
    CYCLES,
    UNITS,
    CURRENCIES,
    DEFAULT_MEMBERSHIPS,
    safeUrl,
    normalizeItem,
    usagePercent,
    cycleStatus,
    pacingAdvice,
    formatQuota,
    formatCost,
    formatTokens,
    summarize,
    parseUsageSnapshot
  };
})();
