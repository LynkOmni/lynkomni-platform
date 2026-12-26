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
    return {"$comment": "Made by tools/layout_door_vectors.py from services/layout_door.py; ts/test/layoutcloud.test.ts plays the page's side.", "say": say}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, indent=1, sort_keys=True) + "\n"
    if "--check" in sys.argv:
        ok = os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text
        print("ok" if ok else "out of date (run python3 tools/layout_door_vectors.py)"); sys.exit(0 if ok else 1)
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT)
