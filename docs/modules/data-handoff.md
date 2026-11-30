# 抓取看板模块交付（2026-12-01）

## 基线与集成

- 工作副本：D:/Applications/PersonalAssistantModules/data，分支 codex/data-workbench。
- 基线：远端 codex/personal-assistant-entry 的 6eaa118，包含作品资料 eba9313 / 合并 3f34546；没有切换原 D:/Applications/CantoneseIP 检出。
- 正式用户路径：suishouji.wang → 个人助理 → 抓取看板；独立模块为 /ip/index.html?view=data&embed=1&shell=1。内部标签支持 dataTab=accounts/posts/sources。
- 首次 EgoLite 只读核实时，正式根域名该浏览器得到旧随手记且没有个人助理壳层，未拿线上状态代替本地验收。记忆中另有发布成功记录，可能存在路由/浏览器状态差异，由唯一发布流程复验。
- 本提交只交付代码，不发布。集成后重新 build，新增三个静态资产必须随 Worker 同步。

## 每个内部标签

| 标签 | 变化 | 验收 |
| --- | --- | --- |
| 对标账号 | 保存真实主页、平台、研究方向；名称/平台搜索，编辑删除；作品计数与查看作品；独立于发布账号 | 新增→刷新仍在，改名后两条作品同步关联；删除账号后两条作品保留 |
| 作品资料 | 复用 references.js 录入/编辑/删除，折叠表单和一个添加主动作；平台、账号、指标已提供/未提供、最低点赞及排序；按当前筛选导出 JSON/CSV | 0 被视为已提供；最低 0 排除 null；只看未知不混入 0，合计显示未提供；空结果禁用导出；实际下载 JSON、CSV |
| 数据源 | 原资源/续费、插件导入、备份入口归入本页；增加只读状态检查及失败反馈；禁止未经配置授权的实际采集 | /api/status 未配置返回正常文案，503 替身显示可重试；未请求供应商 |

## 数据与兼容

对标账号沿用现有 resources 快照：type=对标账号，name/平台 platform/主页 purpose/方向 focus。无新数据库迁移，现有云同步和完整备份能保留扩展字段；普通资源列表排除该类型，避免误用普通资源编辑器。账号与作品以平台+显示名称关联，重命名会一起更新关联作品；删除不级联删除作品。后续关系型迁移须给该资源类型独立映射，不把它当发布账号。

references.js 只增加可选 rowsOverride 参数，避免修改原始 state 后渲染。app.js 只过滤资源列表。index.html 增加模块脚本/样式并移除截图占位资料，总名称统一个人助理；构建入口增加三份模块资产。共用入口冲突时按上述语义保留其他板块增量；data-utils.js 必须位于 references.js 之前，data-workbench.js 位于之后。

## 验证与限制

- node scripts/build-online.mjs；node --check 浏览器脚本与 Worker；node --test tests/*.test.mjs。
- EgoLite 独立 Space，以本地 Worker + 隔离 SQLite 和 example.com 测试素材验证。不使用真实账号授权、不调用付费接口、不写线上工作区。
- 2036px 桌面截图已人工检查：浅底、白卡、绿色选中下划线、40px 标题；无横向溢出。一次本地重新加载 load=145ms、DOMContentLoaded=125ms，仅为本地小样本，不等同线上性能结论。
- JSON 的未知指标保留 null，CSV 对应空字段；零值保留 0。CSV 对公式开头作文本转义。
- 未完成：真实采集服务配置、费用授权、分页游标/指标时间线等真实采集扩展，由授权后的后续工作处理。当前不开放采集按钮。
- 当前未改站点根壳层路由，原发布流程需复验正式 iframe、跨站存储和每个标签刷新。
