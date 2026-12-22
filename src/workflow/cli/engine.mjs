export const nonempty = value => typeof value === 'string' && Boolean(value.trim());
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = Number.isFinite;
const measuredBpm = value => finite(value) && value >= 40 && value <= 240;
const over = (value, limit) => value - limit > Number.EPSILON * 16;
const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
const unique = values => [...new Set(values)];
const readPath = (record, path) => path.split('.').reduce((value, key) => value?.[key], record);
const matches = (input, conditions) => Object.entries(conditions ?? {}).every(([key, value]) =>
  Array.isArray(value) ? value.includes(readPath(input, key)) : readPath(input, key) === value
);

function checkSchema(value, schema, root, path, code) {
  if (schema.$ref?.startsWith('#/')) return checkSchema(value, readPath(root, schema.$ref.slice(2).replaceAll('/', '.')), root, path, code);
  const types = [].concat(schema.type ?? []);
  const actualType = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  const validType = types.includes(actualType) || (types.includes('integer') && Number.isInteger(value));
  if ((types.length && !validType) || ('const' in schema && value !== schema.const) ||
      (schema.enum && !schema.enum.includes(value))) fail(code, path);
  if (typeof value === 'number' && (!finite(value) || value < schema.minimum || value > schema.maximum ||
      value <= schema.exclusiveMinimum)) fail(code, path);
  if (typeof value === 'string' && (value.trim().length < schema.minLength || value.length > schema.maxLength ||
      (schema.pattern && !new RegExp(schema.pattern).test(value)) ||
      (schema.format === 'date-time' && !Number.isFinite(Date.parse(value))))) fail(code, path);
  if (Array.isArray(value)) {
    if (value.length < schema.minItems || value.length > schema.maxItems) fail(code, path);
    if (schema.items) value.forEach((item, index) => checkSchema(item, schema.items, root, path + '.' + index, code));
  }
  if (object(value)) {
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) fail(code, path + '.' + key);
    for (const [key, item] of Object.entries(value)) {
      const child = schema.properties?.[key] ?? schema.additionalProperties;
      if (object(child)) checkSchema(item, child, root, path + '.' + key, code);
    }
  }
}

export function validateWorkflowBlueprint(blueprint, schema) {
  checkSchema(blueprint, schema, schema, 'workflowBlueprint', 'ERR_INVALID_WORKFLOW_BLUEPRINT');
}

export function validateDiagnosis(input, ruleset) {
  const diagnosis = { subTrack: 'general', ...input };
  const { sourceMode, audioProfile, reconstructEvidence, voiceMode } = diagnosis;
  if (!nonempty(sourceMode) || ruleset.engineSpec.forbiddenPlaceholderSourceModes.includes(sourceMode.toUpperCase().trim())) {
    fail('ERR_FORBIDDEN_PLACEHOLDER_SOURCE_MODE', '请使用真实原片或附证据的结构重构');
  }
  if (!object(audioProfile)) fail('ERR_MISSING_AUDIO_PROFILE', '缺少原片音轨体检');
  checkSchema(audioProfile, ruleset.audioProfileSchema, ruleset, 'audioProfile', 'ERR_INVALID_AUDIO_PROFILE');
  if (audioProfile.hasVoiceover === (audioProfile.voiceType === 'none') ||
      audioProfile.hasVoiceover !== ['多声优对白', '单人真声或数字人'].includes(voiceMode) ||
      (voiceMode === '多声优对白' && audioProfile.voiceType !== 'dialogue')) {
    fail('ERR_AUDIO_PROFILE_VOICE_CONFLICT', '原片人声与诊断冲突');
  }
  if (audioProfile.bgmGenre === 'none' && audioProfile.bgmBpm !== null) fail('ERR_INVALID_AUDIO_PROFILE', '无配乐时 BPM 必须为空');
  if (audioProfile.bgmGenre !== 'none' && audioProfile.bgmBpm === null && sourceMode === 'FULL_VIDEO_FRAMES') {
    fail('ERR_MISSING_SOURCE_BGM_BPM', '原片配乐 BPM 待实测');
  }
  if (sourceMode === 'COVER_META_RECONSTRUCT') {
    if (!object(reconstructEvidence) || !nonempty(reconstructEvidence.fetchFailureStage) ||
        !nonempty(reconstructEvidence.disclosureNote) || !Array.isArray(reconstructEvidence.availableAssets) ||
        !reconstructEvidence.availableAssets.length || !reconstructEvidence.availableAssets.every(nonempty)) {
      fail('ERR_MISSING_RECONSTRUCT_EVIDENCE', '结构重构须提供取源失败位置、已获素材与披露说明');
    }
  }
  checkSchema(diagnosis, ruleset.diagnosisSchema, ruleset, 'diagnosis', 'ERR_INVALID_DIAGNOSIS');
  if (!audioProfile.hasVoiceover && audioProfile.bgmVoiceoverDuckingDb != null) {
    fail('ERR_BGM_DUCKING_OUT_OF_RANGE', '无口播原片不得使用人声闪避');
  }
  if (audioProfile.audioStreamCount === 0 && sourceMode === 'FULL_VIDEO_FRAMES' &&
      (!nonempty(audioProfile.manualAudioEvidence) || audioProfile.bgmGenre !== 'none')) {
    fail('ERR_MISSING_SOURCE_AUDIO', '本地原片无音轨，需补采或核实无音轨来源');
  }
  return diagnosis;
}

