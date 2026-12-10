import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';

const source = (await readFile(new URL('../src/server/worker-template.mjs', import.meta.url), 'utf8')).replace('__ASSET_MAP__', '{}');
const worker = (await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)).default;

function createSqliteD1() {
  const db = new DatabaseSync(':memory:');
  return {
    prepare(sql) {
      let values = [];
      return {
        bind(...parameters) { values = parameters; return this; },
        async first() { return db.prepare(sql).get(...values) || null; },
        async all() { return { results: db.prepare(sql).all(...values) }; },
        async run() { return { meta: { changes: db.prepare(sql).run(...values).changes } }; }
      };
    },
    async batch(statements) {
      db.exec('BEGIN');
      try {
        const res = [];
        for (const s of statements) res.push(await s.run());
        db.exec('COMMIT');
        return res;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }
  };
}

const WORKSPACE_ID = '12345678-1234-4123-8123-123456789abc';
const ORIGIN = 'https://preview.example';

test('canvas projects CRUD, gate enforcement, ordering, and auth', async () => {
  const env = { DB: createSqliteD1() };

  // Empty initial GET
  const emptyRes = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), env);
  assert.equal(emptyRes.status, 200);
  assert.deepEqual(await emptyRes.json(), { projects: [] });

  // Unauthorized POST rejected
  const unauthRes = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ title: 'Test', nodes: [], edges: [] })
  }), env);
  assert.equal(unauthRes.status, 401);

  // Server enforces scriptApproved -> imagesApproved -> videoReady gate hierarchy
  const gatedRes = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      id: 'cp-20261208-test1',
      title: 'BD01 样板流程',
      workDate: '2026-12-08',
      groupName: 'Google Flow 样板',
      stage: 'image',
      gates: { scriptApproved: false, imagesApproved: true, videoReady: true },
      nodes: [{ id: 'n1', kind: 'script', title: '文案', status: '待定稿', x: 100, y: 80 }],
      edges: []
    })
  }), env);
  assert.equal(gatedRes.status, 200);
  const gatedData = await gatedRes.json();
  assert.equal(gatedData.project.gates.scriptApproved, false);
  assert.equal(gatedData.project.gates.imagesApproved, false);
  assert.equal(gatedData.project.gates.videoReady, false);

  // Upsert updated coordinates & approved gates
  const updateRes = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      id: 'cp-20261208-test1',
      title: 'BD01 样板流程（全通）',
      workDate: '2026-12-08',
      groupName: 'Google Flow 样板',
      stage: 'done',
      status: '已出片',
      linkedVideoId: 'vid-20261208-04',
      gates: { scriptApproved: true, imagesApproved: true, videoReady: true },
      nodes: [
        { id: 'n1', kind: 'script', title: '文案', status: '已定稿', x: 374, y: 60 },
        { id: 'n2', kind: 'image', title: '首帧', status: '已定稿', x: 704, y: 36, driveId: '1ABCDEFGH123456789' }
      ],
      edges: [{ id: 'e1', from: 'n1', to: 'n2' }]
    })
  }), env);
  assert.equal(updateRes.status, 200);
  const updated = await updateRes.json();
  assert.equal(updated.project.gates.videoReady, true);
  assert.equal(updated.project.linkedVideoId, 'vid-20261208-04');
  assert.equal(updated.project.nodes[1].x, 704);

  // Insert an older project and verify sorting (workDate DESC)
  await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      id: 'cp-20261207-older',
      title: '旧日期流程',
      workDate: '2026-12-07',
      nodes: [],
      edges: []
    })
  }), env);

  const listRes = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), env);
  const listData = await listRes.json();
  assert.equal(listData.projects.length, 2);
  assert.equal(listData.projects[0].id, 'cp-20261208-test1');
  assert.equal(listData.projects[1].id, 'cp-20261207-older');

  // Delete project
  const delRes = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects/cp-20261207-older`, {
    method: 'DELETE',
    headers: { 'x-workspace-id': WORKSPACE_ID, origin: ORIGIN }
  }), env);
  assert.equal(delRes.status, 200);

  const afterDel = await (await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), env)).json();
  assert.equal(afterDel.projects.length, 1);
});

test('built worker bundles video-canvas.js, video-canvas.css, and mounts before video-preview.js', async () => {
  const { default: builtWorker } = await import(`../build/online-worker.mjs?canvas=${Date.now()}`);
  const jsRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/video-canvas.js`), {});
  assert.equal(jsRes.status, 200);
  const jsText = await jsRes.text();
  assert.ok(jsText.includes('VideoCanvas'));
  assert.ok(jsText.includes('/api/canvas/projects'));
  assert.ok(jsText.includes('vc-pick-bgm-btn'));
  assert.ok(jsText.includes('vc-pick-voice-btn'));

  const cssRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/video-canvas.css`), {});
  assert.equal(cssRes.status, 200);
  const cssText = await cssRes.text();
  assert.ok(cssText.includes('.vc-viewport'));
  assert.ok(cssText.includes('.vc-node'));

  const html = await (await builtWorker.fetch(new Request(`${ORIGIN}/ip/index.html`), {})).text();
  assert.ok(html.includes('href="app-bundle.css"'));
  assert.ok(html.includes('src="app-bundle.js"'));

  const bundleCssRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/app-bundle.css`), {});
  assert.equal(bundleCssRes.status, 200);
  const bundleCssText = await bundleCssRes.text();
  assert.ok(bundleCssText.includes('.vc-viewport'));
  assert.ok(bundleCssText.includes('.vc-node'));

  const bundleJsRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/app-bundle.js`), {});
  assert.equal(bundleJsRes.status, 200);
  const bundleJsText = await bundleJsRes.text();
  const canvasPos = bundleJsText.indexOf('globalThis.VideoCanvas = {');
  const previewPos = bundleJsText.indexOf("document.getElementById('video-preview')");
  assert.ok(canvasPos !== -1);
  assert.ok(previewPos !== -1);
  assert.ok(canvasPos < previewPos);
});

test('canvas projects ?summary=1 slims heavy fields and GET /projects/:id returns full project', async () => {
  const env = { DB: createSqliteD1() };
  const saveRes = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: ORIGIN,
      'x-workspace-id': WORKSPACE_ID
    },
    body: JSON.stringify({
      id: 'cp-summary-test',
      title: '摘要瘦身测试项目',
      workDate: '2026-12-10',
      nodes: [{ id: 'n1', step: 'script', title: '脚本', x: 10, y: 10 }],
      edges: [{ id: 'e1', from: 'n1', to: 'n2' }],
      scriptTable: [{ sec: '0-3s', vo: '第一句口播' }, { sec: '3-6s', vo: '第二句口播' }],
      secondTimeline: [{ sec: 1, track: 'VO' }]
    })
  }), env);
  assert.equal(saveRes.status, 200);

  const sumRes = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects?summary=1`), env);
  assert.equal(sumRes.status, 200);
  const sumJson = await sumRes.json();
  assert.equal(sumJson.summary, true);
  assert.equal(sumJson.projects.length, 1);
  const item = sumJson.projects[0];
  assert.equal(item._summary, true);
  assert.equal(item.scriptTableCount, 2);
  assert.equal(item.nodesCount, 1);
  assert.equal(item.edgesCount, 1);
  assert.equal(item.scriptTable, undefined);
  assert.equal(item.nodes, undefined);

  const detailRes = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects/cp-summary-test`), env);
  assert.equal(detailRes.status, 200);
  const detailJson = await detailRes.json();
  assert.equal(detailJson.ok, true);
  assert.equal(detailJson.project.scriptTable.length, 2);
  assert.equal(detailJson.project.nodes.length, 1);
});
