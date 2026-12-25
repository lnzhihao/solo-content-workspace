import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  handleLingqiaoIntegrationApi,
  probeLingqiaoApi,
  lingqiaoMaskKey,
  lingqiaoFormatMaskedAuth,
  lingqiaoNormalizeBaseUrl,
  lingqiaoValidateRelativePath,
  lingqiaoValidateTraceId,
  lingqiaoSanitizeValue
} from '../src/integrations/lingqiao-client.mjs';
import { patchLingqiaoWorker } from '../src/integrations/patch-lingqiao.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

async function startMockLingqiaoServer() {
  const secret = 'lq_unit_secret_token_abcdef9988';
  const requests = [];

  const server = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const bodyText = Buffer.concat(chunks).toString('utf8');
    requests.push({
      method: req.method,
      pathname: u.pathname,
      search: u.search,
      headers: { ...req.headers },
      bodyText
    });

    const json = (status, obj, extra = {}) => {
      res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex, nofollow',
        'x-lingqiao-billing-mode': 'zero_charge_sandbox',
        'x-lingqiao-integration-channel': 'suishouji_test',
        'x-trace-id': String(req.headers['x-trace-id'] || ''),
        ...extra
      });
      res.end(JSON.stringify(obj));
    };

    if (u.pathname === '/api/v1/integrations/suishouji/health') {
      const auth = req.headers.authorization || '';
      const headerKey = req.headers['x-suishouji-test-key'] || '';
      const provided = auth.startsWith('Bearer ') ? auth.slice(7).trim() : String(headerKey || '').trim();
      if (!provided) return json(401, { ok: false, error: 'missing_api_key' });
      if (provided !== secret) return json(403, { ok: false, error: 'invalid_api_key' });
      if (req.method === 'HEAD') {
        res.writeHead(200, {
          'x-lingqiao-billing-mode': 'zero_charge_sandbox',
          'x-lingqiao-integration-channel': 'suishouji_test'
        });
        res.end();
        return;
      }
      const qTrace = u.searchParams.get('trace_id') || '';
      return json(200, {
        ok: true,
        request_id: 'ssj-health-001',
        env: 'staging',
        version: 'v40.27',
        isolation: {
          is_test: 1,
          channel: 'suishouji_test',
          billing_mode: 'zero_charge_sandbox',
          charged_micros: 0,
          charged_cny: '0.00',
          touches_real_balance: false,
          audit_logged: true
        },
        echo: { trace_id: qTrace },
        catalog_stats: { ready_platforms: 102, ready_capabilities: 172 },
        latency_ms: 2
      });
    }

    if (u.pathname === '/api/v1/integrations/suishouji/probe') {
      const auth = req.headers.authorization || '';
      const headerKey = req.headers['x-suishouji-test-key'] || '';
      const provided = auth.startsWith('Bearer ') ? auth.slice(7).trim() : String(headerKey || '').trim();
      if (!provided) return json(401, { ok: false, error: 'missing_api_key' });
      if (provided !== secret) return json(403, { ok: false, error: 'invalid_api_key' });
      let parsed = null;
      try { parsed = bodyText ? JSON.parse(bodyText) : null; } catch { return json(400, { ok: false, error: 'invalid_json' }); }
      return json(200, {
        ok: true,
        request_id: 'ssj-probe-001',
        env: 'staging',
        version: 'v40.27',
        isolation: {
          is_test: 1,
          channel: 'suishouji_test',
          billing_mode: 'zero_charge_sandbox',
          charged_micros: 0,
          charged_cny: '0.00',
          touches_real_balance: false,
          audit_logged: true
        },
        echo: {
          trace_id: parsed?.trace_id || null,
          payload: parsed?.payload
        },
        token: secret,
        nested: { api_key: secret, note: `Bearer ${secret}` }
      });
    }

    if (u.pathname === '/api/test/401') {
      return json(401, { ok: false, error: 'missing_api_key', secret_echo: secret });
    }
    if (u.pathname === '/api/test/403') {
      return json(403, { ok: false, error: 'invalid_api_key', message: 'not allowed' });
    }
    if (u.pathname === '/api/test/429') {
      return json(429, { ok: false, error: 'RATE_LIMITED', retry_after: 5 });
    }
    if (u.pathname === '/api/test/500') {
      return json(500, { ok: false, error: 'UPSTREAM_CRASH', detail: 'boom' });
    }
    if (u.pathname === '/api/test/plain-text') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(`pong ok with accidental secret ${secret}`);
      return;
    }
    if (u.pathname === '/api/test/slow') {
      await new Promise(r => setTimeout(r, 800));
      return json(200, { ok: true, slow: true });
    }
    return json(404, { ok: false, error: 'NOT_FOUND' });
  });

  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    secret,
    requests,
    close: () => new Promise(r => server.close(r))
  };
}

