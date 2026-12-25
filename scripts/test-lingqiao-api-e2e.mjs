#!/usr/bin/env node
/**
 * 随手记（solo-content-workspace）侧接入灵桥 API 一键端到端验证与脱敏实证报告脚本
 *
 * 用法示例：
 *   1) 本地内置 Mock 全场景自测（零外网依赖，验证 200/401/403/404/500/timeout/校验）：
 *      node scripts/test-lingqiao-api-e2e.mjs --mock
 *
 *   2) 真实跨站代理端到端实测（经由随手记 Worker 代理调用灵桥 API）：
 *      SUISHOUJI_BASE_URL=https://work.suishouji.wang \
 *        node scripts/test-lingqiao-api-e2e.mjs --method POST --path /api/integrations/suishouji/test
 *
 *      # 若通过根域名 suishouji.wang 调用，可使用零 404 别名端点：
 *      node scripts/test-lingqiao-api-e2e.mjs \
 *        --suishouji-base https://suishouji.wang \
 *        --endpoint /api/studio-v2/integrations/lingqiao/test
 *
 *   3) 使用随手记客户端封装直连灵桥 Staging/生产 API（含负向鉴权/错误场景校验）：
 *      LINGQIAO_API_BASE_URL=https://staging-api.lingqiao.example \
 *      LINGQIAO_INTEGRATION_TEST_KEY=xxx \
 *        node scripts/test-lingqiao-api-e2e.mjs --direct --path /api/integrations/suishouji/test
 */

import { createServer } from 'node:http';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  handleLingqiaoIntegrationApi,
  probeLingqiaoApi,
  lingqiaoGenerateTraceId,
  lingqiaoMaskKey,
  lingqiaoResolveAuthScheme,
  lingqiaoSanitizeString,
  lingqiaoSanitizeValue
} from '../src/integrations/lingqiao-client.mjs';

function parseCliArgs(argv) {
  const opts = {
    mock: false,
    direct: false,
    json: false,
    help: false,
    suishoujiBase: process.env.SUISHOUJI_BASE_URL || '',
    endpoint: process.env.LINGQIAO_PROXY_ENDPOINT || '/api/integrations/lingqiao/test',
    probeToken: process.env.LINGQIAO_PROXY_ACCESS_TOKEN || '',
    lingqiaoBase: process.env.LINGQIAO_API_BASE_URL || '',
    lingqiaoKey: process.env.LINGQIAO_INTEGRATION_TEST_KEY || '',
    authScheme: process.env.LINGQIAO_API_AUTH_SCHEME || 'bearer',
    method: 'POST',
    path: process.env.LINGQIAO_API_TEST_PATH || '',
    payload: '',
    timeoutMs: process.env.LINGQIAO_API_TIMEOUT_MS ? Number(process.env.LINGQIAO_API_TIMEOUT_MS) : 8000,
    traceId: '',
    reportOut: ''
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`参数 ${arg} 缺少值`);
      return argv[++i];
    };
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--mock') opts.mock = true;
    else if (arg === '--direct') opts.direct = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--suishouji-base') opts.suishoujiBase = next();
    else if (arg === '--endpoint') opts.endpoint = next();
    else if (arg === '--probe-token') opts.probeToken = next();
    else if (arg === '--lingqiao-base') opts.lingqiaoBase = next();
    else if (arg === '--lingqiao-key') opts.lingqiaoKey = next();
    else if (arg === '--auth-scheme') opts.authScheme = next();
    else if (arg === '--method') opts.method = next().toUpperCase();
    else if (arg === '--path') opts.path = next();
    else if (arg === '--payload') opts.payload = next();
    else if (arg === '--timeout-ms') opts.timeoutMs = Number(next());
    else if (arg === '--trace-id') opts.traceId = next();
    else if (arg === '--report-out') opts.reportOut = next();
    else throw new Error(`未知参数: ${arg}`);
  }
  return opts;
}

