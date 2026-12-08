(() => {
  const root = document.getElementById('video-preview');
  if (!root) return;

  const STATUS_OPTIONS = ['待审片', '已通过', '需修改', '已发布'];
  let videos = [];
  let storageInfo = { storage: 'd1', totalBytes: 0, storageLimitBytes: 500 * 1024 * 1024 };
  let loaded = false;
  let loading = false;
  let groupFilter = '';
  let statusFilter = '';
  let searchQuery = '';
  let activeVideoId = '';

  const formatMB = bytes => (Number(bytes || 0) / 1048576).toFixed(1) + ' MB';

  function bytesToBase64(uint8) {
    let bin = '';
    const step = 0x8000;
    for (let i = 0; i < uint8.length; i += step) {
      bin += String.fromCharCode(...uint8.subarray(i, i + step));
    }
    return btoa(bin);
  }

  async function uploadFileInChunks(file, mimeType, onProgress) {
    const initRes = await fetch('/api/media/upload/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name,
        mimeType,
        sizeBytes: file.size
      })
    });
    const initData = await initRes.json();
    if (!initRes.ok) throw new Error(initData.message || '初始化上传失败');

    const buf = new Uint8Array(await file.arrayBuffer());
    const { fileId, chunkSize, chunkCount } = initData;
    for (let i = 0; i < chunkCount; i++) {
      const slice = buf.subarray(i * chunkSize, Math.min(buf.length, (i + 1) * chunkSize));
      const chunkRes = await fetch('/api/media/upload/chunk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId,
          chunkIndex: i,
          dataB64: bytesToBase64(slice)
        })
      });
      if (!chunkRes.ok) {
        const err = await chunkRes.json().catch(() => ({}));
        throw new Error(err.message || `分片 ${i + 1}/${chunkCount} 上传失败`);
      }
      if (onProgress) onProgress(i + 1, chunkCount);
    }
    return fileId;
  }

  function ensureDialogs() {
    let playerDialog = document.getElementById('vp-player-dialog');
    if (!playerDialog) {
      playerDialog = document.createElement('dialog');
      playerDialog.id = 'vp-player-dialog';
      playerDialog.className = 'vp-dialog';
      playerDialog.innerHTML = `
        <div class="vp-dialog-head">
          <h2 id="vp-player-title">视频预览</h2>
          <div style="display:flex;gap:8px;align-items:center;">
            <a id="vp-download-link" class="secondary" download style="text-decoration:none;">下载成片</a>
            <button type="button" class="secondary" id="vp-player-close">关闭</button>
          </div>
        </div>
        <div class="vp-player-layout">
          <div class="vp-player-stage">
            <video id="vp-video-el" class="vp-video-player" controls playsinline preload="metadata"></video>
            <small id="vp-player-spec" style="color:#5b6e62;"></small>
          </div>
          <div class="vp-review-panel" id="vp-review-panel"></div>
        </div>`;
      document.body.append(playerDialog);
      playerDialog.querySelector('#vp-player-close').onclick = () => playerDialog.close();
      playerDialog.addEventListener('close', () => {
        const videoEl = document.getElementById('vp-video-el');
        if (videoEl) {
          videoEl.pause();
          videoEl.removeAttribute('src');
          videoEl.load();
        }
      });
    }

    let uploadDialog = document.getElementById('vp-upload-dialog');
    if (!uploadDialog) {
      uploadDialog = document.createElement('dialog');
      uploadDialog.id = 'vp-upload-dialog';
      uploadDialog.className = 'vp-dialog';
      uploadDialog.innerHTML = `
        <div class="vp-dialog-head">
          <h2>上传视频到内容预览</h2>
          <button type="button" class="secondary" id="vp-upload-close">关闭</button>
        </div>
        <form id="vp-upload-form" class="vp-upload-form">
          <label>选择成片 MP4（上限 100 MB）<input type="file" id="vp-file-video" accept="video/mp4,video/webm,video/quicktime" required></label>
          <label>选择封面图 PNG/WebP/JPG（可选）<input type="file" id="vp-file-cover" accept="image/png,image/jpeg,image/webp"></label>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;">
            <label>视频标题<input type="text" id="vp-in-title" required maxlength="160" placeholder="例如：X热议出海变现-暗黑金阶梯画中画复刻"></label>
            <label>所属分组<input type="text" id="vp-in-group" maxlength="60" value="独立复刻" placeholder="例如：独立复刻 / 猫狗BD系列"></label>
            <label>规格说明（可选）<input type="text" id="vp-in-spec" maxlength="120" placeholder="例如：1080×1920 · 30fps · 36.6s"></label>
          </div>
          <label>抖音文案 / 标签（可选）<textarea id="vp-in-douyin" rows="2" placeholder="标题 / 正文 / #标签"></textarea></label>
          <label>小红书去品牌文案 / 标签（可选）<textarea id="vp-in-xhs" rows="2" placeholder="标题 / 正文 / #标签（严格去品牌）"></textarea></label>
          <div id="vp-upload-progress" class="vp-progress-wrap" hidden>
            <span id="vp-upload-status">准备上传…</span>
            <div class="vp-progress-bar"><div id="vp-upload-bar" class="vp-progress-fill"></div></div>
          </div>
          <div class="actions">
            <button type="submit" class="primary" id="vp-upload-submit">开始分片上传</button>
          </div>
        </form>`;
      document.body.append(uploadDialog);
      uploadDialog.querySelector('#vp-upload-close').onclick = () => uploadDialog.close();
      uploadDialog.querySelector('#vp-file-video').addEventListener('change', event => {
        const f = event.target.files?.[0];
        const titleInput = uploadDialog.querySelector('#vp-in-title');
        if (f && !titleInput.value.trim()) {
          titleInput.value = f.name.replace(/\.[^.]+$/, '');
        }
      });
      uploadDialog.querySelector('#vp-upload-form').addEventListener('submit', async event => {
        event.preventDefault();
        const videoFile = uploadDialog.querySelector('#vp-file-video').files?.[0];
        const coverFile = uploadDialog.querySelector('#vp-file-cover').files?.[0];
        const title = uploadDialog.querySelector('#vp-in-title').value.trim();
        const groupName = uploadDialog.querySelector('#vp-in-group').value.trim() || '成片';
        const specText = uploadDialog.querySelector('#vp-in-spec').value.trim();
        const douyinBody = uploadDialog.querySelector('#vp-in-douyin').value.trim();
        const xhsBody = uploadDialog.querySelector('#vp-in-xhs').value.trim();
        if (!videoFile || !title) return;

        const submitBtn = uploadDialog.querySelector('#vp-upload-submit');
        const progressBox = uploadDialog.querySelector('#vp-upload-progress');
        const statusText = uploadDialog.querySelector('#vp-upload-status');
        const bar = uploadDialog.querySelector('#vp-upload-bar');
        submitBtn.disabled = true;
        progressBox.hidden = false;
        bar.style.width = '0%';
        try {
          let coverFileId = '';
          if (coverFile) {
            statusText.textContent = '正在上传封面…';
            coverFileId = await uploadFileInChunks(coverFile, coverFile.type || 'image/png', (done, total) => {
              bar.style.width = Math.round((done / total) * 15) + '%';
            });
          }
          const videoFileId = await uploadFileInChunks(videoFile, videoFile.type || 'video/mp4', (done, total) => {
            const pct = 15 + Math.round((done / total) * 80);
            bar.style.width = pct + '%';
            statusText.textContent = `正在上传视频分片 ${done} / ${total}…`;
          });
          statusText.textContent = '正在登记成片信息…';
          const saveRes = await fetch('/api/media/videos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title,
              groupName,
              specText: specText || formatMB(videoFile.size),
              videoFileId,
              coverFileId,
              douyinBody,
              xhsBody
            })
          });
          const saveData = await saveRes.json();
          if (!saveRes.ok) throw new Error(saveData.message || '保存视频条目失败');
          bar.style.width = '100%';
          uploadDialog.close();
          event.target.reset();
          progressBox.hidden = true;
          toast('视频已上传到内容预览');
          await loadVideos(true);
        } catch (err) {
          statusText.textContent = '上传失败：' + (err.message || '未知错误');
          toast(err.message || '上传失败');
        } finally {
          submitBtn.disabled = false;
        }
      });
    }
    return { playerDialog, uploadDialog };
  }

  function filteredVideos() {
    const q = searchQuery.trim().toLowerCase();
    return videos.filter(v => {
      if (groupFilter && v.groupName !== groupFilter) return false;
      if (statusFilter && v.status !== statusFilter) return false;
      if (!q) return true;
      return [v.title, v.groupName, v.specText, v.douyinTitle, v.douyinBody, v.xhsTitle, v.xhsBody, v.notes]
        .join(' ').toLowerCase().includes(q);
    });
  }

  function openPlayer(videoId) {
    const video = videos.find(v => v.id === videoId);
    if (!video) return;
    activeVideoId = video.id;
    const { playerDialog } = ensureDialogs();
    const titleEl = document.getElementById('vp-player-title');
    const videoEl = document.getElementById('vp-video-el');
    const dlEl = document.getElementById('vp-download-link');
    const specEl = document.getElementById('vp-player-spec');
    const reviewEl = document.getElementById('vp-review-panel');

    titleEl.textContent = video.title;
    if (video.coverUrl) videoEl.poster = video.coverUrl;
    else videoEl.removeAttribute('poster');
    videoEl.src = video.videoUrl;
    dlEl.href = video.videoUrl;
    dlEl.download = video.title + '.mp4';
    specEl.textContent = [video.groupName, video.durationText, video.specText].filter(Boolean).join(' · ');

    const dyPackage = [video.douyinTitle, video.douyinBody, video.douyinTags].filter(Boolean).join('\n\n');
    const xhsPackage = [video.xhsTitle, video.xhsBody, video.xhsTags].filter(Boolean).join('\n\n');

    reviewEl.innerHTML = `
      <div style="display:grid;gap:8px;">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <label style="margin:0;flex:1;min-width:140px;">审片状态
            <select id="vp-review-status">
              ${STATUS_OPTIONS.map(s => `<option value="${esc(s)}" ${video.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
          </label>
          <button type="button" class="primary" id="vp-review-save" style="margin-top:18px;">保存审片状态</button>
          <button type="button" class="secondary" id="vp-review-delete" style="margin-top:18px;color:#b91c1c;">删除</button>
        </div>
        <label style="margin:0;">修改意见 / 审片备注
          <textarea id="vp-review-notes" rows="2" placeholder="记录时间码或修改建议…">${esc(video.notes || '')}</textarea>
        </label>
      </div>
      ${dyPackage ? `
        <div class="vp-copy-card">
          <div class="vp-copy-card-head">
            <strong>抖音发布包</strong>
            <button type="button" class="secondary" data-vp-copy="dy">复制抖音文案</button>
          </div>
          <pre>${esc(dyPackage)}</pre>
        </div>` : ''}
      ${xhsPackage ? `
        <div class="vp-copy-card">
          <div class="vp-copy-card-head">
            <strong>小红书发布包（去品牌）</strong>
            <button type="button" class="secondary" data-vp-copy="xhs">复制小红书文案</button>
          </div>
          <pre>${esc(xhsPackage)}</pre>
        </div>` : ''}
    `;

    reviewEl.querySelectorAll('[data-vp-copy]').forEach(btn => {
      btn.onclick = async () => {
        const text = btn.dataset.vpCopy === 'dy' ? dyPackage : xhsPackage;
        try {
          await navigator.clipboard.writeText(text);
          toast('已复制发布文案');
        } catch {
          toast('复制失败，请手动选中复制');
        }
      };
    });

    reviewEl.querySelector('#vp-review-save').onclick = async () => {
      const nextStatus = reviewEl.querySelector('#vp-review-status').value;
      const nextNotes = reviewEl.querySelector('#vp-review-notes').value;
      const res = await fetch('/api/media/videos/' + encodeURIComponent(video.id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus, notes: nextNotes })
      });
      const data = await res.json();
      if (!res.ok) { toast(data.message || '保存失败'); return; }
      const idx = videos.findIndex(v => v.id === video.id);
      if (idx >= 0) videos[idx] = data.video;
      render();
      toast('审片状态已保存');
    };

    reviewEl.querySelector('#vp-review-delete').onclick = async () => {
      if (!confirm(`确定删除成片「${video.title}」？`)) return;
      const res = await fetch('/api/media/videos/' + encodeURIComponent(video.id), { method: 'DELETE' });
      if (!res.ok) { toast('删除失败'); return; }
      playerDialog.close();
      videos = videos.filter(v => v.id !== video.id);
      render();
      toast('已删除');
    };

    playerDialog.showModal();
  }

  function render() {
    if (root.hidden) return;
    const prevFocus = document.activeElement?.id === 'vp-search-input';
    const selStart = prevFocus ? document.activeElement.selectionStart : null;
    const selEnd = prevFocus ? document.activeElement.selectionEnd : null;
    const groups = [...new Set(videos.map(v => v.groupName).filter(Boolean))];
    const rows = filteredVideos();
    const storageLabel = storageInfo.storage === 'r2'
      ? `R2 存储 · 已存 ${formatMB(storageInfo.totalBytes)}`
      : `D1 媒体库 · 已用 ${formatMB(storageInfo.totalBytes)} / ${formatMB(storageInfo.storageLimitBytes)}`;

    root.innerHTML = `
      <div class="panel">
        <div class="vp-toolbar">
          <div>
            <h2 style="margin:0 0 4px;">成片内容预览库</h2>
            <div class="vp-summary">
              <span>共 ${videos.length} 条成片</span>
              <span class="vp-storage-pill">${esc(storageLabel)}</span>
            </div>
          </div>
          <div class="actions" style="margin:0;">
            <button type="button" class="secondary" id="vp-refresh-btn">${loading ? '载入中…' : '刷新列表'}</button>
            <button type="button" class="primary" id="vp-upload-open">+ 上传新视频</button>
          </div>
        </div>

        <div class="vp-filters">
          <div class="vp-chips" role="group" aria-label="按系列分组筛选">
            <button type="button" class="vp-chip" aria-pressed="${groupFilter === ''}" data-vp-group="">全部 (${videos.length})</button>
            ${groups.map(g => {
              const count = videos.filter(v => v.groupName === g).length;
              return `<button type="button" class="vp-chip" aria-pressed="${groupFilter === g}" data-vp-group="${esc(g)}">${esc(g)} (${count})</button>`;
            }).join('')}
          </div>
          <div class="vp-search-group">
            <select id="vp-status-filter" aria-label="按审片状态筛选">
              <option value="">全部状态</option>
              ${STATUS_OPTIONS.map(s => `<option value="${esc(s)}" ${statusFilter === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
            <input type="search" id="vp-search-input" value="${esc(searchQuery)}" placeholder="搜索标题、分组或文案…">
          </div>
        </div>

        ${rows.length ? `
          <div class="vp-grid">
            ${rows.map(v => `
              <article class="vp-card">
                <button type="button" class="vp-card-trigger" data-vp-open="${esc(v.id)}" aria-label="播放预览：${esc(v.title)}">
                  <div class="vp-thumb">
                    ${v.coverUrl ? `<img src="${esc(v.coverUrl)}" alt="${esc(v.title)}" loading="lazy">` : `<div class="vp-thumb-placeholder">暂无封面</div>`}
                    <span class="vp-status-badge" data-status="${esc(v.status)}">${esc(v.status)}</span>
                    ${v.durationText ? `<span class="vp-duration-badge">${esc(v.durationText)}</span>` : ''}
                    <span class="vp-play-badge" aria-hidden="true">▶</span>
                  </div>
                  <div class="vp-card-body">
                    <div class="vp-card-meta">
                      <span>${esc(v.groupName || '成片')}</span>
                    </div>
                    <h3 class="vp-card-title">${esc(v.title)}</h3>
                    ${v.specText ? `<div class="vp-card-spec">${esc(v.specText)}</div>` : ''}
                  </div>
                </button>
              </article>
            `).join('')}
          </div>
        ` : `<div class="empty">${loaded ? '暂无符合条件的成片，点击右上角「+ 上传新视频」或用上传脚本推送。' : '正在加载内容预览列表…'}</div>`}
      </div>
    `;

    root.querySelector('#vp-refresh-btn').onclick = () => loadVideos(true);
    root.querySelector('#vp-upload-open').onclick = () => ensureDialogs().uploadDialog.showModal();
    root.querySelectorAll('[data-vp-group]').forEach(btn => {
      btn.onclick = () => { groupFilter = btn.dataset.vpGroup; render(); };
    });
    root.querySelector('#vp-status-filter').onchange = event => { statusFilter = event.target.value; render(); };
    root.querySelector('#vp-search-input').oninput = event => { searchQuery = event.target.value; render(); };
    root.querySelectorAll('[data-vp-open]').forEach(btn => {
      btn.onclick = () => openPlayer(btn.dataset.vpOpen);
    });
    if (prevFocus) {
      const input = root.querySelector('#vp-search-input');
      if (input) {
        input.focus({ preventScroll: true });
        if (selStart !== null && selEnd !== null) input.setSelectionRange(selStart, selEnd);
      }
    }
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
        storageInfo = {
          storage: data.storage || 'd1',
          totalBytes: Number(data.totalBytes || 0),
          storageLimitBytes: Number(data.storageLimitBytes || 500 * 1024 * 1024)
        };
        loaded = true;
      }
    } catch {
      /* Ignore offline / preview fallback. */
    } finally {
      loading = false;
      render();
    }
  }

  document.querySelector('.nav[data-view="video-preview"]')?.addEventListener('click', () => {
    render();
    void loadVideos(!loaded);
  });
  document.addEventListener('workspace-loaded', () => {
    if (!root.hidden) void loadVideos(true);
  });
  if (!root.hidden) void loadVideos(true);
})();
