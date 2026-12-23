const LINGQIAO_PUBLIC_KEY = 'studio_v2_lingqiao_public_v5';
const LINGQIAO_PUBLIC_API = '/api/lingqiao/v5/';
const lingqiaoId = /^[\w-]{1,120}$/;
const lingqiaoIso = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
const lingqiaoText = value => typeof value === 'string' ? value.split('\n').map(line =>
  /(?:\/Users\/|\/home\/|file:\/\/|localhost|127\.0\.0\.1|bearer\s+|(?:api.?key|token|secret|password|cookie|口令|凭证)\s*[:=：]|[?&](?:token|signature|access_token|key)=)/i.test(line)
    ? '［内部字段已隐藏］' : line).join('\n').slice(0, 12000) : null;
const lingqiaoNum = value => Number.isFinite(value) ? value : null;
const lingqiaoDate = value => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed + 8 * 3600_000).toISOString().slice(0, 10) : null;
};
const lingqiaoFields = (row, texts = [], numbers = []) => Object.fromEntries([
  ...texts.map(key => [key, lingqiaoText(row?.[key])]), ...numbers.map(key => [key, lingqiaoNum(row?.[key])]),
]);

function lingqiaoHeaders(init) {
  const headers = new Headers(init);
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  return headers;
}

function lingqiaoJson(data, status = 200) {
  return Response.json(data, { status, headers: lingqiaoHeaders() });
}

function lingqiaoHttps(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash ? url : null;
  } catch { return null; }
}

function lingqiaoReference(value, allowedHosts) {
  const url = lingqiaoHttps(value);
  return url && allowedHosts.includes(url.hostname) ? url.href : '';
}

