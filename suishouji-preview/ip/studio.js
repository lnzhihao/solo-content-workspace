(() => {
  const U = globalThis.StudioUtils;
  const root = document.getElementById('studio');
  if (!U || !root) return;

  let activeProjectId = 'TP-001';
  let activeSceneIdx = 0;
  let activeSentenceIdx = 0;
  let centerTab = 'preview'; // 'preview' | 'assets'
  let showSafeGuides = false;
  let showGlobalReq = false;
  let playRealVideo = false;
  let saveLabel = '已自动保存';
  let saveTimer = null;

  function ensureSeededProjects() {
    const hasProjects = state.resources.some(r => r.type === U.PROJECT_RESOURCE_TYPE && r.project);
    if (hasProjects || state.resources.some(r => r.id === U.PROJECTS_SEEDED_ID)) return;
    for (const def of U.DEFAULT_STUDIO_PROJECTS) {
      const p = U.normalizeProject(def);
      state.resources.push({
        id: p.id,
        type: U.PROJECT_RESOURCE_TYPE,
        name: p.title,
        updatedAt: p.updatedAt,
        project: p
      });
    }
    state.resources.push({
      id: U.PROJECTS_SEEDED_ID,
      type: '工作台配置标记',
      name: '已初始化分步合成项目',
      updatedAt: new Date().toISOString()
    });
  }

  function getProjects() {
    ensureSeededProjects();
    return state.resources
      .filter(r => r.type === U.PROJECT_RESOURCE_TYPE && r.project)
      .map(r => U.normalizeProject(r.project));
  }

  function saveProject(project, immediate = true) {
    const norm = U.normalizeProject(project);
    norm.updatedAt = new Date().toISOString();
    const rec = state.resources.find(r => r.type === U.PROJECT_RESOURCE_TYPE && r.id === norm.id);
    if (rec) {
      rec.name = norm.title.slice(0, 120);
      rec.updatedAt = norm.updatedAt;
      rec.project = norm;
    } else {
      state.resources.unshift({
        id: norm.id,
        type: U.PROJECT_RESOURCE_TYPE,
        name: norm.title.slice(0, 120),
        updatedAt: norm.updatedAt,
        project: norm
      });
    }
    saveLabel = '已自动保存 · ' + new Date().toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const badge = root.querySelector('.vos-autosave');
    if (badge) badge.textContent = saveLabel;
    if (immediate) {
      save();
    } else {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => save(), 250);
    }
    return norm;
  }

  function ensureDialog() {
    let dialog = document.getElementById('studio-new-dialog');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'studio-new-dialog';
    dialog.innerHTML = `
      <form id="studio-new-form" method="dialog">
        <div class="dialog-head">
          <h2>新建分步合成视频项目</h2>
          <button type="button" class="close" id="studio-new-close" aria-label="关闭">×</button>
        </div>
        <label>项目标题<input name="title" maxlength="120" required placeholder="例如：30秒用 Hi Creator 筛选欧美宝妈博主"></label>
        <label>所属栏目 / 配比
          <select name="ratioBucket">
            <option value="50% 干货">50% 垂直干货流（早场 12:00）</option>
            <option value="30% 热点">30% 爆款话题 / 榜单流（晚场 19:00）</option>
            <option value="20% IP">20% 创始人 / IP 故事流（晚场 19:00）</option>
          </select>
        </label>
        <label>画幅比例
          <select name="aspect">
            <option value="9:16">9:16 竖屏（抖音 / 小红书 / 视频号）</option>
            <option value="16:9">16:9 横屏（深度拆解 / B站 / 教程）</option>
          </select>
        </label>
        <label>动效流派
          <select name="motionSchool">
            ${U.MOTION_SCHOOLS.map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('')}
          </select>
        </label>
        <div class="actions">
          <button type="button" class="secondary" id="studio-new-cancel">取消</button>
          <button type="submit" class="primary">创建并进入工作台</button>
        </div>
      </form>
    `;
    document.body.append(dialog);
    dialog.querySelector('#studio-new-close').onclick = () => dialog.close();
    dialog.querySelector('#studio-new-cancel').onclick = () => dialog.close();
    dialog.querySelector('#studio-new-form').onsubmit = event => {
      event.preventDefault();
      const fd = new FormData(event.currentTarget);
      const title = String(fd.get('title') || '').trim();
      if (!title) return;
      const projects = getProjects();
      const nextCode = 'TP-' + String(projects.length + 1).padStart(3, '0');
      const created = createProjectRecord({
        id: nextCode + '-' + Math.random().toString(36).slice(2, 6),
        code: nextCode,
        title,
        ratioBucket: String(fd.get('ratioBucket') || '50% 干货'),
        aspect: String(fd.get('aspect') || '9:16'),
        motionSchool: String(fd.get('motionSchool') || 'nana-light')
      });
      activeProjectId = created.id;
      activeSceneIdx = 0;
      activeSentenceIdx = 0;
      dialog.close();
      event.currentTarget.reset();
      render();
      toast('已新建视频项目 ' + created.code);
    };
    return dialog;
  }

  function createProjectRecord({ id, code, title, ratioBucket = '50% 干货', aspect = '9:16', motionSchool = 'nana-light', hook = '' }) {
    const isDark = motionSchool === 'xiaolin-dark';
    const project = U.normalizeProject({
      id: id || 'TP-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
      code: code || 'TP-NEW',
      title,
      ratioBucket,
      slotLabel: ratioBucket.startsWith('50%') ? '早场 12:00' : '晚场 19:00',
      aspect,
      status: '待分镜',
      durationLabel: '0:45',
      motionSchool,
      visualStyle: isDark ? 'dark-dot-matrix' : motionSchool === 'remotion-ranking' ? 'remotion-chart-stage' : 'light-grid-card',
      portraitMode: isDark ? 'pip-top-right-circle' : 'pip-bottom-right',
      paletteId: isDark ? 'gold-night' : 'tech-blue',
      elements: ['l2-motion-cards', 'l2-ui-capture', 'l1-flow-broll', 'l3-avatar-pip'],
      scenes: [
        {
          id: 's1',
          label: '第1幕',
          title: '黄金钩子',
          duration: '3.0s',
          visualNote: '前3秒痛点反问 / 强数据炸点',
          sentences: [
            { id: 's1-1', time: '0.0s', text: hook ? hook.slice(0, 14) : title.slice(0, 14), highlight: title.slice(0, 5), layer: 'L1 Flow' },
            { id: 's1-2', time: '1.6s', text: '三步拆解真实实操方法', highlight: '三步拆解', layer: 'L3 数字人' }
          ]
        },
        {
          id: 's2',
          label: '第2幕',
          title: '痛点放大',
          duration: '8.0s',
          visualNote: '传统低效做法与真实数据对比卡',
          sentences: [
            { id: 's2-1', time: '3.0s', text: '传统盲目试错最费时间', highlight: '盲目试错', layer: 'L2 代码0积分' }
          ]
        },
        {
          id: 's3',
          label: '第3幕',
          title: '工具实操',
          duration: '15.0s',
          visualNote: 'Ego Lite 局部高倍放大产品筛选过程',
          sentences: [
            { id: 's3-1', time: '11.0s', text: '打开 Hi Creator 看受众画像', highlight: 'Hi Creator', layer: 'L2 代码0积分' }
          ]
        },
        {
          id: 's4',
          label: '第4幕',
          title: '金句CTA',
          duration: '6.0s',
          visualNote: '一页总结卡 + 评论区互动承接',
          sentences: [
            { id: 's4-1', time: '26.0s', text: '评论区领同款核对清单', highlight: '核对清单', layer: 'L3 数字人' }
          ]
        }
      ]
    });
    return saveProject(project, true);
  }

  function formatSubtitleHtml(text, highlight) {
    const safeText = esc(text || '输入口播短句…');
    const hl = String(highlight || '').trim();
    if (!hl) return safeText;
    const escapedHl = esc(hl);
    if (!safeText.includes(escapedHl)) return `${safeText} <mark>${escapedHl}</mark>`;
    return safeText.replace(escapedHl, `<mark>${escapedHl}</mark>`);
  }

  function currentSelection(projects) {
    let project = projects.find(p => p.id === activeProjectId) || projects[0];
    if (!project) return null;
    activeProjectId = project.id;
    if (activeSceneIdx >= project.scenes.length) activeSceneIdx = 0;
    const scene = project.scenes[activeSceneIdx] || project.scenes[0];
    if (activeSentenceIdx >= scene.sentences.length) activeSentenceIdx = 0;
    const sentence = scene.sentences[activeSentenceIdx] || scene.sentences[0];
    return { project, scene, sentence };
  }

  function renderStageCardHtml(project, scene, sentence) {
    const styleObj = U.VISUAL_STYLES.find(s => s.id === project.visualStyle) || U.VISUAL_STYLES[0];
    const palette = U.COLOR_PALETTES.find(c => c.id === project.paletteId) || U.COLOR_PALETTES[0];
    const accent = palette.colors[0];
    const pipLabel = project.portraitMode === 'pip-top-right-circle'
      ? 'xisha\n285px金边圆'
      : project.portraitMode === 'host-cutaway'
        ? '真人主讲穿插'
        : 'xisha\n白底小窗';

    if (playRealVideo) {
      return `
        <video class="vos-video-el" controls preload="metadata" src="${esc(project.videoAssetUrl || '/ip/pilot.mp4')}">
          当前浏览器不支持视频预览。
        </video>
        <div class="vos-player-bar">
          <span>本地真实样本流：${esc(project.videoAssetUrl || '/ip/pilot.mp4')}</span>
          <button type="button" class="vos-btn-ghost" data-studio-toggle-video="0">返回分幕动态预览</button>
        </div>
      `;
    }

    return `
      <div class="vos-preview-frame ${project.aspect === '16:9' ? 'aspect-16-9' : 'aspect-9-16'} ${styleObj.dark ? 'is-dot-bg' : 'is-grid-bg'}"
           style="background-color:${esc(styleObj.bg)};color:${esc(styleObj.textColor)};">
        <div class="vos-chapter-bar" aria-label="分幕进度">
          ${project.scenes.map((sc, idx) => `<span class="vos-chapter-seg ${idx < activeSceneIdx ? 'is-done' : idx === activeSceneIdx ? 'is-active' : ''}" title="${esc(sc.label + ' ' + sc.title)}"></span>`).join('')}
        </div>
        <div class="vos-stage-card" style="background:${esc(styleObj.cardBg)};color:${esc(styleObj.textColor)};border-top:3px solid ${esc(accent)};">
          <div class="vos-stage-card-kicker" style="background:${esc(accent)}1a;color:${esc(accent)};">
            <span>${esc(scene.label)} · ${esc(scene.title)}</span>
            <span>·</span>
            <span>${esc(sentence.layer)}</span>
          </div>
          <h3>${esc(sentence.highlight || scene.title)}</h3>
          <p>${esc(scene.visualNote || '动态数据卡 + 高倍录屏展示')}</p>
        </div>
        ${project.elements.includes('l3-avatar-pip') ? `<div class="vos-pip-box pos-${esc(project.portraitMode)}">${esc(pipLabel).replace('\n', '<br>')}</div>` : ''}
        <div class="vos-subtitle-bar" id="vos-live-subtitle">
          ${formatSubtitleHtml(sentence.text, sentence.highlight)}
        </div>
        ${showSafeGuides ? '<div class="vos-safe-guides" aria-hidden="true"></div>' : ''}
      </div>
      <div class="vos-player-bar">
        <span>时间点 ${esc(sentence.time)} / 总时长 ${esc(project.durationLabel)} · 动效：${esc(styleObj.name)}</span>
        <button type="button" class="vos-btn-ghost" data-studio-toggle-video="1">▶ 播放本地实拍样片</button>
      </div>
    `;
  }

  function renderAssetsHtml(project) {
    const totalSentences = project.scenes.reduce((n, s) => n + s.sentences.length, 0);
    return `
      <div class="vos-assets-pane">
        <div class="vos-asset-group">
          <h3>L3 数字人底片与音色样本（白底实拍）</h3>
          <div class="vos-asset-item"><span>media_1.mp4 · 开场试拍 (23.3s · 960×540)</span><span class="vos-layer-chip" data-layer="L3">L3 音色样本</span></div>
          <div class="vos-asset-item"><span>media_2.mp4 · 白底小窗抠图校准 (52.9s)</span><span class="vos-layer-chip" data-layer="L3">L3 小窗底片</span></div>
          <div class="vos-asset-item"><span>media_3.mp4 · 完整口播成段 (85.5s)</span><span class="vos-layer-chip" data-layer="L3">L3 口播母带</span></div>
        </div>
        <div class="vos-asset-group">
          <h3>L2 代码动效与 Ego Lite 录屏（¥0 视频生成积分）</h3>
          <div class="vos-asset-item"><span>script.md · ${project.scenes.length} 幕 / ${totalSentences} 句短句口播</span><span class="vos-layer-chip" data-layer="L2">8-14字校验</span></div>
          <div class="vos-asset-item"><span>packaging_spec.json · 色板 ${esc(project.paletteId)} / ${esc(project.aspect)}</span><span class="vos-layer-chip" data-layer="L2">主色≤3色</span></div>
          <div class="vos-asset-item"><span>recordings/hicreator-filter.mp4 · 局部高倍放大操作</span><span class="vos-layer-chip" data-layer="L2">L2 Ego Lite</span></div>
        </div>
        <div class="vos-asset-group">
          <h3>L1 视觉钩子 & 成片质检记录</h3>
          <div class="vos-asset-item"><span>本地成片样本 · ${esc(project.videoAssetUrl || '/ip/pilot.mp4')}</span><a class="vos-link-btn" href="/ip/pilot.srt" target="_blank" rel="noopener">下载 SRT ↗</a></div>
          ${(project.buildLogs || []).map(log => `<div class="vos-asset-item"><span>v${esc(log.version)} · ${esc(log.status)} · ${esc(log.note)}</span><small>${esc(new Date(log.at).toLocaleString('zh-CN', { hour12: false }))}</small></div>`).join('')}
        </div>
      </div>
    `;
  }

  function render() {
    if (root.hidden) {
      document.body.classList.remove('studio-mode');
      return;
    }
    document.body.classList.add('studio-mode');
    const projects = getProjects();
    const sel = currentSelection(projects);
    if (!sel) {
      root.innerHTML = '<div class="panel"><p class="empty">暂无视频项目，点击新建开始分步合成。</p></div>';
      return;
    }
    const { project, scene, sentence } = sel;
    const styleObj = U.VISUAL_STYLES.find(s => s.id === project.visualStyle) || U.VISUAL_STYLES[0];
    const mix = U.computeLayerMix(project);
    const totalAssets = 6 + (project.buildLogs?.length || 0);

    root.innerHTML = `
      <div class="vos-shell">
        <div class="vos-topbar">
          <div class="vos-topbar-left">
            <span class="vos-app-badge"><span class="vos-app-dot">▶</span>VideoOS 内容中枢</span>
            <span class="vos-workspace-pill">AI 自媒体工作台 · 日更2条</span>
            <button type="button" class="vos-plus-mini" id="vos-quick-new" title="新建项目">+</button>
          </div>
          <div class="vos-topbar-right">
            <span class="vos-account-pill">${esc(project.account)}</span>
            <span class="vos-status-pill"><i></i>系统就绪</span>
          </div>
        </div>

        <div class="vos-columns">
          <!-- 左栏：视频项目列表 -->
          <section class="vos-col-projects" aria-label="视频项目列表">
            <div class="vos-col-head">
              <h2>视频项目 (${projects.length})</h2>
              <button type="button" class="vos-btn-blue" id="vos-new-project">+ 新建</button>
            </div>
            <div class="vos-project-list">
              ${projects.map(p => `
                <button type="button" class="vos-project-card ${p.id === project.id ? 'is-active' : ''}" data-studio-project="${esc(p.id)}">
                  <div class="vos-project-title">${esc(p.code ? p.code + ' · ' + p.title : p.title)}</div>
                  <div class="vos-project-meta">
                    <span class="vos-tag-account">● ${esc(p.ratioBucket)}</span>
                    <span class="vos-tag-aspect">${esc(p.aspect)}</span>
                    <span>${esc(p.scenes.length)}幕</span>
                  </div>
                  <span class="vos-badge-status" data-status="${esc(p.status)}">${esc(p.status)} ${p.status === '已出片' || p.status === '质检通过' ? esc(p.durationLabel) : ''}</span>
                </button>
              `).join('')}
            </div>
          </section>

          <!-- 中栏：视频预览 + 分幕逐句步进合成 -->
          <section class="vos-col-center" aria-label="视频画面与分幕编辑器">
            <div class="vos-center-bar">
              <div class="vos-center-bar-left">
                <div class="vos-mode-tabs" role="tablist">
                  <button type="button" role="tab" aria-selected="${centerTab === 'preview'}" class="${centerTab === 'preview' ? 'is-active' : ''}" data-studio-center="preview">▶ 视频画面</button>
                  <button type="button" role="tab" aria-selected="${centerTab === 'assets'}" class="${centerTab === 'assets' ? 'is-active' : ''}" data-studio-center="assets">🗂 素材库 (${totalAssets})</button>
                </div>
                <span class="vos-badge-status" data-status="${esc(project.status)}">● ${esc(project.status)} · v${esc(project.version)}</span>
              </div>
              <div class="vos-center-bar-right">
                <span class="vos-autosave">${esc(saveLabel)}</span>
                <button type="button" class="vos-btn-ghost" id="vos-open-pilot">打开样片位置</button>
                <button type="button" class="vos-btn-ghost" id="vos-ai-rearrange">✨ 重新 AI 编排</button>
                <button type="button" class="vos-btn-orange" id="vos-update-build">↻ 更新成片</button>
              </div>
            </div>

            <div class="vos-context-strip">
              <div class="vos-context-left">
                <span class="vos-pill-blue">选题口播</span>
                <span class="vos-context-title">《${esc(project.title)}》</span>
                <button type="button" class="vos-link-btn" id="vos-apply-preset">套用对标画风</button>
              </div>
              <div class="vos-context-left">
                <button type="button" class="vos-link-btn" id="vos-go-script">查看/修改文稿 ↗</button>
                <button type="button" class="vos-link-btn" id="vos-go-publish">去写发布文案 →</button>
              </div>
            </div>

            ${centerTab === 'preview' ? `
              <div class="vos-stage-wrap">
                <div class="vos-stage-tools">
                  <small style="color:#64748b;">当前焦点：${esc(scene.label)} · ${esc(scene.title)}（点击下方任意口播句可实时预览黄底字幕）</small>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="vos-btn-ghost ${showSafeGuides ? 'is-on' : ''}" id="vos-toggle-guides">安全区参考线</button>
                    <button type="button" class="vos-btn-ghost ${showGlobalReq ? 'is-on' : ''}" id="vos-toggle-global">全局要求 (已填)</button>
                  </div>
                </div>
                ${showGlobalReq ? `<div class="vos-global-req"><strong>编导全局硬规范：</strong>${esc(project.globalNotes)}</div>` : ''}
                <div class="vos-stage-canvas">
                  ${renderStageCardHtml(project, scene, sentence)}
                </div>
              </div>
            ` : renderAssetsHtml(project)}

            <div class="vos-scenes-wrap">
              <div class="vos-scene-tabs" role="tablist" aria-label="分幕切换">
                ${project.scenes.map((sc, idx) => `
                  <button type="button" class="vos-scene-tab ${idx === activeSceneIdx ? 'is-active' : ''}" data-studio-scene="${idx}">
                    <div class="vos-scene-tab-top"><span>${esc(sc.label)}</span><span>${esc(sc.duration)}</span></div>
                    <strong>${esc(sc.title)}</strong>
                  </button>
                `).join('')}
              </div>

              <div class="vos-sentence-panel">
                <div class="vos-sentence-head">
                  <div>
                    <strong>${esc(scene.label)} · ${esc(scene.title)}</strong>
                    <span>（修改口播短句或高亮词后自动保存，点右上角「更新成片」推进合成）</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <button type="button" class="vos-btn-ghost" id="vos-add-sentence">+ 新增短句</button>
                    <span>本幕时长 ${esc(scene.duration)}</span>
                  </div>
                </div>
                <div class="vos-sentence-list">
                  ${scene.sentences.map((s, sIdx) => `
                    <div class="vos-sentence-row ${sIdx === activeSentenceIdx ? 'is-active' : ''}" data-sentence-idx="${sIdx}">
                      <input type="text" data-field="time" value="${esc(s.time)}" aria-label="时间点">
                      <input type="text" data-field="text" value="${esc(s.text)}" aria-label="口播短句" placeholder="8-14字口播短句">
                      <input type="text" data-field="highlight" value="${esc(s.highlight)}" aria-label="重点高亮词" placeholder="重点高亮词">
                      <select data-field="layer" aria-label="算力层级">
                        ${U.LAYER_TAGS.map(tag => `<option value="${esc(tag)}" ${s.layer === tag ? 'selected' : ''}>${esc(tag)}</option>`).join('')}
                      </select>
                      <button type="button" class="vos-sentence-del" data-del-sentence="${sIdx}" title="删除本句" aria-label="删除本句">×</button>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          </section>

          <!-- 右栏：视频设置与 L1/L2/L3 算力混排 -->
          <section class="vos-col-settings" aria-label="视频设置与算力混排">
            <div class="vos-col-head">
              <h2>🎛 视频设置</h2>
              <button type="button" class="vos-btn-ghost" id="vos-preset-cycle">预设</button>
            </div>
            <div class="vos-settings-body">
              <div class="vos-setting-group">
                <div class="vos-setting-group-head"><span>1. 画幅与人声</span></div>
                <div class="vos-setting-row">
                  <span>视频比例</span>
                  <div class="vos-seg-group">
                    <button type="button" class="${project.aspect === '9:16' ? 'is-active' : ''}" data-studio-aspect="9:16">9:16 竖屏</button>
                    <button type="button" class="${project.aspect === '16:9' ? 'is-active' : ''}" data-studio-aspect="16:9">16:9 横屏</button>
                  </div>
                </div>
                <div class="vos-setting-row">
                  <span>人像出镜</span>
                  <select id="vos-set-portrait">
                    ${U.PORTRAIT_MODES.map(m => `<option value="${esc(m.id)}" ${project.portraitMode === m.id ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
                  </select>
                </div>
                <div class="vos-setting-row">
                  <span>真人露脸</span>
                  <select id="vos-set-faceratio">
                    ${U.FACE_RATIOS.map(m => `<option value="${esc(m.id)}" ${project.faceRatio === m.id ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
                  </select>
                </div>
                <div class="vos-setting-row">
                  <span>动效流派</span>
                  <select id="vos-set-motion">
                    ${U.MOTION_SCHOOLS.map(m => `<option value="${esc(m.id)}" ${project.motionSchool === m.id ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
                  </select>
                </div>
              </div>

              <div class="vos-setting-group">
                <div class="vos-setting-group-head"><span>2. 视觉画风（主色 ≤3 色）</span></div>
                <div class="vos-style-card">
                  <div class="vos-style-thumb" style="background:${esc(styleObj.bg)};color:${esc(styleObj.textColor)};">${styleObj.dark ? 'DARK' : 'GRID'}</div>
                  <div class="vos-style-info">
                    <strong>${esc(styleObj.name)}</strong>
                    <small>${esc(styleObj.desc)}</small>
                  </div>
                  <button type="button" class="vos-btn-ghost" id="vos-cycle-style">换画风</button>
                </div>
                <div class="vos-swatches" role="group" aria-label="快捷色板">
                  ${U.COLOR_PALETTES.map(pal => `
                    <button type="button" class="vos-swatch ${project.paletteId === pal.id ? 'is-active' : ''}" data-studio-palette="${esc(pal.id)}" title="${esc(pal.name)}">
                      <span style="background:linear-gradient(135deg, ${esc(pal.colors[0])} 50%, ${esc(pal.colors[1])} 50%);"></span>
                    </button>
                  `).join('')}
                </div>
              </div>

              <div class="vos-setting-group">
                <div class="vos-setting-group-head">
                  <span>3. 画面元素（可多选混排）</span>
                  <span style="display:flex;gap:6px;">
                    <button type="button" class="vos-link-btn" id="vos-elem-smart">智能选择</button>
                    <button type="button" class="vos-link-btn" id="vos-elem-raw">仅原片</button>
                  </span>
                </div>
                <div class="vos-elements-list">
                  ${U.ELEMENT_OPTIONS.map(opt => {
                    const checked = project.elements.includes(opt.id);
                    return `
                      <label class="vos-element-card ${checked ? 'is-checked' : ''}">
                        <input type="checkbox" data-studio-element="${esc(opt.id)}" ${checked ? 'checked' : ''}>
                        <div>
                          <div class="vos-element-title">
                            <span>${esc(opt.label)}</span>
                            <span class="vos-layer-chip" data-layer="${esc(opt.layer)}">${esc(opt.layerTag)}</span>
                          </div>
                          <small>${esc(opt.desc)}</small>
                        </div>
                      </label>
                    `;
                  }).join('')}
                </div>
                <div class="vos-mix-summary">
                  <div style="display:flex;justify-content:space-between;font-weight:700;">
                    <span>L1/L2/L3 算力分流实时配比</span>
                    <span style="color:#15803d;">L2 0积分 ${mix.l2Pct}%</span>
                  </div>
                  <div class="vos-mix-bar" title="L1 ${mix.l1Pct}% / L2 ${mix.l2Pct}% / L3 ${mix.l3Pct}%">
                    <span style="width:${mix.l1Pct}%;background:#f97316;"></span>
                    <span style="width:${mix.l2Pct}%;background:#22c55e;"></span>
                    <span style="width:${mix.l3Pct}%;background:#8b5cf6;"></span>
                  </div>
                  <div style="display:flex;justify-content:space-between;color:#64748b;">
                    <span>L1 Flow ${mix.L1}句</span>
                    <span>L2 代码 ${mix.L2}句</span>
                    <span>L3 数字人 ${mix.L3}句</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    `;
  }

  // Event delegation for clicks
  root.addEventListener('click', event => {
    const projects = getProjects();
    const sel = currentSelection(projects);

    const projectBtn = event.target.closest('[data-studio-project]');
    if (projectBtn) {
      activeProjectId = projectBtn.dataset.studioProject;
      activeSceneIdx = 0;
      activeSentenceIdx = 0;
      playRealVideo = false;
      render();
      return;
    }

    if (event.target.closest('#vos-new-project, #vos-quick-new')) {
      ensureDialog().showModal();
      return;
    }

    const centerBtn = event.target.closest('[data-studio-center]');
    if (centerBtn) {
      centerTab = centerBtn.dataset.studioCenter;
      render();
      return;
    }

    const sceneBtn = event.target.closest('[data-studio-scene]');
    if (sceneBtn) {
      activeSceneIdx = Number(sceneBtn.dataset.studioScene) || 0;
      activeSentenceIdx = 0;
      render();
      return;
    }

    if (!sel) return;
    const { project, scene } = sel;

    if (event.target.closest('#vos-toggle-guides')) {
      showSafeGuides = !showSafeGuides;
      render();
      return;
    }
    if (event.target.closest('#vos-toggle-global')) {
      showGlobalReq = !showGlobalReq;
      render();
      return;
    }
    const vidBtn = event.target.closest('[data-studio-toggle-video]');
    if (vidBtn) {
      playRealVideo = vidBtn.dataset.studioToggleVideo === '1';
      render();
      return;
    }
    if (event.target.closest('#vos-open-pilot')) {
      centerTab = 'assets';
      render();
      toast('已定位到底片与本地实拍样本库');
      return;
    }
    if (event.target.closest('#vos-add-sentence')) {
      const last = scene.sentences[scene.sentences.length - 1];
      const nextTime = last ? `${(parseFloat(last.time) + 3 || 3).toFixed(1)}s` : '0.0s';
      scene.sentences.push(U.normalizeSentence({ time: nextTime, text: '新增一句口播短句', highlight: '关键词', layer: 'L2 代码0积分' }, scene.sentences.length));
      activeSentenceIdx = scene.sentences.length - 1;
      saveProject(project, true);
      render();
      return;
    }
    const delBtn = event.target.closest('[data-del-sentence]');
    if (delBtn) {
      const idx = Number(delBtn.dataset.delSentence);
      if (scene.sentences.length <= 1) {
        toast('每幕至少保留 1 条口播短句');
        return;
      }
      scene.sentences.splice(idx, 1);
      if (activeSentenceIdx >= scene.sentences.length) activeSentenceIdx = scene.sentences.length - 1;
      saveProject(project, true);
      render();
      return;
    }
    if (event.target.closest('#vos-update-build')) {
      const updated = U.advanceProjectBuild(project);
      saveProject(updated, true);
      render();
      toast(`已完成 v${updated.version} 步进合成 · 状态：${updated.status}`);
      return;
    }
    if (event.target.closest('#vos-ai-rearrange')) {
      project.version += 1;
      project.buildLogs.unshift({
        version: project.version,
        status: project.status,
        at: new Date().toISOString(),
        note: 'AI 重新编排了分幕动效焦点与 L1/L2/L3 算力占比'
      });
      saveProject(project, true);
      render();
      toast('已完成分幕 AI 重新编排');
      return;
    }
    const aspectBtn = event.target.closest('[data-studio-aspect]');
    if (aspectBtn) {
      project.aspect = aspectBtn.dataset.studioAspect;
      saveProject(project, true);
      render();
      return;
    }
    if (event.target.closest('#vos-cycle-style, #vos-apply-preset, #vos-preset-cycle')) {
      const curIdx = U.VISUAL_STYLES.findIndex(s => s.id === project.visualStyle);
      const nextStyle = U.VISUAL_STYLES[(curIdx + 1) % U.VISUAL_STYLES.length];
      project.visualStyle = nextStyle.id;
      project.motionSchool = nextStyle.id === 'dark-dot-matrix' ? 'xiaolin-dark' : nextStyle.id === 'remotion-chart-stage' ? 'remotion-ranking' : 'nana-light';
      saveProject(project, true);
      render();
      toast('已切换画风：' + nextStyle.name);
      return;
    }
    const paletteBtn = event.target.closest('[data-studio-palette]');
    if (paletteBtn) {
      project.paletteId = paletteBtn.dataset.studioPalette;
      saveProject(project, true);
      render();
      return;
    }
    if (event.target.closest('#vos-elem-smart')) {
      project.elements = ['l2-motion-cards', 'l2-ui-capture', 'l1-flow-broll', 'l3-avatar-pip'];
      saveProject(project, true);
      render();
      toast('已启用 L1+L2+L3 全栈智能混排');
      return;
    }
    if (event.target.closest('#vos-elem-raw')) {
      project.elements = ['l3-avatar-pip'];
      saveProject(project, true);
      render();
      toast('已切换为仅保留数字人原片');
      return;
    }
    if (event.target.closest('#vos-go-script')) {
      document.querySelector('.nav[data-view="generate"]')?.click();
      return;
    }
    if (event.target.closest('#vos-go-publish')) {
      document.querySelector('.nav[data-view="distribution"]')?.click();
      document.querySelector('#distribution-tab-onefish')?.click();
      return;
    }

    const row = event.target.closest('.vos-sentence-row');
    if (row && !event.target.matches('input,select,button')) {
      activeSentenceIdx = Number(row.dataset.sentenceIdx) || 0;
      render();
    }
  });

  // Live editing for sentences without destroying input focus
  root.addEventListener('focusin', event => {
    const row = event.target.closest('.vos-sentence-row');
    if (!row) return;
    const idx = Number(row.dataset.sentenceIdx);
    if (Number.isInteger(idx) && idx !== activeSentenceIdx) {
      activeSentenceIdx = idx;
      root.querySelectorAll('.vos-sentence-row').forEach(el => {
        el.classList.toggle('is-active', Number(el.dataset.sentenceIdx) === activeSentenceIdx);
      });
      const projects = getProjects();
      const sel = currentSelection(projects);
      if (sel) {
        const sub = document.getElementById('vos-live-subtitle');
        if (sub) sub.innerHTML = formatSubtitleHtml(sel.sentence.text, sel.sentence.highlight);
      }
    }
  });

  root.addEventListener('input', event => {
    const row = event.target.closest('.vos-sentence-row');
    if (!row) return;
    const field = event.target.dataset.field;
    if (!field || field === 'layer') return;
    const projects = getProjects();
    const sel = currentSelection(projects);
    if (!sel) return;
    const idx = Number(row.dataset.sentenceIdx);
    const targetSentence = sel.scene.sentences[idx];
    if (!targetSentence) return;
    targetSentence[field] = event.target.value;
    activeSentenceIdx = idx;
    const sub = document.getElementById('vos-live-subtitle');
    if (sub) sub.innerHTML = formatSubtitleHtml(targetSentence.text, targetSentence.highlight);
    saveProject(sel.project, false);
  });

  root.addEventListener('change', event => {
    const projects = getProjects();
    const sel = currentSelection(projects);
    if (!sel) return;
    const { project, scene } = sel;

    const row = event.target.closest('.vos-sentence-row');
    if (row && event.target.dataset.field === 'layer') {
      const idx = Number(row.dataset.sentenceIdx);
      if (scene.sentences[idx]) {
        scene.sentences[idx].layer = event.target.value;
        saveProject(project, true);
        render();
      }
      return;
    }

    if (event.target.id === 'vos-set-portrait') {
      project.portraitMode = event.target.value;
      saveProject(project, true);
      render();
      return;
    }
    if (event.target.id === 'vos-set-faceratio') {
      project.faceRatio = event.target.value;
      saveProject(project, true);
      render();
      return;
    }
    if (event.target.id === 'vos-set-motion') {
      project.motionSchool = event.target.value;
      saveProject(project, true);
      render();
      return;
    }
    if (event.target.dataset.studioElement) {
      const elId = event.target.dataset.studioElement;
      const set = new Set(project.elements);
      if (event.target.checked) set.add(elId);
      else set.delete(elId);
      project.elements = [...set];
      saveProject(project, true);
      render();
    }
  });

  document.querySelectorAll('.nav[data-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.view === 'studio') render();
      else document.body.classList.remove('studio-mode');
    });
  });
  document.addEventListener('workspace-loaded', render);
  render();

  globalThis.VideoStudioWorkbench = {
    getProjects,
    openProject(projectId) {
      const projects = getProjects();
      if (projects.some(p => p.id === projectId)) {
        activeProjectId = projectId;
        activeSceneIdx = 0;
        activeSentenceIdx = 0;
      }
      document.querySelector('.nav[data-view="studio"]')?.click();
    },
    createFromTopic(topic) {
      const projects = getProjects();
      const existing = projects.find(p => p.id === topic.projectId || p.code === topic.code);
      if (existing) {
        activeProjectId = existing.id;
      } else {
        const created = createProjectRecord({
          code: topic.code || 'TP-NEW',
          title: topic.title,
          ratioBucket: topic.ratio || '50% 干货',
          motionSchool: topic.template?.includes('小Lin说') ? 'xiaolin-dark' : topic.template?.includes('Remotion') ? 'remotion-ranking' : 'nana-light',
          hook: topic.hook || ''
        });
        activeProjectId = created.id;
      }
      activeSceneIdx = 0;
      activeSentenceIdx = 0;
      document.querySelector('.nav[data-view="studio"]')?.click();
    }
  };
})();