test('lingqiao helpers validate URLs, paths, trace_id, key masking, and sanitize secrets', () => {
  assert.equal(lingqiaoMaskKey(''), 'missing');
  assert.equal(lingqiaoMaskKey('short'), '***');
  assert.equal(lingqiaoMaskKey('lq_test_secret_1234'), '***1234');
  assert.equal(lingqiaoFormatMaskedAuth('bearer', 'lq_test_secret_1234'), 'Bearer ***1234');
  assert.equal(lingqiaoFormatMaskedAuth('x-suishouji-test-key', 'lq_test_secret_1234'), 'X-Suishouji-Test-Key: ***1234');

  assert.equal(lingqiaoValidateTraceId('suishouji-e2e-20261225-001').ok, true);
  assert.equal(lingqiaoValidateTraceId('bad trace !@#').ok, false);
  assert.equal(lingqiaoValidateTraceId('bad trace !@#').error, 'invalid_trace_id');
  assert.equal(lingqiaoValidateTraceId('a'.repeat(129)).ok, false);

  assert.equal(lingqiaoNormalizeBaseUrl('https://lingqiao-staging.duibiao-ads.workers.dev/').baseUrl, 'https://lingqiao-staging.duibiao-ads.workers.dev');
  assert.equal(lingqiaoNormalizeBaseUrl('http://127.0.0.1:8787/').ok, true);
  assert.equal(lingqiaoNormalizeBaseUrl('http://api.example.com').ok, false);
  assert.equal(lingqiaoNormalizeBaseUrl('https://user:pass@api.example.com').ok, false);

  assert.equal(lingqiaoValidateRelativePath('/api/v1/integrations/suishouji/health').ok, true);
  assert.equal(lingqiaoValidateRelativePath('//evil.com/x').ok, false);
  assert.equal(lingqiaoValidateRelativePath('/api/../admin').ok, false);
  assert.equal(lingqiaoValidateRelativePath('https://evil.com/x').ok, false);

  const sanitized = lingqiaoSanitizeValue(
    { ok: true, access_token: 'secret_val', msg: 'Authorization Bearer abcdef123456 and mykey9999' },
    'mykey9999'
  );
  assert.equal(sanitized.access_token, '[REDACTED]');
  assert.ok(!JSON.stringify(sanitized).includes('mykey9999'));
  assert.ok(!JSON.stringify(sanitized).includes('abcdef123456'));
});

