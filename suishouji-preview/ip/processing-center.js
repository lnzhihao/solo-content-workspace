(() => {
  const root = document.getElementById('processing-center');
  if (!root) return;

  const U = globalThis.ProcessingUtils;
  const CONCURRENCY_KEY = 'pa-processing-max-concurrency';

  let projects = [];
  let loaded = false;
  let loading = false;
  let activeTab = 'queue';
  let statusFilter = '';
  let stepFilter = '';
  let searchQuery = '';
  let maxConcurrency = loadMaxConcurrency();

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
    render();
    return data.project;
  }

  async function loadProjects(force = false) {
    if (loading || (loaded && !force)) return;
    loading = true;
    render();
    try {
      const res = await fetch('/api/canvas/projects', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.projects)) {
        projects = data.projects;
        loaded = true;
      }
    } catch {
      /* Keep fallback state. */
    } finally {
      loading = false;
      render();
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
          benchmark: item.sourceUrl || item.benchmark || '抓取看板对标原作',
          queueStatus: initialStatus,
          queueOrder: nextQueueOrder(),
          currentStep: initialStep,
          stepNote: item.stepNote || (autoStart ? '已开始 0 积分拉片与 1:1 复刻脚本' : '已从抓取看板入队，等待拉片加工'),
          sourceUrl: item.sourceUrl || '',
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
          stepNote: item.stepNote || '已入队等待加工',
          sourceUrl: item.sourceUrl || '',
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
        toast(`该竞品已在加工中心队列中（${duplicate.title}）`);
        if (opts.navigateToCenter) switchToProcessingView('queue');
        return { duplicate: true, project: duplicate };
      }
    }
    const summary = U.summarizePipeline(projects, maxConcurrency);
    const autoStart = opts.autoStart !== undefined ? Boolean(opts.autoStart) : summary.availableSlots > 0;
    const project = buildTemplateForCapture(item, { autoStart });
    const saved = await saveProject(project);
    const ordered = U.sortQueue(projects).filter(p => U.deriveQueueStatus(p) !== 'completed');
    const pos = ordered.findIndex(p => p.id === saved.id) + 1;
    toast(`已送入加工中心（#${String(Math.max(1, pos)).padStart(2, '0')} · ${autoStart ? '已占并发槽开跑' : '排队等待中'}）`);
    if (opts.navigateToCenter) switchToProcessingView('queue');
    return { duplicate: false, project: saved };
  }

  function switchToProcessingView(tab = 'queue') {
    const navBtn = document.querySelector('aside .nav[data-view="processing-center"]');
    if (navBtn && !navBtn.classList.contains('active')) navBtn.click();
    activeTab = tab;
    render();
  }

  async function openProjectCanvas(projectId) {
    switchToProcessingView('canvas');
    const canvasPane = root.querySelector('#pc-canvas-pane');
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
    const canvasPane = root.querySelector('#pc-canvas-pane');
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
    project.stepNote = `已直出内容预览（${data.video.id}），待审片定版`;
    await saveProject(project, `已完成并直出内容预览（${data.video.id}）`);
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
          <h2>加入竞品视频到加工中心</h2>
          <button type="button" class="secondary" id="pc-add-close">关闭</button>
        </div>
        <form id="pc-add-form" class="vp-upload-form">
          <label>任务标题<input type="text" id="pc-in-title" required maxlength="140" placeholder="例如：对标账号百万点赞口播 1:1 复刻"></label>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
            <label>来源平台<select id="pc-in-platform"><option>抖音</option><option>小红书</option><option>视频号</option><option>其他</option></select></label>
            <label>对标作者<input type="text" id="pc-in-author" maxlength="80" placeholder="例如：@某博主"></label>
            <label>生产日期<input type="date" id="pc-in-date" value="${todayBeijingYMD()}"></label>
          </div>
          <label>对标原作链接<input type="url" id="pc-in-url" maxlength="1000" placeholder="https://..."></label>
          <label>系列分组<input type="text" id="pc-in-group" value="竞品复刻" maxlength="60"></label>
          <label>初始加工备注<input type="text" id="pc-in-note" maxlength="200" placeholder="例如：重点复刻前 3 秒钩子与双屏对比节奏"></label>
          <label style="display:flex;align-items:center;gap:8px;flex-direction:row;">
            <input type="checkbox" id="pc-in-autostart" style="width:auto;" checked>
            立即占用并发槽开始加工（不勾选则先进入排队）
          </label>
          <div class="actions"><button type="submit" class="primary">确认加入队列</button></div>
        </form>
      `;
      document.body.append(addDialog);
      addDialog.querySelector('#pc-add-close').onclick = () => addDialog.close();
      addDialog.querySelector('#pc-add-form').addEventListener('submit', async event => {
        event.preventDefault();
        await enqueueFromCapture({
          title: addDialog.querySelector('#pc-in-title').value.trim(),
          sourcePlatform: addDialog.querySelector('#pc-in-platform').value,
          sourceAuthor: addDialog.querySelector('#pc-in-author').value.trim(),
          workDate: addDialog.querySelector('#pc-in-date').value || todayBeijingYMD(),
          sourceUrl: addDialog.querySelector('#pc-in-url').value.trim(),
          groupName: addDialog.querySelector('#pc-in-group').value.trim() || '竞品复刻',
          stepNote: addDialog.querySelector('#pc-in-note').value.trim()
        }, { autoStart: addDialog.querySelector('#pc-in-autostart').checked });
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
          <div class="actions"><button type="submit" class="primary">↗ 同步到内容预览并标为已完成</button></div>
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
    if (!root.querySelector('.pc-mode-bar')) {
      root.innerHTML = `
        <div class="pc-shell">
          <div class="pc-mode-bar">
            <div class="pc-mode-tabs" role="tablist" aria-label="加工中心子视图">
              <button type="button" class="pc-mode-btn" id="pc-tab-queue" data-pc-tab="queue" role="tab" aria-selected="true">⚙ 加工队列与并发节奏</button>
              <button type="button" class="pc-mode-btn" id="pc-tab-canvas" data-pc-tab="canvas" role="tab" aria-selected="false">✦ 节点生产画布（先文案 → 再图片 → 再视频）</button>
            </div>
            <span class="pc-mode-rule">抓取看板入队 → 并发加工（默认上限 3 条）→ 直出内容预览审片</span>
          </div>
          <div id="pc-queue-pane"></div>
          <div id="pc-canvas-pane" hidden></div>
        </div>
      `;
      root.querySelector('#pc-tab-queue').onclick = () => {
        activeTab = 'queue';
        render();
      };
      root.querySelector('#pc-tab-canvas').onclick = () => {
        activeTab = 'canvas';
        render();
      };
    }
    return {
      queueTabBtn: root.querySelector('#pc-tab-queue'),
      canvasTabBtn: root.querySelector('#pc-tab-canvas'),
      queuePane: root.querySelector('#pc-queue-pane'),
      canvasPane: root.querySelector('#pc-canvas-pane')
    };
  }

  function render() {
    if (root.hidden) return;
    const { queueTabBtn, canvasTabBtn, queuePane, canvasPane } = ensureShell();
    queueTabBtn.setAttribute('aria-selected', String(activeTab === 'queue'));
    canvasTabBtn.setAttribute('aria-selected', String(activeTab === 'canvas'));
    queuePane.hidden = activeTab !== 'queue';
    canvasPane.hidden = activeTab !== 'canvas';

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

    const summary = U.summarizePipeline(projects, maxConcurrency);
    const ordered = U.sortQueue(projects);
    const q = searchQuery.trim().toLowerCase();
    const filtered = ordered.filter(p => {
      const qs = U.deriveQueueStatus(p);
      const step = U.deriveStep(p);
      if (statusFilter && qs !== statusFilter) return false;
      if (stepFilter && step !== stepFilter) return false;
      if (q) {
        const hay = [p.id, p.title, p.groupName, p.workDate, p.sourcePlatform, p.sourceAuthor, p.stepNote, p.linkedVideoId].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const slotSubText = summary.isOverCapacity
      ? `⚠ 已超出并发上限（多出 ${summary.activeConcurrency - summary.maxConcurrency} 条）`
      : summary.availableSlots > 0
        ? `当前还剩 ${summary.availableSlots} 个并发空位可立即开跑`
        : '并发槽位已满，新入队竞品将依次排队';

    queuePane.innerHTML = `
      <div class="pc-kpi-grid">
        <div class="pc-kpi-card ${summary.isOverCapacity ? 'is-over' : 'is-active'}">
          <span class="pc-kpi-label">当前并发加工节奏</span>
          <div class="pc-kpi-value">
            <span>${summary.activeConcurrency} / ${summary.maxConcurrency} 条</span>
            <span class="pc-conc-ctrl" aria-label="调整最大并发上限">
              <button type="button" id="pc-conc-dec" title="减少并发上限">－</button>
              <button type="button" id="pc-conc-inc" title="增加并发上限">＋</button>
            </span>
          </div>
          <span class="pc-kpi-sub">${esc(slotSubText)}</span>
        </div>
        <div class="pc-kpi-card">
          <span class="pc-kpi-label">排队待拉片</span>
          <div class="pc-kpi-value"><span>${summary.counts.queued} 条</span></div>
          <span class="pc-kpi-sub">从抓取看板送入，按序补位加工</span>
        </div>
        <div class="pc-kpi-card">
          <span class="pc-kpi-label">待人工定稿（卡点）</span>
          <div class="pc-kpi-value"><span>${summary.counts.waitingReview} 条</span></div>
          <span class="pc-kpi-sub">文案 / Gemini 关键帧待确认放行</span>
        </div>
        <div class="pc-kpi-card">
          <span class="pc-kpi-label">已直出内容预览</span>
          <div class="pc-kpi-value"><span>${summary.counts.completed} 条</span></div>
          <span class="pc-kpi-sub">已入「内容预览」审片，定版后再同步飞书</span>
        </div>
      </div>

      <section class="pc-slots-panel">
        <div class="pc-section-head">
          <h2>实时并发槽位监控（当前同时加工 ${summary.activeConcurrency} 个视频）</h2>
          <span style="font-size:12px;color:#52695b;">共 ${summary.counts.total} 条任务 · 点击下方步骤可按阶段筛选</span>
        </div>
        ${summary.activeItems.length ? `
          <div class="pc-active-slots">
            ${summary.activeItems.map((item, idx) => `
              <div class="pc-slot-item">
                <div class="pc-slot-top">
                  <span class="pc-slot-badge">并发 #${idx + 1}</span>
                  <span style="font-weight:700;color:#176334;">${item.pct}%</span>
                </div>
                <div class="pc-slot-title" title="${esc(item.title)}">${esc(item.title)}</div>
                <div class="pc-slot-step">当前到达：${esc(item.stepLabel)}</div>
                ${item.stepNote ? `<div class="pc-slot-note">${esc(item.stepNote)}</div>` : ''}
                <div style="display:flex;gap:6px;margin-top:2px;">
                  <button type="button" class="pc-btn" data-pc-advance="${esc(item.id)}">推进下一步 →</button>
                  <button type="button" class="pc-btn" data-pc-open-canvas="${esc(item.id)}">打开画布</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : '<div class="empty">当前没有处于「并发加工中」的视频<small>可在下方队列中点击「▶ 开始加工」，或在「抓取看板」点击「送入加工中心」</small></div>'}

        <div class="pc-funnel-strip" role="group" aria-label="按当前加工步骤筛选">
          <button type="button" class="pc-funnel-pill" aria-pressed="${stepFilter === ''}" data-pc-step-filter="">全部步骤 (${summary.counts.total})</button>
          ${U.STEPS.map(s => `
            <button type="button" class="pc-funnel-pill" aria-pressed="${stepFilter === s.key}" data-pc-step-filter="${esc(s.key)}">
              ${esc(s.shortLabel)} · ${summary.byStep[s.key] || 0}
            </button>
          `).join('')}
        </div>
      </section>

      <details class="pc-workflow-card" open>
        <summary>当前视频工业化工作流与并发节奏说明（抓取看板 → 加工中心 → 内容预览）</summary>
        <div class="pc-workflow-grid">
          <div class="pc-wf-step">
            <strong>0 · 竞品抓取入队</strong>
            <p>在「抓取看板」挑选爆款/对标作品，一键「送入加工中心」排队（自动按原作链接去重）。</p>
          </div>
          <div class="pc-wf-step">
            <strong>① 0 积分拉片 + 1:1 脚本</strong>
            <p>本地 ffprobe 拆镜抽帧与听原声，写出逐镜 1:1 脚本与钩子台词，过「文案定稿」硬闸门。</p>
          </div>
          <div class="pc-wf-step">
            <strong>② Gemini 1:1 生图预检</strong>
            <p>按脚本生成首尾帧关键图，跑叠图/明暗/无悬空手 8 项预检，锁「图片定稿」闸门防抽卡。</p>
          </div>
          <div class="pc-wf-step">
            <strong>③ Google Flow 动态出片</strong>
            <p>直接用定稿关键帧驱动 Google Flow（Veo Fast 9:16）生成真实动态镜头。</p>
          </div>
          <div class="pc-wf-step">
            <strong>④ 后期合成 → ⑤ 直出内容预览</strong>
            <p>叠加 MiniMax 音色（Hi Creator）+ BGM + 安全区字幕 + 1.00s 封面，直出「内容预览」审片改片，定版后再同步飞书。</p>
          </div>
        </div>
        <p class="pc-workflow-rhythm">
          <strong>推荐并发节奏（默认上限 ${summary.maxConcurrency} 条错峰并行）：</strong>
          1 条在跑 Google Flow 视频渲染等待时，第 2 条同步做 Gemini 1:1 关键帧生图预检，第 3 条推进 0 积分拉片与 1:1 脚本定稿——三段错峰不抢资源、不盲生废片；每完成 1 条直接落库「内容预览」，后续队列自动顶上。
        </p>
      </details>

      <section class="pc-queue-panel">
        <div class="pc-section-head">
          <h2>依次加工队列（${filtered.length} / ${projects.length}）</h2>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button type="button" class="pc-btn" id="pc-refresh-btn">${loading ? '载入中…' : '刷新队列'}</button>
            <button type="button" class="pc-btn" id="pc-import-posts-btn">从作品资料批量入队</button>
            <button type="button" class="pc-btn primary" id="pc-add-btn">+ 手动加入竞品任务</button>
          </div>
        </div>

        <div class="pc-filters">
          <select id="pc-status-filter" aria-label="按排队状态筛选">
            <option value="">全部排队状态</option>
            ${Object.entries(U.QUEUE_STATUS_LABELS).map(([k, label]) => `<option value="${esc(k)}" ${statusFilter === k ? 'selected' : ''}>${esc(label)}</option>`).join('')}
          </select>
          <select id="pc-step-select" aria-label="按当前步骤筛选">
            <option value="">全部加工步骤</option>
            ${U.STEPS.map(s => `<option value="${esc(s.key)}" ${stepFilter === s.key ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
          </select>
          <input type="search" id="pc-search-input" value="${esc(searchQuery)}" placeholder="搜索片号、标题、对标作者或进展备注…">
        </div>

        <div class="pc-queue-list">
          ${filtered.length ? filtered.map((p, idx) => {
            const qs = U.deriveQueueStatus(p);
            const step = U.deriveStep(p);
            const curIdx = U.stepIndexOf(step);
            const nextStep = U.nextStepOf(step);
            const isCompleted = qs === 'completed';
            return `
              <article class="pc-card" data-project-id="${esc(p.id)}" data-qstatus="${esc(qs)}">
                <div class="pc-card-top">
                  <div>
                    <div class="pc-card-title-row">
                      <span class="pc-order-no">#${String(idx + 1).padStart(2, '0')}</span>
                      <span class="pc-status-pill" data-qstatus="${esc(qs)}">${esc(U.QUEUE_STATUS_LABELS[qs] || qs)}</span>
                      <h3 class="pc-card-title">${esc(p.title)}</h3>
                    </div>
                    <div class="pc-card-meta" style="margin-top:5px;">
                      <span>日期：${esc(p.workDate || '未标注')}</span>
                      <span>分组：${esc(p.groupName || '竞品复刻')}</span>
                      <span>当前步骤：<strong>${esc(U.stepMeta(step).label)}（${U.stepProgressPercent(step)}%）</strong></span>
                      ${p.sourcePlatform || p.sourceAuthor ? `<span>对标：${esc([p.sourcePlatform, p.sourceAuthor].filter(Boolean).join(' · '))}</span>` : ''}
                      ${p.sourceUrl ? `<a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer">查看竞品原作 ↗</a>` : ''}
                      ${p.linkedVideoId ? `<span>关联片号：<code>${esc(p.linkedVideoId)}</code></span>` : ''}
                    </div>
                  </div>
                  <div style="display:flex;gap:6px;">
                    ${!isCompleted ? `<button type="button" class="pc-btn" data-pc-move="${esc(p.id)}:up" title="优先加工">↑</button><button type="button" class="pc-btn" data-pc-move="${esc(p.id)}:down" title="延后加工">↓</button>` : ''}
                  </div>
                </div>

                <div class="pc-stepper" aria-label="加工步骤进度">
                  ${U.STEPS.map((s, sIdx) => {
                    const state = isCompleted || sIdx < curIdx ? 'done' : sIdx === curIdx ? 'current' : 'pending';
                    return `<div class="pc-step-node" data-state="${state}" title="${esc(s.desc)}">${state === 'done' ? '✓ ' : ''}${esc(s.shortLabel)}</div>`;
                  }).join('')}
                </div>

                <div class="pc-note-row">
                  <input type="text" data-pc-note-input="${esc(p.id)}" value="${esc(p.stepNote || '')}" maxlength="240" placeholder="填写当前步骤卡点或进展备注（如：第2镜首帧待换景别）…">
                  <button type="button" class="pc-btn" data-pc-save-note="${esc(p.id)}">保存备注</button>
                </div>

                <div class="pc-card-actions">
                  ${!isCompleted ? `
                    ${qs === 'processing'
                      ? `<button type="button" class="pc-btn warn" data-pc-qstatus="${esc(p.id)}:waiting_review">✋ 标为待定稿</button>
                         <button type="button" class="pc-btn" data-pc-qstatus="${esc(p.id)}:paused">⏸ 暂停回队</button>`
                      : `<button type="button" class="pc-btn primary" data-pc-start="${esc(p.id)}">▶ 开始加工</button>`}
                    ${step !== 'done'
                      ? `<button type="button" class="pc-btn" data-pc-advance="${esc(p.id)}">推进到 ${esc(nextStep.shortLabel)} →</button>`
                      : ''}
                    ${p.linkedVideoId
                      ? `<button type="button" class="pc-btn primary" data-pc-goto-preview="${esc(p.linkedVideoId)}">去内容预览审片 →</button>`
                      : `<button type="button" class="pc-btn primary" data-pc-complete="${esc(p.id)}">↗ 完成并直出内容预览</button>`}
                  ` : `
                    <button type="button" class="pc-btn primary" data-pc-goto-preview="${esc(p.linkedVideoId || '')}">去内容预览审片 →</button>
                    <button type="button" class="pc-btn" data-pc-reopen="${esc(p.id)}">↺ 重新加入加工</button>
                  `}
                  <button type="button" class="pc-btn" data-pc-open-canvas="${esc(p.id)}">打开节点画布</button>
                  <button type="button" class="pc-btn" data-pc-copy-cmd="${esc(p.id)}">复制加工指令</button>
                  <button type="button" class="pc-btn danger" style="margin-left:auto;" data-pc-delete="${esc(p.id)}">移除</button>
                </div>
              </article>
            `;
          }).join('') : `<div class="empty">${loaded ? '暂无匹配的加工任务，点击右上角「+ 手动加入竞品任务」或在「抓取看板」送入对标作品。' : '正在载入加工中心队列…'}</div>`}
        </div>
      </section>
    `;

    bindEvents(summary, ordered);

    if (prevFocus) {
      const input = queuePane.querySelector('#pc-search-input');
      if (input) {
        input.focus({ preventScroll: true });
        if (selStart !== null && selEnd !== null) input.setSelectionRange(selStart, selEnd);
      }
    }
  }

  function bindEvents(summary, ordered) {
    root.querySelector('#pc-conc-dec')?.addEventListener('click', () => {
      saveMaxConcurrency(maxConcurrency - 1);
      render();
    });
    root.querySelector('#pc-conc-inc')?.addEventListener('click', () => {
      saveMaxConcurrency(maxConcurrency + 1);
      render();
    });
    root.querySelectorAll('[data-pc-step-filter]').forEach(btn => {
      btn.onclick = () => {
        const next = btn.dataset.pcStepFilter;
        stepFilter = stepFilter === next ? '' : next;
        render();
      };
    });
    root.querySelector('#pc-refresh-btn').onclick = () => void loadProjects(true);
    root.querySelector('#pc-add-btn').onclick = () => ensureDialogs().addDialog.showModal();
    root.querySelector('#pc-import-posts-btn').onclick = async () => {
      const posts = globalThis.state?.referencePosts || [];
      if (!posts.length) {
        toast('作品资料暂无可导入记录，请先在「抓取看板」保存作品');
        return;
      }
      let added = 0;
      for (const post of posts.slice(0, 10)) {
        const res = await enqueueFromCapture({
          title: post.title || '对标复刻',
          sourceUrl: post.sourceUrl || '',
          sourcePlatform: post.platform || '',
          sourceAuthor: post.account || '',
          stepNote: post.materialText ? String(post.materialText).slice(0, 100) : '从作品资料批量入队'
        }, { autoStart: false });
        if (!res.duplicate) added += 1;
      }
      toast(added ? `已批量导入 ${added} 条竞品到加工队列` : '作品资料中的竞品均已在加工队列中');
    };

    root.querySelector('#pc-status-filter').onchange = e => { statusFilter = e.target.value; render(); };
    root.querySelector('#pc-step-select').onchange = e => { stepFilter = e.target.value; render(); };
    root.querySelector('#pc-search-input').oninput = e => { searchQuery = e.target.value; render(); };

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
          if (!confirm(`当前并发已达 ${summary.activeConcurrency}/${maxConcurrency} 条上限，确定仍要同时开跑这条视频吗？`)) return;
        }
        proj.queueStatus = 'processing';
        if (U.deriveStep(proj) === 'queued') applyStepState(proj, 'script');
        if (!proj.startedAt) proj.startedAt = new Date().toISOString();
        await saveProject(proj, `已开始加工：${proj.title}`);
      };
    });

    root.querySelectorAll('[data-pc-qstatus]').forEach(btn => {
      btn.onclick = async () => {
        const [pid, nextStatus] = btn.dataset.pcQstatus.split(':');
        const proj = projects.find(p => p.id === pid);
        if (!proj) return;
        proj.queueStatus = nextStatus;
        await saveProject(proj, `已更新状态为：${U.QUEUE_STATUS_LABELS[nextStatus] || nextStatus}`);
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
        await saveProject(proj, `已推进至：${next.label}`);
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
        proj.queueStatus = 'queued';
        proj.status = '进行中';
        applyStepState(proj, 'post');
        proj.queueStatus = 'queued';
        await saveProject(proj, '已重新加入加工队列');
      };
    });

    root.querySelectorAll('[data-pc-save-note]').forEach(btn => {
      btn.onclick = async () => {
        const pid = btn.dataset.pcSaveNote;
        const proj = projects.find(p => p.id === pid);
        const input = root.querySelector(`[data-pc-note-input="${CSS.escape(pid)}"]`);
        if (!proj || !input) return;
        proj.stepNote = input.value.trim().slice(0, 240);
        await saveProject(proj, '步骤备注已保存');
      };
    });

    root.querySelectorAll('[data-pc-move]').forEach(btn => {
      btn.onclick = async () => {
        const [pid, dir] = btn.dataset.pcMove.split(':');
        const activeList = ordered.filter(p => U.deriveQueueStatus(p) !== 'completed');
        const idx = activeList.findIndex(p => p.id === pid);
        const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
        if (idx < 0 || targetIdx < 0 || targetIdx >= activeList.length) return;
        activeList.forEach((p, i) => { p.queueOrder = (i + 1) * 10; });
        const tmp = activeList[idx].queueOrder;
        activeList[idx].queueOrder = activeList[targetIdx].queueOrder;
        activeList[targetIdx].queueOrder = tmp;
        await saveProject(activeList[idx]);
        await saveProject(activeList[targetIdx], '队列顺序已更新');
      };
    });

    root.querySelectorAll('[data-pc-copy-cmd]').forEach(btn => {
      btn.onclick = async () => {
        const pid = btn.dataset.pcCopyCmd;
        const pos = ordered.findIndex(p => p.id === pid) + 1;
        const proj = projects.find(p => p.id === pid);
        if (!proj) return;
        const cmd = U.buildQueueInstruction(proj, pos, summary);
        try {
          await navigator.clipboard.writeText(cmd);
          toast('已复制加工中心指令');
        } catch {
          toast('复制失败，请检查剪贴板权限');
        }
      };
    });

    root.querySelectorAll('[data-pc-delete]').forEach(btn => {
      btn.onclick = async () => {
        const pid = btn.dataset.pcDelete;
        const proj = projects.find(p => p.id === pid);
        if (!proj || !confirm(`确定从加工中心移除「${proj.title}」？`)) return;
        const res = await fetch('/api/canvas/projects/' + encodeURIComponent(pid), { method: 'DELETE' });
        if (res.ok || res.status === 404) {
          projects = projects.filter(p => p.id !== pid);
          if (globalThis.VideoCanvas?.reload) void globalThis.VideoCanvas.reload();
          toast('已从加工中心移除');
          render();
        }
      };
    });
  }

  document.querySelector('.nav[data-view="processing-center"]')?.addEventListener('click', () => {
    render();
    void loadProjects(!loaded);
  });
  document.addEventListener('workspace-loaded', () => {
    if (!root.hidden) void loadProjects(true);
  });
  if (!root.hidden) void loadProjects(true);

  globalThis.ProcessingCenter = {
    enqueueFromCapture,
    openProjectCanvas,
    openProjectByVideo,
    reload: () => loadProjects(true)
  };
})();
