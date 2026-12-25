#!/usr/bin/env node
/**
 * 随手记（solo-content-workspace）侧接入灵桥新 API 一键端到端验证与脱敏实证报告脚本
 * 对齐契约：
 *   - GET/HEAD /api/v1/integrations/suishouji/health[?trace_id=...]
 *   - POST     /api/v1/integrations/suishouji/probe (JSON { trace_id, payload }, <=16KB)
 *   - Auth:    Authorization: Bearer <KEY> 或 X-Suishouji-Test-Key: <KEY>
 *
 * 用法示例：
 *   1) 本地内置 Mock 全场景自测（零外网依赖）：
 *      node scripts/test-lingqiao-api-e2e.mjs --mock
 *
 *   2) 真实跨站代理端到端实测（经由随手记预览/Worker 代理路由调用灵桥 Staging/生产）：
 *      node scripts/test-lingqiao-api-e2e.mjs \
 *        --suishouji-base http://127.0.0.1:8768 \
 *        --lingqiao-base https://lingqiao-staging.duibiao-ads.workers.dev \
 *        --key-file /Users/mac/.config/lingqiao/suishouji-staging-test.key \
 *        --md-out docs/lingqiao-api-e2e-evidence-288.md
 *
 *   3) 使用随手记客户端封装直连灵桥 API：
 *      LINGQIAO_API_BASE_URL=https://lingqiao-staging.duibiao-ads.workers.dev \
 *        node scripts/test-lingqiao-api-e2e.mjs --direct \
 *        --key-file /Users/mac/.config/lingqiao/suishouji-staging-test.key
 */

import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  handleLingqiaoIntegrationApi,
  probeLingqiaoApi,
  lingqiaoGenerateTraceId,
  lingqiaoFormatMaskedAuth,
  lingqiaoSanitizeString,
  lingqiaoSanitizeValue
} from '../src/integrations/lingqiao-client.mjs';

const OFFICIAL_HEALTH_PATH = '/api/v1/integrations/suishouji/health';
const OFFICIAL_PROBE_PATH = '/api/v1/integrations/suishouji/probe';

function parseCliArgs(argv) {
  const opts = {
    mock: false,
    direct: false,
    json: false,
    help: false,
    suishoujiBase: process.env.SUISHOUJI_BASE_URL || '',
    endpoint: process.env.LINGQIAO_PROXY_ENDPOINT || '/api/integrations/lingqiao/test',
    apexEndpoint: '/api/studio-v2/integrations/lingqiao/test',
    probeToken: process.env.LINGQIAO_PROXY_ACCESS_TOKEN || '',
    lingqiaoBase: process.env.LINGQIAO_API_BASE_URL || '',
    lingqiaoKey: process.env.LINGQIAO_INTEGRATION_TEST_KEY || process.env.LINGQIAO_TEST_API_KEY || '',
    keyFile: process.env.LINGQIAO_KEY_FILE || '',
    authScheme: process.env.LINGQIAO_API_AUTH_SCHEME || 'bearer',
    timeoutMs: process.env.LINGQIAO_API_TIMEOUT_MS ? Number(process.env.LINGQIAO_API_TIMEOUT_MS) : 8000,
    traceId: '',
    reportOut: '',
    mdOut: ''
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
    else if (arg === '--apex-endpoint') opts.apexEndpoint = next();
    else if (arg === '--probe-token') opts.probeToken = next();
    else if (arg === '--lingqiao-base') opts.lingqiaoBase = next();
    else if (arg === '--lingqiao-key') opts.lingqiaoKey = next();
    else if (arg === '--key-file') opts.keyFile = next();
    else if (arg === '--auth-scheme') opts.authScheme = next();
    else if (arg === '--timeout-ms') opts.timeoutMs = Number(next());
    else if (arg === '--trace-id') opts.traceId = next();
    else if (arg === '--report-out') opts.reportOut = next();
    else if (arg === '--md-out') opts.mdOut = next();
    else throw new Error(`未知参数: ${arg}`);
  }
  return opts;
}

