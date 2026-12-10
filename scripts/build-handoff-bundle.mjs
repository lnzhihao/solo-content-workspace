#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const HOME = homedir();

const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{12,}/g,
  /ei__[A-Za-z0-9_-]{10,}/g,
  /AIza[0-9A-Za-z_-]{16,}/g,
  /ghp_[0-9A-Za-z]{16,}/g,
  /github_pat_[0-9A-Za-z_]{16,}/g,
  /glpat-[0-9A-Za-z_-]{10,}/g,
  /Bearer\s+[A-Za-z0-9._-]{16,}/gi,
  /(X-Chanjing-App-Secret["']?\s*[:=]\s*["']?)[A-Za-z0-9_-]{8,}/gi,
  /(API_SECRET|APP_SECRET|CSRF_TOKEN|CLOUDFLARE_API_TOKEN)\s*[:=]\s*["']?[A-Za-z0-9._-]{12,}["']?/gi,
];

export function sanitizeText(raw) {
  let out = String(raw || '');
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, (m, g1) => (g1 ? `${g1}[REDACTED]` : '[REDACTED]'));
  }
  out = out.replaceAll('/Users/linzhihao/', '~/');
  return out.trim();
}

export function assertNoSecrets(text, label = 'handoff-bundle') {
  for (const re of SECRET_PATTERNS) {
    re.lastIndex = 0;
    const match = re.exec(text);
    if (match) {
      throw new Error(`安全中止：${label} 中检测到疑似密钥片段 (${match[0].slice(0, 8)}...)`);
    }
  }
}

const MODULE_SPECS = [
  {
    id: 'global-baseline',
    title: '全局基线与不喜欢黑名单',
    category: 'core',
    summary: 'xisha AI 分身不可违背的全局红线、沟通禁区、封面/音色/BGM/视觉禁区、双工厂十步与精细化选片原则。',
    files: [
      join(HOME, '.gemini/GEMINI.md'),
      join(HOME, '.gemini/config/skills/herness/references/dislikes-blacklist.md'),
    ],
  },
  {
    id: 'patrol-and-feishu',
    title: '飞书巡检、3 并发排队与外发规范',
    category: 'feishu',
    summary: 'lark-cli --as user 主通道、视频制作分身/xisha ai分身前缀、同时并发上限 3 个视频（超 3 自动排队中）、OnIt/DONE 表情与学习标注拦截。',
    files: [
      join(HOME, '.gemini/config/skills/herness/references/feishu-ops-baseline.md'),
    ],
  },
  {
    id: 'video-remake-harness',
    title: '短视频二创、1:1 产线与交付参数',
    category: 'video',
    summary: 'Google AI Ultra 4 步 1:1 产线、6 板块 Excel 剧本、hiCreator 必嵌规则、男声 1.14x、2000 首 BGM 库 -14.8 LUFS、Drive 与边缘流交付。',
    files: [
      join(HOME, '.gemini/config/skills/herness/references/video-remake-harness.md'),
    ],
  },
  {
    id: 'video-iteration-engine',
    title: '体系化 1:1 爆款持续迭代引擎',
    category: 'video',
    summary: '零积分拉片、十大 AI 赛道差异化蓝图、60FPS 电影级动效与真口型标准、演播室级终混 CLI、qa_video_audit 硬质检与 5 维参考自评。',
    files: [
      join(HOME, '.gemini/config/skills/video-1to1-iteration-engine/SKILL.md'),
    ],
  },
  {
    id: 'video-multitrack-beat',
    title: '剪映级多轨拆解与鼓点卡点规范',
    category: 'video',
    summary: 'A-F + R-Roll 7 视觉轨 + 3 音轨逐秒拆解、1fps 拼图接触表省 85% Token、6 要素全显、librosa 鼓点对齐与开源视频 Skill 矩阵。',
    files: [
      join(HOME, '.gemini/config/skills/video-beat-and-multitrack-craft/SKILL.md'),
    ],
  },
  {
    id: 'viral-cover-lab',
    title: '9:16 极简爆款封面实验室（Guizang × XHS）',
    category: 'design',
    summary: '基于 85 张真实小红书爆款封面的双画幅安全区规范、深色曜石融合样式库、字块 <= 2 条铁律与即用型提示词模板。',
    files: [
      join(HOME, '.gemini/config/skills/xhs-viral-cover-lab/SKILL.md'),
    ],
  },
  {
    id: 'nana-prompt-kit',
    title: '@nana娜娜呀 电影级代码动效黄金提示词库',
    category: 'video',
    summary: '拉片体检、快节奏剪气口混音、暖光棚景统一、6 景别全画幅导演调度、真实 UI 密度与无上下文盲审打分全套提示词。',
    files: [
      join(HOME, '.gemini/config/skills/herness/references/nana-1to1-prompt-kit.md'),
    ],
  },
  {
    id: 'low-reroll-drama',
    title: 'AI 剧情片与拟人动画低抽卡产线',
    category: 'video',
    summary: '三道钱包闸门、构图色块黑白预检、先尾后首与叠图 8 项预检、七段式提示词、模型失效避坑表。',
    files: [
      join(HOME, '.gemini/config/skills/herness/references/low-reroll-workflow.md'),
      join(HOME, '.gemini/config/skills/herness/references/low-reroll-prompts.md'),
      join(HOME, '.gemini/config/skills/herness/references/model-failure-table.md'),
    ],
  },
  {
    id: 'three-mac-cluster',
    title: '多机协同、夜间交接与无损派发规范',
    category: 'cluster',
    summary: '多 Mac 分身职责、全站现行制度、多开对话岗前 5 步自检 SOP、leaseEpoch 防双跑、SHA-256 无损派发与夜间关机交接机制。',
    files: [
      join(HOME, '.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md'),
    ],
  },
  {
    id: 'dialogue-and-coordination',
    title: '对话协同、省 Token 与仓库合并部署规范',
    category: 'engineering',
    summary: '通用对话规则、Prompt Cache 保护、conv_coordinator.py worktree 隔离先修与统一合并、多机代码 git fetch origin 防覆盖与上线校验。',
    files: [
      join(HOME, '.gemini/config/skills/herness/references/dialogue-and-token-harness.md'),
      join(HOME, '.gemini/config/skills/herness/references/multi-conversation-coordination.md'),
      join(HOME, '.gemini/config/skills/herness/references/solo-content-workspace-deploy.md'),
    ],
  },
  {
    id: 'libtv-cost-gate',
    title: 'LibTV 视频生成与省分硬闸门',
    category: 'cost',
    summary: '480p 最低配首个 6 折模型铁律、提交付费前必先报价确认（模型+方式+时长+条数+预计总积分）、批量生产幂等台账防重复扣分。',
    files: [
      join(HOME, '.gemini/config/plugins/libtv/rules/AGENTS.md'),
    ],
  },
];

