import { ANTIGRAVITY_MONTHLY_USD, CODEX_MONTHLY_USD, SUPERGROK_MONTHLY_USD, SUBSCRIPTION_MONTHLY_USD } from './consumption-ledger.mjs';

/**
 * Warm Minimal Shell & Consumption Dashboard v204 Patcher
 * Transforms live /studio-unified.html into the restrained warm-minimal shell
 * while preserving 100% of v203 consumption data/rules, 9:16 covers, and routes.
 */

export const MODULE_META = {
  review: { title: '制片与验收', group: '核心工坊' },
  consumption: { title: '接口消耗看板', group: '核心工坊' },
  benchmarks: { title: '爆款素材榜', group: '素材与进化' },
  evolution: { title: 'AI 编导进化库', group: '素材与进化' },
  phone: { title: '手机操控', group: '终端协作' }
};

export function normalizeSearchQuery(raw) {
  return String(raw || '').trim().toLowerCase();
}

export function filterConsumptionResources(cards, rawQuery) {
  const list = Array.isArray(cards) ? cards : [];
  const q = normalizeSearchQuery(rawQuery);
  if (!q) return list;
  const tokens = q.split(/\s+/).filter(Boolean);
  return list.filter(card => {
    const haystack = [
      card?.id,
      card?.name,
      card?.subTag,
      card?.category,
      card?.categoryGroup,
      card?.modelSpec,
      card?.statusLabel,
      card?.consumedText,
      card?.remainingText,
      card?.usedBarLabel,
      card?.remBarLabel
    ].filter(Boolean).join(' ').toLowerCase();
    return tokens.every(tok => haystack.includes(tok));
  });
}

export function filterModelRows(rows, rawQuery) {
  const list = Array.isArray(rows) ? rows : [];
  const q = normalizeSearchQuery(rawQuery);
  if (!q) return list;
  const tokens = q.split(/\s+/).filter(Boolean);
  return list.filter(row => {
    const haystack = String(row?.model || row?.name || '').toLowerCase();
    return tokens.every(tok => haystack.includes(tok));
  });
}

