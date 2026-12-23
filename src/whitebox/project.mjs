import { WHITEBOX_STEM_LABELS } from './contract.mjs';
export const WHITEBOX_DRAFT = 'draft_incomplete';
export const WHITEBOX_STEPS = ['定位与分镜脚本', '视觉资产与关键帧', '逐镜动态生成', '独立音轨工程', '成片与质检'];
export const WHITEBOX_ARCHIVE = '历史黑盒归档（含原生AI音·已停播隔离）';
export const WHITEBOX_MISSING = '历史遗留未记录';
export const WHITEBOX_EVIDENCE_KEY = 'studio_v2_whitebox_media_v1';
export const WHITEBOX_ACCEPTANCE_KEY = 'studio_v2_whitebox_qa_v1';
export const WHITEBOX_MAX_DURATION = 15;
export const WHITEBOX_LOUDNESS_METER = 'EBU R128 Integrated';
export const WHITEBOX_LOUDNESS_INTERVAL = 'full-programme';
export const WHITEBOX_LUFS_MIN = -14.8;
export const WHITEBOX_LUFS_MAX = -14.5;
const sha = /^[a-f0-9]{64}$/;
const isText = v => typeof v === 'string' && v.trim().length > 0;
const finite = v => typeof v === 'number' && Number.isFinite(v);
const array = v => Array.isArray(v) ? v : [];
const originRisk = /\bveo\b|google[ _-]*flow|xisha-ip-flow|保留原生|原生\s*AI|native[ _-]*audio/i;
const knownLegacyIds = new Set(['xisha-ip-flow-01-real', 'xisha-ip-flow-02-anime', 'hc-flow-01-real-linyu', 'hc-flow-02-anime-mikan']);

export function whiteboxHistoricalProject(project) {
  return project?.whiteboxHistorical === true || (!project?.whitebox && project?.status !== WHITEBOX_DRAFT) ||
    knownLegacyIds.has(project?.id);
}

export function whiteboxArchiveDuration(project, evidence) {
  const duration = evidence?.historicalDuration;
  return whiteboxHistoricalProject(project) && finite(duration?.seconds) && duration.seconds > 0 &&
    ['ffprobe', 'independent-qa'].includes(duration.method) ? duration.seconds : null;
}

export function whiteboxArchiveReasons(project, evidence) {
  if (!whiteboxHistoricalProject(project)) return [];
  const reasons = [{ code: 'WHITEBOX_REQUIRED', label: '缺白盒五步证据' }];
  if (knownLegacyIds.has(project.id) || evidence?.historicalNativeAudio === true) {
    reasons.push({ code: 'NATIVE_AUDIO_ISOLATED', label: '含 Google 原声，已停播' });
  }
  const duration = whiteboxArchiveDuration(project, evidence);
  if (duration > WHITEBOX_MAX_DURATION) {
    reasons.push({ code: 'HISTORICAL_DURATION_LIMIT', label: '实测 ' + duration.toFixed(2) + ' 秒，超过 15.0 秒' });
  }
  return reasons;
}

export function whiteboxLink(value) {
  if (typeof value !== 'string' || value.length > 2000) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function whiteboxMediaUrl(value) {
  if (typeof value !== 'string') return '';
  if (/^\/(?:api\/media\/(?:gdrive-stream|gdrive-thumb)\/[\w-]+|__whitebox_media\/[\w.-]+)$/.test(value)) return value;
  return whiteboxLink(value);
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  return value;
}

export async function whiteboxDigest(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(canonical(value ?? null)));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), v => v.toString(16).padStart(2, '0')).join('');
}

export function whiteboxDossier(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const keys = ['revision', 'benchmark', 'steps', 'shots', 'versions', 'audio', 'feishuUrl', 'feishuWhiteboxDocUrl',
    'product_code', 'businessLine', 'taskId', 'category', 'maxDurationSec', 'claimedDurationSec', 'lufsTarget',
    'aipiBenchmarkMaterialId', 'aipiScenarioBucket', 'visualBible', 'contactSheet12Url', 'pitfalls', 'finalVideoUrl'];
  const data = Object.fromEntries(keys.filter(key => value[key] !== undefined).map(key => [key, value[key]]));
  const encoded = JSON.stringify(data);
  if (new TextEncoder().encode(encoded).length > 240_000) return null;
  return JSON.parse(encoded);
}

