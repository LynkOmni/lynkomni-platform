#!/usr/bin/env python3
"""ts/src/attendrules.generated.ts and contract/vectors/attend-rules.v1.json from catalog/attend-rules.v1.json and core/attend_rules.py.
  python3 tools/attend_rules_vectors.py [--check]"""
import json, os, random, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import attend_inside as I, attend_plan as P, attend_rules as X  # noqa: E402


def cases():
    r = random.Random(77); pick = r.choice; out = {k: [] for k in ("rule", "card", "mark", "state", "answer", "fix", "span")}
    for v in ({}, {"step": 15}, {"step": 7}, {"step": True}, {"step": 6, "meal": {"after": 360, "minutes": 30}}, {"meal": {"after": 59, "minutes": 30}}, {"meal": {"after": 360}}, {"meal": {"after": 360, "minutes": 30.5}}, {"grace": 5}): out["rule"].append([v, X.rule_wrong(v)])
    for _ in range(300):
        rule = {k: v for k, v in {"step": pick([None, 1, 5, 6, 10, 15, 30]), "meal": pick([None, {"after": 360, "minutes": 30}, {"after": 480, "minutes": 60}])}.items() if v is not None}
        rows = []
        for i in range(r.randrange(9)):
            a = r.randrange(1400); rows.append({"id": f"r{i}", "day": 20800 + r.randrange(5), "in": a, "out": pick([None, a, a + 1, a + r.randrange(960), a + r.randrange(300, 700)]), "gone": r.random() < .15})
        whole = sorted(r.sample(range(20800, 20805), r.randrange(3)))
        out["card"].append([rows, rule, whole, X.card(rows, rule, whole)])
        if len(out["mark"]) < 40: out["mark"].append([rows, rule, whole, X.mark(rows, rule, whole)])
    for p in (None, {"mark": "a"}, {"mark": "b"}):
        for m in (None, {"mark": "a"}, {"mark": "b"}): out["state"].append([["a", p, m], X.state("a", p, m)])
    for a in (["m", "p", True, 0, 5, 9], ["p", "p", True, 0, 5, 9], ["p", "p", False, 0, 5, 9], ["m", "p", False, 0, 5, 9], ["m", "p", True, 1, 5, 9], ["m", "p", True, 0, 9, 9]): out["answer"].append([a, X.answer_no(*a)])
    for a in ([480, 1020, [], 2000, "wrong_time"], [480, 480, [], 2000, "double"], [480, None, [], 2000, "missed_check_in"], [480, 1020, [], 900, "other"], [100, 1200, [], 2000, "other"], [480, 1020, [[1000, 1100]], 2000, "other"], [480, 1020, [[1020, 1100], [100, 480]], 2000, "other"], [480, 1020, [[900, None]], 2000, "other"], [480, None, [[900, 950]], 2000, "other"], [480, 1020, [], 2000, "late"]): out["fix"].append([a, X.fix_no(*a)])
    for d in [0, 3, 4, 59, 60, 20880, 20817, 20818, 11016, 11017, 20453, 20454] + [r.randrange(30000) for _ in range(60)]:
        for s in X.R["spans"]: out["span"].append([s, d, X.span(s, d)])
    out["plan"] = plan(r); out["inside"] = inside(r)
    return out


