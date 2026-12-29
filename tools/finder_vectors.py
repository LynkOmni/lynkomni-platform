#!/usr/bin/env python3
"""Write contract/vectors/finder.v1.json: core/finder.py on the cases below; ts/test/finder.test.ts proves the port agrees.

    python3 tools/finder_vectors.py            writes it
    python3 tools/finder_vectors.py --check    fails when it is stale"""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import finder as F  # noqa: E402

VEC = os.path.join(ROOT, "contract", "vectors", "finder.v1.json")
T = 1_800_000_000


def cases():
    r = random.Random(7)
    per = [{"t": T + d, "apart": a, "out": F.period(T + d, a)} for d in (0, 899, 900, 86_399, 86_400) for a in (True, False)]
    many = [{"since": T - d, "now": T, "out": F.periods(T - d, T)} for d in (0, 60, 86_400, 3 * 86_400, 30 * 86_400)]
    fix = {"t": T - 5, "lat": -1_283_200, "lon": 36_821_900, "acc_m": 12}
    base = {"on": True, "apart": True, "follows": False, "fix": fix, "battery": 60, "own": [], "now": T}
    alt = [{}, {"on": False}, {"apart": False}, {"follows": True}, {"battery": 19}, {"battery": 20}, {"battery": None}, {"fix": None}, {"fix": {**fix, "acc_m": 101}}, {"fix": {**fix, "acc_m": 100}},
           {"fix": {**fix, "t": T - 61}}, {"fix": {**fix, "t": T + 1}}, {"own": [{"lat": -1_283_200, "lon": 36_821_900, "m": 100}]}, {"own": [{"lat": -1_282_200, "lon": 36_821_900, "m": 100}]}, {"own": [{"lat": -1_280_200, "lon": 36_821_900, "m": 100}]}, {"on": False, "follows": True}]
    helps = [{"in": {**base, **a}} for a in alt]
    for h in helps:
        x = h["in"]
        h["out"] = F.helps(x["on"], x["apart"], x["follows"], x["fix"], x["battery"], x["own"], x["now"])
    queues = []
    for n in (0, 3, 60):
        w = [{"id": f"{r.randrange(16**6):06x}", "t": T - r.randrange(-50, 100_000)} for _ in range(n)]
        queues.append({"in": w, "now": T, "out": F.queue(w, T)})
    places = []
    for n in (0, 1, 6, 25):
        f = [{"t": T - r.randrange(-100, 90_000), "lat": -1_283_200 + r.randrange(4) * 1500, "lon": 36_821_900 + r.randrange(3) * 900, "acc_m": r.randrange(0, 130)} for _ in range(n)]
        places.append({"in": f, "now": T, "out": F.places(f, T)})
    walks = []
    for step in (0, 900, 4500, 5400, 9000):                       # about 0, 100, 501, 601 and 1,002 metres a time
        for gap in (60, 600, 900, 90_000):
            had, seen = None, []
            for k in range(6):
                f = {"t": T + k * gap, "lat": -1_283_200 + k * step, "lon": 36_821_900}
                had, how = F.goes_along(had, f)
                seen.append({"fix": f, "keep": had, "how": how})
            walks.append(seen)
    return {"note": "Written by tools/finder_vectors.py from core/finder.py. Never edit by hand.", "period": per, "periods": many, "helps": helps, "queue": queues, "places": places, "along": walks}


def main(argv):
    text = json.dumps(cases(), indent=1) + "\n"
    if "--check" in argv:
        with open(VEC, encoding="utf-8") as f:
            ok = f.read() == text
        print("finder: vectors agree" if ok else "contract/vectors/finder.v1.json is stale: run python3 tools/finder_vectors.py")
        return 0 if ok else 1
    with open(VEC, "w", encoding="utf-8") as f:
        f.write(text)
    print("finder: vectors written")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