function lingqiaoBenchmarkUrl(value) {
  if (typeof value !== 'string' || value.length > 2000) return '';
  let url;
  try { url = new URL(value); } catch { return ''; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return '';
  if (['www.sakugabooru.com', 'sakugabooru.com'].includes(url.hostname)) {
    return !url.search && !url.pathname.includes('..') && /^\/(?:post\/show\/\d+|[\w./-]+)$/.test(url.pathname) ? url.href : '';
  }
  if (['www.youtube.com', 'youtube.com'].includes(url.hostname)) {
    if (url.pathname !== '/watch') return '';
    const keys = [...url.searchParams.keys()];
    const videoId = url.searchParams.get('v');
    return keys.length === 1 && keys[0] === 'v' && /^[A-Za-z0-9_-]{11}$/.test(videoId || '')
      ? 'https://www.youtube.com/watch?v=' + videoId : '';
  }
  if (url.hostname === 'commons.wikimedia.org') {
    return !url.search && !url.pathname.includes('..') &&
      /^\/wiki\/[A-Za-z0-9_.:%()-]+(?:\/[A-Za-z0-9_.:%()-]+)*$/.test(url.pathname) ? url.href : '';
  }
  return '';
}

function lingqiaoAudioSpec(spec) {
  if (!spec || typeof spec !== 'object') return null;
  const out = {};
  if (Number.isInteger(spec.sampleRateHz) && spec.sampleRateHz > 0) out.sampleRateHz = spec.sampleRateHz;
  if (Number.isInteger(spec.bitDepth) && spec.bitDepth > 0) out.bitDepth = spec.bitDepth;
  if (Number.isInteger(spec.channels) && spec.channels > 0) out.channels = spec.channels;
  if (spec.mode === 'physical_foley_bed_v1') {
    out.mode = 'physical_foley_bed_v1';
    out.label = '实录物理拟音底轨';
  } else if (spec.mode === 'MMAudio V2' || spec.mode === 'mmaudio_v2') {
    out.mode = spec.mode;
    out.label = 'MMAudio 拟音基底';
  }
  return Object.keys(out).length ? out : null;
}

function lingqiaoDossier(safe, grant, media) {
  const frame = row => ({ name: lingqiaoText(row.name), url: media(row.url) });
  const frames = list => array(list).map(frame).filter(row => row.url);
  const approvedDocuments = array(grant.documents).filter(value => lingqiaoHttps(value)?.hostname.endsWith('.feishu.cn'));
  const document = value => approvedDocuments.includes(value) ? value : '';
  const benchmark = safe.benchmark;
  const audio = safe.audio || {};
  const prompts = values => lingqiaoFields(values, ['image', 'video', 'negative', 'lock']);
  const take = row => ({ ...lingqiaoFields(row, ['id', 'model', 'plannedModel', 'resolution', 'action', 'camera', 'selectionReason', 'reason', 'difference'],
    ['fps', 'credits', 'costCny', 'selectedCandidateIndex']), prompts: prompts(row.prompts), url: media(row.url),
    probe: row.probe ? lingqiaoFields(row.probe, [], ['audioStreams', 'durationSec', 'width', 'height', 'fps']) : null,
    candidates: array(row.candidates).map(candidate => ({ reason: lingqiaoText(candidate.reason), url: media(candidate.url) })),
  });
  return {
    revision: lingqiaoText(safe.revision), feishuWhiteboxDocUrl: document(safe.feishuWhiteboxDocUrl),
    contactSheet12Url: media(safe.contactSheet12Url), pitfalls: array(safe.pitfalls).map(lingqiaoText).filter(Boolean),
    benchmark: benchmark && { ...lingqiaoFields(benchmark, ['source', 'hook', 'camera', 'drivers', 'differentiation']),
      url: lingqiaoBenchmarkUrl(benchmark.url), contactSheet: media(benchmark.contactSheet), previewUrl: media(benchmark.previewUrl),
      cuts: array(benchmark.cuts).filter(Number.isFinite), bpm: benchmark.bpm ? lingqiaoFields(benchmark.bpm, [], ['bpm', 'dropSec']) : null,
      beats: array(benchmark.beats).map(row => lingqiaoFields(row, ['note'], ['at'])),
    },
    visualBible: safe.visualBible && { palette: array(safe.visualBible.palette).map(lingqiaoText).filter(Boolean),
      characterSheets: array(safe.visualBible.characterSheets).map(media).filter(Boolean) },
    steps: array(safe.steps).map(row => ({ step: lingqiaoNum(row.step), text: lingqiaoText(row.text),
      artifacts: array(row.artifacts).map(artifact => ({ ...lingqiaoFields(artifact, ['kind', 'name']),
        url: artifact.kind === 'document' ? document(artifact.url) : media(artifact.url) })),
    })),
    shots: array(safe.shots).map(row => ({ ...lingqiaoFields(row, ['id', 'text'], ['timing']), keyframes: frames(row.keyframes), versions: array(row.versions).map(take) })),
    versions: array(safe.versions).map(row => ({ ...lingqiaoFields(row, ['id', 'notes']), url: media(row.url) })),
    audio: {
      stems: Object.fromEntries(Object.keys(WHITEBOX_STEM_LABELS).map(key => [key, audio.stems?.[key] === null ? null : media(audio.stems?.[key])])),
      ...(audio.stemSpecs ? (() => {
        const specs = Object.fromEntries(Object.keys(WHITEBOX_STEM_LABELS)
          .map(key => [key, audio.stems?.[key] === null ? null : lingqiaoAudioSpec(audio.stemSpecs[key])])
          .filter(([, spec]) => Boolean(spec)));
        return Object.keys(specs).length ? { stemSpecs: specs } : {};
      })() : {}),
      master: audio.master && {
        ...lingqiaoFields(audio.master, ['meter', 'interval'], ['durationSec', 'lufs', 'dbtp']),
        ...(Number.isInteger(audio.master.sampleRateHz) && audio.master.sampleRateHz > 0 ? { sampleRateHz: audio.master.sampleRateHz } : {}),
        ...(Number.isInteger(audio.master.bitDepth) && audio.master.bitDepth > 0 ? { bitDepth: audio.master.bitDepth } : {}),
        ...(Number.isInteger(audio.master.channels) && audio.master.channels > 0 ? { channels: audio.master.channels } : {}),
      },
      vo: audio.vo && { ...lingqiaoFields(audio.vo, ['mode', 'method', 'voice', 'pacing', 'text']), url: media(audio.vo.url) },
      bgm: audio.bgm && { ...lingqiaoFields(audio.bgm, ['title', 'license', 'excerpt'], ['bpm', 'db']), url: media(audio.bgm.url) },
      sfx: array(audio.sfx).map(row => {
        const spec = lingqiaoAudioSpec(row.spec);
        return { ...lingqiaoFields(row, ['title', 'file', 'source'], ['at', 'db']), layers: array(row.layers).map(lingqiaoText).filter(Boolean),
          url: media(row.url), ...(spec ? { spec } : {}) };
      }),
    },
  };
}

function lingqiaoUsage(snapshot, freshness, range) {
  const daily = array(snapshot.dailySeries);
  const points = range === 'all' ? daily : daily.slice(-Number(range));
  const sum = field => {
    const values = points.map(point => point[field]).filter(value => Number.isFinite(value) && value >= 0);
    return values.length ? values.reduce((total, value) => total + value, 0) : null;
  };
  const metric = (name, unit, key) => ({ name, unit, value: sum(key),
    daily: points.slice(-7).map(point => lingqiaoNum(point[key])) });
  const providers = array(snapshot.providers);
  const readings = array(snapshot.orcaReadings);
  const quota = key => {
    const row = readings.find(reading => reading.key === key);
    const used = lingqiaoNum(row?.latestValue);
    return { remainingPercent: used != null && used >= 0 && used <= 100 ? 100 - used : null, observedAt: lingqiaoIso(row?.observedAt) };
  };
  const flow = snapshot.localAssets?.flowBatchLedger || {};
  const observedBalances = snapshot.providerBalances || {};
  const resources = [
    { id: 'antigravity', name: 'Antigravity', group: 'thinking', models: [], metric: metric('Token', 'Tokens', 'agTokens'),
      quota: [{ period: 'Gemini 5 小时', ...quota('local|antigravity|default|gemini-5h') },
        { period: 'Gemini 本周', ...quota('local|antigravity|default|gemini-weekly') }] },
    { id: 'chatgpt', name: 'ChatGPT / Codex', group: 'thinking', models: [], metric: metric('Token', 'Tokens', 'codexTokens'),
      quota: [{ period: '本周', ...quota('local|codex|default|weekly') }] },
    { id: 'deepseek', name: 'DeepSeek API', group: 'thinking', models: ['文本与推理 API'] },
    { id: 'supergrok', name: 'SuperGrok', group: 'thinking', models: ['DeepSearch'] },
    { id: 'flow', name: 'Google Flow', group: 'video', models: ['Veo 3.1', 'Omni 1.2 Flash'], metric: metric('积分', '积分', 'flowCredits'),
      balance: lingqiaoNum(flow.flowCreditsBalanceAfter ?? flow.remaining), unit: '积分' },
    { id: 'aipi', name: 'AIPI / AI 派', group: 'video', models: ['按次生成'] },
    { id: 'minimax', name: 'MiniMax TTS', group: 'audio', models: ['speech-2.8-turbo'], metric: metric('音频调用', '元', 'audioCashCny') },
    { id: 'everyinfra', name: '万有引擎 EveryInfra', group: 'data', models: ['媒体与社媒聚合'], metric: metric('数据调用', '元', 'dataCashCny') },
    { id: 'tikhub', name: 'TikHub', group: 'data', models: ['社媒数据 API'] },
  ].map(resource => {
    const observed = providers.find(provider => provider.match === resource.id);
    const balance = observedBalances[resource.id];
    return { ...resource, models: array(observed?.models).filter(model => typeof model === 'string').slice(0, 12).map(lingqiaoText).filter(Boolean).concat(resource.models),
      sessions: lingqiaoNum(observed?.sessions), balance: resource.balance ?? lingqiaoNum(balance?.amount ?? balance?.balance),
      unit: resource.unit || (['CNY', 'USD'].includes(balance?.currency) ? balance.currency : null),
      balanceAt: lingqiaoIso(balance?.observedAt) };
  });
  const trend = points.map(point => ({ date: lingqiaoDate(point.date), ...lingqiaoFields(point, [],
    ['agTokens', 'codexTokens', 'flowCredits', 'audioCashCny', 'dataCashCny', 'apiCashCny']) })).filter(point => point.date);
  return { resources, trend, groups: [
    { id: 'thinking', name: '思维模型', metrics: [metric('Antigravity', 'Tokens', 'agTokens'), metric('ChatGPT / Codex', 'Tokens', 'codexTokens')] },
    { id: 'video', name: '多模态视频', metrics: [metric('Google Flow', '积分', 'flowCredits')] },
    { id: 'audio', name: '音频与声音', metrics: [metric('音频 API', '元', 'audioCashCny')] },
    { id: 'data', name: '数据与聚合服务', metrics: [metric('数据接口', '元', 'dataCashCny'), metric('全站 API 合计', '元', 'apiCashCny')] },
  ], kpis: [metric('总 Token 用量', 'Tokens', 'totalTokens'), metric('视频生成消耗', '积分', 'flowCredits'),
    metric('累计 API 消耗', '元', 'apiCashCny'), { name: '今日限额', unit: '元', value: null }],
  observedAt: lingqiaoIso(snapshot.generatedAt), checkedAt: lingqiaoIso(freshness.checkedAt),
  source: snapshot === __SSJ_CONSUMPTION_SNAPSHOT ? 'bundled' : 'kv', stale: freshness.stale === true, intervalHours: 4, range };
}

async function lingqiaoAccess(env, url) {
  const [configuration, state, scope, indexes] = await Promise.all([
    readWhiteboxIndex(env, LINGQIAO_PUBLIC_KEY), studioV2ReadState(env), readWhiteboxIndex(env, WHITEBOX_SCOPE_KEY), readWhiteboxIndexes(env),
  ]);
  const product = url.searchParams.get('product_code');
  const line = url.searchParams.get('businessLine');
  const items = [];
  for (const project of state.projects) {
    if (!lingqiaoId.test(project.id)) continue;
    const publishedArchive = whiteboxRecord(configuration.archives || {}, project.id);
    const old = publishedArchive && whiteboxRecord(scope.historicalProjects || {}, project.id);
    const row = old ? { ...project, title: publishedArchive.title, workDate: publishedArchive.workDate || project.workDate || project.createdAt,
      businessLine: old.businessLine, product_code: old.product_code } : project;
    if ((product && row.product_code !== product) || (line && row.businessLine !== line)) continue;
    if (old) {
      const proof = whiteboxRecord(indexes.media, row.id);
      const restore = configuration.restoreArchiveWall === true;
      const grant = restore ? publishedArchive : null;
      const recorded = whiteboxProjectMedia(row);
      const original = recorded.final || recorded.clips.find(Boolean) || recorded.preview;
      const image = row.coverUrl || row.cloudSync?.coverStreamUrl;
      const legacy = proof?.historicalPlayback;
      const playback = restore && legacy?.kind === 'existing-original' && legacy.url === original &&
        Number.isInteger(legacy.audioStreams) && legacy.audioStreams >= 0 && lingqiaoLegacySource(original, 'video');
      const archiveCover = restore && grant.coverSource === image && lingqiaoLegacySource(image, 'image');
      items.push({ row, archived: true, grant, archiveCover, playback, legacy: playback ? legacy : null,
        finalUrl: playback ? lingqiaoAssetUrl(row.id, 'original') : '', coverUrl: archiveCover ? lingqiaoAssetUrl(row.id, 'cover') : '',
        duration: playback && Number.isFinite(legacy.durationSec) ? legacy.durationSec : whiteboxArchiveDuration(row, proof),
        reasons: whiteboxArchiveReasons(row, proof).map(reason => playback && reason.code === 'NATIVE_AUDIO_ISOLATED'
          ? { code: 'HISTORICAL_ORIGINAL_AUDIO', label: '存量含 Google 原声，按历史原版保留' } : reason),
        interact: restore });
      continue;
    }
    const entry = whiteboxLine(indexes.registry, row.businessLine);
    if (!row.whitebox || !entry || entry.product_code !== row.product_code || whiteboxHistoricalProject(row) || publishedArchive) continue;
    const draft = row.status === WHITEBOX_DRAFT;
    const indexed = whiteboxRecord((draft ? configuration.drafts : configuration.reviews) || {}, row.id);
    const trusted = whiteboxRecord(indexes.media, row.id);
    const grant = indexed || (!draft && trusted?.publicReview?.approved === true ? {
      ...trusted.publicReview, projectId: trusted.projectId, dossierDigest: trusted.dossierDigest, revision: trusted.revision,
    } : null);
    if (typeof grant?.title !== 'string' || grant.businessLine !== row.businessLine ||
        grant.product_code !== row.product_code || grant.dossierDigest !== await whiteboxDigest(row.whitebox)) continue;
    const publicRow = { ...row, title: grant.title, workDate: grant.workDate || row.workDate || row.createdAt };
    if (draft) {
      items.push({ row: publicRow, grant });
      continue;
    }
    if (!['completed', 'review_ready'].includes(row.status) || grant.revision !== row.whitebox.revision) continue;
    const report = await whiteboxValidation(row, indexes);
    if (!report.ok || report.final?.sha256 !== grant.finalSha256) continue;
    const assets = lingqiaoAssets(grant, row, indexes);
    const finalUrl = lingqiaoAssetUrl(row.id, assets.find(([, location]) => location === report.final.url)?.[0]);
    if (!finalUrl) continue;
    const cover = assets.find(([alias, location]) => alias === grant.coverAsset && !report.probes.some(probe => probe?.url === location));
    const coverUrl = lingqiaoAssetUrl(row.id, cover?.[0]);
    items.push({ row: publicRow, grant, report, verified: true, duration: report.durationSec, finalUrl, coverUrl, cover });
  }
  return { items, indexes, restoreArchiveWall: configuration.restoreArchiveWall === true,
    lines: array(configuration.lines).filter(id => whiteboxLine(indexes.registry, id)).map(id => ({
    businessLine: id, ...lingqiaoFields(whiteboxLine(indexes.registry, id), ['label', 'product_code']),
  })) };
}

function lingqiaoAssets(grant, row, indexes) {
  return Object.entries(grant?.assets || {}).filter(([alias, location]) => lingqiaoId.test(alias) &&
    whiteboxStoredPath.test(location || '') && Object.values(indexes.assets.assets || {}).some(asset => asset?.url === location &&
      asset.projectId === row.id && asset.businessLine === row.businessLine && asset.product_code === row.product_code &&
      asset.ownerAsset !== true && !asset.veoChineseLipSync && !asset.animeStaticLipSync));
}

function lingqiaoLegacySource(location, type) {
  const drive = whiteboxDrivePath.exec(location || '');
  if (drive && (type === 'image' ? drive[1] === 'gdrive-thumb' : drive[1] === 'gdrive-stream')) return location;
  return lingqiaoReference(location, ['solostack-workbench.pages.dev']);
}

async function serveLingqiaoLegacyMedia(request, env, url, ctx, location, type) {
  const headers = new Headers();
  for (const name of ['range', 'if-range']) if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  const drive = whiteboxDrivePath.exec(location);
  const upstream = new Request(new URL(location, url.origin), { method: request.method, headers, redirect: 'manual' });
  const res = await (drive
    ? type === 'image' ? handleGdriveThumb(upstream, drive[2], ctx) : handleGdriveStream(upstream, drive[2], env, ctx)
    : fetch(upstream)).catch(() => null);
  if (!res) return lingqiaoJson({ error: 'LEGACY_SOURCE_UNAVAILABLE' }, 404);
  const mime = (res.headers.get('content-type') || '').split(';')[0].toLowerCase();
  if (res.status !== 416 && (!res.ok || (type === 'image'
    ? !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(mime)
    : !['video/mp4', 'video/webm', 'video/quicktime', 'application/octet-stream'].includes(mime)))) {
    return lingqiaoJson({ error: 'LEGACY_SOURCE_UNAVAILABLE' }, 404);
  }
  const safe = lingqiaoHeaders();
  for (const name of ['content-type', 'accept-ranges', 'content-length', 'content-range']) {
    if (res.headers.has(name)) safe.set(name, res.headers.get(name));
  }
  if (type === 'image' && res.ok) safe.set('Cache-Control', 'private, max-age=300');
  return new Response(request.method === 'HEAD' ? null : res.body, { status: res.status, headers: safe });
}

function lingqiaoAssetUrl(project, asset) {
  return asset ? LINGQIAO_PUBLIC_API + 'media?' + new URLSearchParams({ project, asset }) : '';
}

function lingqiaoCard({ row, archived, verified, duration, reasons, grant, coverUrl, finalUrl, legacy, interact }, registry) {
  return { id: row.id, title: lingqiaoText(row.title), workDate: lingqiaoDate(row.workDate),
    whiteboxPlayback: archived ? 'archive' : verified ? 'verified' : 'draft', businessLineLabel: whiteboxLine(registry, row.businessLine)?.label || null,
    interactions: interact === true || grant?.interactions === true, durationSec: lingqiaoNum(duration),
    ...(archived ? { archivePlayable: Boolean(finalUrl), ...(legacy ? { archiveAudioTracks: legacy.audioStreams } : {}) } : {}),
    ...(archived || verified ? { reviewStatus: Number(row.bossReview?.rating) >= 4 ? 'approved' : verified ? 'pending' : 'history' } : {}),
    ...(finalUrl ? { posterVideoUrl: finalUrl } : {}),
    ...(verified && row.id === 'xisha-ip-anime-action-01' ? { posterPriority: 1 } : {}),
    ...(coverUrl ? { coverUrl } : {}),
    whiteboxArchiveReasons: array(reasons).map(reason => lingqiaoFields(reason, ['code', 'label'])) };
}

async function handleLingqiaoPublicApi(request, env, url, route, ctx) {
  if (route === 'interactions') return handleLingqiaoInteraction(request, env, url);
  if (request.method !== 'GET' && !(route === 'media' && request.method === 'HEAD')) return lingqiaoJson({ error: 'METHOD_NOT_ALLOWED' }, 405);
  if (route === 'benchmarks') return lingqiaoBenchmarks(request, env, ctx);
  if (route === 'evolution') return lingqiaoEvolution(request, env, url);
  if (route === 'devices') return lingqiaoDeviceStatus(env);
  if (route === 'usage') {
    const range = ['3', '7', '90', 'all'].includes(url.searchParams.get('range')) ? url.searchParams.get('range') : '3';
    const snapshot = await readStudioUsageSnapshot(env, __SSJ_CONSUMPTION_SNAPSHOT);
    return lingqiaoJson(lingqiaoUsage(snapshot, await describeStudioUsageSnapshot(env, snapshot, __SSJ_CONSUMPTION_SNAPSHOT), range));
  }
  if (!['projects', 'detail', 'media'].includes(route)) return lingqiaoJson({ error: 'NOT_FOUND' }, 404);
  const { items, indexes, lines, restoreArchiveWall } = await lingqiaoAccess(env, url);
  if (route === 'projects') {
    const projects = items.map(item => lingqiaoCard(item, indexes.registry));
    const counts = { verified: 0, draft: 0, archive: 0 };
    for (const project of projects) counts[project.whiteboxPlayback]++;
    return lingqiaoJson({ projects, counts, lines, restoreArchiveWall });
  }
  const id = url.searchParams.get('project');
  const item = items.find(({ row }) => row.id === id);
  if (!item) return lingqiaoJson({ error: 'NOT_FOUND' }, 404);
  const { row, grant } = item;
  const card = lingqiaoCard(item, indexes.registry);
  if (item.archived && route === 'media') {
    const asset = url.searchParams.get('asset');
    if (asset === 'cover' && item.archiveCover) return await serveLingqiaoLegacyMedia(request, env, url, ctx, item.archiveCover, 'image');
    if (asset === 'original' && item.playback) return await serveLingqiaoLegacyMedia(request, env, url, ctx, item.playback, 'video');
    return lingqiaoJson({ error: 'NOT_FOUND' }, 404);
  }
  const report = item.archived ? null : item.report || await whiteboxValidation(row, indexes);
  const eligible = lingqiaoAssets(grant, row, indexes);
  const published = new Map();
  const publish = ([alias, location], imageOnly = false) => {
    const probe = item.verified && report.probes.find(probe => probe?.url === location);
    const mime = imageOnly ? ['image/jpeg', 'image/png'] : probe?.kind === 'independent-audio' ? ['audio/wav'] : probe ? ['video/mp4'] : null;
    published.set(alias, { key: whiteboxStoredPath.exec(location)[1], sha256: probe?.sha256, manifestSha256: probe?.manifestSha256, mime });
    return lingqiaoAssetUrl(row.id, alias);
  };
  const media = location => {
    if (!item.verified && report?.probes.some(probe => probe?.url === location && ['final-mix', 'silent-final'].includes(probe.kind))) return '';
    const asset = eligible.find(([, source]) => source === location);
    return asset ? publish(asset) : '';
  };
  const dossier = report ? lingqiaoDossier(whiteboxSafeDossier(row, report, indexes), grant, media) : null;
  if (item.cover) publish(item.cover, true);
  if (route === 'media') {
    const asset = published.get(url.searchParams.get('asset'));
    if (!asset || !env.WHITEBOX_PRIVATE_MEDIA) return lingqiaoJson({ error: 'NOT_FOUND' }, 404);
    const response = await whiteboxStoredMedia(request, env.WHITEBOX_PRIVATE_MEDIA, asset.key, asset);
    const headers = lingqiaoHeaders(response.headers);
    if (item.cover?.[0] === url.searchParams.get('asset') && response.ok) headers.set('Cache-Control', 'private, max-age=300');
    return new Response(response.body, { status: response.status, headers });
  }
  return lingqiaoJson({ ...card, ok: true, projectId: row.id, archived: item.archived === true, archiveReasons: card.whiteboxArchiveReasons,
    status: item.verified ? report.status : WHITEBOX_DRAFT, ...(item.finalUrl ? { finalUrl: item.finalUrl } : {}),
    durationSec: report ? lingqiaoNum(report.durationSec) : card.durationSec, maxDurationSec: WHITEBOX_MAX_DURATION,
    measuredLufs: lingqiaoNum(report?.measuredLufs), googleAudioStripped: report?.googleAudioStripped === true,
    qaGateStatus: report?.qaGateStatus || {}, signatures: array(report?.signatures).map(event => ({
      ...lingqiaoFields(event, ['status', 'comment'], ['step']), at: lingqiaoIso(event.at),
    })), missing: array(report?.missing).map(missing => lingqiaoFields(missing, ['code', 'label'])), dossier });
}