test('lingqiao proxy aligns with official health & probe contract, Bearer & X-Suishouji-Test-Key, and zero-charge isolation', async () => {
  const mock = await startMockLingqiaoServer();
  try {
    // 1. Unconfigured returns 503 cleanly
    const uncfgRes = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', { method: 'GET' }),
      {}
    );
    assert.equal(uncfgRes.status, 503);
    const uncfg = await uncfgRes.json();
    assert.equal(uncfg.ok, false);
    assert.equal(uncfg.error, 'LINGQIAO_NOT_CONFIGURED');
    assert.deepEqual(uncfg.missing, ['LINGQIAO_API_BASE_URL', 'LINGQIAO_INTEGRATION_TEST_KEY']);

    const env = {
      LINGQIAO_API_BASE_URL: mock.baseUrl,
      LINGQIAO_INTEGRATION_TEST_KEY: mock.secret
    };

    // 2. Status endpoint never leaks secret
    const stRes = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/status'),
      env
    );
    assert.equal(stRes.status, 200);
    const stJson = await stRes.json();
    assert.equal(stJson.configured, true);
    assert.equal(stJson.authMasked, 'Bearer ***9988');
    assert.equal(stJson.healthPath, '/api/v1/integrations/suishouji/health');
    assert.equal(stJson.probePath, '/api/v1/integrations/suishouji/probe');
    assert.ok(!JSON.stringify(stJson).includes(mock.secret));

    // 3. GET /test defaults to official GET /api/v1/integrations/suishouji/health?trace_id=...
    const healthRes = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test?trace_id=trace_health_01'),
      env
    );
    assert.equal(healthRes.status, 200);
    const healthData = await healthRes.json();
    assert.equal(healthData.ok, true);
    assert.equal(healthData.upstream_status, 200);
    assert.equal(healthData.upstream.summary.echo.trace_id, 'trace_health_01');
    assert.equal(healthData.upstream.isolation_verified.is_test_ok, true);
    assert.equal(healthData.upstream.isolation_verified.zero_charge_ok, true);
    assert.equal(healthData.upstream.isolation_verified.no_real_balance_touch, true);
    assert.equal(healthData.upstream.billing_mode_header, 'zero_charge_sandbox');
    assert.equal(mock.requests.at(-1).pathname, '/api/v1/integrations/suishouji/health');
    assert.equal(mock.requests.at(-1).headers.authorization, `Bearer ${mock.secret}`);

    // 4. GET apex alias with X-Suishouji-Test-Key auth scheme
    const headerRes = await handleLingqiaoIntegrationApi(
      new Request('https://suishouji.wang/api/studio-v2/integrations/lingqiao/test?trace_id=trace_header_02&auth_scheme=x-suishouji-test-key'),
      env
    );
    assert.equal(headerRes.status, 200);
    const headerData = await headerRes.json();
    assert.equal(headerData.request.auth_scheme, 'x-suishouji-test-key');
    assert.equal(headerData.request.auth_masked, 'X-Suishouji-Test-Key: ***9988');
    assert.equal(mock.requests.at(-1).headers['x-suishouji-test-key'], mock.secret);
    assert.equal(mock.requests.at(-1).headers.authorization, undefined);

    // 5. POST /test defaults to official POST /api/v1/integrations/suishouji/probe with { trace_id, payload }
    const sentPayload = { source: 'suishouji.wang', scenario: 'unit_probe' };
    const postRes = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ trace_id: 'trace_item288_post_01', payload: sentPayload })
      }),
      env
    );
    assert.equal(postRes.status, 200);
    assert.equal(postRes.headers.get('x-trace-id'), 'trace_item288_post_01');
    assert.equal(postRes.headers.get('x-upstream-status'), '200');
    const postData = await postRes.json();
    assert.equal(postData.ok, true);
    assert.equal(postData.upstream_status, 200);
    assert.equal(postData.upstream.summary.echo.trace_id, 'trace_item288_post_01');
    assert.deepEqual(postData.upstream.summary.echo.payload, sentPayload);
    assert.equal(postData.upstream.isolation_verified.audit_logged, true);
    assert.equal(postData.upstream.summary.token, '[REDACTED]');
    assert.equal(postData.upstream.summary.nested.api_key, '[REDACTED]');
    assert.ok(!JSON.stringify(postData).includes(mock.secret), 'raw secret must never appear in response');
    assert.equal(mock.requests.at(-1).pathname, '/api/v1/integrations/suishouji/probe');
    assert.deepEqual(JSON.parse(mock.requests.at(-1).bodyText), { trace_id: 'trace_item288_post_01', payload: sentPayload });

    // 6. Direct /health HEAD and /probe convenience endpoints
    const headRes = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/health', { method: 'HEAD' }),
      env
    );
    assert.equal(headRes.status, 200);
    assert.equal(headRes.headers.get('x-upstream-status'), '200');

    // 7. Plain-text 200 response sanitizes accidental secret echo
    const textRes = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test?path=/api/test/plain-text'),
      env
    );
    assert.equal(textRes.status, 200);
    const textData = await textRes.json();
    assert.equal(textData.upstream.json, false);
    assert.ok(textData.upstream.summary.raw_preview.includes('[REDACTED_KEY]'));
    assert.ok(!JSON.stringify(textData).includes(mock.secret));
  } finally {
    await mock.close();
  }
});

