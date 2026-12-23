# 随手记白盒入墙接口契约

本契约适用于事项 187 的 v217 隔离候选。正式双域当前仍为 v217，线上尚无下述白盒接口与返回字段。发布基线为 `de794c1eb96f0cd12bdbde1ade637459ebf52ac8`，生产 Worker 版本 `5301eb1f-a300-4e59-9807-cb3f317b43d9`。正式入墙接口随测试验收与个人 CEO 双放行切换。

## 请求

| 方法与路径 | 输入 |
| --- | --- |
| `POST /api/studio-v2/sync` | `{ mode: "upsert_project", project: { id, title, businessLine, product_code, status, draftOnly?, whitebox, finalVideoUrl?, previewStreamUrl?, mergedClips?, qa? } }`。初建草稿用 `status:"draft_incomplete", draftOnly:true`。送审用 `status:"completed", submitForReview:true`，发送同一项目编号。 |
| `POST /api/studio-v2/upload-merge` | 沿用 `projectId`、`title`、`videoDriveId` 或 `clips`、`coverDriveId`、`durationSec`、`aspectRatio` 等现有参数，并带 `businessLine`、`product_code`、`whitebox`。路由先解出实际绑定媒体再走同一门禁。 |
| `GET /api/studio-v2/whitebox?project=<id>` | 私有白盒详情。鉴权后返回字段 `projectId`、`title`、`businessLine`、`product_code`、`status`、`archived`、`missing`、`signatures`、`durationSec`、`maxDurationSec`、`googleAudioStripped`、`veoChineseLipSyncBlocked`、`lufsTarget`、`measuredLufs`、`qaGateStatus`、`dossier`。 |
| `GET /api/studio-v2/whitebox-media?project=<id>&asset=<path>` | 私有项目媒体。支持 GET/HEAD 与 Range，复用 Drive 边缘流并校验同业务线访问权限。 |
| `GET /api/studio-v2/whitebox-lines` | 当前身份获准的 `[{ businessLine, product_code, label }]`。适用于动态筛选项。返回 `preflightVersion:1` 时才可给该 Worker 发送 `preflightOnly:true` 的只读预检请求。 |
| `GET /api/studio-v2/state?lite=1`、`GET /api/studio-v2/project/<id>`、`GET /api/studio-v2/workflow-summary?projectId=<id>` | 保留查询入口。支持独立或联合 `product_code` 与 `businessLine` 过滤。越权按 404 处理。 |

[项目 JSON Schema](../src/whitebox/project.schema.json)列出规范完整字段。 [最小草稿请求](../test-fixtures/whitebox/draft-contract.json)可用于隔离测试。已验收送审还需服务端登记的项目资源、可信探测、同版本签字及既有工作流终审依据。

## 关键字段

- `businessLine` 区分 `personal_ip`、`lingqiao`、`hicreator`、`aipi`。前两条都映射到 `product_code=personal`。历史仅有 personal 的项目保留未确认业务线。服务端注册表及身份授权决定归属，请求不能注册业务线。
- `durationSec` 返回实际媒体探测值。阈值为 `15.0` 秒，恰好等于阈值通过，超过即拒绝。声明和探测相差超过 0.02 秒时另报 `DURATION_MISMATCH`。20 秒配置当前拒绝。
- 逐镜的 `rawSilentVideoUrl` 作为旧字段映射到对应版本的 `url`。客户端提交的 `rawAudioStreamsAfterStrip:0`、`googleNativeAudioStripped:true`、`googleAudioStripped:true` 和 `qaGate` 是申报信息。实际放行依据同一片号、修订及文档摘要下的文件哈希、`ffmpeg -an` 原片及输出关联、`ffprobe` 的零音频流和独立签字。未获证据的选用片与候选片均不返回可播地址。
- `dossier.audio.stems` 的五路 WAV 为 `voStemUrl`、`roomToneStemUrl`、`mmaudioBaseStemUrl`、`heroFoleyStemUrl`、`bgmStemUrl`，另列 `finalMixUrl`。字段为经授权的媒体 URL 字符串。无口播时 `voStemUrl:null`，界面显示「纯动作大片 · 0 口播设计」。缺文件或验证时返回空地址。试听互斥。露出的母带响度从探测证据读取，范围为 `−14.8 至 −14.5 LUFS`。
- 允许第四章嵌套 JSON。用 `businessLine=personal_ip`、`durationHardGate`、`step1_benchmarkAndScript` 至 `step5_finalDeliveryAndFeishu` 归一进入规范模型。旧 `pass` 映射到 `passed` 作兼容比较。相互矛盾的字段返回结构化 `CONFLICTING_CONTRACT`。

## 响应

- 送审硬门禁失败返回 HTTP 400，`{ "ok": false, "error": "WHITEBOX_INCOMPLETE", "status": "draft_incomplete", "missing": [{ "path": "...", "code": "...", "label": "..." }] }`。已存草稿保留，拒绝请求不能推进状态。草稿写入成功时返回 HTTP 200，`drafts` 带相同的结构化缺项。
- 未登录读取私有详情返回 401，项目跨线或不存在返回 404，矛盾字段返回 400。白盒过关后仍须满足既有工作流的真实修订门禁。既有工作流的返回码继续沿用。
- 本地只读检查入口为 `node scripts/whitebox-studio.mjs validate <manifest>`。可信媒体验证和签字仅可从受限证据索引装载，入墙以服务端回读为准。
