import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  handleLingqiaoIntegrationApi,
  probeLingqiaoApi,
  lingqiaoMaskKey,
  lingqiaoNormalizeBaseUrl,
  lingqiaoValidateRelativePath,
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
        'x-trace-id': String(req.headers['x-trace-id'] || ''),
        ...extra
      });
      res.end(JSON.stringify(obj));
    };

    if (u.pathname === '/api/test/ok') {
      const auth = req.headers.authorization || '';
      const apiKeyHeader = req.headers['x-api-key'] || '';
      if (auth !== `Bearer ${secret}` && apiKeyHeader !== secret) {
        return json(401, { ok: false, error: 'UNAUTHORIZED' });
      }
      let parsed = null;
      try { parsed = bodyText ? JSON.parse(bodyText) : null; } catch { parsed = null; }
      return json(200, {
        ok: true,
        service: 'lingqiao',
        echo: parsed,
        token: secret,
        nested: { api_key: secret, note: `Bearer ${secret}` }
      });
    }

    if (u.pathname === '/api/test/401') {
      return json(401, { ok: false, error: 'INVALID_KEY', secret_echo: secret });
    }
    if (u.pathname === '/api/test/403') {
      return json(403, { ok: false, error: 'FORBIDDEN', message: 'not allowed' });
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
      await new Promise(r => setTimeout(r, 1200));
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

test('lingqiao helpers validate URLs, paths, key masking, and sanitize secrets', () => {
  assert.equal(lingqiaoMaskKey(''), 'missing');
  assert.equal(lingqiaoMaskKey('short'), '****');
  assert.equal(lingqiaoMaskKey('lq_test_secret_1234'), 'lq****1234');

  assert.equal(lingqiaoNormalizeBaseUrl('https://api.lingqiao.ai/v1/').baseUrl, 'https://api.lingqiao.ai/v1');
  assert.equal(lingqiaoNormalizeBaseUrl('http://127.0.0.1:8787/').ok, true);
  assert.equal(lingqiaoNormalizeBaseUrl('http://api.example.com').ok, false);
  assert.equal(lingqiaoNormalizeBaseUrl('https://user:pass@api.example.com').ok, false);

  assert.equal(lingqiaoValidateRelativePath('/api/integrations/suishouji/test').ok, true);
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

test('lingqiao proxy handles unconfigured env, status endpoint, 200 GET/POST, auth schemes, and sanitization', async () => {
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
      LINGQIAO_INTEGRATION_TEST_KEY: mock.secret,
      LINGQIAO_API_TEST_PATH: '/api/test/ok'
    };

    // 2. Status endpoint never leaks secret
    const stRes = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/status'),
      env
    );
    assert.equal(stRes.status, 200);
    const stJson = await stRes.json();
    assert.equal(stJson.configured, true);
    assert.equal(stJson.authMasked, 'lq****9988');
    assert.ok(!JSON.stringify(stJson).includes(mock.secret));

    // 3. POST 200 with trace_id propagation & secret redaction
    const postRes = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ trace_id: 'trace_item288_post_01', payload: { hello: 'lingqiao' } })
      }),
      env
    );
    assert.equal(postRes.status, 200);
    assert.equal(postRes.headers.get('x-trace-id'), 'trace_item288_post_01');
    assert.equal(postRes.headers.get('x-upstream-status'), '200');
    const postData = await postRes.json();
    assert.equal(postData.ok, true);
    assert.equal(postData.upstream_status, 200);
    assert.equal(postData.trace_id, 'trace_item288_post_01');
    assert.ok(typeof postData.latency_ms === 'number' && postData.latency_ms >= 0);
    assert.equal(postData.upstream.summary.token, '[REDACTED]');
    assert.equal(postData.upstream.summary.nested.api_key, '[REDACTED]');
    assert.equal(postData.upstream.summary.echo.trace_id, 'trace_item288_post_01');
    assert.ok(!JSON.stringify(postData).includes(mock.secret), 'raw secret must never appear in response');

    // Verify upstream received Bearer + X-Trace-Id + trace_id in JSON body
    const lastReq = mock.requests.at(-1);
    assert.equal(lastReq.method, 'POST');
    assert.equal(lastReq.headers.authorization, `Bearer ${mock.secret}`);
    assert.equal(lastReq.headers['x-trace-id'], 'trace_item288_post_01');
    assert.equal(JSON.parse(lastReq.bodyText).trace_id, 'trace_item288_post_01');

    // 4. GET 200 via apex alias + x-api-key scheme
    const getRes = await handleLingqiaoIntegrationApi(
      new Request('https://suishouji.wang/api/studio-v2/integrations/lingqiao/test?trace_id=trace_item288_get_02'),
      { ...env, LINGQIAO_API_AUTH_SCHEME: 'x-api-key' }
    );
    assert.equal(getRes.status, 200);
    const getData = await getRes.json();
    assert.equal(getData.ok, true);
    assert.equal(getData.request.auth_scheme, 'x-api-key');
    assert.equal(mock.requests.at(-1).headers['x-api-key'], mock.secret);
    assert.equal(mock.requests.at(-1).headers.authorization, undefined);

    // 5. Plain-text 200 response sanitizes accidental secret echo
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

