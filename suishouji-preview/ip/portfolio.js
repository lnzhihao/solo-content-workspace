(() => {
  const U = globalThis.PortfolioUtils;
  const root = document.getElementById('portfolio');
  if (!U || !root) return;

  let activeTab = 'intro';
  let showcaseMode = false;
  let selectedCategory = '';
  let searchQuery = '';
  let editingWorkId = null;
  let editingExpId = null;

  function getBio() {
    const rec = state.resources.find(r => r.id === U.PROFILE_RECORD_ID && r.type === U.PROFILE_TYPE);
    return U.normalizeBio(rec?.bio || U.DEFAULT_BIO);
  }

  function saveBio(nextBio) {
    const bio = U.normalizeBio(nextBio);
    const now = new Date().toISOString();
    const rec = state.resources.find(r => r.id === U.PROFILE_RECORD_ID && r.type === U.PROFILE_TYPE);
    if (rec) {
      rec.name = bio.name;
      rec.bio = bio;
      rec.updatedAt = now;
    } else {
      state.resources.push({
        id: U.PROFILE_RECORD_ID,
        type: U.PROFILE_TYPE,
        name: bio.name,
        bio,
        updatedAt: now
      });
    }
    save();
  }

  function getWorks() {
    const saved = state.resources
      .filter(r => r.type === U.WORK_TYPE && r.work)
      .map(r => U.normalizeWork({ ...r.work, id: r.id }));
    if (saved.length) return saved;
    if (state.resources.some(r => r.id === U.WORKS_SEEDED_ID)) return [];
    return U.DEFAULT_WORKS.map(w => U.normalizeWork(w));
  }

  function persistWorksIfDefaults() {
    const hasSaved = state.resources.some(r => r.type === U.WORK_TYPE && r.work);
    if (hasSaved || state.resources.some(r => r.id === U.WORKS_SEEDED_ID)) return;
    for (const def of U.DEFAULT_WORKS) {
      const work = U.normalizeWork(def);
      state.resources.push({
        id: work.id,
        type: U.WORK_TYPE,
        name: work.title,
        work,
        updatedAt: work.updatedAt
      });
    }
    state.resources.push({
      id: U.WORKS_SEEDED_ID,
      type: '作品集配置标记',
      name: '已初始化默认作品集',
      updatedAt: new Date().toISOString()
    });
  }

  function ensureDialogs() {
    if (!document.getElementById('pf-bio-dialog')) {
      const d = document.createElement('dialog');
      d.id = 'pf-bio-dialog';
      d.className = 'pf-dialog';
      d.innerHTML = `
        <form id="pf-bio-form" method="dialog">
          <div class="dialog-head">
            <h2>编辑林志豪自我介绍</h2>
            <button type="button" class="close" data-pf-close="pf-bio-dialog" aria-label="关闭">×</button>
          </div>
          <div class="pf-dialog-grid">
            <label>姓名<input name="name" maxlength="40" required></label>
            <label>花名 / 常用 ID<input name="alias" maxlength="60"></label>
          </div>
          <label>一句话定位 / 头衔<input name="headline" maxlength="140" required></label>
          <div class="pf-dialog-grid">
            <label>所在城市 / 地区<input name="location" maxlength="60"></label>
            <label>当前状态 / 合作方向<input name="availability" maxlength="140"></label>
          </div>
          <label>自我介绍正文<textarea name="summary" rows="4" maxlength="1200" required></textarea></label>
          <label>核心标签（用逗号分隔）<input name="tags" maxlength="300"></label>
          <label>联系与主页（每行一条：名称 | 链接或联系方式）<textarea name="contacts" rows="3" maxlength="800" placeholder="GitHub | https://github.com/lnzhihao"></textarea></label>
          <div class="actions">
            <button type="button" class="secondary" data-pf-close="pf-bio-dialog">取消</button>
            <button type="submit" class="primary">保存个人介绍</button>
          </div>
        </form>
      `;
      document.body.append(d);
      d.querySelector('#pf-bio-form').onsubmit = e => {
        e.preventDefault();
        const f = e.currentTarget;
        const cur = getBio();
        const tags = f.elements.tags.value.split(/[,，、/]/).map(s => s.trim()).filter(Boolean);
        const contacts = f.elements.contacts.value.split('\n').map(line => {
          const idx = line.indexOf('|');
          if (idx < 0) return null;
          return { label: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
        }).filter(c => c && c.label && c.value);
        saveBio({
          ...cur,
          name: f.elements.name.value,
          alias: f.elements.alias.value,
          headline: f.elements.headline.value,
          location: f.elements.location.value,
          availability: f.elements.availability.value,
          summary: f.elements.summary.value,
          tags,
          contacts
        });
        d.close();
        renderPortfolio();
        toast('个人介绍已保存');
      };
    }

    if (!document.getElementById('pf-exp-dialog')) {
      const d = document.createElement('dialog');
      d.id = 'pf-exp-dialog';
      d.className = 'pf-dialog';
      d.innerHTML = `
        <form id="pf-exp-form" method="dialog">
          <div class="dialog-head">
            <h2 id="pf-exp-dialog-title">编辑履历经历</h2>
            <button type="button" class="close" data-pf-close="pf-exp-dialog" aria-label="关闭">×</button>
          </div>
          <div class="pf-dialog-grid">
            <label>时间段<input name="period" maxlength="40" required placeholder="例如：2026 — 至今"></label>
            <label>角色 / 职位<input name="role" maxlength="80" required placeholder="例如：AI 增长与内容工具负责人"></label>
          </div>
          <label>团队 / 公司 / 项目<input name="org" maxlength="100" required placeholder="例如：hiCreator / 个人助理工作台"></label>
          <label>核心成果与职责（每行一条）<textarea name="highlights" rows="5" maxlength="1200" required></textarea></label>
          <div class="ai-dialog-foot">
            <button type="button" class="secondary" id="pf-exp-delete" hidden>删除此经历</button>
            <div class="actions">
              <button type="button" class="secondary" data-pf-close="pf-exp-dialog">取消</button>
              <button type="submit" class="primary">保存经历</button>
            </div>
          </div>
        </form>
      `;
      document.body.append(d);
      d.querySelector('#pf-exp-delete').onclick = () => {
        if (!editingExpId || !confirm('确认删除这段履历？')) return;
        const cur = getBio();
        saveBio({ ...cur, experiences: cur.experiences.filter(x => x.id !== editingExpId) });
        d.close();
        renderPortfolio();
        toast('已删除履历');
      };
      d.querySelector('#pf-exp-form').onsubmit = e => {
        e.preventDefault();
        const f = e.currentTarget;
        const cur = getBio();
        const entry = {
          id: editingExpId || 'exp-' + crypto.randomUUID().slice(0, 10),
          period: f.elements.period.value.trim(),
          role: f.elements.role.value.trim(),
          org: f.elements.org.value.trim(),
          highlights: f.elements.highlights.value.split('\n').map(s => s.trim()).filter(Boolean)
        };
        const list = [...cur.experiences];
        const idx = list.findIndex(x => x.id === entry.id);
        if (idx >= 0) list[idx] = entry;
        else list.unshift(entry);
        saveBio({ ...cur, experiences: list });
        d.close();
        renderPortfolio();
        toast('履历已保存');
      };
    }

    if (!document.getElementById('pf-work-dialog')) {
      const d = document.createElement('dialog');
      d.id = 'pf-work-dialog';
      d.className = 'pf-dialog';
      d.innerHTML = `
        <form id="pf-work-form" method="dialog">
          <div class="dialog-head">
            <h2 id="pf-work-dialog-title">添加代表作品</h2>
            <button type="button" class="close" data-pf-close="pf-work-dialog" aria-label="关闭">×</button>
          </div>
          <label>作品名称<input name="title" maxlength="100" required placeholder="例如：个人助理工作台 / 数据看板"></label>
          <div class="pf-dialog-grid">
            <label>所属分类<select name="category">${U.CATEGORIES.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
            <label>年份 / 阶段<input name="period" maxlength="40" placeholder="例如：2026"></label>
          </div>
          <label>担任角色<input name="role" maxlength="80" placeholder="例如：独立设计与全栈开发"></label>
          <label>作品简介<textarea name="summary" rows="3" maxlength="800" required></textarea></label>
          <label>量化成果 / 核心亮点<textarea name="impact" rows="2" maxlength="400"></textarea></label>
          <label>技术栈 / 工具标签（逗号分隔）<input name="stack" maxlength="200" placeholder="Cloudflare Workers, D1, MCP"></label>
          <div class="pf-dialog-grid">
            <label>线上访问链接<input name="url" type="url" maxlength="400" placeholder="https://..."></label>
            <label>代码仓库 / 文档链接<input name="repoUrl" type="url" maxlength="400" placeholder="https://..."></label>
          </div>
          <label>封面图 URL（可选）<input name="coverUrl" type="url" maxlength="400" placeholder="https://..."></label>
          <label class="ai-form-check"><input type="checkbox" name="featured"> 设为精选置顶作品</label>
          <div class="ai-dialog-foot">
            <button type="button" class="secondary" id="pf-work-delete" hidden>删除作品</button>
            <div class="actions">
              <button type="button" class="secondary" data-pf-close="pf-work-dialog">取消</button>
              <button type="submit" class="primary">保存作品</button>
            </div>
          </div>
        </form>
      `;
      document.body.append(d);
      d.querySelector('#pf-work-delete').onclick = () => {
        if (!editingWorkId || !confirm('确认删除这个作品条目？')) return;
        persistWorksIfDefaults();
        state.resources = state.resources.filter(r => r.id !== editingWorkId);
        save();
        d.close();
        renderPortfolio();
        toast('已删除作品');
      };
      d.querySelector('#pf-work-form').onsubmit = e => {
        e.preventDefault();
        persistWorksIfDefaults();
        const f = e.currentTarget;
        const work = U.normalizeWork({
          id: editingWorkId || 'work-' + crypto.randomUUID().slice(0, 10),
          title: f.elements.title.value,
          category: f.elements.category.value,
          period: f.elements.period.value,
          role: f.elements.role.value,
          summary: f.elements.summary.value,
          impact: f.elements.impact.value,
          stack: f.elements.stack.value,
          url: f.elements.url.value,
          repoUrl: f.elements.repoUrl.value,
          coverUrl: f.elements.coverUrl.value,
          featured: f.elements.featured.checked,
          updatedAt: new Date().toISOString()
        });
        if (!work.title) {
          toast('请填写作品名称');
          return;
        }
        const existing = state.resources.find(r => r.type === U.WORK_TYPE && r.id === work.id);
        if (existing) {
          existing.name = work.title;
          existing.work = work;
          existing.updatedAt = work.updatedAt;
        } else {
          state.resources.push({ id: work.id, type: U.WORK_TYPE, name: work.title, work, updatedAt: work.updatedAt });
        }
        save();
        d.close();
        renderPortfolio();
        toast('作品已保存');
      };
    }
  }

  function openBioDialog() {
    ensureDialogs();
    const bio = getBio();
    const d = document.getElementById('pf-bio-dialog');
    const f = d.querySelector('#pf-bio-form');
    f.elements.name.value = bio.name;
    f.elements.alias.value = bio.alias;
    f.elements.headline.value = bio.headline;
    f.elements.location.value = bio.location;
    f.elements.availability.value = bio.availability;
    f.elements.summary.value = bio.summary;
    f.elements.tags.value = bio.tags.join(', ');
    f.elements.contacts.value = bio.contacts.map(c => `${c.label} | ${c.value}`).join('\n');
    d.showModal();
  }

  function openExpDialog(expId = null) {
    ensureDialogs();
    editingExpId = expId;
    const bio = getBio();
    const d = document.getElementById('pf-exp-dialog');
    const f = d.querySelector('#pf-exp-form');
    const del = d.querySelector('#pf-exp-delete');
    const title = d.querySelector('#pf-exp-dialog-title');
    if (expId) {
      const exp = bio.experiences.find(x => x.id === expId);
      if (!exp) return;
      title.textContent = '编辑履历经历';
      del.hidden = false;
      f.elements.period.value = exp.period;
      f.elements.role.value = exp.role;
      f.elements.org.value = exp.org;
      f.elements.highlights.value = exp.highlights.join('\n');
    } else {
      title.textContent = '添加履历经历';
      del.hidden = true;
      f.reset();
    }
    d.showModal();
  }

  function openWorkDialog(workId = null) {
    ensureDialogs();
    editingWorkId = workId;
    const d = document.getElementById('pf-work-dialog');
    const f = d.querySelector('#pf-work-form');
    const del = d.querySelector('#pf-work-delete');
    const title = d.querySelector('#pf-work-dialog-title');
    if (workId) {
      const w = getWorks().find(x => x.id === workId);
      if (!w) return;
      title.textContent = `编辑作品 · ${w.title}`;
      del.hidden = false;
      f.elements.title.value = w.title;
      f.elements.category.value = w.category;
      f.elements.period.value = w.period;
      f.elements.role.value = w.role;
      f.elements.summary.value = w.summary;
      f.elements.impact.value = w.impact;
      f.elements.stack.value = w.stack.join(', ');
      f.elements.url.value = w.url;
      f.elements.repoUrl.value = w.repoUrl;
      f.elements.coverUrl.value = w.coverUrl;
      f.elements.featured.checked = w.featured;
    } else {
      title.textContent = '添加代表作品';
      del.hidden = true;
      f.reset();
    }
    d.showModal();
  }

  function renderWorkCard(w) {
    return `
      <article class="pf-work-card" data-cat="${esc(w.category)}">
        ${w.coverUrl ? `<img class="pf-work-cover" src="${esc(w.coverUrl)}" alt="${esc(w.title)}" loading="lazy">` : ''}
        <div class="pf-work-banner">
          <div class="pf-work-banner-meta">
            <span>${esc(w.category)}${w.period ? ' · ' + esc(w.period) : ''}</span>
            ${w.featured ? '<span class="pf-work-featured">精选代表</span>' : ''}
          </div>
          <h3>${esc(w.title)}</h3>
        </div>
        <div class="pf-work-body">
          ${w.role ? `<div class="pf-work-role">角色：${esc(w.role)}</div>` : ''}
          <p class="pf-work-summary">${esc(w.summary)}</p>
          ${w.impact ? `<p class="pf-work-impact"><strong>核心成果：</strong>${esc(w.impact)}</p>` : ''}
          ${w.stack.length ? `<div class="pf-work-stack">${w.stack.map(s => `<span>${esc(s)}</span>`).join('')}</div>` : ''}
          <div class="pf-work-foot">
            <div class="pf-work-links">
              ${w.url ? `<a class="ai-mini-btn" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">线上查看 ↗</a>` : ''}
              ${w.repoUrl ? `<a class="ai-mini-btn" href="${esc(w.repoUrl)}" target="_blank" rel="noopener noreferrer">仓库 / 资料 ↗</a>` : ''}
            </div>
            <div class="pf-work-admin" data-pf-edit-only>
              <button type="button" class="ai-mini-btn" data-pf-edit-work="${esc(w.id)}">编辑</button>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function renderPortfolio() {
    root.classList.toggle('pf-showcase', showcaseMode);
    const bio = getBio();
    const works = getWorks();
    const filteredWorks = U.filterWorks(works, selectedCategory, searchQuery);
    const featuredWorks = U.filterWorks(works).filter(w => w.featured).slice(0, 3);
    const initials = bio.name ? bio.name.slice(-2) : '志豪';

    if (!root.querySelector('.pf-topbar')) {
      const parentOrigin = new URLSearchParams(location.search).get('host') === 'assistant' && !['127.0.0.1', 'localhost'].includes(location.hostname)
        ? 'https://suishouji.wang' : location.origin;
      root.innerHTML = `
        <div class="pf-portal-bar" data-pf-edit-only>
          <button type="button" class="secondary" id="pf-open-portal">← 返回入口选择</button>
          <button type="button" class="secondary" id="pf-enter-workspace">进入工作站 ↗</button>
        </div>
        <div class="pf-topbar">
          <div class="data-tabs" role="tablist" aria-label="林志豪个人主页">
            <button type="button" class="data-tab" data-portfolio-tab="intro" aria-current="page">自我介绍与履历</button>
            <button type="button" class="data-tab" data-portfolio-tab="works">代表作品集</button>
          </div>
          <div class="pf-topbar-actions">
            <button type="button" class="secondary" id="pf-copy-intro">复制自我介绍</button>
            <button type="button" class="secondary" id="pf-toggle-showcase" aria-pressed="false">对外展示模式</button>
            <button type="button" class="primary" id="pf-add-work-top" data-pf-edit-only>＋ 添加作品</button>
          </div>
        </div>
        <div id="pf-body"></div>
      `;
      root.querySelector('#pf-open-portal').onclick = () => {
        if (parent !== window) parent.postMessage({ type: 'workspace:open-portal' }, parentOrigin);
        else location.href = '/#portal';
      };
      root.querySelector('#pf-enter-workspace').onclick = () => {
        if (parent !== window) parent.postMessage({ type: 'workspace:enter-workspace' }, parentOrigin);
        else document.querySelector('.nav[data-view="overview"]')?.click();
      };
      root.querySelectorAll('[data-portfolio-tab]').forEach(btn => {
        btn.onclick = () => {
          activeTab = btn.dataset.portfolioTab;
          renderPortfolio();
        };
      });
      root.querySelector('#pf-toggle-showcase').onclick = () => {
        showcaseMode = !showcaseMode;
        renderPortfolio();
        toast(showcaseMode ? '已切换对外展示模式（隐藏编辑按钮）' : '已恢复编辑模式');
      };
      root.querySelector('#pf-copy-intro').onclick = async () => {
        try {
          await navigator.clipboard.writeText(U.buildIntroCopy(getBio(), getWorks()));
          toast('已复制林志豪自我介绍与作品摘要');
        } catch {
          toast('复制失败，请检查剪贴板权限');
        }
      };
      root.querySelector('#pf-add-work-top').onclick = () => openWorkDialog(null);
    }

    root.querySelectorAll('[data-portfolio-tab]').forEach(btn => {
      const isCurrent = btn.dataset.portfolioTab === activeTab;
      if (isCurrent) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
      if (btn.dataset.portfolioTab === 'works') btn.textContent = `代表作品集（${works.length}）`;
    });
    const toggleBtn = root.querySelector('#pf-toggle-showcase');
    toggleBtn.setAttribute('aria-pressed', String(showcaseMode));
    toggleBtn.textContent = showcaseMode ? '退出对外展示' : '对外展示模式';

    const contactHtml = bio.contacts.map(c => {
      const link = U.safeUrl(c.value);
      return link
        ? `<a class="pf-contact-link" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(c.label)} ↗</a>`
        : `<span class="pf-contact-link">${esc(c.label)} · ${esc(c.value)}</span>`;
    }).join('');

    const body = root.querySelector('#pf-body');
    body.innerHTML = `
      <section id="pf-pane-intro" ${activeTab === 'intro' ? '' : 'hidden'}>
        <article class="pf-hero">
          <div class="pf-hero-top">
            <div class="pf-identity">
              <div class="pf-avatar" aria-hidden="true">${esc(initials)}</div>
              <div>
                <div class="pf-name-row">
                  <h2>${esc(bio.name)}</h2>
                  ${bio.alias ? `<span class="pf-alias">${esc(bio.alias)}</span>` : ''}
                </div>
                <p class="pf-headline">${esc(bio.headline)}</p>
                <div class="pf-meta-row">
                  ${bio.location ? `<span>📍 ${esc(bio.location)}</span>` : ''}
                  ${bio.availability ? `<span>✦ ${esc(bio.availability)}</span>` : ''}
                </div>
              </div>
            </div>
            <div class="pf-topbar-actions" data-pf-edit-only>
              <button type="button" class="secondary" id="pf-edit-bio">编辑个人资料</button>
            </div>
          </div>
          <p class="pf-summary">${esc(bio.summary)}</p>
          ${bio.tags.length ? `<div class="pf-tags">${bio.tags.map(t => `<span class="pf-tag">${esc(t)}</span>`).join('')}</div>` : ''}
          ${contactHtml ? `<div class="pf-contacts">${contactHtml}</div>` : ''}
        </article>

        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>核心能力与专注领域</h2>
              <p>从 AI 工作流工程、增长数据系统到内容矩阵落地的全链路能力结构。</p>
            </div>
          </div>
          <div class="pf-cap-grid">
            ${bio.capabilities.map(c => `
              <article class="pf-cap-card">
                <h3>${esc(c.title)}</h3>
                <p>${esc(c.detail)}</p>
              </article>
            `).join('')}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>核心履历与项目经历</h2>
              <p>按时间记录关键实践与可验证成果，支持随时补充完善。</p>
            </div>
            <button type="button" class="secondary" id="pf-add-exp" data-pf-edit-only>＋ 添加经历</button>
          </div>
          <div class="pf-timeline">
            ${bio.experiences.map(exp => `
              <article class="pf-exp-item">
                <div class="pf-exp-head">
                  <h3>${esc(exp.role)}</h3>
                  ${exp.period ? `<span class="pf-exp-period">${esc(exp.period)}</span>` : ''}
                </div>
                <div class="pf-exp-org">${esc(exp.org)}</div>
                ${exp.highlights.length ? `<ul class="pf-exp-list">${exp.highlights.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
                <div class="pf-exp-actions" data-pf-edit-only>
                  <button type="button" class="ai-mini-btn" data-pf-edit-exp="${esc(exp.id)}">编辑此经历</button>
                </div>
              </article>
            `).join('') || '<p class="empty">还没有履历条目，点击右上角「＋ 添加经历」。</p>'}
          </div>
        </section>

        ${featuredWorks.length ? `
          <section class="panel">
            <div class="panel-head">
              <div>
                <h2>精选代表作品</h2>
                <p>从作品集中精选置顶的代表性交付，点击右侧查看完整作品集。</p>
              </div>
              <button type="button" class="secondary" id="pf-goto-works">查看全部作品（${works.length}） →</button>
            </div>
            <div class="pf-works-grid">${featuredWorks.map(renderWorkCard).join('')}</div>
          </section>` : ''}
      </section>

      <section id="pf-pane-works" ${activeTab === 'works' ? '' : 'hidden'}>
        <section class="panel">
          <div class="pf-filter-bar">
            <div class="pf-chips" role="group" aria-label="按分类筛选作品">
              <button type="button" class="pf-chip" data-pf-cat="" aria-pressed="${selectedCategory === ''}">全部（${works.length}）</button>
              ${U.CATEGORIES.map(cat => {
                const count = works.filter(w => w.category === cat).length;
                if (!count && selectedCategory !== cat) return '';
                return `<button type="button" class="pf-chip" data-pf-cat="${esc(cat)}" aria-pressed="${selectedCategory === cat}">${esc(cat)}（${count}）</button>`;
              }).join('')}
            </div>
            <input class="pf-search" id="pf-work-search" type="search" placeholder="搜索作品名称、成果或技术栈" value="${esc(searchQuery)}">
          </div>
          <div class="pf-works-grid">
            ${filteredWorks.map(renderWorkCard).join('') || '<p class="empty">没有匹配的作品条目，请清除筛选或添加新作品。</p>'}
          </div>
        </section>
      </section>
    `;

    const editBioBtn = body.querySelector('#pf-edit-bio');
    if (editBioBtn) editBioBtn.onclick = openBioDialog;
    const addExpBtn = body.querySelector('#pf-add-exp');
    if (addExpBtn) addExpBtn.onclick = () => openExpDialog(null);
    const gotoWorks = body.querySelector('#pf-goto-works');
    if (gotoWorks) gotoWorks.onclick = () => {
      root.querySelector('[data-portfolio-tab="works"]')?.click();
      window.scrollTo({ top: 0, behavior: 'instant' });
    };

    body.querySelectorAll('[data-pf-cat]').forEach(btn => {
      btn.onclick = () => { selectedCategory = btn.dataset.pfCat; renderPortfolio(); };
    });
    const searchInput = body.querySelector('#pf-work-search');
    if (searchInput) {
      searchInput.oninput = e => {
        searchQuery = e.target.value;
        renderPortfolio();
        const next = document.getElementById('pf-work-search');
        if (next) { next.focus(); next.setSelectionRange(searchQuery.length, searchQuery.length); }
      };
    }
  }

  document.addEventListener('click', event => {
    const closeId = event.target.closest('[data-pf-close]')?.dataset.pfClose;
    if (closeId) { document.getElementById(closeId)?.close(); return; }
    const expId = event.target.closest('[data-pf-edit-exp]')?.dataset.pfEditExp;
    if (expId) { openExpDialog(expId); return; }
    const workId = event.target.closest('[data-pf-edit-work]')?.dataset.pfEditWork;
    if (workId) { openWorkDialog(workId); return; }
  });

  document.querySelector('.nav[data-view="portfolio"]')?.addEventListener('click', renderPortfolio);
  document.addEventListener('workspace-loaded', renderPortfolio);
  renderPortfolio();
})();
