# 视频工作流阶段二发布与回滚

正式基线为 v214，提交 `b5a8961a894a6993fc8174ccac99f63e51ef367b`，Worker 版本 `2384405c-3846-41b9-bd47-30e17ac4d6eb` 为本次回滚点。授权会话核对了部署 `c8fe29cc-5b24-4918-8db2-13febade9db1` 的 100% 流量、单个生产模块及九项绑定。

## 生成候选

需使用授权会话导出的同指纹生产模块。工作树的常规 Worker 构建用于仓库回归检查。

```sh
git fetch origin
node scripts/build-online.mjs
node --check build/online-worker.mjs
WORKFLOW_V214_MODULE=build/production-v214.worker.mjs node --test tests/*.test.mjs
node --test src/workflow/cli/test/*.test.mjs
node scripts/patch-studio-workflow-worker.mjs --worker build/production-v214.worker.mjs build/workflow-release.worker.mjs
node --check build/workflow-release.worker.mjs
```

补丁再次核对模块 SHA-256，替换四个内联 HTML 资产，另外在已有 Studio V2 请求处理器注入工作流和正式送审门禁。使用已有部署流程保留绑定和流量配置。切流前再回读当前部署，任何基线漂移均停止上传及切流。异常恢复上述回滚版本至 100% 后复核正式入口和既有播放。

```sh
node scripts/verify-studio-workflow-worker.mjs build/workflow-release.worker.mjs 私有项目明细.json 私有轻量状态.json
WORKFLOW_EVIDENCE_DIR=build/workflow-validation node scripts/verify-studio-workflow-online.cjs
```

第一条在进程内用真实项目只读快照和临时模拟 KV 执行候选 Worker。第二条在正式站验证三端流程图、深链、旧首页四组、轻量接口与 720p/206 播放，并保存内部截图。通过 `WORKFLOW_CANDIDATE_MODULE`、`WORKFLOW_REAL_LITE` 和 `WORKFLOW_REAL_DETAIL` 可在切流前复用脚本，脚本会明确标为候选截图。

## 证据与状态

- `GET /api/studio-v2/workflow-summary` 返回真实项目摘要和路由状态。可传 `limit` 或 `projectId`，响应上限 60,000 字节。规则、台账和模具由 `GET /api/studio-v2/workflow-catalog` 提供，试算与 CLI 共享确定性函数。工作流页不请求全量状态。
- `POST /api/studio-v2/workflow-confirm` 复用现有管理员认证。管理员确认需与飞书表 1 已放行回读、同版本路由和原片音轨同时满足，确认版本保存在原 `STATE_KV`，不触发生成。
- 证据由已有 Cloudflare 授权岗维护在 `STATE_KV` 的 `studio_v2_workflow_verified_v1`，以实际 Studio V2 项目 ID 为键。状态记录包含 `projectId`、`route`、与原片一致的 `audioProfile`、`routeRevision` 和可选 `whitebox`、`steps`。开拍证据的 `shootLock` 包含表 1 的 `tableId`、`recordId`、`readAt`、`status` 和 `routeRevision`。
- 终审证据的 `recut` 包含 `projectId`、真实表 2 的 `tableId` 和 `readAt`、大版本 `version`、逐镜 `shotRows` 与 `comparison`。每条差异需为同片号同版本，保存真实 `recordId`、`shotNo`、`dimension`、`difference`、`rewrite`。三维分别为 `visual`、`audioRhythm`、`socialHook`。成片对照须提供同时间码 `timecode`、不同媒体 `v1`/ `v2`、实际 `verifiedAt`。独立预览轨登记 `v2Preview`，合并片段按播放顺序登记 `v2Clips`。客户端提交的字段不能写入或替代这些回读记录。终审入口和写入均以当前已入库的实际媒体为准。
- 已有项目继续能访问历史成片与时间码返修。新建成片、替换媒体、全量同步和 4 星及以上终审经服务端校验。现场策略保持飞书三张表直达，没有后台读写、轮询或回写任务；飞书放行及修正记录由授权岗人工回读。
- #25 的 v2、v3 重剪工件和 v3 独立线上对照片确实存在。低于镜长下限、原片 BPM 缺证与待补的表 2 回读均在界面保留，v3 的独立片号不构成原片号放行。M-V4 的 `0/1` 采用 PRD 记录的首版实审打回口径，台账中的待复验状态仍照常显示。
