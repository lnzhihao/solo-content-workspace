import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';

const WORKSPACE_ID = '12345678-1234-4123-8123-123456789abc';
const BASE = 'https://work.suishouji.wang';

function createMemoryKv() {
  const store = new Map();
  return {
    async get(key, type) {
      if (!store.has(key)) return null;
      const raw = store.get(key);
      if (type === 'json') return JSON.parse(raw);
      return raw;
    },
    async put(key, value) {
      store.set(key, String(value));
    },
    async delete(key) {
      store.delete(key);
    },
    _dump() {
      return store;
    }
  };
}

function createSqliteD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE IF NOT EXISTS canvas_projects (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      work_date TEXT NOT NULL DEFAULT '',
      group_name TEXT NOT NULL DEFAULT '视频画布',
      stage TEXT NOT NULL DEFAULT 'script',
      status TEXT NOT NULL DEFAULT '进行中',
      linked_video_id TEXT NOT NULL DEFAULT '',
      payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS runner_heartbeats (
      runner_id TEXT PRIMARY KEY,
      hostname TEXT NOT NULL DEFAULT '',
      platform TEXT NOT NULL DEFAULT 'macos',
      status TEXT NOT NULL DEFAULT 'online',
      max_concurrency INTEGER NOT NULL DEFAULT 3,
      active_count INTEGER NOT NULL DEFAULT 0,
      active_ids_json TEXT NOT NULL DEFAULT '[]',
      capabilities_json TEXT NOT NULL DEFAULT '[]',
      last_log TEXT NOT NULL DEFAULT '',
      last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  const mig0011 = fs.readFileSync(path.resolve('migrations/0011_multi_mac_cluster.sql'), 'utf8');
  for (const stmt of mig0011.split(';').map(s => s.trim()).filter(Boolean)) {
    db.exec(stmt);
  }
  return {
    prepare(sql) {
      let args = [];
      return {
        bind(...values) {
          args = values;
          return this;
        },
        async first() {
          return db.prepare(sql).get(...args) ?? null;
        },
        async all() {
          return { results: db.prepare(sql).all(...args) };
        },
        async run() {
          const info = db.prepare(sql).run(...args);
          return { meta: { changes: Number(info?.changes || 0) } };
        }
      };
    },
    async batch(stmts) {
      return Promise.all(stmts.map(s => s.run()));
    }
  };
}

function makeGdriveEnv(initialCanvas = []) {
  return {
    STATE_KV: createMemoryKv(),
    DB: createSqliteD1(),
    GDRIVE_FETCH_OVERRIDE: {
      videos: [],
      canvas: initialCanvas,
      benchmarks: [],
      conversations: [],
      bgm: []
    }
  };
}

function apiReq(urlPath, method = 'GET', body = null) {
  const headers = { 'x-workspace-id': WORKSPACE_ID };
  if (body !== null) headers['content-type'] = 'application/json';
  return new Request(`${BASE}${urlPath}`, {
    method,
    headers,
    ...(body !== null ? { body: JSON.stringify(body) } : {})
  });
}

function canonicalSort(value) {
  if (Array.isArray(value)) return value.map(canonicalSort);
  if (value && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value).sort()) {
      const v = value[k];
      if (v !== undefined) out[k] = canonicalSort(v);
    }
    return out;
  }
  return value;
}

function sha256Hex(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(canonicalSort(obj))).digest('hex');
}

test('Built worker serves website-hosted consensus Skill & markdown docs', async () => {
  const { default: worker } = await import(`../build/online-worker.mjs?cluster=${Date.now()}`);
  const env = makeGdriveEnv();

  const skillRes = await worker.fetch(new Request(`${BASE}/skills/three-mac-cluster/SKILL.md`), env);
  assert.equal(skillRes.status, 200);
  assert.match(skillRes.headers.get('content-type') || '', /text\/markdown/);
  const skillText = await skillRes.text();
  assert.match(skillText, /suishouji-three-mac-cluster/);
  assert.match(skillText, /视频分身 1 号/);
  assert.match(skillText, /视频分身 2 号/);
  assert.match(skillText, /视频分身 3 号/);
  assert.match(skillText, /hiCreator.*广告.*功能点|广告转化点.*功能点/);

  const docRes = await worker.fetch(new Request(`${BASE}/docs/three-mac-consensus.md`), env);
  assert.equal(docRes.status, 200);
  assert.equal(await docRes.text(), skillText);
});

