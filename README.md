# 个人助理

正式体验入口：<https://suishouji.wang/>，沿用随手记的白绿配色。左侧主导航提供首页、内容分发、抓取看板、内容生成、随手记录、代码仓库、对话记录。随手记录保留原首页与页内生活工具；嵌入的其他模块来自独立工作台。备用独立工作台：<https://solo-content-workspace.duibiao-ads.workers.dev/>；旧站备用入口：<https://suishouji.duibiao-ads.workers.dev/>。新旧工作区数据独立。

入口通过精确根路径 `suishouji.wang/` 的可撤销 Worker 路由接入，原随手记 Worker、自定义域名和数据绑定不变；旧站静态资源与 `/api/` 仍由原 Worker 处理。`www.suishouji.wang` 仍显示原站。根路由失败时可移除该路由恢复旧首页，详见 `docs/随手记入口集成与回滚.md`。

## 目前能使用什么

- 「对话记录」的项目发布档案可跨电脑查看，支持搜索、复制和导出。每次更新按 AGENTS.md 记录改动、接口、会议决定、验证和待办。
- 抓取看板可手动记录作品链接和互动指标。

- 新增、编辑账号；使用本地模板生成及保存剧情草稿；把草稿安排到账号并记录排期。排期处于未授权状态，不会自动发布。
- 新增、编辑 Token / API / 域名 / 网站 / 订阅的元信息与到期日；支持浏览器插件的 JSON 记录导入及工作台备份导出、合并导入。不要在记录中填写密钥。
- 新站随手记录支持新增、编辑和删除。账号、草稿、排期、资源与记录保存到独立 Cloudflare D1 中。

在线体验站使用独立 Cloudflare Worker `solo-content-workspace` 和 D1 `solo-content-workspace-data`。D1 当前每个浏览器工作区存一条带版本号的 JSON 快照，不是正式的关系型生产数据模型。工作区通过保存在当前浏览器的随机标识隔离，**没有正式用户身份验证或多人权限管理**；清理数据或更换浏览器前需导出备份，请勿存放密钥、敏感公司数据。云端体验不等于企业安全或多人协作。

「[平台分发](https://suishouji.wang/#distribution)」提供网站内的抖音视频编辑和投稿。管理员需为此网站的抖音开放平台应用开通 `video.create.bind` 并登记回调 `https://suishouji.wang/api/distribution/douyin/callback`。在 Worker Secrets 中设置 `DOUYIN_CLIENT_KEY`、`DOUYIN_CLIENT_SECRET` 及 `DISTRIBUTION_ENCRYPTION_KEY`（32 个随机字节经 Base64 编码）。加密密钥用于保存平台令牌，须保留备份，轮换需先迁移或重新授权。用户在发布页绑定自己的抖音账号。平台返回稿件编号后网页记录为已提交，最终是否公开以平台审核为准。未配置网站代发时可在编辑后进入抖音创作者中心。

尚未接通：万有引擎真实采集、千问真实生成、媒体渲染、其他平台的云端自动发布、设备群控、私域和自动续费提醒。接口在未配置时返回明确提示，外部付费服务和平台权限须单独开通与验证。

## 源码与版本

GitHub 私有仓库：<https://github.com/lnzhihao/solo-content-workspace>。当前发布基线 `codex/ip-workbench-prototype`；早期基线在 `main`。用户授权本项目经检查和预览测试后自主合并上线，不再逐次确认；业务数据独立于代码仓库，数据库迁移、备份和回滚单独处理，不覆盖原站。付费购买、充值和升级仍须用户决定。

云端体验站当前通过 Cloudflare Worker 在线编辑器部署，D1 绑定名 `DB`；可通过 Worker 的 Deployments 查看和回滚版本。构建：`node scripts/build-online.mjs` 输出未纳入 Git 的 `build/online-worker.mjs`。部署前必须先检查绑定、源码差异及在线体验；未来接入 Git 自动部署需先核对配置和权限。

## 本地开发与验证

Node 24：`node src/server/local.mjs`，访问 `http://127.0.0.1:8767/`；这是仅绑定本机的开发服务，SQLite 位于 `data/workspace.sqlite`，不是线上 D1。`node scripts/build-online.mjs` 后可运行 `node scripts/preview-online.mjs` 访问 `http://127.0.0.1:8768/`，以本地 SQLite 模拟体验 Worker 的 D1 接口。

`node --test tests/*.test.mjs` 验证权限门禁、供应商适配器模拟、去重及快照、数据库迁移、数据版本冲突、成本计算和在线 Worker 工作区隔离。`extension/` 是一键记录网站的 Manifest V3 插件源码，支持导出 JSON；尚未安装验收或发布。

架构与生产迁移边界见 `架构设计.md`，官方模型接口与价格依据见 `生成式API调研.md`。不得把密钥写入网页、代码、备份或聊天。

2026-12-01 开发分支新增实体迁移和可信身份的本地验证代码；线上体验版尚未使用这些实现。预检、备份、撤销条件及发布步骤见 `docs/预览与迁移发布流程.md`。

「代码仓库」和「对话记录」入口已上线，可维护资料、搜索交接并导出 Markdown / JSON；线上验证了保存和重读。数据仍是体验快照，可供远程 Coders 安全访问的认证 API 仍待实施；不要在体验站填写凭据。旧版客户端向新版服务提交不完整工作区时会被拒绝，防止覆盖新增数据。实体迁移仍仅在本地测试，尚未用于线上。

随手记录支持添加标签、按文本／类别／标签搜索；旧的无标签笔记仍可读取。

作品资料已上线，支持手动录入来源、账号及点赞、评论、分享，筛选并导出 JSON。缺失指标保留为未知，自动采集待接入。

微信网站应用 OAuth 接入条件、万有引擎现状和设备桥接边界见 `docs/接入调研与设备边界.md`。
