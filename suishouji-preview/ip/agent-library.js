function mountAgentLibrary(container, openSkill) {
  const agents = [
    {
      "code": "sample",
      "name": "对标账号采样",
      "category": "素材调研",
      "summary": "把一批对标作品整理成可核对的数据表，方便比较同类账号。",
      "inputs": "账号或关键词、平台、采样范围、可用的数据来源。",
      "outputs": "带原作链接、采样时间和互动指标的样本表。",
      "steps": [
        "圈定账号与采样数量，说明按时间还是热度取样。",
        "复制任务到 Codex，附上材料；拿到表格后，抽查原作并核对缺失值。"
      ],
      "links": [
        {
          "code": "ai-media-library",
          "use": "按批次整理素材和选题，保留作品来源。"
        }
      ],
      "tags": "抖音 小红书 采集 数据",
      "prompt": "请先核对授权的数据来源及计费，从指定账号或关键词采集小样本，保留作品原链接、采样时间、点赞、评论、分享和收藏。区分置顶、缺失指标和点赞排序偏差；不要编造播放、成交或转化。"
    },
    {
      "code": "plan",
      "name": "原创粤语剧情策划",
      "category": "内容策划与制作",
      "summary": "从生活冲突出发，为原创角色写出三个可供选择的粤语短剧方案。",
      "inputs": "原作链接或情节摘要、原创角色设定、目标受众。",
      "outputs": "三份短剧大纲，含开场、冲突、反转及粤语台词释义。",
      "steps": [
        "提供角色关系和一个生活场景，标明哪些元素可以参考。",
        "把任务和材料交给 Codex，选定大纲后由熟悉粤语的人校对对白。"
      ],
      "links": [
        {
          "code": "ai-media-library",
          "use": "需要从多个对标样本中筛选冲突或选题时使用。"
        }
      ],
      "tags": "粤语 剧情 猫咪 选题",
      "prompt": "参考已确认的公开样本的冲突结构，为原创猫咪角色策划三个粤语生活短剧：写清人物关系、开场钩子、冲突升级、反转及普通话释义。不要照搬现有台词、角色形象或完整情节；粤语表达请人工校对。"
    },
    {
      "code": "short",
      "name": "单条短片制作清单",
      "category": "内容策划与制作",
      "summary": "将已选定的原创剧本拆为可交付的镜头、配音、字幕和质检事项。",
      "inputs": "定稿剧本、角色参考、目标时长和发布规格。",
      "outputs": "逐镜头制作清单及导出前的检查项。",
      "steps": [
        "附上剧本和可用素材，指定画幅、时长和角色一致性要求。",
        "复制任务到 Codex，按镜头核对制作物，并为每项记录实际进度。"
      ],
      "links": [
        {
          "code": "jimeng-remake-storyboard",
          "use": "提供参考视频时，用它拆镜头和整理分镜提示词。"
        }
      ],
      "tags": "分镜 视频 字幕 样片",
      "prompt": "围绕给定的原创脚本列出分镜、角色一致性、素材来源、画面与配音、字幕、导出规格和质检清单。逐项标记真实完成、待制作或失败，不能把模板内容说成已生成成片。"
    },
    {
      "code": "dispatch",
      "name": "账号矩阵与分发准备",
      "category": "运营与交接",
      "summary": "为多个账号安排内容版本和发布顺序，梳理授权、排期和回填事项。",
      "inputs": "账号与平台、账号定位、待发稿件、授权情况和可用时段。",
      "outputs": "按账号整理的分发计划、发布前检查表与回填字段。",
      "steps": [
        "列出每个账号的定位和待发版本，把授权状态与时段写清楚。",
        "交给 Codex 整理分发计划，再到平台分发页核对排期并登记实际回执。"
      ],
      "links": [
        {
          "code": "shengcai-positioning-interview",
          "use": "账号人设还未确定时，先梳理读者与主页定位。"
        },
        {
          "code": "huashu-article-to-x",
          "use": "需要为 X 准备长文的短版本时使用。"
        }
      ],
      "tags": "账号 抖音 小红书 发布",
      "prompt": "为已授权账号整理平台、人设、内容版本、排期与发布前检查。没有平台授权或设备连接时明确标记待发布，不声称系统已完成发布；保留发布结果和人工回填入口。"
    },
    {
      "code": "handoff",
      "name": "版本交接记录",
      "category": "运营与交接",
      "summary": "把一次开发或发布整理成交接记录，让下一位协作者知道做到哪里。",
      "inputs": "仓库规范、改动或 PR、测试结果、部署记录和待办。",
      "outputs": "包含改动范围、验证证据、版本和下一步的交接说明。",
      "steps": [
        "收集本次改动、测试和部署证据，标出尚待确认的事项。",
        "复制任务到 Codex，核对完成状态，再把确认后的版本说明存入对话记录。"
      ],
      "links": [
        {
          "code": "scys-design",
          "use": "涉及页面改动时，用它补充键盘、桌面与手机的界面验收证据。"
        }
      ],
      "tags": "Codex 代码 API 交接",
      "prompt": "请读取仓库 AGENTS.md 和最新 Codex 对话记录，写明本次目标、源码及 API 改动、测试证据、部署版本、未解决事项和下一步；把已完成、待配置与计划分开，不写密钥。"
    }
  ];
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
