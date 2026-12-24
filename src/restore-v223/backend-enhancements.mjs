// === STUDIO V223 BACKEND ENHANCEMENTS (NO-LOGIN + WHITEBOX MEDIA + BENCHMARK PRIORITY) ===
const V223_WB_MEDIA_PREFIX = '/__whitebox_media/';
const V223_WB_PUBLIC_MEDIA_PREFIX = '/api/media/whitebox/';
const V223_WB_KEY_RE = /^[\w.-]{1,140}$/;
const V223_WB_STEM_LABELS = {
  voStemUrl: '独立人声轨 (VO)',
  roomToneStemUrl: '环境底噪轨 (Room Tone)',
  mmaudioBaseStemUrl: '拟音基底轨 (MMAudio)',
  heroFoleyStemUrl: '多层英雄音效轨 (Foley)',
  bgmStemUrl: '背景音乐轨 (BGM)',
  finalMixUrl: '终混母带 (Final Mix)',
};

function v223SanitizeText(value) {
  if (typeof value !== 'string') return '';
  return value.split('\n').map(line =>
    /(?:\/Users\/|\/home\/|file:\/\/|localhost|127\.0\.0\.1|bearer\s+|(?:api.?key|token|secret|password|cookie|口令|凭证)\s*[:=：]|[?&](?:token|signature|access_token|key)=)/i.test(line)
      ? '［内部字段已隐藏］' : line
  ).join('\n').slice(0, 12000);
}

function v223RewriteWhiteboxUrl(val) {
  if (typeof val !== 'string') return val;
  const s = val.trim();
  if (!s.startsWith(V223_WB_MEDIA_PREFIX)) return s;
  const key = s.slice(V223_WB_MEDIA_PREFIX.length);
  if (!V223_WB_KEY_RE.test(key)) return '';
  return V223_WB_PUBLIC_MEDIA_PREFIX + encodeURIComponent(key);
}

