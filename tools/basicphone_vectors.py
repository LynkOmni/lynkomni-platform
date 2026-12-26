#!/usr/bin/env python3
"""Shared vectors for sign-up, sign-in, help and notifications on basic phones (MASTER UPDATE; build section 3): scripted
sessions run through the Python reference (identity/basic_phone.py); the TypeScript port (ts/src/basicphone.ts) must give the
same pages, ends and actions.
  python3 tools/basicphone_vectors.py          writes contract/vectors/basicphone.v1.json
  python3 tools/basicphone_vectors.py --check  fails when the file is out of date (tests/test_basic_phone.py)"""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from identity import basic_phone as B  # noqa: E402
from core import usernames as U  # noqa: E402
from tools.assist import knowledge_pack as KP  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "basicphone.v1.json")
CTX = {"age": 18, "today": [2026, 11, 26], "age_blocked": False, "lines": [["n1", "New sign-in on your account"], ["n2", "Low stock: Rice 1 kg"], ["n3", "Your day is closed"]], "recovery": "7F3K-9Q2M-X81B-4TZC", "case": "LOCASE-2101-7710-0042", "security_unread": True}
CTX["articles"] = [[a["id"], a["q"], a["short"]] for a in KP.articles("en")]   # the real public help articles
CTX["names"], CTX["leave"] = {"shown": "Ama", "username": "ama.shop", "fix": True}, [["Yearly leave", "12"], ["Sick leave", "4.5"]]
PIN = "4719"
APP = {"signins": [["r1", "Rota Board", "Hall screen", "your display name", ["27", "48", "91"]], ["r0", "Book Club", "", "", ["11", "35", "62"]]]}
DURESS = "8642"
TAKEN = ["mamas.kitchen"]
SESSIONS = [
    ["1", "4719", "1", "2", "0", "0", "2", "1", "3", "0", "0", "0", "0"],
    ["1", "1111", "1111", "4719"],
    ["1", "LOCKED"],
    ["1", "8642", "1", "0", "2"],
    ["2", "2008", "12", "1", "1"],
    ["2", "99", "2008", "11", "26", "5", "2", "2008", "11", "26", "1", "Mamas.Kitchen"],
    ["2", "1990", "5", "14", "1", "Mamas.Kitchen", "a", "ama..shop", "@Ama.Shop", "Al", "Ama  Serwaa Mensah", "LynkOmni", "1", "1234", "4826", "4827", "4826", "4826", "1"],
    ["2", "1988", "13", "2", "30", "1988", "2", "29", "1", "grace.k", "Grace Kone", "Tantie Grace", "5813", "5813", "0", "3", "4"],
    ["3", "2", "0", "4"],
    ["3", "3", "1"],
    ["3", "3", "2"],
    ["3", "3", "0", "5"],
    ["3", "6", "1", "0", "9", "2", "5", "1"],
    ["3", "6", "9", "9", "9", "9", "9", "9", "9", "3", "1", "00"],
    ["1", "8642", "2", "6", "2", "0", "0", "0"],
    ["9", "x", "0"],
    ["1", "4719", "2", "1", "00", "2", "3", "00", "1", "00", "0"],
    ["3", "00", "3", "1", "00", "0"],
]
WAIT_SESSIONS = [["2"], ["1", "4719"]]   # a number that came out under age: Create is blocked until an ID check, sign-in still works
APP_SESSIONS = [["1", "4719", "3", "5", "48", "1111", "4719"], ["1", "4719", "3", "1"], ["1", "4719", "3", "0", "3", "00", "3", "27", "8642"], ["1", "8642", "3", "0"], ["1", "4719", "3", "91", "LOCKED"]]   # a yes to an app on another screen
BILLS = {"771071483826": ["LOINV-7710-7148-3826", "Green Court", "$ 240.00", "9 Jan 2027", True], "202612260010": ["LOINV-2026-1226-0010", "Hill School", "$ 80.00", "9 Jan 2027", False]}
ME_SESSIONS = [["1", "4719", "4", "7", "1", "1", "LynkOmni", "0", "1", "Ama of the market"], ["1", "4719", "4", "1", "2", "4", "Ama Serwaa Mensah"], ["1", "4719", "4", "2", "x", "0", "1", "00", "0"],
    ["1", "4719", "4", "3", "12", "999999999999", "7710-7148-3826", "0", "3", "7710 7148 3826", "2", "1", "1111", "4719"], ["1", "4719", "4", "3", "202612260010", "1", "00", "4", "3", "0", "0"],
    ["1", "8642", "4", "2", "0", "3", "771071483826", "1", "4719"], ["1", "8642", "4", "1", "1", "Ama"]]
