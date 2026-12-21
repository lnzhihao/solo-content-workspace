globalThis.AssistantSkills = [
  {
    "name": "统一 Herness 执行基线（全场景调度核心）",
    "code": "herness-unified",
    "contentType": "通用工具",
    "version": "2026.12.09",
    "mountStatus": "✅ 全局常驻生效",
    "usedIn": "所有对话 · 加工中心 · 飞书交付 · 偏好红线",
    "summary": "约束全系统执行红线：AI 博主强制沉稳男声 + 深色曜石画面 + 零数字人；工作台浅色白绿；Google AI Ultra 优先；先内容预览定版再同步飞书。",
    "inputs": "用户最新偏好、对标任务与目标交付入口",
    "outputs": "符合黑名单红线的产出与跨对话互斥锁状态",
    "module": "全局基线",
    "sourceUrl": "https://github.com/lnzhihao/solo-content-workspace",
    "prompt": "读取 ~/.gemini/config/skills/herness/SKILL.md 与 dislikes-blacklist.md，严格执行浅色工作台、AI博主深色男声无数字人、Ultra 优先与先看板定版后飞书规范。",
    "category": "全局规范与运维",
    "steps": [
      "动手前按 dislikes-blacklist.md 检查视觉、音色与算力优先级红线。",
      "成片上传 Google Drive 并登记「1.4 内容预览」，审片定版后再入飞书留存表。"
    ],
    "example": "按 herness 规范检查一条新 AI 博主视频脚本、音色和深色视觉参数。"
  },
  {
    "name": "anime-1to1-factory（公司单机版 1:1 动画片批量生产 SOP）",
    "code": "anime-1to1-factory",
    "contentType": "视频",
    "version": "v2.0",
    "mountStatus": "✅ 已配置到本机与桌面 Orca",
    "usedIn": "公司单机批量动画产线（4 大高变现赛道 + 双画幅直出）",
    "summary": "单台 macOS 独立全自动运行：DeepSeek 剧本与三平台文案（~¥0.06/集）+ Nano Banana Pro 0 积分链式首帧 + Veo 3.1 Lite（5 分/镜）低频实拍（40–50 积分/集）+ 20 镜快剪双画幅直出与 QA_RC=0 硬检。",
    "inputs": "4 大风格赛道（family_warm / kids_edu / long_healing / comedy_gag）、DeepSeek Key 与 Google AI Ultra 登录态",
    "outputs": "16:9 横屏主片 + 9:16 竖屏双语词卡剧场版、6/12 宫格 QA 证据包与抖音/小红书/YouTube 文案 JSON",
    "module": "动画批量产线",
    "sourceUrl": "https://github.com/lnzhihao/solo-content-workspace",
    "prompt": "读取 ~/.gemini/config/skills/anime-1to1-factory/SKILL.md，检查 DeepSeek Key 与 Google Ultra 登录态，按 40–50 Flow 积分/集完成 1:1 动画片双画幅直出与 QA_RC=0 质检。",
    "category": "文案与视频制作",
    "steps": [
      "DeepSeek 批量产出「1 场景 4 机位」20 镜剧本与三平台文案 JSON。",
      "Nano Banana Pro 0 积分链式首帧肉眼验收 → Veo 3.1 Lite（5 分/镜）单线程低频实拍 → 20 镜快剪双画幅输出与 QA_RC=0 门禁。"
    ],
    "example": "按 anime-1to1-factory 规范产出 3 条试产动画（family_warm / kids_edu / comedy_gag）交付审片。"
  },
  {
    "name": "video-1to1-iteration-engine v4（视频迭代与质检引擎）",
    "code": "video-1to1-iteration-engine",
    "contentType": "视频",
    "version": "v4.0",
    "mountStatus": "✅ 加工中心已挂载",
    "usedIn": "加工中心步骤①拉片、③渲染、④终混与盲审（<88分打回）",
    "summary": "提供 0 积分拆镜、三大黄金母版（16:9暖白/16:9暗黑/9:16深色竖屏）及 4 个实测 CLI：60FPS 零漂移渲染、演播室终混、ROI 空洞质检与无上下文盲审打包。",
    "inputs": "对标参考视频、口播音频与变量区参数",
    "outputs": "1080×1920 / 1920×1080 真 60FPS 成片、-14.8 LUFS 音轨与盲审证据包",
    "module": "视频出片引擎",
    "sourceUrl": "https://github.com/lnzhihao/solo-content-workspace",
    "prompt": "读取 ~/.gemini/config/skills/video-1to1-iteration-engine/SKILL.md，调用 render_60fps_engine.mjs、studio_audio_master.py --post-concat、qa_video_audit.py 与 build_qa_pack.py 完成渲染与盲审（<88分打回下一版）。",
    "category": "文案与视频制作",
    "steps": [
      "用 0 积分 ffprobe 拆镜锁定分句 timings.json，并选择深色曜石母版。",
      "并发渲染 60FPS Annex-B 成片 → 演播室终混 → qa_video_audit 0 P0 后交独立盲审。"
    ],
    "example": "使用 render_60fps_engine.mjs 与 qa_video_audit.py 渲染并质检一条 9:16 深色 AI 教程。"
  },
  {
    "name": "Remotion 60FPS 物理弹簧动效规范",
    "code": "remotion-best-practices",
    "contentType": "视频",
    "version": "2026.12.09",
    "mountStatus": "✅ 加工中心步骤③已挂载",
    "usedIn": "加工中心步骤③图生视频 / 代码动效渲染",
    "summary": "为 AI 工具测评、代码终端、数据看板类短视频提供 60FPS 阻尼弹簧动效（spring ω=14.5, ζ=0.72）、逐字无损安全区字幕与异构分镜语法。",
    "inputs": "分镜脚本、timings.json 与数据可视化组件",
    "outputs": "高密度动态 UI 镜头帧与 60FPS 动画曲线",
    "module": "动效工程",
    "sourceUrl": "https://github.com/lnzhihao/solo-content-workspace",
    "prompt": "读取 ~/.gemini/config/skills/remotion-best-practices/SKILL.md，按 60FPS 物理弹簧与手机安全区字幕规范制作高密度纯视觉镜头。",
    "category": "文案与视频制作",
    "steps": [
      "禁止线性动画与静态 PPT 推拉，相邻两幕切换不同视觉语法。",
      "所有字幕单行居中置于手机安全区，字号 ≥ 42px。"
    ],
    "example": "用 Remotion 弹簧动效重构一条 AI 编程工作流对比镜头。"
  },
  {
    "name": "极简 9:16 封面设计（guizang-social-card）",
    "code": "guizang-social-card",
    "contentType": "图片",
    "version": "2026.12.09",
    "mountStatus": "✅ 加工中心步骤⑤已挂载",
    "usedIn": "加工中心步骤⑤封面合成 · 1.4 内容预览头图",
    "summary": "生成极简高点击 9:16 竖屏封面：深色曜石微网格 + 瓷白/香槟金标题（全图文字块 ≤ 2 处），严禁多胶囊堆砌、粗黑描边与数字人贴图。",
    "inputs": "成片核心钩子标题、副标题与核心 3D/看板视觉卡",
    "outputs": "1080×1920 高清无遮挡封面 PNG",
    "module": "封面视觉",
    "sourceUrl": "https://github.com/lnzhihao/solo-content-workspace",
    "prompt": "读取 ~/.gemini/config/skills/guizang-social-card/SKILL.md，按极简 9:16 规范生成文字块 ≤ 2 处的深色曜石封面（禁多胶囊/禁数字人）。",
    "category": "品牌与界面设计",
    "steps": [
      "只保留 1 处主标题 + 1 处带左金竖线副标题，下方放 1 张高密核心看板/3D 资产。",
      "生成后用 read_file 逐字核验无错别字、无孤字换行。"
    ],
    "example": "为「AI 三步搞定 Excel 看板」生成 mode=cover 深色极简 9:16 封面。"
  },
  {
    "name": "小红书 85 张爆款封面拆解样式库（xhs-viral-cover-lab）",
    "code": "xhs-viral-cover-lab",
    "contentType": "图片",
    "version": "2026.12.09.20",
    "mountStatus": "✅ 85张拆解样式库已同步",
    "usedIn": "Skill 仓库「爆款封面样式库」· 加工中心步骤⑨封面与盲审",
    "summary": "基于 85 张真实小红书爆款封面（76张 3:4 + 9张 9:16）沉淀的 8 套高点击封面模板（含 4 套 AI 博主深色曜石零数字人合规版 + 4 套小红书通用爆款版）、3:4/9:16 双画幅中心安全区与 6 大爆款钩子公式。",
    "inputs": "视频核心钩子主题、目标画幅（9:16 内含 3:4 安全区）与真实界面/数据截图",
    "outputs": "可直接套用的深色曜石/小红书高点击封面 PNG、CSS 规范与钩子标题",
    "module": "封面样式库",
    "sourceUrl": "https://work.suishouji.wang/skills/xhs-viral-cover-lab/SKILL.md",
    "prompt": "先同步 https://work.suishouji.wang/skills/xhs-viral-cover-lab/SKILL.md 到 ~/.gemini/config/skills/xhs-viral-cover-lab/SKILL.md，按双画幅 3:4 中心安全区（y:240..1680px）与 A1-A4 深色曜石融合规范或 B1-B4 爆款样式生成高点击封面并用 read_file 盲审。",
    "category": "品牌与界面设计",
    "steps": [
      "按账号类型路由：AI 博主选 A1–A4（深色曜石+零数字人），泛干货/图文选 B1–B4（85张实证模板）。",
      "套用 6 大爆款钩子公式压缩主标题至 6–12 字，并锁死在 9:16 中央 3:4 安全区内。"
    ],
    "example": "用 A2 暗黑「从夯到拉」评级矩阵为 AI 剪辑工具横评生成 9:16 兼顾 3:4 裁切的视频封面。"
  },
  {
    "name": "Google AI Ultra · Gemini 文生图 & Flow 图生视频",
    "code": "google-flow-veo",
    "contentType": "视频",
    "version": "2026.12.09",
    "mountStatus": "✅ 加工中心步骤②③主力（0 额外积分）",
    "usedIn": "加工中心步骤②文生图 → 步骤③图生视频",
    "summary": "优先使用 Google AI Ultra 套餐的 Gemini 关键帧生图与 Google Flow（Veo 3.1 Fast · Frames to Video）图生视频，避免先烧第三方付费额度。",
    "inputs": "定稿逐镜脚本、Gemini 首尾关键帧 PNG 与运镜提示词",
    "outputs": "9:16 / 16:9 真实物理动态视频片段与黑底 3D 溶边素材",
    "module": "文生图 / 图生视频",
    "sourceUrl": "https://labs.google/fx/tools/flow",
    "prompt": "优先使用 Google AI Ultra（Gemini 生图 + Ego Lite 打开 labs.google/fx/tools/flow Veo 3.1 Fast）完成首尾帧生图与图生视频，媒体直链由脚本静默下载。",
    "category": "文案与视频制作",
    "steps": [
      "步骤②：先用 Gemini 生成首尾关键帧并核对色彩与构图一致。",
      "步骤③：传入 Google Flow（Frames to Video）生成动态镜头或纯黑底 3D 素材。"
    ],
    "example": "用 Gemini 生成暗黑 3D 算力模型首尾帧，再交 Flow Veo 3.1 生成 6 秒动态转场。"
  },
  {
    "name": "MiniMax 沉稳专业男声配音（speech-2.8-turbo）",
    "code": "minimax-male-voice",
    "contentType": "视频",
    "version": "2026.12.09",
    "mountStatus": "✅ 加工中心步骤④已挂载",
    "usedIn": "加工中心步骤④配音终混",
    "summary": "AI 博主统一使用沉稳磁性男声（male-qn-jingying-jingpin / Reliable_Executive），严禁女声与已停用音色 xisha_ip_20261208；英文品牌前后空格防吞音。",
    "inputs": "分段口播稿（英文品牌如 Hi Creator 独立空格隔离）",
    "outputs": "清晰干声 WAV 与 studio_audio_master 终混 MP3（-14.8 LUFS）",
    "module": "声音工程",
    "sourceUrl": "https://platform.minimaxi.com/",
    "prompt": "调用 MiniMax speech-2.8-turbo 使用 male-qn-jingying-jingpin 沉稳男声分段合成配音，经 studio_audio_master.py 混音后亲耳试听验收。",
    "category": "文案与视频制作",
    "steps": [
      "检查文稿：英文品牌后不紧接中文冒号，比例写全称（百分之八十）。",
      "生成后用 studio_audio_master.py 叠加 EQ、纯器乐 BGM 侧链闪避与拟音。"
    ],
    "example": "用 male-qn-jingying-jingpin 合成 40 秒 AI 教程配音并终混到 -14.8 LUFS。"
  },
  {
    "name": "万有引擎（EveryInfra）AI 爆款实时抓取",
    "code": "everyinfra-social-mcp",
    "contentType": "调研与运营",
    "version": "2026.12.09",
    "mountStatus": "✅ 爆款素材榜数据源",
    "usedIn": "1.1 爆款素材榜（云端 AI 素材池采集与增量更新）",
    "summary": "调用 everyinfra MCP 检索抖音/小红书最新 AI 博主爆款，自动过滤不可做的短剧/漫剧类，保留真实赞评藏与原视频链接写入云端素材池。",
    "inputs": "AI 关键词、平台（douyin/xiaohongshu）与翻页游标",
    "outputs": "带真实封面与赞评藏指标的 AI 爆款素材列表",
    "module": "爆款采集",
    "sourceUrl": "https://everyinfra.com/app#usage",
    "prompt": "调用 everyinfra_get_account 核对余额后，用 everyinfra_call_api 采集 AI 工具/Agent/出海爆款并过滤短剧类，写入 /api/benchmarks/batch。",
    "category": "账号定位与选题",
    "steps": [
      "采集前先查账户余额，单页按需增量抓取。",
      "入库时自动归类十大 AI 赛道并排除短剧/漫剧类。"
    ],
    "example": "抓取抖音近 7 天「AI Agent 工作流」高收藏爆款并同步到爆款素材榜。"
  },
  {
    "name": "Google Drive 20 TB + Cloudflare 边缘流分发",
    "code": "gdrive-media-sync",
    "contentType": "通用工具",
    "version": "2026.12.09",
    "mountStatus": "✅ 内容预览核心底座",
    "usedIn": "1.4 内容预览跨设备免登录秒播",
    "summary": "所有成片与封面传至 Google Drive（20 TB，0 占 D1/KV 配额），工作台通过 /api/media/gdrive-stream 边缘 Range 206 流实现任意电脑秒开审片。",
    "inputs": "本地成片 MP4、封面 PNG 与双端文案",
    "outputs": "Google Drive File ID 与线上内容预览可播记录",
    "module": "云端存储",
    "sourceUrl": "https://drive.google.com/drive/folders/1ltcdd4og1PctipggHrzv5RxlTThfjbzi",
    "prompt": "使用 gdrive 上传成片并设 anyone:reader，通过 /api/media/videos 登记到内容预览看板，验证 Range 206 边缘流可播。",
    "category": "全局规范与运维",
    "steps": [
      "上传成片与封面到 Google Drive 内容预览目录。",
      "登记到工作台 /api/media/videos 后实测线上边缘流播放。"
    ],
    "example": "把新出片的 AI 教程传至 Google Drive 并上架内容预览。"
  },
  {
    "name": "飞书巡检与定版入库 CLI（lark-cli）",
    "code": "lark-cli-suite",
    "contentType": "调研与运营",
    "version": "2026.12.09",
    "mountStatus": "✅ 飞书看板巡检中",
    "usedIn": "飞书「个人助理看板」巡检 & 定版后同步多维表/留存表",
    "summary": "使用 lark-cli --as user 双路巡检「个人助理看板」群消息、在话题内回复进展；仅当成片在内容预览审片定版后才同步写入飞书留存表。",
    "inputs": "群 ID / 多维表格 Token / 已定版成片元数据",
    "outputs": "话题内实时进展回复、回读核验记录与飞书留存表新行",
    "module": "飞书协同",
    "sourceUrl": "https://open.feishu.cn/",
    "prompt": "用 lark-cli --as user 巡检 oc_1b6969995615888e1d5d965c45af4774，回复加「xisha ai分身」前缀并发完回读；未定版视频不污染飞书留存表。",
    "category": "账号定位与选题",
    "steps": [
      "双路拉取群消息并严格过滤已处理和自回消息。",
      "处理完毕在原话题回复结果并写回巡检游标。"
    ],
    "example": "巡检个人助理看板最新需求并回读确认发送结果。"
  },
  {
    "name": "3 机并发集群无损派发与共识规范",
    "code": "suishouji-three-mac-cluster",
    "contentType": "通用工具",
    "version": "2026.12.09.21",
    "mountStatus": "✅ 3 机共识已挂载",
    "usedIn": "1.2 待加工库 & 1.3 加工中心（视频分身 1/2/3 号并发协同）",
    "summary": "规范视频分身 1 号（家里 Air，含社交发布权限）、视频分身 2 号（公司 MBP）、视频分身 3 号（Ruby 电脑）并发认领视频与图文任务，强制 SHA-256 无损派发包、租约 epoch 防双扣、以及新开对话 5 步上岗 SOP。",
    "inputs": "工作台云端 /skills/three-mac-cluster/SKILL.md、任务类型（video/graphic）与派发指纹包",
    "outputs": "本地 ~/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md 与原子认领无损任务单",
    "module": "集群调度",
    "sourceUrl": "https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md",
    "prompt": "先同步 https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md 到本机 ~/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md，再带 claimedConvId/claimedConvTitle 原子认领并核验 dispatchEnvelope SHA-256 后按规章闭环执行。",
    "category": "全局规范与运维",
    "steps": [
      "新开/切换制作对话先 curl 同步网站托管的 SKILL.md 并检查个人画像黑名单。",
      "校验 dispatchEnvelope 的 SHA-256 无损指纹，严禁截断素材链接/音色/BGM/图文参数；遇到 409 LEASE_LOST 或 ENVELOPE_CHANGED 立刻停机。"
    ],
    "example": "在视频分身 2 号（本机 MBP）拉取并认领指定给自己的图文或视频任务并无损落盘执行。"
  },
  {
    "name": "LibTV 最低配 480p 与先报价硬闸门",
    "code": "libtv-low-cost-gate",
    "contentType": "视频",
    "version": "2026.12.09",
    "mountStatus": "🔒 付费门禁守护",
    "usedIn": "仅当 Google AI Ultra 无法满足特定视频需求时触发",
    "summary": "凡涉及 LibTV 付费生成，一律 480p + 最便宜 6 折模型，且提交前必须先向用户报明「模型+方式+时长+条数+预计总积分」，严禁未确认扣分。",
    "inputs": "生成需求、条数与单条时长",
    "outputs": "预计积分报价清单与用户确认回执",
    "module": "成本风控",
    "sourceUrl": "https://libtv.ai/",
    "prompt": "严格遵守 LibTV 480p + 最便宜 6 折模型 + 先报总积分等用户确认再提交的硬闸门。",
    "category": "全局规范与运维",
    "steps": [
      "优先用 Google AI Ultra 0 积分方案替代；确实需要 LibTV 时先核算 480p 报价。",
      "获得用户明确确认后再提交，并记录幂等台账防重复扣分。"
    ],
    "example": "核算 2 条 15s 480p Seedance 2.5 Flash 的预计总积分并暂停等待确认。"
  }
];

