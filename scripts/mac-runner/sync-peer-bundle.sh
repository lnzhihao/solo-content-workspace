#!/usr/bin/env bash
set -euo pipefail

# 2号机 / 3号机凭据与执行器自愈同步脚本（消除 step=voice waiting_credentials & gdrive 上传阻断）
# 用法:
#   RUNNER_TTS_TOKEN="<从1号机 ~/.config/suishouji-runner/tts-proxy.json 获取>" bash sync-peer-bundle.sh

API_BASE="${RUNNER_API_BASE:-https://work.suishouji.wang}"
WORKSPACE_ID="${RUNNER_WORKSPACE_ID:-a0000000-0000-4000-8000-000000000001}"
CFG_DIR="${HOME}/.config/suishouji-runner"
mkdir -p "${CFG_DIR}"

if [[ -n "${RUNNER_TTS_TOKEN:-}" ]]; then
  cat > "${CFG_DIR}/tts-proxy.json" <<JSON
{
  "ttsEndpoint": "${API_BASE}/api/runner/tts",
  "workspaceId": "${WORKSPACE_ID}",
  "ttsToken": "${RUNNER_TTS_TOKEN}",
  "defaultModel": "speech-2.8-turbo",
  "defaultVoiceId": "male-qn-jingying-jingpin",
  "defaultSpeed": 1.14
}
JSON
  chmod 600 "${CFG_DIR}/tts-proxy.json"
  echo "✅ 已写入 ${CFG_DIR}/tts-proxy.json (mode 0600)"
else
  if [[ -f "${CFG_DIR}/tts-proxy.json" ]]; then
    echo "ℹ️  保留现有 ${CFG_DIR}/tts-proxy.json"
  else
    echo "⚠️  未传入 RUNNER_TTS_TOKEN 且本机无 tts-proxy.json，请先从 1 号机同步 ~/.config/suishouji-runner/tts-proxy.json"
  fi
fi

# 2. 更新工作区、安装新版 minimax_tts_cli.py、同步最新三机共识 Skill 并重启 mac-runner LaunchAgent
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -d "${HOME}/solo-content-workspace/.git" ]]; then
  git -C "${HOME}/solo-content-workspace" pull --ff-only origin codex/ip-workbench-prototype || true
  bash "${HOME}/solo-content-workspace/scripts/mac-runner/install.sh"
fi

TTS_SRC="${HOME}/solo-content-workspace/scripts/mac-runner/minimax_tts_cli.py"
if [[ ! -f "${TTS_SRC}" && -f "${SCRIPT_DIR}/minimax_tts_cli.py" ]]; then
  TTS_SRC="${SCRIPT_DIR}/minimax_tts_cli.py"
fi
if [[ -f "${TTS_SRC}" ]]; then
  mkdir -p "${HOME}/.gemini/config/skills/herness/scripts"
  cp "${TTS_SRC}" "${HOME}/.gemini/config/skills/herness/scripts/minimax_tts_cli.py"
  chmod +x "${HOME}/.gemini/config/skills/herness/scripts/minimax_tts_cli.py"
  echo "✅ 已更新 ~/.gemini/config/skills/herness/scripts/minimax_tts_cli.py（支持 cloud TTS proxy 回落与 --subtitle-enable）"
fi

mkdir -p "${HOME}/.gemini/config/skills/suishouji-three-mac-cluster"
if curl -fsSL "${API_BASE}/skills/three-mac-cluster/SKILL.md" -o "${HOME}/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md"; then
  echo "✅ 已从线上同步最新 ~/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md"
elif [[ -f "${HOME}/solo-content-workspace/docs/three-mac-consensus-skill.md" ]]; then
  cp "${HOME}/solo-content-workspace/docs/three-mac-consensus-skill.md" "${HOME}/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md"
fi

# 3. 校验 cloud TTS proxy & Google Drive CLI
if [[ -f "${CFG_DIR}/tts-proxy.json" ]]; then
  python3 - <<'PY'
import json, urllib.request, pathlib
cfg = json.loads((pathlib.Path.home()/'.config/suishouji-runner/tts-proxy.json').read_text())
req = urllib.request.Request(
    cfg['ttsEndpoint'],
    data=json.dumps({"text": "联调自检通过", "responseFormat": "json", "subtitleEnable": True}).encode(),
    headers={
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0",
        "x-workspace-id": cfg['workspaceId'],
        "x-runner-tts-token": cfg['ttsToken'],
    },
    method="POST",
)
with urllib.request.urlopen(req, timeout=20) as resp:
    d = json.loads(resp.read().decode())
    assert d.get("ok") and d.get("audioHex"), d
    print("✅ Cloud TTS Proxy 自检通过 (voice=male-qn-jingying-jingpin, subtitleFile=", bool(d.get("subtitleFile")), ")")
PY
fi

if command -v gdrive >/dev/null 2>&1; then
  if gdrive readonly ls 1ltcdd4og1PctipggHrzv5RxlTThfjbzi --max 1 --json >/dev/null 2>&1; then
    echo "✅ Google Drive CLI (gdrive) 鉴权有效"
  else
    echo "⚠️ gdrive 已安装但尚未登录 Google 账号，请在 Antigravity 登录 Google Drive 插件或复制 ~/.config/gdrive/ 凭据"
  fi
else
  echo "⚠️ 未检测到 gdrive CLI（请安装 Antigravity gdrive 插件，上传脚本 upload-preview-gdrive.mjs 依赖 gdrive）"
fi
