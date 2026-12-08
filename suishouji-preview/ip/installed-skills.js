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
  },
  {
    "name": "统一 Herness 执行基线",
    "code": "herness-unified",
    "contentType": "通用工具",
    "version": "2026.12.08",
    "summary": "xisha ai分身全场景执行规范：省 Token、飞书运维、短视频 1:1 复刻与先看板后飞书两段式交付。",
    "inputs": "当前任务目标、对标链接或本地素材路径",
    "outputs": "符合红线的执行步骤、产物落盘路径与核验记录",
    "module": "全局基线",
    "sourceUrl": "https://github.com/lnzhihao/solo-content-workspace",
    "prompt": "读取 ~/.gemini/config/skills/herness/SKILL.md，按 1:1 对标出片、Hi Creator 读音、先看板后飞书两段式交付与省 Token 规则执行。",
    "category": "全局规范与运维",
    "steps": [
      "按任务轻重分流，涉及飞书统一使用 ego-browser 或 lark-cli --as user。",
      "成片先传 Google Drive 并登记「内容预览」，审片定版后再同步飞书。"
    ],
    "example": "用 herness 规范拉片复刻一条 25 秒出海 BD 短视频并入库内容预览。"
  },
  {
    "name": "0 积分本地拉片与 ffmpeg 后期合成",
    "code": "ffmpeg-zero-credit-remake",
    "contentType": "视频",
    "version": "2026.12.08",
    "summary": "用 ffprobe/ffmpeg 零积分抽帧拆镜、剪气口、混音（-14~-16 LUFS）与压制单行字幕及 1.00s 封面。",
    "inputs": "本地原片 MP4、独立配音音轨、BGM 与封面 PNG",
    "outputs": "1080×1920 竖版成片 MP4 与 1.00s 无品牌封面帧",
    "module": "后期合成",
    "sourceUrl": "https://github.com/lnzhihao/solo-content-workspace",
    "prompt": "用 ~/.local/bin/ffprobe 与 ~/.local/bin/ffmpeg 做 0 积分抽帧拉片、BGM 闪避混音（-14~-16 LUFS）、安全区单行字幕与 1.00s 封面合成。",
    "category": "文案与视频制作",
    "steps": [
      "先用 ffprobe 获取原片时长、帧率与分镜时间点，零积分输出 1:1 分镜脚本。",
      "成片合成时叠加克隆配音、BGM 闪避与单行字幕，落盘 ~/Desktop/视频生成/。"
    ],
    "example": "把 BD02 的 2 段 Flow 镜头拼接，叠加 MiniMax 配音与 bgm_library 音轨导出成片。"
  },
  {
    "name": "Google Flow / Veo 3.1 图生视频",
    "code": "google-flow-veo",
    "contentType": "视频",
    "version": "2026.12.08",
    "summary": "通过 Google AI Ultra 的 Flow（Frames to Video / Veo 3.1 Fast）由 Gemini 关键帧生成动态镜头。",
    "inputs": "通过预检的 9:16 首尾关键帧 PNG 与英文镜头运镜提示词",
    "outputs": "高质量 9:16 动态视频分镜 MP4",
    "module": "视频出片",
    "sourceUrl": "https://labs.google/fx/tools/flow",
    "prompt": "在 Ego Lite 打开 labs.google/fx/tools/flow，使用 Veo 3.1 Fast（Frames to Video）上传首尾帧生成 9:16 动态镜头，完成后下载用于后期合成。",
    "category": "文案与视频制作",
    "steps": [
      "必须先通过脚本定稿与 Gemini 首尾帧一致性预检，禁止无图盲抽。",
      "在 Flow 选择 Frames to Video + Veo 3.1 Fast 逐镜生成并下载到本地。"
    ],
    "example": "把 bd02_first.png 和 bd02_last.png 传入 Google Flow 生成 6 秒竖屏镜头。"
  },
  {
    "name": "蝉镜数字人 MCP 合成",
    "code": "chanjing-digital-human",
    "contentType": "视频",
    "version": "2026.12.08",
    "summary": "调用 chanjing MCP（43 个工具）驱动定制数字人形象与音色生成口播小窗视频并核查蝉豆。",
    "inputs": "口播文稿、定制人物 ID 与音色 ID",
    "outputs": "数字人播报视频与蝉豆消耗记录",
    "module": "数字人产线",
    "sourceUrl": "https://open-api.chanjing.cc/",
    "prompt": "先调用 chanjing MCP get_user_duration 核对剩余蝉豆，再使用 create_video 合成数字人口播并记录消耗到 consume_detail。",
    "category": "文案与视频制作",
    "steps": [
      "调用 get_user_duration 与 customised_person 确认蝉豆余额和定制形象。",
      "提交 create_video 并轮询 video 查询成片下载地址，完成后叠加代码动效画面。"
    ],
    "example": "查询当前蝉豆余额与最近 15 条 consume_detail 消耗明细。"
  },
  {
    "name": "MiniMax 克隆音色 TTS 配音",
    "code": "minimax-tts-clone",
    "contentType": "视频",
    "version": "2026.12.08",
    "summary": "调用 MiniMax speech-2.8-turbo 与克隆音色 xisha_ip_20261208 生成自然清晰的口播配音，确保读准 Hi Creator。",
    "inputs": "分句口播稿（含 Hi Creator 读音标注）与 MINIMAX_API_KEY",
    "outputs": "高清晰度 MP3 配音音轨与字幕时间轴",
    "module": "配音合成",
    "sourceUrl": "https://platform.minimaxi.com/",
    "prompt": "调用 POST api.minimaxi.com/v1/t2a_v2（speech-2.8-turbo，音色 xisha_ip_20261208）生成口播音轨，并复核 Hi Creator 读音。",
    "category": "文案与视频制作",
    "steps": [
      "将稿件中 hiCreator 替换为「Hi Creator」保证英文连读清晰。",
      "批量生成每句配音后做响度均衡并对齐画面节奏。"
    ],
    "example": "为 TP-005 生成 MiniMax 克隆音色配音并核验 Hi Creator 发音。"
  },
  {
    "name": "LibTV 最低配与省分硬闸门",
    "code": "libtv-low-cost-gate",
    "contentType": "视频",
    "version": "2026.12.08",
    "summary": "LibTV 生成一律全选 480p 与最便宜 6 折模型，任何付费提交前必须先报总积分等用户确认。",
    "inputs": "生成需求、预计条数与单条时长",
    "outputs": "模型+方式+时长+条数+预计总积分报价单与幂等台账",
    "module": "省分风控",
    "sourceUrl": "https://libtv.ai/",
    "prompt": "严格遵守 LibTV 最低配铁律（480p + 首个 6 折模型 + 先报总积分确认再提交），批量生成前先落盘幂等台账。",
    "category": "全局规范与运维",
    "steps": [
      "试片走 star-video2.5-draft，口播首选 star-video2.5-flash 480p。",
      "向用户报出模型、方式、时长、条数与预计总积分，获得明确确认后再提交。"
    ],
    "example": "计算 5 条 15 秒 480p 视频在 LibTV 的预计总积分并输出确认清单。"
  },
  {
    "name": "Google Drive 20 TB 成片托管同步",
    "code": "gdrive-media-sync",
    "contentType": "通用工具",
    "version": "2026.12.08",
    "summary": "使用 scripts/upload-preview-gdrive.mjs 将成片与关键帧传入 Google Drive（0 占 D1）并登记内容预览。",
    "inputs": "本地 ~/Desktop/视频生成/ 成片 MP4、封面 PNG 与双端文案",
    "outputs": "Google Drive 文件 ID 与「内容预览 / 加工中心」线上记录",
    "module": "预览交付",
    "sourceUrl": "https://drive.google.com/drive/folders/1ltcdd4og1PctipggHrzv5RxlTThfjbzi",
    "prompt": "运行 node scripts/upload-preview-gdrive.mjs 或 sync-canvas-projects.mjs 将成片与画布帧传至 Google Drive suishouji-内容预览目录并登记看板。",
    "category": "全局规范与运维",
    "steps": [
      "先传 Google Drive（带重试退避防 403 限流），再 POST /api/media/videos 登记 workDate 与片号。",
      "切勿向 Cloudflare D1 上传大视频二进制，保持 D1 媒体占用为 0 B。"
    ],
    "example": "把新导出的 TP-011 成片上传至 Google Drive 并登记到内容预览看板。"
  },
  {
    "name": "飞书全链路 CLI 协同（lark-cli）",
    "code": "lark-cli-suite",
    "contentType": "调研与运营",
    "version": "1.0.100",
    "summary": "通过 lark-cli --as user（43 项 Scopes 全通）读写 xisha数字人内容工厂 Bitable、预制笔记 Sheet 与群消息。",
    "inputs": "应用 cli_aa30bdbd2fb81d05 用户态授权、目标 app_token / chat_id",
    "outputs": "多维表格排期同步、留存表更新与「xisha ai分身」前缀消息",
    "module": "飞书同步",
    "sourceUrl": "https://open.feishu.cn/",
    "prompt": "使用 lark-cli --as user 操作飞书 Bitable / Sheet / IM，对外发送消息首行加「xisha ai分身」前缀，仅在看板定版后同步飞书。",
    "category": "账号定位与选题",
    "steps": [
      "先运行 lark-cli auth status 确认 user DPoP token 有效。",
      "读取看板审片定版记录后，再回写多维表格并私聊 xisha 汇报。"
    ],
    "example": "读取 xisha数字人内容工厂 Bitable 的 3_日更排期与三端分发总表最新待拍条目。"
  },
  {
    "name": "万有引擎社媒采集与对账 MCP",
    "code": "everyinfra-social-mcp",
    "contentType": "调研与运营",
    "version": "2026.12.08",
    "summary": "调用 everyinfra MCP 检索抖音/小红书爆款作品，并查询账户 USD 余额与请求明细对账。",
    "inputs": "关键词或主页 secUid、平台类型与单页条数限制",
    "outputs": "真实互动指标样本与 everyinfra_get_account 余额快照",
    "module": "爆款采样",
    "sourceUrl": "https://everyinfra.com/app#usage",
    "prompt": "先调用 everyinfra_get_account 检查账户余额，再调用 everyinfra_call_api 做单页小样本采集，并把样本写入爆款素材榜或待加工库。",
    "category": "账号定位与选题",
    "steps": [
      "批量采集前先查余额与赠金到期时间，防止超额消耗。",
      "保留原链接、发布时间与真实赞评藏数，不编造未知指标。"
    ],
    "example": "用 everyinfra MCP 搜索抖音近 7 天海外达人 BD 爆款视频并查今日消耗。"
  },
  {
    "name": "Ego Lite 网页自动化与运维",
    "code": "ego-browser-ops",
    "contentType": "通用工具",
    "version": "2026.12.08",
    "summary": "使用预装的 ego-browser（已导入 Chrome 西沙 Profile 4）操作飞书网页版、Google Flow 与线上看板验收。",
    "inputs": "目标 URL 与操作步骤",
    "outputs": "实机操作结果与页面截图验收证据",
    "module": "浏览器运维",
    "sourceUrl": "https://suishouji.wang/",
    "prompt": "使用 ego-browser 打开目标网页（Google Flow / 飞书 / suishouji.wang），完成可视化操作与 1440px/390px 界面截图验收。",
    "category": "品牌与界面设计",
    "steps": [
      "使用用户已登录的 Profile 4（西沙）执行网页操作。",
      "验收后截图确认无横向溢出和报错再报告上线。"
    ],
    "example": "用 ego-browser 打开 suishouji.wang 核验手机操控与 API 接口页渲染。"
  },
  {
    "name": "多机桌面投屏与 ADB 推片操控",
    "code": "phone-multi-control",
    "contentType": "通用工具",
    "version": "2026.12.08",
    "summary": "基于本机预装 ADB + scrcpy + scripts/phone-bridge.mjs 实现多台真机同屏桌面操控与成片一键推机发布。",
    "inputs": "USB/无线 ADB 手机设备序列号、内容预览成片与平台文案",
    "outputs": "桌面平铺 scrcpy 窗口、手机相册视频文件与待发文案剪贴板",
    "module": "手机操控",
    "sourceUrl": "https://suishouji.wang/#materials",
    "prompt": "启动 node scripts/phone-bridge.mjs，在「1.5 手机操控」扫描在线设备、一键平铺投屏，并将成片推送到指定手机相册后复制平台文案手动确认发布。",
    "category": "全局规范与运维",
    "steps": [
      "在终端运行 node scripts/phone-bridge.mjs 启动本地桥接（127.0.0.1:18765）。",
      "连接多台手机后点击「一键多机平铺投屏」，推片到手机后由本人确认发布。"
    ],
    "example": "把 vid-20261208-15 推送到 1 号抖音机并复制抖音文案。"
  },
  {
    "name": "Agently 邮件与 Codex 自动化协同",
    "code": "agently-mail-codex",
    "contentType": "通用工具",
    "version": "2026.12.08",
    "summary": "结合 agently-cli 邮件收发与 codex / sync-workspace-catalog.mjs 自动同步代码仓、内容仓与消耗账单。",
    "inputs": "邮件指令或同步脚本参数",
    "outputs": "更新后的 repo-catalog.js、打包 Worker 与邮件回复",
    "module": "仓库同步",
    "sourceUrl": "https://github.com/lnzhihao/solo-content-workspace",
    "prompt": "运行 node scripts/sync-workspace-catalog.mjs --build 刷新全量代码仓、内容仓与 API 消耗基线，并重新构建部署包。",
    "category": "全局规范与运维",
    "steps": [
      "每次产出新成片或完成 API 调用后执行 sync-workspace-catalog.mjs。",
      "检查 git status 与全量单测通过后再推送 GitHub 仓库。"
    ],
    "example": "同步最新 GitHub 仓库、本地视频数量与 API 余额到看板并重建 Worker。"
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
    },
    {
      "code": "video-1to1-factory",
      "contentType": "视频",
      "name": "1:1 对标复刻与 Google Flow 出片流水线",
      "category": "内容策划与制作",
      "summary": "从爆款素材榜入队到 0 积分拉片、Gemini 生图预检、Flow Veo 出片、MiniMax 配音直出内容预览的全流程。",
      "inputs": "爆款对标视频或链接、角色设定、克隆音色配置",
      "outputs": "成片 MP4、1.00s 封面 PNG 与内容预览 Google Drive 入库记录",
      "steps": [
        "从「爆款素材榜」送入「待加工库」，启动后走 0 积分 ffprobe 拆镜写 1:1 脚本。",
        "用 Gemini 生成首尾帧并预检，再用 Google Flow Veo 3.1 Fast 出片，最后 ffmpeg 合成并传入 Google Drive。"
      ],
      "links": [
        { "code": "herness-unified", "use": "遵守 1:1 复刻、读音与先看板后飞书两段式交付规范。" },
        { "code": "google-flow-veo", "use": "使用 Veo 3.1 Fast 图生视频生成核心动态镜头。" },
        { "code": "minimax-tts-clone", "use": "生成 xisha 克隆音色清晰配音并核对 Hi Creator 读音。" },
        { "code": "ffmpeg-zero-credit-remake", "use": "完成 BGM 闪避混音、单行字幕与 1.00s 封面压制。" },
        { "code": "gdrive-media-sync", "use": "传片至 Google Drive 20 TB 并入库内容预览。" }
      ],
      "tags": "Flow Veo 复刻 成片 流水线",
      "prompt": "按「待加工库 → 1:1脚本 → Gemini生图 → Google Flow出片 → MiniMax配音与ffmpeg合成 → Google Drive内容预览」全链路制作一条 1:1 复刻成片，先看板审片定版再同步飞书。"
    },
    {
      "code": "digital-human-daily",
      "contentType": "视频",
      "name": "xisha 数字人日更 2 条工厂",
      "category": "内容策划与制作",
      "summary": "驱动蝉镜数字人小窗 + MiniMax 克隆音色 + 代码动效批量产出 TP 系列干货短视频。",
      "inputs": "飞书 Bitable 排期选题、蝉镜定制形象、MiniMax 音色",
      "outputs": "TP 系列 MP4 成片、封面与双端文案（小红书去品牌）",
      "steps": [
        "先用 lark-cli 读取 Bitable 排期，并用 chanjing MCP 核对蝉豆余额。",
        "批量生成配音与数字人小窗，压制代码动效后入库内容预览，定版后回写飞书。"
      ],
      "links": [
        { "code": "lark-cli-suite", "use": "从飞书多维表格读取日更选题并在定版后回写状态。" },
        { "code": "chanjing-digital-human", "use": "调用蝉镜 MCP 生成数字人小窗并统计蝉豆消耗。" },
        { "code": "minimax-tts-clone", "use": "统一使用 speech-2.8-turbo 克隆音色保证口播清晰。" },
        { "code": "gdrive-media-sync", "use": "零占 D1 存储上传至 Google Drive 内容预览。" }
      ],
      "tags": "数字人 蝉镜 日更 飞书",
      "prompt": "读取飞书多维表格待产选题，核对蝉镜蝉豆余额后用蝉镜数字人小窗 + MiniMax speech-2.8-turbo + 代码动效批量出片，上传 Google Drive 并登记内容预览。"
    },
    {
      "code": "multi-phone-publish",
      "contentType": "调研与运营",
      "name": "多手机同屏操控与推片发布",
      "category": "运营与交接",
      "summary": "通过本机 ADB + scrcpy 在桌面平铺操控多台真机，把内容预览成片推送到对应账号手机确认发布。",
      "inputs": "在线 Android 手机列表、内容预览已通过成片、平台文案",
      "outputs": "多机桌面同屏窗口、手机相册成片与发布回执状态",
      "steps": [
        "启动 scripts/phone-bridge.mjs，在「1.5 手机操控」刷新设备并平铺 scrcpy 窗口。",
        "从发布队列一键推片到指定手机相册并复制文案，在桌面窗口完成真人刷号与发布确认。"
      ],
      "links": [
        { "code": "phone-multi-control", "use": "通过本地桥接枚举设备、拉起多机投屏并推送视频。" },
        { "code": "lark-cli-suite", "use": "发布完成后按留存规范同步回填飞书留存表。" }
      ],
      "tags": "手机操控 scrcpy ADB 多机 发布",
      "prompt": "使用 scripts/phone-bridge.mjs 与「1.5 手机操控」连接多台手机并平铺 scrcpy 桌面窗口，将已审片成片推送至目标手机相册并复制对应平台文案。"
    },
    {
      "code": "repo-content-sync",
      "contentType": "通用工具",
      "name": "代码仓、内容仓与 API 消耗实时同步",
      "category": "运营与交接",
      "summary": "一键扫描 GitHub 仓库、本地视频仓、Google Drive/D1 线上数据与各家 API 余额消耗并刷新看板。",
      "inputs": "GitHub CLI、本机视频目录、OpenToken 与 MCP 账单数据",
      "outputs": "最新 repo-catalog.js、构建产物与全量单测报告",
      "steps": [
        "运行 node scripts/sync-workspace-catalog.mjs --build 采集最新仓库与消耗。",
        "运行全量单测并提交推送至 GitHub codex/ip-workbench-prototype 分支。"
      ],
      "links": [
        { "code": "agently-mail-codex", "use": "执行 sync-workspace-catalog.mjs --build 刷新快照。" },
        { "code": "everyinfra-social-mcp", "use": "同步万有引擎余额与近 24 小时调用明细。" }
      ],
      "tags": "仓库 同步 账单 消耗",
      "prompt": "执行 node scripts/sync-workspace-catalog.mjs --build 更新代码仓库、内容仓库与 13 家 API 消耗快照，运行 node --test tests/*.test.mjs 验证后提交推送。"
    }
  ];
