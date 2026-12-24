#!/usr/bin/env python3
"""Shared cases for the voter's side of LynkVote: core/vote_voter.py is the reference, ts/src/votevoter.ts must agree.
  python3 tools/vote_voter_vectors.py          writes contract/vectors/vote-voter.v1.json
  python3 tools/vote_voter_vectors.py --check  fails when it is out of date"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import vote_crypto as V, vote_voter as R  # noqa: E402
from tools.vote_vectors import hx  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "vote-voter.v1.json")


def build():
    looks = []
    for ballot, marks, kw in [("choose", [1], {}), ("choose", [], {}), ("choose", [], {"blank": True}), ("choose", [0, 1], {}), ("choose", [3], {}), ("choose", [1, 1], {}), ("approve", [0, 2], {}), ("approve", [], {}),
                              ("rank", [2, 0, 1], {}), ("rank", [1], {}), ("rank", [1, 1], {}), ("rank", [], {}), ("points", {0: 2, 2: 1}, {}), ("points", {0: 2}, {}), ("points", {0: 4}, {}), ("points", {0: 60, 1: 40}, {"points": 100}),
                              ("scores", {0: 5, 1: 0, 2: 3}, {}), ("scores", {0: 5}, {}), ("scores", {}, {}), ("scores", {0: 6}, {}), ("grades", {0: 6, 1: 1, 2: 1}, {"top": 6}), ("credits", {0: 3}, {}), ("credits", {0: 4}, {}), ("scores", {0: -1}, {})]:
        looks.append({"ballot": ballot, "marks": marks if isinstance(marks, list) else {str(k): v for k, v in marks.items()}, "rules": kw, "expect": R.look(ballot, 3, marks, **kw)})
    names = ["Amina", "Bruno", "Chloé", "Dina"]
    orders = [{"seed": s, "expect": R.order(names, s)} for s in ("a", "b", "c")]
    windows = [{"a": [o, c, n, e, g, mine], "expect": R.window(o, c, n, e, g, mine)} for o, c, n, e, g, mine in [(10, 20, 9, None, [], None), (10, 20, 10, None, [], None), (10, 20, 20, None, [], None), (10, 20, 5, 4, [], None), (10, 20, 5, 4, ["north"], "south"), (10, 20, 5, 4, ["north"], "north"), (None, None, 1, None, [], None)]]
    rng, vid = V.seeded_rng("voter-vector"), "vote-1"; parts = [V.trustee_part(i, 2, rng, vid) for i in (1, 2, 3)]; h = V.joint_key([p["public"] for p in parts]); con = {"id": "main", "options": 3, "values": [0, 1], "totals": [0, 1]}
    b = R.locked_with("seed-1", h, vid, [con, {**con, "id": "two"}], [[0, 1, 0], [0, 0, 0]]); pub = V.public_ballot(b); two = [con, {**con, "id": "two"}]
    sheet = R.make_sheet(h, vid, con, "S-1", V.seeded_rng("sheet"))
    groups = [{"counts": c, "expect": R.groups_shown(c)} for c in ({"a": 9, "b": 5}, {"a": 9, "b": 4}, {"a": 9, "b": 4, "c": 6}, {"a": 9, "b": 4, "c": 3}, {"a": 4}, {"a": 9, "b": 0})]
    return {"looks": looks, "names": names, "orders": orders, "windows": windows, "key": format(h, "x"), "vote_id": vid, "contests": two, "seed": "seed-1", "print": R.ballot_print(pub), "first": hx(pub[0]["cts"]), "ballot": hx([{"contest": c["contest"], "cts": c["cts"]} for c in pub]),
            "read": R.read_test("seed-1", h, vid, two, pub), "sheet": {"seed": "sheet", "id": "S-1", "paper": sheet["paper"], "prints": [r["print"] for r in sheet["rows"]], "sealed": [r["sealed"] for r in sheet["rows"]]},
            "groups": groups, "talk": R.equal_space({"for": ["1", "2", "3", "4"], "against": ["5", "6"]}, 7), "shares": [[c, t, R.share_bp(c, t)] for c, t in ((1, 3), (2, 3), (0, 0), (1, 2), (5, 5), (1, 8))]}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        if not os.path.exists(OUT) or open(OUT, encoding="utf-8").read() != text: sys.exit("out of date: contract/vectors/vote-voter.v1.json - run python3 tools/vote_voter_vectors.py")
    else: open(OUT, "w", encoding="utf-8").write(text); print("wrote contract/vectors/vote-voter.v1.json")
