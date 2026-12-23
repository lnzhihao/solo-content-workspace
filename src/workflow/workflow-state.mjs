const workflowDimensions = ['visual', 'audioRhythm', 'socialHook'];
const workflowText = value => typeof value === 'string' && Boolean(value.trim());
const workflowStepStatus = new Set(['completed', 'blocked', 'in_progress', 'untracked']);
const workflowVersion = version => /^v[2-9]\d*(?:\.\d+)*$|^v1\d+(?:\.\d+)*$/.test(version ?? '');
const workflowProjectId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(id);
const workflowMediaUrl = value => {
  if (typeof value !== 'string' || value.length > 450) return false;
  if (/^\/__whitebox_media\/[\w.-]{1,140}$/.test(value)) return true;
  try {
    const url = new URL(value, 'https://suishouji.wang');
    return url.protocol === 'https:' && !url.username && !url.password &&
      (['suishouji.wang', 'work.suishouji.wang'].includes(url.hostname) &&
        /^\/api\/media\/gdrive-stream\/[A-Za-z0-9_-]+$/.test(url.pathname) && (!url.search || url.search === '?format=mp4') ||
        /^[a-z0-9-]+\.cloudflarestream\.com$/.test(url.hostname));
  } catch { return false; }
};
const mediaIdentity = value => {
  const url = new URL(value, 'https://suishouji.wang');
  if (['suishouji.wang', 'work.suishouji.wang'].includes(url.hostname)) return url.pathname.replace(/\/+$/, '');
  return url.origin + url.pathname.replace(/\/+$/, '');
};

export function evaluateRecutGate(projectId, attestation, candidate) {
  const reasons = [];
  const rows = attestation?.shotRows;
  const compare = attestation?.comparison;
  const hasReadback = attestation?.projectId === projectId &&
    attestation?.tableId === 'tblVdabKdArweOpW' && Number.isFinite(Date.parse(attestation?.readAt));
  if (!hasReadback) reasons.push('未回读飞书表 2 的同片号修正记录');
  if (!workflowVersion(attestation?.version)) reasons.push('需要实际修正成片 v2 或更高版本');
  const changes = Array.isArray(rows) ? rows.filter(row => row?.projectId === projectId &&
    row.version === attestation.version && workflowText(row.recordId) && workflowText(row.shotNo) &&
    workflowDimensions.includes(row.dimension) && workflowText(row.difference) && workflowText(row.rewrite)) : [];
  const coverage = new Set(changes.map(row => row.dimension));
  if (!Array.isArray(rows) || changes.length !== rows.length || workflowDimensions.some(key => !coverage.has(key))) {
    reasons.push('画面、音轨与节奏、社媒爆款元素须逐镜补齐表 2 的差异、版本、改写说明');
  }
  if (!workflowMediaUrl(compare?.v1) || !workflowMediaUrl(compare?.v2) ||
      mediaIdentity(compare.v1) === mediaIdentity(compare.v2) || !workflowText(compare.timecode) ||
      !/^\d{1,3}:\d{2}(?:\.\d{1,3})?$/.test(compare.timecode) ||
      !Number.isFinite(Date.parse(compare?.verifiedAt))) reasons.push('缺少同时间码及不同媒体的已回读 v1／v2 成片对照');
  if (candidate && (!workflowVersion(candidate.version) || candidate.version !== attestation?.version ||
      !workflowMediaUrl(candidate.url) || !workflowMediaUrl(compare?.v2) ||
      mediaIdentity(candidate.url) !== mediaIdentity(compare.v2))) {
    reasons.push('提交的版本或成片与已回读修正版本不同');
  }
  return { passed: reasons.length === 0, reasons, changes, comparison: compare ?? null, version: attestation?.version ?? null };
}

export function evaluateShootGate(projectId, state) {
  const lock = state?.shootLock;
  const passed = state?.projectId === projectId && lock?.tableId === 'tblSN9Z0k1WOu6sU' &&
    lock?.approvedByOwner === true && lock?.status === '已放行' && workflowText(lock?.recordId) &&
    Number.isFinite(Date.parse(lock?.readAt)) &&
    workflowText(state.route?.primarySkill) && typeof state.audioProfile?.hasVoiceover === 'boolean' &&
    workflowText(state.routeRevision) && state.routeRevision === lock.routeRevision;
  return { passed, status: passed ? '已放行' : '待确认' };
}

