#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify, parseArgs } from 'node:util';
import {
  normalizeWhiteboxContract, whiteboxBindingIssues, whiteboxMergeRegistry, WHITEBOX_GOOGLE_LABEL, WHITEBOX_STEM_LABELS,
} from '../src/whitebox/contract.mjs';
import { validateWhiteboxProject, whiteboxDigest, WHITEBOX_DRAFT, WHITEBOX_STEPS,
  WHITEBOX_LOUDNESS_METER, WHITEBOX_LOUDNESS_INTERVAL, WHITEBOX_LUFS_MIN, WHITEBOX_LUFS_MAX } from '../src/whitebox/project.mjs';

const exec = promisify(execFile);
const scripts = join(homedir(), '.gemini/config/skills/video-1to1-iteration-engine/scripts');
const json = async file => JSON.parse(await readFile(file, 'utf8'));
const builtIn = await json(new URL('../src/whitebox/product-lines.json', import.meta.url));
const readOutput = (name, args) => exec(name, args, { maxBuffer: 6 * 1024 * 1024, timeout: 180000 });
async function writeUnchanged(path, text) {
  try { await writeFile(path, text, { mode: 0o600, flag: 'wx' }); }
  catch (error) {
    if (error.code !== 'EEXIST' || await readFile(path, 'utf8') !== text) throw error;
  }
}
const privateJson = (path, data) => writeUnchanged(path, JSON.stringify(data, null, 2) + '\n');

export async function whiteboxCliRegistry(path) {
  return path ? whiteboxMergeRegistry(builtIn, await json(path)) : builtIn;
}

async function hashFile(path) {
  const sha = createHash('sha256');
  for await (const chunk of createReadStream(path)) sha.update(chunk);
  return sha.digest('hex');
}

export async function probeWhiteboxFile(file) {
  const { stdout } = await readOutput('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]);
  const { streams = [], format = {} } = JSON.parse(stdout);
  const videos = streams.filter(row => row.codec_type === 'video');
  const audios = streams.filter(row => row.codec_type === 'audio');
  const [num, den] = (videos[0]?.avg_frame_rate || '').split('/').map(Number);
  const durationSec = Math.max(0, ...[format.duration, ...streams.map(s => s.duration)].map(Number).filter(Number.isFinite));
  if (!durationSec || (!videos.length && !audios.length)) throw Error('媒体缺可核验时长或流');
  const sampleRateHz = Number(audios[0]?.sample_rate);
  const channels = Number(audios[0]?.channels);
  const audioCodec = typeof audios[0]?.codec_name === 'string' && audios[0].codec_name ? audios[0].codec_name : null;
  const rawBits = Number(audios[0]?.bits_per_sample) || Number(audios[0]?.bits_per_raw_sample) || 0;
  const pcmBits = audioCodec && /^pcm_[su](8|16|24|32)(?:le|be)?$/.exec(audioCodec)?.[1];
  const bitDepth = rawBits > 0 ? rawBits : pcmBits ? Number(pcmBits) : null;
  return {
    method: 'ffprobe', sha256: await hashFile(file), probedAt: new Date().toISOString(), durationSec,
    videoStreams: videos.length, audioStreams: audios.length,
    width: videos[0]?.width, height: videos[0]?.height, fps: den ? num / den : null,
    ...(Number.isInteger(sampleRateHz) && sampleRateHz > 0 ? { sampleRateHz } : {}),
    ...(Number.isInteger(bitDepth) && bitDepth > 0 ? { bitDepth } : {}),
    ...(Number.isInteger(channels) && channels > 0 ? { channels } : {}),
    ...(audioCodec ? { audioCodec } : {}),
    bytes: (await stat(file)).size,
  };
}

export async function stripWhiteboxShot(file, output, { stripTool = join(scripts, 'strip_flow_audio.py') } = {}) {
  const privateDir = await mkdtemp(join(tmpdir(), 'ssj-whitebox-strip-'));
  try {
    const original = await probeWhiteboxFile(file);
    const safe = join(privateDir, 'sanitized');
    await readOutput('python3', [stripTool, resolve(file), '--out-dir', safe]);
    const stripped = join(safe, basename(file));
    const result = await probeWhiteboxFile(stripped);
    const { stdout } = await readOutput('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index',
      '-of', 'csv=p=0', stripped]);
    if (stdout.trim() || result.audioStreams !== 0 || result.videoStreams !== 1) throw Error('剥离后媒体验真失败');
    try {
      await copyFile(stripped, output, 1);
      await chmod(output, 0o600);
    } catch (error) {
      if (error.code !== 'EEXIST' || (await hashFile(output)) !== result.sha256) throw error;
    }
    if ((await hashFile(file)) !== original.sha256) throw Error('源文件在探测期间发生变化');
    return { ...result, kind: 'silent-shot', transform: 'ffmpeg -an', rawSha256: original.sha256, sourceAudioStreams: original.audioStreams };
  } finally { await rm(privateDir, { recursive: true, force: true }); }
}

