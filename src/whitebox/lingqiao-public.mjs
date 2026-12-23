const LINGQIAO_PUBLIC_KEY = 'studio_v2_lingqiao_public_v5';
const LINGQIAO_PUBLIC_API = '/api/lingqiao/v5/';
const lingqiaoId = /^[\w-]{1,120}$/;
const lingqiaoIso = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
const lingqiaoText = value => typeof value === 'string' ? value.split('\n').map(line =>
  /(?:\/Users\/|\/home\/|file:\/\/|localhost|127\.0\.0\.1|bearer\s+|(?:api.?key|token|secret|password|cookie|口令|凭证)\s*[:=：]|[?&](?:token|signature|access_token|key)=)/i.test(line)
    ? '［内部字段已隐藏］' : line).join('\n').slice(0, 12000) : null;
const lingqiaoNum = value => Number.isFinite(value) ? value : null;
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
      url: lingqiaoReference(benchmark.url, ['www.sakugabooru.com', 'sakugabooru.com']), contactSheet: media(benchmark.contactSheet), previewUrl: media(benchmark.previewUrl),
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
      master: audio.master && lingqiaoFields(audio.master, ['meter', 'interval'], ['durationSec', 'lufs', 'dbtp']),
      vo: audio.vo && { ...lingqiaoFields(audio.vo, ['mode', 'method', 'voice', 'pacing', 'text']), url: media(audio.vo.url) },
      bgm: audio.bgm && { ...lingqiaoFields(audio.bgm, ['title', 'license', 'excerpt'], ['bpm', 'db']), url: media(audio.bgm.url) },
      sfx: array(audio.sfx).map(row => ({ ...lingqiaoFields(row, ['title', 'file', 'source'], ['at', 'db']), layers: array(row.layers).map(lingqiaoText).filter(Boolean), url: media(row.url) })),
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
  return { groups: [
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
    const row = old ? { ...project, title: publishedArchive.title, workDate: publishedArchive.workDate,
      businessLine: old.businessLine, product_code: old.product_code } : project;
    if ((product && row.product_code !== product) || (line && row.businessLine !== line)) continue;
    if (old) {
      const proof = whiteboxRecord(indexes.media, row.id);
      items.push({ row, archived: true, duration: whiteboxArchiveDuration(row, proof), reasons: whiteboxArchiveReasons(row, proof) });
      continue;
    }
    const entry = whiteboxLine(indexes.registry, row.businessLine);
    if (!row.whitebox || !entry || entry.product_code !== row.product_code || whiteboxHistoricalProject(row) || publishedArchive) continue;
    const draft = row.status === WHITEBOX_DRAFT;
    const grant = whiteboxRecord((draft ? configuration.drafts : configuration.reviews) || {}, row.id);
    if (typeof grant?.title !== 'string' || grant.businessLine !== row.businessLine ||
        grant.product_code !== row.product_code || grant.dossierDigest !== await whiteboxDigest(row.whitebox)) continue;
    const publicRow = { ...row, title: grant.title, workDate: grant.workDate };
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
  return { items, indexes, lines: array(configuration.lines).filter(id => whiteboxLine(indexes.registry, id)).map(id => ({
    businessLine: id, ...lingqiaoFields(whiteboxLine(indexes.registry, id), ['label', 'product_code']),
  })) };
}

function lingqiaoAssets(grant, row, indexes) {
  return Object.entries(grant?.assets || {}).filter(([alias, location]) => lingqiaoId.test(alias) &&
    whiteboxStoredPath.test(location || '') && Object.values(indexes.assets.assets || {}).some(asset => asset?.url === location &&
      asset.projectId === row.id && asset.businessLine === row.businessLine && asset.product_code === row.product_code &&
      asset.ownerAsset !== true && !asset.veoChineseLipSync && !asset.animeStaticLipSync));
}

function lingqiaoAssetUrl(project, asset) {
  return asset ? LINGQIAO_PUBLIC_API + 'media?' + new URLSearchParams({ project, asset }) : '';
}

function lingqiaoCard({ row, archived, verified, duration, reasons, grant, coverUrl }, registry) {
  return { id: row.id, title: lingqiaoText(row.title), workDate: /^\d{4}-\d{2}-\d{2}$/.test(row.workDate) ? row.workDate : null,
    whiteboxPlayback: archived ? 'archive' : verified ? 'verified' : 'draft', businessLineLabel: whiteboxLine(registry, row.businessLine)?.label || null,
    interactions: grant?.interactions === true, durationSec: lingqiaoNum(duration),
    ...(coverUrl ? { coverUrl } : {}),
    whiteboxArchiveReasons: array(reasons).map(reason => lingqiaoFields(reason, ['code', 'label'])) };
}

async function handleLingqiaoPublicApi(request, env, url, route) {
  if (route === 'interactions') return handleLingqiaoInteraction(request, env, url);
  if (request.method !== 'GET' && !(route === 'media' && request.method === 'HEAD')) return lingqiaoJson({ error: 'METHOD_NOT_ALLOWED' }, 405);
  if (route === 'usage') {
    const range = ['3', '7', '90', 'all'].includes(url.searchParams.get('range')) ? url.searchParams.get('range') : '3';
    const snapshot = await readStudioUsageSnapshot(env, __SSJ_CONSUMPTION_SNAPSHOT);
    return lingqiaoJson(lingqiaoUsage(snapshot, await describeStudioUsageSnapshot(env, snapshot, __SSJ_CONSUMPTION_SNAPSHOT), range));
  }
  if (!['projects', 'detail', 'media'].includes(route)) return lingqiaoJson({ error: 'NOT_FOUND' }, 404);
  const { items, indexes, lines } = await lingqiaoAccess(env, url);
  if (route === 'projects') {
    const projects = items.map(item => lingqiaoCard(item, indexes.registry));
    const counts = { verified: 0, draft: 0, archive: 0 };
    for (const project of projects) counts[project.whiteboxPlayback]++;
    return lingqiaoJson({ projects, counts, lines });
  }
  const id = url.searchParams.get('project');
  const item = items.find(({ row }) => row.id === id);
  if (!item || (item.archived && route === 'media')) return lingqiaoJson({ error: 'NOT_FOUND' }, 404);
  const { row, grant } = item;
  const card = lingqiaoCard(item, indexes.registry);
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
    return new Response(response.body, { status: response.status, headers: lingqiaoHeaders(response.headers) });
  }
  return lingqiaoJson({ ...card, ok: true, projectId: row.id, archived: item.archived === true, archiveReasons: card.whiteboxArchiveReasons,
    status: item.verified ? report.status : WHITEBOX_DRAFT, ...(item.verified ? { finalUrl: item.finalUrl } : {}),
    durationSec: report ? lingqiaoNum(report.durationSec) : card.durationSec, maxDurationSec: WHITEBOX_MAX_DURATION,
    measuredLufs: lingqiaoNum(report?.measuredLufs), googleAudioStripped: report?.googleAudioStripped === true,
    qaGateStatus: report?.qaGateStatus || {}, signatures: array(report?.signatures).map(event => ({
      ...lingqiaoFields(event, ['status', 'comment'], ['step']), at: lingqiaoIso(event.at),
    })), missing: array(report?.missing).map(missing => lingqiaoFields(missing, ['code', 'label'])), dossier });
}
