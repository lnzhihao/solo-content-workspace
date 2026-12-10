(() => {
  const TAB_TITLES = {
    overview: '概览',
    market: 'Skill 与 MCP 市场',
    connect: '接入',
    usage: '用量',
    jobs: '任务中心',
    billing: '账单',
    messages: '消息',
    referral: '推荐计划',
    settings: '设置',
    enterprise: '企业合作',
    support: '支持'
  };

  const VOLUME_PACK_IDS = new Set(['tier_90', 'tier_80', 'tier_70']);
  const CHECK_SVG = '<svg class="ei-check-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

  const state = {
    tab: 'overview',
    billingTierTab: 'standard',
    user: null,
    overview: null,
    catalog: { skills: [], clients: [], packs: [] },
    keys: [],
    jobs: [],
    tickets: [],
    selectedClient: 'codex',
    highlightPack: '',
    lang: (typeof localStorage !== 'undefined' && localStorage.getItem('ssj_lang') === 'en') ? 'en' : 'zh',
    pendingCheckout: false
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = cents => '$' + (Math.max(0, Number(cents) || 0) / 100).toFixed(2);
  const usdPack = cents => {
    const num = Math.max(0, Number(cents) || 0) / 100;
    return Number.isInteger(num) ? '$' + num.toLocaleString() : '$' + num.toFixed(2);
  };

  function showBanner(text, tone = 'ok') {
    const el = document.getElementById('checkout-banner');
    if (!el) return;
    if (!text) { el.hidden = true; el.textContent = ''; return; }
    el.className = `ei-banner ${tone}`;
    el.textContent = text;
    el.hidden = false;
  }

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      credentials: 'include',
      headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
      ...opts
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  function switchTab(next) {
    const target = TAB_TITLES[next] ? next : 'overview';
    state.tab = target;
    document.getElementById('page-title').textContent = TAB_TITLES[target];
    document.querySelectorAll('.ei-view').forEach(sec => {
      sec.hidden = sec.dataset.view !== target;
    });
    document.querySelectorAll('.ei-nav-item[data-tab]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === target);
    });
    document.getElementById('ei-shell')?.classList.remove('nav-open');
    const backdrop = document.getElementById('ei-nav-backdrop');
    if (backdrop) backdrop.hidden = true;
    if (location.hash.slice(1) !== target) {
      history.replaceState(null, '', '#' + target);
    }
    if (target === 'jobs' && state.user) loadJobs();
    if (target === 'support' && state.user) loadTickets();
  }

  function activeApiKeyHint() {
    const stored = (() => { try { return sessionStorage.getItem('ssj_last_key') || ''; } catch { return ''; } })();
    if (stored) return stored;
    return state.keys?.[0]?.key_prefix || 'sk_ssj_YOUR_API_KEY';
  }

  function renderSnippet(clientId) {
    const keyHint = activeApiKeyHint();
    const endpoint = location.origin + '/mcp/video';
    if (clientId === 'codex') {
      return `# Codex CLI 一键接入视频生成引擎\ncodex mcp add suishouji-video --url ${endpoint} --bearer-token-env SSJ_API_KEY\n\n# 设置您的 API Key:\nexport SSJ_API_KEY="${keyHint}"`;
    }
    if (clientId === 'claude_code') {
      return `claude mcp add --transport http suishouji-video ${endpoint} \\\n  --header "Authorization: Bearer ${keyHint}"`;
    }
    if (clientId === 'chatgpt') {
      return `在 ChatGPT Developer Mode -> Connectors 中填写:\nURL: ${endpoint}\nAuth Header: Authorization: Bearer ${keyHint}`;
    }
    if (clientId === 'http_mcp') {
      return `curl -X POST ${endpoint} \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer ${keyHint}" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'`;
    }
    return JSON.stringify({
      mcpServers: {
        'suishouji-video': {
          url: endpoint,
          headers: { Authorization: `Bearer ${keyHint}` }
        }
      }
    }, null, 2);
  }

  function renderOverview() {
    const u = state.user;
    const ov = state.overview;
    const balEl = document.getElementById('sb-balance');
    const discPill = document.getElementById('sb-discount-pill');
    const emailEl = document.getElementById('sb-user-email');
    const authCta = document.getElementById('top-auth-cta');

    const dotEl = document.getElementById('ov-status-dot');
    const titleEl = document.getElementById('ov-status-title');
    const quotaEl = document.getElementById('ov-quota-summary');
    const skillsCount = Number(ov?.skillsCount || (state.catalog.skills || []).length || 6);
    const jSum = ov?.jobsSummary || { total: 0, succeeded: 0, failed: 0 };

    if (u) {
      balEl.textContent = usd(u.balanceCents);
      if (discPill) discPill.textContent = u.discount?.label || '标准价';
      emailEl.textContent = u.email;
      authCta.hidden = true;
      const lowAlert = Number(u.lowBalanceAlertCents || 500);
      const isLow = u.balanceCents < lowAlert;
      if (dotEl) dotEl.className = `ei-dot ${isLow ? 'warn' : 'ok'}`;
      if (titleEl) titleEl.textContent = isLow ? '余额偏低' : '运行正常';
      document.getElementById('ov-status-note').textContent = isLow
        ? `当前余额低于预警阈值 ${usd(lowAlert)}，建议及时充值以免 MCP 调用中断`
        : `当前费率：${u.discount?.label || '标准价'} · 调用失败 0 扣费`;
      if (quotaEl) quotaEl.textContent = `${skillsCount} 项 Skill 就绪 · 成功 ${jSum.succeeded} / 失败 ${jSum.failed}`;
      document.getElementById('ov-monthly-total').textContent = `$${Math.round((u.monthlyTopupCents || 0) / 100).toLocaleString()}`;

      const m = u.monthlyTopupCents || 0;
      document.getElementById('tier-90-pill').textContent = m >= 50000 ? '已解锁 9 折' : `再充 $${Math.ceil((50000 - m) / 100)}`;
      document.getElementById('tier-80-pill').textContent = m >= 100000 ? '已解锁 8 折' : `再充 $${Math.ceil((100000 - m) / 100)}`;
      document.getElementById('tier-70-pill').textContent = m >= 200000 ? '已解锁 7 折' : `再充 $${Math.ceil((200000 - m) / 100)}`;
      document.querySelector('.ei-tier-90')?.classList.toggle('unlocked', m >= 50000);
      document.querySelector('.ei-tier-80')?.classList.toggle('unlocked', m >= 100000);
      document.querySelector('.ei-tier-70')?.classList.toggle('unlocked', m >= 200000);

      if (ov?.referral) {
        document.getElementById('ref-link-input').value = ov.referral.url;
        document.getElementById('ref-count').textContent = String(ov.referral.invitedCount || 0);
        document.getElementById('ref-earned').textContent = usd(ov.referral.earnedCents || 0);
      }
      document.getElementById('set-name').value = u.name || '';
      document.getElementById('set-alert-cents').value = String(u.lowBalanceAlertCents ?? 500);
    } else {
      balEl.textContent = '$0.00';
      if (discPill) discPill.textContent = '标准价';
      emailEl.textContent = '未登录 · 点击登录';
      authCta.hidden = false;
      if (dotEl) dotEl.className = 'ei-dot ok';
      if (titleEl) titleEl.textContent = '就绪';
      if (quotaEl) quotaEl.textContent = `${skillsCount} 项 Skill 就绪 · 登录后查看任务`;
    }

    const featured = (state.catalog.clients || []).filter(c => c.featured);
    document.getElementById('ov-client-grid').innerHTML = featured.map(c => `
      <button type="button" class="ei-client-tile" data-pick-client="${esc(c.id)}">
        <span class="ei-client-badge-ico">${esc(c.name.slice(0, 2))}</span>
        <span>${esc(c.name)}</span>
      </button>
    `).join('');

    const logs = ov?.changelog || [
      { title: '商业控制台上线：邮箱注册即送 $1.00 + Stripe 自动发票与税单', date: '2026-12-10' },
      { title: '1:1 爆款视频 Skill + MCP 全面支持「失败 0 扣费」自动保障', date: '2026-12-10' }
    ];
    const logHtml = logs.map(item => `
      <div class="ei-changelog-item">
        <strong>${esc(item.title)}</strong>
        <span>${esc(item.date)}${item.detail ? ' · ' + esc(item.detail) : ''}</span>
      </div>
    `).join('');
    document.getElementById('ov-changelog-list').innerHTML = logHtml;
    document.getElementById('messages-list').innerHTML = logHtml;
  }

  function renderMarket() {
    const rate = state.user?.discount?.rate || 1.0;
    const grid = document.getElementById('market-grid');
    const select = document.getElementById('pg-skill-select');
    const skills = state.catalog.skills || [];
    grid.innerHTML = skills.map(s => {
      const discounted = Math.max(1, Math.round(s.unitCostCents * rate));
      return `
        <article class="ei-tile-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="ei-tag">${esc(s.kind)} · ${esc(s.category)}</span>
            <span class="ei-badge-ok">失败 0 扣费</span>
          </div>
          <h3 style="margin:2px 0;">${esc(s.name)}</h3>
          <p class="ei-muted" style="margin:0;">${esc(s.summary)}</p>
          <div style="margin-top:auto;display:flex;justify-content:space-between;align-items:center;padding-top:8px;">
            <div>
              <span class="ei-price-big">${usd(discounted)}</span>
              <span class="ei-muted">${esc(s.unitLabel)}</span>
            </div>
            <button type="button" class="ei-btn-black" data-run-skill="${esc(s.code)}">在线试跑 →</button>
          </div>
        </article>
      `;
    }).join('');
    select.innerHTML = skills.map(s => `<option value="${esc(s.code)}">${esc(s.name)} (${usd(s.unitCostCents)})</option>`).join('');
  }

  function renderConnect() {
    const tbody = document.getElementById('keys-tbody');
    if (!state.user) {
      tbody.innerHTML = '<tr><td colspan="5" class="ei-muted">请先 <a href="/login">登录或注册</a> 以管理 API Keys。</td></tr>';
    } else if (!state.keys.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="ei-muted">暂无密钥，点击右上角「新建 API Key」。</td></tr>';
    } else {
      tbody.innerHTML = state.keys.map(k => `
        <tr>
          <td>${esc(k.name)}</td>
          <td><code>${esc(k.key_prefix)}</code></td>
          <td>${k.status === 'active' ? '<span class="ei-badge-ok">启用中</span>' : '<span class="ei-badge-err">已吊销</span>'}</td>
          <td>${esc(k.last_used_at || '尚未使用')}</td>
          <td>${k.status === 'active' ? `<button type="button" class="ei-btn-outline" data-revoke-key="${esc(k.id)}">吊销</button>` : '-'}</td>
        </tr>
      `).join('');
    }

    const tabsEl = document.getElementById('connect-client-tabs');
    tabsEl.innerHTML = (state.catalog.clients || []).map(c => `
      <button type="button" class="ei-pill-btn ${state.selectedClient === c.id ? 'active' : ''}" data-client-tab="${esc(c.id)}">${esc(c.name)}</button>
    `).join('');
    document.getElementById('connect-snippet-box').textContent = renderSnippet(state.selectedClient);
  }

  function renderBillingSummary() {
    const u = state.user;
    const mCents = u?.monthlyTopupCents || 0;
    const balEl = document.getElementById('bill-balance');
    const monEl = document.getElementById('bill-monthly-total');
    const rateEl = document.getElementById('bill-rate-label');
    const nextEl = document.getElementById('bill-tier-next');
    const fillEl = document.getElementById('bill-tier-fill');

    if (balEl) balEl.textContent = u ? usd(u.balanceCents) : '$0.00';
    if (monEl) monEl.textContent = `$${Math.round(mCents / 100).toLocaleString()}`;
    if (rateEl) rateEl.textContent = u?.discount?.label || '标准价';

    const pct = Math.min(100, Math.round((mCents / 200000) * 100));
    if (fillEl) fillEl.style.width = pct + '%';

    if (nextEl) {
      if (mCents >= 200000) nextEl.textContent = '已解锁最高 7 折费率';
      else if (mCents >= 100000) nextEl.textContent = `再充 $${Math.ceil((200000 - mCents) / 100).toLocaleString()} 解锁 7 折`;
      else if (mCents >= 50000) nextEl.textContent = `再充 $${Math.ceil((100000 - mCents) / 100).toLocaleString()} 解锁 8 折`;
      else nextEl.textContent = `再充 $${Math.ceil((50000 - mCents) / 100).toLocaleString()} 解锁 9 折`;
    }

    document.getElementById('ms-90')?.classList.toggle('active', mCents >= 50000);
    document.getElementById('ms-80')?.classList.toggle('active', mCents >= 100000);
    document.getElementById('ms-70')?.classList.toggle('active', mCents >= 200000);
  }

  function renderBillingPacks() {
    const ov = state.overview;
    const allPacks = ov?.packs || state.catalog.packs || [];
    const showVolume = state.billingTierTab === 'volume';
    const packs = allPacks.filter(p => showVolume ? VOLUME_PACK_IDS.has(p.id) : !VOLUME_PACK_IDS.has(p.id));

    document.querySelectorAll('#billing-tier-switch [data-tier-tab]').forEach(btn => {
      const isAct = btn.dataset.tierTab === state.billingTierTab;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });

    document.getElementById('billing-packs-grid').innerHTML = packs.map(p => {
      const isFeatured = p.id === 'pro_monthly' || p.id === 'tier_80';
      const isHighlight = state.highlightPack === p.id;
      const badgeLabel = p.id === 'tier_80' ? '团队推荐 · 8 折' : p.badge;
      const bonusHtml = p.creditCents > p.amountCents
        ? `<span class="ei-pack-bonus">赠 ${usdPack(p.creditCents - p.amountCents)} 算力</span>`
        : '';
      const ctaClass = isFeatured ? 'ei-btn-black ei-pack-cta' : 'ei-btn-outline ei-pack-cta';
      return `
        <article class="ei-tile-card ${isFeatured ? 'featured' : ''} ${isHighlight ? 'highlighted' : ''}">
          <div class="ei-pack-head">
            <span class="ei-tag ${isFeatured ? 'dark' : ''}">${esc(badgeLabel)}</span>
            ${bonusHtml}
          </div>
          <h3 style="margin:0;font-size:16px;font-weight:700;">${esc(p.name)}</h3>
          <div class="ei-pack-price-row">
            <span class="ei-price-big">${usdPack(p.amountCents)}</span>
            <span class="ei-price-unit">${p.mode === 'subscription' ? '/ 月' : '一次性充值'}</span>
          </div>
          <p class="ei-muted" style="margin:0;">${esc(p.summary)}</p>
          <ul class="ei-features">${(p.features || []).map(f => `<li>${CHECK_SVG}<span>${esc(f)}</span></li>`).join('')}</ul>
          <button type="button" class="${ctaClass}" data-checkout-pack="${esc(p.id)}">Stripe 结算 ${usdPack(p.amountCents)} →</button>
        </article>
      `;
    }).join('');
  }

  function renderBillingAndUsage() {
    const ov = state.overview;
    const notice = document.getElementById('stripe-config-notice');
    if (notice) {
      if (ov && !ov.stripeConfigured) {
        notice.hidden = false;
        notice.innerHTML = '<span>在线支付通道正在维护中，如需充值或对公采购，请提交支持工单。</span><button type="button" class="ei-btn-outline ei-btn-sm" data-jump-tab="support">联系开通 / 提交工单</button>';
      } else {
        notice.hidden = true;
        notice.innerHTML = '';
      }
    }

    renderBillingSummary();
    renderBillingPacks();

    const orders = ov?.orders || [];
    document.getElementById('orders-tbody').innerHTML = orders.length ? orders.map(o => {
      const badge = o.status === 'paid' ? '<span class="ei-badge-ok">已支付</span>'
        : (o.status === 'refunded' ? '<span class="ei-badge-warn">已退款</span>'
        : (o.status === 'failed' ? '<span class="ei-badge-err">支付失败</span>' : '<span class="ei-badge-warn">待支付</span>'));
      const invLinks = [
        o.hosted_invoice_url ? `<a href="${esc(o.hosted_invoice_url)}" target="_blank" rel="noopener">在线发票 ↗</a>` : '',
        o.invoice_pdf_url ? `<a href="${esc(o.invoice_pdf_url)}" target="_blank" rel="noopener">PDF ↗</a>` : ''
      ].filter(Boolean).join(' · ') || '-';
      return `<tr>
        <td><code>${esc(o.id)}</code></td>
        <td>${esc(o.pack_id)}</td>
        <td>${usd(o.amount_cents)}${o.tax_cents ? ` + 税 ${usd(o.tax_cents)}` : ''}</td>
        <td>${usd(o.credit_cents)}</td>
        <td>${badge}</td>
        <td>${invLinks}</td>
      </tr>`;
    }).join('') : '<tr><td colspan="6" class="ei-muted">暂无订单记录，选择上方套餐即可完成首笔充值。</td></tr>';

    const usage = ov?.usageLogs || [];
    document.getElementById('usage-tbody').innerHTML = usage.length ? usage.map(u => `
      <tr>
        <td>${esc(u.created_at)}</td>
        <td>${esc(u.tool_name)}</td>
        <td>${usd(u.list_cost_cents)}</td>
        <td>${Math.round(Number(u.discount_rate || 1) * 100)}%</td>
        <td><strong>${usd(u.charged_cents)}</strong></td>
        <td>${u.status === 'succeeded' ? '<span class="ei-badge-ok">成功</span>' : `<span class="ei-badge-warn">失败 · 0 扣费</span>`}</td>
      </tr>
    `).join('') : '<tr><td colspan="6" class="ei-muted">暂无调用记录，前往「Skill 与 MCP 市场」可在线试跑。</td></tr>';

    renderJobs();
    renderTickets();
  }

  function renderJobs() {
    const tbody = document.getElementById('jobs-tbody');
    if (!tbody) return;
    if (!state.user) {
      tbody.innerHTML = '<tr><td colspan="7" class="ei-muted">请先 <a href="/login">登录或注册</a> 查看持久化任务记录。</td></tr>';
      return;
    }
    const jobs = state.jobs || [];
    tbody.innerHTML = jobs.length ? jobs.map(j => `
      <tr>
        <td><code>${esc(j.id)}</code></td>
        <td>${esc(j.tool_name)}</td>
        <td><span class="ei-tag">${esc(j.engine_mode || 'structured-template')}</span></td>
        <td><strong>${usd(j.charged_cents)}</strong></td>
        <td>${j.status === 'succeeded' ? '<span class="ei-badge-ok">成功</span>' : '<span class="ei-badge-warn">失败 · 0 扣费</span>'}</td>
        <td>${esc(j.created_at)}</td>
        <td><button type="button" class="ei-btn-outline" data-inspect-job="${esc(j.id)}">查看详情</button></td>
      </tr>
    `).join('') : '<tr><td colspan="7" class="ei-muted">暂无持久化任务，点击「Skill 与 MCP 市场」试跑或接入 MCP 后自动生成。</td></tr>';
  }

  function renderTickets() {
    const tbody = document.getElementById('tickets-tbody');
    if (!tbody) return;
    if (!state.user) {
      tbody.innerHTML = '<tr><td colspan="6" class="ei-muted">登录后可在线提交支持工单并查看处理进度。</td></tr>';
      return;
    }
    const tickets = state.tickets || [];
    tbody.innerHTML = tickets.length ? tickets.map(t => `
      <tr>
        <td><code>${esc(t.id)}</code></td>
        <td>${esc(t.category)}</td>
        <td>${esc(t.subject)}</td>
        <td>${esc(t.order_id || '-')}</td>
        <td><span class="ei-badge-ok">${esc(t.status)}</span></td>
        <td>${esc(t.created_at)}</td>
      </tr>
    `).join('') : '<tr><td colspan="6" class="ei-muted">暂无提交的工单</td></tr>';
  }

  async function loadJobs() {
    const { ok, data } = await api('/api/commercial/jobs');
    if (ok) {
      state.jobs = data.jobs || [];
      renderJobs();
    }
  }

  async function loadTickets() {
    const { ok, data } = await api('/api/commercial/tickets');
    if (ok) {
      state.tickets = data.tickets || [];
      renderTickets();
    }
  }

  async function startCheckout(packId) {
    if (!state.user) {
      location.href = '/login';
      return;
    }
    if (state.pendingCheckout) return;
    state.pendingCheckout = true;
    try {
      const clientRequestKey = `web_${state.user.id}_${packId}_${Math.floor(Date.now() / 15000)}`;
      const { ok, data } = await api('/api/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({ packId, clientRequestKey })
      });
      if (!ok || !data?.url) {
        const msg = data?.error === 'STRIPE_NOT_CONFIGURED'
          ? '在线支付通道暂未开放，请提交工单或联系商务开通充值。'
          : (data?.message || '无法发起 Stripe 结算');
        showBanner(msg, 'warn');
        switchTab('billing');
        return;
      }
      location.href = data.url;
    } finally {
      state.pendingCheckout = false;
    }
  }

  async function refreshAll() {
    const needCatalog = !(state.catalog?.skills?.length);
    const [ovRes, catRes] = await Promise.all([
      api('/api/billing/overview'),
      needCatalog ? api('/api/market/catalog') : Promise.resolve(null)
    ]);
    if (catRes?.ok) state.catalog = catRes.data;

    if (ovRes.ok) {
      state.overview = ovRes.data;
      state.user = ovRes.data.user || null;
      state.keys = ovRes.data.keys || [];
      state.jobs = ovRes.data.jobs || [];
      state.tickets = ovRes.data.tickets || [];
    } else {
      state.overview = null;
      state.user = null;
      state.keys = [];
      state.jobs = [];
      state.tickets = [];
    }

    renderOverview();
    renderMarket();
    renderConnect();
    renderBillingAndUsage();
  }

  function safeMediaHref(raw) {
    const s = String(raw || '').trim();
    return /^(https?:\/\/|\/)/i.test(s) ? s : '';
  }

  function renderJobMediaPreview(output) {
    const box = document.getElementById('pg-media-box');
    if (!box) return;
    const playUrl = safeMediaHref(output?.previewStreamUrl || output?.videoUrl);
    if (!playUrl) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    const posterUrl = safeMediaHref(output?.coverUrl);
    const driveUrl = safeMediaHref(output?.videoUrl);
    const qaLine = output?.qaSummaryText
      ? `<div class="ei-muted" style="font-size:12px;margin-top:6px;">${esc(output.qaSummaryText)}</div>`
      : '';
    box.innerHTML = `
      <div style="border:1px solid var(--border);border-radius:12px;padding:12px;background:#fafaf8;">
        <video controls playsinline preload="metadata" ${posterUrl ? `poster="${esc(posterUrl)}"` : ''} src="${esc(playUrl)}" style="width:100%;max-height:420px;border-radius:10px;background:#06080F;"></video>
        <div style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:8px;">
          <span class="ei-tag">${output?.qaScore ? `盲审 ${esc(output.qaScore)} 分` : '60FPS 成片就绪'}${output?.durationSec ? ` · ${esc(Number(output.durationSec).toFixed(1))}s` : ''}</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="ei-btn-outline" href="${esc(playUrl)}" target="_blank" rel="noopener noreferrer">流媒体新窗打开 ↗</a>
            ${driveUrl && driveUrl !== playUrl ? `<a class="ei-btn-outline" href="${esc(driveUrl)}" target="_blank" rel="noopener noreferrer">Google Drive 原片 ↗</a>` : ''}
          </div>
        </div>
        ${qaLine}
      </div>
    `;
    box.hidden = false;
  }

  function syncPlaygroundPriceHint() {
    const hintEl = document.getElementById('pg-price-hint');
    if (!hintEl) return;
    hintEl.textContent = state.user?.role === 'admin'
      ? '管理员全权限模式 · 内部调用 0 扣费'
      : '按当前账户折扣实时计费，失败 0 扣费';
  }

  function openPlayground(skillCode) {
    const modal = document.getElementById('playground-modal');
    const select = document.getElementById('pg-skill-select');
    const argsBox = document.getElementById('pg-args-input');
    const target = skillCode || (state.catalog.skills[0]?.code || 'video_1to1_remake');
    select.value = target;
    const found = (state.catalog.skills || []).find(s => s.code === target);
    argsBox.value = JSON.stringify(found?.defaultArgs || {}, null, 2);
    document.getElementById('pg-title').textContent = '在线试跑 Skill / MCP Playground';
    syncPlaygroundPriceHint();
    renderJobMediaPreview(null);
    document.getElementById('pg-output-box').textContent = '准备就绪，点击「立即执行并查看结果」。';
    modal.hidden = false;
  }

  function bindEvents() {
    document.querySelectorAll('.ei-nav-item[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    document.getElementById('mobile-nav-toggle').addEventListener('click', () => {
      const open = document.getElementById('ei-shell').classList.toggle('nav-open');
      const backdrop = document.getElementById('ei-nav-backdrop');
      if (backdrop) backdrop.hidden = !open;
    });
    document.getElementById('ei-nav-backdrop')?.addEventListener('click', () => {
      document.getElementById('ei-shell').classList.remove('nav-open');
      document.getElementById('ei-nav-backdrop').hidden = true;
    });
    document.getElementById('lang-toggle')?.addEventListener('click', () => {
      state.lang = state.lang === 'zh' ? 'en' : 'zh';
      try { localStorage.setItem('ssj_lang', state.lang); } catch {}
      const btn = document.getElementById('lang-toggle');
      if (btn) btn.textContent = state.lang === 'en' ? '中文' : 'EN';
      showBanner(state.lang === 'en' ? 'Language preference saved (EN)' : '已切换为简体中文偏好', 'ok');
    });
    document.getElementById('top-auth-cta').addEventListener('click', () => { location.href = '/login'; });
    document.getElementById('sb-topup-btn').addEventListener('click', () => switchTab('billing'));
    document.getElementById('ov-topup-btn').addEventListener('click', () => switchTab('billing'));
    document.getElementById('hero-connect-codex').addEventListener('click', () => {
      state.selectedClient = 'codex';
      renderConnect();
      switchTab('connect');
    });
    document.getElementById('hero-connect-all').addEventListener('click', () => switchTab('connect'));
    document.getElementById('ov-open-market').addEventListener('click', () => switchTab('market'));
    document.getElementById('ov-open-playground').addEventListener('click', () => openPlayground());

    document.getElementById('sb-user-btn').addEventListener('click', () => {
      if (!state.user) { location.href = '/login'; return; }
      const dd = document.getElementById('sb-user-dropdown');
      dd.hidden = !dd.hidden;
    });
    document.getElementById('btn-logout').addEventListener('click', async () => {
      await api('/api/auth/logout', { method: 'POST', body: '{}' });
      location.href = '/login?switch=1';
    });

    document.body.addEventListener('click', async e => {
      const jumpTab = e.target.closest('[data-jump-tab]')?.dataset.jumpTab;
      if (jumpTab) {
        switchTab(jumpTab);
        return;
      }
      const tierTab = e.target.closest('[data-tier-tab]')?.dataset.tierTab;
      if (tierTab) {
        state.billingTierTab = tierTab === 'volume' ? 'volume' : 'standard';
        renderBillingPacks();
        return;
      }
      const clientPick = e.target.closest('[data-pick-client]')?.dataset.pickClient;
      if (clientPick) {
        state.selectedClient = clientPick;
        renderConnect();
        switchTab('connect');
        return;
      }
      const clientTab = e.target.closest('[data-client-tab]')?.dataset.clientTab;
      if (clientTab) {
        state.selectedClient = clientTab;
        renderConnect();
        return;
      }
      const packId = e.target.closest('[data-pack]')?.dataset.pack || e.target.closest('[data-checkout-pack]')?.dataset.checkoutPack;
      if (packId) {
        await startCheckout(packId);
        return;
      }
      const runSkill = e.target.closest('[data-run-skill]')?.dataset.runSkill;
      if (runSkill) {
        openPlayground(runSkill);
        return;
      }
      const revokeId = e.target.closest('[data-revoke-key]')?.dataset.revokeKey;
      if (revokeId) {
        const res = await api('/api/keys/' + encodeURIComponent(revokeId), { method: 'DELETE' });
        if (res.ok) await refreshAll();
        return;
      }
      const jobId = e.target.closest('[data-inspect-job]')?.dataset.inspectJob;
      if (jobId) {
        const { ok, data } = await api('/api/commercial/jobs/' + encodeURIComponent(jobId));
        if (ok && data?.job) {
          document.getElementById('pg-title').textContent = `任务详情 · ${data.job.id}`;
          syncPlaygroundPriceHint();
          renderJobMediaPreview(data.job.output);
          document.getElementById('pg-output-box').textContent = JSON.stringify(data.job, null, 2);
          document.getElementById('playground-modal').hidden = false;
        }
      }
    });

    document.getElementById('create-key-btn').addEventListener('click', async () => {
      if (!state.user) { location.href = '/login'; return; }
      const name = document.getElementById('new-key-name').value.trim() || '新建 API Key';
      const { ok, data } = await api('/api/keys', { method: 'POST', body: JSON.stringify({ name }) });
      if (ok && data?.key?.plainKey) {
        try { sessionStorage.setItem('ssj_last_key', data.key.plainKey); } catch {}
        const b = document.getElementById('new-key-banner');
        b.hidden = false;
        b.textContent = `已创建密钥（请妥善保存，仅展示一次）：${data.key.plainKey}`;
        await refreshAll();
      }
    });

    document.getElementById('copy-snippet-btn').addEventListener('click', async () => {
      const txt = document.getElementById('connect-snippet-box').textContent;
      try { await navigator.clipboard.writeText(txt); showBanner('已复制 MCP 接入配置到剪贴板', 'ok'); } catch {}
    });

    document.getElementById('test-mcp-btn')?.addEventListener('click', async () => {
      const resEl = document.getElementById('mcp-test-result');
      if (resEl) resEl.textContent = '正在探测 /mcp/video ...';
      const t0 = performance.now();
      try {
        const initRes = await fetch('/mcp/video', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
        });
        const listRes = await fetch('/mcp/video', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })
        });
        const listJson = await listRes.json();
        const ms = Math.round(performance.now() - t0);
        const toolCount = listJson?.result?.tools?.length || 0;
        if (resEl) resEl.textContent = initRes.ok ? `连通正常 (${ms}ms · 已就绪 ${toolCount} 个 MCP 工具)` : `异常 HTTP ${initRes.status}`;
      } catch {
        if (resEl) resEl.textContent = 'MCP 端点探测失败';
      }
    });

    document.getElementById('mkt-copy-endpoint').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(location.origin + '/mcp/video'); showBanner('已复制 MCP 端点地址', 'ok'); } catch {}
    });

    document.getElementById('open-portal-btn').addEventListener('click', async () => {
      if (!state.user) { location.href = '/login'; return; }
      const { ok, data } = await api('/api/billing/portal', { method: 'POST', body: '{}' });
      if (ok && data?.url) location.href = data.url;
      else showBanner('付款方式门户暂不可用，请联系工单支持。', 'warn');
    });

    document.getElementById('copy-ref-btn').addEventListener('click', async () => {
      const val = document.getElementById('ref-link-input').value;
      try { await navigator.clipboard.writeText(val); showBanner('已复制推荐链接', 'ok'); } catch {}
    });

    document.getElementById('usage-refresh-btn').addEventListener('click', refreshAll);
    document.getElementById('jobs-refresh-btn')?.addEventListener('click', loadJobs);
    document.getElementById('ticket-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      if (!state.user) { location.href = '/login'; return; }
      const { ok, data } = await api('/api/commercial/tickets', {
        method: 'POST',
        body: JSON.stringify({
          category: document.getElementById('tk-category').value,
          orderId: document.getElementById('tk-order-id').value.trim(),
          subject: document.getElementById('tk-subject').value.trim(),
          message: document.getElementById('tk-message').value.trim()
        })
      });
      showBanner(ok ? `工单 ${data.ticket.id} 已提交` : (data?.message || '提交失败'), ok ? 'ok' : 'err');
      if (ok) {
        e.target.reset();
        await loadTickets();
      }
    });

    document.getElementById('profile-form').addEventListener('submit', async e => {
      e.preventDefault();
      const { ok, data } = await api('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: document.getElementById('set-name').value.trim(),
          lowBalanceAlertCents: Number(document.getElementById('set-alert-cents').value || 500)
        })
      });
      showBanner(ok ? '账号设置已保存' : (data?.message || '保存失败'), ok ? 'ok' : 'err');
      if (ok) await refreshAll();
    });

    document.getElementById('password-form').addEventListener('submit', async e => {
      e.preventDefault();
      const { ok, data } = await api('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: document.getElementById('set-old-pwd').value,
          newPassword: document.getElementById('set-new-pwd').value
        })
      });
      showBanner(ok ? (data.message || '密码已更新') : (data?.message || '修改失败'), ok ? 'ok' : 'err');
    });

    document.getElementById('logout-all-btn').addEventListener('click', async () => {
      await api('/api/auth/logout-all', { method: 'POST', body: '{}' });
      location.href = '/login';
    });

    document.getElementById('pg-close').addEventListener('click', () => {
      document.getElementById('playground-modal').hidden = true;
    });
    document.getElementById('pg-skill-select').addEventListener('change', e => {
      const found = (state.catalog.skills || []).find(s => s.code === e.target.value);
      document.getElementById('pg-args-input').value = JSON.stringify(found?.defaultArgs || {}, null, 2);
    });
    document.getElementById('pg-fail-btn')?.addEventListener('click', async () => {
      if (!state.user) { location.href = '/login'; return; }
      const skillCode = document.getElementById('pg-skill-select').value;
      const outBox = document.getElementById('pg-output-box');
      renderJobMediaPreview(null);
      outBox.textContent = '正在模拟上游报错，验证「失败 0 扣费」...';
      const { data } = await api('/api/playground/run', {
        method: 'POST',
        body: JSON.stringify({ skillCode, args: { simulateFailure: true } })
      });
      outBox.textContent = JSON.stringify(data, null, 2);
      await refreshAll();
    });
    document.getElementById('pg-run-btn').addEventListener('click', async () => {
      if (!state.user) { location.href = '/login'; return; }
      const skillCode = document.getElementById('pg-skill-select').value;
      let parsed = {};
      try { parsed = JSON.parse(document.getElementById('pg-args-input').value || '{}'); } catch {
        document.getElementById('pg-output-box').textContent = '参数 JSON 格式有误，请检查。';
        return;
      }
      const outBox = document.getElementById('pg-output-box');
      renderJobMediaPreview(null);
      outBox.textContent = '正在执行...';
      const { ok, data } = await api('/api/playground/run', {
        method: 'POST',
        body: JSON.stringify({ skillCode, args: parsed })
      });
      renderJobMediaPreview(data?.output);
      outBox.textContent = JSON.stringify(data, null, 2);
      if (ok) await refreshAll();
    });
  }

  bindEvents();
  const qs = new URLSearchParams(location.search);
  const langBtn = document.getElementById('lang-toggle');
  if (langBtn) langBtn.textContent = state.lang === 'en' ? '中文' : 'EN';
  const buyPack = qs.get('buy');
  if (buyPack) {
    state.highlightPack = buyPack;
    if (VOLUME_PACK_IDS.has(buyPack)) state.billingTierTab = 'volume';
  }
  if (qs.get('checkout') === 'success') {
    showBanner(`支付已提交（订单 ${qs.get('order') || ''}），Stripe Webhook 确认到账后余额与电子发票将在数秒内自动刷新。`, 'ok');
  } else if (qs.get('checkout') === 'cancel') {
    showBanner('您已取消本次 Stripe 支付，可随时重新发起充值。', 'warn');
  } else if (buyPack) {
    showBanner(`已为您定位到套餐「${buyPack}」，点击下方 Stripe 结算按钮即可完成充值。`, 'ok');
  }
  const initialTab = location.hash.slice(1) || ((buyPack || location.pathname === '/billing') ? 'billing' : 'overview');
  if (typeof window !== 'undefined' && window.__SSJ_CATALOG__) {
    state.catalog = window.__SSJ_CATALOG__;
    renderOverview();
    renderMarket();
    renderConnect();
    renderBillingAndUsage();
  }
  switchTab(initialTab);
  refreshAll();
})();
