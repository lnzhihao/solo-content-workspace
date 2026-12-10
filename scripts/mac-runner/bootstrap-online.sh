#!/usr/bin/env bash
set -euo pipefail

API_BASE="${RUNNER_API_BASE:-https://work.suishouji.wang}"
INSTALL_DIR="${HOME}/.local/share/suishouji-runner"
CONFIG_DIR="${HOME}/.config/suishouji-runner"
WORKDIR="${HOME}/suishouji-runner-work"
PLIST_DEST="${HOME}/Library/LaunchAgents/com.suishouji.mac-runner.plist"
SKILL_DIR="${HOME}/.gemini/config/skills/suishouji-three-mac-cluster"

NODE_BIN="$(command -v node || true)"
if [ -z "${NODE_BIN}" ]; then
  for cand in /opt/homebrew/bin/node /usr/local/bin/node; do
    if [ -x "${cand}" ]; then NODE_BIN="${cand}"; break; fi
  done
fi
if [ -z "${NODE_BIN}" ]; then
  echo "❌ 未检测到 Node.js，请先安装 Node 20+（brew install node）" >&2
  exit 1
fi

mkdir -p "${INSTALL_DIR}" "${CONFIG_DIR}" "${WORKDIR}/inbox" "${WORKDIR}/videos" "${WORKDIR}/graphics" "${WORKDIR}/logs" "${HOME}/Library/LaunchAgents" "${SKILL_DIR}"

echo "▶ 1/4 从 ${API_BASE} 下载最新通用执行器..."
RUNNER_TMP="${INSTALL_DIR}/mac-runner.mjs.tmp.$$"
PLIST_TMP="${INSTALL_DIR}/com.suishouji.mac-runner.plist.template.tmp.$$"
curl -fsSL "${API_BASE}/runner/mac-runner.mjs" -o "${RUNNER_TMP}"
curl -fsSL "${API_BASE}/runner/com.suishouji.mac-runner.plist.template" -o "${PLIST_TMP}"
mv -f "${RUNNER_TMP}" "${INSTALL_DIR}/mac-runner.mjs"
mv -f "${PLIST_TMP}" "${INSTALL_DIR}/com.suishouji.mac-runner.plist.template"
chmod +x "${INSTALL_DIR}/mac-runner.mjs"

echo "▶ 2/4 同步三机共识 Skill 并检测对话排产凭据..."
"${NODE_BIN}" "${INSTALL_DIR}/mac-runner.mjs" --sync-skill >/dev/null
LS_ENV_SYNCED=0
if [ -n "${ANTIGRAVITY_LS_ADDRESS:-}" ] && [ -n "${ANTIGRAVITY_CSRF_TOKEN:-}" ]; then
  if "${NODE_BIN}" "${INSTALL_DIR}/mac-runner.mjs" --sync-ls-env >/dev/null 2>&1; then
    LS_ENV_SYNCED=1
  fi
fi

echo "▶ 3/4 生成开机自启 LaunchAgent (${PLIST_DEST}) ..."
sed \
  -e "s|__NODE_BIN__|${NODE_BIN}|g" \
  -e "s|__RUNNER_SCRIPT__|${INSTALL_DIR}/mac-runner.mjs|g" \
  -e "s|__HOME_DIR__|${HOME}|g" \
  "${INSTALL_DIR}/com.suishouji.mac-runner.plist.template" > "${PLIST_DEST}"

echo "▶ 4/4 写入节点身份、上报首次心跳并启动 25s 常驻守护..."
RUNNER_API_BASE="${API_BASE}" \
RUNNER_SLOT="${RUNNER_SLOT:-}" \
RUNNER_ID="${RUNNER_ID:-}" \
RUNNER_ALIAS="${RUNNER_ALIAS:-}" \
RUNNER_MAX_CONCURRENCY="${RUNNER_MAX_CONCURRENCY:-}" \
RUNNER_AUTO_EXEC="${RUNNER_AUTO_EXEC:-1}" \
  "${NODE_BIN}" "${INSTALL_DIR}/mac-runner.mjs" --once --heartbeat-only

launchctl bootout "gui/$(id -u)/com.suishouji.mac-runner" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "${PLIST_DEST}"
launchctl kickstart -k "gui/$(id -u)/com.suishouji.mac-runner" >/dev/null 2>&1 || true

echo ""
if [ "${RUNNER_SLOT:-}" = "3" ]; then
  echo "🖥️  已绑定节点：视频分身 3 号 · Ruby 电脑（纯线上抢单 + 不开飞书巡检）"
fi
if [ "${LS_ENV_SYNCED}" = "1" ] || [ -f "${CONFIG_DIR}/ls-env.json" ]; then
  echo "✅ 自动拉起 Antigravity 对话排产已打通（ls-env.json 已就绪），每 25s 自动收单并开跑！"
else
  echo "✅ 后台常驻收单已上线（每 25s 持续收单落盘到 ~/suishouji-runner-work/inbox/）。"
  echo "👉 如需自动拉起 Antigravity 新对话排产，请在 Antigravity 对话内执行一次："
  echo "   node ${INSTALL_DIR}/mac-runner.mjs --sync-ls-env"
fi
echo "📁 配置: ${CONFIG_DIR}/config.json | 日志: ${WORKDIR}/logs/"