const driveUrl = id => id ? '/api/media/gdrive-stream/' + encodeURIComponent(id) : '';
export function whiteboxProjectMedia(p) {
  const cloud = p?.cloudSync || {};
  return {
    final: p?.finalVideoUrl || cloud.finalStreamUrl || driveUrl(p?.finalDriveId || cloud.finalDriveId),
    preview: p?.previewStreamUrl || p?.previewVideoUrl || cloud.previewStreamUrl || driveUrl(p?.previewDriveId || cloud.previewDriveId),
    clips: array(p?.mergedClips).map(c => c?.streamUrl || driveUrl(c?.driveId)),
    original: p?.originalVideoUrl || cloud.originalStreamUrl || driveUrl(p?.originalDriveId || cloud.originalDriveId),
  };
}

export function whiteboxIsHistoricalRisk(project, evidence) {
  return evidence?.historicalNativeAudio === true || knownLegacyIds.has(project.id) ||
    (!project.whitebox && originRisk.test([
      project.id, project.title, project.productionTool, project.sourceKey, project.qa?.reportSummary,
      project.directorPlan?.strategyReason, ...array(project.logs).map(x => typeof x === 'string' ? x : x?.message || x?.detail),
    ].filter(Boolean).join(' ')));
}

export function whiteboxMediaProof(entry, url, kinds) {
  if (!url || !whiteboxMediaUrl(url) || !entry || entry.url !== url || !kinds.includes(entry.kind) ||
      entry.method !== 'ffprobe' || !sha.test(entry.sha256 || '') || !Number.isFinite(Date.parse(entry.probedAt)) ||
      !finite(entry.durationSec) || entry.durationSec <= 0 ||
      !Number.isInteger(entry.videoStreams) || entry.videoStreams !== 1 ||
      !Number.isInteger(entry.audioStreams) || entry.audioStreams < 0) return null;
  if (entry.kind === 'silent-shot') {
    return entry.audioStreams === 0 && entry.transform === 'ffmpeg -an' && sha.test(entry.rawSha256 || '') ? entry : null;
  }
  if (entry.kind === 'silent-final') return entry.audioStreams === 0 ? entry : null;
  return entry.audioStreams === 1 && entry.audioOrigin === 'independent-mix' ? entry : null;
}

export function whiteboxIndependentAudio(probes, url) {
  const row = url && whiteboxMediaUrl(url) && probes.find(item => item?.url === url);
  return Boolean(row && row.kind === 'independent-audio' && row.method === 'ffprobe' &&
    sha.test(row.sha256 || '') && Number.isFinite(Date.parse(row.probedAt)) &&
    row.audioOrigin === 'independent-mix' && row.audioStreams === 1 && row.videoStreams === 0);
}

export function whiteboxLoudness(probe) {
  const measured = probe?.loudness;
  if (measured?.meter !== WHITEBOX_LOUDNESS_METER || measured.interval !== WHITEBOX_LOUDNESS_INTERVAL ||
      !finite(probe.durationSec) || probe.durationSec <= 0 || !finite(measured.durationSec) ||
      Math.abs(measured.durationSec - probe.durationSec) > 0.02 ||
      !finite(measured.integratedLufs) || measured.integratedLufs <= -70 || !finite(measured.truePeakDbtp)) return null;
  return measured;
}

export function whiteboxAcceptance(project, acceptance, digest) {
  if (acceptance?.projectId !== project.id || acceptance?.dossierDigest !== digest ||
      acceptance?.revision !== project.whitebox?.revision) return [];
  return array(acceptance.events).filter(event => event?.actor === 'bot:测试验收' &&
    /^[\w-]{4,160}$/.test(event.recordId || '') && whiteboxLink(event.recordUrl) &&
    Number.isInteger(event.step) && event.step >= 1 && event.step <= 5 &&
    ['approved', 'rejected', 'rechecked'].includes(event.status) &&
    isText(event.comment) && Number.isFinite(Date.parse(event.at)))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at) ||
      Number(a.status === 'rejected') - Number(b.status === 'rejected'));
}

