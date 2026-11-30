# 代码仓库板块交接 · 2026-12-01

## 基线、入口与边界

- 开发副本：`D:\Applications\PersonalAssistantModules\projects`；分支 `codex/projects-module`；基线 `27f81f0`（当时 `origin/codex/ip-workbench-prototype` 同步到此提交）。主检出未修改。
- 正式入口 `https://suishouji.wang/` → 代码仓库 → 嵌入 `https://solo-content-workspace.duibiao-ads.workers.dev/ip/index.html?view=projects&embed=1&shell=1`，已用 EgoLite 实际核实。
- 原版没有独立内部标签，项目与资料编辑堆在同页。新增四个内部标签。全站名称是“个人助理”，代码仓库是其业务入口，标签属于板块内部。
- 不部署、不操作真实外部账号、不使用付费接口。持久化仍走现有工作区快照，未改变数据结构或身份边界。

## 四个内部标签

| 标签 | 已实现 |
| --- | --- |
| 项目目录 | 项目总览、资料与交接数量、名称编辑、项目搜索、查看所属资料；新建项目使用原生对话框 |
| 仓库资料 | 按项目、类型和关键词筛选，新增与编辑资料，删除确认；仅完整 HTTP/HTTPS 地址提供外链 |
| 版本与链接 | 集中展示仓库、分支/版本、线上/预览三种资料，复用编辑与项目搜索 |
| 查找交接 | 按所属项目、标题、版本及完整字段检索，展开全部内容，跳往现有交接编辑器并聚焦标题 |

列表优先展示真实资料，空状态含操作指引。白色卡片、浅底、绿色主动作、横向导航与选中线；对话框支持 Escape 和原生焦点返回。保留整体上下文 JSON 导出。

## 合入要点

- 新文件 `suishouji-preview/ip/projects.js`、`projects.css`：板块独立 UI，封装自身状态，包装 `renderKnowledge` 保持原交接列表更新。
- `knowledge.js` 只删除 `initializeKnowledge()` 中的自动示例写入；既有资料不删除。请与交接板块改动人工核对这一个函数。
- `index.html` 加入项目 CSS/JS，统一 title、侧栏品牌和页眉为“个人助理”。其他模块也可能修改此入口，合入时必须保留所有新增脚本。
- `scripts/build-online.mjs` 增加两个静态资源，不修改 Worker API。
- `projects.js` 负责 `view=projects` 的直接入口激活，修复旧版 query 只识别三个早期视图的问题。
- `renderKnowledge` 原渲染仍被调用，以维持现有 handoff select/list 与编辑事件。项目区有隐藏兼容节点，避免影响它们；后续如拆分 knowledge 渲染器，可移除此兼容层。

## 验证

- `node scripts/build-online.mjs` 成功；`node --check suishouji-preview/ip/projects.js` 成功。
- 全量 `node --test tests/*.test.mjs`：41 项通过，包含 2 项新增初始化回归测试。
- EgoLite 独立 TaskSpace：正式入口核查，本地独立端口 8775 + 独立 SQLite 测试库。
- 浏览器完成：真实空状态；项目新增；资料新增/类型编辑；版本与链接；无结果与重置；人工交接保存、版本检索、查看/编辑跳转并聚焦；JSON 导出；刷新后 1 项目、1 资料、1 交接重读。
- 安全显示检查：HTML 测试字符串保持文本，0 个注入 img；javascript 地址 0 个可点击链接。
- 可访问性：Escape 关闭对话框，焦点返回主动作；结果计数 status/live；编辑/删除具具体资料名；无横向页面溢出。
- 实测临时构造 1000 条资料同步渲染约 36 ms，随后恢复；该值只衡量本机 DOM 生成，不代表云端网络或大规模长期负载。
- 桌面截图仅包含合成测试数据并人工查看，未复制正式站的个人信息到交付。

## 未解决

- 待原发布流程统一合入并对正式部署验收；此分支没有发布。
- 交接工作台本身由另一个板块负责，这里只负责检索与跳转；依赖其保留 `handoff-project`、`handoff-title`、`data-edit-handoff` 接口。
- 工作区仍按浏览器隔离，没有新增跨浏览器身份认证或仓库自动同步。
- 未增加项目删除，避免无确认的关联资料/交接级联丢失；可编辑项目名称。

本次接口：沿用 GET /api/workspace 读取与 POST /api/workspace 保存（含 revision）；无接口变更，无新增第三方调用。讨论依据：本板块授权任务与 2026-12-01 追加层级说明；本次无会议。新凭据保护通过合成 `password: test-only-example` 触发内联错误且保持对话框打开。正式发布前，请集成人将本模块摘要加入现役 `handoff-releases.js`，本副本基线尚无该文件，避免与交接负责人正在创建的同名档案冲突。