async function v223ReadKvJson(env, key) {
  try {
    const data = await env.STATE_KV?.get(key, 'json');
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

async function v223ReadWhiteboxMeta(env) {
  const [media, pub, qa] = await Promise.all([
    v223ReadKvJson(env, 'studio_v2_whitebox_media_v1'),
    v223ReadKvJson(env, 'studio_v2_lingqiao_public_v5'),
    v223ReadKvJson(env, 'studio_v2_whitebox_qa_v1'),
  ]);
  return { media, pub, qa };
}

function v223ResolveCoverFromGrants(id, mediaMap, pubMap) {
  const fromReview = pubMap?.reviews?.[id];
  const fromDraft = pubMap?.drafts?.[id];
  const fromMedia = mediaMap?.[id]?.publicReview;
  for (const grant of [fromReview, fromMedia, fromDraft]) {
    if (!grant || typeof grant !== 'object') continue;
    const coverAlias = grant.coverAsset || 'cover';
    const raw = grant.assets?.[coverAlias] || grant.assets?.cover;
    if (typeof raw === 'string' && raw.startsWith(V223_WB_MEDIA_PREFIX)) {
      return v223RewriteWhiteboxUrl(raw);
    }
  }
  return '';
}

function v223EnrichProjectForStudio(project, meta) {
  if (!project || typeof project !== 'object') return project;
  const mediaRec = meta?.media?.[project.id];
  const hasWhitebox = Boolean(project.whitebox || mediaRec?.publicReview?.approved === true || meta?.pub?.reviews?.[project.id]);
  const cs = project.cloudSync && typeof project.cloudSync === 'object' ? { ...project.cloudSync } : undefined;
  const next = { ...project };
  if (cs) {
    if (cs.finalStreamUrl) cs.finalStreamUrl = v223RewriteWhiteboxUrl(cs.finalStreamUrl);
    if (cs.previewStreamUrl) cs.previewStreamUrl = v223RewriteWhiteboxUrl(cs.previewStreamUrl);
    if (cs.coverStreamUrl) cs.coverStreamUrl = v223RewriteWhiteboxUrl(cs.coverStreamUrl);
    if (cs.originalStreamUrl) cs.originalStreamUrl = v223RewriteWhiteboxUrl(cs.originalStreamUrl);
    next.cloudSync = cs;
  }
  for (const field of ['finalVideoUrl', 'finalStreamUrl', 'previewVideoUrl', 'previewStreamUrl', 'coverUrl', 'originalVideoUrl', 'originalStreamUrl']) {
    if (typeof next[field] === 'string' && next[field].startsWith(V223_WB_MEDIA_PREFIX)) {
      next[field] = v223RewriteWhiteboxUrl(next[field]);
    }
  }
  if (!next.coverUrl && !next.coverDriveId && !next.cloudSync?.coverStreamUrl && !next.cloudSync?.coverDriveId) {
    const inferredCover = v223ResolveCoverFromGrants(project.id, meta?.media, meta?.pub);
    if (inferredCover) {
      next.coverUrl = inferredCover;
    }
  }
  if (!next.finalVideoUrl && !next.finalDriveId && !next.cloudSync?.finalStreamUrl && mediaRec?.publicReview?.assets) {
    const rawFinal = mediaRec.publicReview.assets.final || mediaRec.publicReview.assets.master;
    if (rawFinal) next.finalVideoUrl = v223RewriteWhiteboxUrl(rawFinal);
  }
  if (hasWhitebox) {
    next.hasWhitebox = true;
    if (!next.createdAt && /^\d{4}-\d{2}-\d{2}$/.test(String(next.workDate || ''))) {
      next.createdAt = `${next.workDate}T14:00:00+08:00`;
    }
    if (!next.updatedAt && next.createdAt) {
      next.updatedAt = next.createdAt;
    }
    const finalProbe = Array.isArray(mediaRec?.media)
      ? (mediaRec.media.find(row => row?.kind === 'final-mix') || mediaRec.media.find(row => row?.kind === 'silent-final'))
      : null;
    if ((!next.qa || !Number(next.qa.durationSec)) && Number(finalProbe?.durationSec) > 0) {
      next.qa = { ...(next.qa || {}), durationSec: Number(finalProbe.durationSec) };
    }
  }
  return next;
}

async function v223ServeStoredWhiteboxMedia(request, env, key) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD', 'X-Robots-Tag': 'noindex, nofollow' } });
  }
  if (!V223_WB_KEY_RE.test(key || '') || !env.WHITEBOX_PRIVATE_MEDIA) {
    return response({ ok: false, error: 'MEDIA_NOT_FOUND' }, 404);
  }
  const { value, metadata } = await env.WHITEBOX_PRIVATE_MEDIA.getWithMetadata(key, { type: 'arrayBuffer' });
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'audio/wav', 'audio/mpeg'];
  if (!value?.byteLength || !allowedMimes.includes(metadata?.mime)) {
    return response({ ok: false, error: 'MEDIA_NOT_FOUND' }, 404);
  }
  const digestHex = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    b => b.toString(16).padStart(2, '0')).join('');
  let manifest = null;
  if (metadata.segmented === true) {
    try { manifest = JSON.parse(new TextDecoder().decode(value)); } catch { return response({ ok: false, error: 'INVALID_MANIFEST' }, 500); }
    if (!Array.isArray(manifest?.parts) || !manifest.parts.length || manifest.parts.length > 64) {
      return response({ ok: false, error: 'INVALID_MANIFEST' }, 500);
    }
  }
  const size = manifest ? manifest.parts.reduce((sum, part) => sum + Number(part.size || 0), 0) : value.byteLength;
  const isImage = String(metadata.mime).startsWith('image/');
  const headers = new Headers({
    'content-type': metadata.mime,
    'accept-ranges': 'bytes',
    'cache-control': isImage ? 'public, max-age=3600' : 'private, max-age=300',
    'x-content-type-options': 'nosniff',
    'x-robots-tag': 'noindex, nofollow',
  });
  const requested = request.headers.get('range');
  let start = 0;
  let end = size - 1;
  if (requested) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(requested);
    start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2] || 0));
    end = match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
    if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) {
      headers.set('content-range', 'bytes */' + size);
      return new Response(null, { status: 416, headers });
    }
    headers.set('content-range', `bytes ${start}-${end}/${size}`);
  }
  headers.set('content-length', String(end - start + 1));
  const init = { status: requested ? 206 : 200, headers };
  if (request.method === 'HEAD') return new Response(null, init);
  if (!manifest) return new Response(requested ? value.slice(start, end + 1) : value, init);
  const segments = [];
  let offset = 0;
  manifest.parts.forEach((part, index) => {
    const pSize = Number(part.size || 0);
    if (offset <= end && offset + pSize > start) segments.push({ part, offset, index, pSize });
    offset += pSize;
  });
  const readPart = async ({ part, offset: partOffset, index, pSize }) => {
    const { value: bytes } = await env.WHITEBOX_PRIVATE_MEDIA.getWithMetadata(key + '.part-' + index, { type: 'arrayBuffer' });
    if (!bytes || bytes.byteLength !== pSize) throw new Error('PART_READ_FAILED');
    if (part.sha256 && await digestHex(bytes) !== part.sha256) throw new Error('PART_HASH_MISMATCH');
    const sliceStart = Math.max(0, start - partOffset);
    const sliceEnd = Math.min(pSize, end + 1 - partOffset);
    return new Uint8Array(bytes, sliceStart, sliceEnd - sliceStart);
  };
  let initial;
  try { initial = await readPart(segments.shift()); } catch { return response({ ok: false, error: 'MEDIA_STREAM_ERROR' }, 502); }
  return new Response(new ReadableStream({
    async pull(controller) {
      if (!initial && !segments.length) { controller.close(); return; }
      try {
        controller.enqueue(initial || await readPart(segments.shift()));
        initial = null;
      } catch (err) {
        controller.error(err);
      }
    },
  }), init);
}

