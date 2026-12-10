(() => {
  const root = document.getElementById('sample-review');
  if (!root) return;

  let videos = [];
  let loaded = false;
  let loading = false;
  let activeTab = 'approved';
  let searchQuery = '';
  let sortByScore = false;
  let activeId = '';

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

  function resolveStreamUrl(v) {
    const did = extractDriveId(v.videoUrl) || extractDriveId(v.downloadUrl);
    if (did) return `/api/media/gdrive-stream/${encodeURIComponent(did)}?format=mp4&filename=${encodeURIComponent((v.id || 'video') + '.mp4')}`;
    if (v.videoFileId) return `/api/media/file/${encodeURIComponent(v.videoFileId)}`;
    return v.downloadUrl || v.videoUrl || '';
  }

  function resolveThumbUrl(v) {
    if (v.coverUrl && v.coverUrl.startsWith('/api/')) return v.coverUrl;
    const coverDid = extractDriveId(v.coverUrl);
    if (coverDid) return `/api/media/gdrive-thumb/${encodeURIComponent(coverDid)}?sz=w800`;
    const vidDid = extractDriveId(v.videoUrl);
    if (vidDid) return `/api/media/gdrive-thumb/${encodeURIComponent(vidDid)}?sz=w800`;
    return v.coverUrl || '';
  }

  function extractSampleScore(v) {
    const raw = `${v?.qaSummary || ''} ${v?.notes || ''}`;
    const m = /(?:自评|评分|盲审)\s*[:：]?\s*(\d{2,3})(?:\s*\/\s*100|\s*分)?/.exec(raw);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
  }

  function statusBucket(v) {
    const s = String(v?.status || '待审片').trim();
    if (s === '审核通过' || s === '已通过' || s === '已排期' || s === '已发布') return 'approved';
    if (s === '需修改') return 'revision';
    if (s === '已淘汰') return 'rejected';
    return 'pending';
  }

  function syncOtherViews() {
    if (globalThis.PublishSchedule?.reload) void globalThis.PublishSchedule.reload();
    if (globalThis.VideoPreview?.reload) void globalThis.VideoPreview.reload();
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
      toast(data?.message || `操作失败 (HTTP ${res.status})`);
      return null;
    }
    const idx = videos.findIndex(item => item.id === id);
    if (idx >= 0) videos[idx] = data.video;
    render();
    const resolvedMsg = typeof okMsg === 'function' ? okMsg(data) : okMsg;
    toast(resolvedMsg);
    syncOtherViews();
    return data.video;
  }

  function ensureDialog() {
    let dlg = document.getElementById('sr-review-dialog');
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.id = 'sr-review-dialog';
    dlg.className = 'sr-dialog';
    dlg.innerHTML = `
      <div class="sr-dialog-head">
        <div>
          <h3 id="sr-dlg-title">成片待发布 · 终核</h3>
          <small id="sr-dlg-sub" style="color:#5c7063;font-size:12px;"></small>
        </div>
        <button type="button" class="close" id="sr-dlg-close" aria-label="关闭">×</button>
      </div>
      <div class="sr-dialog-body">
        <div class="sr-player-box">
          <video id="sr-dlg-video" controls playsinline preload="metadata"></video>
          <iframe id="sr-dlg-gdrive" hidden allow="autoplay; fullscreen" referrerpolicy="no-referrer" title="Google Drive 视频预览"></iframe>
          <div class="sr-speed-row">
            <button type="button" class="sr-btn" data-sr-rate="1">1.0x</button>
            <button type="button" class="sr-btn" data-sr-rate="1.25">1.25x</button>
            <button type="button" class="sr-btn" data-sr-rate="1.5">1.5x</button>
            <a class="sr-btn" id="sr-dlg-drive" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:inline-flex;align-items:center;">Drive 原件</a>
          </div>
          <div id="sr-dlg-score" class="sr-score-badge is-dlg" hidden></div>
          <div id="sr-dlg-qa" class="sr-qa-pill" hidden></div>
        </div>
        <div class="sr-review-form">
          <div id="sr-dlg-specs" style="font-size:12px;color:#385443;line-height:1.5;"></div>
          <div class="sr-preset-chips">
            <button type="button" class="sr-preset-chip" id="sr-insert-tc">+ 插入时间码</button>
            <button type="button" class="sr-preset-chip" data-sr-preset="节奏略拖沓，建议开头前3秒再紧凑">开头节奏紧凑</button>
            <button type="button" class="sr-preset-chip" data-sr-preset="BGM音量略高，压过了人声">BGM调低</button>
            <button type="button" class="sr-preset-chip" data-sr-preset="字幕或文字进入安全区遮挡，需上移">安全区微调</button>
            <button type="button" class="sr-preset-chip" data-sr-preset="封面文案需更简洁吸睛（<=2组）">重做封面</button>
          </div>
          <textarea id="sr-dlg-feedback" placeholder="填写审核批注 / 退回修改意见（可选，审核通过将自动送入「排期发布」）"></textarea>
          <div class="sr-decision-row">
            <button type="button" class="sr-btn is-approve" id="sr-act-approve">✅ 审核通过（送入排期发布）</button>
            <button type="button" class="sr-btn is-warn" id="sr-act-revision">🔁 退回修改</button>
            <button type="button" class="sr-btn is-danger" id="sr-act-reject">🗑️ 淘汰归档</button>
          </div>
          <div style="display:flex;justify-content:space-between;gap:8px;padding-top:6px;">
            <button type="button" class="sr-btn" id="sr-act-prev">← 上一条</button>
            <button type="button" class="sr-btn" id="sr-act-next">下一条 →</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(dlg);
    dlg.querySelector('#sr-dlg-close').onclick = () => {
      dlg.querySelector('#sr-dlg-video').pause();
      const gframe = dlg.querySelector('#sr-dlg-gdrive');
      if (gframe) { gframe.src = 'about:blank'; gframe.hidden = true; }
      dlg.close();
    };
    dlg.addEventListener('close', () => {
      const vid = dlg.querySelector('#sr-dlg-video');
      if (vid) vid.pause();
      const gframe = dlg.querySelector('#sr-dlg-gdrive');
      if (gframe) { gframe.src = 'about:blank'; gframe.hidden = true; }
    });
    dlg.querySelectorAll('[data-sr-rate]').forEach(btn => {
      btn.onclick = () => {
        const vid = dlg.querySelector('#sr-dlg-video');
        if (vid) vid.playbackRate = Number(btn.dataset.srRate || 1);
      };
    });
    dlg.querySelector('#sr-insert-tc').onclick = () => {
      const vid = dlg.querySelector('#sr-dlg-video');
      const sec = Math.floor(Number(vid?.currentTime || 0));
      const tc = `[${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}] `;
      const ta = dlg.querySelector('#sr-dlg-feedback');
      ta.value = ta.value ? `${ta.value.trimEnd()}\n${tc}` : tc;
      ta.focus();
    };
    dlg.querySelectorAll('[data-sr-preset]').forEach(btn => {
      btn.onclick = () => {
        const ta = dlg.querySelector('#sr-dlg-feedback');
        const txt = btn.dataset.srPreset || '';
        ta.value = ta.value ? `${ta.value.trimEnd()}；${txt}` : txt;
      };
    });
    dlg.querySelector('#sr-act-approve').onclick = async () => {
      if (!activeId) return;
      const feedback = dlg.querySelector('#sr-dlg-feedback').value.trim();
      const updated = await patchVideo(activeId, {
        status: '审核通过',
        approvedBy: '我',
        approvedAt: new Date().toISOString(),
        reviewFeedback: feedback,
        ...(feedback ? { notes: feedback } : {})
      }, '已确认通过，已进入「排期发布」');
      if (updated) {
        dlg.close();
      }
    };
    dlg.querySelector('#sr-act-revision').onclick = async () => {
      if (!activeId) return;
      const feedback = dlg.querySelector('#sr-dlg-feedback').value.trim();
      if (!feedback) {
        toast('请填写退回修改意见或点选预设标签');
        dlg.querySelector('#sr-dlg-feedback').focus();
        return;
      }
      const cur = videos.find(v => v.id === activeId);
      const updated = await patchVideo(activeId, {
        status: '需修改',
        reviewFeedback: feedback,
        notes: [cur?.notes || '', `[我审片退回] ${feedback}`].filter(Boolean).join('\n').slice(0, 3800)
      }, d => (Array.isArray(d?.requeuedProjectIds) && d.requeuedProjectIds.length ? `已退回修改并自动重入 1.3 加工队列 (${d.requeuedProjectIds.length})` : '已退回修改'));
      if (updated) dlg.close();
    };
    dlg.querySelector('#sr-act-reject').onclick = async () => {
      if (!activeId) return;
      const feedback = dlg.querySelector('#sr-dlg-feedback').value.trim();
      const updated = await patchVideo(activeId, {
        status: '已淘汰',
        reviewFeedback: feedback || '人工淘汰归档'
      }, '已淘汰归档');
      if (updated) dlg.close();
    };
    dlg.querySelector('#sr-act-prev').onclick = () => stepModal(-1);
    dlg.querySelector('#sr-act-next').onclick = () => stepModal(1);
    return dlg;
  }

  function filteredList() {
    const q = searchQuery.trim().toLowerCase();
    const list = videos.filter(v => {
      const b = statusBucket(v);
      if (activeTab !== 'all' && b !== activeTab) return false;
      if (!q) return true;
      return [v.id, v.title, v.groupName, v.requester, v.specText, v.reviewFeedback, v.notes].join(' ').toLowerCase().includes(q);
    });
    if (sortByScore) {
      return [...list].sort((a, b) => (extractSampleScore(b) ?? -1) - (extractSampleScore(a) ?? -1));
    }
    return list;
  }

  function stepModal(delta) {
    const pool = filteredList();
    if (!pool.length) return;
    const idx = pool.findIndex(v => v.id === activeId);
    const next = pool[(idx < 0 ? 0 : idx + delta + pool.length) % pool.length];
    openReviewModal(next.id);
  }

  function openReviewModal(id) {
    const v = videos.find(item => item.id === id);
    if (!v) return;
    activeId = id;
    const dlg = ensureDialog();
    dlg.querySelector('#sr-dlg-title').textContent = v.title || v.id;
    dlg.querySelector('#sr-dlg-sub').textContent = [v.workDate, v.groupName, v.status || '待审片', v.durationText].filter(Boolean).join(' · ');
    const vidEl = dlg.querySelector('#sr-dlg-video');
    const gframeEl = dlg.querySelector('#sr-dlg-gdrive');
    const driveId = extractDriveId(v.videoUrl) || extractDriveId(v.downloadUrl);
    if (gframeEl) {
      gframeEl.src = 'about:blank';
      gframeEl.hidden = true;
    }
    vidEl.hidden = false;
    vidEl.onerror = () => {
      if (driveId && gframeEl) {
        vidEl.pause();
        vidEl.hidden = true;
        gframeEl.src = `https://drive.google.com/file/d/${driveId}/preview`;
        gframeEl.hidden = false;
      }
    };
    vidEl.src = resolveStreamUrl(v);
    vidEl.poster = resolveThumbUrl(v);
    const driveEl = dlg.querySelector('#sr-dlg-drive');
    driveEl.href = driveId ? `https://drive.google.com/file/d/${driveId}/view` : (v.videoUrl || '#');
    const scoreEl = dlg.querySelector('#sr-dlg-score');
    const sc = extractSampleScore(v);
    if (sc !== null) {
      scoreEl.hidden = false;
      scoreEl.textContent = `⭐ 自评 ${sc} 分 / 100`;
    } else {
      scoreEl.hidden = true;
    }
    const qaEl = dlg.querySelector('#sr-dlg-qa');
    if (v.qaSummary) {
      qaEl.hidden = false;
      qaEl.textContent = v.qaSummary;
    } else {
      qaEl.hidden = true;
    }
    const audioParts = [
      v.voiceTrack?.id ? `配音：${v.voiceTrack.id}` : '',
      v.bgmTrack?.title ? `BGM：${v.bgmTrack.title}` : ''
    ].filter(Boolean).join(' · ');
    dlg.querySelector('#sr-dlg-specs').textContent = [v.specText, audioParts, v.notes ? `备注：${v.notes}` : ''].filter(Boolean).join(' | ');
    dlg.querySelector('#sr-dlg-feedback').value = v.reviewFeedback || '';
    if (!dlg.open) dlg.showModal();
  }

  function render() {
    const counts = { pending: 0, revision: 0, approved: 0, rejected: 0, all: videos.length };
    for (const v of videos) counts[statusBucket(v)] += 1;
    const list = filteredList();

    root.innerHTML = `
      <div class="sr-wrap">
        <div class="sr-banner">
          <div class="sr-banner-title">
            <strong>成片待发布 · 已通过样片池</strong>
            <small>在「样片审核」点击通过的成片自动汇总到此处待发布；可再次播片核验或直接送入「排期发布」。</small>
          </div>
          <div class="sr-kpis">
            <span class="sr-kpi-pill">待我审核 <strong>${counts.pending}</strong></span>
            <span class="sr-kpi-pill">审核通过 <strong>${counts.approved}</strong></span>
            <span class="sr-kpi-pill">需修改 <strong>${counts.revision}</strong></span>
            <span class="sr-kpi-pill">已淘汰 <strong>${counts.rejected}</strong></span>
          </div>
        </div>

        <div class="sr-toolbar">
          <div class="sr-tabs" role="tablist" aria-label="成片发布状态筛选">
            <button type="button" class="sr-tab" data-sr-tab="approved" aria-pressed="${activeTab === 'approved'}">成片待发布 (${counts.approved})</button>
            <button type="button" class="sr-tab" data-sr-tab="pending" aria-pressed="${activeTab === 'pending'}">待审片 (${counts.pending})</button>
            <button type="button" class="sr-tab" data-sr-tab="revision" aria-pressed="${activeTab === 'revision'}">需修改 (${counts.revision})</button>
            <button type="button" class="sr-tab" data-sr-tab="rejected" aria-pressed="${activeTab === 'rejected'}">已淘汰 (${counts.rejected})</button>
            <button type="button" class="sr-tab" data-sr-tab="all" aria-pressed="${activeTab === 'all'}">全部 (${counts.all})</button>
          </div>
          <div class="sr-controls">
            <button type="button" class="sr-btn" id="sr-sort-score" aria-pressed="${sortByScore}">${sortByScore ? '⭐ 按评分高→低' : '按评分排序'}</button>
            <input id="sr-search" type="search" placeholder="搜索标题 / 片号 / 需求人" value="${esc(searchQuery)}">
            <button type="button" class="sr-btn" id="sr-refresh">${loading ? '刷新中…' : '刷新样片'}</button>
          </div>
        </div>

        ${list.length ? `
          <div class="sr-grid">
            ${list.map((v, idx) => {
              const thumb = resolveThumbUrl(v);
              const status = v.status || '待审片';
              const isApproved = statusBucket(v) === 'approved';
              const sampleScore = extractSampleScore(v);
              return `
                <article class="sr-card" data-sr-card="${esc(v.id)}">
                  <button type="button" class="sr-thumb-btn" data-sr-open="${esc(v.id)}" aria-label="观看并审核 ${esc(v.title)}">
                    ${thumb ? `<img src="${esc(thumb)}" loading="lazy" alt="${esc(v.title)}">` : `<div class="vp-thumb-placeholder">暂无封面</div>`}
                    <span class="vp-index-badge">#${list.length - idx}</span>
                    ${sampleScore !== null ? `<span class="sr-score-badge is-poster">⭐ ${sampleScore}分</span>` : ''}
                    <span class="vp-status-badge" data-status="${esc(status)}">${esc(status)}</span>
                    ${v.durationText ? `<span class="vp-duration-badge">${esc(v.durationText)}</span>` : ''}
                    <span class="vp-play-badge">▶</span>
                  </button>
                  <div class="sr-card-body">
                    <h3 class="sr-card-title">${esc(v.title || v.id)}</h3>
                    <div class="sr-card-sub">${esc([v.workDate, v.groupName, v.requester || 'xisha'].filter(Boolean).join(' · '))}</div>
                    ${sampleScore !== null ? `<div class="sr-score-badge">⭐ 自评 ${sampleScore} 分</div>` : ''}
                    ${v.qaSummary ? `<div class="sr-qa-pill">${esc(v.qaSummary.slice(0, 54))}</div>` : ''}
                    ${v.specText ? `<div class="sr-card-sub">${esc(v.specText)}</div>` : ''}
                    ${v.reviewFeedback ? `<div class="sr-feedback-note">批注：${esc(v.reviewFeedback.slice(0, 90))}</div>` : ''}
                    <div class="sr-card-actions">
                      <button type="button" class="sr-btn sr-btn-full" data-sr-open="${esc(v.id)}">🎬 播片审定 / 写批注</button>
                      ${isApproved
                        ? `<button type="button" class="sr-btn sr-btn-full" data-sr-goto-schedule="${esc(v.id)}">📅 前往排期发布 →</button>`
                        : `<button type="button" class="sr-btn is-approve" data-sr-pass="${esc(v.id)}">✅ 通过审核</button>
                           <button type="button" class="sr-btn is-warn" data-sr-open="${esc(v.id)}">🔁 退回修改</button>`}
                    </div>
                  </div>
                </article>`;
            }).join('')}
          </div>
        ` : `<div class="sr-empty">${loading ? '正在同步样片列表…' : '当前筛选分组暂无样片'}</div>`}
      </div>`;

    root.querySelectorAll('[data-sr-tab]').forEach(btn => {
      btn.onclick = () => { activeTab = btn.dataset.srTab; render(); };
    });
    const sortBtn = root.querySelector('#sr-sort-score');
    if (sortBtn) sortBtn.onclick = () => { sortByScore = !sortByScore; render(); };
    const searchEl = root.querySelector('#sr-search');
    if (searchEl) {
      searchEl.oninput = e => { searchQuery = e.target.value; render(); };
    }
    const refreshBtn = root.querySelector('#sr-refresh');
    if (refreshBtn) refreshBtn.onclick = () => loadVideos(true);
    root.querySelectorAll('[data-sr-open]').forEach(btn => {
      btn.onclick = () => openReviewModal(btn.dataset.srOpen);
    });
    root.querySelectorAll('[data-sr-pass]').forEach(btn => {
      btn.onclick = async () => {
        btn.disabled = true;
        await patchVideo(btn.dataset.srPass, {
          status: '审核通过',
          approvedBy: '我',
          approvedAt: new Date().toISOString()
        }, '审核通过，已进入「排期发布」');
      };
    });
    root.querySelectorAll('[data-sr-goto-schedule]').forEach(btn => {
      btn.onclick = () => {
        const navBtn = document.querySelector('.nav[data-view="publish-schedule"]');
        if (navBtn) navBtn.click();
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

  document.querySelector('.nav[data-view="sample-review"]')?.addEventListener('click', () => {
    render();
    void loadVideos(!loaded);
  });
  document.addEventListener('workspace-loaded', () => {
    if (!root.hidden) void loadVideos(true);
  });
  if (!root.hidden) void loadVideos(true);

  globalThis.SampleReview = {
    reload: () => loadVideos(true),
    openReviewModal: async id => {
      await loadVideos(!loaded);
      openReviewModal(id);
    }
  };
})();
