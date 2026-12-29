#!/usr/bin/env python3
"""Shared vectors for the text, USSD and voice channels (BIZZ & DEVICE 48.17): scripted sessions and text messages run through
the Python reference (core/channels.py); the TypeScript port (ts/src/channels.ts) must give the same pages, ends and actions.
  python3 tools/channels_vectors.py          writes contract/vectors/channels.v1.json
  python3 tools/channels_vectors.py --check  fails when the file is out of date (tests/test_channels.py)"""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import channels as C  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "channels.v1.json")
CTX = {"products": [["Rice 1 kg", "1,500", "24"], ["Sugar 1 kg", "1,400", "6"], ["Bread", "1,000", "12"]], "today": [3, "4,200"], "receipt": "R-7"}
PIN = "1234"
DURESS = "8642"
SESSIONS = [["1", "2", "3", "1234"], ["1", "2", "3", "9999"], ["1", "2", "3", "8642"], ["1", "9", "0"], ["2", "0", "3", "0", "4", "0", "0"], ["1", "1", "0", "abc", "12", "1234"], ["7", "x", "0"], ["1", "00", "2", "00", "3", "00", "4", "00", "0"], ["1", "1", "00", "1"], ["5", "1"], ["5", "x", "0", "5", "00", "0"], ["1", "2", "3", "SOS"], ["s.o.s!"], ["sosa", "ＳＯＳ"]]
LONG = {"products": [[f"Item {i}", f"{i},000", str(i)] for i in range(1, 13)], "today": [0, "0"], "receipt": "R-8"}
LONG_SESSIONS = [["1", "9", "2", "3", "1234"], ["1", "9", "0", "0"], ["3", "9", "0", "0"], ["1", "9", "9", "5"], ["3", "9", "00"]]
SMS = ["SOS", " Sos! ", "5 1", "5 2", "sos 5", "1 2 3 1234", "1 2 3", "1 0 3 1234", "2", "3", "4", "5", "", "hello", "1 2 1000 1234", " 3 "]


Q_CTX = {"place": "Sample place", "sections": [["Service desk", 4, 20, True], ["Payments", 0, 4, True], ["Collections", 2, 12, False]], "ticket": None}
Q_TICKET = {"number": "SRV-222226", "place": 5, "minutes": 20, "state": "waiting", "late_used": False}
Q_SESSIONS = [["1", "1", "2"], ["3", "2", "0"], ["9", "0"], ["1", "1", "1", "0"], ["x", "1", "2"], ["1", "how long will I wait", "what is the weather", "2"]]
Q_ASK = {"where": ["Where am I in the line?"], "how_long": ["How long will I wait?"], "counter": ["Which counter do I go to?"], "number": ["What is my number?"],
         "running_late": ["I'm running late"], "leave": ["I want to leave the line"]}
Q_SMS = ["1", "3", "8", "9", "7", "0", "hi", " 2 ", "12"]


def build_queue():
    """Scripted queue sessions: joining sets the ticket (the caller's part), Running late marks it used."""
    out = []
    for inputs in Q_SESSIONS:
        ctx, st, steps = dict(Q_CTX, ask=Q_ASK), C.queue_start(), []
        steps.append({"input": None, "ctx_ticket": None, "page": C.queue_page(st, ctx), "ends": False, "action": None})
        for x in inputs:
            st, ends, action = C.queue_step(st, x, ctx)
            if action and "join" in action: ctx["ticket"] = dict(Q_TICKET)
            if action and "running_late" in action: ctx["ticket"] = dict(ctx["ticket"], late_used=True, place=ctx["ticket"]["place"] + 3)
            steps.append({"input": x, "ctx_ticket": ctx["ticket"], "page": C.queue_page(st, ctx), "ends": ends, "action": action})
            if ends: break
        out.append(steps)
    called = dict(Q_TICKET, state="called", counter="Counter 1")
    return {"ctx": dict(Q_CTX, ask=Q_ASK), "ticket": Q_TICKET, "sessions": out, "called_page": C.queue_page(C.queue_start(True), dict(Q_CTX, ticket=called)),
            "sms": [{"text": t, "parsed": C.parse_queue_sms(t, len(Q_CTX["sections"]))} for t in Q_SMS]}