for (const mode of ['gdrive', 'd1']) {
  test(`[${mode}] 3-Mac atomic claim, alias defaults, conv ownership, SHA verification, lease epoch & paid-step protection`, async () => {
    const { default: worker } = await import(`../build/online-worker.mjs?cluster_${mode}=${Date.now()}`);
    const env = mode === 'gdrive' ? makeGdriveEnv([]) : { DB: createSqliteD1() };

    // 1. Create a graphic task + a pinned video task
    const graphicPayload = {
      id: 'proj-graphic-001',
      taskType: 'graphic',
      title: '小红书｜AI 效率工具合集复刻',
      queueStatus: 'processing',
      currentStep: 'deconstruct',
      sourceUrl: 'https://www.xiaohongshu.com/explore/abc123?keep=1',
      sourceCoverUrl: 'https://cdn.example.com/cover-xhs.jpg',
      sourcePlatform: 'xiaohongshu',
      sourceAuthor: '对标作者A',
      graphicMeta: {
        sourceNoteId: 'xhs-note-abc123',
        variantCount: 3,
        targetTopic: 'AI 效率工具合集',
        notes: '完整保留第1张到第3张原图并改写评论区引导 hiCreator',
        sourceImages: ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg']
      },
      artifactManifest: {
        steps: {
          deconstruct: {
            completedAt: '2026-12-09T10:00:00Z',
            runnerId: 'macdeMacBook-Pro.local',
            leaseEpoch: 1,
            verified: true,
            files: [{ name: 'out-1.png', role: 'source', cloudUrl: 'https://cdn.example.com/out-1.png' }]
          }
        }
      },
      nodes: [],
      edges: []
    };
    const rCreate1 = await worker.fetch(apiReq('/api/canvas/projects', 'POST', graphicPayload), env);
    assert.equal(rCreate1.status, 200);
    const dCreate1 = await rCreate1.json();
    assert.ok(dCreate1.project?.envelopeSha256);
    assert.equal(dCreate1.project.taskType, 'graphic');
    assert.equal(dCreate1.project.graphicMeta.notes, graphicPayload.graphicMeta.notes);
    assert.equal(dCreate1.project.graphicMeta.sourceImages.length, 2);

    const videoPayload = {
      id: 'proj-video-002',
      taskType: 'video',
      title: '视频｜指定 1 号独占测试',
      queueStatus: 'processing',
      currentStep: 'deconstruct',
      dispatchMode: 'pinned',
      targetRunnerId: 'linzhihaodeMacBook-Air.local',
      sourceUrl: 'https://www.douyin.com/video/999888',
      nodes: [],
      edges: []
    };
    const rCreate2 = await worker.fetch(apiReq('/api/canvas/projects', 'POST', videoPayload), env);
    assert.equal(rCreate2.status, 200);

    // 2. 视频分身 2 号 (MBP) claims -> CANNOT steal 1号's pinned video task, gets graphic task instead!
    const claim2 = await worker.fetch(apiReq('/api/runner/claim', 'POST', {
      runnerId: 'macdeMacBook-Pro.local',
      hostname: 'macdeMacBook-Pro.local',
      acceptedTypes: ['video', 'graphic'],
      maxConcurrency: 2,
      claimedConvId: 'conv-mbp-2222',
      claimedConvTitle: '视频生产 2 号对话'
    }), env);
    assert.equal(claim2.status, 200);
    const dClaim2 = await claim2.json();
    assert.equal(dClaim2.claimed.length, 1);
    const claimedGraphic = dClaim2.claimed[0];
    assert.equal(claimedGraphic.id, 'proj-graphic-001');
    assert.equal(claimedGraphic.claimedBy, 'macdeMacBook-Pro.local');
    assert.equal(claimedGraphic.claimedAlias, '视频分身 2 号 · 公司 MBP');
    assert.equal(claimedGraphic.claimedConvId, 'conv-mbp-2222');
    assert.equal(claimedGraphic.claimedConvTitle, '视频生产 2 号对话');
    assert.equal(claimedGraphic.leaseEpoch, 1);
    assert.equal(sha256Hex(dClaim2.dispatchEnvelopes['proj-graphic-001']), claimedGraphic.envelopeSha256);

    // 3. 视频分身 3 号 claims concurrently -> graphic is already taken, 1号 pinned video is reserved -> gets []
    const claim3 = await worker.fetch(apiReq('/api/runner/claim', 'POST', {
      runnerId: 'mac-home-2.local',
      hostname: 'mac-home-2.local',
      acceptedTypes: ['video', 'graphic'],
      maxConcurrency: 2
    }), env);
    assert.equal(claim3.status, 200);
    const dClaim3 = await claim3.json();
    assert.equal(dClaim3.claimed.length, 0);

    // 4. 视频分身 1 号 (old runner without leaseEpoch / acceptedTypes) sends heartbeat + claims pinned video task
    await worker.fetch(apiReq('/api/runner/heartbeat', 'POST', {
      runnerId: 'linzhihaodeMacBook-Air.local',
      hostname: 'linzhihaodeMacBook-Air.local',
      capabilities: ['video-factory', 'remotion', 'ffmpeg']
    }), env);
    const claim1 = await worker.fetch(apiReq('/api/runner/claim', 'POST', {
      runnerId: 'linzhihaodeMacBook-Air.local',
      hostname: 'linzhihaodeMacBook-Air.local',
      capabilities: ['video-factory', 'remotion', 'ffmpeg']
    }), env);
    assert.equal(claim1.status, 200);
    const dClaim1 = await claim1.json();
    assert.equal(dClaim1.claimed.length, 1);
    assert.equal(dClaim1.claimed[0].id, 'proj-video-002');
    assert.equal(dClaim1.claimed[0].claimedAlias, '视频分身 1 号 · 家里 Air');

    // 5. Runner config toggle: pause 视频分身 3 号 -> heartbeat syncs serverConfig & claim returns paused=true
    const cfgRes = await worker.fetch(apiReq('/api/runner/config', 'POST', {
      runnerId: 'mac-home-2.local',
      displayName: '视频分身 3 号 · Ruby 电脑',
      paused: true,
      maxConcurrency: 3,
      acceptedTypes: ['graphic']
    }), env);
    assert.equal(cfgRes.status, 200);

    const hb3 = await worker.fetch(apiReq('/api/runner/heartbeat', 'POST', {
      runnerId: 'mac-home-2.local',
      hostname: 'mac-home-2.local',
      acceptedTypes: ['video', 'graphic']
    }), env);
    assert.equal(hb3.status, 200);
    const dHb3 = await hb3.json();
    assert.equal(dHb3.serverConfig.paused, true);
    assert.equal(dHb3.serverConfig.maxConcurrency, 3);
    assert.deepEqual(dHb3.serverConfig.acceptedTypes, ['graphic']);

    const claim3Paused = await worker.fetch(apiReq('/api/runner/claim', 'POST', {
      runnerId: 'mac-home-2.local',
      acceptedTypes: ['video', 'graphic']
    }), env);
    const dClaim3Paused = await claim3Paused.json();
    assert.equal(dClaim3Paused.reason, 'paused');
    assert.equal(dClaim3Paused.claimed.length, 0);

    // 6. Paid step protection on takeover: report proj-graphic-001 -> 'image' (paid step), preserve artifactManifest
    const advRes = await worker.fetch(apiReq('/api/runner/report', 'POST', {
      id: 'proj-graphic-001',
      runnerId: 'macdeMacBook-Pro.local',
      leaseEpoch: 1,
      expectedEnvelopeSha256: claimedGraphic.envelopeSha256,
      currentStep: 'image',
      stage: 'image',
      queueStatus: 'processing',
      claimedConvId: 'conv-mbp-2222',
      claimedConvTitle: '视频生产 2 号对话'
    }), env);
    assert.equal(advRes.status, 200);
    const dAdv = await advRes.json();
    assert.equal(dAdv.project.currentStep, 'image');
    assert.equal(dAdv.project.artifactManifest.steps.deconstruct.files[0].name, 'out-1.png');

    // Stale envelope SHA-256 is rejected with 409 ENVELOPE_CHANGED
    const staleShaRes = await worker.fetch(apiReq('/api/runner/report', 'POST', {
      id: 'proj-graphic-001',
      runnerId: 'macdeMacBook-Pro.local',
      leaseEpoch: 1,
      currentStep: 'excel',
      expectedEnvelopeSha256: 'deadbeef0000'
    }), env);
    assert.equal(staleShaRes.status, 409);
    assert.equal((await staleShaRes.json()).error, 'ENVELOPE_CHANGED');

    // Takeover during paid 'image' step without forcePaid -> 409 PAID_STEP_ACTIVE
    const takeoverBlocked = await worker.fetch(apiReq('/api/runner/takeover', 'POST', {
      id: 'proj-graphic-001',
      targetRunnerId: 'linzhihaodeMacBook-Air.local'
    }), env);
    assert.equal(takeoverBlocked.status, 409);
    assert.equal((await takeoverBlocked.json()).error, 'PAID_STEP_ACTIVE');

    // Takeover with forcePaid=true succeeds and bumps leaseEpoch -> old runner gets 409 LEASE_LOST
    const takeoverOk = await worker.fetch(apiReq('/api/runner/takeover', 'POST', {
      id: 'proj-graphic-001',
      targetRunnerId: 'linzhihaodeMacBook-Air.local',
      forcePaid: true
    }), env);
    assert.equal(takeoverOk.status, 200);
    const dTakeover = await takeoverOk.json();
    assert.equal(dTakeover.project.leaseEpoch, 2);
    assert.equal(dTakeover.project.targetRunnerId, 'linzhihaodeMacBook-Air.local');
    assert.equal(dTakeover.project.claimedBy, '');

    // Old runner (MBP with stale leaseEpoch=1) reports -> 409 LEASE_LOST
    const staleLeaseWrite = await worker.fetch(apiReq('/api/runner/report', 'POST', {
      id: 'proj-graphic-001',
      runnerId: 'macdeMacBook-Pro.local',
      leaseEpoch: 1,
      currentStep: 'done'
    }), env);
    assert.equal(staleLeaseWrite.status, 409);
    assert.equal((await staleLeaseWrite.json()).error, 'LEASE_LOST');

    // Old runner sends heartbeat with activeIds -> receives revokedIds containing proj-graphic-001
    const hbOld = await worker.fetch(apiReq('/api/runner/heartbeat', 'POST', {
      runnerId: 'macdeMacBook-Pro.local',
      activeIds: ['proj-graphic-001']
    }), env);
    assert.equal(hbOld.status, 200);
    const dHbOld = await hbOld.json();
    assert.ok(dHbOld.revokedIds.includes('proj-graphic-001'));

    // Release lease back to public pool
    const relRes = await worker.fetch(apiReq('/api/runner/release', 'POST', { id: 'proj-graphic-001' }), env);
    assert.equal(relRes.status, 200);
    const dRel = await relRes.json();
    assert.equal(dRel.project.dispatchMode, 'auto');
    assert.equal(dRel.project.leaseEpoch, 3);

    // Dispatch trace endpoint returns integrity & event log
    const traceRes = await worker.fetch(apiReq('/api/canvas/projects/proj-graphic-001/dispatch'), env);
    assert.equal(traceRes.status, 200);
    const dTrace = await traceRes.json();
    assert.ok(dTrace.events.some(e => e.eventType === 'CLAIMED'));
    assert.ok(dTrace.events.some(e => e.eventType === 'TAKEN_OVER'));
    assert.ok(dTrace.events.some(e => e.eventType === 'RELEASED'));
    assert.equal(dTrace.envelopeSha256, dTrace.project?.envelopeSha256 || dRel.project.envelopeSha256);
    assert.equal(sha256Hex(dTrace.envelope), dTrace.envelopeSha256);

    // Runner status reports all 3 nodes cleanly
    const statusRes = await worker.fetch(apiReq('/api/runner/status'), env);
    assert.equal(statusRes.status, 200);
    const dStatus = await statusRes.json();
    assert.ok(dStatus.runners.length >= 3);
    assert.equal(dStatus.consensusSkillUrl, '/skills/three-mac-cluster/SKILL.md');
  });
}

