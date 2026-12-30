#!/usr/bin/env python3
"""Shared cases for running a vote: core/vote_running.py is the reference, ts/src/voterunning.ts must agree.
  python3 tools/vote_running_vectors.py          writes contract/vectors/vote-running.v1.json
  python3 tools/vote_running_vectors.py --check  fails when it is out of date"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import vote_running as W  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "vote-running.v1.json")
H, D = 3600, 86400
PEOPLE = [{"ref": "M1", "group": "North", "voted": True, "contact": "a@x.org"}, {"ref": "M2", "group": "north ", "voted": False, "contact": "b@x.org"}, {"ref": "M3", "group": "South", "voted": False, "contact": "c@x.org"}, {"ref": "M4", "group": "South", "voted": False, "contact": ""}, {"ref": "M5", "group": "", "voted": False, "contact": "e@x.org", "failed": True}]


def build():
    words = [[s, w, W.words_problem(s, w)] for s, w in (("", ""), ("Hello", ""), ("", "Please vote this week"), ("Hello", "Please vote"), ("Hello {name}", "Please vote in {vote} before {ends}"), ("Hello", "Please vote, {code}"), ("Hello", "Vote at https://evil.example"), ("Hello", "Vote at evil.example/now"), ("Hello", "Write to ama@x.org today"), ("Hello", "It ends at 5.30 p.m. Thank you."), ("x" * 121, "Please vote this week"), ("Hello", "x" * 1501), ("Hello", "Look at evil-example.com now"), ("Hallo", "Mitglieder, z.B. aus Kigali.Bitte"))]
    days = [[a, W.day_problem(*a)] for a in (["invitation", 50, 10, 100, 900], ["invitation", 5, 10, 100, 900], ["invitation", 900, 10, 100, 900], ["reminder", 100, 10, 100, 900], ["reminder", 5 * D, 0, D, 9 * D, []], ["reminder", 5 * D, 0, D, 9 * D, [4 * D]], ["reminder", 5 * D, 0, D, 9 * D, [5 * D - 19 * H]], ["reminder", 7 * D, 0, D, 9 * D, [D, 2 * D, 3 * D, 4 * D, 5 * D]], ["results", 0, 10, 100, 900], ["news", 50, 10, 100, 900])]
    whom = [[a, W.to_whom(*a, PEOPLE)] for a in (["invitation", "everybody", ""], ["reminder", "everybody", ""], ["reminder", "group", "NORTH"], ["results", "group", "South"])]
    split = [[x, W.days_shown(x)] for x in ({"1": 12, "2": 7, "3": 5}, {"1": 12, "2": 3, "3": 6}, {"1": 4}, {"1": 3, "2": 2, "3": 9}, {})]
    changes = [[c, W.change_problem(c, ["M1", "m2"])] for c in ({"kind": "add", "ref": "M3", "name": "Zed", "reason": "Joined on Monday"}, {"kind": "add", "ref": "m1", "name": "Zed", "reason": "Joined"}, {"kind": "contact", "ref": "M2", "contact": "z@x.org", "reason": "It came back"}, {"kind": "contact", "ref": "M2", "contact": " ", "reason": "It came back"}, {"kind": "contact", "ref": "M9", "contact": "z@x.org", "reason": "It came back"}, {"kind": "name", "ref": "M1", "name": "", "reason": "Typing"}, {"kind": "name", "ref": "M1", "name": "Ama", "reason": "x"}, {"kind": "drop", "ref": "M1"}, {"kind": "add", "ref": " "})]
    gone = [[a, W.gone_problem(*a)] for a in (["plurality", ["A", "B"], [], "A", "She moved away"], ["plurality", ["A", "B"], ["B"], "A", "She moved away"], ["irv", ["A", "B", "C"], ["B"], "B", "Again"], ["yes_no", ["yes", "no"], [], "no", "Reason"], ["stv", ["A", "B"], [], "Z", "Reason"], ["stv", ["A", "B"], [], "A", " "])]
    left = [[a, list(W.leave_out(*a))] for a in ([["A", "B", "C"], "totals", False, [5, 3, 2], ["B"]], [["A", "B", "C"], "totals", False, [5, 3, 2], []], [["A", "B", "C"], "rows", True, [1, 2, 3, 2, 1, 0, 0, 1, 0, 1, 1, 0, 3, 1, 2, 2, 0, 0], ["B"]], [["A", "B", "C"], "rows", True, [1, 1, 0, 0, 1, 2], ["A", "B"]], [["A", "B"], "rows", False, [5, 2, 0, 4], ["A"]])]
    lines, before = [], ""
    for n, (at, by, kind, w) in enumerate(((100, "Olga", "created", ""), (200, "Olga  M", "changed", "Zoë  2"), (300, "", "closed", "17")), 1):
        before = W.line_print(before, n, at, by, kind, w); lines.append({"n": n, "at": at, "by": by, "kind": kind, "words": w, "print": before})
    books = [[lines, 0]] + [[b, W.book_wrong(b)] for b in ([lines[0], {**lines[1], "words": "3"}, lines[2]], [lines[0], lines[2]], lines[1:], [])]
    shows = [[a, W.show_problem(*a)] for a in (["counted", False, True, ""], ["certified", False, True, ""], ["certified", True, True, ""], ["certified", True, False, ""], ["certified", True, False, "A mistake in the list"])]
    people = [[a, W.people_problem(*a)] for a in (["Nia", "observer", []], [" nia ", "helper", ["Nia"]], ["Nia", "owner", []], ["", "helper", []])]
    return {"now_days": [[o, n, W.day_of(o, n)] for o, n in ((100, 100), (100, 100 + D - 1), (100, 100 + D), (100, 50))], "words": words, "fill": [["Dear {name}, {vote} ends {ends}. {other}", {"name": "Ama", "vote": "Chair", "ends": "Friday"}, W.fill("Dear {name}, {vote} ends {ends}. {other}", {"name": "Ama", "vote": "Chair", "ends": "Friday"})]], "days": days, "people": PEOPLE, "whom": whom, "split": split, "changes": changes, "agree": [[a, b, W.agree_problem(a, b)] for a, b in (("Olga", " olga"), ("Olga", "Paul"), ("Olga", ""))], "gone": gone, "left": left, "books": books, "shows": shows, "names": people, "may": [[r, w, W.may(r, w)] for r in ("owner", "helper", "observer", "staff", "nobody") for w in ("run", "voters", "book")]}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        if not os.path.exists(OUT) or open(OUT, encoding="utf-8").read() != text: sys.exit("out of date: run python3 tools/vote_running_vectors.py")
    else:
        with open(OUT, "w", encoding="utf-8") as f: f.write(text)
        print("wrote contract/vectors/vote-running.v1.json")
