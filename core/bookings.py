"""LynkBooking's engine for the cloud (section 8; BOOKING UPDATE, master blueprint 64): places, units, services and sessions, what is free,
the full price, holding, booking, paying, moving, cancelling, no-shows, the waiting list, the door, passing on and bookings made without a
network, on catalog/bookings.v1.json. It must agree with ts/src/booklive.ts on every case of contract/vectors/bookings.v1.json
(python3 tools/bookings_vectors.py after a change).

Times are whole seconds (UTC) and a place keeps its own time zone; money is whole minor units; a customer is only a reference and a ticket's
code is kept only as a digest. Everything is plain dicts, so services/bookings.py can keep it. An answer is {"ok": True, ...} or
{"ok": False, "why": ...}; nothing is ever half done."""
import datetime as dt
import json, os
from zoneinfo import ZoneInfo

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "bookings.v1.json"), encoding="utf-8") as f:
    R = json.load(f)
DAY = 86400
SAFE = 2 ** 53 - 1


def whole(n): return isinstance(n, int) and not isinstance(n, bool) and 0 <= n <= SAFE
def no(why, **x): return {"ok": False, "why": why, **x}
def share(amount, bp): return (amount * bp + 5000) // 10000


# ---- a place's own clock
def offset(t, zone): return int(dt.datetime.fromtimestamp(t, ZoneInfo(zone)).utcoffset().total_seconds())
def date_of(t, zone): return dt.datetime.fromtimestamp(t, ZoneInfo(zone)).date().isoformat()
def minute_of(t, zone): x = dt.datetime.fromtimestamp(t, ZoneInfo(zone)); return x.hour * 60 + x.minute
def day_plus(date, n): return (dt.date.fromisoformat(date) + dt.timedelta(days=n)).isoformat()
def weekday(date): return dt.date.fromisoformat(date).weekday()


def good_date(d):
    try: return isinstance(d, str) and len(d) == 10 and dt.date.fromisoformat(d).isoformat() == d
    except ValueError: return False


def at(date, minute, zone):
    """The moment of a minute of a day in a zone. A minute the clock jumps over is moved on by the jump; one that comes twice is the first."""
    day = int(dt.datetime.fromisoformat(f"{date}T00:00:00+00:00").timestamp()) + minute * 60
    good = [t for t in (day - offset(day - DAY, zone), day - offset(day + DAY, zone)) if t + offset(t, zone) == day]
    return min(good) if good else day - offset(day - DAY, zone)


