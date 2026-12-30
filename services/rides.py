"""Taxis and airport transfers in the cloud (section 8; blueprint 64.12.12; catalog/rides.v1.json): the one place where a driver is sent and a transfer is kept, for every phone and every desk of
every operator, on core/cabs.py and services/live_desk.py.

- A page only asks; what the cloud answers counts. The price a rider reads before the yes is the price. A driver is sent only once the ride is paid, or when the rider pays the driver in cash.
- Places and ways are the operator's own table. Where a driver waits is one of those places; no position is ever sent here, and no customer sees where drivers are, only how long it takes.
- Paid is only the licensed partner's answer, or cash a driver or a desk took. Money back stays owed until `refunded`. Change a driver could not give is the rider's, off their next ride.
- Names of riders and drivers are kept in the vault. No event carries a name, a plate, a place or a code. A rider sees the driver's name and plate once that driver is on the way to them."""
import secrets
import time

from contract.tools.validate_contract import uuid4
from core.bookings import DAY, no
from core.cabs import KINDS, R, RULES, SMALL, XF, Cabs, whole
from core.secrethash import lookup_digest
from services.bookings import CASH, _ts
from services.improvements import Table
from services.live_desk import CART, KEPT, LiveDesk, People

PAY_S, LIVE_RIDE, LIVE_TRIP = 600, ("asked", "accepted", "on_way"), ("planned", "waiting", "on_way")
SENDS = {"end", "drop", "cancel", "looked", "back_on", "face", "move", "add_driver", "set_way"}                 # after these somebody may be free for whoever waits


def new_link(): return secrets.token_urlsafe(24)