S_CTX = {"org": "Sample place", "minutes": 1, "anonymous": True, "questions": [{"id": "visit", "type": "rating", "text": "How was your visit today?"}, {"id": "why", "type": "long", "text": "Why?"},
          {"id": "again", "type": "yes_no", "text": "Will you come back?"}, {"id": "wait", "type": "choice", "text": "How long did you wait?", "choices": ["Under 5 minutes", "5 to 15 minutes", "Over 15 minutes"]},
          {"id": "recommend", "type": "score", "text": "Would you recommend us?"}]}
S_SESSIONS = [["1", "4", "1", "2", "9"], ["0"], ["1", "7", "x", "5", "3", "1", "3", "11", "10"], ["2", "1", "1", "2", "4", "0"]]


def build_survey():
    """Scripted survey sessions: one question a page, replies that do not fit are asked again, the answers come once at the end."""
    out = []
    for inputs in S_SESSIONS:
        st, steps = C.survey_start(), []
        steps.append({"input": None, "page": C.survey_page(st, S_CTX), "ends": False, "action": None})
        for x in inputs:
            st, ends, action = C.survey_step(st, x, S_CTX)
            steps.append({"input": x, "page": C.survey_page(st, S_CTX), "ends": ends, "action": action})
            if ends: break
        out.append(steps)
    return {"ctx": S_CTX, "sessions": out}


M_PLACES = {"kigali": "Kigali", "2p43+8x": "Kigali"}
M_FOUND = {"clinic": ["A, 1 km", "B, 2 km", "C, 3 km", "D, 4 km"], "pharmacy": ["E, 1 km"], "fuel": []}
M_SESSIONS = [["", "nowhere", "Kigali", "1", "9", "9", "0", "2", "0", "3", "00", "0"], ["2P43+8X", "7", "0", "0"]]


def build_map():
    """Scripted LynkMap sessions on a basic phone: a place typed, a need picked, the nearest three at a time."""
    ctx = {"names": {"clinic": "Clinic", "pharmacy": "Pharmacy", "fuel": "Fuel"}, "place": lambda t: M_PLACES.get(t.lower()), "find": lambda p, n: M_FOUND[n]}
    out = []
    for inputs in M_SESSIONS:
        st = C.map_start(); steps = [{"input": None, "page": C.map_page(st, ctx), "ends": False}]
        for x in inputs:
            st, ends = C.map_step(st, x, ctx); steps.append({"input": x, "page": C.map_page(st, ctx), "ends": ends})
        out.append(steps)
    return {"names": ctx["names"], "places": M_PLACES, "found": M_FOUND, "sessions": out}


B_CTX = {"name": "Garden Concert", "sections": [["Front", "$30.00", 5], ["Balcony", "$15.00", 0]]}
B_OFFERS = {"1": [["A1", "$30.00"]], "2": [["A1, A2", "$60.00"], ["B3, B4", "$60.00"]], "3": []}
B_SESSIONS = [["2", "x", "1", "7", "2", "2", "2", "1"], ["1", "3", "1", "0", "1", "2", "00", "0"], ["1", "0", "0"]]


def build_seats():
    """Scripted sessions of the seats menu: a full section, too many, other places, none together, Back and the Main menu."""
    ctx, out = dict(B_CTX, offers=lambda i, n: B_OFFERS.get(str(n), [])), []
    for inputs in B_SESSIONS:
        st = C.seats_start(); steps = [{"input": None, "page": C.seats_page(st, ctx), "ends": False, "action": None}]
        for x in inputs:
            st, ends, action = C.seats_step(st, x, ctx); steps.append({"input": x, "page": C.seats_page(st, ctx), "ends": ends, "action": action})
        out.append(steps)
    return {"ctx": B_CTX, "offers": B_OFFERS, "sessions": out}


H_CTX = {"requests": [{"what": "Tables and chairs", "day": "19 Jan", "area": "Lakeside", "people": 200, "price": "$600.00", "share": "$36.00", "gets": "$564.00"}, {"what": "Cake", "day": "2 Feb", "area": "Old Town", "people": 40, "price": "$150.00", "share": "$12.00", "gets": "$138.00"}]}
H_SESSIONS = [["3", "1", "9", "1", "1111", PIN], ["2", "2", "0", "00", "2", "2", PIN], ["1", "0", "0"]]


