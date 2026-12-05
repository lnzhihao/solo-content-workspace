(() => {
  const PROFILE_RECORD_ID = 'linzhihao-bio-profile-v1';
  const PROFILE_TYPE = '个人履历';
  const WORK_TYPE = '作品集条目';
  const WORKS_SEEDED_ID = 'linzhihao-portfolio-seeded-v1';

  const CATEGORIES = ['AI 产品与工具', '增长与数据看板', '内容与矩阵系统', 'AIGC 视频与图文', '其他作品'];

  const DEFAULT_BIO = {
    name: '林志豪',
    alias: '西沙 / xisha',
    headline: 'AI 增长与全栈工作流实践者 · 内容矩阵与个人 Agent 工具构建者',
    location: '中国',
    availability: '持续打造 AI 增长系统、内容生产自动化与轻量化全栈产品',
    summary: '专注把 AI Agent、数据采集分析与内容运营闭环落地为真正顺手的业务系统。擅长从 0 到 1 梳理增长与生产痛点，用全栈原型 + 自动化工作流交付数据看板、矩阵协作平台、个人助理工作台以及批量 AIGC 图文/视频产线，实现高杠杆单人/小团队交付。',
    tags: ['AI Agent 工作流', '小红书/抖音增长矩阵', '全栈看板与工具', 'AIGC 图文与视频产线', 'MCP / Skill 体系'],
    contacts: [
      { label: 'GitHub', value: 'https://github.com/lnzhihao' },
      { label: '个人工作台', value: 'https://suishouji.wang/' }
    ],
    capabilities: [
      {
        title: 'AI Agent 与 Skill 工程',
        detail: '沉淀可复用的业务 Skill、多对话派单总控与 MCP 服务，组合多平台 AI 工具把重复工作转化为稳定流水线。'
      },
      {
        title: '增长数据看板与归因体系',
        detail: '搭建多源双引擎抓取、素人账号趋势分析、首触归因与内容排产看板，让选题和投放有真实数据支撑。'
      },
      {
        title: '全栈轻产品与运营自动化',
        detail: '基于 Cloudflare Workers / D1 / Node.js / SQLite 快速上线协作工具，结合企微、飞书自动化闭环日常运营与汇报。'
      },
      {
        title: 'AIGC 图文与视频工业化生产',
        detail: '建立 8 类视觉风格路由图文复刻 SOP 与本地零成本拆镜 + 数字人/AI 视频混剪管线，兼顾质感与单条成本。'
      }
    ],
    experiences: [
      {
        id: 'exp-growth-matrix',
        period: '2026 — 至今',
        role: 'AI 增长运营与内容工具负责人',
        org: 'hiCreator / 多媒体内容矩阵与增长项目',
        highlights: [
          '主导小红书素人数据矩阵与双引擎抓取看板架构升级，沉淀 1.49 万+ 热门图文样本，实现全量浏览、爆款归因与内容排产闭环。',
          '持续迭代多媒体兼职协作平台（移动端体验、企业端自动汇总计费与企微/飞书自动化催办及 22:00 图文日报机制）。',
          '设计并落地 AIGC 图文批量复刻与对标视频拆镜/数字人成片产线，用标准化 Skill 提升多账号内容稳定产出效率。'
        ]
      },
      {
        id: 'exp-solo-workbench',
        period: '2025 — 2026',
        role: '独立设计 & 全栈开发',
        org: '个人助理工作台（suishouji.wang）与 AI 工具生态',
        highlights: [
          '基于 Cloudflare Worker + D1 打造个人助理工作台，集成多平台 AI 会员配额控制、内容生产分发、技能蒸馏与跨设备交接档案。',
          '实现个人助理 MCP 协议与多套业务 Skill 库，打通 Antigravity / Codex / Grok / DeepSeek 等多模型协同工作流。'
        ]
      }
    ]
  };

  const DEFAULT_WORKS = [
    {
      id: 'work-suishouji-workbench',
      title: '个人助理工作台（suishouji.wang）',
      category: 'AI 产品与工具',
      period: '2026',
      role: '独立产品设计 & 全栈实现',
      featured: true,
      summary: '面向 AI 重度使用者与一人公司的一体化工作台。首页聚合多平台 AI 会员与配额防浪费控制台，内置内容抓取/生成/预览/分发流水线、MCP 技能中心、个人作品集与跨设备项目交接档案。',
      impact: 'Cloudflare Worker + D1 轻量化线上运行，内置 95+ 项自动化回归测试与原生 MCP 工具接入。',
      stack: ['Cloudflare Workers', 'D1', 'MCP', 'Vanilla JS'],
      url: 'https://suishouji.wang/',
      repoUrl: 'https://github.com/lnzhihao/solo-content-workspace',
      coverUrl: ''
    },
    {
      id: 'work-xhs-data-board',
      title: '小红书素人数据矩阵与双引擎抓取看板',
      category: '增长与数据看板',
      period: '2026',
      role: '核心架构优化与业务迭代',
      featured: true,
      summary: '面向内容增长团队的竞品与素人数据看板，集成万有引擎 + TikHub 双引擎轮询采数与自动切流、账号阅读趋势追踪、爆款汇总及 3:4 卡片式全量素材排产视图。',
      impact: '覆盖近 1.5 万条对标图文数据；完成 SQLite 索引与缓存优化，大幅缩短首屏加载与多维筛选响应。',
      stack: ['Node.js', 'SQLite', '双引擎采数', '增长分析'],
      url: 'https://xhs-board.jennie.im/',
      repoUrl: '',
      coverUrl: ''
    },
    {
      id: 'work-parttime-platform',
      title: '多媒体兼职协作与结算平台',
      category: '内容与矩阵系统',
      period: '2026',
      role: '产品打磨与运营自动化',
      featured: true,
      summary: '承接矩阵内容外协全流程：素材入库、任务派发、作品链接与阅读截图回传、企业端自动汇总计费（基础费 + 帖主回复 + 评论原评），并联动企微与飞书实现定时催办与 22:00 验收日报。',
      impact: '显著降低多兼职人工核对与催交成本，形成可追溯、可验收的周度内容交付节奏。',
      stack: ['Web App', '企微自动化', '飞书机器人/网页流', '结算看板'],
      url: '',
      repoUrl: '',
      coverUrl: ''
    },
    {
      id: 'work-xhs-replica-skill',
      title: 'AIGC 图文复刻与批量裂变体系（图文 Skill）',
      category: 'AIGC 视频与图文',
      period: '2026',
      role: '工作流设计与规则作者',
      featured: false,
      summary: '将爆款图文制作沉淀为标准化 Agent 流水线：自动识别 8 类视觉风格、按笔记 ID 去重派单至独立制作对话、输出精确 3:4 成品图、第一人称自然口播文案与标准六列派单表。',
      impact: '支持总控收单 + 多对话并行裂变，稳定保持风格一致性与交付规范。',
      stack: ['Agent 总控派单', '视觉风格路由', 'Prompt SOP', '批量交付'],
      url: '',
      repoUrl: '',
      coverUrl: ''
    },
    {
      id: 'work-ai-video-pipeline',
      title: '对标视频逐帧拆镜与低成本 AI 成片管线',
      category: 'AIGC 视频与图文',
      period: '2026',
      role: '生产流程与成本控制设计',
      featured: false,
      summary: '先通过本地零积分抽帧拆镜（ffmpeg / scenedetect）解析对标视频节奏与话术，再结合「关键短镜 AI 生成 + 真实产品界面 / 复用数字人底片 + 透明图文图层」合成原创推广短片。',
      impact: '在可控预算内稳定交付带货与产品宣传短片，并内置 ffprobe 解码与音画同步核验步骤。',
      stack: ['FFmpeg', 'Seedance / LibTV', 'ChatCut', '数字人混剪'],
      url: '',
      repoUrl: '',
      coverUrl: ''
    }
  ];

  function safeUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const u = new URL(value.trim());
      return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u.href : '';
    } catch {
      return '';
    }
  }

  function normalizeBio(raw = {}) {
    const base = DEFAULT_BIO;
    const tags = Array.isArray(raw.tags)
      ? raw.tags.map(t => String(t).trim()).filter(Boolean).slice(0, 12)
      : base.tags;
    const contacts = Array.isArray(raw.contacts)
      ? raw.contacts
          .filter(c => c && typeof c.label === 'string' && typeof c.value === 'string' && c.label.trim() && c.value.trim())
          .map(c => ({ label: c.label.trim().slice(0, 40), value: c.value.trim().slice(0, 300) }))
          .slice(0, 8)
      : base.contacts;
    const capabilities = Array.isArray(raw.capabilities)
      ? raw.capabilities
          .filter(c => c && typeof c.title === 'string' && c.title.trim())
          .map(c => ({ title: c.title.trim().slice(0, 60), detail: String(c.detail || '').trim().slice(0, 260) }))
          .slice(0, 8)
      : base.capabilities;
    const experiences = Array.isArray(raw.experiences)
      ? raw.experiences
          .filter(e => e && typeof e.role === 'string' && e.role.trim())
          .map((e, idx) => ({
            id: typeof e.id === 'string' && e.id.trim() ? e.id.trim().slice(0, 60) : 'exp-' + idx,
            period: String(e.period || '').trim().slice(0, 40),
            role: e.role.trim().slice(0, 80),
            org: String(e.org || '').trim().slice(0, 100),
            highlights: Array.isArray(e.highlights)
              ? e.highlights.map(h => String(h).trim()).filter(Boolean).slice(0, 8)
              : []
          }))
          .slice(0, 12)
      : base.experiences;

    return {
      name: String(raw.name || base.name).trim().slice(0, 40),
      alias: String(raw.alias ?? base.alias).trim().slice(0, 60),
      headline: String(raw.headline || base.headline).trim().slice(0, 140),
      location: String(raw.location ?? base.location).trim().slice(0, 60),
      availability: String(raw.availability ?? base.availability).trim().slice(0, 140),
      summary: String(raw.summary || base.summary).trim().slice(0, 1200),
      tags,
      contacts,
      capabilities,
      experiences
    };
  }

  function normalizeWork(raw = {}) {
    const category = CATEGORIES.includes(raw.category) ? raw.category : 'AI 产品与工具';
    const stack = Array.isArray(raw.stack)
      ? raw.stack.map(s => String(s).trim()).filter(Boolean).slice(0, 8)
      : typeof raw.stack === 'string'
        ? raw.stack.split(/[,，、/]/).map(s => s.trim()).filter(Boolean).slice(0, 8)
        : [];
    return {
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 100) : 'work-' + Math.random().toString(36).slice(2, 10),
      title: String(raw.title || '').trim().slice(0, 100),
      category,
      period: String(raw.period || '').trim().slice(0, 40),
      role: String(raw.role || '').trim().slice(0, 80),
      featured: Boolean(raw.featured),
      summary: String(raw.summary || '').trim().slice(0, 800),
      impact: String(raw.impact || '').trim().slice(0, 400),
      stack,
      url: safeUrl(raw.url || ''),
      repoUrl: safeUrl(raw.repoUrl || ''),
      coverUrl: safeUrl(raw.coverUrl || ''),
      updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : new Date().toISOString()
    };
  }

  function filterWorks(works, category = '', query = '') {
    const q = String(query || '').trim().toLowerCase();
    return [...works]
      .filter(w => {
        if (category && w.category !== category) return false;
        if (!q) return true;
        const hay = `${w.title} ${w.category} ${w.role} ${w.summary} ${w.impact} ${(w.stack || []).join(' ')}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => Number(b.featured) - Number(a.featured));
  }

  function buildIntroCopy(bio, works) {
    const b = normalizeBio(bio);
    const lines = [
      `# ${b.name}${b.alias ? `（${b.alias}）` : ''}`,
      b.headline,
      '',
      b.summary,
      ''
    ];
    if (b.tags.length) lines.push(`**核心方向**：${b.tags.join(' / ')}`, '');
    if (b.experiences.length) {
      lines.push('## 核心履历');
      for (const exp of b.experiences) {
        lines.push(`- **${exp.role}** · ${exp.org}${exp.period ? `（${exp.period}）` : ''}`);
        for (const h of exp.highlights) lines.push(`  - ${h}`);
      }
      lines.push('');
    }
    const topWorks = filterWorks(works).slice(0, 5);
    if (topWorks.length) {
      lines.push('## 代表作品');
      for (const w of topWorks) {
        lines.push(`- **${w.title}**（${w.category}${w.period ? ' · ' + w.period : ''}）：${w.summary}${w.impact ? ' 成果：' + w.impact : ''}${w.url ? ' ' + w.url : ''}`);
      }
      lines.push('');
    }
    if (b.contacts.length) {
      lines.push('## 联系与主页');
      for (const c of b.contacts) lines.push(`- ${c.label}：${c.value}`);
    }
    return lines.join('\n').trim();
  }

  globalThis.PortfolioUtils = {
    PROFILE_RECORD_ID,
    PROFILE_TYPE,
    WORK_TYPE,
    WORKS_SEEDED_ID,
    CATEGORIES,
    DEFAULT_BIO,
    DEFAULT_WORKS,
    safeUrl,
    normalizeBio,
    normalizeWork,
    filterWorks,
    buildIntroCopy
  };
})();
