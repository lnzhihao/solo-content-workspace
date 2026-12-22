import test from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import {
  FEAT77_WORKER_PATCH_MARKER,
  FEAT77_UI_PATCH_MARKER,
  projectToStudioV2Lite,
  patchLiveWorkerFeat77Backend,
  patchStudioUnifiedFeat77Html,
  patchLiveWorkerFeat77
} from '../src/domain/feat77-ui-perf-patch.mjs';
import {
  DEFAULT_PREVIEW_BITRATE_THRESHOLD_MBPS,
  DEFAULT_PREVIEW_MAXRATE_KBPS,
  DEFAULT_PREVIEW_BUFSIZE_KBPS,
  buildPreviewTranscodeArgs,
  shouldGeneratePreviewStream
} from '../src/domain/video-faststart-preview.mjs';
import { buildStudioV2Payload } from '../scripts/upload-studio-v2.mjs';

function makeHeavyProject(i) {
  return {
    id: `proj_${i}`,
    title: `测试成片 #${i}`,
    topic: `测试主题 ${i}`,
    batchTag: 'STORY',
    contentCategory: 'healing_anime',
    productionTool: 'gemini',
    accountId: 'ai_story_club',
    accountName: 'AI故事会',
    aspectRatio: i % 3 === 0 ? '16:9' : '9:16',
    commerceHook: i % 10 === 0 ? 'hiCreator 品牌植入推荐' : '',
    seriesKey: 'pure_2d_animal',
    seriesTitle: '纯2D动物动画',
    episodeNumber: i + 1,
    hasHiCreatorAd: i % 10 === 0,
    originSource: i === 0 ? 'feishu_topic' : 'self_generated',
    feishuTopicId: i === 0 ? 'omt_123456' : '',
    status: 'completed',
    track: 'A',
    remakeStrategy: 'original_remake',
    audioMode: 'voiceover',
    finalDriveId: `FINAL_DRIVE_${String(i).padStart(12, '0')}`,
    previewDriveId: `PREV_DRIVE_${String(i).padStart(12, '0')}`,
    coverDriveId: `COV_DRIVE_${String(i).padStart(12, '0')}`,
    finalVideoUrl: `/api/media/gdrive-stream/FINAL_DRIVE_${String(i).padStart(12, '0')}`,
    previewVideoUrl: `/api/media/gdrive-stream/PREV_DRIVE_${String(i).padStart(12, '0')}`,
    previewStreamUrl: `/api/media/gdrive-stream/PREV_DRIVE_${String(i).padStart(12, '0')}`,
    coverUrl: `/api/media/gdrive-thumb/COV_DRIVE_${String(i).padStart(12, '0')}`,
    cloudSync: {
      finalDriveId: `FINAL_DRIVE_${String(i).padStart(12, '0')}`,
      previewDriveId: `PREV_DRIVE_${String(i).padStart(12, '0')}`,
      coverDriveId: `COV_DRIVE_${String(i).padStart(12, '0')}`,
      finalStreamUrl: `/api/media/gdrive-stream/FINAL_DRIVE_${String(i).padStart(12, '0')}`,
      previewStreamUrl: `/api/media/gdrive-stream/PREV_DRIVE_${String(i).padStart(12, '0')}`,
      coverStreamUrl: `/api/media/gdrive-thumb/COV_DRIVE_${String(i).padStart(12, '0')}`,
      extraBlob: 'x'.repeat(600)
    },
    qa: { durationSec: 45, width: 1080, height: 1920, extraReport: 'y'.repeat(200) },
    directorPlan: { hook: '开场钩子', coreConflict: '核心冲突', twist: '反转', aestheticCore: '自然电影光影', longNotes: 'z'.repeat(600) },
    styleBible: { palette: 'warm', detail: 's'.repeat(300) },
    characters: [{ name: '米柑', role: '主角', visualAnchor: '橘猫', anchorDriveId: 'CHAR_123456789012345' }],
    shots: Array.from({ length: 10 }, (_, k) => ({
      index: k + 1,
      durationSec: 4,
      subject: `镜头${k + 1}主体`,
      action: `动作描述 ${'a'.repeat(180)}`,
      dialogue: `台词 ${'b'.repeat(80)}`
    })),
    montageEdl: { totalShots: 10, shots: Array.from({ length: 10 }, (_, k) => ({ idx: k, note: 'm'.repeat(100) })) },
    logs: Array.from({ length: 8 }, (_, k) => `log entry ${k} ${'l'.repeat(100)}`),
    stepDiagnostics: { step1: { status: 'ok', detail: 'd'.repeat(200) } },
    reviewNote: 'n'.repeat(200),
    createdAt: '2026-12-22T10:00:00.000Z',
    updatedAt: '2026-12-22T10:30:00.000Z'
  };
}

