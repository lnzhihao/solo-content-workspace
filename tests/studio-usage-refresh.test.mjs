import test from 'node:test';
import assert from 'node:assert/strict';
import { todayNewProjectKeys } from '../src/domain/studio-today-new.mjs';
import { describeStudioUsageSnapshot, readStudioUsageSnapshot, USAGE_SNAPSHOT_KV_KEY, USAGE_SNAPSHOT_STATUS_KEY } from '../src/server/usage-snapshot.mjs';
import { prepareUsageSnapshot } from '../scripts/prepare-studio-usage-snapshot.mjs';
import { refreshUsageSnapshot, usageSnapshotProbe } from '../scripts/refresh-studio-usage-snapshot.mjs';
import { summarizeOrcaReadings } from '../scripts/export-opentoken-usage.mjs';

test('四小时发布校验从正式公开聚合端点确认版本，并兼容 v217', async () => {
  const site = 'https://work.suishouji.wang';
  const generatedAt = '2026-12-23T08:00:00.000Z';
  const modern = await usageSnapshotProbe(site, async url => {
    assert.equal(new URL(url).pathname, '/api/lingqiao/v5/usage');
    return Response.json({ observedAt: generatedAt, source: 'kv', stale: true });
  });
  assert.deepEqual(modern, { origin: site, status: 200, generatedAt, mode: 'kv' });
  const legacy = await usageSnapshotProbe(site, async url => new URL(url).pathname.includes('/lingqiao/')
    ? Response.json({}, { status: 404 }) : Response.json({ generatedAt, usageSnapshotSource: 'kv' }));
  assert.deepEqual(legacy, modern);
});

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

test('daily publisher preserves the last valid snapshot on source failure and exposes that state', async () => {
  const previous = {
    format: 'ai-usage-snapshot-v1', generatedAt: '2026-12-23T06:30:00Z', dailySeries: [], orcaReadings: []
  };
  const stored = new Map([[USAGE_SNAPSHOT_KV_KEY, previous]]);
  const read = async key => stored.get(key);
  const put = async (key, value) => stored.set(key, value);
  const timestamp = () => '2026-12-23T07:00:00Z';
  await assert.rejects(refreshUsageSnapshot({
    read, put, timestamp, collect: async () => { throw Error('collector failed'); }
  }), /collection_failed/);
  assert.strictEqual(await read(USAGE_SNAPSHOT_KV_KEY), previous);
  assert.deepEqual(await describeStudioUsageSnapshot({ STATE_KV: { get: read } }, previous, {}, Date.parse(timestamp())),
    { stale: true, reason: 'collection_failed', checkedAt: timestamp() });
  assert.equal(stored.get(USAGE_SNAPSHOT_STATUS_KEY).snapshotAt, previous.generatedAt);
  assert.deepEqual(await describeStudioUsageSnapshot({}, previous, {}, Date.parse('2026-12-23T12:00:00Z')),
    { stale: true, reason: 'overdue' });
});

test('daily publication confirms new evidence and does not retimestamp repeated observations', async () => {
  const reported = '2026-12-23T06:30:00Z';
  const data = {
    format: 'ai-usage-snapshot-v1', generatedAt: reported, source: 'test',
    dailySeries: [{ date: '2026-12-23', agTokens: 12, codexTokens: 51 }],
    orcaReadings: ['local|antigravity|default|gemini-weekly', 'local|antigravity|default|gemini-5h',
      'local|codex|default|weekly'].map(key => ({ key, observedAt: reported, latestValue: 6 }))
  };
  const stored = new Map([[USAGE_SNAPSHOT_KV_KEY, data]]);
  const read = async key => stored.get(key);
  const put = async (key, value) => stored.set(key, value);
  const refreshedAt = '2026-12-23T06:31:00Z';
  await assert.rejects(refreshUsageSnapshot({
    read, put, collect: async () => ({ ...data, generatedAt: refreshedAt })
  }), /no_new_observations/);
  assert.strictEqual(await read(USAGE_SNAPSHOT_KV_KEY), data);
  const result = await refreshUsageSnapshot({
    read, put, collect: async () => ({ ...data, generatedAt: refreshedAt,
      dailySeries: [{ date: '2026-12-23', agTokens: 12, codexTokens: 52 }] }),
    verify: async snapshot => {
      assert.equal(snapshot.generatedAt, refreshedAt);
      return ['suishouji.wang', 'work.suishouji.wang'];
    }
  });
  assert.equal(result.before, reported);
  assert.equal(result.after, refreshedAt);
  assert.equal(stored.get(USAGE_SNAPSHOT_STATUS_KEY).state, 'ok');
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
