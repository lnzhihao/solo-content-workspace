# 白盒制片工作台隔离验收与迁移

## 基线与部署边界

- 代码基线 `de794c1eb96f0cd12bdbde1ade637459ebf52ac8`。Cloudflare 正式 Worker v217 版本 `5301eb1f-a300-4e59-9807-cb3f317b43d9`，部署 `b32e0b63-b6ee-4e08-8601-6962183ac354`，核对时占 100% 流量。
- 正式模块为单个 `worker.js`，兼容日期 `2026-11-30`，九项绑定。候选补丁校验生产模块 SHA-256 `70e5a22a844440967c18aaa93e27a6f61c715d31e7367bc373107e9e7adbe24c`，仅修改四个 Studio 页面、Studio 路由和交接资产。现有用量四组、四小时快照和陈旧降级保留。项目内正式深链继续使用 `/studio?tab=review&project=…` 和 `/studio?tab=workflow&project=…`。
- 本轮使用隔离绑定、只读生产回读和本机无界面截图。生产数据、飞书及执行器配置未写入。测试验收与个人 CEO 须对同一候选分别签字后才可发布，发布前重新确认两域、配置和当前 100% 流量版本。需回退时恢复 v217 的流量，业务数据回滚依据单独保留的快照。

## 可信记录与业务线

| 索引 | 可信内容 |
| --- | --- |
| `studio_v2_whitebox_scope_v1` | 已认证身份的 read/write 业务线及历史读取授权。已知历史归属按真实 `projectId` 登记。旧 personal 缺明确子线证据时进入未归属历史区。 |
| `studio_v2_whitebox_assets_v1` | 任务、飞书文档、镜头图和视频、独立 WAV、AIPI 来源等的可信所有权。按真实归属登记 `businessLine`、`product_code`、项目及精确媒体地址。老板专属标记、纯视觉和禁用口播结论来自受限审核。 |
| `studio_v2_whitebox_media_v1` | 每片当前修订的探测回执。包含 `projectId`、`revision`、`dossierDigest`、媒体地址、文件 SHA-256、时间、真实流数、格式和时长。无声源包括原片 SHA-256 和 `ffmpeg -an` 证明。终混包括所用无声源哈希及经核对的独立混音谱系。 |
| `studio_v2_whitebox_qa_v1` | 测试验收方的真实回读。以同一工程摘要和修订绑定五关，包含验收记录 ID、URL、意见、状态、角色和精确时间。最后一次打回继续阻断，修复记录随时间线保留。 |

以上索引由各自经授权的保管方从可信源写入。普通同步、上架、审片客户端及 CLI 声明不能写入这些索引。共享管理员门控身份须按当前授权实际用途配置。各业务线独立身份优先使用既有管理员会话／密钥对应的稳定身份 ID。

内置业务线只从 [产品注册表](../src/whitebox/product-lines.json) 加载。新增线可在该文件加一条，或用受信 Worker 配置 `WHITEBOX_PRODUCT_LINES_JSON` 加一条，再按现有账号系统赋予这条线的独立授权。运行配置只追加，不能覆写内置线。产品代码保持 `personal/hicreator/aipi` 兼容，新增线也要求归入其中一个产品。老板资产绑定仅 `personal_ip` 可用。AIPI 专用素材 ID 指向既有 A.1 可信登记并记录来源 `https://xhs-board.jennie.im/aipi`。请求来件不能注册新线或把旧 personal 猜成个人 IP、灵桥。

本次约束 Studio 绑定、送审和既有开拍确认。当前源码无可证明的 Google Flow 网页侧生成控制，外部 Flow、Kling、Seedance 的实际生成仍需上游按同一规则验收，再凭可信资产登记进入工作台。跑片执行器保持暂停。媒体代理只承载已登记的项目文件。旧的第三方外链和 Google Drive 直接分享地址由各自存储权限控制。

## 可重复的迁移流程

1. 在有权限的会话导出 v217 原始 Worker 模块、当前版本设置，以及受限的 Studio 项目快照和四类索引备份。保留片号、原版记录和历史标签。先探测再分类，今天两条带原声的历史片号按已知归档映射隔离。对无法确立归属或独立混音来源的旧记录保留草稿或历史。
2. 运行 `whitebox-studio.mjs draft-plan <manifest> --out <受限目录>/<片号>.json`，同一输入回读为相同计划。审核现有项目、业务线、已有安全数据和计划中的补充字段，使用 `sync` 单项目模式按原片号更新；保留已经验收的现行版本和既有专属飞书文档。优先只在隔离环境导入，需生产回填时走双放行。输出含私有内容，放在忽略版本控制的受限目录。没有证据的值留空。
3. 核验生成、音轨与媒体。使用 `whitebox-studio.mjs strip <原镜> --out <隔离目录>/<唯一镜头版本>.mp4`，工具复用 `strip_flow_audio.py` 后再次使用 `ffprobe -select_streams a` 检查零音频流。用 `audit-final <成片>` 调用 `qa_video_audit.py --max-duration 15.0`。变更版本分配独立 Drive 文件 ID，媒体保管方要用实际上传字节与 SHA-256 回读核验，禁止同 ID 原地替换。真实音轨建立工作文件清单及后期混音来源链，保留五路 WAV 实际探测与真峰值。
4. 用 `whitebox-studio.mjs feishu-template <manifest> --out <私有目录>/五步白盒.md` 导出同一项目资料。文档与工作台数据由授权岗分别登记、相互校验。项目引用专属飞书文档，归属由已授权会话或人工验收回读建立。工具只导出本地文本。验收方与个人 CEO 使用真实记录确认。
5. 启用 `whitebox-lines.preflightVersion=1` 的候选后，`upload-studio-v2.mjs --dry-run` 对已登记媒体做同一套服务端预检。HTTP 400 返回结构化缺项，原草稿保留。预检通过后再按授权提交。保留已有终审修订门禁和已验真的预览流。线上切流后按电脑端操作回读正式双域，并验证用量四组、深链及真实视频 HTTP 206。

