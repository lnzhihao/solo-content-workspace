import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizeWhiteboxContract, whiteboxBindingIssues } from '../src/whitebox/contract.mjs';
import { validateWhiteboxProject, whiteboxArchiveDuration, whiteboxArchiveReasons, whiteboxDigest } from '../src/whitebox/project.mjs';
import { probeWhiteboxFile, stripWhiteboxShot, whiteboxCliProject } from '../scripts/whitebox-studio.mjs';
import { runStudioV2IngestOne } from '../scripts/upload-studio-v2.mjs';
import { makeWhiteboxWorker, whiteboxFixture } from '../test-fixtures/whitebox/isolated.mjs';

const exec = promisify(execFile);
const builtIn = JSON.parse(await readFile(new URL('../src/whitebox/product-lines.json', import.meta.url)));
const candidate = process.env.WHITEBOX_CANDIDATE_MODULE;
const check = (fixture, overrides = {}) => validateWhiteboxProject(fixture.project, {
  evidence: fixture.evidence, acceptance: fixture.acceptance, digest: fixture.dossierDigest, ...overrides,
});
const has = (report, code) => report.missing.some(row => row.code === code);

test('业务线显示灵桥，并从确有的对标直链回填来源', () => {
  assert.equal(builtIn.lingqiao.label, '灵桥');
  const url = 'https://www.example.org/reference/8';
  const nested = normalizeWhiteboxContract({ businessLine: 'personal_ip', step1_benchmarkAndScript: { benchmarkUrlOrRef: url } }, builtIn);
  assert.equal(nested.dossier.benchmark.source, 'example.org');
  const explicit = normalizeWhiteboxContract({ businessLine: 'personal_ip', benchmark: { url, source: '原始来源' } }, builtIn);
  assert.equal(explicit.dossier.benchmark.source, '原始来源');
});

test('历史时长提示与签字摘要共用逐片可信实测值，申报值不作为证据', () => {
  const project = { id: 'xisha-ip-flow-01-real', status: 'completed', qa: { durationSec: 27.05 } };
  assert.equal(whiteboxArchiveDuration(project), null);
  const evidence = { historicalDuration: { seconds: 28.8, method: 'independent-qa' } };
  assert.equal(whiteboxArchiveDuration(project, evidence), 28.8);
  assert.ok(whiteboxArchiveReasons(project, evidence).some(row => row.label.includes('28.80 秒')));
});

test('可信媒体 15.0 秒通过，超限与时长冒报单独拦截', async () => {
  const f = await whiteboxFixture();
  assert.equal(check(f).ok, true);
  assert.deepEqual(whiteboxBindingIssues(f.project, builtIn, f.assets), []);
  const oversized = await whiteboxFixture({ duration: 15.001 });
  assert.ok(has(check(oversized), 'DURATION_LIMIT'));
  oversized.project.qa.durationSec = 14.4;
  assert.ok(has(check(oversized), 'DURATION_MISMATCH'));
  f.evidence.media[0].audioStreams = 1;
  assert.ok(has(check(f), 'ZERO_AUDIO_PROOF_REQUIRED'));
  assert.ok(!check(f).googleAudioStripped);
});

test('候选原声、客户端声称剥离和假签字均不提供可信证据', async () => {
  const f = await whiteboxFixture();
  const shot = f.project.whitebox.shots[0].versions[0];
  shot.model = 'Veo 3.1';
  shot.candidates = [shot.url, shot.url, shot.url, '/__whitebox_media/raw.mp4'].map(url => ({ url }));
  shot.selectedCandidateIndex = 0;
  f.dossierDigest = await whiteboxDigest(f.project.whitebox);
  f.evidence.dossierDigest = f.dossierDigest;
  f.acceptance.dossierDigest = f.dossierDigest;
  assert.ok(check(f).missing.some(row => row.path.endsWith('.candidates.3')));
  assert.ok(has(check(f, { evidence: null, acceptance: null }), 'ACCEPTANCE_REQUIRED'));
  f.acceptance.events.push({ ...f.acceptance.events[0], recordId: 'fixture-rejected', status: 'rejected' });
  assert.equal(check(f).qaGateStatus.step1, 'rejected');
});

