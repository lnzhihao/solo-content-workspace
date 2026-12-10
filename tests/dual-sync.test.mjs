import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveDualSyncConfig, mirrorToSecondaryTargets } from '../scripts/dual-sync-targets.mjs';

test('resolveDualSyncConfig configures secondary target from SOLO_DUAL_TARGETS / XHS_BOARD_BASE and respects disable flag', () => {
  const prevDual = process.env.SOLO_DUAL_TARGETS;
  const prevXhs = process.env.XHS_BOARD_BASE;
  const prevToken = process.env.XHS_AUTH_TOKEN;
  const prevDisable = process.env.SOLO_DUAL_SYNC;
  try {
    process.env.SOLO_DUAL_TARGETS = 'https://xhs-board.jennie.im/';
    process.env.XHS_BOARD_BASE = 'https://xhs-board.jennie.im';
    process.env.XHS_AUTH_TOKEN = 'tok-secret-123';
    delete process.env.SOLO_DUAL_SYNC;

    const cfg = resolveDualSyncConfig('https://work.suishouji.wang');
    assert.equal(cfg.primaryBase, 'https://work.suishouji.wang');
    assert.equal(cfg.secondaryTargets.length, 1);
    assert.equal(cfg.secondaryTargets[0].base, 'https://xhs-board.jennie.im');
    assert.equal(cfg.secondaryTargets[0].headers['x-auth-token'], 'tok-secret-123');

    process.env.SOLO_DUAL_SYNC = '0';
    const disabled = resolveDualSyncConfig('https://work.suishouji.wang');
    assert.equal(disabled.secondaryTargets.length, 0);
  } finally {
    if (prevDual === undefined) delete process.env.SOLO_DUAL_TARGETS;
    else process.env.SOLO_DUAL_TARGETS = prevDual;
    if (prevXhs === undefined) delete process.env.XHS_BOARD_BASE;
    else process.env.XHS_BOARD_BASE = prevXhs;
    if (prevToken === undefined) delete process.env.XHS_AUTH_TOKEN;
    else process.env.XHS_AUTH_TOKEN = prevToken;
    if (prevDisable === undefined) delete process.env.SOLO_DUAL_SYNC;
    else process.env.SOLO_DUAL_SYNC = prevDisable;
  }
});

test('mirrorToSecondaryTargets sends x-workspace-id, x-auth-token and x-studio-sync-origin non-blockingly', async () => {
  const prevDual = process.env.SOLO_DUAL_TARGETS;
  const prevXhs = process.env.XHS_BOARD_BASE;
  const prevToken = process.env.XHS_AUTH_TOKEN;
  const prevDisable = process.env.SOLO_DUAL_SYNC;
  const calls = [];
  try {
    process.env.SOLO_DUAL_TARGETS = 'https://xhs-board.jennie.im';
    process.env.XHS_BOARD_BASE = 'https://xhs-board.jennie.im';
    process.env.XHS_AUTH_TOKEN = 'svc-tok';
    delete process.env.SOLO_DUAL_SYNC;

    const out = await mirrorToSecondaryTargets({
      primaryBase: 'https://work.suishouji.wang',
      path: '/api/media/videos',
      method: 'POST',
      body: { id: 'vid-test-1', title: '双端测试视频' },
      fetchImpl: async (url, opts) => {
        calls.push({ url, opts });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });
    assert.equal(out.length, 1);
    assert.equal(out[0].ok, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://xhs-board.jennie.im/api/media/videos');
    assert.equal(calls[0].opts.headers['x-auth-token'], 'svc-tok');
    assert.equal(calls[0].opts.headers['x-studio-sync-origin'], 'dual-push');
    assert.ok(calls[0].opts.headers['x-workspace-id']);
  } finally {
    if (prevDual === undefined) delete process.env.SOLO_DUAL_TARGETS;
    else process.env.SOLO_DUAL_TARGETS = prevDual;
    if (prevXhs === undefined) delete process.env.XHS_BOARD_BASE;
    else process.env.XHS_BOARD_BASE = prevXhs;
    if (prevToken === undefined) delete process.env.XHS_AUTH_TOKEN;
    else process.env.XHS_AUTH_TOKEN = prevToken;
    if (prevDisable === undefined) delete process.env.SOLO_DUAL_SYNC;
    else process.env.SOLO_DUAL_SYNC = prevDisable;
  }
});

test('frontend app.js and review/schedule modules enforce x-workspace-id on API mutations', () => {
  const appCode = readFileSync(new URL('../suishouji-preview/ip/app.js', import.meta.url), 'utf8');
  assert.match(appCode, /__paWorkspaceFetchPatched/);
  assert.match(appCode, /x-workspace-id/);

  for (const file of ['video-preview.js', 'sample-review.js', 'publish-schedule.js', 'video-canvas.js']) {
    const code = readFileSync(new URL(`../suishouji-preview/ip/${file}`, import.meta.url), 'utf8');
    assert.match(code, /x-workspace-id/, `${file} should pass x-workspace-id`);
  }
});
