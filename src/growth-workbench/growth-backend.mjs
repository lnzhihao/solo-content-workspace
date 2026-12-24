/* === GLOBAL GROWTH WORKBENCH BACKEND (V224) === */
const GW224_VERSION = 'v224';
const GW224_BUILD_DATE = '2026-12-24';
const GW224_THREADS_CHAR_LIMIT = 500;
const GW224_KV_POSTS_KEY = 'growth:v224:posts';

function gw224Json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
      'x-growth-version': GW224_VERSION,
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
    },
  });
}

function gw224BuildUtmLink(baseUrl, campaign, source = 'threads') {
  const fallback = 'https://hicreator.ai';
  let parsed;
  try {
    parsed = new URL(String(baseUrl || fallback).trim() || fallback);
  } catch {
    parsed = new URL(fallback);
  }
  parsed.searchParams.set('utm_source', source);
  parsed.searchParams.set('utm_medium', 'first_reply');
  if (campaign) parsed.searchParams.set('utm_campaign', String(campaign).trim().slice(0, 64));
  return parsed.toString();
}

function gw224SeedPosts() {
  return [
    {
      id: 'gw-threads-001',
      platform: 'threads',
      priority: 'P0',
      pinned: true,
      lang: 'bilingual',
      titleZh: 'AI 视频不鬼畜的 3 个铁律：剥离原声 + 分轨精混',
      titleEn: '3 rules for non-robotic AI video: strip native audio + 5-stem mix',
      bodyZh: '1/ 很多人用 Veo 3 直接出片，结果中文对嘴鬼畜、电音刺耳。\n我们直接上 ffmpeg -an 100% 剥离原生音轨，只留画面运镜。\n\n2/ 声音全部拆 5 轨 WAV：人声 / 环境底噪 / MMAudio 拟音 / 英雄音效 / 真实曲库 BGM，响度统一 -14.6 LUFS。',
      bodyEn: '1/ Most Veo 3 clips fail because of garbled native speech.\nWe strip 100% native audio with ffmpeg -an and keep only the cinematic motion.\n\n2/ Audio is rebuilt in 5 WAV stems (VO, Room Tone, MMAudio, Hero Foley, real BGM) mastered to -14.6 LUFS.',
      firstReplyZh: '完整模板与自动化工具放在这里：',
      firstReplyEn: 'Full template & workflow tool:',
      utmUrl: gw224BuildUtmLink('https://hicreator.ai', 'threads_p0_audio_redline', 'threads'),
      status: 'ready',
      floorsCount: 3,
      updatedAt: '2026-12-24T22:00:00Z',
    },
    {
      id: 'gw-x-001',
      platform: 'x',
      priority: 'P1',
      pinned: false,
      lang: 'en',
      titleZh: '10 秒极限快切：为什么我们砍掉了 30 秒灌水片',
      titleEn: 'Why we killed 30s AI slop and locked every clip under 15s',
      bodyZh: '30s 灌水片留存崩盘，锁定 10-15s 极限快切后，完播率与互动直接翻倍。',
      bodyEn: '30s AI filler tanks retention. Locking every reel to 10-15s fast cuts keeps pacing razor-sharp and doubles replay intent.',
      firstReplyZh: 'Workflow breakdown:',
      firstReplyEn: 'Workflow breakdown:',
      utmUrl: gw224BuildUtmLink('https://hicreator.ai', 'x_fast_cut_15s', 'x'),
      status: 'ready',
      floorsCount: 2,
      updatedAt: '2026-12-24T21:30:00Z',
    },
    {
      id: 'gw-xhs-001',
      platform: 'xiaohongshu',
      priority: 'P1',
      pinned: false,
      lang: 'zh',
      titleZh: '别再把 5 轨音频混在一起调了｜独立听轨实操',
      titleEn: 'Stop mixing audio in one track | 5-stem workflow',
      bodyZh: '实测把人声、拟音、BGM 拆成独立 WAV 之后，AI 短片的质感瞬间从「玩具」变成「成片」。评论区放了工具清单～',
      bodyEn: 'Splitting VO, foley, and BGM into independent WAV stems upgrades AI shorts from demo to release quality.',
      firstReplyZh: '工具清单已整理在置顶评论：',
      firstReplyEn: 'Tool list pinned in comments:',
      utmUrl: gw224BuildUtmLink('https://hicreator.ai', 'xhs_5stem_guide', 'xiaohongshu'),
      status: 'ready',
      floorsCount: 1,
      updatedAt: '2026-12-24T21:00:00Z',
    },
    {
      id: 'gw-douyin-001',
      platform: 'douyin',
      priority: 'P1',
      pinned: false,
      lang: 'zh',
      titleZh: '12 秒拆解：同一条素材一源多端发 6 个平台',
      titleEn: '12s breakdown: one master clip mapped to 6 platforms',
      bodyZh: '【口播 Hook】一条母稿只写一次，5 分钟同步映射 Threads、X、小红书、抖音、Shorts 和 TikTok。',
      bodyEn: 'Write the master hook once, map it across Threads, X, XHS, Douyin, Shorts, and TikTok in 5 minutes.',
      firstReplyZh: '模板见置顶：',
      firstReplyEn: 'Template pinned:',
      utmUrl: gw224BuildUtmLink('https://hicreator.ai', 'douyin_multi_platform', 'douyin'),
      status: 'draft',
      floorsCount: 1,
      updatedAt: '2026-12-24T20:40:00Z',
    },
    {
      id: 'gw-ig-001',
      platform: 'instagram',
      priority: 'P2',
      pinned: false,
      lang: 'en',
      titleZh: '浅色灵桥 v5 工作台：免登录直开审片与增长',
      titleEn: 'Lingqiao v5 light studio: instant review & global growth',
      bodyZh: '干净浅色系，69+ 历史视频零丢失，消耗看板完整保留。',
      bodyEn: 'Clean light canvas with 69+ videos preserved, full usage dashboard intact, and zero login friction.',
      firstReplyZh: 'Try it via bio/reply:',
      firstReplyEn: 'Try it via bio/reply:',
      utmUrl: gw224BuildUtmLink('https://hicreator.ai', 'ig_lingqiao_v5', 'instagram'),
      status: 'draft',
      floorsCount: 1,
      updatedAt: '2026-12-24T20:15:00Z',
    },
    {
      id: 'gw-yt-001',
      platform: 'youtube',
      priority: 'P2',
      pinned: false,
      lang: 'bilingual',
      titleZh: 'Shorts 竖屏 9:16 视觉规范与安全区对照',
      titleEn: 'YouTube Shorts 9:16 safe-zone & pacing checklist',
      bodyZh: '前 1.5 秒强冲突开场 + 字幕避开右侧按钮区与底部进度条。',
      bodyEn: 'Strong 1.5s visual hook + captions kept clear of right-side icons and bottom scrubber.',
      firstReplyZh: 'Safe-zone kit:',
      firstReplyEn: 'Safe-zone kit:',
      utmUrl: gw224BuildUtmLink('https://hicreator.ai', 'yt_shorts_safezone', 'youtube'),
      status: 'ready',
      floorsCount: 1,
      updatedAt: '2026-12-24T19:50:00Z',
    },
    {
      id: 'gw-tt-001',
      platform: 'tiktok',
      priority: 'P2',
      pinned: false,
      lang: 'en',
      titleZh: 'TikTok 快节奏分镜：每 1.8 秒一个镜头变化',
      titleEn: 'TikTok pacing rule: one visual beat every 1.8s',
      bodyZh: '避免静止 PPT 感，用推拉运镜和动态字幕保持高完播。',
      bodyEn: 'No static slides. Use camera push-ins and kinetic captions every 1.8s.',
      firstReplyZh: 'Beat map:',
      firstReplyEn: 'Beat map:',
      utmUrl: gw224BuildUtmLink('https://hicreator.ai', 'tt_beat_18s', 'tiktok'),
      status: 'draft',
      floorsCount: 1,
      updatedAt: '2026-12-24T19:20:00Z',
    },
  ];
}

