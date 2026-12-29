"""Two desks and two customers of a taxi business against the cloud (services/rides.py): plays ts/test/cabplay.ts on the real services and writes every question and answer to
contract/vectors/cabs-play.v1.json. Needs the compiled TypeScript (cd ts && npx tsc -p .). Run after a change to either; --check plays the written questions again."""
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import live_desk as S  # noqa: E402
from services import rides as Q  # noqa: E402
from services.platform import Platform  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "cabs-play.v1.json")
M, T = "0192f0c1-0000-4000-8000-000000000005", 1796720400                             # Tuesday 8 December 2026, 09:00 UTC


def cloud(use):
    """The real services with one taxi business in them, and names that are the same each time."""
    was_mode, was = os.environ.get("LYNK_MODE"), (Q.uuid4, S.uuid7, Q.new_link); os.environ["LYNK_MODE"] = "sandbox"; n = {"i": 0}
    def new(kind):
        def f(): n["i"] += 1; return f"0192f0c1-0000-{kind}000-8000-{n['i']:012d}"
        return f
    Q.uuid4, S.uuid7, Q.new_link = new(4), new(7), new(9)
    try:
        p = Platform(); p.business.create(M, "Neighbour Taxi", "shop", "RW", "RWF", now=T); p.account.identity_confirmed = lambda who: who == M; p.bookings.code = lambda: "4711"
        for who, role in (("max", "manager"), ("dee", "staff")): p.shared.set_role(M, who, role, M)
        def ask(who, m, op, a, t): return getattr(p.rides, op)(a["order"], a["amount"], a["ref"], t) if op in ("paid", "refunded") else p.rides.call(who, m, op, a, t)
        return use(p, {"business": M, "t": T, "people": [{"id": M, "role": "owner"}, {"id": "max", "role": "manager"}, {"id": "dee", "role": "desk"}]}, lambda *q: json.loads(json.dumps(ask(*json.loads(json.dumps(q))))))
    finally:
        Q.uuid4, S.uuid7, Q.new_link = was
        if was_mode is None: os.environ.pop("LYNK_MODE")
        else: os.environ["LYNK_MODE"] = was_mode


def build(p, setup, ask):
    say = lambda x: (node.stdin.write(json.dumps(x) + "\n"), node.stdin.flush()); steps = []
    node = subprocess.Popen(["node", os.path.join(ROOT, "tools", "cabs_play.mjs")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True); say(setup)
    for line in node.stdout:
        if line.strip() == "done": break
        q = json.loads(line); out = ask(*q); steps.append({"q": q, "out": out}); say(out)
    if node.wait(): sys.exit("the desks did not finish their day")
    return {"setup": setup, "steps": steps}


def same(x): return {**x, "pay": 0}


def check(p, setup, ask):
    v = json.load(open(OUT, encoding="utf-8")); return v["setup"] == setup and all(same(ask(*s["q"])) == same(s["out"]) for s in v["steps"])                 # the code of a pay page is new each time


if __name__ == "__main__":
    if "--check" in sys.argv: sys.exit(0 if cloud(check) else "contract/vectors/cabs-play.v1.json is not what tools/cabs_play_vectors.py makes")
    v = cloud(build); open(OUT, "w", encoding="utf-8").write(json.dumps(v, ensure_ascii=False, separators=(",", ":")) + "\n"); print("wrote", OUT, len(v["steps"]))
