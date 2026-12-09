globalThis.ViralCoverStyles = {
  meta: {
    version: '2026.12.09.20',
    sampleCount: 85,
    aspect34Count: 76,
    aspect916Count: 9,
    skillUrl: 'https://work.suishouji.wang/skills/xhs-viral-cover-lab/SKILL.md',
    syncCommand: 'mkdir -p ~/.gemini/config/skills/xhs-viral-cover-lab && curl -fsSL https://work.suishouji.wang/skills/xhs-viral-cover-lab/SKILL.md -o ~/.gemini/config/skills/xhs-viral-cover-lab/SKILL.md',
    dualRatioNote: '9:16 视频（1080×1920）主标题与核心卡片锁死中间 3:4 安全区（y: 240..1680px），上下各留 240px 纯底延展，小红书瀑布流裁切 0 丢字。'
  },
  dualRatioRule: {
    canvas: '1080 × 1920 (9:16)',
    safeCenter: 'x: 56..1024px, y: 240..1680px (1080 × 1440 / 3:4)',
    topPad: '0..240px（仅微网格/体积光，避开刘海）',
    bottomPad: '1680..1920px（留白给平台进度条与标题）'
  },
  styles: [
    {
      id: 'A1-obsidian-data-card',
      code: 'A1',
      name: '深色曜石极简数据卡（AI博主合规首选）',
      track: 'ai-dark',
      trackLabel: 'AI博主深色合规 · 零数字人',
      sampleCount: 14,
      samplePct: '16.5% 基因融合',
      sampleRefs: ['#20 Maggie一张表', '#42 飞书体系', '#17 61万数据证言', 'guizang-social-card'],
      bestFor: 'AI 工具测评、自动化看板、SaaS 实操演示、一人公司提效',
      aspectSupport: '9:16 主出片 + 3:4 中心安全区',
      palette: ['#06080F', '#E5C67E', '#F8FAFC', '#34D399'],
      typography: '主标 FZLTTHK--GBK1-0 (72px) + 副标 PingFang SC (32px) · 全图文字块 ≤ 2 处',
      layoutSpec: '上 35% 瓷白+香槟金双行钩子大字（≤12字）+ 6px 左金竖线副标；下 65% 放 1 张高密暗黑 AI 看板/终端实录截图。严禁多胶囊与数字人。',
      preview: {
        theme: 'a1-obsidian',
        topTitleWhite: 'AI 三步出看板',
        topTitleGold: '3分钟搞定一天活',
        subLine: '洗表 · 公式 · 自动周报 · 效率 60×',
        cardHeader: 'AI WORKFLOW · LIVE',
        cardMetric: '60×',
        cardMetricLabel: '平均耗时 6h → 3min'
      },
      promptTemplate: '按 xhs-viral-cover-lab 规范生成 A1 深色曜石极简封面（1080×1920，核心内容锁在 y:240..1680px 3:4 安全区）：深黑曜石 #06080F 微网格基底 + 顶部暖金体积光；顶部仅放 2 处文字——72px 瓷白+香槟金 #E5C67E 双行主标题「{{主标题}}」与带 6px 左金竖线副标题「{{副标题}}」；下方放 1 张高密暗黑 AI 看板实录卡（含发光折线与实测效率数字）。严禁数字人像、严禁多胶囊堆砌、严禁孤字换行。',
      cssTokens: 'background: radial-gradient(circle at 50% 18%, rgba(229,198,126,.16), transparent 55%), #06080F;\ncolor: #F8FAFC; accent: #E5C67E; success: #34D399;\nsafe-box: padding: 240px 56px; /* 保证3:4裁切完整 */'
    },
    {
      id: 'A2-tier-ranking-matrix',
      code: 'A2',
      name: '暗黑「从夯到拉」AI 测评评级矩阵',
      track: 'ai-dark',
      trackLabel: 'AI博主深色合规 · 高互动榜单',
      sampleCount: 4,
      samplePct: '4.7% 高互动爆款',
      sampleRefs: ['#29 池骋知道吗', '#85 阿尔法Flava', '#44/#55 薛洋'],
      bestFor: 'AI 工具横评、出海建联渠道盘点、视频/生图模型排行',
      aspectSupport: '9:16 主出片 + 3:4 中心安全区',
      palette: ['#06080F', '#FB7185', '#F59E0B', '#34D399'],
      typography: '主标 FZLTTHK--GBK1-0 (68px 瓷白+香槟金) + 阶梯左侧等级粗黑 30px',
      layoutSpec: '顶部仅保留「{{主题}} 从夯到拉」双色大字；中下部占 68% 高度呈现 4 档暗黑玻璃阶梯（夯爆了/顶级/实用/劝退），每行摆 2–4 个清晰深色标签卡，引发评论区站队讨论。',
      preview: {
        theme: 'a2-ranking',
        topTitleWhite: '2026 AI 剪辑工具',
        topTitleGold: '从夯到拉实测！',
        tiers: [
          { rank: '夯爆了', color: '#FB7185', items: ['Google Flow', 'Remotion 60FPS'] },
          { rank: '顶级', color: '#F59E0B', items: ['Gemini 生图', 'MiniMax 男声'] },
          { rank: '实用', color: '#34D399', items: ['FFmpeg 终混', 'Ego 实录'] },
          { rank: '劝退', color: '#64748B', items: ['纯静态 PPT', '高价盲抽'] }
        ]
      },
      promptTemplate: '按 xhs-viral-cover-lab 规范生成 A2 暗黑「从夯到拉」评级封面（1080×1920，3:4 安全区内）：#06080F 深色曜石底 + 顶部双色主标题「{{主题}} 从夯到拉！」；下方 4 阶暗黑玻璃评级表（夯爆了 #FB7185 / 顶级 #F59E0B / 实用 #34D399 / 劝退 #64748B），右侧排列清晰标签块，保留 1.5px 暗金细边框。零数字人像、零杂乱贴纸。',
      cssTokens: 'background: #06080F;\ntiers: #FB7185 (夯) | #F59E0B (顶级) | #34D399 (实用) | #64748B (劝退);\ncard-border: 1.5px solid rgba(229,198,126,.22);'
    },
    {
      id: 'A3-split-workflow-proof',
      code: 'A3',
      name: '高反差双栏对比 / 四宫格工作流卡',
      track: 'ai-dark',
      trackLabel: 'AI博主深色合规 · 实证对比',
      sampleCount: 7,
      samplePct: '8.2% 对比拼贴',
      sampleRefs: ['#22 四宫格AI自媒体', '#42 上下飞书体系', '#07/#23 强对比'],
      bestFor: '效率前后对比（6小时→3分钟）、旧方式痛点 vs AI 新工作流',
      aspectSupport: '9:16 & 3:4',
      palette: ['#06080F', '#FB7185', '#E5C67E', '#34D399'],
      typography: '中缝跨屏巨字 FZLTTHK--GBK1-0 (64px 上金下白) + 分屏角标 26px',
      layoutSpec: '上下双栏（或 2×2 四格）：上区珊瑚红微暗调展示「传统低效/脏数据痛点」，下区香槟金+翡翠绿展示「AI 真实界面成果」，中缝压一条瓷白+香槟金强对比大字。',
      preview: {
        theme: 'a3-split',
        beforeLabel: 'BEFORE · 手动 6 小时',
        beforeText: '表格错乱 · 逐条发信',
        midTitleGold: '一旦跑通工作流',
        midTitleWhite: '一个人顶一支团队',
        afterLabel: 'AFTER · AI 3 分钟',
        afterText: '自动建池 · 60FPS 成片'
      },
      promptTemplate: '按 xhs-viral-cover-lab 规范生成 A3 暗黑双栏对比封面（1080×1920，核心落 y:240..1680px）：上半区深红灰暗调终端报错界面（标注 {{旧痛点}}），下半区亮金翡翠绿暗黑 AI 看板成果（标注 {{新成果}}），中缝横跨 2 行瓷白+香槟金 #E5C67E 巨字「{{主标题}}」。零数字人、零花哨贴纸。',
      cssTokens: 'before-accent: #FB7185; after-accent: #34D399;\nmid-banner: linear-gradient(180deg, transparent, rgba(6,8,15,.92), transparent);'
    },
    {
      id: 'A4-cinema-three-strip',
      code: 'A4',
      name: '暗夜电影三格金句分镜卡',
      track: 'ai-dark',
      trackLabel: 'AI博主深色合规 · 情绪共鸣',
      sampleCount: 4,
      samplePct: '4.7% 电影剧场',
      sampleRefs: ['#84 Momo三格暗夜', '#49 极简暗黑', '#19 情绪背影'],
      bestFor: '一人公司认知破局、深夜搞钱复盘、AI 时代职业转型',
      aspectSupport: '3:4 & 9:16',
      palette: ['#120C09', '#F59E0B', '#E5C67E', '#F8FAFC'],
      typography: '主视觉居中粗黑/粗宋 48px + 角落刷漆感金字 68px + 细距英文副标',
      layoutSpec: '三段 2.39:1 横幅电影暗调画面（暖台灯工作台 / 居中亮金便签或核心金句块 / 深夜终端微光），借由明暗对比与 4–6 字黄金核心词制造强烈电影停顿感。',
      preview: {
        theme: 'a4-cinema',
        topTag: '一人公司 · 001',
        centerCardTitle: '先跑起来',
        centerSub: 'STOP OVERTHINKING · AI WORKFLOW',
        bottomGold: '拒绝内耗'
      },
      promptTemplate: '按 xhs-viral-cover-lab 规范生成 A4 暗夜电影三格分镜封面（1080×1920，核心落 3:4 中心区）：深暖咖暗夜摄影棚影调 #120C09，三段电影宽银幕横格，上格深夜桌面暖台灯与笔记本微光，中格聚光灯聚焦一张亮琥珀金卡片写「{{4字核心结论}}」配极简英文副标，下格手部敲击键盘或数据完成画面配角落粗金手写字「{{情绪短句}}」。',
      cssTokens: 'background: #120C09; spotlight: radial-gradient(circle, rgba(245,158,11,.24), transparent 62%);\ncenter-card: background:#F59E0B; color:#120C09;'
    },
    {
      id: 'B1-bicolor-closeup',
      code: 'B1',
      name: '双色撞色大字报特写（85张第一大类）',
      track: 'xhs-viral',
      trackLabel: '小红书高点击实战 · 占比 41.2%',
      sampleCount: 35,
      samplePct: '41.2% (35/85)',
      sampleRefs: ['#02 都灵', '#10 静思', '#28 本自聚足', '#68 茵茵', '#82 猫油饼'],
      bestFor: '真人口播分享、痛点劝退、经验直抒胸臆、泛干货起号',
      aspectSupport: '3:4 & 9:16',
      palette: ['#FFFFFF', '#FACC15', '#EF4444', '#111827'],
      typography: 'FZLTTHK--GBK1-0 特粗黑体 (75% 白 + 25% 亮黄/红底胶囊) + 4px 深黑描边',
      layoutSpec: '真实环境近景表情占 65%+，上/下分置 2 组高反差大字，总字数严格 ≤14 字；通过 1 个红底/黄字高亮词制造视觉落点，0.8 秒读完。',
      preview: {
        theme: 'b1-bicolor',
        topLine: '暂时别盲目干',
        bottomWhite: '先把这',
        bottomHighlight: '3个坑避开'
      },
      promptTemplate: '按 85 张爆款第一流派（占比 41.2%）制作 B1 双色大字报封面：真实自然光线近景人像占 65%，上方放一行 6 字亮黄黑描边大字「{{痛点钩子}}」，下方放瓷白+亮黄/红底高亮关键词「{{利益结果}}」，字体用粗黑体 FZLTTHK--GBK1-0 加 4px 黑描边与微投影，总字数 ≤14 字，无多余贴纸。',
      cssTokens: 'text-fill: #FFFFFF; highlight-fill: #FACC15; badge-bg: #EF4444;\ntext-stroke: 4px #111827; text-shadow: 0 4px 12px rgba(0,0,0,.45);'
    },
    {
      id: 'B2-real-proof-overlay',
      code: 'B2',
      name: '真实后台数据 / 实操截图证言卡',
      track: 'xhs-viral',
      trackLabel: '小红书高点击实战 · 占比 20.0%',
      sampleCount: 17,
      samplePct: '20.0% (17/85)',
      sampleRefs: ['#17 61万阅读', '#47 店铺销量', '#56 手持iPad', '#65 ¥29203'],
      bestFor: '变现复盘、实操成果晒单、工具实测展示、小红书图文首图',
      aspectSupport: '3:4 & 9:16',
      palette: ['#F8FAFC', '#16A34A', '#FACC15', '#0F172A'],
      typography: '粗黑主标 60px + 真实平台后台/收款/设备卡片圆角投影',
      layoutSpec: '实拍桌面或手持设备背景，前景直接叠加 1 张高清晰数据截图卡（阅读量/增长率/订单实录），旁配大号数字与白黄撞色结论字，用事实说话。',
      preview: {
        theme: 'b2-proof',
        topYear: '2026 实测证言',
        proofNum: '610,246',
        proofSub: '昨日阅读 · 较前日 ↑157%',
        bottomTitle: '不露脸也能跑出爆款'
      },
      promptTemplate: '按 85 张爆款第二流派（占比 20.0%）制作 B2 真实数据证言封面：实拍桌面或虚化工作环境底图，中部悬浮 1 张圆角白底真实数据后台卡片（突出大数字 {{核心数据}} 与绿色上升箭头），上下配白/翠绿黑描边粗体大字「{{结论标题}}」，增强真实可信度。',
      cssTokens: 'proof-card: background:#FFFFFF; border-radius:16px; box-shadow:0 14px 30px rgba(0,0,0,.22);\nup-trend: color:#16A34A; font-weight:800;'
    },
    {
      id: 'B3-whiteboard-mindmap',
      code: 'B3',
      name: '白板 / 手写思维导图干货底图',
      track: 'xhs-viral',
      trackLabel: '小红书高点击实战 · 占比 11.8%',
      sampleCount: 10,
      samplePct: '11.8% (10/85)',
      sampleRefs: ['#04 4分钟拆解', '#09 笑猫', '#20 一张表', '#41 7天起号'],
      bestFor: '方法论拆解、喂饭级教程、SOP 流程图、小红书收藏型笔记',
      aspectSupport: '3:4',
      palette: ['#F5F5F4', '#FDE047', '#DC2626', '#111827'],
      typography: '手写红黑框线导图背景 + 正中亮黄/黑描边粗黑体 66px',
      layoutSpec: '高信息密度的白板手绘表格或 A4 纸红黑圈画笔记铺满画面制造「干货密集」第一印象，正中压 2 行亮黄粗黑描边主标题 + 白色括号副标。',
      preview: {
        theme: 'b3-whiteboard',
        sketchText: 'Day1 定位 → Day3 拆爆款 → Day7 变现闭环',
        centerYellow: '7 天起号全流程',
        subBracket: '（附完整思维导图 · 4分钟拆解）'
      },
      promptTemplate: '按 85 张爆款第三流派（占比 11.8%）制作 B3 思维导图干货封面：俯拍真实 A4 白纸或白板手写框架（含黑笔逻辑箭头与红笔重点圈画），画面正中叠放 2 行亮黄 #FDE047 黑粗描边大字「{{教程主标}}」与白色括号副标「（{{分钟/流程副标}}）」。',
      cssTokens: 'paper-bg: #F5F5F4; ink-red: #DC2626; title-fill: #FDE047;\ntext-stroke: 4.5px #111827;'
    },
    {
      id: 'B4-editorial-bilingual',
      code: 'B4',
      name: '商业杂志双语 + 景深后置大字',
      track: 'xhs-viral',
      trackLabel: '小红书高点击实战 · 占比 9.4%',
      sampleCount: 8,
      samplePct: '9.4% (8/85)',
      sampleRefs: ['#15 AI搞钱', '#53 赛道选择', '#54 杂志宋体', '#75 个人品牌'],
      bestFor: '高端个人 IP、商业洞察、出海设计师/顾问、年度规划',
      aspectSupport: '3:4 & 9:16',
      palette: ['#1E293B', '#3B82F6', '#FACC15', '#FFFFFF'],
      typography: '后景巨型书法/粗黑体 + 前景 STSongti-SC-Black 粗宋主标 + 细体英文副标',
      layoutSpec: '人物/核心物体置于前景形成遮挡关系，背后放巨型 4 字景深底字；底部配深灰半透明通栏底条，放置衬线粗宋主标 + 英文副标，质感拉满。',
      preview: {
        theme: 'b4-editorial',
        bgMegaWord: '赛道选择',
        bottomZh: 'AI 出海如何变现？',
        bottomEn: 'How to monetize AI workflows?'
      },
      promptTemplate: '按 85 张爆款第四流派（占比 9.4%）制作 B4 商业杂志封面：高级灰/建筑光影背景，背后放 4 个超大低饱和/金色大字形成前后景深，前景摆清晰主体物，底部加半透明深灰通栏 #111827/78 放华文粗宋主标题「{{中文主标}}」与白色细体英文副标「{{English Subtitle}}」。',
      cssTokens: 'bar-bg: rgba(17,24,39,.78); zh-font: "STSongti-SC-Black", serif;\nen-font: 500 13px/1.4 Inter, sans-serif; letter-spacing: .04em;'
    }
  ],
  hookFormulas: [
    {
      id: 'H1',
      name: '年份 + 时间压缩反差',
      ratio: '30.6% (26/85)',
      pattern: '2026 + {{极短时间}} + 普通人也能跑通 {{高价值结果}}',
      viralSample: '挑战2分钟教会普通人用AI搭建自媒体账号（#22）',
      videoRewrite: '2026 三分钟建完海外达人池：不写一行代码直接出表'
    },
    {
      id: 'H2',
      name: '从夯到拉 / 阶梯盘点',
      ratio: '4.7% 高互动神器',
      pattern: '{{核心领域}} {{N}} 种玩法：从夯到拉实测！',
      viralSample: '21种Vlog：从夯到拉！（#29）/ 自媒体变现赛道从夯到拉（#85）',
      videoRewrite: 'AI 剪辑工作流从夯到拉实测：哪套真能日更出片？'
    },
    {
      id: 'H3',
      name: '反常识劝退 / 避坑警告',
      ratio: '17.6% (15/85)',
      pattern: '别再 {{低效旧习惯}}！2026 做 {{方向}} 必避这 3 个坑',
      viralSample: '别做垃圾赛道（#44）/ 2026下半年一定不要碰的赛道（#28）',
      videoRewrite: '别再手动发建联信了！2026 做海外达人必避这 3 个坑'
    },
    {
      id: 'H4',
      name: '身份痛点 + 生存系统',
      ratio: '28.2% (24/85)',
      pattern: '还在 {{具体痛点}}？你需要一套 {{自动化系统}}',
      viralSample: '你需要的不是工作而是生存系统（#52）/ 工作且加班如何找第二出路（#67）',
      videoRewrite: '还在熬夜洗表格？AI 一条指令直接出动态周报看板'
    },
    {
      id: 'H5',
      name: '实证结果数字前置',
      ratio: '47.1% (40/85)',
      pattern: '{{真实数字/对比倍率}} · {{核心动作}} 的底层拆解',
      viralSample: '15天涨粉2.8万拆解底层逻辑（#21）/ 610,246阅读（#17）',
      videoRewrite: '6 小时压缩到 3 分钟 · 效率实测 60× 的自动化工作流'
    },
    {
      id: 'H6',
      name: '一张表 / 一套体系悬念',
      ratio: '30.6% (26/85)',
      pattern: '一张表学会 {{复杂任务}}，一旦找到体系就突然起来了',
      viralSample: '一张表学会从0到1（#20）/ 一旦找到体系自媒体就突然做起来了（#42）',
      videoRewrite: '一张工作流表，跑通全自动内容工厂（附实测模板）'
    }
  ]
};
