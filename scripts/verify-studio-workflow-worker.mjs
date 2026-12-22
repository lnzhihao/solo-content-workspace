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
console.log(JSON.stringify({
  projects: lite.projects.length, summaryBytes: Buffer.byteLength(buf), details: true, blockedPaths: matrix.length,
  stateLite: 200, oldDetail: 200, historicalTimecodeFeedback: 200,
}));
