import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const CANDIDATE_PATH = process.env.V223_CANDIDATE_MODULE || new URL('../build/v223-private/worker.js', import.meta.url).pathname;

function makeKv(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    async get(key, opts) {
      if (!map.has(key)) return null;
      const entry = map.get(key);
      const val = entry && typeof entry === 'object' && 'value' in entry ? entry.value : entry;
      if (opts === 'json' || opts?.type === 'json') return typeof val === 'string' ? JSON.parse(val) : val;
      if (opts === 'arrayBuffer' || opts?.type === 'arrayBuffer') return val;
      return typeof val === 'string' ? val : JSON.stringify(val);
    },
    async getWithMetadata(key, opts) {
      if (!map.has(key)) return { value: null, metadata: null };
      const entry = map.get(key);
      if (entry && typeof entry === 'object' && 'value' in entry && 'metadata' in entry) {
        return { value: entry.value, metadata: entry.metadata };
      }
      return { value: entry, metadata: {} };
    },
    async put(key, value) { map.set(key, value); },
  };
}

function makeMockDb(rows = []) {
  return {
    prepare(sql) {
      return {
        bind() { return this; },
        async run() { return { success: true }; },
        async first() {
          return {
            total: rows.length,
            douyin: rows.filter(r => r.platform === '抖音').length,
            xiaohongshu: rows.filter(r => r.platform === '小红书').length,
            tenK: rows.filter(r => Number(r.likes) >= 10000).length,
          };
        },
        async all() { return { results: rows }; },
      };
    },
  };
}

async function loadWorker() {
  const mod = await import(pathToFileURL(CANDIDATE_PATH).href + '?t=' + Date.now());
  return mod.default;
}

test('v223 candidate completely removes shell.js hijack and restores full v217 UI with Lingqiao v5 skin', async () => {
  const src = await readFile(CANDIDATE_PATH, 'utf8');
  assert.ok(!src.includes('/_lingqiao/v5/shell.js'), 'must not include deprecated shell.js');
  assert.ok(!src.includes('LINGQIAO_SHELL_DOCUMENT'), 'must not include deprecated LINGQIAO_SHELL_DOCUMENT');

  const worker = await loadWorker();
  const env = { STATE_KV: makeKv(), WHITEBOX_PRIVATE_MEDIA: makeKv() };

  for (const path of ['/', '/studio', '/studio?tab=review', '/admin']) {
    const res = await worker.fetch(new Request('https://suishouji.wang' + path), env, { waitUntil() {} });
    assert.equal(res.status, 200, `${path} should return 200 without login`);
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.match(res.headers.get('cache-control') || '', /no-store/);
    const html = await res.text();
    assert.ok(!html.includes('ADMIN_PASSCODE_GATE') && !html.includes('请输入管理口令'), `${path} must not show passcode lock`);
    assert.ok(html.includes('id="view-consumption"'), `${path} has consumption view`);
    assert.ok(html.includes('id="view-review"'), `${path} has review view`);
    assert.ok(html.includes('id="view-workflow"'), `${path} has workflow view`);
    assert.ok(html.includes('id="view-benchmarks"'), `${path} has benchmarks view`);
    assert.ok(html.includes('id="view-evolution"'), `${path} has evolution view`);
    assert.ok(html.includes('id="lingqiao-v5-skin-v223"'), `${path} has Lingqiao v5 light CSS skin`);
    assert.ok(html.includes('id="ssj-obs"'), `${path} uses Lingqiao obsidian geometric mark SVG`);
    assert.ok(html.includes('id="studio-v223-enhancements"'), `${path} includes v223 whitebox & benchmark enhancements`);
  }
});

test('v223 consumption summary & alias return full 12-card dataset without login', async () => {
  const worker = await loadWorker();
  const env = { STATE_KV: makeKv(), WHITEBOX_PRIVATE_MEDIA: makeKv() };
  for (const path of ['/api/consumption/summary', '/api/usage/summary']) {
    const res = await worker.fetch(new Request('https://suishouji.wang' + path), env, { waitUntil() {} });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.ok(Array.isArray(data.resources) && data.resources.length >= 8);
    assert.equal(data.subscriptionsMonthlyUsd, 329.99);
    assert.equal(data.wallets?.everyinfraUsd, 85.39);
    assert.equal(data.wallets?.deepseekCny, 362.67);
  }
});

