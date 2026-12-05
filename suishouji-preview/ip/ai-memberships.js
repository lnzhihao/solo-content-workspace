(() => {
  const U = globalThis.AiMembershipsUtils;
  if (!U) return;

  const SEEDED_MARKER = 'ai-memberships-seeded-v1';
  let activeTab = 'cards';
  let editingId = null;

  function ensureDialog() {
    let dialog = document.getElementById('ai-member-dialog');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'ai-member-dialog';
    dialog.innerHTML = `
      <form id="ai-member-form" method="dialog">
        <div class="dialog-head">
          <h2 id="ai-member-dialog-title">编辑 AI 会员</h2>
          <button type="button" class="close" id="ai-member-close" aria-label="关闭">×</button>
        </div>
        <div class="ai-form-grid">
          <label>平台名称<input name="name" maxlength="80" required placeholder="例如：Antigravity / Grok Bot / GPT / DeepSeek"></label>
          <label>套餐档位<input name="tier" maxlength="80" placeholder="例如：Google AI Ultra / Plus / SuperGrok"></label>
        </div>
        <div class="ai-form-grid">
          <label>月费金额<input name="cost" type="number" min="0" step="0.01" value="0"></label>
          <label>币种<select name="currency">
            <option value="USD">美元 (USD $)</option>
            <option value="CNY">人民币 (CNY ¥)</option>
            <option value="HKD">港币 (HKD HK$)</option>
            <option value="EUR">欧元 (EUR €)</option>
          </select></label>
        </div>
        <div class="ai-form-grid">
          <label>重置周期<select name="cycle">
            <option value="monthly">按月重置（每月指定日期）</option>
            <option value="weekly">按周重置（每周指定星期）</option>
            <option value="daily">每日刷新</option>
            <option value="rolling5h">5小时滚动窗口</option>
            <option value="balance">按量余额（不自动清零）</option>
          </select></label>
          <label>重置日（月:1-31 / 周:1-7）<input name="resetDay" type="number" min="1" max="31" value="1"></label>
        </div>
        <div class="ai-form-grid">
          <label>用量单位<select name="unit">
            <option value="percent">百分比 (%)</option>
            <option value="count">次数 (次)</option>
            <option value="currency">金额 ($/¥)</option>
            <option value="ktokens">Token (万)</option>
          </select></label>
          <label>额度说明<input name="quotaLabel" maxlength="60" placeholder="例如：模型配额 / 周限额"></label>
        </div>
        <div class="ai-form-grid">
          <label>当前已用<input name="used" type="number" min="0" step="0.1" value="0"></label>
          <label>周期总额 / 预算<input name="limit" type="number" min="0.1" step="0.1" value="100"></label>
        </div>
        <label>推荐优先用途<input name="bestFor" maxlength="200" placeholder="例如：深度编程、热点检索、批量文案改写"></label>
        <div class="ai-form-grid">
          <label>工具入口 URL<input name="appUrl" type="url" maxlength="400" placeholder="https://..."></label>
          <label>用量/账单页 URL<input name="usageUrl" type="url" maxlength="400" placeholder="https://..."></label>
        </div>
        <label>备注与调度策略<textarea name="notes" rows="2" maxlength="400" placeholder="例如：每月 5 日扣费，优先把高价包月会员额度用满"></textarea></label>
        <label class="ai-form-check"><input type="checkbox" name="active" checked> 启用防浪费追踪与提醒</label>
        <div class="ai-dialog-foot">
          <button type="button" class="secondary" id="ai-member-delete" hidden>删除此会员</button>
          <div class="actions">
            <button type="button" class="secondary" id="ai-member-cancel">取消</button>
            <button type="submit" class="primary">保存会员</button>
          </div>
        </div>
      </form>
    `;
    document.body.append(dialog);

    const form = dialog.querySelector('#ai-member-form');
    dialog.querySelector('#ai-member-close').onclick = () => dialog.close();
    dialog.querySelector('#ai-member-cancel').onclick = () => dialog.close();
    dialog.querySelector('#ai-member-delete').onclick = () => {
      if (!editingId) return;
      if (!confirm('确认删除这个 AI 会员记录？')) return;
      state.resources = state.resources.filter(r => r.id !== editingId);
      save();
      dialog.close();
      renderHub();
      toast('已删除 AI 会员');
    };
    form.onsubmit = event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      const existing = editingId ? state.resources.find(r => r.id === editingId) : null;
      const normalized = U.normalizeItem({
        ...(existing?.membership || {}),
        id: existing ? existing.id : 'ai-member-' + crypto.randomUUID().slice(0, 12),
        name: data.name,
        provider: data.name,
        tier: data.tier,
        cost: Number(data.cost),
        currency: data.currency,
        cycle: data.cycle,
        resetDay: Number(data.resetDay),
        unit: data.unit,
        quotaLabel: data.quotaLabel,
        used: Number(data.used),
        limit: Number(data.limit),
        bestFor: data.bestFor,
        appUrl: data.appUrl,
        usageUrl: data.usageUrl,
        notes: data.notes,
        active: form.elements.active.checked,
        updatedAt: new Date().toISOString()
      });
      if (!normalized.name) {
        toast('请填写平台名称');
        return;
      }
      if (existing) {
        existing.name = normalized.name;
        existing.updatedAt = normalized.updatedAt;
        existing.membership = normalized;
      } else {
        state.resources.push({
          id: normalized.id,
          type: U.RESOURCE_TYPE,
          name: normalized.name,
          updatedAt: normalized.updatedAt,
          membership: normalized
        });
      }
      markSeeded();
      save();
      dialog.close();
      renderHub();
      toast('AI 会员与用量已保存');
    };
    return dialog;
  }

  function markSeeded() {
    if (!state.resources.some(r => r.id === SEEDED_MARKER)) {
      state.resources.push({
        id: SEEDED_MARKER,
        type: 'AI 会员配置标记',
        name: '已初始化默认 AI 会员',
        updatedAt: new Date().toISOString()
      });
    }
  }

  function getMemberships() {
    const saved = state.resources
      .filter(r => r.type === U.RESOURCE_TYPE && r.membership)
      .map(r => U.normalizeItem({ ...r.membership, id: r.id }));
    if (saved.length) return saved;
    if (state.resources.some(r => r.id === SEEDED_MARKER)) return [];
    return U.DEFAULT_MEMBERSHIPS.map(item => U.normalizeItem(item));
  }

  function persistIfDefaults() {
    const hasSaved = state.resources.some(r => r.type === U.RESOURCE_TYPE && r.membership);
    if (hasSaved || state.resources.some(r => r.id === SEEDED_MARKER)) return;
    for (const def of U.DEFAULT_MEMBERSHIPS) {
      const item = U.normalizeItem(def);
      state.resources.push({
        id: item.id,
        type: U.RESOURCE_TYPE,
        name: item.name,
        updatedAt: item.updatedAt,
        membership: item
      });
    }
    markSeeded();
  }

  function openEditor(itemId = null) {
    persistIfDefaults();
    const dialog = ensureDialog();
    const form = dialog.querySelector('#ai-member-form');
    const delBtn = dialog.querySelector('#ai-member-delete');
    const title = dialog.querySelector('#ai-member-dialog-title');
    editingId = itemId;
    if (itemId) {
      const found = getMemberships().find(m => m.id === itemId);
      if (!found) return;
      title.textContent = `编辑 · ${found.name}`;
      delBtn.hidden = false;
      for (const field of ['name', 'tier', 'cost', 'currency', 'cycle', 'resetDay', 'unit', 'quotaLabel', 'used', 'limit', 'bestFor', 'appUrl', 'usageUrl', 'notes']) {
        if (form.elements[field]) form.elements[field].value = found[field] ?? '';
      }
      form.elements.active.checked = found.active !== false;
    } else {
      title.textContent = '新增 AI 会员';
      delBtn.hidden = true;
      form.reset();
      form.elements.currency.value = 'USD';
      form.elements.cycle.value = 'monthly';
      form.elements.resetDay.value = 1;
      form.elements.unit.value = 'percent';
      form.elements.used.value = 0;
      form.elements.limit.value = 100;
      form.elements.active.checked = true;
    }
    dialog.showModal();
  }

  function adjustUsage(itemId, mode) {
    persistIfDefaults();
    const record = state.resources.find(r => r.type === U.RESOURCE_TYPE && r.id === itemId);
    if (!record?.membership) return;
    const item = U.normalizeItem(record.membership);
    if (mode === 'reset') {
      item.used = 0;
      toast(`${item.name} 已重置为新周期（0）`);
    } else if (mode === 'step') {
      const step = U.UNITS[item.unit]?.step || 10;
      item.used = Math.min(item.limit, Math.round((item.used + step) * 100) / 100);
      toast(`${item.name} 已更新至 ${U.formatQuota(item).usedText}`);
    } else if (mode === 'prompt') {
      const current = item.used;
      const input = prompt(`更新「${item.name}」当前已用量（上限 ${item.limit}，单位：${U.UNITS[item.unit]?.label || ''}）：`, String(current));
      if (input === null) return;
      const val = Number(input.trim());
      if (!Number.isFinite(val) || val < 0) {
        toast('请输入有效的非负数字');
        return;
      }
      item.used = Math.round(val * 100) / 100;
      toast(`${item.name} 用量已更新`);
    }
    item.updatedAt = new Date().toISOString();
    record.membership = item;
    record.updatedAt = item.updatedAt;
    save();
    renderHub();
  }

  function exportMemberships() {
    const items = getMemberships();
    const body = JSON.stringify({
      format: 'ai-memberships-v1',
      exportedAt: new Date().toISOString(),
      items
    }, null, 2);
    const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-memberships-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('已导出 AI 会员配置 JSON');
  }

  async function importFile(file) {
    if (!file) return;
    try {
      if (file.size > 300000) throw new Error('文件过大');
      const parsed = JSON.parse(await file.text());
      persistIfDefaults();
      if (parsed.format === U.SNAPSHOT_FORMAT) {
        const snapshots = U.parseUsageSnapshot(parsed);
        let matched = 0;
        for (const record of state.resources) {
          if (record.type !== U.RESOURCE_TYPE || !record.membership) continue;
          const hay = `${record.membership.name} ${record.membership.provider} ${record.membership.tier}`.toLowerCase();
          const hit = snapshots.find(s => hay.includes(s.match));
          if (!hit) continue;
          record.membership = U.normalizeItem({
            ...record.membership,
            tokenStats: {
              last7dTokens: hit.last7dTokens,
              last30dTokens: hit.last30dTokens,
              sessions: hit.sessions,
              models: hit.models,
              asOf: hit.asOf
            },
            updatedAt: new Date().toISOString()
          });
          record.updatedAt = record.membership.updatedAt;
          matched++;
        }
        if (!matched) throw new Error('未匹配到已有会员平台（请先检查平台名称）');
        save();
        renderHub();
        toast(`已同步 ${matched} 个平台的本机 Token 用量`);
        return;
      }
      if (parsed.format === 'ai-memberships-v1' && Array.isArray(parsed.items)) {
        let added = 0;
        for (const raw of parsed.items.slice(0, 50)) {
          const item = U.normalizeItem(raw);
          if (!item.name) continue;
          const existing = state.resources.find(r => r.type === U.RESOURCE_TYPE && r.id === item.id);
          if (existing) {
            existing.name = item.name;
            existing.membership = item;
            existing.updatedAt = item.updatedAt;
          } else {
            state.resources.push({ id: item.id, type: U.RESOURCE_TYPE, name: item.name, updatedAt: item.updatedAt, membership: item });
          }
          added++;
        }
        save();
        renderHub();
        toast(`已导入 ${added} 项 AI 会员`);
        return;
      }
      throw new Error('仅支持 ai-usage-snapshot-v1 或 ai-memberships-v1 JSON');
    } catch (err) {
      toast('导入失败：' + err.message);
    }
  }

  function renderCard({ item, advice }) {
    const q = U.formatQuota(item);
    const step = U.UNITS[item.unit]?.step || 10;
    const stepLabel = item.unit === 'percent' ? `+${step}%` : `+${step}`;
    const tokenLine = item.tokenStats && (item.tokenStats.last7dTokens > 0 || item.tokenStats.last30dTokens > 0)
      ? `<div class="ai-token-chip">本机统计 · 近7天 <strong>${esc(U.formatTokens(item.tokenStats.last7dTokens))}</strong> / 近30天 <strong>${esc(U.formatTokens(item.tokenStats.last30dTokens))}</strong> tokens${item.tokenStats.models.length ? ' · ' + esc(item.tokenStats.models.slice(0, 2).join(', ')) : ''}</div>`
      : '';
    return `
      <article class="ai-card" data-level="${esc(advice.level)}" data-ai-id="${esc(item.id)}">
        <div class="ai-card-top">
          <div class="ai-card-title">
            <h3>${esc(item.name)}</h3>
            <div class="ai-card-sub">${esc(item.tier || item.provider || 'AI 会员')} · ${esc(U.formatCost(item.cost, item.currency))}</div>
          </div>
          <span class="ai-pill" data-level="${esc(advice.level)}">${esc(advice.badge)}</span>
        </div>
        <div class="ai-bars">
          <div class="ai-bar-row">
            <div class="ai-bar-meta">
              <span>${esc(item.quotaLabel)}（已用 ${esc(q.usedText)} / ${esc(q.limitText)}）</span>
              <strong>剩 ${esc(q.remainingText)}</strong>
            </div>
            <div class="ai-track" aria-label="额度使用进度 ${advice.usedPct}%">
              <div class="ai-fill" style="width:${advice.usedPct}%"></div>
            </div>
          </div>
          ${advice.cycle.timePct !== null ? `
            <div class="ai-bar-row">
              <div class="ai-bar-meta">
                <span>${esc(advice.cycle.nextResetLabel)}</span>
                <span>周期已过 ${advice.cycle.timePct}%</span>
              </div>
              <div class="ai-track ai-track-time" aria-label="周期时间进度 ${advice.cycle.timePct}%">
                <div class="ai-fill-time" style="width:${advice.cycle.timePct}%"></div>
              </div>
            </div>` : `<div class="ai-card-meta"><span>${esc(advice.cycle.nextResetLabel)}</span></div>`}
        </div>
        ${item.bestFor ? `<p class="ai-card-best"><strong>推荐用途：</strong>${esc(item.bestFor)}</p>` : ''}
        ${tokenLine}
        <div class="ai-card-foot">
          <div class="ai-quick-btns">
            <button type="button" class="ai-mini-btn" data-ai-step="${esc(item.id)}" title="快速累加一次使用量">${esc(stepLabel)}</button>
            <button type="button" class="ai-mini-btn" data-ai-prompt="${esc(item.id)}">更新用量</button>
            <button type="button" class="ai-mini-btn" data-ai-reset="${esc(item.id)}" title="新周期清零已用量">新周期</button>
            <button type="button" class="ai-mini-btn" data-ai-edit="${esc(item.id)}">编辑</button>
          </div>
          <div class="ai-link-btns">
            ${item.appUrl ? `<a class="ai-mini-btn" href="${esc(item.appUrl)}" target="_blank" rel="noopener noreferrer">工具 ↗</a>` : ''}
            ${item.usageUrl ? `<a class="ai-mini-btn" href="${esc(item.usageUrl)}" target="_blank" rel="noopener noreferrer">用量 ↗</a>` : ''}
          </div>
        </div>
      </article>
    `;
  }

  function renderTable(summary) {
    if (!summary.ranked.length) return '<p class="empty">还没有 AI 会员，点击「＋ 新增会员」添加。</p>';
    return `
      <div class="ai-table-wrap">
        <table class="ai-summary-table">
          <thead>
            <tr>
              <th>平台与套餐</th>
              <th>月费</th>
              <th>重置周期与倒计时</th>
              <th>已用 / 总额</th>
              <th>剩余</th>
              <th>消耗节奏与建议</th>
              <th>快捷入口</th>
            </tr>
          </thead>
          <tbody>
            ${summary.ranked.map(({ item, advice }) => {
              const q = U.formatQuota(item);
              return `
                <tr>
                  <td><strong>${esc(item.name)}</strong><small>${esc(item.tier || '')}</small></td>
                  <td>${esc(U.formatCost(item.cost, item.currency))}</td>
                  <td>${esc(advice.cycle.cycleLabel)}<small>${esc(advice.cycle.nextResetLabel)}</small></td>
                  <td>${esc(q.usedText)} / ${esc(q.limitText)}<small>${advice.usedPct}%${item.tokenStats?.last7dTokens ? ' · 7日 ' + esc(U.formatTokens(item.tokenStats.last7dTokens)) : ''}</small></td>
                  <td><strong>${esc(q.remainingText)}</strong></td>
                  <td><span class="ai-pill" data-level="${esc(advice.level)}">${esc(advice.badge)}</span><small>${esc(advice.text)}</small></td>
                  <td>
                    <div class="ai-link-btns">
                      ${item.appUrl ? `<a class="ai-mini-btn" href="${esc(item.appUrl)}" target="_blank" rel="noopener noreferrer">打开 ↗</a>` : ''}
                      <button type="button" class="ai-mini-btn" data-ai-prompt="${esc(item.id)}">改用量</button>
                      <button type="button" class="ai-mini-btn" data-ai-edit="${esc(item.id)}">编辑</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderHub() {
    const overview = document.getElementById('overview');
    if (!overview || overview.hidden) return;
    let host = document.getElementById('ai-memberships-hub');
    if (!host) {
      host = document.createElement('section');
      host.id = 'ai-memberships-hub';
      host.className = 'panel ai-hub';
      overview.prepend(host);
    } else if (overview.firstElementChild !== host) {
      overview.prepend(host);
    }

    const items = getMemberships();
    const summary = U.summarize(items, new Date());
    const rec = summary.recommended;

    host.innerHTML = `
      <div class="ai-hub-head">
        <div>
          <h2>AI 会员合集与使用量控制</h2>
          <p>对比各平台「周期已过进度」与「额度消耗进度」，优先把快重置的付费会员用满，避免浪费。</p>
        </div>
        <div class="ai-hub-actions">
          <div class="ai-hub-tabs" role="tablist" aria-label="AI 会员视图">
            <button type="button" role="tab" data-ai-tab="cards" aria-selected="${activeTab === 'cards'}">会员合集</button>
            <button type="button" role="tab" data-ai-tab="table" aria-selected="${activeTab === 'table'}">使用量总表</button>
          </div>
          <button type="button" class="primary" id="ai-add-btn">＋ 新增会员</button>
          <button type="button" class="secondary" id="ai-import-btn" title="导入本机 OpenToken 快照或会员备份 JSON">导入用量</button>
          <button type="button" class="secondary" id="ai-export-btn">导出</button>
          <input type="file" id="ai-import-file" accept="application/json,.json" hidden>
        </div>
      </div>

      <div class="ai-hub-kpis">
        <div class="ai-kpi">
          <span>在用 AI 会员</span>
          <strong>${summary.activeCount}</strong>
          <small>共登记 ${summary.totalCount} 个平台</small>
        </div>
        <div class="ai-kpi">
          <span>月度订阅合计</span>
          <strong>${esc(summary.costText)}</strong>
          <small>按各平台登记币种汇总</small>
        </div>
        <div class="ai-kpi">
          <span>包月/周平均已用</span>
          <strong>${summary.avgUsedPct}%</strong>
          <small>目标在重置前吃满 85%+</small>
        </div>
        <div class="ai-kpi">
          <span>待加速消耗</span>
          <strong>${summary.attentionCount}</strong>
          <small>${summary.attentionCount ? '存在进度落后或即将清零' : '全部会员节奏健康'}</small>
        </div>
      </div>

      ${rec ? `
        <div class="ai-dispatch-banner" data-level="${esc(rec.advice.level)}">
          <div class="ai-dispatch-copy">
            <strong>防浪费调度建议 · 当前优先用「${esc(rec.item.name)}」</strong>
            <p>${esc(rec.advice.text)}${rec.item.bestFor ? ' · 适合：' + esc(rec.item.bestFor) : ''}</p>
          </div>
          <div class="ai-dispatch-cta">
            ${rec.item.appUrl ? `<a class="primary" href="${esc(rec.item.appUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:inline-flex;align-items:center">立即使用 ${esc(rec.item.name)} ↗</a>` : ''}
            <button type="button" class="secondary" data-ai-step="${esc(rec.item.id)}">记一笔用量</button>
          </div>
        </div>` : ''}

      ${activeTab === 'cards'
        ? `<div class="ai-card-grid">${summary.ranked.map(renderCard).join('') || '<p class="empty">还没有 AI 会员，点击右上角「＋ 新增会员」开始管理。</p>'}</div>`
        : renderTable(summary)}
    `;

    host.querySelector('#ai-add-btn').onclick = () => openEditor(null);
    host.querySelector('#ai-export-btn').onclick = exportMemberships;
    const fileInput = host.querySelector('#ai-import-file');
    host.querySelector('#ai-import-btn').onclick = () => fileInput.click();
    fileInput.onchange = () => {
      const f = fileInput.files[0];
      fileInput.value = '';
      void importFile(f);
    };
    host.querySelectorAll('[data-ai-tab]').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.aiTab;
        renderHub();
      };
    });
  }

  document.addEventListener('click', event => {
    const stepBtn = event.target.closest('[data-ai-step]');
    if (stepBtn) { adjustUsage(stepBtn.dataset.aiStep, 'step'); return; }
    const promptBtn = event.target.closest('[data-ai-prompt]');
    if (promptBtn) { adjustUsage(promptBtn.dataset.aiPrompt, 'prompt'); return; }
    const resetBtn = event.target.closest('[data-ai-reset]');
    if (resetBtn) { adjustUsage(resetBtn.dataset.aiReset, 'reset'); return; }
    const editBtn = event.target.closest('[data-ai-edit]');
    if (editBtn) { openEditor(editBtn.dataset.aiEdit); return; }
  });

  document.addEventListener('overview-rendered', renderHub);
  document.addEventListener('workspace-loaded', renderHub);
  document.querySelector('.nav[data-view="overview"]')?.addEventListener('click', () => setTimeout(renderHub, 0));
  globalThis.renderAiMembershipsHub = renderHub;
})();
