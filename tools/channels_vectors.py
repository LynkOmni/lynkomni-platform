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
SESSIONS = [["1", "2", "3", "1234"], ["1", "2", "3", "9999"], ["1", "2", "3", "8642"], ["1", "9", "0"], ["2", "0", "3", "0", "4", "0", "0"], ["1", "1", "0", "abc", "12", "1234"], ["5", "12", "ab", "  Bigger   letters please "], ["5", "0", "5", "00", "0"], ["5", "文字を大きく"], ["7", "x", "0"], ["1", "00", "2", "00", "3", "00", "4", "00", "0"], ["1", "1", "00", "1"], ["5", "1"], ["5", "x", "0", "5", "00", "0"], ["1", "2", "3", "SOS"], ["s.o.s!"], ["sosa", "ＳＯＳ"]]
LONG = {"products": [[f"Item {i}", f"{i},000", str(i)] for i in range(1, 13)], "today": [0, "0"], "receipt": "R-8"}
LONG_SESSIONS = [["1", "9", "2", "3", "1234"], ["1", "9", "0", "0"], ["3", "9", "0", "0"], ["1", "9", "9", "5"], ["3", "9", "00"]]
SMS = ["SOS", " Sos! ", "5 1", "5 2", "sos 5", "1 2 3 1234", "1 2 3", "1 0 3 1234", "2", "3", "4", "5", "5 Bigger  letters", "5 1 2", "6", "", "hello", "1 2 1000 1234", " 3 "]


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


G_NAMES = {"open": "Open my gate", "balance": "Balance", "visitor": "Code for a visitor", "plate": "Pay by plate", "pay": "Pay by mobile money"}
G_OWED = {"LK 440 C": "3.00"}
G_SESSIONS = [["1", "1234"], ["1", "9999", "2", "0", "0"], ["3", "8642"], ["4", "LK 000", "1", "0", "4", "LK 440 C", "1"], ["4", "0", "7", "x", "0"], ["3", "1234"]]


def build_gate():
    """Scripted LynkGate sessions on a basic phone: a PIN before anything opens, and a charge is only ever asked for."""
    ctx = {"place": "Sample estate", "names": G_NAMES, "balance": "10.00", "opened": True, "code": ["12345678", "18:00"], "owed": G_OWED.get, "pin_ok": lambda t: t == PIN, "pin_duress": lambda t: t == DURESS}
    out = []
    for inputs in G_SESSIONS:
        st = C.gate_start(); steps = [{"input": None, "page": C.gate_page(st, ctx), "ends": False, "action": None}]
        for x in inputs:
            st, ends, action = C.gate_step(st, x, ctx); steps.append({"input": x, "page": C.gate_page(st, ctx), "ends": ends, "action": action})
            if ends: break
        out.append(steps)
    refused = dict(ctx, opened=False, code=None, balance=None)
    return {"names": G_NAMES, "owed": G_OWED, "sessions": out, "refused": [C.gate_page(dict(C.gate_start(), screen=x), refused) for x in ("open", "visitor", "balance")]}



K_CTX = {"place": "Sample shop", "mode": "closed", "names": {"alarms": "Alarms", "open": "Open", "closed": "Closed", "go": "I am going there", "nothing": "It was nothing"}, "alarms": [[f"a{i}", f"Alarm {i}"] for i in range(1, 12)]}
K_SESSIONS = [["1", "1", "1"], ["1", "9", "2", "2", "1234"], ["1", "9", "0", "0", "2", "9999", "2", "1234"], ["2", "8642"], ["3"], ["1", "1", "x", "0", "00", "7", "0"], ["1", "1", "2", "8642"], ["2", "0", "0"]]


def build_cctv():
    """Scripted LynkCCTV sessions on a basic phone: alarms, and open or closed; a PIN before anything protects less."""
    ctx = dict(K_CTX, pin_ok=lambda t: t == PIN, pin_duress=lambda t: t == DURESS)
    out = []
    for inputs in K_SESSIONS:
        st = C.cam_start(); steps = [{"input": None, "page": C.cam_page(st, ctx), "ends": False, "action": None}]
        for x in inputs:
            st, ends, action = C.cam_step(st, x, ctx); steps.append({"input": x, "page": C.cam_page(st, ctx), "ends": ends, "action": action})
            if ends: break
        out.append(steps)
    return {"ctx": K_CTX, "sessions": out, "calm": C.cam_page(dict(C.cam_start(), screen="alarms"), dict(ctx, alarms=[]))}