export const WARM_MINIMAL_SHELL_CSS = `
    /* === WARM MINIMAL SHELL v204 === */
    :root {
      color-scheme: light;
      --bg: #FCFCFB;
      --sidebar-bg: #F7F7F5;
      --surface: #FFFFFF;
      --surface-soft: #F3F3EF;
      --border: #ECECE8;
      --border-strong: #DFDFD9;
      --text: #181816;
      --muted: #6E6E68;
      --muted-soft: #8E8E86;
      --accent: #181816;
      --accent-mid: #22C55E;
      --accent-light: #4ADE80;
      --accent-soft: #F2F2EE;
      --nav-active-bg: #ECECE9;
      --shadow-sm: 0 1px 3px rgba(24, 24, 22, 0.03);
      --shadow-md: 0 8px 24px rgba(24, 24, 22, 0.06);
      --sidebar-w: 232px;
    }
    html, body {
      background: #FCFCFB;
      color: #181816;
      overflow-x: clip;
    }
    a { color: #2F2F2B; }

    /* App Shell */
    .studio-shell {
      display: grid;
      grid-template-columns: var(--sidebar-w, 232px) minmax(0, 1fr);
      min-height: 100dvh;
      width: 100%;
      background: #FCFCFB;
    }
    .studio-shell.sidebar-collapsed { --sidebar-w: 62px; }

    /* Sidebar: Restrained Warm Stone Gray */
    .studio-sidebar {
      position: sticky;
      top: 0;
      min-height: 100dvh;
      height: auto;
      align-self: stretch;
      z-index: 45;
      background: #F7F7F5;
      border-right: 1px solid #ECECE8;
      display: flex;
      flex-direction: column;
      overflow-x: hidden;
      min-width: 0;
      scrollbar-width: thin;
      transition: width 0.16s ease, transform 0.2s ease;
    }
    .sidebar-brand-bar {
      flex: 0 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 12px 12px 8px;
      border-bottom: 0;
      height: auto;
      min-width: 0;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-weight: 650;
      font-size: 13px;
      letter-spacing: -0.015em;
      color: #181816;
      min-width: 0;
      overflow: hidden;
    }
    .brand-title {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .brand-mark {
      width: 24px;
      height: 24px;
      border-radius: 7px;
      background: #FFFFFF;
      border: 1px solid #E5E5DF;
      display: grid;
      place-items: center;
      flex-shrink: 0;
      box-shadow: 0 1px 2px rgba(24, 24, 22, 0.04);
    }
    .sidebar-toggle-btn {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      color: #6E6E68;
      cursor: pointer;
      display: grid;
      place-items: center;
      flex-shrink: 0;
      padding: 0;
      transition: background 0.14s ease, color 0.14s ease;
    }
    .sidebar-toggle-btn:hover {
      background: #ECECE9;
      color: #181816;
      border-color: transparent;
    }

    /* Sidebar Top Primary Capsule (White + Thin Hairline, Zero Heavy Dark Green) */
    .sidebar-primary-action {
      padding: 4px 12px 10px;
      flex: 0 0 auto;
    }
    .sidebar-primary-capsule {
      width: 100%;
      height: 36px;
      padding: 0 12px;
      border-radius: 999px;
      border: 1px solid #E5E5DF;
      background: #FFFFFF;
      color: #181816;
      font-size: 13px;
      font-weight: 560;
      display: inline-flex;
      align-items: center;
      justify-content: flex-start;
      gap: 8px;
      cursor: pointer;
      box-shadow: 0 1px 2px rgba(24, 24, 22, 0.03);
      transition: background 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
      white-space: nowrap;
      overflow: hidden;
    }
    .sidebar-primary-capsule:hover {
      background: #FAFAF8;
      border-color: #D7D7D0;
      box-shadow: 0 2px 6px rgba(24, 24, 22, 0.05);
    }
    .sidebar-primary-ico {
      width: 18px;
      height: 18px;
      border-radius: 999px;
      background: #181816;
      color: #FFFFFF;
      display: grid;
      place-items: center;
      flex-shrink: 0;
    }

    /* Grouped Navigation with Thin-Stroke SVGs */
    .nav-pills {
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 2px 10px 12px;
      min-width: 0;
    }
    .nav-group-label {
      padding: 12px 10px 4px;
      font-size: 11px;
      font-weight: 550;
      color: #8E8E86;
      letter-spacing: 0.02em;
      user-select: none;
    }
    .nav-group-label:first-child {
      padding-top: 4px;
    }
    .nav-pill {
      display: flex;
      align-items: center;
      gap: 9px;
      width: 100%;
      border: 1px solid transparent;
      background: transparent;
      color: #464641;
      padding: 8px 10px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 520;
      cursor: pointer;
      transition: background 0.14s ease, color 0.14s ease;
      white-space: nowrap;
      text-align: left;
      overflow: hidden;
    }
    .nav-pill:hover {
      color: #181816;
      background: #F0F0EC;
    }
    .nav-pill.active,
    .nav-pill.nav-pill-consumption,
    .nav-pill.nav-pill-consumption.active {
      border-color: transparent;
    }
    .nav-pill.nav-pill-consumption {
      background: transparent;
      color: #464641;
      font-weight: 520;
    }
    .nav-pill.nav-pill-consumption:hover {
      background: #F0F0EC;
      color: #181816;
    }
    .nav-pill.active,
    .nav-pill.nav-pill-consumption.active {
      background: #ECECE9;
      color: #181816;
      font-weight: 620;
      box-shadow: none;
    }
    .nav-pill-ico {
      width: 16px;
      height: 16px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      color: #6E6E68;
    }
    .nav-pill.active .nav-pill-ico,
    .nav-pill:hover .nav-pill-ico {
      color: #181816;
    }
    .nav-pill-txt {
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .nav-new-badge {
      margin-left: auto;
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 600;
      line-height: 1.45;
      flex-shrink: 0;
      background: #EFEFEB;
      color: #464641;
      border: 1px solid #E2E2DC;
      box-shadow: none;
    }
    .nav-pill.active .nav-new-badge {
      background: #FFFFFF;
      color: #181816;
      border-color: #DEDED8;
    }

    /* Compact Minimal Footer (Single Row, Zero Heavy Green Block) */
    .sidebar-foot {
      margin-top: auto;
      flex: 0 0 auto;
      padding: 10px 12px 12px;
      border-top: 1px solid #ECECE8;
      background: #F7F7F5;
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .sidebar-foot .sync-pill {
      width: auto;
      flex: 1 1 auto;
      min-width: 0;
      height: 32px;
      min-height: 32px;
      max-height: 32px;
      padding: 0 8px;
      border-radius: 8px;
      background: transparent;
      border: 1px solid transparent;
      color: #565650;
      font-size: 12px;
      font-weight: 520;
      justify-content: flex-start;
      gap: 7px;
      cursor: pointer;
      transition: background 0.14s ease, color 0.14s ease;
    }
    .sidebar-foot .sync-pill:hover {
      background: #ECECE9;
      color: #181816;
    }
    .sidebar-foot .sync-pill .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #22C55E;
      box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.16);
      flex-shrink: 0;
    }
    .sidebar-foot .sync-pill.syncing .dot {
      background: #D97706;
      box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.18);
    }
    .sidebar-foot #sync-status-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .sidebar-foot .sidebar-portal-btn {
      width: auto;
      flex: 0 0 auto;
      height: 32px;
      min-height: 32px;
      max-height: 32px;
      padding: 0 9px;
      border-radius: 8px;
      border: 1px solid #E5E5DF;
      background: #FFFFFF;
      color: #464641;
      font-size: 11.8px;
      font-weight: 540;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      text-decoration: none;
      transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
    }
    .sidebar-foot .sidebar-portal-btn:hover {
      background: #F0F0EC;
      border-color: #D7D7D0;
      color: #181816;
      text-decoration: none;
    }

    /* Collapsed Sidebar */
    .studio-shell.sidebar-collapsed .brand-title,
    .studio-shell.sidebar-collapsed .nav-group-label,
    .studio-shell.sidebar-collapsed .nav-pill-txt,
    .studio-shell.sidebar-collapsed .nav-new-badge,
    .studio-shell.sidebar-collapsed .btn-lbl,
    .studio-shell.sidebar-collapsed #sync-status-text {
      display: none;
    }
    .studio-shell.sidebar-collapsed .sidebar-brand-bar {
      justify-content: center;
      padding: 10px 6px 6px;
      flex-direction: column;
      gap: 6px;
    }
    .studio-shell.sidebar-collapsed .sidebar-primary-action {
      padding: 4px 8px 8px;
    }
    .studio-shell.sidebar-collapsed .sidebar-primary-capsule {
      justify-content: center;
      padding: 0;
      width: 36px;
      margin: 0 auto;
    }
    .studio-shell.sidebar-collapsed .nav-pills {
      padding: 6px 8px;
      gap: 4px;
    }
    .studio-shell.sidebar-collapsed .nav-pill {
      justify-content: center;
      padding: 9px 0;
    }
    .studio-shell.sidebar-collapsed .sidebar-foot {
      flex-direction: column;
      padding: 8px 6px 10px;
      gap: 6px;
    }
    .studio-shell.sidebar-collapsed .sidebar-foot .sync-pill,
    .studio-shell.sidebar-collapsed .sidebar-foot .sidebar-portal-btn {
      width: 34px;
      padding: 0;
      justify-content: center;
    }

    /* Mobile Top Bar & Slide-Over Drawer (Zero Stacking Over Content on 390px) */
    .studio-mobile-bar {
      display: none;
    }
    .studio-mobile-backdrop {
      display: none;
    }

    /* Centered Top Module Header */
    .studio-main {
      width: 100%;
      max-width: none;
      margin: 0;
      min-width: 0;
      background: #FCFCFB;
      padding: 14px clamp(16px, 2.8vw, 36px) 44px;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .studio-module-header {
      width: 100%;
      max-width: 1160px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 2px 0 18px;
      min-width: 0;
    }
    .studio-module-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 15px;
      border-radius: 999px;
      background: #FFFFFF;
      border: 1px solid #EAEAE5;
      box-shadow: 0 1px 3px rgba(24, 24, 22, 0.03);
      color: #181816;
      font-size: 13.5px;
      font-weight: 640;
      letter-spacing: -0.01em;
    }
    .studio-module-pill-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #181816;
      flex-shrink: 0;
    }

    /* Centered Moderate-Width Containers per View */
    .view-pane {
      width: 100%;
      max-width: 1160px;
      margin: 0 auto;
      display: grid;
      gap: 16px;
      min-width: 0;
    }
    #view-review.view-pane,
    #view-benchmarks.view-pane {
      max-width: 1380px;
    }

    /* Harmonized Warm-Minimal Surface Controls Across All Tabs (Preserving 9:16 Covers & Interactions) */
    .card,
    .top-filter-bar,
    .hero-kpi-card,
    .timeline-jump-bar,
    .xhs-card {
      background: #FFFFFF;
      border: 1px solid #ECECE8;
      box-shadow: 0 1px 3px rgba(24, 24, 22, 0.03);
    }
    .xhs-card:hover {
      border-color: #D5D5CE;
      box-shadow: 0 8px 22px rgba(24, 24, 22, 0.07);
    }
    .xhs-media,
    .xhs-grid.landscape-grid .xhs-media,
    .xhs-card.is-landscape .xhs-media {
      background: #F3F3EF;
    }
    .canvas-bar {
      background: rgba(252, 252, 251, 0.92);
      border: 1px solid #ECECE8;
    }
    .hero-kpi-icon {
      background: #F4F4F0;
      border-color: #E8E8E2;
    }
    .hero-kpi-sub { color: #6E6E68; }
    .hero-kpi-card.is-clickable:hover {
      border-color: #D5D5CE;
      box-shadow: 0 4px 14px rgba(24, 24, 22, 0.05);
    }
    .hero-kpi-card.is-active {
      border-color: #181816;
      background: #FAFAF8;
    }
    .btn {
      border: 1px solid #E3E3DD;
      background: #FFFFFF;
      color: #2B2B28;
    }
    .btn:hover {
      background: #F4F4F0;
      border-color: #D3D3CC;
    }
    .btn-primary {
      border: 1px solid #181816;
      background: #181816;
      color: #FFFFFF;
      box-shadow: 0 1px 3px rgba(24, 24, 22, 0.12);
    }
    .btn-primary:hover {
      background: #2C2C28;
      border-color: #2C2C28;
      filter: none;
    }
    .input, .select, .textarea {
      border: 1px solid #E3E3DD;
      background: #FFFFFF;
    }
    .input:focus, .select:focus, .textarea:focus {
      border-color: #A8A8A0;
      box-shadow: 0 0 0 3px rgba(24, 24, 22, 0.06);
    }
    .filter-chip {
      border: 1px solid #E8E8E2;
      background: #F6F6F3;
      color: #5A5A54;
    }
    .filter-chip:hover {
      border-color: #D4D4CC;
      color: #181816;
      background: #FFFFFF;
    }
    .filter-chip.active {
      background: #181816;
      color: #FFFFFF;
      border-color: #181816;
    }
    .filter-chip.is-new-chip {
      border-color: #DFDFD8;
      background: #F4F4F0;
      color: #181816;
    }
    .filter-chip.is-new-chip.active {
      background: #181816;
      border-color: #181816;
      color: #FFFFFF;
    }
    .filter-chip.is-consumption-chip {
      background: #FFFFFF;
      border-color: #DFDFD8;
      color: #353530;
    }
    .filter-chip.is-consumption-chip:hover {
      background: #F4F4F0;
      border-color: #CECEC6;
    }
    .badge-green {
      background: #F2F7F3;
      color: #166534;
      border-color: #D8EBD9;
    }

    /* === WARM MINIMAL CONSUMPTION DASHBOARD (#view-consumption) === */
    #view-consumption {
      display: grid;
      gap: 18px;
      min-width: 0;
      max-width: 1160px;
      width: 100%;
      overflow-x: clip;
      box-sizing: border-box;
    }
    #view-consumption .cs-wrap {
      display: grid;
      gap: 20px;
      min-width: 0;
      max-width: 100%;
    }
    /* Borderless Hairline Top Control Bar (Eliminates Heavy Nested Box) */
    #view-consumption .cs-topbar {
      background: transparent;
      border: 0;
      border-bottom: 1px solid #ECECE8;
      border-radius: 0;
      padding: 0 0 14px;
      box-shadow: none;
      display: grid;
      gap: 10px;
      min-width: 0;
      max-width: 100%;
    }
    #view-consumption .cs-topbar-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px 14px;
      min-width: 0;
    }
    #view-consumption .cs-title-wrap {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px 12px;
      min-width: 0;
    }
    #view-consumption .cs-title-wrap h2,
    #view-consumption .cs-head h2 {
      margin: 0;
      font-size: 14.5px;
      font-weight: 680;
      color: #181816;
      letter-spacing: -0.01em;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    #view-consumption .cs-meta-inline {
      font-size: 12px;
      color: #7D7D76;
      font-weight: 450;
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    #view-consumption .cs-topbar-right {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px 12px;
      min-width: 0;
      max-width: 100%;
    }
    #view-consumption .cs-bar-legend {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 11.8px;
      font-weight: 520;
      color: #6E6E68;
      min-width: 0;
    }
    #view-consumption .cs-swatch {
      display: inline-block;
      width: 9px;
      height: 9px;
      border-radius: 3px;
    }
    #view-consumption .cs-swatch.is-used { background: #94A3B8; }
    #view-consumption .cs-swatch.is-rem { background: #22C55E; }

    /* Minimal Segmented Pill (Light Gray Track + Crisp White Active) */
    #view-consumption .cs-seg {
      display: inline-flex;
      background: #F1F1ED;
      border: 1px solid #E8E8E2;
      border-radius: 999px;
      padding: 2px;
      gap: 2px;
      max-width: 100%;
    }
    #view-consumption .cs-seg button {
      border: 0;
      background: transparent;
      padding: 4px 11px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 560;
      color: #6E6E68;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
    }
    #view-consumption .cs-seg button:hover { color: #181816; }
    #view-consumption .cs-seg button.is-active {
      background: #FFFFFF;
      color: #181816;
      font-weight: 640;
      box-shadow: 0 1px 2px rgba(24, 24, 22, 0.08);
    }

    /* Category Pills */
    #view-consumption .cs-cat-pills {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      min-width: 0;
    }
    #view-consumption .cs-cat-pill {
      border: 1px solid #E8E8E2;
      background: #FFFFFF;
      color: #5A5A54;
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 12px;
      font-weight: 550;
      cursor: pointer;
      transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
    }
    #view-consumption .cs-cat-pill:hover {
      border-color: #D2D2CA;
      color: #181816;
      background: #F7F7F4;
    }
    #view-consumption .cs-cat-pill.is-active {
      background: #181816;
      border-color: #181816;
      color: #FFFFFF;
      font-weight: 600;
    }

    /* Flat Groups (Zero Card-in-Card Stacking) */
    #view-consumption .cs-groups {
      display: grid;
      gap: 22px;
      min-width: 0;
      max-width: 100%;
    }
    #view-consumption .cs-group-section {
      background: transparent;
      border: 0;
      border-radius: 0;
      padding: 0;
      box-shadow: none;
      min-width: 0;
      max-width: 100%;
    }
    #view-consumption .cs-group-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px 12px;
      margin-bottom: 10px;
      padding-bottom: 8px;
      border-bottom: 1px solid #ECECE8;
      min-width: 0;
    }
    #view-consumption .cs-group-title h3 {
      margin: 0;
      font-size: 13.5px;
      font-weight: 680;
      color: #181816;
      letter-spacing: -0.01em;
    }
    #view-consumption .cs-group-sub {
      font-size: 11.5px;
      color: #8E8E86;
      font-weight: 500;
    }
    #view-consumption .cs-group-summary {
      font-size: 12px;
      font-weight: 580;
      color: #5A5A54;
      font-variant-numeric: tabular-nums;
      min-width: 0;
      max-width: 100%;
      overflow-wrap: anywhere;
    }

    /* Flat Airy Resource Cards (4+4 Wide / 2x2 Standard / 1-Col Mobile) */
    #view-consumption .cs-res-grid {
      display: grid;
      gap: 12px;
      min-width: 0;
      max-width: 100%;
    }
    #view-consumption .cs-res-grid.is-quad {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    #view-consumption .cs-res-grid.is-pair {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    #view-consumption .cs-res-grid.is-single {
      grid-template-columns: minmax(0, 560px);
    }
    #view-consumption .cs-res-card {
      border: 1px solid #EAEAE5;
      border-radius: 14px;
      padding: 14px 15px;
      background: #FFFFFF;
      display: grid;
      gap: 8px;
      min-width: 0;
      max-width: 100%;
      box-shadow: 0 1px 2px rgba(24, 24, 22, 0.02);
      transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
    }
    #view-consumption .cs-res-card.is-top {
      background: #FFFFFF;
      border-color: #DCDCD5;
      box-shadow: 0 2px 6px rgba(24, 24, 22, 0.04);
    }
    #view-consumption .cs-res-card:hover {
      border-color: #CFCFC7;
      box-shadow: 0 4px 14px rgba(24, 24, 22, 0.05);
    }
    #view-consumption .cs-res-name {
      font-size: 13.5px;
      font-weight: 680;
      color: #181816;
    }
    #view-consumption .cs-subtag,
    #view-consumption .cs-subtag.is-video,
    #view-consumption .cs-subtag.is-audio,
    #view-consumption .cs-subtag.is-image_agg {
      font-size: 10.5px;
      font-weight: 560;
      color: #5A5A54;
      background: #F4F4F0;
      border: 1px solid #E8E8E2;
      border-radius: 6px;
      padding: 1px 6px;
    }
    #view-consumption .cs-dot-wrap {
      font-size: 11px;
      font-weight: 520;
      color: #6E6E68;
    }
    #view-consumption .cs-dot {
      width: 6.5px;
      height: 6.5px;
      border-radius: 50%;
      background: #22C55E;
    }
    #view-consumption .cs-dot.is-action_needed { background: #D97706; }
    #view-consumption .cs-res-spec {
      font-size: 11.5px;
      color: #82827B;
    }
    #view-consumption .cs-res-val strong {
      font-size: 21px;
      line-height: 1.15;
      font-weight: 760;
      color: #181816;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.02em;
    }
    #view-consumption .cs-range-badge {
      font-size: 10.8px;
      font-weight: 580;
      color: #6E6E68;
      background: #F4F4F0;
      border-radius: 6px;
      padding: 2px 6px;
    }
    #view-consumption .cs-res-rem {
      font-size: 12px;
      color: #565650;
      font-weight: 520;
    }
    /* Strictly Preserved Grey (#94A3B8) Used + Green (#22C55E) Remaining Dual Bar */
    #view-consumption .cs-dual-bar {
      display: flex;
      width: 100%;
      height: 8px;
      border-radius: 999px;
      background: #EFEFEB;
      overflow: hidden;
    }
    #view-consumption .cs-dual-used {
      display: block;
      height: 100%;
      background: #94A3B8;
      transition: width 0.2s ease;
    }
    #view-consumption .cs-dual-used.has-split {
      box-shadow: inset -1.5px 0 0 #FFFFFF;
    }
    #view-consumption .cs-dual-rem {
      display: block;
      height: 100%;
      background: #22C55E;
      transition: width 0.2s ease;
    }
    #view-consumption .cs-bar-foot .is-used-txt {
      color: #64748B;
      font-weight: 540;
    }
    #view-consumption .cs-bar-foot .is-rem-txt {
      color: #15803D;
      font-weight: 620;
    }

    /* Trend & Details: Clean Single-Layer White Surfaces */
    #view-consumption .cs-panel {
      background: #FFFFFF;
      border: 1px solid #EAEAE5;
      border-radius: 16px;
      padding: 16px 18px;
      box-shadow: 0 1px 3px rgba(24, 24, 22, 0.025);
      min-width: 0;
      max-width: 100%;
    }
    #view-consumption .cs-chart-kpi span { color: #6E6E68; }
    #view-consumption .cs-chart-kpi strong {
      font-size: 17px;
      font-weight: 740;
      color: #181816;
    }
    #view-consumption .cs-chart-box {
      background: #FCFCFB;
      border: 1px solid #F0F0EC;
      border-radius: 12px;
      padding: 10px 8px 6px;
    }
    #view-consumption .cs-zero-strip {
      background: #F7F7F4;
      border: 1px solid #EAEAE4;
      border-radius: 11px;
      padding: 10px 14px;
      color: #353530;
    }
    #view-consumption .cs-zero-badge {
      background: #E8F7EE;
      color: #15803D;
      font-weight: 680;
    }
    #view-consumption .cs-zero-badge.is-missing {
      background: #EFEFEB;
      color: #5A5A54;
    }
    #view-consumption .cs-zero-strip-right {
      color: #181816;
      font-weight: 620;
    }
    #view-consumption .cs-tooltip {
      background: rgba(255, 255, 255, 0.98);
      border: 1px solid #DFDFD8;
      color: #181816;
      box-shadow: 0 6px 18px rgba(24, 24, 22, 0.08);
      padding: 8px 11px;
      line-height: 1.55;
      max-width: min(320px, calc(100% - 24px));
    }
    #view-consumption .cs-tooltip .is-raw-num {
      color: #7D7D76;
      font-size: 11px;
    }
    #view-consumption .cs-tooltip .is-missing-txt {
      color: #B45309;
      font-weight: 600;
    }
    #view-consumption .cs-coverage-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px 12px;
      margin-bottom: 10px;
      padding: 7px 11px;
      border-radius: 10px;
      background: #F8F8F5;
      border: 1px solid #ECECE6;
      font-size: 11.5px;
      color: #5A5A54;
      font-variant-numeric: tabular-nums;
    }
    #view-consumption .cs-cov-dates {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 12px;
    }
    #view-consumption .cs-cov-missing {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      color: #92400E;
    }
    #view-consumption .cs-missing-badge {
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 640;
      background: #FEF3C7;
      border: 1px solid #FDE68A;
      color: #92400E;
      white-space: nowrap;
    }
    #view-consumption .cs-cov-ok {
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 600;
      background: #EDF7F0;
      border: 1px solid #D5ECD9;
      color: #166534;
      white-space: nowrap;
    }
    #view-consumption .cs-raw-sub {
      display: block;
      font-size: 10.5px;
      color: #8E8E86;
      font-weight: 450;
    }
    #view-consumption details.cs-more {
      background: #FFFFFF;
      border: 1px solid #EAEAE5;
      border-radius: 14px;
      padding: 12px 18px;
      box-shadow: 0 1px 2px rgba(24, 24, 22, 0.02);
    }
    #view-consumption details.cs-more > summary {
      color: #464641;
      font-weight: 600;
      font-size: 13px;
    }
    #view-consumption table.cs-table th {
      color: #6E6E68;
      background: #F9F9F7;
      font-weight: 600;
    }
    #view-consumption table.cs-table th,
    #view-consumption table.cs-table td {
      border-bottom: 1px solid #EFEFEA;
    }
    #view-consumption .cs-calc-grid label { color: #6E6E68; }
    #view-consumption .cs-calc-grid input,
    #view-consumption .cs-calc-grid select {
      border: 1px solid #E3E3DD;
      color: #181816;
    }
    #view-consumption .cs-calc-out {
      background: #F7F7F4;
      border: 1px solid #EAEAE4;
      color: #2B2B28;
    }

    /* Search Empty State */
    #view-consumption .cs-empty-filter {
      padding: 22px 18px;
      border: 1px dashed #DFDFD8;
      border-radius: 14px;
      background: #FFFFFF;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 13px;
      color: #6E6E68;
    }

    /* Bottom Floating Rounded Action Bar (Real Quick Filter + Refresh + Export JSON Only — Zero Content Occlusion) */
    #view-consumption .cs-bottom-dock-wrap {
      position: relative;
      bottom: auto;
      z-index: 20;
      width: 100%;
      display: flex;
      justify-content: center;
      pointer-events: auto;
      margin-top: 6px;
    }
    #view-consumption .cs-bottom-dock {
      pointer-events: auto;
      width: min(760px, 100%);
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 9px 7px 14px;
      border-radius: 999px;
      background: #FFFFFF;
      border: 1px solid #E4E4DE;
      box-shadow: 0 6px 24px rgba(24, 24, 22, 0.06), 0 1px 3px rgba(24, 24, 22, 0.04);
      min-width: 0;
    }
    #view-consumption .cs-dock-search-ico {
      width: 16px;
      height: 16px;
      color: #8E8E86;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    #view-consumption .cs-dock-input {
      flex: 1 1 auto;
      min-width: 0;
      border: 0;
      background: transparent;
      color: #181816;
      font-size: 13.2px;
      line-height: 1.4;
      padding: 5px 4px;
      outline: none;
      -webkit-appearance: none;
      appearance: none;
    }
    #view-consumption .cs-dock-input::-webkit-search-cancel-button,
    #view-consumption .cs-dock-input::-webkit-search-decoration {
      -webkit-appearance: none;
      appearance: none;
      display: none;
    }
    #view-consumption .cs-dock-input::placeholder {
      color: #9A9A92;
    }
    #view-consumption .cs-dock-match-pill {
      flex: 0 0 auto;
      font-size: 11px;
      font-weight: 600;
      color: #5A5A54;
      background: #F3F3EF;
      border: 1px solid #E6E6DF;
      border-radius: 999px;
      padding: 2px 8px;
      white-space: nowrap;
    }
    #view-consumption .cs-dock-clear-btn {
      flex: 0 0 auto;
      width: 24px;
      height: 24px;
      border-radius: 999px;
      border: 0;
      background: #F0F0EC;
      color: #5A5A54;
      font-size: 14px;
      line-height: 1;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
    }
    #view-consumption .cs-dock-clear-btn:hover {
      background: #E4E4DE;
      color: #181816;
    }
    #view-consumption .cs-dock-actions {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    #view-consumption .cs-dock-btn {
      height: 32px;
      padding: 0 11px;
      border-radius: 999px;
      border: 1px solid #E5E5DF;
      background: #F8F8F5;
      color: #2F2F2B;
      font-size: 12px;
      font-weight: 560;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
    }
    #view-consumption .cs-dock-btn:hover {
      background: #EFEFEB;
      border-color: #D5D5CE;
      color: #181816;
    }
    #view-consumption .cs-dock-btn.is-primary {
      background: #181816;
      border-color: #181816;
      color: #FFFFFF;
    }
    #view-consumption .cs-dock-btn.is-primary:hover {
      background: #2C2C28;
      border-color: #2C2C28;
    }
    #view-consumption .cs-dock-btn.is-spinning svg {
      animation: csSpin 0.9s linear infinite;
    }
    @keyframes csSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

    /* Responsive Guards: 1280px 2x2, <=980px Drawer, 390px Single Column Zero Overflow */
    @media (max-width: 1399px) {
      #view-consumption .cs-res-grid.is-quad {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 980px) {
      .studio-shell {
        display: block;
        min-height: 100dvh;
      }
      .studio-mobile-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        position: sticky;
        top: 0;
        z-index: 42;
        height: 52px;
        padding: 0 14px;
        background: rgba(252, 252, 251, 0.94);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border-bottom: 1px solid #ECECE8;
      }
      .studio-mobile-menu-btn {
        width: 34px;
        height: 34px;
        border-radius: 9px;
        border: 1px solid #E6E6E0;
        background: #FFFFFF;
        color: #181816;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        flex-shrink: 0;
      }
      .studio-mobile-title {
        font-size: 14px;
        font-weight: 660;
        color: #181816;
        letter-spacing: -0.01em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .studio-mobile-status-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #22C55E;
        box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.16);
        flex-shrink: 0;
      }
      .studio-mobile-backdrop {
        display: block;
        position: fixed;
        inset: 0;
        z-index: 48;
        background: rgba(24, 24, 22, 0.28);
        backdrop-filter: blur(2px);
      }
      .studio-sidebar {
        position: fixed;
        top: 0;
        left: 0;
        bottom: 0;
        width: min(268px, 82vw);
        height: 100dvh;
        z-index: 50;
        border-right: 1px solid #ECECE8;
        border-bottom: 0;
        box-shadow: 0 16px 40px rgba(24, 24, 22, 0.14);
        transform: translateX(-104%);
      }
      .studio-shell.mobile-nav-open .studio-sidebar {
        transform: translateX(0);
      }
      .studio-module-header {
        display: none;
      }
      .studio-main {
        padding: 14px 14px 92px;
      }
    }
    @media (max-width: 639px) {
      .studio-main {
        padding: 12px 12px 88px;
      }
      #view-consumption .cs-panel {
        padding: 13px 13px;
        border-radius: 14px;
      }
      #view-consumption .cs-seg button {
        padding: 4px 8px;
        font-size: 11.5px;
      }
      #view-consumption .cs-res-grid.is-quad,
      #view-consumption .cs-res-grid.is-pair,
      #view-consumption .cs-res-grid.is-single {
        grid-template-columns: minmax(0, 1fr);
      }
      #view-consumption .cs-bottom-dock-wrap {
        bottom: 10px;
      }
      #view-consumption .cs-bottom-dock {
        padding: 6px 7px 6px 11px;
        gap: 6px;
      }
      #view-consumption .cs-dock-btn {
        width: 32px;
        padding: 0;
      }
      #view-consumption .cs-dock-btn .cs-dock-btn-lbl {
        display: none;
      }
    }
`;

