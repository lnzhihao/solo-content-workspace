/**
 * #77 Suishouji Full-Site UI Polish + P0 Performance & Video Smoothness Patch (v212).
 *
 * Stacks cleanly and idempotently on top of v211 (fb7dde2):
 * 1. Backend:
 *    - GET /api/studio-v2/state?lite=1 (<60KB light payload; zero-param /api/studio-v2/state 100% preserved)
 *    - GET /api/studio-v2/project/:id & ?project=<id> on-demand full project detail endpoint
 * 2. Frontend:
 *    - localStorage SWR instant boot + ?lite=1 sync + 18-card first paint + click/scroll load more
 *    - On-demand project detail fetch on lightbox open/nav with memory cache (without resetting <video>)
 *    - Strict <video> cleanup (pause + removeAttribute('src') + load()) on switch/close/tab change
 *    - Clear 720p preview vs lossless original stream UI + real buffered progress + retry button
 *    - All-Tab UI/UX/Copy/Mobile 390px polish (Review collapsible secondary filters, clean cards,
 *      Consumption SVG aspect guard, Benchmarks shimmer skeleton, Evolution debug-leak cleanup + 0px overflow,
 *      Phone offline backoff + jargon cleanup, Chinese file picker in Upload/Merge modal)
 */

export const FEAT77_WORKER_PATCH_MARKER = '/* === FEAT77_UI_PERF_BACKEND_V212 === */';
export const FEAT77_UI_PATCH_MARKER = '/* === FEAT77_UI_PERF_UI_V212 === */';

/**
 * Pure helper mirroring the Worker's lite project projection for unit testing and reuse.
 */
export function projectToStudioV2Lite(p) {
  if (!p || typeof p !== 'object') return null;
  const slimReview = (rev) => {
    if (!rev || typeof rev !== 'object') return undefined;
    const out = {};
    if (rev.rating !== undefined) out.rating = rev.rating;
    if (rev.reviewer) out.reviewer = rev.reviewer;
    return Object.keys(out).length ? out : undefined;
  };

  const cs = p.cloudSync && typeof p.cloudSync === 'object' ? p.cloudSync : null;
  const finalDriveId = p.finalDriveId || cs?.finalDriveId || '';
  const coverDriveId = p.coverDriveId || cs?.coverDriveId || '';
  const previewDriveId = p.previewDriveId || cs?.previewDriveId || '';
  const isDefStream = (u, id) => Boolean(id && (!u || u.endsWith(`/api/media/gdrive-stream/${encodeURIComponent(id)}`)));
  const isDefThumb = (u, id) => Boolean(id && (!u || u.endsWith(`/api/media/gdrive-thumb/${encodeURIComponent(id)}`)));

  const rawFinalUrl = p.finalVideoUrl || cs?.finalStreamUrl || '';
  const rawCoverUrl = p.coverUrl || cs?.coverStreamUrl || '';
  const rawPreviewUrl = p.previewStreamUrl || p.previewVideoUrl || cs?.previewStreamUrl || '';

  const qa = p.qa && typeof p.qa === 'object' && Number(p.qa.durationSec) > 0
    ? { durationSec: Number(p.qa.durationSec) }
    : undefined;

  const hasHi = Boolean(
    p.hasHiCreatorAd === true || p.embedHiCreator === true ||
    /hicreator/i.test(`${p.commerceHook || ''} ${p.title || ''} ${p.topic || ''} ${p.publishCopy || ''}`)
  );

  const clips = Array.isArray(p.mergedClips) && p.mergedClips.length > 1
    ? p.mergedClips.map(c => ({
        ...(c?.driveId ? { driveId: c.driveId } : {}),
        ...(c?.streamUrl && !isDefStream(c.streamUrl, c?.driveId) ? { streamUrl: c.streamUrl } : {}),
        ...(Number(c?.durationSec) > 0 ? { durationSec: Number(c.durationSec) } : {})
      }))
    : undefined;

  const out = {
    id: p.id,
    title: p.title || '',
    batchTag: p.batchTag || 'STORY',
    contentCategory: p.contentCategory || '',
    productionTool: p.productionTool || '',
    ...(p.aspectRatio ? { aspectRatio: p.aspectRatio } : {}),
    ...(p.seriesKey ? { seriesKey: p.seriesKey } : {}),
    ...(p.seriesTitle ? { seriesTitle: p.seriesTitle } : {}),
    ...(p.episodeNumber ? { episodeNumber: p.episodeNumber } : {}),
    ...(hasHi ? { hasHiCreatorAd: true } : {}),
    ...(p.originSource && p.originSource !== 'self_generated' ? { originSource: p.originSource } : {}),
    ...(p.feishuTopicId ? { feishuTopicId: p.feishuTopicId } : {}),
    ...(clips ? { mergedClips: clips } : {}),
    ...(p.batchIndex ? { batchIndex: p.batchIndex } : {}),
    ...(p.sourceKey ? { sourceKey: p.sourceKey } : {}),
    status: p.status || 'completed',
    ...(p.track ? { track: p.track } : {}),
    ...(p.lipsyncProvider ? { lipsyncProvider: p.lipsyncProvider } : {}),
    ...(finalDriveId ? { finalDriveId } : {}),
    ...(previewDriveId ? { previewDriveId } : {}),
    ...(coverDriveId ? { coverDriveId } : {}),
    ...(rawFinalUrl && !isDefStream(rawFinalUrl, finalDriveId) ? { finalVideoUrl: rawFinalUrl } : {}),
    ...(rawPreviewUrl && !isDefStream(rawPreviewUrl, previewDriveId) ? { previewStreamUrl: rawPreviewUrl } : {}),
    ...(rawCoverUrl && !isDefThumb(rawCoverUrl, coverDriveId) ? { coverUrl: rawCoverUrl } : {}),
    ...(qa ? { qa } : {}),
    ...(p.aiAuditScore !== undefined && p.aiAuditScore !== null ? { aiAuditScore: p.aiAuditScore } : {}),
    ...(p.createdAt ? { createdAt: p.createdAt } : {}),
    ...(p.updatedAt ? { updatedAt: p.updatedAt } : {}),
    ...(p.workDate ? { workDate: p.workDate } : {}),
    ...(p.videoId ? { videoId: p.videoId } : {}),
    _lite: 1
  };
  const br = slimReview(p.bossReview);
  if (br) out.bossReview = br;
  const rv = slimReview(p.review);
  if (rv) out.review = rv;
  return out;
}

