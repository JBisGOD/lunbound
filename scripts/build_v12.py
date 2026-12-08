#!/usr/bin/env python3
"""Assemble the standalone v0.12 game from the unchanged v0.11 source."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]


def cloud_config():
    url = os.environ.get("SUPABASE_URL", "").strip()
    key = os.environ.get("SUPABASE_PUBLISHABLE_KEY", "").strip()
    if not url and not key:
        return None

    parsed = urlsplit(url)
    local = parsed.hostname in ("localhost", "127.0.0.1")
    if (
        not parsed.hostname or parsed.username or parsed.password
        or parsed.query or parsed.fragment or parsed.path not in ("", "/")
        or parsed.scheme != "https" and not (local and parsed.scheme == "http")
        or not re.fullmatch(r"[A-Za-z0-9.-]+(?::[0-9]+)?", parsed.netloc)
    ):
        raise ValueError("Use the Supabase project origin as SUPABASE_URL.")

    if not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key):
        try:
            encoded = key.split(".")[1]
            claims = json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))
            anon = claims.get("role") == "anon" and re.fullmatch(
                r"[\w-]+\.[\w-]+\.[\w-]+", key, re.ASCII
            )
        except (AttributeError, IndexError, TypeError, ValueError):
            anon = False
        if not anon:
            raise ValueError("Use a Supabase publishable or legacy anon key.")

    return {"url": url.rstrip("/"), "key": key}


def build(config):
    original = (ROOT / "reference/RUNEBOUND_v11.html").read_text(encoding="utf-8")
    head, script_and_end = original.split("<script>", 1)
    game, end = script_and_end.rsplit("</script>", 1)

    # Route only the game's existing storage calls through the per-account adapter.
    game = game.replace("localStorage.", "gameStorage.")
    game = game.replace("RUNEBOUND v0.11", "RUNEBOUND v0.12")
    game = game.replace("PLAYABLE ALPHA 0.11", "PLAYABLE ALPHA 0.12")
    game = game.replace("[['sound','소리'],", "[['accountMenu','계정 · 클라우드 저장'],['sound','소리'],")
    game = game.replace("if(!resumeRun())fresh();", "installAccountMenu();\nif(!resumeRun())fresh();")
    account = (ROOT / "web/account.js").read_text(encoding="utf-8")
    account = account.replace("/* CLOUD_CONFIG */ null", json.dumps(config), 1)
    content = "(async () => {\n'use strict';\n" + account + "\n" + game + "\n})();"
    digest = base64.b64encode(hashlib.sha256(content.encode("utf-8")).digest()).decode("ascii")
    connect = config["url"] if config else "'none'"
    sdk = " https://cdn.jsdelivr.net" if config else ""
    csp = (
        f"default-src 'none'; script-src 'sha256-{digest}'{sdk}; "
        f"connect-src {connect}; img-src data: blob:; style-src 'unsafe-inline'; "
        "base-uri 'none'; object-src 'none'; form-action 'none'"
    )
    head = head.replace("<head>", f'<head><meta http-equiv="Content-Security-Policy" content="{csp}">', 1)
    head = head.replace("<title>RUNEBOUND · Prototype 0.7</title>", "<title>RUNEBOUND v0.12</title>", 1)
    head = head.replace(
        "</head>", "<style>" + (ROOT / "web/account.css").read_text(encoding="utf-8") + "</style></head>", 1
    )
    head = head.replace(
        '<button id="sound">', '<button id="accountMenu" type="button">계정</button><button id="sound">', 1
    )
    dialog = (ROOT / "web/account.html").read_text(encoding="utf-8")
    return head + dialog + "<script>" + content + "</script>" + end


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        config = cloud_config()
    except ValueError as error:
        parser.error(str(error))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8", newline="\n") as output:
        output.write(build(config))


if __name__ == "__main__":
    main()