test('配置业务线、旧字段映射、跨线和老板私有资产拒绝', async () => {
  const registry = { ...builtIn, additional_line: { product_code: 'personal', label: '隔离扩展线' } };
  const mapped = normalizeWhiteboxContract({
    businessLine: 'personal_ip', durationHardGate: { durationSec: 10, maxAllowedSec: 15 }, googleNativeAudioStripped: true,
    step5_finalDeliveryAndFeishu: { feishuWhiteboxDocUrl: 'https://example.feishu.cn/docx/one', qaGate: { stepStatuses: { step1: 'pass' } } },
    qaGateStatus: { step1: 'passed' }, step4_audioEngineering: { stems: { voStemUrl: null } },
  }, registry);
  assert.equal(mapped.dossier.businessLine, 'personal_ip');
  assert.equal(mapped.dossier.product_code, 'personal');
  assert.equal(mapped.dossier.audio.stems.voStemUrl, null);
  assert.equal(mapped.dossier.googleAudioStripped, undefined);
  assert.equal(mapped.conflicts.length, 0);
  const conflict = normalizeWhiteboxContract({ businessLine: 'aipi', product_code: 'personal', maxDurationSec: 20,
    googleAudioStripped: false, googleNativeAudioStripped: true }, registry);
  assert.equal(conflict.conflicts.length, 3);
  const f = await whiteboxFixture({ line: 'additional_line', product: 'personal' });
  const preflight = await whiteboxCliProject(f.project, { registry, evidence: f.evidence, acceptance: f.acceptance,
    assets: f.assets, auth: { write: ['aipi'] } });
  assert.ok(has(preflight.gate, 'WHITEBOX_SCOPE_DENIED'));
  assert.ok(has({ missing: whiteboxBindingIssues(f.project, registry,
    { ...f.assets, assets: { ...f.assets.assets, shot: { ...f.assets.assets.shot, ownerAsset: true } } }) }, 'OWNER_ASSET_BLOCKED'));
  assert.ok(has({ missing: whiteboxBindingIssues(f.project, registry,
    { ...f.assets, assets: { ...f.assets.assets, shot: { ...f.assets.assets.shot, businessLine: 'aipi' } } }) }, 'CROSS_LINE_REFERENCE'));
});

const strippingTool = join(homedir(), '.gemini/config/skills/video-1to1-iteration-engine/scripts/strip_flow_audio.py');
test('实际 ffmpeg -an 对带音轨样本剥离，源文件保持原样并能幂等复核', { skip: !existsSync(strippingTool) }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'whitebox-test-'));
  try {
    const raw = join(dir, 'test.mp4');
    const out = join(dir, 'clean.mp4');
    await exec('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=160x96:r=25',
      '-f', 'lavfi', '-i', 'anullsrc', '-t', '1', '-c:v', 'libx264', '-c:a', 'aac', raw]);
    const before = await probeWhiteboxFile(raw);
    assert.equal(before.audioStreams, 1);
    const first = await stripWhiteboxShot(raw, out);
    const second = await stripWhiteboxShot(raw, out);
    assert.equal(first.audioStreams, 0);
    assert.equal(second.sha256, first.sha256);
    assert.equal((await probeWhiteboxFile(raw)).sha256, before.sha256);
    for (const [seconds, passed] of [[15, true], [15.04, false]]) {
      const boundary = join(dir, `${seconds}.mp4`);
      await exec('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=160x96:r=25',
        '-t', String(seconds), '-c:v', 'libx264', '-an', boundary]);
      const measured = await probeWhiteboxFile(boundary);
      assert.equal(measured.durationSec, seconds);
      assert.equal(measured.durationSec <= 15, passed);
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('上传 CLI 发现 v217 不支持预检时不发送写请求', async () => {
  const reads = [];
  const f = await whiteboxFixture();
  await assert.rejects(runStudioV2IngestOne({
    base: 'https://suishouji.wang', whiteboxPreflight: true, dryRun: true, token: 'isolated-test-token',
    projectId: f.project.id, videoDriveId: 'isolated-fixture-media', businessLine: 'aipi', productCode: 'aipi', whitebox: f.project.whitebox,
  }, { fetchImpl: async (url, options) => {
    reads.push([new URL(url).pathname, options.method || 'GET']);
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  } }), /尚未启用只读白盒预检/);
  assert.deepEqual(reads, [['/api/studio-v2/whitebox-lines', 'GET']]);
});