X_CTX = {"names": {"rates": "Rates", "tell": "Tell me", "alerts": "My rate alerts", "remove": "Remove"}, "home": "GHS", "curs": [[c, c] for c in ("AED", "EUR", "INR", "KES", "NGN", "RWF", "TZS", "UGX", "USD")],
         "alerts": [["a1", "USD", "13.5"]], "full": False, "told": "13.5"}
X_RATES = {"USD": {"n": "12.0", "time": "09:00", "old": False}, "EUR": {"n": "13.04", "time": "06:00", "old": True}}
X_SESSIONS = [["1", "9", "1", "0", "1", "2", "0", "0"], ["2", "9", "1", "0", "1", "abc", "0*0", "13*5"], ["3", "1", "0", "1", "1", "0", "7"], ["1", "1", "00", "x", "0"], ["1", "9", "2", "9", "0", "0"]]


def build_exchange():
    """Scripted LynkExchange sessions on a basic phone: rates and alerts only, never a payment."""
    number = lambda t: t.replace(".", "", 1).isdigit() and float(t) > 0          # a test's stand-in for the page's own reader
    ctx = dict(X_CTX, rate=X_RATES.get, number=number)
    out = []
    for inputs in X_SESSIONS:
        st = C.xc_start(); steps = [{"input": None, "page": C.xc_page(st, ctx), "ends": False, "action": None}]
        for x in inputs:
            st, ends, action = C.xc_step(st, x, ctx); steps.append({"input": x, "page": C.xc_page(st, ctx), "ends": ends, "action": action})
            if ends: break
        out.append(steps)
    return {"ctx": X_CTX, "rates": X_RATES, "sessions": out, "full": C.xc_page(C.xc_step(C.xc_start(), "2", dict(ctx, full=True))[0], ctx), "no_alerts": C.xc_page(dict(C.xc_start(), screen="alerts"), dict(ctx, alerts=[]))}


K_FOUND = {"RECE-2345-AB67": {"native": "real", "name": "Mama's Kitchen", "day": "10 Dec 2026"}, "NVCE-2345-AB68": {"native": "cancelled", "name": "Mama's Kitchen", "day": "9 Dec 2026"}}
K_SESSIONS = [["", "RECE-2345-AB67", "7", "0", "NVCE-2345-AB68", "00", "0"], ["ABCD-2345-WXYZ", "0", "0"]]


def build_check():
    """Scripted LynkCheck sessions on a basic phone: a code typed, its answer, back and the end."""
    ctx, out = {"find": K_FOUND.get}, []
    for inputs in K_SESSIONS:
        st = C.check_start(); steps = [{"input": None, "page": C.check_page(st, ctx), "ends": False}]
        for x in inputs:
            st, ends = C.check_step(st, x, ctx); steps.append({"input": x, "page": C.check_page(st, ctx), "ends": ends})
        out.append(steps)
    return {"found": K_FOUND, "sessions": out}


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


V_DATA = {"say": {"es_first": "Choose a service", "es_mine": "My purchases", "es_other_amount": "Type another amount", "es_provider": "Provider", "es_holder": "Name the provider holds", "es_fee": "Fee", "es_total": "Total to pay", "es_code": "Your code"}, "own": "+237671234567",
          "services": [["airtime", "Airtime"], ["power_token", "Prepaid electricity"], ["power_bill", "Electricity bill"], ["voucher", "Gift vouchers"], ["tv", "TV subscription"], ["data", "Mobile data"], ["internet", "Home internet"], ["water", "Water bill"], ["parking", "Parking"]],
          "providers": {"airtime": [["sa", "Sample Mobile A"], ["sb", "Sample Mobile B"]], "power_token": [["sp", "Sample Power"]], "power_bill": [["sp", "Sample Power"]], "voucher": [["sv", "Sample Vouchers"]], "tv": []},
          "offers": {"sa": [["a5", "5.00"], ["a10", "10.00"]], "sv": [["v10", "10.00"]]}, "kind": {"airtime": "open_or_offer", "power_token": "open", "power_bill": "due", "voucher": "offer", "tv": "offer"},
          "detail": {"airtime": "phone", "power_token": "meter", "power_bill": "account", "voucher": "none", "tv": "smart_card"}, "limits": {"least": "1.00", "most": "100.00"},
          "quotes": {"14209385": {"provider": "Sample Power", "holder": "A. S.", "fee": "0.10", "total": "20.10", "signs": []}, "14209386": {"refused": "es_n_check"}, "+237671234567": {"provider": "Sample Mobile A", "fee": "0.00", "total": "5.00", "signs": ["new_detail", "many_today"]}, "": {"provider": "Sample Vouchers", "fee": "0.00", "total": "10.00", "signs": ["nobody_asks"]}},
          "mine": [{"name": "Prepaid electricity, 20.10", "says": "delivered", "code": "1234 5678"}, {"name": "Airtime, 5.00", "says": "refunded"}]}