function makeMockWorkerBackend() {
  return `
  async function handleStudioV2(request, env, url) {
    const route = url.pathname.slice('/api/studio-v2'.length) || '/';

    if (route === '/state' && request.method === 'GET') {
      const state = await studioV2ReadState(env);
      const batchTagParam = studioV2TrimStr(url.searchParams.get('batchTag') || '', 20);
      const filterTag = batchTagParam && !/^all$/i.test(batchTagParam)
        ? studioV2NormalizeBatchTag(batchTagParam)
        : '';
      const catParam = studioV2TrimStr(url.searchParams.get('contentCategory') || '', 40);
      const filterCategory = catParam && !/^all$/i.test(catParam)
        ? studioV2NormalizeContentCategory(catParam)
        : '';
      const toolParam = studioV2TrimStr(url.searchParams.get('productionTool') || '', 40);
      const filterTool = toolParam && !/^all$/i.test(toolParam)
        ? studioV2NormalizeProductionTool(toolParam)
        : '';
      let projects = state.projects;
      if (filterTag) projects = projects.filter(p => p.batchTag === filterTag);
      if (filterCategory) projects = projects.filter(p => p.contentCategory === filterCategory);
      if (filterTool) projects = projects.filter(p => p.productionTool === filterTool);
      const sortedProjects = [...projects].sort(studioV2CompareProjects);
      const { batchMetrics, categoryCounts, toolCounts, originCounts, v1VsV2Diff } = studioV2ComputeMetrics(state);
      return response({
        ok: true,
        updatedAt: state.updatedAt || new Date().toISOString(),
        batchTag: filterTag || 'all',
        contentCategory: filterCategory || 'all',
        productionTool: filterTool || 'all',
        projects: sortedProjects,
        totalProjects: state.projects.length,
        playbook: state.playbook,
        batchMetrics,
        categoryCounts,
        toolCounts,
        originCounts,
        v1VsV2Diff,
        recentEvents: state.recentEvents,
        v1Postmortem: state.v1Postmortem
      });
    }

    if (route === '/sync' && request.method === 'POST') {
      return response({ ok: true });
    }
  }`;
}

function makeMockStudioHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>随手记 · AI 编导工坊</title>
  <style>
    .studio-shell { display: grid; }
  </style>
