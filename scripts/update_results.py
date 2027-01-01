#!/usr/bin/env python3
"""Fill in match results and score-decided bet legs from the official FPL fixtures feed.

stdlib only. Edits data/record.json and data/bets.json with targeted text
replacements so the files keep their exact formatting. Never sets bet "status"
(the site derives it) and never touches player-prop legs.

Usage: python3 scripts/update_results.py [--dry-run] [--data-dir DIR]
"""
import argparse
import datetime
import json
import re
import sys
import urllib.request
from pathlib import Path

API = "https://fantasy.premierleague.com/api"
UA = {"User-Agent": "ballandchain-results-updater/1.0 (+https://ballandchain.si187apps.com)"}


# ---------- pure logic (unit tested) ----------

def grade_leg(label, hg, ag, home_names=(), away_names=()):
    """True/False when the final score alone decides this leg label, else None.

    home_names / away_names: team names (any case) that count as that side for "<Team> to win".
    Matching is exact on the whole label, so player props never match.
    """
    total = hg + ag
    if label == "Both teams to score":
        return hg > 0 and ag > 0
    if label == "Draw":
        return hg == ag
    if label == "Home win":
        return hg > ag
    if label == "Away win":
        return ag > hg
    if label == "Home win or draw":
        return hg >= ag
    if label == "Away win or draw":
        return ag >= hg
    if label == "Home win and both teams to score":
        return hg > ag > 0
    if label == "Away win and both teams to score":
        return ag > hg > 0
    if label == "Home win or draw and under 3.5 goals":
        return hg >= ag and total < 3.5
    m = re.fullmatch(r"(Home|Away) win by (\d+) or more", label)
    if m:
        return (hg - ag if m.group(1) == "Home" else ag - hg) >= int(m.group(2))
    m = re.fullmatch(r"(Over|Under) (\d+)\.5 goals", label)
    if m:
        line = int(m.group(2)) + 0.5
        return total > line if m.group(1) == "Over" else total < line
    m = re.fullmatch(r"(.+) to win", label)
    if m:
        team = m.group(1).strip().lower()
        if team in {n.lower() for n in home_names}:
            return hg > ag
        if team in {n.lower() for n in away_names}:
            return ag > hg
    return None


def is_final(f):
    """FPL sets finished=true only once bonus points are confirmed (hours after full time, sometimes next day).
    finished_provisional=true means the match is over and the score is final, so accept either."""
    return bool(f.get("finished") or f.get("finished_provisional"))


def fmt_ft(h, a):
    return f"[{h}, {a}]"


def set_call_ft(text, gw, h, a, ko, hg, ag):
    """Replace `"ft": null` for one call (inside week gw). Returns (new_text, changed)."""
    start = re.search(r'"gw": %d,' % gw, text)
    if not start:
        return text, False
    nxt = re.search(r'"gw": \d+,', text[start.end():])
    end = start.end() + nxt.start() if nxt else len(text)
    block = text[start.start():end]
    pat = re.compile(r'("h": "%s",\s*"a": "%s",\s*"ko": "%s",\s*"ft": )null' % (re.escape(h), re.escape(a), re.escape(ko)))
    new, n = pat.subn(lambda m: m.group(1) + fmt_ft(hg, ag), block, count=1)
    if not n:
        return text, False
    return text[:start.start()] + new + text[end:], True


def set_bet_legs(text, bet_id, label_values):
    """label_values: {label: bool}. Sets only legs whose result is currently null. Returns (text, [labels set])."""
    m = re.search(r'"id": "%s"' % re.escape(bet_id), text)
    if not m:
        return text, []
    nxt = re.search(r'"id": "', text[m.end():])
    end = m.end() + nxt.start() if nxt else len(text)
    block = text[m.start():end]
    done = []

    def rep(mm):
        label = json.loads('"' + mm.group(2) + '"')
        if label in label_values:
            done.append(label)
            return mm.group(1) + ("true" if label_values[label] else "false")
        return mm.group(0)

    new = re.sub(r'("label": "((?:[^"\\]|\\.)*)",\s*"result": )null', rep, block)
    return text[:m.start()] + new + text[end:], done


def set_pulled(text, stamp):
    return re.sub(r'("pulled": ")[^"]*(")', lambda m: m.group(1) + stamp + m.group(2), text, count=1)


# ---------- network ----------

def read_raw(path):
    with open(path, encoding="utf-8", newline="") as fh:
        return fh.read()


def get_json(path):
    req = urllib.request.Request(API + path, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="report changes, write nothing")
    ap.add_argument("--data-dir", default=str(Path(__file__).resolve().parent.parent / "data"))
    args = ap.parse_args(argv)
    rec_path, bets_path = Path(args.data_dir) / "record.json", Path(args.data_dir) / "bets.json"
    rec_text, bets_text = read_raw(rec_path), read_raw(bets_path)
    rec, bets = json.loads(rec_text), json.loads(bets_text)

    # which gameweeks need anything?
    gws = set()
    for w in rec["weeks"]:
        if any(c.get("ft") is None for c in w["calls"]):
            gws.add(w["gw"])
    for b in bets["bets"]:
        if any(l.get("result") is None for l in b["legs"]):
            gws.add(b["gw"])
    if not gws:
        print("no changes")
        return 0

    teams = get_json("/bootstrap-static/")["teams"]
    code = {t["id"]: t["short_name"] for t in teams}
    names = {t["short_name"]: {t["name"], t["short_name"]} for t in teams}

    finished = {}  # (gw, H, A) -> (hg, ag)
    for gw in sorted(gws):
        for f in get_json(f"/fixtures/?event={gw}"):
            if is_final(f) and f.get("team_h_score") is not None and f.get("team_a_score") is not None:
                finished[(gw, code[f["team_h"]], code[f["team_a"]])] = (f["team_h_score"], f["team_a_score"])

    log = []
    for w in rec["weeks"]:
        for c in w["calls"]:
            if c.get("ft") is not None:
                continue
            res = finished.get((w["gw"], c["h"], c["a"]))
            if res:
                rec_text, ok = set_call_ft(rec_text, w["gw"], c["h"], c["a"], c["ko"], *res)
                if ok:
                    log.append(f"GW{w['gw']} {c['h']} v {c['a']}: ft = {fmt_ft(*res)}")

    for b in bets["bets"]:
        vals = {}
        for l in b["legs"]:
            if l.get("result") is not None:
                continue
            fx = str(l.get("fixture") or b.get("fixture") or "")  # a leg can name its own game, else the bet's game
            if "-" not in fx:
                continue
            h, a = [s.upper() for s in fx.split("-", 1)]
            res = finished.get((b["gw"], h, a))
            if not res:
                continue
            g = grade_leg(l.get("pick") or l["label"], res[0], res[1], names.get(h, ()), names.get(a, ()))
            if g is not None:
                vals[l["label"]] = g
        if vals:
            bets_text, done = set_bet_legs(bets_text, b["id"], vals)
            for label in done:
                log.append(f"bet {b['id']}: \"{label}\" = {str(vals[label]).lower()}")

    if not log:
        print("no changes")
        return 0

    print(("DRY RUN: would make" if args.dry_run else "Made") + f" {len(log)} change(s):")
    for line in log:
        print("  " + line)
    if args.dry_run:
        return 0
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    rec_text = set_pulled(rec_text, stamp)
    for path, text in ((rec_path, rec_text), (bets_path, bets_text)):
        json.loads(text)  # refuse to write anything that is not valid JSON
        with open(path, "w", encoding="utf-8", newline="") as fh:
            fh.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