function printHelp() {
  console.log(`随手记 ↔ 灵桥 API 一键端到端验证工具

选项：
  --mock                      本地 Mock 全场景自测（验证 200/401/403/404/500/timeout/防越权）
  --suishouji-base <url>      随手记 Worker 基址（如 https://work.suishouji.wang 或 https://suishouji.wang）
  --endpoint <path>           随手记侧代理路径（默认 /api/integrations/lingqiao/test，根域可用 /api/studio-v2/integrations/lingqiao/test）
  --probe-token <token>       若随手记侧启用了 LINGQIAO_PROXY_ACCESS_TOKEN，通过此参数或环境变量传入
  --direct                    直连模式：使用随手记客户端封装直连灵桥上游并跑错误场景校验
  --lingqiao-base <url>       灵桥 API 基址（或环境变量 LINGQIAO_API_BASE_URL）
  --lingqiao-key <key>        灵桥联调密钥（建议用环境变量 LINGQIAO_INTEGRATION_TEST_KEY 传入）
  --auth-scheme <scheme>      鉴权方式：bearer（默认）| x-api-key | both
  --method <GET|POST>         探测方法（默认 POST）
  --path <relative-path>      灵桥目标相对路径（默认使用服务端配置或 /api/integrations/suishouji/test）
  --payload <json>            POST 附加 JSON 对象
  --timeout-ms <ms>           超时毫秒数（默认 8000）
  --trace-id <id>             自定义 trace_id
  --report-out <file>         将脱敏 JSON 实证报告落盘到指定路径
  --json                      仅输出 JSON 格式报告
  -h, --help                  显示帮助
`);
}

function deriveStatusEndpoint(testEndpoint) {
  return testEndpoint.endsWith('/test')
    ? testEndpoint.slice(0, -'/test'.length) + '/status'
    : '/api/integrations/lingqiao/status';
}

function formatMarkdownReport(report) {
  const lines = [
    '# 随手记 ↔ 灵桥 API 端到端联调脱敏实证报告',
    '',
    `- **执行模式**: \`${report.mode}\``,
    `- **执行时间**: \`${report.executed_at}\``,
    `- **追踪号 (trace_id)**: \`${report.trace_id}\``,
    `- **总判定**: ${report.passed ? 'PASS（全部校验通过）' : 'FAIL（存在未通过项）'}`,
    '',
    '## 1. 主探测请求与响应摘要',
    '',
    '| 字段 | 实测值 |',
    '| --- | --- |',
    `| 请求方法 | \`${report.primary.method}\` |`,
    `| 目标路径 | \`${report.primary.path}\` |`,
    `| 目标来源 | \`${report.primary.target_origin || 'n/a'}\` |`,
    `| 脱敏鉴权方式 | \`${report.primary.auth_masked}\` |`,
    `| 随手记代理 HTTP 状态码 | \`${report.primary.proxy_http_status ?? 'direct'}\` |`,
    `| 灵桥上游 HTTP 状态码 | \`${report.primary.upstream_http_status ?? 'none'}\` |`,
    `| 端到端耗时 | \`${report.primary.latency_ms} ms\` |`,
    `| 主探测结论 | \`${report.primary.ok ? 'OK' : (report.primary.error || 'FAILED')}\` |`,
    '',
    '### 脱敏响应体摘要',
    '```json',
    JSON.stringify(report.primary.response_summary ?? null, null, 2),
    '```',
    '',
    '## 2. 错误与边界场景校验明细',
    '',
    '| 场景 | 预期 | 实测 | 耗时 | 结果 |',
    '| --- | --- | --- | --- | --- |'
  ];

  for (const s of report.scenarios) {
    lines.push(
      `| ${s.name} | ${s.expected} | ${s.actual} | ${s.latency_ms} ms | ${s.passed ? 'PASS' : 'FAIL'} |`
    );
  }
  lines.push('');
  return lines.join('\n');
}