function stepFor(project, stepNo, evidence, sample) {
  const row = evidence?.steps?.find(step => step?.stepNo === stepNo);
  const result = (status, note, breakpoints = [], durationSec = null) => ({
    stepNo, status, note, breakpoints, durationSec,
  });
  const short = (value, limit) => String(value ?? '').slice(0, limit);
  if (stepNo === 2 && !evidence?.route) return result('untracked', '历史未路由 / 待补录', ['missing_skill_route_json', 'missing_audio_profile_json']);
  if (stepNo === 2 && evidence?.route) return result(evidence.audioProfile ? 'completed' : 'blocked', evidence.audioProfile ? '已核对路由与音轨体检' : '待补原片音轨');
  if (stepNo === 8 && workflowMediaUrl(project.finalVideoUrl || project.cloudSync?.finalStreamUrl ||
      (project.finalDriveId ? '/api/media/gdrive-stream/' + encodeURIComponent(project.finalDriveId) : ''))) {
    if (evidence?.recut || !row) return result('completed', evidence?.recut ? '成片已入库，终审以修正门禁当前状态为准' : '已有历史审片流', []);
  }
  if (sample) {
    if (stepNo === 1) return result('blocked', '原片画面已核验，落盘文件缺音轨，待补采', ['source_audio_missing']);
    if (stepNo === 6) return result('blocked', '老版出现旁白、拟音失配、配乐失配和拖拍', ['unwanted_voiceover', 'foley_desync', 'bgm_mismatch', 'slow_pacing']);
    if (stepNo === 7) return result('blocked', '原技术评分已废止，四项门禁待重剪复验', ['legacy_tech_score_invalidated']);
    if (stepNo === 9) return result('in_progress', '四条审片反馈已进入 M-V4 v1.1 台账，待重剪复验');
    const reported = sample.reportedSteps?.[stepNo];
    if (reported) return result(stepNo === 3 ? 'in_progress' : 'completed', reported[1], [], reported[0]);
  }
  if (row && workflowStepStatus.has(row.status) && workflowText(row.note)) {
    return result(row.status, short(row.note, 140), Array.isArray(row.breakpoints) ?
      row.breakpoints.slice(0, 4).map(item => short(item, 60)) : [],
    Number.isFinite(row.durationSec) && row.durationSec >= 0 ? row.durationSec : null);
  }
  return result('untracked', '[待采集]');
}

export function projectWorkflowSummary(project, state, sample) {
  const short = (value, size) => String(value ?? '').slice(0, size);
  const projectId = project.id;
  const evidence = state?.projectId === projectId ? state : null;
  const case25 = sample?.projectId === projectId;
  const steps = Array.from({ length: 9 }, (_, i) => stepFor(project, i + 1, evidence, case25 ? sample : null));
  const route = evidence?.route;
  const gate = evaluateStoredRecutGate(project, evidence?.recut);
  return {
    projectId, title: short(project.title, 140), updatedAt: short(project.updatedAt ?? project.createdAt, 35),
    issueRef: case25 ? sample.issueRef : projectId === 'proj_mxyh1b9h_htdq' ? '#45' : null,
    routeStatus: route ? 'routed' : 'unrouted_legacy',
    skillRoute: route ? { genre: short(route.diagnosis?.contentForm, 30), universe: short(route.diagnosis?.universe, 7),
      primarySkill: short(route.primarySkill, 75), secondarySkills: (route.companionSkills ?? []).slice(0, 3).map(item => short(item, 75)),
      ruleId: short(route.matchedRuleId, 75), moldCode: short(route.moldCode, 10) } : null,
    audioProfile: evidence?.audioProfile ? { hasVoiceover: evidence.audioProfile.hasVoiceover } : null,
    verifiedStepsCount: steps.filter(step => step.status === 'completed').length,
    untrackedStepsCount: steps.filter(step => step.status === 'untracked').length,
    totalSteps: 9, steps,
    finalReview: { passed: gate.passed, version: gate.version },
  };
}

