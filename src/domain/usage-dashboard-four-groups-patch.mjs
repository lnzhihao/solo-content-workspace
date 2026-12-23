import { WARM_MINIMAL_CONSUMPTION_SCRIPT } from './warm-minimal-shell-patch.mjs';

export const STUDIO_USAGE_ASSETS = ['/index.html', '/studio-unified.html', '/console.html', '/admin.html'];
export const USAGE_DASHBOARD_MARKER = '/* === STUDIO_USAGE_FOUR_GROUPS === */';

export const USAGE_DASHBOARD_CSS = String.raw`
    ${USAGE_DASHBOARD_MARKER}
    #view-consumption { max-width: 1260px; container-type: inline-size; }
    #view-consumption .cs-wrap, #view-consumption .cs-groups { gap: 13px; }
    #view-consumption .cs-topbar { padding-bottom: 9px; gap: 8px; }
    #view-consumption .cs-group-head { margin-bottom: 7px; padding-top: 4px; }
    #view-consumption .cs-group-title h3 { font-size: 14px; }
    #view-consumption .cs-res-grid { gap: 9px; }
    #view-consumption .cs-res-grid.is-quad { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    #view-consumption .cs-res-grid.is-triple { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    #view-consumption .cs-res-grid.is-single { grid-template-columns: minmax(0, 390px); }
    #view-consumption .cs-res-grid.is-pair { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    #view-consumption .cs-res-card { align-content: start; padding: 10px 12px; gap: 4px; border-radius: 11px; }
    #view-consumption .cs-res-card.is-top { border-color: #e5e6de; box-shadow: none; }
    #view-consumption .cs-res-val { margin-top: 2px; }
    #view-consumption .cs-res-val strong { font-size: 20px; }
    #view-consumption .cs-res-name-wrap { flex-wrap: wrap; min-width: 0; gap: 2px 5px; }
    #view-consumption .cs-dot-wrap { flex-shrink: 0; }
    #view-consumption .cs-res-spec { color: #676a62; }
    #view-consumption .cs-res-card.is-balance-missing .cs-dot-wrap { color: #865516; }
    #view-consumption .cs-res-card.is-balance-missing .cs-res-val strong { font-size: 16px; color: #684c24; }
    #view-consumption .cs-res-card.is-balance-missing .cs-res-rem { font-weight: 500; color: #6c6254; }
    #view-consumption .cs-res-spec, #view-consumption .cs-res-rem,
    #view-consumption .cs-bar-foot .is-used-txt, #view-consumption .cs-bar-foot .is-rem-txt {
      white-space: normal;
      overflow-wrap: anywhere;
    }
    #view-consumption .cs-bar-foot { flex-wrap: wrap; gap: 2px 8px; }
    #view-consumption .cs-card-note { color: #6e6e68; font-size: 11px; font-variant-numeric: tabular-nums; }
    #view-consumption .cs-dual-bar { height: 6px; }
    #view-consumption .cs-chart-svg { display: block; }
    #view-consumption .cs-zero-strip { padding: 8px 10px; gap: 6px 12px; }
    #view-consumption .cs-metric-missing { margin-bottom: 6px; }
    #view-consumption .cs-panel:has([data-zero-state]) { padding: 11px 12px; }
    #view-consumption .cs-panel:has([data-zero-state]) .cs-head { margin-bottom: 7px; }
    #view-consumption .cs-cat-pill:focus-visible { outline: 2px solid #1b6f3d; outline-offset: 2px; }
    @container (min-width: 831px) and (max-width: 1060px) {
      #view-consumption .cs-res-grid.is-quad .cs-subtag { display: none; }
    }
    @container (max-width: 830px) {
      #view-consumption .cs-res-grid.is-quad { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @container (max-width: 600px) {
      #view-consumption .cs-res-grid.is-triple { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @container (max-width: 440px) {
      #view-consumption .cs-res-grid:is(.is-quad, .is-triple, .is-pair) { grid-template-columns: minmax(0, 1fr); }
      #view-consumption .cs-topbar-row { gap: 6px; }
    }
`;

export function replaceUnique(source, anchor, replacement, label) {
  const matches = typeof anchor === 'string'
    ? source.split(anchor).length - 1
    : [...source.matchAll(new RegExp(anchor.source, anchor.flags + 'g'))].length;
  if (matches !== 1) throw new Error(`看板补丁锚点异常（${label}）：找到 ${matches} 处`);
  return source.replace(anchor, replacement);
}

