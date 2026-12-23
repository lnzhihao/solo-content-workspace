// The Studio worker supplies its existing authorization, state store and response helpers.
async function readWhiteboxIndex(env, key) {
  const data = await env.STATE_KV?.get(key, 'json').catch(() => null);
  return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
}

async function readWhiteboxIndexes(env) {
  const [media, acceptance, assets] = await Promise.all([
    readWhiteboxIndex(env, WHITEBOX_EVIDENCE_KEY),
    readWhiteboxIndex(env, WHITEBOX_ACCEPTANCE_KEY),
    readWhiteboxIndex(env, WHITEBOX_ASSET_KEY),
  ]);
  return { media, acceptance, assets, registry: whiteboxRegistry(env) };
}

const whiteboxRecord = (index, id) => Object.hasOwn(index, id) && index[id]?.projectId === id ? index[id] : null;

async function whiteboxValidation(project, indexes) {
  const report = validateWhiteboxProject(project, {
    evidence: whiteboxRecord(indexes.media, project.id),
    acceptance: whiteboxRecord(indexes.acceptance, project.id),
    digest: project.whitebox ? await whiteboxDigest(project.whitebox) : null,
  });
  report.missing.push(...whiteboxBindingIssues(project, indexes.registry, indexes.assets));
  report.ok = report.missing.length === 0;
  report.status = report.ok ? 'review_ready' : WHITEBOX_DRAFT;
  return report;
}

function whiteboxPreservesDelivery(previous, candidate) {
  return previous && JSON.stringify(whiteboxProjectMedia(previous)) === JSON.stringify(whiteboxProjectMedia(candidate)) &&
    previous.status === candidate.status && previous.currentStep === candidate.currentStep &&
    JSON.stringify(previous.whitebox) === JSON.stringify(candidate.whitebox) &&
    JSON.stringify(previous.bossReview) === JSON.stringify(candidate.bossReview) &&
    previous.qa?.durationSec === candidate.qa?.durationSec;
}

function whiteboxSubmissionRequested(project, raw, existing, operation) {
  if (raw?.draftOnly === true || raw?.status === WHITEBOX_DRAFT) return false;
  if (raw?.submitForReview === true || raw?.submitFinalReview === true || raw?.reviewIntent === 'final') return true;
  if (whiteboxPreservesDelivery(existing, project)) return false;
  const advanced = /completed|review|approved|publish|deliver|^done$|待审|过审|发布|完成|定版/i;
  const baseStatus = raw?.status ?? (existing ? project.status : '');
  return operation === 'upload-merge' || advanced.test(baseStatus) || Number(raw?.bossReview?.rating) >= 4 ||
    (!existing && Boolean(whiteboxProjectMedia(project).final) && !/draft|processing|queued|running/i.test(baseStatus));
}

function whiteboxBlocked(report) {
  return response({ ok: false, error: 'WHITEBOX_INCOMPLETE', status: WHITEBOX_DRAFT,
    message: '白盒资料或验真证据待补，暂缓送审', missing: report.missing }, 400);
}

async function whiteboxPrepareWrite(project, raw, existing, indexes, operation) {
  if (!project) return { project };
  if (existing && whiteboxHistoricalProject(existing)) project.whiteboxHistorical = true;
  if (raw?.whitebox != null && !whiteboxDossier(raw.whitebox)) {
    return { failure: response({ ok: false, error: 'WHITEBOX_INVALID_DOSSIER', status: WHITEBOX_DRAFT,
      missing: [{ path: 'whitebox', code: 'INVALID_DOSSIER', label: '白盒对象须可读取且不超过 240 KB' }] }, 422) };
  }
  const report = await whiteboxValidation(project, indexes);
  if (report.missing.some(item => ['OWNER_ASSET_BLOCKED', 'GENERATION_POLICY_BLOCKED', 'CROSS_LINE_REFERENCE'].includes(item.code))) {
    return { failure: whiteboxBlocked(report) };
  }
  const submit = whiteboxSubmissionRequested(project, raw, existing, operation);
  if (submit && !report.ok) return { failure: whiteboxBlocked(report) };
  if (submit && project.status === WHITEBOX_DRAFT) project.status = 'completed';
  if (!submit && (raw?.draftOnly === true || !whiteboxPreservesDelivery(existing, project))) project.status = WHITEBOX_DRAFT;
  return { project, report, submit };
}

