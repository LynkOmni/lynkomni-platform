#!/usr/bin/env python3
"""Shared vectors for Back and Forward (NAVIGATION UPDATE, master blueprint 102): core/history.py is the reference and
ts/src/history.ts must agree on every case. Also writes the history rules into ts/src/history.generated.ts so every
page carries them offline.
  python3 tools/history_vectors.py          writes contract/vectors/history.v1.json and ts/src/history.generated.ts
  python3 tools/history_vectors.py --check  fails when either file is out of date (tests/test_history.py)"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import history as H  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "history.v1.json")
TS = os.path.join(ROOT, "ts", "src", "history.generated.ts")

SCRIPTS = [
    {"name": "pages push, tabs and filters replace, back and forward restore the view",
     "start": {"address": "/invoicing"},
     "steps": [{"op": "save", "state": {"scroll": 420, "filters": {"view": "overdue"}, "secret": "dropped"}},
               {"op": "move", "kind": "filter", "address": "/invoicing?view=overdue"},
               {"op": "move", "kind": "record", "address": "/invoicing/LOINV-7Q2M4K"},
               {"op": "move", "kind": "tab", "address": "/invoicing/LOINV-7Q2M4K?tab=payments"},
               {"op": "back"}, {"op": "forward"}, {"op": "forward"}]},
    {"name": "a new page after Back drops the forward trail",
     "start": {"address": "/"},
     "steps": [{"op": "move", "kind": "page", "address": "/pricing"},
               {"op": "move", "kind": "page", "address": "/products/lynkpos"},
               {"op": "back"}, {"op": "move", "kind": "page", "address": "/payments"}, {"op": "forward"}]},
    {"name": "on a phone Back closes the top pop-up first; on a computer a pop-up adds nothing",
     "start": {"address": "/stock", "device": "phone"},
     "steps": [{"op": "move", "kind": "page", "address": "/stock/new"},
               {"op": "popup", "name": "scanner"}, {"op": "popup", "name": "help"},
               {"op": "back"}, {"op": "back"}, {"op": "back"}]},
    {"name": "computer pop-up",
     "start": {"address": "/crm", "device": "computer"},
     "steps": [{"op": "popup", "name": "menu"}, {"op": "back"}, {"op": "back"}]},
    {"name": "a finished payment leaves no step to send again",
     "start": {"address": "/pos"},
     "steps": [{"op": "move", "kind": "step", "address": "/pos/basket", "flow": "payment"},
               {"op": "move", "kind": "step", "address": "/pos/pay", "flow": "payment"},
               {"op": "back", "screen": "payment"},
               {"op": "complete", "flow": "payment", "address": "/pos/receipt"},
               {"op": "back"}, {"op": "forward"}]},
    {"name": "sign-up finished from the first step",
     "start": {"address": "/"},
     "steps": [{"op": "move", "kind": "step", "address": "/sign-up", "flow": "sign_up"},
               {"op": "move", "kind": "step", "address": "/sign-up/phone", "flow": "sign_up"},
               {"op": "move", "kind": "step", "address": "/sign-up/username", "flow": "sign_up"},
               {"op": "complete", "flow": "sign_up", "address": "/home"}, {"op": "back"}]},
    {"name": "unsaved work asks, confirming goes",
     "start": {"address": "/project"},
     "steps": [{"op": "move", "kind": "page", "address": "/project/new"},
               {"op": "back", "dirty": True}, {"op": "back", "dirty": True, "confirmed": True}]},
    {"name": "no secret in an address",
     "start": {"address": "/"},
     "steps": [{"op": "move", "kind": "page", "address": "/sign-in?code=482913"},
               {"op": "move", "kind": "page", "address": "/sign-in?next=%2Fhome#otp=1"},
               {"op": "move", "kind": "page", "address": "/sign-in?reset-token=abc"},
               {"op": "move", "kind": "page", "address": "/sign-in?next=%2Fhome"}]},
    {"name": "from outside, Back goes up inside LynkOmni",
     "start": {"address": "/invoicing/LOINV-7Q2M4K", "outside": True, "parent": "/invoicing"},
     "steps": [{"op": "back"}, {"op": "back"}, {"op": "forward"}]},
    {"name": "from a link, the whole path is built behind the page and Back walks up it",
     "start": {"address": "/orders/LOORD-7Q2M4K", "device": "phone"},
     "steps": [{"op": "arrive", "behind": ["/", "/orders"]}, {"op": "popup", "name": "help"}, {"op": "back"}, {"op": "back"}, {"op": "back"}, {"op": "back"},
               {"op": "arrive", "behind": ["/?code=482913"]}]},
    {"name": "sign-out clears the trail and Recent",
     "start": {"address": "/home"},
     "steps": [{"op": "move", "kind": "page", "address": "/accounting"},
               {"op": "move", "kind": "page", "address": "/payroll"},
               {"op": "clear", "reason": "sign_out", "landing": "/sign-in"}, {"op": "back"}]},
    {"name": "a staff Lock clears the trail but keeps this person's Recent",
     "start": {"address": "/home"},
     "steps": [{"op": "move", "kind": "page", "address": "/stock"},
               {"op": "clear", "reason": "staff_lock", "landing": "/lock"}]},
    {"name": "a shared device keeps no Recent",
     "start": {"address": "/queue", "shared": True, "device": "tablet"},
     "steps": [{"op": "move", "kind": "page", "address": "/queue/kiosk"},
               {"op": "clear", "reason": "visit_end", "landing": "/queue"}]},
    {"name": "Recent keeps the last 10 places, newest first, without repeats",
     "start": {"address": "/a0"},
     "steps": [{"op": "move", "kind": "page", "address": f"/a{i}"} for i in range(1, 13)]
              + [{"op": "move", "kind": "page", "address": "/a5"}, {"op": "move", "kind": "search", "address": "/a5?q=x"}]},
    {"name": "the trail keeps at most its limit",
     "start": {"address": "/p0"},
     "steps": [{"op": "move", "kind": "page", "address": f"/p{i}"} for i in range(1, H.RULES["max_entries"] + 5)]},
]

KEYS = [{"key": "ArrowLeft", "alt": True}, {"key": "ArrowRight", "alt": True}, {"key": "BracketLeft", "meta": True},
        {"key": "BracketRight", "meta": True}, {"key": "BrowserBack"}, {"key": "BrowserForward"}, {"button": 3},
        {"button": 4}, {"button": 0}, {"key": "ArrowLeft"}, {"key": "ArrowLeft", "ctrl": True}, {"key": "Backspace"}]


def build():
    return {"version": 1, "description": "Back and Forward: moves, pop-ups, finished flows, leaving, secrets, coming from outside, clearing and Recent. core/history.py is the reference; ts/src/history.ts must agree.",
            "moves": [{"kind": k, "device": d, "expect": H.move_kind(k, d)} for k in H.RULES["moves"] for d in H.DEVICES],
            "addresses": [{"address": a, "expect": H.address_problems(a)} for a in
                          ("/invoicing?view=overdue", "/sign-in?code=1", "/x?PIN=1", "/x?card_number=1", "/x?pan=4", "/x?tab=keys",
                           "/x?api_key=1", "/x#token=1", "/x#section", "/x?session_id=1", "/x?q=recovery", "/x?backup-code=1", "/x?staffPin=1", "/x?oneTimeCode=2")],
            "keys": [{**k, "expect": H.key_action(**k)} for k in KEYS],
            "leave": [{"screen": s, "dirty": d, "expect": H.leave_check(s, d)} for s in (None, "payment", "pin", "home") for d in (False, True)],
            "scripts": [{**s, "expect": H.run(s)} for s in SCRIPTS],
            "public_hosts": list(H.PUBLIC_HOSTS),
            "cache": [{"host": h, "expect": H.cache_headers(h)} for h in ("lynkomni.com", "shop.lynkomni.com", "app.lynkomni.com", "account.lynkomni.com",
                                                                          "staff.lynkomni.com", "pay.lynkomni.com", "unknown.example", "APP.lynkomni.com", "")],
            "unsaved": [{"name": n, "kind": k, "kept": kept, "expect": H.unsaved_field(n, k, kept)} for n, k, kept in
                        (("noteIn", "text", False), ("nameIn", "text", True), ("q", "search", False), ("staffPin", "text", False), ("pin", "tel", False),
                         ("amount", "number", False), ("terms", "checkbox", False), ("cardNumber", "text", False), ("about", "textarea", False), ("otp", "text", False), ("hubKey-api", "text", False), ("hub_secret_value", "text", False))]}


def ts_text():
    RULES_FOR_PAGES = {k: v for k, v in H.RULES.items() if k != "screens"}   # which emulator is on the trail is for the tests, not the pages
    return ("// GENERATED by tools/history_vectors.py from catalog/navigation.v1.json history. Do not edit by hand.\n"
            "import type { HistoryRules } from \"./history.js\";\n"
            f"export const HISTORY_RULES: HistoryRules = {json.dumps(RULES_FOR_PAGES, ensure_ascii=False, separators=(',', ':'))};\n"
            f"export const HISTORY_PUBLIC_HOSTS: readonly string[] = {json.dumps(list(H.PUBLIC_HOSTS), separators=(',', ':'))};\n")


def main(check=False):
    vec = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    ts = ts_text()
    if check:
        bad = [p for p, want in ((OUT, vec), (TS, ts)) if not os.path.isfile(p) or open(p, encoding="utf-8").read() != want]
        if bad:
            print("out of date: " + ", ".join(bad) + " (run python3 tools/history_vectors.py)"); return 1
        print("history vectors are current"); return 0
    for p, txt in ((OUT, vec), (TS, ts)):
        with open(p, "w", encoding="utf-8") as f: f.write(txt)
    print(f"wrote {OUT} ({len(vec) // 1024} KB) and {TS}"); return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
