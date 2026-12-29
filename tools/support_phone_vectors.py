#!/usr/bin/env python3
"""Shared vectors for LynkSupport on a basic phone: scripted sessions through core/support_phone.py; ts/src/supportphone.ts must give the same.
  python3 tools/support_phone_vectors.py          writes contract/vectors/support-phone.v1.json
  python3 tools/support_phone_vectors.py --check  fails when the file is out of date (tests/test_support_phone.py)"""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import support_phone as P  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "support-phone.v1.json")
LONG = "Please switch the printer off and on. Then hold the green button for five seconds until the light turns white, and print a test page from Settings. If nothing comes out, write to us here and we send somebody to your shop tomorrow morning."
TICKETS = [{"id": f"t{i}", "number": f"LOCASE-0000-0000-000{i}", "about": a, "step": st, "by": by, "who": who, "said": said, "may": may} for i, (a, st, by, who, said, may) in enumerate([
    ("Printer", "Waiting for you", "", "Ama", LONG, "answer"), ("Payment", "Received", "14:00", "", "", "answer"), ("Order", "Solved", "", "Kofi", "It is on its way.", "again"),
    ("Bill", "Closed", "", "Ama", "x" * 200, ""), ("تذكرة", "تم الحل", "", "Ama", "شكرًا " * 40, "again")])]
CTX = {"name": "LynkSupport", "topics": [[x, x.title()] for x in P.TOPICS], "stops": [["all", "All"], ["part", "Part"], ["trouble", "Trouble"], ["question", "Question"]], "fast": ["access", "security", "fraud", "safety"], "sent": {"number": "LOCASE-0000-0000-0009", "by": "14:00"}, "left": 2}
OWN = {**CTX, "name": "Kivu Fresh Market", "topics": [["k1", "Delivery"], ["k2", "Refund"]], "stops": [], "fast": []}
PINS = {"1234": "ok", "8642": "duress", "9999": "locked"}
SESSIONS = [["1", "1", "2", "The printer does not print"], ["1", "9", "1", "1"], ["1", "9", "9", "9", "1", "1"], ["1", "9", "0", "0", "0"], ["1", "1", "7", "0", "0", "00", "x", "0"], ["1", "9", "2", "0", "2", "ab", "  Someone   took my phone "], ["1", "9", "2", "0"],
            ["2", "1234", "1", "9", "9", "9", "0", "1", "a", "The light is red"], ["2", "1111", "1234", "2", "0", "3", "1"], ["2", "9999"], ["2", "8642", "1", "0", "2"], ["2", "1234", "9", "1", "9", "00", "2", "0", "1", "4", "0"], ["2", "1234", "4", "1", "9", "9", "0", "7"], ["1", "2", "5", "4", "x" * 161, "1"], ["9", "", "0", "1"]]
SMS = ["1 The printer does not print", "1", "1 ab", "2", "2 The light is red", " 2   yes ", "2 no", "3", "", "help me", "1  " + "y" * 161, "２"]


def run(inputs, ctx, tickets):
    c = {**ctx, "tickets": lambda: tickets, "pin": lambda t: PINS.get(t, "wrong")}; st = P.start(); out = [{"input": None, "page": P.page(st, c), "ends": False, "action": None}]
    for x in inputs:
        st, ends, action = P.step(st, x, c); out.append({"input": x, "page": P.page(st, c), "ends": ends, "action": action})
    return out


def build():
    return {"note": "Written by tools/support_phone_vectors.py", "topics": list(P.TOPICS), "ctx": CTX, "own": OWN, "tickets": TICKETS, "pins": PINS, "sessions": [run(x, CTX, TICKETS) for x in SESSIONS], "empty": [run(["2", "1234", "0"], CTX, [])], "own_sessions": [run(x, OWN, TICKETS[:1]) for x in (["1", "2", "Where is my money"], ["1", "1", "1"], ["1", "3", "1", "0", "0", "0"])],
            "pages": [[t, P.pages(t)] for t in (LONG, "", "a" * 91, "short", "ab " * 60)], "sms": [[t, P.parse_sms(t)] for t in SMS]}


def main():
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        with open(OUT, encoding="utf-8") as f: ok = f.read() == text
        print("ok" if ok else "stale: run python3 tools/support_phone_vectors.py"); return 0 if ok else 1
    with open(OUT, "w", encoding="utf-8") as f: f.write(text)
    print("wrote", os.path.relpath(OUT, ROOT)); return 0


if __name__ == "__main__":
    sys.exit(main())
