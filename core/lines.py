"""Buses, trains and boats that run a line with stops, for the cloud (section 8; blueprint 64.12.12; catalog/lines.v1.json): seats sold by the stretch, fares, holds, tickets, the door,
passes, another vehicle, a closed stop, a missed connection, and luggage. The twin of ts/src/linelive.ts and of what ts/src/lineops.ts changes on a ticket; both must agree on every case of
contract/vectors/lines.v1.json (python3 tools/lines_vectors.py after a change). Everything is plain dicts, a traveller is only a reference, money is whole minor units and a ticket's
code is kept only as a digest."""
import json
import os
import re

from core.bookings import SAFE, at, date_of, no, share, weekday

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
L = json.load(open(os.path.join(ROOT, "catalog", "lines.v1.json"), encoding="utf-8"))
RULES = json.load(open(os.path.join(ROOT, "catalog", "bookings.v1.json"), encoding="utf-8"))
ADDS = ("car", "bed", "meal")                                                      # what comes with a ticket, goes along with it and is paid back with it
KINDS = ("routes", "vehicles", "trips", "tickets", "orders", "passes", "bags", "contracts", "costs", "asked")

RAIL = ("platforms", "staff", "ramps", "helps", "claims")                       # small notes of a company, kept together


def whole(n, least=0): return isinstance(n, int) and not isinstance(n, bool) and least <= n <= SAFE
def shares(amount, bps):
    """Shares of a price that meet, multiplied exactly and rounded once, half up."""
    n, d = amount, 1
    for b in bps: n *= b; d *= 10000
    return (n * 2 + d) // (2 * d)
def age_of(age): a = L["ages"]; return "baby" if age < a["lap_under"] else "child" if age < a["child_under"] else "senior" if age >= a["senior_from"] else "adult"
def _num(i): return int(i[2:])