V_SESSIONS = [["1", "1", "1", "1", "1", "x", "1", "1", "1", "1"], ["1", "2", "1", "abc", "20", "14209386", "1", "0", "14209385", "1", "1"], ["1", "3", "1", "14209385", "0", "0", "0", "0", "2", "1", "0", "2", "0", "0", "0"],
              ["1", "4", "1", "1", "0", "1", "1", "1"], ["1", "9", "1", "0", "0", "9", "00", "7"], ["1", "5", "0", "1", "2", "3", "7", "0", "0", "0", "0"]]


def build_provider():
    """Scripted Pay a provider sessions on a basic phone: every way through, back, typed amounts, a refusal and past purchases."""
    D = V_DATA
    ctx = {"say": D["say"].get, "own": D["own"], "services": lambda: D["services"], "providers": lambda s: D["providers"].get(s, []), "offers": lambda s, p: D["offers"].get(p, []), "kind": lambda s: D["kind"].get(s, "offer"), "detail": lambda s: D["detail"].get(s, "account"),
           "limits": lambda s, p: D["limits"], "minor": lambda t: int(t) * 100 if t.isdigit() else None, "quote": lambda s: D["quotes"].get(s["detail"], {"refused": "es_n_not_known"}), "asked": lambda s: "waiting", "mine": lambda: D["mine"]}
    out = []
    for inputs in V_SESSIONS:
        st = C.provider_start(); steps = [{"input": None, "page": C.provider_page(st, ctx), "ends": False, "action": None}]
        for x in inputs:
            st, ends, action = C.provider_step(st, x, ctx); steps.append({"input": x, "page": C.provider_page(st, ctx), "ends": ends, "action": action})
            if ends: break
        out.append(steps)
    return {**D, "latest": C.PV_LATEST, "sessions": out}


P_CTX = {"place": "North Clinic", "asks_year": True, "can_wait": True, "minutes": 30, "due": ["A", "C"],
         "plan": [{"id": "A", "name": "Sample A", "how": "1 tablet, after food", "times": ["8:00", "20:00"]}, {"id": "B", "name": "Sample B", "how": "1 tablet", "times": ["8:00"]},
                  {"id": "C", "name": "Sample C", "how": "2 drops", "times": ["8:00", "14:00", "20:00"]}]}
P_YEAR = "1961"
P_SESSIONS = [["plan", {}, ["1", "1961", "2", "1", "3"]], ["plan", {}, ["1", "1961", "9", "3", "2", "2", "2"]], ["plan", {}, ["1", "1960", "1959"]], ["plan", {}, ["1", "1960", "1961", "2"]],
              ["plan", {}, ["2"]], ["plan", {}, ["", "", ""]], ["plan", {}, ["5", "", "1", "", "", "x"]], ["plan", {"asks_year": False}, ["1", "2", "1", "3"]],
              ["dose", {"asks_year": False}, ["1", "1", "1"]], ["dose", {"asks_year": False}, ["1", "1", "2"]], ["dose", {"asks_year": False, "can_wait": False}, ["1", "2", "1"]],
              ["dose", {"asks_year": False}, ["1", "7", "3"]], ["dose", {}, ["1", "1961", "2", "2"]]]


def build_plan():
    out = []
    for kind, more, keys in P_SESSIONS:
        ctx = {**P_CTX, **more, "year": lambda t: t == P_YEAR}
        st = C.plan_start(kind)
        steps = [{"input": None, "page": C.plan_page(st, ctx), "ends": False, "action": None}]
        for x in keys:
            st, ends, action = C.plan_step(st, x, ctx)
            steps.append({"input": x, "page": C.plan_page(st, ctx), "ends": ends, "action": action})
            if ends:
                break
        out.append({"kind": kind, "more": more, "steps": steps})
    return {"ctx": P_CTX, "year": P_YEAR, "sessions": out}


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


OW_W = {"a": {"name": "Van 7", "place": "Depot", "km": 0, "min": 4, "moving": False, "theft": False}, "b": {"name": "Truck 2", "place": "Depot", "km": 14, "min": 1, "moving": True, "theft": False},
        "c": {"name": "Bus 3", "place": None, "km": None, "min": 90, "moving": False, "theft": True}, "d": {"name": "Moto 4", "place": None, "km": None, "min": None, "moving": False, "theft": False}}
