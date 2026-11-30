# 内容分发模块交付（2026-12-01）

## 基线与范围

- 正式入口 `https://suishouji.wang/` → 内容分发；实际 iframe 为独立 Worker 的 `/ip/index.html?view=distribution&embed=1&shell=1`。
- 集成基线 `27f81f0d6d0d0ce8e918fac3deaf5dc2fda715e7`；原活跃检出未修改。独立副本 `D:/Applications/PersonalAssistantModules/distribution`，分支 `codex/module-distribution`。
- `public/` 是旧雏形，不是正式发布资产；正式源码 `suishouji-preview/ip/`，构建 `scripts/build-online.mjs`。
- 原有正式二级内容是账号列表和排期列表，没有页内标签；草稿列表位于生成页。原检出中的未提交草稿编辑、预览端口等工作不在此基线，不覆盖或复制它们。

## 设计与实施

全站总名为个人助理，本板块标题为内容分发，板块内工作标签低一级。沿用白绿、浅底白卡、桌面优先；页内横向标签使用选中下划线，支持方向键和 Home/End，当前标签写入 URL，刷新可恢复。

1. 账号与人设：保留添加、编辑、删除与现有人设信息；首次打开优先实际账号卡，隐藏四个占位统计卡但保留原渲染依赖节点。
2. 草稿分配：在分发页直接显示已保存草稿、原账号、内容摘要；使用专用表单选择发布账号和时间。不移动生成页草稿 DOM，兼容独立草稿编辑工作。
3. 发布排期：替换浏览器 prompt；关联 `draftId/accountId`，保留账号快照；北京时间 `scheduledAt` 带 `+08:00`，列表按时间排序，可重新打开修改。阻止无效日期、过去时间、重复活跃分配；已人工确认发布的任务须先更正回传才可改期，避免把已发布记录改指其他账号。
4. 回传状态：新增人工待发布、已发布、失败、取消；已发布必填 HTTP(S) 作品链接，记录 `source:manual`、备注和更新时间；不调用任何外部发布接口。

变更独立为 `distribution.js/.css` 和纯验证 `distribution-utils.js`。共享改动仅为 index 资产引用/品牌、app 标题一处和构建资产注册一行。沿用现有 save/flushWorkspace 快照，未修改服务端或数据库结构。

## 验证

- `node --test tests/*.test.mjs`：42 项通过，含日期、关联、重复分配、已发布任务保护和人工回传链接校验。
- `node scripts/build-online.mjs`、三个新增 JS 语法检查、`git diff --check`。
- 独立 EgoLite TaskSpace 中使用本地 Worker+D1 替身，端口 8782；测试数据只有虚构账号与草稿。添加 A/B 账号及人设→本地模板生成并保存→草稿分配→账号 A 排期→刷新重开恢复→人工已发布空链接拦截→带 example.com 测试链接保存及刷新→改回待发布→改选小红书账号 B 与新时间→刷新重开恢复。
- `/api/workspace` 重读确认账号 B、时间 `2026-12-04T20:30`、`scheduledAt=2026-12-04T20:30:00+08:00` 与 pending 人工状态；并非仅 DOM 或浏览器缓存断言。
- 键盘 ArrowRight 同步选中状态、焦点与可见面板；桌面无横向溢出。截图只包含虚构测试数据，留 D 盘任务目录，不纳入仓库。
- 测量：正式首页导航加载约 429ms；本地工作页一次加载约 200ms。环境不同，不能解读为性能提升，未据此实施性能优化。

## 集成与待办

由原发布流程统一 cherry-pick 和部署；本分支不部署。与生成模块如同时修改 index/script 入口，保留双方脚本且 distribution 在 app 后加载。必须保留原 `#accounts/#jobs/#account-count/#draft-count/#job-count` 节点。若后续重构 render，应从原 render 调用分发渲染或提供统一刷新事件，避免移除当前包装入口。

原数据中缺少 draftId 的历史排期仍可显示与登记回传；编辑将明确说明原草稿不存在，不猜测关联。现有快照仍按浏览器工作区隔离；平台授权、自动发布、自动回传均未接通。部署后还需正式 iframe 中刷新重开验收；实体迁移当前只支持 blocked 发布状态，人工回传字段尚无关系型迁移映射，不能声称已支持迁移这些回传资料。