def plan(r):
    pick, out = r.choice, {k: [] for k in ("shift", "pattern", "day", "rest", "need", "cover", "leave", "over", "hand", "after")}
    for v in ({"name": "Early", "start": 360, "end": 840}, {"name": " ", "start": 360, "end": 840}, {"name": "Night", "start": 1320, "end": 1800}, {"name": "Long", "start": 0, "end": 721}, {"name": "x" * 31, "start": 1440, "end": 1500}, {"name": "Back", "start": 600, "end": 600}): out["shift"].append([v, P.shift_wrong(v)])
    for v in ({"name": "Week", "days": ["a", None, None, None, None, None, None]}, {"name": "", "days": [None] * 7}, {"name": "Two", "days": ["a"] * 14}, {"name": "Odd", "days": ["a"] * 8}, {"name": "Gone", "days": ["z"] * 7}, {"name": "Nine", "days": ["a"] * 63}, {"name": "None", "days": []}): out["pattern"].append([v, ["a", "b"], P.pattern_wrong(v, ["a", "b"])])
    pats = {"p": {"days": ["a", "a", None, "b", "b", None, None]}, "q": {"days": ["a"] * 5 + [None] * 4 + ["b"] * 5}}
    for _ in range(200):
        d = 20800 + r.randrange(40); pl = pick([None, {"pattern": pick(["p", "q", "gone"]), "from": 20800 + r.randrange(12), "changed": {str(20800 + r.randrange(40)): pick(["a", "b", None]) for _ in range(6)}}])
        lv = [{"person": "x", "from": a, "to": a + pick([0, 0, 3]), "part": "whole"} for a in (20800 + r.randrange(40),)] + [{"person": "x", "from": a, "to": a, "part": pick(["morning", "afternoon"])} for a in (20800 + r.randrange(40), d if r.random() < .2 else 1)]
        cl = [20800 + r.randrange(40) for _ in range(3)]; real = pl and {**pl, "changed": {int(k): v for k, v in pl["changed"].items()}}
        out["day"].append([[pl, pats, d, lv, cl], P.on_day(real, pats, d, lv, cl)])
    sh = {"a": {"start": 360, "end": 840}, "b": {"start": 840, "end": 1320}, "n": {"start": 1320, "end": 1800}}
    for _ in range(80):
        row = [[20800 + i, pick(["a", "b", "n", None])] for i in range(7)]; out["rest"].append([row, sh, P.rest_short(row, sh)])
    for v in ({"from": 480, "to": 720, "people": 3}, {"from": 720, "to": 480, "people": 3}, {"from": 0, "to": 1440, "people": 0}, {"from": 0, "to": 1441, "people": 1}, {"from": 0, "to": 1440, "people": 1.5}): out["need"].append([v, P.need_wrong(v)])
    for _ in range(40):
        a = [[[x, x + pick([240, 480, 500])] for x in (r.randrange(-300, 1300) for _ in range(r.randrange(5)))], [{"from": x, "to": x + 180, "people": r.randrange(1, 5)} for x in (r.randrange(1200) for _ in range(r.randrange(3)))]]; out["cover"].append([a, P.cover(*a)])
    for v in ((5, 5, "whole"), (5, 4, "whole"), (5, 6, "morning"), (9, 9, "morning"), (9, 9, "afternoon"), (8, 10, "whole"), (12, 14, "whole"), (1, 400, "whole"), (5, 5, "x")):
        l = {"person": "x", "from": v[0], "to": v[1], "part": v[2]}; o = [{"person": "x", "from": 9, "to": 9, "part": "morning"}, {"person": "x", "from": 14, "to": 20, "part": "whole"}]; out["leave"].append([l, o, P.leave_wrong(l, o)])
    for _ in range(40):
        l = [{"person": pick("abcd"), "from": x, "to": x + r.randrange(4), "part": "whole"} for x in (r.randrange(10) for _ in range(6))]; m = pick([None, 1, 2]); out["over"].append([l, m, 0, 12, P.over(l, m, 0, 12)])
    for h in ({"who": "a", "takes": "b", "from": 5, "to": 9}, {"who": "a", "takes": "a", "from": 5, "to": 9}, {"who": "a", "takes": "b", "from": 1, "to": 4}, {"who": "a", "takes": "b", "from": 9, "to": 5}, {"who": "a", "takes": "", "from": 5, "to": 9}, {"who": "a", "takes": "b", "from": 5, "to": 400}): out["hand"].append([h, 5, P.hand_wrong(h, 5)])
    m, hs = {"o": None, "k": ["Bar"]}, [{"who": "k", "takes": "s", "from": 5, "to": 9}, {"who": "s", "takes": "t", "from": 5, "to": 9}, {"who": "o", "takes": "u", "from": 7, "to": 7}]
    for w in "okstuz":
        for g in (None, "Bar", "Door"):
            for d in (4, 7): out["after"].append([[m, hs, w, g, d], P.looks_after(m, hs, w, g, d)])
    return out


