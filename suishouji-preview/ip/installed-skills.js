globalThis.AssistantSkills = [
  {
    "name": "生财网页设计规范",
    "code": "scys-design",
    "version": "0.27.2",
    "summary": "检查宿主样式、组件状态、键盘操作、窄屏与亮暗主题。此规范已用于审核作品资料的来源展开和复制操作。",
    "inputs": "实际页面、主要操作、宿主样式和测试视口",
    "outputs": "问题位置、修订结果和浏览器验收证据",
    "module": "界面审查",
    "sourceUrl": "https://scys.com/skillhub/skills/skl_scys-design",
    "prompt": "从生财 SkillHub 取得并阅读 $scys-design。沿用宿主现有基础变量和断点。实际用键盘进入操作、检查焦点与结果提示，核对亮暗主题和窄屏，附复现证据。"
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
    "prompt": "用 $xiaohongshu-note-generation 读取商品资料、测品卡与评论导出，按三个人群完成全部检查后导出 Excel。"
  },
  {
    "name": "小红书 AI 博主定位与主页包装",
    "code": "shengcai-positioning-interview",
    "version": "0.3.3",
    "summary": "梳理目标读者、账号方向和主页信息。",
    "inputs": "账号方向、制作条件、对标观察",
    "outputs": "账号定位与昵称、头像方向、简介",
    "module": "账号定位",
    "sourceUrl": "https://scys.com/skillhub/skills/skl_shengcai-positioning-interview",
    "prompt": "用 $shengcai-positioning-interview 基于个人助手看板的一人公司、AI内容生产与工作流方向，整理账号定位和主页包装；建议与已确认事实分开。"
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
    "prompt": "用 $ai-media-interaction 按一人公司、AI内容生产和工作流方向写3篇互动笔记，不编造使用成绩或付费经历。"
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
    "prompt": "用 $ai-media-library 的去重、批次、来源分层和选题规则处理现有素材；沿用看板，未知指标不填0。"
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
    "prompt": "用 $anxiaosheng-page-logo 为个人助手看板提出适合白绿界面与小尺寸导航的Logo方案，保留现有品牌名，明确实际生成格式。"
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
    "prompt": "用 $jimeng-remake-storyboard 分析所选原片，输出完整资产图提示词与全片分镜组提示词，每组不超过15秒，未核实对白明确标注。"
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
    "prompt": "用 $huashu-article-to-x 将所选长文浓缩为200—500字，保留来源事实和个人表达，不增加未经证实的经历或效果。"
  }
];