test('v223 studio state keeps all legacy & new whitebox clips playable with covers + 18 rules + whitebox 5-stem API', async () => {
  const worker = await loadWorker();
  const mp4Bytes = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 2, 0]).buffer;
  const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70]).buffer;
  const wavBytes = new Uint8Array([82, 73, 70, 70, 36, 0, 0, 0, 87, 65, 86, 69]).buffer;
  const state = {
    updatedAt: '2026-12-24T01:00:00Z',
    playbook: Array.from({ length: 18 }, (_, i) => ({ id: 'r' + i, title: '规则 ' + i, rule: '内容 ' + i, enabled: true })),
    v1Postmortem: [{ id: 'pm1', title: '复盘1' }],
    recentEvents: [{ type: 'sync', title: '同步' }],
    projects: [
      {
        id: 'legacy-film-1',
        title: '历史旧片1',
        status: 'completed',
        finalDriveId: 'drv123',
        coverDriveId: 'cov123',
        createdAt: '2026-12-22T10:00:00Z',
      },
      {
        id: 'xisha-ip-anime-action-01',
        title: '一人成军 · 破局冲刺',
        status: 'completed',
        workDate: '2026-12-23',
        businessLine: 'personal_ip',
        product_code: 'personal',
        finalVideoUrl: '/__whitebox_media/xisha-ip-anime-action-01-master',
        whitebox: {
          revision: 'v2.1',
          feishuWhiteboxDocUrl: 'https://superlinear.feishu.cn/docx/TESTDOC',
          steps: [{ step: 1, text: '分镜完成，本机路径 /Users/mac/secret 不得泄露' }],
          audio: {
            stems: {
              roomToneStemUrl: '/__whitebox_media/xisha-ip-anime-action-01-room',
              bgmStemUrl: '/__whitebox_media/xisha-ip-anime-action-01-bgm',
            },
          },
        },
      },
    ],
  };
  const mediaIndex = {
    'xisha-ip-anime-action-01': {
      projectId: 'xisha-ip-anime-action-01',
      publicReview: {
        approved: true,
        coverAsset: 'cover',
        assets: {
          cover: '/__whitebox_media/xisha-ip-anime-action-01-cover',
          master: '/__whitebox_media/xisha-ip-anime-action-01-master',
          finalMixUrl: '/__whitebox_media/xisha-ip-anime-action-01-mix',
        },
      },
      media: [{ kind: 'final-mix', durationSec: 10.0, loudness: { integratedLufs: -14.65 } }],
    },
  };
  const env = {
    STATE_KV: makeKv({
      studio_v2_state_v1: state,
      studio_v2_whitebox_media_v1: mediaIndex,
      studio_v2_lingqiao_public_v5: { reviews: {} },
      studio_v2_whitebox_qa_v1: {},
    }),
    WHITEBOX_PRIVATE_MEDIA: makeKv({
      'xisha-ip-anime-action-01-master': { value: mp4Bytes, metadata: { mime: 'video/mp4' } },
      'xisha-ip-anime-action-01-cover': { value: jpgBytes, metadata: { mime: 'image/jpeg' } },
      'xisha-ip-anime-action-01-room': { value: wavBytes, metadata: { mime: 'audio/wav' } },
    }),
  };

  // 1. State lite keeps both legacy & whitebox clips + all 18 rules
  const stRes = await worker.fetch(new Request('https://suishouji.wang/api/studio-v2/state?lite=1'), env, { waitUntil() {} });
  assert.equal(stRes.status, 200);
  const st = await stRes.json();
  assert.equal(st.projects.length, 2);
  assert.equal(st.playbook.length, 18);
  const legacy = st.projects.find(p => p.id === 'legacy-film-1');
  assert.equal(legacy.finalDriveId, 'drv123');
  assert.equal(legacy.coverDriveId, 'cov123');
  const wbProj = st.projects.find(p => p.id === 'xisha-ip-anime-action-01');
  assert.equal(wbProj.hasWhitebox, true);
  assert.equal(wbProj.finalVideoUrl, '/api/media/whitebox/xisha-ip-anime-action-01-master');
  assert.equal(wbProj.coverUrl, '/api/media/whitebox/xisha-ip-anime-action-01-cover');
  assert.equal(wbProj.qa?.durationSec, 10);

  // 2. Whitebox media Range 206 streaming works
  const rangeRes = await worker.fetch(new Request('https://suishouji.wang/api/media/whitebox/xisha-ip-anime-action-01-master', {
    headers: { Range: 'bytes=0-7' },
  }), env, { waitUntil() {} });
  assert.equal(rangeRes.status, 206);
  assert.equal(rangeRes.headers.get('content-type'), 'video/mp4');
  assert.equal(rangeRes.headers.get('content-range'), 'bytes 0-7/16');
  assert.equal((await rangeRes.arrayBuffer()).byteLength, 8);

  // 3. Whitebox detail API returns 5-stem URLs and redacts local filesystem paths
  const wbRes = await worker.fetch(new Request('https://suishouji.wang/api/studio-v2/whitebox?project=xisha-ip-anime-action-01'), env, { waitUntil() {} });
  assert.equal(wbRes.status, 200);
  const wb = await wbRes.json();
  assert.equal(wb.ok, true);
  assert.equal(wb.measuredLufs, -14.65);
  assert.equal(wb.dossier.audio.stems.roomToneStemUrl, '/api/media/whitebox/xisha-ip-anime-action-01-room');
  assert.ok(!JSON.stringify(wb).includes('/Users/mac'), 'must redact local paths');
});

test('v223 benchmarks prioritizes reliable covers on default feed while preserving total count', async () => {
  const worker = await loadWorker();
  const rows = [
    { id: 1, platform: '抖音', author: 'dy1', title: 'AI爆款抖音1', source_url: 'https://douyin.com/1', cover_url: 'https://p3-sign.douyinpic.com/expired', likes: 900000, comments: 100, shares: 50, collects: 20000, publish_date: '2026-12-20', category: 'AI工具', keyword: 'AI' },
    { id: 2, platform: '小红书', author: 'xhs1', title: 'AI工具提效实操指南', source_url: 'https://xiaohongshu.com/2', cover_url: 'https://sns-na-i2.xhscdn.com/valid.webp', likes: 80000, comments: 200, shares: 80, collects: 35000, publish_date: '2026-12-22', category: 'AI工具', keyword: 'AI' },
  ];
  const env = { DB: makeMockDb(rows), STATE_KV: makeKv() };
  const res = await worker.fetch(new Request('https://suishouji.wang/api/benchmarks?page=1&limit=10&sort=likes'), env, { waitUntil() {} });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.total >= 2, 'must preserve full benchmark total');
  assert.equal(data.items[0].platform, '小红书', 'reliable cover should rank first on default mixed feed');
});
