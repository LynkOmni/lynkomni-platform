"""What a place to sleep is, for the full page of LynkBooking (section 8; blueprint 64.12.12; catalog/stays.v1.json): its kind, what it has, its rules, its rooms, and which service sells
which room in which way. Prices, taxes, units and what is free are the engine's own and never written here (core/bookings.py, core/stay_rules.py). A meal that is part of a way to
sell a room is priced by the engine like a tax: grown-ups in full, children under twelve half, the smallest nothing (ts/src/stayshop.ts gives the same sum).

Kept for a place of a business, by its owner or a manager. Everybody may read it."""
import json
import os

from core import bookings as B
from services.improvements import Table

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "stays.v1.json"), encoding="utf-8") as f:
    S = json.load(f)
KEEPS = {r: S["leave_early"]["keeps"][k] for r, k in (("flexible", "free"), ("standard", "part"), ("fixed", "none"))}      # nights of the rest that the house keeps
WORDS = {"area": 80, "city": 80, "about": 2000}
ROOMS_MOST, NEAR_MOST, HALF_UNDER = 60, 12, 12
MAY = ("later", "regular_bp", "days", "chain", "green", "speaks", "age")                                   # what a house may leave out: paying later, the price of a guest who slept there before, rooms for the day only, its hotel group and its certificate, the languages its people speak, the youngest age to check in
ROOM_MAY = ("bedrooms", "baths")                                         # of a flat or a house


def _bool(x): return x is True or x is False
def _listed(l, all_): return isinstance(l, list) and len(set(l)) == len(l) and set(l) <= set(all_)


def meal_halves(guests, young):
    """Meals of one night in half portions."""
    return (guests - len(young)) * 2 + sum(2 if y >= HALF_UNDER else 1 if y >= S["party"]["bed_from"] else 0 for y in young)


def _may_ok(e, place, x):
    """days: a service that sells one kind of room between two hours of a day, on the very units of its nights, so it is never sold for the day and the night at once."""
    units = {t["room"]: set(e.service(t["service"])["needs"][0]) for t in x.get("rates", []) if e.service(t.get("service")) and e.service(t["service"])["needs"]}
    def day(y): v = e.service(y.get("service")); return set(y) == {"room", "service"} and v and v["place"] == place and v["way"] == "thing" and v["kind"] == "space" and len(v["needs"]) == 1 and set(v["needs"][0]) == units.get(y["room"])
    return all(isinstance(x.get(k, ""), str) and len(x.get(k, "")) <= 80 for k in ("chain", "green")) and _listed(x.get("speaks", []), S["speaks"]) and B.whole(x.get("age", 0)) and x.get("age", 0) <= S["age_most"] and _bool(x.get("later", False)) and B.whole(x.get("regular_bp", 0)) and x.get("regular_bp", 0) <= 5000 and isinstance(x.get("days", []), list) and len({y.get("room") for y in x.get("days", [])}) == len(x.get("days", [])) and all(day(y) for y in x.get("days", []))