export const WARM_MINIMAL_SIDEBAR_AND_MOBILE_HTML = `    <div class="studio-mobile-bar" id="studio-mobile-bar">
      <button type="button" class="studio-mobile-menu-btn" id="mobile-nav-toggle" aria-label="打开导航菜单" aria-expanded="false" aria-controls="studio-sidebar">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>
      </button>
      <span class="studio-mobile-title" id="mobile-module-title">制片与验收</span>
      <span class="studio-mobile-status-dot" title="云端已同步" aria-hidden="true"></span>
    </div>
    <div class="studio-mobile-backdrop" id="studio-mobile-backdrop" hidden></div>

    <aside class="studio-sidebar" id="studio-sidebar" aria-label="工坊导航与筛选">
      <div class="sidebar-brand-bar">
        <div class="brand" title="随手记 · AI 编导工坊">
          <span class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="15" height="15" aria-hidden="true">
              <defs><linearGradient id="ssj-green-g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#4ADE80"/><stop offset="1" stop-color="#16A34A"/></linearGradient></defs>
              <rect x="3" y="17" width="7" height="12" rx="3.5" fill="url(#ssj-green-g)"/>
              <rect x="12.5" y="10" width="7" height="19" rx="3.5" fill="url(#ssj-green-g)"/>
              <rect x="22" y="3" width="7" height="26" rx="3.5" fill="url(#ssj-green-g)"/>
            </svg>
          </span>
          <span class="brand-title">随手记 · AI 编导工坊</span>
        </div>
        <button type="button" class="sidebar-toggle-btn" id="sidebar-collapse-btn" title="折叠 / 展开左侧栏（快捷键 [）" aria-label="折叠或展开左侧栏" aria-expanded="true">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><line x1="9" y1="4" x2="9" y2="20"/></svg>
        </button>
      </div>

      <div class="sidebar-primary-action internal-only">
        <button type="button" class="sidebar-primary-capsule internal-only" id="open-upload-merge-btn" title="上传 / 合并成片入库">
          <span class="sidebar-primary-ico" aria-hidden="true">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </span>
          <span class="btn-lbl">上传 / 合并</span>
        </button>
      </div>

      <nav class="nav-pills" role="tablist" aria-label="工坊主导航">
        <div class="nav-group-label" aria-hidden="true">核心工坊</div>
        <button type="button" class="nav-pill active" data-tab="review" role="tab" aria-selected="true" title="制片与验收">
          <span class="nav-pill-ico" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><polygon points="10 9 15 12 10 15 10 9"/></svg>
          </span>
          <span class="nav-pill-txt">制片与验收</span>
          <span class="nav-new-badge" id="nav-today-new-badge" hidden>今日新片 +0</span>
        </button>
        <button type="button" class="nav-pill nav-pill-consumption" data-tab="consumption" role="tab" aria-selected="false" title="接口消耗看板">
          <span class="nav-pill-ico" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
          </span>
          <span class="nav-pill-txt">接口消耗看板</span>
        </button>

        <div class="nav-group-label" aria-hidden="true">素材与进化</div>
        <button type="button" class="nav-pill" data-tab="benchmarks" role="tab" aria-selected="false" title="爆款素材榜">
          <span class="nav-pill-ico" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
          </span>
          <span class="nav-pill-txt">爆款素材榜</span>
        </button>
        <button type="button" class="nav-pill" data-tab="evolution" role="tab" aria-selected="false" title="AI 编导进化库">
          <span class="nav-pill-ico" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L14.8 8.2L21 11L14.8 13.8L12 20L9.2 13.8L3 11L9.2 8.2L12 2Z"/></svg>
          </span>
          <span class="nav-pill-txt">AI 编导进化库</span>
        </button>

        <div class="nav-group-label" aria-hidden="true">终端协作</div>
        <button type="button" class="nav-pill" data-tab="phone" role="tab" aria-selected="false" title="手机操控">
          <span class="nav-pill-ico" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
          </span>
          <span class="nav-pill-txt">手机操控</span>
        </button>
      </nav>

      <div class="sidebar-foot">
        <button type="button" class="sync-pill" id="sync-status-pill" title="点击立即刷新云端状态">
          <span class="dot" aria-hidden="true"></span>
          <span id="sync-status-text">云端已同步</span>
        </button>
        <a href="/portal" class="sidebar-portal-btn portal-switch-pill" id="sidebar-portal-link" title="前往入口切换页">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
          <span class="btn-lbl">入口切换</span>
        </a>
      </div>
    </aside>`;

export const CENTERED_MODULE_HEADER_HTML = `    <main class="studio-main">
      <header class="studio-module-header" id="studio-module-header" aria-label="当前模块">
        <div class="studio-module-pill" id="studio-module-title-pill">
          <span class="studio-module-pill-dot" aria-hidden="true"></span>
          <span id="studio-module-title-text">制片与验收</span>
        </div>
      </header>`;

