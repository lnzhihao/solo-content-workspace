(() => {
  const STEPS = [
    { key: 'queued', phase: 'stage1', shortName: '入队', shortLabel: '01 入队排期', label: '01 · 选题入队与积分评估', desc: '竞品对标入队，完成 Google AI Ultra 零积分预估', defaultModel: '排队调度', defaultApi: '无消耗', apiShort: '待启动', billingTag: '0 消耗', pct: 0 },
    { key: 'deconstruct', phase: 'stage1', shortName: '拉片', shortLabel: '02 0积分拉片', label: '02 · 0积分 ffprobe 拆镜', desc: '0 积分 ffprobe 抽帧拆镜与逐镜节奏拆解', defaultModel: 'ffprobe 0积分', defaultApi: 'local://ffprobe-0credit', apiShort: '0积分拉片', billingTag: '0 消耗', pct: 10 },
    { key: 'script', phase: 'stage1', shortName: '脚本', shortLabel: '03 脚本分镜', label: '03 · 1:1 复刻逐镜脚本', desc: '提炼前3秒钩子与逐镜台词、画面物理规范（对话1完结断点）', defaultModel: 'Gemini 2.5 Pro', defaultApi: 'POST generativelanguage.googleapis.com', apiShort: 'Gemini 脚本', billingTag: 'Token', pct: 20 },
    { key: 'image', phase: 'stage2', shortName: '生图', shortLabel: '04 首尾关键帧', label: '04 · Gemini 1:1 首尾生图', desc: '对话2接单起点：生成深色曜石科技风首尾关键帧并预检一致性', defaultModel: 'Gemini 2.5 Flash Image', defaultApi: 'POST generativelanguage.googleapis.com/v1beta', apiShort: 'Gemini 生图', billingTag: 'Ultra 额度', pct: 35 },
    { key: 'video', phase: 'stage2', shortName: '出片', shortLabel: '05 Flow/60FPS', label: '05 · Flow 出片 / 60FPS 动效', desc: 'Veo 3.1 / Remotion 60FPS 高密物理动效生成', defaultModel: 'Veo 3.1 Fast', defaultApi: 'POST labs.google/fx/tools/flow', apiShort: 'Google Flow', billingTag: 'Ultra 额度', pct: 50 },
    { key: 'voice', phase: 'stage2', shortName: '配音', shortLabel: '06 男声配音', label: '06 · 沉稳男声配音', desc: 'MiniMax 沉稳男声（male-qn-jingying-jingpin）+ 剪气口', defaultModel: 'MiniMax speech-2.8-turbo', defaultApi: 'POST api.minimaxi.com/v1/t2a_v2', apiShort: 'MiniMax TTS', billingTag: 'TTS 消耗', pct: 65 },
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
    return [
      '[对话1 · 编导定稿（01 入队 → 02 0积分拉片 → 03 完整编导稿）]',
      `项目ID：${project.id}`,
      `标题：${project.title}`,
      `生产日期：${project.workDate || ''} | 分组：${project.groupName || '竞品复刻'} | 画幅：${project.aspect || '9:16'}`,
      authorLine ? `对标账号与原作：${authorLine}` : '',
      '执行范围（本对话到此完结，严禁生图/调用视频模型出片）：',
      '1. 对对标账号/作品做 0 积分 ffprobe 抽帧拆镜与原声节拍拆解，产接触表。',
      `2. 形成完整可直接下单的编导稿并落盘：${outDir}/director_brief.md 与 ${outDir}/handoff.json（写死完整口播词及 Hi Creator 读音标注、逐镜编号/起止秒数/景别/画面物理规范、每镜生图与生视频 Prompt、选定音色 ID、2000 首免费库 BGM 曲目、9:16 封面主副标题≤2处文字）。`,
      `3. 完成后执行 node /Users/linzhihao/Desktop/codex/solo-content-workspace/scripts/upsert-processing-item.mjs --id "${project.id}" --title "${project.title}" --phase handoff --brief-path "${outDir}/director_brief.md" --handoff-path "${outDir}/handoff.json" --stage1-conv "<当前对话ID>" 回写看板断点后结束本对话。`
    ].filter(Boolean).join('\n');
  }

  function buildStage2Instruction(project) {
    const bgmName = String(project?.bgmTrack?.title || '').trim() || '2000首免费库按赛道选曲';
    const voice = String(project?.voiceSpec || '').trim() || 'male-qn-jingying-jingpin（沉稳磁性男声）';
    const handoffPath = String(project?.handoffJsonPath || '').trim() || `~/Desktop/视频/${project.id}/handoff.json`;
    const briefPath = String(project?.directorBriefPath || '').trim() || `~/Desktop/视频/${project.id}/director_brief.md`;
    return [
      '[对话2 · 生成出片（04 生图 → 05 出片 → 06 配音 → 07 BGM → 08 混剪 → 09 质检 → 10 预览）]',
      `项目ID：${project.id}`,
      `标题：${project.title}`,
      `交接文件（直接读取，禁止重拉片改选题）：${handoffPath}`,
      `编导稿参考：${briefPath}`,
      project.stage1ConvId ? `来源对话1 ID：${project.stage1ConvId}` : '',
      `选定音色：${voice} | 选定 BGM：${bgmName}`,
      '执行要求：按交接包逐镜调用 Gemini 1:1 首尾生图 → Google Flow Veo 3.1 / Remotion 60FPS 出片 → MiniMax 沉稳男声配音 + 2000 首免费库 BGM + -14.8 LUFS 终混 → guizang 9:16 封面与盲审(≥88分，不足打回) → 通过 scripts/upload-preview-gdrive.mjs 直出「内容预览」看板（此阶段不同步飞书）。'
    ].filter(Boolean).join('\n');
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
      '执行要求（两段式）：对话1 完成 0积分拉片 + 1:1 编导定稿并落盘交接包（文案定稿）即完结；新开对话2 读取交接包执行 Gemini 1:1 生图（图片定稿）→ Google Flow / Remotion 60FPS 出片 → MiniMax 配音（Hi Creator）/ BGM / 字幕 / 封面 → 通过 scripts/upload-preview-gdrive.mjs 直出「内容预览」看板（此阶段不同步飞书）。'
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
    const sampleList = Array.isArray(ctx.sampleList) ? ctx.sampleList : [];
    const frameIds = typeof ctx.frameIds?.has === 'function' ? ctx.frameIds : new Set();

    const cleanUrl = normalizeSampleUrl(project.sourceUrl);
    let matchedSample = cleanUrl ? (samplesByUrl.get(String(project.sourceUrl || '').trim()) || samplesByUrl.get(cleanUrl) || null) : null;
    if (!matchedSample && cleanUrl && sampleList.length) {
      matchedSample = sampleList.find(s => s?.id && cleanUrl.includes(String(s.id))) || null;
    }

    const linkedVideo = project.linkedVideoId ? videosById.get(project.linkedVideoId) : null;
    let nodeCover = '';
    for (const n of project.nodes || []) {
      if (n && (n.kind === 'final' || n.kind === 'image') && (n.coverUrl || n.imageUrl)) {
        nodeCover = n.coverUrl || n.imageUrl;
        break;
      }
    }
    const sampleCover = matchedSample && frameIds.has(matchedSample.id)
      ? `/ip/frames/${encodeURIComponent(matchedSample.id)}.webp`
      : '';
    const linkedVideoThumb = linkedVideo?.coverUrl || (extractDriveFileId(linkedVideo?.videoUrl) ? `/api/media/gdrive-thumb/${encodeURIComponent(extractDriveFileId(linkedVideo.videoUrl))}` : '');

    const rawCoverUrl = String(project.sourceCoverUrl || linkedVideoThumb || sampleCover || nodeCover || '').trim();
    const coverUrl = toProxyCoverUrl(rawCoverUrl);
    const sourceLikes = Number.isSafeInteger(project.sourceLikes) && project.sourceLikes >= 0
      ? project.sourceLikes
      : (Number.isSafeInteger(matchedSample?.likes) && matchedSample.likes >= 0 ? matchedSample.likes : null);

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
      '制作红线：图片/标题/正文/标签严禁穿插 hiCreator 广告（防平台违规）；hiCreator 统一在评论区自然承接；成品图必须核验精确 3:4 像素；交付精确六列 Excel（标题｜正文｜标签｜评论任务兼职｜兼职大号评论1｜兼职小号评论2，标签去品牌）。'
    ].filter(Boolean).join('\n');
  }

  globalThis.ProcessingUtils = {
    STEPS,
    GRAPHIC_STEPS,
    MANDATORY_STEP_KEYS,
    MANDATORY_GRAPHIC_STEP_KEYS,
    STAGE1_STEP_KEYS,
    STAGE2_STEP_KEYS,
    PHASE_LABELS,
    QUEUE_STATUS_LABELS,
    CREDIT_ROUTES,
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
    sortQueue,
    summarizePipeline,
    buildStage1Instruction,
    buildStage2Instruction,
    buildQueueInstruction,
    buildGraphicInstruction
  };
})();
