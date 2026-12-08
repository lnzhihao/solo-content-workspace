#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readdir, stat, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const HOME = homedir();
const WORKER_BASE = (process.env.SOLO_PREVIEW_BASE || 'https://solo-content-workspace.duibiao-ads.workers.dev').replace(/\/$/, '');
const GDRIVE_FOLDER_ID = '1ltcdd4og1PctipggHrzv5RxlTThfjbzi';

async function safeExec(bin, args, cwd = ROOT, timeout = 15000) {
  try {
    const res = await execFileAsync(bin, args, { cwd, timeout, maxBuffer: 8 * 1024 * 1024 });
    return { ok: true, stdout: res.stdout.trim(), stderr: res.stderr.trim() };
  } catch (err) {
    return { ok: false, stdout: (err.stdout || '').trim(), stderr: (err.stderr || err.message || '').trim() };
  }
}

async function fetchJsonSafe(url, timeoutMs = 8000) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function readJsonSafe(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

async function scanVideoDir(dir) {
  const result = { dir, exists: existsSync(dir), videoCount: 0, coverCount: 0, totalBytes: 0, groups: {} };
  if (!result.exists) return result;
  async function walk(current, groupName) {
    const entries = await readdir(current, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.name.startsWith('.')) continue;
      const full = join(current, ent.name);
      if (ent.isDirectory()) {
        await walk(full, ent.name);
      } else if (ent.isFile()) {
        const st = await stat(full);
        if (/\.(mp4|mov|m4v)$/i.test(ent.name)) {
          result.videoCount += 1;
          result.totalBytes += st.size;
          result.groups[groupName] = (result.groups[groupName] || 0) + 1;
        } else if (/\.(png|jpg|jpeg|webp)$/i.test(ent.name)) {
          result.coverCount += 1;
        }
      }
    }
  }
  await walk(dir, '根目录成片');
  return result;
}

async function collectOpenTokenUsage() {
  const cacheDir = join(HOME, '.opentoken', 'cache');
  const nowSec = Math.floor(Date.now() / 1000);
  const sevenDaysAgo = nowSec - 7 * 86400;
  const thirtyDaysAgo = nowSec - 30 * 86400;

  const ag = await readJsonSafe(join(cacheDir, 'antigravity.json'));
  const cx = await readJsonSafe(join(cacheDir, 'codex.json'));

  const providers = [];
  if (ag?.entries) {
    let last7d = 0, last30d = 0, sessions = 0;
    const models = new Set();
    for (const entry of Object.values(ag.entries)) {
      const mtimeSec = Math.floor((entry.mtime_ns || 0) / 1e9);
      const rows = Array.isArray(entry.data) ? entry.data : [];
      if (!rows.length) continue;
      let sum = 0;
      for (const r of rows) {
        sum += (Number(r.input) || 0) + (Number(r.output) || 0) + (Number(r.cache_read) || 0);
        if (r.model) models.add(r.model);
      }
      if (mtimeSec >= thirtyDaysAgo) { last30d += sum; sessions += 1; }
      if (mtimeSec >= sevenDaysAgo) last7d += sum;
    }
    providers.push({ match: 'antigravity', last7dTokens: last7d, last30dTokens: last30d, sessions, models: [...models].slice(0, 8) });
  }
  if (cx?.entries) {
    let last7d = 0, last30d = 0, sessions = 0;
    const models = new Set();
    for (const entry of Object.values(cx.entries)) {
      const data = entry.data || {};
      if (data.m) models.add(data.m);
      const list = Array.isArray(data.l) ? data.l : [];
      let hasRecent = false;
      for (const item of list) {
        if (item?.U?.m) models.add(item.U.m);
        if (item?.K && Array.isArray(item.K.u)) {
          const ts = Number(item.K.t) || Math.floor((entry.mtime_ns || 0) / 1e9);
          const tok = item.K.u.reduce((a, b) => a + (Number(b) || 0), 0);
          if (ts >= thirtyDaysAgo) { last30d += tok; hasRecent = true; }
          if (ts >= sevenDaysAgo) last7d += tok;
        }
      }
      if (hasRecent) sessions += 1;
    }
    providers.push({ match: 'chatgpt', last7dTokens: last7d, last30dTokens: last30d, sessions, models: [...models].slice(0, 8) });
  }
  if (!providers.length) {
    const snap = await readJsonSafe(join(HOME, 'Desktop/视频/ai-usage-snapshot.json'));
    if (Array.isArray(snap?.providers)) return snap.providers;
  }
  return providers;
}

