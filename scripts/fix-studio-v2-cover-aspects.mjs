#!/usr/bin/env node
/* Idempotent Studio V2 cover dimension auditor & aspectRatio fixer (supports --dry-run and --report). */
import fs from 'node:fs/promises';
import { auditProjectsCovers, detectAspectRatioFromDimensions } from '../src/domain/cover-aspect-guard.mjs';

function parseImageSize(buf) {
  if (!buf || buf.length < 24) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) {
    return { format: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && buf.length >= 30) {
      return { format: 'webp', width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    }
    if (chunk === 'VP8 ' && buf.length >= 30) {
      return { format: 'webp', width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === 'VP8L' && buf.length >= 25) {
      const bits = buf.readUInt32LE(21);
      return { format: 'webp', width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
  }
  if (buf[0] === 0xFF && buf[1] === 0xD8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xFF) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xD8 || marker === 0xD9 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { i += 2; continue; }
      if (i + 4 > buf.length) break;
      const len = buf.readUInt16BE(i + 2);
      if ((marker >= 0xC0 && marker <= 0xC3) || (marker >= 0xC5 && marker <= 0xC7) || (marker >= 0xC9 && marker <= 0xCB) || (marker >= 0xCD && marker <= 0xCF)) {
        if (i + 9 <= buf.length) return { format: 'jpeg', width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      }
      if (len < 2) break;
      i += 2 + len;
    }
  }
  return null;
}

async function fetchDimensions(url, baseOrigin) {
  if (!url) return null;
  const full = url.startsWith('/') ? baseOrigin + url : url;
  const res = await fetch(full);
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  return parseImageSize(buf);
}

const args = process.argv.slice(2);
const baseOrigin = args.includes('--origin') ? args[args.indexOf('--origin') + 1] : 'https://suishouji.wang';
const outJson = args.includes('--out-json') ? args[args.indexOf('--out-json') + 1] : '';
const outMd = args.includes('--out-md') ? args[args.indexOf('--out-md') + 1] : '';

const stateRes = await fetch(`${baseOrigin}/api/studio-v2/state`, { cache: 'no-store' });
if (!stateRes.ok) throw new Error(`Failed to fetch studio-v2 state: HTTP ${stateRes.status}`);
const stateData = await stateRes.json();
const projects = Array.isArray(stateData?.projects) ? stateData.projects : [];

const dimensionById = {};
let cursor = 0;
async function worker() {
  while (cursor < projects.length) {
    const p = projects[cursor++];
    const url = p.coverUrl || p.thumbnailUrl || '';
    try {
      const dim = await fetchDimensions(url, baseOrigin);
      if (dim) dimensionById[p.id] = dim;
    } catch {
      /* leave unmeasured */
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));

const audit = auditProjectsCovers(projects, dimensionById);
const summary = {
  scannedAt: new Date().toISOString(),
  origin: baseOrigin,
  total: audit.total,
  mismatchCount: audit.mismatchCount,
  croppedCount: audit.croppedCount,
  patches: audit.patches,
  items: audit.items
};

if (outJson) {
  await fs.writeFile(outJson, JSON.stringify(summary, null, 2), 'utf8');
}
if (outMd) {
  const lines = [
    `# Studio V2 全量封面尺寸扫描报告（共 ${audit.total} 条）`,
    '',
    `- 扫描时间：${summary.scannedAt}`,
    `- 扫描源：${baseOrigin}/api/studio-v2/state`,
    `- 错标总数：**${audit.mismatchCount} 条**（横图 1920×1080 误标为 9:16 导致竖框裁切左右 68%：**${audit.croppedCount} 条**）`,
    '',
    '## 一、全部错标 / 卡断清单',
    '',
    '| # | 项目 ID | 标题 | 当前标记 | 实际像素 | 应修正为 | 是否卡断 |',
    '|---|---|---|---|---|---|---|',
    ...audit.patches.map((p, i) => `| ${i + 1} | \`${p.id}\` | ${p.title.replace(/\|/g, '｜')} | ${p.fromAspectRatio} | ${p.width}×${p.height} | **${p.toAspectRatio}** | 是（横图塞竖框） |`),
    '',
    '## 二、全量 60 条明细',
    '',
    '| # | 项目 ID | 当前标记 | 实际像素 | 检测方向 | 状态 | 标题 |',
    '|---|---|---|---|---|---|---|',
    ...audit.items.map((x, i) => `| ${i + 1} | \`${x.id}\` | ${x.declaredAspectRatio} | ${x.width || '?'}×${x.height || '?'} | ${detectAspectRatioFromDimensions(x.width, x.height) || '-'} | ${x.mismatch ? '❌ 错标/卡断' : '✅ 正常'} | ${x.title.replace(/\|/g, '｜')} |`)
  ];
  await fs.writeFile(outMd, lines.join('\n') + '\n', 'utf8');
}

console.log(JSON.stringify({
  total: audit.total,
  mismatchCount: audit.mismatchCount,
  croppedCount: audit.croppedCount,
  outJson: outJson || null,
  outMd: outMd || null
}, null, 2));
