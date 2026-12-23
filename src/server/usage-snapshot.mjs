export const USAGE_SNAPSHOT_KV_KEY = 'studio_usage_snapshot_v216';
export const USAGE_SNAPSHOT_STATUS_KEY = 'studio_usage_snapshot_v216_status';
const SNAPSHOT_MAX_AGE_MS = 5 * 60 * 60 * 1000;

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

export async function describeStudioUsageSnapshot(env, snapshot, baseline, now = Date.now()) {
  const snapshotTime = Date.parse(snapshot.generatedAt);
  if (snapshot === baseline) return { stale: true, reason: 'bundled_fallback' };
  try {
    const attempt = await env.STATE_KV?.get(USAGE_SNAPSHOT_STATUS_KEY, { type: 'json' });
    if (attempt?.state === 'stale' && attempt.snapshotAt === snapshot.generatedAt
        && Date.parse(attempt.checkedAt) >= snapshotTime) {
      return { stale: true, reason: attempt.reason, checkedAt: attempt.checkedAt };
    }
  } catch { /* age still indicates a stale snapshot when KV status is unavailable */ }
  return !Number.isFinite(snapshotTime) || now - snapshotTime > SNAPSHOT_MAX_AGE_MS
    ? { stale: true, reason: 'overdue' }
    : { stale: false };
}
