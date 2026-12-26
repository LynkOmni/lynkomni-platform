"""One conversation between LynkLayout's page and the real door (services/layout_door.py), written to contract/vectors/layout-door.v1.json: what the page asks and what the cloud
answers. ts/test/layoutcloud.test.ts plays the page's side and must ask exactly this. Run after a change to either; --check only compares."""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
os.environ.setdefault("LYNK_MODE", "sandbox")
from tools.layouts_vectors import BOOKS  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "layout-door.v1.json")
NOW, D, M = 1769817600, 86400, "m1"


def build():
    from services.platform import Platform
    p = Platform(); p.shared.set_role(M, "own", "owner", "x"); p.shared.set_role(M, "man", "manager", "own")
    hall = {**BOOKS[0], "guests": [], "at_table": {}}; party = {**BOOKS[4], "name": "Party", "guests": [{"id": "g1", "name": "Ama", "group": "", "need": ""}], "at_table": {"g1": "p3"}}
    say = []

    def ask(op, a, t, who="own"):
        a = json.loads(json.dumps(a)); say.append({"who": who, "now": t, "op": op, "a": a, "r": p.layout_door.call(who, M, op, a, t)}); return say[-1]["r"]

    ask("list", {}, NOW); ask("save", {"book": hall, "folder": "", "at": NOW, "key": "k1"}, NOW); ask("save", {"book": party, "folder": "", "at": NOW, "key": "k2"}, NOW); ask("list", {}, NOW)
    # without a connection: the hall is changed twice, the party is put in a folder and deleted; all of it goes a day later, the newest save once
    late = {**hall, "answers": {"n": 12}}; ask("save", {"book": late, "folder": "", "at": NOW + 20, "key": "k1", "id": "L1"}, NOW + D); ask("file", {"folder": "Family", "id": "L2"}, NOW + D); ask("drop", {"id": "L2"}, NOW + D); ask("list", {}, NOW + D)
    ask("restore", {"id": "L2"}, NOW + D); ask("list", {}, NOW + D); ask("open", {"id": "L2"}, NOW + D)
    # No Deletion: asked by a manager it is refused; by the owner it waits for the partner's answer, which no page can give
    ask("forever", {"yearly": True}, NOW + D, "man"); ask("forever", {"yearly": True}, NOW + D); ask("list", {}, NOW + D); p.saved_layouts.paid(M, True, NOW + D); ask("list", {}, NOW + D); ask("paid", {"ok": True}, NOW + D)
    return {"$comment": "Made by tools/layout_door_vectors.py from services/layout_door.py; ts/test/layoutcloud.test.ts plays the page's side.", "say": say, **order(p)}


def order(p):
    """A host asks who can do it, sends one order to two sellers, pays what they agreed to, and cancels one part in time. The partner's answers come beside the page, never through it."""
    H, S, O, n = p.layout_orders, p.supply, p.layout_door, iter(range(1, 99)); O.ref = lambda: f"o{next(n)}"; O.name = {"hall": "Lakeside Hall", "hire": "Bright Party Hire", "hire2": "City Event Things"}.get; day = NOW // D + 60; t = NOW; say = []
    for m in ("hall", "hire", "hire2"): p.shared.set_role(m, "o", "owner", "x")
    H.hall("hall", "o", "a", {"most": 260, "w": 3000, "h": 2600, "price": 100000, "free_days": 30, "keep_bp": 3000, "metres": 3200, "stars": 48})
    for m, price in (("hire", 300), ("hire2", 280)): S.put(m, "o", {"id": "chair", "item": "chair", "name": "Chair", "have": 200, "price": price, "gap": 1}, t)
    S.put("hire", "o", {"id": "round", "item": "round_table", "name": "Table", "have": 30, "price": 1000, "size": 8, "gap": 0}, t)

    def ask(op, a, who="ama", m="ama"): a = json.loads(json.dumps(a)); say.append({"who": who, "now": t, "op": op, "a": a, "r": json.loads(json.dumps(O.call(who, m, op, a, t)))}); return say[-1]["r"]

    sold, ask_as = [], lambda op, a: {"op": op, "a": a, "r": json.loads(json.dumps(O.call("o", "hire", op, a, t)))}
    look = {"day": day, "need": {"people": 32, "w": 1200, "h": 900}, "needs": [{"item": "round_table", "size": 8, "n": 4}, {"item": "chair", "size": 0, "n": 32}], "people": {}, "quarters": 20, "cur": "USD"}; l = ask("offers", look)["offers"]
    ask("make", {"key": "k1", "day": day, "need": look["need"], "area": "Lakeside", "cur": "USD", "parts": {"hall": {**l["hall"][0]["part"], "pay": "online"}, "hire": {**l["hire"][0]["part"], "pay": "cash"}}}); ask("send", {"ref": "o1"}); ask("see", {"ref": "o1"})
    x = O.call("o", "hall", "asked", {}, t)["asked"][0]; O.call("o", "hall", "reply", {"ref": x["ref"], "share": x["terms"]["share"], "yes": True}, t)
    sold.append(ask_as("asked", {})); x = sold[-1]["r"]["asked"][0]; sold.append(ask_as("reply", {"ref": x["ref"], "share": x["terms"]["share"], "yes": True})); sold.append(ask_as("asked", {}))
    ask("see", {"ref": "o1"}); ask("plans", {"ref": "o1", "parts": {}}); ask("pay", {"ref": "o1", "seen": 99, "parts": {}, "notice": False}); ask("see", {"ref": "o1"}); ask("pay", {"ref": "o1", "seen": 113600, "parts": {}, "notice": False}); H.paid("o1", "p1", 10000, t); ask("see", {"ref": "o1"})
    ask("cancel", {"ref": "o1", "part": "hire"}); ask("see", {"ref": "o1"}); return {"order": say, "seller": sold}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, indent=1, sort_keys=True) + "\n"
    if "--check" in sys.argv:
        ok = os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text
        print("ok" if ok else "out of date (run python3 tools/layout_door_vectors.py)"); sys.exit(0 if ok else 1)
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT)