export const WARM_MINIMAL_CONSUMPTION_SCRIPT = String.raw`<script>
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  const fmtYi = num => {
    if (num === null || num === undefined) return '数据缺失';
    const n = Number(num);
    if (!Number.isFinite(n)) return '数据缺失';
    if (n === 0) return '0 亿';
    const abs = Math.abs(n), sign = n < 0 ? '-' : '', yi = abs / 1e8;
    let formatted;
    if (yi >= 0.1) formatted = yi.toFixed(2);
    else if (yi >= 0.01) formatted = yi.toFixed(3);
    else if (yi >= 0.001) formatted = yi.toFixed(4);
    else if (yi >= 0.0001) formatted = yi.toFixed(5);
    else if (yi >= 0.000001) { formatted = yi.toFixed(6).replace(/0+$/, '').replace(/\.$/, ''); if (Number(formatted) === 0) formatted = yi.toFixed(6); }
    else { formatted = yi.toFixed(8).replace(/0+$/, '').replace(/\.$/, ''); if (Number(formatted) === 0) formatted = yi.toExponential(2); }
    return sign + formatted + ' 亿';
  };
  const fmtTok = fmtYi;
  const fmtRawTok = v => (v === null || v === undefined) ? '数据缺失' : Math.round(Number(v) || 0).toLocaleString('zh-CN') + ' Tok';
  const round2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const round1 = n => Math.round((Number(n) || 0) * 10) / 10;
  const clampPct = n => { const v = Number(n); return Number.isFinite(v) ? Math.max(0, Math.min(100, round1(v))) : 0; };
  const AG_MONTHLY_USD = ${ANTIGRAVITY_MONTHLY_USD};
  const CX_MONTHLY_USD = ${CODEX_MONTHLY_USD};
  const GROK_MONTHLY_USD = ${SUPERGROK_MONTHLY_USD};
  const SUB_MONTHLY_USD = round2(AG_MONTHLY_USD + CX_MONTHLY_USD + GROK_MONTHLY_USD);
  const MODULE_TITLES = {
    review: '审片',
    consumption: '接口消耗看板',
    benchmarks: '爆款素材榜',
    evolution: 'AI 编导进化库',
    phone: '手机操控'
  };
  const CATEGORIES = [
    { id: 'thinking', label: '思维模型', fullTitle: '思维模型', subtitle: '推理 / 文本 / 代码' },
    { id: 'video', label: '视频模型', fullTitle: '视频模型', subtitle: '视频生成 / 积分' },
    { id: 'audio', label: '音频', fullTitle: '音频', subtitle: '配音 / 音效 / 背景音乐' },
    { id: 'data', label: '数据源', fullTitle: '数据源', subtitle: '素材 / 媒体与社媒数据' }
  ];
  const PROFILES = [
    { id: 'anime_1to1_lite', name: 'anime-1to1-factory（Veo Lite · 5分/镜）', defaultShots: 9, minShots: 6, maxShots: 12, creditsPerShot: 5, deepseekCny: 0.06, ttsCny: 0.3, defaultTts: false },
    { id: 'flow_omni_12', name: 'Flow 最高画质（Omni 1.2 Flash · 72分/镜x3）', defaultShots: 14, minShots: 4, maxShots: 20, creditsPerShot: 72, deepseekCny: 0.06, ttsCny: 0.3, defaultTts: true },
    { id: 'flow_fast_remotion', name: 'Flow 标准流（Veo Fast · 10分/镜）', defaultShots: 9, minShots: 4, maxShots: 15, creditsPerShot: 10, deepseekCny: 0.06, ttsCny: 0.3, defaultTts: true },
    { id: 'code_remotion_zero', name: '纯代码动画（0 Flow 积分）', defaultShots: 0, minShots: 0, maxShots: 0, creditsPerShot: 0, deepseekCny: 0.04, ttsCny: 0.3, defaultTts: true }
  ];

  // Sync centered module header & mobile drawer controls cleanly
  function syncModuleHeader(tab) {
    const title = MODULE_TITLES[tab] || '审片';
    const desktopTitle = document.getElementById('studio-module-title-text');
    const mobileTitle = document.getElementById('mobile-module-title');
    if (desktopTitle) desktopTitle.textContent = title;
    if (mobileTitle) mobileTitle.textContent = title;
  }
  function closeMobileDrawer() {
    const shell = document.getElementById('studio-shell');
    const toggle = document.getElementById('mobile-nav-toggle');
    const backdrop = document.getElementById('studio-mobile-backdrop');
    if (shell) shell.classList.remove('mobile-nav-open');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
    if (backdrop) backdrop.hidden = true;
  }
  function toggleMobileDrawer() {
    const shell = document.getElementById('studio-shell');
    const toggle = document.getElementById('mobile-nav-toggle');
    const backdrop = document.getElementById('studio-mobile-backdrop');
    if (!shell) return;
    const next = !shell.classList.contains('mobile-nav-open');
    shell.classList.toggle('mobile-nav-open', next);
    if (toggle) toggle.setAttribute('aria-expanded', String(next));
    if (backdrop) backdrop.hidden = !next;
  }
  window.__syncWarmModuleHeader = syncModuleHeader;
  window.__closeWarmMobileDrawer = closeMobileDrawer;
  document.getElementById('mobile-nav-toggle')?.addEventListener('click', toggleMobileDrawer);
  document.getElementById('studio-mobile-backdrop')?.addEventListener('click', closeMobileDrawer);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMobileDrawer(); });
  document.addEventListener('click', e => {
    const navBtn = e.target.closest('.nav-pill[data-tab]');
    if (navBtn) {
      syncModuleHeader(navBtn.dataset.tab);
      closeMobileDrawer();
    }
    if (e.target.closest('#quick-consumption-btn')) {
      syncModuleHeader('consumption');
      closeMobileDrawer();
    }
  });

  let data = null;
  let customSnap = null;
  let loading = false;
  let loadFailed = false;
  let rangeDays = 3; // 3 | 7 | 90 | 'all'
  let categoryFilter = 'all';
  let metricTab = 'tokens';
  let searchQuery = '';
  let moreOpen = false;
  let chartRO = null;
  let lastChartWidth = 0;
  let calc = { profileId: 'anime_1to1_lite', shots: 9, includeTts: false, monthlyVideos: 60, usdToCny: 7.3 };

  const rangeFullLabel = r => r === 'all' ? '全部历史' : ('近 ' + r + ' 天');
  const rangeCompactLabel = r => r === 'all' ? '全部历史' : ('近' + r + '天');

  function fmtBeijing(iso) {
    if (!iso) return '同步中';
    const ms = Date.parse(String(iso));
    if (!Number.isFinite(ms)) return String(iso).slice(0, 16).replace('T', ' ');
    const d = new Date(ms + 8 * 3600 * 1000);
    const pad = n => String(n).padStart(2, '0');
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ' +08:00';
  }

  function fmtResetCn(note) {
    const s = String(note || '').trim();
    if (!s) return '重置时间待核';
    if (/Jan\s*8\s*at\s*8:25\s*PM/i.test(s)) return '1月8日 20:25 北京时间重置';
    return s;
  }

  function computeCost() {
    const p = PROFILES.find(x => x.id === calc.profileId) || PROFILES[0];
    const shots = Math.max(p.minShots, Math.min(p.maxShots, Math.round(Number(calc.shots) || 0)));
    const flowCredits = shots * p.creditsPerShot;
    const ttsCny = calc.includeTts ? p.ttsCny : 0;
    const marginalCny = round2(p.deepseekCny + ttsCny);
    const monthly = Math.max(1, Math.round(Number(calc.monthlyVideos) || 60));
    const rate = Number(calc.usdToCny) > 0 ? Number(calc.usdToCny) : 7.3;
    const subAmortizedCny = round2(SUB_MONTHLY_USD / monthly * rate);
    const allInCny = round2(marginalCny + subAmortizedCny);
    return { shots, flowCredits, marginalCny, allInCny, subAmortizedCny, b30Cred: flowCredits * 30, b30Marg: round2(marginalCny * 30) };
  }

  function toNullableNum(v) {
    if (v === null || v === undefined || (typeof v === 'string' && !v.trim())) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function collectNullRanges(pts, key) {
    const ranges = [];
    let start = null, prev = null;
    for (const p of pts) {
      if (p[key] === null) { if (!start) start = p.date; prev = p.date; }
      else if (start) { ranges.push({ start, end: prev }); start = null; prev = null; }
    }
    if (start) ranges.push({ start, end: prev });
    return ranges;
  }

  function sliceSeries(raw, range) {
    const isAll = String(range || '').toLowerCase() === 'all';
    const arr = Array.isArray(raw) ? [...raw].sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).map(p => {
      const agTokens = toNullableNum(p.agTokens);
      const codexTokens = toNullableNum(p.codexTokens);
      const totalTokens = (agTokens === null && codexTokens === null) ? null : (toNullableNum(p.totalTokens) ?? ((agTokens || 0) + (codexTokens || 0)));
      return {
        date: String(p.date || ''),
        agTokens,
        codexTokens,
        totalTokens,
        flowCredits: toNullableNum(p.flowCredits),
        apiCashCny: toNullableNum(p.apiCashCny)
      };
    }) : [];
    const firstActive = arr.find(p => (p.agTokens !== null && p.agTokens > 0) || (p.codexTokens !== null && p.codexTokens > 0) || p.flowCredits > 0 || p.apiCashCny > 0);
    const firstNonMissingIdx = arr.findIndex(p => p.agTokens !== null || p.codexTokens !== null || p.flowCredits !== null || p.apiCashCny !== null);
    const agCovered = arr.filter(p => p.agTokens !== null);
    const cxCovered = arr.filter(p => p.codexTokens !== null);
    const firstAgPos = arr.find(p => p.agTokens !== null && p.agTokens > 0);
    const firstCxPos = arr.find(p => p.codexTokens !== null && p.codexTokens > 0);
    const providerRanges = {
      agStartDate: firstAgPos?.date || agCovered[0]?.date || null,
      agEndDate: agCovered.length ? agCovered[agCovered.length - 1].date : null,
      codexStartDate: firstCxPos?.date || cxCovered[0]?.date || null,
      codexEndDate: cxCovered.length ? cxCovered[cxCovered.length - 1].date : null
    };
    const pts = isAll ? (firstNonMissingIdx >= 0 ? arr.slice(firstNonMissingIdx) : []) : arr.slice(-(Number(range) || 3));
    const totals = pts.reduce((a, p) => {
      if (p.agTokens !== null) a.agTokens += p.agTokens;
      if (p.codexTokens !== null) a.codexTokens += p.codexTokens;
      a.flowCredits += p.flowCredits;
      a.apiCashCny = round2(a.apiCashCny + p.apiCashCny);
      return a;
    }, { agTokens: 0, codexTokens: 0, totalTokens: 0, flowCredits: 0, apiCashCny: 0 });
    totals.totalTokens = totals.agTokens + totals.codexTokens;
    return {
      pts,
      totals,
      providerRanges,
      missing: {
        agMissingDays: pts.filter(p => p.agTokens === null).length,
        codexMissingDays: pts.filter(p => p.codexTokens === null).length,
        bothMissingDays: pts.filter(p => p.totalTokens === null).length,
        agMissingRanges: collectNullRanges(pts, 'agTokens'),
        codexMissingRanges: collectNullRanges(pts, 'codexTokens'),
        bothMissingRanges: collectNullRanges(pts, 'totalTokens')
      },
      dataStartDate: firstActive?.date || arr[0]?.date || ''
    };
  }

  function sortCards(list) {
    return [...list].sort((a, b) => {
      const diff = (Number(b.consumptionScore) || 0) - (Number(a.consumptionScore) || 0);
      if (diff !== 0) return diff;
      return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN');
    });
  }

  function matchCardQuery(card, rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return true;
    const tokens = q.split(/\s+/).filter(Boolean);
    const hay = [card.id, card.name, card.subTag, card.categoryGroup, card.modelSpec, card.statusLabel, card.consumedText, card.remainingText, card.usedBarLabel, card.remBarLabel].filter(Boolean).join(' ').toLowerCase();
    return tokens.every(t => hay.includes(t));
  }

  function matchModelQuery(row, rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return true;
    const tokens = q.split(/\s+/).filter(Boolean);
    const hay = String(row?.model || '').toLowerCase();
    return tokens.every(t => hay.includes(t));
  }

  function windowTotal(sliced, key, fallback = null) {
    if (!sliced.pts.length) return fallback;
    return sliced.pts.some(point => point[key] !== null) ? sliced.totals[key] : null;
  }

  const formatWallet = (value, currency, missing = '余额待核') => value === null ? missing : currency + value.toFixed(2);
  const formatCredits = value => value === null ? '待核' : Math.round(value).toLocaleString('zh-CN');

  function buildCardsAndGroups(d, snap, sliced) {
    const tag = rangeCompactLabel(rangeDays);
    const orca = Array.isArray(snap.orcaReadings) ? snap.orcaReadings : [];
    const agWk = orca.find(r => r.key === 'local|antigravity|default|gemini-weekly');
    const ag5h = orca.find(r => r.key === 'local|antigravity|default|gemini-5h');
    const cxWk = orca.find(r => r.key === 'local|codex|default|weekly');

    const wallets = d.wallets || {};
    const flowLedger = snap.localAssets?.flowBatchLedger || {};
    const flowInitial = toNullableNum(flowLedger.initialBalance ?? flowLedger.flowCreditsBalanceBefore ?? d.flow?.initialBalance);
    const flowSpent = toNullableNum(flowLedger.creditsSpent ?? d.flow?.spent);
    const flowRem = toNullableNum(flowLedger.flowCreditsBalanceAfter ?? d.flow?.remaining);
    const flowUsedPct = flowInitial > 0 && flowSpent !== null ? clampPct((flowSpent / flowInitial) * 100) : null;
    const flowRemPct = flowInitial > 0 && flowRem !== null ? clampPct((flowRem / flowInitial) * 100) : null;

    const agUsedPct = toNullableNum(agWk?.latestValue);
    const agRemPct = agUsedPct === null ? null : round1(100 - agUsedPct);
    const ag5hVal = toNullableNum(ag5h?.latestValue);
    const cxUsedPct = toNullableNum(cxWk?.latestValue);
    const cxRemPct = cxUsedPct === null ? null : round1(100 - cxUsedPct);

    const tokenSuffix = rangeDays === 'all' ? 'All' : rangeDays + 'd';
    const agTok = windowTotal(sliced, 'agTokens', toNullableNum(d.tokens?.['antigravity' + tokenSuffix]));
    const cxTok = windowTotal(sliced, 'codexTokens', toNullableNum(d.tokens?.['codex' + tokenSuffix]));
    const flowWin = windowTotal(sliced, 'flowCredits');
    const dsSpent = windowTotal(sliced, 'apiCashCny');
    const dsBal = toNullableNum(wallets.deepseekCny);
    const dsUsedPct = dsBal !== null && dsSpent !== null && dsBal + dsSpent > 0 ? clampPct((dsSpent / (dsBal + dsSpent)) * 100) : null;
    const dsRemPct = dsUsedPct === null ? null : round1(100 - dsUsedPct);
    const evBal = toNullableNum(wallets.everyinfraUsd);
    const aipiBal = toNullableNum(wallets.aipiCny);
    const resetCn = d.flow?.resetNoteCn || fmtResetCn(flowLedger.creditsResetNote || d.flow?.resetNote);
    const walletUsage = (id, balance, currency) => {
      const resource = Number(d.rangeDays) === rangeDays && Array.isArray(d.resources)
        ? d.resources.find(row => row.id === id)
        : null;
      if (!resource || balance === null || !Number.isFinite(resource.usedPct) || !Number.isFinite(resource.remainingPct)) return {};
      return {
        usedPct: resource.usedPct,
        remainingPct: balance > 0 ? resource.remainingPct : 0,
        usedBarLabel: resource.usedBarLabel,
        remBarLabel: '剩余 ' + formatWallet(balance, currency)
      };
    };
    const providerBalance = (result, fallback) => {
      const available = result?.status === 'available' && Number.isFinite(result.amount)
        && ['USD', 'CNY'].includes(result.currency);
      return {
        status: available ? 'ready' : 'action_needed',
        statusLabel: available ? '已查询' : '余额缺失',
        consumedText: available ? (result.currency === 'USD' ? '$' : '¥') + result.amount.toLocaleString('zh-CN', {
          minimumFractionDigits: 2, maximumFractionDigits: 8
        }) : '余额待核',
        remainingText: available ? '账户钱包 · 官方查询' : (result?.reason || fallback),
        balanceMissing: !available
      };
    };

    const cards = sortCards([
      {
        id: 'res-antigravity', name: 'Antigravity', categoryGroup: 'thinking', subTag: '推理 / 代码',
        modelSpec: 'Gemini 4 Neon / Hydrogen / Carbon', status: 'ready', statusLabel: '正常',
        consumedLabel: tag, consumedText: agTok === null ? '数据缺失' : fmtYi(agTok) + ' Tok', rawTokens: agTok,
        remainingText: '$' + AG_MONTHLY_USD.toFixed(2) + '/月 · Ultra 20x',
        usedPct: agUsedPct, remainingPct: agRemPct,
        usedBarLabel: '周滚动已用 ' + agUsedPct + '%' + (ag5hVal === null ? '' : ' · 5 小时已用 ' + ag5hVal + '%、余 ' + round1(100 - ag5hVal) + '%'),
        remBarLabel: '可用余量 ' + agRemPct + '%',
        barNote: '周限额待核',
        observation: agWk?.observedAt && 'Orca 快照 · ' + fmtBeijing(agWk.observedAt),
        consumptionScore: (agTok / 1e6) + 0.02
      },
      {
        id: 'res-chatgpt-codex', name: 'ChatGPT / Codex', categoryGroup: 'thinking', subTag: '代码 / 推理',
        modelSpec: 'GPT-6.2 / 6.3-Astra', status: 'ready', statusLabel: '正常',
        consumedLabel: tag, consumedText: cxTok === null ? '数据缺失' : fmtYi(cxTok) + ' Tok', rawTokens: cxTok,
        remainingText: '$' + CX_MONTHLY_USD + '/月 · 滚动周限额',
        usedPct: cxUsedPct, remainingPct: cxRemPct,
        usedBarLabel: '周滚动已用 ' + cxUsedPct + '%',
        remBarLabel: '可用余量 ' + cxRemPct + '%',
        barNote: '周限额待核',
        observation: cxWk?.observedAt && 'Orca 快照 · ' + fmtBeijing(cxWk.observedAt),
        consumptionScore: (cxTok / 1e6) + 0.01
      },
      {
        id: 'res-deepseek', name: 'DeepSeek API', categoryGroup: 'thinking', subTag: '剧本 / 文本 API',
        modelSpec: '约 ¥0.06/集 · 按量计费',
        status: d.deepseekConfigured === false ? 'action_needed' : 'ready',
        statusLabel: d.deepseekConfigured === false ? '待配' : '正常',
        consumedLabel: tag, consumedText: formatWallet(dsSpent, '¥', '数据缺失'),
        remainingText: dsBal === null ? '余额待核' : '余 ' + formatWallet(dsBal, '¥'),
        usedPct: dsUsedPct, remainingPct: dsRemPct,
        usedBarLabel: '已用 ' + formatWallet(dsSpent, '¥'),
        remBarLabel: '剩余 ' + formatWallet(dsBal, '¥'),
        consumptionScore: dsSpent * 100 + 0.005
      },
      {
        id: 'res-supergrok', name: 'SuperGrok', categoryGroup: 'thinking', subTag: '搜索 / 推理',
        modelSpec: 'DeepSearch · 不限量订阅', status: 'ready', statusLabel: '正常',
        consumedLabel: '订阅', consumedText: '$' + GROK_MONTHLY_USD + '/月',
        remainingText: '不限量包月',
        consumptionScore: 0.001
      },
      {
        id: 'res-google-flow', name: 'Google Flow', categoryGroup: 'video', subTag: '视频 · 视频直出',
        modelSpec: 'Veo 3.1 / Omni 1.2 Flash · 与 Whisk 共享 25,000 池',
        status: flowLedger.status === 'paused_auth_401' ? 'action_needed' : 'ready',
        statusLabel: flowLedger.status === 'paused_auth_401' ? '需重登' : '正常',
        consumedLabel: tag, consumedText: flowWin === null ? '数据缺失' : formatCredits(flowWin) + ' 积分',
        remainingText: (flowRem === null ? '余额待核' : '剩 ' + formatCredits(flowRem) + ' 积分') + ' · ' + resetCn,
        usedPct: flowUsedPct, remainingPct: flowRemPct,
        usedBarLabel: '已耗 ' + formatCredits(flowSpent) + ' (' + flowUsedPct + '%)',
        remBarLabel: '剩余 ' + formatCredits(flowRem) + ' / ' + formatCredits(flowInitial),
        consumptionScore: (flowWin || flowSpent) * 0.45 + 1
      },
      {
        id: 'res-libtv', name: 'LibTV', categoryGroup: 'video', subTag: '视频生成',
        modelSpec: 'xisha2026 · Seedance 2.5', status: 'ready', statusLabel: 'VIP',
        consumedText: '豪华版 VIP', consumedLabel: '连续包月',
        remainingText: 'VIP 生效中 · 余额待核',
        consumptionScore: 0.2
      },
      {
        id: 'res-chanjing', name: '蝉镜', categoryGroup: 'video', subTag: '数字人',
        modelSpec: '账户蝉豆', status: 'action_needed', statusLabel: '余额缺失',
        consumedText: '余额待核',
        remainingText: '开放平台查询凭据未配置',
        observation: '末次实测 68 蝉豆 · 2026-12-22 20:10',
        balanceMissing: true,
        consumptionScore: 0.1
      },
      {
        id: 'res-everyinfra', name: '万有引擎 EveryInfra', categoryGroup: 'data', subTag: '媒体与社媒',
        modelSpec: '180 RPM · 媒体与社媒接口聚合', status: 'ready', statusLabel: '正常',
        consumedLabel: '钱包余额', consumedText: formatWallet(evBal, '$'),
        remainingText: '美元钱包 · 按量计费',
        ...walletUsage('res-everyinfra', evBal, '$'),
        consumptionScore: 0.1
      },
      {
        id: 'res-aipi', name: 'AIPI / AI 派', categoryGroup: 'data', subTag: '素材接口',
        modelSpec: '个人空间 · 人民币钱包', status: aipiBal === null ? 'action_needed' : 'ready',
        statusLabel: aipiBal === null ? '余额缺失' : '已查询',
        consumedText: formatWallet(aipiBal, '¥'), balanceMissing: aipiBal === null,
        remainingText: aipiBal === null ? '个人空间钱包需登录核对' : '人民币钱包 · 按次计费',
        ...walletUsage('res-aipi', aipiBal, '¥'),
        consumptionScore: 0.2
      },
      {
        id: 'res-tikhub', name: 'TikHub', categoryGroup: 'data', subTag: '社媒数据',
        modelSpec: '备用采集通道',
        ...providerBalance(d.providerBalances?.tikhub, '账户余额来源尚未同步')
      },
      {
        id: 'res-minimax', name: 'MiniMax TTS', categoryGroup: 'audio', subTag: '音频·声音',
        modelSpec: 'speech-2.8-turbo · 按量合成',
        ...providerBalance(d.providerBalances?.minimax, '语音代理只提供合成，账户账单权限未核实'),
        consumptionScore: 0.05
      },
      {
        id: 'res-aigei', name: '爱给开放平台', categoryGroup: 'audio', subTag: '音效 / BGM',
        modelSpec: '音效与背景音乐 API', status: 'action_needed', statusLabel: '余额缺失',
        consumedText: '铜币余额待核', balanceMissing: true,
        remainingText: '爱给账户铜币页需登录核对',
        observation: '检索额度末次快照 186 分 · 2026-12-22'
      }
    ]);

    const rawTotalTok = agTok === null && cxTok === null ? null : (agTok || 0) + (cxTok || 0);
    const summaries = {
      thinking: tag + ' ' + (rawTotalTok === null ? '用量待同步' : fmtYi(rawTotalTok) + ' Tok') + ' · 订阅 $' + SUB_MONTHLY_USD.toFixed(2) + '/月',
      video: flowWin === null ? '' : 'Flow ' + tag + ' ' + formatCredits(flowWin) + ' 积分'
    };

    const categoryGroups = CATEGORIES.map(cat => {
      const items = cards.filter(card => card.categoryGroup === cat.id);
      return { ...cat, summaryText: summaries[cat.id] || '', rawTotalTokens: cat.id === 'thinking' ? rawTotalTok : undefined, items };
    });

    return { cards, categoryGroups, flow: { initialBalance: flowInitial, spent: flowSpent, remaining: flowRem }, wallets: { deepseekCny: dsBal, everyinfraUsd: evBal, aipiCny: aipiBal, totalLiquidCny: toNullableNum(wallets.totalLiquidCny) } };
  }

  function fmtVal(v, tab) {
    if (tab === 'tokens') return fmtYi(v);
    if (tab === 'flow') return Math.round(Number(v) || 0).toLocaleString('zh-CN') + ' 积分';
    return '¥' + (Number(v) || 0).toFixed(2);
  }

  function getSeriesDefs(tab) {
    return tab === 'tokens'
      ? [{ key: 'agTokens', color: '#181816', fill: 'rgba(24,24,22,0.08)' }, { key: 'codexTokens', color: '#64748B', fill: 'rgba(100,116,139,0.12)' }]
      : tab === 'flow'
        ? [{ key: 'flowCredits', color: '#16A34A', fill: 'rgba(34,197,94,0.12)' }]
        : [{ key: 'apiCashCny', color: '#0F766E', fill: 'rgba(15,118,110,0.12)' }];
  }

  function calcSeriesMax(pts, defs) {
    let maxVal = 0;
    for (const p of pts) for (const s of defs) { if (p[s.key] === null || p[s.key] === undefined) continue; const v = Number(p[s.key]) || 0; if (v > maxVal) maxVal = v; }
    return maxVal;
  }

  function fmtSpan(r) { return r.start === r.end ? r.start : (r.start + ' ~ ' + r.end); }

  function renderCoverageBar(sliced, d, snap) {
    if (metricTab !== 'tokens') {
      const key = getSeriesDefs(metricTab)[0].key;
      const missingDays = sliced.pts.filter(point => point[key] === null).length;
      if (!missingDays || !sliced.pts.some(point => point[key] > 0)) return '';
      return '<div class="cs-cov-missing cs-metric-missing"><span class="cs-missing-badge">部分数据缺失</span><span>' + missingDays + ' 天未采集</span></div>';
    }
    const cov = snap.coverage || d.coverage || {};
    const pr = sliced.providerRanges || {};
    const agStart = cov.antigravity?.startDate || pr.agStartDate || '未采集';
    const agEnd = cov.antigravity?.endDate || pr.agEndDate || '';
    const cxStart = cov.codex?.startDate || pr.codexStartDate || '未采集';
    const cxEnd = cov.codex?.endDate || pr.codexEndDate || '';
    const missing = sliced.missing || {};
    const bothRanges = missing.bothMissingRanges || [];
    const agOnlyRanges = (missing.agMissingRanges || []).filter(r => !bothRanges.some(b => b.start === r.start && b.end === r.end));
    const cxOnlyRanges = (missing.codexMissingRanges || []).filter(r => !bothRanges.some(b => b.start === r.start && b.end === r.end));
    const missParts = [];
    if (bothRanges.length) missParts.push('两家未采集：' + bothRanges.map(fmtSpan).join('、'));
    if (agOnlyRanges.length) {
      const agNote = agOnlyRanges.map(r => {
        const s = (bothRanges.length && r.start < (cov.codex?.startDate || '')) ? (cov.codex?.startDate || r.start) : r.start;
        return s <= r.end ? (s + ' ~ ' + r.end) : fmtSpan(r);
      });
      missParts.push('AG 未采集：' + agNote.join('、'));
    }
    if (cxOnlyRanges.length) missParts.push('Codex 未采集：' + cxOnlyRanges.map(fmtSpan).join('、'));
    if (rangeDays === 'all' && cov.preNov5HasRealUsage === false) missParts.push('2026-11-05 前本机无历史日志');

    return '<div class="cs-coverage-bar" id="cs-coverage-bar">' +
      '<div class="cs-cov-dates">' +
        '<span><strong>Antigravity 覆盖：</strong>' + esc(agStart) + (agEnd ? ' ~ ' + esc(agEnd) : '') + '</span>' +
        '<span><strong>Codex 覆盖：</strong>' + esc(cxStart) + (cxEnd ? ' ~ ' + esc(cxEnd) : '') + '</span>' +
      '</div>' +
      (missParts.length
        ? '<div class="cs-cov-missing"><span class="cs-missing-badge">数据缺失 · 未补零</span><span>' + esc(missParts.join('；')) + '</span></div>'
        : (sliced.pts.length ? '<div class="cs-cov-dates"><span class="cs-cov-ok">当前区间双端覆盖完整</span></div>' : '')) +
    '</div>';
  }

  function renderZeroStrip(sliced, viewMeta) {
    const lbl = rangeFullLabel(rangeDays);
    const defs = getSeriesDefs(metricTab);
    const hasObservedValue = sliced.pts.some(point => defs.some(series => point[series.key] !== null));
    if (!hasObservedValue) {
      return '<div class="cs-zero-strip" data-zero-state="no-data"><div class="cs-zero-strip-left"><span class="cs-zero-badge is-missing">暂无采集数据</span><span>' + esc(lbl) + '缺少每日用量记录</span></div></div>';
    }
    if (sliced.pts.some(point => defs.some(series => point[series.key] === null))) {
      return '<div class="cs-zero-strip" data-zero-state="partial"><div class="cs-zero-strip-left"><span class="cs-zero-badge is-missing">部分数据缺失</span><span>' + esc(lbl) + '已采集数据合计为 0</span></div></div>';
    }
    if (metricTab === 'cash') {
      const w = viewMeta.wallets;
      return '<div class="cs-zero-strip" data-zero-state="verified-zero"><div class="cs-zero-strip-left"><span class="cs-zero-badge">已核实真实 ¥0.00</span><span>' + esc(lbl) + '按量 API 现金实耗 ¥0.00</span></div><span class="cs-zero-strip-right">钱包总余额 ' + formatWallet(w.totalLiquidCny, '¥') + '</span></div>';
    }
    if (metricTab === 'flow') {
      const f = viewMeta.flow;
      return '<div class="cs-zero-strip" data-zero-state="verified-zero"><div class="cs-zero-strip-left"><span class="cs-zero-badge">已核实真实 0 积分</span><span>' + esc(lbl) + ' Google Flow 实耗 0 积分</span></div><span class="cs-zero-strip-right">当前剩余 ' + formatCredits(f.remaining) + ' / ' + formatCredits(f.initialBalance) + ' 积分</span></div>';
    }
    return '<div class="cs-zero-strip" data-zero-state="verified-zero"><div class="cs-zero-strip-left"><span class="cs-zero-badge">已核实真实 0 亿 Tok</span><span>' + esc(lbl) + ' Antigravity / Codex 消耗均为 0</span></div></div>';
  }

  function renderIsotropicChart(slotEl, sliced, viewMeta) {
    if (!slotEl) return;
    const pts = sliced.pts;
    const defs = getSeriesDefs(metricTab);
    const maxVal = calcSeriesMax(pts, defs);
    if (maxVal <= 0) {
      slotEl.innerHTML = renderZeroStrip(sliced, viewMeta);
      return;
    }
    const rawW = Math.floor(slotEl.clientWidth || slotEl.parentElement?.clientWidth - 36 || 760);
    const W = Math.max(220, rawW - 18);
    const H = W < 420 ? 168 : 188;
    const padL = W < 420 ? 54 : 68;
    const padR = 16;
    const padT = 18;
    const padB = 26;
    const plotW = Math.max(110, W - padL - padR);
    const plotH = H - padT - padB;
    const safeMax = maxVal * 1.12;
    const xOf = i => pts.length <= 1 ? padL + plotW / 2 : padL + (i / (pts.length - 1)) * plotW;
    const yOf = v => padT + plotH - ((Number(v) || 0) / safeMax) * plotH;
    const yTicks = [0, 0.5, 1].map(f => ({ y: padT + plotH * (1 - f), val: safeMax * f }));
    const maxLabels = W < 420 ? 4 : W < 760 ? 6 : 9;
    const step = Math.max(1, Math.ceil(pts.length / maxLabels));
    const xLabels = pts.map((p, i) => ({ i, date: p.date.slice(5) })).filter((_, idx, arr) => idx === 0 || idx === arr.length - 1 || idx % step === 0);

    let missingBandsSvg = '';
    if (metricTab === 'tokens') {
      const dateToIdx = new Map(pts.map((p, i) => [p.date, i]));
      const drawBand = (span, fill, stroke, label) => {
        const i0 = dateToIdx.get(span.start), i1 = dateToIdx.get(span.end);
        if (i0 === undefined || i1 === undefined) return '';
        const halfStep = pts.length > 1 ? (plotW / (pts.length - 1)) * 0.45 : 8;
        const x1 = Math.max(padL, xOf(i0) - halfStep);
        const x2 = Math.min(W - padR, xOf(i1) + halfStep);
        const bw = Math.max(4, x2 - x1);
        return '<rect x="' + x1.toFixed(1) + '" y="' + padT + '" width="' + bw.toFixed(1) + '" height="' + plotH + '" fill="' + fill + '" stroke="' + stroke + '" stroke-dasharray="3 3" stroke-width="1"/>' +
          (bw >= 54 ? '<text x="' + (x1 + bw / 2).toFixed(1) + '" y="' + (padT + 13) + '" text-anchor="middle" font-size="10" fill="#92400E">' + esc(label) + '</text>' : '');
      };
      for (const sp of (sliced.missing?.bothMissingRanges || [])) {
        missingBandsSvg += drawBand(sp, 'rgba(148,163,184,0.10)', '#CBD5E1', '两家未采集');
      }
      const agOnlyStart = pts.findIndex(p => p.agTokens === null && p.codexTokens !== null);
      if (agOnlyStart >= 0) {
        let agOnlyEnd = agOnlyStart;
        while (agOnlyEnd + 1 < pts.length && pts[agOnlyEnd + 1].agTokens === null && pts[agOnlyEnd + 1].codexTokens !== null) agOnlyEnd++;
        missingBandsSvg += drawBand({ start: pts[agOnlyStart].date, end: pts[agOnlyEnd].date }, 'rgba(217,119,6,0.06)', '#F59E0B', 'AG 未采集（断线不补零）');
      }
    }

    const paths = defs.map(s => {
      const segs = [];
      let cur = [];
      for (let i = 0; i < pts.length; i++) {
        const val = pts[i][s.key];
        if (val === null || val === undefined) { if (cur.length) { segs.push(cur); cur = []; } }
        else cur.push([xOf(i), yOf(val), i]);
      }
      if (cur.length) segs.push(cur);
      const showDots = pts.length <= 14;
      return segs.map(seg => {
        if (seg.length === 1) {
          const [x, y, i] = seg[0];
          return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" fill="#fff" stroke="' + s.color + '" stroke-width="2" data-pt-idx="' + i + '"/>';
        }
        const lineD = seg.map(([x, y], i) => (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
        const areaD = lineD + ' L' + seg[seg.length - 1][0].toFixed(1) + ',' + (padT + plotH).toFixed(1) + ' L' + seg[0][0].toFixed(1) + ',' + (padT + plotH).toFixed(1) + ' Z';
        const dots = showDots ? seg.map(([x, y, i]) => '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.5" fill="#fff" stroke="' + s.color + '" stroke-width="2" data-pt-idx="' + i + '"/>').join('') : '';
        return '<path d="' + areaD + '" fill="' + s.fill + '"/><path d="' + lineD + '" fill="none" stroke="' + s.color + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' + dots;
      }).join('');
    }).join('');

    const hits = pts.map((_, i) => {
      const cx = xOf(i), bw = pts.length <= 1 ? plotW : plotW / (pts.length - 1);
      return '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + padT + '" width="' + bw.toFixed(1) + '" height="' + plotH + '" fill="transparent" data-hover-idx="' + i + '"/>';
    }).join('');

    slotEl.innerHTML = '<div class="cs-chart-box" id="cs-chart-box"><div class="cs-tooltip" id="cs-chart-tip" hidden></div><svg class="cs-chart-svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" style="width:' + W + 'px;height:' + H + 'px;max-width:100%;" role="img" aria-label="资源消耗趋势曲线">' +
      missingBandsSvg +
      yTicks.map(t => '<line x1="' + padL + '" y1="' + t.y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + t.y.toFixed(1) + '" stroke="#EFEFEA" stroke-width="1"/><text x="' + (padL - 8) + '" y="' + (t.y + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="#8E8E86">' + esc(fmtVal(t.val, metricTab)) + '</text>').join('') +
      paths +
      xLabels.map(l => '<text x="' + xOf(l.i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="11" fill="#8E8E86">' + esc(l.date) + '</text>').join('') +
      '<line id="cs-hover-line" x1="0" y1="' + padT + '" x2="0" y2="' + (padT + plotH) + '" stroke="#C8C8C0" stroke-dasharray="3 3" stroke-width="1" hidden/>' +
      hits + '</svg></div>';

    const tip = slotEl.querySelector('#cs-chart-tip');
    const hLine = slotEl.querySelector('#cs-hover-line');
    const showTip = idx => {
      const p = pts[idx];
      if (!p || !tip) return;
      const cx = xOf(idx);
      if (hLine) { hLine.setAttribute('x1', cx.toFixed(1)); hLine.setAttribute('x2', cx.toFixed(1)); hLine.hidden = false; }
      if (cx > padL + plotW * 0.55) { tip.style.left = '12px'; tip.style.right = 'auto'; }
      else { tip.style.right = '12px'; tip.style.left = 'auto'; }
      if (metricTab === 'tokens') {
        const agLine = p.agTokens === null
          ? 'AG：<span class="is-missing-txt">数据缺失（未采集）</span>'
          : 'AG：<strong>' + esc(fmtYi(p.agTokens)) + '</strong> <span class="is-raw-num">(' + esc(fmtRawTok(p.agTokens)) + ')</span>';
        const cxLine = p.codexTokens === null
          ? 'Codex：<span class="is-missing-txt">数据缺失（未采集）</span>'
          : 'Codex：<strong>' + esc(fmtYi(p.codexTokens)) + '</strong> <span class="is-raw-num">(' + esc(fmtRawTok(p.codexTokens)) + ')</span>';
        const daySum = (p.agTokens || 0) + (p.codexTokens || 0);
        const totLine = (p.agTokens === null && p.codexTokens === null)
          ? '当日合计：<span class="is-missing-txt">数据缺失（未补零）</span>'
          : '当日合计：<strong>' + esc(fmtYi(daySum)) + '</strong> <span class="is-raw-num">(' + esc(fmtRawTok(daySum)) + ')</span>' + ((p.agTokens === null || p.codexTokens === null) ? ' <span class="is-raw-num">仅已采集端</span>' : '');
        tip.innerHTML = '<strong>' + esc(p.date) + '</strong><br>' + agLine + '<br>' + cxLine + '<br>' + totLine;
      } else if (metricTab === 'flow') {
        tip.innerHTML = '<strong>' + esc(p.date) + '</strong><br>Flow：' + (p.flowCredits === null ? '数据缺失' : formatCredits(p.flowCredits) + ' 积分');
      } else {
        tip.innerHTML = '<strong>' + esc(p.date) + '</strong><br>现金：' + formatWallet(p.apiCashCny, '¥', '数据缺失');
      }
      tip.hidden = false;
    };
    slotEl.querySelectorAll('[data-hover-idx]').forEach(r => {
      r.addEventListener('mouseenter', () => showTip(Number(r.dataset.hoverIdx)));
      r.addEventListener('click', () => showTip(Number(r.dataset.hoverIdx)));
    });
    slotEl.querySelector('#cs-chart-box')?.addEventListener('mouseleave', () => { if (tip) tip.hidden = true; if (hLine) hLine.hidden = true; });
  }

  function gridClass(n) {
    if (n >= 4) return 'is-quad';
    if (n === 3) return 'is-triple';
    if (n === 2) return 'is-pair';
    return 'is-single';
  }

  function renderCard(r, idx) {
    const usedPct = clampPct(r.usedPct);
    const remPct = clampPct(r.remainingPct);
    const hasBar = Number.isFinite(r.usedPct) && Number.isFinite(r.remainingPct);
    const split = usedPct > 0 && remPct > 0;
    const rawAttr = r.rawTokens !== undefined && r.rawTokens !== null ? (' title="精确原数：' + esc(fmtRawTok(r.rawTokens)) + '" data-raw-tokens="' + esc(r.rawTokens) + '"') : '';
    return '<article class="cs-res-card' + (idx === 0 ? ' is-top' : '') + (r.balanceMissing ? ' is-balance-missing' : '') + '" data-resource-id="' + esc(r.id) + '" data-category="' + esc(r.categoryGroup) + '">' +
      '<div class="cs-res-top"><span class="cs-res-name-wrap"><span class="cs-res-name">' + esc(r.name) + '</span><span class="cs-subtag is-' + esc(r.categoryGroup) + '">' + esc(r.subTag) + '</span></span><span class="cs-dot-wrap"><i class="cs-dot is-' + esc(r.status || 'ready') + '"></i>' + esc(r.statusLabel || '正常') + '</span></div>' +
      (r.modelSpec ? '<div class="cs-res-spec">' + esc(r.modelSpec) + '</div>' : '') +
      '<div class="cs-res-val"><strong' + rawAttr + '>' + esc(r.consumedText) + '</strong>' + (r.consumedLabel ? '<span class="cs-range-badge">' + esc(r.consumedLabel) + '</span>' : '') + '</div>' +
      '<div class="cs-res-rem">' + esc(r.remainingText) + '</div>' +
      (hasBar ? '<div class="cs-dual-bar" role="img" aria-label="已使用 ' + usedPct + '%，剩余 ' + remPct + '%"><span class="cs-dual-used' + (split ? ' has-split' : '') + '" style="width:' + usedPct + '%"></span><span class="cs-dual-rem" style="width:' + remPct + '%"></span></div>' +
      '<div class="cs-bar-foot"><span class="is-used-txt">' + esc(r.usedBarLabel) + '</span><span class="is-rem-txt">' + esc(r.remBarLabel) + '</span></div>' : (r.barNote ? '<div class="cs-card-note">' + esc(r.barNote) + '</div>' : '')) +
      (r.observation ? '<div class="cs-card-note">' + esc(r.observation) + '</div>' : '') +
    '</article>';
  }

  function exportJsonNow() {
    const blob = new Blob([JSON.stringify({ format: 'suishouji-consumption-ledger-v4', exportedAt: new Date().toISOString(), rangeDays, searchQuery, data, calc: computeCost() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'consumption-ledger-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function buildResourcesHtml(visibleGroups) {
    const q = String(searchQuery || '').trim();
    const filteredGroups = visibleGroups.map(g => ({ ...g, items: g.items.filter(c => matchCardQuery(c, q)) })).filter(g => g.items.length > 0);
    const matchedCardsCount = filteredGroups.reduce((sum, g) => sum + g.items.length, 0);
    if (!filteredGroups.length) {
      return {
        matchedCardsCount: 0,
        html: '<div class="cs-empty-filter"><span>未找到匹配「<strong>' + esc(q) + '</strong>」的资源卡（模型明细已同步筛选，可展开下方「其他工具」查看）。</span><button type="button" class="btn btn-xs" id="cs-clear-empty-search">清空筛选</button></div>'
      };
    }
    return {
      matchedCardsCount,
      html: filteredGroups.map(g => {
        const sumTitle = g.rawTotalTokens !== undefined ? (' title="精确原数合计：' + esc(fmtRawTok(g.rawTotalTokens)) + '"') : '';
        return '<section class="cs-group-section" data-group-id="' + esc(g.id) + '">' +
          '<div class="cs-group-head"><div class="cs-group-title"><h3>' + esc(g.fullTitle) + '</h3><span class="cs-group-sub">' + esc(g.subtitle) + '</span></div>' + (g.summaryText ? '<span class="cs-group-summary"' + sumTitle + '>' + esc(g.summaryText) + '</span>' : '') + '</div>' +
          '<div class="cs-res-grid ' + gridClass(g.items.length) + '">' + g.items.map((r, idx) => renderCard(r, idx)).join('') + '</div>' +
        '</section>';
      }).join('')
    };
  }

  function buildModelTablesHtml(agModels, cxModels) {
    const q = String(searchQuery || '').trim();
    const agFiltered = agModels.filter(m => matchModelQuery(m, q));
    const cxFiltered = cxModels.filter(m => matchModelQuery(m, q));
    return {
      matchedModelsCount: agFiltered.length + cxFiltered.length,
      html:
        '<div class="cs-table-wrap"><table class="cs-table"><thead><tr><th>Antigravity 模型</th><th class="num">调用</th><th class="num">总 Token（亿）</th></tr></thead><tbody>' +
          (agFiltered.slice(0, 8).map(m => '<tr><td><code>' + esc(m.model) + '</code></td><td class="num">' + (m.calls || 0).toLocaleString('zh-CN') + '</td><td class="num" title="精确原数：' + esc(fmtRawTok(m.total)) + '"><strong>' + esc(fmtYi(m.total)) + '</strong><span class="cs-raw-sub">' + Number(m.total || 0).toLocaleString('zh-CN') + '</span></td></tr>').join('') || '<tr><td colspan="3">无匹配模型</td></tr>') +
        '</tbody></table></div>' +
        '<div class="cs-table-wrap"><table class="cs-table"><thead><tr><th>Codex 模型</th><th class="num">轮次</th><th class="num">总 Token（亿）</th></tr></thead><tbody>' +
          (cxFiltered.slice(0, 8).map(m => '<tr><td><code>' + esc(m.model) + '</code></td><td class="num">' + (m.turns || 0).toLocaleString('zh-CN') + '</td><td class="num" title="精确原数：' + esc(fmtRawTok(m.total)) + '"><strong>' + esc(fmtYi(m.total)) + '</strong><span class="cs-raw-sub">' + Number(m.total || 0).toLocaleString('zh-CN') + '</span></td></tr>').join('') || '<tr><td colspan="3">无匹配模型</td></tr>') +
        '</tbody></table></div>'
    };
  }

  async function load(force) {
    if (loading || (data && !force)) return;
    loading = true;
    loadFailed = false;
    render();
    try {
      const r = await fetch('/api/consumption/summary', { cache: 'no-store' });
      if (!r.ok) throw new Error('消耗同步失败');
      const next = await r.json();
      if (!next?.ok) throw new Error('消耗数据不可用');
      data = next;
    } catch {
      loadFailed = true;
    }
    loading = false;
    render();
  }

  function updateSearchMatchesInPlace() {
    const root = document.getElementById('view-consumption');
    if (!root) return;
    const d = data || {};
    const snap = customSnap || d.snapshot || {};
    const dailySeries = Array.isArray(snap.dailySeries) ? snap.dailySeries : (Array.isArray(d.dailySeries) ? d.dailySeries : []);
    const sliced = sliceSeries(dailySeries, rangeDays);
    const viewMeta = buildCardsAndGroups(d, snap, sliced);
    const visibleGroups = viewMeta.categoryGroups.filter(g => categoryFilter === 'all' || g.id === categoryFilter);
    const agModels = snap.modelBreakdown?.antigravity?.models || d.tokens?.modelBreakdown?.antigravity?.models || [];
    const cxModels = snap.modelBreakdown?.chatgpt?.models || d.tokens?.modelBreakdown?.chatgpt?.models || [];

    const resOut = buildResourcesHtml(visibleGroups);
    const modOut = buildModelTablesHtml(agModels, cxModels);
    const resEl = root.querySelector('#cs-sec-resources');
    const modEl = root.querySelector('#cs-model-tables');
    if (resEl) resEl.innerHTML = resOut.html;
    if (modEl) modEl.innerHTML = modOut.html;

    const q = String(searchQuery || '').trim();
    const badge = root.querySelector('#cs-search-badge');
    const clearBtn = root.querySelector('#cs-search-clear');
    if (badge) {
      badge.hidden = !q;
      badge.textContent = resOut.matchedCardsCount + ' 卡 · ' + modOut.matchedModelsCount + ' 模型';
    }
    if (clearBtn) clearBtn.hidden = !q;
    root.querySelector('#cs-clear-empty-search')?.addEventListener('click', () => {
      searchQuery = '';
      const inp = root.querySelector('#cs-quick-search');
      if (inp) { inp.value = ''; inp.focus(); }
      updateSearchMatchesInPlace();
    });
  }

  function render() {
    const root = document.getElementById('view-consumption');
    if (!root) return;
    const activeWasSearch = document.activeElement && document.activeElement.id === 'cs-quick-search';
    const selStart = activeWasSearch ? document.activeElement.selectionStart : null;
    const selEnd = activeWasSearch ? document.activeElement.selectionEnd : null;

    const d = data || {};
    const snap = customSnap || d.snapshot || {};
    const dailySeries = Array.isArray(snap.dailySeries) ? snap.dailySeries : (Array.isArray(d.dailySeries) ? d.dailySeries : []);
    const sliced = sliceSeries(dailySeries, rangeDays);
    const viewMeta = buildCardsAndGroups(d, snap, sliced);
    const visibleGroups = viewMeta.categoryGroups.filter(g => categoryFilter === 'all' || g.id === categoryFilter);
    const c = computeCost();
    const agModels = snap.modelBreakdown?.antigravity?.models || d.tokens?.modelBreakdown?.antigravity?.models || [];
    const cxModels = snap.modelBreakdown?.chatgpt?.models || d.tokens?.modelBreakdown?.chatgpt?.models || [];
    const bjtTime = d.generatedAtBeijing || fmtBeijing(d.generatedAt);
    const syncInfo = loadFailed ? (data ? '刷新失败 · 上次更新 ' + bjtTime : '同步失败 · 可在底部重试') :
      (data ? (d.usageSnapshotStatus?.stale ? '快照陈旧 · 上次有效更新 ' : '更新 ') + bjtTime : '同步中');
    const trendHasData = sliced.pts.length > 0 && calcSeriesMax(sliced.pts, getSeriesDefs(metricTab)) > 0;
    const resOut = buildResourcesHtml(visibleGroups);
    const modOut = buildModelTablesHtml(agModels, cxModels);
    const trimmedQ = String(searchQuery || '').trim();
    const fullLbl = rangeFullLabel(rangeDays);

    const kpiHtml = metricTab === 'tokens'
      ? '<div class="cs-chart-kpi" title="精确原数：' + esc(fmtRawTok(sliced.totals.agTokens)) + '"><span><i class="cs-legend-dot" style="background:#181816"></i>Antigravity</span><strong data-raw-tokens="' + esc(sliced.totals.agTokens) + '">' + esc(fmtYi(sliced.totals.agTokens)) + '</strong></div>' +
        '<div class="cs-chart-kpi" title="精确原数：' + esc(fmtRawTok(sliced.totals.codexTokens)) + '"><span><i class="cs-legend-dot" style="background:#64748B"></i>Codex</span><strong data-raw-tokens="' + esc(sliced.totals.codexTokens) + '">' + esc(fmtYi(sliced.totals.codexTokens)) + '</strong></div>' +
        '<div class="cs-chart-kpi" title="精确原数合计：' + esc(fmtRawTok(sliced.totals.totalTokens)) + '"><span>' + esc(fullLbl) + '合计</span><strong data-raw-tokens="' + esc(sliced.totals.totalTokens) + '">' + esc(fmtYi(sliced.totals.totalTokens)) + '</strong></div>'
      : metricTab === 'flow'
        ? '<div class="cs-chart-kpi"><span><i class="cs-legend-dot" style="background:#16A34A"></i>' + esc(fullLbl) + ' Flow 实耗</span><strong>' + sliced.totals.flowCredits.toLocaleString('zh-CN') + ' 积分</strong></div>' +
          '<div class="cs-chart-kpi"><span>当前剩余</span><strong>' + formatCredits(viewMeta.flow.remaining) + ' / ' + formatCredits(viewMeta.flow.initialBalance) + '</strong></div>'
        : '<div class="cs-chart-kpi"><span><i class="cs-legend-dot" style="background:#0F766E"></i>' + esc(fullLbl) + ' API 现金</span><strong>¥' + sliced.totals.apiCashCny.toFixed(2) + '</strong></div>' +
          '<div class="cs-chart-kpi"><span>钱包总余额</span><strong>' + formatWallet(viewMeta.wallets.totalLiquidCny, '¥') + '</strong></div>';

    root.innerHTML =
      '<div class="cs-wrap">' +
        '<section class="cs-topbar" id="cs-sec-topbar" aria-label="接口消耗看板控制栏">' +
          '<div class="cs-topbar-row">' +
            '<div class="cs-title-wrap"><span class="cs-meta-inline">' + esc(fullLbl) + ' · ' + esc(syncInfo) + (d.usageSnapshotSource === 'kv' ? ' · 本机采集快照' : ' · 随版快照') + '</span></div>' +
            '<div class="cs-topbar-right">' +
              '<span class="cs-bar-legend" aria-label="用量图例"><span><i class="cs-swatch is-used"></i>已用</span><span><i class="cs-swatch is-rem"></i>剩余</span></span>' +
              '<div class="cs-seg" role="tablist" aria-label="全局时间范围">' +
                '<button type="button" data-range="3" class="' + (rangeDays === 3 ? 'is-active' : '') + '">近 3 天</button>' +
                '<button type="button" data-range="7" class="' + (rangeDays === 7 ? 'is-active' : '') + '">近 7 天</button>' +
                '<button type="button" data-range="90" class="' + (rangeDays === 90 ? 'is-active' : '') + '">近 90 天</button>' +
                '<button type="button" data-range="all" class="' + (rangeDays === 'all' ? 'is-active' : '') + '">全部历史</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="cs-cat-pills" role="group" aria-label="服务分类">' +
            '<button type="button" class="cs-cat-pill' + (categoryFilter === 'all' ? ' is-active' : '') + '" aria-pressed="' + (categoryFilter === 'all') + '" data-cat="all">全部</button>' +
            CATEGORIES.map(cat => '<button type="button" class="cs-cat-pill' + (categoryFilter === cat.id ? ' is-active' : '') + '" aria-pressed="' + (categoryFilter === cat.id) + '" data-cat="' + esc(cat.id) + '">' + esc(cat.label) + '</button>').join('') +
          '</div>' +
        '</section>' +
        '<div class="cs-groups" id="cs-sec-resources">' + resOut.html + '</div>' +
        '<section class="cs-panel" id="cs-sec-trend">' +
          '<div class="cs-head' + (trendHasData ? '' : ' is-compact') + '"><h2>用量曲线 <span class="cs-meta-inline">' + esc(fullLbl) + '</span></h2><div class="cs-controls">' +
            '<div class="cs-seg" role="tablist" aria-label="曲线指标"><button type="button" data-metric="tokens" class="' + (metricTab === 'tokens' ? 'is-active' : '') + '">Token</button><button type="button" data-metric="flow" class="' + (metricTab === 'flow' ? 'is-active' : '') + '">Flow 积分</button><button type="button" data-metric="cash" class="' + (metricTab === 'cash' ? 'is-active' : '') + '">API 现金</button></div>' +
          '</div></div>' +
          (trendHasData ? ('<div class="cs-chart-kpis">' + kpiHtml + (metricTab === 'tokens' && sliced.dataStartDate ? '<span class="cs-meta-inline" style="margin-left:auto;">全量起算 ' + esc(sliced.dataStartDate) + ' · 单位：亿 Token</span>' : '') + '</div>') : '') +
          renderCoverageBar(sliced, d, snap) +
          '<div id="cs-chart-slot"></div>' +
        '</section>' +
        '<details class="cs-more" id="cs-sec-other"' + (moreOpen ? ' open' : '') + '>' +
          '<summary><span>其他工具（模型明细 · 单集核算 · 导出/刷新）</span><span class="cs-meta-inline">' + (moreOpen ? '收起 ▲' : '展开 ▼') + '</span></summary>' +
          '<div class="cs-more-body">' +
            '<div class="cs-tools-bar">' +
              '<button type="button" class="btn btn-sm" id="cs-refresh-btn">' + (loading ? '同步中…' : '刷新') + '</button>' +
              '<button type="button" class="btn btn-primary btn-sm" id="cs-export-btn">导出 JSON</button>' +
              '<label class="btn btn-sm" style="cursor:pointer;">导入快照<input type="file" id="cs-import-file" accept="application/json,.json" hidden></label>' +
            '</div>' +
            '<div class="cs-split-2" id="cs-model-tables">' + modOut.html + '</div>' +
            '<div class="cs-calc-grid">' +
              '<label>模式<select id="cs-prof">' + PROFILES.map(p => '<option value="' + esc(p.id) + '"' + (p.id === calc.profileId ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' +
              '<label>镜头数<input type="number" id="cs-shots" min="0" max="30" value="' + c.shots + '"></label>' +
              '<label>月产量<input type="number" id="cs-monthly" min="1" max="500" value="' + calc.monthlyVideos + '"></label>' +
              '<label>汇率<input type="number" id="cs-rate" min="1" max="20" step="0.1" value="' + calc.usdToCny + '"></label>' +
              '<label style="display:flex;align-items:center;gap:6px;padding-bottom:6px;"><input type="checkbox" id="cs-tts" style="width:auto;"' + (calc.includeTts ? ' checked' : '') + '> 中文配音 (+¥0.30)</label>' +
            '</div>' +
            '<div class="cs-calc-out"><span>单集 Flow <strong>' + c.flowCredits + ' 积分</strong></span><span>单集边际现金 <strong>¥' + c.marginalCny.toFixed(2) + '</strong></span><span>思维模型订阅 <strong>$' + SUB_MONTHLY_USD.toFixed(2) + '/月</strong></span><span>单集订阅摊销 <strong>¥' + c.subAmortizedCny.toFixed(2) + '</strong></span><span>单集合计 <strong>¥' + c.allInCny.toFixed(2) + '</strong></span><span>30 集边际用量 <strong>' + c.b30Cred + ' 积分 + ¥' + c.b30Marg.toFixed(2) + '</strong></span></div>' +
          '</div>' +
        '</details>' +
        '<div class="cs-bottom-dock-wrap" aria-label="快捷筛选与操作栏">' +
          '<div class="cs-bottom-dock" id="cs-bottom-dock">' +
            '<span class="cs-dock-search-ico" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg></span>' +
            '<input type="search" class="cs-dock-input" id="cs-quick-search" value="' + esc(searchQuery) + '" placeholder="快速筛选资源卡或模型明细（如 Flow、Gemini、Codex、DeepSeek）..." aria-label="快速筛选资源卡或模型明细">' +
            '<span class="cs-dock-match-pill" id="cs-search-badge"' + (trimmedQ ? '' : ' hidden') + '>' + resOut.matchedCardsCount + ' 卡 · ' + modOut.matchedModelsCount + ' 模型</span>' +
            '<button type="button" class="cs-dock-clear-btn" id="cs-search-clear" title="清空筛选" aria-label="清空筛选"' + (trimmedQ ? '' : ' hidden') + '>×</button>' +
            '<div class="cs-dock-actions">' +
              '<button type="button" class="cs-dock-btn' + (loading ? ' is-spinning' : '') + '" id="cs-dock-refresh" title="刷新消耗数据" aria-label="刷新数据">' +
                '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>' +
                '<span class="cs-dock-btn-lbl">' + (loading ? '同步中' : '刷新') + '</span>' +
              '</button>' +
              '<button type="button" class="cs-dock-btn is-primary" id="cs-dock-export" title="导出消耗账本 JSON" aria-label="导出 JSON">' +
                '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' +
                '<span class="cs-dock-btn-lbl">导出 JSON</span>' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const slotEl = root.querySelector('#cs-chart-slot');
    renderIsotropicChart(slotEl, sliced, viewMeta);
    if (chartRO) { chartRO.disconnect(); chartRO = null; }
    if (typeof ResizeObserver === 'function' && slotEl) {
      lastChartWidth = Math.floor(slotEl.clientWidth || 0);
      chartRO = new ResizeObserver(() => {
        const w = Math.floor(slotEl.clientWidth || 0);
        if (w > 100 && Math.abs(w - lastChartWidth) >= 4) {
          lastChartWidth = w;
          renderIsotropicChart(slotEl, sliced, viewMeta);
        }
      });
      chartRO.observe(slotEl);
    }

    root.querySelectorAll('[data-range]').forEach(b => b.addEventListener('click', () => { rangeDays = b.dataset.range === 'all' ? 'all' : (Number(b.dataset.range) || 3); render(); }));
    root.querySelectorAll('[data-cat]').forEach(b => b.addEventListener('click', () => {
      categoryFilter = b.dataset.cat || 'all';
      render();
      root.querySelector('[data-cat="' + categoryFilter + '"]')?.focus({ preventScroll: true });
    }));
    root.querySelectorAll('[data-metric]').forEach(b => b.addEventListener('click', () => { metricTab = b.dataset.metric || 'tokens'; render(); }));
    root.querySelector('#cs-sec-other')?.addEventListener('toggle', e => { moreOpen = Boolean(e.currentTarget.open); });
    root.querySelector('#cs-refresh-btn')?.addEventListener('click', () => load(true));
    root.querySelector('#cs-dock-refresh')?.addEventListener('click', () => load(true));
    root.querySelector('#cs-export-btn')?.addEventListener('click', exportJsonNow);
    root.querySelector('#cs-dock-export')?.addEventListener('click', exportJsonNow);

    const searchInp = root.querySelector('#cs-quick-search');
    if (searchInp) {
      searchInp.addEventListener('input', e => {
        searchQuery = e.target.value;
        updateSearchMatchesInPlace();
      });
      if (activeWasSearch) {
        searchInp.focus();
        if (selStart != null && selEnd != null) {
          try { searchInp.setSelectionRange(selStart, selEnd); } catch {}
        }
      }
    }
    root.querySelector('#cs-search-clear')?.addEventListener('click', () => {
      searchQuery = '';
      if (searchInp) { searchInp.value = ''; searchInp.focus(); }
      updateSearchMatchesInPlace();
    });
    root.querySelector('#cs-clear-empty-search')?.addEventListener('click', () => {
      searchQuery = '';
      if (searchInp) { searchInp.value = ''; searchInp.focus(); }
      updateSearchMatchesInPlace();
    });

    root.querySelector('#cs-prof')?.addEventListener('change', e => { const p = PROFILES.find(x => x.id === e.target.value) || PROFILES[0]; calc.profileId = p.id; calc.shots = p.defaultShots; calc.includeTts = p.defaultTts; render(); });
    root.querySelector('#cs-shots')?.addEventListener('change', e => { calc.shots = Number(e.target.value) || 0; render(); });
    root.querySelector('#cs-monthly')?.addEventListener('change', e => { calc.monthlyVideos = Math.max(1, Number(e.target.value) || 60); render(); });
    root.querySelector('#cs-rate')?.addEventListener('change', e => { const v = Number(e.target.value); if (v > 0) calc.usdToCny = v; render(); });
    root.querySelector('#cs-tts')?.addEventListener('change', e => { calc.includeTts = e.target.checked; render(); });
    root.querySelector('#cs-import-file')?.addEventListener('change', async e => {
      const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
      try { const p = JSON.parse(await f.text()); if (p?.format !== 'ai-usage-snapshot-v1') throw new Error(); customSnap = p; render(); } catch { alert('无效快照 JSON'); }
    });
  }

  window.__renderConsumptionDashboard = () => { if (!data) load(false); else render(); };
  document.addEventListener('click', e => {
    if (e.target.closest('#quick-consumption-btn')) {
      const nav = document.querySelector('.nav-pill[data-tab="consumption"]');
      if (nav) nav.click();
    }
  });
  const activeTab = document.querySelector('.nav-pill.active')?.dataset.tab;
  if (MODULE_TITLES[activeTab]) syncModuleHeader(activeTab);
  if (activeTab === 'consumption') window.__renderConsumptionDashboard();
})();
</script>`;

