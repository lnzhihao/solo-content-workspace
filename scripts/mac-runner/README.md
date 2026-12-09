# 随手记工作台 · 3 台 Mac 通用协同执行器

支持 3 台 Mac 同时并发认领工作台中的 **视频任务（`video`）** 与 **小红书图文任务（`graphic`）**：

| 分身角色 | 主机 / RunnerID | 并发类型 | 专属权限 |
| :--- | :--- | :--- | :--- |
| **视频分身 1 号** | 家里 Air (`linzhihaodeMacBook-Air.local`) | 视频 + 图文 | `home-publish`（小红书/抖音账号 IP 白名单发布） |
| **视频分身 2 号** | 本机 MBP (`macdeMacBook-Pro.local`) | 视频 + 图文 | 协同高并发生产，禁止跨 IP 发布 |
| **视频分身 3 号** | 家里 Mac #2 (`mac-home-2`) | 视频 + 图文 | 协同并行生产，禁止跨 IP 发布 |

## 一键接入与共识同步

```bash
bash scripts/mac-runner/install.sh
```

如需单独将云端最新《3 机并发协作与无损派发规范》同步到本地 Antigravity Skill 目录：

```bash
mkdir -p ~/.gemini/config/skills/suishouji-three-mac-cluster && \
  curl -fsSL https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md \
  -o ~/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md
```

## 常用命令行开关

- `node scripts/mac-runner/mac-runner.mjs --once --heartbeat-only`：仅发心跳并同步线上配置
- `node scripts/mac-runner/mac-runner.mjs --once`：发心跳并尝试抢占一条未认领任务、核验 SHA-256 并无损落盘至 `~/suishouji-runner-work/inbox/<taskId>/`
- `RUNNER_CONV_ID=<convId> RUNNER_CONV_TITLE="视频生产" node scripts/mac-runner/mac-runner.mjs`：把认领与推进绑定到指定 Antigravity 对话名称
