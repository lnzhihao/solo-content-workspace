import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { evaluateSkillRoute, routePreview, assertRouteGate } from '../engine.mjs';

const json = file => JSON.parse(readFileSync(new URL('../' + file, import.meta.url)));
const rules = json('data/skill_routing_rules.json');
const vectors = [...rules.testVectors, ...rules.extendedTestVectors];
const sample = vectors[0].diagnosis;
const cli = fileURLToPath(new URL('../bin/skill-router.mjs', import.meta.url));
const route = input => evaluateSkillRoute(input, rules);
const router = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
const err = code => ({ code });
const changed = (base, patch) => ({
  ...base, ...patch,
  ...(patch.audioProfile && { audioProfile: { ...base.audioProfile, ...patch.audioProfile } }),
  ...(patch.preflightConfig && { preflightConfig: { ...base.preflightConfig, ...patch.preflightConfig } }),
});
const measured = route => {
  const a = route.diagnosis.audioProfile;
  return {
    projectId: route.diagnosis.projectId,
    voiceoverEnabled: a.hasVoiceover, detectedVoiceover: a.hasVoiceover, voiceType: a.voiceType,
    plannedAvgShotDurationSec: a.avgShotDurationSec, raw8sSlowPlay: false,
    foleyMeasurements: a.keyActionFoleyAnchors.map(x => ({
      tsSec: x.tsSec, action: x.action, actionTimeSec: x.tsSec, foleyTimeSec: x.tsSec + .1,
      sound: x.foleySound || 'test_foley', matchesAction: true,
    })),
    plannedBgmGenre: a.bgmGenre, plannedBgmBpm: a.bgmBpm, bgmMatch: true, bgmComparison: '测试证据',
    plannedBgmDuckingDb: a.hasVoiceover ? -22 : null,
  };
};

