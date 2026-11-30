# Coders 交接记录模块交付（2026-12-01）

状态：本地完成，未发布。基线 27f81f0（发布分支 codex/ip-workbench-prototype）；main 当时为 0177f2d，不能用 main 覆盖发布分支。
独立副本 D:/Applications/PersonalAssistantModules/handoffs，分支 codex/module-handoffs。

## 各内部标签

- 交接概览：默认真实记录优先，每项目最新一条。当前进度、下一步、阻碍分开呈现；状态由已有字段推导，不把“没有问题”误标成完成。
- 下一步：优先展示行动与阻碍，缺失字段提示待补充。
- 历史查找：显示所有记录，支持项目选择、项目名称/标题/版本/全文搜索。
- 共用详情：展开本 projectId 的项目资料、决策、测试、版本；跳转代码仓库并选中对应项目；保留新增、编辑、删除、JSON 和 Markdown 导出。Markdown 修复可读换行并带项目名称。
- 视觉：个人助理为总品牌，Coders 交接记录为业务入口，内部导航低一级；白绿、浅底白卡、选中下划线、38px 标题，一个新增主动作。

## 集成边界与重叠取舍

新增 handoffs.js / handoffs-utils.js / handoffs.css；只在 index.html 加载它们，在 build-online.mjs 注册三个资产。未改 knowledge.js、workspace-shell.js、app.js 或后端。
交接视图继续使用原 #handoffs，隐藏旧长列表，复用原表单、保存与校验，包装 renderKnowledge 刷新工作页，不创建平行路由。
原开发检出新增但尚未提交 handoff-releases.js，与本模块存在页面功能重叠。保留其发布档案数据，不再实现第二个发布档案页；本模块兼容提前加载的 const releasedHandoffs，将其合并展示、按 ID 去重、只读且允许 Markdown 导出。api/minutes/source 可搜索与展开。原开发者需在 knowledge.js 与 handoffs.js 之前加载并在构建资产表注册 handoff-releases.js。该文件内容未复制，以免覆盖在做变更。若原开发另有交接 UI，选择本页或把本页的筛选/项目材料能力移植到其 UI，不能同时挂载两套 renderKnowledge 包装。
项目模块若改名移除 #item-project 或 .nav[data-view=projects]，需适配跳转；内嵌项目材料仍可阅读。

## API 与数据

无新增或变更 API。保留 GET/POST /api/workspace 与 revision；无付费调用、外部内容发布或真实账号操作。沿用手写交接结构。状态仅由 openIssues / nextSteps 推导；历史是多条交接记录，不是编辑审计日志。发布档案随代码交付；手写记录仍是浏览器标识隔离，不宣称跨设备自动同步。
讨论依据：用户要求分模块并行、桌面优先、总品牌个人助理、真实内容全链路材料可追溯；本次无另行会议。

## 验证

- node --test tests/*.test.mjs：43/43 通过。
- node scripts/build-online.mjs：成功；node --check handoffs.js：成功。
- EgoLite 确认正式 suishouji.wang 载入工作台 Worker，并通过顶部交接按钮加载 /ip/index.html?view=handoffs&embed=1&shell=1。
- 本地 Worker 8796，用合成数据验收新增、刷新保留、下一步、全文空结果、历史两条、编辑取消、跳转项目、展开项目资料。
- 桌面与 390px 窄屏无横向溢出，截图已人工检查；桌面 DCL 约 262ms，仅为本地单次测量。
- 修复混合 +08:00 / Z 时间字符串排序错误；新增实际时间排序回归测试。
- 截图/脚本仅在 D:/Applications/EgoLite/Tasks/handoffs-20261201，未提交个人信息或测试业务数据。

## 统一集成后待验收

1. 原发布档案数据加载顺序、资产注册、只读展示在完整新基线上验证；本地当前基线未含其未提交文件。
2. 将同一粤语短片的来源、脚本、分镜、成片与排期以同一 projectId 项目资料关联；本模块已提供读取能力，但未伪造外部成片或真实发布证据。
3. 真实授权、付费采集/生成和发布由原流程决定。本模块不发布。
