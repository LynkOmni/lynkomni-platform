"""Writes contract/vectors/layout-ways.v1.json, which holds core/layout_ways.py and ts/src/layoutways.ts together. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layout_ways as Y  # noqa: E402

OUT, D = os.path.join(ROOT, "contract", "vectors", "layout-ways.v1.json"), 20900


def some(r):
    f, p = r.choice("ABC"), r.choice("ABCD")
    return {"fails": {"way": f, "keep_days": r.choice([5, 30, 90, 90, None]) if f == "B" else None}, "parts": {"way": p, "most_parts": r.choice([2, 3, 4]) if p == "B" else None, "most_days": r.choice([30, 60, 90]) if p == "B" else None, "notice": r.choice(["N1", "N2"]) if p == "B" else None, "withdraw_days": r.choice([0, 14]) if p == "B" else None, "partner": r.choice(["L1", "L2", None]) if p == "C" else None}, "confirmed": r.random() < .85}


def build():
    r, out = random.Random(3), []
    for _ in range(140):
        a, b = some(r), r.choice([None, some(r)]); s = Y.stricter(a, b) if b else Y.setting(a); amount = r.choice([1, 7, 999, 1000, r.randint(1, 10 ** 7)]); day = D + r.choice([0, 3, 9, 20, 40, 90, 200]); n = r.randint(2, 8); limit = r.choice([None, None, 500, 3000]); once = Y.once(s, amount, D, day, limit); parts = Y.in_parts(s, amount, D, day, n, None, limit); sh = r.randint(0, amount // 10)
        out.append({"a": a, "b": b, "s": s, "amount": amount, "day": day, "n": n, "limit": limit, "once": once, "parts": parts, "share": sh, "shares": Y.shares(sh, parts or once), "safe": [Y.safe(once, 1), Y.safe(parts, 2) if parts else None]})
    return {"$comment": "Made by tools/layout_ways_vectors.py; ts/test/layoutways.test.ts holds ts/src/layoutways.ts against it.", "today": D, "cases": out}


if __name__ == "__main__":
    text = json.dumps(build(), separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        good = os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text; print("ok" if good else "out of date (run python3 tools/layout_ways_vectors.py)"); sys.exit(0 if good else 1)
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", len(text))
