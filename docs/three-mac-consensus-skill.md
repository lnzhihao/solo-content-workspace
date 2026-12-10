---
name: suishouji-three-mac-cluster
description: 个人助理看板（suishouji.wang）三台 Mac（视频分身 1/2/3 号）并行协作、视频与图文双产线接单、全站现行规章制度、多开对话岗前培训 SOP 及全链路无损派发唯一共识规范。
version: 2026.12.10.10
---

# 三台 Mac 并行协同 · 现行规章制度 · 多开对话岗前培训共识（唯一真相源）

> **在线 Skill 直链**：`https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md`  
> **在线文档镜像**：`https://work.suishouji.wang/docs/three-mac-consensus.md`  
> **电脑交接 MCP**：`https://work.suishouji.wang/mcp/handoff`（指南 `/docs/computer-handoff-mcp.md`｜单文件 `/computer-handoff-mcp.mjs`）  
> **公司飞书交接文档**：`https://superlinear.feishu.cn/docx/OnMTdg7mRoH863xTUWLcix3YnFh`  
> **源码仓库**：`https://github.com/lnzhihao/solo-content-workspace`（唯一主干分支：`main`；`codex/ip-workbench-prototype` 保持镜像兼容）

本文件为 **3 台 Mac 与所有多开 Antigravity / Codex 对话** 共同遵守的唯一共识规范。**任何新开对话在领取或推进看板任务前，必须先完成本文件第六章的「多开对话岗前培训 5 步自检」。**

---

## 一、三台 Mac 官方分身身份与分工

> **当前运行模式（2026-12-10 18:16 升级）**：**巡检与执行同时并发上限严格为 `3` 个视频，超过 `3` 个的新视频需求自动进入「排队中」（回执原话题排队位次，完 1 补 1）**；因 1 号机（家里 Air）晚上需要关机，夜间由 **公司电脑（2 号机及公司侧 AI）** 接入 **「电脑交接 MCP（`computer-handoff`）」** 与公司飞书交接文档（`OnMTdg7mRoH863xTUWLcix3YnFh`）直接无缝接手全部视频制作规范与在途任务。

三台电脑运行同一套通用执行器（`scripts/mac-runner/mac-runner.mjs`），通过 `~/.config/suishouji-runner/config.json` 区分身份，**严禁在源码中硬编码任何 `/Users/xxx/...` 绝对路径**。

| 分身编号 | 节点 ID / 主机名 | 看板显示别名 | 建议并发 | 允许任务 | 专属职责 / 风控红线 |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **视频分身 1 号** | `linzhihaodeMacBook-Air.local` | `视频分身 1 号 · 家里 Air` | `3`（白天主力，夜间关机） | `video`, `graphic` | **白天主力生产机 + 飞书单口收发 + `home-publish`**：同时并发上限 `3` 个视频，超 3 回复「排队中」完 1 补 1；晚上关机前保持线上状态与交接文档同步 |
| **视频分身 2 号** | `macdeMacBook-Pro.local` | `视频分身 2 号 · 公司 MBP` | `3`（夜间/公司侧接手） | `video`, `graphic` | **夜间 1 号机关机后的公司主力接手机**：通过「电脑交接 MCP（`computer-handoff`）」与公司飞书交接文档加载全部 Harness 接手在途任务，同样守 `3` 并发上限与余单排队中；协同回群守 `视频制作分身` 前缀与回读规范 |
| **视频分身 3 号** | `mac-home-2`（默认主机名兼容 `mac-home-2.local`） | `视频分身 3 号 · Ruby 电脑` | `0（暂挂 paused: true）` | `video`, `graphic` | **当前阶段暂挂待命**；后续纯线上抢单 + `agentapi` 自动执行（`RUNNER_SLOT=3` 一键接入、FFmpeg 终混与批量 3:4 图文），**严禁开启飞书巡检或直回飞书群** |

- **看板热控制**：在 `1.2 剧本加工厂` 与 `1.3 视频加工厂` 顶部集群条上随时可切换任意分身的 `[🎬 视频]`、`[🖼️ 图文]`、`[⏸ 暂停接单 / ▶ 恢复接单]`、`[⏸ 全部暂停]` 和 `[并发 -/+]`；Runner 每 25s 心跳自动同步并服从云端热配置，认领后自动通过本机 `agentapi` 拉起轻对话开跑。
- **3 号机（Ruby 电脑）一键接入（终端执行）**：
  ```bash
  git clone -b codex/ip-workbench-prototype https://github.com/lnzhihao/solo-content-workspace.git ~/solo-content-workspace 2>/dev/null || git -C ~/solo-content-workspace pull --ff-only origin codex/ip-workbench-prototype
  RUNNER_SLOT=3 bash ~/solo-content-workspace/scripts/mac-runner/install.sh
  ```
