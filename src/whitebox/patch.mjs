import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { STUDIO_USAGE_ASSETS, readAssetRange, replaceUnique } from '../domain/usage-dashboard-four-groups-patch.mjs';
import { patchHandoffAsset } from '../workflow/patch.mjs';
import { patchLingqiaoPublic } from './lingqiao-patch.mjs';

export const WHITEBOX_BASE_SHA = '70e5a22a844440967c18aaa93e27a6f61c715d31e7367bc373107e9e7adbe24c';
const read = file => readFile(new URL(file, import.meta.url), 'utf8');
const stripExports = source => source.replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
const registry = JSON.parse(await read('./product-lines.json'));
const backend = 'const WHITEBOX_BUILTIN_LINES = ' + JSON.stringify(registry) + ';\n' +
  stripExports(await read('./contract.mjs')) + '\n' + stripExports(await read('./project.mjs')) + '\n' + await read('./worker.mjs');
const browser = await read('./browser.js');
const styles = await read('./whitebox.css');
const replace = (source, anchor, value) => replaceUnique(source, anchor,
  typeof value === 'function' ? value : () => value, String(anchor).slice(0, 90));
const add = (source, anchor, value) => replace(source, anchor, () => anchor + value);

export function patchWhiteboxStudioHtml(html) {
  let out = add(html, '    <section class="view-pane" id="view-workflow" data-view="workflow" role="tabpanel" aria-label="工作流看板" hidden></section>',
    '\n<style>' + styles + '</style>\n<script>' + browser + '</script>');
  out = add(out, '        <div class="xhs-grid" id="project-list" aria-label="成片网格列表"></div>',
    '\n        <div id="wb-other-projects"></div>');
  out = add(out, 'id="view-review" data-view="review" hidden>', '\n        <div data-whitebox-filter></div>');
  const projects = '    <section aria-labelledby="wf-projects-title"><h2 id="wf-projects-title">Studio V2 项目追踪</h2>\n      <div id="wf-projects"></div><div id="wf-current" class="wf-project-detail"></div></section>';
  out = replace(out, projects, '');
  out = replace(out, '    <section aria-labelledby="wf-map-title"><h2 id="wf-map-title">9 步制作流程</h2><div class="wf-phases" id="wf-map"></div></section>', `
    <section aria-labelledby="wf-projects-title"><h2 id="wf-projects-title">五步白盒制作</h2>
      \${window.StudioWhitebox.workflowOverview()}<div id="wf-projects"></div><div id="wf-current" class="wf-project-detail"></div></section>
    <details class="wf-card wb-legacy-workflow"><summary>展开九步执行参考</summary><div class="wf-phases" id="wf-map"></div></details>`);
  out = replace(out, '三轨音画与字幕终混', '独立音轨与字幕终混');
  out = replace(out, '整条连贯音轨（VO/ASMR + Foley + BGM）+ 终混成片 final_cut.mp4 + mix_audit.json',
    '五轨独立音频（VO、环境底噪、拟音基底、多层 Foley、BGM）+ 终混母带 + final_cut.mp4 + mix_audit.json');
  out = add(out, '      ${recutView(false)}</section>`;', "\n    window.StudioWhitebox.mount(target.querySelector('[data-workflow-whitebox]'), chosen, project.title);");
  out = replace(out, 'target.innerHTML = \`<section class="wf-card wf-panel"><h3>${text(project.title)}</h3>',
    'target.innerHTML = \`<div data-workflow-whitebox></div><section class="wf-card wf-panel"><h3>${text(project.title)} · 执行记录</h3>');
  out = replace(out, "const STUDIO_SWR_KEY = 'ssj_studio_lite_swr_v1';", `try { localStorage.removeItem('ssj_studio_lite_swr_v1'); } catch {}`);
  out = replace(out, 'const all = state.studio.projects;\n        const visibleBase', `const all = state.studio.projects.filter(p => p.whiteboxPlayback === 'verified');
        window.StudioWhitebox.renderShelves(document.getElementById('wb-other-projects'), state.studio.projects, state.search);
        const visibleBase`);
  out = add(out, '        const filtered = state.studio.projects.filter(p => {',
    "\n          if (p.whiteboxPlayback !== 'verified') return false;");
  for (const fn of ['resolveProjectVideoSrc', 'resolveProjectPreviewSrc']) {
    out = replace(out, 'const ' + fn + " = (proj) => {\n        if (!proj) return '';",
      'const ' + fn + " = (proj) => {\n        if (proj?.whiteboxPlayback !== 'verified') return '';");
  }
  out = replace(out, "const resolveOriginalDownloadInfo = (proj) => {\n        if (!proj) return { href: '', filename: 'original.mp4' };",
    "const resolveOriginalDownloadInfo = (proj) => {\n        if (proj?.whiteboxPlayback !== 'verified') return { href: '', filename: 'original.mp4' };");
  out = replace(out, /          const next = navBtn\.dataset\.tab;\n          if \(next !== state\.tab[\s\S]*?history\.pushState\(\{\}, '', '\/studio\?tab=' \+ encodeURIComponent\(next === 'consumption' \? 'usage' : next\)\);/,
    `          const next = navBtn.dataset.tab;
          if (next !== state.tab && (next === 'workflow' || state.tab === 'workflow')) {
            history.pushState({}, '', window.StudioWhitebox.scoped('/studio?tab=' + encodeURIComponent(next === 'consumption' ? 'usage' : next)));`);
  out = replace(out, 'const activeClip = mergedClips.length ? mergedClips[safeClipIdx] : null;',
    "const activeClip = current.whiteboxPlayback === 'verified' && mergedClips.length ? mergedClips[safeClipIdx] : null;");
  out = add(out, '        if (current.id !== state.selectedId) selectProject(current.id);', `
        if (current.whiteboxPlayback !== 'verified') {
          container.innerHTML = '<div class="wb-review-only"><button type="button" class="btn" id="lb-close-btn">返回审片</button><div data-review-whitebox></div></div>';
          window.StudioWhitebox.mount(container.querySelector('[data-review-whitebox]'), current.id, current.title);
          return;
        }`);
  out = replace(out, '        container.innerHTML = `\n          <div class="lb-stage-col">', `        container.innerHTML = \`
          <div class="wb-review-detail"><div data-review-whitebox></div></div>
          <div class="lb-stage-col">`);
  out = add(out, '        applyPlaybackPrefsToLightbox();\n        (() => {',
    '\n          window.StudioWhitebox.mount(container.querySelector(\'[data-review-whitebox]\'), current.id, current.title);');
  out = replace(out, 'fetch(prefix + path,', 'fetch(window.StudioWhitebox.scoped(prefix + path),');
  out = replace(out, "fetch(prefix + 'workflow-confirm',", "fetch(window.StudioWhitebox.scoped(prefix + 'workflow-confirm'),");
  out = replace(out, 'fetch(`/api/studio-v2/project/${encodeURIComponent(cleanId)}`,', 'fetch(window.StudioWhitebox.scoped(`/api/studio-v2/project/${encodeURIComponent(cleanId)}`),');
  out = replace(out, "fetch('/api/studio-v2/state?lite=1',", "fetch(window.StudioWhitebox.scoped('/api/studio-v2/state?lite=1'),");
  out = replace(out, "fetch('/api/studio-v2/state',", "fetch(window.StudioWhitebox.scoped('/api/studio-v2/state'),");
  out = replace(out, 'fetch(`/api/studio-v2/projects/${encodeURIComponent(projectId)}/review`,', 'fetch(window.StudioWhitebox.scoped(`/api/studio-v2/projects/${encodeURIComponent(projectId)}/review`),');
  out = replace(out, /          try \{\n            const rawCache = localStorage.getItem\(STUDIO_SWR_KEY\);[\s\S]*?\n          \} catch \{\}/, '');
  out = replace(out, '          if (cachedFull) return { ...p, ...cachedFull, bossReview: p.bossReview || cachedFull.bossReview, review: p.review || cachedFull.review, _fullLoaded: true };',
    `          if (cachedFull && p.whiteboxPlayback === 'verified' && cachedFull.whiteboxPlayback === 'verified' && cachedFull.updatedAt === p.updatedAt) {
            return { ...cachedFull, ...p, bossReview: p.bossReview || cachedFull.bossReview, review: p.review || cachedFull.review, _fullLoaded: true };
          }
          _projectDetailCache.delete(p.id);`);
  out = replace(out, '        else if (state.lightboxOpen && !fromCache) updateLightboxDetailDrawers();', `
        else if (state.lightboxOpen && !fromCache) {
          const current = state.studio.projects.find(row => row.id === state.selectedId);
          if (!current) closeLightbox();
          else if (current.whiteboxPlayback !== 'verified') {
            releaseLightboxVideos();
            renderLightbox();
          } else updateLightboxDetailDrawers();
        }`);
  out = replace(out, '            try { localStorage.setItem(STUDIO_SWR_KEY, JSON.stringify(data)); } catch {}', '');
  out = add(out, '      function renderReviewView() {',
    "\n        window.StudioWhitebox.filters(document.querySelector('[data-whitebox-filter]'), 'review');");
  out = replace(out, '    const next = pathFor(project, step);', '    const next = window.StudioWhitebox.scoped(pathFor(project, step));');
  out = add(out, '  function renderProjects() {',
    "\n    if (!root.querySelector('[data-whitebox-filter]')) $('#wf-projects').insertAdjacentHTML('beforebegin', '<div data-whitebox-filter></div>');\n    window.StudioWhitebox.filters(root.querySelector('[data-whitebox-filter]'), 'workflow');");
  return out;
}

export function patchWhiteboxBackend(source) {
  let out = replace(source, 'async function handleStudioV2(request, env, url) {', () =>
    backend + '\nasync function handleStudioV2(request, env, url, ctx) {');
  out = replace(out, 'return handleStudioV2(request, env, url);', `const result = await handleStudioV2(request, env, url, ctx);
    const headers = new Headers(result.headers);
    headers.set('cache-control', 'private, no-store');
    return new Response(result.body, { status: result.status, headers });`);
  out = add(out, "  const route = url.pathname.slice('/api/studio-v2'.length) || '/';",
    "\n  if (route === '/whitebox' || route === '/whitebox-media') return serveStudioWhitebox(request, env, url, ctx);");
  out = add(out, "  if (route === '/whitebox' || route === '/whitebox-media') return serveStudioWhitebox(request, env, url, ctx);", `
  const scope = await studioWhiteboxScope(request, env, url);
  if (scope.invalid) return whiteboxScopeDenied();
  if (!scope.auth && request.method !== 'GET' && request.method !== 'HEAD') return whiteboxScopeDenied();
  if (/^\\/rules(?:\\/|$)/.test(route) && !scope.historical) return whiteboxScopeDenied();
  if (route === '/whitebox-lines' && request.method === 'GET') return whiteboxPrivateResponse({ ok: true, preflightVersion: 1, lines: scope.lines });`);
  out = add(out, '    originSource,\n    feishuTopicId,\n    mergedClips,',
    `
    businessLine: studioV2TrimStr(raw.businessLine ?? existing?.businessLine, 50),
    product_code: studioV2TrimStr(raw.product_code ?? existing?.product_code, 20),
    whiteboxHistorical: raw.whiteboxHistorical === true || existing?.whiteboxHistorical === true,
    whitebox: whiteboxDossier(raw.whitebox ?? existing?.whitebox),`);
  for (const field of ['final', 'preview']) {
    const source = field === 'final' ? 'rawCs.finalStreamUrl || raw.finalStreamUrl || raw.finalVideoUrl'
      : 'rawCs.previewStreamUrl || raw.previewStreamUrl || raw.previewVideoUrl';
    out = replace(out, 'const ' + field + 'StreamUrl = studioV2SafeUrl(' + source + ')',
      `const ${field}Source = ${source};
  const ${field}StreamUrl = whiteboxStoredPath.test(${field}Source || '') ? ${field}Source : studioV2SafeUrl(${field}Source)`);
  }
  out = replace(out, '      _lite: 1\n    };', '      whiteboxPlayback: p.whiteboxPlayback,\n      ...(p.whiteboxArchiveReasons ? { whiteboxArchiveReasons: p.whiteboxArchiveReasons } : {}),\n      ...(p.businessLine ? { businessLine: p.businessLine, product_code: p.product_code } : {}),\n      _lite: 1\n    };');
  out = replace(out, /return response\(\{ ok: true, project: found, updatedAt: state\.updatedAt \|\| '' \}\);(?=\n    \})/,
    "return response({ ok: true, project: await whiteboxPublicProject(scope.ownedProject(found), await readWhiteboxIndexes(env)), updatedAt: state.updatedAt || '' });");
  out = replace(out, /return response\(\{ ok: true, project: found, updatedAt: state\.updatedAt \|\| '' \}\);(?=\n  \})/,
    "return response({ ok: true, project: await whiteboxPublicProject(scope.ownedProject(found), await readWhiteboxIndexes(env)), updatedAt: state.updatedAt || '' });");
  out = replace(out, '    const sortedProjects = [...projects].sort(studioV2CompareProjects);', `    const whiteboxIndexes = await readWhiteboxIndexes(env);
    const sortedProjects = (await Promise.all(projects.map(scope.ownedProject).filter(p => scope.permits(p, 'read')).map(p => whiteboxPublicProject(p, whiteboxIndexes)))).sort(studioV2CompareProjects);`);
  out = replace(out, /    let workflowIndex;\n    for \(const rawProject of incomingProjects\) \{[\s\S]*?\n    \}\n    const syncedEvents = \[\];/, `    const whiteboxIndexes = await readWhiteboxIndexes(env);
    const workflowIndex = await studioWorkflow.readWorkflowEvidence(env);
    const prepared = new Map();
    const draftReports = [];
    for (const rawProject of incomingProjects) {
      const existingProject = rawProject?.id ? byId.get(String(rawProject.id).trim()) : null;
      const input = studioWhiteboxInput(rawProject, existingProject && scope.ownedProject(existingProject), scope, rawProject?.id);
      if (input.failure) return input.failure;
      const candidate = studioV2SanitizeProject({ ...rawProject, ...input.project }, existingProject);
      if (!candidate) continue;
      if (prepared.has(candidate.id)) return response({ ok: false, error: 'DUPLICATE_PROJECT_ID' }, 400);
      const result = await whiteboxPrepareWrite(candidate, rawProject, existingProject && scope.ownedProject(existingProject), whiteboxIndexes, 'sync');
      if (result.failure) return result.failure;
      if (result.submit) {
        const proof = studioWorkflow.findWorkflowEvidence(workflowIndex, candidate.id);
        const blocked = studioWorkflow.checkWorkflowWrite('sync', candidate, rawProject, existingProject, proof);
        if (blocked) return studioWorkflow.workflowError(blocked);
      }
      if (candidate.status === WHITEBOX_DRAFT) draftReports.push({ projectId: candidate.id, status: candidate.status, missing: result.report.missing });
      prepared.set(candidate.id, candidate);
    }
    const syncedEvents = [];`);
  out = replace(out, /const clean = studioV2SanitizeProject\(rawProj, existing\);(?=\n        if \(clean\) \{\n          nextById)/,
    "const clean = prepared.get(String(rawProj?.id || '').trim());");
  out = replace(out, /const clean = studioV2SanitizeProject\(rawProj, existing\);(?=\n        if \(clean\) \{\n          byId)/,
    "const clean = prepared.get(String(rawProj?.id || '').trim());");
  out = replace(out, '      state.projects = [...nextById.values()];',
    "      state.projects = [...state.projects.filter(p => !nextById.has(p.id)), ...nextById.values()];");
  out = add(out, '      const delSet = new Set(body.deleteIds.map(x => studioV2TrimStr(x, 120)).filter(Boolean));',
    "\n      if (state.projects.some(p => delSet.has(p.id) && !scope.permits(scope.ownedProject(p), 'write'))) return whiteboxScopeDenied();");
  out = replace(out, '    state.projects = state.projects.slice(0, STUDIO_V2_MAX_PROJECTS);',
    "    if (state.projects.length > STUDIO_V2_MAX_PROJECTS) return response({ ok: false, error: 'STUDIO_CAPACITY' }, 409);");
  out = replace(out, '    state.projects = nextProjects.slice(0, STUDIO_V2_MAX_PROJECTS);',
    "    if (nextProjects.length > STUDIO_V2_MAX_PROJECTS) return response({ ok: false, error: 'STUDIO_CAPACITY' }, 409);\n    state.projects = nextProjects;");
  out = replace(out, "    const learning = body?.learning && typeof body.learning === 'object' ? body.learning : null;",
    "    const learning = scope.historical && body?.learning && typeof body.learning === 'object' ? body.learning : null;");
  out = replace(out, '    let projects = state.projects;', "    let projects = state.projects.map(scope.ownedProject).filter(p => scope.permits(p, 'read'));");
  out = replace(out, "    const { batchMetrics, categoryCounts, toolCounts, originCounts, v1VsV2Diff } = studioV2ComputeMetrics(state);",
    "    const { batchMetrics, categoryCounts, toolCounts, originCounts, v1VsV2Diff } = studioV2ComputeMetrics({ ...state, projects });");
  out = replace(out, /totalProjects: state\.projects\.length,(?=\n        playbook:)/, 'totalProjects: projects.length,');
  out = replace(out, /totalProjects: state\.projects\.length,(?=\n      playbook:)/, 'totalProjects: projects.length,');
  out = replace(out, "      playbook: state.playbook, batchMetrics, categoryCounts, toolCounts, originCounts, v1VsV2Diff,\n      recentEvents: state.recentEvents, v1Postmortem: state.v1Postmortem",
    "      playbook: scope.historical ? state.playbook : [], batchMetrics, categoryCounts, toolCounts, originCounts, v1VsV2Diff,\n      recentEvents: whiteboxScopedHistory(state, scope).recentEvents, v1Postmortem: scope.historical ? state.v1Postmortem : []");
  out = replace(out, /const saved = await studioV2WriteState\(env, state\);(?=\n    const \{ batchMetrics, v1VsV2Diff \} = studioV2ComputeMetrics\(saved\);\n    return response\(\{\n      ok: true,\n      count: saved.projects.length,\n      projectId: lastUpsertedId,)/,
    'const saved = whiteboxScopedHistory(await studioV2WriteState(env, state), scope);');
  out = replace(out, /const saved = await studioV2WriteState\(env, state\);(?=\n    const \{ batchMetrics, v1VsV2Diff \} = studioV2ComputeMetrics\(saved\);\n    return response\(\{\n      ok: true,\n      projectId: clean.id,)/,
    'const saved = whiteboxScopedHistory(await studioV2WriteState(env, state), scope);');
  out = replace(out, /const saved = await studioV2WriteState\(env, state\);(?=\n    const \{ batchMetrics, v1VsV2Diff \} = studioV2ComputeMetrics\(saved\);\n    return response\(\{\n      ok: true,\n      project: target,)/,
    'const saved = whiteboxScopedHistory(await studioV2WriteState(env, state), scope);');
  for (const depth of [4, 6]) {
    const padding = ' '.repeat(depth);
    out = add(out, "\n" + padding + "if (!found) return response({ ok: false, error: 'NOT_FOUND', message: '未找到对应成片项目' }, 404);",
      "\n" + padding + "if (!scope.permits(scope.ownedProject(found), 'read')) return whiteboxScopeDenied();");
  }
  out = add(out, '      projectId: lastUpsertedId,', '\n      drafts: draftReports,');
  out = add(out, '    const existing = reqProjectId ? state.projects.find(p => p.id === reqProjectId) : null;', `
    const input = studioWhiteboxInput(body, existing && scope.ownedProject(existing), scope, reqProjectId);
    if (input.failure) return input.failure;`);
  out = add(out, "      status: 'completed',\n      currentStep: 'step4',\n      finalDriveId,", `
      whitebox: input.project.whitebox,
      businessLine: input.project.businessLine,
      product_code: input.project.product_code,`);
  out = replace(out, '    const workflowBlock = studioWorkflow.checkWorkflowWrite(\'upload-merge\', clean, body, existing, workflowProof);',
    `    const whiteboxIndexes = await readWhiteboxIndexes(env);
    const result = await whiteboxPrepareWrite(clean, body, existing && scope.ownedProject(existing), whiteboxIndexes, 'upload-merge');
    if (result.failure) return result.failure;
    const workflowBlock = result.submit ? studioWorkflow.checkWorkflowWrite('upload-merge', clean, body, existing, workflowProof) : null;`);
  out = add(out, "    if (workflowBlock) return studioWorkflow.workflowError(workflowBlock);",
    "\n    if (body?.preflightOnly === true) return response({ ok: true, dryRun: true, projectId: clean.id, status: result.report.status });");
  out = replace(out, '      projectId: clean.id,\n      project: clean,', `      projectId: clean.id,
      ...(clean.status === WHITEBOX_DRAFT ? { status: clean.status, missing: result.report.missing } : {}),
      project: await whiteboxPublicProject(clean, whiteboxIndexes),`);
  out = add(out, '    const target = state.projects[idx];\n    const bossRev = { rating, difficultyTags, comment, reviewedAt: nowIso, reviewer };',
    `\n    const whiteboxIndexes = await readWhiteboxIndexes(env);
    if (!scope.permits(scope.ownedProject(target), 'write')) return whiteboxScopeDenied();
    if (!['admin_session', 'admin_gate', 'admin_key'].includes(scope.auth?.mode)) {
      return response({ ok: false, error: 'UNAUTHORIZED', message: '审片需管理员会话' }, 401);
    }
    const whiteboxGate = await whiteboxValidation(scope.ownedProject(target), whiteboxIndexes);
    if (rating >= 4 || body?.submitFinalReview === true || body?.reviewIntent === 'final') {
      if (!whiteboxGate.ok || target.status === WHITEBOX_DRAFT) return whiteboxBlocked(whiteboxGate);
    }`);
  out = replace(out, '      project: target,\n      recentEvents: saved.recentEvents,', '      project: await whiteboxPublicProject(target, whiteboxIndexes),\n      recentEvents: saved.recentEvents,');
  out = replace(out, '  const all = state.projects;', `  const scope = await studioWhiteboxScope(request, env, url);
  const all = state.projects.map(scope.ownedProject).filter(project => scope.permits(project, 'read'));`);
  out = replace(out, '  const latest = [...all].sort(', '  const latest = all.filter(project => !whiteboxHistoricalProject(project)).sort(');
  out = replace(out, '  const index = await readWorkflowEvidence(env);\n  const proof = findWorkflowEvidence(index, id);', `
  const scope = await studioWhiteboxScope(request, env, url);
  const state = await studioV2ReadState(env);
  const row = state.projects.find(project => project.id === id);
  if (!row || !scope.permits(scope.ownedProject(row), 'write')) return whiteboxScopeDenied();
  const project = scope.ownedProject(row);
  const bindings = whiteboxBindingIssues(project, scope.registry, await readWhiteboxIndex(env, WHITEBOX_ASSET_KEY));
  if (bindings.length) return whiteboxBlocked({ missing: bindings });
  const index = await readWorkflowEvidence(env);
  const proof = findWorkflowEvidence(index, id);`);
  out = replace(out, '    const hasVerifiedComparison = evaluateRecutGate(projectId, proof?.recut).passed;', `    const whiteboxIndexes = await readWhiteboxIndexes(env);
    const publicProject = await whiteboxPublicProject(selected, whiteboxIndexes);
    const whiteboxGate = await whiteboxValidation(selected, whiteboxIndexes);
    const verified = new Set(whiteboxGate.probes.filter(row =>
      whiteboxMediaProof(row, row.url, ['final-mix', 'silent-final'])).map(row => row.url));
    const hasVerifiedComparison = publicProject.whiteboxPlayback === 'verified' &&
      evaluateRecutGate(projectId, proof?.recut).passed &&
      verified.has(gate.comparison?.v1) && verified.has(gate.comparison?.v2);`);
  out = replace(out, '      whitebox: proof?.whitebox ?? null,', '      whitebox: null,');
  out = replace(out, '        passed: gate.passed, reasons: gate.reasons, version: gate.version,',
    "        passed: gate.passed && publicProject.whiteboxPlayback === 'verified', reasons: gate.reasons, version: gate.version,");
  return out;
}

export function patchWhiteboxWorker(source, handoff) {
  if (createHash('sha256').update(source).digest('hex') !== WHITEBOX_BASE_SHA) {
    throw new Error('正式 Worker 与 v217 已核对模块指纹不一致');
  }
  let out = patchWhiteboxBackend(source);
  for (const asset of STUDIO_USAGE_ASSETS.map(path => readAssetRange(out, path)).sort((a, b) => b.bodyStart - a.bodyStart)) {
    out = out.slice(0, asset.bodyStart) + JSON.stringify(patchWhiteboxStudioHtml(asset.html)) + out.slice(asset.bodyEnd);
  }
  return patchLingqiaoPublic(patchHandoffAsset(out, handoff));
}
