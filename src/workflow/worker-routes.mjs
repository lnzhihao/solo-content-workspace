// The existing Worker supplies response(), studioV2ReadState() and STATE_KV.
const workflowEvidenceKey = 'studio_v2_workflow_verified_v1';

async function readWorkflowEvidence(env) {
  if (!env?.STATE_KV?.get) return {};
  const value = await env.STATE_KV.get(workflowEvidenceKey, 'json');
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function findWorkflowEvidence(index, id) {
  return Object.hasOwn(index, id) && index[id]?.projectId === id ? index[id] : null;
}

function workflowError(error, status = 409) {
  return response({ ok: false, error: error.code, message: error.message, reasons: error.reasons }, status);
}

async function confirmWorkflowShoot(request, env, url) {
  if (request.method !== 'POST') return workflowError({ code: 'METHOD_NOT_ALLOWED', message: '请在白盒卡提交确认' }, 405);
  const originError = studioV2CheckBrowserOrigin(request, url);
  if (originError) return originError;
  const admin = await cAuthorizeAdmin(request, env);
  if (!admin || !['admin_gate', 'admin_session'].includes(admin.mode)) {
    return workflowError({ code: 'UNAUTHORIZED', message: '请用已认证的管理员会话确认开拍' }, 401);
  }
  const body = await request.json().catch(() => null);
  const id = body?.projectId;
  if (!workflowProjectId(id)) return workflowError({ code: 'INVALID_ID', message: '片号无效' }, 400);
  const index = await readWorkflowEvidence(env);
  const proof = findWorkflowEvidence(index, id);
  const lock = proof?.shootLock;
  if (!lock || body.routeRevision !== proof.routeRevision || !evaluateShootGate(id, {
    ...proof, shootLock: { ...lock, approvedByOwner: true },
  }).passed) return workflowError({ code: 'WORKFLOW_SHOOT_REQUIRES_TABLE_APPROVAL', message: '待补原片音轨、有效路由和飞书表 1 放行回读' });
  const trackId = body.bgmTrackId;
  if (trackId && !proof.whitebox?.audioProfile?.bgmCandidates?.some(track => track.trackId === trackId)) {
    return workflowError({ code: 'INVALID_BGM_TRACK', message: '拟用曲目须属于当前版本的白盒候选' }, 400);
  }
  if (!evaluateShootGate(id, await loadWorkflowApproval(env, proof)).passed) {
    // The separate approval record binds both independent actions to one exact route.
    await env.STATE_KV.put(workflowApprovalKey(id), JSON.stringify({
      routeRevision: proof.routeRevision, recordId: lock.recordId, readAt: lock.readAt,
      bgmTrackId: trackId || null, confirmedAt: new Date().toISOString(),
    }));
  }
  return response({ ok: true, shootLock: { passed: true, status: '已放行' } });
}

const workflowApprovalKey = id => 'studio_v2_workflow_owner_confirm:' + id;

async function loadWorkflowApproval(env, proof) {
  if (!proof?.shootLock) return null;
  const record = await env.STATE_KV?.get(workflowApprovalKey(proof.projectId), 'json');
  const lock = proof.shootLock;
  const approvedByOwner = record?.routeRevision === proof.routeRevision && record?.recordId === lock.recordId &&
    record?.readAt === lock.readAt && Number.isFinite(Date.parse(record?.confirmedAt));
  return { ...proof, shootLock: { ...lock, approvedByOwner } };
}

async function serveWorkflow(request, env, url, route) {
  if (route === '/workflow-confirm') return confirmWorkflowShoot(request, env, url);
  if (request.method !== 'GET') return workflowError({ code: 'METHOD_NOT_ALLOWED', message: '工作流信息为只读' }, 405);
  if (route === '/workflow-catalog') return response({ ok: true, ...workflowCatalog });
  const projectId = url.searchParams.get('projectId');
  if (projectId !== null && !workflowProjectId(projectId)) return workflowError({ code: 'INVALID_ID', message: '片号无效' }, 400);
  const state = await studioV2ReadState(env);
  const evidence = await readWorkflowEvidence(env);
  const all = state.projects;
  const generatedAt = new Date().toISOString();
  const latest = [...all].sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  const wanted = Number(url.searchParams.get('limit') || 20);
  const limit = Number.isInteger(wanted) ? Math.max(1, Math.min(20, wanted)) : 20;
  const selected = projectId ? all.find(item => item.id === projectId) : null;
  if (projectId && !selected) return workflowError({ code: 'NOT_FOUND', message: '此片号未在 Studio V2 入库' }, 404);
  const candidates = selected ? [selected] : latest.slice(0, limit);
  const projects = candidates.map(item => projectWorkflowSummary(item,
    findWorkflowEvidence(evidence, item.id), workflowCase25));
  const routed = all.filter(item => findWorkflowEvidence(evidence, item.id)?.route).length;
  const sampleId = workflowCase25.projectId;
  const sampleReady = all.some(p => p.id === sampleId);
  const recutOnline = all.some(p => p.id === workflowCase25.recut?.v3?.projectId);
  const data = {
    ok: true, schemaVersion: '1.0.0', generatedAt, payloadBytesLimit: 60000, rulesMeta: workflowRulesMeta,
    blueprintHealth: { red: 3, yellow: 3, green: 3 },
    linkedSampleId: sampleReady ? sampleId : null,
    linkedProductSampleId: all.some(p => p.id === 'proj_mxyh1b9h_htdq') ? 'proj_mxyh1b9h_htdq' : null,
    totals: { projects: all.length, routed, legacy: all.length - routed },
    projects,
  };
  if (selected) {
    const proof = findWorkflowEvidence(evidence, projectId);
    const gate = evaluateStoredRecutGate(selected, proof?.recut);
    const hasVerifiedComparison = evaluateRecutGate(projectId, proof?.recut).passed;
    data.detail = {
      whitebox: proof?.whitebox ?? null,
      shootLock: { ...evaluateShootGate(projectId, await loadWorkflowApproval(env, proof)),
        routeRevision: proof?.routeRevision ?? null },
      gate: {
        passed: gate.passed, reasons: gate.reasons, version: gate.version,
        changes: gate.changes.slice(0, 30).map(row => ({
          shotNo: row.shotNo.slice(0, 30), dimension: row.dimension, difference: row.difference.slice(0, 200),
          rewrite: row.rewrite.slice(0, 200), version: row.version,
        })),
        comparison: hasVerifiedComparison ? gate.comparison : null,
      },
      case25: projectId === sampleId ? { ...workflowCase25, recutOnline } : null,
    };
  }
  if (new TextEncoder().encode(JSON.stringify(data)).length >= 60000) {
    return workflowError({ code: 'WORKFLOW_PAYLOAD_LIMIT', message: '记录超过轻量回读上限' }, 413);
  }
  return response(data);
}
