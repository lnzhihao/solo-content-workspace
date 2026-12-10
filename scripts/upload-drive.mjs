#!/usr/bin/env node
/**
 * Cross-Mac authenticated Google Drive resumable upload CLI (zero external deps).
 * Uses Worker /api/runner/drive/init-upload -> direct PUT to Google -> /api/runner/drive/finalize.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const USER_AGENT = 'Suishouji-Runner/2026.12';
const DEFAULT_CFG_PATH = path.join(os.homedir(), '.config', 'suishouji-runner', 'tts-proxy.json');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) out[key] = 'true';
    else { out[key] = next; i++; }
  }
  return out;
}

function inferMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    '.mp4': 'video/mp4',
    '.mov': 'video/quicktime',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.json': 'application/json'
  };
  return map[ext] || 'application/octet-stream';
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const filePath = args.file ? path.resolve(args.file) : '';
  if (!filePath) {
    console.error('用法: node scripts/upload-drive.mjs --file <path> [--name <fileName>] [--folder-id <id>] [--mime <type>] [--private] [--config <path>]');
    process.exit(1);
  }
  const cfgPath = args.config ? path.resolve(args.config) : DEFAULT_CFG_PATH;
  const cfg = JSON.parse(await fs.readFile(cfgPath, 'utf8'));
  const apiBase = (args['api-base'] || cfg.apiBase || new URL(cfg.ttsEndpoint).origin).replace(/\/+$/, '');
  const token = (cfg.driveToken || cfg.ttsToken || '').trim();
  const workspaceId = (cfg.workspaceId || '').trim();
  if (!token || !workspaceId) {
    throw new Error(`配置文件缺少 ttsToken/driveToken 或 workspaceId: ${cfgPath}`);
  }

  const stat = await fs.stat(filePath);
  const fileName = (args.name || path.basename(filePath)).trim();
  const mimeType = (args.mime || inferMimeType(filePath)).trim();
  const folderId = args['folder-id'] ? args['folder-id'].trim() : undefined;
  const makePublic = args.private !== 'true';

  const initRes = await fetch(`${apiBase}/api/runner/drive/init-upload`, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/json',
      'X-Workspace-Id': workspaceId,
      'X-Runner-Token': token
    },
    body: JSON.stringify({
      fileName,
      mimeType,
      sizeBytes: stat.size,
      ...(folderId ? { folderId } : {})
    })
  });
  const initData = await initRes.json().catch(() => ({}));
  if (!initRes.ok || !initData.ok || !initData.uploadUrl) {
    throw new Error(`init-upload 失败 (${initRes.status}): ${JSON.stringify(initData)}`);
  }

  const fileBytes = await fs.readFile(filePath);
  const putRes = await fetch(initData.uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': mimeType,
      'Content-Length': String(fileBytes.length)
    },
    body: fileBytes
  });
  const putData = await putRes.json().catch(() => ({}));
  const fileId = typeof putData?.id === 'string' ? putData.id.trim() : '';
  if (!putRes.ok || !fileId) {
    throw new Error(`Google Drive 直传失败 (${putRes.status}): ${JSON.stringify(putData)}`);
  }

  const finRes = await fetch(`${apiBase}/api/runner/drive/finalize`, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/json',
      'X-Workspace-Id': workspaceId,
      'X-Runner-Token': token
    },
    body: JSON.stringify({ fileId, makePublic })
  });
  const finData = await finRes.json().catch(() => ({}));
  if (!finRes.ok || !finData.ok) {
    throw new Error(`finalize 失败 (${finRes.status}): ${JSON.stringify(finData)}`);
  }

  console.log(JSON.stringify({
    ...finData,
    fileName,
    mimeType,
    sizeBytes: fileBytes.length,
    folderId: initData.folderId
  }, null, 2));
}

main().catch(err => {
  console.error(err?.message || String(err));
  process.exit(1);
});
