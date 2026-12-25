# 随手记 ↔ 灵桥专属联调 API 跨站端到端脱敏实证报告（Item 288）

- **执行模式**: `suishouji-proxy-cross-site-e2e`
- **执行时间**: `2026-12-25T06:37:56.195Z`
- **随手记侧入口**: `http://127.0.0.1:18768`
- **灵桥目标基址**: `https://lingqiao-staging.duibiao-ads.workers.dev`
- **主追踪号前缀**: `ssj_e2e_my2mcf13_f7985ac579`
- **脱敏校验**: PASS（全文零明文 Key 泄露）
- **总判定**: PASS（全部用例通过）

## 一、端到端实测结果汇总表

| # | 用例名称 | 请求方法与路径 | 脱敏鉴权方式 | 随手记/上游状态码 | 耗时 | 关键响应摘要 | 结论 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 配置状态查询（脱敏无明文） | `GET /api/integrations/lingqiao/status` | `Bearer ***0923` | `proxy=200 / upstream=none` | `8 ms` | configured=true, origin=https://lingqiao-staging.duibiao-ads.workers.dev, auth=Bearer ***0923 | **PASS** |
| 2 | 代理 GET /health（Bearer 鉴权） | `GET /api/integrations/lingqiao/test -> /api/v1/integrations/suishouji/health` | `Bearer ***0923` | `proxy=200 / upstream=200` | `708 ms` | ok=true, env=staging, is_test=1, charged_micros=0, platforms=102, capabilities=172 | **PASS** |
| 3 | 根域别名 GET /health（X-Suishouji-Test-Key） | `GET /api/studio-v2/integrations/lingqiao/test -> /api/v1/integrations/suishouji/health` | `X-Suishouji-Test-Key: ***0923` | `proxy=200 / upstream=200` | `283 ms` | ok=true, auth_header=X-Suishouji-Test-Key, echo.trace_id=ssj_e2e_my2mcf13_f7985ac579_health_header | **PASS** |
| 4 | 代理 POST /probe（trace_id & payload 回显 + 零扣费审计） | `POST /api/integrations/lingqiao/test -> /api/v1/integrations/suishouji/probe` | `Bearer ***0923` | `proxy=200 / upstream=200` | `266 ms` | echo_match=true, audit_logged=true, billing_mode=zero_charge_sandbox, charged_micros=0 | **PASS** |
| 5 | 根域别名 POST /probe 回显校验 | `POST /api/studio-v2/integrations/lingqiao/test -> /api/v1/integrations/suishouji/probe` | `Bearer ***0923` | `proxy=200 / upstream=200` | `464 ms` | echo.trace_id=ssj_e2e_my2mcf13_f7985ac579_apex_probe, audit_logged=true | **PASS** |
| 6 | 负向校验：缺 Key 返回 401 missing_api_key | `GET /api/v1/integrations/suishouji/health` | `(none)` | `upstream=401` | `608 ms` | error=missing_api_key | **PASS** |
| 7 | 负向校验：错 Key 返回 403 invalid_api_key + 代理降级 502 | `GET /api/v1/integrations/suishouji/health` | `Bearer ***0000 (invalid)` | `proxy=502 / upstream=403` | `630 ms` | proxy_error=UPSTREAM_FORBIDDEN, upstream_error=invalid_api_key | **PASS** |
| 8 | 负向校验：灵桥上游非法 trace_id 返回 400 invalid_trace_id | `GET /api/v1/integrations/suishouji/health?trace_id=bad%20trace!%40%23` | `Bearer ***0923` | `upstream=400` | `401 ms` | error=invalid_trace_id | **PASS** |
| 9 | 负向校验：随手记代理非法 trace_id 拦截 400 | `POST /api/integrations/lingqiao/test` | `(proxy-guard)` | `proxy=400 / upstream=none` | `3 ms` | error=invalid_trace_id | **PASS** |
| 10 | 负向校验：随手记代理非法 JSON 拦截 400 | `POST /api/integrations/lingqiao/test` | `(proxy-guard)` | `proxy=400 / upstream=none` | `1 ms` | error=invalid_json | **PASS** |
| 11 | 负向校验：SSRF 越权路径拦截 400 | `POST /api/integrations/lingqiao/test` | `(proxy-guard)` | `proxy=400 / upstream=none` | `2 ms` | error=INVALID_PATH | **PASS** |
| 12 | 超时降级校验：AbortController (1ms -> 504) | `GET /api/integrations/lingqiao/test?timeout_ms=1` | `Bearer ***0923` | `proxy=504 / upstream=none` | `3 ms` | timeout=true, error=UPSTREAM_TIMEOUT | **PASS** |

