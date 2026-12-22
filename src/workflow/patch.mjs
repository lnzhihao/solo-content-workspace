import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { validateWorkflowBlueprint } from './cli/engine.mjs';
import { STUDIO_USAGE_ASSETS, USAGE_DASHBOARD_MARKER, readAssetRange } from '../domain/usage-dashboard-four-groups-patch.mjs';

export const WORKFLOW_WORKER_MARKER = '/* === STUDIO_WORKFLOW_BACKEND_V215 === */';
export const WORKFLOW_UI_MARKER = '/* === STUDIO_WORKFLOW_V215 === */';
export const BASE_MODULE_SHA256 = 'dad55f7a9ec8e5cc3c8324c24c1a57808e5732ce8986cc3b2223fe0bdadb6efb';

const read = file => readFile(new URL('./' + file, import.meta.url), 'utf8');
const json = async file => JSON.parse(await read(file));
const scriptData = value => JSON.stringify(value).replaceAll('<', '\\u003c');
const sha256 = value => createHash('sha256').update(value).digest('hex');
const script = source => source.replace(/^export (?:async )?(?=function |const )/gm,
  match => match.includes('async') ? 'async ' : '');
const rulesRaw = await read('cli/data/skill_routing_rules.json');
const rulesFull = JSON.parse(rulesRaw);
const rulesMeta = { version: rulesFull.schemaVersion, sha256Short: sha256(rulesRaw).slice(0, 8), source: 'skill_routing_rules.json' };
const rules = Object.fromEntries(['schemaVersion', 'defaultGateAssertion', 'rules', 'fallbackRule', 'postModifiers', 'universeMeta']
  .map(key => [key, rulesFull[key]]));
const ledger = await json('cli/data/skill_evolution_ledger.json');
const molds = await Promise.all([1, 2, 3, 4].map(n => json('cli/data/molds/M-V' + n + '_rules.json')));
const links = await json('feishu-links.json');
const blueprint = await json('blueprint.json');
validateWorkflowBlueprint(blueprint, await json('blueprint.schema.json'));
const sample = await json('case25-evidence.json');
const liveSkillCards = molds.map(mold => ({
  skillCardId: mold.moldCode,
  trackName: mold.trackName ?? mold.displayName,
  currentVersion: mold.version,
  versionTransition: mold.previousVersion ? mold.previousVersion + ' → ' + mold.version : null,
  realHitRate: mold.moldCode === 'M-V4' ? '0/1（首版打回，待复验）' : '0/0 待实测',
  referenceCount: mold.verifiedSamples.length,
  fixedStructureTemplate: mold.structureBeats.map(beat => {
    const time = beat.timeRangeSec || beat.routeATimeSec || beat.timeSec || [beat.startSec, beat.endSec];
    return [Array.isArray(time) ? time.join('–') + ' 秒' : typeof time === 'string' ? time : '',
      beat.name ?? beat.label ?? beat.beatId ?? beat.title, beat.goal ?? beat.visualSpec ?? beat.visual ?? beat.description]
      .filter(Boolean).join(' · ');
  }),
  coreAvTechniques: mold.structureBeats.map(beat => beat.audioRule || beat.sfxRule || beat.audioSpec || beat.audioCue || beat.visualSpec || beat.visual)
    .filter(value => typeof value === 'string' && value.trim()),
  vetoGates: mold.vetoGates.map(gate => [gate.name ?? gate.title, gate.summary ?? gate.description].filter(Boolean).join(' · ')),
  separation: mold.strictSeparationNotice ?? '',
}));
const catalog = {
  rulesMeta, rules, liveSkillCards, evolutionLedger: ledger,
  vetoGates: ['音轨形态与原片一致，原片无旁白即禁旁白', '平均镜长绝对偏差 ≤15%，禁未裁 8 秒慢播',
    '关键动作 Foley 与画面偏差 ≤0.1 秒', 'BGM 曲风、BPM 与原片对照试听匹配'],
};
const css = await read('workflow.css');
const releaseSource = await read('../../suishouji-preview/ip/handoff-releases.js');
const releaseLine = releaseSource.split('\n')[1];
if (!releaseLine.includes('workspace-20261222-video-workflow-phase2')) throw new Error('缺工作流发布交接');
const releaseEntry = JSON.parse(releaseLine.trim().replace(/,$/, ''));
const browser = script(await read('cli/engine.mjs')) + '\n' + (await read('browser.mjs'));
const backend = `${WORKFLOW_WORKER_MARKER}
const studioWorkflow = (() => {
  const workflowCatalog = ${scriptData(catalog)};
  const workflowRulesMeta = ${scriptData(rulesMeta)};
  const workflowCase25 = ${scriptData(sample)};
  ${script(await read('workflow-state.mjs'))}
  ${await read('worker-routes.mjs')}
  return { serveWorkflow, readWorkflowEvidence, findWorkflowEvidence, workflowError, checkWorkflowWrite,
    workflowMediaSnapshot, evaluateRecutGate, loadWorkflowApproval, evaluateShootGate };
})();`;

