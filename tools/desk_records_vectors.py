"""Two desks of a hotel against the cloud's records (services/desk_records.py): plays ts/test/deskplay.ts on the real services and writes every question and answer to
contract/vectors/desk-records.v1.json. Needs the compiled TypeScript (cd ts && npx tsc -p .). Run after a change to either; --check plays the written questions again."""
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import bookings as S  # noqa: E402
from services.platform import Platform  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "desk-records.v1.json")
M, T = "0192f0c1-0000-4000-8000-000000000002", 1796720400                             # Tuesday 8 December 2026, 09:00 UTC


def cloud(use):
    """The real services with one hotel in them, and names that are the same each time."""
    was_mode, was = os.environ.get("LYNK_MODE"), (S.uuid4, S.uuid7); os.environ["LYNK_MODE"] = "sandbox"; n = {"i": 0, "c": 0}
    def new(kind):
        def f(): n["i"] += 1; return f"0192f0c1-0000-{kind}000-8000-{n['i']:012d}"
        return f
    def code(): n["c"] += 1; return f"CLOUD{n['c']:05d}"
    S.uuid4, S.uuid7 = new(4), new(7)
    try:
        p = Platform(); p.business.create(M, "Hotel", "shop", "FR", "EUR", now=T); p.bookings.code = code
        for who, role in (("max", "manager"), ("dee", "staff")): p.shared.set_role(M, who, role, M)
        def own(op, **a): r = p.bookings.call(M, M, op, a, T); assert r["ok"], (op, r); return r["id"]
        pl = own("place", name="Hotel", zone="Europe/Paris"); rooms = [own("unit", place=pl, name=str(100 + i), kind="room", fits=2) for i in range(3)]; flat = own("unit", place=pl, name="Flat 1", kind="room", fits=4)
        room = own("service", place=pl, name="Room", way="nights", kind="stay", price=10000, currency="EUR", more={"needs": [rooms]}); home = own("service", place=pl, name="Flat", way="nights", kind="stay", price=8000, currency="EUR", more={"needs": [[flat]]})
        def ask(door, who, op, a, t):
            if door == "provider": p.bookings.t = t; return p.desk_records.provider(M, a["app"], a["c"], a["id"], a["ref"])
            return p.bookings.call(who, M, op, a, t) if door == "book" else p.desk_records.call(who, M, op, a, t)
        return use(p, {"business": M, "t": T, "people": [{"id": M, "role": "owner"}, {"id": "max", "role": "manager"}, {"id": "dee", "role": "desk"}], "place": pl, "rooms": rooms, "room": room, "flat": home}, lambda *q: json.loads(json.dumps(ask(*json.loads(json.dumps(q))))))
    finally:
        S.uuid4, S.uuid7 = was
        if was_mode is None: os.environ.pop("LYNK_MODE")
        else: os.environ["LYNK_MODE"] = was_mode


def build(p, setup, ask):
    say = lambda x: (node.stdin.write(json.dumps(x) + "\n"), node.stdin.flush()); steps = []
    node = subprocess.Popen(["node", os.path.join(ROOT, "tools", "desk_records_play.mjs")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True); say(setup)
    for line in node.stdout:
        if line.strip() == "done": break
        q = json.loads(line); out = ask(*q); steps.append({"q": q, "out": out}); say(out)
    if node.wait(): sys.exit("the desks did not finish their day")
    return {"setup": setup, "steps": steps}


def check(p, setup, ask):
    v = json.load(open(OUT, encoding="utf-8")); return v["setup"] == setup and all(ask(*s["q"]) == s["out"] for s in v["steps"])


if __name__ == "__main__":
    if "--check" in sys.argv: sys.exit(0 if cloud(check) else "contract/vectors/desk-records.v1.json is not what tools/desk_records_vectors.py makes")
    v = cloud(build); open(OUT, "w", encoding="utf-8").write(json.dumps(v, ensure_ascii=False, separators=(",", ":")) + "\n"); print("wrote", OUT, len(v["steps"]))
