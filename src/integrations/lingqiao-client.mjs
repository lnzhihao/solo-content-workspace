// Lingqiao API integration proxy & client module for suishouji (solo-content-workspace).
// Zero external dependencies; usable both as an ES module in Node.js and bundled ahead of
// worker-template.mjs (with `export ` stripped) for Cloudflare Workers runtime.

const LINGQIAO_DEFAULT_TEST_PATH = '/api/integrations/suishouji/test';
const LINGQIAO_DEFAULT_TIMEOUT_MS = 8000;
const LINGQIAO_MIN_TIMEOUT_MS = 500;
const LINGQIAO_MAX_TIMEOUT_MS = 30000;
const LINGQIAO_MAX_REQUEST_BODY_BYTES = 65536;
const LINGQIAO_MAX_SUMMARY_STRING = 500;
const LINGQIAO_MAX_SUMMARY_DEPTH = 4;
const LINGQIAO_MAX_SUMMARY_KEYS = 32;
const LINGQIAO_MAX_SUMMARY_ARRAY = 20;

const LINGQIAO_SENSITIVE_KEY_RE = /(?:token|secret|password|passwd|authorization|api[_-]?key|access[_-]?key|private[_-]?key|cookie|session|credential|signature)/i;
const LINGQIAO_TRACE_ID_RE = /^[A-Za-z0-9._:-]{4,80}$/;

export function lingqiaoMaskKey(rawKey) {
  const key = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!key) return 'missing';
  if (key.length <= 8) return '****';
  return `${key.slice(0, 2)}****${key.slice(-4)}`;
}

export function lingqiaoGenerateTraceId(prefix = 'ssj_trace') {
  const ts = Date.now().toString(36);
  let rand = '';
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      rand = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
    } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(6);
      crypto.getRandomValues(bytes);
      rand = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    /* fallback below */
  }
  if (!rand) rand = Math.random().toString(36).slice(2, 12);
  return `${prefix}_${ts}_${rand}`;
}

export function lingqiaoResolveTraceId(candidate) {
  const text = typeof candidate === 'string' ? candidate.trim() : '';
  if (text && LINGQIAO_TRACE_ID_RE.test(text)) return text;
  return lingqiaoGenerateTraceId();
}

export function lingqiaoClampTimeout(value, fallback = LINGQIAO_DEFAULT_TIMEOUT_MS) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.max(LINGQIAO_MIN_TIMEOUT_MS, Math.min(LINGQIAO_MAX_TIMEOUT_MS, Math.round(n)));
}

export function lingqiaoNormalizeBaseUrl(rawUrl) {
  const text = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!text) return { ok: false, error: 'MISSING_BASE_URL', message: '未配置 LINGQIAO_API_BASE_URL' };
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    return { ok: false, error: 'INVALID_BASE_URL', message: 'LINGQIAO_API_BASE_URL 格式无效' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'INVALID_BASE_URL', message: 'LINGQIAO_API_BASE_URL 不允许包含内联凭证' };
  }
  const isHttps = parsed.protocol === 'https:';
  const isLoopbackHttp = parsed.protocol === 'http:' && (
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === 'localhost' ||
    parsed.hostname === '::1' ||
    parsed.hostname === '[::1]'
  );
  if (!isHttps && !isLoopbackHttp) {
    return { ok: false, error: 'INVALID_BASE_URL', message: 'LINGQIAO_API_BASE_URL 必须使用 https://（本地联调仅允许 127.0.0.1/localhost）' };
  }
  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  return {
    ok: true,
    origin: parsed.origin,
    baseUrl: `${parsed.origin}${normalizedPath}`,
    basePath: normalizedPath
  };
}

