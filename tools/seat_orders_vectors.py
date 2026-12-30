"""Checks core/seat_orders.py and ts/src/seatorder.ts against each other: contract/vectors/seat-orders.v1.json. Run after a change to either; --check only compares."""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import seat_orders as SO  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "seat-orders.v1.json")
T, END = 1000000, 1007200
MENU = {"popcorn": {"price": 300, "left": 4}, "water": {"price": 100, "left": 10}, "leaflet": {"price": 0, "left": 5}}


def run(steps):
    """[name, arguments]: what each step gives, or why not; the list and the menu are carried along."""
    l, menu, out = [], json.loads(json.dumps(MENU)), []
    for name, *a in steps:
        try:
            if name == "order": o, menu = SO.order(*a[:4], menu, a[4], a[5], END); l.append(o)
            elif name == "paid": l = [SO.paid(o, a[1]) if o["id"] == a[0] else o for o in l]
            elif name == "step":
                n = next(i for i, o in enumerate(l) if o["id"] == a[0]); l[n], menu = SO.step(l[n], a[1], menu)
            elif name == "moved": l = SO.moved(l, *a)
            elif name == "close": l, menu = SO.close(l, menu)
            why = ""
        except SO.Bad as e: why = str(e)
        out.append({"why": why, "orders": json.loads(json.dumps(l)), "menu": json.loads(json.dumps(menu)), "bring": SO.to_bring(l)})
    return out


CASES = [
    [["order", "a", "t1", "A1", {"popcorn": 2, "water": 1}, "online", T], ["step", "a", "making"], ["paid", "a", 699], ["paid", "a", 700], ["paid", "a", 700], ["step", "a", "making"], ["step", "a", "given"], ["step", "a", "back"]],
    [["order", "a", "t1", "A1", {"popcorn": 3}, "cash", T + 5], ["order", "b", "t2", "A2", {"popcorn": 2}, "cash", T + 1], ["order", "b", "t2", "A2", {"popcorn": 1}, "cash", T + 1], ["moved", "t1", "C7"], ["step", "a", "back"], ["step", "b", "given"], ["moved", "t2", "C8"], ["order", "c", "t2", "C8", {"popcorn": 3}, "cash", T + 9]],
    [["order", "a", "t1", "A1", {"water": 2}, "online", T], ["order", "b", "t1", "A1", {"water": 1}, "online", T + 1], ["paid", "b", 100], ["order", "c", "t1", "A1", {"leaflet": 1}, "online", T + 2], ["close"], ["paid", "a", 200], ["close"]],
    [["order", "a", "t1", "A1", {}, "cash", T], ["order", "a", "t1", "A1", {"water": 0}, "cash", T], ["order", "a", "t1", "A1", {"water": 21}, "cash", T], ["order", "a", "t1", "A1", {"tea": 1}, "cash", T], ["order", "a", "t1", "", {"water": 1}, "cash", T], ["order", "a", "t1", "A1", {"water": 1}, "card", T], ["order", "a", "t1", "A1", {"water": 1}, "cash", END - 900], ["order", "a", "t1", "A1", {"water": 1}, "cash", END - 901]],
]


def build(): return {"$comment": "Made by tools/seat_orders_vectors.py from core/seat_orders.py; ts/test/seatorder.test.ts holds ts/src/seatorder.ts against it.", "menu": MENU, "end": END, "cases": [{"steps": c, "out": run(c)} for c in CASES]}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, indent=1, sort_keys=True) + "\n"
    if "--check" in sys.argv:
        ok = os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text
        print("ok" if ok else "out of date (run python3 tools/seat_orders_vectors.py)"); sys.exit(0 if ok else 1)
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT)