def build_hire():
    """Scripted sessions of a seller's requests from layouts: a wrong choice, a wrong PIN, yes, no, Back and the Main menu; and an empty list."""
    out = []
    for inputs in H_SESSIONS:
        ctx = dict(H_CTX, pin_ok=lambda t: t == PIN); st = C.hire_start(); steps = [{"input": None, "page": C.hire_page(st, ctx), "ends": False, "action": None}]
        for x in inputs:
            st, ends, action = C.hire_step(st, x, ctx); steps.append({"input": x, "page": C.hire_page(st, ctx), "ends": ends, "action": action})
        out.append(steps)
    return {"ctx": H_CTX, "pin": PIN, "sessions": out, "empty": C.hire_page(C.hire_start(), {"requests": []})}


V_CTX = {"name": "Uwase", "months": [{"month": "December", "nights": 5, "meals": 3, "amount": "$72.59", "income": "$900.00", "fund": "$112.55"}, {"month": "November", "nights": 0, "meals": 0, "amount": "$0.00", "income": "$410.00", "fund": "$51.25"}]}
V_SESSIONS = [["7", "1", "1", "0", "0"], ["1", "00", "2", "2"], ["2"], ["1", "2"]]


def build_share():
    """Scripted sessions of a family's share: a wrong choice, the month before, Back, the Main menu, a question, and a number on no list."""
    out = []
    for inputs in V_SESSIONS:
        st = C.share_start(); steps = [{"input": None, "page": C.share_page(st, V_CTX), "ends": False, "action": None}]
        for x in inputs:
            st, ends, action = C.share_step(st, x, V_CTX); steps.append({"input": x, "page": C.share_page(st, V_CTX), "ends": ends, "action": action})
        out.append(steps)
    return {"ctx": V_CTX, "sessions": out, "empty": C.share_page(C.share_start(), {"name": "", "months": []})}


def build():
    ctx = dict(CTX, pin_ok=lambda t: t == PIN, pin_duress=lambda t: t == DURESS)
    sessions = []
    for inputs in SESSIONS:
        st, steps = C.start(), []
        steps.append({"input": None, "page": C.page(st, CTX), "ends": False, "action": None})
        for x in inputs:
            st, ends, action = C.step(st, x, ctx)
            steps.append({"input": x, "page": C.page(st, CTX), "ends": ends, "action": action})
            if ends: break
        sessions.append(steps)
    lctx = dict(LONG, pin_ok=lambda t: t == PIN)
    long_sessions = []
    for inputs in LONG_SESSIONS:
        st, steps = C.start(), [{"input": None, "page": C.page(C.start(), LONG), "ends": False, "action": None}]
        for x in inputs:
            st, ends, action = C.step(st, x, lctx)
            steps.append({"input": x, "page": C.page(st, LONG), "ends": ends, "action": action})
            if ends: break
        long_sessions.append(steps)
    said = [{"text": t, "names": n, "digits": C.heard(t, n)} for t, n in (("sugar 1 kg", ["Rice 1 kg", "Sugar 1 kg"]), ("Crème", ["Creme", "Lait"]), ("back", ["Back"]), ("7", ["Item 7"]), ("nothing", ["A", "B"]))]
    return {"long_ctx": LONG, "long_sessions": long_sessions, "said": said, "per_page": C.PER_PAGE, "more": C.MORE,
            "description": "Text, USSD and voice channel vectors (core/channels.py is the reference; ts/src/channels.ts must agree). Generated by tools/channels_vectors.py.",
            "ussd_max": C.USSD_MAX, "menu": list(C.MENU), "ctx": CTX, "pin": PIN, "duress": DURESS, "sessions": sessions,
            "sms": [{"text": t, "parsed": C.parse_sms(t)} for t in SMS], "queue": build_queue(), "survey": build_survey(), "map": build_map(), "seats": build_seats(), "hire": build_hire(), "share": build_share(),
            "main_menu": C.MAIN_MENU, "heard": [{"text": t, "digits": C.heard(t)} for t in ("back", " Back ", "BACK", "1", "00", "backs")]}


def main(check=False):
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if check:
        have = open(OUT, encoding="utf-8").read() if os.path.exists(OUT) else ""
        if have != text: print(f"out of date: {OUT} (run python3 tools/channels_vectors.py)"); return 1
        return 0
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT); return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
