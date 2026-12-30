#!/usr/bin/env python3
"""Shared cases for the voter's side of LynkVote: core/vote_voter.py is the reference, ts/src/votevoter.ts must agree.
  python3 tools/vote_voter_vectors.py          writes contract/vectors/vote-voter.v1.json
  python3 tools/vote_voter_vectors.py --check  fails when it is out of date"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import vote_crypto as V, vote_voter as R  # noqa: E402
from core import vote_ballot as BL  # noqa: E402
from tools.vote_vectors import hx  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "vote-voter.v1.json")
HOST = os.path.join(ROOT, "ts", "src", "votehost.generated.ts")


def ballots():
    """core/vote_ballot.py and ts/src/voteballot.ts: contests, how many may be chosen, and what stands beside the names."""
    names = ["Ama", "bola", "Chidi"]; q = lambda method, **k: {"method": method, "candidates": names, **k}
    nums = [q(m, least=a, most=b) for m in ("approval", "stv", "plurality") for a, b in ((None, None), (1, 2), (2, 2), (3, 2), (0, 1), (None, 4), (2, None))]
    cons = [q("plurality"), q("plurality", blank=True), q("approval"), q("approval", least=2, most=2), q("approval", least=2, blank=True), q("irv"), q("irv", most=2), q("irv", least=2, most=3, blank=True), q("score"), q("score", top=3), q("cumulative", points=5), q("majority_judgment"), q("quadratic")]
    two = [{"candidates": names}, {"candidates": names[:2]}]
    shows = [[{"papers": [{"name": "By-laws", "file": "f"}]}, {"title": "Fee", "papers": [{"name": "a", "file": "f"}] * 4 + [{"name": " ", "file": "f"}]}], [{}, {"title": "Fee"}], [{}, {}], [{}], [{"words": "x" * 1501, "order": "loud"}, {"title": "Fee", "names": [{}, {}, {}]}], [{"names": [{"about": "Baker", "photo": "a"}, {"about": "Farmer"}]}, {"title": "Fee", "note": " "}], [{"names": [{"about": "é" * 601, "video": "http://x.example"}, {"video": "https://video.example/ama", "paper": {"name": "p" * 121, "file": "f"}}]}, {"title": "Fee"}]]
    return {"numbers": [{"q": x, "why": BL.number_problem(x)} for x in nums], "contests": [{"q": x, "expect": BL.contest(x, "q2")} for x in cons], "many": [{"q": x, "n": n, "expect": BL.too_few_or_many(x, n)} for x in (q("approval"), q("approval", least=2), q("approval", most=1, blank=True)) for n in (0, 1, 2)],
            "two": two, "shows": [{"show": x, "problems": BL.show_problems(x, two), "unequal": BL.unequal(x, two)} for x in shows], "standing": [{"way": w, "expect": BL.standing(names, w, "a", R.order)} for w in (None, "each", "alphabet", "fixed")], "names": names, "only": [[o, g, [q["id"] for q in BL.asked([{"id": "main", "only": o[0]}, {"id": "q2", "only": o[1]}], g)], list(BL.only_problem([{"id": "main", "only": o[0]}, {"id": "q2", "only": o[1]}], ["North"] * 6 + ["south "] * 3 + [None]))] for o in ([None, None], [None, ["North"]], [["North"], ["South"]], [["north"], []]) for g in ("NORTH", " South", "", None)], "seated": [[p, n, BL.seated(p, n)] for p, n in ((["Ama  K", " ", "Ben"], 5), (["A", "B", "C"], 2), (["A"], 0), ([], 2))], "people": [[n, BL.show_problems([{"names": [{"people": ["x" * k] * m}]}], [{"candidates": ["L"]}])] for n, k, m in (("fine", 120, 50), ("long", 121, 1), ("many", 3, 51))]}


def build():
    looks = []
    for ballot, marks, kw in [("choose", [1], {}), ("choose", [], {}), ("choose", [], {"blank": True}), ("choose", [0, 1], {}), ("choose", [3], {}), ("choose", [1, 1], {}), ("approve", [0, 2], {}), ("approve", [], {}),
                              ("rank", [2, 0, 1], {}), ("rank", [1], {}), ("rank", [1, 1], {}), ("rank", [], {}), ("points", {0: 2, 2: 1}, {}), ("points", {0: 2}, {}), ("points", {0: 4}, {}), ("points", {0: 60, 1: 40}, {"points": 100}),
                              ("scores", {0: 5, 1: 0, 2: 3}, {}), ("scores", {0: 5}, {}), ("scores", {}, {}), ("scores", {0: 6}, {}), ("grades", {0: 6, 1: 1, 2: 1}, {"top": 6}), ("credits", {0: 3}, {}), ("credits", {0: 4}, {}), ("credits", {0: 2, 1: 2, 2: 1}, {}), ("credits", {0: 2, 1: 2, 2: 2}, {}), ("credits", {0: 3, 1: 1}, {}), ("scores", {0: -1}, {}), ("approve", [0], {"least": 2, "most": 2}), ("approve", [0, 1], {"least": 2, "most": 2}), ("approve", [0, 1, 2], {"most": 2}), ("approve", [], {"least": 1}), ("approve", [], {"least": 1, "blank": True}), ("rank", [2], {"least": 2}), ("rank", [2, 1], {"least": 2, "most": 2})]:
        looks.append({"ballot": ballot, "marks": marks if isinstance(marks, list) else {str(k): v for k, v in marks.items()}, "rules": kw, "expect": R.look(ballot, 3, marks, **kw)})
    names = ["Amina", "Bruno", "Chloé", "Dina"]
    orders = [{"seed": s, "expect": R.order(names, s)} for s in ("a", "b", "c")]
    windows = [{"a": [o, c, n, e, g, mine], "expect": R.window(o, c, n, e, g, mine)} for o, c, n, e, g, mine in [(10, 20, 9, None, [], None), (10, 20, 10, None, [], None), (10, 20, 20, None, [], None), (10, 20, 5, 4, [], None), (10, 20, 5, 4, ["north"], "south"), (10, 20, 5, 4, ["north"], "north"), (None, None, 1, None, [], None)]]
    rng, vid = V.seeded_rng("voter-vector"), "vote-1"; parts = [V.trustee_part(i, 2, rng, vid) for i in (1, 2, 3)]; h = V.joint_key([p["public"] for p in parts]); con = {"id": "main", "options": 3, "values": [0, 1], "totals": [0, 1]}
    b = R.locked_with("seed-1", h, vid, [con, {**con, "id": "two"}], [[0, 1, 0], [0, 0, 0]]); pub = V.public_ballot(b); two = [con, {**con, "id": "two"}]
    sheet = R.make_sheet(h, vid, con, "S-1", V.seeded_rng("sheet"))
    groups = [{"counts": c, "expect": R.groups_shown(c)} for c in ({"a": 9, "b": 5}, {"a": 9, "b": 4}, {"a": 9, "b": 4, "c": 6}, {"a": 9, "b": 4, "c": 3}, {"a": 4}, {"a": 9, "b": 0})]
    return {"ballots": ballots(), "looks": looks, "names": names, "orders": orders, "windows": windows, "key": format(h, "x"), "vote_id": vid, "contests": two, "seed": "seed-1", "print": R.ballot_print(pub), "first": hx(pub[0]["cts"]), "ballot": hx([{"contest": c["contest"], "cts": c["cts"]} for c in pub]),
            "read": R.read_test("seed-1", h, vid, two, pub), "sheet": {"seed": "sheet", "id": "S-1", "paper": sheet["paper"], "prints": [r["print"] for r in sheet["rows"]], "sealed": [r["sealed"] for r in sheet["rows"]]},
            "groups": groups, "talk": R.equal_space({"for": ["1", "2", "3", "4"], "against": ["5", "6"]}, 7), "shares": [[c, t, R.share_bp(c, t)] for c, t in ((1, 3), (2, 3), (0, 0), (1, 2), (5, 5), (1, 8))]}


def host_ts():
    a = {k: v for k, v in R.RULES["address"].items() if k != "rule"}
    return "// Generated by tools/vote_voter_vectors.py from catalog/vote.v1.json voter.address. Do not edit by hand.\n" + f"export const VOTE_HOST = {json.dumps(a, sort_keys=True)} as const;\nexport const VOTE_ASK = {json.dumps(R.RULES['helper']['topics'])} as const;\n"


if __name__ == "__main__":
    files = {OUT: json.dumps(build(), ensure_ascii=False, indent=1) + "\n", HOST: host_ts()}
    if "--check" in sys.argv:
        late = [os.path.relpath(p, ROOT) for p, t in files.items() if not os.path.exists(p) or open(p, encoding="utf-8").read() != t]
        if late: sys.exit(f"out of date: {', '.join(late)} - run python3 tools/vote_voter_vectors.py")
    else:
        for p, t in files.items():
            with open(p, "w", encoding="utf-8") as f: f.write(t)
        print("wrote contract/vectors/vote-voter.v1.json and ts/src/votehost.generated.ts")