LATE = {"names": {"shown": "Ama", "username": "ama.shop", "fix": False, "often": True}, "leave": []}
LATE_SESSIONS = [["1", "4719", "4", "1", "1", "2", "0", "2"]]
ASKED = [{"names": {"shown": "Ama", "username": "ama.shop", "fix": False, "asked": ["h1", k, n, "Hill Agent Point"]}} for k, n in (("legal", "Ama Serwaa Mensah"), ("shown", "Tantie Ama"))]
HELP_SESSIONS = [(["1", "4719", "4", "1", "3", "2"], {}), (["1", "4719", "4", "1", "2", "x", "0", "0"], LATE), (["1", "8642", "4", "1", "2", "00"], LATE), (["1", "4719", "4", "1", "x", "0", "1", "1", "1111", "4719"], ASKED[0]),
    (["1", "4719", "4", "1", "2"], ASKED[1]), (["1", "4719", "4", "1", "1", "8642"], ASKED[1]), (["1", "4719", "4", "1", "1", "LOCKED"], ASKED[0]), (["1", "8642", "4", "1"], ASKED[0])]   # changing a name at a shop or agent point
TEXTS = [["New sign-in on your account", None], ["Low stock: Rice 1 kg", "LOSTK-1100-2200-3302"]]


def pin_check(t):
    if t == "LOCKED":
        return "locked"
    return "ok" if t == PIN else "duress" if t == DURESS else ("wrong", 9)


def bill(digits): return 10 if digits == "999999999999" else BILLS.get(digits)


def username_check(u):
    r = U.check(u)
    return None if r["ok"] else r["reason"]


def build():
    sessions = []
    for inputs, extra in [(x, {}) for x in SESSIONS] + [(x, {"age_blocked": True}) for x in WAIT_SESSIONS] + [(x, APP) for x in APP_SESSIONS] + [(x, {}) for x in ME_SESSIONS] + [(x, LATE) for x in LATE_SESSIONS] + HELP_SESSIONS:
        page_ctx = dict(CTX, **extra)
        ctx = dict(page_ctx, pin_check=pin_check, username_check=username_check, taken=lambda u: u in TAKEN, bill=bill, name_code=lambda quiet: "7K2PQX" if quiet else "4MN8RT")
        st, steps = B.start(), []
        steps.append({"input": None, "page": B.page(st, page_ctx), "ends": False, "action": None})
        for x in inputs:
            st, ends, action = B.step(st, x, ctx)
            steps.append({"input": x, "screen": st["screen"], "page": B.page(st, page_ctx), "ends": ends, "action": action})
            if ends:
                break
        sessions.append({**extra, "steps": steps} if extra else steps)
    usernames = sorted({x.lower().lstrip("@") for s in SESSIONS for x in s if not x.isdigit() and " " not in x})
    return {"description": "Basic-phone account vectors (identity/basic_phone.py is the reference; ts/src/basicphone.ts must agree). Generated by tools/basicphone_vectors.py.",
            "ctx": CTX, "pin": PIN, "duress": DURESS, "taken": TAKEN, "bills": BILLS, "sessions": sessions,
            "username_checks": {u: username_check(u) for u in usernames},
            "texts": [{"title": t, "record": r, "text": B.text_notification(t, r)} for t, r in TEXTS]}


def main(check=False):
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if check:
        have = open(OUT, encoding="utf-8").read() if os.path.exists(OUT) else ""
        if have != text:
            print(f"out of date: {OUT} (run python3 tools/basicphone_vectors.py)"); return 1
        print("basic-phone vectors are current"); return 0
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT); return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
