#!/usr/bin/env python3
from __future__ import annotations
"""MiniMax Speech-2.8-turbo TTS & Voice Clone CLI reading MINIMAX_API_KEY silently from env or ~/.gemini/config/.env."""

import argparse
import json
import mimetypes
import os
import uuid
import urllib.error
import urllib.request
from pathlib import Path


def load_env(name: str, default: str = "") -> str:
    val = os.environ.get(name, "").strip()
    if val:
        return val
    env_file = Path.home() / ".gemini" / "config" / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            s = line.strip()
            if s.startswith(f"{name}="):
                return s.split("=", 1)[1].strip().strip('"').strip("'")
    return default


def load_proxy_cfg() -> dict:
    p = Path(os.environ.get("RUNNER_TTS_PROXY_CONFIG") or (Path.home() / ".config" / "suishouji-runner" / "tts-proxy.json"))
    if not p.exists():
        return {}
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return {}


def post_json(url: str, key: str, payload: dict, extra_headers: dict | None = None) -> dict:
    headers = {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    }
    if key:
        headers["Authorization"] = f"Bearer {key}"
    if extra_headers:
        headers.update(extra_headers)
    req = urllib.request.Request(
        url,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read().decode('utf-8', errors='replace')}") from None


def download_subtitle(subtitle_url: str, sub_out: Path) -> None:
    req = urllib.request.Request(
        subtitle_url,
        headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"},
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        sub_out.parent.mkdir(parents=True, exist_ok=True)
        sub_out.write_bytes(resp.read())


def upload_file(base_url: str, key: str, file_path: Path, purpose: str = "voice_clone") -> int:
    boundary = f"----WebKitFormBoundary{uuid.uuid4().hex[:16]}"
    mime = mimetypes.guess_type(str(file_path))[0] or "application/octet-stream"
    file_bytes = file_path.read_bytes()
    parts = [
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"purpose\"\r\n\r\n{purpose}\r\n".encode(),
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{file_path.name}\"\r\nContent-Type: {mime}\r\n\r\n".encode()
        + file_bytes + b"\r\n",
        f"--{boundary}--\r\n".encode(),
    ]
    body = b"".join(parts)
    req = urllib.request.Request(
        f"{base_url}/files/upload",
        data=body,
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            res = json.loads(resp.read().decode("utf-8"))
            return int(res["file"]["file_id"])
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read().decode('utf-8', errors='replace')}") from None


def main() -> None:
    parser = argparse.ArgumentParser(description="MiniMax Speech-2.8-turbo CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_tts = sub.add_parser("tts", help="Synthesize speech via POST /t2a_v2 or /api/runner/tts proxy fallback")
    p_tts.add_argument("--text", required=True)
    p_tts.add_argument("--voice-id", default="male-qn-jingying-jingpin")
    p_tts.add_argument("--model", default="speech-2.8-turbo")
    p_tts.add_argument("--speed", type=float, default=1.14)
    p_tts.add_argument("--subtitle-enable", action="store_true")
    p_tts.add_argument("--subtitle-out", default="")
    p_tts.add_argument("--language-boost", default="Chinese")
    p_tts.add_argument("--out", required=True)

    p_clone = sub.add_parser("clone", help="Upload dry voice and clone voice_id")
    p_clone.add_argument("--audio", required=True)
    p_clone.add_argument("--voice-id", required=True)

    args = parser.parse_args()
    key = load_env("MINIMAX_API_KEY")
    base_url = load_env("MINIMAX_BASE_URL", "https://api.minimaxi.com/v1").rstrip("/")
    proxy_cfg = load_proxy_cfg() if not key else {}
    if not key and not (proxy_cfg.get("ttsEndpoint") and proxy_cfg.get("ttsToken")):
        raise RuntimeError("MINIMAX_API_KEY missing and ~/.config/suishouji-runner/tts-proxy.json not configured")

    if args.cmd == "tts":
        if str(args.voice_id or "").strip().lower() == "xisha_ip_20261208":
            raise RuntimeError("VOICE_DEPRECATED: xisha_ip_20261208 已永久停用，请改用 male-qn-jingying-jingpin")
        if key:
            payload = {
                "model": args.model,
                "text": args.text,
                "stream": False,
                **({"subtitle_enable": True} if args.subtitle_enable else {}),
                "voice_setting": {
                    "voice_id": args.voice_id,
                    "speed": args.speed,
                    "vol": 1.0,
                    "pitch": 0,
                },
                "audio_setting": {
                    "sample_rate": 44100,
                    "bitrate": 128000,
                    "format": "mp3",
                    "channel": 1,
                },
                **({"language_boost": args.language_boost} if args.language_boost else {}),
            }
            res = post_json(f"{base_url}/t2a_v2", key, payload)
            base_resp = res.get("base_resp", {})
            if base_resp.get("status_code", 0) != 0:
                raise RuntimeError(f"MiniMax API error: {json.dumps(base_resp, ensure_ascii=False)}")
            hex_audio = res.get("data", {}).get("audio", "")
            subtitle_file = str(res.get("data", {}).get("subtitle_file") or "")
            extra_info = res.get("extra_info")
            backend = "minimax-direct"
        else:
            proxy_payload = {
                "model": args.model,
                "text": args.text,
                "voiceId": args.voice_id,
                "speed": args.speed,
                "vol": 1.0,
                "pitch": 0,
                "sample_rate": 32000,
                "bitrate": 128000,
                "format": "mp3",
                "channel": 1,
                "subtitleEnable": bool(args.subtitle_enable),
                "language_boost": args.language_boost or "Chinese",
                "responseFormat": "json",
            }
            res = post_json(
                proxy_cfg["ttsEndpoint"],
                "",
                proxy_payload,
                extra_headers={
                    "x-workspace-id": str(proxy_cfg.get("workspaceId") or "a0000000-0000-4000-8000-000000000001"),
                    "x-runner-tts-token": str(proxy_cfg["ttsToken"]),
                },
            )
            hex_audio = str(res.get("audioHex") or "")
            subtitle_file = str(res.get("subtitleFile") or "")
            extra_info = res.get("extraInfo")
            backend = "suishouji-tts-proxy"

        if not hex_audio:
            raise RuntimeError(f"Empty audio payload: {json.dumps(res, ensure_ascii=False)[:400]}")
        out_p = Path(args.out)
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_bytes(bytes.fromhex(hex_audio))
        sub_saved = ""
        if args.subtitle_out and subtitle_file:
            sub_p = Path(args.subtitle_out)
            download_subtitle(subtitle_file, sub_p)
            sub_saved = str(sub_p)
        print(json.dumps({
            "status": "ok",
            "backend": backend,
            "out": str(out_p),
            "bytes": out_p.stat().st_size,
            "subtitle_file": subtitle_file or None,
            "subtitle_out": sub_saved or None,
            "extra_info": extra_info,
        }, ensure_ascii=False, indent=2))
        return

    if args.cmd == "clone":
        if not key:
            raise RuntimeError("clone requires local MINIMAX_API_KEY")
        fid = upload_file(base_url, key, Path(args.audio), purpose="voice_clone")
        res = post_json(f"{base_url}/voice_clone", key, {"file_id": fid, "voice_id": args.voice_id})
        print(json.dumps({"file_id": fid, "voice_id": args.voice_id, "resp": res}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
