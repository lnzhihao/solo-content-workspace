import test from 'node:test';
import assert from 'node:assert/strict';
import '../suishouji-preview/ip/ai-memberships-utils.js';

const U = globalThis.AiMembershipsUtils;

test('cycleStatus calculates monthly reset countdown and elapsed percentage in Shanghai time', () => {
  const now = new Date('2026-12-03T12:00:00+08:00');
  const status = U.cycleStatus({ cycle: 'monthly', resetDay: 5 }, now);
  assert.equal(status.daysLeft, 2);
  assert.ok(status.timePct >= 90 && status.timePct <= 100);
  assert.match(status.nextResetLabel, /12月5日重置/);
});

test('pacingAdvice flags expiring membership with unused quota as urgent priority', () => {
  const now = new Date('2026-12-03T12:00:00+08:00');
  const item = U.normalizeItem({
    name: 'Antigravity',
    cost: 99.99,
    currency: 'USD',
    cycle: 'monthly',
    resetDay: 5,
    unit: 'percent',
    used: 25,
    limit: 100
  });
  const advice = U.pacingAdvice(item, now);
  assert.equal(advice.level, 'urgent');
  assert.equal(advice.remainingPct, 75);
  assert.match(advice.badge, /优先用/);
});

test('summarize aggregates currency totals and picks top anti-waste recommendation', () => {
  const now = new Date('2026-12-28T12:00:00+08:00');
  const items = [
    U.normalizeItem({ id: 'a', name: 'Grok Bot', cost: 30, currency: 'USD', cycle: 'monthly', resetDay: 1, used: 10, limit: 100 }),
    U.normalizeItem({ id: 'b', name: 'ChatGPT', cost: 20, currency: 'USD', cycle: 'monthly', resetDay: 1, used: 92, limit: 100 }),
    U.normalizeItem({ id: 'c', name: 'DeepSeek', cost: 50, currency: 'CNY', cycle: 'balance', used: 20, limit: 100 })
  ];
  const summary = U.summarize(items, now);
  assert.equal(summary.activeCount, 3);
  assert.equal(summary.totalsByCurrency.USD, 50);
  assert.equal(summary.totalsByCurrency.CNY, 50);
  assert.equal(summary.recommended.item.name, 'Grok Bot');
  assert.equal(summary.attentionCount, 1);
});

test('safeUrl rejects unsafe protocols and parseUsageSnapshot validates snapshot format', () => {
  assert.equal(U.safeUrl('javascript:alert(1)'), '');
  assert.equal(U.safeUrl('https://user:pass@example.com'), '');
  assert.equal(U.safeUrl('https://grok.com/'), 'https://grok.com/');
  assert.throws(() => U.parseUsageSnapshot({ format: 'bad' }));
  const rows = U.parseUsageSnapshot({
    format: U.SNAPSHOT_FORMAT,
    generatedAt: '2026-12-05T18:40:00+08:00',
    providers: [{ match: 'Antigravity', last7dTokens: 1200000, last30dTokens: 4500000, sessions: 12, models: ['gemini-4-neon'] }]
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].match, 'antigravity');
  assert.equal(rows[0].last7dTokens, 1200000);
});
