#!/usr/bin/env python3
"""ts/src/queuerules.generated.ts and contract/vectors/queue-rules.v1.json from catalog/queue-rules.v1.json and core/queue_rules.py.
  python3 tools/queue_rules_vectors.py [--check]"""
import json, os, random, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import queue_rules as X  # noqa: E402


def cases():
    r = random.Random(301); pick = r.choice; day = lambda: pick([None, [480, 1020], [540, 780], [1200, 360], [0, 1440], [0, 0], [0, 1500], [600]])  # noqa: E731
    good = lambda: pick([None, [480, 1020], [540, 780], [1200, 360], [1200, 0], [0, 1440]])  # noqa: E731
    out = {k: [] for k in ("wrong", "place", "left", "opens", "why", "way", "order", "visit", "counter", "paper")}
    for _ in range(200):
        v = {k: x for k, x in {"days": pick([None, [day() for _ in range(7)], [None] * 7]), "stop": pick([None, True, "yes"]), "most": pick([None, 0, 50, 6000, 2.5]), "usual": pick([None, 0, 12]), "goal": pick([None, 4, 15]), "near": pick([None, 3, 21]),
             "note": pick([None, "Bring your card", "x" * 121]), "group": pick([None, "Papers", "é" * 30, "y" * 31]), "kiosk": pick([None, False, 0]), "paperwork": pick([None, 0, 5]), "done": pick([None, None, ["Paid", "Asked"], [], ["Paid", " paid"], ["x" * 41]]), "vip": pick([None, None, 1])}.items() if x is not None}
        out["wrong"].append([v, X.wrong(v)])
    for p in ({}, {"order": "longest"}, {"order": "vip"}, {"hours": [[480, 600, "goal"]]}, {"hours": [[480, 480, "goal"]]}, {"hours": [[480, 600, "x"]]}, {"hours": [[0, 60, "list"]] * 7}, {"order": "goal", "hours": [[1320, 120, "list"], [600, 700, "longest"]]}):
        out["place"].append([p, X.place_wrong(p)]); out["way"] += [[p, m, X.way(p, m)] for m in (0, 119, 120, 500, 650, 1400)] if not X.place_wrong(p) else []
    for _ in range(300):
        days = pick([None, [good() for _ in range(7)]]); a = [{"opens_min": 480, "closes_min": 1020}, days, r.randrange(7), r.randrange(1440)]
        out["left"].append([a, X.minutes_left(*a)]); out["opens"].append([a, X.opens_in(*a)])
        a = [{"last_ticket_before_min": pick([0, 30])}, {k: x for k, x in {"stop": pick([None, True]), "most": pick([None, 5])}.items() if x}, pick([None, 10, 30, 31, 1440]), r.randrange(8)]; out["why"].append([a, X.why(*a)])
        lines, n = [], 0
        for g in range(r.randrange(1, 4)):
            ids = [f"t{n + k}" for k in range(r.randrange(4))]; n += len(ids); lines.append({"ids": ids, "at": {i: r.randrange(60) for i in ids}, "goal": pick([None, 10, 30])})
        w = pick(X.R["order"]); out["order"].append([lines, w, X.counter_order(lines, w)])
    for v in (["SRV"], ["SRV", "PAY"], [], ["SRV", "SRV"], ["SRV", "ZZZ"], ["A", "B", "C", "D", "E", "F"]): out["visit"].append([v, X.visit_wrong(v, ["SRV", "PAY", "A", "B", "C", "D", "E", "F"])])
    for _ in range(80):
        t = {k: x for k, x in {"only": pick([None, ["c1"], ["c1", "c2"]]), "aside": pick([None, None, True]), "not_before": pick([None, 99, 100, 101])}.items() if x is not None}
        for own in (False, True): out["counter"].append([t, "c2", own, X.in_line(t, 100), X.at_counter(t, "c2", own, 100)])
    for a in ([None, 10, 20], [5, None, 20], [5, 1000, 1000], [5, 1000, 1299], [5, 1000, 1300], [1, 1000, 9000]): out["paper"].append([a, X.paperwork_left(*a)])
    return out


def main():
    reg = {k: v for k, v in X.R.items() if k not in ("version", "agreed", "rule", "day", "sources", "counter_rule")}
    files = {"ts/src/queuerules.generated.ts": "/** Made by tools/queue_rules_vectors.py from catalog/queue-rules.v1.json; never edit by hand. */\nexport const QUEUE_RULES = " + json.dumps(reg, separators=(",", ":")) + " as const;\n",
             "contract/vectors/queue-rules.v1.json": json.dumps(cases(), ensure_ascii=False, separators=(",", ":")) + "\n"}
    for f, want in files.items():
        p = os.path.join(ROOT, f); have = open(p, encoding="utf-8").read() if os.path.exists(p) else ""
        if "--check" in sys.argv:
            if have != want: sys.exit(f"out of date: {f} (python3 tools/queue_rules_vectors.py)")
        elif have != want: open(p, "w", encoding="utf-8").write(want)


if __name__ == "__main__": main()
