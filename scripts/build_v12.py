#!/usr/bin/env python3
"""Assemble the current standalone game from the unchanged v0.11 source."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
VERSION = "0.13.11"
SDK_URL = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js"
SDK_SHA384 = "52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV"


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

    return {"url": url.rstrip("/"), "key": key, "playtest": os.environ.get("RUNEBOUND_PLAYTEST") == "1"}


def load_sdk():
    with urlopen(SDK_URL, timeout=20) as response:
        bundle = response.read(512 * 1024)
    checksum = base64.b64encode(hashlib.sha384(bundle).digest()).decode("ascii")
    if checksum != SDK_SHA384:
        raise ValueError("The Supabase SDK did not match its pinned checksum.")
    source = bundle.decode("utf-8").replace("\r\n", "\n").replace("\r", "\n")
    if re.search(r"</script", source, re.IGNORECASE):
        raise ValueError("The Supabase SDK cannot be embedded as an inline script.")
    return source


def script_hash(script):
    return base64.b64encode(hashlib.sha256(script.encode("utf-8")).digest()).decode("ascii")


def embed_art():
    assets = ROOT / "web/art"
    return {
        image.stem: "data:image/webp;base64," + base64.b64encode(image.read_bytes()).decode("ascii")
        for image in sorted(assets.glob("*.webp"))
    }


def build(config):
    original = (ROOT / "reference/RUNEBOUND_v11.html").read_text(encoding="utf-8")
    head, script_and_end = original.split("<script>", 1)
    game, end = script_and_end.rsplit("</script>", 1)

    # Route only the game's existing storage calls through the per-account adapter.
    game = game.replace("localStorage.", "gameStorage.")
    game = game.replace("RUNEBOUND v0.11", f"RUNEBOUND v{VERSION}")
    game = game.replace("PLAYABLE ALPHA 0.11", f"PLAYABLE ALPHA {VERSION}")
    game = game.replace("[['sound','소리'],", "[['accountMenu','계정 · 클라우드 저장'],['sound','소리'],")
    game = game.replace("gold:30+(meta.gold||0)*3", "gold:0")
    game = game.replace("()=>rnd(raceNames)),win:[],over:false,gacha:'가운데 가로줄만 유효 · 같은 심벌 3개 = 즉시 2성'",
                        "()=>rnd(jobPool)),win:[],over:false,battleWins:0,gacha:'직업 카드를 뽑아 보세요'")
    game = game.replace("원정의 첫 동료를 선택하세요.", "원정을 시작합니다.")
    game = game.replace(
        "HIDDEN.map(a=>`<div>${discovered.includes(a[2])?'<strong>'+a[2]+'</strong>':'???'} · ${a[0]} + ${a[1]}</div>`).join('')",
        "'<div id=\"hiddenCareerBook\"></div>'",
    )
    game = game.replace("branch?.[2],hid?.[4],", "branch?.[2],hiddenCareerModifiers(h,hid?.[4]),")
    game = game.replace("[0,1,1.55,2.4,3.5][h.hidden?4:h.star]",
                        "(h.hidden?[0,1,1.55,2.8]:[0,1,1.55,2.4])[h.star]")
    game = game.replace("return h.hidden?3:h.star>=3?2:1", "return h.star>=3?(h.hidden?3:2):1")
    game = game.replace(
        "refundSkills10(h);h.branch=bs[+b.dataset.b];h.skills=[BRANCH[h.branch][3]];saveBook(h.branch);note('전직 완료: '+labelHero(h));closeModal()",
        "const before=careerEvolutionState(h);refundSkills10(h);h.branch=bs[+b.dataset.b];"
        "h.skills=[BRANCH[h.branch][3]];saveBook(h.branch);note('전직 완료: '+labelHero(h));"
        "closeModal();showCareerEvolution(h,before,'상위 직업 전직')",
    )
    game = game.replace("['쌍둥이 영혼','소환 시 15% 확률 추가 영웅',{},'twin']",
                        "['쌍둥이 영혼','최대 체력 +10%, 치유 +10%',{hp:1.10,heal:1.10}]")
    game = game.replace("['물량이 답이다','최대 파티 인원 +1',{},'party']",
                        "['굳건한 원정대','피해 감소 8%',{dr:.08}]")
    game = game.replace("d.S.stage>15", "d.S.stage>LAST_FLOOR")
    game = game.replace("S.completed===15?", "descentWon()?")
    game = game.replace("S.stage%5===0", "isGatekeeper(S.stage)")
    game = game.replace("n%5===0", "isGatekeeper(n)")
    game = game.replace("duration:move!==null?.54:guard?.42:sk?.78:.62", "duration:move!==null?.36:guard?.28:sk?.52:.42")
    game = game.replace("b.ending.age>1.1", "b.ending.age>.65")
    game = game.replace("note('STAGE '+n+' · 전투 시작')", "note(roundLabel(n)+' 전투 시작')")
    game = game.replace("let ev=n===2?", "let ev=n===12?").replace(":n===7?['수상한 보물상인'", ":n===37?['수상한 보물상인'")
    game = game.replace("Math.min(2,Math.floor((S.stage-1)/5))", "regionFor(S.stage)[2]")
    game = game.replace("// Detailed original dungeon backgrounds", "const surfaceBackground=background;\n// Detailed original dungeon backgrounds")
    game = game.replace(
        "ctx.font=p.big?'bold 21px Georgia':'bold 15px Georgia'",
        "ctx.font=p.damage?(p.critical?'900 34px system-ui':'900 27px system-ui'):(p.big?'bold 21px Georgia':'bold 15px Georgia')"
    )
    game = game.replace(
        "if(b) for(let p of b.fx){ let k=p.age/p.life; ctx.globalAlpha=1-k;",
        "if(b) for(let p of b.fx){ let k=p.age/p.life; drawIllustratedEffect(ctx,p,k); ctx.globalAlpha=1-k;",
    )
    game = re.sub(r"(?<![\w.])S\.stage([<>]=?)([2-7])\b", r"unlockStage()\1\2", game)
    game = game.replace(
        "let anticipation=result[3]===result[4]",
        "let anticipation=paylines.some(line=>{const visible=line.filter(i=>i%3<2);return visible.length===2&&result[visible[0]]===result[visible[1]]})",
    )
    game = game.replace("triple=result[3]===result[4]&&result[4]===result[5]",
                        "triple=(mode==='job'?careerMatches(result):checkLines(result)).length>0")
    game = game.replace("length:enemyCount9(n)", "length:enemyCount9(n,route)")
    game = game.replace("length:enemyCount9(S.stage)", "length:enemyCount9(S.stage,S.route)")
    game = game.replace("JACKPOT! 가운데 세 칸 일치!", "당첨 줄 완성!")
    game = game.replace("가운데 줄에서 결과를 선택하세요.", "일치한 줄을 확인하는 중…")
    game = game.replace("전투 보상 골드 +4", "전투 보상 골드 +2")
    game = game.replace("전투마다 스킬 카드 1장 추가", "전리품이 없는 전투에서 14% 확률로 카드 획득")
    game = game.replace("n=>EV10[n]?n:defaults[0]||'검격'", "n=>EV10[n]||n===POOP||n===GOLD?n:defaults[0]||'검격'")
    game = game.replace(
        "(_,i)=>{let st=enemyStats9(n,route,i),pos=home9(enemySlots[i],true);return {...st,id:10000+i,max:st.hp,pos,...battleXY(pos),flash:0}}",
        "(_,i)=>spawnExpeditionEnemy(n,route,i)",
    )
    game = game.replace(
        "(_,i)=>({...enemyStats9(S.stage,S.route,i),pos:home9(enemySlots[i],true),...battleXY(home9(enemySlots[i],true)),hp:1,max:1})",
        "(_,i)=>spawnExpeditionEnemy(S.stage,S.route,i)",
    )
    game = game.replace("live9().filter(x=>x!==a).map(x=>x.pos)", "live9().filter(x=>x!==a).flatMap(unitCells)")
    game = game.replace("live9().some(x=>x.pos===i)", "live9().some(x=>unitCells(x).includes(i))")
    game = game.replace(
        "background(ch);let a=b?.waiting?.a",
        "background(ch);drawBossFootprints(ctx,b);drawTacticalMarks(ctx,b);let a=b?.waiting?.a",
    )
    game = game.replace(
        "i%6<3?'#60805a08':'#b36a5708'",
        "i%6<3?'#344f4880':'#52393478'",
    ).replace(":'#665a4e30'", ":'#d9bea286'")
    game = game.replace(
        "if(e.slime){ctx.save();",
        "if(drawIllustratedUnit(ctx,x,y,e,motion,p,flip)){}"
        "else if(e.bossKind){drawExpeditionBoss(ctx,x,y,e,motion,p)}else if(e.slime){ctx.save();",
    )
    game = game.replace("e.boss?'보스':'적 '", "e.boss?(e.bossName||'보스'):'적 '")
    game = game.replace("a.boss?'BOSS':'몬스터'", "a.boss?(a.bossName||'보스'):'몬스터'")
    game = game.replace("Object.assign(a,battleXY(a.pos));return b", "Object.assign(a,actorBoardPoint(a));return b")
    descent = (ROOT / "web/descent.js").read_text(encoding="utf-8")
    css = (ROOT / "web/descent.css").read_text(encoding="utf-8")
    descent = descent.replace("/* DESCENT_CSS */ ''", json.dumps(css), 1)
    helpers, overrides = descent.split("// Gameplay rules\n", 1)
    expedition = (ROOT / "web/expedition.js").read_text(encoding="utf-8")
    map_css = (ROOT / "web/expedition.css").read_text(encoding="utf-8")
    expedition = expedition.replace("/* EXPEDITION_CSS */ ''", json.dumps(map_css), 1)
    map_helpers, map_overrides = expedition.split("// Expedition controls\n", 1)
    loadout = (ROOT / "web/loadout.js").read_text(encoding="utf-8")
    bosses = (ROOT / "web/bosses.js").read_text(encoding="utf-8")
    careers = (ROOT / "web/careers.js").read_text(encoding="utf-8")
    discoveries = (ROOT / "web/discoveries.js").read_text(encoding="utf-8")
    relics = (ROOT / "web/relics.js").read_text(encoding="utf-8")
    tactics = (ROOT / "web/tactics.js").read_text(encoding="utf-8")
    art = embed_art()
    presentation = (ROOT / "web/presentation.js").read_text(encoding="utf-8")
    presentation = presentation.replace("/* PRESENTATION_ART */ {}", json.dumps(art), 1)
    game = helpers + map_helpers + game
    game = game.replace(
        "})();\n// ===== end v0.8 patch =====",
        "\n".join([overrides, careers, map_overrides, loadout, bosses, discoveries, relics, tactics, presentation,
                   "})();\n// ===== end v0.8 patch ====="]),
    )
    game = game.replace("if(!resumeRun())fresh();", "await installAccountMenu();\nif(!resumeRun())fresh();")
    account = (ROOT / "web/account.js").read_text(encoding="utf-8")
    account = account.replace("/* CLOUD_CONFIG */ null", json.dumps(config), 1)
    content = "(async () => {\n'use strict';\n" + account + "\n" + game + "\n})();"
    scripts = [load_sdk(), content] if config else [content]
    trusted = " ".join(f"'sha256-{script_hash(script)}'" for script in scripts)
    connect = config["url"] if config else "'none'"
    csp = (
        f"default-src 'none'; script-src {trusted}; "
        f"connect-src {connect}; img-src data: blob:; style-src 'unsafe-inline'; "
        "base-uri 'none'; object-src 'none'; form-action 'none'"
    )
    head = head.replace("<head>", f'<head><meta http-equiv="Content-Security-Policy" content="{csp}">', 1)
    head = head.replace("<title>RUNEBOUND · Prototype 0.7</title>", f"<title>RUNEBOUND v{VERSION}</title>", 1)
    head = head.replace(
        "</head>",
        "<style>" + (ROOT / "web/account.css").read_text(encoding="utf-8")
        + "</style></head>", 1,
    )
    presentation_css = (ROOT / "web/presentation.css").read_text(encoding="utf-8")
    # Install the theme after the original runtime styles have been registered.
    game_css = "<style>" + presentation_css + "</style>"
    head = head.replace(
        '<button id="sound">', '<button id="accountMenu" type="button">계정</button><button id="sound">', 1
    )
    head = head.replace('>CHAPTER <b id="chapter">', '>층 <b id="chapter">')
    head = head.replace('>STAGE <b id="stage">', '>구역 <b id="stage">')
    dialog = (ROOT / "web/account.html").read_text(encoding="utf-8")
    return head + dialog + "".join(f"<script>{script}</script>" for script in scripts) + game_css + end


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        html = build(cloud_config())
    except (ValueError, OSError) as error:
        parser.error(str(error))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8", newline="\n") as output:
        output.write(html)


if __name__ == "__main__":
    main()
