"""Checks core/bookings.py and ts/src/booklive.ts against each other: contract/vectors/bookings.v1.json. Two businesses over some days, every
act and what it answered, made with a fixed row of chances so every rule meets every other. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import bookings as B  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "bookings.v1.json")
PEOPLE = {"ann": "owner", "max": "manager", "dee": "desk", "sam": "staff"}
ADDS = [{"kind": "drink", "name": "Drink", "price": 350, "per": "guest", "most": 2}, {"kind": "photo", "name": "Photo", "price": 1999, "per": "order", "most": 3}, {"kind": "cot", "name": "Cot", "price": 700, "per": "night", "most": 1}]
HOURS = [[[540, 720], [780, 1080]]] * 5 + [[[600, 840]], []]


class Clock:
    def __init__(s, t): s.t, s.n = t, 0
    def now(s): return s.t
    def code(s): s.n += 1; return f"C{s.n}"


def world(t):
    c = Clock(t); return c, B.Bookings(PEOPLE, c.now, c.code, lambda x: f"d:{x}")


def set_up(zone, start):
    """The same business in every case: a salon, a small hotel, tables, a bus, a class, a hall hired by the hour."""
    return [["add_place", ["Main", zone, "ann"]], ["add_place", ["", zone, "ann"]], ["add_place", ["Other", "No/Where", "ann"]], ["add_place", ["Other", zone, "sam"]],
            ["add_unit", ["pl1", "Ann", "person", "ann", 1, HOURS]], ["add_unit", ["pl1", "Ben", "person", "max", 1, None]], ["add_unit", ["pl1", "Chair", "thing", "ann", 1, None]],
            ["add_unit", ["pl1", "Room 1", "room", "ann", 2, None]], ["add_unit", ["pl1", "Room 2", "room", "ann", 4, None]], ["add_unit", ["pl1", "Table 1", "table", "ann", 2, None]], ["add_unit", ["pl1", "Table 2", "table", "ann", 2, None]], ["add_unit", ["pl1", "Hall", "space", "ann", 80, None]],
            ["add_service", ["ann", "pl1", "Cut", "time", "appointment", 2500, "EUR", {"minutes": 45, "after": 15, "needs": [["un2", "un3"], ["un4"]], "late_bp": 5000, "no_show_bp": 10000, "codes": {"TEN": 1000}, "adds": ADDS}]],
            ["add_service", ["ann", "pl1", "Room", "nights", "stay", 8000, "EUR", {"needs": [["un5", "un6"]], "rule": "standard", "late_bp": 10000, "deposit_bp": 2000, "adds": ADDS, "seasons": [{"from": "2027-03-26", "to": "2027-03-30", "days": None, "minutes": None, "bp": 15000}], "long_hold_s": 7200}]],
            ["add_service", ["ann", "pl1", "Dinner", "table", "table", 0, "EUR", {"minutes": 90, "step": 30, "needs": [["un7", "un8"]], "joins": [["un7", "un8"]]}]],
            ["add_service", ["max", "pl1", "Bus", "seats", "transport", 1500, "EUR", {"cash": False, "rule": "fixed", "groups": {"child": 5000, "senior": 7500}, "per_person": 4}]],
            ["add_service", ["ann", "pl1", "Yoga", "class", "class", 1200, "EUR", {"approve": True}]],
            ["add_service", ["ann", "pl1", "Hall", "thing", "space", 3333, "EUR", {"per": "hour", "needs": [["un9"]], "before": 30, "after": 30, "deposit_bp": 3000}]],
            ["add_service", ["ann", "pl1", "Bad", "time", "stay", 1, "EUR", {}]], ["add_service", ["ann", "pl1", "Bad", "time", "appointment", 1, "EUR", {}]],
            ["add_session", ["max", "sv13", start + 3 * 86400, 120, 0, ["1A", "1B", "2A", "2B", "3A", "3B"]]], ["add_session", ["max", "sv14", start + 2 * 86400, None, 3, None]], ["add_session", ["max", "sv14", start - 1, None, 3, None]], ["add_session", ["max", "sv13", start + 86400, 60, 5, None]]]


def adds_for(r): return [{"kind": k, "n": r.randrange(1, 4)} for k in r.sample(["drink", "photo", "cot", "nope"] if r.random() < .2 else ["drink", "photo", "cot"], r.randrange(1, 3))]


def ask_for(r, svc, now, zone):
    a = bare_ask(r, svc, now, zone)
    if svc in ("sv10", "sv11") and (now // 5) % 3 == 0: a["adds"] = adds_for(random.Random(now))
    return a


def bare_ask(r, svc, now, zone):
    d = B.day_plus(B.date_of(now, zone), r.randrange(0, 5))
    if svc == "sv11": return {"date": d, "nights": r.randrange(0, 4), "guests": r.randrange(1, 6)}
    if svc == "sv13": n = r.randrange(1, 4); return {"session": "ss16", "seats": r.sample(["1A", "1B", "2A", "2B", "3A", "3B"], n if r.random() < .9 else 1), "guests": n, "groups": {"child": 1} if r.random() < .3 else {}}
    if svc == "sv14": return {"session": "ss17", "guests": r.randrange(1, 3)}
    a = {"start": B.at(d, r.randrange(8 * 4, 20 * 4) * 15, zone), "guests": r.randrange(1, 5) if svc == "sv12" else 1}
    if svc == "sv10" and r.random() < .3: a["prefer"] = r.choice(["un2", "un3"])
    if svc == "sv10" and r.random() < .2: a["code"] = r.choice(["TEN", "NOPE"])
    if svc == "sv15": a["minutes"] = r.choice([60, 90, 135])
    return a


def case(seed, zone, day0, steps):
    r = random.Random(seed); start = B.at(day0, 480, zone); c, e = world(start); done, codes = [], []
    def act(name, args, at=None):
        if at is not None: c.t = at
        a = json.loads(json.dumps(args)); x = a.pop() if name == "add_service" else {}; out = getattr(e, name)(*a, **x)
        if isinstance(out, dict) and out.get("code"): codes.append(out["code"])
        done.append({"t": c.t, "do": name, "args": args, "out": json.loads(json.dumps(out))}); return out
    for name, args in set_up(zone, start): act(name, args)
    for k in range(steps):
        c.t += r.choice([5, 60, 60, 300, 900] if k % 9 else [3600, 14400, 21600]); B_ = list(e.s["bookings"]); W = list(e.s["waits"]);         svc = r.choice(["sv10", "sv10", "sv11", "sv11", "sv12", "sv12", "sv13", "sv13", "sv14", "sv15"]); m = r.random()
        want = lambda b: b["state"] == ("asked" if .40 <= m < .46 else "no_show" if .65 <= m < .69 else "held" if m < .36 or .885 <= m < .91 else "confirmed") if not .36 <= m < .40 else b["owed_back"] > 0
        fit = [x for x in B_ if (e.get(x)["clash"] if .95 <= m < .96 else want(e.get(x)) and (m < .62 or m >= .65 or e.get(x)["from"] + 900 <= c.t))]; i = r.choice(fit if fit and r.random() < .8 else B_ or ["bk0"]); b = e.get(i) or {}; who = b.get("customer", "x") if r.random() < .85 else "cu9"; owed = b.get("owed_back", 0); q = b.get("quote", {})
        if m < .30:
            got = act("hold", [svc, ask_for(r, svc, c.t, zone), r.choice(["cu1", "cu2", "cu3", "cu4"]), r.choice(B.R["sources"]), False, r.choice([None] * 5 + [60, 7200])])
            if got["ok"] and r.random() < .75: c.t += r.choice([1, 30]); act("book", [got["id"]]) if r.random() < .5 else act("paid", [got["id"], r.choice([got["quote"]["total"], got["quote"]["deposit"], got["quote"]["total"] + 500]) or 1, f"p{k}"])
        elif m < .36: act("paid", [i, max(1, q.get("total", 1) - (e.paid_in(b) if b else 0)), r.choice([f"p{k}", "p-again"])])
        elif m < .40: act("refunded", [i, max(1, owed if r.random() < .7 else owed + 1), f"r{k}"])
        elif m < .46: act("answer", [i, r.random() < .7, r.choice(["dee", "sam"])])
        elif m < .55: act("cancel", [i, *(["customer", who] if r.random() < .7 else ["business", r.choice(["dee", "sam"])])])
        elif m < .62: act("change", [i, {x: y for x, y in ask_for(r, b.get("service", "sv10"), c.t, zone).items() if x in ("start", "date", "nights", "seats", "guests")}, who if r.random() < .7 else "max"])
        elif m < .65: act("no_show", [i, "dee"])
        elif m < .67: act("dispute", [i, who])
        elif m < .69: act("settle", [i, r.random() < .5, r.choice(["ann", "max", "dee"])])
        elif m < .74: act("tick", [])
        elif m < .79: w = r.choice(["sv14", "sv13", svc]); act("wait", [w, ask_for(r, w, c.t, zone), r.choice(["cu5", "cu6"])])
        elif m < .80 and W: act("leave_wait", [r.choice(W), r.choice(["cu5", "cu6"])])
        elif m < .82: act("coming", [i, who])
        elif m < .86: act("door", [r.choice(codes) if codes else "C0", "pl1", r.choice(["dee", "dee", "sam"])], max(c.t, b.get("from", 0) - 3600) if r.random() < .15 else None)
        elif m < .87: act("self_in", [i, who])
        elif m < .885: seat = [x for x in B_ if e.get(x)["session"] and e.get(x)["state"] == "confirmed"]; i = r.choice(seat or [i]); b = e.get(i) or {}; who = b.get("customer", "x"); act("pass_on", [i, who, r.choice(["cu7", "cu1"]), r.choice([0, q.get("total", 0), 99999999])])
        elif m < .90: act("keep", [i, who])
        elif m < .91: act("name_hold", [i, "cu8"])
        elif m < .925: act("to_units", [i, [r.choice(["un5", "un6", "un7", "un2"]) for _ in b.get("units", ["x"])], "dee"])
        elif m < .935: t = c.t + r.randrange(0, 200000); act("block", ["dee", r.choice(["un2", "un5", "un7", "un99"]), t, t + r.choice([3600, 90000, 0]), "break", r.choice([None, "cal-1"])])
        elif m < .95:
            l = [{"key": f"k{k}-{j}", "service": s2, "ask": ask_for(r, s2, c.t, zone), "customer": f"cu{j}", "source": "front_desk", "t": c.t - 100 * j, "digest": f"d:off{k}-{j}"} for j, s2 in enumerate(["sv10", "sv13", "sv11"])]; act("join", [l + l[:1]])
        elif m < .96: act("settle_clash", [i, "cancel", "max"])
        elif m < .98: act("free", [r.choice(["sv10", "sv12", "sv15"]), B.day_plus(B.date_of(c.t, zone), r.randrange(0, 4)), r.randrange(1, 4)])
        else: act("day", ["pl1", B.day_plus(B.date_of(c.t, zone), r.randrange(0, 4)), r.choice(["sam", "cu1"])]); act("left", ["ss16"])
        o = random.Random(seed * 1000 + k)                           # its own row of chances, so the acts above stay as they were
        if o.random() < .25 and B_:
            i = o.choice([x for x in B_ if e.get(x)["service"] in ("sv10", "sv11") and e.get(x)["state"] == "confirmed"] or B_); act("change", [i, {"adds": adds_for(o)}, e.get(i)["customer"] if o.random() < .8 else "cu9"])
        if o.random() < .2:
            i = o.choice([x for x in B_ if e.get(x)["state"] == "checked_in"] or B_ or ["bk0"]); who = (e.get(i) or {}).get("customer", "x"); t = act("tip", [i, o.choice([0, 500, 500]), who if o.random() < .8 else "cu9"])
            if t["ok"]: act("paid", [i, o.choice([500, 500, 400]), f"tip{k}"])
        if k == steps - 15: [act("call_off", x) for x in (["ss16", "dee"], ["ss99", "ann"], ["ss16", "ann"], ["ss16", "max"])]; act("left", ["ss16"])
        if k % 40 == 39 or k == steps - 1: done[-1]["all"] = [e.status_for(x) | {"owed_back": e.get(x)["owed_back"], "units": e.get(x)["units"]} for x in e.s["bookings"]]
    return {"zone": zone, "steps": done}


def build(): return {"$comment": "Made by tools/bookings_vectors.py from core/bookings.py; ts/test/bookingsvectors.test.ts holds ts/src/booklive.ts against it.", "people": PEOPLE, "cases": [case(7, "Europe/Paris", "2027-03-26", 260), case(11, "America/New_York", "2027-11-05", 260), case(23, "Africa/Kigali", "2027-06-01", 200), case(5, "Australia/Lord_Howe", "2027-04-02", 120)]}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/bookings.v1.json is not what tools/bookings_vectors.py makes")
    open(OUT, "w", encoding="utf-8").write(text); print("wrote contract/vectors/bookings.v1.json", len(text) // 1024, "KB")