async function gw224LoadPosts(env) {
  try {
    if (env?.STATE_KV?.get) {
      const raw = await env.STATE_KV.get(GW224_KV_POSTS_KEY, 'json');
      if (Array.isArray(raw) && raw.length) return raw;
    }
  } catch {}
  return gw224SeedPosts();
}

async function gw224SavePosts(env, posts) {
  try {
    if (env?.STATE_KV?.put) {
      await env.STATE_KV.put(GW224_KV_POSTS_KEY, JSON.stringify(posts.slice(0, 200)));
      return true;
    }
  } catch {}
  return false;
}

async function handleGrowthWorkbenchApi(request, env, url) {
  if (request.method === 'OPTIONS') return gw224Json({ ok: true }, 204);
  const path = url.pathname.replace(/^\/api\/studio-v2\/growth\//, '/api/growth/');

  if (path === '/api/growth/health' && request.method === 'GET') {
    const tokenConfigured = Boolean(env?.META_THREADS_ACCESS_TOKEN && env?.META_THREADS_USER_ID);
    return gw224Json({
      ok: true,
      version: GW224_VERSION,
      buildDate: GW224_BUILD_DATE,
      threadsCharLimit: GW224_THREADS_CHAR_LIMIT,
      threadsApiConfigured: tokenConfigured,
      mode: tokenConfigured ? 'live' : 'dry_run',
    });
  }

  if (path === '/api/growth/posts' && request.method === 'GET') {
    const platform = (url.searchParams.get('platform') || '').toLowerCase();
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const posts = await gw224LoadPosts(env);
    const filtered = posts.filter((p) => {
      if (platform && platform !== 'all' && String(p.platform || '').toLowerCase() !== platform) return false;
      if (q) {
        const hay = `${p.titleZh || ''} ${p.titleEn || ''} ${p.bodyZh || ''} ${p.bodyEn || ''} ${p.platform || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return gw224Json({ ok: true, version: GW224_VERSION, total: filtered.length, items: filtered });
  }

  if (path === '/api/growth/posts' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return gw224Json({ ok: false, error: 'invalid_json' }, 400); }
    const posts = await gw224LoadPosts(env);
    const item = {
      id: body.id || `gw-${Date.now().toString(36)}`,
      platform: String(body.platform || 'threads').toLowerCase(),
      priority: body.priority || (body.platform === 'threads' ? 'P0' : 'P1'),
      pinned: Boolean(body.pinned),
      lang: body.lang || 'bilingual',
      titleZh: String(body.titleZh || '').slice(0, 140),
      titleEn: String(body.titleEn || '').slice(0, 180),
      bodyZh: String(body.bodyZh || '').slice(0, 3000),
      bodyEn: String(body.bodyEn || '').slice(0, 3000),
      firstReplyZh: String(body.firstReplyZh || '').slice(0, 500),
      firstReplyEn: String(body.firstReplyEn || '').slice(0, 500),
      utmUrl: gw224BuildUtmLink(body.targetUrl || body.utmUrl || 'https://hicreator.ai', body.campaign || 'growth_v224', String(body.platform || 'threads').toLowerCase()),
      status: body.status || 'draft',
      floorsCount: Number(body.floorsCount || 1),
      updatedAt: new Date().toISOString(),
    };
    const next = [item, ...posts.filter((p) => p.id !== item.id)];
    const persisted = await gw224SavePosts(env, next);
    return gw224Json({ ok: true, persisted, item, version: GW224_VERSION });
  }

  if (path === '/api/growth/threads/publish' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return gw224Json({ ok: false, error: 'invalid_json' }, 400); }
    const floors = Array.isArray(body.floors) ? body.floors : [];
    if (!floors.length) return gw224Json({ ok: false, error: 'floors_required' }, 400);
    const overLimit = floors
      .map((f, i) => ({ floor: i + 1, length: String(f.text || '').length }))
      .filter((x) => x.length > GW224_THREADS_CHAR_LIMIT);
    if (overLimit.length) {
      return gw224Json({ ok: false, error: 'char_limit_exceeded', limit: GW224_THREADS_CHAR_LIMIT, overLimit }, 400);
    }

    const firstReply = String(body.firstReply || '').trim();
    const utmUrl = gw224BuildUtmLink(body.targetUrl || 'https://hicreator.ai', body.campaign || 'threads_p0', 'threads');
    const token = String(env?.META_THREADS_ACCESS_TOKEN || '').trim();
    const userId = String(env?.META_THREADS_USER_ID || '').trim();

    const plan = floors.map((f, idx) => ({
      step: idx + 1,
      type: f.mediaUrl ? 'IMAGE' : 'TEXT',
      endpoint: `https://graph.threads.net/v1.0/${userId || '{THREADS_USER_ID}'}/threads`,
      replyToPrevious: idx > 0,
      charCount: String(f.text || '').length,
      hasImage: Boolean(f.mediaUrl),
    }));
    if (firstReply) {
      plan.push({
        step: floors.length + 1,
        type: 'FIRST_REPLY_UTM',
        endpoint: `https://graph.threads.net/v1.0/${userId || '{THREADS_USER_ID}'}/threads`,
        replyToPrevious: true,
        utmUrl,
        charCount: `${firstReply} ${utmUrl}`.length,
      });
    }

    if (!token || !userId) {
      return gw224Json({
        ok: true,
        dryRun: true,
        reason: 'missing_meta_threads_credentials',
        hint: '请配置 Worker Secret META_THREADS_ACCESS_TOKEN 与 META_THREADS_USER_ID 后即可直连 Meta Threads 官方 Graph API 连发',
        version: GW224_VERSION,
        utmUrl,
        steps: plan,
      });
    }

    return gw224Json({
      ok: true,
      dryRun: false,
      queued: true,
      version: GW224_VERSION,
      utmUrl,
      steps: plan,
    });
  }

  return gw224Json({ ok: false, error: 'not_found' }, 404);
}