test('真源含 69 实技、21 条规则、1 个兜底、8 个修饰器', () => {
  const registry = json('data/real_skills_registry.json');
  assert.equal(new Set(registry.map(entry => entry.skillId)).size, 69);
  assert.equal(rules.rules.length, 21);
  assert.equal(rules.postModifiers.length, 8);
  assert.match(rules.fallbackRule.id, /^R99/);
});
for (const vector of vectors) test(vector.vectorId, () => {
  const incomplete = {
    TV05B_MG_EXPLAINER_HYPERFRAMES_DEGRADED: 'ERR_MISSING_RECONSTRUCT_EVIDENCE',
    TV07_LIBTV_QUOTE_GATED_REMAKE: 'ERR_INSUFFICIENT_FOLEY_ANCHORS',
  }[vector.vectorId];
  if (incomplete) assert.throws(() => route(vector.diagnosis), err(incomplete));
  const actual = incomplete ? evaluateSkillRoute(vector.diagnosis, rules, { preview: true }) : route(vector.diagnosis);
  const expected = vector.expected;
  for (const key of ['matchedRuleId','routeTargetType','moldCode','primarySkill','backingSkills']) assert.deepEqual(actual[key], expected[key]);
  for (const skill of expected.requiredCompanionSkills ?? []) assert.ok(actual.companionSkills.includes(skill));
  for (const [key, value] of Object.entries(expected.expectedGateAssertions ?? {})) assert.deepEqual(actual.scriptGateAssertion[key], value);
});
for (const vector of rules.negativeGateVectors.filter(row => !row.tamperedRouteField)) test(vector.caseId, () => {
  const base = vectors.find(x => x.vectorId === vector.baseVectorId)?.diagnosis ?? sample;
  assert.throws(() => route(changed(base, vector.override)), err(vector.expectedRejectionCode));
});
test('实测的四项完整时放行', () => { const r = route(sample); assert.equal(assertRouteGate(r, measured(r), { measured: true }), true); });
for (const ratio of [0.85, 1.15]) test('镜长边界通过 ' + ratio, () => {
  const r = route(sample);
  assert.ok(assertRouteGate(r, { ...measured(r), plannedAvgShotDurationSec: r.diagnosis.audioProfile.avgShotDurationSec * ratio }, { measured: true }));
});
for (const ratio of [0.84999, 1.15001]) test('镜长边界超限 ' + ratio, () => {
  const r = route(sample);
  assert.throws(() => assertRouteGate(r, { ...measured(r), plannedAvgShotDurationSec: r.diagnosis.audioProfile.avgShotDurationSec * ratio }, { measured: true }), err('ERR_SHOT_PACING_DEVIATION_EXCEEDED'));
});
test('原片无旁白，禁止以非空旁白字幕绕过开关', () => {
  const r = route(sample);
  assert.throws(() => assertRouteGate(r, { ...measured(r), narrationSubtitleCount: 1 }, { measured: true }), err('ERR_FORBIDDEN_VOICEOVER_WHEN_SOURCE_SILENT'));
});
test('未剪的 8 秒片即使平均镜长达标也拦截', () => {
  const r = route(sample);
  assert.throws(() => assertRouteGate(r, { ...measured(r), raw8sSlowPlay: true }), err('ERR_SHOT_PACING_DEVIATION_EXCEEDED'));
});
test('Foley 缺任一锚点实测即拦截', () => {
  const r = route(sample);
  const ev = measured(r); ev.foleyMeasurements.pop();
  assert.throws(() => assertRouteGate(r, ev, { measured: true }), err('ERR_INSUFFICIENT_FOLEY_ANCHORS'));
});
test('Foley 偏差超过 0.1 秒即拦截', () => {
  const r = route(sample);
  const ev = measured(r); ev.foleyMeasurements[0].foleyTimeSec += .001;
  assert.throws(() => assertRouteGate(r, ev, { measured: true }), err('ERR_FOLEY_SYNC_OFFSET_EXCEEDED'));
});
test('M-V4 配乐 BPM 偏差 8 通过，超出即退回', () => {
  const r = route(sample);
  const ev = measured(r);
  assert.ok(assertRouteGate(r, { ...ev, plannedBgmBpm: ev.plannedBgmBpm + 8 }, { measured: true }));
  assert.throws(() => assertRouteGate(r, { ...ev, plannedBgmBpm: ev.plannedBgmBpm + 8.01 }, { measured: true }), err('ERR_BGM_GENRE_BPM_MISMATCH'));
});
test('配乐曲风失配必拦截', () => {
  const r = route(sample);
  assert.throws(() => assertRouteGate(r, { ...measured(r), plannedBgmGenre: 'wrong_genre' }, { measured: true }), err('ERR_BGM_GENRE_BPM_MISMATCH'));
});
test('成片没有对照试听结论不放行', () => {
  const r = route(sample);
  assert.throws(() => assertRouteGate(r, { ...measured(r), bgmComparison: '' }, { measured: true }), err('ERR_MISSING_STAGE_EVIDENCE'));
});
test('成片证据缺失不放行', () => {
  assert.throws(() => assertRouteGate(route(sample), {}, { measured: true }), err('ERR_MISSING_STAGE_EVIDENCE'));
});
test('无声源不能误开闪避，包括数值零', () => {
  const r = route(sample);
  assert.throws(() => assertRouteGate(r, { ...measured(r), plannedBgmDuckingDb: 0 }, { measured: true }), err('ERR_BGM_DUCKING_OUT_OF_RANGE'));
});
test('缺少结构重构披露即退回', () => {
  assert.throws(() => route(changed(vectors[5].diagnosis, { reconstructEvidence: null })), err('ERR_MISSING_RECONSTRUCT_EVIDENCE'));
});
test('结构重构在 BPM 未知时允许计划路由，仍挡终混', () => {
  const r = route(vectors[5].diagnosis);
  assert.equal(r.scriptGateAssertion.allowFrameByFrame1to1Claim, false);
  assert.throws(() => assertRouteGate(r, { ...measured(r), plannedBgmBpm: 116 }, { measured: true }), err('ERR_MISSING_STAGE_EVIDENCE'));
});
test('人声类型与有无冲突', () => {
  assert.throws(() => route(changed(sample, { audioProfile: { voiceType: 'narration' } })), err('ERR_AUDIO_PROFILE_VOICE_CONFLICT'));
});
test('兜底选择真实规则 R99', () => {
  assert.match(route(changed(vectors[1].diagnosis, { conversionGoal: '涨粉爆款' })).matchedRuleId, /^R99/);
});
test('报价缺失拒绝付费提交', () => {
  const r = route(changed(vectors.at(-1).diagnosis, { audioProfile: { keyActionFoleyAnchors: sample.audioProfile.keyActionFoleyAnchors } }));
  assert.throws(() => assertRouteGate(r, { requestPaid: true }), err('ERR_MISSING_BOSS_LIBTV_QUOTE_APPROVAL'));
});
test('小红书本体品牌违规阻断', () => {
  assert.throws(() => assertRouteGate(route(vectors[3].diagnosis), { title: 'Hi Creator' }), err('ERR_XHS_BRAND_COMPLIANCE_VIOLATION'));
});
test('前端投影同输入输出关键字段逐字一致', () => {
  for (const vector of vectors.slice(0, 8)) {
    const r = route(vector.diagnosis);
    const p = routePreview(vector.diagnosis, rules, { preview: true });
    assert.equal(JSON.stringify([r.primarySkill, r.companionSkills.slice(0, 3), r.exclusions, r.mandatoryChecklist]),
      JSON.stringify([p.primarySkill, p.secondarySkills, p.excluded, p.requiredChecks]));
  }
});
test('实际 #25 原片与取证缺口可重复校验', () => {
  const args = ['--in', fileURLToPath(new URL('../examples/case25-diagnosis.json', import.meta.url)), '--audio',
    fileURLToPath(new URL('../examples/case25-audio_profile.json', import.meta.url))];
  for (let i = 0; i < 2; i++) {
    const result = router(...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /ERR_MISSING_SOURCE_BGM_BPM/);
    assert.equal(result.stdout, '');
  }
});
test('CLI 输出、验回及篡改/缺失证据路径', () => {
  const dir = mkdtempSync(join(tmpdir(), 'skill-router-'));
  try {
    const input = join(dir, 'diagnosis.json');
    const audioPath = join(dir, 'audio_profile.json');
    const output = join(dir, 'skill_route.json');
    const evidencePath = join(dir, 'stage.json');
    const { audioProfile, ...diagnosis } = sample;
    writeFileSync(input, JSON.stringify(diagnosis));
    writeFileSync(audioPath, JSON.stringify(audioProfile));
    execFileSync(process.execPath, [cli, '--in', input, '--audio', audioPath, '--out', output]);
    const saved = JSON.parse(readFileSync(output));
    assert.ok(saved.backingSkills.every(skill => existsSync(saved.backingSkillPaths[skill])));
    assert.ok(saved.companionSkills.every(skill => existsSync(saved.companionSkillPaths[skill])));
    assert.equal(router('--check', output).status, 0);
    assert.equal(router('--check', output, '--stage', '6').status, 1);
    writeFileSync(evidencePath, JSON.stringify(measured(saved)));
    const args = ['--check', output, '--stage', '6', '--evidence', evidencePath];
    assert.equal(router(...args).status, 0);
    writeFileSync(evidencePath, JSON.stringify({ ...measured(saved), projectId: 'wrong' }));
    assert.match(router(...args).stderr, /ERR_INVALID_STAGE_EVIDENCE/);
    writeFileSync(output, JSON.stringify({ ...saved, scriptGateAssertion: { ...saved.scriptGateAssertion, maxFoleySyncOffsetSec: .05 } }));
    assert.match(router('--check', output).stderr, /ERR_TAMPERED_ROUTE|ERR_MISSING_OR_INVALID_ROUTE_FILE/);
    writeFileSync(output, JSON.stringify({ ...saved, primarySkill: 'not-installed', routeTargetType: 'direct_skill' }));
    assert.match(router('--check', output).stderr, /ERR_PRIMARY_SKILL_NOT_FOUND_ON_DISK/);
    assert.match(router('--in', input, '--audio', audioPath, '--out', input).stderr, /ERR_OUTPUT_IS_INPUT/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
