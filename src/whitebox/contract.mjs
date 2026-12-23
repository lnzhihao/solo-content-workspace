import { whiteboxDossier } from './project.mjs';
export const WHITEBOX_SCOPE_KEY = 'studio_v2_whitebox_scope_v1';
export const WHITEBOX_ASSET_KEY = 'studio_v2_whitebox_assets_v1';
export const WHITEBOX_GOOGLE_LABEL = 'Google 原生音轨：已强制 -an 剥离';
export const WHITEBOX_LUFS_TARGET = '-14.5~-14.8';
export const WHITEBOX_STEM_LABELS = {
  voStemUrl: '人声干轨',
  roomToneStemUrl: '环境底噪',
  mmaudioBaseStemUrl: 'MMAudio 拟音基底',
  heroFoleyStemUrl: '多层 Foley',
  bgmStemUrl: '真实曲库 BGM',
  finalMixUrl: '终混母带',
};

export function whiteboxMergeRegistry(builtIn, extra = {}) {
  const valid = Object.entries(extra || {}).filter(([id, row]) =>
    /^[a-z][a-z0-9_]{1,49}$/.test(id) && !Object.hasOwn(builtIn, id) &&
    ['personal', 'hicreator', 'aipi'].includes(row?.product_code) && typeof row?.label === 'string' && row.label.trim());
  return { ...builtIn, ...Object.fromEntries(valid.map(([id, row]) => [id, {
    product_code: row.product_code, label: row.label, ownerAssets: false,
  }])) };
}

const legacyLineId = line => line === 'personal' ? '' : line;
function whiteboxBenchmarkSource(value) {
  if (typeof value !== 'string') return null;
  try { return new URL(value).hostname.replace(/^www\./, '') || null; }
  catch { return value.trim() || null; }
}
export function whiteboxLine(registry, line) {
  return typeof line === 'string' && Object.hasOwn(registry, line) ? registry[line] : null;
}

