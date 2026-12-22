import test from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import {
  patchStudioUnifiedHtml,
  buildLiveWorkerConsumptionTail,
  filterConsumptionResources,
  filterModelRows,
  MODULE_META,
  WARM_MINIMAL_SHELL_CSS,
  WARM_MINIMAL_CONSUMPTION_SCRIPT
} from '../src/domain/warm-minimal-shell-patch.mjs';

const MINIMAL_V203_FIXTURE = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>随手记 · AI 编导工坊</title>
  <style>
    :root { --bg: #F6FAF7; --accent: #1B6F3D; }
    .xhs-media { aspect-ratio: 9 / 16; }
    .xhs-media-img { width: 100%; height: 100%; object-fit: cover; }
  </style>
</head>
<body>
  <div class="studio-shell" id="studio-shell">
    <aside class="studio-sidebar" id="studio-sidebar">
      <div class="sidebar-brand-bar"><div class="brand">随手记 · AI 编导工坊</div><button id="sidebar-collapse-btn">«</button></div>
      <nav class="nav-pills">
        <button class="nav-pill active" data-tab="review">制片与验收</button>
        <button class="nav-pill nav-pill-consumption" data-tab="consumption">接口消耗看板</button>
      </nav>
      <div class="sidebar-foot">
        <button id="open-upload-merge-btn">上传 / 合并</button>
        <button id="sync-status-pill"><span id="sync-status-text">云端已同步</span></button>
        <a id="sidebar-portal-link" href="/portal">入口切换</a>
      </div>
    </aside>
    <main class="studio-main">
      <section class="view-pane" id="view-review" data-view="review"></section>
      <section class="view-pane" id="view-consumption" data-view="consumption" hidden></section>
    </main>
  </div>
  <script>
    function applySidebarState() {
      const btn = document.getElementById('sidebar-collapse-btn');
      if (btn) btn.textContent = state.sidebarCollapsed ? '»' : '«';
    }
    function switchTab(tab) {
      if (tab === 'consumption' && window.__renderConsumptionDashboard) { window.__renderConsumptionDashboard(); }
    }
  </script>
  <script>
  (() => {
    const esc = s => String(s ?? '');
    window.__renderConsumptionDashboard = () => {};
  })();
  </script>
</body>
</html>`;

test('filterConsumptionResources and filterModelRows support real multi-token case-insensitive filtering', () => {
  const cards = [
    { id: 'res-antigravity', name: 'Antigravity', subTag: '推理 / 代码', modelSpec: 'Gemini 4 Neon / Hydrogen / Carbon', categoryGroup: 'thinking' },
    { id: 'res-google-flow', name: 'Google Flow', subTag: '视频 · 视频直出', modelSpec: 'Veo 3.1 / Omni 1.2 Flash', categoryGroup: 'video' },
    { id: 'res-deepseek', name: 'DeepSeek API', subTag: '剧本 / 文本 API', modelSpec: '约 ¥0.06/集 · 按量计费', categoryGroup: 'thinking' },
    { id: 'res-minimax', name: 'MiniMax TTS', subTag: '音频·声音', modelSpec: 'speech-2.8-turbo · 代理就绪', categoryGroup: 'audio' }
  ];

  assert.equal(filterConsumptionResources(cards, '').length, 4);
  assert.deepEqual(filterConsumptionResources(cards, 'flow').map(c => c.id), ['res-google-flow']);
  assert.deepEqual(filterConsumptionResources(cards, 'gemini neon').map(c => c.id), ['res-antigravity']);
  assert.deepEqual(filterConsumptionResources(cards, '声音').map(c => c.id), ['res-minimax']);
  assert.deepEqual(filterConsumptionResources(cards, 'nonexistent-xyz'), []);

  const models = [
    { model: 'gemini-4-neon', calls: 120, total: 900000 },
    { model: 'gpt-6.2-sol', turns: 18, total: 120000 }
  ];
  assert.equal(filterModelRows(models, 'gemini').length, 1);
  assert.equal(filterModelRows(models, 'gpt-6.2').length, 1);
  assert.equal(filterModelRows(models, 'claude').length, 0);
});

test('patchStudioUnifiedHtml upgrades shell to warm minimal palette while preserving all v203 routes, dual bars, and 9:16 covers', () => {
  const patched = patchStudioUnifiedHtml(MINIMAL_V203_FIXTURE);

  // 1. Warm minimal color tokens
  assert.ok(patched.includes('#F7F7F5'));
  assert.ok(patched.includes('#ECECE8'));
  assert.ok(patched.includes('#FCFCFB'));
  assert.ok(patched.includes('#ECECE9'));

  // 2. Preserved brand, routes, real upload button, sync pill, portal switch
  assert.ok(patched.includes('随手记 · AI 编导工坊'));
  assert.ok(patched.includes('id="open-upload-merge-btn"'));
  assert.ok(patched.includes('上传 / 合并'));
  assert.ok(patched.includes('id="sync-status-pill"'));
  assert.ok(patched.includes('id="sidebar-portal-link"'));
  for (const tab of Object.keys(MODULE_META)) {
    assert.ok(patched.includes(`data-tab="${tab}"`), `missing route tab ${tab}`);
  }

  // 3. Grouped sidebar micro-headings & subtle SVG icons
  assert.ok(patched.includes('核心工坊'));
  assert.ok(patched.includes('素材与进化'));
  assert.ok(patched.includes('终端协作'));

  // 4. Centered module title & mobile drawer
  assert.ok(patched.includes('id="studio-module-header"'));
  assert.ok(patched.includes('id="studio-module-title-text"'));
  assert.ok(patched.includes('id="studio-mobile-bar"'));
  assert.ok(patched.includes('id="mobile-nav-toggle"'));
  assert.ok(patched.includes('window.__syncWarmModuleHeader(tab)'));

  // 5. Real bottom floating dock (search + refresh + export only, zero fake chat/voice/Grok)
  assert.ok(patched.includes('id="cs-bottom-dock"'));
  assert.ok(patched.includes('id="cs-quick-search"'));
  assert.ok(patched.includes('id="cs-dock-refresh"'));
  assert.ok(patched.includes('id="cs-dock-export"'));
  assert.equal(patched.includes('新建聊天'), false);
  assert.equal(patched.includes('发送消息'), false);
  assert.equal(patched.includes('语音输入'), false);

  // 6. Strictly preserved grey (#94A3B8) used & green (#22C55E) remaining dual bars, Beijing reset, $199.99 / $20 / $249.99, unified 亿, 全部历史, missing标注, zero-row strip, 9:16 covers
  assert.ok(patched.includes('#94A3B8'));
  assert.ok(patched.includes('#22C55E'));
  assert.ok(patched.includes('已使用（灰）'));
  assert.ok(patched.includes('剩余（绿）'));
  assert.ok(patched.includes('1月8日 20:25 北京时间重置'));
  assert.ok(patched.includes('AG_MONTHLY_USD = 199.99'));
  assert.ok(patched.includes('CX_MONTHLY_USD = 20'));
  assert.ok(patched.includes('全部历史'));
  assert.ok(patched.includes('数据缺失 · 未补零'));
  assert.ok(patched.includes('已核实真实 ¥0.00'));
  assert.ok(patched.includes('aspect-ratio: 9 / 16'));
  assert.ok(patched.includes('object-fit: cover'));
  assert.equal(patched.includes('preserveAspectRatio="none"'), false);

  // 7. Inline consumption script & live worker tail compile with zero JS syntax errors and preserve $20 / $249.99
  const scriptInner = WARM_MINIMAL_CONSUMPTION_SCRIPT.replace(/^<script>/, '').replace(/<\/script>$/, '');
  assert.doesNotThrow(() => new Script(scriptInner));
  const tailCode = buildLiveWorkerConsumptionTail({
    format: 'ai-usage-snapshot-v1',
    generatedAt: '2026-12-22T09:30:00.000Z',
    providers: [],
    dailySeries: [{ date: '2026-11-05', agTokens: null, codexTokens: 1200000, totalTokens: 1200000, flowCredits: 0, apiCashCny: 0 }]
  });
  assert.doesNotThrow(() => new Script(tailCode));
  assert.ok(tailCode.includes('const subUsd = 249.99'));
  assert.ok(tailCode.includes("'$20/月 · 滚动周限额'"));
  assert.equal(tailCode.includes('$100/月'), false);
  assert.equal(tailCode.includes('329.99'), false);

  // 8. Patch is idempotent and does not duplicate style/header/mobile bar
  const patchedTwice = patchStudioUnifiedHtml(patched);
  assert.equal(patchedTwice.split('/* === WARM MINIMAL SHELL v204 === */').length, 2);
  assert.equal(patchedTwice.split('/* === CONSUMPTION YI & HISTORY v207 === */').length, 2);
  assert.equal(patchedTwice.split('id="studio-module-header"').length, 2);
  assert.equal(patchedTwice.split('id="studio-mobile-bar"').length, 2);
  assert.ok(WARM_MINIMAL_SHELL_CSS.includes('max-width: 1160px'));
});