export function patchStudioUsageHtml(source) {
  if (!source.includes('FEAT77_UI_PERF_UI_V212') || !source.includes('/api/studio-v2/state?lite=1')) {
    throw new Error('工作台缺少 v213 界面或轻量状态基线');
  }
  if (source.includes(USAGE_DASHBOARD_MARKER)) return source;

  let html = replaceUnique(source, /FEAT77_UI_PERF_UI_V212[\s\S]*?<\/style>/,
    section => section.replace('</style>', () => USAGE_DASHBOARD_CSS + '  </style>'), '工作台样式');
  html = replaceUnique(html,
    /(<button[^>]+data-tab="review"[^>]*>[\s\S]*?<\/button>)(\s+)(<button[^>]+data-tab="consumption"[^>]*>[\s\S]*?<\/button>)/,
    (_, review, spacing, usage) => usage.replace('nav-pill-consumption"', 'nav-pill-consumption active"').replace('aria-selected="false"', 'aria-selected="true"')
      + spacing + review.replace('nav-pill active"', 'nav-pill"').replace('aria-selected="true"', 'aria-selected="false"'),
    '核心工坊导航');
  for (const id of ['studio-module-title-text', 'mobile-module-title']) {
    html = replaceUnique(html, `id="${id}">制片与验收</span>`, () => `id="${id}">接口消耗看板</span>`, id);
  }
  html = replaceUnique(html, 'id="view-review" data-view="review">', 'id="view-review" data-view="review" hidden>', '制片与验收');
  html = replaceUnique(html, 'id="view-consumption" data-view="consumption" hidden>', 'id="view-consumption" data-view="consumption">', '接口消耗看板');
  html = replaceUnique(html, "tab: 'review',", "tab: 'consumption',", '状态初始页');
  html = replaceUnique(html,
    /const rawTab = readParam\('tab'\)\.toLowerCase\(\);\s*const tab = \['review', 'benchmarks', 'evolution', 'phone', 'consumption'\]\.includes\(rawTab\) \? rawTab : '';/,
    () => `const bareTab = ['review', 'workflow', 'usage'].find(key => sp.has(key) || hp.has(key));
          const rawTab = readParam('tab').toLowerCase() || bareTab;
          const route = rawTab === 'usage' ? 'consumption' : rawTab === 'workflow' ? 'evolution' : rawTab;
          const tab = ['review', 'benchmarks', 'evolution', 'phone', 'consumption'].includes(route) ? route : '';`,
    '深链参数');
  html = replaceUnique(html,
    /if \(initialDeepLink\.tab && !initialDeepLink\.project\) \{\s*switchTab\(initialDeepLink\.tab\);\s*\}/,
    () => `const entryTab = initialDeepLink.project ? 'review' : (initialDeepLink.tab || (initialDeepLink.series ? 'review' : 'consumption'));
      switchTab(entryTab);`,
    '打开默认页或深链');
  return replaceUnique(html,
    /<script>\s*\(\(\) => \{\s*const esc = s => String\(s \?\? ''\)[\s\S]*?window\.__renderConsumptionDashboard[\s\S]*?<\/script>/,
    () => WARM_MINIMAL_CONSUMPTION_SCRIPT, '用量看板脚本');
}

export function readAssetRange(moduleCode, path, mime = 'text/html') {
  const prefix = JSON.stringify(path) + ':{"body":';
  const start = moduleCode.indexOf(prefix);
  if (start === -1 || moduleCode.indexOf(prefix, start + prefix.length) !== -1) {
    throw new Error(`生产模块必须有一份 ${path} 资产`);
  }
  const bodyStart = start + prefix.length;
  if (moduleCode[bodyStart] !== '"') throw new Error(`无效的资产内容 ${path}`);
  let pos = bodyStart + 1;
  while (pos < moduleCode.length && moduleCode[pos] !== '"') {
    pos += moduleCode[pos] === '\\' ? 2 : 1;
  }
  const bodyEnd = pos + 1;
  if (!moduleCode.startsWith(',"type":"' + mime, bodyEnd)) throw new Error(`无效的资产类型 ${path}`);
  return { bodyStart, bodyEnd, html: JSON.parse(moduleCode.slice(bodyStart, bodyEnd)) };
}

export function patchStudioUsageWorker(moduleCode) {
  const assets = STUDIO_USAGE_ASSETS.map(path => readAssetRange(moduleCode, path));
  const modified = assets.map(asset => ({ ...asset, body: JSON.stringify(patchStudioUsageHtml(asset.html)) }));
  let output = moduleCode;
  for (const { bodyStart, bodyEnd, body } of modified.sort((a, b) => b.bodyStart - a.bodyStart)) {
    output = output.slice(0, bodyStart) + body + output.slice(bodyEnd);
  }
  return output;
}