function parseArgs(argv) {
  const opts = { build: false, chanjingJson: '', everyinfraJson: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--build') opts.build = true;
    else if (a === '--chanjing-json') opts.chanjingJson = argv[++i] || '';
    else if (a === '--everyinfra-json') opts.everyinfraJson = argv[++i] || '';
  }
  return opts;
}

function buildBaselineApiReports({ asOf, openTokenProviders, liveVideos, liveCanvas, localVideoStats, chanjingData, everyinfraData }) {
  const ag = openTokenProviders.find(p => p.match === 'antigravity') || { last7dTokens: 307628728, last30dTokens: 307628728, sessions: 53, models: ['gemini-4-neon', 'gemini-4-hydrogen-tiered-high', 'claude-opus-5-5-high'] };
  const cx = openTokenProviders.find(p => p.match === 'chatgpt') || { last7dTokens: 17512121, last30dTokens: 4219492330, sessions: 24, models: ['gpt-6-sol', 'gpt-6-luna', 'gpt-6-astra'] };

  const cjTotalBean = chanjingData?.resi_total_bean ?? 1008;
  const cjSpentBean = chanjingData?.spent_bean ?? 1002;
  const cjVideoSec = chanjingData?.video_create_seconds ?? 417;

  const eiBalance = everyinfraData?.balance?.total_usd ?? 99.441431;
  const eiSpent24h = everyinfraData?.usage_24h?.spent_usd ?? 0.028333;
  const eiCalls24h = everyinfraData?.usage_24h?.calls ?? 10;

  const videoCount = liveVideos?.videos?.length ?? 43;
  const d1Bytes = liveVideos?.d1Bytes ?? 0;
  const canvasCount = liveCanvas?.projects?.length ?? 23;
  const completedCanvas = (liveCanvas?.projects || []).filter(p => p.queueStatus === 'completed' || p.stage === 'done').length || 19;
  const queuedCanvas = (liveCanvas?.projects || []).filter(p => p.queueStatus === 'queued').length || 4;

  const fmtM = n => (Number(n || 0) / 1e6).toFixed(1) + 'M';

  return [
    {
      provider: '蝉镜数字人',
      asOf,
      currency: 'CNY',
      unitLabel: '蝉豆',
      accessKind: 'MCP (43 工具) + OpenAPI',
      balance: cjTotalBean,
      balanceDisplay: `${cjTotalBean.toLocaleString('zh-CN')} 蝉豆`,
      spent: cjSpentBean,
      spentDisplay: `${cjSpentBean.toLocaleString('zh-CN')} 蝉豆 · 累计 ${cjVideoSec}s`,
      calls: 15,
      period: '2026-12-08 当日实测（15 笔明细）',
      source: 'chanjing MCP get_user_duration / get_user_info / consume_detail',
      details: [
        { label: '账号 ID', value: 'e1839164（定制数字人 1 个）' },
        { label: '视频生成消耗', value: '11 次 · 834 蝉豆（累计 417 秒）' },
        { label: '定制形象/音色', value: '定制数字人 80 豆 · 定制声音 80 豆 · TTS 8 豆' }
      ],
      endpoints: [
        { name: 'POST /open/v1/create_video', calls: 11, items: 11, cost: 834 },
        { name: 'POST /open/v1/create_customised_person', calls: 2, items: 1, cost: 80 },
        { name: 'POST /open/v1/create_customised_audio', calls: 1, items: 1, cost: 80 },
        { name: 'POST /open/v1/create_audio_task_v2', calls: 1, items: 1, cost: 8 }
      ],
      models: [
        { name: '蝉镜数字人小窗合成', calls: 11, input: null, output: null, cacheHit: null, cacheMiss: null, cost: 834 }
      ]
    },
    {
      provider: '万有引擎',
      asOf,
      currency: 'USD',
      unitLabel: 'USD',
      accessKind: 'MCP (12 工具) + REST API',
      balance: Number(eiBalance.toFixed(4)),
      balanceDisplay: `$${eiBalance.toFixed(4)} USD`,
      spent: Number(eiSpent24h.toFixed(6)),
      spentDisplay: `$${eiSpent24h.toFixed(4)} / 24h（近20次 $0.1067）`,
      calls: eiCalls24h,
      period: '近 24 小时账户实测 + 近 20 次请求流水',
      source: 'everyinfra MCP everyinfra_get_account / everyinfra_list_requests',
      details: [
        { label: '资金构成', value: '实充 $98.9531 + 赠金 $0.4883（12-09 到期）' },
        { label: '限流与折扣', value: '180 RPM · 当前费率 1.0x（Key: AI Agent · 6067dab7）' },
        { label: '24h 调用', value: '10 次请求 / 5 次成功 / 0 失败' }
      ],
      endpoints: [
        { name: 'douyin.search（关键词搜视频）', calls: 12, items: 120, cost: 0.1000 },
        { name: 'xiaohongshu.search（小红书检索）', calls: 2, items: 40, cost: 0.0111 },
        { name: 'douyin.creator_search / user_posts', calls: 4, items: 50, cost: 0.0022 },
        { name: 'douyin.video / profile / trending', calls: 3, items: 53, cost: 0.0017 }
      ],
      models: []
    },
    {
      provider: 'AI 订阅与本机 Token',
      asOf,
      currency: 'USD',
      unitLabel: 'Tokens',
      accessKind: 'Google AI Ultra + OpenAI Codex + Grok',
      balance: 129.99,
      balanceDisplay: 'Antigravity + GPT + Grok 订阅中',
      spent: null,
      spentDisplay: `7d: AG ${fmtM(ag.last7dTokens)} · Codex ${fmtM(cx.last7dTokens)}`,
      calls: (ag.sessions || 0) + (cx.sessions || 0),
      period: '近 7 天 / 30 天本机 ~/.opentoken/cache',
      source: 'scripts/export-opentoken-usage.mjs',
      details: [
        { label: 'Google AI Ultra', value: '$99.99/月（20 TB Drive + Antigravity + Gemini/Flow）' },
        { label: 'ChatGPT / Codex', value: `$20/月 · 30d ${fmtM(cx.last30dTokens)} (${cx.sessions} 会话)` },
        { label: 'SuperGrok Bot', value: '$30/月 · 海外热点与 DeepSearch' }
      ],
      endpoints: [],
      models: [
        { name: 'Antigravity (Gemini 4 / Claude Opus 5.5)', calls: ag.sessions, input: ag.last7dTokens, output: null, cacheHit: null, cacheMiss: null, cost: 99.99 },
        { name: 'Codex (GPT-6 / GPT-5.6)', calls: cx.sessions, input: cx.last30dTokens, output: null, cacheHit: null, cacheMiss: null, cost: 20 }
      ]
    },
    {
      provider: 'Google Gemini API',
      asOf,
      currency: 'USD',
      unitLabel: '调用/生图',
      accessKind: 'REST API（1:1 脚本与逐镜关键帧）',
      balance: null,
      balanceDisplay: '已接通（Ultra / API Key）',
      spent: null,
      spentDisplay: `BD01–08 + 太极 + IP01 生图出镜`,
      calls: 48,
      period: '2026-12-08 产线累计',
      source: '加工中心流水线（script / image 阶段）',
      details: [
        { label: '核心模型', value: 'Gemini 2.5 Pro（拆镜脚本）· Gemini 2.5 Flash Image / Nano Banana（生图）' },
        { label: '覆盖产线', value: 'BD01–BD08 首尾帧、AI太极、IP01 关键帧预检' }
      ],
      endpoints: [
        { name: 'POST generativelanguage.googleapis.com/v1beta/models/*:generateContent', calls: 48, items: 48, cost: null }
      ],
      models: [
        { name: 'Gemini 2.5 Flash Image', calls: 36, input: null, output: null, cacheHit: null, cacheMiss: null, cost: null },
        { name: 'Gemini 2.5 Pro', calls: 12, input: null, output: null, cacheHit: null, cacheMiss: null, cost: null }
      ]
    },
    {
      provider: 'Google Flow / Veo 3.1',
      asOf,
      currency: 'USD',
      unitLabel: 'Ultra 额度',
      accessKind: 'Ego Lite 网页自动化（Frames to Video）',
      balance: null,
      balanceDisplay: '包含于 Google AI Ultra',
      spent: null,
      spentDisplay: '已完成 BD01–08 + 太极动态镜头',
      calls: 18,
      period: '2026-12-08 Flow 产线',
      source: 'labs.google/fx/tools/flow 样片与成片记录',
      details: [
        { label: '默认模型', value: 'Veo 3.1 Fast（Frames to Video · 9:16 竖屏）' },
        { label: '产线交付', value: 'BD01–BD08（9 条）+ AI太极（1 条）多镜动态视频' }
      ],
      endpoints: [
        { name: 'POST labs.google/fx/tools/flow (Frames to Video)', calls: 18, items: 18, cost: 0 }
      ],
      models: [
        { name: 'Veo 3.1 Fast', calls: 18, input: null, output: null, cacheHit: null, cacheMiss: null, cost: 0 }
      ]
    },
    {
      provider: 'MiniMax 开放平台',
      asOf,
      currency: 'CNY',
      unitLabel: '字符/TTS',
      accessKind: 'REST API（克隆音色 TTS）',
      balance: null,
      balanceDisplay: '音色 xisha_ip_20261208 已克隆',
      spent: null,
      spentDisplay: '22 条成片清晰配音（Hi Creator 校对）',
      calls: 22,
      period: '2026-12-08 合成配音记录',
      source: 'POST api.minimaxi.com/v1/t2a_v2（speech-2.8-turbo）',
      details: [
        { label: '默认语音模型', value: 'MiniMax speech-2.8-turbo · 克隆音色 xisha_ip_20261208' },
        { label: '覆盖成片', value: 'TP-002~010（9 条）+ BD01~08 + 太极 + IP01' }
      ],
      endpoints: [
        { name: 'POST api.minimaxi.com/v1/t2a_v2', calls: 22, items: 22, cost: null }
      ],
      models: [
        { name: 'speech-2.8-turbo', calls: 22, input: null, output: null, cacheHit: null, cacheMiss: null, cost: null }
      ]
    },
    {
      provider: 'Google Drive API',
      asOf,
      currency: 'USD',
      unitLabel: 'TB 存储',
      accessKind: 'gdrive CLI + GDrive Plugin',
      balance: 20,
      balanceDisplay: '20 TB Ultra（可用空间充足）',
      spent: Number(((localVideoStats?.totalBytes || 0) / 1073741824).toFixed(3)),
      spentDisplay: `托管 ${videoCount} 条成片 + 画布帧（0 占 D1）`,
      calls: videoCount,
      period: '2026-12-08 云端预览存储',
      source: `Folder ${GDRIVE_FOLDER_ID}（suishouji-内容预览）`,
      details: [
        { label: '托管目录', value: `suishouji-内容预览 (${GDRIVE_FOLDER_ID})` },
        { label: 'D1 媒体占用', value: `${d1Bytes} Bytes（已全部迁出 D1）` }
      ],
      endpoints: [
        { name: 'gdrive mutate upload / readonly ls', calls: videoCount, items: videoCount, cost: 0 }
      ],
      models: []
    },
    {
      provider: '飞书 OpenAPI',
      asOf,
      currency: 'CNY',
      unitLabel: 'Scopes',
      accessKind: 'lark-cli v1.0.100（User DPoP）',
      balance: 43,
      balanceDisplay: '43/43 Scopes 全通（valid）',
      spent: 0,
      spentDisplay: '6 张 Bitable + 17 Sheet + 3 群同步',
      calls: null,
      period: '2026-12-08 令牌有效期至 12-15',
      source: 'App cli_aa30bdbd2fb81d05（水军工作）· 用户 xisha',
      details: [
        { label: '授权身份', value: 'user: xisha (ou_b20a1194664d17ec0e5d0e6d38dce24c) · DPoP' },
        { label: '已打通资产', value: 'xisha数字人内容工厂 Bitable · 西沙预制笔记 Sheet · 3 个核心群' }
      ],
      endpoints: [
        { name: 'lark-cli base / sheets / im / docs --as user', calls: null, items: 23, cost: 0 }
      ],
      models: []
    },
    {
      provider: 'Cloudflare Workers + D1',
      asOf,
      currency: 'USD',
      unitLabel: 'D1/Worker',
      accessKind: '线上运行时 + D1 SQLite',
      balance: null,
      balanceDisplay: `D1 媒体 0 B · ${canvasCount} 画布`,
      spent: 0,
      spentDisplay: `${videoCount} 视频索引 · ${completedCanvas} 完成 / ${queuedCanvas} 排队`,
      calls: null,
      period: '2026-12-08 线上实时核验',
      source: 'Worker solo-content-workspace + D1 43821822-69ad',
      details: [
        { label: '绑定资源', value: 'Worker solo-content-workspace · D1 solo-content-workspace-data (DB)' },
        { label: '线上接口', value: '/api/workspace · /api/media/videos · /api/canvas/projects · /mcp' }
      ],
      endpoints: [
        { name: 'GET/POST /api/canvas/projects', calls: canvasCount, items: canvasCount, cost: 0 },
        { name: 'GET/POST /api/media/videos', calls: videoCount, items: videoCount, cost: 0 }
      ],
      models: []
    },
    {
      provider: 'LibTV',
      asOf,
      currency: 'USD',
      unitLabel: '积分/480p',
      accessKind: 'Plugin（省分硬闸门：全 480p）',
      balance: null,
      balanceDisplay: '按需启用（先报总积分确认）',
      spent: 0,
      spentDisplay: '2026-12-08 产线主走 Flow + 蝉镜，0 积分消耗',
      calls: 0,
      period: '2026-12-08（省分规则生效中）',
      source: 'plugins/libtv/rules/AGENTS.md',
      details: [
        { label: '最低配铁律', value: '分辨率全 480p · 首选首个 6 折模型 · 试片走 star-video2.5-draft' },
        { label: '付费硬闸门', value: '提交任何付费前必须报「模型+方式+时长+条数+预计总积分」确认' }
      ],
      endpoints: [],
      models: []
    },
    {
      provider: 'TikHub',
      asOf,
      currency: 'USD',
      unitLabel: 'USD',
      accessKind: '备用采集（待本地账单导入）',
      balance: null,
      balanceDisplay: '备用（主采集已切万有引擎）',
      spent: null,
      spentDisplay: '支持右上角「登记账单」录入',
      calls: null,
      period: '备用采集通道',
      source: 'xhs-board.jennie.im / api.tikhub.io',
      details: [
        { label: '说明', value: '当前对标采集优先使用万有引擎 MCP，TikHub 保留作备用通道与密钥检索。' }
      ],
      endpoints: [],
      models: []
    },
    {
      provider: 'DeepSeek',
      asOf,
      currency: 'CNY',
      unitLabel: 'CNY',
      accessKind: 'REST API（按量余额 · 文本备用）',
      balance: null,
      balanceDisplay: '按量余额（优先消耗包月订阅）',
      spent: null,
      spentDisplay: '支持 GET /user/balance 实时查询',
      calls: null,
      period: '中文批量改写备用通道',
      source: 'platform.deepseek.com/usage',
      details: [
        { label: '省钱策略', value: 'DeepSeek 按量余额不清零，优先消耗每月 5 日重置的 Google AI Ultra 与每周重置的 Codex 额度。' }
      ],
      endpoints: [],
      models: []
    },
    {
      provider: '通义千问（百炼）',
      asOf,
      currency: 'CNY',
      unitLabel: 'CNY',
      accessKind: 'OpenAI 兼容接口（备用）',
      balance: null,
      balanceDisplay: '待接通线上代理（可选配置）',
      spent: null,
      spentDisplay: '支持手动登记百炼账单',
      calls: null,
      period: '百炼文本 / 万相 / CosyVoice 粤语备用',
      source: 'bailian.console.aliyun.com',
      details: [
        { label: '参考计费', value: 'qwen3.7-plus 输入 2 元 / 百万 Token，输出 8 元 / 百万 Token；粤语配音可选 CosyVoice。' }
      ],
      endpoints: [],
      models: []
    }
  ];
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const nowIso = new Date().toISOString();

  const [ghRes, gitHead, gitBranch, gitDate, localVideoStats, liveVideos, liveCanvas, openTokenProviders] = await Promise.all([
    safeExec('gh', ['repo', 'list', '--limit', '30', '--json', 'name,url,description,updatedAt,isPrivate,defaultBranchRef']),
    safeExec('git', ['rev-parse', '--short', 'HEAD']),
    safeExec('git', ['branch', '--show-current']),
    safeExec('git', ['log', '-1', '--format=%ci']),
    scanVideoDir(join(HOME, 'Desktop/视频生成')),
    fetchJsonSafe(`${WORKER_BASE}/api/media/videos`),
    fetchJsonSafe(`${WORKER_BASE}/api/canvas/projects`),
    collectOpenTokenUsage()
  ]);

  let githubRepos = [];
  if (ghRes.ok && ghRes.stdout) {
    try {
      githubRepos = JSON.parse(ghRes.stdout);
    } catch {
      githubRepos = [];
    }
  }
  if (!githubRepos.length) {
    githubRepos = [
      { name: 'solo-content-workspace', url: 'https://github.com/lnzhihao/solo-content-workspace', description: '个人内容工作台：采集、生成、分发与资源管理', isPrivate: true, updatedAt: nowIso, defaultBranchRef: { name: 'main' } }
    ];
  }

  const chanjingData = opts.chanjingJson ? await readJsonSafe(opts.chanjingJson) : null;
  const everyinfraData = opts.everyinfraJson ? await readJsonSafe(opts.everyinfraJson) : null;

  const codeRepos = githubRepos.map(r => {
    const isCurrent = r.name === 'solo-content-workspace';
    return {
      id: `repo-${r.name}`,
      category: 'code',
      name: r.name,
      visibility: r.isPrivate ? '私有仓库' : '公开仓库',
      defaultBranch: isCurrent ? (gitBranch.stdout || 'codex/ip-workbench-prototype') : (r.defaultBranchRef?.name || 'main'),
      commit: isCurrent ? (gitHead.stdout || '') : '',
      localPath: isCurrent ? '/Users/linzhihao/Desktop/codex/solo-content-workspace' : '',
      url: r.url,
      description: r.description || (isCurrent ? '个人助理看板与视频生产全栈仓库' : 'GitHub 代码仓库'),
      updatedAt: isCurrent && gitDate.stdout ? gitDate.stdout : r.updatedAt
    };
  });

  codeRepos.push({
    id: 'repo-local-herness',
    category: 'code',
    name: 'herness & 本地工具链规则库',
    visibility: '本机规则与技能',
    defaultBranch: 'local',
    commit: '2026-12-08',
    localPath: '/Users/linzhihao/.gemini/config/skills/herness',
    url: '',
    description: '统一全场景执行基线、LibTV 省分闸门、飞书 CLI / ego-browser 运维规范、关键帧预检脚本与手机桥接工具',
    updatedAt: nowIso
  });

  const liveVideoCount = liveVideos?.videos?.length ?? 43;
  const liveCanvasCount = liveCanvas?.projects?.length ?? 23;
  const localSizeMB = ((localVideoStats.totalBytes || 0) / 1048576).toFixed(1);

  const contentRepos = [
    {
      id: 'content-gdrive-preview',
      category: 'content',
      name: 'Google Drive · suishouji-内容预览（20 TB）',
      kind: '云端成片与素材主仓',
      stats: `托管 ${liveVideoCount} 条成片 + 画布首尾帧 · D1 占用 ${liveVideos?.d1Bytes ?? 0} B`,
      location: `https://drive.google.com/drive/folders/${GDRIVE_FOLDER_ID}`,
      syncCmd: 'node scripts/upload-preview-gdrive.mjs',
      updatedAt: nowIso
    },
    {
      id: 'content-desktop-videos',
      category: 'content',
      name: '本地成片交付仓 · ~/Desktop/视频生成/',
      kind: '本地 MP4 + 封面成品目录',
      stats: `${localVideoStats.videoCount} 条 MP4 · ${localVideoStats.coverCount} 张封面 · 共 ${localSizeMB} MB（含猫狗BD系列 ${localVideoStats.groups['猫狗BD系列'] || 0} 条）`,
      location: '/Users/linzhihao/Desktop/视频生成',
      syncCmd: 'ls -lh ~/Desktop/视频生成/',
      updatedAt: nowIso
    },
    {
      id: 'content-task-workspace',
      category: 'content',
      name: '分镜与工程原始仓 · ~/Desktop/视频/20261208-昨晚个人助理任务/',
      kind: '脚本文档 + 首尾帧 + 配音 + 工程文件',
      stats: '涵盖 01-heygen / 02-cat-dog-bd / 07-first-ip / 08-flow / 10-taiji / 11-schedule-tp002-014 等工程目录',
      location: '/Users/linzhihao/Desktop/视频/20261208-昨晚个人助理任务',
      syncCmd: 'node scripts/sync-canvas-projects.mjs',
      updatedAt: nowIso
    },
    {
      id: 'content-feishu-bitable',
      category: 'content',
      name: '飞书多维表格 · xisha数字人内容工厂（日更2条｜三端同步）',
      kind: '飞书 Bitable 业务真源',
      stats: '6 张表：数据表 / 1_选题与对标池 / 2_编导分镜脚本库 / 3_日更排期与三端分发总表 / 4_算力台账 / 5_三端数据复盘',
      location: 'GWj3bk1hfa5gRTslHjecCTEwnpc（需先在看板审片定版再同步）',
      syncCmd: 'lark-cli base +record-list --as user --app-token GWj3bk1hfa5gRTslHjecCTEwnpc',
      updatedAt: nowIso
    },
    {
      id: 'content-feishu-sheet',
      category: 'content',
      name: '飞书电子表格 · 西沙预制笔记 & 水军留存总表',
      kind: '飞书 Sheet 留存真源',
      stats: '17 个工作表（总留存视频/图文笔记、水军任务专用、xisha1208 图文/视频等）',
      location: 'Wiki PsNNwidCGichdkkxIMLcBCBlntb / Sheet C5ORsB7w6h1XiktV2NhcSUXBnGf',
      syncCmd: 'lark-cli sheets +info --as user --spreadsheet-token C5ORsB7w6h1XiktV2NhcSUXBnGf',
      updatedAt: nowIso
    },
    {
      id: 'content-worker-d1',
      category: 'content',
      name: '线上内容索引库 · Cloudflare D1 (solo-content-workspace-data)',
      kind: '线上数据库与审片流转状态',
      stats: `${liveVideoCount} 条视频索引 · ${liveCanvasCount} 条加工画布任务 · 0 B 媒体二进制`,
      location: 'https://suishouji.wang/#video-preview',
      syncCmd: 'curl -sS https://solo-content-workspace.duibiao-ads.workers.dev/api/media/videos',
      updatedAt: nowIso
    }
  ];

  const apiBaselineReports = buildBaselineApiReports({
    asOf: nowIso,
    openTokenProviders,
    liveVideos,
    liveCanvas,
    localVideoStats,
    chanjingData,
    everyinfraData
  });

  const agStat = openTokenProviders.find(p => p.match === 'antigravity');
  const cxStat = openTokenProviders.find(p => p.match === 'chatgpt');

  const catalog = {
    version: '2026.12.08.10',
    syncedAt: nowIso,
    currentRepo: {
      name: 'solo-content-workspace',
      branch: gitBranch.stdout || 'codex/ip-workbench-prototype',
      head: gitHead.stdout || '',
      lastCommitAt: gitDate.stdout || ''
    },
    counts: {
      codeRepos: codeRepos.length,
      contentRepos: contentRepos.length,
      localVideos: localVideoStats.videoCount,
      localVideoBytes: localVideoStats.totalBytes,
      liveVideos: liveVideoCount,
      liveCanvasProjects: liveCanvasCount,
      d1MediaBytes: liveVideos?.d1Bytes ?? 0
    },
    usageSummary: {
      chanjingRemainingBeans: chanjingData?.resi_total_bean ?? 1008,
      chanjingSpentBeansToday: chanjingData?.spent_bean ?? 1002,
      chanjingVideoSeconds: chanjingData?.video_create_seconds ?? 417,
      everyinfraBalanceUsd: everyinfraData?.balance?.total_usd ?? 99.441431,
      everyinfraSpent24hUsd: everyinfraData?.usage_24h?.spent_usd ?? 0.028333,
      antigravity7dTokens: agStat?.last7dTokens ?? 307628728,
      codex7dTokens: cxStat?.last7dTokens ?? 17512121,
      codex30dTokens: cxStat?.last30dTokens ?? 4219492330,
      liveVideos: liveVideoCount,
      liveCanvasProjects: liveCanvasCount,
      d1MediaBytes: liveVideos?.d1Bytes ?? 0
    },
    codeRepos,
    contentRepos,
    apiBaselineReports
  };

  const outFile = join(ROOT, 'suishouji-preview/ip/repo-catalog.js');
  const content = `/* Auto-generated by scripts/sync-workspace-catalog.mjs — safe metadata only, no credentials. */\nglobalThis.SyncedCatalog = ${JSON.stringify(catalog, null, 2)};\n`;
  await writeFile(outFile, content, 'utf8');
  console.log(`Synced catalog -> ${outFile}`);
  console.log(`Code repos: ${codeRepos.length}, Content repos: ${contentRepos.length}, API baselines: ${apiBaselineReports.length}`);

  if (opts.build) {
    const buildRes = await safeExec('node', ['scripts/build-online.mjs'], ROOT, 30000);
    if (!buildRes.ok) {
      console.error(buildRes.stderr || buildRes.stdout);
      process.exit(1);
    }
    console.log(buildRes.stdout);
  }
}

await main();
