import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

function makeFakeKv() {
  const store = new Map();
  return {
    async get(key, type) {
      if (!store.has(key)) return null;
      const raw = store.get(key);
      return type === 'json' ? JSON.parse(raw) : raw;
    },
    async put(key, val) {
      store.set(key, typeof val === 'string' ? val : JSON.stringify(val));
    }
  };
}

test('Google Drive + STATE_KV backend serves videos, canvas, benchmarks, conversations, and runner with ZERO D1 calls', async () => {
  execFileSync(process.execPath, ['scripts/build-online.mjs'], { cwd: REPO_ROOT, stdio: 'pipe' });
  const workerMod = await import(pathToFileURL(resolve(REPO_ROOT, 'build/online-worker.mjs')).href + '?t=' + Date.now());
  const worker = workerMod.default;
  const wsId = 'a0000000-0000-4000-8000-000000000001';

  const env = {
    // Deliberately omit env.DB to prove 0 D1 usage!
    STATE_KV: makeFakeKv(),
    GDRIVE_FETCH_OVERRIDE: {
      videos: {
        videos: [
          {
            id: 'vid-20261208-30',
            title: '旧版双猫',
            workDate: '2026-12-08',
            status: '已淘汰',
            videoSizeBytes: 12000000,
            videoUrl: 'https://drive.google.com/file/d/1OLDVIDEO1234567890/preview'
          },
          {
            id: 'vid-20261209-03',
            title: '粤语双猫真对嘴型标杆',
            workDate: '2026-12-09',
            status: '待审片',
            videoSizeBytes: 15535976,
            videoUrl: 'https://drive.google.com/file/d/1HG08SzVTqKF9co7QPzz7IGyvHY_G5FV2/preview'
          }
        ]
      },
      canvas: {
        projects: [
          {
            id: 'cp-20261209-cats-lipsync',
            title: '粤语双猫真对嘴型标杆',
            workDate: '2026-12-09',
            stage: 'done',
            status: '已出片',
            linkedVideoId: 'vid-20261209-03',
            nodes: [],
            edges: []
          }
        ]
      },
      benchmarks: {
        items: [
          { id: 'dy-1', platform: '抖音', author: '测试博主', title: 'AI智能体工作流实测 #AI', sourceUrl: 'https://www.douyin.com/video/1', likes: 12000, collects: 4000, comments: 200, shares: 300, publishDate: '2026-12-05', category: 'AI博主', keyword: '智能体' },
          { id: 'xhs-2', platform: '小红书', author: '博主B', title: '一人公司出海', sourceUrl: 'https://www.xiaohongshu.com/explore/2', likes: 5000, collects: 2000, comments: 50, shares: 80, publishDate: '2026-12-06', category: 'AI博主', keyword: '一人公司' }
        ]
      },
      conversations: {
        updatedAt: '2026-12-09T01:00:00Z',
        summary: { total: 1, running: 1, blocked: 0, review: 0, done: 0 },
        items: [{ id: 'c1', title: '测试对话', status: '进行中', tone: 'running' }]
      }
    }
  };

  // 1. Videos GET + PATCH + POST
  const vGet = await worker.fetch(new Request('https://work.suishouji.wang/api/media/videos'), env);
  assert.equal(vGet.status, 200);
  const vData = await vGet.json();
  assert.equal(vData.storage, 'gdrive');
  assert.equal(vData.d1Bytes, 0);
  assert.equal(vData.videos.length, 2);
  assert.equal(vData.videos[0].id, 'vid-20261209-03');

  const vPatch = await worker.fetch(new Request('https://work.suishouji.wang/api/media/videos/vid-20261209-03', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', 'x-workspace-id': wsId },
    body: JSON.stringify({ status: '已通过', notes: '审片OK' })
  }), env);
  assert.equal(vPatch.status, 200);
  const vPatched = await vPatch.json();
  assert.equal(vPatched.video.status, '已通过');

  // 2. Canvas GET + POST
  const cGet = await worker.fetch(new Request('https://work.suishouji.wang/api/canvas/projects'), env);
  assert.equal(cGet.status, 200);
  const cData = await cGet.json();
  assert.equal(cData.projects.length, 1);

  // 3. Benchmarks GET + insights + creators + enqueue
  const bGet = await worker.fetch(new Request('https://work.suishouji.wang/api/benchmarks?limit=10'), env);
  assert.equal(bGet.status, 200);
  const bData = await bGet.json();
  assert.equal(bData.total, 2);
  assert.equal(bData.stats.tenK, 1);

  const bIns = await worker.fetch(new Request('https://work.suishouji.wang/api/benchmarks/insights'), env);
  assert.equal(bIns.status, 200);
  assert.equal((await bIns.json()).total, 2);

  const bCre = await worker.fetch(new Request('https://work.suishouji.wang/api/benchmarks/creators'), env);
  assert.equal(bCre.status, 200);
  assert.equal((await bCre.json()).total, 2);

  const bEnq = await worker.fetch(new Request('https://work.suishouji.wang/api/benchmarks/enqueue', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-workspace-id': wsId },
    body: JSON.stringify({ ids: ['dy-1'], queueStatus: 'queued' })
  }), env);
  assert.equal(bEnq.status, 200);
  assert.equal((await bEnq.json()).enqueued, 1);

  // 4. Conversations GET + POST
  const convGet = await worker.fetch(new Request('https://work.suishouji.wang/api/conversations/progress'), env);
  assert.equal(convGet.status, 200);
  assert.equal((await convGet.json()).source, 'gdrive');

  // 5. Runner heartbeat + status
  const rHb = await worker.fetch(new Request('https://work.suishouji.wang/api/runner/heartbeat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-workspace-id': wsId },
    body: JSON.stringify({ runnerId: 'mac-1', hostname: 'mac-mini', status: 'online' })
  }), env);
  assert.equal(rHb.status, 200);
  const rSt = await worker.fetch(new Request('https://work.suishouji.wang/api/runner/status'), env);
  assert.equal(rSt.status, 200);
  assert.equal((await rSt.json()).onlineCount, 1);
});