function v223SanitizeDossierForPublic(dossier, grant) {
  if (!dossier || typeof dossier !== 'object') return null;
  const mapUrl = u => {
    if (typeof u !== 'string' || !u.trim()) return '';
    if (u.startsWith(V223_WB_MEDIA_PREFIX)) return v223RewriteWhiteboxUrl(u);
    if (u.startsWith('/api/media/')) return u;
    return '';
  };
  const docUrl = u => {
    if (typeof u !== 'string') return '';
    try {
      const parsed = new URL(u);
      return parsed.protocol === 'https:' && (parsed.hostname.endsWith('.feishu.cn') || parsed.hostname.endsWith('.larksuite.com')) ? parsed.href : '';
    } catch { return ''; }
  };
  const audio = dossier.audio || {};
  const stems = {};
  for (const key of Object.keys(V223_WB_STEM_LABELS)) {
    const raw = audio.stems?.[key] || (key === 'finalMixUrl' ? grant?.assets?.finalMixUrl : '');
    if (raw) stems[key] = mapUrl(raw);
  }
  const steps = Array.isArray(dossier.steps) ? dossier.steps.map(s => ({
    step: Number(s?.step || 0),
    text: v223SanitizeText(s?.text || ''),
    artifacts: Array.isArray(s?.artifacts) ? s.artifacts.map(a => ({
      kind: v223SanitizeText(a?.kind || ''),
      name: v223SanitizeText(a?.name || ''),
      url: a?.kind === 'document' ? docUrl(a?.url) : mapUrl(a?.url),
    })).filter(a => a.url || a.name) : [],
  })) : [];
  const shots = Array.isArray(dossier.shots) ? dossier.shots.map(sh => ({
    id: v223SanitizeText(sh?.id || ''),
    text: v223SanitizeText(sh?.text || ''),
    timing: Number(sh?.timing || 0) || null,
    keyframes: Array.isArray(sh?.keyframes) ? sh.keyframes.map(f => ({
      name: v223SanitizeText(f?.name || ''),
      url: mapUrl(f?.url),
    })).filter(f => f.url) : [],
    versions: Array.isArray(sh?.versions) ? sh.versions.map(v => ({
      id: v223SanitizeText(v?.id || ''),
      model: v223SanitizeText(v?.model || v?.plannedModel || ''),
      action: v223SanitizeText(v?.action || ''),
      camera: v223SanitizeText(v?.camera || ''),
      url: mapUrl(v?.url),
      prompts: v?.prompts ? {
        image: v223SanitizeText(v.prompts.image || ''),
        video: v223SanitizeText(v.prompts.video || ''),
      } : null,
    })) : [],
  })) : [];
  return {
    revision: v223SanitizeText(dossier.revision || ''),
    feishuWhiteboxDocUrl: docUrl(dossier.feishuWhiteboxDocUrl || grant?.documents?.[0] || ''),
    contactSheet12Url: mapUrl(dossier.contactSheet12Url || grant?.assets?.['qa-sheet'] || ''),
    benchmark: dossier.benchmark ? {
      source: v223SanitizeText(dossier.benchmark.source || ''),
      hook: v223SanitizeText(dossier.benchmark.hook || ''),
      camera: v223SanitizeText(dossier.benchmark.camera || ''),
      drivers: v223SanitizeText(dossier.benchmark.drivers || ''),
      differentiation: v223SanitizeText(dossier.benchmark.differentiation || ''),
      contactSheet: mapUrl(dossier.benchmark.contactSheet || grant?.assets?.['benchmark-sheet'] || ''),
    } : null,
    pitfalls: Array.isArray(dossier.pitfalls) ? dossier.pitfalls.map(v223SanitizeText).filter(Boolean) : [],
    steps,
    shots,
    audio: {
      stems,
      vo: audio.vo ? { mode: v223SanitizeText(audio.vo.mode || ''), voice: v223SanitizeText(audio.vo.voice || ''), text: v223SanitizeText(audio.vo.text || ''), url: mapUrl(audio.vo.url) } : null,
      bgm: audio.bgm ? { title: v223SanitizeText(audio.bgm.title || ''), license: v223SanitizeText(audio.bgm.license || ''), bpm: Number(audio.bgm.bpm || 0) || null, url: mapUrl(audio.bgm.url) } : null,
      sfx: Array.isArray(audio.sfx) ? audio.sfx.map(x => ({
        title: v223SanitizeText(x?.title || x?.file || ''),
        at: Number.isFinite(Number(x?.at)) ? Number(x.at) : null,
        url: mapUrl(x?.url),
      })) : [],
    },
  };
}

