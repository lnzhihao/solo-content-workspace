(() => {
  const STEPS = [
    {
      key: 'queued',
      shortLabel: '0 · 排队待拉片',
      label: '0 · 排队待拉片',
      desc: '竞品链接已从抓取看板入队，待执行 0 积分 ffprobe 抽帧与音轨拆解',
      pct: 0
    },
    {
      key: 'script',
      shortLabel: '① 1:1 复刻脚本',
      label: '① 1:1 复刻脚本',
      desc: '0 积分拉片拆镜 → Agent 写出逐镜 1:1 脚本与钩子台词 → 文案定稿闸门',
      pct: 20
    },
    {
      key: 'image',
      shortLabel: '② Gemini 生图',
      label: '② Gemini 1:1 生图',
      desc: '逐镜生成关键帧/首尾帧 → 叠图/明暗/无悬空手预检 → 图片定稿闸门',
      pct: 40
    },
    {
      key: 'video',
      shortLabel: '③ Flow 出片',
      label: '③ Google Flow 出片',
      desc: '将 Gemini 关键帧送入 Google Flow（Frames to Video / Veo Fast 9:16）生成动态镜头',
      pct: 60
    },
    {
      key: 'post',
      shortLabel: '④ 后期合成配音',
      label: '④ 后期合成配音',
      desc: '裁首尾废帧 + MiniMax 音色（Hi Creator）+ BGM（-14~-16 LUFS）+ 安全区字幕 + 1.00s 封面',
      pct: 80
    },
    {
      key: 'done',
      shortLabel: '⑤ 已直出内容预览',
      label: '⑤ 已直出内容预览',
      desc: '已上传 Google Drive 并直出「内容预览」看板审片改片，定版后再同步飞书',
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
    processing: '并发加工中',
    waiting_review: '待人工定稿',
    paused: '已暂停',
    completed: '已直出预览'
  };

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
      return {
        id: p.id,
        title: p.title,
        step,
        stepLabel: meta.label,
        shortLabel: meta.shortLabel,
        pct: meta.pct,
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
    const g = project.gates || {};
    return [
      '[加工中心 · 1:1 流水线任务]',
      `项目ID：${project.id}`,
      `队列顺位：#${String(queuePos || 1).padStart(2, '0')} · 状态：${QUEUE_STATUS_LABELS[qs] || qs}`,
      `当前并发槽位：${summary ? `${summary.activeConcurrency}/${summary.maxConcurrency}` : '1/3'}`,
      `当前步骤：${meta.label}（${meta.pct}%）`,
      project.stepNote ? `步骤进展：${project.stepNote}` : '',
      `标题：${project.title}`,
      `生产日期：${project.workDate || ''} | 分组：${project.groupName || '竞品复刻'} | 画幅：${project.aspect || '9:16'}`,
      project.sourceUrl ? `对标原作：${[project.sourcePlatform, project.sourceAuthor, project.sourceUrl].filter(Boolean).join(' · ')}` : '',
      `阶段闸门：① 文案定稿=${g.scriptApproved ? '已通过' : '未定稿'} | ② 图片定稿=${g.imagesApproved ? '已通过' : '未定稿'} | ③ 视频出片=${g.videoReady ? '已完成' : '待出片'}`,
      '执行要求：先 0 积分拉片写 1:1 脚本（文案定稿）→ 再 Gemini 1:1 生图预检（图片定稿）→ 再 Google Flow 图生视频 → 合成 MiniMax 配音（Hi Creator）/ BGM / 字幕 / 封面 → 通过 scripts/upload-preview-gdrive.mjs 直出「内容预览」看板（此阶段不同步飞书）。'
    ].filter(Boolean).join('\n');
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
    sortQueue,
    summarizePipeline,
    buildQueueInstruction
  };
})();