export const FEAT77_UI_PERF_CSS = `
    ${FEAT77_UI_PATCH_MARKER}
    /* === #77 Restrained UI Polish & Mobile Fixes (v212) === */
    :root {
      --radius-lg: 16px;
      --radius-md: 12px;
      --radius-sm: 8px;
      --border: #EAEAE5;
      --border-strong: #D6D6CE;
    }

    /* Cleaner compact module header */
    .studio-module-header {
      justify-content: space-between;
      padding: 12px 24px 0;
      min-height: 44px;
      border-bottom: 0;
      background: transparent;
    }
    .studio-module-pill {
      background: transparent;
      border: 0;
      padding: 0;
      font-size: 18px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #181816;
      box-shadow: none;
    }
    .studio-module-pill-dot {
      width: 7px;
      height: 7px;
      background: #1B6F3D;
    }
    .studio-module-sub {
      font-size: 12.5px;
      color: #7D7D76;
      font-weight: 450;
    }

    /* KPI Ribbon: tighter, quieter, no loud emoji boxes */
    .hero-kpi-ribbon {
      gap: 10px;
      margin-bottom: 12px;
    }
    .hero-kpi-card {
      padding: 12px 15px;
      border-radius: 14px;
      border: 1px solid #EAEAE5;
      background: #FFFFFF;
      box-shadow: 0 1px 2px rgba(24, 24, 22, 0.02);
    }
    .hero-kpi-card.is-clickable:hover {
      border-color: #C7D8CD;
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(24, 24, 22, 0.05);
    }
    .hero-kpi-icon {
      width: 32px;
      height: 32px;
      border-radius: 9px;
      background: #F4F5F2;
      font-size: 15px;
    }
    .hero-kpi-val {
      font-size: 20px;
      letter-spacing: -0.02em;
    }
    .hero-kpi-sub {
      font-size: 11.5px;
      color: #7D7D76;
    }

    /* Filter Bar: low noise, collapsible secondary filters */
    .top-filter-bar {
      padding: 10px 14px;
      border-radius: 14px;
      border: 1px solid #EAEAE5;
      background: #FFFFFF;
      box-shadow: 0 1px 2px rgba(24, 24, 22, 0.02);
      gap: 8px;
      margin-bottom: 12px;
    }
    .top-filter-primary {
      gap: 8px 12px;
    }
    .filter-chip {
      border: 1px solid #E6E6E0;
      background: #FFFFFF;
      color: #464641;
      padding: 5px 11px;
      font-size: 12.2px;
      font-weight: 550;
      border-radius: 999px;
      transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
    }
    .filter-chip:hover {
      background: #F5F5F1;
      border-color: #D2D2CA;
    }
    .filter-chip.active {
      background: #181816;
      border-color: #181816;
      color: #FFFFFF;
    }
    .filter-chip.is-new-chip:not(.active) {
      background: #F1FAF4;
      border-color: #CBE7D4;
      color: #166534;
    }
    #toggle-more-filters-btn[aria-expanded="true"] {
      background: #F2F2EE;
      border-color: #CFCFC7;
      color: #181816;
    }
    .review-more-filters {
      display: grid;
      gap: 8px;
      padding-top: 10px;
      margin-top: 4px;
      border-top: 1px solid #EFEFEA;
    }
    .review-more-filters[hidden] {
      display: none !important;
    }

    /* Review Cards: unobstructed 9:16 covers, clean metadata footer */
    .xhs-card {
      border: 1px solid #EAEAE5;
      border-radius: 14px;
      background: #FFFFFF;
      box-shadow: 0 1px 3px rgba(24, 24, 22, 0.03);
    }
    .xhs-card:hover {
      border-color: #C9D8CE;
      box-shadow: 0 8px 20px rgba(24, 24, 22, 0.07);
    }
    .xhs-card .card-bottom-left {
      display: none;
    }
    .xhs-card .card-top-left {
      top: 8px;
      left: 8px;
      gap: 4px;
    }
    .xhs-card .card-pill {
      font-size: 10.5px;
      padding: 2px 7px;
      backdrop-filter: blur(6px);
    }
    .xhs-card .card-pill-older,
    .xhs-card .card-pill-yesterday {
      background: rgba(24, 24, 22, 0.62);
      color: #F5F5F4;
    }
    .xhs-body {
      padding: 10px 11px 11px;
      gap: 5px;
    }
    .xhs-title {
      font-size: 13px;
      font-weight: 650;
      line-height: 1.38;
    }
    .xhs-meta {
      font-size: 11.5px;
      color: #6E6E68;
    }
    .xhs-hi-dot {
      display: inline-flex;
      align-items: center;
      padding: 1px 6px;
      border-radius: 999px;
      background: #FEF9E7;
      border: 1px solid #F2D27A;
      color: #92600A;
      font-size: 10.5px;
      font-weight: 650;
    }

    /* Sentinel load-more button */
    .grid-sentinel {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 18px 0 8px;
      color: #6E6E68;
      font-size: 12.5px;
    }

    /* Lightbox retry & loader polish */
    .lb-video-loader {
      gap: 10px;
    }
    .lb-video-retry-btn {
      margin-top: 4px;
      padding: 6px 14px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.28);
      background: rgba(255, 255, 255, 0.14);
      color: #FFFFFF;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .lb-video-retry-btn:hover {
      background: #1B6F3D;
      border-color: #4ADE80;
    }

    /* Benchmarks shimmer skeleton */
    @keyframes ssjShimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }
    .bench-cover {
      background: linear-gradient(110deg, #F0F3F1 8%, #E4EBE6 18%, #F0F3F1 33%);
      background-size: 200% 100%;
      animation: ssjShimmer 1.6s linear infinite;
    }
    .bench-cover.is-loaded {
      animation: none;
      background: #F4F7F5;
    }
    .bench-cover img {
      opacity: 0;
      transition: opacity 0.22s ease;
    }
    .bench-cover.is-loaded img {
      opacity: 1;
    }

    /* Evolution overflow & polish */
    #view-evolution,
    #view-evolution .kpi-grid,
    #view-evolution .evo-split,
    #view-evolution .card,
    #view-evolution .rule-meta-grid,
    #view-evolution .rule-submit-row,
    #view-evolution .rule-item,
    #view-evolution .event-item {
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
    }
    #view-evolution {
      overflow-x: clip;
    }
    #view-evolution .event-item,
    #view-evolution .rule-item {
      overflow-wrap: anywhere;
    }

    /* Phone console gentler device frame */
    #view-phone .phone-screen-stage {
      background: #1E2421;
      border: 1px solid #2F3833;
      border-radius: 22px;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
    }

    /* Upload/Merge custom Chinese file input */
    .um-file-box {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      padding: 8px 10px;
      border: 1px dashed #CFD9D2;
      border-radius: 12px;
      background: #FAFBFA;
      position: relative;
    }
    .um-file-box:hover {
      border-color: #1B6F3D;
      background: #F4FAF6;
    }
    .um-file-native {
      position: absolute;
      inset: 0;
      opacity: 0;
      width: 100%;
      height: 100%;
      cursor: pointer;
    }
    .um-file-trigger {
      display: inline-flex;
      align-items: center;
      padding: 5px 12px;
      border-radius: 999px;
      background: #181816;
      color: #FFFFFF;
      font-size: 12px;
      font-weight: 600;
      pointer-events: none;
    }
    .um-file-name {
      font-size: 12.2px;
      color: #5B7164;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: 1;
      min-width: 0;
      pointer-events: none;
    }

    /* Consumption chart non-stretched safeguard */
    #view-consumption .cs-chart-box svg {
      max-height: 290px;
    }

    @media (max-width: 760px) {
      .studio-module-header {
        display: none !important;
      }
      .hero-kpi-ribbon {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 8px !important;
      }
      .hero-kpi-card {
        padding: 10px 11px !important;
      }
      .hero-kpi-val {
        font-size: 17px !important;
      }
      .hero-kpi-icon {
        display: none !important;
      }
      .canvas-bar {
        gap: 8px;
      }
      #view-evolution .kpi-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 8px !important;
      }
      #view-evolution .evo-split,
      #view-evolution .rule-meta-grid,
      #view-evolution .rule-submit-row {
        grid-template-columns: minmax(0, 1fr) !important;
      }
      #view-benchmarks .bench-filters {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) !important;
      }
      #view-benchmarks #bench-q,
      #view-benchmarks #bench-platform,
      #view-benchmarks #bench-sort {
        max-width: 100% !important;
        width: 100% !important;
      }
    }
`;

/**
 * Patch live Worker JS backend for:
 *  - GET /api/studio-v2/state?lite=1 (<60KB)
 *  - GET /api/studio-v2/project/:id and ?project=<id>
 *  - Zero-param GET /api/studio-v2/state 100% preserved
 */