class BookingHouses:
    def __init__(s, live):
        s.b, s.t = live, Table(live.p.c.store.db, "bh_houses"); s.ops = {"house": s._set, "leave_early": s._leave}

    def of(s, m, place):
        r = s.t.get(f"{m}|{place}"); return None if r is None else dict(r)

    def hook(s, m, e):
        """The meal of a way to sell a room, worked out with every quote."""
        def lines(v, a, _start, net):
            h = s.of(m, v["place"]) if v["way"] == "nights" and net else None; r = next((r for r in (h or {}).get("rates", []) if r["service"] == v["id"]), None); n = meal_halves(a["guests"], a.get("young") or []) if r and r["meal"] else 0
            each = (r["meal"] * n + 1) // 2 if n else 0; return [{"tag": f"meal:{r['board']}", "n": len(net), "each": each, "amount": each * len(net)}] if each else []
        e.taxes_on.append(lines)

    def _set(s, e, m, who, a):
        x, place = a["house"], a["place"]
        if not e.may(who, "set_up") or place not in e.s["places"]: return B.no("not_allowed")
        why = s.why_not(e, place, x)
        if why: return B.no(why)
        s.t.put(f"{m}|{place}", x); return {"ok": True}

    # ---- going home before the last night
    @staticmethod
    def _cut(e, b, date, bare=False):
        """The price of a stay that ends on this day: the nights slept, what the house keeps of the rest, and the taxes of the nights slept only."""
        q, keep = b["quote"], 0 if bare else KEEPS[b["quote"]["rule"]]; night = [l for l in q["lines"] if l["what"] == "night"]; slept, rest = [l for l in night if l["tag"] < date], [l for l in night if l["tag"] >= date]
        now = e.quote(b["service"], {**b["ask"], "nights": len(slept)}) if slept else None; new = {l["tag"]: l for l in now["lines"] if l["what"] == "tax"} if isinstance(now, dict) else {}
        tax = [{**new[l["tag"]], "amount": min(new[l["tag"]]["amount"], l["amount"])} for l in q["lines"] if l["what"] == "tax" and l["tag"] in new]; kept = rest if keep < 0 else rest[:keep]; part, whole = sum(l["amount"] for l in [*slept, *kept]), sum(l["amount"] for l in night)
        other = [{**l, "amount": -((-l["amount"] * part * 2 + whole) // (2 * whole))} if l["amount"] < 0 else l for l in q["lines"] if l["what"] not in ("night", "tax")]      # what was taken off counts for the nights that are paid
        lines = [*slept, *kept, *tax, *other]; return {**q, "lines": lines, "total": sum(l["amount"] for l in lines)}

    def _leave(s, e, m, who, a):
        """What the nights slept cost, what the house keeps and what comes back, told first; `back`: the amount that was seen. The rest of the room is free at once."""
        l, date, z = s.b.orders._mine(e, m, who, a), str(a["date"]), e.zone(e.service(e.get(s.b.orders._mine(e, m, who, a)[0]["id"])["service"]))
        go = s.b.stays.may_go(m, a)                                     # it was wrong and the house did not put it right: nothing is kept of the nights not slept
        if any(b["state"] != "checked_in" or b["to"] <= s.b.t or e.service(b["service"])["way"] != "nights" for b in l): return B.no("state")
        if not B.good_date(date) or any(not (B.date_of(b["from"], z) <= date if go else B.date_of(b["from"], z) < date) or date >= B.date_of(b["to"], z) or (B.at(date, B.minute_of(b["to"], z), z) <= s.b.t and not (go and date == B.date_of(s.b.t, z))) for b in l): return B.no("nights")
        got = [s._cut(e, b, date, go) for b in l]; back = sum(max(0, e.paid_in(b) - e.given_back(b) - b["owed_back"] - q["total"]) for b, q in zip(l, got)); slept = sum(s._cut(e, b, date, True)["total"] for b in l); tell = {"slept": slept, "keeps": sum(q["total"] for q in got) - slept, "back": back}
        if a.get("back") is None: return {"ok": True, **tell}
        if a["back"] != back: return B.no("changed", **tell)
        for b, q in zip(l, got): e.ends_at(b["id"], max(B.at(date, B.minute_of(b["to"], z), z), b["from"] + 60, s.b.t if go else 0), q, m)          # by the house's own rule, as shown at booking
        return {"ok": True, **tell, "done": True}

    def why_not(s, e, place, x):
        x = {k: v for k, v in x.items() if k not in MAY} if _may_ok(e, place, x) else {}
        if set(x) != {"kind", "stars", "city", "area", "about", "has", "rules", "near", "rooms", "rates"}: return "page"
        r = x["rules"]
        if x["kind"] not in S["kinds"] or not B.whole(x["stars"]) or x["stars"] > 5 or not _listed(x["has"], S["has"]) or any(not isinstance(x[k], str) or len(x[k]) > n for k, n in WORDS.items()): return "page"
        if set(r) != {"children", "pets", "smoking", "parties", "quiet", "cards"} or not all(_bool(r[k]) for k in ("children", "pets", "smoking", "parties", "cards")) or not (r["quiet"] is None or (len(r["quiet"]) == 2 and all(B.whole(q) and q < 1440 for q in r["quiet"]))): return "page"
        if len(x["near"]) > NEAR_MOST or any(set(n) != {"name", "m"} or not str(n["name"]).strip() or len(n["name"]) > 80 or not B.whole(n["m"]) for n in x["near"]): return "page"
        if not 1 <= len(x["rooms"]) <= ROOMS_MOST or len({q["id"] for q in x["rooms"]}) != len(x["rooms"]): return "rooms"
        for q in x["rooms"]:
            if any(not B.whole(q.get(k, 0)) or q.get(k, 0) > 30 for k in ROOM_MAY): return "rooms"
            if set(q) - set(ROOM_MAY) != {"id", "name", "beds", "m2", "fits", "young", "view", "has"} or not str(q["name"]).strip() or len(q["name"]) > 80 or not B.whole(q["m2"]) or not B.whole(q["fits"]) or not 1 <= q["fits"] <= 30 or not B.whole(q["young"]) or q["young"] > 6 or q["view"] not in ("", *S["views"]) or not _listed(q["has"], S["room_has"]): return "rooms"
            if not q["beds"] or any(set(b) != {"kind", "n"} or b["kind"] not in S["beds"] or not B.whole(b["n"]) or not 1 <= b["n"] <= 20 for b in q["beds"]): return "rooms"
        rooms, seen, on = {q["id"]: q for q in x["rooms"]}, set(), {}
        for t in x["rates"]:
            v = e.service(t.get("service"))
            if set(t) != {"room", "service", "board", "meal"} or t["room"] not in rooms or t["service"] in seen or t["board"] not in S["boards"] or not B.whole(t["meal"]) or (t["board"] == "none" and t["meal"]): return "rates"
            if v is None or v["place"] != place or v["way"] != "nights" or len(v["needs"]) != 1: return "rates"
            if set(on.setdefault(t["room"], v["needs"][0])) != set(v["needs"][0]): return "units"       # one room is one set of units, however it is sold: so it is never sold twice
            seen.add(t["service"])
        if set(on) != set(rooms): return "rates"
        used = [u for l in on.values() for u in l]; return "units" if len(used) != len(set(used)) else None
