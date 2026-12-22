import assert from 'node:assert/strict';
import test from 'node:test';
import { Script } from 'node:vm';
import { readFile } from 'node:fs/promises';
import { blueprint, catalog, patchStudioWorkflowHtml, patchStudioWorkflowWorker, sample } from '../src/workflow/patch.mjs';
import { readAssetRange, STUDIO_USAGE_ASSETS } from '../src/domain/usage-dashboard-four-groups-patch.mjs';
import { checkWorkflowWrite, evaluateRecutGate, evaluateShootGate, projectWorkflowSummary } from '../src/workflow/workflow-state.mjs';

const id = 'story_workflow_test';
const v1 = '/api/media/gdrive-stream/v1';
const v2 = '/api/media/gdrive-stream/v2';
const readAt = '2026-12-22T12:16:20.036Z';
const baseProof = {
  projectId: id, tableId: 'tblVdabKdArweOpW', readAt, version: 'v2',
  shotRows: ['visual', 'audioRhythm', 'socialHook'].map((dimension, i) => ({
    projectId: id, version: 'v2', recordId: 'record_' + i, shotNo: 'S0' + (i+1), dimension,
    difference: '测试差异', rewrite: '测试改动',
  })),
  comparison: { v1, v2, timecode: '00:01.5', verifiedAt: readAt },
};
const candidate = { projectId: id, version: 'v2', url: v2 };