async function runMockE2E(opts) {
  const MOCK_SECRET = 'lq_mock_test_secret_9876543210';
  const traceId = opts.traceId || lingqiaoGenerateTraceId('ssj_e2e_mock');

  const mockUpstream = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const auth = req.headers.authorization || '';
    const reqTrace = req.headers['x-trace-id'] || '';

    const chunks = [];
    for await (const c of req) chunks.push(c);
    const rawBody = Buffer.concat(chunks).toString('utf8');

    const sendJson = (status, data) => {
      res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'x-trace-id': String(reqTrace || 'mock-trace')
      });
      res.end(JSON.stringify(data));
    };

    if (u.pathname === '/api/integrations/suishouji/timeout') {
      await new Promise(r => setTimeout(r, 1400));
      return sendJson(200, { ok: true, late: true });
    }
    if (u.pathname === '/api/integrations/suishouji/err-401') {
      return sendJson(401, { ok: false, error: 'INVALID_API_KEY', token: MOCK_SECRET });
    }
    if (u.pathname === '/api/integrations/suishouji/err-403') {
      return sendJson(403, { ok: false, error: 'SCOPE_FORBIDDEN', message: 'insufficient permission' });
    }
    if (u.pathname === '/api/integrations/suishouji/err-404') {
      return sendJson(404, { ok: false, error: 'ROUTE_NOT_FOUND' });
    }
    if (u.pathname === '/api/integrations/suishouji/err-500') {
      return sendJson(500, { ok: false, error: 'INTERNAL_SERVER_ERROR', detail: 'simulated db glitch' });
    }
    if (auth !== `Bearer ${MOCK_SECRET}`) {
      return sendJson(401, { ok: false, error: 'UNAUTHORIZED' });
    }
    let parsedBody = null;
    try { parsedBody = rawBody ? JSON.parse(rawBody) : null; } catch { parsedBody = null; }
    return sendJson(200, {
      ok: true,
      service: 'lingqiao-mock-api',
      version: 'v1-mock',
      echo_trace_id: reqTrace,
      received_method: req.method,
      received_echo: parsedBody?.echo || null,
      secret_should_be_masked: MOCK_SECRET
    });
  });

  await new Promise(resolve => mockUpstream.listen(0, '127.0.0.1', resolve));
  const { port } = mockUpstream.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const env = {
    LINGQIAO_API_BASE_URL: baseUrl,
    LINGQIAO_INTEGRATION_TEST_KEY: MOCK_SECRET,
    LINGQIAO_API_TEST_PATH: '/api/integrations/suishouji/test',
    LINGQIAO_API_TIMEOUT_MS: '8000'
  };

  try {
    const invoke = async (path, init = {}) => {
      const req = new Request(`https://work.suishouji.wang${path}`, init);
      const res = await handleLingqiaoIntegrationApi(req, env, new URL(req.url));
      const data = await res.json();
      return { status: res.status, headers: res.headers, data };
    };

    const primaryRes = await invoke('/api/integrations/lingqiao/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-trace-id': traceId },
      body: JSON.stringify({ trace_id: traceId, echo: 'suishouji-e2e-mock' })
    });

    const scenarios = [];
    const addScenario = (name, expected, actual, latencyMs, passed) => {
      scenarios.push({ name, expected, actual, latency_ms: latencyMs, passed });
    };

    // 1. Status endpoint
    const statusStart = performance.now();
    const statusRes = await invoke('/api/integrations/lingqiao/status', { method: 'GET' });
    addScenario(
      '配置状态探测 (GET /status)',
      'HTTP 200 & configured=true & 不泄露明文密钥',
      `HTTP ${statusRes.status}, configured=${statusRes.data.configured}, masked=${statusRes.data.authMasked}`,
      Math.round(performance.now() - statusStart),
      statusRes.status === 200 && statusRes.data.configured === true && !JSON.stringify(statusRes.data).includes(MOCK_SECRET)
    );

    // 2. Apex zero-404 alias
    const aliasRes = await invoke('/api/studio-v2/integrations/lingqiao/test?trace_id=' + encodeURIComponent(traceId + '_alias'), {
      method: 'GET'
    });
    addScenario(
      '根域零 404 别名路由 (/api/studio-v2/integrations/lingqiao/test)',
      'HTTP 200 & upstream=200',
      `HTTP ${aliasRes.status}, upstream=${aliasRes.data.upstream_status}`,
      aliasRes.data.latency_ms ?? 0,
      aliasRes.status === 200 && aliasRes.data.ok === true && aliasRes.data.upstream_status === 200
    );

    // 3. 401 Unauthorized degradation
    const r401 = await invoke('/api/integrations/lingqiao/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '/api/integrations/suishouji/err-401' })
    });
    addScenario(
      '上游 401 鉴权失败降级 + 脱敏',
      'proxy=502, upstream=401, error=UPSTREAM_UNAUTHORIZED, 无密钥泄露',
      `proxy=${r401.status}, upstream=${r401.data.upstream_status}, error=${r401.data.error}`,
      r401.data.latency_ms ?? 0,
      r401.status === 502 && r401.data.upstream_status === 401 && r401.data.error === 'UPSTREAM_UNAUTHORIZED' && !JSON.stringify(r401.data).includes(MOCK_SECRET)
    );

    // 4. 403 Forbidden degradation
    const r403 = await invoke('/api/integrations/lingqiao/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '/api/integrations/suishouji/err-403' })
    });
    addScenario(
      '上游 403 权限拒绝降级',
      'proxy=502, upstream=403, error=UPSTREAM_FORBIDDEN',
      `proxy=${r403.status}, upstream=${r403.data.upstream_status}, error=${r403.data.error}`,
      r403.data.latency_ms ?? 0,
      r403.status === 502 && r403.data.upstream_status === 403 && r403.data.error === 'UPSTREAM_FORBIDDEN'
    );

    // 5. 404 Client error degradation
    const r404 = await invoke('/api/integrations/lingqiao/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '/api/integrations/suishouji/err-404' })
    });
    addScenario(
      '上游 404 客户端错误降级',
      'proxy=502, upstream=404, error=UPSTREAM_CLIENT_ERROR',
      `proxy=${r404.status}, upstream=${r404.data.upstream_status}, error=${r404.data.error}`,
      r404.data.latency_ms ?? 0,
      r404.status === 502 && r404.data.upstream_status === 404 && r404.data.error === 'UPSTREAM_CLIENT_ERROR'
    );

    // 6. 500 Server error degradation
    const r500 = await invoke('/api/integrations/lingqiao/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '/api/integrations/suishouji/err-500' })
    });
    addScenario(
      '上游 500 服务异常降级',
      'proxy=502, upstream=500, error=UPSTREAM_SERVER_ERROR',
      `proxy=${r500.status}, upstream=${r500.data.upstream_status}, error=${r500.data.error}`,
      r500.data.latency_ms ?? 0,
      r500.status === 502 && r500.data.upstream_status === 500 && r500.data.error === 'UPSTREAM_SERVER_ERROR'
    );

    // 7. Timeout degradation
    const rTimeout = await invoke('/api/integrations/lingqiao/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '/api/integrations/suishouji/timeout', timeout_ms: 500 })
    });
    addScenario(
      'AbortController 超时降级 (500ms)',
      'proxy=504, timeout=true, error=UPSTREAM_TIMEOUT',
      `proxy=${rTimeout.status}, timeout=${rTimeout.data.timeout}, error=${rTimeout.data.error}`,
      rTimeout.data.latency_ms ?? 0,
      rTimeout.status === 504 && rTimeout.data.timeout === true && rTimeout.data.error === 'UPSTREAM_TIMEOUT'
    );

    // 8. Input guard (invalid JSON + SSRF path)
    const rBadJson = await invoke('/api/integrations/lingqiao/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{invalid'
    });
    addScenario(
      '非法 JSON 请求校验',
      'proxy=400, error=INVALID_JSON',
      `proxy=${rBadJson.status}, error=${rBadJson.data.error}`,
      0,
      rBadJson.status === 400 && rBadJson.data.error === 'INVALID_JSON'
    );

    const rSsrf = await invoke('/api/integrations/lingqiao/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '//evil.example/steal' })
    });
    addScenario(
      'SSRF 越权路径拦截',
      'proxy=400, error=INVALID_PATH',
      `proxy=${rSsrf.status}, error=${rSsrf.data.error}`,
      0,
      rSsrf.status === 400 && rSsrf.data.error === 'INVALID_PATH'
    );

    const primaryNoSecretLeak = !JSON.stringify(primaryRes.data).includes(MOCK_SECRET);
    const primaryOk = primaryRes.status === 200 && primaryRes.data.ok === true && primaryRes.data.upstream_status === 200 && primaryNoSecretLeak;

    return {
      mode: 'mock-self-test',
      executed_at: new Date().toISOString(),
      trace_id: traceId,
      passed: primaryOk && scenarios.every(s => s.passed),
      primary: {
        ok: primaryOk,
        error: primaryRes.data.error,
        method: primaryRes.data.request?.method || 'POST',
        path: primaryRes.data.request?.path || '/api/integrations/suishouji/test',
        target_origin: primaryRes.data.request?.target_origin || baseUrl,
        auth_masked: `${primaryRes.data.request?.auth_header || 'Authorization'} (${primaryRes.data.request?.auth_masked || '****'})`,
        proxy_http_status: primaryRes.status,
        upstream_http_status: primaryRes.data.upstream_status,
        latency_ms: primaryRes.data.latency_ms,
        response_summary: primaryRes.data.upstream?.summary ?? primaryRes.data
      },
      scenarios
    };
  } finally {
    await new Promise(resolve => mockUpstream.close(resolve));
  }
}