export function normalizeWhiteboxContract(value, registry) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { dossier: null, conflicts: [] };
  const one = value.step1_benchmarkAndScript || {};
  const two = value.step2_visualBibleAndKeyframes || {};
  const three = value.step3_motionGeneration || {};
  const four = value.step4_audioEngineering || {};
  const five = value.step5_finalDeliveryAndFeishu || {};
  const duration = value.durationHardGate || {};
  const conflicts = [];
  const conflict = (path, label) => conflicts.push({ path, code: 'CONFLICTING_CONTRACT', label });
  function combine(path, label, ...values) {
    const supplied = values.filter(v => v !== undefined);
    if (supplied.some(v => JSON.stringify(v) !== JSON.stringify(supplied[0]))) conflict(path, label);
    return supplied[0];
  }
  const feishu = combine('feishuWhiteboxDocUrl', '飞书云文档字段不一致', value.feishuWhiteboxDocUrl, value.feishuUrl, five.feishuWhiteboxDocUrl);
  const max = combine('maxDurationSec', '时长上限字段不一致', value.maxDurationSec, duration.maxAllowedSec) ?? 15;
  const claimedDurationSec = combine('durationSec', '申报时长字段不一致', value.claimedDurationSec ?? value.durationSec, duration.durationSec);
  combine('googleAudioStripped', 'Google 原声状态字段不一致', value.googleAudioStripped, value.googleNativeAudioStripped, four.googleNativeAudioStripped);
  if (max !== 15) conflict('maxDurationSec', '当前所有业务线锁定 15 秒，20 秒解锁保留待后续批准');
  if (value.lufsTarget !== undefined && value.lufsTarget !== WHITEBOX_LUFS_TARGET) conflict('lufsTarget', '响度目标须为 -14.5~-14.8');
  if (value.veoChineseLipSyncBlocked !== undefined && value.veoChineseLipSyncBlocked !== true) {
    conflict('veoChineseLipSyncBlocked', 'Veo 中文对嘴限制必须启用');
  }
  if (duration.passed === true && claimedDurationSec > max) conflict('durationHardGate.passed', '超限时长与声明通过冲突');
  const businessLine = legacyLineId(value.businessLine) || (['aipi', 'hicreator'].includes(value.product_code) ? value.product_code : '');
  const line = whiteboxLine(registry, businessLine);
  if (value.businessLine && !line) conflict('businessLine', '业务线未经登记');
  if (line && value.product_code !== undefined && line.product_code !== value.product_code) conflict('product_code', '产品代码和业务线登记冲突');
  if (!line?.aipiBenchmark && (value.aipiBenchmarkMaterialId != null || value.aipiScenarioBucket != null)) {
    conflict('aipiBenchmarkMaterialId', 'AIPI 专用字段仅供 AI 派使用');
  }
  for (const key of ['aipiBenchmarkMaterialId', 'aipiScenarioBucket']) {
    if (value[key] != null && typeof value[key] !== 'string') conflict(key, '字段须为字符串或空值');
  }
  const claimStatus = status => status === 'pass' ? 'passed' : status;
  for (const [key, oldStatus] of Object.entries(five.qaGate?.stepStatuses || {})) {
    const status = value.qaGateStatus?.[key];
    if (status !== undefined && claimStatus(status) !== claimStatus(oldStatus)) conflict('qaGateStatus.' + key, '验收状态字段不一致');
  }
  for (const [key, modern, old] of [
    ['benchmark.url', value.benchmark?.url, one.benchmarkUrlOrRef],
    ['benchmark.contactSheet', value.benchmark?.contactSheet, one.contactSheet1fpsUrl],
    ['audio.stems.voStemUrl', value.audio?.stems?.voStemUrl, four.stems?.voStemUrl],
  ]) combine(key, '白盒兼容字段值不一致', modern, old);
  const keyframes = Array.isArray(two.keyframes) ? two.keyframes : [];
  const legacyShots = Array.isArray(three.shots) ? three.shots.map(shot => {
    const frame = keyframes.find(f => f.shotId === shot.shotId);
    return { id: shot.shotId, text: shot.scriptText, product_code: shot.product_code, businessLine: shot.businessLine,
      timing: frame?.durationSec, keyframes: frame ? [{ name: '首帧', url: frame.startFrameUrl }, { name: '尾帧', url: frame.endFrameUrl }] : [],
      versions: [{ id: shot.takeId || 'take-1', url: shot.rawSilentVideoUrl, model: shot.modelUsed, resolution: shot.resolution, fps: shot.fps,
        credits: shot.costCredits, costCny: shot.costRmb, action: shot.singleActionDesc,
        camera: shot.singleCameraMove, focalLengthMm: shot.focalLengthMm,
        selectedCandidateIndex: shot.selectedCandidateIndex, selectionReason: shot.selectionAndRejectReason,
        plannedModel: shot.plannedModel, assetId: shot.assetId, candidates: (Array.isArray(shot.candidatesUrls) ? shot.candidatesUrls : []).map((url, i) => ({
          url, reason: shot.candidateRejectionReasons?.[i], assetId: shot.candidateAssetIds?.[i],
        })), prompts: { image: shot.imagePromptFullText, video: shot.promptFullText, negative: shot.negativePromptText, lock: shot.styleRoleLockPromptFullText } }],
    };
  }) : undefined;
  const bpm = one.breakdown?.bpmAndDropSec;
  const sound = four.bgmMeta || {};
  const legacyAudio = Object.keys(four).length ? {
    stems: four.stems ?? (four.voMode === 'none' ? { voStemUrl: null } : undefined),
    vo: four.stems?.voStemUrl === null || four.voMode === 'none' ? { mode: 'none' } : four.voMeta ? { ...four.voMeta, mode: 'voice', url: four.stems?.voStemUrl } : undefined,
    bgm: { title: sound.trackName, license: sound.sourceOrLicense, bpm: sound.bpm, dropSec: sound.dropSec,
      excerpt: sound.excerpt, db: sound.mixDb, duckDb: sound.sidechainDuckDb, url: four.stems?.bgmStemUrl },
    sfx: Array.isArray(four.sfxCueList) ? four.sfxCueList.map(cue => ({
      title: cue.title || cue.category, at: cue.timeSec, file: cue.fileName, source: cue.sourceType, db: cue.gainDb,
      layers: cue.layers, preRollMs: cue.preRollMs, url: cue.assetUrl, assetId: cue.assetId,
    })) : undefined,
  } : undefined;
  const dossier = whiteboxDossier({
    ...value, product_code: line?.product_code ?? value.product_code, businessLine, maxDurationSec: 15, claimedDurationSec,
    lufsTarget: WHITEBOX_LUFS_TARGET, feishuWhiteboxDocUrl: feishu, feishuUrl: feishu,
    benchmark: value.benchmark ? { ...value.benchmark, source: value.benchmark.source || whiteboxBenchmarkSource(value.benchmark.url) } : (Object.keys(one).length ? {
      url: one.benchmarkUrlOrRef, contactSheet: one.contactSheet1fpsUrl, source: one.source || whiteboxBenchmarkSource(one.benchmarkUrlOrRef), hook: one.hook,
      drivers: one.drivers, differentiation: one.differentiation, camera: one.breakdown?.cameraAndEmotionCurve,
      cuts: one.breakdown?.cutTimestampsSec, cutDurations: one.breakdown?.shotDurationsUnequal, bpm, beats: one.beats,
    } : undefined),
    visualBible: value.visualBible || (Object.keys(two).length ? { characterSheets: two.characterSheetUrls, palette: two.paletteHex } : undefined),
    steps: value.steps || [{ step: 1, artifacts: [{ kind: 'document', name: '分镜脚本原文', url: one.scriptMarkdownUrl }] },
      { step: 5, artifacts: [{ kind: 'image', name: '十二格实帧抽检', url: five.contactSheet12Url }] }],
    shots: value.shots || legacyShots, audio: value.audio || legacyAudio,
    contactSheet12Url: value.contactSheet12Url ?? five.contactSheet12Url, pitfalls: value.pitfalls ?? five.newPitfallsAddedToChecklist,
    finalVideoUrl: combine('finalVideoUrl', '终片地址字段不一致', value.finalVideoUrl, five.finalVideoUrl),
  });
  return { dossier, conflicts };
}