export function patchLiveWorkerFeat77Backend(sourceCode) {
  let out = String(sourceCode || '');
  if (out.includes(FEAT77_WORKER_PATCH_MARKER)) {
    return out;
  }

  const stateAnchorMatch = /\n[ \t]*if \(route === '\/state' && request\.method === 'GET'\) \{/.exec(out);
  if (!stateAnchorMatch) {
    throw new Error('patchLiveWorkerFeat77Backend: missing /state GET route anchor');
  }
  const sIdx = stateAnchorMatch.index + 1;
  const syncAnchorMatch = /\n[ \t]*if \(route === '\/sync' && request\.method === 'POST'\) \{/.exec(out.slice(sIdx));
  if (!syncAnchorMatch) {
    throw new Error('patchLiveWorkerFeat77Backend: missing /sync POST route anchor after /state');
  }
  const eIdx = sIdx + syncAnchorMatch.index;

  const backendReplacement = `  ${FEAT77_WORKER_PATCH_MARKER}
  const studioV2ProjectToLite = (p) => {
    if (!p || typeof p !== 'object') return null;
    const slimRev = (rev) => {
      if (!rev || typeof rev !== 'object') return undefined;
      const o = {};
      if (rev.rating !== undefined) o.rating = rev.rating;
      if (rev.reviewer) o.reviewer = rev.reviewer;
      return Object.keys(o).length ? o : undefined;
    };
    const cs = p.cloudSync && typeof p.cloudSync === 'object' ? p.cloudSync : null;
    const finalDriveId = p.finalDriveId || cs?.finalDriveId || '';
    const coverDriveId = p.coverDriveId || cs?.coverDriveId || '';
    const previewDriveId = p.previewDriveId || cs?.previewDriveId || '';
    const isDefStream = (u, id) => Boolean(id && (!u || u.endsWith(\`/api/media/gdrive-stream/\${encodeURIComponent(id)}\`)));
    const isDefThumb = (u, id) => Boolean(id && (!u || u.endsWith(\`/api/media/gdrive-thumb/\${encodeURIComponent(id)}\`)));
    const rawFinalUrl = p.finalVideoUrl || cs?.finalStreamUrl || '';
    const rawCoverUrl = p.coverUrl || cs?.coverStreamUrl || '';
    const rawPreviewUrl = p.previewStreamUrl || p.previewVideoUrl || cs?.previewStreamUrl || '';
    const qa = p.qa && typeof p.qa === 'object' && Number(p.qa.durationSec) > 0
      ? { durationSec: Number(p.qa.durationSec) }
      : undefined;
    const hasHi = Boolean(
      p.hasHiCreatorAd === true || p.embedHiCreator === true ||
      /hicreator/i.test(\`\${p.commerceHook || ''} \${p.title || ''} \${p.topic || ''} \${p.publishCopy || ''}\`)
    );
    const clips = Array.isArray(p.mergedClips) && p.mergedClips.length > 1
      ? p.mergedClips.map(c => ({
          ...(c?.driveId ? { driveId: c.driveId } : {}),
          ...(c?.streamUrl && !isDefStream(c.streamUrl, c?.driveId) ? { streamUrl: c.streamUrl } : {}),
          ...(Number(c?.durationSec) > 0 ? { durationSec: Number(c.durationSec) } : {})
        }))
      : undefined;
    const item = {
      id: p.id,
      title: p.title || '',
      batchTag: p.batchTag || 'STORY',
      contentCategory: p.contentCategory || '',
      productionTool: p.productionTool || '',
      ...(p.aspectRatio ? { aspectRatio: p.aspectRatio } : {}),
      ...(p.seriesKey ? { seriesKey: p.seriesKey } : {}),
      ...(p.seriesTitle ? { seriesTitle: p.seriesTitle } : {}),
      ...(p.episodeNumber ? { episodeNumber: p.episodeNumber } : {}),
      ...(hasHi ? { hasHiCreatorAd: true } : {}),
      ...(p.originSource && p.originSource !== 'self_generated' ? { originSource: p.originSource } : {}),
      ...(p.feishuTopicId ? { feishuTopicId: p.feishuTopicId } : {}),
      ...(clips ? { mergedClips: clips } : {}),
      ...(p.batchIndex ? { batchIndex: p.batchIndex } : {}),
      ...(p.sourceKey ? { sourceKey: p.sourceKey } : {}),
      status: p.status || 'completed',
      ...(p.track ? { track: p.track } : {}),
      ...(p.lipsyncProvider ? { lipsyncProvider: p.lipsyncProvider } : {}),
      ...(finalDriveId ? { finalDriveId } : {}),
      ...(previewDriveId ? { previewDriveId } : {}),
      ...(coverDriveId ? { coverDriveId } : {}),
      ...(rawFinalUrl && !isDefStream(rawFinalUrl, finalDriveId) ? { finalVideoUrl: rawFinalUrl } : {}),
      ...(rawPreviewUrl && !isDefStream(rawPreviewUrl, previewDriveId) ? { previewStreamUrl: rawPreviewUrl } : {}),
      ...(rawCoverUrl && !isDefThumb(rawCoverUrl, coverDriveId) ? { coverUrl: rawCoverUrl } : {}),
      ...(qa ? { qa } : {}),
      ...(p.aiAuditScore !== undefined && p.aiAuditScore !== null ? { aiAuditScore: p.aiAuditScore } : {}),
      ...(p.createdAt ? { createdAt: p.createdAt } : {}),
      ...(p.updatedAt ? { updatedAt: p.updatedAt } : {}),
      ...(p.workDate ? { workDate: p.workDate } : {}),
      ...(p.videoId ? { videoId: p.videoId } : {}),
      _lite: 1
    };
    const br = slimRev(p.bossReview);
    if (br) item.bossReview = br;
    const rv = slimRev(p.review);
    if (rv) item.review = rv;
    return item;
  };

  if (route === '/state' && request.method === 'GET') {
    const state = await studioV2ReadState(env);
    const projectParam = studioV2TrimStr(url.searchParams.get('project') || '', 120);
    if (projectParam) {
      const found = state.projects.find(p => p.id === projectParam);
      if (!found) {
        return response({ ok: false, error: 'NOT_FOUND', message: '未找到对应成片项目' }, 404);
      }
      return response({ ok: true, project: found, updatedAt: state.updatedAt || '' });
    }
    const isLite = ['1', 'true', 'yes'].includes(String(url.searchParams.get('lite') || '').trim().toLowerCase());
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
    if (isLite) {
      return response({
        ok: true,
        lite: true,
        updatedAt: state.updatedAt || new Date().toISOString(),
        batchTag: filterTag || 'all',
        contentCategory: filterCategory || 'all',
        productionTool: filterTool || 'all',
        projects: sortedProjects.map(studioV2ProjectToLite),
        totalProjects: state.projects.length,
        playbook: [],
        batchMetrics,
        categoryCounts,
        toolCounts,
        originCounts,
        v1VsV2Diff,
        recentEvents: [],
        v1Postmortem: []
      });
    }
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

  if ((route.startsWith('/project/') || route.startsWith('/projects/')) && !route.endsWith('/review') && request.method === 'GET') {
    const prefix = route.startsWith('/project/') ? '/project/' : '/projects/';
    const pid = studioV2TrimStr(decodeURIComponent(route.slice(prefix.length)), 120);
    if (!pid) return response({ ok: false, error: 'INVALID_ID', message: '缺少项目 ID' }, 400);
    const state = await studioV2ReadState(env);
    const found = state.projects.find(p => p.id === pid);
    if (!found) return response({ ok: false, error: 'NOT_FOUND', message: '未找到对应成片项目' }, 404);
    return response({ ok: true, project: found, updatedAt: state.updatedAt || '' });
  }`;

  out = out.slice(0, sIdx) + backendReplacement + out.slice(eIdx);
  return out;
}

/**
 * Patch Studio Unified HTML (/studio-unified.html, /index.html, /console.html, /admin.html)
 * with all #77 P0/P1 UI, Copy, Performance, SWR, On-demand detail, and Player cleanup fixes.
 */
export function patchStudioUnifiedFeat77Html(sourceHtml) {
  let html = String(sourceHtml || '');
  if (html.includes(FEAT77_UI_PATCH_MARKER)) {
    return html;
  }

  // 1. Inject CSS before first </style>
  const firstStyleClose = html.indexOf('</style>');
  if (firstStyleClose === -1) {
    throw new Error('patchStudioUnifiedFeat77Html: missing </style> anchor');
  }
  html = html.slice(0, firstStyleClose) + '\n' + FEAT77_UI_PERF_CSS + '\n  ' + html.slice(firstStyleClose);

  // 2. Refine Hero KPI Ribbon copy (prevent 47,002 -> 44,020 count flash, natural Chinese)
  html = html.replace(
    '<span class="hero-kpi-sub" id="kpi-hicreator-sub">点击一键筛选软广成片</span>',
    '<span class="hero-kpi-sub" id="kpi-hicreator-sub">点击筛选含品牌植入成片</span>'
  );
  html = html.replace(
    '<strong class="hero-kpi-val" id="kpi-bench-count">47,002 条</strong>',
    '<strong class="hero-kpi-val" id="kpi-bench-count">44,020 条</strong>'
  );

  // 3. Declutter #top-review-filters: clear labels, remove duplicate consumption chip, collapse secondary filters
  const statusOld = `<button type="button" class="filter-chip" data-status="pending"><span>⏳ 待批改</span><span class="chip-cnt" id="cnt-status-pending">0</span></button>
              <button type="button" class="filter-chip" data-status="approved"><span>✅ 已通过</span><span class="chip-cnt" id="cnt-status-approved">0</span></button>
              <button type="button" class="filter-chip active" data-status="all"><span>全部成片</span><span class="chip-cnt" id="cnt-status-all">0</span></button>
              <button type="button" class="filter-chip" data-status="rework"><span>✎ 待返修</span><span class="chip-cnt" id="cnt-status-rework">0</span></button>
              <button type="button" class="filter-chip is-consumption-chip" id="quick-consumption-btn" title="接口消耗看板"><span>📊 接口消耗看板</span></button>`;
  const statusNew = `<button type="button" class="filter-chip" data-status="pending"><span>⏳ 待审阅</span><span class="chip-cnt" id="cnt-status-pending">0</span></button>
              <button type="button" class="filter-chip" data-status="approved"><span>✅ 已通过</span><span class="chip-cnt" id="cnt-status-approved">0</span></button>
              <button type="button" class="filter-chip active" data-status="all"><span>全部成片</span><span class="chip-cnt" id="cnt-status-all">0</span></button>
              <button type="button" class="filter-chip" data-status="rework"><span>✎ 待修改</span><span class="chip-cnt" id="cnt-status-rework">0</span></button>`;
  if (!html.includes(statusOld)) {
    throw new Error('patchStudioUnifiedFeat77Html: missing status-filter-row anchor');
  }
  html = html.replace(statusOld, statusNew);

  html = html.replace(
    '<summary><span>按制作引擎筛选（内部）</span><span>▾</span></summary>',
    '<summary><span>制作引擎</span><span>▾</span></summary>'
  );

  // Wrap top-filter-secondary + series-filter-section inside collapsible #review-more-filters
  const secStart = '<div class="top-filter-secondary">';
  const secEnd = '        <div class="timeline-jump-bar"';
  const sPos = html.indexOf(secStart);
  const ePos = html.indexOf(secEnd, sPos);
  if (sPos === -1 || ePos === -1) {
    throw new Error('patchStudioUnifiedFeat77Html: missing top-filter-secondary anchor');
  }
  const searchAnchor = 'aria-label="搜索成片">';
  if (!html.includes(searchAnchor)) {
    throw new Error('patchStudioUnifiedFeat77Html: missing project-search anchor');
  }
  html = html.replace(
    searchAnchor,
    `${searchAnchor}\n              <button type="button" class="filter-chip" id="toggle-more-filters-btn" aria-expanded="false" aria-controls="review-more-filters">筛选条件 ▾</button>`
  );
  // Re-locate after insertion
  const sPos2 = html.indexOf(secStart);
  const ePos2 = html.indexOf(secEnd, sPos2);
  const beforeEndDiv = html.lastIndexOf('</div>', ePos2);
  const innerSecondary = html.slice(sPos2, beforeEndDiv);
  html = html.slice(0, sPos2) + `<div class="review-more-filters" id="review-more-filters" hidden>\n${innerSecondary}\n          </div>\n        ` + html.slice(beforeEndDiv);

  // Clean up canvas-bar redundant portal button (already in sidebar)
  html = html.replace(
    '<a href="/portal" class="btn btn-xs portal-switch-pill" id="portal-switch-link" title="前往入口转换页">入口切换</a>',
    ''
  );

  // 4. Upload / Merge Modal: clearer labels & custom Chinese file picker wrapper
  html = html
    .replace('<label style="font-size:12.5px;font-weight:700;color:var(--muted);" for="um-category-select">一级分类 · 视频类型</label>', '<label style="font-size:12.5px;font-weight:700;color:var(--muted);" for="um-category-select">视频类型</label>')
    .replace('<label style="font-size:12.5px;font-weight:700;color:var(--muted);" for="um-tool-select">二级分类 · 生产工具</label>', '<label style="font-size:12.5px;font-weight:700;color:var(--muted);" for="um-tool-select">制作引擎</label>')
    .replace('<span style="font-size:12.5px;font-weight:700;color:var(--muted);">上传模式</span>', '<span style="font-size:12.5px;font-weight:700;color:var(--muted);">入库方式</span>')
    .replace(
      '<input type="file" class="input" id="um-video-files" accept=".mp4,.mov,video/mp4,video/quicktime" multiple>',
      `<div class="um-file-box"><span class="um-file-trigger">选择成片文件</span><span class="um-file-name" id="um-video-files-label">支持多选 .mp4 / .mov 成片</span><input type="file" class="um-file-native" id="um-video-files" accept=".mp4,.mov,video/mp4,video/quicktime" multiple></div>`
    )
    .replace(
      '<input type="file" class="input" id="um-cover-file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp">',
      `<div class="um-file-box"><span class="um-file-trigger">选择竖屏封面</span><span class="um-file-name" id="um-cover-file-label">精确 1080×1920（.png / .jpg / .webp）</span><input type="file" class="um-file-native" id="um-cover-file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"></div>`
    );

  // 5. Phone tab: avoid broken empty <img> in DOM & clean jargon
  html = html
    .replace(
      '<img id="phone-screen-img" alt="手机实时画面" hidden>',
      '<img id="phone-screen-img" alt="手机实时画面" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" hidden>'
    )
    .replace(
      '选择待发成片（自动聚合本地 AI故事会 + 云端作品）',
      '选择待发成片'
    );

  // 6. State initial visibleLimit: 36 -> 18 + project detail cache
  if (!html.includes('visibleLimit: 36,')) {
    throw new Error('patchStudioUnifiedFeat77Html: missing visibleLimit: 36 anchor');
  }
  html = html.replace(
    'visibleLimit: 36,',
    'visibleLimit: 18,\n        _fullEvolutionLoaded: false,'
  );

  // 7. SWR instant cache + ?lite=1 fetch + on-demand detail cache + evolution lazy full load
  const loadStateStart = 'async function loadStudioState(silent = false) {';
  const loadStateEnd = '\n      function stepBadgeMeta(status) {';
  const lsIdx = html.indexOf(loadStateStart);
  const leIdx = html.indexOf(loadStateEnd, lsIdx);
  if (lsIdx === -1 || leIdx === -1) {
    throw new Error('patchStudioUnifiedFeat77Html: missing loadStudioState anchor');
  }
  const newLoadStateCode = `const STUDIO_SWR_KEY = 'ssj_studio_lite_swr_v1';
      const _projectDetailCache = new Map();

      function applyStudioPayload(data, { fromCache = false, preserveFull = true } = {}) {
        if (!data || !data.ok) return;
        const incomingProjects = Array.isArray(data.projects) ? data.projects : [];
        const mergedProjects = incomingProjects.map(p => {
          const cachedFull = preserveFull ? _projectDetailCache.get(p.id) : null;
          if (cachedFull) return { ...p, ...cachedFull, bossReview: p.bossReview || cachedFull.bossReview, review: p.review || cachedFull.review, _fullLoaded: true };
          if (!p._lite && (Array.isArray(p.shots) || p.directorPlan)) {
            _projectDetailCache.set(p.id, p);
            return { ...p, _fullLoaded: true };
          }
          return p;
        });
        state.studio = {
          updatedAt: data.updatedAt || '',
          projects: mergedProjects,
          playbook: Array.isArray(data.playbook) ? data.playbook : (state.studio.playbook || []),
          batchMetrics: data.batchMetrics || state.studio.batchMetrics || {},
          v1VsV2Diff: data.v1VsV2Diff || state.studio.v1VsV2Diff || {},
          recentEvents: Array.isArray(data.recentEvents) && data.recentEvents.length ? data.recentEvents : (state.studio.recentEvents || []),
          v1Postmortem: Array.isArray(data.v1Postmortem) && data.v1Postmortem.length ? data.v1Postmortem : (state.studio.v1Postmortem || [])
        };
        if (!data.lite) state._fullEvolutionLoaded = true;
        const pendingDeepProject = fromCache ? null : applyDataDeepLinks();
        const ordered = filteredProjects();
        if (!state.selectedId && ordered.length) {
          selectProject(ordered[0].id);
        } else if (state.selectedId) {
          const still = state.studio.projects.find(p => p.id === state.selectedId);
          if (!still && ordered.length) selectProject(ordered[0].id);
        }
        renderReviewView();
        if (pendingDeepProject) {
          openLightbox(
            pendingDeepProject.projectId,
            pendingDeepProject.playerMode ? { playerMode: pendingDeepProject.playerMode } : {}
          );
        } else if (state.lightboxOpen && !fromCache) {
          updateLightboxDetailDrawers();
        }
        renderEvolutionView();
      }

      async function fetchFullProjectDetail(id) {
        const cleanId = String(id || '').trim();
        if (!cleanId) return null;
        if (_projectDetailCache.has(cleanId)) return _projectDetailCache.get(cleanId);
        try {
          const res = await fetch(\`/api/studio-v2/project/\${encodeURIComponent(cleanId)}\`, { cache: 'no-store' });
          if (!res.ok) return null;
          const data = await res.json();
          if (data?.ok && data.project) {
            const fullProj = { ...data.project, _fullLoaded: true };
            _projectDetailCache.set(cleanId, fullProj);
            const idx = state.studio.projects.findIndex(p => p.id === cleanId);
            if (idx >= 0) state.studio.projects[idx] = fullProj;
            return fullProj;
          }
        } catch { /* ignore */ }
        return null;
      }

      async function ensureFullEvolutionState() {
        if (state._fullEvolutionLoaded) return;
        try {
          const res = await fetch('/api/studio-v2/state', { cache: 'no-store' });
          if (!res.ok) return;
          const data = await res.json();
          if (data?.ok) {
            applyStudioPayload(data, { fromCache: false, preserveFull: true });
          }
        } catch { /* ignore */ }
      }

      async function loadStudioState(silent = false) {
        if (!silent && !state.studio.projects.length) {
          try {
            const rawCache = localStorage.getItem(STUDIO_SWR_KEY);
            if (rawCache) {
              const cached = JSON.parse(rawCache);
              if (cached?.ok && Array.isArray(cached.projects) && cached.projects.length) {
                applyStudioPayload(cached, { fromCache: true });
                setSyncIndicator('syncing', '已秒开缓存 · 后台同步中');
              }
            }
          } catch { /* ignore corrupted swr */ }
        }
        if (!silent && !state.studio.projects.length) setSyncIndicator('syncing', '正在同步...');
        try {
          const res = await fetch('/api/studio-v2/state?lite=1', { cache: 'no-store' });
          if (res.status === 401) {
            showAuthNotice('请先登录后查看审片工坊');
            setSyncIndicator('syncing', '请先登录');
            renderReviewView();
            return;
          }
          if (!res.ok) throw new Error('HTTP_' + res.status);
          const data = await res.json();
          if (data?.ok) {
            showAuthNotice('');
            try { localStorage.setItem(STUDIO_SWR_KEY, JSON.stringify(data)); } catch {}
            applyStudioPayload(data, { fromCache: false });
            setSyncIndicator('ok', '云端已同步');
            return;
          }
        } catch {
          setSyncIndicator('syncing', state.studio.projects.length ? '离线缓存中' : '云端待重连');
        }
      }`;
  html = html.slice(0, lsIdx) + newLoadStateCode + html.slice(leIdx);

  // 8. Hook switchTab('evolution') -> ensureFullEvolutionState() & switchTab module subtitle
  const switchConsumeHook = "if (tab === 'consumption' && window.__renderConsumptionDashboard) { window.__renderConsumptionDashboard(); }";
  if (!html.includes(switchConsumeHook)) {
    throw new Error('patchStudioUnifiedFeat77Html: missing switchTab consumption hook');
  }
  html = html.replace(
    switchConsumeHook,
    `${switchConsumeHook}\n        if (tab === 'evolution' && typeof ensureFullEvolutionState === 'function') { ensureFullEvolutionState(); }`
  );

  // 9. Clean up .xhs-card metadata (move aspect/episode off cover into footer meta)
  const cardMetaAnchor = `<span class="xhs-meta-tag">\${esc(catInfo.label)}</span>
                <span style="overflow:hidden;text-overflow:ellipsis;">\${esc(series.label)}</span>`;
  if (!html.includes(cardMetaAnchor)) {
    throw new Error('patchStudioUnifiedFeat77Html: missing cardMetaAnchor');
  }
  html = html.replace(
    cardMetaAnchor,
    `<span class="xhs-meta-tag">\${esc(catInfo.label)}</span>
                <span style="overflow:hidden;text-overflow:ellipsis;">\${esc(series.label)}\${series.episode ? \` · 第\${series.episode}集\` : ''} · \${aspect}</span>
                \${hasHi ? '<span class="xhs-hi-dot">hiCreator</span>' : ''}`
  );
  html = html.replace(
    "const timeBadge = formatProjectTimeBadge(p);",
    "const timeBadge = isProjectFresh24h(p) ? formatProjectTimeBadge(p) : { cls: 'card-pill-older', text: '' };"
  );
  html = html.replace(
    '<span class="card-pill ${timeBadge.cls}">${esc(timeBadge.text)}</span>',
    '${timeBadge.text ? `<span class="card-pill ${timeBadge.cls}">${esc(timeBadge.text)}</span>` : \'\'}'
  );

  // 10. Status copy & 18-card progressive render + load-more button
  html = html
    .replace("let statusPill = '<span class=\"card-pill card-pill-pending\">待批改</span>';", "let statusPill = '<span class=\"card-pill card-pill-pending\">待审阅</span>';")
    .replace("else if (revStatus === 'rework') statusPill = '<span class=\"card-pill card-pill-rework\">✎ 待返修</span>';", "else if (revStatus === 'rework') statusPill = '<span class=\"card-pill card-pill-rework\">✎ 待修改</span>';")
    .replace("const densityBtn = document.getElementById('density-toggle-btn');\n        if (densityBtn) densityBtn.textContent = state.density === 'cozy' ? '密度：舒适' : '密度：高密';", "const densityBtn = document.getElementById('density-toggle-btn');\n        if (densityBtn) densityBtn.textContent = state.density === 'cozy' ? '视图：宽松' : '视图：标准';");

  const initCountOld = `const initialCount = Math.min(list.length, Math.max(36, state.visibleLimit));
          state.visibleLimit = initialCount;
          listEl.innerHTML = renderProjectListHtml(list, initialCount);
          if (sentinel) {
            sentinel.textContent = initialCount < list.length
              ? \`已加载 \${initialCount} / \${list.length} 条，向下滚动加载更多...\`
              : (list.length > 36 ? \`已加载全部 \${list.length} 条成片\` : '');
          }`;
  const initCountNew = `const initialCount = Math.min(list.length, Math.max(18, state.visibleLimit));
          state.visibleLimit = initialCount;
          listEl.innerHTML = renderProjectListHtml(list, initialCount);
          if (sentinel) {
            sentinel.innerHTML = initialCount < list.length
              ? \`<span>已显示 \${initialCount} / \${list.length} 条</span><button type="button" class="btn btn-sm" id="load-more-grid-btn">加载更多（剩余 \${list.length - initialCount} 条）</button>\`
              : (list.length > 18 ? \`<span>已显示全部 \${list.length} 条成片</span>\` : '');
          }`;
  if (!html.includes(initCountOld)) {
    throw new Error('patchStudioUnifiedFeat77Html: missing initialCount anchor');
  }
  html = html.replace(initCountOld, initCountNew);

  const appendBatchOld = `const next = Math.min(latestFilteredList.length, prev + 24);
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
        }`;
  const appendBatchNew = `const next = Math.min(latestFilteredList.length, prev + 18);
        if (next <= prev) return;
        state.visibleLimit = next;
        if (state.timelineMode) {
          listEl.innerHTML = renderProjectListHtml(latestFilteredList, next);
        } else {
          const sliceHtml = latestFilteredList.slice(prev, next).map(buildProjectCardHtml).join('');
          listEl.insertAdjacentHTML('beforeend', sliceHtml);
        }
        if (sentinel) {
          sentinel.innerHTML = next < latestFilteredList.length
            ? \`<span>已显示 \${next} / \${latestFilteredList.length} 条</span><button type="button" class="btn btn-sm" id="load-more-grid-btn">加载更多（剩余 \${latestFilteredList.length - next} 条）</button>\`
            : (latestFilteredList.length > 18 ? \`<span>已显示全部 \${latestFilteredList.length} 条成片</span>\` : '');
        }`;
  if (!html.includes(appendBatchOld)) {
    throw new Error('patchStudioUnifiedFeat77Html: missing appendNextGridBatch anchor');
  }
  html = html.replace(appendBatchOld, appendBatchNew);

  // 11. Strengthen releaseLightboxVideos + on-demand project detail fetch without disrupting video
  const releaseOld = `function releaseLightboxVideos() {
        const modal = document.getElementById('review-lightbox-modal');
        if (!modal) return;
        modal.querySelectorAll('video').forEach(v => {
          try {
            v.pause();
            v.removeAttribute('src');
            v.load();
          } catch { /* ignore */ }
        });
      }`;
  const releaseNew = `function releaseLightboxVideos() {
        const modal = document.getElementById('review-lightbox-modal');
        if (!modal) return;
        modal.querySelectorAll('video').forEach(v => {
          try {
            v.pause();
            v.querySelectorAll('source').forEach(s => s.removeAttribute('src'));
            v.removeAttribute('src');
            v.removeAttribute('poster');
            v.load();
          } catch { /* ignore */ }
        });
      }

      function updateLightboxDetailDrawers() {
        const current = state.studio.projects.find(p => p.id === state.selectedId);
        const slot = document.getElementById('lb-detail-drawers-slot');
        if (!current || !slot) return;
        const dp = current.directorPlan || {};
        const swap = dp.castSwapPlan || {};
        const univLabel = friendlyUniverseLabel(dp.universe);
        const stratText = STRATEGY_LABELS[current.remakeStrategy] || '原创编导二创';
        const audioText = AUDIO_LABELS[current.audioMode] || '原生音画 + 氛围配乐';
        const shots = Array.isArray(current.shots) ? current.shots : [];
        const characters = Array.isArray(current.characters) ? current.characters : [];
        const qa = current.qa || {};
        const sibling = findPairedSibling(current);
        const v1Proj = sibling ? (current.batchTag === 'V1' ? current : sibling) : null;
        const v2Proj = sibling ? (current.batchTag === 'V2' ? current : sibling) : null;
        const loadingHint = current._lite && !current._fullLoaded ? '<div style="font-size:12px;color:var(--muted);padding:4px 0;">正在按需加载分镜与角色详情...</div>' : '';
        const v1v2Html = sibling ? \`
          <details class="lb-drawer">
            <summary><span>⚖️ V1 vs V2 升级对照</span><span class="badge badge-green">同题双代</span></summary>
            <div class="lb-drawer-body">
              <div class="v1v2-pair-card" id="v1v2-pair-card">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                  <strong style="font-size:12.5px;">同一选题双代实测对照</strong>
                  <button type="button" class="btn btn-xs" data-open-sibling="\${esc(sibling.id)}">切到 \${esc(sibling.batchTag)} →</button>
                </div>
                <div class="v1v2-pair-grid">
                  <div class="v1v2-col">
                    <div style="display:flex;justify-content:space-between;gap:6px;"><strong>V1 · \${esc(v1Proj.title || v1Proj.id)}</strong>\${formatStarsBadge(v1Proj)}</div>
                    <div style="font-size:11.8px;color:var(--muted);">策略：\${esc(STRATEGY_LABELS[v1Proj.remakeStrategy] || '二创')} · \${Array.isArray(v1Proj.shots) ? v1Proj.shots.length : 0} 镜</div>
                  </div>
                  <div class="v1v2-col is-v2">
                    <div style="display:flex;justify-content:space-between;gap:6px;"><strong style="color:var(--accent);">V2 · \${esc(v2Proj.title || v2Proj.id)}</strong>\${formatStarsBadge(v2Proj)}</div>
                    <div style="font-size:11.8px;color:var(--muted);">策略：\${esc(STRATEGY_LABELS[v2Proj.remakeStrategy] || '二创')} · \${Array.isArray(v2Proj.shots) ? v2Proj.shots.length : 0} 镜</div>
                    <div style="font-size:11.8px;color:var(--accent);font-weight:600;">\${esc(v2Proj.directorPlan?.strategyReason || '已应用历史复盘沉淀规则')}</div>
                  </div>
                </div>
              </div>
            </div>
          </details>\` : '';
        slot.innerHTML = \`\${loadingHint}
          <details class="lb-drawer">
            <summary><span>📖 剧本亮点与分镜拆解</span><span class="badge">\${shots.length} 镜</span></summary>
            <div class="lb-drawer-body">
              <div class="director-grid">
                <div class="director-cell"><small>前 3 秒钩子</small><p>\${esc(dp.hook || '紧扣主题开场吸引停留')}</p></div>
                <div class="director-cell"><small>核心冲突</small><p>\${esc(dp.coreConflict || '围绕情绪反差推进节奏')}</p></div>
                <div class="director-cell"><small>高潮反转</small><p>\${esc(dp.twist || '结尾落点清晰，引导互动转化')}</p></div>
                <div class="director-cell"><small>画面意境</small><p>\${esc(dp.aestheticCore || univLabel || '电影感自然光影')}</p></div>
              </div>
              \${dp.strategyReason || swap.swapSummary ? \`<div class="prompt-box"><strong>创作思路：</strong>\${esc(dp.strategyReason || stratText)}\${swap.swapSummary ? \` · 角色置换：\${esc(swap.swapSummary)}\` : ''}</div>\` : ''}
              \${shots.length ? \`<div class="script-table-wrap" style="max-height:260px;overflow:auto;">
                <table class="script-table">
                  <thead><tr><th>镜号</th><th>画面与台词</th></tr></thead>
                  <tbody>
                    \${shots.map((s, idx) => \`<tr>
                      <td style="white-space:nowrap;"><strong>第\${s.index || idx + 1}镜</strong><div style="font-size:11px;color:var(--muted);">\${s.durationSec ? \`\${s.durationSec}s\` : ''}</div></td>
                      <td>
                        \${s.subject || s.action ? \`<div>\${esc([s.subject, s.action].filter(Boolean).join(' · '))}</div>\` : ''}
                        \${s.dialogue ? \`<div style="color:var(--accent);"><strong>台词：</strong>\${esc(s.dialogue)}</div>\` : ''}
                        \${s.narration ? \`<div style="color:var(--blue-text);"><strong>口播：</strong>\${esc(s.narration)}</div>\` : ''}
                      </td>
                    </tr>\`).join('')}
                  </tbody>
                </table>
              </div>\` : '<div style="color:var(--muted);">暂无分镜明细。</div>'}
            </div>
          </details>
          <details class="lb-drawer">
            <summary><span>🎨 角色形象与关键画面</span><span class="badge">\${characters.length} 角色</span></summary>
            <div class="lb-drawer-body">
              \${characters.length ? \`<div class="char-grid">
                \${characters.map(c => {
                  const cImg = resolveMediaSrc(c.anchorDriveId, c.anchorUrl, 'thumb');
                  return \`<div class="char-card">
                    <div class="char-img-box" \${cImg ? \`data-lightbox-src="\${esc(cImg)}" data-lightbox-title="\${esc(c.name)}" data-lightbox-cap="\${esc(c.visualAnchor || '')}"\` : ''}>
                      \${cImg ? \`<img src="\${esc(cImg)}" alt="\${esc(c.name)}" loading="lazy" onerror="this.src='\${svgFallbackData(c.name || '角色')}'">\` : \`<span style="font-size:11px;color:var(--muted);">待上传定妆</span>\`}
                    </div>
                    <strong style="font-size:12px;">\${esc(c.name)}</strong>
                    \${c.role ? \`<div style="font-size:11px;color:var(--accent);">\${esc(c.role)}</div>\` : ''}
                  </div>\`;
                }).join('')}
              </div>\` : ''}
              \${shots.some(s => s.origFrameDriveId || s.origFrameUrl || s.keyframeDriveId || s.keyframeUrl) ? \`<div style="display:grid;gap:8px;">
                \${shots.slice(0, 6).map((s, idx) => {
                  const origImg = resolveMediaSrc(s.origFrameDriveId, s.origFrameUrl, 'thumb');
                  const kfSrc = resolveMediaSrc(s.keyframeDriveId, s.keyframeUrl, 'thumb');
                  if (!origImg && !kfSrc) return '';
                  return \`<div class="gallery-pair">
                    <div class="gallery-img-box" \${origImg ? \`data-lightbox-src="\${esc(origImg)}" data-lightbox-title="第 \${s.index || idx + 1} 镜 · 原片关键帧"\` : ''}>
                      \${origImg ? \`<img src="\${esc(origImg)}" alt="原片关键帧" loading="lazy">\` : '<span style="font-size:11px;color:#9BB5A5;">无原帧</span>'}
                      <span class="shot-img-cap">原片帧</span>
                    </div>
                    <div class="gallery-img-box" \${kfSrc ? \`data-lightbox-src="\${esc(kfSrc)}" data-lightbox-title="第 \${s.index || idx + 1} 镜 · 生成分镜图"\` : ''}>
                      \${kfSrc ? \`<img src="\${esc(kfSrc)}" alt="生成分镜图" loading="lazy">\` : '<span style="font-size:11px;color:#9BB5A5;">无分镜图</span>'}
                      <span class="shot-img-cap">分镜图</span>
                    </div>
                  </div>\`;
                }).join('')}
              </div>\` : (!characters.length ? '<div style="color:var(--muted);">暂无角色形象或关键画面附图。</div>' : '')}
            </div>
          </details>
          <details class="lb-drawer">
            <summary><span>🎞️ 镜头节奏与制作明细</span><span class="badge">\${current.montageEdl?.totalShots || shots.length} 镜</span></summary>
            <div class="lb-drawer-body">
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                <span class="badge">策略：\${esc(stratText)}</span>
                <span class="badge">音画：\${esc(audioText)}</span>
                \${qa.width && qa.height ? \`<span class="badge">规格：\${qa.width}×\${qa.height} · \${qa.fps || 30}FPS</span>\` : ''}
                \${lipsyncBadgeHtml(current)}
              </div>
              \${renderMontageEdlCard(current, false) || '<div style="color:var(--muted);">当前作品为标准剧情成片，无额外快剪轨明细。</div>'}
            </div>
          </details>
          \${v1v2Html}\`;
      }`;
  if (!html.includes(releaseOld)) {
    throw new Error('patchStudioUnifiedFeat77Html: missing releaseLightboxVideos anchor');
  }
  html = html.replace(releaseOld, releaseNew);

  // Trigger on-demand project fetch in openLightbox & navigateLightbox
  const openLbEnd = "if (modal) modal.hidden = false;\n        renderLightbox();";
  if (!html.includes(openLbEnd)) {
    throw new Error('patchStudioUnifiedFeat77Html: missing openLightbox renderLightbox anchor');
  }
  html = html.replace(
    openLbEnd,
    `if (modal) modal.hidden = false;\n        renderLightbox();\n        fetchFullProjectDetail(id).then(full => { if (full && state.lightboxOpen && state.selectedId === full.id) updateLightboxDetailDrawers(); });`
  );

  const navLbEnd = "renderLightbox();\n      }\n\n      function getActiveLightboxVideo()";
  if (!html.includes(navLbEnd)) {
    throw new Error('patchStudioUnifiedFeat77Html: missing navigateLightbox anchor');
  }
  html = html.replace(
    navLbEnd,
    `const nextProjId = list[nextIdx].id;\n        renderLightbox();\n        fetchFullProjectDetail(nextProjId).then(full => { if (full && state.lightboxOpen && state.selectedId === full.id) updateLightboxDetailDrawers(); });\n      }\n\n      function getActiveLightboxVideo()`
  );

  // Wrap detail drawers inside <div id="lb-detail-drawers-slot">...</div> in renderLightbox
  const drawersStart = '<details class="lb-drawer">\n                <summary><span>📖 剧本亮点与分镜拆解</span>';
  const drawersEnd = '${v1v2PairDrawerHtml}\n            </div>';
  const dsPos = html.indexOf(drawersStart);
  const dePos = html.indexOf(drawersEnd, dsPos);
  if (dsPos === -1 || dePos === -1) {
    throw new Error('patchStudioUnifiedFeat77Html: missing lightbox drawers slot anchor');
  }
  html = html.slice(0, dsPos)
    + '<div id="lb-detail-drawers-slot" style="display:grid;gap:8px;"></div>\n            </div>'
    + html.slice(dePos + drawersEnd.length);

  // Populate #lb-detail-drawers-slot and clear video labels + retry button
  html = html.replace(
    "${usePreviewTrack ? '流畅审片首帧加载中...' : '边缘加速流首帧加载中...'}",
    "${usePreviewTrack ? '正在加载流畅预览版 (720p)...' : '正在加载原始高清流...'}"
  );
  html = html.replace(
    '<span id="lb-video-loader-text">',
    '<span id="lb-video-loader-text">'
  );
  html = html.replace(
    '${usePreviewTrack ? \'⚡ 流畅审片流\' : \'⚡ 边缘缓存原流\'}',
    '${usePreviewTrack ? \'⚡ 流畅预览版 (720p)\' : \'🎞 原始高清流\'}'
  );
  html = html.replace(
    "const trackLabel = usePreviewTrack ? '⚡ 流畅审片流' : '⚡ 边缘缓存原流';",
    "const trackLabel = usePreviewTrack ? '⚡ 流畅预览版 (720p)' : '🎞 原始高清流';\n          if (typeof updateLightboxDetailDrawers === 'function') updateLightboxDetailDrawers();"
  );
  html = html.replace(
    "${usePreviewTrack ? '⚡ 流畅审片（点切原画）' : '🎞 原画直看（点切流畅）'}",
    "${usePreviewTrack ? '⚡ 流畅预览版 (720p) · 切高清' : '🎞 原始高清流 · 切流畅'}"
  );
  html = html.replace(
    '⬇ 原片无损下载',
    '⬇ 下载原片'
  );
  html = html.replace(
    `<span id="lb-video-loader-text">\${usePreviewTrack ? '正在加载流畅预览版 (720p)...' : '正在加载原始高清流...'}</span>\n                 </div>`,
    `<span id="lb-video-loader-text">\${usePreviewTrack ? '正在加载流畅预览版 (720p)...' : '正在加载原始高清流...'}</span>\n                   <button type="button" class="lb-video-retry-btn" id="lb-video-retry-btn" hidden>↻ 重试加载</button>\n                 </div>`
  );
  html = html.replace(
    "showLoader('视频流加载受阻，可点击下方原片无损下载或重试');",
    "showLoader('视频加载受阻，请点击重试或下载原片');\n            const rBtn = document.getElementById('lb-video-retry-btn'); if (rBtn) rBtn.hidden = false;"
  );
  html = html.replace(
    "const hideLoader = () => { if (loader) loader.classList.add('is-hidden'); updateBuf(); };",
    "const hideLoader = () => { if (loader) loader.classList.add('is-hidden'); const rb = document.getElementById('lb-video-retry-btn'); if (rb) rb.hidden = true; updateBuf(); };"
  );

  // 12. Benchmarks shimmer fade-in & formatted total count
  html = html.replace(
    "if (badge) badge.textContent = `共 ${total} 条可执行爆款`;",
    "if (badge) badge.textContent = `共 ${Number(total || 0).toLocaleString('zh-CN')} 条可执行爆款`;"
  );
  html = html.replace(
    '<div class="bench-cover">\n                ${imgSrc\n                  ? `<img src="${esc(imgSrc)}" alt="${esc(title)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src=\'${fb}\';">`',
    '<div class="bench-cover${imgSrc ? \'\' : \' is-loaded\'}">\n                ${imgSrc\n                  ? `<img src="${esc(imgSrc)}" alt="${esc(title)}" loading="lazy" referrerpolicy="no-referrer" onload="this.parentElement?.classList.add(\'is-loaded\')" onerror="this.onerror=null;this.src=\'${fb}\';this.parentElement?.classList.add(\'is-loaded\');">`'
  );

  // 13. Evolution Tab: sanitize raw code identifiers / boolean tags & simplify internal jargon
  const evoCleanOld = `const topDiff = Array.isArray(diff.topDifficulties) ? diff.topDifficulties : [];
        document.getElementById('evo-diff-count').textContent = \`\${topDiff.length} 类困难\`;
        document.getElementById('top-difficulties-box').innerHTML = topDiff.length
          ? topDiff.map(d => \`<span class="badge badge-warn">\${esc(d.tag)} · \${d.count}</span>\`).join('')
          : \`<span style="font-size:12.5px;color:var(--muted);">暂无困难标签统计</span>\`;`;
  const evoCleanNew = `const sanitizeDiffTag = (raw) => {
          const s = String(raw || '').trim();
          if (!s || /^(?:true|false|null|undefined|nan)$/i.test(s)) return '';
          if (/normalizeChapterLabel/i.test(s)) return '章节标题自动切分偏差';
          if (/403/i.test(s) && /oss/i.test(s)) return '第三方上传鉴权异常';
          if (/^[a-z0-9_.-]+$/i.test(s) && s.length > 20) return '';
          return s.replace(/\\s+/g, ' ');
        };
        const topDiff = (Array.isArray(diff.topDifficulties) ? diff.topDifficulties : [])
          .map(d => ({ tag: sanitizeDiffTag(d?.tag), count: Number(d?.count || 0) }))
          .filter(d => d.tag && d.count > 0);
        document.getElementById('evo-diff-count').textContent = \`\${topDiff.length} 类高频问题\`;
        document.getElementById('top-difficulties-box').innerHTML = topDiff.length
          ? topDiff.map(d => \`<span class="badge badge-warn">\${esc(d.tag)} · \${d.count}</span>\`).join('')
          : \`<span style="font-size:12.5px;color:var(--muted);">暂无问题标签统计</span>\`;`;
  if (!html.includes(evoCleanOld)) {
    throw new Error('patchStudioUnifiedFeat77Html: missing topDifficulties anchor');
  }
  html = html.replace(evoCleanOld, evoCleanNew);

  html = html
    .replace("${r.appliesTo === 'A' ? '轨道 A' : (r.appliesTo === 'B' ? '轨道 B' : '全轨')}", "${r.appliesTo === 'A' ? '剧情直出' : (r.appliesTo === 'B' ? '口播对口型' : '全类型')}")
    .replace("<span class=\"badge\">${esc(r.category || 'director')}</span>", "<span class=\"badge\">${esc(({director:'编导结构',visual:'视觉审美',audio:'音轨混音',lipsync:'对口型',step1:'构思阶段',step2:'成片阶段',all:'通用'})[String(r.category||'director').toLowerCase()] || r.category || '编导')}</span>")
    .replace("delta: `轨道 A ${m.all?.trackA || 0} · 轨道 B ${m.all?.trackB || 0}`", "delta: `剧情直出 ${m.all?.trackA || 0} · 口播混剪 ${m.all?.trackB || 0}`");

  // 14. Phone Tab: offline polling backoff + clean jargon
  html = html
    .replace(
      "bridgeBadge.textContent = state.phone.bridgeOnline ? '● 本机桥接已就绪（插线即控）' : '○ 未连本机桥接 (127.0.0.1:18765)';",
      "bridgeBadge.textContent = state.phone.bridgeOnline ? '● 本机手机助手已连接' : '○ 本机手机助手未开启';"
    )
    .replace(
      "'请确认这台 Mac 已安装开机自启桥接服务 com.suishouji.phone-bridge（port 18765），且浏览器未屏蔽本地网络访问。'",
      "'如需操控真机，请在连接手机的 Mac 上启动「本机手机连接助手」，然后点击「立即扫描」。'"
    )
    .replace(
      "iosBadge.textContent = ios.daemonOnline ? (ios.xcodeInstalled ? 'iPhone: 真机驱动已就绪' : 'iPhone: 待装 Xcode 签名') : 'iPhone: 守护进程离线';",
      "iosBadge.textContent = ios.daemonOnline ? (ios.xcodeInstalled ? 'iPhone: 已就绪' : 'iPhone: 待配置签名') : 'iPhone: 未检测到连接';"
    )
    .replace(
      "本机桥接 127.0.0.1:18765 暂未响应。如在远程电脑访问，请在连接手机的 Mac 上打开本网页。",
      "未检测到本机手机连接助手。如在远程电脑访问，请在已连接手机的 Mac 上打开此页面。"
    );

  // Stop 3-second polling storm when offline (back off to 15s)
  const phonePollOld = `state.phone.pollTimer = setInterval(() => {
            if (state.tab === 'phone') refreshPhoneDevices(true);
          }, 3000);`;
  const phonePollNew = `state.phone.pollTimer = setInterval(() => {
            if (state.tab === 'phone' && state.phone.bridgeOnline) refreshPhoneDevices(true);
          }, 6000);`;
  if (html.includes(phonePollOld)) {
    html = html.replace(phonePollOld, phonePollNew);
  }

  // 15. Consumption Chart: prevent stretched SVG aspect ratio > 5 & clean 5h shorthand
  html = html.replace(
    'const H = W < 420 ? 190 : 220;',
    'const H = W < 420 ? 190 : Math.max(220, Math.min(280, Math.round(W * 0.28)));'
  );
  html = html.replace(
    "'周滚动已用 ' + agWk + '% (5h ' + ag5h + '%)'",
    "'周滚动已用 ' + agWk + '% · 5小时窗口 ' + ag5h + '%'"
  );

  // 16. Wire new interactive handlers (more filters toggle, load-more button, video retry button, file picker labels)
  const tailBootAnchor = 'applySidebarState();';
  if (!html.includes(tailBootAnchor)) {
    throw new Error('patchStudioUnifiedFeat77Html: missing applySidebarState() tail anchor');
  }
  const extraListeners = `
      document.getElementById('toggle-more-filters-btn')?.addEventListener('click', () => {
        const box = document.getElementById('review-more-filters');
        const btn = document.getElementById('toggle-more-filters-btn');
        if (!box || !btn) return;
        const nextHidden = !box.hidden;
        box.hidden = nextHidden;
        btn.setAttribute('aria-expanded', String(!nextHidden));
        btn.textContent = nextHidden ? '筛选条件 ▾' : '收起筛选 ▴';
      });
      document.addEventListener('click', (ev) => {
        if (ev.target.closest('#load-more-grid-btn')) {
          appendNextGridBatch();
        } else if (ev.target.closest('#lb-video-retry-btn')) {
          const vid = document.getElementById('vid-final') || document.getElementById('vid-single');
          const rBtn = document.getElementById('lb-video-retry-btn');
          const lTxt = document.getElementById('lb-video-loader-text');
          if (rBtn) rBtn.hidden = true;
          if (lTxt) lTxt.textContent = '正在重新加载视频流...';
          if (vid) {
            const curSrc = vid.getAttribute('src') || vid.src;
            if (curSrc) {
              vid.pause();
              vid.removeAttribute('src');
              vid.load();
              vid.setAttribute('src', curSrc);
              vid.load();
              vid.play().catch(() => {});
            }
          }
        }
      });
      document.getElementById('um-video-files')?.addEventListener('change', (ev) => {
        const lbl = document.getElementById('um-video-files-label');
        const files = [...(ev.target?.files || [])];
        if (lbl) lbl.textContent = files.length ? \`已选 \${files.length} 个文件：\${files.map(f => f.name).join('、')}\` : '支持多选 .mp4 / .mov 成片';
      });
      document.getElementById('um-cover-file')?.addEventListener('change', (ev) => {
        const lbl = document.getElementById('um-cover-file-label');
        const f = ev.target?.files?.[0];
        if (lbl) lbl.textContent = f ? \`已选封面：\${f.name}\` : '精确 1080×1920（.png / .jpg / .webp）';
      });
      ${tailBootAnchor}`;
  html = html.replace(tailBootAnchor, extraListeners);

  return html;
}

/**
 * Patch the full live Cloudflare Worker source code (v211 -> v212) idempotently.
 */
export function patchLiveWorkerFeat77(sourceCode) {
  let out = patchLiveWorkerFeat77Backend(sourceCode);
  const studioKeys = ['/index.html', '/studio-unified.html', '/console.html', '/admin.html'];
  for (const key of studioKeys) {
    const marker = `"${key}":{"body":`;
    const startPos = out.indexOf(marker);
    if (startPos === -1) continue;
    const bodyJsonStart = startPos + marker.length;
    const typePos = out.indexOf(',"type":', bodyJsonStart);
    if (typePos === -1) continue;
    const rawBodyJson = out.slice(bodyJsonStart, typePos);
    let htmlStr;
    try {
      htmlStr = JSON.parse(rawBodyJson);
    } catch {
      continue;
    }
    if (typeof htmlStr === 'string' && htmlStr.includes('id="view-review"') && !htmlStr.includes(FEAT77_UI_PATCH_MARKER)) {
      const patchedHtml = patchStudioUnifiedFeat77Html(htmlStr);
      out = out.slice(0, bodyJsonStart) + JSON.stringify(patchedHtml) + out.slice(typePos);
    }
  }
  return out;
}
