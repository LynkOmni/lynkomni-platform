"""Two desks and two travellers of a coach company against the cloud (services/lines.py): plays ts/test/lineplay.ts on the real services and writes every question and answer to
contract/vectors/lines-play.v1.json. Needs the compiled TypeScript (cd ts && npx tsc -p .). Run after a change to either; --check plays the written questions again."""
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import lines as S  # noqa: E402
from services.platform import Platform  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "lines-play.v1.json")
M, M2, T = "0192f0c1-0000-4000-8000-000000000003", "0192f0c1-0000-4000-8000-000000000004", 1796720400                             # Tuesday 8 December 2026, 09:00 UTC


def cloud(use):
    """The real services with one hotel in them, and names that are the same each time."""
    was_mode, was = os.environ.get("LYNK_MODE"), (S.uuid4, S.uuid7); os.environ["LYNK_MODE"] = "sandbox"; n = {"i": 0, "c": 0}
    def new(kind):
        def f(): n["i"] += 1; return f"0192f0c1-0000-{kind}000-8000-{n['i']:012d}"
        return f
    def code(): n["c"] += 1; return f"CLOUD{n['c']:05d}"
    S.uuid4, S.uuid7 = new(4), new(7)
    try:
        p = Platform(); p.business.create(M, "Volta Coaches", "shop", "RW", "RWF", now=T); p.lines.code = code; p.account.identity_confirmed = lambda who: who in (M, M2)
        p.business.create(M2, "Akagera Boats", "shop", "RW", "RWF", now=T); p.shared.set_role(M2, "bea", "manager", M2)
        for who, role in (("max", "manager"), ("dee", "staff")): p.shared.set_role(M, who, role, M)
        def ask(who, m, op, a, t): return getattr(p.lines, op)(a["order"], a["amount"], a["ref"], t) if op in ("paid", "refunded") else p.lines.call(who, m, op, a, t)
        return use(p, {"business": M, "other": M2, "t": T, "people": [{"id": M, "role": "owner"}, {"id": "max", "role": "manager"}, {"id": "dee", "role": "desk"}]}, lambda *q: json.loads(json.dumps(ask(*json.loads(json.dumps(q))))))
    finally:
        S.uuid4, S.uuid7 = was
        if was_mode is None: os.environ.pop("LYNK_MODE")
        else: os.environ["LYNK_MODE"] = was_mode


def build(p, setup, ask):
    say = lambda x: (node.stdin.write(json.dumps(x) + "\n"), node.stdin.flush()); steps = []
    node = subprocess.Popen(["node", os.path.join(ROOT, "tools", "lines_play.mjs")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True); say(setup)
    for line in node.stdout:
        if line.strip() == "done": break
        q = json.loads(line); out = ask(*q); steps.append({"q": q, "out": out}); say(out)
    if node.wait(): sys.exit("the desks did not finish their day")
    return {"setup": setup, "steps": steps}


def check(p, setup, ask):
    v = json.load(open(OUT, encoding="utf-8")); return v["setup"] == setup and all({**ask(*s["q"]), "pay": 0} == {**s["out"], "pay": 0} for s in v["steps"])                 # the code of a pay page is new each time


if __name__ == "__main__":
    if "--check" in sys.argv: sys.exit(0 if cloud(check) else "contract/vectors/lines-play.v1.json is not what tools/lines_play_vectors.py makes")
    v = cloud(build); open(OUT, "w", encoding="utf-8").write(json.dumps(v, ensure_ascii=False, separators=(",", ":")) + "\n"); print("wrote", OUT, len(v["steps"]))
