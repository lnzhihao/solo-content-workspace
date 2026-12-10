(() => {
  const root = document.getElementById('publish-schedule');
  if (!root) return;

  const APPROVED_STATUSES = new Set(['审核通过', '已通过', '已排期', '已发布']);
  let videos = [];
  let loaded = false;
  let loading = false;
  let activeTab = 'unscheduled';
  let platformFilter = '';
  let searchQuery = '';

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.style.display = 'none'; }, 2600);
  }

  function extractDriveId(raw) {
    const m = /\/file\/d\/([a-zA-Z0-9_-]{15,})|[?&]id=([a-zA-Z0-9_-]{15,})|\/gdrive-(?:stream|thumb)\/([a-zA-Z0-9_-]{15,})/.exec(String(raw || ''));
    return m ? (m[1] || m[2] || m[3] || '') : '';
  }

  function resolveThumbUrl(v) {
    if (v.coverUrl && v.coverUrl.startsWith('/api/')) return v.coverUrl;
    const coverDid = extractDriveId(v.coverUrl);
    if (coverDid) return `/api/media/gdrive-thumb/${encodeURIComponent(coverDid)}?sz=w800`;
    const vidDid = extractDriveId(v.videoUrl);
    if (vidDid) return `/api/media/gdrive-thumb/${encodeURIComponent(vidDid)}?sz=w800`;
    return v.coverUrl || '';
  }

  function scheduleBucket(v) {
    if (v.status === '已发布') return 'published';
    if (v.status === '已排期' || Boolean(String(v.publishScheduleAt || '').trim())) return 'scheduled';
    return 'unscheduled';
  }

  function formatDatetimeInput(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return s.slice(0, 16);
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) return s.slice(0, 16).replace(' ', 'T');
    return '';
  }

  async function copyText(text, msg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(msg);
    } catch {
      toast('复制失败，请手动选中复制');
    }
  }

  async function patchVideo(id, payload, okMsg) {
    const res = await fetch(`/api/media/videos/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-workspace-id': globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001'
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      toast(data?.message || `保存失败 (HTTP ${res.status})`);
      return null;
    }
    const idx = videos.findIndex(item => item.id === id);
    if (idx >= 0) videos[idx] = data.video;
    render();
    toast(okMsg);
    if (globalThis.VideoPreview?.reload) void globalThis.VideoPreview.reload();
    if (globalThis.SampleReview?.reload) void globalThis.SampleReview.reload();
    return data.video;
  }

  function approvedPool() {
    return videos.filter(v => APPROVED_STATUSES.has(String(v?.status || '').trim()));
  }

  function filteredList() {
    const q = searchQuery.trim().toLowerCase();
    return approvedPool().filter(v => {
      const b = scheduleBucket(v);
      if (activeTab !== 'all' && b !== activeTab) return false;
      if (platformFilter && (v.publishPlatform || '抖音') !== platformFilter) return false;
      if (!q) return true;
      return [v.id, v.title, v.publishPlatform, v.publishAccount, v.douyinTitle, v.xhsTitle].join(' ').toLowerCase().includes(q);
    });
  }

  function buildCopyPackage(v) {
    const parts = [];
    if (v.douyinTitle || v.douyinBody) {
      parts.push(`【抖音标题】${v.douyinTitle || v.title}\n【抖音正文】${v.douyinBody || ''}\n【抖音标签】${v.douyinTags || ''}`.trim());
    }
    if (v.xhsTitle || v.xhsBody) {
      parts.push(`【小红书标题】${v.xhsTitle || v.title}\n【小红书正文】${v.xhsBody || ''}\n【小红书标签】${v.xhsTags || ''}`.trim());
    }
    if (!parts.length) {
      parts.push(`【标题】${v.title}\n【置顶评论】欢迎了解 Hi Creator（海外达人精准筛选 / 多邮箱自动建联 / ROI 追踪），私信领模板。`);
    }
    return parts.join('\n\n---\n\n');
  }

  function render() {
    const pool = approvedPool();
    const counts = { unscheduled: 0, scheduled: 0, published: 0, all: pool.length };
    for (const v of pool) counts[scheduleBucket(v)] += 1;
    const list = filteredList();

    root.innerHTML = `
      <div class="ps-wrap">
        <div class="ps-banner">
          <div class="ps-banner-title">
            <strong>排期发布 · 仅限已审核通过成片</strong>
            <small>「样片审核」通过的成片自动汇总至「成片待发布」并在此排定时间与平台；发布后回填链接归档。</small>
          </div>
          <div class="ps-kpis">
            <span class="ps-kpi-pill">待排期 <strong>${counts.unscheduled}</strong></span>
            <span class="ps-kpi-pill">已排期待发 <strong>${counts.scheduled}</strong></span>
            <span class="ps-kpi-pill">已发布 <strong>${counts.published}</strong></span>
          </div>
        </div>

        <div class="ps-toolbar">
          <div class="ps-tabs" role="tablist" aria-label="排期分组">
            <button type="button" class="ps-tab" data-ps-tab="unscheduled" aria-pressed="${activeTab === 'unscheduled'}">待排期 (${counts.unscheduled})</button>
            <button type="button" class="ps-tab" data-ps-tab="scheduled" aria-pressed="${activeTab === 'scheduled'}">已排期待发 (${counts.scheduled})</button>
            <button type="button" class="ps-tab" data-ps-tab="published" aria-pressed="${activeTab === 'published'}">已发布 (${counts.published})</button>
            <button type="button" class="ps-tab" data-ps-tab="all" aria-pressed="${activeTab === 'all'}">全部通过 (${counts.all})</button>
          </div>
          <div class="ps-controls">
            <select id="ps-platform-filter" aria-label="筛选平台">
              <option value="">全部平台</option>
              <option value="抖音" ${platformFilter === '抖音' ? 'selected' : ''}>抖音</option>
              <option value="小红书" ${platformFilter === '小红书' ? 'selected' : ''}>小红书</option>
              <option value="视频号" ${platformFilter === '视频号' ? 'selected' : ''}>视频号</option>
              <option value="全平台同步" ${platformFilter === '全平台同步' ? 'selected' : ''}>全平台同步</option>
            </select>
            <input id="ps-search" type="search" placeholder="搜索标题 / 账号" value="${esc(searchQuery)}">
            <button type="button" class="sr-btn" id="ps-refresh">${loading ? '同步中…' : '刷新列表'}</button>
          </div>
        </div>

        ${list.length ? `
          <div class="ps-list">
            ${list.map(v => {
              const thumb = resolveThumbUrl(v);
              const platformVal = v.publishPlatform || '抖音';
              const accountVal = v.publishAccount || '视频分身 1 号 · home-publish';
              const schedVal = formatDatetimeInput(v.publishScheduleAt);
              const approvedLabel = v.approvedAt ? String(v.approvedAt).slice(0, 16).replace('T', ' ') : '已确认';
              return `
                <article class="ps-card" data-ps-card="${esc(v.id)}">
                  <button type="button" class="ps-poster" data-ps-preview="${esc(v.id)}" aria-label="预览成片 ${esc(v.title)}">
                    ${thumb ? `<img src="${esc(thumb)}" loading="lazy" alt="${esc(v.title)}">` : `<div class="vp-thumb-placeholder">暂无封面</div>`}
                    ${v.durationText ? `<span class="vp-duration-badge">${esc(v.durationText)}</span>` : ''}
                  </button>
                  <div class="ps-card-main">
                    <div class="ps-card-head">
                      <div>
                        <h3 class="ps-card-title">${esc(v.title || v.id)}</h3>
                        <div class="sr-card-sub">${esc([v.workDate, `通过时间:${approvedLabel}`, v.specText].filter(Boolean).join(' · '))}</div>
                      </div>
                      <span class="vp-status-badge" data-status="${esc(v.status)}" style="position:static;">${esc(v.status)}</span>
                    </div>

                    <div class="ps-schedule-row">
                      <label>平台
                        <select data-ps-platform="${esc(v.id)}">
                          <option value="抖音" ${platformVal === '抖音' ? 'selected' : ''}>抖音</option>
                          <option value="小红书" ${platformVal === '小红书' ? 'selected' : ''}>小红书</option>
                          <option value="视频号" ${platformVal === '视频号' ? 'selected' : ''}>视频号</option>
                          <option value="全平台同步" ${platformVal === '全平台同步' ? 'selected' : ''}>全平台同步</option>
                        </select>
                      </label>
                      <label>发布时间
                        <input type="datetime-local" data-ps-time="${esc(v.id)}" value="${esc(schedVal)}">
                      </label>
                      <label>发布账号
                        <input type="text" data-ps-account="${esc(v.id)}" value="${esc(accountVal)}" style="width:178px;">
                      </label>
                      <button type="button" class="sr-btn is-approve" data-ps-save="${esc(v.id)}">📅 保存排期</button>
                      <input type="url" placeholder="已发布回填链接 https://..." data-ps-url="${esc(v.id)}" value="${esc(v.publishedUrl || '')}" style="min-width:190px;flex:1;">
                      <button type="button" class="sr-btn" data-ps-published="${esc(v.id)}">🚀 标记已发布</button>
                    </div>

                    <div class="ps-copy-grid">
                      <div class="ps-copy-box">
                        <div class="ps-copy-head">
                          <span>抖音文案</span>
                          <button type="button" class="sr-btn" data-ps-copy-dy="${esc(v.id)}">复制</button>
                        </div>
                        <pre class="ps-copy-text">${esc([v.douyinTitle || v.title, v.douyinBody, v.douyinTags].filter(Boolean).join('\n'))}</pre>
                      </div>
                      <div class="ps-copy-box">
                        <div class="ps-copy-head">
                          <span>小红书文案</span>
                          <button type="button" class="sr-btn" data-ps-copy-xhs="${esc(v.id)}">复制</button>
                        </div>
                        <pre class="ps-copy-text">${esc([v.xhsTitle || v.title, v.xhsBody, v.xhsTags].filter(Boolean).join('\n'))}</pre>
                      </div>
                      <div class="ps-copy-box">
                        <div class="ps-copy-head">
                          <span>成片文件与全套文案</span>
                          <button type="button" class="sr-btn" data-ps-copy-all="${esc(v.id)}">复制全套</button>
                        </div>
                        <div class="ps-copy-text">状态：${esc(v.status)}${v.publishScheduleAt ? ` · 档期 ${esc(v.publishScheduleAt.replace('T', ' '))}` : ''}${v.publishedUrl ? `\n链接：${esc(v.publishedUrl)}` : ''}</div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
                          ${v.downloadUrl ? `<a class="sr-btn" href="${esc(v.downloadUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:inline-flex;align-items:center;">下载成片</a>` : ''}
                          ${v.videoUrl ? `<a class="sr-btn" href="${esc(v.videoUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:inline-flex;align-items:center;">Drive 原片</a>` : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                </article>`;
            }).join('')}
          </div>
        ` : `<div class="ps-empty">${loading ? '正在读取审核通过样片…' : '暂无符合条件的已通过样片，请先在「样片审核」点击通过后再排期。'}</div>`}
      </div>`;

    root.querySelectorAll('[data-ps-tab]').forEach(btn => {
      btn.onclick = () => { activeTab = btn.dataset.psTab; render(); };
    });
    const pfEl = root.querySelector('#ps-platform-filter');
    if (pfEl) pfEl.onchange = e => { platformFilter = e.target.value; render(); };
    const searchEl = root.querySelector('#ps-search');
    if (searchEl) searchEl.oninput = e => { searchQuery = e.target.value; render(); };
    const refreshBtn = root.querySelector('#ps-refresh');
    if (refreshBtn) refreshBtn.onclick = () => loadVideos(true);

    root.querySelectorAll('[data-ps-preview]').forEach(btn => {
      btn.onclick = () => {
        if (globalThis.SampleReview?.openReviewModal) {
          void globalThis.SampleReview.openReviewModal(btn.dataset.psPreview);
        } else if (globalThis.VideoPreview?.openVideoById) {
          void globalThis.VideoPreview.openVideoById(btn.dataset.psPreview);
        }
      };
    });
    root.querySelectorAll('[data-ps-save]').forEach(btn => {
      btn.onclick = async () => {
        const id = btn.dataset.psSave;
        const card = root.querySelector(`[data-ps-card="${CSS.escape(id)}"]`);
        const v = videos.find(item => item.id === id);
        if (!card || !v) return;
        const publishPlatform = card.querySelector(`[data-ps-platform="${CSS.escape(id)}"]`)?.value || '抖音';
        const publishScheduleAt = card.querySelector(`[data-ps-time="${CSS.escape(id)}"]`)?.value || '';
        const publishAccount = card.querySelector(`[data-ps-account="${CSS.escape(id)}"]`)?.value?.trim() || '';
        if (!publishScheduleAt) {
          toast('请先选择计划发布时间');
          return;
        }
        btn.disabled = true;
        await patchVideo(id, {
          status: v.status === '已发布' ? '已发布' : '已排期',
          publishPlatform,
          publishScheduleAt,
          publishAccount
        }, `已排期：${publishPlatform} ${publishScheduleAt.replace('T', ' ')}`);
      };
    });
    root.querySelectorAll('[data-ps-published]').forEach(btn => {
      btn.onclick = async () => {
        const id = btn.dataset.psPublished;
        const card = root.querySelector(`[data-ps-card="${CSS.escape(id)}"]`);
        const publishPlatform = card?.querySelector(`[data-ps-platform="${CSS.escape(id)}"]`)?.value || '抖音';
        const publishAccount = card?.querySelector(`[data-ps-account="${CSS.escape(id)}"]`)?.value?.trim() || '';
        const publishedUrl = card?.querySelector(`[data-ps-url="${CSS.escape(id)}"]`)?.value?.trim() || '';
        btn.disabled = true;
        await patchVideo(id, {
          status: '已发布',
          publishPlatform,
          publishAccount,
          publishedUrl,
          publishedAt: new Date().toISOString()
        }, '已标记为「已发布」并归档链接');
      };
    });
    root.querySelectorAll('[data-ps-copy-dy]').forEach(btn => {
      btn.onclick = () => {
        const v = videos.find(item => item.id === btn.dataset.psCopyDy);
        if (v) void copyText([v.douyinTitle || v.title, v.douyinBody, v.douyinTags].filter(Boolean).join('\n'), '已复制抖音文案');
      };
    });
    root.querySelectorAll('[data-ps-copy-xhs]').forEach(btn => {
      btn.onclick = () => {
        const v = videos.find(item => item.id === btn.dataset.psCopyXhs);
        if (v) void copyText([v.xhsTitle || v.title, v.xhsBody, v.xhsTags].filter(Boolean).join('\n'), '已复制小红书文案');
      };
    });
    root.querySelectorAll('[data-ps-copy-all]').forEach(btn => {
      btn.onclick = () => {
        const v = videos.find(item => item.id === btn.dataset.psCopyAll);
        if (v) void copyText(buildCopyPackage(v), '已复制双平台全套发布文案');
      };
    });
  }

  async function loadVideos(force = false) {
    if (loading || (loaded && !force)) return;
    loading = true;
    render();
    try {
      const res = await fetch('/api/media/videos', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.videos)) {
        videos = data.videos;
        loaded = true;
      }
    } catch { /* ignore */ } finally {
      loading = false;
      render();
    }
  }

  document.querySelector('.nav[data-view="publish-schedule"]')?.addEventListener('click', () => {
    render();
    void loadVideos(!loaded);
  });
  document.addEventListener('workspace-loaded', () => {
    if (!root.hidden) void loadVideos(true);
  });
  if (!root.hidden) void loadVideos(true);

  globalThis.PublishSchedule = {
    reload: () => loadVideos(true)
  };
})();
