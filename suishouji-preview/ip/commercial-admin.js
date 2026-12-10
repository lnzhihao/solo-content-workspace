(() => {
  const TAB_TITLES = {
    overview: '运营总览',
    orders: '订单与收款',
    grants: '人工授信加额',
    tickets: '客户工单'
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = cents => '$' + (Math.max(0, Number(cents) || 0) / 100).toFixed(2);

  function showBanner(text, tone = 'ok') {
    const el = document.getElementById('adm-banner');
    if (!el) return;
    if (!text) { el.hidden = true; el.textContent = ''; return; }
    el.className = `adm-banner ${tone}`;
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
    document.getElementById('adm-page-title').textContent = TAB_TITLES[target];
    document.querySelectorAll('.adm-view').forEach(sec => {
      sec.hidden = sec.dataset.view !== target;
    });
    document.querySelectorAll('.adm-nav-item[data-tab]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === target);
    });
    document.getElementById('adm-shell')?.classList.remove('nav-open');
    const backdrop = document.getElementById('adm-nav-backdrop');
    if (backdrop) backdrop.hidden = true;
    if (location.hash.slice(1) !== target) {
      history.replaceState(null, '', '#' + target);
    }
  }

  async function loadAdminData() {
    const [meRes, ovRes] = await Promise.all([
      api('/api/auth/me'),
      api('/api/admin/overview')
    ]);
    if (ovRes.status === 401 || ovRes.status === 403 || !meRes.ok || !meRes.data?.user || meRes.data.user.role !== 'admin') {
      location.href = '/login?next=' + encodeURIComponent('/');
      return;
    }
    const emailEl = document.getElementById('adm-user-email');
    if (emailEl) emailEl.textContent = meRes.data.user.email || '管理员';

    const data = ovRes.data || {};
    const m = data.metrics || {};
    document.getElementById('admin-kpis').innerHTML = `
      <div class="adm-kpi"><span>注册用户数</span><strong>${m.usersCount || 0}</strong></div>
      <div class="adm-kpi"><span>已收款订单 / GMV</span><strong>${m.paidOrders || 0} / ${usd(m.gmvCents || 0)}</strong></div>
      <div class="adm-kpi"><span>账户总沉淀余额</span><strong>${usd(m.totalWalletCents || 0)}</strong></div>
      <div class="adm-kpi"><span>成功调用 / 待办工单</span><strong>${m.totalCalls || 0} / ${m.openTicketsCount || 0}</strong></div>
    `;

    const r = data.readiness || {};
    const badge = (flag, okLabel, noLabel) => flag
      ? `<span class="adm-badge-ok">${okLabel}</span>`
      : `<span class="adm-badge-warn">${noLabel}</span>`;
    document.getElementById('admin-readiness-row').innerHTML = `
      <div class="adm-kpi"><span>STRIPE_SECRET_KEY</span><strong>${badge(r.stripeSecretKey, '已绑定', '待绑定')}</strong></div>
      <div class="adm-kpi"><span>STRIPE_WEBHOOK_SECRET</span><strong>${badge(r.stripeWebhookSecret, '已绑定', '待绑定')}</strong></div>
      <div class="adm-kpi"><span>真实 AI 生成引擎</span><strong>${badge(r.aiEngine, '已接入', '模板模式')}</strong></div>
      <div class="adm-kpi"><span>邮件验证/找回通道</span><strong>${badge(r.emailService, '已接入', '待接入')}</strong></div>
    `;

    document.getElementById('admin-orders-tbody').innerHTML = (data.recentOrders || []).map(o => `
      <tr>
        <td><code>${esc(o.id)}</code></td>
        <td>${esc(o.email)}</td>
        <td>${esc(o.pack_id)}</td>
        <td>${usd(o.amount_cents)}</td>
        <td>${esc(o.status)}</td>
        <td>${esc(o.created_at)}</td>
      </tr>
    `).join('') || '<tr><td colspan="6" class="adm-muted">暂无订单记录</td></tr>';

    document.getElementById('admin-tickets-tbody').innerHTML = (data.recentTickets || []).map(t => `
      <tr>
        <td><code>${esc(t.id)}</code></td>
        <td>${esc(t.email)}</td>
        <td>${esc(t.category)}</td>
        <td>${esc(t.subject)}</td>
        <td>${esc(t.status)}</td>
        <td>${esc(t.created_at)}</td>
      </tr>
    `).join('') || '<tr><td colspan="6" class="adm-muted">暂无工单记录</td></tr>';
  }

  document.querySelectorAll('.adm-nav-item[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.getElementById('adm-mobile-toggle')?.addEventListener('click', () => {
    const open = document.getElementById('adm-shell').classList.toggle('nav-open');
    const backdrop = document.getElementById('adm-nav-backdrop');
    if (backdrop) backdrop.hidden = !open;
  });
  document.getElementById('adm-nav-backdrop')?.addEventListener('click', () => {
    document.getElementById('adm-shell').classList.remove('nav-open');
    document.getElementById('adm-nav-backdrop').hidden = true;
  });
  document.getElementById('adm-refresh-btn')?.addEventListener('click', loadAdminData);
  document.getElementById('adm-logout-btn')?.addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST', body: '{}' });
    location.href = '/login?switch=1&next=' + encodeURIComponent('/');
  });

  const grantCentsInput = document.getElementById('grant-cents');
  const grantUsdPreview = document.getElementById('grant-usd-preview');
  grantCentsInput?.addEventListener('input', () => {
    if (grantUsdPreview) grantUsdPreview.textContent = usd(grantCentsInput.value);
  });

  document.getElementById('admin-grant-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const { ok, data } = await api('/api/admin/grant-credit', {
      method: 'POST',
      body: JSON.stringify({
        email: document.getElementById('grant-email').value.trim(),
        amountCents: Number(document.getElementById('grant-cents').value || 0),
        reason: document.getElementById('grant-reason').value.trim()
      })
    });
    showBanner(ok ? `已为 ${data.email} 加额 ${usd(data.grantedCents)}` : (data?.message || '加额失败'), ok ? 'ok' : 'err');
    if (ok) await loadAdminData();
  });

  switchTab(location.hash.slice(1) || 'overview');
  loadAdminData();
})();