- **一键同步本共识 Skill 到本机**：
  ```bash
  mkdir -p ~/.gemini/config/skills/suishouji-three-mac-cluster && \
  curl -fsSL https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md -o ~/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md
  ```

---

## 二、全站现行规章制度（从线上 `/api/profile` 与 `herness` 实录核定，必须严格遵守）

1. **界面与 AI 博主视觉红线**：
   - 工作台 UI 保持清爽**白绿浅色**，禁止黑灰后台感；
   - **AI 博主视频**强制：**深色曜石科技视觉（`#06080F` + 拉丝香槟金）+ 100% 纯高密动态视觉**，**严禁浅色底板、严禁出现数字人 / 虚拟人像**（含右下角 PiP 数字人贴图）。
2. **固定音色、发音与 BGM 混音铁律**：
   - 主力固定男声：`male-qn-jingying-jingpin`（精英青年音色-beta，`speed = 1.14x`），配合沉稳高管/播报男声；**严禁使用女声与已停用音色 `xisha_ip_20261208`**；无本地 `MINIMAX_API_KEY` 的 2/3 号机统一使用新版 `minimax_tts_cli.py`（自动读取 `~/.config/suishouji-runner/tts-proxy.json` 回落云端 `/api/runner/tts` 代理，支持 `--subtitle-enable` 单条直出句级精确时间轴，彻底消除 `waiting_credentials`）；
   - **脚本规则 · 必嵌 `hiCreator` 广告点与功能点（2026-12-09 固化）**：所有产出的视频与内容脚本必须在「核心解法」或「结尾转折/收口」自然嵌入 `hiCreator` 的**广告转化点**与**具体功能点**（如：海外达人池精准筛选、多邮箱自动化批量建联、回复率/寄样与 ROI 追踪；D 类剧情片尾极简品牌落版/彩蛋带出），并在 6 板块剧本第 3/4/6 栏同步落地；口播稿中的英文品牌（如 `Hi Creator`、`ROI`、`BD`）前后必须独立空格隔离，禁止紧接中文冒号防吞音，比例读全称（如「百分之八十」）；
   - 加工中心入队/开跑必须匹配 **2,000 首免费轻音乐库 BGM**（首选 `bright_piano_light_bgm.mp3` 或 `bgm_catalog_2000.json`），使用人声侧链闪避（`-28 LUFS` 压低，全片终混锁死 **`-14.8 LUFS`**）；**永久停用 `tech_clean_bgm.mp3` 与 `bgm_bencky1.wav`**。
3. **极简 9:16 封面规范（`guizang-social-card` × `xhs-viral-cover-lab`）**：
   - 深色曜石微网格 + 瓷白/香槟金标题，**全图文字块严格 ≤ 2 处**（1 主标题 + 1 带左金竖线副标题），下方放 1 张核心高密看板/3D 资产（或「从夯到拉」评级/双栏对比证据卡）；严禁多胶囊堆砌、粗黑描边与数字人贴图；
   - 主标题与核心卡片必须落入 `9:16` 中央 `3:4` 安全区（`y: 240..1680px`），同时适配小红书信息流与抖音播放；完整 85 张爆款样式与钩子库见 `https://work.suishouji.wang/skills/xhs-viral-cover-lab/SKILL.md`。
4. **选品范围与算力扣费优先级**：
   - AI 短剧 / 漫剧 / 多角色剧情短片暂不承接（爆款榜默认隐藏）；
   - 算力优先级：**`Google AI Ultra（Gemini 生图 + Google Flow Veo 3.1 + Drive 20TB，0 额外积分）` > `本地 0 积分渲染（Remotion / FFmpeg）` > `MiniMax TTS` > `第三方付费（LibTV 480p 必须先向用户报价确认，严禁私自扣分）`**。
5. **两段式交接、一键成片引擎与「样片审核 → 排期发布」人工终审流（2026-12-10 升级）**：
   - **优先复用一键端到端成片工具**：日常批量/对标爆款优先运行 `node scripts/one-click-video-factory/make_video.mjs --id <taskId>`（支持 `--url`、`--plan` 与断点续跑），内置 EveryInfra 低耗拉片、60FPS 暗黑曜石无数字人渲染、Guizang 9:16 极简封面、`-14.8 LUFS` 单条直出男声混音、技术硬质检 CLI 与 5 维参考自评（`自评 XX/100`）；
   - **对话 1（编导定稿）**：`01 入队` → `02 0积分 ffprobe 拉片` → `03 1:1 逐镜脚本`（落盘 `director_brief.md` 与 `handoff.json`，**必须已嵌入 `hiCreator` 广告点与功能点**，**严禁调付费生图/视频**）→ 过闸门 `scriptApproved`；
   - **对话 2（生成出片 → 人工终审 → 排期）**：按交接包或 `make_video.mjs` 执行渲染、混音与 `qa_video_audit.py` 技术硬质检（60FPS / `-14.8 LUFS` / 零黑屏 / 零中心黑洞 / 9:16 封面 / `hiCreator` 植入 PASS）；**取消机器盲审打回拦截**，改为连同 5 维参考自评分数（`自评 XX/100`）以 `status="待审片"` 上传至 Google Drive（`scripts/upload-preview-gdrive.mjs`，代理未配时自动回落本地 `gdrive` CLI）送入工作台 **「样片审核」**；**仅老板在「样片审核」人工点击「审核通过」后，才进入「排期发布」板块分发**。