export function evaluateSkillRoute(input, ruleset, { preview = false } = {}) {
  const diagnosis = preview ? { subTrack: 'general', ...input } : validateDiagnosis(input, ruleset);
  const rule = [...ruleset.rules].sort((a, b) => a.priority - b.priority).find(row => matches(diagnosis, row.when))
    ?? ruleset.fallbackRule;
  const output = rule.output;
  const route = {
    routeSchemaVersion: ruleset.schemaVersion,
    ...output,
    matchedRuleId: rule.id,
    matchedRulePriority: rule.priority,
    appliedModifierIds: [],
    diagnosis,
    scriptGateAssertion: { ...ruleset.defaultGateAssertion, ...output.scriptGateAssertion },
  };
  for (const modifier of [...ruleset.postModifiers].sort((a, b) => a.order - b.order)) {
    if (!matches(diagnosis, modifier.whenAll) ||
        (modifier.whenAny && !modifier.whenAny.some(condition => matches(diagnosis, condition)))) continue;
    const { addCompanionSkills, addExclusions, addMandatoryChecklist, setGateAssertions } = modifier.effects;
    route.appliedModifierIds.push(modifier.id);
    route.companionSkills = unique([...route.companionSkills, ...(addCompanionSkills ?? [])]);
    route.exclusions = unique([...route.exclusions, ...(addExclusions ?? [])]);
    route.mandatoryChecklist = unique([...route.mandatoryChecklist, ...(addMandatoryChecklist ?? [])]);
    Object.assign(route.scriptGateAssertion, setGateAssertions);
  }
  if (diagnosis.sourceMode === 'COVER_META_RECONSTRUCT') {
    route.companionSkills = route.companionSkills.filter(skill => skill !== 'reverse-any-video');
    if ([route.primarySkill, ...route.backingSkills].includes('reverse-any-video')) {
      fail('ERR_FORBIDDEN_RECONSTRUCT_SKILL', '降级重构禁止调用逐帧反推');
    }
  }
  if (diagnosis.subTrack === 'cat_cooking' && route.moldCode !== 'M-V4') {
    fail('ERR_CAT_COOKING_ROUTE_CONFLICT', '猫咪美食须用 U1 漫剧短剧和 M-V4，检查预算通道');
  }
  if (!preview) assertRouteGate(route, diagnosis.preflightConfig);
  return route;
}

export function routePreview(diagnosis, ruleset, options) {
  const result = evaluateSkillRoute(diagnosis, ruleset, options);
  return {
    primarySkill: result.primarySkill,
    secondarySkills: result.companionSkills.slice(0, 3),
    excluded: result.exclusions,
    requiredChecks: result.mandatoryChecklist,
    matchedRuleId: result.matchedRuleId,
    moldCode: result.moldCode,
    rationale: result.rationale,
  };
}

export function validateRouteSchema(route, ruleset) {
  checkSchema(route, ruleset.routeOutputSchema, ruleset, 'skillRoute', 'ERR_MISSING_OR_INVALID_ROUTE_FILE');
}