class Lines:
    """touched names every record an act changed, as (kind, id)."""

    def __init__(s, people, now, code, digest, state=None):
        s.people, s.now, s._code, s._digest = people, now, code, digest
        s.s = state or {"n": 0, **{k: {} for k in KINDS}, "linked": {}, "resume": {}, "quiet": [], **{k: {} for k in RAIL}}
        s.made, s.touched, s.seen_full, s.on, s.by_trip, s.by_customer, s.keys, s.codes, s.held = [], set(), {}, {}, {}, {}, {}, {}, []
        for o in s.s["orders"].values():
            s.keys[o["key"]] = o["id"]; s.by_customer.setdefault(o["customer"], []).append(o)
            if o["state"] == "held": s.held.append(o["id"])
        for t in s.s["tickets"].values():
            s.by_trip.setdefault(t["trip"], []).append(t)
            if t["digest"]: s.codes[t["digest"]] = t["id"]
            if s._live(t) and s.s["orders"][t["order"]]["state"] != "released" and not t.get("off"): s._sit(t)

    # ---- small things
    def _id(s, p):
        """A new name. A desk that worked without internet brings its own numbers (services/lines.py), so one that is taken is passed over."""
        while True:
            s.s["n"] += 1; i = f"{p}{s.s['n']}"
            if all(i not in s.s[k] for k in KINDS): s.made.append(i); return i
    def may(s, who, what): return s.people.get(who) in L["roles"][what]
    def _t(s, kind, i): s.touched.add((kind, i))
    def _live(s, t): return t["state"] in ("live", "boarded")
    def ticket(s, i): return s.s["tickets"].get(i)
    def order(s, i): return s.s["orders"].get(i)
    def trip(s, i): return s.s["trips"].get(i)
    def route(s, t): return s.s["routes"][t["route"]]
    def end(s, t): return t["start"] + s.route(t)["stops"][-1]["min"] * 60
    def at(s, trip, stop, real=False): t = s.trip(trip); return t["start"] + s.route(t)["stops"][stop]["min"] * 60 + (t["late_s"] if real else 0)

    # ---- what the operator sets up
    def _fare_ok(s, n, upto): return isinstance(upto, list) and len(upto) == n and upto[0] == 0 and all(whole(x) and (i == 0 or x >= upto[i - 1]) for i, x in enumerate(upto))
    def add_route(s, r, by):
        if not s.may(by, "set_up"): return no("not_allowed")
        if len(r["stops"]) < 2 or any(i > 0 and x["min"] <= r["stops"][i - 1]["min"] for i, x in enumerate(r["stops"])): return no("stops")
        if not r["fares"] or any(not s._fare_ok(len(r["stops"]), f["upto"]) for f in r["fares"]): return no("fare")
        i = s._id("rt"); s.s["routes"][i] = {**r, "id": i, "fares": sorted(r["fares"], key=lambda f: f["from"])}; s._t("routes", i); return {"ok": True, "id": i}
    def set_fares(s, route, start, upto, by):
        r = s.s["routes"].get(route)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not r or not s._fare_ok(len(r["stops"]), upto) or start < s.now(): return no("fare")
        r["fares"] = sorted([f for f in r["fares"] if f["from"] != start] + [{"from": start, "upto": list(upto)}], key=lambda f: f["from"]); s._t("routes", route); return {"ok": True}
    def set_pass(s, route, trips, pays, by):
        """A pass for many trips on this line: so many trips for the price of fewer; 0 trips: no pass any more. Passes sold before stay good."""
        r = s.s["routes"].get(route)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not r: return no("no_route")
        if trips != 0 and (not whole(trips, 2) or trips > 100 or not whole(pays, 1) or pays >= trips): return no("not_whole")
        r["rules"] = {**r["rules"], "pass": {"trips": trips, "pays": pays} if trips else None}; s._t("routes", route); return {"ok": True}
    def set_offer(s, route, x, by):
        """The kinds of ticket this line sells beside the usual one, as a share more or less, and what its vehicles have."""
        r = s.s["routes"].get(route); O = L["offer"]
        if not s.may(by, "set_up"): return no("not_allowed")
        if not r: return no("no_route")
        if set(x["kinds"]) != set(O["kinds"]) or any(n is not None and (isinstance(n, bool) or not isinstance(n, int) or not O["kinds"][k][0] <= n <= O["kinds"][k][1]) for k, n in x["kinds"].items()): return no("not_whole")
        if len(set(x["facts"])) != len(x["facts"]) or set(x["facts"]) - set(O["facts"]): return no("facts")
        codes = x.get("codes")                                                      # a code of the company, in capitals: how much less; a card such as a student's stays as it is
        if codes is not None and any(not re.fullmatch("[A-Z0-9]{3,20}", c) or isinstance(n, bool) or not isinstance(n, int) or not 1 <= n <= 10000 for c, n in codes.items()): return no("code")
        if codes is not None: r["rules"] = {**r["rules"], "codes": {**{c: n for c, n in r["rules"]["codes"].items() if c != c.upper()}, **codes}}
        if x.get("later", False) not in (True, False): return no("not_whole")
        if "later" in x: r["rules"] = {**r["rules"], "later": x["later"]}                # booked without money today, paid before free cancelling ends
        if "co2" in x:                                                                # grams for one person on the whole line, as the company itself says; None: it says nothing
            if x["co2"] is not None and (isinstance(x["co2"], bool) or not isinstance(x["co2"], int) or not 1 <= x["co2"] <= 1_000_000): return no("not_whole")
            r["rules"] = {**r["rules"], "co2": x["co2"]}
        r["rules"] = {**r["rules"], "kinds": dict(x["kinds"]), "facts": list(x["facts"])}; s._t("routes", route); return {"ok": True}
    def set_joined(s, route, on, by):
        """This line is also sold together with other companies' lines, as one journey. Who comes too late because of the first company gets a free seat on this line's next trip."""
        r = s.s["routes"].get(route)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not r: return no("no_route")
        r["rules"] = {**r["rules"], "joined": on is True}; s._t("routes", route); return {"ok": True}
    def _seats_ok(s, seats): return bool(seats) and len({x["no"] for x in seats}) == len(seats)
    def add_vehicle(s, v, by):
        if not s.may(by, "set_up"): return no("not_allowed")
        if not s._seats_ok(v["seats"]): return no("seats")
        if not v["lift"] and any(x["kind"] == "wheelchair" for x in v["seats"]): return no("no_lift")
        i = s._id("ve"); s.s["vehicles"][i] = {**v, "id": i}; s._t("vehicles", i); return {"ok": True, "id": i}
    def refit(s, i, seats, lift, why, by):
        """Other seats in the same vehicle: only after a real change to it, and never while somebody on a coming trip would lose their seat."""
        v = s.s["vehicles"].get(i)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not v: return no("no_route")
        if not why.strip(): return no("reason")
        if not s._seats_ok(seats): return no("seats")
        if not lift and any(x["kind"] == "wheelchair" for x in seats): return no("no_lift")
        by_no, who = {x["no"]: x for x in seats}, []
        for t in s.s["trips"].values():
            if t["vehicle"] != i or t["state"] != "planned" or s.end(t) <= s.now(): continue
            for x in s.by_trip.get(t["id"], []):
                if x["seat"] and s._live(x) and s.order(x["order"])["state"] != "released" and (x["seat"] not in by_no or s.seat_no(t, by_no[x["seat"]], x) is not None): who.append(x["id"])
        if who: return no("lose", who=",".join(who))
        v["seats"], v["lift"] = list(seats), lift; s._t("vehicles", i); return {"ok": True, "id": i}
    def add_trip(s, x, by):
        r = s.s["routes"].get(x["route"])
        if not s.may(by, "set_up"): return no("not_allowed")
        if not r or x["vehicle"] not in s.s["vehicles"]: return no("no_route")
        start = at(x["date"], x["minute"], r["stops"][0]["zone"]); i = s._id("tr"); t = {"id": i, "route": r["id"], "vehicle": x["vehicle"], "driver": x["driver"], "start": start, "state": "planned", "closed": [], "late_s": 0, "left": {}, **({"number": x["number"].strip()[:8]} if isinstance(x.get("number"), str) and x["number"].strip() else {})}; end = start + r["stops"][-1]["min"] * 60
        if any(o["vehicle"] == x["vehicle"] and o["state"] == "planned" and o["start"] < end and s.end(o) > start for o in s.s["trips"].values()): return no("vehicle_busy")
        if s.wheel(x["driver"], x["date"], t) > r["rules"]["drive_max_min"]: return no("driver_hours")
        s.s["trips"][i] = t; s._t("trips", i); return {"ok": True, "id": i}
    def wheel(s, driver, date, more=None):
        seen = {}                                                               # the parts of one train are driven once
        for t in [*s.s["trips"].values(), *([more] if more else [])]:
            if t["driver"] == driver and t["state"] == "planned" and date_of(t["start"], s.route(t)["stops"][0]["zone"]) == date: k = (t["number"], t["start"]) if t.get("number") else t["id"]; seen[k] = max(seen.get(k, 0), s.route(t)["stops"][-1]["min"])
        return sum(seen.values())
    def parts(s, trip):
        """The other parts of a train that divides, with the last stop they share."""
        t = s.trip(trip); mine = s.route(t); out = []
        for o in s.s["trips"].values() if t.get("number") else ():
            r = s.route(o)
            if o["id"] == trip or o.get("number") != t["number"] or o["start"] != t["start"] or o["state"] != "planned" or r["company"] != mine["company"]: continue
            n = 0
            while n < min(len(r["stops"]), len(mine["stops"])) and r["stops"][n]["name"] == mine["stops"][n]["name"]: n += 1
            if n: out.append({"trip": o["id"], "stop": n - 1})
        return out
    def late(s, trip, seconds, by):
        t = s.trip(trip)
        if not s.may(by, "crew"): return no("not_allowed")
        if not t or t["state"] != "planned" or not whole(seconds): return no("no_trip")
        for p in s.parts(trip):
            if s.now() < s.at(trip, p["stop"]): s.trip(p["trip"])["late_s"] = seconds; s._t("trips", p["trip"])        # until they part, the parts are late together
        t["late_s"] = seconds; s._t("trips", trip); return {"ok": True}

    # ---- seats by the stretch
    def _seated(s, trip, seat): return s.on.get(trip, {}).get(seat, [])
    def seat_free(s, trip, seat, a, z, but=()): return all(x["id"] in but or x["to"] <= a or x["from"] >= z for x in s._seated(trip, seat))
    def _around(s, trip, seat, a, z, last):
        lo, hi = 0, last
        for x in s._seated(trip, seat):
            if x["to"] <= a: lo = max(lo, x["to"])
            if x["from"] >= z: hi = min(hi, x["from"])
        return a - lo + hi - z
    def seat_no(s, trip, seat, p):
        if seat["kind"] == "wheelchair": return None if p.get("chair") else "wheelchair"
        if p.get("chair"): return "needs_place"
        if seat["kind"] == "women" and not p.get("woman"): return None if s.route(trip)["rules"]["women"] == "choice" and s.now() >= trip["start"] - L["women"]["release_min"] * 60 else "women"
        return None
    def free(s, trip, a, z, p=None, taken=()):
        t = s.trip(trip); last = len(s.route(t)["stops"]) - 1; p = p or {}
        l = [x for x in s.s["vehicles"][t["vehicle"]]["seats"] if x["no"] not in taken and s.seat_no(t, x, p) is None and s.seat_free(trip, x["no"], a, z)]
        return sorted(l, key=lambda x: (1 if x["kind"] == "normal" else 0, x["add"], s._around(trip, x["no"], a, z, last)))
    def _sit(s, t):
        t.pop("off", None)
        if t["seat"]: s.on.setdefault(t["trip"], {}).setdefault(t["seat"], []).append(t)
    def _rise(s, t):
        """No seat any more. Whoever still has a ticket is marked, so that a restart does not seat them again."""
        if t["seat"]: s.on.setdefault(t["trip"], {})[t["seat"]] = [x for x in s._seated(t["trip"], t["seat"]) if x is not t]
        t["off"] = True; s._t("tickets", t["id"])
    def _add(s, t): s.s["tickets"][t["id"]] = t; s.by_trip.setdefault(t["trip"], []).append(t); s._sit(t); s._t("tickets", t["id"])
    def aboard(s, trip): return sorted((t for t in s.by_trip.get(trip, []) if s._live(t) and s.order(t["order"])["state"] == "confirmed"), key=lambda t: (s.order(t["order"])["made"], _num(t["id"])))

    # ---- the price
    def price(s, trip, a, z, p, add, code="", t=None):
        t = s.now() if t is None else t; x = s.trip(trip); r = s.route(x); R = r["rules"]; f = ([y for y in r["fares"] if y["from"] <= t] or r["fares"][:1])[-1]; date = date_of(s.at(trip, a), r["stops"][a]["zone"]); base = f["upto"][z] - f["upto"][a] + (0 if p.get("lap") else add); out = []
        def put(what, bp):
            if bp is not None and bp != 10000: out.append({"what": what, "bp": bp})
        put("season", next((y["bp"] for y in R["seasons"] if y["from"] <= date <= y["to"]), None)); put("day", R["weekdays"].get(str(weekday(date)))); put("age", R["ages"].get(age_of(p["age"])))
        if R["early"] and s.at(trip, a) - t >= R["early"]["days"] * 86400: put("early", 10000 - R["early"]["bp"])
        if code in R["codes"]: put("code", 10000 - R["codes"][code])
        if R.get("full"): put("full", s._full(trip, R["full"], t))
        return {"base": base, "shares": out, "total": shares(base, [y["bp"] for y in out])}
    def fullness(s, trip):
        t = s.trip(trip); part = [0] * (len(s.route(t)["stops"]) - 1)
        for l in s.on.get(trip, {}).values():
            for k in l:
                for i in range(k["from"], k["to"]): part[i] += 1
        return max(part, default=0) * 10000 // len(s.s["vehicles"][t["vehicle"]]["seats"])
    def _full(s, trip, f, t):
        x = s.seen_full.get(trip)
        if x is None or x[0] < t: x = s.seen_full[trip] = (t, s.fullness(trip))
        bp = ([y["bp"] for y in f["steps"] if y["from_bp"] <= x[1]] or [10000])[-1]; return min(f["most_bp"], max(f["least_bp"], bp))
    def reseat(s, ticket, seat, by):
        t = s.ticket(ticket)
        if not t or not s.may(by, "crew") or not s._live(t): return no("state")
        if seat and not s.seat_free(t["trip"], seat, t["from"], t["to"], (ticket,)): return no("taken")
        s._rise(t); t["seat"] = seat; s._sit(t); return {"ok": True}
    def papers_missing(s, trip, a, z, p):
        r = s.route(s.trip(trip))
        if not r["papers"] or all(x.get("country") == r["stops"][a].get("country") for x in r["stops"][a:z + 1]): return []
        if not p.get("nation"): return ["nation"]
        return [n for n in r["papers"].get(p["nation"], r["papers"].get("*", [])) if n not in (p.get("papers") or [])]

    # ---- holding, paying, being booked
    def hold(s, trip, a, z, people, customer, key, source, payer=None, code="", t=None, kind=""):
        """Everyone of a booking gets a seat, or nobody. The same key again gives the same booking."""
        if key in s.keys: o = s.order(s.keys[key]); return {"ok": True, "id": o["id"], "total": o["total"]}
        s.sweep(); x = s.trip(trip)
        if not x or x["state"] != "planned": return no("no_trip")
        r = s.route(x)
        if not (0 <= a < z < len(r["stops"])): return no("stops")
        if a in x["closed"] or z in x["closed"]: return no("stop_closed")
        if s.now() > s.at(trip, a, True): return no("past")
        if not people: return no("people")
        if kind and (r["rules"].get("kinds") or {}).get(kind) is None: return no("kind")
        most = r["rules"]["per_person"]
        if most is not None:
            had = sum(1 for o in s.by_customer.get(customer, []) if o["state"] != "released" for k in o["tickets"] if (y := s.ticket(k))["trip"] == trip and s._live(y) and y["seat"])
            if had + sum(1 for p in people if not p.get("lap")) > most: return no("too_many")
        if sum(1 for p in people if p.get("lap")) > sum(1 for p in people if age_of(p["age"]) in ("adult", "senior")) or any(p.get("lap") and p["age"] >= L["ages"]["lap_under"] for p in people): return no("lap")
        for p in people:
            missing = s.papers_missing(trip, a, z, p)
            if missing: return no("papers", who=p["who"], missing=missing)
        taken, got, seats = set(), [], s.s["vehicles"][x["vehicle"]]["seats"]
        for p in sorted(people, key=lambda p: (not p.get("seat"), not p.get("chair"))):
            if p.get("lap"): got.append((p, None)); continue
            if p.get("seat"):
                seat = next((y for y in seats if y["no"] == p["seat"]), None)
                if not seat or p["seat"] in taken or not s.seat_free(trip, p["seat"], a, z): return no("taken", who=p["who"])
                why = s.seat_no(x, seat, p)
                if why: return no(why, who=p["who"])
            else: seat = next(iter(s.free(trip, a, z, p, taken)), None)
            if not seat: return no("needs_place" if p.get("chair") else "full", who=p["who"])
            taken.add(seat["no"]); got.append((p, seat))
        return s._book(trip, a, z, got, customer, key, source, payer, code, t, kind=kind)

    def stand(s, trip, a, z, people, customer, key, t):
        """A desk without internet sold it and gave the ticket already, and meanwhile the place is gone: it is kept, and the person is left out like somebody whose bus became smaller, and chooses."""
        x = s.trip(trip)
        if not x or not 0 <= a < z < len(s.route(x)["stops"]) or not people: return no("no_trip")
        seats = s.s["vehicles"][x["vehicle"]]["seats"]; got = [(p, None if p.get("lap") else next((y for y in seats if y["no"] == p.get("seat")), seats[0])) for p in sorted(people, key=lambda p: (not p.get("seat"), not p.get("chair")))]
        return s._book(trip, a, z, got, customer, key, "front_desk", None, "", t, off=True)

    def _book(s, trip, a, z, got, customer, key, source, payer, code, t, off=False, kind=""):
        r = s.route(s.trip(trip)); bp = r["rules"]["kinds"][kind] if kind else 0; i, made, tickets, total = s._id("or"), s.now() if t is None else t, [], 0; until = RULES["cancel"][r["rules"]["cancel"]]["free_until_s"]
        o = s.s["orders"][i] = {"id": i, "key": key, "company": r["company"], "customer": customer, "payer": payer or customer, "source": source, "tickets": tickets, "total": 0, "currency": r["currency"], "rule": r["rules"]["cancel"], "free_until": None if until is None else s.at(trip, a) - until,
                                "late_bp": 10000 if r["rules"]["cancel"] == "fixed" else r["rules"]["late_bp"], "state": "held", "until": s.now() + RULES["hold"]["pay_s"], "made": made, "paid": [], "back": [], "owed_back": 0, "extra": 0}
        if kind: o["kind"], o["kind_bp"], o["free_until"], o["late_bp"] = kind, bp, None if kind == "low" else s.at(trip, a), 10000
        if code in r["rules"]["codes"]: o["code"] = code
        for p, seat in got:
            k = s._id("tk"); price = s.price(trip, a, z, p, seat["add"] if seat else 0, code, made)["total"]; price = share(price, 10000 + bp) if bp else price; total += price; tickets.append(k)
            s._add({"id": k, "order": i, "trip": trip, "from": a, "to": z, "seat": seat["no"] if seat else None, "who": p["who"], "age": age_of(p["age"]), "woman": bool(p.get("woman")), "chair": bool(p.get("chair")), "nation": p.get("nation") or "", "price": price, "state": "live", "digest": "", "seen": None, "seen_by": None, "pass": None, "moved": None, "fee": 0})
            if off: s._rise(s.ticket(k))
        o["total"] = total; s.by_customer.setdefault(customer, []).append(o); s.held.append(i); s.keys[key] = i; s._t("orders", i); return {"ok": True, "id": i, "total": total}
    def paid_in(s, o): return sum(p["amount"] for p in o["paid"])
    def due(s, o): return sum(t["fee"] if t["state"] == "cancelled" else 0 if t["moved"] else t["price"] for t in map(s.ticket, o["tickets"])) + o["extra"]
    def settle(s, o): o["owed_back"] = max(0, s.paid_in(o) - sum(b["amount"] for b in o["back"]) - (0 if o["state"] == "released" else s.due(o))); s._t("orders", o["id"]); return o["owed_back"]
    def new_code(s, t):
        s.codes.pop(t["digest"], None); c = s._code(); t["digest"] = s._digest(c); s.codes[t["digest"]] = t["id"]; s._t("tickets", t["id"]); return c
    def _confirm(s, o): o["state"] = "confirmed"; s.held.remove(o["id"]); s._t("orders", o["id"]); return {k: s.new_code(s.ticket(k)) for k in o["tickets"]}
    def paid(s, order, amount, ref):
        """Only the provider's answer, written by the cloud, or cash taken by the desk or an agent. The same answer twice changes nothing."""
        o = s.order(order)
        if not o or not ref: return no("no_order")
        if any(p["ref"] == ref for p in o["paid"]): return {"ok": True, "id": order}
        if not whole(amount, 1): return no("not_whole")
        s.sweep(); o["paid"].append({"amount": amount, "ref": ref})
        if o["state"] == "released": return no("hold_over", owed_back=s.settle(o))
        codes = {"codes": s._confirm(o)} if o["state"] == "held" and s.paid_in(o) >= o["total"] and not o.get("waits") else {}
        if (w := o.pop("want", None)):                                               # a dearer trip that waited for its money: done now, or the money is owed back
            x = s.change(order, w["to"], True)
            if x["ok"] and x["now"] == w["now"]: s.change(order, w["to"])
        s.settle(o); return {"ok": True, "id": order, **codes}
    def goes(s, order):
        """Every part of a journey with several companies is paid now: this part is booked too."""
        o = s.order(order)
        if not o or not o.get("waits"): return no("state")
        o["waits"] = False; s._t("orders", order)
        return {"ok": True, "codes": s._confirm(o)} if o["state"] == "held" and s.paid_in(o) >= o["total"] else no("hold_over")
    def promise(s, order):
        """A part of a journey that is paid later: booked now, without money."""
        o = s.order(order); s.sweep()
        if not o or o["state"] != "held" or o["paid"]: return no("state")
        o["waits"] = False; s._t("orders", order); s._confirm(o); return {"ok": True}
    def agree(s, order, by):
        o = s.order(order)
        if not s.may(by, "desk"): return no("not_allowed")
        s.sweep()
        if not o or o["state"] != "held": return no("hold_over")
        return {"ok": True, "id": order, "codes": s._confirm(o)}
    def refunded(s, order, amount, ref):
        o = s.order(order)
        if not o or not whole(amount, 1): return no("not_whole")
        if any(b["ref"] == ref for b in o["back"]): return {"ok": True}
        if amount > o["owed_back"]: return no("too_much")
        o["back"].append({"amount": amount, "ref": ref}); s.settle(o); return {"ok": True}
    def sweep(s):
        out = []
        for i in list(s.held):
            o = s.order(i)
            if o["until"] > s.now(): continue
            o["state"] = "released"; s.held.remove(i); out.append(i)
            for k in o["tickets"]: s._rise(s.ticket(k))
            s.settle(o)
        return out
    def let_go(s, order):
        o = s.order(order)
        if o and o["state"] == "held": o["until"] = s.now(); s.sweep()
        return {"ok": True}

    # ---- cancelling and moving
    def _stop(s, t): s.codes.pop(t["digest"], None); t["digest"] = ""
    def cancel(s, ticket, by, who):
        """By the traveller the rule shown is kept; by the operator everything comes back. Luggage that was never handed in costs nothing."""
        t = s.ticket(ticket); o = t and s.order(t["order"]); s.follow()
        if not t or t["state"] != "live" or o["state"] != "confirmed": return no("state")
        if (not s.may(who, "desk")) if by == "operator" else who not in (o["customer"], t["who"]): return no("not_allowed")
        if by == "customer" and s.now() >= s.at(t["trip"], t["from"], True): return no("past")
        free = by == "operator" or (o["free_until"] is not None and s.now() <= o["free_until"]); t["fee"] = 0 if free else share(t["price"], o["late_bp"]) + sum(share(t[k]["price"], o["late_bp"]) for k in ADDS if t.get(k)); [s._off(t, k) for k in ADDS]; s._rise(t); t["state"] = "cancelled"; s._stop(t)
        if free and o.get("pass"): s.pass_back(o["pass"], t["trip"], t["who"])                       # the trip is on the pass again
        for b in [b for b in s.s["bags"].values() if b["ticket"] == ticket and not b["steps"]]: del s.s["bags"][b["id"]]; o["extra"] -= b["price"]; s._t("bags", b["id"])
        return {"ok": True, "fee": t["fee"], "owed_back": s.settle(o)}
    def costs(s, order):
        """What the traveller pays for giving all of it back now, and what comes back."""
        o = s.order(order); s.follow(); l = [t for t in map(s.ticket, o["tickets"]) if t["state"] == "live"] if o else []
        if not l or o["state"] != "confirmed" or any(s.now() >= s.at(t["trip"], t["from"], True) for t in l): return no("state")
        ids, free = {t["id"] for t in l}, o["free_until"] is not None and s.now() <= o["free_until"]; adds = [t[k]["price"] for t in l for k in ADDS if t.get(k)]; bags = sum(b["price"] for b in s.s["bags"].values() if b["ticket"] in ids and not b["steps"])
        fee = 0 if free else sum(share(t["price"], o["late_bp"]) for t in l) + sum(share(n, o["late_bp"]) for n in adds); had = s.paid_in(o) - sum(b["amount"] for b in o["back"]) - o["owed_back"]
        after = s.due(o) - sum(t["price"] for t in l) - sum(adds) - bags + fee; back = max(0, had - after); return {"ok": True, "fee": max(0, had - back), "back": back}
    def change(s, order, to, look=False):
        """The traveller takes another trip for all who still travel: as long as giving it back is free. A new whole price; `look` only tells it. All of them get a seat, or nothing changes."""
        o = s.order(order); s.follow(); l = [t for t in map(s.ticket, o["tickets"]) if s._live(t)] if o else []
        if not l or o["state"] != "confirmed" or o.get("pass") or any(t["state"] != "live" for t in l) or len({(t["trip"], t["from"], t["to"]) for t in l}) != 1: return no("state")
        if o["free_until"] is None or s.now() > o["free_until"]: return no("too_late")
        if any(t.get("car") or t.get("bed") for t in l): return no("with_car")
        trip, a, z = to["trip"], to["from"], to["to"]; x = s.trip(trip); r = x and s.route(x)
        if not x or x["state"] != "planned" or r["currency"] != o["currency"] or r["company"] != o["company"]: return no("no_trip")
        if not 0 <= a < z < len(r["stops"]): return no("stops")
        if a in x["closed"] or z in x["closed"]: return no("stop_closed")
        if s.now() > s.at(trip, a, True): return no("past")
        stay = (trip, a, z) == (l[0]["trip"], l[0]["from"], l[0]["to"])                    # the same trip: only for the lower price it has today
        ids, taken, got = {t["id"] for t in l}, set(), []; bags = sum(b["kg"] for b in s.s["bags"].values() if b["ticket"] in ids and (not b["steps"] or b["steps"][-1]["step"] != "given"))
        if trip == l[0]["trip"]:                                                      # other stops of the same trip: their own seats are free for them
            for t in l: s._rise(t)
        try:
            if not stay and bags and s.load(trip, a, z) + (0 if trip == l[0]["trip"] else bags) > s.s["vehicles"][x["vehicle"]]["hold_kg"]: return no("no_room")
            for t in sorted(l, key=lambda t: (not t["chair"], _num(t["id"]))):
                if not t["seat"]: got.append((t, None)); continue
                seat = next((y for y in s.s["vehicles"][x["vehicle"]]["seats"] if y["no"] == t["seat"]), None) if stay else next(iter(sorted((y for y in s.free(trip, a, z, t, taken)), key=lambda y: y["no"] != t["seat"])), None)
                if not seat: return no("full")
                taken.add(seat["no"]); got.append((t, seat))
        finally:
            if trip == l[0]["trip"]:
                for t in l: s._sit(t)
        A, meal = L["ages"], r["rules"].get("meal"); ages = {"baby": 0, "child": A["lap_under"], "adult": A["child_under"], "senior": A["senior_from"]}; bp = 10000 + o.get("kind_bp", 0)
        price = [share(s.price(trip, a, z, {"age": ages[t["age"]], "lap": not t["seat"]}, seat["add"] if seat else 0, o.get("code") or "")["total"], bp) for t, seat in got]; dinner = 0 if stay else sum((meal or 0) - t["meal"]["price"] for t in l if t.get("meal"))
        was = s.due(o); now = was - sum(t["price"] for t in l) + sum(price) + dinner; had = s.paid_in(o) - sum(b["amount"] for b in o["back"]) - o["owed_back"]; tell = {"ok": True, "id": order, "was": was, "now": now, "ask": max(0, now - had) if had else 0}
        if stay and now >= was: return no("same")
        if look: return tell
        if stay:
            for (t, _), n in zip(got, price): t["price"] = n; s._t("tickets", t["id"])
            o["total"] = now; s.settle(o); return tell
        for (t, seat), n in zip(got, price):
            s._rise(t); t["state"] = "moved"; s._stop(t); i = s._id("tk"); t["moved"] = i; s._t("tickets", t["id"])
            s._add({**t, "id": i, "trip": trip, "from": a, "to": z, "seat": seat["no"] if seat else None, "price": n, "state": "live", "moved": None, **({"meal": {"price": meal} if meal else None} if t.get("meal") else {})}); o["tickets"].append(i)
        until = RULES["cancel"][r["rules"]["cancel"]]["free_until_s"]; o["free_until"] = s.at(trip, a) if o.get("kind") else None if until is None else s.at(trip, a) - until; o["extra"] += dinner; o["total"] = now; s.follow(); s.settle(o); return tell
    def give(s, ticket, name, who):
        """The traveller gives a ticket to somebody else, or takes it back with an empty name. The old code stops at once and a new one is made. Over a border the papers belong to one person."""
        t = s.ticket(ticket); o = t and s.order(t["order"])
        if not o or o["customer"] != who or o["state"] != "confirmed" or o.get("pass") or t["state"] != "live" or s.now() >= s.at(t["trip"], t["from"], True): return no("state")
        if s.route(s.trip(t["trip"]))["papers"]: return no("papers")
        name = name.strip()
        if len(name) > 80: return no("name")
        t.pop("given", None)
        if name: t["given"] = name
        return {"ok": True, "id": ticket, "code": s.new_code(t)}
    def wants(s, order, to, now):
        """A dearer trip waits for its money; None: it was put aside."""
        o = s.order(order)
        if not o or o["state"] != "confirmed": return no("state")
        o.pop("want", None)
        if to is not None: o["want"] = {"to": dict(to), "now": now}
        s._t("orders", order); return {"ok": True}
    def due_at(s, t): return max(s.now(), s.at(t["trip"], s.s["resume"].get(t["id"], t["from"])))
    def next(s, ticket, after, any_company=False, need=1):
        t = s.trip(ticket["trip"]); r = s.route(t); a, z, out = r["stops"][s.s["resume"].get(ticket["id"], ticket["from"])]["name"], r["stops"][ticket["to"]]["name"], []
        for x in s.s["trips"].values():
            q = s.route(x); names = [y["name"] for y in q["stops"]]
            if x["id"] == t["id"] or x["state"] != "planned" or (not any_company and q["company"] != r["company"]) or a not in names or z not in names: continue
            i, j = names.index(a), names.index(z)
            if j <= i or i in x["closed"] or j in x["closed"]: continue
            when = s.at(x["id"], i)
            if when >= after and len(s.free(x["id"], i, j, ticket)) >= need: out.append({"trip": x["id"], "from": i, "to": j, "at": when})
        return sorted(out, key=lambda n: n["at"])
    def move_to(s, ticket, to, by):
        """Another trip at no cost, when the operator changed the first one. The old code stops and a new one is made."""
        t = s.ticket(ticket)
        if not t or not s.may(by, "desk") or not s._live(t): return no("state")
        seat = None
        if t["seat"]:
            l = s.free(to["trip"], to["from"], to["to"], t); seat = next((x for x in l if x["no"] == to.get("seat")), l[0] if l else None)
            if not seat: return no("full")
        s._rise(t); t["state"] = "moved"; s._stop(t); i = s._id("tk"); t["moved"] = i; n = {**t, "id": i, "trip": to["trip"], "from": to["from"], "to": to["to"], "seat": seat["no"] if seat else None, "state": "live", "digest": "", "seen": None, "seen_by": None, "moved": None}
        if (k := s.order(t["order"]).get("pass")):
            for u in s.s["passes"][k]["uses"]:
                if u["trip"] == t["trip"] and u["who"] == t["who"]: u["trip"] = to["trip"]; s._t("passes", k)
        s._add(n); s.order(t["order"])["tickets"].append(i); s._t("orders", t["order"]); off = s._no_room(n); return {"ok": True, "id": i, "code": s.new_code(n), **off}
    def on_top(s, ticket): t = s.ticket(ticket); return share(t.get("worth") or t["price"], s.route(s.trip(t["trip"]))["rules"]["moved_bp"])

    # ---- another vehicle
    def swap(s, trip, vehicle, by, start=0):
        """Another bus on a trip. Someone who needs a lift never loses it. With fewer seats, places go in the order of the register, a booking stays together, and everyone left is named."""
        t, v = s.trip(trip), s.s["vehicles"].get(vehicle)
        if not s.may(by, "desk"): return no("not_allowed")
        if not t or not v or t["state"] != "planned": return no("no_trip")
        every = [x for x in s.aboard(trip) if x["to"] > start]; seated = [x for x in every if x["seat"]]; chairs = [x for x in seated if x["chair"]]; spots = sum(1 for x in v["seats"] if x["kind"] == "wheelchair")
        most = max([0] + [sum(1 for x in chairs if x["from"] <= i < x["to"]) for i in range(start, len(s.route(t)["stops"]))])
        if most > spots or (most and not v["lift"]): return no("no_lift", who=[x["id"] for x in chairs])
        s.on[trip] = {k: [x for x in l if x["to"] <= start] for k, l in s.on.get(trip, {}).items()}; t["vehicle"] = vehicle; s._t("trips", trip); parties = {}
        for x in seated: parties.setdefault(x["order"], []).append(x)
        def rank(l): return 0 if any(x["chair"] for x in l) else 1 if any(x["age"] == "child" for x in l) or any(not x["seat"] and x["order"] == l[0]["order"] for x in every) else 2 if any(x["state"] == "boarded" for x in l) else 3
        kept, out = [], []
        for l in sorted(parties.values(), key=lambda l: (rank(l), s.order(l[0]["order"])["made"])):
            put, was = [], [x["seat"] for x in l]
            for x in l:
                a = max(start, x["from"]); same = next((y for y in v["seats"] if y["no"] == x["seat"] and s.seat_no(t, y, x) is None and s.seat_free(trip, y["no"], a, x["to"])), None); seat = same or next(iter(s.free(trip, a, x["to"], x)), None)
                if not seat: break
                x["seat"] = seat["no"]; s._sit(x); s._t("tickets", x["id"]); put.append(x)
            if len(put) == len(l): kept += [x["id"] for x in l]; continue
            for x in put: s._rise(x)
            for x, seat in zip(l, was):
                x["seat"], x["off"] = seat, True; s._t("tickets", x["id"])
                if start > x["from"]: s.s["resume"][x["id"]] = start
            out += l
        cars = [x for x in every if x.get("car") and x["id"] in kept]; had = {x["id"]: x["car"] for x in cars}; off = []
        for x in cars: x["car"] = None                                            # onto the other ship one by one: who booked first keeps the place
        for x in sorted(cars, key=lambda x: (s.order(x["order"])["made"], _num(x["id"]))):
            x["car"] = had[x["id"]]; s._t("tickets", x["id"])
            if s.car_why(trip, x["from"], x["to"], x["car"]["kind"], x["car"]["cm"], x["id"]): s._off(x, "car"); off.append(x["id"])
        slept, less = {}, []
        for x in every:
            if x.get("bed") and x["id"] in kept: slept.setdefault(x["order"], []).append(x)
        had = {i: l[0]["bed"] for i, l in slept.items()}
        for l in slept.values():
            for x in l: x["bed"] = None
        for i in sorted(slept, key=lambda i: (s.order(i)["made"], _num(i))):          # a party keeps its cabin together, or everybody gets the price back
            for x in slept[i]: x["bed"] = dict(had[i]); s._t("tickets", x["id"])
            if not s.beds_fit(trip):
                for x in slept[i]: s._off(x, "bed"); less.append(x["id"])
        waits = {}
        for x in s.by_trip.get(trip, []):
            if x["to"] > start and s.order(x["order"])["state"] == "held": waits.setdefault(x["order"], []).append(x)
        for i, l in waits.items():                                                # who is paying just now keeps a place too, or the hold ends and nothing is paid for a seat that is gone
            fits = True
            for x in l:
                if not x["seat"]: continue
                a = max(start, x["from"]); same = next((y for y in v["seats"] if y["no"] == x["seat"] and s.seat_no(t, y, x) is None and s.seat_free(trip, y["no"], a, x["to"])), None); seat = same or next(iter(s.free(trip, a, x["to"], x)), None)
                if not seat: fits = False; break
                x["seat"] = seat["no"]; s._sit(x); s._t("tickets", x["id"])
            if not fits or any(x.get("car") and s.car_why(trip, x["from"], x["to"], x["car"]["kind"], x["car"]["cm"], x["id"]) for x in l) or (any(x.get("bed") for x in l) and not s.beds_fit(trip)): s.let_go(i)
        return {"ok": True, **({"cars": off} if off else {}), **({"less": less} if less else {}), "kept": kept, "left": [{"ticket": x["id"], "next": next((n["trip"] for n in s.next(x, s.due_at(x), True, sum(1 for y in out if y["order"] == x["order"]))), None), "on_top": s.on_top(x["id"])} for x in out]}
    def left_out(s, ticket, how, by):
        t = s.ticket(ticket)
        if not t or any(x is t for x in s._seated(t["trip"], t["seat"] or "")): return no("state")
        top = s.on_top(ticket)
        if how == "back":
            if t["state"] == "boarded": t["state"] = "live"
            return {**s.cancel(ticket, "operator", by), "on_top": top}
        n = next(iter(s.next(t, s.due_at(t), True)), None); return {**s.move_to(ticket, n, by), "on_top": top} if n else no("full")

    # ---- a stop that is closed, a trip that does not run
    def close_stop(s, route, stop, start, end, by):
        r, told = s.s["routes"].get(route), []
        if not s.may(by, "desk"): return no("not_allowed")
        if not r or not 0 <= stop < len(r["stops"]): return no("stops")
        for t in s.s["trips"].values():
            if t["route"] != route or t["state"] != "planned" or not start <= s.at(t["id"], stop) <= end: continue
            if stop not in t["closed"]: t["closed"].append(stop); s._t("trips", t["id"])
            for x in s.aboard(t["id"]):
                if stop not in (x["from"], x["to"]): continue
                side = "from" if x["from"] == stop else "to"; near = [i for i in (stop + 1, stop - 1) if 0 <= i < len(r["stops"]) and i not in t["closed"] and (i < x["to"] if side == "from" else i > x["from"])]
                told.append({"ticket": x["id"], "end": side, "other": near[0] if near else None})
        return {"ok": True, "told": told}
    def other_stop(s, ticket, other, by):
        t = s.ticket(ticket)
        if not t or t["state"] != "live": return no("state")
        if other is None: return s.cancel(ticket, "operator", by)
        x = s.trip(t["trip"]); a = other if t["from"] in x["closed"] else t["from"]; z = other if t["to"] in x["closed"] else t["to"]; o = s.order(t["order"])
        if z <= a: return no("stops")
        f = ([y for y in s.route(x)["fares"] if y["from"] <= o["made"]] or s.route(x)["fares"][:1])[-1]["upto"]; was, now = f[t["to"]] - f[t["from"]], f[z] - f[a]; s._rise(t); seat = None
        if t["seat"]:
            l = s.free(t["trip"], a, z, t); seat = t["seat"] if s.seat_free(t["trip"], t["seat"], a, z) else l[0]["no"] if l else None
            if not seat: s._sit(t); return no("full")
        t["seat"], t["from"], t["to"] = seat, a, z
        if now < was: t["price"] = t["price"] * now // was
        s._sit(t); off = s._no_room(t); return {"ok": True, "id": ticket, "owed_back": s.settle(o), **off}
    def cancel_trip(s, trip, by):
        t = s.trip(trip)
        if not s.may(by, "decide"): return no("not_allowed")
        if not t or t["state"] != "planned": return no("no_trip")
        people = [x["id"] for x in s.aboard(trip)]; t["state"] = "cancelled"; s._t("trips", trip); return {"ok": True, "people": people}
    def rescue(s, tickets, must, until, by):
        """Seats of any company for people whose trips do not run: those who must travel today first, then who booked first. A booking travels together."""
        by_order, placed, waiting = {}, [], []
        for k in tickets: t = s.ticket(k); by_order.setdefault(t["order"], []).append(t)
        for l in sorted(by_order.values(), key=lambda l: (0 if any(y["id"] in must for y in l) else 1, s.order(l[0]["order"])["made"])):
            n = next((x for x in s.next(l[0], s.due_at(l[0]), True, sum(1 for x in l if x["seat"])) if x["at"] <= until), None)
            if not n: waiting += [x["id"] for x in l]; continue
            for x in l: r = s.move_to(x["id"], n, by); placed.append({"ticket": x["id"], "to": n["trip"], "code": r["code"], **{k: True for k in ("car_off", "less") if r.get(k)}})
        return {"ok": True, "placed": placed, "waiting": waiting}

    # ---- connections
    def one_ticket(s, first, second):
        a, b = s.ticket(first), s.ticket(second)
        if not a or not b or s.at(a["trip"], a["to"]) > s.at(b["trip"], b["from"]): return no("order")
        s.s["linked"][second] = first; return {"ok": True}
    def missed(s, ticket, by):
        t = s.ticket(ticket)
        if not t or t["state"] != "live": return no("state")
        f = s.ticket(s.s["linked"].get(ticket, ""))
        if s.now() < s.at(t["trip"], t["from"], True): return no("not_gone")
        if not f or s.at(f["trip"], f["to"], True) <= s.at(t["trip"], t["from"], True): return no("not_ours", own=True)
        n = next(iter(s.next(t, max(s.now(), s.at(f["trip"], f["to"], True)))), None); return s.move_to(ticket, n, by) if n else no("full")

    # ---- the door
    def look(s, x):
        t = s.ticket(s.codes.get(x["digest"], ""))
        if not t: return "not_valid"
        if t["trip"] != x["trip"]: return "other_trip"
        if s.trip(t["trip"])["state"] != "planned": return "stopped"
        if t["seen"] is not None: return "ok" if t["seen"] == x["t"] and t["seen_by"] == x["by"] else "used"
        if not t["from"] <= x["stop"] < t["to"]: return "wrong_stop"
        t["seen"], t["seen_by"], t["state"] = x["t"], x["by"], "boarded"; s._t("tickets", t["id"]); return "ok"
    def join_sales(s, l):
        """Sales another desk made without a network, in the order they were made. The seat, else another seat, else the next trip is named."""
        out = {"stand": [], "other_seat": [], "told": []}
        for x in sorted(l, key=lambda x: (x["t"], x["key"])):
            h = s.hold(x["trip"], x["from"], x["to"], x["people"], x["customer"], x["key"], "agent", t=x["t"]); other = False
            if h.get("why") == "taken": h = s.hold(x["trip"], x["from"], x["to"], [{k: v for k, v in p.items() if k != "seat"} for p in x["people"]], x["customer"], x["key"], "agent", t=x["t"]); other = True
            if h["ok"]: s.paid(h["id"], x["amount"], f"cash:{x['key']}"); out["other_seat" if other else "stand"].append(x["key"]); continue
            t = s.trip(x["trip"]); n = sorted((y for y in s.s["trips"].values() if y["route"] == t["route"] and y["start"] > t["start"] and y["state"] == "planned" and len(s.free(y["id"], x["from"], x["to"], x["people"][0])) >= len(x["people"])), key=lambda y: y["start"])
            out["told"].append({"key": x["key"], "next": n[0]["id"] if n else None})
        return out

    # ---- passes for many trips
    def sell_pass(s, holder, trips, price, by):
        if not s.may(by, "desk"): return no("not_allowed")
        if not whole(trips, 1) or not whole(price): return no("not_whole")
        i = s._id("pa"); s.s["passes"][i] = {"id": i, "holder": holder, "trips": trips, "left": trips, "price": price, "uses": [], "over": []}; s._t("passes", i); return {"ok": True, "id": i}
    def use_pass(s, i, trip, who, t=None):
        p = s.s["passes"].get(i)
        if not p or trip not in s.s["trips"]: return no("not_valid")
        if any(u["trip"] == trip and u["who"] == who for u in [*p["uses"], *p["over"]]): return {"ok": True, "left": p["left"]}
        u = {"trip": trip, "who": who, "t": s.now() if t is None else t}; s._t("passes", i)
        if not p["left"]: p["over"].append(u); return no("empty", left=0)
        p["left"] -= 1; p["uses"].append(u); return {"ok": True, "left": p["left"]}
    def pass_back(s, i, trip, who):
        p = s.s["passes"].get(i); u = p and next((u for u in p["uses"] if u["trip"] == trip and u["who"] == who), None)
        if not u: return no("not_valid")
        p["uses"].remove(u); p["left"] += 1; s._t("passes", i); return {"ok": True, "left": p["left"]}

    # ---- vehicles on the deck of a ferry: one belongs to a ticket and goes where the ticket goes
    def set_deck(s, vehicle, cm, kg, by):
        """How much deck and weight a ship has for vehicles; 0 for none. Never less than what is sold on a coming trip."""
        v = s.s["vehicles"].get(vehicle)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not v: return no("no_route")
        if not whole(cm) or not whole(kg): return no("not_whole")
        for t in s.s["trips"].values():
            if t["vehicle"] == vehicle and t["state"] == "planned" and s.end(t) > s.now():
                u = s.deck(t["id"], 0, len(s.route(t)["stops"]) - 1)
                if u["cm"] > cm or u["kg"] > kg: return no("lose", who=t["id"])
        v["deck"] = {"cm": cm, "kg": kg} if cm else None; s._t("vehicles", vehicle); return {"ok": True}
    def set_cars(s, route, prices, by):
        """What a vehicle costs on this line: a car and a truck for each half metre, a motorbike once. A kind without a price is not taken."""
        r = s.s["routes"].get(route)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not r: return no("no_route")
        if set(prices) - set(L["boat"]["deck"]) or not all(whole(n, 1) for n in prices.values()): return no("not_whole")
        r["rules"] = {**r["rules"], "cars": dict(prices) or None}; s._t("routes", route); return {"ok": True}
    def _on_deck(s, t): return bool(t.get("car")) and s._live(t) and s._here(t)
    def _here(s, t): return not t["seat"] or any(x is t for x in s._seated(t["trip"], t["seat"]))
    def deck(s, trip, a, z, but=None):
        """The most deck and weight that vehicles take on any part of the way between two stops."""
        l = [t for t in s.by_trip.get(trip, []) if t["id"] != but and s._on_deck(t) and s.order(t["order"])["state"] != "released"]; at_ = lambda k: max([0] + [sum(t["car"][k] for t in l if t["from"] <= i < t["to"]) for i in range(a, z)])
        return {"cm": at_("cm"), "kg": at_("kg")}
    def car_price(s, route, kind, cm):
        n = ((s.s["routes"][route]["rules"].get("cars") or {}).get(kind)); return None if n is None else n if kind == "motorbike" else n * -(-cm // 50)
    def car_why(s, trip, a, z, kind, cm, but=None):
        """Why this vehicle cannot come, or None."""
        k, x = L["boat"]["deck"].get(kind), s.trip(trip)
        if k is None or s.car_price(x["route"], kind, 100) is None: return "not_taken"
        if not whole(cm, 1): return "not_whole"
        if not k["least_cm"] <= cm <= k["most_cm"]: return "length"
        d, u = s.s["vehicles"][x["vehicle"]].get("deck") or {"cm": 0, "kg": 0}, s.deck(trip, a, z, but); return "deck" if u["cm"] + cm > d["cm"] or u["kg"] + k["kg"] > d["kg"] else None
    def put_car(s, ticket, kind, cm, by):
        t = s.ticket(ticket)
        if not t or not s._live(t) or not t["seat"] or t.get("car") or s.order(t["order"])["state"] == "released": return no("state")
        if not s.may(by, "crew") and by != t["who"]: return no("not_allowed")
        why = s.car_why(t["trip"], t["from"], t["to"], kind, cm)
        if why: return no(why)
        o = s.order(t["order"]); price = s.car_price(s.trip(t["trip"])["route"], kind, cm); t["car"] = {"kind": kind, "cm": cm, "kg": L["boat"]["deck"][kind]["kg"], "price": price}; o["extra"] += price
        if o["state"] == "held": o["total"] += price                              # paid together with the seats
        s._t("tickets", ticket); s.settle(o); return {"ok": True, "price": price}
    def measure(s, ticket, cm, by):
        """The real length at the gate: the price of its own step, and only while there is room."""
        t = s.ticket(ticket)
        if not s.may(by, "crew"): return no("not_allowed")
        if not t or not t.get("car") or not s._live(t): return no("state")
        why = s.car_why(t["trip"], t["from"], t["to"], t["car"]["kind"], cm, ticket)
        if why: return no(why)
        o, c = s.order(t["order"]), t["car"]; price = s.car_price(s.trip(t["trip"])["route"], c["kind"], cm); more = price - c["price"]; o["extra"] += more; t["car"] = {**c, "cm": cm, "price": price}; s._t("tickets", ticket); s.settle(o); return {"ok": True, "price": price, "more": more}
    def _off(s, t, k):
        """What came with the ticket and is not there any more costs nothing."""
        if t.get(k): o = s.order(t["order"]); o["extra"] -= t[k]["price"]; t[k] = None; s._t("tickets", t["id"]); s.settle(o)
    def _no_room(s, t):
        """The ticket has another place now: a vehicle, a bed or a dinner that is not there stays behind and its price is owed back."""
        out, c, R = {}, t.get("car"), s.route(s.trip(t["trip"]))["rules"]
        if c and s.car_why(t["trip"], t["from"], t["to"], c["kind"], c["cm"], t["id"]): s._off(t, "car"); out["car_off"] = True
        if t.get("bed") and (not R.get("bed") or not s.beds_fit(t["trip"])): s._off(t, "bed"); out["less"] = True
        if t.get("meal") and not R.get("meal"): s._off(t, "meal"); out["less"] = True
        return out

    # ---- a night on a train: beds in cabins, and dinner
    @staticmethod
    def cabins(parties, cabins, beds):
        """ts/src/raillive.ts cabins: families have a cabin of their own, women who ask for it only women beside them, a party is never split."""
        out, without = [], []
        for kind in ("family", "women", "any"):
            for p in sorted((x for x in parties if x["kind"] == kind), key=lambda x: -x["n"]):
                if p["n"] > beds: without.append(p); continue
                c = None if kind == "family" else next(iter(sorted((x for x in out if x["kind"] == kind and x["n"] + p["n"] <= beds), key=lambda x: -x["n"])), None)
                if c: c["n"] += p["n"]; c["who"].append(p["ref"])
                elif len(out) < cabins: out.append({"kind": kind, "n": p["n"], "who": [p["ref"]]})
                else: without.append(p)
        return out, without
    def parties(s, trip):
        """Who sleeps on this train, by booking."""
        out = {}
        for t in s.by_trip.get(trip, []):
            if t.get("bed") and s._live(t) and s._here(t) and s.order(t["order"])["state"] != "released": p = out.setdefault(t["order"], {"ref": t["order"], "kind": t["bed"]["kind"], "n": 0}); p["n"] += 1
        return list(out.values())
    def beds_fit(s, trip, more=()): return not s.cabins([*s.parties(trip), *more], s.s["vehicles"][s.trip(trip)["vehicle"]].get("cabins") or 0, L["rail"]["cabin_beds"])[1]
    def set_cabins(s, vehicle, n, by):
        """How many cabins a train has; never fewer than what is sold on a coming trip needs."""
        v = s.s["vehicles"].get(vehicle)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not v: return no("no_route")
        if not whole(n) or n > 200: return no("not_whole")
        for t in s.s["trips"].values():
            if t["vehicle"] == vehicle and t["state"] == "planned" and s.end(t) > s.now() and s.cabins(s.parties(t["id"]), n, L["rail"]["cabin_beds"])[1]: return no("lose", who=t["id"])
        v["cabins"] = n; s._t("vehicles", vehicle); return {"ok": True}
    def set_night(s, route, bed, meal, by):
        """What a bed and a dinner cost for each person on this line; 0: there is none."""
        r = s.s["routes"].get(route)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not r: return no("no_route")
        if not whole(bed) or not whole(meal): return no("not_whole")
        r["rules"] = {**r["rules"], "bed": bed or None, "meal": meal or None}; s._t("routes", route); return {"ok": True}
    def bed_why(s, trip, kind, n):
        """Why this party has no cabin here, or None."""
        if kind not in ("family", "women", "any") or not s.route(s.trip(trip))["rules"].get("bed"): return "not_taken"
        return None if s.beds_fit(trip, ({"ref": "", "kind": kind, "n": n},)) else "beds"
    def put_bed(s, order, kind, by):
        """A bed for everybody of a booking who has a seat; a baby on a lap sleeps beside them."""
        o = s.order(order); l = [t for t in map(s.ticket, o["tickets"]) if s._live(t) and t["seat"]] if o else []
        if not l or o["state"] == "released" or any(t.get("bed") for t in l): return no("state")
        if not s.may(by, "crew") and by != o["customer"]: return no("not_allowed")
        why = s.bed_why(l[0]["trip"], kind, len(l))
        if why: return no(why)
        price = s.route(s.trip(l[0]["trip"]))["rules"]["bed"]; return s._add_on(o, l, "bed", {"kind": kind, "price": price})
    def put_meal(s, order, by):
        """Dinner for everybody of a booking who has none yet, until the train leaves."""
        o = s.order(order); l = [t for t in map(s.ticket, o["tickets"]) if t["state"] == "live" and t["seat"] and not t.get("meal")] if o else []
        if not l or o["state"] == "released" or s.now() >= s.at(l[0]["trip"], l[0]["from"], True): return no("state")
        if not s.may(by, "crew") and by != o["customer"]: return no("not_allowed")
        price = s.route(s.trip(l[0]["trip"]))["rules"].get("meal"); return s._add_on(o, l, "meal", {"price": price}) if price else no("not_taken")
    def _add_on(s, o, l, k, x):
        for t in l: t[k] = dict(x); s._t("tickets", t["id"])
        n = x["price"] * len(l); o["extra"] += n
        if o["state"] == "held": o["total"] += n
        s.settle(o); return {"ok": True, "price": n}
    def no_meal(s, trip, by):
        """There is no dinner on this train after all: everybody gets its price back."""
        if not s.may(by, "desk"): return no("not_allowed")
        l = [t for t in s.by_trip.get(trip, []) if t.get("meal") and s._live(t)]
        for t in l: s._off(t, "meal")
        return {"ok": True, "back": [t["id"] for t in l]}

    # ---- the day's costs (ts/src/lineops.ts)
    def set_costs(s, trip, c, by):
        if not s.may(by, "desk"): return no("not_allowed")
        if trip not in s.s["trips"] or set(c) != {"fuel", "tolls", "driver", "other"} or not all(whole(n) for n in c.values()): return no("not_whole")
        s.s["costs"][trip] = {"id": trip, **c}; s._t("costs", trip); return {"ok": True}

    # ---- luggage (ts/src/lineops.ts)
    def follow(s):
        for b in s.s["bags"].values():
            t = s.ticket(b["ticket"])
            while t["moved"]: b["ticket"] = t["moved"]; s._t("bags", b["id"]); t = s.ticket(t["moved"])
    def load(s, trip, a, z):
        s.follow(); l = [(b["kg"], t) for b in s.s["bags"].values() if (t := s.ticket(b["ticket"]))["trip"] == trip and t["state"] != "cancelled"]
        return max([0] + [sum(kg for kg, t in l if t["from"] <= i < t["to"]) for i in range(a, z)])
    def add_bag(s, ticket, kind, kg, by):
        t = s.ticket(ticket)
        if not t or not s._live(t): return no("state")
        if not s.may(by, "crew") and by != t["who"]: return no("not_allowed")
        r = s.route(s.trip(t["trip"]))["rules"]["bags"]; most = r["most_kg"].get(kind)
        if not whole(kg, 1): return no("not_whole")
        if most is not None and kg > most: return no("too_heavy")
        if s.load(t["trip"], t["from"], t["to"]) + kg > s.s["vehicles"][s.trip(t["trip"])["vehicle"]]["hold_kg"]: return no("no_room")
        had = sum(1 for b in s.s["bags"].values() if b["ticket"] == ticket and b["kind"] == "bag" and not b["price"]); price = 0 if kind == "bag" and had < r["free"] and kg <= r["free_kg"] else r["price"].get(kind)
        if price is None: return no("not_taken")
        i = s._id("bg"); tag = i[2:].rjust(6, "0"); s.s["bags"][i] = {"id": i, "tag": tag, "ticket": ticket, "kind": kind, "kg": kg, "price": price, "steps": [], "claim": None}; s._t("bags", i)
        if price: o = s.order(t["order"]); o["extra"] += price; s.settle(o)
        return {"ok": True, "id": i, "price": price, "tag": tag}
    def hand(s, bag, step, by, place):
        b, steps = s.s["bags"].get(bag), L["bags"]["steps"]
        if not s.may(by, "crew"): return no("not_allowed")
        if not b: return no("no_bag")
        last = b["steps"][-1]["step"] if b["steps"] else None
        if step not in steps or last == "given" or (last is None and step != "taken") or (last and steps.index(step) <= steps.index(last) and not (last == "moved" and step == "loaded")): return no("step")
        b["steps"].append({"step": step, "by": by, "place": place, "t": s.now()}); s._t("bags", bag); return {"ok": True}
    def claim(s, bag, value, by):
        b = s.s["bags"].get(bag)
        if not b or b["claim"] or (b["steps"] and b["steps"][-1]["step"] == "given") or not whole(value, 1): return no("state")
        if not s.may(by, "desk"): return no("not_allowed")
        pays = min(value, s.route(s.trip(s.ticket(b["ticket"])["trip"]))["rules"]["bags"]["lost_most"]) + b["price"]; b["claim"] = {"value": value, "pays": pays, "by": by, "yes": None}; s._t("bags", bag); return {"ok": True, "pays": pays}
    def claim_yes(s, bag, by):
        c = (s.s["bags"].get(bag) or {}).get("claim")
        if not c or c["yes"]: return no("state")
        if by == c["by"] or not s.may(by, "decide"): return no("not_allowed")
        c["yes"] = by; s._t("bags", bag); return {"ok": True}

    # ---- platforms, help at both ends, money for a delay (ts/src/raillive.ts)
    def platform(s, trip, stop, platform, by):
        """One truth for phones, boards and the voice. When it changes shortly before leaving, whoever was promised help is named."""
        if not s.may(by, "crew"): return no("not_allowed")
        t = s.trip(trip)
        if not t or not 0 <= stop < len(s.route(t)["stops"]) or not isinstance(platform, str) or not 0 < len(platform) <= 8: return no("no_trip")
        k = f"{trip}|{stop}"; x = s.s["platforms"].get(k)
        if x and x["platform"] == platform: return {"ok": True, "help": []}
        s.s["platforms"][k] = {"stop": stop, "platform": platform, "was": x["platform"] if x else None, "version": (x["version"] if x else 0) + 1}
        return {"ok": True, "help": [y["id"] for y in s.aboard(trip) if y["from"] == stop and y["state"] == "live" and y["id"] in s.s["helps"]] if x and s.at(trip, stop, True) - s.now() <= L["rail"]["platform_help_min"] * 60 else []}
    def set_help(s, stop, date, people, ramp, by):
        if not s.may(by, "crew"): return no("not_allowed")
        if not whole(people): return no("not_whole")
        s.s["staff"][f"{stop}|{date}"] = people
        if ramp: s.s["ramps"][stop] = True
        else: s.s["ramps"].pop(stop, None)
        return {"ok": True}
    def help_for(s, ticket):
        """A ramp and a person at both ends, or nothing."""
        t = s.ticket(ticket)
        if not t or t["state"] != "live": return no("state")
        if ticket in s.s["helps"]: return {"ok": True}
        r = s.route(s.trip(t["trip"])); ends = [(r["stops"][i]["name"], f"{r['stops'][i]['name']}|{date_of(s.at(t['trip'], i), r['stops'][i]['zone'])}") for i in (t["from"], t["to"])]
        if any(n not in s.s["ramps"] or s.s["staff"].get(k, 0) < 1 for n, k in ends): return no("help")
        for _, k in ends: s.s["staff"][k] -= 1
        s.s["helps"][ticket] = {"trip": t["trip"], "from": ends[0][0], "to": ends[1][0]}; return {"ok": True}
    def delay(s, trip, late_min, by):
        """Every ticket on a late trip gets its share by itself, once; a longer delay later adds only the rest."""
        if not s.may(by, "desk"): return no("not_allowed")
        bp, made = ([d["bp"] for d in L["rail"]["delay"] if late_min >= d["from_min"]] or [0])[-1], []
        for t in s.aboard(trip) if bp else []:
            every, had = share(t["price"], bp), s.s["claims"].get(t["id"], 0)
            if every <= had: continue
            s.s["claims"][t["id"]] = every; o = s.order(t["order"]); o["extra"] -= every - had; s.settle(o); made.append({"ticket": t["id"], "amount": every - had})
        return {"ok": True, "made": made}
