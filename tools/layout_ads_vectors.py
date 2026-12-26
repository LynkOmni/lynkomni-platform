"""Writes contract/vectors/layout-ads.v1.json, which holds core/layout_ads.py and ts/src/layoutads.ts together. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layout_ads as A  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "layout-ads.v1.json")


def build():
    r = random.Random(10); show = []
    for _ in range(150):
        a = [r.choice(["E8", "E9", "E10"]), r.choice(["wedding", "birthday", "exam", "ward", "concert"]), {"play": r.random() < .4}, r.choice(["", "", "", "payment"]), r.choice(["free", "free", "plus"]), r.random() < .7, r.choice(["", "", "alcohol"]), r.choice([[], ["alcohol"]]), r.random() < .1, r.random() < .9]
        show.append([a, A.may_show(*a)])
    x = lambda n: r.choice([0, 1, r.randint(0, n)])  # noqa: E731
    return {"$comment": "Made by tools/layout_ads_vectors.py; ts/test/layoutads.test.ts holds ts/src/layoutads.ts against it.", "show": show, "screens": [[a, A.screens(*a)] for a in ([x(90000), r.randint(1, 900), r.choice([4000, 0, 3333])] for _ in range(40))],
            "clicks": [[a, A.clicks(*a)] for a in ([x(900), x(90)] for _ in range(10))], "offers": [[a, A.offers(*a)] for a in ([x(900), x(999), r.choice([1000, 333])] for _ in range(30))], "days": [[a, A.by_day(*a)] for a in ([x(20000), r.randint(1, 40)] for _ in range(20))]}


if __name__ == "__main__":
    text = json.dumps(build(), separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        ok = os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text; print("ok" if ok else "out of date (run python3 tools/layout_ads_vectors.py)"); sys.exit(0 if ok else 1)
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT, len(text))
