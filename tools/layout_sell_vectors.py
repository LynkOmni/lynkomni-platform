"""Writes contract/vectors/layout-sell.v1.json, which holds core/layout_sell.py and ts/src/layoutsell.ts together. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layout_sell as S  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "layout-sell.v1.json")


def attempt(f, *a):
    try: return f(*a)
    except S.Bad as e: return str(e)


def build():
    r = random.Random(9); roles = S.SELL["roles"] + ["pilot"]; work, off, own, fig = [], [], [], []
    for _ in range(60):
        rates = {k: r.randint(1, 9999) for k in r.sample(roles, 3)}; ask = {k: r.choice([0, 1, 2, 7, 260]) if r.random() < .3 else r.randint(1, 30) for k in r.sample(roles, r.randint(0, 2))}; q = r.randint(0, 100); work.append([rates, ask, q, attempt(S.workers, rates, ask, q)])
    for _ in range(40):
        l = [[f"A{i}", r.random() < .2] for i in range(r.randint(0, 14))]; taken = [n for n, _ in l if r.random() < .3]; k = r.randint(0, 6); off.append([l, k, taken, S.offered(l, k, taken)])
    table = lambda c, x, i: {"id": i, "kind": "table", "name": f"T{i}", "x": x, "y": 3, "chairs": c, "shape": r.choice(["round", "long"]), "marks": {"1": "sofa"} if c > 7 else {}}  # noqa: E731
    for _ in range(40):
        a = {"parts": [table(r.randint(6, 9), i, f"p{i}") for i in range(r.randint(0, 2))]}; b = json.loads(json.dumps(a)); [p.update(x=r.randint(0, 9), id=p["id"] + "z", name="New") for p in b["parts"]]; b["parts"].reverse()
        if r.random() < .5 and b["parts"]: b["parts"][0]["chairs"] += 1
        own.append([a, b, S.own_work(a, [b])])
    for _ in range(20): x = [r.randint(0, 300), r.randint(0, 9000), r.randint(0, 900)]; fig.append([x, S.figures(*x)])
    return {"$comment": "Made by tools/layout_sell_vectors.py; ts/test/layoutsell.test.ts holds ts/src/layoutsell.ts against it.", "workers": work, "offered": off, "own": own, "figures": fig}


if __name__ == "__main__":
    text = json.dumps(build(), separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        ok = os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text; print("ok" if ok else "out of date (run python3 tools/layout_sell_vectors.py)"); sys.exit(0 if ok else 1)
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT, len(text))