async function runProxyE2E(opts) {
  const base = opts.suishoujiBase.replace(/\/+$/, '');
  const endpoint = opts.endpoint.startsWith('/') ? opts.endpoint : `/${opts.endpoint}`;
  const statusEndpoint = deriveStatusEndpoint(endpoint);
  const traceId = opts.traceId || lingqiaoGenerateTraceId('ssj_e2e_proxy');

  const commonHeaders = {
    'Accept': 'application/json',
    'X-Trace-Id': traceId
  };
  if (opts.probeToken) {
    commonHeaders['X-Suishouji-Probe-Token'] = opts.probeToken;
  }

  let extraPayload;
  if (opts.payload) {
    extraPayload = JSON.parse(opts.payload);
  }

  const scenarios = [];
  const addScenario = (name, expected, actual, latencyMs, passed) => {
    scenarios.push({ name, expected, actual, latency_ms: latencyMs, passed });
  };

  // 1. Check status endpoint
  const stStart = performance.now();
  const stRes = await fetch(`${base}${statusEndpoint}`, {
    method: 'GET',
    headers: commonHeaders,
    signal: AbortSignal.timeout(opts.timeoutMs)
  });
  const stData = await stRes.json().catch(() => ({}));
  addScenario(
    `状态端点 (${statusEndpoint})`,
    'HTTP 200 & configured=true',
    `HTTP ${stRes.status}, configured=${stData?.configured}, missing=${JSON.stringify(stData?.missing || [])}`,
    Math.round(performance.now() - stStart),
    stRes.status === 200 && stData?.configured === true
  );

  // 2. Primary probe via suishouji proxy
  const pStart = performance.now();
  let pUrl = `${base}${endpoint}`;
  let pInit;
  if (opts.method === 'GET') {
    const qs = new URLSearchParams({ trace_id: traceId });
    if (opts.path) qs.set('path', opts.path);
    if (opts.timeoutMs) qs.set('timeout_ms', String(opts.timeoutMs));
    pUrl += `?${qs.toString()}`;
    pInit = { method: 'GET', headers: commonHeaders, signal: AbortSignal.timeout(opts.timeoutMs + 3000) };
  } else {
    pInit = {
      method: 'POST',
      headers: { ...commonHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        trace_id: traceId,
        ...(opts.path ? { path: opts.path } : {}),
        ...(opts.timeoutMs ? { timeout_ms: opts.timeoutMs } : {}),
        ...(extraPayload !== undefined ? { payload: extraPayload } : { echo: 'suishouji-e2e-live' })
      }),
      signal: AbortSignal.timeout(opts.timeoutMs + 3000)
    };
  }
  const pRes = await fetch(pUrl, pInit);
  const pElapsed = Math.round(performance.now() - pStart);
  const pData = await pRes.json().catch(() => ({ raw: 'non-json-response' }));

  // 3. Proxy guard error scenarios (non-destructive)
  const badJsonStart = performance.now();
  const badJsonRes = await fetch(`${base}${endpoint}`, {
    method: 'POST',
    headers: { ...commonHeaders, 'Content-Type': 'application/json' },
    body: '{broken-json',
    signal: AbortSignal.timeout(opts.timeoutMs)
  });
  const badJsonData = await badJsonRes.json().catch(() => ({}));
  addScenario(
    '代理层非法 JSON 拦截',
    'HTTP 400 & error=INVALID_JSON',
    `HTTP ${badJsonRes.status}, error=${badJsonData?.error}`,
    Math.round(performance.now() - badJsonStart),
    badJsonRes.status === 400 && badJsonData?.error === 'INVALID_JSON'
  );

  const ssrfStart = performance.now();
  const ssrfRes = await fetch(`${base}${endpoint}`, {
    method: 'POST',
    headers: { ...commonHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: '//evil.example/ssrf-check' }),
    signal: AbortSignal.timeout(opts.timeoutMs)
  });
  const ssrfData = await ssrfRes.json().catch(() => ({}));
  addScenario(
    '代理层 SSRF 路径拦截',
    'HTTP 400 & error=INVALID_PATH',
    `HTTP ${ssrfRes.status}, error=${ssrfData?.error}`,
    Math.round(performance.now() - ssrfStart),
    ssrfRes.status === 400 && ssrfData?.error === 'INVALID_PATH'
  );

  const delStart = performance.now();
  const delRes = await fetch(`${base}${endpoint}`, {
    method: 'DELETE',
    headers: commonHeaders,
    signal: AbortSignal.timeout(opts.timeoutMs)
  });
  addScenario(
    '代理层非法方法拦截 (DELETE)',
    'HTTP 405',
    `HTTP ${delRes.status}`,
    Math.round(performance.now() - delStart),
    delRes.status === 405
  );

  const primaryOk = pRes.status === 200 && pData?.ok === true && Number(pData?.upstream_status) >= 200 && Number(pData?.upstream_status) < 300;
  return {
    mode: 'suishouji-proxy-e2e',
    executed_at: new Date().toISOString(),
    trace_id: traceId,
    passed: primaryOk && scenarios.every(s => s.passed),
    primary: {
      ok: primaryOk,
      error: pData?.error || null,
      method: pData?.request?.method || opts.method,
      path: `${endpoint} -> ${pData?.request?.path || opts.path || '(default)'}`,
      target_origin: pData?.request?.target_origin || base,
      auth_masked: pData?.request
        ? `${pData.request.auth_header} (${pData.request.auth_masked})`
        : (stData?.authHeader ? `${stData.authHeader} (${stData.authMasked})` : 'unknown'),
      proxy_http_status: pRes.status,
      upstream_http_status: pData?.upstream_status ?? null,
      latency_ms: pData?.latency_ms ?? pElapsed,
      response_summary: lingqiaoSanitizeValue(pData?.upstream?.summary ?? pData, opts.lingqiaoKey)
    },
    scenarios
  };
}

