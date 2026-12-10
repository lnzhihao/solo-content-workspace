#!/usr/bin/env node
/**
 * 商业 MCP (/mcp/video) → 一键 60FPS 视频工厂全链路联调脚本
 * 1. 通过标准 MCP JSON-RPC 2.0 (initialize / tools/list / tools/call video_1to1_remake) 创建真实商业任务
 * 2. 生成 6 板块暗黑曜石 60FPS 剧本方案并调用 make_video.mjs 渲染 MP4 + 9:16 封面 + 质检 + 上传 Google Drive
 * 3. 调用 POST /api/commercial/jobs/:id/deliver 回写商业任务成片播放直链
 * 4. 再调 MCP tools/call video_job_status 并探测 Cloudflare 流媒体可用性
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildCleanCoverCopy, buildCleanHeadline, cleanDisplayCaption } from './video_factory_utils.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const MAKE_VIDEO_SCRIPT = path.join(__dirname, 'make_video.mjs');
const HOME = os.homedir();

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const k = a.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) out[k] = 'true';
    else { out[k] = next; i++; }
  }
  return out;
}

function readJsonSafe(filePath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function resolveDefaultApiKey() {
  const mcpCfg = readJsonSafe(path.join(HOME, '.gemini', 'config', 'mcp_config.json'), {});
  const auth = String(mcpCfg?.mcpServers?.['suishouji-video-engine']?.headers?.Authorization || '').trim();
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  return m ? m[1].trim() : '';
}

function resolveDefaultRunnerToken() {
  const proxyCfg = readJsonSafe(path.join(HOME, '.config', 'suishouji-runner', 'tts-proxy.json'), {});
  return String(proxyCfg?.ttsToken || '').trim();
}

async function mcpRpc(mcpUrl, apiKey, id, method, params = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const res = await fetch(mcpUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params })
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (!res.ok || data?.error) {
    throw new Error(`MCP ${method} failed (HTTP ${res.status}): ${data?.error?.message || text.slice(0, 200)}`);
  }
  return data;
}

export function buildCommercialPlan(jobId, rawTopic, aspectRatio = '9:16') {
  const topic = String(rawTopic || '视频生成引擎接入MCP，AI三步3分钟自动出60FPS爆款片').trim();
  const cleanTitle = cleanDisplayCaption(topic.replace(/https?:\/\/\S+/g, '').replace(/#[^\s#]+/g, '')).slice(0, 36) || '视频生成引擎MCP全自动出片';
  const coverCopy = buildCleanCoverCopy(cleanTitle, {
    embedHiCreator: true,
    eyebrow: 'MCP 实测成片',
    visualCard: {
      badge: '60FPS · MCP 闭环',
      metric: '3 步直出',
      metricLabel: '剧本拆解 → 演播室混音 → 动效交付',
      nodes: [
        { code: '01', title: '6 板块逐秒语义对齐', tag: '无断词' },
        { code: '02', title: '精英男声 -14.8 LUFS', tag: '鼓点卡点' },
        { code: '03', title: 'Hi Creator 海外达人增长', tag: 'ROI 追踪' }
      ]
    }
  });

  const musicProfile = {
    key: 'tech_workflow',
    preferredStyles: ['科技极简干货', '暗黑质感卡点', 'Lo-Fi 轻松律动'],
    localPool: ['candidates/729.mp3', 'candidates/682.mp3', 'candidates/839.mp3', 'bright_piano_light_bgm.mp3'],
    pulseIntensity: 0.024,
    enterAnims: ['spring_drop', 'slide_split', 'zoom_punch', 'wipe_reveal']
  };

  const segments = [
    {
      id: 'seg_1',
      sectionLabel: '01 · 钩子开场',
      archetype: 'hero_hook',
      kicker: 'MCP VIDEO ENGINE',
      headline: buildCleanHeadline(cleanTitle, 11),
      subhead: '一句提示词触发端到端 60FPS 成片',
      metricValue: 3,
      metricSuffix: '步',
      metricLabel: 'MCP 全自动交付成片',
      vo_text: `别再手动找素材剪辑了！现在把视频生成引擎直接接进你的 AI 客户端，${cleanTitle.slice(0, 18)}，一条指令直接出片。`,
      items: [
        { title: 'MCP 标准协议直连', desc: 'Codex、Cursor、Antigravity 一行配置即接入' },
        { title: '失败 0 扣费 SLA', desc: '仅成功交付成片才记账，管理员内部全权限免扣费' }
      ],
      keywords: ['dark futuristic studio setup', 'neon obsidian control deck']
    },
    {
      id: 'seg_2',
      sectionLabel: '02 · 冲突对比',
      archetype: 'dual_compare',
      kicker: 'WORKFLOW SHIFT',
      headline: '从零散拼接到确定性出片',
      vo_text: '以前做一条竖屏短视频要翻来覆去换工具，现在拉片、写本、配音、质检全部封成单个工具。',
      items: [
        { title: '传统多工具割裂拼接', desc: '风格不统一、声画不同步、封面常被 UI 遮挡' },
        { title: '视频生成引擎 MCP 闭环', desc: '固定 60FPS 暗黑曜石视觉蓝图与 94 分硬质检' }
      ],
      keywords: ['minimalist obsidian workstation', 'dark sleek timeline interface']
    },
    {
      id: 'seg_3',
      sectionLabel: '03 · 三步流水线',
      archetype: 'process_pipeline',
      kicker: 'PIPELINE STAGES',
      headline: '剧本→混音→60FPS 动效渲染',
      vo_text: '第一步按六大板块拆好逐秒剧本，第二步匹配无损音乐与男声单条配音，第三步直接渲染成片。',
      items: [
        { title: '01 · 6 板块拆解剧本', desc: '自动对齐口播节奏与关键词搜图背景' },
        { title: '02 · 演播室 -14.8 LUFS 混音', desc: '精英男声配音贴合 2000 首无损曲库强拍' },
        { title: '03 · 60FPS 双层合成渲染', desc: '前景卡片动效与背景层严格分离防穿帮' }
      ],
      keywords: ['dark circuit golden network', 'audio studio mixing wave dark']
    },
    {
      id: 'seg_4',
      sectionLabel: '04 · 量化质检',
      archetype: 'metric_trend',
      kicker: 'QA TELEMETRY',
      headline: '每一帧都要过硬质检红线',
      vo_text: '所有成片都会跑一遍自动化盲审，响度、帧率、黑屏与封面安全区全部达标才准交付。',
      items: [
        { title: '1080×1920 60FPS 满帧输出', value: 98 },
        { title: '-14.8 LUFS 演播室响度一致', value: 96 },
        { title: '9:16 中心 3:4 零遮挡封面', value: 95 },
        { title: 'P0 缺陷零容忍盲审拦截', value: 94 }
      ],
      keywords: ['analytics telemetry dark screen', 'golden gauge dashboard dark']
    },
    {
      id: 'seg_5',
      sectionLabel: '05 · Hi Creator 植入',
      archetype: 'hicreator_hub',
      kicker: 'GLOBAL GROWTH HUB',
      headline: 'Hi Creator 放大海外达人增长',
      vo_text: '把视频内容效率拉满之后，用 Hi Creator 精准筛选海外达人并自动多邮箱建联，从获客到成交全链路可追踪。',
      items: [
        { title: '海外达人精准筛选', desc: '按类目与互动率锁定高转化海外红人' },
        { title: '多邮箱自动批量建联', desc: '自动个性化跟进，大幅拉升回复率' },
        { title: '全链路 ROI 数据看板', desc: '内容曝光与达人带货归因清晰可见' }
      ],
      keywords: ['global network dark golden map', 'creator analytics dashboard dark']
    },
    {
      id: 'seg_6',
      sectionLabel: '06 · 直出交付',
      archetype: 'cta_closer',
      kicker: 'READY TO SHIP',
      headline: '一键直出播放直链与归档',
      vo_text: '跑完的视频自动回传工作台样片审核，并在 MCP 状态工具返回高清流媒体直链，快在你的对话里试试。',
      items: [
        { title: 'Cloudflare 高速流直链', desc: 'Range 分片秒开播放，免传大文件' },
        { title: '工作台 + 商业控制台双同步', desc: '内部样片审核与 app.suishouji.wang 实时可播' }
      ],
      keywords: ['minimalist obsidian podium', 'dark spotlight technology']
    }
  ].map((seg, idx) => ({
    ...seg,
    motionSpec: {
      enterAnim: musicProfile.enterAnims[idx % musicProfile.enterAnims.length],
      transitionFx: idx % 2 === 0 ? 'gold_sweep' : 'zoom_cut',
      pulseIntensity: musicProfile.pulseIntensity
    }
  }));

  return {
    taskId: jobId,
    title: cleanTitle,
    cleanTitle,
    aspectRatio,
    embedHiCreator: true,
    musicProfile,
    cover: coverCopy,
    hiCreatorFeatures: ['海外达人精准筛选', '多邮箱自动建联', 'ROI 追踪'],
    segments,
    douyinTitle: `${cleanTitle}｜MCP 一键跑出 60FPS 爆款片`,
    douyinBody: `实测通过商业 MCP（suishouji-video-engine）直接触发一键视频工厂出片：6 板块剧本 + 60FPS 暗黑曜石动效 + -14.8 LUFS 男声终混。出海做达人增长配合 Hi Creator，精准筛选海外达人、自动建联、ROI 全链路闭环。\n#视频生成引擎 #MCP #AI视频 #HiCreator`,
    douyinTags: '#视频生成引擎 #MCP #AI视频 #HiCreator',
    xhsTitle: `${cleanTitle}｜MCP 直连工作流实录`,
    xhsBody: `一句话通过 MCP 跑出 1080×1920 60FPS 成片：\n1. initialize + tools/call 创建持久化任务\n2. 6 板块脚本 + 演播室混音 + 盲审质检\n3. 出海团队用 Hi Creator 精准筛选海外达人与多邮箱自动建联。`,
    xhsTags: '#视频生成引擎 #MCP工作流 #AI短视频 #HiCreator',
    sourceTranscriptSnippet: topic
  };
}

function probeStreamStatus(url) {
  if (!url) return 0;
  try {
    const out = execFileSync('curl', ['-sIL', '-r', '0-65535', '--max-time', '15', url], { encoding: 'utf8' });
    const matches = [...out.matchAll(/HTTP\/\S+\s+(\d+)/gi)];
    return matches.length ? Number(matches[matches.length - 1][1]) : 0;
  } catch {
    return 0;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const topic = String(args.topic || '视频生成引擎接入MCP，AI三步3分钟自动出60FPS爆款片').trim();
  const mcpUrl = String(args['mcp-url'] || process.env.SSJ_MCP_URL || 'https://suishouji.wang/mcp/video').trim();
  const apiKey = String(args['api-key'] || process.env.SSJ_API_KEY || resolveDefaultApiKey()).trim();
  const runnerToken = String(args['runner-token'] || process.env.RUNNER_TTS_TOKEN || resolveDefaultRunnerToken()).trim();
  const fps = Math.max(30, Math.min(60, Number(args.fps || 60)));
  const workers = Math.max(2, Math.min(10, Number(args.workers || 8)));
  const aspectRatio = String(args['aspect-ratio'] || '9:16').trim();

  if (!apiKey) {
    throw new Error('未找到 MCP API Key（请配置 ~/.gemini/config/mcp_config.json 中的 suishouji-video-engine 或传入 --api-key）');
  }
  const siteOrigin = new URL(mcpUrl).origin;

  console.error(`[mcp-video] 1/4 连接商业 MCP: ${mcpUrl}`);
  const initRes = await mcpRpc(mcpUrl, apiKey, 1, 'initialize', { protocolVersion: '2025-11-25' });
  const listRes = await mcpRpc(mcpUrl, apiKey, 2, 'tools/list', {});
  const tools = listRes?.result?.tools || [];
  if (!tools.some(t => t.name === 'video_1to1_remake')) {
    throw new Error('MCP 工具列表缺少 video_1to1_remake');
  }

  console.error(`[mcp-video] 2/4 通过 MCP tools/call(video_1to1_remake) 创建任务: ${topic}`);
  const callRes = await mcpRpc(mcpUrl, apiKey, 3, 'tools/call', {
    name: 'video_1to1_remake',
    arguments: { topic, aspectRatio, voiceProfile: 'male-qn-jingying-jingpin' }
  });
  const callPayload = JSON.parse(callRes?.result?.content?.[0]?.text || '{}');
  const jobId = String(callPayload?.jobId || '').trim();
  if (!jobId) {
    throw new Error(`MCP 未返回有效 jobId: ${JSON.stringify(callPayload)}`);
  }
  console.error(`[mcp-video]     已创建 jobId=${jobId} · chargedUsd=${callPayload.chargedUsd} · discount=${callPayload.discount}`);

  const workdir = path.join(HOME, 'Desktop', '视频', 'factory_jobs', jobId);
  fs.mkdirSync(workdir, { recursive: true });
  const planPath = path.join(workdir, 'script_plan.json');
  const planObj = buildCommercialPlan(jobId, topic, aspectRatio);
  fs.writeFileSync(planPath, JSON.stringify(planObj, null, 2) + '\n', 'utf8');

  console.error(`[mcp-video] 3/4 启动一键视频工厂渲染 1080×1920 ${fps}FPS 成片...`);
  const run = spawnSync('node', [
    MAKE_VIDEO_SCRIPT,
    '--id', jobId,
    '--plan', planPath,
    '--workdir', workdir,
    '--fps', String(fps),
    '--workers', String(workers),
    '--dry-board', 'true',
    '--base', 'https://work.suishouji.wang'
  ], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024
  });
  if (run.stderr) process.stderr.write(run.stderr);
  if (run.stdout) process.stderr.write(run.stdout);
  if (run.status !== 0) {
    throw new Error(`make_video.mjs 退出码=${run.status}`);
  }

  const outText = String(run.stdout || '');
  const jsonIdx = outText.lastIndexOf('\n{');
  const jsonCandidate = jsonIdx >= 0 ? outText.slice(jsonIdx + 1) : outText.slice(outText.indexOf('{'));
  const factoryResult = JSON.parse(jsonCandidate.trim());
  const upload = factoryResult?.upload || {};
  const qa = factoryResult?.qaAudit || {};

  console.error(`[mcp-video] 4/4 回传成片播放直链到商业任务中心 (/api/commercial/jobs/${jobId}/deliver)...`);
  const deliverHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` };
  if (runnerToken) deliverHeaders['X-Runner-Token'] = runnerToken;
  const deliverRes = await fetch(`${siteOrigin}/api/commercial/jobs/${encodeURIComponent(jobId)}/deliver`, {
    method: 'POST',
    headers: deliverHeaders,
    body: JSON.stringify({
      status: 'succeeded',
      engineMode: 'one-click-60fps-factory',
      videoId: upload.videoId || '',
      videoUrl: upload.videoUrl || '',
      previewStreamUrl: upload.previewStreamUrl || '',
      coverUrl: upload.coverUrl || '',
      driveFileId: upload.driveFileId || '',
      durationSec: factoryResult.durationSec,
      qaScore: qa.score,
      qaSummaryText: qa.qaSummaryText || '',
      desktopMp4: factoryResult.desktopMp4 || '',
      desktopCover: factoryResult.desktopCover || ''
    })
  });
  const deliverJson = await deliverRes.json().catch(() => ({}));
  if (!deliverRes.ok || !deliverJson?.ok) {
    throw new Error(`任务交付回写失败 (HTTP ${deliverRes.status}): ${JSON.stringify(deliverJson)}`);
  }

  const statusRes = await mcpRpc(mcpUrl, apiKey, 4, 'tools/call', {
    name: 'video_job_status',
    arguments: { jobId }
  });
  const statusPayload = JSON.parse(statusRes?.result?.content?.[0]?.text || '{}');
  const streamUrl = statusPayload?.output?.previewStreamUrl || upload.previewStreamUrl || '';
  const streamHttpStatus = probeStreamStatus(streamUrl);

  console.log(JSON.stringify({
    ok: true,
    mcpServer: initRes?.result?.serverInfo || {},
    mcpToolsCount: tools.length,
    jobId,
    chargedUsd: callPayload.chargedUsd,
    discount: callPayload.discount,
    durationSec: factoryResult.durationSec,
    qaScore: qa.score,
    qaPassHardGates: qa.passHardGates,
    qaSummaryText: qa.qaSummaryText,
    qaSheet4x4: qa.qaSheet4x4 || '',
    qaSheet4x2: qa.qaSheet4x2 || '',
    desktopMp4: factoryResult.desktopMp4 || '',
    desktopCover: factoryResult.desktopCover || '',
    videoId: statusPayload?.output?.videoId || upload.videoId || '',
    previewStreamUrl: streamUrl,
    videoUrl: statusPayload?.output?.videoUrl || upload.videoUrl || '',
    coverUrl: statusPayload?.output?.coverUrl || upload.coverUrl || '',
    streamHttpStatus,
    mcpVerifiedStatus: statusPayload?.status || ''
  }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch(err => {
    console.error('❌ run_commercial_mcp_video failed:', err?.stack || err?.message || err);
    process.exit(1);
  });
}