test('lingqiao proxy degrades gracefully on 401, 403, 4xx, 500, 1ms timeout, and network errors', async () => {
  const mock = await startMockLingqiaoServer();
  try {
    const env = {
      LINGQIAO_API_BASE_URL: mock.baseUrl,
      LINGQIAO_INTEGRATION_TEST_KEY: mock.secret
    };

    // 401
    const r401 = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test?path=/api/test/401'),
      env
    );
    assert.equal(r401.status, 502);
    assert.equal(r401.headers.get('x-upstream-status'), '401');
    const d401 = await r401.json();
    assert.equal(d401.ok, false);
    assert.equal(d401.degraded, true);
    assert.equal(d401.upstream_status, 401);
    assert.equal(d401.error, 'UPSTREAM_UNAUTHORIZED');
    assert.equal(d401.upstream.summary.error, 'missing_api_key');
    assert.ok(!JSON.stringify(d401).includes(mock.secret));

    // 403 via wrong key against official /health
    const r403 = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test'),
      { LINGQIAO_API_BASE_URL: mock.baseUrl, LINGQIAO_INTEGRATION_TEST_KEY: 'wrong_key_test_0000' }
    );
    assert.equal(r403.status, 502);
    const d403 = await r403.json();
    assert.equal(d403.upstream_status, 403);
    assert.equal(d403.error, 'UPSTREAM_FORBIDDEN');
    assert.equal(d403.upstream.summary.error, 'invalid_api_key');

    // 429 (4xx)
    const r429 = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test?path=/api/test/429'),
      env
    );
    assert.equal(r429.status, 502);
    const d429 = await r429.json();
    assert.equal(d429.upstream_status, 429);
    assert.equal(d429.error, 'UPSTREAM_CLIENT_ERROR');

    // 500 (5xx)
    const r500 = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test?path=/api/test/500'),
      env
    );
    assert.equal(r500.status, 502);
    const d500 = await r500.json();
    assert.equal(d500.upstream_status, 500);
    assert.equal(d500.error, 'UPSTREAM_SERVER_ERROR');

    // Short timeout (1ms AbortController)
    const rTimeout = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: '/api/test/slow', timeout_ms: 1 })
      }),
      env
    );
    assert.equal(rTimeout.status, 504);
    const dTimeout = await rTimeout.json();
    assert.equal(dTimeout.ok, false);
    assert.equal(dTimeout.timeout, true);
    assert.equal(dTimeout.error, 'UPSTREAM_TIMEOUT');
    assert.equal(dTimeout.upstream_status, null);

    // Network error
    const netResult = await probeLingqiaoApi(env, {
      method: 'GET',
      fetchImpl: async () => {
        throw new TypeError(`connect ECONNREFUSED using ${mock.secret}`);
      }
    });
    assert.equal(netResult.httpStatus, 502);
    assert.equal(netResult.body.ok, false);
    assert.equal(netResult.body.error, 'UPSTREAM_NETWORK_ERROR');
    assert.ok(!JSON.stringify(netResult.body).includes(mock.secret));
  } finally {
    await mock.close();
  }
});

