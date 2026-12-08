(() => {
  const U = globalThis.StudioUtils;
  const root = document.getElementById('topics');
  if (!U || !root) return;

  let ratioFilter = '';
  let statusFilter = '';
  let query = '';

  function ensureSeededTopics() {
    const has = state.resources.some(r => r.type === U.TOPIC_RESOURCE_TYPE && r.topicItem);
    if (has || state.resources.some(r => r.id === U.TOPICS_SEEDED_ID)) return;
    for (const t of U.DEFAULT_TOPICS) {
      state.resources.push({
        id: t.id,
        type: U.TOPIC_RESOURCE_TYPE,
        name: t.title.slice(0, 120),
        updatedAt: new Date().toISOString(),
        topicItem: U.clone(t)
      });
    }
    state.resources.push({
      id: U.TOPICS_SEEDED_ID,
      type: '工作台配置标记',
      name: '已初始化日更2条选题排期',
      updatedAt: new Date().toISOString()
    });
  }

  function getTopics() {
    ensureSeededTopics();
    return state.resources
      .filter(r => r.type === U.TOPIC_RESOURCE_TYPE && r.topicItem)
      .map(r => r.topicItem);
  }

  function ensureTopicDialog() {
    let dialog = document.getElementById('topics-new-dialog');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'topics-new-dialog';
    dialog.innerHTML = `
      <form id="topics-new-form" method="dialog">
        <div class="dialog-head">
          <h2>新增日更选题排期</h2>
          <button type="button" class="close" id="topics-new-close" aria-label="关闭">×</button>
        </div>
        <label>选题标题<input name="title" maxlength="120" required placeholder="例如：30秒拆解欧美达人真实互动率"></label>
        <label>配比流派
          <select name="ratio">
            <option value="50% 干货">50% 干货（早场 12:00）</option>
            <option value="30% 热点">30% 热点（晚场 19:00）</option>
            <option value="20% IP">20% IP（晚场 19:00）</option>
          </select>
        </label>
        <label>排期日期<input name="date" type="date" value="2026-12-12" required></label>
        <label>母版风格
          <select name="template">
            <option value="@nana娜娜呀 浅色数据卡">@nana娜娜呀 浅色数据卡</option>
            <option value="@小Lin说 深色点阵">@小Lin说 深色点阵</option>
            <option value="Remotion 数据榜单">Remotion 数据榜单</option>
          </select>
        </label>
        <label>黄金3秒钩子<textarea name="hook" rows="2" maxlength="200" placeholder="痛点反问 / 强数据锚点 / 反常识结论"></textarea></label>
        <div class="actions">
          <button type="button" class="secondary" id="topics-new-cancel">取消</button>
          <button type="submit" class="primary">保存到排期池</button>
        </div>
      </form>
    `;
    document.body.append(dialog);
    dialog.querySelector('#topics-new-close').onclick = () => dialog.close();
    dialog.querySelector('#topics-new-cancel').onclick = () => dialog.close();
    dialog.querySelector('#topics-new-form').onsubmit = event => {
      event.preventDefault();
      const fd = new FormData(event.currentTarget);
      const title = String(fd.get('title') || '').trim();
      if (!title) return;
      const topics = getTopics();
      const code = 'TP-' + String(topics.length + 1).padStart(3, '0');
      const ratio = String(fd.get('ratio') || '50% 干货');
      const item = {
        id: 'topic-' + code.toLowerCase() + '-' + Math.random().toString(36).slice(2, 6),
        code,
        date: String(fd.get('date') || '2026-12-12'),
        slot: ratio.startsWith('50%') ? '早场 12:00' : '晚场 19:00',
        ratio,
        title,
        template: String(fd.get('template') || '@nana娜娜呀 浅色数据卡'),
        hook: String(fd.get('hook') || '').trim() || title,
        status: '待分镜',
        projectId: '',
        feishuRow: '本地待同步'
      };
      state.resources.unshift({
        id: item.id,
        type: U.TOPIC_RESOURCE_TYPE,
        name: item.title.slice(0, 120),
        updatedAt: new Date().toISOString(),
        topicItem: item
      });
      save();
      dialog.close();
      event.currentTarget.reset();
      render();
      toast('已加入日更选题池 ' + code);
    };
    return dialog;
  }

  function render() {
    if (root.hidden) return;
    const allTopics = getTopics();
    const filtered = U.filterTopics(allTopics, { ratioFilter, statusFilter, query });
    const countRatio = r => allTopics.filter(t => t.ratio === r).length;

    root.innerHTML = `
      <div class="topics-hero">
        <div>
          <span class="vos-pill-blue">飞书多维表格中台联动 · app_token: ${esc(U.FEISHU_APP_TOKEN)}</span>
          <h2 style="margin:8px 0 4px;">xisha 数字人内容工厂（日更 2 条｜三端同步）</h2>
          <p style="font-size:13px;color:#475569;">5 表联动：1_选题与对标池 · 2_编导分镜脚本库 · 3_日更排期与三端分发总表 · 4_算力台账 · 5_三端数据复盘</p>
        </div>
        <div class="actions" style="margin:0;flex-wrap:wrap;">
          <a class="primary" href="${esc(U.FEISHU_BITABLE_URL)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">打开飞书多维表格 ↗</a>
          <a class="secondary" href="${esc(U.FEISHU_MASTER_DOC_URL)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">飞书在线总文档 ↗</a>
          <a class="secondary" href="${esc(U.FEISHU_VIDEOS_DRIVE_URL)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">11条成片云盘 ↗</a>
          <button type="button" class="secondary" id="topics-add-btn">+ 新增选题</button>
        </div>
      </div>

      <div class="topics-ratios">
        <div class="topics-ratio-card">
          <small>早场 12:00 · 垂直干货流</small>
          <strong>50% 干货（${countRatio('50% 干货')} 条）</strong>
          <small>海外达人筛选实操 / 作品集 / 避坑指南</small>
        </div>
        <div class="topics-ratio-card">
          <small>晚场 19:00 · 一三五六日</small>
          <strong>30% 热点（${countRatio('30% 热点')} 条）</strong>
          <small>行业热点拆解 / 反常识观点 / 数据榜单</small>
        </div>
        <div class="topics-ratio-card">
          <small>晚场 19:00 · 二四</small>
          <strong>20% IP（${countRatio('20% IP')} 条）</strong>
          <small>一人公司 AI 算力工厂 / 招聘 / 真实客户复盘</small>
        </div>
      </div>

      <div class="panel">
        <div class="topics-filter-bar">
          <div class="topics-chips" role="group" aria-label="按内容配比筛选">
            ${[['', '全部配比'], ['50% 干货', '50% 干货'], ['30% 热点', '30% 热点'], ['20% IP', '20% IP']].map(([val, label]) => `
              <button type="button" aria-pressed="${ratioFilter === val}" data-topic-ratio="${esc(val)}">${esc(label)}</button>
            `).join('')}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <select id="topics-status-filter" aria-label="按制作状态筛选" style="width:auto;margin:0;">
              <option value="">全部状态</option>
              ${U.STATUS_STEPS.map(s => `<option value="${esc(s)}" ${statusFilter === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
            <input id="topics-search" type="search" value="${esc(query)}" placeholder="搜索编号、选题或钩子…" style="width:220px;margin:0;">
          </div>
        </div>

        <div class="topics-grid">
          ${filtered.length ? filtered.map(t => `
            <article class="topic-card">
              <div class="topic-card-top">
                <div class="topic-card-meta">
                  <span class="vos-pill-blue">${esc(t.code)}</span>
                  <span class="vos-tag-aspect">${esc(t.ratio)}</span>
                  <span>${esc(t.date)} · ${esc(t.slot)}</span>
                  <span>· ${esc(t.template)}</span>
                  <span>· ${esc(t.feishuRow || '飞书排期')}</span>
                </div>
                <span class="vos-badge-status" data-status="${esc(t.status)}">${esc(t.status)}</span>
              </div>
              <h3>${esc(t.title)}</h3>
              <p>黄金3秒钩子：${esc(t.hook)}</p>
              <div class="actions" style="margin-top:4px;">
                <button type="button" class="secondary" data-topic-to-generate="${esc(t.id)}">推送到创作脚本</button>
                <button type="button" class="primary" data-topic-to-studio="${esc(t.id)}">进入剪辑工作台 →</button>
              </div>
            </article>
          `).join('') : '<p class="empty">没有符合当前筛选条件的选题</p>'}
        </div>
      </div>
    `;
  }

  root.addEventListener('click', event => {
    const ratioBtn = event.target.closest('[data-topic-ratio]');
    if (ratioBtn) {
      ratioFilter = ratioBtn.dataset.topicRatio;
      render();
      return;
    }
    if (event.target.closest('#topics-add-btn')) {
      ensureTopicDialog().showModal();
      return;
    }
    const genBtn = event.target.closest('[data-topic-to-generate]');
    if (genBtn) {
      const topic = getTopics().find(t => t.id === genBtn.dataset.topicToGenerate);
      if (!topic) return;
      document.querySelector('.nav[data-view="generate"]')?.click();
      const topicInput = document.getElementById('topic');
      if (topicInput) topicInput.value = topic.title.slice(0, 80);
      toast('已把「' + topic.code + '」带入创作脚本页');
      return;
    }
    const studioBtn = event.target.closest('[data-topic-to-studio]');
    if (studioBtn) {
      const topic = getTopics().find(t => t.id === studioBtn.dataset.topicToStudio);
      if (topic && globalThis.VideoStudioWorkbench) {
        globalThis.VideoStudioWorkbench.createFromTopic(topic);
      }
    }
  });

  root.addEventListener('change', event => {
    if (event.target.id === 'topics-status-filter') {
      statusFilter = event.target.value;
      render();
    }
  });

  root.addEventListener('input', event => {
    if (event.target.id === 'topics-search') {
      query = event.target.value;
      render();
    }
  });

  document.querySelector('.nav[data-view="topics"]')?.addEventListener('click', render);
  document.addEventListener('workspace-loaded', render);
  render();
})();