async function whiteboxPublicProject(project, indexes) {
  const proof = whiteboxRecord(indexes.media, project.id);
  const report = project.whitebox ? await whiteboxValidation(project, indexes) : null;
  const playable = report?.ok && project.status !== WHITEBOX_DRAFT;
  const historicalRisk = whiteboxHistoricalProject(project) || whiteboxIsHistoricalRisk(project, proof);
  const playback = playable ? 'verified' : (historicalRisk) ? 'archive'
    : !project.businessLine ? 'unassigned' : project.whitebox || project.status === WHITEBOX_DRAFT ? 'draft' : 'awaiting-proof';
  const next = { ...project, whiteboxPlayback: playback };
  if (playback === 'archive') next.whiteboxArchiveReasons = whiteboxArchiveReasons(project, proof);
  delete next.whitebox;
  delete next.sourcePath;
  const original = whiteboxProjectMedia(project).original;
  const media = report?.probes || array(proof?.media);
  const originalVerified = playable && whiteboxMediaProof(media.find(row => row?.url === original), original,
    ['silent-shot', 'silent-final', 'final-mix']);
  next.cloudSync = { ...next.cloudSync };
  if (!originalVerified) {
    next.originalDriveId = '';
    next.originalVideoUrl = '';
    next.originalStreamUrl = '';
    next.cloudSync.originalDriveId = '';
    next.cloudSync.originalStreamUrl = '';
  }
  if (!playable) {
    for (const key of ['finalDriveId', 'finalVideoUrl', 'finalStreamUrl', 'previewDriveId', 'previewVideoUrl', 'previewStreamUrl']) {
      next[key] = '';
      delete next.cloudSync[key];
    }
    next.mergedClips = [];
    next.status = WHITEBOX_DRAFT;
  }
  // Public Studio routes expose descriptive metadata and attested delivery tracks.
  for (const key of ['directorPlan', 'styleBible', 'characters', 'shots', 'redrawHistory', 'logs', 'montageEdl']) delete next[key];
  return next;
}