6. **飞书单口收发与交付顺序红线**：
   - **飞书单口收发铁律**：飞书群巡检与话题回复仅由 **1 号机（家里 Air）** 统一承接；2/3 号机抢到带 `feishuOrigin` 的线上任务后严禁直回飞书群，完成后传 Drive 并上报 `/api/runner/report` 标记 `completed`，由 1 号机统一在原话题回 1 条最终交付。
   - 必须先上 `suishouji.wang`「1.4 内容预览」审片定版，**定版后再写入飞书留存表**；
   - 凡通过飞书对外发送消息、汇报、代发或交接（必须用 `lark-cli --as user`，禁开浏览器巡检），**消息正文开头必须统一加上 `xisha ai分身` 前缀**（`oc_1b6969995615888e1d5d965c45af4774` 内用 `视频制作分身`），发出后必须回读确认。
7. **小红书图文 6 步规范（`$skill-1`）**：
   - 按笔记 ID 去重，按上传顺序锁定原图；默认裂变 **3 版实质不同内容**，博主第一人称自然分享口吻；
   - **图片、标题、正文与标签严禁穿插 hiCreator 广告（防平台违规）**，`hiCreator` 的广告点与具体功能点（海外达人精准筛选 / 自动建联 / ROI 追踪）统一在**评论区自然穿插承接**；
   - 成品图强制核验**精确 3:4 像素比例**；
   - 交付精确六列 Excel：**`标题｜正文｜标签｜评论任务兼职｜兼职大号评论1｜兼职小号评论2`**（标签去品牌）。

---

## 三、代码同步与部署红线

1. **Git 唯一主干与多机多开发并行协作**：
   - 唯一主干为 `https://github.com/lnzhihao/solo-content-workspace` 的 **`main` 分支**（`codex/ip-workbench-prototype` 同步保持镜像兼容）；**严禁拿旧副本或旧 zip 覆盖线上**。
   - **多台电脑 / 多名开发者并行规范**：各自从 `origin/main` 切出独立分支（`feat/...` 或 `conv/...`）开发，完成 `node scripts/build-online.mjs && node --test tests/*.test.mjs` 全量通过后提交 PR 或 `git pull --rebase origin main` 合入 `main`；`scripts/deploy-online.mjs` 部署前强制执行 `git fetch` 落后校验与线上版本防降级门禁。
   - **2 号机直接拉 `main` 合并条件与单入口发布**：2 号机更换为带 Write 权限的 Deploy Key / PAT 后即可直接拉取 `origin/main` 合并代码；线上发布由 GitHub Actions（`.github/workflows/deploy-worker.yml`，带 `concurrency` 互斥锁，配置 `CLOUDFLARE_API_TOKEN` Secret 后生效）或 1 号机单入口执行 `node scripts/deploy-online.mjs`，彻底避免多机抢发相互覆盖。
   - 本地工具脚本禁止硬编码 `/Users/xxx/...` 绝对路径，统一通过 `os.homedir()` 或环境变量（如 `VIDEO_DATA_DIR`）读取。
2. **Cloudflare 绑定与请求头保护**：发布 `solo-content-workspace` Worker 前必须读取 `/settings` 并继承**全部**现有 Bindings（含 `DB` D1 `43821822-69ad-4ca2-819d-60b481ef9f11` 与 `STATE_KV`）；所有 Python/Node 脚本调用 `/api/runner/*`（如 `/api/runner/tts`、`/api/runner/drive/*`）**必须显式携带 `User-Agent: suishouji-runner/1.0` 或走 `curl`**，严禁裸用 `Python-urllib/3.x` 默认 UA 触发 Cloudflare `1010`（403）拦截。

---

## 四、防双跑扣积分、D1 CAS 自愈与分身对话归属协议