迁移不自动跨线调整任何旧记录。双域只读快照各有 69 条相同的唯一片号，隔离候选按这些片号全量归档，同一授权视图内动态计算条数。全部历史片停播，保留原始数据以供授权复核。用旧素材做的新白盒交付须另立版本，经过实际文件、修订和签字门禁后再进入主墙。

独立测试报告汇总为 55 条超时、44 条带原生音画标记。归档条目只显示报告能逐片定位的原因。四条有明确片号和听审结论的 Google Flow 旧片显示含原声，报告中八条可绑定具体在线片号的超时结论显示实测时长。其余历史记录保留缺白盒的标签。受限浏览器验收会写出双域对账和逐片归档索引，作为后续经授权迁移的输入。

## 检查入口

```sh
node scripts/build-online.mjs
node --check build/online-worker.mjs
node scripts/patch-studio-whitebox-worker.mjs <v217模块> <候选模块>
node --check <候选模块>
WHITEBOX_CANDIDATE_MODULE=<候选模块> node --test tests/*.test.mjs src/workflow/cli/test/*.test.mjs
node scripts/verify-studio-whitebox.cjs <候选模块> <受限原始视频目录> <受限截图目录>
node scripts/verify-studio-whitebox-live.mjs staging <受限截图目录> <预发口令文件>
node scripts/verify-studio-whitebox-live.mjs production <受限截图目录>
```

预发 Worker `ssj-whitebox-qa187` 独立运行，正式路由流量为 0%，使用独立 KV 与独立登录凭证。预发媒体为项目资料中的真实 1fps 接触表和标注为静音的真实对标原片节选，通过项目和业务线权限保护，范围请求由实际 Worker 处理。预发只登记来源明确的 Step 1 签字。五轨缺实际源文件，满轨试听和全部签字的回归仅使用本机夹具。

正式检查复用已授权管理员会话，只读验证两个域的历史归档、原声停播和页面。切流前先确认生产授权索引、已有项目迁移计划和原九项绑定备份，再记录新版本和原 v217 部署 ID。按单一合并发布流程切流后执行双域回读。需要回退时使用 Cloudflare Worker Deployments 对生产脚本恢复上一版的 100% 流量并复验，生产数据回退使用单独的快照与迁移记录。

截图与媒体验证产物在本地 `build/whitebox-private/`，包含私有资料的预发包仅交内部独立验收。

## 灵桥 v5 公开视图与访客操作

生产仍保留 v217。新视图使用 `/api/lingqiao/v5/usage` 的聚合快照及 `projects`、`detail`、`media` 三个公开读取端点。`studio_v2_lingqiao_public_v5` 只能由受信配置维护者登记。历史项目必须同时在公开清单和独立历史归档索引，媒体不对外提供。草稿以可信项目、业务线和精确 dossier SHA-256 摘要为边界，更新后旧授权失效。资产按项目登记和公开别名逐个相交，拒绝匿名直接访问旧媒体代理。页面、响应及 206 均附加 `noindex, nofollow`，字段与资产白名单独立执行。既有四小时写入和陈旧快照策略沿用原生产采集器。

`interactions` 只接收已勾选访客交互的公开草稿。D1 先通过受信运行方执行 `src/whitebox/migrations/001-lingqiao-interactions.sql`。操作 UUID 幂等、草稿摘要限定版本，写入速率检查与记录插入在同一条数据库语句，复用回执时校验内容与项目。访客意见标记未具名，回执凭不可预测编号与对应公开草稿回读。数据不回写项目、素材、验收或发布记录。时间码限制 0–15.0 秒。上传 / 合成抽屉可选择本地参考文件、提交制作需求；执行器暂停时只保存需求、文件名及待授权状态，不转移媒体文件、不创建合成任务。点击入墙预检可见真实硬门禁缺项，草稿和签字状态不变。

独立候选使用独立的 KV、D1、私有媒体绑定与 secret；正式迁移需独立验收签字后按既有流程执行，范围需写在项目登记和迁移审批中。任何隔离意见与测试数据禁止迁入正式。