test('compact-v2 benchmarks decode, shard hydration, 11 tracks, and drama/relevance regression guards work end-to-end', async () => {
  execFileSync(process.execPath, ['scripts/build-online.mjs'], { cwd: REPO_ROOT, stdio: 'pipe' });
  const workerMod = await import(pathToFileURL(resolve(REPO_ROOT, 'build/online-worker.mjs')).href + '?v2=' + Date.now());
  const worker = workerMod.default;
  const wsId = 'a0000000-0000-4000-8000-000000000001';

  const cats = [
    '猫猫狗狗对话',
    'AI绘本与治愈科普',
    '海外达人建联与BD',
    'AI音乐与创意短片',
    'AI短剧与漫剧',
    'AI视频与短剧特效'
  ];
  const env = {
    STATE_KV: makeFakeKv(),
    GDRIVE_FETCH_OVERRIDE: {
      videos: { videos: [] },
      canvas: { projects: [] },
      conversations: { items: [] },
      benchmarks: {
        format: 'compact-v2',
        total: 6,
        cats,
        shardSize: 6000,
        shardIds: ['fake-shard-0'],
        rows: [
          ['dy-1001', 0, 'MoMoVlog', '猫咪胡说八道第一集', 50000, 12000, 300, 800, '2026-12-09', 0, 'AI猫咪说话', '2026-12-10', 1, 0, 1],
          ['xhs-2001', 1, '绘本达人', 'AI自制绘本《肠肠历险记》', 20000, 8000, 150, 200, '2026-12-09', 1, 'AI绘本', '2026-12-10', 0, 0, 0],
          ['dy-3001', 0, '陈愉悦', 'TK跨境如何高效建联达人', 15000, 5000, 90, 120, '2026-12-09', 2, '海外达人建联', '2026-12-10', 1, 0, 1],
          ['xhs-4001', 1, '瑞克', '用AI音乐模型写歌太绝了', 12000, 4000, 60, 90, '2026-12-09', 3, 'AI音乐', '2026-12-10', 1, 0, 1],
          ['dy-5001', 0, '短剧社', '短剧：重生逆袭做大佬', 99000, 1000, 50, 40, '2026-12-09', 4, 'AI短剧', '2026-12-10', 1, 0, 2],
          ['dy-6001', 0, '动物园官方', '动物园灰熊实拍', 88000, 500, 20, 10, '2026-12-09', 5, '自然', '2026-12-10', 1, 0, 3]
        ]
      },
      benchmark_shard_0: {
        items: {
          'dy-1001': ['https://cdn.example.com/cat.webp', 'auth-cat', ''],
          'xhs-2001': ['https://cdn.example.com/book.webp', 'auth-book', 'https://www.xiaohongshu.com/explore/2001?xsec_token=abc'],
          'dy-3001': ['https://cdn.example.com/kol.webp', 'auth-kol', ''],
          'xhs-4001': ['https://cdn.example.com/music.webp', 'auth-music', '']
        }
      }
    }
  };

  // 1. Insights should keep all 4 non-drama/relevant items and expose all 11 tracks
  const insRes = await (await worker.fetch(new Request('https://work.suishouji.wang/api/benchmarks/insights'), env)).json();
  assert.equal(insRes.ok, true);
  assert.equal(insRes.rawTotal, 6);
  assert.equal(insRes.dramaExcludedCount, 1);
  assert.equal(insRes.offTopicExcludedCount, 1);
  assert.equal(insRes.total, 4);
  assert.equal(insRes.tracks.length, 11);
  assert.ok(insRes.tracks.some(t => t.id === 'pets' && t.count >= 1));
  assert.ok(insRes.tracks.some(t => t.id === 'picturebook' && t.count >= 1));
  assert.ok(insRes.tracks.some(t => t.id === 'music' && t.count >= 1));

  // 2. Paginated list hydrates coverUrl, authorId, and non-standard sourceUrl from shard 0
  const listRes = await (await worker.fetch(new Request('https://work.suishouji.wang/api/benchmarks?limit=10'), env)).json();
  assert.equal(listRes.ok, true);
  assert.equal(listRes.rawTotal, 6);
  assert.equal(listRes.total, 4);
  const catItem = listRes.items.find(x => x.id === 'dy-1001');
  const bookItem = listRes.items.find(x => x.id === 'xhs-2001');
  assert.ok(catItem, '@MoMoVlog cat dialogue item should not be filtered');
  assert.equal(catItem.coverUrl, 'https://cdn.example.com/cat.webp');
  assert.equal(catItem.authorId, 'auth-cat');
  assert.equal(catItem.sourceUrl, 'https://www.douyin.com/video/1001');
  assert.ok(bookItem, 'book title with 《》 should not be misclassified as drama');
  assert.equal(bookItem.coverUrl, 'https://cdn.example.com/book.webp');
  assert.equal(bookItem.sourceUrl, 'https://www.xiaohongshu.com/explore/2001?xsec_token=abc');

  // 3. Scope=all (relevantOnly=0&excludeDrama=0) returns all 6 items
  const allRes = await (await worker.fetch(new Request('https://work.suishouji.wang/api/benchmarks?relevantOnly=0&excludeDrama=0&limit=10'), env)).json();
  assert.equal(allRes.total, 6);

  // 4. Creators hydrates sampleCover
  const creRes = await (await worker.fetch(new Request('https://work.suishouji.wang/api/benchmarks/creators?limit=10'), env)).json();
  assert.equal(creRes.ok, true);
  assert.equal(creRes.total, 4);
  assert.equal(creRes.rawTotal, 6);
  assert.equal(creRes.items.find(c => c.author === 'MoMoVlog')?.sampleCover, 'https://cdn.example.com/cat.webp');

  // 5. Image search hydrates coverUrl from shard for matching items
  const imgSearchRes = await (await worker.fetch(new Request('https://work.suishouji.wang/api/materials/search-images?q=%E7%8C%AB%E5%92%AA'), env)).json();
  assert.equal(imgSearchRes.ok, true);
  assert.ok(imgSearchRes.items.some(x => x.id === 'dy-1001' && x.imageUrl === 'https://cdn.example.com/cat.webp'));

  // 6. Enqueue hydrates coverUrl & sourceUrl into canvas project
  const enqRes = await (await worker.fetch(new Request('https://work.suishouji.wang/api/benchmarks/enqueue', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-workspace-id': wsId },
    body: JSON.stringify({ ids: ['xhs-2001'], queueStatus: 'queued' })
  }), env)).json();
  assert.equal(enqRes.enqueued, 1);
  const projRes = await (await worker.fetch(new Request('https://work.suishouji.wang/api/canvas/projects'), env)).json();
  const enqProj = projRes.projects.find(p => p.id === enqRes.createdIds[0]);
  assert.equal(enqProj.sourceCoverUrl, 'https://cdn.example.com/book.webp');
  assert.equal(enqProj.sourceUrl, 'https://www.xiaohongshu.com/explore/2001?xsec_token=abc');
});