## 二、核心正向用例脱敏响应摘要

### 随手记代理 → 灵桥 GET /api/v1/integrations/suishouji/health（Bearer）
- 请求：`GET /api/integrations/lingqiao/test -> /api/v1/integrations/suishouji/health?trace_id=ssj_e2e_my2mcf13_f7985ac579_health_bearer`（鉴权：`Bearer ***0923`，耗时：`708 ms`）
- 状态码：代理 `200` / 上游 `200`
```json
{
  "ok": true,
  "request_id": "ssj-7b2ca978-d99a-4b29-851c-756847b4b591",
  "env": "staging",
  "version": "v40.27",
  "commit": "51c4f94",
  "server_time": "2026-12-25T06:37:53.568Z",
  "isolation": {
    "is_test": 1,
    "channel": "suishouji_test",
    "billing_mode": "zero_charge_sandbox",
    "charged_micros": 0,
    "charged_cny": "0.00",
    "touches_real_balance": false,
    "audit_logged": true
  },
  "echo": {
    "trace_id": "ssj_e2e_my2mcf13_f7985ac579_health_bearer",
    "payload": null
  },
  "catalog_stats": {
    "ready_platforms": 102,
    "ready_capabilities": 172,
    "total_listed_platforms": 165,
    "total_listed_actions": 1247,
    "categories_count": 10,
    "sample_platforms": [
      "xiaohongshu",
      "douyin",
      "bilibili",
      "weibo",
      "kuaishou"
    ]
  },
  "latency_ms": 37
}
```

### 根域别名代理 → 灵桥 GET /api/v1/integrations/suishouji/health（X-Suishouji-Test-Key）
- 请求：`GET /api/studio-v2/integrations/lingqiao/test -> /api/v1/integrations/suishouji/health?trace_id=ssj_e2e_my2mcf13_f7985ac579_health_header`（鉴权：`X-Suishouji-Test-Key: ***0923`，耗时：`283 ms`）
- 状态码：代理 `200` / 上游 `200`
```json
{
  "ok": true,
  "request_id": "ssj-ddf2ddca-c92b-4092-9db1-47a272ba7ebd",
  "env": "staging",
  "version": "v40.27",
  "commit": "51c4f94",
  "server_time": "2026-12-25T06:37:53.873Z",
  "isolation": {
    "is_test": 1,
    "channel": "suishouji_test",
    "billing_mode": "zero_charge_sandbox",
    "charged_micros": 0,
    "charged_cny": "0.00",
    "touches_real_balance": false,
    "audit_logged": true
  },
  "echo": {
    "trace_id": "ssj_e2e_my2mcf13_f7985ac579_health_header",
    "payload": null
  },
  "catalog_stats": {
    "ready_platforms": 102,
    "ready_capabilities": 172,
    "total_listed_platforms": 165,
    "total_listed_actions": 1247,
    "categories_count": 10,
    "sample_platforms": [
      "xiaohongshu",
      "douyin",
      "bilibili",
      "weibo",
      "kuaishou"
    ]
  },
  "latency_ms": 31
}
```

### 随手记代理 → 灵桥 POST /api/v1/integrations/suishouji/probe
- 请求：`POST /api/integrations/lingqiao/test -> /api/v1/integrations/suishouji/probe`（鉴权：`Bearer ***0923`，耗时：`266 ms`）
- 状态码：代理 `200` / 上游 `200`
```json
{
  "ok": true,
  "request_id": "ssj-80b3ebd5-58b7-46e8-b8f5-46e289f9b82b",
  "env": "staging",
  "version": "v40.27",
  "commit": "51c4f94",
  "server_time": "2026-12-25T06:37:54.140Z",
  "isolation": {
    "is_test": 1,
    "channel": "suishouji_test",
    "billing_mode": "zero_charge_sandbox",
    "charged_micros": 0,
    "charged_cny": "0.00",
    "touches_real_balance": false,
    "audit_logged": true
  },
  "echo": {
    "trace_id": "ssj_e2e_my2mcf13_f7985ac579_probe_post",
    "payload": {
      "source": "suishouji.wang",
      "scenario": "cross_site_probe_item_288",
      "check_fields": [
        "echo",
        "isolation",
        "audit_logged"
      ],
      "nested": {
        "seq": 1,
        "zero_charge": true
      }
    }
  },
  "catalog_stats": {
    "ready_platforms": 102,
    "ready_capabilities": 172,
    "total_listed_platforms": 165,
    "total_listed_actions": 1247,
    "categories_count": 10,
    "sample_platforms": [
      "xiaohongshu",
      "douyin",
      "bilibili",
      "weibo",
      "kuaishou"
    ]
  },
  "latency_ms": 34
}
```

