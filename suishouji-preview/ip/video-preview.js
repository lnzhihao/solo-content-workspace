(() => {
  const root = document.getElementById('video-preview');
  if (!root) return;

  const STATUS_OPTIONS = ['待审片', '审核通过', '已通过', '需修改', '已排期', '已发布', '已淘汰'];
  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const SWR_CACHE_KEY = 'pa-video-preview-swr-v1';
  const ACCEL_BASE = 'http://127.0.0.1:8769';
  const ACCEL_START_CMD = 'nohup node /Users/linzhihao/Desktop/codex/solo-content-workspace/scripts/local-media-accelerator.mjs </dev/null >/tmp/local-media-accelerator.log 2>&1 &';
  const ULTRA_FALLBACK_RE = /google\s*flow|veo\s*\d*|omni\s*1\.2|gemini.*image|nano\s*banana|google\s*(?:ai\s*)?ultra|google\s*套餐|猫狗bd/i;

  let videos = [];
  let storageInfo = { storage: 'd1', totalBytes: 0, d1Bytes: 0, storageLimitBytes: 500 * 1024 * 1024 };
  let loaded = false;
  let networkFetched = false;
  let loading = false;
  let dateFilter = '';
  let groupFilter = '';
  let statusFilter = '';
  let requesterFilter = '';
  let featuredOnly = false;
  let ultraOnly = false;
  let noBgmOnly = false;
  let noVoiceOnly = false;
  const DEFAULT_PINNED_VOICE_TRACK = {
    id: 'male-qn-jingying-jingpin',
    name: '精英青年音色-beta',
    lang: '中文',
    gender: '男声',
    scene: '商业干货/个人IP',
    pinned: true,
    speed: 1.14
  };
  let uploadBgmTrack = null;
  let uploadVoiceTrack = { ...DEFAULT_PINNED_VOICE_TRACK };
  let searchQuery = '';
  let activeVideoId = '';
  let playbackRate = 1;
  let searchTimer = null;
  let localAccelOnline = false;
  let lastAccelProbeAt = 0;
  let accelProbing = false;
  const prewarmedIds = new Set();
  const collapsedDates = new Set();

  function parseIterationMeta(video) {
    if (typeof globalThis.PromptSkillLibrary?.parseIterationMeta === 'function') {
      return globalThis.PromptSkillLibrary.parseIterationMeta(video);
    }
    return {
      version: '',
      scoreText: '',
      scoreValue: null,
      fpsText: '',
      fps: null,
      badges: [],
      hasIterationRecord: false,
      timelineText: '',
      highlights: []
    };
  }

  function renderIterPills(badges, extraClass = '') {
    if (!Array.isArray(badges) || !badges.length) return '';
    return `<div class="vp-iter-pills ${extraClass}">${badges.map(b => `<span class="vp-iter-pill is-${esc(b.tone || 'neutral')}">${esc(b.label)}</span>`).join('')}</div>`;
  }

  function hasVideoBgm(v) {
    return Boolean(v?.bgmTrack && (v.bgmTrack.title || v.bgmTrack.audioUrl));
  }

  function hasVideoVoice(v) {
    return Boolean(v?.voiceTrack && (v.voiceTrack.id || v.voiceTrack.name));
  }

  function getPinnedVoicesList() {
    if (typeof globalThis.ProcessingCenter?.getPinnedVoices === 'function') {
      return globalThis.ProcessingCenter.getPinnedVoices();
    }
    if (Array.isArray(globalThis.PinnedVoices) && globalThis.PinnedVoices.length) {
      return globalThis.PinnedVoices;
    }
    return [
      { ...DEFAULT_PINNED_VOICE_TRACK, pinnedLabel: '固定男声 · #64标杆认可' },
      { id: 'Chinese (Mandarin)_Reliable_Executive', name: '沉稳高管', lang: '中文', gender: '男声', scene: '商业干货/个人IP', pinned: true, speed: 1.12, pinnedLabel: '固定男声' },
      { id: 'Chinese (Mandarin)_Male_Announcer', name: '播报男声', lang: '中文', gender: '男声', scene: '沉稳叙事/深度拆解', pinned: true, speed: 1.12, pinnedLabel: '固定男声' }
    ];
  }

  function getTestVoicePresets() {
    const pinned = getPinnedVoicesList().map(v => ({ ...v, isMaleDefault: true }));
    const femaleTests = [
      { id: 'female-shaonv-jingpin', name: '少女音色-beta', lang: '中文', gender: '女声', scene: '女声口播测试(Nana v6 EQ)', pinned: false, speed: 1.22, pinnedLabel: '女声测试 · 1.22x Nana v6 EQ' },
      { id: 'female-yujie-jingpin', name: '御姐音色-beta', lang: '中文', gender: '女声', scene: '女声口播测试(干练)', pinned: false, speed: 1.16, pinnedLabel: '女声测试 · 1.16x 干练' },
      { id: 'Chinese (Mandarin)_News_Anchor', name: '新闻女声', lang: '中文', gender: '女声', scene: '女声口播测试(播音)', pinned: false, speed: 1.14, pinnedLabel: '女声测试 · 1.14x 播音' }
    ];
    return { pinned, femaleTests };
  }

  function isGoogleUltraVideo(v) {
    if (globalThis.ProcessingUtils?.isGoogleUltraDirect) {
      return globalThis.ProcessingUtils.isGoogleUltraDirect(v);
    }
    return ULTRA_FALLBACK_RE.test([v?.groupName, v?.title, v?.specText].filter(Boolean).join(' '));
  }

  function cloudThumbUrl(v) {
    const coverDriveId = extractDriveId(v?.coverUrl);
    if (coverDriveId) return `/api/media/gdrive-thumb/${encodeURIComponent(coverDriveId)}`;
    const rawCover = String(v?.coverUrl || '').trim();
    if (rawCover) {
      if (rawCover.startsWith('/')) return rawCover;
      if (/^https?:\/\//i.test(rawCover)) return `/api/media/cover-proxy?url=${encodeURIComponent(rawCover)}`;
    }
    const videoDriveId = extractDriveId(v?.videoUrl);
    return videoDriveId ? `/api/media/gdrive-thumb/${encodeURIComponent(videoDriveId)}` : '';
  }

  function cloudStreamUrl(v) {
    const isGdrive = v?.storageProvider === 'gdrive' || /drive\.google\.com/i.test(v?.videoUrl || '');
    if (!isGdrive) return '';
    const driveId = extractDriveId(v?.videoUrl);
    return driveId ? `/api/media/gdrive-stream/${encodeURIComponent(driveId)}` : '';
  }

  function localThumbUrl(v) {
    if (!localAccelOnline || !v?.sourcePath) return '';
    return `${ACCEL_BASE}/thumb?path=${encodeURIComponent(v.sourcePath)}`;
  }

  function localStreamUrl(v) {
    if (!localAccelOnline || !v?.sourcePath) return '';
    return `${ACCEL_BASE}/stream?path=${encodeURIComponent(v.sourcePath)}`;
  }

  function hydrateFromCache() {
    try {
      const raw = localStorage.getItem(SWR_CACHE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.videos) && parsed.videos.length) {
        videos = parsed.videos;
        if (parsed.storageInfo && typeof parsed.storageInfo === 'object') {
          storageInfo = { ...storageInfo, ...parsed.storageInfo };
        }
        loaded = true;
      }
    } catch {
      /* Ignore corrupted SWR cache. */
    }
  }

  function persistSwrCache() {
    try {
      localStorage.setItem(SWR_CACHE_KEY, JSON.stringify({
        videos,
        storageInfo,
        cachedAt: Date.now()
      }));
    } catch {
      /* Ignore quota errors. */
    }
  }

  function shouldProbeLocalAccel() {
    const h = String(globalThis.location?.hostname || '');
    if (h === 'localhost' || h === '127.0.0.1') return true;
    try { localStorage.removeItem('pa-enable-local-accel'); } catch { /* ignore */ }
    return false;
  }

  async function probeLocalAccelerator(force = false) {
    if (!shouldProbeLocalAccel()) {
      localAccelOnline = false;
      return false;
    }
    if (accelProbing) return localAccelOnline;
    if (!force && Date.now() - lastAccelProbeAt < 15000) return localAccelOnline;
    accelProbing = true;
    const prev = localAccelOnline;
    try {
      const res = await fetch(`${ACCEL_BASE}/health`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(1500)
      });
      const data = res.ok ? await res.json().catch(() => null) : null;
      localAccelOnline = Boolean(res.ok && data?.ok);
    } catch {
      localAccelOnline = false;
    } finally {
      lastAccelProbeAt = Date.now();
      accelProbing = false;
    }
    if (prev !== localAccelOnline && !root.hidden) {
      render();
    }
    return localAccelOnline;
  }

  function prewarmVideo(video) {
    const url = localStreamUrl(video) || cloudStreamUrl(video);
    if (!url || prewarmedIds.has(video.id)) return;
    prewarmedIds.add(video.id);
    void fetch(url, {
      headers: { Range: 'bytes=0-131071' },
      signal: AbortSignal.timeout(2500)
    }).catch(() => {});
  }

  hydrateFromCache();

  const formatMB = bytes => (Number(bytes || 0) / 1048576).toFixed(1) + ' MB';

  function buildVideoCodes(list) {
    const ordered = [...list].sort((a, b) =>
      String(getVideoDate(a)).localeCompare(String(getVideoDate(b))) ||
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
      String(a.id || '').localeCompare(String(b.id || ''))
    );
    const map = new Map();
    ordered.forEach((v, idx) => {
      map.set(v.id, '#' + String(idx + 1).padStart(2, '0'));
    });
    return map;
  }

  function getVideoCode(videoId, codeMap = buildVideoCodes(videos)) {
    return codeMap.get(videoId) || '#00';
  }

  function todayBeijingYMD() {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function normalizeRequester(v = {}) {
    const direct = String(v?.requester || v?.sender || v?.feishuOrigin?.sender || '').trim();
    if (direct) {
      if (/\bruby\b/i.test(direct)) return 'ruby';
      if (/(?:^|[^a-z0-9])pp(?:$|[^a-z0-9])/i.test(direct)) return 'pp';
      return 'xisha';
    }
    const haystack = [v?.groupName, v?.title, v?.notes, v?.id].filter(Boolean).join(' ');
    if (/团队派单\s*[·:：]\s*ruby|\bruby\b/i.test(haystack)) return 'ruby';
    if (/团队派单\s*[·:：]\s*pp|(?:^|[^a-z0-9])pp(?:$|[^a-z0-9])/i.test(haystack)) return 'pp';
    return 'xisha';
  }

  function resolveCreditsInfo(v = {}) {
    const rawActual = v?.actualCredits;
    if (rawActual !== undefined && rawActual !== null && rawActual !== '' && Number.isFinite(Number(rawActual)) && Number(rawActual) >= 0) {
      const val = Math.round(Number(rawActual));
      const note = typeof v?.estimatedCreditsNote === 'string' && v.estimatedCreditsNote.trim()
        ? v.estimatedCreditsNote.trim()
        : (val === 0 ? 'Google One 实耗 0 积分（代码动效/套餐内）' : `Google One 实耗 ${val} 积分`);
      return { credits: val, mode: 'actual', label: `实耗 ${val} 分`, note };
    }
    const raw = v?.estimatedCredits;
    if (raw !== undefined && raw !== null && raw !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 0) {
      const val = Math.round(Number(raw));
      const mode = v?.creditsSource === 'actual' ? 'actual' : 'estimated';
      const note = typeof v?.estimatedCreditsNote === 'string' && v.estimatedCreditsNote.trim()
        ? v.estimatedCreditsNote.trim()
        : (val === 0 ? '0 Flow 积分（Ultra 套餐 · TTS约¥0.30）' : `约 ${val} Flow 积分`);
      return { credits: val, mode, label: mode === 'actual' ? `实耗 ${val} 分` : `预估 ${val} 分`, note };
    }
    const text = [v?.groupName, v?.title, v?.specText].filter(Boolean).join(' ');
    if (/google\s*flow\s*3d资产|\+\s*google\s*flow\s*3d/i.test(text) || v?.id === 'vid-20261208-62') {
      return { credits: 10, mode: 'estimated', label: '预估 10 分', note: '约 10 Flow 积分（1个 Flow 3D 镜头 + Remotion）' };
    }
    if (/\bveo\s*3\.?1\b|google\s*flow|flow\s*1:1|猫狗bd|ai太极|ai漫剧与拟人动画|ai视频与短剧特效|ai绘画与视觉设计/i.test(text)) {
      const durSec = parseDurationSeconds(v?.durationText || (/([\d.]+)\s*s\b/i.exec(v?.specText || '')?.[1] ? `${/([\d.]+)\s*s\b/i.exec(v?.specText || '')[1]}s` : ''));
      const shots = Math.max(2, Math.min(20, Math.round((durSec || 16) / 8)));
      const credits = shots * 10;
      return { credits, mode: 'estimated', label: `预估 ${credits} 分`, note: `约 ${credits} Flow 积分（${shots}镜 × 10分）` };
    }
    return { credits: 0, mode: 'estimated', label: '预估 0 分', note: '0 Flow 积分（Ultra 套餐 · TTS约¥0.30）' };
  }

  function resolveProductionTime(v = {}) {
    const explicit = typeof v?.productionTime === 'string' ? v.productionTime.trim() : '';
    if (explicit) {
      return { full: explicit, short: explicit.length >= 16 ? explicit.slice(5, 16) : explicit };
    }
    const raw = String(v?.createdAt || v?.updatedAt || '').trim();
    if (raw) {
      if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(raw)) {
        const normalized = raw.length === 16 ? raw + ':00' : raw;
        const utcMs = Date.parse(normalized.replace(' ', 'T') + 'Z');
        const rawUpdated = String(v?.updatedAt || '').trim();
        const updatedIso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(rawUpdated)
          ? (rawUpdated.length === 16 ? rawUpdated + ':00' : rawUpdated).replace(' ', 'T') + 'Z'
          : rawUpdated;
        const updatedMs = rawUpdated ? Date.parse(updatedIso) : NaN;
        if (Number.isFinite(utcMs)) {
          const full = (utcMs > Date.now() + 300000 || (Number.isFinite(updatedMs) && utcMs > updatedMs + 3600000))
            ? raw.slice(0, 16)
            : new Date(utcMs + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
          return { full, short: full.slice(5, 16) };
        }
      }
      const parsed = Date.parse(raw);
      if (Number.isFinite(parsed)) {
        const full = new Date(parsed + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
        return { full, short: full.slice(5, 16) };
      }
    }
    const dateOnly = getVideoDate(v);
    return { full: dateOnly, short: /^\d{4}-/.test(dateOnly) ? dateOnly.slice(5) : dateOnly };
  }

  function getVideoDate(v) {
    if (v?.workDate && /^\d{4}-\d{2}-\d{2}$/.test(v.workDate)) return v.workDate;
    const m = typeof v?.id === 'string' ? /(?:^|-)(\d{4})(\d{2})(\d{2})(?:-|$)/.exec(v.id) : null;
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    const raw = String(v?.createdAt || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '未标注日期';
  }

  function parseDurationSeconds(text) {
    const s = String(text || '').trim();
    if (!s) return 0;
    const parts = s.split(':').map(Number);
    if (parts.length === 2 && parts.every(Number.isFinite)) return parts[0] * 60 + parts[1];
    if (parts.length === 3 && parts.every(Number.isFinite)) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    const secMatch = /([\d.]+)\s*s/i.exec(s);
    return secMatch ? Number(secMatch[1]) || 0 : 0;
  }

  function formatTotalDuration(totalSec) {
    const sec = Math.round(Number(totalSec || 0));
    if (sec <= 0) return '';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const r = sec % 60;
    if (h > 0) return `${h}时${m}分`;
    if (m > 0) return r > 0 ? `${m}分${r}秒` : `${m}分`;
    return `${r}秒`;
  }

  function formatDateHeading(ymd) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
    const dt = new Date(ymd + 'T00:00:00+08:00');
    if (Number.isNaN(dt.getTime())) return ymd;
    return `${ymd}（${WEEKDAYS[dt.getUTCDay()]}）`;
  }

  function formatTimecode(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds || 0)));
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `[${mm}:${ss}]`;
  }

  function summarizeDay(list) {
    const byStatus = { '待审片': 0, '已通过': 0, '需修改': 0, '已发布': 0 };
    let totalBytes = 0;
    let totalSec = 0;
    for (const v of list) {
      byStatus[v.status] = (byStatus[v.status] || 0) + 1;
      totalBytes += Number(v.videoSizeBytes || 0);
      totalSec += parseDurationSeconds(v.durationText);
    }
    return { count: list.length, totalBytes, totalSec, byStatus };
  }

  function buildRevisionCommand(video, statusOverride, notesOverride, dateOverride) {
    const status = statusOverride ?? video.status;
    const notes = (notesOverride ?? video.notes ?? '').trim();
    const date = (dateOverride ?? getVideoDate(video)).trim();
    return [
      '[点对点改片]',
      `片号：${video.id}`,
      `日期：${date}`,
      `标题：${video.title}`,
      `分组：${video.groupName || '成片'}`,
      `状态：${status}`,
      `源文件：${video.sourcePath || '（网页上传，无本地路径）'}`,
      `修改意见：${notes || '（请在此补充时间码与具体修改要求）'}`
    ].join('\n');
  }

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
    } catch {
      toast('复制失败，请手动选中复制');
    }
  }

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

  function extractDriveId(input) {
    const raw = String(input || '').trim();
    if (!raw) return '';
    const m = /\/d\/([A-Za-z0-9_-]{10,})/.exec(raw) || /[?&]id=([A-Za-z0-9_-]{10,})/.exec(raw);
    if (m) return m[1];
    return /^[A-Za-z0-9_-]{15,}$/.test(raw) ? raw : '';
  }

  function ensureDialogs() {
    let playerDialog = document.getElementById('vp-player-dialog');
    if (!playerDialog) {
      playerDialog = document.createElement('dialog');
      playerDialog.id = 'vp-player-dialog';
      playerDialog.className = 'vp-dialog';
      playerDialog.innerHTML = `
        <div class="vp-dialog-head">
          <div class="vp-dialog-title-wrap">
            <div class="vp-player-heading">
              <h2 id="vp-player-title">视频预览</h2>
              <div class="vp-iter-pills vp-player-badges" id="vp-player-badges" hidden></div>
            </div>
            <div class="vp-nav-btns">
              <button type="button" class="secondary vp-mini-btn" id="vp-prev-btn" title="上一条 [K]">← [K]</button>
              <button type="button" class="secondary vp-mini-btn" id="vp-next-btn" title="下一条 [J]">[J] →</button>
            </div>
          </div>
          <div class="vp-dialog-head-ops">
            <a id="vp-drive-open-link" class="secondary vp-mini-btn" target="_blank" rel="noopener noreferrer" hidden style="text-decoration:none;">Drive ↗</a>
            <a id="vp-download-link" class="secondary vp-mini-btn" download style="text-decoration:none;">下载</a>
            <button type="button" class="secondary vp-mini-btn" id="vp-player-close">关闭</button>
          </div>
        </div>
        <div class="vp-player-layout">
          <div class="vp-player-stage">
            <video id="vp-video-el" class="vp-video-player" controls playsinline preload="metadata"></video>
            <iframe id="vp-gdrive-el" class="vp-gdrive-player" allow="autoplay; fullscreen" allowfullscreen hidden></iframe>
            <div class="vp-stage-bar">
              <div class="vp-speed-bar" id="vp-speed-bar" role="group" aria-label="倍速播放">
                ${[1, 1.25, 1.5, 2].map(r => `<button type="button" class="vp-speed-btn" data-vp-rate="${r}" aria-pressed="${r === 1}">${r}×</button>`).join('')}
              </div>
              <span class="vp-accel-mode-tag" id="vp-player-mode"></span>
            </div>
            <small id="vp-player-spec" style="color:#5b6e62;"></small>
          </div>
          <div class="vp-review-panel" id="vp-review-panel"></div>
        </div>`;
      document.body.append(playerDialog);
      playerDialog.querySelector('#vp-player-close').onclick = () => playerDialog.close();
      playerDialog.querySelector('#vp-prev-btn').onclick = () => stepActiveVideo(-1);
      playerDialog.querySelector('#vp-next-btn').onclick = () => stepActiveVideo(1);
      playerDialog.querySelectorAll('[data-vp-rate]').forEach(btn => {
        btn.onclick = () => {
          playbackRate = Number(btn.dataset.vpRate) || 1;
          const vEl = document.getElementById('vp-video-el');
          if (vEl) vEl.playbackRate = playbackRate;
          playerDialog.querySelectorAll('[data-vp-rate]').forEach(b => {
            b.setAttribute('aria-pressed', String(Number(b.dataset.vpRate) === playbackRate));
          });
        };
      });
      playerDialog.addEventListener('keydown', event => {
        const tag = event.target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (event.key === 'k' || event.key === 'K' || event.key === 'ArrowLeft') {
          event.preventDefault();
          stepActiveVideo(-1);
        } else if (event.key === 'j' || event.key === 'J' || event.key === 'ArrowRight') {
          event.preventDefault();
          stepActiveVideo(1);
        } else if (event.code === 'Space') {
          const vEl = document.getElementById('vp-video-el');
          if (vEl && !vEl.hidden) {
            event.preventDefault();
            if (vEl.paused) void vEl.play().catch(() => {});
            else vEl.pause();
          }
        }
      });
      playerDialog.addEventListener('close', () => {
        const videoEl = document.getElementById('vp-video-el');
        if (videoEl) {
          videoEl.onerror = null;
          videoEl.ontimeupdate = null;
          videoEl.pause();
          videoEl.removeAttribute('src');
          videoEl.load();
        }
        const gdriveEl = document.getElementById('vp-gdrive-el');
        if (gdriveEl) {
          gdriveEl.src = 'about:blank';
          gdriveEl.hidden = true;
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
          <h2>上传视频到样片审核</h2>
          <button type="button" class="secondary" id="vp-upload-close">关闭</button>
        </div>
        <form id="vp-upload-form" class="vp-upload-form">
          <label>Google Drive 视频链接或文件 ID（推荐 · 零占 Cloudflare 存储）<input type="text" id="vp-in-gdrive-url" placeholder="例如：https://drive.google.com/file/d/FILE_ID/view 或 FILE_ID"></label>
          <label>Google Drive 封面链接或文件 ID（可选）<input type="text" id="vp-in-gdrive-cover" placeholder="填了 Drive 视频链接时可直接填封面文件 ID"></label>
          <label>或直接选择本地成片 MP4（D1 分片，上限 100 MB）<input type="file" id="vp-file-video" accept="video/mp4,video/webm,video/quicktime"></label>
          <label>选择封面图 PNG/WebP/JPG（可选）<input type="file" id="vp-file-cover" accept="image/png,image/jpeg,image/webp"></label>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;">
            <label>视频标题<input type="text" id="vp-in-title" required maxlength="160" placeholder="例如：X热议出海变现-暗黑金阶梯画中画复刻"></label>
            <label>需求人
              <select id="vp-in-requester">
                <option value="xisha" selected>xisha</option>
                <option value="ruby">ruby</option>
                <option value="pp">pp</option>
              </select>
            </label>
            <label>单视频消耗积分（Google One 实耗/预估，留空自动估算）<input type="number" id="vp-in-credits" min="0" step="1" placeholder="留空自动估算"></label>
            <label>生产日期<input type="date" id="vp-in-date" value="${todayBeijingYMD()}"></label>
            <label>所属分组<input type="text" id="vp-in-group" maxlength="60" value="独立复刻" placeholder="例如：独立复刻 / 猫狗BD系列"></label>
            <label>规格说明（可选）<input type="text" id="vp-in-spec" maxlength="120" placeholder="例如：1080×1920 · 30fps · 36.6s"></label>
          </div>
          <label>抖音文案 / 标签（可选）<textarea id="vp-in-douyin" rows="2" placeholder="标题 / 正文 / #标签"></textarea></label>
          <label>小红书去品牌文案 / 标签（可选）<textarea id="vp-in-xhs" rows="2" placeholder="标题 / 正文 / #标签（严格去品牌）"></textarea></label>
          <div class="vp-upload-bgm-row">
            <span id="vp-upload-voice-label">🎙️ 固定音色：精英青年音色-beta (male-qn-jingying-jingpin) ★</span>
            <div style="display:flex;gap:6px;">
              <button type="button" class="secondary vp-mini-btn" id="vp-upload-voice-pick">🎙️ 选音色</button>
              <button type="button" class="secondary vp-mini-btn" id="vp-upload-voice-clear">清除</button>
            </div>
          </div>
          <div class="vp-upload-bgm-row">
            <span id="vp-upload-bgm-label">🎵 音乐选择：未选配（可从 2000 首免费轻音乐库选曲）</span>
            <div style="display:flex;gap:6px;">
              <button type="button" class="secondary vp-mini-btn" id="vp-upload-bgm-pick">🎵 选择音乐</button>
              <button type="button" class="secondary vp-mini-btn" id="vp-upload-bgm-clear" hidden>清除</button>
            </div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;flex-direction:row;">
            <input type="checkbox" id="vp-in-featured" style="width:auto;">
            🔥 标为重点查看（在样片审核看板中置顶高亮展示）
          </label>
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
      const syncUploadVoiceLabel = () => {
        const lbl = uploadDialog.querySelector('#vp-upload-voice-label');
        const clr = uploadDialog.querySelector('#vp-upload-voice-clear');
        if (lbl) lbl.textContent = uploadVoiceTrack ? `🎙️ 已选音色：${uploadVoiceTrack.name} (${uploadVoiceTrack.id})${uploadVoiceTrack.pinned ? ' ★' : ''}` : '🎙️ 音色选择：未指定（可从固定男声或 327 款库选配）';
        if (clr) clr.hidden = !uploadVoiceTrack;
      };
      const syncUploadBgmLabel = () => {
        const lbl = uploadDialog.querySelector('#vp-upload-bgm-label');
        const clr = uploadDialog.querySelector('#vp-upload-bgm-clear');
        if (lbl) lbl.textContent = uploadBgmTrack ? `🎵 已选音乐：${uploadBgmTrack.title}（${uploadBgmTrack.style || '轻音乐'}）` : '🎵 音乐选择：未选配（可从 2000 首免费轻音乐库选曲）';
        if (clr) clr.hidden = !uploadBgmTrack;
      };
      uploadDialog.querySelector('#vp-upload-voice-pick').onclick = () => {
        if (!globalThis.ProcessingCenter?.openVoicePicker) {
          toast('音色库组件尚未就绪，请刷新页面后重试');
          return;
        }
        globalThis.ProcessingCenter.openVoicePicker({
          title: uploadDialog.querySelector('#vp-in-title')?.value?.trim() || '新上传视频',
          currentVoice: uploadVoiceTrack,
          onSelect: async voice => {
            uploadVoiceTrack = voice;
            syncUploadVoiceLabel();
            toast(`已选配音色：${voice.name}`);
          }
        });
      };
      uploadDialog.querySelector('#vp-upload-voice-clear').onclick = () => {
        uploadVoiceTrack = null;
        syncUploadVoiceLabel();
      };
      uploadDialog.querySelector('#vp-upload-bgm-pick').onclick = () => {
        if (!globalThis.ProcessingCenter?.openBgmPicker) {
          toast('请先打开视频加工厂或刷新页面后选曲');
          return;
        }
        globalThis.ProcessingCenter.openBgmPicker({
          title: uploadDialog.querySelector('#vp-in-title')?.value?.trim() || '新上传视频',
          currentTrack: uploadBgmTrack,
          onSelect: async track => {
            uploadBgmTrack = track;
            syncUploadBgmLabel();
            toast(track ? `已选配 BGM：${track.title}` : '已清除音乐选择');
          }
        });
      };
      uploadDialog.querySelector('#vp-upload-bgm-clear').onclick = () => {
        uploadBgmTrack = null;
        syncUploadBgmLabel();
      };
      uploadDialog.querySelector('#vp-file-video').addEventListener('change', event => {
        const f = event.target.files?.[0];
        const titleInput = uploadDialog.querySelector('#vp-in-title');
        if (f && !titleInput.value.trim()) {
          titleInput.value = f.name.replace(/\.[^.]+$/, '');
        }
      });
      uploadDialog.querySelector('#vp-upload-form').addEventListener('submit', async event => {
        event.preventDefault();
        const gdriveVideoInput = uploadDialog.querySelector('#vp-in-gdrive-url').value.trim();
        const gdriveCoverInput = uploadDialog.querySelector('#vp-in-gdrive-cover').value.trim();
        const videoFile = uploadDialog.querySelector('#vp-file-video').files?.[0];
        const coverFile = uploadDialog.querySelector('#vp-file-cover').files?.[0];
        const title = uploadDialog.querySelector('#vp-in-title').value.trim();
        const requester = uploadDialog.querySelector('#vp-in-requester')?.value || 'xisha';
        const creditsInput = uploadDialog.querySelector('#vp-in-credits')?.value?.trim() || '';
        const estimatedCredits = creditsInput !== '' && Number.isFinite(Number(creditsInput)) ? Math.max(0, Math.round(Number(creditsInput))) : undefined;
        const workDate = uploadDialog.querySelector('#vp-in-date').value.trim() || todayBeijingYMD();
        const groupName = uploadDialog.querySelector('#vp-in-group').value.trim() || '成片';
        const specText = uploadDialog.querySelector('#vp-in-spec').value.trim();
        const douyinBody = uploadDialog.querySelector('#vp-in-douyin').value.trim();
        const xhsBody = uploadDialog.querySelector('#vp-in-xhs').value.trim();
        if (!title) return;

        const submitBtn = uploadDialog.querySelector('#vp-upload-submit');
        const progressBox = uploadDialog.querySelector('#vp-upload-progress');
        const statusText = uploadDialog.querySelector('#vp-upload-status');
        const bar = uploadDialog.querySelector('#vp-upload-bar');
        submitBtn.disabled = true;
        progressBox.hidden = false;
        bar.style.width = '0%';
        try {
          const driveVidId = extractDriveId(gdriveVideoInput);
          if (driveVidId) {
            const driveCovId = extractDriveId(gdriveCoverInput);
            statusText.textContent = '正在登记 Google Drive 视频…';
            bar.style.width = '80%';
            const saveRes = await fetch('/api/media/videos', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title,
                requester,
                ...(estimatedCredits !== undefined ? { actualCredits: estimatedCredits, creditsSource: 'actual', estimatedCredits } : {}),
                workDate,
                groupName,
                specText,
                storageProvider: 'gdrive',
                videoFileId: '',
                coverFileId: '',
                externalVideoUrl: `https://drive.google.com/file/d/${driveVidId}/preview`,
                externalDownloadUrl: `https://drive.google.com/uc?export=download&id=${driveVidId}`,
                externalCoverUrl: driveCovId ? `https://drive.google.com/thumbnail?id=${driveCovId}&sz=w800` : '',
                douyinBody,
                xhsBody,
                featured: Boolean(uploadDialog.querySelector('#vp-in-featured')?.checked),
                priorityLabel: uploadDialog.querySelector('#vp-in-featured')?.checked ? '重点查看' : '',
                bgmTrack: uploadBgmTrack,
                voiceTrack: uploadVoiceTrack
              })
            });
            const saveData = await saveRes.json();
            if (!saveRes.ok) throw new Error(saveData.message || '保存视频条目失败');
            bar.style.width = '100%';
            uploadDialog.close();
            event.target.reset();
            uploadBgmTrack = null;
            uploadVoiceTrack = { ...DEFAULT_PINNED_VOICE_TRACK };
            syncUploadBgmLabel();
            syncUploadVoiceLabel();
            progressBox.hidden = true;
            toast('Google Drive 视频已登记到样片审核');
            await loadVideos(true);
            return;
          }
          if (!videoFile) throw new Error('请填写 Google Drive 链接或选择本地 MP4 文件');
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
              requester,
              ...(estimatedCredits !== undefined ? { actualCredits: estimatedCredits, creditsSource: 'actual', estimatedCredits } : {}),
              workDate,
              groupName,
              specText: specText || formatMB(videoFile.size),
              videoFileId,
              coverFileId,
              douyinBody,
              xhsBody,
              featured: Boolean(uploadDialog.querySelector('#vp-in-featured')?.checked),
              priorityLabel: uploadDialog.querySelector('#vp-in-featured')?.checked ? '重点查看' : '',
              bgmTrack: uploadBgmTrack,
              voiceTrack: uploadVoiceTrack
            })
          });
          const saveData = await saveRes.json();
          if (!saveRes.ok) throw new Error(saveData.message || '保存视频条目失败');
          bar.style.width = '100%';
          uploadDialog.close();
          event.target.reset();
          uploadBgmTrack = null;
          uploadVoiceTrack = { ...DEFAULT_PINNED_VOICE_TRACK };
          syncUploadBgmLabel();
          syncUploadVoiceLabel();
          progressBox.hidden = true;
          toast('视频已上传到样片审核');
          await loadVideos(true);
        } catch (err) {
          statusText.textContent = '上传失败：' + (err.message || '未知错误');
          toast(err.message || '上传失败');
        } finally {
          submitBtn.disabled = false;
        }
      });
    }
    let knowledgeDialog = document.getElementById('vp-knowledge-dialog');
    if (!knowledgeDialog) {
      const lib = globalThis.PromptSkillLibrary || {};
      const overviewList = lib.ITERATION_OVERVIEW || [];
      const blueprints = lib.TEN_TRACK_BLUEPRINTS || [];
      const skills = lib.SKILL_TOOLKIT || [];
      const cliList = lib.QA_CLI_COMMANDS || [];
      const masterPrompt = String(lib.MASTER_PROMPT_NANA_V6 || '');
      const masterPrompts = Array.isArray(lib.MASTER_PROMPTS) && lib.MASTER_PROMPTS.length
        ? lib.MASTER_PROMPTS
        : [{
            id: 'nana-v6',
            badge: '母版 A · 暖白工程风 · 92/100',
            tone: 'green',
            title: '@nana娜娜呀 60FPS 黄金总提示词（含 v2 跨选题 6 大防坑补丁）',
            subtitle: '替换顶部【变量区】即可跨选题 1:1 生产',
            copyLabel: '一键复制完整总提示词',
            copyMsg: '已复制 Nana 60FPS 黄金总提示词',
            content: masterPrompt
          }];
      knowledgeDialog = document.createElement('dialog');
      knowledgeDialog.id = 'vp-knowledge-dialog';
      knowledgeDialog.className = 'vp-dialog vp-knowledge-dialog';
      knowledgeDialog.innerHTML = `<div class="vp-dialog-head"><div><h2 style="margin:0 0 2px;">✨ 提示词与 Skill 沉淀</h2><small style="color:#5b6e62;">16:9 暖白(92分) + 16:9 暗黑(92–96分) + 9:16 竖屏(94分) 三足鼎立 · 十大赛道蓝图 · 4 大 CLI</small></div><button type="button" class="secondary" id="vp-knowledge-close">关闭</button></div><div class="vp-knowledge-body"><div class="vp-modal-tabs vp-knowledge-tabs" role="tablist"><button type="button" class="vp-mtab is-active" data-vp-ktab="overview">迭代总览</button><button type="button" class="vp-mtab" data-vp-ktab="prompts">黄金总提示词（三足鼎立）</button><button type="button" class="vp-mtab" data-vp-ktab="skills">全局 Skill v4 与 4 大 CLI</button></div><div class="vp-kpane" data-vp-kpane="overview"><div class="vp-achieve-grid">${overviewList.map(i => `<article class="vp-achieve-card"><div class="vp-achieve-head"><strong>${esc(i.title)}</strong><span class="vp-iter-pill is-${esc(i.tone || 'green')}">${esc(i.badge)}</span></div><div class="vp-achieve-metrics">${esc(i.metrics)}</div><div class="vp-achieve-evo">${esc(i.evolution)}</div><p class="vp-achieve-note">${esc(i.note)}</p><button type="button" class="secondary vp-mini-btn vp-achieve-jump" data-vp-jump-group="${esc(i.filterPrefix ? `prefix:${i.filterPrefix}` : (i.filterGroup || ''))}">筛选定位这组视频 →</button></article>`).join('')}</div></div><div class="vp-kpane" data-vp-kpane="prompts" hidden>${masterPrompts.map(m => `<div class="vp-kblock" data-vp-master-card="${esc(m.id)}"><div class="vp-kblock-head"><div><div class="vp-master-title-row"><strong>${esc(m.title)}</strong>${m.badge ? `<span class="vp-iter-pill is-${esc(m.tone || 'blue')}">${esc(m.badge)}</span>` : ''}</div><small>${esc(m.subtitle)}</small></div><button type="button" class="primary vp-copy-action" data-vp-copy-master="${esc(m.id)}">${esc(m.copyLabel || '一键复制完整总提示词')}</button></div><details class="vp-prompt-details"><summary class="vp-prompt-summary">展开 / 收起完整提示词预览（${String(m.content || '').length} 字）</summary><pre class="vp-prompt-pre">${esc(m.content || '')}</pre></details></div>`).join('')}<div class="vp-kblock"><div class="vp-kblock-head"><div><strong>十大 AI 赛道差异化视觉蓝图（5 大视觉家族）</strong><small>按家族匹配语法、音色与纯器乐 BGM</small></div><button type="button" class="secondary vp-copy-action" data-vp-copy-lib="blueprints">复制十大赛道蓝图</button></div><div class="vp-blueprint-grid">${blueprints.map(b => `<article class="vp-blueprint-card"><div class="vp-blueprint-title">${esc(b.family)}</div><div class="vp-blueprint-tracks">${esc(b.tracks)}</div><p><b>语法：</b>${esc(b.syntax)}</p><p class="vp-blueprint-warn"><b>避坑：</b>${esc(b.pitfalls)}</p><p class="vp-blueprint-audio"><b>声音：</b>${esc(b.audio)}</p></article>`).join('')}</div></div></div><div class="vp-kpane" data-vp-kpane="skills" hidden><div class="vp-kblock"><div class="vp-kblock-head"><div><strong>4 大核心全局 Skill 能力速查（video-1to1-iteration-engine v4 三足鼎立）</strong><small>点击复制调用指令</small></div><span class="vp-iter-pill is-green">盲审准出线 ≥ 88分（标杆 ≥ 90分）</span></div><div class="vp-skill-grid">${skills.map((sk, idx) => `<article class="vp-skill-card"><div class="vp-achieve-head"><strong>${esc(sk.name)}</strong><span class="vp-iter-pill is-blue">${esc(sk.tag)}</span></div><p>${esc(sk.summary)}</p><button type="button" class="secondary vp-mini-btn" data-vp-copy-skill="${idx}">复制调用指令</button></article>`).join('')}</div></div><div class="vp-kblock"><div class="vp-kblock-head"><div><strong>4 大可执行工业化 CLI 速查（渲染 · 终混 · ROI 质检 · 盲审证据包）</strong><small>覆盖 60FPS 零漂移渲染、--post-concat 演播室终混、主舞台 ROI 空洞质检与一键证据包导出</small></div></div><div class="vp-cli-list">${cliList.map((c, idx) => `<article class="vp-cli-card"><div class="vp-kblock-head"><div><strong>${esc(c.name)}</strong><small>${esc(c.title)}</small></div><button type="button" class="secondary vp-mini-btn" data-vp-copy-cli="${idx}">一键复制命令</button></div><p class="vp-cli-desc">${esc(c.desc)}</p><pre class="vp-cli-pre">${esc(c.cmd)}</pre></article>`).join('')}</div></div></div></div>`;
      document.body.append(knowledgeDialog);
      knowledgeDialog.onclick = event => {
        const btn = event.target.closest('button');
        if (!btn) return;
        if (btn.id === 'vp-knowledge-close') { knowledgeDialog.close(); return; }
        if (btn.dataset.vpKtab) {
          const t = btn.dataset.vpKtab;
          knowledgeDialog.querySelectorAll('[data-vp-ktab]').forEach(b => b.classList.toggle('is-active', b.dataset.vpKtab === t));
          knowledgeDialog.querySelectorAll('[data-vp-kpane]').forEach(p => { p.hidden = p.dataset.vpKpane !== t; });
          return;
        }
        if (btn.dataset.vpJumpGroup) {
          groupFilter = btn.dataset.vpJumpGroup;
          dateFilter = ''; statusFilter = ''; ultraOnly = false; searchQuery = '';
          knowledgeDialog.close(); render();
          toast(`已筛选：${groupFilter.replace(/^prefix:/, '')}`);
          return;
        }
        let copyVal = '', msg = '';
        if (btn.dataset.vpCopyMaster) {
          const item = masterPrompts.find(m => m.id === btn.dataset.vpCopyMaster);
          if (item) { copyVal = String(item.content || ''); msg = item.copyMsg || `已复制 ${item.title}`; }
        } else if (btn.dataset.vpCopyLib) {
          const isMaster = btn.dataset.vpCopyLib === 'master';
          copyVal = isMaster ? masterPrompt : String(lib.TEN_TRACK_BLUEPRINTS_TEXT || '');
          msg = isMaster ? '已复制 Nana 60FPS 黄金总提示词' : '已复制十大 AI 赛道视觉蓝图';
        } else if (btn.dataset.vpCopySkill !== undefined) {
          const sk = skills[Number(btn.dataset.vpCopySkill)];
          if (sk) { copyVal = sk.prompt; msg = `已复制 ${sk.name} 调用指令`; }
        } else if (btn.dataset.vpCopyCli !== undefined) {
          const cli = cliList[Number(btn.dataset.vpCopyCli)];
          if (cli) { copyVal = cli.cmd; msg = `已复制 ${cli.name} 命令`; }
        }
        if (copyVal) {
          const orig = btn.dataset.origText || btn.textContent;
          btn.dataset.origText = orig;
          btn.textContent = '✓ 已复制';
          btn.classList.add('is-copied');
          clearTimeout(btn._copyTimer);
          btn._copyTimer = setTimeout(() => { btn.textContent = orig; btn.classList.remove('is-copied'); }, 1800);
          void copyText(copyVal, msg);
        }
      };
    }
    return { playerDialog, uploadDialog, knowledgeDialog };
  }

  function filteredVideos(codeMap = buildVideoCodes(videos)) {
    const q = searchQuery.trim().toLowerCase();
    const prefix = groupFilter.startsWith('prefix:') ? groupFilter.slice(7) : '';
    return videos.filter(v => {
      if (dateFilter && getVideoDate(v) !== dateFilter) return false;
      if (prefix) {
        if (!String(v.groupName || '').startsWith(prefix)) return false;
      } else if (groupFilter && v.groupName !== groupFilter) {
        return false;
      }
      if (statusFilter && v.status !== statusFilter) return false;
      const req = normalizeRequester(v);
      if (requesterFilter && req !== requesterFilter) return false;
      if (featuredOnly && !v.featured) return false;
      if (ultraOnly && !isGoogleUltraVideo(v)) return false;
      if (noBgmOnly && hasVideoBgm(v)) return false;
      if (noVoiceOnly && hasVideoVoice(v)) return false;
      if (!q) return true;
      const code = getVideoCode(v.id, codeMap);
      const numOnly = code.replace(/^#/, '');
      const creditsInfo = resolveCreditsInfo(v);
      const prodTime = resolveProductionTime(v);
      return [code, numOnly, v.id, getVideoDate(v), req, creditsInfo.label, prodTime.full, v.title, v.groupName, v.specText, v.sourcePath, v.douyinTitle, v.douyinBody, v.xhsTitle, v.xhsBody, v.notes]
        .join(' ').toLowerCase().includes(q);
    });
  }

  function stepActiveVideo(delta) {
    const list = filteredVideos();
    const pool = list.length ? list : videos;
    if (!pool.length) return;
    const idx = pool.findIndex(v => v.id === activeVideoId);
    const nextIdx = idx < 0 ? 0 : (idx + delta + pool.length) % pool.length;
    openPlayer(pool[nextIdx].id);
  }

  async function saveVideoReview(video, nextStatus, nextNotes, nextDate, okMsg = '审片状态与日期已保存', nextRequester) {
    const payload = { status: nextStatus, notes: nextNotes, workDate: nextDate };
    if (nextRequester) payload.requester = nextRequester;
    if (nextStatus === '审核通过' || nextStatus === '已通过') {
      payload.approvedBy = '我';
      payload.approvedAt = new Date().toISOString();
    }
    const res = await fetch('/api/media/videos/' + encodeURIComponent(video.id), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) { toast(data.message || '保存失败'); return null; }
    const idx = videos.findIndex(v => v.id === video.id);
    if (idx >= 0) videos[idx] = data.video;
    persistSwrCache();
    render();
    if (globalThis.SampleReview?.reload) void globalThis.SampleReview.reload();
    if (globalThis.PublishSchedule?.reload) void globalThis.PublishSchedule.reload();
    toast(okMsg);
    return data.video;
  }

  function openPlayer(videoId) {
    const video = videos.find(v => v.id === videoId);
    if (!video) return;
    const code = getVideoCode(video.id);
    activeVideoId = video.id;
    const { playerDialog } = ensureDialogs();
    const titleEl = document.getElementById('vp-player-title');
    const videoEl = document.getElementById('vp-video-el');
    const gdriveEl = document.getElementById('vp-gdrive-el');
    const driveOpenEl = document.getElementById('vp-drive-open-link');
    const dlEl = document.getElementById('vp-download-link');
    const specEl = document.getElementById('vp-player-spec');
    const modeEl = document.getElementById('vp-player-mode');
    const reviewEl = document.getElementById('vp-review-panel');
    const speedBar = document.getElementById('vp-speed-bar');

    const isGdrive = video.storageProvider === 'gdrive' || /drive\.google\.com/i.test(video.videoUrl || '');
    const cloudStream = cloudStreamUrl(video);
    const cloudThumb = cloudThumbUrl(video);
    const localStream = localStreamUrl(video);
    const localThumb = localThumbUrl(video);
    const iter = parseIterationMeta(video);
    titleEl.textContent = `${code} · ${video.title}`;
    const playerBadgesEl = document.getElementById('vp-player-badges');
    if (playerBadgesEl) {
      if (iter.badges.length) {
        playerBadgesEl.innerHTML = iter.badges.map(b => `<span class="vp-iter-pill is-${esc(b.tone || 'neutral')}">${esc(b.label)}</span>`).join('');
        playerBadgesEl.hidden = false;
      } else {
        playerBadgesEl.innerHTML = '';
        playerBadgesEl.hidden = true;
      }
    }

    function activateDriveFallback() {
      videoEl.onerror = null;
      videoEl.ontimeupdate = null;
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.hidden = true;
      gdriveEl.hidden = false;
      gdriveEl.src = video.videoUrl;
      if (speedBar) speedBar.hidden = true;
      if (modeEl) modeEl.textContent = 'Google Drive 预览';
      const driveId = extractDriveId(video.videoUrl);
      if (driveId) {
        driveOpenEl.hidden = false;
        driveOpenEl.href = `https://drive.google.com/file/d/${driveId}/view`;
      } else {
        driveOpenEl.hidden = true;
      }
      dlEl.href = video.downloadUrl || video.videoUrl;
      dlEl.removeAttribute('download');
      dlEl.target = '_blank';
      dlEl.rel = 'noopener noreferrer';
    }

    function playNativeStream(nextStreamUrl, nextThumbUrl, modeLabel, onErrorFallback) {
      gdriveEl.src = 'about:blank';
      gdriveEl.hidden = true;
      videoEl.hidden = false;
      if (speedBar) speedBar.hidden = false;
      if (modeEl) modeEl.textContent = '⏳ 正在加载云端视频流…';
      if (nextThumbUrl || video.coverUrl) videoEl.poster = nextThumbUrl || video.coverUrl;
      else videoEl.removeAttribute('poster');
      videoEl.muted = false;
      videoEl.volume = 1;
      videoEl.preload = 'auto';
      videoEl.onwaiting = () => { if (modeEl) modeEl.textContent = '⏳ 云端视频流缓冲中…'; };
      videoEl.oncanplay = () => { if (modeEl) modeEl.textContent = modeLabel; };
      videoEl.onplaying = () => { if (modeEl) modeEl.textContent = modeLabel; };
      videoEl.src = nextStreamUrl;
      videoEl.playbackRate = playbackRate;
      videoEl.onerror = onErrorFallback || null;
      videoEl.load();
      void videoEl.play().catch(() => {
        if (modeEl) modeEl.textContent = modeLabel + '（请点播放键）';
      });
      const driveId = extractDriveId(video.videoUrl);
      if (driveId) {
        driveOpenEl.hidden = false;
        driveOpenEl.href = `https://drive.google.com/file/d/${driveId}/view`;
      } else {
        driveOpenEl.hidden = true;
      }
      dlEl.href = nextStreamUrl;
      dlEl.download = video.title + '.mp4';
      dlEl.removeAttribute('target');
    }

    if (localStream) {
      playNativeStream(
        localStream,
        localThumb || cloudThumb,
        '⚡ 本机 NVMe 秒开直连 (<20ms)',
        () => {
          if (cloudStream) {
            playNativeStream(cloudStream, cloudThumb || localThumb, '☁️ 云端边缘缓存直连（跨设备可看）', () => {
              if (isGdrive && video.videoUrl) activateDriveFallback();
            });
          } else if (isGdrive && video.videoUrl) {
            activateDriveFallback();
          }
        }
      );
    } else if (cloudStream) {
      playNativeStream(
        cloudStream,
        cloudThumb || localThumb,
        '☁️ 云端边缘缓存直连（跨设备可看）',
        () => {
          if (isGdrive && video.videoUrl) activateDriveFallback();
        }
      );
    } else if (isGdrive) {
      activateDriveFallback();
    } else {
      gdriveEl.src = 'about:blank';
      gdriveEl.hidden = true;
      driveOpenEl.hidden = true;
      videoEl.hidden = false;
      if (speedBar) speedBar.hidden = false;
      if (modeEl) modeEl.textContent = '原生播放';
      if (video.coverUrl) videoEl.poster = video.coverUrl;
      else videoEl.removeAttribute('poster');
      videoEl.onerror = null;
      videoEl.src = video.videoUrl;
      videoEl.playbackRate = playbackRate;
      dlEl.href = video.videoUrl;
      dlEl.download = video.title + '.mp4';
      dlEl.removeAttribute('target');
    }
    const videoDate = getVideoDate(video);
    const requester = normalizeRequester(video);
    const creditsInfo = resolveCreditsInfo(video);
    const prodTime = resolveProductionTime(video);
    const shortIter = iter.badges?.[0]?.label ? ` · ${iter.badges[0].label}` : '';
    specEl.textContent = [videoDate, `需求人:${requester}`, `Google One:${creditsInfo.label}`, video.durationText, video.status || '待审片'].filter(Boolean).join(' · ') + shortIter;

    const dyPackage = [video.douyinTitle, video.douyinBody, video.douyinTags].filter(Boolean).join('\n\n');
    const xhsPackage = [video.xhsTitle, video.xhsBody, video.xhsTags].filter(Boolean).join('\n\n');

    const tcMatches = [...String(video.notes || '').matchAll(/\[(\d{1,2}):(\d{2})\]/g)];
    const tcJumpChips = tcMatches.slice(0, 8).map(m => {
      const sec = Number(m[1]) * 60 + Number(m[2]);
      return `<button type="button" class="vp-tc-jump" data-vp-seek="${sec}" title="跳转到 ${m[0]}">${m[0]}</button>`;
    }).join('');
    reviewEl.innerHTML = `
      <div class="vp-modal-tabs" role="tablist">
        <button type="button" class="vp-mtab is-active" data-vp-mtab="review">审片打点</button>
        <button type="button" class="vp-mtab" data-vp-mtab="dy">抖音文案</button>
        <button type="button" class="vp-mtab" data-vp-mtab="xhs">小红书</button>
        <button type="button" class="vp-mtab" data-vp-mtab="meta">信息</button>
      </div>
      <div class="vp-mpane" data-vp-mpane="review">
        ${(iter.hasIterationRecord || iter.timelineText) ? `
          <div class="vp-iter-summary-bar" id="vp-iter-summary-bar">
            <div class="vp-iter-summary-head">
              <strong>✨ 版本迭代演进</strong>
              ${renderIterPills(iter.badges)}
            </div>
            ${iter.timelineText ? `<div class="vp-iter-timeline">${esc(iter.timelineText)}</div>` : ''}
            ${iter.highlights.length ? `<ul class="vp-iter-highlights">${iter.highlights.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
          </div>
        ` : ''}
        <div class="vp-compact-row vp-compact-row-3">
          <label>日期<input type="date" id="vp-review-date" value="${esc(videoDate)}"></label>
          <label>状态
            <select id="vp-review-status">
              ${STATUS_OPTIONS.map(s => `<option value="${esc(s)}" ${video.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
          </label>
          <label>需求人
            <select id="vp-review-requester">
              ${['xisha', 'ruby', 'pp'].map(r => `<option value="${esc(r)}" ${requester === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="vp-audio-panel" id="vp-audio-panel">
          <div class="vp-voice-bar ${hasVideoVoice(video) ? 'has-voice' : 'no-voice'}" id="vp-voice-bar">
            <div class="vp-voice-top">
              <span class="vp-voice-title" id="vp-voice-title">${hasVideoVoice(video) ? `🎙️ ${esc(video.voiceTrack.name)} (${esc(video.voiceTrack.id)})${video.voiceTrack.pinned ? ' ★ 固定男声' : ''}` : '🎙️ 当前未标注音色（可点下方固定男声一键绑定）'}</span>
              <div class="vp-bgm-ops">
                <button type="button" class="secondary vp-mini-btn" id="vp-pick-voice">🎙️ 音色库</button>
                <button type="button" class="secondary vp-mini-btn" id="vp-append-voice-note">+ 改音色指令</button>
                <button type="button" class="secondary vp-mini-btn" id="vp-clear-voice" ${hasVideoVoice(video) ? '' : 'hidden'}>清除</button>
              </div>
            </div>
            <div class="vp-pinned-voice-chips" id="vp-pinned-voice-chips"></div>
          </div>
          <div class="vp-bgm-bar ${hasVideoBgm(video) ? 'has-bgm' : 'no-bgm'}" id="vp-bgm-bar">
            <div class="vp-bgm-info">
              <span class="vp-bgm-title" id="vp-bgm-title">${hasVideoBgm(video) ? `🎵 ${esc(video.bgmTrack.title)}${video.bgmTrack.style ? ` · ${esc(video.bgmTrack.style)}` : ''}` : '🔇 当前未选配音乐（无 BGM）'}</span>
              ${hasVideoBgm(video) && video.bgmTrack.audioUrl ? `<audio id="vp-bgm-mini-audio" controls preload="none" src="${esc(video.bgmTrack.audioUrl)}"></audio>` : ''}
            </div>
            <div class="vp-bgm-ops">
              <button type="button" class="secondary vp-mini-btn" id="vp-pick-bgm">🎵 选择音乐</button>
              <button type="button" class="secondary vp-mini-btn" id="vp-auto-bgm" title="按标题风格从 2000 首免费库智能匹配">✨ 匹配</button>
              <button type="button" class="secondary vp-mini-btn" id="vp-append-bgm-note">+ 加配乐指令</button>
              <button type="button" class="secondary vp-mini-btn" id="vp-clear-bgm" ${hasVideoBgm(video) ? '' : 'hidden'}>清除</button>
            </div>
          </div>
        </div>
        <div class="vp-notes-head">
          <label for="vp-review-notes" style="margin:0;">修改意见</label>
          <button type="button" class="secondary vp-mini-btn" id="vp-insert-tc">+ 插入时间码</button>
        </div>
        ${tcJumpChips ? `<div class="vp-tc-jump-row" aria-label="快捷时间码跳转"><span>点击跳帧：</span>${tcJumpChips}</div>` : ''}
        <textarea id="vp-review-notes" rows="3" placeholder="插入时间码记录修改点（支持快捷键 Space 暂停/播放、K/J 切换）…">${esc(video.notes || '')}</textarea>
        <div class="vp-quick-grid">
          <button type="button" class="primary" id="vp-quick-pass">✓ 通过</button>
          <button type="button" class="secondary vp-warn-btn" id="vp-quick-fix">🔧 需修改</button>
          <button type="button" class="secondary vp-retire-btn" id="vp-quick-retire">✕ 淘汰</button>
          <button type="button" class="secondary ${video.featured ? 'vp-featured-active' : ''}" id="vp-toggle-featured">${video.featured ? '🔥 已标重点' : '🔥 标为重点'}</button>
          <button type="button" class="secondary" id="vp-review-save">保存</button>
          <button type="button" class="secondary" id="vp-copy-revision">复制改片词</button>
          <button type="button" class="secondary" id="vp-open-canvas">打开画布</button>
        </div>
      </div>
      <div class="vp-mpane" data-vp-mpane="dy" hidden>
        ${dyPackage ? `
          <div class="vp-copy-card">
            <div class="vp-copy-card-head">
              <strong>抖音发布包</strong>
              <button type="button" class="secondary" data-vp-copy="dy">复制</button>
            </div>
            <pre>${esc(dyPackage)}</pre>
          </div>` : '<p class="vp-empty-pane">暂无抖音文案</p>'}
      </div>
      <div class="vp-mpane" data-vp-mpane="xhs" hidden>
        ${xhsPackage ? `
          <div class="vp-copy-card">
            <div class="vp-copy-card-head">
              <strong>小红书（去品牌）</strong>
              <button type="button" class="secondary" data-vp-copy="xhs">复制</button>
            </div>
            <pre>${esc(xhsPackage)}</pre>
          </div>` : '<p class="vp-empty-pane">暂无小红书文案</p>'}
      </div>
      <div class="vp-mpane" data-vp-mpane="meta" hidden>
        <div class="vp-id-banner">
          <div class="vp-id-row">
            <span class="vp-mono-pill">片号：${esc(video.id)}</span>
            <span class="vp-mono-pill">需求人：${esc(requester)}</span>
            <span class="vp-mono-pill ${creditsInfo.mode === 'actual' ? 'is-actual' : ''}" id="vp-meta-credits-pill">Google One：${esc(creditsInfo.label)}</span>
            <span class="vp-mono-pill">制作时间：${esc(prodTime.full)}</span>
            <span class="vp-mono-pill">日期：${esc(videoDate)}</span>
            ${video.groupName ? `<span class="vp-mono-pill">分组：${esc(video.groupName)}</span>` : ''}
            ${isGoogleUltraVideo(video) ? '<span class="vp-ultra-badge">✨ Google 套餐直出</span>' : ''}
          </div>
          <div class="vp-source-line" id="vp-meta-credits-note">积分明细：${esc(creditsInfo.note)}</div>
          <div class="vp-credits-confirm-bar">
            <label>确认单视频 Google One 实耗积分
              <input type="number" id="vp-meta-actual-credits" min="0" max="25000" step="1" value="${esc(String(video.actualCredits !== null && video.actualCredits !== undefined ? video.actualCredits : creditsInfo.credits))}">
            </label>
            <label class="vp-credits-sync-chk">
              <input type="checkbox" id="vp-meta-sync-ledger">
              同步扣减 Google One 总积分流水
            </label>
            <button type="button" class="secondary" id="vp-save-actual-credits">保存实耗</button>
          </div>
          ${video.specText ? `<div class="vp-source-line" title="${esc(video.specText)}">规格：${esc(video.specText)}</div>` : ''}
          <div class="vp-source-line" id="vp-meta-voice-line">配音音色：${hasVideoVoice(video) ? `${esc(video.voiceTrack.name)} (${esc(video.voiceTrack.id)})${video.voiceTrack.pinned ? ' · ★ 固定男声' : ''}` : '未标注（默认推荐 fixed: male-qn-jingying-jingpin）'}</div>
          <div class="vp-source-line" id="vp-meta-bgm-line">音乐选择：${hasVideoBgm(video) ? `${esc(video.bgmTrack.title)}${video.bgmTrack.style ? `（${esc(video.bgmTrack.style)}）` : ''}` : '未选配（无音乐）'}</div>
          <div class="vp-source-line">运用 Skill：video-1to1-iteration-engine · Google Flow / Remotion 60FPS · 免费轻音乐库</div>
          ${video.sourcePath ? `<div class="vp-source-line" title="${esc(video.sourcePath)}">源文件：${esc(video.sourcePath)}</div>` : ''}
          <div style="margin-top:8px;text-align:right;">
            <button type="button" class="secondary" id="vp-review-delete" style="color:#b91c1c;">彻底删除此条</button>
          </div>
        </div>
      </div>
    `;

    reviewEl.querySelectorAll('[data-vp-mtab]').forEach(tabBtn => {
      tabBtn.onclick = () => {
        const target = tabBtn.dataset.vpMtab;
        reviewEl.querySelectorAll('[data-vp-mtab]').forEach(b => b.classList.toggle('is-active', b.dataset.vpMtab === target));
        reviewEl.querySelectorAll('[data-vp-mpane]').forEach(p => { p.hidden = p.dataset.vpMpane !== target; });
      };
    });

    const tcBtn = reviewEl.querySelector('#vp-insert-tc');
    const syncTcLabel = () => {
      if (!tcBtn) return;
      tcBtn.textContent = videoEl.hidden
        ? '+ 插入当前时间码'
        : `+ 插入当前时间码 ${formatTimecode(videoEl.currentTime)}`;
    };
    videoEl.ontimeupdate = syncTcLabel;
    syncTcLabel();

    reviewEl.querySelectorAll('[data-vp-seek]').forEach(btn => {
      btn.onclick = () => {
        if (videoEl && !videoEl.hidden) {
          videoEl.currentTime = Number(btn.dataset.vpSeek || 0);
          void videoEl.play().catch(() => {});
        }
      };
    });

    reviewEl.querySelectorAll('[data-vp-copy]').forEach(btn => {
      btn.onclick = () => copyText(btn.dataset.vpCopy === 'dy' ? dyPackage : xhsPackage, '已复制发布文案');
    });

    tcBtn.onclick = () => {
      const notesEl = reviewEl.querySelector('#vp-review-notes');
      const tc = videoEl.hidden ? '[00:00] ' : (formatTimecode(videoEl.currentTime) + ' ');
      const cur = notesEl.value;
      notesEl.value = cur && !cur.endsWith('\n') ? `${cur}\n${tc}` : `${cur}${tc}`;
      notesEl.focus();
      notesEl.setSelectionRange(notesEl.value.length, notesEl.value.length);
    };

    const syncVoiceBar = targetVideo => {
      const vBar = reviewEl.querySelector('#vp-voice-bar');
      const vTitle = reviewEl.querySelector('#vp-voice-title');
      const vChips = reviewEl.querySelector('#vp-pinned-voice-chips');
      const vClear = reviewEl.querySelector('#vp-clear-voice');
      const metaVoiceLine = reviewEl.querySelector('#vp-meta-voice-line');
      const hasVoice = hasVideoVoice(targetVideo);
      if (vBar) {
        vBar.classList.toggle('has-voice', hasVoice);
        vBar.classList.toggle('no-voice', !hasVoice);
      }
      if (vTitle) {
        vTitle.textContent = hasVoice
          ? `🎙️ ${targetVideo.voiceTrack.name} (${targetVideo.voiceTrack.id})${targetVideo.voiceTrack.pinned ? ' ★ 固定男声' : ''}`
          : '🎙️ 当前未标注音色（可点下方固定男声一键绑定）';
      }
      if (vClear) vClear.hidden = !hasVoice;
      if (vChips) {
        const { pinned, femaleTests } = getTestVoicePresets();
        const curId = targetVideo?.voiceTrack?.id || '';
        vChips.innerHTML = `<span class="vp-pinned-lbl">固定男声：</span>` +
          pinned.map(pv => `<button type="button" class="vp-voice-chip ${curId === pv.id ? 'is-active' : ''}" data-vp-quick-voice="${esc(pv.id)}" title="${esc(pv.pinnedLabel || pv.id)}">${curId === pv.id ? '✓ ' : '★ '}${esc(pv.name)}${pv.id === 'male-qn-jingying-jingpin' ? ' (#64)' : ''}</button>`).join('') +
          `<span class="vp-pinned-lbl" style="margin-left:6px;">女声测试：</span>` +
          femaleTests.map(fv => `<button type="button" class="vp-voice-chip ${curId === fv.id ? 'is-active' : ''}" data-vp-quick-voice="${esc(fv.id)}" title="${esc(fv.pinnedLabel || fv.id)}">${curId === fv.id ? '✓ ' : '🧪 '}${esc(fv.name)}</button>`).join('');
      }
      if (metaVoiceLine) {
        metaVoiceLine.textContent = `配音音色：${hasVoice ? `${targetVideo.voiceTrack.name} (${targetVideo.voiceTrack.id})${targetVideo.voiceTrack.pinned ? ' · ★ 固定男声' : ''}` : '未标注（默认推荐 fixed: male-qn-jingying-jingpin）'}`;
      }
    };

    const persistVideoVoice = async nextVoice => {
      const res = await fetch('/api/media/videos/' + encodeURIComponent(video.id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voiceTrack: nextVoice })
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.message || '保存音色失败');
        return false;
      }
      const idx = videos.findIndex(v => v.id === video.id);
      if (idx >= 0) videos[idx] = data.video;
      Object.assign(video, data.video);
      persistSwrCache();
      syncVoiceBar(video);
      render();
      toast(nextVoice ? `已为本片设定音色：${nextVoice.name}` : '已清除本片音色标注');
      return true;
    };

    const persistVideoBgm = async nextTrack => {
      const res = await fetch('/api/media/videos/' + encodeURIComponent(video.id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bgmTrack: nextTrack })
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.message || '保存 BGM 失败');
        return false;
      }
      const idx = videos.findIndex(v => v.id === video.id);
      if (idx >= 0) videos[idx] = data.video;
      Object.assign(video, data.video);
      persistSwrCache();
      syncBgmBar(video);
      render();
      toast(nextTrack ? `已为本片选配音乐：${nextTrack.title}` : '已清除本片音乐');
      return true;
    };

    const syncBgmBar = targetVideo => {
      const bar = reviewEl.querySelector('#vp-bgm-bar');
      const metaLine = reviewEl.querySelector('#vp-meta-bgm-line');
      const clearBtn = reviewEl.querySelector('#vp-clear-bgm');
      const hasBgm = hasVideoBgm(targetVideo);
      if (bar) {
        bar.classList.toggle('has-bgm', hasBgm);
        bar.classList.toggle('no-bgm', !hasBgm);
        const infoEl = bar.querySelector('.vp-bgm-info');
        if (infoEl) {
          infoEl.innerHTML = `<span class="vp-bgm-title" id="vp-bgm-title">${hasBgm ? `🎵 ${esc(targetVideo.bgmTrack.title)}${targetVideo.bgmTrack.style ? ` · ${esc(targetVideo.bgmTrack.style)}` : ''}` : '🔇 当前未选配音乐（无 BGM）'}</span>${hasBgm && targetVideo.bgmTrack.audioUrl ? `<audio id="vp-bgm-mini-audio" controls preload="none" src="${esc(targetVideo.bgmTrack.audioUrl)}"></audio>` : ''}`;
        }
      }
      if (clearBtn) clearBtn.hidden = !hasBgm;
      if (metaLine) {
        metaLine.textContent = `音乐选择：${hasBgm ? `${targetVideo.bgmTrack.title}${targetVideo.bgmTrack.style ? `（${targetVideo.bgmTrack.style}）` : ''}` : '未选配（无音乐）'}`;
      }
    };

    syncVoiceBar(video);

    reviewEl.querySelector('#vp-pinned-voice-chips').addEventListener('click', async event => {
      const btn = event.target.closest('button[data-vp-quick-voice]');
      if (!btn) return;
      const vid = btn.dataset.vpQuickVoice;
      const { pinned, femaleTests } = getTestVoicePresets();
      const picked = [...pinned, ...femaleTests].find(v => v.id === vid);
      if (!picked) return;
      btn.disabled = true;
      try {
        await persistVideoVoice({
          id: picked.id,
          name: picked.name,
          lang: picked.lang || '中文',
          gender: picked.gender || '男声',
          scene: picked.scene || '商业干货/个人IP',
          pinned: Boolean(picked.isMaleDefault),
          speed: picked.speed || picked.recommendedSpeed || (picked.id === 'male-qn-jingying-jingpin' ? 1.14 : 1.12)
        });
      } finally {
        btn.disabled = false;
      }
    });

    reviewEl.querySelector('#vp-pick-voice').onclick = () => {
      if (!globalThis.ProcessingCenter?.openVoicePicker) {
        toast('音色库组件尚未就绪，请刷新后重试');
        return;
      }
      globalThis.ProcessingCenter.openVoicePicker({
        title: video.title,
        currentVoice: video.voiceTrack || null,
        onSelect: async voice => {
          await persistVideoVoice(voice);
        }
      });
    };

    reviewEl.querySelector('#vp-clear-voice').onclick = () => void persistVideoVoice(null);

    reviewEl.querySelector('#vp-append-voice-note').onclick = () => {
      const notesEl = reviewEl.querySelector('#vp-review-notes');
      const vDesc = hasVideoVoice(video)
        ? `${video.voiceTrack.name} (${video.voiceTrack.id})`
        : '精英青年音色-beta (male-qn-jingying-jingpin)';
      const line = `[00:00] 更换配音音色：MiniMax ${vDesc}，保持清晰读 Hi Creator`;
      const cur = notesEl.value.trim();
      notesEl.value = cur ? `${cur}\n${line}` : line;
      notesEl.focus();
      toast('已写入音色调整意见');
    };

    reviewEl.querySelector('#vp-pick-bgm').onclick = () => {
      if (!globalThis.ProcessingCenter?.openBgmPicker) {
        toast('音乐库组件尚未就绪，请刷新后重试');
        return;
      }
      globalThis.ProcessingCenter.openBgmPicker({
        title: video.title,
        currentTrack: video.bgmTrack || null,
        onSelect: async track => {
          await persistVideoBgm(track);
        }
      });
    };

    reviewEl.querySelector('#vp-auto-bgm').onclick = () => {
      const matched = globalThis.ProcessingCenter?.pickDefaultBgmTrack
        ? globalThis.ProcessingCenter.pickDefaultBgmTrack(`${video.title || ''} ${video.groupName || ''}`)
        : { id: 'bgm-0505', title: 'Plukx - Anyone can play guitar', artist: 'Plukx', style: '科技极简干货', durationText: '01:00', audioUrl: 'https://archive.org/download/IEAAP12/12Plukx-AnyoneCanPlayGuitar.mp3' };
      void persistVideoBgm(matched);
    };

    reviewEl.querySelector('#vp-clear-bgm').onclick = () => void persistVideoBgm(null);

    reviewEl.querySelector('#vp-append-bgm-note').onclick = () => {
      const notesEl = reviewEl.querySelector('#vp-review-notes');
      const bgmDesc = hasVideoBgm(video)
        ? `${video.bgmTrack.title}（${video.bgmTrack.style || '轻音乐'}）`
        : '从 2000 首免费轻音乐库选曲';
      const line = `[00:00] 加配 BGM：${bgmDesc}，人声侧链闪避并定容至 -14.8 LUFS`;
      const cur = notesEl.value.trim();
      notesEl.value = cur ? `${cur}\n${line}` : line;
      notesEl.focus();
      toast('已写入加配乐修改意见');
    };

    reviewEl.querySelector('#vp-copy-revision').onclick = () => {
      const curStatus = reviewEl.querySelector('#vp-review-status').value;
      const curNotes = reviewEl.querySelector('#vp-review-notes').value;
      const curDate = reviewEl.querySelector('#vp-review-date').value || videoDate;
      copyText(buildRevisionCommand(video, curStatus, curNotes, curDate), `已复制 ${video.id} 点对点改片指令`);
    };

    reviewEl.querySelector('#vp-open-canvas').onclick = () => {
      playerDialog.close();
      void openInCanvas(video);
    };

    reviewEl.querySelector('#vp-quick-pass').onclick = async () => {
      reviewEl.querySelector('#vp-review-status').value = '审核通过';
      const nextNotes = reviewEl.querySelector('#vp-review-notes').value;
      const nextDate = reviewEl.querySelector('#vp-review-date').value;
      const nextReq = reviewEl.querySelector('#vp-review-requester')?.value || requester;
      await saveVideoReview(video, '审核通过', nextNotes, nextDate, `审核通过，已送入「成片待发布」：${video.title}`, nextReq);
    };

    reviewEl.querySelector('#vp-quick-fix').onclick = async () => {
      reviewEl.querySelector('#vp-review-status').value = '需修改';
      const nextNotes = reviewEl.querySelector('#vp-review-notes').value;
      const nextDate = reviewEl.querySelector('#vp-review-date').value;
      const nextReq = reviewEl.querySelector('#vp-review-requester')?.value || requester;
      await saveVideoReview(video, '需修改', nextNotes, nextDate, `已标为需修改：${video.title}`, nextReq);
    };

    reviewEl.querySelector('#vp-toggle-featured').onclick = async () => {
      const nextFeatured = !video.featured;
      const res = await fetch('/api/media/videos/' + encodeURIComponent(video.id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          featured: nextFeatured,
          priorityLabel: nextFeatured ? (video.priorityLabel || '重点查看') : ''
        })
      });
      const data = await res.json();
      if (!res.ok) { toast(data.message || '设置重点失败'); return; }
      const idx = videos.findIndex(v => v.id === video.id);
      if (idx >= 0) videos[idx] = data.video;
      Object.assign(video, data.video);
      persistSwrCache();
      render();
      const btn = reviewEl.querySelector('#vp-toggle-featured');
      if (btn) {
        btn.textContent = video.featured ? '🔥 已标重点' : '🔥 标为重点';
        btn.classList.toggle('vp-featured-active', Boolean(video.featured));
      }
      toast(video.featured ? `已标为重点查看：${video.title}` : `已取消重点：${video.title}`);
    };

    reviewEl.querySelector('#vp-quick-retire').onclick = async () => {
      reviewEl.querySelector('#vp-review-status').value = '已淘汰';
      const nextNotes = reviewEl.querySelector('#vp-review-notes').value;
      const nextDate = reviewEl.querySelector('#vp-review-date').value;
      const nextReq = reviewEl.querySelector('#vp-review-requester')?.value || requester;
      await saveVideoReview(video, '已淘汰', nextNotes, nextDate, `已标为淘汰：${video.title}`, nextReq);
    };

    reviewEl.querySelector('#vp-review-save').onclick = async () => {
      const nextStatus = reviewEl.querySelector('#vp-review-status').value;
      const nextNotes = reviewEl.querySelector('#vp-review-notes').value;
      const nextDate = reviewEl.querySelector('#vp-review-date').value;
      const nextReq = reviewEl.querySelector('#vp-review-requester')?.value || requester;
      await saveVideoReview(video, nextStatus, nextNotes, nextDate, '审片状态与日期已保存', nextReq);
    };

    reviewEl.querySelector('#vp-save-actual-credits')?.addEventListener('click', async () => {
      const inputEl = reviewEl.querySelector('#vp-meta-actual-credits');
      const syncEl = reviewEl.querySelector('#vp-meta-sync-ledger');
      const rawVal = Number(inputEl?.value);
      if (!Number.isFinite(rawVal) || rawVal < 0) {
        toast('请输入有效的非负整数积分');
        return;
      }
      const nextActual = Math.round(rawVal);
      const syncLedger = Boolean(syncEl?.checked);
      const btn = reviewEl.querySelector('#vp-save-actual-credits');
      if (btn) btn.disabled = true;
      try {
        const res = await fetch('/api/media/videos/' + encodeURIComponent(video.id), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            actualCredits: nextActual,
            creditsSource: 'actual',
            syncGoogleOneLedger: syncLedger,
            creditsNote: `内容预览确认单视频实耗（${video.title}）`
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.video) throw new Error(data.message || '保存实耗失败');
        const idx = videos.findIndex(v => v.id === video.id);
        if (idx >= 0) videos[idx] = data.video;
        Object.assign(video, data.video);
        persistSwrCache();
        const nextCredits = resolveCreditsInfo(video);
        const pillEl = reviewEl.querySelector('#vp-meta-credits-pill');
        if (pillEl) {
          pillEl.textContent = `Google One：${nextCredits.label}`;
          pillEl.classList.toggle('is-actual', nextCredits.mode === 'actual');
        }
        const noteEl = reviewEl.querySelector('#vp-meta-credits-note');
        if (noteEl) noteEl.textContent = `积分明细：${nextCredits.note}`;
        specEl.textContent = [videoDate, `需求人:${requester}`, `Google One:${nextCredits.label}`, video.durationText, video.status || '待审片'].filter(Boolean).join(' · ') + shortIter;
        render();
        if (syncLedger) void globalThis.ProcessingCenter?.refreshConversations?.();
        toast(`已确认单视频 Google One 实耗：${nextActual} 分`);
      } catch (err) {
        toast(`保存实耗失败：${err?.message || '请稍后重试'}`);
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    reviewEl.querySelector('#vp-review-delete').onclick = async () => {
      if (!confirm(`确定删除成片「${video.title}」？`)) return;
      const res = await fetch('/api/media/videos/' + encodeURIComponent(video.id), { method: 'DELETE' });
      if (!res.ok) { toast('删除失败'); return; }
      playerDialog.close();
      videos = videos.filter(v => v.id !== video.id);
      persistSwrCache();
      render();
      toast('已删除');
    };

    if (!playerDialog.open) playerDialog.showModal();
  }

  function renderCard(v, codeMap) {
    const code = getVideoCode(v.id, codeMap);
    const cloudCover = cloudThumbUrl(v);
    const localCover = localThumbUrl(v);
    const videoDriveId = extractDriveId(v?.videoUrl);
    const videoDriveThumb = videoDriveId ? `/api/media/gdrive-thumb/${encodeURIComponent(videoDriveId)}` : '';
    const hasExplicitCover = Boolean((v?.coverUrl && String(v.coverUrl).trim()) || localCover);
    const primaryCover = cloudCover || v.coverUrl || videoDriveThumb || localCover || '';
    const fallbackCover = (primaryCover !== videoDriveThumb && videoDriveThumb)
      ? videoDriveThumb
      : ((cloudCover && v.coverUrl && cloudCover !== v.coverUrl) ? v.coverUrl : (localCover || ''));
    const isUltra = isGoogleUltraVideo(v);
    const onLoadGuard = `if(this.naturalWidth>this.naturalHeight*1.05){this.classList.add('is-landscape');if(this.parentElement)this.parentElement.classList.add('is-landscape');}`;
    const thumbImg = primaryCover
      ? `<img src="${esc(primaryCover)}" alt="${esc(v.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" ${fallbackCover ? `data-fallback="${esc(fallbackCover)}"` : ''} onload="${onLoadGuard}" onerror="if(this.dataset.fallback){const f=this.dataset.fallback;delete this.dataset.fallback;this.src=f;}else{this.style.display='none';this.nextElementSibling.hidden=false;}"><div class="vp-thumb-placeholder" hidden>暂无封面</div>`
      : `<div class="vp-thumb-placeholder">暂无封面</div>`;
    const isRetired = v.status === '已淘汰';
    const isFeatured = Boolean(v.featured);
    const req = normalizeRequester(v);
    const creditsInfo = resolveCreditsInfo(v);
    const prodTime = resolveProductionTime(v);
    const directDriveUrl = videoDriveId ? `https://drive.google.com/file/d/${videoDriveId}/view` : '';
    const openAria = directDriveUrl
      ? `在 Google Drive 播放：${code} ${v.title}`
      : `播放预览：${code} ${v.title}`;
    return `
      <article class="vp-card ${isRetired ? 'is-retired' : ''} ${isFeatured ? 'is-featured' : ''}">
        <button type="button" class="vp-card-trigger" data-vp-open="${esc(v.id)}" aria-label="${esc(openAria)}" title="${directDriveUrl ? '点击直跳 Google Drive 播放' : '点击打开审片详情'}">
          <div class="vp-thumb">
            ${thumbImg}
            <span class="vp-index-badge">${esc(code)}</span>
            ${isFeatured ? `<span class="vp-featured-badge">🔥 ${esc(v.priorityLabel || '重点查看')}</span>` : ''}
            <span class="vp-status-badge" data-status="${esc(v.status)}">${esc(v.status)}</span>
            ${!hasExplicitCover ? '<span class="vp-nocover-badge">待补封面</span>' : ''}
            ${isRetired ? '<span class="vp-retired-stamp">已淘汰</span>' : ''}
            ${v.durationText ? `<span class="vp-duration-badge">${esc(v.durationText)}</span>` : ''}
            <span class="vp-play-badge" aria-hidden="true">▶</span>
          </div>
          <div class="vp-card-body">
            <h3 class="vp-card-title"><strong class="vp-card-no">${esc(code)}</strong> ${esc(v.title)}</h3>
          </div>
        </button>
        <div class="vp-card-foot vp-card-meta-foot">
          <div class="vp-card-meta-row">
            <span class="vp-req-pill is-${esc(req)}">${esc(req)}</span>
            <span class="vp-card-credits ${creditsInfo.mode === 'actual' ? 'is-actual' : ''}" title="${esc(creditsInfo.note)}"><strong>${esc(creditsInfo.label)}</strong></span>
          </div>
          <div class="vp-card-time-bar">
            <span class="vp-card-time-row" title="${esc(prodTime.full)}">${esc(prodTime.full)}</span>
            <button type="button" class="vp-card-detail-btn" data-vp-review="${esc(v.id)}" title="查看详情、编辑备注与实耗积分">详情</button>
          </div>
        </div>
      </article>
    `;
  }

  function ensureShell() {
    let galleryPane = root.querySelector('#vp-gallery-pane');
    if (!galleryPane) {
      root.innerHTML = `<div id="vp-gallery-pane"></div>`;
      galleryPane = root.querySelector('#vp-gallery-pane');
    }
    return { galleryPane };
  }

  async function openInCanvas(video) {
    if (globalThis.ProcessingCenter?.openProjectByVideo) {
      await globalThis.ProcessingCenter.openProjectByVideo(video);
      return;
    }
    const navBtn = document.querySelector('aside .nav[data-view="processing-center"]');
    if (navBtn) navBtn.click();
  }

  function render() {
    if (root.hidden) return;
    const { galleryPane } = ensureShell();
    galleryPane.hidden = false;

    const prevFocus = document.activeElement?.id === 'vp-search-input';
    const selStart = prevFocus ? document.activeElement.selectionStart : null;
    const selEnd = prevFocus ? document.activeElement.selectionEnd : null;

    const byDateAll = new Map();
    for (const v of videos) {
      const d = getVideoDate(v);
      if (!byDateAll.has(d)) byDateAll.set(d, []);
      byDateAll.get(d).push(v);
    }
    const allDates = [...byDateAll.keys()].sort((a, b) => b.localeCompare(a));

    const groups = [...new Set(videos.map(v => v.groupName).filter(Boolean))];
    const codeMap = buildVideoCodes(videos);
    const rows = filteredVideos(codeMap);
    const byDateRows = new Map();
    for (const v of rows) {
      const d = getVideoDate(v);
      if (!byDateRows.has(d)) byDateRows.set(d, []);
      byDateRows.get(d).push(v);
    }
    const visibleDates = [...byDateRows.keys()].sort((a, b) => b.localeCompare(a));

    const storageLabel = storageInfo.storage === 'gdrive'
      ? `Google Drive (20 TB) · 已存 ${formatMB(storageInfo.totalBytes)}（Cloudflare 占 ${formatMB(storageInfo.d1Bytes || 0)}）`
      : storageInfo.storage === 'r2'
        ? `R2 存储 · 已存 ${formatMB(storageInfo.totalBytes)}`
        : `D1 媒体库 · 已用 ${formatMB(storageInfo.totalBytes)} / ${formatMB(storageInfo.storageLimitBytes)}`;

    const featuredCount = videos.filter(v => v.featured).length;
    const ultraCount = videos.filter(isGoogleUltraVideo).length;
    const noBgmCount = videos.filter(v => !hasVideoBgm(v)).length;
    const noVoiceCount = videos.filter(v => !hasVideoVoice(v)).length;
    const activePrefix = groupFilter.startsWith('prefix:') ? groupFilter.slice(7) : '';

    galleryPane.innerHTML = `
      <div class="panel vp-clean-panel">
        <div class="vp-toolbar">
          <div class="vp-summary" title="云端直连 · ${esc(storageLabel)}">
            <span class="vp-count-pill">共 ${videos.length} 条 · ${allDates.length} 天</span>
          </div>
          <div class="vp-toolbar-actions">
            <button type="button" class="vp-ghost-btn" id="vp-open-knowledge">提示词库</button>
            <button type="button" class="vp-ghost-btn" id="vp-refresh-btn">${loading ? '载入中…' : '刷新'}</button>
            <button type="button" class="primary vp-upload-cta" id="vp-upload-open">+ 上传</button>
          </div>
        </div>

        ${allDates.length ? `
          <div class="vp-date-strip" role="group" aria-label="按生产日期统计工作量">
            <button type="button" class="vp-date-pill" aria-pressed="${dateFilter === ''}" data-vp-date="">
              <strong>全部</strong>
              <span>${videos.length}条</span>
            </button>
            ${allDates.map(d => {
              const stat = summarizeDay(byDateAll.get(d));
              const shortDate = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.slice(5) : formatDateHeading(d);
              return `
                <button type="button" class="vp-date-pill" aria-pressed="${dateFilter === d}" data-vp-date="${esc(d)}" title="${esc(formatDateHeading(d))} · ${stat.count} 条${stat.totalBytes ? ' · ' + formatMB(stat.totalBytes) : ''}">
                  <strong>${esc(shortDate)}</strong>
                  <span>${stat.count}条</span>
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}

        <div class="vp-filters">
          <div class="vp-chips" role="group" aria-label="快速筛选">
            <button type="button" class="vp-chip" aria-pressed="${groupFilter === '' && !featuredOnly && !ultraOnly && !noBgmOnly && !noVoiceOnly}" data-vp-group="">全部 (${videos.length})</button>
            <button type="button" class="vp-chip is-featured" aria-pressed="${featuredOnly}" data-vp-featured="1">重点查看 (${featuredCount})</button>
            <button type="button" class="vp-chip is-ultra" aria-pressed="${ultraOnly}" data-vp-ultra="1">Google 直出 (${ultraCount})</button>
            <button type="button" class="vp-chip is-nobgm" aria-pressed="${noBgmOnly}" data-vp-nobgm="1">无音乐 (${noBgmCount})</button>
            <button type="button" class="vp-chip is-novoice" aria-pressed="${noVoiceOnly}" data-vp-novoice="1">缺音色 (${noVoiceCount})</button>
            ${activePrefix ? `<button type="button" class="vp-chip" aria-pressed="true" data-vp-group="">${esc(activePrefix)} (${rows.length}) ×</button>` : ''}
            <select id="vp-group-select" aria-label="按系列分组筛选">
              <option value="">全部分组 (${groups.length})</option>
              ${groups.map(g => {
                const count = videos.filter(v => v.groupName === g).length;
                return `<option value="${esc(g)}" ${groupFilter === g ? 'selected' : ''}>${esc(g)} (${count})</option>`;
              }).join('')}
            </select>
          </div>
          <div class="vp-search-group">
            <select id="vp-requester-filter" aria-label="按需求人筛选">
              <option value="">全部需求人</option>
              ${['xisha', 'ruby', 'pp'].map(r => `<option value="${esc(r)}" ${requesterFilter === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
            </select>
            <select id="vp-status-filter" aria-label="按审片状态筛选">
              <option value="">全部状态</option>
              ${STATUS_OPTIONS.map(s => `<option value="${esc(s)}" ${statusFilter === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
            <input type="search" id="vp-search-input" value="${esc(searchQuery)}" placeholder="搜标号、标题或需求人…">
          </div>
        </div>

        ${rows.length ? visibleDates.map(d => {
          const list = [...byDateRows.get(d)].sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
          const stat = summarizeDay(list);
          const dur = formatTotalDuration(stat.totalSec);
          const isCollapsed = collapsedDates.has(d);
          const metaParts = [`${stat.count} 条`, dur, stat.totalBytes ? formatMB(stat.totalBytes) : ''].filter(Boolean).join(' · ');
          return `
            <section class="vp-date-section">
              <div class="vp-date-head">
                <div class="vp-date-head-main">
                  <h3>${esc(formatDateHeading(d))}</h3>
                  <span class="vp-day-meta">${esc(metaParts)}</span>
                </div>
                <button type="button" class="secondary vp-mini-btn" data-vp-toggle-date="${esc(d)}">${isCollapsed ? '展开' : '收起'}</button>
              </div>
              <div class="vp-grid" ${isCollapsed ? 'hidden' : ''}>
                ${list.map(v => renderCard(v, codeMap)).join('')}
              </div>
            </section>
          `;
        }).join('') : `<div class="empty">${loaded ? '暂无符合条件的样片，点击右上角「+ 上传」添加。' : '正在加载样片审核列表…'}</div>`}
      </div>
    `;

    galleryPane.querySelector('#vp-open-knowledge').onclick = () => {
      const { knowledgeDialog } = ensureDialogs();
      knowledgeDialog.showModal();
    };
    galleryPane.querySelector('#vp-accel-copy')?.addEventListener('click', () => {
      void copyText(ACCEL_START_CMD, '已复制本地加速服务启动命令');
      void probeLocalAccelerator(true);
    });
    galleryPane.querySelector('#vp-refresh-btn').onclick = () => {
      void probeLocalAccelerator(true);
      void loadVideos(true);
    };
    galleryPane.querySelector('#vp-upload-open').onclick = () => {
      const { uploadDialog } = ensureDialogs();
      const dateIn = uploadDialog.querySelector('#vp-in-date');
      if (dateIn && !dateIn.value) dateIn.value = todayBeijingYMD();
      uploadDialog.showModal();
    };
    galleryPane.querySelectorAll('[data-vp-date]').forEach(btn => {
      btn.onclick = () => {
        const next = btn.dataset.vpDate;
        dateFilter = dateFilter === next ? '' : next;
        render();
      };
    });
    galleryPane.querySelectorAll('[data-vp-toggle-date]').forEach(btn => {
      btn.onclick = () => {
        const d = btn.dataset.vpToggleDate;
        if (collapsedDates.has(d)) collapsedDates.delete(d);
        else collapsedDates.add(d);
        render();
      };
    });
    galleryPane.querySelectorAll('[data-vp-group]').forEach(btn => {
      btn.onclick = () => {
        groupFilter = btn.dataset.vpGroup;
        if (groupFilter === '') { featuredOnly = false; ultraOnly = false; noBgmOnly = false; noVoiceOnly = false; }
        render();
      };
    });
    galleryPane.querySelectorAll('[data-vp-featured]').forEach(btn => {
      btn.onclick = () => {
        featuredOnly = !featuredOnly;
        render();
      };
    });
    galleryPane.querySelectorAll('[data-vp-ultra]').forEach(btn => {
      btn.onclick = () => {
        ultraOnly = !ultraOnly;
        render();
      };
    });
    galleryPane.querySelectorAll('[data-vp-nobgm]').forEach(btn => {
      btn.onclick = () => {
        noBgmOnly = !noBgmOnly;
        render();
      };
    });
    galleryPane.querySelectorAll('[data-vp-novoice]').forEach(btn => {
      btn.onclick = () => {
        noVoiceOnly = !noVoiceOnly;
        render();
      };
    });
    const groupSelect = galleryPane.querySelector('#vp-group-select');
    if (groupSelect) {
      groupSelect.onchange = event => {
        groupFilter = event.target.value;
        ultraOnly = false;
        render();
      };
    }
    galleryPane.querySelector('#vp-requester-filter').onchange = event => { requesterFilter = event.target.value; render(); };
    galleryPane.querySelector('#vp-status-filter').onchange = event => { statusFilter = event.target.value; render(); };
    galleryPane.querySelector('#vp-search-input').oninput = event => {
      searchQuery = event.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => render(), 120);
    };
    galleryPane.querySelectorAll('[data-vp-open]').forEach(btn => {
      btn.onclick = () => {
        const video = videos.find(v => v.id === btn.dataset.vpOpen);
        const driveId = extractDriveId(video?.videoUrl) || extractDriveId(video?.downloadUrl);
        if (driveId) {
          window.open(`https://drive.google.com/file/d/${driveId}/view`, '_blank', 'noopener,noreferrer');
          return;
        }
        openPlayer(btn.dataset.vpOpen);
      };
      btn.addEventListener('pointerenter', () => {
        const video = videos.find(v => v.id === btn.dataset.vpOpen);
        if (video) prewarmVideo(video);
      }, { passive: true });
    });
    galleryPane.querySelectorAll('[data-vp-review]').forEach(btn => {
      btn.onclick = event => {
        event.stopPropagation();
        openPlayer(btn.dataset.vpReview);
      };
    });
    if (prevFocus) {
      const input = galleryPane.querySelector('#vp-search-input');
      if (input) {
        input.focus({ preventScroll: true });
        if (selStart !== null && selEnd !== null) input.setSelectionRange(selStart, selEnd);
      }
    }
  }

  async function loadVideos(force = false) {
    if (loading || (networkFetched && !force)) return;
    loading = true;
    render();
    try {
      const [res] = await Promise.all([
        fetch('/api/media/videos', { cache: 'no-store' }),
        probeLocalAccelerator(force)
      ]);
      const data = await res.json();
      if (res.ok && Array.isArray(data.videos)) {
        videos = data.videos;
        storageInfo = {
          storage: data.storage || 'd1',
          totalBytes: Number(data.totalBytes || 0),
          d1Bytes: Number(data.d1Bytes || 0),
          storageLimitBytes: Number(data.storageLimitBytes || 500 * 1024 * 1024)
        };
        loaded = true;
        networkFetched = true;
        persistSwrCache();
      }
    } catch {
      /* Ignore offline / preview fallback. */
    } finally {
      loading = false;
      render();
    }
  }

  document.querySelector('.nav[data-view="video-preview"]')?.addEventListener('click', () => {
    void probeLocalAccelerator();
    render();
    void loadVideos(!networkFetched);
  });
  document.addEventListener('workspace-loaded', () => {
    if (!root.hidden) void loadVideos(true);
  });
  if (!root.hidden) void loadVideos(true);

  globalThis.VideoPreview = {
    reload: () => loadVideos(true),
    parseIterationMeta,
    openVideoById: async videoId => {
      await loadVideos(!loaded);
      openPlayer(videoId);
    }
  };
})();
