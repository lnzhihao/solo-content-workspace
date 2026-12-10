#!/usr/bin/env node
/**
 * Cross-Mac authenticated MiniMax TTS proxy CLI (zero external deps).
 * Sends explicit User-Agent to avoid Cloudflare WAF blocking Python-urllib default UA.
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

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const outPath = args.out ? path.resolve(args.out) : '';
  let text = args.text ? String(args.text) : '';
  if (!text && args['text-file']) {
    text = await fs.readFile(path.resolve(args['text-file']), 'utf8');
  }
  text = text.trim();
  if (!text || !outPath) {
    console.error('用法: node scripts/tts-proxy.mjs --text "..."|--text-file <txt> --out <mp3> [--voice-id <id>] [--speed 1.14] [--model speech-2.8-turbo] [--lang-boost Chinese] [--config <path>]');
    process.exit(1);
  }

  const cfgPath = args.config ? path.resolve(args.config) : DEFAULT_CFG_PATH;
  const cfg = JSON.parse(await fs.readFile(cfgPath, 'utf8'));
  const endpoint = (cfg.ttsEndpoint || '').trim();
  const token = (cfg.ttsToken || '').trim();
  const workspaceId = (cfg.workspaceId || '').trim();
  if (!endpoint || !token || !workspaceId) {
    throw new Error(`配置文件缺少 ttsEndpoint/ttsToken/workspaceId: ${cfgPath}`);
  }

  const voiceId = (args['voice-id'] || cfg.defaultVoiceId || 'male-qn-jingying-jingpin').trim();
  const model = (args.model || cfg.defaultModel || 'speech-2.8-turbo').trim();
  const speed = args.speed !== undefined ? Number(args.speed) : Number(cfg.defaultSpeed || 1.14);
  const format = (args.format || 'mp3').trim();
  const languageBoost = args['lang-boost'] ? args['lang-boost'].trim() : undefined;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/json',
      'X-Workspace-Id': workspaceId,
      'X-Runner-Tts-Token': token
    },
    body: JSON.stringify({
      text,
      voiceId,
      model,
      speed,
      format,
      ...(languageBoost ? { language_boost: languageBoost } : {})
    })
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`TTS 代理请求失败 (${res.status}): ${errBody.slice(0, 300)}`);
  }

  const audioBuf = Buffer.from(await res.arrayBuffer());
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, audioBuf);

  console.log(JSON.stringify({
    ok: true,
    outPath,
    bytes: audioBuf.length,
    voiceId: res.headers.get('x-tts-voice-id') || voiceId,
    model: res.headers.get('x-tts-model') || model,
    durationMs: res.headers.get('x-tts-duration-ms') || ''
  }, null, 2));
}

main().catch(err => {
  console.error(err?.message || String(err));
  process.exit(1);
});
