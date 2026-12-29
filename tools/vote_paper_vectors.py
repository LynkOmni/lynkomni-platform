#!/usr/bin/env python3
"""Shared cases for paper ballots: core/vote_paper.py is the reference, ts/src/votepaper.ts must agree.
  python3 tools/vote_paper_vectors.py          writes contract/vectors/vote-paper.v1.json
  python3 tools/vote_paper_vectors.py --check  fails when it is out of date"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import vote_paper as P  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "vote-paper.v1.json")


def build():
    reads = [{"a": [b, 3, m if isinstance(m, list) else {str(k): v for k, v in m.items()}, sure], "blank": blank, "expect": P.read(b, 3, m, sure, blank=blank)} for b, m, sure, blank in (
        ("choose", [1], 99, False), ("choose", [1], 95, False), ("choose", [1], 94, False), ("choose", [], 99, True), ("choose", [], 99, False), ("choose", [0, 1], 99, True), ("approve", [0, 2], 97, False), ("rank", [2, 0], 95, False), ("rank", [1, 1], 99, False),
        ("points", {0: 2}, 99, False), ("points", {0: 2, 1: 1}, 99, False), ("scores", {0: 5, 2: 3}, 99, False), ("scores", {0: 6}, 99, False), ("choose", [1], 101, False))]
    say = lambda w, v=None, a=None: {"who": w, "values": v, "aside": a}
    settles = [{"says": x, "expect": P.settle(x)} for x in ([], [say("a", [1, 0])], [say("a", [1, 0]), say("b", [1, 0])], [say("a", [1, 0]), say("a", [1, 0])], [say("a", [1, 0]), say("b", a="unclear")],
                                                            [say("a", [1, 0]), say("b", a="unclear"), say("c", a="unclear")], [say("a", [1, 0]), say("b", a="torn"), say("c", [0, 1])])]
    draws = [{"seed": s, "papers": n, "expect": P.draw(s, [f"N|{i}" for i in range(1, n + 1)])} for s, n in (("47182931", 3), ("47182931", 40), ("47182932", 40), ("1", 600))]
    return {"reads": reads, "settles": settles, "figures": [{"a": a, "expect": P.figures(*a)} for a in ((4, 0, 3, 1), (10, 1, 7, 1), (2, 0, 2, 1))], "draws": draws, "numbers": [[x, P.public_number(x)] for x in ("4 71-82.93 1", "1234567", "12345678x", "", "00000000")]}


def text(): return json.dumps(build(), ensure_ascii=False, indent=1) + "\n"


if __name__ == "__main__":
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text() else "vote-paper.v1.json is out of date")
    open(OUT, "w", encoding="utf-8").write(text()); print("paper ballot cases written")