async function runDirectE2E(opts) {
  const traceId = opts.traceId || lingqiaoGenerateTraceId('ssj_e2e_direct');
  const env = {
    LINGQIAO_API_BASE_URL: opts.lingqiaoBase,
    LINGQIAO_INTEGRATION_TEST_KEY: opts.lingqiaoKey,
    LINGQIAO_API_AUTH_SCHEME: opts.authScheme,
    LINGQIAO_API_TIMEOUT_MS: String(opts.timeoutMs),
    ...(opts.path ? { LINGQIAO_API_TEST_PATH: opts.path } : {})
  };
  let extraPayload;
  if (opts.payload) extraPayload = JSON.parse(opts.payload);

  const primary = await probeLingqiaoApi(env, {
    method: opts.method,
    path: opts.path || undefined,
    traceId,
    timeoutMs: opts.timeoutMs,
    payload: opts.method === 'POST' ? (extraPayload ?? { ping: true, echo: 'suishouji-direct-e2e' }) : undefined
  });

  const scenarios = [];
  const addScenario = (name, expected, actual, latencyMs, passed) => {
    scenarios.push({ name, expected, actual, latency_ms: latencyMs, passed });
  };

  // Negative auth check with invalid key
  const badKeyProbe = await probeLingqiaoApi(
    { ...env, LINGQIAO_INTEGRATION_TEST_KEY: 'invalid_key_e2e_negative_check_0000' },
    { method: opts.method, path: opts.path || undefined, traceId: `${traceId}_badkey`, timeoutMs: opts.timeoutMs }
  );
  const badKeyRejected = [401, 403].includes(badKeyProbe.body.upstream_status);
  addScenario(
    '错误密钥负向鉴权校验',
    'upstream HTTP 401 或 403',
    `proxy=${badKeyProbe.httpStatus}, upstream=${badKeyProbe.body.upstream_status}, error=${badKeyProbe.body.error}`,
    badKeyProbe.body.latency_ms,
    badKeyRejected
  );

  // Missing config check
  const missingProbe = await probeLingqiaoApi(
    { LINGQIAO_API_BASE_URL: opts.lingqiaoBase },
    { method: opts.method, traceId: `${traceId}_nokey` }
  );
  addScenario(
    '缺失密钥配置拦截',
    'HTTP 503 & error=LINGQIAO_NOT_CONFIGURED',
    `HTTP ${missingProbe.httpStatus}, error=${missingProbe.body.error}`,
    missingProbe.body.latency_ms,
    missingProbe.httpStatus === 503 && missingProbe.body.error === 'LINGQIAO_NOT_CONFIGURED'
  );

  const auth = lingqiaoResolveAuthScheme(opts.authScheme);
  const primaryOk = primary.httpStatus === 200 && primary.body.ok === true;
  return {
    mode: 'direct-upstream-e2e',
    executed_at: new Date().toISOString(),
    trace_id: traceId,
    passed: primaryOk && scenarios.every(s => s.passed),
    primary: {
      ok: primaryOk,
      error: primary.body.error,
      method: primary.body.request?.method || opts.method,
      path: primary.body.request?.path || opts.path || '(default)',
      target_origin: primary.body.request?.target_origin || null,
      auth_masked: `${auth.headerName} (${lingqiaoMaskKey(opts.lingqiaoKey)})`,
      proxy_http_status: null,
      upstream_http_status: primary.body.upstream_status,
      latency_ms: primary.body.latency_ms,
      response_summary: primary.body.upstream?.summary ?? primary.body
    },
    scenarios
  };
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  let report;
  if (opts.mock) {
    report = await runMockE2E(opts);
  } else if (opts.direct) {
    if (!opts.lingqiaoBase || !opts.lingqiaoKey) {
      throw new Error('直连模式必须提供 --lingqiao-base (或 LINGQIAO_API_BASE_URL) 与 --lingqiao-key (或 LINGQIAO_INTEGRATION_TEST_KEY)');
    }
    report = await runDirectE2E(opts);
  } else if (opts.suishoujiBase) {
    report = await runProxyE2E(opts);
  } else {
    printHelp();
    throw new Error('请指定运行模式：--mock（本地全场景自测）、--suishouji-base <url>（经随手记代理实测）或 --direct（直连灵桥实测）');
  }

  if (opts.reportOut) {
    await mkdir(dirname(opts.reportOut), { recursive: true });
    await writeFile(opts.reportOut, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatMarkdownReport(report));
    console.log('```json\n' + JSON.stringify(report, null, 2) + '\n```');
  }

  if (!report.passed) {
    process.exitCode = 1;
  }
}

main().catch(err => {
  console.error('E2E 校验执行异常:', lingqiaoSanitizeString(err?.message || String(err)));
  process.exit(1);
});
