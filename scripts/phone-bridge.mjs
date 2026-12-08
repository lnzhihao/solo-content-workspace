#!/usr/bin/env node
import http from 'node:http';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { homedir } from 'node:os';

const execFileAsync = promisify(execFile);
const HOST = process.env.PHONE_BRIDGE_HOST || '127.0.0.1';
const PORT = Number(process.env.PHONE_BRIDGE_PORT || 18765);
const HOME = homedir();
const ALLOWED_MEDIA_ROOTS = [
  resolve(HOME, 'Desktop/视频生成'),
  resolve(HOME, 'Desktop/视频')
];
const ALLOWED_MEDIA_EXT = /\.(mp4|mov|m4v|png|jpg|jpeg|webp)$/i;
const SERIAL_RE = /^[A-Za-z0-9._:-]{2,120}$/;
const APP_PACKAGES = {
  douyin: 'com.ss.android.ugc.aweme',
  xhs: 'com.xingin.xhs',
  weixin: 'com.tencent.mm'
};

function findBinary(name) {
  const candidates = [
    resolve(HOME, '.local/bin', name),
    `/opt/homebrew/bin/${name}`,
    `/usr/local/bin/${name}`,
    `/usr/bin/${name}`
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return name;
}

const ADB_BIN = findBinary('adb');
const SCRCPY_BIN = findBinary('scrcpy');
const MOBILE_CLI_CANDIDATES = ['droidrun', 'uiautomator2', 'mobile-use'];

export function isOriginAllowed(origin) {
  if (!origin) return true;
  try {
    const u = new URL(origin);
    if (u.origin === 'https://suishouji.wang') return true;
    if (u.origin === 'https://solo-content-workspace.duibiao-ads.workers.dev') return true;
    if (u.origin === 'https://work.suishouji.wang') return true;
    if (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return true;
    return false;
  } catch {
    return false;
  }
}

export function validateSerial(serial) {
  return typeof serial === 'string' && SERIAL_RE.test(serial) && !serial.startsWith('-');
}

export async function validateSafeMediaPath(filePath) {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    throw new Error('缺少本地媒体文件路径');
  }
  const abs = resolve(filePath.trim());
  if (!ALLOWED_MEDIA_EXT.test(abs)) {
    throw new Error('仅支持推送 .mp4 / .mov / .png / .jpg / .webp 文件');
  }
  const real = await realpath(abs);
  const realRoots = await Promise.all(
    ALLOWED_MEDIA_ROOTS.map(async r => {
      try {
        return await realpath(r);
      } catch {
        return r;
      }
    })
  );
  const inside = realRoots.some(root => real === root || real.startsWith(root + '/'));
  if (!inside) {
    throw new Error('文件路径必须位于 ~/Desktop/视频生成 或 ~/Desktop/视频 目录内');
  }
  return real;
}

async function safeExec(bin, args, timeout = 8000) {
  try {
    const res = await execFileAsync(bin, args, { timeout, maxBuffer: 4 * 1024 * 1024 });
    return { ok: true, stdout: res.stdout || '', stderr: res.stderr || '' };
  } catch (err) {
    return {
      ok: false,
      stdout: err.stdout || '',
      stderr: err.stderr || err.message || 'exec failed'
    };
  }
}

async function detectTools() {
  const adbVer = await safeExec(ADB_BIN, ['version'], 4000);
  const scrcpyVer = await safeExec(SCRCPY_BIN, ['--version'], 4000);
  let mobileCli = null;
  for (const name of MOBILE_CLI_CANDIDATES) {
    const bin = findBinary(name);
    if (existsSync(bin)) {
      const ver = await safeExec(bin, ['--help'], 4000);
      mobileCli = { name, path: bin, available: ver.ok };
      break;
    }
  }
  return {
    adb: {
      path: ADB_BIN,
      available: adbVer.ok,
      version: (adbVer.stdout.split('\n')[0] || '').trim()
    },
    scrcpy: {
      path: SCRCPY_BIN,
      available: scrcpyVer.ok,
      version: (scrcpyVer.stdout.split('\n')[0] || '').trim()
    },
    mobileCli: mobileCli || { name: 'none', path: '', available: false }
  };
}

export function parseAdbDevices(stdout) {
  const lines = String(stdout || '').split(/\r?\n/).slice(1);
  const devices = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    const serial = parts[0];
    const state = parts[1] || 'unknown';
    if (!validateSerial(serial)) continue;
    const attrs = {};
    for (const token of parts.slice(2)) {
      const idx = token.indexOf(':');
      if (idx > 0) attrs[token.slice(0, idx)] = token.slice(idx + 1);
    }
    devices.push({
      serial,
      state,
      online: state === 'device',
      model: (attrs.model || '').replace(/_/g, ' ') || attrs.device || serial,
      device: attrs.device || '',
      product: attrs.product || '',
      transportId: attrs.transport_id || ''
    });
  }
  return devices;
}

