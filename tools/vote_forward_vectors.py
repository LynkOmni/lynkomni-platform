#!/usr/bin/env python3
"""Shared cases for putting people forward before a vote: core/vote_forward.py is the reference, ts/src/voteforward.ts must agree.
  python3 tools/vote_forward_vectors.py          writes contract/vectors/vote-forward.v1.json
  python3 tools/vote_forward_vectors.py --check  fails when it is out of date"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import vote_forward as W  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "vote-forward.v1.json")
PLAN = {"starts": 100, "ends": 200, "answer_by": 250, "asks_for": ["main", "q2"], "each": 2, "needs": 2, "own": True, "asks": ["about", "photo"]}
ROLL = [["M1", "Ama Keza"], ["M2", "Ben Uwase"], ["M3", "Ben  uwase"], ["m-4", "Chloé"], ["M5", "ÉLODIE"]]


def build():
    plans = [[kw, W.settings_problem({**PLAN, **kw}, ["main", "q2", "q3"], 300)] for kw in ({}, {"asks_for": []}, {"asks_for": ["q9"]}, {"ends": 100}, {"answer_by": 199}, {"answer_by": 200}, {"answer_by": 300}, {"each": 0}, {"each": 11}, {"needs": 21}, {"asks": ["age"]})]
    finds = [[n, r, W.find(ROLL, n, r)] for n, r in (("ama  keza", ""), ("Ben Uwase", ""), ("Ben Uwase", "m3"), ("", " M-4 "), ("Élodie", ""), ("Somebody", ""), ("Ama Keza", "M9"), ("", ""))]
    whens = [[t, W.when(PLAN, t)] for t in (99, 100, 199, 200, 249, 250)]
    stands = [{"supporters": 1}, {"supporters": 2}, {"supporters": 2, "said": "yes"}, {"supporters": 2, "said": "no"}, {"supporters": 2, "said": "yes", "kept": "listed"}, {"supporters": 2, "said": "yes", "kept": "refused"}, {"supporters": 2, "said": "yes", "back": True}]
    states = [[x, over, W.state(x, 2, over)] for x in stands for over in (False, True)]
    puts = [[a, W.put_problem({**PLAN, "own": a[5]}, *a[:5])] for a in ([150, "main", False, 0, False, True], [99, "main", False, 0, False, True], [200, "main", False, 0, False, True], [150, "q3", False, 0, False, True], [150, "main", True, 0, False, False], [150, "main", True, 0, False, True], [150, "main", False, 1, True, True], [150, "main", False, 2, False, True])]
    answers = [[a, W.answer_problem(PLAN, *a)] for a in ([150, "asked", True, {"about": "Hello"}], [250, "yes", True, {}], [250, "yes", False, {}], [150, "gathering", True, {}], [150, "listed", True, {}], [150, "listed", False, {}], [150, "no", True, {}], [150, "asked", True, {"about": "x" * 601}], [150, "asked", True, {"video": "http://a"}], [150, "asked", False, {"about": "x" * 601}])]
    decides = [[a, W.decide_problem(*a)] for a in (["yes", True, ""], ["yes", False, "  no "], ["yes", False, "Not a member"], ["asked", True, ""], ["refused", True, ""], ["listed", False, "x" * 301])]
    people = [{"name": "Chloé", "ref": "m-4", "about": "Words"}, {"name": "ben uwase", "ref": "M3"}, {"name": "Ama  Keza", "ref": "M1", "photo": "data:p"}, {"name": "Ben Uwase", "ref": "M2", "paper": {"name": "Plan", "file": "f"}}]
    return {"plan": PLAN, "roll": ROLL, "plans": plans, "finds": finds, "whens": whens, "states": states, "puts": puts, "answers": answers, "decides": decides, "people": people, "ballot": W.ballot(people), "ready": [[n, s, W.ready([0] * n, s)] for n, s in ((0, 1), (1, 1), (2, 1), (2, 2), (3, 2))]}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        if not os.path.exists(OUT) or open(OUT, encoding="utf-8").read() != text: sys.exit("out of date: run python3 tools/vote_forward_vectors.py")
    else:
        with open(OUT, "w", encoding="utf-8") as f: f.write(text)
        print("wrote contract/vectors/vote-forward.v1.json")
