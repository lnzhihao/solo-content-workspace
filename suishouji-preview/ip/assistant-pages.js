(() => {
  const get = id => document.getElementById(id);
  const profileKey = 'personal-assistant.profile.v1';
  const fields = {goal:'当前目标',style:'表达与工作偏好',correction:'最近纠正过的理解'};
  const profile = get('profile');
  const DEFAULT_PREFS = [
    '工作台 UI：白色/浅色白绿风格，禁黑底重工程块',
    'AI 博主视频：沉稳男声（male-qn-jingying-jingpin）+ 深色画面 + 零数字人',
    '算力策略：优先用满 Google AI Ultra（Gemini / Flow / Drive 20TB），LibTV 必先报价确认',
    '素材筛选：爆款榜默认隐藏暂不可做的短剧/漫剧',
    '交付顺序：先上 suishouji.wang 内容预览审片定版，定版后再入飞书留存表'
  ];
  const DEFAULT_MD_DOCS = [
    {
      id: 'md-preferences',
      title: '个人偏好与禁用红线',
      filename: 'dislikes-blacklist.md',
      updatedAt: '2026-12-09T11:05:00+08:00',
      content: '# xisha 核心偏好与禁用红线\n\n- **界面风格**：工作台保持白绿浅色，不要黑灰后台感；列表带封面图与原作直达链接。\n- **AI 博主视频**：一律沉稳磁性男声 + 深色曜石科技画面（#06080F + 香槟金）+ 100% 纯动态视觉（禁女声、禁浅色底板、禁数字人/虚拟人像）。\n- **暂不承接品类**：AI 短剧 / 漫剧 / 多角色剧情短片当前能力不足，爆款榜默认隐藏。\n- **产线标准**：先文案定稿 → Gemini 文生图（首尾帧）→ Google Flow 图生视频 / 60FPS 渲染 → 演播室终混（-14.8 LUFS）→ 内容预览审片定版。'
    }
  ];
  let profileData = (() => {
    try {
      const local = JSON.parse(localStorage.getItem(profileKey) || '{}') || {};
      return {
        version: Number(local.version) || 1,
        updatedAt: local.updatedAt || '',
        goal: local.goal || '',
        style: local.style || '',
        correction: local.correction || '',
        preferences: Array.isArray(local.preferences) && local.preferences.length ? local.preferences : [...DEFAULT_PREFS],
        markdownDocs: Array.isArray(local.markdownDocs) && local.markdownDocs.length ? local.markdownDocs : [...DEFAULT_MD_DOCS]
      };
    } catch {
      return { version: 1, updatedAt: '', goal: '', style: '', correction: '', preferences: [...DEFAULT_PREFS], markdownDocs: [...DEFAULT_MD_DOCS] };
    }
  })();
  let activeMdId = profileData.markdownDocs[0]?.id || '';
  let profileSaving = false;

  function readProfile() { return profileData; }

  async function syncProfileFromCloud() {
    try {
      const res = await fetch('/api/profile', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok && data.profile) {
        const p = data.profile;
        profileData = {
          version: Number(p.version) || 1,
          updatedAt: p.updatedAt || '',
          goal: p.goal || '',
          style: p.style || '',
          correction: p.correction || '',
          preferences: Array.isArray(p.preferences) && p.preferences.length ? p.preferences : [...DEFAULT_PREFS],
          markdownDocs: Array.isArray(p.markdownDocs) && p.markdownDocs.length ? p.markdownDocs : [...DEFAULT_MD_DOCS]
        };
        if (!profileData.markdownDocs.some(d => d.id === activeMdId)) {
          activeMdId = profileData.markdownDocs[0]?.id || '';
        }
        try { localStorage.setItem(profileKey, JSON.stringify(profileData)); } catch { /* ignore */ }
        renderProfileView();
      }
    } catch { /* keep local */ }
  }

  async function persistProfileCloud(nextProfile, statusEl) {
    profileSaving = true;
    if (statusEl) statusEl.textContent = '正在同步保存到云端…';
    try { localStorage.setItem(profileKey, JSON.stringify(nextProfile)); } catch { /* ignore */ }
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-workspace-id': globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001'
        },
        body: JSON.stringify(nextProfile)
      });
      const data = await res.json();
      if (res.ok && data?.ok && data.profile) {
        profileData = data.profile;
        try { localStorage.setItem(profileKey, JSON.stringify(profileData)); } catch { /* ignore */ }
        if (statusEl) statusEl.textContent = `已云端同步保存第 ${profileData.version} 版 · ${new Date(profileData.updatedAt).toLocaleString('zh-CN')}`;
        toast('我的画像与喜好/MD 已同步云端');
      } else {
        if (statusEl) statusEl.textContent = `已保存本地第 ${nextProfile.version} 版（云端同步稍后重试）`;
      }
    } catch {
      if (statusEl) statusEl.textContent = `已保存本地第 ${nextProfile.version} 版`;
    } finally {
      profileSaving = false;
    }
  }

  function renderProfileView() {
    const activeDoc = profileData.markdownDocs.find(d => d.id === activeMdId) || profileData.markdownDocs[0] || null;
    if (activeDoc) activeMdId = activeDoc.id;
    const versionStr = profileData.updatedAt
      ? `第 ${profileData.version} 版 · ${new Date(profileData.updatedAt).toLocaleString('zh-CN')}`
      : '已加载默认基线（修改后自动同步云端）';
    profile.innerHTML = `
      <div class="panel assistant-section">
        <div class="panel-head">
          <div>
            <h2>我的画像与偏好红线（云端跨设备同步）</h2>
            <p>不仅保存 AI 协作画像，还可集中管理所有个人喜好条文与 Markdown（.md）规则文档，全对话通用。</p>
          </div>
          <span class="badge">${esc(versionStr)}</span>
        </div>
        <form id="profile-form">
          ${Object.entries(fields).map(([id, name]) => `<label>${name}<textarea name="${id}" maxlength="2000">${esc(profileData[id] || '')}</textarea></label>`).join('')}
          <button class="primary" type="submit" ${profileSaving ? 'disabled' : ''}>保存基础画像到云端</button>
        </form>
        <p role="status" id="profile-status">${esc(versionStr)}</p>
      </div>

      <div class="panel assistant-section" style="margin-top:14px;">
        <div class="panel-head">
          <div>
            <h3>我的喜好与红线清单（${profileData.preferences.length} 条）</h3>
            <p>记录界面风格、AI 视频美学、音色、算力与工作流偏好，随时增删。</p>
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:12px;">
          <input type="text" id="pref-new-input" maxlength="200" placeholder="新增一条喜好或禁用红线（例如：视频字幕必须单行居中）" style="flex:1;margin:0;">
          <button type="button" class="primary" id="pref-add-btn">+ 添加喜好</button>
        </div>
        <div class="list" id="pref-list">
          ${profileData.preferences.map((pref, idx) => `
            <div class="row" style="padding:10px 12px;">
              <div><strong>#${idx + 1}</strong> ${esc(pref)}</div>
              <button type="button" class="secondary" data-pref-del="${idx}">删除</button>
            </div>
          `).join('') || '<div class="empty">暂无喜好条目</div>'}
        </div>
      </div>

      <div class="panel assistant-section" style="margin-top:14px;">
        <div class="panel-head">
          <div>
            <h3>喜好与规则 Markdown（.md）文档库（${profileData.markdownDocs.length} 份）</h3>
            <p>支持直接在线编辑、粘贴或导入本机 <code>.md</code> 文件，跨设备保存到云端并随时复制导出。</p>
          </div>
          <div class="row-actions">
            <label class="secondary" style="display:inline-flex;align-items:center;padding:6px 12px;cursor:pointer;margin:0;">
              导入 .md 文件
              <input type="file" id="md-import-input" accept=".md,.markdown,.txt,text/markdown" hidden>
            </label>
            <button type="button" class="primary" id="md-new-btn">+ 新建 .md 文档</button>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
          ${profileData.markdownDocs.map(d => `
            <button type="button" class="${d.id === activeMdId ? 'primary' : 'secondary'}" data-md-select="${esc(d.id)}">📄 ${esc(d.title)} (${esc(d.filename)})</button>
          `).join('')}
        </div>
        ${activeDoc ? `
          <div style="display:grid;gap:10px;padding:12px;border:1px solid #dce6df;border-radius:12px;background:#f9fcfa;">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <label>文档标题<input type="text" id="md-doc-title" value="${esc(activeDoc.title)}" maxlength="120"></label>
              <label>文件名<input type="text" id="md-doc-filename" value="${esc(activeDoc.filename)}" maxlength="120"></label>
            </div>
            <label>Markdown 正文内容
              <textarea id="md-doc-content" rows="12" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;">${esc(activeDoc.content)}</textarea>
            </label>
            <div class="actions">
              <button type="button" class="primary" id="md-save-btn">保存当前 .md 到云端</button>
              <button type="button" class="secondary" id="md-copy-btn">复制全文</button>
              <button type="button" class="secondary" id="md-export-btn">下载 .md 文件</button>
              ${profileData.markdownDocs.length > 1 ? `<button type="button" class="secondary" id="md-del-btn" style="color:#b91c1c;margin-left:auto;">删除此文档</button>` : ''}
            </div>
          </div>
        ` : '<div class="empty">暂无 Markdown 文档，点击右上角新建或导入。</div>'}
      </div>
    `;

    const statusEl = get('profile-status');
    get('profile-form').onsubmit = async e => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(e.currentTarget));
      for (const key of Object.keys(fields)) values[key] = values[key].trim();
      const next = { ...profileData, ...values, version: (Number(profileData.version) || 0) + 1, updatedAt: new Date().toISOString() };
      profileData = next;
      await persistProfileCloud(next, statusEl);
    };

    get('pref-add-btn').onclick = async () => {
      const input = get('pref-new-input');
      const val = input.value.trim();
      if (!val) return toast('请输入喜好内容');
      profileData.preferences = [val, ...profileData.preferences];
      profileData.version = (Number(profileData.version) || 0) + 1;
      input.value = '';
      renderProfileView();
      await persistProfileCloud(profileData, get('profile-status'));
    };
    profile.querySelectorAll('[data-pref-del]').forEach(btn => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.prefDel);
        profileData.preferences.splice(idx, 1);
        profileData.version = (Number(profileData.version) || 0) + 1;
        renderProfileView();
        await persistProfileCloud(profileData, get('profile-status'));
      };
    });

    profile.querySelectorAll('[data-md-select]').forEach(btn => {
      btn.onclick = () => { activeMdId = btn.dataset.mdSelect; renderProfileView(); };
    });
    get('md-new-btn').onclick = () => {
      const newDoc = {
        id: 'md-' + Date.now().toString(36),
        title: '新喜好规范文档',
        filename: 'preference-note.md',
        updatedAt: new Date().toISOString(),
        content: '# 新建偏好与规范\n\n- 在这里记录你的具体喜好、风格参考或执行约束…\n'
      };
      profileData.markdownDocs.unshift(newDoc);
      activeMdId = newDoc.id;
      renderProfileView();
    };
    get('md-import-input').onchange = async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const doc = {
        id: 'md-' + Date.now().toString(36),
        title: file.name.replace(/\.[^.]+$/, ''),
        filename: file.name,
        updatedAt: new Date().toISOString(),
        content: text.slice(0, 30000)
      };
      profileData.markdownDocs.unshift(doc);
      profileData.version = (Number(profileData.version) || 0) + 1;
      activeMdId = doc.id;
      renderProfileView();
      await persistProfileCloud(profileData, get('profile-status'));
    };
    get('md-save-btn')?.addEventListener('click', async () => {
      const doc = profileData.markdownDocs.find(d => d.id === activeMdId);
      if (!doc) return;
      doc.title = get('md-doc-title').value.trim() || '未命名文档';
      doc.filename = get('md-doc-filename').value.trim() || 'note.md';
      doc.content = get('md-doc-content').value;
      doc.updatedAt = new Date().toISOString();
      profileData.version = (Number(profileData.version) || 0) + 1;
      renderProfileView();
      await persistProfileCloud(profileData, get('profile-status'));
    });
    get('md-copy-btn')?.addEventListener('click', async () => {
      const text = get('md-doc-content')?.value || '';
      try { await navigator.clipboard.writeText(text); toast('已复制 Markdown 全文'); } catch { toast('复制失败'); }
    });
    get('md-export-btn')?.addEventListener('click', () => {
      const filename = get('md-doc-filename')?.value.trim() || 'preferences.md';
      const content = get('md-doc-content')?.value || '';
      const blobUrl = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = blobUrl; a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    });
    get('md-del-btn')?.addEventListener('click', async () => {
      profileData.markdownDocs = profileData.markdownDocs.filter(d => d.id !== activeMdId);
      activeMdId = profileData.markdownDocs[0]?.id || '';
      profileData.version = (Number(profileData.version) || 0) + 1;
      renderProfileView();
      await persistProfileCloud(profileData, get('profile-status'));
    });
  }

  renderProfileView();
  document.querySelector('.nav[data-view="profile"]')?.addEventListener('click', () => void syncProfileFromCloud());
  void syncProfileFromCloud();
  /* 我的产品模块已按用户偏好下线移除；API 接口视图由 api-quota.js 实时接管 */
  const skills = get('skills');
  const skillTypes = ['文案', '视频', '图片', '调研与运营', '通用工具'];
  const skillsByType = new Map(skillTypes.map(type => [type, []]));
  for (const skill of [...AssistantSkills, ...AssistantAgents]) {
    const type = skill.contentType || '通用工具';
    if (!skillsByType.has(type)) skillsByType.set(type, []);
    skillsByType.get(type).push(skill);
  }
  const catalogSkills = [...skillsByType.values()].flat();
  skills.innerHTML = `
    <div class="data-tabs">
      <button class="data-tab" data-skill-pane="leaderboard">Skill 调用榜单</button>
      <button class="data-tab" data-skill-pane="covers">爆款封面样式库</button>
      <button class="data-tab" data-skill-pane="github">GitHub 热门 Skill</button>
      <button class="data-tab" data-skill-pane="library">已挂载本地 Skill</button>
    </div>
    <section class="panel" id="skill-leaderboard">
      <div class="panel-head">
        <div>
          <h2>Skill 生产调用榜单（实时统计）</h2>
          <p>基于剧本加工厂/视频加工厂任务与内容预览成片，统计每个 Skill 在视频生成过程中的真实调用次数。</p>
        </div>
        <button type="button" class="secondary" id="skill-lb-refresh">🔄 刷新榜单</button>
      </div>
      <div id="skill-lb-summary" role="status" style="font-size:12.5px;color:#14532d;font-weight:600;margin-bottom:10px;">正在统计调用榜单…</div>
      <div id="skill-lb-list" class="list"></div>
    </section>
    <section class="panel" id="skill-covers" hidden>
      <div class="panel-head">
        <div>
          <h2>爆款封面样式库（85 张小红书爆款实解沉淀）</h2>
          <p>覆盖 76 张 3:4 + 9 张 9:16 实测拆解：AI 博主深色曜石合规版（零数字人）与小红书高点击实战版双轨复用。</p>
        </div>
        <div class="actions" style="margin:0;">
          <button type="button" class="primary" id="cover-sync-copy">📋 复制三机同步 Skill 命令</button>
          <a class="secondary" href="/skills/xhs-viral-cover-lab/SKILL.md" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">查看 SKILL.md ↗</a>
        </div>
      </div>
      <div id="cover-lab-banner" class="cover-lab-banner"></div>
      <div class="cover-toolbar">
        <div class="cover-filter-pills" id="cover-track-filters" role="group" aria-label="样式筛选">
          <button type="button" class="secondary" data-cover-filter="all" aria-pressed="true">全部样式 (8)</button>
          <button type="button" class="secondary" data-cover-filter="ai-dark" aria-pressed="false">AI博主深色合规 · 零数字人 (4)</button>
          <button type="button" class="secondary" data-cover-filter="xhs-viral" aria-pressed="false">小红书高点击实战 (4)</button>
          <button type="button" class="secondary" data-cover-filter="hooks" aria-pressed="false">6大钩子文案公式</button>
        </div>
        <div class="cover-ratio-switch" role="group" aria-label="画幅预览切换">
          <button type="button" class="secondary" data-cover-ratio="3:4" aria-pressed="true">3:4 小红书信息流</button>
          <button type="button" class="secondary" data-cover-ratio="9:16" aria-pressed="false">9:16 含安全区框</button>
        </div>
      </div>
      <div id="cover-copy-status" role="status" class="cover-copy-status"></div>
      <div id="cover-style-grid" class="cover-style-grid"></div>
      <div id="cover-hook-grid" class="cover-hook-grid" hidden></div>
    </section>
    <section class="panel" id="skill-github" hidden>
      <div class="panel-head">
        <div>
          <h2>GitHub 实用 Skill 实时发现</h2>
          <p>实时拉取 GitHub 上对视频制作、Agent 自动化、海外达人建联真正有用的高星 Skill 与开源工具。</p>
        </div>
        <button type="button" class="primary" id="skill-gh-refresh">🔄 刷新 GitHub 实时榜</button>
      </div>
      <div class="catalog-filters" style="margin-bottom:10px;">
        <label>搜索 GitHub Skill<input type="search" id="skill-gh-q" placeholder="关键词（如 remotion / tiktok / outreach / claude）"></label>
        <label>业务方向
          <select id="skill-gh-cat">
            <option value="all">全部实用方向</option>
            <option value="agent">Agent &amp; Claude/Codex Skill</option>
            <option value="video">60FPS 视频与字幕动效</option>
            <option value="outreach">海外达人 / KOL 建联</option>
            <option value="workflow">MCP 与自动化工作流</option>
          </select>
        </label>
      </div>
      <div id="skill-gh-status" role="status" style="font-size:12.5px;color:#546c5e;margin-bottom:10px;">正在拉取 GitHub 实时仓库…</div>
      <div id="skill-gh-list" class="list"></div>
    </section>
    <section class="panel" id="skill-library" hidden>
      <div class="catalog-filters">
        <label>搜索目录<input type="search" id="skill-search" placeholder="名称、用途或关联技能"></label>
        <label>内容类型<select id="skill-category"><option value="">全部类型</option>${[...skillsByType.keys()].filter(type => skillsByType.get(type).length).map(name => '<option>'+esc(name)+'</option>').join('')}</select></label>
        <label>条目类型<select id="catalog-kind"><option value="">全部条目</option><option value="skill">技能</option><option value="agent">工作流</option></select></label>
      </div>
      <div class="filter-summary"><span id="skill-count" role="status"></span><button class="secondary" id="skill-reset" hidden>清除筛选</button></div>
      <div class="skill-browser"><div id="skill-results" aria-label="目录列表" role="group"></div><article id="skill-detail" tabindex="-1" aria-label="条目详情"></article></div>
    </section>`;
  const ghPane = get('skill-github'), lbPane = get('skill-leaderboard'), coversPane = get('skill-covers'), library = get('skill-library');
  let ghState = { loaded: false, loading: false, category: 'all', q: '', items: [], source: '', syncedAt: '', warning: '' };
  let lbState = { loaded: false, loading: false, totalCalls: 0, projectCount: 0, videoCount: 0, items: [] };
  let coverState = { filter: 'all', ratio: '3:4' };

  async function copyCoverText(text, label) {
    const statusEl = get('cover-copy-status');
    try {
      await navigator.clipboard.writeText(text);
      if (statusEl) statusEl.textContent = `✅ 已复制：${label}`;
    } catch {
      if (statusEl) statusEl.textContent = `⚠️ 浏览器未授予剪贴板权限，请手动复制：${label}`;
    }
  }

  function renderCoverMockup(st) {
    const pv = st.preview || {};
    const ratioCls = coverState.ratio === '9:16' ? 'is-916' : 'is-34';
    let inner = '';
    if (pv.theme === 'a1-obsidian') {
      inner = `
        <div class="cm-a1">
          <div class="cm-a1-title"><span>${esc(pv.topTitleWhite || '')}</span><strong>${esc(pv.topTitleGold || '')}</strong></div>
          <div class="cm-a1-sub">${esc(pv.subLine || '')}</div>
          <div class="cm-a1-board">
            <div class="cm-a1-head"><span>${esc(pv.cardHeader || '')}</span><b>●</b></div>
            <div class="cm-a1-num">${esc(pv.cardMetric || '')}</div>
            <div class="cm-a1-cap">${esc(pv.cardMetricLabel || '')}</div>
            <div class="cm-a1-bars"><i></i><i></i><i></i><i></i></div>
          </div>
        </div>`;
    } else if (pv.theme === 'a2-ranking') {
      const tiers = (pv.tiers || []).map(t => `
        <div class="cm-tier-row">
          <span class="cm-tier-tag" style="background:${esc(t.color)};">${esc(t.rank)}</span>
          <div class="cm-tier-items">${(t.items || []).map(x => `<span>${esc(x)}</span>`).join('')}</div>
        </div>`).join('');
      inner = `
        <div class="cm-a2">
          <div class="cm-a2-title"><span>${esc(pv.topTitleWhite || '')}</span><strong>${esc(pv.topTitleGold || '')}</strong></div>
          <div class="cm-tier-list">${tiers}</div>
        </div>`;
    } else if (pv.theme === 'a3-split') {
      inner = `
        <div class="cm-a3">
          <div class="cm-a3-top"><span>${esc(pv.beforeLabel || '')}</span><p>${esc(pv.beforeText || '')}</p></div>
          <div class="cm-a3-mid"><strong>${esc(pv.midTitleGold || '')}</strong><span>${esc(pv.midTitleWhite || '')}</span></div>
          <div class="cm-a3-bot"><span>${esc(pv.afterLabel || '')}</span><p>${esc(pv.afterText || '')}</p></div>
        </div>`;
    } else if (pv.theme === 'a4-cinema') {
      inner = `
        <div class="cm-a4">
          <div class="cm-a4-strip"><span>${esc(pv.topTag || '')}</span></div>
          <div class="cm-a4-strip is-focus"><div class="cm-a4-note">${esc(pv.centerCardTitle || '')}</div><small>${esc(pv.centerSub || '')}</small></div>
          <div class="cm-a4-strip is-bot"><strong>${esc(pv.bottomGold || '')}</strong></div>
        </div>`;
    } else if (pv.theme === 'b1-bicolor') {
      inner = `
        <div class="cm-b1">
          <div class="cm-b1-top">${esc(pv.topLine || '')}</div>
          <div class="cm-b1-face">实拍人物表情区 (65%+)</div>
          <div class="cm-b1-bot"><span>${esc(pv.bottomWhite || '')}</span><b>${esc(pv.bottomHighlight || '')}</b></div>
        </div>`;
    } else if (pv.theme === 'b2-proof') {
      inner = `
        <div class="cm-b2">
          <div class="cm-b2-top">${esc(pv.topYear || '')}</div>
          <div class="cm-b2-card"><strong>${esc(pv.proofNum || '')}</strong><span>${esc(pv.proofSub || '')}</span></div>
          <div class="cm-b2-bot">${esc(pv.bottomTitle || '')}</div>
        </div>`;
    } else if (pv.theme === 'b3-whiteboard') {
      inner = `
        <div class="cm-b3">
          <div class="cm-b3-sketch">${esc(pv.sketchText || '')}</div>
          <div class="cm-b3-mid"><strong>${esc(pv.centerYellow || '')}</strong><span>${esc(pv.subBracket || '')}</span></div>
        </div>`;
    } else {
      inner = `
        <div class="cm-b4">
          <div class="cm-b4-mega">${esc(pv.bgMegaWord || '')}</div>
          <div class="cm-b4-subject">主体物 / 实景</div>
          <div class="cm-b4-bar"><strong>${esc(pv.bottomZh || '')}</strong><span>${esc(pv.bottomEn || '')}</span></div>
        </div>`;
    }
    return `
      <div class="cover-mockup ${ratioCls}">
        <div class="cover-safe-frame">${inner}</div>
        ${coverState.ratio === '9:16' ? '<span class="cover-safe-hint">3:4 安全区</span>' : ''}
      </div>`;
  }

  function renderCoverLab() {
    const lab = globalThis.ViralCoverStyles;
    const bannerEl = get('cover-lab-banner');
    const gridEl = get('cover-style-grid');
    const hookEl = get('cover-hook-grid');
    if (!bannerEl || !gridEl || !hookEl) return;
    if (!lab) {
      gridEl.innerHTML = '<div class="empty">封面样式库数据尚未加载</div>';
      return;
    }
    const m = lab.meta || {};
    bannerEl.innerHTML = `
      <div><strong>样本基座：${esc(String(m.sampleCount || 85))} 张真实小红书爆款封面</strong>（${esc(String(m.aspect34Count || 76))} 张 3:4 + ${esc(String(m.aspect916Count || 9))} 张 9:16）</div>
      <div><strong>双画幅铁律：</strong>${esc(m.dualRatioNote || '')}</div>`;
    for (const btn of coversPane.querySelectorAll('[data-cover-filter]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.coverFilter === coverState.filter));
    }
    for (const btn of coversPane.querySelectorAll('[data-cover-ratio]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.coverRatio === coverState.ratio));
    }
    const isHooks = coverState.filter === 'hooks';
    gridEl.hidden = isHooks;
    hookEl.hidden = !isHooks;
    if (isHooks) {
      const hooks = Array.isArray(lab.hookFormulas) ? lab.hookFormulas : [];
      hookEl.innerHTML = hooks.map(h => `
        <article class="cover-hook-card">
          <div class="cover-hook-head"><strong>${esc(h.id)} · ${esc(h.name)}</strong><span class="badge">${esc(h.ratio)}</span></div>
          <p class="cover-hook-pattern">公式：<code>${esc(h.pattern)}</code></p>
          <p class="cover-hook-ref">原包案例：${esc(h.viralSample)}</p>
          <p class="cover-hook-rewrite">视频封面改写：<strong>${esc(h.videoRewrite)}</strong></p>
          <div class="actions"><button type="button" class="secondary" data-copy-hook="${esc(h.id)}">复制改写模板</button></div>
        </article>`).join('');
      return;
    }
    const styles = (lab.styles || []).filter(s => coverState.filter === 'all' || s.track === coverState.filter);
    gridEl.innerHTML = styles.map(st => `
      <article class="cover-style-card">
        <div class="cover-style-preview">${renderCoverMockup(st)}</div>
        <div class="cover-style-body">
          <div class="cover-style-badges">
            <span class="badge ${st.track === 'ai-dark' ? 'is-dark-track' : ''}">${esc(st.trackLabel)}</span>
            <span class="badge">${esc(st.samplePct)}</span>
          </div>
          <h3>${esc(st.code)} · ${esc(st.name)}</h3>
          <p class="cover-style-meta"><strong>适用场景：</strong>${esc(st.bestFor)}</p>
          <p class="cover-style-meta"><strong>构图要点：</strong>${esc(st.layoutSpec)}</p>
          <p class="cover-style-meta"><strong>字体与字重：</strong>${esc(st.typography)}</p>
          <div class="cover-palette">
            <span>色板：</span>
            ${(st.palette || []).map(hex => `<span class="cover-swatch" title="${esc(hex)}"><i style="background:${esc(hex)}"></i>${esc(hex)}</span>`).join('')}
          </div>
          <p class="cover-style-refs"><strong>85张实证样本：</strong>${esc((st.sampleRefs || []).join(' · '))}</p>
          <div class="actions">
            <button type="button" class="primary" data-copy-cover-prompt="${esc(st.id)}">复制生图 Prompt</button>
            <button type="button" class="secondary" data-copy-cover-css="${esc(st.id)}">复制 CSS 规格</button>
          </div>
        </div>
      </article>`).join('');
  }

  coversPane?.addEventListener('click', e => {
    const lab = globalThis.ViralCoverStyles;
    const filterBtn = e.target.closest('[data-cover-filter]');
    if (filterBtn) { coverState.filter = filterBtn.dataset.coverFilter; renderCoverLab(); return; }
    const ratioBtn = e.target.closest('[data-cover-ratio]');
    if (ratioBtn) { coverState.ratio = ratioBtn.dataset.coverRatio; renderCoverLab(); return; }
    if (e.target.closest('#cover-sync-copy') && lab?.meta?.syncCommand) {
      void copyCoverText(lab.meta.syncCommand, '三台 Mac 一键同步 xhs-viral-cover-lab 命令');
      return;
    }
    const promptBtn = e.target.closest('[data-copy-cover-prompt]');
    if (promptBtn && lab?.styles) {
      const item = lab.styles.find(s => s.id === promptBtn.dataset.copyCoverPrompt);
      if (item) void copyCoverText(item.promptTemplate, `${item.code} 生图 Prompt`);
      return;
    }
    const cssBtn = e.target.closest('[data-copy-cover-css]');
    if (cssBtn && lab?.styles) {
      const item = lab.styles.find(s => s.id === cssBtn.dataset.copyCoverCss);
      if (item) void copyCoverText(item.cssTokens, `${item.code} CSS 样式规格`);
      return;
    }
    const hookBtn = e.target.closest('[data-copy-hook]');
    if (hookBtn && lab?.hookFormulas) {
      const item = lab.hookFormulas.find(h => h.id === hookBtn.dataset.copyHook);
      if (item) void copyCoverText(`${item.pattern}\n示例：${item.videoRewrite}`, `${item.id} 钩子公式`);
    }
  });

  function renderGithubSkills() {
    const statusEl = get('skill-gh-status');
    const listEl = get('skill-gh-list');
    if (!statusEl || !listEl) return;
    if (ghState.loading && !ghState.items.length) {
      statusEl.textContent = '正在实时检索 GitHub 热门实用 Skill…';
      listEl.innerHTML = '<div class="empty">正在连接 GitHub…</div>';
      return;
    }
    const srcLabel = ghState.source === 'github-live' ? 'GitHub 实时直连' : ghState.source === 'github-kv-cache' ? 'GitHub 云端缓存' : '精选兜底列表';
    const tsLabel = ghState.syncedAt ? new Date(ghState.syncedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : '刚刚';
    statusEl.textContent = `${srcLabel} · 共 ${ghState.items.length} 个高星实用仓 · 更新于 ${tsLabel}${ghState.warning ? `（${ghState.warning}）` : ''}`;
    listEl.innerHTML = ghState.items.length ? ghState.items.map(item => `
      <article class="row">
        <div>
          <div class="row-title">
            <a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" style="color:#144d2a;text-decoration:none;">${esc(item.fullName)} ↗</a>
            <span class="badge">★ ${Number(item.stars || 0).toLocaleString('zh-CN')}</span>
            <span class="badge">${esc(item.language || 'Code')}</span>
          </div>
          <small style="display:block;margin:3px 0;color:#274433;">${esc(item.description || '暂无简介')}</small>
          <small style="display:block;color:#15803d;font-weight:600;">💡 适配工作台：${esc(item.fitReason || '工作台可用技能')}</small>
        </div>
        <div class="row-actions">
          <a class="secondary" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">查看仓库 ↗</a>
        </div>
      </article>
    `).join('') : '<div class="empty">暂无匹配的 GitHub Skill 仓库，可换个关键词试试</div>';
  }

  async function loadGithubSkills(force = false) {
    if (ghState.loading && !force) return;
    ghState.loading = true;
    renderGithubSkills();
    try {
      const qs = new URLSearchParams({ category: ghState.category || 'all' });
      if (ghState.q.trim()) qs.set('q', ghState.q.trim());
      if (force) qs.set('refresh', '1');
      const res = await fetch('/api/skills/github?' + qs.toString(), { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.message || `HTTP ${res.status}`);
      ghState.loaded = true;
      ghState.items = Array.isArray(data.items) ? data.items : [];
      ghState.source = data.source || '';
      ghState.syncedAt = data.syncedAt || '';
      ghState.warning = data.warning || '';
    } catch (err) {
      ghState.warning = err?.message || 'GitHub 拉取失败';
    } finally {
      ghState.loading = false;
      renderGithubSkills();
    }
  }

  function renderLeaderboardSkills() {
    const sumEl = get('skill-lb-summary');
    const listEl = get('skill-lb-list');
    if (!sumEl || !listEl) return;
    sumEl.textContent = `累计生产调用 ${Number(lbState.totalCalls || 0).toLocaleString('zh-CN')} 次 · 覆盖 ${lbState.projectCount} 个加工项目 & ${lbState.videoCount} 条成片`;
    const maxCalls = Math.max(1, ...(lbState.items || []).map(x => Number(x.callCount || 0)));
    listEl.innerHTML = lbState.items.length ? lbState.items.map(it => {
      const pct = Math.max(6, Math.round((Number(it.callCount || 0) / maxCalls) * 100));
      return `
        <article class="row">
          <div style="flex:1;min-width:0;">
            <div class="row-title">
              <span class="badge" style="background:#176334;color:#fff;">#${esc(String(it.rank))}</span>
              ${esc(it.name)}
              <span class="badge">${esc(it.category || '技能')}</span>
            </div>
            <small style="display:block;margin:3px 0;color:#4a6354;">${esc(it.desc || '')}</small>
            <div style="height:6px;border-radius:999px;background:#e8f1eb;overflow:hidden;margin:6px 0;">
              <div style="height:100%;width:${pct}%;background:#176334;border-radius:999px;"></div>
            </div>
            ${Array.isArray(it.recentVideos) && it.recentVideos.length ? `<small style="color:#5c7465;">近期使用成片：${esc(it.recentVideos.join(' / '))}</small>` : ''}
          </div>
          <div class="row-actions" style="flex-direction:column;align-items:flex-end;gap:2px;">
            <strong style="font-size:16px;color:#144d2a;">${Number(it.callCount || 0)} 次</strong>
            <small style="color:#5a7263;">${Number(it.videoCount || 0)} 条视频</small>
          </div>
        </article>
      `;
    }).join('') : `<div class="empty">${lbState.loading ? '正在统计 Skill 调用榜单…' : '暂无调用记录'}</div>`;
  }

  async function loadLeaderboardSkills(force = false) {
    if (lbState.loading && !force) return;
    lbState.loading = true;
    renderLeaderboardSkills();
    try {
      const res = await fetch('/api/skills/leaderboard', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.message || `HTTP ${res.status}`);
      lbState.loaded = true;
      lbState.totalCalls = Number(data.totalCalls || 0);
      lbState.projectCount = Number(data.projectCount || 0);
      lbState.videoCount = Number(data.videoCount || 0);
      lbState.items = Array.isArray(data.items) ? data.items : [];
    } catch { /* ignore */ } finally {
      lbState.loading = false;
      renderLeaderboardSkills();
    }
  }

  function showSkills(pane) {
    if (!['leaderboard', 'covers', 'github', 'library'].includes(pane)) pane = 'leaderboard';
    lbPane.hidden = pane !== 'leaderboard';
    if (coversPane) coversPane.hidden = pane !== 'covers';
    ghPane.hidden = pane !== 'github';
    library.hidden = pane !== 'library';
    for (const button of skills.querySelectorAll('[data-skill-pane]')) {
      if (button.dataset.skillPane === pane) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
    if (pane === 'leaderboard') void loadLeaderboardSkills(true);
    if (pane === 'covers') renderCoverLab();
    if (pane === 'github' && !ghState.loaded) void loadGithubSkills();
  }
  get('skill-gh-refresh')?.addEventListener('click', () => void loadGithubSkills(true));
  get('skill-gh-cat')?.addEventListener('change', e => { ghState.category = e.target.value; void loadGithubSkills(true); });
  let ghTimer = null;
  get('skill-gh-q')?.addEventListener('input', e => {
    ghState.q = e.target.value;
    clearTimeout(ghTimer);
    ghTimer = setTimeout(() => void loadGithubSkills(true), 280);
  });
  get('skill-lb-refresh')?.addEventListener('click', () => void loadLeaderboardSkills(true));
  for (const button of skills.querySelectorAll('[data-skill-pane]')) button.onclick = () => showSkills(button.dataset.skillPane);
  document.querySelector('.nav[data-view="skills"]')?.addEventListener('click', () => showSkills('leaderboard'));
  const favoriteKey='personal-assistant.favorite-skills.v1';
  let favorites;
  try {const value=JSON.parse(localStorage.getItem(favoriteKey)||'[]');favorites=new Set(Array.isArray(value)?value:[]);}catch{favorites=new Set();}
  const starred=document.createElement('button');starred.type='button';starred.className='secondary';starred.id='skill-starred';starred.textContent='仅看常用';starred.setAttribute('aria-pressed','false');
  get('skill-count').after(starred);
  starred.onclick=()=>{starred.setAttribute('aria-pressed',String(starred.getAttribute('aria-pressed')!=='true'));renderSkills();};
  let activeSkill;
  let attachProfile = false;
  const entryKind = entry => entry.links ? 'agent' : 'skill';
  const favoriteId = entry => entry.links ? 'workflow:'+entry.code : entry.code;
  function skillTask(skill) {
    const profile = readProfile();
    const task = skill.links ? workflowGuide(skill) : skill.prompt;
    if (!attachProfile || !profile.version) return task;
    return task + '\n\n我的画像 v' + profile.version + '\n' + Object.entries(fields)
      .filter(([key]) => profile[key]).map(([key,label]) => label+'：'+profile[key]).join('\n');
  }
  function showSkill(skill) {
    activeSkill = skill;
    const detail = get('skill-detail');
    detail.hidden = !skill;
    for (const button of get('skill-results').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.entry === skill?.code));
    }
    if (!skill) { library.classList.remove('reading-skill'); detail.replaceChildren(); return; }
    detail.innerHTML = `
      <button type="button" class="secondary skill-return">返回目录</button>
      <div class="skill-meta">${esc(skill.contentType)} · ${skill.links ? '工作流 · '+esc(skill.category) : '技能 · v'+esc(skill.version)}${skill.mountStatus ? ' · '+esc(skill.mountStatus) : ''}</div>
      <h2>${esc(skill.name)}</h2><p>${esc(skill.summary)}</p>
      ${skill.usedIn ? `<p style="padding:7px 10px;border-radius:8px;background:#f0fdf4;border:1px solid #bbf7d0;color:#14532d;font-size:12.5px;font-weight:600;">📌 在工作台生效位置：${esc(skill.usedIn)}</p>` : ''}
      <dl><dt>所需材料</dt><dd>${esc(skill.inputs)}</dd><dt>产出</dt><dd>${esc(skill.outputs)}</dd></dl>
      <section class="skill-guide"><h3>怎么用</h3><ol>${skill.steps.map(step => '<li>'+esc(step)+'</li>').join('')}</ol></section>
      ${skill.links ? workflowLinks(skill) : '<section class="skill-example"><h3>示例提问</h3><p>'+esc(skill.example)+'</p></section>'}
      <p class="skill-launch">复制到 Codex 并附上所需材料。</p>
      <details class="skill-prompt"><summary>任务文本</summary><pre></pre></details>
      <label class="profile-option" ${readProfile().version ? '' : 'hidden'}><input type="checkbox" id="use-profile" ${attachProfile ? 'checked' : ''}>附上我的画像</label>
      <div class="actions"><button class="primary" id="copy-active-skill">${skill.links ? '复制工作流' : '复制任务'}</button><button class="secondary" id="favorite-skill" aria-pressed="${favorites.has(favoriteId(skill))}">${favorites.has(favoriteId(skill))?'移出常用':'设为常用'}</button><a href="${esc(skill.sourceUrl || "https://github.com/lnzhihao/solo-content-workspace/blob/codex/ip-workbench-prototype/.agents/skills/dashboard-distillation/SKILL.md")}" target="_blank" rel="noopener noreferrer">${skill.links ? '项目规范' : '查看来源'} ↗</a></div>
      <p role="status" id="skill-feedback"></p>`;
    detail.querySelector('.skill-return').onclick = () => {
      library.classList.remove('reading-skill');
      get('skill-results').querySelector('[aria-pressed="true"]')?.focus();
    };
    const prompt = detail.querySelector('pre');
    prompt.textContent = skillTask(skill);
    get('use-profile').onchange = e => {
      attachProfile = e.target.checked;
      prompt.textContent = skillTask(skill);
      get('skill-feedback').textContent = '';
    };
    get('favorite-skill').onclick=()=>{
      const next=new Set(favorites);if(next.has(favoriteId(skill)))next.delete(favoriteId(skill));else next.add(favoriteId(skill));
      try{localStorage.setItem(favoriteKey,JSON.stringify([...next]));favorites=next;renderSkills();}
      catch{get('skill-feedback').textContent='当前浏览器无法保存常用技能';}
    };
    get('copy-active-skill').onclick = async () => {
      const feedback = get('skill-feedback');
      prompt.textContent = skillTask(skill);
      try {
        await navigator.clipboard.writeText(prompt.textContent);
        feedback.textContent = '已复制，可粘贴到 Codex';
      } catch {
        detail.querySelector('details').open = true;
        const range = document.createRange();
        range.selectNodeContents(prompt);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        feedback.textContent = '已选中任务文本，请使用系统复制';
      }
    };
  }
  function renderSkills() {
    const words = get('skill-search').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const category = get('skill-category').value;
    const kind = get('catalog-kind').value;
    const rows = catalogSkills.filter(skill => {
      const related = skill.links ? skill.links.map(link => [link.code, workflowSkillNames.get(link.code), link.use].join(' ')) :
        AssistantAgents.filter(agent => agent.links.some(link => link.code === skill.code)).map(agent => agent.name);
      const text = [...related,skill.category,skill.tags,skill.prompt,skill.name,skill.code,skill.summary,skill.inputs,skill.outputs,skill.module,skill.contentType,skill.example,...skill.steps].join(' ').toLowerCase();
      return (!kind || kind === entryKind(skill)) && (starred.getAttribute('aria-pressed')!=='true'||favorites.has(favoriteId(skill))) && (!category || (skill.contentType || '通用工具') === category) && words.every(word => text.includes(word));
    });
    get('skill-reset').hidden = !words.length && !category && !kind && starred.getAttribute('aria-pressed')!=='true';
    const workflows = rows.filter(row => row.links).length;
    get('skill-count').textContent = '共 '+rows.length+' 项 · '+(rows.length-workflows)+' 项技能 · '+workflows+' 个工作流';
    get('skill-results').innerHTML = [...skillsByType.keys()].map(type => {
      const matches = rows.filter(skill => (skill.contentType || '通用工具') === type);
      if (!matches.length) return '';
      const entries = matches.map(skill => `
        <h3 class="skill-entry"><button type="button" data-entry="${esc(skill.code)}" data-${entryKind(skill)}="${esc(skill.code)}" aria-controls="skill-detail"><span>${esc(skill.name)}</span><small>${skill.mountStatus ? esc(skill.mountStatus) : (skill.links ? '工作流' : '技能')}</small></button></h3>`).join('');
      return `<section class="skill-type"><h2>${esc(type)} <small>${matches.length} 项</small></h2>${entries}</section>`;
    }).join('') || '<p class="empty">没有匹配的条目</p>';
    showSkill(rows.find(skill => skill.code === activeSkill?.code) || rows[0]);
  }
  get('skill-results').onclick = e => {
    const button = e.target.closest('[data-entry]');
    if (!button) return;
    showSkill(catalogSkills.find(skill => skill.code === button.dataset.entry));
    library.classList.add('reading-skill');
    if (matchMedia('(max-width:650px)').matches) {
      get('skill-detail').focus();
    }
  };
  get('skill-search').oninput = renderSkills;
  get('skill-category').onchange = renderSkills;
  get('catalog-kind').onchange = () => {library.classList.remove('reading-skill'); renderSkills();};
  get('skill-reset').onclick = () => {
    starred.setAttribute('aria-pressed','false');get('skill-search').value = ''; get('skill-category').value = ''; get('catalog-kind').value = '';
    renderSkills(); get('skill-search').focus();
  };
  document.querySelector('.nav[data-view="skills"]')?.addEventListener('click', renderSkills);
  showSkills('leaderboard');
  renderSkills();
  get('skill-detail')?.addEventListener('click', event => {
    const link = event.target.closest('[data-related-skill]');
    if (!link) return;
    const code = link.dataset.relatedSkill;
    const selector = '[data-skill="'+code+'"]';
    if (!get('skill-results').querySelector(selector)) get('skill-reset').click();
    const option = get('skill-results').querySelector(selector);
    option.click();
    get('skill-detail').focus();
  });
  globalThis.NoteEdition??=[];globalThis.EditionCoverIds??=new Set();
  const preview=get('preview');
  preview.innerHTML='<div class="panel"><div class="panel-head"><div><h2>小红书笔记</h2><p id="preview-count" aria-live="polite"></p></div><button class="secondary" id="handoff-edition" disabled>交接全部待交接稿</button></div><p role="status" id="handoff-feedback"></p><details class="matrix-method"><summary>素材导入</summary><p>选择笔记 JSON。每篇需含标题、正文、话题、方法来源及对标作品；相同编号和内容会跳过。导入稿仅保存在本浏览器。</p><input type="file" accept=".json,application/json" id="edition-import"><a href="/ip/notes-batch.json" download>下载本批稿件</a><p role="status" id="edition-import-status"></p></details><div class="matrix-filters"><label>搜索内容<input type="search" id="preview-search" placeholder="编号、标题、正文或标签"></label><label>派发进度<select id="preview-stage"><option value="">全部</option><option value="ready">待交接</option><option value="sent">已交分发</option></select></label></div><div class="filter-summary preview-filter-actions"><button class="secondary" id="preview-reset" hidden>清除筛选</button></div><div class="edition-gallery" id="edition-cards"></div><dialog id="edition-detail" aria-labelledby="edition-dialog-title"><header class="edition-reader-head"><h2 id="edition-dialog-title"></h2><div class="edition-controls"><button type="button" class="secondary" id="edition-prev">上一篇</button><span id="edition-position" role="status"></span><button type="button" class="secondary" id="edition-next">下一篇</button><button type="button" class="secondary" id="edition-close" autofocus>关闭</button></div></header><div class="edition-reader-layout"><nav id="edition-queue" aria-label="当前筛选的稿件"></nav><div id="edition-body"></div></div></dialog></div>';
  const copyText=n=>[n.title,n.body,n.tags.map(tag=>'#'+tag.replace(/^#/, '')).join(' ')].join('\n\n');
  const draftId=n=>'xhs-edition-20261201-'+n.id;
  const handed=n=>state.drafts.some(d=>d.id===draftId(n));
  const toDraft=n=>({id:draftId(n),topic:n.title,content:copyText(n),scene:'小红书笔记',sourceUrl:n.benchmark.url,coverPath:EditionCoverIds.has(n.id)?'/ip/note-covers/'+n.id+'.webp':'',sourceDate:n.benchmark.postedAt??null,sourceObservedAt:n.benchmark.observedAt||null,methodUrl:n.sourceUrl,methodDate:n.sourceDate,createdAt:new Date().toISOString()});
  let editionReady=false;
  function visibleNotes() {
    const query=get('preview-search').value.trim().toLowerCase();
    const stage=get('preview-stage').value;
    return EditionStore.all().filter(note=>{
      if(stage && (stage==='sent')!==handed(note))return false;
      return [String(note.id).padStart(3,'0'),note.title,note.body,...note.tags,note.benchmark.title]
        .join(' ').toLowerCase().includes(query);
    });
  }
  function editionCard(note) {
    const number = String(note.id).padStart(3,'0');
    const cover = EditionCoverIds.has(note.id)
      ? `<img src="/ip/note-covers/${note.id}.webp" alt="" loading="lazy" decoding="async">`
      : '<span class="edition-no-cover">纯文字稿</span>';
    return `<article class="edition-tile"><button type="button" data-preview-note="${note.id}" aria-label="预览：${esc(note.title)}">
      <span class="edition-art">${cover}</span><span class="edition-caption">
      <small>第 ${number} 篇</small><strong>${esc(note.title)}</strong>
      <span class="edition-bottom"><span>${esc(note.tags[0] || '')}</span><span class="edition-stage" data-sent="${handed(note)}">${handed(note) ? '已交分发' : '待交接'}</span></span>
      </span></button></article>`;
  }
  function renderPreview(){
    if(!editionReady)return;
    const rows = visibleNotes();
    get('preview-reset').hidden = !get('preview-search').value && !get('preview-stage').value;
    const waiting = rows.filter(n => !handed(n)).length;
    const handoff = get('handoff-edition');
    handoff.disabled = waiting === 0;
    handoff.textContent = waiting ? '交接当前 '+waiting+' 篇' : '无待交接稿';
    const total = EditionStore.all().length;
    get('preview-count').textContent = rows.length === total ? '共 '+total+' 篇' : '显示 '+rows.length+' / '+total+' 篇';
    get('edition-cards').innerHTML = rows.map(editionCard).join('') || '<p class="empty">没有符合条件的笔记</p>';
  }
  const dialog = get('edition-detail');
  document.body.append(dialog);
  let readingQueue = [];
  let readingIndex = -1;
  let openedNoteId;
  function displayNote(index) {
    const note = readingQueue[index];
    if (!note) return;
    readingIndex = index;
    const benchmark = note.benchmark;
    get('edition-dialog-title').textContent = note.title;
    get('edition-position').textContent = (index+1)+' / '+readingQueue.length;
    get('edition-prev').disabled = index === 0;
    get('edition-next').disabled = index === readingQueue.length-1;
    for (const button of get('edition-queue').querySelectorAll('button')) {
      if (Number(button.dataset.queueIndex) === index) button.setAttribute('aria-current','true');
      else button.removeAttribute('aria-current');
    }
    const active = get('edition-queue').querySelector('[aria-current]');
    if (dialog.open) active?.scrollIntoView({block:'nearest'});
    const cover = EditionCoverIds.has(note.id)
      ? `<a class="edition-full-cover" href="/ip/note-covers/${note.id}.webp" download aria-label="下载原创封面"><img src="/ip/note-covers/${note.id}.webp" alt="${esc(note.title)}原创封面"></a>` : '';
    get('edition-body').innerHTML = `${cover}<div class="edition-copy-panel"><div class="edition-byline">
      第 ${String(note.id).padStart(3,'0')} 篇 · ${cover ? '图文' : '文字'} · ${handed(note) ? '已交分发' : '待交接'}</div>
      <p class="edition-text">${esc(note.body)}</p><p class="edition-tags">${note.tags.map(tag=>'#'+esc(tag.replace(/^#/,''))).join(' ')}</p>
      <details><summary>对标与方法出处</summary><p><a href="${esc(benchmark.url)}" target="_blank" rel="noopener noreferrer">${esc(benchmark.title)}</a><br>
      采样 ${esc(new Date(benchmark.observedAt).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'}))} · 赞 ${esc(benchmark.likes ?? '未知')}<br>${esc(benchmark.structure)}<br>本篇改写 · ${esc(benchmark.adaptation)}</p>
      <a href="${esc(note.sourceUrl)}" target="_blank" rel="noopener noreferrer">${note.sourceUrl.includes('scys.com/') ? '生财方法' : '对标原文'} · ${esc(note.sourceDate || benchmark.dateLabel || '发帖日期未知')}</a></details>
      <div class="actions"><button class="secondary" data-note-copy="${note.id}">复制笔记</button><button class="primary" data-note-handoff="${note.id}" ${handed(note) ? 'disabled' : ''}>${handed(note) ? '已交分发' : '交给平台分发'}</button></div>
      <p role="status" id="edition-feedback"></p></div>`;
    get('edition-body').scrollTop = 0;
  }
  let readerOrigin=null;
  function openNote(id,queue=visibleNotes(),origin=null) {
    readingQueue = queue;readerOrigin=origin;
    const index = readingQueue.findIndex(note=>note.id === id);
    if (index < 0) return;
    openedNoteId = id;
    get('edition-queue').innerHTML = readingQueue.map((note,i)=>`<button type="button" data-queue-index="${i}"><small>${String(note.id).padStart(3,'0')}</small><span>${esc(note.title)}</span></button>`).join('');
    dialog.showModal();
    displayNote(index);
  }
  get('edition-queue').onclick = e => {
    const button = e.target.closest('button[data-queue-index]');
    if (button) displayNote(Number(button.dataset.queueIndex));
  };
  get('edition-prev').onclick = () => displayNote(readingIndex-1);
  get('edition-next').onclick = () => displayNote(readingIndex+1);
  dialog.addEventListener('close', () => {
    if(readerOrigin) renderMaterials();
    const target = (readerOrigin && (get('material-rows').querySelector('[data-read-material="'+openedNoteId+'"]')||get('material-search'))) || get('edition-cards').querySelector('[data-preview-note="'+openedNoteId+'"]') || get('preview-search');
    target.focus({preventScroll:true});
    readerOrigin=null;readingQueue = []; readingIndex = -1;
  });
  async function handlePreviewAction(e){
    const el=e.target.closest('button');if(!el)return;const n=EditionStore.all().find(row=>String(row.id)===(el.dataset.previewNote||el.dataset.noteCopy||el.dataset.noteHandoff));if(!n)return;
    if(el.dataset.previewNote){openNote(n.id);return;}
    if(el.dataset.noteCopy){try{await navigator.clipboard.writeText(copyText(n));get('edition-feedback').textContent='已复制笔记';}catch{get('edition-feedback').textContent='请选取正文复制';}return;}
    if(!handed(n)){state.drafts.unshift(toDraft(n));save();renderPreview();displayNote(readingIndex);}
    get('edition-feedback').textContent='可到「平台分发 → 草稿分配」选择账号和排期。';
  }
  preview.addEventListener('click',handlePreviewAction);dialog.addEventListener('click',handlePreviewAction);
  get('handoff-edition').onclick=()=>{
    if(!editionReady)return;
    const all=EditionStore.all();
    const incoming=visibleNotes().filter(n=>!handed(n));
    if(!incoming.length)return;
    state.drafts.unshift(...incoming.map(toDraft));
    save();
    renderPreview();
    get('handoff-feedback').textContent='新增 '+incoming.length+' 篇分发草稿，共 '+all.filter(handed).length+' 篇已交接。到平台分发选择账号和排期。';
  };
  get('edition-import').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    try{if(file.size>2000000)throw Error('文件超过2MB');const r=EditionStore.ingest(JSON.parse(await file.text()));get('edition-import-status').textContent='导入 '+r.added+' 篇，重复 '+r.skipped+' 篇';renderPreview();}catch(err){get('edition-import-status').textContent='导入失败：'+err.message;}e.target.value='';
  };
  get('edition-close').onclick=()=>get('edition-detail').close();const filterChanged=()=>{get('handoff-feedback').textContent='';renderPreview();};get('preview-search').oninput=filterChanged;get('preview-stage').onchange=filterChanged;
  get('preview-reset').onclick = () => {
    get('preview-search').value = ''; get('preview-stage').value = ''; filterChanged(); get('preview-search').focus();
  };
  const materials=get('materials');
  materials.innerHTML='<div class="panel"><div class="catalog-filters"><label>搜索稿件<input id="material-search" type="search" placeholder="编号或标题"></label><label>交接状态<select id="material-stage"><option value="">全部状态</option><option value="ready">待交接</option><option value="sent">已交分发</option></select></label></div><div class="filter-summary"><span id="material-count" role="status">正在读取稿件…</span><button id="material-reset" class="secondary" hidden>清除筛选</button></div><table class="api-table material-table"><thead><tr><th>稿件</th><th>交接</th><th>排期记录</th><th>人工回传</th></tr></thead><tbody id="material-rows"></tbody></table></div>';
  let materialQueue=[];
  function renderMaterials(){
    if(!editionReady||materials.hidden)return;
    const notes=EditionStore.all();
    const receipts={pending:'待发布',published:'已发布',failed:'失败',cancelled:'已取消'};
    const query = get('material-search').value.trim().toLowerCase();
    const stage = get('material-stage').value;
    const rows = notes.filter(note => (!stage || (stage==='sent') === handed(note)) &&
      (String(note.id).padStart(3,'0')+' '+note.title).toLowerCase().includes(query));
    materialQueue=rows;
    get('material-reset').hidden = !query && !stage;
    get('material-count').textContent = query || stage ? '显示 '+rows.length+' / '+notes.length+' 篇' : '共 '+notes.length+' 篇 · 已交分发 '+notes.filter(handed).length+' 篇';
    get('material-rows').innerHTML=rows.map(n=>{
      const jobs=state.jobs.filter(j=>j.draftId===draftId(n));
      const statuses=jobs.map(j=>receipts[j.receipt?.status]||'未回传');
      return '<tr><td><button type="button" class="desk-material-link" data-read-material="'+esc(n.id)+'">'+esc(String(n.id).padStart(3,'0')+' · '+n.title)+'</button></td><td>'+(handed(n)?'已交分发':'待交接')+
        '</td><td>'+jobs.length+'</td><td>'+esc(statuses.join('、')||'—')+'</td></tr>';
    }).join('') || '<tr><td colspan="4" class="empty">没有符合条件的稿件</td></tr>';
  }
  get('material-rows').onclick=e=>{
    const button=e.target.closest('[data-read-material]');if(!button)return;
    openNote(Number(button.dataset.readMaterial),materialQueue,button);
  };
  get('material-search').oninput = renderMaterials;
  get('material-stage').onchange = renderMaterials;
  get('material-reset').onclick = () => {
    get('material-search').value = ''; get('material-stage').value = ''; renderMaterials(); get('material-search').focus();
  };
  document.addEventListener('workspace-loaded',renderMaterials);
  let editionLoad;
  async function openPreview(){
    if(!editionLoad){
      get('preview-count').textContent='正在载入本批笔记…';
      get('edition-import').disabled=true;
      get('handoff-edition').disabled=true;
      editionLoad=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.onload=resolve;
        script.onerror=()=>{script.remove();reject(Error('笔记批次加载失败'));};
        script.src='note-edition.js';document.head.append(script);
      });
    }
    try{
      await editionLoad;editionReady=true;get('edition-import').disabled=false;renderPreview();renderMaterials();
    }catch{
      get('material-count').textContent='载入失败，请重新打开素材数据';editionLoad=null;get('preview-count').textContent='载入失败，请重新点开批量预览。';
    }
  }
  document.querySelector('.nav[data-view="preview"]')?.addEventListener('click',openPreview);
  document.querySelector('.nav[data-view="materials"]')?.addEventListener('click',openPreview);
  if(!preview.hidden||!materials.hidden)openPreview();
  const logRoot = get('updates');
  let sysLogs = [];
  let sysLogsLoading = false;
  let sysLogFilter = '';

  async function loadSystemLogs(force = false) {
    if (sysLogsLoading || (sysLogs.length && !force)) return;
    sysLogsLoading = true;
    renderSystemLogs();
    try {
      const res = await fetch('/api/system/logs', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data?.ok && Array.isArray(data.items)) {
        sysLogs = data.items;
      }
    } catch { /* ignore */ } finally {
      sysLogsLoading = false;
      renderSystemLogs();
    }
  }

  function renderSystemLogs() {
    const categories = ['全部', '版本发布', '飞书巡检', '产线任务', '系统架构'];
    const filtered = sysLogs.filter(it => !sysLogFilter || it.category === sysLogFilter);
    logRoot.innerHTML = `
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>系统日志与实时变更流水（云端 KV 持久化）</h2>
            <p>自动与手动汇总个人助理工作台的版本上线、飞书巡检处理记录与产线调优变更。</p>
          </div>
          <button type="button" class="secondary" id="sys-log-refresh">${sysLogsLoading ? '载入中…' : '🔄 刷新日志'}</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
          ${categories.map(c => {
            const val = c === '全部' ? '' : c;
            return `<button type="button" class="${sysLogFilter === val ? 'primary' : 'secondary'}" data-syslog-cat="${esc(val)}">${esc(c)}</button>`;
          }).join('')}
        </div>
        <form id="sys-log-form" style="display:grid;grid-template-columns:140px 1fr auto;gap:8px;margin-bottom:16px;align-items:start;">
          <select id="sys-log-cat" style="margin:0;">
            <option value="飞书巡检">飞书巡检</option>
            <option value="产线任务">产线任务</option>
            <option value="版本发布">版本发布</option>
            <option value="系统架构">系统架构</option>
          </select>
          <div style="display:grid;gap:6px;">
            <input type="text" id="sys-log-title" required maxlength="160" placeholder="记录一条系统事件 / 巡检结论 / 偏好变更标题" style="margin:0;">
            <input type="text" id="sys-log-detail" maxlength="1000" placeholder="补充具体改动详情、验证结果或片号（可选）" style="margin:0;">
          </div>
          <button type="submit" class="primary" style="height:40px;">+ 写入日志</button>
        </form>
        <div class="list">
          ${filtered.length ? filtered.map(item => `
            <article class="row" style="align-items:flex-start;">
              <div>
                <div class="row-title"><span class="badge">${esc(item.category || '日志')}</span> ${esc(item.title)}</div>
                <small style="color:#62786a;">${esc(new Date(item.ts).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }))}</small>
                ${item.detail ? `<p style="margin:6px 0 0;line-height:1.6;">${esc(item.detail)}</p>` : ''}
              </div>
            </article>
          `).join('') : `<div class="empty">${sysLogsLoading ? '正在读取云端系统日志…' : '暂无匹配日志记录'}</div>`}
        </div>
      </section>
    `;

    logRoot.querySelector('#sys-log-refresh')?.addEventListener('click', () => void loadSystemLogs(true));
    logRoot.querySelectorAll('[data-syslog-cat]').forEach(btn => {
      btn.onclick = () => { sysLogFilter = btn.dataset.syslogCat; renderSystemLogs(); };
    });
    logRoot.querySelector('#sys-log-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      const title = get('sys-log-title').value.trim();
      const detail = get('sys-log-detail').value.trim();
      const category = get('sys-log-cat').value;
      if (!title) return;
      try {
        const res = await fetch('/api/system/logs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-workspace-id': globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001'
          },
          body: JSON.stringify({ title, detail, category })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.message || '写入失败');
        if (Array.isArray(data.items)) sysLogs = data.items;
        else if (data.item) sysLogs.unshift(data.item);
        renderSystemLogs();
        toast('系统日志已写入云端');
      } catch (err) {
        toast('写入日志失败：' + (err?.message || '网络异常'));
      }
    });
  }

  document.querySelector('.nav[data-view="updates"]')?.addEventListener('click', () => void loadSystemLogs(true));
  if (!logRoot.hidden) void loadSystemLogs(true);
  else renderSystemLogs();
})();
