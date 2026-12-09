#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUNNER_SCRIPT="${SCRIPT_DIR}/mac-runner.mjs"
TEMPLATE_PLIST="${SCRIPT_DIR}/com.suishouji.mac-runner.plist.template"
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

mkdir -p "${CONFIG_DIR}" "${WORKDIR}/inbox" "${WORKDIR}/videos" "${WORKDIR}/graphics" "${WORKDIR}/logs" "${HOME}/Library/LaunchAgents" "${SKILL_DIR}"

echo "▶ 1/3 同步云端 3 机共识 Skill 到 ${SKILL_DIR}/SKILL.md ..."
"${NODE_BIN}" "${RUNNER_SCRIPT}" --sync-skill

echo "▶ 2/3 生成通用 LaunchAgent 配置 (${PLIST_DEST}) ..."
sed \
  -e "s|__NODE_BIN__|${NODE_BIN}|g" \
  -e "s|__RUNNER_SCRIPT__|${RUNNER_SCRIPT}|g" \
  -e "s|__HOME_DIR__|${HOME}|g" \
  "${TEMPLATE_PLIST}" > "${PLIST_DEST}"

echo "▶ 3/3 启动并测试一次心跳上报..."
launchctl bootout "gui/$(id -u)/com.suishouji.mac-runner" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "${PLIST_DEST}"
launchctl kickstart -k "gui/$(id -u)/com.suishouji.mac-runner" >/dev/null 2>&1 || true

"${NODE_BIN}" "${RUNNER_SCRIPT}" --once --heartbeat-only

echo "✅ 安装完成！工作目录：${WORKDIR}，配置文件：${CONFIG_DIR}/config.json"
