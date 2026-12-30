"""More of LynkBooking for the cloud (section 8; master blueprint 64.9), on core/bookings.py: rules for a stay or a sitting, the price calendar, last-minute
offers, the same time again, passes, gifts, questions before the visit and reviews. It must agree with ts/src/bookplus.ts on every case of
contract/vectors/booking-plus.v1.json (python3 tools/booking_plus_vectors.py after a change). Only the provider's answer, or cash taken at the desk, makes a pass
or a gift paid; codes are kept only as digests; words people write are only references. Everything is plain dicts inside the engine's own state ("plus")."""
import re
from datetime import datetime

from core import bookings as B

P = B.R["plus"]
EMPTY = {"n": 0, "rules": {}, "last": {}, "passes": {}, "gifts": {}, "forms": {}, "answers": {}, "reviews": {}}
TAKES = ("held", "asked", "confirmed", "checked_in")


def ok(n, least=0): return B.whole(n) and n >= least


class Plus:
    def __init__(s, book):
        s.b, s.s = book, book.s.setdefault("plus", {})
        for k, v in EMPTY.items(): s.s.setdefault(k, 0 if k == "n" else {})
        book.guards.append(s._stop); book.offers_on.append(s._offer)

    def _id(s, p): s.s["n"] += 1; return f"{p}{s.s['n']}"

    # ---- rules of a stay or a sitting
    def set_rules(s, service, r, by):
        if not s.b.may(by, "set_up"): return B.no("not_allowed")
        if not s.b.service(service): return B.no("no_service")
        g, days = r.get, r.get("no_arrival") or []
        if any(g(k) is not None and not ok(g(k), 1) for k in ("min_nights", "max_nights", "arrive_max")) or any(g(k) is not None and not ok(g(k)) for k in ("notice_s", "ahead_days")) \
           or (g("min_nights") or 1) > (g("max_nights") or 365) or any(not ok(d) or d > 6 for d in days) or len(set(days)) > 6: return B.no("rules")
        s.s["rules"][service] = {k: v for k, v in r.items() if k in ("min_nights", "max_nights", "no_arrival", "notice_s", "ahead_days", "arrive_max") and v is not None}; return {"ok": True}

    def _stop(s, v, a, start, end, but):
        r, now, zone = s.s["rules"].get(v["id"]), s.b.now(), s.b.zone(v)
        if not r: return None
        if v["way"] == "nights" and a.get("nights") is not None:
            if a["nights"] < r.get("min_nights", 1): return "stay_too_short"
            if a["nights"] > r.get("max_nights", 365): return "stay_too_long"
            if B.weekday(a["date"]) in r.get("no_arrival", []): return "no_arrival"
        if "notice_s" in r and start - now < r["notice_s"]: return "too_soon"
        if "ahead_days" in r and B.date_of(start, zone) > B.day_plus(B.date_of(now, zone), r["ahead_days"]): return "too_far"
        if "arrive_max" in r and sum(b["guests"] for b in s.b.s["bookings"].values() if b["id"] != but and b["service"] == v["id"] and b["from"] == start and b["state"] in TAKES and (b["state"] != "held" or b["until"] > now)) + a["guests"] > r["arrive_max"]: return "too_many_at_once"
        return None

    def prices(s, service, start, days, nights, guests):
        """The full price of a stay for each first night, None when it cannot be booked, and the cheapest days."""
        out, v = [], s.b.service(service)
        for i in range(min(days, 366) if v and v["way"] == "nights" else 0):
            a = {"date": B.day_plus(start, i), "nights": nights, "guests": guests}; q = s.b.quote(service, a)
            out.append({"date": a["date"], "total": None if isinstance(q, str) or s.b.can(service, a) is not None else q["total"]})
        return {"days": out, "cheapest": min((d["total"] for d in out if d["total"] is not None), default=None)}

    def set_last(s, service, within_s, bp, by):
        if not s.b.may(by, "set_up"): return B.no("not_allowed")
        if not s.b.service(service): return B.no("no_service")
        if not ok(within_s) or not ok(bp) or bp > 9000: return B.no("share")
        if bp: s.s["last"][service] = {"within_s": within_s, "bp": bp}
        else: s.s["last"].pop(service, None)
        return {"ok": True}

    def _offer(s, v, a, start):
        o = s.s["last"].get(v["id"]); return {"tag": "last_minute", "bp": o["bp"]} if o and 0 < start - s.b.now() <= o["within_s"] else None

    # ---- the same time again
    def repeat(s, service, a, every, times, customer, source, all_=False):
        v = s.b.service(service)
        if not v or v["way"] not in ("time", "table", "thing"): return B.no("no_service")
        if every not in P["repeat"]["every_days"] or not ok(times, 2) or times > P["repeat"]["max"]: return B.no("times")
        zone = s.b.zone(v); day, minute, made, missed = B.date_of(a["start"], zone), B.minute_of(a["start"], zone), [], []
        for i in range(times):
            t = B.at(B.day_plus(day, i * every), minute, zone); r = s.b.hold(service, {**a, "start": t}, customer, source)
            if r["ok"]: made.append(r["id"])
            else: missed.append({"start": t, "why": r["why"]})
        if all_ and missed:
            for i in made: s.b.cancel(i, "customer", customer)
            return B.no("not_all_free", missed=missed)
        return {"ok": True, "made": made, "missed": missed} if made else B.no("full", missed=missed)

    # ---- passes
    def sell_pass(s, name, services, uses, days, price, currency, customer, by):
        if not s.b.may(by, "desk"): return B.no("not_allowed")
        if not name.strip() or not customer.strip(): return B.no("name")
        if not services or any((s.b.service(x) or {}).get("currency") != currency for x in services): return B.no("no_service")
        if not ok(uses, 1) or uses > P["uses_max"] or not ok(days, 1) or not ok(price): return B.no("not_whole")
        i = s._id("ps"); s.s["passes"][i] = {"id": i, "name": name.strip(), "services": list(services), "uses": uses, "days": days, "price": price, "currency": currency, "customer": customer, "paid": None if price else {"ref": "free", "t": s.b.now()}}
        return {"ok": True, "id": i}

    def pass_paid(s, i, amount, ref):
        p = s.s["passes"].get(i)
        if not p: return B.no("no_pass")
        if p["paid"]: return {"ok": True} if p["paid"]["ref"] == ref else B.no("paid_already")
        if amount != p["price"]: return B.no("amount")
        p["paid"] = {"ref": ref, "t": s.b.now()}; return {"ok": True}

    def uses_left(s, i):
        """A booking that was cancelled for free, or freed, gives its use back by itself."""
        p = s.s["passes"].get(i)
        return p["uses"] - sum(1 for b in s.b.s["bookings"].values() if b["pass"] == i and (b["state"] in TAKES or (b["state"] in ("cancelled", "no_show") and b["fee"] > 0))) if p and p["paid"] else 0

    def use_pass(s, booking, i, same=False):
        """same: the desk knows both as one person, though one was only typed as a name."""
        b, p = s.b.get(booking), s.s["passes"].get(i)
        if not b or not p: return B.no("no_pass")
        if b["customer"] != p["customer"] and not same: return B.no("not_allowed")
        if not p["paid"]: return B.no("pay_first")
        if b["service"] not in p["services"]: return B.no("no_service")
        if b["from"] >= p["paid"]["t"] + p["days"] * B.DAY: return B.no("over")
        if b["paid"] or b["pass"]: return B.no("paid_already")
        if s.uses_left(i) < 1: return B.no("no_uses")
        b["pass"] = i; r = s.b.paid(booking, b["quote"]["total"], f"pass:{i}:{booking}") if b["quote"]["total"] else s.b.book(booking)
        if not r["ok"]: b["pass"], b["paid"], b["owed_back"] = None, [], 0
        s.b.touched.add(booking); return r

    # ---- gifts
    def _gift(s, code): d = s.b._digest(code); return next((g for g in s.s["gifts"].values() if g["digest"] == d), None)
    def _new(s, code, amount, currency, until, paid): i = s._id("gf"); s.s["gifts"][i] = {"id": i, "digest": s.b._digest(code), "amount": amount, "currency": currency, "until": until, "paid": paid, "used": None}; return i

    def gift(s, amount, currency, days, code):
        if not ok(amount, 1) or not ok(days, 1) or days > P["gift_days_max"] or not code.strip(): return B.no("not_whole")
        return B.no("code") if s._gift(code) else {"ok": True, "id": s._new(code, amount, currency, s.b.now() + days * B.DAY, None)}

    def gift_paid(s, i, amount, ref):
        g = s.s["gifts"].get(i)
        if not g: return B.no("no_gift")
        if g["paid"]: return {"ok": True} if g["paid"] == ref else B.no("paid_already")
        if amount != g["amount"]: return B.no("amount")
        g["paid"] = ref; return {"ok": True}

    def use_gift(s, booking, code, rest=None):
        """A gift pays for one booking, up to its amount; what is over stays on a new gift that keeps the same last day."""
        b, g = s.b.get(booking), s._gift(code)
        if not b or not g or not g["paid"]: return B.no("no_gift")
        if g["used"]: return B.no("used")
        if s.b.now() > g["until"]: return B.no("over")
        if g["currency"] != b["quote"]["currency"]: return B.no("currency")
        take = min(b["quote"]["total"] - s.b.paid_in(b), g["amount"]); over = g["amount"] - take
        if take < 1: return B.no("nothing_to_pay")
        if over and (not (rest or "").strip() or s._gift(rest)): return B.no("code")
        r = s.b.paid(booking, take, f"gift:{g['id']}")
        if not r["ok"]: return r
        g["used"] = booking
        if over: s._new(rest, over, g["currency"], g["until"], f"gift:{g['id']}")
        return {**r, "rest": over}

    def take(s, code, amount, currency, rest, ref):
        """A gift pays up to this much of something in another engine of the same business; what is over stays on a new code."""
        g = s._gift(code)
        if not g or not g["paid"] or g["used"] or s.b.now() > g["until"] or g["currency"] != currency or not ok(amount, 1): return B.no("no_gift")
        n = min(amount, g["amount"]); over = g["amount"] - n; g["used"] = ref
        if over: s._new(rest, over, currency, g["until"], f"gift:{g['id']}")
        return {"ok": True, "id": g["id"], "amount": n, "rest": over}

    def gift_back(s, booking, code):
        """What a gift paid goes back as a gift, never as money to somebody else."""
        b = s.b.get(booking)
        if not b: return B.no("no_booking")
        by, G = [p for p in b["paid"] if p["ref"].startswith("gift:")], s.s["gifts"]
        amount = min(b["owed_back"], sum(p["amount"] for p in by) - sum(g["amount"] for g in G.values() if g["paid"] == f"back:{booking}"))
        if amount < 1: return B.no("nothing_owed")
        if not code.strip() or s._gift(code): return B.no("code")
        until = max(G[p["ref"][5:]]["until"] for p in by); r = s.b.refunded(booking, amount, f"back:{booking}")
        return {"ok": True, "id": s._new(code, amount, b["quote"]["currency"], until, f"back:{booking}")} if r["ok"] else r

    # ---- calendars kept in step with other sites: each event blocks the unit once, and one that is gone from the file frees it again
    def read_calendar(s, unit, site, text, by):
        u = s.b.s["units"].get(unit)
        if not s.b.may(by, "desk"): return B.no("not_allowed")
        if not u or not site.strip() or "BEGIN:VCALENDAR" not in text or "END:VCALENDAR" not in text: return B.no("file")
        zone, keys, clash, added, bad = s.b.s["places"][u["place"]]["zone"], set(), [], 0, 0
        for ev in events(text, zone):
            if ev is None: bad += 1; continue
            key = f"{site}|{unit}|{ev['uid']}|{ev['from']}|{ev['to']}"; keys.add(key)
            if any(b["outside"] == key for b in s.b.s["busy"]): continue
            r = s.b.block(by, unit, ev["from"], ev["to"], site, key)
            if r["ok"]: added += 1; clash += r.get("clash") or []
            else: bad += 1
        was = len(s.b.s["busy"]); s.b.s["busy"] = [b for b in s.b.s["busy"] if not (b["outside"] or "").startswith(f"{site}|{unit}|") or b["outside"] in keys or b["to"] <= s.b.now()]
        return {"ok": True, "added": added, "gone": was - len(s.b.s["busy"]), "bad": bad, "clash": clash}

    # ---- questions before the visit; an answer is only a reference to where it is kept
    def set_form(s, service, form, by):
        if not s.b.may(by, "set_up"): return B.no("not_allowed")
        if not s.b.service(service): return B.no("no_service")
        if len(form) > P["form_max"] or any(not f["q"].strip() for f in form): return B.no("form")
        s.s["forms"][service] = [{"q": f["q"].strip(), "must": f["must"]} for f in form]; return {"ok": True}

    def answer(s, booking, n, ref, who):
        b = s.b.get(booking); f = s.s["forms"].get(b["service"]) if b else None
        if not f or not ok(n) or n >= len(f): return B.no("no_booking")
        if who != b["customer"] and not s.b.may(who, "desk"): return B.no("not_allowed")
        if not ref.strip(): return B.no("answer")
        s.s["answers"].setdefault(booking, {})[str(n)] = ref; return {"ok": True}

    def missing(s, booking):
        b = s.b.get(booking); got = s.s["answers"].get(booking, {})
        return [i for i, f in enumerate(s.s["forms"].get(b["service"], []) if b else []) if f["must"] and str(i) not in got]

    # ---- reviews
    def review(s, booking, stars, words, who):
        b = s.b.get(booking)
        if not b or b["customer"] != who: return B.no("not_allowed")
        if b["state"] != "checked_in": return B.no("not_there")
        if not b["from"] <= s.b.now() <= b["to"] + P["review"]["days"] * B.DAY: return B.no("time")
        if not ok(stars, 1) or stars > P["review"]["stars"]: return B.no("stars")
        if booking in s.s["reviews"]: return B.no("already")
        s.s["reviews"][booking] = {"booking": booking, "stars": stars, "words": words, "t": s.b.now(), "reply": None}; return {"ok": True}

    def reply(s, booking, words, by):
        r = s.s["reviews"].get(booking)
        if not s.b.may(by, "desk"): return B.no("not_allowed")
        if not r or r["reply"] or not words.strip(): return B.no("already")
        r["reply"] = words; return {"ok": True}

    def stars(s, service):
        l = [r["stars"] for r in s.s["reviews"].values() if s.b.get(r["booking"])["service"] == service]; n = len(l)
        return {"n": n, "tenths": (sum(l) * 20 + n) // (2 * n) if n else None}


def events(text, zone):
    """The events of a calendar file, or None for one that cannot be read. Cancelled and "free" events are left out."""
    def when(x):
        m = x and re.fullmatch(r"([0-9]{4})([0-9]{2})([0-9]{2})(?:T([0-9]{2})([0-9]{2})([0-9]{2})(Z?))?", x[1])
        if not m: return None
        date = f"{m[1]}-{m[2]}-{m[3]}"
        if not B.good_date(date): return None
        if not m[4]: return B.at(date, 0, zone)
        if m[7]:
            try: return int(datetime.fromisoformat(f"{date}T{m[4]}:{m[5]}:{m[6]}+00:00").timestamp())
            except ValueError: return None
        tz = re.search(r'TZID="?([^;:"]+)"?', x[0])
        try: return B.at(date, int(m[4]) * 60 + int(m[5]), tz[1] if tz else zone) + int(m[6])
        except Exception: return None
    ev = None
    for l in re.split(r"\r?\n", re.sub(r"\r?\n[ \t]", "", text)):
        if l == "BEGIN:VEVENT": ev = {}; continue
        if l == "END:VEVENT" and ev is not None:
            a = when(ev.get("DTSTART")); d = re.fullmatch(r"P(?:([0-9]+)W)?(?:([0-9]+)D)?(?:T(?:([0-9]+)H)?(?:([0-9]+)M)?(?:([0-9]+)S)?)?", ev.get("DURATION", ("", "-"))[1]); z = None
            if "DTEND" in ev: z = when(ev["DTEND"])
            elif a is not None and d: w, y, h, m, c = (int(x or 0) for x in d.groups()); z = a + ((w * 7 + y) * 24 + h) * 3600 + m * 60 + c
            if ev.get("STATUS", ("", ""))[1] != "CANCELLED" and ev.get("TRANSP", ("", ""))[1] != "TRANSPARENT":
                uid = ev.get("UID", ("", ""))[1]; yield {"uid": uid, "from": a, "to": z} if a is not None and z is not None and z > a and uid else None
            ev = None; continue
        m = re.fullmatch(r"([A-Z-]+)((?:;[^:]*)?):(.*)", l) if ev is not None else None
        if m: ev[m[1]] = (m[2], m[3].strip())