export function validateWhiteboxProject(project = {}, { evidence, acceptance, digest } = {}) {
  const data = project.whitebox || {};
  const missing = [];
  const require = (ok, path, label, code = 'MISSING') => {
    if (!ok) missing.push({ path, label, code });
  };
  const fields = (obj, prefix, labels) => {
    for (const [key, label] of Object.entries(labels)) require(isText(obj?.[key]), prefix + '.' + key, label);
  };
  const number = (value, path, label, floor = 0) => require(finite(value) && value >= floor, path, label);
  const trust = digest && evidence?.projectId === project.id && evidence.dossierDigest === digest && evidence.revision === data.revision
    ? evidence : null;
  const probes = array(trust?.media);
  const probe = (url, kinds) => whiteboxMediaProof(probes.find(row => row?.url === url), url, kinds);
  const media = whiteboxProjectMedia(project);
  const finalKinds = ['final-mix', 'silent-final'];
  const final = probe(media.final, finalKinds);
  const preview = media.preview ? probe(media.preview, finalKinds) : null;
  const clips = media.clips.map(url => probe(url, finalKinds));
  const shotHashes = new Set();
  const mixHashes = new Set();
  const versionIds = new Set();
  const revisions = array(data.versions);
  const signatures = whiteboxAcceptance(project, acceptance, digest);
  const lastStatus = new Map(signatures.map(row => [row.step, row.status]));
  const productionDuration = clips.length > 1 && clips.every(Boolean)
    ? clips.reduce((sum, clip) => sum + clip.durationSec, 0) : final?.durationSec;

  require(isText(data.revision), 'revision', '白盒修订版本');
  const bench = data.benchmark;
  require(whiteboxLink(bench?.url), 'benchmark.url', '对标作品直链');
  const cuts = array(bench?.cuts);
  require(cuts.length >= 2 && cuts.every((n, i) => finite(n) && n >= 0 && (i === 0 || n > cuts[i - 1])),
    'benchmark.cuts', '递增的切镜秒点');
  number(bench?.bpm?.bpm, 'benchmark.bpm.bpm', '原片 BPM', 1);
  number(bench?.bpm?.dropSec, 'benchmark.bpm.dropSec', '原片 Drop 秒点');
  require(whiteboxMediaUrl(data.contactSheet12Url), 'contactSheet12Url', '成片十二格抽检接触表');
  require(Array.isArray(data.pitfalls), 'pitfalls', '易错点沉淀记录');
  require(whiteboxMediaUrl(bench?.contactSheet), 'benchmark.contactSheet', '高清对标接触表');
  fields(bench, 'benchmark', { source: '对标出处', hook: '前三秒钩子', camera: '运镜', drivers: '传播原因', differentiation: '差异化' });
  require(array(bench?.beats).length && bench.beats.every(beat => finite(beat?.at) && beat.at >= 0 && isText(beat?.note)),
    'benchmark.beats', '带时间码的节奏卡点');
  require(whiteboxLink(data.feishuUrl) && /\.(?:feishu\.cn|larksuite\.com)$/.test(new URL(data.feishuUrl).hostname),
    'feishuUrl', '本片飞书五步白盒文档');
  WHITEBOX_STEPS.forEach((label, i) => {
    const step = array(data.steps).find(row => row?.step === i + 1);
    require(isText(step?.text) || array(step?.artifacts).some(a => isText(a?.name) && whiteboxMediaUrl(a?.url)),
      'steps.' + (i + 1), label + '的中间产物');
    require(['approved', 'rechecked'].includes(lastStatus.get(i + 1)), 'signatures.' + (i + 1),
      label + '的测试验收签字', 'ACCEPTANCE_REQUIRED');
  });
  require(array(data.shots).length, 'shots', '逐镜制片记录');
  array(data.shots).forEach((shot, s) => {
    const key = 'shots.' + s;
    fields(shot, key, { id: '镜号', text: '分镜原文' });
    require(array(shot?.keyframes).filter(frame => whiteboxMediaUrl(frame?.url)).length >= 2, key + '.keyframes', '逐镜关键帧');
    require(array(shot?.versions).length, key + '.versions', '镜头版本');
    array(shot?.versions).forEach((v, i) => {
      const path = key + '.versions.' + i;
      fields(v, path, { id: '镜头版本号', model: '实际模型', resolution: '实际分辨率' });
      fields(v?.prompts, path + '.prompts', { image: '生图提示词', video: '生视频提示词', negative: '负面提示词', lock: '风格角色锁定提示词' });
      if (i > 0) fields(v, path, { difference: '重抽差异', reason: '重抽原因' });
      number(v?.fps, path + '.fps', '实际帧率', 1);
      number(v?.credits, path + '.credits', '实际积分');
      number(v?.costCny, path + '.costCny', '人民币折算成本');
      fields(v, path, { action: '单一动作', camera: '单一运镜', selectionReason: '选用和淘汰原因' });
      const candidates = array(v?.candidates);
      if (originRisk.test(v?.model || '')) {
        require(candidates.length >= 4 && Number.isInteger(v.selectedCandidateIndex) && v.selectedCandidateIndex >= 0 &&
          v.selectedCandidateIndex < candidates.length, path + '.candidates', '逐镜四选一实录');
      }
      candidates.forEach((candidate, j) => {
        require(probe(candidate?.url, ['silent-shot']), path + '.candidates.' + j, '候选片零原声实测证明', 'ZERO_AUDIO_PROOF_REQUIRED');
      });
      const verified = probe(v?.url, ['silent-shot']);
      require(verified, path + '.url', '实际剥离并探测为零音频流的独立镜头', 'ZERO_AUDIO_PROOF_REQUIRED');
      if (verified) shotHashes.add(verified.sha256);
    });
  });
  const checkFinal = (row, path) => {
    require(row, path, '成片的可信媒体与音轨探测', 'MEDIA_PROOF_REQUIRED');
    if (!row) return;
    require(row.durationSec <= WHITEBOX_MAX_DURATION, path, '实测成片须在 15.0 秒内', 'DURATION_LIMIT');
    if (row.kind === 'final-mix') {
      mixHashes.add(row.sha256);
      checkLoudness(row, path + '.loudness');
    }
    const sources = array(row.shotSha256);
    const hasLineage = sources.length && sources.every(hash => shotHashes.has(hash));
    require(hasLineage, path, '成片所用源镜的零音轨谱系', 'MIX_LINEAGE_REQUIRED');
  };
  const checkLoudness = (row, path) => {
    const measured = whiteboxLoudness(row);
    require(measured && measured.integratedLufs >= WHITEBOX_LUFS_MIN && measured.integratedLufs <= WHITEBOX_LUFS_MAX,
      path, '全段 EBU R128 Integrated 实测须为 −14.8 至 −14.5 LUFS，并附实测 True Peak', 'MASTER_PROOF_REQUIRED');
  };
  checkFinal(final, 'media.final');
  if (media.preview) checkFinal(preview, 'media.preview');
  clips.forEach((row, i) => checkFinal(row, 'media.clips.' + i));
  if (finite(productionDuration)) {
    require(productionDuration <= WHITEBOX_MAX_DURATION, 'media.durationSec', '实测成片须在 15.0 秒内', 'DURATION_LIMIT');
    const claimed = data.claimedDurationSec ?? project.qa?.durationSec;
    require(!(claimed > 0) || Math.abs(claimed - productionDuration) <= 0.02,
      'media.durationSec', '申报时长须与媒体探测一致', 'DURATION_MISMATCH');
  }
  require(revisions.length >= 2, 'versions', 'v1 到 v2 成片及修订记录');
  revisions.forEach((row, i) => {
    const path = 'versions.' + i;
    require(isText(row?.id) && !versionIds.has(row.id), path + '.id', '唯一成片版本号');
    versionIds.add(row?.id);
    if (i > 0) fields(row, path, { notes: '版本修订说明' });
    checkFinal(probe(row?.url, finalKinds), path + '.url');
  });
  require(revisions.some(row => row?.id === data.revision && row.url === media.final),
    'versions.current', '当前成片与修订版本绑定', 'REVISION_MISMATCH');

  const audio = data.audio;
  for (const key of Object.keys(WHITEBOX_STEM_LABELS)) {
    if (key === 'voStemUrl' && audio?.vo?.mode === 'none') {
      require(audio?.stems?.voStemUrl === null, 'audio.stems.voStemUrl', '无口播时人声轨明确为空');
    } else {
      require(whiteboxIndependentAudio(probes, audio?.stems?.[key]), 'audio.stems.' + key,
        WHITEBOX_STEM_LABELS[key] + '的独立真实音轨证据', 'AUDIO_PROOF_REQUIRED');
    }
  }
  require(audio?.vo?.mode === 'none' || audio?.vo?.mode === 'voice', 'audio.vo.mode', '口播模式');
  if (audio?.vo?.mode === 'voice') {
    fields(audio.vo, 'audio.vo', { method: '模型或录制方式', voice: '音色', text: '口播全文', pacing: '语速及气口' });
    require(whiteboxIndependentAudio(probes, audio.vo.url), 'audio.vo.url', '干声试听');
  }
  fields(audio?.bgm, 'audio.bgm', { title: '真实 BGM 曲名', license: '授权出处', excerpt: 'BGM 截取段' });
  number(audio?.bgm?.bpm, 'audio.bgm.bpm', 'BGM BPM', 1);
  number(audio?.bgm?.db, 'audio.bgm.db', 'BGM 混音电平', -Infinity);
  require(whiteboxIndependentAudio(probes, audio?.bgm?.url), 'audio.bgm.url', 'BGM 试听');
  require(array(audio?.sfx).length, 'audio.sfx', 'SFX 真实采样记录');
  array(audio?.sfx).forEach((cue, i) => {
    const path = 'audio.sfx.' + i;
    fields(cue, path, { title: '音效名称', file: '采样文件名', source: '真实采样来源' });
    number(cue?.at, path + '.at', 'SFX 时间码');
    number(cue?.db, path + '.db', 'SFX 电平', -Infinity);
    require(whiteboxIndependentAudio(probes, cue?.url), path + '.url', 'SFX 试听');
  });
  require(final?.kind === 'final-mix', 'audio.master', '独立混音母带须有可核验的成片音轨', 'MASTER_PROOF_REQUIRED');
  const mixUrl = audio?.stems?.finalMixUrl;
  if (whiteboxIndependentAudio(probes, mixUrl)) checkLoudness(probes.find(row => row?.url === mixUrl), 'audio.stems.finalMixUrl.loudness');

  require(!/bgm_bencky1\.wav/i.test([audio?.bgm?.title, audio?.bgm?.url, audio?.bgm?.file].join(' ')),
    'audio.bgm', '禁用曲目不得绑定', 'BANNED_BGM_TRACK');
  const historical = whiteboxHistoricalProject(project) || whiteboxIsHistoricalRisk(project, evidence);
  require(!historical, 'media.isolation', '历史原生 AI 音轨已隔离', 'HISTORICAL_AUDIO_ISOLATED');
  return { ok: missing.length === 0, status: missing.length ? WHITEBOX_DRAFT : 'review_ready', missing,
    signatures, final, preview, clips, probes, mixHashes: [...mixHashes],
    historical, durationSec: productionDuration ?? null,
    googleAudioStripped: shotHashes.size > 0 && !missing.some(item => item.code === 'ZERO_AUDIO_PROOF_REQUIRED'),
    loudness: final?.kind === 'final-mix' ? whiteboxLoudness(final) : null,
    measuredLufs: final?.kind === 'final-mix' ? whiteboxLoudness(final)?.integratedLufs ?? null : null,
    qaGateStatus: Object.fromEntries(WHITEBOX_STEPS.map((_, i) => ['step' + (i + 1),
      lastStatus.get(i + 1) === 'rejected' ? 'rejected' : lastStatus.has(i + 1) ? 'passed' : 'pending'])) };
}
