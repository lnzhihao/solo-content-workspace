#!/usr/bin/env node
/**
 * 高速批量采集近期 AI 博主爆款素材（目标 5,000 条）：
 *   1. douyin/search + xiaohongshu/search 抓取近期高热 AI 帖子并提取数百位真实 AI 博主 author_id (MS4w...)
 *   2. douyin/user_posts ($0.000556/次，20条/页) 批量拉取这些 AI 博主近期作品直达 5,000 条
 *   3. 落盘 ~/Desktop/视频/ai-benchmarks-5000.jsonl（断点续跑、幂等去重）
 *   4. 分批写入 https://work.suishouji.wang/api/benchmarks/batch（每批 200 条）
 *   5. 将 Top N 最高赞 AI 爆款直接送入「待加工库」(/api/canvas/projects)
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, appendFile, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { upsertProcessingItems } from './upsert-processing-item.mjs';

const HOME = homedir();
const BASE = (process.env.SOLO_PREVIEW_BASE || 'https://work.suishouji.wang').replace(/\/$/, '');
const WORKSPACE_ID = process.env.SOLO_WORKSPACE_ID || 'a0000000-0000-4000-8000-000000000001';
const OUT_JSONL = resolve(HOME, 'Desktop/视频/ai-benchmarks-5000.jsonl');
const EVERYINFRA_URL = 'https://api.everyinfra.com/api/v1/social';

const DOUYIN_SEED_KEYWORDS = [
  'AI提示词', 'AI绘画教程', 'AI短视频', 'AI办公神器', 'ChatGPT教程', 'OpenAI',
  'Sora2', 'AI Agent', 'AI编程教程', 'AI创业项目', 'AI矩阵号', 'AI口播',
  'AI带货视频', 'AI科普', 'AI设计工具', 'AI自动化办公', 'AI前沿科技', '人工智能应用',
  'AI短剧制作', 'AI特效视频', '豆包AI', '扣子工作流', 'Coze智能体', 'n8n自动化',
  'MCP协议', 'AI配音工具', 'AI电商主图', 'AI小红书运营'
];

const XHS_SEED_KEYWORDS = [
  'AI绘画', 'AI提示词', 'AI自动化', 'Coze工作流', 'n8n', 'Cursor编程', 'DeepSeek', '即梦AI'
];

function parseArgs(argv) {
  const out = { target: 5000, enqueueTop: 30, uploadOnly: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--target' && argv[i + 1]) out.target = Number(argv[++i]) || 5000;
    else if (argv[i] === '--enqueue-top' && argv[i + 1]) out.enqueueTop = Number(argv[++i]) || 30;
    else if (argv[i] === '--upload-only') out.uploadOnly = true;
  }
  return out;
}

async function resolveEveryInfraKey() {
  if (process.env.EVERYINFRA_API_KEY?.trim()) return process.env.EVERYINFRA_API_KEY.trim();
  const envPath = resolve(HOME, '.gemini/config/.env');
  if (existsSync(envPath)) {
    const text = await readFile(envPath, 'utf8');
    for (const raw of text.split(/\r?\n/)) {
      const m = /^(?:export\s+)?EVERYINFRA_API_KEY\s*=\s*(.+)$/.exec(raw.trim());
      if (m) {
        let v = m[1].trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
        if (v) return v;
      }
    }
  }
  throw new Error('EVERYINFRA_API_KEY not found');
}

async function callEveryInfra(apiKey, platform, action, params, retries = 3) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(EVERYINFRA_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform, action, params }),
        signal: AbortSignal.timeout(65000)
      });
      if (res.status === 429 || res.status >= 500) {
        await new Promise(r => setTimeout(r, attempt * 1500));
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      await new Promise(r => setTimeout(r, attempt * 1200));
    }
  }
  throw lastErr;
}

function formatDate(ts) {
  if (!ts) return '';
  if (typeof ts === 'string' && /^\d{4}-\d{2}-\d{2}/.test(ts)) return ts.slice(0, 10);
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return '';
  const ms = n > 1e12 ? n : n * 1000;
  try {
    return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
  } catch {
    return '';
  }
}

function normalizePost(raw, { platformLabel = '抖音', keyword = '', fallbackAuthor = '', fallbackAuthorId = '' } = {}) {
  const isXhs = platformLabel === '小红书';
  const vid = String(raw?.id || raw?.aweme_id || raw?.video_id || '').trim();
  const url = String(raw?.url || raw?.share_url || (vid ? (isXhs ? `https://www.xiaohongshu.com/explore/${vid}` : `https://www.douyin.com/video/${vid}`) : '')).trim();
  const title = String(raw?.title || raw?.text || raw?.desc || '').replace(/\s+/g, ' ').trim();
  if (!title && !url) return null;
  const prefix = isXhs ? 'xhs' : 'dy';
  const id = vid
    ? `${prefix}-${vid}`
    : `${prefix}-${createHash('sha1').update(url || title).digest('hex').slice(0, 14)}`;
  const author = String(raw?.author_name || raw?.author?.nickname || raw?.nickname || fallbackAuthor || '').trim();
  const authorId = String(raw?.author_id || raw?.sec_uid || raw?.author?.sec_uid || fallbackAuthorId || '').trim();
  const coverUrl = String(raw?.cover_image_url || raw?.image_url || raw?.cover || raw?.cover_url || raw?.video_cover || '').trim();
  const likes = Math.max(0, Math.round(Number(raw?.like_count ?? raw?.digg_count ?? raw?.likes ?? 0) || 0));
  const comments = Math.max(0, Math.round(Number(raw?.comment_count ?? raw?.comments ?? 0) || 0));
  const shares = Math.max(0, Math.round(Number(raw?.share_count ?? raw?.shares ?? 0) || 0));
  const collects = Math.max(0, Math.round(Number(raw?.collect_count ?? raw?.collects ?? 0) || 0));
  const publishDate = formatDate(raw?.posted_at || raw?.create_time || raw?.published_at || raw?.publish_time);
  return {
    id,
    platform: platformLabel,
    author,
    authorId,
    title: (title || `@${author} AI内容`).slice(0, 220),
    sourceUrl: url,
    coverUrl,
    likes,
    comments,
    shares,
    collects,
    publishDate,
    category: 'AI博主',
    keyword
  };
}

async function loadExistingJsonl() {
  const map = new Map();
  if (!existsSync(OUT_JSONL)) return map;
  const text = await readFile(OUT_JSONL, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const obj = JSON.parse(line);
      if (obj?.id) map.set(obj.id, obj);
    } catch { /* ignore */ }
  }
  return map;
}