function whiteboxPrivateResponse(value, status = 200) {
  return Response.json(value, { status, headers: { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
}

function whiteboxSafeDossier(project, report, indexes) {
  const dossier = project.whitebox;
  if (!dossier) return null;
  const assets = indexes.assets.assets || {};
  const assetForUrl = new Set(Object.values(assets).filter(row =>
    row?.url && row.businessLine === project.businessLine && row.product_code === project.product_code &&
    (!row.ownerAsset || project.businessLine === 'personal_ip') && !row.veoChineseLipSync && !row.animeStaticLipSync).map(row => row.url));
  const documents = new Set(Object.values(indexes.assets.documents || {}).filter(row =>
    row?.projectId === project.id && row.businessLine === project.businessLine && row.product_code === project.product_code &&
    whiteboxLink(row.url) && /\.(?:feishu\.cn|larksuite\.com)$/.test(new URL(row.url).hostname)).map(row => row.url));
  const verified = new Map(report.probes.filter(row => assetForUrl.has(row.url) || row.kind === 'final-mix' || row.kind === 'silent-final')
    .map(row => [row.url, row]));
  const allow = (url, kinds) => whiteboxMediaProof(verified.get(url), url, kinds);
  const final = url => report.historical ? null : allow(url, ['final-mix', 'silent-final']);
  const trustedAudio = url => !report.historical && whiteboxIndependentAudio([...verified.values()], url) ? url : '';
  const trustedAudioSpec = url => {
    const safeUrl = trustedAudio(url);
    const probe = safeUrl ? verified.get(safeUrl) : null;
    if (!probe) return null;
    const spec = {};
    if (Number.isInteger(probe.sampleRateHz) && probe.sampleRateHz > 0) spec.sampleRateHz = probe.sampleRateHz;
    if (Number.isInteger(probe.bitDepth) && probe.bitDepth > 0) spec.bitDepth = probe.bitDepth;
    if (Number.isInteger(probe.channels) && probe.channels > 0) spec.channels = probe.channels;
    if (typeof probe.audioCodec === 'string' && probe.audioCodec) spec.codec = probe.audioCodec;
    if (probe.generationModel === 'physical_foley_bed_v1' || probe.track3Mode === 'physical_foley_bed_v1') {
      spec.mode = 'physical_foley_bed_v1';
    } else if (probe.generationModel === 'MMAudio V2' || probe.generationModel === 'mmaudio_v2') {
      spec.mode = probe.generationModel;
    }
    return Object.keys(spec).length ? spec : null;
  };
  const audio = dossier.audio || {};
  const safeAudio = row => row && { ...row, url: trustedAudio(row.url), ...(trustedAudioSpec(row.url) ? { spec: trustedAudioSpec(row.url) } : {}) };
  const playable = (url, kind) => kind === 'video' ? (final(url) || (!report.historical && allow(url, ['silent-shot'])))?.url || ''
    : kind === 'audio' ? trustedAudio(url) : '';
  const stemSpecs = Object.fromEntries(Object.keys(WHITEBOX_STEM_LABELS)
    .map(key => [key, audio.stems?.[key] === null ? null : trustedAudioSpec(audio.stems?.[key])])
    .filter(([, spec]) => Boolean(spec)));
  const masterSpec = trustedAudioSpec(audio.stems?.finalMixUrl);
  return {
    ...dossier,
    contactSheet12Url: assetForUrl.has(dossier.contactSheet12Url) ? dossier.contactSheet12Url : '',
    benchmark: dossier.benchmark && { ...dossier.benchmark,
      contactSheet: assetForUrl.has(dossier.benchmark.contactSheet) ? dossier.benchmark.contactSheet : '',
      previewUrl: !report.historical && allow(dossier.benchmark.previewUrl, ['silent-shot'])?.url || '' },
    visualBible: dossier.visualBible && { ...dossier.visualBible,
      characterSheets: array(dossier.visualBible.characterSheets).filter(src => assetForUrl.has(src)) },
    feishuWhiteboxDocUrl: documents.has(dossier.feishuWhiteboxDocUrl) ? dossier.feishuWhiteboxDocUrl : '',
    versions: array(dossier.versions).map(v => ({ ...v, url: final(v?.url)?.url || '' })),
    steps: array(dossier.steps).map(step => ({ ...step, artifacts: array(step?.artifacts).map(a => ({
      ...a, url: ['audio', 'video'].includes(a?.kind) ? playable(a.url, a.kind)
        : a?.kind === 'image' && assetForUrl.has(a.url) ? whiteboxMediaUrl(a.url)
          : a?.kind === 'document' && documents.has(a.url) ? a.url : '',
    })) })),
    shots: array(dossier.shots).map(shot => ({ ...shot, keyframes: array(shot.keyframes).filter(f => assetForUrl.has(f.url)), versions: array(shot?.versions).map(v => {
      const proof = !report.historical && allow(v?.url, ['silent-shot']);
      const candidates = array(v?.candidates).map(candidate => ({ ...candidate,
        url: !report.historical ? allow(candidate?.url, ['silent-shot'])?.url || '' : '' }));
      return { ...v, candidates, url: proof?.url || '', probe: proof ? { audioStreams: 0, durationSec: proof.durationSec,
        width: proof.width, height: proof.height, fps: proof.fps, probedAt: proof.probedAt } : null };
    }) })),
    audio: { stems: Object.fromEntries(Object.keys(WHITEBOX_STEM_LABELS).map(key =>
      [key, audio.stems?.[key] === null ? null : trustedAudio(audio.stems?.[key])])),
      ...(Object.keys(stemSpecs).length ? { stemSpecs } : {}),
      vo: safeAudio(audio.vo), bgm: safeAudio(audio.bgm), sfx: array(audio.sfx).map(safeAudio),
      master: report.loudness ? { meter: report.loudness.meter, interval: report.loudness.interval,
        durationSec: report.loudness.durationSec, lufs: report.loudness.integratedLufs, dbtp: report.loudness.truePeakDbtp,
        ...(masterSpec?.sampleRateHz ? { sampleRateHz: masterSpec.sampleRateHz } : {}),
        ...(masterSpec?.bitDepth ? { bitDepth: masterSpec.bitDepth } : {}),
        ...(masterSpec?.channels ? { channels: masterSpec.channels } : {}) } : null },
  };
}

const whiteboxDrivePath = /^\/api\/media\/(gdrive-stream|gdrive-thumb)\/([\w-]+)$/;
const whiteboxStoredPath = /^\/__whitebox_media\/([\w.-]{1,140})$/;

async function whiteboxStoredMedia(request, store, key, { sha256, manifestSha256, mime } = {}) {
  const { value, metadata } = await store.getWithMetadata(key, { type: 'arrayBuffer' });
  if (!value?.byteLength || !['image/jpeg', 'image/png', 'video/mp4', 'audio/wav'].includes(metadata?.mime)) return whiteboxScopeDenied();
  if (mime && !mime.includes(metadata.mime)) return whiteboxScopeDenied();
  const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  let manifest;
  if (metadata.segmented === true) {
    try { manifest = JSON.parse(new TextDecoder().decode(value)); }
    catch { return whiteboxScopeDenied(); }
    if (!sha256 || !manifestSha256 || await digest(value) !== manifestSha256 ||
        manifest?.sha256 !== sha256 || !Array.isArray(manifest.parts) ||
        !manifest.parts.length || manifest.parts.length > 64 || !manifest.parts.every(part =>
          /^[a-f0-9]{64}$/.test(part?.sha256) && Number.isInteger(part.size) && part.size > 0 && part.size <= 8 * 1024 * 1024)) {
      return whiteboxScopeDenied();
    }
  } else if (sha256 && await digest(value) !== sha256) return whiteboxScopeDenied();
  const size = manifest ? manifest.parts.reduce((sum, part) => sum + part.size, 0) : value.byteLength;
  const headers = new Headers({ 'content-type': metadata.mime, 'accept-ranges': 'bytes', 'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff' });
  const requested = request.headers.get('range');
  let start = 0;
  let end = size - 1;
  if (requested) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(requested);
    start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2] || 0));
    end = match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
    if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end) {
      headers.set('content-range', 'bytes */' + size);
      return new Response(null, { status: 416, headers });
    }
    headers.set('content-range', 'bytes ' + start + '-' + end + '/' + size);
  }
  headers.set('content-length', String(end - start + 1));
  const init = { status: requested ? 206 : 200, headers };
  if (request.method === 'HEAD') return new Response(null, init);
  if (!manifest) return new Response(requested ? value.slice(start, end + 1) : value, init);
  const segments = [];
  let offset = 0;
  manifest.parts.forEach((part, index) => {
    if (offset <= end && offset + part.size > start) segments.push({ part, offset, index });
    offset += part.size;
  });
  const readPart = async ({ part, offset, index }) => {
    const { value: bytes } = await store.getWithMetadata(key + '.part-' + index, { type: 'arrayBuffer' });
    if (bytes?.byteLength !== part.size || await digest(bytes) !== part.sha256) throw Error('媒体分片验真失败');
    return new Uint8Array(bytes, Math.max(0, start - offset), Math.min(part.size, end + 1 - offset) - Math.max(0, start - offset));
  };
  let initial;
  try { initial = await readPart(segments.shift()); }
  catch { return whiteboxScopeDenied(); }
  return new Response(new ReadableStream({
    async pull(controller) {
      if (!initial && !segments.length) { controller.close(); return; }
      controller.enqueue(initial || await readPart(segments.shift()));
      initial = null;
    },
  }), init);
}

