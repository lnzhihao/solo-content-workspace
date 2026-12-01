globalThis.AssistantSkills = [
  {
    "name": "小红书 AI 博主定位与主页包装",
    "code": "shengcai-positioning-interview",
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
