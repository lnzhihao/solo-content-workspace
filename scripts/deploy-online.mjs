#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const ACCOUNT_ID = 'a6929611ec2f478fac1f06283a028e7c';
const SCRIPT_NAME = 'solo-content-workspace';
const EXPECTED_D1_ID = '43821822-69ad-4ca2-819d-60b481ef9f11';
const STATE_KV_ID = 'aa90349dd2b24587866eca2ffc3e9016';
const BUNDLE_PATH = resolve(REPO_ROOT, 'build/online-worker.mjs');
const SHELL_PATH = resolve(REPO_ROOT, 'online/workspace-shell.js');

const TOKEN_FILES = [
  resolve(homedir(), '.config/solo-content-workspace/cloudflare.env'),
  resolve(homedir(), '.gemini/config/.env')
];

const WRANGLER_CONFIG_FILES = [
  resolve(homedir(), 'Library/Preferences/.wrangler/config/default.toml'),
  resolve(homedir(), '.wrangler/config/default.toml')
];

const VERIFY_GDRIVE_FILE_ID = '1KP6PFSESdFQNf-RAS-zuvMIGAKVVF7po';

const KEEP_BINDINGS = [
  'd1',
  'r2_bucket',
  'kv_namespace',
  'plain_text',
  'secret_text',
  'service',
  'durable_object_namespace'
];

function parseArgs(argv) {
  const flags = new Set(argv);
  return {
    dryRun: flags.has('--dry-run'),
    skipTests: flags.has('--skip-tests'),
    skipGitCheck: flags.has('--skip-git-check'),
    allowDowngrade: flags.has('--allow-downgrade'),
    allowDirty: flags.has('--allow-dirty'),
    forceBehind: flags.has('--force-behind')
  };
}

