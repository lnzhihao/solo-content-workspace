import { createHmac, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { WHITEBOX_ACCEPTANCE_KEY, WHITEBOX_EVIDENCE_KEY, whiteboxDigest } from '../../src/whitebox/project.mjs';
import { WHITEBOX_ASSET_KEY, WHITEBOX_SCOPE_KEY } from '../../src/whitebox/contract.mjs';

export const origin = 'https://suishouji.wang';

export async function makeWhiteboxWorker(file, { projects = [], assets = {}, media = {}, acceptance = {}, lines, historicalProjects = {},
  permissions = { read: ['personal_ip', 'lingqiao', 'aipi', 'hicreator'], write: ['personal_ip', 'lingqiao', 'aipi', 'hicreator'], historical: true },
  publicIndex, db, privateMedia,
} = {}) {
  const mod = await import(pathToFileURL(resolve(file)).href);
  const store = new Map([
    ['studio_v2_state_v1', { projects }],
    [WHITEBOX_SCOPE_KEY, { principals: { admin_gate: permissions }, historicalProjects }],
    [WHITEBOX_EVIDENCE_KEY, media], [WHITEBOX_ACCEPTANCE_KEY, acceptance], [WHITEBOX_ASSET_KEY, assets],
    ['studio_v2_lingqiao_public_v5', publicIndex],
  ]);
  const secret = randomBytes(32).toString('hex');
  const payload = Buffer.from(JSON.stringify({ gate: 'admin', exp: Date.now() + 600000 })).toString('base64url');
  const signature = createHmac('sha256', secret).update('admin-gate:' + payload).digest('base64url');
  const cookie = 'ssj_admin_gate=' + payload + '.' + signature;
  const env = {
    AUTH_SESSION_SECRET: secret,
    DB: db,
    WHITEBOX_PRIVATE_MEDIA: privateMedia,
    WHITEBOX_PRODUCT_LINES_JSON: lines ? JSON.stringify(lines) : undefined,
    STATE_KV: {
      get: async key => structuredClone(store.get(key) ?? null),
      put: async (key, value) => { store.set(key, JSON.parse(value)); },
    },
  };
  return {
    cookie, store,
    async fetch(path, { body, auth = true, method = body ? 'POST' : 'GET', headers = {} } = {}) {
      return mod.default.fetch(new Request(new URL(path, origin), {
        method, headers: { ...(auth ? { cookie } : {}), ...(body ? { origin, 'content-type': 'application/json' } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
      }), env, {});
    },
  };
}

export async function whiteboxFixture({ id = 'isolated_only', line = 'aipi', product = 'aipi', duration = 15 } = {}) {
  const now = '2026-12-23T12:00:00Z';
  const media = kind => '/api/media/' + (kind.endsWith('.png') ? 'gdrive-thumb/' : 'gdrive-stream/') + id + '-' + kind.replace('.', '-');
  const shot = media('shot.mp4');
  const f1 = media('v1.mp4');
  const f2 = media('v2.mp4');
  const image = media('sheet.png');
  const bgm = media('bgm.wav');
  const sfx = media('sfx.wav');
  const doc = 'https://example.feishu.cn/docx/TestOnly';
  const parent = { businessLine: line, product_code: product };
  const stems = { voStemUrl: null, roomToneStemUrl: media('room.wav'), mmaudioBaseStemUrl: media('mma.wav'),
    heroFoleyStemUrl: sfx, bgmStemUrl: bgm, finalMixUrl: media('mix.wav') };
  const data = {
    ...parent, revision: 'v2', taskId: id + '_task', maxDurationSec: 15, lufsTarget: '-14.5~-14.8',
    feishuUrl: doc, feishuWhiteboxDocUrl: doc, contactSheet12Url: image, pitfalls: [],
    benchmark: { url: 'https://example.com/isolated-reference', source: '隔离测试引用', hook: '测试前三秒',
      camera: '测试运镜', drivers: '测试说明', differentiation: '测试差异', contactSheet: image,
      cuts: [0, 4, 9, 15], bpm: { bpm: 120, dropSec: 4 }, beats: [{ at: 0, note: '隔离测试卡点' }] },
    steps: Array.from({ length: 5 }, (_, i) => ({ step: i + 1, text: '隔离环境测试产物' })),
    shots: [{ ...parent, id: 'S01', text: '隔离测试分镜',
      keyframes: [{ name: '首帧', url: image, assetId: 'frame' }, { name: '尾帧', url: image, assetId: 'frame' }],
      versions: [{ id: 'take1', model: '隔离测试渲染器', resolution: '320 × 180', fps: 30, credits: 0, costCny: 0,
        prompts: { image: '隔离图像原文', video: '隔离视频原文', negative: '隔离负面原文', lock: '隔离风格原文' },
        action: '测试动作', camera: '测试运镜', selectionReason: '测试记录', assetId: 'shot', url: shot }] }],
    versions: [{ id: 'v1', url: f1 }, { id: 'v2', url: f2, notes: '隔离测试修订' }],
    audio: { vo: { mode: 'none' }, stems,
      stemAssetIds: Object.fromEntries(Object.keys(stems).map(key => [key, key])),
      bgm: { title: '隔离试听夹具', license: '测试专用', excerpt: '0–15 秒', bpm: 120, db: -12, assetId: 'bgmStemUrl', url: bgm },
      sfx: [{ at: 1.2, title: '隔离采样', file: 'fixture.wav', source: '测试专用', db: -10, url: sfx, assetId: 'heroFoleyStemUrl' }] },
  };
  const project = { ...parent, id, status: 'completed', title: '隔离测试夹具', finalVideoUrl: f2, qa: { durationSec: duration }, whitebox: data };
  const dossierDigest = await whiteboxDigest(data);
  const common = { method: 'ffprobe', probedAt: now, sha256: '1'.repeat(64), durationSec: duration, videoStreams: 1 };
  const evidence = { projectId: id, dossierDigest, revision: data.revision, media: [
    { ...common, kind: 'silent-shot', url: shot, transform: 'ffmpeg -an', rawSha256: '2'.repeat(64),
      audioStreams: 0, durationSec: 1, fps: 30, width: 320, height: 180 },
    ...[f1, f2].map(url => ({ ...common, kind: 'final-mix', url, audioStreams: 1, audioOrigin: 'independent-mix',
      lufs: -14.6, dbtp: -1.2, shotSha256: [common.sha256] })),
    ...Object.values(stems).filter(Boolean).map(url => ({
      ...common, kind: 'independent-audio', url, videoStreams: 0, audioStreams: 1, audioOrigin: 'independent-mix',
    })),
  ] };
  const acceptance = { projectId: id, dossierDigest, revision: data.revision, events: Array.from({ length: 5 }, (_, i) => ({
    step: i + 1, actor: 'bot:测试验收', recordId: 'fixture-' + (i + 1), recordUrl: 'https://example.invalid/fixture-only',
    at: now, status: 'approved', comment: '隔离测试签字记录，禁止迁移',
  })) };
  const assets = {
    tasks: { [data.taskId]: { ...parent, projectId: id } },
    documents: { [doc]: { ...parent, projectId: id, url: doc } },
    assets: { shot: { ...parent, url: shot, visualOnly: true }, frame: { ...parent, url: image },
      ...Object.fromEntries(Object.entries(stems).filter(([, url]) => url).map(([key, url]) => [key, { ...parent, url }])) },
  };
  return { project, evidence, acceptance, assets, dossierDigest };
}