test('正式基线候选 API 隔离、历史停播、草稿写入与成片门禁', { skip: !candidate }, async () => {
  const testLine = { additional_line: { product_code: 'personal', label: '隔离扩展线' } };
  const aipi = await whiteboxFixture({ id: 'aipi_fixture' });
  const personal = await whiteboxFixture({ id: 'personal_fixture', line: 'personal_ip', product: 'personal' });
  const extra = await whiteboxFixture({ id: 'extra_fixture', line: 'additional_line', product: 'personal' });
  const old = { id: 'xisha-ip-flow-01-real', title: '隔离历史数据样例', finalVideoUrl: 'https://example.invalid/unsafe.mp4' };
  const runner = await makeWhiteboxWorker(candidate, {
    projects: [aipi.project, personal.project, extra.project, old], lines: testLine,
    media: { aipi_fixture: aipi.evidence },
    acceptance: { aipi_fixture: aipi.acceptance }, assets: aipi.assets,
    permissions: { read: ['aipi', 'personal_ip', 'additional_line'], write: ['aipi', 'additional_line'], historical: true },
  });
  const api = '/api/studio-v2/';
  const req = (path, options) => runner.fetch(api + path, options);
  assert.equal((await (await req('whitebox-lines')).json()).lines.find(line => line.businessLine === 'additional_line').label, '隔离扩展线');
  const aipiList = (await (await req('state?lite=1&product_code=aipi')).json()).projects;
  assert.deepEqual(aipiList.map(project => project.id), ['aipi_fixture']);
  assert.ok(aipiList.every(project => project.whiteboxPlayback === 'verified'));
  assert.equal((await req('project/personal_fixture?product_code=aipi')).status, 404);
  assert.equal((await req('whitebox?project=personal_fixture&product_code=aipi')).status, 404);
  assert.equal((await req('workflow-summary?projectId=personal_fixture&product_code=aipi')).status, 404);
  assert.equal((await req('project/extra_fixture?businessLine=additional_line&product_code=personal')).status, 200);
  assert.equal((await req('project/personal_fixture?businessLine=additional_line&product_code=personal')).status, 404);
  const archive = (await (await req('project/' + old.id)).json()).project;
  assert.equal(archive.whiteboxPlayback, 'archive');
  assert.equal(archive.finalVideoUrl, '');
  assert.equal((await req('project/' + old.id + '?product_code=aipi')).status, 404);
  assert.equal((await req('whitebox?project=aipi_fixture', { auth: false })).status, 401);
  const valid = (await (await req('whitebox?project=aipi_fixture&product_code=aipi')).json());
  assert.equal(valid.durationSec, 15);
  assert.equal(valid.googleAudioStripped, true);
  assert.equal(valid.dossier.audio.stems.voStemUrl, null);
  assert.equal(valid.signatures.length, 5);
  const privateStem = valid.dossier.audio.stems.bgmStemUrl;
  assert.match(privateStem, /^\/api\/studio-v2\/whitebox-media\?/);
  assert.equal((await runner.fetch(privateStem + '&product_code=personal')).status, 404);
  assert.equal((await runner.fetch(privateStem, { auth: false })).status, 401);
  const raw = { ...aipi.project, id: 'draft_fixture', whitebox: { ...aipi.project.whitebox, taskId: undefined, feishuUrl: undefined, feishuWhiteboxDocUrl: undefined, googleAudioStripped: true } };
  const denied = await req('sync?product_code=aipi', { body: { project: raw } });
  assert.equal(denied.status, 400);
  assert.ok(has(await denied.json(), 'MEDIA_PROOF_REQUIRED'));
  const drafted = await req('sync?product_code=aipi', { body: { project: { ...raw, status: 'draft_incomplete', draftOnly: true } } });
  assert.equal(drafted.status, 200);
  assert.equal((await drafted.json()).drafts[0].status, 'draft_incomplete');
  const promote = await req('sync?product_code=aipi', { body: { project: { id: raw.id, status: 'completed' } } });
  assert.equal(promote.status, 400);
  const upload = await req('upload-merge?product_code=aipi', { body: {
    projectId: raw.id, videoDriveId: 'test_nonexistent_media', durationSec: 14, aspectRatio: '9:16',
    product_code: 'aipi', businessLine: 'aipi',
  } });
  assert.equal(upload.status, 400);
  assert.ok((await upload.json()).missing.length);
});

