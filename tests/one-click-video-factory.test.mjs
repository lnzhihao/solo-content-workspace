import test from 'node:test';
import assert from 'node:assert/strict';

import {
  cleanDisplayCaption,
  normalizeOralText,
  splitCaptionChunks,
  buildCleanCoverCopy,
  buildCleanHeadline,
  isDirtyBackgroundUrl,
  computeHonestSampleScore
} from '../scripts/one-click-video-factory/video_factory_utils.mjs';
import { buildCommercialPlan } from '../scripts/one-click-video-factory/run_commercial_mcp_video.mjs';

test('cleanDisplayCaption removes spaced TTS artifacts and trailing punctuation', () => {
  assert.equal(normalizeOralText('用AI和ROI做hiCreator'), '用 A I 和 R O I 做 Hi Creator');
  assert.equal(cleanDisplayCaption('用 A I 和 R O I 做 hiCreator，'), '用 AI 和 ROI 做 Hi Creator');
  assert.equal(cleanDisplayCaption('接入MCP，'), '接入MCP');
});

test('splitCaptionChunks never splits English words or leaves 1-3 char orphan tails', () => {
  const cases = [
    '身边的人天天都在聊 Agent、Skill、Vibe Coding 到底是什么',
    '用 Hi Creator 直接实现达人精准筛选、多邮箱自动建联，和 R O I 全链路追踪。',
    '以前做一条竖屏短视频要翻来覆去换工具，现在拉片、写本、配音、质检全部封成单个工具。',
    '跑完的视频自动回传工作台样片审核，并在 MCP 状态工具返回高清流媒体直链。',
    '第一步按六大板块拆好逐秒剧本，第三步用 Hi Creator 精准筛选海外达人并自动多邮箱建联。'
  ];

  for (const text of cases) {
    const chunks = splitCaptionChunks(text, 0, 10);
    assert.ok(chunks.length >= 2, `Expected multiple chunks for: ${text}`);
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      assert.ok(!/\b(?:A\s+I|R\s+O\s+I|M\s+C\s+P)\b/.test(c.text), `Unexpected spaced acronym in: ${c.text}`);
      // Ensure no mid-word split between adjacent chunks
      if (i + 1 < chunks.length) {
        const nxt = chunks[i + 1].text;
        assert.ok(
          !(/[A-Za-z]$/.test(c.text) && /^[a-z]{1,8}(?:[^A-Za-z]|$)/.test(nxt)),
          `Broken English word across chunks: "${c.text}" / "${nxt}"`
        );
        for (const [leftCh, rightCh] of [['海', '外'], ['板', '块'], ['回', '传'], ['分', '钟'], ['建', '联'], ['达', '人']]) {
          assert.ok(
            !(c.text.endsWith(leftCh) && nxt.startsWith(rightCh)),
            `Split Chinese compound "${leftCh}${rightCh}" across chunks: "${c.text}" / "${nxt}"`
          );
        }
      }
      // Ensure no <= 3 CJK char orphan tail without a real English token
      const cjkCount = (c.text.match(/[\u4e00-\u9fff]/g) || []).length;
      const hasLongAscii = /[A-Za-z0-9]{3,}/.test(c.text);
      assert.ok(
        hasLongAscii || cjkCount >= 4,
        `Orphan tiny caption fragment found: "${c.text}"`
      );
    }
  }
});

test('buildCleanCoverCopy strips trailing punctuation and provides visualCard', () => {
  const cov1 = buildCleanCoverCopy('视频生成引擎接入MCP，AI三步3分钟自动出60FPS爆款片');
  assert.equal(cov1.line1, '视频生成引擎接入MCP');
  assert.ok(!/[，,、：:；;]$/.test(cov1.line1));
  assert.ok(!/[，,、：:；;]$/.test(cov1.line2));
  assert.ok(!cov1.line2.endsWith('自动'), `line2 should not truncate on '自动': ${cov1.line2}`);
  assert.ok(cov1.visualCard && Array.isArray(cov1.visualCard.nodes) && cov1.visualCard.nodes.length === 3);

  const cov2 = buildCleanCoverCopy('@nana娜娜呀 · 你一定能看懂的AI小白基础概念大扫盲！');
  assert.ok(!/[，,、：:；;!！]$/.test(cov2.line1));
  assert.ok(!/[，,、：:；;!！]$/.test(cov2.line2));
  assert.ok(cov2.line1.length >= 3 && cov2.line2.length >= 3);

  const headline = buildCleanHeadline('视频生成引擎接入MCP，AI三步3分钟自动出60FPS爆款片', 11);
  assert.equal(headline, '视频生成引擎接入MCP');

  const commPlan = buildCommercialPlan('job_test_1', '视频生成引擎接入MCP，AI三步3分钟自动出60FPS爆款片');
  assert.ok(!/[，,]$/.test(commPlan.cover.line2));
  assert.ok(commPlan.cover.visualCard);
});

test('isDirtyBackgroundUrl blocks scraped social cover hosts', () => {
  assert.equal(isDirtyBackgroundUrl('https://sns-webpic-qc.xhscdn.com/foo.jpg'), true);
  assert.equal(isDirtyBackgroundUrl('https://ci.xiaohongshu.com/x.png?rednotecdn.com'), true);
  assert.equal(isDirtyBackgroundUrl('https://work.suishouji.wang/ip/frames/feishu01.webp'), true);
  assert.equal(isDirtyBackgroundUrl('bg/bg_01.jpg'), false);
});

test('computeHonestSampleScore caps score on warnings or P0 flags', () => {
  const baseItem = {
    width: 1080,
    height: 1920,
    fps: 60,
    audio_lufs: -14.8,
    audio_true_peak_db: -2.0,
    max_silence_sec: 0,
    p0_flags: [],
    warnings: [],
    content_audit: { broken_caption_count: 0, orphan_caption_count: 0, dirty_background_count: 0, cover_punct_ok: true },
    script_hicreator_audit: { has_brand: true, has_feature_points: true }
  };
  const plan = { embedHiCreator: true };
  const timings = {
    visualEngine: 'kinetic_stage_v2',
    cover: { visualCard: { nodes: [] } },
    segments: new Array(6).fill({}),
    captions: new Array(12).fill({})
  };

  const cleanScore = computeHonestSampleScore(baseItem, plan, timings);
  assert.ok(cleanScore.total >= 92 && cleanScore.total <= 100);

  const warnScore = computeHonestSampleScore({ ...baseItem, warnings: ['CAPTION_ORPHAN_FRAGMENT(count=2)'] }, plan, timings);
  assert.ok(warnScore.total <= 84);

  const p0Score = computeHonestSampleScore({ ...baseItem, p0_flags: ['COVER_TRUNCATED_PUNCT'] }, plan, timings);
  assert.ok(p0Score.total <= 59);
});