test('lingqiao proxy degrades gracefully on 401, 403, 4xx, 500, timeout, and network errors', async () => {
  const mock = await startMockLingqiaoServer();
  try {
    const env = {
      LINGQIAO_API_BASE_URL: mock.baseUrl,
      LINGQIAO_INTEGRATION_TEST_KEY: mock.secret,
      LINGQIAO_API_TEST_PATH: '/api/test/ok'
    };

    // 401
    const r401 = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: '/api/test/401' })
      }),
      env
    );
    assert.equal(r401.status, 502);
    assert.equal(r401.headers.get('x-upstream-status'), '401');
    const d401 = await r401.json();
    assert.equal(d401.ok, false);
    assert.equal(d401.degraded, true);
    assert.equal(d401.upstream_status, 401);
    assert.equal(d401.error, 'UPSTREAM_UNAUTHORIZED');
    assert.ok(!JSON.stringify(d401).includes(mock.secret));

    // 403
    const r403 = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test?path=/api/test/403'),
      env
    );
    assert.equal(r403.status, 502);
    const d403 = await r403.json();
    assert.equal(d403.upstream_status, 403);
    assert.equal(d403.error, 'UPSTREAM_FORBIDDEN');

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

    // Timeout (AbortController)
    const rTimeout = await handleLingqiaoIntegrationApi(
      new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: '/api/test/slow', timeout_ms: 500 })
      }),
      env
    );
    assert.equal(rTimeout.status, 504);
    const dTimeout = await rTimeout.json();
    assert.equal(dTimeout.ok, false);
    assert.equal(dTimeout.timeout, true);
    assert.equal(dTimeout.error, 'UPSTREAM_TIMEOUT');
    assert.equal(dTimeout.upstream_status, null);
    assert.ok(dTimeout.latency_ms >= 450, `expected timeout latency >=450ms, got ${dTimeout.latency_ms}`);

    // Network error (simulated via custom fetchImpl)
    const netResult = await probeLingqiaoApi(env, {
      method: 'GET',
      path: '/api/test/ok',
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

test('lingqiao proxy enforces input validation, SSRF protection, method guards, and optional inbound token', async () => {
  const env = {
    LINGQIAO_API_BASE_URL: 'https://api.lingqiao.example',
    LINGQIAO_INTEGRATION_TEST_KEY: 'lq_guard_secret_12345678',
    LINGQIAO_PROXY_ACCESS_TOKEN: 'probe_token_xyz_999'
  };

  // Missing inbound token -> 401
  const noTok = await handleLingqiaoIntegrationApi(
    new Request('https://work.suishouji.wang/api/integrations/lingqiao/status'),
    env
  );
  assert.equal(noTok.status, 401);

  // Wrong inbound token -> 401
  const badTok = await handleLingqiaoIntegrationApi(
    new Request('https://work.suishouji.wang/api/integrations/lingqiao/status', {
      headers: { 'x-suishouji-probe-token': 'wrong' }
    }),
    env
  );
  assert.equal(badTok.status, 401);

  // Correct inbound token -> 200
  const okTok = await handleLingqiaoIntegrationApi(
    new Request('https://work.suishouji.wang/api/integrations/lingqiao/status', {
      headers: { 'x-suishouji-probe-token': 'probe_token_xyz_999' }
    }),
    env
  );
  assert.equal(okTok.status, 200);

  // Invalid JSON -> 400
  const badJson = await handleLingqiaoIntegrationApi(
    new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-suishouji-probe-token': 'probe_token_xyz_999' },
      body: '{not-json'
    }),
    env
  );
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).error, 'INVALID_JSON');

  // SSRF path -> 400
  const ssrf = await handleLingqiaoIntegrationApi(
    new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-suishouji-probe-token': 'probe_token_xyz_999' },
      body: JSON.stringify({ path: '//attacker.example/steal' })
    }),
    env
  );
  assert.equal(ssrf.status, 400);
  assert.equal((await ssrf.json()).error, 'INVALID_PATH');

  // Unsupported method -> 405
  const del = await handleLingqiaoIntegrationApi(
    new Request('https://work.suishouji.wang/api/integrations/lingqiao/test', {
      method: 'DELETE',
      headers: { 'x-suishouji-probe-token': 'probe_token_xyz_999' }
    }),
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
      LINGQIAO_INTEGRATION_TEST_KEY: mock.secret,
      LINGQIAO_API_TEST_PATH: '/api/test/ok'
    };

    // Works even without env.DB configured!
    const statusRes = await worker.fetch(
      new Request('https://work.suishouji.wang/api/studio/status'),
      env,
      { waitUntil() {} }
    );
    assert.equal(statusRes.status, 200);
    const studioStatus = await statusRes.json();
    assert.equal(studioStatus.lingqiao, true);

    const probeRes = await worker.fetch(
      new Request('https://suishouji.wang/api/studio-v2/integrations/lingqiao/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ trace_id: 'built_worker_e2e_01' })
      }),
      env,
      { waitUntil() {} }
    );
    assert.equal(probeRes.status, 200);
    const probeData = await probeRes.json();
    assert.equal(probeData.ok, true);
    assert.equal(probeData.upstream_status, 200);
    assert.equal(probeData.trace_id, 'built_worker_e2e_01');

    // Patcher idempotency test on synthetic v227-style worker
    const syntheticWorker = [
      'export default {async fetch(request,env,ctx){',
      "  const url = new URL(request.url);",
      "  if(url.pathname==='/api/usage/summary'&&request.method==='GET')return new Response('ok');",
      '  return new Response("not found", {status: 404});',
      '}}',
      'async function handleStudioV2(request, env, url) { return new Response("studio"); }'
    ].join('\n');
    const once = patchLingqiaoWorker(syntheticWorker);
    const twice = patchLingqiaoWorker(once);
    assert.equal(once, twice, 'patchLingqiaoWorker must be idempotent');
    assert.ok(once.includes('handleLingqiaoIntegrationApi'));

    // Also verify patching an already-bundled worker is a safe no-op
    const { readFile } = await import('node:fs/promises');
    const builtSource = await readFile(resolve(REPO_ROOT, 'build/online-worker.mjs'), 'utf8');
    assert.equal(patchLingqiaoWorker(builtSource), builtSource, 'already-bundled worker should not be double-injected');
  } finally {
    await mock.close();
  }
});