test('灵桥公开投影的清单、资产、签字、业务线和访客写入彼此隔离', { skip: !candidate }, async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { randomUUID } = await import('node:crypto');
  const sql = new DatabaseSync(':memory:');
  sql.exec(await readFile(new URL('../src/whitebox/migrations/001-lingqiao-interactions.sql', import.meta.url), 'utf8'));
  const db = { prepare: text => ({ bind: (...args) => ({
    first: async () => sql.prepare(text).get(...args), run: async () => sql.prepare(text).run(...args),
  }) }) };
  const source = await whiteboxFixture({ id: 'published_draft', line: 'personal_ip', product: 'personal' });
  const draft = { ...source.project, title: '内部标题不作为公开来源', status: 'draft_incomplete' };
  const archive = { id: 'registered_archive', title: '内部归档名', finalVideoUrl: 'https://example.invalid/old-video' };
  const hidden = { ...draft, id: 'hidden_draft' };
  const sheet = '/__whitebox_media/stored-sheet.png';
  draft.whitebox.benchmark.contactSheet = sheet;
  draft.whitebox.steps[0].text = '真实拆解\nCookie=unauthorized-value';
  const digest = await whiteboxDigest(draft.whitebox);
  const inputs = { projects: [draft, archive, hidden], db, historicalProjects: { [archive.id]: { projectId: archive.id } },
    assets: { assets: { sheet: { businessLine: 'personal_ip', product_code: 'personal', projectId: draft.id, url: sheet } } },
    privateMedia: { getWithMetadata: async () => ({ value: new Uint8Array([1, 2, 3, 4]).buffer, metadata: { mime: 'image/png' } }) },
    publicIndex: { lines: ['personal_ip', 'aipi'], archives: { [archive.id]: { projectId: archive.id, title: '可复核归档' } },
      drafts: { [draft.id]: { projectId: draft.id, businessLine: 'personal_ip', product_code: 'personal', title: '可读草稿',
        dossierDigest: digest, assets: { 'contact-sheet': sheet }, interactions: true } } },
  };
  const runner = await makeWhiteboxWorker(candidate, inputs);
  const request = (path, options) => runner.fetch('/api/lingqiao/v5/' + path, { auth: false, ...options });
  const root = await runner.fetch('/', { auth: false });
  assert.match(await root.text(), /随手记 Studio/);
  assert.equal(root.headers.get('x-robots-tag'), 'noindex, nofollow');
  const work = await runner.fetch('https://work.suishouji.wang/studio?tab=workflow', { auth: false });
  assert.equal(work.status, 200);
  assert.equal(work.headers.has('location'), false);
  assert.equal(work.headers.has('set-cookie'), false);
  const projectList = await (await request('projects')).json();
  assert.deepEqual(projectList.projects.map(row => row.title), ['可读草稿', '可复核归档']);
  assert.deepEqual((await (await request('projects?businessLine=aipi')).json()).projects, []);
  assert.equal((await request('detail?project=' + hidden.id)).status, 404);
  const detail = await (await request('detail?project=' + draft.id)).json();
  assert.ok(!JSON.stringify(detail).includes('unauthorized-value'));
  assert.ok(!JSON.stringify(detail).includes('stored-sheet.png'));
  assert.equal(detail.dossier.benchmark.contactSheet, '/api/lingqiao/v5/media?project=published_draft&asset=contact-sheet');
  const range = await runner.fetch(detail.dossier.benchmark.contactSheet, { auth: false, headers: { Range: 'bytes=0-1' } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('content-range'), 'bytes 0-1/4');
  assert.equal((await request('media?project=' + archive.id + '&asset=contact-sheet')).status, 404);
  assert.equal((await runner.fetch('/api/consumption/summary', { auth: false })).status, 404);
  assert.equal((await runner.fetch('/api/studio-v2/sync', { auth: false, body: { project: draft } })).status, 404);

  const id = randomUUID();
  const body = { id, project: draft.id, action: 'decision', decision: 'pass', text: '访客测试' };
  assert.equal((await request('interactions', { body, headers: { origin: 'https://example.invalid' } })).status, 403);
  const submissions = await Promise.all([request('interactions', { body }), request('interactions', { body })]);
  assert.ok(submissions.every(result => result.ok));
  assert.equal(sql.prepare('SELECT COUNT(*) AS total FROM lingqiao_v5_interactions').get().total, 1);
  assert.equal((await request('interactions', { body: { ...body, decision: 'return' } })).status, 409);
  const receipt = await (await request('interactions?id=' + id + '&project=' + draft.id)).json();
  assert.equal(receipt.actor, '未具名访客');
  assert.equal(receipt.payload.decision, 'pass');
  assert.equal((await request('interactions', { body: { action: 'note', id: randomUUID(), project: draft.id, timeSec: 15.01, text: '越界' } })).status, 422);
  assert.equal((await request('interactions', { body: { action: 'publication-check', id: randomUUID(), project: draft.id } })).status, 422);
  assert.equal(runner.store.get('studio_v2_state_v1').projects[0].status, 'draft_incomplete');
  sql.close();
});
