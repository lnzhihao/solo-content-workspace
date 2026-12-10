/**
 * 双端看板同步目标解析与镜像分发工具：
 * 主目标：当前内容中台（默认 https://work.suishouji.wang）
 * 备目标：公司数据看板内容中心（默认 https://xhs-board.jennie.im，支持 XHS_AUTH_TOKEN / XHS_BOARD_COOKIE）
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const DEFAULT_PRIMARY_BASE = 'https://work.suishouji.wang';
export const DEFAULT_SECONDARY_BASE = 'https://xhs-board.jennie.im';
export const DEFAULT_WORKSPACE_ID = 'a0000000-0000-4000-8000-000000000001';

function readEnvFileValues() {
  const candidates = [
    join(homedir(), '.config', 'solo-content-workspace', 'xhs-board.env'),
    join(homedir(), '.gemini', 'config', '.env'),
  ];
  const out = {};
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    try {
      const text = readFileSync(file, 'utf8');
      for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eq = line.indexOf('=');
        if (eq <= 0) continue;
        const k = line.slice(0, eq).trim();
        let v = line.slice(eq + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        if (k && !(k in out)) out[k] = v;
      }
    } catch {
      /* ignore unreadable env file */
    }
  }
  return out;
}

function normalizeBase(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

export function resolveDualSyncConfig(primaryOverride = '') {
  const fileEnv = readEnvFileValues();
  const getVar = (name) => String(process.env[name] ?? fileEnv[name] ?? '').trim();

  const primaryBase = normalizeBase(
    primaryOverride || getVar('SOLO_PREVIEW_BASE') || DEFAULT_PRIMARY_BASE,
  );
  const explicitDual = getVar('SOLO_DUAL_TARGETS')
    .split(',')
    .map(normalizeBase)
    .filter(Boolean);
  const xhsBase = normalizeBase(getVar('XHS_BOARD_BASE') || DEFAULT_SECONDARY_BASE);
  const xhsToken = getVar('XHS_AUTH_TOKEN') || getVar('XHS_BOARD_TOKEN');
  const xhsCookie = getVar('XHS_BOARD_COOKIE');
  const disableDual = ['0', 'false', 'off'].includes(getVar('SOLO_DUAL_SYNC').toLowerCase());

  const secondaryTargets = [];
  if (!disableDual) {
    const seen = new Set([primaryBase]);
    const pushTarget = (baseUrl, authHeaders = {}) => {
      const clean = normalizeBase(baseUrl);
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      secondaryTargets.push({ base: clean, headers: authHeaders });
    };
    for (const target of explicitDual) {
      const headers = target === xhsBase
        ? {
            ...(xhsToken ? { 'x-auth-token': xhsToken } : {}),
            ...(xhsCookie ? { cookie: xhsCookie } : {}),
          }
        : {};
      pushTarget(target, headers);
    }
    if ((xhsToken || xhsCookie || getVar('XHS_BOARD_BASE')) && xhsBase) {
      pushTarget(xhsBase, {
        ...(xhsToken ? { 'x-auth-token': xhsToken } : {}),
        ...(xhsCookie ? { cookie: xhsCookie } : {}),
      });
    }
  }

  return {
    primaryBase,
    secondaryTargets,
    xhsBase,
    hasXhsAuth: Boolean(xhsToken || xhsCookie),
  };
}

export async function mirrorToSecondaryTargets({
  primaryBase = '',
  path = '',
  method = 'POST',
  body = undefined,
  workspaceId = DEFAULT_WORKSPACE_ID,
  headers = {},
  fetchImpl = globalThis.fetch,
  timeoutMs = 15000,
} = {}) {
  const { secondaryTargets } = resolveDualSyncConfig(primaryBase);
  if (!secondaryTargets.length || !path || typeof fetchImpl !== 'function') return [];

  const results = [];
  for (const target of secondaryTargets) {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${target.base}${cleanPath}`;
    try {
      const res = await fetchImpl(url, {
        method,
        headers: {
          'content-type': 'application/json',
          'x-workspace-id': workspaceId,
          'x-studio-sync-origin': 'dual-push',
          origin: target.base,
          ...target.headers,
          ...headers,
        },
        ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(timeoutMs),
      });
      results.push({ base: target.base, ok: res.ok, status: res.status });
    } catch (err) {
      results.push({ base: target.base, ok: false, status: 0, error: err?.message || String(err) });
    }
  }
  return results;
}