class Rides(LiveDesk):
    PREFIX, KINDS, META, RECORD = "cb", KINDS, ("n", "rules", "odd", "public", *SMALL), ("rides", "trips")

    def __init__(s, platform):
        super().__init__(platform); act = lambda op: lambda e, by, a: getattr(e, op)(*a, by); role = lambda what, f: lambda e, by, a: f(e, by, a) if e.may(by, what) else no("not_allowed")
        s.ops |= {"look": s._look, "offers": s._offers, "x_offer": s._x_offer, "mine": s._mine, "ask": s._ask_ride, "x_book": s._x_book, "shuttle": s._shuttle, "pay": s._pay, "cancel": s._cancel, "change": s._change, "agree": s._agree, "quiet": s._quiet, "flight": s._flight, "desk": s._desk, "lose": s._lose, "bring": s._bring, "say": s._say, "follow": s._follow, "unfollow": s._unfollow, "rate": s._rate, "thanks": s._thanks, "split": s._split, "register": s._register}; platform.vehicle_checks.heard.append(s._registered); s.links = Table(platform.c.store.db, "cb_follow")
        own = lambda e, i: s.rec(e, i).get("customer") or s.rec(e, i).get("guest")
        s.does = {**{op: act(op) for op in ("set_way", "set_rules", "back_on", "move", "x_go")}, "add_driver": s._a_driver, "add_xcar": lambda e, by, a: e.add_xcar({**{k: a[0][k] for k in ("id", "seats", "bags", "at", "has", "own") if k in a[0]}, "driver": s._keep(e.people.m, a[0]["driver"])}, by) if e.may(by, "set_up") else no("not_allowed"), "looked": lambda e, by, a: e.looked(a[0], by, a[1] is True), "face": role("desk", lambda e, by, a: e.face(a[0], a[1] is True, s.zone(e.people.m))),
                  "ask": s._a_ask, "match": role("desk", lambda e, by, a: {"ok": True, "sent": e.match()}), **{op: role("see", lambda e, by, a, op=op: getattr(e, op)(*a)) for op in ("drop", "at_door", "start", "end")}, "cash": role("see", s._a_cash), "cancel": role("desk", lambda e, by, a: s._off(e, a[0], own(e, a[0]), "business")),
                  "change": role("desk", lambda e, by, a: e.change(a[0], s._other(a[1]))), "agree": role("desk", lambda e, by, a: e.agree(a[0], own(e, a[0]), a[1] is True)), "x_book": s._a_x_book, "ride_along": role("desk", s._a_along), "x_cash": role("desk", s._a_x_cash), "cash_back": role("desk", lambda e, by, a: s._back(e, a[0], a[1], CASH + str(a[2]))),
                  "x_flight": role("desk", lambda e, by, a: e.x_flight(*a)), "x_agree": role("desk", lambda e, by, a: e.x_agree(a[0], own(e, a[0]), a[1] is True)), "x_cancel": role("desk", lambda e, by, a: s._off(e, a[0], own(e, a[0]), "business")), "snow": role("set_up", s._a_snow), "lost_seen": role("see", s._a_lost_seen), "lost_back": role("see", s._a_lost_back), "answered": role("set_up", s._a_answered)}

    def call(s, person, m, op, a=None, now=None): return s.followed((a or {}).get("code"), now) if op == "followed" else super().call(person, m, op, a, now)   # the link is the way in: a family needs no account

    # ---- the engine of one operator
    def _biz(s, m): return s.p.business.db.execute("select country, name from biz where lynkoid=?", (m,)).fetchone()
    def zone(s, m): from core.regions import country; return country(s._biz(m)[0])["tz"]
    def fresh(s): return {"n": 0, "rules": dict(RULES), "odd": [], "public": "", "ways": {}, "credits": {}, "drops": [], "help": []}
    def make(s, m, st):
        from core.regions import business_currency
        if not st["public"]: st["public"] = uuid4(); st["rules"] = {**RULES, "currency": business_currency(None, s._biz(m)[0])}
        return Cabs(People(s.p, m), lambda: s.t, s.p.bookings.code, st)
    @staticmethod
    def acct(r): return r.setdefault("acct", {"paid": [], "back": [], "owed_back": 0, "fee": 0, "way": "online"})
    def _in(s, r): return sum(p["amount"] for p in s.acct(r)["paid"])
    def _total(s, r): return r["price"]["total"] - r["credit"] + r.get("extra", 0) - r.get("less", 0) if "ask" in r else r["price"]
    @staticmethod
    def _parts_in(r):
        """What the others paid of a shared fare: it goes back to the rider, who had paid it all."""
        x = r.get("split"); return x["each"] * len(x["in"]) if x else 0
    def due(s, r): p = s._parts_in(r); return s._total(r) - (s._in(r) - p) + max(0, sum(b["amount"] for b in s.acct(r)["back"]) - p)
    def _owed(s, r, over): p = s._parts_in(r); own = s._in(r) - p; return max(0, p + max(0, own - (s.acct(r)["fee"] if over else s._total(r) if r["state"] == "done" else max(s._total(r), own))) - sum(b["amount"] for b in s.acct(r)["back"]))

    def tell(s, m, e, r, told):
        """What the log hears of a ride or a transfer: booked, paid, begun, cancelled, given back. Each once."""
        ride, a, cur = "ask" in r, s.acct(r), e.s["rules"]["currency"]; ev = lambda t, **x: s.p.cloud.event(m, t, {"booking_id": told["id"], **x}, now=s.t); r2 = {**a, "quote": {"currency": cur}}; who = r["customer"] if ride else r["guest"]
        stands = r["driver"] is not None if ride else r["paid"] and r["state"] != "off"; over = r["state"] == ("cancelled" if ride else "off"); a["owed_back"] = s._owed(r, over)
        if stands and not told["state"]:
            told["state"] = "confirmed"; begins, w = (r["arrives"], r["price"]["s"]) if ride else (r["at"], (e.way(r["from"], r["to"]) or {"s": 60})["s"])
            ev("BookingConfirmed", kind="transfer", place_id=e.s["public"], starts_at=_ts(begins), minutes=max(1, w // 60), guests=(r["ask"].get("people") or 1) if ride else r["people"], source=r.get("source") if r.get("source") in ("lynkbooking", "own_link", "front_desk") else "front_desk", total=r["price"]["total"] if ride else r["price"], currency=cur)
            if s._person(who): s.p.booking_auto.bind(who, m, told["id"]); s.p.notifier.notify("booking_confirmed", who, f"booked:{told['id']}", s.t, business=m, record=told["id"])
        if not told["state"]: return                                       # nothing was booked: what was paid is owed back in full, and the books never knew a booking
        s.money(m, r2, told, s._total(r))
        if not told["in"] and r["state"] in ("on_way", "done"): told["in"] = True; ev("BookingCheckedIn")
        if ride and r["state"] == "done" and r["credit"] and not told.get("credit"): told["credit"] = True; s.p.booking_office.pass_money(m, earned=r["credit"])
        if over and told["state"] == "confirmed":
            told["state"] = "cancelled"; ev("BookingCancelled", by=r.get("off_by") or "business", fee=min(a["fee"], s._in(r)), currency=cur)
        elif told["state"] == "confirmed" and s._person(who) and (not stands if ride else r["car"] is None) and not over and told.get("lost") != len(r.get("steps") or []) + 1:
            told["lost"] = len(r.get("steps") or []) + 1; s.p.notifier.notify("booking_trip_changed", who, f"ride:{told['id']}:{told['lost']}", s.t, business=m, record=told["id"], facts={"parts": 1})
        s.returned(m, r2, told)

    def fee(s, m, pub):
        e = s.engine(m); r = s.rec(e, s.pub[pub]["id"]); return e.cancel_fee(r["id"]) if "ask" in r else e.x_fee(r["id"])
    def owed(s, m): e = s.engine(m); return [{"booking": r["told"]["id"], "amount": s.acct(r)["owed_back"], "currency": e.s["rules"]["currency"]} for k in s.RECORD for r in e.s[k].values() if s.acct(r)["owed_back"]]
    def clock(s, m, e): l = e.sweep(); e.match(); return l
    def changed(s, m, e, op, a, r):
        if op in SENDS: e.match()

    # ---- money
    def paid(s, pub, amount, reference, now=None):
        """The provider's own answer, written by the cloud alone; the same answer twice changes nothing. Only now a driver is sent."""
        return s._cloud(pub, now, lambda e, i: s._got(e, i, amount, reference))
    def refunded(s, pub, amount, reference, now=None): return s._cloud(pub, now, lambda e, i: s._back(e, i, amount, reference))
    def _got(s, e, i, amount, ref):
        r = s.rec(e, i); a, ride = s.acct(r), "ask" in r
        if not whole(amount, 1) or not ref: return no("not_whole")
        if any(p["ref"] == ref for p in a["paid"]): return {"ok": True}
        e.sweep(); a["paid"].append({"amount": amount, "ref": ref}); e._t("rides" if ride else "trips", i)
        if r["state"] in ("cancelled", "off"): return no("time_over")
        if ride:
            if r["hold"] is not None and s.due(r) <= 0: r["hold"] = None; e.match()
            return {"ok": True}
        return e.x_paid(i) if not r["paid"] and s.due(r) <= 0 else {"ok": True}
    def _back(s, e, i, amount, ref):
        r = s.rec(e, i); a = s.acct(r)
        if any(b["ref"] == ref for b in a["back"]): return {"ok": True}
        if not whole(amount, 1) or amount > a["owed_back"]: return no("not_whole")
        apart = min(amount, max(0, s._parts_in(r) - sum(b.get("apart", 0) for b in a["back"]))); a["back"].append({"amount": amount, "ref": ref, **({"apart": apart} if apart else {})}); e._t("rides" if "ask" in r else "trips", i); return {"ok": True}
    def _off(s, e, i, who, by):
        r = s.rec(e, i); x = e.cancel(i, who) if "ask" in r else e.x_cancel(i, who)
        if x["ok"]: s.acct(r)["fee"] = x["fee"] = 0 if by == "business" else min(x["fee"], s._in(r)); r["off_by"] = by
        return x

    # ---- what a customer sees
    def shelf(s, now=None):
        """Every operator whose identity check is done, by its name: nobody is put first."""
        out = []
        for m, _ in s.meta.items():
            e, b = s.engine(m), s.open_to_all(m); X = e.s["rules"]
            if b and e.s["ways"] and (X["fares"] or X.get("shuttle")): out.append({**b, "local": any(e.can(d)["ok"] for d in e.s["drivers"]), "transfer": bool(e.s["xcars"] and ((X.get("xfer") and X["airports"]) or X.get("shuttle")))})
        return sorted((x for x in out if x["local"] or x["transfer"]), key=lambda x: (x["name"].casefold(), x["business"]))
    def _look(s, e, m, who, a):
        X, k = e.s["rules"], {}
        for d in e.s["drivers"].values():
            if e.can(d["id"])["ok"]: k[d["kind"]] = max(k.get(d["kind"], 0), d["seats"])
        return {"ok": True, "now": s.t, "zone": s.zone(m), "places": e.places(), "ways": e.s["ways"], "rules": X, "kinds": k, "vehicles": len(e.s["xcars"]), "credit": e.s["credits"].get(who, 0), "runs": [r for r in e.runs(s.zone(m)) if r["left"] > 0 and s._stays(m, who, r["at"])] if X.get("shuttle") else []}
    def _want(s, a):
        n, needs = a.get("people") or 1, [str(x)[:20] for x in a.get("needs") or []][:4]
        if not whole(n, 1) or n > 30: raise ValueError("people")
        return {"from": str(a["from"]), "to": str(a["to"]), "people": n, "area": str(a["from"]), **({"shared": True} if a.get("shared") is True else {}), **({"needs": needs} if needs else {})}
    def _again(s, e, who, a):
        """The driver of an earlier ride whom this rider gave good stars; anybody else's name is not taken."""
        r = s.pub.get(str(a.get("again") or "")); d = r and r["m"] == e.people.m and (x := e.ride(r["id"])) and x["customer"] == who and x["driver"]; return {"again": d} if d and d in e.liked(who) else {}
    def _offers(s, e, m, who, a):
        """For each kind: the price, and in how many minutes somebody is really there."""
        e.sweep(); w = {**s._want(a), **s._again(e, who, a)}; out = []
        for k in R["kinds"]:
            if not any(d["kind"] == k for d in e.s["drivers"].values()): continue
            o = e.offer({**w, "kind": k}); out.append({"kind": k, "why": None, "price": o["price"], "wait_min": o["wait_min"]} if o["ok"] else {"kind": k, "why": o["why"]})
        return {"ok": True, "offers": out}
    def _x_want(s, a):
        x = {"way": "out" if a["way"] == "out" else "in", "airport": str(a["airport"]), "place": str(a["place"]), "at": a["at"], "people": a["people"], "bags": a["bags"], "needs": [str(n)[:20] for n in a.get("needs") or []][:4]}
        if not whole(x["at"], 1) or not whole(x["people"], 1) or not whole(x["bags"]) or x["at"] > s.t + 400 * DAY: raise ValueError("transfer")
        return x
    def _x_offer(s, e, m, who, a): r = e.x_group(s._x_want(a)); return {**r, "step": e.s["rules"]["xfer"]["step"]} if r["ok"] else r
    def _mine(s, e, m, who, a):
        e.sweep(); of = {r["driver"]: r["told"]["id"] for r in e.s["rides"].values() if r["customer"] == who and r.get("stars") and r["driver"]}; return {"ok": True, "credit": e.s["credits"].get(who, 0), "liked": [{"ride": of[d], "name": s.p.vault.get(e.s["drivers"][d]["name"]) or ""} for d in e.liked(who)][:5], "rides": [s._card(e, r) for r in e.s["rides"].values() if r["customer"] == who and r["asked"] > s.t - KEPT and not (r["state"] == "cancelled" and not s._in(r) and not r["driver"])], "trips": [s._x_card(e, t) for t in e.s["trips"].values() if t["guest"] == who and t["at"] > s.t - KEPT and not (t["state"] == "off" and not s._in(t))]}
    def _money(s, r): a = s.acct(r); return {"id": r["told"]["id"], "way": a["way"], "paid": s._in(r) - s._parts_in(r) - sum(b["amount"] - b.get("apart", 0) for b in a["back"]), "fee": a["fee"], "owed": a["owed_back"], "due": max(0, s.due(r))}
    def _card(s, e, r):
        d = e.s["drivers"].get(r["driver"] or ""); return {"ask": {k: v for k, v in r["ask"].items() if k != "again"}, **{k: r[k] for k in ("price", "asked", "arrives", "state", "started", "ended", "next", "credit", "hold")}, **{k: r[k] for k in ("lost", "extra", "less", "said", "there", "stars", "thanks", "split") if k in r}, "followed": sum(1 for _, x in s.links.items() if x["pub"] == r["told"]["id"]), "steps": [{"t": x["t"], "what": x["what"]} for x in r["steps"]], "driver": d and {"name": s.p.vault.get(d["name"]) or "", "plate": d["plate"]}, "fee_now": e.cancel_fee(r["id"]), **s._money(r)}
    def _x_card(s, e, t):
        c = e.s["xcars"].get(t["car"] or ""); return {**{k: t[k] for k in ("people", "bags", "needs", "from", "to", "flight", "at", "price", "code", "state", "free_min", "step_price", "asks", "until", "run", "group") if k in t}, "booked": t["paid"], "no": t["id"][1:], "car": c and {"id": c["id"], "driver": s.p.vault.get(c["driver"]) or "", "seats": c["seats"], "bags": c["bags"]}, "fee_now": e.x_fee(t["id"]), **s._money(t)}

    # ---- the customer's steps
    def _ask_ride(s, e, m, who, a):
        """key: the page's own word for this try, so that a press sent twice after a bad connection sends one driver."""
        k = str(a.get("kind") or "taxi"); cash = a.get("way") == "cash"
        if k not in R["kinds"]: return no("none")
        if sum(1 for r in e.s["rides"].values() if r["customer"] == who and r["state"] in LIVE_RIDE) >= 5: return no("too_many")
        r = e.ask({**s._want(a), **s._again(e, who, a), "kind": k}, {"customer": who, "key": f"{who}|{str(a['key'])[:60]}", "source": a["source"] if a.get("source") in ("lynkbooking", "own_link") else "lynkbooking", **({} if cash else {"pay_by": s.t + PAY_S})})
        if not r["ok"]: return r
        x = e.ride(r["id"])
        if "acct" not in x:
            s.acct(x)["way"] = "cash" if cash else "online"; e.use_credit(x["id"])
            if s.due(x) <= 0: x["hold"] = None
        e.match(); s._done(m, e); return {"ok": True, "order": x["told"]["id"], "amount": 0 if cash else max(0, s.due(x))}
    def _x_book(s, e, m, who, a):
        """One car, or several for a group that go together: all of them or none, paid in one go."""
        w = s._x_want(a); o = e.x_group(w)
        if not o["ok"]: return o
        l = o.get("cars") or [{"car": o["car"], "price": o["price"], "people": w["people"], "bags": w["bags"]}]; made = []
        for j, c in enumerate(l):
            r = s._x_one(e, who, a, w, o, c, j)
            if not r["ok"]:
                for i in made: s._off(e, i, who, "business")
                return r
            made.append(r["id"])
        t = e.trip(made[0]); s._done(m, e)
        if len(made) > 1:
            for i in made: e.trip(i)["group"] = t["told"]["id"]; e._t("trips", i)
            s._done(m, e)
        return {"ok": True, "order": t["told"]["id"], "amount": sum(max(0, s.due(e.trip(i))) for i in made)}
    def _x_one(s, e, who, a, w, o, c, j):
        return e.x_book({"key": f"{who}|{str(a['key'])[:60]}{f'#{j}' if j else ''}", "guest": who, "from": o["from"], "to": o["to"], "at": o["at"], "price": c["price"], "people": c["people"], "bags": c["bags"], "needs": [] if j else w["needs"], "car": c["car"], "flight": str(a["flight"]).strip().upper()[:10] or None if a.get("flight") and w["way"] == "out" else None, "step_price": e.s["rules"]["xfer"]["step"], "paid": False, "source": "lynkbooking"})
    def _together(s, e, t): return [x for x in e.s["trips"].values() if x.get("group") == t["group"] and not x["paid"] and x["state"] == "planned"] if t.get("group") else [t]
    def cars_in(s, m, pub):
        """The cars of one group are paid in one go, on the provider's own answer: each gets its own part."""
        y = s.p.booking_links.t.get(f"{m}|cars:{pub}"); s._cloud(pub, s.t or None, lambda e, i: [s._got(e, x["id"], s.due(x), y["parts"][-1]["ref"]) for x in s._together(e, e.trip(i))] and {"ok": True})
    def _stays(s, m, who, t):
        """The shuttle is for the house's own guests: from a day before they come until the day after they leave."""
        b = s.p.bookings.engine(m); return any(x["customer"] == who and x["state"] in ("confirmed", "checked_in") and not x["clash"] and x["from"] - DAY <= t <= x["to"] + DAY and b.service(x["service"])["way"] == "nights" for x in b.s["bookings"].values())
    def _shuttle(s, e, m, who, a):
        if not s._stays(m, who, a["at"]): return no("guests_only")
        r = e.ride_along({"key": f"{who}|{str(a['key'])[:60]}", "guest": who, "car": str(a["car"]), "from": str(a["from"]), "at": a["at"], "people": a.get("people") or 1, "source": "lynkbooking"}, s.zone(m))
        if not r["ok"]: return r
        t = e.trip(r["id"]); s._done(m, e); return {"ok": True, "order": t["told"]["id"], "amount": 0}
    def _a_along(s, e, by, a): x = a[0]; return e.ride_along({"key": f"desk|{x['key']}", "guest": s._keep(e.people.m, x["guest"]), "car": str(x["car"]), "from": str(x["from"]), "at": x["at"], "people": x["people"]}, s.zone(e.people.m))
    def _pay(s, e, m, who, a):
        """What is due now, paid on LynkCart's own page. Only the provider's answer sends a driver."""
        e.sweep(); r = s._own(e, m, who, a); d = s.due(r)
        if r["state"] in ("cancelled", "off"): return no("hold_over")
        if "ask" not in r and not r["paid"] and len(l := s._together(e, r)) > 1: return {**s.ask_money(m, who, f"cars:{r['group']}", sum(s.due(x) for x in l), max(s.t + 60, min(x["until"] for x in l))), "order": r["told"]["id"]}
        if d <= 0: return no("nothing_due")
        return s.ask_money(m, who, r["told"]["id"], d, max(s.t + 60, r["hold"] or 0 if "ask" in r else r["until"]) if (r.get("hold") if "ask" in r else not r["paid"]) else s.t + 30 * DAY)
    def _cancel(s, e, m, who, a):
        r = s._own(e, m, who, a); x = s._off(e, r["id"], who, "customer")
        if x["ok"]: e.match(); s._done(m, e)
        return {"ok": True, "owed_back": s.acct(r)["owed_back"], "fee": x["fee"]} if x["ok"] else x
    @staticmethod
    def _other(x): return {k: str(x[k]) if k == "to" else [str(p) for p in x[k]][:5] for k in ("to", "stops") if x.get(k)}
    def _change(s, e, m, who, a): r = s._own(e, m, who, a); return e.change(r["id"], s._other(a)) if "ask" in r else no("state")
    def _agree(s, e, m, who, a):
        r = s._own(e, m, who, a); ride = "ask" in r; x = e.agree(r["id"], who, a["yes"] is True) if ride else e.x_agree(r["id"], who, a["yes"] is True)
        if x["ok"] and not ride and r["state"] == "off": r["off_by"] = "customer"
        return x
    def _quiet(s, e, m, who, a):
        """The rider's own trusted contacts and the operator's owner and managers are told now, with the ride's number alone, and its desk sees it. Nothing changes on the driver's screen."""
        r = s._own(e, m, who, a); x = e.quiet(r["id"], who) if "ask" in r else no("state")
        if x["ok"]:
            for p in dict.fromkeys([*s.p.account.safe.trusted(who), m, *(k.split("|", 1)[1] for k, y in s.p.shared.roles.items() if k.startswith(m + "|") and y["role"] == "manager")]): s.p.notifier.notify("duress_alert", p, f"ride:{r['told']['id']}:{s.t // 300}", s.t, business=m, record=r["told"]["id"])
        return x
    # ---- after the ride, and a family that follows it
    def _lose(s, e, m, who, a): return e.lose(s._own(e, m, who, a)["id"], str(a["what"]), who)
    def _bring(s, e, m, who, a): r = s._own(e, m, who, a); x = e.bring(r["id"], who); return {**x, "amount": max(0, s.due(r))} if x["ok"] else x
    def _say(s, e, m, who, a): return e.say(s._own(e, m, who, a)["id"], str(a["what"]), who)
    def _rate(s, e, m, who, a): r = s._own(e, m, who, a); return e.rate(r["id"], who, a["stars"]) if "ask" in r else no("state")
    def _thanks(s, e, m, who, a):
        """Something extra for the driver, paid on LynkCart's own page; nothing is chosen beforehand and cash needs no page."""
        r = s._own(e, m, who, a)
        if "ask" not in r or s.acct(r)["way"] != "online" or s.due(r) > 0: return no("state")
        x = e.thanks(r["id"], who, a["amount"]); return {**x, "amount": max(0, s.due(r))} if x["ok"] else x
    def _split(s, e, m, who, a):
        """Each of the others gets a page of their own at LynkCart for an equal part; whoever pays, it goes back to the rider, who paid the whole fare."""
        r, L = s._own(e, m, who, a), s.p.booking_links; pub = r["told"]["id"]
        if "ask" not in r or s.acct(r)["way"] != "online" or s.due(r) > 0: return no("state")
        x = e.split(r["id"], who, a["n"])
        if not x["ok"]: return x
        try: codes = [L.make(m, f"fare:{pub}:{j}", x["each"], s.t + 14 * DAY, who, now=s.t)["code"] for j in range(2, a["n"] + 1)]
        except (ValueError, KeyError): r.pop("split"); e._t("rides", r["id"]); return no("cannot_pay")
        return {"ok": True, "each": x["each"], "codes": codes}
    def fare_in(s, m, i):
        """One of the others has paid, on the provider's own answer (services/booking_links.py)."""
        pub, _, j = i.rpartition(":"); y = s.p.booking_links.t.get(f"{m}|fare:{i}"); ref = CART + y["link"]
        def f(e, k):
            r = s.rec(e, k)
            if any(p["ref"] == ref for p in s.acct(r)["paid"]) or not e.split_in(k, int(j))["ok"]: return no("state")
            s.acct(r)["paid"].append({"amount": y["amount"], "ref": ref}); s.p.booking_office.pass_money(m, sold=y["amount"]); e._t("rides", k); return {"ok": True}
        return s._cloud(pub, s.t or None, f)
    def _follow(s, e, m, who, a):
        """A link for the family. Its code travels after the # of the address, is kept only as a digest and ends with the ride."""
        r = s._own(e, m, who, a); pub = r["told"]["id"]
        if "ask" not in r or r["state"] not in LIVE_RIDE: return no("state")
        if sum(1 for _, x in s.links.items() if x["pub"] == pub) >= R["after"]["follow_links"]: return no("too_many")
        code = new_link(); s.links.put(lookup_digest(code), {"pub": pub, "m": m, "id": r["id"]}); return {"ok": True, "follow": code}
    def _unfollow(s, e, m, who, a):
        pub = s._own(e, m, who, a)["told"]["id"]
        for k in [k for k, x in s.links.items() if x["pub"] == pub]: s.links.pop(k)
        return {"ok": True}
    def followed(s, code, now=None):
        """What the family sees: the way, the car and when the rider arrives. Never the price, the rider's name, a phone number or where the car is."""
        x = s.links.get(lookup_digest(str(code)[:80])); s.t = int(time.time() if now is None else now)
        if x is None: return no("none")
        e = s.engine(x["m"]); r = e.ride(x["id"]); d = e.s["drivers"].get(r["driver"] or "")
        if r["state"] == "cancelled" or (r["ended"] and s.t > r["ended"] + R["after"]["follow_ends_s"]): s.links.pop(lookup_digest(str(code)[:80])); return no("over")
        go = r["started"] or r["arrives"]; return {"ok": True, "from": r["ask"]["from"], "to": r["ask"]["to"], "state": r["state"], "there": r["ended"] or r.get("there") or (go + r["price"]["s"] if go else None), "driver": d and {"name": s.p.vault.get(d["name"]) or "", "plate": d["plate"]}, "business": s._biz(x["m"])[1], "now": s.t, "zone": s.zone(x["m"])}
    def _told_lost(s, e, r): s.p.notifier.notify("booking_left_behind", r["customer"], f"lost:{r['told']['id']}:{len(r['steps'])}", s.t, business=e.people.m, record=r["told"]["id"]) if s._person(r["customer"]) else None
    def _a_lost_seen(s, e, by, a):
        x = e.lost_seen(a[0], a[1] is True, by)
        if x["ok"]: s._told_lost(e, e.ride(a[0]))
        return x
    def _a_lost_back(s, e, by, a):
        """Given back to the rider. What bringing it cost and was not paid online is paid to the driver in cash now."""
        x = e.lost_back(a[0], by); r = e.ride(a[0])
        if x["ok"] and (d := s.due(r)) > 0: s.acct(r)["paid"].append({"amount": d, "ref": f"{CASH}{a[0]}:{len(s.acct(r)['paid'])}"})
        return x
    def _a_answered(s, e, by, a):
        x = e.answered(a[0], a[1], by); r = e.ride(a[0])
        if x["ok"] and s._person(r["customer"]): s.p.notifier.notify("booking_answered", r["customer"], f"said:{r['told']['id']}:{len(r['steps'])}", s.t, business=e.people.m, record=r["told"]["id"])
        return x
    def _flight(s, e, m, who, a):
        """The guest's flight lands at another time: the vehicle comes then, or it is said at once that none is free."""
        t = s._own(e, m, who, a)
        if "ask" in t or not t["flight"] or not whole(a["lands"], 1) or not s.t < a["lands"] < t["at"] + 3 * DAY: return no("state")
        was = t["at"], t["car"]; r = e.x_flight(t["id"], a["lands"], t["from"])
        if not r["ok"]: t["at"], t["car"] = was
        return r

    # ---- an operator's desks
    # ---- the official vehicle register, asked by the owner or a manager after they saw what it costs
    def _reg(s, m): return s.p.vehicle_checks.offer(s._biz(m)[0])
    def _register(s, e, m, who, a):
        """Is this driver's vehicle the business's, and not reported stolen? Only the register's partner answers, and only the cloud writes it down (services/vehicle_checks.py)."""
        d, o = e.s["drivers"][str(a["driver"])], s._reg(m)
        if not e.may(who, "set_up"): return no("not_allowed")
        if not o["open"] or "price" not in o: return no("soon")
        if a.get("price") != o["price"]: return {**no("price"), "price": o["price"]}
        put = lambda k, v: s.p.vault.put(f"cb|{m}", k, v); s.p.vehicle_checks.ask(m, f"cab:{d['id']}", s._biz(m)[0], put("plate", str(d.get("plate") or "")), put("business", s._biz(m)[1]), "manager", True, now=s.t); return {"ok": True}
    def _registered(s, m, unit, state, t):
        """A clear yes is the vehicle's paper. Anything else is for a person to look at: the register can be late or wrong, and nobody is stopped by it."""
        if unit.startswith("cab:") and state == "matches": s.t = t; e = s.engine(m); e.paper(unit[4:], "vehicle", "ok"); s._done(m, e)
    def _asked(s, m, d): x = s.p.vehicle_checks.of_unit(m, f"cab:{d['id']}"); return {"register": x["result"]} if x else {}

    def _desk(s, e, m, who, a):
        """All a desk needs to go on by itself. Who only drives gets no money of others."""
        if not e.may(who, "see"): return no("not_allowed")
        e.sweep(); full = e.may(who, "desk"); on = lambda r: r["state"] in LIVE_RIDE or (r["ended"] or r["asked"]) > s.t - 3 * DAY or s.acct(r)["owed_back"]; tr = lambda t: t["state"] in LIVE_TRIP or t["at"] > s.t - 3 * DAY or s.acct(t)["owed_back"]
        def bare(r, name): return {**{k: v for k, v in r.items() if k not in ("told", "off_by", "acct")}, name: s._name(r[name]), "key": r["id"], "acct": {**s._money(r), "id": r["id"]}}
        return {"ok": True, "n": e.s["n"], "now": s.t, "checked": s.p.account.identity_confirmed(m), "rules": e.s["rules"], "ways": e.s["ways"], "register": s._reg(m), "spots": [{"name": p["name"], "at": p["at"]} for p in s.p.map_cloud.places(m)] if e.may(who, "set_up") else [], "drivers": [{**d, "name": s.p.vault.get(d["name"]) or "", **s._asked(m, d)} for d in e.s["drivers"].values()], "rides": [bare(r, "customer") for r in e.s["rides"].values() if on(r)],
                "xcars": [{**c, "driver": s.p.vault.get(c["driver"]) or ""} for c in e.s["xcars"].values()], "trips": [bare(t, "guest") for t in e.s["trips"].values() if tr(t)] if full else [], "whos": s.p.booking_people.of_desk(m, {i: (t.get("told") or {}).get("id") for i, t in e.s["trips"].items() if tr(t)}) if full else {}, "drops": e.s["drops"][-200:], "help": [h for h in e.s["help"] if (r := e.ride(h["ride"])) and r["state"] == "on_way"], "told": {}}

    def _a_driver(s, e, by, a): x = a[0]; return e.add_driver({**{k: x[k] for k in ("kind", "seats", "helmets", "needs", "at", "plate") if k in x}, "name": s._keep(e.people.m, x["name"])}, by) if e.may(by, "set_up") else no("not_allowed")
    def _a_ask(s, e, by, a):
        """Called in at the desk: the rider pays the driver in cash."""
        if not e.may(by, "desk"): return no("not_allowed")
        x, w = a; r = e.ask({**s._want(x), "kind": str(x.get("kind") or "taxi")}, {"customer": s._known(e, w["customer"]), "key": f"desk|{w['key']}", "source": "own_link"})
        if r["ok"] and "acct" not in e.ride(r["id"]): s.acct(e.ride(r["id"]))["way"] = "cash"; e.use_credit(r["id"])
        return r
    def _known(s, e, name):
        """The same typed name is the same person here, so that change left over comes off their next ride."""
        n = str(name).strip().casefold(); return next((r["customer"] for r in reversed(e.s["rides"].values()) if r["customer"].startswith("pii_") and s._name(r["customer"]).casefold() == n), None) or s._keep(e.people.m, name)
    def _a_cash(s, e, by, a):
        i, given, back = a; r = e.ride(i); x = e.cash(i, given, back)
        if x["ok"]:
            d = s.due(r) - (r["lost"]["pays"] if (r.get("lost") or {}).get("state") == "coming" else 0)
            if d > 0: s.acct(r)["paid"].append({"amount": d, "ref": f"{CASH}{i}"})
            if x["kept"]: s.p.booking_office.pass_money(e.people.m, sold=x["kept"], account="1000")
        return x
    def _a_x_book(s, e, by, a):
        if not e.may(by, "desk"): return no("not_allowed")
        x = a[0]; r = e.x_book({**{k: x[k] for k in ("from", "to", "at", "price", "people", "bags", "needs", "flight", "step_price", "car") if x.get(k) is not None}, "guest": s._keep(e.people.m, x["guest"]), "key": f"desk|{x['key']}", "paid": True, "source": "front_desk"})
        if r["ok"]: s.acct(e.trip(r["id"]))["way"] = "cash"
        return r
    def _a_x_cash(s, e, by, a):
        t = e.trip(a[0]); d = s.due(t) if t else 0
        if d <= 0 or t["state"] == "off": return no("state")
        s.acct(t)["paid"].append({"amount": d, "ref": f"{CASH}{t['id']}:{len(s.acct(t)['paid'])}"}); e._t("trips", t["id"]); return {"ok": True}
    def _a_snow(s, e, by, a):
        l = e.snow(*a)
        for x in l:
            t = e.trip(x["id"])
            if t["state"] == "off": s.acct(t)["fee"] = min(s._in(t), t["price"] - x["guest_back"]); t["off_by"] = "business"
        return {"ok": True, "list": l}

    # ---- LynkAssist and booking for work
    def find(s, svc, start, to, ask):
        """Offers now between two places the operators know, for LynkAssist: with the full price. The order is the name."""
        out = []
        for x in s.shelf(ask.get("now")):
            e = s.engine(x["business"]); names = {p.casefold(): p for p in e.places()}; a, b = names.get(start.strip().casefold()), names.get(to.strip().casefold())
            if not a or not b or a == b or svc != "local" or not x["local"]: continue
            for k in R["kinds"]:
                o = e.offer({"from": a, "to": b, "kind": k, "people": ask["guests"], "area": a}) if any(d["kind"] == k for d in e.s["drivers"].values()) else {"ok": False}
                if o["ok"]: out.append({"listing": f"{x['business']}/{k}", "name": x["name"], "what": k, "from": a, "to": b, "date": ask["date"], "leaves": _ts(s.t + o["wait_min"] * 60), "arrives": _ts(s.t + o["wait_min"] * 60 + o["price"]["s"]), "total": o["price"]["total"], "currency": e.s["rules"]["currency"]}); break
        return out
    def stops(s, svc): return sorted({p for x in s.shelf(s.t or None) for p in s.engine(x["business"]).places()}, key=str.casefold)
    def view(s, pub):
        r = s.pub.get(pub)
        if r is None: return None
        m = r["m"]; e = s.engine(m); x = s.rec(e, r["id"]); ride = "ask" in x; st = {"asked": "held" if x.get("hold") else "confirmed", "accepted": "confirmed", "on_way": "checked_in", "done": "checked_in", "cancelled": "cancelled", "planned": "confirmed" if x.get("paid") else "held", "waiting": "confirmed", "off": "cancelled"}[x["state"]]
        return {"m": m, "customer": x["customer"] if ride else x["guest"], "state": st, "total": s._total(x), "fee": s.fee(m, pub), "currency": e.s["rules"]["currency"], "from": x["asked"] if ride else x["at"], "until": (x["hold"] if ride else x["until"]) if st == "held" else None, "kind": "transfer", "what": s._biz(m)[1], "zone": s.zone(m), "keep": lambda who: None, "stop": lambda who, now: s.call(who, m, "cancel", {"order": pub}, now)}
