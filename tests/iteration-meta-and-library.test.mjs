import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { access, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

const LOCAL_SKILL_ROOT = join(homedir(), '.gemini/config/skills/video-1to1-iteration-engine');

const libSource = await readFile(new URL('../suishouji-preview/ip/prompt-skill-library.js', import.meta.url), 'utf8');
const sandbox = { globalThis: {} };
runInNewContext(libSource, sandbox);
const Lib = sandbox.globalThis.PromptSkillLibrary;
const { parseIterationMeta } = Lib;

test('parseIterationMeta extracts version, blind review score, fps, and light-tone badges across real formats', () => {
  const nanaV6 = parseIterationMeta({
    title: '1比1复刻-nana娜娜呀-谷歌反重力AI剪辑（v6 60FPS终极电影定版）',
    specText: 'v6 终极定版 · 1920×1080 真60fps BT.709 · 演播室Presence EQ (-14.5 LUFS)',
    notes: '【版本6｜60FPS终极电影定版（v0:52 → v1:70 → v2:82 → v3盲审揪14项 → v4:84 → v5:86.5 → v6终极封顶）】\n① 音画100%同帧对齐'
  });
  assert.equal(nanaV6.version, 'v6');
  assert.equal(nanaV6.fps, 60);
  assert.equal(nanaV6.fpsText, '60FPS');
  assert.equal(nanaV6.hasIterationRecord, true);
  assert.match(nanaV6.timelineText, /v0:52 → v1:70/);
  assert.ok(nanaV6.badges.some(b => b.kind === 'version' && b.label === 'v6' && b.tone === 'blue'));
  assert.ok(nanaV6.badges.some(b => b.kind === 'fps' && b.label === '60FPS' && b.tone === 'amber'));

  const hcV3 = parseIterationMeta({
    title: 'Nana级60FPS标杆-HiCreator四步自动化海外达人池（v3 92分定版）',
    specText: 'v3 92分定版 · 1920×1080 真60fps (3298kbps, 19.09MB) · -14.6 LUFS · 0 P0 / 0 Warnings',
    notes: '[v3 · 跨选题 60FPS 标杆定版] 无上下文盲审 92/100（0 P0 / 0 Warnings 通过！）\n① 修复第0帧闪黑\n【跨版进化线】v1(68分) → v2(83分) → v3(92分定版 · 0 P0 / 0 Warnings)'
  });
  assert.equal(hcV3.version, 'v3');
  assert.equal(hcV3.scoreValue, 92);
  assert.equal(hcV3.scoreText, '盲审 92分');
  assert.equal(hcV3.fpsText, '60FPS');
  assert.ok(hcV3.badges.some(b => b.kind === 'score' && b.tone === 'green'));
  assert.equal(hcV3.timelineText, 'v1(68分) → v2(83分) → v3(92分定版 · 0 P0 / 0 Warnings)');
  assert.ok(hcV3.highlights.length >= 2);

  const trackV3 = parseIterationMeta({
    title: '1比1复刻-AI前沿测评-DeepSeek开源推理框架算力账本',
    specText: '[v3 · 全绿封顶版] 盲审95/100 · 真60fps · 5532kbps · 26.84MB · -14.51LUFS',
    notes: '[v3 · 全绿封顶版] 盲审 95/100\n版本演进：v1(30/1, 477kbps) → v2(60/1, 749kbps) → v3(60/1 CRF16, 5532kbps)\n改动清单：暗黑算力终端注入34组数据包粒子'
  });
  assert.equal(trackV3.version, 'v3');
  assert.equal(trackV3.scoreValue, 95);
  assert.equal(trackV3.scoreText, '95/100');
  assert.equal(trackV3.fps, 60);
  assert.ok(trackV3.highlights.some(h => h.includes('34组数据包粒子')));

  const nanaV5 = parseIterationMeta({
    title: 'Nana 1:1 [v5] 真60FPS丝滑渲染、官网级UI与滑移转场版',
    specText: 'v5 · 1920×1080 真60fps(2676帧) · 独立盲审86.5分过线',
    notes: '【版本5｜真60fps】v4(84分)→v5(86.5分过线)'
  });
  assert.equal(nanaV5.version, 'v5');
  assert.equal(nanaV5.scoreValue, 86.5);
  assert.equal(nanaV5.scoreText, '盲审 86.5分');
  assert.ok(nanaV5.badges.some(b => b.kind === 'score' && b.tone === 'amber'));
});

test('parseIterationMeta avoids false positives on Veo 3.1, sub-rubric scores, and empty videos', () => {
  const lipsync = parseIterationMeta({
    title: 'Remotion高定个人IP标杆：谷歌反重力AI代码剪辑',
    specText: '1080×1920 · 30fps · -15.1 LUFS · Remotion+Veo3.1真口型',
    notes: '开场14/15 · 字幕10/10'
  });
  assert.equal(lipsync.version, '');
  assert.equal(lipsync.scoreText, '');
  assert.equal(lipsync.scoreValue, null);
  assert.equal(lipsync.fpsText, '30FPS');
  assert.equal(lipsync.hasIterationRecord, false);
  assert.equal(lipsync.badges.length, 1);
  assert.equal(lipsync.badges[0].tone, 'neutral');

  const emptyMeta = parseIterationMeta(null);
  assert.equal(emptyMeta.badges.length, 0);
  assert.equal(emptyMeta.version, '');
  assert.equal(emptyMeta.fps, null);
  assert.equal(emptyMeta.hasIterationRecord, false);
});

test('PromptSkillLibrary bundles complete tripartite master prompts (Nana 16:9 + Bigao 16:9 + Vertical 9:16), 6 overview tracks, and 5 visual families', async () => {
  const refPaths = [
    join(LOCAL_SKILL_ROOT, 'references/master-prompt-nana-v6.md'),
    join(LOCAL_SKILL_ROOT, 'references/master-prompt-bigao-v3.md'),
    join(LOCAL_SKILL_ROOT, 'references/master-prompt-vertical-9x16-v3.md')
  ];
  const hasLocalSkillRefs = refPaths.every(p => existsSync(p));
  const [nanaDoc, bigaoDoc, verticalDoc] = hasLocalSkillRefs
    ? await Promise.all(refPaths.map(p => readFile(p, 'utf8')))
    : [null, null, null];

  assert.ok(Lib.MASTER_PROMPT_NANA_V6.length > 4000, 'MASTER_PROMPT_NANA_V6 is non-empty and complete');
  if (nanaDoc !== null) {
    assert.equal(Lib.MASTER_PROMPT_NANA_V6.trim(), nanaDoc.trim(), 'MASTER_PROMPT_NANA_V6 matches source file verbatim');
  }
  for (const needle of [
    '【系统角色】',
    '【变量区（换选题时只需改这里）】',
    '【v2 跨选题零过拟合实战补丁',
    '连续互斥分段索引',
    '主舞台 ROI 空洞自动化体检'
  ]) {
    assert.ok(Lib.MASTER_PROMPT_NANA_V6.includes(needle), `MASTER_PROMPT_NANA_V6 includes ${needle}`);
  }

  assert.ok(Lib.MASTER_PROMPT_BIGAO_V3.length > 4000, 'MASTER_PROMPT_BIGAO_V3 is non-empty and complete');
  if (bigaoDoc !== null) {
    assert.equal(Lib.MASTER_PROMPT_BIGAO_V3.trim(), bigaoDoc.trim(), 'MASTER_PROMPT_BIGAO_V3 matches source file verbatim');
  }
  for (const needle of [
    '一、视觉美学基线：暗黑曜石影院 × 拉丝香槟金',
    'Annex-B H.264',
    'await img.decode()',
    'mix-blend-mode: screen',
    'v3.1 跨选题零过拟合实战补丁',
    '英文品牌禁紧接中文冒号'
  ]) {
    assert.ok(Lib.MASTER_PROMPT_BIGAO_V3.includes(needle), `MASTER_PROMPT_BIGAO_V3 includes ${needle}`);
  }

  assert.ok(Lib.MASTER_PROMPT_VERTICAL_9X16_V3.length > 4000, 'MASTER_PROMPT_VERTICAL_9X16_V3 is non-empty and complete');
  if (verticalDoc !== null) {
    assert.equal(Lib.MASTER_PROMPT_VERTICAL_9X16_V3.trim(), verticalDoc.trim(), 'MASTER_PROMPT_VERTICAL_9X16_V3 matches source file verbatim');
  }
  for (const needle of [
    '9:16 竖屏深色曜石',
    '一、9:16 抖音/小红书手机安全区与深色色板铁律',
    '二、纯视觉 8 种暗黑导演语法高频调度',
    '三、演播室级磁性男声',
    'mode=cover'
  ]) {
    assert.ok(Lib.MASTER_PROMPT_VERTICAL_9X16_V3.includes(needle), `MASTER_PROMPT_VERTICAL_9X16_V3 includes ${needle}`);
  }

  assert.equal(Lib.MASTER_PROMPTS.length, 3);
  assert.deepEqual(Array.from(Lib.MASTER_PROMPTS, m => m.id), ['nana-v6', 'bigao-v8', 'vertical-9x16-v3']);
  assert.equal(Lib.MASTER_PROMPTS[0].content, Lib.MASTER_PROMPT_NANA_V6);
  assert.equal(Lib.MASTER_PROMPTS[1].content, Lib.MASTER_PROMPT_BIGAO_V3);
  assert.equal(Lib.MASTER_PROMPTS[2].content, Lib.MASTER_PROMPT_VERTICAL_9X16_V3);
  assert.equal(Lib.TEN_TRACK_BLUEPRINTS.length, 5);

  assert.equal(Lib.ITERATION_OVERVIEW.length, 6);
  assert.ok(Lib.ITERATION_OVERVIEW.some(i => i.id === 'nana-v6' && i.filterGroup === 'Nana 1:1 逐版迭代记录（v1→v6）' && i.badge.includes('92/100')));
  assert.ok(Lib.ITERATION_OVERVIEW.some(i => i.id === 'hicreator-v3' && i.filterGroup === '黄金提示词跨选题实证 · Hi Creator' && i.badge.includes('0 过拟合')));
  assert.ok(Lib.ITERATION_OVERVIEW.some(i => i.id === 'bigao-v8' && i.filterGroup === '比高 1:1 暗黑科技迭代（v1→v8）' && i.metrics.includes('76 SFX')));
  assert.ok(Lib.ITERATION_OVERVIEW.some(i => i.id === 'one-person-v3' && i.filterGroup === '暗黑黄金提示词跨选题实证 · 一人公司出海' && i.badge.includes('96/100')));
  assert.ok(Lib.ITERATION_OVERVIEW.some(i => i.id === 'vertical-9x16-v3' && i.filterGroup === '竖屏9:16真口型爆款迭代（v1→v3）' && i.badge.includes('94/100')));
  assert.ok(Lib.ITERATION_OVERVIEW.some(i => i.id === 'ten-tracks-v3' && i.filterPrefix === '十大AI类型1比1复刻' && i.metrics.includes('10,200')));
});

test('PromptSkillLibrary bundles Skill v4 toolkit and all 4 verified executable CLIs', async () => {
  assert.equal(Lib.SKILL_TOOLKIT.length, 5);
  const iterSkill = Lib.SKILL_TOOLKIT.find(s => s.name === 'video-1to1-iteration-engine');
  assert.ok(iterSkill && iterSkill.tag.includes('v4') && iterSkill.tag.includes('三足鼎立'));
  assert.ok(Lib.SKILL_TOOLKIT.some(s => s.name === 'herness'));
  assert.ok(Lib.SKILL_TOOLKIT.some(s => s.name === 'guizang-social-card'));
  assert.ok(Lib.SKILL_TOOLKIT.some(s => s.name === 'xhs-viral-cover-lab'));
  assert.ok(Lib.SKILL_TOOLKIT.some(s => s.name === 'remotion-best-practices'));

  assert.equal(Lib.QA_CLI_COMMANDS.length, 4);
  const expectedScripts = [
    'render_60fps_engine.mjs',
    'studio_audio_master.py',
    'qa_video_audit.py',
    'build_qa_pack.py'
  ];
  const localScriptsDir = join(LOCAL_SKILL_ROOT, 'scripts');
  const hasLocalScripts = existsSync(localScriptsDir);
  for (const scriptName of expectedScripts) {
    const item = Lib.QA_CLI_COMMANDS.find(c => c.cmd.includes(scriptName));
    assert.ok(item && item.title.trim().length > 0 && item.desc.trim().length > 0 && item.cmd.trim().length > 0, `${scriptName} CLI entry exists and is non-empty`);
    if (hasLocalScripts) {
      await access(join(localScriptsDir, scriptName));
    }
  }
});

test('new video-preview styles and scripts support tripartite master prompts, Skill v4, enforce light theme, and forbid local-network probing', async () => {
  const [css, js] = await Promise.all([
    readFile(new URL('../suishouji-preview/ip/video-preview.css', import.meta.url), 'utf8'),
    readFile(new URL('../suishouji-preview/ip/video-preview.js', import.meta.url), 'utf8')
  ]);
  const newCssStart = css.indexOf('/* v2026.12.09.08');
  assert.ok(newCssStart !== -1, 'v2026.12.09.08+ CSS block exists');
  const newCss = css.slice(newCssStart);
  assert.doesNotMatch(newCss, /background(?:-color)?\s*:\s*#(?:0|1[0-5]|d6fa68)/i, 'new CSS has no dark/neon-green backgrounds');
  assert.ok(css.includes('.vp-prompt-details') && css.includes('.vp-prompt-summary'));
  assert.ok(js.includes('MASTER_PROMPTS') && js.includes('data-vp-copy-master') && js.includes('vp-prompt-details'));
  assert.ok(js.includes('三足鼎立') && js.includes('全局 Skill v4 与 4 大 CLI'));
  assert.ok(!js.includes('local-network-access'));
  assert.ok(!libSource.includes('127.0.0.1') && !libSource.includes('localhost'));
});

test('parseIterationMeta handles 9:16 vertical v3 (94/100) and One-Person出海 v3 (96/100) metadata and all overview filters', () => {
  const vertV3 = parseIterationMeta({
    title: '竖屏9比16真口型60FPS标杆-300封建联信0回复3个假数据（v3 94分定版）',
    specText: 'v3 94/100 定版 · 1080×1920 真60fps CRF16 (4210kbps, 19.4MB) · -14.78 LUFS · 0 P0 / 0 Warnings',
    notes: '[v3 · 9:16 标杆定版] 盲审 94.0/100\n- 迭代轨迹：v1(79.0/100 · 2 P0) → v2(87.5/100 · 0 P0) → v3(94.0/100 · 定版)'
  });
  assert.equal(vertV3.version, 'v3');
  assert.equal(vertV3.scoreValue, 94);
  assert.equal(vertV3.scoreText, '盲审 94分');
  assert.equal(vertV3.fps, 60);
  assert.ok(vertV3.badges.some(b => b.kind === 'score' && b.tone === 'green'));

  const onePersonV3 = parseIterationMeta({
    title: '暗黑科技60FPS标杆-一人公司AI海外增长引擎（v3 96分定版）',
    specText: 'v3 96/100 定版 · 1920×1080 真60fps CRF16 (4944kbps, 40.68MB) · -14.96 LUFS · 0 P0 / 0 Warnings',
    notes: '[v3 · 终版封顶] 盲审 96/100'
  });
  assert.equal(onePersonV3.version, 'v3');
  assert.equal(onePersonV3.scoreValue, 96);
  assert.equal(onePersonV3.scoreText, '盲审 96分');
  assert.equal(onePersonV3.fps, 60);

  for (const item of Lib.ITERATION_OVERVIEW) {
    assert.ok(item.title && item.badge && item.metrics && item.evolution && item.note);
    assert.ok(Boolean(item.filterGroup || item.filterPrefix), `overview item ${item.id} has filter target`);
  }
});
