"""What a hotel's and a host's own rules change on a stay (section 8; blueprint 64.12.9 and 64.12.10): taxes in the first price, rooms an agent holds, a home that is closed or out of the
nights its town allows, and the price of a week or a month. The same sums as ts/src/hotellive.ts and ts/src/homelive.ts; contract/vectors/stay-rules.v1.json compares both
(python3 tools/stay_rules_vectors.py after a change). `get(app, collection)` gives the records the desks keep (services/desk_records.py): id to content."""
import datetime
import json
import os

from core.bookings import at, date_of, day_plus, share

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOMES = json.load(open(os.path.join(ROOT, "catalog", "homes.v1.json"), encoding="utf-8"))
LIVE = ("confirmed", "checked_in", "asked")


class StayRules:
    def __init__(s, book, get):
        s.b, s.get = book, get
        book.taxes_on.append(lambda v, a, _start, net: s.tax_lines(v["place"], a, net) if v["way"] == "nights" else [])
        book.guards.append(lambda v, a, _f, _t, but: (s.agent_rooms(v["id"], a) or s.closed(v["id"], a.get("date"), a.get("nights") or 0, but)) if v["way"] == "nights" else None)
        book.offers_on.append(lambda v, a, _start: s.long_price(v["id"], a.get("nights") or 0))

    def tax_lines(s, place, a, net):
        out = []
        if not net: return out
        first = net[0]["date"]
        for t in s.get("hotel", "taxes").get(place, []):
            on = [x for i, x in enumerate(net) if t["from"] <= (d := first if t["counts"] == "arrival" else x["date"]) and (t["to"] is None or d <= t["to"]) and (t["most_nights"] is None or i < t["most_nights"])]
            if not on or (t["how"] == "stay" and all(x["date"] != first for x in on)): continue
            pay = a["guests"] - sum(1 for y in a.get("young") or [] if y < t["free_under"]); n = 1 if t["how"] in ("share", "stay") else len(on) if t["how"] == "night" else len(on) * pay
            each = share(sum(x["amount"] for x in on), t["amount"]) if t["how"] == "share" else t["amount"]
            if n and each: out.append({"tag": t["name"], "n": n, "each": each, "amount": n * each})
        return out

    def _zone(s, service): return s.b.zone(s.b.service(service))

    def _kept(s, h, night):
        """Rooms of a night an agent still holds and has not used."""
        z = s._zone(h["service"])
        if night < h["from"] or night > h["to"] or s.b.now() >= at(day_plus(night, -h["release_days"]), 0, z): return 0
        t = at(night, 1439, z); return max(0, h["rooms"] - sum(1 for b in s.b.s["bookings"].values() if b["service"] == h["service"] and s.b.live(b) and b["from"] <= t < b["to"] and b["ask"].get("agent") == h["agent"]))

    def agent_rooms(s, service, a):
        l = [h for h in s.get("hotel", "holds").values() if h["service"] == service]
        if not l or not a.get("date"): return None
        v, z = s.b.service(service), s._zone(service)
        for i in range(a.get("nights") or 0):
            d = day_plus(a["date"], i); others = sum(s._kept(h, d) for h in l if h["agent"] != a.get("agent"))
            if others and sum(1 for u in v["needs"][0] if s.b.unit_free(s.b.s["units"][u], at(d, v["enter"], z), at(day_plus(d, 1), v["leave"], z))) - others < 1: return "full"
        return None

    def closed(s, service, date, nights, but=""):
        h = s.get("homes", "homes").get(service)
        if not h or not date: return None
        if h["hidden"]: return "not_open"
        if h["ends"] and day_plus(date, nights) > h["ends"]: return "ends"
        return "night_limit" if h["limit"] and s.nights_left(service, date, nights, but) < nights else None

    def nights_left(s, service, date, nights, but=""):
        """How many of these nights, from the first one on, the town still allows."""
        lim, z, used, day = s.get("homes", "homes")[service]["limit"], s._zone(service), [], lambda d: datetime.date.fromisoformat(d).toordinal()
        for b in s.b.s["bookings"].values():
            if b["service"] == service and b["id"] != but and s.b.live(b): used += range(day(date_of(b["from"], z)), day(date_of(b["to"], z)))
        year = lambda n: datetime.date.fromordinal(n).year; first = day(date)
        for i in range(nights):
            d = first + i; every = used + list(range(first, d + 1))
            if lim["per"] == "year":
                if sum(1 for x in every if year(x) == year(d)) > lim["nights"]: return i
            elif any(sum(1 for x in every if a <= x <= a + 364) > lim["nights"] for a in range(d - 364, d + 1)): return i
        return nights

    def long_price(s, service, nights):
        l, r = s.get("homes", "long").get(service), HOMES["long"]
        if not l: return None
        t = {"tag": "month", "bp": l["month_bp"]} if nights >= r["month_nights"] else {"tag": "week", "bp": l["week_bp"]} if nights >= r["week_nights"] else None
        return t if t and t["bp"] else None
