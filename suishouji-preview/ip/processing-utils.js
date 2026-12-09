(() => {
  const STEPS = [
    { key: 'queued', phase: 'stage1', shortName: '入队', shortLabel: '01 入队排期', label: '01 · 剧本入队与时长切片定档', desc: '竞品对标入队，锁定 ≤15s 短切片与整条音轨模式', defaultModel: '排队调度', defaultApi: '无消耗', apiShort: '待启动', billingTag: '0 消耗', pct: 0 },
    { key: 'deconstruct', phase: 'stage1', shortName: '拉片', shortLabel: '02 每3s截帧拉片', label: '02 · 0积分每3秒抽帧拆镜', desc: '每 3 秒截取对标画面参考帧，拆出构图比例、远近景与 UI 动效', defaultModel: 'ffprobe 0积分', defaultApi: 'local://ffprobe-0credit', apiShort: '每3s截帧', billingTag: '0 消耗', pct: 10 },
    { key: 'script', phase: 'stage1', shortName: '剧本', shortLabel: '03 6板块剧本表', label: '03 · 6板块Excel剧本与自适应切片', desc: '焊死6板块(画面比例裁剪/截图/文字/口播嘴型/音乐/由上及下动效)+3s/5s/10s切片', defaultModel: 'Gemini 2.5 Pro', defaultApi: 'POST generativelanguage.googleapis.com', apiShort: '6板块剧本', billingTag: 'Token', pct: 20 },
    { key: 'image', phase: 'stage2', shortName: '生图', shortLabel: '04 首尾关键帧', label: '04 · Gemini 1:1 锁图防发散', desc: '视频加工厂起点：按每镜文字描述与比例生图锁死场景，防 Google Flow 发散', defaultModel: 'Gemini 2.5 Flash Image', defaultApi: 'POST generativelanguage.googleapis.com/v1beta', apiShort: 'Gemini 生图', billingTag: 'Ultra 额度', pct: 35 },
    { key: 'video', phase: 'stage2', shortName: '出片', shortLabel: '05 Flow/60FPS', label: '05 · Flow ≤15s切片生视频 / 60FPS', desc: '严格按 3s/5s/10s(≤15s)切片图生视频拼接 + 由上及下 UI 动效', defaultModel: 'Veo 3.1 Fast', defaultApi: 'POST labs.google/fx/tools/flow', apiShort: 'Google Flow', billingTag: 'Ultra 额度', pct: 50 },
    { key: 'voice', phase: 'stage2', shortName: '配音', shortLabel: '06 整条连贯音轨', label: '06 · 整条连贯音轨直出', desc: 'MiniMax 沉稳男声（male-qn-jingying-jingpin）整条连贯音轨直出，视频对齐音轨', defaultModel: 'MiniMax speech-2.8-turbo', defaultApi: 'POST api.minimaxi.com/v1/t2a_v2', apiShort: '整条音轨', billingTag: 'TTS 消耗', pct: 65 },
    { key: 'bgm', phase: 'stage2', shortName: 'BGM', shortLabel: '07 BGM 选曲', label: '07 · 2000首轻音乐库选曲', desc: '从 2,000 首免费 CC 轻音乐/抖音风库匹配专属 BGM', defaultModel: '2000首免费轻音乐', defaultApi: 'GET /api/bgm/library', apiShort: 'CC 轻音乐库', billingTag: '0 消耗', pct: 75 },
    { key: 'post', phase: 'stage2', shortName: '混剪', shortLabel: '08 终混合成', label: '08 · 终混合成 (-14.8 LUFS)', desc: '安全区单行字幕 + 人声 BGM 对齐 + -14.8 LUFS 终混', defaultModel: 'FFmpeg -14.8 LUFS', defaultApi: 'local://ffmpeg-remotion', apiShort: '本地终混', billingTag: '0 消耗', pct: 85 },
    { key: 'qa', phase: 'stage2', shortName: '质检', shortLabel: '09 封面与盲审', label: '09 · 9:16 封面与盲审(≥88)', desc: 'guizang 9:16 封面 + ROI 检测 + 盲审<88打回重修', defaultModel: 'ROI + 盲审≥88', defaultApi: 'local://video-qa-gate', apiShort: '盲审<88打回', billingTag: '质量闸门', pct: 95 },
    { key: 'done', phase: 'stage2', shortName: '预览', shortLabel: '10 预览定版', label: '10 · 已直出内容预览', desc: '已同步 Drive 20 TB + 边缘流，定版后入飞书留存表', defaultModel: 'Google Drive', defaultApi: 'POST /api/media/videos', apiShort: 'Drive 预览', billingTag: '已完成', pct: 100 }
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
    stage2: '② 生成出片中',
    completed: '已出片'
  };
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
    queued: '排队中',
    processing: '加工中',
    waiting_review: '待定稿',
    paused: '已暂停',
    completed: '已出片'
  };
  const CONSUMING_STEPS = new Set(['deconstruct', 'script', 'copy', 'image', 'video', 'voice', 'bgm', 'post', 'qa']);

  function clampConcurrency(value, fallback = 3) {
    if (value === null || value === undefined || String(value).trim() === '') return fallback;
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(1, Math.min(8, Math.round(num)));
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
      if (qs === 'queued' || qs === 'paused') {
        backlogCount += 1;
        continue;
      }
      if (qs === 'completed') {
        completedCount += 1;
        continue;
      }
      const phase = deriveWorkflowPhase(p);
      if (phase === 'stage1' || phase === 'handoff_ready') scriptFactoryCount += 1;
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
    const videoFactory = [];
    const activeVideo = [];
    const completed = [];
    for (const p of ordered) {
      const qs = deriveQueueStatus(p);
      if (qs === 'queued' || qs === 'paused') {
        backlog.push(p);
        continue;
      }
      if (qs === 'completed') {
        completed.push(p);
        videoFactory.push(p);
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
    return { backlog, scriptFactory, videoFactory, activeVideo, completed };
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

    return {
      account: String(meta?.account || 'lnzhihao01@gmail.com'),
      remaining,
      monthlyQuota,
      used,
      dailyRemaining,
      dailyQuota,
      aiCredits: Number(meta?.aiCredits || 0),
      refreshDate: String(meta?.refreshDate || ''),
      syncedAt: String(meta?.syncedAt || credits?.updatedAt || ''),
      activityUrl: String(meta?.activityUrl || 'https://one.google.com/ai/activity'),
      activity: Array.isArray(credits?.googleActivity) ? credits.googleActivity : [],
      compactText: remaining.toLocaleString('en-US'),
      quotaText: `${remaining.toLocaleString('en-US')} / ${monthlyQuota.toLocaleString('en-US')}`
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
    const activeConcurrency = (Array.isArray(projects) ? projects : []).filter(p => deriveQueueStatus(p) === 'processing').length;
    const maxCapacity = clusterMax > 0 ? clusterMax : clampConcurrency(fallbackMax, 3);
    return {
      onlineCount: onlineRunners.length,
      totalCount: list.length,
      pausedCount: onlineRunners.filter(r => r.paused).length,
      activeConcurrency,
      maxConcurrency: maxCapacity,
      isOverCapacity: activeConcurrency > maxCapacity,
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
    }
  ];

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
      '9.动效层拆解(P0优先级/层级/节奏)'
    ].map(csvEscapeCell).join(',');
    const rows = Array.isArray(project.scriptTable) && project.scriptTable.length
      ? project.scriptTable
      : buildAutoSlicedScriptTable(project?.sliceSpec?.totalDurationSec || 30, {
          castMode: project?.characterSpec?.mode || 'single',
          refFrameUrl: project?.sourceCoverUrl || '',
          bgmTitle: project?.bgmTrack?.title || '',
          title: project?.title || ''
        });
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

      const col1 = `${shot} | ${dur} | ${ratio}`;
      const col2 = [r.sampleTimeSec ? `采样点:${r.sampleTimeSec}` : '', r.refFrameUrl || bgImg || '待补每3s参考图'].filter(Boolean).join(' | ');
      const col3 = bgDesc;
      const col4 = [r.speakerRole || '单人旁白', r.line || r.adaptedLine || '', r.lipSyncNote || ''].filter(Boolean).join(' | ');
      const col5 = r.musicCue || project?.bgmTrack?.title || '轻快纯器乐BGM';
      const col6 = r.uiMotionDesc || r.motionDesc || ml.desc || '由上及下UI动效';
      const col7 = `[纯背景层 · 轮播#${carouselOrder} · ${carouselSec}s切换] ${bgDesc}`;
      const col8 = [bgKws.length ? `关键词:${bgKws.join('、')}` : '', bgImg ? `背景图:${bgImg}` : '待按关键词填充背景图'].filter(Boolean).join(' | ');
      const col9 = [`[${motPriority} 动效优先]`, motHierarchy, motRhythm, motParams].filter(Boolean).join(' | ');
      return [col1, col2, col3, col4, col5, col6, col7, col8, col9].map(csvEscapeCell).join(',');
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
    return {
      embedHiCreator: embed,
      sliceSpec: {
        totalDurationSec: rule.totalDurationSec,
        sliceSec: rule.sliceSec,
        sampleSec: rule.sampleSec,
        maxSliceSec: rule.maxSliceSec
      },
      characterSpec: {
        mode: castMode,
        castCount: castMode === 'dual' ? 2 : 1,
        lipSyncRule: castMode === 'dual' ? '双人对话各自独立嘴型' : '单人旁白限定嘴型'
      },
      audioTrackMode: 'continuous_full_track',
      scriptTable: rows,
      scriptPlan
    };
  }

  function buildScriptPlanMarkdown(project = {}) {
    const pkg = project?.scriptPlan && Array.isArray(project?.scriptTable) && project.scriptTable.length
      ? {
          embedHiCreator: project.embedHiCreator === true,
          sliceSpec: project.sliceSpec || { totalDurationSec: 30, sliceSec: 5, sampleSec: 3 },
          characterSpec: project.characterSpec || { mode: 'single' },
          scriptTable: project.scriptTable,
          scriptPlan: project.scriptPlan
        }
      : buildCompleteScriptPackage(project, { embedHiCreator: project.embedHiCreator });
    const plan = pkg.scriptPlan || {};
    const rows = Array.isArray(pkg.scriptTable) ? pkg.scriptTable : [];
    const embedBadge = pkg.embedHiCreator ? '嵌入 hiCreator（读音 Hi Creator）' : '不嵌入 hiCreator（纯净版）';
    const castLabel = pkg.characterSpec?.mode === 'dual' ? '双人对话嘴型' : '单人旁白限定嘴型';
    const tableLines = [
      '| 镜号 / 切片 | 3s采样 | 1.画面比例与构图 | 3.画面文字描述 | 4.口播内容与嘴型 | 5.音乐音效 | 6.UI由上及下动效 |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...rows.map((r, i) => `| ${r.shotNo || `S${String(i + 1).padStart(2, '0')}`} (${r.duration || ''}) | ${r.sampleTimeSec || '0s'} | ${(r.frameRatioDesc || r.shotScale || '').replace(/\|/g, '/')} | ${(r.sceneDesc || '').replace(/\|/g, '/')} | ${(r.line || '').replace(/\|/g, '/')} (${r.lipSyncNote || ''}) | ${(r.musicCue || '').replace(/\|/g, '/')} | ${(r.uiMotionDesc || r.motionDesc || '').replace(/\|/g, '/')} |`)
    ].join('\n');
    return [
      `# 完整剧本方案 · ${project.title || plan.theme || '未命名项目'}`,
      '',
      `- **项目 ID**：${project.id || '-'}`,
      `- **hiCreator 策略**：${embedBadge}`,
      `- **切片与人物规范**：总长 ${pkg.sliceSpec?.totalDurationSec || 30}s（${pkg.sliceSpec?.sliceSec || 5}s/镜） · ${castLabel}`,
      `- **爆款切入策略**：${plan.hookStrategy || ''}`,
      `- **植入执行说明**：${plan.hiCreatorPlan || ''}`,
      '',
      '## 一、完整连贯口播定稿（整条音轨直出）',
      '',
      plan.fullVoiceover || rows.map(r => r.line).filter(Boolean).join('\n'),
      '',
      '## 二、6 板块分镜拆解表',
      '',
      tableLines,
      '',
      '## 三、9:16 封面与双端发布配套',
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
    MANDATORY_STEP_KEYS,
    MANDATORY_GRAPHIC_STEP_KEYS,
    STAGE1_STEP_KEYS,
    STAGE2_STEP_KEYS,
    SCRIPT_FACTORY_STEP_KEYS,
    VIDEO_FACTORY_STEP_KEYS,
    GRAPHIC_SCRIPT_STEP_KEYS,
    GRAPHIC_VIDEO_STEP_KEYS,
    PHASE_LABELS,
    QUEUE_STATUS_LABELS,
    CREDIT_ROUTES,
    DEFAULT_LAYER_PRIORITY_SPEC,
    SCRIPT_FRAMEWORK_COLUMNS,
    SCRIPT_EXTENDED_SECTIONS,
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
    estimateVideoCredits,
    summarizeApiLedgerTokens,
    summarizeWorkbenchOverview,
    partitionProjects,
    partitionFactories,
    sortQueue,
    summarizePipeline,
    buildStage1Instruction,
    buildStage2Instruction,
    buildQueueInstruction,
    buildGraphicInstruction
  };
})();
