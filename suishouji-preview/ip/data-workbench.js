/* Data-only composition; retains referencePosts and existing resource persistence. */
(() => {
  const utils = DataWorkbenchUtils;
  titles.data = ['爆款素材榜','抓取并分类可复刻 AI 爆款视频（默认隐藏暂不可做的短剧/漫剧），选好后先放入待加工库或直接放入剧本加工厂。'];
  if (!$('#data').hidden) {$('#page-title').textContent=titles.data[0];$('#page-subtitle').textContent=titles.data[1];}
  const root = $('#data');
  // Remove static screenshot-derived placeholders; no observed account is prefilled.
  root.querySelectorAll(':scope > .panel, :scope > .notice').forEach(node => {
    if (node !== referencePanel && node !== resourcePanel && node !== collectionPanel) node.remove();
  });
  const navigation = document.createElement('nav');
  navigation.className = 'data-tabs';
  navigation.setAttribute('aria-label', '爆款素材二级导航');
  navigation.innerHTML = [['materials','系统抓取爆款'],['accounts','对标账号库'],['user-sent','我发给你的爆款']].map(([key,label]) => `<button type="button" class="data-tab" data-data-tab="${key}" aria-controls="data-${key}">${label}</button>`).join('');
  const materialsPage = document.createElement('div');
  materialsPage.id = 'data-materials';
  const userSentPage = document.createElement('div');
  userSentPage.id = 'data-user-sent';
  const accountsPage = document.createElement('div');
  accountsPage.id = 'data-accounts';
  accountsPage.hidden = true;
  accountsPage.innerHTML = `<div class="panel"><div class="panel-head"><div><h2>对标账号库</h2><p>聚合云端真实 AI 博主，按标签分类、抓取时间与点赞筛选排序，直接查看高赞代表视频或查看该账号全部收录视频。</p></div><button class="primary" id="data-account-add">添加对标账号</button></div><div class="data-filters"><label>搜索账号或视频<input id="data-account-search" type="search" placeholder="博主名、分类标签或视频标题"></label><label>平台<select id="data-account-platform-filter"><option value="">全部平台</option><option>抖音</option><option>小红书</option><option>视频号</option><option>其他</option></select></label><label>标签分类<select id="data-account-category-filter"><option value="">全部分类</option></select></label><label>累计点赞<select id="data-account-min-likes"><option value="0">全部点赞</option><option value="10000">1万+ 赞</option><option value="100000">10万+ 赞</option><option value="500000">50万+ 赞</option></select></label><label>排序<select id="data-account-sort"><option value="likes">按点赞最高</option><option value="scraped">按抓取时间最新</option><option value="posts">按收录视频最多</option></select></label></div><div id="data-cloud-creators-summary" role="status" style="margin:6px 0 8px;font-weight:600;color:#14532d;">正在加载云端 AI 对标账号榜…</div><div id="data-cloud-creators-list" class="list" style="margin-bottom:18px;"></div><div id="data-account-summary" role="status"></div><div id="data-account-list" class="list"></div></div>`;
  const postsPage = document.createElement('div'); postsPage.id = 'data-posts'; postsPage.hidden = true;
  const sourcesPage = document.createElement('div'); sourcesPage.id = 'data-sources'; sourcesPage.hidden = true;
  sourcesPage.innerHTML = `<div class="panel"><div class="panel-head"><div><h2>采集服务</h2><p>手动作品资料可直接使用；自动采集需完成服务配置与费用授权。</p></div><button class="secondary" id="data-status-refresh">检查接入状态</button></div><p id="data-service-status" role="status">尚未检查接入状态，不会自动调用采集接口。</p></div>`;
  root.prepend(navigation, materialsPage, userSentPage, accountsPage, postsPage, sourcesPage);
  postsPage.append(referencePanel);
  sourcesPage.append(collectionPanel, resourcePanel);
  $('#collect-form').addEventListener('submit', event => {event.preventDefault();event.stopImmediatePropagation();toast('采集待配置与费用授权');}, true);
  collectionPanel.querySelector('button[type="submit"]').disabled = true;
  collectionPanel.querySelector('button[type="submit"]').textContent = '采集待授权';
  $('#collect-result').textContent = '尚未执行采集。完成服务配置和调用费用授权后，再开放实际采集。';

  const USER_SENT_KEY = 'suishouji_user_sent_benchmarks_v1';
  const DEFAULT_USER_SENT = [
    {
      id: 'feishu-laomao-01',
      platform: '抖音',
      mediaType: '视频',
      durationText: '0:23',
      likes: 86000,
      author: '添乱的老耄（飞书发来）',
      title: '拟人双猫厨房拌面反转对话 · 粤语萌宠 1:1 对标',
      url: 'https://v.douyin.com/uRIXQ1efrpU/',
      coverUrl: '/ip/frames/feishulaomao01.webp',
      linkedVideoId: 'vid-20261209-03',
      category: '萌宠粤语',
      sentDate: '2026-12-08',
      note: '双猫同框反转冲突，高潮前置钩子，适合粤语双角色独立配音 1:1 复刻'
    },
    {
      id: 'feishu-bigao-02',
      platform: '抖音',
      mediaType: '视频',
      durationText: '2:49',
      likes: 112000,
      author: '比高（飞书发来）',
      title: '暗黑金高质感画中画拆解 · 个人 IP 节奏对标',
      url: 'https://www.douyin.com/video/7716733857524993306',
      coverUrl: '/ip/frames/feishubigao02.webp',
      linkedVideoId: 'vid-20261208-62',
      category: '个人IP',
      sentDate: '2026-12-08',
      note: '分屏/景别切换 + 强视觉层次 + 节奏卡点，拒绝静态单一模板'
    },
    {
      id: 'feishu-xinlengleng-03',
      platform: '抖音',
      mediaType: '视频',
      durationText: '0:30',
      likes: 169000,
      author: '心冷冷（飞书发来）',
      title: '情绪反转与强节奏卡点对标视频',
      url: 'https://v.douyin.com/KBaZLmAl1Z4/',
      coverUrl: '/ip/frames/feishuxinlengleng03.webp',
      category: '个人IP',
      sentDate: '2026-12-08',
      note: '昨日飞书发来链接，强卡点镜头切换与情绪张力'
    },
    {
      id: 'feishu-jinxu-04',
      platform: '抖音',
      mediaType: '视频',
      durationText: '0:15',
      likes: 334000,
      author: '烬序（飞书发来）',
      title: '高质感画面构图与动态运镜对标视频',
      url: 'https://v.douyin.com/DyajGy4Syys/',
      coverUrl: '/ip/frames/feishujinxu04.webp',
      category: '个人IP',
      sentDate: '2026-12-08',
      note: '昨日飞书发来链接，高质感动态画面与分镜转场'
    },
    {
      id: 'feishu-skills-05',
      platform: '抖音',
      mediaType: '图文',
      durationText: '图文',
      likes: 5587,
      author: '飞书发来对标 · 技能表单',
      title: '结构化技能表单高节奏口播拆解',
      url: 'https://v.douyin.com/TeiQ6kuq-6s/',
      coverUrl: '/ip/frames/feishuskills05.webp',
      category: '个人IP',
      sentDate: '2026-12-08',
      note: '昨日飞书发来链接，清晰结构化信息流 + 画面分割'
    },
    {
      id: 'feishu-workflow-06',
      platform: '抖音',
      mediaType: '图文',
      durationText: '图文',
      likes: 17100,
      author: '飞书发来对标 · 学这个',
      title: 'AI 高质感工作流与分屏动态呈现对标',
      url: 'https://v.douyin.com/JVH698m2Dms/',
      coverUrl: '/ip/frames/feishuworkflow06.webp',
      category: '个人IP',
      sentDate: '2026-12-08',
      note: '昨日飞书发来链接，分屏动效 + 动态画面节奏参考'
    }
  ];

  const DEFAULT_USER_SENT_MAP = new Map(DEFAULT_USER_SENT.map(x => [x.id, x]));

  function toBenchCoverUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (globalThis.ProcessingUtils?.toProxyCoverUrl) return globalThis.ProcessingUtils.toProxyCoverUrl(s);
    if (s.startsWith('/') || s.startsWith('data:') || s.startsWith('blob:')) return s;
    if (/\.heic(?:$|\?)|\.heif(?:$|\?)|format=heic|tplv-dy-resize/i.test(s)) {
      return `https://wsrv.nl/?url=${encodeURIComponent(s)}&output=webp&w=540&q=80`;
    }
    return `/api/media/cover-proxy?url=${encodeURIComponent(s)}`;
  }

  function loadUserSentItems() {
    try {
      const raw = JSON.parse(localStorage.getItem(USER_SENT_KEY) || '[]');
      if (Array.isArray(raw) && raw.length) {
        const merged = raw.map(item => {
          const def = item?.id ? DEFAULT_USER_SENT_MAP.get(item.id) : null;
          if (!def) return item;
          const fixedUrl = (item.id === 'feishu-bigao-02' && String(item.url || '').includes('7716212854219083362')) ? def.url : (item.url || def.url);
          return {
            ...def,
            ...item,
            url: fixedUrl,
            coverUrl: item.coverUrl || def.coverUrl,
            mediaType: item.mediaType || def.mediaType,
            durationText: item.durationText || def.durationText,
            likes: Number.isFinite(Number(item.likes)) && Number(item.likes) > 0 ? Number(item.likes) : def.likes,
            linkedVideoId: item.linkedVideoId || def.linkedVideoId || ''
          };
        });
        const seen = new Set(merged.map(x => x.id));
        return [...merged, ...DEFAULT_USER_SENT.filter(x => !seen.has(x.id))];
      }
    } catch { /* ignore */ }
    return [...DEFAULT_USER_SENT];
  }

  function saveUserSentItems(list) {
    try { localStorage.setItem(USER_SENT_KEY, JSON.stringify(list)); } catch { /* ignore */ }
  }
  globalThis.UserSentBenchmarks = loadUserSentItems;

  function openUserSentPreview(item) {
    if (globalThis.ProcessingCenter?.openBenchmarkPreview) {
      globalThis.ProcessingCenter.openBenchmarkPreview({
        id: item.id,
        platform: item.platform || '抖音',
        mediaType: item.mediaType || '视频',
        durationText: item.durationText || '',
        author: item.author || '飞书发来',
        title: item.title || '',
        sourceUrl: item.url || '',
        coverUrl: item.coverUrl || '',
        likes: item.likes || 0,
        publishDate: item.sentDate || '',
        businessCategory: item.category || '对标爆款',
        note: item.note || '',
        linkedVideoId: item.linkedVideoId || '',
        onEnqueue: (queueStatus, targetFactory, embedOverride) => {
          if (globalThis.ProcessingCenter?.enqueueFromCapture) {
            const tf = targetFactory || (queueStatus === 'processing' ? 'script' : 'backlog');
            const embedHiCreator = typeof embedOverride === 'boolean'
              ? embedOverride
              : Boolean(globalThis.ProcessingCenter?.getDefaultEmbedHiCreator?.());
            void globalThis.ProcessingCenter.enqueueFromCapture({
              title: item.title,
              sourceUrl: item.url,
              sourceCoverUrl: item.coverUrl || '',
              sourceLikes: item.likes || null,
              sourcePlatform: item.platform || '抖音',
              sourceAuthor: item.author || '飞书发来',
              embedHiCreator,
              stepNote: '来自「我发给你的爆款」'
            }, { targetFactory: tf, autoStart: tf !== 'backlog' });
          }
        }
      });
      return;
    }
    if (item.url) window.open(item.url, '_blank', 'noopener,noreferrer');
  }

  function renderUserSent() {
    const items = loadUserSentItems();
    const landscapeGuard = `if(this.naturalWidth>this.naturalHeight*1.05){this.classList.add('is-landscape');if(this.parentElement)this.parentElement.classList.add('is-landscape');}`;
    userSentPage.innerHTML = `
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>我发给你的爆款（${items.length}）</h2>
            <p>集中收纳飞书发来的全部对标爆款（9:16 实图封面 + 全量预览 + 一键放入待加工库或剧本加工厂）。</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="secondary pb-hc-toggle ${globalThis.ProcessingCenter?.getDefaultEmbedHiCreator?.() ? 'is-on' : 'is-off'}" id="us-hc-default-toggle" aria-pressed="${globalThis.ProcessingCenter?.getDefaultEmbedHiCreator?.() ? 'true' : 'false'}">${globalThis.ProcessingCenter?.getDefaultEmbedHiCreator?.() ? '🏷️ 待入库：嵌入 hiCreator' : '🚫 待入库：不嵌入 hiCreator'}</button>
            <button type="button" class="primary" id="us-add-toggle">+ 粘贴新爆款链接</button>
          </div>
        </div>
        <form id="us-add-form" class="us-add-form" hidden>
          <input id="us-in-title" required maxlength="120" placeholder="爆款标题（例如：粤语双猫对话对标）">
          <input id="us-in-url" type="url" required maxlength="500" placeholder="粘贴抖音 / 小红书链接 https://...">
          <input id="us-in-cover" type="url" maxlength="1000" placeholder="封面图链接（可选）">
          <select id="us-in-type"><option value="视频">视频</option><option value="图文">图文</option></select>
          <select id="us-in-cat"><option value="个人IP">个人IP</option><option value="萌宠粤语">萌宠粤语</option><option value="其他爆款">其他爆款</option></select>
          <button type="submit" class="primary">保存到此板块</button>
        </form>
        <div class="matrix-cards">
          ${items.map((item, idx) => {
            const coverSrc = toBenchCoverUrl(item.coverUrl);
            const isGraphic = item.mediaType === '图文';
            const typeLabel = isGraphic ? '图文' : '▶ 视频';
            const code = `#${String(idx + 1).padStart(2, '0')}`;
            const likesLabel = item.likes ? `♥ ${fmtLikesShort(item.likes)}` : '';
            const thumbInner = coverSrc
              ? `<img loading="lazy" decoding="async" src="${esc(coverSrc)}" alt="${esc(item.title)}" referrerpolicy="no-referrer" onload="${landscapeGuard}" onerror="this.style.display='none';this.nextElementSibling.hidden=false;"><div class="matrix-thumb-fallback" hidden><strong>${esc(item.category || '对标爆款')}</strong><span>${esc(item.author || '飞书发来')}</span></div>`
              : `<div class="matrix-thumb-fallback"><strong>${esc(item.category || '对标爆款')}</strong><span>${esc(item.author || '飞书发来')}</span></div>`;
            return `
            <article class="matrix-card">
              <button type="button" class="matrix-thumb" data-us-preview="${esc(item.id)}" aria-label="预览对标：${esc(item.title)}">
                ${thumbInner}
                <span class="us-badge-index">${esc(code)} · ${esc(item.platform || '抖音')}</span>
                <span class="us-badge-type ${isGraphic ? 'is-graphic' : ''}">${esc(typeLabel)}</span>
                ${!coverSrc ? '<span class="us-badge-nocover">待补封面</span>' : ''}
                ${(item.durationText || likesLabel) ? `<span class="us-badge-bottom">${item.durationText ? esc(item.durationText) : ''}${item.durationText && likesLabel ? ' · ' : ''}${esc(likesLabel)}</span>` : ''}
                ${!isGraphic ? '<span class="us-badge-play" aria-hidden="true">▶</span>' : ''}
              </button>
              <div class="matrix-card-body">
                <div class="matrix-meta-line">
                  <small class="matrix-source">${esc(item.author || '飞书发来')}</small>
                  <span class="us-cat-chip">${esc(item.category || '个人IP')}</span>
                </div>
                <h4 class="row-title">${esc(item.title)}</h4>
                <small class="matrix-note">${esc(item.note || '')}</small>
                <div class="row-actions">
                  <a class="secondary" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">看原作</a>
                  <button type="button" class="secondary" data-us-backlog="${esc(item.id)}">+ 待加工库</button>
                  <button type="button" class="primary" data-us-send="${esc(item.id)}">放入剧本加工</button>
                </div>
              </div>
            </article>
            `;
          }).join('')}
        </div>
      </section>
    `;
    const toggleBtn = userSentPage.querySelector('#us-add-toggle');
    const hcDefaultBtn = userSentPage.querySelector('#us-hc-default-toggle');
    if (hcDefaultBtn) {
      hcDefaultBtn.onclick = () => {
        const cur = Boolean(globalThis.ProcessingCenter?.getDefaultEmbedHiCreator?.());
        const next = !cur;
        globalThis.ProcessingCenter?.setDefaultEmbedHiCreator?.(next);
        hcDefaultBtn.classList.toggle('is-on', next);
        hcDefaultBtn.classList.toggle('is-off', !next);
        hcDefaultBtn.setAttribute('aria-pressed', String(next));
        hcDefaultBtn.textContent = next ? '🏷️ 待入库：嵌入 hiCreator' : '🚫 待入库：不嵌入 hiCreator';
      };
    }
    const form = userSentPage.querySelector('#us-add-form');
    toggleBtn.onclick = () => { form.hidden = !form.hidden; };
    form.onsubmit = event => {
      event.preventDefault();
      const title = form.querySelector('#us-in-title').value.trim();
      const url = utils.safeURL(form.querySelector('#us-in-url').value);
      const rawCover = form.querySelector('#us-in-cover')?.value.trim() || '';
      const coverUrl = rawCover ? (utils.safeURL(rawCover) || '') : '';
      const mediaType = form.querySelector('#us-in-type')?.value || '视频';
      const category = form.querySelector('#us-in-cat').value;
      if (!title || !url) return toast('请填写标题与有效链接');
      const next = [{ id: 'us-' + Date.now().toString(36), platform: url.includes('xiaohongshu') ? '小红书' : '抖音', mediaType, durationText: mediaType === '图文' ? '图文' : '', likes: 0, author: '飞书发来', title, url, coverUrl, category, sentDate: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10), note: '手动添加的对标爆款' }, ...loadUserSentItems()];
      saveUserSentItems(next);
      renderUserSent();
      toast('已添加到「我发给你的爆款」');
    };
    userSentPage.querySelectorAll('[data-us-preview]').forEach(btn => {
      btn.onclick = () => {
        const item = loadUserSentItems().find(x => x.id === btn.dataset.usPreview);
        if (item) openUserSentPreview(item);
      };
    });
    userSentPage.querySelectorAll('[data-us-backlog]').forEach(btn => {
      btn.onclick = () => {
        const item = loadUserSentItems().find(x => x.id === btn.dataset.usBacklog);
        if (item && globalThis.ProcessingCenter?.enqueueFromCapture) {
          void globalThis.ProcessingCenter.enqueueFromCapture({
            title: item.title,
            sourceUrl: item.url,
            sourceCoverUrl: item.coverUrl || '',
            sourceLikes: item.likes || null,
            sourcePlatform: item.platform || '抖音',
            sourceAuthor: item.author || '飞书发来',
            embedHiCreator: Boolean(globalThis.ProcessingCenter?.getDefaultEmbedHiCreator?.()),
            stepNote: '来自「我发给你的爆款」'
          }, { targetFactory: 'backlog', autoStart: false });
        }
      };
    });
    userSentPage.querySelectorAll('[data-us-send]').forEach(btn => {
      btn.onclick = () => {
        const item = loadUserSentItems().find(x => x.id === btn.dataset.usSend);
        if (item && globalThis.ProcessingCenter?.enqueueFromCapture) {
          void globalThis.ProcessingCenter.enqueueFromCapture({
            title: item.title,
            sourceUrl: item.url,
            sourceCoverUrl: item.coverUrl || '',
            sourceLikes: item.likes || null,
            sourcePlatform: item.platform || '抖音',
            sourceAuthor: item.author || '飞书发来',
            embedHiCreator: Boolean(globalThis.ProcessingCenter?.getDefaultEmbedHiCreator?.()),
            stepNote: '来自「我发给你的爆款」'
          }, { targetFactory: 'script', autoStart: true });
        }
      };
    });
  }

  const panels = {materials:materialsPage,'user-sent':userSentPage,accounts:accountsPage,posts:postsPage,sources:sourcesPage};
  let materialsMounted = false;
  function mountMaterialsView() {
    if (!materialsMounted) {
      materialsMounted = true;
      materialsPage.innerHTML = `<div id="data-benchmark-pool-mount"></div>`;
    }
    const poolHost = materialsPage.querySelector('#data-benchmark-pool-mount');
    if (poolHost && globalThis.ProcessingCenter?.mountBenchmarkPool) {
      globalThis.ProcessingCenter.mountBenchmarkPool(poolHost);
    }
  }
  function selectTab(tab) {
    if (!Object.hasOwn(panels,tab)) tab = 'materials';
    if (tab === 'materials' && !root.hidden) {
      mountMaterialsView();
    }
    if (tab === 'user-sent') renderUserSent();
    for (const [key,page] of Object.entries(panels)) page.hidden = key !== tab;
    navigation.querySelectorAll('button').forEach(button => {
      if (button.dataset.dataTab === tab) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });

    if (tab === 'accounts') renderAccounts();
    if (tab === 'posts') renderReferences();
  }
  navigation.onclick = event => {const tab = event.target.closest('[data-data-tab]')?.dataset.dataTab;if(tab)selectTab(tab);};
  const accountDialog = document.createElement('dialog');
  accountDialog.id = 'data-account-dialog';
  accountDialog.innerHTML = `<form id="data-account-form"><div class="dialog-head"><h2 id="data-account-heading">添加对标账号</h2><button type="button" class="close" id="data-account-close" aria-label="关闭">×</button></div><label>账号名称<input id="data-account-name" required maxlength="200"></label><label>平台<select id="data-account-platform"><option>抖音</option><option>小红书</option><option>视频号</option><option>其他</option></select></label><label>真实主页链接<input id="data-account-url" type="url" required maxlength="1000" placeholder="https://..."></label><label>研究方向<textarea id="data-account-focus" maxlength="500" rows="3" placeholder="记录关注的内容方向"></textarea></label><button type="submit" class="primary">保存对标账号</button></form>`;
  document.body.append(accountDialog);
  let editingAccountId = null;
  function openAccount(account) {
    editingAccountId = account?.id || null;
    $('#data-account-form').reset();
    $('#data-account-heading').textContent = account ? '编辑对标账号' : '添加对标账号';
    $('#data-account-name').value = account?.name || '';
    $('#data-account-platform').value = account?.platform || '抖音';
    $('#data-account-url').value = account?.purpose || '';
    $('#data-account-focus').value = account?.focus || '';
    accountDialog.showModal();
  }
  $('#data-account-add').onclick = () => openAccount();
  $('#data-account-close').onclick = () => accountDialog.close();
  $('#data-account-form').onsubmit = event => {
    event.preventDefault();
    const name = $('#data-account-name').value.trim(), url = utils.safeURL($('#data-account-url').value);
    if (!name || !url) return toast('请填写账号名称及不含凭据的 HTTP(S) 主页链接');
    const platform = $('#data-account-platform').value;
    if (utils.referenceAccounts(state.resources).some(x => x.id !== editingAccountId && x.platform === platform && (x.purpose === url || x.name === name))) return toast('该平台已有同名账号或相同主页，请编辑已有账号');
    const existing = state.resources.find(x => x.id === editingAccountId);
    const record = {type:'对标账号',name,platform,purpose:url,focus:$('#data-account-focus').value.trim(),status:'手动记录',updatedAt:new Date().toISOString()};
    if (existing) {
      // Keep the manual works linked when a saved display name/platform changes.
      for (const post of state.referencePosts) if (post.account === existing.name && post.platform === existing.platform) {post.account = name;post.platform = platform;}
      Object.assign(existing,record);
    } else state.resources.push({id:id(),...record});
    save(); renderAccounts(); renderReferences(); accountDialog.close(); toast('对标账号已保存');
  };
  let cloudCreatorsCache = { loaded: false, total: 0, categories: [], items: [] };
  async function loadCloudCreators() {
    try {
      const qs = new URLSearchParams({ limit: '120', sort: $('#data-account-sort')?.value || 'likes' });
      const query = $('#data-account-search')?.value.trim() || '';
      const platform = $('#data-account-platform-filter')?.value || '';
      const category = $('#data-account-category-filter')?.value || '';
      const minLikes = Number($('#data-account-min-likes')?.value || 0) || 0;
      if (query) qs.set('q', query);
      if (platform) qs.set('platform', platform);
      if (category) qs.set('category', category);
      if (minLikes > 0) qs.set('minLikes', String(minLikes));
      const res = await fetch('/api/benchmarks/creators?' + qs.toString(), { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      cloudCreatorsCache = {
        loaded: true,
        total: Number(data.total || 0),
        categories: Array.isArray(data.categories) ? data.categories : cloudCreatorsCache.categories,
        items: Array.isArray(data.items) ? data.items : []
      };
      const catSelect = $('#data-account-category-filter');
      if (catSelect && cloudCreatorsCache.categories.length) {
        const cur = catSelect.value;
        catSelect.innerHTML = '<option value="">全部分类</option>' + cloudCreatorsCache.categories.map(c => `<option value="${esc(c.name)}">${esc(c.name)} (${esc(String(c.count))})</option>`).join('');
        catSelect.value = cur;
      }
      renderAccounts();
    } catch { /* ignore offline */ }
  }
  function fmtLikesShort(n) {
    const v = Number(n || 0);
    if (v >= 10000) return `${(v / 10000).toFixed(1)}万`;
    return String(v);
  }
  function renderAccounts() {
    const query = $('#data-account-search').value.trim().toLocaleLowerCase();
    const platform = $('#data-account-platform-filter').value;
    const category = $('#data-account-category-filter')?.value || '';
    const minLikes = Number($('#data-account-min-likes')?.value || 0) || 0;
    const sortMode = $('#data-account-sort')?.value || 'likes';
    const cloudRows = cloudCreatorsCache.items
      .filter(c => (!platform || c.platform === platform)
        && (!category || (Array.isArray(c.categories) && c.categories.includes(category)) || c.category === category)
        && (!minLikes || Number(c.totalLikes || 0) >= minLikes)
        && (!query || [c.author, c.platform, c.category, ...(c.categories || []), c.sampleTitle, ...(c.topVideos || []).map(v => v.title)].some(v => String(v || '').toLocaleLowerCase().includes(query))))
      .slice()
      .sort((a, b) => {
        if (sortMode === 'scraped') return String(b.latestScrapedAt || b.latestDate || '').localeCompare(String(a.latestScrapedAt || a.latestDate || '')) || (Number(b.totalLikes || 0) - Number(a.totalLikes || 0));
        if (sortMode === 'posts') return (Number(b.postCount || 0) - Number(a.postCount || 0)) || (Number(b.totalLikes || 0) - Number(a.totalLikes || 0));
        return (Number(b.totalLikes || 0) - Number(a.totalLikes || 0)) || (Number(b.postCount || 0) - Number(a.postCount || 0));
      });
    const cloudSummaryEl = $('#data-cloud-creators-summary');
    const cloudListEl = $('#data-cloud-creators-list');
    const creatorVideoById = new Map();
    if (cloudSummaryEl && cloudListEl) {
      const sortLabel = sortMode === 'scraped' ? '按抓取时间最新' : sortMode === 'posts' ? '按收录视频最多' : '按累计点赞最高';
      const landscapeGuard = `if(this.naturalWidth>this.naturalHeight*1.05){this.classList.add('is-landscape');if(this.parentElement)this.parentElement.classList.add('is-landscape');}`;
      cloudSummaryEl.textContent = cloudCreatorsCache.loaded
        ? `☁️ 云端 AI 对标账号库：显示 ${cloudRows.length} / 共 ${cloudCreatorsCache.total} 位真实 AI 博主（${sortLabel}）`
        : '☁️ 正在同步云端 AI 对标账号榜…';
      cloudListEl.innerHTML = cloudRows.slice(0, 60).map((c, idx) => {
        const cats = (Array.isArray(c.categories) && c.categories.length ? c.categories : [c.category || 'AI博主']).slice(0, 4);
        const topVids = Array.isArray(c.topVideos) && c.topVideos.length
          ? c.topVideos
          : (c.sampleTitle ? [{ id: c.sampleId, title: c.sampleTitle, likes: c.maxLikes, publishDate: c.latestDate, updatedAt: c.latestScrapedAt, sourceUrl: c.sampleUrl, coverUrl: c.sampleCover }] : []);
        const latestStr = String(c.latestScrapedAt || c.latestDate || '').slice(0, 16).replace('T', ' ');
        const leadVid = topVids[0] || { id: c.sampleId, title: c.sampleTitle, likes: c.maxLikes, sourceUrl: c.sampleUrl, coverUrl: c.sampleCover };
        const leadCover = toBenchCoverUrl(c.sampleCover || leadVid?.coverUrl || '');
        const leadKey = leadVid?.id || `creator-${idx}`;
        creatorVideoById.set(leadKey, { ...leadVid, id: leadVid?.id || '', author: c.author, platform: c.platform || '抖音', businessCategory: c.category || cats[0] || 'AI博主' });
        const leadThumb = leadCover
          ? `<img loading="lazy" decoding="async" src="${esc(leadCover)}" alt="${esc(c.author)}" referrerpolicy="no-referrer" onload="${landscapeGuard}" onerror="this.style.display='none';this.nextElementSibling.hidden=false;"><div class="creator-cover-fallback" hidden><strong>@${esc(c.author)}</strong><span>${esc(c.category || 'AI博主')}</span></div>`
          : `<div class="creator-cover-fallback"><strong>@${esc(c.author)}</strong><span>${esc(c.category || 'AI博主')}</span></div>`;
        return `<article class="row creator-rich-card">
          <button type="button" class="creator-lead-thumb" data-cloud-preview="${esc(leadKey)}" aria-label="预览 ${esc(c.author)} 代表作">
            ${leadThumb}
            <span class="us-badge-index">#${idx + 1}</span>
            <span class="us-badge-type">▶ 代表作</span>
            ${c.maxLikes ? `<span class="us-badge-bottom">♥ ${esc(fmtLikesShort(c.maxLikes))}</span>` : ''}
          </button>
          <div class="creator-rich-main">
            <div class="row-title">${esc(c.author)} ${cats.map(cat => `<span class="badge" style="margin-left:6px;font-size:11px;">${esc(cat)}</span>`).join('')}</div>
            <small>${esc(c.platform || '抖音')} · 收录 <b>${esc(String(c.postCount || 0))}</b> 条视频 · 累计 ${esc(fmtLikesShort(c.totalLikes))} 赞（最高 ${esc(fmtLikesShort(c.maxLikes))} 赞）${latestStr ? ` · 最新抓取/发布 ${esc(latestStr)}` : ''}</small>
            ${topVids.length ? `<div class="creator-top-grid">${topVids.map((v, vIdx) => {
              const vKey = v.id || `creator-${idx}-${vIdx}`;
              creatorVideoById.set(vKey, { ...v, author: c.author, platform: c.platform || '抖音', businessCategory: v.category || c.category || 'AI博主' });
              const vCover = toBenchCoverUrl(v.coverUrl || c.sampleCover || '');
              return `<div class="creator-top-item">
                <button type="button" class="creator-mini-thumb" data-cloud-preview="${esc(vKey)}" aria-label="预览：${esc(v.title || '代表视频')}">
                  ${vCover ? `<img loading="lazy" decoding="async" src="${esc(vCover)}" alt="${esc(v.title || '代表视频')}" referrerpolicy="no-referrer" onload="${landscapeGuard}" onerror="this.style.display='none';">` : ''}
                  <span class="creator-mini-play">▶</span>
                </button>
                <div class="creator-mini-info">
                  <div class="creator-mini-title" title="${esc(v.title || '代表视频')}">${utils.safeURL(v.sourceUrl) ? `<a href="${esc(utils.safeURL(v.sourceUrl))}" target="_blank" rel="noopener noreferrer">${esc(v.title || '代表视频')}</a>` : esc(v.title || '代表视频')}</div>
                  <div class="creator-mini-meta">
                    <span>♥ ${esc(fmtLikesShort(v.likes))} · ${esc(String(v.updatedAt || v.publishDate || '').slice(0, 10) || '近期')}</span>
                    ${v.id ? `<button type="button" class="secondary creator-mini-enqueue" data-cloud-enqueue="${esc(v.id)}">+ 放入待加工库</button>` : ''}
                  </div>
                </div>
              </div>`;
            }).join('')}</div>` : ''}
          </div>
          <div class="row-actions">
            <button type="button" class="primary" data-cloud-view-videos="${esc(c.author)}">查看全部 ${esc(String(c.postCount || 0))} 条视频</button>
            <button type="button" class="secondary" data-cloud-save="${esc(c.platform)}::${esc(c.author)}">⭐ 收藏为我的对标</button>
          </div>
        </article>`;
      }).join('') || (cloudCreatorsCache.loaded ? '<div class="empty">当前筛选条件下暂无云端 AI 博主</div>' : '');
      cloudListEl._creatorVideoById = creatorVideoById;
    }
    const rows = utils.referenceAccounts(state.resources).filter(x => (!platform || x.platform === platform) && [x.name,x.platform,x.focus].some(v => String(v || '').toLocaleLowerCase().includes(query)));
    $('#data-account-summary').textContent = `⭐ 已收藏手动对标账号：显示 ${rows.length} / ${utils.referenceAccounts(state.resources).length} 个`;
    $('#data-account-list').innerHTML = rows.map(x => `<article class="row"><div><div class="row-title">${esc(x.name)}</div><small>${esc(x.platform || '未填平台')} · ${utils.postCount(state.referencePosts,x)} 条作品 · 手动记录</small><p>${esc(x.focus || '尚未填写研究方向')}</p>${utils.safeURL(x.purpose) ? `<a href="${esc(utils.safeURL(x.purpose))}" target="_blank" rel="noopener noreferrer">查看主页</a>` : '<small>主页链接需重新填写</small>'}</div><div class="row-actions"><button class="secondary" data-data-posts="${esc(x.id)}">查看作品</button><button class="secondary" data-data-edit="${esc(x.id)}">编辑</button><button class="secondary" data-data-delete="${esc(x.id)}">删除</button></div></article>`).join('') || '<div class="empty">暂无手动收藏对标账号<small>可点击上方「⭐ 收藏为我的对标」或「添加对标账号」</small></div>';
  }
  void loadCloudCreators();
  let creatorSearchTimer = null;
  $('#data-account-search').oninput = () => {
    renderAccounts();
    clearTimeout(creatorSearchTimer);
    creatorSearchTimer = setTimeout(() => void loadCloudCreators(), 240);
  };
  $('#data-account-platform-filter').onchange = () => { renderAccounts(); void loadCloudCreators(); };
  $('#data-account-category-filter').onchange = () => { renderAccounts(); void loadCloudCreators(); };
  $('#data-account-min-likes').onchange = () => { renderAccounts(); void loadCloudCreators(); };
  $('#data-account-sort').onchange = () => { renderAccounts(); void loadCloudCreators(); };
  accountsPage.addEventListener('click', async event => {
    const button = event.target.closest('button');if (!button) return;
    if (button.dataset.cloudPreview) {
      const vid = $('#data-cloud-creators-list')?._creatorVideoById?.get(button.dataset.cloudPreview);
      if (vid && globalThis.ProcessingCenter?.openBenchmarkPreview) {
        globalThis.ProcessingCenter.openBenchmarkPreview(vid);
      } else if (vid?.sourceUrl) {
        window.open(vid.sourceUrl, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    if (button.dataset.cloudViewVideos) {
      const targetAuthor = button.dataset.cloudViewVideos;
      selectTab('materials');
      globalThis.ProcessingCenter?.filterBenchmarkByAuthor?.(targetAuthor);
      return;
    }
    if (button.dataset.cloudEnqueue) {
      button.disabled = true;
      try {
        const embedHiCreator = Boolean(globalThis.ProcessingCenter?.getDefaultEmbedHiCreator?.());
        const res = await fetch('/api/benchmarks/enqueue', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-workspace-id': globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001' }, body: JSON.stringify({ ids: [button.dataset.cloudEnqueue], targetFactory: 'backlog', queueStatus: 'queued', embedHiCreator }) });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const enqData = await res.json().catch(() => ({}));
        if (enqData?.skipped && !enqData?.enqueued && Array.isArray(enqData.existingLocations) && enqData.existingLocations[0]) {
          toast(`该素材已在「${enqData.existingLocations[0].location}」`);
          button.textContent = `✓ 已在${enqData.existingLocations[0].location}`;
        } else {
          toast('已放入待加工库');
          button.textContent = '✓ 已入待加工库';
        }
        void globalThis.ProcessingCenter?.reload?.();
      } catch {
        button.disabled = false;
        toast('送入待加工失败，请稍后重试');
      }
      return;
    }
    if (button.dataset.cloudSave) {
      const [plat, authorName] = button.dataset.cloudSave.split('::');
      const hit = cloudCreatorsCache.items.find(c => c.platform === plat && c.author === authorName);
      if (hit && !utils.referenceAccounts(state.resources).some(x => x.platform === hit.platform && x.name === hit.author)) {
        state.resources.push({ id: id(), type: '对标账号', name: hit.author, platform: hit.platform, purpose: hit.sampleUrl || '', focus: `${hit.category || 'AI博主'} · 收录 ${hit.postCount} 条 / 累计 ${fmtLikesShort(hit.totalLikes)} 赞`, status: '云端收藏', updatedAt: new Date().toISOString() });
        save(); renderAccounts(); renderReferences(); toast(`已收藏对标账号：${hit.author}`);
      } else {
        toast('该账号已在收藏列表中');
      }
      return;
    }
    const key = button.dataset.dataEdit || button.dataset.dataDelete || button.dataset.dataPosts;
    const account = utils.referenceAccounts(state.resources).find(x => x.id === key);if (!account) return;
    if (button.dataset.dataEdit) openAccount(account);
    if (button.dataset.dataDelete && confirm('删除该对标账号？已有作品资料会保留。')) {state.resources = state.resources.filter(x => x.id !== account.id);save();renderAccounts();renderResources();}
    if (button.dataset.dataPosts) {resetFilters();$('#data-post-platform').value = account.platform;$('#data-post-account').value = account.name;$('#reference-account').value = account.name;$('#reference-platform').value = account.platform;selectTab('posts');}
  });
  // Retain the original editor and list; expand filtering/export without copying its CRUD.
  const heading = referencePanel.querySelector('.panel-head');
  const add = document.createElement('button');add.className = 'primary';add.type = 'button';add.id = 'data-post-add';add.textContent = '添加作品';heading.append(add);
  const editor = document.createElement('details');editor.id = 'data-post-editor';
  const summary = document.createElement('summary');summary.textContent = '作品录入与编辑';editor.append(summary,$('#reference-form'));heading.after(editor);
  add.onclick = () => {editingReference=null;$('#reference-form').reset();$('#reference-account').value=$('#data-post-account').value;const platform=$('#data-post-platform').value;if(platform)$('#reference-platform').value=platform;editor.open = true;$('#reference-title').focus();};
  referencePanel.addEventListener('click', event => {if(event.target.dataset.editReference) editor.open = true;},true);
  $('#reference-form').addEventListener('submit', () => {if (!editingReference && $('#reference-title').value === '') editor.open = false;renderAccounts();});
  const filters = document.createElement('div');filters.className = 'data-filters';
  filters.innerHTML = `<label>平台<select id="data-post-platform"><option value="">全部平台</option></select></label><label>账号<select id="data-post-account"><option value="">全部账号</option></select></label><label>点赞指标<select id="data-post-metric"><option value="">全部记录</option><option value="measured">已提供（含 0）</option><option value="unknown">未提供</option></select></label><label>最低点赞<input id="data-post-minimum" type="number" min="0" step="1" placeholder="不限制"></label><label>排序<select id="data-post-sort"><option value="updated">最近记录</option><option value="likes">点赞从高到低</option></select></label>`;
  $('#reference-search').parentElement.after(filters);
  const actions = document.createElement('div');actions.className = 'actions';
  actions.innerHTML = '<button class="secondary" id="data-filter-reset">清空筛选</button><button class="secondary" id="data-export-csv">导出当前结果 CSV</button>';
  filters.after(actions);
  function currentFilter() {return {query:$('#reference-search').value,platform:$('#data-post-platform').value,account:$('#data-post-account').value,metric:$('#data-post-metric').value,minimum:$('#data-post-minimum').value,sort:$('#data-post-sort').value};}
  function resetFilters() {$('#reference-search').value='';filters.querySelectorAll('input,select').forEach(el => {el.value = el.id === 'data-post-sort' ? 'updated' : '';});}
  function updateOptions(selector,values) {
    const element = $(selector), current = element.value;
    const all = selector.includes('platform') ? '全部平台' : '全部账号';
    element.innerHTML = `<option value="">${all}</option>` + [...new Set(values.filter(Boolean).concat(current ? [current] : []))].sort().map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join('');element.value = current;
  }
  const originalRender = renderReferences;
  renderReferences = function() {
    renderAccounts();
    updateOptions('#data-post-platform',state.referencePosts.map(x => x.platform).concat(utils.referenceAccounts(state.resources).map(x => x.platform)));
    updateOptions('#data-post-account',state.referencePosts.map(x => x.account).concat(utils.referenceAccounts(state.resources).map(x => x.name)));
    const rows = utils.filterPosts(state.referencePosts,currentFilter());
    const all = state.referencePosts;
    originalRender(rows);
    const rowsById = new Map(rows.map(row=>[row.id,row]));
    for (const article of $('#reference-list').querySelectorAll('article')) {
      const work = rowsById.get(article.querySelector('[data-edit-reference]')?.dataset.editReference);
      if (!work) continue;
      const details = document.createElement('details');
      details.className = 'reference-source';
      const summary = document.createElement('summary');
      summary.textContent = '采样依据与选题任务';
      const meta = document.createElement('p');
      meta.textContent = work.sourceWorkId ? '作品 ID '+work.sourceWorkId+' · 批次 '+(work.sourceBatchIds||[]).join('、') : '待补充原作品 ID 与采样批次';
      const source = document.createElement('p');
      source.textContent = work.materialText ? work.materialTextKind+' · '+work.materialText : '尚无文案或结构摘要，使用前请读原作。';
      const task = document.createElement('textarea');
      task.rows = 5;
      task.readOnly = true;
      task.hidden = true;
      task.setAttribute('aria-label','给 Codex 的选题任务');
      task.value = MatrixCore.topicTask(work);
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'secondary';
      copy.textContent = '复制选题任务';
      const status = document.createElement('span');
      status.setAttribute('role','status');
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(task.value);
          status.textContent = '已复制 · 在 Codex 中生成待选题';
        } catch {
          task.hidden = false;
          task.focus();
          task.select();
          status.textContent = '可手动复制选中的任务';
        }
      };
      details.append(summary,meta,source,copy,status,task);
      article.firstElementChild.append(details);
      const rowActions = article.querySelector('.row-actions');
      if (rowActions && !rowActions.querySelector('[data-ref-send-processing]')) {
        const sendBtn = document.createElement('button');
        sendBtn.type = 'button';
        sendBtn.className = 'primary';
        sendBtn.dataset.refSendProcessing = work.id;
        sendBtn.textContent = '+ 放入待加工库';
        sendBtn.onclick = () => {
          if (globalThis.ProcessingCenter?.enqueueFromCapture) {
            const frameId = work.sourceWorkId && globalThis.MaterialFrameIds?.has(work.sourceWorkId) ? work.sourceWorkId : '';
            const sourceCoverUrl = work.coverPath || work.sourceCoverUrl || (frameId ? '/ip/frames/' + encodeURIComponent(frameId) + '.webp' : '');
            void globalThis.ProcessingCenter.enqueueFromCapture({
              title: work.title || '对标作品复刻',
              sourceUrl: work.sourceUrl || '',
              sourceCoverUrl,
              sourceLikes: Number.isSafeInteger(work.likes) && work.likes >= 0 ? work.likes : null,
              sourcePlatform: work.platform || '',
              sourceAuthor: work.account || '',
              embedHiCreator: Boolean(globalThis.ProcessingCenter?.getDefaultEmbedHiCreator?.()),
              stepNote: '来自爆款素材榜'
            }, { targetFactory: 'backlog', autoStart: false });
          }
        };
        rowActions.prepend(sendBtn);
      }
    }
    if ($('#data-post-sort').value === 'likes') {
      const articles = [...$('#reference-list').children];const byId = new Map(articles.map(node => [node.querySelector('[data-edit-reference]')?.dataset.editReference,node]));
      for (const row of rows) if(byId.has(row.id)) $('#reference-list').append(byId.get(row.id));
    }
    const measured = rows.filter(x => Number.isSafeInteger(x.likes));
    $('#reference-summary').textContent = `显示 ${rows.length} / ${all.length} 条作品 · 已提供点赞 ${measured.length} 条 · 未提供 ${rows.length-measured.length} 条 · 点赞合计 ${measured.length ? measured.reduce((sum,x) => sum+x.likes,0) : '未提供'}`;
    $('#reference-export').disabled = $('#data-export-csv').disabled = rows.length === 0;
  };
  filters.oninput = filters.onchange = renderReferences;
  $('#reference-search').oninput = renderReferences;
  $('#data-filter-reset').onclick = () => {resetFilters();renderReferences();};
  $('#reference-export').textContent = '导出当前结果 JSON';
  $('#reference-export').onclick = () => downloadKnowledge('作品筛选结果.json',JSON.stringify({format:'solo-reference-posts-v1',exportedAt:new Date().toISOString(),filters:currentFilter(),referencePosts:utils.filterPosts(state.referencePosts,currentFilter())},null,2),'application/json');
  $('#data-export-csv').onclick = () => downloadKnowledge('作品筛选结果.csv',utils.toCSV(utils.filterPosts(state.referencePosts,currentFilter())),'text/csv;charset=utf-8');
  $('#data-status-refresh').onclick = async () => {
    const button = $('#data-status-refresh');button.disabled = true;
    try {
      const response = await fetch('/api/status',{signal:AbortSignal.timeout(4000)});
      if (!response.ok) throw Error('状态接口暂不可用');
      const status = await response.json();
      if (typeof status.everyinfra !== 'boolean') throw Error('状态接口未返回采集服务状态');
      $('#data-service-status').textContent = status.everyinfra ? '服务已配置，实际采集仍待调用费用授权。' : '自动采集未配置 · 可使用手动作品资料，不会产生采集费用。';
    } catch {$('#data-service-status').textContent = '无法确认接入状态，请稍后重试。手动作品资料仍可使用。';}
    finally {button.disabled = false;}
  };
  document.querySelector('.nav[data-view="data"]').addEventListener('click',() => {
    if (!materialsPage.hidden) {
      mountMaterialsView();
    }
    renderAccounts();
  });
  document.addEventListener('processing-center-ready', () => {
    if (!root.hidden && !materialsPage.hidden) {
      mountMaterialsView();
    }
  });
  renderAccounts();renderReferences();selectTab(new URLSearchParams(location.search).get('dataTab'));
})();