export function workflowReleaseBlock(operation, current, evidence, candidate) {
  if (!workflowProjectId(candidate?.projectId)) return { code: 'WORKFLOW_PROJECT_ID_REQUIRED', message: '呈交终审须使用明确片号' };
  if (current && operation === 'sync' && candidate.preservesExistingMedia === true) return null;
  const gate = evaluateRecutGate(candidate.projectId, evidence?.recut, candidate);
  return gate.passed ? null : { code: 'WORKFLOW_RECUT_REQUIRED',
    message: '未完成 v1→v2 找不同定向修正，禁止直呈老板', reasons: gate.reasons };
}

export function workflowMediaSnapshot(project) {
  return {
    finalId: project?.finalDriveId || '',
    final: project?.finalVideoUrl || project?.cloudSync?.finalStreamUrl || '',
    previewId: project?.previewDriveId || '',
    preview: project?.previewStreamUrl || project?.cloudSync?.previewStreamUrl || '',
    clips: (project?.mergedClips ?? []).map(clip => [clip.driveId ?? '', clip.streamUrl ?? '']),
  };
}

export function evaluateStoredRecutGate(project, recut, revisionVersion = recut?.version) {
  const media = workflowMediaSnapshot(project);
  const gate = evaluateRecutGate(project.id, recut, { version: revisionVersion, url: media.final });
  if (gate.passed && !workflowTracksMatch(media, recut.comparison)) {
    return { ...gate, passed: false, reasons: ['当前预览或合并片段与已回读修正版本不一致'] };
  }
  return gate;
}

function workflowTracksMatch(media, comparison) {
  const driveUrl = id => id ? '/api/media/gdrive-stream/' + encodeURIComponent(id) : '';
  const same = (a, b) => workflowMediaUrl(a) && workflowMediaUrl(b) && mediaIdentity(a) === mediaIdentity(b);
  const preview = media.preview || driveUrl(media.previewId);
  const expectedClips = comparison.v2Clips;
  const clipsMatch = Array.isArray(expectedClips)
    ? expectedClips.length === media.clips.length && media.clips.every(([id, url], i) => same(url || driveUrl(id), expectedClips[i]))
    : media.clips.every(([id, url]) => same(url || driveUrl(id), comparison.v2));
  return (!preview || same(preview, comparison.v2Preview ?? comparison.v2)) &&
    clipsMatch;
}

export function workflowCandidate(project, raw, existing) {
  const media = workflowMediaSnapshot(project);
  const before = workflowMediaSnapshot(existing);
  const main = media.final || (media.finalId ? '/api/media/gdrive-stream/' + encodeURIComponent(media.finalId) : '');
  const hasMedia = Boolean(main || media.preview || media.previewId || media.clips.length);
  const deliveryStatus = /completed|done|deliver|publish|approved|final|终审|已完成|待审/i.test(project.status || '');
  const finalReview = raw?.submitFinalReview === true || raw?.reviewIntent === 'final' || project.bossReview?.rating >= 4;
  const preservesExistingMedia = JSON.stringify(before) === JSON.stringify(media) &&
    existing?.status === project.status && existing?.currentStep === project.currentStep &&
    JSON.stringify(existing?.bossReview ?? null) === JSON.stringify(project.bossReview ?? null) &&
    raw?.submitFinalReview !== true && raw?.reviewIntent !== 'final';
  return {
    projectId: project.id, version: raw?.revisionVersion, url: main, preservesExistingMedia,
    finalRequested: hasMedia || deliveryStatus || finalReview,
  };
}

export function checkWorkflowWrite(operation, project, raw, existing, attestation) {
  const candidate = workflowCandidate(project, raw, existing);
  if (!candidate.finalRequested || (existing && candidate.preservesExistingMedia)) return null;
  const veto = workflowReleaseBlock(operation, existing, attestation, candidate);
  if (veto) return veto;
  if (!workflowTracksMatch(workflowMediaSnapshot(project), attestation.recut.comparison)) {
    return { code: 'WORKFLOW_RECUT_MEDIA_MISMATCH', message: '预览或合并片段与已核验修正版本不一致' };
  }
  return null;
}
