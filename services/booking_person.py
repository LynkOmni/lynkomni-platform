"""What lies with the person and not with one business (LynkBooking section 8; blueprint 64.12.12): what they saved, and prices they follow. One place for all 16 services, so that a page of any
of them asks in the same way.

A followed price is a search: the page names up to forty offers it found, each in its service's own words, and the cloud asks each service for its price of that moment with the service's own
engine. The person is told once, when the lowest whole price reaches what they set (automation price-alert, services/booking_automations.py); nothing is booked, another currency is never
converted, and a search of a day that is over is forgotten.

Somebody on stage is followed by name: the person is told once for each new place and event with that name on sale (automation act-alert), and what was on sale when they began is not news.

Every answer is {"ok": True, ...} or {"ok": False, "why": a short reason}."""
import json
import re
import secrets

from core.bookings import date_of, no
from services.improvements import Table
from services.booking_automations import FIND

LIST_MOST, VIEW_MOST, PLACES_MOST, FANS_MOST = 40, 2000, 10, 50


class BookingPerson:
    def __init__(s, platform):
        s.p, a = platform, platform.booking_auto; one = s.one = a.quote
        a.quote = lambda listing, ask: s.lowest(ask) if listing == "search" else one(listing, ask)
        s.ops = {"saved": s._saved, "save": s._save, "follow": s._follow, "unfollow": s._unfollow, "follows": s._follows, "places": s._places, "place_save": s._place_save, "place_drop": s._place_drop, "fan": s._fan, "fans": s._fans, "photo_report": lambda who, a, t: s.p.booking_photos.report(who, a["id"], a["reason"])}; s.stars = Table(platform.c.store.db, "bp_stars"); s.spots = Table(platform.c.store.db, "bp_places")

    def call(s, person, op, a, t):
        """None: not one of these. person: from the signed-in session, never from the page."""
        f = s.ops.get(op)
        if f is None or not person or not isinstance(a, dict): return None
        try: return f(person, a, t)
        except (KeyError, TypeError, ValueError, AttributeError, IndexError): return no("none")
    def _saved(s, who, a, t): return {"ok": True, "saved": s.p.bookings.orders.saved(who)}
    def _save(s, who, a, t): return s.p.bookings.orders.save(who, a.get("kind"), a.get("id"), a.get("on") is not False)

    # ---- places for the next ride: home, work and others, in the vault; no business sees the list
    def _places(s, who, a, t): return {"ok": True, "places": [{"id": k.partition("|")[2], "kind": r["kind"], "place": s.p.vault.get(r["ref"]) or ""} for k, r in s.spots.items() if k.startswith(f"{who}|")]}
    def _place_save(s, who, a, t):
        """There is one home and one work; a new one takes the place of the old."""
        kind, place = a["kind"], " ".join(str(a["place"]).split())[:120]; l = [(k, r) for k, r in s.spots.items() if k.startswith(f"{who}|")]
        if kind not in ("home", "work", "other") or not place: return no("none")
        for k, r in l:
            if (kind != "other" and r["kind"] == kind) or s.p.vault.get(r["ref"]) == place: s._gone(k, r); l = [x for x in l if x[0] != k]
        if len(l) >= PLACES_MOST: return no("too_many")
        s.spots.put(f"{who}|{secrets.token_hex(6)}", {"kind": kind, "ref": s.p.vault.put(f"person|{who}", "saved_place", place), "t": t}); return s._places(who, a, t)
    def _gone(s, k, r): s.p.vault.delete(r["ref"]); s.spots.pop(k)
    def _place_drop(s, who, a, t):
        k = f"{who}|{a['id']}"; r = s.spots.get(k)
        if r: s._gone(k, r)
        return s._places(who, a, t)
    def forget(s, who):
        """The account is closed: no place of the person stays."""
        for k, r in list(s.spots.items()):
            if k.startswith(f"{who}|"): s._gone(k, r)
        for k, _ in list(s.stars.items()):
            if k.startswith(f"{who}|"): s.stars.pop(k)

    # ---- somebody on stage who is followed by name
    def on_stage(s, t):
        """Everything on sale with somebody on stage, by the name in small letters: [{"what", "by", "at", "id", "in"}], the next one first."""
        out, add = {}, lambda names, x: [out.setdefault(n.casefold(), []).append(x) for n in names]
        for x in s.p.bookings.shelf("event", t):
            days = [y["from"] for y in s.p.bookings.engine(x["business"]).s["sessions"].values() if y["service"] == x["service"] and not y["stopped"] and y["from"] > t]
            if days and (x.get("page") or {}).get("with"): add(x["page"]["with"], {"what": x["what"], "by": x["name"], "at": min(days), "id": x["listing"], "in": "listing"})
        S = s.p.shows; S.t = max(S.t, t)
        for x in S.shelf():
            for v in S._on(S.engine(x["business"])):
                if v.get("with") and v["at"] > t: add(v["with"], {"what": v["name"], "by": x["name"], "at": v["at"], "id": f"{x['business']}:{v['id']}", "in": "show"})
        return {k: sorted(l, key=lambda x: (x["at"], x["id"])) for k, l in out.items()}
    def _fan(s, who, a, t):
        name = " ".join(str(a["name"]).split())[:80]; k = f"{who}|{name.casefold()}"
        if not name: return no("name")
        if a.get("on") is False: s.stars.pop(k)
        elif s.stars.get(k) is None:
            if sum(1 for x, _ in s.stars.items() if x.startswith(f"{who}|")) >= FANS_MOST: return no("too_many")
            s.stars.put(k, {"name": name, "seen": [x["id"] for x in s.on_stage(t).get(name.casefold(), [])]})
        return s._fans(who, a, t)
    def _fans(s, who, a, t):
        on = s.on_stage(t); return {"ok": True, "fans": [{"name": r["name"], "next": on.get(k.partition("|")[2], [])[:3]} for k, r in s.stars.items() if k.startswith(f"{who}|")]}
    def new_acts(s, who, t):
        """What is new with the names this person follows: each place and event once."""
        out, on = [], None
        for k, r in s.stars.items():
            if not k.startswith(f"{who}|"): continue
            on = s.on_stage(t) if on is None else on; new = [x for x in on.get(k.partition("|")[2], []) if x["id"] not in r["seen"]]
            if new: s.stars.put(k, {**r, "seen": [*r["seen"], *(x["id"] for x in new)][-200:]}); out += [x["id"] for x in new]
        return list(dict.fromkeys(out))

    # ---- the price of one offer now, from its own service
    def _open(s, m):
        b = s.p.business.db.execute("select practice from biz where lynkoid=?", (m,)).fetchone(); return bool(b) and not b[0] and s.p.account.identity_confirmed(m)
    def _one(s, x, t):
        m, ask = x["business"], x["ask"]
        if not s._open(m): return None
        if x["in"] == "lines":
            L = s.p.lines; e = L.engine(m); e.sweep(); trip = e.trip(str(ask["trip"])); r = trip and e.route(trip); taken, total = set(), 0
            if not r or trip["state"] != "planned" or e.at(trip["id"], ask["from"], True) <= t: return None
            for p in L.trips._people(ask["people"]):
                seat = None if p.get("lap") else next((y for y in e.free(trip["id"], ask["from"], ask["to"], p, taken) if bool(y["add"]) == bool(ask.get("first"))), None)
                if seat is None and not p.get("lap"): return None
                if seat: taken.add(seat["no"])
                total += e.price(trip["id"], ask["from"], ask["to"], p, seat["add"] if seat else 0, str(ask.get("code") or ""))["total"]
            return total, r["currency"]
        if x["in"] == "rentals":
            R = s.p.rentals; e = R.engine(m); e.sweep(); q = e.quote({**R._ask(e, ask["ask"]), "drivers": R._drivers("", ask["drivers"])}); return None if isinstance(q, str) else (q["total"], e.s["rules"]["currency"])
        if x["in"] == "bookings":
            total, cur = 0, None
            for y in ask["list"]:
                e = s.p.bookings.engine(m); v = e.service(str(y["service"])); q = e.quote(v["id"], y["ask"])
                if isinstance(q, str) or e.can(v["id"], y["ask"]) is not None: return None
                total += q["total"]; cur = v["currency"]
            return (total, cur) if cur else None
        if x["in"] == "listing":                                                      # any free time of that day
            q = s.one(f"{m}/{ask['service']}", {k: v for k, v in ask.items() if k != "service"}); return q and (q["total"], q["currency"])
        return None
    def lowest(s, ask):
        t = max(s.p.lines.t, s.p.rentals.t, s.p.bookings.t, int(ask.get("now") or 0)); l = []
        for S in (s.p.lines, s.p.rentals, s.p.bookings): S.t = t
        for x in ask["list"]:
            try: q = s._one(x, t)
            except (KeyError, TypeError, ValueError, AttributeError, IndexError): q = None            # a trip that was taken away, a car that was sold
            if q and q[1] == ask["currency"]: l.append(q[0])
        return {"total": min(l), "currency": ask["currency"]} if l else None

    # ---- prices that are followed
    def _follow(s, who, a, t):
        """kind and view: the page's own words to open the same search again; under: tell me when it costs this or less."""
        l, view, date = a["list"], a["view"], str(a["date"])
        if not isinstance(l, list) or not 1 <= len(l) <= LIST_MOST or not isinstance(view, str) or len(view) > VIEW_MOST or not re.fullmatch(r"\d{4}-\d\d-\d\d", date) or date < date_of(t, "UTC"): return no("none")
        ask = {"date": date, "kind": str(a["kind"])[:20], "view": view, "list": json.loads(json.dumps(l)), "currency": str(a["currency"])[:3]}; q = s.lowest({**ask, "now": t})
        if q is None: return no("full")
        A = s.p.booking_auto
        for i, x in A.alerts.items():
            if x["person"] == who and x["listing"] == "search" and x["ask"]["view"] == view and x["state"] == "on": A.alerts.pop(i)
        try: return {"ok": True, "id": A.follow(who, "search", ask, a["under"], ask["currency"])}
        except PermissionError: return no("plan")
        except ValueError as e: return no("too_many" if "most" in str(e) else "cheaper")
    def _unfollow(s, who, a, t):
        x = s.p.booking_auto.alerts.get(str(a["id"]))
        if x is None or x["person"] != who: return no("none")
        s.p.booking_auto.alerts.pop(str(a["id"])); return {"ok": True}
    def _follows(s, who, a, t):
        out, today = [], date_of(t - 86400, "UTC")
        for i, x in list(s.p.booking_auto.alerts.items()):
            if x["person"] != who or x["listing"] != "search": continue
            if x["ask"]["date"] < today: s.p.booking_auto.alerts.pop(i); continue
            out.append({"id": i, "kind": x["ask"]["kind"], "view": x["ask"]["view"], "under": x["under"], "currency": x["currency"], "until": x["ask"]["date"], "told": x.get("at_price") if x["state"] == "told" else None})
        return {"ok": True, "follows": out, "most": FIND["alerts"]["most"]}