function printHelp() {
  console.log(`随手记 ↔ 灵桥 API 一键端到端验证与脱敏实证工具

选项：
  --mock                      本地 Mock 全场景自测（对齐灵桥正式契约）
  --suishouji-base <url>      随手记 Worker 基址（如 http://127.0.0.1:8768 或 https://work.suishouji.wang）
  --endpoint <path>           随手记主代理路径（默认 /api/integrations/lingqiao/test）
  --apex-endpoint <path>      随手记根域别名路径（默认 /api/studio-v2/integrations/lingqiao/test）
  --probe-token <token>       若启用 LINGQIAO_PROXY_ACCESS_TOKEN，通过此参数或环境变量传入
  --direct                    直连模式：使用随手记客户端封装直连灵桥上游并跑错误场景校验
  --lingqiao-base <url>       灵桥 API 基址（用于直连或补充上游负向 401/403/400 校验）
  --lingqiao-key <key>        灵桥联调密钥（建议优先用环境变量或 --key-file，勿落盘）
  --key-file <path>           运行时安全读取密钥文件（绝不回显或写入报告）
  --auth-scheme <scheme>      鉴权方式：bearer（默认）| x-suishouji-test-key | both
  --timeout-ms <ms>           默认超时毫秒数（默认 8000）
  --trace-id <id>             自定义主追踪号前缀
  --report-out <file>         将脱敏 JSON 实证报告落盘到指定路径
  --md-out <file>             将脱敏 Markdown 实证报告落盘到指定路径
  --json                      仅在 stdout 输出 JSON 报告
  -h, --help                  显示帮助
`);
}

function deriveStatusEndpoint(testEndpoint) {
  return testEndpoint.endsWith('/test')
    ? testEndpoint.slice(0, -'/test'.length) + '/status'
    : '/api/integrations/lingqiao/status';
}

function deepEqualJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function formatMarkdownReport(report) {
  const lines = [
    '# 随手记 ↔ 灵桥专属联调 API 跨站端到端脱敏实证报告（Item 288）',
    '',
    `- **执行模式**: \`${report.mode}\``,
    `- **执行时间**: \`${report.executed_at}\``,
    `- **随手记侧入口**: \`${report.suishouji_base || 'in-process'}\``,
    `- **灵桥目标基址**: \`${report.lingqiao_base || 'n/a'}\``,
    `- **主追踪号前缀**: \`${report.trace_id}\``,
    `- **脱敏校验**: ${report.secret_leak_free ? 'PASS（全文零明文 Key 泄露）' : 'FAIL（检测到敏感泄露）'}`,
    `- **总判定**: ${report.passed ? 'PASS（全部用例通过）' : 'FAIL（存在未通过项）'}`,
    '',
    '## 一、端到端实测结果汇总表',
    '',
    '| # | 用例名称 | 请求方法与路径 | 脱敏鉴权方式 | 随手记/上游状态码 | 耗时 | 关键响应摘要 | 结论 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |'
  ];

  report.cases.forEach((c, idx) => {
    const statusText = c.proxy_http_status !== null && c.proxy_http_status !== undefined
      ? `proxy=${c.proxy_http_status} / upstream=${c.upstream_http_status ?? 'none'}`
      : `upstream=${c.upstream_http_status ?? 'none'}`;
    const summaryText = String(c.summary_note || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
    lines.push(
      `| ${idx + 1} | ${c.name} | \`${c.method} ${c.path}\` | \`${c.auth_masked}\` | \`${statusText}\` | \`${c.latency_ms} ms\` | ${summaryText} | **${c.passed ? 'PASS' : 'FAIL'}** |`
    );
  });

  lines.push('', '## 二、核心正向用例脱敏响应摘要', '');

  for (const key of ['health_bearer', 'health_header', 'probe_post', 'status_check']) {
    const item = report.highlights?.[key];
    if (!item) continue;
    lines.push(
      `### ${item.title}`,
      `- 请求：\`${item.method} ${item.path}\`（鉴权：\`${item.auth_masked}\`，耗时：\`${item.latency_ms} ms\`）`,
      `- 状态码：代理 \`${item.proxy_http_status ?? 'direct'}\` / 上游 \`${item.upstream_http_status ?? 'none'}\``,
      '```json',
      JSON.stringify(item.response_summary, null, 2),
      '```',
      ''
    );
  }

  lines.push(
    '## 三、财务与流水隔离核验',
    '',
    `- \`isolation.is_test === 1\`：${report.isolation_audit?.is_test_ok ? 'PASS' : 'FAIL'}`,
    `- \`isolation.charged_micros === 0\` & \`billing_mode === "zero_charge_sandbox"\`：${report.isolation_audit?.zero_charge_ok ? 'PASS' : 'FAIL'}`,
    `- \`isolation.touches_real_balance === false\`：${report.isolation_audit?.no_real_balance_touch ? 'PASS' : 'FAIL'}`,
    `- \`isolation.audit_logged === true\`（POST probe）：${report.isolation_audit?.probe_audit_logged ? 'PASS' : 'FAIL'}`,
    `- \`catalog_stats\`：\`ready_platforms=${report.isolation_audit?.ready_platforms ?? 'n/a'}\`，\`ready_capabilities=${report.isolation_audit?.ready_capabilities ?? 'n/a'}\``,
    ''
  );
  return lines.join('\n');
}

function assertZeroSecretLeak(report, rawSecret) {
  if (!rawSecret || rawSecret.length < 4) return true;
  const serialized = JSON.stringify(report);
  return !serialized.includes(rawSecret);
}

async function runMockE2E(opts) {
  const MOCK_SECRET = 'lq_mock_staging_secret_9876543210';
  const tracePrefix = opts.traceId || lingqiaoGenerateTraceId('ssj_e2e_mock');

  const mockUpstream = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const auth = req.headers.authorization || '';
    const customKey = req.headers['x-suishouji-test-key'] || '';
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const rawBody = Buffer.concat(chunks).toString('utf8');

    const sendJson = (status, data) => {
      res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex, nofollow',
        'x-lingqiao-billing-mode': 'zero_charge_sandbox',
        'x-lingqiao-integration-channel': 'suishouji_test'
      });
      res.end(JSON.stringify(data));
    };

    const providedKey = auth.startsWith('Bearer ') ? auth.slice(7).trim() : String(customKey || '').trim();
    if (!providedKey) {
      return sendJson(401, { ok: false, error: 'missing_api_key', message: 'missing auth header' });
    }
    if (providedKey !== MOCK_SECRET) {
      return sendJson(403, { ok: false, error: 'invalid_api_key', message: 'invalid test key' });
    }

    const basePayload = (traceId, payloadVal, auditLogged) => ({
      ok: true,
      request_id: 'ssj-mock-req-001',
      env: 'staging-mock',
      version: 'v40.27',
      commit: '51c4f94',
      server_time: new Date().toISOString(),
      isolation: {
        is_test: 1,
        channel: 'suishouji_test',
        billing_mode: 'zero_charge_sandbox',
        charged_micros: 0,
        charged_cny: '0.00',
        touches_real_balance: false,
        audit_logged: auditLogged
      },
      echo: {
        trace_id: traceId,
        ...(payloadVal !== undefined ? { payload: payloadVal } : {})
      },
      catalog_stats: {
        ready_platforms: 102,
        ready_capabilities: 172,
        total_listed_platforms: 102,
        total_listed_actions: 172,
        categories_count: 10,
        sample_platforms: ['xiaohongshu', 'douyin', 'bilibili', 'weibo', 'zhihu']
      },
      latency_ms: 2
    });

    if (u.pathname === OFFICIAL_HEALTH_PATH) {
      const qTrace = u.searchParams.get('trace_id') || '';
      if (qTrace && !/^[A-Za-z0-9._:-]{1,128}$/.test(qTrace)) {
        return sendJson(400, { ok: false, error: 'invalid_trace_id' });
      }
      if (u.searchParams.get('slow') === '1') {
        await new Promise(r => setTimeout(r, 800));
      }
      return sendJson(200, basePayload(qTrace || 'mock-health', undefined, true));
    }

    if (u.pathname === OFFICIAL_PROBE_PATH) {
      if (req.method !== 'POST') return sendJson(405, { ok: false, error: 'method_not_allowed' });
      let parsed;
      try { parsed = JSON.parse(rawBody); } catch { return sendJson(400, { ok: false, error: 'invalid_json' }); }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return sendJson(400, { ok: false, error: 'invalid_json' });
      }
      if (parsed.trace_id && !/^[A-Za-z0-9._:-]{1,128}$/.test(String(parsed.trace_id))) {
        return sendJson(400, { ok: false, error: 'invalid_trace_id' });
      }
      return sendJson(200, basePayload(parsed.trace_id || 'mock-probe', parsed.payload, true));
    }

    return sendJson(404, { ok: false, error: 'not_found' });
  });

  await new Promise(resolve => mockUpstream.listen(0, '127.0.0.1', resolve));
  const { port } = mockUpstream.address();
  const lingqiaoBase = `http://127.0.0.1:${port}`;
  const env = {
    LINGQIAO_API_BASE_URL: lingqiaoBase,
    LINGQIAO_INTEGRATION_TEST_KEY: MOCK_SECRET
  };

  // Start a local suishouji proxy HTTP server wrapping handleLingqiaoIntegrationApi
  const suishoujiMock = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
    const request = new Request(url, { method: req.method, headers: req.headers, body });
    const response = await handleLingqiaoIntegrationApi(request, env, url);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise(resolve => suishoujiMock.listen(0, '127.0.0.1', resolve));
  const suishoujiPort = suishoujiMock.address().port;

  try {
    return await runProxyE2E({
      ...opts,
      modeOverride: 'mock-self-test',
      suishoujiBase: `http://127.0.0.1:${suishoujiPort}`,
      lingqiaoBase,
      lingqiaoKey: MOCK_SECRET,
      traceId: tracePrefix,
      slowPathForTimeout: `${OFFICIAL_HEALTH_PATH}?slow=1`,
      shortTimeoutMs: 50
    });
  } finally {
    await Promise.all([
      new Promise(r => suishoujiMock.close(r)),
      new Promise(r => mockUpstream.close(r))
    ]);
  }
}