export function compareWorkspaceVersions(a, b) {
  const parse = v => {
    const m = /^v?(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim());
    return m ? m.slice(1).map(Number) : null;
  };
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 4; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

async function checkLiveVersionDrift(targetVersion, allowDowngrade) {
  try {
    const res = await fetch('https://work.suishouji.wang/api/system/catalog', {
      headers: { 'User-Agent': 'suishouji-runner/1.0' },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const liveVersion = typeof data?.version === 'string' ? data.version.trim() : '';
    if (liveVersion && targetVersion !== 'unknown' && compareWorkspaceVersions(liveVersion, targetVersion) > 0 && !allowDowngrade) {
      throw new Error(`安全中止：线上当前版本 (${liveVersion}) 高于本地待发布版本 (${targetVersion})，严禁降级覆盖（如确需回滚请传 --allow-downgrade）`);
    }
    return liveVersion;
  } catch (err) {
    if (String(err?.message || '').startsWith('安全中止：')) throw err;
    return null;
  }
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

async function resolveCloudflareToken() {
  if (process.env.CLOUDFLARE_API_TOKEN?.trim()) {
    return { token: process.env.CLOUDFLARE_API_TOKEN.trim(), source: 'env:CLOUDFLARE_API_TOKEN' };
  }
  for (const filePath of TOKEN_FILES) {
    if (!existsSync(filePath)) continue;
    try {
      const content = await readFile(filePath, 'utf8');
      const token = parseEnvToken(content);
      if (token) return { token, source: filePath };
    } catch {
      /* Ignore unreadable candidate. */
    }
  }
  for (const filePath of WRANGLER_CONFIG_FILES) {
    if (!existsSync(filePath)) continue;
    try {
      const content = await readFile(filePath, 'utf8');
      const token = parseWranglerOauth(content);
      if (token) return { token, source: `wrangler:${filePath}` };
    } catch {
      /* Ignore unreadable candidate. */
    }
  }
  return { token: '', source: '' };
}

function runStep(label, args) {
  console.log(`==> ${label}`);
  execFileSync(process.execPath, args, { cwd: REPO_ROOT, stdio: 'inherit' });
}

function runDeployBaselineGuard({ allowDirty, forceBehind }) {
  try {
    const dirtyOut = execFileSync(
      'git',
      ['status', '--porcelain', '--', 'src', 'online', 'suishouji-preview', 'scripts'],
      { cwd: REPO_ROOT, encoding: 'utf8' }
    ).trim();
    if (dirtyOut && !allowDirty) {
      throw new Error(
        `安全中止：检测到未提交的代码改动，请先提交或使用独立 git worktree 再部署（如需强制忽略请加 --allow-dirty）：\n${dirtyOut}`
      );
    }
    const currentBranch = execFileSync(
      'git',
      ['rev-parse', '--abbrev-ref', 'HEAD'],
      { cwd: REPO_ROOT, encoding: 'utf8' }
    ).trim();
    const preferredBranch = (process.env.DEPLOY_BASE_BRANCH || '').trim()
      || (['main', 'codex/ip-workbench-prototype'].includes(currentBranch) ? currentBranch : 'main');
    execFileSync('git', ['fetch', 'origin', preferredBranch], { cwd: REPO_ROOT, stdio: 'pipe' });
    const remoteRef = `origin/${preferredBranch}`;
    const behindStr = execFileSync(
      'git',
      ['rev-list', '--count', `HEAD..${remoteRef}`],
      { cwd: REPO_ROOT, encoding: 'utf8' }
    ).trim();
    const behindCount = Number(behindStr || '0');
    if (Number.isFinite(behindCount) && behindCount > 0 && !forceBehind) {
      throw new Error(
        `安全中止：当前分支落后 ${remoteRef} 共 ${behindCount} 个提交，禁止覆盖线上接口，请先 rebase/merge（如需强制请加 --force-behind）`
      );
    }
  } catch (err) {
    if (String(err?.message || '').startsWith('安全中止：')) throw err;
    console.warn(`⚠️ 部署基线 Git 检查跳过: ${err?.message || String(err)}`);
  }
}

async function main() {
  const { dryRun, skipTests, skipGitCheck, allowDowngrade, allowDirty, forceBehind } = parseArgs(process.argv.slice(2));

  if (!dryRun) {
    runDeployBaselineGuard({ allowDirty, forceBehind: forceBehind || skipGitCheck });
  }

  runStep('构建 build/online-worker.mjs', ['scripts/build-online.mjs']);
  runStep('语法检查 build/online-worker.mjs', ['--check', 'build/online-worker.mjs']);
  if (!skipTests) {
    runStep('执行全量单元测试', ['--test', 'tests/*.test.mjs']);
  }

  const bundleText = await readFile(BUNDLE_PATH, 'utf8');
  const shellText = await readFile(SHELL_PATH, 'utf8');
  const versionMatch = /v\d{4}\.\d{2}\.\d{2}\.\d+/.exec(shellText);
  const targetVersion = versionMatch ? versionMatch[0] : 'unknown';
  const lineCount = bundleText.split('\n').length;
  const byteSize = Buffer.byteLength(bundleText, 'utf8');

  const liveVersionBefore = await checkLiveVersionDrift(targetVersion, allowDowngrade);
  const { token, source } = await resolveCloudflareToken();

  if (dryRun) {
    console.log(JSON.stringify({
      ok: true,
      dryRun: true,
      accountId: ACCOUNT_ID,
      scriptName: SCRIPT_NAME,
      expectedD1Id: EXPECTED_D1_ID,
      keepBindings: KEEP_BINDINGS,
      targetVersion,
      liveVersionBefore: liveVersionBefore || 'unknown',
      bundleLines: lineCount,
      bundleBytes: byteSize,
      tokenConfigured: Boolean(token),
      tokenSource: source || 'not-configured'
    }, null, 2));
    return;
  }

  if (!token) {
    console.error([
      '未检测到 CLOUDFLARE_API_TOKEN，无法免浏览器直发 Cloudflare Worker。',
      '请创建权限为 Workers Scripts:Edit + Account Settings:Read 的 Token 后写入（仅首次一次）：',
      '  mkdir -p ~/.config/solo-content-workspace && chmod 700 ~/.config/solo-content-workspace',
      '  printf \'CLOUDFLARE_API_TOKEN=你的Token\\n\' > ~/.config/solo-content-workspace/cloudflare.env',
      '  chmod 600 ~/.config/solo-content-workspace/cloudflare.env',
      '配置好后直接运行：node scripts/deploy-online.mjs'
    ].join('\n'));
    process.exit(2);
  }

  const apiBase = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/workers/scripts/${SCRIPT_NAME}`;
  const authHeaders = { Authorization: `Bearer ${token}` };

  console.log(`==> 读取线上 Worker (${SCRIPT_NAME}) 当前绑定与配置（来源：${source}）`);
  const settingsRes = await fetch(`${apiBase}/settings`, { headers: authHeaders });
  const settingsData = await settingsRes.json().catch(() => ({}));
  if (!settingsRes.ok || !settingsData.success) {
    throw new Error(`读取 Worker settings 失败 (${settingsRes.status}): ${JSON.stringify(settingsData.errors || settingsData)}`);
  }

  const currentSettings = settingsData.result || {};
  const bindings = Array.isArray(currentSettings.bindings) ? currentSettings.bindings : [];
  const hasExpectedD1 = bindings.some(b => b.type === 'd1' && b.name === 'DB' && b.id === EXPECTED_D1_ID);
  if (!hasExpectedD1) {
    throw new Error(`安全中止：线上 Worker 未检测到预期 D1 绑定 (${EXPECTED_D1_ID})`);
  }

  const nextBindings = bindings.filter(b => b.type === 'd1' || b.type === 'kv_namespace').map(b => {
    if (b.type === 'd1') return { type: 'd1', name: b.name, id: b.id || b.database_id };
    return { type: 'kv_namespace', name: b.name, namespace_id: b.namespace_id || b.id };
  });
  if (!nextBindings.some(b => b.type === 'kv_namespace' && b.name === 'STATE_KV')) {
    nextBindings.push({ type: 'kv_namespace', name: 'STATE_KV', namespace_id: STATE_KV_ID });
  }

  const metadata = {
    main_module: 'worker.js',
    bindings: nextBindings,
    keep_bindings: ['r2_bucket', 'plain_text', 'secret_text', 'service', 'durable_object_namespace'],
    ...(currentSettings.compatibility_date ? { compatibility_date: currentSettings.compatibility_date } : { compatibility_date: '2024-11-01' }),
    ...(Array.isArray(currentSettings.compatibility_flags) && currentSettings.compatibility_flags.length
      ? { compatibility_flags: currentSettings.compatibility_flags }
      : {})
  };

  const form = new FormData();
  form.set('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.set('worker.js', new Blob([bundleText], { type: 'application/javascript+module' }), 'worker.js');

  console.log(`==> 上传部署 ${SCRIPT_NAME} (${lineCount} 行 / ${byteSize} 字节 · 目标版本 ${targetVersion})`);
  const putRes = await fetch(apiBase, {
    method: 'PUT',
    headers: authHeaders,
    body: form
  });
  const putData = await putRes.json().catch(() => ({}));
  if (!putRes.ok || !putData.success) {
    throw new Error(`Worker 部署失败 (${putRes.status}): ${JSON.stringify(putData.errors || putData)}`);
  }

  console.log('==> 校验线上响应与目标版本...');
  const runnerHeaders = {
    'User-Agent': 'suishouji-runner/1.0',
    'Content-Type': 'application/json',
    'X-Workspace-Id': 'a0000000-0000-4000-8000-000000000001'
  };
  const deployCb = Date.now();
  const [siteRes, workRes, streamRes, catalogRes, ttsProbeRes, driveProbeRes, appJsRes, consoleAppRes, adminRes, commercialHealthRes, productRes, marketCatalogRes, bundleJsRes, canvasSummaryRes] = await Promise.all([
    fetch(`https://suishouji.wang/?_deploy_cb=${deployCb}`, { headers: { 'User-Agent': 'suishouji-runner/1.0' }, cache: 'no-store' }),
    fetch('https://work.suishouji.wang/', { headers: { 'User-Agent': 'suishouji-runner/1.0' }, cache: 'no-store' }),
    fetch(`https://work.suishouji.wang/api/media/gdrive-stream/${VERIFY_GDRIVE_FILE_ID}`, {
      method: 'HEAD',
      headers: { 'User-Agent': 'suishouji-runner/1.0' },
      cache: 'no-store'
    }),
    fetch('https://work.suishouji.wang/api/system/catalog', { headers: { 'User-Agent': 'suishouji-runner/1.0' }, cache: 'no-store' }),
    fetch('https://work.suishouji.wang/api/runner/tts', { method: 'POST', headers: runnerHeaders, body: '{}', cache: 'no-store' }),
    fetch('https://work.suishouji.wang/api/runner/drive/status', { method: 'POST', headers: runnerHeaders, body: '{}', cache: 'no-store' }),
    fetch('https://suishouji.wang/app.js?v=0925i', { headers: { 'User-Agent': 'suishouji-runner/1.0' }, cache: 'no-store' }),
    fetch(`https://app.suishouji.wang/?checkout=success&order=healthcheck&_deploy_cb=${deployCb}`, { headers: { 'User-Agent': 'suishouji-runner/1.0' }, cache: 'no-store' }),
    fetch('https://admin.suishouji.wang/', { headers: { 'User-Agent': 'suishouji-runner/1.0' }, cache: 'no-store', redirect: 'manual' }),
    fetch('https://suishouji.wang/api/commercial/health', { headers: { 'User-Agent': 'suishouji-runner/1.0' }, cache: 'no-store' }),
    fetch(`https://suishouji.wang/product?_deploy_cb=${deployCb}`, { headers: { 'User-Agent': 'suishouji-runner/1.0' }, cache: 'no-store' }),
    fetch('https://suishouji.wang/api/market/catalog', { headers: { 'User-Agent': 'suishouji-runner/1.0' }, cache: 'no-store' }),
    fetch(`https://work.suishouji.wang/ip/app-bundle.js?_deploy_cb=${deployCb}`, { method: 'HEAD', headers: { 'User-Agent': 'suishouji-runner/1.0' }, cache: 'no-store' }),
    fetch('https://work.suishouji.wang/api/canvas/projects?summary=1', { headers: { 'User-Agent': 'suishouji-runner/1.0' }, cache: 'no-store' })
  ]);
  const [liveHtml, workHtml, catalogJson, consoleHtml, productHtml] = await Promise.all([
    siteRes.text(),
    workRes.text(),
    catalogRes.json().catch(() => ({})),
    consoleAppRes.text(),
    productRes.text()
  ]);
  if (!siteRes.ok || !liveHtml.includes('视频生成引擎') || !workRes.ok) {
    throw new Error(`线上校验异常: suishouji=${siteRes.status}, work=${workRes.status}`);
  }
  if (!appJsRes.ok) {
    throw new Error(`线上 /app.js?v=0925i 异常（可能存在路由冲突）: HTTP ${appJsRes.status}`);
  }
  if (!consoleAppRes.ok || !consoleHtml.includes('视频生成引擎') || consoleHtml.includes('nav-admin-btn')) {
    throw new Error(`线上 app.suishouji.wang 商业控制台异常: HTTP ${consoleAppRes.status}`);
  }
  if (adminRes.status !== 302 || adminRes.headers.get('location') !== '/login?next=%2F') {
    throw new Error(`线上 admin.suishouji.wang 鉴权门禁异常: HTTP ${adminRes.status} -> ${adminRes.headers.get('location')}`);
  }
  if (!productRes.ok || !productHtml.includes('视频生成引擎')) {
    throw new Error(`线上 /product 产品落地页异常: HTTP ${productRes.status}`);
  }
  if (!bundleJsRes.ok || !canvasSummaryRes.ok) {
    throw new Error(`线上工作台 bundle 或摘要接口异常: bundle=${bundleJsRes.status}, summary=${canvasSummaryRes.status}`);
  }
  if (!commercialHealthRes.ok || !marketCatalogRes.ok) {
    throw new Error(`线上商业健康/目录接口异常: health=${commercialHealthRes.status}, catalog=${marketCatalogRes.status}`);
  }
  if (targetVersion !== 'unknown' && !liveHtml.includes(targetVersion) && !workHtml.includes(targetVersion)) {
    throw new Error(`线上页面未检测到版本 ${targetVersion}`);
  }
  if (targetVersion !== 'unknown' && catalogJson?.version && catalogJson.version !== targetVersion) {
    throw new Error(`线上 /api/system/catalog 版本不一致: expected=${targetVersion}, got=${catalogJson.version}`);
  }
  if (![200, 206].includes(streamRes.status)) {
    throw new Error(`线上 /api/media/gdrive-stream 校验失败: HTTP ${streamRes.status}`);
  }
  if ([404, 500, 502].includes(ttsProbeRes.status)) {
    throw new Error(`线上 /api/runner/tts 路由异常: HTTP ${ttsProbeRes.status}`);
  }
  if ([404, 500, 502].includes(driveProbeRes.status)) {
    throw new Error(`线上 /api/runner/drive/status 路由异常: HTTP ${driveProbeRes.status}`);
  }

  console.log(JSON.stringify({
    ok: true,
    scriptName: SCRIPT_NAME,
    deployedId: putData.result?.id || SCRIPT_NAME,
    etag: putData.result?.etag || '',
    targetVersion,
    catalogVersion: catalogJson?.version || '',
    d1Preserved: EXPECTED_D1_ID,
    liveStatus: siteRes.status,
    appJsStatus: appJsRes.status,
    consoleStatus: consoleAppRes.status,
    adminGateStatus: adminRes.status,
    productStatus: productRes.status,
    bundleJsStatus: bundleJsRes.status,
    canvasSummaryStatus: canvasSummaryRes.status,
    marketCatalogStatus: marketCatalogRes.status,
    commercialHealthStatus: commercialHealthRes.status,
    gdriveStreamStatus: streamRes.status,
    ttsProbeStatus: ttsProbeRes.status,
    driveProbeStatus: driveProbeRes.status
  }, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(err => {
    console.error(err?.message || err);
    process.exit(1);
  });
}