export function parseWhiteboxR128(stderr) {
  const summary = stderr.split(/\bSummary:\s*(?:\r?\n|$)/).at(-1);
  if (summary === stderr) return null;
  const integratedLufs = Number(summary.match(/Integrated loudness:\s+I:\s*(-?\d+(?:\.\d+)?)\s+LUFS\b/)?.[1]);
  const truePeakDbtp = Number(summary.match(/True peak:\s+Peak:\s*(-?\d+(?:\.\d+)?)\s+(?:dBFS|dBTP)\b/)?.[1]);
  return integratedLufs > -70 && Number.isFinite(truePeakDbtp) ? { integratedLufs, truePeakDbtp } : null;
}

async function measureWhiteboxLoudness(file, probe) {
  if (probe.audioStreams !== 1) return null;
  const { stdout } = await readOutput('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries',
    'stream=start_time,duration', '-of', 'json', resolve(file)]);
  const audio = JSON.parse(stdout).streams?.[0];
  const durationSec = Number(audio?.duration);
  if (!(durationSec > 0) || Math.abs(durationSec - probe.durationSec) > 0.02 || Math.abs(Number(audio?.start_time ?? 0)) > 0.02) return null;
  const { stderr } = await readOutput('ffmpeg', ['-hide_banner', '-nostdin', '-i', resolve(file), '-map', '0:a:0',
    '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const measured = parseWhiteboxR128(stderr);
  return measured && { meter: WHITEBOX_LOUDNESS_METER, interval: WHITEBOX_LOUDNESS_INTERVAL, durationSec, ...measured };
}

export async function probeWhiteboxMix(file) {
  const probe = await probeWhiteboxFile(file);
  const loudness = await measureWhiteboxLoudness(file, probe);
  if (await hashFile(file) !== probe.sha256) throw Error('源文件在响度探测期间发生变化');
  return { ...probe, loudness };
}

export async function auditWhiteboxFinal(file, qaTool = join(scripts, 'qa_video_audit.py')) {
  const probe = await probeWhiteboxMix(file);
  const { stdout } = await readOutput('python3', [qaTool, resolve(file), '--max-duration', '15.0']);
  const qa = JSON.parse(stdout).items?.[0];
  if (!qa) throw Error('质检脚本未返回单片报告');
  if (!Array.isArray(qa.p0_flags)) throw Error('质检脚本未返回逐项硬门禁');
  const diagnostics = qa.p0_flags.filter(flag => !/^(LOUDNESS_OUT_OF_RANGE|AUDIO_CLIPPING)\(/.test(flag));
  const lufs = probe.loudness?.integratedLufs ?? null;
  const dbtp = probe.loudness?.truePeakDbtp ?? null;
  if (lufs === null || lufs < WHITEBOX_LUFS_MIN || lufs > WHITEBOX_LUFS_MAX) diagnostics.push('EBU_R128_LOUDNESS_REQUIRED');
  if (dbtp !== null && dbtp > -0.3) diagnostics.push('AUDIO_CLIPPING(TP=' + dbtp + ' dBTP)');
  if (await hashFile(file) !== probe.sha256) throw Error('源文件在质检期间发生变化');
  return { ...probe, lufs, dbtp, diagnostics, hardPass: probe.durationSec <= 15 && diagnostics.length === 0 };
}

export async function whiteboxCliProject(raw, { registry = builtIn, evidence, acceptance, assets, auth } = {}) {
  const incoming = raw.whitebox ?? raw;
  const { dossier, conflicts } = normalizeWhiteboxContract(incoming, registry);
  const options = [raw.finalVideoUrl, dossier?.finalVideoUrl].filter(Boolean);
  const project = { id: raw.id || incoming.videoId, title: raw.title, whitebox: dossier,
    product_code: dossier?.product_code, businessLine: dossier?.businessLine,
    finalVideoUrl: options[0], previewStreamUrl: raw.previewStreamUrl, mergedClips: raw.mergedClips, qa: raw.qa };
  const digest = await whiteboxDigest(dossier);
  const gate = validateWhiteboxProject(project, { evidence, acceptance, digest });
  gate.missing.unshift(...conflicts, ...whiteboxBindingIssues(project, registry, assets));
  if (auth && (!Array.isArray(auth.write) || !auth.write.includes(project.businessLine))) {
    gate.missing.unshift({ path: 'businessLine', code: 'WHITEBOX_SCOPE_DENIED', label: '当前授权不含此业务线' });
  }
  gate.ok = gate.missing.length === 0;
  gate.status = gate.ok ? 'review_ready' : WHITEBOX_DRAFT;
  return { project, digest, gate };
}

const cell = value => String(value ?? '历史遗留未记录').replaceAll('\n', ' ').replaceAll('|', '\\|');
export function whiteboxFeishuMarkdown(project, gate) {
  const d = project.whitebox || {};
  const b = d.benchmark || {};
  const a = d.audio || {};
  return ['# ' + cell(project.title), '', '业务线 ' + cell(project.businessLine), '',
    ...WHITEBOX_STEPS.flatMap((step, i) => {
      const heading = '## 第 ' + (i + 1) + ' 步 · ' + step;
      const detail = (d.steps || []).find(row => row.step === i + 1);
      const supplemental = [
        [b.url, b.contactSheet, b.hook, b.camera, b.drivers, b.differentiation, (b.cuts || []).join(' → '),
          ...(b.beats || []).map(beat => beat.at + ' 秒 · ' + beat.note)],
        (d.shots || []).flatMap(shot => [shot.id, shot.text, ...(shot.keyframes || []).map(frame => frame.url)]),
        (d.shots || []).flatMap(shot => (shot.versions || []).flatMap(v => [shot.id, v.model,
          v.action, v.camera, v.selectionReason, v.reason, v.difference, ...Object.values(v.prompts || {})])),
        [gate.googleAudioStripped ? WHITEBOX_GOOGLE_LABEL : 'Google 原生音轨隔离待验真', ...Object.entries(WHITEBOX_STEM_LABELS).map(([key, label]) =>
          label + ' · ' + (a.stems?.[key] === null ? '纯动作大片 · 0 口播设计' : cell(a.stems?.[key]))),
          '真实 BGM · ' + cell(a.bgm?.title) + ' · ' + cell(a.bgm?.license) + ' · ' + cell(a.bgm?.excerpt),
          WHITEBOX_LOUDNESS_METER + ' · 全段实测 ' + cell(gate.measuredLufs) + ' LUFS · ' + cell(gate.loudness?.truePeakDbtp) + ' dBTP',
          ...(a.sfx || []).map(cue => cell(cue.at) + ' 秒 · ' + cell(cue.title) + ' · ' + cell(cue.source))],
        [d.contactSheet12Url, d.feishuWhiteboxDocUrl, ...(d.pitfalls || [])],
      ][i];
      const approvals = gate.signatures.filter(row => row.step === i + 1).map(row =>
        [row.at, row.actor, row.status, row.comment, row.recordUrl].map(cell).join(' · '));
      return [heading, '', detail?.text || '历史遗留未记录', '', ...supplemental.filter(Boolean), '',
        ...(approvals.length ? approvals : ['本关待可核验签字']), ''];
    }),
  ].join('\n');
}

async function main() {
  const parsed = parseArgs({ allowPositionals: true, options: {
    registry: { type: 'string' }, evidence: { type: 'string' }, acceptance: { type: 'string' }, assets: { type: 'string' },
    auth: { type: 'string' }, out: { type: 'string' }, 'strip-tool': { type: 'string' }, 'qa-tool': { type: 'string' },
  } });
  const [command, file] = parsed.positionals;
  const opts = parsed.values;
  if (!file || !['validate', 'draft-plan', 'feishu-template', 'probe', 'probe-mix', 'strip', 'audit-final'].includes(command)) {
    throw Error('用法：whitebox-studio.mjs validate|draft-plan|feishu-template|probe|probe-mix|strip|audit-final <文件> [--out <私有产物路径>]');
  }
  if (['probe', 'probe-mix', 'strip', 'audit-final'].includes(command)) {
    const result = command === 'strip' ? await stripWhiteboxShot(file, opts.out, { stripTool: opts['strip-tool'] })
      : command === 'audit-final' ? await auditWhiteboxFinal(file, opts['qa-tool'])
        : command === 'probe-mix' ? await probeWhiteboxMix(file) : await probeWhiteboxFile(file);
    console.log(JSON.stringify(result));
    if (command === 'audit-final' && !result.hardPass) process.exitCode = 2;
    return;
  }
  const inputs = Object.fromEntries(await Promise.all(['evidence', 'acceptance', 'assets', 'auth']
    .filter(key => opts[key]).map(async key => [key, await json(opts[key])])));
  const { project, gate, digest } = await whiteboxCliProject(await json(file), { ...inputs, registry: await whiteboxCliRegistry(opts.registry) });
  if (opts.out && command !== 'validate') {
    await mkdir(dirname(resolve(opts.out)), { recursive: true, mode: 0o700 });
    if (command === 'draft-plan') await privateJson(opts.out, { mode: 'upsert_project', project: { ...project, status: WHITEBOX_DRAFT, draftOnly: true } });
    if (command === 'feishu-template') await writeUnchanged(opts.out, whiteboxFeishuMarkdown(project, gate));
  }
  console.log(JSON.stringify({ ok: gate.ok, status: gate.status, projectId: project.id, businessLine: project.businessLine,
    dossierDigest: digest, durationSec: gate.durationSec, missing: gate.missing }));
  if (command === 'validate' && !gate.ok) process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(err => { console.error(err.message); process.exitCode = 1; });
}