async function uploadBatchToCloud(items) {
  let uploaded = 0;
  let cloudTotal = 0;
  for (let i = 0; i < items.length; i += 200) {
    const chunk = items.slice(i, i + 200);
    const res = await fetch(`${BASE}/api/benchmarks/batch`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-workspace-id': WORKSPACE_ID,
        origin: BASE
      },
      body: JSON.stringify({ items: chunk }),
      signal: AbortSignal.timeout(30000)
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`POST /api/benchmarks/batch ${res.status}: ${text.slice(0, 200)}`);
    }
    const data = await res.json();
    uploaded += Number(data.upserted || 0);
    cloudTotal = Number(data.total || cloudTotal);
  }
  return { uploaded, cloudTotal };
}

async function runPool(items, concurrency, fn) {
  let idx = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (idx < items.length) {
      const cur = items[idx++];
      await fn(cur);
    }
  });
  await Promise.all(workers);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  await mkdir(resolve(HOME, 'Desktop/视频'), { recursive: true });
  const collected = await loadExistingJsonl();
  console.log(`[start] existing=${collected.size}, target=${opts.target}`);

  const newLines = [];
  const flushLines = async () => {
    if (!newLines.length) return;
    const chunk = newLines.splice(0, newLines.length).join('\n') + '\n';
    await appendFile(OUT_JSONL, chunk, 'utf8');
  };

  if (!opts.uploadOnly && collected.size < opts.target) {
    const apiKey = await resolveEveryInfraKey();
    const creators = new Map();

    // Seed any existing Douyin creators from jsonl
    for (const it of collected.values()) {
      if (it.platform === '抖音' && it.authorId && it.authorId.startsWith('MS4w')) {
        if (!creators.has(it.authorId)) {
          creators.set(it.authorId, { secUid: it.authorId, nickname: it.author, followers: 0, keyword: it.keyword || 'AI' });
        }
      }
    }

    console.log(`[phase 1] seeding AI bloggers & hot posts via douyin/search (${DOUYIN_SEED_KEYWORDS.length}) + xiaohongshu/search (${XHS_SEED_KEYWORDS.length})...`);
    await runPool(DOUYIN_SEED_KEYWORDS, 5, async kw => {
      try {
        const res = await callEveryInfra(apiKey, 'douyin', 'search', { keyword: kw, limit: 20 });
        const rows = Array.isArray(res?.results) ? res.results : Array.isArray(res?.data) ? res.data : [];
        for (const r of rows) {
          const post = normalizePost(r, { platformLabel: '抖音', keyword: kw });
          if (post && !collected.has(post.id)) {
            collected.set(post.id, post);
            newLines.push(JSON.stringify(post));
          }
          const secUid = String(r?.author_id || r?.sec_uid || '').trim();
          if (secUid && secUid.startsWith('MS4w') && !creators.has(secUid)) {
            creators.set(secUid, {
              secUid,
              nickname: String(r?.author_name || '').trim(),
              followers: Number(r?.author_follower_count || 0) || 0,
              keyword: kw
            });
          }
        }
        if (newLines.length >= 60) await flushLines();
      } catch (err) {
        console.error(`  [dy search err] ${kw}: ${err.message}`);
      }
    });

    await runPool(XHS_SEED_KEYWORDS, 4, async kw => {
      try {
        const res = await callEveryInfra(apiKey, 'xiaohongshu', 'search', { keyword: kw, limit: 20 });
        const rows = Array.isArray(res?.results) ? res.results : Array.isArray(res?.data) ? res.data : [];
        for (const r of rows) {
          const post = normalizePost(r, { platformLabel: '小红书', keyword: kw });
          if (post && !collected.has(post.id)) {
            collected.set(post.id, post);
            newLines.push(JSON.stringify(post));
          }
        }
        if (newLines.length >= 60) await flushLines();
      } catch (err) {
        console.error(`  [xhs search err] ${kw}: ${err.message}`);
      }
    });
    await flushLines();

    const creatorList = [...creators.values()].sort((a, b) => b.followers - a.followers);
    console.log(`[phase 1 done] collected=${collected.size}, unique Douyin AI creators=${creatorList.length}`);

    console.log(`[phase 2] fetching recent posts from ${creatorList.length} AI creators via douyin/user_posts (target ${opts.target})...`);
    let calls = 0;
    await runPool(creatorList, 8, async creator => {
      if (collected.size >= opts.target) return;
      let pageToken = undefined;
      for (let page = 0; page < 3; page++) {
        if (collected.size >= opts.target) break;
        try {
          const params = { user_id: creator.secUid };
          if (pageToken) params.page_token = pageToken;
          const res = await callEveryInfra(apiKey, 'douyin', 'user_posts', params);
          calls++;
          const rows = Array.isArray(res?.results) ? res.results : Array.isArray(res?.data) ? res.data : [];
          for (const raw of rows) {
            const post = normalizePost(raw, {
              platformLabel: '抖音',
              keyword: creator.keyword,
              fallbackAuthor: creator.nickname,
              fallbackAuthorId: creator.secUid
            });
            if (!post || collected.has(post.id)) continue;
            collected.set(post.id, post);
            newLines.push(JSON.stringify(post));
          }
          if (newLines.length >= 100) await flushLines();
          pageToken = typeof res?.next_page_token === 'string' && res.next_page_token ? res.next_page_token : undefined;
          if (!pageToken || rows.length < 10) break;
        } catch {
          break;
        }
      }
      if (calls % 25 === 0) {
        console.log(`  [progress] collected=${collected.size}/${opts.target} (user_posts calls=${calls})`);
      }
    });
    await flushLines();
    console.log(`[phase 2 done] collected=${collected.size} total items, user_posts calls=${calls}`);
  }

  const allItems = [...collected.values()].sort((a, b) => (b.likes - a.likes) || String(b.publishDate).localeCompare(String(a.publishDate)));

  console.log(`[phase 3] uploading ${allItems.length} items to cloud benchmark pool (${BASE})...`);
  try {
    const up = await uploadBatchToCloud(allItems);
    console.log(`[phase 3 done] uploaded=${up.uploaded}, cloudTotal=${up.cloudTotal}`);
  } catch (err) {
    console.error(`[phase 3 skipped/err] ${err.message}`);
  }

  if (opts.enqueueTop > 0 && allItems.length > 0) {
    const topItems = allItems.slice(0, opts.enqueueTop).map(it => ({
      id: `cp-ai-${it.id.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 50)}`,
      title: `${it.author ? '@' + it.author + ' · ' : ''}${it.title}`.slice(0, 160),
      sourceUrl: it.sourceUrl,
      sourceCoverUrl: it.coverUrl,
      sourcePlatform: it.platform,
      sourceAuthor: it.author,
      sourceLikes: it.likes,
      groupName: 'AI对标爆款（Top精选）',
      queueStatus: 'queued',
      currentStep: 'queued',
      stepNote: `近期AI爆款 · ♥ ${it.likes.toLocaleString('en-US')} · ${it.publishDate || '近期'}`,
      benchmark: `${it.platform} @${it.author} · 关键词 ${it.keyword}`
    }));
    console.log(`[phase 4] enqueuing Top ${topItems.length} AI benchmarks into 待加工库...`);
    const enq = await upsertProcessingItems(topItems, { base: BASE, workspaceId: WORKSPACE_ID, quiet: true });
    console.log(`[phase 4 done] enqueued=${enq.length}`);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
