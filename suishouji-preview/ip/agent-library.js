function mountAgentLibrary(container, openSkill) {
  const agents = globalThis.AssistantAgents;
  const skillByCode = new Map(AssistantSkills.map(skill => [skill.code, skill]));
  const categories = [...new Set(agents.map(agent => agent.category))];
  container.innerHTML = `
    <section class="panel" id="agent-library">
      <div class="catalog-filters">
        <label>搜索 Agent<input id="workflow-search" type="search" placeholder="名称、用途或关联 Skill"></label>
        <label>用途<select id="agent-category"><option value="">全部用途</option>${categories.map(c => '<option>'+esc(c)+'</option>').join('')}</select></label>
      </div>
      <div class="filter-summary"><span role="status" id="agent-count"></span><button class="secondary" id="agent-reset" hidden>清除筛选</button></div>
      <div class="skill-browser">
        <div id="agent-results" role="group" aria-label="Agent 列表"></div>
        <article id="agent-detail" tabindex="-1" aria-label="Agent 详情"></article>
      </div>
      <footer><a href="https://github.com/lnzhihao/solo-content-workspace/blob/codex/ip-workbench-prototype/.agents/skills/dashboard-distillation/SKILL.md" target="_blank" rel="noopener noreferrer">查看项目规范 ↗</a></footer>
    </section>`;
  const library = container.querySelector('#agent-library');
  const search = library.querySelector('#workflow-search');
  const category = library.querySelector('#agent-category');
  const reset = library.querySelector('#agent-reset');
  const results = library.querySelector('#agent-results');
  const detail = library.querySelector('#agent-detail');
  let selected;

  function show(agent) {
    selected = agent;
    detail.hidden = !agent;
    if (!agent) {
      library.classList.remove('reading-skill');
      detail.replaceChildren();
      return;
    }
    for (const item of results.querySelectorAll('[data-agent]')) {
      item.setAttribute('aria-pressed', String(item.dataset.agent === agent.code));
    }
    const prompt = [agent.prompt, '所需材料：'+agent.inputs,
      '按任务需要选用 Skill：', ...agent.links.map(link => '$'+link.code+' · '+link.use)].join('\n');
    detail.innerHTML = `
      <button type="button" class="secondary skill-return">返回 Agent 列表</button>
      <div class="skill-meta">${esc(agent.category)} · Codex 任务模板</div>
      <h2>${esc(agent.name)}</h2><p>${esc(agent.summary)}</p>
      <dl><dt>所需材料</dt><dd>${esc(agent.inputs)}</dd><dt>产出</dt><dd>${esc(agent.outputs)}</dd></dl>
      <section class="skill-guide"><h3>怎么用</h3><ol>${agent.steps.map(step => '<li>'+esc(step)+'</li>').join('')}</ol></section>
      <section class="agent-skills"><h3>会用到的 Skill</h3>${agent.links.map(link =>
        '<div><button type="button" data-related-skill="'+esc(link.code)+'">'+esc(skillByCode.get(link.code).name)+'</button><p>'+esc(link.use)+'</p></div>').join('')}</section>
      <details class="skill-prompt"><summary>任务文本</summary><pre>${esc(prompt)}</pre></details>
      <button class="primary" data-copy-workflow>复制工作流</button><p role="status" class="agent-feedback"></p>`;
    detail.querySelector('[data-copy-workflow]').onclick = async () => {
      const feedback = detail.querySelector('.agent-feedback');
      try {
        await navigator.clipboard.writeText(prompt);
        feedback.textContent = '工作流已复制，可粘贴到 Codex';
      } catch {
        detail.querySelector('details').open = true;
        const range = document.createRange();
        range.selectNodeContents(detail.querySelector('pre'));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        feedback.textContent = '已选中任务文本，请使用系统复制';
      }
    };
  }

  function render() {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = agents.filter(agent => {
      const text = [agent.name,agent.category,agent.summary,agent.tags,agent.inputs,agent.outputs,agent.prompt,
        ...agent.links.map(link => link.code+' '+skillByCode.get(link.code).name)].join(' ').toLowerCase();
      return (!category.value || agent.category === category.value) && words.every(word => text.includes(word));
    });
    reset.hidden = !words.length && !category.value;
    library.querySelector('#agent-count').textContent = reset.hidden ? '共 '+agents.length+' 个 Agent' : '显示 '+matches.length+' / '+agents.length+' 个 Agent';
    results.innerHTML = categories.map(c => {
      const group = matches.filter(agent => agent.category === c);
      if (!group.length) return '';
      return '<section class="skill-group"><h3>'+esc(c)+' <span>'+group.length+'</span></h3>'+group.map(agent =>
        '<button type="button" aria-controls="agent-detail" data-agent="'+esc(agent.code)+'"><strong>'+esc(agent.name)+'</strong></button>').join('')+'</section>';
    }).join('') || '<p class="empty">没有匹配的 Agent</p>';
    show(matches.includes(selected) ? selected : matches[0]);
  }
  results.onclick = event => {
    const button = event.target.closest('[data-agent]');
    if (!button) return;
    show(agents.find(agent => agent.code === button.dataset.agent));
    if (matchMedia('(max-width:650px)').matches) {
      library.classList.add('reading-skill');
      detail.focus({preventScroll:true});
      window.scrollTo(0, 0);
    }
  };
  detail.addEventListener('click', event => {
    const link = event.target.closest('[data-related-skill]');
    if (link) openSkill(link.dataset.relatedSkill);
    if (event.target.closest('.skill-return')) {
      library.classList.remove('reading-skill');
      results.querySelector('[aria-pressed="true"]').focus();
    }
  });
  reset.onclick = () => { search.value = ''; category.value = ''; render(); search.focus(); };
  search.oninput = render;
  category.onchange = render;
  render();
}
