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
            <span class="pc-conc-pill ${summary.isOverCapacity ? 'is-over' : ''}">加工中心并发 ${summary.activeConcurrency} / ${summary.maxConcurrency}</span>
            <button type="button" class="pc-btn" id="pb-goto-center">进入加工中心 →</button>
          </div>
          <div class="pc-top-controls">
            <button type="button" class="pc-btn" id="pb-refresh-btn">${loading ? '载入中…' : '刷新'}</button>
            <button type="button" class="pc-btn" id="pb-import-btn">导入作品资料</button>
            <button type="button" class="pc-btn primary" id="pb-add-btn">+ 手动入库</button>
          </div>
        </div>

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
              ? `<img src="${esc(vis.coverUrl)}" alt="${esc(parsed.cleanTitle)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.hidden=false;">${posterHtml.replace('<div class="pb-poster">', '<div class="pb-poster" hidden>')}`
              : posterHtml;

            const coverWrap = p.sourceUrl
              ? `<a class="pb-cover" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer" title="新标签页打开原作链接">${coverInner}</a>`
              : `<button type="button" class="pb-cover pb-cover-btn" data-pc-open-canvas="${esc(p.id)}" title="打开画布预览">${coverInner}</button>`;

            const titleNode = p.sourceUrl
              ? `<a class="pb-card-title-link" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer"><h3 class="pb-card-title">${esc(parsed.cleanTitle)}</h3></a>`
              : `<h3 class="pb-card-title">${esc(parsed.cleanTitle)}</h3>`;

            const subMeta = [p.sourcePlatform, p.sourceAuthor].filter(Boolean).join(' · ') || [p.groupName, p.workDate].filter(Boolean).join(' · ');

            return `
              <article class="pb-card" data-project-id="${esc(p.id)}" data-qstatus="${esc(qs)}">
                <div class="pb-media-wrap">
                  ${coverWrap}
                  <div class="pb-overlay-top">
                    <span class="pc-order-no">#${String(idx + 1).padStart(2, '0')}</span>
                    <span class="pc-status-pill" data-qstatus="${esc(qs)}">${esc(U.QUEUE_STATUS_LABELS[qs] || qs)}</span>
                  </div>
                  ${metricBadge ? `<div class="pb-overlay-bottom">${metricBadge}</div>` : ''}
                </div>
                <div class="pb-card-body">
                  ${titleNode}
                  ${subMeta ? `<div class="pb-card-sub">${esc(subMeta)}</div>` : ''}
                </div>
                <div class="pb-card-foot">
                  <button type="button" class="pc-btn primary pb-start-btn" data-pb-start="${esc(p.id)}">▶ 一键送入加工中心</button>
                  <div class="pb-mini-actions">
                    <button type="button" class="pc-btn" data-pb-move="${esc(p.id)}:up" title="上移">↑</button>
                    <button type="button" class="pc-btn" data-pb-move="${esc(p.id)}:down" title="下移">↓</button>
                    <button type="button" class="pc-btn" data-pc-open-canvas="${esc(p.id)}">画布</button>
                    <button type="button" class="pc-btn danger" data-pc-delete="${esc(p.id)}">移除</button>
                  </div>
                </div>
              </article>
            `;
          }).join('') : `<div class="empty pb-empty">${loaded ? '待加工库为空，可从「爆款素材榜」送入或手动入库。' : '正在载入待加工库…'}</div>`}
        </div>
      </div>
    `;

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

    if (prevFocus) {
      const input = backlogRoot.querySelector('#pb-search-input');
      if (input) {
        input.focus({ preventScroll: true });
        if (selStart !== null && selEnd !== null) input.setSelectionRange(selStart, selEnd);
      }
    }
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
      <button type="button" class="pc-btn" id="pc-goto-backlog">待加工库 (${consumption.backlogCount}) →</button>
      <button type="button" class="pc-btn" id="pc-refresh-btn">${loading ? '载入中…' : '刷新'}</button>
    `;

    topControls.querySelector('#pc-conc-dec').onclick = () => { saveMaxConcurrency(maxConcurrency - 1); renderAll(); };
    topControls.querySelector('#pc-conc-inc').onclick = () => { saveMaxConcurrency(maxConcurrency + 1); renderAll(); };
    topControls.querySelector('#pc-goto-backlog').onclick = () => switchToBacklogView();
    topControls.querySelector('#pc-refresh-btn').onclick = () => void loadProjects(true);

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
      <section class="pc-overview-board" aria-label="日期操控总览工作台">
        <div class="pc-overview-head">
          <div class="pc-overview-title-wrap">
            <h2 class="pc-overview-title">📅 日期操控总览工作台</h2>
            <span class="pc-overview-sub">${centerDateFilter ? `当前日期：${esc(centerDateFilter)}` : '全周期实时总览'}</span>
          </div>
          <div class="pc-date-pills" role="group" aria-label="按日期切换总览">
            <button type="button" class="pc-date-pill" aria-pressed="${centerDateFilter === ''}" data-pc-date="">全部日期</button>
            ${overview.dates.map(d => `<button type="button" class="pc-date-pill" aria-pressed="${centerDateFilter === d}" data-pc-date="${esc(d)}">${esc(d)}</button>`).join('')}
          </div>
        </div>

        <div class="pc-kpi-grid">
          <article class="pc-kpi-card">
            <span class="pc-kpi-label">① 成片产出</span>
            <strong class="pc-kpi-val">${overview.output.totalVideos} 条成片</strong>
            <div class="pc-kpi-detail">
              <span>已出片 ${overview.output.completedProjects} / 任务 ${overview.output.totalProjects}</span>
              <span class="pc-kpi-ultra">✨ Google 套餐直出 ${overview.output.googleUltraVideos} 条（画布 ${overview.output.googleUltraProjects}）</span>
            </div>
          </article>

          <article class="pc-kpi-card">
            <span class="pc-kpi-label">② 排期与并发控制</span>
            <strong class="pc-kpi-val">${overview.schedule.activeConcurrency} / ${overview.schedule.maxConcurrency} 并发</strong>
            <div class="pc-kpi-detail">
              <span>空闲槽位 ${overview.schedule.availableSlots} · 待定稿 ${overview.schedule.waitingReviewCount}</span>
              <span>待加工排队 ${overview.schedule.backlogCount}（排队 ${overview.schedule.queuedCount} / 暂停 ${overview.schedule.pausedCount}）</span>
            </div>
          </article>

          <article class="pc-kpi-card">
            <span class="pc-kpi-label">③ Token 消耗统计</span>
            <strong class="pc-kpi-val">${esc(formatCompactTokens(overview.tokens.totalTokens))}</strong>
            <div class="pc-kpi-detail">
              <span>项目 usageMetrics：入 ${esc(formatCompactTokens(overview.tokens.projectTokensIn))} / 出 ${esc(formatCompactTokens(overview.tokens.projectTokensOut))}</span>
              <span>API 核账：input ${esc(formatCompactTokens(overview.tokens.ledgerInputTokens))} / output ${esc(formatCompactTokens(overview.tokens.ledgerOutputTokens))}</span>
              ${overview.tokens.antigravity7dTokens ? `<span>Antigravity 7d：${esc(formatCompactTokens(overview.tokens.antigravity7dTokens))}</span>` : ''}
            </div>
          </article>

          <article class="pc-kpi-card">
            <span class="pc-kpi-label">④ API 与 Google AI Ultra 消耗明细</span>
            <strong class="pc-kpi-val">蝉镜 ${esc(String(cjSpent))} 豆 · 万有 $${esc(eiBal.toFixed(2))}</strong>
            <div class="pc-kpi-detail">
              <span>蝉镜余 ${esc(String(cjRem))} 豆 · MiniMax ${esc(formatCompactTokens(overview.tokens.minimaxChars))} 字</span>
              <span>Google AI Ultra（$99.99/月）：Gemini 1:1 生图 + Flow Veo 3.1/Omni 1.2 直出 ${overview.billing.ultraDirectVideos} 条</span>
            </div>
          </article>
        </div>

        <div id="pc-sys-card-mount">${renderSystemCardHtml()}</div>
      </section>

      <section class="pc-telemetry-bar" aria-label="运行模型与API消耗">
        <div class="pc-telemetry-row">
          <span class="pc-telemetry-label">运行模型</span>
          <div class="pc-telemetry-chips">
            ${consumption.activeModels.length
              ? consumption.activeModels.map(m => `<span class="pc-chip is-live"><i class="pc-dot"></i>${esc(m.name)}${m.count > 1 ? ` <em>×${m.count}</em>` : ''}</span>`).join('')
              : '<span class="pc-chip is-idle">空闲</span>'}
          </div>
        </div>
        <div class="pc-telemetry-row">
          <span class="pc-telemetry-label">消耗中 API</span>
          <div class="pc-telemetry-chips">
            ${consumption.activeApis.length
              ? consumption.activeApis.map(a => `<span class="pc-chip is-api"><i class="pc-dot"></i><code>${esc(a.api)}</code><span class="pc-bill-tag">${esc(a.billingTag)}</span>${a.count > 1 ? `<em>×${a.count}</em>` : ''}</span>`).join('')
              : '<span class="pc-chip is-idle">无消耗</span>'}
          </div>
        </div>
        <div class="pc-telemetry-row">
          <span class="pc-telemetry-label">产线累计消耗</span>
          <div class="pc-telemetry-chips">
            <span class="pc-chip">蝉镜 ${esc(String(cjSpent))} 豆（余 ${esc(String(cjRem))} 豆）</span>
            <span class="pc-chip">万有引擎余 $${esc(eiBal.toFixed(2))}</span>
            <span class="pc-chip">Google Ultra 含额（Flow/Drive 20TB）</span>
            <span class="pc-chip">成片 ${esc(String(liveVideosCount))} 条 · D1 媒体 0 B</span>
            <button type="button" class="pc-btn" id="pc-goto-apis">查看完整 API 账单 →</button>
          </div>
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
        ${filtered.length ? filtered.map((p, idx) => {
          const qs = U.deriveQueueStatus(p);
          const step = U.deriveStep(p);
          const nextStep = U.nextStepOf(step);
          const isCompleted = qs === 'completed';
          const res = U.resolveStepResource(p, step);
          const isUltra = U.isGoogleUltraDirect(p);
          return `
            <article class="pc-card" data-project-id="${esc(p.id)}" data-qstatus="${esc(qs)}">
              <div class="pc-card-top">
                <div class="pc-card-title-row">
                  <span class="pc-order-no">#${String(idx + 1).padStart(2, '0')}</span>
                  <span class="pc-status-pill" data-qstatus="${esc(qs)}">${esc(U.QUEUE_STATUS_LABELS[qs] || qs)}</span>
                  ${isUltra ? '<span class="pc-ultra-badge">✨ Google 套餐直出</span>' : ''}
                  <h3 class="pc-card-title">${esc(p.title)}</h3>
                  <span class="pc-pct-pill">${U.stepProgressPercent(step)}%</span>
                </div>
                <div class="pc-card-actions">
                  ${!isCompleted ? `
                    ${step !== 'done' ? `<button type="button" class="pc-btn primary" data-pc-advance="${esc(p.id)}">推进 ${esc(nextStep.shortName)} →</button>` : ''}
                    ${qs === 'processing'
                      ? `<button type="button" class="pc-btn warn" data-pc-qstatus="${esc(p.id)}:waiting_review">待定稿</button>`
                      : `<button type="button" class="pc-btn primary" data-pc-start="${esc(p.id)}">▶ 恢复加工</button>`}
                    <button type="button" class="pc-btn" data-pc-qstatus="${esc(p.id)}:queued">退回待加工库</button>
                    ${p.linkedVideoId
                      ? `<button type="button" class="pc-btn" data-pc-goto-preview="${esc(p.linkedVideoId)}">预览 →</button>`
                      : `<button type="button" class="pc-btn" data-pc-complete="${esc(p.id)}">直出预览</button>`}
                  ` : `
                    <button type="button" class="pc-btn primary" data-pc-goto-preview="${esc(p.linkedVideoId || '')}">内容预览 →</button>
                    <button type="button" class="pc-btn" data-pc-reopen="${esc(p.id)}">重做</button>
                  `}
                  <button type="button" class="pc-btn" data-pc-open-canvas="${esc(p.id)}">画布</button>
                  <button type="button" class="pc-btn danger" data-pc-delete="${esc(p.id)}">移除</button>
                </div>
              </div>

              <div class="pc-resource-row">
                <span class="pc-chip ${res.isConsuming ? 'is-live' : ''}">
                  ${res.isConsuming ? '<i class="pc-dot"></i>' : ''}
                  <span class="pc-chip-k">模型</span>${esc(res.model)}
                </span>
                <span class="pc-chip ${res.isConsuming ? 'is-api' : ''}">
                  ${res.isConsuming ? '<i class="pc-dot"></i>' : ''}
                  <span class="pc-chip-k">API</span><code>${esc(res.api)}</code>
                  <span class="pc-bill-tag">${esc(res.billingTag)}</span>
                </span>
                ${p.linkedVideoId ? `<span class="pc-chip"><span class="pc-chip-k">片号</span><code>${esc(p.linkedVideoId)}</code></span>` : ''}
                ${p.sourceUrl ? `<a class="pc-mini-link" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer">原作 ↗</a>` : ''}
              </div>

              ${renderFlowDiagram(p)}
            </article>
          `;
        }).join('') : `<div class="empty">${loaded ? '加工中心暂无符合条件的任务。' : '正在载入加工中心…'}</div>`}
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
  if ((root && !root.hidden) || (backlogRoot && !backlogRoot.hidden)) {
    void loadProjects(true);
  }

  globalThis.ProcessingCenter = {
    enqueueFromCapture,
    openProjectCanvas,
    openProjectByVideo,
    reload: () => loadProjects(true),
    refreshSystem: () => pollSystemMetrics()
  };
})();