def inside(r):
    pick, out = r.choice, {k: [] for k in ("roll", "drill", "names", "event", "session", "earned", "heard", "report", "line")}
    for _ in range(40):
        ps = [{"id": f"p{i}", "with": pick([0, 0, 2]), "point": pick(["", "Gate", "Yard"])} for i in range(r.randrange(8))]; mk = {p["id"]: pick(["safe", "missing"]) for p in ps if r.random() < .6}; out["roll"].append([ps, mk, I.roll(ps, mk)])
    for a in ((100, 100, 340, {"n": 3, "safe": 3, "missing": 0}), (100, 90, 340, {"n": 3, "safe": 2, "missing": 1}), (100, None, 340, {"n": 0, "safe": 0, "missing": 0})): out["drill"].append([a, I.drill(*a)])
    for t in ("Ama Mensah\nKofi Boateng", "Ama Mensah, ama@example.org\r\n  AMA  mensah \n\n", "Name\tPhone\nEric\t078", "", "x" * 81, "\n".join(f"P {i}" for i in range(501)), "José Núñez;1\nJose Nunez;2", "\"Mensah, Ama\",x"): out["names"].append([t, I.names(t)])
    e = {"name": "First aid", "from": 20800, "to": 20802}
    for v in (e, {**e, "name": " "}, {**e, "name": "n" * 81}, {**e, "to": 20799}, {**e, "to": 20860}, {**e, "to": 20859}, {**e, "from": True}): out["event"].append([v, I.event_wrong(v)])
    x = {"name": "Morning", "day": 20801, "start": 540, "end": 720}
    for v in (x, {**x, "name": ""}, {**x, "day": 20803}, {**x, "end": 540}, {**x, "end": 1441}, {**x, "start": -1}, {**x, "name": "s" * 61}): out["session"].append([v, e, I.session_wrong(v, e)])
    ss = [{"id": "a", "day": 5, "end": 600}, {"id": "b", "day": 6, "end": 600}, {"id": "c", "day": 6, "end": 720}]
    for here in ([], ["a"], ["a", "b"], ["a", "b", "c"], ["a", "z"]):
        for need in (50, 66, 67, 100):
            for now in ((6, 719), (6, 720)): out["earned"].append([ss, here, need, now, I.earned(ss, here, need, *now)])
    for a in ((None, 1000, False), (1000, 1000, False), (100, 1000, False), (99, 1000, False), (1000, 1000, True), (2000, 1000, False)): out["heard"].append([a, I.heard(*a)])
    for _ in range(12):
        rs = [{"person": pick("abc"), "place": pick("xy"), "day": 20800 + r.randrange(5), "minutes": pick([None, 0, 30, 480])} for _ in range(r.randrange(12))]
        for by in I.R["report_by"]: out["report"].append([rs, by, 20801, 20803, pick(["", "x"]), None]); out["report"][-1][-1] = I.report(*out["report"][-1][:-1])
    for v in ("", " We close at 17:00 ", "l" * 160, "l" * 161): out["line"].append([v, I.line_ok(v)])
    return out


def main():
    reg = {k: v for k, v in X.R.items() if k not in ("version", "agreed", "rule", "day", "sources", "plan_rule", "inside_rule")}
    files = {"ts/src/attendrules.generated.ts": "/** Made by tools/attend_rules_vectors.py from catalog/attend-rules.v1.json; never edit by hand. */\nexport const ATTEND_RULES = " + json.dumps(reg, separators=(",", ":")) + " as const;\n",
             "contract/vectors/attend-rules.v1.json": json.dumps(cases(), ensure_ascii=False, separators=(",", ":")) + "\n"}
    for f, want in files.items():
        p = os.path.join(ROOT, f); have = open(p, encoding="utf-8").read() if os.path.exists(p) else ""
        if "--check" in sys.argv:
            if have != want: sys.exit(f"out of date: {f} (python3 tools/attend_rules_vectors.py)")
        elif have != want: open(p, "w", encoding="utf-8").write(want)


if __name__ == "__main__": main()
