(() => {
  const U = globalThis.ProcessingUtils || {};
  const activeSlotByProject = new Map();
  const searchStateByProject = new Map();
  const timelineFilterByProject = new Map();
  const timelineExpandedByProject = new Map();

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function ensureProjectLayerFields(project = {}) {
    if (!project || typeof project !== 'object') return project;
    const defPriority = U.DEFAULT_LAYER_PRIORITY_SPEC || {
      separateBackgroundAndMotion: true,
      motionPriority: 'P0',
      motionPriorityRank: 1,
      bgCarouselPriority: 'P0',
      bgCarouselPriorityRank: 1,
      carouselIntervalSec: 3.5,
      maxStaticBgHoldSec: 4.5
    };
    project.layerPrioritySpec = {
      ...defPriority,
      ...(project.layerPrioritySpec && typeof project.layerPrioritySpec === 'object' ? project.layerPrioritySpec : {}),
      separateBackgroundAndMotion: true
    };
    if (!Array.isArray(project.scriptTable) || !project.scriptTable.length) {
      if (U.buildAutoSlicedScriptTable) {
        project.scriptTable = U.buildAutoSlicedScriptTable(project?.sliceSpec?.totalDurationSec || 30, {
          castMode: project?.characterSpec?.mode || 'single',
          refFrameUrl: project?.sourceCoverUrl || '',
          bgmTitle: project?.bgmTrack?.title || '',
          title: project?.title || ''
        });
      } else {
        project.scriptTable = [];
      }
    }
    if (!project.motionDeconstruction || typeof project.motionDeconstruction !== 'object') {
      project.motionDeconstruction = U.buildMotionDeconstructionSpec
        ? U.buildMotionDeconstructionSpec(project, project.scriptTable)
        : { motionPriority: 'P0', benchmarkVisualLogic: '', targetTransitionSec: 0.18, layers: [], keyMoments: [] };
    }
    if (!project.backgroundCore || typeof project.backgroundCore !== 'object') {
      project.backgroundCore = U.buildBackgroundCoreSpec
        ? U.buildBackgroundCoreSpec(project, project.scriptTable)
        : { carouselPriority: 'P0', carouselIntervalSec: 3.5, maxHoldSec: 4.5, extractedKeywords: [], slots: [], candidateGallery: [] };
    }
    if (!project.beatSyncSpec || typeof project.beatSyncSpec !== 'object') {
      project.beatSyncSpec = U.buildBeatSyncSpec
        ? U.buildBeatSyncSpec(project, project.secondTimeline)
        : { engine: 'bpm-grid-predictor', mode: 'downbeat_cut', bpm: 120, meter: '4/4', durationSec: 30, beats: [], downbeats: [], onsets: [], secondBeats: [] };
    }
    if (!Array.isArray(project.secondTimeline) || !project.secondTimeline.length) {
      project.secondTimeline = U.buildPerSecondTimeline
        ? U.buildPerSecondTimeline(project, project.scriptTable, { beatSyncSpec: project.beatSyncSpec })
        : [];
    }
    if (!project.rollArchitecture || typeof project.rollArchitecture !== 'object') {
      project.rollArchitecture = U.buildRollArchitectureSpec
        ? U.buildRollArchitectureSpec(project, project.scriptTable, project.secondTimeline)
        : { tracks: U.ROLL_TRACK_DEFINITIONS || [], continuousTracks: ['A-Roll', 'E-Roll', 'F-Roll', 'VO', 'BGM'], triggerTracks: ['B-Roll', 'C-Roll', 'D-Roll', 'R-Roll', 'SFX'], tokenBudget: U.estimatePerSecondTokenCost ? U.estimatePerSecondTokenCost(30) : null };
    }
    if (!project.storyboardGrid || typeof project.storyboardGrid !== 'object' || !Array.isArray(project.storyboardGrid.groups)) {
      project.storyboardGrid = U.buildStoryboardGridPlan
        ? U.buildStoryboardGridPlan(project, { scriptTable: project.scriptTable, secondTimeline: project.secondTimeline })
        : { gridMode: '15grid', cols: 5, rows: 3, cellsPerGrid: 15, segmentSec: 15, totalDurationSec: 30, groupCount: 2, selectedGroupIndex: 0, groups: [], logicValidation: { ok: true, issueCount: 0, summary: '通过' } };
    }
    return project;
  }

  function renderGridCanvasAndDownload(project, gridPlan, groupIdx = 0) {
    if (typeof document === 'undefined') return '';
    const grp = (gridPlan?.groups || [])[groupIdx] || (gridPlan?.groups || [])[0];
    if (!grp) return '';
    const cols = Number(gridPlan.cols || 5);
    const rows = Number(gridPlan.rows || 3);
    const cellW = 280;
    const cellH = 190;
    const pad = 18;
    const headerH = 56;
    const canvas = document.createElement('canvas');
    canvas.width = pad * 2 + cols * cellW + (cols - 1) * 10;
    canvas.height = headerH + pad + rows * cellH + (rows - 1) * 10 + pad;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#06080f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`${String(project.title || '分镜宫格图').slice(0, 28)} · ${cols}×${rows} (${gridPlan.cellsPerGrid}宫格) 第${grp.groupIndex}/${gridPlan.groupCount}组 [${grp.timeRange}]`, pad, 34);
    (grp.cells || []).forEach((cell, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = pad + col * (cellW + 10);
      const y = headerH + row * (cellH + 10);
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 1.5;
      ctx.fillRect(x, y, cellW, cellH);
      ctx.strokeRect(x, y, cellW, cellH);
      ctx.fillStyle = '#d4af37';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`#${String(cell.cellNo).padStart(2, '0')} · ${cell.timecode} · ${cell.shotNo} · ${cell.primaryRoll}`, x + 10, y + 22);
      ctx.fillStyle = '#e5e7eb';
      ctx.font = '12px sans-serif';
      const vTxt = String(cell.visualPrompt || '').slice(0, 20);
      const aTxt = String(cell.audioCue || '').slice(0, 20);
      const sTxt = String(cell.sfxCue || '').slice(0, 20);
      const rTxt = String(cell.rRollNote || '').slice(0, 20);
      ctx.fillText(`画: ${vTxt}`, x + 10, y + 54);
      ctx.fillText(`音: ${aTxt}`, x + 10, y + 84);
      ctx.fillText(`效: ${sTxt}`, x + 10, y + 114);
      ctx.fillStyle = '#93c5fd';
      ctx.fillText(`R: ${rTxt}`, x + 10, y + 144);
    });
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${String(project.id || 'grid').slice(0, 32)}-${gridPlan.gridMode}-g${grp.groupIndex}.png`;
    document.body.append(a);
    a.click();
    a.remove();
    return url;
  }

  function toThumbUrl(url) {
    if (!url) return '';
    return U.toProxyCoverUrl ? U.toProxyCoverUrl(url) : url;
  }

  function getSearchState(project) {
    let st = searchStateByProject.get(project.id);
    if (!st) {
      const kws = project?.backgroundCore?.extractedKeywords?.length
        ? project.backgroundCore.extractedKeywords
        : (U.extractCopyKeywords ? U.extractCopyKeywords(`${project.title || ''} ${(project.scriptTable || []).map(r => r.line || '').join(' ')}`) : []);
      st = {
        query: kws.slice(0, 5).join(' '),
        includeWeb: false,
        loading: false,
        error: '',
        candidates: Array.isArray(project?.backgroundCore?.candidateGallery) ? project.backgroundCore.candidateGallery : []
      };
      searchStateByProject.set(project.id, st);
    }
    return st;
  }

  async function searchMaterialImagesForProject(project, queryOverride, opts = {}) {
    ensureProjectLayerFields(project);
    const st = getSearchState(project);
    const q = String(queryOverride !== undefined ? queryOverride : st.query || '').trim();
    st.query = q;
    st.loading = true;
    st.error = '';

    const rows = Array.isArray(project.scriptTable) ? project.scriptTable : [];
    const scriptText = [project.title, ...rows.map(r => `${r.line || ''} ${r.bgDesc || ''}`)].filter(Boolean).join('\n');
    const lines = rows.map(r => ({
      shotNo: r.shotNo,
      duration: r.duration,
      line: r.line || '',
      bgDesc: r.bgDesc || r.backgroundLayer?.desc || r.sceneDesc || '',
      keywords: r.bgKeywords || r.backgroundLayer?.keywords || []
    }));

    const localCtx = typeof opts.getVisualContext === 'function' ? opts.getVisualContext() : { sampleList: [], frameIds: globalThis.MaterialFrameIds || new Set() };
    const localRes = U.searchLocalMaterialImages
      ? U.searchLocalMaterialImages(q || scriptText, { ...localCtx, extraCandidates: st.candidates }, { limit: 24 })
      : { queryKeywords: [], items: [] };

    let cloudItems = [];
    let queryKeywords = localRes.queryKeywords || [];
    let slotMatches = [];
    try {
      const res = await fetch('/api/materials/search-images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          q,
          scriptText,
          lines,
          includeWeb: Boolean(st.includeWeb),
          carouselIntervalSec: project.layerPrioritySpec?.carouselIntervalSec || 3.5,
          limit: 24
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok) {
          cloudItems = Array.isArray(data.items) ? data.items : [];
          if (Array.isArray(data.queryKeywords) && data.queryKeywords.length) queryKeywords = data.queryKeywords;
          slotMatches = Array.isArray(data.slotMatches) ? data.slotMatches : [];
        }
      }
    } catch {
      /* fallback to local results seamlessly */
    }

    const mergedMap = new Map();
    for (const c of [...cloudItems, ...(localRes.items || [])]) {
      const url = String(c?.imageUrl || c?.coverUrl || '').trim();
      if (!url || mergedMap.has(url)) continue;
      mergedMap.set(url, {
        id: c.id || '',
        title: c.title || '',
        imageUrl: url,
        source: c.source || 'benchmarks_pool',
        sourceLabel: c.sourceLabel || '素材池',
        score: Number(c.score || 1),
        keywordsMatched: Array.isArray(c.keywordsMatched) ? c.keywordsMatched : []
      });
    }
    const merged = [...mergedMap.values()].sort((a, b) => b.score - a.score);
    st.candidates = merged;
    st.loading = false;
    project.backgroundCore.extractedKeywords = queryKeywords.length ? queryKeywords : project.backgroundCore.extractedKeywords;
    project.backgroundCore.candidateGallery = merged.slice(0, 30);
    return { candidates: merged, queryKeywords, slotMatches };
  }

  function toGridPreviewUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const m = /\/d\/([A-Za-z0-9_-]{15,})|[?&]id=([A-Za-z0-9_-]{15,})/.exec(s);
    const id = m ? (m[1] || m[2] || '') : (/^[A-Za-z0-9_-]{15,}$/.test(s) ? s : '');
    if (id) return `/api/media/gdrive-thumb/${encodeURIComponent(id)}?sz=w900`;
    return toThumbUrl(s);
  }

  function renderStoryboardCanvasHtml(project = {}) {
    ensureProjectLayerFields(project);
    const sg = project.storyboardGrid || {};
    const sgGroups = Array.isArray(sg.groups) ? sg.groups : [];
    const sgIdx = Math.max(0, Math.min(Math.max(0, sgGroups.length - 1), Number(sg.selectedGroupIndex || 0)));
    const activeGroup = sgGroups[sgIdx] || sgGroups[0] || { groupIndex: 1, timeRange: '00:00-00:15', cells: [] };
    const secTimeline = Array.isArray(project.secondTimeline) ? project.secondTimeline : [];
    const logicVal = sg.logicValidation || (U.validateMultiTrackLogic ? U.validateMultiTrackLogic(project, secTimeline, sg) : { ok: true, issueCount: 0, summary: '校验通过' });
    const boundImgUrl = toGridPreviewUrl(sg.renderedImageUrl || '');
    return `
        <div class="sls-module-card" data-sls-grid-canvas="1" aria-label="九宫格或十五宫格分镜图生成与音画校验">
          <div class="sls-module-head">
            <h4>板块 ②-B · 九宫格 / 十五宫格分镜图生成 · 提示词画布（连贯流第 2 步 · 点对点 A-F+R Roll）</h4>
            <div class="sls-beat-actions">
              <button type="button" class="sls-btn" data-sls-grid-fix="1">🛡️ 一键修复音画错位</button>
              <button type="button" class="sls-btn" data-sls-copy-grid-prompt="1">📋 复制整组宫格生图提示词</button>
              <button type="button" class="sls-btn primary" data-sls-grid-export="1">🎨 生成并下载提示词画布 PNG</button>
            </div>
          </div>
          <div class="sls-controls-row">
            <label>宫格规格
              <select data-sls-grid-mode>
                <option value="15grid" ${sg.gridMode !== '9grid' ? 'selected' : ''}>十五宫格 (5×3 · 每15s一组)</option>
                <option value="9grid" ${sg.gridMode === '9grid' ? 'selected' : ''}>九宫格 (3×3 · 每9s一组)</option>
              </select>
            </label>
            <label>全片参考时长(s)
              <select data-sls-grid-dur>
                ${[30, 60, 120, 180, 300].map(sec => `<option value="${sec}" ${Number(sg.totalDurationSec || 30) === sec ? 'selected' : ''}>${sec}s (${Math.ceil(sec / Number(sg.segmentSec || 15))}组宫格)</option>`).join('')}
              </select>
            </label>
            <label>当前组别
              <select data-sls-grid-group>
                ${sgGroups.map((g, gi) => `<option value="${gi}" ${gi === sgIdx ? 'selected' : ''}>第 ${g.groupIndex}/${sgGroups.length} 组 · ${esc(g.timeRange)}</option>`).join('')}
              </select>
            </label>
            <span class="sls-badge-p0" style="${logicVal.ok ? '' : 'background:#fee2e2;color:#991b1b;border-color:#fca5a5;'}">${esc(logicVal.summary || '校验通过')}</span>
          </div>
          <div class="sls-grid-bind-bar">
            <label class="sls-grid-bind-label">已生成多宫格大图（Drive ID / URL）
              <input type="text" class="sls-search-input" data-sls-grid-img-url value="${esc(sg.renderedImageUrl || '')}" placeholder="复制上方提示词去 Gemini / Flow 出图后，粘贴 Drive ID 或图片链接联动预览">
            </label>
            ${sg.approved ? '<span class="sls-badge-sep">✅ 宫格提示词画布已就绪</span>' : '<span class="sls-badge-p0">待生成/锁定宫格图</span>'}
          </div>
          ${boundImgUrl ? `
            <div class="sls-grid-rendered-preview">
              <img src="${esc(boundImgUrl)}" alt="已生成多宫格提示词图预览" loading="lazy" referrerpolicy="no-referrer">
              <div class="sls-grid-rendered-caption">已绑定第 ${activeGroup.groupIndex}/${sg.groupCount || 1} 组（${sg.cellsPerGrid || 15} 宫格）提示词成图 · 可直接用于 04 锁图与 05 Flow 切片</div>
            </div>
          ` : ''}
          <div class="sls-storyboard-grid is-cols-${Number(sg.cols || 5)}" aria-label="点对点分镜宫格图预览">
            ${(activeGroup.cells || []).map(cell => {
              const cellThumb = toThumbUrl(cell.bgImageUrl || '');
              return `
              <div class="sls-grid-cell" data-sls-cell-no="${Number(cell.cellNo)}">
                <div class="sls-grid-cell-head">
                  <strong>#${String(cell.cellNo).padStart(2, '0')} · ${esc(cell.timecode)}</strong>
                  <span>${esc(cell.shotNo)} · ${esc(cell.primaryRoll)}</span>
                </div>
                ${cellThumb ? `<div class="sls-grid-cell-thumb"><img src="${esc(cellThumb)}" alt="格#${cell.cellNo}" loading="lazy" referrerpolicy="no-referrer"></div>` : ''}
                <textarea class="sls-grid-cell-prompt" rows="2" data-sls-cell-prompt="${Number(cell.cellNo)}" aria-label="第${cell.cellNo}格画面提示词">${esc(String(cell.visualPrompt || ''))}</textarea>
                <div class="sls-grid-cell-line">音：${esc(String(cell.audioCue || '').slice(0, 32))}</div>
                <div class="sls-grid-cell-meta">效：${esc(String(cell.sfxCue || '').slice(0, 24))} | R：${esc(String(cell.rRollNote || '').slice(0, 22))}</div>
              </div>
            `;
            }).join('')}
          </div>
        </div>`;
  }

  function renderStudioHtml(project, opts = {}) {
    ensureProjectLayerFields(project);
    const lp = project.layerPrioritySpec;
    const md = project.motionDeconstruction;
    const bc = project.backgroundCore;
    const rows = Array.isArray(project.scriptTable) ? project.scriptTable : [];
    const activeSlotIdx = Math.min(Math.max(0, activeSlotByProject.get(project.id) || 0), Math.max(0, rows.length - 1));
    const activeShotNo = rows[activeSlotIdx]?.shotNo || 'S01';
    const st = getSearchState(project);
    const filledCnt = rows.filter(r => r.bgImageUrl || r.backgroundLayer?.imageUrl || r.refFrameUrl).length;
    const keywords = (bc.extractedKeywords && bc.extractedKeywords.length)
      ? bc.extractedKeywords
      : (U.extractCopyKeywords ? U.extractCopyKeywords(`${project.title || ''} ${rows.map(r => r.line || '').join(' ')}`) : []);
    const candidates = st.candidates.length ? st.candidates : (bc.candidateGallery || []);
    const ra = project.rollArchitecture || {};
    const tracks = Array.isArray(ra.tracks) && ra.tracks.length ? ra.tracks : (U.ROLL_TRACK_DEFINITIONS || []);
    const tokenBudget = ra.tokenBudget || (U.estimatePerSecondTokenCost ? U.estimatePerSecondTokenCost(project?.sliceSpec?.totalDurationSec || 30) : null);
    const beatSpec = project.beatSyncSpec || {};
    const openSkills = Array.isArray(U.OPEN_VIDEO_SKILLS_REGISTRY) ? U.OPEN_VIDEO_SKILLS_REGISTRY : [];
    const secTimeline = Array.isArray(project.secondTimeline) ? project.secondTimeline : [];
    const shotNos = [...new Set(secTimeline.map(t => t.shotNo).filter(Boolean))];
    const activeShotFilter = timelineFilterByProject.get(project.id) || 'ALL';
    const filteredTimeline = activeShotFilter === 'ALL' ? secTimeline : secTimeline.filter(t => t.shotNo === activeShotFilter);
    const isExpanded = timelineExpandedByProject.get(project.id) === true;
    const shownTimeline = isExpanded ? filteredTimeline : filteredTimeline.slice(0, 8);

    return `
      <section class="sls-panel" data-sls-root="${esc(project.id)}" aria-label="背景层与动效层分离双核心工程">
        <div class="sls-priority-bar">
          <div class="sls-priority-card">
            <div class="sls-priority-head">
              <strong>动效优先层</strong>
              <div>
                <span class="sls-badge-sep">层分离已启用</span>
                <span class="sls-badge-p0">${esc(lp.motionPriority || 'P0')} 优先</span>
              </div>
            </div>
            <div class="sls-controls-row">
              <label>动效优先级
                <select data-sls-motion-priority>
                  <option value="P0" ${lp.motionPriority === 'P0' ? 'selected' : ''}>P0 最高优先（先拆解先渲染）</option>
                  <option value="P1" ${lp.motionPriority === 'P1' ? 'selected' : ''}>P1 高优先</option>
                  <option value="P2" ${lp.motionPriority === 'P2' ? 'selected' : ''}>P2 标准</option>
                </select>
              </label>
              <label>转场时长(s)
                <input type="number" step="0.02" min="0.08" max="1" style="width:62px;" data-sls-trans-sec value="${Number(md.targetTransitionSec || 0.18)}">
              </label>
            </div>
          </div>
          <div class="sls-priority-card">
            <div class="sls-priority-head">
              <strong>背景图轮播优先层</strong>
              <span class="sls-badge-p0">${esc(lp.bgCarouselPriority || 'P0')} · ${filledCnt}/${rows.length} 镜</span>
            </div>
            <div class="sls-controls-row">
              <label>轮播优先级
                <select data-sls-carousel-priority>
                  <option value="P0" ${lp.bgCarouselPriority === 'P0' ? 'selected' : ''}>P0 高频轮播切换</option>
                  <option value="P1" ${lp.bgCarouselPriority === 'P1' ? 'selected' : ''}>P1 常规轮播</option>
                </select>
              </label>
              <label>每张驻留(s)
                <input type="number" step="0.5" min="1.5" max="8" style="width:62px;" data-sls-carousel-sec value="${Number(lp.carouselIntervalSec || 3.5)}">
              </label>
              <span style="font-size:11px;color:#4a6757;">单图驻留上限 ≤ ${Number(lp.maxStaticBgHoldSec || 4.5)}s</span>
            </div>
          </div>
        </div>

        <div class="sls-two-col">
          <div class="sls-module-card" aria-label="对标画面理解与动效拆解板块">
            <div class="sls-module-head">
              <h4>板块 ① · 对标画面理解与动效拆解</h4>
              <button type="button" class="sls-btn" data-sls-sync-motion="1">同步动效拆解</button>
            </div>
            <textarea class="sls-ta" rows="3" data-sls-motion-logic placeholder="记录对标画面的视觉节奏理解、为何切镜以及动效拆解核心规律…">${esc(md.benchmarkVisualLogic || '')}</textarea>
            <div class="sls-layer-list">
              ${(md.layers || []).slice(0, 4).map(l => `
                <div class="sls-layer-item">
                  <strong>[${esc(l.priority || 'P0')}] ${esc(l.layerName)}</strong>
                  <span>${esc(l.animationSpec)} · <code>${esc(l.easingOrSpring)}</code></span>
                </div>
              `).join('')}
            </div>
            ${rows.length ? `
              <div style="font-size:11px;color:#41604e;">
                逐镜动效节拍：${rows.slice(0, 5).map(r => `<span class="sls-kw-chip" style="cursor:default;">${esc(r.shotNo)} [${esc(r.motionPriority || r.motionLayer?.priority || 'P0')}] ${esc((r.motionHierarchy || r.motionLayer?.hierarchy || '弹簧UI').slice(0, 16))}</span>`).join(' ')}
              </div>
            ` : ''}
          </div>

          <div class="sls-module-card" aria-label="背景图核心工程与填充板块">
            <div class="sls-module-head">
              <h4>板块 ② · 背景图核心工程与填充</h4>
              <button type="button" class="sls-btn primary" data-sls-autofill="1">${st.loading ? '填充中…' : '关键词一键填图'}</button>
            </div>
            <div class="sls-search-bar">
              <input type="search" class="sls-search-input" data-sls-kw-input value="${esc(st.query)}" placeholder="输入文案关键词（如：海外达人 邮件 工作流）">
              <label style="font-size:11.5px;display:inline-flex;align-items:center;gap:4px;">
                <input type="checkbox" data-sls-web-toggle ${st.includeWeb ? 'checked' : ''}> 全网图搜
              </label>
              <button type="button" class="sls-btn" data-sls-search="1">${st.loading ? '搜图中…' : '搜素材图'}</button>
            </div>
            ${keywords.length ? `
              <div class="sls-kw-chips" title="点击关键词追加搜索">
                <span style="font-size:11px;color:#52705e;">文案提取词：</span>
                ${keywords.slice(0, 10).map(kw => `<button type="button" class="sls-kw-chip" data-sls-pick-kw="${esc(kw)}">${esc(kw)}</button>`).join('')}
              </div>
            ` : ''}
            <div class="sls-slots-strip" aria-label="分镜背景图轮播槽位">
              ${rows.map((r, idx) => {
                const rawImg = r.bgImageUrl || r.backgroundLayer?.imageUrl || r.refFrameUrl || '';
                const thumb = toThumbUrl(rawImg);
                const cSec = r.bgCarouselSec || r.backgroundLayer?.carouselSec || lp.carouselIntervalSec || 3.5;
                return `
                  <button type="button" class="sls-slot-pill ${idx === activeSlotIdx ? 'is-active' : ''}" data-sls-slot-idx="${idx}" title="点击选中 ${esc(r.shotNo)} 后可在下方点选候选图替换">
                    <div class="sls-slot-thumb">
                      ${thumb ? `<img src="${esc(thumb)}" alt="${esc(r.shotNo)}" loading="lazy" referrerpolicy="no-referrer">` : '待填充'}
                    </div>
                    <div class="sls-slot-meta">
                      <strong>${esc(r.shotNo || 'S' + (idx + 1))}</strong> · ${esc(String(cSec))}s轮播
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
            ${candidates.length ? `
              <div class="sls-gallery" aria-label="关键词匹配素材背景图列表">
                ${candidates.slice(0, 12).map((c, cIdx) => {
                  const thumb = toThumbUrl(c.imageUrl);
                  return `
                    <div class="sls-cand-card">
                      <div class="sls-cand-thumb">
                        ${thumb ? `<img src="${esc(thumb)}" alt="${esc(c.title || '素材图')}" loading="lazy" referrerpolicy="no-referrer">` : ''}
                        <span class="sls-cand-src">${esc(c.sourceLabel || c.source || '素材池')}</span>
                      </div>
                      <div class="sls-cand-body">
                        <div class="sls-cand-title" title="${esc(c.title)}">${esc(c.title || '素材背景图')}</div>
                        <div class="sls-cand-kw">${c.keywordsMatched?.length ? `命中: ${esc(c.keywordsMatched.slice(0, 3).join('·'))}` : `相关度 ${esc(String(c.score || 1))}`}</div>
                        <button type="button" class="sls-btn" data-sls-assign="${cIdx}">设为 ${esc(activeShotNo)} 背景</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : `<div style="font-size:11.5px;color:#5a7766;padding:6px 0;">点击「🔍 搜素材图」或「✨ 按文案关键词一键填充背景图」自动检索匹配高相关背景图。</div>`}
          </div>
        </div>

        ${renderStoryboardCanvasHtml(project)}

        <div class="sls-module-card" aria-label="剪映工程级多轨拆解板块">
          <div class="sls-module-head">
            <h4>板块 ③ · 剪映工程级多轨拆解（A-F+R Roll 10轨）</h4>
            ${tokenBudget ? `<span class="sls-badge-p0">${esc(tokenBudget.summary)}</span>` : ''}
          </div>
          <div class="sls-tracks-grid">
            ${tracks.map(tr => `
              <div class="sls-track-pill ${tr.mode === 'continuous' ? 'is-cont' : 'is-trig'}">
                <div class="sls-track-top">
                  <strong>${esc(tr.code)}</strong>
                  <span class="sls-mode-tag">${tr.mode === 'continuous' ? '贯穿全片' : '节点触发'}</span>
                  <span class="sls-prio-tag">${esc(tr.priority || 'P0')}</span>
                </div>
                <div class="sls-track-label">${esc(tr.label)}</div>
                <div class="sls-track-hint">${esc(tr.hint)}</div>
              </div>
            `).join('')}
          </div>
          <div class="sls-node-summary">
            <span>🔊 SFX 触发秒点：<strong>${esc((ra.keyNodes?.sfxTriggerSecs || []).slice(0, 12).map(s => `${s}s`).join(' · ') || '按切镜/入场点')}</strong></span>
            <span>📝 C-Roll 入场秒点：<strong>${esc((ra.keyNodes?.textEnterSecs || []).slice(0, 10).map(s => `${s}s`).join(' · ') || '-')}</strong></span>
            <span>🖼️ B-Roll 切图秒点：<strong>${esc((ra.keyNodes?.carouselFlipSecs || []).slice(0, 10).map(s => `${s}s`).join(' · ') || '-')}</strong></span>
          </div>
        </div>

        <div class="sls-module-card" aria-label="音乐鼓点卡点对齐与开源视频Skill矩阵">
          <div class="sls-module-head">
            <h4>板块 ④ · 音乐与画面节奏鼓点卡点</h4>
            <div class="sls-beat-actions">
              <button type="button" class="sls-btn primary" data-sls-align-beats="1">鼓点磁吸对齐</button>
              <button type="button" class="sls-btn" data-sls-import-beats="1">导入鼓点 JSON</button>
              <button type="button" class="sls-btn" data-sls-copy-beat-cli="1">复制检测 CLI</button>
            </div>
          </div>
          <div class="sls-controls-row">
            <label>BGM 速度 (BPM)
              <input type="number" step="0.5" min="55" max="200" style="width:74px;" data-sls-bpm value="${Number(beatSpec.bpm || 120)}">
            </label>
            <label>卡点对齐模式
              <select data-sls-beat-mode>
                <option value="downbeat_cut" ${beatSpec.mode === 'downbeat_cut' ? 'selected' : ''}>强拍切大镜 + 正拍弹花字（推荐）</option>
                <option value="high_energy" ${beatSpec.mode === 'high_energy' ? 'selected' : ''}>高频鼓点快剪（Onset 全触发）</option>
                <option value="voice_first" ${beatSpec.mode === 'voice_first' ? 'selected' : ''}>口播语义优先 + 强拍点缀</option>
              </select>
            </label>
            <span class="sls-badge-sep">引擎：${esc(beatSpec.engine || 'bpm-grid-predictor')}</span>
            <span style="font-size:11.5px;color:#41604e;">已提取 <strong>${(beatSpec.downbeats || []).length}</strong> 个强拍 · <strong>${(beatSpec.beats || []).length}</strong> 个节拍</span>
          </div>
          <div class="sls-beat-strip" aria-label="强拍卡点时间点预览">
            ${(beatSpec.downbeats || []).slice(0, 16).map((t, i) => `<span class="sls-beat-chip">强拍#${i + 1} · ${Number(t).toFixed(2)}s</span>`).join('') || '<span style="font-size:11.5px;color:#5a7766;">点击「🥁 按鼓点磁吸对齐全片」或导入 beat_rhythm_align.py 实测 JSON</span>'}
          </div>
          ${openSkills.length ? `
            <div class="sls-skills-box">
              <div class="sls-skills-title">🧩 已嵌入流程的开源视频 Skill 与 GitHub 工具矩阵（供分身按环节直接调用）：</div>
              <div class="sls-skills-grid">
                ${openSkills.map(sk => `
                  <a class="sls-skill-card" href="${esc(sk.url)}" target="_blank" rel="noopener noreferrer" title="${esc(sk.desc)}">
                    <div class="sls-skill-top">
                      <strong>${esc(sk.name)}</strong>
                      <span>${esc(sk.status)}</span>
                    </div>
                    <div class="sls-skill-stage">${esc(sk.stage)}</div>
                    <div class="sls-skill-desc">${esc(sk.desc)}</div>
                  </a>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>

        <div class="sls-module-card" aria-label="逐秒颗粒度时间轴脚本">
          <div class="sls-module-head">
            <h4>板块 ⑤ · 逐秒颗粒度时间轴脚本 (${secTimeline.length}s)</h4>
            <div class="sls-beat-actions">
              <button type="button" class="sls-btn" data-sls-rebuild-timeline="1">重算逐秒表</button>
              <button type="button" class="sls-btn primary" data-sls-export-timeline-csv="1">导出逐秒多轨 CSV</button>
            </div>
          </div>
          <div class="sls-controls-row">
            <span style="font-size:11.5px;color:#41604e;">按镜号过滤：</span>
            <button type="button" class="sls-kw-chip ${activeShotFilter === 'ALL' ? 'is-active' : ''}" data-sls-tl-filter="ALL">全部 (${secTimeline.length}s)</button>
            ${shotNos.map(sn => `<button type="button" class="sls-kw-chip ${activeShotFilter === sn ? 'is-active' : ''}" data-sls-tl-filter="${esc(sn)}">${esc(sn)}</button>`).join('')}
          </div>
          <div class="sls-timeline-wrap">
            <table class="sls-timeline-table">
              <thead>
                <tr>
                  <th>秒数 / 镜号 / 鼓点</th>
                  <th>画面组成 &amp; E/F/R-Roll</th>
                  <th>动作 &amp; A-Roll 主画布</th>
                  <th>动画 (镜头/主体/口型)</th>
                  <th>动效 (C-Roll 进出 / D-Roll / B-Roll)</th>
                  <th>SFX 节点音效</th>
                  <th>音频 VO / BGM (贯穿)</th>
                </tr>
              </thead>
              <tbody>
                ${shownTimeline.map(t => `
                  <tr data-sls-sec="${Number(t.sec)}">
                    <td>
                      <strong>${esc(t.timeRange)}</strong> · <small>${esc(t.shotNo)}</small>
                      <input type="text" class="sls-tl-input" style="margin-top:4px;" data-sls-tl-field="beatCue" value="${esc(t.beatCue || '')}">
                    </td>
                    <td>
                      <input type="text" class="sls-tl-input" data-sls-tl-field="frameComposition" value="${esc(t.frameComposition || t.visualElements || '')}">
                      <div class="sls-tl-ro" style="margin-top:3px;"><small>E:${esc(t.eRoll || '')}<br>F:${esc(t.fRoll || '')}<br>R:${esc(t.rRoll || '')}</small></div>
                    </td>
                    <td>
                      <input type="text" class="sls-tl-input" data-sls-tl-field="actionNote" value="${esc(t.actionNote || '')}">
                      <div class="sls-tl-ro" style="margin-top:3px;"><small>${esc(t.aRoll || '')}</small></div>
                    </td>
                    <td><input type="text" class="sls-tl-input" data-sls-tl-field="animationSpec" value="${esc(t.animationSpec || '')}"></td>
                    <td>
                      <input type="text" class="sls-tl-input" data-sls-tl-field="motionSpec" value="${esc(t.motionSpec || t.cRoll || '')}">
                      <div class="sls-tl-ro" style="margin-top:3px;"><small>C:${esc(t.cRoll || '')}<br>D:${esc(t.dRoll || '')}<br>B:${esc(t.bRoll || '')}</small></div>
                    </td>
                    <td><input type="text" class="sls-tl-input" data-sls-tl-field="audioSFX" value="${esc(t.audioSFX || '')}"></td>
                    <td><div class="sls-tl-ro">${esc(t.audioVO || '')}<br><small>${esc(t.audioBGM || '')}</small></div></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${filteredTimeline.length > 8 ? `
            <div style="display:flex;justify-content:center;">
              <button type="button" class="sls-btn" data-sls-tl-expand="1">
                ${isExpanded ? `收起为前 8 秒预览（当前共 ${filteredTimeline.length} 秒）` : `展开查看全部 ${filteredTimeline.length} 秒逐秒明细 ▾`}
              </button>
            </div>
          ` : ''}
        </div>
      </section>
    `;
  }

  function bindStoryboardCanvasEvents(hostEl, project, callbacks = {}) {
    if (!hostEl || !project) return;
    ensureProjectLayerFields(project);
    const onChange = typeof callbacks.onChange === 'function' ? callbacks.onChange : null;
    const onToast = typeof callbacks.onToast === 'function' ? callbacks.onToast : null;
    const onMutate = typeof callbacks.onMutate === 'function' ? callbacks.onMutate : null;
    const reRender = typeof callbacks.onRerender === 'function'
      ? callbacks.onRerender
      : () => mountInto(hostEl, project, callbacks);
    const notify = (msg, rerender = false) => {
      if (msg && onToast) onToast(msg);
      if (onChange) onChange(project);
      if (onMutate) onMutate(project, msg);
      if (rerender) reRender();
    };

    hostEl.querySelector('[data-sls-grid-mode]')?.addEventListener('change', e => {
      const nextMode = e.target.value === '9grid' ? '9grid' : '15grid';
      if (U.buildStoryboardGridPlan) {
        project.storyboardGrid = U.buildStoryboardGridPlan(project, {
          gridMode: nextMode,
          segmentSec: nextMode === '9grid' ? 9 : 15,
          totalDurationSec: project.storyboardGrid?.totalDurationSec || project.sliceSpec?.totalDurationSec || 30,
          selectedGroupIndex: 0
        });
      }
      notify(`已切换为${nextMode === '9grid' ? '九宫格 (3×3)' : '十五宫格 (5×3)'}提示词画布`, true);
    });

    hostEl.querySelector('[data-sls-grid-dur]')?.addEventListener('change', e => {
      const dur = Math.max(15, Math.min(300, Number(e.target.value) || 30));
      if (U.buildStoryboardGridPlan) {
        project.storyboardGrid = U.buildStoryboardGridPlan(project, {
          gridMode: project.storyboardGrid?.gridMode || '15grid',
          totalDurationSec: dur,
          selectedGroupIndex: 0
        });
      }
      notify(`已按 ${dur}s 拆出 ${project.storyboardGrid?.groupCount || 1} 组宫格分镜`, true);
    });

    hostEl.querySelector('[data-sls-grid-group]')?.addEventListener('change', e => {
      if (project.storyboardGrid) {
        project.storyboardGrid.selectedGroupIndex = Math.max(0, Number(e.target.value) || 0);
      }
      if (onChange) onChange(project);
      reRender();
    });

    hostEl.querySelector('[data-sls-grid-fix]')?.addEventListener('click', () => {
      if (U.autoFixMultiTrackLogic) {
        const res = U.autoFixMultiTrackLogic(project);
        notify(`已完成 R-Roll/多轨音画校验修正：${res.validation?.summary || '通过'}`, true);
      }
    });

    hostEl.querySelector('[data-sls-copy-grid-prompt]')?.addEventListener('click', async () => {
      const sg = project.storyboardGrid;
      const idx = Math.max(0, Number(sg?.selectedGroupIndex || 0));
      const promptText = U.buildStoryboardGridPrompt ? U.buildStoryboardGridPrompt(project, idx) : '';
      if (promptText) {
        await navigator.clipboard?.writeText(promptText).catch(() => {});
        const msg = `已复制第 ${idx + 1}/${sg?.groupCount || 1} 组 ${sg?.cellsPerGrid || 15}宫格 Gemini 生图提示词`;
        if (onToast) onToast(msg);
        else if (onMutate) onMutate(project, msg);
      }
    });

    hostEl.querySelector('[data-sls-grid-img-url]')?.addEventListener('change', e => {
      if (!project.storyboardGrid) return;
      project.storyboardGrid.renderedImageUrl = String(e.target.value || '').trim();
      if (project.storyboardGrid.renderedImageUrl) {
        project.storyboardGrid.approved = true;
      }
      notify('已绑定多宫格提示词成图，画布已同步预览', true);
    });

    hostEl.querySelectorAll('[data-sls-cell-prompt]').forEach(ta => {
      ta.addEventListener('change', e => {
        const cellNo = Number(e.target.dataset.slsCellPrompt);
        const sg = project.storyboardGrid;
        const grp = sg?.groups?.[Math.max(0, Number(sg?.selectedGroupIndex || 0))];
        const cell = grp?.cells?.find(c => Number(c.cellNo) === cellNo);
        if (cell) {
          cell.visualPrompt = String(e.target.value || '').trim();
          notify('', false);
        }
      });
    });

    hostEl.querySelector('[data-sls-grid-export]')?.addEventListener('click', () => {
      const sg = project.storyboardGrid || (U.buildStoryboardGridPlan ? U.buildStoryboardGridPlan(project) : null);
      if (sg) {
        project.storyboardGrid = sg;
        project.storyboardGrid.approved = true;
        renderGridCanvasAndDownload(project, sg, sg.selectedGroupIndex || 0);
        notify(`已生成并导出第 ${(sg.selectedGroupIndex || 0) + 1}/${sg.groupCount || 1} 组 ${sg.cellsPerGrid || 15}宫格分镜提示词画布 PNG`, true);
      }
    });
  }

  function mountInto(hostEl, project, callbacks = {}) {
    if (!hostEl || !project) return;
    ensureProjectLayerFields(project);
    hostEl.innerHTML = renderStudioHtml(project, callbacks);

    const notify = (msg, rerender = true) => {
      if (typeof callbacks.onMutate === 'function') callbacks.onMutate(project, msg);
      if (rerender) mountInto(hostEl, project, callbacks);
    };

    hostEl.querySelector('[data-sls-motion-priority]')?.addEventListener('change', e => {
      project.layerPrioritySpec.motionPriority = e.target.value;
      project.motionDeconstruction.motionPriority = e.target.value;
      for (const r of project.scriptTable || []) {
        r.motionPriority = e.target.value;
        if (r.motionLayer) r.motionLayer.priority = e.target.value;
      }
      notify(`已将动效层优先级设为 ${e.target.value}`, true);
    });

    hostEl.querySelector('[data-sls-trans-sec]')?.addEventListener('change', e => {
      const val = Math.min(1, Math.max(0.08, Number(e.target.value) || 0.18));
      project.motionDeconstruction.targetTransitionSec = Math.round(val * 100) / 100;
      notify('', false);
    });

    hostEl.querySelector('[data-sls-carousel-priority]')?.addEventListener('change', e => {
      project.layerPrioritySpec.bgCarouselPriority = e.target.value;
      project.backgroundCore.carouselPriority = e.target.value;
      notify(`已将背景轮播优先级设为 ${e.target.value}`, true);
    });

    hostEl.querySelector('[data-sls-carousel-sec]')?.addEventListener('change', e => {
      const val = Math.min(8, Math.max(1.5, Number(e.target.value) || 3.5));
      project.layerPrioritySpec.carouselIntervalSec = val;
      project.backgroundCore.carouselIntervalSec = val;
      for (const r of project.scriptTable || []) {
        r.bgCarouselSec = val;
        if (r.backgroundLayer) r.backgroundLayer.carouselSec = val;
      }
      notify(`背景轮播间隔已调整为 ${val}s/张`, true);
    });

    hostEl.querySelector('[data-sls-motion-logic]')?.addEventListener('change', e => {
      project.motionDeconstruction.benchmarkVisualLogic = e.target.value;
      notify('', false);
    });

    hostEl.querySelector('[data-sls-sync-motion]')?.addEventListener('click', () => {
      if (U.buildMotionDeconstructionSpec) {
        const nextSpec = U.buildMotionDeconstructionSpec(project, project.scriptTable);
        project.motionDeconstruction = { ...project.motionDeconstruction, ...nextSpec };
      }
      for (const r of project.scriptTable || []) {
        r.motionPriority = project.layerPrioritySpec.motionPriority || 'P0';
        r.motionHierarchy = r.motionHierarchy || '顶层进度HUD → 主舞台UI弹簧 → 局部聚焦';
        r.motionRhythm = r.motionRhythm || '0.00s 弹簧入场 → 局部聚焦放大 → 0.16s 擦除转场';
        r.motionParams = r.motionParams || 'spring(ω=14.5, ζ=0.72) · 60fps';
        r.motionLayer = {
          priority: r.motionPriority,
          hierarchy: r.motionHierarchy,
          rhythm: r.motionRhythm,
          params: r.motionParams,
          desc: r.uiMotionDesc || r.motionDesc || ''
        };
      }
      notify('已同步 P0 动效拆解与逐镜层级参数', true);
    });

    const kwInput = hostEl.querySelector('[data-sls-kw-input]');
    if (kwInput) {
      kwInput.addEventListener('input', e => {
        getSearchState(project).query = e.target.value;
      });
    }
    hostEl.querySelector('[data-sls-web-toggle]')?.addEventListener('change', e => {
      getSearchState(project).includeWeb = Boolean(e.target.checked);
    });

    hostEl.querySelectorAll('[data-sls-pick-kw]').forEach(btn => {
      btn.addEventListener('click', () => {
        const st = getSearchState(project);
        const cur = st.query.trim();
        const kw = btn.dataset.slsPickKw || '';
        if (kw && !cur.includes(kw)) st.query = cur ? `${cur} ${kw}` : kw;
        mountInto(hostEl, project, callbacks);
      });
    });

    hostEl.querySelectorAll('[data-sls-slot-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeSlotByProject.set(project.id, Number(btn.dataset.slsSlotIdx) || 0);
        mountInto(hostEl, project, callbacks);
      });
    });

    hostEl.querySelector('[data-sls-search]')?.addEventListener('click', async () => {
      const q = kwInput ? kwInput.value : getSearchState(project).query;
      mountInto(hostEl, project, callbacks);
      const { candidates } = await searchMaterialImagesForProject(project, q, callbacks);
      notify(`按关键词检索到 ${candidates.length} 张素材背景图`, true);
    });

    hostEl.querySelector('[data-sls-autofill]')?.addEventListener('click', async () => {
      const q = kwInput ? kwInput.value : getSearchState(project).query;
      const { candidates, slotMatches } = await searchMaterialImagesForProject(project, q, callbacks);
      if (U.autoFillBackgroundCarousel) {
        const filled = U.autoFillBackgroundCarousel(project.scriptTable, candidates, {
          carouselIntervalSec: project.layerPrioritySpec?.carouselIntervalSec || 3.5,
          overwriteExisting: true,
          title: project.title,
          extraKeywords: project.backgroundCore?.extractedKeywords || []
        });
        project.scriptTable = filled.scriptTable;
        project.backgroundCore.slots = filled.slots;
        project.backgroundCore.candidateGallery = candidates.slice(0, 30);
        notify(`已按文案关键词轮播填充 ${filled.filledCount}/${project.scriptTable.length} 镜背景图（${filled.distinctImageCount} 张去重轮播）`, true);
      } else if (slotMatches.length) {
        project.backgroundCore.slots = slotMatches;
        notify(`已更新 ${slotMatches.length} 镜背景图匹配`, true);
      }
    });

    hostEl.querySelectorAll('[data-sls-assign]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cIdx = Number(btn.dataset.slsAssign);
        const st = getSearchState(project);
        const candidates = st.candidates.length ? st.candidates : (project.backgroundCore?.candidateGallery || []);
        const cand = candidates[cIdx];
        const rows = project.scriptTable || [];
        const slotIdx = Math.min(Math.max(0, activeSlotByProject.get(project.id) || 0), Math.max(0, rows.length - 1));
        const row = rows[slotIdx];
        if (!cand || !row) return;
        row.bgImageUrl = cand.imageUrl;
        row.refFrameUrl = cand.imageUrl;
        row.bgSource = cand.source || 'keyword_search';
        row.backgroundLayer = {
          ...(row.backgroundLayer || {}),
          desc: row.bgDesc || row.sceneDesc || '',
          keywords: row.bgKeywords || cand.keywordsMatched || [],
          imageUrl: cand.imageUrl,
          carouselSec: row.bgCarouselSec || project.layerPrioritySpec?.carouselIntervalSec || 3.5,
          carouselOrder: slotIdx + 1,
          source: cand.source || 'keyword_search',
          matchedTitle: cand.title || ''
        };
        if (U.buildBackgroundCoreSpec) {
          project.backgroundCore = {
            ...project.backgroundCore,
            ...U.buildBackgroundCoreSpec(project, project.scriptTable),
            candidateGallery: candidates.slice(0, 30)
          };
        }
        notify(`已将素材图填入 ${row.shotNo || 'S01'} 背景层`, true);
      });
    });

    bindStoryboardCanvasEvents(hostEl, project, callbacks);

    hostEl.querySelector('[data-sls-bpm]')?.addEventListener('change', e => {
      const bpm = Math.min(200, Math.max(55, Number(e.target.value) || 120));
      if (U.buildBeatSyncSpec) {
        project.beatSyncSpec = U.buildBeatSyncSpec(project, project.secondTimeline, { bpm, beats: [], downbeats: [], onsets: [], engine: 'bpm-grid-predictor' });
      }
      if (U.buildPerSecondTimeline) {
        project.secondTimeline = U.buildPerSecondTimeline(project, project.scriptTable, { beatSyncSpec: project.beatSyncSpec });
      }
      if (U.buildRollArchitectureSpec) {
        project.rollArchitecture = U.buildRollArchitectureSpec(project, project.scriptTable, project.secondTimeline);
      }
      notify(`已将节奏基准调整为 ${bpm} BPM 并同步逐秒卡点`, true);
    });

    hostEl.querySelector('[data-sls-beat-mode]')?.addEventListener('change', e => {
      const mode = e.target.value;
      if (U.buildBeatSyncSpec) {
        project.beatSyncSpec = U.buildBeatSyncSpec(project, project.secondTimeline, { mode });
      }
      if (U.buildPerSecondTimeline) {
        project.secondTimeline = U.buildPerSecondTimeline(project, project.scriptTable, { beatSyncSpec: project.beatSyncSpec });
      }
      notify('已更新鼓点卡点对齐模式', true);
    });

    hostEl.querySelector('[data-sls-align-beats]')?.addEventListener('click', () => {
      if (U.buildBeatSyncSpec) {
        project.beatSyncSpec = U.buildBeatSyncSpec(project, project.secondTimeline, {
          bpm: project.beatSyncSpec?.bpm || 120,
          mode: project.beatSyncSpec?.mode || 'downbeat_cut'
        });
      }
      if (U.buildPerSecondTimeline) {
        project.secondTimeline = U.buildPerSecondTimeline(project, project.scriptTable, { beatSyncSpec: project.beatSyncSpec });
      }
      if (U.buildRollArchitectureSpec) {
        project.rollArchitecture = U.buildRollArchitectureSpec(project, project.scriptTable, project.secondTimeline);
      }
      notify(`已完成 ${project.beatSyncSpec?.bpm || 120} BPM 强拍磁吸对齐（${(project.beatSyncSpec?.downbeats || []).length} 个强拍）`, true);
    });

    hostEl.querySelector('[data-sls-copy-beat-cli]')?.addEventListener('click', async () => {
      const cmd = project.beatSyncSpec?.cliCommand || '~/.gemini/venvs/beat-sync/bin/python ~/.gemini/config/skills/video-1to1-iteration-engine/scripts/beat_rhythm_align.py --audio "<bgm.mp3>" --duration 30';
      await navigator.clipboard?.writeText(cmd).catch(() => {});
      notify('已复制本地 librosa 鼓点分析 CLI 命令', false);
    });

    hostEl.querySelector('[data-sls-import-beats]')?.addEventListener('click', () => {
      const raw = globalThis.prompt?.('请粘贴 beat_rhythm_align.py 输出的 JSON（含 bpm / downbeats / beats / onsets / sceneCuts）：', '');
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (U.buildBeatSyncSpec) {
          project.beatSyncSpec = U.buildBeatSyncSpec(project, project.secondTimeline, {
            engine: parsed.engine || 'librosa',
            bpm: parsed.bpm || project.beatSyncSpec?.bpm || 120,
            beats: parsed.beats || [],
            downbeats: parsed.downbeats || [],
            onsets: parsed.onsets || [],
            sceneCuts: parsed.sceneCuts || [],
            durationSec: parsed.durationSec || project?.sliceSpec?.totalDurationSec || 30
          });
        }
        if (U.buildPerSecondTimeline) {
          project.secondTimeline = U.buildPerSecondTimeline(project, project.scriptTable, { beatSyncSpec: project.beatSyncSpec });
        }
        if (U.buildRollArchitectureSpec) {
          project.rollArchitecture = U.buildRollArchitectureSpec(project, project.scriptTable, project.secondTimeline);
        }
        notify(`已导入 ${parsed.engine || 'librosa'} 实测鼓点（${project.beatSyncSpec?.bpm} BPM）并对齐逐秒脚本`, true);
      } catch {
        notify('JSON 格式无效，请粘贴 beat_rhythm_align.py 完整输出', false);
      }
    });

    hostEl.querySelector('[data-sls-rebuild-timeline]')?.addEventListener('click', () => {
      if (U.buildBeatSyncSpec) {
        project.beatSyncSpec = U.buildBeatSyncSpec(project, null, { durationSec: project?.sliceSpec?.totalDurationSec || 30 });
      }
      if (U.buildPerSecondTimeline) {
        project.secondTimeline = U.buildPerSecondTimeline(project, project.scriptTable, { beatSyncSpec: project.beatSyncSpec });
      }
      if (U.buildRollArchitectureSpec) {
        project.rollArchitecture = U.buildRollArchitectureSpec(project, project.scriptTable, project.secondTimeline);
      }
      notify(`已重算 ${project.secondTimeline.length} 秒逐秒多轨脚本与鼓点对齐`, true);
    });

    hostEl.querySelector('[data-sls-export-timeline-csv]')?.addEventListener('click', () => {
      if (typeof callbacks.onExportTimelineCsv === 'function') {
        callbacks.onExportTimelineCsv(project);
      } else if (U.exportPerSecondTimelineCsv) {
        const csv = U.exportPerSecondTimelineCsv(project);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${String(project.title || project.id || 'timeline').replace(/[^\w\u4e00-\u9fa5-]+/g, '-').slice(0, 40)}-逐秒多轨脚本.csv`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        notify('已导出逐秒多轨 CSV', false);
      }
    });

    hostEl.querySelectorAll('[data-sls-tl-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        timelineFilterByProject.set(project.id, btn.dataset.slsTlFilter || 'ALL');
        mountInto(hostEl, project, callbacks);
      });
    });

    hostEl.querySelector('[data-sls-tl-expand]')?.addEventListener('click', () => {
      timelineExpandedByProject.set(project.id, !(timelineExpandedByProject.get(project.id) === true));
      mountInto(hostEl, project, callbacks);
    });

    hostEl.querySelectorAll('[data-sls-tl-field]').forEach(inp => {
      inp.addEventListener('change', e => {
        const tr = e.target.closest('[data-sls-sec]');
        const sec = Number(tr?.dataset.slsSec);
        const field = e.target.dataset.slsTlField;
        const item = (project.secondTimeline || []).find(x => Number(x.sec) === sec);
        if (item && field) {
          item[field] = String(e.target.value || '').trim();
          notify('', false);
        }
      });
    });
  }

  function renderCompactSummary(project = {}) {
    ensureProjectLayerFields(project);
    const lp = project.layerPrioritySpec;
    const md = project.motionDeconstruction;
    const bc = project.backgroundCore;
    const bs = project.beatSyncSpec || {};
    const tl = Array.isArray(project.secondTimeline) ? project.secondTimeline : [];
    const rows = Array.isArray(project.scriptTable) ? project.scriptTable : [];
    const filled = rows.filter(r => r.bgImageUrl || r.backgroundLayer?.imageUrl || r.refFrameUrl).length;
    const kws = (bc.extractedKeywords || []).slice(0, 6);
    return `
      <div class="sls-compact-summary">
        <div class="sls-compact-row">
          <span class="sls-badge-sep">背景/动效双层分离</span>
          <span class="sls-badge-sep">剪映 A-F+R Roll 10轨</span>
          <span class="sls-badge-p0">动效 ${esc(lp.motionPriority || 'P0')} 优先</span>
          <span class="sls-badge-p0">背景轮播 ${esc(lp.bgCarouselPriority || 'P0')} (${Number(lp.carouselIntervalSec || 3.5)}s/图)</span>
          <span class="sls-badge-p0">🥁 ${esc(String(bs.bpm || 120))} BPM · 逐秒 ${tl.length}s</span>
          <span>背景图已填充：<strong>${filled}/${rows.length} 镜</strong></span>
        </div>
        <div><strong>📐 对标画面理解与动效拆解：</strong>${esc((md.benchmarkVisualLogic || '').slice(0, 120))}</div>
        <div><strong>🧩 背景图核心工程关键词：</strong>${kws.length ? kws.map(k => `<code>${esc(k)}</code>`).join(' · ') : '待提取'}</div>
      </div>
    `;
  }

  globalThis.ScriptLayersStudio = {
    ensureProjectLayerFields,
    searchMaterialImagesForProject,
    renderStoryboardCanvasHtml,
    bindStoryboardCanvasEvents,
    renderStudioHtml,
    mountInto,
    renderCompactSummary
  };
})();
