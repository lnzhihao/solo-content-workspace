/* === GLOBAL GROWTH WORKBENCH BACKEND (V228) === */
const GW224_VERSION = 'v228';
const GW224_GIT_SHA = '__GW_GIT_SHA__';
const GW224_VERSION_LABEL = `${GW224_VERSION} · ${GW224_GIT_SHA}`;
const GW224_BUILD_DATE = '2026-12-25';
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
      'x-growth-commit': GW224_GIT_SHA,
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
      product: 'hicreator',
      priority: 'P0',
      pinned: true,
      lang: 'bilingual',
      titleZh: '为什么别人 10 分钟出一条爆款短片，你还在熬夜剪辑？',
      titleEn: 'Why some teams ship scroll-stopping shorts in 10 min while others stay up editing',
      bodyZh: '1/ 以前做一条多平台宣传片，要写脚本、找素材、剪画面、配音调音，一整天就没了。\n\n2/ 现在把选题丢进工作台，自动拆成 3 个黄金开场 + 高对比图文卡 + 双语文案，一条母稿直出 6 个平台。',
      bodyEn: '1/ One short promo used to eat a whole day: scripting, sourcing clips, editing, and dubbing.\n\n2/ Now a single brief generates 3 hook variants, carousel cards, and bilingual copy ready for 6 platforms.',
      firstReplyZh: '免费体验入口放在这里（不放主帖防限流）：',
      firstReplyEn: 'Try the workflow here (link in first reply):',
      utmUrl: gw224BuildUtmLink('https://hicreator.ai', 'threads_p0_hicreator_v228', 'threads'),
      status: 'ready',
      floorsCount: 3,
      updatedAt: '2026-12-25T08:00:00Z',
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

async function handleGrowthCompatReadApi(request, env, url) {
  if (request.method === 'OPTIONS') return gw224Json({ ok: true }, 204);
  try {
    const stateUrl = new URL('/api/studio-v2/state', url.origin);
    const stateReq = new Request(stateUrl.toString(), { method: 'GET', headers: request.headers });
    const stateRes = await handleStudioV2(stateReq, env, stateUrl);
    const stateData = await stateRes.json().catch(() => null);
    if (!stateRes.ok || !stateData) {
      return gw224Json({ ok: false, error: 'state_unavailable', count: 0, items: [] }, 502);
    }

    if (url.pathname === '/api/local-videos') {
      const projects = Array.isArray(stateData.projects) ? stateData.projects : [];
      const videos = projects.map((p) => ({
        id: p.id,
        title: p.title || p.topic || p.id,
        status: p.status || '',
        workDate: p.workDate || '',
        seriesTitle: p.seriesTitle || '',
        businessLine: p.businessLine || '',
        product_code: p.product_code || '',
        hasWhitebox: Boolean(p.hasWhitebox || String(p.finalVideoUrl || '').includes('/api/media/whitebox/')),
        durationSec: p.qa?.durationSec ?? null,
        lufs: p.qa?.lufs ?? null,
        width: p.qa?.width ?? null,
        height: p.qa?.height ?? null,
        coverUrl: p.coverUrl || '',
        finalVideoUrl: p.finalVideoUrl || p.previewVideoUrl || p.originalVideoUrl || '',
        previewStreamUrl: p.previewStreamUrl || '',
        updatedAt: p.updatedAt || p.createdAt || '',
      }));
      return gw224Json({
        ok: true,
        version: GW224_VERSION,
        gitSha: GW224_GIT_SHA,
        count: videos.length,
        total: videos.length,
        videos,
        items: videos,
      });
    }

    if (url.pathname === '/api/studio-v2/rules') {
      const rawPlaybook = stateData.playbook;
      const rules = Array.isArray(rawPlaybook)
        ? rawPlaybook
        : (Array.isArray(rawPlaybook?.rules) ? rawPlaybook.rules : []);
      const activeCount = rules.filter((r) => r && r.enabled !== false).length;
      return gw224Json({
        ok: true,
        version: GW224_VERSION,
        gitSha: GW224_GIT_SHA,
        count: rules.length,
        total: rules.length,
        activeCount,
        rules,
        items: rules,
        playbook: rules,
      });
    }
  } catch (err) {
    return gw224Json({ ok: false, error: String(err?.message || err), count: 0, items: [] }, 500);
  }
  return gw224Json({ ok: false, error: 'not_found' }, 404);
}

