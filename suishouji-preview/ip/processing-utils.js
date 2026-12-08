(() => {
  const STEPS = [
    {
      key: 'queued',
      shortName: '入队',
      shortLabel: '0 · 排队待拉片',
      label: '0 · 排队待拉片',
      desc: '竞品链接已入队，待启动 0 积分拉片',
      defaultModel: '—',
      defaultApi: '无消耗',
      apiShort: '待启动',
      billingTag: '0 消耗',
      pct: 0
    },
    {
      key: 'script',
      shortName: '脚本',
      shortLabel: '① 1:1 复刻脚本',
      label: '① 1:1 复刻脚本',
      desc: '0 积分 ffprobe 抽帧拆镜 + 1:1 逐镜脚本',
      defaultModel: 'Gemini 2.5 Pro',
      defaultApi: 'POST generativelanguage.googleapis.com',
      apiShort: 'ffprobe + Gemini',
      billingTag: 'Token',
      pct: 20
    },
    {
      key: 'image',
      shortName: '生图',
      shortLabel: '② Gemini 生图',
      label: '② Gemini 1:1 生图',
      desc: '逐镜生成首尾关键帧并预检',
      defaultModel: 'Gemini 2.5 Flash Image',
      defaultApi: 'POST generativelanguage.googleapis.com/v1beta',
      apiShort: 'Gemini Image',
      billingTag: '生图消耗',
      pct: 40
    },
    {
      key: 'video',
      shortName: '出片',
      shortLabel: '③ Flow 出片',
      label: '③ Google Flow 出片',
      desc: '关键帧驱动生成动态镜头',
      defaultModel: 'Veo 3.1 Fast',
      defaultApi: 'POST labs.google/fx/tools/flow',
      apiShort: 'Google Flow',
      billingTag: 'Ultra 额度',
      pct: 60
    },
    {
      key: 'post',
      shortName: '配音合成',
      shortLabel: '④ 后期合成配音',
      label: '④ 后期合成配音',
      desc: 'MiniMax 克隆配音 + BGM + 字幕封面合成',
      defaultModel: 'MiniMax speech-2.8-turbo',
      defaultApi: 'POST api.minimaxi.com/v1/t2a_v2',
      apiShort: 'MiniMax TTS',
      billingTag: 'TTS 消耗',
      pct: 80
    },
    {
      key: 'done',
      shortName: '内容预览',
      shortLabel: '⑤ 已直出内容预览',
      label: '⑤ 已直出内容预览',
      desc: '已落库「内容预览」待审片定版',
      defaultModel: 'Google Drive',
      defaultApi: 'POST /api/media/videos',
      apiShort: 'Drive 预览',
      billingTag: '已完成',
      pct: 100
    }
  ];

  const STEP_MAP = new Map(STEPS.map((s, idx) => [s.key, { ...s, index: idx }]));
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
  const CONSUMING_STEPS = new Set(['script', 'image', 'video', 'post']);

  function clampConcurrency(value, fallback = 3) {
    if (value === null || value === undefined || String(value).trim() === '') return fallback;
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(1, Math.min(8, Math.round(num)));
  }

  function deriveQueueStatus(project) {
    if (!project) return 'queued';
    if (project.stage === 'done' || project.status === '已出片') return 'completed';
    if (VALID_QUEUE_STATUSES.has(project.queueStatus)) return project.queueStatus;
    if (project.stage === 'queued') return 'queued';
    return 'processing';
  }

  function deriveStep(project) {
    if (!project) return 'queued';
    if (project.queueStatus === 'completed' || project.stage === 'done' || project.status === '已出片') return 'done';
    if (typeof project.currentStep === 'string' && STEP_MAP.has(project.currentStep)) return project.currentStep;
    if (project.stage === 'queued') return 'queued';
    if (project.stage === 'brief' || project.stage === 'script') return 'script';
    if (project.stage === 'image') return 'image';
    if (project.stage === 'video') return 'video';
    if (project.stage === 'post') return 'post';
    if (project.gates?.videoReady) return 'post';
    if (project.gates?.imagesApproved) return 'video';
    if (project.gates?.scriptApproved) return 'image';
    return 'script';
  }

  function stepMeta(step) {
    return STEP_MAP.get(step) || STEP_MAP.get('script');
  }

  function stepIndexOf(step) {
    return stepMeta(step).index;
  }

  function stepProgressPercent(step) {
    return stepMeta(step).pct;
  }

  function nextStepOf(step) {
    const idx = stepIndexOf(step);
    return STEPS[Math.min(STEPS.length - 1, idx + 1)] || STEPS[STEPS.length - 1];
  }

  function extractClipModelSpec(project) {
    const clip = (project?.nodes || []).find(n => n && n.kind === 'clip' && n.modelSpec);
    return String(clip?.modelSpec || '').trim();
  }

  function resolveStepResource(project, stepKey) {
    const key = stepKey || deriveStep(project);
    const meta = stepMeta(key);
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
    } else if (key === 'post') {
      const voiceSpec = String(project?.voiceSpec || '').trim();
      if (voiceSpec && !/minimax/i.test(voiceSpec)) {
        model = 'ffmpeg 本地合成';
        api = 'local://ffmpeg';
        apiShort = '本地 ffmpeg';
        billingTag = '0 消耗';
      }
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
      completedCount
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
    const activeRaw = [];
    for (const p of projects) {
      const qs = deriveQueueStatus(p);
      const step = deriveStep(p);
      byStep[step] = (byStep[step] || 0) + 1;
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
      const step = deriveStep(p);
      const meta = stepMeta(step);
      const res = resolveStepResource(p, step);
      return {
        id: p.id,
        title: p.title,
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
      activeItems
    };
  }

  function buildQueueInstruction(project, queuePos, summary) {
    const step = deriveStep(project);
    const meta = stepMeta(step);
    const qs = deriveQueueStatus(project);
    const res = resolveStepResource(project, step);
    const g = project.gates || {};
    return [
      '[加工中心 · 1:1 流水线任务]',
      `项目ID：${project.id}`,
      `队列顺位：#${String(queuePos || 1).padStart(2, '0')} · 状态：${QUEUE_STATUS_LABELS[qs] || qs}`,
      `当前并发槽位：${summary ? `${summary.activeConcurrency}/${summary.maxConcurrency}` : '1/3'}`,
      `当前步骤：${meta.label}（${meta.pct}%）`,
      `模型：${res.model} | API：${res.api}`,
      `标题：${project.title}`,
      `生产日期：${project.workDate || ''} | 分组：${project.groupName || '竞品复刻'} | 画幅：${project.aspect || '9:16'}`,
      project.sourceUrl ? `对标原作：${[project.sourcePlatform, project.sourceAuthor, project.sourceUrl].filter(Boolean).join(' · ')}` : '',
      `阶段闸门：① 文案定稿=${g.scriptApproved ? '已通过' : '未定稿'} | ② 图片定稿=${g.imagesApproved ? '已通过' : '未定稿'} | ③ 视频出片=${g.videoReady ? '已完成' : '待出片'}`,
      '执行要求：先 0 积分拉片写 1:1 脚本（文案定稿）→ 再 Gemini 1:1 生图预检（图片定稿）→ 再 Google Flow 图生视频 → 合成 MiniMax 配音（Hi Creator）/ BGM / 字幕 / 封面 → 通过 scripts/upload-preview-gdrive.mjs 直出「内容预览」看板（此阶段不同步飞书）。'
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

  globalThis.ProcessingUtils = {
    STEPS,
    QUEUE_STATUS_LABELS,
    clampConcurrency,
    deriveQueueStatus,
    deriveStep,
    stepMeta,
    stepIndexOf,
    stepProgressPercent,
    nextStepOf,
    resolveStepResource,
    summarizeActiveConsumption,
    summarizeUsageTotals,
    partitionProjects,
    sortQueue,
    summarizePipeline,
    buildQueueInstruction
  };
})();
