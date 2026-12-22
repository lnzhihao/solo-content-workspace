import '../../suishouji-preview/ip/consumption-ledger.js';

const L = globalThis.ConsumptionLedger;

export const {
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
} = L;