function loadMeta() {
  const metaPath = resolve(REPO_ROOT, 'config/handoff-meta.json');
  let meta = {
    feishuDocUrl: '',
    feishuDocToken: '',
    gitlabDashboardRepo: 'git@gitlab.deeplink.media:web/redbook-data-dashboard-temp.git',
    gitlabRedbookRepo: 'git@gitlab.deeplink.media:web/redbook-temp.git',
    githubWorkspaceRepo: 'https://github.com/lnzhihao/solo-content-workspace',
    feishuGroupId: 'oc_1b6969995615888e1d5d965c45af4774',
    gdrivePreviewFolderId: '1ltcdd4og1PctipggHrzv5RxlTThfjbzi',
    concurrencyLimit: 3,
  };
  if (existsSync(metaPath)) {
    try {
      const parsed = JSON.parse(readFileSync(metaPath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        meta = { ...meta, ...parsed };
      }
    } catch {
      /* ignore invalid meta */
    }
  }
  return meta;
}

function buildOverview(meta, modules) {
  const docLine = meta.feishuDocUrl
    ? `- **公司飞书交接文档**：${meta.feishuDocUrl}`
    : '- **公司飞书交接文档**：待生成后自动回写';
  return [
    '# 电脑交接 MCP（computer-handoff）· 跨机无缝接手总览',
    '',
    `> 更新时间：${new Date().toISOString()} ｜ 并发上限：同时最多 ${meta.concurrencyLimit} 个视频（其余排队中）`,
    '',
    '## 一、公司电脑接手 5 步快速启动 SOP（1 号机晚上关机后执行）',
    '1. **同步代码仓（必先 fetch 防覆盖）**：',
    `   - 公司内容中台与数据看板仓：\`git fetch origin && git pull --ff-only origin main\`（\`${meta.gitlabDashboardRepo}\`）`,
    `   - 工作台独立源码仓：\`git fetch origin && git pull --ff-only origin main\`（\`${meta.githubWorkspaceRepo}\`）`,
    '2. **读取交接规则与待办现场**：',
    docLine,
    '   - 先调用 `handoff_read_module` 读取 `global-baseline`、`patrol-and-feishu`、`video-remake-harness`、`three-mac-cluster`；',
    `   - 用 \`lark-cli im +chat-messages-list --as user --chat-id ${meta.feishuGroupId} --order desc --page-size 15 --format json\` 拉取飞书群最新在产/排队消息，避免重复制作或漏单。`,
    '3. **严格执行 3 视频并发上限与排队回执**：',
    `   - 任何时刻同时在产的视频并发严格控制在 **${meta.concurrencyLimit} 个以内**（\`PATROL_MAX_CONCURRENT=${meta.concurrencyLimit}\`）；`,
    '   - 超过 3 个的新视频需求一律保持**排队中**，在原飞书话题回复排队位次并挂 `OnIt` 表情，前序每完成 1 条再顺位补位 1 条。',
    '4. **执行 100% 红线对齐（做错一条即打回）**：',
    '   - **AI 博主视觉**：深色曜石（`#06080F` + 香槟金/瓷白）+ 100% 纯高密动态视觉，**严禁浅色底板、严禁数字人/虚拟人像（含 PiP）**；',
    '   - **固定男声**：`male-qn-jingying-jingpin`（1.14x）+ 沉稳男声，AI 博主禁用女声，停用 `xisha_ip_20261208`；',
    '   - **必嵌 hiCreator**：脚本核心解法/转折必须自然嵌入 `hiCreator` 广告点与具体功能点（读作 `Hi Creator`，前后空格）；小红书图文仅在评论区自然植入、正图正文标签去硬广；',
    '   - **BGM 混音**：从 2,000 首轻音乐库选曲，侧链闪避至全片 **`-14.8 LUFS`**（停用 `tech_clean_bgm.mp3` 与 `bgm_bencky1.wav`）；',
    '   - **9:16 极简封面**：`guizang-social-card` 风格，全图字块 ≤ 2 处，主标题与卡片落入中央 3:4 安全区；',
    '   - **算力优先级**：Google AI Ultra（Gemini 生图 + Flow Veo 3.1 + Drive 20TB）> 本地 0 积分渲染 > MiniMax TTS > LibTV（480p 且必须先向用户报价确认）。',
    '5. **飞书回复与双端交付红线**：',
    `   - 飞书读取与回复一律优先 \`lark-cli --as user\`；群 \`${meta.feishuGroupId}\` 内所有回复前缀必须用 **\`视频制作分身\`**（其他群/通用通知用 \`xisha ai分身\`），结尾不重复署名，群内严禁提及个人工作台域名，发出后必须回读确认；`,
    '   - 接单与排队中挂 `OnIt` 表情，全部完工挂 `DONE` 表情；',
    `   - 审片成片上传 Google Drive（目录 \`${meta.gdrivePreviewFolderId}\`）并同步内容预览看板「样片审核」，群成员定向派单过质检后用 \`lark-cli im +messages-reply --as user --video ... --video-cover ... --reply-in-thread\` 回传原话题。`,
    '',
    '## 二、可用规则模块目录（按需调用 `handoff_read_module` 或 `handoff_search_rules`）',
    ...modules.map((m, idx) => `${idx + 1}. \`${m.id}\` — **${m.title}**（${m.category}，${m.chars} 字）：${m.summary}`),
  ].join('\n');
}

function buildDocsMarkdown(meta, modules, overview) {
  return [
    '# 电脑交接 MCP（`computer-handoff`）接入与使用指南',
    '',
    '> 目的：把 `xisha ai分身` 的完整 Harness（通用协作规范、飞书 3 并发排队规则、全套短视频工业化生产标准、封面/音色/BGM/算力红线）封装为跨机随时可连的零依赖 MCP，确保家里电脑晚上关机后，公司电脑 AI 可秒级无损接手所有任务。',
    '',
    '## 一、两种接入方式',
    '',
    '### 方式 A · 远程 Streamable HTTP（零安装直连）',
    '- 服务地址：`https://work.suishouji.wang/mcp/handoff`',
    '- 公司任意支持远程 MCP 的客户端配置：',
    '```json',
    '{',
    '  "mcpServers": {',
    '    "computer-handoff": {',
    '      "url": "https://work.suishouji.wang/mcp/handoff"',
    '    }',
    '  }',
    '}',
    '```',
    '',
    '### 方式 B · 公司电脑本机 stdio（随公司 GitLab 仓库同步，离线可读）',
    '- 在公司电脑拉取公司 GitLab 仓库 `web/redbook-data-dashboard-temp` 后，直接用 `node` 启动 `app/content-studio/build/computer-handoff-mcp.mjs`：',
    '```json',
    '{',
    '  "mcpServers": {',
    '    "computer-handoff": {',
    '      "command": "node",',
    '      "args": ["/path/to/redbook-data-dashboard-temp/app/content-studio/build/computer-handoff-mcp.mjs"]',
    '    }',
    '  }',
    '}',
    '```',
    '- 也可直接从线上下载单文件运行：`curl -fsSL https://work.suishouji.wang/computer-handoff-mcp.mjs -o ~/.gemini/config/mcp/computer-handoff-mcp.mjs`',
    '',
    '## 二、MCP 提供的 4 个工具与 2 类资源',
    '- `handoff_get_overview`：读取夜间跨机接手 5 步 SOP、同时 3 视频并发上限与排队铁律、核心制作红线与模块清单。',
    '- `handoff_list_modules`：列出所有可用规则模块（`id` / `title` / `category` / `summary` / `chars`）。',
    '- `handoff_read_module`：按 `module_ids`（数组）或 `module_id` 读取任意一个或多个模块的完整规范正文。',
    '- `handoff_search_rules`：按关键词（如 `hiCreator`、`排队`、`BGM`、`男声`、`LibTV`、`封面`）跨全套规则检索命中段落。',
    '- MCP Resources：`handoff://overview` 与 `handoff://module/<id>`。',
    '',
    '## 三、给公司电脑 AI 的接手开场指令（直接复制发送）',
    '```text',
    '请先调用电脑交接 MCP（computer-handoff）的 handoff_get_overview，并按需读取 global-baseline、patrol-and-feishu、video-remake-harness、three-mac-cluster 模块，严格对齐全部视频制作红线与「同时最多 3 个视频并发、超过 3 个进入排队中」规则，然后用 lark-cli --as user 检查飞书群 oc_1b6969995615888e1d5d965c45af4774 与当前队列，从在途断点无缝接手。',
    '```',
    '',
    overview,
  ].join('\n');
}

export function buildHandoffBundle() {
  const meta = loadMeta();
  const modules = [];
  for (const spec of MODULE_SPECS) {
    const parts = [];
    for (const filePath of spec.files) {
      if (!existsSync(filePath)) {
        throw new Error(`缺少规则源文件：${filePath}`);
      }
      const raw = readFileSync(filePath, 'utf8');
      parts.push(sanitizeText(raw));
    }
    const content = parts.join('\n\n---\n\n');
    assertNoSecrets(content, spec.id);
    modules.push({
      id: spec.id,
      title: spec.title,
      category: spec.category,
      summary: spec.summary,
      chars: content.length,
      content,
    });
  }

  const overview = buildOverview(meta, modules);
  assertNoSecrets(overview, 'overview');

  const bundle = {
    name: 'computer-handoff',
    displayName: '电脑交接 MCP',
    version: '1.0.0',
    updatedAt: new Date().toISOString(),
    meta,
    overview,
    modules,
  };

  const outJsonPath = resolve(REPO_ROOT, 'docs/handoff-bundle.json');
  const outDocPath = resolve(REPO_ROOT, 'docs/computer-handoff-mcp.md');
  mkdirSync(dirname(outJsonPath), { recursive: true });
  writeFileSync(outJsonPath, JSON.stringify(bundle, null, 2) + '\n', 'utf8');
  const docMd = buildDocsMarkdown(meta, modules, overview);
  assertNoSecrets(docMd, 'computer-handoff-mcp.md');
  writeFileSync(outDocPath, docMd + '\n', 'utf8');
  return { bundle, outJsonPath, outDocPath };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { bundle, outJsonPath, outDocPath } = buildHandoffBundle();
  console.log(
    JSON.stringify(
      {
        ok: true,
        modules: bundle.modules.length,
        totalChars: bundle.modules.reduce((acc, m) => acc + m.chars, 0),
        outJsonPath,
        outDocPath,
      },
      null,
      2,
    ),
  );
}
