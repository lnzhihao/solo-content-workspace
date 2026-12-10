#!/usr/bin/env node
/**
 * 随手记内容中台 · 受鉴权 Google Drive Resumable 上传客户端（零 Worker 流量/CPU）
 *
 * 读取配置（优先级：环境变量 > ~/.config/suishouji-runner/drive-proxy.json > tts-proxy.json）：
 *   - RUNNER_DRIVE_ENDPOINT / driveEndpoint / apiBase (默认 https://work.suishouji.wang)
 *   - RUNNER_DRIVE_TOKEN / driveToken / ttsToken
 *   - SOLO_WORKSPACE_ID / workspaceId
 *
 * 所有对 work.suishouji.wang 的请求统一携带 User-Agent: suishouji-runner/1.0，
 * 避免 Cloudflare Browser Integrity Check 对脚本默认 UA 返回 1010/403。
 */
import fs from 'node:fs';
import { stat, open } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_DRIVE_PROXY_CONFIG = path.join(os.homedir(), '.config', 'suishouji-runner', 'drive-proxy.json');
export const DEFAULT_TTS_PROXY_CONFIG = path.join(os.homedir(), '.config', 'suishouji-runner', 'tts-proxy.json');
export const DEFAULT_RUNNER_UA = 'suishouji-runner/1.0';
const DEFAULT_WORKSPACE_ID = 'a0000000-0000-4000-8000-000000000001';
const DEFAULT_API_BASE = 'https://work.suishouji.wang';
const CHUNK_SIZE = 8 * 1024 * 1024;

export function inferMimeType(filePath) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  const table = {
    '.mp4': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.json': 'application/json',
    '.md': 'text/markdown',
    '.txt': 'text/plain',
    '.csv': 'text/csv',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  };
  return table[ext] || 'application/octet-stream';
}

export function loadDriveProxyConfig(configPath = process.env.RUNNER_DRIVE_CONFIG || '') {
  let fileCfg = {};
  const candidates = configPath
    ? [configPath]
    : [DEFAULT_DRIVE_PROXY_CONFIG, DEFAULT_TTS_PROXY_CONFIG];
  let usedPath = candidates[0];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) {
      try {
        fileCfg = JSON.parse(fs.readFileSync(p, 'utf8'));
        usedPath = p;
        break;
      } catch {
        fileCfg = {};
      }
    }
  }
  const rawEndpoint = (
    process.env.RUNNER_DRIVE_ENDPOINT ||
    fileCfg.driveEndpoint ||
    fileCfg.apiBase ||
    fileCfg.ttsEndpoint ||
    process.env.SOLO_PREVIEW_BASE ||
    DEFAULT_API_BASE
  ).trim().replace(/\/+$/, '');
  const apiBase = rawEndpoint.replace(/\/api\/runner\/(?:drive|tts).*$/, '');
  const driveToken = (process.env.RUNNER_DRIVE_TOKEN || fileCfg.driveToken || fileCfg.ttsToken || '').trim();
  const workspaceId = (process.env.SOLO_WORKSPACE_ID || fileCfg.workspaceId || DEFAULT_WORKSPACE_ID).trim();
  return {
    configured: Boolean(apiBase && driveToken),
    configPath: usedPath,
    apiBase,
    driveToken,
    workspaceId,
    defaultPreviewFolderId: fileCfg.defaultPreviewFolderId || '1ltcdd4og1PctipggHrzv5RxlTThfjbzi',
    defaultStudioFolderId: fileCfg.defaultStudioFolderId || '1DSf73WGCPsU0r3VjFaMGHaIZiZBa8cPs'
  };
}