export const CONSUMPTION_YI_HISTORY_CSS_V207 = `
    /* === CONSUMPTION YI & HISTORY v207 === */
    #view-consumption .cs-tooltip {
      padding: 8px 11px;
      line-height: 1.55;
      max-width: min(320px, calc(100% - 24px));
    }
    #view-consumption .cs-tooltip .is-raw-num {
      color: #7D7D76;
      font-size: 11px;
    }
    #view-consumption .cs-tooltip .is-missing-txt {
      color: #B45309;
      font-weight: 600;
    }
    #view-consumption .cs-coverage-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px 12px;
      margin-bottom: 10px;
      padding: 7px 11px;
      border-radius: 10px;
      background: #F8F8F5;
      border: 1px solid #ECECE6;
      font-size: 11.5px;
      color: #5A5A54;
      font-variant-numeric: tabular-nums;
    }
    #view-consumption .cs-cov-dates {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 12px;
    }
    #view-consumption .cs-cov-missing {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      color: #92400E;
    }
    #view-consumption .cs-missing-badge {
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 640;
      background: #FEF3C7;
      border: 1px solid #FDE68A;
      color: #92400E;
      white-space: nowrap;
    }
    #view-consumption .cs-cov-ok {
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 600;
      background: #EDF7F0;
      border: 1px solid #D5ECD9;
      color: #166534;
      white-space: nowrap;
    }
    #view-consumption .cs-raw-sub {
      display: block;
      font-size: 10.5px;
      color: #8E8E86;
      font-weight: 450;
    }
`;

