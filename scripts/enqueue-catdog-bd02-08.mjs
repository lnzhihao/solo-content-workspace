#!/usr/bin/env node
import { readFile, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { basename } from 'node:path';

const execFileAsync = promisify(execFile);
const BASE = (process.env.SOLO_PREVIEW_BASE || 'https://solo-content-workspace.duibiao-ads.workers.dev').replace(/\/$/, '');
const FOLDER_ID = process.env.SOLO_GDRIVE_FOLDER_ID || '1ltcdd4og1PctipggHrzv5RxlTThfjbzi';
const WORKSPACE_ID = process.env.SOLO_WORKSPACE_ID || 'a0000000-0000-4000-8000-000000000001';
const TASK_DIR = '/Users/linzhihao/Desktop/视频/20261208-昨晚个人助理任务';

const ITEMS = [
  { num: '02', slug: 'bd02', id: 'cp-20261208-bd02-flow', linkedVideoId: 'vid-20261208-05', title: 'BD02_百万粉达人0转化', queueStatus: 'processing', queueOrder: 10, benchmark: '猫狗拟人职场反转 · 真假数据打脸' },
  { num: '03', slug: 'bd03', id: 'cp-20261208-bd03-flow', linkedVideoId: 'vid-20261208-06', title: 'BD03_群发300封全进垃圾箱', queueStatus: 'processing', queueOrder: 20, benchmark: '猫狗拟人办公室喜剧 · 电脑冒白烟' },
  { num: '04', slug: 'bd04', id: 'cp-20261208-bd04-flow', linkedVideoId: 'vid-20261208-07', title: 'BD04_三猫硬憋中式英语', queueStatus: 'processing', queueOrder: 30, benchmark: '直接致敬《虾薯哩》三猫研究洋文写开发信' },
  { num: '05', slug: 'bd05', id: 'cp-20261208-bd05-flow', linkedVideoId: 'vid-20261208-08', title: 'BD05_寄样50个全寄丢', queueStatus: 'queued', queueOrder: 40, benchmark: '猫狗拟人仓库喜剧 · 快递山塌方' },
  { num: '06', slug: 'bd06', id: 'cp-20261208-bd06-flow', linkedVideoId: 'vid-20261208-09', title: 'BD06_达人狮子大开口反杀', queueStatus: 'queued', queueOrder: 50, benchmark: '猫狗拟人商务谈判 · 墨镜滑落反杀' },
  { num: '07', slug: 'bd07', id: 'cp-20261208-bd07-flow', linkedVideoId: 'vid-20261208-10', title: 'BD07_深夜扒竞品爆单达人', queueStatus: 'queued', queueOrder: 60, benchmark: '致敬《两咪神神秘秘》深夜扒竞品爆单达人' },
  { num: '08', slug: 'bd08', id: 'cp-20261208-bd08-flow', linkedVideoId: 'vid-20261208-11', title: 'BD08_周五算ROI要崩溃', queueStatus: 'queued', queueOrder: 70, benchmark: '猫狗拟人下班反转 · 老板一键导出下班' }
];

async function runGdrive(args, retries = 6) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await execFileAsync('gdrive', args, { maxBuffer: 10 * 1024 * 1024, timeout: 180000 });
    } catch (err) {
      lastErr = err;
      const msg = (err.stderr || err.message || '');
      const retryable = /rateLimitExceeded|RATE_LIMIT_EXCEEDED|403|429|500|503|ETIMEDOUT/i.test(msg);
      if (attempt < retries && retryable) {
        const waitMs = attempt * 3000;
        process.stderr.write(`  [gdrive retry ${attempt}/${retries}] waiting ${waitMs}ms...\n`);
        await new Promise(r => setTimeout(r, waitMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function listFolderMap(folderId) {
  const { stdout } = await runGdrive(['readonly', 'ls', folderId, '--json']);
  const map = new Map();
  for (const item of JSON.parse(stdout || '[]')) {
    if (item.name && item.id) map.set(item.name, item);
  }
  return map;
}

async function ensureDriveFile(filePath, folderId, existingMap) {
  const name = basename(filePath);
  const st = await stat(filePath);
  const existing = existingMap.get(name);
  if (existing && Number(existing.size || 0) === st.size) {
    console.log(`  [gdrive skip] ${name} -> ${existing.id}`);
    return { id: existing.id, sizeBytes: st.size, name };
  }
  const { stdout } = await runGdrive(['mutate', 'upload', filePath, '--parent', folderId]);
  const m = stdout.match(/ID:\s*([A-Za-z0-9_-]+)/);
  if (!m) throw new Error(`Failed to parse Drive ID from output: ${stdout}`);
  const id = m[1];
  existingMap.set(name, { id, name, size: String(st.size) });
  console.log(`  [gdrive uploaded] ${name} (${(st.size / 1048576).toFixed(2)} MB) -> ${id}`);
  return { id, sizeBytes: st.size, name };
}

function imgUrls(id) {
  return {
    driveId: id,
    imageUrl: `https://drive.google.com/thumbnail?id=${id}&sz=w900`
  };
}

function extractPromptSection(doc, num) {
  const re = new RegExp(`## BD-${num}｜[\\s\\S]*?\\n([\\s\\S]*?)(?=\\n---\\n\\n## BD-|$)`);
  const section = doc.match(re)?.[0] || '';
  const voiceLine = section.match(/- \*\*配音台词\*\*：「([^」]+)」/)?.[1]?.trim() || '';
  const flowPrompt = section.match(/```text\n([\s\S]*?)```/)?.[1]?.trim() || '';
  return { section, voiceLine, flowPrompt };
}

function extractCopySection(doc, num) {
  const re = new RegExp(`## BD-${num}｜[\\s\\S]*?(?=\\n## BD-|$)`);
  const section = doc.match(re)?.[0] || '';
  const douyin = section.match(/### 抖音\n([\s\S]*?)\n### 小红书/)?.[1]?.trim() || '';
  const xhs = section.match(/### 小红书（严格去品牌）\n([\s\S]*?)\n### 视频号/)?.[1]?.trim() || '';
  return { douyin, xhs };
}

async function postCanvasProject(project) {
  const res = await fetch(`${BASE}/api/canvas/projects`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-workspace-id': WORKSPACE_ID,
      origin: BASE
    },
    body: JSON.stringify(project),
    signal: AbortSignal.timeout(30000)
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`POST /api/canvas/projects ${res.status}: ${text}`);
  return JSON.parse(text).project;
}

async function main() {
  const promptDoc = await readFile(`${TASK_DIR}/02-cat-dog-bd/BD01-08_七段式提示词与分镜.md`, 'utf8');
  const copyDoc = await readFile(`${TASK_DIR}/02-cat-dog-bd/BD01-08_全套发布包-标题文案标签评论.md`, 'utf8');

  console.log('Listing Google Drive folder:', FOLDER_ID);
  const existingMap = await listFolderMap(FOLDER_ID);
  const nowIso = new Date().toISOString();

  for (const item of ITEMS) {
    console.log(`\nProcessing ${item.title}...`);
    const firstImg = await ensureDriveFile(`${TASK_DIR}/02-cat-dog-bd/frames/${item.slug}_first.png`, FOLDER_ID, existingMap);
    const lastImg = await ensureDriveFile(`${TASK_DIR}/02-cat-dog-bd/frames/${item.slug}_last.png`, FOLDER_ID, existingMap);
    const { section, voiceLine, flowPrompt } = extractPromptSection(promptDoc, item.num);
    const { douyin, xhs } = extractCopySection(copyDoc, item.num);

    const isProcessing = item.queueStatus === 'processing';
    const stepNote = isProcessing
      ? '首批 3 并发：首尾帧已定稿，正在 Google Flow 图生视频重做（替换静态动画）'
      : '排队等待 3 并发补位：首尾帧已定稿，待 Google Flow 图生视频重做';

    const nBrief = `${item.slug}-brief`;
    const nScript = `${item.slug}-script`;
    const nImg1 = `${item.slug}-img-1`;
    const nImg2 = `${item.slug}-img-2`;
    const nClip1 = `${item.slug}-clip-1`;
    const nFinal = `${item.slug}-final`;

    const project = {
      id: item.id,
      title: `${item.title}（Google Flow 1:1 动画重做）`,
      workDate: '2026-12-08',
      groupName: '猫狗BD系列',
      stage: 'video',
      status: '进行中',
      linkedVideoId: item.linkedVideoId,
      queueStatus: item.queueStatus,
      queueOrder: item.queueOrder,
      currentStep: 'video',
      stepNote,
      startedAt: isProcessing ? nowIso : '',
      aspect: '9:16',
      benchmark: item.benchmark,
      productName: 'hiCreator（读作 Hi Creator）',
      voiceSpec: 'MiniMax 克隆音色 xisha_ip_20261208 · 清晰读 Hi Creator · -15 LUFS',
      gates: { scriptApproved: true, imagesApproved: true, videoReady: false },
      nodes: [
        {
          id: nBrief,
          kind: 'brief',
          title: '对标拉片与产品硬约束',
          status: '已定稿',
          x: 44,
          y: 120,
          benchmark: item.benchmark,
          productName: 'hiCreator（脚本拆空格读作 Hi Creator）',
          aspect: '9:16',
          channels: '先直出内容预览审片定版，定版后再同步飞书',
          voiceSpec: 'MiniMax 克隆音色 xisha_ip_20261208 + comedy_clean_bgm.mp3 (-14~-16 LUFS)',
          notes: '替换原静态 Ken Burns 动画为 Google Flow 首尾帧真实动态视频，保留原稳定片号覆盖更新。'
        },
        {
          id: nScript,
          kind: 'script',
          title: '① 七段式脚本与配音台词',
          status: '已定稿',
          x: 374,
          y: 120,
          hookText: voiceLine,
          shotCount: 2,
          totalDuration: '14.5s',
          scriptContent: section,
          voiceLine
        },
        {
          id: nImg1,
          kind: 'image',
          title: `② 首帧关键图（${item.slug}_first.png）`,
          status: '已定稿',
          x: 704,
          y: 36,
          frameRole: `首帧 · ${item.slug}_first.png`,
          ...imgUrls(firstImg.id),
          prompt: `已通过 QA 预检的首帧参考图（frames/${item.slug}_first.png）`,
          qaChecks: { overlay: true, grayscale: true, noFloatingHands: true }
        },
        {
          id: nImg2,
          kind: 'image',
          title: `② 尾帧关键图（${item.slug}_last.png）`,
          status: '已定稿',
          x: 704,
          y: 380,
          frameRole: `尾帧 · ${item.slug}_last.png`,
          ...imgUrls(lastImg.id),
          prompt: `已通过 QA 预检的尾帧参考图（frames/${item.slug}_last.png）`,
          qaChecks: { overlay: true, grayscale: true, noFloatingHands: true }
        },
        {
          id: nClip1,
          kind: 'clip',
          title: '③ Google Flow 动态镜头（Frames to Video）',
          status: isProcessing ? '待生成' : '待生成',
          x: 1044,
          y: 180,
          frameRange: '首帧 → 尾帧（Veo Fast 9:16 · Output=1）',
          modelSpec: 'Google Flow Frames to Video · Veo 3.1 Fast · 9:16',
          ...imgUrls(firstImg.id),
          coverDriveId: firstImg.id,
          coverUrl: imgUrls(firstImg.id).imageUrl,
          driveId: '',
          videoUrl: '',
          downloadUrl: '',
          prompt: flowPrompt
        },
        {
          id: nFinal,
          kind: 'final',
          title: '④ 后期合成 → ⑤ 直出内容预览',
          status: '待生成',
          x: 1384,
          y: 180,
          linkedVideoId: item.linkedVideoId,
          groupName: '猫狗BD系列',
          workDate: '2026-12-08',
          specText: '1080×1920 · 30fps · -15 LUFS（覆盖原片号）',
          coverDriveId: firstImg.id,
          coverUrl: imgUrls(firstImg.id).imageUrl,
          driveId: '',
          videoUrl: '',
          downloadUrl: '',
          douyinPackage: douyin,
          xhsPackage: xhs
        }
      ],
      edges: [
        { id: 'e1', from: nBrief, to: nScript },
        { id: 'e2', from: nScript, to: nImg1 },
        { id: 'e3', from: nScript, to: nImg2 },
        { id: 'e4', from: nImg1, to: nClip1 },
        { id: 'e5', from: nImg2, to: nClip1 },
        { id: 'e6', from: nClip1, to: nFinal }
      ]
    };

    const saved = await postCanvasProject(project);
    console.log(`  [canvas saved] ${saved.id} -> queueStatus=${saved.queueStatus}, step=${saved.currentStep}, linked=${saved.linkedVideoId}`);
  }

  const verify = await (await fetch(`${BASE}/api/canvas/projects`)).json();
  const counts = { processing: 0, queued: 0, completed: 0 };
  for (const p of verify.projects || []) {
    counts[p.queueStatus] = (counts[p.queueStatus] || 0) + 1;
  }
  console.log('\nGET /api/canvas/projects total:', verify.projects?.length, 'counts:', counts);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