1. **原子认领与 `leaseEpoch`**：每次 `POST /api/runner/claim` 递增 `leaseEpoch (+1)` 并锁定 `claimedBy = runnerId`（租约 300s），同时写入 **`claimedConvId`** 与 **`claimedConvTitle`**，让看板直显「**`视频分身 X 号 · 对话「标题」`**」。服务端 `canvas_overlay` 禁止跨请求长缓存、采用 **D1 `updated_at` 乐观锁 CAS 重试 + 零陈旧解析缓存 + 合并引用缓存**，彻底消除 Error `1102` CPU 超限与旧 KV 快照回滚导致的 `409 LEASE_LOST`。
2. **精准防误杀与连续失败退出**：`/heartbeat` 返回 `revokedDetails`，`mac-runner` 对 `already_completed` / `handoff_completed` 仅写 `.done` 释放本地槽位，严禁误写 `.revoked` 停机锁；`waiting_credentials` 与 `stalled` 任务在 `/claim` 自动跳过防死循环；`mac-runner` 对话空闲超时放宽至 15 分钟且连续失败 3 次自动退出同机循环。
3. **付费步超时保护**：处于 `image` / `video` 付费生成步且租约过期时，云端标记为 `lease_expired_paid`，**禁止其他机器静默重跑**，必须人工确认后点「转交接管」。
4. **收到 `409` 立即止损**：上报或心跳遇到 `409 LEASE_LOST`、`409 ENVELOPE_CHANGED` 或真实 `revokedIds` 抢占时，本地必须立刻停手，严禁继续调用任何扣费接口。

---

## 五、全链路无损派发铁律

1. **SHA-256 指纹核验（`envelopeSha256`）**：派单与修改时计算规范化载荷指纹；Runner 接单后本地重算比对，不一致拒跑并上报。
2. **完整保留源数据**：严禁截断或改写 `sourceUrl`、`sourceCoverUrl`、`scriptTable`、`nodes`、`voiceTrack`、`bgmTrack`、`graphicMeta.sourceImages` 与 `gates`。
3. **跨机断点续跑与受鉴权直传（`artifactManifest` + Google Drive 20TB）**：阶段产物通过 `scripts/upload-drive.mjs`（`/api/runner/drive/init-upload` → 客户端 Resumable `PUT` → `/api/runner/drive/finalize`）或 `rclone` 同步至 `hiCreator-Video-Studio/runtime-tasks/<taskId>/` 并记入 `artifactManifest.steps[stepKey]`（含 `sha256`、`bytes`、`cloudUrl`）；跨机接手时只拉取上一步已校验产物、从下一未完成步继续，严禁重跑已验收步骤。
4. **只追加审计链（`dispatch_events`）**：所有 `ENQUEUED / CLAIMED / STEP_COMPLETED / ARTIFACT_RECORDED / TAKEN_OVER / RELEASED / COMPLETED` 事件均可追溯。

---

## 六、多开对话岗前培训 SOP（新开任意视频/图文对话接单前必做 5 步）

当你在一个新开的 Antigravity / Codex 对话中接到视频或图文任务时，**动手前按顺序完成以下 5 步培训自检**：

1. **Step 1 · 同步加载共识**：读取本机 `~/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md`（若缺失或过期，执行 `curl -fsSL https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md` 拉取最新版）。
2. **Step 2 · 亮明分身与绑定对话**：确认当前所在电脑是 **`视频分身 1 号`** / **`视频分身 2 号`** / **`视频分身 3 号`**，并把当前对话 ID（`claimedConvId`）与标题（`claimedConvTitle`）随 `POST /api/runner/report` 或 `/api/canvas/projects` 写回看板，确保老板在看板上一眼看到是谁接了单。
3. **Step 3 · 校验无损派单包与断点**：读取任务完整派单包（`GET /api/canvas/projects/<id>/dispatch` 或本地 `<taskId>.dispatch.json`），核验 `envelopeSha256`、`leaseEpoch` 与 `artifactManifest` 已完成步骤，**严禁重跑已完成步骤或跳过前置门禁**。
4. **Step 4 · 过一遍红线清单**：
   - 视频：深色曜石无数字人？固定男声 `male-qn-jingying-jingpin`（1.14x）+ 2000 首 BGM `-14.8 LUFS`（禁 `tech_clean_bgm.mp3`/`bgm_bencky1.wav`）？**脚本必嵌 `hiCreator` 广告点与功能点（读 `Hi Creator`）**？Google Ultra 优先（LibTV 绝不私自扣分）？优先 `make_video.mjs`，过硬质检并附 5 维参考自评（`自评 XX/100`）以 `待审片` 上传「样片审核」等待老板通过？
   - 图文：原图顺序完整？3 版实质不同？图片/标题/正文/标签 0 硬广？精确 3:4？评论区自然植入 `hiCreator` 广告点与功能点 + 六列 Excel？
5. **Step 5 · 冲突与交付收尾**：若收到 `409 LEASE_LOST` / `ENVELOPE_CHANGED` 立刻停手；完成后把产物传 Drive + 登记 `artifactManifest` / 内容预览，审片定版后再同步飞书（消息开头带 `xisha ai分身`）。
