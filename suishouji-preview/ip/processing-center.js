(() => {
  const root = document.getElementById('processing-center');
  const backlogRoot = document.getElementById('processing-backlog');
  if (!root && !backlogRoot) return;

  const U = globalThis.ProcessingUtils;
  const CONCURRENCY_KEY = 'pa-processing-max-concurrency';
  const ACCEL_BASE = 'http://127.0.0.1:8769';
  const ACCEL_START_CMD = 'nohup node /Users/linzhihao/Desktop/codex/solo-content-workspace/scripts/local-media-accelerator.mjs </dev/null >/tmp/local-media-accelerator.log 2>&1 &';

  let projects = [];
  let videos = [];
  let loaded = false;
  let loading = false;
  let activeTab = 'queue';
  let statusFilter = '';
  let ultraOnly = false;
  let centerDateFilter = '';
  let searchQuery = '';
  let backlogDateFilter = '';
  let backlogFilter = '';
  let backlogQuery = '';
  let maxConcurrency = loadMaxConcurrency();
  let systemState = { online: false, data: null, checkedAt: 0 };
  let systemTimer = null;
  let runnerCloudState = { loaded: false, onlineCount: 0, runners: [], counts: null };
  let benchmarkMountEl = null;
  const expandedCenterIds = new Set();
  let bmState = {
    loaded: false,
    loading: false,
    page: 1,
    limit: 24,
    total: 0,
    totalPages: 1,
    q: '',
    platform: '',
    category: '',
    author: '',
    track: '',
    recommended: false,
    excludeDrama: true,
    dramaExcludedCount: 0,
    minLikes: 0,
    days: 0,
    sort: 'likes',
    categories: [],
    stats: { total: 0, executableTotal: 0, douyin: 0, xiaohongshu: 0, tenK: 0 },
    insights: { loaded: false, recommendedCount: 0, dramaExcludedCount: 0, tracks: [], hotTags: [] },
    items: [],
    error: ''
  };

  let cachedSampleIndex = null;
  function getVisualContext() {
    if (!cachedSampleIndex) {
      const sampleList = [];
      const samplesByUrl = new Map();
      for (const batch of globalThis.MatrixSamples || []) {
        for (const item of batch?.items || []) {
          if (!item) continue;
          sampleList.push(item);
          if (item.url) {
            const raw = String(item.url).trim();
            samplesByUrl.set(raw, item);
            samplesByUrl.set(raw.split('?')[0].replace(/\/+$/, ''), item);
          }
        }
      }
      cachedSampleIndex = { sampleList, samplesByUrl };
    }
    const videosById = new Map((videos || []).map(v => [v.id, v]));
    const frameIds = globalThis.MaterialFrameIds instanceof Set ? globalThis.MaterialFrameIds : new Set();
    return {
      ...cachedSampleIndex,
      videosById,
      frameIds
    };
  }

  function formatCompactTokens(val) {
    const n = Number(val || 0);
    if (!Number.isFinite(n) || n <= 0) return '0';
    if (n >= 1e8) return (n / 1e8).toFixed(2) + ' 亿';
    if (n >= 1e4) return (n / 1e4).toFixed(1) + ' 万';
    return n.toLocaleString('zh-CN');
  }

  async function copyAccelCommand() {
    try {
      await navigator.clipboard.writeText(ACCEL_START_CMD);
      toast('已复制本地加速器启动命令');
    } catch {
      toast('复制失败，请手动运行 scripts/local-media-accelerator.mjs');
    }
  }

  function loadMaxConcurrency() {
    try {
      return U.clampConcurrency(localStorage.getItem(CONCURRENCY_KEY), 3);
    } catch {
      return 3;
    }
  }

  function saveMaxConcurrency(next) {
    maxConcurrency = U.clampConcurrency(next, 3);
    try {
      localStorage.setItem(CONCURRENCY_KEY, String(maxConcurrency));
    } catch {
      /* Ignore storage quota errors. */
    }
  }

  function todayBeijingYMD() {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function extractDriveId(input) {
    const raw = String(input || '').trim();
    if (!raw) return '';
    const m = /\/d\/([A-Za-z0-9_-]{10,})/.exec(raw) || /[?&]id=([A-Za-z0-9_-]{10,})/.exec(raw);
    if (m) return m[1];
    return /^[A-Za-z0-9_-]{15,}$/.test(raw) ? raw : '';
  }

  function normalizeDriveVideo(input) {
    const id = extractDriveId(input);
    if (!id) {
      const url = String(input || '').trim();
      return { driveId: '', previewUrl: url, downloadUrl: url };
    }
    return {
      driveId: id,
      previewUrl: `https://drive.google.com/file/d/${id}/preview`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${id}`
    };
  }

  function normalizeDriveImage(input) {
    const id = extractDriveId(input);
    if (!id) return { driveId: '', primary: String(input || '').trim() };
    return { driveId: id, primary: `https://drive.google.com/thumbnail?id=${id}&sz=w900` };
  }

  function nextQueueOrder() {
    const activeOrders = projects
      .filter(p => U.deriveQueueStatus(p) !== 'completed')
      .map(p => (Number.isFinite(Number(p.queueOrder)) ? Number(p.queueOrder) : 0));
    return (activeOrders.length ? Math.max(...activeOrders) : 0) + 10;
  }

  async function saveProject(project, okMsg) {
    const res = await fetch('/api/canvas/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || '保存加工任务失败');
    const idx = projects.findIndex(p => p.id === data.project.id);
    if (idx >= 0) projects[idx] = data.project;
    else projects.unshift(data.project);
    if (globalThis.VideoCanvas?.reload) void globalThis.VideoCanvas.reload();
    if (okMsg) toast(okMsg);
    renderAll();
    return data.project;
  }

  async function loadProjects(force = false) {
    if (loading || (loaded && !force)) return;
    loading = true;
    renderAll();
    try {
      const [projRes, vidRes] = await Promise.allSettled([
        fetch('/api/canvas/projects', { cache: 'no-store' }),
        fetch('/api/media/videos', { cache: 'no-store' })
      ]);
      if (projRes.status === 'fulfilled' && projRes.value.ok) {
        const data = await projRes.value.json();
        if (Array.isArray(data.projects)) {
          projects = data.projects;
          loaded = true;
        }
      }
      if (vidRes.status === 'fulfilled' && vidRes.value.ok) {
        const vData = await vidRes.value.json();
        if (Array.isArray(vData.videos)) {
          videos = vData.videos;
        }
      }
    } catch {
      /* Keep fallback state. */
    } finally {
      loading = false;
      renderAll();
      void pollSystemMetrics();
    }
  }

  function buildTemplateForCapture(item = {}, opts = {}) {
    const title = String(item.title || item.sourceTitle || '竞品复刻视频').trim().slice(0, 140);
    const workDate = item.workDate || todayBeijingYMD();
    const autoStart = Boolean(opts.autoStart);
    const initialStep = autoStart ? 'script' : 'queued';
    const initialStatus = autoStart ? 'processing' : 'queued';
    const base = globalThis.VideoCanvas?.createEmptyTemplate
      ? globalThis.VideoCanvas.createEmptyTemplate({
          title,
          workDate,
          groupName: item.groupName || (item.sourcePlatform ? `${item.sourcePlatform}竞品复刻` : '竞品复刻'),
          benchmark: item.sourceUrl || item.benchmark || '爆款素材榜对标原作',
          queueStatus: initialStatus,
          queueOrder: nextQueueOrder(),
          currentStep: initialStep,
          stepNote: item.stepNote || (autoStart ? '1:1 复刻脚本' : '待加工库排队中'),
          sourceUrl: item.sourceUrl || '',
          sourceCoverUrl: item.sourceCoverUrl || '',
          sourceLikes: Number.isSafeInteger(item.sourceLikes) && item.sourceLikes >= 0 ? item.sourceLikes : null,
          sourcePlatform: item.sourcePlatform || '',
          sourceAuthor: item.sourceAuthor || ''
        })
      : {
          id: 'cp-' + workDate.replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 6),
          title,
          workDate,
          groupName: item.groupName || '竞品复刻',
          stage: initialStep,
          status: '进行中',
          linkedVideoId: '',
          queueStatus: initialStatus,
          queueOrder: nextQueueOrder(),
          currentStep: initialStep,
          stepNote: item.stepNote || '',
          sourceUrl: item.sourceUrl || '',
          sourceCoverUrl: item.sourceCoverUrl || '',
          sourceLikes: Number.isSafeInteger(item.sourceLikes) && item.sourceLikes >= 0 ? item.sourceLikes : null,
          sourcePlatform: item.sourcePlatform || '',
          sourceAuthor: item.sourceAuthor || '',
          gates: { scriptApproved: false, imagesApproved: false, videoReady: false },
          nodes: [],
          edges: []
        };
    base.stage = initialStep;
    base.queueStatus = initialStatus;
    base.currentStep = initialStep;
    if (autoStart) base.startedAt = new Date().toISOString();
    return base;
  }

  async function enqueueFromCapture(item = {}, opts = {}) {
    await loadProjects(!loaded);
    const cleanUrl = String(item.sourceUrl || '').trim();
    if (cleanUrl) {
      const duplicate = projects.find(p => p.sourceUrl && p.sourceUrl === cleanUrl && U.deriveQueueStatus(p) !== 'completed');
      if (duplicate) {
        const dupQs = U.deriveQueueStatus(duplicate);
        const destName = (dupQs === 'queued' || dupQs === 'paused') ? '待加工库' : '加工中心';
        toast(`该素材已在${destName}（${duplicate.title}）`);
        if (opts.navigateToCenter) switchToProcessingView('queue');
        return { duplicate: true, project: duplicate };
      }
    }
    const autoStart = opts.autoStart !== undefined ? Boolean(opts.autoStart) : false;
    const project = buildTemplateForCapture(item, { autoStart });
    const saved = await saveProject(project);
    const { backlog } = U.partitionProjects(projects);
    const pos = Math.max(1, backlog.findIndex(p => p.id === saved.id) + 1);
    toast(autoStart
      ? `已送入加工中心开跑（${saved.title}）`
      : `已送入待加工库（#${String(pos).padStart(2, '0')}）`);
    if (opts.navigateToCenter) switchToProcessingView('queue');
    return { duplicate: false, project: saved };
  }

  function switchToProcessingView(tab = 'queue') {
    const navBtn = document.querySelector('aside .nav[data-view="processing-center"]');
    if (navBtn && !navBtn.classList.contains('active')) navBtn.click();
    activeTab = tab;
    renderAll();
  }

  function switchToBacklogView() {
    const navBtn = document.querySelector('aside .nav[data-view="processing-backlog"]');
    if (navBtn && !navBtn.classList.contains('active')) navBtn.click();
    renderAll();
  }

  async function openProjectCanvas(projectId) {
    switchToProcessingView('canvas');
    const canvasPane = root?.querySelector('#pc-canvas-pane');
    if (canvasPane && globalThis.VideoCanvas) {
      await globalThis.VideoCanvas.mount(canvasPane, {
        onSynced: () => {
          void loadProjects(true);
          void globalThis.VideoPreview?.reload?.();
        }
      });
      await globalThis.VideoCanvas.openProjectById?.(projectId);
    }
  }

  async function openProjectByVideo(video) {
    switchToProcessingView('canvas');
    const canvasPane = root?.querySelector('#pc-canvas-pane');
    if (canvasPane && globalThis.VideoCanvas) {
      await globalThis.VideoCanvas.mount(canvasPane, {
        onSynced: () => {
          void loadProjects(true);
          void globalThis.VideoPreview?.reload?.();
        }
      });
      await globalThis.VideoCanvas.openProjectByVideo(video);
    }
  }

  function openInContentPreview(videoId) {
    const previewNav = document.querySelector('aside .nav[data-view="video-preview"]');
    if (previewNav) previewNav.click();
    if (videoId && globalThis.VideoPreview?.openVideoById) {
      setTimeout(() => void globalThis.VideoPreview.openVideoById(videoId), 120);
    }
  }

  function applyStepState(project, nextStepKey) {
    const g = project.gates || (project.gates = { scriptApproved: false, imagesApproved: false, videoReady: false });
    project.currentStep = nextStepKey;
    project.stage = nextStepKey;
    if (nextStepKey === 'queued') {
      g.scriptApproved = false;
      g.imagesApproved = false;
      g.videoReady = false;
      project.queueStatus = 'queued';
    } else if (nextStepKey === 'script') {
      g.scriptApproved = false;
      g.imagesApproved = false;
      g.videoReady = false;
      if (!project.startedAt) project.startedAt = new Date().toISOString();
      if (U.deriveQueueStatus(project) === 'queued') project.queueStatus = 'processing';
    } else if (nextStepKey === 'image') {
      g.scriptApproved = true;
      g.imagesApproved = false;
      g.videoReady = false;
      const scriptNode = (project.nodes || []).find(n => n.kind === 'script');
      if (scriptNode) scriptNode.status = '已定稿';
    } else if (nextStepKey === 'video') {
      g.scriptApproved = true;
      g.imagesApproved = true;
      g.videoReady = false;
      for (const n of project.nodes || []) {
        if (n.kind === 'script' || n.kind === 'image') n.status = '已定稿';
      }
    } else if (nextStepKey === 'post') {
      g.scriptApproved = true;
      g.imagesApproved = true;
      g.videoReady = true;
      for (const n of project.nodes || []) {
        if (n.kind === 'script' || n.kind === 'image') n.status = '已定稿';
        if (n.kind === 'clip') n.status = '已生成';
      }
    } else if (nextStepKey === 'done') {
      g.scriptApproved = true;
      g.imagesApproved = true;
      g.videoReady = true;
      project.queueStatus = 'completed';
      project.status = '已出片';
      if (!project.completedAt) project.completedAt = new Date().toISOString();
    }
  }

  async function syncAndCompleteProject(project, mediaInput) {
    const finalNode = (project.nodes || []).find(n => n.kind === 'final');
    const vUrls = normalizeDriveVideo(mediaInput.videoUrl || finalNode?.driveId || finalNode?.videoUrl || '');
    if (!vUrls.previewUrl) throw new Error('请填写 Google Drive 成片链接或 File ID');
    const cUrls = normalizeDriveImage(mediaInput.coverUrl || finalNode?.coverDriveId || finalNode?.coverUrl || '');
    const videoId = (project.linkedVideoId || finalNode?.linkedVideoId || '').trim() ||
      ('vid-' + (project.workDate || todayBeijingYMD()).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 5));
    const [dyTitle = '', dyBody = '', dyTags = ''] = String(finalNode?.douyinPackage || '').split('\n\n');
    const [xhsTitle = '', xhsBody = '', xhsTags = ''] = String(finalNode?.xhsPackage || '').split('\n\n');

    const res = await fetch('/api/media/videos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: videoId,
        title: project.title,
        workDate: project.workDate || todayBeijingYMD(),
        groupName: project.groupName || '竞品复刻',
        status: '待审片',
        storageProvider: 'gdrive',
        videoFileId: '',
        coverFileId: '',
        externalVideoUrl: vUrls.previewUrl,
        externalDownloadUrl: vUrls.downloadUrl || vUrls.previewUrl,
        externalCoverUrl: cUrls.primary,
        specText: mediaInput.specText || finalNode?.specText || '1080×1920 · 30fps · -15 LUFS',
        douyinTitle: dyTitle,
        douyinBody,
        douyinTags,
        xhsTitle,
        xhsBody,
        xhsTags
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || '同步内容预览失败');

    project.linkedVideoId = data.video.id;
    if (finalNode) {
      finalNode.linkedVideoId = data.video.id;
      finalNode.driveId = vUrls.driveId || finalNode.driveId;
      finalNode.videoUrl = vUrls.previewUrl;
      finalNode.downloadUrl = vUrls.downloadUrl || vUrls.previewUrl;
      if (cUrls.primary) {
        finalNode.coverDriveId = cUrls.driveId || finalNode.coverDriveId;
        finalNode.coverUrl = cUrls.primary;
      }
      finalNode.status = '已交付';
    }
    applyStepState(project, 'done');
    project.stepNote = `已直出内容预览（${data.video.id}）`;
    await saveProject(project, `已直出内容预览（${data.video.id}）`);
    void globalThis.VideoPreview?.reload?.();
  }

  function ensureDialogs() {
    let addDialog = document.getElementById('pc-enqueue-dialog');
    if (!addDialog) {
      addDialog = document.createElement('dialog');
      addDialog.id = 'pc-enqueue-dialog';
      addDialog.className = 'vp-dialog';
      addDialog.innerHTML = `
        <div class="vp-dialog-head">
          <h2>加入待加工库</h2>
          <button type="button" class="secondary" id="pc-add-close">关闭</button>
        </div>
        <form id="pc-add-form" class="vp-upload-form">
          <label>任务标题<input type="text" id="pc-in-title" required maxlength="140" placeholder="例如：百万赞口播 1:1 复刻"></label>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
            <label>来源平台<select id="pc-in-platform"><option>抖音</option><option>小红书</option><option>视频号</option><option>其他</option></select></label>
            <label>对标作者<input type="text" id="pc-in-author" maxlength="80" placeholder="@作者"></label>
            <label>生产日期<input type="date" id="pc-in-date" value="${todayBeijingYMD()}"></label>
          </div>
          <label>原作链接<input type="url" id="pc-in-url" maxlength="1000" placeholder="https://..."></label>
          <label>系列分组<input type="text" id="pc-in-group" value="竞品复刻" maxlength="60"></label>
          <label style="display:flex;align-items:center;gap:8px;flex-direction:row;">
            <input type="checkbox" id="pc-in-autostart" style="width:auto;">
            立即送入加工中心开跑（不勾选则放入待加工库）
          </label>
          <div class="actions"><button type="submit" class="primary">确认入库</button></div>
        </form>
      `;
      document.body.append(addDialog);
      addDialog.querySelector('#pc-add-close').onclick = () => addDialog.close();
      addDialog.querySelector('#pc-add-form').addEventListener('submit', async event => {
        event.preventDefault();
        const autoStart = addDialog.querySelector('#pc-in-autostart').checked;
        await enqueueFromCapture({
          title: addDialog.querySelector('#pc-in-title').value.trim(),
          sourcePlatform: addDialog.querySelector('#pc-in-platform').value,
          sourceAuthor: addDialog.querySelector('#pc-in-author').value.trim(),
          workDate: addDialog.querySelector('#pc-in-date').value || todayBeijingYMD(),
          sourceUrl: addDialog.querySelector('#pc-in-url').value.trim(),
          groupName: addDialog.querySelector('#pc-in-group').value.trim() || '竞品复刻'
        }, { autoStart, navigateToCenter: autoStart });
        event.target.reset();
        addDialog.close();
      });
    }

    let completeDialog = document.getElementById('pc-complete-dialog');
    if (!completeDialog) {
      completeDialog = document.createElement('dialog');
      completeDialog.id = 'pc-complete-dialog';
      completeDialog.className = 'vp-dialog';
      completeDialog.innerHTML = `
        <div class="vp-dialog-head">
          <h2>完成加工并直出「内容预览」</h2>
          <button type="button" class="secondary" id="pc-comp-close">关闭</button>
        </div>
        <form id="pc-comp-form" class="vp-upload-form">
          <input type="hidden" id="pc-comp-project-id">
          <p id="pc-comp-title" style="margin:0;font-weight:700;"></p>
          <label>Google Drive 成片链接或 File ID（必填）<input type="text" id="pc-comp-video" required placeholder="https://drive.google.com/file/d/... 或 File ID"></label>
          <label>Google Drive 封面链接或 File ID（可选）<input type="text" id="pc-comp-cover" placeholder="https://drive.google.com/file/d/..."></label>
          <label>成片规格<input type="text" id="pc-comp-spec" value="1080×1920 · 30fps · -15 LUFS"></label>
          <div class="actions"><button type="submit" class="primary">↗ 同步到内容预览</button></div>
        </form>
      `;
      document.body.append(completeDialog);
      completeDialog.querySelector('#pc-comp-close').onclick = () => completeDialog.close();
      completeDialog.querySelector('#pc-comp-form').addEventListener('submit', async event => {
        event.preventDefault();
        const pid = completeDialog.querySelector('#pc-comp-project-id').value;
        const proj = projects.find(p => p.id === pid);
        if (!proj) return;
        try {
          await syncAndCompleteProject(proj, {
            videoUrl: completeDialog.querySelector('#pc-comp-video').value.trim(),
            coverUrl: completeDialog.querySelector('#pc-comp-cover').value.trim(),
            specText: completeDialog.querySelector('#pc-comp-spec').value.trim()
          });
          completeDialog.close();
        } catch (err) {
          toast(err.message || '直出内容预览失败');
        }
      });
    }

    return { addDialog, completeDialog };
  }

  function ensureShell() {
    if (!root) return {};
    if (!root.querySelector('.pc-mode-bar')) {
      root.innerHTML = `
        <div class="pc-shell">
          <div class="pc-mode-bar">
            <div class="pc-mode-tabs" role="tablist" aria-label="加工中心视图">
              <button type="button" class="pc-mode-btn" id="pc-tab-queue" data-pc-tab="queue" role="tab" aria-selected="true">⚙ 加工流水线</button>
              <button type="button" class="pc-mode-btn" id="pc-tab-canvas" data-pc-tab="canvas" role="tab" aria-selected="false">✦ 节点画布</button>
            </div>
            <div class="pc-top-controls" id="pc-top-controls"></div>
          </div>
          <div id="pc-queue-pane"></div>
          <div id="pc-canvas-pane" hidden></div>
        </div>
      `;
      root.querySelector('#pc-tab-queue').onclick = () => {
        activeTab = 'queue';
        renderCenter();
      };
      root.querySelector('#pc-tab-canvas').onclick = () => {
        activeTab = 'canvas';
        renderCenter();
      };
    }
    return {
      queueTabBtn: root.querySelector('#pc-tab-queue'),
      canvasTabBtn: root.querySelector('#pc-tab-canvas'),
      topControls: root.querySelector('#pc-top-controls'),
      queuePane: root.querySelector('#pc-queue-pane'),
      canvasPane: root.querySelector('#pc-canvas-pane')
    };
  }

  async function importReferencePosts() {
    const posts = globalThis.state?.referencePosts || [];
    if (!posts.length) {
      toast('作品资料暂无可导入记录，请先在「爆款素材榜」保存作品');
      return;
    }
    const ctx = getVisualContext();
    let added = 0;
    for (const post of posts.slice(0, 10)) {
      const frameId = post.sourceWorkId && ctx.frameIds.has(post.sourceWorkId) ? post.sourceWorkId : '';
      const sourceCoverUrl = post.coverPath || post.sourceCoverUrl || (frameId ? `/ip/frames/${encodeURIComponent(frameId)}.webp` : '');
      const res = await enqueueFromCapture({
        title: post.title || '对标复刻',
        sourceUrl: post.sourceUrl || '',
        sourceCoverUrl,
        sourceLikes: Number.isSafeInteger(post.likes) && post.likes >= 0 ? post.likes : null,
        sourcePlatform: post.platform || '',
        sourceAuthor: post.account || '',
        stepNote: '来自爆款素材榜'
      }, { autoStart: false });
      if (!res.duplicate) added += 1;
    }
    toast(added ? `已导入 ${added} 条到待加工库` : '作品资料中的素材均已在队列中');
  }

  async function startProjectFromBacklog(proj) {
    const summary = U.summarizePipeline(projects, maxConcurrency);
    if (U.deriveQueueStatus(proj) !== 'processing' && summary.activeConcurrency >= maxConcurrency) {
      if (!confirm(`加工中心并发已达 ${summary.activeConcurrency}/${maxConcurrency} 条上限，确定仍要开跑吗？`)) return;
    }
    proj.queueStatus = 'processing';
    if (U.deriveStep(proj) === 'queued') applyStepState(proj, 'script');
    if (!proj.startedAt) proj.startedAt = new Date().toISOString();
    await saveProject(proj, `已送入加工中心：${proj.title}`);
  }

  async function moveProjectOrder(pid, dir, scopeList) {
    const idx = scopeList.findIndex(p => p.id === pid);
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || targetIdx < 0 || targetIdx >= scopeList.length) return;
    scopeList.forEach((p, i) => { p.queueOrder = (i + 1) * 10; });
    const tmp = scopeList[idx].queueOrder;
    scopeList[idx].queueOrder = scopeList[targetIdx].queueOrder;
    scopeList[targetIdx].queueOrder = tmp;
    await saveProject(scopeList[idx]);
    await saveProject(scopeList[targetIdx], '顺序已更新');
  }

  async function deleteProjectById(pid) {
    const proj = projects.find(p => p.id === pid);
    if (!proj || !confirm(`确定移除「${proj.title}」？`)) return;
    const res = await fetch('/api/canvas/projects/' + encodeURIComponent(pid), { method: 'DELETE' });
    if (res.ok || res.status === 404) {
      projects = projects.filter(p => p.id !== pid);
      if (globalThis.VideoCanvas?.reload) void globalThis.VideoCanvas.reload();
      toast('已移除');
      renderAll();
    }
  }

  function renderFlowDiagram(project) {
    const qs = U.deriveQueueStatus(project);
    const curStep = U.deriveStep(project);
    const curIdx = U.stepIndexOf(curStep);
    const isCompleted = qs === 'completed';
    const isProcessing = qs === 'processing';
    const isWaiting = qs === 'waiting_review';

    return `
      <div class="pc-flow" aria-label="加工流程进度">
        ${U.STEPS.map((s, sIdx) => {
          const state = isCompleted || sIdx < curIdx
            ? 'done'
            : sIdx === curIdx
              ? (isWaiting ? 'waiting' : 'current')
              : 'pending';
          const res = U.resolveStepResource(project, s.key);
          const isCurrent = state === 'current' || state === 'waiting';
          const dotText = state === 'done' ? '✓' : (sIdx === 0 ? '0' : String(sIdx));
          const locatorLabel = state === 'current'
            ? (isProcessing ? '● 当前进行中' : '● 当前位置')
            : state === 'waiting'
              ? '⏸ 待定稿'
              : '';

          let edgeHtml = '';
          if (sIdx < U.STEPS.length - 1) {
            const edgeState = isCompleted || sIdx < curIdx - 1
              ? 'done'
              : (sIdx === curIdx - 1 && isProcessing) || (sIdx === curIdx && isProcessing)
                ? 'flowing'
                : sIdx < curIdx
                  ? 'done'
                  : 'pending';
            edgeHtml = `
              <div class="pc-flow-edge" data-edge-state="${edgeState}" aria-hidden="true">
                <span class="pc-flow-track"></span>
                ${edgeState === 'flowing' ? '<span class="pc-flow-spark"></span>' : ''}
              </div>
            `;
          }

          return `
            <div class="pc-flow-node" data-state="${state}" title="${esc(s.label)} · ${esc(res.model)} · ${esc(res.api)}">
              ${locatorLabel ? `<span class="pc-flow-locator">${locatorLabel}</span>` : ''}
              <div class="pc-flow-head">
                <span class="pc-flow-dot">${dotText}</span>
                <span class="pc-flow-name">${esc(s.shortName)}</span>
              </div>
              <div class="pc-flow-model">${esc(res.model)}</div>
              <div class="pc-flow-api">${esc(res.apiShort)}</div>
              ${isCurrent && res.isConsuming ? '<span class="pc-flow-shimmer" aria-hidden="true"></span>' : ''}
            </div>
            ${edgeHtml}
          `;
        }).join('')}
      </div>
    `;
  }

  function renderSystemCardHtml() {
    if (!systemState.online || !systemState.data) {
      return `
        <div class="pc-sys-card is-offline">
          <div class="pc-sys-head">
            <div>
              <strong>🖥 本机运行内存与算力</strong>
              <span class="pc-sys-badge is-offline">本地加速器未启动</span>
            </div>
            <div class="pc-sys-actions">
              <button type="button" class="pc-btn" data-pc-copy-accel="1">复制启动命令</button>
              <button type="button" class="pc-btn" data-pc-recheck-sys="1">重新检测</button>
            </div>
          </div>
          <p class="pc-sys-desc">检测 <code>127.0.0.1:8769/system</code> 离线。启动本机加速服务后，可实时查看 macOS 内存占用、Swap 与 ffmpeg/python 渲染进程，并解锁 1000x 本地视频秒开。</p>
        </div>
      `;
    }
    const d = systemState.data;
    const pressureMap = { normal: '正常', warn: '偏高', critical: '高压' };
    const pressureLabel = pressureMap[d.pressure] || d.pressure || '正常';
    const pct = Math.max(0, Math.min(100, Number(d.usedPct || 0)));
    return `
      <div class="pc-sys-card is-online" data-pressure="${esc(d.pressure || 'normal')}">
        <div class="pc-sys-head">
          <div>
            <strong>🖥 本机运行内存与算力</strong>
            <span class="pc-sys-badge is-online">● 127.0.0.1:8769 在线</span>
            <span class="pc-sys-pressure" data-pressure="${esc(d.pressure || 'normal')}">内存压力 · ${esc(pressureLabel)}</span>
          </div>
          <div class="pc-sys-metrics">
            <span>总内存 <b>${esc(String(d.totalGb))} GB</b></span>
            <span>已用 <b>${esc(String(d.usedGb))} GB</b>（${esc(String(pct))}%）</span>
            <span>可用 <b>${esc(String(d.freeGb))} GB</b></span>
            <span>Swap <b>${esc(String(d.swapUsedMb ?? 0))} MB</b></span>
            <span>渲染进程（ffmpeg/python）<b>${esc(String(d.activeRenderProcs ?? 0))}</b></span>
          </div>
        </div>
        <div class="pc-sys-meter" aria-hidden="true">
          <div class="pc-sys-meter-fill" style="width:${pct}%"></div>
        </div>
        <div id="pb-benchmark-pool-mount"></div>
      </div>
    `;
  }

  function renderToolMemHtml(compact = false) {
    if (!systemState.online || !systemState.data) {
      return `
        <span class="pc-mem-status is-offline">○ 本机加速器离线</span>
        <button type="button" class="pc-btn pc-mem-copy" data-pc-copy-accel="1">${compact ? '复制启动命令' : '复制加速器启动命令'}</button>
      `;
    }
    const d = systemState.data;
    return `
      <span class="pc-mem-status is-online">● 内存 ${esc(String(d.usedGb))}/${esc(String(d.totalGb))} GB（${esc(String(d.usedPct))}%）· 可用 ${esc(String(d.freeGb))} GB · Swap ${esc(String(d.swapUsedMb))} MB · 渲染 ${esc(String(d.activeRenderProcs ?? 0))}</span>
      <button type="button" class="pc-btn pc-mem-copy" data-pc-copy-accel="1">复制命令</button>
    `;
  }

  function syncSystemMounts() {
    const centerMount = document.getElementById('pc-sys-card-mount');
    if (centerMount) {
      centerMount.innerHTML = renderSystemCardHtml();
      bindSystemActionButtons(centerMount);
    }

    const aside = document.querySelector('aside');
    if (aside) {
      let sideBox = aside.querySelector('.pc-sidebar-mem');
      if (!sideBox) {
        sideBox = document.createElement('div');
        sideBox.className = 'pc-sidebar-mem';
        aside.append(sideBox);
      }
      sideBox.innerHTML = `<div class="pc-sidebar-mem-title">本机算力 / 加速器</div><div class="pc-sidebar-mem-body">${renderToolMemHtml(true)}</div>`;
      bindSystemActionButtons(sideBox);
    }

    for (const targetId of ['skills', 'apis']) {
      const viewEl = document.getElementById(targetId);
      if (!viewEl) continue;
      let bar = viewEl.querySelector('.pc-tool-mem-bar');
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'pc-tool-mem-bar';
        viewEl.prepend(bar);
      }
      bar.innerHTML = `<span class="pc-tool-mem-label">🖥 本机运行内存</span><div class="pc-tool-mem-right">${renderToolMemHtml(false)}</div>`;
      bindSystemActionButtons(bar);
    }
    syncConvProgressMount();
  }

  const CONV_OPEN_KEY = 'suishouji_conv_progress_open_v1';
  let convState = {
    loaded: false,
    loading: false,
    updatedAt: '',
    summary: { total: 0, running: 0, blocked: 0, review: 0, done: 0 },
    items: [],
    apiCosts: null,
    credits: null,
    error: ''
  };
  let costPanelOpen = false;
  let creditsPanelOpen = false;
  let convTimer = null;
  let estimateForm = { route: 'flow_fast', shotCount: 4, includeTts: true };
  let convPanelOpen = (() => {
    try {
      const saved = localStorage.getItem(CONV_OPEN_KEY);
      if (saved === '1') return true;
    } catch { /* ignore */ }
    return false;
  })();

  function estimateProjectCredits(project = {}) {
    const snap = U.resolveGoogleCreditsSnapshot(convState.credits || {});
    const modelStr = String(project.activeModel || project.groupName || project.title || '');
    const isRemotion = /remotion|代码动效|60fps/i.test(modelStr) && !/veo|flow/i.test(modelStr);
    const clipCount = Array.isArray(project.nodes) ? project.nodes.filter(n => n?.kind === 'clip' || n?.type === 'video').length : 0;
    return U.estimateVideoCredits({
      route: isRemotion ? 'remotion_code' : 'flow_fast',
      shotCount: clipCount > 0 ? clipCount : 4,
      remainingFlowCredits: snap.remaining
    });
  }

  function setConvPanelOpen(next) {
    convPanelOpen = Boolean(next);
    try { localStorage.setItem(CONV_OPEN_KEY, convPanelOpen ? '1' : '0'); } catch { /* ignore */ }
    syncConvProgressMount();
  }

  function formatShortTime(iso) {
    if (!iso) return '未同步';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(11, 16) || String(iso);
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function renderConvSummaryText() {
    const s = convState.summary || {};
    if (!convState.loaded) return '读取中…';
    if (!s.total) return '暂无活跃对话';
    const parts = [];
    if (s.blocked) parts.push(`${s.blocked} 待处理`);
    if (s.running) parts.push(`${s.running} 进行中`);
    if (s.review) parts.push(`${s.review} 待收尾`);
    if (s.done) parts.push(`${s.done} 已完成`);
    return parts.join(' · ') || `${s.total} 个对话`;
  }

  function renderConvProgressInner() {
    const s = convState.summary || {};
    const dotClass = s.blocked ? 'is-blocked' : (s.running ? 'is-running' : (s.review ? 'is-review' : 'is-done'));
    const rowsHtml = convState.items.length
      ? convState.items.map(item => `
        <tr data-tone="${esc(item.tone || 'idle')}">
          <td class="pc-conv-col-status"><span class="pc-conv-badge is-${esc(item.tone || 'idle')}">${esc(item.status || '空闲')}</span></td>
          <td class="pc-conv-col-title"><strong>${esc(item.title || '未命名对话')}</strong>${item.pinned ? '<span class="pc-conv-pin">置顶</span>' : ''}</td>
          <td class="pc-conv-col-progress">${esc(item.progress || '—')}</td>
          <td class="pc-conv-col-next">${esc(item.nextStep || '无')}</td>
        </tr>
      `).join('')
      : `<tr><td colspan="4" class="pc-conv-empty">${convState.error ? esc(convState.error) : '暂无同步的对话进度，等待自动上报…'}</td></tr>`;

    return `
      <div class="pc-conv-bar">
        <button type="button" class="pc-conv-trigger ${convPanelOpen ? 'is-open' : ''}" data-pc-conv-toggle="1" aria-expanded="${convPanelOpen ? 'true' : 'false'}">
          <span class="pc-conv-dot ${dotClass}"></span>
          <span class="pc-conv-trigger-title">对话</span>
          <span class="pc-conv-trigger-meta">${esc(renderConvSummaryText())}</span>
          <span class="pc-conv-caret">${convPanelOpen ? '▴' : '▾'}</span>
        </button>
      </div>
      <div class="pc-conv-panel" ${convPanelOpen ? '' : 'hidden'}>
        <div class="pc-conv-panel-head">
          <div class="pc-conv-panel-title">
            <strong>全局对话进度总表</strong>
            <span class="pc-conv-pill">☁️ 云端同步 · 更新 ${esc(formatShortTime(convState.updatedAt))}</span>
          </div>
          <div class="pc-conv-panel-actions">
            <button type="button" class="pc-btn" data-pc-conv-refresh="1">${convState.loading ? '刷新中…' : '🔄 刷新'}</button>
            <button type="button" class="pc-btn" data-pc-conv-close="1">收起</button>
          </div>
        </div>
        <div class="pc-conv-table-wrap">
          <table class="pc-conv-table">
            <thead>
              <tr>
                <th>状态</th>
                <th>对话任务</th>
                <th>当前进度与产出</th>
                <th>卡点 / 下一步</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderCreditsOrbInner() {
    const cr = convState.credits || {};
    const snap = U.resolveGoogleCreditsSnapshot(cr);
    const actRows = snap.activity.length
      ? snap.activity.slice(0, 10).map(a => `
        <tr>
          <td>${esc(a.time || '—')}</td>
          <td>${esc(a.source || 'Google Flow')}</td>
          <td class="pc-credits-val is-live"><strong>${esc(a.delta || '0')}</strong></td>
          <td>${esc(a.detail || '生成扣分')}</td>
        </tr>
      `).join('')
      : `<tr><td colspan="4" class="pc-conv-empty">暂无近期 Google Flow 扣分流水</td></tr>`;

    const otherRows = Array.isArray(cr.accounts) && cr.accounts.length
      ? cr.accounts.map(a => `
        <tr>
          <td><strong>${esc(a.name || '')}</strong><div class="pc-cost-sub">${esc(a.plan || '')}</div></td>
          <td class="pc-credits-val ${a.isLive ? 'is-live' : ''}"><strong>${esc(a.balance || '—')}</strong></td>
          <td>${esc(a.usage || '—')}</td>
          <td><span class="pc-cost-tag ${a.isUltra ? 'is-ultra' : ''}">${esc(a.note || '')}</span></td>
        </tr>
      `).join('')
      : '';

    const kSuffix = snap.monthlyQuota >= 1000 ? `${Math.round(snap.monthlyQuota / 1000)}k` : String(snap.monthlyQuota);
    const tipText = `账号 ${snap.account}｜Flow 剩余 ${snap.quotaText}${snap.refreshDate ? `｜重置: ${snap.refreshDate}` : ''}`;

    return `
      <button type="button" class="pc-credits-orb ${creditsPanelOpen ? 'is-open' : ''}" id="pc-credits-orb" data-pc-credits-toggle="1" title="${esc(tipText)}">
        <span class="pc-credits-orb-lbl">Flow / Gemini</span>
        <strong class="pc-credits-orb-val">${esc(snap.compactText)}<small>/${esc(kSuffix)}</small></strong>
      </button>
      <div class="pc-cost-panel pc-credits-panel" ${creditsPanelOpen ? '' : 'hidden'}>
        <div class="pc-conv-panel-head">
          <div class="pc-conv-panel-title">
            <strong>Gemini &amp; Google Flow 实时积分</strong>
            <span class="pc-conv-pill">${esc(snap.account)} · 同步 ${esc(formatShortTime(snap.syncedAt))}</span>
          </div>
          <div class="pc-conv-panel-actions">
            <a class="pc-btn" href="${esc(snap.activityUrl)}" target="_blank" rel="noopener noreferrer">官方流水 ↗</a>
            <button type="button" class="pc-btn" data-pc-conv-refresh="1">刷新</button>
            <button type="button" class="pc-btn" data-pc-credits-close="1">关闭</button>
          </div>
        </div>
        <div class="pc-cost-kpi-row">
          <div class="pc-cost-kpi">
            <span>Google Flow 剩余积分</span>
            <strong>${esc(snap.quotaText)}</strong>
            <small class="pc-cost-sub">本月已用 ${snap.used} · 每日赠额 ${snap.dailyRemaining}/${snap.dailyQuota}${snap.refreshDate ? ` · 重置 ${esc(snap.refreshDate)}` : ''}</small>
          </div>
          <div class="pc-cost-kpi">
            <span>Gemini（Google AI Ultra）</span>
            <strong>套餐含额（0 额外）</strong>
            <small class="pc-cost-sub">生图/脚本优先走 Ultra · Drive 20 TB</small>
          </div>
        </div>
        <div class="pc-conv-table-wrap">
          <table class="pc-conv-table">
            <thead>
              <tr><th>时间</th><th>来源</th><th>变动</th><th>说明</th></tr>
            </thead>
            <tbody>${actRows}</tbody>
          </table>
        </div>
        ${otherRows ? `
          <details class="pc-sub-details">
            <summary>其他平台余额与核账</summary>
            <div class="pc-conv-table-wrap">
              <table class="pc-conv-table">
                <thead>
                  <tr><th>平台</th><th>余额</th><th>近期消耗</th><th>说明</th></tr>
                </thead>
                <tbody>${otherRows}</tbody>
              </table>
            </div>
          </details>
        ` : ''}
      </div>
    `;
  }

  function renderEstimateResultHtml(est) {
    return `
      <div class="pc-est-grid">
        <div class="pc-est-item">
          <span>预计消耗 Flow 积分</span>
          <strong class="${est.requiresQuoteConfirmation ? 'is-warn' : ''}">${est.requiresQuoteConfirmation ? '先报报价确认' : `${est.flowCredits} 分`}</strong>
        </div>
        <div class="pc-est-item">
          <span>Gemini 生图 / 配音</span>
          <strong>0 分 · TTS ¥${est.ttsRmb.toFixed(2)}</strong>
        </div>
        <div class="pc-est-item">
          <span>生成后剩余 Flow</span>
          <strong>${est.remainingFlowCredits.toLocaleString('en-US')} → ${est.remainingAfter.toLocaleString('en-US')}</strong>
        </div>
        <div class="pc-est-item">
          <span>当前余量可再做</span>
          <strong>${est.affordableVideos !== null ? `约 ${est.affordableVideos} 条` : '不扣 Flow 积分'}</strong>
        </div>
      </div>
      ${est.requiresQuoteConfirmation ? '<div class="pc-est-warn">LibTV 必须严格按 480p + 最便宜首个 6 折模型先报价确认，严禁未经确认扣分。</div>' : ''}
    `;
  }

  function renderCostOrbInner() {
    const snap = U.resolveGoogleCreditsSnapshot(convState.credits || {});
    const est = U.estimateVideoCredits({
      route: estimateForm.route,
      shotCount: estimateForm.shotCount,
      includeTts: estimateForm.includeTts,
      remainingFlowCredits: snap.remaining
    });
    const c = convState.apiCosts || {
      date: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10),
      totalRmb: 0,
      ultraSavedCalls: 0,
      providers: []
    };
    const rmbNum = Number(c.totalRmb || 0);
    const rmbShort = rmbNum >= 100 ? `¥${Math.round(rmbNum)}` : `¥${rmbNum.toFixed(2)}`;
    const rows = Array.isArray(c.providers) && c.providers.length
      ? c.providers.map(p => `
        <tr>
          <td><strong>${esc(p.name || '')}</strong><div class="pc-cost-sub">${esc(p.plan || '')}</div></td>
          <td>${esc(p.todayUsage || '0')}</td>
          <td class="pc-cost-rmb ${p.isIncluded ? 'is-free' : ''}">${esc(p.todayCost || '¥0.00')}</td>
          <td><span class="pc-cost-tag ${p.isIncluded ? 'is-ultra' : ''}">${esc(p.note || '')}</span></td>
        </tr>
      `).join('')
      : `<tr><td colspan="4" class="pc-conv-empty">暂无今日额外 API 消耗</td></tr>`;

    return `
      <button type="button" class="pc-cost-orb ${costPanelOpen ? 'is-open' : ''}" id="pc-cost-orb" data-pc-cost-toggle="1" title="生成前单条视频积分预估（今日额外 ${rmbShort}）">
        <span class="pc-cost-orb-lbl">单条预估</span>
        <strong class="pc-cost-orb-val">${est.requiresQuoteConfirmation ? '待报价' : `~${est.flowCredits} 分`}</strong>
      </button>
      <div class="pc-cost-panel" ${costPanelOpen ? '' : 'hidden'}>
        <div class="pc-conv-panel-head">
          <div class="pc-conv-panel-title">
            <strong>生成前单条视频积分预估</strong>
            <span class="pc-conv-pill">当前余量 ${esc(snap.compactText)} 分</span>
          </div>
          <div class="pc-conv-panel-actions">
            <button type="button" class="pc-btn" data-pc-goto-apis="1">核账页</button>
            <button type="button" class="pc-btn" data-pc-cost-close="1">关闭</button>
          </div>
        </div>
        <div class="pc-est-form">
          <label>生成路线
            <select id="pc-est-route">
              ${Object.values(U.CREDIT_ROUTES).map(r => `<option value="${esc(r.key)}" ${estimateForm.route === r.key ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
            </select>
          </label>
          <label>镜头数
            <input type="number" id="pc-est-shots" min="1" max="20" value="${estimateForm.shotCount}">
          </label>
          <label class="pc-est-check">
            <input type="checkbox" id="pc-est-tts" ${estimateForm.includeTts ? 'checked' : ''}>
            含男声配音 (¥0.30)
          </label>
        </div>
        <div id="pc-est-result" class="pc-est-result">${renderEstimateResultHtml(est)}</div>
        <details class="pc-sub-details">
          <summary>今日实际消耗明细（额外 ${rmbShort} · Ultra 抵扣 ${esc(String(c.ultraSavedCalls || 0))} 次）</summary>
          <div class="pc-conv-table-wrap">
            <table class="pc-conv-table">
              <thead>
                <tr><th>接口 / 服务</th><th>今日调用</th><th>今日费用</th><th>说明</th></tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </details>
      </div>
    `;
  }

  function syncConvProgressMount() {
    const header = document.querySelector('main > header');
    if (!header) return;
    let rightBox = header.querySelector('.pc-header-right');
    if (!rightBox) {
      rightBox = document.createElement('div');
      rightBox.className = 'pc-header-right';
      const storageEl = header.querySelector('.storage-info');
      header.append(rightBox);
      if (storageEl) rightBox.append(storageEl);
    }
    let widget = rightBox.querySelector('.pc-conv-widget');
    if (!widget) {
      widget = document.createElement('div');
      widget.className = 'pc-conv-widget';
      widget.id = 'pc-conv-progress-widget';
      rightBox.prepend(widget);
    }
    widget.innerHTML = renderConvProgressInner();
    widget.querySelector('[data-pc-conv-toggle]')?.addEventListener('click', () => {
      costPanelOpen = false;
      creditsPanelOpen = false;
      setConvPanelOpen(!convPanelOpen);
    });
    widget.querySelector('[data-pc-conv-close]')?.addEventListener('click', () => setConvPanelOpen(false));
    widget.querySelector('[data-pc-conv-refresh]')?.addEventListener('click', () => void pollConvProgress(true));

    let creditsWrap = rightBox.querySelector('.pc-credits-widget');
    if (!creditsWrap) {
      creditsWrap = document.createElement('div');
      creditsWrap.className = 'pc-credits-widget';
      creditsWrap.id = 'pc-credits-progress-widget';
      widget.after(creditsWrap);
    }
    creditsWrap.innerHTML = renderCreditsOrbInner();
    creditsWrap.querySelector('[data-pc-credits-toggle]')?.addEventListener('click', () => {
      creditsPanelOpen = !creditsPanelOpen;
      if (creditsPanelOpen) {
        costPanelOpen = false;
        convPanelOpen = false;
      }
      syncConvProgressMount();
    });
    creditsWrap.querySelector('[data-pc-credits-close]')?.addEventListener('click', () => {
      creditsPanelOpen = false;
      syncConvProgressMount();
    });
    creditsWrap.querySelector('[data-pc-goto-apis]')?.addEventListener('click', () => {
      creditsPanelOpen = false;
      syncConvProgressMount();
      document.querySelector('aside .nav[data-view="apis"]')?.click();
    });
    creditsWrap.querySelector('[data-pc-conv-refresh]')?.addEventListener('click', () => void pollConvProgress(true));

    let costWrap = rightBox.querySelector('.pc-cost-widget');
    if (!costWrap) {
      costWrap = document.createElement('div');
      costWrap.className = 'pc-cost-widget';
      costWrap.id = 'pc-cost-progress-widget';
      creditsWrap.after(costWrap);
    }
    costWrap.innerHTML = renderCostOrbInner();
    costWrap.querySelector('[data-pc-cost-toggle]')?.addEventListener('click', () => {
      costPanelOpen = !costPanelOpen;
      if (costPanelOpen) {
        creditsPanelOpen = false;
        convPanelOpen = false;
      }
      syncConvProgressMount();
    });
    costWrap.querySelector('[data-pc-cost-close]')?.addEventListener('click', () => {
      costPanelOpen = false;
      syncConvProgressMount();
    });
    costWrap.querySelector('[data-pc-goto-apis]')?.addEventListener('click', () => {
      costPanelOpen = false;
      syncConvProgressMount();
      document.querySelector('aside .nav[data-view="apis"]')?.click();
    });
    const refreshEstimateOnly = () => {
      const snap = U.resolveGoogleCreditsSnapshot(convState.credits || {});
      const est = U.estimateVideoCredits({
        route: estimateForm.route,
        shotCount: estimateForm.shotCount,
        includeTts: estimateForm.includeTts,
        remainingFlowCredits: snap.remaining
      });
      const resBox = costWrap.querySelector('#pc-est-result');
      if (resBox) resBox.innerHTML = renderEstimateResultHtml(est);
      const orbVal = costWrap.querySelector('.pc-cost-orb-val');
      if (orbVal) orbVal.textContent = est.requiresQuoteConfirmation ? '待报价' : `~${est.flowCredits} 分`;
    };
    costWrap.querySelector('#pc-est-route')?.addEventListener('change', e => {
      estimateForm.route = e.target.value;
      refreshEstimateOnly();
    });
    costWrap.querySelector('#pc-est-shots')?.addEventListener('input', e => {
      estimateForm.shotCount = Math.min(20, Math.max(1, Number(e.target.value) || 4));
      refreshEstimateOnly();
    });
    costWrap.querySelector('#pc-est-tts')?.addEventListener('change', e => {
      estimateForm.includeTts = Boolean(e.target.checked);
      refreshEstimateOnly();
    });
    costWrap.querySelector('[data-pc-conv-refresh]')?.addEventListener('click', () => void pollConvProgress(true));
  }

  async function pollConvProgress(force = false) {
    if (convState.loading && !force) return;
    convState.loading = true;
    syncConvProgressMount();
    try {
      const res = await fetch('/api/conversations/progress', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      convState = {
        loaded: true,
        loading: false,
        updatedAt: data.updatedAt || '',
        summary: data.summary || { total: (data.items || []).length, running: 0, blocked: 0, review: 0, done: 0 },
        items: Array.isArray(data.items) ? data.items : [],
        apiCosts: data.apiCosts && typeof data.apiCosts === 'object' ? data.apiCosts : convState.apiCosts,
        credits: data.credits && typeof data.credits === 'object' ? data.credits : convState.credits,
        error: ''
      };
    } catch (err) {
      convState.loaded = true;
      convState.loading = false;
      convState.error = '读取云端对话进度失败，请点击刷新重试';
    }
    syncConvProgressMount();
  }

  function ensureConvPolling() {
    if (convTimer) return;
    void pollConvProgress();
    convTimer = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      void pollConvProgress();
    }, 30000);
  }

  function bindSystemActionButtons(scope) {
    scope.querySelectorAll('[data-pc-copy-accel]').forEach(btn => {
      btn.onclick = () => void copyAccelCommand();
    });
    scope.querySelectorAll('[data-pc-recheck-sys]').forEach(btn => {
      btn.onclick = () => void pollSystemMetrics();
    });
  }

  async function pollSystemMetrics() {
    try {
      const rRes = await fetch('/api/runner/status', { cache: 'no-store' });
      if (rRes.ok) {
        const rData = await rRes.json();
        if (rData && rData.ok) {
          runnerCloudState = {
            loaded: true,
            onlineCount: Number(rData.onlineCount || 0),
            runners: Array.isArray(rData.runners) ? rData.runners : [],
            counts: rData.counts || null
          };
        }
      }
    } catch { /* ignore */ }
    const allowLocalProbe = (() => {
      const h = String(globalThis.location?.hostname || '');
      if (h === 'localhost' || h === '127.0.0.1') return true;
      try { localStorage.removeItem('pa-enable-local-accel'); } catch { /* ignore */ }
      return false;
    })();
    if (!allowLocalProbe) {
      systemState = { online: false, data: null, checkedAt: Date.now() };
    } else try {
      const res = await fetch(`${ACCEL_BASE}/system`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(1500)
      });
      if (!res.ok) throw new Error('offline');
      const data = await res.json();
      if (!data || !data.ok) throw new Error('invalid');
      systemState = { online: true, data, checkedAt: Date.now() };
    } catch {
      systemState = { online: false, data: null, checkedAt: Date.now() };
    }
    syncSystemMounts();
  }

  function renderRunnerStripHtml() {
    const runners = runnerCloudState.runners || [];
    const primary = runners.find(r => r.online) || runners[0];
    if (!runnerCloudState.loaded) {
      return '<div class="pc-runner-strip is-loading"><span>⚡ 正在检测云端派单与本机执行器心跳…</span></div>';
    }
    if (!primary || !primary.online) {
      return `
        <div class="pc-runner-strip is-offline">
          <div class="pc-runner-main">
            <span class="pc-runner-dot is-offline"></span>
            <strong>本机执行器离线</strong>
            <span class="pc-runner-meta">云端队列照常接收派单，Mac 启动加速器后自动抢单执行（0 积分 Google Flow 优先）</span>
          </div>
          <button type="button" class="pc-btn" data-pc-copy-accel="1">复制启动命令</button>
        </div>
      `;
    }
    return `
      <div class="pc-runner-strip is-online">
        <div class="pc-runner-main">
          <span class="pc-runner-dot is-online"></span>
          <strong>本机执行器在线 · ${esc(primary.hostname || primary.runnerId)}</strong>
          <span class="pc-runner-meta">并发 ${esc(String(primary.activeCount))}/${esc(String(primary.maxConcurrency))} · 心跳 ${esc(String(primary.ageSec))}s 前${primary.lastLog ? ' · ' + esc(primary.lastLog) : ''}</span>
        </div>
        <span class="pc-runner-caps">${(primary.capabilities || []).map(c => `<span class="pc-runner-cap">${esc(c)}</span>`).join('')}</span>
      </div>
    `;
  }

  async function loadBenchmarkInsights(force = false) {
    if (bmState.insights.loaded && !force) return;
    try {
      const res = await fetch('/api/benchmarks/insights?excludeDrama=' + (bmState.excludeDrama ? '1' : '0'), { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok) {
        bmState.insights = {
          loaded: true,
          recommendedCount: Number(data.recommendedCount || 0),
          dramaExcludedCount: Number(data.dramaExcludedCount || 0),
          tracks: Array.isArray(data.tracks) ? data.tracks : [],
          hotTags: Array.isArray(data.hotTags) ? data.hotTags : []
        };
        renderBenchmarkPoolMount();
      }
    } catch { /* ignore */ }
  }

  async function loadBenchmarkPool(force = false) {
    if (bmState.loading && !force) return;
    bmState.loading = true;
    renderBenchmarkPoolMount();
    if (!bmState.insights.loaded || force) void loadBenchmarkInsights(force);
    try {
      const qs = new URLSearchParams({
        page: String(bmState.page),
        limit: String(bmState.limit),
        sort: bmState.sort,
        excludeDrama: bmState.excludeDrama ? '1' : '0'
      });
      if (bmState.q.trim()) qs.set('q', bmState.q.trim());
      if (bmState.platform) qs.set('platform', bmState.platform);
      if (bmState.category) qs.set('category', bmState.category);
      if (bmState.author.trim()) qs.set('author', bmState.author.trim());
      if (bmState.track) qs.set('track', bmState.track);
      if (bmState.recommended) qs.set('recommended', '1');
      if (bmState.minLikes > 0) qs.set('minLikes', String(bmState.minLikes));
      if (bmState.days > 0) qs.set('days', String(bmState.days));
      const res = await fetch('/api/benchmarks?' + qs.toString(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      bmState.loaded = true;
      bmState.loading = false;
      bmState.total = Number(data.total || 0);
      bmState.totalPages = Number(data.totalPages || 1);
      if (Array.isArray(data.categories)) bmState.categories = data.categories;
      bmState.stats = data.stats || bmState.stats;
      bmState.items = Array.isArray(data.items) ? data.items : [];
      bmState.error = '';
    } catch (err) {
      bmState.loaded = true;
      bmState.loading = false;
      bmState.error = '读取 AI 素材池失败：' + (err?.message || '网络异常');
    }
    renderBenchmarkPoolMount();
  }

  async function enqueueBenchmarkIds(ids, queueStatus = 'queued') {
    if (!ids.length) return;
    try {
      const res = await fetch('/api/benchmarks/enqueue', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-workspace-id': globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001'
        },
        body: JSON.stringify({ ids, queueStatus })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || '入库失败');
      const targetName = queueStatus === 'processing' ? '加工中心' : '待加工库（排队中）';
      toast(`已送入${targetName} ${data.enqueued || 0} 条${data.skipped ? `（跳过重复 ${data.skipped} 条）` : ''}`);
      await loadProjects(true);
    } catch (err) {
      toast('送入失败：' + (err?.message || '网络异常'));
    }
  }

  function renderBenchmarkPoolMount() {
    const host = benchmarkMountEl || document.getElementById('data-benchmark-pool-mount');
    if (!host) return;
    const st = bmState.stats || {};
    const dramaExcluded = Number(bmState.insights.dramaExcludedCount || 0);
    const executableTotal = Number(st.executableTotal || bmState.total || st.total || 0);
    host.innerHTML = `
      <section class="pb-pool-panel" aria-label="AI爆款素材库">
        <div class="pb-pool-head">
          <div>
            <h3 class="pb-pool-title">🔥 AI 爆款素材库 · 分类精选（云端池）</h3>
            <p class="pb-pool-sub">当前可复刻 AI 素材 <b>${executableTotal.toLocaleString('zh-CN')}</b> 条（总抓取 ${Number(st.total || 0).toLocaleString('zh-CN')} 条 · 抖音 ${Number(st.douyin || 0).toLocaleString('zh-CN')} · 小红书 ${Number(st.xiaohongshu || 0).toLocaleString('zh-CN')}）</p>
          </div>
          <div class="pb-pool-actions">
            <label class="pb-drama-toggle" title="短剧/漫剧多角色剧情目前能力暂不承接，默认自动过滤">
              <input type="checkbox" id="pb-exclude-drama" ${bmState.excludeDrama ? 'checked' : ''}>
              <span>过滤不可做短剧/漫剧${dramaExcluded ? `（已隐藏 ${dramaExcluded} 条）` : ''}</span>
            </label>
            <button type="button" class="pc-btn ${bmState.recommended ? 'primary' : ''}" id="pb-pool-rec-btn">✨ 推荐我做${bmState.insights.recommendedCount ? ` (${bmState.insights.recommendedCount.toLocaleString('zh-CN')})` : ''}</button>
            <button type="button" class="pc-btn" id="pb-pool-refresh">${bmState.loading ? '载入中…' : '刷新素材池'}</button>
            <button type="button" class="pc-btn primary" id="pb-pool-batch-10" ${bmState.items.length ? '' : 'disabled'}>批量加入待加工排队 (前10条)</button>
          </div>
        </div>
        ${bmState.insights.tracks.length ? `
          <div class="pb-insights-grid" role="group" aria-label="AI赛道爆款汇总">
            ${bmState.insights.tracks.map(t => `
              <button type="button" class="pb-track-card ${bmState.track === t.id ? 'is-active' : ''}" data-bm-track="${esc(t.id)}">
                <div class="pb-track-top">
                  <strong>${esc(t.name)}</strong>
                  <span class="pb-track-badge">${esc(t.badge)}</span>
                </div>
                <div class="pb-track-metrics">
                  <span>万赞率 <b>${esc(String(t.tenKRate))}%</b></span>
                  <span>收藏/赞 <b>${esc(String(t.saveRatio))}%</b></span>
                  <span>${Number(t.count || 0).toLocaleString('zh-CN')} 条</span>
                </div>
              </button>
            `).join('')}
          </div>
        ` : ''}
        ${bmState.insights.hotTags.length ? `
          <div class="pb-tag-cloud" aria-label="高爆标签云">
            <span class="pb-tag-label">🏷 高爆标签：</span>
            ${bmState.insights.hotTags.map(t => `
              <button type="button" class="pb-tag-pill ${bmState.q === t.tag ? 'is-active' : ''}" data-bm-tag="${esc(t.tag)}" title="出现 ${t.count} 次 · 均赞 ${t.avgLikes}">
                ${esc(t.tag)} <small>${esc(String(t.tenKRate))}%万赞</small>
              </button>
            `).join('')}
          </div>
        ` : ''}
        <div class="pb-pool-filters">
          <input type="search" id="pb-pool-q" value="${esc(bmState.q)}" placeholder="搜 AI 关键词 / 博主名 / 标签（如：Agent、一人公司、#AIGC）…">
          <select id="pb-pool-platform">
            <option value="">全部平台</option>
            <option value="抖音" ${bmState.platform === '抖音' ? 'selected' : ''}>抖音</option>
            <option value="小红书" ${bmState.platform === '小红书' ? 'selected' : ''}>小红书</option>
          </select>
          <select id="pb-pool-category">
            <option value="">全部分类标签</option>
            ${(bmState.categories || []).map(c => `<option value="${esc(c.name)}" ${bmState.category === c.name ? 'selected' : ''}>${esc(c.name)} (${esc(String(c.count))})</option>`).join('')}
          </select>
          <select id="pb-pool-days">
            <option value="0" ${bmState.days === 0 ? 'selected' : ''}>全部抓取时间</option>
            <option value="7" ${bmState.days === 7 ? 'selected' : ''}>近 7 天</option>
            <option value="30" ${bmState.days === 30 ? 'selected' : ''}>近 30 天</option>
          </select>
          <select id="pb-pool-likes">
            <option value="0" ${bmState.minLikes === 0 ? 'selected' : ''}>全部点赞</option>
            <option value="1000" ${bmState.minLikes === 1000 ? 'selected' : ''}>1,000+ 赞</option>
            <option value="10000" ${bmState.minLikes === 10000 ? 'selected' : ''}>1万+ 爆款</option>
            <option value="100000" ${bmState.minLikes === 100000 ? 'selected' : ''}>10万+ 超级爆款</option>
          </select>
          <select id="pb-pool-sort">
            <option value="likes" ${bmState.sort === 'likes' ? 'selected' : ''}>按点赞最高</option>
            <option value="scraped" ${bmState.sort === 'scraped' ? 'selected' : ''}>按抓取时间最新</option>
            <option value="saves" ${bmState.sort === 'saves' ? 'selected' : ''}>按收藏最高（干货）</option>
            <option value="recent" ${bmState.sort === 'recent' ? 'selected' : ''}>按最新发布</option>
          </select>
        </div>
        ${bmState.author ? `<div style="display:flex;align-items:center;gap:10px;margin:0 0 10px;padding:6px 12px;border-radius:8px;background:#eef7f0;border:1px solid #c6e0cd;font-size:13px;color:#14532d;"><span>当前仅看对标账号：<strong>@${esc(bmState.author)}</strong></span><button type="button" class="pc-btn" id="pb-clear-author">× 查看全部</button></div>` : ''}
        ${bmState.error ? `<div class="empty">${esc(bmState.error)}</div>` : ''}
        <div class="pb-pool-grid">
          ${bmState.items.length ? bmState.items.map(it => {
            const coverSrc = U.toProxyCoverUrl ? U.toProxyCoverUrl(it.coverUrl) : (it.coverUrl || '');
            const likesText = U.formatLikesCompact(it.likes) || String(it.likes || 0);
            const savesText = it.collects ? (U.formatLikesCompact(it.collects) || String(it.collects)) : '';
            const fallbackPoster = `
              <div class="pb-pool-poster">
                <span class="pb-pool-poster-plat">${esc(it.platform || '抖音')}</span>
                <strong class="pb-pool-poster-title">${esc(it.title || 'AI 爆款')}</strong>
                ${it.author ? `<span class="pb-pool-poster-author">@${esc(it.author)}</span>` : ''}
              </div>
            `;
            const coverInner = coverSrc
              ? `<img src="${esc(coverSrc)}" alt="${esc(it.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.hidden=false;">${fallbackPoster.replace('<div class="pb-pool-poster">', '<div class="pb-pool-poster" hidden>')}`
              : fallbackPoster;
            const coverEl = it.sourceUrl
              ? `<a class="pb-pool-cover" href="${esc(it.sourceUrl)}" target="_blank" rel="noopener noreferrer" title="打开原视频">${coverInner}</a>`
              : `<div class="pb-pool-cover">${coverInner}</div>`;
            return `
            <article class="pb-pool-card">
              <div class="pb-pool-media">
                ${coverEl}
                <div class="pb-pool-overlay-top">
                  <span class="pb-metric-badge">${esc(it.platform || '抖音')}</span>
                  <span class="pb-metric-badge is-likes">♥ ${esc(likesText)}</span>
                </div>
                ${savesText ? `<div class="pb-pool-overlay-bottom"><span class="pb-metric-badge is-saves">★ ${esc(savesText)}</span>${it.publishDate ? `<span class="pb-pool-date-chip">${esc(it.publishDate)}</span>` : ''}</div>` : (it.publishDate ? `<div class="pb-pool-overlay-bottom"><span class="pb-pool-date-chip">${esc(it.publishDate)}</span></div>` : '')}
              </div>
              <div class="pb-pool-card-body">
                ${it.sourceUrl
                  ? `<a class="pb-pool-card-title" href="${esc(it.sourceUrl)}" target="_blank" rel="noopener noreferrer" title="${esc(it.title)}">${esc(it.title)}</a>`
                  : `<div class="pb-pool-card-title" title="${esc(it.title)}">${esc(it.title)}</div>`}
                <div class="pb-pool-card-meta">${it.category ? `<span class="pb-cat-chip">${esc(it.category)}</span>` : ''}${it.author ? ` @${esc(it.author)}` : ''}</div>
              </div>
              <div class="pb-pool-card-ops">
                <button type="button" class="pc-btn" data-bm-enqueue="${esc(it.id)}">+ 加入待加工</button>
                <button type="button" class="pc-btn primary" data-bm-start="${esc(it.id)}">立即开跑</button>
              </div>
            </article>
            `;
          }).join('') : `<div class="empty pb-empty">${bmState.loading ? '正在读取云端 AI 爆款素材库…' : '暂无匹配素材，可放宽筛选条件或运行采集脚本入库。'}</div>`}
        </div>
        <div class="pb-pool-pager">
          <span>第 ${bmState.page} / ${bmState.totalPages} 页 · 共 ${bmState.total.toLocaleString('zh-CN')} 条匹配</span>
          <div>
            <button type="button" class="pc-btn" id="pb-pool-prev" ${bmState.page <= 1 ? 'disabled' : ''}>上一页</button>
            <button type="button" class="pc-btn" id="pb-pool-next" ${bmState.page >= bmState.totalPages ? 'disabled' : ''}>下一页</button>
          </div>
        </div>
      </section>
    `;
    host.querySelector('#pb-exclude-drama')?.addEventListener('change', e => {
      bmState.excludeDrama = Boolean(e.target.checked);
      bmState.track = '';
      bmState.page = 1;
      void loadBenchmarkInsights(true);
      void loadBenchmarkPool(true);
    });
    host.querySelector('#pb-pool-rec-btn')?.addEventListener('click', () => {
      bmState.recommended = !bmState.recommended;
      bmState.page = 1;
      void loadBenchmarkPool(true);
    });
    host.querySelectorAll('[data-bm-track]').forEach(btn => {
      btn.onclick = () => {
        const next = btn.dataset.bmTrack;
        bmState.track = bmState.track === next ? '' : next;
        bmState.page = 1;
        void loadBenchmarkPool(true);
      };
    });
    host.querySelectorAll('[data-bm-tag]').forEach(btn => {
      btn.onclick = () => {
        const next = btn.dataset.bmTag;
        bmState.q = bmState.q === next ? '' : next;
        bmState.page = 1;
        void loadBenchmarkPool(true);
      };
    });
    host.querySelector('#pb-pool-refresh')?.addEventListener('click', () => { void loadBenchmarkInsights(true); void loadBenchmarkPool(true); });
    host.querySelector('#pb-pool-batch-10')?.addEventListener('click', () => {
      const ids = bmState.items.slice(0, 10).map(x => x.id);
      void enqueueBenchmarkIds(ids, 'queued');
    });
    const qInput = host.querySelector('#pb-pool-q');
    if (qInput) {
      let t = null;
      qInput.oninput = () => {
        bmState.q = qInput.value;
        bmState.page = 1;
        clearTimeout(t);
        t = setTimeout(() => void loadBenchmarkPool(true), 260);
      };
    }
    host.querySelector('#pb-pool-platform')?.addEventListener('change', e => { bmState.platform = e.target.value; bmState.page = 1; void loadBenchmarkPool(true); });
    host.querySelector('#pb-pool-category')?.addEventListener('change', e => { bmState.category = e.target.value; bmState.page = 1; void loadBenchmarkPool(true); });
    host.querySelector('#pb-pool-days')?.addEventListener('change', e => { bmState.days = Number(e.target.value || 0); bmState.page = 1; void loadBenchmarkPool(true); });
    host.querySelector('#pb-pool-likes')?.addEventListener('change', e => { bmState.minLikes = Number(e.target.value || 0); bmState.page = 1; void loadBenchmarkPool(true); });
    host.querySelector('#pb-pool-sort')?.addEventListener('change', e => { bmState.sort = e.target.value; bmState.page = 1; void loadBenchmarkPool(true); });
    host.querySelector('#pb-clear-author')?.addEventListener('click', () => { bmState.author = ''; bmState.page = 1; void loadBenchmarkPool(true); });
    host.querySelector('#pb-pool-prev')?.addEventListener('click', () => { if (bmState.page > 1) { bmState.page--; void loadBenchmarkPool(true); } });
    host.querySelector('#pb-pool-next')?.addEventListener('click', () => { if (bmState.page < bmState.totalPages) { bmState.page++; void loadBenchmarkPool(true); } });
    host.querySelectorAll('[data-bm-enqueue]').forEach(btn => {
      btn.onclick = () => void enqueueBenchmarkIds([btn.dataset.bmEnqueue], 'queued');
    });
    host.querySelectorAll('[data-bm-start]').forEach(btn => {
      btn.onclick = () => void enqueueBenchmarkIds([btn.dataset.bmStart], 'processing');
    });
  }

  function mountBenchmarkPool(hostEl) {
    if (!hostEl) return;
    benchmarkMountEl = hostEl;
    if (!bmState.loaded && !bmState.loading) {
      void loadBenchmarkPool();
    } else {
      renderBenchmarkPoolMount();
    }
  }

  function ensureSystemPolling() {
    if (systemTimer) return;
    void pollSystemMetrics();
    systemTimer = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      void pollSystemMetrics();
    }, 5000);
  }

  function renderBacklog() {
    if (!backlogRoot || backlogRoot.hidden) return;
    const prevFocus = document.activeElement?.id === 'pb-search-input';
    const selStart = prevFocus ? document.activeElement.selectionStart : null;
    const selEnd = prevFocus ? document.activeElement.selectionEnd : null;

    const { backlog } = U.partitionProjects(projects);
    const summary = U.summarizePipeline(projects, maxConcurrency);
    const dateCounts = new Map();
    for (const p of backlog) {
      const d = p.workDate || '未标日期';
      dateCounts.set(d, (dateCounts.get(d) || 0) + 1);
    }
    const backlogDates = [...dateCounts.keys()].sort((a, b) => b.localeCompare(a));

    const ctx = getVisualContext();
    const q = backlogQuery.trim().toLowerCase();
    const filtered = backlog.filter(p => {
      const qs = U.deriveQueueStatus(p);
      if (backlogFilter && qs !== backlogFilter) return false;
      if (backlogDateFilter && (p.workDate || '未标日期') !== backlogDateFilter) return false;
      if (q) {
        const hay = [p.id, p.title, p.groupName, p.sourcePlatform, p.sourceAuthor].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    backlogRoot.innerHTML = `
      <div class="pc-shell">
        <div class="pc-mode-bar">
          <div class="pb-head-left">
            <h2 class="pb-title">待加工库（${backlog.length}）</h2>
            <span class="pc-conc-pill ${summary.isOverCapacity ? 'is-over' : ''}">并发 ${summary.activeConcurrency}/${summary.maxConcurrency}</span>
            <button type="button" class="pc-btn" id="pb-goto-benchmarks">爆款榜选片</button>
            <button type="button" class="pc-btn" id="pb-goto-center">加工中心 →</button>
          </div>
          <div class="pc-top-controls">
            <button type="button" class="pc-btn" id="pb-refresh-btn">${loading ? '载入中…' : '刷新'}</button>
            <button type="button" class="pc-btn" id="pb-import-btn">导入</button>
            <button type="button" class="pc-btn primary" id="pb-add-btn">+ 入库排队</button>
          </div>
        </div>
        <div class="pb-queue-note">从爆款素材榜加入的任务在此排队；支持鼠标拖拽卡片调整优先顺序，点击「开始加工」送入加工中心。</div>

        ${backlogDates.length ? `
          <div class="pb-date-strip" role="group" aria-label="待加工日期总览">
            <button type="button" class="pb-date-pill" aria-pressed="${backlogDateFilter === ''}" data-pb-date="">
              全部日期 (${backlog.length})
            </button>
            ${backlogDates.map(d => `
              <button type="button" class="pb-date-pill" aria-pressed="${backlogDateFilter === d}" data-pb-date="${esc(d)}">
                📅 ${esc(d)} (${dateCounts.get(d)})
              </button>
            `).join('')}
          </div>
        ` : ''}

        <div class="pc-filters">
          <select id="pb-status-filter" aria-label="筛选状态">
            <option value="">全部状态 (${backlog.length})</option>
            <option value="queued" ${backlogFilter === 'queued' ? 'selected' : ''}>排队中</option>
            <option value="paused" ${backlogFilter === 'paused' ? 'selected' : ''}>已暂停</option>
          </select>
          <input type="search" id="pb-search-input" value="${esc(backlogQuery)}" placeholder="搜索标题、来源平台或作者…">
        </div>

        <div class="pb-card-grid">
          ${filtered.length ? filtered.map((p, idx) => {
            const qs = U.deriveQueueStatus(p);
            const parsed = U.parseBacklogTitle(p.title);
            const vis = U.resolveBacklogVisual(p, ctx);
            const likesText = U.formatLikesCompact(vis.sourceLikes);
            const metricBadge = likesText
              ? `<span class="pb-metric-badge is-likes">♥ ${esc(likesText)}</span>`
              : parsed.slotLabel
                ? `<span class="pb-metric-badge is-slot">📅 ${esc(parsed.slotLabel)}</span>`
                : p.sourcePlatform
                  ? `<span class="pb-metric-badge">${esc(p.sourcePlatform)}</span>`
                  : '';

            const posterHtml = `
              <div class="pb-poster">
                <span class="pb-poster-group">${esc(p.groupName || '排期选题')}</span>
                ${parsed.topicCode ? `<strong class="pb-poster-code">${esc(parsed.topicCode)}</strong>` : ''}
                <span class="pb-poster-text">${esc(parsed.cleanTitle)}</span>
                <span class="pb-poster-foot">${esc(parsed.slotLabel || p.workDate || '待加工')}</span>
              </div>
            `;

            const coverInner = vis.coverUrl
              ? `<img src="${esc(vis.coverUrl)}" alt="${esc(parsed.cleanTitle)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.hidden=false;">${posterHtml.replace('<div class="pb-poster">', '<div class="pb-poster" hidden>')}`
              : posterHtml;

            const coverWrap = p.sourceUrl
              ? `<a class="pb-cover" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer" title="新标签页打开原作链接">${coverInner}</a>`
              : `<button type="button" class="pb-cover pb-cover-btn" data-pc-open-canvas="${esc(p.id)}" title="打开画布预览">${coverInner}</button>`;

            const titleNode = p.sourceUrl
              ? `<a class="pb-card-title-link" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer"><h3 class="pb-card-title">${esc(parsed.cleanTitle)}</h3></a>`
              : `<h3 class="pb-card-title">${esc(parsed.cleanTitle)}</h3>`;

            const subMeta = [p.sourcePlatform, p.sourceAuthor].filter(Boolean).join(' · ') || [p.groupName, p.workDate].filter(Boolean).join(' · ');
            const projEst = estimateProjectCredits(p);

            return `
              <article class="pb-card" draggable="true" data-project-id="${esc(p.id)}" data-qstatus="${esc(qs)}">
                <div class="pb-media-wrap">
                  ${coverWrap}
                  <div class="pb-overlay-top">
                    <span class="pc-order-no">#${String(idx + 1).padStart(2, '0')}</span>
                    <span class="pc-status-pill" data-qstatus="${esc(qs)}">${qs === 'paused' ? '已暂停' : '排队制作中'}</span>
                  </div>
                  <div class="pb-overlay-bottom">${metricBadge}<span class="pb-drag-hint">⠿ 拖动</span></div>
                </div>
                <div class="pb-card-body">
                  ${titleNode}
                  ${subMeta ? `<div class="pb-card-sub">${esc(subMeta)}</div>` : ''}
                  <div class="pc-card-est">${esc(projEst.summaryText)}</div>
                </div>
                <div class="pb-card-foot">
                  <button type="button" class="pc-btn primary pb-start-btn" data-pb-start="${esc(p.id)}">▶ 立即开始加工</button>
                  <div class="pb-foot-split">
                    <button type="button" class="pc-btn" data-pc-open-canvas="${esc(p.id)}">画布</button>
                    <button type="button" class="pc-btn danger pb-del-btn" data-pc-delete="${esc(p.id)}">移出</button>
                  </div>
                </div>
              </article>
            `;
          }).join('') : `<div class="empty pb-empty">${loaded ? '当前待加工排队为空，请到「1.1 爆款素材榜」挑选要做的 AI 视频加入排队。' : '正在载入待加工库…'}</div>`}
        </div>
      </div>
    `;

    backlogRoot.querySelector('#pb-goto-benchmarks')?.addEventListener('click', () => {
      document.querySelector('aside .nav[data-view="data"]')?.click();
    });
    backlogRoot.querySelector('#pb-goto-center').onclick = () => switchToProcessingView('queue');
    backlogRoot.querySelector('#pb-refresh-btn').onclick = () => void loadProjects(true);
    backlogRoot.querySelector('#pb-import-btn').onclick = () => void importReferencePosts();
    backlogRoot.querySelector('#pb-add-btn').onclick = () => {
      const { addDialog } = ensureDialogs();
      addDialog.querySelector('#pc-in-autostart').checked = false;
      addDialog.showModal();
    };
    backlogRoot.querySelectorAll('[data-pb-date]').forEach(btn => {
      btn.onclick = () => {
        const next = btn.dataset.pbDate;
        backlogDateFilter = backlogDateFilter === next ? '' : next;
        renderBacklog();
      };
    });
    backlogRoot.querySelector('#pb-status-filter').onchange = e => { backlogFilter = e.target.value; renderBacklog(); };
    backlogRoot.querySelector('#pb-search-input').oninput = e => { backlogQuery = e.target.value; renderBacklog(); };

    backlogRoot.querySelectorAll('[data-pb-start]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pbStart);
        if (proj) await startProjectFromBacklog(proj);
      };
    });
    backlogRoot.querySelectorAll('[data-pb-move]').forEach(btn => {
      btn.onclick = async () => {
        const [pid, dir] = btn.dataset.pbMove.split(':');
        await moveProjectOrder(pid, dir, backlog);
      };
    });
    backlogRoot.querySelectorAll('[data-pc-open-canvas]').forEach(btn => {
      btn.onclick = () => void openProjectCanvas(btn.dataset.pcOpenCanvas);
    });
    backlogRoot.querySelectorAll('[data-pc-delete]').forEach(btn => {
      btn.onclick = () => void deleteProjectById(btn.dataset.pcDelete);
    });

    let dragId = '';
    backlogRoot.querySelectorAll('.pb-card[draggable="true"]').forEach(card => {
      card.addEventListener('dragstart', e => {
        dragId = card.dataset.projectId || '';
        card.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', dragId);
        }
      });
      card.addEventListener('dragover', e => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        card.classList.add('is-drag-over');
      });
      card.addEventListener('dragleave', () => {
        card.classList.remove('is-drag-over');
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('is-dragging');
        backlogRoot.querySelectorAll('.pb-card.is-drag-over').forEach(el => el.classList.remove('is-drag-over'));
      });
      card.addEventListener('drop', async e => {
        e.preventDefault();
        card.classList.remove('is-drag-over');
        const targetId = card.dataset.projectId || '';
        const sourceId = dragId || e.dataTransfer?.getData('text/plain') || '';
        if (!sourceId || !targetId || sourceId === targetId) return;
        const ordered = [...backlog];
        const fromIdx = ordered.findIndex(x => x.id === sourceId);
        const toIdx = ordered.findIndex(x => x.id === targetId);
        if (fromIdx < 0 || toIdx < 0) return;
        const [moved] = ordered.splice(fromIdx, 1);
        ordered.splice(toIdx, 0, moved);
        ordered.forEach((item, idx) => { item.queueOrder = (idx + 1) * 10; });
        renderBacklog();
        try {
          await Promise.all(ordered.map(item => saveProject(item)));
          toast(`已调整顺序：「${U.parseBacklogTitle(moved.title).cleanTitle}」排第 ${toIdx + 1} 位`);
        } catch {
          toast('排序保存失败，请重试');
        }
      });
    });

    if (prevFocus) {
      const input = backlogRoot.querySelector('#pb-search-input');
      if (input) {
        input.focus({ preventScroll: true });
        if (selStart !== null && selEnd !== null) input.setSelectionRange(selStart, selEnd);
      }
    }
  }

  function renderWorkflowDetailDrawer(project) {
    const nodes = Array.isArray(project.nodes) ? project.nodes : [];
    const normKind = n => n?.kind || (n?.type === 'script' ? 'script' : n?.type === 'image' ? 'image' : n?.type === 'video' ? 'clip' : 'final');
    const scriptNode = nodes.find(n => normKind(n) === 'script');
    const imageNodes = nodes.filter(n => normKind(n) === 'image');
    const clipNodes = nodes.filter(n => normKind(n) === 'clip');
    const finalNode = nodes.find(n => normKind(n) === 'final');

    const scriptText = scriptNode?.hookText || scriptNode?.scriptContent || scriptNode?.data?.prompt || project.stepNote || '等待拆解对标脚本与逐镜钩子';
    const imgImgs = imageNodes.map(n => {
      const rawUrl = n.imageUrl || n.data?.imageUrl || (n.driveId ? `https://drive.google.com/thumbnail?id=${n.driveId}&sz=w600` : '');
      const src = rawUrl ? (U.toProxyCoverUrl ? U.toProxyCoverUrl(rawUrl) : rawUrl) : '';
      return { title: n.frameRole || n.title || '关键帧', src, prompt: n.prompt || n.data?.prompt || '' };
    });
    const t2iPrompt = imgImgs.map(x => x.prompt).filter(Boolean).join(' | ') || `【Gemini 文生图】按脚本第1镜生成 9:16 深色曜石高密视觉首尾帧（无数字人、无水印）`;
    const i2vPrompt = clipNodes.map(n => n.prompt || n.data?.prompt || '').filter(Boolean).join(' | ') || `【Google Flow 图生视频】Veo 3.1 Fast 首尾帧物理推演（前0.2s稳锁首帧、末0.3s稳锁尾帧）`;
    const clipSpec = clipNodes[0]?.modelSpec || 'Google Flow Veo 3.1 Fast / Remotion 60FPS';
    const voiceInfo = project.voiceSpec || '沉稳磁性男声 male-qn-jingying-jingpin · -14.8 LUFS · 盲审≥88分';

    return `
      <div class="pc-workflow-drawer">
        <div class="pc-wf-grid">
          <div class="pc-wf-box">
            <div class="pc-wf-head"><strong>① 拉片与脚本拆解</strong><span>${esc(scriptNode?.status || (project.gates?.scriptApproved ? '已定稿' : '待定稿'))}</span></div>
            <p class="pc-wf-text">${esc(scriptText)}</p>
          </div>
          <div class="pc-wf-box">
            <div class="pc-wf-head"><strong>② 文生图（Gemini 首尾帧）</strong><span>${imgImgs.filter(x => x.src).length}/${Math.max(1, imgImgs.length)} 帧图</span></div>
            ${imgImgs.some(x => x.src) ? `<div class="pc-wf-thumbs">${imgImgs.filter(x => x.src).slice(0, 2).map(x => `<img src="${esc(x.src)}" alt="${esc(x.title)}" loading="lazy" referrerpolicy="no-referrer">`).join('')}</div>` : ''}
            <p class="pc-wf-text">${esc(t2iPrompt)}</p>
          </div>
          <div class="pc-wf-box">
            <div class="pc-wf-head"><strong>③ 图生视频（Flow / 60FPS）</strong><span>${esc(clipSpec)}</span></div>
            <p class="pc-wf-text">${esc(i2vPrompt)}</p>
          </div>
          <div class="pc-wf-box">
            <div class="pc-wf-head"><strong>④ 男声终混 & ⑤ 内容预览</strong><span>${esc(finalNode?.linkedVideoId || '待出片')}</span></div>
            <p class="pc-wf-text">${esc(voiceInfo)}</p>
          </div>
        </div>
      </div>
    `;
  }

  function renderCenter() {
    if (!root || root.hidden) return;
    const { queueTabBtn, canvasTabBtn, topControls, queuePane, canvasPane } = ensureShell();
    queueTabBtn.setAttribute('aria-selected', String(activeTab === 'queue'));
    canvasTabBtn.setAttribute('aria-selected', String(activeTab === 'canvas'));
    queuePane.hidden = activeTab !== 'queue';
    canvasPane.hidden = activeTab !== 'canvas';

    const summary = U.summarizePipeline(projects, maxConcurrency);
    const consumption = U.summarizeActiveConsumption(projects);
    const usageTotals = U.summarizeUsageTotals ? U.summarizeUsageTotals(projects) : null;
    const syncedUsage = globalThis.SyncedCatalog?.usageSummary || {};
    const overview = U.summarizeWorkbenchOverview(projects, videos, {
      selectedDate: centerDateFilter,
      maxConcurrency,
      resources: globalThis.state?.resources || [],
      syncedUsage
    });

    const cjSpent = overview.billing.chanjingBeans;
    const cjRem = overview.billing.chanjingRemainingBeans;
    const eiBal = overview.billing.everyinfraBalanceUsd;
    const liveVideosCount = overview.output.totalVideos;

    topControls.innerHTML = `
      <span class="pc-conc-pill ${summary.isOverCapacity ? 'is-over' : ''}">
        并发 ${summary.activeConcurrency} / ${summary.maxConcurrency}
        <span class="pc-conc-ctrl" aria-label="调整并发上限">
          <button type="button" id="pc-conc-dec" title="减少并发">－</button>
          <button type="button" id="pc-conc-inc" title="增加并发">＋</button>
        </span>
      </span>
      <button type="button" class="pc-btn primary" id="pc-voice-library-btn">🎙️ 音色库 (${(globalThis.VoiceCatalog || []).length}款)</button>
      <button type="button" class="pc-btn" id="pc-goto-backlog">待加工库 (${consumption.backlogCount}) →</button>
      <button type="button" class="pc-btn" id="pc-refresh-btn">${loading ? '载入中…' : '刷新'}</button>
    `;

    topControls.querySelector('#pc-conc-dec').onclick = () => { saveMaxConcurrency(maxConcurrency - 1); renderAll(); };
    topControls.querySelector('#pc-conc-inc').onclick = () => { saveMaxConcurrency(maxConcurrency + 1); renderAll(); };
    topControls.querySelector('#pc-voice-library-btn').onclick = () => openVoiceLibraryDialog();
    topControls.querySelector('#pc-goto-backlog').onclick = () => switchToBacklogView();
    topControls.querySelector('#pc-refresh-btn').onclick = () => void loadProjects(true);

    function openVoiceLibraryDialog() {
      let dlg = document.getElementById('pc-voice-library-dialog');
      if (!dlg) {
        dlg = document.createElement('dialog');
        dlg.id = 'pc-voice-library-dialog';
        dlg.style.cssText = 'width:min(920px,94vw);max-height:86vh;border:1px solid #d1d5db;border-radius:16px;padding:0;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.22);';
        dlg.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #e5e7eb;background:#f8fafc;">
            <div>
              <strong style="font-size:16px;">🎙️ 全量音色库（${(globalThis.VoiceCatalog || []).length} 款 · 因地制宜选配）</strong>
              <div style="font-size:12px;color:#475569;margin-top:2px;">已停用尖锐个人克隆音色；按视频题材/角色/语种灵活选配，点击「▶ 试听」本机按需合成并永久缓存（二次播放 0 费用）。</div>
            </div>
            <button type="button" class="pc-btn" id="pc-vl-close">关闭</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;padding:12px 18px;border-bottom:1px solid #f1f5f9;background:#fff;">
            <input type="search" id="pc-vl-search" placeholder="搜索音色名、ID、场景（如 磁性 / 粤语 / 精英 / 萌宠 / English）" style="flex:1;min-width:220px;padding:7px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;">
            <select id="pc-vl-lang" style="padding:7px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;">
              <option value="">全部语种</option>
              <option value="中文" selected>中文普通话</option>
              <option value="粤语">粤语</option>
              <option value="英文">英文</option>
              <option value="多语种">海外多语种</option>
            </select>
            <select id="pc-vl-gender" style="padding:7px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;">
              <option value="">全部性别</option>
              <option value="男声">男声</option>
              <option value="女声">女声</option>
              <option value="角色/通用">角色/通用</option>
            </select>
            <audio id="pc-vl-audio" controls style="height:34px;max-width:260px;"></audio>
          </div>
          <div id="pc-vl-summary" style="padding:8px 18px;font-size:12px;color:#0f766e;background:#f0fdfa;border-bottom:1px solid #ccfbf1;"></div>
          <div id="pc-vl-list" style="overflow-y:auto;max-height:56vh;padding:10px 18px;display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:10px;background:#fff;"></div>
        `;
        document.body.append(dlg);
        dlg.querySelector('#pc-vl-close').onclick = () => dlg.close();
        const renderVoices = () => {
          const all = Array.isArray(globalThis.VoiceCatalog) ? globalThis.VoiceCatalog : [];
          const q = (dlg.querySelector('#pc-vl-search').value || '').trim().toLowerCase();
          const lang = dlg.querySelector('#pc-vl-lang').value;
          const gender = dlg.querySelector('#pc-vl-gender').value;
          const matched = all.filter(v =>
            (!lang || v.lang === lang) &&
            (!gender || v.gender === gender) &&
            (!q || `${v.name} ${v.id} ${v.scene} ${v.desc || ''}`.toLowerCase().includes(q))
          );
          dlg.querySelector('#pc-vl-summary').textContent = `当前筛选：${matched.length} / ${all.length} 款官方系统音色（商业干货推荐沉稳磁性男声；粤语剧情选粤语池；拟人剧多角独立绑定）`;
          dlg.querySelector('#pc-vl-list').innerHTML = matched.slice(0, 120).map(v => `
            <div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:6px;background:#f8fafc;">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                <strong style="font-size:13px;color:#0f172a;">${esc(v.name)}</strong>
                <span style="font-size:11px;padding:2px 6px;border-radius:999px;background:#e0f2fe;color:#0369a1;white-space:nowrap;">${esc(v.lang)} · ${esc(v.gender)}</span>
              </div>
              <div style="font-size:11px;color:#64748b;word-break:break-all;">ID: <code>${esc(v.id)}</code></div>
              <div style="font-size:11px;color:#047857;">适配：${esc(v.scene)}</div>
              <div style="display:flex;gap:6px;margin-top:auto;">
                <button type="button" class="pc-btn primary" data-vl-play="${esc(v.id)}" data-vl-lang="${esc(v.lang)}" style="flex:1;padding:5px 8px;font-size:12px;">▶ 试听</button>
                <button type="button" class="pc-btn" data-vl-copy="${esc(v.id)}" style="padding:5px 8px;font-size:12px;">复制 ID</button>
              </div>
            </div>
          `).join('') || '<div style="grid-column:1/-1;padding:24px;text-align:center;color:#64748b;">暂无匹配音色，请调整筛选条件</div>';
        };
        dlg.querySelector('#pc-vl-search').oninput = renderVoices;
        dlg.querySelector('#pc-vl-lang').onchange = renderVoices;
        dlg.querySelector('#pc-vl-gender').onchange = renderVoices;
        dlg.querySelector('#pc-vl-list').addEventListener('click', async e => {
          const btn = e.target.closest('button');
          if (!btn) return;
          if (btn.dataset.vlCopy) {
            await navigator.clipboard?.writeText(btn.dataset.vlCopy).catch(() => {});
            btn.textContent = '✓ 已复制';
            setTimeout(() => { btn.textContent = '复制 ID'; }, 1200);
            return;
          }
          if (btn.dataset.vlPlay) {
            const vid = btn.dataset.vlPlay;
            const lang = btn.dataset.vlLang || '中文';
            const audioEl = dlg.querySelector('#pc-vl-audio');
            btn.disabled = true;
            btn.textContent = '合成中…';
            try {
              const url = `${ACCEL_BASE}/tts-preview?voice_id=${encodeURIComponent(vid)}&lang=${encodeURIComponent(lang)}`;
              audioEl.src = url;
              await audioEl.play();
              btn.textContent = '▶ 播放中';
            } catch {
              btn.textContent = '需本机守护';
            } finally {
              setTimeout(() => { btn.disabled = false; btn.textContent = '▶ 试听'; }, 1500);
            }
          }
        });
        dlg._renderVoices = renderVoices;
      }
      dlg._renderVoices?.();
      dlg.showModal();
    }

    if (activeTab === 'canvas') {
      if (globalThis.VideoCanvas) {
        void globalThis.VideoCanvas.mount(canvasPane, {
          onSynced: () => {
            void loadProjects(true);
            void globalThis.VideoPreview?.reload?.();
          }
        });
      }
      return;
    }

    const prevFocus = document.activeElement?.id === 'pc-search-input';
    const selStart = prevFocus ? document.activeElement.selectionStart : null;
    const selEnd = prevFocus ? document.activeElement.selectionEnd : null;

    const { active, completed } = U.partitionProjects(projects);
    const centerList = [...active, ...completed].filter(p => !centerDateFilter || p.workDate === centerDateFilter);
    const scopedSummary = U.summarizePipeline(centerList, maxConcurrency);
    const ultraCount = centerList.filter(p => U.isGoogleUltraDirect(p)).length;
    const q = searchQuery.trim().toLowerCase();
    const filtered = centerList.filter(p => {
      const qs = U.deriveQueueStatus(p);
      if (statusFilter && qs !== statusFilter) return false;
      if (ultraOnly && !U.isGoogleUltraDirect(p)) return false;
      if (q) {
        const res = U.resolveStepResource(p);
        const hay = [p.id, p.title, p.linkedVideoId, res.model, res.api].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    queuePane.innerHTML = `
      ${renderRunnerStripHtml()}
      <details class="pc-upgrade-details">
        <summary>标准产线流程：拉片脚本 → Gemini 文生图 → Flow / 60FPS → 男声混音 → 内容预览</summary>
        <div class="pc-upgrade-strip" aria-label="产线标准流程">
          <div class="pc-upgrade-flow">AI博主切沉稳男声 + 深色曜石画面（去数字人）· 60FPS 零漂移渲染 · 主舞台 ROI 质检 · 盲审 &lt;88 分强制打回 · Cloudflare 边缘流秒播</div>
        </div>
      </details>
      <section class="pc-overview-board" aria-label="日期操控总览工作台">
        <div class="pc-overview-head">
          <div class="pc-overview-title-wrap">
            <h2 class="pc-overview-title">日期操控总览工作台</h2>
            <span class="pc-overview-sub">${centerDateFilter ? esc(centerDateFilter) : '全周期'}</span>
          </div>
          <div class="pc-date-pills" role="group" aria-label="按日期切换总览">
            <button type="button" class="pc-date-pill" aria-pressed="${centerDateFilter === ''}" data-pc-date="">全部</button>
            ${overview.dates.map(d => `<button type="button" class="pc-date-pill" aria-pressed="${centerDateFilter === d}" data-pc-date="${esc(d)}">${esc(d)}</button>`).join('')}
          </div>
        </div>

        <div class="pc-kpi-grid">
          <article class="pc-kpi-card">
            <span class="pc-kpi-label">成片产出</span>
            <strong class="pc-kpi-val">${overview.output.totalVideos} 条</strong>
            <div class="pc-kpi-detail">
              <span>已出片 ${overview.output.completedProjects}/${overview.output.totalProjects} · Ultra ${overview.output.googleUltraVideos}</span>
            </div>
          </article>

          <article class="pc-kpi-card">
            <span class="pc-kpi-label">排期并发</span>
            <strong class="pc-kpi-val">${overview.schedule.activeConcurrency} / ${overview.schedule.maxConcurrency}</strong>
            <div class="pc-kpi-detail">
              <span>待定稿 ${overview.schedule.waitingReviewCount} · 待加工 ${overview.schedule.backlogCount}</span>
            </div>
          </article>

          <article class="pc-kpi-card">
            <span class="pc-kpi-label">Token 统计</span>
            <strong class="pc-kpi-val">${esc(formatCompactTokens(overview.tokens.totalTokens))}</strong>
            <div class="pc-kpi-detail">
              <span>入 ${esc(formatCompactTokens(overview.tokens.projectTokensIn + overview.tokens.ledgerInputTokens))} / 出 ${esc(formatCompactTokens(overview.tokens.projectTokensOut + overview.tokens.ledgerOutputTokens))}</span>
            </div>
          </article>

          <article class="pc-kpi-card">
            <span class="pc-kpi-label">Google AI Ultra &amp; 算力</span>
            <strong class="pc-kpi-val">Flow 余 ${esc(U.resolveGoogleCreditsSnapshot(convState.credits || {}).compactText)}</strong>
            <div class="pc-kpi-detail">
              <span>万有 $${esc(eiBal.toFixed(2))} · 蝉镜余 ${esc(String(cjRem))} 豆</span>
            </div>
          </article>
        </div>

        <div id="pc-sys-card-mount">${renderSystemCardHtml()}</div>
      </section>

      <section class="pc-telemetry-bar pc-telemetry-compact" aria-label="运行模型与API消耗">
        <div class="pc-telemetry-row">
          <span class="pc-telemetry-label">运行模型</span>
          <div class="pc-telemetry-chips">
            ${consumption.activeModels.length
              ? consumption.activeModels.map(m => `<span class="pc-chip is-live"><i class="pc-dot"></i>${esc(m.name)}${m.count > 1 ? ` <em>×${m.count}</em>` : ''}</span>`).join('')
              : '<span class="pc-chip is-idle">空闲</span>'}
          </div>
          <span class="pc-telemetry-label" style="margin-left:8px;">消耗中 API</span>
          <div class="pc-telemetry-chips">
            ${consumption.activeApis.length
              ? consumption.activeApis.map(a => `<span class="pc-chip is-api"><i class="pc-dot"></i><code>${esc(a.api)}</code><span class="pc-bill-tag">${esc(a.billingTag)}</span>${a.count > 1 ? `<em>×${a.count}</em>` : ''}</span>`).join('')
              : '<span class="pc-chip is-idle">无消耗</span>'}
          </div>
          <button type="button" class="pc-btn" id="pc-goto-apis" style="margin-left:auto;">API 账单 →</button>
        </div>
      </section>

      <div class="pc-status-bar">
        <div class="pc-status-pills" role="group" aria-label="状态筛选">
          <button type="button" class="pc-funnel-pill" aria-pressed="${statusFilter === '' && !ultraOnly}" data-pc-status="">全部 (${centerList.length})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${statusFilter === 'processing'}" data-pc-status="processing">加工中 (${scopedSummary.counts.processing})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${statusFilter === 'waiting_review'}" data-pc-status="waiting_review">待定稿 (${scopedSummary.counts.waitingReview})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${statusFilter === 'completed'}" data-pc-status="completed">已出片 (${scopedSummary.counts.completed})</button>
          <button type="button" class="pc-funnel-pill is-ultra" aria-pressed="${ultraOnly}" data-pc-ultra="1">✨ Google 套餐直出 (${ultraCount})</button>
        </div>
        <input type="search" id="pc-search-input" class="pc-search-compact" value="${esc(searchQuery)}" placeholder="搜片号 / 标题 / 模型 / API…">
      </div>

      <div class="pc-queue-list">
        ${filtered.length ? (() => {
          const ctx = getVisualContext();
          return filtered.map((p, idx) => {
          const qs = U.deriveQueueStatus(p);
          const step = U.deriveStep(p);
          const nextStep = U.nextStepOf(step);
          const isCompleted = qs === 'completed';
          const res = U.resolveStepResource(p, step);
          const isUltra = U.isGoogleUltraDirect(p);
          const vis = U.resolveBacklogVisual(p, ctx);
          const parsedTitle = U.parseBacklogTitle(p.title);
          const projEst = estimateProjectCredits(p);
          const fallbackThumb = `
            <div class="pc-cover-poster">
              <span class="pc-cover-poster-tag">${esc(p.sourcePlatform || p.groupName || '加工任务')}</span>
              <strong class="pc-cover-poster-title">${esc(parsedTitle.cleanTitle)}</strong>
              <span class="pc-cover-poster-foot">${esc(p.workDate || U.QUEUE_STATUS_LABELS[qs] || '加工中')}</span>
            </div>
          `;
          const coverContent = vis.coverUrl
            ? `<img src="${esc(vis.coverUrl)}" alt="${esc(parsedTitle.cleanTitle)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.hidden=false;">${fallbackThumb.replace('<div class="pc-cover-poster">', '<div class="pc-cover-poster" hidden>')}`
            : fallbackThumb;
          return `
            <article class="pc-card pc-card-with-cover" data-project-id="${esc(p.id)}" data-qstatus="${esc(qs)}">
              <button type="button" class="pc-card-cover" data-pc-open-canvas="${esc(p.id)}" title="打开画布 / 预览封面">
                ${coverContent}
                <span class="pc-cover-badge">#${String(idx + 1).padStart(2, '0')}</span>
              </button>
              <div class="pc-card-main">
                <div class="pc-card-top">
                  <div class="pc-card-title-row">
                    <span class="pc-status-pill" data-qstatus="${esc(qs)}">${esc(U.QUEUE_STATUS_LABELS[qs] || qs)}</span>
                    <h3 class="pc-card-title">${esc(p.title)}</h3>
                    <span class="pc-pct-pill">${U.stepProgressPercent(step)}%</span>
                  </div>
                  <div class="pc-card-actions">
                    ${!isCompleted ? `
                      ${step !== 'done' ? `<button type="button" class="pc-btn primary" data-pc-advance="${esc(p.id)}">推进 ${esc(nextStep.shortName)} →</button>` : ''}
                      ${qs === 'processing'
                        ? `<button type="button" class="pc-btn warn" data-pc-qstatus="${esc(p.id)}:waiting_review">待定稿</button>`
                        : `<button type="button" class="pc-btn primary" data-pc-start="${esc(p.id)}">▶ 恢复加工</button>`}
                    ` : `
                      <button type="button" class="pc-btn primary" data-pc-goto-preview="${esc(p.linkedVideoId || '')}">预览 →</button>
                    `}
                    <button type="button" class="pc-btn" data-pc-open-canvas="${esc(p.id)}">画布</button>
                    <details class="pc-more-menu">
                      <summary class="pc-btn">更多</summary>
                      <div class="pc-more-pop">
                        <button type="button" class="pc-btn" data-pc-toggle-wf="${esc(p.id)}">${expandedCenterIds.has(p.id) ? '收起链路' : '文生图/图生视频'}</button>
                        ${!isCompleted ? `
                          <button type="button" class="pc-btn" data-pc-qstatus="${esc(p.id)}:queued">退回待加工库</button>
                          ${p.linkedVideoId
                            ? `<button type="button" class="pc-btn" data-pc-goto-preview="${esc(p.linkedVideoId)}">预览 →</button>`
                            : `<button type="button" class="pc-btn" data-pc-complete="${esc(p.id)}">直出预览</button>`}
                        ` : `
                          <button type="button" class="pc-btn" data-pc-reopen="${esc(p.id)}">重做</button>
                        `}
                        <button type="button" class="pc-btn danger" data-pc-delete="${esc(p.id)}">移除</button>
                      </div>
                    </details>
                  </div>
                </div>

                <div class="pc-resource-row">
                  <span class="pc-chip ${res.isConsuming ? 'is-live' : ''}">
                    ${res.isConsuming ? '<i class="pc-dot"></i>' : ''}
                    ${esc(res.model)}
                  </span>
                  <span class="pc-chip pc-chip-est" title="单条生成前积分预估">${esc(projEst.summaryText)}</span>
                  ${p.linkedVideoId ? `<span class="pc-chip"><code>${esc(p.linkedVideoId)}</code></span>` : ''}
                  ${p.sourceUrl ? `<a class="pc-mini-link" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer">原作 ↗</a>` : ''}
                </div>

                ${renderFlowDiagram(p)}
                ${(qs === 'processing' || expandedCenterIds.has(p.id)) ? renderWorkflowDetailDrawer(p) : ''}
              </div>
            </article>
          `;
        }).join(''); })() : `<div class="empty">${loaded ? '加工中心暂无符合条件的任务。' : '正在载入加工中心…'}</div>`}
      </div>
    `;

    bindCenterEvents(summary);
    bindSystemActionButtons(queuePane);

    if (prevFocus) {
      const input = queuePane.querySelector('#pc-search-input');
      if (input) {
        input.focus({ preventScroll: true });
        if (selStart !== null && selEnd !== null) input.setSelectionRange(selStart, selEnd);
      }
    }
  }

  function bindCenterEvents(summary) {
    root.querySelector('#pc-goto-apis')?.addEventListener('click', () => {
      document.querySelector('aside .nav[data-view="apis"]')?.click();
    });
    root.querySelectorAll('[data-pc-date]').forEach(btn => {
      btn.onclick = () => {
        const next = btn.dataset.pcDate;
        centerDateFilter = centerDateFilter === next ? '' : next;
        renderCenter();
      };
    });
    root.querySelectorAll('[data-pc-status]').forEach(btn => {
      btn.onclick = () => {
        statusFilter = btn.dataset.pcStatus;
        if (statusFilter === '' && btn.dataset.pcStatus === '') ultraOnly = false;
        renderCenter();
      };
    });
    root.querySelectorAll('[data-pc-ultra]').forEach(btn => {
      btn.onclick = () => {
        ultraOnly = !ultraOnly;
        renderCenter();
      };
    });
    root.querySelector('#pc-search-input').oninput = e => { searchQuery = e.target.value; renderCenter(); };

    root.querySelectorAll('[data-pc-toggle-wf]').forEach(btn => {
      btn.onclick = () => {
        const pid = btn.dataset.pcToggleWf;
        if (expandedCenterIds.has(pid)) expandedCenterIds.delete(pid);
        else expandedCenterIds.add(pid);
        renderCenter();
      };
    });
    root.querySelectorAll('[data-pc-open-canvas]').forEach(btn => {
      btn.onclick = () => void openProjectCanvas(btn.dataset.pcOpenCanvas);
    });
    root.querySelectorAll('[data-pc-goto-preview]').forEach(btn => {
      btn.onclick = () => openInContentPreview(btn.dataset.pcGotoPreview);
    });

    root.querySelectorAll('[data-pc-start]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pcStart);
        if (!proj) return;
        if (U.deriveQueueStatus(proj) !== 'processing' && summary.activeConcurrency >= maxConcurrency) {
          if (!confirm(`当前并发已达 ${summary.activeConcurrency}/${maxConcurrency} 条上限，确定仍要继续吗？`)) return;
        }
        proj.queueStatus = 'processing';
        if (U.deriveStep(proj) === 'queued') applyStepState(proj, 'script');
        if (!proj.startedAt) proj.startedAt = new Date().toISOString();
        await saveProject(proj, `已恢复加工：${proj.title}`);
      };
    });

    root.querySelectorAll('[data-pc-qstatus]').forEach(btn => {
      btn.onclick = async () => {
        const [pid, nextStatus] = btn.dataset.pcQstatus.split(':');
        const proj = projects.find(p => p.id === pid);
        if (!proj) return;
        proj.queueStatus = nextStatus;
        if (nextStatus === 'queued') applyStepState(proj, 'queued');
        await saveProject(proj, nextStatus === 'queued' ? '已退回待加工库' : `状态已更新：${U.QUEUE_STATUS_LABELS[nextStatus] || nextStatus}`);
      };
    });

    root.querySelectorAll('[data-pc-advance]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pcAdvance);
        if (!proj) return;
        const cur = U.deriveStep(proj);
        const next = U.nextStepOf(cur);
        applyStepState(proj, next.key);
        if (next.key === 'done') {
          const finalNode = (proj.nodes || []).find(n => n.kind === 'final');
          if (finalNode?.driveId || finalNode?.videoUrl) {
            await syncAndCompleteProject(proj, {});
            return;
          }
          const { completeDialog } = ensureDialogs();
          completeDialog.querySelector('#pc-comp-project-id').value = proj.id;
          completeDialog.querySelector('#pc-comp-title').textContent = proj.title;
          completeDialog.showModal();
          return;
        }
        await saveProject(proj, `已推进至：${next.shortName}`);
      };
    });

    root.querySelectorAll('[data-pc-complete]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pcComplete);
        if (!proj) return;
        const finalNode = (proj.nodes || []).find(n => n.kind === 'final');
        if (finalNode?.driveId || finalNode?.videoUrl) {
          try {
            await syncAndCompleteProject(proj, {});
          } catch (err) {
            toast(err.message || '直出内容预览失败');
          }
          return;
        }
        const { completeDialog } = ensureDialogs();
        completeDialog.querySelector('#pc-comp-project-id').value = proj.id;
        completeDialog.querySelector('#pc-comp-title').textContent = proj.title;
        completeDialog.showModal();
      };
    });

    root.querySelectorAll('[data-pc-reopen]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pcReopen);
        if (!proj) return;
        proj.queueStatus = 'processing';
        proj.status = '进行中';
        applyStepState(proj, 'post');
        await saveProject(proj, '已重开加工');
      };
    });

    root.querySelectorAll('[data-pc-delete]').forEach(btn => {
      btn.onclick = () => void deleteProjectById(btn.dataset.pcDelete);
    });
  }

  function renderAll() {
    renderBacklog();
    renderCenter();
  }

  for (const view of ['processing-center', 'processing-backlog']) {
    document.querySelector(`.nav[data-view="${view}"]`)?.addEventListener('click', () => {
      renderAll();
      void loadProjects(!loaded);
      void pollSystemMetrics();
    });
  }
  for (const view of ['skills', 'apis']) {
    document.querySelector(`.nav[data-view="${view}"]`)?.addEventListener('click', () => {
      syncSystemMounts();
      void pollSystemMetrics();
    });
  }
  document.addEventListener('workspace-loaded', () => {
    syncSystemMounts();
    if ((root && !root.hidden) || (backlogRoot && !backlogRoot.hidden)) {
      void loadProjects(true);
    }
  });
  syncSystemMounts();
  ensureSystemPolling();
  ensureConvPolling();
  if ((root && !root.hidden) || (backlogRoot && !backlogRoot.hidden)) {
    void loadProjects(true);
  }

  function filterBenchmarkByAuthor(author) {
    bmState.author = String(author || '').trim();
    bmState.page = 1;
    void loadBenchmarkPool(true);
  }

  globalThis.ProcessingCenter = {
    enqueueFromCapture,
    mountBenchmarkPool,
    filterBenchmarkByAuthor,
    openProjectCanvas,
    openProjectByVideo,
    reload: () => loadProjects(true),
    refreshSystem: () => pollSystemMetrics(),
    refreshConversations: () => pollConvProgress(true)
  };
  document.dispatchEvent(new CustomEvent('processing-center-ready'));
})();
