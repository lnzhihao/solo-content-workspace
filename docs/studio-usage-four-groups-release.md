# 接口消耗看板正式发布核验

本次从老板批注原图和 v213 工作区基线 `e37753d` 出发。正式发布分支 `codex/ip-workbench-prototype` 在复工时为 `2b27c60`，已包含在当前工作区历史中。正式站的 v213 生产模块另有直发布署增量，仓库常规构建包只用于单测，发布从当前生产模块改起。

## 发布前

- 在授权 Cloudflare 会话读取 `solo-content-workspace` 当前 deployments、设置及 multipart 源码。协调者已核对当前 100% 流量版本为 `5810d4f0-75b0-4571-b3ae-8525b57a4162`，部署为 `3fdbeac0-72ab-4347-bd09-f499ef326214`，兼容日期为 `2026-11-30`，绑定共 9 项。发布前重新读取这些值及远端分支。
- 保存原始 multipart、设置和部署 ID 到权限受限的临时目录。若生产部署或远端有新代码，重新确认已纳入变更和四资产结构，再生成候选包。
- 对 multipart 内包含工作台资产映射的 JavaScript 模块执行补丁。脚本要求四个目标均存在且保有 v213 关键锚点，仅替换其 HTML 字符串。保留 multipart 其他模块、资产、路由及设置。

```sh
node scripts/patch-studio-usage-worker.mjs --worker /受限目录/生产模块.mjs /受限目录/候选模块.mjs
node --check /受限目录/候选模块.mjs
node scripts/build-online.mjs
node --check build/online-worker.mjs
node --test tests/*.test.mjs
```

候选补丁会打印输入和输出 SHA-256，便于与授权会话复核。查询当前 active deployment 后上传候选版本，在读回绑定和兼容设置后切流。切流前再次核对 active deployment。授权会话保存新 versionId、deploymentId、旧 versionId 与仓库提交，凭据及生产 multipart 留在受限目录。

## 线上回读

在当前机器从工作区运行以下命令，使用 `chrome-headless-shell`，结果写入 `build/usage-validation/`。

```sh
node scripts/verify-studio-usage-online.cjs
```

检查正式根路径、`/studio` 无参数、四个 HTML 入口、五筛选、三种宽度、Token 和 Flow 曲线、现金全零摘要，以及指定项目深链实播。现有 `workflow` 深链进入 AI 编导进化库，`usage` 进入接口消耗看板。该脚本也确认浏览器请求轻量状态成功和预览视频实际响应 206。候选试测设置 `USAGE_CANDIDATE_HTML`，仅替换文档响应，接口和视频沿用真实网络；正式验收运行时保持此变量未设置。

部署前实测，轻量状态为 47,118 字节，共 63 条项目，含 38 条带预览轨道的项目。样片 `story_mxyibe7k_j20g` 的 Range 响应为 206，流尺寸为 720 × 1280。正式验收后复核 `runner` 仍为 `paused=true`。

已有钱包和 Flow 读取生产汇总快照。蝉镜按 2026-12-22 20:10 的实测展示，爱给的检索额度按 2026-12-22 快照展示。TikHub 官方账户接口需要账户令牌，现有工作台只登记备用采集，任务环境没有可用账户配置，所以余额继续标为待核。无新增付费请求。

## 回滚

若发现四入口不一致、旧接口失效、视频不能实播或绑定变化，使用授权 Cloudflare 会话恢复切流前记录的生产版本至 100%，回读 active deployment 和绑定，再检查原入口、`state?lite=1` 与视频 206。恢复版本即可，业务数据和本机执行器无需操作。