### 配置状态查询（GET /api/integrations/lingqiao/status）
- 请求：`GET /api/integrations/lingqiao/status`（鉴权：`Bearer ***0923`，耗时：`8 ms`）
- 状态码：代理 `200` / 上游 `none`
```json
{
  "ok": true,
  "integration": "lingqiao",
  "configured": true,
  "hasBaseUrl": true,
  "baseUrlValid": true,
  "baseUrlOrigin": "https://lingqiao-staging.duibiao-ads.workers.dev",
  "hasApiKey": "[REDACTED]",
  "authScheme": "bearer",
  "authHeader": "Authorization",
  "authMasked": "Bearer ***0923",
  "healthPath": "/api/v1/integrations/suishouji/health",
  "probePath": "/api/v1/integrations/suishouji/probe",
  "defaultPath": "/api/v1/integrations/suishouji/probe",
  "timeoutMs": 8000,
  "missing": [],
  "endpoints": {
    "primary": "/api/integrations/lingqiao/test",
    "health": "/api/integrations/lingqiao/health",
    "probe": "/api/integrations/lingqiao/probe",
    "status": "/api/integrations/lingqiao/status",
    "apexAlias": "/api/studio-v2/integrations/lingqiao/test",
    "apexStatusAlias": "/api/studio-v2/integrations/lingqiao/status"
  },
  "checked_at": "2026-12-25T06:37:52.796Z"
}
```

## 三、财务与流水隔离核验

- `isolation.is_test === 1`：PASS
- `isolation.charged_micros === 0` & `billing_mode === "zero_charge_sandbox"`：PASS
- `isolation.touches_real_balance === false`：PASS
- `isolation.audit_logged === true`（POST probe）：PASS
- `catalog_stats`：`ready_platforms=102`，`ready_capabilities=172`

---

## 四、生产环境（`https://lingqiao.dev` · `v40.28 / cca6c76`）最终跨站端到端实证（阶段 3）

- **执行模式**: `suishouji-proxy-cross-site-e2e`
- **执行时间**: `2026-12-25T07:33:19.021Z`
- **随手记侧入口**: `http://127.0.0.1:18769`
- **灵桥目标基址**: `https://lingqiao.dev`
- **主追踪号前缀**: `ssj_e2e_my2obmsy_ddd26caaea`
- **脱敏校验**: PASS（全文零明文 Key 泄露）
- **总判定**: PASS（全部用例通过）

#### 4.1 端到端实测结果汇总表