function once(value, anchor, replace) {
  if (value.indexOf(anchor) < 0 || value.indexOf(anchor) !== value.lastIndexOf(anchor)) {
    throw new Error('v214 补丁锚点未唯一匹配：' + anchor.slice(0, 105));
  }
  return value.replace(anchor, () => typeof replace === 'function' ? replace(anchor) : replace);
}
function append(value, anchor, addition) { return once(value, anchor, anchor + addition); }

export function patchStudioWorkflowHtml(source) {
  if (!source.includes(USAGE_DASHBOARD_MARKER) || !source.includes('/api/studio-v2/state?lite=1')) {
    throw new Error('缺少 v214 四组默认首页和 v213 轻接口基线');
  }
  if (source.includes(WORKFLOW_UI_MARKER)) throw new Error('输入页面已经包含阶段二补丁');
  const nav = `        <button type="button" class="nav-pill" data-tab="workflow" role="tab" aria-selected="false" title="工作流看板" aria-controls="view-workflow">
          <span class="nav-pill-ico" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="3" width="7" height="6" rx="1"/><rect x="15" y="3" width="7" height="6" rx="1"/><rect x="8" y="15" width="8" height="6" rx="1"/><path d="M5.5 9v3h13V9M12 12v3"/></svg></span>
          <span class="nav-pill-txt">工作流看板</span>
        </button>

`;
  let html = once(source, '        <div class="nav-group-label" aria-hidden="true">素材与进化</div>',
    anchor => nav + anchor);
  html = append(html, '    <section class="view-pane" id="view-consumption" data-view="consumption"></section>', `
    <section class="view-pane" id="view-workflow" data-view="workflow" role="tabpanel" aria-label="工作流看板" hidden></section>
<style>${css}</style>
<script>(() => { ${browser}
  mountWorkflow(document.getElementById('view-workflow'), ${scriptData(blueprint)}, ${scriptData(links)});
})();</script>`);
  html = once(html, "          const route = rawTab === 'usage' ? 'consumption' : rawTab === 'workflow' ? 'evolution' : rawTab;",
    "          const route = rawTab === 'usage' ? 'consumption' : rawTab;");
  html = once(html, "['review', 'benchmarks', 'evolution', 'phone', 'consumption'].includes(route)",
    "['review', 'benchmarks', 'evolution', 'phone', 'consumption', 'workflow'].includes(route)");
  html = once(html, "if (initialDeepLink.dataApplied) return null;", "if (initialDeepLink.dataApplied || initialDeepLink.tab === 'workflow') return null;");
  html = append(html, "        if (tab === 'consumption' && window.__renderConsumptionDashboard) { window.__renderConsumptionDashboard(); }",
    "\n        if (tab === 'workflow') window.__openStudioWorkflow?.();");
  html = append(html, "    evolution: 'AI 编导进化库',", "\n    workflow: '工作流看板',");
  html = once(html, "      const entryTab = initialDeepLink.project ? 'review' : (initialDeepLink.tab || (initialDeepLink.series ? 'review' : 'consumption'));\n      switchTab(entryTab);\n      loadStudioState(false);",
    `      const entryTab = initialDeepLink.tab === 'workflow' ? 'workflow' :
        initialDeepLink.project ? 'review' : (initialDeepLink.tab || (initialDeepLink.series ? 'review' : 'consumption'));
      window.addEventListener('popstate', () => {
        const raw = new URLSearchParams(location.search).get('tab');
        if (raw === 'workflow' || state.tab === 'workflow') {
          const next = raw === 'usage' ? 'consumption' : raw;
          switchTab(['review','workflow','benchmarks','evolution','phone','consumption'].includes(next) ? next : 'consumption');
          if (next === 'review' && !state.studio.projects.length) loadStudioState(false);
        }
      });
      switchTab(entryTab);
      if (entryTab !== 'workflow') loadStudioState(false);`);
  html = once(html, "        if (navBtn) { switchTab(navBtn.dataset.tab); return; }", `
        if (navBtn) {
          const next = navBtn.dataset.tab;
          if (next !== state.tab && (next === 'workflow' || state.tab === 'workflow')) {
            history.pushState({}, '', '/studio?tab=' + encodeURIComponent(next === 'consumption' ? 'usage' : next));
          }
          switchTab(next);
          if (next === 'review' && !state.studio.projects.length) loadStudioState(false);
          return;
        }`);
  html = once(html, "      hydrateBenchmarkHeroCount().catch(() => {});",
    "      if (entryTab !== 'workflow') hydrateBenchmarkHeroCount().catch(() => {});");
  return html;
}

