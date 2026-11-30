const handoffEditorFields = [...knowledgeFields, 'api', 'minutes', 'source'];
Object.assign(knowledgeLabels, {api:'代码与 API 接口', minutes:'会议纪要与关键决定', source:'来源或 Codex 对话 ID'});
const archiveProject = {id:'solo-workspace-project', name:'个人助手看板', createdAt:'2026-12-01'};
const projectName = record => state.projects.find(project => project.id === record.projectId)?.name ?? archiveProject.name;
const allHandoffs = () => [...releasedHandoffs, ...state.handoffs].sort((a,b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
const handoffDateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit',
});
function handoffDate(record) {
  const date = new Date(record.updatedAt || record.createdAt || '');
  return Number.isNaN(date.getTime()) ? '未记录日期' : handoffDateFormat.format(date);
}
let selectedHandoff = '';

$('#handoffs').innerHTML = `
  <div class="panel handoff-layout">
    <div class="panel-head">
      <div><h2>项目交接</h2><p>换一台电脑，也能找到最近的改动、决定和任务。</p></div>
      <button class="primary" type="button" id="handoff-new">新增记录</button>
    </div>
    <div class="handoff-columns">
      <div class="handoff-library">
        <label>搜索记录<input id="handoff-search" type="search" placeholder="关键词、接口或版本"></label>
        <label>记录范围<select id="handoff-filter"><option value="all">全部记录</option><option value="release">发布记录</option><option value="workspace">我的记录</option></select></label>
        <div id="handoff-count" class="muted" aria-live="polite"></div>
        <div id="handoff-list" aria-label="交接记录列表"></div>
      </div>
      <div class="handoff-detail" id="handoff-detail"></div>
    </div>
    <p class="muted handoff-storage">发布记录随代码上线，各电脑都能查看。我的记录保存在当前工作区，可导出交接。</p>
  </div>
  <dialog id="handoff-editor" aria-labelledby="handoff-editor-title">
    <form id="handoff-form">
      <div class="panel-head"><h2 id="handoff-editor-title">新增记录</h2><button class="secondary" id="handoff-cancel" type="button">关闭</button></div>
      <label>所属项目<select id="handoff-project" required></select></label>
      <label>交接标题<input id="handoff-title" maxlength="200" required></label>
      <div class="handoff-form-grid">
        ${handoffEditorFields.map(key => `<label>${knowledgeLabels[key]}<textarea id="handoff-${key}" rows="2" maxlength="10000"></textarea></label>`).join('')}
      </div>
      <button class="primary" type="submit">保存记录</button>
    </form>
  </dialog>`;

const pinnedHandoff = record => releasedHandoffs.includes(record);
const detailOrder = ['solution','api','minutes','openIssues','nextSteps','tests','goal','principles','tradeoffs','modules','version','source'];
function renderHandoffs() {
  const query = $('#handoff-search').value.trim().toLowerCase();
  const filter = $('#handoff-filter').value;
  const matches = allHandoffs().filter(record => {
    const kind = pinnedHandoff(record) ? 'release' : 'workspace';
    return (filter === 'all' || filter === kind) &&
      [projectName(record), record.title, ...handoffEditorFields.map(key => record[key])]
        .join(' ').toLowerCase().includes(query);
  });
  const current = matches.find(record => record.id === selectedHandoff) ?? matches[0];
  selectedHandoff = current?.id ?? '';
  $('#handoff-count').textContent = `${matches.length} 条记录`;
  $('#handoff-list').innerHTML = matches.map(record => `
    <button type="button" class="handoff-option" data-record="${esc(record.id)}" ${record === current ? 'aria-current="true"' : ''}>
      <strong>${esc(record.title)}</strong>
      <small>${esc(handoffDate(record))} · ${pinnedHandoff(record) ? '发布记录' : '我的记录'}</small>
    </button>`).join('');
  const detail = $('#handoff-detail');
  if (!current) {
    detail.innerHTML = '<div class="empty">没有符合条件的记录</div>';
    return;
  }
  const sections = detailOrder.filter(key => current[key]).map(key => `
    <div class="handoff-section"><h4>${knowledgeLabels[key]}</h4><p>${esc(current[key])}</p></div>`).join('');
  const releaseLink = pinnedHandoff(current) && current.releaseUrl
    ? `<a href="${esc(current.releaseUrl)}" target="_blank" rel="noopener noreferrer">查看 GitHub 变更</a>` : '';
  detail.innerHTML = `
    <div class="handoff-detail-head">
      <small>${esc(projectName(current))} · ${esc(handoffDate(current))}</small>
      <h3>${esc(current.title)}</h3>
      ${releaseLink}
    </div>
    ${sections || '<p class="muted">这条记录只有标题。</p>'}
    <div class="row-actions handoff-actions">
      <button class="primary" type="button" data-handoff-action="copy">复制交接给 Codex</button>
      <button class="secondary" type="button" data-handoff-action="markdown">下载 Markdown</button>
      <button class="secondary" type="button" data-handoff-action="json">下载 JSON</button>
      ${pinnedHandoff(current) ? '' : '<button class="secondary" type="button" data-handoff-action="edit">编辑</button><button class="secondary" type="button" data-handoff-action="delete">删除</button>'}
    </div>`;
}