export function lingqiaoValidateRelativePath(rawPath, allowedPrefix = '/') {
  const text = typeof rawPath === 'string' ? rawPath.trim() : '';
  if (!text) return { ok: false, error: 'INVALID_PATH', message: '目标路径不能为空' };
  if (text.length > 256) return { ok: false, error: 'INVALID_PATH', message: '目标路径长度超限（<=256）' };
  if (!text.startsWith('/') || text.startsWith('//')) {
    return { ok: false, error: 'INVALID_PATH', message: '目标路径必须以单个 / 开头' };
  }
  if (/[\r\n\0\\@]/.test(text) || text.includes('..') || /https?:\/\//i.test(text)) {
    return { ok: false, error: 'INVALID_PATH', message: '目标路径包含非法字符或越权片段' };
  }
  const prefix = typeof allowedPrefix === 'string' && allowedPrefix.startsWith('/') ? allowedPrefix : '/';
  if (prefix !== '/' && !text.startsWith(prefix)) {
    return { ok: false, error: 'PATH_NOT_ALLOWED', message: `目标路径必须以 ${prefix} 开头` };
  }
  return { ok: true, path: text };
}

export function lingqiaoResolveAuthScheme(rawScheme) {
  const s = typeof rawScheme === 'string' ? rawScheme.trim().toLowerCase() : '';
  if (s === 'x-api-key' || s === 'apikey' || s === 'api-key') {
    return { scheme: 'x-api-key', headerName: 'X-API-Key' };
  }
  if (s === 'both') {
    return { scheme: 'both', headerName: 'Authorization + X-API-Key' };
  }
  return { scheme: 'bearer', headerName: 'Authorization' };
}

export function lingqiaoReadConfig(env = {}) {
  const rawBaseUrl = typeof env?.LINGQIAO_API_BASE_URL === 'string' ? env.LINGQIAO_API_BASE_URL.trim() : '';
  const apiKey = typeof env?.LINGQIAO_INTEGRATION_TEST_KEY === 'string' ? env.LINGQIAO_INTEGRATION_TEST_KEY.trim() : '';
  const rawTestPath = typeof env?.LINGQIAO_API_TEST_PATH === 'string' && env.LINGQIAO_API_TEST_PATH.trim()
    ? env.LINGQIAO_API_TEST_PATH.trim()
    : LINGQIAO_DEFAULT_TEST_PATH;
  const allowedPrefix = typeof env?.LINGQIAO_API_ALLOWED_PATH_PREFIX === 'string' && env.LINGQIAO_API_ALLOWED_PATH_PREFIX.trim()
    ? env.LINGQIAO_API_ALLOWED_PATH_PREFIX.trim()
    : '/';
  const auth = lingqiaoResolveAuthScheme(env?.LINGQIAO_API_AUTH_SCHEME);
  const timeoutMs = lingqiaoClampTimeout(env?.LINGQIAO_API_TIMEOUT_MS, LINGQIAO_DEFAULT_TIMEOUT_MS);
  const baseCheck = lingqiaoNormalizeBaseUrl(rawBaseUrl);
  const pathCheck = lingqiaoValidateRelativePath(rawTestPath, '/');
  const missing = [];
  if (!rawBaseUrl) missing.push('LINGQIAO_API_BASE_URL');
  if (!apiKey) missing.push('LINGQIAO_INTEGRATION_TEST_KEY');

  return {
    configured: Boolean(baseCheck.ok && apiKey && pathCheck.ok),
    hasBaseUrl: Boolean(rawBaseUrl),
    baseUrlValid: Boolean(baseCheck.ok),
    baseUrlError: baseCheck.ok ? null : baseCheck.message,
    baseUrl: baseCheck.ok ? baseCheck.baseUrl : '',
    baseUrlOrigin: baseCheck.ok ? baseCheck.origin : '',
    hasApiKey: Boolean(apiKey),
    apiKey,
    maskedKey: lingqiaoMaskKey(apiKey),
    defaultPath: pathCheck.ok ? pathCheck.path : LINGQIAO_DEFAULT_TEST_PATH,
    allowedPathPrefix: allowedPrefix,
    authScheme: auth.scheme,
    authHeader: auth.headerName,
    timeoutMs,
    missing
  };
}

export function lingqiaoSanitizeString(text, secretKey = '') {
  let out = String(text ?? '');
  if (secretKey && secretKey.length >= 4) {
    out = out.split(secretKey).join('[REDACTED_KEY]');
  }
  out = out
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{6,}/gi, 'Bearer [REDACTED]')
    .replace(/\b(?:sk[-_]|ghp_|gho_|pat_|tok_|lq_(?:live|test|secret|key|prod|staging)_)[A-Za-z0-9_-]{8,}\b/gi, '[REDACTED_TOKEN]')
    .replace(/([?&](?:api_?key|token|access_token|secret|key|signature)=)[^&\s]+/gi, '$1[REDACTED]');
  if (out.length > LINGQIAO_MAX_SUMMARY_STRING) {
    return `${out.slice(0, LINGQIAO_MAX_SUMMARY_STRING)}…(truncated)`;
  }
  return out;
}

