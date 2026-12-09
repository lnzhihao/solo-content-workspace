# 随手记工作台 · 3 台 Mac 通用协同执行器

支持 3 台 Mac 同时并发认领工作台中的 **视频任务（`video`）** 与 **小红书图文任务（`graphic`）**：

| 分身角色 | 主机 / RunnerID | 并发类型 | 专属权限 |
| :--- | :--- | :--- | :--- |
| **视频分身 1 号** | 家里 Air (`linzhihaodeMacBook-Air.local`) | 视频 + 图文 | `home-publish` + **唯一飞书单口收发**（巡检拆解 & 完工统一回帖） |
| **视频分身 2 号** | 公司 MBP (`macdeMacBook-Pro.local`) | 视频 + 图文 | 线上统一抢单 + `agentapi` 自动执行，禁止开启飞书巡检/直回飞书群 |
| **视频分身 3 号** | Ruby 电脑 (`mac-home-2.local`) | 视频 + 图文 | `RUNNER_SLOT=3` 接入，线上统一抢单 + `agentapi` 自动执行，禁止开启飞书巡检 |

## 一键接入与共识同步

### 家里 1 号 / 公司 2 号（更新并重启守护）
```bash
git -C ~/solo-content-workspace pull --ff-only origin codex/ip-workbench-prototype
bash ~/solo-content-workspace/scripts/mac-runner/install.sh
```

### 3 号机 · Ruby 电脑（指定 `RUNNER_SLOT=3` 一键接入）
```bash
git clone -b codex/ip-workbench-prototype https://github.com/lnzhihao/solo-content-workspace.git ~/solo-content-workspace
RUNNER_SLOT=3 bash ~/solo-content-workspace/scripts/mac-runner/install.sh
```

如需单独将云端最新《3 机并发协作与无损派发规范》同步到本地 Antigravity Skill 目录：

```bash
mkdir -p ~/.gemini/config/skills/suishouji-three-mac-cluster && \
  curl -fsSL https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md \
  -o ~/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md
```

## 常用命令行开关

- `node scripts/mac-runner/mac-runner.mjs --once --heartbeat-only`：仅发心跳并同步线上配置
- `node scripts/mac-runner/mac-runner.mjs --once`：发心跳并尝试抢占一条未认领任务、核验 SHA-256、无损落盘至 `~/suishouji-runner-work/inbox/<taskId>/` 并通过本机 `agentapi` 自动拉起轻对话开跑（加 `--no-auto-exec` 或 `RUNNER_AUTO_EXEC=0` 可关闭自动拉起）
- `RUNNER_CONV_ID=<convId> RUNNER_CONV_TITLE="视频生产" node scripts/mac-runner/mac-runner.mjs`：把认领与推进绑定到指定 Antigravity 对话名称
