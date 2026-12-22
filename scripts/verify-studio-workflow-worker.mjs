#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const [file, detailFile, liteFile] = process.argv.slice(2);
if (!file || !detailFile || !liteFile) throw Error('参数：候选 Worker、真实项目明细、真实轻量状态');
const { default: worker } = await import(pathToFileURL(resolve(file)));
const detail = JSON.parse(await readFile(detailFile, 'utf8'));
const lite = JSON.parse(await readFile(liteFile, 'utf8'));
const projectId = detail.project.id;
const initial = { ...lite, projects: lite.projects.map(p => p.id === projectId ? detail.project : p) };
const entries = new Map([['studio_v2_state_v1', initial]]);
const writes = [];
const env = { STATE_KV: {
  get: async key => structuredClone(entries.get(key)),
  put: async (key, value) => { writes.push(key); entries.set(key, JSON.parse(value)); },
} };
const invoke = (path, body) => worker.fetch(new Request('https://suishouji.wang/api/studio-v2/' + path, {
  headers: { 'content-type':'application/json', origin:'https://suishouji.wang' },
  method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
}), env, {});
const res = await invoke('workflow-summary?limit=20');
assert.equal(res.status, 200);
const buf = await res.text();
const data = JSON.parse(buf);
assert.ok(Buffer.byteLength(buf) < 60000 && data.projects.length === 20);
assert.equal(data.totals.projects, lite.projects.length);
const item = await invoke('workflow-summary?projectId=' + projectId);
const sample = await item.json();
assert.equal(item.status, 200);
assert.equal(sample.projects[0].routeStatus, 'unrouted_legacy');
assert.equal(sample.detail.gate.passed, false);
assert.equal(sample.detail.case25.sourceBgmBpm, null);
assert.equal((await invoke('workflow-summary?projectId=unknown')).status, 404);
assert.equal((await invoke('workflow-catalog')).status, 200);
assert.equal((await invoke('workflow-confirm', { projectId, routeRevision:'fake' })).status, 401);
const forged = { id:'workflow-test-v1', status:'completed', finalDriveId:'v1', revisionVersion:'v2', recut:{ passed:true } };
const matrix = [
  ['sync', { project: forged }],
  ['sync', { mode:'full', projects:[forged] }],
  ['sync', { project:{ ...forged, id:projectId, finalDriveId:'v1-other' } }],
  ['sync', { project:{ ...detail.project, previewDriveId:'other-preview', previewVideoUrl:'/api/media/gdrive-stream/other-preview', cloudSync: { ...detail.project.cloudSync, previewDriveId:'other-preview', previewStreamUrl:'/api/media/gdrive-stream/other-preview' } } }],
  ['sync', { project:{ ...detail.project, submitFinalReview:true } }],
  ['upload-merge', { projectId:'workflow-test-v1', driveId:'v1', revisionVersion:'v1' }],
  ['upload-merge', { projectId, driveId:'v1-other', revisionVersion:'v2' }],
  [`projects/${projectId}/review`, { rating:5 }],
  [`projects/${projectId}/review`, { rating:2, reviewIntent:'final', revisionVersion:'v1' }],
];
for (const [path, payload] of matrix) {
  const response = await invoke(path, payload);
  assert.equal(response.status, 409, path + ' · ' + await response.clone().text());
  assert.equal((await response.json()).error, 'WORKFLOW_RECUT_REQUIRED');
}
assert.equal(writes.length, 0);
const comments = await invoke(`projects/${projectId}/review`, { rating:2, comment:'[00:06] 测试时间码' });
assert.equal(comments.status, 200);
assert.equal((await comments.json()).project.reviewNote, '[00:06] 测试时间码');
assert.equal((await invoke('state?lite=1')).status, 200);
assert.equal((await invoke('project/' + projectId)).status, 200);
const v1 = detail.project.finalVideoUrl;
const v2 = '/api/media/gdrive-stream/workflow_test_recut_v2';
const v2Preview = '/api/media/gdrive-stream/workflow_test_recut_v2_preview';
const readAt = '2026-12-22T12:16:20.036Z';
const recut = {
  projectId, tableId:'tblVdabKdArweOpW', readAt, version:'v2',
  shotRows:['visual','audioRhythm','socialHook'].map((dimension, i) => ({
    projectId, version:'v2', recordId:'test_record_' + i, shotNo:'S0' + (i + 1), dimension,
    difference:'隔离测试差异', rewrite:'隔离测试改写',
  })),
  comparison:{v1,v2,v2Preview,timecode:'00:06.0',verifiedAt:readAt},
};
entries.set('studio_v2_workflow_verified_v1', { [projectId]:{ projectId, recut } });
const findSelected = () => entries.get('studio_v2_state_v1').projects.find(project => project.id === projectId);
const gateDetails = async () => (await (await invoke('workflow-summary?projectId=' + projectId)).json()).detail.gate;
const preUploadGate = await gateDetails();
assert.equal(preUploadGate.passed, false);
assert.equal(preUploadGate.comparison.v2, v2);
assert.equal((await invoke(`projects/${projectId}/review`, { rating:5 })).status, 409);
const current = findSelected();
const replacement = { ...current, finalDriveId:'workflow_test_recut_v2', finalVideoUrl:v2,
  mergedClips:[{ driveId:'workflow_test_recut_v2', streamUrl:v2 }],
  revisionVersion:'v2', cloudSync:{ ...current.cloudSync, finalDriveId:'workflow_test_recut_v2', finalStreamUrl:v2 } };
const stalePreview = await invoke('sync', { project:replacement });
assert.equal(stalePreview.status, 409);
assert.equal((await stalePreview.json()).error, 'WORKFLOW_RECUT_MEDIA_MISMATCH');
replacement.previewDriveId = 'workflow_test_recut_v2_preview';
replacement.previewVideoUrl = v2Preview;
replacement.previewStreamUrl = v2Preview;
replacement.cloudSync.previewDriveId = replacement.previewDriveId;
replacement.cloudSync.previewStreamUrl = v2Preview;
assert.equal((await invoke('sync', { project:replacement })).status, 200);
assert.equal((await gateDetails()).passed, true);
assert.equal((await invoke(`projects/${projectId}/review`, { rating:5 })).status, 200);
console.log(JSON.stringify({
  projects: lite.projects.length, summaryBytes: Buffer.byteLength(buf), details: true, blockedPaths: matrix.length,
  stateLite: 200, oldDetail: 200, historicalTimecodeFeedback: 200,
  attestedV1StillLocked:true, attestedV2WithOldPreviewBlocked:true, attestedV2NowOpen:true,
}));
