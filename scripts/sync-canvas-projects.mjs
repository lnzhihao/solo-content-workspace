#!/usr/bin/env node
import { readFile, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { basename } from 'node:path';
import { mirrorToSecondaryTargets } from './dual-sync-targets.mjs';

const execFileAsync = promisify(execFile);
const BASE = (process.env.SOLO_PREVIEW_BASE || 'https://solo-content-workspace.duibiao-ads.workers.dev').replace(/\/$/, '');
const FOLDER_ID = process.env.SOLO_GDRIVE_FOLDER_ID || '1ltcdd4og1PctipggHrzv5RxlTThfjbzi';
const WORKSPACE_ID = process.env.SOLO_WORKSPACE_ID || 'a0000000-0000-4000-8000-000000000001';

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

function vidUrls(id, coverId = '') {
  return {
    driveId: id,
    videoUrl: `https://drive.google.com/file/d/${id}/preview`,
    downloadUrl: `https://drive.google.com/uc?export=download&id=${id}`,
    ...(coverId ? { coverDriveId: coverId, coverUrl: `https://drive.google.com/thumbnail?id=${coverId}&sz=w900` } : {})
  };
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
  const saved = JSON.parse(text).project;
  await mirrorToSecondaryTargets({
    primaryBase: BASE,
    path: '/api/canvas/projects',
    method: 'POST',
    body: saved,
    workspaceId: WORKSPACE_ID
  });
  return saved;
}

async function main() {
  const TASK_DIR = '/Users/linzhihao/Desktop/视频/20261208-昨晚个人助理任务';
  const GEN_DIR = '/Users/linzhihao/Desktop/视频生成';

  const bdPromptDoc = await readFile(`${TASK_DIR}/02-cat-dog-bd/BD01-08_七段式提示词与分镜.md`, 'utf8');
  const flowPromptDoc = await readFile(`${TASK_DIR}/08-google-flow-sample-bd01/flow_prompts.md`, 'utf8');
  const bdCopyDoc = await readFile(`${TASK_DIR}/02-cat-dog-bd/BD01-08_全套发布包-标题文案标签评论.md`, 'utf8');
  const ipStage1 = JSON.parse(await readFile(`${TASK_DIR}/07-first-ip-video/stage1_v2_handoff.json`, 'utf8'));

  const shot1FlowPrompt = flowPromptDoc.match(/## Shot 1[\s\S]*?\n([\s\S]*?)\n## Shot 2/)?.[1]?.trim() || '';
  const shot2FlowPrompt = flowPromptDoc.match(/## Shot 2[\s\S]*?\n([\s\S]*)$/)?.[1]?.trim() || '';
  const bd01ScriptSection = bdPromptDoc.match(/## BD-01[\s\S]*?\n([\s\S]*?)\n---\n\n## BD-02/)?.[1]?.trim() || '';
  const bd01Douyin = bdCopyDoc.match(/### 抖音\n([\s\S]*?)\n### 小红书/)?.[1]?.trim() || '';
  const bd01Xhs = bdCopyDoc.match(/### 小红书（严格去品牌）\n([\s\S]*?)\n### 视频号/)?.[1]?.trim() || '';

  console.log('Listing Google Drive folder:', FOLDER_ID);
  const existingMap = await listFolderMap(FOLDER_ID);

  // BD01 Assets
  const bd01First = await ensureDriveFile(`${TASK_DIR}/02-cat-dog-bd/bd01_first_frame.png`, FOLDER_ID, existingMap);
  const bd01Mid = await ensureDriveFile(`${TASK_DIR}/02-cat-dog-bd/bd01_mid_frame.png`, FOLDER_ID, existingMap);
  const bd01Last = await ensureDriveFile(`${TASK_DIR}/02-cat-dog-bd/bd01_last_frame.png`, FOLDER_ID, existingMap);
  const bd01Shot1Thumb = await ensureDriveFile(`${TASK_DIR}/08-google-flow-sample-bd01/flow_shot1_frame.png`, FOLDER_ID, existingMap);
  const bd01Shot2Thumb = await ensureDriveFile(`${TASK_DIR}/08-google-flow-sample-bd01/flow_shot2_frame.png`, FOLDER_ID, existingMap);
  const bd01Shot1Vid = await ensureDriveFile(`${TASK_DIR}/08-google-flow-sample-bd01/flow_shot1.mp4`, FOLDER_ID, existingMap);
  const bd01Shot2Vid = await ensureDriveFile(`${TASK_DIR}/08-google-flow-sample-bd01/flow_shot2.mp4`, FOLDER_ID, existingMap);
  const bd01Cover = await ensureDriveFile(`${GEN_DIR}/猫狗BD系列/BD01_手扒表格翻车-封面.png`, FOLDER_ID, existingMap);
  const bd01Final = await ensureDriveFile(`${GEN_DIR}/猫狗BD系列/BD01_手扒表格翻车.mp4`, FOLDER_ID, existingMap);

  // IP01 Assets
  const ip01AvatarRef = await ensureDriveFile(`${TASK_DIR}/07-first-ip-video/assets/ip01_avatar_ref.png`, FOLDER_ID, existingMap);
  const ip01Stage2Frame = await ensureDriveFile(`${TASK_DIR}/07-first-ip-video/assets/ip01_stage2_keyframe.png`, FOLDER_ID, existingMap);
  const ip01Cover = await ensureDriveFile(`${GEN_DIR}/X热议出海变现-AI跑通欧美达人带货-xisha真人IP版-封面.png`, FOLDER_ID, existingMap);
  const ip01Lipsync = await ensureDriveFile(`${TASK_DIR}/07-first-ip-video/chanjing_avatar/xisha_lipsync_v2.mp4`, FOLDER_ID, existingMap);
  const ip01Final = await ensureDriveFile(`${GEN_DIR}/X热议出海变现-AI跑通欧美达人带货-xisha真人IP版.mp4`, FOLDER_ID, existingMap);

  const bd01Project = {
    id: 'cp-20261208-bd01-flow',
    title: 'BD01 · 手扒表格翻车（1:1 猫狗拟人 Google Flow 全流程样板）',
    workDate: '2026-12-08',
    groupName: '猫狗BD系列 · Google Flow 样板',
    stage: 'done',
    status: '已出片',
    linkedVideoId: 'vid-20261208-04',
    aspect: '9:16',
    benchmark: '对标《添乱的老耄》倒扣名场面（0积分本地拉片拆镜）',
    productName: 'hiCreator（统一读作 Hi Creator）',
    voiceSpec: 'MiniMax 克隆音色 xisha_ip_v2_20261208 · -15.2 LUFS',
    gates: { scriptApproved: true, imagesApproved: true, videoReady: true },
    nodes: [
      {
        id: 'bd01-brief',
        kind: 'brief',
        title: '对标拉片与产品硬约束',
        status: '已定稿',
        x: 44,
        y: 120,
        benchmark: '《添乱的老耄》倒扣名场面（本地 ffprobe + 接触表 0积分拉片）',
        productName: 'hiCreator（脚本拆分 Hi Creator 清晰发音）',
        aspect: '9:16',
        channels: '抖音 / 小红书（严格去品牌）/ 视频号',
        voiceSpec: '0-12s 纯办公 Foley 拟音 + 12-18s 独立广播配音',
        notes: '流程铁律：先文案定稿 → 再 Gemini 1:1 生图三项预检 → 再 Google Flow Frames to Video 出片。'
      },
      {
        id: 'bd01-script',
        kind: 'script',
        title: '① 1:1 复刻文案与七段式分镜',
        status: '已定稿',
        x: 374,
        y: 120,
        hookText: '还在手扒表格找达人？用 Hi Creator，三秒精准筛出一万个欧美带货达人！',
        shotCount: 3,
        totalDuration: '18.3s',
        scriptContent: bd01ScriptSection,
        voiceLine: '还在手扒表格找达人？用 Hi Creator，三秒精准筛出一万个欧美带货达人！'
      },
      {
        id: 'bd01-img-1',
        kind: 'image',
        title: '② 首帧关键图（0.0s）',
        status: '已定稿',
        x: 704,
        y: 28,
        frameRole: '首帧 · bd01_first_frame.png',
        ...imgUrls(bd01First.id),
        prompt: '写实极简现代办公室工位，中轴偏左胖折耳橘猫与右侧修长奶油白猫双脚站立，桌面放打开牛皮纸盒、白纸叠与直立咖啡纸杯。严禁悬空双手。',
        qaChecks: { overlay: true, grayscale: true, noFloatingHands: true }
      },
      {
        id: 'bd01-img-2',
        kind: 'image',
        title: '② 中转关键图（6.0s）',
        status: '已定稿',
        x: 704,
        y: 384,
        frameRole: '中帧 · bd01_mid_frame.png',
        ...imgUrls(bd01Mid.id),
        prompt: '基于首帧局部演化：咖啡杯倒在左侧溢出咖啡渍，胖橘猫慌乱抓皱纸塞进牛皮纸盒，右侧奶油猫抱胸无奈站直。',
        qaChecks: { overlay: true, grayscale: true, noFloatingHands: true }
      },
      {
        id: 'bd01-img-3',
        kind: 'image',
        title: '② 尾帧名场面（12.0s）',
        status: '已定稿',
        x: 704,
        y: 740,
        frameRole: '尾帧 · bd01_last_frame.png',
        ...imgUrls(bd01Last.id),
        prompt: '先尾后首锁定：装满皱纸的牛皮纸盒倒扣在胖橘猫头顶，皱纸像刘海垂在额前，奶油猫抱胸冷眼站立右侧。',
        qaChecks: { overlay: true, grayscale: true, noFloatingHands: true }
      },
      {
        id: 'bd01-clip-1',
        kind: 'clip',
        title: '③ Flow 镜头 1（咖啡打翻+塞盒）',
        status: '已生成',
        x: 1044,
        y: 120,
        frameRange: '首帧 → 中帧（0-6s）',
        modelSpec: 'Google Flow Frames to Video · Veo 3.1 Fast · 9:16',
        ...vidUrls(bd01Shot1Vid.id, bd01Shot1Thumb.id),
        prompt: shot1FlowPrompt
      },
      {
        id: 'bd01-clip-2',
        kind: 'clip',
        title: '③ Flow 镜头 2（纸盒扣头名场面）',
        status: '已生成',
        x: 1044,
        y: 492,
        frameRange: '中帧 → 尾帧（6-12s）',
        modelSpec: 'Google Flow Frames to Video · Veo 3.1 Fast · 9:16',
        ...vidUrls(bd01Shot2Vid.id, bd01Shot2Thumb.id),
        prompt: shot2FlowPrompt
      },
      {
        id: 'bd01-final',
        kind: 'final',
        title: '成片合成与三端发布交付',
        status: '已交付',
        x: 1384,
        y: 280,
        linkedVideoId: 'vid-20261208-04',
        groupName: '猫狗BD系列',
        workDate: '2026-12-08',
        specText: '1080×1920 · 30fps · 18.3s · -15.2 LUFS',
        ...vidUrls(bd01Final.id, bd01Cover.id),
        douyinPackage: bd01Douyin,
        xhsPackage: bd01Xhs
      }
    ],
    edges: [
      { id: 'e-bd1-1', from: 'bd01-brief', to: 'bd01-script' },
      { id: 'e-bd1-2', from: 'bd01-script', to: 'bd01-img-1' },
      { id: 'e-bd1-3', from: 'bd01-script', to: 'bd01-img-2' },
      { id: 'e-bd1-4', from: 'bd01-script', to: 'bd01-img-3' },
      { id: 'e-bd1-5', from: 'bd01-img-1', to: 'bd01-clip-1' },
      { id: 'e-bd1-6', from: 'bd01-img-2', to: 'bd01-clip-1' },
      { id: 'e-bd1-7', from: 'bd01-img-2', to: 'bd01-clip-2' },
      { id: 'e-bd1-8', from: 'bd01-img-3', to: 'bd01-clip-2' },
      { id: 'e-bd1-9', from: 'bd01-clip-1', to: 'bd01-final' },
      { id: 'e-bd1-10', from: 'bd01-clip-2', to: 'bd01-final' }
    ]
  };

  const ip01ScriptText = ipStage1.segments_timing
    .map(s => `[${s.start_sec.toFixed(2)}s - ${s.end_sec.toFixed(2)}s] ${s.id}: ${s.text}`)
    .join('\n');

  const ip01Project = {
    id: 'cp-20261208-ip01-xisha',
    title: 'IP01 · X热议出海变现-AI跑通欧美达人带货（xisha真人IP首发）',
    workDate: '2026-12-08',
    groupName: '个人IP首发',
    stage: 'done',
    status: '已出片',
    linkedVideoId: 'vid-20261208-12',
    aspect: '9:16',
    benchmark: 'Template B (@nana娜娜呀 浅暖白微网格数据卡 + 右下角真人小窗)',
    productName: 'hiCreator（读作 Hi Creator）',
    voiceSpec: `MiniMax 音色克隆 ${ipStage1.voice_id} · ${ipStage1.audio_duration_sec}s · -15 LUFS`,
    gates: { scriptApproved: true, imagesApproved: true, videoReady: true },
    nodes: [
      {
        id: 'ip01-brief',
        kind: 'brief',
        title: 'IP 人设与视觉模板输入',
        status: '已定稿',
        x: 44,
        y: 120,
        benchmark: 'Template B @nana娜娜呀 浅色微网格双卡聚焦 + 真实实录穿插',
        productName: 'hiCreator（严格按 Hi Creator 分词发音）',
        aspect: '9:16',
        channels: '抖音 / 小红书（严格去品牌）/ 视频号',
        voiceSpec: `MiniMax 方案 2 声纹克隆 (${ipStage1.voice_id})`,
        notes: '38.94s 一镜连贯人声 + 1.00s 原生大字报封面 + #FDE047 黄底黑字安全区单行字幕。'
      },
      {
        id: 'ip01-script',
        kind: 'script',
        title: '① 五段式口播文案与节拍点',
        status: '已定稿',
        x: 374,
        y: 120,
        hookText: ipStage1.segments_timing[0]?.text || '',
        shotCount: ipStage1.segments_timing.length,
        totalDuration: '40.3s',
        scriptContent: ip01ScriptText,
        voiceLine: ipStage1.segments_timing.map(s => s.text).join('\n')
      },
      {
        id: 'ip01-img-1',
        kind: 'image',
        title: '② 真人形象参考帧',
        status: '已定稿',
        x: 704,
        y: 28,
        frameRole: '真人形象 · ip01_avatar_ref.png',
        ...imgUrls(ip01AvatarRef.id),
        prompt: `定制真人数字人形象 ${ipStage1.person_id}，自然微笑坐姿，无悬空双手。`,
        qaChecks: { overlay: true, grayscale: true, noFloatingHands: true }
      },
      {
        id: 'ip01-img-2',
        kind: 'image',
        title: '② 数据卡与小窗主视觉帧',
        status: '已定稿',
        x: 704,
        y: 384,
        frameRole: '动效主帧 · ip01_stage2_keyframe.png',
        ...imgUrls(ip01Stage2Frame.id),
        prompt: '浅暖白 #FAF8F4 微网格舞台 + 44px 顶部章节进度条 + 双卡聚焦 + 右下角口型小窗。',
        qaChecks: { overlay: true, grayscale: true, noFloatingHands: true }
      },
      {
        id: 'ip01-img-3',
        kind: 'image',
        title: '② 1.00s 原生爆款大字报封面',
        status: '已定稿',
        x: 704,
        y: 740,
        frameRole: '1.00s 封面 · xisha真人IP版-封面.png',
        ...imgUrls(ip01Cover.id),
        prompt: '@nana娜娜呀风格原生爆款大字报封面：第 0 帧 100% 不透明定格 + 零品牌违规词。',
        qaChecks: { overlay: true, grayscale: true, noFloatingHands: true }
      },
      {
        id: 'ip01-clip-1',
        kind: 'clip',
        title: '③ 38.9s 连贯口型驱动底片',
        status: '已生成',
        x: 1044,
        y: 200,
        frameRange: '0.0s → 38.94s 全程连贯口型',
        modelSpec: `蝉镜定制形象 ${ipStage1.person_id} + MiniMax 克隆音轨`,
        ...vidUrls(ip01Lipsync.id, ip01AvatarRef.id),
        prompt: '38.937s 广播级清晰独立配音（-15 LUFS）驱动数字人口型，零吞音、零语气词怪腔，右下角画中画合成。'
      },
      {
        id: 'ip01-final',
        kind: 'final',
        title: '成片合成与双端交付',
        status: '已交付',
        x: 1384,
        y: 200,
        linkedVideoId: 'vid-20261208-12',
        groupName: '个人IP首发',
        workDate: '2026-12-08',
        specText: '1080×1920 · 30fps · 40.3s · -14.3 LUFS',
        ...vidUrls(ip01Final.id, ip01Cover.id),
        douyinPackage: 'X上都在传的AI出海变现路子：4步跑通欧美达人带货，1人顶1个团队！\n\n用对 Hi Creator，3秒筛出高转化真买家达人+多邮箱自动建联，把选品、寄样、议价、归因做成标准闭环。\n\n#出海变现 #海外达人营销 #AI创业 #跨境电商 #hiCreator',
        xhsPackage: 'X热议出海路子🔥4步跑通欧美达人带货闭环\n\n别再盲找大网红了！01锁定高复购痛点品类 02筛真买家达人+多邮箱建联 03寄样议价脚本标准化 04视频ROI自动归因，一个人也能顶一个海外BD团队～\n\n#海外营销 #跨境独立站 #出海运营干货 #欧美达人 #AI效率工具'
      }
    ],
    edges: [
      { id: 'e-ip1-1', from: 'ip01-brief', to: 'ip01-script' },
      { id: 'e-ip1-2', from: 'ip01-script', to: 'ip01-img-1' },
      { id: 'e-ip1-3', from: 'ip01-script', to: 'ip01-img-2' },
      { id: 'e-ip1-4', from: 'ip01-script', to: 'ip01-img-3' },
      { id: 'e-ip1-5', from: 'ip01-img-1', to: 'ip01-clip-1' },
      { id: 'e-ip1-6', from: 'ip01-img-2', to: 'ip01-clip-1' },
      { id: 'e-ip1-7', from: 'ip01-clip-1', to: 'ip01-final' },
      { id: 'e-ip1-8', from: 'ip01-img-3', to: 'ip01-final' }
    ]
  };

  console.log('Syncing BD01 canvas project...');
  const savedBd01 = await postCanvasProject(bd01Project);
  console.log('Synced BD01:', savedBd01.id, 'nodes=', savedBd01.nodes.length, 'edges=', savedBd01.edges.length);

  console.log('Syncing IP01 canvas project...');
  const savedIp01 = await postCanvasProject(ip01Project);
  console.log('Synced IP01:', savedIp01.id, 'nodes=', savedIp01.nodes.length, 'edges=', savedIp01.edges.length);

  const verify = await (await fetch(`${BASE}/api/canvas/projects`)).json();
  console.log('GET /api/canvas/projects total:', verify.projects?.length);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
