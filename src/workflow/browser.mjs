function mountWorkflow(root, blueprint, links) {
  const $ = selector => root.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const text = value => esc(value ?? '[待采集]');
  const prefix = '/api/studio-v2/';
  const absent = '[待采集]';
  const mobile = () => matchMedia('(max-width: 600px)').matches;
  const owners = { 1: '①', 2: '②', 9: '③' };
  const shades = { 红: 'red', 黄: 'yellow', 绿: 'green', completed: 'green', blocked: 'red', in_progress: 'yellow' };
  const statuses = { completed: '已实证', blocked: '受阻', in_progress: '进行中', untracked: absent };
  const dims = { visual: '画面', audioRhythm: '音轨与节奏', socialHook: '社媒爆款元素' };
  const matrixGenres = ['漫剧短剧', '数字人口播', 'MG动效科普', '实拍混剪', '产品演示', 'UGC实物带货'];
  const tableTitles = { projects: '视频总控与白盒体检', shots: '逐镜提示词与拼接时间线', skills: '赛道技能与演进台账' };
  const matrixUniverses = ['U1', 'U3', 'U2', 'U4', 'U4', 'U5'];
  const requests = new Map();
  let chosen = '';
  let drawer = '';
  let selectedMold = '';
  let panel = 'matrix';
  let filterOwners = false;
  let summary;
  let catalog;
  let current;
  let openTimeout;
  let detailError = '';
  let lastFocus = null;
  const pill = (label, cls = '', dot = false) =>
    `<span class="wf-pill ${cls ? 'is-' + cls : ''}">${dot ? '<i class="wf-dot" aria-hidden="true"></i>' : ''}${esc(label)}</span>`;
  const button = (label, action, value = '') => `<button type="button" class="wf-button" data-wf="${action}" data-value="${esc(value)}">${esc(label)}</button>`;
  const list = (items, ordered = false) => {
    const tag = ordered ? 'ol' : 'ul';
    return `<${tag} class="wf-list">${(items?.length ? items : [absent]).map(item => `<li>${text(item)}</li>`).join('')}</${tag}>`;
  };
  const tableLink = key => `<a class="wf-button" href="${esc(links.tableUrls[key])}" target="_blank" rel="noopener noreferrer">${tableTitles[key]}</a>`;
  const wikiLink = `<a class="wf-button" href="${esc(links.wikiUrl)}" target="_blank" rel="noopener noreferrer">打开飞书白盒多维表</a>`;
  const secs = value => Number.isFinite(value) ? value.toFixed(2).replace(/0$/, '').replace(/\.$/, '') + ' 秒' : absent;
  const clock = value => {
    if (!value) return absent;
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).format(date) : absent;
  };
  const appeal = step => ({
    1: '给 3–5 条赛道标杆链接及一句话品味偏好。尚无已回读的偏好时沿用基础标尺。',
    2: '核对旁白开关、镜长、拟音、BGM 及 Skill 版本。从白盒卡确认，并以飞书表 1 的放行回读作为第二道检查。',
    9: '在审片时间码留下一句反馈，回到本项目和活 Skill 台账核对纠偏及复测。',
  })[step];

  function cached(path, force) {
    const now = Date.now();
    const old = requests.get(path);
    if (old?.pending) return old.pending;
    if (!force && old?.data && now - old.at < 30000) return Promise.resolve(old.data);
    const pending = fetch(prefix + path, { credentials: 'same-origin', signal: AbortSignal.timeout(12000) })
      .then(async response => {
        if (!response.ok) throw Error('HTTP ' + response.status);
        const data = await response.json();
        if (!data.ok) throw Error('接口数据无效');
        requests.set(path, { at: Date.now(), data });
        return data;
      })
      .catch(error => {
        if (old?.data) requests.set(path, old);
        else requests.delete(path);
        throw error;
      });
    requests.set(path, { ...old, pending });
    return pending;
  }

  function pathFor(project = chosen, step = drawer) {
    const url = new URL('/studio?tab=workflow', location.origin);
    if (project) url.searchParams.set('project', project);
    if (/^(?:[1-9]|7\.5)$/.test(step)) url.searchParams.set('step', step);
    return url.pathname + url.search;
  }

  root.innerHTML = `<div class="wf-wrap">
    <header class="wf-intro"><div><h1>视频工作流</h1><p>从对标拆解到修片回读，按真实证据看每一步。</p></div>
      <div class="wf-actions">${wikiLink}</div></header>
    <div class="wf-health" id="wf-health"></div>
    <div id="wf-error" role="status" hidden></div>
    <section aria-labelledby="wf-map-title"><h2 id="wf-map-title">9 步制作流程</h2><div class="wf-phases" id="wf-map"></div></section>
    <section aria-labelledby="wf-molds-title"><h2 id="wf-molds-title">四条赛道的活 Skill</h2><div class="wf-molds" id="wf-molds"></div></section>
    <section aria-labelledby="wf-projects-title"><h2 id="wf-projects-title">Studio V2 项目追踪</h2>
      <div id="wf-projects"></div><div id="wf-current" class="wf-project-detail"></div></section>
    <section aria-labelledby="wf-routing-title"><h2 id="wf-routing-title">对标类型与 Skill 路由</h2>
      <div class="wf-routing-segments wf-actions">${button('路由矩阵', 'panel', 'matrix')}${button('试算器', 'panel', 'form')}</div>
      <div class="wf-routing" id="wf-routing" data-panel="matrix"></div></section>
    <footer class="wf-actions">${Object.keys(tableTitles).map(tableLink).join('')}</footer>
  </div><aside class="wf-drawer" id="wf-drawer" role="dialog" aria-labelledby="wf-drawer-title" tabindex="-1" hidden>
    <div class="wf-drawer-head"><h2 id="wf-drawer-title"></h2>${button('关闭', 'close')}</div><div class="wf-drawer-body" id="wf-drawer-body"></div>
  </aside>`;

  function renderHeader() {
    const counts = summary?.blueprintHealth ?? Object.fromEntries(Object.entries({ red:'红', yellow:'黄', green:'绿' })
      .map(([key, label]) => [key, blueprint.steps.filter(step => step.healthLight === label).length]));
    $('#wf-health').innerHTML = `${pill(counts.red + ' 红灯', 'red', true)}${pill(counts.yellow + ' 黄灯', 'yellow', true)}${pill(counts.green + ' 绿灯', 'green', true)}
      <span class="wf-totals">${summary ? `${summary.totals.projects} 个项目 · ${summary.totals.routed} 已路由 · ${summary.totals.legacy} 历史待补录` : '项目数据同步中'}</span>
      <time datetime="${esc(summary?.generatedAt)}">同步 ${clock(summary?.generatedAt)}</time>
      ${button('只看 3 个拍板节点', 'owners')}${button('刷新', 'refresh')}`;
    $('[data-wf=owners]').setAttribute('aria-pressed', String(filterOwners));
  }

  function renderMap() {
    const arrow = '<svg class="wf-arrow" viewBox="0 0 20 10" aria-hidden="true"><path d="M1 5h15m-4-3 4 3-4 3" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
    const gate = `<button class="wf-button wf-gate-link" type="button" data-wf="open" data-value="7.5"
      aria-current="${drawer === '7.5'}"><strong>7.5 · 1:1 拉片找不同与定向修正</strong><span>07 → 7.5 → 08</span></button>`;
    $('#wf-map').innerHTML = blueprint.phases.map(phase => {
      const steps = blueprint.steps.filter(step => step.phaseId === phase.phaseId);
      return `<div class="wf-phase"><h3>${esc(phase.label)}</h3>${steps.map((step, index) => `
        <button type="button" class="wf-node" data-wf="open" data-value="${step.stepNo}" aria-current="${drawer === String(step.stepNo)}"
          ${filterOwners && !owners[step.stepNo] ? 'aria-disabled="true"' : ''}>
          <span class="wf-node-title"><span class="wf-node-number">${String(step.stepNo).padStart(2, '0')}</span><strong>${esc(step.title)}</strong></span>
          <span class="wf-actions">${pill(step.healthLight + '灯', shades[step.healthLight], true)}${pill(step.automationState)}
          ${owners[step.stepNo] ? pill('老板介入点 ' + owners[step.stepNo], 'owner') : ''}</span>
          <span class="wf-node-summary">${text(step.gapNote)}</span>${index < 2 && step.stepNo !== 7 ? arrow : ''}
        </button>${step.stepNo === 7 ? gate : ''}`).join('')}</div>`;
    }).join('');
  }

  function renderMolds() {
    const cards = catalog?.liveSkillCards;
    $('#wf-molds').innerHTML = cards ? cards.map(card => `<details class="wf-card" data-mold="${card.skillCardId}">
      <summary><h3>${text(card.trackName)}</h3><span class="wf-meta">${text(card.skillCardId)} · ${text(card.versionTransition || card.currentVersion)}</span>
      <span>${pill(card.realHitRate)} <span class="wf-meta">${card.referenceCount} 份参考</span></span></summary>
      <div>${card.separation ? `<p>${text(card.separation)}</p>` : ''}<h4>固定结构</h4>${list(card.fixedStructureTemplate)}
      <h4>核心视听技巧</h4>${list(card.coreAvTechniques)}
      <h4>四项一票否决</h4>${list(catalog.vetoGates)}
      <h4>本赛道核验项</h4>${list(card.vetoGates)}
      <div class="wf-actions">${card.skillCardId === 'M-V4' && summary?.linkedSampleId ? button('#25 成片对照', 'project', summary.linkedSampleId) : ''}
      ${button('查看版本演进', 'mold', card.skillCardId)}</div></div></details>`).join('') : '<p class="wf-meta">赛道规则加载中</p>';
  }

  function renderProjects() {
    if (!summary) {
      $('#wf-projects').textContent = '';
      return;
    }
    const rows = summary.projects;
    const sample = summary.linkedSampleId;
    const opts = rows.map(project => `<option value="${esc(project.projectId)}"${chosen === project.projectId ? ' selected' : ''}>${esc(project.title || project.projectId)}</option>`).join('');
    const projectRow = project => `<div class="wf-project-row" data-selected="${project.projectId === chosen}">
      <button type="button" class="wf-project-title" data-wf="project" data-value="${esc(project.projectId)}">${project.issueRef ? esc(project.issueRef) + ' · ' : ''}${esc(project.title || project.projectId)}</button>
      <span>${pill(project.skillRoute ? project.skillRoute.primarySkill : '历史未路由 / 待补录', project.skillRoute ? 'green' : '')}</span>
      <div class="wf-dot-grid">${project.steps.map(step => `<span title="${esc(statuses[step.status] + ' · ' + step.note)}" aria-label="第 ${step.stepNo} 步 ${esc(statuses[step.status])}" class="wf-pill is-${shades[step.status] || 'neutral'}">${step.stepNo}</span>`).join('')}</div>
      <a href="${esc(links.wikiUrl)}" target="_blank" rel="noopener noreferrer">飞书白盒表</a></div>`;
    const sampleButton = [sample ? button('#25 重剪对照', 'project', sample) : '',
      summary.linkedProductSampleId ? button('#45 产品演示', 'project', summary.linkedProductSampleId) : ''].join('');
    $('#wf-projects').innerHTML = `<div class="wf-actions" style="margin-bottom:8px"><label for="wf-project-select">项目</label>
      <select id="wf-project-select"><option value="">选择项目</option>${opts}</select>${sampleButton}
      <span class="wf-meta">最近 ${rows.length} 个项目 · 深链可查询其他片号</span></div>
      ${rows.length ? `<div class="wf-projects wf-card"><div class="wf-project-head"><span>项目</span><span>路由</span><span>流程状态</span><span>台账</span></div>
      ${rows.map(projectRow).join('')}</div>` : '<p class="wf-card">当前没有可回读的 Studio V2 项目。</p>'}`;
  }

  function renderProjectDetail() {
    const target = $('#wf-current');
    if (!chosen) { target.innerHTML = ''; return; }
    if (detailError) {
      target.innerHTML = `<p class="wf-alert">${text(detailError)} ${button('重试', 'refresh')}</p>`;
      return;
    }
    const project = current?.projects?.[0];
    if (!project) { target.textContent = '正在回读项目'; return; }
    target.innerHTML = `<section class="wf-card wf-panel"><h3>${text(project.title)}</h3><p>已实证 ${project.verifiedStepsCount} / 9 步 · ${project.untrackedStepsCount} 步待采集</p>
      <table class="wf-table"><thead><tr><th style="width:23%">步骤</th><th style="width:18%">状态</th><th style="width:17%">耗时</th><th>证据与断点</th></tr></thead>
      <tbody>${project.steps.map(step => `<tr><td>${step.stepNo} · ${esc(blueprint.steps[step.stepNo-1].title)}</td><td>${pill(statuses[step.status], shades[step.status])}</td><td>${secs(step.durationSec)}</td><td>${text(step.note)}
        ${step.breakpoints.length ? `<br><small>${esc(step.breakpoints.join(' · '))}</small>` : ''}</td></tr>`).join('')}</tbody></table>
      <div class="wf-actions">${button('白盒拆解', 'open', '2')}${button('对标修正门禁', 'open', '7.5')}${tableLink('projects')}</div>
      ${recutView(false)}</section>`;
  }

  function comparisonTable(sample) {
    const recut = sample?.recut;
    if (!recut) return '';
    return `<section class="wf-panel"><h4>#25 · 0 Flow 重剪回读</h4>
      <p>复用既有 13 镜 4K 素材，重剪台账记录 Flow 消耗 ${esc(recut.flowCreditsUsed)}。</p>
      <table class="wf-table"><thead><tr><th>版本</th><th>平均镜长</th><th>旁白</th><th>听感复核</th></tr></thead><tbody>
        <tr><td>v1</td><td>${secs(sample.v1AvgShotSec)}</td><td>有旁白</td><td>老板实审打回</td></tr>
        <tr><td>v2</td><td>${secs(recut.v2.avgShotSec)}</td><td>${secs(recut.v2.voiceoverSec)}</td><td>原片 BPM、Foley 待复核</td></tr>
        <tr><td>v3</td><td>${secs(recut.v3.avgShotSec)}</td><td>${secs(recut.v3.voiceoverSec)}</td><td>${recut.v3.lufs} LUFS，终审待复验</td></tr>
      </tbody></table>
      <p>16 镜原片均长 ${secs(sample.sourceDurationSec / sample.sourceShots.length)}。v2、v3 均短于允许区间下限。</p>
      <div class="wf-actions"><a class="wf-button" href="/studio?tab=review&project=${esc(sample.projectId)}">v1 历史审片</a>
      ${sample.recutOnline ? `<a class="wf-button" href="/studio?tab=review&project=${esc(recut.v3.projectId)}">v3 对照片</a>` : ''}</div></section>`;
  }

  function recutView(withLinks = true) {
    const detail = current?.detail;
    const gate = detail?.gate;
    const sample = detail?.case25;
    const comparison = gate?.comparison;
    const content = key => gate?.changes?.filter(item => item.dimension === key) ?? [];
    return `<div class="wf-alert">${gate?.passed ? '已回读三维差异、修正版本与成片证据' : '🔒 未完成 v1→v2 找不同定向修正，禁止直呈老板'}</div>
      <div class="wf-three">
        <section class="wf-panel"><h4>v1 vs 对标不同点</h4>${Object.entries(dims).map(([key, name]) => `<p><strong>${name}</strong> · ${content(key).length ? esc(content(key).map(item => item.shotNo + ' ' + item.difference).join(' / ')) : absent}</p>`).join('')}</section>
        <section class="wf-panel"><h4>v2 改动点</h4>${gate?.changes?.length ? list(gate.changes.map(row => row.shotNo + ' ' + row.version + ' · ' + row.rewrite)) : '<p>[待回读表 2 的 v2 定向修正]</p>'}</section>
        <section class="wf-panel"><h4>改完对照证据</h4>${comparison ? `<p>${text(comparison.timecode)}</p>
          <a href="${esc(comparison.v1)}">v1 成片</a> · <a href="${esc(comparison.v2)}">v2+ 成片</a>` : '<p>[待核验同片号 v2+ 对照证据]</p>'}</section>
      </div>${gate?.reasons?.length ? list(gate.reasons) : ''}
      ${sample?.recut?.localChanges?.length ? `<details class="wf-panel"><summary>本机重剪实录 · 表 2 回读待补</summary>
        ${list(sample.recut.localChanges.map(row => row.shotNo + ' · ' + row.difference + ' → ' + row.rewrite))}</details>` : ''}
      ${comparisonTable(sample)}
      ${withLinks ? `<div class="wf-actions">${tableLink('shots')}${gate?.passed && chosen ?
        `<a class="wf-button wf-primary" href="/studio?tab=review&project=${encodeURIComponent(chosen)}">进入终审</a>` : '<button class="wf-button" type="button" disabled>呈交老板终审</button>'}</div>` : ''}`;
  }

  function rhythmBar(shots, isOur) {
    if (!shots?.length) return '<p>[待采集]</p>';
    return `<div class="wf-ruler" aria-hidden="true">${shots.map(shot => {
      const duration = shot.endSec - shot.startSec;
      return Number.isFinite(duration) && duration > 0 ?
        `<span style="--shot:${duration}"${isOur && duration > 6 ? ' class="is-long"' : ''}></span>` : '';
    }).join('')}</div><details><summary>逐镜时间码</summary><table class="wf-table"><thead><tr><th>镜号</th><th>切点</th><th>动作</th></tr></thead><tbody>
    ${shots.map((shot, i) => `<tr><td>${i + 1}</td><td>${secs(shot.startSec)}–${secs(shot.endSec)}</td><td>${text(shot.visual || shot.action)}</td></tr>`).join('')}
    </tbody></table></details>`;
  }

  function whitebox() {
    const detail = current?.detail;
    const sample = detail?.case25;
    const white = detail?.whitebox;
    const pacing = white?.pacingRuler;
    const sourceShots = pacing?.shots ?? sample?.sourceShots;
    const duration = pacing?.sourceDurationSec ?? sample?.sourceDurationSec;
    const average = pacing?.sourceAvgShotSec ?? (sample ? sample.sourceDurationSec / sample.sourceShots.length : null);
    const cuts = sample ? [0, ...sample.v1Cuts, sample.v1DurationSec] : null;
    const ownShots = pacing?.plannedShots ?? cuts?.slice(1).map((endSec, i) => ({ startSec: cuts[i], endSec }));
    const audio = white?.audioProfile;
    const noVoice = audio?.hasVoiceover === false || sample?.sourceConfirmedNoVoiceover;
    const anchors = audio?.foleyAnchors ?? [];
    const bgm = (audio?.bgmCandidates ?? []).filter(track => /^\/api\/audio\//.test(track.previewUrl ?? '') &&
      !/bgm_bencky1\.wav/i.test(track.title ?? '')).slice(0, 3);
    const hook = white?.visualAndHook;
    const matched = white?.matchedSkill;
    const bgmPace = audio?.sourceBgmBpm ?? sample?.sourceBgmBpm;
    const range = Number.isFinite(average) ? `${secs(average * .85)}–${secs(average * 1.15)}` : absent;
    const changing = detail?.shootLock;
    const points = (hook?.turningPoints ?? []).filter(point => typeof point === 'object' &&
      Number.isFinite(point?.tsSec) && Number.isFinite(point?.intensity)).slice(0, 5);
    const maxTime = Math.max(1, ...points.map(point => point.tsSec));
    const curve = points.length >= 2 ? `<svg viewBox="0 0 220 48" width="100%" height="48" role="img" aria-label="关键转折情绪曲线"><polyline points="${points.map(point => [5 + 210 * point.tsSec / maxTime, 44 - 39 * Math.max(0, Math.min(1, point.intensity))].join(',')).join(' ')}" fill="none" stroke="#9a6947" stroke-width="2"/></svg>` : '';
    return `<section class="wf-panel"><h3>白盒爆款拆解确认</h3><p>${current ? text(current.projects[0]?.title) : '从项目追踪选择一个片号，再核对原片与制作计划。'}</p>
      ${tableLink('projects')}</section>
      <section class="wf-panel"><h4>原片镜头节拍尺</h4><p>时长 ${secs(duration)} · ${sourceShots?.length ?? absent} 镜 · 均长 ${secs(average)} · 容许区间 ${range}</p>
      ${rhythmBar(sourceShots, false)}<p>${sample ? 'v1 实测切点（红段超过 6 秒）' : '拟定分镜轨'}</p>${rhythmBar(ownShots, true)}</section>
      <section class="wf-panel"><h4>原片音轨体检</h4>
      ${noVoice ? '<div class="wf-alert">🔒 原片无配音 · 下游脚本与终混红锁禁用旁白</div><label><input type="checkbox" disabled> 旁白轨</label>' :
        `<p>原片配音 ${audio?.hasVoiceover === true ? '有' : absent}</p>`}
      <p>人声占比 ${Number.isFinite(audio?.vocalRatio) ? (audio.vocalRatio * 100).toFixed(1) + '%' : absent}</p>
      ${sample ? `<p>${text(sample.sourceGap)} 精确曲风与 BPM 待补采。</p>` : ''}
      <h4>关键 Foley 动作</h4>${anchors.length ? `<table class="wf-table"><tbody>${anchors.map(anchor =>
        `<tr><td>${text(anchor.timecode)}</td><td>${text(anchor.action)}</td><td>${text(anchor.foleyAsset)} · ±0.1 秒</td></tr>`).join('')}</tbody></table>` : '<p>[待采集] · ±0.1 秒硬咬合</p>'}
      ${sample?.recut?.foley?.length ? `<details><summary>v3 拟音时间线 · 原片咬合仍待复核</summary>
        ${list(sample.recut.foley.map(clip => secs(clip.timeSec) + ' · ' + clip.description))}</details>` : ''}
      <h4>配乐与试听</h4><p>${text(audio?.sourceBgmStyle)} · ${text(bgmPace)} BPM</p>
      ${sample?.recut?.bgmTitle ? `<p>v3 实用曲目 · ${text(sample.recut.bgmTitle)} · ${sample.recut.beatStops} 处刹停记录</p>` : ''}
      ${bgm.length ? bgm.map(track => `<label><input type="radio" name="wf-bgm" value="${esc(track.trackId)}"> ${text(track.title)} · ${text(track.bpm)} BPM</label>
        <audio controls preload="none" src="${esc(track.previewUrl)}" style="width:100%"></audio>`).join('') : '<p>[待采集] · 匹配候选与试听证据</p>'}</section>
      <section class="wf-panel"><h4>视觉钩子与转折</h4><p>${text(hook?.first3sHookType ?? sample?.sourceHook)}</p>${curve}
      ${list(hook?.turningPoints?.map(point => typeof point === 'object' ? secs(point.tsSec) + ' · ' + point.label : point))}
      <p>宇宙 ${text(hook?.universe)} · ${text(hook?.styleTags?.join(' / '))}</p></section>
      <section class="wf-panel"><h4>命中 Skill 与生效规则</h4><p>${matched ? [matched.skillCardId, matched.version, matched.primarySkill].filter(Boolean).map(esc).join(' · ') :
        '历史未路由 / 待补录'}</p>${list(matched?.topActiveRules ?? catalog?.vetoGates)}
      ${button('查看 Skill 规则原文', 'rules', matched?.skillCardId || (sample ? 'M-V4' : ''))}
      ${button('查看版本演进', 'mold', matched?.skillCardId || (sample ? 'M-V4' : ''))}</section>
      <section class="wf-panel"><h4>开拍确认</h4><p>${changing?.passed ? '已确认当前路由和飞书表 1 放行状态。' :
        '待补当前版本的项目路由、音轨体检及飞书放行记录。'}</p>
        ${sample ? `<p>历史飞书快照 ${clock(sample.releaseSnapshotAt)} · ${text(sample.releaseStatus)}</p>` : ''}
        <button type="button" class="wf-button wf-primary" data-wf="confirm" ${!changing?.routeRevision || changing?.passed ? 'disabled' : ''}>确认开拍</button>
        <p id="wf-confirm-message" role="status"></p></section>`;
  }

  function evolve(cardId) {
    const entries = (catalog?.evolutionLedger ?? []).filter(entry => !cardId || entry.moldCode === cardId);
    const labels = ['对标与音轨体检', '活 Skill 模具', '时间码审片纠偏', '规则版本更新', '原例与换例复验'];
    return `<div class="wf-timeline">${labels.map(label => `<span>${esc(label)}</span>`).join('')}</div>
      ${entries.map(entry => `<section class="wf-panel"><h4>${text(entry.moldCode)} · ${entry.previousVersion ?
        text(entry.previousVersion) + ' → ' : ''}${text(entry.version)}</h4><p>${text(entry.status)} · ${text(entry.triggerFeedbackRef)}</p>
      <p>${text(entry.issueSummary)}</p>${entry.ruleDiff ? `<p>${text(entry.ruleDiff)}</p>` : ''}</section>`).join('')}
      ${comparisonTable(current?.detail?.case25)}${!current?.detail?.case25 && summary?.linkedSampleId ?
        button('查看 #25 的 0 Flow 重剪记录', 'project', summary.linkedSampleId) : ''}${tableLink('skills')}`;
  }

  function renderDrawer(shouldFocus = false) {
    const box = $('#wf-drawer');
    box.hidden = !drawer;
    if (!drawer) return;
    const step = drawer === '7.5' ? blueprint.recutGate : blueprint.steps.find(item => String(item.stepNo) === drawer);
    const feed = drawer === 'evolution' || drawer === 'rules';
    if (!step && !feed) { box.hidden = true; return; }
    $('#wf-drawer-title').textContent = step ? '第 ' + step.stepNo + ' 步 · ' + step.title :
      (drawer === 'rules' ? 'Skill 规则原文' : '审片纠偏与 Skill 演进');
    const card = catalog?.liveSkillCards?.find(item => item.skillCardId === selectedMold);
    const showRefs = step?.docOrScriptRefs.map(ref => `<li>${pill(ref.type.toUpperCase())} ${text(ref.label)} · ${button('复制路径', 'copy', ref.refPath)}
      ${!ref.exists ? pill('待合入', 'yellow') : ''}</li>`).join('');
    const stepInfo = !step ? '' : `<div class="wf-actions">${pill(step.healthLight + '灯', shades[step.healthLight], true)}${pill(step.automationState)}
      <span class="wf-meta">${text(step.ownerRole)}</span></div>
      <div class="wf-panel"><h4>当前短板与复验</h4><p>${text(step.gapNote)}</p><p>${text(step.fixEta)}</p></div>
      ${owners[step.stepNo] ? `<p>${pill('老板介入点 ' + owners[step.stepNo], 'owner')} ${esc(appeal(step.stepNo))}</p>` : ''}`;
    const info = !step ? '' : `<div class="wf-two"><div class="wf-panel"><h4>输入</h4>${list(step.inputs)}</div><div class="wf-panel"><h4>输出</h4>${list(step.outputs)}</div></div>
      <section class="wf-panel"><h4>硬门禁</h4>${list(step.hardGates, true)}</section><section class="wf-panel"><h4>规范与脚本</h4><ul class="wf-list">${showRefs}</ul></section>`;
    const context = drawer === 'rules' ? `<div class="wf-panel"><h4>${text(card?.trackName)}</h4>${list(card?.vetoGates ?? catalog?.vetoGates)}
      <details><summary>当前赛道路由条文</summary><pre style="white-space:pre-wrap">${esc(JSON.stringify(catalog?.rules.rules.filter(rule => !selectedMold || rule.output.moldCode === selectedMold), null, 2))}</pre></details></div>` :
      drawer === 'evolution' || drawer === '9' ? evolve(selectedMold) :
      drawer === '2' ? whitebox() : drawer === '7.5' || drawer === '8' ? recutView() : '';
    $('#wf-drawer-body').innerHTML = stepInfo + context + info;
    if (shouldFocus) box.focus({ preventScroll: true });
  }

  function options(values) { return values.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join(''); }

  function renderRouting() {
    if (!catalog || $('#wf-route-form')) return;
    const universe = Object.keys(catalog.rules.universeMeta);
    $('#wf-routing').innerHTML = `<article class="wf-card"><div class="wf-actions"><label>题材 <select id="wf-filter-genre"><option value="">全部</option>${options(matrixGenres)}</select></label>
      <label>宇宙 <select id="wf-filter-universe"><option value="">全部</option>${options(universe)}</select></label></div><div id="wf-matrix"></div></article>
      <article class="wf-card"><h3>即时试算</h3><form class="wf-form" id="wf-route-form">
        <div class="wf-options"><label>对标题材<select name="genre">${options(matrixGenres)}</select></label>
        <label>目标宇宙<select name="universe">${options(universe)}</select></label></div>
        <fieldset><legend>制作特征</legend><label><input type="checkbox" name="spoken"> 含真人口播或数字人</label>
        <label><input type="checkbox" name="replica"> 需 1:1 逐帧复刻</label>
        <label><input type="checkbox" name="dual"> 需 9:16 与 16:9</label></fieldset>
        <label>目标时长<select name="duration">${options(['≤30 秒', '31–90 秒', '>90 秒'])}</select></label>
        <div class="wf-actions">${button('#25 猫咪美食', 'example', 'case25')}${button('数字人口播', 'example', 'avatar')}${button('MG 动效科普', 'example', 'mg')}</div>
      </form><div class="wf-result" id="wf-result" aria-live="polite"></div>
      <p class="wf-meta">规则 ${text(catalog.rulesMeta.version)} · ${text(catalog.rulesMeta.sha256Short)}</p></article>`;
    renderMatrix();
    renderPreview();
  }

  function renderMatrix() {
    const genre = $('#wf-filter-genre').value;
    const universe = $('#wf-filter-universe').value;
    const valid = (condition, value) => !value || condition === undefined || [].concat(condition).includes(value);
    const rows = catalog.rules.rules.filter(row => valid(row.when.contentForm, genre) && valid(row.when.universe, universe));
    $('#wf-matrix').innerHTML = rows.map(row => {
      const effective = row.output;
      return `<div class="wf-matrix-row"><div><strong>${text([].concat(row.when.contentForm ?? '各题材').join(' / '))}</strong>
        <p>${text([].concat(row.when.universe ?? '全部宇宙').join(' / '))} · ${text(row.id)}</p></div>
        <div><strong>${text(effective.primarySkill)}</strong><p>${text(effective.companionSkills.slice(0, 3).join(' / '))}</p></div>
        <details><summary>命中条件、排除项与必查项</summary><p>${text(row.label)}</p><p>${esc(Object.entries(row.when).map(([k,v]) => k + ' = ' + [].concat(v).join(' / ')).join(' · '))}</p>
        ${list(effective.exclusions)}${list(effective.mandatoryChecklist)}</details></div>`;
    }).join('') + `<p class="wf-meta">兜底 ${text(catalog.rules.fallbackRule.id)} · ${text(catalog.rules.fallbackRule.output.primarySkill)}</p>`;
  }

  function renderPreview() {
    const form = $('#wf-route-form');
    if (!form) return;
    const fields = form.elements;
    const genre = fields.genre.value;
    const animated = genre === '漫剧短剧';
    const avatar = genre === '数字人口播';
    const product = genre === '产品演示';
    const exact = fields.replica.checked;
    const spoken = fields.spoken.checked || avatar;
    const cat = animated && form.dataset.example === 'case25';
    const diagnosis = {
      contentForm: genre, universe: fields.universe.value,
      subTrack: cat ? 'cat_cooking' : avatar ? 'ai_avatar_ip' : 'general',
      voiceMode: spoken ? '单人真声或数字人' : '纯环境音Foley',
      rhythmProfile: product || genre === 'MG动效科普' ? '信息密度拆解' : fields.duration.value === '≤30 秒' ? '快切卡点' : '叙事稳拍',
      conversionGoal: product ? '软件试用获客' : avatar ? '品牌信任IP' : '涨粉爆款',
      budgetMode: animated && !cat ? 'ultra_flow_4k' : 'low_cost_local',
      ...(exact ? { sourceMode: 'FULL_VIDEO_FRAMES' } : {}),
      audioProfile: { hasVoiceover: spoken },
    };
    const warnings = [
      animated && diagnosis.universe === 'U6' ? 'P0-9 题材画风错配警告 · 漫剧勿套暗黑模板' : '',
      fields.dual.checked ? '双画幅须分别核验字幕、主体和封面安全区' : '',
      exact ? '按完整原片场景试算，正式路由仍须验证原片与音轨' : '',
    ].filter(Boolean);
    try {
      const result = routePreview(diagnosis, catalog.rules, { preview: true });
      const mold = catalog.liveSkillCards.find(card => card.skillCardId === result.moldCode);
      const copy = { ...result, status: 'simulation_only' };
      $('#wf-result').innerHTML = `<h4>试算建议</h4><p><strong>${text(result.primarySkill)}</strong> ${mold ? pill(mold.trackName) : ''}</p>
        <p class="wf-meta">${mold ? '模具规格 · ' + esc(mold.skillCardId) : '本机技能目录 · ' + esc(result.primarySkill) + '/SKILL.md'}</p>
        <p>辅助 Skill · ${text(result.secondarySkills.join(' / '))}</p>
        <details open><summary>命中理由</summary><p>${text(result.matchedRuleId)} · ${text(result.rationale)}</p></details>
        ${warnings.length ? `<div class="wf-alert">${esc(warnings.join(' · '))}</div>` : ''}
        <details><summary>排除项</summary>${list(result.excluded)}</details>
        <details><summary>必查项</summary>${list(result.requiredChecks)}</details>
        ${button('复制试算片段', 'copy', JSON.stringify(copy, null, 2))}`;
    } catch (error) {
      $('#wf-result').innerHTML = `<div class="wf-alert">${esc(error.message)}${warnings.length ? ' · ' + esc(warnings.join(' · ')) : ''}</div>`;
    }
  }

  function render() {
    renderHeader();
    renderMap();
    renderProjects();
    renderProjectDetail();
    renderMolds();
    renderRouting();
    renderDrawer();
  }

  function errorBanner(error) {
    const alert = $('#wf-error');
    alert.hidden = !error;
    alert.innerHTML = error ? `<div class="wf-alert">回读失败 · ${esc(error.message || '网络中断')} ${button('重试', 'refresh')}</div>` : '';
  }

  async function fetchDetail(force = false) {
    const id = chosen;
    detailError = '';
    if (!id) { current = null; renderProjectDetail(); renderDrawer(); return; }
    try {
      const data = await cached('workflow-summary?projectId=' + encodeURIComponent(id), force);
      if (chosen === id) current = data;
    } catch (error) {
      if (chosen === id) detailError = error.message;
    }
    if (chosen === id) { renderProjectDetail(); renderDrawer(); }
  }

  async function refresh(force = false) {
    const results = await Promise.allSettled([cached('workflow-summary?limit=20', force), cached('workflow-catalog', force)]);
    if (results[0].status === 'fulfilled') summary = results[0].value;
    if (results[1].status === 'fulfilled') catalog = results[1].value;
    const failure = results.find(result => result.status === 'rejected');
    errorBanner(failure?.reason);
    render();
    await fetchDetail(force);
  }

  function onLocation() {
    const params = new URL(location.href).searchParams;
    if (chosen !== (params.get('project') ?? '')) { chosen = params.get('project') ?? ''; current = null; }
    drawer = /^(?:[1-9]|7\.5)$/.test(params.get('step') ?? '') ? params.get('step') : '';
    render();
    clearTimeout(openTimeout);
    openTimeout = setTimeout(() => { void refresh(); }, 0);
  }

  function changeLocation(project, step) {
    const next = pathFor(project, step);
    if (next !== location.pathname + location.search) history.pushState({}, '', next);
  }

  function select(id) {
    chosen = id;
    current = null;
    changeLocation(chosen, drawer);
    renderProjects();
    renderProjectDetail();
    void fetchDetail();
  }

  root.addEventListener('submit', event => event.preventDefault());
  root.addEventListener('change', event => {
    const el = event.target;
    if (el.id === 'wf-project-select') select(el.value);
    if (el.id === 'wf-filter-genre' || el.id === 'wf-filter-universe') renderMatrix();
    if (el.form?.id === 'wf-route-form') {
      if (el.name === 'genre') {
        el.form.elements.universe.value = matrixUniverses[matrixGenres.indexOf(el.value)];
        delete el.form.dataset.example;
      }
      renderPreview();
    }
  });
  root.addEventListener('click', async event => {
    const target = event.target.closest('[data-wf]');
    if (!target) return;
    const { wf, value } = target.dataset;
    if (target.getAttribute('aria-disabled') === 'true') return;
    if (wf === 'open' || wf === 'mold' || wf === 'rules') {
      if (!drawer) lastFocus = target;
      drawer = wf === 'open' ? value : wf === 'mold' ? 'evolution' : 'rules';
      if (wf !== 'open') selectedMold = value;
      else selectedMold = '';
      changeLocation(chosen, drawer);
      renderMap();
      renderDrawer(true);
    } else if (wf === 'close') {
      const prev = drawer;
      drawer = '';
      changeLocation(chosen, '');
      renderMap();
      renderDrawer();
      if (lastFocus?.isConnected) lastFocus.focus();
      else $(`[data-wf="open"][data-value="${prev}"]`)?.focus();
    } else if (wf === 'project') select(value);
    else if (wf === 'refresh') await refresh(true);
    else if (wf === 'owners') { filterOwners = !filterOwners; renderHeader(); renderMap(); $('[data-wf=owners]').focus(); }
    else if (wf === 'panel') {
      panel = value;
      $('#wf-routing').dataset.panel = panel;
      for (const toggle of root.querySelectorAll('[data-wf=panel]')) toggle.setAttribute('aria-pressed', String(toggle.dataset.value === panel));
    } else if (wf === 'example') {
      const form = $('#wf-route-form');
      form.dataset.example = value;
      const index = ['case25', 'avatar', 'mg'].indexOf(value);
      form.elements.genre.value = matrixGenres[index];
      form.elements.universe.value = matrixUniverses[index];
      form.elements.replica.checked = index === 0;
      form.elements.spoken.checked = index === 1;
      renderPreview();
    } else if (wf === 'copy') {
      try { await navigator.clipboard.writeText(value); target.textContent = '已复制'; }
      catch { target.textContent = '复制受限'; }
    } else if (wf === 'confirm') {
      target.disabled = true;
      const message = $('#wf-confirm-message');
      try {
        const routeRevision = current?.detail?.shootLock?.routeRevision;
        const res = await fetch(prefix + 'workflow-confirm', { method: 'POST', credentials: 'same-origin',
          headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: chosen, routeRevision, bgmTrackId: $('[name=wf-bgm]:checked')?.value }) });
        const data = await res.json();
        if (!res.ok || !data.ok) throw Error(data.message || 'HTTP ' + res.status);
        await fetchDetail(true);
      } catch (error) { message.textContent = error.message; target.disabled = false; }
    }
  });
  root.addEventListener('toggle', event => {
    if (mobile() && event.target.open && event.target.matches('[data-mold]')) {
      for (const other of root.querySelectorAll('[data-mold][open]')) if (other !== event.target) other.open = false;
    }
  }, true);
  document.addEventListener('keydown', event => {
    if (!root.hidden && drawer && event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      $('[data-wf=close]').click();
    }
  }, true);
  window.__openStudioWorkflow = onLocation;
}