test('ProcessingUtils supports graphic 6-step pipeline, cluster capacity and lossless fingerprint check', async () => {
  await import('../suishouji-preview/ip/processing-utils.js');
  const U = globalThis.ProcessingUtils;
  assert.equal(U.GRAPHIC_STEPS.length, 6);
  assert.equal(U.deriveTaskType({ taskType: 'graphic' }), 'graphic');
  assert.equal(U.deriveTaskType({ title: '普通AI视频' }), 'video');
  assert.equal(U.stepProgressPercent('image', 'graphic'), 65);
  assert.equal(U.nextStepOf('copy', 'graphic').key, 'image');

  const cap = U.summarizeClusterCapacity(
    [
      { online: true, paused: false, maxConcurrency: 2 },
      { online: true, paused: false, maxConcurrency: 2 },
      { online: false, paused: false, maxConcurrency: 2 }
    ],
    [{ queueStatus: 'processing', currentStep: 'script' }],
    3
  );
  assert.equal(cap.onlineCount, 2);
  assert.equal(cap.maxConcurrency, 4);
  assert.equal(cap.activeConcurrency, 1);

  const check = U.evaluateDispatchIntegrity({
    title: '测试图文任务',
    taskType: 'graphic',
    sourceUrl: 'https://www.xiaohongshu.com/explore/123',
    envelopeSha256: '1234567890abcdef1234',
    dispatchEnvelope: {
      envelopeVersion: 1,
      stepManifest: [{ key: 'deconstruct' }, { key: 'copy' }]
    }
  });
  assert.equal(check.hasSha, true);
  assert.equal(check.ok, true);
  assert.equal(check.shortSha, '12345678');
});

for (const mode of ['gdrive', 'd1']) {
  test(`[${mode}] feishuOrigin persists across create, claim envelope, and single-gateway report ack`, async () => {
    const { default: worker } = await import(`../build/online-worker.mjs?feishu_${mode}=${Date.now()}`);
    const env = mode === 'gdrive' ? makeGdriveEnv([]) : { DB: createSqliteD1() };

    const createRes = await worker.fetch(apiReq('/api/canvas/projects', 'POST', {
      id: 'proj-feishu-001',
      taskType: 'video',
      title: '飞书单口派单测试视频',
      queueStatus: 'processing',
      currentStep: 'deconstruct',
      feishuOrigin: {
        chatId: 'oc_1b6969995615888e1d5d965c45af4774',
        threadId: 'omt_test_123',
        messageId: 'om_test_msg_1',
        rootMessageId: 'om_test_root_1',
        sender: 'xisha',
        singleReplyGateway: 'home-air'
      },
      nodes: [],
      edges: []
    }), env);
    assert.equal(createRes.status, 200);
    const dCreate = await createRes.json();
    assert.equal(dCreate.project.feishuOrigin.threadId, 'omt_test_123');
    assert.equal(dCreate.project.feishuOrigin.singleReplyGateway, 'home-air');

    const claim3 = await worker.fetch(apiReq('/api/runner/claim', 'POST', {
      runnerId: 'mac-home-2.local',
      hostname: 'mac-home-2.local',
      acceptedTypes: ['video', 'graphic'],
      maxConcurrency: 2
    }), env);
    assert.equal(claim3.status, 200);
    const dClaim3 = await claim3.json();
    assert.equal(dClaim3.claimed.length, 1);
    assert.equal(dClaim3.dispatchEnvelopes['proj-feishu-001'].feishuOrigin.threadId, 'omt_test_123');
    assert.equal(sha256Hex(dClaim3.dispatchEnvelopes['proj-feishu-001']), dClaim3.claimed[0].envelopeSha256);

    const completeRes = await worker.fetch(apiReq('/api/runner/report', 'POST', {
      id: 'proj-feishu-001',
      runnerId: 'mac-home-2.local',
      leaseEpoch: 1,
      queueStatus: 'completed',
      currentStep: 'done'
    }), env);
    assert.equal(completeRes.status, 200);
    assert.equal((await completeRes.json()).project.feishuOrigin.threadId, 'omt_test_123');

    // 1号机统一回复后回写 notifiedAt（无需抢租约）
    const ackRes = await worker.fetch(apiReq('/api/runner/report', 'POST', {
      id: 'proj-feishu-001',
      feishuOrigin: {
        notifiedAt: '2026-12-09T21:45:00+08:00',
        replyMessageId: 'om_reply_999'
      }
    }), env);
    assert.equal(ackRes.status, 200);
    const dAck = await ackRes.json();
    assert.equal(dAck.project.feishuOrigin.threadId, 'omt_test_123');
    assert.equal(dAck.project.feishuOrigin.notifiedAt, '2026-12-09T21:45:00+08:00');
    assert.equal(dAck.project.feishuOrigin.replyMessageId, 'om_reply_999');
  });
}

test('mac-runner supports RUNNER_SLOT=3 identity and agentapi execution prompt with Feishu single-reply guard', async () => {
  const { detectRunnerIdentity, buildAgentExecPrompt } = await import('../scripts/mac-runner/mac-runner.mjs');
  const slot3 = detectRunnerIdentity('random-mac.local', { RUNNER_SLOT: '3' });
  assert.equal(slot3.runnerId, 'mac-home-2.local');
  assert.equal(slot3.runnerAlias, '视频分身 3 号 · Ruby 电脑');
  assert.equal(slot3.homePublish, false);

  const prompt = buildAgentExecPrompt(
    { runnerId: 'mac-home-2.local', runnerAlias: '视频分身 3 号 · Ruby 电脑', apiBase: 'https://work.suishouji.wang', skillDest: '/tmp/SKILL.md' },
    { id: 'proj-feishu-001', title: '测试单口视频', currentStep: 'deconstruct', feishuOrigin: { threadId: 'omt_123' } },
    '/tmp/work/inbox/proj-feishu-001',
    { leaseEpoch: 2, expectedSha256: 'abc123' }
  );
  assert.match(prompt, /严禁在本对话直接往飞书群发消息/);
  assert.match(prompt, /\/api\/runner\/report/);
  assert.match(prompt, /\.done/);
  assert.match(prompt, /hiCreator.*广告点与功能点/);
});

