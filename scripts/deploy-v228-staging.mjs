#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const ACCOUNT_ID = 'a6929611ec2f478fac1f06283a028e7c';
const CONFIG_PATH = resolve(REPO_ROOT, 'wrangler.staging.jsonc');

const TOKEN_FILES = [
  resolve(homedir(), '.config/solo-content-workspace/cloudflare.env'),
  resolve(homedir(), '.gemini/config/.env'),
];

const WRANGLER_CONFIG_FILES = [
  resolve(homedir(), 'Library/Preferences/.wrangler/config/default.toml'),
  resolve(homedir(), '.wrangler/config/default.toml'),
];

function stripJsonComments(raw) {
  return raw
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

function parseEnvToken(content) {
  for (const rawLine of String(content || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(?:export\s+)?CLOUDFLARE_API_TOKEN\s*=\s*(.+)$/.exec(line);
    if (!m) continue;
    let val = m[1].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (val) return val;
  }
  return '';
}

function parseWranglerOauth(content) {
  let oauthToken = '';
  let expirationTime = '';
  for (const rawLine of String(content || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const tokenMatch = /^oauth_token\s*=\s*"([^"]+)"/.exec(line);
    if (tokenMatch) oauthToken = tokenMatch[1].trim();
    const expMatch = /^expiration_time\s*=\s*"([^"]+)"/.exec(line);
    if (expMatch) expirationTime = expMatch[1].trim();
  }
  if (!oauthToken || !expirationTime) return '';
  const expMs = Date.parse(expirationTime);
  if (!Number.isFinite(expMs) || expMs <= Date.now() + 60_000) return '';
  return oauthToken;
}

async function resolveToken() {
  if (process.env.CLOUDFLARE_API_TOKEN?.trim()) {
    return { token: process.env.CLOUDFLARE_API_TOKEN.trim(), source: 'env:CLOUDFLARE_API_TOKEN' };
  }
  for (const filePath of TOKEN_FILES) {
    if (!existsSync(filePath)) continue;
    const token = parseEnvToken(await readFile(filePath, 'utf8'));
    if (token) return { token, source: filePath };
  }
  for (const filePath of WRANGLER_CONFIG_FILES) {
    if (!existsSync(filePath)) continue;
    const token = parseWranglerOauth(await readFile(filePath, 'utf8'));
    if (token) return { token, source: `wrangler:${filePath}` };
  }
  throw new Error('未找到可用的 Cloudflare API Token 或 Wrangler OAuth 凭据');
}

async function main() {
  const config = JSON.parse(stripJsonComments(await readFile(CONFIG_PATH, 'utf8')));

  // HARD RED LINE GUARDS: NEVER touch production worker or production domains
  if (config.name !== 'suishouji-staging') {
    throw new Error(`安全中止：Staging Worker 名称必须为 suishouji-staging，当前为 ${config.name}`);
  }
  if (config.routes?.length || config.custom_domains?.length) {
    throw new Error('安全中止：Staging 配置禁止绑定任何生产 routes 或 custom_domains');
  }

  const workerPath = resolve(REPO_ROOT, config.main);
  if (!existsSync(workerPath)) {
    throw new Error(`未找到构建产物 ${workerPath}，请先运行 node scripts/build-v228-staging.mjs`);
  }
  const bundleText = await readFile(workerPath, 'utf8');
  const { token, source } = await resolveToken();

  const bindings = [];
  for (const d1 of config.d1_databases || []) {
    bindings.push({ type: 'd1', name: d1.binding, id: d1.database_id });
  }
  for (const kv of config.kv_namespaces || []) {
    bindings.push({ type: 'kv_namespace', name: kv.binding, namespace_id: kv.id });
  }
  for (const dob of config.durable_objects?.bindings || []) {
    bindings.push({
      type: 'durable_object_namespace',
      name: dob.name,
      class_name: dob.class_name,
      script_name: dob.script_name,
    });
  }

  const metadata = {
    main_module: 'worker.js',
    compatibility_date: config.compatibility_date || '2026-11-30',
    bindings,
    keep_bindings: ['secret_text', 'plain_text'],
  };

  const form = new FormData();
  form.set('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.set('worker.js', new Blob([bundleText], { type: 'application/javascript+module' }), 'worker.js');

  const apiBase = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/workers/scripts/${config.name}`;
  const authHeaders = { Authorization: `Bearer ${token}` };

  console.log(`==> 上传独立 Staging Worker: ${config.name} (${Buffer.byteLength(bundleText)} bytes · 凭据: ${source})`);
  const putRes = await fetch(apiBase, { method: 'PUT', headers: authHeaders, body: form });
  const putData = await putRes.json().catch(() => ({}));
  if (!putRes.ok || !putData.success) {
    throw new Error(`Staging Worker 上传失败 (${putRes.status}): ${JSON.stringify(putData.errors || putData)}`);
  }

  console.log(`==> 开启 workers.dev 子域访问 (${config.name}.duibiao-ads.workers.dev)`);
  const subRes = await fetch(`${apiBase}/subdomain`, {
    method: 'POST',
    headers: { ...authHeaders, 'content-type': 'application/json' },
    body: JSON.stringify({ enabled: true }),
  });
  const subData = await subRes.json().catch(() => ({}));
  if (!subRes.ok || !subData.success) {
    throw new Error(`开启 workers.dev 子域失败 (${subRes.status}): ${JSON.stringify(subData.errors || subData)}`);
  }

  const stagingUrl = `https://${config.name}.duibiao-ads.workers.dev`;
  const [healthRes, methRes, prodRes] = await Promise.all([
    fetch(`${stagingUrl}/api/studio-v2/growth/health`, { cache: 'no-store' }),
    fetch(`${stagingUrl}/api/studio-v2/growth/methodology`, { cache: 'no-store' }),
    fetch('https://suishouji.wang/api/studio-v2/growth/health', { cache: 'no-store' }),
  ]);
  const [healthJson, methJson, prodJson] = await Promise.all([
    healthRes.json().catch(() => ({})),
    methRes.json().catch(() => ({})),
    prodRes.json().catch(() => ({})),
  ]);

  console.log(JSON.stringify({
    ok: healthRes.ok && methRes.ok && healthJson.version === 'v228',
    stagingUrl,
    workerName: config.name,
    etag: putData.result?.etag || '',
    stagingHealth: healthJson,
    methodologyOk: Boolean(methJson.ok),
    productionUntouched: {
      url: 'https://suishouji.wang/api/studio-v2/growth/health',
      version: prodJson.version || 'unknown',
    },
  }, null, 2));
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