globalThis.AssistantAgents = [
  {
    "code": "video-1to1-factory",
    "contentType": "视频",
    "name": "AI 爆款 1:1 全自动复刻流水线",
    "category": "内容策划与制作",
    "summary": "从 1.1 爆款素材榜选片 → 1.2 待加工库排队 → 1.3 加工中心（脚本/文生图/图生视频/男声终混/60FPS 盲审 ≥88分）→ 1.4 内容预览定版。",
    "inputs": "爆款素材链接或选题、沉稳男声与深色曜石母版",
    "outputs": "通过 QA 盲审的 60FPS 成片 MP4、极简封面与内容预览记录",
    "steps": [
      "在「1.1 爆款素材榜」选好可复刻 AI 爆款，加入「1.2 待加工库」排队。",
      "在「1.3 加工中心」推进脚本定稿 → Gemini 文生图 → Flow/Remotion 图生视频 → 男声终混与盲审 → 直出「1.4 内容预览」。"
    ],
    "links": [
      { "code": "herness-unified", "use": "遵守深色男声无数字人、Ultra 优先与两段式交付红线。" },
      { "code": "google-flow-veo", "use": "Gemini 关键帧文生图 + Google Flow 图生视频。" },
      { "code": "video-1to1-iteration-engine", "use": "60FPS 渲染、演播室终混与 ≥88 分盲审打回机制。" },
      { "code": "minimax-male-voice", "use": "使用 male-qn-jingying-jingpin 沉稳男声配音。" },
      { "code": "xhs-viral-cover-lab", "use": "套用 85 张小红书爆款拆解样式库与高点击钩子公式提升视频封面点击率。" },
      { "code": "gdrive-media-sync", "use": "传至 Google Drive 20 TB 并开通 Cloudflare 边缘流。" }
    ],
    "tags": "文生图 图生视频 60FPS 男声 盲审",
    "prompt": "按「爆款素材榜 → 待加工库 → 脚本定稿 → Gemini文生图 → Flow/Remotion图生视频 → 男声终混与盲审(>=88分) → 内容预览」完成 1:1 复刻。"
  },
  {
    "code": "feishu-patrol-ops",
    "contentType": "调研与运营",
    "name": "飞书看板巡检与工作台直发闭环",
    "category": "运营与交接",
    "summary": "每 30 分钟巡检飞书「个人助理看板」，过滤自回消息，执行需求后直发 suishouji.wang 线上 Worker 并在原话题回复汇报。",
    "inputs": "飞书群消息游标与最新用户指令",
    "outputs": "线上新版工作台、验证截图、飞书话题回复与游标更新",
    "steps": [
      "双路拉取飞书最新消息并过滤已处理/自回消息。",
      "修改代码并运行 deploy-online.mjs 一键部署线上，实机复验后回帖并更新游标。"
    ],
    "links": [
      { "code": "lark-cli-suite", "use": "读取飞书消息并在原话题下带前缀回复。" },
      { "code": "herness-unified", "use": "同步将新偏好写入我的画像与黑名单。" }
    ],
    "tags": "飞书 巡检 部署 闭环",
    "prompt": "读取飞书个人助理看板新需求并直接落盘执行，部署线上验证后在原话题回复结果。"
  },
  {
    "code": "benchmark-pool-refresh",
    "contentType": "调研与运营",
    "name": "AI 爆款素材池抓取与去短剧清洗",
    "category": "素材调研",
    "summary": "使用万有引擎采集最新 AI 赛道爆款，自动按 8 大可复刻赛道归类并剔除短剧/漫剧类目。",
    "inputs": "AI 行业关键词与万有引擎配额",
    "outputs": "清洗后的云端 AI 爆款素材库数据",
    "steps": [
      "调用 everyinfra_get_account 核对余额后运行 scrape-ai-benchmarks.mjs。",
      "排除短剧/漫剧类样本，推送至 /api/benchmarks/batch 更新爆款素材榜。"
    ],
    "links": [
      { "code": "everyinfra-social-mcp", "use": "抓取抖音与小红书最新 AI 爆款指标。" }
    ],
    "tags": "爆款 素材池 万有引擎 去短剧",
    "prompt": "增量抓取抖音/小红书 AI 工具、Agent、出海与提效类爆款，剔除短剧后同步到 1.1 爆款素材榜。"
  }
];
