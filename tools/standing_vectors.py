#!/usr/bin/env python3
"""Replays random but fixed steps through core/standing.py and writes what every step answered and what everyone sees afterwards into
contract/vectors/standing.v1.json; ts/test/standingreplay.test.ts replays the same steps in ts/src/standinglive.ts.

    python3 tools/standing_vectors.py            writes it
    python3 tools/standing_vectors.py --check    fails when it is stale"""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import violations as V  # noqa: E402
from core.standing import Standing  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "standing.v1.json")
STAFF = {"ines": True, "omar": False, "li": False, "sam": False, "kim": True}
ACCOUNTS = ["kofi", "ama"]
WHAT = [("false_price", "storefront"), ("fake_goods", "storefront"), ("fake_goods", "storefront"), ("fake_goods", "storefront"), ("wrong_details", "storefront"), ("insult", "lynkchat"), ("fraud", "storefront")]
D = V.DAY


def run(seed, steps):
    r, s, t, out = random.Random(seed), Standing(STAFF), 29_500_000, []
    joined = {a: t - r.choice([3, 200, 900]) * D for a in ACCOUNTS}
    for n in range(steps):
        shut = any(s.start_from(x) for x in ACCOUNTS)
        t += r.choice([1, 90, 600, 1441, 3 * D, 5 * D, 16 * D] + ([200 * D] * 6 if shut else []))
        a, who, ids = r.choice([ACCOUNTS[0]] * 3 + [ACCOUNTS[1]]), r.choice(list(STAFF)), [c["id"] for c in s.cases]
        op = r.choice(["found"] * 4 + ["give"] * 6 + ["second"] * 3 + ["put_right", "put_right", "checked", "more_time", "lesson", "appeal", "appeal", "appeal", "answer", "answer", "answer", "take_back", "look"] + (["ask_start"] * 8 + ["answer_start"] * 20 if shut else ["ask_start", "answer_start"]))
        if op != "found" and not op.endswith("start") and not ids:
            op = "found"
        # Mostly a case this step can really do something with, so the rare ways are walked too.
        fits = {"give": lambda c: c["decided"] is None and not c["waiting"], "second": lambda c: c["waiting"], "answer": lambda c: c["appeals"] and c["appeals"][-1]["answer"] is None, "put_right": lambda c: c["decided"] is not None and c["fixed"] is None,
                "checked": lambda c: c["fixed"] is not None, "appeal": lambda c: c["mark"] and c["mark"]["state"] == "on", "lesson": lambda c: c["mark"] and c["mark"]["step"] == "warning", "more_time": lambda c: c["fix_by"] is not None and t <= c["fix_by"]}.get(op)
        good = [c["id"] for c in s.cases if fits and fits(c)]
        id = r.choice(good) if good and r.random() < 0.85 else r.choice(ids[-4:]) if ids else ""
        if op == "found":
            v, svc = r.choice(WHAT)
            x = {"account": a, "violation": v, "service": svc, "label": f"Item {n}", "ref": f"R{n}", "at": t, "joined": joined[a], "published": r.choice([None, None, t - 5 * D, t - 200 * D]), "group": r.choice(["", "", "g1"]), "because": r.choice([""] * 19 + ["cry_for_help"])}
            got = s.found(**x)
            args, res = x, {"id": got[0], "why": got[1]}
        elif op == "give":
            c = s.find(id)
            step = r.choice([c["proposal"]["step"]] * 5 + [None, "reminder", "limit", "closed"])
            args = {"who": who, "id": id, "step": step, "facts": r.choice(["It was so", "It was so", "It was so", ""]), "at": t, "reason": r.choice(["", "Many people"])}
            res = {"why": s.give(**args)}
        elif op in ("second", "checked"):
            yes = r.random() < 0.7
            args = {"who": who, "id": id, "yes": yes, "at": t}
            res = {"why": getattr(s, op)(who, id, yes, t)}
        elif op in ("put_right", "more_time"):
            args = {"account": s.find(id)["account"], "id": id, "at": t}
            res = {"why": getattr(s, op)(args["account"], id, t)}
        elif op == "lesson":
            args = {"account": s.find(id)["account"], "id": id, "passed": r.random() < 0.8, "at": t}
            res = {"why": s.lesson(args["account"], id, args["passed"], t)}
        elif op == "appeal":
            args = {"account": s.find(id)["account"], "id": id, "text": "It is not so", "at": t}
            res = {"why": s.appeal(args["account"], id, args["text"], t)}
        elif op == "answer":
            args = {"who": who, "id": id, "yes": r.random() < 0.4, "at": t}
            why, again = s.answer(who, id, args["yes"], "Looked at", t)
            res = {"why": why, "again": again}
        elif op == "take_back":
            args = {"who": who, "id": id, "at": t}
            res = {"why": s.take_back(who, id, "Our mistake", t)}
        elif op == "look":
            args = {"who": who, "id": id, "at": t}
            res = {"why": s.look(who, id, t)}
        elif op == "ask_start":
            args = {"account": a, "at": t}
            res = {"why": s.ask_start(a, t)}
        else:
            args = {"who": who, "account": a, "yes": r.random() < 0.8, "at": t}
            res = {"why": s.answer_start(who, a, args["yes"], t)}
        later = t + r.choice([0, 1500, 5000])
        seen = {x: {"standing": s.standing(x, later), "stopped": {q: s.stopped(x, q, later) for q in ("storefront", "lynkchat")}, "start_from": s.start_from(x)} for x in ACCOUNTS}
        out.append({"op": op, "args": args, "res": res, "at": later, "seen": seen, "mine": s.mine(a, later), "of": a, "queue": [c["id"] for c in s.queue()], "late": [c["id"] for c in s.late(later)], "appeals": {w: [c["id"] for c in s.appeals(w)] for w in STAFF}})
    return out


def text():
    runs = [run(k, 70) for k in range(20)]
    return json.dumps({"note": "GENERATED by tools/standing_vectors.py from core/standing.py. Do not edit by hand.", "staff": STAFF, "runs": runs}, ensure_ascii=False, separators=(",", ":")) + "\n"


def main(argv):
    t = text()
    if "--check" in argv:
        with open(OUT, encoding="utf-8") as f:
            return 0 if f.read() == t else (print("contract/vectors/standing.v1.json is stale: run python3 tools/standing_vectors.py") or 1)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(t)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