export function whiteboxBindingIssues(project, registry, records = {}) {
  const data = project.whitebox || {};
  const line = whiteboxLine(registry, project.businessLine);
  const missing = [];
  const push = (path, code, label) => missing.push({ path, code, label });
  if (!line || project.product_code !== line.product_code || data.businessLine !== project.businessLine ||
      data.product_code !== project.product_code) push('businessLine', 'LINE_REQUIRED', '项目、任务与白盒档案须属于同一登记业务线');
  const lookup = (key, id) => id && typeof id === 'string' && Object.hasOwn(records[key] || {}, id) ? records[key][id] : null;
  function assertOwner(path, key, id, url, options = {}) {
    const row = lookup(key, id);
    if (row?.ownerAsset === true && (!line?.ownerAssets || project.businessLine !== 'personal_ip')) {
      push(path, 'OWNER_ASSET_BLOCKED', '老板专属形象及原声仅限个人 IP');
      return;
    }
    if (row && (row.businessLine !== project.businessLine || row.product_code !== project.product_code ||
        (options.project && row.projectId !== project.id))) {
      push(path, 'CROSS_LINE_REFERENCE', '资源与项目归属不一致');
      return;
    }
    if (!row || (url && row.url !== url)) {
      push(path, 'ASSET_OWNERSHIP_REQUIRED', '资源须有同线可信归属登记');
      return;
    }
    if (options.generation && (row.visualOnly !== true || row.veoChineseLipSync === true || row.animeStaticLipSync === true)) {
      push(path, 'GENERATION_POLICY_BLOCKED', '静态动漫口播或 Veo 中文对嘴素材禁止绑定');
    }
  }
  assertOwner('taskId', 'tasks', data.taskId, null, { project: true });
  assertOwner('feishuWhiteboxDocUrl', 'documents', data.feishuWhiteboxDocUrl, data.feishuWhiteboxDocUrl, { project: true });
  for (const shot of Array.isArray(data.shots) ? data.shots : []) {
    const path = 'shots.' + shot?.id;
    if (shot?.businessLine !== project.businessLine || shot?.product_code !== project.product_code) {
      push(path, 'CROSS_LINE_REFERENCE', '镜头记录须登记相同产品代码与业务线');
    }
    for (const frame of Array.isArray(shot?.keyframes) ? shot.keyframes : []) {
      if (frame?.url) assertOwner(path + '.keyframes', 'assets', frame.assetId, frame.url);
    }
    for (const ver of Array.isArray(shot?.versions) ? shot.versions : []) {
      assertOwner(path + '.versions', 'assets', ver?.assetId, ver?.url, { generation: true });
      for (const candidate of Array.isArray(ver?.candidates) ? ver.candidates : []) {
        assertOwner(path + '.candidates', 'assets', candidate?.assetId, candidate?.url, { generation: true });
      }
    }
  }
  for (const [key, url] of Object.entries(data.audio?.stems || {})) {
    if (url) assertOwner('audio.stems.' + key, 'assets', data.audio?.stemAssetIds?.[key], url);
  }
  for (const [key, row] of [['vo', data.audio?.vo], ['bgm', data.audio?.bgm],
    ...(Array.isArray(data.audio?.sfx) ? data.audio.sfx.map((cue, i) => ['sfx.' + i, cue]) : [])]) {
    if (row?.url) assertOwner('audio.' + key, 'assets', row.assetId, row.url);
  }
  if (line?.aipiBenchmark && data.aipiBenchmarkMaterialId) {
    const material = lookup('benchmarks', data.aipiBenchmarkMaterialId);
    if (material?.registrySource !== 'https://xhs-board.jennie.im/aipi') {
      push('aipiBenchmarkMaterialId', 'BENCHMARK_REGISTRY_REQUIRED', '须对应 AI 派 A.1 爆款素材登记');
    }
    assertOwner('aipiBenchmarkMaterialId', 'benchmarks', data.aipiBenchmarkMaterialId, data.benchmark?.url);
  }
  return missing;
}
