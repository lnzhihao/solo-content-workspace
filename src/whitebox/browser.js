window.StudioWhitebox = (() => {
  const titles = ['定位与对标拆解', '视觉与关键帧', '逐镜动态', '独立音轨', '成片与质检'];
  const stems = { voStemUrl: '人声干轨', roomToneStemUrl: '环境底噪', mmaudioBaseStemUrl: 'MMAudio 拟音基底',
    heroFoleyStemUrl: '多层 Hero Foley', bgmStemUrl: '真实曲库 BGM', finalMixUrl: '终混母带 WAV' };
  const prompts = { image: '生图', video: '生视频', negative: '负面', lock: '风格角色锁定' };
  const absent = '待补录';
  const historical = '历史遗留未记录';
  const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const rows = value => Array.isArray(value) ? value : [];
  const text = v => escape(v ?? absent);
  const number = (v, unit = '') => typeof v === 'number' && Number.isFinite(v) ? escape(v + unit) : absent;
  const url = value => {
    if (typeof value !== 'string') return '';
    if (/^\/api\/(?:studio-v2\/whitebox-media|lingqiao\/v5\/media)\?/.test(value)) return scoped(value);
    if (/^\/(?:api\/media\/(?:gdrive-stream|gdrive-thumb)\/[\w-]+|__whitebox_media\/[\w.-]+)$/.test(value)) return value;
    try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; }
    catch { return ''; }
  };
  function scoped(path) {
    const target = new URL(path, location.origin);
    const current = new URLSearchParams(location.search);
    for (const name of ['product_code', 'businessLine']) if (current.has(name)) target.searchParams.set(name, current.get(name));
    return target.pathname + target.search + target.hash;
  }
  const link = (label, value) => url(value) ? '<a href="' + escape(url(value)) + '" target="_blank" rel="noopener noreferrer">' + escape(label) + ' ↗</a>' : '';
  const image = (src, name) => url(src) ? '<button class="wb-frame" type="button" data-wb-image="' + escape(url(src)) +
    '" data-name="' + escape(name) + '" aria-label="放大' + escape(name) + '"><img loading="lazy" src="' + escape(url(src)) +
    '" alt="' + escape(name) + '"><span>' + escape(name) + '</span></button>' : '';
  const empty = '<p class="wb-empty">' + absent + '</p>';
  const panel = (title, body, cls = '') => '<section class="wb-card ' + cls + '"><h3>' + escape(title) + '</h3>' + body + '</section>';
  const definition = data => '<dl class="wb-dl">' + data.map(([key, value]) => '<div><dt>' + escape(key) + '</dt><dd>' + text(value) + '</dd></div>').join('') + '</dl>';
  const media = (kind, src, label, attrs = '') => url(src) ? '<' + kind + ' controls preload="none" ' + (kind === 'video' ? 'playsinline ' : '') +
    'aria-label="' + escape(label) + '" src="' + escape(url(src)) + '" ' + attrs + '></' + kind + '>'
    : '<p class="wb-empty">待核验，暂不可播放</p>';
  const audioSpecText = spec => {
    if (!spec || typeof spec !== 'object') return '';
    const parts = [];
    if (Number.isInteger(spec.sampleRateHz) && spec.sampleRateHz > 0) {
      parts.push((spec.sampleRateHz % 1000 === 0 ? spec.sampleRateHz / 1000 : +(spec.sampleRateHz / 1000).toFixed(1)) + ' kHz');
    }
    if (Number.isInteger(spec.bitDepth) && spec.bitDepth > 0) parts.push(spec.bitDepth + '-bit');
    return parts.join(' / ');
  };
  const audio = (name, src, spec) => {
    const specText = audioSpecText(spec);
    return '<div class="ssj-track-row wb-audio-row"><div class="wb-audio-label"><strong>' + escape(name) + '</strong>' +
      (specText ? '<small class="wb-audio-spec">' + escape(specText) + '</small>' : '') + '</div>' +
      (src === null ? '<span>纯动作大片 · 0 口播设计</span>' : url(src) ? media('audio', src, name) +
        '<button type="button" class="ssj-badge" data-wb-solo aria-label="独听 ' + escape(name) + '" aria-pressed="false">Solo</button>' : '<span>音源待补</span>') + '</div>';
  };
  const timestamp = value => {
    const d = new Date(value);
    return Number.isFinite(d.getTime()) ? new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai',
      hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(d) : absent;
  };

  function benchmark(data) {
    const b = data.benchmark;
    if (!b) return '<p class="wb-empty">对标拆解待补录</p>';
    return '<div class="wb-meta">' + text(b.source) + ' ' + (link('对标作品', b.url) || '<span>缺对标作品直链</span>') + '</div>' +
      image(b.contactSheet, '1 fps 高清对标接触表') +
      (b.previewUrl ? media('video', b.previewUrl, '对标原片节选 · 静音') : '') +
      definition([['前三秒钩子', b.hook], ['景别与运镜', b.camera], ['爆因', b.drivers],
        ['差异化', b.differentiation], ['原片 BPM / Drop', b.bpm ? number(b.bpm.bpm) + ' / ' + number(b.bpm.dropSec, ' 秒') : null],
        ['切镜秒点', rows(b.cuts).length ? b.cuts.join(' → ') : null]]) +
      (rows(b.beats).length ? '<ol class="wb-beats">' + b.beats.map(row => '<li><time>' + number(row.at, ' 秒') +
        '</time><span>' + text(row.note) + '</span></li>').join('') + '</ol>' : '');
  }

  function versionPlayer(data) {
    const versions = rows(data.versions);
    if (!versions.length) return '<p class="wb-empty">成片版本待补</p>' +
      image(data.contactSheet12Url, '十二格实帧抽检接触表');
    const current = versions.find(v => v.id === data.revision) || versions.at(-1);
    return '<div class="wb-version"><label>审片版本 <select data-wb-version aria-label="审片版本">' + versions.map((v, i) =>
      '<option value="' + i + '"' + (v === current ? ' selected' : '') + '>' + text(v.id) + '</option>').join('') +
      '</select></label><label class="wb-keep"><input type="checkbox" checked>保留当前播放位置</label></div>' +
      '<div data-wb-stage>' + media('video', current.url, '成片') + '</div><p data-wb-revision-note>' + text(current.notes) + '</p>' +
      image(data.contactSheet12Url, '十二格实帧抽检接触表');
  }

  function renderPrompt(label, value, previous) {
    if (!value) return '<p class="wb-empty">' + escape(label) + '原文待补</p>';
    return '<section class="wb-prompt"><h5>' + escape(label) + '提示词 · ' + value.length + ' 字符</h5>' +
      '<div class="wb-prompt-head"><button type="button" data-wb-copy>复制原文</button><span role="status"></span></div>' +
      '<pre data-wb-verbatim>' + escape(value) + '</pre>' +
      (previous && previous !== value ? '<details><summary>与上一版不同的原文行</summary><pre class="wb-diff">' +
        previous.split('\n').filter(line => !value.split('\n').includes(line)).map(line => '− ' + escape(line)).join('\n') +
        '\n' + value.split('\n').filter(line => !previous.split('\n').includes(line)).map(line => '+ ' + escape(line)).join('\n') + '</pre></details>' : '') +
      '</section>';
  }

  function shotDetails(shot) {
    return '<article class="wb-shot"><h4>' + text(shot.id) + (Number.isFinite(shot.timing) ? ' <small>' + number(shot.timing, ' 秒') + '</small>' : '') + '</h4>' +
      (shot.text ? '<p class="wb-original">' + text(shot.text) + '</p>' : '') +
      '<div class="wb-frames">' + rows(shot.keyframes).map(frame => image(frame.url, frame.name || '关键帧')).join('') + '</div>' +
      rows(shot.versions).map((v, i, all) => '<details class="wb-take"' + (i === all.length - 1 ? ' open' : '') + '><summary>' +
        text(v.id) + ' · ' + (v.model ? text(v.model) : v.plannedModel ? '拟用 ' + text(v.plannedModel) : absent) + ' <span class="' + (v.probe ? 'wb-good' : 'wb-bad') + '">' +
        (v.probe ? '−an 已核验 · 0 音频流' : '缺零音轨证明') + '</span></summary>' +
        '<p class="wb-numbers">' + [v.probe?.width ? v.probe.width + ' × ' + v.probe.height : v.resolution || absent,
          number(v.probe?.fps ?? v.fps, ' FPS'), number(v.credits, ' 积分'), number(v.costCny, ' 元')].map(escape).join(' · ') + '</p>' +
        definition([['动作', v.action], ['运镜', v.camera], ['选用与淘汰', v.selectionReason],
          ...(i > 0 ? [['重抽差异', v.difference], ['重抽原因', v.reason]] : [])]) +
        (all.length === 1 ? '<p class="wb-empty">单镜版本 · 重抽记录不适用</p>' : '') +
        media('video', v.url, '镜头 ' + shot.id + ' ' + v.id) +
        (rows(v.candidates).length ? '<details><summary>候选片与淘汰记录</summary><div class="wb-shots">' +
          v.candidates.map((c, j) => '<div><strong>候选 ' + (j + 1) + (j === v.selectedCandidateIndex ? ' · 选用' : '') + '</strong>' +
            media('video', c.url, '候选 ' + (j + 1)) + '<p>' + text(c.reason) + '</p></div>').join('') + '</div></details>' : '') +
        Object.entries(prompts).map(([k, name]) => renderPrompt(name, v.prompts?.[k], all[i - 1]?.prompts?.[k])).join('') + '</details>').join('') + '</article>';
  }

  function artifacts(data) {
    return '<ol class="wb-artifacts">' + titles.map((title, i) => {
      const step = rows(data.steps).find(row => row.step === i + 1);
      const list = rows(step?.artifacts).map(a => a.kind === 'image' ? image(a.url, a.name) :
        ['video', 'audio'].includes(a.kind) ? media(a.kind, a.url, a.name) : link(a.name || '查看产物', a.url)).join('');
      return '<li id="wb-step-' + (i + 1) + '"><details><summary>' + (i + 1) + ' · ' + escape(title) + '</summary>' +
        (step?.text ? '<p class="wb-original">' + text(step.text) + '</p>' : '') + (list || (!step?.text ? empty : '')) +
        '</details></li>';
    }).join('') + '</ol>';
  }

  function sound(result) {
    const a = result.dossier?.audio || {};
    const masterSpec = audioSpecText(a.master);
    const stemLabel = (key, fallback) => {
      if (key !== 'mmaudioBaseStemUrl') return fallback;
      const spec = a.stemSpecs?.[key];
      if (spec?.mode === 'physical_foley_bed_v1') return '实录物理拟音底轨';
      return spec?.label || fallback;
    };
    return '<p class="wb-isolation ' + (result.googleAudioStripped ? 'wb-good' : 'wb-bad') + '">' +
      (result.googleAudioStripped ? '✓ Google 原生音轨：已强制 -an 剥离' : '待验真 · Google 原生音轨隔离') + '</p>' +
      '<div class="wb-numbers wb-master">' + (a.master?.meter ? text(a.master.meter) + ' · 全段 · ' : '') +
      number(a.master?.lufs, ' LUFS') + ' · ' + number(a.master?.dbtp, ' dBTP') + (masterSpec ? ' · ' + escape(masterSpec) : '') + '</div>' +
      Object.entries(stems).map(([key, label]) => audio(stemLabel(key, label), a.stems?.[key], a.stemSpecs?.[key])).join('') +
      definition([...(a.vo?.mode === 'none' ? [] : [['配音方式', a.vo?.method], ['音色', a.vo?.voice],
        ['语速与气口', a.vo?.pacing], ['口播全文', a.vo?.text]]),
        ['BGM 曲名', a.bgm?.title], ['授权出处', a.bgm?.license], ['BPM', a.bgm?.bpm], ['截取段', a.bgm?.excerpt], ['混音电平', a.bgm?.db]]) +
      (a.vo?.url && a.vo.url !== a.stems?.voStemUrl ? audio('配音干声', a.vo.url) : '') +
      (a.bgm?.url && a.bgm.url !== a.stems?.bgmStemUrl ? audio('音乐试听', a.bgm.url) : '') +
      (rows(a.sfx).length ? '<h4>逐秒音效</h4><ol class="wb-beats">' + a.sfx.map(cue => '<li><time>' +
        number(cue.at, ' 秒') + '</time><div><b>' + text(cue.title) + '</b><p>' +
        [cue.file, cue.source, typeof cue.db === 'number' ? cue.db + ' dB' : null, audioSpecText(cue.spec) || null, rows(cue.layers).join(' / ')].filter(Boolean).map(escape).join(' · ') +
        '</p>' + (cue.url ? media('audio', cue.url, cue.title) : '<p class="wb-empty">采样待核验</p>') + '</div></li>').join('') + '</ol>' : '');
  }

  const statusLabel = status => ({ passed: '✓ 已放行', rejected: '× 已打回', pending: '待签字' })[status] || '待签字';
  function durationLabel(result) {
    return (Number.isFinite(result.durationSec)
      ? '实测 ' + result.durationSec.toFixed(2) + ' 秒'
      : result.archived ? historical : '待实测') + ' / ' + (result.maxDurationSec || 15).toFixed(1) + ' 秒';
  }

  function signatures(result) {
    const events = rows(result.signatures).slice().reverse();
    return '<div class="wb-audit-grid">' + [
      ['时长', durationLabel(result)],
      ['原声', result.googleAudioStripped ? '−an · 0 音频流' : result.archived
        ? result.finalUrl ? '原版 · ' + result.archiveAudioTracks + ' 音频流' : '已停播' : '待验真'],
      ['响度', result.archived && result.measuredLufs == null ? historical : number(result.measuredLufs, ' LUFS')],
      ['飞书留痕', result.dossier?.feishuWhiteboxDocUrl ? '已登记' : result.archived ? historical : '待核验'],
    ].map(([k, v]) => '<div><span>' + escape(k) + '</span><strong>' + escape(v) + '</strong></div>').join('') + '</div>' +
      (result.archived && !events.length ? '<p class="wb-empty">历史验收签字未记录，当前归档不适用送审。</p>' : events.length ? '<label>筛选记录 <select data-wb-audit-filter><option value="">全部</option><option value="rejected">仅打回</option>' +
        titles.map((_, i) => '<option value="' + (i + 1) + '">第 ' + (i + 1) + ' 关</option>').join('') + '</select></label><ol class="wb-timeline">' +
        events.map(row => '<li data-status="' + escape(row.status) + '" data-step="' + row.step + '"><details' +
        (row.status === 'rejected' || row.status === 'rechecked' ? ' open' : '') + '><summary>第 ' + row.step + ' 关 · ' +
        (row.status === 'rechecked' ? '修复复核' : statusLabel(row.status === 'approved' ? 'passed' : 'rejected')) + '</summary>' +
        '<p>' + text(row.comment) + '</p>' + link('原始验收凭据', row.recordUrl) + '</details><small>bot:测试验收 · ' +
        timestamp(row.at) + '</small></li>').join('') + '</ol>' : '<p class="wb-empty">等待测试验收的可核验签字。</p>') +
      (result.archived ? '' : '<h4>易错点沉淀</h4>' + (rows(result.dossier?.pitfalls).length ? '<ul>' + result.dossier.pitfalls.map(item => '<li>' + text(item) + '</li>').join('') + '</ul>' : empty));
  }

  function alert(result) {
    if (result.status === 'review_ready') return '';
    const entries = rows(result.missing);
    const ranked = entries.filter(row => /DURATION|MEDIA|ZERO_AUDIO|ISOLATED|LINE|GENERATION|ACCEPTANCE/.test(row.code));
    const main = [...new Map(ranked.map(row => [row.code, row])).values()];
    const labels = { ACCEPTANCE_REQUIRED: '五步验收签字待回读', ZERO_AUDIO_PROOF_REQUIRED: '逐镜原声隔离待核验',
      MEDIA_PROOF_REQUIRED: '成片媒体及实际时长待核验' };
    if (result.archived && result.finalUrl) {
      return '<div class="wb-warning"><strong>历史成片</strong><p>播放原有版本。历史验收记录独立保留。</p></div>';
    }
    return '<div class="wb-warning" role="alert"><strong>' +
      (result.archived ? '历史黑盒隔离归档 · 已停播' : '送审阻断 · 白盒草稿') + '</strong>' +
      '<p>' + (result.archived ? '历史黑盒遗留 · 缺失对标拆解或原声证据。' : '缺少可核验资料，当前成片暂缓送审。') + '</p>' +
      '<ul>' + (result.archived ? rows(result.archiveReasons) : main.slice(0, 4))
        .map(row => '<li>' + text(labels[row.code] || row.label) + '</li>').join('') + '</ul>' +
      (entries.length && !result.archived ? '<details><summary>查看 ' + entries.length + ' 项缺项</summary><ul>' +
        entries.map(row => '<li>' + text(row.label) + ' <small>' + text(row.path) + '</small></li>').join('') + '</ul></details>' : '') + '</div>';
  }

  function publicStages(data, result, side) {
    const stage = (index, body) => '<section class="wb-card lq-stage" id="wb-step-' + index + '" tabindex="-1"><h3>' +
      index + ' · ' + escape(titles[index - 1]) + '</h3>' + body + '</section>';
    const note = index => {
      const row = rows(data.steps).find(step => step.step === index);
      return row?.text ? '<p class="wb-original">' + text(row.text) + '</p>' : '';
    };
    const document = link('打开飞书白盒云文档', data.feishuWhiteboxDocUrl);
    return '<div class="ssj-wb-stack lq-whitebox-stages">' + stage(1, benchmark(data) + note(1)) +
      stage(2, note(2) + (data.visualBible ? definition([['统一色板', rows(data.visualBible.palette).join(' · ')]]) : '') +
        '<div class="wb-frames">' + rows(data.visualBible?.characterSheets).map(src => image(src, '角色视觉圣经')).join('') +
        rows(data.shots).flatMap(shot => rows(shot.keyframes)).map(frame => image(frame.url, frame.name || '关键帧')).join('') + '</div>') +
      stage(3, note(3) + (rows(data.shots).length ? '<div class="wb-shots">' + data.shots.map(shotDetails).join('') + '</div>' : empty)) +
      stage(4, '<div class="wb-audio">' + sound(result) + '</div>' + note(4)) +
      stage(5, (document ? '<div class="ssj-feishu-card">' + document + '</div>' : '') + versionPlayer(data) + note(5) + side) + '</div>';
  }

  function render(root, result, publicView = false) {
    const data = result.dossier || {};
    const status = result.qaGateStatus || {};
    const side = panel(result.archived ? '历史验收签字' : '验收签字', signatures(result), 'wb-signoffs');
    root.innerHTML = '<section class="wb-workbench"><header class="wb-title"><div><p>白盒制片 · ' +
      text(result.businessLineLabel || result.businessLine || '归属待核验') + '</p><h2>' + text(result.title) + '</h2></div><div class="wb-title-actions">' +
      '<span class="wb-numbers">' + escape(durationLabel(result)) + '</span>' +
      link('飞书白盒文档', data.feishuWhiteboxDocUrl) + '</div></header>' + alert(result) +
      (result.archived ? '<div class="wb-archive-detail">' + (result.finalUrl ? panel('历史成片', media('video', result.finalUrl, '历史成片')) : '') + side +
        '</div>' : '<nav class="ssj-stepper wb-stepper" aria-label="五关状态">' + titles.map((name, i) => '<a href="#wb-step-' + (i + 1) +
        '" data-wb-step="' + (i + 1) + '" class="wb-' + (status['step' + (i + 1)] || 'pending') + '">' +
        (i + 1) + ' ' + escape(name) + '<span>' + statusLabel(status['step' + (i + 1)]) + '</span></a>').join('') + '</nav>' +
      (publicView ? publicStages(data, result, side) : '<p class="wb-scroll-note">向下查看分镜原文、素材与签字记录</p><div class="wb-layout"><aside class="wb-rail">' + panel('白盒产物', artifacts(data)) + '</aside><main class="wb-main">' +
      '<div class="wb-top">' + panel('对标拆解', benchmark(data)) + panel('版本审片', versionPlayer(data)) + '</div>' +
      panel('视觉与逐镜动态', (data.visualBible ? definition([['统一色板', rows(data.visualBible.palette).join(' · ')]]) : '') +
        '<div class="wb-frames">' + rows(data.visualBible?.characterSheets).map(src => image(src, '角色视觉圣经')).join('') + '</div>' +
        (rows(data.shots).length ? '<div class="wb-shots">' + data.shots.map(shotDetails).join('') + '</div>' : empty)) +
      panel('独立五轨试听', sound(result), 'wb-audio') + '</main>' + side + '</div>')) +
      '<dialog class="wb-zoom" aria-label="高清接触表"><header><strong data-wb-zoom-label></strong><div>' +
      ['适配', '100%', '150%', '200%'].map((v, i) => '<button type="button" data-wb-scale="' + i + '">' + v + '</button>').join('') +
      '<button type="button" data-wb-close>关闭</button></div></header><div class="wb-zoom-body"><div class="wb-viewport"><img alt=""></div>' +
      '<aside>使用左右方向键切换关键帧。按 Esc 退出。</aside></div><div class="wb-filmstrip"></div></dialog></section>';

    function showFrame(dialog, buttons, i) {
      const button = buttons[(i + buttons.length) % buttons.length];
      dialog.dataset.frame = String(buttons.indexOf(button));
      dialog.querySelector('[data-wb-zoom-label]').textContent = (buttons.indexOf(button) + 1) + ' / ' + buttons.length + ' · ' + button.dataset.name;
      const img = dialog.querySelector('.wb-viewport img');
      img.src = button.dataset.wbImage;
      img.alt = button.dataset.name;
      img.style.width = '';
      dialog.querySelectorAll('[data-wb-frame-index]').forEach((el, n) => el.setAttribute('aria-current', n === buttons.indexOf(button) ? 'true' : 'false'));
    }

    root.addEventListener('play', event => {
      if (!(event.target instanceof HTMLMediaElement)) return;
      document.querySelectorAll('.wb-workbench video, .wb-workbench audio, #review-lightbox-modal video').forEach(el => {
        if (el !== event.target) el.pause();
      });
      event.target.closest('.wb-audio-row')?.querySelector('[data-wb-solo]')?.setAttribute('aria-pressed', 'true');
    }, true);
    const resetSolo = event => event.target.closest?.('.wb-audio-row')?.querySelector('[data-wb-solo]')?.setAttribute('aria-pressed', 'false');
    root.addEventListener('pause', resetSolo, true);
    root.addEventListener('ended', resetSolo, true);
    if (result.archived) return;
    const dialog = root.querySelector('.wb-zoom');
    const frames = [...root.querySelectorAll('button[data-wb-image]')];
    let origin = null;
    dialog.addEventListener('close', () => origin?.focus());
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape') event.stopPropagation();
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopPropagation();
        showFrame(dialog, frames, Number(dialog.dataset.frame) + (event.key === 'ArrowLeft' ? -1 : 1));
      }
    });
    root.addEventListener('click', async event => {
      const button = event.target.closest('button');
      const step = event.target.closest('[data-wb-step]');
      if (step) {
        event.preventDefault();
        const details = root.querySelector('#wb-step-' + step.dataset.wbStep + ' details');
        if (publicView) {
          const section = root.querySelector('#wb-step-' + step.dataset.wbStep);
          section?.scrollIntoView({ block: 'start' });
          section?.focus({ preventScroll: true });
        } else if (details) { details.open = true; details.scrollIntoView({ block: 'nearest' }); details.querySelector('summary').focus(); }
      }
      if (!button) return;
      if (button.hasAttribute('data-wb-solo')) {
        const track = button.closest('.wb-audio-row').querySelector('audio');
        if (track.paused) {
          try { await track.play(); } catch { button.setAttribute('aria-pressed', 'false'); }
        } else track.pause();
      }
      if (button.hasAttribute('data-wb-copy')) {
        const prompt = button.closest('.wb-prompt');
        const status = prompt.querySelector('[role="status"]');
        try {
          await navigator.clipboard.writeText(prompt.querySelector('[data-wb-verbatim]').textContent);
          status.textContent = '✓ 已复制';
        } catch { status.textContent = '复制失败，可以选中原文复制'; }
      }
      if (button.dataset.wbImage) {
        origin = button;
        dialog.querySelector('.wb-filmstrip').innerHTML = frames.map((frame, i) => '<button type="button" data-wb-frame-index="' +
          i + '">' + escape(frame.dataset.name) + '</button>').join('');
        showFrame(dialog, frames, frames.indexOf(button));
        dialog.showModal();
        dialog.querySelector('[data-wb-close]').focus();
      }
      if (button.hasAttribute('data-wb-close')) dialog.close();
      if (button.dataset.wbScale !== undefined) {
        const img = dialog.querySelector('.wb-viewport img');
        img.style.width = ['', '100%', '150%', '200%'][Number(button.dataset.wbScale)] || '';
      }
      if (button.dataset.wbFrameIndex !== undefined) showFrame(dialog, frames, Number(button.dataset.wbFrameIndex));
    });
    root.addEventListener('change', event => {
      if (event.target.hasAttribute('data-wb-audit-filter')) {
        const choice = event.target.value;
        root.querySelectorAll('.wb-timeline li').forEach(row => { row.hidden = Boolean(choice && choice !== row.dataset.status && choice !== row.dataset.step); });
      }
      if (!event.target.hasAttribute('data-wb-version')) return;
      const v = rows(data.versions)[Number(event.target.value)];
      if (!v) return;
      const stage = root.querySelector('[data-wb-stage]');
      const old = stage.querySelector('video');
      const keep = root.querySelector('.wb-keep input').checked;
      const position = old?.currentTime || 0;
      old?.pause();
      stage.innerHTML = media('video', v.url, '成片 ' + v.id);
      const next = stage.querySelector('video');
      if (keep && position && next) next.addEventListener('loadedmetadata', () => { next.currentTime = Math.min(position, next.duration); }, { once: true });
      root.querySelector('[data-wb-revision-note]').textContent = v.notes || absent;
    });
  }

  async function mount(root, id, title, endpoint = '/api/studio-v2/whitebox') {
    if (!root || root.dataset.project === id) return;
    root.dataset.project = id;
    root.innerHTML = '<p class="wb-empty" role="status">读取白盒资料…</p>';
    try {
      const publicView = endpoint === '/api/lingqiao/v5/detail';
      const response = await fetch(scoped(endpoint + '?project=' + encodeURIComponent(id)),
        { cache: 'no-store', credentials: publicView ? 'omit' : 'same-origin' });
      if (response.status === 401) throw Error('请用获授权的工作台管理员会话查看制片原文。');
      if (!response.ok) throw Error('未找到当前业务线的白盒记录。');
      const result = await response.json();
      if (root.isConnected && root.dataset.project === id) render(root, result, publicView);
      return result;
    } catch (error) {
      if (root.isConnected && root.dataset.project === id) root.innerHTML = '<div class="wb-warning" role="alert"><strong>' +
        text(title) + '</strong><p>' + text(error.message) + '</p></div>';
    }
  }

  function renderShelves(root, projects, search = '', tab = 'review') {
    if (!root) return;
    const filter = String(search || '').trim().toLowerCase();
    const sections = [
      ['待补白盒草稿', 'draft'],
      ['待核验历史素材', 'awaiting-proof'],
      ['历史归档 · 业务线待核验', 'unassigned'],
      [projects.some(row => row.archivePlayable) ? '历史成片归档' : '历史黑盒隔离归档', 'archive'],
    ];
    const open = new Set([...root.querySelectorAll('details[open]')].map(row => row.dataset.shelf));
    root.innerHTML = sections.map(([label, shelf]) => {
      const data = projects.filter(p => p.whiteboxPlayback === shelf && (p.title + ' ' + p.id).toLowerCase().includes(filter));
      return data.length ? '<details class="wb-shelf" data-shelf="' + shelf + '"' + (open.has(shelf) || shelf === 'draft' ? ' open' : '') +
        '><summary>' + escape(label) + '（' + data.length + ' 条）</summary><ul>' + data.map(p =>
          '<li><a href="' + escape(scoped('/studio?tab=' + (tab === 'workflow' ? 'workflow' : 'review') + '&project=' + encodeURIComponent(p.id))) + '">' + text(p.title) + '</a>' +
          (p.workDate ? '<time>' + escape(p.workDate) + '</time>' : '') +
          (p.whiteboxArchiveReasons?.length ? '<div class="wb-archive-reasons">' +
            p.whiteboxArchiveReasons.map(reason => escape(reason.label)).join(' · ') + '</div>' : '') + '</li>').join('') + '</ul></details>' : '';
    }).join('');
  }

  async function filters(root, tab) {
    if (!root || root.hasChildNodes()) return;
    try {
      const response = await fetch('/api/studio-v2/whitebox-lines', { cache: 'no-store' });
      const { lines } = await response.json();
      if (!lines?.length) return;
      const current = new URLSearchParams(location.search);
      root.innerHTML = '<label class="wb-filter">业务线 <select aria-label="业务线"><option value="">已授权业务线</option>' +
        lines.map(row => '<option value="' + escape(row.businessLine) + '"' + (current.get('businessLine') === row.businessLine ? ' selected' : '') +
          '>' + escape(row.label) + '</option>').join('') + '</select></label>';
      root.querySelector('select').addEventListener('change', event => {
        const params = new URLSearchParams({ tab });
        const picked = lines.find(row => row.businessLine === event.target.value);
        if (picked) { params.set('product_code', picked.product_code); params.set('businessLine', picked.businessLine); }
        location.assign('/studio?' + params);
      });
    } catch { /* Existing review and workflow pages report API availability. */ }
  }
  function workflowOverview() {
    const checks = ['成片 ≤15.0 秒', '逐镜关键帧与完整提示词', 'Google 原生音轨 −an 剥离', '环境底噪、拟音、Foley、BGM 与按需人声', '独立逐关签字'];
    return '<ol class="wb-stepper" aria-label="五步白盒流程">' + titles.map((title, i) =>
      '<li class="wb-overview-step">' + (i + 1) + ' · ' + escape(title) + '<small>' + escape(checks[i]) + '</small></li>').join('') + '</ol>';
  }
  return { mount, renderShelves, scoped, filters, workflowOverview };
})();
