export const USAGE_SNAPSHOT_KV_KEY = 'studio_usage_snapshot_v216';

export async function readStudioUsageSnapshot(env, baseline) {
  try {
    const observed = await env.STATE_KV?.get(USAGE_SNAPSHOT_KV_KEY, { type: 'json' });
    if (observed?.format === 'ai-usage-snapshot-v1' &&
        Date.parse(observed.generatedAt) > Date.parse(baseline.generatedAt) &&
        Array.isArray(observed.dailySeries) && Array.isArray(observed.orcaReadings)) {
      return { ...baseline, ...observed, localAssets: baseline.localAssets };
    }
  } catch { /* the published baseline is still available */ }
  return baseline;
}
