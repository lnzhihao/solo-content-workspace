const LINGQIAO_RECEIPT_DB = 'lingqiao_v5_interactions';
const lingqiaoReceiptId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const lingqiaoActions = new Set(['decision', 'note', 'intake', 'publication-check']);

async function lingqiaoLimitedJson(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.length;
      if (size > 8192) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    const data = JSON.parse(text + decoder.decode());
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch { return null; }
}

function lingqiaoSubmission(input, timeLimit = 15) {
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (text.length > 1000 || /[\u0000-\u0008\u000b-\u001f]/.test(text)) return null;
  if (input.action === 'decision') {
    return ['pass', 'return'].includes(input.decision) && (input.decision !== 'return' || text)
      ? { decision: input.decision, text } : null;
  }
  if (input.action === 'note') {
    const time = input.timeSec;
    return text && typeof time === 'number' && Number.isFinite(time) && time >= 0 && time <= timeLimit ? { timeSec: time, text } : null;
  }
  if (input.action === 'intake') {
    const files = array(input.files);
    return text && files.length <= 5 && files.every(file => typeof file === 'string' && /^[^/\\\u0000-\u001f]{1,120}$/.test(file))
      ? { text, files, state: 'awaiting_authorized_execution' } : null;
  }
  return null;
}

function lingqiaoExistingReceipt(row) {
  return { id: row.id, action: row.action, createdAt: new Date(row.created_at).toISOString(), payload: JSON.parse(row.payload),
    actor: '未具名访客', state: 'recorded', publication: 'unchanged' };
}

async function handleLingqiaoInteraction(request, env, url) {
  const err = (error, message, status) => lingqiaoJson({ error, message }, status);
  const query = `SELECT id, project_id, dossier_digest, action, payload, created_at FROM ${LINGQIAO_RECEIPT_DB} WHERE id=?`;
  if (!['POST', 'GET'].includes(request.method)) return err('METHOD_NOT_ALLOWED', '此入口只接收操作记录。', 405);
  const posting = request.method === 'POST';
  if (posting && (request.headers.get('Origin') !== url.origin ||
      (request.headers.has('Sec-Fetch-Site') && request.headers.get('Sec-Fetch-Site') !== 'same-origin') ||
      request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json')) {
    return err('ORIGIN_DENIED', '从当前工作台提交操作。', 403);
  }
  const input = posting ? await lingqiaoLimitedJson(request) : Object.fromEntries(url.searchParams);
  const id = input?.id;
  const projectId = input?.project;
  if (!lingqiaoReceiptId.test(id || '') || !lingqiaoId.test(projectId || '')) return err('INVALID_SUBMISSION', '操作编号或项目不正确。', 400);
  const { items, indexes } = await lingqiaoAccess(env, url);
  const found = items.find(item => item.row.id === projectId && (item.interact === true || item.grant?.interactions === true));
  if (!found) return err('NOT_FOUND', '此项目没有开放访客提交。', 404);
  if (posting && input.action === 'publication-check') {
    if (!Object.keys(input).every(key => ['id', 'project', 'action'].includes(key))) return err('INVALID_ACTION', '入墙预检参数不正确。', 400);
    if (found.archived) return err('PUBLICATION_BLOCKED', '历史成片可保存意见，正式入墙须走新白盒流程。', 422);
    const report = found.report || await whiteboxValidation(found.row, indexes);
    return lingqiaoJson({ error: 'PUBLICATION_BLOCKED', message: '入墙需独立验收及具名发布授权。当前项目状态未改变。',
      status: found.verified ? report.status : WHITEBOX_DRAFT, missing: array(report.missing).map(item => lingqiaoFields(item, ['code', 'label'])) }, 422);
  }
  if (!env.DB?.prepare) return err('STORE_UNAVAILABLE', '操作记录服务暂时不可用，项目未修改。', 503);
  const digest = found.archived ? await whiteboxDigest(['legacy-review', found.row.id, found.legacy?.sha256 || '']) : found.grant.dossierDigest;
  try {
    const lookup = () => env.DB.prepare(query).bind(id).first();
    const existing = await lookup();
    if (existing && (existing.project_id !== projectId || existing.dossier_digest !== digest)) return err('NOT_FOUND', '未在当前项目版本找到该记录。', 404);
    if (!posting) return existing ? lingqiaoJson(lingqiaoExistingReceipt(existing)) : err('NOT_FOUND', '未找到操作记录。', 404);
    if (!lingqiaoActions.has(input.action) || !Object.keys(input).every(key => ['id', 'project', 'action',
      ...(input.action === 'decision' ? ['decision', 'text'] : input.action === 'note' ? ['timeSec', 'text'] : ['files', 'text'])].includes(key))) {
      return err('INVALID_ACTION', '只接收审片决定、时间码意见或制作需求。', 400);
    }
    const timeLimit = found.archived ? found.duration ?? 15 : 15;
    const data = lingqiaoSubmission(input, timeLimit);
    if (!data) return err('INVALID_INPUT', '请补全意见，时间码需在 0 到 ' + timeLimit + ' 秒之间，文字最长 1000 字。', 422);
    const encoded = JSON.stringify(data);
    const same = row => row.project_id === projectId && row.dossier_digest === digest && row.action === input.action && row.payload === encoded;
    if (existing) return same(existing) ? lingqiaoJson(lingqiaoExistingReceipt(existing)) : err('CONFLICT', '此操作已提交，请刷新后重试。', 409);
    const now = Date.now();
    const hour = Math.floor(now / 3600000);
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const bucket = await whiteboxDigest(['lingqiao-intake-v5', env.AUTH_SESSION_SECRET || '', hour, ip]);
    await env.DB.prepare(`INSERT INTO ${LINGQIAO_RECEIPT_DB}
      (id, project_id, dossier_digest, action, payload, created_at, hour, bucket)
      SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE
      (SELECT COUNT(*) FROM ${LINGQIAO_RECEIPT_DB} WHERE project_id=? AND hour=?) < 80 AND
      (SELECT COUNT(*) FROM ${LINGQIAO_RECEIPT_DB} WHERE bucket=? AND hour=?) < 20
      ON CONFLICT(id) DO NOTHING`)
      .bind(id, projectId, digest, input.action, encoded, now, hour, bucket, projectId, hour, bucket, hour).run();
    const recorded = await lookup();
    if (!recorded) return err('RATE_LIMITED', '当前提交频率过高，请稍后再试。', 429);
    return same(recorded) ? lingqiaoJson(lingqiaoExistingReceipt(recorded), 201) : err('CONFLICT', '此操作已提交，请刷新后重试。', 409);
  } catch {
    return err('STORE_UNAVAILABLE', '操作记录服务暂时不可用，项目未修改。', 503);
  }
}