/**
 * Build the live Worker tail block for /api/consumption/summary (v207).
 * Uses the same subscription prices as the studio dashboard and shared ledger.
 */
export function buildLiveWorkerConsumptionTail(snapshot, { includeProviderBalances = false, includeUsageSnapshot = false } = {}) {
  const safeSnapJson = JSON.stringify(snapshot, null, 2);
  return `const __SSJ_CONSUMPTION_SNAPSHOT = ${safeSnapJson};

function __ssjFmtTokCn(num) {
  if (num === null || num === undefined) return '数据缺失';
  const n = Number(num);
  if (!Number.isFinite(n)) return '数据缺失';
  if (n === 0) return '0 亿';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const yi = abs / 1e8;
  let formatted;
  if (yi >= 0.1) formatted = yi.toFixed(2);
  else if (yi >= 0.01) formatted = yi.toFixed(3);
  else if (yi >= 0.001) formatted = yi.toFixed(4);
  else if (yi >= 0.0001) formatted = yi.toFixed(5);
  else if (yi >= 0.000001) {
    formatted = yi.toFixed(6).replace(/0+$/, '').replace(/\\.$/, '');
    if (Number(formatted) === 0) formatted = yi.toFixed(6);
  } else {
    formatted = yi.toFixed(8).replace(/0+$/, '').replace(/\\.$/, '');
    if (Number(formatted) === 0) formatted = yi.toExponential(2);
  }
  return sign + formatted + ' 亿';
}

function __ssjFmtBjt(iso) {
  const ms = Date.parse(String(iso || ''));
  if (!Number.isFinite(ms)) return String(iso || '');
  const d = new Date(ms + 8 * 3600 * 1000);
  const pad = v => String(v).padStart(2, '0');
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ' +08:00';
}

function __ssjSliceTotals(range, snapshot) {
  const arr = Array.isArray(snapshot.dailySeries) ? snapshot.dailySeries : [];
  const isAll = String(range || '').toLowerCase() === 'all';
  let pts;
  if (isAll) {
    const firstIdx = arr.findIndex(p => p.agTokens !== null || p.codexTokens !== null || (Number(p.flowCredits) || 0) > 0 || (Number(p.apiCashCny) || 0) > 0);
    pts = firstIdx >= 0 ? arr.slice(firstIdx) : [];
  } else {
    pts = arr.slice(-(Number(range) || 3));
  }
  const totals = pts.reduce((a, p) => {
    if (p.agTokens !== null && p.agTokens !== undefined) a.agTokens += Number(p.agTokens) || 0;
    if (p.codexTokens !== null && p.codexTokens !== undefined) a.codexTokens += Number(p.codexTokens) || 0;
    a.flowCredits += Number(p.flowCredits) || 0;
    a.apiCashCny = Math.round((a.apiCashCny + (Number(p.apiCashCny) || 0)) * 100) / 100;
    return a;
  }, { agTokens: 0, codexTokens: 0, totalTokens: 0, flowCredits: 0, apiCashCny: 0 });
  totals.totalTokens = totals.agTokens + totals.codexTokens;
  return totals;
}

async function handleConsumptionSummary(request, env, url) {
  const snapshot = ${includeUsageSnapshot ? 'await readStudioUsageSnapshot(env, __SSJ_CONSUMPTION_SNAPSHOT)' : '__SSJ_CONSUMPTION_SNAPSHOT'};
  let videosCount = 0, videosBytes = 0;
  try {
    if (typeof useGdriveStore === 'function' && useGdriveStore(env)) {
      const vRes = await loadMergedVideosGdrive(env);
      const list = Array.isArray(vRes?.videos) ? vRes.videos : [];
      videosCount = list.length;
      videosBytes = list.reduce((sum, v) => sum + Number(v.videoSizeBytes || 0), 0);
    }
  } catch {}
  const rangeParam = String(url?.searchParams?.get('rangeDays') || '3').trim().toLowerCase();
  const rangeDays = rangeParam === 'all' ? 'all' : ([3, 7, 90].includes(Number(rangeParam)) ? Number(rangeParam) : 3);
  const tag = rangeDays === 'all' ? '全部历史' : ('近' + rangeDays + '天');
  const s3 = __ssjSliceTotals(3, snapshot);
  const s7 = __ssjSliceTotals(7, snapshot);
  const s30 = __ssjSliceTotals(30, snapshot);
  const s90 = __ssjSliceTotals(90, snapshot);
  const sAll = __ssjSliceTotals('all', snapshot);
  const active = rangeDays === 'all' ? sAll : (rangeDays === 3 ? s3 : (rangeDays === 7 ? s7 : s90));
  const subUsd = ${SUBSCRIPTION_MONTHLY_USD}, everyUsd = 85.39, aipiCny = null, deepseekCny = 362.67;
  const monthlyRaw = Number(url.searchParams.get('monthlyVideos') || 60);
  const monthlyVideos = Number.isFinite(monthlyRaw) && monthlyRaw > 0 ? Math.min(500, Math.max(1, Math.round(monthlyRaw))) : 60;
  const rateRaw = Number(url.searchParams.get('usdToCny') || 7.3);
  const rate = Number.isFinite(rateRaw) && rateRaw > 0 ? rateRaw : 7.3;
  const subAmortizedCny = Math.round(subUsd / monthlyVideos * rate * 100) / 100;
  const unitCost = marginalCny => ({
    flowCredits: 45, marginalCny, subAmortizedCny,
    allInCny: Math.round((marginalCny + subAmortizedCny) * 100) / 100, monthlyVideos
  });
  const flowLedger = snapshot.localAssets?.flowBatchLedger || {};
  const flowInitial = Number(flowLedger.initialBalance || flowLedger.flowCreditsBalanceBefore) || 23714;
  const flowSpent = Number(flowLedger.creditsSpent) || 5280;
  const flowRem = Number.isFinite(Number(flowLedger.flowCreditsBalanceAfter)) ? Number(flowLedger.flowCreditsBalanceAfter) : 18434;
  const flowUsedPct = Math.round((flowSpent / flowInitial) * 1000) / 10;
  const flowRemPct = Math.round((100 - flowUsedPct) * 10) / 10;
  const orca = Array.isArray(snapshot.orcaReadings) ? snapshot.orcaReadings : [];
  const agWk = Number(orca.find(r => r.key === 'local|antigravity|default|gemini-weekly')?.latestValue ?? 24);
  const ag5h = Number(orca.find(r => r.key === 'local|antigravity|default|gemini-5h')?.latestValue ?? 4);
  const cxWk = Number(orca.find(r => r.key === 'local|codex|default|weekly')?.latestValue ?? 2);
  const agRemPct = Math.round((100 - agWk) * 10) / 10;
  const cxRemPct = Math.round((100 - cxWk) * 10) / 10;
  const agProv = (snapshot.providers || []).find(p => p.match === 'antigravity') || {};
  const cxProv = (snapshot.providers || []).find(p => p.match === 'chatgpt') || {};
  const agSessions = Number(agProv.sessions) || 0;
  const cxSessions = Number(cxProv.sessions) || 0;

  const resources = [
    { id: 'res-antigravity', name: 'Antigravity', category: '思维模型', categoryGroup: 'thinking', subTag: '推理 / 代码', modelSpec: 'Gemini 4 Neon / Hydrogen / Carbon', status: 'ready', statusLabel: '正常', consumedLabel: tag, consumedText: __ssjFmtTokCn(active.agTokens) + ' Tok', rawTokens: active.agTokens, remainingText: '$199.99/月 · Ultra 20x', usedPct: agWk, remainingPct: agRemPct, progressPct: agWk, usedBarLabel: '周滚动已用 ' + agWk + '% (5h ' + ag5h + '%)', remBarLabel: '可用余量 ' + agRemPct + '%', consumptionScore: (active.agTokens / 1e6) + 0.02, balanceText: '$199.99/月' },
    { id: 'res-chatgpt-codex', name: 'ChatGPT / Codex', category: '思维模型', categoryGroup: 'thinking', subTag: '代码 / 推理', modelSpec: 'GPT-6.2 / 6.3-Astra', status: 'ready', statusLabel: '正常', consumedLabel: tag, consumedText: __ssjFmtTokCn(active.codexTokens) + ' Tok', rawTokens: active.codexTokens, remainingText: '$${CODEX_MONTHLY_USD}/月 · 滚动周限额', usedPct: cxWk, remainingPct: cxRemPct, progressPct: cxWk, usedBarLabel: '周滚动已用 ' + cxWk + '%', remBarLabel: '可用余量 ' + cxRemPct + '%', consumptionScore: (active.codexTokens / 1e6) + 0.01, balanceText: '$${CODEX_MONTHLY_USD}/月' },
    { id: 'res-deepseek', name: 'DeepSeek API', category: '思维模型', categoryGroup: 'thinking', subTag: '剧本 / 文本 API', modelSpec: '约 ¥0.06/集 · 按量计费', status: 'ready', statusLabel: '正常', consumedLabel: tag, consumedText: '¥' + active.apiCashCny.toFixed(2), remainingText: '余 ¥' + deepseekCny.toFixed(2), usedPct: 0, remainingPct: 100, progressPct: 0, usedBarLabel: '已用 ¥0.00', remBarLabel: '剩余 ¥' + deepseekCny.toFixed(2), consumptionScore: active.apiCashCny * 100 + 0.005, balanceText: '¥' + deepseekCny.toFixed(2) },
    { id: 'res-supergrok', name: 'SuperGrok', category: '思维模型', categoryGroup: 'thinking', subTag: '搜索 / 推理', modelSpec: 'DeepSearch · 不限量订阅', status: 'ready', statusLabel: '正常', consumedLabel: tag, consumedText: '$30/月', remainingText: '不限量订阅 · 满额可用', usedPct: 0, remainingPct: 100, progressPct: 0, usedBarLabel: '不限量包月', remBarLabel: '剩余可用 100%', consumptionScore: 0.001, balanceText: '$30/月' },
    { id: 'res-google-flow', name: 'Google Flow', category: '多模态 · 视频', categoryGroup: 'video', subTag: '视频 · 视频直出', modelSpec: 'Veo 3.1 / Omni 1.2 Flash · 与 Whisk 共享 25,000 池', status: 'ready', statusLabel: '正常', consumedLabel: tag, consumedText: active.flowCredits.toLocaleString('zh-CN') + ' 积分', remainingText: '剩 ' + flowRem.toLocaleString('zh-CN') + ' 积分 · 1月8日 20:25 北京时间重置', usedPct: flowUsedPct, remainingPct: flowRemPct, progressPct: flowUsedPct, usedBarLabel: '已耗 ' + flowSpent.toLocaleString('zh-CN') + ' (' + flowUsedPct + '%)', remBarLabel: '剩余 ' + flowRem.toLocaleString('zh-CN') + ' / ' + flowInitial.toLocaleString('zh-CN'), consumptionScore: (active.flowCredits || flowSpent) * 0.45 + 1, balanceText: '剩 ' + flowRem.toLocaleString('zh-CN') + ' / ' + flowInitial.toLocaleString('zh-CN') },
    { id: 'res-everyinfra', name: '万有引擎 EveryInfra', category: '多模态 · 图像 / 数据聚合', categoryGroup: 'image_agg', subTag: '图像·聚合', modelSpec: '180 RPM · 媒体与社媒接口聚合', status: 'ready', statusLabel: '正常', consumedLabel: tag, consumedText: '$0.00', remainingText: '余 $' + everyUsd.toFixed(2), usedPct: 0, remainingPct: 100, progressPct: 0, usedBarLabel: '已用 $0.00', remBarLabel: '剩余 $' + everyUsd.toFixed(2), consumptionScore: 0.2, balanceText: '$' + everyUsd.toFixed(2) },
    { id: 'res-aipi', name: 'AIPI / AI 派', category: '多模态 · 视频', categoryGroup: 'video', subTag: '视频 · 按次', modelSpec: '个人空间人民币钱包', status: 'action_needed', statusLabel: '余额缺失', consumedText: '余额待核', remainingText: '个人空间钱包需登录核对', balanceText: '余额待核' },
    { id: 'res-minimax', name: 'MiniMax TTS', category: '多模态 · 音频 / 声音', categoryGroup: 'audio', subTag: '音频·声音', modelSpec: 'speech-2.8-turbo · 按量合成', status: 'action_needed', statusLabel: '余额缺失', consumedText: '余额待核', remainingText: '语音代理只提供合成，账户账单权限未核实', balanceText: '余额待核', consumptionScore: 0.05 }
  ].sort((a, b) => (Number(b.consumptionScore) || 0) - (Number(a.consumptionScore) || 0));

  return response({
    ok: true,
    rangeDays,
    generatedAt: snapshot.generatedAt,
    generatedAtBeijing: __ssjFmtBjt(snapshot.generatedAt),
    source: snapshot.source,
    usageSnapshotSource: snapshot === __SSJ_CONSUMPTION_SNAPSHOT ? 'bundled' : 'kv',
${includeUsageSnapshot ? '    usageSnapshotStatus: await describeStudioUsageSnapshot(env, snapshot, __SSJ_CONSUMPTION_SNAPSHOT),\n' : ''}    subscriptionsMonthlyUsd: subUsd,
    subscriptionsMonthlyCny: Math.round(subUsd * rate * 100) / 100,
${includeProviderBalances ? '    providerBalances: await readStudioUsageBalances(request, env),\n' : ''}    wallets: { everyinfraUsd: everyUsd, aipiCny, deepseekCny, totalLiquidCny: null },
    flow: { initialBalance: flowInitial, spent: flowSpent, remaining: flowRem, batchId: flowLedger.batchId || '20261222-suishouji-10-hicreator', resetNote: 'Resets Jan 8 at 8:25 PM', resetNoteCn: '1月8日 20:25 北京时间重置' },
    tokens: {
      antigravity3d: s3.agTokens, antigravity7d: s7.agTokens, antigravity30d: s30.agTokens, antigravity90d: s90.agTokens, antigravityAll: sAll.agTokens, antigravitySessions: agSessions,
      codex3d: s3.codexTokens, codex7d: s7.codexTokens, codex30d: s30.codexTokens, codex90d: s90.codexTokens, codexAll: sAll.codexTokens, codexSessions: cxSessions,
      total3dTokens: s3.totalTokens, total7dTokens: s7.totalTokens, total30dTokens: s30.totalTokens, total90dTokens: s90.totalTokens, totalAllTokens: sAll.totalTokens, totalSessions: agSessions + cxSessions,
      modelBreakdown: snapshot.modelBreakdown
    },
    coverage: snapshot.coverage || null,
    auditMeta: snapshot.auditMeta || null,
    dailyRange: snapshot.dailyRange,
    dailySeries: snapshot.dailySeries,
    unitCosts: {
      animeSilentOrEn: unitCost(0.06),
      animeCnVoice: unitCost(0.36)
    },
    videosHosted: videosCount,
    counts: { videos: videosCount, videosBytes },
    deepseekConfigured: true,
    resources,
    snapshot
  });
}
`;
}

