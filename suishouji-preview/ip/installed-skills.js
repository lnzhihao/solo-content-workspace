globalThis.AssistantSkills = [
  {
    "name": "小红书 AI 博主定位与主页包装",
    "code": "shengcai-positioning-interview",
    "contentType": "调研与运营",
    "version": "0.3.3",
    "summary": "梳理目标读者、账号方向和主页信息。",
    "inputs": "账号方向、制作条件、对标观察",
    "outputs": "账号定位与昵称、头像方向、简介",
    "module": "账号定位",
    "sourceUrl": "https://scys.com/skillhub/skills/skl_shengcai-positioning-interview",
    "prompt": "用 $shengcai-positioning-interview 基于个人助手看板的一人公司、AI内容生产与工作流方向，整理账号定位和主页包装；建议与已确认事实分开。",
    "category": "账号定位与选题",
    "steps": [
      "列出你想服务的读者、擅长的话题和每周能投入的时间。",
      "附上对标账号，粘贴任务后回答定位访谈，再从候选方案中选定主页文案。"
    ],
    "example": "我每周有 4 小时，想给刚开始独立接单的人讲 AI 工具。请先访谈我，再给出昵称、简介和头像方向。"
  },
  {
    "name": "小红书爆款采集与选题工作台搭建",
    "code": "ai-media-library",
    "contentType": "调研与运营",
    "version": "0.2.1",
    "summary": "记录素材批次和来源，把对标素材整理为选题。",
    "inputs": "真实作品链接、采集范围、合法配置",
    "outputs": "素材库、选题库、采集批次",
    "module": "抓取看板",
    "sourceUrl": "https://scys.com/skillhub/skills/skl_ai-media-library",
    "prompt": "用 $ai-media-library 的去重、批次、来源分层和选题规则处理现有素材；沿用看板，未知指标不填0。",
    "category": "账号定位与选题",
    "steps": [
      "准备同一主题的作品链接，写清平台、采集范围和批次。",
      "让 Codex 去重并保留来源，再从素材库中挑选有原作可查的选题。"
    ],
    "example": "把我附上的 12 条收纳笔记按痛点分组，合并重复链接，为每个候选选题保留原作链接。"
  },
  {
    "name": "小红书笔记生成",
    "code": "xiaohongshu-note-generation",
    "contentType": "文案",
    "version": "1.0.0",
    "summary": "按已有商品与评论，为候选人群整理标题、正文和话题。",
    "inputs": "商品信息、价格、测品卡、竞品及评论导出",
    "outputs": "标题／正文／话题／话题性笔记 Excel",
    "module": "内容生成",
    "sourceUrl": "https://scys.com/skillhub/skills/skl_xiaohongshu-note-generation",
    "prompt": "用 $xiaohongshu-note-generation 读取商品资料、测品卡与评论导出，按三个人群完成全部检查后导出 Excel。",
    "category": "文案与视频制作",
    "steps": [
      "附上商品资料、真实价格、测品卡和评论表。",
      "指定三类读者，让 Codex 分别撰写笔记，导出后逐行核对卖点与原始评论。"
    ],
    "example": "请用附件里的折叠收纳箱资料，分别给租房族、宿舍学生和搬家家庭写笔记，表格里分列标题、正文和话题。"
  },
  {
    "name": "小红书 AI 博主互动笔记生成",
    "code": "ai-media-interaction",
    "contentType": "文案",
    "version": "0.1.2",
    "summary": "围绕具体话题起草能引发讨论的笔记。",
    "inputs": "账号方向，选填已发内容",
    "outputs": "3—5 篇封面标题和短正文",
    "module": "内容生成",
    "sourceUrl": "https://scys.com/skillhub/skills/skl_ai-media-interaction",
    "prompt": "用 $ai-media-interaction 按一人公司、AI内容生产和工作流方向写3篇互动笔记，不编造使用成绩或付费经历。",
    "category": "文案与视频制作",
    "steps": [
      "写下账号方向，以及你想和读者讨论的具体问题。",
      "让 Codex 围绕问题生成几篇短笔记，挑出最贴近自己口吻的一篇。"
    ],
    "example": "我的账号记录一人公司的日常。围绕“每周复盘要花多久”写 3 篇短笔记，每篇留一个读者能回答的问题。"
  },
  {
    "name": "视频复刻一锅出",
    "code": "jimeng-remake-storyboard",
    "contentType": "视频",
    "version": "1.0.0",
    "summary": "从参考视频拆出主体、镜头与可执行分镜。",
    "inputs": "可读取的原片、音频字幕、指定范围",
    "outputs": "完整资产图与全片分镜组两份TXT",
    "module": "视频制作",
    "sourceUrl": "https://scys.com/skillhub/skills/skl_jimeng-remake-storyboard",
    "prompt": "用 $jimeng-remake-storyboard 分析所选原片，输出完整资产图提示词与全片分镜组提示词，每组不超过15秒，未核实对白明确标注。",
    "category": "文案与视频制作",
    "steps": [
      "附上可读取的参考视频，标明需要拆解的时间段，有字幕时一并提供。",
      "让 Codex 按镜头整理资产与分镜提示词，对照原片核对动作、时长和对白。"
    ],
    "example": "请拆解附件视频的前 30 秒，列出人物和道具，再给两组各 15 秒的分镜提示词。"
  },
  {
    "name": "花叔长文转 X 内容",
    "code": "huashu-article-to-x",
    "contentType": "文案",
    "version": "1.0.0",
    "summary": "把长文整理成适合 X 阅读的多条内容。",
    "inputs": "已完成的长文",
    "outputs": "200—500字 X 短文",
    "module": "内容分发",
    "sourceUrl": "https://github.com/alchaincyf/huashu-skills/tree/004c808335f1fa228cd0a78061e5ece6bc505fbe/huashu-article-to-x",
    "prompt": "用 $huashu-article-to-x 将所选长文浓缩为200—500字，保留来源事实和个人表达，不增加未经证实的经历或效果。",
    "category": "文案与视频制作",
    "steps": [
      "贴入长文原稿，指出要保留的事实、出处和个人观点。",
      "让 Codex 提炼为适合 X 的短文，发布前对照原稿核实引语和数字。"
    ],
    "example": "把我附上的复盘文章改写成一条约 300 字的 X 短文，保留试验结果和原始链接。"
  },
  {
    "name": "页面Logo",
    "code": "anxiaosheng-page-logo",
    "contentType": "图片",
    "version": "1.1.1",
    "summary": "为应用或网页设计原创标识，检查小尺寸效果。",
    "inputs": "品牌名、用途、交付格式",
    "outputs": "原创图形标志或组合标志资产",
    "module": "品牌资产",
    "sourceUrl": "https://scys.com/skillhub/skills/skl_anxiaosheng-page-logo",
    "prompt": "用 $anxiaosheng-page-logo 为个人助手看板提出适合白绿界面与小尺寸导航的Logo方案，保留现有品牌名，明确实际生成格式。",
    "category": "品牌与界面设计",
    "steps": [
      "给出品牌名、使用位置、底色和需要的文件格式。",
      "让 Codex 出标识方案，再在实际导航尺寸下检查轮廓和辨识度。"
    ],
    "example": "为“个人助理”设计白底绿色标识，放在 24 像素高的导航栏里，同时给出图形和带名称的组合方案。"
  },
  {
    "name": "生财网页设计规范",
    "code": "scys-design",
    "contentType": "通用工具",
    "version": "0.27.2",
    "summary": "检查宿主样式、组件状态、键盘操作、窄屏与亮暗主题。此规范已用于审核作品资料的来源展开和复制操作。",
    "inputs": "实际页面、主要操作、宿主样式和测试视口",
    "outputs": "问题位置、修订结果和浏览器验收证据",
    "module": "界面审查",
    "sourceUrl": "https://scys.com/skillhub/skills/skl_scys-design",
    "prompt": "从生财 SkillHub 取得并阅读 $scys-design。沿用宿主现有基础变量和断点。实际用键盘进入操作、检查焦点与结果提示，核对亮暗主题和窄屏，附复现证据。",
    "category": "品牌与界面设计",
    "steps": [
      "提供页面地址或本地入口，指出要检查的操作及桌面、手机尺寸。",
      "让 Codex 用键盘和窄屏走一次操作，修订后用相同步骤复验。"
    ],
    "example": "检查稿件预览页：用键盘打开详情并返回，在 390 像素宽的手机上确认复制按钮可见。"
  }
];

 globalThis.AssistantAgents = [
    {
      "code": "sample",
      "contentType": "调研与运营",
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
      "contentType": "视频",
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
      "contentType": "视频",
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
      "contentType": "调研与运营",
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
      "contentType": "通用工具",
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
