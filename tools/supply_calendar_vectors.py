"""Checks core/supply_calendar.py and ts/src/supplycal.ts against each other: contract/vectors/supply.v1.json. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import supply_calendar as SC  # noqa: E402

OUT, D0 = os.path.join(ROOT, "contract", "vectors", "supply.v1.json"), 20454          # 1 January 2026


def build():
    r, cases = random.Random(7), []
    for _ in range(60):
        x = {"id": "c", "by": "b", "item": "chair", "size": 0, "name": "Chair", "have": r.choice([1, 10, 100]), "out": 0, "price": 100, "gap": r.choice([0, 0, 1, 3])}; x["out"] = r.randint(0, x["have"] // 5); uses = []
        for k in range(r.randint(0, 7)): a = D0 + r.randint(0, 12); uses.append({"ref": f"r{k}", "thing": "c", "n": r.randint(1, max(1, x["have"] // 2)), "from": a, "to": a + r.randint(0, 4), "state": r.choice(["held", "booked", "booked"]), "until": D0 * 86400 + r.choice([-60, 600])})
        now = D0 * 86400; asks = [[a, a + r.randint(0, 5)] for a in (D0 + r.randint(0, 14) for _ in range(5))]
        cases.append({"thing": x, "uses": uses, "now": now, "asks": asks, "free": [SC.free(x, uses, a, b, now) for a, b in asks], "short": SC.short(x, uses, now)})
    return {"$comment": "Made by tools/supply_calendar_vectors.py from core/supply_calendar.py; ts/test/supplycal.test.ts holds ts/src/supplycal.ts against it.", "cases": cases}


if __name__ == "__main__":
    text = json.dumps(build(), separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        ok = os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text
        print("ok" if ok else "out of date (run python3 tools/supply_calendar_vectors.py)"); sys.exit(0 if ok else 1)
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT)