export function lingqiaoSanitizeValue(value, secretKey = '', depth = 0) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'string') return lingqiaoSanitizeString(value, secretKey);
  if (depth >= LINGQIAO_MAX_SUMMARY_DEPTH) return '[max-depth]';
  if (Array.isArray(value)) {
    const sliced = value.slice(0, LINGQIAO_MAX_SUMMARY_ARRAY).map(item => lingqiaoSanitizeValue(item, secretKey, depth + 1));
    if (value.length > LINGQIAO_MAX_SUMMARY_ARRAY) {
      sliced.push(`…(+${value.length - LINGQIAO_MAX_SUMMARY_ARRAY} more)`);
    }
    return sliced;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value);
    const out = {};
    let count = 0;
    for (const [k, v] of entries) {
      if (count >= LINGQIAO_MAX_SUMMARY_KEYS) {
        out._truncated_keys = entries.length - count;
        break;
      }
      if (LINGQIAO_SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = lingqiaoSanitizeValue(v, secretKey, depth + 1);
      }
      count += 1;
    }
    return out;
  }
  return lingqiaoSanitizeString(String(value), secretKey);
}

function lingqiaoConstantTimeEqual(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function lingqiaoClassifyUpstreamError(status) {
  if (status === 401) {
    return {
      code: 'UPSTREAM_UNAUTHORIZED',
      category: 'auth_error',
      proxyStatus: 502,
      message: '灵桥上游鉴权失败（HTTP 401），请核对 LINGQIAO_INTEGRATION_TEST_KEY 与鉴权头配置'
    };
  }
  if (status === 403) {
    return {
      code: 'UPSTREAM_FORBIDDEN',
      category: 'permission_error',
      proxyStatus: 502,
      message: '灵桥上游拒绝访问（HTTP 403），请核对密钥权限或来源白名单'
    };
  }
  if (status >= 400 && status < 500) {
    return {
      code: 'UPSTREAM_CLIENT_ERROR',
      category: 'client_error',
      proxyStatus: 502,
      message: `灵桥上游返回客户端错误（HTTP ${status}）`
    };
  }
  return {
    code: 'UPSTREAM_SERVER_ERROR',
    category: 'server_error',
    proxyStatus: 502,
    message: `灵桥上游服务异常（HTTP ${status}）`
  };
}

function lingqiaoNowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export async function probeLingqiaoApi(env = {}, options = {}) {
  const cfg = lingqiaoReadConfig(env);
  const traceId = lingqiaoResolveTraceId(options.traceId);
  const checkedAt = new Date().toISOString();
  const fetchImpl = typeof options.fetchImpl === 'function' ? options.fetchImpl : fetch;

  if (!cfg.configured) {
    return {
      httpStatus: 503,
      body: {
        ok: false,
        status: 'unconfigured',
        degraded: true,
        error: 'LINGQIAO_NOT_CONFIGURED',
        message: cfg.baseUrlError && cfg.hasBaseUrl
          ? cfg.baseUrlError
          : `灵桥联调环境变量未就绪：缺少 ${cfg.missing.join(', ')}`,
        missing: cfg.missing,
        trace_id: traceId,
        checked_at: checkedAt,
        latency_ms: 0,
        upstream_status: null,
        request: {
          method: String(options.method || 'GET').toUpperCase(),
          target_origin: cfg.baseUrlOrigin || null,
          path: cfg.defaultPath,
          auth_scheme: cfg.authScheme,
          auth_header: cfg.authHeader,
          auth_masked: cfg.maskedKey,
          timeout_ms: cfg.timeoutMs
        },
        upstream: null
      }
    };
  }

  const reqMethod = String(options.method || 'GET').toUpperCase();
  if (reqMethod !== 'GET' && reqMethod !== 'POST') {
    return {
      httpStatus: 400,
      body: {
        ok: false,
        status: 'invalid_request',
        degraded: false,
        error: 'INVALID_METHOD',
        message: '仅支持向灵桥发起 GET 或 POST 探测请求',
        trace_id: traceId,
        checked_at: checkedAt,
        latency_ms: 0,
        upstream_status: null
      }
    };
  }

  const requestedPath = typeof options.path === 'string' && options.path.trim()
    ? options.path.trim()
    : cfg.defaultPath;
  const pathCheck = lingqiaoValidateRelativePath(requestedPath, cfg.allowedPathPrefix);
  if (!pathCheck.ok) {
    return {
      httpStatus: 400,
      body: {
        ok: false,
        status: 'invalid_request',
        degraded: false,
        error: pathCheck.error,
        message: pathCheck.message,
        trace_id: traceId,
        checked_at: checkedAt,
        latency_ms: 0,
        upstream_status: null
      }
    };
  }

  const timeoutMs = lingqiaoClampTimeout(options.timeoutMs, cfg.timeoutMs);
  const targetUrl = `${cfg.baseUrl}${pathCheck.path}`;

  const headers = new Headers({
    'Accept': 'application/json, text/plain;q=0.9, */*;q=0.5',
    'User-Agent': 'suishouji-lingqiao-bridge/1.0',
    'X-Trace-Id': traceId,
    'X-Source-System': 'suishouji-workspace'
  });
  if (cfg.authScheme === 'x-api-key') {
    headers.set('X-API-Key', cfg.apiKey);
  } else if (cfg.authScheme === 'both') {
    headers.set('Authorization', `Bearer ${cfg.apiKey}`);
    headers.set('X-API-Key', cfg.apiKey);
  } else {
    headers.set('Authorization', `Bearer ${cfg.apiKey}`);
  }

  let bodyText;
  if (reqMethod === 'POST') {
    headers.set('Content-Type', 'application/json; charset=utf-8');
    const payloadObj = options.payload && typeof options.payload === 'object' && !Array.isArray(options.payload)
      ? { ...options.payload }
      : (options.payload !== undefined ? { data: options.payload } : {});
    if (!payloadObj.trace_id) payloadObj.trace_id = traceId;
    if (!payloadObj.source) payloadObj.source = 'suishouji-workspace';
    bodyText = JSON.stringify(payloadObj);
  }

  const requestMeta = {
    method: reqMethod,
    target_origin: cfg.baseUrlOrigin,
    path: pathCheck.path,
    auth_scheme: cfg.authScheme,
    auth_header: cfg.authHeader,
    auth_masked: cfg.maskedKey,
    timeout_ms: timeoutMs
  };

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    try {
      controller.abort(new Error(`LINGQIAO_TIMEOUT_${timeoutMs}MS`));
    } catch {
      controller.abort();
    }
  }, timeoutMs);

  const startedAt = lingqiaoNowMs();
  let upstreamRes;
  try {
    upstreamRes = await fetchImpl(targetUrl, {
      method: reqMethod,
      headers,
      ...(bodyText !== undefined ? { body: bodyText } : {}),
      redirect: 'error',
      signal: controller.signal
    });
  } catch (err) {
    const latencyMs = Math.max(0, Math.round(lingqiaoNowMs() - startedAt));
    const isAbort = timedOut || err?.name === 'AbortError' || err?.name === 'TimeoutError' || /abort|timeout/i.test(String(err?.message || ''));
    if (isAbort) {
      return {
        httpStatus: 504,
        body: {
          ok: false,
          status: 'timeout',
          degraded: true,
          timeout: true,
          error: 'UPSTREAM_TIMEOUT',
          category: 'timeout',
          message: `灵桥上游请求超时（>${timeoutMs}ms）`,
          trace_id: traceId,
          checked_at: checkedAt,
          latency_ms: latencyMs,
          upstream_status: null,
          request: requestMeta,
          upstream: null
        }
      };
    }
    return {
      httpStatus: 502,
      body: {
        ok: false,
        status: 'network_error',
        degraded: true,
        timeout: false,
        error: 'UPSTREAM_NETWORK_ERROR',
        category: 'network_error',
        message: '灵桥上游网络不可达或连接中断',
        detail: lingqiaoSanitizeString(err?.message || 'fetch failed', cfg.apiKey),
        trace_id: traceId,
        checked_at: checkedAt,
        latency_ms: latencyMs,
        upstream_status: null,
        request: requestMeta,
        upstream: null
      }
    };
  } finally {
    clearTimeout(timer);
  }

  let rawText = '';
  try {
    rawText = await upstreamRes.text();
  } catch {
    rawText = '';
  }
  const latencyMs = Math.max(0, Math.round(lingqiaoNowMs() - startedAt));
  const contentType = upstreamRes.headers?.get?.('content-type') || '';
  const upstreamTraceId = upstreamRes.headers?.get?.('x-trace-id') || upstreamRes.headers?.get?.('x-request-id') || null;

  let summary = null;
  let parsedAsJson = false;
  if (rawText) {
    const looksJson = contentType.toLowerCase().includes('json') || /^[\s]*[\[{]/.test(rawText);
    if (looksJson) {
      try {
        const parsed = JSON.parse(rawText);
        summary = lingqiaoSanitizeValue(parsed, cfg.apiKey, 0);
        parsedAsJson = true;
      } catch {
        summary = { raw_preview: lingqiaoSanitizeString(rawText, cfg.apiKey) };
      }
    } else {
      summary = { raw_preview: lingqiaoSanitizeString(rawText, cfg.apiKey) };
    }
  }

  const upstreamMeta = {
    status: upstreamRes.status,
    ok: upstreamRes.ok,
    content_type: contentType || 'unknown',
    json: parsedAsJson,
    trace_id: upstreamTraceId ? lingqiaoSanitizeString(upstreamTraceId, cfg.apiKey) : null,
    body_bytes: rawText.length,
    summary
  };

  if (upstreamRes.ok) {
    return {
      httpStatus: 200,
      body: {
        ok: true,
        status: 'ok',
        degraded: false,
        error: null,
        message: '灵桥联调探测成功',
        trace_id: traceId,
        checked_at: checkedAt,
        latency_ms: latencyMs,
        upstream_status: upstreamRes.status,
        request: requestMeta,
        upstream: upstreamMeta
      }
    };
  }

  const classified = lingqiaoClassifyUpstreamError(upstreamRes.status);
  return {
    httpStatus: classified.proxyStatus,
    body: {
      ok: false,
      status: 'degraded',
      degraded: true,
      error: classified.code,
      category: classified.category,
      message: classified.message,
      trace_id: traceId,
      checked_at: checkedAt,
      latency_ms: latencyMs,
      upstream_status: upstreamRes.status,
      request: requestMeta,
      upstream: upstreamMeta
    }
  };
}

function lingqiaoJsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex, nofollow',
      ...extraHeaders
    }
  });
}