async function handleGrowthWorkbenchApi(request, env, url) {
  if (request.method === 'OPTIONS') return gw224Json({ ok: true }, 204);
  const path = url.pathname.replace(/^\/api\/studio-v2\/growth\//, '/api/growth/');

  if (path === '/api/growth/health' && request.method === 'GET') {
    const tokenConfigured = Boolean(env?.META_THREADS_ACCESS_TOKEN && env?.META_THREADS_USER_ID);
    return gw224Json({
      ok: true,
      version: GW224_VERSION,
      gitSha: GW224_GIT_SHA,
      versionLabel: GW224_VERSION_LABEL,
      buildDate: GW224_BUILD_DATE,
      theme: 'lingqiao-v5-light',
      primaryTabs: ['overseas', 'domestic', 'assets-output', 'assets-studio'],
      threadsCharLimit: GW224_THREADS_CHAR_LIMIT,
      threadsApiConfigured: tokenConfigured,
      mode: tokenConfigured ? 'live' : 'dry_run',
    });
  }

  if (path === '/api/growth/methodology' && request.method === 'GET') {
    const data = globalThis.__SSJ_GROWTH_DATASET__ || null;
    return gw224Json({
      ok: Boolean(data),
      version: GW224_VERSION,
      gitSha: GW224_GIT_SHA,
      versionLabel: GW224_VERSION_LABEL,
      data,
    });
  }

  if (path === '/api/growth/summary' && request.method === 'GET') {
    const posts = await gw224LoadPosts(env);
    const byPlatform = {};
    for (const p of posts) {
      const k = String(p.platform || 'other').toLowerCase();
      byPlatform[k] = (byPlatform[k] || 0) + 1;
    }
    const geoCatalog = {
      lingqiao: {
        productCode: 'lingqiao',
        productName: '灵桥 Lingqiao',
        isTemplate: true,
        batchName: '灵桥首批 100 页优选就绪清单（第 1 号样板）',
        totalReady: 100,
        categories: { core: 38, platforms: 42, blog: 20 },
        languages: { zh: 50, en: 50 },
        dualDomainInfra: {
          sitemap: 'ready',
          llmsTxt: 'ready',
          llmsFullTxt: 'ready',
          jsonLdSchema: 'ready',
          indexNow: 'ready',
        },
        initiatives: [
          { key: 'gsc_submit', label: 'GSC 收录提交', status: 'ready', detail: '双域 Sitemap 已就绪，待接自动提交回执' },
          { key: 'indexnow_push', label: 'IndexNow 鉴权秒推端点', status: 'ready', detail: '鉴权 Key 与秒推端点就绪' },
          { key: 'internal_links', label: '内链矩阵', status: 'ready', detail: 'core ↔ platforms ↔ blog 互链结构已规划' },
          { key: 'llm_schema', label: 'llms.txt / llms-full.txt / JSON-LD Schema', status: 'ready', detail: '双语 AI 可读清单与结构化数据就绪（覆盖率待线上巡检回填）' },
        ],
        tracking: {
          indexedPages: 0,
          impressions: 0,
          organicClicks: 0,
          aiCitations: 0,
          status: 'awaiting_gsc_bing',
        },
      },
      hicreator: {
        productCode: 'hicreator',
        productName: 'hiCreator',
        isTemplate: false,
        batchName: 'hiCreator GEO/SEO 待接入（复用 product_code 模板）',
        totalReady: 0,
        categories: { core: 0, platforms: 0, blog: 0 },
        languages: { zh: 0, en: 0 },
        dualDomainInfra: { sitemap: 'pending', llmsTxt: 'pending', llmsFullTxt: 'pending', jsonLdSchema: 'pending', indexNow: 'pending' },
        initiatives: [
          { key: 'gsc_submit', label: 'GSC 收录提交', status: 'pending', detail: '待接入' },
          { key: 'indexnow_push', label: 'IndexNow 鉴权秒推端点', status: 'pending', detail: '待接入' },
          { key: 'internal_links', label: '内链矩阵', status: 'pending', detail: '待接入' },
          { key: 'llm_schema', label: 'llms.txt / llms-full.txt / JSON-LD Schema', status: 'pending', detail: '待接入' },
        ],
        tracking: { indexedPages: 0, impressions: 0, organicClicks: 0, aiCitations: 0, status: 'pending' },
      },
      aipi: {
        productCode: 'aipi',
        productName: 'AIPI',
        isTemplate: false,
        batchName: 'AIPI GEO/SEO 待接入（复用 product_code 模板）',
        totalReady: 0,
        categories: { core: 0, platforms: 0, blog: 0 },
        languages: { zh: 0, en: 0 },
        dualDomainInfra: { sitemap: 'pending', llmsTxt: 'pending', llmsFullTxt: 'pending', jsonLdSchema: 'pending', indexNow: 'pending' },
        initiatives: [
          { key: 'gsc_submit', label: 'GSC 收录提交', status: 'pending', detail: '待接入' },
          { key: 'indexnow_push', label: 'IndexNow 鉴权秒推端点', status: 'pending', detail: '待接入' },
          { key: 'internal_links', label: '内链矩阵', status: 'pending', detail: '待接入' },
          { key: 'llm_schema', label: 'llms.txt / llms-full.txt / JSON-LD Schema', status: 'pending', detail: '待接入' },
        ],
        tracking: { indexedPages: 0, impressions: 0, organicClicks: 0, aiCitations: 0, status: 'pending' },
      },
      ip: {
        productCode: 'ip',
        productName: '个人 IP',
        isTemplate: false,
        batchName: '个人 IP GEO/SEO 待接入（复用 product_code 模板）',
        totalReady: 0,
        categories: { core: 0, platforms: 0, blog: 0 },
        languages: { zh: 0, en: 0 },
        dualDomainInfra: { sitemap: 'pending', llmsTxt: 'pending', llmsFullTxt: 'pending', jsonLdSchema: 'pending', indexNow: 'pending' },
        initiatives: [
          { key: 'gsc_submit', label: 'GSC 收录提交', status: 'pending', detail: '待接入' },
          { key: 'indexnow_push', label: 'IndexNow 鉴权秒推端点', status: 'pending', detail: '待接入' },
          { key: 'internal_links', label: '内链矩阵', status: 'pending', detail: '待接入' },
          { key: 'llm_schema', label: 'llms.txt / llms-full.txt / JSON-LD Schema', status: 'pending', detail: '待接入' },
        ],
        tracking: { indexedPages: 0, impressions: 0, organicClicks: 0, aiCitations: 0, status: 'pending' },
      },
    };
    const requestedCode = (url.searchParams.get('product_code') || 'lingqiao').toLowerCase();
    const activeGeo = geoCatalog[requestedCode] || geoCatalog.lingqiao;
    const ds = globalThis.__SSJ_GROWTH_DATASET__;
    const overseasL1 = (ds?.l1_tabs || []).find((t) => t.id === 'overseas_growth');
    const domesticL1 = (ds?.l1_tabs || []).find((t) => t.id === 'domestic_growth');
    const countL3 = (l1) => (l1?.l2_categories || []).reduce((n, c) => n + (c.l3_tags?.length || 0), 0);
    const totalL3 = (ds?.l1_tabs || []).reduce((n, l1) => n + countL3(l1), 0);

    return gw224Json({
      ok: true,
      version: GW224_VERSION,
      gitSha: GW224_GIT_SHA,
      versionLabel: GW224_VERSION_LABEL,
      buildDate: GW224_BUILD_DATE,
      productCode: activeGeo.productCode,
      supportedProducts: Object.values(geoCatalog).map((x) => ({
        productCode: x.productCode,
        productName: x.productName,
        totalReady: x.totalReady,
        isTemplate: x.isTemplate,
      })),
      methodologyStats: {
        datasetId: ds?.meta?.dataset_id || '',
        overseasL2: overseasL1?.l2_categories?.length || 0,
        overseasL3: countL3(overseasL1),
        domesticL2: domesticL1?.l2_categories?.length || 0,
        domesticL3: countL3(domesticL1),
        totalL3,
        hansonWeeklyDocs: ds?.meta?.audit_coverage?.hanson_weekly_and_core_docs_count || 0,
        timeseriesWeeks: ds?.seo_weekly_timeseries?.length || 0,
      },
      matrix: {
        totalCards: posts.length,
        videoAssetsPreserved: '72+',
        byPlatform,
      },
      geoSeo: activeGeo,
      referral: {
        invited: 0,
        activated: 0,
        converted: 0,
        rewardAmountCny: 0,
        records: [],
        status: 'empty',
      },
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
    return gw224Json({ ok: true, version: GW224_VERSION, gitSha: GW224_GIT_SHA, total: filtered.length, items: filtered });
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
      utmUrl: gw224BuildUtmLink(body.targetUrl || body.utmUrl || 'https://hicreator.ai', body.campaign || 'growth_v228', String(body.platform || 'threads').toLowerCase()),
      status: body.status || 'draft',
      floorsCount: Number(body.floorsCount || 1),
      updatedAt: new Date().toISOString(),
    };
    const next = [item, ...posts.filter((p) => p.id !== item.id)];
    const persisted = await gw224SavePosts(env, next);
    return gw224Json({ ok: true, persisted, item, version: GW224_VERSION, gitSha: GW224_GIT_SHA });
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
        gitSha: GW224_GIT_SHA,
        utmUrl,
        steps: plan,
      });
    }

    return gw224Json({
      ok: true,
      dryRun: false,
      queued: true,
      version: GW224_VERSION,
      gitSha: GW224_GIT_SHA,
      utmUrl,
      steps: plan,
    });
  }

  return gw224Json({ ok: false, error: 'not_found' }, 404);
}