test('mac-runner syncs LS env snapshot, excludes failed/stale slots, and clears markers on new leaseEpoch', async () => {
  const os = await import('node:os');
  const {
    syncLsEnvSnapshot,
    resolveAntigravityEnv,
    getActiveTaskIds,
    writeLosslessTaskPackage
  } = await import('../scripts/mac-runner/mac-runner.mjs');

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-zombie-test-'));
  try {
    const lsEnvFile = path.join(tmpRoot, 'cfg', 'ls-env.json');
    const syncRes = syncLsEnvSnapshot(lsEnvFile, {
      ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:59999',
      ANTIGRAVITY_CSRF_TOKEN: 'csrf-test-token',
      ANTIGRAVITY_PROJECT_ID: 'proj-test-id'
    });
    assert.equal(syncRes.ok, true);
    assert.equal(syncRes.synced, true);
    const resolvedFromFile = resolveAntigravityEnv({}, lsEnvFile);
    assert.equal(resolvedFromFile.address, '127.0.0.1:59999');
    assert.equal(resolvedFromFile.csrfToken, 'csrf-test-token');
    assert.equal(resolvedFromFile.projectId, 'proj-test-id');
    assert.equal(resolvedFromFile.source, 'file');

    const cfg = {
      workdir: path.join(tmpRoot, 'work'),
      runnerId: 'linzhihaodeMacBook-Air.local',
      runnerAlias: '视频分身 1 号 · 家里 Air',
      rcloneRemote: ''
    };
    fs.mkdirSync(path.join(cfg.workdir, 'inbox'), { recursive: true });
    const task = {
      id: 'proj-zombie-local-1',
      title: '测试僵尸标记清理',
      taskType: 'video',
      currentStep: 'deconstruct',
      leaseEpoch: 1
    };
    const w1 = writeLosslessTaskPackage(cfg, { task, dispatchEnvelope: task, leaseEpoch: 1 });
    assert.equal(w1.shaOk, true);
    assert.deepEqual(getActiveTaskIds(cfg.workdir), ['proj-zombie-local-1']);

    fs.writeFileSync(path.join(w1.taskDir, '.launch-failed'), '{"reason":"launch_failed"}\n', 'utf8');
    assert.deepEqual(getActiveTaskIds(cfg.workdir), []);

    // Re-claiming with higher leaseEpoch clears stale .launch-failed marker
    const taskEpoch2 = { ...task, leaseEpoch: 2 };
    const w2 = writeLosslessTaskPackage(cfg, { task: taskEpoch2, dispatchEnvelope: taskEpoch2, leaseEpoch: 2 });
    assert.equal(w2.shaOk, true);
    assert.equal(fs.existsSync(path.join(w2.taskDir, '.launch-failed')), false);
    assert.deepEqual(getActiveTaskIds(cfg.workdir), ['proj-zombie-local-1']);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

for (const mode of ['gdrive', 'd1']) {
  test(`[${mode}] /release keepTarget=true preserves pinned target and /heartbeat auto-evicts >15m orphan zombie claim`, async () => {
    const { default: worker } = await import(`../build/online-worker.mjs?zombie_${mode}=${Date.now()}`);
    const staleClaimedAt = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    const initialPinned = {
      id: 'proj-zombie-001',
      title: '僵尸占槽测试视频',
      taskType: 'video',
      dispatchMode: 'pinned',
      targetRunnerId: 'macdeMacBook-Pro.local',
      queueStatus: 'processing',
      stage: 'deconstruct',
      currentStep: 'deconstruct',
      claimedBy: 'macdeMacBook-Pro.local',
      claimedAlias: '视频分身 2 号 · 公司 MBP',
      claimedConvId: '',
      claimedAt: staleClaimedAt,
      leaseExpiresAt: new Date(Date.now() + 120 * 1000).toISOString(),
      leaseEpoch: 2,
      runnerState: 'claimed',
      claimedStep: 'deconstruct',
      nodes: [],
      edges: []
    };

    const env = mode === 'gdrive'
      ? { ...makeGdriveEnv([]), GDRIVE_FETCH_OVERRIDE: { ...makeGdriveEnv([]).GDRIVE_FETCH_OVERRIDE, canvas: { projects: [initialPinned] } } }
      : { DB: createSqliteD1() };
    if (mode === 'd1') {
      await env.DB.prepare(
        'INSERT INTO canvas_projects(id,title,work_date,group_name,stage,status,payload_json) VALUES(?,?,?,?,?,?,?)'
      ).bind(
        initialPinned.id,
        initialPinned.title,
        '2026-12-10',
        '视频画布',
        'deconstruct',
        '进行中',
        JSON.stringify(initialPinned)
      ).run();
    }

    // 1. Heartbeat detects >15m orphan claim (no claimedConvId) -> returns revokedIds and releases lease preserving targetRunnerId
    const hbRes = await worker.fetch(apiReq('/api/runner/heartbeat', 'POST', {
      runnerId: 'macdeMacBook-Pro.local',
      hostname: 'macdeMacBook-Pro.local',
      activeIds: ['proj-zombie-001']
    }), env);
    assert.equal(hbRes.status, 200);
    const dHb = await hbRes.json();
    assert.ok(dHb.revokedIds.includes('proj-zombie-001'));

    const listRes1 = await worker.fetch(apiReq('/api/canvas/projects'), env);
    const projAfterHb = (await listRes1.json()).projects.find(p => p.id === 'proj-zombie-001');
    assert.equal(projAfterHb.claimedBy, '');
    assert.equal(projAfterHb.runnerState, 'stale_released');
    assert.equal(projAfterHb.dispatchMode, 'pinned');
    assert.equal(projAfterHb.targetRunnerId, 'macdeMacBook-Pro.local');
    assert.equal(projAfterHb.leaseEpoch, 3);

    // 2. Re-claim by MBP, then explicit /release with keepTarget=true preserves pinned targetRunnerId
    const claimRes = await worker.fetch(apiReq('/api/runner/claim', 'POST', {
      runnerId: 'macdeMacBook-Pro.local',
      hostname: 'macdeMacBook-Pro.local',
      acceptedTypes: ['video', 'graphic']
    }), env);
    assert.equal(claimRes.status, 200);
    const dClaim = await claimRes.json();
    assert.equal(dClaim.claimed.length, 1);
    assert.ok(dClaim.claimed[0].claimedAt);

    const relKeepRes = await worker.fetch(apiReq('/api/runner/release', 'POST', {
      id: 'proj-zombie-001',
      keepTarget: true,
      reason: 'cleanup_agentapi_zombie'
    }), env);
    assert.equal(relKeepRes.status, 200);
    const dRelKeep = await relKeepRes.json();
    assert.equal(dRelKeep.project.dispatchMode, 'pinned');
    assert.equal(dRelKeep.project.targetRunnerId, 'macdeMacBook-Pro.local');
    assert.equal(dRelKeep.project.claimedBy, '');
    assert.equal(dRelKeep.project.claimedAt, '');
    assert.equal(dRelKeep.project.runnerState, 'handoff_ready');
    assert.match(dRelKeep.project.lastLog, /cleanup_agentapi_zombie/);
  });
}

test('built worker serves /runner/* zero-clone bootstrap assets, /runner/slot3.md, and updated /connect AI prompt UI', async () => {
  const { default: builtWorker } = await import('../build/online-worker.mjs');

  const installRes = await builtWorker.fetch(new Request(`${BASE}/runner/install.sh`), {});
  assert.equal(installRes.status, 200);
  const installText = await installRes.text();
  assert.ok(installText.includes('RUNNER_SLOT'));
  assert.ok(installText.includes('/runner/mac-runner.mjs'));

  const runnerRes = await builtWorker.fetch(new Request(`${BASE}/runner/mac-runner.mjs`), {});
  assert.equal(runnerRes.status, 200);
  const runnerText = await runnerRes.text();
  assert.ok(runnerText.includes('detectRunnerIdentity'));

  const plistRes = await builtWorker.fetch(new Request(`${BASE}/runner/com.suishouji.mac-runner.plist.template`), {});
  assert.equal(plistRes.status, 200);
  const plistText = await plistRes.text();
  assert.ok(plistText.includes('com.suishouji.mac-runner'));

  const slot3DocRes = await builtWorker.fetch(new Request(`${BASE}/runner/slot3.md`), {});
  assert.equal(slot3DocRes.status, 200);
  const slot3DocText = await slot3DocRes.text();
  assert.ok(slot3DocText.includes('视频分身 3 号'));

  const connectRes = await builtWorker.fetch(new Request(`${BASE}/connect`), {});
  assert.equal(connectRes.status, 200);
  const connectHtml = await connectRes.text();
  assert.ok(connectHtml.includes('复制给 AI'));
  assert.ok(connectHtml.includes('/runner/install.sh'));
});

test('processing-center.js includes zero-clone RUNNER_SLOT=3 command and Copy-to-AI prompt hooks', async () => {
  const pcCode = fs.readFileSync(path.resolve('suishouji-preview/ip/processing-center.js'), 'utf8');
  assert.ok(pcCode.includes('MAC_RUNNER_SLOT3_AI_PROMPT'));
  assert.ok(pcCode.includes('curl -fsSL https://work.suishouji.wang/runner/install.sh | RUNNER_SLOT=3 bash'));
  assert.ok(pcCode.includes('data-pc-copy-slot3-ai'));
});

test('stale STATE_KV snapshot cannot roll back D1 leaseEpoch during heartbeat and report succeeds with current epoch', async () => {
  const { default: worker } = await import(`../build/online-worker.mjs?stale_kv=${Date.now()}`);
  const env = makeGdriveEnv([
    {
      id: 'proj-stale-kv-1',
      title: '租约防回滚测试',
      taskType: 'video',
      queueStatus: 'processing',
      currentStep: 'deconstruct',
      leaseEpoch: 5,
      nodes: [],
      edges: []
    }
  ]);

  // Seed stale STATE_KV snapshot at epoch 6 while D1 advances to epoch 8
  await env.STATE_KV.put('v2db:canvas_overlay', JSON.stringify({
    upserts: {
      'proj-stale-kv-1': {
        id: 'proj-stale-kv-1',
        title: '租约防回滚测试',
        taskType: 'video',
        queueStatus: 'processing',
        currentStep: 'deconstruct',
        claimedBy: 'linzhihaodeMacBook-Air.local',
        leaseEpoch: 6,
        leaseExpiresAt: '2026-12-10T03:11:00.000Z',
        runnerState: 'claimed',
        nodes: [],
        edges: []
      }
    },
    deletes: []
  }));

  // Claim -> epoch 7, release -> epoch 8 (via release), wait no: release gives epoch 7, second claim gives epoch 8
  await worker.fetch(apiReq('/api/runner/release', 'POST', {
    id: 'proj-stale-kv-1',
    keepTarget: true
  }), env); // epoch 7
  const claim8 = await worker.fetch(apiReq('/api/runner/claim', 'POST', {
    runnerId: 'linzhihaodeMacBook-Air.local',
    acceptedTypes: ['video', 'graphic']
  }), env); // epoch 8
  const dClaim8 = await claim8.json();
  assert.equal(dClaim8.claimed.length, 1);
  assert.equal(dClaim8.claimed[0].leaseEpoch, 8);

  // Heartbeat triggers renewal and reads D1-first, so epoch MUST remain 8 (never rolled back to stale KV epoch 6)
  const hb = await worker.fetch(apiReq('/api/runner/heartbeat', 'POST', {
    runnerId: 'linzhihaodeMacBook-Air.local',
    activeIds: ['proj-stale-kv-1']
  }), env);
  assert.equal(hb.status, 200);

  // Report with epoch 8 MUST succeed (200, not 409 LEASE_LOST)
  const rep = await worker.fetch(apiReq('/api/runner/report', 'POST', {
    id: 'proj-stale-kv-1',
    runnerId: 'linzhihaodeMacBook-Air.local',
    leaseEpoch: 8,
    runnerState: 'executing',
    claimedConvId: 'conv-16f83344',
    lastLog: 'epoch 8 执行正常'
  }), env);
  assert.equal(rep.status, 200);
  const dRep = await rep.json();
  assert.equal(dRep.project.leaseEpoch, 8);
});

for (const mode of ['gdrive', 'd1']) {
  test(`[${mode}] /api/runner/board-claim and boardOverride /report lock tasks for human operators and enforce paid-step & epoch checks`, async () => {
    const { default: worker } = await import(`../build/online-worker.mjs?board_${mode}=${Date.now()}`);
    const env = mode === 'gdrive' ? makeGdriveEnv([]) : { DB: createSqliteD1() };

    const cRes = await worker.fetch(apiReq('/api/canvas/projects', 'POST', {
      id: 'proj-board-001',
      taskType: 'video',
      title: '看板直领测试任务',
      queueStatus: 'processing',
      currentStep: 'deconstruct',
      nodes: [],
      edges: []
    }), env);
    assert.equal(cRes.status, 200);

    // 1. Human board claim succeeds and pins task so Mac runners cannot steal it
    const bcRes = await worker.fetch(apiReq('/api/runner/board-claim', 'POST', {
      id: 'proj-board-001',
      operatorName: 'xisha'
    }), env);
    assert.equal(bcRes.status, 200);
    const dBc = await bcRes.json();
    assert.equal(dBc.project.claimedBy, 'human:xisha');
    assert.equal(dBc.project.claimedAlias, '人工 · xisha');
    assert.equal(dBc.project.dispatchMode, 'pinned');
    assert.equal(dBc.project.targetRunnerId, 'human:xisha');
    assert.equal(dBc.project.leaseEpoch, 1);

    const macClaim = await worker.fetch(apiReq('/api/runner/claim', 'POST', {
      runnerId: 'macdeMacBook-Pro.local',
      acceptedTypes: ['video', 'graphic']
    }), env);
    assert.equal((await macClaim.json()).claimed.length, 0);

    // 2. Stale epoch rejected even with boardOverride=true
    const staleRep = await worker.fetch(apiReq('/api/runner/report', 'POST', {
      id: 'proj-board-001',
      runnerId: 'human:ruby',
      leaseEpoch: 0,
      boardOverride: true,
      lastLog: '旧epoch不应成功'
    }), env);
    assert.equal(staleRep.status, 409);
    assert.equal((await staleRep.json()).code, 'LEASE_LOST');

    // 3. Valid epoch with boardOverride=true hands off Stage1 -> Stage2 and marks scriptApproved=true
    const handoffRep = await worker.fetch(apiReq('/api/runner/report', 'POST', {
      id: 'proj-board-001',
      runnerId: 'human:ruby',
      leaseEpoch: 1,
      boardOverride: true,
      stage: 'image',
      currentStep: 'image',
      queueStatus: 'processing',
      runnerState: 'handoff_ready',
      dispatchMode: 'auto',
      targetRunnerId: '',
      claimedBy: '',
      leaseExpiresAt: '',
      gates: { scriptApproved: true },
      lastLog: '[看板回传 · ruby] Stage1 已定稿并交接 Stage2'
    }), env);
    assert.equal(handoffRep.status, 200);
    const dHandoff = await handoffRep.json();
    assert.equal(dHandoff.project.currentStep, 'image');
    assert.equal(dHandoff.project.gates.scriptApproved, true);
    assert.ok(dHandoff.project.directorApprovedAt);

    // 4. Paid-step protection: Mac runner claims image step -> board-claim by another operator returns 409 PAID_STEP_ACTIVE unless forcePaid=true
    const macImgClaim = await worker.fetch(apiReq('/api/runner/claim', 'POST', {
      runnerId: 'macdeMacBook-Pro.local',
      acceptedTypes: ['video', 'graphic']
    }), env);
    assert.equal((await macImgClaim.json()).claimed.length, 1);

    const blockedBc = await worker.fetch(apiReq('/api/runner/board-claim', 'POST', {
      id: 'proj-board-001',
      operatorName: 'xisha'
    }), env);
    assert.equal(blockedBc.status, 409);
    assert.equal((await blockedBc.json()).code, 'PAID_STEP_ACTIVE');

    const forcedBc = await worker.fetch(apiReq('/api/runner/board-claim', 'POST', {
      id: 'proj-board-001',
      operatorName: 'xisha',
      forcePaid: true
    }), env);
    assert.equal(forcedBc.status, 200);
    assert.equal((await forcedBc.json()).project.claimedBy, 'human:xisha');
  });
}

test('processing-center.js includes board direct claim/handback dialog hooks', async () => {
  const pcCode = fs.readFileSync(path.resolve('suishouji-preview/ip/processing-center.js'), 'utf8');
  assert.ok(pcCode.includes('data-pc-board-claim'));
  assert.ok(pcCode.includes('openBoardClaimHandbackDialog'));
  assert.ok(pcCode.includes('/api/runner/board-claim'));
  assert.ok(pcCode.includes('boardOverride'));
});

test('mac-runner acquireRunnerLock prevents duplicate live instances and reclaims stale dead-PID locks', async () => {
  const os = await import('node:os');
  const { acquireRunnerLock, releaseRunnerLock } = await import('../scripts/mac-runner/mac-runner.mjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-pid-lock-'));
  try {
    const first = acquireRunnerLock(tmpDir, process.pid);
    assert.equal(first.acquired, true);

    // Different PID while holder (process.pid) is alive -> blocked
    const second = acquireRunnerLock(tmpDir, process.pid + 12345);
    assert.equal(second.acquired, false);
    assert.equal(second.holderPid, process.pid);

    // Simulate stale lock with nonexistent dead PID -> reclaimed cleanly
    fs.writeFileSync(first.lockPath, JSON.stringify({ pid: 9999999, startedAt: '2020-01-01T00:00:00Z' }), 'utf8');
    const third = acquireRunnerLock(tmpDir, process.pid);
    assert.equal(third.acquired, true);

    assert.equal(releaseRunnerLock(third.lockPath, process.pid), true);
    assert.equal(fs.existsSync(third.lockPath), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('[gdrive] multi-runner /heartbeat persists per-runner independently without overwriting', async () => {
  const { default: worker } = await import(`../build/online-worker.mjs?hb_persist=${Date.now()}`);
  const env = makeGdriveEnv([]);

  const hb1Res = await worker.fetch(apiReq('/api/runner/heartbeat', 'POST', {
    runnerId: 'linzhihaodeMacBook-Air.local',
    hostname: 'linzhihaodeMacBook-Air.local',
    displayName: '视频分身 1 号 · 家里 Air',
    runnerVersion: '2026.12.10.02',
    activeIds: []
  }), env);
  assert.equal(hb1Res.status, 200);
  const hb1Data = await hb1Res.json();
  assert.equal(hb1Data.kvPersisted, true);

  const hb2Res = await worker.fetch(apiReq('/api/runner/heartbeat', 'POST', {
    runnerId: 'macdeMacBook-Pro.local',
    hostname: 'macdeMacBook-Pro.local',
    displayName: '视频分身 2 号 · 公司 MBP',
    runnerVersion: '2026.12.10.02',
    activeIds: []
  }), env);
  assert.equal(hb2Res.status, 200);
  const hb2Data = await hb2Res.json();
  assert.equal(hb2Data.kvPersisted, true);

  const hbRow = await env.DB.prepare('SELECT v_json FROM kv_overlay_store WHERE k=?').bind('v2db:runner_heartbeats').first();
  const persisted = hbRow ? JSON.parse(hbRow.v_json) : null;
  assert.ok(persisted['linzhihaodeMacBook-Air.local']);
  assert.ok(persisted['macdeMacBook-Pro.local']);
  assert.equal(persisted['macdeMacBook-Pro.local'].runnerVersion, '2026.12.10.02');

  const statusRes = await worker.fetch(new Request(`${BASE}/api/runner/status`), env);
  assert.equal(statusRes.status, 200);
  const statusData = await statusRes.json();
  assert.equal(statusData.onlineCount, 2);
});

test('POST /api/runner/tts enforces token auth, blocks deprecated voice, and proxies binary/json MiniMax TTS', async () => {
  const { default: worker } = await import(`../build/online-worker.mjs?tts_proxy=${Date.now()}`);
  const sampleMp3Hex = Buffer.from('ID3\x04\x00\x00\x00\x00\x00\x00test-mp3-audio').toString('hex');
  const seenCalls = [];
  const env = {
    ...makeGdriveEnv([]),
    RUNNER_TTS_TOKEN: 'secret-proxy-token-test-1234',
    MINIMAX_API_KEY: 'mm-test-secret-key',
    MINIMAX_BASE_URL: 'https://api.minimaxi.com/v1',
    TTS_FETCH: async (url, init) => {
      seenCalls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({
        base_resp: { status_code: 0, status_msg: 'success' },
        data: { audio: sampleMp3Hex },
        extra_info: { audio_length: 1234 }
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  };

  const noTokRes = await worker.fetch(apiReq('/api/runner/tts', 'POST', { text: '测试' }), env);
  assert.equal(noTokRes.status, 401);

  const badTokReq = new Request(`${BASE}/api/runner/tts`, {
    method: 'POST',
    headers: {
      'x-workspace-id': WORKSPACE_ID,
      'x-runner-tts-token': 'wrong-token',
      'content-type': 'application/json'
    },
    body: JSON.stringify({ text: '测试' })
  });
  const badTokRes = await worker.fetch(badTokReq, env);
  assert.equal(badTokRes.status, 401);

  const depVoiceReq = new Request(`${BASE}/api/runner/tts`, {
    method: 'POST',
    headers: {
      'x-workspace-id': WORKSPACE_ID,
      'x-runner-tts-token': 'secret-proxy-token-test-1234',
      'content-type': 'application/json'
    },
    body: JSON.stringify({ text: '测试', voiceId: 'xisha_ip_20261208' })
  });
  const depVoiceRes = await worker.fetch(depVoiceReq, env);
  assert.equal(depVoiceRes.status, 400);

  const binReq = new Request(`${BASE}/api/runner/tts`, {
    method: 'POST',
    headers: {
      'x-workspace-id': WORKSPACE_ID,
      'x-runner-tts-token': 'secret-proxy-token-test-1234',
      'content-type': 'application/json'
    },
    body: JSON.stringify({ text: 'Hi Creator 测试配音', language_boost: 'Chinese' })
  });
  const binRes = await worker.fetch(binReq, env);
  assert.equal(binRes.status, 200);
  assert.equal(binRes.headers.get('content-type'), 'audio/mpeg');
  assert.equal(binRes.headers.get('x-tts-voice-id'), 'male-qn-jingying-jingpin');
  const buf = Buffer.from(await binRes.arrayBuffer());
  assert.equal(buf.toString('hex'), sampleMp3Hex);

  const jsonReq = new Request(`${BASE}/api/runner/tts`, {
    method: 'POST',
    headers: {
      'x-workspace-id': WORKSPACE_ID,
      'authorization': 'Bearer secret-proxy-token-test-1234',
      'content-type': 'application/json'
    },
    body: JSON.stringify({ text: 'Hi Creator JSON测试', responseFormat: 'json' })
  });
  const jsonRes = await worker.fetch(jsonReq, env);
  assert.equal(jsonRes.status, 200);
  const jsonData = await jsonRes.json();
  assert.equal(jsonData.ok, true);
  assert.equal(jsonData.audioHex, sampleMp3Hex);
  assert.equal(seenCalls.length, 2);
  assert.equal(seenCalls[0].headers.Authorization, 'Bearer mm-test-secret-key');
  assert.equal(seenCalls[0].body.voice_setting.voice_id, 'male-qn-jingying-jingpin');
  assert.equal(seenCalls[0].body.voice_setting.speed, 1.14);

  // Also test subtitleEnable + subtitleFile forwarding
  const subEnv = {
    ...env,
    TTS_FETCH: async (url, init) => {
      seenCalls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({
        base_resp: { status_code: 0, status_msg: 'success' },
        data: { audio: sampleMp3Hex, subtitle_file: 'https://cdn.minimaxi.com/sub/test.json' },
        extra_info: { audio_length: 2345 }
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  };
  const subRes = await worker.fetch(new Request(`${BASE}/api/runner/tts`, {
    method: 'POST',
    headers: {
      'x-workspace-id': WORKSPACE_ID,
      'x-runner-tts-token': 'secret-proxy-token-test-1234',
      'content-type': 'application/json'
    },
    body: JSON.stringify({ text: '带字幕时间轴测试', subtitleEnable: true, responseFormat: 'json' })
  }), subEnv);
  assert.equal(subRes.status, 200);
  const subJson = await subRes.json();
  assert.equal(subJson.subtitleFile, 'https://cdn.minimaxi.com/sub/test.json');
  assert.equal(seenCalls[2].body.subtitle_enable, true);
});

test('heartbeat revokedDetails prevents completed/handoff tasks from writing .revoked and waiting_credentials skips claim loop', async () => {
  const os = await import('node:os');
  const { default: worker } = await import(`../build/online-worker.mjs?rev_detail=${Date.now()}`);
  const { markRevokedTasks, writeLosslessTaskPackage, getActiveTaskIds } = await import('../scripts/mac-runner/mac-runner.mjs');

  const baseEnv = makeGdriveEnv([]);
  const env = {
    ...baseEnv,
    GDRIVE_FETCH_OVERRIDE: {
      ...baseEnv.GDRIVE_FETCH_OVERRIDE,
      canvas: {
        projects: [
          {
            id: 'proj-done-race-1',
            title: '已完成误杀防护测试',
            taskType: 'video',
            queueStatus: 'completed',
            stage: 'done',
            currentStep: 'done',
            claimedBy: '',
            leaseEpoch: 4,
            nodes: [],
            edges: []
          },
          {
            id: 'proj-wait-cred-1',
            title: '缺凭据防重抢测试',
            taskType: 'video',
            queueStatus: 'processing',
            stage: 'voice',
            currentStep: 'voice',
            runnerState: 'waiting_credentials',
            claimedBy: '',
            leaseEpoch: 2,
            nodes: [],
            edges: []
          }
        ]
      }
    }
  };

  // 1. /claim MUST skip waiting_credentials project so Mac runner does not burn epochs
  const claimRes = await worker.fetch(apiReq('/api/runner/claim', 'POST', {
    runnerId: 'macdeMacBook-Pro.local',
    acceptedTypes: ['video', 'graphic']
  }), env);
  assert.equal(claimRes.status, 200);
  assert.equal((await claimRes.json()).claimed.length, 0);

  // 2. Heartbeat reports revokedDetails.reason = already_completed
  const hbRes = await worker.fetch(apiReq('/api/runner/heartbeat', 'POST', {
    runnerId: 'linzhihaodeMacBook-Air.local',
    activeIds: ['proj-done-race-1']
  }), env);
  assert.equal(hbRes.status, 200);
  const hbData = await hbRes.json();
  assert.ok(hbData.revokedIds.includes('proj-done-race-1'));
  assert.equal(hbData.revokedDetails['proj-done-race-1'].reason, 'already_completed');

  // 3. markRevokedTasks writes .done (NOT .revoked) when reason is already_completed
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-rev-detail-'));
  try {
    const cfg = { workdir: path.join(tmpRoot, 'work'), runnerId: 'linzhihaodeMacBook-Air.local', runnerAlias: '1号', rcloneRemote: '' };
    fs.mkdirSync(path.join(cfg.workdir, 'inbox'), { recursive: true });
    const t = { id: 'proj-done-race-1', title: '已完成测试', taskType: 'video', leaseEpoch: 4 };
    const w = writeLosslessTaskPackage(cfg, { task: t, dispatchEnvelope: t, leaseEpoch: 4 });
    assert.equal(w.shaOk, true);
    markRevokedTasks(cfg.workdir, hbData.revokedIds, 'server_revoked_on_heartbeat', hbData.revokedDetails);
    assert.equal(fs.existsSync(path.join(w.taskDir, '.done')), true);
    assert.equal(fs.existsSync(path.join(w.taskDir, '.revoked')), false);
    assert.deepEqual(getActiveTaskIds(cfg.workdir), []);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('POST /api/runner/drive/* enforces token auth, creates subpath, issues resumable upload URL, shares & registers preview video', async () => {
  const { default: worker } = await import(`../build/online-worker.mjs?drive_proxy=${Date.now()}`);
  const { compareWorkspaceVersions } = await import('../scripts/deploy-online.mjs');
  assert.equal(compareWorkspaceVersions('v2026.12.10.04', 'v2026.12.10.03'), 1);
  assert.equal(compareWorkspaceVersions('v2026.12.10.02', 'v2026.12.10.03'), -1);
  assert.equal(compareWorkspaceVersions('v2026.12.10.03', 'v2026.12.10.03'), 0);

  const driveCalls = [];
  const baseEnv = makeGdriveEnv([]);
  const unconfiguredEnv = { ...baseEnv, RUNNER_DRIVE_TOKEN: 'drive-tok-1234' };
  const unconfRes = await worker.fetch(new Request(`${BASE}/api/runner/drive/status`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'x-runner-drive-token': 'drive-tok-1234', 'content-type': 'application/json' },
    body: '{}'
  }), unconfiguredEnv);
  assert.equal(unconfRes.status, 503);
  const unconfData = await unconfRes.json();
  assert.equal(unconfData.configured, false);
  assert.ok(unconfData.missingEnv.includes('GDRIVE_OAUTH_REFRESH_TOKEN'));

  const env = {
    ...baseEnv,
    RUNNER_DRIVE_TOKEN: 'drive-tok-1234',
    GOOGLE_DRIVE_CLIENT_ID: 'client-id-test',
    GOOGLE_DRIVE_CLIENT_SECRET: 'client-secret-test',
    GOOGLE_DRIVE_REFRESH_TOKEN: 'refresh-tok-test',
    DRIVE_FETCH: async (url, init = {}) => {
      driveCalls.push({ url: String(url), method: init.method || 'GET', body: init.body || '' });
      if (String(url) === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'goog-access-tok', expires_in: 3600 }), { status: 200 });
      }
      if (String(url).startsWith('https://www.googleapis.com/drive/v3/files?q=') && String(init.method || 'GET') === 'GET') {
        if (String(url).includes('runtime-tasks')) {
          return new Response(JSON.stringify({ files: [] }), { status: 200 });
        }
        return new Response(JSON.stringify({
          files: [{ id: '1FakeVideoFileId123456', name: 'final.mp4', size: '2048000', mimeType: 'video/mp4', modifiedTime: '2026-12-10T04:00:00Z' }]
        }), { status: 200 });
      }
      if (String(url).startsWith('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true')) {
        const payload = JSON.parse(String(init.body || '{}'));
        return new Response(JSON.stringify({ id: `folder_${payload.name}_123456789`, name: payload.name }), { status: 200 });
      }
      if (String(url).startsWith('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable')) {
        return new Response('', {
          status: 200,
          headers: { Location: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=abc123' }
        });
      }
      if (String(url).includes('/permissions?')) {
        return new Response(JSON.stringify({ id: 'anyoneWithLink', role: 'reader', type: 'anyone' }), { status: 200 });
      }
      if (String(url).includes('/files/1FakeVideoFileId123456?')) {
        return new Response(JSON.stringify({ id: '1FakeVideoFileId123456', name: 'demo.mp4', size: '1048576', mimeType: 'video/mp4' }), { status: 200 });
      }
      if (String(url).includes('/files/1FakeCoverFileId123456?')) {
        return new Response(JSON.stringify({ id: '1FakeCoverFileId123456', name: 'demo-cover.png', size: '51200', mimeType: 'image/png' }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    }
  };

  const noTokRes = await worker.fetch(apiReq('/api/runner/drive/init-upload', 'POST', { fileName: 'a.mp4' }), env);
  assert.equal(noTokRes.status, 401);

  const initRes = await worker.fetch(new Request(`${BASE}/api/runner/drive/init-upload`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'x-runner-drive-token': 'drive-tok-1234', 'content-type': 'application/json' },
    body: JSON.stringify({ fileName: 'demo.mp4', mimeType: 'video/mp4', fileSizeBytes: 1048576, subpath: 'runtime-tasks/cp-test-1' })
  }), env);
  assert.equal(initRes.status, 200);
  const initData = await initRes.json();
  assert.equal(initData.ok, true);
  assert.ok(initData.uploadUrl.includes('upload_id=abc123'));
  assert.equal(initData.targetFolderId, 'folder_cp-test-1_123456789');

  const finRes = await worker.fetch(new Request(`${BASE}/api/runner/drive/finalize`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'authorization': 'Bearer drive-tok-1234', 'content-type': 'application/json' },
    body: JSON.stringify({
      videoFileId: '1FakeVideoFileId123456',
      coverFileId: '1FakeCoverFileId123456',
      shareAnyoneReader: true,
      registerVideo: {
        id: 'vid-proxy-test-01',
        title: '受鉴权代理直传成片测试',
        groupName: '成片',
        durationText: '00:15'
      }
    })
  }), env);
  assert.equal(finRes.status, 200);
  const finData = await finRes.json();
  assert.equal(finData.ok, true);
  assert.equal(finData.driveFileId, '1FakeVideoFileId123456');
  assert.equal(finData.coverDriveId, '1FakeCoverFileId123456');
  assert.equal(finData.streamUrl, '/api/media/gdrive-stream/1FakeVideoFileId123456');
  assert.equal(finData.fileSizeBytes, 1048576 + 51200);
  assert.equal(finData.video.id, 'vid-proxy-test-01');

  const listVideosRes = await worker.fetch(new Request(`${BASE}/api/media/videos`), env);
  assert.equal(listVideosRes.status, 200);
  const videosData = await listVideosRes.json();
  assert.ok(videosData.videos.some(v => v.id === 'vid-proxy-test-01' && v.videoUrl.includes('1FakeVideoFileId123456')));

  const listFolderRes = await worker.fetch(new Request(`${BASE}/api/runner/drive/list`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'x-runner-drive-token': 'drive-tok-1234', 'content-type': 'application/json' },
    body: JSON.stringify({ folderId: '1ltcdd4og1PctipggHrzv5RxlTThfjbzi' })
  }), env);
  assert.equal(listFolderRes.status, 200);
  const listFolderData = await listFolderRes.json();
  assert.equal(listFolderData.ok, true);
  assert.equal(listFolderData.files[0].id, '1FakeVideoFileId123456');
  assert.ok(driveCalls.some(c => c.url.includes('/permissions?')));
});

test('POST /api/runner/drive/init-upload & /finalize enforce auth via RUNNER_TTS_TOKEN fallback and GDRIVE_OAUTH_* secrets', async () => {
  const { default: worker } = await import(`../build/online-worker.mjs?drive_proxy_compat=${Date.now()}`);
  const baseEnv = {
    ...makeGdriveEnv([]),
    RUNNER_TTS_TOKEN: 'secret-proxy-token-test-1234'
  };
  const unconf = await worker.fetch(new Request(`${BASE}/api/runner/drive/init-upload`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'x-runner-token': 'secret-proxy-token-test-1234', 'content-type': 'application/json' },
    body: JSON.stringify({ fileName: 'demo.mp4' })
  }), baseEnv);
  assert.equal(unconf.status, 503);
  const unconfData = await unconf.json();
  assert.equal(unconfData.error, 'DRIVE_PROXY_NOT_CONFIGURED');
  assert.deepEqual(unconfData.missing, ['GDRIVE_OAUTH_CLIENT_ID', 'GDRIVE_OAUTH_CLIENT_SECRET', 'GDRIVE_OAUTH_REFRESH_TOKEN']);

  const fullEnv = {
    ...baseEnv,
    GDRIVE_OAUTH_CLIENT_ID: 'client-id-123',
    GDRIVE_OAUTH_CLIENT_SECRET: 'client-sec-456',
    GDRIVE_OAUTH_REFRESH_TOKEN: 'refresh-tok-789',
    DRIVE_FETCH: async (url) => {
      if (String(url).startsWith('https://oauth2.googleapis.com/token')) {
        return new Response(JSON.stringify({ access_token: 'ya29.mock-access', expires_in: 3600 }), { status: 200 });
      }
      if (String(url).startsWith('https://www.googleapis.com/upload/drive/v3/files')) {
        return new Response('', {
          status: 200,
          headers: { Location: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=abc123' }
        });
      }
      if (String(url).includes('/permissions')) {
        return new Response(JSON.stringify({ id: 'anyoneWithLink', role: 'reader', type: 'anyone' }), { status: 200 });
      }
      return new Response(JSON.stringify({ id: '1AbCdEfGhIjKlMnOpQrStUvWxYz', name: 'v1_final.mp4', size: '123456', mimeType: 'video/mp4' }), { status: 200 });
    }
  };
  const initRes = await worker.fetch(new Request(`${BASE}/api/runner/drive/init-upload`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'x-runner-token': 'secret-proxy-token-test-1234', 'content-type': 'application/json' },
    body: JSON.stringify({ fileName: 'v1_final.mp4', mimeType: 'video/mp4', sizeBytes: 123456 })
  }), fullEnv);
  assert.equal(initRes.status, 200);
  const initData = await initRes.json();
  assert.equal(initData.folderId, '1ltcdd4og1PctipggHrzv5RxlTThfjbzi');

  const finRes = await worker.fetch(new Request(`${BASE}/api/runner/drive/finalize`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'x-runner-token': 'secret-proxy-token-test-1234', 'content-type': 'application/json' },
    body: JSON.stringify({ fileId: '1AbCdEfGhIjKlMnOpQrStUvWxYz' })
  }), fullEnv);
  assert.equal(finRes.status, 200);
  const finData = await finRes.json();
  assert.equal(finData.publicReadable, true);
  assert.equal(finData.fileId, '1AbCdEfGhIjKlMnOpQrStUvWxYz');
});

test('D1 updated_at stamp cache hits without reparsing and invalidates immediately upon write', async () => {
  const { default: worker } = await import(`../build/online-worker.mjs?d1_stamp=${Date.now()}`);
  const realDb = createSqliteD1();
  let fullJsonReads = 0;
  const countedDb = {
    prepare(sql) {
      const inner = realDb.prepare(sql);
      return {
        bind(...args) { inner.bind(...args); return this; },
        async first() {
          if (sql.includes('SELECT v_json, updated_at')) fullJsonReads++;
          return inner.first();
        },
        async all() { return inner.all(); },
        async run() { return inner.run(); }
      };
    },
    batch(stmts) { return realDb.batch(stmts); }
  };
  const env = {
    ...makeGdriveEnv([]),
    DB: countedDb
  };

  // Initial write via /api/canvas/projects
  const c1 = await worker.fetch(apiReq('/api/canvas/projects', 'POST', {
    id: 'proj-cache-test-1',
    title: 'D1解析缓存命中测试',
    queueStatus: 'queued',
    nodes: [],
    edges: []
  }), env);
  assert.equal(c1.status, 200);
  const readsAfterWrite = fullJsonReads;

  // Repeated GET reads reuse parsed overlay when updated_at stamp is unchanged (0 full v_json reads!)
  for (let i = 0; i < 4; i++) {
    const g = await worker.fetch(apiReq('/api/canvas/projects'), env);
    assert.equal(g.status, 200);
    const d = await g.json();
    assert.ok(d.projects.some(p => p.id === 'proj-cache-test-1'));
  }
  assert.equal(fullJsonReads, readsAfterWrite, 'repeated reads must hit D1 updated_at stamp cache');

  // External DB mutation changes canvas_overlay_rows + rows_rev stamp -> immediate cache invalidation with zero staleness
  await realDb.prepare(
    'UPDATE canvas_overlay_rows SET payload_json=?, updated_at=? WHERE project_id=?'
  ).bind(
    JSON.stringify({ id: 'proj-cache-test-1', title: '外部更新立即生效', queueStatus: 'processing', nodes: [], edges: [] }),
    'external-stamp-999',
    'proj-cache-test-1'
  ).run();
  await realDb.prepare(
    'UPDATE kv_overlay_store SET v_json=?, updated_at=? WHERE k=?'
  ).bind(
    JSON.stringify({ rev: 'external-stamp-999' }),
    'external-stamp-999',
    'v2db:canvas_overlay_rows_rev'
  ).run();

  const gAfter = await worker.fetch(apiReq('/api/canvas/projects'), env);
  assert.equal(gAfter.status, 200);
  const dAfter = await gAfter.json();
  assert.equal(dAfter.projects.find(p => p.id === 'proj-cache-test-1')?.title, '外部更新立即生效');
  assert.ok(fullJsonReads >= readsAfterWrite, 'external updated_at change must invalidate stamp cache');
});

test('patrol audit fixes: per-row D1 avoids 2.9MB blob, executing lease not double-claimed, report linkedVideoId, offline pinned unbind, stats & refreshActiveTasksIndex', async () => {
  const { default: worker } = await import(`../build/online-worker.mjs?patrol_fixes=${Date.now()}`);
  const { refreshActiveTasksIndex } = await import('../scripts/mac-runner/mac-runner.mjs');
  const db = createSqliteD1();
  const env = {
    STATE_KV: createMemoryKv(),
    DB: db,
    GDRIVE_FETCH_OVERRIDE: {
      videos: { videos: [] },
      canvas: {
        projects: [
          {
            id: 'cp-exec-1',
            title: '防双开任务',
            workDate: '2026-12-10',
            queueStatus: 'processing',
            currentStep: 'video',
            claimedBy: 'mac-air-1',
            claimedStep: 'video',
            runnerState: 'executing',
            leaseEpoch: 2,
            leaseExpiresAt: '2020-01-01T00:00:00.000Z',
            nodes: [],
            edges: []
          },
          {
            id: 'cp-pinned-off-1',
            title: '离线节点Pinned自动解绑任务',
            workDate: '2026-12-10',
            queueStatus: 'processing',
            currentStep: 'image',
            dispatchMode: 'pinned',
            targetRunnerId: 'mac-office-paused',
            nodes: [],
            edges: []
          },
          {
            id: 'cp-wait-rev-1',
            title: '等待审核统计任务',
            workDate: '2026-12-10',
            queueStatus: 'waiting_review',
            currentStep: 'script',
            nodes: [],
            edges: []
          }
        ]
      },
      benchmarks: { items: [] },
      conversations: { items: [] },
      bgm: { items: [] }
    }
  };

  // Seed paused offline runner config
  const cfgRes = await worker.fetch(apiReq('/api/runner/config', 'POST', {
    runnerId: 'mac-office-paused',
    displayName: '视频分身 2 号',
    paused: true,
    maxConcurrency: 2
  }), env);
  assert.equal(cfgRes.status, 200);

  // 1) Same runner cannot re-claim executing task even after lease expired; unbound paused pinned task goes to public pool
  const claimRes = await worker.fetch(apiReq('/api/runner/claim', 'POST', {
    runnerId: 'mac-air-1',
    hostname: 'mac-air-1',
    maxSlots: 3
  }), env);
  assert.equal(claimRes.status, 200);
  const claimData = await claimRes.json();
  assert.equal(claimData.claimed.length, 1);
  assert.equal(claimData.claimed[0].id, 'cp-pinned-off-1');
  assert.equal(claimData.claimed[0].dispatchMode, 'auto');

  // 2) Canvas overlay writes go to canvas_overlay_rows without writing giant v2db:canvas_overlay blob
  const rowCount = await db.prepare('SELECT COUNT(*) AS cnt FROM canvas_overlay_rows').first();
  assert.ok(Number(rowCount.cnt) >= 1);
  const legacyRow = await db.prepare('SELECT v_json FROM kv_overlay_store WHERE k=?').bind('v2db:canvas_overlay').first();
  assert.equal(legacyRow, null);

  // 3) /api/runner/report persists top-level linkedVideoId (including promotion from artifactManifest.linkedVideoId)
  const repRes = await worker.fetch(apiReq('/api/runner/report', 'POST', {
    id: 'cp-pinned-off-1',
    runnerId: 'mac-air-1',
    boardOverride: true,
    queueStatus: 'completed',
    stage: 'done',
    currentStep: 'done',
    artifactManifest: { linkedVideoId: 'vid-reported-999' }
  }), env);
  assert.equal(repRes.status, 200);
  const repData = await repRes.json();
  assert.equal(repData.project.linkedVideoId, 'vid-reported-999');

  // 4) /api/runner/status counts waitingReview and offline pausedCount
  const statusRes = await (await worker.fetch(new Request(`${BASE}/api/runner/status`), env)).json();
  assert.equal(statusRes.counts.waitingReview, 1);
  assert.equal(statusRes.cluster.pausedCount, 1);

  // 5) refreshActiveTasksIndex merges .agent-launch.json conversationId
  const tmpWorkdir = await mkdtemp(path.join(os.tmpdir(), 'runner-idx-'));
  try {
    const taskDir = path.join(tmpWorkdir, 'inbox', 't-launch-1');
    await mkdir(taskDir, { recursive: true });
    await writeFile(path.join(taskDir, 't-launch-1.dispatch.json'), JSON.stringify({
      task: { id: 't-launch-1', title: '测试标题', taskType: 'video' },
      leaseEpoch: 1,
      claimedConvId: '',
      claimedConvTitle: ''
    }), 'utf8');
    await writeFile(path.join(taskDir, '.agent-launch.json'), JSON.stringify({
      taskId: 't-launch-1',
      leaseEpoch: 2,
      conversationId: '11111111-2222-4333-8444-555555555555',
      convTitle: '自动拉起新对话'
    }), 'utf8');
    const idx = refreshActiveTasksIndex(tmpWorkdir);
    assert.equal(idx.length, 1);
    assert.equal(idx[0].claimedConvId, '11111111-2222-4333-8444-555555555555');
    assert.equal(idx[0].claimedConvTitle, '自动拉起新对话');
    assert.equal(idx[0].leaseEpoch, 2);
  } finally {
    await rm(tmpWorkdir, { recursive: true, force: true });
  }
});
