(() => {
  const KIND_LABELS = {
    brief: '对标输入',
    script: '剧本交接',
    image: '04 Gemini 锁图关键帧',
    clip: '05 Flow ≤15s 短切片出片',
    final: '08-10 整条音轨终混 & 预览交付'
  };

  function getVisibleProductionNodes(project) {
    const all = Array.isArray(project?.nodes) ? project.nodes : [];
    const prod = all.filter(n => n && n.kind !== 'brief' && n.kind !== 'script');
    return prod.length ? prod : all;
  }

  const COLUMN_X = {
    brief: 44,
    script: 374,
    image: 704,
    clip: 1044,
    final: 1384
  };

  const PORT_Y = 62;
  const NODE_W = 274;

  let hostEl = null;
  let onSyncedCallback = null;
  let projects = [];
  let activeProjectId = '';
  let selectedNodeId = '';
  let zoom = 0.86;
  let panX = 18;
  let panY = 18;
  let dirty = false;
  let saving = false;
  let loaded = false;
  let mounted = false;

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

  function driveImageUrls(input) {
    const id = extractDriveId(input);
    if (!id) {
      const url = String(input || '').trim();
      return { driveId: '', primary: url, fallback: '' };
    }
    return {
      driveId: id,
      primary: `https://drive.google.com/thumbnail?id=${id}&sz=w900`,
      fallback: `https://lh3.googleusercontent.com/d/${id}=w900`
    };
  }

  function driveVideoUrls(input) {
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

  function getActiveProject() {
    return projects.find(p => p.id === activeProjectId) || projects[0] || null;
  }

  const fullProjectInflight = new Map();
  const fullProjectFailedIds = new Set();
  const HEAVY_CANVAS_FIELDS = [
    'scriptTable',
    'secondTimeline',
    'backgroundCore',
    'nodes',
    'edges',
    'motionDeconstruction',
    'beatSyncSpec',
    'storyboardGrid',
    'artifactManifest',
    'dispatchEnvelope',
    'rollArchitecture',
    'layerPrioritySpec',
    'scriptPlan'
  ];

  async function ensureFullCanvasProject(id, opts = {}) {
    const pid = String(id || '').trim();
    if (!pid) return null;
    if (opts.force) fullProjectFailedIds.delete(pid);
    const existing = projects.find(p => p && p.id === pid) || null;
    if (existing && existing._summary !== true && !opts.force) {
      return existing;
    }
    if (fullProjectInflight.has(pid)) {
      return await fullProjectInflight.get(pid);
    }
    const reqPromise = (async () => {
      try {
        const res = await fetch(`/api/canvas/projects/${encodeURIComponent(pid)}`, {
          cache: 'no-store',
          headers: {
            'x-workspace-id': globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001'
          }
        });
        if (!res.ok) {
          fullProjectFailedIds.add(pid);
          return existing;
        }
        const data = await res.json().catch(() => null);
        const fullProj = data?.project && typeof data.project === 'object' ? data.project : null;
        if (!fullProj) {
          fullProjectFailedIds.add(pid);
          return existing;
        }
        fullProjectFailedIds.delete(pid);
        const normalized = normalizeProjectNodes({ ...fullProj });
        delete normalized._summary;
        const idx = projects.findIndex(p => p && p.id === pid);
        if (idx >= 0) projects[idx] = normalized;
        else projects.unshift(normalized);
        return normalized;
      } catch {
        fullProjectFailedIds.add(pid);
        return existing;
      } finally {
        fullProjectInflight.delete(pid);
      }
    })();
    fullProjectInflight.set(pid, reqPromise);
    return await reqPromise;
  }

  function createEmptyTemplate(opts = {}) {
    const id = opts.id || ('cp-' + todayBeijingYMD().replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 6));
    const title = opts.title || '新建 1:1 视频生产流程';
    const workDate = opts.workDate || todayBeijingYMD();
    const groupName = opts.groupName || '独立复刻';
    const aspect = opts.aspect || '9:16';
    const benchmark = opts.benchmark || '';
    const productName = opts.productName || 'hiCreator（读作 Hi Creator）';
    const voiceSpec = opts.voiceSpec || 'MiniMax 克隆音色 xisha_ip_v2_20261208 · 独立配音 -15 LUFS';

    const nBrief = `${id}-brief`;
    const nScript = `${id}-script`;
    const nImg1 = `${id}-img1`;
    const nImg2 = `${id}-img2`;
    const nClip1 = `${id}-clip1`;
    const nFinal = `${id}-final`;

    const stage = opts.stage || (opts.queueStatus === 'queued' ? 'queued' : 'script');
    const queueStatus = opts.queueStatus || (stage === 'queued' ? 'queued' : 'processing');
    const currentStep = opts.currentStep || (stage === 'queued' ? 'queued' : 'script');
    const U = globalThis.ProcessingUtils || {};
    const sliceSpec = opts.sliceSpec || (U.computeSliceRule ? U.computeSliceRule(30) : { totalDurationSec: 30, sliceSec: 5, sampleSec: 3, maxSliceSec: 15, label: '5秒/镜（硬上限≤15s）' });
    const layerPrioritySpec = opts.layerPrioritySpec || (U.DEFAULT_LAYER_PRIORITY_SPEC ? { ...U.DEFAULT_LAYER_PRIORITY_SPEC } : {
      separateBackgroundAndMotion: true,
      motionPriority: 'P0',
      motionPriorityRank: 1,
      bgCarouselPriority: 'P0',
      bgCarouselPriorityRank: 1,
      carouselIntervalSec: 3.5,
      maxStaticBgHoldSec: 4.5
    });
    const scriptTable = Array.isArray(opts.scriptTable) && opts.scriptTable.length
      ? opts.scriptTable
      : (U.buildAutoSlicedScriptTable ? U.buildAutoSlicedScriptTable(sliceSpec.totalDurationSec || 30, { refFrameUrl: opts.sourceCoverUrl || '', title }) : []);
    const motionDeconstruction = opts.motionDeconstruction || (U.buildMotionDeconstructionSpec
      ? U.buildMotionDeconstructionSpec({ title, benchmark, notes: opts.notes || '' }, scriptTable)
      : { motionPriority: 'P0', benchmarkVisualLogic: '', targetTransitionSec: 0.18, layers: [], keyMoments: [] });
    const backgroundCore = opts.backgroundCore || (U.buildBackgroundCoreSpec
      ? U.buildBackgroundCoreSpec({ title, sourceCoverUrl: opts.sourceCoverUrl || '' }, scriptTable)
      : { carouselPriority: 'P0', carouselIntervalSec: 3.5, maxHoldSec: 4.5, extractedKeywords: [], slots: [], candidateGallery: [] });

    return {
      id,
      title,
      workDate,
      groupName,
      stage,
      status: '进行中',
      linkedVideoId: opts.linkedVideoId || '',
      queueStatus,
      queueOrder: Number.isSafeInteger(opts.queueOrder) ? opts.queueOrder : 1000,
      currentStep,
      stepNote: opts.stepNote || '',
      sourceUrl: opts.sourceUrl || '',
      sourceCoverUrl: opts.sourceCoverUrl || '',
      sourceLikes: Number.isSafeInteger(opts.sourceLikes) && opts.sourceLikes >= 0 ? opts.sourceLikes : null,
      sourcePlatform: opts.sourcePlatform || '',
      sourceAuthor: opts.sourceAuthor || '',
      aspect,
      benchmark,
      productName,
      voiceSpec,
      characterSpec: opts.characterSpec || { mode: 'single', castCount: 1, lipSyncRule: '单人旁白限定嘴型' },
      sliceSpec,
      audioTrackMode: opts.audioTrackMode || 'continuous_full_track',
      layerPrioritySpec,
      motionDeconstruction,
      backgroundCore,
      scriptTable,
      notes: '',
      gates: {
        scriptApproved: false,
        imagesApproved: false,
        videoReady: false
      },
      nodes: [
        {
          id: nBrief,
          kind: 'brief',
          title: '对标输入与硬约束',
          status: '已定稿',
          x: COLUMN_X.brief,
          y: 60,
          benchmark: benchmark || '本地 0 积分拉片拆镜（ffprobe + 接触表）',
          productName,
          aspect,
          channels: '抖音 / 小红书（严格去品牌）/ 视频号',
          voiceSpec,
          notes: '规则：先文案定稿 → 再 Gemini 1:1 生图预检 → 再 Google Flow 图生视频。'
        },
        {
          id: nScript,
          kind: 'script',
          title: '① 1:1 复刻文案与逐镜脚本',
          status: '待定稿',
          x: COLUMN_X.script,
          y: 60,
          hookText: opts.hookText || '前 3 秒痛点钩子文案（8-14字短句，Hi Creator 空格读音）',
          shotCount: 2,
          totalDuration: '18s',
          scriptContent: opts.scriptContent || '【第1镜 0-6s】...\n【第2镜 6-12s】...\n【后段实录 12-18s】...',
          voiceLine: opts.voiceLine || ''
        },
        {
          id: nImg1,
          kind: 'image',
          title: '② 首帧关键图（Gemini）',
          status: '已锁定',
          x: COLUMN_X.image,
          y: 36,
          frameRole: '首帧',
          driveId: '',
          imageUrl: '',
          prompt: '依据第 1 镜脚本 1:1 生成首帧（严禁悬空双手、自然微露牙齿、不摆拍）。',
          qaChecks: { overlay: false, grayscale: false, noFloatingHands: false }
        },
        {
          id: nImg2,
          kind: 'image',
          title: '② 尾帧关键图（Gemini）',
          status: '已锁定',
          x: COLUMN_X.image,
          y: 376,
          frameRole: '尾帧',
          driveId: '',
          imageUrl: '',
          prompt: '先尾后首或基于首帧局部编辑保持机位道具 100% 一致。',
          qaChecks: { overlay: false, grayscale: false, noFloatingHands: false }
        },
        {
          id: nClip1,
          kind: 'clip',
          title: '③ Google Flow 视频镜头 1',
          status: '已锁定',
          x: COLUMN_X.clip,
          y: 160,
          frameRange: '首帧 → 尾帧',
          modelSpec: `Google Flow Frames to Video · Veo Fast · ${aspect}`,
          driveId: '',
          videoUrl: '',
          downloadUrl: '',
          coverUrl: '',
          prompt: '静态固定机位真实物理动态，前 0.2s 静止锁首帧，末 0.3s 静止锁尾帧，无文字无字幕。'
        },
        {
          id: nFinal,
          kind: 'final',
          title: '成片合成与双端交付',
          status: '待生成',
          x: COLUMN_X.final,
          y: 160,
          linkedVideoId: opts.linkedVideoId || '',
          groupName,
          workDate,
          specText: `1080×1920 · 30fps · -15 LUFS`,
          driveId: '',
          videoUrl: opts.videoUrl || '',
          downloadUrl: opts.downloadUrl || '',
          coverDriveId: '',
          coverUrl: opts.coverUrl || '',
          douyinPackage: opts.douyinPackage || '',
          xhsPackage: opts.xhsPackage || ''
        }
      ],
      edges: [
        { id: 'e1', from: nBrief, to: nScript },
        { id: 'e2', from: nScript, to: nImg1 },
        { id: 'e3', from: nScript, to: nImg2 },
        { id: 'e4', from: nImg1, to: nClip1 },
        { id: 'e5', from: nImg2, to: nClip1 },
        { id: 'e6', from: nClip1, to: nFinal }
      ]
    };
  }

  function isNodeLocked(project, node) {
    if (!project || !node) return false;
    if (node.kind === 'image') return !project.gates?.scriptApproved;
    if (node.kind === 'clip' || node.kind === 'final') return !project.gates?.scriptApproved || !project.gates?.imagesApproved;
    return false;
  }

  function lockReason(project, node) {
    if (!project?.gates?.scriptApproved && (node.kind === 'image' || node.kind === 'clip' || node.kind === 'final')) {
      return '需先完成「① 文案定稿」才可解锁生图与后续视频';
    }
    if (!project?.gates?.imagesApproved && (node.kind === 'clip' || node.kind === 'final')) {
      return '需先完成「② 图片定稿」才可解锁 Google Flow 生视频';
    }
    return '';
  }

  function getEdgeState(project, edge) {
    const nodes = Array.isArray(project?.nodes) ? project.nodes : [];
    const from = nodes.find(n => n.id === edge.from);
    const to = nodes.find(n => n.id === edge.to);
    if (!from || !to) return 'active';
    if (isNodeLocked(project, to)) return 'locked';
    if (from.status === '已定稿' || from.status === '已生成' || from.status === '已交付') return 'unlocked';
    return 'active';
  }

  function autoArrangeNodes(project) {
    const cols = { brief: [], script: [], image: [], clip: [], final: [] };
    for (const node of (Array.isArray(project?.nodes) ? project.nodes : [])) {
      (cols[node.kind] || cols.final).push(node);
    }
    for (const [kind, list] of Object.entries(cols)) {
      const baseX = COLUMN_X[kind] ?? 44;
      let cursorY = 36;
      for (const n of list) {
        n.x = baseX;
        n.y = cursorY;
        cursorY += (n.kind === 'image' || n.kind === 'clip' || n.kind === 'final') ? 356 : 250;
      }
    }
    dirty = true;
  }

  function fitCanvas(project) {
    const vp = hostEl?.querySelector('#vc-viewport');
    const visNodes = getVisibleProductionNodes(project);
    if (!vp || !visNodes.length) return;
    const minX = Math.min(...visNodes.map(n => n.x));
    const minY = Math.min(...visNodes.map(n => n.y));
    const maxX = Math.max(...visNodes.map(n => n.x + NODE_W));
    const maxY = Math.max(...visNodes.map(n => n.y + 340));
    const spanW = Math.max(400, maxX - minX + 80);
    const spanH = Math.max(320, maxY - minY + 80);
    const rect = vp.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      zoom = Math.max(0.42, Math.min(1.05, Math.min(rect.width / spanW, rect.height / spanH)));
      panX = Math.round((rect.width - spanW * zoom) / 2 - (minX - 40) * zoom);
      panY = Math.round(Math.max(14, (rect.height - spanH * zoom) / 2 - (minY - 24) * zoom));
    }
  }

  function computeStage(project) {
    if (project.queueStatus === 'completed' || project.stage === 'done' || project.status === '已出片') return 'done';
    if (project.gates?.videoReady) return project.stage === 'post' ? 'post' : 'done';
    if (project.gates?.imagesApproved) return 'video';
    if (project.gates?.scriptApproved) return 'image';
    if (project.stage === 'queued' || project.currentStep === 'queued') return 'queued';
    return 'script';
  }

  function buildAgentWorkflowMarkdown(project) {
    const lines = [
      `[视频生产画布工作流]`,
      `项目ID：${project.id}`,
      `标题：${project.title}`,
      `日期：${project.workDate || todayBeijingYMD()} | 分组：${project.groupName || '独立复刻'} | 画幅：${project.aspect || '9:16'}`,
      `阶段闸门：① 文案定稿=${project.gates?.scriptApproved ? '已通过' : '未定稿'} | ② 图片定稿=${project.gates?.imagesApproved ? '已通过' : '未定稿'} | ③ 视频出片=${project.gates?.videoReady ? '已完成' : '待出片'}`,
      ''
    ];
    for (const n of (Array.isArray(project?.nodes) ? project.nodes : [])) {
      lines.push(`### [${KIND_LABELS[n.kind] || n.kind}] ${n.title}（${n.status}）`);
      if (n.kind === 'brief') {
        if (n.benchmark) lines.push(`- 对标：${n.benchmark}`);
        if (n.productName) lines.push(`- 产品：${n.productName}`);
        if (n.voiceSpec) lines.push(`- 音色：${n.voiceSpec}`);
        if (n.notes) lines.push(`- 约束：${n.notes}`);
      } else if (n.kind === 'script') {
        if (n.hookText) lines.push(`- 钩子：${n.hookText}`);
        if (n.scriptContent) lines.push(n.scriptContent);
        if (n.voiceLine) lines.push(`- 配音台词：${n.voiceLine}`);
      } else if (n.kind === 'image') {
        lines.push(`- 帧位：${n.frameRole || '关键帧'} | Drive ID：${n.driveId || '未上传'}`);
        if (n.prompt) lines.push(`- 生图提示词：${n.prompt}`);
      } else if (n.kind === 'clip') {
        lines.push(`- 区间：${n.frameRange || ''} | 模型：${n.modelSpec || ''} | Drive ID：${n.driveId || '未上传'}`);
        if (n.prompt) lines.push(`- Flow 提示词：${n.prompt}`);
      } else if (n.kind === 'final') {
        lines.push(`- 关联片号：${n.linkedVideoId || '未登记'} | Drive ID：${n.driveId || '未上传'}`);
        if (n.specText) lines.push(`- 规格：${n.specText}`);
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
    } catch {
      toast('复制失败，请手动选中复制');
    }
  }

  function ensureDialogs() {
    let mediaDialog = document.getElementById('vc-media-dialog');
    if (!mediaDialog) {
      mediaDialog = document.createElement('dialog');
      mediaDialog.id = 'vc-media-dialog';
      mediaDialog.className = 'vp-dialog';
      mediaDialog.innerHTML = `
        <div class="vp-dialog-head">
          <h2 id="vc-media-title">素材预览</h2>
          <div style="display:flex;gap:8px;align-items:center;">
            <a id="vc-media-drive-link" class="secondary" target="_blank" rel="noopener noreferrer" hidden style="text-decoration:none;">在 Drive 打开 ↗</a>
            <button type="button" class="secondary" id="vc-media-close">关闭</button>
          </div>
        </div>
        <div class="vc-media-dialog-body" id="vc-media-body"></div>
      `;
      document.body.append(mediaDialog);
      mediaDialog.querySelector('#vc-media-close').onclick = () => mediaDialog.close();
      mediaDialog.addEventListener('close', () => {
        const body = mediaDialog.querySelector('#vc-media-body');
        if (body) body.innerHTML = '';
      });
    }

    let newDialog = document.getElementById('vc-new-dialog');
    if (!newDialog) {
      newDialog = document.createElement('dialog');
      newDialog.id = 'vc-new-dialog';
      newDialog.className = 'vp-dialog';
      newDialog.innerHTML = `
        <div class="vp-dialog-head">
          <h2>新建「先文案 → 再图片 → 再视频」生产画布</h2>
          <button type="button" class="secondary" id="vc-new-close">关闭</button>
        </div>
        <form id="vc-new-form" class="vp-upload-form">
          <label>项目标题<input type="text" id="vc-new-title" required maxlength="160" placeholder="例如：BD02 百万粉达人0转化 1:1 复刻"></label>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
            <label>生产日期<input type="date" id="vc-new-date" value="${todayBeijingYMD()}"></label>
            <label>系列分组<input type="text" id="vc-new-group" value="独立复刻" maxlength="60"></label>
            <label>画幅比例<select id="vc-new-aspect"><option value="9:16">9:16 竖屏</option><option value="16:9">16:9 横屏</option></select></label>
          </div>
          <label>对标来源 / 链接（可选）<input type="text" id="vc-new-benchmark" placeholder="例如：抖音/小红书对标作品链接或本地拉片目录"></label>
          <label>目标产品与读音规范<input type="text" id="vc-new-product" value="hiCreator（读作 Hi Creator）"></label>
          <div class="actions">
            <button type="submit" class="primary">创建 5 阶段画布流程</button>
          </div>
        </form>
      `;
      document.body.append(newDialog);
      newDialog.querySelector('#vc-new-close').onclick = () => newDialog.close();
      newDialog.querySelector('#vc-new-form').addEventListener('submit', async event => {
        event.preventDefault();
        const created = createEmptyTemplate({
          title: newDialog.querySelector('#vc-new-title').value.trim(),
          workDate: newDialog.querySelector('#vc-new-date').value || todayBeijingYMD(),
          groupName: newDialog.querySelector('#vc-new-group').value.trim() || '独立复刻',
          aspect: newDialog.querySelector('#vc-new-aspect').value || '9:16',
          benchmark: newDialog.querySelector('#vc-new-benchmark').value.trim(),
          productName: newDialog.querySelector('#vc-new-product').value.trim()
        });
        projects.unshift(created);
        activeProjectId = created.id;
        selectedNodeId = created.nodes[1]?.id || '';
        dirty = true;
        newDialog.close();
        event.target.reset();
        render();
        await saveActiveProject(true);
      });
    }
    return { mediaDialog, newDialog };
  }

  function openMediaLightbox(node) {
    const { mediaDialog } = ensureDialogs();
    const titleEl = mediaDialog.querySelector('#vc-media-title');
    const driveLink = mediaDialog.querySelector('#vc-media-drive-link');
    const body = mediaDialog.querySelector('#vc-media-body');
    titleEl.textContent = node.title || '素材预览';

    const driveId = node.driveId || extractDriveId(node.videoUrl || node.imageUrl);
    if (driveId) {
      driveLink.hidden = false;
      driveLink.href = `https://drive.google.com/file/d/${driveId}/view`;
    } else {
      driveLink.hidden = true;
    }

    if (node.kind === 'image') {
      const urls = driveImageUrls(node.driveId || node.imageUrl);
      body.innerHTML = urls.primary
        ? `<img class="vc-lightbox-img" src="${esc(urls.primary)}" referrerpolicy="no-referrer" alt="${esc(node.title)}" onerror="if(this.dataset.fb){this.onerror=null;this.src=this.dataset.fb;}" data-fb="${esc(urls.fallback)}">`
        : '<div class="empty">暂未绑定关键帧图片</div>';
    } else {
      const vUrls = driveVideoUrls(node.driveId || node.videoUrl);
      if (driveId) {
        const edgeUrl = `/api/media/gdrive-stream/${encodeURIComponent(driveId)}`;
        body.innerHTML = `<video class="vc-lightbox-img" controls autoplay playsinline preload="auto" src="${esc(edgeUrl)}"></video>`;
      } else if (vUrls.previewUrl && /drive\.google\.com/i.test(vUrls.previewUrl)) {
        body.innerHTML = `<iframe class="vc-lightbox-iframe" src="${esc(vUrls.previewUrl)}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
      } else if (vUrls.previewUrl) {
        body.innerHTML = `<video class="vc-lightbox-img" controls playsinline src="${esc(vUrls.previewUrl)}"></video>`;
      } else {
        body.innerHTML = '<div class="empty">暂未绑定 Google Flow / 成片视频</div>';
      }
    }
    mediaDialog.showModal();
  }

  async function saveActiveProject(silent = false) {
    let project = getActiveProject();
    if (!project || saving) return;
    saving = true;
    if (project._summary === true && project.id) {
      const full = await ensureFullCanvasProject(project.id);
      if (full && full._summary !== true) {
        const merged = { ...full, ...project };
        delete merged._summary;
        for (const k of HEAVY_CANVAS_FIELDS) {
          if (project[k] === undefined && full[k] !== undefined) {
            merged[k] = full[k];
          }
        }
        project = merged;
      } else {
        project = { ...project };
        delete project._summary;
      }
    }
    project.stage = computeStage(project);
    try {
      const res = await fetch('/api/canvas/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-workspace-id': globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001'
        },
        body: JSON.stringify(project)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || '保存画布失败');
      const idx = projects.findIndex(p => p.id === project.id);
      if (idx >= 0) projects[idx] = data.project;
      dirty = false;
      if (!silent) toast('画布流程已保存到云端');
      render();
    } catch (err) {
      toast(err.message || '保存画布失败');
    } finally {
      saving = false;
    }
  }

  async function syncFinalToGallery(project, finalNode) {
    const videoUrl = finalNode.videoUrl || (finalNode.driveId ? driveVideoUrls(finalNode.driveId).previewUrl : '');
    const downloadUrl = finalNode.downloadUrl || (finalNode.driveId ? driveVideoUrls(finalNode.driveId).downloadUrl : '');
    const coverUrl = finalNode.coverUrl || (finalNode.coverDriveId ? driveImageUrls(finalNode.coverDriveId).primary : '');
    if (!videoUrl) {
      toast('请先在成片节点填入 Google Drive 成片链接或 ID');
      return;
    }
    const videoId = (finalNode.linkedVideoId || project.linkedVideoId || '').trim() || ('vid-' + (project.workDate || todayBeijingYMD()).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 5));
    const [dyTitle = '', dyBody = '', dyTags = ''] = String(finalNode.douyinPackage || '').split('\n\n');
    const [xhsTitle = '', xhsBody = '', xhsTags = ''] = String(finalNode.xhsPackage || '').split('\n\n');
    try {
      const res = await fetch('/api/media/videos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-workspace-id': globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001'
        },
        body: JSON.stringify({
          id: videoId,
          title: project.title,
          workDate: finalNode.workDate || project.workDate || todayBeijingYMD(),
          groupName: finalNode.groupName || project.groupName || '独立复刻',
          status: '待审片',
          storageProvider: 'gdrive',
          videoFileId: '',
          coverFileId: '',
          externalVideoUrl: videoUrl,
          externalDownloadUrl: downloadUrl || videoUrl,
          externalCoverUrl: coverUrl,
          specText: finalNode.specText || '1080×1920 · 30fps',
          douyinTitle: dyTitle,
          douyinBody,
          douyinTags,
          xhsTitle,
          xhsBody,
          xhsTags,
          bgmTrack: project.bgmTrack || (globalThis.ProcessingCenter?.pickDefaultBgmTrack ? globalThis.ProcessingCenter.pickDefaultBgmTrack(project.title) : null),
          voiceTrack: project.voiceTrack || null
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || '同步成片预览库失败');
      finalNode.linkedVideoId = data.video.id;
      project.linkedVideoId = data.video.id;
      finalNode.status = '已交付';
      project.queueStatus = 'completed';
      project.currentStep = 'done';
      project.stage = 'done';
      project.status = '已出片';
      project.completedAt = new Date().toISOString();
      project.stepNote = `已直出内容预览（${data.video.id}），待审片定版`;
      dirty = true;
      await saveActiveProject(true);
      if (typeof onSyncedCallback === 'function') await onSyncedCallback();
      if (globalThis.VideoPreview?.reload) void globalThis.VideoPreview.reload();
      toast(`已同步到成片预览库（${data.video.id}）`);
    } catch (err) {
      toast(err.message || '同步成片预览库失败');
    }
  }

  function renderEdgePaths(project) {
    const nodes = Array.isArray(project?.nodes) ? project.nodes : [];
    const visSet = new Set(getVisibleProductionNodes(project).map(n => n.id));
    return (project.edges || []).map(edge => {
      if (!visSet.has(edge.from) || !visSet.has(edge.to)) return '';
      const from = nodes.find(n => n.id === edge.from);
      const to = nodes.find(n => n.id === edge.to);
      if (!from || !to) return '';
      const x1 = from.x + NODE_W;
      const y1 = from.y + PORT_Y;
      const x2 = to.x;
      const y2 = to.y + PORT_Y;
      const dx = Math.max(54, Math.abs(x2 - x1) * 0.48);
      const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
      const st = getEdgeState(project, edge);
      const marker = st === 'unlocked' ? 'url(#vc-arrow-green)' : st === 'active' ? 'url(#vc-arrow-blue)' : 'url(#vc-arrow-gray)';
      return `<path class="vc-edge-path" data-edge-id="${esc(edge.id)}" data-state="${st}" d="${d}" marker-end="${marker}"></path>`;
    }).join('');
  }

  function updateStageTransform() {
    const stage = hostEl?.querySelector('#vc-stage');
    if (stage) stage.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    const zoomLabel = hostEl?.querySelector('#vc-zoom-label');
    if (zoomLabel) zoomLabel.textContent = Math.round(zoom * 100) + '%';
  }

  function renderNodeBody(project, node) {
    const locked = isNodeLocked(project, node);
    const reason = lockReason(project, node);
    const lockHtml = locked && reason ? `<div class="vc-lock-banner">🔒 ${esc(reason)}</div>` : '';

    if (node.kind === 'brief') {
      return `
        <p class="vc-node-excerpt">${esc([node.productName, node.benchmark, node.voiceSpec, node.notes].filter(Boolean).join('\n'))}</p>
        <div class="vc-chip-row">
          <span class="vc-mini-chip">${esc(node.aspect || project.aspect || '9:16')}</span>
          <span class="vc-mini-chip">0积分拉片</span>
          <span class="vc-mini-chip">Hi Creator</span>
        </div>
      `;
    }

    if (node.kind === 'script') {
      const approved = Boolean(project.gates?.scriptApproved);
      return `
        <p class="vc-node-excerpt">${esc(node.hookText || node.scriptContent || '暂无脚本内容')}</p>
        <div class="vc-chip-row">
          <span class="vc-mini-chip">${esc((node.shotCount || 1) + ' 镜')}</span>
          ${node.totalDuration ? `<span class="vc-mini-chip">${esc(node.totalDuration)}</span>` : ''}
          <span class="vc-mini-chip ${approved ? 'ok' : ''}">${approved ? '文案已锁定' : '待审核定稿'}</span>
        </div>
        <div class="vc-node-actions">
          <button type="button" class="${approved ? '' : 'primary'}" data-vc-toggle-script="${esc(node.id)}">${approved ? '取消文案定稿' : '定稿并解锁生图 ✓'}</button>
        </div>
      `;
    }

    if (node.kind === 'image') {
      const imgs = driveImageUrls(node.driveId || node.imageUrl);
      const qa = node.qaChecks || {};
      return `
        ${lockHtml}
        <div class="vc-media-frame">
          ${imgs.primary
            ? `<img src="${esc(imgs.primary)}" referrerpolicy="no-referrer" alt="${esc(node.title)}" loading="lazy" onerror="if(this.dataset.fb){this.onerror=null;this.src=this.dataset.fb;}" data-fb="${esc(imgs.fallback)}">`
            : '<div class="vc-media-empty">点击节点右侧粘贴<br>Gemini 关键帧 Drive 链接</div>'}
          <span class="vc-media-tag">${esc(node.frameRole || '关键帧')}</span>
          ${imgs.primary ? `<button type="button" class="vc-media-play" data-vc-preview="${esc(node.id)}">查看大图</button>` : ''}
        </div>
        ${node.prompt ? `<p class="vc-node-excerpt">${esc(node.prompt)}</p>` : ''}
        <div class="vc-chip-row">
          <span class="vc-mini-chip ${qa.overlay ? 'ok' : ''}">叠图${qa.overlay ? '✓' : '待检'}</span>
          <span class="vc-mini-chip ${qa.grayscale ? 'ok' : ''}">明暗${qa.grayscale ? '✓' : '待检'}</span>
          <span class="vc-mini-chip ${qa.noFloatingHands ? 'ok' : ''}">无悬空手${qa.noFloatingHands ? '✓' : '待检'}</span>
        </div>
      `;
    }

    if (node.kind === 'clip') {
      const cov = driveImageUrls(node.coverDriveId || node.coverUrl);
      const hasVid = Boolean(node.driveId || node.videoUrl);
      return `
        ${lockHtml}
        <div class="vc-media-frame">
          ${cov.primary
            ? `<img src="${esc(cov.primary)}" referrerpolicy="no-referrer" alt="${esc(node.title)}" loading="lazy" onerror="if(this.dataset.fb){this.onerror=null;this.src=this.dataset.fb;}" data-fb="${esc(cov.fallback)}">`
            : `<div class="vc-media-empty">${hasVid ? 'Google Flow 动态镜头已就绪' : '待填入 Flow 视频链接'}</div>`}
          <span class="vc-media-tag">${esc(node.frameRange || '图生视频')}</span>
          ${hasVid ? `<button type="button" class="vc-media-play" data-vc-preview="${esc(node.id)}">▶ 播放镜头</button>` : ''}
        </div>
        <div class="vc-chip-row">
          <span class="vc-mini-chip">${esc(node.modelSpec || 'Google Flow Veo')}</span>
        </div>
        ${node.prompt ? `<p class="vc-node-excerpt">${esc(node.prompt)}</p>` : ''}
      `;
    }

    const cov = driveImageUrls(node.coverDriveId || node.coverUrl);
    const hasVid = Boolean(node.driveId || node.videoUrl);
    return `
      ${lockHtml}
      <div class="vc-media-frame">
        ${cov.primary
          ? `<img src="${esc(cov.primary)}" referrerpolicy="no-referrer" alt="${esc(node.title)}" loading="lazy" onerror="if(this.dataset.fb){this.onerror=null;this.src=this.dataset.fb;}" data-fb="${esc(cov.fallback)}">`
          : `<div class="vc-media-empty">${hasVid ? '成片已就绪' : '待合成最终成片'}</div>`}
        <span class="vc-media-tag">${esc(node.linkedVideoId || '成片交付')}</span>
        ${hasVid ? `<button type="button" class="vc-media-play" data-vc-preview="${esc(node.id)}">▶ 播放成片</button>` : ''}
      </div>
      ${node.specText ? `<div class="vc-chip-row"><span class="vc-mini-chip">${esc(node.specText)}</span></div>` : ''}
      <div class="vc-node-actions">
        <button type="button" class="primary" data-vc-sync-gallery="${esc(node.id)}">↗ 同步成片库</button>
      </div>
    `;
  }

  function renderInspector(project, node) {
    if (!node) return '';
    const statusOpts = ['待定稿', '已定稿', '待生成', '已生成', '已锁定', '已交付'];
    let extra = '';

    if (node.kind === 'brief') {
      extra = `
        <label>对标来源 / 拆镜链接<input type="text" data-vc-field="benchmark" value="${esc(node.benchmark || '')}"></label>
        <label>产品与读音规范<input type="text" data-vc-field="productName" value="${esc(node.productName || '')}"></label>
        <label>分发渠道<input type="text" data-vc-field="channels" value="${esc(node.channels || '')}"></label>
        <label>配音音色与响度<input type="text" data-vc-field="voiceSpec" value="${esc(node.voiceSpec || '')}"></label>
        <label>制作约束备注<textarea rows="3" data-vc-field="notes">${esc(node.notes || '')}</textarea></label>
      `;
    } else if (node.kind === 'script') {
      extra = `
        <label>黄金前 3 秒钩子<input type="text" data-vc-field="hookText" value="${esc(node.hookText || '')}"></label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <label>分镜数<input type="number" min="1" max="30" data-vc-field="shotCount" value="${esc(node.shotCount || 1)}"></label>
          <label>预计时长<input type="text" data-vc-field="totalDuration" value="${esc(node.totalDuration || '')}"></label>
        </div>
        <label>完整逐镜脚本（先定稿再出图）<textarea rows="8" data-vc-field="scriptContent">${esc(node.scriptContent || '')}</textarea></label>
        <label>配音口播台词<textarea rows="3" data-vc-field="voiceLine">${esc(node.voiceLine || '')}</textarea></label>
      `;
    } else if (node.kind === 'image') {
      const qa = node.qaChecks || {};
      extra = `
        <label>帧位角色<input type="text" data-vc-field="frameRole" value="${esc(node.frameRole || '')}" placeholder="首帧 / 中帧 / 尾帧 / 封面"></label>
        <label>Google Drive 图片链接或文件 ID<input type="text" id="vc-drive-img-input" value="${esc(node.driveId || node.imageUrl || '')}" placeholder="粘贴 Drive 链接或 File ID"></label>
        <label>Gemini 生图 / 编辑提示词<textarea rows="5" data-vc-field="prompt">${esc(node.prompt || '')}</textarea></label>
        <div class="vc-inspector-checks">
          <strong style="font-size:12px;">一致性预检（8项核心闸门）</strong>
          <label><input type="checkbox" data-vc-qa="overlay" ${qa.overlay ? 'checked' : ''}> 叠图预检通过（check_keyframes.py）</label>
          <label><input type="checkbox" data-vc-qa="grayscale" ${qa.grayscale ? 'checked' : ''}> 黑白明暗分离通过</label>
          <label><input type="checkbox" data-vc-qa="noFloatingHands" ${qa.noFloatingHands ? 'checked' : ''}> 首帧无悬空双手红线通过</label>
        </div>
      `;
    } else if (node.kind === 'clip') {
      extra = `
        <label>首尾帧区间<input type="text" data-vc-field="frameRange" value="${esc(node.frameRange || '')}" placeholder="例如：首帧 → 中帧"></label>
        <label>视频模型与档位<input type="text" data-vc-field="modelSpec" value="${esc(node.modelSpec || '')}"></label>
        <label>Google Drive 视频链接或文件 ID<input type="text" id="vc-drive-vid-input" value="${esc(node.driveId || node.videoUrl || '')}" placeholder="粘贴 Drive 视频链接或 File ID"></label>
        <label>镜头封面缩略图 Drive ID / 链接（可选）<input type="text" id="vc-drive-cov-input" value="${esc(node.coverDriveId || node.coverUrl || '')}"></label>
        <label>Google Flow 图生视频提示词<textarea rows="6" data-vc-field="prompt">${esc(node.prompt || '')}</textarea></label>
      `;
    } else {
      extra = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <label>关联成片片号<input type="text" data-vc-field="linkedVideoId" value="${esc(node.linkedVideoId || project.linkedVideoId || '')}"></label>
          <label>生产日期<input type="date" data-vc-field="workDate" value="${esc(node.workDate || project.workDate || todayBeijingYMD())}"></label>
        </div>
        <label>规格与响度<input type="text" data-vc-field="specText" value="${esc(node.specText || '')}"></label>
        <label>Google Drive 成片链接或 ID<input type="text" id="vc-drive-vid-input" value="${esc(node.driveId || node.videoUrl || '')}"></label>
        <label>Google Drive 封面链接或 ID<input type="text" id="vc-drive-cov-input" value="${esc(node.coverDriveId || node.coverUrl || '')}"></label>
        <label>抖音发布包（标题 / 正文 / 标签）<textarea rows="4" data-vc-field="douyinPackage">${esc(node.douyinPackage || '')}</textarea></label>
        <label>小红书去品牌发布包<textarea rows="4" data-vc-field="xhsPackage">${esc(node.xhsPackage || '')}</textarea></label>
      `;
    }

    return `
      <aside class="vc-inspector" aria-label="节点详情编辑">
        <div class="vc-inspector-head">
          <h3>${esc(KIND_LABELS[node.kind] || '节点详情')}</h3>
          <button type="button" class="vc-btn" id="vc-inspector-close">收起</button>
        </div>
        <label>节点标题<input type="text" data-vc-field="title" value="${esc(node.title || '')}"></label>
        <label>节点状态
          <select id="vc-node-status">
            ${statusOpts.map(s => `<option value="${esc(s)}" ${node.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
          </select>
        </label>
        ${extra}
        <div class="vc-inspector-actions">
          ${(node.kind === 'image' || node.kind === 'clip' || node.kind === 'final') && (node.driveId || node.imageUrl || node.videoUrl)
            ? `<button type="button" class="vc-btn primary" id="vc-insp-preview">${node.kind === 'image' ? '查看大图' : '▶ 播放预览'}</button>`
            : ''}
          ${node.kind === 'final' ? `<button type="button" class="vc-btn" id="vc-insp-sync">↗ 同步成片库</button>` : ''}
          <button type="button" class="vc-btn" id="vc-insp-copy">复制节点内容</button>
          <button type="button" class="vc-btn danger" id="vc-insp-delete" style="margin-left:auto;">删除节点</button>
        </div>
      </aside>
    `;
  }

  function render() {
    if (!hostEl) return;
    const project = getActiveProject();
    if (!project) {
      hostEl.innerHTML = `
        <div class="panel">
          <div class="vc-toolbar">
            <div>
              <strong>暂无视频生产画布项目</strong>
              <div style="font-size:12.5px;color:#52695b;">严格遵循「先文案 → 再图片 → 再视频」工作流，点击右侧新建第一个画布流程。</div>
            </div>
            <div class="vc-toolbar-right">
              <button type="button" class="vc-btn primary" id="vc-new-btn">+ 新建画布流程</button>
            </div>
          </div>
        </div>
      `;
      hostEl.querySelector('#vc-new-btn').onclick = () => ensureDialogs().newDialog.showModal();
      return;
    }

    const isHydratingFull = project._summary === true && mounted && !fullProjectFailedIds.has(project.id);
    if (isHydratingFull && !fullProjectInflight.has(project.id)) {
      void ensureFullCanvasProject(project.id).then(full => {
        if (full && full._summary !== true && activeProjectId === full.id) {
          selectedNodeId = getVisibleProductionNodes(full)[0]?.id || '';
          fitCanvas(full);
          render();
        }
      });
    }

    const visNodes = getVisibleProductionNodes(project);
    const selectedNode = visNodes.find(n => n.id === selectedNodeId) || null;
    const g = project.gates || {};
    const imgLocked = !g.scriptApproved;
    const vidLocked = !g.scriptApproved || !g.imagesApproved;
    const sliceRule = globalThis.ProcessingUtils?.computeSliceRule
      ? globalThis.ProcessingUtils.computeSliceRule(project?.sliceSpec?.totalDurationSec || 30)
      : { sliceSec: 5, totalDurationSec: 30, label: '5秒/镜' };
    const scriptRows = Array.isArray(project.scriptTable) ? project.scriptTable : [];
    const scriptCount = Array.isArray(project.scriptTable) ? project.scriptTable.length : Number(project.scriptTableCount || 0);
    const prodNodesDisplayCount = visNodes.length || Number(project.nodesCount || 0);
    const safeLayerProject = project._summary === true ? { ...project } : project;
    const castText = project?.characterSpec?.mode === 'dual' ? '双人对话（独立嘴型）' : '单人旁白（沉稳男声）';
    const audioText = project?.audioTrackMode === 'per_shot' ? '分镜配音' : '整条完整音轨直出';

    hostEl.innerHTML = `
      <div class="vc-shell">
        <div class="vc-toolbar">
          <div class="vc-toolbar-left">
            <select class="vc-project-select" id="vc-project-select" aria-label="切换视频画布项目">
              ${projects.map(p => `<option value="${esc(p.id)}" ${p.id === project.id ? 'selected' : ''}>${esc(p.workDate || '')} · ${esc(p.title)}</option>`).join('')}
            </select>
            <button type="button" class="vc-btn" id="vc-new-btn">+ 新建流程</button>
            <button type="button" class="vc-btn danger" id="vc-del-project-btn">删除流程</button>
            ${dirty ? '<span class="vc-dirty-pill">有未保存改动</span>' : ''}
          </div>
          <div class="vc-toolbar-right">
            <button type="button" class="vc-btn" id="vc-zoom-out" title="缩小">－</button>
            <span id="vc-zoom-label" style="font-size:12px;font-weight:700;min-width:42px;text-align:center;">${Math.round(zoom * 100)}%</span>
            <button type="button" class="vc-btn" id="vc-zoom-in" title="放大">＋</button>
            <button type="button" class="vc-btn" id="vc-fit-btn">适应画布</button>
            <button type="button" class="vc-btn" id="vc-arrange-btn">自动整理</button>
            <button type="button" class="vc-btn" id="vc-add-img-btn">+ 锁图节点</button>
            <button type="button" class="vc-btn" id="vc-add-clip-btn">+ 视频切片</button>
            <button type="button" class="vc-btn" id="vc-pick-voice-btn">🎙️ 音色选择</button>
            <button type="button" class="vc-btn" id="vc-pick-bgm-btn">🎵 音乐选择</button>
            <button type="button" class="vc-btn" id="vc-copy-all-btn">复制出片指令</button>
            <button type="button" class="vc-btn primary" id="vc-save-btn">${saving ? '保存中…' : '保存画布'}</button>
          </div>
        </div>

        <div class="vc-gates-bar">
          <div class="vc-gates-steps">
            <button type="button" class="vc-gate-pill" id="vc-gate-script" data-approved="${Boolean(g.scriptApproved)}" title="前往剧本加工厂查看或编辑 6 板块剧本">
              <span>${g.scriptApproved ? '✅' : '⏳'}</span> ${g.scriptApproved ? '剧本已定稿（交接包）' : '剧本待定稿（去剧本加工厂 ↗）'}
            </button>
            <span class="vc-gate-arrow">→</span>
            <button type="button" class="vc-gate-pill" id="vc-gate-image" data-approved="${Boolean(g.imagesApproved)}" data-locked="${imgLocked}">
              <span>${g.imagesApproved ? '✅' : imgLocked ? '🔒' : '①'}</span> 图片锁图定稿（Gemini 1:1）
            </button>
            <span class="vc-gate-arrow">→</span>
            <button type="button" class="vc-gate-pill" id="vc-gate-video" data-approved="${Boolean(g.videoReady)}" data-locked="${vidLocked}">
              <span>${g.videoReady ? '✅' : vidLocked ? '🔒' : '②'}</span> 视频短切片出片（Google Flow ≤15s）
            </button>
            <span class="vc-gate-arrow">→</span>
            <span class="vc-gate-pill" data-approved="${Boolean(project.linkedVideoId || project.queueStatus === 'completed')}">
              <span>${project.linkedVideoId ? '✅' : '③'}</span> 终混预览
            </span>
          </div>
          <div class="vc-gates-meta">
            <span>生产节点 ${prodNodesDisplayCount} 个</span>
            <span class="vp-mono-pill">🎙️ ${esc(project.voiceTrack?.name || '固定男声 · 精英青年-beta')}</span>
            <span class="vp-mono-pill">🎵 ${esc(project.bgmTrack?.title || '未选音乐')}</span>
            ${project.linkedVideoId ? `<span class="vp-mono-pill">关联片号：${esc(project.linkedVideoId)}</span>` : ''}
          </div>
        </div>

        <div class="vc-workspace ${selectedNode ? 'has-inspector' : ''}">
          <div class="vc-viewport" id="vc-viewport">
            <div class="vc-stage" id="vc-stage">
              <svg class="vc-edges" id="vc-edges-svg" width="2600" height="1500">
                <defs>
                  <marker id="vc-arrow-green" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                    <path d="M0,1 L7,4 L0,7 Z" fill="#2f8550"></path>
                  </marker>
                  <marker id="vc-arrow-blue" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                    <path d="M0,1 L7,4 L0,7 Z" fill="#2563eb"></path>
                  </marker>
                  <marker id="vc-arrow-gray" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                    <path d="M0,1 L7,4 L0,7 Z" fill="#9ca3af"></path>
                  </marker>
                </defs>
                ${renderEdgePaths(project)}
              </svg>
              ${visNodes.map(node => `
                <article class="vc-node ${selectedNodeId === node.id ? 'is-selected' : ''}"
                  data-node-id="${esc(node.id)}"
                  data-kind="${esc(node.kind)}"
                  style="left:${Math.round(node.x)}px;top:${Math.round(node.y)}px;">
                  <span class="vc-port vc-port-in" aria-hidden="true"></span>
                  ${node.kind !== 'final' ? '<span class="vc-port vc-port-out" aria-hidden="true"></span>' : ''}
                  <div class="vc-node-head" data-vc-drag="${esc(node.id)}">
                    <span class="vc-kind-badge">${esc(KIND_LABELS[node.kind] || node.kind)}</span>
                    <span class="vc-status-pill" data-status="${esc(node.status)}">${esc(node.status)}</span>
                  </div>
                  <div class="vc-node-body">
                    <h4 class="vc-node-title">${esc(node.title)}</h4>
                    ${renderNodeBody(project, node)}
                  </div>
                </article>
              `).join('')}
            </div>
            <div class="vc-hud">${isHydratingFull ? '⏳ 正在按需加载完整画布节点与分镜详情…' : '专注 Stage 2 视频生产（04 锁图 → 05 短切片 → 08-10 终混预览）· 拖拽节点调整位置 · 滚轮缩放'}</div>
          </div>
          ${renderInspector(project, selectedNode)}
        </div>

        <section class="vc-handoff-readonly vc-grid-canvas-section" id="vc-grid-canvas-host" aria-label="多宫格提示词图画布">
          ${globalThis.ScriptLayersStudio?.renderStoryboardCanvasHtml ? globalThis.ScriptLayersStudio.renderStoryboardCanvasHtml(safeLayerProject) : ''}
        </section>

        <section class="vc-handoff-readonly" id="vc-handoff-readonly">
          <div class="vc-handoff-head">
            <div>
              <h3>✅ 定稿剧本交接包（只读参考 · 背景/动效双层分离）</h3>
              <p>切片规格：<b>${esc(project?.sliceSpec?.label || `${sliceRule.sliceSec}秒/镜（硬上限≤15s）`)}</b> · 共 <b>${scriptCount}</b> 镜 · 人物：<b>${esc(castText)}</b> · 音轨：<b>${esc(audioText)}</b>${project.handoffJsonPath ? ` · <code>${esc(project.handoffJsonPath)}</code>` : ''}</p>
            </div>
            <button type="button" class="vc-btn primary" id="vc-goto-script-editor">去剧本加工厂编辑剧本 ↗</button>
          </div>
          ${globalThis.ScriptLayersStudio?.renderCompactSummary ? globalThis.ScriptLayersStudio.renderCompactSummary(safeLayerProject) : ''}
          <div class="vc-handoff-shots">
            ${scriptRows.length ? scriptRows.map((row, idx) => {
              const shotNo = row.shotNo || `S${String(idx + 1).padStart(2, '0')}`;
              const bgDesc = row.bgDesc || row.backgroundLayer?.desc || row.sceneDesc || '按锁图参考帧执行场景生成';
              const bgSec = row.bgCarouselSec || row.backgroundLayer?.carouselSec || project.layerPrioritySpec?.carouselIntervalSec || 3.5;
              const motPri = row.motionPriority || row.motionLayer?.priority || project.layerPrioritySpec?.motionPriority || 'P0';
              const motHier = row.motionHierarchy || row.motionLayer?.hierarchy || '';
              const uiMotion = row.uiMotionDesc || row.motionDesc || row.motionLayer?.desc || '由上及下 UI 弹簧动效';
              const copyPrompt = row.combinedPrompt || `【${shotNo} ${row.duration || ''} | ${row.shotScale || row.frameRatioDesc || '70%主场景'}】[背景层(${bgSec}s轮播)] ${bgDesc}；[动效层-${motPri}] ${motHier ? `${motHier} · ` : ''}${uiMotion}；[口播(${row.speakerRole || '旁白'})] ${row.line || ''}`;
              return `
                <article class="vc-handoff-shot-card">
                  <div class="vc-handoff-shot-top">
                    <strong>${esc(shotNo)} · ${esc(row.duration || '')}</strong>
                    <span>${esc(row.shotScale || row.frameRatioDesc || '70%主场景')} · 背景${esc(String(bgSec))}s · 动效${esc(motPri)}</span>
                  </div>
                  <p class="vc-handoff-shot-scene">${esc(bgDesc)}</p>
                  ${row.line ? `<p class="vc-handoff-shot-line">🎙️ ${esc(row.speakerRole || '旁白')}：${esc(row.line)}</p>` : ''}
                  <div class="vc-handoff-shot-foot">
                    <small>${esc(motHier ? `[${motPri}] ${motHier} · ${uiMotion}` : uiMotion)}</small>
                    <button type="button" class="vc-btn" data-vc-copy-shot="${idx}" data-vc-prompt="${esc(copyPrompt)}">复制生图/Flow提示词</button>
                  </div>
                </article>
              `;
            }).join('') : '<div class="vc-handoff-empty">暂无分镜明细，点击右上角「去剧本加工厂编辑剧本 ↗」完成 6 板块定稿。</div>'}
          </div>
        </section>
      </div>
    `;

    updateStageTransform();
    bindEvents(project, selectedNode);
  }

  function bindEvents(project, selectedNode) {
    hostEl.querySelector('#vc-project-select').onchange = async event => {
      activeProjectId = event.target.value;
      let next = getActiveProject();
      if (next && next._summary === true) {
        next = (await ensureFullCanvasProject(next.id)) || next;
      }
      selectedNodeId = getVisibleProductionNodes(next)[0]?.id || '';
      fitCanvas(next);
      render();
    };
    hostEl.querySelector('#vc-new-btn').onclick = () => ensureDialogs().newDialog.showModal();
    hostEl.querySelector('#vc-del-project-btn').onclick = async () => {
      if (!confirm(`确定删除画布流程「${project.title}」？`)) return;
      try {
        const res = await fetch('/api/canvas/projects/' + encodeURIComponent(project.id), {
          method: 'DELETE',
          headers: {
            'x-workspace-id': globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001'
          }
        });
        if (res.ok || res.status === 404) {
          projects = projects.filter(p => p.id !== project.id);
          activeProjectId = projects[0]?.id || '';
          selectedNodeId = projects[0]?.nodes?.[0]?.id || '';
          dirty = false;
          toast('已删除画布流程');
          render();
        }
      } catch {
        toast('删除画布失败');
      }
    };

    hostEl.querySelector('#vc-zoom-out').onclick = () => { zoom = Math.max(0.4, +(zoom - 0.1).toFixed(2)); updateStageTransform(); };
    hostEl.querySelector('#vc-zoom-in').onclick = () => { zoom = Math.min(1.4, +(zoom + 0.1).toFixed(2)); updateStageTransform(); };
    hostEl.querySelector('#vc-fit-btn').onclick = () => { fitCanvas(project); updateStageTransform(); };
    hostEl.querySelector('#vc-arrange-btn').onclick = () => { autoArrangeNodes(project); fitCanvas(project); render(); };
    hostEl.querySelector('#vc-save-btn').onclick = () => void saveActiveProject(false);
    hostEl.querySelector('#vc-copy-all-btn').onclick = () => void copyText(buildAgentWorkflowMarkdown(project), '已复制完整画布流程指令');

    const gridHost = hostEl.querySelector('#vc-grid-canvas-host');
    if (gridHost && globalThis.ScriptLayersStudio?.bindStoryboardCanvasEvents) {
      globalThis.ScriptLayersStudio.bindStoryboardCanvasEvents(gridHost, project, {
        onChange: () => { dirty = true; },
        onToast: msg => toast(msg),
        onRerender: () => render()
      });
    }

    hostEl.querySelector('#vc-goto-script-editor')?.addEventListener('click', () => {
      if (globalThis.ProcessingCenter?.openScriptEditor) {
        globalThis.ProcessingCenter.openScriptEditor(project.id);
      } else {
        document.querySelector('aside .nav[data-view="script-factory"]')?.click();
      }
    });
    hostEl.querySelectorAll('[data-vc-copy-shot]').forEach(btn => {
      btn.addEventListener('click', () => {
        const promptText = btn.dataset.vcPrompt || '';
        void copyText(promptText, '已复制该镜生图/Flow提示词');
      });
    });

    hostEl.querySelector('#vc-add-img-btn').onclick = () => {
      if (!Array.isArray(project.nodes)) project.nodes = [];
      if (!Array.isArray(project.edges)) project.edges = [];
      const imgCount = project.nodes.filter(n => n.kind === 'image').length;
      const newId = `${project.id}-img-${Date.now().toString(36).slice(-4)}`;
      const scriptNode = project.nodes.find(n => n.kind === 'script');
      const newNode = {
        id: newId,
        kind: 'image',
        title: `② 关键帧图片 ${imgCount + 1}`,
        status: project.gates?.scriptApproved ? '待定稿' : '已锁定',
        x: COLUMN_X.image,
        y: 36 + imgCount * 356,
        frameRole: '关键帧',
        driveId: '',
        imageUrl: '',
        prompt: '',
        qaChecks: { overlay: false, grayscale: false, noFloatingHands: false }
      };
      project.nodes.push(newNode);
      if (scriptNode) project.edges.push({ id: `e-${Date.now().toString(36).slice(-4)}`, from: scriptNode.id, to: newId });
      selectedNodeId = newId;
      dirty = true;
      render();
    };

    hostEl.querySelector('#vc-pick-voice-btn').onclick = () => {
      if (!globalThis.ProcessingCenter?.openVoicePicker) {
        toast('音色库组件尚未就绪，请先切换到视频加工厂');
        return;
      }
      globalThis.ProcessingCenter.openVoicePicker({
        title: project.title,
        currentVoice: project.voiceTrack || null,
        onSelect: async voice => {
          project.voiceTrack = voice;
          project.voiceSpec = voice ? `MiniMax ${voice.pinned ? '固定男声 ' : ''}${voice.id}（${voice.name}）· ${voice.speed || 1.14}x` : '';
          dirty = true;
          render();
          toast(voice ? `已选配音色：${voice.name}（请点击保存画布持久化）` : '已清除画布音色');
        }
      });
    };

    hostEl.querySelector('#vc-pick-bgm-btn').onclick = () => {
      if (!globalThis.ProcessingCenter?.openBgmPicker) {
        toast('音乐库组件尚未就绪，请先切换到视频加工厂');
        return;
      }
      globalThis.ProcessingCenter.openBgmPicker({
        title: project.title,
        currentTrack: project.bgmTrack || null,
        onSelect: async track => {
          project.bgmTrack = track;
          dirty = true;
          render();
          toast(track ? `已选配音乐：${track.title}（请点击保存画布持久化）` : '已清除画布音乐');
        }
      });
    };

    hostEl.querySelector('#vc-add-clip-btn').onclick = () => {
      if (!Array.isArray(project.nodes)) project.nodes = [];
      if (!Array.isArray(project.edges)) project.edges = [];
      const clipCount = project.nodes.filter(n => n.kind === 'clip').length;
      const newId = `${project.id}-clip-${Date.now().toString(36).slice(-4)}`;
      const lastImg = [...project.nodes].reverse().find(n => n.kind === 'image');
      const finalNode = project.nodes.find(n => n.kind === 'final');
      const newNode = {
        id: newId,
        kind: 'clip',
        title: `③ Google Flow 镜头 ${clipCount + 1}`,
        status: project.gates?.imagesApproved ? '待生成' : '已锁定',
        x: COLUMN_X.clip,
        y: 80 + clipCount * 356,
        frameRange: '首帧 → 尾帧',
        modelSpec: `Google Flow Frames to Video · Veo Fast · ${project.aspect || '9:16'}`,
        driveId: '',
        videoUrl: '',
        downloadUrl: '',
        coverUrl: '',
        prompt: ''
      };
      project.nodes.push(newNode);
      if (lastImg) project.edges.push({ id: `e1-${Date.now().toString(36).slice(-4)}`, from: lastImg.id, to: newId });
      if (finalNode) project.edges.push({ id: `e2-${Date.now().toString(36).slice(-4)}`, from: newId, to: finalNode.id });
      selectedNodeId = newId;
      dirty = true;
      render();
    };

    hostEl.querySelector('#vc-gate-script').onclick = () => {
      if (globalThis.ProcessingCenter?.openScriptEditor) {
        globalThis.ProcessingCenter.openScriptEditor(project.id);
      } else {
        document.querySelector('aside .nav[data-view="script-factory"]')?.click();
      }
    };

    hostEl.querySelector('#vc-gate-image').onclick = () => {
      if (!project.gates.scriptApproved) {
        toast('请先审核并锁定阶段 ①「文案定稿」，再进入图片定稿');
        return;
      }
      project.gates.imagesApproved = !project.gates.imagesApproved;
      if (!project.gates.imagesApproved) project.gates.videoReady = false;
      dirty = true;
      render();
    };

    hostEl.querySelector('#vc-gate-video').onclick = () => {
      if (!project.gates.scriptApproved || !project.gates.imagesApproved) {
        toast('请先完成阶段 ②「图片定稿」，再解锁 Google Flow 生视频');
        return;
      }
      project.gates.videoReady = !project.gates.videoReady;
      dirty = true;
      render();
    };

    hostEl.querySelectorAll('[data-vc-preview]').forEach(btn => {
      btn.onclick = event => {
        event.stopPropagation();
        const node = (project.nodes || []).find(n => n.id === btn.dataset.vcPreview);
        if (node) openMediaLightbox(node);
      };
    });

    hostEl.querySelectorAll('[data-vc-sync-gallery]').forEach(btn => {
      btn.onclick = event => {
        event.stopPropagation();
        const node = (project.nodes || []).find(n => n.id === btn.dataset.vcSyncGallery);
        if (node) void syncFinalToGallery(project, node);
      };
    });

    const viewport = hostEl.querySelector('#vc-viewport');
    viewport.addEventListener('wheel', event => {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.07 : -0.07;
      zoom = Math.max(0.4, Math.min(1.45, +(zoom + delta).toFixed(2)));
      updateStageTransform();
    }, { passive: false });

    viewport.addEventListener('pointerdown', event => {
      if (event.target.closest('.vc-node')) return;
      const startX = event.clientX;
      const startY = event.clientY;
      const origPanX = panX;
      const origPanY = panY;
      viewport.classList.add('is-panning');
      const onMove = ev => {
        panX = origPanX + (ev.clientX - startX);
        panY = origPanY + (ev.clientY - startY);
        updateStageTransform();
      };
      const onUp = () => {
        viewport.classList.remove('is-panning');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    hostEl.querySelectorAll('.vc-node').forEach(card => {
      const nodeId = card.dataset.nodeId;
      card.addEventListener('click', event => {
        if (event.target.closest('button')) return;
        if (selectedNodeId !== nodeId) {
          selectedNodeId = nodeId;
          render();
        }
      });
      const dragHandle = card.querySelector('[data-vc-drag]');
      dragHandle?.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.stopPropagation();
        const node = (project.nodes || []).find(n => n.id === nodeId);
        if (!node) return;
        const startX = event.clientX;
        const startY = event.clientY;
        const origX = node.x;
        const origY = node.y;
        let moved = false;
        const onMove = ev => {
          const dx = (ev.clientX - startX) / zoom;
          const dy = (ev.clientY - startY) / zoom;
          if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
          node.x = Math.max(10, Math.round(origX + dx));
          node.y = Math.max(10, Math.round(origY + dy));
          card.style.left = node.x + 'px';
          card.style.top = node.y + 'px';
          const svg = hostEl.querySelector('#vc-edges-svg');
          if (svg) {
            svg.querySelectorAll('path.vc-edge-path').forEach(p => p.remove());
            svg.insertAdjacentHTML('beforeend', renderEdgePaths(project));
          }
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          if (moved) {
            dirty = true;
            selectedNodeId = nodeId;
            render();
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });

    if (selectedNode) {
      hostEl.querySelector('#vc-inspector-close').onclick = () => { selectedNodeId = ''; render(); };
      hostEl.querySelector('#vc-node-status').onchange = event => {
        const nextStatus = event.target.value;
        if (selectedNode.kind === 'image' && nextStatus === '已定稿' && !project.gates?.scriptApproved) {
          toast('请先完成阶段 ① 文案定稿，再定稿关键帧图片');
          event.target.value = selectedNode.status;
          return;
        }
        if ((selectedNode.kind === 'clip' || selectedNode.kind === 'final') && (nextStatus === '已生成' || nextStatus === '已交付') && !project.gates?.imagesApproved) {
          toast('请先完成阶段 ② 图片定稿，再推进 Google Flow 视频生成');
          event.target.value = selectedNode.status;
          return;
        }
        selectedNode.status = nextStatus;
        dirty = true;
        render();
      };
      hostEl.querySelectorAll('[data-vc-field]').forEach(el => {
        el.oninput = () => {
          const field = el.dataset.vcField;
          selectedNode[field] = el.type === 'number' ? Number(el.value || 1) : el.value;
          dirty = true;
        };
      });
      hostEl.querySelectorAll('[data-vc-qa]').forEach(chk => {
        chk.onchange = () => {
          if (!selectedNode.qaChecks) selectedNode.qaChecks = {};
          selectedNode.qaChecks[chk.dataset.vcQa] = chk.checked;
          dirty = true;
          render();
        };
      });
      const driveImgIn = hostEl.querySelector('#vc-drive-img-input');
      if (driveImgIn) {
        driveImgIn.oninput = () => {
          const res = driveImageUrls(driveImgIn.value);
          selectedNode.driveId = res.driveId;
          selectedNode.imageUrl = res.primary;
          dirty = true;
        };
      }
      const driveVidIn = hostEl.querySelector('#vc-drive-vid-input');
      if (driveVidIn) {
        driveVidIn.oninput = () => {
          const res = driveVideoUrls(driveVidIn.value);
          selectedNode.driveId = res.driveId;
          selectedNode.videoUrl = res.previewUrl;
          selectedNode.downloadUrl = res.downloadUrl;
          dirty = true;
        };
      }
      const driveCovIn = hostEl.querySelector('#vc-drive-cov-input');
      if (driveCovIn) {
        driveCovIn.oninput = () => {
          const res = driveImageUrls(driveCovIn.value);
          selectedNode.coverDriveId = res.driveId;
          selectedNode.coverUrl = res.primary;
          dirty = true;
        };
      }
      hostEl.querySelector('#vc-insp-preview')?.addEventListener('click', () => openMediaLightbox(selectedNode));
      hostEl.querySelector('#vc-insp-sync')?.addEventListener('click', () => void syncFinalToGallery(project, selectedNode));
      hostEl.querySelector('#vc-insp-copy').onclick = () => {
        const text = selectedNode.prompt || selectedNode.scriptContent || selectedNode.douyinPackage || selectedNode.title;
        void copyText(text, '已复制当前节点内容');
      };
      hostEl.querySelector('#vc-insp-delete').onclick = () => {
        if (!confirm(`确定移除节点「${selectedNode.title}」？`)) return;
        project.nodes = project.nodes.filter(n => n.id !== selectedNode.id);
        project.edges = (project.edges || []).filter(e => e.from !== selectedNode.id && e.to !== selectedNode.id);
        selectedNodeId = project.nodes[0]?.id || '';
        dirty = true;
        render();
      };
    }
  }

  function normalizeProjectNodes(project) {
    if (!project || !Array.isArray(project.nodes)) return project;
    const typeToKind = { script: 'script', image: 'image', video: 'clip', clip: 'clip', brief: 'brief', final: 'final' };
    project.nodes = project.nodes.map((n, idx) => {
      if (n.kind) return n;
      const kind = typeToKind[n.type] || 'final';
      const x = Number.isFinite(Number(n.x)) ? Number(n.x) : (COLUMN_X[kind] ?? (44 + idx * 320));
      const y = Number.isFinite(Number(n.y)) ? Number(n.y) : 60;
      const prompt = n.prompt || n.data?.prompt || '';
      const imageUrl = n.imageUrl || n.data?.imageUrl || '';
      return {
        ...n,
        kind,
        x,
        y,
        status: n.status || '待定稿',
        prompt,
        imageUrl
      };
    });
    return project;
  }

  async function loadProjects(force = false) {
    if (loaded && !force) return;
    try {
      const res = await fetch('/api/canvas/projects?summary=1', {
        cache: 'no-store',
        headers: {
          'x-workspace-id': globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001'
        }
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.projects)) {
        projects = data.projects.map(normalizeProjectNodes);
        fullProjectFailedIds.clear();
        if (!activeProjectId || !projects.some(p => p.id === activeProjectId)) {
          activeProjectId = projects[0]?.id || '';
        }
        let active = getActiveProject();
        if (mounted && active && active._summary === true) {
          active = (await ensureFullCanvasProject(active.id)) || active;
        }
        const activeNodes = Array.isArray(active?.nodes) ? active.nodes : [];
        if (active && activeNodes.length && (!selectedNodeId || !activeNodes.some(n => n.id === selectedNodeId))) {
          selectedNodeId = activeNodes[1]?.id || activeNodes[0]?.id || '';
        }
        if (active) fitCanvas(active);
        loaded = true;
      }
    } catch {
      /* Ignore offline fallback. */
    }
    render();
  }

  async function mount(container, opts = {}) {
    if (hostEl === container && mounted) {
      if (opts.onSynced) onSyncedCallback = opts.onSynced;
      return;
    }
    hostEl = container;
    mounted = true;
    if (opts.onSynced) onSyncedCallback = opts.onSynced;
    if (!loaded) {
      hostEl.innerHTML = '<div class="panel"><p role="status">正在载入视频生产画布…</p></div>';
      await loadProjects(true);
    } else {
      const active = getActiveProject();
      if (active && active._summary === true) {
        const full = await ensureFullCanvasProject(active.id);
        if (full && full._summary !== true) {
          selectedNodeId = getVisibleProductionNodes(full)[0]?.id || '';
          fitCanvas(full);
        }
      }
      render();
    }
  }

  async function openProjectById(projectId) {
    await loadProjects(!loaded);
    let existing = projects.find(p => p.id === projectId);
    if (!existing) {
      existing = await ensureFullCanvasProject(projectId);
    } else if (existing._summary === true) {
      existing = (await ensureFullCanvasProject(existing.id)) || existing;
    }
    if (!existing) return false;
    activeProjectId = existing.id;
    selectedNodeId = getVisibleProductionNodes(existing)[0]?.id || '';
    fitCanvas(existing);
    render();
    return true;
  }

  async function openProjectByVideo(video) {
    await loadProjects(!loaded);
    let existing = projects.find(p => p.linkedVideoId === video.id);
    if (existing) {
      if (existing._summary === true) {
        existing = (await ensureFullCanvasProject(existing.id)) || existing;
      }
      activeProjectId = existing.id;
      selectedNodeId = getVisibleProductionNodes(existing)[0]?.id || '';
      fitCanvas(existing);
      render();
      return;
    }
    const created = createEmptyTemplate({
      title: video.title,
      workDate: video.workDate || todayBeijingYMD(),
      groupName: video.groupName || '成片',
      linkedVideoId: video.id,
      videoUrl: video.videoUrl || '',
      downloadUrl: video.downloadUrl || '',
      coverUrl: video.coverUrl || '',
      douyinPackage: [video.douyinTitle, video.douyinBody, video.douyinTags].filter(Boolean).join('\n\n'),
      xhsPackage: [video.xhsTitle, video.xhsBody, video.xhsTags].filter(Boolean).join('\n\n')
    });
    projects.unshift(created);
    activeProjectId = created.id;
    selectedNodeId = getVisibleProductionNodes(created)[0]?.id || '';
    dirty = true;
    fitCanvas(created);
    render();
    toast(`已为 ${video.id} 创建生产画布草稿（点击「保存画布」入库）`);
  }

  globalThis.VideoCanvas = {
    mount,
    reload: () => loadProjects(true),
    openProjectById,
    openProjectByVideo,
    ensureFullCanvasProject,
    createEmptyTemplate,
    getProjects: () => projects
  };
})();
