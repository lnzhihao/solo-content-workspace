import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizeWhiteboxContract, whiteboxBindingIssues } from '../src/whitebox/contract.mjs';
import { validateWhiteboxProject, whiteboxArchiveDuration, whiteboxArchiveReasons, whiteboxDigest } from '../src/whitebox/project.mjs';
import { parseWhiteboxR128, probeWhiteboxFile, probeWhiteboxMix, stripWhiteboxShot, whiteboxCliProject } from '../scripts/whitebox-studio.mjs';
import { runStudioV2IngestOne } from '../scripts/upload-studio-v2.mjs';
import { makeWhiteboxWorker, whiteboxFixture, whiteboxStoredFixture } from '../test-fixtures/whitebox/isolated.mjs';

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

test('EBU R128 全段摘要覆盖边界、两侧、静音、旧证据和多个摘要', async () => {
  const f = await whiteboxFixture({ duration: 10 });
  const master = f.evidence.media.find(row => row.url === f.project.finalVideoUrl);
  for (const value of [-14.8, -14.5]) {
    master.loudness.integratedLufs = value;
    assert.ok(check(f).ok, String(value));
  }
  for (const value of [-14.81, -14.49, -70, null]) {
    master.loudness.integratedLufs = value;
    assert.ok(has(check(f), 'MASTER_PROOF_REQUIRED'), String(value));
  }
  master.loudness.integratedLufs = -14.6;
  master.loudness.durationSec = 4;
  assert.ok(has(check(f), 'MASTER_PROOF_REQUIRED'));
  master.loudness = undefined;
  master.lufs = -14.6;
  master.dbtp = -1.4;
  assert.ok(has(check(f), 'MASTER_PROOF_REQUIRED'));
  const summary = (lufs, peak) => 'Summary:\n Integrated loudness:\n I: ' + lufs + ' LUFS\n True peak:\n Peak: ' + peak + ' dBFS\n';
  assert.deepEqual(parseWhiteboxR128('frame I: -40 LUFS\n' + summary(-14.9, -1.9) + summary(-14.6, -1.4)),
    { integratedLufs: -14.6, truePeakDbtp: -1.4 });
  assert.equal(parseWhiteboxR128(summary(-70, '-inf')), null);
  assert.equal(parseWhiteboxR128(summary(-14.6, -1.4) + 'Summary:\n truncation'), null);
  assert.equal(parseWhiteboxR128('frame I: -14.6 LUFS'), null);
  const dir = await mkdtemp(join(tmpdir(), 'whitebox-r128-'));
  try {
    const silent = join(dir, 'silence.wav');
    await exec('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc', '-t', '1', silent]);
    assert.equal((await probeWhiteboxMix(silent)).loudness, null);
  } finally { await rm(dir, { recursive: true, force: true }); }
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

test('公开待审依赖同线白名单、当前修订、成片摘要和五关服务端证据', { skip: !candidate }, async () => {
  const fixture = await whiteboxStoredFixture({ id: 'isolated_verified', line: 'personal_ip', product: 'personal', duration: 10 });
  const { project, evidence, acceptance, assets, grant } = fixture;
  const mediaBytes = Uint8Array.of(0, 1, 2, 3, 4);
  grant.finalSha256 = evidence.media.find(probe => probe.url === project.finalVideoUrl).sha256 =
    createHash('sha256').update(mediaBytes).digest('hex');
  const archives = Array.from({ length: 69 }, (_, i) => ({ id: 'archived-' + i, title: '历史留档', finalVideoUrl: 'https://example.invalid/raw.mp4' }));
  const historicIndex = Object.fromEntries(archives.map(row => [row.id, { projectId: row.id, title: '历史归档' }]));
  const config = { lines: ['personal_ip', 'lingqiao'], archives: historicIndex, reviews: { [project.id]: grant } };
  const storage = new Map([
    ['isolated_verified-final', { value: mediaBytes.buffer, metadata: { mime: 'video/mp4' } }],
    ['isolated_verified-cover', { value: Uint8Array.of(5).buffer, metadata: { mime: 'image/png' } }],
    ['isolated_verified-v1', { value: Uint8Array.of(5).buffer, metadata: { mime: 'video/mp4' } }],
  ]);
  const runner = await makeWhiteboxWorker(candidate, { projects: [project, ...archives], assets, media: { [project.id]: evidence },
    acceptance: { [project.id]: acceptance }, publicIndex: config, historicalProjects: historicIndex,
    privateMedia: { getWithMetadata: async key => storage.get(key) || {} } });
  const read = (path, options) => runner.fetch(path.startsWith('/') ? path : '/api/lingqiao/v5/' + path, { auth: false, ...options });
  const list = async () => (await read('projects')).json();
  const detail = 'detail?project=' + project.id;
  const { projects, counts } = await list();
  assert.deepEqual(counts, { verified: 1, draft: 0, archive: 69 });
  assert.equal(projects[0].whiteboxPlayback, 'verified');
  assert.equal(projects[0].durationSec, 10);
  const item = await (await read(detail)).json();
  assert.equal(item.status, 'review_ready');
  assert.equal(item.googleAudioStripped, true);
  assert.equal(item.signatures.length, 5);
  assert.equal(item.dossier.versions.at(-1).url, item.finalUrl);
  assert.equal(item.dossier.audio.stems.voStemUrl, null);
  assert.ok(item.dossier.audio.stems.finalMixUrl);
  assert.ok(!JSON.stringify(item).includes('/__whitebox_media/'));
  const range = await read(item.finalUrl, { headers: { Range: 'bytes=1-2' } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('content-range'), 'bytes 1-2/5');
  assert.equal(range.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.deepEqual(new Uint8Array(await range.arrayBuffer()), Uint8Array.of(1, 2));
  assert.equal((await read(item.coverUrl)).headers.get('content-type'), 'image/png');
  assert.equal((await read(item.dossier.versions[0].url)).status, 404, '边缘存储中的版本字节必须与探测摘要一致');
  const finalProbe = evidence.media.find(probe => probe.url === project.finalVideoUrl);
  const pieces = [mediaBytes.slice(0, 2), mediaBytes.slice(2)];
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const manifest = new TextEncoder().encode(JSON.stringify({ sha256: finalProbe.sha256,
    parts: pieces.map(bytes => ({ size: bytes.length, sha256: hash(bytes) })) }));
  finalProbe.manifestSha256 = hash(manifest);
  storage.set('isolated_verified-final', { value: manifest.buffer, metadata: { mime: 'video/mp4', segmented: true } });
  pieces.forEach((bytes, i) => storage.set('isolated_verified-final.part-' + i, { value: bytes.buffer }));
  const across = await read(item.finalUrl, { headers: { Range: 'bytes=1-3' } });
  assert.equal(across.status, 206);
  assert.equal(across.headers.get('content-range'), 'bytes 1-3/5');
  assert.deepEqual(new Uint8Array(await across.arrayBuffer()), Uint8Array.of(1, 2, 3));
  storage.set('isolated_verified-final.part-0', { value: Uint8Array.of(7, 8).buffer });
  assert.equal((await read(item.finalUrl, { headers: { Range: 'bytes=0-1' } })).status, 404);
  assert.equal((await read(detail + '&businessLine=lingqiao')).status, 404);
  assert.equal((await read(item.finalUrl + '&product_code=aipi')).status, 404);
  assert.equal((await read('media?project=archived-0&asset=final')).status, 404);
  assert.equal((await read('/api/studio-v2/sync', { body: { project } })).status, 404);
  const visit = await read('interactions', { body: { id: randomUUID(), project: project.id, action: 'publication-check' } });
  assert.equal(visit.status, 422);
  assert.equal((await visit.json()).status, 'review_ready');
  assert.deepEqual((await list()).counts, counts);

  for (const [label, target, key, wrong] of [
    ['白名单摘要不符', grant, 'dossierDigest', '9'.repeat(64)],
    ['白名单修订不符', grant, 'revision', 'v1'],
    ['白名单终片摘要不符', grant, 'finalSha256', '9'.repeat(64)],
    ['签字撤销', acceptance, 'events', acceptance.events.slice(0, 4)],
    ['终片跨线', assets.assets['public-final'], 'businessLine', 'lingqiao'],
    ['证据与档案不符', evidence, 'dossierDigest', '9'.repeat(64)],
    ['只存来件状态', project, 'status', 'queued'],
  ]) {
    const before = target[key];
    target[key] = wrong;
    assert.equal((await read(detail)).status, 404, label);
    assert.equal((await read(item.finalUrl)).status, 404, label);
    assert.deepEqual((await list()).counts, { verified: 0, draft: 0, archive: 69 }, label);
    target[key] = before;
  }
  finalProbe.loudness.integratedLufs = -14.99;
  project.status = 'draft_incomplete';
  config.drafts = config.reviews;
  const draft = await (await read(detail)).json();
  assert.deepEqual((await list()).counts, { verified: 0, draft: 1, archive: 69 });
  assert.equal(draft.status, 'draft_incomplete');
  assert.ok(draft.missing.some(row => row.code === 'MASTER_PROOF_REQUIRED'));
  assert.equal((await read(item.finalUrl)).status, 404);
});

test('历史原片精确匹配已登记 ID 和原流，授权正常新片可从服务端证据直接入墙', { skip: !candidate }, async () => {
  const { project, evidence, acceptance, assets, grant } = await whiteboxStoredFixture({ id: 'isolated_new', duration: 10 });
  evidence.publicReview = { ...grant, approved: true };
  const historical = { id: 'existing_legacy', createdAt: '2026-12-22T17:00:00Z', status: 'completed',
    finalVideoUrl: 'https://solostack-workbench.pages.dev/historical.mp4' };
  const proven = { projectId: historical.id, historicalNativeAudio: true,
    historicalPlayback: { kind: 'existing-original', url: historical.finalVideoUrl, durationSec: 28.8, audioStreams: 1 } };
  const duplicate = { ...historical, id: 'arbitrary_newly_created_project' };
  const archives = { [historical.id]: { projectId: historical.id, title: '旧片真实标题' } };
  const runner = await makeWhiteboxWorker(candidate, { projects: [project, historical, duplicate], assets,
    media: { [project.id]: evidence, [historical.id]: proven }, acceptance: { [project.id]: acceptance },
    publicIndex: { restoreArchiveWall: true, archives }, historicalProjects: archives });
  const check = async route => await runner.fetch('/api/lingqiao/v5/' + route, { auth: false });
  const result = await (await check('projects')).json();
  assert.deepEqual(result.counts, { verified: 1, draft: 0, archive: 1 });
  assert.equal(result.restoreArchiveWall, true);
  const archive = await (await check('detail?project=' + historical.id)).json();
  assert.equal(archive.status, 'draft_incomplete');
  assert.equal(archive.workDate, '2026-12-23');
  assert.equal(archive.archivePlayable, true);
  assert.equal(archive.archiveAudioTracks, 1);
  assert.equal(archive.durationSec, 28.8);
  assert.equal(archive.posterVideoUrl, archive.finalUrl);
  assert.equal(result.projects.find(row => row.id === project.id).posterPriority, undefined);
  assert.ok(!JSON.stringify(archive).includes(historical.finalVideoUrl));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async upstream => {
    assert.equal(upstream.url, historical.finalVideoUrl);
    assert.equal(upstream.redirect, 'manual');
    assert.equal(upstream.headers.get('range'), 'bytes=0-1');
    assert.equal(upstream.headers.has('cookie'), false);
    return new Response(Uint8Array.of(7, 8), { status: 206, headers: {
      'content-type': 'video/mp4', 'content-range': 'bytes 0-1/100', 'accept-ranges': 'bytes',
    } });
  };
  try {
    const range = await runner.fetch(archive.finalUrl, { auth: false, headers: { Range: 'bytes=0-1' } });
    assert.equal(range.status, 206);
    assert.equal(range.headers.get('content-range'), 'bytes 0-1/100');
    assert.deepEqual(new Uint8Array(await range.arrayBuffer()), Uint8Array.of(7, 8));
  } finally { globalThis.fetch = originalFetch; }
  assert.equal((await check('detail?project=' + duplicate.id)).status, 404);
  assert.equal((await check('detail?project=' + historical.id + '&product_code=aipi')).status, 404);
  historical.finalVideoUrl = 'https://solostack-workbench.pages.dev/unregistered-replacement.mp4';
  const revoked = await (await check('detail?project=' + historical.id)).json();
  assert.equal(revoked.archivePlayable, false);
  assert.equal(revoked.posterVideoUrl, undefined);
  assert.equal((await check('media?project=' + historical.id + '&asset=original')).status, 404);
  evidence.publicReview.approved = false;
  assert.equal((await check('detail?project=' + project.id)).status, 404);
});

test('封面入口只返回可信源，静态版本与内容摘要对应，旧用量入口返回公开四组', { skip: !candidate }, async () => {
  const { project, evidence, acceptance, assets, grant } = await whiteboxStoredFixture({ id: 'xisha-ip-anime-action-01', duration: 10 });
  evidence.publicReview = { ...grant, approved: true };
  const runner = await makeWhiteboxWorker(candidate, { projects: [project], assets,
    media: { [project.id]: evidence }, acceptance: { [project.id]: acceptance } });
  const read = path => runner.fetch(path, { auth: false });
  const home = await read('/');
  assert.equal(home.headers.get('cache-control'), 'no-store');
  const images = home.headers.get('content-security-policy').split(';').find(part => part.trimStart().startsWith('img-src'));
  assert.match(images, /https:\/\/\*\.douyinpic\.com/);
  assert.ok(!images.trim().split(/\s+/).includes('https:'));
  const text = await home.text();
  const entrypoints = Array.from(text.matchAll(/(?:src|href)="(\/_lingqiao\/v5\/[^"]+\.([a-f0-9]{16})\.(?:css|js))"/g));
  assert.equal(entrypoints.length, 3);
  for (const [, url, digest] of entrypoints) {
    const asset = await read(url);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('cache-control'), /immutable/);
    assert.equal(createHash('sha256').update(await asset.text()).digest('hex').slice(0, 16), digest);
  }
  assert.equal((await read('/_lingqiao/v5/shell.js')).headers.get('cache-control'), 'no-store');
  const result = await (await read('/api/lingqiao/v5/projects')).json();
  assert.equal(result.projects[0].posterPriority, 1);
  assert.match(result.projects[0].posterVideoUrl, /^\/api\/lingqiao\/v5\/media\?/);
  const usage = await read('/api/usage/summary');
  assert.equal(usage.status, 200);
  assert.equal(usage.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal((await usage.json()).groups.length, 4);
  assert.equal((await runner.fetch('/api/usage/summary', { auth: false, body: {} })).status, 405);
});

test('授权上传先预检，再按同一摘要入库并被公开待审即时读回', { skip: !candidate }, async () => {
  const { project, evidence, acceptance, assets, grant } = await whiteboxStoredFixture({
    id: 'isolated_actual_upload', line: 'hicreator', product: 'hicreator', duration: 10,
  });
  const registry = JSON.parse(await readFile(new URL('../src/whitebox/product-lines.json', import.meta.url)));
  const { dossier } = normalizeWhiteboxContract(project.whitebox, registry);
  const digest = await whiteboxDigest(dossier);
  evidence.dossierDigest = acceptance.dossierDigest = digest;
  evidence.publicReview = { ...grant, dossierDigest: digest, approved: true };
  const runner = await makeWhiteboxWorker(candidate, { assets, media: { [project.id]: evidence }, acceptance: { [project.id]: acceptance },
    publicIndex: { lines: ['hicreator'] } });
  const now = '2026-12-24T00:00:00.000Z';
  runner.store.set('studio_v2_workflow_verified_v1', { [project.id]: { projectId: project.id, recut: {
    projectId: project.id, tableId: 'tblVdabKdArweOpW', readAt: now, version: 'v2',
    shotRows: ['visual', 'audioRhythm', 'socialHook'].map(dimension => ({
      projectId: project.id, version: 'v2', recordId: 'fixture-' + dimension, shotNo: 'S01', dimension, difference: '隔离变更', rewrite: '隔离复核',
    })),
    comparison: { v1: dossier.versions[0].url, v2: project.finalVideoUrl, timecode: '00:01', verifiedAt: now },
  } } });
  const path = '/api/studio-v2/upload-merge?product_code=hicreator';
  const state = async () => (await (await runner.fetch('/api/lingqiao/v5/projects?product_code=hicreator', { auth: false })).json()).counts;
  const body = { projectId: project.id, businessLine: project.businessLine, product_code: project.product_code, title: project.title,
    whitebox: project.whitebox, revisionVersion: 'v2', mode: 'single', videoDriveId: 'isolation-only', finalStreamUrl: project.finalVideoUrl,
    clips: [{ driveId: 'isolation-only', streamUrl: project.finalVideoUrl, durationSec: 10 }] };
  const preflight = await runner.fetch(path, { body: { ...body, preflightOnly: true } });
  const preflightData = await preflight.json();
  assert.equal(preflight.status, 200, JSON.stringify(preflightData));
  assert.equal(preflightData.dryRun, true);
  assert.deepEqual(await state(), { verified: 0, draft: 0, archive: 0 });
  const saved = await runner.fetch(path, { body });
  const savedData = await saved.json();
  assert.equal(saved.status, 200, JSON.stringify(savedData));
  assert.equal(savedData.project.id, project.id);
  assert.deepEqual(await state(), { verified: 1, draft: 0, archive: 0 });
  const compat = await runner.fetch(path, { body: {
    projectId: 'isolated_compat_upload', businessLine: project.businessLine, product_code: project.product_code,
    title: '仅限隔离的兼容上传', videoDriveId: 'isolated-legacy-draft', draftOnly: true,
  } });
  assert.equal(compat.status, 200);
  assert.equal((await compat.json()).status, 'draft_incomplete');
  assert.deepEqual(await state(), { verified: 1, draft: 0, archive: 0 });
});

test('probeWhiteboxFile 仅回填真实 ffprobe 采样与位深，不编造有损音频位深', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'whitebox-spec-'));
  try {
    const wav = join(dir, 'stem48k24.wav');
    const aac = join(dir, 'lossy.m4a');
    await exec('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '0.5', '-ac', '2', '-c:a', 'pcm_s24le', wav]);
    await exec('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '0.5', '-ac', '2', '-c:a', 'aac', aac]);
    const wavProbe = await probeWhiteboxFile(wav);
    assert.equal(wavProbe.sampleRateHz, 48000);
    assert.equal(wavProbe.bitDepth, 24);
    assert.equal(wavProbe.channels, 2);
    assert.equal(wavProbe.audioCodec, 'pcm_s24le');
    const aacProbe = await probeWhiteboxFile(aac);
    assert.equal(aacProbe.sampleRateHz, 48000);
    assert.equal(aacProbe.bitDepth, undefined);
    assert.equal(aacProbe.channels, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('对标直链有限白名单、Track 3 可信模式、未知采样不编造与原摘要不变回归', { skip: !candidate }, async () => {
  const mk = async ({ id, line, product, benchUrl, track3Mode, sampleRateHz, bitDepth }) => {
    const f = await whiteboxStoredFixture({ id, line, product, duration: 10 });
    const docUrl = `https://example.feishu.cn/docx/${id}`;
    f.project.whitebox.benchmark.url = benchUrl;
    f.project.whitebox.feishuUrl = docUrl;
    f.project.whitebox.feishuWhiteboxDocUrl = docUrl;
    f.grant.documents = [docUrl];
    f.assets.documents = { [docUrl]: { projectId: id, businessLine: line, product_code: product, url: docUrl } };
    for (const ev of f.acceptance.events) ev.recordUrl = docUrl;
    const pfx = key => `${id}-${key}`;
    f.assets.assets = Object.fromEntries(Object.entries(f.assets.assets).map(([k, v]) => [pfx(k), v]));
    for (const s of f.project.whitebox.shots) {
      for (const kf of s.keyframes) kf.assetId = pfx(kf.assetId);
      for (const v of s.versions) {
        v.assetId = pfx(v.assetId);
        for (const c of v.candidates || []) c.assetId = pfx(c.assetId);
      }
    }
    for (const [k, v] of Object.entries(f.project.whitebox.audio.stemAssetIds || {})) f.project.whitebox.audio.stemAssetIds[k] = pfx(v);
    if (f.project.whitebox.audio.bgm?.assetId) f.project.whitebox.audio.bgm.assetId = pfx(f.project.whitebox.audio.bgm.assetId);
    for (const cue of f.project.whitebox.audio.sfx || []) if (cue.assetId) cue.assetId = pfx(cue.assetId);
    const digestBefore = await whiteboxDigest(f.project.whitebox);
    f.dossierDigest = f.evidence.dossierDigest = f.acceptance.dossierDigest = f.grant.dossierDigest = digestBefore;
    f.evidence.publicReview = { ...f.grant, dossierDigest: digestBefore, approved: true };
    const track3Url = f.project.whitebox.audio.stems.mmaudioBaseStemUrl;
    const finalMixUrl = f.project.whitebox.audio.stems.finalMixUrl;
    for (const row of f.evidence.media) {
      if (row.kind === 'independent-audio') {
        if (sampleRateHz) row.sampleRateHz = sampleRateHz;
        if (bitDepth) row.bitDepth = bitDepth;
        if (row.url === track3Url && track3Mode) row.generationModel = track3Mode;
      }
    }
    assert.equal(await whiteboxDigest(f.project.whitebox), digestBefore, '补充可信 media 规格不得改变白盒签字摘要');
    assert.ok(f.evidence.media.some(r => r.url === finalMixUrl));
    return { ...f, digestBefore };
  };

  const yt = await mk({
    id: 'p1_yt_physical', line: 'hicreator', product: 'hicreator',
    benchUrl: 'https://www.youtube.com/watch?v=UXqq0ZvbOnk',
    track3Mode: 'physical_foley_bed_v1', sampleRateHz: 48000, bitDepth: 24,
  });
  const wiki = await mk({
    id: 'p1_wiki_unknown_spec', line: 'personal_ip', product: 'personal',
    benchUrl: 'https://commons.wikimedia.org/wiki/File:Charge_-_Blender_Open_Movie-full_movie.webm',
  });
  const bad = await mk({
    id: 'p1_bad_url', line: 'hicreator', product: 'hicreator',
    benchUrl: 'https://www.youtube.com/watch?v=UXqq0ZvbOnk&token=secret',
    track3Mode: 'untrusted_spoof_mode',
  });
  const badHosts = [
    'https://youtu.be/UXqq0ZvbOnk',
    'https://www.youtube.com/redirect?q=https://evil.example',
    'https://www.youtube.com/watch?v=short',
    'https://commons.wikimedia.org/w/index.php?title=File:Test.webm',
    'https://commons.wikimedia.org/wiki/../etc/passwd',
    'https://evil.example.com/watch?v=UXqq0ZvbOnk',
    'http://www.youtube.com/watch?v=UXqq0ZvbOnk',
    'https://user:pass@www.youtube.com/watch?v=UXqq0ZvbOnk',
    'https://www.youtube.com/watch?v=UXqq0ZvbOnk#frag',
  ];

  const mergeAssets = list => ({
    tasks: Object.assign({}, ...list.map(x => x.assets.tasks)),
    documents: Object.assign({}, ...list.map(x => x.assets.documents)),
    assets: Object.assign({}, ...list.map(x => x.assets.assets)),
  });

  const runner = await makeWhiteboxWorker(candidate, {
    projects: [yt.project, wiki.project, bad.project],
    assets: mergeAssets([yt, wiki, bad]),
    media: { [yt.project.id]: yt.evidence, [wiki.project.id]: wiki.evidence, [bad.project.id]: bad.evidence },
    acceptance: { [yt.project.id]: yt.acceptance, [wiki.project.id]: wiki.acceptance, [bad.project.id]: bad.acceptance },
    publicIndex: { lines: ['personal_ip', 'hicreator'] },
  });

  // 1. CSP must NOT expand img-src or media-src to YouTube/Wikimedia
  const shell = await runner.fetch('/studio?tab=workflow', { auth: false });
  const csp = shell.headers.get('content-security-policy') || '';
  assert.ok(!/youtube\.com|wikimedia\.org/i.test(csp), 'CSP must not expand to benchmark hosts');

  // 2. YouTube watch + physical_foley_bed_v1 + 48kHz/24-bit
  const ytDetail = await (await runner.fetch('/api/lingqiao/v5/detail?project=p1_yt_physical&businessLine=hicreator&product_code=hicreator', { auth: false })).json();
  assert.equal(ytDetail.status, 'review_ready');
  assert.equal(ytDetail.dossier.benchmark.url, 'https://www.youtube.com/watch?v=UXqq0ZvbOnk');
  assert.equal(ytDetail.dossier.audio.stemSpecs.mmaudioBaseStemUrl.mode, 'physical_foley_bed_v1');
  assert.equal(ytDetail.dossier.audio.stemSpecs.mmaudioBaseStemUrl.label, '实录物理拟音底轨');
  assert.equal(ytDetail.dossier.audio.stemSpecs.mmaudioBaseStemUrl.sampleRateHz, 48000);
  assert.equal(ytDetail.dossier.audio.stemSpecs.mmaudioBaseStemUrl.bitDepth, 24);
  assert.equal(ytDetail.dossier.audio.master.sampleRateHz, 48000);
  assert.equal(ytDetail.dossier.audio.master.bitDepth, 24);
  assert.ok(ytDetail.dossier.benchmark.hook && ytDetail.dossier.benchmark.drivers && ytDetail.dossier.benchmark.differentiation);

  // 3. Wikimedia reference + unknown sample rate (must NOT fabricate 48kHz/24-bit or physical_foley_bed_v1)
  const wikiDetail = await (await runner.fetch('/api/lingqiao/v5/detail?project=p1_wiki_unknown_spec&businessLine=personal_ip&product_code=personal', { auth: false })).json();
  assert.equal(wikiDetail.status, 'review_ready');
  assert.equal(wikiDetail.dossier.benchmark.url, 'https://commons.wikimedia.org/wiki/File:Charge_-_Blender_Open_Movie-full_movie.webm');
  assert.equal(wikiDetail.dossier.audio.stemSpecs, undefined);
  assert.equal(wikiDetail.dossier.audio.master.sampleRateHz, undefined);
  assert.equal(wikiDetail.dossier.audio.master.bitDepth, undefined);

  // 4. Reject extra query params & untrusted spoof mode
  const badDetail = await (await runner.fetch('/api/lingqiao/v5/detail?project=p1_bad_url&businessLine=hicreator&product_code=hicreator', { auth: false })).json();
  assert.equal(badDetail.dossier.benchmark.url, '');
  assert.equal(badDetail.dossier.audio.stemSpecs, undefined);

  // 5. Reject all disallowed hosts/paths/schemes/fragments
  for (const rejected of badHosts) {
    bad.project.whitebox.benchmark.url = rejected;
    const d = await whiteboxDigest(bad.project.whitebox);
    bad.evidence.dossierDigest = bad.acceptance.dossierDigest = bad.evidence.publicReview.dossierDigest = d;
    const res = await runner.fetch('/api/lingqiao/v5/detail?project=p1_bad_url&businessLine=hicreator&product_code=hicreator', { auth: false });
    if (res.status === 200) {
      const json = await res.json();
      assert.equal(json.dossier.benchmark.url, '', 'should reject ' + rejected);
    }
  }
});