| # | 用例名称 | 请求方法与路径 | 脱敏鉴权方式 | 随手记/上游状态码 | 耗时 | 关键响应摘要 | 结论 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 配置状态查询（脱敏无明文） | `GET /api/integrations/lingqiao/status` | `Bearer ***af79` | `proxy=200 / upstream=none` | `17 ms` | configured=true, origin=https://lingqiao.dev, auth=Bearer ***af79 | **PASS** |
| 2 | 代理 GET /health（Bearer 鉴权） | `GET /api/integrations/lingqiao/test -> /api/v1/integrations/suishouji/health` | `Bearer ***af79` | `proxy=200 / upstream=200` | `847 ms` | ok=true, env=production, is_test=1, charged_micros=0, platforms=102, capabilities=172 | **PASS** |
| 3 | 根域别名 GET /health（X-Suishouji-Test-Key） | `GET /api/studio-v2/integrations/lingqiao/test -> /api/v1/integrations/suishouji/health` | `X-Suishouji-Test-Key: ***af79` | `proxy=200 / upstream=200` | `476 ms` | ok=true, auth_header=X-Suishouji-Test-Key, echo.trace_id=ssj_e2e_my2obmsy_ddd26caaea_health_header | **PASS** |
| 4 | 代理 POST /probe（trace_id & payload 回显 + 零扣费审计） | `POST /api/integrations/lingqiao/test -> /api/v1/integrations/suishouji/probe` | `Bearer ***af79` | `proxy=200 / upstream=200` | `299 ms` | echo_match=true, audit_logged=true, billing_mode=zero_charge_sandbox, charged_micros=0 | **PASS** |
| 5 | 根域别名 POST /probe 回显校验 | `POST /api/studio-v2/integrations/lingqiao/test -> /api/v1/integrations/suishouji/probe` | `Bearer ***af79` | `proxy=200 / upstream=200` | `238 ms` | echo.trace_id=ssj_e2e_my2obmsy_ddd26caaea_apex_probe, audit_logged=true | **PASS** |
| 6 | 负向校验：缺 Key 返回 401 missing_api_key | `GET /api/v1/integrations/suishouji/health` | `(none)` | `upstream=401` | `811 ms` | error=missing_api_key | **PASS** |
| 7 | 负向校验：错 Key 返回 403 invalid_api_key + 代理降级 502 | `GET /api/v1/integrations/suishouji/health` | `Bearer ***0000 (invalid)` | `proxy=502 / upstream=403` | `592 ms` | proxy_error=UPSTREAM_FORBIDDEN, upstream_error=invalid_api_key | **PASS** |
| 8 | 负向校验：灵桥上游非法 trace_id 返回 400 invalid_trace_id | `GET /api/v1/integrations/suishouji/health?trace_id=bad%20trace!%40%23` | `Bearer ***af79` | `upstream=400` | `237 ms` | error=invalid_trace_id | **PASS** |
| 9 | 负向校验：随手记代理非法 trace_id 拦截 400 | `POST /api/integrations/lingqiao/test` | `(proxy-guard)` | `proxy=400 / upstream=none` | `3 ms` | error=invalid_trace_id | **PASS** |
| 10 | 负向校验：随手记代理非法 JSON 拦截 400 | `POST /api/integrations/lingqiao/test` | `(proxy-guard)` | `proxy=400 / upstream=none` | `1 ms` | error=invalid_json | **PASS** |
| 11 | 负向校验：SSRF 越权路径拦截 400 | `POST /api/integrations/lingqiao/test` | `(proxy-guard)` | `proxy=400 / upstream=none` | `2 ms` | error=INVALID_PATH | **PASS** |
| 12 | 超时降级校验：AbortController (1ms -> 504) | `GET /api/integrations/lingqiao/test?timeout_ms=1` | `Bearer ***af79` | `proxy=504 / upstream=none` | `1 ms` | timeout=true, error=UPSTREAM_TIMEOUT | **PASS** |

#### 4.2 核心正向用例脱敏响应摘要

#### 随手记代理 → 灵桥 GET /api/v1/integrations/suishouji/health（Bearer）
- 请求：`GET /api/integrations/lingqiao/test -> /api/v1/integrations/suishouji/health?trace_id=ssj_e2e_my2obmsy_ddd26caaea_health_bearer`（鉴权：`Bearer ***af79`，耗时：`847 ms`）
- 状态码：代理 `200` / 上游 `200`
```json
{
  "ok": true,
  "request_id": "ssj-36ecd8ea-3a60-4c79-b551-ca7106e8e65d",
  "env": "production",
  "version": "v40.28",
  "commit": "cca6c76",
  "server_time": "2026-12-25T07:33:16.143Z",
  "isolation": {
    "is_test": 1,
    "channel": "suishouji_test",
    "billing_mode": "zero_charge_sandbox",
    "charged_micros": 0,
    "charged_cny": "0.00",
    "touches_real_balance": false,
    "audit_logged": true
  },
  "echo": {
    "trace_id": "ssj_e2e_my2obmsy_ddd26caaea_health_bearer",
    "payload": null
  },
  "catalog_stats": {
    "ready_platforms": 102,
    "ready_capabilities": 172,
    "total_listed_platforms": 165,
    "total_listed_actions": 1247,
    "categories_count": 10,
    "sample_platforms": [
      "xiaohongshu",
      "douyin",
      "bilibili",
      "weibo",
      "kuaishou"
    ]
  },
  "latency_ms": 134
}
```