function whiteboxGuardedMedia(dossier, projectId, allowed) {
  if (!dossier) return null;
  function guard(value) {
    if (!whiteboxDrivePath.test(value || '') && !whiteboxStoredPath.test(value || '')) return '';
    allowed.add(value);
    return '/api/studio-v2/whitebox-media?project=' + encodeURIComponent(projectId) + '&asset=' + encodeURIComponent(value);
  }
  const frames = values => array(values).map(frame => ({ ...frame, url: guard(frame?.url) }));
  const audio = dossier.audio || {};
  const audioRow = row => row && { ...row, url: guard(row.url) };
  return {
    ...dossier,
    benchmark: dossier.benchmark && { ...dossier.benchmark, contactSheet: guard(dossier.benchmark.contactSheet),
      previewUrl: guard(dossier.benchmark.previewUrl) },
    contactSheet12Url: guard(dossier.contactSheet12Url),
    visualBible: dossier.visualBible && { ...dossier.visualBible, characterSheets: array(dossier.visualBible.characterSheets).map(guard).filter(Boolean) },
    versions: array(dossier.versions).map(row => ({ ...row, url: guard(row.url) })),
    steps: array(dossier.steps).map(row => ({ ...row, artifacts: array(row.artifacts).map(art => ({
      ...art, url: ['audio', 'video', 'image'].includes(art?.kind) ? guard(art.url) : art.url,
    })) })),
    shots: array(dossier.shots).map(shot => ({ ...shot, keyframes: frames(shot.keyframes),
      versions: array(shot.versions).map(ver => ({ ...ver, url: guard(ver.url), candidates: frames(ver.candidates) })) })),
    audio: { ...audio, vo: audioRow(audio.vo), bgm: audioRow(audio.bgm), sfx: array(audio.sfx).map(audioRow),
      stems: Object.fromEntries(Object.entries(audio.stems || {}).map(([key, val]) => [key, val === null ? null : guard(val)])) },
  };
}