async function v223HandleWhiteboxRoute(request, env, url, route) {
  if (route === '/whitebox-media') {
    const asset = url.searchParams.get('asset') || '';
    if (asset.startsWith(V223_WB_MEDIA_PREFIX)) {
      return v223ServeStoredWhiteboxMedia(request, env, asset.slice(V223_WB_MEDIA_PREFIX.length));
    }
    return response({ ok: false, error: 'INVALID_ASSET' }, 400);
  }
  if (route === '/whitebox-lines') {
    return response({
      ok: true,
      preflightVersion: 1,
      lines: [
        { businessLine: 'personal_ip', product_code: 'personal', label: '老板个人 IP' },
        { businessLine: 'hicreator', product_code: 'hicreator', label: 'hiCreator 商业线' },
        { businessLine: 'aipi', product_code: 'aipi', label: 'AIPI 素材线' },
      ],
    });
  }
  if (route === '/whitebox' && request.method === 'GET') {
    const [state, meta] = await Promise.all([studioV2ReadState(env), v223ReadWhiteboxMeta(env)]);
    const id = studioV2TrimStr(url.searchParams.get('project') || '', 120);
    if (!id) {
      const list = state.projects
        .filter(p => p.whitebox || meta.media?.[p.id]?.publicReview?.approved === true || meta.pub?.reviews?.[p.id])
        .map(p => {
          const enriched = v223EnrichProjectForStudio(p, meta);
          const mRec = meta.media?.[p.id];
          const finalProbe = Array.isArray(mRec?.media)
            ? (mRec.media.find(r => r?.kind === 'final-mix') || mRec.media.find(r => r?.kind === 'silent-final'))
            : null;
          return {
            id: enriched.id,
            title: enriched.title,
            workDate: enriched.workDate || '',
            businessLine: enriched.businessLine || '',
            product_code: enriched.product_code || '',
            revision: p.whitebox?.revision || mRec?.revision || '',
            coverUrl: enriched.coverUrl || '',
            finalVideoUrl: enriched.finalVideoUrl || '',
            durationSec: Number(finalProbe?.durationSec || enriched.qa?.durationSec || 0) || null,
            measuredLufs: Number.isFinite(Number(finalProbe?.loudness?.integratedLufs)) ? Number(finalProbe.loudness.integratedLufs) : null,
          };
        });
      return response({ ok: true, items: list });
    }
    const project = state.projects.find(p => p.id === id);
    if (!project) return response({ ok: false, error: 'NOT_FOUND', message: '未找到对应白盒项目' }, 404);
    const enriched = v223EnrichProjectForStudio(project, meta);
    const mRec = meta.media?.[id] || {};
    const grant = meta.pub?.reviews?.[id] || mRec.publicReview || meta.pub?.drafts?.[id] || null;
    const qaRec = meta.qa?.[id] || {};
    const finalProbe = Array.isArray(mRec.media)
      ? (mRec.media.find(r => r?.kind === 'final-mix') || mRec.media.find(r => r?.kind === 'silent-final'))
      : null;
    const signatures = Array.isArray(qaRec.events) ? qaRec.events.map(ev => ({
      step: Number(ev?.step || 0),
      status: v223SanitizeText(ev?.status || ''),
      comment: v223SanitizeText(ev?.comment || ''),
      at: ev?.at || '',
    })) : [];
    const dossier = v223SanitizeDossierForPublic(project.whitebox, grant);
    return response({
      ok: true,
      projectId: project.id,
      title: enriched.title,
      workDate: enriched.workDate || '',
      businessLine: project.businessLine || null,
      product_code: project.product_code || null,
      status: project.status || 'completed',
      coverUrl: enriched.coverUrl || '',
      finalVideoUrl: enriched.finalVideoUrl || '',
      durationSec: Number(finalProbe?.durationSec || enriched.qa?.durationSec || 0) || null,
      maxDurationSec: 15,
      measuredLufs: Number.isFinite(Number(finalProbe?.loudness?.integratedLufs)) ? Number(finalProbe.loudness.integratedLufs) : null,
      googleAudioStripped: true,
      signatures,
      stemLabels: V223_WB_STEM_LABELS,
      dossier,
    });
  }
  return null;
}

function v223IsReliableBenchmarkCover(rawUrl) {
  const s = String(rawUrl || '').trim().toLowerCase();
  if (!s) return false;
  if (s.includes('douyinpic.com') || s.includes('douyincdn.com') || s.includes('byteimg.com')) return false;
  return (
    s.includes('xhscdn.com') ||
    s.includes('sns-webpic') ||
    s.includes('hdslb.com') ||
    s.includes('bilivideo.com') ||
    s.includes('ytimg.com') ||
    s.startsWith('/ip/') ||
    s.startsWith('/api/media/')
  );
}