test('lingqiao proxy enforces input validation, invalid_trace_id, 16KB limit, SSRF protection, and optional inbound token', async () => {
  const env = {
    LINGQIAO_API_BASE_URL: 'https://lingqiao-staging.duibiao-ads.workers.dev',
    LINGQIAO_INTEGRATION_TEST_KEY: 'lq_guard_secret_12345678',
    LINGQIAO_PROXY_ACCESS_TOKEN: 'probe_token_xyz_999'
  };

  // Missing / wrong inbound token -> 401
  assert.equal((await handleLingqiaoIntegrationApi(new Request('https://work.suishouji.wang/api/integrations/lingqiao/status'), env)).status, 401);
  assert.equal((await handleLingqiaoIntegrationApi(new Request('https://work.suishouji.wang/api/integrations/lingqiao/status', { headers: { 'x-suishouji-probe-token': 'wrong' } }), env)).status, 401);
  assert.equal((await handleLingqiaoIntegrationApi(new Request('https://work.suishouji.wang/api/integrations/lingqiao/status', { headers: { 'x-suishouji-probe-token': 'probe_token_xyz_999' } }), env)).status, 200);

  const authHeaders = { 'content-type': 'application/json', 'x-suishouji-probe-token': 'probe_token_xyz_999' };

  // Invalid JSON -> 400 invalid_json
  const badJson = await handleLingqiaoIntegrationApi(
    new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', { method: 'POST', headers: authHeaders, body: '{not-json' }),
    env
  );
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).error, 'invalid_json');

  // Invalid trace_id -> 400 invalid_trace_id
  const badTrace = await handleLingqiaoIntegrationApi(
    new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', { method: 'POST', headers: authHeaders, body: JSON.stringify({ trace_id: 'bad trace !@#' }) }),
    env
  );
  assert.equal(badTrace.status, 400);
  assert.equal((await badTrace.json()).error, 'invalid_trace_id');

  // Oversized body (>16KB) -> 400 payload_too_large
  const hugeBody = await handleLingqiaoIntegrationApi(
    new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ payload: { blob: 'x'.repeat(17000) } })
    }),
    env
  );
  assert.equal(hugeBody.status, 400);
  assert.equal((await hugeBody.json()).error, 'payload_too_large');

  // SSRF path -> 400 INVALID_PATH
  const ssrf = await handleLingqiaoIntegrationApi(
    new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', { method: 'POST', headers: authHeaders, body: JSON.stringify({ path: '//attacker.example/steal' }) }),
    env
  );
  assert.equal(ssrf.status, 400);
  assert.equal((await ssrf.json()).error, 'INVALID_PATH');

  // Unsupported method -> 405
  const del = await handleLingqiaoIntegrationApi(
    new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', { method: 'DELETE', headers: authHeaders }),
    env
  );
  assert.equal(del.status, 405);
});

test('built online-worker.mjs serves both /api/integrations/lingqiao/* and apex alias, and patchLingqiaoWorker is idempotent', async () => {
  execFileSync('node', ['scripts/build-online.mjs'], { cwd: REPO_ROOT, stdio: 'pipe' });
  const workerUrl = pathToFileURL(resolve(REPO_ROOT, 'build/online-worker.mjs')).href + '?v=' + Date.now();
  const worker = (await import(workerUrl)).default;

  const mock = await startMockLingqiaoServer();
  try {
    const env = {
      LINGQIAO_API_BASE_URL: mock.baseUrl,
      LINGQIAO_INTEGRATION_TEST_KEY: mock.secret
    };

    const statusRes = await worker.fetch(new Request('https://work.suishouji.wang/api/studio/status'), env, { waitUntil() {} });
    assert.equal(statusRes.status, 200);
    assert.equal((await statusRes.json()).lingqiao, true);

    const probeRes = await worker.fetch(
      new Request('https://suishouji.wang/api/studio-v2/integrations/lingqiao/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ trace_id: 'built_worker_e2e_01', payload: { source: 'suishouji.wang' } })
      }),
      env,
      { waitUntil() {} }
    );
    assert.equal(probeRes.status, 200);
    const probeData = await probeRes.json();
    assert.equal(probeData.ok, true);
    assert.equal(probeData.upstream_status, 200);
    assert.equal(probeData.upstream.summary.echo.trace_id, 'built_worker_e2e_01');
    assert.equal(probeData.upstream.isolation_verified.zero_charge_ok, true);

    const syntheticWorker = [
      'export default {async fetch(request,env,ctx){',
      '  const url = new URL(request.url);',
      "  if(url.pathname==='/api/usage/summary'&&request.method==='GET')return new Response('ok');",
      '  return new Response("not found", {status: 404});',
      '}}',
      'async function handleStudioV2(request, env, url) { return new Response("studio"); }'
    ].join('\n');
    const once = patchLingqiaoWorker(syntheticWorker);
    const twice = patchLingqiaoWorker(once);
    assert.equal(once, twice, 'patchLingqiaoWorker must be idempotent');

    const builtSource = await readFile(resolve(REPO_ROOT, 'build/online-worker.mjs'), 'utf8');
    assert.equal(patchLingqiaoWorker(builtSource), builtSource, 'already-bundled worker should not be double-injected');
  } finally {
    await mock.close();
  }
});