/**
 * Apply the Warm Minimal Shell v204 + Consumption Yi/History v207 patch to studio HTML.
 * Throws if any expected structural anchor is missing so deployment never silently corrupts HTML.
 */
export function patchStudioUnifiedHtml(sourceHtml) {
  let html = String(sourceHtml || '');

  // 1. Append Warm Minimal Shell v204 CSS + v207 coverage/tooltip CSS cleanly right before the first </style>
  const firstStyleClose = html.indexOf('</style>');
  if (firstStyleClose === -1) {
    throw new Error('patchStudioUnifiedHtml: missing </style> anchor');
  }
  if (!html.includes('/* === WARM MINIMAL SHELL v204 === */')) {
    html = html.slice(0, firstStyleClose) + '\n' + WARM_MINIMAL_SHELL_CSS + '\n' + CONSUMPTION_YI_HISTORY_CSS_V207 + '\n  ' + html.slice(firstStyleClose);
  } else if (!html.includes('/* === CONSUMPTION YI & HISTORY v207 === */')) {
    html = html.slice(0, firstStyleClose) + '\n' + CONSUMPTION_YI_HISTORY_CSS_V207 + '\n  ' + html.slice(firstStyleClose);
  }

  // 2. Replace <aside class="studio-sidebar" ...>...</aside> with warm minimal sidebar + mobile bar/drawer
  const asideRe = /<aside class="studio-sidebar" id="studio-sidebar"[\s\S]*?<\/aside>/;
  if (!asideRe.test(html)) {
    throw new Error('patchStudioUnifiedHtml: missing <aside id="studio-sidebar"> anchor');
  }
  if (!html.includes('id="studio-mobile-bar"')) {
    html = html.replace(asideRe, () => WARM_MINIMAL_SIDEBAR_AND_MOBILE_HTML);
  }

  // 3. Inject centered module title header at top of <main class="studio-main">
  const mainAnchor = '<main class="studio-main">';
  if (!html.includes(mainAnchor)) {
    throw new Error('patchStudioUnifiedHtml: missing <main class="studio-main"> anchor');
  }
  if (!html.includes('id="studio-module-header"')) {
    html = html.replace(mainAnchor, () => CENTERED_MODULE_HEADER_HTML);
  }

  // 4. Preserve SVG icon inside #sidebar-collapse-btn when applySidebarState() runs
  const oldCollapseLine = "if (btn) btn.textContent = state.sidebarCollapsed ? '»' : '«';";
  if (html.includes(oldCollapseLine)) {
    html = html.replace(
      oldCollapseLine,
      "if (btn) btn.setAttribute('aria-expanded', String(!state.sidebarCollapsed));"
    );
  }

  // 5. Hook syncModuleHeader into switchTab(tab) so programmatic tab switches (benchmarks/phone/deep links) update header
  const switchAnchor = "if (tab === 'consumption' && window.__renderConsumptionDashboard) { window.__renderConsumptionDashboard(); }";
  if (!html.includes(switchAnchor)) {
    throw new Error('patchStudioUnifiedHtml: missing switchTab consumption hook');
  }
  if (!html.includes('window.__syncWarmModuleHeader')) {
    html = html.replace(
      switchAnchor,
      `if (window.__syncWarmModuleHeader) { window.__syncWarmModuleHeader(tab); }\n        if (window.__closeWarmMobileDrawer) { window.__closeWarmMobileDrawer(); }\n        ${switchAnchor}`
    );
  }

  // 6. Replace the consumption dashboard script block with the v204 warm-minimal script + real bottom quick-filter dock
  const csScriptRe = /<script>\s*\(\(\) => \{\s*const esc = s => String\(s \?\? ''\)[\s\S]*?window\.__renderConsumptionDashboard[\s\S]*?<\/script>/;
  if (!csScriptRe.test(html)) {
    throw new Error('patchStudioUnifiedHtml: missing consumption dashboard <script> block');
  }
  html = html.replace(csScriptRe, () => WARM_MINIMAL_CONSUMPTION_SCRIPT);

  return html;
}