async function serveStudioWhitebox(request, env, url, ctx) {
  const mediaRequest = url.pathname.endsWith('/whitebox-media');
  if (request.method !== 'GET' && !(mediaRequest && request.method === 'HEAD')) {
    return whiteboxPrivateResponse({ ok: false, error: 'METHOD_NOT_ALLOWED' }, 405);
  }
  const scope = await studioWhiteboxScope(request, env, url);
  const admin = scope.auth;
  const privateRead = ['admin_session', 'admin_gate', 'admin_key'].includes(admin?.mode);
  if (!privateRead) return whiteboxPrivateResponse({ ok: false, error: 'UNAUTHORIZED', message: '请用工作台管理员会话查看制片原文' }, 401);
  const id = url.searchParams.get('project');
  if (!id || !/^[\w-]{1,120}$/.test(id)) return whiteboxPrivateResponse({ ok: false, error: 'INVALID_ID' }, 400);
  const state = await studioV2ReadState(env);
  const stored = state.projects.find(row => row.id === id);
  const project = stored && scope.ownedProject(stored);
  if (!project || !scope.permits(project, 'read')) return whiteboxPrivateResponse({ ok: false, error: 'NOT_FOUND' }, 404);
  const indexes = await readWhiteboxIndexes(env);
  const report = await whiteboxValidation(project, indexes);
  const allowed = new Set();
  const dossier = whiteboxGuardedMedia(whiteboxSafeDossier(project, report, indexes), id, allowed);
  if (mediaRequest) {
    const asset = url.searchParams.get('asset');
    if (!allowed.has(asset)) return whiteboxScopeDenied();
    const storedAsset = whiteboxStoredPath.exec(asset || '');
    if (storedAsset && env.WHITEBOX_PRIVATE_MEDIA) {
      const proof = report.probes.find(probe => probe?.url === asset);
      return whiteboxStoredMedia(request, env.WHITEBOX_PRIVATE_MEDIA, storedAsset[1], proof);
    }
    const path = whiteboxDrivePath.exec(asset || '');
    if (!path) return whiteboxScopeDenied();
    const headers = new Headers(request.headers);
    headers.delete('cookie');
    headers.delete('authorization');
    const upstream = new Request(new URL(asset, url.origin), { method: request.method, headers });
    const res = path[1] === 'gdrive-stream'
      ? await handleGdriveStream(upstream, path[2], env, ctx)
      : await handleGdriveThumb(upstream, path[2], ctx);
    const resultHeaders = new Headers(res.headers);
    resultHeaders.set('cache-control', 'private, no-store');
    return new Response(res.body, { status: res.status, headers: resultHeaders });
  }
  const archiveEvidence = whiteboxRecord(indexes.media, project.id);
  return whiteboxPrivateResponse({
    ok: true, title: project.title, projectId: project.id, archived: report.historical,
    status: report.status, missing: report.missing, signatures: report.signatures,
    archiveReasons: whiteboxArchiveReasons(project, archiveEvidence),
    businessLine: project.businessLine || null, product_code: project.product_code || null,
    businessLineLabel: whiteboxLine(scope.registry, project.businessLine)?.label || null,
    maxDurationSec: WHITEBOX_MAX_DURATION, durationSec: report.historical ? whiteboxArchiveDuration(project, archiveEvidence) : report.durationSec,
    googleAudioStripped: report.googleAudioStripped, veoChineseLipSyncBlocked: true,
    lufsTarget: WHITEBOX_LUFS_TARGET, measuredLufs: report.measuredLufs, qaGateStatus: report.qaGateStatus, dossier,
  });
}

function whiteboxRegistry(env) {
  if (typeof env.WHITEBOX_PRODUCT_LINES_JSON !== 'string') return WHITEBOX_BUILTIN_LINES;
  try {
    return whiteboxMergeRegistry(WHITEBOX_BUILTIN_LINES, JSON.parse(env.WHITEBOX_PRODUCT_LINES_JSON));
  } catch { return WHITEBOX_BUILTIN_LINES; }
}

