#!/usr/bin/env python3
"""Shared cases for the organiser's side of LynkVote: core/vote_desk.py is the reference, ts/src/votedesk.ts must agree.
  python3 tools/vote_desk_vectors.py          writes contract/vectors/vote-desk.v1.json
  python3 tools/vote_desk_vectors.py --check  fails when it is out of date"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import vote_desk as D  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "vote-desk.v1.json")
NOW = 1_800_000_000
DAY = 86400


def good(**kw):
    return {"choices": ["Ama", "Bola"], "ballot": "choose", "quorum_bp": 5000, "majority": "simple", "opens": NOW + 14 * DAY, "closes": NOW + 16 * DAY, "ways": ["online_link", "basic_phone_menu"], "trustees": ["Rita", "Sam", "Tom"], "threshold": 2, "maker": "Uma", "giver": "Vic", "tested": True, **kw}


def roll(n, **kw): return [{"ref": f"M{i}", "contact": f"m{i}@example.org", "group": None, "weight": 1, **kw} for i in range(1, n + 1)]


LAW = {"quorum_bp": 5000, "majority": "simple", "notice_days": 14}


def build():
    R = roll(6); cases = [("clean", good(), R, LAW, None), ("no by-laws", good(quorum_bp=None, opens=NOW + 60), R, None, None),
        ("choices", good(choices=["Ama", " ama ", ""]), R, LAW, None), ("one", good(choices=["Ama"]), R, LAW, None), ("shares", good(not_choose=True), [dict(x, weight=i % 2 + 1) for i, x in enumerate(R)], LAW, None), ("several", good(more=[{"choices": ["Yes", "No"]}, {"choices": ["Rita", "rita", "Zoe"]}, {"choices": ["Only"]}], numbers_wrong=1, unequal=2), R, LAW, None), ("only", good(only=[4, 1]), R, LAW, None), ("times", good(closes=NOW + 14 * DAY), R, LAW, None), ("late", good(opens=NOW - 9, closes=NOW - 1), R, None, None),
        ("short", good(opens=NOW + 14 * DAY - 1, closes=NOW + 14 * DAY + 5 * 3600), R, LAW, None), ("no roll", good(), [], LAW, None), ("doubles", good(), R + [{**R[0], "ref": "m1 "}], LAW, None), ("trustees", good(trustees=["Rita", "rita"], threshold=1), R, LAW, None),
        ("conflict", good(trustees=["Ama", "Sam", "Tom"], maker="Uma", giver="uma "), R, LAW, None), ("phones", good(ballot="rank"), R, LAW, None), ("online only", good(ballot="rank", ways=["online_link"], maker="Uma", giver="Uma"), R, LAW, None), ("written", good(written=True), R, LAW, None), ("plan", good(), roll(101), LAW, 100),
        ("weaker", good(quorum_bp=None, majority="simple"), R, {"quorum_bp": 6000, "majority": "two_thirds", "notice_days": 21}, None), ("contacts", good(), R + [{"ref": "M7", "contact": "", "group": "North", "weight": 3}, {"ref": "M8", "contact": None, "group": "North", "weight": 3}], LAW, None),
        ("shares", good(tested=False), [{**x, "weight": w} for x, w in zip(R, (1, 1, 1, 1, 7, 12))], LAW, None)]
    return {"now": NOW, "looks": [{"name": n, "vote": v, "roll": r, "bylaws": b, "plan": p, "found": D.look(v, r, b, NOW, p)} for n, v, r, b, p in cases],
            "later": [{"a": a, "why": D.later(*a)} for a in ([100, 90, "x y z", "a", "b"], [100, 100, "storm", "a", "b"], [100, 200, " ", "a", "b"], [100, 200, "storm", "Ama", "ama "], [100, 200, "storm", "Ama", ""], [100, 200, "storm", "Ama", "Bo"])],
            "tests": [{"totals": t, "right": D.test_right(t)} for t in ([2, 1, 1], [1, 1, 1], [2, 1, 2], [2], [2, 1])]}


def main():
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        if open(OUT, encoding="utf-8").read() != text: sys.exit("contract/vectors/vote-desk.v1.json is out of date: run python3 tools/vote_desk_vectors.py")
        return
    open(OUT, "w", encoding="utf-8").write(text); print("wrote contract/vectors/vote-desk.v1.json")


if __name__ == "__main__":
    main()
