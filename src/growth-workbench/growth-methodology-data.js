/* === GROWTH METHODOLOGY DATA REGISTRY (V228 · ZERO FAKE DATA) === */
(function (root) {
  const METHODOLOGY_DATA = {
    schemaVersion: 'v228',
    updatedAt: '2026-12-25',
    dataPolicy: '仅沉淀已核实知识库与实测数据；Hanson 海外周报与国内社媒实时监听缺口如实标注「待学习分身数据包灌入 / 待接入」，严禁编造假数据。',
    sources: [
      { id: 'kb-seo-arch', title: '网站架构与 SEO 层级及管理后台数据方案', path: '学习分身知识库/20261224-网站架构与SEO层级及管理后台数据方案/notes.md', status: 'loaded' },
      { id: 'kb-geo-coldstart', title: 'SEO 与 GEO 独立站调研与生财有术冷启动框架', path: 'Codex 工作区/outputs/20261223-SEO与GEO独立站调研与生财有术冷启动框架.md', status: 'loaded' },
      { id: 'kb-xisha-pp', title: 'xisha 与 pp 增长运营协同工作清单（12-25）', path: '学习分身知识库/20261225-xisha与pp增长运营协同工作清单/notes.md', status: 'loaded' },
      { id: 'kb-hc-updates', title: 'hiCreator 全量功能更新盘点与卖点借鉴（138 帖）', path: '学习分身知识库/20261225-hiCreator全量功能更新盘点与卖点借鉴/notes.md', status: 'loaded' },
      { id: 'kb-lingqiao-crossborder', title: '灵桥要求、Creem 提现与跨境 API 独立站架构', path: '学习分身知识库/20261225-灵桥要求与跨境独立站/notes.md', status: 'loaded' },
      { id: 'kb-hanson-weekly', title: 'Hanson 海外增长周报与海外对话深度数据包', path: '学习分身知识库/（待学习分身回传落盘）', status: 'pending' },
      { id: 'kb-domestic-listen', title: '国内社媒实时监听与过百率/播放-注册相关性数据包', path: '学习分身知识库/（待学习分身回传落盘）', status: 'pending' },
    ],

    overseas: {
      id: 'overseas',
      title: '海外增长 · 方法论与执行中台',
      subtitle: '覆盖 GEO / SEO / 官号运营 / 外链与工具页增长 4 大二级模块与 12 个三级方法论，沉淀为灵桥 / hiCreator / AIPI 可复用增长底座。',
      kpis: [
        { label: '灵桥 GEO/SEO 就绪页', value: '100', tag: '已核实', tagTone: 'ok', sub: 'core 38 · platforms 42 · blog 20（中 50 / 英 50）' },
        { label: '已验证海外工具页切口', value: '3', tag: '已核实', tagTone: 'ok', sub: '寄样议价上限 · 字幕遮挡检查 · 视频 API 验收成本表' },
        { label: 'GSC 收录 / AI 引用', value: '0', tag: '待接入', tagTone: 'pending', sub: '待接入 GSC / Bing Webmaster / 引用基线实测' },
        { label: 'Hanson 周报指标包', value: '待灌入', tag: '待学习分身', tagTone: 'pending', sub: '待学习分身落盘 Hanson 漏斗/DR/拐点真实数据' },
      ],
      l2Tabs: [
        {
          id: 'geo',
          label: 'GEO',
          badge: 'AI 搜索引用',
          l3Tabs: [
            {
              id: 'llms-ai-citation',
              label: 'llms.txt 与 AI 引用 GEO 优化',
              status: 'loaded',
              sourceRef: 'SEO 与 GEO 冷启动框架 + 灵桥 v40.28 基线',
              summary: '让 ChatGPT / Perplexity / Google AI Overview 稳定提名并引用我方站点：结构化短答案 + 可复核算例 + llms.txt/JSON-LD + 双引擎周度无品牌基线观测。',
              cards: [
                {
                  title: 'AI 可读基础设施清单（灵桥样板）',
                  badge: '已就绪',
                  tone: 'ok',
                  items: [
                    '根目录提供双语 llms.txt 与 llms-full.txt，明确产品定义、定价边界、核心 API 能力与权威页面目录。',
                    '按真实页面内容输出 JSON-LD：Organization、BreadcrumbList、SoftwareApplication、Dataset（严禁伪造评价或批量换词）。',
                    'robots.txt 明确区分 OAI-SearchBot（允许搜索抓取引用）与 GPTBot（按需配置训练偏好），严禁暴露 /app 与 /admin。',
                    '服务端/静态直出可见短答案、公式、单位、算例、反例、更新时间与作者出处，关闭 JS 后正文仍完整可读。',
                  ],
                },
                {
                  title: '10 题无品牌 GEO 基线观测协议',
                  badge: '执行 SOP',
                  tone: 'neutral',
                  items: [
                    '上线前固定 10 个「不含自家品牌词」的真实采购/操作问题，在 2 个可联网 AI 引擎各跑一轮留底。',
                    '逐题记录：日期、地区、引擎、推荐对象、引用网址及所支持的结论；上线后每周同条件复测。',
                    '核心公式：引用率 = 含本站可点击来源的有效回答数 ÷ 有效回答数（失败单列，不混入分母）。',
                    '品牌提及、可点击引用、实际引荐点击、注册转化 4 项严格拆开计数；结合 Bing Webmaster AI Performance 交叉核验。',
                  ],
                },
              ],
              table: {
                title: 'GEO 技术与引用监控状态（按 product_code 通用复用）',
                headers: ['检查项', '灵桥 Lingqiao', 'hiCreator', 'AIPI / 个人 IP', '当前状态'],
                rows: [
                  ['llms.txt / llms-full.txt', '双语已就绪', '待核对接入', '待接入', '灵桥样板就绪'],
                  ['JSON-LD Schema', '结构化已就绪', '待核对接入', '待接入', '待线上巡检覆盖率'],
                  ['OAI-SearchBot 放行策略', '公开页放行 / 后台 noindex', '待统一模板', '待统一模板', '可执行'],
                  ['10 题无品牌周度引用率', '0（尚未开启首轮基线）', '待学习分身数据包灌入', '待接入', '待实测回填'],
                ],
              },
            },
            {
              id: 'funnel-metrics',
              label: '漏斗指标体系',
              status: 'partial',
              sourceRef: '网站三层数据看板方案 + Hanson 周报（待灌入）',
              summary: '拒绝把所有数据糊在一张表里：严格拆成「流量与搜索发现层 → 站内行为与激活漏斗层 → 商业变现与留存层」三层口径，Hanson 海外周报实盘数值待学习分身数据包灌入。',
              cards: [
                {
                  title: '老板必盯 4 步核心转化漏斗（已固化）',
                  badge: '通用标准',
                  tone: 'ok',
                  items: [
                    'Step 1 进门发现：GSC 展现/点击 + AI 引用引荐 + 社媒首评 UTM 点击（Cloudflare Analytics / GA4）。',
                    'Step 2 意向注册：访问落地页 → 点击注册/登录/发起试用（PostHog + Clarity 热力图与录屏）。',
                    'Step 3 首次激活：完成首次核心操作（灵桥完成首条 API Playground 试调；hiCreator 完成首轮达人搜索/建联）。',
                    'Step 4 变现复购：首次实付充值 → 余额低水位预警复充 → 留存与推荐裂变。',
                  ],
                },
                {
                  title: 'Hanson 海外周报漏斗基准（待灌入真实数据）',
                  badge: '待学习分身数据包灌入',
                  tone: 'pending',
                  items: [
                    '当前状态：学习分身知识库尚未落盘 Hanson 每周海外增长周报真实数据包，严禁编造注册率/付费率/周环比数字。',
                    '已预留字段：周自然 UV、工具页注册转化率、Blog 注册转化率、免费→首充转化率、付费渠道 CAC 与回本周期。',
                    '待 bot:学习分身 落盘后直接灌入 src/growth-workbench/growth-methodology-data.js 的 overseas.geo.funnel 槽位。',
                  ],
                },
              ],
              table: {
                title: '海外增长三层数据看板口径与接入状态',
                headers: ['数据层级', '核心工具', '关键指标', '当前数值 / 状态'],
                rows: [
                  ['1. 搜索与 AI 发现层', 'GSC + Bing Webmaster + 10 题观测', '收录页数、展现、点击、排名 4-20 页面、AI 引用率', '0 / 待接入 GSC 与 Bing'],
                  ['2. 站内行为漏斗层', 'PostHog + Microsoft Clarity', '落地页→注册、注册→首次激活、跳出率、热力图', '待接入 PostHog 埋点回流'],
                  ['3. 商业营收与归因层', 'Stripe / Creem + UTM 首触归因', '首充人数、客单价、渠道 ROI（如 Google CPC 成本）', 'hiCreator 实证 CPC 约 $38/注册；灵桥待接入'],
                  ['4. Hanson 周报实盘对标', '飞书海外增长周报（只读提炼）', 'Hanson 周度核心动作、漏斗波动与归因复盘', '待学习分身数据包灌入'],
                ],
              },
            },
            {
              id: 'lingqiao-execution',
              label: '口令桥 / Lingqiao 落地执行表',
              status: 'loaded',
              sourceRef: '灵桥 v40.28 + item:288 跨站联调 + GEO 调研',
              summary: '把海外增长方法论直接落地到灵桥（lingqiao.dev）与随手记跨站底座，明确每一阶段可验证交付物与验收口径。',
              cards: [
                {
                  title: '已完成基建（实测通过）',
                  badge: 'v40.28 / item:288',
                  tone: 'ok',
                  items: [
                    '灵桥首批 100 页优选就绪：core 核心页 38 + platforms 平台页 42 + blog 深度指南 20（中文 50 / 英文 50）。',
                    '双域 Sitemap、IndexNow 鉴权秒推端点、llms.txt / llms-full.txt、JSON-LD 基础设施已就绪。',
                    '随手记 ↔ 灵桥专属联调 API（item:288）Staging 与生产双环境 12/12 PASS，零扣费沙盒审计跑通（102 平台 / 172 能力）。',
                  ],
                },
                {
                  title: '下一阶段待落地动作（按优先级）',
                  badge: '待排期执行',
                  tone: 'neutral',
                  items: [
                    'P0 接通数据眼睛：绑定 GSC 提交双域 sitemap.xml + 触发 IndexNow 首批秒推 + 接入 Cloudflare Analytics。',
                    'P0 上线 1 个高痛点免费工具页：优先从「视频生成接口每条验收成片成本表」或「达人寄样报价上限计算器」切入引流。',
                    'P1 补齐纯余额防坑机制：低水位预警邮件 + 侧栏标红 + 定价页常用 API 调用换算表（源自 hiCreator 实证借鉴）。',
                    'P1 每周 15 分钟 GSC 复盘：专盯排名 4–20 位且高展现低点击页面，只优化 Title 与首屏 CTA。',
                  ],
                },
              ],
              table: {
                title: '灵桥 Lingqiao 海外增长落地里程碑表',
                headers: ['阶段', '核心交付物', '验收口径', '状态'],
                rows: [
                  ['M1 基建就绪', '100 页中英内容 + Sitemap + llms.txt + IndexNow', '公开页 200 唯一 TDK/Canonical，/admin 与 /app 严守 noindex', '已就绪'],
                  ['M2 跨站联调', '随手记代理 /api/integrations/lingqiao/* 零扣费探针', 'Staging + Prod 12/12 PASS，零明文密钥泄露', '已验收通过'],
                  ['M3 索引与观测', 'GSC 收录回流 + 10 题无品牌 GEO 首轮基线', '第 2–4 周有效索引统计 + 10 题双引擎留底表', '待接入'],
                  ['M4 工具页与外链', '首个独立计算/核价工具页 + 开发者社区/目录外链', '第 4–8 周非品牌点击、真实引荐与去重有效试用', '待启动'],
                ],
              },
            },
          ],
        },
        {
          id: 'seo',
          label: 'SEO',
          badge: '自然搜索',
          l3Tabs: [
            {
              id: 'blog-brand-vs-longtail',
              label: 'Blog 品牌词 vs 垂类长尾拐点',
              status: 'partial',
              sourceRef: '网站 SEO 三层框架 + Hanson 周报（待灌入）',
              summary: '明确 L1 树干立品牌、L2 树枝抓核心场景词、L3 树叶（Blog/教程/工具）抓高转化长尾词并内链回流；Hanson 历史品牌词与垂类长尾拐点曲线待学习分身数据包灌入。',
              cards: [
                {
                  title: '一页一词三层分工（严防内部抢词）',
                  badge: 'SEO 骨架',
                  tone: 'ok',
                  items: [
                    'L1 首页 /：权重最高，仅承接品牌词与最核心行业大词；3 秒讲清「我是谁、解决什么痛点、下一步点哪」。',
                    'L2 场景/平台/价格页（/solutions/*, /platforms/*, /pricing）：每个 L2 只瞄准一类明确意图（如「XX API」「XX 定价」「XX 替代品」）。',
                    'L3 Blog 与工具页（/blog/*, /tools/*）：专攻竞争小、意图极准的长尾词（如「how to...」「cost per usable clip」），文末与首屏必放内链回流 L2/注册。',
                    '内容红线：拒绝批量 AI 水文，每篇 L3 必须按「真实痛点 → 操作步骤/公式 → 实拍截图/算例 → CTA 试用」结构输出。',
                  ],
                },
                {
                  title: '品牌词 vs 垂类长尾拐点复盘（待灌入）',
                  badge: '待学习分身数据包灌入',
                  tone: 'pending',
                  items: [
                    '待学习分身读取 Hanson 周报后灌入：海外站点从纯品牌词搜索过渡到垂类长尾 Blog/工具页流量反超的时间节点、文章数阈值与核心出词集群。',
                    '每周固定复盘动作（已固化）：打开 GSC 过滤「排名第 4–20 位 + 高展现 + 低 CTR」页面，集中重写 Title/Meta Description 与首屏承接。',
                  ],
                },
              ],
              table: {
                title: 'SEO 关键词集群与页面映射模板',
                headers: ['层级', '代表路径', '目标搜索意图', '转化与内链职责'],
                rows: [
                  ['L1 首页', '/', '品牌词 + 行业核心大词', '建立信任背书，向 L2 场景页与试用入口分发权重'],
                  ['L2 平台/方案页', '/platforms/*, /solutions/*', '平台连接词 / 场景对比词 / 价格词', '高意图精准承接，直接引导注册或 Playground 试调'],
                  ['L3 深度指南 Blog', '/blog/*', '长尾教程词 / 避坑问题词 / 评测对比词', '低竞争拿自然流量，正文与文末内链回 L2 功能页'],
                  ['L3 免费工具页', '/tools/*', 'calculator / checker / cost table 任务词', '即用即得结果，导出或批量功能导向主产品注册'],
                ],
              },
            },
            {
              id: 'public-vs-app-isolation',
              label: '公开营销层 vs 登录业务层隔离',
              status: 'loaded',
              sourceRef: '20261224-网站架构与SEO层级及管理后台数据方案',
              summary: '彻底区分给搜索引擎看的「公开营销层」与给客户/内部使用的「登录业务层」，防止权重分散、重复收录与后台暴露。',
              cards: [
                {
                  title: '双层边界铁律',
                  badge: '架构红线',
                  tone: 'ok',
                  items: [
                    '公开营销层（/, /features, /platforms/*, /blog/*, /pricing, /tools/*）：必须可抓、SSR/静态直出、唯一 Title/Description/H1/Canonical，收入 sitemap.xml。',
                    '登录业务与后台层（/app/*, /dashboard/*, /admin/*, /studio）：坚决不做 SEO，统一加 X-Robots-Tag: noindex, nofollow 与鉴权门禁。',
                    '程序化页面防污染：空筛选页、排序参数页、同义词重复页、无差异地区页一律禁止进入 sitemap.xml；无独立数据价值的页面直接合并。',
                  ],
                },
                {
                  title: '上线前技术 SEO 必检项',
                  badge: '发布门禁',
                  tone: 'neutral',
                  items: [
                    'HTTPS 强制跳转 + 公开页 HTTP 200 + 无死链（4xx/5xx）+ 规范 301 重定向。',
                    '禁用 JavaScript 后人工复查正文、表格、公式与内链是否完整可见。',
                    '提交 GSC 后逐类抽查「已抓取未索引」原因，排查 Canonical 冲突或内容过薄问题。',
                  ],
                },
              ],
            },
            {
              id: 'product-code-seo-ledger',
              label: '多产品 product_code 就绪台账',
              status: 'loaded',
              sourceRef: '灵桥 v40.28 实盘清单 + 多产品通用框架',
              summary: '同一套 product_code 模板直接复用至灵桥、hiCreator、AIPI 与个人 IP，零重构扩展多站点 SEO/GEO 基建与实测追踪。',
              renderInteractiveGeo: true,
            },
          ],
        },
        {
          id: 'overseas-official',
          label: '官号运营',
          badge: '社区与双语',
          l3Tabs: [
            {
              id: 'overseas-social-sop',
              label: '海外官号与社区内容 SOP',
              status: 'loaded',
              sourceRef: '20261225-xisha与pp增长运营协同工作清单',
              summary: '以 Threads P0 为海外冷启动先锋，结合 Alexia 验证高转化的「Agent 真实场景 + 窥视/猎奇感纯文」路线，同步覆盖 X 开发者社区与 IG。',
              cards: [
                {
                  title: 'Threads 高转化内容方法论（已验证）',
                  badge: 'P0 实证',
                  tone: 'ok',
                  items: [
                    '内容形态：以文字串文为主，带真实场景「窥视/猎奇感」，严禁照搬小红书风格花哨大字报配图。',
                    '转化验证：12/24 AIPI 日报实盘（总注册 33 人 ↑50%、付费 15 人 ↑15.4%、实收 ¥345、新客付费率 36.4%），Alexia 的 Agent 实操场景贴连续两天产生直接成交。',
                    '防限流铁律：1 楼主帖 100% 禁放外链，每楼严格 ≤500 字符；所有落地页链接统一放首评并带 utm_source=threads。',
                    '题材配比：AIPI 内容 ≥50% 从纯 API 罗列切向「Agent + 真实工作流提效」；hiCreator 重点切入 API、MCP 插件与 IG 批量私信新功能。',
                  ],
                },
                {
                  title: 'X (Twitter) 与开发者社区差异化打法',
                  badge: '技术出海',
                  tone: 'neutral',
                  items: [
                    'hiCreator 独家卖点：X 达人 AI 搜索、达人+单帖双维度受众分析（主要竞品暂无同类功能）、hiLab-skill / WorkBuddy 生态直连 Codex / Claude Code / Cursor。',
                    '一源多端同步：同一母稿在「素材制作」一次编写，自动拆成 Threads 多楼串文 + X Thread + 10–15s Shorts/TikTok 英文口播。',
                    'Hanson 海外官号/社区发帖频次、互动率与社区引流明细：待学习分身数据包灌入。',
                  ],
                },
              ],
            },
            {
              id: 'bilingual-schedule',
              label: '双语分发与兼职双号盘活',
              status: 'loaded',
              sourceRef: '20261225-hiCreator国内社媒增长 / AIPI增长群',
              summary: '直接盘活现有企微兼职池（普遍自带 Threads 号），低成本跑通「小红书 + Threads」双平台 UGC 与官号联动分发。',
              table: {
                title: '海外 Threads 双线首批试点执行参数（已核实）',
                headers: ['业务线', '主打切入点', '语种与分发策略', '首批试点配置与激励'],
                rows: [
                  ['hiCreator', '海外达人建联、API、MCP 插件、hiLab IG 私信 Tab', '中英双语并行测试，挑高互动风格改写', '首批筛改 30 篇，主帖无外链 + 首评 utm_source'],
                  ['AIPI / 灵桥', 'Agent 真实场景实战（≥50% 占比）、低成本多模型接入', '英文优先 + 中文同步，对标 Alexia 实操体', '复用企微兼职双号池：20 元/篇+评论，首批 20 名额'],
                  ['Hanson 官号节奏', '待学习分身提取 Hanson 海外官号/Reddit/LinkedIn 节奏', '待学习分身数据包灌入', '待学习分身数据包灌入'],
                ],
              },
            },
            {
              id: 'utm-antifraud',
              label: 'UTM 归因与防薅羊毛红线',
              status: 'loaded',
              sourceRef: '20261225-hiCreator全量功能更新盘点与卖点借鉴',
              summary: '用 hiCreator 实战交过学费的真实防坑数据护航灵桥与海外增长：严控首触 UTM 归因、按渠道控低价档、杜绝“注册即送”羊毛。',
              cards: [
                {
                  title: '2 条真金白银换来的红线（直接照抄）',
                  badge: '血泪实证',
                  tone: 'warn',
                  items: [
                    '红线 1 · 禁“注册即送免费积分”：hiCreator 实证该策略被薅羊毛导致付费转化率跌至 0.8%；已改为「被邀请人实付充值后邀请人才得奖励」+ 一级按年阶梯分佣（首年 20%、次年 10%）。',
                    '红线 2 · 按 UTM 渠道控首充门槛：Google CPC 单个注册成本约 $38，因此对 utm_source=google&utm_medium=cpc 隐藏低价 ¥59 档（保留自然流量/小红书低门槛），海外同步下线 $9 Light 改推 $19 = 800 积分。',
                  ],
                },
                {
                  title: 'UTM 命名与首触归因标准',
                  badge: '技术规范',
                  tone: 'ok',
                  items: [
                    '标准参数：utm_source=<platform>（threads/x/youtube/reddit）&utm_medium=first_reply&utm_campaign=<product>_<topic>_<date>。',
                    '海外独立站优先记录官网首触 Cookie（如 hc_attr）+ PostHog 首触兜底，注册时刻按设备/同首触剔除异常多号羊毛。',
                  ],
                },
              ],
            },
          ],
        },
        {
          id: 'backlinks-tools',
          label: '外链与工具页增长',
          badge: 'DR / 工具导流',
          l3Tabs: [
            {
              id: 'tool-page-conversion',
              label: '工具页导流转化',
              status: 'loaded',
              sourceRef: '20261223-SEO与GEO独立站调研 + Hanson 周报（待灌入）',
              summary: '用「1 周内可拿真实任务验证、自带可复核公式」的单任务免费工具页拿高意图搜索词与自然外链，再平滑导向主产品注册/API 订阅。',
              table: {
                title: '5 类已核对海外高转化站型与 3 个优先工具页切口',
                headers: ['站型 / 优先切口', '真实标杆 / 目标长尾词', '核心交付与可引用资产', '导流转化路径与首周门槛'],
                rows: [
                  ['切口 1 · 达人寄样报价上限计算器', '对标 OuterSignal｜influencer gifting break even calculator', '固定费上限公式 + 批量议价缺口 + 匿名摘要导出', '单次免费 → 导向 hiCreator 筛选建联；首周 5 人测完≥3 人独立完成'],
                  ['切口 2 · 短视频字幕遮挡检查', '对标 Creatify｜TikTok ad safe zone checker with anchor', 'ASS/手框坐标与时间轴求交 + 冲突时间码 + 规则日期表', '单条浏览器本地免费 → 批检随视频工具转化；首周 3 剪辑师盲测'],
                  ['切口 3 · 视频 API 验收成片成本表', '对标 Artificial Analysis｜video API cost per usable clip', '按模型/分辨率/含音轨/重做率算单条验收价（总支出÷通过条数）', '公开核价表 → 导向灵桥/API 采购；首周 3 采购者对账误差≤5%'],
                  ['程序化计算/目录标杆', 'Wise 汇率换算 / G2 达人数据库筛选', '真实差异化数据组合才建页，附更新时间与核验规则', '换算/对比后直连核心交易或高意向线索表单'],
                  ['Hanson 工具页真实转化漏斗', '待学习分身数据包灌入', '各工具页 UV → 使用完成率 → 注册率 → 付费贡献', '待学习分身数据包灌入'],
                ],
              },
            },
            {
              id: 'ahrefs-dr-ph-backlinks',
              label: 'Ahrefs DR / 引荐域名 / PH 外链',
              status: 'pending',
              sourceRef: 'Hanson 周报外链体系（待灌入）+ 独立站冷启动规范',
              summary: '系统沉淀高权重外链建设路径（Product Hunt 发布、垂直工具目录、可引用核价/基准数据资产），实时 Ahrefs DR 与引荐域名数据待接入/待学习分身数据包灌入。',
              cards: [
                {
                  title: 'Ahrefs DR / 引荐域名 / PH 实盘监控（待接入）',
                  badge: '待学习分身数据包灌入',
                  tone: 'pending',
                  items: [
                    '当前 Ahrefs Domain Rating (DR)：待接入 Ahrefs / 待学习分身数据包灌入（绝不编造虚假 DR 分数）。',
                    '引荐域名数（Referring Domains）与 Dofollow 占比：待学习分身数据包灌入。',
                    'Product Hunt / AlternativeTo / G2 / GitHub Awesome 清单外链进度：待接入跟踪台账。',
                  ],
                },
                {
                  title: '可持续获取自然外链的 3 类资产',
                  badge: '外链方法论',
                  tone: 'ok',
                  items: [
                    '公开基准与核价数据表：带版本日期与原始出处链接（如 fal / Google API 核价表），天然被博主与媒体引用。',
                    '无登录可用小工具：无需注册即可完成一次真实计算/检查，方便在 Reddit / X / 行业 Newsletter 自然传播。',
                    '赞助与排名分离原则：目录与对比页标明更新日期与客观口径，保持可信度才能换来高质量自然回链。',
                  ],
                },
              ],
            },
            {
              id: 'crossborder-billing-compliance',
              label: '跨境独立站收款与冷启动合规',
              status: 'loaded',
              sourceRef: '20261225-灵桥要求与跨境独立站/notes.md',
              summary: '海外独立站 6 层标准底座 + Creem.io MoR 收款提现口径 + 备案边界，保障增长流量进来后能合法顺畅收钱。',
              table: {
                title: 'Creem.io 提现口径与跨境合规检查表（2026-12-25 核实）',
                headers: ['维度', '核实规则与参数', '执行注意点'],
                rows: [
                  ['Alipay 支付宝提现', '支持中国大陆个人开发者，单笔最高 50,000 CNY', '注意收款主体一致性与个人年度 5 万美元外汇额度'],
                  ['国际银行电汇 / USDC', '电汇 $7 或 1%（取高者）；USDC (Polygon) 手续费 2%', '最低提现门槛 $50 USD / €50 EUR；可能有中间行 FX 汇损'],
                  ['结算与清算周期', '每月 1 号与 15 号处理打款；交易约 7–12 天清算期', 'API 业务需控拒付与退款，留存调用日志凭证防风控'],
                  ['ICP 备案边界', '海外服务器且仅面向海外用户无需大陆 ICP 备案', '若切大陆服务器/国内 CDN 面向国内用户才需备案'],
                ],
              },
            },
          ],
        },
      ],
    },

    domestic: {
      id: 'domestic',
      title: '国内增长 · 社媒矩阵与投放方法论',
      subtitle: '覆盖 社媒 UGC / 官号运营 / 广告投放 3 大二级模块与 9 个三级方法论，基于真实兼职产能、评论区转化与 138 帖一手功能卖点。',
      kpis: [
        { label: '小红书无封禁可用号', value: '130', tag: '已核实', tagTone: 'ok', sub: '总注册兼职 194 人 · 小红书号 201 个 · 周目标 200–300+ 篇' },
        { label: '内部写手周产能', value: '140 篇', tag: '已核实', tagTone: 'ok', sub: '8 位写手 · 审核上限 100 篇/周 · 代发成本 ¥12/篇' },
        { label: '高转化新功能卖点', value: '10 项', tag: '138 帖盘点', tagTone: 'ok', sub: 'IG 私信 Tab · 20 天邮箱预热 · 学生首充 8 折等' },
        { label: '过百率 / 社媒监听', value: '待灌入', tag: '待学习分身', tagTone: 'pending', sub: '待接入国内社媒监听与播放-注册相关性实测包' },
      ],
      l2Tabs: [
        {
          id: 'social-ugc',
          label: '社媒 UGC',
          badge: '素人矩阵',
          l3Tabs: [
            {
              id: 'ugc-matrix-tiers',
              label: '国内素人矩阵与三级账号分级',
              status: 'loaded',
              sourceRef: '20261225-xisha与pp增长运营协同工作清单',
              summary: '守住每周 200–300+ 篇安全发稿红线：130 个无封禁可用号强制按「优质 / 一般 / 较新」三级分级派单，护盘同时支撑对外 30–50 元/篇梯度代发。',
              cards: [
                {
                  title: '现行真实产能底盘（2026-12-25 核实）',
                  badge: '一手实盘',
                  tone: 'ok',
                  items: [
                    '兼职代发池：代发群 195 人，总注册兼职 194 人，登记小红书号 201 个，当前无封禁可用号 130 个。',
                    '内容写手池：写手群 221 人，核心活跃写手 8 位，最大产能约 140 篇/周，单人审核上限约 100 篇/周。',
                    '单位经济模型：内部实际代发成本 ¥12/篇；对外客户（Seven 洽谈中）初步定价 ¥30–50/篇，客户自备内容与自审，我方提供《小红书违规风险自查包》。',
                    '双平台复用：企微兼职池普遍持有 Threads 号，启动小红书 + Threads 双平台接单（¥20/篇+评论，首批 20 名额，顺带补发 10 篇抖音/视频号）。',
                  ],
                },
                {
                  title: '三级账号分级与风控派单铁律',
                  badge: 'Tina 定调',
                  tone: 'warn',
                  items: [
                    '优质号（Tier 1）：高活跃老号、低违规记录；仅派已验证安全的成熟爆款模板，严禁拿来测高风险新词或敏感试水稿。',
                    '一般号（Tier 2）：日常主力放量号；承接常规干货、场景案例与评论区软广矩阵。',
                    '较新号（Tier 3）：新入池或低权账号；负责新切入角度测水、养号与低成本铺底，严防连带污染优质号池。',
                    '清退机制：定期核查代发群与写手群不合格人员并回填台账，同步拉新补血解决每日新增无封禁号偏慢卡点。',
                  ],
                },
              ],
              table: {
                title: '国内社媒 UGC 产能与分级目标对照表',
                headers: ['指标项', '当前已核实基线', '目标 / 规范要求', '负责人 / 状态'],
                rows: [
                  ['无封禁可用小红书号', '130 个（总登记 201 个）', '分「优质/一般/较新」三级建档 + 持续扩招', 'pp 建档 / xisha 拍板拉新'],
                  ['周发稿总需求', '写手产能 140 / 审核 100 篇/周', '内部（hiCreator+AIPI）+ 外部叠加 200–300+ 篇/周', '扩容与外部自审边界已明确'],
                  ['单篇成本 vs 对外定价', '内部成本 ¥12/篇', '外部阶梯定价 ¥30–50/篇 + 附《违规风险 Skill》', 'xisha 对齐 ami / 张泽'],
                  ['双号盘活（XHS+Threads）', '首批 20 名额试水', '企微群摸底登记 Threads 号，20 元/篇+评论', 'pp 推进登记'],
                ],
              },
            },
            {
              id: 'comment-soft-ad',
              label: '评论区软广承接',
              status: 'loaded',
              sourceRef: 'xhs-comment-conversion 规范 + hiCreator 138 帖盘点',
              summary: '严格遵守「头图、配图、标题、正文、标签全零品牌」防平台限流违规，全部转化承接通过真人体感评论区 + 手填邀请码闭环完成。',
              cards: [
                {
                  title: '评论区合规与承接 4 铁律',
                  badge: '防违规红线',
                  tone: 'ok',
                  items: [
                    '主帖零品牌：头图、正文、标签不出现任何品牌名或导流词，保证自然推荐流量池不被判定软广限流。',
                    '评论区锚点贴合：大号评论 1 + 小号评论 2 必须紧扣原帖具体细节发问/补充，搭配约 60% 真实情绪表情，杜绝机器人腔。',
                    '无外链归因方案：小红书评论区禁发外链，配合产品内「设置 → 邀请码」手填归因，打通小红书到站内注册/付费数据。',
                    '卖点精准防过度承诺：例如学生/职场新人 8 折须明确「仅限在读学生与毕业 1 年内新人」；IG 批量私信须附「建议每日 ≤100 防封号」。',
                  ],
                },
                {
                  title: '最新高转化评论承接切口（12-25 更新）',
                  badge: '立即可用',
                  tone: 'neutral',
                  items: [
                    '老外不回邮件痛点 → 承接「hiCreator 新上的 IG 站内私信 Tab，任意 INS 号都能绑、自动同步记录（注意每天控制 100 个以内）」。',
                    '应届生/0 经验入行海外 BD 帖 → 承接「学生和毕业 1 年内新人首充 8 折（500 积分 ¥47.2）」。',
                    '开发信进垃圾箱帖 → 承接「连邮箱自动跑 20 天预热养信誉 + 发错 30 秒撤回」。',
                    '寄样催稿查快递帖 → 承接「寄样物流追踪，Excel 批量导单号同页看签收和异常件」。',
                  ],
                },
              ],
            },
            {
              id: 'over100-play-signup',
              label: '过百率与播放-注册相关性',
              status: 'pending',
              sourceRef: '国内社媒数据监听数据包（待灌入）',
              summary: '衡量国内 UGC 矩阵健康度的两大北极星指标：单篇笔记「过百率（小眼睛/播放 ≥100 占比）」与「播放量 → 站内注册相关性」；实盘统计待学习分身数据包灌入。',
              cards: [
                {
                  title: '过百率与归因分析模型（待灌入真实样本）',
                  badge: '待学习分身数据包灌入',
                  tone: 'pending',
                  items: [
                    '过百率定义：单周/单批次发布笔记中 48h/7d 阅读或播放量 ≥100 的篇数占比（分优质/一般/较新账号档位拆算）。',
                    '播放-注册相关性：按日/按主题簇将社媒曝光量、评论区互动量与当日新增自然/小红书注册数做相关性回溯，识别「高播放低注册（伪爆款）」与「中播放高注册（黄金痛点词）」。',
                    '当前数据状态：暂无自动回流的国内社媒监控实盘数值，严禁虚构过百率百分比或相关系数；待 bot:学习分身 补齐历史报表或接入兼职回填表后自动呈现。',
                  ],
                },
              ],
              table: {
                title: '过百率与播放-注册监控空态表（如实标待接入）',
                headers: ['账号层级 / 渠道', '样本篇数', '48h 过百率', '均值互动（藏/评）', '归因注册 / 相关性'],
                rows: [
                  ['小红书 · 优质号（Tier 1）', '待接入', '待学习分身数据包灌入', '待接入', '待接入'],
                  ['小红书 · 一般号（Tier 2）', '待接入', '待学习分身数据包灌入', '待接入', '待接入'],
                  ['小红书 · 较新号（Tier 3）', '待接入', '待学习分身数据包灌入', '待接入', '待接入'],
                  ['抖音 / 视频号补发样本', '待接入', '待学习分身数据包灌入', '待接入', '待接入'],
                ],
              },
            },
          ],
        },
        {
          id: 'domestic-official',
          label: '官号运营',
          badge: '监听与预制流',
          l3Tabs: [
            {
              id: 'domestic-social-listening',
              label: '国内社媒监听拆解',
              status: 'partial',
              sourceRef: 'hiCreator 竞品 ek 动态 + 国内社媒监听（待接入）',
              summary: '建立「产品新功能上线 + 竞品动态 + 国内社媒爆款」三合一监听拆解机制，把竞品在打的痛点 24 小时内转成我方多角度内容排期。',
              cards: [
                {
                  title: '已跑通的实战监听闭环案例',
                  badge: '12-25 实证',
                  tone: 'ok',
                  items: [
                    '竞品对标响应（ek vs hiCreator）：12/25 hiLab 上线 IG 私信 Tab，第一时间识别竞品 ek 也有类似功能，Colin 拍板「多做几个重点宣传」，立即切出实操录屏 + 差异化话术铺量。',
                    '选题结构纠偏（AIPI）：监听对比发现「纯 API 功能罗列」转化平庸，而「Agent 结合真实场景」新客付费率达 36.4%，果断把写手选题 ≥50% 切向 Agent 实战场景。',
                    '44,020+ 爆款素材池联动：可直接切至一级 Tab「素材产出 → 爆款素材榜」检索小红书/抖音实时高藏赞比样本并一键打开深度拆解抽屉。',
                  ],
                },
                {
                  title: '自动化国内社媒竞品监听台账（待灌入）',
                  badge: '待学习分身数据包灌入',
                  tone: 'pending',
                  items: [
                    '待学习分身补充国内社媒（小红书/抖音/B 站/知乎）核心竞品官号与腰部博主拆解样本，包括高频爆款钩子、评论区截流话术与投流加热特征。',
                  ],
                },
              ],
            },
            {
              id: 'official-sop-weekly30',
              label: '官号运营 SOP 与每周 30 篇预制流',
              status: 'loaded',
              sourceRef: '每周 30 条单图预制笔记规范 + skill-1',
              summary: '标准化周度官号与预制图文生产流水线：分类海报归档、双维打乱防聚集、3:4 精确像素与飞书全量回读核验。',
              cards: [
                {
                  title: '每周 30 篇预制表硬标准',
                  badge: '已固化 SOP',
                  tone: 'ok',
                  items: [
                    '版式与像素：精确 3:4 封面，禁用干瘪纯大字报；短标题 8–16 字（严守 <20 字），单图头图贴 A 列、B–F 留空。',
                    '双维打乱防聚集：上传前必跑 weekly_shuffle_upload.py，按视觉系列（cover_type）+ 内容题材（topic_cluster）双维打乱，严禁表内按系列扎堆。',
                    '图文与评论闭环：每篇配齐 6 列/20 列标准交付（标题、正文、去品牌标签、评论任务、大号评论 1、小号评论 2），上传后 lark-cli 全量回读验真。',
                  ],
                },
              ],
            },
            {
              id: 'selling-points-10',
              label: '卖点弹药库（10 大高转化新功能）',
              status: 'loaded',
              sourceRef: '20261225-hiCreator全量功能更新盘点（138 帖）',
              summary: '2026-09-03 至 12-25 共 138 帖一手已上线功能事实全量沉淀，供国内社媒写手、口播脚本与评论区直接调用。',
              table: {
                title: 'hiCreator 10 大已核实高转化卖点与合规边界',
                headers: ['#', '新功能模块', '一手事实与边界口径', '推荐痛点切入角度'],
                rows: [
                  ['1', 'IG 站内私信 Tab（12-25）', '不限企业号，批量导入群发 + 站内同步记录；官方建议日 ≤100 防封', '老外不看邮件 / 切号聊丢记录'],
                  ['2', '邮箱 20 天预热 + 30s 撤回', '自动预热养信誉、多邮箱分散发、改主题引历史、30s 撤回', '开发信进垃圾箱 / 发错邮件社死'],
                  ['3', '学生/新人首充 8 折（12-17）', '仅限在读学生及毕业 1 年内新人：500 积分 ¥47.2 / 3000 积分 ¥239.2', '0 经验入行海外达人营销低门槛试用'],
                  ['4', '寄样物流追踪（11-27）', 'Excel 批量导物流单号，同页筛在途/签收/异常包裹', '寄出几十个样品翻表查快递到眼瞎'],
                  ['5', '视频字幕翻译 + 免登送审', '自动双语字幕下载 + 分享链接给老板/品牌方免登录审片', '听不懂小语种交稿 / 群里反复发大视频'],
                  ['6', '推广短链追踪（12-09）', '绑 Campaign/达人看点击与 UV，发出后随时改目标链接防 404', '达人带货归因不清 / 活动结束链接失效'],
                  ['7', 'TikTok 小黄车 + 竞品反挖', '小黄车筛选（+1 积分/人）、TT/IG/YT 反挖竞品合作达人、118 国/63 语', '电商带货精准找人 / 抄竞品作业'],
                  ['8', 'X 达人+单帖双维受众 + 邮箱反查', '单帖受众分析（主要竞品暂无）、凭邮箱反查 4 平台达人、单次 500 条', 'AI/SaaS 出海 X 投放 / 老邮箱表补画像'],
                  ['9', 'AI Agent 生态（hiLab-skill）', 'Codex / Claude Code / Cursor / WorkBuddy 自然语言找达人与写发邮件', '老板个人 IP / AI 自动化实测爆款选题'],
                  ['10', '结构化报价砍价 + 自动放款', '中文自动译英、区间砍价 + 实时 CPM 汇率、按单条验收打款发凭证', '跨时区谈价难 / 团队避坑共享黑名单'],
                ],
              },
            },
          ],
        },
        {
          id: 'paid-ads',
          label: '广告投放',
          badge: '放大与风控',
          l3Tabs: [
            {
              id: 'ads-scaling-sop',
              label: '官号运营与投放放大 SOP',
              status: 'partial',
              sourceRef: 'hiCreator CPC 实证 + 国内投流放大规范',
              summary: '坚持「自然流先验证 → 跑出高转化痛点再加热/投流 → 按 UTM 控首充门槛保 ROI」三段式投放纪律，实时投放账单待接入。',
              cards: [
                {
                  title: '自然验证 → 投放放大 3 步法则',
                  badge: 'ROI 护城河',
                  tone: 'ok',
                  items: [
                    '先自然测款：严禁未经自然 UGC / Threads 验证的纯功能文案直接烧钱投流（参考生财吕秀才反例：投流两周零单）。',
                    '放量选材标准：优先挑选高收藏比（藏赞比 >25% 干货型）或自然评论区已有高意向求链接/问价格的笔记进行薯条/聚光/信息流加热。',
                    '渠道分级定价门禁：当付费投放单注册成本偏高时（如 hiCreator 实测 Google CPC ≈ $38/注册），自动按 UTM 对付费流量隐藏低价试水档，提升首单回本率。',
                  ],
                },
                {
                  title: '国内广告投放消耗与 ROI 实盘（待接入）',
                  badge: '待接入投放数据',
                  tone: 'pending',
                  items: [
                    '当前状态：尚未接入小红书聚光/薯条、抖音千川/DOU+ 或百度 SEM 实时消耗接口，严禁虚构消耗、CTR、CPL 或 ROI 数值。',
                    '待学习分身数据包灌入或接入投放回传后，按计划维度展示消耗、点击、注册成本、首充回本周期。',
                  ],
                },
              ],
            },
            {
              id: 'referral-antifraud',
              label: '转介绍裂变与防薅羊毛机制',
              status: 'loaded',
              sourceRef: 'hiCreator 裂变防坑实证 + 随手记真实空态看板',
              summary: '真实空态（0 邀请 / 0 激活 / 0 转化 / ¥0.00 奖励）绝不造假，同步固化“实付才返奖 + 一级按年分佣 + 邀请码手填”机制。',
              renderInteractiveReferral: true,
            },
            {
              id: 'attribution-admin-recall',
              label: '投放归因与 /admin 召回闭环',
              status: 'loaded',
              sourceRef: '20261225-hiCreator /admin 精细运营三件套',
              summary: '流量投进来之后靠精细化分层召回把注册沉淀为长期付费客户，沉淀至灵桥与后续独立站 /admin 通用能力。',
              cards: [
                {
                  title: '/admin 高效转化与召回 3 件套（已核实借鉴）',
                  badge: '可复用底座',
                  tone: 'ok',
                  items: [
                    '1. 条件筛选一键邮件召回：按是否付费、注册时间、活跃度、邮箱后缀精准圈人触发召回邮件。',
                    '2. 工作邮箱高意向分流：自动排除 gmail / 临时邮箱，仅向企业工作邮箱露出企业试用入口并推送飞书群人工跟进。',
                    '3. 余额低水位防断流：付费账号余额低于阈值时按最近充值语种自动发邮件 + 侧栏图标变红提醒复充。',
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = METHODOLOGY_DATA;
  } else {
    root.__SSJ_GROWTH_METHODOLOGY__ = METHODOLOGY_DATA;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