export async function driveProxyRequest(cfg, route, body = {}, timeoutMs = 25000) {
  if (!cfg?.driveToken) {
    throw new Error('DRIVE_PROXY_TOKEN_MISSING: 请先配置 ~/.config/suishouji-runner/drive-proxy.json 或 tts-proxy.json');
  }
  const url = `${cfg.apiBase.replace(/\/+$/, '')}/api/runner/drive${route}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': DEFAULT_RUNNER_UA,
      'X-Workspace-Id': cfg.workspaceId || DEFAULT_WORKSPACE_ID,
      'X-Runner-Drive-Token': cfg.driveToken,
      'X-Runner-Token': cfg.driveToken
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`DRIVE_PROXY_${res.status}: ${data?.message || data?.error || text.slice(0, 200)}`);
  }
  return data;
}

export async function putResumableToGoogle(uploadUrl, filePath, mimeType, fileSizeBytes) {
  const fh = await open(filePath, 'r');
  try {
    if (fileSizeBytes <= CHUNK_SIZE) {
      const buf = Buffer.allocUnsafe(fileSizeBytes);
      let readTotal = 0;
      while (readTotal < fileSizeBytes) {
        const { bytesRead } = await fh.read(buf, readTotal, fileSizeBytes - readTotal, readTotal);
        if (!bytesRead) break;
        readTotal += bytesRead;
      }
      const payload = readTotal === fileSizeBytes ? buf : buf.subarray(0, readTotal);
      let lastErr;
      for (let attempt = 1; attempt <= 4; attempt++) {
        try {
          const res = await fetch(uploadUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': mimeType,
              'Content-Length': String(payload.length)
            },
            body: payload,
            signal: AbortSignal.timeout(180000)
          });
          if (res.ok) {
            return await res.json();
          }
          const errText = await res.text().catch(() => '');
          lastErr = new Error(`GOOGLE_PUT_${res.status}: ${errText.slice(0, 240)}`);
          if (![429, 500, 502, 503, 504].includes(res.status)) throw lastErr;
        } catch (err) {
          lastErr = err;
        }
        await new Promise(r => setTimeout(r, attempt * 1500));
      }
      throw lastErr;
    }

    let offset = 0;
    let finalMeta = null;
    while (offset < fileSizeBytes) {
      let chunkDone = false;
      let lastErr;
      let uploadedOffsetOverride = null;
      for (let attempt = 1; attempt <= 4; attempt++) {
        if (attempt > 1) {
          try {
            const probeRes = await fetch(uploadUrl, {
              method: 'PUT',
              headers: {
                'Content-Length': '0',
                'Content-Range': `bytes */${fileSizeBytes}`
              },
              signal: AbortSignal.timeout(30000)
            });
            if (probeRes.status === 200 || probeRes.status === 201) {
              finalMeta = await probeRes.json();
              offset = fileSizeBytes;
              chunkDone = true;
              break;
            }
            if (probeRes.status === 308) {
              const rangeHdr = probeRes.headers.get('range') || '';
              const rm = /^bytes=0-(\d+)$/i.exec(rangeHdr.trim());
              if (rm) {
                const confirmedEnd = Number(rm[1]);
                if (Number.isFinite(confirmedEnd) && confirmedEnd + 1 > offset) {
                  uploadedOffsetOverride = confirmedEnd + 1;
                  chunkDone = true;
                  break;
                }
              }
            }
          } catch { /* fallback to retry current chunk */ }
        }
        const len = Math.min(CHUNK_SIZE, fileSizeBytes - offset);
        const buf = Buffer.allocUnsafe(len);
        const { bytesRead } = await fh.read(buf, 0, len, offset);
        const chunk = bytesRead === len ? buf : buf.subarray(0, bytesRead);
        const endByte = offset + chunk.length - 1;
        try {
          const res = await fetch(uploadUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': mimeType,
              'Content-Length': String(chunk.length),
              'Content-Range': `bytes ${offset}-${endByte}/${fileSizeBytes}`
            },
            body: chunk,
            signal: AbortSignal.timeout(180000)
          });
          if (res.status === 308) {
            offset += chunk.length;
            chunkDone = true;
            break;
          }
          if (res.ok) {
            finalMeta = await res.json();
            offset += chunk.length;
            chunkDone = true;
            break;
          }
          const errText = await res.text().catch(() => '');
          lastErr = new Error(`GOOGLE_CHUNK_PUT_${res.status}: ${errText.slice(0, 240)}`);
          if (![429, 500, 502, 503, 504].includes(res.status)) throw lastErr;
        } catch (err) {
          lastErr = err;
        }
        await new Promise(r => setTimeout(r, attempt * 1500));
      }
      if (!chunkDone) throw lastErr;
      if (uploadedOffsetOverride !== null) offset = uploadedOffsetOverride;
    }
    return finalMeta;
  } finally {
    await fh.close();
  }
}

export async function uploadFileViaProxy(cfg, filePath, options = {}) {
  const st = await stat(filePath);
  const fileName = options.fileName || path.basename(filePath);
  const mimeType = options.mimeType || inferMimeType(filePath);
  const initData = await driveProxyRequest(cfg, '/init-upload', {
    fileName,
    mimeType,
    fileSizeBytes: st.size,
    ...(options.folderId ? { folderId: options.folderId } : {}),
    ...(options.parentFolderId ? { parentFolderId: options.parentFolderId } : {}),
    ...(options.subpath ? { subpath: options.subpath } : {})
  });
  const uploaded = await putResumableToGoogle(initData.uploadUrl, filePath, mimeType, st.size);
  if (!uploaded?.id) {
    throw new Error(`GOOGLE_UPLOAD_MISSING_ID: ${JSON.stringify(uploaded || {})}`);
  }
  if (options.finalize === false) {
    return {
      id: uploaded.id,
      name: uploaded.name || fileName,
      sizeBytes: st.size,
      mimeType,
      targetFolderId: initData.targetFolderId || initData.folderId
    };
  }
  const fin = await driveProxyRequest(cfg, '/finalize', {
    fileId: uploaded.id,
    shareAnyoneReader: options.shareAnyoneReader !== false,
    ...(options.registerVideo ? { registerVideo: options.registerVideo } : {})
  });
  return {
    ...fin,
    id: fin.driveFileId || fin.fileId || uploaded.id,
    name: fileName,
    sizeBytes: fin.fileSizeBytes || st.size,
    targetFolderId: initData.targetFolderId || initData.folderId
  };
}

export async function finalizeDriveUpload(cfg, payload) {
  return driveProxyRequest(cfg, '/finalize', payload);
}

export async function listDriveFolder(cfg, payload) {
  return driveProxyRequest(cfg, '/list', payload);
}

export async function checkDriveProxyHealth(cfg, verifyToken = false) {
  return driveProxyRequest(cfg, '/status', { verifyToken });
}

function parseCliArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      out._.push(a);
      continue;
    }
    const key = a.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) out[key] = 'true';
    else { out[key] = next; i++; }
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseCliArgs(process.argv.slice(2));
  const cmd = args._[0] || (args.file ? 'upload' : 'health');
  const cfg = loadDriveProxyConfig(args.config);

  const rawBase = args['api-base'] || args.base;
  if (rawBase) cfg.apiBase = rawBase.replace(/\/+$/, '');
  if (args.token) cfg.driveToken = args.token.trim();

  if (cmd === 'health') {
    const res = await checkDriveProxyHealth(cfg, args.verify === 'true');
    console.log(JSON.stringify(res, null, 2));
  } else if (cmd === 'upload') {
    if (!args.file) {
      console.error('Usage: node scripts/upload-drive.mjs [upload] --file <path> [--name <name>] [--mime <type>] [--folder-id <id>] [--subpath runtime-tasks/<id>] [--private|--no-share]');
      process.exit(1);
    }
    const res = await uploadFileViaProxy(cfg, args.file, {
      fileName: args.name || '',
      mimeType: args.mime || '',
      folderId: args['folder-id'] || '',
      parentFolderId: args['parent-folder-id'] || '',
      subpath: args.subpath || '',
      shareAnyoneReader: args['no-share'] !== 'true' && args.private !== 'true'
    });
    console.log(JSON.stringify(res, null, 2));
  } else if (cmd === 'list') {
    const res = await listDriveFolder(cfg, {
      folderId: args['folder-id'] || '',
      parentFolderId: args['parent-folder-id'] || '',
      subpath: args.subpath || ''
    });
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.error(`Unknown command: ${cmd}. Supported: health | upload | list`);
    process.exit(1);
  }
}
