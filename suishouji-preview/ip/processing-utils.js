(() => {
  const STEPS = [
    { key: 'queued', phase: 'stage1', shortName: '入队', shortLabel: '01 入队排期', label: '01 · 剧本入队与时长切片定档', desc: '竞品对标入队，锁定 ≤15s 短切片与整条音轨模式', defaultModel: '排队调度', defaultApi: '无消耗', apiShort: '待启动', billingTag: '0 消耗', pct: 0 },
    { key: 'deconstruct', phase: 'stage1', shortName: '拉片', shortLabel: '02 每3s截帧拉片', label: '02 · 0积分每3秒抽帧拆镜', desc: '每 3 秒截取对标画面参考帧，拆出构图比例、远近景与 UI 动效', defaultModel: 'ffprobe 0积分', defaultApi: 'local://ffprobe-0credit', apiShort: '每3s截帧', billingTag: '0 消耗', pct: 10 },
    { key: 'script', phase: 'stage1', shortName: '剧本', shortLabel: '03 6板块剧本表', label: '03 · 6板块Excel剧本与自适应切片', desc: '焊死6板块(画面比例裁剪/截图/文字/口播嘴型/音乐/由上及下动效)+3s/5s/10s切片', defaultModel: 'Gemini 2.5 Pro', defaultApi: 'POST generativelanguage.googleapis.com', apiShort: '6板块剧本', billingTag: 'Token', pct: 20 },
    { key: 'image', phase: 'stage2', shortName: '宫格图', shortLabel: '04 宫格分镜锁图', label: '04 · 九宫格/十五宫格分镜与锁图', desc: '紧接剧本生成 9/15 宫格分镜图并锁死 A-F+R Roll 首尾关键帧，防发散', defaultModel: 'Gemini 2.5 Flash Image', defaultApi: 'POST generativelanguage.googleapis.com/v1beta', apiShort: '9/15宫格锁图', billingTag: 'Ultra 额度', pct: 35 },
    { key: 'video', phase: 'stage2', shortName: '出片', shortLabel: '05 Flow/60FPS', label: '05 · Flow ≤15s切片生视频 / 60FPS', desc: '严格按 3s/5s/10s(≤15s)切片图生视频拼接 + 由上及下 UI 动效', defaultModel: 'Veo 3.1 Fast', defaultApi: 'POST labs.google/fx/tools/flow', apiShort: 'Google Flow', billingTag: 'Ultra 额度', pct: 50 },
    { key: 'voice', phase: 'stage2', shortName: '配音', shortLabel: '06 整条连贯音轨', label: '06 · 整条连贯音轨直出', desc: 'MiniMax 沉稳男声（male-qn-jingying-jingpin）整条连贯音轨直出，视频对齐音轨', defaultModel: 'MiniMax speech-2.8-turbo', defaultApi: 'POST api.minimaxi.com/v1/t2a_v2', apiShort: '整条音轨', billingTag: 'TTS 消耗', pct: 65 },
    { key: 'bgm', phase: 'stage2', shortName: 'BGM', shortLabel: '07 BGM 选曲', label: '07 · 2000首轻音乐库选曲', desc: '从 2,000 首免费 CC 轻音乐/抖音风库匹配专属 BGM', defaultModel: '2000首免费轻音乐', defaultApi: 'GET /api/bgm/library', apiShort: 'CC 轻音乐库', billingTag: '0 消耗', pct: 75 },
    { key: 'post', phase: 'stage2', shortName: '混剪', shortLabel: '08 终混合成', label: '08 · 终混合成 (-14.8 LUFS)', desc: '安全区单行字幕 + 人声 BGM 对齐 + -14.8 LUFS 终混', defaultModel: 'FFmpeg -14.8 LUFS', defaultApi: 'local://ffmpeg-remotion', apiShort: '本地终混', billingTag: '0 消耗', pct: 85 },
    { key: 'qa', phase: 'stage2', shortName: '质检', shortLabel: '09 封面与盲审', label: '09 · 9:16 封面与盲审(≥88)', desc: 'guizang 9:16 封面 + ROI 检测 + 盲审<88打回重修', defaultModel: 'ROI + 盲审≥88', defaultApi: 'local://video-qa-gate', apiShort: '盲审<88打回', billingTag: '质量闸门', pct: 95 },
    { key: 'done', phase: 'stage2', shortName: '样片审核', shortLabel: '10 送入样片审核', label: '10 · 已直出样片审核', desc: '已同步 Drive 20 TB + 边缘流，送入「样片审核」审定后进「成片待发布」', defaultModel: 'Google Drive', defaultApi: 'POST /api/media/videos', apiShort: '样片审核', billingTag: '已完成', pct: 100 }
  ];

  const GRAPHIC_STEPS = [
    { key: 'queued', phase: 'stage1', shortName: '入队', shortLabel: '01 入队去重', label: '01 · 选题入队与笔记去重', desc: '按笔记 ID 去重，按上传顺序锁定原图列表（不丢顺序）', defaultModel: '笔记去重', defaultApi: '无消耗', apiShort: '待启动', billingTag: '0 消耗', pct: 0 },
    { key: 'deconstruct', phase: 'stage1', shortName: '拆解', shortLabel: '02 版式拆解', label: '02 · 原图版式与钩子拆解', desc: '拆解对标封面构图、字号层级与评论区承接逻辑', defaultModel: 'skill-1 拆解', defaultApi: 'local://skill-1-analyze', apiShort: '版式拆解', billingTag: '0 消耗', pct: 20 },
    { key: 'copy', phase: 'stage1', shortName: '文案', shortLabel: '03 3版裂变文案', label: '03 · 3版裂变文案（0硬广）', desc: '博主第一人称自然口吻，标题/正文/标签严禁穿插 hiCreator 防违规', defaultModel: 'Gemini 2.5 Pro', defaultApi: 'POST generativelanguage.googleapis.com', apiShort: '3版文案', billingTag: 'Token', pct: 40 },
    { key: 'image', phase: 'stage2', shortName: '配图', shortLabel: '04 3:4配图排版', label: '04 · 3:4 配图与像素校验', desc: '批量生成/排版裂变成品图，强制核验精确 3:4 像素比例', defaultModel: 'Gemini 2.5 Flash Image', defaultApi: 'POST generativelanguage.googleapis.com/v1beta', apiShort: '3:4 配图', billingTag: 'Ultra 额度', pct: 65 },
    { key: 'excel', phase: 'stage2', shortName: '六列表', shortLabel: '05 评论与六列表', label: '05 · 评论区引导 + 六列 Excel', desc: '评论区自然穿插 hiCreator，生成精确六列 Excel（标签去品牌）', defaultModel: 'Excel 六列导出', defaultApi: 'local://excel-6col-builder', apiShort: '六列交付', billingTag: '0 消耗', pct: 85 },
    { key: 'done', phase: 'stage2', shortName: '交付', shortLabel: '06 质检交付', label: '06 · 已入图包与六列表交付', desc: '3:4 图包 + 六列 Excel 同步 Google Drive，可直接下载交付', defaultModel: 'Google Drive', defaultApi: 'POST /api/canvas/projects', apiShort: 'Drive 交付', billingTag: '已完成', pct: 100 }
  ];

  const MANDATORY_STEP_KEYS = STEPS.map(s => s.key);
  const MANDATORY_GRAPHIC_STEP_KEYS = GRAPHIC_STEPS.map(s => s.key);
  const STAGE1_STEP_KEYS = ['queued', 'deconstruct', 'script'];
  const STAGE2_STEP_KEYS = ['image', 'video', 'voice', 'bgm', 'post', 'qa', 'done'];
  const SCRIPT_FACTORY_STEP_KEYS = ['queued', 'deconstruct', 'script'];
  const VIDEO_FACTORY_STEP_KEYS = ['image', 'video', 'voice', 'bgm', 'post', 'qa', 'done'];
  const GRAPHIC_SCRIPT_STEP_KEYS = ['queued', 'deconstruct', 'copy'];
  const GRAPHIC_VIDEO_STEP_KEYS = ['image', 'excel', 'done'];
  const STAGE1_STEP_SET = new Set(STAGE1_STEP_KEYS);
  const GRAPHIC_STAGE1_SET = new Set(['queued', 'deconstruct', 'copy']);
  const PHASE_LABELS = {
    stage1: '① 编导定稿中',
    handoff_ready: '✓ 编导已定稿·待生成',
    script_preserved: '📌 剧本已保留·待精细化立项',
    stage2: '② 生成出片中',
    completed: '已出片'
  };

  const CONTENT_SERIES_PRESETS = [
    { key: 'series1_pet', label: '系列1 · 萌宠拟人品牌剧场', desc: '猫狗对话反转 · hiCreator 品牌资产' },
    { key: 'series2_anime', label: '系列2 · 真人转动漫名场面', desc: '高完播反转剧情 · 爆款引流' },
    { key: 'series3_ip', label: '系列3 · 真人口播 IP 干货', desc: '暗黑曜石专业男声 · 信任与转化' },
    { key: 'series4_workflow', label: '系列4 · AI工具/工作流实测', desc: '接入 hiCreator 前后实测 · 高客单转化' },
    { key: 'standalone', label: '独立爆款 / 图文专题', desc: '热点实验或专项图文裂变' }
  ];
  const CONTENT_SERIES_KEYS = new Set(CONTENT_SERIES_PRESETS.map(x => x.key));

  const SELECTION_TIERS = [
    { key: 'S', label: 'S 必做标杆', desc: '高转化/强对标，优先单条精做' },
    { key: 'A', label: 'A 优选排产', desc: '结构清晰，纳入精细化排期' },
    { key: 'B', label: 'B 备选观察', desc: '先保留灵感，不抢算力' },
    { key: '', label: '未评级', desc: '待人工选片评估' }
  ];
  const SELECTION_TIER_SET = new Set(['', 'S', 'A', 'B']);

  const SELECTION_DECISIONS = [
    { key: 'pending', label: '待评估' },
    { key: 'approved_script', label: '立项做剧本' },
    { key: 'preserve_script', label: '保留剧本待排' },
    { key: 'approved_video', label: '立项进出片' },
    { key: 'hold', label: '暂缓观察' }
  ];
  const SELECTION_DECISION_SET = new Set(SELECTION_DECISIONS.map(x => x.key));

  function inferSeriesKeyFromProject(project = {}) {
    const hay = `${project?.id || ''} ${project?.title || ''} ${project?.groupName || ''}`.toLowerCase();
    if (/series1|catdog|猫猫狗狗|双猫|萌宠/.test(hay)) return 'series1_pet';
    if (/series2|real2anime|转动漫|动漫反转|ktv/.test(hay)) return 'series2_anime';
    if (/series3|talkinghead|真人口播|比高|personal_ip/.test(hay)) return 'series3_ip';
    if (/series4|workflow|chatgpt|codex|deepseek|工作流|实测/.test(hay)) return 'series4_workflow';
    return '';
  }

  function normalizeSelectionBrief(raw = null, project = null) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const rawTier = String(src.tier || '').trim().toUpperCase();
    const tier = SELECTION_TIER_SET.has(rawTier) ? rawTier : '';
    const rawSeries = String(src.series || '').trim();
    const series = CONTENT_SERIES_KEYS.has(rawSeries) ? rawSeries : (inferSeriesKeyFromProject(project) || '');
    const rawDecision = String(src.decision || '').trim();
    const decision = SELECTION_DECISION_SET.has(rawDecision) ? rawDecision : 'pending';
    return {
      tier,
      series,
      hookAngle: String(src.hookAngle || '').trim().slice(0, 200),
      targetAudience: String(src.targetAudience || '').trim().slice(0, 120),
      selectionNote: String(src.selectionNote || '').trim().slice(0, 400),
      decision,
      reviewedAt: String(src.reviewedAt || '').trim().slice(0, 40)
    };
  }

  function isPreservedScriptProject(project = {}) {
    if (!project) return false;
    if (deriveQueueStatus(project) !== 'paused') return false;
    const statusText = String(project.status || '');
    const hasApprovedGate = Boolean(project?.gates?.scriptApproved);
    const hasStructuredScript = Array.isArray(project?.scriptTable) && project.scriptTable.length >= 6;
    const hasPreservedLabel = /剧本已保留|剧本已定稿|剧本已重构/.test(statusText);
    return hasApprovedGate || hasStructuredScript || hasPreservedLabel;
  }
  const STEP_MAP = new Map(STEPS.map((s, idx) => [s.key, { ...s, index: idx }]));
  const GRAPHIC_STEP_MAP = new Map(GRAPHIC_STEPS.map((s, idx) => [s.key, { ...s, index: idx }]));
  const VALID_QUEUE_STATUSES = new Set(['queued', 'processing', 'waiting_review', 'paused', 'completed']);
  const QUEUE_PRIORITY = {
    processing: 0,
    waiting_review: 1,
    queued: 2,
    paused: 3,
    completed: 4
  };
  const QUEUE_STATUS_LABELS = {
    queued: '已接单',
    processing: '进行中',
    waiting_review: '待定稿',
    paused: '已暂停',
    completed: '已完成'
  };

  const SIMPLE_FLOW_STEPS = [
    { key: 'accepted', title: '① 开始接单', view: 'processing-backlog', desc: '已接单入池' },
    { key: 'deconstruct', title: '② 开始拆解', view: 'script-factory', desc: '剧本拆解与画布' },
    { key: 'produce', title: '③ 开始制作视频', view: 'processing-center', desc: '鼓点动效 · 回 Drive 链接' }
  ];

  function deriveSimpleTaskState(project = {}) {
    const qs = deriveQueueStatus(project);
    const step = deriveStep(project);
    const phase = deriveWorkflowPhase(project);
    if (qs === 'completed') {
      return { key: 'completed', label: '已完成', flowKey: 'produce' };
    }
    if (qs === 'paused') {
      return {
        key: 'paused',
        label: phase === 'script_preserved' ? '已暂停（剧本保留）' : '已暂停',
        flowKey: STAGE1_STEP_SET.has(step) ? 'deconstruct' : 'produce'
      };
    }
    if (qs === 'queued') {
      return { key: 'accepted', label: '已接单', flowKey: 'accepted' };
    }
    if (STAGE1_STEP_SET.has(step) || GRAPHIC_STAGE1_SET.has(step) || qs === 'waiting_review') {
      return { key: 'deconstructing', label: qs === 'waiting_review' ? '已拆解待制作' : '拆解中', flowKey: 'deconstruct' };
    }
    return { key: 'producing', label: '制作中', flowKey: 'produce' };
  }

  function buildSimpleStateRecoveryPatch(targetKey, project = {}) {
    const tt = deriveTaskType(project);
    const prevGates = project?.gates && typeof project.gates === 'object' ? project.gates : {};
    if (targetKey === 'accepted') {
      return {
        queueStatus: 'queued',
        stage: 'queued',
        currentStep: 'queued',
        status: '已接单',
        runnerState: 'idle',
        dispatchMode: 'auto',
        targetRunnerId: '',
        claimedBy: '',
        claimedAlias: '',
        claimedConvId: '',
        claimedConvTitle: '',
        leaseExpiresAt: '',
        stepNote: '状态已恢复为：已接单'
      };
    }
    if (targetKey === 'deconstructing') {
      return {
        queueStatus: 'processing',
        stage: 'deconstruct',
        currentStep: 'deconstruct',
        status: '拆解中',
        runnerState: 'idle',
        dispatchMode: 'auto',
        targetRunnerId: '',
        claimedBy: '',
        claimedAlias: '',
        claimedConvId: '',
        claimedConvTitle: '',
        leaseExpiresAt: '',
        gates: { ...prevGates, scriptApproved: false },
        stepNote: '开始拆解：剧本拆解与画布生成'
      };
    }
    if (targetKey === 'producing') {
      return {
        queueStatus: 'processing',
        stage: 'image',
        currentStep: 'image',
        status: '制作中',
        runnerState: 'idle',
        dispatchMode: 'auto',
        targetRunnerId: '',
        claimedBy: '',
        claimedAlias: '',
        claimedConvId: '',
        claimedConvTitle: '',
        leaseExpiresAt: '',
        gates: { ...prevGates, scriptApproved: true },
        stepNote: '开始制作视频：匹配音乐鼓点与画布动效'
      };
    }
    if (targetKey === 'paused') {
      return {
        queueStatus: 'paused',
        status: '已暂停',
        runnerState: 'paused',
        claimedBy: '',
        leaseExpiresAt: '',
        stepNote: '状态已修改为：已暂停'
      };
    }
    return {
      queueStatus: 'completed',
      stage: 'done',
      currentStep: 'done',
      status: tt === 'graphic' ? '已交付' : '已完成',
      runnerState: 'completed',
      gates: { ...prevGates, scriptApproved: true, imagesApproved: true, videoReady: true },
      stepNote: '已完成并同步 Google Drive 链接'
    };
  }

  function matchContextBgmAndMotion(project = {}) {
    const hay = `${project.title || ''} ${project.groupName || ''} ${project.notes || ''} ${project.selectionBrief?.series || ''}`.toLowerCase();
    if (/猫|狗|萌宠|吵架|修勾|柯基|柴犬|series1_pet/.test(hay)) {
      return {
        bgmStyle: 'Lo-Fi 轻松律动',
        bpm: 96,
        beatMode: 'downbeat_cut',
        motionPreset: '弹性气泡对话 + 节拍脉冲',
        enterAnim: 'spring_drop',
        transitionFx: 'gold_sweep'
      };
    }
    if (/动漫|转动漫|反转|套路|ktv|名场面|特效|gta|series2_anime/.test(hay)) {
      return {
        bgmStyle: '抖音爆款节奏',
        bpm: 124,
        beatMode: 'high_energy',
        motionPreset: '强拍缩放冲入 + 扫光转场',
        enterAnim: 'zoom_punch',
        transitionFx: 'gold_sweep'
      };
    }
    if (/海外|达人|kol|koc|tiktok|tk|建联|出海|独立站|bd|跨境|红人/.test(hay)) {
      return {
        bgmStyle: 'Lo-Fi 轻松律动',
        bpm: 108,
        beatMode: 'downbeat_cut',
        motionPreset: '分屏对比推入 + 强拍流光高亮',
        enterAnim: 'slide_split',
        transitionFx: 'gold_sweep'
      };
    }
    if (/绘本|治愈|心理|故事|科普|哲理/.test(hay)) {
      return {
        bgmStyle: '治愈轻音乐钢琴',
        bpm: 84,
        beatMode: 'voice_first',
        motionPreset: '柔光渐显 + 缓推运镜',
        enterAnim: 'wipe_reveal',
        transitionFx: 'zoom_cut'
      };
    }
    return {
      bgmStyle: '科技极简干货',
      bpm: 112,
      beatMode: 'downbeat_cut',
      motionPreset: '双轴弹簧落入 + 鼓点微脉冲',
      enterAnim: 'spring_drop',
      transitionFx: 'gold_sweep'
    };
  }
  const CONSUMING_STEPS = new Set(['deconstruct', 'script', 'copy', 'image', 'video', 'voice', 'bgm', 'post', 'qa']);

  const BACKLOG_SCHEDULE_LIMIT = 20;
  const SCRIPT_MAX_CONCURRENCY = 5;

  function clampConcurrency(value, fallback = 3) {
    if (value === null || value === undefined || String(value).trim() === '') return fallback;
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(1, Math.min(8, Math.round(num)));
  }

  function clampScriptConcurrency(value, fallback = SCRIPT_MAX_CONCURRENCY) {
    if (value === null || value === undefined || String(value).trim() === '') return fallback;
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(1, Math.min(SCRIPT_MAX_CONCURRENCY, Math.round(num)));
  }

  function deriveTaskType(project) {
    return project?.taskType === 'graphic' ? 'graphic' : 'video';
  }

  function getStepsForProject(project) {
    return deriveTaskType(project) === 'graphic' ? GRAPHIC_STEPS : STEPS;
  }

  function deriveQueueStatus(project) {
    if (!project) return 'queued';
    if (project.stage === 'done' || project.status === '已出片' || project.status === '已交付') return 'completed';
    if (VALID_QUEUE_STATUSES.has(project.queueStatus)) return project.queueStatus;
    if (project.stage === 'queued') return 'queued';
    return 'processing';
  }

  function deriveStep(project) {
    if (!project) return 'queued';
    const tt = deriveTaskType(project);
    if (project.queueStatus === 'completed' || project.stage === 'done' || project.status === '已出片' || project.status === '已交付') return 'done';
    if (tt === 'graphic') {
      if (typeof project.currentStep === 'string' && GRAPHIC_STEP_MAP.has(project.currentStep)) return project.currentStep;
      if (typeof project.stage === 'string' && GRAPHIC_STEP_MAP.has(project.stage)) return project.stage;
      if (project.gates?.imagesApproved) return 'excel';
      if (project.gates?.scriptApproved) return 'image';
      return 'deconstruct';
    }
    if (typeof project.currentStep === 'string' && STEP_MAP.has(project.currentStep)) return project.currentStep;
    if (project.stage === 'queued') return 'queued';
    if (project.stage === 'deconstruct') return 'deconstruct';
    if (project.stage === 'brief' || project.stage === 'script') return 'script';
    if (project.stage === 'image') return 'image';
    if (project.stage === 'video') return 'video';
    if (project.stage === 'voice') return 'voice';
    if (project.stage === 'bgm') return 'bgm';
    if (project.stage === 'post') return 'post';
    if (project.stage === 'qa') return 'qa';
    if (project.gates?.videoReady) return 'post';
    if (project.gates?.imagesApproved) return 'video';
    if (project.gates?.scriptApproved) return 'image';
    return 'script';
  }

  function deriveWorkflowPhase(project) {
    if (!project) return 'stage1';
    const qs = deriveQueueStatus(project);
    const step = deriveStep(project);
    const tt = deriveTaskType(project);
    if (qs === 'completed' || step === 'done') return 'completed';
    if (isPreservedScriptProject(project)) return 'script_preserved';
    if (tt === 'graphic') {
      if (qs === 'waiting_review' && (step === 'copy' || (Boolean(project?.gates?.scriptApproved) && step === 'image'))) {
        return 'handoff_ready';
      }
      return GRAPHIC_STAGE1_SET.has(step) ? 'stage1' : 'stage2';
    }
    if (qs === 'waiting_review' && (step === 'script' || (Boolean(project?.gates?.scriptApproved) && step === 'image'))) {
      return 'handoff_ready';
    }
    if (STAGE1_STEP_SET.has(step)) return 'stage1';
    return 'stage2';
  }

  function stepMeta(step, taskType = 'video') {
    if (taskType === 'graphic') return GRAPHIC_STEP_MAP.get(step) || GRAPHIC_STEP_MAP.get('deconstruct');
    return STEP_MAP.get(step) || STEP_MAP.get('script');
  }

  function stepIndexOf(step, taskType = 'video') {
    return stepMeta(step, taskType).index;
  }

  function stepProgressPercent(step, taskType = 'video') {
    return stepMeta(step, taskType).pct;
  }

  function nextStepOf(step, taskType = 'video') {
    const list = taskType === 'graphic' ? GRAPHIC_STEPS : STEPS;
    const idx = stepIndexOf(step, taskType);
    return list[Math.min(list.length - 1, idx + 1)] || list[list.length - 1];
  }

  function extractClipModelSpec(project) {
    const clip = (project?.nodes || []).find(n => n && n.kind === 'clip' && n.modelSpec);
    return String(clip?.modelSpec || '').trim();
  }

  function resolveStepResource(project, stepKey) {
    const tt = deriveTaskType(project);
    const key = stepKey || deriveStep(project);
    const meta = stepMeta(key, tt);
    const activeStep = deriveStep(project);
    const qs = deriveQueueStatus(project);
    const isConsuming = qs === 'processing' && CONSUMING_STEPS.has(key);

    let model = meta.defaultModel;
    let api = meta.defaultApi;
    let apiShort = meta.apiShort;
    let billingTag = meta.billingTag;

    if (key === 'image') {
      const am = String(project?.activeModel || '').trim();
      if (/nano banana/i.test(am)) {
        model = 'Nano Banana 2.1';
      }
    } else if (key === 'video') {
      const spec = extractClipModelSpec(project) || String(project?.activeModel || '').trim();
      if (/蝉镜/.test(spec)) {
        model = '蝉镜数字人';
        api = 'POST api.chanjing.cc/open/v1/create_video';
        apiShort = '蝉镜 API';
        billingTag = '时长消耗';
      } else if (/seedance|libtv/i.test(spec)) {
        const match = spec.match(/Seedance[^·|+]*/i);
        model = match ? match[0].trim() : 'Seedance 2.5 Flash';
        api = 'POST libtv.ai/api/generate';
        apiShort = 'LibTV API';
        billingTag = '积分消耗';
      } else if (spec) {
        const veoMatch = spec.match(/Veo[^·|+]*/i);
        if (veoMatch) model = veoMatch[0].trim();
        else {
          const clean = spec.split(/[·|+]/).map(s => s.trim()).filter(Boolean);
          model = clean[1] || clean[0] || meta.defaultModel;
        }
      }
    } else if (key === 'voice') {
      const voiceSpec = String(project?.voiceSpec || '').trim();
      if (voiceSpec && /local|edge/i.test(voiceSpec)) {
        model = '本地免费 TTS';
        api = 'local://tts';
        apiShort = '本地 TTS';
        billingTag = '0 消耗';
      }
    } else if (key === 'bgm') {
      const bgmTitle = String(project?.bgmTrack?.title || '').trim();
      if (bgmTitle) model = bgmTitle;
    } else if (key === 'post') {
      const postSpec = String(project?.postSpec || '').trim();
      if (postSpec) model = postSpec;
    }

    if (key === activeStep) {
      const explicitModel = String(project?.activeModel || '').trim();
      const explicitApi = String(project?.activeApi || '').trim();
      if (explicitModel) model = explicitModel;
      if (explicitApi) {
        api = explicitApi;
        apiShort = explicitApi.replace(/^(?:GET|POST|PUT|DELETE)\s+/i, '').slice(0, 26);
      }
    }

    return { model, api, apiShort, billingTag, isConsuming };
  }

  function summarizeActiveConsumption(projects = []) {
    const modelMap = new Map();
    const apiMap = new Map();
    let activeCount = 0;
    let backlogCount = 0;
    let scriptFactoryCount = 0;
    let videoFactoryCount = 0;
    let completedCount = 0;

    for (const p of projects) {
      const qs = deriveQueueStatus(p);
      if (qs === 'completed') {
        completedCount += 1;
        continue;
      }
      if (qs === 'queued' || (qs === 'paused' && !isPreservedScriptProject(p))) {
        backlogCount += 1;
        continue;
      }
      const phase = deriveWorkflowPhase(p);
      if (phase === 'stage1' || phase === 'handoff_ready' || phase === 'script_preserved') scriptFactoryCount += 1;
      else videoFactoryCount += 1;
      if (qs !== 'processing') continue;

      activeCount += 1;
      const step = deriveStep(p);
      const res = resolveStepResource(p, step);
      if (res.model && res.model !== '—') {
        const prev = modelMap.get(res.model) || { name: res.model, count: 0 };
        prev.count += 1;
        modelMap.set(res.model, prev);
      }
      if (res.isConsuming && res.api && res.api !== '无消耗') {
        const prevApi = apiMap.get(res.api) || {
          api: res.api,
          apiShort: res.apiShort,
          billingTag: res.billingTag,
          count: 0
        };
        prevApi.count += 1;
        apiMap.set(res.api, prevApi);
      }
    }

    return {
      activeModels: [...modelMap.values()],
      activeApis: [...apiMap.values()],
      activeCount,
      backlogCount,
      scriptFactoryCount,
      videoFactoryCount,
      completedCount
    };
  }

  function partitionFactories(projects = []) {
    const ordered = sortQueue(projects);
    const backlog = [];
    const scriptFactory = [];
    const preservedScripts = [];
    const videoFactory = [];
    const activeVideo = [];
    const completed = [];
    for (const p of ordered) {
      const qs = deriveQueueStatus(p);
      if (qs === 'completed') {
        completed.push(p);
        videoFactory.push(p);
        continue;
      }
      if (isPreservedScriptProject(p)) {
        preservedScripts.push(p);
        scriptFactory.push(p);
        continue;
      }
      if (qs === 'queued' || qs === 'paused') {
        backlog.push(p);
        continue;
      }
      const phase = deriveWorkflowPhase(p);
      if (phase === 'stage1' || phase === 'handoff_ready') {
        scriptFactory.push(p);
      } else {
        activeVideo.push(p);
        videoFactory.push(p);
      }
    }
    return { backlog, scriptFactory, preservedScripts, videoFactory, activeVideo, completed };
  }

  function evaluateContentCompleteness(project = {}, mediaVideosById = null) {
    const brief = normalizeSelectionBrief(project?.selectionBrief, project);
    const qs = deriveQueueStatus(project);
    const linkedId = String(project?.linkedVideoId || '').trim();
    const linkedVideo = linkedId && mediaVideosById && typeof mediaVideosById.get === 'function'
      ? mediaVideosById.get(linkedId)
      : null;

    const selection = Boolean(brief.tier) && Boolean(brief.series) && (project?.embedHiCreator === true || project?.embedHiCreator === false);
    const script = Boolean(project?.gates?.scriptApproved) || (Array.isArray(project?.scriptTable) && project.scriptTable.length >= 6);
    const gridHasFrames = Array.isArray(project?.storyboardGrid?.groups) && project.storyboardGrid.groups.some(g => Boolean(g?.imageUrl) || (Array.isArray(g?.cells) && g.cells.some(c => Boolean(c?.imageUrl))));
    const visual = Boolean(project?.gates?.imagesApproved) || gridHasFrames || Boolean(project?.artifactManifest?.steps?.image?.verified);
    const sample = qs === 'completed' || Boolean(project?.gates?.videoReady) || Boolean(linkedVideo) || Boolean(linkedId);
    const vStatus = String(linkedVideo?.status || '').trim();
    const publish = ['审核通过', '已通过', '已排期', '已发布'].includes(vStatus);

    const gates = { selection, script, visual, sample, publish };
    const labels = [
      ['selection', '选片立项'],
      ['script', '6板块剧本'],
      ['visual', '分镜锁图'],
      ['sample', '成片送审'],
      ['publish', '终审排期']
    ];
    let doneCount = 0;
    const missingLabels = [];
    for (const [k, label] of labels) {
      if (gates[k]) doneCount += 1;
      else missingLabels.push(label);
    }
    return {
      doneCount,
      total: 5,
      pct: Math.round((doneCount / 5) * 100),
      gates,
      missingLabels
    };
  }

  function summarizeContentLifecycle(projects = [], mediaVideos = []) {
    const { backlog, scriptFactory, preservedScripts, activeVideo, completed } = partitionFactories(projects);
    const videosById = new Map((Array.isArray(mediaVideos) ? mediaVideos : []).filter(v => v?.id).map(v => [v.id, v]));
    let curatedSA = 0;
    let unratedBacklog = 0;
    for (const p of backlog) {
      const brief = normalizeSelectionBrief(p?.selectionBrief, p);
      if (brief.tier === 'S' || brief.tier === 'A') curatedSA += 1;
      else if (!brief.tier) unratedBacklog += 1;
    }
    let scriptActive = 0;
    let scriptHandoffReady = 0;
    for (const p of scriptFactory) {
      const phase = deriveWorkflowPhase(p);
      if (phase === 'handoff_ready') scriptHandoffReady += 1;
      else if (phase === 'stage1' && deriveQueueStatus(p) === 'processing') scriptActive += 1;
    }
    let samplePending = 0;
    let sampleRevision = 0;
    let sampleApproved = 0;
    let publishScheduled = 0;
    let published = 0;
    for (const v of Array.isArray(mediaVideos) ? mediaVideos : []) {
      const st = String(v?.status || '待审片').trim();
      if (st === '已淘汰') continue;
      if (st === '已发布') published += 1;
      else if (st === '已排期') publishScheduled += 1;
      else if (st === '审核通过' || st === '已通过') sampleApproved += 1;
      else if (st === '需修改') sampleRevision += 1;
      else samplePending += 1;
    }
    const activeSet = projects.filter(p => String(p?.status || '') !== '已淘汰');
    const avgCompletenessPct = activeSet.length
      ? Math.round(activeSet.reduce((sum, p) => sum + evaluateContentCompleteness(p, videosById).pct, 0) / activeSet.length)
      : 0;
    return {
      backlogTotal: backlog.length,
      curatedSA,
      unratedBacklog,
      scriptFactoryTotal: scriptFactory.length,
      scriptActive,
      scriptHandoffReady,
      scriptPreserved: preservedScripts.length,
      videoActive: activeVideo.length,
      videoCompleted: completed.length,
      samplePending,
      sampleRevision,
      sampleApproved,
      publishScheduled,
      published,
      avgCompletenessPct
    };
  }

  function partitionProjects(projects = []) {
    const ordered = sortQueue(projects);
    const backlog = [];
    const active = [];
    const completed = [];
    for (const p of ordered) {
      const qs = deriveQueueStatus(p);
      if (qs === 'queued' || qs === 'paused') backlog.push(p);
      else if (qs === 'completed') completed.push(p);
      else active.push(p);
    }
    return { backlog, active, completed };
  }

  function sortQueue(projects = []) {
    return [...projects].sort((a, b) => {
      const qa = deriveQueueStatus(a);
      const qb = deriveQueueStatus(b);
      const pa = QUEUE_PRIORITY[qa] ?? 9;
      const pb = QUEUE_PRIORITY[qb] ?? 9;
      if (pa !== pb) return pa - pb;
      if (qa !== 'completed') {
        const oa = Number.isFinite(Number(a.queueOrder)) ? Number(a.queueOrder) : 1000;
        const ob = Number.isFinite(Number(b.queueOrder)) ? Number(b.queueOrder) : 1000;
        if (oa !== ob) return oa - ob;
      }
      return (
        String(b.workDate || '').localeCompare(String(a.workDate || '')) ||
        String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) ||
        String(a.id || '').localeCompare(String(b.id || ''))
      );
    });
  }

  function summarizePipeline(projects = [], maxConcurrency = 3) {
    const max = clampConcurrency(maxConcurrency, 3);
    const counts = {
      total: projects.length,
      processing: 0,
      waitingReview: 0,
      queued: 0,
      paused: 0,
      completed: 0
    };
    const byStep = {
      queued: 0,
      script: 0,
      image: 0,
      video: 0,
      post: 0,
      done: 0
    };
    const byPhase = {
      stage1: 0,
      handoffReady: 0,
      stage2: 0,
      completed: 0
    };
    const activeRaw = [];
    for (const p of projects) {
      const qs = deriveQueueStatus(p);
      const step = deriveStep(p);
      const phase = deriveWorkflowPhase(p);
      byStep[step] = (byStep[step] || 0) + 1;
      if (phase === 'stage1') byPhase.stage1 += 1;
      else if (phase === 'handoff_ready') byPhase.handoffReady += 1;
      else if (phase === 'stage2') byPhase.stage2 += 1;
      else if (phase === 'completed') byPhase.completed += 1;
      if (qs === 'processing') {
        counts.processing += 1;
        activeRaw.push(p);
      } else if (qs === 'waiting_review') {
        counts.waitingReview += 1;
      } else if (qs === 'queued') {
        counts.queued += 1;
      } else if (qs === 'paused') {
        counts.paused += 1;
      } else if (qs === 'completed') {
        counts.completed += 1;
      }
    }
    const activeItems = sortQueue(activeRaw).map(p => {
      const tt = deriveTaskType(p);
      const step = deriveStep(p);
      const meta = stepMeta(step, tt);
      const res = resolveStepResource(p, step);
      return {
        id: p.id,
        title: p.title,
        taskType: tt,
        step,
        stepLabel: meta.label,
        shortLabel: meta.shortLabel,
        pct: meta.pct,
        model: res.model,
        api: res.api,
        apiShort: res.apiShort,
        stepNote: p.stepNote || '',
        workDate: p.workDate || '',
        sourcePlatform: p.sourcePlatform || ''
      };
    });
    const activeConcurrency = activeItems.length;
    return {
      maxConcurrency: max,
      activeConcurrency,
      availableSlots: Math.max(0, max - activeConcurrency),
      isOverCapacity: activeConcurrency > max,
      counts,
      byStep,
      byPhase,
      activeItems
    };
  }

  function partitionBacklogSchedule(projects = [], limit = BACKLOG_SCHEDULE_LIMIT) {
    const cap = Math.max(1, Math.min(50, Math.round(Number(limit) || BACKLOG_SCHEDULE_LIMIT)));
    const { backlog } = partitionFactories(projects);
    const activeWindow = backlog.slice(0, cap);
    const reservePool = backlog.slice(cap);
    return {
      limit: cap,
      activeWindow,
      reservePool,
      scheduledCount: activeWindow.length,
      reserveCount: reservePool.length,
      totalBacklog: backlog.length
    };
  }

  function computeScheduleWindowCapacity(projects = [], limit = BACKLOG_SCHEDULE_LIMIT) {
    const cap = Math.max(1, Math.min(50, Math.round(Number(limit) || BACKLOG_SCHEDULE_LIMIT)));
    const { backlog, scriptFactory, videoFactory } = partitionFactories(projects);
    const inFlightCount = projects.filter(p => {
      const qs = deriveQueueStatus(p);
      return qs === 'processing' || qs === 'waiting_review';
    }).length;
    const activeWindow = backlog.slice(0, cap);
    const reservePool = backlog.slice(cap);
    const remainingScheduleSlots = Math.max(0, cap - inFlightCount);
    return {
      limit: cap,
      inFlightCount,
      scriptFactoryCount: scriptFactory.length,
      videoActiveCount: videoFactory.filter(p => deriveQueueStatus(p) !== 'completed').length,
      backlogTotal: backlog.length,
      topWindowCount: activeWindow.length,
      reserveCount: reservePool.length,
      remainingScheduleSlots,
      canScheduleCount: Math.min(activeWindow.length, remainingScheduleSlots),
      isScheduleFull: inFlightCount >= cap
    };
  }

  function summarizeScriptFactoryConcurrency(projects = [], scriptMaxConcurrency = SCRIPT_MAX_CONCURRENCY) {
    const max = clampScriptConcurrency(scriptMaxConcurrency, SCRIPT_MAX_CONCURRENCY);
    const { scriptFactory } = partitionFactories(projects);
    const activeItems = scriptFactory.filter(p => deriveQueueStatus(p) === 'processing');
    const handoffReadyItems = scriptFactory.filter(p => deriveWorkflowPhase(p) === 'handoff_ready');
    const activeCount = activeItems.length;
    return {
      maxConcurrency: max,
      hardLimit: SCRIPT_MAX_CONCURRENCY,
      activeCount,
      handoffReadyCount: handoffReadyItems.length,
      totalScriptFactory: scriptFactory.length,
      availableSlots: Math.max(0, max - activeCount),
      isOverCapacity: activeCount > max,
      activeItems
    };
  }

  function buildStage1Instruction(project) {
    const authorLine = [project.sourcePlatform, project.sourceAuthor, project.sourceUrl].filter(Boolean).join(' · ');
    const slug = String(project.id || 'video').replace(/[^A-Za-z0-9._-]+/g, '-');
    const outDir = `~/Desktop/视频/${slug}`;
    const sliceRule = computeSliceRule(project?.sliceSpec?.totalDurationSec || 30);
    const priority = project?.layerPrioritySpec || DEFAULT_LAYER_PRIORITY_SPEC;
    const kwHint = (project?.backgroundCore?.extractedKeywords || extractCopyKeywords(project?.title || '')).slice(0, 6).join('、');
    return [
      '[对话1 · 剧本加工厂定稿（01 入队 → 02 每3秒截帧拉片 → 03 6板块+动效拆解+背景核心工程）]',
      `项目ID：${project.id}`,
      `标题：${project.title}`,
      `生产日期：${project.workDate || ''} | 分组：${project.groupName || '竞品复刻'} | 画幅：${project.aspect || '9:16'}`,
      `自适应切片规格：${sliceRule.label}（每 ${sliceRule.sampleSec}s 截参考图，单镜硬上限 ≤15s）`,
      `双层分离与双优先级：背景层与动效层彻底分离 | 动效优先级=${priority.motionPriority || 'P0'}（最高） | 背景轮播优先级=${priority.bgCarouselPriority || 'P0'}（每${priority.carouselIntervalSec || 3.5}s切换，单图≤${priority.maxStaticBgHoldSec || 4.5}s）`,
      kwHint ? `文案关键词图搜种子：${kwHint}` : '',
      `hiCreator 植入策略：${project.embedHiCreator === true ? '嵌入 hiCreator（口播读音 Hi Creator，后半程自然带出 + 置顶评论承接）' : (project.embedHiCreator === false ? '不嵌入 hiCreator（全片 0 品牌植入）' : '待待加工库弹窗确认是否嵌入 hiCreator')}`,
      authorLine ? `对标账号与原作：${authorLine}` : '',
      '执行范围（本对话到此完结，严禁生图/调用视频模型出片）：',
      '1. 对对标账号/作品做 0 积分 ffprobe 每 3 秒抽帧截图，先定人物限定（单人旁白 vs 双人对话嘴型）与画面比例（远/中/近景 + 70%主场景占比）。',
      `2. 按 6 大板块 Excel 框架 + 两大独立工程板块落盘 ${outDir}/director_brief.md 与 ${outDir}/handoff.json：① 画面比例与时间裁剪 → ② 每3s截图 → ③ 纯背景层描述（与动效分离）→ ④ 口播/人物嘴型 → ⑤ 音乐 → ⑥ P0动效层；外加独立板块【对标画面理解与动效拆解】与【背景图核心工程与填充（按文案关键词检索并高轮播填充背景图）】。`,
      `3. 广告与功能点嵌入规则：若未显式关闭 embedHiCreator=false，须在核心解法或结尾转折自然嵌入 Hi Creator 广告转化点与功能点（海外达人精准筛选、多邮箱自动化建联、回复率与 ROI 追踪；口播写为带空格的 Hi Creator 防吞音）。`,
      `4. 完成后执行 node /Users/linzhihao/Desktop/codex/solo-content-workspace/scripts/upsert-processing-item.mjs --id "${project.id}" --title "${project.title}" --phase handoff --brief-path "${outDir}/director_brief.md" --handoff-path "${outDir}/handoff.json" --stage1-conv "<当前对话ID>" 回写看板断点后结束本对话。`
    ].filter(Boolean).join('\n');
  }

  function buildStage2Instruction(project) {
    const bgmName = String(project?.bgmTrack?.title || '').trim() || '2000首免费库按赛道选曲';
    const voice = String(project?.voiceSpec || '').trim() || 'male-qn-jingying-jingpin（沉稳磁性男声）';
    const handoffPath = String(project?.handoffJsonPath || '').trim() || `~/Desktop/视频/${project.id}/handoff.json`;
    const briefPath = String(project?.directorBriefPath || '').trim() || `~/Desktop/视频/${project.id}/director_brief.md`;
    const sliceRule = computeSliceRule(project?.sliceSpec?.totalDurationSec || 30);
    const priority = project?.layerPrioritySpec || DEFAULT_LAYER_PRIORITY_SPEC;
    const filledBgCount = (Array.isArray(project?.scriptTable) ? project.scriptTable : []).filter(r => r?.bgImageUrl || r?.backgroundLayer?.imageUrl || r?.refFrameUrl).length;
    return [
      '[对话2 · 视频加工厂出片（04 锁图防发散 → 05 短切片出片 → 06 整条连贯音轨 → 07 BGM → 08 混剪 → 09 质检 → 10 预览）]',
      `项目ID：${project.id}`,
      `标题：${project.title}`,
      `切片与音轨约束：${sliceRule.label} · 整条完整音轨一次性直出（视频按音轨精细对齐，严禁碎段配音割裂）`,
      `分层渲染优先级：动效层=${priority.motionPriority || 'P0'}（高优先独立渲染） · 背景轮播=${priority.bgCarouselPriority || 'P0'}（每${priority.carouselIntervalSec || 3.5}s切换 · 已填背景 ${filledBgCount} 镜）`,
      `交接文件（直接读取，禁止重拉片改选题）：${handoffPath}`,
      `hiCreator 植入规范：${project.embedHiCreator === true ? '需自然嵌入 hiCreator（读音统一 Hi Creator，按完整剧本执行）' : '不嵌入 hiCreator（全片 0 品牌词）'}`,
      `编导稿参考：${briefPath}`,
      project.stage1ConvId ? `来源对话1 ID：${project.stage1ConvId}` : '',
      `选定音色：${voice} | 选定 BGM：${bgmName}`,
      '执行要求：先核验脚本 hiCreator 广告点与功能点合规状态（口播读作 Hi Creator 不吞音）+ 严格按【背景图核心工程】填充底图并保持 ≤4.5s 高频轮播切换 + 以【对标画面理解与动效拆解】P0 优先级独立渲染顶层进度/弹簧 UI/局部聚焦与 0.16s 转场 → 整条连贯音轨 + 2000 首免费库 BGM + -14.8 LUFS 终混 → guizang 9:16 封面与盲审(≥88分，不足打回) → 通过 scripts/upload-preview-gdrive.mjs 直出「内容预览」看板（此阶段不同步飞书）。'
    ].filter(Boolean).join('\n');
  }

  function buildQueueInstruction(project, queuePos, summary) {
    const step = deriveStep(project);
    const meta = stepMeta(step);
    const qs = deriveQueueStatus(project);
    const res = resolveStepResource(project, step);
    const g = project.gates || {};
    return [
      '[视频加工厂 · 1:1 双工厂流水线任务]',
      `项目ID：${project.id}`,
      `队列顺位：#${String(queuePos || 1).padStart(2, '0')} · 状态：${QUEUE_STATUS_LABELS[qs] || qs}`,
      `当前并发槽位：${summary ? `${summary.activeConcurrency}/${summary.maxConcurrency}` : '1/3'}`,
      `当前步骤：${meta.label}（${meta.pct}%）`,
      `模型：${res.model} | API：${res.api}`,
      `标题：${project.title}`,
      `生产日期：${project.workDate || ''} | 分组：${project.groupName || '竞品复刻'} | 画幅：${project.aspect || '9:16'}`,
      project.sourceUrl ? `对标原作：${[project.sourcePlatform, project.sourceAuthor, project.sourceUrl].filter(Boolean).join(' · ')}` : '',
      `阶段闸门：① 剧本加工厂定稿=${g.scriptApproved ? '已通过' : '未定稿'} | ② 图片锁图定稿=${g.imagesApproved ? '已通过' : '未定稿'} | ③ 视频加工厂出片=${g.videoReady ? '已完成' : '待出片'}`,
      '执行要求（双工厂两段式）：对话1（剧本加工厂）完成每3s截图 + 6板块Excel剧本（3s/5s/10s≤15s切片，必嵌 hiCreator 广告点与功能点并读作 Hi Creator）即完结；新开对话2（视频加工厂）锁图出短切片拼接 + 整条连贯音轨对齐 + UI由上及下动效 + 封面盲审 → 直出「内容预览」看板（此阶段不同步飞书）。'
    ].filter(Boolean).join('\n');
  }

  function summarizeUsageTotals(projects = []) {
    const totals = {
      trackedProjects: 0,
      tokensIn: 0,
      tokensOut: 0,
      totalTokens: 0,
      apiCalls: 0,
      flowCredits: 0,
      minimaxChars: 0,
      chanjingBeans: 0,
      costUsd: 0,
      costCny: 0,
      ultraIncludedCount: 0
    };
    for (const p of projects) {
      const m = p?.usageMetrics;
      if (!m || typeof m !== 'object') continue;
      totals.trackedProjects += 1;
      totals.tokensIn += Number(m.tokensIn) || 0;
      totals.tokensOut += Number(m.tokensOut) || 0;
      totals.totalTokens += Number(m.totalTokens) || ((Number(m.tokensIn) || 0) + (Number(m.tokensOut) || 0));
      totals.apiCalls += Number(m.apiCalls) || 0;
      totals.flowCredits += Number(m.flowCredits) || 0;
      totals.minimaxChars += Number(m.minimaxChars) || 0;
      totals.chanjingBeans += Number(m.chanjingBeans) || 0;
      totals.costUsd += Number(m.costUsd) || 0;
      totals.costCny += Number(m.costCny) || 0;
      if (m.googleUltraIncluded) totals.ultraIncludedCount += 1;
    }
    return totals;
  }

  const GOOGLE_ULTRA_RE = /google\s*flow|veo\s*\d*|omni\s*1\.2|gemini.*image|nano\s*banana|google\s*(?:ai\s*)?ultra|google\s*套餐|猫狗bd/i;

  function isGoogleUltraDirect(item, linkedProject = null) {
    if (!item && !linkedProject) return false;
    if (item?.usageMetrics?.googleUltraIncluded === true || linkedProject?.usageMetrics?.googleUltraIncluded === true) {
      return true;
    }
    const collect = obj => {
      if (!obj || typeof obj !== 'object') return [];
      return [
        obj.activeModel,
        obj.activeApi,
        obj.groupName,
        obj.specText,
        obj.stepNote,
        obj.title,
        ...(Array.isArray(obj.nodes) ? obj.nodes.map(n => n?.modelSpec || '') : [])
      ];
    };
    const hay = [...collect(item), ...collect(linkedProject)].filter(Boolean).join(' ');
    return GOOGLE_ULTRA_RE.test(hay);
  }

  function parseBacklogTitle(rawTitle = '') {
    let text = String(rawTitle || '').trim();
    let slotLabel = '';
    const prefixMatch = /^SCH-(\d{2})(\d{2})-(AM|PM)\s*[·•]\s*/i.exec(text);
    if (prefixMatch) {
      slotLabel = `${prefixMatch[1]}-${prefixMatch[2]} ${prefixMatch[3].toUpperCase() === 'AM' ? '早场' : '晚场'}`;
      text = text.slice(prefixMatch[0].length).trim();
    }
    const tailMatch = /[（(](\d{4}-(\d{2}-\d{2})\s+(早场|晚场)\s+[\d:]+)[）)]\s*$/.exec(text);
    if (tailMatch) {
      slotLabel = `${tailMatch[2]} ${tailMatch[3]} ${tailMatch[1].split(/\s+/).pop()}`;
      text = text.slice(0, tailMatch.index).trim();
    }
    const codeMatch = /^([A-Z]{2,4}-?\d{2,3}(?:延伸|复盘)?)\s*[_\s·-]\s*/i.exec(text);
    const topicCode = codeMatch ? codeMatch[1] : '';
    return {
      cleanTitle: text || String(rawTitle || '').trim() || '未命名任务',
      slotLabel,
      topicCode
    };
  }

  function formatLikesCompact(likes) {
    if (!Number.isSafeInteger(likes) || likes < 0) return '';
    if (likes >= 10000) {
      return (likes / 10000).toFixed(1).replace(/\.0$/, '') + '万';
    }
    return likes.toLocaleString('zh-CN');
  }

  function normalizeSampleUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return '';
    return raw.split('?')[0].replace(/\/+$/, '');
  }

  function extractDriveFileId(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const m = /\/file\/d\/([a-zA-Z0-9_-]{15,})|[?&]id=([a-zA-Z0-9_-]{15,})|\/gdrive-(?:stream|thumb)\/([a-zA-Z0-9_-]{15,})/.exec(s);
    return m ? (m[1] || m[2] || m[3] || '') : '';
  }

  const KNOWN_VISUAL_RULES = [
    {
      matchIds: ['cp-20261209-aczc', 'cp-20261209-cats-lipsync'],
      urlTokens: ['uRIXQ1efrpU'],
      coverUrl: '/ip/frames/feishulaomao01.webp',
      linkedVideoId: 'vid-20261209-03',
      likes: 86000
    },
    {
      matchIds: ['cp-20261209-iq0z', 'cp-20261209-bigao-1to1-master'],
      urlTokens: ['7716212854219083362', '7716733857524993306'],
      coverUrl: '/ip/frames/feishubigao02.webp',
      linkedVideoId: 'vid-20261208-62',
      likes: 112000
    },
    {
      matchIds: [],
      urlTokens: ['KBaZLmAl1Z4'],
      coverUrl: '/ip/frames/feishuxinlengleng03.webp',
      linkedVideoId: '',
      likes: 169000
    },
    {
      matchIds: [],
      urlTokens: ['DyajGy4Syys'],
      coverUrl: '/ip/frames/feishujinxu04.webp',
      linkedVideoId: '',
      likes: 334000
    },
    {
      matchIds: [],
      urlTokens: ['TeiQ6kuq-6s'],
      coverUrl: '/ip/frames/feishuskills05.webp',
      linkedVideoId: '',
      likes: 5587
    },
    {
      matchIds: [],
      urlTokens: ['JVH698m2Dms'],
      coverUrl: '/ip/frames/feishuworkflow06.webp',
      linkedVideoId: '',
      likes: 17100
    },
    {
      matchIds: ['taolu-anime-20261209'],
      urlTokens: ['gQIUkn7c0wM'],
      coverUrl: '/ip/frames/feishutaolu07.webp',
      linkedVideoId: '',
      likes: null
    },
    {
      matchIds: ['remake-omt-187c8631970fdce5-v2'],
      urlTokens: [],
      coverUrl: '',
      linkedVideoId: 'vid-20261209-ruby-kol-doraemon',
      likes: null
    },
    {
      matchIds: ['cp-20261209-slice-compare-30s'],
      urlTokens: [],
      coverUrl: '',
      linkedVideoId: 'vid-20261209-slice-test-10s',
      likes: null
    },
    {
      matchIds: ['cp-20261209-cu33bxgaknm'],
      urlTokens: ['cu33bxGaknM'],
      coverUrl: '',
      linkedVideoId: 'vid-20261209-childhood-flow',
      likes: null
    },
    {
      matchIds: ['cp-20261209-dsphere-1to1'],
      urlTokens: ['7708950192862612787'],
      coverUrl: '',
      linkedVideoId: 'vid-20261209-dsphere-v3',
      likes: null
    }
  ];

  function resolveKnownVisualRule(project = {}) {
    const pid = String(project.id || '').trim();
    const rawUrl = String(project.sourceUrl || project.benchmark || '').trim();
    for (const rule of KNOWN_VISUAL_RULES) {
      if (pid && rule.matchIds.includes(pid)) return rule;
      if (rawUrl && rule.urlTokens.some(tok => rawUrl.includes(tok))) return rule;
    }
    return null;
  }

  function toProxyCoverUrl(rawUrl) {
    const u = String(rawUrl || '').trim();
    if (!u) return '';
    if (u.startsWith('/') || u.startsWith('data:') || u.startsWith('blob:')) return u;
    const driveId = extractDriveFileId(u);
    if (driveId) return `/api/media/gdrive-thumb/${encodeURIComponent(driveId)}`;
    if (/^https?:\/\//i.test(u)) {
      if (/\.heic(?:$|\?)|\.heif(?:$|\?)|format=heic|tplv-dy-resize/i.test(u)) {
        return `https://wsrv.nl/?url=${encodeURIComponent(u)}&output=webp&w=540&q=80`;
      }
      return `/api/media/cover-proxy?url=${encodeURIComponent(u)}`;
    }
    return u;
  }

  function resolveBacklogVisual(project = {}, ctx = {}) {
    const videosById = typeof ctx.videosById?.get === 'function' ? ctx.videosById : new Map();
    const samplesByUrl = typeof ctx.samplesByUrl?.get === 'function' ? ctx.samplesByUrl : new Map();
    const userSentByUrl = typeof ctx.userSentByUrl?.get === 'function' ? ctx.userSentByUrl : new Map();
    const benchmarksByUrl = typeof ctx.benchmarksByUrl?.get === 'function' ? ctx.benchmarksByUrl : new Map();
    const sampleList = Array.isArray(ctx.sampleList) ? ctx.sampleList : [];
    const frameIds = typeof ctx.frameIds?.has === 'function' ? ctx.frameIds : new Set();

    const rawUrl = String(project.sourceUrl || '').trim();
    const cleanUrl = normalizeSampleUrl(rawUrl);
    let matchedSample = cleanUrl ? (samplesByUrl.get(rawUrl) || samplesByUrl.get(cleanUrl) || null) : null;
    if (!matchedSample && cleanUrl && sampleList.length) {
      matchedSample = sampleList.find(s => s?.id && cleanUrl.includes(String(s.id))) || null;
    }
    const matchedUserSent = cleanUrl ? (userSentByUrl.get(rawUrl) || userSentByUrl.get(cleanUrl) || null) : null;
    const matchedBenchmark = cleanUrl ? (benchmarksByUrl.get(rawUrl) || benchmarksByUrl.get(cleanUrl) || null) : null;
    const knownRule = resolveKnownVisualRule(project);

    const linkedVidId = project.linkedVideoId || matchedUserSent?.linkedVideoId || knownRule?.linkedVideoId || '';
    const linkedVideo = linkedVidId ? videosById.get(linkedVidId) : null;
    let nodeCover = '';
    for (const n of project.nodes || []) {
      if (n && (n.kind === 'final' || n.kind === 'image') && (n.coverUrl || n.imageUrl)) {
        nodeCover = n.coverUrl || n.imageUrl;
        break;
      }
    }
    const graphicCover = String(project.graphicMeta?.sourceImages?.[0]?.url || '').trim();
    const sampleCover = matchedSample && frameIds.has(matchedSample.id)
      ? `/ip/frames/${encodeURIComponent(matchedSample.id)}.webp`
      : '';
    const linkedVideoThumb = linkedVideo?.coverUrl || (extractDriveFileId(linkedVideo?.videoUrl) ? `/api/media/gdrive-thumb/${encodeURIComponent(extractDriveFileId(linkedVideo.videoUrl))}` : '');
    const userSentCover = matchedUserSent?.coverUrl || '';
    const benchmarkCover = matchedBenchmark?.coverUrl || matchedBenchmark?.sourceCoverUrl || '';
    const knownCover = knownRule?.coverUrl || '';

    const rawCoverUrl = String(
      project.sourceCoverUrl ||
      linkedVideoThumb ||
      benchmarkCover ||
      userSentCover ||
      sampleCover ||
      nodeCover ||
      graphicCover ||
      knownCover ||
      ''
    ).trim();
    const coverUrl = toProxyCoverUrl(rawCoverUrl);
    const sourceLikes = Number.isSafeInteger(project.sourceLikes) && project.sourceLikes >= 0
      ? project.sourceLikes
      : (Number.isSafeInteger(matchedSample?.likes) && matchedSample.likes >= 0
        ? matchedSample.likes
        : (Number.isSafeInteger(matchedUserSent?.likes) && matchedUserSent.likes >= 0
          ? matchedUserSent.likes
          : (Number.isSafeInteger(matchedBenchmark?.likes) && matchedBenchmark.likes >= 0
            ? matchedBenchmark.likes
            : (knownRule?.likes ?? null))));

    return { coverUrl, rawCoverUrl, sourceLikes, matchedSample };
  }

  function summarizeApiLedgerTokens(resources = []) {
    const reports = (Array.isArray(resources) ? resources : [])
      .filter(r => r && r.type === 'API 核账' && r.report && Array.isArray(r.report.models))
      .map(r => r.report)
      .sort((a, b) => Date.parse(b.asOf || 0) - Date.parse(a.asOf || 0));

    const seenProviderCurrency = new Set();
    let input = 0;
    let output = 0;
    let calls = 0;
    for (const rep of reports) {
      const key = `${rep.provider || ''}:${rep.currency || ''}`;
      if (seenProviderCurrency.has(key)) continue;
      seenProviderCurrency.add(key);
      for (const m of rep.models || []) {
        if (!m) continue;
        input += Number(m.input) || 0;
        output += Number(m.output) || 0;
        calls += Number(m.calls) || 0;
      }
    }
    return { input, output, total: input + output, calls };
  }

  function summarizeWorkbenchOverview(projects = [], videos = [], opts = {}) {
    const selectedDate = String(opts.selectedDate || '').trim();
    const maxConcurrency = clampConcurrency(opts.maxConcurrency, 3);
    const synced = opts.syncedUsage || {};
    const projectMapByVid = new Map();
    const dateSet = new Set();
    for (const p of projects) {
      if (p?.workDate) dateSet.add(p.workDate);
      if (p?.linkedVideoId) projectMapByVid.set(p.linkedVideoId, p);
    }
    for (const v of videos) {
      if (v?.workDate) dateSet.add(v.workDate);
    }
    const dates = [...dateSet].sort((a, b) => b.localeCompare(a));

    const scopedProjects = selectedDate ? projects.filter(p => p.workDate === selectedDate) : projects;
    const scopedVideos = selectedDate ? videos.filter(v => v.workDate === selectedDate) : videos;

    const pipeline = summarizePipeline(scopedProjects, maxConcurrency);
    const usageTotals = summarizeUsageTotals(scopedProjects);
    const ledgerTokens = summarizeApiLedgerTokens(opts.resources || []);

    const googleUltraProjects = scopedProjects.filter(p => isGoogleUltraDirect(p)).length;
    const googleUltraVideos = scopedVideos.filter(v => isGoogleUltraDirect(v, projectMapByVid.get(v.id) || null)).length;

    const totalProjectTokens = usageTotals.totalTokens || (usageTotals.tokensIn + usageTotals.tokensOut);
    const combinedTokens = totalProjectTokens + ledgerTokens.total;

    return {
      selectedDate,
      dates,
      output: {
        totalVideos: scopedVideos.length || (selectedDate ? 0 : (synced.liveVideos || 0)),
        completedProjects: pipeline.counts.completed,
        totalProjects: scopedProjects.length,
        googleUltraProjects,
        googleUltraVideos
      },
      schedule: {
        activeConcurrency: pipeline.activeConcurrency,
        maxConcurrency: pipeline.maxConcurrency,
        availableSlots: pipeline.availableSlots,
        isOverCapacity: pipeline.isOverCapacity,
        backlogCount: pipeline.counts.queued + pipeline.counts.paused,
        queuedCount: pipeline.counts.queued,
        pausedCount: pipeline.counts.paused,
        waitingReviewCount: pipeline.counts.waitingReview
      },
      tokens: {
        projectTokensIn: usageTotals.tokensIn,
        projectTokensOut: usageTotals.tokensOut,
        projectTotalTokens: totalProjectTokens,
        ledgerInputTokens: ledgerTokens.input,
        ledgerOutputTokens: ledgerTokens.output,
        ledgerTotalTokens: ledgerTokens.total,
        totalTokens: combinedTokens,
        apiCalls: usageTotals.apiCalls + ledgerTokens.calls,
        minimaxChars: usageTotals.minimaxChars,
        antigravity7dTokens: Number(synced.antigravity7dTokens || 0),
        codex7dTokens: Number(synced.codex7dTokens || 0)
      },
      billing: {
        chanjingBeans: usageTotals.chanjingBeans || (selectedDate ? 0 : Number(synced.chanjingSpentBeansToday || 0)),
        chanjingRemainingBeans: synced.chanjingRemainingBeans ?? 1008,
        everyinfraBalanceUsd: Number(synced.everyinfraBalanceUsd ?? 99.4414),
        everyinfraSpent24hUsd: Number(synced.everyinfraSpent24hUsd ?? 0),
        flowCredits: usageTotals.flowCredits,
        ultraDirectProjects: googleUltraProjects,
        ultraDirectVideos: googleUltraVideos,
        costUsd: usageTotals.costUsd,
        costCny: usageTotals.costCny
      }
    };
  }

  const CREDIT_ROUTES = {
    remotion_code: { key: 'remotion_code', label: 'Remotion 60FPS 代码动效（AI博主）', flowPerShot: 0, geminiPerShot: 0, ttsRmbPerVideo: 0.30, requiresQuoteConfirmation: false },
    flow_fast: { key: 'flow_fast', label: 'Google Flow Veo 3.1 Lite/Fast（标准 1:1）', flowPerShot: 10, geminiPerShot: 0, ttsRmbPerVideo: 0.30, requiresQuoteConfirmation: false },
    flow_quality: { key: 'flow_quality', label: 'Google Flow 高清精修（24分/镜）', flowPerShot: 24, geminiPerShot: 0, ttsRmbPerVideo: 0.30, requiresQuoteConfirmation: false },
    flow_cinema: { key: 'flow_cinema', label: 'Google Flow 电影级（100分/镜）', flowPerShot: 100, geminiPerShot: 0, ttsRmbPerVideo: 0.30, requiresQuoteConfirmation: false },
    libtv_480p: { key: 'libtv_480p', label: 'LibTV 480p 6折备用（需先报价确认）', flowPerShot: 0, geminiPerShot: 0, ttsRmbPerVideo: 0.30, requiresQuoteConfirmation: true }
  };

  function resolveGoogleCreditsSnapshot(credits = {}) {
    const meta = credits && typeof credits.googleMeta === 'object' && credits.googleMeta ? credits.googleMeta : null;
    let remaining = Number(meta?.remaining);
    let monthlyQuota = Number(meta?.monthlyQuota);

    if (!Number.isFinite(remaining) || !Number.isFinite(monthlyQuota)) {
      const rawUltra = String(credits?.ultraCredits || '');
      const nums = (rawUltra.match(/[\d,]+/g) || []).map(x => Number(x.replace(/,/g, ''))).filter(Number.isFinite);
      if (nums.length >= 2) {
        remaining = Number.isFinite(remaining) ? remaining : nums[0];
        monthlyQuota = Number.isFinite(monthlyQuota) ? monthlyQuota : nums[1];
      } else if (nums.length === 1) {
        remaining = Number.isFinite(remaining) ? remaining : nums[0];
        monthlyQuota = Number.isFinite(monthlyQuota) ? monthlyQuota : 25000;
      } else {
        remaining = Number.isFinite(remaining) ? remaining : 25000;
        monthlyQuota = Number.isFinite(monthlyQuota) ? monthlyQuota : 25000;
      }
    }

    remaining = Math.max(0, Math.round(remaining));
    monthlyQuota = Math.max(remaining, Math.round(monthlyQuota || 25000));
    const used = Math.max(0, monthlyQuota - remaining);
    const dailyRemaining = Number.isFinite(Number(meta?.dailyRemaining)) ? Math.max(0, Number(meta.dailyRemaining)) : 0;
    const dailyQuota = Number.isFinite(Number(meta?.dailyQuota)) ? Math.max(0, Number(meta.dailyQuota)) : 50;
    const syncedAt = String(meta?.syncedAt || credits?.updatedAt || '');
    const syncMs = Date.parse(syncedAt || '');
    const staleMinutes = Number.isFinite(Number(credits?.staleMinutes))
      ? Math.max(0, Number(credits.staleMinutes))
      : (Number.isFinite(syncMs) ? Math.max(0, Math.round((Date.now() - syncMs) / 60000)) : null);
    const isStale = staleMinutes === null ? true : staleMinutes > 30;
    const activity = Array.isArray(credits?.googleActivity) ? credits.googleActivity : [];
    const shToday = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    let activityBurnToday = 0;
    for (const item of activity) {
      if (!item || typeof item !== 'object') continue;
      const src = String(item.source || '');
      if (src === '余额校准' || /校准|minimax|tts|everyinfra/i.test(src)) continue;
      if (!String(item.time || '').startsWith(shToday)) continue;
      const d = Number(String(item.delta || '').trim());
      if (Number.isFinite(d) && d < 0) activityBurnToday += Math.abs(d);
    }
    const flowBurnToday = Math.max(Math.max(0, Number(credits?.flowBurnToday || 0)), Math.round(activityBurnToday));
    const geminiCallsToday = Math.max(0, Number(credits?.geminiCallsToday || 0));
    const remainingPercent = monthlyQuota > 0 ? Math.min(100, Math.max(0, Math.round((remaining / monthlyQuota) * 1000) / 10)) : 100;
    const usedPercent = Math.max(0, Math.round((100 - remainingPercent) * 10) / 10);
    const freshnessLabel = staleMinutes === null
      ? '待同步'
      : (staleMinutes <= 2 ? '刚刚实时同步' : (staleMinutes < 60 ? `${staleMinutes}分钟前同步` : `${Math.round(staleMinutes / 60)}小时前`));

    return {
      account: String(meta?.account || 'lnzhihao01@gmail.com'),
      remaining,
      monthlyQuota,
      used,
      dailyRemaining,
      dailyQuota,
      aiCredits: Number(meta?.aiCredits || 0),
      refreshDate: String(meta?.refreshDate || ''),
      syncedAt,
      staleMinutes,
      isStale,
      freshnessLabel,
      flowBurnToday,
      geminiCallsToday,
      remainingPercent,
      usedPercent,
      activityUrl: String(meta?.activityUrl || 'https://one.google.com/ai/activity'),
      activity,
      perVideoCredits: Array.isArray(credits?.perVideoCredits) ? credits.perVideoCredits : [],
      compactText: remaining.toLocaleString('en-US'),
      quotaText: `${remaining.toLocaleString('en-US')} / ${monthlyQuota.toLocaleString('en-US')}`
    };
  }

  function resolveProjectCreditInfo(project = {}, creditsSnapshot = null) {
    const usage = project && typeof project.usageMetrics === 'object' && project.usageMetrics ? project.usageMetrics : {};
    const hasActualOnVideo = project && project.actualCredits !== undefined && project.actualCredits !== null && project.actualCredits !== '' && Number.isFinite(Number(project.actualCredits)) && Number(project.actualCredits) >= 0;
    const hasConfirmedUsage = usage.creditsConfirmed === true || Number(usage.flowCredits || 0) > 0;
    if (hasActualOnVideo || hasConfirmedUsage) {
      const credits = hasActualOnVideo
        ? Math.max(0, Math.round(Number(project.actualCredits)))
        : Math.max(0, Math.round(Number(usage.flowCredits || 0)));
      const geminiCalls = Math.max(0, Math.round(Number(usage.geminiCalls || 0)));
      const detail = typeof usage.creditsNote === 'string' && usage.creditsNote.trim()
        ? usage.creditsNote.trim()
        : `已确认 Google One 实耗 ${credits} 积分${geminiCalls > 0 ? ` · Gemini ${geminiCalls}次` : ''}`;
      return {
        mode: 'actual',
        credits,
        geminiCalls,
        label: `实耗 ${credits} 分`,
        shortBadge: `Google One 实耗 ${credits} 分`,
        detail
      };
    }

    const clipNodes = Array.isArray(project?.nodes)
      ? project.nodes.filter(n => n?.kind === 'clip' || n?.type === 'video').length
      : 0;
    const scriptLen = Array.isArray(project?.scriptTable) ? project.scriptTable.length : 0;
    const durSec = Number(project?.sliceSpec?.totalDurationSec || 0);
    const shotCount = clipNodes > 0
      ? clipNodes
      : (scriptLen > 0 ? Math.min(20, scriptLen) : (durSec > 0 ? Math.max(2, Math.min(20, Math.round(durSec / 8))) : 4));
    const hay = [project?.activeModel, project?.groupName, project?.title, project?.stepNote].filter(Boolean).join(' ');
    let route = 'flow_fast';
    if (/remotion|代码动效|60fps/i.test(hay) && !/veo|flow/i.test(hay)) route = 'remotion_code';
    else if (/cinema|电影级|100分/i.test(hay)) route = 'flow_cinema';
    else if (/quality|高清精修|24分/i.test(hay)) route = 'flow_quality';

    const est = estimateVideoCredits({
      route,
      shotCount,
      remainingFlowCredits: creditsSnapshot?.remaining ?? 25000
    });
    return {
      mode: 'estimated',
      credits: est.flowCredits,
      shotCount,
      route,
      label: `预估 ${est.flowCredits} 分`,
      shortBadge: est.flowCredits === 0 ? '预估 0 分（代码动效）' : `预估 ${est.flowCredits} 分（${shotCount}镜）`,
      detail: est.summaryText,
      remainingAfter: est.remainingAfter,
      affordableVideos: est.affordableVideos
    };
  }

  function estimateVideoCredits(options = {}) {
    const routeKey = CREDIT_ROUTES[options.route] ? options.route : 'flow_fast';
    const spec = CREDIT_ROUTES[routeKey];
    const rawShots = Number(options.shotCount);
    const shotCount = Number.isFinite(rawShots) ? Math.min(20, Math.max(1, Math.round(rawShots))) : 4;
    const rawDur = Number(options.durationSec);
    const durationSec = Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur) : shotCount * 8;
    const includeTts = options.includeTts !== false;
    const remainingFlowCredits = Math.max(0, Math.round(Number(options.remainingFlowCredits ?? 25000) || 0));

    const flowCredits = spec.flowPerShot * shotCount;
    const geminiCredits = spec.geminiPerShot * shotCount;
    const ttsRmb = includeTts ? spec.ttsRmbPerVideo : 0;
    const remainingAfter = Math.max(0, remainingFlowCredits - flowCredits);
    const affordableVideos = flowCredits > 0 ? Math.floor(remainingFlowCredits / flowCredits) : null;

    let summaryText = '';
    if (spec.requiresQuoteConfirmation) {
      summaryText = 'LibTV 需先确认报价（禁直接扣分）';
    } else if (flowCredits === 0) {
      summaryText = `0 Flow 积分（Ultra 套餐 · TTS 约 ¥${ttsRmb.toFixed(2)}）`;
    } else {
      summaryText = `约 ${flowCredits} Flow 积分（可做 ${affordableVideos} 条）`;
    }

    return {
      route: spec.key,
      routeLabel: spec.label,
      shotCount,
      durationSec,
      flowCredits,
      geminiCredits,
      ttsRmb,
      remainingFlowCredits,
      remainingAfter,
      affordableVideos,
      requiresQuoteConfirmation: spec.requiresQuoteConfirmation,
      summaryText
    };
  }

  function summarizeClusterCapacity(runners = [], projects = [], fallbackMax = 3) {
    const list = Array.isArray(runners) ? runners : [];
    const onlineRunners = list.filter(r => r && r.online);
    const activeRunners = onlineRunners.filter(r => !r.paused);
    const clusterMax = activeRunners.reduce((sum, r) => sum + Math.max(1, Number(r.maxConcurrency || 3)), 0);
    const activeProjects = (Array.isArray(projects) ? projects : []).filter(p => deriveQueueStatus(p) === 'processing');
    const activeConcurrency = activeProjects.length;
    const nowMs = Date.now();
    const claimedActiveCount = activeProjects.filter(p => Boolean(p.claimedBy) && (!p.leaseExpiresAt || Date.parse(p.leaseExpiresAt) > nowMs)).length;
    const runnersActive = activeRunners.reduce((sum, r) => sum + Math.max(0, Number(r.activeCount || 0)), 0);
    const runningSlots = Math.max(runnersActive, claimedActiveCount);
    const waitingClaimCount = Math.max(0, activeConcurrency - runningSlots);
    const maxCapacity = clusterMax > 0 ? clusterMax : clampConcurrency(fallbackMax, 3);
    return {
      onlineCount: onlineRunners.length,
      totalCount: list.length,
      pausedCount: onlineRunners.filter(r => r.paused).length,
      activeConcurrency,
      runningSlots,
      waitingClaimCount,
      maxConcurrency: maxCapacity,
      isOverCapacity: runningSlots > maxCapacity,
      hasOnlineCluster: onlineRunners.length > 0
    };
  }

  function evaluateDispatchIntegrity(project = {}) {
    const tt = deriveTaskType(project);
    const sha = String(project.envelopeSha256 || '').trim();
    const manifestSteps = Object.keys(project.artifactManifest?.steps || {});
    const missing = [];
    if (!String(project.title || '').trim()) missing.push('标题');
    if (tt === 'graphic') {
      const gm = project.graphicMeta || {};
      if (!project.sourceUrl && !(Array.isArray(gm.sourceImages) && gm.sourceImages.length)) missing.push('对标链接/原图');
    } else {
      if (!project.sourceUrl && !project.benchmark) missing.push('对标来源');
    }
    return {
      ok: missing.length === 0,
      hasSha: Boolean(sha),
      shortSha: sha ? sha.slice(0, 8) : '',
      envelopeVersion: Number(project.envelopeVersion || 1),
      manifestStepCount: manifestSteps.length,
      missing,
      label: sha ? `SHA ✓ ${sha.slice(0, 6)}` : (missing.length ? `待补: ${missing.join('/')}` : '待计算指纹')
    };
  }

  function buildGraphicInstruction(project = {}) {
    const gm = project.graphicMeta || {};
    const imgs = Array.isArray(gm.sourceImages) ? gm.sourceImages.map((x, i) => `${i + 1}. ${x.url || x.name}`).join('\n') : '（随任务包附带）';
    return [
      '[图文产线 · $skill-1 无损裂变任务]',
      `项目ID：${project.id}`,
      `标题/选题：${project.title}`,
      `任务指纹：${project.envelopeSha256 || '待同步'} (v${project.envelopeVersion || 1})`,
      project.sourceUrl ? `对标小红书：${project.sourceUrl}` : '',
      `裂变套数：${gm.variantCount || 3} 版实质不同内容`,
      '原图顺序：\n' + imgs,
      '制作红线：图片/标题/正文/标签严禁穿插 hiCreator 广告（防平台违规）；hiCreator 广告点与功能点（海外达人精准筛选/自动建联/ROI追踪）统一在评论区自然承接；成品图必须核验精确 3:4 像素；交付精确六列 Excel（标题｜正文｜标签｜评论任务兼职｜兼职大号评论1｜兼职小号评论2，标签去品牌）。'
    ].filter(Boolean).join('\n');
  }

  const DEFAULT_LAYER_PRIORITY_SPEC = {
    separateBackgroundAndMotion: true,
    motionPriority: 'P0',
    motionPriorityRank: 1,
    bgCarouselPriority: 'P0',
    bgCarouselPriorityRank: 1,
    carouselIntervalSec: 3.5,
    maxStaticBgHoldSec: 4.5
  };

  const SCRIPT_FRAMEWORK_COLUMNS = [
    { key: 'frameRatio', title: '1. 画面比例与时间裁剪', hint: '远/中/近景 · 70%主场景占比 · 切片起止秒数（≤15s）' },
    { key: 'screenshot', title: '2. 画面截图（每3秒）', hint: '每 3 秒截取参考关键帧防 Google Flow 发散' },
    { key: 'sceneDesc', title: '3. 画面文字描述', hint: '纯背景层视觉描述（与动效分离 · 含文案关键词与轮播底图 · 解法段带 hiCreator 实操画面）' },
    { key: 'voiceover', title: '4. 口播内容与嘴型', hint: '人物限定（单人旁白/双人对话）+ 口播词（必嵌 hiCreator 广告点与功能点，拆空格写作 Hi Creator）' },
    { key: 'music', title: '5. 音乐与音效', hint: '轻快纯器乐 BGM 节奏点 + SFX 拟音' },
    { key: 'uiMotion', title: '6. UI 与由上及下动效', hint: 'P0 动效优先层（独立层级/弹簧节奏/参数 · 解法段同步触发 Hi Creator 功能卡片聚焦）' }
  ];

  const SCRIPT_EXTENDED_SECTIONS = [
    {
      key: 'motionDeconstruction',
      title: '板块 ① · 对标画面理解与动效拆解（P0 优先层）',
      hint: '根据对标画面与口播语义理解，独立拆解动效层级、节奏卡点、弹簧曲线与转场参数'
    },
    {
      key: 'backgroundCore',
      title: '板块 ② · 背景图核心工程与填充（P0 高频轮播）',
      hint: '依据文案/口播关键词自动检索素材库并高频轮播填充每镜背景图（≤3.5-4.5s/图）'
    },
    {
      key: 'rollArchitecture',
      title: '板块 ③ · 剪映工程级多轨拆解（A/B/C/D/E/F-Roll + 3 音轨）',
      hint: '从剪映工程文件角度拆解 6 视觉轨（主画布/图片/文字键入键出/视频特效/布局/调色美颜）与 3 音轨（贯穿VO/BGM + 节点SFX）'
    },
    {
      key: 'beatSyncSpec',
      title: '板块 ④ · 音乐与画面节奏鼓点卡点对齐（BPM / 强拍 / 开源工具链）',
      hint: '集成 GitHub 开源 librosa + PySceneDetect / beat_this / allin1 提取强拍与鼓点瞬态，让切镜、花字弹出与 SFX 帧级咬合'
    },
    {
      key: 'secondTimeline',
      title: '板块 ⑤ · 逐秒颗粒度时间轴脚本（1s 精度 · 鼓点/元素/动效/音效/动作）',
      hint: '精确到每 1 秒输出鼓点卡点、画面元素组成、A-F Roll 视觉叠加、动效动画、贯穿音轨与节点音效'
    }
  ];

  const BEAT_SYNC_GITHUB_REPOS = [
    { repo: 'librosa/librosa', role: '本地主力引擎（已集成）', capability: 'BPM 测速、节拍网格、瞬态鼓点 Onset 与能量包络分析', url: 'https://github.com/librosa/librosa' },
    { repo: 'Breakthrough/PySceneDetect', role: '切镜检测（已集成）', capability: '自动检测对标视频切镜毫秒点，反推原片卡点规律', url: 'https://github.com/Breakthrough/PySceneDetect' },
    { repo: 'CPJKU/beat_this', role: 'SOTA 强拍模型', capability: 'Transformer 免 DBN 精准预测 4/4 小节强拍 Downbeat', url: 'https://github.com/CPJKU/beat_this' },
    { repo: 'mir-aidj/all-in-one', role: '结构+节拍分析', capability: '联合识别前奏/副歌/高潮段落与 BPM 强拍边界', url: 'https://github.com/mir-aidj/all-in-one' },
    { repo: 'ZiadAbdelkarim/beat-synced-edit', role: '自动卡点参考', capability: 'Python + FFmpeg 将高能画面片段自动吸附至音乐峰值', url: 'https://github.com/ZiadAbdelkarim/beat-synced-edit' }
  ];

  const REPLICATION_DIFFICULTY_META = {
    easy: { key: 'easy', label: '简单复刻', badge: '🟢 简单复刻', hint: '图文笔记/PPT/表格/提示词清单/工具盘点，0积分极速复刻', color: '#166534', bg: '#dcfce7', border: '#86efac' },
    standard: { key: 'standard', label: '常规复刻', badge: '🔵 常规复刻', hint: 'AI工具教程/海外达人建联/Agent工作流，标准双分离+BGM闭环', color: '#1d4ed8', bg: '#dbeafe', border: '#93c5fd' },
    hard: { key: 'hard', label: '难以复刻', badge: '🟠 难以复刻', hint: '3D渲染/动漫多角色/复杂长测评或高密特效，需Flow切片深调', color: '#b45309', bg: '#fef3c7', border: '#fcd34d' },
    extreme: { key: 'extreme', label: '极难复刻', badge: '🔴 极难复刻', hint: '强真人实拍/街采探店/多机位访谈，建议仅借用钩子改写', color: '#b91c1c', bg: '#fee2e2', border: '#fca5a5' }
  };

  function classifyReplicationDifficulty(item = {}) {
    const preset = String(item.replicationDifficulty || item.replication_difficulty || '').trim().toLowerCase();
    if (REPLICATION_DIFFICULTY_META[preset]) {
      const m = REPLICATION_DIFFICULTY_META[preset];
      return { level: m.key, label: m.label, badge: m.badge, reason: item.replicationDifficultyReason || m.hint };
    }
    const text = `${item.title || ''} ${item.keyword || ''} ${item.category || ''} ${item.businessCategory || ''} ${item.sourceUrl || ''}`.toLowerCase();
    const isGraphic = item.mediaType === '图文' || /\/note\//.test(String(item.sourceUrl || ''));
    if (/(实拍|vlog|探店|街采|访谈|现场|路人|颜值|穿搭|美食|健身|自拍|剧组|明星|综艺|采访)/.test(text)) {
      return { level: 'extreme', label: '极难复刻', badge: '🔴 极难复刻', reason: '含强真人实拍/外景/多机位元素，建议提炼观点改写或参考学习' };
    }
    if (/(3d|blender|ue5|虚幻|c4d|ae特效|漫剧|短剧|动漫|动画|mv|大片|电影感|多角色|长视频|深度评测|全集|纪录片)/.test(text)) {
      return { level: 'hard', label: '难以复刻', badge: '🟠 难以复刻', reason: '含复杂 3D/多角色动画/重特效或超长结构，需 Flow 分镜深精修' };
    }
    if (isGraphic || /(ppt|excel|表格|排版|清单|合集|汇总|提示词|prompt|壁纸|封面|模板|对比图|海报|图文|笔记|书单|资料)/.test(text)) {
      return { level: 'easy', label: '简单复刻', badge: '🟢 简单复刻', reason: '图文/清单/模板/排版类高复用结构，适合 0 积分极速复刻' };
    }
    return { level: 'standard', label: '常规复刻', badge: '🔵 常规复刻', reason: '标准 AI 工具/海外达人/工作流口播结构，适配 6 板块双分离流水线' };
  }

  const OPEN_VIDEO_SKILLS_REGISTRY = [
    { name: 'remotion-dev/skills', stage: '05 动效渲染', desc: 'Remotion 官方 Agent Skill（60FPS 代码动效、词级字幕与 OpenTimelineIO）', url: 'https://github.com/remotion-dev/skills', status: '已安装本机' },
    { name: 'vidmoat/skills', stage: '06-08 字幕/混音', desc: '开源社媒动态花字 caption-styling 与人声侧链闪避 audio-ducking 规范', url: 'https://github.com/vidmoat/skills', status: '流程参考' },
    { name: 'kajisho5/ffmpeg-skill', stage: '02/08 FFmpeg 工程', desc: '41 个面向 Agent 的 FFmpeg 原子探测、剪气口与成品校验工具契约', url: 'https://github.com/kajisho5/ffmpeg-skill', status: '流程参考' },
    { name: 'tenfoldmarc/video-edit-skill', stage: '01-05 竖屏节奏', desc: '9:16 竖屏口播去气口、4K 推拉缩放与安全区排版实战 Skill', url: 'https://github.com/tenfoldmarc/video-edit-skill', status: '流程参考' },
    { name: 'joshcirre/editing-videos', stage: '03 编导节奏', desc: '专业剪辑审美 Skill（Retake 剔除、B-Roll 插入时机、声音设计）', url: 'https://github.com/joshcirre/editing-videos', status: '流程参考' },
    { name: 'browser-use/video-use', stage: '02-05 EDL 编排', desc: 'yt-dlp 拉片 + 逐句转录 + edl.json 决策表驱动自动化渲染', url: 'https://github.com/browser-use/video-use', status: '流程参考' },
    { name: 'Community/pyJianYingDraft', stage: '剪映多轨导出', desc: 'Python 编程式直接生成剪映/CapCut 原生多轨工程草稿（A-F Roll）', url: 'https://github.com/GuanYixuan/pyJianYingDraft', status: '工程集成' },
    { name: 'librosa/librosa', stage: '03/07 鼓点卡点', desc: 'BPM 测速、节拍网格与瞬态鼓点 Onset 提取（已集成 beat_rhythm_align.py）', url: 'https://github.com/librosa/librosa', status: '已集成 CLI' },
    { name: 'Breakthrough/PySceneDetect', stage: '02 拉片切镜', desc: '自动检测对标视频切镜毫秒点，反推原片卡点结构（已集成 CLI）', url: 'https://github.com/Breakthrough/PySceneDetect', status: '已集成 CLI' },
    { name: 'CPJKU/beat_this', stage: 'SOTA 强拍模型', desc: 'Transformer 免 DBN 精准预测 4/4 小节强拍 Downbeat', url: 'https://github.com/CPJKU/beat_this', status: '高阶选配' },
    { name: 'mir-aidj/all-in-one', stage: '段落+节拍联合', desc: '同时识别前奏/副歌/高潮段落边界与 BPM 强拍', url: 'https://github.com/mir-aidj/all-in-one', status: '高阶选配' }
  ];

  function buildBeatSyncSpec(project = {}, timelineInput = null, opts = {}) {
    const prev = project?.beatSyncSpec && typeof project.beatSyncSpec === 'object' ? project.beatSyncSpec : {};
    const rawBpm = Number(opts.bpm ?? prev.bpm ?? 120);
    const bpm = Number.isFinite(rawBpm) ? Math.min(200, Math.max(55, Math.round(rawBpm * 10) / 10)) : 120;
    const mode = ['downbeat_cut', 'high_energy', 'voice_first'].includes(opts.mode || prev.mode) ? (opts.mode || prev.mode) : 'downbeat_cut';
    const dur = Math.max(1, Math.min(120, Math.round(Number(opts.durationSec ?? project?.sliceSpec?.totalDurationSec ?? timelineInput?.length ?? prev.durationSec) || 30)));
    const importedBeats = Array.isArray(opts.beats) ? opts.beats : (Array.isArray(prev.beats) ? prev.beats : []);
    const importedDownbeats = Array.isArray(opts.downbeats) ? opts.downbeats : (Array.isArray(prev.downbeats) ? prev.downbeats : []);
    const importedOnsets = Array.isArray(opts.onsets) ? opts.onsets : (Array.isArray(prev.onsets) ? prev.onsets : []);
    const sceneCuts = Array.isArray(opts.sceneCuts) ? opts.sceneCuts : (Array.isArray(prev.sceneCuts) ? prev.sceneCuts : []);

    let beats = importedBeats.filter(n => Number.isFinite(Number(n)) && Number(n) >= 0 && Number(n) <= dur).map(n => Math.round(Number(n) * 1000) / 1000);
    if (!beats.length) {
      const step = 60 / bpm;
      for (let t = 0; t < dur; t += step) {
        beats.push(Math.round(t * 1000) / 1000);
      }
    }
    let downbeats = importedDownbeats.filter(n => Number.isFinite(Number(n)) && Number(n) >= 0 && Number(n) <= dur).map(n => Math.round(Number(n) * 1000) / 1000);
    if (!downbeats.length) {
      downbeats = beats.filter((_, idx) => idx % 4 === 0);
    }
    let onsets = importedOnsets.filter(n => Number.isFinite(Number(n)) && Number(n) >= 0 && Number(n) <= dur).map(n => Math.round(Number(n) * 1000) / 1000);
    if (!onsets.length) {
      onsets = beats.filter((_, idx) => idx % 2 === 0);
    }

    const downbeatSet = new Set(downbeats);
    const secondBeats = [];
    for (let sec = 0; sec < dur; sec++) {
      const sDown = downbeats.filter(b => b >= sec && b < sec + 1);
      const sBeats = beats.filter(b => b >= sec && b < sec + 1);
      const sOnsets = onsets.filter(o => o >= sec && o < sec + 1);
      let action = 'sustain';
      let beatCue = '〰️ 律动延续 · 紧贴口播重音稳态推进';
      if (sDown.length) {
        action = 'downbeat_cut';
        beatCue = `🥁 强拍 Downbeat (${sDown[0].toFixed(2)}s) · 切大镜/主标题弹簧入场`;
      } else if (sBeats.length && mode !== 'voice_first') {
        action = 'beat_pop';
        beatCue = `🎵 正拍 Beat (${sBeats[0].toFixed(2)}s) · 花字弹出/关键词切图`;
      } else if (sOnsets.length && mode === 'high_energy') {
        action = 'onset_pulse';
        beatCue = `⚡ 鼓点 Onset (${sOnsets[0].toFixed(2)}s) · 局部缩放/光效点缀`;
      } else if (downbeatSet.has(sec)) {
        action = 'downbeat_cut';
        beatCue = `🥁 强拍 Downbeat (${sec.toFixed(2)}s) · 切大镜`;
      }
      secondBeats.push({ sec, downbeats: sDown, beats: sBeats, onsets: sOnsets.slice(0, 4), action, beatCue });
    }

    return {
      engine: String(opts.engine || prev.engine || 'bpm-grid-predictor'),
      mode,
      bpm,
      meter: '4/4',
      durationSec: dur,
      beats: beats.slice(0, 320),
      downbeats: downbeats.slice(0, 120),
      onsets: onsets.slice(0, 240),
      sceneCuts: sceneCuts.slice(0, 120),
      secondBeats,
      cliCommand: '~/.gemini/venvs/beat-sync/bin/python ~/.gemini/config/skills/video-1to1-iteration-engine/scripts/beat_rhythm_align.py --audio "<bgm.mp3>" --duration ' + dur
    };
  }

  const ROLL_TRACK_DEFINITIONS = [
    { key: 'aRoll', code: 'A-Roll', kind: 'video', mode: 'continuous', priority: 'P0', label: 'A-Roll 主画布/主体与核心动作', hint: '口播人物或主叙事舞台画布、主体动作与核心操作流程' },
    { key: 'bRoll', code: 'B-Roll', kind: 'video', mode: 'trigger', priority: 'P0', label: 'B-Roll 图片贴片与关键词轮播', hint: '紧扣文案关键词的高频背景图/证据卡轮播（≤3.5s切换）' },
    { key: 'cRoll', code: 'C-Roll', kind: 'video', mode: 'trigger', priority: 'P0', label: 'C-Roll 文字特效（入场/停留/键出）', hint: '标题花字、关键词高亮、弹簧弹入与渐隐键出动效工程' },
    { key: 'dRoll', code: 'D-Roll', kind: 'video', mode: 'trigger', priority: 'P1', label: 'D-Roll 视频叠加与抖音特效转场', hint: '流光扫过、焦点放大、画中画动态素材与 0.16s 擦除转场' },
    { key: 'eRoll', code: 'E-Roll', kind: 'video', mode: 'continuous', priority: 'P1', label: 'E-Roll 整体画面布局与元素构成', hint: '70%主舞台 + 30%主体占比、前景/中景/背景层级与顶底12%安全区' },
    { key: 'fRoll', code: 'F-Roll', kind: 'video', mode: 'continuous', priority: 'P2', label: 'F-Roll 调色滤镜、美颜与氛围层', hint: '暗黑曜石底纹/质感暗角/人物磨皮锐化或局部光晕装饰' },
    { key: 'rRoll', code: 'R-Roll', kind: 'video', mode: 'trigger', priority: 'P2', label: 'R-Roll 其他扩展与兜底装饰层', hint: '顶部进度HUD、品牌角标、合规提示、评论引导彩蛋与非标补位层' },
    { key: 'audioVO', code: 'VO 音轨', kind: 'audio', mode: 'continuous', priority: 'P0', label: '原声 / 旁白人声轨（全片贯穿）', hint: '整条完整口播音轨一次直出，标明重音气口与对齐秒点' },
    { key: 'audioBGM', code: 'BGM 音轨', kind: 'audio', mode: 'continuous', priority: 'P0', label: '背景音乐轨（贯穿铺底 + 起伏）', hint: '2000首纯器乐库侧链闪避（-28 LUFS 人声段 / -16 LUFS 空隙推高）' },
    { key: 'audioSFX', code: 'SFX 音效轨', kind: 'audio', mode: 'trigger', priority: 'P0', label: '动效配套音效轨（逐秒节点触发）', hint: '仅在动效入场/转场/键出节点触发 whoosh/pop/ding（含毫秒点与渐入渐出）' }
  ];

  function estimatePerSecondTokenCost(totalDurationSec = 30) {
    const dur = Math.max(1, Math.min(120, Math.round(Number(totalDurationSec) || 30)));
    const gridCount = Math.ceil(dur / 15);
    const contactSheetVisionTokens = gridCount * 1600;
    const rawPerFrameVisionTokens = dur * 1600;
    const timelineScriptTokens = dur * 150;
    const totalContactCost = contactSheetVisionTokens + timelineScriptTokens;
    const totalRawCost = rawPerFrameVisionTokens + timelineScriptTokens;
    const savedRatio = totalRawCost > 0 ? Math.round(((totalRawCost - totalContactCost) / totalRawCost) * 100) : 0;
    return {
      durationSec: dur,
      samplingMode: '1fps_contact_sheet_5x3',
      contactSheetCount: gridCount,
      contactSheetVisionTokens,
      timelineScriptTokens,
      totalEstimatedTokens: totalContactCost,
      rawPerFrameTokens: totalRawCost,
      savedPercent: savedRatio,
      summary: `${dur}s 视频按 1fps 拼图接触表（${gridCount} 张图）拉片 ≈ ${Math.round(totalContactCost / 100) / 10}K tokens（比逐秒原图直传省 ${savedRatio}%）`
    };
  }

  function parseShotDurationRange(shot, idx, fallbackSliceSec = 5) {
    const raw = String(shot?.duration || '').trim();
    const m = raw.match(/(\d+(?:\.\d+)?)\s*[-~到]\s*(\d+(?:\.\d+)?)/);
    if (m) {
      const s = Math.max(0, Math.round(Number(m[1])));
      const e = Math.max(s + 1, Math.round(Number(m[2])));
      return { start: s, end: e };
    }
    const start = idx * fallbackSliceSec;
    return { start, end: start + fallbackSliceSec };
  }

  function formatSecRange(sec) {
    const fmt = n => {
      const m = Math.floor(n / 60);
      const s = n % 60;
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };
    return `${fmt(sec)}-${fmt(sec + 1)}`;
  }

  function buildPerSecondTimeline(project = {}, scriptTableInput = null, opts = {}) {
    const embed = opts.embedHiCreator !== undefined ? opts.embedHiCreator === true : project.embedHiCreator === true;
    const rows = Array.isArray(scriptTableInput) && scriptTableInput.length
      ? scriptTableInput
      : (Array.isArray(project.scriptTable) && project.scriptTable.length
        ? project.scriptTable
        : buildAutoSlicedScriptTable(opts.totalDurationSec || project?.sliceSpec?.totalDurationSec || 30, {
            castMode: project?.characterSpec?.mode || 'single',
            embedHiCreator: embed,
            title: project?.title || '',
            refFrameUrl: project?.sourceCoverUrl || '',
            bgmTitle: project?.bgmTrack?.title || ''
          }));
    const sliceSec = Math.max(2, Math.min(15, Number(project?.sliceSpec?.sliceSec || 5)));
    const ranges = rows.map((r, idx) => ({ row: r, idx, ...parseShotDurationRange(r, idx, sliceSec) }));
    const maxEnd = ranges.reduce((acc, item) => Math.max(acc, item.end), 0);
    const totalSec = Math.max(1, Math.min(120, Math.round(Number(opts.totalDurationSec ?? project?.sliceSpec?.totalDurationSec ?? maxEnd) || 30)));
    const carouselInterval = Math.max(1.5, Math.min(8, Number(project?.layerPrioritySpec?.carouselIntervalSec || 3.5)));
    const bgmName = String(project?.bgmTrack?.title || '轻快纯器乐 BGM').trim();
    const isDual = (project?.characterSpec?.mode || 'single') === 'dual';
    const beatSpec = opts.beatSyncSpec || project?.beatSyncSpec || buildBeatSyncSpec(project, null, { durationSec: totalSec });
    const secBeatMap = new Map((Array.isArray(beatSpec?.secondBeats) ? beatSpec.secondBeats : []).map(b => [Number(b.sec), b]));

    const timeline = [];
    for (let sec = 0; sec < totalSec; sec++) {
      const matched = ranges.find(rg => sec >= rg.start && sec < rg.end) || ranges[Math.min(ranges.length - 1, Math.floor(sec / sliceSec))] || ranges[0];
      const shot = matched?.row || {};
      const shotStart = matched ? matched.start : 0;
      const shotEnd = matched ? matched.end : totalSec;
      const shotLen = Math.max(1, shotEnd - shotStart);
      const offset = sec - shotStart;
      const isShotStart = offset === 0;
      const isShotEnd = offset === shotLen - 1;
      const isHookSec = sec < 3;
      const isEmbedWindow = embed && (totalSec <= 5 ? sec >= totalSec - 2 : sec >= totalSec - Math.max(4, Math.ceil(totalSec * 0.25)));
      const bgKws = Array.isArray(shot.bgKeywords) ? shot.bgKeywords.slice(0, 3).join('·') : '主题关键词';
      const isCarouselFlip = sec === 0 || (sec % Math.max(2, Math.round(carouselInterval)) === 0);

      const visualElements = [
        isShotStart ? '主标题花字卡片' : '核心要点浮层',
        shot.bgImageUrl ? `关键词背景图(${bgKws})` : `深色曜石主舞台(${bgKws})`,
        isEmbedWindow ? 'Hi Creator 功能实操框' : (isHookSec ? '强对比结果证据卡' : '数据进度/步骤组件'),
        '底部单行安全区字幕'
      ].join(' + ');

      const frameComposition = [
        `前景:${isShotStart ? '顶部进度HUD+弹簧主标题卡' : '要点浮动标签'}+底部安全区字幕(y:1600..1920净空)`,
        `中景:${isEmbedWindow ? '30% Hi Creator 实操聚焦窗' : (isDual ? '30% 双人对话主体' : '30% 核心数据/证据卡')}`,
        `背景:70% ${shot.bgImageUrl ? `关键词实图(${bgKws})` : '深色曜石微网格'} + F-Roll暗角`
      ].join(' | ');

      const aRoll = isHookSec
        ? `【主画布钩子】${shot.speakerRole || (isDual ? '双人对话主体' : '单人旁白主舞台')}开场直出结果对比，定住注意力`
        : (isEmbedWindow
          ? '【主画布实操】右侧展示 Hi Creator 海外达人精准筛选与自动建联动态流程，主舞台稳态推进'
          : `【主画布推进】${shot.shotNo || 'S01'} 围绕「${String(shot.line || '').slice(0, 26) || '核心步骤拆解'}」保持主体构图`);

      const bRoll = isCarouselFlip
        ? `【P0 轮播切图】依据词[${bgKws}]切换第 ${Math.floor(sec / Math.max(2, Math.round(carouselInterval))) + 1} 张高清素材底图（驻留≤${carouselInterval}s）`
        : `【B-Roll 持图】保持[${bgKws}]底图微推拉(scale 1.0→1.03)，防静态僵硬`;

      const cRoll = isShotStart
        ? '【文字入场】主标题/关键词花字由上及下阻尼弹簧掉入(spring ω=14.5, ζ=0.72, 220ms)，金白描边高亮'
        : (isShotEnd
          ? '【文字键出】本镜花字卡片向上收拢+透明度渐隐键出(easeOutCubic 160ms)，清屏防叠字'
          : '【文字停留】核心词条稳态微脉冲聚焦，同步底部字幕逐词高亮');

      const dRoll = isShotStart
        ? '【视频特效切入】0.16s 干脆方向擦除/光效扫过 + 局部 1.12x 放大聚焦'
        : (isShotEnd
          ? '【转场预备】边缘流光收束 + 镜头缩放衔接下一镜(0.16s)'
          : '【轻特效点缀】微粒子暗场呼吸与光标点击波纹（不遮挡主体）');

      const eRoll = shot.frameRatioDesc || shot.shotScale || '70%主场景舞台 + 30%视觉焦点卡片（顶底12%安全区）';
      const fRoll = '深色曜石 #06080F 暗角调色 + 对比度+8 + 锐化+10（无数字人/无杂乱贴纸）';
      const rRoll = isEmbedWindow
        ? '【角标/落版】右上角极简 Hi Creator 进度 HUD + 结尾引导互动提示（不遮主体）'
        : (sec === 0
          ? '【进度HUD启动】顶部细进度条点亮 + 首秒定格微推镜保护'
          : (isShotEnd ? '【转场收束】本镜角标与 HUD 同步平滑衔接下一镜' : '【HUD维持】顶部极细进度条随时间推进'));

      const animationSpec = isShotStart
        ? (isDual
          ? '镜头推近1.00→1.06(320ms) + 角色开口同步切镜聚焦(0ms嘴型对齐)'
          : '镜头推近1.00→1.05(300ms) + 主舞台卡片Z轴层叠拉开')
        : (isShotEnd
          ? '镜头微缩1.05→1.00(200ms) + 主体动作定帧收势准备切镜'
          : (isDual
            ? '角色自然手势+连续口型驱动 + 背景缓推(scale 1.01→1.03)'
            : '主舞台数据/指针连续动画推进 + 背景缓推(scale 1.01→1.03)'));

      const motionSpec = isShotStart
        ? '入场+0.00s: C-Roll由上及下spring(ω=14.5,ζ=0.72,220ms) + D-Roll 0.16s擦除与1.12x局部放大'
        : (isShotEnd
          ? '键出+0.75s: 花字上收easeOutCubic(160ms)渐隐 + D-Roll流光收束衔接0.16s转场'
          : (isCarouselFlip
            ? '切图+0.00s: B-Roll关键词底图3.5s轮播切换(crossfade 180ms) + 花字脉冲+光标波纹'
            : '停留0.00-1.00s: 词条微脉冲 + 逐词字幕高亮 + 微粒子呼吸'));

      const lineSnippet = String(shot.line || '').trim();
      const audioVO = isHookSec
        ? `【贯穿VO·钩子重音】${lineSnippet.slice(0, 36) || '开场直接抛出核心痛点与结果'}（语速1.14x，咬字清晰）`
        : `【贯穿VO】${lineSnippet.slice(0, 36) || `第 ${sec + 1} 秒语义推进`}${isShotEnd ? '（句末留 115ms 气口）' : ''}`;

      const audioBGM = sec === 0
        ? `【贯穿BGM·开场切入】${bgmName} 鼓点切入，随即侧链压低至 -28 LUFS 让位人声`
        : (isShotEnd && sec >= totalSec - 2
          ? `【贯穿BGM·收尾】${bgmName} 保持 -24 LUFS 尾音自然淡出（全片锁定 -14.8 LUFS）`
          : `【贯穿BGM·铺底】${bgmName} 侧链闪避 -28 LUFS 稳定律动（无人声空隙自动推高至 -16 LUFS）`);

      const audioSFX = sec === 0
        ? '【节点SFX·开场重击】+0.00s impact+whoosh(-14 LUFS, fadeIn 20ms/fadeOut 120ms)'
        : (isShotStart
          ? `【节点SFX·入场】${String(sec).padStart(2, '0')}.00s 弹簧 pop + 轻 whoosh 同步 C-Roll 入场（-16 LUFS, fadeOut 100ms）`
          : (isShotEnd
            ? `【节点SFX·键出】${String(sec).padStart(2, '0')}.75s 轻风擦除 swipe fade-out（180ms）衔接下一镜`
            : (isCarouselFlip
              ? `【节点SFX·切图】${String(sec).padStart(2, '0')}.10s 轻微 click/tick 反馈音（-20 LUFS）`
              : '【SFX 静默】本秒无新动效节点，保持音效留白避免听觉噪音')));

      const actionNote = isShotStart
        ? '切镜入场：A/B/C/D 同步启动，抛关键信息并触发节点 SFX'
        : (isShotEnd
          ? '键出收拢：动作收势+文字淡出+气口留白+转场预备'
          : (isCarouselFlip ? '切图互动：背景图按关键词轮播切换 + 光标点击焦点高亮' : '稳态推进：口播语义、主体动画与画面组件咬合'));
      const sb = secBeatMap.get(sec);
      const beatCue = sb?.beatCue || (sec % 2 === 0 ? `🥁 强拍/正拍卡点 (${sec.toFixed(2)}s)` : '〰️ 律动延续');

      timeline.push({
        sec,
        timeRange: formatSecRange(sec),
        shotNo: shot.shotNo || `S${String((matched?.idx || 0) + 1).padStart(2, '0')}`,
        beatCue,
        frameComposition,
        visualElements,
        animationSpec,
        motionSpec,
        aRoll,
        bRoll,
        cRoll,
        dRoll,
        eRoll,
        fRoll,
        rRoll,
        audioVO,
        audioBGM,
        audioSFX,
        actionNote
      });
    }
    return timeline;
  }

  function buildRollArchitectureSpec(project = {}, scriptTableInput = null, timelineInput = null) {
    const timeline = Array.isArray(timelineInput) && timelineInput.length
      ? timelineInput
      : buildPerSecondTimeline(project, scriptTableInput);
    const dur = timeline.length || Number(project?.sliceSpec?.totalDurationSec || 30);
    const sfxTriggerSecs = timeline.filter(t => !String(t.audioSFX || '').includes('静默')).map(t => t.sec);
    const carouselFlipSecs = timeline.filter(t => String(t.bRoll || '').includes('P0 轮播切图')).map(t => t.sec);
    const textEnterSecs = timeline.filter(t => String(t.cRoll || '').includes('入场')).map(t => t.sec);
    const textExitSecs = timeline.filter(t => String(t.cRoll || '').includes('键出')).map(t => t.sec);
    return {
      standard: 'jianying_multi_track_v2',
      granularitySec: 1,
      durationSec: dur,
      tracks: ROLL_TRACK_DEFINITIONS.map(t => ({ ...t })),
      continuousTracks: ['A-Roll', 'E-Roll', 'F-Roll', 'VO', 'BGM'],
      triggerTracks: ['B-Roll', 'C-Roll', 'D-Roll', 'R-Roll', 'SFX'],
      keyNodes: {
        sfxTriggerSecs,
        carouselFlipSecs,
        textEnterSecs,
        textExitSecs
      },
      tokenBudget: estimatePerSecondTokenCost(dur)
    };
  }

  function exportPerSecondTimelineCsv(project = {}) {
    const timeline = Array.isArray(project.secondTimeline) && project.secondTimeline.length
      ? project.secondTimeline
      : buildPerSecondTimeline(project, project.scriptTable);
    const header = [
      '秒数区间(1s精度)',
      '所属镜号',
      '鼓点与节奏卡点',
      '画面组成(前景/中景/背景)',
      '画面元素组成',
      '本秒核心动作',
      '动画(镜头/主体/口型)',
      '动效(UI/花字/转场)',
      'A-Roll(主画布与主体动作)',
      'B-Roll(图片贴片与轮播)',
      'C-Roll(文字特效入场/键出)',
      'D-Roll(视频叠加与特效转场)',
      'E-Roll(整体布局与占比)',
      'F-Roll(调色滤镜与美颜氛围)',
      'R-Roll(其他扩展层)',
      'VO音轨(贯穿原声/旁白)',
      'BGM音轨(贯穿铺底与起伏)',
      'SFX音效轨(节点触发与渐出)'
    ].map(csvEscapeCell).join(',');
    const lines = timeline.map(t => [
      t.timeRange || formatSecRange(Number(t.sec) || 0),
      t.shotNo || 'S01',
      t.beatCue || '',
      t.frameComposition || '',
      t.visualElements || '',
      t.actionNote || '',
      t.animationSpec || '',
      t.motionSpec || '',
      t.aRoll || '',
      t.bRoll || '',
      t.cRoll || '',
      t.dRoll || '',
      t.eRoll || '',
      t.fRoll || '',
      t.rRoll || '',
      t.audioVO || '',
      t.audioBGM || '',
      t.audioSFX || ''
    ].map(csvEscapeCell).join(','));
    return '\uFEFF' + [header, ...lines].join('\r\n');
  }

  const COPY_STOPWORDS = new Set([
    '的', '了', '在', '是', '我', '你', '他', '她', '它', '们', '这', '那', '有', '和', '与', '或',
    '也', '都', '就', '会', '要', '把', '被', '让', '给', '到', '从', '向', '对', '用', '做', '再',
    '一个', '怎么', '如何', '为什么', '每天', '今天', '现在', '已经', '可以', '需要', '进行', '通过',
    '关于', '以及', '还有', '然后', '或者', '但是', '如果', '这个', '那个', '一些', '全部', '所有',
    '对应', '在此', '填写', '时间段', '口播', '片段', '整条', '音轨', '直出', '对齐',
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'how', 'why', 'what', 'you', 'are', 'can'
  ]);

  const DOMAIN_COPY_KEYWORDS = [
    'hicreator', 'kol', 'agent', 'ai', 'excel', 'ppt', 'saas', 'api', 'mcp', 'n8n', 'coze', 'dify',
    'cursor', 'claude', 'codex', 'deepseek', 'gemini', 'openai', 'chatgpt', 'remotion', 'flow', 'veo',
    'shopify', 'tiktok', 'youtube', 'github', 'workflow', 'crm', 'roi', 'edm',
    '海外达人', '达人建联', '海外增长', '一人公司', '自动化', '工作流', '智能体', '提示词',
    '爆款', '复刻', '代码', '终端', '表格', '看板', '邮箱', '邮件', '剪辑', '动效', '口播', '配音',
    '字幕', '封面', '背景', '数据', '漏斗', '转化', '收益', '时钟', '跨时区', '品牌', '出海', '跨境',
    '独立站', '自媒体', '小红书', '抖音', '视频', '教程', '实操', '工具', '神器', '清单', '模板'
  ];

  function extractCopyKeywords(text = '', extraKeywords = []) {
    const scores = new Map();
    const addKw = (raw, weight = 1) => {
      const k = String(raw || '').trim();
      if (!k || k.length < 2 || k.length > 36) return;
      const low = k.toLowerCase();
      if (COPY_STOPWORDS.has(low)) return;
      scores.set(low, { term: k, score: (scores.get(low)?.score || 0) + weight });
    };
    const extras = Array.isArray(extraKeywords)
      ? extraKeywords
      : String(extraKeywords || '').split(/[,，、;；|\s]+/);
    for (const ek of extras) addKw(ek, 5);

    const rawText = String(text || '');
    const lowText = rawText.toLowerCase();
    for (const dt of DOMAIN_COPY_KEYWORDS) {
      if (lowText.includes(dt)) addKw(dt, 4);
    }
    for (const en of rawText.match(/[A-Za-z][A-Za-z0-9_.-]{1,24}/g) || []) {
      addKw(en, 3);
    }
    for (const zhSeg of rawText.match(/[\u4e00-\u9fa5]{2,12}/g) || []) {
      if (zhSeg.length <= 4) {
        addKw(zhSeg, 2);
      } else {
        for (let i = 0; i <= zhSeg.length - 2; i++) {
          addKw(zhSeg.slice(i, i + 2), 1.5);
          if (i <= zhSeg.length - 3) addKw(zhSeg.slice(i, i + 3), 2);
        }
      }
    }
    return [...scores.values()]
      .sort((a, b) => b.score - a.score || b.term.length - a.term.length)
      .map(x => x.term)
      .slice(0, 16);
  }

  function scoreCandidateForKeywords(item, keywords = []) {
    const titleLow = String(item?.title || '').toLowerCase();
    const textLow = String(item?.text || item?.keyword || item?.category || item?.groupName || '').toLowerCase();
    const authorLow = String(item?.author || '').toLowerCase();
    let score = 0;
    const matched = [];
    for (const rawKw of keywords) {
      const k = String(rawKw || '').trim().toLowerCase();
      if (!k) continue;
      if (titleLow.includes(k)) {
        score += 12 + Math.min(6, k.length);
        matched.push(rawKw);
      } else if (textLow.includes(k)) {
        score += 8;
        matched.push(rawKw);
      } else if (authorLow.includes(k)) {
        score += 4;
        matched.push(rawKw);
      }
    }
    const likes = Math.max(0, Number(item?.likes || 0) || 0);
    if (score > 0 && likes > 0) {
      score += Math.min(6, Math.round(Math.log10(likes + 10) * 1.2 * 10) / 10);
    }
    return { score: Math.round(score * 10) / 10, keywordsMatched: [...new Set(matched)].slice(0, 6) };
  }

  const FEMALE_TEST_VOICES = [
    { id: 'female-shaonv-jingpin', name: '少女音色-beta（女声测试）', lang: '中文', gender: '女声', scene: '口播教程/Nana v6 EQ', pinned: false, speed: 1.22, studioEq: 'nana-v6' },
    { id: 'female-yujie-jingpin', name: '御姐音色-beta（女声测试）', lang: '中文', gender: '女声', scene: '商业干货/干练女声', pinned: false, speed: 1.16, studioEq: 'nana-v6' },
    { id: 'Chinese (Mandarin)_News_Anchor', name: '新闻女声（女声测试）', lang: '中文', gender: '女声', scene: '播音腔深度拆解', pinned: false, speed: 1.14, studioEq: 'nana-v6' }
  ];

  function getAvailableTestVoices() {
    return {
      defaultMale: { id: 'male-qn-jingying-jingpin', name: '精英青年音色-beta', lang: '中文', gender: '男声', scene: '商业干货/个人IP', pinned: true, speed: 1.14 },
      femaleTests: FEMALE_TEST_VOICES.map(v => ({ ...v }))
    };
  }

  function buildStoryboardGridPlan(project = {}, opts = {}) {
    const prev = project?.storyboardGrid && typeof project.storyboardGrid === 'object' ? project.storyboardGrid : {};
    const mode = (opts.gridMode || prev.gridMode) === '9grid' ? '9grid' : '15grid';
    const cols = mode === '9grid' ? 3 : 5;
    const rowsCount = 3;
    const cellsPerGrid = cols * rowsCount; // 9 or 15
    const segmentSec = Math.max(9, Math.min(15, Number(opts.segmentSec || prev.segmentSec || (mode === '9grid' ? 9 : 15)) || 15));
    const totalSec = Math.max(15, Math.min(300, Math.round(Number(opts.totalDurationSec ?? project?.sliceSpec?.totalDurationSec ?? prev.totalDurationSec ?? 30) || 30)));
    const groupCount = Math.max(1, Math.min(20, Math.ceil(totalSec / segmentSec)));
    const scriptRows = Array.isArray(opts.scriptTable) && opts.scriptTable.length
      ? opts.scriptTable
      : (Array.isArray(project?.scriptTable) && project.scriptTable.length
        ? project.scriptTable
        : buildAutoSlicedScriptTable(Math.min(120, totalSec), { title: project?.title || '', embedHiCreator: project?.embedHiCreator === true }));
    const timeline = Array.isArray(opts.secondTimeline) && opts.secondTimeline.length
      ? opts.secondTimeline
      : (Array.isArray(project?.secondTimeline) && project.secondTimeline.length
        ? project.secondTimeline
        : buildPerSecondTimeline(project, scriptRows, { totalDurationSec: Math.min(120, totalSec) }));

    const groups = [];
    for (let g = 0; g < groupCount; g++) {
      const gStart = g * segmentSec;
      const gEnd = Math.min(totalSec, gStart + segmentSec);
      const cells = [];
      for (let c = 0; c < cellsPerGrid; c++) {
        const secOffset = gStart + Math.min(segmentSec - 1, Math.floor((c * segmentSec) / cellsPerGrid));
        const tlItem = timeline[secOffset % Math.max(1, timeline.length)] || {};
        const shot = scriptRows[Math.min(scriptRows.length - 1, Math.floor((secOffset / Math.max(1, totalSec)) * scriptRows.length))] || scriptRows[0] || {};
        const primaryRoll = c % 4 === 0 ? 'A-Roll' : (c % 4 === 1 ? 'B-Roll' : (c % 4 === 2 ? 'C-Roll' : 'D-Roll/R-Roll'));
        cells.push({
          cellNo: c + 1,
          secOffset,
          timecode: `${String(Math.floor(secOffset / 60)).padStart(2, '0')}:${String(secOffset % 60).padStart(2, '0')}`,
          shotNo: tlItem.shotNo || shot.shotNo || `S${String((c % scriptRows.length) + 1).padStart(2, '0')}`,
          primaryRoll,
          visualPrompt: tlItem.frameComposition || shot.sceneDesc || `第${g + 1}组第${c + 1}格画面`,
          audioCue: tlItem.audioVO || shot.line || '连贯旁白单主声道推进',
          sfxCue: tlItem.audioSFX || (c % 3 === 0 ? 'whoosh/pop 卡点' : '无额外叠加（防抢频）'),
          rRollNote: tlItem.rRoll || '顶部进度HUD + 品牌角标（无冲突）',
          bgImageUrl: shot.bgImageUrl || shot.refFrameUrl || project?.sourceCoverUrl || ''
        });
      }
      groups.push({
        groupIndex: g + 1,
        timeRange: `${String(Math.floor(gStart / 60)).padStart(2, '0')}:${String(gStart % 60).padStart(2, '0')}-${String(Math.floor(gEnd / 60)).padStart(2, '0')}:${String(gEnd % 60).padStart(2, '0')}`,
        startSec: gStart,
        endSec: gEnd,
        cells
      });
    }

    const validation = validateMultiTrackLogic(project, timeline, { gridMode: mode, totalDurationSec: totalSec, groups });
    return {
      gridMode: mode,
      cols,
      rows: rowsCount,
      cellsPerGrid,
      segmentSec,
      totalDurationSec: totalSec,
      groupCount,
      selectedGroupIndex: Math.max(0, Math.min(groupCount - 1, Number(opts.selectedGroupIndex ?? prev.selectedGroupIndex ?? 0) || 0)),
      approved: Boolean(opts.approved ?? prev.approved),
      renderedImageUrl: String(opts.renderedImageUrl ?? prev.renderedImageUrl ?? ''),
      groups,
      logicValidation: validation
    };
  }

  function buildStoryboardGridPrompt(project = {}, groupOrIndex = 0) {
    const sg = project?.storyboardGrid && Array.isArray(project.storyboardGrid.groups) && project.storyboardGrid.groups.length
      ? project.storyboardGrid
      : buildStoryboardGridPlan(project);
    const grp = typeof groupOrIndex === 'object' && groupOrIndex && Array.isArray(groupOrIndex.cells)
      ? groupOrIndex
      : (sg.groups[Math.max(0, Math.min(sg.groups.length - 1, Number(groupOrIndex) || 0))] || sg.groups[0]);
    if (!grp) return '';
    const cols = Number(sg.cols || 5);
    const rows = Number(sg.rows || 3);
    const aspect = project?.aspect || '9:16';
    const title = String(project?.title || 'AI 短视频分镜宫格图').trim();
    const lines = [
      `Generate a high-density ${cols}x${rows} (${sg.cellsPerGrid}-panel) storyboard prompt contact sheet image for "${title}" (Group ${grp.groupIndex}/${sg.groupCount}, ${grp.timeRange}).`,
      `Visual style: Dark obsidian #06080F tech aesthetic, champagne gold #D4AF37 accents, crisp Swiss grid borders, NO digital human/avatar, aspect ratio per panel ${aspect}, clear top-left panel number badge (#01-#${String(sg.cellsPerGrid).padStart(2, '0')}).`,
      `Point-to-point A-F+R Roll panel instructions:`
    ];
    for (const cell of grp.cells || []) {
      lines.push(
        `Panel #${String(cell.cellNo).padStart(2, '0')} [${cell.timecode} | ${cell.shotNo} | ${cell.primaryRoll}]: Visual="${cell.visualPrompt || ''}" | Audio="${cell.audioCue || ''}" | SFX="${cell.sfxCue || ''}" | R-Roll="${cell.rRollNote || ''}"`
      );
    }
    return lines.join('\n');
  }

  function validateMultiTrackLogic(project = {}, timelineInput = null, gridPlan = null) {
    const timeline = Array.isArray(timelineInput) ? timelineInput : (Array.isArray(project?.secondTimeline) ? project.secondTimeline : []);
    const issues = [];
    const maxHold = Number(project?.layerPrioritySpec?.maxStaticBgHoldSec || 4.5);
    let consecutiveStatic = 0;
    for (let i = 0; i < timeline.length; i++) {
      const t = timeline[i] || {};
      const sec = Number.isFinite(Number(t.sec)) ? Number(t.sec) : i;
      const vo = String(t.audioVO || '');
      const bgm = String(t.audioBGM || '');
      const sfx = String(t.audioSFX || '');
      const bRoll = String(t.bRoll || '');
      const rRoll = String(t.rRoll || '');
      if (/双声道同时|双口播叠音|同时朗读/i.test(vo)) {
        issues.push({ sec, type: 'vo_conflict', severity: 'P0', message: `${sec}s 检测到多路 VO 叠音冲突，须保持单主声道分时对话` });
      }
      if (sfx && (sfx.match(/\+|｜|\|/g) || []).length >= 2 && !/主触发|闪避/i.test(sfx)) {
        issues.push({ sec, type: 'sfx_collision', severity: 'P1', message: `${sec}s 叠加 ≥3 路 SFX 易抢频，建议仅保留 1 路主卡点音效` });
      }
      if (bRoll && !bRoll.includes('切图') && !bRoll.includes('微推拉')) {
        consecutiveStatic += 1;
        if (consecutiveStatic > Math.ceil(maxHold)) {
          issues.push({ sec, type: 'broll_static', severity: 'P1', message: `${sec}s B-Roll 静态驻留超 ${maxHold}s，需轮播换图或微推拉` });
        }
      } else {
        consecutiveStatic = 0;
      }
      if (rRoll && bRoll && /全屏/.test(rRoll) && /全屏/.test(bRoll)) {
        issues.push({ sec, type: 'r_roll_overlap', severity: 'P0', message: `${sec}s R-Roll 与 B-Roll 同占全屏层，将遮挡主舞台` });
      }
      if (!bgm) {
        issues.push({ sec, type: 'bgm_missing', severity: 'P2', message: `${sec}s 缺少 BGM 侧链压低说明` });
      }
    }
    if (gridPlan && Array.isArray(gridPlan.groups) && gridPlan.groups.length === 0) {
      issues.push({ sec: 0, type: 'grid_empty', severity: 'P0', message: '宫格分镜为空，请先生成 9/15 宫格图' });
    }
    const p0Count = issues.filter(x => x.severity === 'P0').length;
    return {
      ok: p0Count === 0,
      issueCount: issues.length,
      p0Count,
      issues: issues.slice(0, 20),
      summary: issues.length === 0
        ? `多轨音画逻辑校验通过（${timeline.length}s 零抢频 / 单主声道 / R-Roll 不遮主画布）`
        : `检测到 ${issues.length} 处多轨音画冲突（P0:${p0Count}），建议一键修正`
    };
  }

  function autoFixMultiTrackLogic(project = {}) {
    const timeline = Array.isArray(project.secondTimeline) && project.secondTimeline.length
      ? project.secondTimeline
      : buildPerSecondTimeline(project, project.scriptTable);
    const fixedTimeline = timeline.map((t, i) => {
      const next = { ...t };
      next.audioVO = String(next.audioVO || '').replace(/双声道同时|双口播叠音|同时朗读/g, '单主声道轮流开口');
      if (!next.audioBGM) next.audioBGM = 'BGM 侧链闪避压低至 -28 LUFS';
      if (next.bRoll && !next.bRoll.includes('切图') && !next.bRoll.includes('微推拉')) {
        next.bRoll = `${next.bRoll}（微推拉 1.0→1.03 防静态）`;
      }
      if (next.rRoll && /全屏/.test(next.rRoll)) {
        next.rRoll = next.rRoll.replace(/全屏/g, '顶部HUD角标层');
      }
      if (next.sfx && (next.sfx.match(/\+|｜|\|/g) || []).length >= 2) {
        next.audioSFX = String(next.audioSFX || '').split(/[+｜|]/)[0].trim() + '（单节点主触发）';
      }
      if (next.audioSFX && (next.audioSFX.match(/\+|｜|\|/g) || []).length >= 2) {
        next.audioSFX = String(next.audioSFX).split(/[+｜|]/)[0].trim() + '（单节点主触发）';
      }
      return next;
    });
    project.secondTimeline = fixedTimeline;
    project.storyboardGrid = buildStoryboardGridPlan(project, { secondTimeline: fixedTimeline });
    return {
      project,
      validation: project.storyboardGrid.logicValidation
    };
  }

  function searchLocalMaterialImages(queryOrText = '', ctx = {}, opts = {}) {
    const queryKeywords = extractCopyKeywords(queryOrText, opts.extraKeywords || []);
    const limit = Math.max(1, Math.min(60, Number(opts.limit || 24)));
    const frameIds = ctx.frameIds instanceof Set ? ctx.frameIds : new Set();
    const rawPool = [];

    for (const cand of Array.isArray(ctx.extraCandidates) ? ctx.extraCandidates : []) {
      const url = String(cand?.imageUrl || cand?.coverUrl || '').trim();
      if (!url) continue;
      rawPool.push({
        id: cand.id || '',
        title: cand.title || '',
        text: cand.keyword || cand.category || '',
        author: cand.author || '',
        likes: Number(cand.likes || 0),
        imageUrl: url,
        source: cand.source || 'benchmarks_pool',
        sourceLabel: cand.sourceLabel || '云端素材池'
      });
    }
    for (const s of Array.isArray(ctx.sampleList) ? ctx.sampleList : []) {
      if (!s?.id) continue;
      const url = frameIds.has(s.id) ? `/ip/frames/${encodeURIComponent(s.id)}.webp` : String(s.coverUrl || '').trim();
      if (!url) continue;
      rawPool.push({
        id: s.id,
        title: s.title || s.text || s.id,
        text: s.text || '',
        author: s.author || '',
        likes: Number(s.likes || 0),
        imageUrl: url,
        source: 'material_frames',
        sourceLabel: '内置素材帧'
      });
    }
    for (const v of Array.isArray(ctx.videos) ? ctx.videos : []) {
      const cov = String(v?.coverUrl || '').trim();
      if (!cov) continue;
      rawPool.push({
        id: v.id || '',
        title: v.title || v.douyinTitle || v.xhsTitle || '',
        text: `${v.groupName || ''} ${v.douyinTags || ''}`,
        author: v.requester || 'xisha',
        likes: v.featured ? 50000 : 5000,
        imageUrl: cov,
        source: 'media_videos',
        sourceLabel: '成片封面库'
      });
    }

    const seen = new Set();
    const out = [];
    for (const item of rawPool) {
      if (!item.imageUrl || seen.has(item.imageUrl)) continue;
      const scored = scoreCandidateForKeywords(item, queryKeywords);
      if (queryKeywords.length && scored.score <= 0 && rawPool.length > limit) continue;
      seen.add(item.imageUrl);
      out.push({
        ...item,
        score: scored.score || 0.5,
        keywordsMatched: scored.keywordsMatched
      });
    }
    out.sort((a, b) => b.score - a.score || b.likes - a.likes);
    return { queryKeywords, items: out.slice(0, limit) };
  }

  function autoFillBackgroundCarousel(scriptTable = [], candidates = [], opts = {}) {
    const rows = Array.isArray(scriptTable) ? scriptTable : [];
    const pool = (Array.isArray(candidates) ? candidates : []).filter(c => c && (c.imageUrl || c.coverUrl)).map(c => ({
      ...c,
      imageUrl: String(c.imageUrl || c.coverUrl || '').trim()
    }));
    const intervalSec = Math.min(8, Math.max(1.5, Number(opts.carouselIntervalSec || 3.5) || 3.5));
    const overwriteExisting = Boolean(opts.overwriteExisting);
    const usedCounts = new Map();
    let prevUrl = '';
    const slots = [];

    const nextRows = rows.map((row, idx) => {
      const r = row && typeof row === 'object' ? row : {};
      const shotNo = r.shotNo || `S${String(idx + 1).padStart(2, '0')}`;
      const shotText = [r.line, r.adaptedLine, r.bgDesc, r.sceneDesc, opts.title].filter(Boolean).join(' ');
      const shotKws = extractCopyKeywords(shotText, r.bgKeywords || r.backgroundLayer?.keywords || opts.extraKeywords || []);
      const existingImg = String(r.bgImageUrl || r.backgroundLayer?.imageUrl || '').trim();

      let chosen = null;
      if (existingImg && !overwriteExisting && existingImg !== prevUrl) {
        chosen = { imageUrl: existingImg, title: r.backgroundLayer?.matchedTitle || '已填背景图', source: r.bgSource || r.backgroundLayer?.source || 'manual', score: 100 };
      } else if (pool.length) {
        const ranked = pool.map(cand => {
          const sc = scoreCandidateForKeywords({ ...cand, text: `${cand.keyword || ''} ${cand.text || ''}` }, shotKws);
          const used = usedCounts.get(cand.imageUrl) || 0;
          const adjacentPenalty = cand.imageUrl === prevUrl && pool.length > 1 ? 60 : 0;
          const repeatPenalty = used * 15;
          const eff = sc.score + Number(cand.score || 0) * 0.2 - adjacentPenalty - repeatPenalty;
          return { cand, eff, matched: sc.keywordsMatched };
        }).sort((a, b) => b.eff - a.eff);
        const top = ranked[0];
        if (top) {
          chosen = {
            imageUrl: top.cand.imageUrl,
            title: top.cand.title || '',
            source: top.cand.source || 'benchmarks_pool',
            score: Math.max(1, Math.round(top.eff))
          };
        }
      }

      const finalUrl = chosen?.imageUrl || existingImg || '';
      if (finalUrl) {
        prevUrl = finalUrl;
        usedCounts.set(finalUrl, (usedCounts.get(finalUrl) || 0) + 1);
      }
      const bgDesc = String(r.bgDesc || r.backgroundLayer?.desc || r.sceneDesc || '').trim();
      const bgSource = chosen?.source || r.bgSource || r.backgroundLayer?.source || (finalUrl ? 'keyword_search' : '');
      const bgCarouselSec = Math.min(4.5, Math.max(1.5, Number(r.bgCarouselSec || r.backgroundLayer?.carouselSec || intervalSec) || intervalSec));
      const bgLayer = {
        desc: bgDesc,
        keywords: shotKws.slice(0, 6),
        imageUrl: finalUrl,
        carouselSec: bgCarouselSec,
        carouselOrder: idx + 1,
        source: bgSource,
        matchedTitle: chosen?.title || ''
      };
      slots.push({
        shotNo,
        duration: r.duration || '',
        keywords: bgLayer.keywords,
        bgDesc,
        matchedImageUrl: finalUrl,
        matchedTitle: chosen?.title || '',
        matchedSource: bgSource,
        matchScore: chosen?.score || 0,
        carouselOrder: idx + 1,
        carouselSec: bgCarouselSec,
        status: finalUrl ? 'filled' : 'pending'
      });
      return {
        ...r,
        bgDesc,
        bgKeywords: bgLayer.keywords,
        bgImageUrl: finalUrl,
        bgCarouselSec,
        bgCarouselOrder: idx + 1,
        bgSource,
        refFrameUrl: r.refFrameUrl || finalUrl,
        backgroundLayer: bgLayer
      };
    });

    const distinctImages = new Set(slots.map(s => s.matchedImageUrl).filter(Boolean));
    return {
      scriptTable: nextRows,
      slots,
      filledCount: slots.filter(s => s.matchedImageUrl).length,
      distinctImageCount: distinctImages.size,
      carouselIntervalSec: intervalSec
    };
  }

  function buildMotionDeconstructionSpec(project = {}, scriptTable = []) {
    const existing = project?.motionDeconstruction && typeof project.motionDeconstruction === 'object' ? project.motionDeconstruction : {};
    const rows = Array.isArray(scriptTable) && scriptTable.length ? scriptTable : (Array.isArray(project.scriptTable) ? project.scriptTable : []);
    const keyMoments = rows.map((r, idx) => {
      const ml = r.motionLayer && typeof r.motionLayer === 'object' ? r.motionLayer : {};
      return {
        shotNo: r.shotNo || `S${String(idx + 1).padStart(2, '0')}`,
        timecode: r.duration || '',
        visualCue: r.bgDesc || r.sceneDesc || '主舞台背景锚点',
        semanticIntent: r.line || `第 ${idx + 1} 镜语义推进`,
        motionType: r.motionHierarchy || ml.hierarchy || '顶层HUD → 主舞台弹簧UI',
        priority: r.motionPriority || ml.priority || 'P0',
        params: r.motionParams || ml.params || r.uiMotionDesc || 'spring(ω=14.5, ζ=0.72)'
      };
    });
    return {
      motionPriority: existing.motionPriority || 'P0',
      benchmarkVisualLogic: existing.benchmarkVisualLogic || `基于「${String(project?.title || '当前对标').slice(0, 60)}」画面与口播语义拆解：背景底图每 ${project?.layerPrioritySpec?.carouselIntervalSec || 3.5}s 轮播切换，P0 动效层独立承载章节进度、弹簧卡片、局部高倍放大与 0.16s 擦除转场。`,
      targetTransitionSec: Number(existing.targetTransitionSec || 0.18),
      layers: Array.isArray(existing.layers) && existing.layers.length ? existing.layers : [
        { layerName: '顶层进度HUD层', role: '章节进度条与节点状态', priority: 'P0', enterTiming: '0.00s', animationSpec: '顶部由上及下滑入 + 金色进度流动', easingOrSpring: 'easeOutCubic', sfxSync: 'ding 卡点' },
        { layerName: '主舞台UI交互层', role: '数据卡片/终端/弹窗动效', priority: 'P0', enterTiming: '0.12s', animationSpec: '错峰弹簧弹出 + 光标波纹聚焦', easingOrSpring: 'spring(ω=14.5, ζ=0.72)', sfxSync: 'click/pop ±16ms' },
        { layerName: '转场与光效层', role: '切镜动势与微景深分离', priority: 'P0', enterTiming: '切镜前0.16s', animationSpec: '0.16s 横移/擦除转场（零叠化重影）', easingOrSpring: 'cubic-bezier(0.22,1,0.36,1)', sfxSync: 'whoosh/impact' }
      ],
      keyMoments
    };
  }

  function buildBackgroundCoreSpec(project = {}, scriptTable = []) {
    const existing = project?.backgroundCore && typeof project.backgroundCore === 'object' ? project.backgroundCore : {};
    const rows = Array.isArray(scriptTable) && scriptTable.length ? scriptTable : (Array.isArray(project.scriptTable) ? project.scriptTable : []);
    const allText = [project.title, ...rows.map(r => `${r.line || ''} ${r.bgDesc || ''} ${r.sceneDesc || ''}`)].filter(Boolean).join(' ');
    const extractedKeywords = extractCopyKeywords(allText, existing.extractedKeywords || []);
    const intervalSec = Number(existing.carouselIntervalSec || project?.layerPrioritySpec?.carouselIntervalSec || 3.5);
    const slots = rows.map((r, idx) => {
      const bgl = r.backgroundLayer && typeof r.backgroundLayer === 'object' ? r.backgroundLayer : {};
      const imgUrl = String(r.bgImageUrl || bgl.imageUrl || r.refFrameUrl || '').trim();
      const kws = Array.isArray(r.bgKeywords) && r.bgKeywords.length
        ? r.bgKeywords
        : (Array.isArray(bgl.keywords) && bgl.keywords.length ? bgl.keywords : extractCopyKeywords(`${r.line || ''} ${r.bgDesc || ''}`).slice(0, 5));
      return {
        shotNo: r.shotNo || `S${String(idx + 1).padStart(2, '0')}`,
        duration: r.duration || '',
        keywords: kws,
        bgDesc: r.bgDesc || bgl.desc || r.sceneDesc || '',
        matchedImageUrl: imgUrl,
        matchedTitle: bgl.matchedTitle || (imgUrl ? `背景图 #${idx + 1}` : ''),
        matchedSource: r.bgSource || bgl.source || (imgUrl ? 'manual' : ''),
        matchScore: imgUrl ? 90 : 0,
        carouselOrder: Number(r.bgCarouselOrder || bgl.carouselOrder || idx + 1),
        carouselSec: Number(r.bgCarouselSec || bgl.carouselSec || intervalSec),
        status: imgUrl ? 'filled' : 'pending'
      };
    });
    return {
      carouselPriority: existing.carouselPriority || 'P0',
      carouselIntervalSec: intervalSec,
      maxHoldSec: Number(existing.maxHoldSec || project?.layerPrioritySpec?.maxStaticBgHoldSec || 4.5),
      autoKeywordExtract: existing.autoKeywordExtract !== false,
      extractedKeywords,
      searchSources: Array.isArray(existing.searchSources) && existing.searchSources.length ? existing.searchSources : ['benchmarks_pool', 'media_videos', 'material_frames', 'everyinfra_media'],
      slots,
      candidateGallery: Array.isArray(existing.candidateGallery) ? existing.candidateGallery : []
    };
  }

  function computeSliceRule(totalDurationSec = 30) {
    const raw = Number(totalDurationSec);
    const dur = Number.isFinite(raw) && raw > 0 ? Math.min(600, Math.round(raw)) : 30;
    let sliceSec = 5;
    let label = '5秒/镜（30-60s按5秒切片，每3秒截参考帧，严控≤15s）';
    if (dur <= 15) {
      sliceSec = 3;
      label = '3秒/镜（≤15s短片按3秒切片，每3秒截参考帧）';
    } else if (dur > 60) {
      sliceSec = 10;
      label = '10秒/镜（>60s长片按10秒切片，硬上限≤15s）';
    }
    return {
      totalDurationSec: dur,
      sliceSec,
      sampleSec: 3,
      maxSliceSec: 15,
      sliceCount: Math.max(1, Math.min(60, Math.ceil(dur / sliceSec))),
      label
    };
  }

  function buildAutoSlicedScriptTable(totalDurationSec = 30, opts = {}) {
    const rule = computeSliceRule(totalDurationSec);
    const castMode = opts.castMode === 'dual' ? 'dual' : 'single';
    const baseCover = String(opts.refFrameUrl || '').trim();
    const bgmLabel = String(opts.bgmTitle || '轻快纯器乐 BGM（整条连贯混音）').trim();
    const gallery = Array.isArray(opts.backgroundGallery) ? opts.backgroundGallery : [];
    const defaultCarouselSec = Math.min(4.5, Math.max(2.5, Math.min(3.5, rule.sliceSec)));
    const rows = [];
    for (let i = 0; i < rule.sliceCount; i++) {
      const start = i * rule.sliceSec;
      const end = Math.min(rule.totalDurationSec, (i + 1) * rule.sliceSec);
      const sampleAt = Math.min(rule.totalDurationSec, start + (i % 2 === 0 ? 0 : 3));
      const shotScale = i === 0 ? '近景钩子 · 主体30% + 场景70%' : (i % 2 === 1 ? '中景实操 · 主舞台70% + UI 30%' : '远/中景切换 · 70%空间留白');
      const speakerRole = castMode === 'dual' ? (i % 2 === 0 ? '角色A（旁白/提问）' : '角色B（回答/拆解）') : '单人旁白（沉稳男声）';
      const lipSyncNote = castMode === 'dual' ? '双人对话各自独立音色与嘴型' : '纯视觉/单旁白无多余数字人嘴型';
      const shotNo = `S${String(i + 1).padStart(2, '0')}`;
      const duration = `${start}-${end}s`;
      const isEmbedSlot = opts.embedHiCreator !== false && (rule.sliceCount === 1 || i === rule.sliceCount - 1 || (rule.sliceCount >= 3 && i === rule.sliceCount - 2));
      const lineText = i === 0
        ? (rule.sliceCount === 1
          ? '【前3秒钩子 + Hi Creator 功能植入】痛点直出并自然引出 Hi Creator 海外达人精准筛选与自动建联闭环…'
          : '【前3秒钩子】在此填写对应时间段口播词（整条连贯音轨对齐）…')
        : (isEmbedSlot
          ? `【${duration} · 必嵌 Hi Creator 广告点与功能点】自然切入 Hi Creator（读作 Hi Creator）：海外达人精准筛选 + 多邮箱自动建联 + 回复率与 ROI 追踪…`
          : `【${duration}】对应口播片段（整条音轨直出，不拆碎段）…`);
      const bgDesc = isEmbedSlot
        ? `【${duration} 纯背景层 · hiCreator 功能实操】深色曜石工作台展示 hiCreator 海外达人筛选/自动建联/ROI 看板（与动效分离，支持高频轮播切换）`
        : `【${duration} 纯背景层】深色曜石空间与主场景构图（与动效分离，支持高频轮播切换）`;
      const shotImg = gallery[i]?.imageUrl || (i === 0 ? baseCover : '');
      const kws = extractCopyKeywords(`${opts.title || ''} ${lineText}`, opts.keywords || []);
      const motionHierarchy = i === 0
        ? '顶层进度HUD → 钩子主标题弹簧入场 → 局部聚焦放大'
        : '章节进度流动 → 数据/UI组件错峰弹簧 → 0.16s干脆擦除转场';
      const motionRhythm = `0.00s 弹簧入场(ω=14.5,ζ=0.72) → ${Math.min(2.2, Math.max(1.0, rule.sliceSec * 0.45)).toFixed(1)}s 焦点交互 → 切镜`;
      const motionParams = 'P0 动效优先 · 60fps 阻尼弹簧 + 光标波纹（独立于背景图轮播）';
      const uiMotionDesc = isEmbedSlot
        ? '顶部标题/hiCreator 功能卡片由上及下弹簧入场，关键词弹出对齐音轨'
        : '顶部标题/数据卡片由上及下弹簧入场，关键词弹出对齐音轨';
      rows.push({
        shotNo,
        duration,
        shotScale,
        frameRatioDesc: shotScale,
        sampleTimeSec: `${sampleAt}s`,
        refFrameUrl: shotImg,
        sceneDesc: bgDesc,
        bgDesc,
        bgKeywords: kws.slice(0, 6),
        bgImageUrl: shotImg,
        bgCarouselSec: defaultCarouselSec,
        bgCarouselOrder: i + 1,
        bgSource: shotImg ? (gallery[i]?.source || 'benchmark_cover') : '',
        backgroundLayer: {
          desc: bgDesc,
          keywords: kws.slice(0, 6),
          imageUrl: shotImg,
          carouselSec: defaultCarouselSec,
          carouselOrder: i + 1,
          source: shotImg ? (gallery[i]?.source || 'benchmark_cover') : ''
        },
        speakerRole,
        line: lineText,
        lipSyncNote,
        musicCue: i === 0 ? `${bgmLabel} · 开场重拍切入` : `${bgmLabel} · 保持律动跟拍`,
        uiMotionDesc,
        motionDesc: uiMotionDesc,
        motionPriority: 'P0',
        motionHierarchy,
        motionRhythm,
        motionParams,
        motionLayer: {
          priority: 'P0',
          hierarchy: motionHierarchy,
          rhythm: motionRhythm,
          params: motionParams,
          desc: uiMotionDesc
        },
        tuneNote: `${rule.sliceSec}s切片 · 背景${defaultCarouselSec}s轮播`,
        combinedPrompt: ''
      });
    }
    return rows;
  }

  function csvEscapeCell(val) {
    const text = String(val ?? '').replace(/\r?\n/g, ' ');
    return `"${text.replace(/"/g, '""')}"`;
  }

  function exportScriptTableCsv(project = {}) {
    const header = [
      '1.画面比例与时间裁剪',
      '2.画面截图(每3秒)',
      '3.画面文字描述',
      '4.口播内容与人物嘴型',
      '5.音乐与音效',
      '6.UI与由上及下动效',
      '7.背景层(纯背景与轮播参数)',
      '8.文案关键词与填充背景图',
      '9.动效层拆解(P0优先级/层级/节奏)',
      '10.A-F Roll多轨分层',
      '11.音频3轨(VO/BGM贯穿/SFX节点)',
      '12.逐秒动作与动效明细'
    ].map(csvEscapeCell).join(',');
    const rows = Array.isArray(project.scriptTable) && project.scriptTable.length
      ? project.scriptTable
      : buildAutoSlicedScriptTable(project?.sliceSpec?.totalDurationSec || 30, {
          castMode: project?.characterSpec?.mode || 'single',
          refFrameUrl: project?.sourceCoverUrl || '',
          bgmTitle: project?.bgmTrack?.title || '',
          title: project?.title || ''
        });
    const timeline = Array.isArray(project.secondTimeline) && project.secondTimeline.length
      ? project.secondTimeline
      : buildPerSecondTimeline(project, rows);
    const lines = rows.map((r, idx) => {
      const shot = r.shotNo || `S${String(idx + 1).padStart(2, '0')}`;
      const dur = r.duration || '';
      const ratio = r.frameRatioDesc || r.shotScale || '70%主场景 + 30%主体';
      const bgl = r.backgroundLayer && typeof r.backgroundLayer === 'object' ? r.backgroundLayer : {};
      const ml = r.motionLayer && typeof r.motionLayer === 'object' ? r.motionLayer : {};
      const bgDesc = r.bgDesc || bgl.desc || r.sceneDesc || '';
      const bgImg = r.bgImageUrl || bgl.imageUrl || r.refFrameUrl || '';
      const bgKws = Array.isArray(r.bgKeywords) ? r.bgKeywords : (Array.isArray(bgl.keywords) ? bgl.keywords : []);
      const carouselSec = r.bgCarouselSec || bgl.carouselSec || 3.5;
      const carouselOrder = r.bgCarouselOrder || bgl.carouselOrder || (idx + 1);
      const motPriority = r.motionPriority || ml.priority || 'P0';
      const motHierarchy = r.motionHierarchy || ml.hierarchy || '顶层HUD → 主舞台弹簧UI';
      const motRhythm = r.motionRhythm || ml.rhythm || '';
      const motParams = r.motionParams || ml.params || '';
      const shotSecs = timeline.filter(t => t.shotNo === shot);
      const firstSec = shotSecs[0] || {};

      const col1 = `${shot} | ${dur} | ${ratio}`;
      const col2 = [r.sampleTimeSec ? `采样点:${r.sampleTimeSec}` : '', r.refFrameUrl || bgImg || '待补每3s参考图'].filter(Boolean).join(' | ');
      const col3 = bgDesc;
      const col4 = [r.speakerRole || '单人旁白', r.line || r.adaptedLine || '', r.lipSyncNote || ''].filter(Boolean).join(' | ');
      const col5 = r.musicCue || project?.bgmTrack?.title || '轻快纯器乐BGM';
      const col6 = r.uiMotionDesc || r.motionDesc || ml.desc || '由上及下UI动效';
      const col7 = `[纯背景层 · 轮播#${carouselOrder} · ${carouselSec}s切换] ${bgDesc}`;
      const col8 = [bgKws.length ? `关键词:${bgKws.join('、')}` : '', bgImg ? `背景图:${bgImg}` : '待按关键词填充背景图'].filter(Boolean).join(' | ');
      const col9 = [`[${motPriority} 动效优先]`, motHierarchy, motRhythm, motParams].filter(Boolean).join(' | ');
      const col10 = [
        `A:${firstSec.aRoll || '主舞台'}`,
        `B:${firstSec.bRoll || '关键词图轮播'}`,
        `C:${firstSec.cRoll || '花字入场/键出'}`,
        `D:${firstSec.dRoll || '视频特效'}`,
        `E:${firstSec.eRoll || ratio}`,
        `F:${firstSec.fRoll || '深色曜石调色'}`,
        `R:${firstSec.rRoll || 'HUD进度/角标'}`
      ].join(' || ');
      const col11 = `VO(贯穿):${firstSec.audioVO || r.line || ''} || BGM(贯穿):${firstSec.audioBGM || col5} || SFX(节点):${shotSecs.map(s => `${s.timeRange}:${s.audioSFX}`).join(' ; ')}`;
      const col12 = shotSecs.map(s => `[${s.timeRange}] 组成:${s.frameComposition || s.visualElements} | 动作:${s.actionNote} | 动画:${s.animationSpec || '-'} | 动效:${s.motionSpec || '-'}`).join(' | ');
      return [col1, col2, col3, col4, col5, col6, col7, col8, col9, col10, col11, col12].map(csvEscapeCell).join(',');
    });
    return '\uFEFF' + [header, ...lines].join('\r\n');
  }

  function buildCompleteScriptPackage(project = {}, opts = {}) {
    const rawEmbed = opts.embedHiCreator !== undefined ? opts.embedHiCreator : project.embedHiCreator;
    const embed = rawEmbed === true;
    const dur = opts.totalDurationSec ?? project?.sliceSpec?.totalDurationSec ?? 30;
    const rule = computeSliceRule(dur);
    const castMode = (opts.castMode || project?.characterSpec?.mode) === 'dual' ? 'dual' : 'single';
    const bgmTitle = String(opts.bgmTitle || project?.bgmTrack?.title || '轻快纯器乐 BGM（整条连贯混音）').trim();
    const cleanTopic = String(project.title || 'AI 爆款内容复刻').replace(/^@[^·]+·\s*/, '').trim() || 'AI 爆款内容复刻';
    const author = String(project.sourceAuthor || '').trim();
    const baseRows = buildAutoSlicedScriptTable(rule.totalDurationSec, {
      castMode,
      embedHiCreator: embed,
      title: cleanTopic,
      refFrameUrl: project?.sourceCoverUrl || '',
      bgmTitle
    });
    const rows = baseRows.map((row, idx) => {
      const total = baseRows.length;
      const isFirst = idx === 0;
      const isLast = idx === total - 1;
      const midRole = idx === 1 ? '痛点拆解' : (idx === total - 2 ? '实操演示' : '关键方法对比');
      let sceneDesc = '';
      let line = '';
      let uiMotionDesc = '';
      if (isFirst) {
        sceneDesc = `【${row.duration}】首帧 3 秒强钩子：暗调/极简背景 70% + 主角/核心结果卡片 30%，顶部重磅大字定住「${cleanTopic.slice(0, 18)}」防划走。`;
        line = `很多人做「${cleanTopic.slice(0, 18)}」一直没效果，其实差的就是最关键的这一步。`;
        uiMotionDesc = '顶部主标题卡片由上及下弹性掉入（60FPS 弹簧错频），高亮数字放大 1.15x 定拍。';
      } else if (isLast) {
        if (embed) {
          sceneDesc = `【${row.duration}】收口转化镜：右侧展示 Hi Creator 一键自动化生成界面动态，留出顶部与底部安全区引导评论区。`;
          line = '现在直接交给 Hi Creator 按这套拆解流跑完一遍，效率翻倍的同时还能稳定出片，同款模板我都放评论区了。';
          uiMotionDesc = 'Hi Creator 流程进度条由上及下逐行勾选完成，底部引导提示轻微呼吸上浮。';
        } else {
          sceneDesc = `【${row.duration}】收口总结镜：汇总三步核心清单卡片定格 1.5 秒，全屏无品牌弹窗与杂乱贴纸，干净引导互动。`;
          line = '把上面这几步按节奏跑通，你也能稳定复刻同款高完播内容，觉得有用记得点赞收藏。';
          uiMotionDesc = '三点总结清单由上及下依次展开高亮，「点赞收藏」轻提示图标收尾。';
        }
      } else if (embed && idx === total - 2 && total >= 3) {
        sceneDesc = `【${row.duration}】工具提效切入：屏幕主舞台呈现「${cleanTopic.slice(0, 14)}」结构化步骤面板，顺滑引出 Hi Creator 辅助编排。`;
        line = '以前手动对齐分镜和口播要耗一晚上，现在配合 Hi Creator 自动把节奏与字幕对齐，几分钟就能出初稿。';
        uiMotionDesc = '步骤卡片由上及下展开「素材解析 → 节奏生成」两段进度条，关键词金白色描边强调。';
      } else {
        sceneDesc = `【${row.duration}】${midRole}：按对标${author ? `@${author}` : ''}节奏锁死构图比例，每 3 秒匹配参考图防 Flow 画面偏移。`;
        line = idx === 1
          ? `核心逻辑很简单：先把前 3 秒结果抛出来，再围绕「${cleanTopic.slice(0, 14)}」做分段拆解，让观众一眼看懂价值。`
          : `第 ${idx + 1} 拍重点把画面节奏和完整口播咬合紧，不堆砌废话，每个镜头严格控制在 ${rule.sliceSec} 秒内完成信息推进。`;
        uiMotionDesc = '数据对比标签由上及下逐条滑入，与口播重音节点精确对齐。';
      }
      const cleanKws = extractCopyKeywords(`${cleanTopic} ${line}`, []).slice(0, 6);
      return {
        ...row,
        sceneDesc,
        bgDesc: sceneDesc,
        bgKeywords: cleanKws,
        backgroundLayer: {
          ...(row.backgroundLayer || {}),
          desc: sceneDesc,
          keywords: cleanKws
        },
        line,
        uiMotionDesc,
        motionDesc: uiMotionDesc,
        motionLayer: {
          ...(row.motionLayer || {}),
          desc: uiMotionDesc
        },
        tuneNote: `${rule.sliceSec}s切片锁图${embed ? ' · 含hiCreator' : ' · 纯净无植入'}`
      };
    });
    const fullVoiceover = rows.map(r => r.line).join('\n');
    const scriptPlan = {
      theme: cleanTopic,
      hookStrategy: `前 3 秒围绕「${cleanTopic.slice(0, 24)}」直接给结果对比；${rule.label}；整条完整口播音轨一次直出（-14.8 LUFS + ${bgmTitle}）。`,
      hiCreatorPlan: embed
        ? '嵌入 hiCreator（口播统一读作「Hi Creator」）：中后段顺滑展示自动化工作流提效，并在置顶评论自然承接同款模板，避免生硬广告感。'
        : '不嵌入品牌内容：全片保持纯干货与原生叙事节奏，口播、字幕、画面、封面与评论区 0 品牌提及。',
      fullVoiceover,
      coverSpec: {
        headline: cleanTopic.slice(0, 10),
        subline: embed ? '3步拆解同款爆款工作流' : '1:1 节奏拆解 · 建议收藏',
        style: '9:16 竖版封面 · 归藏极简排印（字数≤2组重点词，严禁遮挡主体/杂乱胶囊）'
      },
      publishCopy: {
        douyinTitle: embed
          ? `${cleanTopic.slice(0, 40)}｜靠这套 Hi Creator 工作流半小时搞定复刻`
          : `${cleanTopic.slice(0, 44)}｜建议先收藏再照着拍`,
        xhsTitle: embed
          ? `${cleanTopic.slice(0, 32)}｜用 Hi Creator 拆解完直接起飞`
          : `${cleanTopic.slice(0, 34)}｜把高赞结构拆透了，新手也能照做`,
        tags: embed
          ? ['#AI工具', '#一人公司', '#爆款工作流', '#hiCreator', '#效率神器']
          : ['#AI工具', '#内容创作', '#爆款拆解', '#效率提升', '#实操笔记'],
        pinnedComment: embed
          ? '这套完整 6 板块拆解表格和同款 hiCreator 自动化流程都整理好了，需要直接评论区扣「工作流」。'
          : '这期拆解的分镜节奏和关键帧清单都放在合集里了，想看下一期拆哪条爆款可以留言。'
      },
      reconstructedAt: new Date().toISOString()
    };
    const sliceSpec = {
      totalDurationSec: rule.totalDurationSec,
      sliceSec: rule.sliceSec,
      sampleSec: rule.sampleSec,
      maxSliceSec: rule.maxSliceSec
    };
    const characterSpec = {
      mode: castMode,
      castCount: castMode === 'dual' ? 2 : 1,
      lipSyncRule: castMode === 'dual' ? '双人对话各自独立嘴型' : '单人旁白限定嘴型'
    };
    const beatSyncSpec = buildBeatSyncSpec(
      { ...project, sliceSpec, characterSpec, bgmTrack: { ...(project.bgmTrack || {}), title: bgmTitle } },
      rows,
      { durationSec: rule.totalDurationSec }
    );
    const secondTimeline = buildPerSecondTimeline(
      { ...project, embedHiCreator: embed, sliceSpec, characterSpec, beatSyncSpec, bgmTrack: { ...(project.bgmTrack || {}), title: bgmTitle } },
      rows,
      { embedHiCreator: embed, totalDurationSec: rule.totalDurationSec, beatSyncSpec }
    );
    const rollArchitecture = buildRollArchitectureSpec(
      { ...project, embedHiCreator: embed, sliceSpec, characterSpec },
      rows,
      secondTimeline
    );
    return {
      embedHiCreator: embed,
      sliceSpec,
      characterSpec,
      audioTrackMode: 'continuous_full_track',
      scriptTable: rows,
      scriptPlan,
      rollArchitecture,
      beatSyncSpec,
      secondTimeline
    };
  }

  function buildScriptPlanMarkdown(project = {}) {
    const pkg = project?.scriptPlan && Array.isArray(project?.scriptTable) && project.scriptTable.length
      ? {
          embedHiCreator: project.embedHiCreator === true,
          sliceSpec: project.sliceSpec || { totalDurationSec: 30, sliceSec: 5, sampleSec: 3 },
          characterSpec: project.characterSpec || { mode: 'single' },
          scriptTable: project.scriptTable,
          scriptPlan: project.scriptPlan,
          rollArchitecture: project.rollArchitecture || buildRollArchitectureSpec(project, project.scriptTable, project.secondTimeline),
          beatSyncSpec: project.beatSyncSpec || buildBeatSyncSpec(project, project.secondTimeline),
          secondTimeline: Array.isArray(project.secondTimeline) && project.secondTimeline.length
            ? project.secondTimeline
            : buildPerSecondTimeline(project, project.scriptTable)
        }
      : buildCompleteScriptPackage(project, { embedHiCreator: project.embedHiCreator });
    const plan = pkg.scriptPlan || {};
    const rows = Array.isArray(pkg.scriptTable) ? pkg.scriptTable : [];
    const rollArch = pkg.rollArchitecture || buildRollArchitectureSpec(project, rows, pkg.secondTimeline);
    const beatSpec = pkg.beatSyncSpec || buildBeatSyncSpec(project, pkg.secondTimeline);
    const secTimeline = Array.isArray(pkg.secondTimeline) ? pkg.secondTimeline : [];
    const embedBadge = pkg.embedHiCreator ? '嵌入 hiCreator（读音 Hi Creator）' : '不嵌入 hiCreator（纯净版）';
    const castLabel = pkg.characterSpec?.mode === 'dual' ? '双人对话嘴型' : '单人旁白限定嘴型';
    const tableLines = [
      '| 镜号 / 切片 | 3s采样 | 1.画面比例与构图 | 3.画面文字描述 | 4.口播内容与嘴型 | 5.音乐音效 | 6.UI由上及下动效 |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...rows.map((r, i) => `| ${r.shotNo || `S${String(i + 1).padStart(2, '0')}`} (${r.duration || ''}) | ${r.sampleTimeSec || '0s'} | ${(r.frameRatioDesc || r.shotScale || '').replace(/\|/g, '/')} | ${(r.sceneDesc || '').replace(/\|/g, '/')} | ${(r.line || '').replace(/\|/g, '/')} (${r.lipSyncNote || ''}) | ${(r.musicCue || '').replace(/\|/g, '/')} | ${(r.uiMotionDesc || r.motionDesc || '').replace(/\|/g, '/')} |`)
    ].join('\n');
    const secLines = [
      '| 秒数区间 | 镜号 | 鼓点卡点 | 画面组成(E/F/R) | 动作 & A-Roll | 动画(镜头/主体) | 动效(C/D/B-Roll) | VO/BGM(贯穿) | SFX(节点) |',
      '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
      ...secTimeline.map(t => `| ${t.timeRange} | ${t.shotNo} | ${(t.beatCue || '').replace(/\|/g, '/')} | ${(t.frameComposition || t.visualElements || '').replace(/\|/g, '/')} / E:${(t.eRoll || '').replace(/\|/g, '/')} / F:${(t.fRoll || '').replace(/\|/g, '/')} / R:${(t.rRoll || '').replace(/\|/g, '/')} | ${(t.actionNote || '').replace(/\|/g, '/')} / ${(t.aRoll || '').replace(/\|/g, '/')} | ${(t.animationSpec || '').replace(/\|/g, '/')} | ${(t.motionSpec || '').replace(/\|/g, '/')} / C:${(t.cRoll || '').replace(/\|/g, '/')} / D:${(t.dRoll || '').replace(/\|/g, '/')} / B:${(t.bRoll || '').replace(/\|/g, '/')} | ${(t.audioVO || '').replace(/\|/g, '/')} / ${(t.audioBGM || '').replace(/\|/g, '/')} | ${(t.audioSFX || '').replace(/\|/g, '/')} |`)
    ].join('\n');
    return [
      `# 完整剧本方案 · ${project.title || plan.theme || '未命名项目'}`,
      '',
      `- **项目 ID**：${project.id || '-'}`,
      `- **hiCreator 策略**：${embedBadge}`,
      `- **切片与人物规范**：总长 ${pkg.sliceSpec?.totalDurationSec || 30}s（${pkg.sliceSpec?.sliceSec || 5}s/镜） · ${castLabel}`,
      `- **爆款切入策略**：${plan.hookStrategy || ''}`,
      `- **植入执行说明**：${plan.hiCreatorPlan || ''}`,
      `- **1fps 拉片 Token 预算**：${rollArch.tokenBudget?.summary || ''}`,
      `- **音乐鼓点卡点**：${beatSpec.bpm || 120} BPM（${beatSpec.meter || '4/4'} · 强拍 ${(beatSpec.downbeats || []).slice(0, 8).join('s / ')}s · 引擎 ${beatSpec.engine || 'bpm-grid-predictor'}）`,
      '',
      '## 一、完整连贯口播定稿（整条音轨直出）',
      '',
      plan.fullVoiceover || rows.map(r => r.line).filter(Boolean).join('\n'),
      '',
      '## 二、6 板块分镜拆解表',
      '',
      tableLines,
      '',
      '## 三、剪映多轨 A-F + R-Roll 工程分层配置（10 轨标准）',
      '',
      ...(rollArch.tracks || ROLL_TRACK_DEFINITIONS).map(tr => `- **${tr.code}**（${tr.mode === 'continuous' ? '贯穿全片' : '节点触发'} · ${tr.priority}）：${tr.label} — ${tr.hint}`),
      '',
      `## 四、逐秒颗粒度时间轴脚本（1s 精度 · 共 ${secTimeline.length} 秒）`,
      '',
      secLines,
      '',
      '## 五、9:16 封面与双端发布配套',
      '',
      `- **封面主标题**：${plan.coverSpec?.headline || ''}`,
      `- **封面副标**：${plan.coverSpec?.subline || ''}`,
      `- **视觉规范**：${plan.coverSpec?.style || ''}`,
      `- **抖音标题**：${plan.publishCopy?.douyinTitle || ''}`,
      `- **小红书标题**：${plan.publishCopy?.xhsTitle || ''}`,
      `- **话题标签**：${Array.isArray(plan.publishCopy?.tags) ? plan.publishCopy.tags.join(' ') : ''}`,
      `- **置顶评论**：${plan.publishCopy?.pinnedComment || ''}`
    ].join('\n');
  }

  globalThis.ProcessingUtils = {
    STEPS,
    GRAPHIC_STEPS,
    FEMALE_TEST_VOICES,
    BACKLOG_SCHEDULE_LIMIT,
    SCRIPT_MAX_CONCURRENCY,
    getAvailableTestVoices,
    buildStoryboardGridPlan,
    buildStoryboardGridPrompt,
    validateMultiTrackLogic,
    autoFixMultiTrackLogic,
    MANDATORY_STEP_KEYS,
    MANDATORY_GRAPHIC_STEP_KEYS,
    STAGE1_STEP_KEYS,
    STAGE2_STEP_KEYS,
    SCRIPT_FACTORY_STEP_KEYS,
    VIDEO_FACTORY_STEP_KEYS,
    GRAPHIC_SCRIPT_STEP_KEYS,
    GRAPHIC_VIDEO_STEP_KEYS,
    PHASE_LABELS,
    CONTENT_SERIES_PRESETS,
    SELECTION_TIERS,
    SELECTION_DECISIONS,
    SIMPLE_FLOW_STEPS,
    deriveSimpleTaskState,
    buildSimpleStateRecoveryPatch,
    matchContextBgmAndMotion,
    normalizeSelectionBrief,
    isPreservedScriptProject,
    evaluateContentCompleteness,
    summarizeContentLifecycle,
    QUEUE_STATUS_LABELS,
    CREDIT_ROUTES,
    DEFAULT_LAYER_PRIORITY_SPEC,
    SCRIPT_FRAMEWORK_COLUMNS,
    SCRIPT_EXTENDED_SECTIONS,
    ROLL_TRACK_DEFINITIONS,
    BEAT_SYNC_GITHUB_REPOS,
    REPLICATION_DIFFICULTY_META,
    classifyReplicationDifficulty,
    OPEN_VIDEO_SKILLS_REGISTRY,
    estimatePerSecondTokenCost,
    buildBeatSyncSpec,
    buildPerSecondTimeline,
    buildRollArchitectureSpec,
    exportPerSecondTimelineCsv,
    extractCopyKeywords,
    searchLocalMaterialImages,
    autoFillBackgroundCarousel,
    buildMotionDeconstructionSpec,
    buildBackgroundCoreSpec,
    computeSliceRule,
    buildAutoSlicedScriptTable,
    buildCompleteScriptPackage,
    buildScriptPlanMarkdown,
    exportScriptTableCsv,
    clampConcurrency,
    clampScriptConcurrency,
    deriveTaskType,
    getStepsForProject,
    deriveQueueStatus,
    deriveStep,
    deriveWorkflowPhase,
    stepMeta,
    stepIndexOf,
    stepProgressPercent,
    nextStepOf,
    resolveStepResource,
    summarizeActiveConsumption,
    summarizeUsageTotals,
    summarizeClusterCapacity,
    evaluateDispatchIntegrity,
    isGoogleUltraDirect,
    parseBacklogTitle,
    formatLikesCompact,
    toProxyCoverUrl,
    resolveBacklogVisual,
    resolveGoogleCreditsSnapshot,
    resolveProjectCreditInfo,
    estimateVideoCredits,
    summarizeApiLedgerTokens,
    summarizeWorkbenchOverview,
    partitionProjects,
    partitionFactories,
    partitionBacklogSchedule,
    computeScheduleWindowCapacity,
    summarizeScriptFactoryConcurrency,
    sortQueue,
    summarizePipeline,
    buildStage1Instruction,
    buildStage2Instruction,
    buildQueueInstruction,
    buildGraphicInstruction
  };
})();
