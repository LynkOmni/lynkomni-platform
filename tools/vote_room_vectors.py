#!/usr/bin/env python3
"""Shared cases for voting in a room, on paper and in a meeting: core/vote_room.py is the reference, ts/src/voteroom.ts must agree.
  python3 tools/vote_room_vectors.py          writes contract/vectors/vote-room.v1.json
  python3 tools/vote_room_vectors.py --check  fails when it is out of date"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import vote_crypto as V, vote_room as Z  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "vote-room.v1.json")


def build():
    q = lambda **k: {"id": "main", "method": "plurality", "candidates": ["Ama", "Ben", "Cy"], **k}
    ballots = [[qs, a, Z.ballot_problem(qs, a)] for qs, a in (([q()], [[1, 0, 0]]), ([q()], [[0, 0, 0]]), ([q(blank=True)], [[0, 0, 0]]), ([q()], [[1, 1, 0]]), ([q()], [[1, 0]]), ([q()], []), ([q(written=1)], [[0, 0, 0, 1]]),
               ([q(method="irv")], [[1, 2, 0]]), ([q(method="irv")], [[1, 3, 0]]), ([q(method="irv")], [[2, 2, 0]]), ([q(method="quadratic")], [[3, 0, 0]]), ([q(method="quadratic")], [[3, 1, 0]]), ([q(method="approval", least=1, most=2)], [[1, 1, 1]]), ([q(method="cumulative", points=4)], [[3, 1, 0]]), ([q(), {**q(method="yes_no"), "id": "q2"}], [[1, 0, 0], [0, 1, 0]]))]
    a = {"answers": [[1, 0, 0]], "names": [["Nia "]], "comment": "Good  room"}; b = {"answers": [[1, 0, 0]], "names": [["nia"]], "comment": "good room"}; c = {"answers": [[0, 1, 0]], "names": [[""]], "comment": ""}
    piles = [[x, y, Z.pile_differs(x, y)] for x, y in (([a, c, None], [b, c, None]), ([a, c], [c, a]), ([a], [a, c]), ([None], [c]), ([], []))]
    D = 86400; votes = [{"id": "a", "title": "", "state": "open", "opens": 0, "closes": 10 * D, "listed": True}, {"id": "b", "title": "", "state": "open", "opens": 0, "closes": 5 * D, "listed": True}, {"id": "c", "title": "", "state": "ready", "opens": 9 * D, "closes": 12 * D, "listed": True},
            {"id": "d", "title": "", "state": "certified", "opens": 0, "closes": D, "listed": True, "shown": True}, {"id": "e", "title": "", "state": "certified", "opens": 0, "closes": D, "listed": True, "shown": False}, {"id": "f", "title": "", "state": "open", "opens": 0, "closes": 10 * D}, {"id": "g", "title": "", "state": "certified", "opens": 0, "closes": 2 * D, "listed": True, "shown": True}, {"id": "h", "title": "", "state": "closed", "opens": 0, "closes": 2 * D, "listed": True}]
    rules = [[r, Z.paper_problem(r)] for r in (q(), q(weights=True), q(method="weighted"), q(only=["North"]), q(more=[{"id": "q2", "method": "yes_no", "candidates": ["Yes", "No"], "only": ["South"]}]))]
    return {"codes": [[t, Z.tidy_code(t)] for t in ("k7 q2-m9", "0O1I", "abc234")], "show": [["K7Q2M9", Z.show_code("K7Q2M9")]], "new": {"seed": "room", "code": Z.new_code(V.seeded_rng("room"))},
            "room": [[x, Z.room_problem(*x)] for x in (["open", ["online_link", "supervised"], "open"], ["open", ["online_link"], "open"], ["closed", ["supervised"], "closed"], ["open", ["supervised"], "soon"], ["open", ["supervised"], "early"])],
            "let_in": [[x, Z.let_in_problem(*x)] for x in ([False, False], [True, False], [True, True], ["paper", True], ["proxy", False])], "wait": [[x, Z.wait_left(*x)] for x in ([0, 0, 10], [4, 100, 101], [5, 100, 101], [5, 100, 200], [10, 100, 101], [6, 100, 101])],
            "paper": rules, "to_paper": [[x, Z.to_paper_problem(*x, False)] for x in ([False, "open"], [True, "open"], ["paper", "open"], [False, "closed"], ["proxy", "roll_ready"])], "ballots": ballots, "pile": [[x, Z.pile_problem(*x)] for x in ([5, 0, 0], [5, 0, 5], [5, 1, 5], [500, 0, 201])], "differs": piles,
            "meeting": [[x, Z.meeting_problem(x)] for x in (1, 2, 240, 241)], "home": {"now": 4 * D, "votes": votes, "rows": Z.home_rows(votes, 4 * D)}}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        if not os.path.exists(OUT) or open(OUT, encoding="utf-8").read() != text: sys.exit("out of date: run python3 tools/vote_room_vectors.py")
    else:
        with open(OUT, "w", encoding="utf-8") as f: f.write(text)
        print("wrote contract/vectors/vote-room.v1.json")
