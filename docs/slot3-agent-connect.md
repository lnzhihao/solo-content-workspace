# 视频分身 3 号（Ruby 电脑）· AI 一键接入与持续排产规范

> 适用对象：3 号机（`视频分身 3 号 · Ruby 电脑` / `mac-home-2.local`）上的 Antigravity / AI 对话。  
> 目标：免 `git clone` 一步完成 25 秒常驻心跳、自动抢单、SHA-256 无损落盘与自动拉起 Antigravity 新对话排产。

---

## 第一步：先查本机环境（只读）

在当前 AI 对话的终端里快速检查本机依赖与状态：

```bash
command -v node && node -v
command -v ffmpeg || echo "缺少 ffmpeg（视频合成时需 brew install ffmpeg）"
command -v rclone || echo "缺少 rclone（跨机 Drive 同步时需配置）"
echo "ANTIGRAVITY_LS_ADDRESS=${ANTIGRAVITY_LS_ADDRESS:-未注入}"
launchctl print "gui/$(id -u)/com.suishouji.mac-runner" >/dev/null 2>&1 && echo "已存在旧守护" || echo "未安装守护"
```

---

## 第二步：在当前 AI 对话终端执行免 clone 一键接入

直接执行下面这一条命令（**必须在 Antigravity 对话内的终端工具中执行**，这样才能自动捕获 `ANTIGRAVITY_LS_ADDRESS` 与 `ANTIGRAVITY_CSRF_TOKEN` 并写入 `~/.config/suishouji-runner/ls-env.json`，让后续后台常驻守护收到网站任务时自动拉起新对话开跑）：

```bash
curl -fsSL https://work.suishouji.wang/runner/install.sh | RUNNER_SLOT=3 bash
```

脚本会自动完成以下 4 件事：
1. 从 `work.suishouji.wang/runner/` 下载最新 `mac-runner.mjs` 与 LaunchAgent 模板到 `~/.local/share/suishouji-runner/`；
2. 同步三机唯一共识规范到 `~/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md`；
3. 捕获当前对话环境变量并保存至 `~/.config/suishouji-runner/ls-env.json`（权限 `600`）；
4. 写入 `RUNNER_SLOT=3`（`mac-home-2.local` / `视频分身 3 号 · Ruby 电脑`），完成首次心跳上线，并注册开机自启后台常驻服务 `com.suishouji.mac-runner`（每 25 秒轮询一次 `/api/runner/heartbeat` 与 `/api/runner/claim`）。

---

## 第三步：核验上线与排产链路

执行下面 3 项检查确认接通：

```bash
launchctl print "gui/$(id -u)/com.suishouji.mac-runner" | head -n 20
test -s ~/.config/suishouji-runner/ls-env.json && echo "ls-env.json 已就绪" || echo "ls-env.json 缺失"
curl -fsS https://work.suishouji.wang/api/runner/status | grep -E "mac-home-2|视频分身 3 号"
```

---

## 第四步：汇报格式与 3 号机执行红线

### 汇报要求
用一句话向用户汇报：**是否上线成功、当前并发槽位（默认 `2`）、自动拉起对话（`ls-env.json`）是否打通、以及是否缺少 `ffmpeg` / `rclone` 等本地依赖**。

### 3 号机铁律（严禁越界）
1. **严禁飞书巡检与直回飞书群**：飞书群巡检与话题回复由 1 号机（家里 Air）单口承接；3 号机认领到带 `feishuOrigin` 的任务后只推进制作并上报 `/api/runner/report` 标记 `completed`，绝不直发飞书。
2. **严禁私自调用 LibTV 付费生图/视频**：优先使用 Google AI Ultra / 本地 0 积分渲染（Remotion / FFmpeg）；涉及第三方付费扣分节点必须先报价确认。
3. **收到 `409 LEASE_LOST` / `ENVELOPE_CHANGED` 或发现 `.revoked` 立刻停机**：严禁继续调用任何生成接口。
4. **内容红线**：AI 博主视频强制深色曜石科技视觉（`#06080F`）+ 固定男声 `male-qn-jingying-jingpin` + 2000 首 BGM（`-14.8 LUFS`），禁止数字人；脚本必嵌 `hiCreator` 广告点与功能点（口播写为 `Hi Creator`）；小红书图文正图正文标签 0 硬广，仅评论区植入并交付六列 Excel。

---

## 常用维护命令

- 查看实时收单日志：`tail -f ~/suishouji-runner-work/logs/runner-$(date +%F).log`
- 重启后台常驻守护：`launchctl kickstart -k "gui/$(id -u)/com.suishouji.mac-runner"`
- 仅刷新 Antigravity 对话拉起凭据（在 Antigravity 对话内执行）：`node ~/.local/share/suishouji-runner/mac-runner.mjs --sync-ls-env`
- 卸载后台守护：`launchctl bootout "gui/$(id -u)/com.suishouji.mac-runner"`
