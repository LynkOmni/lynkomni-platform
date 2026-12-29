"""Writes contract/vectors/layout-order.v1.json, which holds core/layout_order.py and ts/src/layoutorder.ts together. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layout_order as O  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "layout-order.v1.json")


def build():
    r, runs = random.Random(11), []
    for _ in range(80):
        make = []
        for i in range(r.randint(1, 5)): a = r.randint(1, 5000); make.append([f"p{i}", r.choice(["E1h", "E2", "E1g", "E3s"]), f"s{i}", a, {"now": r.choice([0, 0, r.randint(0, a)]), "pay": r.choice(["online", "online", "cash"]), "free_until": r.randint(0, 9), "keep_bp": r.choice([0, 3000, 10000])}])
        if r.random() < .5: make.append(["d", "E14", "van", r.randint(1, 300), {"of": "p0"}])
        o = O.order("o", "USD", [O.part(i, e, s, a, **m) for i, e, s, a, m in make]); steps, ids = [], [m[0] for m in make]
        for k in range(r.randint(4, 26)):
            what = r.choice(["ask", "reply", "reply", "reply", "leave", "pay", "pay", "paid", "paid", "unpaid", "fail", "cancel", "done", "back", "replace", "took", "took", "give", "give"]) if k > 1 else ["ask", "reply"][k]; i = r.choice(ids); due = o["due"]
            a = {"ask": [], "reply": [i, r.random() < .85], "leave": [i], "pay": [O.total(o) if r.random() < .9 else 1], "paid": [r.choice(["a1", "a2", f"a{k}"]), due if r.random() < .9 else due + 1], "unpaid": [], "fail": [i], "cancel": [i, r.randint(0, 12)], "done": [i], "back": [i, f"b{k}", 0], "took": [i, r.choice(["t1", f"t{k}"]), r.randint(0, 2500)], "give": [i, r.randint(1, 900)], "replace": [i, [f"n{k}", "E1h", "x", r.randint(1, 5000), {}]]}[what]
            try:
                if what == "back": a[2] = O._get(o, i)["owed"] - O._get(o, i)["back"]
                n = {"ask": lambda: O.ask(o), "reply": lambda: O.reply(o, *a), "leave": lambda: O.leave(o, *a), "pay": lambda: O.pay(o, *a), "paid": lambda: O.paid(o, *a), "unpaid": lambda: O.unpaid(o), "fail": lambda: O.fail(o, *a), "cancel": lambda: O.cancel(o, *a), "done": lambda: O.done(o, *a), "took": lambda: O.took(o, *a), "back": lambda: O.given_back(o, *a), "give": lambda: O.give(o, *a), "replace": lambda: O.replace(o, i, O.part(*a[1][:4], **a[1][4]))}[what]()
                o = n; ids += [a[1][0]] if what == "replace" else []; steps.append([what, a, "", O.total(o), O.owed(o), O.spent(o)])
            except O.Bad as e: steps.append([what, a, str(e), O.total(o), O.owed(o), O.spent(o)])
        runs.append({"make": make, "steps": steps, "end": o})
    for _ in range(12):                                                                # what was done, and then a part of it goes back
        n = r.randint(100, 5000); make = [["p0", "E1h", "s", n, {}], ["p1", "E2", "h", 100, {"pay": "cash"}]]; o = O.order("o", "USD", [O.part(i, e, s, a, **m) for i, e, s, a, m in make]); steps = []
        for what, a in [["ask", []], ["reply", ["p0", True]], ["reply", ["p1", True]], ["pay", [n + 100]], ["paid", ["a", n]], ["give", ["p0", 1]], ["done", ["p0"]], ["done", ["p1"]], ["give", ["p1", 5]], ["give", ["p0", n // 3]], ["back", ["p0", "b1", n // 3]], ["give", ["p0", n]], ["give", ["p0", n - n // 3]], ["back", ["p0", "b2", n - n // 3]]]:
            why = ""
            try: o = {"ask": O.ask, "reply": O.reply, "pay": O.pay, "paid": O.paid, "give": O.give, "done": O.done, "back": O.given_back}[what](o, *a)
            except O.Bad as e: why = str(e)
            steps.append([what, a, why, O.total(o), O.owed(o), O.spent(o)])
        runs.append({"make": make, "steps": steps, "end": o})
    halls = [{"hall": h, "need": n, "unfit": O.hall_fits(h, n)} for h, n in (({"most": r.randint(20, 400), "w": r.randint(500, 4000), "h": r.randint(500, 4000)}, {"people": r.randint(10, 300), "w": r.randint(300, 3000), "h": r.randint(300, 3000)}) for _ in range(60))]
    lists = []
    for _ in range(20):
        l = [{"id": f"x{i}", "unfit": r.choice([0, 900, 1000, 5000]), "metres": r.choice([10, 4999, 5000, 20000]), "price": r.choice([100, 100, 200]), "stars": r.randint(30, 50)} for i in range(8)]; lists.append({"list": l, "best": O.best(l)})
    return {"$comment": "Made by tools/layout_order_vectors.py; ts/test/layoutorder.test.ts holds ts/src/layoutorder.ts against it.", "runs": runs, "halls": halls, "lists": lists}


if __name__ == "__main__":
    text = json.dumps(build(), separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        ok = os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text; print("ok" if ok else "out of date (run python3 tools/layout_order_vectors.py)"); sys.exit(0 if ok else 1)
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT, len(text))