async function studioWhiteboxScope(request, env, url) {
  const registry = whiteboxRegistry(env);
  const [auth, index] = await Promise.all([env.AUTH_SESSION_SECRET ? cAuthorizeAdmin(request, env) : null, readWhiteboxIndex(env, WHITEBOX_SCOPE_KEY)]);
  const username = auth?.user?.id;
  const assignments = username && Object.hasOwn(index.principals || {}, username) ? index.principals[username] : null;
  const product = url.searchParams.get('product_code');
  const line = url.searchParams.get('businessLine');
  const visible = (mode, id) => Boolean(whiteboxLine(registry, id) && array(assignments?.[mode]).includes(id));
  const lines = Object.entries(registry).filter(([id]) => visible('read', id) || visible('write', id))
    .map(([id, entry]) => ({ businessLine: id, product_code: entry.product_code, label: entry.label }));
  const invalid = (product !== null && !['personal', 'hicreator', 'aipi'].includes(product)) ||
    (line !== null && (!whiteboxLine(registry, line) || (product && registry[line].product_code !== product)));
  const permits = (project, mode) => {
    const id = project?.businessLine;
    const productCode = project?.product_code;
    const entry = whiteboxLine(registry, id);
    if (invalid) return false;
    if (!entry) return mode === 'read' && !product && !line && assignments?.historical === true;
    return productCode === entry.product_code && (!product || product === productCode) && (!line || line === id) &&
      (visible(mode, id) || (mode === 'read' && visible('write', id)));
  };
  const ownedProject = project => {
    const registered = whiteboxRecord(index.historicalProjects || {}, project.id);
    if (!registered) return project;
    return { ...project, whiteboxHistorical: true, businessLine: project.businessLine || registered.businessLine,
      product_code: project.product_code || registered.product_code };
  };
  const historical = !product && !line && assignments?.historical === true;
  return { registry, auth, lines, permits, ownedProject, invalid, historical };
}

const whiteboxScopeDenied = () => response({ ok: false, error: 'WHITEBOX_SCOPE_DENIED', message: '项目在当前业务线不可访问' }, 404);

function studioWhiteboxInput(raw, existing, scope, id) {
  const input = raw?.whitebox ?? existing?.whitebox;
  const solution = normalizeWhiteboxContract(input, scope.registry);
  const line = raw?.businessLine ?? solution.dossier?.businessLine ?? existing?.businessLine ??
    (['aipi', 'hicreator'].includes(raw?.product_code) ? raw.product_code : '');
  const product = raw?.product_code ?? solution.dossier?.product_code ?? existing?.product_code ?? whiteboxLine(scope.registry, line)?.product_code;
  const project = { id, businessLine: line, product_code: product, whitebox: solution.dossier };
  if ((existing?.businessLine && existing.businessLine !== line) || (existing?.product_code && existing.product_code !== product) ||
      (solution.dossier?.businessLine && solution.dossier.businessLine !== line) ||
      (solution.dossier?.product_code && solution.dossier.product_code !== product)) {
    return { failure: response({ ok: false, error: 'WHITEBOX_SCOPE_CONFLICT', status: WHITEBOX_DRAFT,
      missing: [{ path: 'businessLine', label: '已有项目归属与来件不一致', code: 'CROSS_LINE_REFERENCE' }] }, 400) };
  }
  if (solution.conflicts.length) return { failure: response({ ok: false, error: 'WHITEBOX_CONTRACT_CONFLICT',
    status: WHITEBOX_DRAFT, missing: solution.conflicts }, 400) };
  if (!line && !product && existing && scope.permits(existing, 'read') && scope.auth &&
      raw?.draftOnly === true) return { project };
  if (!scope.permits(project, 'write')) return { failure: whiteboxScopeDenied() };
  return { project };
}

function whiteboxScopedHistory(state, scope) {
  const projects = state.projects.map(scope.ownedProject).filter(project => scope.permits(project, 'read'));
  const ids = new Set(projects.map(project => project.id));
  const recentEvents = array(state.recentEvents).filter(event => ids.has(event.projectId));
  return { ...state, projects, recentEvents, playbook: scope.historical ? state.playbook : [],
    v1Postmortem: scope.historical ? state.v1Postmortem : [] };
}