async function enrichDevice(dev) {
  if (!dev.online) return { ...dev, resolution: '', battery: null };
  const [wm, bat] = await Promise.all([
    safeExec(ADB_BIN, ['-s', dev.serial, 'shell', 'wm', 'size'], 3500),
    safeExec(ADB_BIN, ['-s', dev.serial, 'shell', 'dumpsys', 'battery'], 3500)
  ]);
  const resMatch = wm.stdout.match(/Physical size:\s*(\d+x\d+)/i) || wm.stdout.match(/(\d+x\d+)/);
  const batMatch = bat.stdout.match(/level:\s*(\d+)/i);
  return {
    ...dev,
    resolution: resMatch ? resMatch[1] : '',
    battery: batMatch ? Number(batMatch[1]) : null
  };
}

async function listDevices() {
  const res = await safeExec(ADB_BIN, ['devices', '-l'], 5000);
  if (!res.ok) return { ok: false, error: res.stderr, devices: [] };
  const base = parseAdbDevices(res.stdout);
  const devices = await Promise.all(base.map(enrichDevice));
  return { ok: true, devices };
}

function launchScrcpyWindow(serial, opts = {}) {
  const args = ['-s', serial, '--max-size', String(opts.maxSize || 960)];
  if (opts.title) args.push('--window-title', String(opts.title).slice(0, 60));
  if (Number.isFinite(opts.x)) args.push('--window-x', String(Math.round(opts.x)));
  if (Number.isFinite(opts.y)) args.push('--window-y', String(Math.round(opts.y)));
  if (Number.isFinite(opts.width)) args.push('--window-width', String(Math.round(opts.width)));
  if (Number.isFinite(opts.height)) args.push('--window-height', String(Math.round(opts.height)));
  const child = spawn(SCRCPY_BIN, args, {
    detached: true,
    stdio: 'ignore'
  });
  child.unref();
  return { pid: child.pid, args };
}

function sendJson(res, status, data, origin) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  };
  if (origin && isOriginAllowed(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Vary'] = 'Origin';
  }
  res.writeHead(status, headers);
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 1024 * 1024) throw new Error('请求体过大');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  return text ? JSON.parse(text) : {};
}

