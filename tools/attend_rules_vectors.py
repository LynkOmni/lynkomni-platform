#!/usr/bin/env python3
"""ts/src/attendrules.generated.ts and contract/vectors/attend-rules.v1.json from catalog/attend-rules.v1.json and core/attend_rules.py.
  python3 tools/attend_rules_vectors.py [--check]"""
import json, os, random, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import attend_rules as X  # noqa: E402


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
    return out


def main():
    reg = {k: v for k, v in X.R.items() if k not in ("version", "agreed", "rule", "day", "sources")}
    files = {"ts/src/attendrules.generated.ts": "/** Made by tools/attend_rules_vectors.py from catalog/attend-rules.v1.json; never edit by hand. */\nexport const ATTEND_RULES = " + json.dumps(reg, separators=(",", ":")) + " as const;\n",
             "contract/vectors/attend-rules.v1.json": json.dumps(cases(), ensure_ascii=False, separators=(",", ":")) + "\n"}
    for f, want in files.items():
        p = os.path.join(ROOT, f); have = open(p, encoding="utf-8").read() if os.path.exists(p) else ""
        if "--check" in sys.argv:
            if have != want: sys.exit(f"out of date: {f} (python3 tools/attend_rules_vectors.py)")
        elif have != want: open(p, "w", encoding="utf-8").write(want)


if __name__ == "__main__": main()
