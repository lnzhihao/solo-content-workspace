import test from 'node:test';
import assert from 'node:assert/strict';
import { todayNewProjectKeys } from '../src/domain/studio-today-new.mjs';
import { readStudioUsageSnapshot, USAGE_SNAPSHOT_KV_KEY } from '../src/server/usage-snapshot.mjs';
import { prepareUsageSnapshot } from '../scripts/prepare-studio-usage-snapshot.mjs';
import { summarizeOrcaReadings } from '../scripts/export-opentoken-usage.mjs';

test('today uses Shanghai production dates and counts unique playable films, without counting old edits', () => {
  const rows = [
    { id: 'old', finalDriveId: 'asset', createdAt: '2026-12-22T15:59:59Z', updatedAt: '2026-12-23T05:00:00Z' },
    { id: 'first', videoId: 'vid-20261223-01', workDate: '2026-12-23', finalDriveId: 'asset' },
    { id: 'duplicate', videoId: 'vid-20261223-01', finalVideoUrl: '/video' },
    { id: 'history', createdAt: '2026-12-23T00:00:00', finalVideoUrl: '/video' },
    { id: 'draft', workDate: '2026-12-23', previewDriveId: 'preview' },
    { id: 'unknown', finalDriveId: 'asset', updatedAt: '2026-12-23T05:00:00Z' }
  ];
  const now = Date.parse('2026-12-23T01:00:00Z');
  assert.deepEqual([...todayNewProjectKeys(rows, now)], ['vid-20261223-01', 'history']);
  assert.equal(todayNewProjectKeys([], now).size, 0);
});

test('snapshot refresh keeps observations and historical cash evidence without assigning zero to new unobserved cash', async () => {
  const baseline = { generatedAt: '2026-12-22T09:30:00Z', localAssets: { flowBatchLedger: {} },
    dailySeries: [{ date: '2026-12-22', agTokens: 13, codexTokens: 15, apiCashCny: 0, flowCredits: 2 }] };
  const orcaReadings = summarizeOrcaReadings({ series: { weekly: { points: [[1798006768, 0], [1798006769, null]] } } });
  assert.deepEqual(orcaReadings.map(({ latestValue, observedAt }) => ({ latestValue, observedAt })),
    [{ latestValue: 0, observedAt: new Date(1798006768000).toISOString() }]);
  const fresh = { format: 'ai-usage-snapshot-v1', generatedAt: '2026-12-23T06:30:00Z', dailyRange: {}, orcaReadings,
    dailySeries: [{ date: '2026-12-22', agTokens: null, codexTokens: 18 }, { date: '2026-12-23', agTokens: 1, codexTokens: 2, apiCashCny: 0 }] };
  const observed = prepareUsageSnapshot(baseline, fresh);
  assert.deepEqual(observed.dailySeries.map(day => [day.totalTokens, day.apiCashCny]), [[31, 0], [3, null]]);
  const loaded = await readStudioUsageSnapshot({ STATE_KV: { get: async key => {
    assert.equal(key, USAGE_SNAPSHOT_KV_KEY);
    return observed;
  } } }, baseline);
  assert.equal(loaded.generatedAt, fresh.generatedAt);
  assert.equal(loaded.localAssets, baseline.localAssets);
  assert.equal(await readStudioUsageSnapshot({ STATE_KV: { get: async () => ({ ...observed, generatedAt: baseline.generatedAt }) } }, baseline), baseline);
});