</head>
<body>
  <div class="studio-shell" id="studio-shell">
    <main class="studio-main">
      <section class="view-pane" id="view-review" data-view="review">
        <div class="hero-kpi-ribbon" id="hero-kpi-ribbon">
          <button type="button" class="hero-kpi-card is-clickable" id="kpi-hicreator-card">
            <span class="hero-kpi-sub" id="kpi-hicreator-sub">点击一键筛选软广成片</span>
          </button>
          <button type="button" class="hero-kpi-card is-clickable" id="kpi-bench-card">
            <strong class="hero-kpi-val" id="kpi-bench-count">47,002 条</strong>
          </button>
        </div>
        <div class="top-filter-bar" id="top-review-filters">
          <div class="top-filter-primary">
            <div class="filter-row" id="status-filter-row">
              <button type="button" class="filter-chip" data-status="pending"><span>⏳ 待批改</span><span class="chip-cnt" id="cnt-status-pending">0</span></button>
              <button type="button" class="filter-chip" data-status="approved"><span>✅ 已通过</span><span class="chip-cnt" id="cnt-status-approved">0</span></button>
              <button type="button" class="filter-chip active" data-status="all"><span>全部成片</span><span class="chip-cnt" id="cnt-status-all">0</span></button>
              <button type="button" class="filter-chip" data-status="rework"><span>✎ 待返修</span><span class="chip-cnt" id="cnt-status-rework">0</span></button>
              <button type="button" class="filter-chip is-consumption-chip" id="quick-consumption-btn" title="接口消耗看板"><span>📊 接口消耗看板</span></button>
            </div>
            <div class="top-filter-search-wrap">
              <input type="search" class="input" id="project-search" placeholder="搜索..." aria-label="搜索成片">
              <details class="sidebar-internal-details internal-only" id="internal-tool-details">
                <summary><span>按制作引擎筛选（内部）</span><span>▾</span></summary>
              </details>
            </div>
          </div>
          <div class="top-filter-secondary">
            <div class="top-filter-group"><span class="filter-label">来源</span></div>
          </div>
          <div class="top-filter-series" id="series-filter-section" hidden></div>
        </div>
        <div class="timeline-jump-bar" id="timeline-jump-bar" hidden></div>
        <div class="canvas-bar" id="canvas-bar">
          <a href="/portal" class="btn btn-xs portal-switch-pill" id="portal-switch-link" title="前往入口转换页">入口切换</a>
        </div>
      </section>
      <section class="view-pane" id="view-phone" data-view="phone" hidden>
        <label for="phone-video-select">选择待发成片（自动聚合本地 AI故事会 + 云端作品）</label>
        <img id="phone-screen-img" alt="手机实时画面" hidden>
      </section>
    </main>
  </div>
  <div id="upload-merge-modal" hidden>
    <form id="upload-merge-form">
      <label style="font-size:12.5px;font-weight:700;color:var(--muted);" for="um-category-select">一级分类 · 视频类型</label>
      <label style="font-size:12.5px;font-weight:700;color:var(--muted);" for="um-tool-select">二级分类 · 生产工具</label>
      <span style="font-size:12.5px;font-weight:700;color:var(--muted);">上传模式</span>
      <input type="file" class="input" id="um-video-files" accept=".mp4,.mov,video/mp4,video/quicktime" multiple>
      <input type="file" class="input" id="um-cover-file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp">
    </form>
  </div>
  <script>
    (() => {
      const state = {
        tab: 'review',
        visibleLimit: 36,
        studio: { projects: [], playbook: [], recentEvents: [], v1Postmortem: [] }
      };
      function switchTab(tab) {
        if (tab === 'consumption' && window.__renderConsumptionDashboard) { window.__renderConsumptionDashboard(); }
      }
      async function loadStudioState(silent = false) {
        const res = await fetch('/api/studio-v2/state', { cache: 'no-store' });
        const data = await res.json();
        state.studio.projects = data.projects;
      }

      function stepBadgeMeta(status) { return {}; }
      function buildProjectCardHtml(p) {
        const timeBadge = formatProjectTimeBadge(p);
        let statusPill = '<span class="card-pill card-pill-pending">待批改</span>';
        if (p.rev === 'rework') statusPill = '';
        else if (revStatus === 'rework') statusPill = '<span class="card-pill card-pill-rework">✎ 待返修</span>';
        return \`<div class="xhs-card">
          <span class="card-pill \${timeBadge.cls}">\${esc(timeBadge.text)}</span>
          <span class="xhs-meta-tag">\${esc(catInfo.label)}</span>
                <span style="overflow:hidden;text-overflow:ellipsis;">\${esc(series.label)}</span>
        </div>\`;
      }
      function renderReviewView() {
        const densityBtn = document.getElementById('density-toggle-btn');
        if (densityBtn) densityBtn.textContent = state.density === 'cozy' ? '密度：舒适' : '密度：高密';
        if (!list.length) {
        } else {
          const initialCount = Math.min(list.length, Math.max(36, state.visibleLimit));
          state.visibleLimit = initialCount;
          listEl.innerHTML = renderProjectListHtml(list, initialCount);
          if (sentinel) {
            sentinel.textContent = initialCount < list.length
              ? \`已加载 \${initialCount} / \${list.length} 条，向下滚动加载更多...\`
              : (list.length > 36 ? \`已加载全部 \${list.length} 条成片\` : '');
          }
          ensureGridObserver();
        }
      }
      function appendNextGridBatch() {
        const next = Math.min(latestFilteredList.length, prev + 24);
        if (next <= prev) return;
        state.visibleLimit = next;
        if (state.timelineMode) {
          listEl.innerHTML = renderProjectListHtml(latestFilteredList, next);
        } else {
          const sliceHtml = latestFilteredList.slice(prev, next).map(buildProjectCardHtml).join('');
          listEl.insertAdjacentHTML('beforeend', sliceHtml);
        }
        if (sentinel) {
          sentinel.textContent = next < latestFilteredList.length
            ? \`已加载 \${next} / \${latestFilteredList.length} 条，向下滚动加载更多...\`
            : (latestFilteredList.length > 36 ? \`已加载全部 \${latestFilteredList.length} 条成片\` : '');
        }
      }
      function releaseLightboxVideos() {
        const modal = document.getElementById('review-lightbox-modal');
        if (!modal) return;
        modal.querySelectorAll('video').forEach(v => {
          try {
            v.pause();
            v.removeAttribute('src');
            v.load();
          } catch { /* ignore */ }
        });
      }
      function openLightbox(id, opts = {}) {
        const modal = document.getElementById('review-lightbox-modal');
        if (modal) modal.hidden = false;
        renderLightbox();
      }
      function navigateLightbox(delta) {
        renderLightbox();
      }

      function getActiveLightboxVideo() { return null; }
      function renderLightbox() {
        const html = \`
          <div>\${usePreviewTrack ? '流畅审片首帧加载中...' : '边缘加速流首帧加载中...'}</div>
          <span>\${usePreviewTrack ? '⚡ 流畅审片流' : '⚡ 边缘缓存原流'}</span>
          <span id="lb-video-loader-text">\${usePreviewTrack ? '正在加载流畅预览版 (720p)...' : '正在加载原始高清流...'}</span>
                 </div>
          <button id="lb-quality-toggle-btn">\${usePreviewTrack ? '⚡ 流畅审片（点切原画）' : '🎞 原画直看（点切流畅）'}</button>
          <a>⬇ 原片无损下载</a>
          <div class="lb-panel-body">
            <details class="lb-drawer">
                <summary><span>📖 剧本亮点与分镜拆解</span></summary>
            </details>
            \${v1v2PairDrawerHtml}
            </div>
        \`;
        const trackLabel = usePreviewTrack ? '⚡ 流畅审片流' : '⚡ 边缘缓存原流';
        const hideLoader = () => { if (loader) loader.classList.add('is-hidden'); updateBuf(); };
        showLoader('视频流加载受阻，可点击下方原片无损下载或重试');
      }
      function renderEvolutionView() {
        const topDiff = Array.isArray(diff.topDifficulties) ? diff.topDifficulties : [];
        document.getElementById('evo-diff-count').textContent = \`\${topDiff.length} 类困难\`;
        document.getElementById('top-difficulties-box').innerHTML = topDiff.length
          ? topDiff.map(d => \`<span class="badge badge-warn">\${esc(d.tag)} · \${d.count}</span>\`).join('')
          : \`<span style="font-size:12.5px;color:var(--muted);">暂无困难标签统计</span>\`;
        const ruleHtml = \`<span class="badge">\${esc(r.category || 'director')}</span><span>\${r.appliesTo === 'A' ? '轨道 A' : (r.appliesTo === 'B' ? '轨道 B' : '全轨')}</span>\`;
        const delta = \`轨道 A \${m.all?.trackA || 0} · 轨道 B \${m.all?.trackB || 0}\`;
      }
      function startPhonePolling() {
        state.phone.pollTimer = setInterval(() => {
            if (state.tab === 'phone') refreshPhoneDevices(true);
          }, 3000);
      }
      function renderPhonePanel() {
        bridgeBadge.textContent = state.phone.bridgeOnline ? '● 本机桥接已就绪（插线即控）' : '○ 未连本机桥接 (127.0.0.1:18765)';
        hintEl.textContent = '请确认这台 Mac 已安装开机自启桥接服务 com.suishouji.phone-bridge（port 18765），且浏览器未屏蔽本地网络访问。';
        iosBadge.textContent = ios.daemonOnline ? (ios.xcodeInstalled ? 'iPhone: 真机驱动已就绪' : 'iPhone: 待装 Xcode 签名') : 'iPhone: 守护进程离线';
        listEl.innerHTML = '本机桥接 127.0.0.1:18765 暂未响应。如在远程电脑访问，请在连接手机的 Mac 上打开本网页。';
      }
      applySidebarState();
    })();
  </script>
  <script>
    (() => {
      function renderIsotropicChart(slotEl) {
        const W = 900;
        const H = W < 420 ? 190 : 220;
        const lbl = '周滚动已用 ' + agWk + '% (5h ' + ag5h + '%)';
      }
    })();
  </script>
</body>
</html>`;
}

test('projectToStudioV2Lite shrinks 62 heavy projects by >90% to well under 60KB while keeping all card & playback fields', () => {
  const heavyProjects = Array.from({ length: 62 }, (_, i) => makeHeavyProject(i));
  const fullPayload = {
    ok: true,
    updatedAt: '2026-12-22T11:00:00.000Z',
    projects: heavyProjects,
    totalProjects: 62,
    playbook: Array.from({ length: 18 }, (_, i) => ({ id: `r${i}`, title: `规则${i}`, rule: '规则内容' })),
    recentEvents: Array.from({ length: 60 }, (_, i) => ({ id: `e${i}`, title: `事件${i}`, detail: 'd'.repeat(120) }))
  };
  const litePayload = {
    ok: true,
    lite: true,
    updatedAt: fullPayload.updatedAt,
    projects: heavyProjects.map(projectToStudioV2Lite),
    totalProjects: 62,
    playbook: [],
    recentEvents: [],
    v1Postmortem: []
  };

  const fullBytes = Buffer.byteLength(JSON.stringify(fullPayload));
  const liteBytes = Buffer.byteLength(JSON.stringify(litePayload));
  assert.ok(fullBytes > 250_000, `expected heavy full payload, got ${fullBytes}`);
  assert.ok(liteBytes < 60_000, `expected lite payload < 60KB, got ${liteBytes}`);

  const p0 = litePayload.projects[0];
  assert.equal(p0.id, 'proj_0');
  assert.equal(p0.finalDriveId, 'FINAL_DRIVE_000000000000');
  assert.equal(p0.previewStreamUrl, undefined);
  assert.equal(p0.previewDriveId, 'PREV_DRIVE_000000000000');
  assert.equal(p0.coverDriveId, 'COV_DRIVE_000000000000');
  assert.equal(p0.qa.durationSec, 45);
  assert.equal(p0.shots, undefined);
  assert.equal(p0.montageEdl, undefined);
  assert.equal(p0.logs, undefined);
  assert.equal(p0._lite, 1);
});

test('patchLiveWorkerFeat77Backend adds ?lite=1, ?project=<id>, and GET /project/:id while keeping full /state compatible and idempotent', async () => {
  const patched = patchLiveWorkerFeat77Backend(makeMockWorkerBackend());
  assert.ok(patched.includes(FEAT77_WORKER_PATCH_MARKER));
  assert.equal(patchLiveWorkerFeat77Backend(patched), patched);

  const heavyProjects = Array.from({ length: 62 }, (_, i) => makeHeavyProject(i));
  const mockState = {
    updatedAt: '2026-12-22T11:30:00.000Z',
    projects: heavyProjects,
    playbook: [],
    recentEvents: Array.from({ length: 40 }, (_, i) => ({ id: `e${i}`, title: 'evt' })),
    v1Postmortem: [{ id: 'pm1', note: 'x' }]
  };

  // Evaluate handleStudioV2 in VM
  const fnCode = `
    const studioV2TrimStr = (s, n) => String(s || '').trim().slice(0, n);
    const studioV2NormalizeBatchTag = s => String(s || '').trim();
    const studioV2NormalizeContentCategory = s => String(s || '').trim();
    const studioV2NormalizeProductionTool = s => String(s || '').trim();
    const studioV2CompareProjects = () => 0;
    const studioV2ComputeMetrics = () => ({ batchMetrics: {}, categoryCounts: {}, toolCounts: {}, originCounts: {}, v1VsV2Diff: {} });
    const studioV2ReadState = async () => mockState;
    const response = (v, status = 200) => ({ status, body: v });
    ${patched}
    globalThis.__handleStudioV2 = handleStudioV2;
  `;
  const ctx = { mockState };
  new Script(fnCode).runInNewContext(ctx);

  // 1. Full state (no query params) -> returns full projects with shots
  const fullRes = await ctx.__handleStudioV2({ method: 'GET' }, {}, new URL('https://suishouji.wang/api/studio-v2/state'));
  assert.equal(fullRes.status, 200);
  assert.equal(fullRes.body.projects.length, 62);
  assert.ok(Array.isArray(fullRes.body.projects[0].shots));
  assert.equal(fullRes.body.lite, undefined);

  // 2. Lite state (?lite=1) -> < 60KB, strips shots/logs/montageEdl
  const liteRes = await ctx.__handleStudioV2({ method: 'GET' }, {}, new URL('https://suishouji.wang/api/studio-v2/state?lite=1'));
  assert.equal(liteRes.status, 200);
  assert.equal(liteRes.body.lite, true);
  assert.equal(liteRes.body.projects.length, 62);
  assert.equal(liteRes.body.projects[0].shots, undefined);
  assert.equal(liteRes.body.recentEvents.length, 0);
  const liteJsonBytes = Buffer.byteLength(JSON.stringify(liteRes.body));
  assert.ok(liteJsonBytes < 60_000, `lite JSON should be <60KB, got ${liteJsonBytes}`);

  // 3. On-demand single project detail via /project/:id and ?project=<id>
  const detailRes = await ctx.__handleStudioV2({ method: 'GET' }, {}, new URL('https://suishouji.wang/api/studio-v2/project/proj_5'));
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.body.project.id, 'proj_5');
  assert.equal(detailRes.body.project.shots.length, 10);

  const queryDetailRes = await ctx.__handleStudioV2({ method: 'GET' }, {}, new URL('https://suishouji.wang/api/studio-v2/state?project=proj_7'));
  assert.equal(queryDetailRes.status, 200);
  assert.equal(queryDetailRes.body.project.id, 'proj_7');
  assert.equal(queryDetailRes.body.project.shots.length, 10);

  const missingRes = await ctx.__handleStudioV2({ method: 'GET' }, {}, new URL('https://suishouji.wang/api/studio-v2/project/nonexistent'));
  assert.equal(missingRes.status, 404);
});

test('patchStudioUnifiedFeat77Html upgrades UI/UX/SWR/18-card-paging/video-cleanup cleanly and compiles with 0 JS syntax errors', () => {
  const html = makeMockStudioHtml();
  const patched = patchStudioUnifiedFeat77Html(html);

  assert.ok(patched.includes(FEAT77_UI_PATCH_MARKER));
  assert.ok(patched.includes("fetch('/api/studio-v2/state?lite=1'"));
  assert.ok(patched.includes('ssj_studio_lite_swr_v1'));
  assert.ok(patched.includes('/api/studio-v2/project/'));
  assert.ok(patched.includes('visibleLimit: 18'));
  assert.ok(patched.includes('id="toggle-more-filters-btn"'));
  assert.ok(patched.includes('id="review-more-filters"'));
  assert.ok(patched.includes('id="load-more-grid-btn"'));
  assert.ok(patched.includes('id="lb-video-retry-btn"'));
  assert.ok(patched.includes('正在加载流畅预览版 (720p)...'));
  assert.ok(patched.includes('⬇ 下载原片'));
  assert.ok(patched.includes("v.removeAttribute('src')"));
  assert.ok(patched.includes('Math.round(W * 0.28)'));
  assert.ok(patched.includes('5小时窗口 '));
  assert.ok(!patched.includes('47,002 条'));
  assert.ok(!patched.includes('守护进程离线'));

  // Compile both <script> blocks via node:vm Script
  const scripts = [...patched.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  assert.equal(scripts.length, 2);
  for (const s of scripts) {
    assert.doesNotThrow(() => new Script(s));
  }

  // Idempotent
  assert.equal(patchStudioUnifiedFeat77Html(patched), patched);

  // Full worker patch wraps all HTML keys
  const workerBundle = `${makeMockWorkerBackend()}\nconst ASSETS = {"/studio-unified.html":{"body":${JSON.stringify(html)},"type":"text/html"}};`;
  const fullWorkerPatched = patchLiveWorkerFeat77(workerBundle);
  assert.ok(fullWorkerPatched.includes(FEAT77_WORKER_PATCH_MARKER));
  assert.ok(fullWorkerPatched.includes(FEAT77_UI_PATCH_MARKER));
  assert.equal(patchLiveWorkerFeat77(fullWorkerPatched), fullWorkerPatched);
});

test('upload-studio-v2 and video-faststart-preview default to 720p ~1.3-1.5Mbps +faststart preview stream with --skip-preview support', () => {
  assert.equal(DEFAULT_PREVIEW_BITRATE_THRESHOLD_MBPS, 2.0);
  assert.equal(DEFAULT_PREVIEW_MAXRATE_KBPS, 1450);
  assert.equal(DEFAULT_PREVIEW_BUFSIZE_KBPS, 2900);
  assert.equal(shouldGeneratePreviewStream({ fileSizeBytes: 12_000_000, durationSec: 60 }), false);
  assert.equal(shouldGeneratePreviewStream({ fileSizeBytes: 25_000_000, durationSec: 60 }), true);

  const args = buildPreviewTranscodeArgs('in.mp4', 'out.mp4', { width: 1080, height: 1920 });
  assert.ok(args.includes('1450k'));
  assert.ok(args.includes('2900k'));
  assert.ok(args.includes('+faststart'));

  const payload = buildStudioV2Payload({
    title: '720p 预览测试',
    videoDriveId: 'ORIG_DRIVE_1234567890',
    previewDriveId: 'PREV_DRIVE_1234567890',
    coverDriveId: 'COV_DRIVE_1234567890'
  });
  assert.equal(payload.previewStreamUrl, '/api/media/gdrive-stream/PREV_DRIVE_1234567890');
  assert.equal(payload.previewVideoUrl, '/api/media/gdrive-stream/PREV_DRIVE_1234567890');
});