async function runProxyE2E(opts) {
  const suishoujiBase = opts.suishoujiBase.replace(/\/+$/, '');
  const primaryEndpoint = opts.endpoint.startsWith('/') ? opts.endpoint : `/${opts.endpoint}`;
  const apexEndpoint = opts.apexEndpoint.startsWith('/') ? opts.apexEndpoint : `/${opts.apexEndpoint}`;
  const statusEndpoint = deriveStatusEndpoint(primaryEndpoint);
  const tracePrefix = opts.traceId || lingqiaoGenerateTraceId('ssj_e2e');
  const rawSecret = opts.lingqiaoKey || '';

  const commonHeaders = { 'Accept': 'application/json' };
  if (opts.probeToken) commonHeaders['X-Suishouji-Probe-Token'] = opts.probeToken;

  const cases = [];
  const highlights = {};

  // Case 1: GET /api/integrations/lingqiao/status
  {
    const t0 = performance.now();
    const res = await fetch(`${suishoujiBase}${statusEndpoint}`, { headers: commonHeaders, signal: AbortSignal.timeout(opts.timeoutMs) });
    const ms = Math.round(performance.now() - t0);
    const data = await res.json().catch(() => ({}));
    const noLeak = !rawSecret || !JSON.stringify(data).includes(rawSecret);
    const ok = res.status === 200 && data.ok === true && data.configured === true && noLeak;
    cases.push({
      name: '配置状态查询（脱敏无明文）',
      method: 'GET',
      path: statusEndpoint,
      auth_masked: data.authMasked || 'none',
      proxy_http_status: res.status,
      upstream_http_status: null,
      latency_ms: ms,
      summary_note: `configured=${data.configured}, origin=${data.baseUrlOrigin}, auth=${data.authMasked}`,
      passed: ok
    });
    highlights.status_check = {
      title: '配置状态查询（GET /api/integrations/lingqiao/status）',
      method: 'GET',
      path: statusEndpoint,
      auth_masked: data.authMasked || 'none',
      proxy_http_status: res.status,
      upstream_http_status: null,
      latency_ms: ms,
      response_summary: lingqiaoSanitizeValue(data, rawSecret)
    };
  }

  let healthSummary = null;
  // Case 2: Suishouji primary proxy -> Lingqiao GET /health (Bearer)
  {
    const traceId = `${tracePrefix}_health_bearer`;
    const qs = new URLSearchParams({ trace_id: traceId, auth_scheme: 'bearer' });
    const reqPath = `${primaryEndpoint}?${qs.toString()}`;
    const t0 = performance.now();
    const res = await fetch(`${suishoujiBase}${reqPath}`, { headers: commonHeaders, signal: AbortSignal.timeout(opts.timeoutMs + 2000) });
    const ms = Math.round(performance.now() - t0);
    const data = await res.json().catch(() => ({}));
    const sum = data?.upstream?.summary || {};
    healthSummary = sum;
    const ok = res.status === 200
      && data.ok === true
      && data.upstream_status === 200
      && sum.ok === true
      && sum.isolation?.is_test === 1
      && sum.isolation?.charged_micros === 0
      && sum.isolation?.billing_mode === 'zero_charge_sandbox'
      && sum.isolation?.touches_real_balance === false
      && sum.echo?.trace_id === traceId
      && Number(sum.catalog_stats?.ready_platforms) >= 102
      && Number(sum.catalog_stats?.ready_capabilities) >= 171
      && (!rawSecret || !JSON.stringify(data).includes(rawSecret));
    cases.push({
      name: '代理 GET /health（Bearer 鉴权）',
      method: 'GET',
      path: `${primaryEndpoint} -> ${OFFICIAL_HEALTH_PATH}`,
      auth_masked: data.request?.auth_masked || 'Bearer ***',
      proxy_http_status: res.status,
      upstream_http_status: data.upstream_status ?? null,
      latency_ms: data.latency_ms ?? ms,
      summary_note: `ok=${sum.ok}, env=${sum.env}, is_test=${sum.isolation?.is_test}, charged_micros=${sum.isolation?.charged_micros}, platforms=${sum.catalog_stats?.ready_platforms}, capabilities=${sum.catalog_stats?.ready_capabilities}`,
      passed: ok
    });
    highlights.health_bearer = {
      title: '随手记代理 → 灵桥 GET /api/v1/integrations/suishouji/health（Bearer）',
      method: 'GET',
      path: `${primaryEndpoint} -> ${data.request?.path || OFFICIAL_HEALTH_PATH}`,
      auth_masked: data.request?.auth_masked || 'Bearer ***',
      proxy_http_status: res.status,
      upstream_http_status: data.upstream_status ?? null,
      latency_ms: data.latency_ms ?? ms,
      response_summary: lingqiaoSanitizeValue(sum, rawSecret)
    };
  }

  // Case 3: Suishouji apex alias -> Lingqiao GET /health (X-Suishouji-Test-Key)
  {
    const traceId = `${tracePrefix}_health_header`;
    const qs = new URLSearchParams({ trace_id: traceId, auth_scheme: 'x-suishouji-test-key' });
    const reqPath = `${apexEndpoint}?${qs.toString()}`;
    const t0 = performance.now();
    const res = await fetch(`${suishoujiBase}${reqPath}`, { headers: commonHeaders, signal: AbortSignal.timeout(opts.timeoutMs + 2000) });
    const ms = Math.round(performance.now() - t0);
    const data = await res.json().catch(() => ({}));
    const sum = data?.upstream?.summary || {};
    const ok = res.status === 200
      && data.ok === true
      && data.upstream_status === 200
      && data.request?.auth_scheme === 'x-suishouji-test-key'
      && sum.ok === true
      && sum.isolation?.is_test === 1
      && sum.isolation?.charged_micros === 0
      && sum.echo?.trace_id === traceId
      && (!rawSecret || !JSON.stringify(data).includes(rawSecret));
    cases.push({
      name: '根域别名 GET /health（X-Suishouji-Test-Key）',
      method: 'GET',
      path: `${apexEndpoint} -> ${OFFICIAL_HEALTH_PATH}`,
      auth_masked: data.request?.auth_masked || 'X-Suishouji-Test-Key: ***',
      proxy_http_status: res.status,
      upstream_http_status: data.upstream_status ?? null,
      latency_ms: data.latency_ms ?? ms,
      summary_note: `ok=${sum.ok}, auth_header=${data.request?.auth_header}, echo.trace_id=${sum.echo?.trace_id}`,
      passed: ok
    });
    highlights.health_header = {
      title: '根域别名代理 → 灵桥 GET /api/v1/integrations/suishouji/health（X-Suishouji-Test-Key）',
      method: 'GET',
      path: `${apexEndpoint} -> ${data.request?.path || OFFICIAL_HEALTH_PATH}`,
      auth_masked: data.request?.auth_masked || 'X-Suishouji-Test-Key: ***',
      proxy_http_status: res.status,
      upstream_http_status: data.upstream_status ?? null,
      latency_ms: data.latency_ms ?? ms,
      response_summary: lingqiaoSanitizeValue(sum, rawSecret)
    };
  }

  let probeSummary = null;
  // Case 4: Suishouji proxy -> Lingqiao POST /probe (echo + audit_logged + zero_charge_sandbox)
  {
    const traceId = `${tracePrefix}_probe_post`;
    const sentPayload = {
      source: 'suishouji.wang',
      scenario: 'cross_site_probe_item_288',
      check_fields: ['echo', 'isolation', 'audit_logged'],
      nested: { seq: 1, zero_charge: true }
    };
    const t0 = performance.now();
    const res = await fetch(`${suishoujiBase}${primaryEndpoint}`, {
      method: 'POST',
      headers: { ...commonHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ trace_id: traceId, payload: sentPayload }),
      signal: AbortSignal.timeout(opts.timeoutMs + 2000)
    });
    const ms = Math.round(performance.now() - t0);
    const data = await res.json().catch(() => ({}));
    const sum = data?.upstream?.summary || {};
    probeSummary = sum;
    const echoMatches = sum.echo?.trace_id === traceId && deepEqualJson(sum.echo?.payload, sentPayload);
    const ok = res.status === 200
      && data.ok === true
      && data.upstream_status === 200
      && sum.ok === true
      && echoMatches
      && sum.isolation?.is_test === 1
      && sum.isolation?.charged_micros === 0
      && sum.isolation?.billing_mode === 'zero_charge_sandbox'
      && sum.isolation?.touches_real_balance === false
      && sum.isolation?.audit_logged === true
      && (!rawSecret || !JSON.stringify(data).includes(rawSecret));
    cases.push({
      name: '代理 POST /probe（trace_id & payload 回显 + 零扣费审计）',
      method: 'POST',
      path: `${primaryEndpoint} -> ${OFFICIAL_PROBE_PATH}`,
      auth_masked: data.request?.auth_masked || 'Bearer ***',
      proxy_http_status: res.status,
      upstream_http_status: data.upstream_status ?? null,
      latency_ms: data.latency_ms ?? ms,
      summary_note: `echo_match=${echoMatches}, audit_logged=${sum.isolation?.audit_logged}, billing_mode=${sum.isolation?.billing_mode}, charged_micros=${sum.isolation?.charged_micros}`,
      passed: ok
    });
    highlights.probe_post = {
      title: '随手记代理 → 灵桥 POST /api/v1/integrations/suishouji/probe',
      method: 'POST',
      path: `${primaryEndpoint} -> ${data.request?.path || OFFICIAL_PROBE_PATH}`,
      auth_masked: data.request?.auth_masked || 'Bearer ***',
      proxy_http_status: res.status,
      upstream_http_status: data.upstream_status ?? null,
      latency_ms: data.latency_ms ?? ms,
      response_summary: lingqiaoSanitizeValue(sum, rawSecret)
    };
  }

  // Case 5: Suishouji apex alias POST /probe
  {
    const traceId = `${tracePrefix}_apex_probe`;
    const sentPayload = { source: 'suishouji.wang', route: 'apex_alias' };
    const t0 = performance.now();
    const res = await fetch(`${suishoujiBase}${apexEndpoint}`, {
      method: 'POST',
      headers: { ...commonHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ trace_id: traceId, payload: sentPayload }),
      signal: AbortSignal.timeout(opts.timeoutMs + 2000)
    });
    const ms = Math.round(performance.now() - t0);
    const data = await res.json().catch(() => ({}));
    const sum = data?.upstream?.summary || {};
    const ok = res.status === 200
      && data.ok === true
      && data.upstream_status === 200
      && sum.echo?.trace_id === traceId
      && deepEqualJson(sum.echo?.payload, sentPayload)
      && sum.isolation?.audit_logged === true;
    cases.push({
      name: '根域别名 POST /probe 回显校验',
      method: 'POST',
      path: `${apexEndpoint} -> ${OFFICIAL_PROBE_PATH}`,
      auth_masked: data.request?.auth_masked || 'Bearer ***',
      proxy_http_status: res.status,
      upstream_http_status: data.upstream_status ?? null,
      latency_ms: data.latency_ms ?? ms,
      summary_note: `echo.trace_id=${sum.echo?.trace_id}, audit_logged=${sum.isolation?.audit_logged}`,
      passed: ok
    });
  }

  // Case 6: Negative — Missing API Key directly against Lingqiao upstream (401 missing_api_key)
  if (opts.lingqiaoBase) {
    const lqBase = opts.lingqiaoBase.replace(/\/+$/, '');
    const t0 = performance.now();
    const res = await fetch(`${lqBase}${OFFICIAL_HEALTH_PATH}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(opts.timeoutMs)
    });
    const ms = Math.round(performance.now() - t0);
    const data = await res.json().catch(() => ({}));
    const ok = res.status === 401 && data.error === 'missing_api_key';
    cases.push({
      name: '负向校验：缺 Key 返回 401 missing_api_key',
      method: 'GET',
      path: OFFICIAL_HEALTH_PATH,
      auth_masked: '(none)',
      proxy_http_status: null,
      upstream_http_status: res.status,
      latency_ms: ms,
      summary_note: `error=${data.error}`,
      passed: ok
    });

    // Case 7: Negative — Wrong API Key via suishouji client module (proxy=502, upstream=403 invalid_api_key)
    const wrongKeyResult = await probeLingqiaoApi(
      {
        LINGQIAO_API_BASE_URL: lqBase,
        LINGQIAO_INTEGRATION_TEST_KEY: 'invalid_wrong_key_for_e2e_check_0000'
      },
      { method: 'GET', path: OFFICIAL_HEALTH_PATH, traceId: `${tracePrefix}_wrong_key` }
    );
    const wrongKeyErr = wrongKeyResult.body?.upstream?.summary?.error;
    const wrongOk = wrongKeyResult.httpStatus === 502
      && wrongKeyResult.body.upstream_status === 403
      && wrongKeyResult.body.error === 'UPSTREAM_FORBIDDEN'
      && wrongKeyErr === 'invalid_api_key';
    cases.push({
      name: '负向校验：错 Key 返回 403 invalid_api_key + 代理降级 502',
      method: 'GET',
      path: OFFICIAL_HEALTH_PATH,
      auth_masked: 'Bearer ***0000 (invalid)',
      proxy_http_status: wrongKeyResult.httpStatus,
      upstream_http_status: wrongKeyResult.body.upstream_status,
      latency_ms: wrongKeyResult.body.latency_ms,
      summary_note: `proxy_error=${wrongKeyResult.body.error}, upstream_error=${wrongKeyErr}`,
      passed: wrongOk
    });

    // Case 8: Negative — Upstream invalid trace_id directly against Lingqiao (400 invalid_trace_id)
    if (rawSecret) {
      const tBadTrace = performance.now();
      const resBadTrace = await fetch(`${lqBase}${OFFICIAL_HEALTH_PATH}?trace_id=${encodeURIComponent('bad trace!@#')}`, {
        method: 'GET',
        headers: { Accept: 'application/json', Authorization: `Bearer ${rawSecret}` },
        signal: AbortSignal.timeout(opts.timeoutMs)
      });
      const msBadTrace = Math.round(performance.now() - tBadTrace);
      const dataBadTrace = await resBadTrace.json().catch(() => ({}));
      cases.push({
        name: '负向校验：灵桥上游非法 trace_id 返回 400 invalid_trace_id',
        method: 'GET',
        path: `${OFFICIAL_HEALTH_PATH}?trace_id=bad%20trace!%40%23`,
        auth_masked: lingqiaoFormatMaskedAuth('bearer', rawSecret),
        proxy_http_status: null,
        upstream_http_status: resBadTrace.status,
        latency_ms: msBadTrace,
        summary_note: `error=${dataBadTrace.error}`,
        passed: resBadTrace.status === 400 && dataBadTrace.error === 'invalid_trace_id'
      });
    }
  }

  // Case 9: Negative — Proxy invalid trace_id (400 invalid_trace_id)
  {
    const t0 = performance.now();
    const res = await fetch(`${suishoujiBase}${primaryEndpoint}`, {
      method: 'POST',
      headers: { ...commonHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ trace_id: 'invalid trace !@#', payload: { x: 1 } }),
      signal: AbortSignal.timeout(opts.timeoutMs)
    });
    const ms = Math.round(performance.now() - t0);
    const data = await res.json().catch(() => ({}));
    cases.push({
      name: '负向校验：随手记代理非法 trace_id 拦截 400',
      method: 'POST',
      path: primaryEndpoint,
      auth_masked: '(proxy-guard)',
      proxy_http_status: res.status,
      upstream_http_status: null,
      latency_ms: ms,
      summary_note: `error=${data.error}`,
      passed: res.status === 400 && data.error === 'invalid_trace_id'
    });
  }

  // Case 10: Negative — Proxy invalid JSON (400 invalid_json)
  {
    const t0 = performance.now();
    const res = await fetch(`${suishoujiBase}${primaryEndpoint}`, {
      method: 'POST',
      headers: { ...commonHeaders, 'Content-Type': 'application/json' },
      body: '{broken-json',
      signal: AbortSignal.timeout(opts.timeoutMs)
    });
    const ms = Math.round(performance.now() - t0);
    const data = await res.json().catch(() => ({}));
    cases.push({
      name: '负向校验：随手记代理非法 JSON 拦截 400',
      method: 'POST',
      path: primaryEndpoint,
      auth_masked: '(proxy-guard)',
      proxy_http_status: res.status,
      upstream_http_status: null,
      latency_ms: ms,
      summary_note: `error=${data.error}`,
      passed: res.status === 400 && data.error === 'invalid_json'
    });
  }

  // Case 11: Negative — SSRF path guard (400 INVALID_PATH)
  {
    const t0 = performance.now();
    const res = await fetch(`${suishoujiBase}${primaryEndpoint}`, {
      method: 'POST',
      headers: { ...commonHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: '//evil.example/steal' }),
      signal: AbortSignal.timeout(opts.timeoutMs)
    });
    const ms = Math.round(performance.now() - t0);
    const data = await res.json().catch(() => ({}));
    cases.push({
      name: '负向校验：SSRF 越权路径拦截 400',
      method: 'POST',
      path: primaryEndpoint,
      auth_masked: '(proxy-guard)',
      proxy_http_status: res.status,
      upstream_http_status: null,
      latency_ms: ms,
      summary_note: `error=${data.error}`,
      passed: res.status === 400 && data.error === 'INVALID_PATH'
    });
  }

  // Case 12: Negative — Short timeout (1ms on live / 50ms on mock) verifying AbortController -> 504 UPSTREAM_TIMEOUT
  {
    const shortMs = opts.shortTimeoutMs || 1;
    const targetPath = opts.slowPathForTimeout || OFFICIAL_HEALTH_PATH;
    const t0 = performance.now();
    const res = await fetch(`${suishoujiBase}${primaryEndpoint}?timeout_ms=${shortMs}&path=${encodeURIComponent(targetPath)}&trace_id=${encodeURIComponent(`${tracePrefix}_timeout`)}`, {
      method: 'GET',
      headers: commonHeaders,
      signal: AbortSignal.timeout(opts.timeoutMs)
    });
    const ms = Math.round(performance.now() - t0);
    const data = await res.json().catch(() => ({}));
    const ok = res.status === 504 && data.ok === false && data.timeout === true && data.error === 'UPSTREAM_TIMEOUT';
    cases.push({
      name: `超时降级校验：AbortController (${shortMs}ms -> 504)`,
      method: 'GET',
      path: `${primaryEndpoint}?timeout_ms=${shortMs}`,
      auth_masked: data.request?.auth_masked || 'Bearer ***',
      proxy_http_status: res.status,
      upstream_http_status: data.upstream_status ?? null,
      latency_ms: data.latency_ms ?? ms,
      summary_note: `timeout=${data.timeout}, error=${data.error}`,
      passed: ok
    });
  }

  const isolationAudit = {
    is_test_ok: healthSummary?.isolation?.is_test === 1 && probeSummary?.isolation?.is_test === 1,
    zero_charge_ok:
      healthSummary?.isolation?.charged_micros === 0 &&
      probeSummary?.isolation?.charged_micros === 0 &&
      healthSummary?.isolation?.billing_mode === 'zero_charge_sandbox' &&
      probeSummary?.isolation?.billing_mode === 'zero_charge_sandbox',
    no_real_balance_touch:
      healthSummary?.isolation?.touches_real_balance === false &&
      probeSummary?.isolation?.touches_real_balance === false,
    probe_audit_logged: probeSummary?.isolation?.audit_logged === true,
    ready_platforms: healthSummary?.catalog_stats?.ready_platforms ?? null,
    ready_capabilities: healthSummary?.catalog_stats?.ready_capabilities ?? null
  };

  const report = {
    mode: opts.modeOverride || 'suishouji-proxy-cross-site-e2e',
    executed_at: new Date().toISOString(),
    suishouji_base: suishoujiBase,
    lingqiao_base: opts.lingqiaoBase || null,
    trace_id: tracePrefix,
    secret_leak_free: true,
    passed: false,
    isolation_audit: isolationAudit,
    highlights,
    cases
  };

  report.secret_leak_free = assertZeroSecretLeak(report, rawSecret);
  report.passed = report.secret_leak_free && cases.every(c => c.passed);
  return report;
}

async function runDirectE2E(opts) {
  const lqBase = opts.lingqiaoBase.replace(/\/+$/, '');
  const rawSecret = opts.lingqiaoKey;
  const tracePrefix = opts.traceId || lingqiaoGenerateTraceId('ssj_direct');
  const env = {
    LINGQIAO_API_BASE_URL: lqBase,
    LINGQIAO_INTEGRATION_TEST_KEY: rawSecret,
    LINGQIAO_API_AUTH_SCHEME: opts.authScheme,
    LINGQIAO_API_TIMEOUT_MS: String(opts.timeoutMs)
  };

  // Start ephemeral in-process HTTP proxy around handleLingqiaoIntegrationApi so we reuse the full matrix cleanly
  const proxyServer = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
    const request = new Request(url, { method: req.method, headers: req.headers, body });
    const response = await handleLingqiaoIntegrationApi(request, env, url);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise(r => proxyServer.listen(0, '127.0.0.1', r));
  const { port } = proxyServer.address();
  try {
    return await runProxyE2E({
      ...opts,
      modeOverride: 'direct-inprocess-proxy-e2e',
      suishoujiBase: `http://127.0.0.1:${port}`,
      lingqiaoBase: lqBase,
      lingqiaoKey: rawSecret,
      traceId: tracePrefix
    });
  } finally {
    await new Promise(r => proxyServer.close(r));
  }
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  if (opts.keyFile && !opts.lingqiaoKey) {
    const content = await readFile(opts.keyFile, 'utf8');
    opts.lingqiaoKey = content.trim();
  }

  let report;
  if (opts.mock) {
    report = await runMockE2E(opts);
  } else if (opts.direct) {
    if (!opts.lingqiaoBase || !opts.lingqiaoKey) {
      throw new Error('直连模式必须提供 --lingqiao-base 与 --key-file（或环境变量 LINGQIAO_INTEGRATION_TEST_KEY）');
    }
    report = await runDirectE2E(opts);
  } else if (opts.suishoujiBase) {
    report = await runProxyE2E(opts);
  } else {
    printHelp();
    throw new Error('请指定运行模式：--mock、--suishouji-base <url> 或 --direct');
  }

  const md = formatMarkdownReport(report);
  if (opts.lingqiaoKey && md.includes(opts.lingqiaoKey)) {
    throw new Error('安全中止：检测到报告包含明文密钥，拒绝输出');
  }

  if (opts.reportOut) {
    await mkdir(dirname(opts.reportOut), { recursive: true });
    await writeFile(opts.reportOut, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  if (opts.mdOut) {
    await mkdir(dirname(opts.mdOut), { recursive: true });
    await writeFile(opts.mdOut, md, 'utf8');
  }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(md);
  }

  if (!report.passed) {
    process.exitCode = 1;
  }
}

main().catch(err => {
  console.error('E2E 校验执行异常:', lingqiaoSanitizeString(err?.message || String(err)));
  process.exit(1);
});