export function assertRouteGate(route, payload = {}, { measured = false } = {}) {
  if (route?.routeSchemaVersion !== '1.1.0' || !route.scriptGateAssertion || !route.diagnosis?.audioProfile) {
    fail('ERR_MISSING_OR_INVALID_ROUTE_FILE', '缺少有效路由或原片音轨体检');
  }
  if (!object(payload)) fail('ERR_INVALID_STAGE_EVIDENCE', '制作证据须为对象');
  const audio = route.diagnosis.audioProfile;
  const gate = route.scriptGateAssertion;
  const missing = field => fail('ERR_MISSING_STAGE_EVIDENCE', field + ' 待采集');
  const voice = payload.voiceoverEnabled;
  const rawSlow = payload.raw8sSlowPlay;
  const plannedAvg = payload.plannedAvgShotDurationSec;
  const plannedGenre = payload.plannedBgmGenre;
  const plannedBpm = payload.plannedBgmBpm;
  const plannedDucking = payload.plannedBgmDuckingDb;
  if (!audio.hasVoiceover && (voice === true || payload.detectedVoiceover === true ||
      nonempty(payload.voiceoverText) || [].concat(payload.voiceoverLines ?? []).some(nonempty) ||
      payload.voiceoverDurationSec > 0 || payload.narrationSubtitleCount > 0)) {
    fail('ERR_FORBIDDEN_VOICEOVER_WHEN_SOURCE_SILENT', '原片无旁白，禁止引入旁白轨或台词');
  }
  if (measured && (typeof voice !== 'boolean' || typeof payload.detectedVoiceover !== 'boolean')) missing('分轨与旁白检测');
  if (measured && (voice !== audio.hasVoiceover || payload.detectedVoiceover !== audio.hasVoiceover ||
      payload.voiceType !== audio.voiceType)) fail('ERR_AUDIO_PROFILE_VOICE_CONFLICT', '成片音轨形态与原片不一致');
  if (rawSlow === true || (plannedAvg !== undefined && (!finite(plannedAvg) || plannedAvg <= 0 ||
      over(Math.abs(plannedAvg - audio.avgShotDurationSec) / audio.avgShotDurationSec, gate.maxAvgShotDurationDeviationRatio)))) {
    fail('ERR_SHOT_PACING_DEVIATION_EXCEEDED', '平均镜长偏差超过 15% 或出现未裁 8 秒慢播');
  }
  if (measured && (plannedAvg === undefined || rawSlow !== false)) missing('实测平均镜长与慢播复核');

  const anchors = audio.keyActionFoleyAnchors;
  const key = item => JSON.stringify([item.tsSec, item.action]);
  if (new Set(anchors.map(key)).size !== anchors.length || anchors.length < gate.minKeyActionFoleyAnchorsCount) {
    fail('ERR_INSUFFICIENT_FOLEY_ANCHORS', '缺少独立的关键动作锚点');
  }
  if (measured && payload.foleyMeasurements === undefined) missing('逐锚点 Foley 实测');
  if (payload.foleyMeasurements !== undefined) {
    const evidence = payload.foleyMeasurements;
    if (!Array.isArray(evidence) || evidence.some(item => !object(item))) missing('逐锚点 Foley 实测');
    const byAnchor = new Map(evidence.map(item => [key(item), item]));
    if (byAnchor.size !== evidence.length) fail('ERR_INSUFFICIENT_FOLEY_ANCHORS', 'Foley 实测锚点重复');
    for (const anchor of anchors) {
      const item = byAnchor.get(key(anchor));
      if (!item || !finite(item.actionTimeSec) || !finite(item.foleyTimeSec) || item.actionTimeSec < 0 ||
          item.foleyTimeSec < 0 || !nonempty(item.sound) || item.matchesAction !== true) {
        fail('ERR_INSUFFICIENT_FOLEY_ANCHORS', '缺少动作与拟音对照：' + anchor.action);
      }
      if (over(Math.abs(item.actionTimeSec - item.foleyTimeSec), gate.maxFoleySyncOffsetSec)) {
        fail('ERR_FOLEY_SYNC_OFFSET_EXCEEDED', 'Foley 超过 0.1 秒：' + anchor.action);
      }
    }
  }

  const bpmLimit = route.moldCode === 'M-V4' ? 8 : undefined;
  const bannedBgm = /bgm_bencky1\.wav/i.test(payload.bgmTrack ?? '');
  if (bannedBgm || (plannedGenre !== undefined && plannedGenre !== audio.bgmGenre) ||
      (plannedBpm !== undefined && (audio.bgmGenre === 'none' ? plannedBpm !== null : !measuredBpm(plannedBpm) ||
        (audio.bgmBpm !== null && bpmLimit !== undefined && over(Math.abs(plannedBpm - audio.bgmBpm), bpmLimit)))) ||
      payload.bgmMatch === false) fail('ERR_BGM_GENRE_BPM_MISMATCH', 'BGM 曲风、BPM 或试听结论不匹配');
  if (measured && (plannedGenre === undefined || plannedBpm === undefined || payload.bgmMatch !== true ||
      !nonempty(payload.bgmComparison) || (audio.bgmGenre !== 'none' && audio.bgmBpm === null))) {
    missing('原片 BPM 和原片／成片配乐对照试听结论');
  }
  const range = audio.hasVoiceover && audio.bgmGenre !== 'none' ? gate.bgmVoiceoverDuckingDbRange : null;
  if (plannedDucking !== undefined && (range ?
      !finite(plannedDucking) || plannedDucking < range[0] || plannedDucking > range[1] :
      plannedDucking !== null)) fail('ERR_BGM_DUCKING_OUT_OF_RANGE', '人声闪避与原片音轨形态不符');
  if (measured && plannedDucking === undefined) missing('BGM 人声闪避核验');
  if (gate.requireBossGateForLibtvPaid && payload.requestPaid === true && !nonempty(payload.bossQuoteApprovalRef)) {
    fail('ERR_MISSING_BOSS_LIBTV_QUOTE_APPROVAL', '缺少 LibTV 报价放行回执');
  }
  if (gate.forbidBrandInBodyForXhs) {
    const mentions = text => typeof text === 'string' ? (text.match(/hi\s*creator/gi)?.length ?? 0) : 0;
    if ([payload.coverText, payload.title, payload.body, ...[].concat(payload.tags ?? [])].some(mentions) ||
        [].concat(payload.comments ?? []).reduce((sum, item) => sum + mentions(item), 0) > 1) {
      fail('ERR_XHS_BRAND_COMPLIANCE_VIOLATION', '小红书本体禁品牌，评论仅允许一次');
    }
  }
  if (gate.allowFrameByFrame1to1Claim === false && payload.claimFrameByFrame === true) {
    fail('ERR_FORBIDDEN_RECONSTRUCT_SKILL', '结构重构禁止声称逐帧复刻');
  }
  return true;
}