function patchHandoffAsset(source) {
  const pathname = '/ip/app-bundle.js';
  const asset = readAssetRange(source, pathname, 'text/javascript');
  const bundle = asset.html;
  const anchor = 'const releasedHandoffs = [\n';
  const at = bundle.indexOf(anchor) + anchor.length;
  const insertion = '  ' + JSON.stringify(releaseEntry) + ',\n';
  const body = append(bundle, anchor, insertion);
  const slicePattern = /\["\/ip\/app-bundle\.js",(\d+),(\d+),"text\/javascript; charset=utf-8"\]/g;
  const ranges = [...source.matchAll(slicePattern)];
  if (!ranges.length || ranges.filter(([, start, end]) => Number(start) < at && Number(end) > at).length !== 1) {
    throw new Error('交接 bundle 切片未唯一匹配');
  }
  const update = offset => Number(offset) >= at ? Number(offset) + insertion.length : Number(offset);
  const patched = source.slice(0, asset.bodyStart) + JSON.stringify(body) + source.slice(asset.bodyEnd);
  return patched.replace(slicePattern, (_, start, end) => JSON.stringify([pathname, update(start), update(end), 'text/javascript; charset=utf-8']));
}

export function patchStudioWorkflowWorker(source) {
  if (sha256(source) !== BASE_MODULE_SHA256) throw new Error('线上 Worker 源码与已核验 v214 指纹不一致，停止覆盖');
  if (!source.includes('FEAT77_UI_PERF_BACKEND_V212')) throw new Error('Worker 缺少 v213 轻接口');
  const assets = STUDIO_USAGE_ASSETS.map(path => readAssetRange(source, path));
  let out = source;
  for (const asset of assets.sort((a, b) => b.bodyStart - a.bodyStart)) {
    out = out.slice(0, asset.bodyStart) + JSON.stringify(patchStudioWorkflowHtml(asset.html)) + out.slice(asset.bodyEnd);
  }
  out = patchHandoffAsset(out);
  out = once(out, 'async function handleStudioV2(request, env, url) {', anchor => backend + '\n' + anchor);
  out = append(out, "  const route = url.pathname.slice('/api/studio-v2'.length) || '/';", `
  if (['/workflow-catalog', '/workflow-summary', '/workflow-confirm'].includes(route)) {
    return studioWorkflow.serveWorkflow(request, env, url, route);
  }`);
  out = append(out, '    const byId = new Map(state.projects.map(p => [p.id, p]));\n    let lastUpsertedId = null;', `
    let workflowIndex;
    for (const rawProject of incomingProjects) {
      const existingProject = rawProject?.id ? byId.get(String(rawProject.id).trim()) : null;
      const candidate = studioV2SanitizeProject(rawProject, existingProject);
      if (!candidate) continue;
      workflowIndex ??= await studioWorkflow.readWorkflowEvidence(env);
      const proof = studioWorkflow.findWorkflowEvidence(workflowIndex, candidate.id);
      const blocked = studioWorkflow.checkWorkflowWrite('sync', candidate, rawProject, existingProject, proof);
      if (blocked) return studioWorkflow.workflowError(blocked);
    }`);
  out = once(out, "    const nextProjects = state.projects.filter(p => p.id !== clean.id);", anchor => `
    const workflowIndex = await studioWorkflow.readWorkflowEvidence(env);
    const workflowProof = studioWorkflow.findWorkflowEvidence(workflowIndex, clean.id);
    const workflowBlock = studioWorkflow.checkWorkflowWrite('upload-merge', clean, body, existing, workflowProof);
    if (workflowBlock) return studioWorkflow.workflowError(workflowBlock);
${anchor}`);
  out = append(out, '    const target = state.projects[idx];\n    const bossRev = { rating, difficultyTags, comment, reviewedAt: nowIso, reviewer };', `
    if (rating >= 4 || body?.submitFinalReview === true || body?.reviewIntent === 'final') {
      const index = await studioWorkflow.readWorkflowEvidence(env);
      const proof = studioWorkflow.findWorkflowEvidence(index, target.id);
      const media = studioWorkflow.workflowMediaSnapshot(target);
      const gate = studioWorkflow.evaluateRecutGate(target.id, proof?.recut,
        { version: body?.revisionVersion ?? proof?.recut?.version, url: media.final });
      if (!gate.passed) return studioWorkflow.workflowError({
        code: 'WORKFLOW_RECUT_REQUIRED', message: '未完成 v1→v2 找不同定向修正，禁止直呈老板', reasons: gate.reasons,
      });
    }`);
  return out;
}

export { blueprint, catalog, sample, rulesMeta };
