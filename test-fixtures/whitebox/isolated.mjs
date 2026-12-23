import { createHmac, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { WHITEBOX_ACCEPTANCE_KEY, WHITEBOX_EVIDENCE_KEY, WHITEBOX_LOUDNESS_METER, WHITEBOX_LOUDNESS_INTERVAL,
  whiteboxDigest } from '../../src/whitebox/project.mjs';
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
  const loudness = { meter: WHITEBOX_LOUDNESS_METER, interval: WHITEBOX_LOUDNESS_INTERVAL, durationSec: duration,
    integratedLufs: -14.6, truePeakDbtp: -1.2 };
  const evidence = { projectId: id, dossierDigest, revision: data.revision, media: [
    { ...common, kind: 'silent-shot', url: shot, transform: 'ffmpeg -an', rawSha256: '2'.repeat(64),
      audioStreams: 0, durationSec: 1, fps: 30, width: 320, height: 180 },
    ...[f1, f2].map(url => ({ ...common, kind: 'final-mix', url, audioStreams: 1, audioOrigin: 'independent-mix',
      loudness: { ...loudness }, shotSha256: [common.sha256] })),
    ...Object.values(stems).filter(Boolean).map(url => ({
      ...common, kind: 'independent-audio', url, videoStreams: 0, audioStreams: 1, audioOrigin: 'independent-mix',
      ...(url === stems.finalMixUrl ? { loudness: { ...loudness } } : {}),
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

export async function whiteboxStoredFixture(options) {
  const fixture = await whiteboxFixture(options);
  const { project, evidence, acceptance, assets } = fixture;
  const parent = { projectId: project.id, product_code: project.product_code, businessLine: project.businessLine };
  const originalUrls = [...evidence.media.map(row => row.url), project.whitebox.benchmark.contactSheet];
  const aliases = ['shot', 'v1', 'final', 'room', 'mma', 'foley', 'bgm', 'mix', 'cover'];
  const locations = Object.fromEntries(originalUrls.map((url, i) => [url, '/__whitebox_media/' + project.id + '-' + aliases[i]]));
  const relocated = value => {
    if (typeof value === 'string') return locations[value] || value;
    if (Array.isArray(value)) return value.map(relocated);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, relocated(child)]));
    return value;
  };
  Object.assign(project, relocated(project));
  Object.assign(evidence, relocated(evidence));
  Object.assign(assets, relocated(assets));
  const approvedAssets = Object.fromEntries(aliases.map((alias, i) => [alias, locations[originalUrls[i]]]));
  for (const asset of Object.values(assets.assets)) Object.assign(asset, parent);
  for (const [alias, url] of Object.entries(approvedAssets)) assets.assets['public-' + alias] = { ...parent, url };
  const digest = await whiteboxDigest(project.whitebox);
  evidence.dossierDigest = acceptance.dossierDigest = fixture.dossierDigest = digest;
  fixture.grant = {
    ...parent, title: project.title, revision: project.whitebox.revision, dossierDigest: digest,
    finalSha256: evidence.media.find(probe => probe.url === project.finalVideoUrl).sha256,
    coverAsset: 'cover', assets: approvedAssets, interactions: true,
  };
  return fixture;
}