test('九步骤蓝图及独立强制关口', () => {
  assert.equal(blueprint.schemaVersion, '1.0.0');
  assert.equal(blueprint.steps.length, 9);
  assert.equal(blueprint.recutGate.stepNo, 7.5);
  for (const [i, step] of blueprint.steps.entries()) {
    assert.equal(step.stepNo, i+1);
    assert.match(step.stepKey, /^step[1-9]_[a-z0-9_]+$/);
    assert.ok(step.title.length >= 2 && step.title.length <= 40);
    assert.ok(['自动', '半自动', '人工断点'].includes(step.automationState));
    assert.ok(['红', '黄', '绿'].includes(step.healthLight));
    for (const key of ['ownerRole', 'gapNote', 'fixEta']) assert.equal(typeof step[key], 'string');
    for (const key of ['inputs', 'outputs', 'hardGates']) assert.ok(step[key].every(item => typeof item === 'string') && step[key].length);
    assert.ok(step.docOrScriptRefs.every(ref => ref.label && ref.refPath && typeof ref.exists === 'boolean'));
  }
  assert.deepEqual(blueprint.steps.filter(step => step.healthLight === '红').map(step => step.stepNo), [2,6,7]);
});
test('真实模具、演进内容和配对镜数', () => {
  assert.deepEqual(catalog.liveSkillCards.map(x => x.skillCardId), ['M-V1', 'M-V2', 'M-V3', 'M-V4']);
  assert.ok(catalog.liveSkillCards.slice(0,3).every(x => x.realHitRate === '0/0 待实测'));
  assert.ok(catalog.liveSkillCards.every(x => x.fixedStructureTemplate.length >= 3 && x.coreAvTechniques.length >= 3 && x.vetoGates.every(Boolean)));
  assert.ok(catalog.liveSkillCards[3].realHitRate.startsWith('0/1'));
  assert.equal(catalog.evolutionLedger.filter(x => x.moldCode === 'M-V4' && x.ruleDiff).length, 4);
  assert.equal(sample.sourceShots.length, 16);
  assert.equal(sample.sourceBgmBpm, null);
  assert.equal(sample.recut.flowCreditsUsed, 0);
});
test('历史项目不推断已路由、耗时或不存在的证据', () => {
  const result = projectWorkflowSummary({ id, title: '猫咪美食', status: 'completed' });
  assert.equal(result.routeStatus, 'unrouted_legacy');
  assert.equal(result.skillRoute, null);
  assert.equal(result.verifiedStepsCount, 0);
  assert.equal(result.untrackedStepsCount, 9);
  assert.ok(result.steps.every(step => step.durationSec === null));
});
test('实证修正版通过，缺三维、缺表回读、错误片号、沿用 v1 媒体均阻断', () => {
  assert.equal(evaluateRecutGate(id, baseProof, candidate).passed, true);
  for (const proof of [
    undefined,
    { ...baseProof, projectId: 'another' },
    { ...baseProof, tableId: 'wrong' },
    { ...baseProof, shotRows: baseProof.shotRows.slice(1) },
    { ...baseProof, shotRows: baseProof.shotRows.map(row => ({ ...row, rewrite: '' })) },
    { ...baseProof, version: 'v1.1' },
    { ...baseProof, comparison: { ...baseProof.comparison, v2: 'https://work.suishouji.wang' + v1 + '?fake=v2' } },
    { ...baseProof, comparison: { ...baseProof.comparison, v2: 'https://somewhere.invalid/clip' } },
  ]) assert.equal(evaluateRecutGate(id, proof, candidate).passed, false);
  assert.equal(evaluateRecutGate(id, baseProof, { ...candidate, url: v1 }).passed, false);
});
test('上传、新建、全量同步、更新媒体与终审冒用皆检查服务端证据', () => {
  const saved = { id, finalVideoUrl: v1, finalDriveId: 'v1', status: 'completed' };
  const changed = { ...saved, finalVideoUrl: v2, finalDriveId: 'v2' };
  const raw = { revisionVersion: 'v2', recut: baseProof };
  assert.equal(projectWorkflowSummary(saved, { projectId:id, recut:baseProof }).finalReview.passed, false);
  assert.equal(projectWorkflowSummary(changed, { projectId:id, recut:baseProof }).finalReview.passed, true);
  assert.equal(projectWorkflowSummary({ ...changed, previewStreamUrl:v1 }, { projectId:id, recut:baseProof }).finalReview.passed, false);
  assert.equal(checkWorkflowWrite('sync', { ...saved, title: '元数据变更' }, {}, saved, null), null);
  assert.equal(checkWorkflowWrite('sync', saved, { submitFinalReview: true }, saved, null).code, 'WORKFLOW_RECUT_REQUIRED');
  for (const method of ['sync', 'upload-merge']) {
    assert.equal(checkWorkflowWrite(method, changed, raw, saved, null).code, 'WORKFLOW_RECUT_REQUIRED');
    assert.equal(checkWorkflowWrite(method, changed, raw, null, null).code, 'WORKFLOW_RECUT_REQUIRED');
    assert.equal(checkWorkflowWrite(method, changed, raw, saved, { recut: baseProof }), null);
    assert.equal(checkWorkflowWrite(method, { ...changed, previewStreamUrl:v1 }, raw, saved, { recut: baseProof }).code,
      'WORKFLOW_RECUT_MEDIA_MISMATCH');
    assert.equal(checkWorkflowWrite(method, { ...changed, previewStreamUrl:v1 }, raw, { ...saved, previewStreamUrl:v1 }, { recut: baseProof }).code,
      'WORKFLOW_RECUT_MEDIA_MISMATCH');
    assert.equal(checkWorkflowWrite(method, { ...changed, mergedClips:[{ driveId:'v1' }] }, raw, saved, { recut: baseProof }).code,
      'WORKFLOW_RECUT_MEDIA_MISMATCH');
  }
});
test('开拍需要可追溯的表 1 和路由版本，现场确认与路由分开', () => {
  const proof = { projectId: id, routeRevision: 'rev-1', route: { primarySkill: 'hyperframes' }, audioProfile: { hasVoiceover: false },
    shootLock: { recordId: 'test', tableId: 'tblSN9Z0k1WOu6sU', readAt, status: '已放行', routeRevision: 'rev-1', approvedByOwner: true } };
  assert.equal(evaluateShootGate(id, proof).passed, true);
  assert.equal(evaluateShootGate(id, { ...proof, routeRevision: 'rev-2' }).passed, false);
  assert.equal(evaluateShootGate(id, { ...proof, shootLock: { ...proof.shootLock, approvedByOwner: false } }).passed, false);
  assert.equal(evaluateShootGate(id, null).passed, false);
});
test('生产补丁拒绝漂移资源', () => {
  assert.throws(() => patchStudioWorkflowWorker('旧版本'), /指纹不一致/);
  assert.throws(() => patchStudioWorkflowHtml('<html>'), /缺少 v214/);
});
if (process.env.WORKFLOW_V214_MODULE) {
  test('真实四入口全部可解析，保留四组首位与历史审片', async () => {
    const original = await readFile(process.env.WORKFLOW_V214_MODULE, 'utf8');
    const candidate = patchStudioWorkflowWorker(original);
    for (const path of STUDIO_USAGE_ASSETS) {
      const { html } = readAssetRange(candidate, path);
      assert.ok(html.includes('工作流看板'));
      assert.ok(html.includes('FAF8F5'));
      assert.match(html, /nav-pill-consumption active/);
      assert.match(html, /if \(entryTab !== 'workflow'\) loadStudioState/);
      assert.match(html, /\/api\/studio-v2\/state\?lite=1/);
      const inline = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)];
      for (const entry of inline) if (!entry[0].startsWith('<script type="application/')) new Script(entry[1]);
    }
    const originalBundle = readAssetRange(original, '/ip/app-bundle.js', 'text/javascript').html;
    const newBundle = readAssetRange(candidate, '/ip/app-bundle.js', 'text/javascript').html;
    const slices = source => [...source.matchAll(/\["\/ip\/app-bundle\.js",(\d+),(\d+),"text\/javascript; charset=utf-8"\]/g)]
      .map(([, start, end]) => [Number(start), Number(end)]);
    let changes = 0;
    for (const [i, [start, end]] of slices(original).entries()) {
      const [nextStart, nextEnd] = slices(candidate)[i];
      const before = originalBundle.slice(start, end);
      const after = newBundle.slice(nextStart, nextEnd);
      if (before !== after) {
        assert.ok(before.startsWith('const releasedHandoffs'));
        assert.ok(after.includes('workspace-20261222-video-workflow-phase2'));
        changes++;
      }
    }
    assert.equal(changes, 1);
  });
}