function handoffMarkdown(record) {
  const sections = detailOrder.filter(key => record[key])
    .map(key => `## ${knowledgeLabels[key]}\n\n${record[key]}`)
    .join('\n\n');
  return `# ${record.title}\n\n项目：${projectName(record)}\n日期：${handoffDate(record)}\n${record.releaseUrl || ''}\n\n${sections}\n`;
}

const handoffEditor = $('#handoff-editor');
let editedHandoffId = null;
function openHandoffEditor(record) {
  editedHandoffId = record?.id ?? null;
  $('#handoff-form').reset();
  $('#handoff-editor-title').textContent = record ? '编辑记录' : '新增记录';
  $('#handoff-project').innerHTML = state.projects.map(project => `<option value="${esc(project.id)}">${esc(project.name)}</option>`).join('');
  if (record) $('#handoff-project').value = record.projectId;
  $('#handoff-title').value = record?.title ?? '';
  for (const key of handoffEditorFields) $(`#handoff-${key}`).value = record?.[key] ?? '';
  handoffEditor.showModal();
}

$('#handoff-new').onclick = () => openHandoffEditor();
$('#handoff-cancel').onclick = () => handoffEditor.close();
$('#handoff-search').oninput = renderHandoffs;
$('#handoff-filter').onchange = renderHandoffs;
$('#handoff-list').onclick = event => {
  const button = event.target.closest('[data-record]');
  if (!button) return;
  selectedHandoff = button.dataset.record;
  renderHandoffs();
  $('#handoff-list [aria-current]')?.focus({preventScroll:true});
};
$('#handoff-form').onsubmit = event => {
  event.preventDefault();
  const values = {
    projectId:$('#handoff-project').value,
    title:$('#handoff-title').value.trim(),
    updatedAt:new Date().toISOString(),
  };
  for (const key of handoffEditorFields) values[key] = $(`#handoff-${key}`).value.trim();
  if (!values.projectId || !values.title) return;
  if (unsafeKnowledge(JSON.stringify(values))) {
    toast('请勿填写密钥或密码');
    return;
  }
  const previous = state.handoffs.find(record => record.id === editedHandoffId);
  const record = previous ?? {id:id(), createdAt:values.updatedAt};
  Object.assign(record, values);
  if (!previous) state.handoffs.push(record);
  save();
  selectedHandoff = record.id;
  $('#handoff-search').value = '';
  $('#handoff-filter').value = 'workspace';
  handoffEditor.close();
  renderHandoffs();
  toast('记录已保存');
};
$('#handoff-detail').onclick = async event => {
  const action = event.target.closest('[data-handoff-action]')?.dataset.handoffAction;
  const record = allHandoffs().find(item => item.id === selectedHandoff);
  if (!action || !record) return;
  if (action === 'copy') {
    const text = handoffMarkdown(record);
    try {
      await navigator.clipboard.writeText(text);
      toast('交接内容已复制');
    } catch {
      const field = $('#handoff-detail .handoff-copy') || document.createElement('textarea');
      field.className = 'handoff-copy';
      field.readOnly = true;
      field.setAttribute('aria-label','可复制的交接内容');
      field.value = text;
      $('#handoff-detail').append(field);
      field.select();
      toast('已选中交接内容，可按 Ctrl+C 复制');
    }
  }
  if (action === 'markdown') downloadKnowledge('Codex 交接记录.md', handoffMarkdown(record), 'text/markdown');
  if (action === 'json') downloadKnowledge('Codex 交接记录.json', JSON.stringify(record,null,2), 'application/json');
  if (action === 'edit' && !pinnedHandoff(record)) openHandoffEditor(record);
  if (action === 'delete' && !pinnedHandoff(record) && confirm('删除这条记录？')) {
    state.handoffs = state.handoffs.filter(item => item.id !== record.id);
    save();
    renderHandoffs();
  }
};
