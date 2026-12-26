"""Checks core/bookings_plus.py and ts/src/bookplus.ts against each other: contract/vectors/booking-plus.v1.json. The business of tools/bookings_vectors.py with rules,
last-minute offers, passes, gifts, questions and reviews; every act and what it answered. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import bookings as B  # noqa: E402
from core.bookings_plus import Plus  # noqa: E402
from tools.bookings_vectors import PEOPLE, ask_for, set_up, world  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "booking-plus.v1.json")
BOOK = ("add_place", "add_unit", "add_service", "add_session", "hold", "book", "paid", "cancel", "door", "no_show")


def case(seed, zone, day0, steps):
    r = random.Random(seed); start = B.at(day0, 480, zone); c, e = world(start); x, done, codes = Plus(e), [], {}
    def act(name, args, at=None):
        if at is not None: c.t = max(c.t, at)
        a = json.loads(json.dumps(args)); more = a.pop() if name == "add_service" else {}; out = getattr(e if name in BOOK else x, name)(*a, **more)
        if isinstance(out, dict) and out.get("code") and a and str(a[0]).startswith("bk"): codes[a[0]] = out["code"]
        done.append({"t": c.t, "do": name, "args": args, "out": json.loads(json.dumps(out))}); return out
    for name, args in set_up(zone, start): act(name, args)
    svcs, gifts = ["sv10", "sv10", "sv11", "sv11", "sv11", "sv12", "sv13", "sv14", "sv15"], []
    for k in range(steps):
        c.t += r.choice([20, 60, 300] if k % 7 else [3600, 14400]); m, svc = r.random(), r.choice(svcs); L = e.s["bookings"]; P_ = list(x.s["passes"]); cu = r.choice(["cu1", "cu2"]); by = r.choice(["ann", "max", "dee", "sam"])
        of = lambda *st: r.choice([i for i, b in L.items() if b["state"] in st] or ["bk0"])
        if m < .10: act("set_rules", [svc, r.choice([{"min_nights": 2}, {"max_nights": 2, "no_arrival": [r.randrange(0, 7)]}, {"notice_s": 7200}, {"ahead_days": 2}, {"arrive_max": 3}, {}, {"min_nights": 5, "max_nights": 2}, {"no_arrival": [0, 1, 2, 3, 4, 5, 6]}]), by])
        elif m < .15: act("set_last", [svc, r.choice([86400, 172800]), r.choice([0, 1500, 3333, 9500]), by])
        elif m < .20: act("prices", ["sv11" if r.random() < .8 else svc, B.date_of(c.t, zone), 6, r.randrange(1, 4), 2])
        elif m < .26: a = ask_for(r, "sv10", c.t, zone); act("repeat", [r.choice(["sv10", "sv10", "sv15", "sv11"]), a, r.choice([1, 7, 7, 3]), r.choice([2, 3, 1]), cu, "own_link", r.random() < .4])
        elif m < .34: act("sell_pass", [r.choice(["Ten", " "] if r.random() < .3 else ["Ten"]), r.choice([["sv10"], ["sv11", "sv10"], ["sv99"], ["sv10", "sv12", "sv15"]]), r.choice([1, 2, 5]), r.choice([2, 60, 365]), r.choice([0, 9000]), "EUR", cu, r.choice(["dee", "dee", "sam"])])
        elif m < .41 and P_: i = r.choice(P_); act("pass_paid", [i, r.choice([9000, 9000, 1]), r.choice(["t1", f"t{k}"])])
        elif m < .48: act("gift", [r.choice([2500, 5000, 20000, 0]), r.choice(["EUR", "EUR", "USD"]), r.choice([1, 90, 365]), f"g{k // 2}"]); gifts.append(f"g{k // 2}")
        elif m < .54 and x.s["gifts"]: i = r.choice(list(x.s["gifts"])); act("gift_paid", [i, x.s["gifts"][i]["amount"], f"q{i}"])
        elif m < .57: act("set_form", [svc, r.choice([[{"q": "Allergies?", "must": True}, {"q": "Note", "must": False}], [], [{"q": " ", "must": True}]]), by])
        elif m < .60: i = of("held", "confirmed"); act("answer", [i, r.choice([0, 1, 2]), r.choice(["ref-1", ""]), r.choice([L.get(i, {}).get("customer", "z"), "dee", "cu9"])]); act("missing", [i])
        elif m < .66 and gifts: act("use_gift", [of("held"), r.choice(gifts), r.choice([f"rest{k}", None])]); gifts.append(f"rest{k}")
        elif m < .70: act("gift_back", [r.choice([i for i, b in L.items() if b["owed_back"]] or [of("cancelled", "released")]), f"back{k}"]); gifts.append(f"back{k}")
        elif m < .76: act("cancel", [(i := r.choice([j for j, b in L.items() if b["state"] == "confirmed" and b["from"] > c.t] or [of("held")])), "customer", L.get(i, {}).get("customer", "z")])
        elif m < .82:
            i = r.choice([j for j in codes if L[j]["state"] == "confirmed"] or ["bk0"])
            if i in L: act("door", [codes[i], "pl1", "dee"], L[i]["from"] if r.random() < .6 else None); act("review", [i, r.randrange(0, 7), r.choice([None, "ref-2"]), L[i]["customer"]]); act("reply", [i, r.choice(["ref-3", " "]), r.choice(["dee", "sam"])])
        elif m < .82 + .015: act("stars", [svc])
        elif m < .855:
            d = lambda n: B.day_plus(B.date_of(c.t, zone), n).replace("-", ""); n = r.randrange(1, 9); E = "BEGIN:VEVENT\r\n%s\r\nEND:VEVENT\r\n"
            rows = [f"UID:a{n}\r\nDTSTART;VALUE=DATE:{d(n)}\r\nDTEND;VALUE=DATE:{d(n + 2)}", f"UID:b{n}\r\nDTSTART:{d(n)}T101500Z\r\nDURATION:PT1H30M", f"UID:c\r\nDTSTART;TZID=Asia/Tokyo:{d(3)}T080000\r\nDTEND;TZID=\"Asia/Tokyo\":{d(3)}T0930\r\n 00", "UID:d\r\nDTSTART:20270231T100000Z\r\nDURATION:P1D", f"UID:e\r\nSTATUS:CANCELLED\r\nDTSTART:{d(1)}T080000Z\r\nDURATION:P1W", f"DTSTART;TZID=No/Where:{d(2)}T080000\r\nDURATION:P1D"]
            act("read_calendar", [r.choice(["un5", "un2", "un6", "un99"]), "other.example", ("BEGIN:VCALENDAR\r\n" if r.random() < .9 else "") + "".join(E % x for x in r.sample(rows, r.randrange(0, 6))) + "END:VCALENDAR\r\n", r.choice(["dee", "max", "sam"])])
        else:
            got = act("hold", [svc, ask_for(r, svc, c.t, zone), cu, "lynkbooking", False, None])
            if got["ok"]:
                y = r.random(); mine = [i for i in P_ if x.s["passes"][i]["customer"] == cu and (x.s["passes"][i]["paid"] or r.random() < .2) and (svc in x.s["passes"][i]["services"] or r.random() < .2)] or P_; good = [g for g in gifts if (z := x._gift(g)) and z["paid"] and not z["used"]]
                if y < .45 and mine: i = r.choice(mine[-3:]); act("use_pass", [got["id"], i]); act("use_pass", [got["id"], i])
                elif y < .65 and good: act("use_gift", [got["id"], r.choice(good), r.choice([f"rest{k}", f"rest{k}", None])]); gifts.append(f"rest{k}")
                elif y < .7: act("paid", [got["id"], max(1, got["quote"]["total"]), f"p{k}"])
                elif y < .9: act("book", [got["id"]])
        if k % 30 == 29 or k == steps - 1: done[-1]["all"] = {"bookings": [[b["id"], b["state"], b["pass"], b["owed_back"], e.paid_in(b)] for b in L.values()], "left": [[i, x.uses_left(i)] for i in x.s["passes"]], "busy": len(e.s["busy"]), "gifts": [[g["id"], g["amount"], g["paid"], g["used"], g["until"]] for g in x.s["gifts"].values()], "stars": [x.stars(v) for v in sorted(e.s["services"])]}
    return {"zone": zone, "steps": done}


def build(): return {"$comment": "Made by tools/booking_plus_vectors.py from core/bookings_plus.py; ts/test/bookplusvectors.test.ts holds ts/src/bookplus.ts against it.", "people": PEOPLE, "cases": [case(5, "Europe/Paris", "2027-03-25", 330), case(23, "America/Sao_Paulo", "2027-01-11", 330), case(41, "Asia/Kolkata", "2027-06-07", 330)]}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/booking-plus.v1.json is not what tools/booking_plus_vectors.py makes")
    open(OUT, "w", encoding="utf-8").write(text); print("wrote contract/vectors/booking-plus.v1.json", len(text) // 1024, "KB")