class Bookings:
    """state: {"n", "places", "units", "services", "sessions", "busy", "bookings", "waits", "old"}; touched names what an act changed."""

    def __init__(s, people, now, code, digest, state=None):
        s.people, s.now, s._code, s._digest = people, now, code, digest
        s.s = state or {"n": 0, "places": {}, "units": {}, "services": {}, "sessions": {}, "busy": [], "bookings": {}, "waits": {}, "old": []}
        s.guards, s.offers_on, s.taxes_on = [], [], []
        s.news, s.touched, s.by_unit = [], set(), {}
        for b in s.s["bookings"].values(): s._index(b)

    # ---- small things
    def may(s, who, what): return s.people.get(who) in R["roles"][what]
    def _id(s, p): s.s["n"] += 1; return f"{p}{s.s['n']}"
    def get(s, i): return s.s["bookings"].get(i)
    def service(s, i): return s.s["services"].get(i)
    def zone(s, v): return s.s["places"][v["place"]]["zone"]
    def _index(s, b):
        for u in b["units"]:
            l = s.by_unit.setdefault(u, [])
            if b["id"] not in l: l.append(b["id"])
    def live(s, b): return b["state"] in ("confirmed", "checked_in", "asked") or (b["state"] == "held" and b["until"] > s.now())
    def _held(s, b): return b["state"] == "held" and b["until"] > s.now()
    def _log(s, b, what, by): b["log"].append({"t": s.now(), "what": what, "by": by}); s.touched.add(b["id"])
    def paid_in(s, b): return sum(p["amount"] for p in b["paid"])
    def given_back(s, b): return sum(p["amount"] for p in b["back"])
    def _owe(s, b, amount): b["owed_back"] = 0 if b.get("pass") else max(0, amount); s.touched.add(b["id"])

    # ---- setting up
    def add_place(s, name, zone, by):
        if not s.may(by, "set_up"): return no("not_allowed")
        if not name.strip(): return no("name")
        if not zone: return no("zone")
        try: ZoneInfo(zone)
        except Exception: return no("zone")
        i = s._id("pl"); s.s["places"][i] = {"id": i, "name": name.strip(), "zone": zone}; return {"ok": True, "id": i}

    def add_unit(s, place, name, kind, by, fits=1, hours=None):
        if not s.may(by, "set_up"): return no("not_allowed")
        if place not in s.s["places"]: return no("no_place")
        if not name.strip(): return no("name")
        if kind not in R["unit_kinds"]: return no("kind")
        if not whole(fits) or fits < 1: return no("fits")
        if hours is not None and (len(hours) != 7 or any(not whole(a) or not whole(b) or a >= b or b > 2880 or (i > 0 and a < d[i - 1][1]) for d in hours for i, (a, b) in enumerate(d))): return no("hours")
        i = s._id("un"); s.s["units"][i] = {"id": i, "place": place, "name": name.strip(), "kind": kind, "fits": fits, "hours": hours, "stopped": False}; return {"ok": True, "id": i}

    def add_service(s, by, place, name, way, kind, price, currency, **x):
        if not s.may(by, "set_up"): return no("not_allowed")
        if place not in s.s["places"]: return no("no_place")
        if kind not in R["way_kinds"].get(way, []): return no("kind")
        if not name.strip(): return no("name")
        v = {"id": "", "place": place, "name": name.strip(), "way": way, "kind": kind, "per": "night" if way == "nights" else "guest" if way in ("seats", "tickets", "class") else "booking", "price": price, "currency": currency,
             "minutes": 60, "before": 0, "after": 0, "step": 15, "needs": [], "joins": [], "rule": "flexible", "late_bp": 0, "no_show_bp": 0, "deposit_bp": 0, "cash": True, "approve": False, "long_hold_s": 0,
             "per_person": None, "groups": {}, "seasons": [], "codes": {}, "enter": 900, "leave": 660, "adds": []}
        if set(x) - set(v): return no("not_whole")
        v.update(x)
        if v["per"] not in R["per"] or v["rule"] not in R["cancel"] or v["rule"] == "rule": return no("kind")
        if not all(whole(v[k]) for k in ("price", "minutes", "before", "after", "step")) or v["step"] < 5 or v["minutes"] < 5: return no("not_whole")
        if any(not whole(b) or b > 10000 for b in [v["late_bp"], v["no_show_bp"], v["deposit_bp"], *v["codes"].values()]) or any(not whole(b) or b > 100000 for b in [*v["groups"].values(), *(y["bp"] for y in v["seasons"])]): return no("share")
        if any(not good_date(y["from"]) or not good_date(y["to"]) or y["to"] < y["from"] for y in v["seasons"]): return no("season")
        if v["long_hold_s"] > R["hold"]["ask_max_s"] or (v["per_person"] is not None and not 1 <= v["per_person"] <= R["fair"]["per_person_max"]): return no("limit")
        if not s._adds_ok(v["adds"]): return no("adds")
        U = s.s["units"]
        if any(not n or any(u not in U or U[u]["place"] != place for u in n) for n in v["needs"]) or any(len(j) < 2 or any(not any(u in n for n in v["needs"]) for u in j) for j in v["joins"]): return no("units")
        if way in ("time", "nights", "table", "thing") and not v["needs"]: return no("units")
        v["id"] = s._id("sv"); s.s["services"][v["id"]] = v; return {"ok": True, "id": v["id"]}

    @staticmethod
    def _adds_ok(l): return len(l) <= 30 and len({x["kind"] for x in l}) == len(l) and not any(set(x) != {"kind", "name", "price", "per", "most"} or not str(x["kind"]).strip() or x["kind"] == "thanks" or not str(x["name"]).strip() or not whole(x["price"]) or x["per"] not in ("guest", "order", "night") or not whole(x["most"]) or not 1 <= x["most"] <= 99 for x in l)

    def set_adds(s, service, adds, by):
        """What the business sells with this service. What was booked before keeps what it has and its price."""
        if not s.may(by, "set_up"): return no("not_allowed")
        v = s.service(service)
        if not v: return no("no_service")
        if not s._adds_ok(adds): return no("adds")
        v["adds"] = adds; return {"ok": True}

    def add_session(s, by, service, start, minutes=None, room=0, seats=None):
        v = s.service(service)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not v or v["way"] not in ("seats", "tickets", "class"): return no("no_service")
        seats = list(seats) if seats else None; room = len(seats) if seats else room
        if (v["way"] == "seats" and not seats) or (seats and len(set(seats)) != len(seats)) or not whole(room) or room < 1: return no("seats")
        if not whole(start) or start <= s.now(): return no("time")
        i = s._id("ss"); s.s["sessions"][i] = {"id": i, "service": service, "from": start, "to": start + (minutes or v["minutes"]) * 60, "room": room, "seats": seats, "stopped": False}; return {"ok": True, "id": i}

    def block(s, by, unit, start, end, why, outside=None):
        if not s.may(by, "desk"): return no("not_allowed")
        if unit not in s.s["units"]: return no("no_unit")
        if not whole(start) or not whole(end) or end <= start: return no("time")
        if outside and any(b["outside"] == outside for b in s.s["busy"]): return {"ok": True}
        s.s["busy"].append({"unit": unit, "from": start, "to": end, "why": why, "outside": outside})
        return {"ok": True, "clash": [b["id"] for b in s.s["bookings"].values() if s.live(b) and unit in b["units"] and b["from"] < end and b["to"] > start]}

    # ---- what is free
    def unit_free(s, u, start, end, but=""):
        if u["stopped"] or any(b["unit"] == u["id"] and b["from"] < end and b["to"] > start for b in s.s["busy"]): return False
        for i in s.by_unit.get(u["id"], []):
            b = s.get(i)
            if i == but or b["clash"] or u["id"] not in b["units"] or not s.live(b): continue
            v = s.service(b["service"])
            if b["from"] - v["before"] * 60 < end and b["to"] + v["after"] * 60 > start: return False
        return True

    def _open(s, u, start, end):
        if not u["hours"]: return True
        zone = s.s["places"][u["place"]]["zone"]; day = date_of(start, zone)
        return any(at(d, a, zone) <= start and at(d, b, zone) >= end for d in (day_plus(day, -1), day) for a, b in u["hours"][weekday(d)])

    def _give(s, v, start, end, guests, prefer="", but=""):
        U, a, z = s.s["units"], start - v["before"] * 60, end + v["after"] * 60
        ok = {}
        def fine(i):
            if i not in ok: ok[i] = (v["way"] == "nights" or s._open(U[i], start, end)) and s.unit_free(U[i], a, z, but)
            return ok[i]
        wants, choices = v["way"] in ("table", "nights", "thing"), []
        size = lambda g: sum(U[i]["fits"] for i in g)
        for k, need in enumerate(v["needs"]):
            big = k == 0 and wants; l = [[i] for i in need if (not big or U[i]["fits"] >= guests) and fine(i)]
            if big and not l: l = [list(j) for j in v["joins"] if all(i in need for i in j) and size(j) >= guests and all(fine(i) for i in j)]
            choices.append(sorted(l, key=lambda g: (prefer not in g, size(g) if big else 0, len(g))))
        if prefer and any(prefer in n for n in v["needs"]) and not any(c and prefer in c[0] for c in choices): return None      # "my person" means that person
        def pick(k, taken):
            if k == len(choices): return taken
            for c in choices[k]:
                if not any(i in taken for i in c):
                    r = pick(k + 1, taken + c)
                    if r is not None: return r
            return None
        return pick(0, [])

    def free(s, service, date, guests, minutes=None, prefer=""):
        v = s.service(service)
        if not v or v["way"] not in ("time", "table", "thing") or not good_date(date) or not whole(guests) or guests < 1: return []
        zone, length, out, last = s.zone(v), (minutes or v["minutes"]) * 60, [], -1
        for m in range(0, 1440, v["step"]):
            t = at(date, m, zone)
            if t > last and t > s.now() and s._give(v, t, t + length, guests, prefer) is not None: out.append(t)
            last = max(last, t)
        return out

    def left(s, session, but=""):
        x = s.s["sessions"].get(session)
        if not x: return {"room": 0, "seats": []}
        on = [b for b in s.s["bookings"].values() if b["session"] == session and b["id"] != but and not b["clash"] and s.live(b)]; taken = {y for b in on for y in b["seats"]}
        return {"room": 0 if x["stopped"] else x["room"] - sum(b["guests"] for b in on), "seats": [] if x["stopped"] else [y for y in x["seats"] or [] if y not in taken]}

    # ---- the full price, before anything is held
    def _rate(s, v, date, minute):
        for q in v["seasons"]:
            if q["from"] <= date <= q["to"] and (not q.get("days") or weekday(date) in q["days"]) and (not q.get("minutes") or q["minutes"][0] <= minute < q["minutes"][1]): return share(v["price"], q["bp"])
        return v["price"]

    def _when(s, v, a):
        if v["way"] == "nights":
            if not good_date(a.get("date")) or not whole(a.get("nights")) or not 1 <= a["nights"] <= 365: return "nights"
            return at(a["date"], v["enter"], s.zone(v)), at(day_plus(a["date"], a["nights"]), v["leave"], s.zone(v))
        if v["way"] in ("seats", "tickets", "class"):
            x = s.s["sessions"].get(a.get("session") or ""); return (x["from"], x["to"]) if x and x["service"] == v["id"] else "no_session"
        length = a["minutes"] if a.get("minutes") is not None else v["minutes"]
        if not a.get("start") or not whole(a["start"]) or not whole(length) or length < 5 or (a.get("minutes") is not None and v["per"] != "hour" and length != v["minutes"]): return "time"
        return a["start"], a["start"] + length * 60

    def quote(s, service, a):
        v = s.service(service)
        if not v: return "no_service"
        if not whole(a.get("guests")) or a["guests"] < 1: return "guests"
        w = s._when(v, a)
        if isinstance(w, str): return w
        zone = s.zone(v); date, minute, lines, groups = date_of(w[0], zone), minute_of(w[0], zone), [], a.get("groups") or {}
        if any(not whole(n) or g not in v["groups"] for g, n in groups.items()) or sum(groups.values()) > a["guests"]: return "groups"
        def add(what, n, each, tag):
            if n: lines.append({"what": what, "n": n, "each": each, "amount": n * each, "tag": tag})
        if v["per"] == "night":
            for i in range(a.get("nights") or 0): d = day_plus(a["date"], i); add("night", 1, s._rate(v, d, v["enter"]), d)
        else:
            r = s._rate(v, date, minute)
            if v["per"] == "guest":
                add("guest", a["guests"] - sum(groups.values()), r, "")
                for g, n in groups.items(): add("guest", n, share(r, v["groups"][g]), g)
            elif v["per"] == "hour": m = a["minutes"] if a.get("minutes") is not None else v["minutes"]; lines.append({"what": "price", "n": m, "each": r, "amount": (r * m + 30) // 60, "tag": ""})
            else: add("price", 1, r, "")
        total = sum(l["amount"] for l in lines)
        for f in s.offers_on:
            o = f(v, a, w[0]); off = share(total, o["bp"]) if o else 0
            if off: lines.append({"what": "offer", "n": 1, "each": -off, "amount": -off, "tag": o["tag"]}); total -= off
        if a.get("code"):
            if a["code"] not in v["codes"]: return "code"
            off = share(total, v["codes"][a["code"]]); lines.append({"what": "code", "n": 1, "each": -off, "amount": -off, "tag": a["code"]}); total -= off
        if s.taxes_on:
            nights = [l for l in lines if l["what"] == "night"]; cut = left = total; every = sum(l["amount"] for l in nights); net = []
            for i, l in enumerate(nights): x = left if i == len(nights) - 1 else l["amount"] * cut // max(1, every); left -= x; net.append({"date": l["tag"], "amount": x})
            for f in s.taxes_on:
                for x in f(v, a, w[0], net): lines.append({"what": "tax", **x}); total += x["amount"]
        more = s._adds(v, a)
        if isinstance(more, str): return more
        if total + sum(x["amount"] for x in more) > SAFE: return "not_whole"
        until, fixed = R["cancel"][v["rule"]]["free_until_s"], v["rule"] == "fixed"
        return s._with({"lines": lines, "total": total, "currency": v["currency"], "deposit": share(total, v["deposit_bp"]), "late_fee": total if fixed else share(total, v["late_bp"]),
                        "no_show_fee": total if fixed else share(total, v["no_show_bp"]), "rule": v["rule"], "free_until": None if until is None else w[0] - until, "start": w[0]}, more)

    def _adds(s, v, a):
        """What the customer adds, at the business's own prices: never more than its most, for each guest at most once, and nothing twice."""
        out, l = [], a.get("adds") or []
        for x in l:
            k = next((y for y in v.get("adds", []) if y["kind"] == x["kind"]), None)
            if k is None or not whole(x["n"]) or x["n"] < 1 or x["n"] > (min(k["most"] * a["guests"], 99) if k["per"] == "guest" else k["most"]) or sum(y["kind"] == x["kind"] for y in l) > 1: return "adds"
            each = k["price"] * (max(1, a.get("nights") or 1) if k["per"] == "night" else 1); out.append({"what": "add", "n": x["n"], "each": each, "amount": x["n"] * each, "tag": k["kind"]})
        return out

    @staticmethod
    def _with(q, more):
        """The price of the booking itself with what was added: it comes back in full until a day before, and is kept with a no-show."""
        n = sum(x["amount"] for x in more); base = [x for x in q["lines"] if x["what"] != "add"]; had = q.get("adds", 0); out = {k: y for k, y in q.items() if k != "adds"}
        return {**out, "lines": [*base, *more], "total": q["total"] - had + n, "no_show_fee": q["no_show_fee"] - had + n, **({"adds": n} if more else {})}

    # ---- booking
    def _fit(s, v, a, customer, but="", joined=False):
        w = s._when(v, a)
        if isinstance(w, str): return w
        start, end = w
        if (at(day_plus(a["date"], 1), R["nights"]["until_min"], s.zone(v)) if v["way"] == "nights" else start) <= s.now() and not joined: return "past"
        for g in s.guards:
            why = g(v, a, start, end, but)
            if why: return why
        if v["per_person"] is not None and s._had(v, a.get("session"), customer, but) + a["guests"] > v["per_person"]: return "per_person"
        if a.get("session"):
            l, seats = s.left(a["session"], but), list(a.get("seats") or [])
            if l["room"] < a["guests"]: return "full"
            if s.s["sessions"][a["session"]]["seats"] and (len(seats) != a["guests"] or len(set(seats)) != len(seats)): return "choose_seats"
            if any(x not in l["seats"] for x in seats): return "seat_taken"
            return {"from": start, "to": end, "units": [], "seats": seats}
        units = s._give(v, start, end, a["guests"], a.get("prefer") or "", but)
        return "full" if units is None else {"from": start, "to": end, "units": units, "seats": []}

    def _had(s, v, session, customer, but): return sum(b["guests"] for b in s.s["bookings"].values() if b["service"] == v["id"] and b["session"] == (session or None) and b["customer"] == customer and b["id"] != but and s.live(b))
    def can(s, service, a, customer=""): v = s.service(service); f = s._fit(v, a, customer) if v else "no_service"; return f if isinstance(f, str) else None
    def hold(s, service, a, customer, source, first=False, for_s=None): s._sweep(); return s._take(service, a, customer, source, first, for_s)

    def _take(s, service, a, customer, source, first=False, for_s=None):
        v = s.service(service)
        if not v: return no("no_service")
        if not customer.strip(): return no("customer")
        if source not in R["sources"]: return no("source")
        secs = R["hold"]["pay_s"] if for_s is None else for_s
        if not whole(secs) or not 1 <= secs <= max(R["hold"]["pay_s"], v["long_hold_s"]): return no("hold_too_long")
        q = s.quote(service, a)
        if isinstance(q, str): return no(q)
        f = s._fit(v, a, customer)
        if isinstance(f, str): return no(f)
        i, t = s._id("bk"), s.now()
        b = s.s["bookings"][i] = {"id": i, "service": service, "units": f["units"], "session": a.get("session") or None, "seats": f["seats"], "from": f["from"], "to": f["to"], "guests": a["guests"], "customer": customer, "source": source, "quote": q,
                                  "state": "held", "until": t + secs, "made": t, "digest": None, "paid": [], "back": [], "owed_back": 0, "cash": False, "asked": None, "coming": False, "fee": 0, "first": first, "log": [], "dispute": None, "clash": None, "ask": dict(a), "pass": None}
        s._log(b, "held", customer); s._index(b); return {"ok": True, "id": i, "quote": q}

    def keep(s, i, who):
        b = s.get(i)
        if not b or b["customer"] != who: return no("not_allowed")
        if not s._held(b): return no("hold_over")
        b["until"] = max(b["until"], min(b["from"], b["made"] + max(R["hold"]["pay_s"], s.service(b["service"])["long_hold_s"]))); s._log(b, "kept", who); return {"ok": True, "id": i, "until": b["until"]}

    def _set(s, b, state, by):
        if state == "released": s._owe(b, s.paid_in(b) - s.given_back(b))
        if state not in R["moves"][b["state"]]: return False
        b["state"] = state
        if state != "held": b["until"] = None
        s._log(b, state, by); return True

    def _ticket(s, b):
        """The ticket's code is given once, to the customer; only its digest stays here."""
        if b["digest"]: s.s["old"].append(b["digest"])
        c = s._code(); b["digest"] = s._digest(c); s.touched.add(b["id"]); return c

    def book(s, i):
        b = s.get(i)
        if not b: return no("no_booking")
        if not s._held(b): return no("hold_over")
        v = s.service(b["service"]); need = b["quote"]["total"] if b["quote"]["rule"] == "fixed" else b["quote"]["deposit"]
        if b["quote"]["total"] and not v["cash"] and not b.get("later"): return no("pay_first")
        if need > s.paid_in(b) and not b.get("later"): return no("pay_first", waits="deposit")
        b["cash"] = b["quote"]["total"] > s.paid_in(b)
        if v["approve"] and not b.get("yes"): s._set(b, "asked", b["customer"]); return {"ok": True, "id": i, "waits": "business"}
        s._set(b, "confirmed", b["customer"]); return {"ok": True, "id": i, "code": s._ticket(b)}

    def paid(s, i, amount, ref):
        """Only the provider's own answer counts as paid; the same answer twice changes nothing. A payment after the hold ended keeps the place if it is still free, otherwise all of it is owed back."""
        b = s.get(i)
        if not b: return no("no_booking")
        if any(p["ref"] == ref for p in b["paid"]): return {"ok": True, "id": i}
        if not whole(amount) or amount < 1 or not ref.strip(): return no("not_whole")
        v = s.service(b["service"]); b["paid"].append({"amount": amount, "ref": ref, "t": s.now()}); s.touched.add(i); total = b["quote"]["total"]; over = s.paid_in(b) - total
        if b["state"] in ("held", "released"):
            if not s._held(b):
                f = "place_gone" if b["back"] else s._fit(v, b["ask"], b["customer"], i)
                if isinstance(f, str):
                    if b["state"] == "held": s._set(b, "released", "clock")
                    s._owe(b, s.paid_in(b) - s.given_back(b)); return no("place_gone", owed_back=b["owed_back"])
                b["units"] = f["units"]; s._index(b); b["state"], b["until"], b["owed_back"] = "held", s.now() + R["hold"]["pay_s"], 0
            if s.paid_in(b) < (b["quote"]["deposit"] if b["quote"]["deposit"] and (v["cash"] or b.get("group")) else total): return {"ok": True, "id": i}
            if v["approve"] and not b.get("yes"): s._set(b, "asked", b["customer"]); return {"ok": True, "id": i}
            s._set(b, "confirmed", "provider")
            if over > 0: s._owe(b, over)
            return {"ok": True, "id": i, "code": s._ticket(b)}
        if b["state"] in ("cancelled", "no_show"): s._owe(b, s.paid_in(b) - s.given_back(b) - b["fee"]); return {"ok": True, "id": i, "owed_back": b["owed_back"]}
        if b.get("tip") and not b["tip"]["paid"] and over == b["tip"]["amount"]:
            b["tip"]["paid"], over, q = True, 0, b["quote"]; b["quote"] = {**q, "lines": [*q["lines"], {"what": "add", "n": 1, "each": amount, "amount": amount, "tag": "thanks"}], "total": total + amount}
        if over > 0: s._owe(b, over - s.given_back(b))
        if s.paid_in(b) >= total: b["cash"] = False
        return {"ok": True, "id": i}

    def tip(s, i, amount, who):
        """Something extra for the people who did it: after the visit, once, only from the customer, and it counts only when it is paid."""
        b = s.get(i)
        if not b or b["customer"] != who: return no("not_allowed")
        if b["state"] != "checked_in" or s.now() < b["from"] or s.now() > b["to"] + 14 * DAY or (b.get("tip") or {}).get("paid") or s.paid_in(b) < b["quote"]["total"]: return no("state")
        if not whole(amount) or amount < 1: return no("not_whole")
        b["tip"] = {"amount": amount, "paid": False}; s.touched.add(i); return {"ok": True, "id": i, "ask": amount}

    def refunded(s, i, amount, ref):
        b = s.get(i)
        if not b: return no("no_booking")
        if any(p["ref"] == ref for p in b["back"]): return {"ok": True}
        if not whole(amount) or amount < 1 or amount > b["owed_back"]: return no("too_much")
        b["back"].append({"amount": amount, "ref": ref, "t": s.now()}); b["owed_back"] -= amount; s.touched.add(i); return {"ok": True}

    def answer(s, i, yes, by):
        b = s.get(i)
        if not s.may(by, "desk"): return no("not_allowed")
        if not b or b["state"] != "asked": return no("no_booking")
        if yes: s._set(b, "confirmed", by); return {"ok": True, "id": i, "code": s._ticket(b)}
        s._set(b, "cancelled", by); s._owe(b, s.paid_in(b)); s._freed(); return {"ok": True, "id": i}

    # ---- changing and cancelling
    def fee_now(s, b):
        """What cancelling costs now: the booking by its own rule, and what was added only in the last day."""
        q = b["quote"]; return (0 if q["free_until"] is not None and s.now() <= q["free_until"] else q["late_fee"]) + (q.get("adds", 0) if s.now() > b["from"] - DAY else 0)

    def cancel(s, i, by, who):
        b = s.get(i)
        if not b: return no("no_booking")
        if (not s.may(who, "desk")) if by == "business" else who != b["customer"]: return no("not_allowed")
        if b["state"] == "held": s._set(b, "released", who); s._freed(); return {"ok": True, "fee": 0, "owed_back": b["owed_back"]}
        if b["state"] not in ("confirmed", "asked"): return no("state")
        if by == "customer" and b["from"] <= s.now(): return no("past")
        fee = 0 if by == "business" or b["state"] == "asked" else s.fee_now(b)
        s._set(b, "cancelled", who); b["fee"] = min(fee, b["quote"]["total"]); s._owe(b, s.paid_in(b) - s.given_back(b) - b["fee"]); s._freed()
        return {"ok": True, "fee": b["fee"], "owed_back": b["owed_back"]}

    def call_off(s, session, by):
        """A departure, a showing or a class that does not take place: nobody can take a place in it any more, and whoever had one has everything back."""
        x = s.s["sessions"].get(session)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not x or x["stopped"] or x["to"] <= s.now(): return no("state")
        x["stopped"] = True; l = [b for b in s.s["bookings"].values() if b["session"] == session and b["state"] in ("held", "asked", "confirmed")]; n = sum(b["state"] != "held" for b in l); owed = sum(s.cancel(b["id"], "business", by)["owed_back"] for b in l)
        return {"ok": True, "told": n, "owed_back": owed}

    def _other(s, b, a):
        """The ask with this change, and what it is for. `service`: another kind of room, or the same one sold another way, at the same place; the wish for one very room ends with it."""
        old, x = s.service(b["service"]), {k: y for k, y in a.items() if k != "service"}; v = s.service(a.get("service") or old["id"]); ask = {**b["ask"], **x}
        if v is not None and v is not old:
            if v["way"] != "nights" or any(v[k] != old[k] for k in ("way", "place", "currency")): return ask, None
            if "prefer" not in x: ask.pop("prefer", None)
        return ask, v

    def change(s, i, a, who):
        b = s.get(i)
        if not b or b["state"] != "confirmed" or b.get("group"): return no("state" if b else "no_booking")      # a group has its own price and its own ways to change
        desk = s.may(who, "desk")
        if not desk and who != b["customer"]: return no("not_allowed")
        ask, v = s._other(b, a)
        if v is None: return no("service")
        if set(a) == {"adds"}:                                       # only more of what is added: the price of the booking itself stays as it was
            had, more = {x["kind"]: x["n"] for x in b["ask"].get("adds") or []}, s._adds(v, ask)
            if isinstance(more, str): return no(more)
            if b["from"] <= s.now() or any(next((x["n"] for x in a["adds"] if x["kind"] == k), 0) < n for k, n in had.items()): return no("too_late")
            was = b["quote"]["total"]; b["ask"], b["quote"] = ask, s._with(b["quote"], more); s._log(b, "changed", who); s._owe(b, s.paid_in(b) - s.given_back(b) - b["quote"]["total"]); return {"ok": True, "id": i, "more": b["quote"]["total"] - was}
        if not desk and s.fee_now(b) > 0: return no("too_late")
        q = s.quote(v["id"], ask)
        if isinstance(q, str): return no(q)
        f = s._fit(v, ask, b["customer"], i)
        if isinstance(f, str): return no(f)
        was = b["quote"]["total"]
        b.update(service=v["id"], cash=b["cash"] and v["cash"], ask=ask, **{"from": f["from"]}, to=f["to"], units=f["units"], seats=f["seats"], session=ask.get("session") or None, guests=ask["guests"], quote=q, asked=None, coming=False)
        s._index(b); s._log(b, "changed", who); s._owe(b, s.paid_in(b) - s.given_back(b) - q["total"]); s._freed()
        return {"ok": True, "id": i, "more": q["total"] - was, "code": s._ticket(b)}

    def can_move(s, i, a, who):
        """What the same booking would cost with this change, its own place counted as free; or why it does not work. Nothing changes."""
        b = s.get(i)
        if not b or b["state"] != "confirmed" or b.get("group"): return "state" if b else "no_booking"
        ask, v = s._other(b, a)
        if v is None: return "service"
        if set(a) == {"adds"}:
            more = s._adds(v, ask); had = {x["kind"]: x["n"] for x in b["ask"].get("adds") or []}
            return more if isinstance(more, str) else "too_late" if b["from"] <= s.now() or any(next((x["n"] for x in a["adds"] if x["kind"] == k), 0) < n for k, n in had.items()) else s._with(b["quote"], more)
        if not s.may(who, "desk") and s.fee_now(b) > 0: return "too_late"
        q = s.quote(v["id"], ask)
        if isinstance(q, str): return q
        f = s._fit(v, ask, b["customer"], i); return f if isinstance(f, str) else q

    def no_show(s, i, by):
        b = s.get(i)
        if not s.may(by, "desk"): return no("not_allowed")
        if not b or b["state"] != "confirmed": return no("state")
        if s.now() < b["from"] + R["no_show"]["grace_s"]: return no("too_early")
        s._set(b, "no_show", by); b["fee"] = b["quote"]["no_show_fee"]; s._owe(b, s.paid_in(b) - s.given_back(b) - b["fee"]); return {"ok": True, "fee": b["fee"]}

    def dispute(s, i, who):
        b = s.get(i)
        if not b or b["state"] != "no_show" or b["dispute"]: return no("state")
        if who != b["customer"]: return no("not_allowed")
        if s.now() > b["log"][-1]["t"] + R["no_show"]["dispute_s"]: return no("too_late")
        b["dispute"] = {"t": s.now(), "settled": None, "by": None}; s._log(b, "disputed", who); return {"ok": True}

    def settle(s, i, keep, by):
        b = s.get(i)
        if not b or not b["dispute"] or b["dispute"]["settled"]: return no("state")
        if not s.may(by, "set_up"): return no("not_allowed")
        if next((l["by"] for l in b["log"] if l["what"] == "no_show"), None) == by: return no("someone_else")
        b["dispute"].update(settled="kept" if keep else "given_back", by=by); s._log(b, b["dispute"]["settled"], by)
        if not keep: b["fee"] = 0; s._owe(b, s.paid_in(b) - s.given_back(b))
        return {"ok": True}

    # ---- the clock
    def tick(s):
        t, ask, released = s.now(), [], s._sweep(); C = R["cash"]
        for b in s.s["bookings"].values():
            if b["state"] != "confirmed" or not b["cash"] or s.paid_in(b) or b["coming"] or b["clash"]: continue
            if b["asked"] is None:
                if b["from"] - C["ask_before_s"] <= t < b["from"] and b["made"] <= b["from"] - C["ask_before_s"]: b["asked"] = t; s._log(b, "asked_coming", "clock"); ask.append(b["id"])
            elif b["asked"] + C["answer_s"] <= t < b["from"]:
                s._set(b, "released", "clock"); released.append(b["id"])
                if b["digest"]: s.s["old"].append(b["digest"])
        s._freed(); return {"ask": ask, "released": released, "offers": s.offers()}

    def _sweep(s):
        t, out = s.now(), []
        for b in s.s["bookings"].values():
            if b["state"] == "held" and b["until"] <= t: s._set(b, "released", "clock"); out.append(b["id"])
        for w in s.s["waits"].values():
            if w["offer"] and not w["ended"] and s.get(w["offer"]["booking"])["state"] == "released": w["offer"], w["t"] = None, t; s.touched.add(w["id"])
        s._freed(); return out

    def coming(s, i, who):
        b = s.get(i)
        if not b or b["state"] != "confirmed" or who != b["customer"]: return no("not_allowed" if b else "no_booking")
        b["coming"] = True; s._log(b, "coming", who); return {"ok": True}

    # ---- the waiting list
    def wait(s, service, a, customer):
        v = s.service(service)
        if not v: return no("no_service")
        q = s.quote(service, a)
        if isinstance(q, str): return no(q)
        if not isinstance(s._fit(v, a, customer), str): return no("free_now")
        if any(not w["ended"] and w["customer"] == customer and w["service"] == service and all(w["ask"].get(k) == a.get(k) for k in ("session", "start", "date")) for w in s.s["waits"].values()): return no("waiting_already")
        i = s._id("wt"); s.s["waits"][i] = {"id": i, "service": service, "ask": dict(a), "customer": customer, "t": s.now(), "offer": None, "ended": None}; s.touched.add(i); return {"ok": True, "id": i}

    def leave_wait(s, i, who):
        w = s.s["waits"].get(i)
        if not w or w["ended"] or w["customer"] != who: return no("not_allowed")
        w["ended"] = "left"; s.touched.add(i)
        if w["offer"]:
            b = s.get(w["offer"]["booking"])
            if b["state"] == "held": s._set(b, "released", who)
        s._freed(); return {"ok": True}

    def _freed(s):
        """Offers what came free to the first person it suits, one offer each."""
        for w in sorted(s.s["waits"].values(), key=lambda w: (w["t"], int(w["id"][2:]))):
            if w["ended"]: continue
            if w["offer"]:
                if s.get(w["offer"]["booking"])["state"] in ("confirmed", "asked", "checked_in"): w["ended"] = "booked"; s.touched.add(w["id"])
                continue
            r = s._take(w["service"], w["ask"], w["customer"], "own_link")
            if not r["ok"]:
                if r["why"] == "past": w["ended"] = "left"; s.touched.add(w["id"])
                continue
            b = s.get(r["id"]); b["until"] = min(s.now() + R["waiting"]["offer_s"], b["from"]); w["offer"] = {"booking": b["id"], "until": b["until"]}; s.touched.add(w["id"])
            s.news.append({"wait": w["id"], "booking": b["id"], "customer": w["customer"], "until": b["until"]})

    def offers(s): o, s.news = s.news, []; return o

    # ---- the door
    def door(s, code, place, by):
        if not s.may(by, "desk"): return {"answer": "not_valid"}
        d = s._digest(code); b = None if d in s.s["old"] else next((x for x in s.s["bookings"].values() if x["digest"] == d), None)
        if not b: return {"answer": "not_valid"}
        if s.service(b["service"])["place"] != place: return {"answer": "elsewhere"}
        if b["state"] == "checked_in": return {"answer": "used", "booking": b["id"]}
        if b["state"] != "confirmed" or b["clash"]: return {"answer": "not_valid"}
        if s.now() < b["from"] - R["door"]["early_s"]: return {"answer": "early", "booking": b["id"]}
        if s.now() >= b["to"]: return {"answer": "over", "booking": b["id"]}
        s._set(b, "checked_in", by); return {"answer": "ok", "booking": b["id"], "guests": b["guests"], "to_pay": max(0, b["quote"]["total"] - s.paid_in(b))}

    def name_hold(s, i, who):
        b = s.get(i)
        if not b: return no("no_booking")
        if not who.strip(): return no("customer")
        if not s._held(b): return no("hold_over")
        f = s._fit(s.service(b["service"]), b["ask"], who.strip(), i)
        if isinstance(f, str): return no(f)
        b["customer"] = who.strip(); s.touched.add(i); return {"ok": True, "id": i}

    def self_in(s, i, who):
        b = s.get(i)
        if not b or b["customer"] != who: return no("no_booking")
        if s.service(b["service"])["way"] not in R["door"]["self_ways"]: return no("at_the_door")
        if b["state"] == "checked_in": return {"ok": True, "id": i}
        if b["state"] != "confirmed" or b["clash"]: return no("state")
        if s.now() < b["from"] - R["door"]["early_s"]: return no("too_early")
        if s.now() >= b["to"]: return no("over")
        s._set(b, "checked_in", who); return {"ok": True, "id": i}

    def pass_on(s, i, frm, to, price):
        b = s.get(i)
        if not b or b["state"] != "confirmed": return no("state" if b else "no_booking")
        if b["customer"] != frm: return no("not_allowed")
        v = s.service(b["service"])
        if v["way"] not in R["passing_on"]["ways"]: return no("not_passed_on")
        if not to.strip() or to == frm: return no("customer")
        if not whole(price) or price > s.paid_in(b): return no("too_much")
        if v["per_person"] is not None and s._had(v, b["session"], to, i) + b["guests"] > v["per_person"]: return no("per_person")
        b["customer"] = to; s._log(b, "passed_on", frm); return {"ok": True, "id": i, "code": s._ticket(b)}

    def to_units(s, i, units, by):
        b = s.get(i)
        if not s.may(by, "desk"): return no("not_allowed")
        if not b or b["state"] not in ("confirmed", "checked_in", "asked"): return no("state")
        if len(units) != len(b["units"]) or len(set(units)) != len(units): return no("units")
        U = s.s["units"]
        if any(u not in U or not (u in b["units"] or s.unit_free(U[u], max(b["from"], s.now()), b["to"], i)) for u in units): return no("full")
        b["units"] = list(units); s._index(b); s._log(b, "moved_room", by); return {"ok": True, "id": i}

    def ends_at(s, i, end, quote, by):
        """A stay that ends sooner: the rest of the room is free at once, and the price becomes what the rules shown at booking say."""
        b = s.get(i)
        if not s.may(by, "desk"): return no("not_allowed")
        if not b or b["state"] != "checked_in" or end >= b["to"] or end <= b["from"]: return no("state")
        b["to"], b["quote"] = end, quote; s._log(b, "leaves_early", by); s._owe(b, s.paid_in(b) - s.given_back(b) - quote["total"]); s._freed(); return {"ok": True, "id": i, "owed_back": b["owed_back"]}

    def less(s, i, amount, tag, by):
        """Part of the price given back while the booking goes on. It shows as its own line."""
        b = s.get(i)
        if not s.may(by, "desk"): return no("not_allowed")
        if not b or b["state"] not in ("confirmed", "checked_in"): return no("state")
        q = b["quote"]
        if not whole(amount) or amount < 1 or amount > q["total"]: return no("not_whole")
        b["quote"] = {**q, "lines": [*q["lines"], {"what": "offer", "n": 1, "each": -amount, "amount": -amount, "tag": tag}], "total": q["total"] - amount}; s._owe(b, s.paid_in(b) - s.given_back(b) - b["quote"]["total"]); s.touched.add(i); return {"ok": True, "id": i, "owed_back": b["owed_back"]}

    def price_kept(s, i, quote, by):
        """A booking from another system keeps the price it was made at."""
        b = s.get(i)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not b: return no("no_booking")
        b["quote"] = quote; s.touched.add(i); return {"ok": True, "id": i}

    # ---- without a network
    def join(s, l):
        """Bookings another device made while it was offline, in the order they were made. A clash is kept and waits for a manager."""
        out = {"added": [], "clashes": [], "again": 0, "refused": []}
        for x in sorted(l, key=lambda x: (x["t"], x["key"])):
            if any(b["log"][0]["what"] == f"offline:{x['key']}" for b in s.s["bookings"].values()): out["again"] += 1; continue
            v = s.service(x["service"]); q = s.quote(x["service"], x["ask"]) if v else "no_service"; w = s._when(v, x["ask"]) if v else "no_service"
            if isinstance(q, str) or isinstance(w, str): out["refused"].append(x["key"]); continue
            f = s._fit(v, x["ask"], x["customer"], "", True); ok, i = not isinstance(f, str), s._id("bk")
            b = s.s["bookings"][i] = {"id": i, "service": v["id"], "units": f["units"] if ok else [], "session": x["ask"].get("session") or None, "seats": f["seats"] if ok else list(x["ask"].get("seats") or []), "from": w[0], "to": w[1], "guests": x["ask"]["guests"],
                                      "customer": x["customer"], "source": x["source"], "quote": q, "state": "confirmed", "until": None, "made": x["t"], "digest": x["digest"], "paid": [], "back": [], "owed_back": 0, "cash": q["total"] > 0, "asked": None, "coming": False, "fee": 0, "first": False,
                                      "log": [{"t": x["t"], "what": f"offline:{x['key']}", "by": x["customer"]}], "dispute": None, "clash": None if ok else f, "ask": dict(x["ask"]), "pass": None}
            s._index(b); s.touched.add(i); out["added" if ok else "clashes"].append(i)
        return out

    def settle_clash(s, i, how, by):
        b = s.get(i)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not b or not b["clash"]: return no("state")
        if how == "cancel": b["clash"] = None; return s.cancel(i, "business", by)
        r = s.change(i, how["move"], by)
        if r["ok"]: b["clash"] = None
        return r

    # ---- what the business sees
    def day(s, place, date, who):
        p = s.s["places"].get(place)
        if not p or not s.may(who, "see"): return None
        a, z = at(date, 0, p["zone"]), at(day_plus(date, 1), 0, p["zone"])
        l = [b for b in s.s["bookings"].values() if s.service(b["service"])["place"] == place and b["from"] < z and b["to"] > a and b["state"] != "released" and (b["state"] != "held" or b["until"] > s.now())]
        return [{"booking": b["id"], "service": b["service"], "units": b["units"], "from": b["from"], "to": b["to"], "guests": b["guests"], "state": b["state"], "to_pay": max(0, b["quote"]["total"] - s.paid_in(b)), "clash": bool(b["clash"])}
                for b in sorted(l, key=lambda b: (b["from"], int(b["id"][2:])))]

    def status_for(s, i):
        b = s.get(i)
        return None if not b else {"booking": i, "kind": s.service(b["service"])["kind"], "from": b["from"], "to": b["to"], "guests": b["guests"], "state": b["state"], "total": b["quote"]["total"], "paid": s.paid_in(b) - s.given_back(b), "fee": b["fee"], "currency": b["quote"]["currency"]}