function lingqiaoNormalizeSubpath(pathname) {
  const prefixes = ['/api/integrations/lingqiao', '/api/studio-v2/integrations/lingqiao'];
  for (const prefix of prefixes) {
    if (pathname === prefix) return '/';
    if (pathname.startsWith(prefix + '/')) return pathname.slice(prefix.length);
  }
  return null;
}

function lingqiaoAuthorizeInbound(request, env) {
  const requiredToken = typeof env?.LINGQIAO_PROXY_ACCESS_TOKEN === 'string'
    ? env.LINGQIAO_PROXY_ACCESS_TOKEN.trim()
    : '';
  if (!requiredToken) return null;
  const headerToken = (request.headers.get('x-suishouji-probe-token') || '').trim();
  const authHeader = (request.headers.get('authorization') || '').trim();
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const provided = headerToken || bearerToken;
  if (!provided || !lingqiaoConstantTimeEqual(provided, requiredToken)) {
    return lingqiaoJsonResponse({
      ok: false,
      error: 'PROXY_UNAUTHORIZED',
      message: '缺少或无效的联调探针访问凭证（X-Suishouji-Probe-Token）'
    }, 401);
  }
  return null;
}

export async function handleLingqiaoIntegrationApi(request, env = {}, urlInput = null, options = {}) {
  const url = urlInput instanceof URL ? urlInput : new URL(request.url);
  const subpath = lingqiaoNormalizeSubpath(url.pathname);
  if (!subpath) return lingqiaoJsonResponse({ ok: false, error: 'NOT_FOUND' }, 404);

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': 'content-type, x-trace-id, x-suishouji-probe-token, authorization',
        'cache-control': 'no-store'
      }
    });
  }

  const inboundAuthError = lingqiaoAuthorizeInbound(request, env);
  if (inboundAuthError) return inboundAuthError;

  if (subpath === '/status') {
    if (request.method !== 'GET') {
      return lingqiaoJsonResponse({ ok: false, error: 'METHOD_NOT_ALLOWED', message: '状态查询仅支持 GET' }, 405);
    }
    const cfg = lingqiaoReadConfig(env);
    return lingqiaoJsonResponse({
      ok: true,
      integration: 'lingqiao',
      configured: cfg.configured,
      hasBaseUrl: cfg.hasBaseUrl,
      baseUrlValid: cfg.baseUrlValid,
      baseUrlOrigin: cfg.baseUrlOrigin || null,
      hasApiKey: cfg.hasApiKey,
      authScheme: cfg.authScheme,
      authHeader: cfg.authHeader,
      authMasked: cfg.maskedKey,
      defaultPath: cfg.defaultPath,
      timeoutMs: cfg.timeoutMs,
      missing: cfg.missing,
      endpoints: {
        primary: '/api/integrations/lingqiao/test',
        apexAlias: '/api/studio-v2/integrations/lingqiao/test',
        status: '/api/integrations/lingqiao/status'
      },
      checked_at: new Date().toISOString()
    }, 200);
  }

  if (subpath === '/test') {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return lingqiaoJsonResponse({ ok: false, error: 'METHOD_NOT_ALLOWED', message: '联调探测仅支持 GET 或 POST' }, 405);
    }

    let body = {};
    if (request.method === 'POST') {
      const contentLength = Number(request.headers.get('content-length') || 0);
      if (Number.isFinite(contentLength) && contentLength > LINGQIAO_MAX_REQUEST_BODY_BYTES) {
        return lingqiaoJsonResponse({ ok: false, error: 'PAYLOAD_TOO_LARGE', message: '请求体过大（上限 64KB）' }, 413);
      }
      const rawText = await request.text();
      if (rawText.length > LINGQIAO_MAX_REQUEST_BODY_BYTES) {
        return lingqiaoJsonResponse({ ok: false, error: 'PAYLOAD_TOO_LARGE', message: '请求体过大（上限 64KB）' }, 413);
      }
      if (rawText.trim()) {
        try {
          const parsed = JSON.parse(rawText);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return lingqiaoJsonResponse({ ok: false, error: 'INVALID_JSON', message: '请求体必须为 JSON 对象' }, 400);
          }
          body = parsed;
        } catch {
          return lingqiaoJsonResponse({ ok: false, error: 'INVALID_JSON', message: '请求体 JSON 解析失败' }, 400);
        }
      }
    }

    const traceId = lingqiaoResolveTraceId(
      body.trace_id || body.traceId || url.searchParams.get('trace_id') || request.headers.get('x-trace-id')
    );
    const upstreamMethod = request.method === 'POST'
      ? String(body.method || 'POST').toUpperCase()
      : String(url.searchParams.get('method') || 'GET').toUpperCase();
    const targetPath = body.path || url.searchParams.get('path') || undefined;
    const timeoutMs = body.timeout_ms ?? body.timeoutMs ?? url.searchParams.get('timeout_ms') ?? undefined;
    const payload = body.payload !== undefined ? body.payload : (
      request.method === 'POST' ? { ping: true, echo: typeof body.echo === 'string' ? body.echo.slice(0, 200) : 'suishouji-probe' } : undefined
    );

    const result = await probeLingqiaoApi(env, {
      method: upstreamMethod,
      path: targetPath,
      traceId,
      timeoutMs,
      payload,
      fetchImpl: options.fetchImpl
    });

    const extraHeaders = { 'x-trace-id': result.body.trace_id };
    if (result.body.upstream_status !== null && result.body.upstream_status !== undefined) {
      extraHeaders['x-upstream-status'] = String(result.body.upstream_status);
    }
    return lingqiaoJsonResponse(result.body, result.httpStatus, extraHeaders);
  }

  return lingqiaoJsonResponse({ ok: false, error: 'NOT_FOUND', message: '未知的灵桥集成端点' }, 404);
}
