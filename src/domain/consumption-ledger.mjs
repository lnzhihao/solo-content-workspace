import '../../suishouji-preview/ip/consumption-ledger.js';

const L = globalThis.ConsumptionLedger;

export const {
  DEFAULT_EXCHANGE_RATE_USD_CNY,
  ANTIGRAVITY_MONTHLY_USD,
  CODEX_MONTHLY_USD,
  SUPERGROK_MONTHLY_USD,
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
} = L;