#### 根域别名代理 → 灵桥 GET /api/v1/integrations/suishouji/health（X-Suishouji-Test-Key）
- 请求：`GET /api/studio-v2/integrations/lingqiao/test -> /api/v1/integrations/suishouji/health?trace_id=ssj_e2e_my2obmsy_ddd26caaea_health_header`（鉴权：`X-Suishouji-Test-Key: ***af79`，耗时：`476 ms`）
- 状态码：代理 `200` / 上游 `200`
```json
{
  "ok": true,
  "request_id": "ssj-8ba5bdf5-7f2c-4abe-bf6f-4af6ea6f5a88",
  "env": "production",
  "version": "v40.28",
  "commit": "cca6c76",
  "server_time": "2026-12-25T07:33:16.552Z",
  "isolation": {
    "is_test": 1,
    "channel": "suishouji_test",
    "billing_mode": "zero_charge_sandbox",
    "charged_micros": 0,
    "charged_cny": "0.00",
    "touches_real_balance": false,
    "audit_logged": true
  },
  "echo": {
    "trace_id": "ssj_e2e_my2obmsy_ddd26caaea_health_header",
    "payload": null
  },
  "catalog_stats": {
    "ready_platforms": 102,
    "ready_capabilities": 172,
    "total_listed_platforms": 165,
    "total_listed_actions": 1247,
    "categories_count": 10,
    "sample_platforms": [
      "xiaohongshu",
      "douyin",
      "bilibili",
      "weibo",
      "kuaishou"
    ]
  },
  "latency_ms": 24
}
```

#### 随手记代理 → 灵桥 POST /api/v1/integrations/suishouji/probe
- 请求：`POST /api/integrations/lingqiao/test -> /api/v1/integrations/suishouji/probe`（鉴权：`Bearer ***af79`，耗时：`299 ms`）
- 状态码：代理 `200` / 上游 `200`
```json
{
  "ok": true,
  "request_id": "ssj-067f9c09-032d-4f1d-bade-fff07b956a64",
  "env": "production",
  "version": "v40.28",
  "commit": "cca6c76",
  "server_time": "2026-12-25T07:33:17.081Z",
  "isolation": {
    "is_test": 1,
    "channel": "suishouji_test",
    "billing_mode": "zero_charge_sandbox",
    "charged_micros": 0,
    "charged_cny": "0.00",
    "touches_real_balance": false,
    "audit_logged": true
  },
  "echo": {
    "trace_id": "ssj_e2e_my2obmsy_ddd26caaea_probe_post",
    "payload": {
      "source": "suishouji.wang",
      "scenario": "cross_site_probe_item_288",
      "check_fields": [
        "echo",
        "isolation",
        "audit_logged"
      ],
      "nested": {
        "seq": 1,
        "zero_charge": true
      }
    }
  },
  "catalog_stats": {
    "ready_platforms": 102,
    "ready_capabilities": 172,
    "total_listed_platforms": 165,
    "total_listed_actions": 1247,
    "categories_count": 10,
    "sample_platforms": [
      "xiaohongshu",
      "douyin",
      "bilibili",
      "weibo",
      "kuaishou"
    ]
  },
  "latency_ms": 25
}
```

#### 配置状态查询（GET /api/integrations/lingqiao/status）
- 请求：`GET /api/integrations/lingqiao/status`（鉴权：`Bearer ***af79`，耗时：`17 ms`）
- 状态码：代理 `200` / 上游 `none`
```json
{
  "ok": true,
  "integration": "lingqiao",
  "configured": true,
  "hasBaseUrl": true,
  "baseUrlValid": true,
  "baseUrlOrigin": "https://lingqiao.dev",
  "hasApiKey": "[REDACTED]",
  "authScheme": "bearer",
  "authHeader": "Authorization",
  "authMasked": "Bearer ***af79",
  "healthPath": "/api/v1/integrations/suishouji/health",
  "probePath": "/api/v1/integrations/suishouji/probe",
  "defaultPath": "/api/v1/integrations/suishouji/probe",
  "timeoutMs": 8000,
  "missing": [],
  "endpoints": {
    "primary": "/api/integrations/lingqiao/test",
    "health": "/api/integrations/lingqiao/health",
    "probe": "/api/integrations/lingqiao/probe",
    "status": "/api/integrations/lingqiao/status",
    "apexAlias": "/api/studio-v2/integrations/lingqiao/test",
    "apexStatusAlias": "/api/studio-v2/integrations/lingqiao/status"
  },
  "checked_at": "2026-12-25T07:33:15.456Z"
}
```

### 4.3 财务与流水隔离核验

- `isolation.is_test === 1`：PASS
- `isolation.charged_micros === 0` & `billing_mode === "zero_charge_sandbox"`：PASS
- `isolation.touches_real_balance === false`：PASS
- `isolation.audit_logged === true`（POST probe）：PASS
- `catalog_stats`：`ready_platforms=102`，`ready_capabilities=172`
