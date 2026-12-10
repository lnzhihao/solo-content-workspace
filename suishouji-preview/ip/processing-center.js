(() => {
  const root = document.getElementById('processing-center');
  const backlogRoot = document.getElementById('processing-backlog');
  const scriptFactoryRoot = document.getElementById('script-factory');
  if (!root && !backlogRoot && !scriptFactoryRoot) return;

  const U = globalThis.ProcessingUtils;
  const CONCURRENCY_KEY = 'pa-processing-max-concurrency';
  const SCRIPT_CONCURRENCY_KEY = 'pa-script-factory-max-concurrency';
  const ACCEL_BASE = 'http://127.0.0.1:8769';
  const CONSENSUS_SYNC_CMD = 'mkdir -p ~/.gemini/config/skills/suishouji-three-mac-cluster && curl -fsSL https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md -o ~/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md';
  const MAC_RUNNER_INSTALL_CMD = 'curl -fsSL https://work.suishouji.wang/runner/install.sh | bash';
  const MAC_RUNNER_SLOT3_CMD = 'curl -fsSL https://work.suishouji.wang/runner/install.sh | RUNNER_SLOT=3 bash';
  const MAC_RUNNER_SLOT3_AI_PROMPT = [
    '我要把这台 Mac 接入随手记内容中台（work.suishouji.wang）作为「视频分身 3 号 · Ruby 电脑」，24 小时持续接收网站排产消息并自动拉起对话开跑。请按下面四步执行：',
    '',
    '第一步：先读接入规范与三机共识',
    '- 读取 https://work.suishouji.wang/runner/slot3.md',
    '- 读取 https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md',
    '',
    '第二步：检查本机环境（只读）',
    '- 检查 node、ffmpeg、rclone 是否已安装，确认当前对话已注入 ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN，并检查是否已有旧的 com.suishouji.mac-runner LaunchAgent。',
    '',
    '第三步：在当前 AI 对话的终端内执行免 clone 一键接入（自动捕获 ls-env.json 并注册开机常驻守护）',
    'curl -fsSL https://work.suishouji.wang/runner/install.sh | RUNNER_SLOT=3 bash',
    '',
    '第四步：核验上线与排产链路后汇报',
    '- 检查 launchctl print gui/$(id -u)/com.suishouji.mac-runner、~/.config/suishouji-runner/ls-env.json，以及 curl -fsS https://work.suishouji.wang/api/runner/status 中的 mac-home-2.local 状态；',
    '- 用一句话汇报是否上线成功、并发槽位、自动拉起对话（ls-env.json）是否打通、以及缺少的依赖（如 ffmpeg/rclone）；',
    '- 严格遵守 3 号机铁律：严禁开启飞书巡检或直回飞书群，严禁私自调用 LibTV 付费生图/视频，遇 409 LEASE_LOST 立刻停机。'
  ].join('\n');

  let projects = [];
  let videos = [];
  let loaded = false;
  let loading = false;
  let activeTab = 'queue';
  let stepFilter = '';
  let phaseFilter = '';
  let statusFilter = '';
  let taskTypeFilter = '';
  let runnerFilter = '';
  let ultraOnly = false;
  let centerDateFilter = '';
  let searchQuery = '';
  let sfActiveTab = 'queue';
  let sfStepFilter = '';
  let sfTypeFilter = '';
  let sfRunnerFilter = '';
  let sfSearchQuery = '';
  let sfActiveEditorProjectId = '';
  let backlogDateFilter = '';
  let backlogWindowFilter = '';
  let backlogFilter = '';
  let backlogTypeFilter = '';
  let backlogTierFilter = '';
  let backlogSeriesFilter = '';
  let backlogQuery = '';
  let maxConcurrency = loadMaxConcurrency();
  let scriptMaxConcurrency = loadScriptMaxConcurrency();
  let systemState = { online: false, data: null, checkedAt: 0 };
  let systemTimer = null;
  let runnerTimer = null;
  let runnerCloudState = {
    loaded: false,
    loading: false,
    onlineCount: 0,
    runners: [],
    cluster: null,
    counts: null,
    countsByType: null,
    consensusSkillUrl: '/skills/three-mac-cluster/SKILL.md',
    consensusDocUrl: '/docs/three-mac-consensus.md'
  };
  let benchmarkMountEl = null;
  const expandedCenterIds = new Set();
  const expandedScriptIds = new Set();
  let clusterPanelExpanded = false;
  const DAILY_REVIEW_TIME = '21:00'; // 每日卡点复盘基准时间
  const activeStepTabByProject = new Map();
  const PINNED_VOICES_KEY = 'pa-pinned-voices-v1';
  const EMBED_HC_KEY = 'pa-default-embed-hicreator';
  function getDefaultEmbedHiCreator() {
    try { return localStorage.getItem(EMBED_HC_KEY) === 'true'; } catch { return false; }
  }
  function setDefaultEmbedHiCreator(val) {
    const next = Boolean(val);
    try { localStorage.setItem(EMBED_HC_KEY, next ? 'true' : 'false'); } catch { /* ignore */ }
    return next;
  }
  function renderEmbedHcPill(project = {}) {
    const v = project?.embedHiCreator;
    const cls = v === true ? 'is-on' : (v === false ? 'is-off' : 'is-unset');
    const txt = v === true ? '🏷️ 嵌入 hiCreator' : (v === false ? '🚫 不嵌入 hiCreator' : '❔ 待确认 hiCreator');
    return `<button type="button" class="pc-hc-pill ${cls}" data-pb-toggle-hc="${esc(project.id)}" title="点击切换视频内容是否嵌入 hiCreator">${txt}</button>`;
  }
  const DEFAULT_PINNED_VOICE_TRACK = {
    id: 'male-qn-jingying-jingpin',
    name: '精英青年音色-beta',
    lang: '中文',
    gender: '男声',
    scene: '商业干货/个人IP',
    pinned: true,
    speed: 1.14
  };
  const CURATED_BGM_PRESETS = [
    { id: 'bgm-0505', title: 'Plukx - Anyone can play guitar', artist: 'Plukx', style: '科技极简干货', mood: '清爽干货', durationText: '01:00', audioUrl: 'https://archive.org/download/IEAAP12/12Plukx-AnyoneCanPlayGuitar.mp3' },
    { id: 'bgm-0001', title: 'April Showers', artist: 'ProleteR', style: 'Lo-Fi 轻松律动', mood: '松弛律动', durationText: '04:29', audioUrl: 'https://archive.org/download/DWK123/ProleteR_-_01_-_April_Showers.mp3' },
    { id: 'bgm-0227', title: 'autoscopy', artist: 'Keiichi Nosaka', style: '暗黑质感卡点', mood: '暗黑高密', durationText: '04:39', audioUrl: 'https://archive.org/download/Works_for_MySpace/01_autoscopy.mp3' },
    { id: 'bgm-0094', title: 'today i go for the gusto', artist: '3x!13', style: '抖音爆款节奏', mood: '节奏卡点', durationText: '03:56', audioUrl: 'https://archive.org/download/3x13_-_a_summer_spent_inside/3x.13_-_a_summer_spent_inside_-_cd1_02_-_gusto.mp3' },
    { id: 'bgm-0430', title: 'Intermission Two', artist: 'Shorthand Phonetics', style: '温暖电影氛围', mood: '温暖叙事', durationText: '01:16', audioUrl: 'https://archive.org/download/ShorthandPhonetics_FanfictionFanfiction/ShorthandPhonetics_Fanfiction_11_Intermission_Two.mp3' },
    { id: 'bgm-0624', title: 'Laws', artist: 'East Forest', style: '治愈轻音乐钢琴', mood: '治愈舒缓', durationText: '04:20', audioUrl: 'https://archive.org/download/EastForest-TheEducationOfTheIndividualSoul/0110Laws.mp3' }
  ];

  function shouldProbeLocalAccel() {
    const h = String(globalThis.location?.hostname || '');
    return h === 'localhost' || h === '127.0.0.1';
  }

  function loadCustomPinnedVoiceIds() {
    try {
      const raw = JSON.parse(localStorage.getItem(PINNED_VOICES_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  function getPinnedVoices() {
    const all = Array.isArray(globalThis.VoiceCatalog) ? globalThis.VoiceCatalog : [];
    const basePinned = Array.isArray(globalThis.PinnedVoices) && globalThis.PinnedVoices.length
      ? globalThis.PinnedVoices
      : all.filter(v => v.pinned);
    const customIds = new Set(loadCustomPinnedVoiceIds());
    const map = new Map();
    for (const v of basePinned) {
      if (v?.id) map.set(v.id, { ...v, pinned: true });
    }
    for (const id of customIds) {
      const found = all.find(v => v.id === id);
      if (found && !map.has(found.id)) map.set(found.id, { ...found, pinned: true, pinnedLabel: '固定音色' });
    }
    return [...map.values()];
  }

  function togglePinVoice(voiceId) {
    if (!voiceId) return false;
    const baseIds = new Set((Array.isArray(globalThis.PinnedVoices) ? globalThis.PinnedVoices : []).map(v => v.id));
    if (baseIds.has(voiceId)) return true;
    const cur = new Set(loadCustomPinnedVoiceIds());
    let nextPinned = false;
    if (cur.has(voiceId)) {
      cur.delete(voiceId);
      nextPinned = false;
    } else {
      cur.add(voiceId);
      nextPinned = true;
    }
    try { localStorage.setItem(PINNED_VOICES_KEY, JSON.stringify([...cur])); } catch { /* ignore */ }
    return nextPinned;
  }

  function pickDefaultBgmTrack(contextText = '') {
    const hay = String(contextText || '').toLowerCase();
    let preferredStyle = 'Lo-Fi 轻松律动';
    if (/暗黑|编程|agent|代码|claude|deepseek|技术|硬核|excel|看板/.test(hay)) preferredStyle = '科技极简干货';
    else if (/爆款|变现|流量|节奏|卡点|带货/.test(hay)) preferredStyle = '抖音爆款节奏';
    else if (/治愈|故事|日常|情感|宠物|猫/.test(hay)) preferredStyle = '治愈轻音乐钢琴';
    const pool = (bgmState.items && bgmState.items.length) ? bgmState.items : CURATED_BGM_PRESETS;
    const match = pool.find(t => t.style === preferredStyle && t.audioUrl) ||
      CURATED_BGM_PRESETS.find(t => t.style === preferredStyle) ||
      pool[0] ||
      CURATED_BGM_PRESETS[0];
    return {
      id: match.id || '',
      title: match.title,
      artist: match.artist || '',
      style: match.style || '轻音乐',
      durationText: match.durationText || '',
      audioUrl: match.audioUrl || ''
    };
  }

  let voicePickerState = {
    targetProjectId: '',
    targetTitle: '',
    currentVoiceId: '',
    onSelect: null
  };

  let bgmState = {
    loaded: false,
    loading: false,
    total: 2000,
    matched: 0,
    page: 1,
    totalPages: 1,
    style: '',
    q: '',
    styles: [],
    items: [],
    targetProjectId: '',
    targetTitle: '',
    currentTrack: null,
    onSelect: null,
    error: ''
  };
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
    difficulty: '',
    recommended: false,
    excludeDrama: true,
    relevantOnly: true,
    filtersExpanded: false,
    rawTotal: 0,
    dramaExcludedCount: 0,
    offTopicExcludedCount: 0,
    minLikes: 0,
    days: 0,
    sort: 'likes',
    categories: [],
    stats: { total: 0, executableTotal: 0, douyin: 0, xiaohongshu: 0, tenK: 0 },
    insights: { loaded: false, recommendedCount: 0, dramaExcludedCount: 0, offTopicExcludedCount: 0, platformStats: { douyin: 0, xiaohongshu: 0 }, difficultyStats: { easy: 0, standard: 0, hard: 0, extreme: 0 }, tracks: [], hotTags: [] },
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
    const userSentByUrl = new Map();
    const userSentItems = typeof globalThis.UserSentBenchmarks === 'function' ? globalThis.UserSentBenchmarks() : [];
    for (const item of Array.isArray(userSentItems) ? userSentItems : []) {
      const raw = String(item?.url || item?.sourceUrl || '').trim();
      if (!raw) continue;
      userSentByUrl.set(raw, item);
      userSentByUrl.set(raw.split('?')[0].replace(/\/+$/, ''), item);
    }
    const benchmarksByUrl = new Map();
    for (const item of Array.isArray(bmState?.items) ? bmState.items : []) {
      const raw = String(item?.sourceUrl || item?.url || '').trim();
      if (!raw) continue;
      benchmarksByUrl.set(raw, item);
      benchmarksByUrl.set(raw.split('?')[0].replace(/\/+$/, ''), item);
    }
    return {
      ...cachedSampleIndex,
      videosById,
      frameIds,
      userSentByUrl,
      benchmarksByUrl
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
      await navigator.clipboard.writeText(MAC_RUNNER_INSTALL_CMD);
      toast('已复制 3 台 Mac 通用执行器一键接入命令');
    } catch {
      toast('复制失败，请手动运行 scripts/mac-runner/install.sh');
    }
  }

  function getRunnerDisplayName(runnerId = '') {
    const rid = String(runnerId || '').trim();
    if (!rid) return '';
    if (rid.startsWith('human:')) return '人工 · ' + rid.slice(6);
    const found = (runnerCloudState.runners || []).find(r => r.runnerId === rid);
    if (found?.displayName) return found.displayName;
    const low = rid.toLowerCase();
    if (low.includes('linzhihaodemacbook-air') || low.includes('mac-home-air') || low.includes('clone-1')) return '视频分身 1 号 · 家里 Air';
    if (low.includes('macdemacbook-pro') || low.includes('mac-office-mbp') || low.includes('clone-2')) return '视频分身 2 号 · 公司 MBP';
    if (low.includes('mac-home-2') || low.includes('clone-3')) return '视频分身 3 号 · Ruby 电脑';
    return found?.hostname || rid;
  }

  function resolveClaimedConvInfo(project = {}) {
    const convId = String(project.claimedConvId || project.stage2ConvId || project.stage1ConvId || project.conversationId || '').trim();
    let convTitle = String(project.claimedConvTitle || '').trim();
    if (!convTitle && convId && Array.isArray(convState.items)) {
      const matched = convState.items.find(it => it.id === convId || (convId.length >= 6 && String(it.id || '').startsWith(convId)));
      if (matched?.title) convTitle = matched.title;
    }
    return { convId, convTitle };
  }

  async function pollRunnerCloudStatus(force = false) {
    if (runnerCloudState.loading && !force) return;
    runnerCloudState.loading = true;
    try {
      const res = await fetch('/api/runner/status', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data && data.ok) {
        runnerCloudState = {
          loaded: true,
          loading: false,
          onlineCount: Number(data.onlineCount || 0),
          runners: Array.isArray(data.runners) ? data.runners : [],
          cluster: data.cluster || null,
          counts: data.counts || null,
          countsByType: data.countsByType || null,
          consensusSkillUrl: data.consensusSkillUrl || '/skills/three-mac-cluster/SKILL.md',
          consensusDocUrl: data.consensusDocUrl || '/docs/three-mac-consensus.md'
        };
      } else {
        runnerCloudState.loaded = true;
        runnerCloudState.loading = false;
      }
    } catch {
      runnerCloudState.loaded = true;
      runnerCloudState.loading = false;
    }
    syncConvProgressMount();
    const activeId = document.activeElement?.id || '';
    if (activeId !== 'pc-search-input' && activeId !== 'pb-search-input' && activeId !== 'sf-search-input') {
      renderAll();
    } else {
      document.querySelectorAll('.pc-cluster-strip-host').forEach(stripEl => {
        stripEl.innerHTML = renderRunnerStripHtml();
        bindSystemActionButtons(stripEl);
      });
    }
  }

  function ensureRunnerPolling() {
    if (runnerTimer) return;
    void pollRunnerCloudStatus();
    runnerTimer = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      void pollRunnerCloudStatus();
    }, 15000);
  }

  async function updateRunnerConfig(runnerId, patch) {
    try {
      const res = await fetch('/api/runner/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runnerId, ...patch })
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.message || '更新节点配置失败');
      toast(`已更新 ${getRunnerDisplayName(runnerId)} 配置`);
      await pollRunnerCloudStatus(true);
    } catch (err) {
      toast(err?.message || '更新节点配置失败');
    }
  }

  async function takeoverProject(project, targetRunnerId = '', forcePaid = false) {
    try {
      const res = await fetch('/api/runner/takeover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: project.id,
          targetRunnerId,
          dispatchMode: targetRunnerId ? 'pinned' : 'auto',
          forcePaid
        })
      });
      const data = await res.json();
      if (res.status === 409 && data?.code === 'PAID_STEP_ACTIVE' && !forcePaid) {
        if (confirm(`${data.message}\n\n强行接管可能导致已发起的付费生成重复扣分！确认原电脑已停止并强行转交吗？`)) {
          return await takeoverProject(project, targetRunnerId, true);
        }
        return;
      }
      if (!res.ok || !data?.ok) throw new Error(data?.message || '转交接管失败');
      const idx = projects.findIndex(x => x.id === project.id);
      if (idx >= 0 && data.project) projects[idx] = data.project;
      toast(targetRunnerId ? `已转交给 ${getRunnerDisplayName(targetRunnerId)}（保留全部历史工件）` : '已转回集群公池');
      renderAll();
    } catch (err) {
      toast(err?.message || '转交接管失败');
    }
  }

  async function releaseProjectLease(project) {
    try {
      const res = await fetch('/api/runner/release', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: project.id })
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.message || '释放租约失败');
      const idx = projects.findIndex(x => x.id === project.id);
      if (idx >= 0 && data.project) projects[idx] = data.project;
      toast('已释放租约回公池，等待在线分身抢单');
      renderAll();
    } catch (err) {
      toast(err?.message || '释放租约失败');
    }
  }

  const BOARD_OPERATOR_KEY = 'suishouji_board_operator';
  function getSavedBoardOperator() {
    try {
      const val = String(localStorage.getItem(BOARD_OPERATOR_KEY) || '').trim();
      return val || 'xisha';
    } catch {
      return 'xisha';
    }
  }
  function saveBoardOperator(name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    try { localStorage.setItem(BOARD_OPERATOR_KEY, clean); } catch {}
  }

  async function boardClaimProject(project, { operatorName = '', runnerId = '', convTitle = '', forcePaid = false } = {}) {
    const opName = String(operatorName || '').trim() || getSavedBoardOperator();
    if (!runnerId) saveBoardOperator(opName);
    const res = await fetch('/api/runner/board-claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: project.id,
        operatorName: opName,
        runnerId,
        convTitle,
        forcePaid
      })
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409 && data?.code === 'PAID_STEP_ACTIVE' && !forcePaid) {
      if (confirm(`${data.message}\n\n确认原执行方已停止并强行在看板认领吗？`)) {
        return await boardClaimProject(project, { operatorName: opName, runnerId, convTitle, forcePaid: true });
      }
      return null;
    }
    if (!res.ok || !data?.ok) {
      if (res.status === 409) await loadProjects(true);
      throw new Error(data?.message || `认领失败 (HTTP ${res.status})`);
    }
    const idx = projects.findIndex(x => x.id === project.id);
    if (idx >= 0 && data.project) projects[idx] = data.project;
    toast(`已锁定认领：${data.project?.claimedAlias || opName}`);
    renderAll();
    return data.project;
  }

  function openBoardClaimHandbackDialog(projectId, initialTab = 'claim') {
    const proj = projects.find(p => p.id === projectId);
    if (!proj) return;
    let dlg = document.getElementById('pc-board-handback-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'pc-board-handback-dialog';
      dlg.className = 'vp-dialog pc-bh-dialog';
      dlg.innerHTML = `
        <div class="vp-dialog-head">
          <h2>✋ 看板直领与结果回传</h2>
          <button type="button" class="secondary" id="pc-bh-close">关闭</button>
        </div>
        <div id="pc-bh-body" class="pc-bh-body"></div>
      `;
      document.body.append(dlg);
      dlg.querySelector('#pc-bh-close').onclick = () => dlg.close();
    }

    const tt = U.deriveTaskType ? U.deriveTaskType(proj) : 'video';
    const curStep = U.deriveStep(proj);
    const curPhase = U.deriveWorkflowPhase ? U.deriveWorkflowPhase(proj) : 'stage1';
    const nextMeta = U.nextStepOf ? U.nextStepOf(curStep, tt) : { key: curStep, shortName: curStep };
    const savedOp = getSavedBoardOperator();
    const hbDefaultOp = proj.claimedBy?.startsWith('human:')
      ? proj.claimedBy.slice(6)
      : savedOp;
    const knownRunners = [
      { runnerId: 'linzhihaodeMacBook-Air.local', displayName: '视频分身 1 号 · 家里 Air' },
      { runnerId: 'macdeMacBook-Pro.local', displayName: '视频分身 2 号 · 公司 MBP' },
      { runnerId: 'mac-home-2.local', displayName: '视频分身 3 号 · Ruby 电脑' }
    ];
    const mergedRunners = [...knownRunners];
    for (const r of (runnerCloudState.runners || [])) {
      if (r?.runnerId && !mergedRunners.some(x => x.runnerId === r.runnerId)) {
        mergedRunners.push({ runnerId: r.runnerId, displayName: r.displayName || getRunnerDisplayName(r.runnerId) });
      }
    }
    const runnerOptionsHtml = mergedRunners
      .map(r => `<option value="${esc(r.runnerId)}" ${proj.targetRunnerId === r.runnerId ? 'selected' : ''}>${esc(r.displayName)}</option>`)
      .join('');
    const activeTab = initialTab === 'handback' ? 'handback' : 'claim';
    const defaultAction = (curPhase === 'stage1' || curPhase === 'handoff_ready')
      ? 'handoff_stage2'
      : (curStep === 'done' ? 'keep' : 'advance');

    const bodyEl = dlg.querySelector('#pc-bh-body');
    bodyEl.innerHTML = `
      <div class="pc-bh-meta">
        <div><strong>${esc(proj.title)}</strong></div>
        <div class="pc-bh-meta-sub">
          <span>ID: <code>${esc(proj.id)}</code></span>
          <span>步骤: <b>${esc(curStep)}</b></span>
          <span>Epoch: <b>#${Number(proj.leaseEpoch || 0)}</b></span>
          <span>当前归属: <b>${proj.claimedBy ? esc(proj.claimedAlias || getRunnerDisplayName(proj.claimedBy)) : '公池未认领'}</b></span>
        </div>
      </div>
      <div class="pc-bh-tabs" role="tablist">
        <button type="button" class="pc-bh-tab ${activeTab === 'claim' ? 'is-active' : ''}" data-bh-tab="claim" role="tab" aria-selected="${activeTab === 'claim'}">✋ 认领 / 派单</button>
        <button type="button" class="pc-bh-tab ${activeTab === 'handback' ? 'is-active' : ''}" data-bh-tab="handback" role="tab" aria-selected="${activeTab === 'handback'}">📤 回传结果</button>
      </div>
      <div class="pc-bh-panel" data-bh-panel="claim" ${activeTab === 'claim' ? '' : 'hidden'}>
        <label class="pc-bh-field">
          <span>认领人 / 负责人昵称（防多人同时领取同一单）</span>
          <div class="pc-bh-row">
            <input type="text" id="pc-bh-operator" value="${esc(savedOp)}" placeholder="例如：xisha / Ruby / 兼职A">
            <button type="button" class="pc-btn primary" id="pc-bh-claim-btn">✋ 我来认领（锁定防撞单）</button>
          </div>
        </label>
        <label class="pc-bh-field">
          <span>或指派给自动化 Mac 分身执行</span>
          <div class="pc-bh-row">
            <select id="pc-bh-machine">${runnerOptionsHtml}</select>
            <button type="button" class="pc-btn" id="pc-bh-assign-btn">📌 派给该电脑</button>
            ${proj.claimedBy ? '<button type="button" class="pc-btn" id="pc-bh-release-btn">↺ 释放回公池</button>' : ''}
          </div>
        </label>
        <div class="pc-bh-row">
          <button type="button" class="pc-btn" id="pc-bh-copy-inst">📋 复制交接指令（含 SKILL 与最新 Epoch）</button>
        </div>
      </div>
      <div class="pc-bh-panel" data-bh-panel="handback" ${activeTab === 'handback' ? '' : 'hidden'}>
        <label class="pc-bh-field">
          <span>回传人昵称</span>
          <input type="text" id="pc-bh-hb-operator" value="${esc(hbDefaultOp)}" placeholder="例如：xisha / Ruby">
        </label>
        <label class="pc-bh-field">
          <span>本步处理结论</span>
          <select id="pc-bh-action">
            <option value="keep" ${defaultAction === 'keep' ? 'selected' : ''}>仅补充进度 / 产物链接（保持当前步骤 ${esc(curStep)}）</option>
            <option value="handoff_stage2" ${defaultAction === 'handoff_stage2' ? 'selected' : ''}>Stage1 定稿 → 交接 Stage2（04 锁图 · 释放给集群）</option>
            <option value="advance" ${defaultAction === 'advance' ? 'selected' : ''}>推进到下一步（→ ${esc(nextMeta.shortName || nextMeta.key)}）</option>
            <option value="complete" ${defaultAction === 'complete' ? 'selected' : ''}>标记全部完成（done / 已出片）</option>
          </select>
        </label>
        <label class="pc-bh-field">
          <span>产物链接（Google Drive / 飞书文档 / 成片 URL，选填）</span>
          <input type="url" id="pc-bh-url" placeholder="https://drive.google.com/...">
        </label>
        <label class="pc-bh-field">
          <span>回传说明 / 备注</span>
          <textarea id="pc-bh-note" rows="3" placeholder="填写本步完成情况、盲审分数或交接说明"></textarea>
        </label>
        <div class="pc-bh-row" style="justify-content:flex-end;">
          <button type="button" class="pc-btn primary" id="pc-bh-submit">📤 立即回传到看板</button>
        </div>
      </div>
    `;

    bodyEl.querySelectorAll('[data-bh-tab]').forEach(tabBtn => {
      tabBtn.onclick = () => {
        const target = tabBtn.dataset.bhTab;
        bodyEl.querySelectorAll('[data-bh-tab]').forEach(b => {
          const on = b.dataset.bhTab === target;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', String(on));
        });
        bodyEl.querySelectorAll('[data-bh-panel]').forEach(panel => {
          panel.hidden = panel.dataset.bhPanel !== target;
        });
      };
    });

    bodyEl.querySelector('#pc-bh-claim-btn').onclick = async () => {
      const op = bodyEl.querySelector('#pc-bh-operator').value.trim() || 'xisha';
      try {
        const updated = await boardClaimProject(proj, { operatorName: op });
        if (updated) dlg.close();
      } catch (err) {
        toast(err?.message || '认领失败');
      }
    };

    bodyEl.querySelector('#pc-bh-assign-btn').onclick = async () => {
      const targetRunner = bodyEl.querySelector('#pc-bh-machine').value;
      if (!targetRunner) return;
      await takeoverProject(proj, targetRunner);
      dlg.close();
    };

    bodyEl.querySelector('#pc-bh-release-btn')?.addEventListener('click', async () => {
      await releaseProjectLease(proj);
      dlg.close();
    });

    bodyEl.querySelector('#pc-bh-copy-inst').onclick = async () => {
      const rawInst = (tt === 'graphic' && U.buildGraphicInstruction)
        ? U.buildGraphicInstruction(proj)
        : ((curPhase === 'stage2' && U.buildStage2Instruction) ? U.buildStage2Instruction(proj) : U.buildStage1Instruction(proj));
      const fullInst = `请先完成 https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md 岗前培训 5 步自检（taskId=${proj.id}，epoch=#${Number(proj.leaseEpoch || 0)}），再按下方指令执行：\n\n${rawInst}`;
      try {
        await navigator.clipboard.writeText(fullInst);
        toast(`已复制交接指令：${proj.title}`);
      } catch {
        toast('复制失败，请手动复制');
      }
    };

    bodyEl.querySelector('#pc-bh-submit').onclick = async () => {
      const submitBtn = bodyEl.querySelector('#pc-bh-submit');
      const op = bodyEl.querySelector('#pc-bh-hb-operator').value.trim() || getSavedBoardOperator();
      saveBoardOperator(op);
      const action = bodyEl.querySelector('#pc-bh-action').value;
      const artifactUrl = bodyEl.querySelector('#pc-bh-url').value.trim();
      const noteText = bodyEl.querySelector('#pc-bh-note').value.trim();
      const opRunnerId = `human:${op}`;
      const nowIso = new Date().toISOString();

      let stage = proj.stage || curStep;
      let currentStep = curStep;
      let queueStatus = proj.queueStatus || 'processing';
      let status = proj.status || '进行中';
      let runnerState = proj.runnerState || 'executing';
      let claimedByPatch;
      let leaseExpiresPatch;
      let gatesPatch;

      if (action === 'handoff_stage2') {
        stage = 'image';
        currentStep = 'image';
        queueStatus = 'processing';
        status = '进行中';
        runnerState = 'handoff_ready';
        claimedByPatch = '';
        leaseExpiresPatch = '';
        gatesPatch = { ...(proj.gates || {}), scriptApproved: true };
      } else if (action === 'advance') {
        currentStep = nextMeta.key;
        stage = nextMeta.key;
        if (nextMeta.key === 'done') {
          queueStatus = 'completed';
          status = tt === 'graphic' ? '已交付' : '已出片';
          runnerState = 'completed';
          gatesPatch = { ...(proj.gates || {}), scriptApproved: true, imagesApproved: true, videoReady: true };
        } else {
          queueStatus = 'processing';
          status = '进行中';
          runnerState = 'executing';
          if (nextMeta.phase === 'stage2') {
            gatesPatch = { ...(proj.gates || {}), scriptApproved: true };
          }
        }
      } else if (action === 'complete') {
        stage = 'done';
        currentStep = 'done';
        queueStatus = 'completed';
        status = tt === 'graphic' ? '已交付' : '已出片';
        runnerState = 'completed';
        gatesPatch = { ...(proj.gates || {}), scriptApproved: true, imagesApproved: true, videoReady: true };
      }

      const logSummary = `[看板回传 · ${op}] ${noteText || (action === 'handoff_stage2' ? 'Stage1 已定稿并交接 Stage2' : action === 'complete' ? '已完成回传并标记完结' : `已推进至 ${currentStep}`)}${artifactUrl ? ` (${artifactUrl})` : ''}`;
      const payload = {
        id: proj.id,
        runnerId: opRunnerId,
        leaseEpoch: proj.leaseEpoch,
        boardOverride: true,
        stage,
        currentStep,
        queueStatus,
        status,
        runnerState,
        ...(action === 'handoff_stage2' ? { dispatchMode: 'auto', targetRunnerId: '' } : {}),
        ...(claimedByPatch !== undefined ? { claimedBy: claimedByPatch, leaseExpiresAt: leaseExpiresPatch } : {}),
        ...(gatesPatch ? { gates: gatesPatch } : {}),
        ...(noteText ? { stepNote: noteText } : {}),
        lastLog: logSummary,
        ...(artifactUrl ? {
          artifactManifest: {
            steps: {
              [currentStep]: {
                completedAt: nowIso,
                runnerId: opRunnerId,
                leaseEpoch: Number(proj.leaseEpoch || 0),
                verified: true,
                files: [{ name: 'board-handback', role: 'deliverable', cloudUrl: artifactUrl }]
              }
            }
          }
        } : {})
      };

      submitBtn.disabled = true;
      try {
        const res = await fetch('/api/runner/report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 409 && data?.code === 'LEASE_LOST') {
          await loadProjects(true);
          toast(`租约版本已变更（当前 epoch #${data.currentEpoch ?? '?'}），已自动刷新看板数据，请核对后再回传`);
          return;
        }
        if (!res.ok || !data?.ok) {
          throw new Error(data?.message || `回传失败 (HTTP ${res.status})`);
        }
        const idx = projects.findIndex(x => x.id === proj.id);
        if (idx >= 0 && data.project) projects[idx] = data.project;
        renderAll();
        dlg.close();
        toast(`已回传到看板：${proj.title}`);
      } catch (err) {
        toast(err?.message || '回传失败');
      } finally {
        submitBtn.disabled = false;
      }
    };

    dlg.showModal();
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

  function loadScriptMaxConcurrency() {
    try {
      const fn = U.clampScriptConcurrency || ((v, fb = 5) => Math.max(1, Math.min(5, Number(v) || fb)));
      return fn(localStorage.getItem(SCRIPT_CONCURRENCY_KEY), 5);
    } catch {
      return 5;
    }
  }

  function saveScriptMaxConcurrency(next) {
    const fn = U.clampScriptConcurrency || ((v, fb = 5) => Math.max(1, Math.min(5, Number(v) || fb)));
    scriptMaxConcurrency = fn(next, 5);
    try {
      localStorage.setItem(SCRIPT_CONCURRENCY_KEY, String(scriptMaxConcurrency));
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
      syncConvProgressMount();
      void pollSystemMetrics();
    }
  }

  function describeProjectFactory(proj = {}) {
    const qs = U.deriveQueueStatus(proj);
    if (qs === 'completed') return 'completed';
    if (U.isPreservedScriptProject?.(proj)) return 'script';
    if (qs === 'queued' || qs === 'paused') return 'backlog';
    const phase = U.deriveWorkflowPhase(proj);
    return (phase === 'stage1' || phase === 'handoff_ready') ? 'script' : 'video';
  }

  const FACTORY_LABELS = {
    backlog: '待加工库',
    script: '剧本加工厂',
    video: '视频加工厂',
    completed: '视频加工厂（已出片）'
  };

  function findProjectByBenchmark(it = {}) {
    const normUrl = String(it.sourceUrl || '').trim().split('?')[0].replace(/\/+$/, '');
    const idPrefix = it.id ? ('cp-bm-' + String(it.id).replace(/[^A-Za-z0-9._-]/g, '').slice(0, 60)) : '';
    const hit = projects.find(p => {
      if (!p) return false;
      if (idPrefix && p.id === idPrefix) return true;
      const pUrl = String(p.sourceUrl || '').trim().split('?')[0].replace(/\/+$/, '');
      return Boolean(normUrl && pUrl && pUrl === normUrl);
    });
    if (!hit) return null;
    const location = describeProjectFactory(hit);
    return { project: hit, location, label: FACTORY_LABELS[location] || '待加工库' };
  }

  function buildTemplateForCapture(item = {}, opts = {}) {
    const title = String(item.title || item.sourceTitle || '竞品复刻视频').trim().slice(0, 140);
    const workDate = item.workDate || todayBeijingYMD();
    const targetFactory = ['backlog', 'script', 'video'].includes(opts.targetFactory)
      ? opts.targetFactory
      : (opts.autoStart ? 'script' : 'backlog');
    const initialStep = targetFactory === 'video' ? 'image' : (targetFactory === 'script' ? 'deconstruct' : 'queued');
    const initialStatus = targetFactory === 'backlog' ? 'queued' : 'processing';
    const statusText = targetFactory === 'video' ? '视频加工中' : (targetFactory === 'script' ? '剧本加工中' : '待加工');
    const defaultNote = targetFactory === 'video'
      ? '已直接放入视频加工厂（04 锁图起步）'
      : (targetFactory === 'script' ? '已放入剧本加工厂（02 每3s截帧拉片）' : '待加工库排队中');
    const base = globalThis.VideoCanvas?.createEmptyTemplate
      ? globalThis.VideoCanvas.createEmptyTemplate({
          title,
          workDate,
          groupName: item.groupName || (item.sourcePlatform ? `${item.sourcePlatform}竞品复刻` : '竞品复刻'),
          benchmark: item.sourceUrl || item.benchmark || '爆款素材榜对标原作',
          queueStatus: initialStatus,
          queueOrder: nextQueueOrder(),
          currentStep: initialStep,
          stepNote: item.stepNote || defaultNote,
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
          status: statusText,
          linkedVideoId: '',
          queueStatus: initialStatus,
          queueOrder: nextQueueOrder(),
          currentStep: initialStep,
          stepNote: item.stepNote || defaultNote,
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
    base.status = statusText;
    base.queueStatus = initialStatus;
    base.currentStep = initialStep;
    base.gates = {
      scriptApproved: targetFactory === 'video',
      imagesApproved: false,
      videoReady: false
    };
    if (targetFactory === 'video' && Array.isArray(base.nodes)) {
      base.nodes = base.nodes.map(n => (n && n.kind === 'script' ? { ...n, status: '已定稿' } : n));
    }
    base.audioTrackMode = item.audioTrackMode || 'continuous_full_track';
    base.characterSpec = item.characterSpec || { mode: 'single', castCount: 1, lipSyncRule: '单人旁白限定嘴型' };
    base.sliceSpec = item.sliceSpec || (U.computeSliceRule ? U.computeSliceRule(30) : { totalDurationSec: 30, sliceSec: 5, sampleSec: 3, maxSliceSec: 15, label: '5秒/镜（硬上限≤15s）' });
    base.layerPrioritySpec = item.layerPrioritySpec || (U.DEFAULT_LAYER_PRIORITY_SPEC ? { ...U.DEFAULT_LAYER_PRIORITY_SPEC } : {
      separateBackgroundAndMotion: true,
      motionPriority: 'P0',
      motionPriorityRank: 1,
      bgCarouselPriority: 'P0',
      bgCarouselPriorityRank: 1,
      carouselIntervalSec: 3.5,
      maxStaticBgHoldSec: 4.5
    });
    base.embedHiCreator = item.embedHiCreator === true ? true : (item.embedHiCreator === false ? false : null);
    if (item.scriptPlan && typeof item.scriptPlan === 'object') {
      base.scriptPlan = item.scriptPlan;
    }
    if (Array.isArray(item.scriptTable) && item.scriptTable.length) {
      base.scriptTable = item.scriptTable;
    } else if (!Array.isArray(base.scriptTable) || !base.scriptTable.length) {
      base.scriptTable = U.buildAutoSlicedScriptTable
        ? U.buildAutoSlicedScriptTable(base.sliceSpec.totalDurationSec || 30, { refFrameUrl: item.sourceCoverUrl || '', title })
        : [];
    }
    base.motionDeconstruction = item.motionDeconstruction || (U.buildMotionDeconstructionSpec
      ? U.buildMotionDeconstructionSpec(base, base.scriptTable)
      : { motionPriority: 'P0', benchmarkVisualLogic: '', targetTransitionSec: 0.18, layers: [], keyMoments: [] });
    base.backgroundCore = item.backgroundCore || (U.buildBackgroundCoreSpec
      ? U.buildBackgroundCoreSpec(base, base.scriptTable)
      : { carouselPriority: 'P0', carouselIntervalSec: 3.5, maxHoldSec: 4.5, extractedKeywords: [], slots: [], candidateGallery: [] });
    base.voiceTrack = item.voiceTrack || DEFAULT_PINNED_VOICE_TRACK;
    base.voiceSpec = item.voiceSpec || `MiniMax 固定男声 ${base.voiceTrack.id}（${base.voiceTrack.name}）· ${base.voiceTrack.speed || 1.14}x · -14.8 LUFS`;
    base.bgmTrack = item.bgmTrack || pickDefaultBgmTrack(`${title} ${item.groupName || ''}`);
    if (targetFactory !== 'backlog') base.startedAt = new Date().toISOString();
    return base;
  }

  function ensureDefaultMediaSpecs(proj) {
    if (!proj.bgmTrack || !proj.bgmTrack.title) {
      proj.bgmTrack = pickDefaultBgmTrack(`${proj.title || ''} ${proj.groupName || ''}`);
    }
    if (!proj.voiceTrack || !proj.voiceTrack.id) {
      proj.voiceTrack = { ...DEFAULT_PINNED_VOICE_TRACK };
      if (!proj.voiceSpec) {
        proj.voiceSpec = `MiniMax 固定男声 ${proj.voiceTrack.id}（${proj.voiceTrack.name}）· ${proj.voiceTrack.speed || 1.14}x · -14.8 LUFS`;
      }
    }
    if ((!Array.isArray(proj.scriptTable) || !proj.scriptTable.length) && U.buildAutoSlicedScriptTable) {
      const dur = proj.sliceSpec?.totalDurationSec || 30;
      proj.sliceSpec = proj.sliceSpec || U.computeSliceRule(dur);
      proj.scriptTable = U.buildAutoSlicedScriptTable(dur, {
        castMode: proj.characterSpec?.mode || 'single',
        refFrameUrl: proj.sourceCoverUrl || '',
        bgmTitle: proj.bgmTrack?.title || ''
      });
    }
    if ((!proj.storyboardGrid || !Array.isArray(proj.storyboardGrid.groups)) && U.buildStoryboardGridPlan) {
      proj.storyboardGrid = U.buildStoryboardGridPlan(proj, { scriptTable: proj.scriptTable });
    }
  }

  async function sendProjectToScriptFactory(proj) {
    const sfCap = U.summarizeScriptFactoryConcurrency
      ? U.summarizeScriptFactoryConcurrency(projects, scriptMaxConcurrency)
      : { activeCount: 0, maxConcurrency: scriptMaxConcurrency, availableSlots: scriptMaxConcurrency };
    if (U.deriveQueueStatus(proj) !== 'processing' && sfCap.activeCount >= sfCap.maxConcurrency) {
      if (!confirm(`剧本加工厂并发已达 ${sfCap.activeCount}/${sfCap.maxConcurrency} 条上限（最多同时 5 条），确定仍要强行放入吗？`)) return proj;
    }
    ensureDefaultMediaSpecs(proj);
    if (U.autoFixMultiTrackLogic) U.autoFixMultiTrackLogic(proj);
    proj.queueStatus = 'processing';
    proj.status = '剧本加工中';
    applyStepState(proj, 'deconstruct');
    const tt = U.deriveTaskType ? U.deriveTaskType(proj) : 'video';
    proj.stepNote = tt === 'graphic'
      ? `已放入文案加工：原图版式拆解与 3 版裂变文案`
      : `连贯流 ①剧本生成 → ②${proj.storyboardGrid?.cellsPerGrid || 15}宫格分镜(${proj.storyboardGrid?.groupCount || 1}组) → ③视频制作 · 配乐「${proj.bgmTrack.title}」`;
    if (!proj.startedAt) proj.startedAt = new Date().toISOString();
    return await saveProject(proj, `已放入剧本加工厂（含宫格分镜连贯流）：${proj.title}`);
  }

  async function sendProjectToVideoFactory(proj, opts = {}) {
    const summary = U.summarizePipeline(projects, maxConcurrency);
    if (U.deriveQueueStatus(proj) !== 'processing' && summary.activeConcurrency >= maxConcurrency) {
      if (!confirm(`视频加工厂并发已达 ${summary.activeConcurrency}/${maxConcurrency} 条上限，确定仍要放入视频加工吗？`)) return proj;
    }
    ensureDefaultMediaSpecs(proj);
    if (U.autoFixMultiTrackLogic) U.autoFixMultiTrackLogic(proj);
    if (proj.storyboardGrid) proj.storyboardGrid.approved = true;
    proj.queueStatus = 'processing';
    proj.status = '视频加工中';
    if (!proj.directorApprovedAt) proj.directorApprovedAt = new Date().toISOString();
    applyStepState(proj, 'image');
    proj.stepNote = opts.fromScript
      ? `剧本+宫格分镜已定稿，已转入视频加工厂（04 宫格锁图起步） · 配乐「${proj.bgmTrack.title}」`
      : `已从待加工库走完剧本/宫格分镜进入视频加工厂（04 宫格锁图） · 配乐「${proj.bgmTrack.title}」`;
    if (!proj.startedAt) proj.startedAt = new Date().toISOString();
    const saved = await saveProject(proj);
    if (opts.copyCmd && U.buildStage2Instruction) {
      await navigator.clipboard?.writeText(U.buildStage2Instruction(saved)).catch(() => {});
      toast(`已放入视频加工厂并复制对话2指令：${saved.title}`);
    } else {
      toast(`已放入视频加工厂（04 锁图起步）：${saved.title}`);
    }
    return saved;
  }

  async function returnProjectToBacklog(proj) {
    proj.queueStatus = 'queued';
    proj.status = '待加工';
    applyStepState(proj, 'queued');
    proj.stepNote = '已退回待加工库重新排期';
    return await saveProject(proj, `已退回待加工库：${proj.title}`);
  }

  async function returnProjectToScriptFactory(proj) {
    proj.queueStatus = 'processing';
    proj.status = '剧本修改中';
    const g = proj.gates || (proj.gates = { scriptApproved: false, imagesApproved: false, videoReady: false });
    g.scriptApproved = false;
    g.imagesApproved = false;
    g.videoReady = false;
    proj.currentStep = 'script';
    proj.stage = 'script';
    proj.stepNote = '已退回剧本加工厂调整 6 板块剧本';
    return await saveProject(proj, `已退回剧本加工厂：${proj.title}`);
  }

  async function enqueueFromCapture(item = {}, opts = {}) {
    await loadProjects(!loaded);
    const targetFactory = ['backlog', 'script', 'video'].includes(opts.targetFactory)
      ? opts.targetFactory
      : (opts.autoStart ? 'script' : 'backlog');
    const visCtx = getVisualContext();
    const resolvedVis = U.resolveBacklogVisual ? U.resolveBacklogVisual(item, visCtx) : { rawCoverUrl: item.sourceCoverUrl || '' };
    const enrichedItem = {
      ...item,
      sourceCoverUrl: item.sourceCoverUrl || resolvedVis.rawCoverUrl || '',
      sourceLikes: Number.isSafeInteger(item.sourceLikes) && item.sourceLikes >= 0 ? item.sourceLikes : resolvedVis.sourceLikes
    };
    const cleanUrl = String(enrichedItem.sourceUrl || '').trim();
    const normClean = cleanUrl.split('?')[0].replace(/\/+$/, '');
    if (normClean) {
      const duplicate = projects.find(p => {
        const pNorm = String(p.sourceUrl || '').trim().split('?')[0].replace(/\/+$/, '');
        return pNorm && pNorm === normClean && U.deriveQueueStatus(p) !== 'completed';
      });
      if (duplicate) {
        let backfilledCover = false;
        if (!duplicate.sourceCoverUrl && enrichedItem.sourceCoverUrl) {
          duplicate.sourceCoverUrl = enrichedItem.sourceCoverUrl;
          backfilledCover = true;
        }
        const dupLoc = describeProjectFactory(duplicate);
        if (dupLoc === 'backlog' && (targetFactory === 'script' || targetFactory === 'video')) {
          const upgraded = targetFactory === 'video'
            ? await sendProjectToVideoFactory(duplicate)
            : await sendProjectToScriptFactory(duplicate);
          if (opts.navigateToCenter) switchToProcessingView('queue');
          return { duplicate: false, upgraded: true, project: upgraded };
        }
        if (backfilledCover) {
          await saveProject(duplicate).catch(() => {});
        }
        toast(`该素材已在「${FACTORY_LABELS[dupLoc] || '待加工库'}」（${duplicate.title}）`);
        if (opts.navigateToCenter) switchToProcessingView('queue');
        return { duplicate: true, project: duplicate };
      }
    }
    const project = buildTemplateForCapture(enrichedItem, { targetFactory });
    const saved = await saveProject(project);
    const { backlog } = U.partitionFactories(projects);
    const pos = Math.max(1, backlog.findIndex(p => p.id === saved.id) + 1);
    toast(targetFactory === 'video'
      ? `已直接放入视频加工厂（${saved.title}）`
      : targetFactory === 'script'
        ? `已放入剧本加工厂（${saved.title}）`
        : `已放入待加工库（#${String(pos).padStart(2, '0')}）`);
    if (opts.navigateToCenter || targetFactory === 'video' && opts.navigateToCenter) switchToProcessingView('queue');
    return { duplicate: false, project: saved };
  }

  function switchToProcessingView(tab = 'queue') {
    const navBtn = document.querySelector('aside .nav[data-view="processing-center"]');
    if (navBtn && !navBtn.classList.contains('active')) navBtn.click();
    activeTab = tab;
    renderAll();
  }

  function switchToScriptFactory(tab = 'queue', projectId = '') {
    if (projectId) sfActiveEditorProjectId = projectId;
    sfActiveTab = tab;
    const navBtn = document.querySelector('aside .nav[data-view="script-factory"]');
    if (navBtn && !navBtn.classList.contains('active')) navBtn.click();
    renderAll();
  }

  function openScriptEditor(projectId) {
    switchToScriptFactory('editor', projectId);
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
    const tt = U.deriveTaskType ? U.deriveTaskType(project) : 'video';
    const g = project.gates || (project.gates = { scriptApproved: false, imagesApproved: false, videoReady: false });
    project.currentStep = nextStepKey;
    project.stage = nextStepKey;
    if (tt === 'graphic') {
      project.requiredSteps = [...(U.MANDATORY_GRAPHIC_STEP_KEYS || ['queued', 'deconstruct', 'copy', 'image', 'excel', 'done'])];
      if (nextStepKey === 'queued') {
        g.scriptApproved = false;
        g.imagesApproved = false;
        g.videoReady = false;
        project.queueStatus = 'queued';
      } else if (nextStepKey === 'deconstruct' || nextStepKey === 'copy') {
        g.scriptApproved = false;
        g.imagesApproved = false;
        g.videoReady = false;
        if (!project.startedAt) project.startedAt = new Date().toISOString();
        if (U.deriveQueueStatus(project) === 'queued') project.queueStatus = 'processing';
      } else if (nextStepKey === 'image') {
        g.scriptApproved = true;
        g.imagesApproved = false;
        g.videoReady = false;
      } else if (nextStepKey === 'excel') {
        g.scriptApproved = true;
        g.imagesApproved = true;
        g.videoReady = true;
      } else if (nextStepKey === 'done') {
        g.scriptApproved = true;
        g.imagesApproved = true;
        g.videoReady = true;
        project.queueStatus = 'completed';
        project.status = '已交付';
        if (!project.completedAt) project.completedAt = new Date().toISOString();
      }
      return;
    }
    if (Array.isArray(U.MANDATORY_STEP_KEYS) && (!Array.isArray(project.requiredSteps) || project.requiredSteps.length !== U.MANDATORY_STEP_KEYS.length)) {
      project.requiredSteps = [...U.MANDATORY_STEP_KEYS];
    }
    if (nextStepKey === 'queued') {
      g.scriptApproved = false;
      g.imagesApproved = false;
      g.videoReady = false;
      project.queueStatus = 'queued';
    } else if (nextStepKey === 'deconstruct' || nextStepKey === 'script') {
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
    } else if (nextStepKey === 'voice' || nextStepKey === 'bgm' || nextStepKey === 'post' || nextStepKey === 'qa') {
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

    const projCredit = estimateProjectCredits(project);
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
        xhsTags,
        bgmTrack: project.bgmTrack || pickDefaultBgmTrack(project.title),
        voiceTrack: project.voiceTrack || DEFAULT_PINNED_VOICE_TRACK,
        ...(projCredit.mode === 'actual'
          ? { actualCredits: projCredit.credits, creditsSource: 'actual' }
          : { estimatedCredits: projCredit.credits }),
        estimatedCreditsNote: projCredit.detail
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || '同步样片审核失败');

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
    project.stepNote = `已直出样片审核（${data.video.id}）`;
    await saveProject(project, `已直出样片审核（${data.video.id}）`);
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
          <label>封面图链接（可选，留空自动匹配）<input type="url" id="pc-in-cover" maxlength="1000" placeholder="https://... 或 /ip/frames/..."></label>
          <label>系列分组<input type="text" id="pc-in-group" value="竞品复刻" maxlength="60"></label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" class="pc-btn" id="pc-in-voice-btn">🎙️ 音色：精英青年-beta ★</button>
            <button type="button" class="pc-btn" id="pc-in-bgm-btn">🎵 音乐：自动匹配轻音乐</button>
          </div>
          <div class="pc-hc-form-row">
            <span>视频内容是否嵌入 hiCreator</span>
            <button type="button" class="pb-hc-toggle ${getDefaultEmbedHiCreator() ? 'is-on' : 'is-off'}" id="pc-in-hc-toggle" data-val="${getDefaultEmbedHiCreator() ? 'true' : 'false'}" aria-pressed="${getDefaultEmbedHiCreator() ? 'true' : 'false'}">${getDefaultEmbedHiCreator() ? '🏷️ 嵌入 hiCreator' : '🚫 不嵌入 hiCreator'}</button>
          </div>
          <label>入库流转去向
            <select id="pc-in-dest">
              <option value="backlog">放入待加工库（先排队排期，稍后分发）</option>
              <option value="script">直接放入剧本加工厂（开始 02-03 剧本拆解）</option>
              <option value="video">直接放入视频加工厂（跳过剧本 · 04 锁图起步）</option>
            </select>
          </label>
          <div class="actions"><button type="submit" class="primary">确认入库</button></div>
        </form>
      `;
      document.body.append(addDialog);
      let addVoiceTrack = { ...DEFAULT_PINNED_VOICE_TRACK };
      let addBgmTrack = null;
      addDialog.querySelector('#pc-in-voice-btn').onclick = () => {
        openVoiceLibraryDialog({
          title: addDialog.querySelector('#pc-in-title')?.value?.trim() || '新建加工任务',
          currentVoice: addVoiceTrack,
          onSelect: async voice => {
            addVoiceTrack = voice || { ...DEFAULT_PINNED_VOICE_TRACK };
            addDialog.querySelector('#pc-in-voice-btn').textContent = `🎙️ 音色：${addVoiceTrack.name}`;
          }
        });
      };
      addDialog.querySelector('#pc-in-bgm-btn').onclick = () => {
        openBgmLibraryDialog({
          title: addDialog.querySelector('#pc-in-title')?.value?.trim() || '新建加工任务',
          currentTrack: addBgmTrack,
          onSelect: async track => {
            addBgmTrack = track || null;
            addDialog.querySelector('#pc-in-bgm-btn').textContent = addBgmTrack ? `🎵 音乐：${addBgmTrack.title}` : '🎵 音乐：自动匹配轻音乐';
          }
        });
      };
      const addHcBtn = addDialog.querySelector('#pc-in-hc-toggle');
      if (addHcBtn) {
        addHcBtn.onclick = () => {
          const next = addHcBtn.dataset.val !== 'true';
          addHcBtn.dataset.val = next ? 'true' : 'false';
          addHcBtn.classList.toggle('is-on', next);
          addHcBtn.classList.toggle('is-off', !next);
          addHcBtn.setAttribute('aria-pressed', String(next));
          addHcBtn.textContent = next ? '🏷️ 嵌入 hiCreator' : '🚫 不嵌入 hiCreator';
          setDefaultEmbedHiCreator(next);
        };
      }
      addDialog.querySelector('#pc-add-close').onclick = () => addDialog.close();
      addDialog.querySelector('#pc-add-form').addEventListener('submit', async event => {
        event.preventDefault();
        const dest = addDialog.querySelector('#pc-in-dest')?.value || 'backlog';
        const embedHiCreator = addDialog.querySelector('#pc-in-hc-toggle')?.dataset.val === 'true';
        await enqueueFromCapture({
          title: addDialog.querySelector('#pc-in-title').value.trim(),
          sourcePlatform: addDialog.querySelector('#pc-in-platform').value,
          sourceAuthor: addDialog.querySelector('#pc-in-author').value.trim(),
          workDate: addDialog.querySelector('#pc-in-date').value || todayBeijingYMD(),
          sourceUrl: addDialog.querySelector('#pc-in-url').value.trim(),
          sourceCoverUrl: addDialog.querySelector('#pc-in-cover')?.value.trim() || '',
          groupName: addDialog.querySelector('#pc-in-group').value.trim() || '竞品复刻',
          embedHiCreator,
          voiceTrack: addVoiceTrack,
          bgmTrack: addBgmTrack
        }, { targetFactory: dest, navigateToCenter: dest === 'video' });
        addVoiceTrack = { ...DEFAULT_PINNED_VOICE_TRACK };
        addBgmTrack = null;
        addDialog.querySelector('#pc-in-voice-btn').textContent = '🎙️ 音色：精英青年-beta ★';
        addDialog.querySelector('#pc-in-bgm-btn').textContent = '🎵 音乐：自动匹配轻音乐';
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
          <h2>完成加工并直出「样片审核」</h2>
          <button type="button" class="secondary" id="pc-comp-close">关闭</button>
        </div>
        <form id="pc-comp-form" class="vp-upload-form">
          <input type="hidden" id="pc-comp-project-id">
          <p id="pc-comp-title" style="margin:0;font-weight:700;"></p>
          <label>Google Drive 成片链接或 File ID（必填）<input type="text" id="pc-comp-video" required placeholder="https://drive.google.com/file/d/... 或 File ID"></label>
          <label>Google Drive 封面链接或 File ID（可选）<input type="text" id="pc-comp-cover" placeholder="https://drive.google.com/file/d/..."></label>
          <label>成片规格<input type="text" id="pc-comp-spec" value="1080×1920 · 30fps · -15 LUFS"></label>
          <div class="actions"><button type="submit" class="primary">↗ 同步到样片审核</button></div>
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
          toast(err.message || '直出样片审核失败');
        }
      });
    }

    return { addDialog, completeDialog };
  }

  async function openConsensusSkillDialog() {
    let dlg = document.getElementById('pc-consensus-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'pc-consensus-dialog';
      dlg.className = 'vp-dialog';
      dlg.style.cssText = 'width:min(880px,94vw);max-height:86vh;';
      dlg.innerHTML = `
        <div class="vp-dialog-head">
          <h2>📘 三台 Mac 共识 Skill · 现行规章制度与多开对话岗前培训</h2>
          <button type="button" class="secondary" id="pc-cs-close">关闭</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;padding:10px 18px;border-bottom:1px solid #e6eee8;background:#f7fbf8;align-items:center;">
          <button type="button" class="pc-btn primary" id="pc-cs-copy-full">📋 复制共识 SKILL.md 全文</button>
          <button type="button" class="pc-btn" id="pc-cs-copy-train">🎓 复制「多开对话岗前培训」开场词</button>
          <button type="button" class="pc-btn" id="pc-cs-copy-sync">⚡ 复制本机一键同步命令</button>
          <a class="pc-btn" href="/skills/three-mac-cluster/SKILL.md" download="SKILL.md">下载 SKILL.md</a>
          <a class="pc-btn" href="/docs/three-mac-consensus.md" target="_blank" rel="noopener noreferrer">新窗口打开 ↗</a>
        </div>
        <pre id="pc-cs-body" style="margin:0;padding:16px 18px;max-height:62vh;overflow:auto;font-size:12.5px;line-height:1.65;white-space:pre-wrap;background:#ffffff;color:#143622;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">正在读取线上共识 Skill…</pre>
      `;
      document.body.append(dlg);
      dlg.querySelector('#pc-cs-close').onclick = () => dlg.close();
      dlg.querySelector('#pc-cs-copy-full').onclick = async () => {
        const text = dlg.querySelector('#pc-cs-body')?.textContent || '';
        try { await navigator.clipboard.writeText(text); toast('已复制三机共识 SKILL.md 全文'); } catch { toast('复制失败'); }
      };
      dlg.querySelector('#pc-cs-copy-train').onclick = async () => {
        const promptText = [
          '【多开对话岗前培训 · 接单前强制 5 步自检】',
          '1. 先拉取并读取三机唯一共识 Skill：https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md（本地路径 ~/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md）。',
          '2. 明确你所在机器身份：家里 Air = 视频分身 1 号（含 home-publish），公司 MBP = 视频分身 2 号，Ruby 电脑 = 视频分身 3 号；把你的当前对话 ID（claimedConvId）与标题（claimedConvTitle）上报回看板。',
          '3. 接单先核验 GET /api/canvas/projects/<id>/dispatch 中的 envelopeSha256、leaseEpoch 与 artifactManifest 已完成步，严禁丢字段或重跑已验收步骤。',
          '4. 严格遵守现行规章：AI博主=深色曜石#06080F+固定男声male-qn-jingying-jingpin+无数字人+2000首BGM(-14.8 LUFS)+产出内容必嵌hiCreator广告点与功能点(读Hi Creator)+Google Ultra优先(LibTV必先报价)+盲审≥88；小红书图文=原图顺序不丢+3版裂变+正图正文0硬广+3:4像素+评论区自然植入hiCreator+六列Excel；飞书消息开头加 xisha ai分身。',
          '5. 心跳/上报遇到 409 LEASE_LOST 或 ENVELOPE_CHANGED 立刻停手止损。'
        ].join('\n');
        try { await navigator.clipboard.writeText(promptText); toast('已复制「多开对话岗前培训」Prompt，可直接发给任意新开对话'); } catch { toast('复制失败'); }
      };
      dlg.querySelector('#pc-cs-copy-sync').onclick = async () => {
        try { await navigator.clipboard.writeText(CONSENSUS_SYNC_CMD); toast('已复制共识 Skill 一键同步命令'); } catch { toast('复制失败'); }
      };
    }
    dlg.showModal();
    const bodyEl = dlg.querySelector('#pc-cs-body');
    try {
      const res = await fetch('/skills/three-mac-cluster/SKILL.md', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      bodyEl.textContent = await res.text();
    } catch (err) {
      bodyEl.textContent = `加载共识 Skill 失败：${err?.message || '网络异常'}\n\n可尝试直接访问：${location.origin}/skills/three-mac-cluster/SKILL.md`;
    }
  }

  function openConnectMacDialog() {
    let dlg = document.getElementById('pc-connect-mac-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'pc-connect-mac-dialog';
      dlg.className = 'vp-dialog pc-connect-dialog';
      dlg.style.cssText = 'width:min(780px,94vw);max-height:88vh;';
      dlg.innerHTML = `
        <div class="vp-dialog-head">
          <div>
            <h2>⚡ 接入视频分身 3 号（Ruby 电脑）· 持续收单自动排产</h2>
            <p class="pc-connect-sub">免 git clone · 25s 常驻心跳抢单 · 自动同步三机共识 Skill</p>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <button type="button" class="pc-btn primary" id="pc-cm-copy-ai-top">📋 复制给 AI（推荐）</button>
            <button type="button" class="secondary" id="pc-cm-close">关闭</button>
          </div>
        </div>
        <div class="pc-connect-body">
          <section class="pc-connect-block is-featured">
            <div class="pc-connect-block-head">
              <div>
                <span class="pc-connect-badge">推荐 · 一步打通自动拉起</span>
                <h3>方式一：直接发给 3 号机的 Antigravity AI</h3>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <a class="pc-connect-link" href="/runner/slot3.md" target="_blank" rel="noopener">查看接入规范 ↗</a>
                <button type="button" class="pc-btn primary" id="pc-cm-copy-ai">📋 复制给 AI</button>
              </div>
            </div>
            <p class="pc-connect-note">直接粘贴到 3 号机的 Antigravity 对话框，AI 会自动安装 25s 常驻守护 + 捕获对话凭据（<code>ls-env.json</code>）打通自动拉起新对话排产 + 同步三机共识。</p>
            <pre class="pc-connect-pre is-tall" id="pc-cm-ai-prompt">${esc(MAC_RUNNER_SLOT3_AI_PROMPT)}</pre>
          </section>

          <section class="pc-connect-block">
            <div class="pc-connect-block-head">
              <div>
                <span class="pc-connect-badge is-soft">终端单行 · 免 git clone</span>
                <h3>方式二：在 3 号机终端直接运行</h3>
              </div>
              <button type="button" class="pc-btn" id="pc-cm-copy3">📋 复制终端命令</button>
            </div>
            <pre class="pc-connect-pre" id="pc-cm-cmd3">${esc(MAC_RUNNER_SLOT3_CMD)}</pre>
            <p class="pc-connect-note">在系统终端运行可立即 24h 常驻收单落盘到 <code>~/suishouji-runner-work/inbox/</code>；若要自动拉起 Antigravity 新对话排产，推荐用方式一或在 Antigravity 对话内补跑一次 <code>node ~/.local/share/suishouji-runner/mac-runner.mjs --sync-ls-env</code>。</p>
          </section>

          <section class="pc-connect-grid" aria-label="快捷工具卡片">
            <div class="pc-connect-tool-card">
              <div class="pc-connect-tool-top">
                <strong>Antigravity（推荐）</strong>
                <span class="pc-connect-chip">自动拉起</span>
              </div>
              <p>一步打通持续收单 + 自动拉起新对话排产</p>
              <button type="button" class="pc-btn primary" id="pc-cm-card-ai">📋 复制给 AI</button>
            </div>
            <div class="pc-connect-tool-card">
              <div class="pc-connect-tool-top">
                <strong>Mac 终端（免 clone）</strong>
                <span class="pc-connect-chip">开机自启</span>
              </div>
              <p>单行 curl 安装开机自启常驻守护</p>
              <button type="button" class="pc-btn" id="pc-cm-card-term">📋 复制命令</button>
            </div>
            <div class="pc-connect-tool-card">
              <div class="pc-connect-tool-top">
                <strong>1 / 2 号机更新</strong>
                <span class="pc-connect-chip">保留配置</span>
              </div>
              <p>通用在线覆盖更新，不丢失本地身份配置</p>
              <button type="button" class="pc-btn" id="pc-cm-copy1">📋 复制更新命令</button>
            </div>
            <div class="pc-connect-tool-card">
              <div class="pc-connect-tool-top">
                <strong>三机共识 Skill</strong>
                <span class="pc-connect-chip">SOP 同步</span>
              </div>
              <p>仅同步全站红线与岗前培训 5 步规范</p>
              <button type="button" class="pc-btn" id="pc-cm-copy2">📋 复制同步命令</button>
            </div>
          </section>
        </div>
      `;
      document.body.append(dlg);
      const copyAiPrompt = async () => {
        try {
          await navigator.clipboard.writeText(MAC_RUNNER_SLOT3_AI_PROMPT);
          toast('已复制 3 号机 AI 一键接入指令，直接粘贴给 3 号机 Antigravity');
        } catch {
          toast('复制失败');
        }
      };
      const copySlot3Cmd = async () => {
        try {
          await navigator.clipboard.writeText(MAC_RUNNER_SLOT3_CMD);
          toast('已复制 3 号机单行终端命令');
        } catch {
          toast('复制失败');
        }
      };
      dlg.querySelector('#pc-cm-close').onclick = () => dlg.close();
      dlg.querySelector('#pc-cm-copy-ai-top').onclick = copyAiPrompt;
      dlg.querySelector('#pc-cm-copy-ai').onclick = copyAiPrompt;
      dlg.querySelector('#pc-cm-card-ai').onclick = copyAiPrompt;
      dlg.querySelector('#pc-cm-copy3').onclick = copySlot3Cmd;
      dlg.querySelector('#pc-cm-card-term').onclick = copySlot3Cmd;
      dlg.querySelector('#pc-cm-copy1').onclick = async () => {
        try { await navigator.clipboard.writeText(MAC_RUNNER_INSTALL_CMD); toast('已复制通用/1-2号机在线更新命令'); } catch { toast('复制失败'); }
      };
      dlg.querySelector('#pc-cm-copy2').onclick = async () => {
        try { await navigator.clipboard.writeText(CONSENSUS_SYNC_CMD); toast('已复制共识 Skill 同步命令'); } catch { toast('复制失败'); }
      };
    }
    dlg.showModal();
  }

  async function openDispatchTraceDialog(projectId) {
    let dlg = document.getElementById('pc-dispatch-trace-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'pc-dispatch-trace-dialog';
      dlg.className = 'vp-dialog';
      dlg.style.cssText = 'width:min(820px,94vw);max-height:86vh;';
      dlg.innerHTML = `
        <div class="vp-dialog-head">
          <h2>🔍 全链路无损派发追踪与审计时间线</h2>
          <button type="button" class="secondary" id="pc-dt-close">关闭</button>
        </div>
        <div id="pc-dt-body" style="padding:16px 18px;max-height:70vh;overflow:auto;display:flex;flex-direction:column;gap:12px;">正在拉取派单指纹与审计事件…</div>
      `;
      document.body.append(dlg);
      dlg.querySelector('#pc-dt-close').onclick = () => dlg.close();
    }
    const bodyEl = dlg.querySelector('#pc-dt-body');
    bodyEl.innerHTML = '<div style="padding:16px;color:#556b5d;">正在加载无损派单包与历史事件…</div>';
    dlg.showModal();
    try {
      const res = await fetch(`/api/canvas/projects/${encodeURIComponent(projectId)}/dispatch`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.message || `HTTP ${res.status}`);
      const stepsEntries = Object.entries(data.artifactManifest?.steps || {});
      const events = Array.isArray(data.events) ? data.events : [];
      const proj = projects.find(x => x.id === projectId) || {};
      const convInfo = resolveClaimedConvInfo(proj);
      bodyEl.innerHTML = `
        <div class="pc-loop-kv">
          <div><span>任务类型与派发模式</span><strong>${data.taskType === 'graphic' ? '🖼️ 小红书图文' : '🎬 视频'} · ${data.dispatchMode === 'pinned' ? `📌 指定分身 (${esc(getRunnerDisplayName(data.targetRunnerId))})` : '⚡ 集群自由抢单'}</strong></div>
          <div><span>当前认领归属</span><strong>${data.claimedBy ? `🤖 ${esc(getRunnerDisplayName(data.claimedBy))}${convInfo.convTitle ? ` · 对话「${esc(convInfo.convTitle)}」` : (convInfo.convId ? ` · 对话(${esc(convInfo.convId.slice(0, 8))})` : '')}` : '未认领'}</strong></div>
          <div><span>无损指纹 (SHA-256)</span><strong><code>${esc((data.envelopeSha256 || '').slice(0, 16))}…</code> · v${Number(data.envelopeVersion || 1)} · epoch #${Number(data.leaseEpoch || 0)}</strong></div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="pc-btn primary" id="pc-dt-copy-json">📋 复制完整无损派单包 JSON</button>
          <button type="button" class="pc-btn" id="pc-dt-copy-inst">🎓 复制带岗前培训接单指令</button>
        </div>
        <div>
          <strong style="font-size:13px;color:#143622;">已记录阶段工件（跨机续跑依据）</strong>
          ${stepsEntries.length ? stepsEntries.map(([sk, info]) => `
            <div style="margin-top:6px;padding:8px 10px;border:1px solid #dce8e0;border-radius:9px;background:#f8fbf9;font-size:12px;">
              <strong>步骤 ${esc(sk)}</strong> · ${info.verified ? '✅ 已校验' : '⏳ 待校验'} · 执行者 ${esc(getRunnerDisplayName(info.runnerId || ''))} · epoch #${Number(info.leaseEpoch || 0)}
              ${(info.files || []).length ? `<div style="margin-top:4px;display:flex;flex-wrap:wrap;gap:6px;">${info.files.map(f => `<span class="pc-chip">${esc(f.role)}: ${esc(f.name)}${f.sha256 ? ` (${esc(f.sha256.slice(0, 8))})` : ''}${f.cloudUrl ? ` <a href="${esc(f.cloudUrl)}" target="_blank" rel="noopener noreferrer">↗</a>` : ''}</span>`).join('')}</div>` : ''}
            </div>
          `).join('') : '<div style="margin-top:6px;font-size:12px;color:#667c6e;">暂无已上传阶段工件（尚未开始或等待首步落盘）</div>'}
        </div>
        <div>
          <strong style="font-size:13px;color:#143622;">派发审计时间线（${events.length} 条）</strong>
          <div style="margin-top:6px;display:grid;gap:6px;">
            ${events.length ? events.map(ev => `
              <div style="padding:7px 10px;border:1px solid #e3ece6;border-radius:8px;background:#fff;font-size:12px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;">
                <span><b>${esc(ev.eventType)}</b> · step=${esc(ev.stepKey || '-')} · ${ev.runnerId ? esc(getRunnerDisplayName(ev.runnerId)) : '系统'} · epoch #${Number(ev.leaseEpoch || 0)}</span>
                <small style="color:#62786a;">${esc(new Date(ev.createdAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }))}</small>
              </div>
            `).join('') : '<div style="font-size:12px;color:#667c6e;">暂无历史审计事件</div>'}
          </div>
        </div>
      `;
      bodyEl.querySelector('#pc-dt-copy-json').onclick = async () => {
        try {
          await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
          toast('已复制完整无损派单包 JSON');
        } catch { toast('复制失败'); }
      };
      bodyEl.querySelector('#pc-dt-copy-inst').onclick = async () => {
        const inst = data.taskType === 'graphic' && U.buildGraphicInstruction
          ? U.buildGraphicInstruction({ ...proj, ...data.envelope, envelopeSha256: data.envelopeSha256, envelopeVersion: data.envelopeVersion })
          : U.buildStage1Instruction(proj);
        const wrapped = `请先完成 https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md 岗前培训 5 步自检，再按下方无损派单执行：\n\n${inst}`;
        try {
          await navigator.clipboard.writeText(wrapped);
          toast('已复制带岗前培训的接单指令');
        } catch { toast('复制失败'); }
      };
    } catch (err) {
      bodyEl.innerHTML = `<div class="empty">加载失败：${esc(err?.message || '网络异常')}</div>`;
    }
  }

  function openGraphicTaskDialog() {
    let dlg = document.getElementById('pc-graphic-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'pc-graphic-dialog';
      dlg.className = 'vp-dialog';
      dlg.style.cssText = 'width:min(680px,94vw);';
      dlg.innerHTML = `
        <div class="vp-dialog-head">
          <h2>🖼️ 新建图文任务（小红书 $skill-1 裂变产线）</h2>
          <button type="button" class="secondary" id="pc-gr-close">关闭</button>
        </div>
        <form id="pc-gr-form" class="vp-upload-form">
          <label>图文选题 / 标题<input type="text" id="pc-gr-title" required maxlength="140" placeholder="例如：别再手动整理周报！这3个AI模板直接套用"></label>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
            <label>裂变版数<input type="number" id="pc-gr-variants" min="1" max="10" value="3"></label>
            <label>来源笔记 ID（去重用）<input type="text" id="pc-gr-noteid" maxlength="80" placeholder="如 6758abcd..."></label>
            <label>生产日期<input type="date" id="pc-gr-date" value="${todayBeijingYMD()}"></label>
          </div>
          <label>对标小红书链接<input type="url" id="pc-gr-url" maxlength="1000" placeholder="https://www.xiaohongshu.com/explore/..."></label>
          <label>原图链接（每行一张，严格按上传顺序保存不丢失）<textarea id="pc-gr-images" rows="3" placeholder="https://... (首图)\nhttps://... (第2页)"></textarea></label>
          <label>派发到哪台 Mac
            <select id="pc-gr-target"></select>
          </label>
          <label style="display:flex;align-items:center;gap:8px;flex-direction:row;">
            <input type="checkbox" id="pc-gr-autostart" checked style="width:auto;">
            立即放入剧本/文案加工厂开放抢单（不勾选则先放入待加工库）
          </label>
          <div class="actions"><button type="submit" class="primary">确认无损入队</button></div>
        </form>
      `;
      document.body.append(dlg);
      dlg.querySelector('#pc-gr-close').onclick = () => dlg.close();
      dlg.querySelector('#pc-gr-form').addEventListener('submit', async event => {
        event.preventDefault();
        const title = dlg.querySelector('#pc-gr-title').value.trim();
        const variantCount = Math.max(1, Math.min(10, Number(dlg.querySelector('#pc-gr-variants').value || 3)));
        const sourceNoteId = dlg.querySelector('#pc-gr-noteid').value.trim();
        const workDate = dlg.querySelector('#pc-gr-date').value || todayBeijingYMD();
        const sourceUrl = dlg.querySelector('#pc-gr-url').value.trim();
        const rawImgs = dlg.querySelector('#pc-gr-images').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const sourceImages = rawImgs.map((url, idx) => ({ order: idx + 1, url, name: `orig-${idx + 1}` }));
        const targetVal = dlg.querySelector('#pc-gr-target').value;
        const autoStart = dlg.querySelector('#pc-gr-autostart').checked;
        const step = autoStart ? 'deconstruct' : 'queued';
        const qs = autoStart ? 'processing' : 'queued';
        const proj = {
          id: 'cp-gr-' + workDate.replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 6),
          title,
          workDate,
          groupName: '小红书图文',
          taskType: 'graphic',
          dispatchMode: targetVal ? 'pinned' : 'auto',
          targetRunnerId: targetVal,
          aspect: '3:4',
          stage: step,
          status: autoStart ? '进行中' : '待加工',
          queueStatus: qs,
          queueOrder: nextQueueOrder(),
          currentStep: step,
          stepNote: autoStart ? `图文 6 步已开跑 · 裂变 ${variantCount} 版 · 0硬广/3:4校验` : '待加工库排队中',
          sourceUrl,
          sourceCoverUrl: sourceImages[0]?.url || '',
          sourcePlatform: '小红书',
          skillsUsed: ['skill-1', 'herness', 'xhs-34-layout', 'excel-6col-delivery'],
          requiredSteps: [...(U.MANDATORY_GRAPHIC_STEP_KEYS || ['queued', 'deconstruct', 'copy', 'image', 'excel', 'done'])],
          graphicMeta: {
            sourceNoteId,
            sourceImages,
            variantCount,
            targetTopic: title,
            ratio34Verified: false,
            zeroAdVerified: true,
            excelColumns: ['标题', '正文', '标签', '评论任务兼职', '兼职大号评论1', '兼职小号评论2']
          },
          gates: { scriptApproved: false, imagesApproved: false, videoReady: false },
          nodes: [],
          edges: [],
          ...(autoStart ? { startedAt: new Date().toISOString() } : {})
        };
        await saveProject(proj, `图文任务已无损入队（${targetVal ? getRunnerDisplayName(targetVal) : '3 机集群自动抢单'}）：${title}`);
        event.target.reset();
        dlg.close();
      });
    }
    const sel = dlg.querySelector('#pc-gr-target');
    const runnerOpts = (runnerCloudState.runners || []).map(r => `<option value="${esc(r.runnerId)}">📌 指定：${esc(r.displayName || getRunnerDisplayName(r.runnerId))}</option>`).join('');
    sel.innerHTML = `<option value="">⚡ 3 机集群自动抢单（空闲分身优先）</option>${runnerOpts}`;
    dlg.showModal();
  }

  function ensureShell() {
    if (!root) return {};
    if (!root.querySelector('.pc-mode-bar')) {
      root.innerHTML = `
        <div class="pc-shell">
          <div class="pc-mode-bar">
            <div class="pc-mode-tabs" role="tablist" aria-label="视频加工厂视图">
              <button type="button" class="pc-mode-btn" id="pc-tab-queue" data-pc-tab="queue" role="tab" aria-selected="true">视频流水线</button>
              <button type="button" class="pc-mode-btn" id="pc-tab-canvas" data-pc-tab="canvas" role="tab" aria-selected="false">生产画布</button>
            </div>
            <div class="pc-top-controls" id="pc-top-controls"></div>
          </div>
          <div id="pc-cluster-strip-host" class="pc-cluster-strip-host"></div>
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

  function ensureScriptFactoryShell() {
    if (!scriptFactoryRoot) return {};
    if (!scriptFactoryRoot.querySelector('.pc-mode-bar')) {
      scriptFactoryRoot.innerHTML = `
        <div class="pc-shell">
          <div class="pc-mode-bar">
            <div class="pc-mode-tabs" role="tablist" aria-label="剧本加工厂视图">
              <button type="button" class="pc-mode-btn" id="sf-tab-queue" data-sf-tab="queue" role="tab" aria-selected="true">剧本流水线</button>
              <button type="button" class="pc-mode-btn" id="sf-tab-editor" data-sf-tab="editor" role="tab" aria-selected="false">6板块 Excel 剧本工作台</button>
            </div>
            <div class="pc-top-controls" id="sf-top-controls"></div>
          </div>
          <div id="sf-cluster-strip-host" class="pc-cluster-strip-host"></div>
          <div id="sf-queue-pane"></div>
          <div id="sf-editor-pane" hidden></div>
        </div>
      `;
      scriptFactoryRoot.querySelector('#sf-tab-queue').onclick = () => {
        sfActiveTab = 'queue';
        renderScriptFactory();
      };
      scriptFactoryRoot.querySelector('#sf-tab-editor').onclick = () => {
        sfActiveTab = 'editor';
        renderScriptFactory();
      };
    }
    return {
      queueTabBtn: scriptFactoryRoot.querySelector('#sf-tab-queue'),
      editorTabBtn: scriptFactoryRoot.querySelector('#sf-tab-editor'),
      topControls: scriptFactoryRoot.querySelector('#sf-top-controls'),
      queuePane: scriptFactoryRoot.querySelector('#sf-queue-pane'),
      editorPane: scriptFactoryRoot.querySelector('#sf-editor-pane')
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
      }, { targetFactory: 'backlog', autoStart: false });
      if (!res.duplicate) added += 1;
    }
    toast(added ? `已导入 ${added} 条到待加工库` : '作品资料中的素材均已在队列中');
  }

  async function startProjectFromBacklog(proj) {
    return await sendProjectToScriptFactory(proj);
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

  async function promoteBacklogToTopWindow(pid) {
    const { backlog } = U.partitionFactories(projects);
    const limit = U.BACKLOG_SCHEDULE_LIMIT || 20;
    const fromIdx = backlog.findIndex(p => p.id === pid);
    if (fromIdx < 0) return;
    if (fromIdx < limit) {
      toast(`该素材已在 Top ${limit} 排期窗口（#${String(fromIdx + 1).padStart(2, '0')}）`);
      return;
    }
    const ordered = [...backlog];
    const [moved] = ordered.splice(fromIdx, 1);
    const targetIdx = Math.min(limit - 1, ordered.length);
    ordered.splice(targetIdx, 0, moved);
    ordered.forEach((item, idx) => { item.queueOrder = (idx + 1) * 10; });
    renderBacklog();
    await Promise.all(ordered.map(item => saveProject(item)));
    toast(`已将「${U.parseBacklogTitle(moved.title).cleanTitle}」升入本期排期 #${String(targetIdx + 1).padStart(2, '0')}/${limit}`);
  }

  async function fillScriptConcurrencyFromBacklog() {
    const sfCap = U.summarizeScriptFactoryConcurrency
      ? U.summarizeScriptFactoryConcurrency(projects, scriptMaxConcurrency)
      : { activeCount: 0, maxConcurrency: scriptMaxConcurrency, availableSlots: scriptMaxConcurrency };
    const schedCap = U.computeScheduleWindowCapacity
      ? U.computeScheduleWindowCapacity(projects, U.BACKLOG_SCHEDULE_LIMIT || 20)
      : { remainingScheduleSlots: 20 };
    const slots = Math.min(sfCap.availableSlots, Math.max(0, schedCap.remainingScheduleSlots));
    if (slots <= 0) {
      toast(sfCap.availableSlots <= 0
        ? `剧本加工厂并发已满 ${sfCap.activeCount}/${sfCap.maxConcurrency}（上限 5 条）`
        : '本期 20 条排期窗口已满，待现有任务完成后自动递进');
      return;
    }
    const sched = U.partitionBacklogSchedule
      ? U.partitionBacklogSchedule(projects, U.BACKLOG_SCHEDULE_LIMIT || 20)
      : { activeWindow: U.partitionFactories(projects).backlog.slice(0, 20) };
    const candidates = (sched.activeWindow || []).filter(p => {
      if (U.deriveQueueStatus(p) !== 'queued') return false;
      const brief = U.normalizeSelectionBrief ? U.normalizeSelectionBrief(p?.selectionBrief, p) : { tier: '' };
      return brief.tier === 'S' || brief.tier === 'A';
    }).slice(0, slots);
    if (!candidates.length) {
      toast('待加工库 Top 20 中暂无已立项的 S/A 级素材，请先通过「🎯 选片立项」评定后再补位');
      return;
    }
    openReconstructConfirmDialog(candidates, { mode: 'bulk', destination: 'script' });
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

  function makeRingNodeHtml(project, s, sIdx, curIdx, isCompleted, isWaiting, inspectedKey, attrName = 'data-pc-ring-step') {
    const state = isCompleted || sIdx < curIdx
      ? 'done'
      : sIdx === curIdx
        ? (isWaiting ? 'waiting' : 'current')
        : 'pending';
    const res = U.resolveStepResource(project, s.key);
    const isCurrent = state === 'current' || state === 'waiting';
    const isInspected = inspectedKey === s.key;
    const numText = state === 'done' ? '✓' : String(sIdx + 1).padStart(2, '0');
    return `
      <button
        type="button"
        class="pc-ring-node ${isInspected ? 'is-inspected' : ''}"
        ${attrName}="${esc(project.id)}:${esc(s.key)}"
        data-state="${state}"
        data-phase="${esc(s.phase || '')}"
        data-inspected="${isInspected ? 'true' : 'false'}"
        title="${esc(s.label)} · ${esc(res.model)} · ${esc(res.api)}"
      >
        <span class="pc-ring-node-head">
          <span class="pc-ring-num">${numText}</span>
          <span class="pc-ring-name">${esc(s.shortName)}</span>
          ${isCurrent ? `<span class="pc-ring-badge">${isWaiting ? '待定' : '进行'}</span>` : ''}
        </span>
        <span class="pc-ring-model">${esc(res.model)}</span>
      </button>
    `;
  }

  function makeConnectorHtml(fromIdx, curIdx, isCompleted, isProcessing, dirArrow) {
    const edgeState = isCompleted || fromIdx < curIdx - 1
      ? 'done'
      : (fromIdx === curIdx - 1 && isProcessing) || (fromIdx === curIdx && isProcessing)
        ? 'flowing'
        : fromIdx < curIdx
          ? 'done'
          : 'pending';
    return `<span class="pc-ring-conn" data-edge-state="${edgeState}" aria-hidden="true">${dirArrow}</span>`;
  }

  function renderScriptFlowDiagram(project) {
    const tt = U.deriveTaskType ? U.deriveTaskType(project) : 'video';
    const qs = U.deriveQueueStatus(project);
    const curStep = U.deriveStep(project);
    const curIdx = U.stepIndexOf(curStep, tt);
    const phase = U.deriveWorkflowPhase ? U.deriveWorkflowPhase(project) : 'stage1';
    const isWaiting = qs === 'waiting_review' || phase === 'handoff_ready';
    const isProcessing = qs === 'processing';
    const isHandoffPassed = phase === 'handoff_ready' || Boolean(project.gates?.scriptApproved);
    const inspectedKey = activeStepTabByProject.get(project.id) || (curIdx <= 2 ? curStep : (tt === 'graphic' ? 'copy' : 'script'));
    const stepsList = (U.getStepsForProject ? U.getStepsForProject(project) : U.STEPS).slice(0, 3);
    const inspectedMeta = U.stepMeta(inspectedKey, tt);
    const sliceRule = U.computeSliceRule ? U.computeSliceRule(project?.sliceSpec?.totalDurationSec || 30) : { sliceSec: 5, label: '5秒/镜' };
    const shotCount = Array.isArray(project.scriptTable) ? project.scriptTable.length : 0;

    return `
      <div class="pc-flow pc-ring-stadium sf-stage1-flow" data-step="${esc(curStep)}" data-phase="${esc(phase)}" aria-label="${tt === 'graphic' ? '文案拆解 3 步流水线' : '剧本加工厂 3 步定稿流水线'}">
        <div class="pc-ring-row pc-ring-top">
          ${stepsList.map((s, idx) => {
            const nodeHtml = makeRingNodeHtml(project, s, idx, curIdx, isHandoffPassed, isWaiting, inspectedKey, 'data-sf-ring-step');
            if (idx === stepsList.length - 1) {
              return nodeHtml + `<span class="pc-ring-handoff-gate" data-approved="${isHandoffPassed ? 'true' : 'false'}" title="剧本定稿后点击「放入视频加工厂」交接出片">${tt === 'graphic' ? '文案定稿｜送出图' : '剧本定稿｜送视频加工厂'}</span>`;
            }
            return nodeHtml + makeConnectorHtml(idx, curIdx, isHandoffPassed, isProcessing, '→');
          }).join('')}
        </div>
        <div class="pc-ring-center-pane">
          <div class="pc-ring-center-head">
            <div class="pc-ring-center-title">
              <span class="pc-ring-mandatory-tag">${tt === 'graphic' ? '文案 3 步 · 0硬广/3版裂变' : `剧本 3 步 · ${shotCount}镜/${sliceRule.sliceSec}s切片`}</span>
              <span class="pc-ring-phase-pill" data-phase="${esc(phase)}">${esc(U.PHASE_LABELS?.[phase] || '剧本编导中')}</span>
              <strong>${esc(inspectedMeta.label)}</strong>
            </div>
            <button type="button" class="pc-btn pc-ring-expand-btn" data-sf-toggle-wf="${esc(project.id)}">${expandedScriptIds.has(project.id) ? '收起剧本明细' : '展开剧本明细'}</button>
          </div>
          ${renderScriptStage1Drawer(project, inspectedKey)}
        </div>
      </div>
    `;
  }

  function renderFlowDiagram(project) {
    const tt = U.deriveTaskType ? U.deriveTaskType(project) : 'video';
    const qs = U.deriveQueueStatus(project);
    const curStep = U.deriveStep(project);
    const curIdx = U.stepIndexOf(curStep, tt);
    const phase = U.deriveWorkflowPhase ? U.deriveWorkflowPhase(project) : 'stage2';
    const isCompleted = qs === 'completed';
    const isProcessing = qs === 'processing';
    const isWaiting = qs === 'waiting_review';
    const stepsList = U.getStepsForProject ? U.getStepsForProject(project) : U.STEPS;
    const stage2Steps = stepsList.slice(3);
    const defaultS2Key = stage2Steps.some(s => s.key === curStep) ? curStep : stage2Steps[0]?.key || 'image';
    const rawInspected = activeStepTabByProject.get(project.id);
    const inspectedKey = (rawInspected && stage2Steps.some(s => s.key === rawInspected)) ? rawInspected : defaultS2Key;
    const inspectedMeta = U.stepMeta(inspectedKey, tt);
    const sliceRule = U.computeSliceRule ? U.computeSliceRule(project?.sliceSpec?.totalDurationSec || 30) : { sliceSec: 5 };
    const shotCount = Array.isArray(project.scriptTable) ? project.scriptTable.length : 0;

    if (tt === 'graphic') {
      return `
        <div class="pc-flow pc-ring-stadium pc-graphic-stadium" data-step="${esc(curStep)}" data-phase="${esc(phase)}" aria-label="小红书图文出图与六列表交付">
          <div class="pc-ring-row pc-ring-top">
            ${stage2Steps.map((s, idx) => {
              const absIdx = idx + 3;
              return makeRingNodeHtml(project, s, absIdx, curIdx, isCompleted, isWaiting, inspectedKey)
                + (idx < stage2Steps.length - 1 ? makeConnectorHtml(absIdx, curIdx, isCompleted, isProcessing, '→') : '');
            }).join('')}
          </div>
          <div class="pc-ring-center-pane">
            <div class="pc-ring-center-head">
              <div class="pc-ring-center-title">
                <span class="pc-ring-mandatory-tag">出图与交付 3 步 · 3:4/六列表</span>
                <span class="pc-ring-phase-pill" data-phase="${esc(phase)}">✓ 文案已定稿</span>
                <strong>${esc(inspectedMeta.label)}</strong>
                <span class="pc-ring-progress-text">${U.stepProgressPercent(curStep, 'graphic')}%</span>
              </div>
              <button type="button" class="pc-btn pc-ring-expand-btn" data-pc-toggle-wf="${esc(project.id)}">${expandedCenterIds.has(project.id) ? '收起明细' : '展开明细'}</button>
            </div>
            ${renderWorkflowDetailDrawer(project)}
          </div>
        </div>
      `;
    }

    const topSteps = stage2Steps.slice(0, 4); // 04 image, 05 video, 06 voice, 07 bgm
    const bottomSteps = stage2Steps.slice(4, 7); // 08 post, 09 qa, 10 done
    const rightTurnState = isCompleted || 6 < curIdx - 1
      ? 'done'
      : (6 === curIdx && isProcessing) || (6 === curIdx - 1 && isProcessing)
        ? 'flowing'
        : 6 < curIdx
          ? 'done'
          : 'pending';

    return `
      <div class="pc-flow pc-ring-stadium" data-step="${esc(curStep)}" data-phase="${esc(phase)}" aria-label="视频生产 7 步长方形圆环闭环">
        <div class="pc-ring-row pc-ring-top">
          ${topSteps.map((s, idx) => {
            const absIdx = idx + 3;
            return makeRingNodeHtml(project, s, absIdx, curIdx, isCompleted, isWaiting, inspectedKey)
              + (idx < topSteps.length - 1 ? makeConnectorHtml(absIdx, curIdx, isCompleted, isProcessing, '→') : '');
          }).join('')}
        </div>

        <div class="pc-ring-middle">
          <div class="pc-ring-rail-left" title="盲审未达 88 分自动左侧闭环打回 04 锁图重修">
            <button type="button" class="pc-ring-loop-pill" data-pc-bounce-qa="${esc(project.id)}" title="盲审<88分打回 04 锁图重修">↻ 盲审&lt;88打回</button>
          </div>

          <div class="pc-ring-center-pane">
            <div class="pc-ring-center-head">
              <div class="pc-ring-center-title">
                <span class="pc-ring-mandatory-tag">视频生产 7 步闭环</span>
                <span class="pc-ring-phase-pill" data-phase="stage2">✓ 剧本已定稿 (${shotCount}镜·${sliceRule.sliceSec}s)</span>
                <strong>${esc(inspectedMeta.label)}</strong>
                <span class="pc-ring-progress-text">${U.stepProgressPercent(curStep)}%</span>
              </div>
              <div style="display:flex;gap:6px;align-items:center;">
                <button type="button" class="pc-btn" data-pc-goto-script="${esc(project.id)}">查看剧本 ↗</button>
                <button type="button" class="pc-btn pc-ring-expand-btn" data-pc-toggle-wf="${esc(project.id)}">${expandedCenterIds.has(project.id) ? '收起明细' : '展开明细'}</button>
              </div>
            </div>
            ${renderWorkflowDetailDrawer(project)}
          </div>

          <div class="pc-ring-rail-right" data-edge-state="${rightTurnState}" aria-hidden="true">
            <span class="pc-ring-turn-arrow">↓</span>
            <span class="pc-ring-turn-lbl">终混质检</span>
          </div>
        </div>

        <div class="pc-ring-row pc-ring-bottom" aria-label="后段闭环 08→10">
          ${bottomSteps.map((s, bIdx) => {
            const absIdx = bIdx + 7;
            return makeRingNodeHtml(project, s, absIdx, curIdx, isCompleted, isWaiting, inspectedKey)
              + (bIdx < bottomSteps.length - 1 ? makeConnectorHtml(absIdx, curIdx, isCompleted, isProcessing, '←') : '');
          }).join('')}
        </div>
      </div>
    `;
  }

  function syncSystemMounts() {
    document.querySelectorAll('.pc-sidebar-mem, .pc-tool-mem-bar').forEach(el => el.remove());
    syncConvProgressMount();
  }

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
  let runnerPopOpen = false;
  let creditsPanelOpen = false;
  let creditsEditMode = 'deduct';
  let creditsSaving = false;
  let creditsSelectedProjectId = '';
  let convTimer = null;

  function estimateProjectCredits(project = {}) {
    const snap = U.resolveGoogleCreditsSnapshot(convState.credits || {});
    if (typeof U.resolveProjectCreditInfo === 'function') {
      return U.resolveProjectCreditInfo(project, snap);
    }
    const modelStr = String(project.activeModel || project.groupName || project.title || '');
    const isRemotion = /remotion|代码动效|60fps/i.test(modelStr) && !/veo|flow/i.test(modelStr);
    const clipCount = Array.isArray(project.nodes) ? project.nodes.filter(n => n?.kind === 'clip' || n?.type === 'video').length : 0;
    const est = U.estimateVideoCredits({
      route: isRemotion ? 'remotion_code' : 'flow_fast',
      shotCount: clipCount > 0 ? clipCount : 4,
      remainingFlowCredits: snap.remaining
    });
    return {
      mode: 'estimated',
      credits: est.flowCredits,
      label: `预估 ${est.flowCredits} 分`,
      shortBadge: est.flowCredits === 0 ? '预估 0 分（代码动效）' : `预估 ${est.flowCredits} 分`,
      detail: est.summaryText
    };
  }

  function formatShortTime(iso) {
    if (!iso) return '未同步';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(11, 16) || String(iso);
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function renderHeaderRunnersInner() {
    const runners = runnerCloudState.runners || [];
    const slotNodes = buildThreeSlotClusterCards(runners);
    const threeSlots = slotNodes.filter(r => r._slot >= 1 && r._slot <= 3);
    const chipsHtml = threeSlots.map(r => {
      const activeIds = Array.isArray(r.activeIds) ? r.activeIds : [];
      const activeCnt = Math.max(Number(r.activeCount || 0), activeIds.length);
      const maxConc = Math.max(1, Number(r.maxConcurrency || 2));
      const stateCls = !r._registered ? 'is-pending' : (r.online ? (r.paused ? 'is-paused' : 'is-online') : (r.paused ? 'is-paused' : 'is-offline'));
      const shortState = !r._registered
        ? '待接入'
        : (!r.online
          ? '离线'
          : (r.paused
            ? '暂停'
            : (activeCnt > 0 ? `运行 ${activeCnt}/${maxConc}` : '空闲')));
      const slotLabel = `${r._slot}号`;
      const fullName = r.displayName || getRunnerDisplayName(r.runnerId);
      const tip = `${fullName} · ${shortState}${r.online && Number.isFinite(r.ageSec) ? `（${r.ageSec}s前心跳）` : ''}${r.lastLog ? ` · ${r.lastLog}` : ''}`;
      return `
        <button type="button" class="pc-hdr-runner-chip ${stateCls} ${runnerPopOpen ? 'is-open' : ''}" data-pc-runner-pop-toggle="1" title="${esc(tip)}">
          <span class="pc-node-dot ${stateCls}" aria-hidden="true"></span>
          <span class="pc-hdr-runner-no">${esc(slotLabel)}</span>
          <span class="pc-hdr-runner-st">${esc(shortState)}</span>
        </button>
      `;
    }).join('');

    const popRowsHtml = slotNodes.map(r => {
      const activeIds = Array.isArray(r.activeIds) ? r.activeIds : [];
      const activeCnt = Math.max(Number(r.activeCount || 0), activeIds.length);
      const maxConc = Math.max(1, Number(r.maxConcurrency || 2));
      const stateCls = !r._registered ? 'is-pending' : (r.online ? (r.paused ? 'is-paused' : 'is-online') : (r.paused ? 'is-paused' : 'is-offline'));
      const stateText = !r._registered
        ? '待接入'
        : (r.online
          ? (r.paused ? '暂停接单' : `接单中 · ${r.ageSec}s 前`)
          : (r.paused ? '离线 · 已暂停' : '离线'));
      const fullName = r.displayName || getRunnerDisplayName(r.runnerId);
      return `
        <div class="pc-hdr-runner-row ${stateCls}">
          <div class="pc-hdr-runner-row-top">
            <div class="pc-hdr-runner-row-name">
              <span class="pc-node-dot ${stateCls}" aria-hidden="true"></span>
              <strong>${esc(fullName)}</strong>
            </div>
            <div class="pc-hdr-runner-row-ops">
              <span class="pc-node-state ${stateCls}">${esc(stateText)}</span>
              <span class="pc-hdr-slot-badge">${activeCnt}/${maxConc}</span>
              ${r._slot === 3 && (!r._registered || !r.online) ? `<button type="button" class="pc-btn primary" data-pc-hdr-copy-slot3-ai="1">📋 复制给 AI</button>` : ''}
              ${r._registered ? `<button type="button" class="pc-btn" data-pc-hdr-runner-pause="${esc(r.runnerId)}">${r.paused ? '▶ 恢复' : '⏸ 暂停'}</button>` : ''}
            </div>
          </div>
          ${r.lastLog ? `<div class="pc-hdr-runner-row-log" title="${esc(r.lastLog)}">${esc(r.lastLog)}</div>` : ''}
        </div>
      `;
    }).join('');

    return `
      <div class="pc-header-runners-bar" id="pc-header-runners-bar" aria-label="1/2/3号机实时状态">${chipsHtml}</div>
      <div class="pc-cost-panel pc-runner-pop-panel" ${runnerPopOpen ? '' : 'hidden'}>
        <div class="pc-conv-panel-head">
          <div class="pc-conv-panel-title">
            <strong>1/2/3 号机集群实时状态</strong>
            <span class="pc-conv-pill">${runnerCloudState.loaded ? `${runnerCloudState.onlineCount || 0}/3 在线` : '检测中…'}</span>
          </div>
          <div class="pc-conv-panel-actions">
            <button type="button" class="pc-btn primary" data-pc-hdr-open-connect="1">⚡ 接入 3 号机</button>
            <button type="button" class="pc-btn" data-pc-hdr-runner-refresh="1">刷新心跳</button>
            <button type="button" class="pc-btn" data-pc-runner-pop-close="1">关闭</button>
          </div>
        </div>
        <div class="pc-hdr-runner-list">${popRowsHtml}</div>
      </div>
    `;
  }

  function renderCreditsOrbInner() {
    const cr = convState.credits || {};
    const snap = U.resolveGoogleCreditsSnapshot(cr);
    const actRows = snap.activity.length
      ? snap.activity.slice(0, 12).map(a => {
        const srcLabel = a.videoTitle ? `🎬 ${a.videoTitle}` : (a.source || 'Google Flow');
        return `
          <tr>
            <td>${esc(a.time || '—')}</td>
            <td>${esc(srcLabel)}</td>
            <td class="pc-credits-val is-live"><strong>${esc(a.delta || '0')}</strong></td>
            <td>${esc(a.detail || '生成扣分')}</td>
          </tr>
        `;
      }).join('')
      : `<tr><td colspan="4" class="pc-conv-empty">暂无近期 Google One 扣分流水</td></tr>`;

    // 聚合单视频积分消耗明细（优先云端流水聚合 + 已确认实耗项目 + 已完成视频实耗）
    const perVideoMap = new Map();
    for (const pv of snap.perVideoCredits || []) {
      const k = pv.projectId ? `p:${pv.projectId}` : (pv.videoId ? `v:${pv.videoId}` : `t:${pv.videoTitle}`);
      perVideoMap.set(k, {
        projectId: pv.projectId || '',
        videoId: pv.videoId || '',
        title: pv.videoTitle || pv.projectId || pv.videoId || '未命名视频',
        credits: Math.max(0, Number(pv.credits || 0)),
        mode: 'actual',
        note: pv.detail || (pv.lastTime ? `记账于 ${pv.lastTime}` : 'Google One 实耗')
      });
    }
    for (const p of projects) {
      const pc = estimateProjectCredits(p);
      if (pc.mode === 'actual') {
        const k = `p:${p.id}`;
        const prev = perVideoMap.get(k);
        if (!prev || pc.credits > prev.credits) {
          perVideoMap.set(k, {
            projectId: p.id,
            videoId: p.linkedVideoId || '',
            title: p.title || p.id,
            credits: pc.credits,
            mode: 'actual',
            note: pc.detail
          });
        }
      }
    }
    for (const v of videos) {
      if (v.actualCredits !== null && v.actualCredits !== undefined) {
        const linkedProj = projects.find(p => p.linkedVideoId === v.id);
        const k = linkedProj ? `p:${linkedProj.id}` : `v:${v.id}`;
        if (!perVideoMap.has(k)) {
          perVideoMap.set(k, {
            projectId: linkedProj?.id || '',
            videoId: v.id,
            title: v.title || v.id,
            credits: Math.max(0, Number(v.actualCredits || 0)),
            mode: 'actual',
            note: v.estimatedCreditsNote || `Google One 实耗 ${v.actualCredits} 积分`
          });
        }
      }
    }
    const perVideoActualList = [...perVideoMap.values()].slice(0, 12);
    const fallbackProjectRows = !perVideoActualList.length
      ? projects.slice(0, 8).map(p => {
          const pc = estimateProjectCredits(p);
          return {
            projectId: p.id,
            videoId: p.linkedVideoId || '',
            title: p.title || p.id,
            credits: pc.credits,
            mode: pc.mode,
            note: pc.detail
          };
        })
      : [];
    const perVideoDisplayList = perVideoActualList.length ? perVideoActualList : fallbackProjectRows;
    const perVideoHtml = perVideoDisplayList.length
      ? perVideoDisplayList.map(item => `
        <div class="pc-pervideo-row">
          <div class="pc-pervideo-main">
            <strong title="${esc(item.title)}">${esc(item.title)}</strong>
            <small>${esc(item.note)}</small>
          </div>
          <div class="pc-pervideo-right">
            <span class="pc-pervideo-badge ${item.mode === 'actual' ? 'is-actual' : 'is-est'}">${item.mode === 'actual' ? `实耗 ${item.credits} 分` : `预估 ${item.credits} 分`}</span>
            ${item.projectId ? `<button type="button" class="pc-btn" data-pc-pick-credit-proj="${esc(item.projectId)}">记实耗</button>` : ''}
          </div>
        </div>
      `).join('')
      : '<div class="pc-conv-empty">暂无单视频消耗记录，可在下方选择任务直接记账</div>';

    const projectOptionsHtml = projects.slice(0, 60).map(p => {
      const parsed = U.parseBacklogTitle ? U.parseBacklogTitle(p.title) : { cleanTitle: p.title };
      const pc = estimateProjectCredits(p);
      const selected = creditsSelectedProjectId === p.id ? 'selected' : '';
      return `<option value="${esc(p.id)}" ${selected}>${esc((parsed.cleanTitle || p.title || p.id).slice(0, 32))}（${esc(pc.label)}）</option>`;
    }).join('');

    const kSuffix = snap.monthlyQuota >= 1000 ? `${Math.round(snap.monthlyQuota / 1000)}k` : String(snap.monthlyQuota);
    const tipText = `Google One 账号 ${snap.account}｜本月已消耗 ${snap.used.toLocaleString('en-US')} 分 · 剩余 ${snap.quotaText}（${snap.freshnessLabel}）${snap.refreshDate ? `｜重置: ${snap.refreshDate}` : ''}`;
    const burnPill = snap.flowBurnToday > 0
      ? `今日 -${snap.flowBurnToday}`
      : (snap.geminiCallsToday > 0 ? `Gemini ${snap.geminiCallsToday}次` : '今日 0');

    return `
      <button type="button" class="pc-credits-orb ${creditsPanelOpen ? 'is-open' : ''}" id="pc-credits-orb" data-pc-credits-toggle="1" title="${esc(tipText)}">
        <span class="pc-credits-dot ${snap.isStale ? 'is-stale' : 'is-live'}" aria-hidden="true"></span>
        <span class="pc-credits-orb-lbl">Google One</span>
        <strong class="pc-credits-orb-val">已耗 ${snap.used.toLocaleString('en-US')}<small> · 余 ${esc(snap.compactText)}/${esc(kSuffix)}</small></strong>
        <span class="pc-credits-orb-delta ${snap.flowBurnToday > 0 ? 'is-burning' : ''}">${esc(burnPill)}</span>
      </button>
      <div class="pc-cost-panel pc-credits-panel" ${creditsPanelOpen ? '' : 'hidden'}>
        <div class="pc-conv-panel-head">
          <div class="pc-conv-panel-title">
            <strong>Google One 积分消耗监控</strong>
            <span class="pc-conv-pill">${esc(snap.account)} · ${esc(snap.freshnessLabel)}</span>
          </div>
          <div class="pc-conv-panel-actions">
            <a class="pc-btn" href="${esc(snap.activityUrl)}" target="_blank" rel="noopener noreferrer">Google One 流水 ↗</a>
            <button type="button" class="pc-btn" data-pc-conv-refresh="1">同步刷新</button>
            <button type="button" class="pc-btn" data-pc-credits-close="1">关闭</button>
          </div>
        </div>
        <div class="pc-credits-meter-wrap">
          <div class="pc-credits-meter-head">
            <span>本月已消耗 <strong>${snap.used.toLocaleString('en-US')}</strong> 分 (${snap.usedPercent}%)</span>
            <span>剩余 ${esc(snap.quotaText)} 分</span>
          </div>
          <div class="pc-credits-meter-track">
            <div class="pc-credits-meter-fill is-used" style="width:${Math.max(2, Math.min(100, snap.usedPercent))}%"></div>
          </div>
        </div>
        <div class="pc-cost-kpi-row is-three">
          <div class="pc-cost-kpi">
            <span>本月已消耗</span>
            <strong class="is-burn">${snap.used.toLocaleString('en-US')} 分</strong>
            <small class="pc-cost-sub">月度额度 ${snap.monthlyQuota.toLocaleString('en-US')} · 已用 ${snap.usedPercent}%</small>
          </div>
          <div class="pc-cost-kpi">
            <span>今日实耗</span>
            <strong class="${snap.flowBurnToday > 0 ? 'is-burn' : ''}">${snap.flowBurnToday > 0 ? `-${snap.flowBurnToday} 分` : '0 分'}</strong>
            <small class="pc-cost-sub">${snap.geminiCallsToday > 0 ? `Gemini ${snap.geminiCallsToday} 次` : '当日实扣统计'}</small>
          </div>
          <div class="pc-cost-kpi">
            <span>当前剩余</span>
            <strong>${esc(snap.compactText)} 分</strong>
            <small class="pc-cost-sub">${snap.refreshDate ? `重置 ${esc(snap.refreshDate)}` : 'Google AI Ultra'}</small>
          </div>
        </div>
        <div class="pc-pervideo-credits-box">
          <div class="pc-pervideo-head">
            <strong>单条视频积分消耗</strong>
            <span>${perVideoActualList.length ? `已确认 ${perVideoActualList.length} 条` : '待确认实耗（按单条估算）'}</span>
          </div>
          <div class="pc-pervideo-list">${perVideoHtml}</div>
        </div>
        <div class="pc-credits-quickform">
          <div class="pc-credits-qf-tabs">
            <button type="button" class="pc-btn ${creditsEditMode === 'deduct' ? 'primary' : ''}" data-pc-credits-mode="deduct">记单视频消耗</button>
            <button type="button" class="pc-btn ${creditsEditMode === 'calibrate' ? 'primary' : ''}" data-pc-credits-mode="calibrate">⚡ 校准官方余量</button>
          </div>
          ${creditsEditMode === 'deduct' ? `
            <div class="pc-credits-qf-row">
              <select id="pc-cr-project" aria-label="关联视频任务">
                <option value="">通用消耗（不关联单视频）</option>
                ${projectOptionsHtml}
              </select>
            </div>
          ` : ''}
          <div class="pc-credits-qf-row">
            ${creditsEditMode === 'deduct' ? `
              <select id="pc-cr-source" aria-label="消耗来源">
                <option value="Google Flow credits">Google Flow (-分)</option>
                <option value="Gemini Ultra">Gemini Ultra (记次)</option>
              </select>
              <input type="number" id="pc-cr-amount" value="10" min="1" max="25000" step="1" placeholder="分/次">
            ` : `
              <input type="number" id="pc-cr-remaining" value="${snap.remaining}" min="0" max="100000" step="1" placeholder="最新剩余 Google One 积分">
            `}
            <input type="text" id="pc-cr-detail" placeholder="${creditsEditMode === 'deduct' ? '说明（如：Flow 2镜实耗）' : '校准备注（如：one.google.com 实测）'}">
            <button type="button" class="pc-btn primary" data-pc-credits-submit="1" ${creditsSaving ? 'disabled' : ''}>${creditsSaving ? '保存中…' : '实时写入'}</button>
          </div>
        </div>
        <div class="pc-conv-table-wrap">
          <table class="pc-conv-table">
            <thead>
              <tr><th>时间</th><th>关联视频 / 来源</th><th>消耗</th><th>说明</th></tr>
            </thead>
            <tbody>${actRows}</tbody>
          </table>
        </div>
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
      header.append(rightBox);
    }
    rightBox.querySelector('.pc-conv-widget')?.remove();
    rightBox.querySelector('.pc-cost-widget')?.remove();

    let runnersWrap = rightBox.querySelector('.pc-runners-widget');
    if (!runnersWrap) {
      runnersWrap = document.createElement('div');
      runnersWrap.className = 'pc-runners-widget';
      runnersWrap.id = 'pc-header-runners-widget';
      rightBox.prepend(runnersWrap);
    }
    runnersWrap.innerHTML = renderHeaderRunnersInner();
    runnersWrap.querySelectorAll('[data-pc-runner-pop-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        runnerPopOpen = !runnerPopOpen;
        if (runnerPopOpen) creditsPanelOpen = false;
        syncConvProgressMount();
      });
    });
    runnersWrap.querySelector('[data-pc-runner-pop-close]')?.addEventListener('click', () => {
      runnerPopOpen = false;
      syncConvProgressMount();
    });
    runnersWrap.querySelector('[data-pc-hdr-runner-refresh]')?.addEventListener('click', () => void pollRunnerCloudStatus(true));
    runnersWrap.querySelector('[data-pc-hdr-open-connect]')?.addEventListener('click', () => {
      runnerPopOpen = false;
      syncConvProgressMount();
      openConnectMacDialog();
    });
    runnersWrap.querySelectorAll('[data-pc-hdr-copy-slot3-ai]').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(MAC_RUNNER_SLOT3_AI_PROMPT);
          toast('已复制 3 号机 AI 一键接入指令，直接粘贴给 3 号机 Antigravity');
        } catch {
          openConnectMacDialog();
        }
      });
    });
    runnersWrap.querySelectorAll('[data-pc-hdr-runner-pause]').forEach(btn => {
      btn.addEventListener('click', () => {
        const rid = btn.dataset.pcHdrRunnerPause;
        const r = (runnerCloudState.runners || []).find(x => x.runnerId === rid);
        if (!r) return;
        void updateRunnerConfig(rid, { paused: !r.paused });
      });
    });

    let creditsWrap = rightBox.querySelector('.pc-credits-widget');
    if (!creditsWrap) {
      creditsWrap = document.createElement('div');
      creditsWrap.className = 'pc-credits-widget';
      creditsWrap.id = 'pc-credits-progress-widget';
      runnersWrap.after(creditsWrap);
    }
    creditsWrap.innerHTML = renderCreditsOrbInner();
    creditsWrap.querySelector('[data-pc-credits-toggle]')?.addEventListener('click', () => {
      creditsPanelOpen = !creditsPanelOpen;
      if (creditsPanelOpen) {
        runnerPopOpen = false;
        if (!loaded && !loading) void loadProjects(true);
      }
      syncConvProgressMount();
    });
    creditsWrap.querySelector('[data-pc-credits-close]')?.addEventListener('click', () => {
      creditsPanelOpen = false;
      syncConvProgressMount();
    });
    creditsWrap.querySelector('[data-pc-conv-refresh]')?.addEventListener('click', () => void pollConvProgress(true));
    creditsWrap.querySelectorAll('[data-pc-credits-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        creditsEditMode = btn.dataset.pcCreditsMode === 'calibrate' ? 'calibrate' : 'deduct';
        syncConvProgressMount();
      });
    });
    creditsWrap.querySelectorAll('[data-pc-pick-credit-proj]').forEach(btn => {
      btn.addEventListener('click', () => {
        creditsSelectedProjectId = btn.dataset.pcPickCreditProj || '';
        creditsEditMode = 'deduct';
        syncConvProgressMount();
        creditsWrap.querySelector('#pc-cr-amount')?.focus();
      });
    });
    creditsWrap.querySelector('#pc-cr-project')?.addEventListener('change', e => {
      creditsSelectedProjectId = e.target.value || '';
    });
    creditsWrap.querySelector('[data-pc-credits-submit]')?.addEventListener('click', async () => {
      if (creditsSaving) return;
      const detail = creditsWrap.querySelector('#pc-cr-detail')?.value?.trim() || '';
      const selectedProjId = creditsWrap.querySelector('#pc-cr-project')?.value?.trim() || '';
      const selectedProj = selectedProjId ? projects.find(p => p.id === selectedProjId) : null;
      const payload = creditsEditMode === 'calibrate'
        ? { mode: 'calibrate', remaining: Number(creditsWrap.querySelector('#pc-cr-remaining')?.value), detail }
        : (() => {
            const source = creditsWrap.querySelector('#pc-cr-source')?.value || 'Google Flow credits';
            const amt = Math.max(1, Math.round(Number(creditsWrap.querySelector('#pc-cr-amount')?.value || 10)));
            const baseObj = /gemini/i.test(source)
              ? { mode: 'deduct', source, delta: 0, geminiCalls: amt, detail }
              : { mode: 'deduct', source, delta: -amt, detail };
            if (selectedProjId) {
              baseObj.projectId = selectedProjId;
              baseObj.videoTitle = selectedProj?.title || selectedProjId;
              if (selectedProj?.linkedVideoId) baseObj.videoId = selectedProj.linkedVideoId;
            }
            return baseObj;
          })();
      creditsSaving = true;
      syncConvProgressMount();
      try {
        const res = await fetch('/api/credits/live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || `HTTP ${res.status}`);
        convState.credits = data.credits;
        if (selectedProjId) void loadProjects(true);
        toast(creditsEditMode === 'calibrate' ? '已校准最新 Google One 积分余额' : '已实时记账并更新单视频实耗');
      } catch (err) {
        toast(`积分更新失败：${err?.message || '请检查输入'}`, true);
      } finally {
        creditsSaving = false;
        syncConvProgressMount();
      }
    });
  }

  async function pollConvProgress(force = false) {
    if (convState.loading && !force) return;
    convState.loading = true;
    syncConvProgressMount();
    try {
      const [progSettled, liveSettled] = await Promise.allSettled([
        fetch('/api/conversations/progress', { cache: 'no-store' }),
        fetch('/api/credits/live', { cache: 'no-store' })
      ]);
      let data = {};
      if (progSettled.status === 'fulfilled' && progSettled.value.ok) {
        data = await progSettled.value.json();
      } else if (liveSettled.status !== 'fulfilled' || !liveSettled.value.ok) {
        throw new Error('HTTP error');
      }
      let liveData = null;
      if (liveSettled.status === 'fulfilled' && liveSettled.value.ok) {
        liveData = await liveSettled.value.json().catch(() => null);
      }
      const nextCredits = liveData?.credits && typeof liveData.credits === 'object'
        ? liveData.credits
        : (data.credits && typeof data.credits === 'object' ? data.credits : convState.credits);
      convState = {
        loaded: true,
        loading: false,
        updatedAt: data.updatedAt || convState.updatedAt || '',
        summary: data.summary || convState.summary || { total: (data.items || []).length, running: 0, blocked: 0, review: 0, done: 0 },
        items: Array.isArray(data.items) ? data.items : convState.items,
        apiCosts: (liveData?.apiCosts || data.apiCosts) && typeof (liveData?.apiCosts || data.apiCosts) === 'object'
          ? (liveData?.apiCosts || data.apiCosts)
          : convState.apiCosts,
        credits: nextCredits,
        error: ''
      };
    } catch (err) {
      convState.loaded = true;
      convState.loading = false;
      convState.error = '读取云端对话进度失败，请点击刷新重试';
    }
    syncConvProgressMount();
    document.querySelectorAll('.pc-cluster-strip-host').forEach(stripEl => {
      stripEl.innerHTML = renderRunnerStripHtml();
      bindSystemActionButtons(stripEl);
    });
  }

  function ensureConvPolling() {
    if (convTimer) return;
    void pollConvProgress();
    convTimer = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      void pollConvProgress();
    }, 25000);
  }

  function bindSystemActionButtons(scope) {
    scope.querySelectorAll('[data-pc-copy-accel]').forEach(btn => {
      btn.onclick = () => void copyAccelCommand();
    });
    scope.querySelectorAll('[data-pc-open-connect]').forEach(btn => {
      btn.onclick = () => openConnectMacDialog();
    });
    scope.querySelectorAll('[data-pc-open-consensus]').forEach(btn => {
      btn.onclick = () => void openConsensusSkillDialog();
    });
    scope.querySelectorAll('[data-pc-recheck-sys]').forEach(btn => {
      btn.onclick = () => {
        void pollSystemMetrics();
        void pollRunnerCloudStatus(true);
      };
    });
    scope.querySelectorAll('[data-pc-runner-toggle-type]').forEach(btn => {
      btn.onclick = () => {
        const [rid, t] = btn.dataset.pcRunnerToggleType.split('::');
        const r = (runnerCloudState.runners || []).find(x => x.runnerId === rid);
        if (!r) return;
        const cur = new Set(Array.isArray(r.acceptedTypes) && r.acceptedTypes.length ? r.acceptedTypes : ['video', 'graphic']);
        if (cur.has(t)) {
          if (cur.size === 1) {
            toast('至少保留一种可接单类型（视频或图文）');
            return;
          }
          cur.delete(t);
        } else {
          cur.add(t);
        }
        void updateRunnerConfig(rid, { acceptedTypes: [...cur] });
      };
    });
    scope.querySelectorAll('[data-pc-runner-pause]').forEach(btn => {
      btn.onclick = () => {
        const rid = btn.dataset.pcRunnerPause;
        const r = (runnerCloudState.runners || []).find(x => x.runnerId === rid);
        if (!r) return;
        void updateRunnerConfig(rid, { paused: !r.paused });
      };
    });
    scope.querySelectorAll('[data-pc-copy-slot3-ai]').forEach(btn => {
      btn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(MAC_RUNNER_SLOT3_AI_PROMPT);
          toast('已复制 3 号机 AI 一键接入指令，直接粘贴给 3 号机 Antigravity');
        } catch {
          openConnectMacDialog();
        }
      };
    });
    scope.querySelectorAll('[data-pc-copy-slot3]').forEach(btn => {
      btn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(MAC_RUNNER_SLOT3_CMD);
          toast('已复制 3 号机一键接入命令（RUNNER_SLOT=3）');
        } catch {
          openConnectMacDialog();
        }
      };
    });
    scope.querySelectorAll('[data-pc-runner-pause-all]').forEach(btn => {
      btn.onclick = async () => {
        const runners = runnerCloudState.runners || [];
        if (!runners.length) {
          toast('暂无已注册的 Mac 节点');
          return;
        }
        const targetPaused = btn.dataset.pcRunnerPauseAll === '1';
        btn.disabled = true;
        try {
          await Promise.all(runners.map(r => fetch('/api/runner/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ runnerId: r.runnerId, paused: targetPaused })
          })));
          toast(targetPaused ? '已暂停全部已接入电脑接单' : '已恢复全部电脑接单');
          await pollRunnerCloudStatus(true);
        } catch {
          toast('批量切换状态失败，请重试');
        } finally {
          btn.disabled = false;
        }
      };
    });
    scope.querySelectorAll('[data-pc-runner-conc]').forEach(btn => {
      btn.onclick = () => {
        const [rid, deltaStr] = btn.dataset.pcRunnerConc.split('::');
        const r = (runnerCloudState.runners || []).find(x => x.runnerId === rid);
        if (!r) return;
        const next = Math.max(1, Math.min(8, Number(r.maxConcurrency || 3) + Number(deltaStr || 0)));
        void updateRunnerConfig(rid, { maxConcurrency: next });
      };
    });
    scope.querySelectorAll('[data-pc-pin-to-mbp]').forEach(btn => {
      btn.onclick = () => void pinProjectToCompanyMbp(btn.dataset.pcPinToMbp);
    });
    scope.querySelectorAll('[data-pc-pin-all-mbp]').forEach(btn => {
      btn.onclick = () => void pinAllWaitingToCompanyMbp(btn);
    });
    scope.querySelectorAll('[data-pc-toggle-cluster]').forEach(btn => {
      btn.onclick = () => {
        clusterPanelExpanded = !clusterPanelExpanded;
        document.querySelectorAll('.pc-cluster-strip-host').forEach(stripEl => {
          stripEl.innerHTML = renderRunnerStripHtml();
          bindSystemActionButtons(stripEl);
        });
      };
    });
  }

  const COMPANY_MBP_RUNNER_ID = 'macdeMacBook-Pro.local';

  function hasValidMbpLease(p) {
    const expMs = Date.parse(p?.leaseExpiresAt || '');
    return p?.claimedBy === COMPANY_MBP_RUNNER_ID && p?.runnerState === 'claimed' && Number.isFinite(expMs) && expMs > Date.now();
  }

  async function pinProjectToCompanyMbp(projectId) {
    const p = projects.find(x => x.id === projectId);
    if (!p) {
      toast('未找到对应任务', true);
      return;
    }
    try {
      if (p.queueStatus !== 'processing') {
        await persistProject({
          ...p,
          queueStatus: 'processing',
          currentStep: p.currentStep && p.currentStep !== 'queued' ? p.currentStep : 'script',
          needsApproval: false,
          dispatchMode: 'pinned',
          targetRunnerId: COMPANY_MBP_RUNNER_ID,
          lastLog: '[健康体检调度] 已激活并定向派发至 2 号电脑（公司 MBP）'
        });
      }
      const res = await fetch('/api/runner/takeover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: projectId, targetRunnerId: COMPANY_MBP_RUNNER_ID, dispatchMode: 'pinned' })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.message || `HTTP ${res.status}`);
      toast('已定向派发给 2 号电脑（公司 MBP）');
      await Promise.all([loadProjects(true), pollRunnerCloudStatus(true)]);
    } catch (err) {
      toast(`派发失败：${err?.message || '请稍后重试'}`, true);
    }
  }

  async function pinAllWaitingToCompanyMbp(triggerBtn) {
    const candidates = projects.filter(p => p.queueStatus === 'processing' && !hasValidMbpLease(p) && p.targetRunnerId !== COMPANY_MBP_RUNNER_ID);
    if (!candidates.length) {
      toast('当前全部待推进任务已定向派发给 2 号机');
      return;
    }
    if (triggerBtn) triggerBtn.disabled = true;
    try {
      for (const p of candidates) {
        await fetch('/api/runner/takeover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: p.id, targetRunnerId: COMPANY_MBP_RUNNER_ID, dispatchMode: 'pinned' })
        });
      }
      toast(`已将 ${candidates.length} 条待领任务全部派给 2 号电脑（公司 MBP）`);
      await Promise.all([loadProjects(true), pollRunnerCloudStatus(true)]);
    } catch {
      toast('批量派发部分失败，请刷新确认', true);
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  async function pollSystemMetrics() {
    systemState = { online: false, data: null, checkedAt: Date.now() };
    syncSystemMounts();
    ensureRunnerPolling();
  }

  function buildThreeSlotClusterCards(runners = []) {
    const officialSlots = [
      { slot: 1, runnerId: 'linzhihaodeMacBook-Air.local', displayName: '视频分身 1 号 · 家里 Air', roleHint: '飞书单口收发 · home-publish 发布', match: rid => /linzhihaodemacbook-air|mac-home-air|clone-1/i.test(rid) },
      { slot: 2, runnerId: 'macdeMacBook-Pro.local', displayName: '视频分身 2 号 · 公司 MBP', roleHint: '线上统一抢单 · agentapi 自动执行', match: rid => /macdemacbook-pro|mac-office-mbp|clone-2/i.test(rid) },
      { slot: 3, runnerId: 'mac-home-2.local', displayName: '视频分身 3 号 · Ruby 电脑', roleHint: '线上统一抢单 · agentapi 算力扩容', match: rid => /mac-home-2|clone-3/i.test(rid) }
    ];
    const usedIds = new Set();
    const merged = officialSlots.map(slotDef => {
      const matched = runners.find(r => r && r.runnerId && (r.runnerId === slotDef.runnerId || slotDef.match(r.runnerId)));
      if (matched) {
        usedIds.add(matched.runnerId);
        return { ...matched, _slot: slotDef.slot, _roleHint: slotDef.roleHint, _registered: true };
      }
      return {
        runnerId: slotDef.runnerId,
        displayName: slotDef.displayName,
        online: false,
        paused: false,
        maxConcurrency: 2,
        activeCount: 0,
        activeIds: [],
        acceptedTypes: ['video', 'graphic'],
        lastSeenAt: '',
        lastLog: '',
        _slot: slotDef.slot,
        _roleHint: slotDef.roleHint,
        _registered: false
      };
    });
    for (const extra of runners) {
      if (extra && extra.runnerId && !usedIds.has(extra.runnerId)) {
        merged.push({ ...extra, _slot: 9, _roleHint: '扩展集群节点', _registered: true });
      }
    }
    return merged;
  }

  function renderClusterHealthHtml() {
    const blockedConvs = (convState.items || []).filter(c => c && c.tone === 'blocked');
    const reviewTasks = projects.filter(p => p.queueStatus === 'waiting_review' || p.runnerState === 'lease_expired_paid');
    const unpinnedProcessing = projects.filter(p => p.queueStatus === 'processing' && !hasValidMbpLease(p) && p.targetRunnerId !== COMPANY_MBP_RUNNER_ID);
    const issues = [];
    for (const c of blockedConvs.slice(0, 3)) {
      issues.push(`<span class="pc-health-chip is-warn">⚠️ 对话卡点：${esc((c.title || c.id || '').slice(0, 24))}</span>`);
    }
    for (const p of reviewTasks.slice(0, 4)) {
      const label = p.runnerState === 'lease_expired_paid' ? '付费步超时' : '中途暂停待转交';
      issues.push(`
        <span class="pc-health-chip is-warn">
          🩺 ${label}：${esc((p.title || p.id || '').slice(0, 24))}
          <button type="button" class="pc-pin-btn" data-pc-pin-to-mbp="${esc(p.id)}">🎯 派给 2 号机</button>
        </span>
      `);
    }
    if (unpinnedProcessing.length) {
      issues.push(`
        <span class="pc-health-chip is-info">
          📦 ${unpinnedProcessing.length} 条进行中任务尚未锁定 2 号机
          <button type="button" class="pc-pin-btn" data-pc-pin-all-mbp="1">🎯 一键全部派给 2 号机</button>
        </span>
      `);
    }
    if (!issues.length) {
      const pinnedCnt = projects.filter(p => p.queueStatus === 'processing' && (p.claimedBy === COMPANY_MBP_RUNNER_ID || p.targetRunnerId === COMPANY_MBP_RUNNER_ID)).length;
      return `
        <div class="pc-health-strip is-ok">
          <span class="pc-health-badge">健康</span>
          <span class="pc-health-summary">健康 · 2号机运行 ${pinnedCnt} 项</span>
        </div>
      `;
    }
    return `
      <div class="pc-health-strip is-alert">
        <span class="pc-health-badge">需关注</span>
        <div class="pc-health-chips">${issues.join('')}</div>
      </div>
    `;
  }

  function renderRunnerStripHtml() {
    const runners = runnerCloudState.runners || [];
    const slotNodes = buildThreeSlotClusterCards(runners);
    const cap = U.summarizeClusterCapacity(runners, projects, maxConcurrency);
    const allPaused = runners.length > 0 && runners.every(r => Boolean(r.paused));
    const unpinnedCount = projects.filter(p => p.queueStatus === 'processing' && !hasValidMbpLease(p) && p.targetRunnerId !== COMPANY_MBP_RUNNER_ID).length;
    const blockedCount = (convState.items || []).filter(c => c && c.tone === 'blocked').length;
    const reviewCount = projects.filter(p => p.queueStatus === 'waiting_review' || p.runnerState === 'lease_expired_paid').length;
    const issueCount = blockedCount + reviewCount;
    if (!runnerCloudState.loaded) {
      return `
        <div class="pc-cluster-board is-compact">
          <div class="pc-cluster-compact-bar is-loading">
            <div class="pc-cluster-title-wrap">
              <span class="pc-node-dot is-offline"></span>
              <strong class="pc-cluster-title">3机集群</strong>
              <span class="pc-cluster-pill">检测心跳中…</span>
            </div>
          </div>
        </div>
      `;
    }
    const alertParts = [];
    if (issueCount > 0) alertParts.push(`异常 ${issueCount}`);
    if (unpinnedCount > 0) alertParts.push(`未锁 ${unpinnedCount}`);
    const compactBar = `
      <div class="pc-cluster-compact-bar">
        <div class="pc-cluster-title-wrap">
          <span class="pc-node-dot ${cap.onlineCount > 0 ? (allPaused ? 'is-paused' : 'is-online') : 'is-offline'}"></span>
          <strong class="pc-cluster-title">3机集群</strong>
          <span class="pc-cluster-pill">${cap.onlineCount}/3 在线 · 执行 ${cap.runningSlots}/${cap.maxConcurrency} · 待领 ${cap.waitingClaimCount}</span>
          ${alertParts.length ? `<span class="pc-cluster-alert-pill">${esc(alertParts.join(' · '))}</span>` : ''}
        </div>
        <div class="pc-cluster-ops">
          ${clusterPanelExpanded ? `
            ${unpinnedCount > 0 ? `<button type="button" class="pc-btn primary" data-pc-pin-all-mbp="1">派 2 号机 (${unpinnedCount})</button>` : ''}
            ${runners.length ? `<button type="button" class="pc-btn ${allPaused ? 'primary' : ''}" data-pc-runner-pause-all="${allPaused ? '0' : '1'}">${allPaused ? '全部恢复' : '全部暂停'}</button>` : ''}
            <button type="button" class="pc-btn" data-pc-open-consensus="1">三机共识</button>
            <button type="button" class="pc-btn" data-pc-open-connect="1">+ 接入新机</button>
            <button type="button" class="pc-btn" data-pc-recheck-sys="1">刷新</button>
          ` : ''}
          <button type="button" class="pc-btn" data-pc-toggle-cluster="1">${clusterPanelExpanded ? '收起控台 ▴' : '展开控台 ▾'}</button>
        </div>
      </div>
    `;
    if (!clusterPanelExpanded) {
      return `<div class="pc-cluster-board is-compact">${compactBar}</div>`;
    }
    const cardsHtml = slotNodes.map(r => {
      const types = Array.isArray(r.acceptedTypes) && r.acceptedTypes.length ? r.acceptedTypes : ['video', 'graphic'];
      const hasVideo = types.includes('video');
      const hasGraphic = types.includes('graphic');
      const stateCls = !r._registered ? 'is-pending' : (r.online ? (r.paused ? 'is-paused' : 'is-online') : (r.paused ? 'is-paused' : 'is-offline'));
      const stateText = !r._registered
        ? '待接入'
        : (r.online
          ? (r.paused ? '已暂停' : `接单中 · ${r.ageSec}s`)
          : (r.paused ? '离线 · 暂停' : (r.lastSeenAt ? `离线 · ${Math.round((r.ageSec || 0) / 60)}m` : '待接入')));
      const activeIds = Array.isArray(r.activeIds) ? r.activeIds : [];
      const activeCnt = Math.max(Number(r.activeCount || 0), activeIds.length);
      const maxConc = Math.max(1, Number(r.maxConcurrency || 2));
      const loadPct = Math.min(100, Math.round((activeCnt / maxConc) * 100));
      const memMeta = r.sysMetrics && Number.isFinite(Number(r.sysMetrics.freeGb))
        ? `可用内存 ${Number(r.sysMetrics.freeGb).toFixed(1)}G`
        : '';
      return `
        <div class="pc-node-card ${stateCls}" data-runner-id="${esc(r.runnerId)}">
          <div class="pc-node-top">
            <div class="pc-node-name-row">
              <span class="pc-node-dot ${stateCls}"></span>
              <strong>${esc(r.displayName || getRunnerDisplayName(r.runnerId))}</strong>
            </div>
            <span class="pc-node-state ${stateCls}">${esc(stateText)}</span>
          </div>
          <div class="pc-node-sub">
            <code>${esc(r.runnerId)}</code>
            ${r._registered ? `<span>槽位 <b>${activeCnt}/${maxConc}</b></span>` : `<span>${esc(r._roleHint || '等待接入')}</span>`}
            ${memMeta ? `<span>${esc(memMeta)}</span>` : ''}
          </div>
          ${r._registered ? `<div class="pc-node-loadbar"><div class="pc-node-loadbar-fill ${stateCls}" style="width:${loadPct}%"></div></div>` : ''}
          ${r._registered ? `
            <div class="pc-node-controls">
              <button type="button" class="pc-node-toggle ${hasVideo ? 'is-on' : ''}" data-pc-runner-toggle-type="${esc(r.runnerId)}::video" title="切换是否接收视频任务">视频</button>
              <button type="button" class="pc-node-toggle ${hasGraphic ? 'is-on' : ''}" data-pc-runner-toggle-type="${esc(r.runnerId)}::graphic" title="切换是否接收图文任务">图文</button>
              <button type="button" class="pc-node-toggle ${r.paused ? 'is-warn' : ''}" data-pc-runner-pause="${esc(r.runnerId)}">${r.paused ? '▶ 恢复' : '⏸ 暂停'}</button>
              <span class="pc-conc-ctrl" aria-label="调整节点并发">
                <button type="button" data-pc-runner-conc="${esc(r.runnerId)}::-1" title="减少并发">－</button>
                <button type="button" data-pc-runner-conc="${esc(r.runnerId)}::1" title="增加并发">＋</button>
              </span>
              ${r._slot === 3 && !r.online ? `<button type="button" class="pc-node-toggle is-on" data-pc-copy-slot3-ai="1">📋 复制给 AI</button>` : ''}
            </div>
          ` : `
            <div class="pc-node-controls">
              ${r._slot === 3
                ? `<button type="button" class="pc-node-toggle is-on" data-pc-copy-slot3-ai="1">📋 复制给 AI</button><button type="button" class="pc-node-toggle" data-pc-copy-slot3="1">⚡ 终端命令</button><button type="button" class="pc-node-toggle" data-pc-open-connect="1">接入指南</button>`
                : `<button type="button" class="pc-node-toggle is-on" data-pc-open-connect="1">复制接入命令</button>`}
            </div>
          `}
          ${r.lastLog ? `<div class="pc-node-log" title="${esc(r.lastLog)}">${esc(r.lastLog)}</div>` : ''}
        </div>
      `;
    }).join('');
    return `
      <div class="pc-cluster-board">
        ${compactBar}
        <div class="pc-cluster-grid">${cardsHtml}</div>
        ${renderClusterHealthHtml()}
      </div>
    `;
  }

  async function loadBenchmarkInsights(force = false) {
    if (bmState.insights.loaded && !force) return;
    try {
      const qs = new URLSearchParams({
        excludeDrama: bmState.excludeDrama ? '1' : '0',
        relevantOnly: bmState.relevantOnly ? '1' : '0'
      });
      const res = await fetch('/api/benchmarks/insights?' + qs.toString(), { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok) {
        bmState.rawTotal = Number(data.rawTotal || bmState.rawTotal || 0);
        bmState.insights = {
          loaded: true,
          recommendedCount: Number(data.recommendedCount || 0),
          dramaExcludedCount: Number(data.dramaExcludedCount || 0),
          offTopicExcludedCount: Number(data.offTopicExcludedCount || 0),
          platformStats: data.platformStats || { douyin: 0, xiaohongshu: 0 },
          difficultyStats: data.difficultyStats || { easy: 0, standard: 0, hard: 0, extreme: 0 },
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
        excludeDrama: bmState.excludeDrama ? '1' : '0',
        relevantOnly: bmState.relevantOnly ? '1' : '0'
      });
      if (bmState.q.trim()) qs.set('q', bmState.q.trim());
      if (bmState.platform) qs.set('platform', bmState.platform);
      if (bmState.category) qs.set('category', bmState.category);
      if (bmState.author.trim()) qs.set('author', bmState.author.trim());
      if (bmState.track) qs.set('track', bmState.track);
      if (bmState.difficulty) qs.set('difficulty', bmState.difficulty);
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
      bmState.rawTotal = Number(data.rawTotal || data.stats?.total || bmState.rawTotal || 0);
      bmState.dramaExcludedCount = Number(data.dramaExcludedCount ?? bmState.dramaExcludedCount ?? 0);
      bmState.offTopicExcludedCount = Number(data.offTopicExcludedCount ?? bmState.offTopicExcludedCount ?? 0);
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

  async function enqueueBenchmarkIds(ids, target = 'backlog', opts = {}) {
    if (!ids.length) return;
    const targetFactory = ['backlog', 'script', 'video'].includes(target)
      ? target
      : (target === 'processing' ? 'script' : 'backlog');
    const queueStatus = targetFactory === 'backlog' ? 'queued' : 'processing';
    const embedHiCreator = typeof opts.embedHiCreator === 'boolean' ? opts.embedHiCreator : getDefaultEmbedHiCreator();
    try {
      const res = await fetch('/api/benchmarks/enqueue', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-workspace-id': globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001'
        },
        body: JSON.stringify({ ids, targetFactory, queueStatus, embedHiCreator })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || '入库失败');
      const targetName = targetFactory === 'video' ? '视频加工厂' : (targetFactory === 'script' ? '剧本加工厂' : '待加工库');
      const enq = Number(data.enqueued || 0);
      const upg = Number(data.upgraded || 0);
      const skp = Number(data.skipped || 0);
      if (enq > 0 || upg > 0) {
        const parts = [];
        if (enq > 0) parts.push(`已放入${targetName} ${enq} 条`);
        if (upg > 0) parts.push(`已从待加工库推进至${targetName} ${upg} 条`);
        if (skp > 0) parts.push(`跳过重复 ${skp} 条`);
        toast(parts.join(' · '));
      } else if (Array.isArray(data.existingLocations) && data.existingLocations.length === 1) {
        const ex = data.existingLocations[0];
        toast(`该素材已在「${ex.location}」，无需重复入库`);
      } else {
        toast(`已存在对应加工任务（跳过 ${skp} 条）`);
      }
      await loadProjects(true);
      renderBenchmarkPoolMount();
    } catch (err) {
      toast('送入失败：' + (err?.message || '网络异常'));
    }
  }

  function renderBenchmarkPoolMount() {
    const host = benchmarkMountEl || document.getElementById('data-benchmark-pool-mount');
    if (!host) return;
    const st = bmState.stats || {};
    const pStats = bmState.insights.platformStats || {};
    const dyCount = Number(pStats.douyin || st.douyin || 0);
    const xhsCount = Number(pStats.xiaohongshu || st.xiaohongshu || 0);
    const executableTotal = Number(st.executableTotal || bmState.total || (dyCount + xhsCount) || 0);
    const rawTotal = Number(bmState.rawTotal || st.total || executableTotal || 0);
    const dramaExcluded = Number(bmState.insights.dramaExcludedCount ?? bmState.dramaExcludedCount ?? 0);
    const offTopicExcluded = Number(bmState.insights.offTopicExcludedCount ?? bmState.offTopicExcludedCount ?? 0);
    const isAllScope = !bmState.relevantOnly && !bmState.excludeDrama && !bmState.platform;
    const isRelevantScope = (bmState.relevantOnly || bmState.excludeDrama) && !bmState.platform;
    const platSum = Math.max(1, dyCount + xhsCount);
    const dyPct = ((dyCount / platSum) * 100).toFixed(1);
    const xhsPct = ((xhsCount / platSum) * 100).toFixed(1);
    const tracks = Array.isArray(bmState.insights.tracks) ? bmState.insights.tracks : [];
    const maxTrackCount = Math.max(1, ...tracks.map(t => Number(t.count || 0)));
    const diffStats = bmState.insights.difficultyStats || { easy: 0, standard: 0, hard: 0, extreme: 0 };
    const diffMeta = U.REPLICATION_DIFFICULTY_META || {
      easy: { key: 'easy', label: '简单复刻', badge: '🟢 简单复刻', hint: '图文/PPT/表格/提示词清单，0积分极速复刻' },
      standard: { key: 'standard', label: '常规复刻', badge: '🔵 常规复刻', hint: 'AI工具教程/海外达人建联/Agent工作流' },
      hard: { key: 'hard', label: '难以复刻', badge: '🟠 难以复刻', hint: '3D渲染/动漫多角色/复杂长测评或重特效' },
      extreme: { key: 'extreme', label: '极难复刻', badge: '🔴 极难复刻', hint: '强真人实拍/街采探店/多机位访谈' }
    };
    const diffKeys = ['easy', 'standard', 'hard', 'extreme'];
    const activeFilterCount = [bmState.platform, bmState.category, bmState.difficulty, bmState.days > 0, bmState.minLikes > 0, bmState.sort !== 'likes', !bmState.excludeDrama, !bmState.relevantOnly].filter(Boolean).length;

    host.innerHTML = `
      <section class="pb-pool-panel pb-board-aligned" aria-label="抓取内容总览">
        <div class="pb-overview-card">
          <div class="pb-overview-top">
            <div>
              <h3 class="pb-overview-heading">全库素材总览</h3>
              <p class="pb-overview-desc">全量归档 ${rawTotal.toLocaleString('zh-CN')} 条已同步云端 · 已过滤短剧漫剧 ${dramaExcluded.toLocaleString('zh-CN')} 条、无关噪音 ${offTopicExcluded.toLocaleString('zh-CN')} 条</p>
            </div>
            <div class="pb-kpi-pills" role="group" aria-label="来源平台与口径筛选">
              <button type="button" class="pb-kpi-box ${isAllScope ? 'is-active' : ''}" data-bm-scope="all" aria-pressed="${isAllScope}" title="查看云端全部归档素材（含所有类目与样本）">
                <span>全库总归档</span>
                <strong>${rawTotal.toLocaleString('zh-CN')} <small>条</small></strong>
              </button>
              <button type="button" class="pb-kpi-box is-accent ${isRelevantScope ? 'is-active' : ''}" data-bm-scope="relevant" aria-pressed="${isRelevantScope}" title="强相关可执行 AI 与跨境爆款素材">
                <span>强相关可执行</span>
                <strong>${executableTotal.toLocaleString('zh-CN')} <small>条</small></strong>
              </button>
              <button type="button" class="pb-kpi-box ${bmState.platform === '抖音' ? 'is-active' : ''}" data-bm-kpi-plat="抖音" aria-pressed="${bmState.platform === '抖音'}">
                <span>抖音</span>
                <strong>${dyCount.toLocaleString('zh-CN')} <small>${dyPct}%</small></strong>
              </button>
              <button type="button" class="pb-kpi-box ${bmState.platform === '小红书' ? 'is-active' : ''}" data-bm-kpi-plat="小红书" aria-pressed="${bmState.platform === '小红书'}">
                <span>小红书</span>
                <strong>${xhsCount.toLocaleString('zh-CN')} <small>${xhsPct}%</small></strong>
              </button>
            </div>
          </div>

          <div class="pb-dist-grid">
            <div class="pb-dist-col">
              <div class="pb-dist-head">
                <span class="pb-dist-title">复刻难度分布</span>
              </div>
              <div class="pb-diff-dist-grid">
                ${diffKeys.map(dk => {
                  const meta = diffMeta[dk];
                  const cnt = Number(diffStats[dk] || 0);
                  const isActive = bmState.difficulty === dk;
                  return `
                    <button type="button" class="pb-diff-dist-item is-${dk} ${isActive ? 'is-active' : ''}" data-bm-diff="${dk}" title="${esc(meta.hint)}">
                      <span>${esc(meta.badge)}</span>
                      <strong>${cnt.toLocaleString('zh-CN')}</strong>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            <div class="pb-dist-col">
              <div class="pb-dist-head">
                <span class="pb-dist-title">核心业务类目</span>
              </div>
              <div class="pb-cat-dist-grid">
                ${tracks.map(t => {
                  const pct = Math.max(6, Math.round((Number(t.count || 0) / maxTrackCount) * 100));
                  const isActive = bmState.track === t.id;
                  return `
                    <button type="button" class="pb-cat-dist-item ${isActive ? 'is-active' : ''}" data-bm-track="${esc(t.id)}">
                      <div class="pb-cat-dist-row">
                        <span>${esc(t.name)}</span>
                        <strong>${Number(t.count || 0).toLocaleString('zh-CN')}</strong>
                      </div>
                      <div class="pb-bar-track is-thin"><div class="pb-bar-fill" style="width:${pct}%"></div></div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        </div>

        <div class="pb-compact-toolbar">
          <button type="button" class="pc-btn pb-filter-toggle ${bmState.filtersExpanded ? 'is-open' : ''}" id="pb-toggle-filters" aria-expanded="${bmState.filtersExpanded ? 'true' : 'false'}">
            筛选${activeFilterCount ? ` (${activeFilterCount})` : ''} ${bmState.filtersExpanded ? '▴' : '▾'}
          </button>
          <button type="button" class="pb-pill-switch ${bmState.relevantOnly ? 'is-active' : ''}" id="pb-relevant-toggle" title="强相关过滤：隐藏无关真人实拍、娱乐与新闻">
            强相关
          </button>
          <button type="button" class="pb-pill-switch ${bmState.recommended ? 'is-active' : ''}" id="pb-pool-rec-btn">
            推荐${bmState.insights.recommendedCount ? ` (${bmState.insights.recommendedCount.toLocaleString('zh-CN')})` : ''}
          </button>
          <input type="search" id="pb-pool-q" class="pb-toolbar-search" value="${esc(bmState.q)}" placeholder="搜 AI 工具 / 海外达人 / 关键词…">
          <span class="pb-match-count">匹配 ${bmState.total.toLocaleString('zh-CN')} 条</span>
          <button type="button" class="pb-hc-toggle ${getDefaultEmbedHiCreator() ? 'is-on' : 'is-off'}" id="pb-hc-default-toggle" aria-pressed="${getDefaultEmbedHiCreator() ? 'true' : 'false'}" title="切换待入库时视频内容是否嵌入 hiCreator">${getDefaultEmbedHiCreator() ? '嵌入 hiCreator' : '不嵌 hiCreator'}</button>
          <button type="button" class="pc-btn primary" id="pb-pool-batch-10" ${bmState.items.length ? '' : 'disabled'}>批量入库 (10)</button>
        </div>

        <div class="pb-collapsible-filters" id="pb-collapsible-filters" ${bmState.filtersExpanded ? '' : 'hidden'}>
          <div class="pb-pool-filters">
            <select id="pb-pool-platform" aria-label="平台筛选">
              <option value="">全部平台</option>
              <option value="抖音" ${bmState.platform === '抖音' ? 'selected' : ''}>抖音</option>
              <option value="小红书" ${bmState.platform === '小红书' ? 'selected' : ''}>小红书</option>
            </select>
            <select id="pb-pool-category" aria-label="原始分类筛选">
              <option value="">全部抓取分类</option>
              ${(bmState.categories || []).map(c => `<option value="${esc(c.name)}" ${bmState.category === c.name ? 'selected' : ''}>${esc(c.name)} (${esc(String(c.count))})</option>`).join('')}
            </select>
            <select id="pb-pool-days" aria-label="抓取时间">
              <option value="0" ${bmState.days === 0 ? 'selected' : ''}>全部抓取时间</option>
              <option value="7" ${bmState.days === 7 ? 'selected' : ''}>近 7 天</option>
              <option value="30" ${bmState.days === 30 ? 'selected' : ''}>近 30 天</option>
            </select>
            <select id="pb-pool-likes" aria-label="点赞门槛">
              <option value="0" ${bmState.minLikes === 0 ? 'selected' : ''}>全部点赞</option>
              <option value="1000" ${bmState.minLikes === 1000 ? 'selected' : ''}>1,000+ 赞</option>
              <option value="10000" ${bmState.minLikes === 10000 ? 'selected' : ''}>1万+ 爆款</option>
              <option value="100000" ${bmState.minLikes === 100000 ? 'selected' : ''}>10万+ 超级爆款</option>
            </select>
            <select id="pb-pool-sort" aria-label="排序方式">
              <option value="likes" ${bmState.sort === 'likes' ? 'selected' : ''}>按点赞最高</option>
              <option value="scraped" ${bmState.sort === 'scraped' ? 'selected' : ''}>按抓取时间最新</option>
              <option value="saves" ${bmState.sort === 'saves' ? 'selected' : ''}>按收藏最高（干货）</option>
              <option value="recent" ${bmState.sort === 'recent' ? 'selected' : ''}>按最新发布</option>
            </select>
            <label class="pb-drama-toggle" title="过滤目前暂不可做的短剧/漫剧">
              <input type="checkbox" id="pb-exclude-drama" ${bmState.excludeDrama ? 'checked' : ''}>
              <span>过滤短剧/漫剧</span>
            </label>
          </div>
          ${bmState.insights.hotTags.length ? `
            <div class="pb-tag-cloud" aria-label="高爆标签云">
              <span class="pb-tag-label">🏷 高爆标签：</span>
              ${bmState.insights.hotTags.map(t => `
                <button type="button" class="pb-tag-pill ${bmState.q === t.tag ? 'is-active' : ''}" data-bm-tag="${esc(t.tag)}">
                  ${esc(t.tag)} <small>${esc(String(t.tenKRate))}%万赞</small>
                </button>
              `).join('')}
            </div>
          ` : ''}
        </div>

        ${bmState.author ? `<div style="display:flex;align-items:center;gap:10px;margin:0 0 10px;padding:6px 12px;border-radius:8px;background:#eef7f0;border:1px solid #c6e0cd;font-size:13px;color:#14532d;"><span>当前仅看对标账号：<strong>@${esc(bmState.author)}</strong></span><button type="button" class="pc-btn" id="pb-clear-author">× 查看全部</button></div>` : ''}
        ${bmState.error ? `<div class="empty">${esc(bmState.error)}</div>` : ''}
        <div class="pb-pool-grid">
          ${bmState.items.length ? bmState.items.map(it => {
            const coverSrc = U.toProxyCoverUrl ? U.toProxyCoverUrl(it.coverUrl) : (it.coverUrl || '');
            const likesText = U.formatLikesCompact(it.likes) || String(it.likes || 0);
            const savesText = it.collects ? (U.formatLikesCompact(it.collects) || String(it.collects)) : '';
            const bizCat = it.businessCategory || it.category || 'AI 工具教程与实操';
            const diffResolved = it.replicationDifficulty
              ? { level: it.replicationDifficulty, label: it.replicationDifficultyLabel || diffMeta[it.replicationDifficulty]?.label || '常规复刻', badge: diffMeta[it.replicationDifficulty]?.badge || '🔵 常规复刻', reason: it.replicationDifficultyReason || diffMeta[it.replicationDifficulty]?.hint || '' }
              : (U.classifyReplicationDifficulty ? U.classifyReplicationDifficulty(it) : { level: 'standard', label: '常规复刻', badge: '🔵 常规复刻', reason: '' });
            const isGraphic = it.mediaType === '图文' || /\/note\//.test(String(it.sourceUrl || ''));
            const typeBadge = isGraphic ? '图文' : '▶ 视频';
            const landscapeGuard = `if(this.naturalWidth>this.naturalHeight*1.05){this.classList.add('is-landscape');if(this.parentElement)this.parentElement.classList.add('is-landscape');}`;
            const fallbackPoster = `
              <div class="pb-pool-poster">
                <span class="pb-pool-poster-plat">${esc(it.platform || '抖音')}</span>
                <strong class="pb-pool-poster-title">${esc(it.title || 'AI 爆款')}</strong>
                ${it.author ? `<span class="pb-pool-poster-author">@${esc(it.author)}</span>` : ''}
              </div>
            `;
            const coverInner = coverSrc
              ? `<img src="${esc(coverSrc)}" alt="${esc(it.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="${landscapeGuard}" onerror="this.style.display='none';this.nextElementSibling.hidden=false;">${fallbackPoster.replace('<div class="pb-pool-poster">', '<div class="pb-pool-poster" hidden>')}`
              : fallbackPoster;
            const coverEl = `<button type="button" class="pb-pool-cover" data-bm-preview="${esc(it.id)}" aria-label="预览素材：${esc(it.title)}">${coverInner}</button>`;
            const locInfo = findProjectByBenchmark(it);
            const loc = locInfo?.location || '';
            const leftBtnHtml = loc === 'backlog'
              ? `<button type="button" class="pc-btn is-in-pool" disabled>✓ 待加工</button>`
              : loc === 'script'
                ? `<button type="button" class="pc-btn is-in-pool" disabled>✓ 剧本中</button>`
                : (loc === 'video' || loc === 'completed')
                  ? `<button type="button" class="pc-btn is-in-pool" disabled>✓ 出片中</button>`
                  : `<button type="button" class="pc-btn" data-bm-enqueue="${esc(it.id)}">+ 待加工</button>`;
            const rightBtnHtml = loc === 'script'
              ? `<button type="button" class="pc-btn primary" data-bm-goto-script="${esc(locInfo.project.id)}">去剧本 →</button>`
              : (loc === 'video' || loc === 'completed')
                ? `<button type="button" class="pc-btn primary" data-bm-goto-video="${esc(locInfo.project.id)}">去出片 →</button>`
                : `<button type="button" class="pc-btn primary" data-bm-start="${esc(it.id)}">做剧本</button>`;
            return `
            <article class="pb-pool-card">
              <div class="pb-pool-media">
                ${coverEl}
                <div class="pb-pool-overlay-top">
                  <span class="pb-metric-badge">${esc(it.platform || '抖音')}</span>
                  <span class="pb-metric-badge ${isGraphic ? 'is-graphic' : 'is-type'}">${esc(typeBadge)}</span>
                </div>
                <div class="pb-pool-overlay-bottom">
                  <div class="pb-pool-bottom-pills">
                    <span class="pb-metric-badge is-likes">♥ ${esc(likesText)}</span>
                    ${savesText ? `<span class="pb-metric-badge is-saves">★ ${esc(savesText)}</span>` : (it.publishDate ? `<span class="pb-pool-date-chip">${esc(it.publishDate)}</span>` : '')}
                  </div>
                  ${!isGraphic ? '<span class="pb-pool-play-badge" aria-hidden="true">▶</span>' : ''}
                </div>
              </div>
              <div class="pb-pool-card-body">
                ${it.sourceUrl
                  ? `<a class="pb-pool-card-title" href="${esc(it.sourceUrl)}" target="_blank" rel="noopener noreferrer" title="${esc(it.title)}">${esc(it.title)}</a>`
                  : `<div class="pb-pool-card-title" title="${esc(it.title)}">${esc(it.title)}</div>`}
                <div class="pb-pool-card-meta">
                  <span class="pb-diff-chip is-${esc(diffResolved.level)}" title="${esc(diffResolved.reason)}">${esc(diffResolved.badge)}</span>
                  <span class="pb-cat-chip">${esc(bizCat)}</span>${it.author ? ` @${esc(it.author)}` : ''}
                </div>
              </div>
              <div class="pb-pool-card-ops">
                ${leftBtnHtml}
                ${rightBtnHtml}
              </div>
            </article>
            `;
          }).join('') : `<div class="empty pb-empty">${bmState.loading ? '正在读取云端强相关素材…' : '暂无匹配素材，可切换类目或放宽筛选条件。'}</div>`}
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
    host.querySelector('#pb-toggle-filters')?.addEventListener('click', () => {
      bmState.filtersExpanded = !bmState.filtersExpanded;
      renderBenchmarkPoolMount();
    });
    host.querySelector('#pb-relevant-toggle')?.addEventListener('click', () => {
      bmState.relevantOnly = !bmState.relevantOnly;
      bmState.page = 1;
      void loadBenchmarkInsights(true);
      void loadBenchmarkPool(true);
    });
    host.querySelectorAll('[data-bm-scope]').forEach(btn => {
      btn.onclick = () => {
        const scope = btn.dataset.bmScope;
        if (scope === 'all') {
          bmState.relevantOnly = false;
          bmState.excludeDrama = false;
        } else {
          bmState.relevantOnly = true;
          bmState.excludeDrama = true;
        }
        bmState.platform = '';
        bmState.page = 1;
        void loadBenchmarkInsights(true);
        void loadBenchmarkPool(true);
      };
    });
    host.querySelectorAll('[data-bm-kpi-plat]').forEach(btn => {
      btn.onclick = () => {
        const next = btn.dataset.bmKpiPlat || '';
        bmState.platform = next === '' ? '' : (bmState.platform === next ? '' : next);
        bmState.page = 1;
        void loadBenchmarkPool(true);
      };
    });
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
    host.querySelectorAll('[data-bm-diff]').forEach(btn => {
      btn.onclick = () => {
        const next = btn.dataset.bmDiff;
        bmState.difficulty = bmState.difficulty === next ? '' : next;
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
    host.querySelector('#pb-hc-default-toggle')?.addEventListener('click', () => {
      setDefaultEmbedHiCreator(!getDefaultEmbedHiCreator());
      renderBenchmarkPoolMount();
    });
    host.querySelector('#pb-pool-batch-10')?.addEventListener('click', () => {
      const ids = bmState.items.slice(0, 10).map(x => x.id);
      void enqueueBenchmarkIds(ids, 'backlog');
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
    host.querySelectorAll('[data-bm-preview]').forEach(btn => {
      btn.onclick = () => {
        const hit = bmState.items.find(x => x.id === btn.dataset.bmPreview);
        if (hit) openBenchmarkPreviewDialog(hit);
      };
    });
    host.querySelectorAll('[data-bm-enqueue]').forEach(btn => {
      btn.onclick = () => void enqueueBenchmarkIds([btn.dataset.bmEnqueue], 'backlog');
    });
    host.querySelectorAll('[data-bm-start]').forEach(btn => {
      btn.onclick = () => void enqueueBenchmarkIds([btn.dataset.bmStart], 'script');
    });
    host.querySelectorAll('[data-bm-goto-script]').forEach(btn => {
      btn.onclick = () => switchToScriptFactory('queue', btn.dataset.bmGotoScript);
    });
    host.querySelectorAll('[data-bm-goto-video]').forEach(btn => {
      btn.onclick = () => switchToProcessingView('queue');
    });
  }

  let bmPreviewDialog = null;
  function ensureBenchmarkPreviewDialog() {
    if (bmPreviewDialog) return bmPreviewDialog;
    bmPreviewDialog = document.createElement('dialog');
    bmPreviewDialog.id = 'pc-bm-preview-dialog';
    bmPreviewDialog.innerHTML = `
      <div class="pc-bm-preview-shell">
        <div class="pc-bm-preview-head">
          <div>
            <span class="pc-bm-preview-badges" id="pc-bm-pv-badges"></span>
            <h3 id="pc-bm-pv-title">素材预览</h3>
          </div>
          <button type="button" class="close" id="pc-bm-pv-close" aria-label="关闭">×</button>
        </div>
        <div class="pc-bm-preview-body">
          <div class="pc-bm-preview-stage" id="pc-bm-pv-stage"></div>
          <div class="pc-bm-preview-info" id="pc-bm-pv-info"></div>
        </div>
      </div>
    `;
    document.body.append(bmPreviewDialog);
    bmPreviewDialog.querySelector('#pc-bm-pv-close').onclick = () => {
      bmPreviewDialog.querySelector('video')?.pause();
      bmPreviewDialog.close();
    };
    bmPreviewDialog.addEventListener('close', () => {
      bmPreviewDialog.querySelector('video')?.pause();
    });
    return bmPreviewDialog;
  }

  function openBenchmarkPreviewDialog(item = {}) {
    const dlg = ensureBenchmarkPreviewDialog();
    const badgesEl = dlg.querySelector('#pc-bm-pv-badges');
    const titleEl = dlg.querySelector('#pc-bm-pv-title');
    const stageEl = dlg.querySelector('#pc-bm-pv-stage');
    const infoEl = dlg.querySelector('#pc-bm-pv-info');
    const isGraphic = item.mediaType === '图文' || /\/note\//.test(String(item.sourceUrl || ''));
    const coverSrc = U.toProxyCoverUrl ? U.toProxyCoverUrl(item.coverUrl || '') : (item.coverUrl || '');
    const cat = item.businessCategory || item.category || 'AI 爆款对标';
    const likesStr = U.formatLikesCompact(item.likes) || (item.likes ? String(item.likes) : '0');
    const savesStr = item.collects ? (U.formatLikesCompact(item.collects) || String(item.collects)) : '';
    const commentsStr = item.comments ? (U.formatLikesCompact(item.comments) || String(item.comments)) : '';
    const sharesStr = item.shares ? (U.formatLikesCompact(item.shares) || String(item.shares)) : '';
    const landscapeGuard = `if(this.naturalWidth>this.naturalHeight*1.05){this.classList.add('is-landscape');if(this.parentElement)this.parentElement.classList.add('is-landscape');}`;

    const diffResolved = item.replicationDifficulty
      ? { level: item.replicationDifficulty, badge: (U.REPLICATION_DIFFICULTY_META?.[item.replicationDifficulty]?.badge) || item.replicationDifficultyLabel || '🔵 常规复刻', reason: item.replicationDifficultyReason || '' }
      : (U.classifyReplicationDifficulty ? U.classifyReplicationDifficulty(item) : { level: 'standard', badge: '🔵 常规复刻', reason: '' });
    badgesEl.innerHTML = `
      <span class="pb-cat-chip">${esc(item.platform || '抖音')}</span>
      <span class="pb-cat-chip">${esc(isGraphic ? '图文' : '▶ 视频')}</span>
      <span class="pb-cat-chip">${esc(cat)}</span>
      <span class="pb-diff-chip is-${esc(diffResolved.level)}" title="${esc(diffResolved.reason)}">${esc(diffResolved.badge)}</span>
    `;
    titleEl.textContent = item.title || '爆款对标预览';

    stageEl.innerHTML = coverSrc
      ? `<div class="pc-bm-stage-media"><img src="${esc(coverSrc)}" alt="${esc(item.title || '')}" referrerpolicy="no-referrer" onload="${landscapeGuard}"></div>`
      : `<div class="pc-bm-stage-empty">暂无封面预览</div>`;

    const linkedVid = item.linkedVideoId ? (videos || []).find(v => v.id === item.linkedVideoId) : null;
    const driveId = linkedVid?.videoUrl && U.extractDriveFileId ? U.extractDriveFileId(linkedVid.videoUrl) : '';
    const streamSrc = driveId ? `/api/media/gdrive-stream/${encodeURIComponent(driveId)}` : '';
    let pvEmbedHiCreator = typeof item.embedHiCreator === 'boolean' ? item.embedHiCreator : getDefaultEmbedHiCreator();

    infoEl.innerHTML = `
      <div class="pc-bm-info-grid">
        <div><span>来源博主</span><strong>${esc(item.author ? '@' + item.author : '未标注')}</strong></div>
        <div><span>发布 / 收录</span><strong>${esc(item.publishDate || item.updatedAt?.slice(0, 10) || '近期')}</strong></div>
        <div><span>互动数据</span><strong>♥ ${esc(likesStr)}${savesStr ? ` · ★ ${esc(savesStr)}` : ''}${commentsStr ? ` · 💬 ${esc(commentsStr)}` : ''}${sharesStr ? ` · ↗ ${esc(sharesStr)}` : ''}</strong></div>
        ${item.durationText ? `<div><span>时长 / 形态</span><strong>${esc(item.durationText)}</strong></div>` : ''}
      </div>
      ${item.note || item.keyword ? `<div class="pc-bm-note-box"><strong>对标拆解 / 关键词</strong><p>${esc(item.note || item.keyword || '')}</p></div>` : ''}
      <div class="pc-bm-preview-actions">
        <button type="button" class="pb-hc-toggle ${pvEmbedHiCreator ? 'is-on' : 'is-off'}" id="pc-bm-pv-hc-toggle" aria-pressed="${pvEmbedHiCreator ? 'true' : 'false'}">${pvEmbedHiCreator ? '🏷️ 嵌入 hiCreator' : '🚫 不嵌入 hiCreator'}</button>
        ${item.sourceUrl ? `<a class="pc-btn" href="${esc(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">打开原视频 ↗</a>` : ''}
        ${streamSrc ? `<button type="button" class="pc-btn" id="pc-bm-play-remake">▶ 试看已复刻成片</button>` : ''}
        ${item.author && !String(item.author).includes('飞书发来') ? `<button type="button" class="pc-btn" id="pc-bm-filter-author">看该博主全部</button>` : ''}
        <button type="button" class="pc-btn" id="pc-bm-pv-enqueue">+ 放入待加工库</button>
        <button type="button" class="pc-btn primary" id="pc-bm-pv-start">放入剧本加工</button>
      </div>
    `;

    const pvHcBtn = infoEl.querySelector('#pc-bm-pv-hc-toggle');
    pvHcBtn?.addEventListener('click', () => {
      pvEmbedHiCreator = !pvEmbedHiCreator;
      setDefaultEmbedHiCreator(pvEmbedHiCreator);
      pvHcBtn.classList.toggle('is-on', pvEmbedHiCreator);
      pvHcBtn.classList.toggle('is-off', !pvEmbedHiCreator);
      pvHcBtn.setAttribute('aria-pressed', String(pvEmbedHiCreator));
      pvHcBtn.textContent = pvEmbedHiCreator ? '🏷️ 嵌入 hiCreator' : '🚫 不嵌入 hiCreator';
    });
    infoEl.querySelector('#pc-bm-play-remake')?.addEventListener('click', () => {
      if (!streamSrc) return;
      stageEl.innerHTML = `<video class="pc-bm-stage-video" controls autoplay playsinline preload="metadata" poster="${esc(coverSrc)}" src="${esc(streamSrc)}"></video>`;
    });
    infoEl.querySelector('#pc-bm-filter-author')?.addEventListener('click', () => {
      dlg.close();
      document.querySelector('[data-data-tab="materials"]')?.click();
      filterBenchmarkByAuthor(item.author);
    });
    infoEl.querySelector('#pc-bm-pv-enqueue')?.addEventListener('click', async () => {
      if (typeof item.onEnqueue === 'function') { item.onEnqueue('queued', 'backlog', pvEmbedHiCreator); dlg.close(); return; }
      if (item.id) { await enqueueBenchmarkIds([item.id], 'backlog', { embedHiCreator: pvEmbedHiCreator }); dlg.close(); }
    });
    infoEl.querySelector('#pc-bm-pv-start')?.addEventListener('click', async () => {
      if (typeof item.onEnqueue === 'function') { item.onEnqueue('processing', 'script', pvEmbedHiCreator); dlg.close(); return; }
      if (item.id) { await enqueueBenchmarkIds([item.id], 'script', { embedHiCreator: pvEmbedHiCreator }); dlg.close(); }
    });

    if (!dlg.open) dlg.showModal();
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

  async function toggleProjectEmbedHiCreator(proj) {
    if (!proj) return;
    const nextVal = proj.embedHiCreator === true ? false : true;
    proj.embedHiCreator = nextVal;
    ensureDefaultMediaSpecs(proj);
    if (U.buildCompleteScriptPackage && (proj.scriptPlan || U.deriveQueueStatus(proj) === 'processing')) {
      const pkg = U.buildCompleteScriptPackage(proj, { embedHiCreator: nextVal });
      proj.sliceSpec = pkg.sliceSpec;
      proj.characterSpec = pkg.characterSpec;
      proj.scriptTable = pkg.scriptTable;
      proj.scriptPlan = pkg.scriptPlan;
    }
    await saveProject(proj, `${nextVal ? '已设为「嵌入 hiCreator」' : '已设为「不嵌入 hiCreator」'}：${proj.title}`);
  }

  let reconstructConfirmDialog = null;
  function ensureReconstructConfirmDialog() {
    if (reconstructConfirmDialog) return reconstructConfirmDialog;
    reconstructConfirmDialog = document.createElement('dialog');
    reconstructConfirmDialog.id = 'pc-reconstruct-confirm-dialog';
    reconstructConfirmDialog.className = 'vp-dialog pc-reconstruct-dialog';
    document.body.append(reconstructConfirmDialog);
    return reconstructConfirmDialog;
  }

  function openReconstructConfirmDialog(targetProjects = [], opts = {}) {
    const rawList = (Array.isArray(targetProjects) ? targetProjects : [targetProjects]).filter(Boolean);
    const sfCap = U.summarizeScriptFactoryConcurrency
      ? U.summarizeScriptFactoryConcurrency(projects, scriptMaxConcurrency)
      : { activeCount: 0, maxConcurrency: scriptMaxConcurrency, availableSlots: scriptMaxConcurrency };
    const schedCap = U.computeScheduleWindowCapacity
      ? U.computeScheduleWindowCapacity(projects, U.BACKLOG_SCHEDULE_LIMIT || 20)
      : { limit: 20, inFlightCount: 0, remainingScheduleSlots: 20 };
    const list = opts.mode === 'bulk'
      ? rawList.slice(0, Math.max(1, Math.min(20, sfCap.availableSlots > 0 ? sfCap.availableSlots : rawList.length)))
      : rawList;
    if (!list.length) {
      toast('当前没有待加工素材需要重构');
      return;
    }
    const dlg = ensureReconstructConfirmDialog();
    const fallbackDefault = getDefaultEmbedHiCreator();
    const selections = new Map(list.map(p => [
      p.id,
      p.embedHiCreator === true ? true : (p.embedHiCreator === false ? false : fallbackDefault)
    ]));
    const modeLabel = list.length > 1
      ? `批量重构（本次按剧本并发空位取前 ${list.length} 条 · 剧本并发 ${sfCap.activeCount}/${sfCap.maxConcurrency} · 排期占用 ${schedCap.inFlightCount}/${schedCap.limit}）`
      : `放入剧本加工前确认（剧本并发 ${sfCap.activeCount}/${sfCap.maxConcurrency}）`;

    const renderDlg = () => {
      const ctx = getVisualContext();
      const embedCount = [...selections.values()].filter(Boolean).length;
      const cleanCount = list.length - embedCount;
      dlg.innerHTML = `
        <div class="vp-dialog-head">
          <div>
            <h2>✨ 重构前确认 · 是否嵌入 hiCreator</h2>
            <p class="pc-rc-sub">${esc(modeLabel)} · 已选嵌入 <strong>${embedCount}</strong> 条 / 不嵌入 <strong>${cleanCount}</strong> 条</p>
          </div>
          <button type="button" class="secondary" id="pc-rc-close">关闭</button>
        </div>
        <div class="pc-rc-toolbar">
          <span class="pc-rc-tip">请逐条确认视频内容是否嵌入 <code>hiCreator</code>（口播读作 Hi Creator），确认后将自动生成全套完整剧本方案并送入「剧本加工厂」。</span>
          <div class="pc-rc-batch-ops">
            <button type="button" class="pc-btn" id="pc-rc-all-on">全部嵌入 hiCreator</button>
            <button type="button" class="pc-btn" id="pc-rc-all-off">全部不嵌入 hiCreator</button>
          </div>
        </div>
        <div class="pc-rc-list">
          ${list.map((p, i) => {
            const on = Boolean(selections.get(p.id));
            const vis = U.resolveBacklogVisual ? U.resolveBacklogVisual(p, ctx) : { coverUrl: p.sourceCoverUrl || '' };
            const parsed = U.parseBacklogTitle ? U.parseBacklogTitle(p.title) : { cleanTitle: p.title || '' };
            const sliceRule = U.computeSliceRule ? U.computeSliceRule(p?.sliceSpec?.totalDurationSec || 30) : { sliceSec: 5 };
            const unconfirmed = p.embedHiCreator !== true && p.embedHiCreator !== false;
            return `
              <div class="pc-rc-row" data-rc-id="${esc(p.id)}">
                <div class="pc-rc-left">
                  <span class="pc-rc-index">#${String(i + 1).padStart(2, '0')}</span>
                  ${vis.coverUrl ? `<img class="pc-rc-thumb" src="${esc(vis.coverUrl)}" alt="" referrerpolicy="no-referrer">` : `<span class="pc-rc-thumb-empty">🎬</span>`}
                  <div class="pc-rc-info">
                    <div class="pc-rc-title">${esc(parsed.cleanTitle || p.title)}</div>
                    <div class="pc-rc-meta">${esc([p.sourcePlatform || '抖音', p.sourceAuthor || '', `${sliceRule.sliceSec}s切片 · 整条音轨`].filter(Boolean).join(' · '))}${unconfirmed ? ' · <em>原未确认</em>' : ''}</div>
                  </div>
                </div>
                <div class="pc-rc-toggle-group" role="group" aria-label="是否嵌入 hiCreator">
                  <button type="button" class="pb-hc-toggle ${on ? 'is-on' : 'is-off'}" data-rc-toggle="${esc(p.id)}" aria-pressed="${on ? 'true' : 'false'}">
                    ${on ? '🏷️ 嵌入 hiCreator' : '🚫 不嵌入 hiCreator'}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="pc-rc-foot">
          <button type="button" class="pc-btn" id="pc-rc-cancel">取消</button>
          <button type="button" class="pc-btn" id="pc-rc-save-only">仅保存嵌入选择</button>
          <button type="button" class="pc-btn primary" id="pc-rc-confirm-go">确认重构并生成完整剧本 →</button>
        </div>
      `;

      dlg.querySelector('#pc-rc-close').onclick = () => dlg.close();
      dlg.querySelector('#pc-rc-cancel').onclick = () => dlg.close();
      dlg.querySelector('#pc-rc-all-on').onclick = () => {
        for (const p of list) selections.set(p.id, true);
        renderDlg();
      };
      dlg.querySelector('#pc-rc-all-off').onclick = () => {
        for (const p of list) selections.set(p.id, false);
        renderDlg();
      };
      dlg.querySelectorAll('[data-rc-toggle]').forEach(btn => {
        btn.onclick = () => {
          const pid = btn.dataset.rcToggle;
          selections.set(pid, !selections.get(pid));
          renderDlg();
        };
      });
      dlg.querySelector('#pc-rc-save-only').onclick = async () => {
        const saveBtn = dlg.querySelector('#pc-rc-save-only');
        saveBtn.disabled = true;
        try {
          for (const p of list) {
            p.embedHiCreator = Boolean(selections.get(p.id));
            await saveProject(p);
          }
          dlg.close();
          toast(`已保存 ${list.length} 条素材的 hiCreator 嵌入设置`);
          renderAll();
        } catch (err) {
          toast('保存失败：' + (err?.message || '请重试'));
          saveBtn.disabled = false;
        }
      };
      dlg.querySelector('#pc-rc-confirm-go').onclick = async () => {
        const goBtn = dlg.querySelector('#pc-rc-confirm-go');
        goBtn.disabled = true;
        goBtn.textContent = `正在生成完整剧本 (${list.length})…`;
        try {
          let firstSaved = null;
          for (const p of list) {
            const embedHiCreator = Boolean(selections.get(p.id));
            ensureDefaultMediaSpecs(p);
            const pkg = U.buildCompleteScriptPackage
              ? U.buildCompleteScriptPackage(p, { embedHiCreator })
              : { embedHiCreator, sliceSpec: p.sliceSpec, characterSpec: p.characterSpec, scriptTable: p.scriptTable, scriptPlan: null };
            p.embedHiCreator = pkg.embedHiCreator;
            p.sliceSpec = pkg.sliceSpec;
            p.characterSpec = pkg.characterSpec;
            p.audioTrackMode = pkg.audioTrackMode || 'continuous_full_track';
            p.scriptTable = pkg.scriptTable;
            p.scriptPlan = pkg.scriptPlan;
            if (pkg.rollArchitecture) p.rollArchitecture = pkg.rollArchitecture;
            if (pkg.beatSyncSpec) p.beatSyncSpec = pkg.beatSyncSpec;
            if (pkg.secondTimeline) p.secondTimeline = pkg.secondTimeline;
            p.queueStatus = 'processing';
            p.status = '剧本已重构';
            applyStepState(p, 'script');
            p.stepNote = `已完成全套剧本重构（${embedHiCreator ? '嵌入 hiCreator' : '不嵌入 hiCreator'} · ${pkg.scriptTable.length} 镜 · 整条音轨）`;
            if (!p.startedAt) p.startedAt = new Date().toISOString();
            const saved = await saveProject(p);
            if (!firstSaved) firstSaved = saved;
          }
          dlg.close();
          toast(`已完成 ${list.length} 条完整剧本重构并送入剧本加工厂`);
          if (opts.stayInBacklog !== true) {
            switchToScriptFactory('queue', firstSaved?.id || '');
          } else {
            renderAll();
          }
        } catch (err) {
          toast('重构失败：' + (err?.message || '请重试'));
          goBtn.disabled = false;
          goBtn.textContent = '确认重构并生成完整剧本 →';
        }
      };
    };

    renderDlg();
    if (!dlg.open) dlg.showModal();
  }

  let scriptViewerDialog = null;
  function ensureScriptPlanViewerDialog() {
    if (scriptViewerDialog) return scriptViewerDialog;
    scriptViewerDialog = document.createElement('dialog');
    scriptViewerDialog.id = 'pc-script-viewer-dialog';
    scriptViewerDialog.className = 'vp-dialog pc-script-viewer-dialog';
    document.body.append(scriptViewerDialog);
    return scriptViewerDialog;
  }

  function openScriptPlanViewerDialog(projectOrId) {
    const proj = typeof projectOrId === 'string'
      ? projects.find(p => p.id === projectOrId)
      : projectOrId;
    if (!proj) {
      toast('未找到对应剧本方案');
      return;
    }
    const dlg = ensureScriptPlanViewerDialog();

    const buildRenderData = p => {
      const hasSavedPlan = Boolean(p.scriptPlan && p.scriptPlan.fullVoiceover && Array.isArray(p.scriptTable) && p.scriptTable.length);
      const pkg = hasSavedPlan
        ? {
            embedHiCreator: p.embedHiCreator === true,
            sliceSpec: p.sliceSpec || U.computeSliceRule(30),
            characterSpec: p.characterSpec || { mode: 'single', lipSyncRule: '单人旁白限定嘴型' },
            scriptTable: p.scriptTable,
            scriptPlan: p.scriptPlan,
            rollArchitecture: p.rollArchitecture || (U.buildRollArchitectureSpec ? U.buildRollArchitectureSpec(p, p.scriptTable, p.secondTimeline) : null),
            beatSyncSpec: p.beatSyncSpec || (U.buildBeatSyncSpec ? U.buildBeatSyncSpec(p, p.secondTimeline) : null),
            secondTimeline: Array.isArray(p.secondTimeline) && p.secondTimeline.length
              ? p.secondTimeline
              : (U.buildPerSecondTimeline ? U.buildPerSecondTimeline(p, p.scriptTable) : [])
          }
        : (U.buildCompleteScriptPackage ? U.buildCompleteScriptPackage(p, { embedHiCreator: p.embedHiCreator }) : {});
      return { pkg, hasSavedPlan };
    };

    const renderViewer = () => {
      const { pkg } = buildRenderData(proj);
      const plan = pkg.scriptPlan || {};
      const rows = Array.isArray(pkg.scriptTable) ? pkg.scriptTable : [];
      const rollArch = pkg.rollArchitecture || {};
      const beatSpec = pkg.beatSyncSpec || {};
      const secTimeline = Array.isArray(pkg.secondTimeline) ? pkg.secondTimeline : [];
      const embedOn = pkg.embedHiCreator === true;
      const castLabel = pkg.characterSpec?.mode === 'dual' ? '双人对话嘴型' : '单人旁白限定嘴型';
      const sliceLabel = `${pkg.sliceSpec?.totalDurationSec || 30}s 总长 · ${pkg.sliceSpec?.sliceSec || 5}s/镜（≤15s硬上限）`;
      const isVideoOrDone = ['video', 'completed'].includes(describeProjectFactory(proj));

      dlg.innerHTML = `
        <div class="vp-dialog-head">
          <div class="pc-sv-title-block">
            <div class="pc-sv-badges">
              <span class="pc-sv-badge ${embedOn ? 'is-on' : 'is-off'}">${embedOn ? '🏷️ 嵌入 hiCreator（读作 Hi Creator）' : '🚫 不嵌入 hiCreator（纯净版）'}</span>
              <span class="pc-sv-badge">${esc(sliceLabel)}</span>
              <span class="pc-sv-badge">${esc(castLabel)}</span>
              <span class="pc-sv-badge">${esc(proj.bgmTrack?.title ? `🎵 ${proj.bgmTrack.title}` : '🎵 轻快纯器乐 BGM')}</span>
            </div>
            <h2>📖 完整剧本方案 · ${esc(proj.title || plan.theme || '')}</h2>
          </div>
          <div class="pc-sv-head-ops">
            <button type="button" class="pc-btn" id="pc-sv-toggle-hc">🔄 切换为「${embedOn ? '不嵌入' : '嵌入'} hiCreator」重算</button>
            <button type="button" class="secondary" id="pc-sv-close">关闭</button>
          </div>
        </div>

        <div class="pc-sv-body">
          <section class="pc-sv-section">
            <div class="pc-sv-sec-head">
              <h3>一、爆款拆解策略与植入方案</h3>
              <span class="pc-sv-sec-sub">${plan.reconstructedAt ? `方案更新于 ${esc(String(plan.reconstructedAt).slice(0, 16).replace('T', ' '))}` : '实时配套完整剧本方案'}</span>
            </div>
            <div class="pc-sv-strategy-grid">
              <div><span>核心选题</span><strong>${esc(plan.theme || proj.title || '')}</strong></div>
              <div><span>钩子与音轨策略</span><p>${esc(plan.hookStrategy || '')}</p></div>
              <div><span>hiCreator 植入策略</span><p>${esc(plan.hiCreatorPlan || '')}</p></div>
            </div>
          </section>

          <section class="pc-sv-section">
            <div class="pc-sv-sec-head">
              <h3>二、完整连贯口播定稿（整条音轨一次直出）</h3>
              <button type="button" class="pc-btn" id="pc-sv-copy-vo">📋 复制完整口播</button>
            </div>
            <pre class="pc-sv-voiceover">${esc(plan.fullVoiceover || rows.map(r => r.line).filter(Boolean).join('\n'))}</pre>
          </section>

          <section class="pc-sv-section">
            <div class="pc-sv-sec-head">
              <h3>三、6 板块分镜拆解方案（${rows.length} 镜）</h3>
              <button type="button" class="pc-btn" id="pc-sv-open-editor">📝 去6板块表格精细编辑</button>
            </div>
            <div class="pc-sv-shots">
              ${rows.map((r, idx) => `
                <div class="pc-sv-shot-card">
                  <div class="pc-sv-shot-top">
                    <strong>${esc(r.shotNo || `S${String(idx + 1).padStart(2, '0')}`)}</strong>
                    <span>${esc(r.duration || '')}</span>
                    <span>每3s采样：${esc(r.sampleTimeSec || '0s')}</span>
                    <span>${esc(r.frameRatioDesc || r.shotScale || '')}</span>
                  </div>
                  <div class="pc-sv-shot-grid">
                    <div><span>画面描述</span><p>${esc(r.sceneDesc || '')}</p></div>
                    <div><span>口播与嘴型（${esc(r.speakerRole || '单人旁白')}）</span><p>${esc(r.line || '')}</p></div>
                    <div><span>音乐音效</span><p>${esc(r.musicCue || '')}</p></div>
                    <div><span>UI 由上及下动效</span><p>${esc(r.uiMotionDesc || r.motionDesc || '')}</p></div>
                  </div>
                </div>
              `).join('')}
            </div>
          </section>

          <section class="pc-sv-section">
            <div class="pc-sv-sec-head">
              <h3>四、剪映多轨 A-F Roll + 鼓点节奏卡点 &amp; 逐秒脚本（1s 精度 · 共 ${secTimeline.length}s）</h3>
              <span class="pc-sv-sec-sub">${esc(String(beatSpec.bpm || 120))} BPM · ${esc(rollArch.tokenBudget?.summary || '1fps 接触表省 85% Token')}</span>
            </div>
            <div class="pc-sv-strategy-grid">
              <div><span>6 视觉轨 + 3 音轨</span><p>A-Roll 主画布 / B-Roll 图片轮播 / C-Roll 文字入出 / D-Roll 特效转场 / E-Roll 布局 / F-Roll 调色 · VO+BGM 全片贯穿 + SFX 节点触发</p></div>
              <div><span>强拍卡点秒点</span><p>${esc((beatSpec.downbeats || []).slice(0, 12).map(t => `${Number(t).toFixed(2)}s`).join(' · ') || '0.00s 起拍对齐')}</p></div>
            </div>
            <div class="sls-timeline-wrap" style="margin-top:8px;">
              <table class="sls-timeline-table">
                <thead>
                  <tr><th>秒数</th><th>镜号</th><th>鼓点卡点</th><th>画面元素</th><th>C-Roll 文字进/出</th><th>SFX 节点音效</th><th>核心动作</th></tr>
                </thead>
                <tbody>
                  ${secTimeline.slice(0, 12).map(t => `
                    <tr>
                      <td><strong>${esc(t.timeRange)}</strong></td>
                      <td>${esc(t.shotNo)}</td>
                      <td>${esc(t.beatCue || '')}</td>
                      <td>${esc(t.visualElements || '')}</td>
                      <td>${esc(t.cRoll || '')}</td>
                      <td>${esc(t.audioSFX || '')}</td>
                      <td>${esc(t.actionNote || '')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </section>

          <section class="pc-sv-section">
            <div class="pc-sv-sec-head">
              <h3>五、9:16 封面设计 & 双端发布文案配套</h3>
              <button type="button" class="pc-btn" id="pc-sv-copy-pub">📋 复制标题标签与评论</button>
            </div>
            <div class="pc-sv-strategy-grid">
              <div><span>封面主标 / 副标</span><strong>${esc(plan.coverSpec?.headline || '')}${plan.coverSpec?.subline ? ` · ${esc(plan.coverSpec.subline)}` : ''}</strong><p>${esc(plan.coverSpec?.style || '')}</p></div>
              <div><span>抖音标题</span><p>${esc(plan.publishCopy?.douyinTitle || '')}</p></div>
              <div><span>小红书标题</span><p>${esc(plan.publishCopy?.xhsTitle || '')}</p></div>
              <div><span>标签与置顶评论</span><p>${esc((plan.publishCopy?.tags || []).join(' '))}<br>置顶评论：${esc(plan.publishCopy?.pinnedComment || '')}</p></div>
            </div>
          </section>
        </div>

        <div class="pc-sv-foot">
          <button type="button" class="pc-btn" id="pc-sv-export-csv">📥 导出 6板块+多轨 Excel</button>
          <button type="button" class="pc-btn" id="pc-sv-export-per-sec-csv">⏱️ 导出逐秒多轨 CSV</button>
          <button type="button" class="pc-btn" id="pc-sv-copy-md">📋 复制完整 Markdown 方案</button>
          <div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap;">
            ${isVideoOrDone
              ? `<button type="button" class="pc-btn primary" id="pc-sv-save-sync">💾 保存当前剧本方案</button>`
              : `<button type="button" class="pc-btn primary" id="pc-sv-ship-video">▶ 定稿并放入视频加工厂 →</button>`}
          </div>
        </div>
      `;

      dlg.querySelector('#pc-sv-close').onclick = () => dlg.close();
      dlg.querySelector('#pc-sv-toggle-hc').onclick = async () => {
        const nextVal = !embedOn;
        ensureDefaultMediaSpecs(proj);
        const rebuilt = U.buildCompleteScriptPackage
          ? U.buildCompleteScriptPackage(proj, { embedHiCreator: nextVal })
          : { embedHiCreator: nextVal };
        proj.embedHiCreator = rebuilt.embedHiCreator;
        if (rebuilt.sliceSpec) proj.sliceSpec = rebuilt.sliceSpec;
        if (rebuilt.characterSpec) proj.characterSpec = rebuilt.characterSpec;
        if (rebuilt.scriptTable) proj.scriptTable = rebuilt.scriptTable;
        if (rebuilt.scriptPlan) proj.scriptPlan = rebuilt.scriptPlan;
        if (rebuilt.rollArchitecture) proj.rollArchitecture = rebuilt.rollArchitecture;
        if (rebuilt.beatSyncSpec) proj.beatSyncSpec = rebuilt.beatSyncSpec;
        if (rebuilt.secondTimeline) proj.secondTimeline = rebuilt.secondTimeline;
        await saveProject(proj, `已重算完整剧本（${nextVal ? '嵌入 hiCreator' : '不嵌入 hiCreator'}）`);
        renderViewer();
      };
      dlg.querySelector('#pc-sv-copy-vo').onclick = async () => {
        const text = plan.fullVoiceover || rows.map(r => r.line).filter(Boolean).join('\n');
        await navigator.clipboard?.writeText(text).catch(() => {});
        toast('已复制完整连贯口播词');
      };
      dlg.querySelector('#pc-sv-copy-pub').onclick = async () => {
        const pub = [
          `抖音标题：${plan.publishCopy?.douyinTitle || ''}`,
          `小红书标题：${plan.publishCopy?.xhsTitle || ''}`,
          `标签：${(plan.publishCopy?.tags || []).join(' ')}`,
          `置顶评论：${plan.publishCopy?.pinnedComment || ''}`
        ].join('\n');
        await navigator.clipboard?.writeText(pub).catch(() => {});
        toast('已复制发布标题、标签与置顶评论');
      };
      dlg.querySelector('#pc-sv-open-editor').onclick = () => {
        if (!proj.scriptPlan && pkg.scriptPlan) proj.scriptPlan = pkg.scriptPlan;
        if ((!Array.isArray(proj.scriptTable) || !proj.scriptTable.length) && Array.isArray(pkg.scriptTable)) {
          proj.scriptTable = pkg.scriptTable;
        }
        dlg.close();
        openScriptEditor(proj.id);
      };
      dlg.querySelector('#pc-sv-export-csv').onclick = () => {
        const tempProj = { ...proj, scriptTable: rows, sliceSpec: pkg.sliceSpec, characterSpec: pkg.characterSpec, secondTimeline: secTimeline, beatSyncSpec: beatSpec, rollArchitecture: rollArch };
        exportProjectScriptCsv(tempProj);
      };
      dlg.querySelector('#pc-sv-export-per-sec-csv').onclick = () => {
        const tempProj = { ...proj, scriptTable: rows, sliceSpec: pkg.sliceSpec, characterSpec: pkg.characterSpec, secondTimeline: secTimeline, beatSyncSpec: beatSpec, rollArchitecture: rollArch };
        exportProjectPerSecondCsv(tempProj);
      };
      dlg.querySelector('#pc-sv-copy-md').onclick = async () => {
        const md = U.buildScriptPlanMarkdown
          ? U.buildScriptPlanMarkdown({ ...proj, embedHiCreator: embedOn, scriptTable: rows, scriptPlan: plan, sliceSpec: pkg.sliceSpec, characterSpec: pkg.characterSpec, secondTimeline: secTimeline, beatSyncSpec: beatSpec, rollArchitecture: rollArch })
          : (plan.fullVoiceover || '');
        await navigator.clipboard?.writeText(md).catch(() => {});
        toast('已复制完整 Markdown 剧本方案');
      };
      dlg.querySelector('#pc-sv-save-sync')?.addEventListener('click', async () => {
        proj.embedHiCreator = embedOn;
        proj.sliceSpec = pkg.sliceSpec;
        proj.characterSpec = pkg.characterSpec;
        proj.scriptTable = rows;
        proj.scriptPlan = plan;
        await saveProject(proj, `已保存完整剧本方案：${proj.title}`);
        dlg.close();
      });
      dlg.querySelector('#pc-sv-ship-video')?.addEventListener('click', async () => {
        proj.embedHiCreator = embedOn;
        proj.sliceSpec = pkg.sliceSpec;
        proj.characterSpec = pkg.characterSpec;
        proj.scriptTable = rows;
        proj.scriptPlan = plan;
        dlg.close();
        await sendProjectToVideoFactory(proj, { fromScript: true, copyCmd: true });
      });
    };

    renderViewer();
    if (!dlg.open) dlg.showModal();
  }

  function renderContentLifecycleBarHtml(activeView = 'processing-backlog') {
    const lc = U.summarizeContentLifecycle
      ? U.summarizeContentLifecycle(projects, videos)
      : { backlogTotal: 0, curatedSA: 0, scriptActive: 0, scriptHandoffReady: 0, scriptPreserved: 0, videoActive: 0, videoCompleted: 0, samplePending: 0, sampleApproved: 0, publishScheduled: 0, published: 0, avgCompletenessPct: 0 };
    const stages = [
      { view: 'data', step: '① 爆款选片', count: 'S/A 立项', sub: `完整度均值 ${lc.avgCompletenessPct}%` },
      { view: 'processing-backlog', step: '② 待选立项池', count: `${lc.backlogTotal} 条`, sub: `已立项 S/A ${lc.curatedSA}` },
      { view: 'script-factory', step: '③ 剧本加工', count: `${lc.scriptActive + lc.scriptHandoffReady + lc.scriptPreserved} 条`, sub: `保留 ${lc.scriptPreserved} · 定稿 ${lc.scriptHandoffReady}` },
      { view: 'processing-center', step: '④ 视频出片', count: `${lc.videoActive} 在制`, sub: `已出片 ${lc.videoCompleted}` },
      { view: 'video-preview', step: '⑤ 样片审核', count: `${lc.samplePending} 待审`, sub: `已通过 ${lc.sampleApproved}` },
      { view: 'sample-review', step: '⑥ 成片待发布', count: `${lc.sampleApproved} 待排`, sub: `改稿 ${lc.sampleRevision || 0}` },
      { view: 'publish-schedule', step: '⑦ 排期发布', count: `${lc.publishScheduled} 待发`, sub: `已发布 ${lc.published}` }
    ];
    return `
      <div class="pc-lifecycle-bar" role="navigation" aria-label="内容开发 7 步全链路">
        ${stages.map(st => `
          <button type="button" class="pc-lifecycle-node ${activeView === st.view ? 'is-active' : ''}" data-pc-jump-view="${esc(st.view)}">
            <span class="pc-lifecycle-title">${esc(st.step)}</span>
            <strong class="pc-lifecycle-count">${esc(st.count)}</strong>
            <small class="pc-lifecycle-sub">${esc(st.sub)}</small>
          </button>
        `).join('')}
      </div>
    `;
  }

  let selectionBriefDialog = null;
  function ensureSelectionBriefDialog() {
    if (selectionBriefDialog) return selectionBriefDialog;
    selectionBriefDialog = document.createElement('dialog');
    selectionBriefDialog.id = 'pc-selection-brief-dialog';
    selectionBriefDialog.className = 'vp-dialog pc-bh-dialog';
    document.body.append(selectionBriefDialog);
    return selectionBriefDialog;
  }

  function openSelectionBriefDialog(pid) {
    const proj = projects.find(p => p.id === pid);
    if (!proj) return;
    const dlg = ensureSelectionBriefDialog();
    const brief = U.normalizeSelectionBrief ? U.normalizeSelectionBrief(proj.selectionBrief, proj) : {};
    const seriesPresets = Array.isArray(U.CONTENT_SERIES_PRESETS) ? U.CONTENT_SERIES_PRESETS : [];
    const tierOptions = Array.isArray(U.SELECTION_TIERS) ? U.SELECTION_TIERS : [];
    const decisionOptions = Array.isArray(U.SELECTION_DECISIONS) ? U.SELECTION_DECISIONS : [];
    const videosById = new Map((Array.isArray(videos) ? videos : []).filter(v => v?.id).map(v => [v.id, v]));
    const comp = U.evaluateContentCompleteness ? U.evaluateContentCompleteness(proj, videosById) : { doneCount: 0, total: 5, pct: 0, missingLabels: [] };
    const embedVal = proj.embedHiCreator === true ? 'true' : (proj.embedHiCreator === false ? 'false' : 'unset');

    dlg.innerHTML = `
      <div class="vp-dialog-head">
        <div>
          <h2>🎯 精细化选片立项卡</h2>
          <p class="pc-rc-sub">完整度 ${comp.doneCount}/${comp.total}（${comp.pct}%）${comp.missingLabels.length ? ` · 待补：${esc(comp.missingLabels.join(' / '))}` : ' · 全链路齐全'}</p>
        </div>
        <button type="button" class="secondary" id="pc-sb-close">关闭</button>
      </div>
      <form id="pc-sb-form" class="pc-bh-body">
        <div class="pc-bh-meta">
          <strong>${esc(proj.title)}</strong>
          <div class="pc-bh-meta-sub">
            <span>ID: <code>${esc(proj.id)}</code></span>
            <span>阶段: ${esc(U.PHASE_LABELS?.[U.deriveWorkflowPhase(proj)] || proj.status || '待处理')}</span>
            <span>剧本镜头: ${Array.isArray(proj.scriptTable) ? proj.scriptTable.length : 0} 镜</span>
          </div>
        </div>
        <div class="pc-bh-row">
          <label class="pc-bh-field">内容系列归属
            <select id="pc-sb-series">
              <option value="">未分配系列</option>
              ${seriesPresets.map(s => `<option value="${esc(s.key)}" ${brief.series === s.key ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
            </select>
          </label>
          <label class="pc-bh-field">选片评级（S/A 可进排产）
            <select id="pc-sb-tier">
              ${tierOptions.map(t => `<option value="${esc(t.key)}" ${brief.tier === t.key ? 'selected' : ''}>${esc(t.label)} · ${esc(t.desc)}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="pc-bh-row">
          <label class="pc-bh-field">立项结论
            <select id="pc-sb-decision">
              ${decisionOptions.map(d => `<option value="${esc(d.key)}" ${brief.decision === d.key ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}
            </select>
          </label>
          <label class="pc-bh-field">hiCreator 植入策略
            <select id="pc-sb-hc">
              <option value="true" ${embedVal === 'true' ? 'selected' : ''}>🏷️ 嵌入 hiCreator（口播读 Hi Creator）</option>
              <option value="false" ${embedVal === 'false' ? 'selected' : ''}>🚫 不嵌入 hiCreator（纯内容）</option>
              <option value="unset" ${embedVal === 'unset' ? 'selected' : ''}>❔ 待定</option>
            </select>
          </label>
        </div>
        <label class="pc-bh-field">爆款复用点 / 钩子拆解（为什么选它）
          <input id="pc-sb-hook" maxlength="200" value="${esc(brief.hookAngle || '')}" placeholder="例如：前 3 秒痛点对比强、评论区高意向询盘、适配系列3暗黑口播">
        </label>
        <label class="pc-bh-field">目标受众与转化承接
          <input id="pc-sb-audience" maxlength="120" value="${esc(brief.targetAudience || '')}" placeholder="例如：出海独立站/TikTok Shop 卖家 · 评论区领建联模板">
        </label>
        <label class="pc-bh-field">选片评估备注
          <textarea id="pc-sb-note" rows="3" maxlength="400" placeholder="记录视觉节奏要求、是否需要真人口播/猫狗拟人等精细化要求">${esc(brief.selectionNote || '')}</textarea>
        </label>
        <div class="pc-rc-foot">
          <button type="button" class="pc-btn" id="pc-sb-cancel">取消</button>
          <button type="submit" class="pc-btn primary" id="pc-sb-save">保存选片立项卡</button>
        </div>
      </form>
    `;

    dlg.querySelector('#pc-sb-close').onclick = () => dlg.close();
    dlg.querySelector('#pc-sb-cancel').onclick = () => dlg.close();
    dlg.querySelector('#pc-sb-form').onsubmit = async e => {
      e.preventDefault();
      const saveBtn = dlg.querySelector('#pc-sb-save');
      saveBtn.disabled = true;
      const hcSel = dlg.querySelector('#pc-sb-hc').value;
      const nextBrief = {
        series: dlg.querySelector('#pc-sb-series').value,
        tier: dlg.querySelector('#pc-sb-tier').value,
        decision: dlg.querySelector('#pc-sb-decision').value,
        hookAngle: dlg.querySelector('#pc-sb-hook').value.trim(),
        targetAudience: dlg.querySelector('#pc-sb-audience').value.trim(),
        selectionNote: dlg.querySelector('#pc-sb-note').value.trim(),
        reviewedAt: new Date().toISOString()
      };
      proj.selectionBrief = nextBrief;
      proj.embedHiCreator = hcSel === 'true' ? true : (hcSel === 'false' ? false : null);
      if (nextBrief.decision === 'preserve_script' && (Array.isArray(proj.scriptTable) && proj.scriptTable.length >= 6 || proj.gates?.scriptApproved)) {
        proj.queueStatus = 'paused';
        proj.status = '已暂停·剧本已保留';
        proj.lastLog = '已按精细化选片归入剧本保留库，待后续人工立项进出片';
      } else if (nextBrief.decision === 'hold' && U.deriveQueueStatus(proj) === 'queued') {
        proj.queueStatus = 'paused';
        proj.status = '已关停·待精细化选片';
      }
      try {
        await saveProject(proj, `已保存精细化选片立项卡：${proj.title}`);
        dlg.close();
      } catch (err) {
        toast('保存失败：' + (err?.message || '请重试'));
        saveBtn.disabled = false;
      }
    };
    if (!dlg.open) dlg.showModal();
  }

  function renderBacklog() {
    if (!backlogRoot || backlogRoot.hidden) return;
    const prevFocus = document.activeElement?.id === 'pb-search-input';
    const selStart = prevFocus ? document.activeElement.selectionStart : null;
    const selEnd = prevFocus ? document.activeElement.selectionEnd : null;

    const { backlog } = U.partitionFactories(projects);
    const scheduleLimit = U.BACKLOG_SCHEDULE_LIMIT || 20;
    const sched = U.partitionBacklogSchedule
      ? U.partitionBacklogSchedule(projects, scheduleLimit)
      : { limit: scheduleLimit, activeWindow: backlog.slice(0, scheduleLimit), reservePool: backlog.slice(scheduleLimit), scheduledCount: Math.min(backlog.length, scheduleLimit), reserveCount: Math.max(0, backlog.length - scheduleLimit) };
    const schedCap = U.computeScheduleWindowCapacity
      ? U.computeScheduleWindowCapacity(projects, scheduleLimit)
      : { limit: scheduleLimit, inFlightCount: 0, remainingScheduleSlots: scheduleLimit, canScheduleCount: sched.scheduledCount };
    const sfCap = U.summarizeScriptFactoryConcurrency
      ? U.summarizeScriptFactoryConcurrency(projects, scriptMaxConcurrency)
      : { activeCount: 0, maxConcurrency: scriptMaxConcurrency, availableSlots: scriptMaxConcurrency };
    const backlogRankById = new Map(backlog.map((p, i) => [p.id, i]));
    const summary = U.summarizePipeline(projects, maxConcurrency);
    const dateCounts = new Map();
    for (const p of backlog) {
      const d = p.workDate || '未标日期';
      dateCounts.set(d, (dateCounts.get(d) || 0) + 1);
    }
    const backlogDates = [...dateCounts.keys()].sort((a, b) => b.localeCompare(a));

    const ctx = getVisualContext();
    const videosById = new Map((Array.isArray(videos) ? videos : []).filter(v => v?.id).map(v => [v.id, v]));
    const seriesPresets = Array.isArray(U.CONTENT_SERIES_PRESETS) ? U.CONTENT_SERIES_PRESETS : [];
    const seriesLabelMap = new Map(seriesPresets.map(s => [s.key, s.label]));
    const q = backlogQuery.trim().toLowerCase();
    const filtered = backlog.filter(p => {
      const qs = U.deriveQueueStatus(p);
      const tt = U.deriveTaskType ? U.deriveTaskType(p) : 'video';
      const rank = backlogRankById.get(p.id) ?? 999;
      const brief = U.normalizeSelectionBrief ? U.normalizeSelectionBrief(p.selectionBrief, p) : { tier: '', series: '' };
      if (backlogWindowFilter === 'top20' && rank >= scheduleLimit) return false;
      if (backlogWindowFilter === 'reserve' && rank < scheduleLimit) return false;
      if (backlogFilter && qs !== backlogFilter) return false;
      if (backlogTypeFilter && tt !== backlogTypeFilter) return false;
      if (backlogTierFilter === 'SA' && brief.tier !== 'S' && brief.tier !== 'A') return false;
      else if (backlogTierFilter === 'unrated' && brief.tier) return false;
      else if (backlogTierFilter && !['SA', 'unrated'].includes(backlogTierFilter) && brief.tier !== backlogTierFilter) return false;
      if (backlogSeriesFilter && brief.series !== backlogSeriesFilter) return false;
      if (backlogDateFilter && (p.workDate || '未标日期') !== backlogDateFilter) return false;
      if (q) {
        const hay = [p.id, p.title, p.groupName, p.sourcePlatform, p.sourceAuthor, p.claimedAlias, p.claimedConvTitle, brief.hookAngle, brief.selectionNote].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const saEligible = backlog.filter(p => {
      const brief = U.normalizeSelectionBrief ? U.normalizeSelectionBrief(p.selectionBrief, p) : { tier: '' };
      return U.deriveQueueStatus(p) === 'queued' && (brief.tier === 'S' || brief.tier === 'A');
    });

    backlogRoot.innerHTML = `
      <div class="pc-shell">
        ${renderContentLifecycleBarHtml('processing-backlog')}
        <div class="pc-mode-bar">
          <div class="pb-head-left">
            <span class="pc-count-pill">待选池 ${backlog.length} 条</span>
            <span class="pc-count-pill is-schedule" title="仅推进经过 S/A 精细化评级立项的选题">已立项 S/A ${saEligible.length} 条 · 排期窗口 ${sched.scheduledCount}/${scheduleLimit}</span>
            <span class="pc-conc-pill ${sfCap.isOverCapacity ? 'is-over' : ''}" title="剧本加工厂并发上限 5 条">剧本并发 ${sfCap.activeCount}/${sfCap.maxConcurrency}</span>
            <span class="pc-conc-pill ${summary.isOverCapacity ? 'is-over' : ''}">视频并发 ${summary.activeConcurrency}/${summary.maxConcurrency}</span>
          </div>
          <div class="pc-top-controls">
            <button type="button" class="pc-btn" id="pb-refresh-btn">${loading ? '载入中…' : '刷新'}</button>
            <button type="button" class="pc-btn" id="pb-import-btn">导入</button>
            <button type="button" class="pc-btn" id="pb-add-graphic-btn">+ 图文</button>
            <button type="button" class="pc-btn" id="pb-add-btn">+ 视频</button>
            <button type="button" class="pc-btn primary" id="pb-reconstruct-all-btn" ${saEligible.length ? '' : 'disabled'} title="${saEligible.length ? '按剧本并发空位推送已评定 S/A 的立项选题' : '请先通过「🎯 选片立项」评定 S/A 级后再推送，告别无评估批量生产'}">🎯 推送已立项 S/A 剧本 (${Math.min(saEligible.length, Math.max(1, sfCap.availableSlots || saEligible.length))})</button>
          </div>
        </div>
        <div class="pc-cluster-strip-host">${renderRunnerStripHtml()}</div>

        <div class="pb-window-strip" role="group" aria-label="排期窗口分段筛选">
          <button type="button" class="pb-date-pill" aria-pressed="${backlogWindowFilter === ''}" data-pb-window="">全部排队 (${backlog.length})</button>
          <button type="button" class="pb-date-pill" aria-pressed="${backlogWindowFilter === 'top20'}" data-pb-window="top20">🔥 本期排期 1-${scheduleLimit} (${sched.scheduledCount})</button>
          <button type="button" class="pb-date-pill" aria-pressed="${backlogWindowFilter === 'reserve'}" data-pb-window="reserve">⏳ 候补递进 #${scheduleLimit + 1}+ (${sched.reserveCount})</button>
          <span class="pb-window-note">在制/待审 ${schedCap.inFlightCount}/${scheduleLimit} · 仅排发 1–20，消化 1 条自动递进补位 1 条</span>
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
          <select id="pb-type-filter" aria-label="筛选任务类型">
            <option value="">全部类型 (${backlog.length})</option>
            <option value="video" ${backlogTypeFilter === 'video' ? 'selected' : ''}>🎬 视频任务 (${backlog.filter(x => (U.deriveTaskType ? U.deriveTaskType(x) : 'video') === 'video').length})</option>
            <option value="graphic" ${backlogTypeFilter === 'graphic' ? 'selected' : ''}>🖼️ 图文任务 (${backlog.filter(x => (U.deriveTaskType ? U.deriveTaskType(x) : 'video') === 'graphic').length})</option>
          </select>
          <select id="pb-status-filter" aria-label="筛选状态">
            <option value="">全部状态 (${backlog.length})</option>
            <option value="queued" ${backlogFilter === 'queued' ? 'selected' : ''}>排队中</option>
            <option value="paused" ${backlogFilter === 'paused' ? 'selected' : ''}>已暂停</option>
          </select>
          <select id="pb-tier-filter" aria-label="筛选选片评级">
            <option value="">全部评级</option>
            <option value="SA" ${backlogTierFilter === 'SA' ? 'selected' : ''}>⭐ S/A 已立项</option>
            <option value="S" ${backlogTierFilter === 'S' ? 'selected' : ''}>S 必做标杆</option>
            <option value="A" ${backlogTierFilter === 'A' ? 'selected' : ''}>A 优选排产</option>
            <option value="B" ${backlogTierFilter === 'B' ? 'selected' : ''}>B 备选观察</option>
            <option value="unrated" ${backlogTierFilter === 'unrated' ? 'selected' : ''}>未评级</option>
          </select>
          <select id="pb-series-filter" aria-label="筛选内容系列">
            <option value="">全部内容系列</option>
            ${seriesPresets.map(s => `<option value="${esc(s.key)}" ${backlogSeriesFilter === s.key ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
          </select>
          <input type="search" id="pb-search-input" value="${esc(backlogQuery)}" placeholder="搜索标题、来源平台或钩子…">
        </div>

        <div class="pb-card-grid" aria-label="待加工卡片列表（支持拖拽排序）">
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
              ? `<img src="${esc(vis.coverUrl)}" alt="${esc(parsed.cleanTitle)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="if(this.naturalWidth>this.naturalHeight*1.05){this.classList.add('is-landscape');if(this.parentElement)this.parentElement.classList.add('is-landscape');}" onerror="this.style.display='none';this.nextElementSibling.hidden=false;">${posterHtml.replace('<div class="pb-poster">', '<div class="pb-poster" hidden>')}`
              : posterHtml;

            const coverWrap = p.sourceUrl
              ? `<a class="pb-cover" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer" title="新标签页打开原作链接">${coverInner}</a>`
              : `<button type="button" class="pb-cover pb-cover-btn" data-pb-to-script="${esc(p.id)}" title="放入剧本加工">${coverInner}</button>`;

            const titleNode = p.sourceUrl
              ? `<a class="pb-card-title-link" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer"><h3 class="pb-card-title">${esc(parsed.cleanTitle)}</h3></a>`
              : `<h3 class="pb-card-title">${esc(parsed.cleanTitle)}</h3>`;

            const subMeta = [p.sourcePlatform, p.sourceAuthor].filter(Boolean).join(' · ') || [p.groupName, p.workDate].filter(Boolean).join(' · ');
            const projEst = estimateProjectCredits(p);
            const tt = U.deriveTaskType ? U.deriveTaskType(p) : 'video';
            const ownerTag = p.claimedBy
              ? `🤖 ${getRunnerDisplayName(p.claimedBy)}`
              : (p.targetRunnerId ? `📌 指定 ${getRunnerDisplayName(p.targetRunnerId)}` : '');
            const sliceRule = U.computeSliceRule ? U.computeSliceRule(p?.sliceSpec?.totalDurationSec || 30) : { sliceSec: 5 };
            const shotCount = Array.isArray(p.scriptTable) ? p.scriptTable.length : 0;
            const scriptBadge = tt === 'graphic'
              ? `小红书图文 ${p.graphicMeta?.variantCount || 3} 版 · 3:4`
              : (shotCount
                ? `已备 ${shotCount} 镜框架 · ${p.sliceSpec?.sliceSec || sliceRule.sliceSec}s切片`
                : `待分流 · ${sliceRule.sliceSec}s切片 · 整条音轨`);

            const absRank = backlogRankById.has(p.id) ? backlogRankById.get(p.id) : idx;
            const inTopWindow = absRank < scheduleLimit;
            const brief = U.normalizeSelectionBrief ? U.normalizeSelectionBrief(p.selectionBrief, p) : { tier: '', series: '' };
            const comp = U.evaluateContentCompleteness ? U.evaluateContentCompleteness(p, videosById) : { doneCount: 0, total: 5 };
            const seriesText = brief.series ? (seriesLabelMap.get(brief.series) || brief.series).split('·')[0].trim() : '未定系列';
            const tierBadge = brief.tier
              ? `<span class="pc-tier-pill is-${esc(brief.tier.toLowerCase())}">${esc(brief.tier)}级</span>`
              : `<span class="pc-tier-pill is-none">未评级</span>`;
            return `
              <article class="pb-card ${inTopWindow ? 'is-top20' : 'is-reserve'}" draggable="true" data-project-id="${esc(p.id)}" data-qstatus="${esc(qs)}" data-task-type="${esc(tt)}">
                <div class="pb-media-wrap">
                  ${coverWrap}
                  <div class="pb-overlay-top">
                    <span class="pc-order-no">#${String(absRank + 1).padStart(2, '0')} <span class="pc-type-badge is-${esc(tt)}">${tt === 'graphic' ? '🖼️ 图文' : '🎬 视频'}</span></span>
                    <span class="pc-status-pill" data-qstatus="${esc(qs)}">${qs === 'paused' ? '已暂停' : (inTopWindow ? `排期 ${absRank + 1}/${scheduleLimit}` : '候补递进')}</span>
                  </div>
                  <div class="pb-overlay-bottom">${metricBadge}<span class="pb-drag-hint" title="支持拖拽排序">⠿ 拖动</span></div>
                </div>
                <div class="pb-card-body">
                  ${titleNode}
                  ${subMeta ? `<div class="pb-card-sub">${esc(subMeta)}</div>` : ''}
                  ${ownerTag ? `<div class="pb-card-sub">${esc(ownerTag)}</div>` : ''}
                  <div class="pc-selection-row">${tierBadge}<span class="pc-series-pill">${esc(seriesText)}</span><span class="pc-comp-pill">完整度 ${comp.doneCount}/${comp.total}</span></div>
                  <div class="pc-card-est">${esc(scriptBadge)}</div>
                  <div class="pc-hc-card-row">${renderEmbedHcPill(p)}</div>
                  ${(tt !== 'graphic' || projEst.mode === 'actual') ? `<div class="pc-card-est ${projEst.mode === 'actual' ? 'is-actual' : ''}" title="${esc(projEst.detail)}">${esc(projEst.shortBadge)}</div>` : ''}
                </div>
                <div class="pb-card-foot">
                  ${inTopWindow
                    ? `<button type="button" class="pc-btn primary pb-start-btn" data-pb-to-script="${esc(p.id)}">${tt === 'graphic' ? '▶ 放入文案加工' : '▶ 放入剧本加工'}</button>`
                    : `<button type="button" class="pc-btn pb-start-btn" data-pb-promote="${esc(p.id)}">↑ 升入 Top ${scheduleLimit} 排期</button>`}
                  <div class="pb-foot-split">
                    <button type="button" class="pc-btn" data-pb-select-brief="${esc(p.id)}">🎯 选片立项</button>
                    <button type="button" class="pc-btn pb-video-btn" data-pb-to-video="${esc(p.id)}">${tt === 'graphic' ? '🖼️ 放入出图' : '🎬 进视频'}</button>
                  </div>
                  <div class="pb-foot-split">
                    <button type="button" class="pc-btn" data-sf-view-script="${esc(p.id)}">📖 查看剧本</button>
                    <button type="button" class="pc-btn danger pb-del-btn" data-pc-delete="${esc(p.id)}">移出</button>
                  </div>
                </div>
              </article>
            `;
          }).join('') : `<div class="empty pb-empty">${loaded ? '当前待加工库为空，请到「爆款素材榜」挑选要做的 AI 视频点击「+ 放入待加工库」。' : '正在载入待加工库…'}</div>`}
        </div>
      </div>
    `;

    backlogRoot.querySelector('#pb-refresh-btn').onclick = () => void loadProjects(true);
    backlogRoot.querySelector('#pb-import-btn').onclick = () => void importReferencePosts();
    backlogRoot.querySelector('#pb-add-graphic-btn')?.addEventListener('click', () => openGraphicTaskDialog());
    backlogRoot.querySelector('#pb-add-btn').onclick = () => {
      const { addDialog } = ensureDialogs();
      const destSel = addDialog.querySelector('#pc-in-dest');
      if (destSel) destSel.value = 'backlog';
      addDialog.showModal();
    };
    backlogRoot.querySelector('#pb-reconstruct-all-btn')?.addEventListener('click', () => {
      if (!saEligible.length) {
        toast('请先通过「🎯 选片立项」评定 S/A 级后再推送剧本');
        return;
      }
      openReconstructConfirmDialog(saEligible, { mode: 'bulk', destination: 'script' });
    });
    backlogRoot.querySelectorAll('[data-pb-window]').forEach(btn => {
      btn.onclick = () => {
        backlogWindowFilter = btn.dataset.pbWindow || '';
        renderBacklog();
      };
    });
    backlogRoot.querySelectorAll('[data-pb-promote]').forEach(btn => {
      btn.onclick = () => void promoteBacklogToTopWindow(btn.dataset.pbPromote);
    });
    backlogRoot.querySelectorAll('[data-pb-date]').forEach(btn => {
      btn.onclick = () => {
        const next = btn.dataset.pbDate;
        backlogDateFilter = backlogDateFilter === next ? '' : next;
        renderBacklog();
      };
    });
    backlogRoot.querySelector('#pb-type-filter')?.addEventListener('change', e => { backlogTypeFilter = e.target.value; renderBacklog(); });
    backlogRoot.querySelector('#pb-status-filter').onchange = e => { backlogFilter = e.target.value; renderBacklog(); };
    backlogRoot.querySelector('#pb-tier-filter')?.addEventListener('change', e => { backlogTierFilter = e.target.value; renderBacklog(); });
    backlogRoot.querySelector('#pb-series-filter')?.addEventListener('change', e => { backlogSeriesFilter = e.target.value; renderBacklog(); });
    backlogRoot.querySelector('#pb-search-input').oninput = e => { backlogQuery = e.target.value; renderBacklog(); };
    backlogRoot.querySelectorAll('[data-pb-select-brief]').forEach(btn => {
      btn.onclick = () => openSelectionBriefDialog(btn.dataset.pbSelectBrief);
    });
    backlogRoot.querySelectorAll('[data-pc-jump-view]').forEach(btn => {
      btn.onclick = () => document.querySelector(`.nav[data-view="${btn.dataset.pcJumpView}"]`)?.click();
    });

    backlogRoot.querySelectorAll('[data-pb-to-script]').forEach(btn => {
      btn.onclick = () => {
        const proj = projects.find(p => p.id === btn.dataset.pbToScript);
        if (proj) openReconstructConfirmDialog([proj], { mode: 'single', destination: 'script' });
      };
    });
    backlogRoot.querySelectorAll('[data-pb-toggle-hc]').forEach(btn => {
      btn.onclick = () => void toggleProjectEmbedHiCreator(projects.find(p => p.id === btn.dataset.pbToggleHc));
    });
    backlogRoot.querySelectorAll('[data-sf-view-script]').forEach(btn => {
      btn.onclick = () => openScriptPlanViewerDialog(btn.dataset.sfViewScript);
    });
    backlogRoot.querySelectorAll('[data-pb-to-video]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pbToVideo);
        if (proj) await sendProjectToVideoFactory(proj);
      };
    });
    backlogRoot.querySelectorAll('[data-pb-move]').forEach(btn => {
      btn.onclick = async () => {
        const [pid, dir] = btn.dataset.pbMove.split(':');
        await moveProjectOrder(pid, dir, backlog);
      };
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
    bindSystemActionButtons(backlogRoot);
  }

  function renderScriptStage1Drawer(project, inspectedKey) {
    const tt = U.deriveTaskType ? U.deriveTaskType(project) : 'video';
    const isExpanded = expandedScriptIds.has(project.id);
    const nodes = Array.isArray(project.nodes) ? project.nodes : [];
    const briefNode = nodes.find(n => (n?.kind || n?.type) === 'brief');
    const scriptNode = nodes.find(n => (n?.kind || n?.type) === 'script');
    const scriptRows = Array.isArray(project.scriptTable) ? project.scriptTable : [];
    const scriptText = scriptNode?.hookText || scriptNode?.scriptContent || scriptNode?.data?.prompt || project.stepNote || '等待拆解对标脚本与逐镜钩子';

    if (tt === 'graphic') {
      const gm = project.graphicMeta || {};
      const imgs = Array.isArray(gm.sourceImages) ? gm.sourceImages : [];
      return `
        <div class="pc-workflow-drawer pc-loop-workbench">
          <div class="pc-loop-pane">
            <div class="pc-loop-kv">
              <div><span>裂变版数</span><strong>${Number(gm.variantCount || 3)} 版实质不同文案（第一人称口吻）</strong></div>
              <div><span>合规红线</span><strong>图片/标题/正文/标签 0 硬广 · hiCreator 留评论区</strong></div>
            </div>
            <p class="pc-wf-text">${esc(project.stepNote || '拆解对标笔记版式并生成 3 版裂变标题、正文与去品牌标签。')}</p>
            ${isExpanded && imgs.length ? `<div class="pc-wf-thumbs">${imgs.slice(0, 4).map(x => x.url ? `<img src="${esc(U.toProxyCoverUrl ? U.toProxyCoverUrl(x.url) : x.url)}" alt="${esc(x.name || '原图')}" loading="lazy" referrerpolicy="no-referrer">` : '').join('')}</div>` : ''}
          </div>
        </div>`;
    }

    if (inspectedKey === 'queued') {
      return `
        <div class="pc-workflow-drawer pc-loop-workbench">
          <div class="pc-loop-pane">
            <div class="pc-loop-kv">
              <div><span>对标来源</span><strong>${esc(briefNode?.benchmark || `${project.sourcePlatform || '抖音'} @${project.sourceAuthor || 'AI博主'}`)}</strong></div>
              <div><span>人物与画幅</span><strong>${esc(project.aspect || '9:16')} · ${project?.characterSpec?.mode === 'dual' ? '双人对话' : '单人旁白（沉稳男声）'}</strong></div>
            </div>
          </div>
        </div>`;
    }
    if (inspectedKey === 'deconstruct') {
      const md = project.motionDeconstruction || {};
      const lp = project.layerPrioritySpec || {};
      return `
        <div class="pc-workflow-drawer pc-loop-workbench">
          <div class="pc-loop-pane">
            <div class="pc-loop-kv">
              <div><span>0 积分拉片 + 动效优先</span><strong>ffprobe 抽帧拆镜 · 动效 ${esc(lp.motionPriority || 'P0')} / 背景轮播 ${esc(lp.bgCarouselPriority || 'P0')}</strong></div>
              <div><span>规格标准</span><strong>${esc(project.aspect || '9:16')} · 背景层与动效层双分离 · 深色曜石 #06080F</strong></div>
            </div>
            ${md.benchmarkVisualLogic ? `<p class="pc-wf-text"><strong>对标画面与动效理解：</strong>${esc(md.benchmarkVisualLogic)}</p>` : ''}
            ${globalThis.ScriptLayersStudio?.renderCompactSummary ? globalThis.ScriptLayersStudio.renderCompactSummary(project) : ''}
            ${isExpanded ? `<p class="pc-wf-text">${esc(project.stepNote || '已对标拆解开场 3s 钩子、背景关键词图搜槽位与独立动效层级约束。')}</p>` : ''}
          </div>
        </div>`;
    }

    const handoffFile = project.handoffJsonPath || project.directorBriefPath || '定稿后自动落盘 director_brief.md / handoff.json';
    const sliceRule = U.computeSliceRule ? U.computeSliceRule(project?.sliceSpec?.totalDurationSec || 30) : { sliceSec: 5, label: '5秒/镜' };
    const castLabel = project?.characterSpec?.mode === 'dual' ? '双人对话（双独立嘴型/音色）' : '单人旁白（沉稳男声）';
    const audioLabel = project?.audioTrackMode === 'per_shot' ? '分镜配音' : '整条连贯音轨直出（视频对齐音轨）';
    const convMeta = [
      project.stage1ConvId ? `对话1: ${project.stage1ConvId.slice(0, 8)}` : ''
    ].filter(Boolean).join(' · ');

    return `
      <div class="pc-workflow-drawer pc-loop-workbench">
        <div class="pc-loop-pane">
          <div class="pc-loop-kv">
            <div><span>6板块切片 + 双分离</span><strong>${esc(project?.sliceSpec?.label || sliceRule.label)} · ${scriptRows.length || 0} 镜 · 背景/动效双 P0</strong></div>
            <div><span>人物与音轨</span><strong>${esc(castLabel)} · ${esc(audioLabel)}</strong></div>
          </div>
          ${globalThis.ScriptLayersStudio?.renderCompactSummary ? globalThis.ScriptLayersStudio.renderCompactSummary(project) : ''}
          <p class="pc-wf-text">${esc(scriptText)}</p>
          <div class="pc-handoff-meta">
            <span>剧本交接包：<code>${esc(handoffFile)}</code>${convMeta ? ` · ${esc(convMeta)}` : ''}</span>
            <div class="pc-bgm-inline-ops">
              <button type="button" class="pc-btn" data-sf-open-editor="${esc(project.id)}">📊 打开6板块剧本表</button>
              <button type="button" class="pc-btn" data-pc-copy-stage1="${esc(project.id)}">📋 复制对话1剧本指令</button>
              <button type="button" class="pc-btn" data-pc-export-csv="${esc(project.id)}">📥 导出6+3分离Excel</button>
            </div>
          </div>
          ${isExpanded && scriptRows.length ? `
            <div class="pc-shot-list">
              ${scriptRows.slice(0, 6).map(s => {
                const bgKws = Array.isArray(s.bgKeywords) ? s.bgKeywords : (Array.isArray(s.backgroundLayer?.keywords) ? s.backgroundLayer.keywords : []);
                const bgSec = s.bgCarouselSec || s.backgroundLayer?.carouselSec || 3.5;
                const motPri = s.motionPriority || s.motionLayer?.priority || 'P0';
                const motHier = s.motionHierarchy || s.motionLayer?.hierarchy || s.uiMotionDesc || s.motionDesc || '';
                return `
                  <div class="pc-shot-row">
                    <strong>${esc(s.shotNo || 'S01')} (${esc(s.duration || '0-5s')})</strong>
                    <span>${esc(s.line || s.bgDesc || s.sceneDesc || '')}</span>
                    <small>背景[${esc(String(bgSec))}s轮播${bgKws.length ? `·词:${esc(bgKws.slice(0, 3).join('/'))}` : ''}] ｜ 动效[${esc(motPri)}] ${esc(motHier || s.tuneNote || '')}</small>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
        </div>
      </div>`;
  }

  function renderScriptFactory() {
    if (!scriptFactoryRoot || scriptFactoryRoot.hidden) return;
    const { queueTabBtn, editorTabBtn, topControls, queuePane, editorPane } = ensureScriptFactoryShell();
    queueTabBtn.setAttribute('aria-selected', String(sfActiveTab === 'queue'));
    editorTabBtn.setAttribute('aria-selected', String(sfActiveTab === 'editor'));
    queuePane.hidden = sfActiveTab !== 'queue';
    editorPane.hidden = sfActiveTab !== 'editor';

    const { scriptFactory } = U.partitionFactories(projects);
    const summary = U.summarizePipeline(projects, maxConcurrency);
    const sfCap = U.summarizeScriptFactoryConcurrency
      ? U.summarizeScriptFactoryConcurrency(projects, scriptMaxConcurrency)
      : { activeCount: scriptFactory.filter(p => U.deriveQueueStatus(p) === 'processing').length, maxConcurrency: scriptMaxConcurrency, availableSlots: Math.max(0, scriptMaxConcurrency), isOverCapacity: false };
    const sched = U.partitionBacklogSchedule
      ? U.partitionBacklogSchedule(projects, U.BACKLOG_SCHEDULE_LIMIT || 20)
      : { activeWindow: [] };
    const saFillPool = (sched.activeWindow || []).filter(p => {
      if (U.deriveQueueStatus(p) !== 'queued') return false;
      const brief = U.normalizeSelectionBrief ? U.normalizeSelectionBrief(p.selectionBrief, p) : { tier: '' };
      return brief.tier === 'S' || brief.tier === 'A';
    });
    const fillEligibleCount = Math.min(sfCap.availableSlots, saFillPool.length);
    const clusterCap = U.summarizeClusterCapacity
      ? U.summarizeClusterCapacity(runnerCloudState.runners, projects, maxConcurrency)
      : { hasOnlineCluster: false, onlineCount: 0, activeConcurrency: summary.activeConcurrency, maxConcurrency: summary.maxConcurrency, isOverCapacity: summary.isOverCapacity };

    topControls.innerHTML = `
      <span class="pc-conc-pill ${sfCap.isOverCapacity ? 'is-over' : ''}" title="剧本加工厂独立并发控制（一次性最多并发 5 条）">
        剧本并发 ${sfCap.activeCount}/${sfCap.maxConcurrency} (上限5)
        <span class="pc-conc-ctrl" aria-label="调整剧本加工并发上限">
          <button type="button" id="sf-conc-dec" title="减少剧本并发">－</button>
          <button type="button" id="sf-conc-inc" title="增加剧本并发">＋</button>
        </span>
      </span>
      <span class="pc-conc-pill ${clusterCap.isOverCapacity ? 'is-over' : ''}" title="当前在线集群实际执行占用与待认领任务数">
        ${clusterCap.hasOnlineCluster ? `执行 ${clusterCap.runningSlots ?? clusterCap.activeConcurrency}/${clusterCap.maxConcurrency} · 待领 ${clusterCap.waitingClaimCount ?? 0}` : `并发 ${clusterCap.activeConcurrency} / ${clusterCap.maxConcurrency}`}
      </span>
      <button type="button" class="pc-btn primary" id="sf-fill-concurrency-btn" ${fillEligibleCount > 0 ? '' : 'disabled'} title="${fillEligibleCount > 0 ? '从待加工 Top 20 中按空位拉取 S/A 已立项素材' : '请先在待加工库评定 S/A 级后再补齐'}">⚡ 顺位补齐 S/A (${fillEligibleCount})</button>
      <button type="button" class="pc-btn" id="sf-refresh-btn">${loading ? '载入中…' : '刷新'}</button>
    `;
    topControls.querySelector('#sf-conc-dec').onclick = () => { saveScriptMaxConcurrency(scriptMaxConcurrency - 1); renderAll(); };
    topControls.querySelector('#sf-conc-inc').onclick = () => { saveScriptMaxConcurrency(scriptMaxConcurrency + 1); renderAll(); };
    topControls.querySelector('#sf-fill-concurrency-btn').onclick = () => void fillScriptConcurrencyFromBacklog();
    topControls.querySelector('#sf-refresh-btn').onclick = () => void loadProjects(true);

    const clusterHost = scriptFactoryRoot.querySelector('#sf-cluster-strip-host');
    if (clusterHost) {
      clusterHost.innerHTML = renderRunnerStripHtml();
      bindSystemActionButtons(clusterHost);
    }

    if (sfActiveTab === 'editor') {
      renderScriptEditor(editorPane, scriptFactory);
      return;
    }

    const prevFocus = document.activeElement?.id === 'sf-search-input';
    const selStart = prevFocus ? document.activeElement.selectionStart : null;
    const selEnd = prevFocus ? document.activeElement.selectionEnd : null;

    const sfVideoCount = scriptFactory.filter(p => (U.deriveTaskType ? U.deriveTaskType(p) : 'video') === 'video').length;
    const sfGraphicCount = scriptFactory.filter(p => (U.deriveTaskType ? U.deriveTaskType(p) : 'video') === 'graphic').length;
    const sfDeconstructCount = scriptFactory.filter(p => {
      const ph = U.deriveWorkflowPhase(p);
      return ph !== 'handoff_ready' && ph !== 'script_preserved' && U.deriveStep(p) === 'deconstruct';
    }).length;
    const sfScriptCount = scriptFactory.filter(p => {
      const ph = U.deriveWorkflowPhase(p);
      const st = U.deriveStep(p);
      return ph !== 'handoff_ready' && ph !== 'script_preserved' && (st === 'script' || st === 'copy');
    }).length;
    const sfHandoffCount = scriptFactory.filter(p => U.deriveWorkflowPhase(p) === 'handoff_ready').length;
    const sfPreservedCount = scriptFactory.filter(p => U.deriveWorkflowPhase(p) === 'script_preserved').length;
    const videosById = new Map((Array.isArray(videos) ? videos : []).filter(v => v?.id).map(v => [v.id, v]));
    const seriesLabelMap = new Map((Array.isArray(U.CONTENT_SERIES_PRESETS) ? U.CONTENT_SERIES_PRESETS : []).map(s => [s.key, s.label]));

    const q = sfSearchQuery.trim().toLowerCase();
    const filtered = scriptFactory.filter(p => {
      const tt = U.deriveTaskType ? U.deriveTaskType(p) : 'video';
      const step = U.deriveStep(p);
      const phase = U.deriveWorkflowPhase(p);
      if (sfTypeFilter && tt !== sfTypeFilter) return false;
      if (sfStepFilter === 'handoff_ready' && phase !== 'handoff_ready') return false;
      else if (sfStepFilter === 'script_preserved' && phase !== 'script_preserved') return false;
      else if (sfStepFilter === 'deconstruct' && (phase === 'handoff_ready' || phase === 'script_preserved' || step !== 'deconstruct')) return false;
      else if (sfStepFilter === 'script' && (phase === 'handoff_ready' || phase === 'script_preserved' || (step !== 'script' && step !== 'copy'))) return false;
      if (sfRunnerFilter === '__unassigned__' && p.claimedBy) return false;
      else if (sfRunnerFilter && sfRunnerFilter !== '__unassigned__' && p.claimedBy !== sfRunnerFilter && p.targetRunnerId !== sfRunnerFilter) return false;
      if (q) {
        const hay = [p.id, p.title, p.sourcePlatform, p.sourceAuthor, p.claimedBy, p.claimedAlias, p.claimedConvTitle].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const runnerFilterOpts = (runnerCloudState.runners || []).map(r => `<option value="${esc(r.runnerId)}" ${sfRunnerFilter === r.runnerId ? 'selected' : ''}>${esc(r.displayName || getRunnerDisplayName(r.runnerId))}</option>`).join('');

    queuePane.innerHTML = `
      ${renderContentLifecycleBarHtml('script-factory')}
      <div class="pc-status-bar">
        <div class="pc-status-pills" role="group" aria-label="剧本加工阶段筛选">
          <button type="button" class="pc-funnel-pill" aria-pressed="${sfStepFilter === '' && sfTypeFilter === ''}" data-sf-step="">全部 (${scriptFactory.length})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${sfTypeFilter === 'video'}" data-sf-type="video">视频 (${sfVideoCount})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${sfTypeFilter === 'graphic'}" data-sf-type="graphic">图文 (${sfGraphicCount})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${sfStepFilter === 'deconstruct'}" data-sf-step="deconstruct">02 截帧拉片 (${sfDeconstructCount})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${sfStepFilter === 'script'}" data-sf-step="script">03 剧本编写 (${sfScriptCount})</button>
          <button type="button" class="pc-funnel-pill is-handoff" aria-pressed="${sfStepFilter === 'handoff_ready'}" data-sf-step="handoff_ready">已定稿 (${sfHandoffCount})</button>
          <button type="button" class="pc-funnel-pill is-preserved" aria-pressed="${sfStepFilter === 'script_preserved'}" data-sf-step="script_preserved">📌 剧本已保留 (${sfPreservedCount})</button>
        </div>
        <div class="pc-status-right">
          <select id="sf-runner-filter" class="pc-runner-filter-select" aria-label="按接单电脑分身筛选">
            <option value="">全部电脑 (${scriptFactory.length})</option>
            <option value="__unassigned__" ${sfRunnerFilter === '__unassigned__' ? 'selected' : ''}>⏳ 待认领</option>
            ${runnerFilterOpts}
          </select>
          <input type="search" id="sf-search-input" class="pc-search-compact" value="${esc(sfSearchQuery)}" placeholder="搜标题 / 博主 / 分身…">
        </div>
      </div>

      <div class="pc-queue-list">
        ${filtered.length ? (() => {
          const ctx = getVisualContext();
          return filtered.map((p, idx) => {
            const tt = U.deriveTaskType ? U.deriveTaskType(p) : 'video';
            const qs = U.deriveQueueStatus(p);
            const step = U.deriveStep(p);
            const phase = U.deriveWorkflowPhase(p);
            const vis = U.resolveBacklogVisual(p, ctx);
            const parsedTitle = U.parseBacklogTitle(p.title);
            const convInfo = resolveClaimedConvInfo(p);
            const assigneeName = p.claimedBy ? getRunnerDisplayName(p.claimedBy) : (p.targetRunnerId ? `指定：${getRunnerDisplayName(p.targetRunnerId)}` : '待集群认领');
            const integrity = U.evaluateDispatchIntegrity ? U.evaluateDispatchIntegrity(p) : { hasSha: false, shortSha: '', label: '未签名' };
            const sliceRule = U.computeSliceRule ? U.computeSliceRule(p?.sliceSpec?.totalDurationSec || 30) : { sliceSec: 5 };
            const shotCount = Array.isArray(p.scriptTable) ? p.scriptTable.length : 0;
            const castText = p?.characterSpec?.mode === 'dual' ? '双人对话' : '单人旁白';
            const projEst = estimateProjectCredits(p);
            const brief = U.normalizeSelectionBrief ? U.normalizeSelectionBrief(p.selectionBrief, p) : { tier: '', series: '' };
            const comp = U.evaluateContentCompleteness ? U.evaluateContentCompleteness(p, videosById) : { doneCount: 0, total: 5 };
            const seriesText = brief.series ? (seriesLabelMap.get(brief.series) || brief.series).split('·')[0].trim() : '';
            const statusText = phase === 'script_preserved'
              ? '📌 剧本已保留 · 视频暂缓'
              : (phase === 'handoff_ready' ? '✓ 剧本已定稿' : (step === 'deconstruct' ? '02 拉片拆镜中' : (tt === 'graphic' ? '03 裂变文案中' : '03 6板块剧本中')));

            const fallbackThumb = `
              <div class="pc-cover-poster">
                <span class="pc-cover-poster-tag">${esc(p.sourcePlatform || p.groupName || '剧本加工')}</span>
                <strong class="pc-cover-poster-title">${esc(parsedTitle.cleanTitle)}</strong>
                <span class="pc-cover-poster-foot">${esc(p.workDate || '剧本加工中')}</span>
              </div>
            `;
            const coverContent = vis.coverUrl
              ? `<img src="${esc(vis.coverUrl)}" alt="${esc(parsedTitle.cleanTitle)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.hidden=false;">${fallbackThumb.replace('<div class="pc-cover-poster">', '<div class="pc-cover-poster" hidden>')}`
              : fallbackThumb;

            const isSfExpanded = expandedScriptIds.has(p.id);
            let actionsHtml = '';
            let extraActionsHtml = '';
            if (phase === 'script_preserved') {
              actionsHtml = `
                <button type="button" class="pc-btn primary" data-sf-view-script="${esc(p.id)}">📖 查看剧本</button>
                <button type="button" class="pc-btn" data-sf-open-editor="${esc(p.id)}">6板块表格</button>
                <button type="button" class="pc-btn" data-pb-select-brief="${esc(p.id)}">🎯 选片立项</button>
              `;
              extraActionsHtml = `
                <button type="button" class="pc-btn" data-pc-start-stage2="${esc(p.id)}">▶ 人工立项进视频</button>
                ${tt !== 'graphic' ? `<button type="button" class="pc-btn" data-pc-export-csv="${esc(p.id)}">导出 Excel</button>` : ''}
                <button type="button" class="pc-btn" data-pc-copy-stage2="${esc(p.id)}">对话2指令</button>
              `;
            } else if (phase === 'handoff_ready') {
              actionsHtml = `
                <button type="button" class="pc-btn primary" data-pc-start-stage2="${esc(p.id)}">送视频加工 →</button>
                <button type="button" class="pc-btn" data-sf-open-editor="${esc(p.id)}">6板块表格</button>
              `;
              extraActionsHtml = `
                <button type="button" class="pc-btn pc-btn-viewer" data-sf-view-script="${esc(p.id)}">查看剧本</button>
                ${tt !== 'graphic' ? `<button type="button" class="pc-btn" data-pc-export-csv="${esc(p.id)}">导出 Excel</button>` : ''}
                <button type="button" class="pc-btn" data-pc-copy-stage2="${esc(p.id)}">对话2指令</button>
              `;
            } else if (tt === 'graphic') {
              actionsHtml = `
                <button type="button" class="pc-btn primary" data-sf-approve-and-ship="${esc(p.id)}">定稿送出图 →</button>
                ${step === 'deconstruct' ? `<button type="button" class="pc-btn" data-sf-advance="${esc(p.id)}">裂变文案 →</button>` : `<button type="button" class="pc-btn" data-sf-view-script="${esc(p.id)}">查看剧本</button>`}
              `;
              extraActionsHtml = `
                ${step === 'deconstruct' ? `<button type="button" class="pc-btn pc-btn-viewer" data-sf-view-script="${esc(p.id)}">查看剧本</button>` : ''}
                <button type="button" class="pc-btn" data-pc-copy-stage1="${esc(p.id)}">图文指令</button>
              `;
            } else {
              actionsHtml = `
                ${step === 'deconstruct'
                  ? `<button type="button" class="pc-btn primary" data-sf-advance="${esc(p.id)}">推进剧本 →</button>`
                  : `<button type="button" class="pc-btn primary" data-sf-approve-and-ship="${esc(p.id)}">定稿送视频 →</button>`}
                <button type="button" class="pc-btn" data-sf-open-editor="${esc(p.id)}">编辑6板块</button>
              `;
              extraActionsHtml = `
                <button type="button" class="pc-btn" data-pc-finish-stage1="${esc(p.id)}">${step === 'deconstruct' ? '标记定稿' : '仅标定稿'}</button>
                <button type="button" class="pc-btn pc-btn-viewer" data-sf-view-script="${esc(p.id)}">查看剧本</button>
                <button type="button" class="pc-btn" data-pc-export-csv="${esc(p.id)}">导出 Excel</button>
                <button type="button" class="pc-btn" data-pc-copy-stage1="${esc(p.id)}">对话1指令</button>
              `;
            }

            return `
              <article class="pc-card pc-card-with-cover ${isSfExpanded ? 'pc-card-expanded' : ''}" data-project-id="${esc(p.id)}" data-qstatus="${esc(qs)}">
                <button type="button" class="pc-card-cover" data-sf-open-editor="${esc(p.id)}" title="打开 6 板块 Excel 剧本工作台">
                  ${coverContent}
                  <span class="pc-cover-badge">#${String(idx + 1).padStart(2, '0')}</span>
                </button>
                <div class="pc-card-main">
                  <div class="pc-card-top">
                    <div class="pc-card-title-row">
                      <span class="pc-type-badge is-${esc(tt)}">${tt === 'graphic' ? '图文' : '视频'}</span>
                      <span class="pc-status-pill" data-qstatus="${phase === 'handoff_ready' ? 'waiting_review' : (phase === 'script_preserved' ? 'paused' : 'processing')}">${esc(statusText)}</span>
                      <h3 class="pc-card-title">${esc(p.title)}</h3>
                      <span class="pc-assign-pill ${p.claimedBy ? 'is-claimed' : 'is-unclaimed'}" title="接单电脑与执笔对话">${esc(assigneeName)}${convInfo.convTitle ? ` · ${esc(convInfo.convTitle)}` : (convInfo.convId ? ` · ${esc(convInfo.convId.slice(0, 8))}` : '')}</span>
                      <span class="pc-sha-pill ${integrity.hasSha ? 'is-ok' : ''}" title="${esc(integrity.label)}">${integrity.hasSha ? `SHA ${esc(integrity.shortSha)}` : '未签名'}</span>
                    </div>
                    <div class="pc-card-actions">
                      ${actionsHtml}
                      <button type="button" class="pc-btn pc-btn-handback" data-pc-board-claim="${esc(p.id)}">${p.claimedBy ? '📤 回传/转交' : '✋ 认领/回传'}</button>
                      <details class="pc-more-menu">
                        <summary class="pc-btn">更多</summary>
                        <div class="pc-more-pop">
                          <button type="button" class="pc-btn" data-sf-toggle-wf="${esc(p.id)}">${isSfExpanded ? '收起明细' : '展开明细'}</button>
                          ${extraActionsHtml}
                          <button type="button" class="pc-btn" data-pc-trace="${esc(p.id)}">派发追踪</button>
                          <button type="button" class="pc-btn" data-sf-back-backlog="${esc(p.id)}">退回待加工</button>
                          <button type="button" class="pc-btn danger" data-pc-delete="${esc(p.id)}">移除</button>
                        </div>
                      </details>
                    </div>
                  </div>

                  <div class="pc-resource-row">
                    ${brief.tier ? `<span class="pc-tier-pill is-${esc(brief.tier.toLowerCase())}">${esc(brief.tier)}级</span>` : ''}
                    ${seriesText ? `<span class="pc-series-pill">${esc(seriesText)}</span>` : ''}
                    <span class="pc-comp-pill">完整度 ${comp.doneCount}/${comp.total}</span>
                    <span class="pc-chip">${tt === 'graphic' ? `裂变 ${p.graphicMeta?.variantCount || 3} 版 · 3:4` : `6板块剧本 · ${shotCount} 镜 · ${sliceRule.sliceSec}s切片`}</span>
                    <span class="pc-chip">${esc(castText)} · 整条连贯音轨</span>
                    ${(tt !== 'graphic' || projEst.mode === 'actual') ? `<span class="pc-chip pc-chip-est ${projEst.mode === 'actual' ? 'is-actual' : ''}" title="${esc(projEst.detail)}">${esc(projEst.shortBadge)}</span>` : ''}
                    ${renderEmbedHcPill(p)}
                    ${p.sourceUrl ? `<a class="pc-mini-link" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer">原作 ↗</a>` : ''}
                    <button type="button" class="pc-chip pc-chip-expand" data-sf-toggle-wf="${esc(p.id)}">${isSfExpanded ? '收起明细 ▴' : '展开明细 ▾'}</button>
                  </div>

                  ${(p.claimedBy || p.lastLog) ? `
                    <div class="pc-runner-banner ${p.runnerState === 'claimed' ? 'is-waiting' : ''}">
                      <div class="pc-runner-banner-main">
                        <span class="pc-runner-tag">${esc(p.claimedBy ? (p.claimedAlias || getRunnerDisplayName(p.claimedBy)) : '看板动态')}</span>
                        <span class="pc-runner-msg">${esc(p.lastLog || '等待推进')}</span>
                      </div>
                      <div class="pc-banner-ops">
                        <button type="button" class="pc-btn pc-btn-handback" data-pc-board-claim="${esc(p.id)}" data-pc-board-tab="handback">📤 回传</button>
                        ${p.claimedBy ? `<button type="button" class="pc-btn" data-pc-release="${esc(p.id)}">↺ 释放</button>` : ''}
                      </div>
                    </div>
                  ` : ''}

                  ${isSfExpanded ? renderScriptFlowDiagram(p) : ''}
                </div>
              </article>
            `;
          }).join('');
        })() : `<div class="empty">${loaded ? '剧本加工厂当前暂无在编任务。请从「待加工库」点击「▶ 放入剧本加工」或从「爆款素材榜」直接送入。' : '正在载入剧本加工厂…'}</div>`}
      </div>
    `;

    bindScriptFactoryEvents(queuePane);
    bindSystemActionButtons(queuePane);

    if (prevFocus) {
      const input = queuePane.querySelector('#sf-search-input');
      if (input) {
        input.focus({ preventScroll: true });
        if (selStart !== null && selEnd !== null) input.setSelectionRange(selStart, selEnd);
      }
    }
  }

  function bindScriptFactoryEvents(scope) {
    scope.querySelectorAll('[data-sf-type]').forEach(btn => {
      btn.onclick = () => {
        const nextType = btn.dataset.sfType || '';
        sfTypeFilter = sfTypeFilter === nextType ? '' : nextType;
        renderScriptFactory();
      };
    });
    scope.querySelectorAll('[data-sf-step]').forEach(btn => {
      btn.onclick = () => {
        sfStepFilter = btn.dataset.sfStep || '';
        if (sfStepFilter === '') sfTypeFilter = '';
        renderScriptFactory();
      };
    });
    scope.querySelector('#sf-runner-filter')?.addEventListener('change', e => {
      sfRunnerFilter = e.target.value || '';
      renderScriptFactory();
    });
    const searchEl = scope.querySelector('#sf-search-input');
    if (searchEl) {
      searchEl.oninput = e => { sfSearchQuery = e.target.value; renderScriptFactory(); };
    }
    scope.querySelectorAll('[data-sf-ring-step]').forEach(btn => {
      btn.onclick = () => {
        const [pid, stepKey] = btn.dataset.sfRingStep.split(':');
        activeStepTabByProject.set(pid, stepKey);
        expandedScriptIds.add(pid);
        renderScriptFactory();
      };
    });
    scope.querySelectorAll('[data-sf-toggle-wf]').forEach(btn => {
      btn.onclick = () => {
        const pid = btn.dataset.sfToggleWf;
        if (expandedScriptIds.has(pid)) expandedScriptIds.delete(pid);
        else expandedScriptIds.add(pid);
        renderScriptFactory();
      };
    });
    scope.querySelectorAll('[data-sf-open-editor]').forEach(btn => {
      btn.onclick = () => openScriptEditor(btn.dataset.sfOpenEditor);
    });
    scope.querySelectorAll('[data-sf-view-script]').forEach(btn => {
      btn.onclick = () => openScriptPlanViewerDialog(btn.dataset.sfViewScript);
    });
    scope.querySelectorAll('[data-pb-select-brief]').forEach(btn => {
      btn.onclick = () => openSelectionBriefDialog(btn.dataset.pbSelectBrief);
    });
    scope.querySelectorAll('[data-pc-jump-view]').forEach(btn => {
      btn.onclick = () => document.querySelector(`.nav[data-view="${btn.dataset.pcJumpView}"]`)?.click();
    });
    scope.querySelectorAll('[data-pb-toggle-hc]').forEach(btn => {
      btn.onclick = () => void toggleProjectEmbedHiCreator(projects.find(p => p.id === btn.dataset.pbToggleHc));
    });
    scope.querySelectorAll('[data-sf-advance]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.sfAdvance);
        if (!proj) return;
        const tt = U.deriveTaskType ? U.deriveTaskType(proj) : 'video';
        const nextKey = tt === 'graphic' ? 'copy' : 'script';
        applyStepState(proj, nextKey);
        proj.stepNote = tt === 'graphic' ? '正在生成 3 版裂变文案' : '正在编写 6 板块 Excel 剧本表';
        await saveProject(proj, `已推进至：${tt === 'graphic' ? '3版裂变文案' : '6板块剧本编写'}`);
      };
    });
    scope.querySelectorAll('[data-pc-finish-stage1]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pcFinishStage1);
        if (!proj) return;
        const tt = U.deriveTaskType ? U.deriveTaskType(proj) : 'video';
        const g = proj.gates || (proj.gates = { scriptApproved: false, imagesApproved: false, videoReady: false });
        const stepKey = tt === 'graphic' ? 'copy' : 'script';
        proj.currentStep = stepKey;
        proj.stage = stepKey;
        g.scriptApproved = true;
        g.imagesApproved = false;
        g.videoReady = false;
        proj.queueStatus = 'waiting_review';
        proj.status = '编导定稿';
        proj.directorApprovedAt = new Date().toISOString();
        proj.stepNote = '剧本加工厂已定稿，待放入视频加工厂出片';
        const scriptNode = (proj.nodes || []).find(n => n && (n.kind === 'script' || n.type === 'script'));
        if (scriptNode) scriptNode.status = '已定稿';
        await saveProject(proj, `剧本已定稿，可随时放入视频加工厂：${proj.title}`);
      };
    });
    scope.querySelectorAll('[data-sf-approve-and-ship]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.sfApproveAndShip);
        if (!proj) return;
        await sendProjectToVideoFactory(proj, { fromScript: true, copyCmd: true });
      };
    });
    scope.querySelectorAll('[data-pc-start-stage2]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pcStartStage2);
        if (!proj) return;
        if (U.deriveWorkflowPhase(proj) === 'script_preserved' && !confirm(`确定将该已保留剧本「${proj.title}」人工立项送入视频加工厂出片？`)) return;
        await sendProjectToVideoFactory(proj, { fromScript: true, copyCmd: true });
      };
    });
    scope.querySelectorAll('[data-sf-back-backlog]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.sfBackBacklog);
        if (proj) await returnProjectToBacklog(proj);
      };
    });
    scope.querySelectorAll('[data-pc-copy-stage1]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pcCopyStage1);
        if (!proj) return;
        const cmd = (U.deriveTaskType && U.deriveTaskType(proj) === 'graphic' && U.buildGraphicInstruction)
          ? U.buildGraphicInstruction(proj)
          : U.buildStage1Instruction(proj);
        try {
          await navigator.clipboard.writeText(cmd);
          toast(`已复制剧本指令：${proj.title}`);
        } catch {
          toast('复制失败，请手动查看编导指令');
        }
      };
    });
    scope.querySelectorAll('[data-pc-copy-stage2]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pcCopyStage2);
        if (!proj) return;
        const cmd = (U.deriveTaskType && U.deriveTaskType(proj) === 'graphic' && U.buildGraphicInstruction)
          ? U.buildGraphicInstruction(proj)
          : U.buildStage2Instruction(proj);
        try {
          await navigator.clipboard.writeText(cmd);
          toast(`已复制出片指令：${proj.title}`);
        } catch {
          toast('复制失败，请手动查看出片指令');
        }
      };
    });
    scope.querySelectorAll('[data-pc-export-csv]').forEach(btn => {
      btn.onclick = () => exportProjectScriptCsv(projects.find(p => p.id === btn.dataset.pcExportCsv));
    });
    scope.querySelectorAll('[data-pc-trace]').forEach(btn => {
      btn.onclick = () => void openDispatchTraceDialog(btn.dataset.pcTrace);
    });
    scope.querySelectorAll('[data-pc-board-claim]').forEach(btn => {
      btn.onclick = () => openBoardClaimHandbackDialog(btn.dataset.pcBoardClaim, btn.dataset.pcBoardTab || 'claim');
    });
    scope.querySelectorAll('[data-pc-release]').forEach(btn => {
      btn.onclick = () => {
        const proj = projects.find(p => p.id === btn.dataset.pcRelease);
        if (proj) void releaseProjectLease(proj);
      };
    });
    scope.querySelectorAll('[data-pc-delete]').forEach(btn => {
      btn.onclick = () => void deleteProjectById(btn.dataset.pcDelete);
    });
  }

  function exportProjectScriptCsv(proj) {
    if (!proj || !U.exportScriptTableCsv) return;
    const csv = U.exportScriptTableCsv(proj);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(proj.title || proj.id || 'script').replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}_6板块剧本表.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`已导出 6 板块 Excel 剧本表：${proj.title}`);
  }

  function exportProjectPerSecondCsv(proj) {
    if (!proj || !U.exportPerSecondTimelineCsv) return;
    const csv = U.exportPerSecondTimelineCsv(proj);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(proj.title || proj.id || 'timeline').replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}_逐秒多轨脚本.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`已导出逐秒多轨 CSV：${proj.title}`);
  }

  function renderScriptEditor(editorPane, scriptFactoryList) {
    const fallbackList = projects.filter(p => U.deriveQueueStatus(p) !== 'completed');
    const orderedCandidates = scriptFactoryList.length
      ? [...scriptFactoryList, ...projects.filter(p => !scriptFactoryList.some(s => s.id === p.id))]
      : (fallbackList.length ? fallbackList : projects);

    let proj = orderedCandidates.find(p => p.id === sfActiveEditorProjectId) || scriptFactoryList[0] || orderedCandidates[0] || null;
    if (!proj) {
      editorPane.innerHTML = `<div class="empty">暂无可编辑的剧本任务，请先从「待加工库」放入剧本加工厂。</div>`;
      return;
    }
    sfActiveEditorProjectId = proj.id;

    const otherList = projects.filter(p => !scriptFactoryList.some(s => s.id === p.id));
    const sliceRule = U.computeSliceRule ? U.computeSliceRule(proj?.sliceSpec?.totalDurationSec || 30) : { sliceSec: 5, label: '5秒/镜' };
    const scriptRows = Array.isArray(proj.scriptTable) && proj.scriptTable.length
      ? proj.scriptTable
      : (U.buildAutoSlicedScriptTable ? U.buildAutoSlicedScriptTable(proj?.sliceSpec?.totalDurationSec || 30, {
          castMode: proj?.characterSpec?.mode || 'single',
          refFrameUrl: proj?.sourceCoverUrl || '',
          bgmTitle: proj?.bgmTrack?.title || ''
        }) : []);
    const isAlreadyInVideo = describeProjectFactory(proj) === 'video' || describeProjectFactory(proj) === 'completed';

    editorPane.innerHTML = `
      <div class="sf-editor-shell">
        <div class="sf-editor-head">
          <div class="sf-editor-select-wrap">
            <label style="font-size:12px;font-weight:700;color:#415b4b;">当前编辑剧本：</label>
            <select id="sf-editor-project-select" class="vc-project-select" aria-label="选择要编辑剧本的项目">
              ${scriptFactoryList.length ? `<optgroup label="剧本加工厂在编 (${scriptFactoryList.length})">
                ${scriptFactoryList.map(p => `<option value="${esc(p.id)}" ${p.id === proj.id ? 'selected' : ''}>${esc(p.workDate || '')} · ${esc(p.title)}</option>`).join('')}
              </optgroup>` : ''}
              ${otherList.length ? `<optgroup label="其他项目（待加工 / 视频加工参考返修）">
                ${otherList.map(p => `<option value="${esc(p.id)}" ${p.id === proj.id ? 'selected' : ''}>[${esc(FACTORY_LABELS[describeProjectFactory(p)] || '其他')}] ${esc(p.title)}</option>`).join('')}
              </optgroup>` : ''}
            </select>
          </div>
          <div class="vc-bitable-actions">
            <button type="button" class="pc-btn pc-btn-viewer" id="sf-view-full-plan">📖 查看完整剧本方案</button>
            <button type="button" class="pc-btn" id="sf-auto-slice">⚡ 按时长自动切片</button>
            <button type="button" class="pc-btn" id="sf-export-csv">📥 导出 Excel (.csv)</button>
            <button type="button" class="pc-btn" id="sf-shot-add">+ 新增一镜</button>
            <button type="button" class="pc-btn" id="sf-shot-save">💾 保存剧本表</button>
            <button type="button" class="pc-btn primary sf-handoff-cta" id="sf-approve-ship-btn">${isAlreadyInVideo ? '💾 保存并同步视频加工厂' : '▶ 剧本定稿并放入视频加工厂 →'}</button>
          </div>
        </div>

        <div class="vc-director-bar">
          <div class="vc-director-block">
            <strong>🎙️ 人物限定与整条音轨模式（防撞音/防断层红线）</strong>
            <div class="vc-framework-controls">
              <label class="vc-inline-field">人物模式
                <select id="sf-cast-mode">
                  <option value="single" ${(proj.characterSpec?.mode || 'single') === 'single' ? 'selected' : ''}>单人旁白（仅 1 个旁白 · 无多余嘴型）</option>
                  <option value="dual" ${proj.characterSpec?.mode === 'dual' ? 'selected' : ''}>双人对话（角色 A + 角色 B 各自独立嘴型与音色）</option>
                </select>
              </label>
              <label class="vc-inline-field">预计总时长（秒）
                <input type="number" id="sf-total-duration" min="5" max="600" value="${Number(proj.sliceSpec?.totalDurationSec || 30)}" style="width:76px;">
              </label>
              <label class="vc-inline-field">音轨模式
                <select id="sf-audio-track-mode">
                  <option value="continuous_full_track" ${(proj.audioTrackMode || 'continuous_full_track') === 'continuous_full_track' ? 'selected' : ''}>整条完整音轨直出（视频对齐音轨 · 推荐）</option>
                  <option value="per_shot" ${proj.audioTrackMode === 'per_shot' ? 'selected' : ''}>分镜独立配音（仅特殊对话）</option>
                </select>
              </label>
            </div>
            <div class="vc-voice-chips" style="margin-top:6px;">
              <span class="vc-voice-chip"><b>主讲 / 旁白</b>：${esc(proj.voiceTrack?.id || 'male-qn-jingying-jingpin')}（${esc(proj.voiceTrack?.name || '沉稳男声')}）</span>
              <span class="vc-voice-chip"><b>切片规格</b>：${esc(sliceRule.label)}</span>
            </div>
          </div>
          <div class="vc-director-block">
            <strong>🎬 剧本加工厂 6 大板块门禁（≤15s 短切片锁图 · 必嵌 hiCreator 广告与功能点）</strong>
            <div class="vc-checks-row">
              ${[
                ['noStaticTemplate', '画面比例 70% 主场景 + 远近景明确'],
                ['realMotion', '每3s截图 + Google Flow ≤15s 锁图不发散'],
                ['distinctVoices', '人物嘴型限定 + 整条音轨 + 必嵌 Hi Creator 功能点'],
                ['firstSecCover', '第1秒高清 9:16 极简封面就位'],
                ['rhythmSync', 'UI 由上及下动效 1:1 复刻对齐'],
                ['audioClean', '-14.8 LUFS 轻快纯器乐 BGM']
              ].map(([k, label]) => `<label class="vc-chk-pill"><input type="checkbox" data-sf-director-chk="${k}" ${proj.directorChecks?.[k] ? 'checked' : ''}><span>${label}</span></label>`).join('')}
            </div>
          </div>
        </div>

        <div id="sf-layers-studio-host"></div>

        <div class="vc-bitable-head" style="padding:10px 14px;">
          <div>
            <h3>📊 6板块 Excel 剧本工作台（${scriptRows.length} 镜 · 背景层 / 动效层双分离）</h3>
            <p>固定顺序：①画面比例与时间裁剪 → ②每3秒截图 → ③纯背景层（文案关键词搜图 + 高优先级轮播） → ④口播/人物嘴型 → ⑤音乐 → ⑥独立动效层拆解（P0 优先 · 与背景分离）。</p>
          </div>
        </div>

        <div class="vc-bitable-wrap sf-bitable-wrap">
          <table class="vc-bitable sf-bitable">
            <thead>
              <tr>
                <th style="min-width:155px;">1. 画面比例与时间裁剪</th>
                <th style="width:136px;">2. 画面截图（每3秒）</th>
                <th style="min-width:210px;">3. 纯背景层与轮播填图</th>
                <th style="min-width:180px;">4. 口播内容与嘴型</th>
                <th style="min-width:130px;">5. 音乐与音效</th>
                <th style="min-width:235px;">6. 动效层拆解（P0 优先）</th>
              </tr>
            </thead>
            <tbody>
              ${scriptRows.map((row, idx) => {
                const bgl = row.backgroundLayer && typeof row.backgroundLayer === 'object' ? row.backgroundLayer : {};
                const ml = row.motionLayer && typeof row.motionLayer === 'object' ? row.motionLayer : {};
                const bgDesc = row.bgDesc || bgl.desc || row.sceneDesc || '';
                const bgImg = row.bgImageUrl || bgl.imageUrl || row.refFrameUrl || '';
                const bgKeywords = Array.isArray(row.bgKeywords) ? row.bgKeywords.join(', ') : (Array.isArray(bgl.keywords) ? bgl.keywords.join(', ') : '');
                const bgCarouselSec = row.bgCarouselSec || bgl.carouselSec || proj.layerPrioritySpec?.carouselIntervalSec || 3.5;
                const refRaw = String(bgImg || row.refFrameUrl || '').trim();
                const refImg = refRaw ? normalizeDriveImage(refRaw).primary : '';
                const uiMotion = row.uiMotionDesc || row.motionDesc || ml.desc || '';
                const motPriority = row.motionPriority || ml.priority || proj.layerPrioritySpec?.motionPriority || 'P0';
                const motHierarchy = row.motionHierarchy || ml.hierarchy || '顶层HUD → 主舞台弹簧UI';
                const motRhythm = row.motionRhythm || ml.rhythm || '';
                const autoPrompt = row.combinedPrompt || `【${row.shotNo || 'S' + String(idx + 1).padStart(2, '0')} ${row.duration || ''} | ${row.shotScale || row.frameRatioDesc || '70%主场景'}】[背景层(${bgCarouselSec}s轮播)] ${bgDesc}${bgKeywords ? `（关键词:${bgKeywords}）` : ''}；[动效层-${motPriority}] ${motHierarchy} · ${uiMotion}；[口播(${row.speakerRole || '旁白'})] ${row.line || ''}`;
                return `
                  <tr data-sf-shot-idx="${idx}">
                    <td>
                      <div style="display:flex;gap:4px;">
                        <input class="vc-cell-in" data-sf-field="shotNo" value="${esc(row.shotNo || 'S' + String(idx + 1).padStart(2, '0'))}" placeholder="S01" style="width:54px;">
                        <input class="vc-cell-in" data-sf-field="duration" value="${esc(row.duration || '')}" placeholder="0-5s">
                      </div>
                      <input class="vc-cell-in" data-sf-field="shotScale" value="${esc(row.shotScale || row.frameRatioDesc || '70%主场景 + 30%主体')}" placeholder="远/中/近景 · 70%占比" style="margin-top:4px;">
                    </td>
                    <td class="vc-cell-ref">
                      ${refImg ? `<a href="${esc(refImg)}" target="_blank" rel="noopener noreferrer"><img class="vc-ref-thumb" src="${esc(U.toProxyCoverUrl ? U.toProxyCoverUrl(refImg) : refImg)}" referrerpolicy="no-referrer" alt="每3s参考截图" loading="lazy"></a>` : '<div class="vc-ref-empty">待填每3s截图</div>'}
                      <input class="vc-cell-in" data-sf-field="sampleTimeSec" value="${esc(row.sampleTimeSec || '')}" placeholder="采样点如 3s" style="margin-top:4px;">
                      <input class="vc-cell-in" data-sf-field="refFrameUrl" value="${esc(row.refFrameUrl || bgImg || '')}" placeholder="截图 URL / Drive ID" style="margin-top:4px;">
                    </td>
                    <td>
                      <textarea class="vc-cell-ta" rows="2" data-sf-field="bgDesc" placeholder="纯背景层描述（与动效彻底分离，支持轮播切换）">${esc(bgDesc)}</textarea>
                      <input class="vc-cell-in" data-sf-field="bgKeywords" value="${esc(bgKeywords)}" placeholder="文案提取搜图关键词(逗号分隔)" style="margin-top:4px;">
                      <div style="display:flex;gap:4px;margin-top:4px;">
                        <input class="vc-cell-in" data-sf-field="bgImageUrl" value="${esc(bgImg)}" placeholder="填充背景图 URL" style="flex:1;">
                        <input class="vc-cell-in" data-sf-field="bgCarouselSec" value="${esc(String(bgCarouselSec))}" placeholder="3.5" style="width:52px;" title="背景轮播间隔(秒)">
                      </div>
                    </td>
                    <td>
                      <input class="vc-cell-in" data-sf-field="speakerRole" value="${esc(row.speakerRole || '单人旁白')}" placeholder="单人旁白 / 角色A·B" style="margin-bottom:4px;">
                      <textarea class="vc-cell-ta" rows="2" data-sf-field="line" placeholder="口播台词（整条连贯音轨对应句）">${esc(row.line || row.adaptedLine || '')}</textarea>
                      <input class="vc-cell-in" data-sf-field="lipSyncNote" value="${esc(row.lipSyncNote || '')}" placeholder="嘴型限定说明" style="margin-top:4px;">
                    </td>
                    <td>
                      <textarea class="vc-cell-ta" rows="3" data-sf-field="musicCue" placeholder="音乐与音效卡点">${esc(row.musicCue || '')}</textarea>
                      <input class="vc-cell-in" data-sf-field="tuneNote" value="${esc(row.tuneNote || '')}" placeholder="微调备注" style="margin-top:4px;">
                    </td>
                    <td>
                      <div style="display:flex;gap:4px;">
                        <input class="vc-cell-in" data-sf-field="motionPriority" value="${esc(motPriority)}" placeholder="P0" style="width:46px;" title="动效优先级">
                        <input class="vc-cell-in" data-sf-field="motionHierarchy" value="${esc(motHierarchy)}" placeholder="动效层级（HUD→主舞台→聚焦）" style="flex:1;">
                      </div>
                      <input class="vc-cell-in" data-sf-field="motionRhythm" value="${esc(motRhythm)}" placeholder="节奏卡点与弹簧参数" style="margin-top:4px;">
                      <textarea class="vc-cell-ta" rows="2" data-sf-field="uiMotionDesc" placeholder="UI 由上及下动效与代码动画（独立于背景图）" style="margin-top:4px;">${esc(uiMotion)}</textarea>
                      <textarea class="vc-cell-ta" rows="2" data-sf-field="combinedPrompt" placeholder="综合图文/Flow启动词" style="margin-top:4px;">${esc(autoPrompt)}</textarea>
                      <div class="vc-shot-row-btns">
                        <button type="button" class="vc-btn" data-sf-shot-copy="${idx}">复制启动词</button>
                        <button type="button" class="vc-btn" data-sf-shot-del="${idx}" style="color:#b91c1c;">删</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const collectEditorState = () => {
      const castMode = editorPane.querySelector('#sf-cast-mode')?.value === 'dual' ? 'dual' : 'single';
      const totalDurationSec = Math.max(5, Math.min(600, Number(editorPane.querySelector('#sf-total-duration')?.value || 30)));
      const audioTrackMode = editorPane.querySelector('#sf-audio-track-mode')?.value || 'continuous_full_track';
      proj.characterSpec = {
        mode: castMode,
        castCount: castMode === 'dual' ? 2 : 1,
        lipSyncRule: castMode === 'dual' ? '双人对话各自独立音色与嘴型' : '单人旁白限定嘴型'
      };
      if (U.computeSliceRule) proj.sliceSpec = U.computeSliceRule(totalDurationSec);
      proj.audioTrackMode = audioTrackMode;
      if (globalThis.ScriptLayersStudio?.ensureProjectLayerFields) {
        globalThis.ScriptLayersStudio.ensureProjectLayerFields(proj);
      }
      proj.directorChecks = proj.directorChecks || {};
      editorPane.querySelectorAll('[data-sf-director-chk]').forEach(chk => {
        proj.directorChecks[chk.dataset.sfDirectorChk] = Boolean(chk.checked);
      });
      const rows = [...editorPane.querySelectorAll('tr[data-sf-shot-idx]')].map((tr, i) => {
        const readVal = f => tr.querySelector(`[data-sf-field="${f}"]`)?.value || '';
        const prevRow = Array.isArray(proj.scriptTable) ? proj.scriptTable[i] || {} : {};
        const uiMotionDesc = readVal('uiMotionDesc');
        const shotScale = readVal('shotScale');
        const bgDesc = readVal('bgDesc') || readVal('sceneDesc');
        const bgKeywords = String(readVal('bgKeywords') || '')
          .split(/[,，、\n]+/)
          .map(s => s.trim())
          .filter(Boolean);
        const bgImageUrl = readVal('bgImageUrl') || prevRow.bgImageUrl || '';
        const refFrameUrl = readVal('refFrameUrl') || bgImageUrl;
        const bgCarouselSec = Math.min(8, Math.max(1.5, Number(readVal('bgCarouselSec')) || proj.layerPrioritySpec?.carouselIntervalSec || 3.5));
        const motionPriority = readVal('motionPriority') || proj.layerPrioritySpec?.motionPriority || 'P0';
        const motionHierarchy = readVal('motionHierarchy') || prevRow.motionHierarchy || '顶层HUD → 主舞台弹簧UI';
        const motionRhythm = readVal('motionRhythm') || prevRow.motionRhythm || '';
        return {
          ...prevRow,
          shotNo: readVal('shotNo') || `S${String(i + 1).padStart(2, '0')}`,
          duration: readVal('duration'),
          shotScale,
          frameRatioDesc: shotScale,
          sampleTimeSec: readVal('sampleTimeSec'),
          refFrameUrl,
          sceneDesc: bgDesc,
          bgDesc,
          bgKeywords,
          bgImageUrl,
          bgCarouselSec,
          bgCarouselOrder: i + 1,
          backgroundLayer: {
            ...(prevRow.backgroundLayer || {}),
            desc: bgDesc,
            keywords: bgKeywords,
            imageUrl: bgImageUrl,
            carouselSec: bgCarouselSec,
            carouselOrder: i + 1
          },
          speakerRole: readVal('speakerRole'),
          line: readVal('line'),
          lipSyncNote: readVal('lipSyncNote'),
          musicCue: readVal('musicCue'),
          tuneNote: readVal('tuneNote'),
          uiMotionDesc,
          motionDesc: uiMotionDesc,
          motionPriority,
          motionHierarchy,
          motionRhythm,
          motionLayer: {
            ...(prevRow.motionLayer || {}),
            priority: motionPriority,
            hierarchy: motionHierarchy,
            rhythm: motionRhythm,
            desc: uiMotionDesc
          },
          combinedPrompt: readVal('combinedPrompt')
        };
      });
      proj.scriptTable = rows;
      if (U.buildBackgroundCoreSpec) {
        proj.backgroundCore = U.buildBackgroundCoreSpec(proj, rows);
      }
      if (U.buildMotionDeconstructionSpec) {
        proj.motionDeconstruction = {
          ...U.buildMotionDeconstructionSpec(proj, rows),
          benchmarkVisualLogic: proj.motionDeconstruction?.benchmarkVisualLogic || ''
        };
      }
      return rows;
    };

    const layersHost = editorPane.querySelector('#sf-layers-studio-host');
    if (layersHost && globalThis.ScriptLayersStudio?.mountInto) {
      globalThis.ScriptLayersStudio.mountInto(layersHost, proj, {
        getVisualContext,
        onExportTimelineCsv: p => exportProjectPerSecondCsv(p),
        onToast: msg => toast(msg),
        onChange: () => {},
        onMutate: (_proj, msg) => {
          if (msg) {
            toast(msg);
            renderScriptFactory();
          }
        }
      });
    }

    editorPane.querySelector('#sf-editor-project-select')?.addEventListener('change', e => {
      sfActiveEditorProjectId = e.target.value;
      renderScriptFactory();
    });
    editorPane.querySelector('#sf-auto-slice')?.addEventListener('click', () => {
      collectEditorState();
      const dur = proj.sliceSpec?.totalDurationSec || 30;
      const castMode = proj.characterSpec?.mode || 'single';
      if (U.buildAutoSlicedScriptTable) {
        proj.scriptTable = U.buildAutoSlicedScriptTable(dur, {
          castMode,
          refFrameUrl: proj.sourceCoverUrl || '',
          bgmTitle: proj.bgmTrack?.title || '',
          title: proj.title || '',
          keywords: proj.backgroundCore?.extractedKeywords || [],
          backgroundGallery: proj.backgroundCore?.candidateGallery || []
        });
        if (U.buildMotionDeconstructionSpec) {
          proj.motionDeconstruction = {
            ...U.buildMotionDeconstructionSpec(proj, proj.scriptTable),
            benchmarkVisualLogic: proj.motionDeconstruction?.benchmarkVisualLogic || ''
          };
        }
        if (U.buildBackgroundCoreSpec) {
          proj.backgroundCore = U.buildBackgroundCoreSpec(proj, proj.scriptTable);
        }
        if (U.buildBeatSyncSpec) {
          proj.beatSyncSpec = U.buildBeatSyncSpec(proj, null, { durationSec: dur });
        }
        if (U.buildPerSecondTimeline) {
          proj.secondTimeline = U.buildPerSecondTimeline(proj, proj.scriptTable, { totalDurationSec: dur, beatSyncSpec: proj.beatSyncSpec });
        }
        if (U.buildRollArchitectureSpec) {
          proj.rollArchitecture = U.buildRollArchitectureSpec(proj, proj.scriptTable, proj.secondTimeline);
        }
      }
      renderScriptFactory();
      toast(`已按 ${proj.sliceSpec?.sliceSec || 5}s/镜 自动生成 ${proj.scriptTable.length} 镜切片（背景/动效双分离）`);
    });
    editorPane.querySelector('#sf-export-csv')?.addEventListener('click', () => {
      collectEditorState();
      exportProjectScriptCsv(proj);
    });
    editorPane.querySelector('#sf-shot-add')?.addEventListener('click', () => {
      const rows = collectEditorState();
      rows.push({
        shotNo: 'S' + String(rows.length + 1).padStart(2, '0'),
        duration: '',
        shotScale: '70%主场景 + 30%主体',
        sampleTimeSec: `${rows.length * 3}s`,
        refFrameUrl: proj.sourceCoverUrl || '',
        sceneDesc: '',
        bgDesc: '',
        bgKeywords: [],
        bgImageUrl: '',
        bgCarouselSec: proj.layerPrioritySpec?.carouselIntervalSec || 3.5,
        speakerRole: proj.characterSpec?.mode === 'dual' ? '角色A' : '单人旁白',
        line: '',
        lipSyncNote: '',
        musicCue: proj.bgmTrack?.title || '',
        tuneNote: '',
        uiMotionDesc: '由上及下 UI 弹簧动效',
        motionDesc: '由上及下 UI 弹簧动效',
        motionPriority: 'P0',
        motionHierarchy: '顶层HUD → 主舞台弹簧UI',
        motionRhythm: '',
        combinedPrompt: ''
      });
      renderScriptFactory();
    });
    editorPane.querySelector('#sf-shot-save')?.addEventListener('click', async () => {
      collectEditorState();
      await saveProject(proj, `已保存 6 板块 Excel 剧本表（${proj.scriptTable.length} 镜）`);
    });
    editorPane.querySelector('#sf-view-full-plan')?.addEventListener('click', () => {
      collectEditorState();
      openScriptPlanViewerDialog(proj);
    });
    editorPane.querySelector('#sf-approve-ship-btn')?.addEventListener('click', async () => {
      collectEditorState();
      if (isAlreadyInVideo) {
        await saveProject(proj, `已更新剧本并同步视频加工厂：${proj.title}`);
      } else {
        await sendProjectToVideoFactory(proj, { fromScript: true, copyCmd: true });
      }
    });
    editorPane.querySelectorAll('[data-sf-shot-copy]').forEach(btn => {
      btn.onclick = async () => {
        const rows = collectEditorState();
        const r = rows[Number(btn.dataset.sfShotCopy)];
        if (!r) return;
        const promptText = r.combinedPrompt || `【${r.shotNo} ${r.duration}】场景：${r.sceneDesc}；动效：${r.uiMotionDesc}；口播：${r.line}`;
        try {
          await navigator.clipboard.writeText(promptText);
          toast(`已复制 ${r.shotNo} 启动词`);
        } catch {
          toast('复制失败，请手动复制');
        }
      };
    });
    editorPane.querySelectorAll('[data-sf-shot-del]').forEach(btn => {
      btn.onclick = () => {
        const rows = collectEditorState();
        const idx = Number(btn.dataset.sfShotDel);
        if (idx >= 0 && idx < rows.length) {
          rows.splice(idx, 1);
          renderScriptFactory();
        }
      };
    });
  }

  const SKILL_LABEL_MAP = {
    'video-1to1-iteration-engine': '1:1 爆款迭代引擎',
    'remotion-best-practices': 'Remotion 60FPS 动效',
    'google-flow-veo': 'Flow Veo 3.1 视频',
    'gemini-image-gen': 'Gemini 文生图',
    'minimax-male-tts': '沉稳男声配音',
    'guizang-social-card': '9:16 极简封面',
    'xhs-viral-cover-lab': '85张爆款封面库',
    'bgm-light-music-2000': '2000首免费轻音乐库',
    'herness': 'Herness 全局红线'
  };

  function resolveProjectSkills(project = {}) {
    if (Array.isArray(project.skillsUsed) && project.skillsUsed.length) return project.skillsUsed;
    const hay = `${project.title || ''} ${project.activeModel || ''} ${project.groupName || ''}`.toLowerCase();
    const list = ['video-1to1-iteration-engine'];
    if (/remotion|60fps|代码动效|标杆/.test(hay)) list.push('remotion-best-practices');
    else list.push('google-flow-veo');
    list.push('gemini-image-gen', 'minimax-male-tts', 'guizang-social-card', 'bgm-light-music-2000');
    return list;
  }

  function resolveProjectBgm(project = {}) {
    if (project.bgmTrack && project.bgmTrack.title) return project.bgmTrack;
    return {
      id: '',
      title: '未选音乐（点击选曲）',
      artist: '',
      style: '2000首免费库',
      durationText: '',
      audioUrl: '',
      isUnset: true
    };
  }

  async function loadBgmLibrary(force = false) {
    if (bgmState.loading && !force) return;
    bgmState.loading = true;
    renderBgmDialogBody();
    try {
      const qs = new URLSearchParams({ page: String(bgmState.page), limit: '24' });
      if (bgmState.style) qs.set('style', bgmState.style);
      if (bgmState.q.trim()) qs.set('q', bgmState.q.trim());
      const res = await fetch('/api/bgm/library?' + qs.toString(), { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.message || `HTTP ${res.status}`);
      bgmState.loaded = true;
      bgmState.total = Number(data.total || 2000);
      bgmState.matched = Number(data.matched || 0);
      bgmState.totalPages = Number(data.totalPages || 1);
      bgmState.styles = Array.isArray(data.styles) ? data.styles : [];
      bgmState.items = Array.isArray(data.items) ? data.items : [];
      bgmState.error = '';
    } catch (err) {
      bgmState.error = '读取免费轻音乐库失败：' + (err?.message || '网络异常');
    } finally {
      bgmState.loading = false;
      renderBgmDialogBody();
    }
  }

  function renderBgmDialogBody() {
    const dlg = document.getElementById('pc-bgm-library-dialog');
    if (!dlg) return;
    const summaryEl = dlg.querySelector('#pc-bgm-summary');
    const styleEl = dlg.querySelector('#pc-bgm-style');
    const listEl = dlg.querySelector('#pc-bgm-list');
    const pagerEl = dlg.querySelector('#pc-bgm-pager');
    const styleChipsEl = dlg.querySelector('#pc-bgm-style-chips');
    const clearBtn = dlg.querySelector('#pc-bgm-clear');
    const targetProj = bgmState.targetProjectId ? projects.find(p => p.id === bgmState.targetProjectId) : null;
    const hasBindTarget = Boolean(targetProj || typeof bgmState.onSelect === 'function');
    const targetLabel = bgmState.targetTitle || targetProj?.title || '';
    const activeBgmId = bgmState.currentTrack?.id || targetProj?.bgmTrack?.id || '';
    if (clearBtn) {
      clearBtn.hidden = !(hasBindTarget && (bgmState.currentTrack || targetProj?.bgmTrack));
    }
    if (styleEl && bgmState.styles.length && styleEl.options.length <= 1) {
      styleEl.innerHTML = `<option value="">全部曲风 (${bgmState.total})</option>` +
        bgmState.styles.map(s => `<option value="${esc(s.name)}" ${bgmState.style === s.name ? 'selected' : ''}>${esc(s.name)} (${s.count})</option>`).join('');
    }
    if (styleChipsEl) {
      const quickStyles = bgmState.styles.length
        ? bgmState.styles.map(s => s.name)
        : ['科技极简干货', 'Lo-Fi 轻松律动', '暗黑质感卡点', '抖音爆款节奏', '温暖电影氛围', '治愈轻音乐钢琴'];
      styleChipsEl.innerHTML = `<button type="button" class="pc-btn ${bgmState.style === '' ? 'primary' : ''}" data-bgm-quick-style="">全部</button>` +
        quickStyles.slice(0, 6).map(st => `<button type="button" class="pc-btn ${bgmState.style === st ? 'primary' : ''}" data-bgm-quick-style="${esc(st)}">${esc(st)}</button>`).join('');
    }
    if (summaryEl) {
      summaryEl.textContent = hasBindTarget
        ? `当前为「${targetLabel || '当前视频'}」选配 BGM · 共 ${bgmState.total} 首免版权轻音乐/抖音风（匹配 ${bgmState.matched} 首）`
        : `云端免费轻音乐库：共 ${bgmState.total} 首 CC 可商用曲目（匹配 ${bgmState.matched} 首）· 严禁使用程序合成杂乱音效`;
    }
    if (listEl) {
      listEl.innerHTML = bgmState.error
        ? `<div class="empty">${esc(bgmState.error)}</div>`
        : (bgmState.items.length ? bgmState.items.map(t => {
          const isCurrent = Boolean(activeBgmId && activeBgmId === t.id);
          return `
          <div class="pc-bgm-item ${isCurrent ? 'is-selected' : ''}">
            <div class="pc-bgm-item-top">
              <strong>${isCurrent ? '✓ ' : ''}${esc(t.title)}</strong>
              <span class="pc-bgm-style-tag">${esc(t.style || '轻音乐')}</span>
            </div>
            <div class="pc-bgm-item-meta">${esc(t.artist || 'CC 创作者')} · ${esc(t.durationText || '02:30')} · ${esc(String(t.bpm || 96))} BPM · ${esc(t.license || 'CC')}</div>
            <div class="pc-bgm-item-ops">
              <button type="button" class="pc-btn" data-bgm-play="${esc(t.audioUrl)}" data-bgm-title="${esc(t.title)}">▶ 试听</button>
              ${hasBindTarget
                ? `<button type="button" class="pc-btn primary" data-bgm-bind="${esc(t.id)}">${isCurrent ? '已选当前' : '设为本片 BGM'}</button>`
                : `<button type="button" class="pc-btn" data-bgm-copy="${esc(t.audioUrl)}">复制直链</button>`}
            </div>
          </div>`;
        }).join('') : `<div class="empty">${bgmState.loading ? '正在加载 2,000 首免费轻音乐库…' : '暂无匹配曲目'}</div>`);
    }
    if (pagerEl) {
      pagerEl.innerHTML = `
        <span>第 ${bgmState.page} / ${bgmState.totalPages} 页</span>
        <div style="display:flex;gap:6px;">
          <button type="button" class="pc-btn" id="pc-bgm-prev" ${bgmState.page <= 1 ? 'disabled' : ''}>上一页</button>
          <button type="button" class="pc-btn" id="pc-bgm-next" ${bgmState.page >= bgmState.totalPages ? 'disabled' : ''}>下一页</button>
        </div>
      `;
      pagerEl.querySelector('#pc-bgm-prev')?.addEventListener('click', () => { if (bgmState.page > 1) { bgmState.page--; void loadBgmLibrary(true); } });
      pagerEl.querySelector('#pc-bgm-next')?.addEventListener('click', () => { if (bgmState.page < bgmState.totalPages) { bgmState.page++; void loadBgmLibrary(true); } });
    }
  }

  function openBgmLibraryDialog(targetOrOpts = '') {
    const opts = (targetOrOpts && typeof targetOrOpts === 'object') ? targetOrOpts : { targetProjectId: targetOrOpts };
    bgmState.targetProjectId = opts.targetProjectId || '';
    bgmState.targetTitle = opts.title || '';
    bgmState.currentTrack = opts.currentTrack || null;
    bgmState.onSelect = typeof opts.onSelect === 'function' ? opts.onSelect : null;
    let dlg = document.getElementById('pc-bgm-library-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'pc-bgm-library-dialog';
      dlg.style.cssText = 'width:min(940px,94vw);max-height:86vh;border:1px solid #d1dfd5;border-radius:16px;padding:0;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.22);';
      dlg.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #e5eee8;background:#f8fbf9;">
          <div>
            <strong style="font-size:16px;">🎵 免费轻音乐 &amp; 抖音风 BGM 库（2,000 首）</strong>
            <div style="font-size:12px;color:#476152;margin-top:2px;">统一选用真实免版权轻音乐/节奏直链，加工混剪时自动按 -28 LUFS 侧链闪避合入。</div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            <button type="button" class="pc-btn" id="pc-bgm-clear" hidden style="color:#b91c1c;">✕ 清除音乐</button>
            <button type="button" class="pc-btn" id="pc-bgm-close">关闭</button>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;padding:10px 18px;border-bottom:1px solid #eef4f0;background:#fff;align-items:center;">
          <input type="search" id="pc-bgm-search" placeholder="搜曲名、风格、情绪（如 钢琴 / Lo-Fi / 卡点 / 电影）" style="flex:1;min-width:220px;padding:7px 10px;border:1px solid #cbd9cf;border-radius:8px;font-size:13px;">
          <select id="pc-bgm-style" style="padding:7px 10px;border:1px solid #cbd9cf;border-radius:8px;font-size:13px;">
            <option value="">全部曲风</option>
          </select>
          <button type="button" class="pc-btn" id="pc-bgm-random">🎲 换一批</button>
          <audio id="pc-bgm-audio" controls style="height:34px;max-width:250px;"></audio>
        </div>
        <div id="pc-bgm-style-chips" style="display:flex;flex-wrap:wrap;gap:6px;padding:8px 18px;border-bottom:1px solid #eef4f0;background:#fcfefd;"></div>
        <div id="pc-bgm-summary" style="padding:8px 18px;font-size:12px;color:#14532d;background:#f1f9f3;border-bottom:1px solid #d8ecde;"></div>
        <div id="pc-bgm-list" style="overflow-y:auto;max-height:48vh;padding:12px 18px;display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:10px;background:#fff;"></div>
        <div id="pc-bgm-pager" style="display:flex;align-items:center;justify-content:space-between;padding:10px 18px;border-top:1px solid #e5eee8;background:#f8fbf9;font-size:12.5px;"></div>
      `;
      document.body.append(dlg);
      dlg.querySelector('#pc-bgm-close').onclick = () => {
        dlg.querySelector('#pc-bgm-audio')?.pause();
        dlg.close();
      };
      dlg.querySelector('#pc-bgm-clear').onclick = async () => {
        if (typeof bgmState.onSelect === 'function') {
          await bgmState.onSelect(null);
          dlg.querySelector('#pc-bgm-audio')?.pause();
          dlg.close();
          return;
        }
        const proj = projects.find(p => p.id === bgmState.targetProjectId);
        if (proj) {
          proj.bgmTrack = null;
          await saveProject(proj, '已清除本片 BGM');
          dlg.querySelector('#pc-bgm-audio')?.pause();
          dlg.close();
        }
      };
      dlg.querySelector('#pc-bgm-style-chips').addEventListener('click', e => {
        const btn = e.target.closest('button[data-bgm-quick-style]');
        if (!btn) return;
        bgmState.style = btn.dataset.bgmQuickStyle || '';
        bgmState.page = 1;
        const sel = dlg.querySelector('#pc-bgm-style');
        if (sel) sel.value = bgmState.style;
        void loadBgmLibrary(true);
      });
      let bgmTimer = null;
      dlg.querySelector('#pc-bgm-search').oninput = e => {
        bgmState.q = e.target.value;
        bgmState.page = 1;
        clearTimeout(bgmTimer);
        bgmTimer = setTimeout(() => void loadBgmLibrary(true), 240);
      };
      dlg.querySelector('#pc-bgm-style').onchange = e => {
        bgmState.style = e.target.value;
        bgmState.page = 1;
        void loadBgmLibrary(true);
      };
      dlg.querySelector('#pc-bgm-random').onclick = () => {
        bgmState.page = Math.max(1, Math.min(bgmState.totalPages || 20, Math.floor(Math.random() * Math.min(20, bgmState.totalPages || 10)) + 1));
        void loadBgmLibrary(true);
      };
      dlg.querySelector('#pc-bgm-list').addEventListener('click', async e => {
        const btn = e.target.closest('button');
        if (!btn) return;
        if (btn.dataset.bgmPlay) {
          const audio = dlg.querySelector('#pc-bgm-audio');
          audio.src = btn.dataset.bgmPlay;
          try { await audio.play(); toast(`正在试听：${btn.dataset.bgmTitle || 'BGM'}`); } catch { toast('请点击播放器播放键试听'); }
          return;
        }
        if (btn.dataset.bgmCopy) {
          await navigator.clipboard?.writeText(btn.dataset.bgmCopy).catch(() => {});
          toast('已复制 BGM 音频直链');
          return;
        }
        if (btn.dataset.bgmBind) {
          const track = bgmState.items.find(x => x.id === btn.dataset.bgmBind);
          if (!track) return;
          const trackPayload = { id: track.id, title: track.title, artist: track.artist, style: track.style, durationText: track.durationText, audioUrl: track.audioUrl };
          if (typeof bgmState.onSelect === 'function') {
            btn.disabled = true;
            try {
              await bgmState.onSelect(trackPayload);
              dlg.querySelector('#pc-bgm-audio')?.pause();
              dlg.close();
            } finally {
              btn.disabled = false;
            }
            return;
          }
          const proj = projects.find(p => p.id === bgmState.targetProjectId);
          if (proj) {
            proj.bgmTrack = trackPayload;
            const curSkills = new Set(resolveProjectSkills(proj));
            curSkills.add('bgm-light-music-2000');
            proj.skillsUsed = [...curSkills];
            await saveProject(proj, `已为本片绑定 BGM：${track.title}`);
            dlg.querySelector('#pc-bgm-audio')?.pause();
            dlg.close();
          }
        }
      });
    }
    renderBgmDialogBody();
    dlg.showModal();
    if (!bgmState.loaded) void loadBgmLibrary(true);
  }

  function renderWorkflowDetailDrawer(project) {
    const nodes = Array.isArray(project.nodes) ? project.nodes : [];
    const normKind = n => n?.kind || (n?.type === 'script' ? 'script' : n?.type === 'image' ? 'image' : n?.type === 'video' ? 'clip' : n?.type === 'brief' ? 'brief' : 'final');
    const imageNodes = nodes.filter(n => normKind(n) === 'image');
    const clipNodes = nodes.filter(n => normKind(n) === 'clip');
    const finalNode = nodes.find(n => normKind(n) === 'final');

    const curStep = U.deriveStep(project);
    const tt = U.deriveTaskType ? U.deriveTaskType(project) : 'video';
    const stage2Keys = new Set(tt === 'graphic' ? ['image', 'excel', 'done'] : ['image', 'video', 'voice', 'bgm', 'post', 'qa', 'done']);
    const rawStepKey = activeStepTabByProject.get(project.id) || curStep;
    const curStepKey = stage2Keys.has(rawStepKey) ? rawStepKey : 'image';
    const isExpanded = expandedCenterIds.has(project.id);
    const imgImgs = imageNodes.map(n => {
      const rawUrl = n.imageUrl || n.data?.imageUrl || (n.driveId ? `https://drive.google.com/thumbnail?id=${n.driveId}&sz=w600` : '');
      const src = rawUrl ? (U.toProxyCoverUrl ? U.toProxyCoverUrl(rawUrl) : rawUrl) : '';
      return { title: n.frameRole || n.title || '关键帧', src, prompt: n.prompt || n.data?.prompt || '', status: n.status || '待生成' };
    });
    const t2iPrompt = imgImgs.map(x => x.prompt).filter(Boolean).join('\n') || '【Gemini 文生图】按定稿剧本生成 9:16 深色曜石高密视觉首尾帧（无数字人、无水印）';
    const i2vPrompt = clipNodes.map(n => n.prompt || n.data?.prompt || '').filter(Boolean).join('\n') || '【Google Flow 图生视频】Veo 3.1 Fast ≤15s 短切片锁图推演（前0.2s稳锁首帧、末0.3s稳锁尾帧）';
    const clipSpec = clipNodes[0]?.modelSpec || 'Google Flow Veo 3.1 Fast / Remotion 60FPS';
    const voiceInfo = project.voiceSpec || '沉稳磁性男声 male-qn-jingying-jingpin · hiCreator 读 Hi Creator';
    const bgm = resolveProjectBgm(project);

    let paneHtml = '';
    if (tt === 'graphic') {
      const gm = project.graphicMeta || {};
      const imgs = Array.isArray(gm.sourceImages) ? gm.sourceImages : [];
      if (curStepKey === 'excel') {
        paneHtml = `
          <div class="pc-loop-pane">
            <div class="pc-loop-kv">
              <div><span>精确六列 Excel</span><strong>标题｜正文｜标签｜评论任务兼职｜兼职大号评论1｜兼职小号评论2</strong></div>
              <div><span>交付链接</span><strong>${gm.excelUrl ? `<a href="${esc(gm.excelUrl)}" target="_blank" rel="noopener noreferrer">下载六列 Excel ↗</a>` : '生成后自动写入 Google Drive'}</strong></div>
            </div>
          </div>`;
      } else if (curStepKey === 'image') {
        paneHtml = `
          <div class="pc-loop-pane">
            ${imgs.length ? `<div class="pc-wf-thumbs">${imgs.slice(0, 4).map(x => x.url ? `<img src="${esc(U.toProxyCoverUrl ? U.toProxyCoverUrl(x.url) : x.url)}" alt="${esc(x.name || '原图')}" loading="lazy" referrerpolicy="no-referrer">` : '').join('')}</div>` : ''}
            <div class="pc-loop-kv">
              <div><span>原图顺序</span><strong>${imgs.length ? `已锁定 ${imgs.length} 张原图` : '按对标笔记自动提取'}</strong></div>
              <div><span>像素比例校验</span><strong>${gm.ratio34Verified ? '✅ 精确 3:4 已核验' : '强制核验精确 3:4 像素比例'}</strong></div>
            </div>
          </div>`;
      } else {
        paneHtml = `
          <div class="pc-loop-pane">
            <div class="pc-loop-kv">
              <div><span>图文来源</span><strong>${esc(gm.sourceNoteId ? `小红书笔记 ${gm.sourceNoteId}` : (project.sourceUrl || '自主选题'))}</strong></div>
              <div><span>交付状态</span><strong>${Number(gm.variantCount || 3)} 版 3:4 图包 · ${gm.excelUrl ? 'Excel 已就绪' : '待出图表'}</strong></div>
            </div>
          </div>`;
      }
      return `<div class="pc-workflow-drawer pc-loop-workbench">${paneHtml}</div>`;
    }

    if (curStepKey === 'image') {
      const handoffFile = project.handoffJsonPath || project.directorBriefPath || '已继承定稿剧本交接包（04 锁图防发散）';
      const convMeta = [
        project.stage1ConvId ? `剧本来源: ${project.stage1ConvId.slice(0, 8)}` : '',
        project.stage2ConvId ? `出片对话: ${project.stage2ConvId.slice(0, 8)}` : ''
      ].filter(Boolean).join(' · ');
      paneHtml = `
        <div class="pc-loop-pane">
          ${imgImgs.some(x => x.src) ? `<div class="pc-wf-thumbs">${imgImgs.filter(x => x.src).slice(0, 4).map(x => `<img src="${esc(x.src)}" alt="${esc(x.title)}" loading="lazy" referrerpolicy="no-referrer">`).join('')}</div>` : ''}
          <p class="pc-wf-text">${esc(t2iPrompt)}</p>
          <div class="pc-handoff-meta">
            <span>交接包（只读）：<code>${esc(handoffFile)}</code>${convMeta ? ` · ${esc(convMeta)}` : ''}</span>
            <div class="pc-bgm-inline-ops">
              <button type="button" class="pc-btn" data-sf-view-script="${esc(project.id)}">📖 查看完整剧本</button>
              <button type="button" class="pc-btn" data-pc-goto-script="${esc(project.id)}">去剧本加工厂微调 ↗</button>
              <button type="button" class="pc-btn" data-pc-copy-stage2="${esc(project.id)}">📋 复制对话2指令</button>
            </div>
          </div>
        </div>`;
    } else if (curStepKey === 'video') {
      paneHtml = `
        <div class="pc-loop-pane">
          <div class="pc-loop-kv">
            <div><span>渲染引擎</span><strong>${esc(clipSpec)}</strong></div>
            <div><span>帧率规格</span><strong>真 60FPS · ≤15s 短切片稳锁 · 由上及下 UI 动效</strong></div>
          </div>
          ${isExpanded ? `<p class="pc-wf-text">${esc(i2vPrompt)}</p>` : ''}
        </div>`;
    } else if (curStepKey === 'voice') {
      const vt = project.voiceTrack;
      const vDisplay = vt?.name ? `${vt.name} (${vt.id})${vt.pinned ? ' · ★ 固定男声' : ''}` : voiceInfo;
      paneHtml = `
        <div class="pc-loop-pane">
          <div class="pc-loop-kv">
            <div><span>整条连贯音轨</span><strong>${esc(vDisplay)}</strong></div>
            <div><span>气口对齐</span><strong>整条音轨直出，视频切片严密对齐人声节拍</strong></div>
          </div>
          <div class="pc-bgm-inline-ops">
            <button type="button" class="pc-btn primary" data-pc-pick-voice="${esc(project.id)}">🎙️ 选择 / 更换音色</button>
          </div>
        </div>`;
    } else if (curStepKey === 'bgm') {
      paneHtml = `
        <div class="pc-loop-pane">
          <div class="pc-loop-kv">
            <div><span>当前轻音乐 BGM</span><strong>${bgm.isUnset ? '🔇 未选音乐（点击右侧选曲）' : `🎵 ${esc(bgm.title)}（${esc(bgm.style || '轻音乐')} · ${esc(bgm.durationText || '03:00')}）`}</strong></div>
            <div><span>曲库来源</span><strong>2,000 首免费 CC 轻音乐/抖音风库（禁合成音效）</strong></div>
          </div>
          <div class="pc-bgm-inline-ops">
            ${bgm.audioUrl ? `<audio controls preload="none" src="${esc(bgm.audioUrl)}" style="height:30px;max-width:240px;"></audio>` : ''}
            <button type="button" class="pc-btn primary" data-pc-pick-bgm="${esc(project.id)}">${bgm.isUnset ? '🎵 选择音乐（2000首免费库）' : '🎵 从 2000 首免费库换曲'}</button>
          </div>
        </div>`;
    } else if (curStepKey === 'post') {
      paneHtml = `
        <div class="pc-loop-pane">
          <div class="pc-loop-kv">
            <div><span>声音终混</span><strong>FFmpeg -14.8 LUFS · 人声闪避 BGM</strong></div>
            <div><span>字幕规范</span><strong>安全区单行粗黑边字 · 禁双字幕/孤字</strong></div>
          </div>
          ${isExpanded ? `<p class="pc-wf-text">${esc(finalNode?.specText || '1080×1920 · 真 60FPS · -14.8 LUFS 演播室级终混')}</p>` : ''}
        </div>`;
    } else if (curStepKey === 'qa') {
      paneHtml = `
        <div class="pc-loop-pane">
          <div class="pc-loop-kv">
            <div><span>封面与质检</span><strong>guizang 9:16 封面 + ROI 边框检测</strong></div>
            <div><span>盲审门禁</span><strong>≥88 分放行预览 · &lt;88 分强制打回 04 锁图重修</strong></div>
          </div>
          <div class="pc-bgm-inline-ops">
            <button type="button" class="pc-btn warn" data-pc-bounce-qa="${esc(project.id)}">↻ 盲审&lt;88 打回 04 锁图重修</button>
            <button type="button" class="pc-btn" data-pc-back-script="${esc(project.id)}">↩ 剧本问题·退回剧本加工厂</button>
          </div>
        </div>`;
    } else {
      paneHtml = `
        <div class="pc-loop-pane">
          <div class="pc-loop-kv">
            <div><span>样片审核交付</span><strong>${esc(finalNode?.linkedVideoId || project.linkedVideoId || '待出片后直传 Drive 边缘流')}</strong></div>
            <div><span>飞书同步</span><strong>样片审核通过进「成片待发布」，定版后同步飞书</strong></div>
          </div>
          <div class="pc-bgm-inline-ops">
            ${project.linkedVideoId
              ? `<button type="button" class="pc-btn primary" data-pc-goto-preview="${esc(project.linkedVideoId)}">打开样片审核 →</button>`
              : `<button type="button" class="pc-btn" data-pc-complete="${esc(project.id)}">直出到样片审核</button>`}
            <button type="button" class="pc-btn" data-pc-open-canvas="${esc(project.id)}">打开生产画布</button>
          </div>
        </div>`;
    }

    return `<div class="pc-workflow-drawer pc-loop-workbench">${paneHtml}</div>`;
  }

  function openVoiceLibraryDialog(targetOrOpts = '') {
    const opts = (targetOrOpts && typeof targetOrOpts === 'object') ? targetOrOpts : { targetProjectId: targetOrOpts };
    voicePickerState.targetProjectId = opts.targetProjectId || '';
    voicePickerState.targetTitle = opts.title || '';
    voicePickerState.currentVoiceId = opts.currentVoice?.id || opts.currentVoiceId || '';
    voicePickerState.onSelect = typeof opts.onSelect === 'function' ? opts.onSelect : null;

    let dlg = document.getElementById('pc-voice-library-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'pc-voice-library-dialog';
      dlg.style.cssText = 'width:min(940px,94vw);max-height:86vh;border:1px solid #d1dfd5;border-radius:16px;padding:0;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.22);';
      dlg.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #e5eee8;background:#f8fbf9;">
          <div>
            <strong style="font-size:16px;">🎙️ 全量音色库（${(globalThis.VoiceCatalog || []).length} 款 · 含固定男声优选）</strong>
            <div id="pc-vl-subtitle" style="font-size:12px;color:#476152;margin-top:2px;">已永久固化 #64 实测认可男声「精英青年音色-beta (male-qn-jingying-jingpin)」，支持固定常用音色与按题材选配。</div>
          </div>
          <button type="button" class="pc-btn" id="pc-vl-close">关闭</button>
        </div>
        <div id="pc-vl-pinned-strip" style="padding:10px 18px;border-bottom:1px solid #d8ecde;background:#f2faf4;display:flex;flex-wrap:wrap;align-items:center;gap:8px;"></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;padding:10px 18px;border-bottom:1px solid #eef4f0;background:#fff;align-items:center;">
          <input type="search" id="pc-vl-search" placeholder="搜索音色名、ID、场景（如 磁性 / 粤语 / 精英 / 萌宠 / English）" style="flex:1;min-width:220px;padding:7px 10px;border:1px solid #cbd9cf;border-radius:8px;font-size:13px;">
          <select id="pc-vl-lang" style="padding:7px 10px;border:1px solid #cbd9cf;border-radius:8px;font-size:13px;">
            <option value="">全部语种</option>
            <option value="中文" selected>中文普通话</option>
            <option value="粤语">粤语</option>
            <option value="英文">英文</option>
            <option value="多语种">海外多语种</option>
          </select>
          <select id="pc-vl-gender" style="padding:7px 10px;border:1px solid #cbd9cf;border-radius:8px;font-size:13px;">
            <option value="">全部性别</option>
            <option value="男声">男声</option>
            <option value="女声">女声</option>
            <option value="角色/通用">角色/通用</option>
          </select>
          <audio id="pc-vl-audio" controls style="height:34px;max-width:240px;"></audio>
        </div>
        <div id="pc-vl-summary" style="padding:7px 18px;font-size:12px;color:#14532d;background:#f8fbf9;border-bottom:1px solid #e5eee8;"></div>
        <div id="pc-vl-list" style="overflow-y:auto;max-height:48vh;padding:10px 18px;display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:10px;background:#fff;"></div>
      `;
      document.body.append(dlg);
      dlg.querySelector('#pc-vl-close').onclick = () => {
        dlg.querySelector('#pc-vl-audio')?.pause();
        dlg.close();
      };

      const applyVoiceSelection = async (voiceObj, btn) => {
        const pinnedSet = new Set(getPinnedVoices().map(p => p.id));
        const payload = {
          id: voiceObj.id,
          name: voiceObj.name,
          lang: voiceObj.lang || '中文',
          gender: voiceObj.gender || '男声',
          scene: voiceObj.scene || '商业干货/个人IP',
          pinned: pinnedSet.has(voiceObj.id),
          speed: voiceObj.recommendedSpeed || (voiceObj.id === 'male-qn-jingying-jingpin' ? 1.14 : 1.0)
        };
        if (typeof voicePickerState.onSelect === 'function') {
          if (btn) btn.disabled = true;
          try {
            await voicePickerState.onSelect(payload);
            dlg.querySelector('#pc-vl-audio')?.pause();
            dlg.close();
          } finally {
            if (btn) btn.disabled = false;
          }
          return;
        }
        const proj = projects.find(p => p.id === voicePickerState.targetProjectId);
        if (proj) {
          proj.voiceTrack = payload;
          proj.voiceSpec = `MiniMax ${payload.pinned ? '固定男声 ' : ''}${payload.id}（${payload.name}）· ${payload.speed}x · -14.8 LUFS`;
          await saveProject(proj, `已为本片绑定音色：${payload.name}`);
          dlg.querySelector('#pc-vl-audio')?.pause();
          dlg.close();
        }
      };

      const renderVoices = () => {
        const all = Array.isArray(globalThis.VoiceCatalog) ? globalThis.VoiceCatalog : [];
        const pinnedList = getPinnedVoices();
        const pinnedIds = new Set(pinnedList.map(v => v.id));
        const basePinnedIds = new Set((Array.isArray(globalThis.PinnedVoices) ? globalThis.PinnedVoices : []).map(v => v.id));
        const targetProj = voicePickerState.targetProjectId ? projects.find(p => p.id === voicePickerState.targetProjectId) : null;
        const hasBindTarget = Boolean(targetProj || typeof voicePickerState.onSelect === 'function');
        const activeId = voicePickerState.currentVoiceId || targetProj?.voiceTrack?.id || '';
        const targetLabel = voicePickerState.targetTitle || targetProj?.title || '';

        const subtitleEl = dlg.querySelector('#pc-vl-subtitle');
        if (subtitleEl) {
          subtitleEl.textContent = hasBindTarget
            ? `当前为「${targetLabel || '当前视频'}」选配音色 · 点击「★ 固定男声」一键直选或下方全量检索`
            : '已永久固化 #64 实测认可男声「精英青年音色-beta (male-qn-jingying-jingpin)」，支持固定常用音色与按题材选配。';
        }

        const pinnedStrip = dlg.querySelector('#pc-vl-pinned-strip');
        if (pinnedStrip) {
          const femaleTests = Array.isArray(U.FEMALE_TEST_VOICES) ? U.FEMALE_TEST_VOICES : [
            { id: 'female-shaonv-jingpin', name: '少女音色-beta（女声测试）', lang: '中文', gender: '女声', scene: '口播教程/Nana v6 EQ', speed: 1.22 },
            { id: 'female-yujie-jingpin', name: '御姐音色-beta（女声测试）', lang: '中文', gender: '女声', scene: '商业干货/干练女声', speed: 1.16 }
          ];
          pinnedStrip.innerHTML = `<strong style="font-size:12px;color:#14532d;">★ 固定男声：</strong>` +
            pinnedList.map(pv => {
              const isCur = activeId === pv.id;
              return `
                <button type="button" class="pc-btn ${isCur ? 'primary' : ''}" data-vl-pick-pinned="${esc(pv.id)}" title="${esc(pv.pinnedLabel || pv.id)}">
                  ${isCur ? '✓ ' : '★ '}${esc(pv.name)}${pv.id === 'male-qn-jingying-jingpin' ? ' (#64)' : ''}
                </button>
              `;
            }).join('') +
            `<strong style="font-size:12px;color:#0369a1;margin-left:8px;">🧪 女声口播测试：</strong>` +
            femaleTests.map(fv => {
              const isCur = activeId === fv.id;
              return `
                <button type="button" class="pc-btn ${isCur ? 'primary' : ''}" data-vl-pick-pinned="${esc(fv.id)}" title="${esc(fv.scene || fv.id)}">
                  ${isCur ? '✓ ' : '🧪 '}${esc(fv.name)} (${fv.speed}x)
                </button>
              `;
            }).join('');
        }

        const q = (dlg.querySelector('#pc-vl-search').value || '').trim().toLowerCase();
        const lang = dlg.querySelector('#pc-vl-lang').value;
        const gender = dlg.querySelector('#pc-vl-gender').value;
        const matched = all.filter(v =>
          (!lang || v.lang === lang) &&
          (!gender || v.gender === gender) &&
          (!q || `${v.name} ${v.id} ${v.scene} ${v.desc || ''}`.toLowerCase().includes(q))
        ).sort((a, b) => (pinnedIds.has(b.id) ? 1 : 0) - (pinnedIds.has(a.id) ? 1 : 0));

        dlg.querySelector('#pc-vl-summary').textContent = `当前筛选：${matched.length} / ${all.length} 款官方系统音色（固定男声优先置顶；粤语剧情选粤语池；拟人剧多角独立绑定）`;
        dlg.querySelector('#pc-vl-list').innerHTML = matched.slice(0, 120).map(v => {
          const isPin = pinnedIds.has(v.id);
          const isBasePin = basePinnedIds.has(v.id);
          const isCur = activeId === v.id;
          return `
          <div style="border:1px solid ${isCur ? '#176334' : isPin ? '#86efac' : '#e2e8f0'};border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:6px;background:${isPin ? '#f5fbf7' : '#f8fafc'};">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
              <strong style="font-size:13px;color:#0f172a;">${isPin ? '★ ' : ''}${esc(v.name)}</strong>
              <span style="font-size:11px;padding:2px 6px;border-radius:999px;background:#e0f2fe;color:#0369a1;white-space:nowrap;">${esc(v.lang)} · ${esc(v.gender)}</span>
            </div>
            <div style="font-size:11px;color:#64748b;word-break:break-all;">ID: <code>${esc(v.id)}</code></div>
            <div style="font-size:11px;color:#047857;">适配：${esc(v.pinnedLabel || v.scene)}</div>
            <div style="display:flex;gap:5px;margin-top:auto;flex-wrap:wrap;">
              ${hasBindTarget ? `<button type="button" class="pc-btn primary" data-vl-bind="${esc(v.id)}" style="flex:1;padding:5px 8px;font-size:12px;">${isCur ? '✓ 已选' : '设为本片音色'}</button>` : ''}
              <button type="button" class="pc-btn ${hasBindTarget ? '' : 'primary'}" data-vl-play="${esc(v.id)}" data-vl-lang="${esc(v.lang)}" style="padding:5px 8px;font-size:12px;">▶ 试听</button>
              <button type="button" class="pc-btn" data-vl-pin="${esc(v.id)}" ${isBasePin ? 'disabled title="全局永久固定男声"' : ''} style="padding:5px 8px;font-size:12px;">${isPin ? '★ 固定' : '☆ 固定'}</button>
              <button type="button" class="pc-btn" data-vl-copy="${esc(v.id)}" style="padding:5px 8px;font-size:12px;">复制</button>
            </div>
          </div>`;
        }).join('') || '<div style="grid-column:1/-1;padding:24px;text-align:center;color:#64748b;">暂无匹配音色，请调整筛选条件</div>';
      };

      dlg.querySelector('#pc-vl-search').oninput = renderVoices;
      dlg.querySelector('#pc-vl-lang').onchange = renderVoices;
      dlg.querySelector('#pc-vl-gender').onchange = renderVoices;
      dlg.querySelector('#pc-vl-pinned-strip').addEventListener('click', async e => {
        const btn = e.target.closest('button[data-vl-pick-pinned]');
        if (!btn) return;
        const vid = btn.dataset.vlPickPinned;
        const femaleTests = Array.isArray(U.FEMALE_TEST_VOICES) ? U.FEMALE_TEST_VOICES : [];
        const voiceObj = getPinnedVoices().find(v => v.id === vid) || femaleTests.find(v => v.id === vid) || (globalThis.VoiceCatalog || []).find(v => v.id === vid);
        if (!voiceObj) return;
        if (typeof voicePickerState.onSelect === 'function' || voicePickerState.targetProjectId) {
          await applyVoiceSelection(voiceObj, btn);
        } else {
          await navigator.clipboard?.writeText(vid).catch(() => {});
          toast(`已复制音色 ID：${vid}`);
        }
      });
      dlg.querySelector('#pc-vl-list').addEventListener('click', async e => {
        const btn = e.target.closest('button');
        if (!btn) return;
        if (btn.dataset.vlCopy) {
          await navigator.clipboard?.writeText(btn.dataset.vlCopy).catch(() => {});
          btn.textContent = '✓';
          setTimeout(() => { btn.textContent = '复制'; }, 1200);
          return;
        }
        if (btn.dataset.vlPin) {
          const next = togglePinVoice(btn.dataset.vlPin);
          renderVoices();
          toast(next ? '已加入固定音色快捷栏' : '已取消固定');
          return;
        }
        if (btn.dataset.vlBind) {
          const all = Array.isArray(globalThis.VoiceCatalog) ? globalThis.VoiceCatalog : [];
          const voiceObj = all.find(v => v.id === btn.dataset.vlBind);
          if (voiceObj) await applyVoiceSelection(voiceObj, btn);
          return;
        }
        if (btn.dataset.vlPlay) {
          const vid = btn.dataset.vlPlay;
          const lang = btn.dataset.vlLang || '中文';
          if (!shouldProbeLocalAccel()) {
            toast(`已定位「${vid}」；公网免弹窗模式不直连本机，可直接点「设为本片音色」在加工时合成`);
            return;
          }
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

  function renderCenter() {
    if (!root || root.hidden) return;
    const { queueTabBtn, canvasTabBtn, topControls, queuePane, canvasPane } = ensureShell();
    queueTabBtn.setAttribute('aria-selected', String(activeTab === 'queue'));
    canvasTabBtn.setAttribute('aria-selected', String(activeTab === 'canvas'));
    queuePane.hidden = activeTab !== 'queue';
    canvasPane.hidden = activeTab !== 'canvas';

    const { videoFactory } = U.partitionFactories(projects);
    const summary = U.summarizePipeline(projects, maxConcurrency);
    const clusterCap = U.summarizeClusterCapacity
      ? U.summarizeClusterCapacity(runnerCloudState.runners, projects, maxConcurrency)
      : { hasOnlineCluster: false, onlineCount: 0, activeConcurrency: summary.activeConcurrency, maxConcurrency: summary.maxConcurrency, isOverCapacity: summary.isOverCapacity };

    topControls.innerHTML = `
      <span class="pc-conc-pill ${clusterCap.isOverCapacity ? 'is-over' : ''}" title="${clusterCap.hasOnlineCluster ? `在线集群合计上限（在线 ${clusterCap.onlineCount} 台）` : '本机前端并发上限'}">
        ${clusterCap.hasOnlineCluster ? `执行 ${clusterCap.runningSlots ?? clusterCap.activeConcurrency}/${clusterCap.maxConcurrency} · 待领 ${clusterCap.waitingClaimCount ?? 0}` : `并发 ${clusterCap.activeConcurrency} / ${clusterCap.maxConcurrency}`}
        <span class="pc-conc-ctrl" aria-label="调整单机并发参考上限">
          <button type="button" id="pc-conc-dec" title="减少并发">－</button>
          <button type="button" id="pc-conc-inc" title="增加并发">＋</button>
        </span>
      </span>
      <button type="button" class="pc-btn" id="pc-bgm-library-btn">轻音乐库 (${bgmState.total})</button>
      <button type="button" class="pc-btn" id="pc-voice-library-btn">音色库 (${(globalThis.VoiceCatalog || []).length})</button>
      <button type="button" class="pc-btn" id="pc-refresh-btn">${loading ? '载入中…' : '刷新'}</button>
    `;

    topControls.querySelector('#pc-conc-dec').onclick = () => { saveMaxConcurrency(maxConcurrency - 1); renderAll(); };
    topControls.querySelector('#pc-conc-inc').onclick = () => { saveMaxConcurrency(maxConcurrency + 1); renderAll(); };
    topControls.querySelector('#pc-bgm-library-btn').onclick = () => openBgmLibraryDialog('');
    topControls.querySelector('#pc-voice-library-btn').onclick = () => openVoiceLibraryDialog('');
    topControls.querySelector('#pc-refresh-btn').onclick = () => void loadProjects(true);

    const clusterHost = root.querySelector('#pc-cluster-strip-host');
    if (clusterHost) {
      clusterHost.innerHTML = renderRunnerStripHtml();
      bindSystemActionButtons(clusterHost);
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

    const centerList = videoFactory.filter(p => !centerDateFilter || p.workDate === centerDateFilter);
    const ultraCount = centerList.filter(p => U.isGoogleUltraDirect(p)).length;
    const videoCount = centerList.filter(p => (U.deriveTaskType ? U.deriveTaskType(p) : 'video') === 'video').length;
    const graphicCount = centerList.filter(p => (U.deriveTaskType ? U.deriveTaskType(p) : 'video') === 'graphic').length;
    const stepCounts = { image: 0, video: 0, audioPost: 0, qa: 0, done: 0 };
    for (const p of centerList) {
      const s = U.deriveStep(p);
      const qs = U.deriveQueueStatus(p);
      if (qs === 'completed' || s === 'done') stepCounts.done += 1;
      else if (s === 'image') stepCounts.image += 1;
      else if (s === 'video') stepCounts.video += 1;
      else if (s === 'voice' || s === 'bgm' || s === 'post' || s === 'excel') stepCounts.audioPost += 1;
      else if (s === 'qa') stepCounts.qa += 1;
    }

    const q = searchQuery.trim().toLowerCase();
    const filtered = centerList.filter(p => {
      const qs = U.deriveQueueStatus(p);
      const step = U.deriveStep(p);
      const tt = U.deriveTaskType ? U.deriveTaskType(p) : 'video';
      if (stepFilter === 'done' && qs !== 'completed' && step !== 'done') return false;
      else if (stepFilter === 'image' && (qs === 'completed' || step !== 'image')) return false;
      else if (stepFilter === 'video' && (qs === 'completed' || step !== 'video')) return false;
      else if (stepFilter === 'audio_post' && (qs === 'completed' || !['voice', 'bgm', 'post', 'excel'].includes(step))) return false;
      else if (stepFilter === 'qa' && (qs === 'completed' || step !== 'qa')) return false;
      if (statusFilter && qs !== statusFilter) return false;
      if (taskTypeFilter && tt !== taskTypeFilter) return false;
      if (runnerFilter === '__unassigned__' && p.claimedBy) return false;
      else if (runnerFilter && runnerFilter !== '__unassigned__' && p.claimedBy !== runnerFilter && p.targetRunnerId !== runnerFilter) return false;
      if (ultraOnly && !U.isGoogleUltraDirect(p)) return false;
      if (q) {
        const res = U.resolveStepResource(p);
        const hay = [p.id, p.title, p.linkedVideoId, res.model, res.api, p.claimedBy, p.claimedAlias, p.claimedConvTitle, p.claimedConvId].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const runnerFilterOpts = (runnerCloudState.runners || []).map(r => `<option value="${esc(r.runnerId)}" ${runnerFilter === r.runnerId ? 'selected' : ''}>${esc(r.displayName || getRunnerDisplayName(r.runnerId))}</option>`).join('');

    queuePane.innerHTML = `
      ${renderContentLifecycleBarHtml('processing-center')}
      <div class="pc-status-bar">
        <div class="pc-status-pills" role="group" aria-label="视频生产阶段筛选">
          <button type="button" class="pc-funnel-pill" aria-pressed="${stepFilter === '' && statusFilter === '' && !ultraOnly && taskTypeFilter === ''}" data-pc-step="">全部 (${centerList.length})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${taskTypeFilter === 'video'}" data-pc-type="video">视频 (${videoCount})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${taskTypeFilter === 'graphic'}" data-pc-type="graphic">图文 (${graphicCount})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${stepFilter === 'image'}" data-pc-step="image">04 锁图 (${stepCounts.image})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${stepFilter === 'video'}" data-pc-step="video">05 出片 (${stepCounts.video})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${stepFilter === 'audio_post'}" data-pc-step="audio_post">06-08 音轨 (${stepCounts.audioPost})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${stepFilter === 'qa'}" data-pc-step="qa">09 质检 (${stepCounts.qa})</button>
          <button type="button" class="pc-funnel-pill" aria-pressed="${stepFilter === 'done'}" data-pc-step="done">已出片 (${stepCounts.done})</button>
          <button type="button" class="pc-funnel-pill is-ultra" aria-pressed="${ultraOnly}" data-pc-ultra="1" title="Google 套餐直出">Google 直出 (${ultraCount})</button>
        </div>
        <div class="pc-status-right">
          <select id="pc-runner-filter" class="pc-runner-filter-select" aria-label="按接单电脑分身筛选">
            <option value="">全部电脑 (${centerList.length})</option>
            <option value="__unassigned__" ${runnerFilter === '__unassigned__' ? 'selected' : ''}>⏳ 待认领</option>
            ${runnerFilterOpts}
          </select>
          <input type="search" id="pc-search-input" class="pc-search-compact" value="${esc(searchQuery)}" placeholder="搜片号 / 标题 / 分身 / 对话…">
        </div>
      </div>

      <div class="pc-queue-list">
        ${filtered.length ? (() => {
          const ctx = getVisualContext();
          return filtered.map((p, idx) => {
          const tt = U.deriveTaskType ? U.deriveTaskType(p) : 'video';
          const qs = U.deriveQueueStatus(p);
          const step = U.deriveStep(p);
          const nextStep = U.nextStepOf(step, tt);
          const isCompleted = qs === 'completed';
          const res = U.resolveStepResource(p, step);
          const vis = U.resolveBacklogVisual(p, ctx);
          const parsedTitle = U.parseBacklogTitle(p.title);
          const projEst = estimateProjectCredits(p);
          const skillsUsed = resolveProjectSkills(p);
          const bgm = resolveProjectBgm(p);
          const convInfo = resolveClaimedConvInfo(p);
          const assigneeName = p.claimedBy ? getRunnerDisplayName(p.claimedBy) : (p.targetRunnerId ? `指定：${getRunnerDisplayName(p.targetRunnerId)}` : '待集群认领');
          const integrity = U.evaluateDispatchIntegrity ? U.evaluateDispatchIntegrity(p) : { ok: false, hasSha: false, shortSha: '', label: '未签名' };
          const pct = U.stepProgressPercent(step, tt);
          const fallbackThumb = `
            <div class="pc-cover-poster">
              <span class="pc-cover-poster-tag">${esc(p.sourcePlatform || p.groupName || '视频出片')}</span>
              <strong class="pc-cover-poster-title">${esc(parsedTitle.cleanTitle)}</strong>
              <span class="pc-cover-poster-foot">${esc(p.workDate || U.QUEUE_STATUS_LABELS[qs] || '出片中')}</span>
            </div>
          `;
          const coverContent = vis.coverUrl
            ? `<img src="${esc(vis.coverUrl)}" alt="${esc(parsedTitle.cleanTitle)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.hidden=false;">${fallbackThumb.replace('<div class="pc-cover-poster">', '<div class="pc-cover-poster" hidden>')}`
            : fallbackThumb;
          const isCardExpanded = expandedCenterIds.has(p.id);
          const curStepLabel = U.stepMeta(step, tt)?.shortName || step;
          return `
            <article class="pc-card pc-card-with-cover ${isCardExpanded ? 'pc-card-expanded' : ''}" data-project-id="${esc(p.id)}" data-qstatus="${esc(qs)}">
              <button type="button" class="pc-card-cover" data-pc-open-canvas="${esc(p.id)}" title="打开生产画布 / 预览封面">
                ${coverContent}
                <span class="pc-cover-badge">#${String(idx + 1).padStart(2, '0')}</span>
              </button>
              <div class="pc-card-main">
                <div class="pc-card-top">
                  <div class="pc-card-title-row">
                    <span class="pc-type-badge is-${esc(tt)}">${tt === 'graphic' ? '图文' : '视频'}</span>
                    <span class="pc-status-pill" data-qstatus="${esc(qs)}">${esc(U.QUEUE_STATUS_LABELS[qs] || qs)}</span>
                    <h3 class="pc-card-title">${esc(p.title)}</h3>
                    <span class="pc-assign-pill ${p.claimedBy ? 'is-claimed' : 'is-unclaimed'}" title="接单电脑与执笔对话">${esc(assigneeName)}${convInfo.convTitle ? ` · ${esc(convInfo.convTitle)}` : (convInfo.convId ? ` · ${esc(convInfo.convId.slice(0, 8))}` : '')}</span>
                    <span class="pc-sha-pill ${integrity.hasSha ? 'is-ok' : ''}" title="${esc(integrity.label)}">${integrity.hasSha ? `SHA ${esc(integrity.shortSha)}` : '未签名'}</span>
                  </div>
                  <div class="pc-card-actions">
                    ${tt === 'graphic' ? (isCompleted ? `
                      <button type="button" class="pc-btn primary" data-pc-trace="${esc(p.id)}">查看交付</button>
                    ` : `
                      ${step !== 'done' ? `<button type="button" class="pc-btn primary" data-pc-advance="${esc(p.id)}">推进 ${esc(nextStep.shortName)} →</button>` : `<button type="button" class="pc-btn primary" data-pc-advance="${esc(p.id)}">完成交付 ✓</button>`}
                    `) : !isCompleted ? `
                      ${step !== 'done' ? `<button type="button" class="pc-btn primary" data-pc-advance="${esc(p.id)}">推进 ${esc(nextStep.shortName)} →</button>` : ''}
                    ` : `
                      <button type="button" class="pc-btn primary" data-pc-goto-preview="${esc(p.linkedVideoId || '')}">预览 →</button>
                    `}
                    <button type="button" class="pc-btn" data-pc-open-canvas="${esc(p.id)}">画布</button>
                    ${!isCompleted ? `<button type="button" class="pc-btn pc-btn-handback" data-pc-board-claim="${esc(p.id)}">${p.claimedBy ? '📤 回传/转交' : '✋ 认领/回传'}</button>` : ''}
                    <details class="pc-more-menu">
                      <summary class="pc-btn">更多</summary>
                      <div class="pc-more-pop">
                        <button type="button" class="pc-btn" data-pc-toggle-wf="${esc(p.id)}">${isCardExpanded ? '收起明细' : '展开明细'}</button>
                        <button type="button" class="pc-btn" data-pc-trace="${esc(p.id)}">派发追踪</button>
                        <button type="button" class="pc-btn" data-pc-copy-stage2="${esc(p.id)}">${tt === 'graphic' ? '图文指令' : '对话2指令'}</button>
                        <button type="button" class="pc-btn" data-pc-pick-voice="${esc(p.id)}">更换音色</button>
                        <button type="button" class="pc-btn" data-pc-pick-bgm="${esc(p.id)}">更换 BGM</button>
                        <button type="button" class="pc-btn" data-sf-view-script="${esc(p.id)}">查看完整剧本</button>
                        <button type="button" class="pc-btn" data-pc-goto-script="${esc(p.id)}">去剧本加工厂改剧本</button>
                        ${!isCompleted ? `
                          ${qs !== 'processing' ? `<button type="button" class="pc-btn" data-pc-start="${esc(p.id)}">恢复出片</button>` : ''}
                          <button type="button" class="pc-btn" data-pc-back-script="${esc(p.id)}">退回剧本加工厂</button>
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
                    ${esc(res.model)} · ${esc(curStepLabel)}
                  </span>
                  <button type="button" class="pc-chip pc-chip-est ${projEst.mode === 'actual' ? 'is-actual' : ''}" data-pc-log-video-credits="${esc(p.id)}" title="${esc(projEst.detail)}（点击登记/确认本视频 Google One 实耗积分）">${projEst.mode === 'actual' ? `✓ ${esc(projEst.shortBadge)}` : `${esc(projEst.shortBadge)} · 记实耗`}</button>
                  <button type="button" class="pc-chip pc-chip-bgm ${bgm.isUnset ? 'is-unset' : ''}" data-pc-pick-bgm="${esc(p.id)}" title="点击选择或更换免费轻音乐 BGM">${esc(bgm.isUnset ? '未选 BGM' : bgm.title)}</button>
                  <span class="pc-pct-pill">${pct}%</span>
                  ${p.linkedVideoId ? `<span class="pc-chip"><code>${esc(p.linkedVideoId)}</code></span>` : ''}
                  ${p.sourceUrl ? `<a class="pc-mini-link" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer">原作 ↗</a>` : ''}
                  <button type="button" class="pc-chip pc-chip-expand" data-pc-toggle-wf="${esc(p.id)}">${isCardExpanded ? '收起明细 ▴' : '展开明细 ▾'}</button>
                </div>

                ${!isCompleted && (p.lastLog || p.runnerState === 'claimed' || p.claimedBy) ? (() => {
                  const leaseExpMs = Date.parse(p.leaseExpiresAt || '');
                  const leaseExpired = Number.isFinite(leaseExpMs) && leaseExpMs < Date.now();
                  const isClaimedOnly = p.runnerState === 'claimed' || /已接单并落盘任务单|仅落盘/.test(String(p.lastLog || ''));
                  const paidBlocked = step === 'image' || step === 'video';
                  const statusTitle = isClaimedOnly
                    ? (leaseExpired ? (paidBlocked ? '已到付费节点 · 租约已过受防重跑保护' : '已认领落盘（租约已过 · 等待接管）') : `${getRunnerDisplayName(p.claimedBy)} · 已认领落盘`)
                    : `${p.claimedBy ? `${getRunnerDisplayName(p.claimedBy)} · ` : ''}执行动态`;
                  const hintText = isClaimedOnly
                    ? '本机执行器仅认领落盘任务单，不会自动调付费生图/视频；请交由对话分身接管或转交另一台电脑。'
                    : '';
                  const takeoverOptions = (runnerCloudState.runners || [])
                    .filter(r => r.runnerId !== p.claimedBy)
                    .map(r => `<option value="${esc(r.runnerId)}">${esc(r.displayName || getRunnerDisplayName(r.runnerId))}</option>`)
                    .join('');
                  return `
                    <div class="pc-runner-banner ${isClaimedOnly ? 'is-waiting' : ''}">
                      <div class="pc-runner-banner-main">
                        <span class="pc-runner-tag">${esc(statusTitle)}</span>
                        <span class="pc-runner-msg">${esc(p.lastLog || '等待推进')}</span>
                        ${hintText ? `<span class="pc-runner-hint">${esc(hintText)}</span>` : ''}
                      </div>
                      <div class="pc-banner-ops">
                        <button type="button" class="pc-btn pc-btn-handback" data-pc-board-claim="${esc(p.id)}" data-pc-board-tab="handback">📤 看板回传</button>
                        ${takeoverOptions ? `
                          <select class="pc-takeover-select" data-pc-takeover-target="${esc(p.id)}" aria-label="选择接管电脑">${takeoverOptions}</select>
                          <button type="button" class="pc-btn" data-pc-takeover="${esc(p.id)}">⇄ 转交接管</button>
                        ` : ''}
                        ${p.claimedBy ? `<button type="button" class="pc-btn" data-pc-release="${esc(p.id)}">↺ 释放回公池</button>` : ''}
                      </div>
                    </div>
                  `;
                })() : ''}

                ${isCardExpanded ? `
                  <div class="pc-skills-used-row" aria-label="本片运用 Skill">
                    <span class="pc-skills-used-lbl">运用 Skill：</span>
                    ${skillsUsed.map(sk => `<button type="button" class="pc-skill-pill" data-pc-goto-skill="${esc(sk)}" title="查看 Skill 调用详情">${esc(SKILL_LABEL_MAP[sk] || sk)}</button>`).join('')}
                  </div>
                  ${renderFlowDiagram(p)}
                ` : ''}
              </div>
            </article>
          `;
        }).join(''); })() : `<div class="empty">${loaded ? '视频加工厂暂无符合条件的任务。可从「待加工库」或「剧本加工厂」放入视频出片。' : '正在载入视频加工厂…'}</div>`}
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
    root.querySelectorAll('[data-pc-log-video-credits]').forEach(btn => {
      btn.onclick = () => {
        creditsSelectedProjectId = btn.dataset.pcLogVideoCredits || '';
        creditsEditMode = 'deduct';
        creditsPanelOpen = true;
        runnerPopOpen = false;
        syncConvProgressMount();
        document.querySelector('#pc-credits-progress-widget #pc-cr-amount')?.focus();
      };
    });
    root.querySelectorAll('[data-pc-date]').forEach(btn => {
      btn.onclick = () => {
        const next = btn.dataset.pcDate;
        centerDateFilter = centerDateFilter === next ? '' : next;
        renderCenter();
      };
    });
    root.querySelectorAll('[data-pc-type]').forEach(btn => {
      btn.onclick = () => {
        const nextType = btn.dataset.pcType || '';
        taskTypeFilter = taskTypeFilter === nextType ? '' : nextType;
        renderCenter();
      };
    });
    root.querySelector('#pc-runner-filter')?.addEventListener('change', e => {
      runnerFilter = e.target.value || '';
      renderCenter();
    });
    root.querySelectorAll('[data-pc-step]').forEach(btn => {
      btn.onclick = () => {
        stepFilter = btn.dataset.pcStep || '';
        statusFilter = '';
        if (stepFilter === '') {
          ultraOnly = false;
          taskTypeFilter = '';
        }
        renderCenter();
      };
    });
    root.querySelectorAll('[data-pc-status]').forEach(btn => {
      btn.onclick = () => {
        statusFilter = btn.dataset.pcStatus;
        stepFilter = '';
        if (statusFilter === '' && btn.dataset.pcStatus === '') ultraOnly = false;
        renderCenter();
      };
    });
    root.querySelectorAll('[data-pc-copy-stage2]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pcCopyStage2);
        if (!proj) return;
        const tt = U.deriveTaskType ? U.deriveTaskType(proj) : 'video';
        const cmd = (tt === 'graphic' && U.buildGraphicInstruction)
          ? U.buildGraphicInstruction(proj)
          : U.buildStage2Instruction(proj);
        try {
          await navigator.clipboard.writeText(cmd);
          toast(`已复制${tt === 'graphic' ? '图文无损指令' : '对话2出片指令'}：${proj.title}`);
        } catch {
          toast('复制失败，请手动查看出片指令');
        }
      };
    });
    root.querySelectorAll('[data-pc-goto-script]').forEach(btn => {
      btn.onclick = () => openScriptEditor(btn.dataset.pcGotoScript);
    });
    root.querySelectorAll('[data-pc-back-script]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pcBackScript);
        if (proj) await returnProjectToScriptFactory(proj);
      };
    });
    root.querySelectorAll('[data-pc-trace]').forEach(btn => {
      btn.onclick = () => void openDispatchTraceDialog(btn.dataset.pcTrace);
    });
    root.querySelectorAll('[data-pc-board-claim]').forEach(btn => {
      btn.onclick = () => openBoardClaimHandbackDialog(btn.dataset.pcBoardClaim, btn.dataset.pcBoardTab || 'claim');
    });
    root.querySelectorAll('[data-pc-takeover]').forEach(btn => {
      btn.onclick = () => {
        const pid = btn.dataset.pcTakeover;
        const proj = projects.find(p => p.id === pid);
        const sel = root.querySelector(`[data-pc-takeover-target="${pid}"]`);
        const targetRunner = sel?.value || '';
        if (proj && targetRunner) void takeoverProject(proj, targetRunner);
      };
    });
    root.querySelectorAll('[data-pc-release]').forEach(btn => {
      btn.onclick = () => {
        const proj = projects.find(p => p.id === btn.dataset.pcRelease);
        if (proj) void releaseProjectLease(proj);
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
    root.querySelectorAll('[data-pc-ring-step]').forEach(btn => {
      btn.onclick = () => {
        const [pid, stepKey] = btn.dataset.pcRingStep.split(':');
        activeStepTabByProject.set(pid, stepKey);
        expandedCenterIds.add(pid);
        renderCenter();
      };
    });
    root.querySelectorAll('[data-pc-loop-tab]').forEach(btn => {
      btn.onclick = () => {
        const [pid, stepKey] = btn.dataset.pcLoopTab.split(':');
        activeStepTabByProject.set(pid, stepKey);
        expandedCenterIds.add(pid);
        renderCenter();
      };
    });
    root.querySelectorAll('[data-pc-jump-view]').forEach(btn => {
      btn.onclick = () => document.querySelector(`.nav[data-view="${btn.dataset.pcJumpView}"]`)?.click();
    });
    root.querySelectorAll('[data-pc-open-voices]').forEach(btn => {
      btn.onclick = () => openVoiceLibraryDialog('');
    });
    root.querySelectorAll('[data-pc-pick-voice]').forEach(btn => {
      btn.onclick = () => openVoiceLibraryDialog(btn.dataset.pcPickVoice);
    });
    root.querySelectorAll('[data-pc-bounce-qa]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pcBounceQa);
        if (!proj) return;
        proj.queueStatus = 'processing';
        proj.stepNote = '盲审未达 88 分，已沿闭环打回 04 锁图重修';
        applyStepState(proj, 'image');
        activeStepTabByProject.set(proj.id, 'image');
        await saveProject(proj, `已打回 04 锁图重修：${proj.title}`);
      };
    });
    root.querySelectorAll('[data-pc-pick-bgm]').forEach(btn => {
      btn.onclick = () => openBgmLibraryDialog(btn.dataset.pcPickBgm);
    });
    root.querySelectorAll('[data-sf-view-script]').forEach(btn => {
      btn.onclick = () => openScriptPlanViewerDialog(btn.dataset.sfViewScript);
    });
    root.querySelectorAll('[data-pc-goto-skill]').forEach(btn => {
      btn.onclick = () => {
        document.querySelector('aside .nav[data-view="skills"]')?.click();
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
        ensureDefaultMediaSpecs(proj);
        proj.queueStatus = 'processing';
        if (U.deriveStep(proj) === 'queued') applyStepState(proj, 'image');
        if (!proj.startedAt) proj.startedAt = new Date().toISOString();
        await saveProject(proj, `已恢复出片（配乐：${proj.bgmTrack.title}）：${proj.title}`);
      };
    });

    root.querySelectorAll('[data-pc-qstatus]').forEach(btn => {
      btn.onclick = async () => {
        const [pid, nextStatus] = btn.dataset.pcQstatus.split(':');
        const proj = projects.find(p => p.id === pid);
        if (!proj) return;
        if (nextStatus === 'queued') {
          await returnProjectToBacklog(proj);
          return;
        }
        proj.queueStatus = nextStatus;
        await saveProject(proj, `状态已更新：${U.QUEUE_STATUS_LABELS[nextStatus] || nextStatus}`);
      };
    });

    root.querySelectorAll('[data-pc-advance]').forEach(btn => {
      btn.onclick = async () => {
        const proj = projects.find(p => p.id === btn.dataset.pcAdvance);
        if (!proj) return;
        const tt = U.deriveTaskType ? U.deriveTaskType(proj) : 'video';
        const cur = U.deriveStep(proj);
        const next = U.nextStepOf(cur, tt);
        applyStepState(proj, next.key);
        if (next.key === 'done') {
          if (tt === 'graphic') {
            await saveProject(proj, `图文任务已完成交付：${proj.title}`);
            return;
          }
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
            toast(err.message || '直出样片审核失败');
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
    renderScriptFactory();
    renderCenter();
    if (benchmarkMountEl && bmState.loaded && !document.getElementById('data')?.hidden && document.activeElement?.id !== 'pb-pool-q') {
      renderBenchmarkPoolMount();
    }
  }

  for (const view of ['processing-center', 'processing-backlog', 'script-factory']) {
    document.querySelector(`.nav[data-view="${view}"]`)?.addEventListener('click', () => {
      renderAll();
      void loadProjects(!loaded);
      void pollSystemMetrics();
      void pollRunnerCloudStatus();
    });
  }
  for (const view of ['skills', 'apis']) {
    document.querySelector(`.nav[data-view="${view}"]`)?.addEventListener('click', () => {
      syncSystemMounts();
      void pollSystemMetrics();
      void pollRunnerCloudStatus();
    });
  }
  document.addEventListener('workspace-loaded', () => {
    syncSystemMounts();
    if ((root && !root.hidden) || (backlogRoot && !backlogRoot.hidden) || (scriptFactoryRoot && !scriptFactoryRoot.hidden)) {
      void loadProjects(true);
      void pollRunnerCloudStatus(true);
    }
  });
  syncSystemMounts();
  ensureSystemPolling();
  ensureConvPolling();
  ensureRunnerPolling();
  if ((root && !root.hidden) || (backlogRoot && !backlogRoot.hidden) || (scriptFactoryRoot && !scriptFactoryRoot.hidden)) {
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
    openBenchmarkPreview: openBenchmarkPreviewDialog,
    openProjectCanvas,
    openProjectByVideo,
    openScriptEditor,
    openScriptViewer: openScriptPlanViewerDialog,
    getDefaultEmbedHiCreator,
    setDefaultEmbedHiCreator,
    switchToScriptFactory,
    switchToBacklogView,
    switchToProcessingView,
    openBgmPicker: openBgmLibraryDialog,
    openVoicePicker: openVoiceLibraryDialog,
    getPinnedVoices,
    togglePinVoice,
    pickDefaultBgmTrack,
    reload: () => loadProjects(true),
    refreshSystem: () => pollSystemMetrics(),
    refreshConversations: () => pollConvProgress(true)
  };
  document.dispatchEvent(new CustomEvent('processing-center-ready'));
})();