export function createPhoneBridgeServer() {
  return http.createServer(async (req, res) => {
    const origin = req.headers.origin || '';
    if (!isOriginAllowed(origin)) {
      sendJson(res, 403, { ok: false, error: 'ORIGIN_NOT_ALLOWED' }, '');
      return;
    }
    if (req.method === 'OPTIONS') {
      sendJson(res, 204, {}, origin);
      return;
    }
    const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    try {
      if (req.method === 'GET' && url.pathname === '/health') {
        const [tools, devRes] = await Promise.all([detectTools(), listDevices()]);
        const onlineCount = devRes.devices.filter(d => d.online).length;
        sendJson(res, 200, {
          ok: true,
          service: 'suishouji-phone-bridge',
          port: PORT,
          tools,
          onlineCount,
          totalDevices: devRes.devices.length,
          checkedAt: new Date().toISOString()
        }, origin);
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/devices') {
        const devRes = await listDevices();
        sendJson(res, devRes.ok ? 200 : 500, devRes, origin);
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/devices/mirror-grid') {
        const body = await readBody(req);
        const devRes = await listDevices();
        const online = devRes.devices.filter(d => d.online);
        if (!online.length) {
          sendJson(res, 404, { ok: false, error: '未检测到在线 ADB 手机设备' }, origin);
          return;
        }
        const cols = Math.max(1, Math.min(4, Number(body.cols) || 3));
        const winW = Number(body.width) || 320;
        const winH = Number(body.height) || 680;
        const launched = online.map((d, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const proc = launchScrcpyWindow(d.serial, {
            title: `${d.model} (${d.serial})`,
            x: 40 + col * (winW + 18),
            y: 48 + row * (winH + 40),
            width: winW,
            height: winH,
            maxSize: 960
          });
          return { serial: d.serial, model: d.model, pid: proc.pid };
        });
        sendJson(res, 200, { ok: true, launched }, origin);
        return;
      }

      const mirrorMatch = /^\/api\/devices\/([^/]+)\/mirror$/.exec(url.pathname);
      if (req.method === 'POST' && mirrorMatch) {
        const serial = decodeURIComponent(mirrorMatch[1]);
        if (!validateSerial(serial)) {
          sendJson(res, 400, { ok: false, error: '无效的设备序列号' }, origin);
          return;
        }
        const body = await readBody(req);
        const proc = launchScrcpyWindow(serial, {
          title: body.title || `手机 ${serial}`,
          maxSize: Number(body.maxSize) || 960
        });
        sendJson(res, 200, { ok: true, serial, pid: proc.pid }, origin);
        return;
      }

      const launchMatch = /^\/api\/devices\/([^/]+)\/launch-app$/.exec(url.pathname);
      if (req.method === 'POST' && launchMatch) {
        const serial = decodeURIComponent(launchMatch[1]);
        if (!validateSerial(serial)) {
          sendJson(res, 400, { ok: false, error: '无效的设备序列号' }, origin);
          return;
        }
        const body = await readBody(req);
        if (!body.app || !Object.hasOwn(APP_PACKAGES, body.app)) {
          sendJson(res, 400, { ok: false, error: '不支持的应用标识' }, origin);
          return;
        }
        const pkg = APP_PACKAGES[body.app];
        const appRes = await safeExec(ADB_BIN, [
          '-s', serial, 'shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1'
        ], 5000);
        if (!appRes.ok) {
          sendJson(res, 500, { ok: false, error: appRes.stderr || `唤起 ${pkg} 失败` }, origin);
          return;
        }
        sendJson(res, 200, { ok: true, serial, appLaunched: pkg }, origin);
        return;
      }

      const pushMatch = /^\/api\/devices\/([^/]+)\/push-video$/.exec(url.pathname);
      if (req.method === 'POST' && pushMatch) {
        const serial = decodeURIComponent(pushMatch[1]);
        if (!validateSerial(serial)) {
          sendJson(res, 400, { ok: false, error: '无效的设备序列号' }, origin);
          return;
        }
        const body = await readBody(req);
        const safePath = await validateSafeMediaPath(body.filePath);
        const fileName = safePath.split('/').pop();
        const remoteDir = '/sdcard/Movies/Suishouji';
        const remotePath = `${remoteDir}/${fileName}`;
        await safeExec(ADB_BIN, ['-s', serial, 'shell', 'mkdir', '-p', remoteDir], 5000);
        const pushRes = await safeExec(ADB_BIN, ['-s', serial, 'push', safePath, remotePath], 120000);
        if (!pushRes.ok) {
          sendJson(res, 500, { ok: false, error: pushRes.stderr || '推送失败' }, origin);
          return;
        }
        await safeExec(ADB_BIN, [
          '-s', serial, 'shell', 'am', 'broadcast',
          '-a', 'android.intent.action.MEDIA_SCANNER_SCAN_FILE',
          '-d', `file://${remotePath}`
        ], 5000);

        let appLaunched = '';
        if (body.launchApp && Object.hasOwn(APP_PACKAGES, body.launchApp)) {
          const pkg = APP_PACKAGES[body.launchApp];
          const appRes = await safeExec(ADB_BIN, [
            '-s', serial, 'shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1'
          ], 5000);
          if (appRes.ok) appLaunched = pkg;
        }
        sendJson(res, 200, {
          ok: true,
          serial,
          remotePath,
          appLaunched
        }, origin);
        return;
      }

      sendJson(res, 404, { ok: false, error: 'NOT_FOUND' }, origin);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message || 'BAD_REQUEST' }, origin);
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createPhoneBridgeServer();
  server.listen(PORT, HOST, () => {
    console.log(`Suishouji Phone Bridge listening on http://${HOST}:${PORT}`);
  });
}
