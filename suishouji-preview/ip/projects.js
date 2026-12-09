/* 2.2 代码仓库：实时对接 /api/system/catalog，无假数据与无关历史仓库 */
(() => {
  const root = document.getElementById('projects');
  if (!root) return;

  let catalog = null;
  let loading = false;
  let error = '';
  let query = '';
  let kindFilter = '';

  function safeUrl(value) {
    try {
      const url = new URL(String(value || '').trim());
      return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch {
      return '';
    }
  }

  async function loadCatalog(force = false) {
    if (loading || (catalog && !force)) return;
    loading = true;
    render();
    try {
      const res = await fetch('/api/system/catalog', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.message || `HTTP ${res.status}`);
      catalog = data;
      error = '';
    } catch (err) {
      error = '读取云端仓库状态失败：' + (err?.message || '网络异常');
    } finally {
      loading = false;
      render();
    }
  }

  function render() {
    const counts = catalog?.counts || {};
    const sizeMb = ((counts.videosBytes || 0) / 1048576).toFixed(1);
    const q = query.trim().toLowerCase();
    const codeRepos = (catalog?.codeRepos || []).filter(r =>
      (!kindFilter || kindFilter === 'code') &&
      (!q || `${r.name} ${r.description} ${r.branch} ${r.localPath}`.toLowerCase().includes(q))
    );
    const contentStores = (catalog?.contentStores || []).filter(s =>
      (!kindFilter || kindFilter === 'content') &&
      (!q || `${s.name} ${s.kind} ${s.stats} ${s.location} ${s.endpoint}`.toLowerCase().includes(q))
    );
    const checkedTime = catalog?.checkedAt
      ? new Date(catalog.checkedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
      : '尚未同步';

    const blueprint = catalog?.architectureBlueprint;
    const blueprintLayers = Array.isArray(blueprint?.layers) ? blueprint.layers : [];
    const endToEndFlow = Array.isArray(blueprint?.endToEndFlow) ? blueprint.endToEndFlow : [];
    const storageZones = Array.isArray(blueprint?.storageZones) ? blueprint.storageZones : [];

    root.innerHTML = `
      <section class="panel projects-panel" aria-labelledby="projects-heading">
        <div class="projects-heading">
          <div>
            <h2 id="projects-heading">看板运行方案与核心代码仓库（实时数据）</h2>
            <p id="projects-count" role="status">
              版本：${esc(catalog?.version || 'v2026.12.09.18')} · 存储架构：${esc(catalog?.storageBackend || '正在探测…')} · 更新于 ${esc(checkedTime)}
              ${catalog ? ` · 可复刻爆款 ${Number(counts.benchmarksExecutable || 0).toLocaleString('zh-CN')} 条 · BGM ${Number(counts.bgm || 2000).toLocaleString('zh-CN')} 首 · 成片 ${counts.videos || 0} 条` : ''}
            </p>
          </div>
          <div class="row-actions">
            <button class="primary" id="projects-refresh" type="button">${loading ? '同步中…' : '🔄 实时刷新'}</button>
          </div>
        </div>

        ${endToEndFlow.length ? `
          <div class="arch-flow-panel" aria-label="从我要求制作片子开始的完整流程图">
            <div class="arch-flow-head">
              <div>
                <strong>🎬 从「我要求制作片子」开始：全链路图形化流程图（每一步存哪里一目了然）</strong>
                <p>从飞书发帖或爆款榜点「立即开跑」起，经过 10 步加工、Google Drive 20 TB 上传、内容预览定版到最终入飞书留存表</p>
              </div>
              <div class="arch-tone-legend">
                <span class="arch-pill is-feishu">飞书</span>
                <span class="arch-pill is-kv">Cloudflare STATE_KV</span>
                <span class="arch-pill is-local">本机 Mac 硬盘</span>
                <span class="arch-pill is-drive">Google Drive 20TB</span>
              </div>
            </div>
            <div class="arch-flow-diagram">
              ${endToEndFlow.map((node, idx) => `
                <article class="arch-flow-node tone-${esc(node.tone || 'kv')}">
                  <div class="arch-flow-step">${esc(node.step)}</div>
                  <div class="arch-flow-actor">${esc(node.actor)}</div>
                  <p class="arch-flow-detail">${esc(node.detail)}</p>
                  <div class="arch-flow-store">
                    <small>存储位置</small>
                    <code>${esc(node.storage)}</code>
                  </div>
                </article>
                ${idx < endToEndFlow.length - 1 ? '<div class="arch-flow-arrow" aria-hidden="true">→</div>' : ''}
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${storageZones.length ? `
          <div class="arch-zones-panel" aria-label="什么东西存储在哪里">
            <div class="arch-flow-head">
              <div>
                <strong>🗄️ 什么东西存储在哪里？四大存储区分布全景图</strong>
                <p>彻底区分「热索引（STATE_KV）」「大视频与全量 JSON（Google Drive 20TB）」「源码与渲染过程（本机 Mac）」「版本与成品档案（GitHub &amp; 飞书）」</p>
              </div>
            </div>
            <div class="arch-zones-grid">
              ${storageZones.map(z => `
                <article class="arch-zone-card" data-zone="${esc(z.id || '')}">
                  <div class="arch-zone-top">
                    <strong>${esc(z.name)}</strong>
                    <span class="arch-zone-badge">${esc(z.badge)}</span>
                  </div>
                  <div class="arch-zone-loc"><code>${esc(z.location)}</code></div>
                  <ul class="arch-zone-list">
                    ${(z.stores || []).map(item => `<li>✅ ${esc(item)}</li>`).join('')}
                  </ul>
                  ${z.notStored ? `<div class="arch-zone-not">🚫 边界约束：${esc(z.notStored)}</div>` : ''}
                </article>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${blueprintLayers.length ? `
          <div class="arch-blueprint" style="margin:12px 0 18px;padding:14px 16px;border-radius:14px;background:#f7fbf8;border:1px solid #d4e5da;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
              <strong style="font-size:15px;color:#144d2a;">🗺️ ${esc(blueprint.title || '个人助理看板运行架构方案')}</strong>
              <span class="badge">${esc(blueprint.version || 'v2026.12.09.18')}</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">
              ${blueprintLayers.map(layer => `
                <article style="background:#fff;border:1px solid #e1ece5;border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:6px;">
                  <strong style="font-size:13.5px;color:#153b25;">${esc(layer.name)}</strong>
                  <p style="margin:0;font-size:12.5px;line-height:1.55;color:#415c4c;">${esc(layer.summary)}</p>
                  <ul style="margin:4px 0 0;padding-left:16px;font-size:12px;color:#274433;line-height:1.55;">
                    ${(layer.specs || []).map(sp => `<li>${esc(sp)}</li>`).join('')}
                  </ul>
                </article>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="projects-filters">
          <label>搜索仓库或资产<input id="projects-search" type="search" value="${esc(query)}" placeholder="搜索名称、路径或接口"></label>
          <label>分类筛选
            <select id="projects-kind-filter">
              <option value="" ${kindFilter === '' ? 'selected' : ''}>全部（代码 + 数据资产）</option>
              <option value="code" ${kindFilter === 'code' ? 'selected' : ''}>仅代码与规则仓</option>
              <option value="content" ${kindFilter === 'content' ? 'selected' : ''}>仅线上内容与数据仓</option>
            </select>
          </label>
        </div>
        ${error ? `<div class="notice">${esc(error)}</div>` : ''}

        ${(!kindFilter || kindFilter === 'code') ? `
          <h3 style="margin:14px 0 8px;">核心代码与本地规则仓（${codeRepos.length}）</h3>
          <div class="list">
            ${codeRepos.length ? codeRepos.map(r => {
              const gh = safeUrl(r.url);
              const live = safeUrl(r.liveUrl);
              return `
                <article class="row">
                  <div>
                    <div class="row-title">${esc(r.name)} <span class="badge">${esc(r.visibility)} · ${esc(r.branch)}</span></div>
                    <small>${esc(r.description)}</small><br>
                    <small>本机路径：<code>${esc(r.localPath)}</code></small>
                  </div>
                  <div class="row-actions">
                    ${live ? `<a class="secondary" href="${esc(live)}" target="_blank" rel="noopener noreferrer">线上站点 ↗</a>` : ''}
                    ${gh ? `<a class="secondary" href="${esc(gh)}" target="_blank" rel="noopener noreferrer">GitHub ↗</a>` : ''}
                    ${r.deployCmd ? `<button type="button" class="secondary" data-repo-copy="${esc(r.deployCmd)}">复制发布/查看命令</button>` : ''}
                  </div>
                </article>
              `;
            }).join('') : `<div class="empty">${loading ? '正在读取实时仓库列表…' : '暂无匹配代码仓'}</div>`}
          </div>
        ` : ''}

        ${(!kindFilter || kindFilter === 'content') ? `
          <h3 style="margin:18px 0 8px;">实时线上内容与业务数据仓（${contentStores.length}）</h3>
          <div class="list">
            ${contentStores.length ? contentStores.map(s => {
              const link = safeUrl(s.location);
              return `
                <article class="row">
                  <div>
                    <div class="row-title">${esc(s.name)} <span class="badge">${esc(s.kind)}</span></div>
                    <small>${esc(s.stats)}</small><br>
                    <small>数据源：<code>${esc(s.endpoint)}</code></small>
                  </div>
                  <div class="row-actions">
                    ${link ? `<a class="secondary" href="${esc(link)}" target="_blank" rel="noopener noreferrer">打开入口 ↗</a>` : ''}
                  </div>
                </article>
              `;
            }).join('') : `<div class="empty">${loading ? '正在读取云端数据仓…' : '暂无匹配数据仓'}</div>`}
          </div>
        ` : ''}
      </section>
    `;

    root.querySelector('#projects-refresh')?.addEventListener('click', () => void loadCatalog(true));
    root.querySelector('#projects-search')?.addEventListener('input', e => {
      query = e.target.value;
      render();
    });
    root.querySelector('#projects-kind-filter')?.addEventListener('change', e => {
      kindFilter = e.target.value;
      render();
    });
    root.querySelectorAll('[data-repo-copy]').forEach(btn => {
      btn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.repoCopy);
          toast('已复制命令到剪贴板');
        } catch {
          toast('复制失败，请手动复制');
        }
      };
    });
  }

  document.querySelector('.nav[data-view="projects"]')?.addEventListener('click', () => void loadCatalog(true));
  if (!root.hidden || new URLSearchParams(location.search).get('view') === 'projects') {
    void loadCatalog(true);
  } else {
    render();
  }
})();