OW_CTX = {"vehicles": [["a", "Van 7"], ["b", "Truck 2"], ["c", "Bus 3"], ["d", "Moto 4"]] + [[f"e{i}", f"Car {i}"] for i in range(5, 11)], "names": {"stolen": "It has been stolen", "sure": "Yes, switch theft mode on"}, "left": 2, "where": {**OW_W, **{f"e{i}": dict(OW_W["a"], name=f"Car {i}") for i in range(5, 11)}}}
OW_SESSIONS = [["1111", PIN, "1", "0", "2", "1", "0", "1", "1"], [PIN, "9", "2", "00", "9", "0", "3", "1", "0", "4", "0", "7", "9", "3", "0", "0"], [DURESS, "1", "0"], ["9999"], ["0"]]


def build_own():
    """Where is my vehicle?: a wrong PIN, near and far, moving and standing, no place, no position, theft mode after a second yes, more than one page, the duress PIN and a locked PIN."""
    ctx, out = dict(OW_CTX, where=lambda i: OW_CTX["where"][i], pin=lambda t: {PIN: "ok", DURESS: "duress", "9999": "locked"}.get(t, "wrong")), []
    for inputs in OW_SESSIONS:
        st = C.own_start(); steps = [{"input": None, "page": C.own_page(st, ctx), "ends": False, "action": None}]
        for x in inputs:
            st, ends, action = C.own_step(st, x, ctx); steps.append({"input": x, "page": C.own_page(st, ctx), "ends": ends, "action": action})
        out.append(steps)
    return {"ctx": OW_CTX, "pin": PIN, "duress": DURESS, "locked": "9999", "sessions": out}


FAM_CTX = {"things": [["a", "Ana", "learner"], ["b", "Ben", "learner"], ["h", "River House A1", "home"], ["g", "Hill House 2", "home"]], "left": 2, "urgent": ["gas", "flood"], "kinds": [["gas", "Gas smell"], ["flood", "Water coming in"]] + [[f"k{i}", f"Kind {i}"] for i in range(3, 11)],
           "names": {"card": "Report card", "work": "Homework", "pay": "Pay", "report": "Report a problem", "repairs": "My repairs", "yes": "Yes"},
           "facts": {"a": {"day": "present", "card": 74, "owed": "$ 40.00", "due": "30 Sep", "pays": True, "repairs": [], "work": [["Fractions", "Half of a cake is one of two equal parts. " * 6], ["زراعة", "النبات يحتاج إلى الماء والضوء " * 4]] + [[f"Unit {i}", "Read it."] for i in range(3, 11)]}, "b": {"day": "none", "card": None, "owed": None, "due": "", "pays": True, "repairs": [], "work": []},
                     "h": {"day": "none", "card": None, "owed": "$ 900.00", "due": "5 Jan", "pays": True, "repairs": [["Plumbing", "Given out"]], "work": []}, "g": {"day": "none", "card": None, "owed": "$ 90.00", "due": "5 Jan", "pays": False, "repairs": [], "work": []}}}
FAM_SESSIONS = [["1111", PIN, "1", "1", "0", "2", "1"], [PIN, "2", "1", "0", "3", "2", "9", "9", "0", "1", "0", "1", "1"], [PIN, "3", "3", "0", "1", "00", "4", "1", "4", "1"], [DURESS, "1", "0"], ["9999"], ["0"], [PIN, "4", "1", "0", "0", "0"], [PIN, "1", "2", "1", "9", "9", "9", "0", "0", "0", "0", "9", "1", "0", "2", "9", "00"], [PIN, "1", "2", "9", "2", "9", "0", "0", "0", "3"]]


def build_fam():
    """My family and my home: a wrong PIN, a child's day, the card, paying, a repair with danger first, more than one page, nothing to pay, the duress PIN and a locked PIN."""
    ctx, out = dict(FAM_CTX, facts=lambda i: FAM_CTX["facts"][i], pin=lambda t: {PIN: "ok", DURESS: "duress", "9999": "locked"}.get(t, "wrong")), []
    for inputs in FAM_SESSIONS:
        st = C.fam_start(); steps = [{"input": None, "page": C.fam_page(st, ctx), "ends": False, "action": None}]
        for x in inputs:
            st, ends, action = C.fam_step(st, x, ctx); steps.append({"input": x, "page": C.fam_page(st, ctx), "ends": ends, "action": action})
        out.append(steps)
    return {"ctx": FAM_CTX, "pin": PIN, "duress": DURESS, "locked": "9999", "sessions": out}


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
            "sms": [{"text": t, "parsed": C.parse_sms(t)} for t in SMS], "queue": build_queue(), "survey": build_survey(), "map": build_map(), "plan": build_plan(), "seats": build_seats(), "hire": build_hire(), "own": build_own(), "fam": build_fam(), "check": build_check(), "provider": build_provider(), "gate": build_gate(), "cctv": build_cctv(), "exchange": build_exchange(),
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
