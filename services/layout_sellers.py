"""More sellers around a layout, in the cloud (LL piece 9; owner locked 26 December 2026; claude/lynkomni-lynklayout-earnings.md; section 8). The rules are core/layout_sell.py.
Every one of them sells through the one order of services/layout_orders.py: here is only what each has to give, and for how much. A business says yes once, when it switches
this on, to the share it was shown; the maker of a layout never pays for it. On its own customers a business pays nothing. No record here says who the buyer is."""
import time

from core import layout_money as LM
from core import layout_sell as LS
from services.improvements import Table
from services.layouts import Refused
from services.saved_layouts import large, small

DAY = 86400


class LayoutSellers:
    def __init__(s, platform):
        db = platform.c.store.db; s.p, s.t = platform, Table(db, "ls_lists"); s.ready = lambda: []                     # the free ready templates are handed in by the page's register
        s.adult = lambda seller, now=None: False                                                                      # LynkCheck's own word that everybody who comes is an adult; without it nobody is offered
        O = platform.layout_orders
        for e, f in (("E4", s._places), ("E5e", s._places), ("E5t", s._places), ("E6", s._template), ("E7", s._planner), ("E15", s._crew)): O.door(e, f)

    def _t(s, now): return int(time.time() if now is None else now)

    def _put(s, m, by, i, kind, x, now):
        s.p.layout_money._may(m, by)
        if any(isinstance(x.get(k, 0), bool) or not isinstance(x.get(k, 0), int) or x.get(k, 0) < 0 for k in ("price", "free_days", "keep_bp", "keep", "until", "day", "last")) or x.get("keep_bp", 0) > 10000: raise Refused("number")
        was = s.t.get(f"{m}|{i}")
        if was is not None and was["taken"] and was["kind"] != kind: raise Refused("used")
        s.t.put(f"{m}|{i}", {"free_days": 0, "keep_bp": 0, "keep": 0, "until": 0, **x, "m": m, "by": by, "kind": kind, "on": True, "at": s._t(now), "taken": was["taken"] if was is not None else {}}); return f"{m}|{i}"

    def off(s, m, by, i):
        """Switched off: nothing new is sold; what is sold stays sold."""
        s.p.layout_money._may(m, by); r = s._mine(f"{m}|{i}", m); r["on"] = False; return True

    def _mine(s, key, m):
        r = s.t.get(key)
        if r is None or r["m"] != m: raise Refused("none")
        return r

    # ---- what a business gives
    def stalls(s, m, by, i, places, day, last=None, free_days=0, keep_bp=0, now=None):
        """E4: a market lets its stalls from the layout. places: {name: price for the whole time}."""
        if not places or len(places) > LS.SELL["most_places"] or any(not LM._whole(n) or not n for n in places.values()) or (last or day) < day: raise Refused("number")
        return s._put(m, by, i, "E4", {"places": {k: [n, False] for k, n in places.items()}, "order": list(places), "day": day, "last": last or day, "free_days": free_days, "keep_bp": keep_bp}, now)

    def fill(s, m, by, i, kind, places, day, until, keep=0, now=None):
        """E5: places that are still free, given to people who look for something that day, only after this yes. kind: E5e for an event or a film, E5t for a restaurant.
        places: [name, price, wheelchair]. until: the last moment at which one is sold."""
        if kind not in ("E5e", "E5t") or not places or len(places) > LS.SELL["most_places"] or any(not LM._whole(n) for _, n, _ in places): raise Refused("number")
        return s._put(m, by, i, kind, {"places": {k: [n, bool(a)] for k, n, a in places}, "order": [k for k, _, _ in places], "day": day, "last": day, "until": until, "keep": keep}, now)

    def template(s, m, by, i, book, price, now=None):
        """E6: a designer's own layout for sale. The ready ones stay free: a copy of one is not somebody's work."""
        b = {**book, "guests": [], "at_table": {}, "ok": False}
        if not LS.own_work(b, s.ready()): raise Refused("ready_one")
        return s._put(m, by, i, "E6", {"book": small(b), "name": str(book.get("name") or "")[:60], "price": price}, now)

    def planner(s, m, by, i, price, free_days=0, keep_bp=0, now=None): return s._put(m, by, i, "E7", {"price": price, "free_days": free_days, "keep_bp": keep_bp}, now)

    def crew(s, m, by, i, rates, have, free_days=0, keep_bp=0, now=None):
        """E15: workers for a day, adults only, who are the seller's own people or its own business. rates: a price for an hour; have: how many of each may come on one day."""
        if not s.adult(m, s._t(now)): raise Refused("adults")
        if not rates or set(rates) - set(LS.SELL["roles"]) or set(have) != set(rates) or any(not LM._whole(n) or not n for n in [*rates.values(), *have.values()]): raise Refused("number")
        return s._put(m, by, i, "E15", {"rates": dict(rates), "have": dict(have), "free_days": free_days, "keep_bp": keep_bp}, now)

    # ---- what people see
    def free(s, key, now=None):
        """The places that may be taken now, with their prices, in the business's own order: the last ones stay for the door."""
        t = s._t(now); r = s.t.get(key)
        if r is None or not r["on"] or not s._open(r, t): return {}
        busy = set(r["taken"]); l = [n for n in r["order"] if n not in busy] if r["kind"] == "E4" else LS.offered([[n, r["places"][n][1]] for n in r["order"]], r["keep"], busy); return {n: r["places"][n][0] for n in l}

    def _open(s, r, t): return t // DAY <= r["day"] and (not r["until"] or t < r["until"])

    def today(s, day, now=None):
        """Something to do that day: what still has places, the soonest first and then the one with most of them. Nobody pays to stand higher."""
        l = []
        for k, r in s.t.items():
            if r["kind"] in ("E5e", "E5t") and r["day"] == day and s.p.layout_orders.verified(r["m"], s._t(now)):
                f = s.free(k, now)
                if f: l.append({"id": k, "kind": r["kind"], "places": len(f), "from": min(f.values()), "until": r["until"]})
        return sorted(l, key=lambda x: (x["until"], -x["places"], x["id"]))

    def templates(s): return [{"id": k, "name": r["name"], "price": r["price"]} for k, r in s.t.items() if r["kind"] == "E6" and r["on"]]

    # ---- the doors into the one order
    def _ref(s, part, o): return f"{o['ref']}|{part['id']}"

    def _list(s, part, kind=None):
        r = s.t.get(part.get("list") or ""); return r if r is not None and r["m"] == part["seller"] and r["kind"] == (kind or part["earning"]) else None

    def _places(s, what, part, o):
        r = s._list(part); ref = s._ref(part, o); names = part.get("places") or []
        if r is None: return None
        if what == "price":
            f = s.free(part["list"], o["now"]); f.update({n: r["places"][n][0] for n in names if r["taken"].get(n) == ref})
            if not names or len(set(names)) != len(names) or any(n not in f for n in names) or not r["day"] <= o["day"] <= r["last"]: return None
            paid = sum(1 for n in names if f[n]); return {"amount": sum(f[n] for n in names), "free_days": r["free_days"] if r["kind"] == "E4" else 0, "keep_bp": r["keep_bp"] if r["kind"] == "E4" else 10000,
                                                          "yes": r["by"], "guests": len(names) if r["kind"] == "E5t" else 0, "tickets": paid if r["kind"] == "E5e" else 0}
        if what == "release": r["taken"] = {n: v for n, v in r["taken"].items() if v != ref}; return True
        if any(r["taken"].get(n, ref) != ref for n in names): raise Refused("taken")
        r["taken"] = {**r["taken"], **{n: ref for n in names}}; return True

    def _template(s, what, part, o):
        r = s._list(part)
        if what != "price": return True
        if r is None or not r["on"]: return None
        if not part.get("start_now"): raise Refused("start_now")                                                     # opened at once, so the right to send it back ends there: agreed to before paying
        return {"amount": r["price"], "free_days": 0, "keep_bp": 0, "yes": r["by"]}

    def _planner(s, what, part, o):
        r = s._list(part); return True if what != "price" else None if r is None or not r["on"] or not r["price"] else {"amount": r["price"], "free_days": r["free_days"], "keep_bp": r["keep_bp"]}

    def _crew(s, what, part, o):
        r = s._list(part); ref = s._ref(part, o); ask = part.get("people") or {}; days = range(o["day"], o["last"] + 1)
        if r is None: return None
        used = lambda d, k: sum(v[2].get(k, 0) for x, v in r["taken"].items() if x != ref and v[0] <= d <= v[1])  # noqa: E731
        enough = lambda: all(used(d, k) + n <= r["have"].get(k, 0) for k, n in ask.items() for d in days)  # noqa: E731
        if what == "price":
            if not r["on"] or not s.adult(r["m"], o["now"]) or not enough(): return None
            try: return {"amount": LS.workers(r["rates"], ask, part.get("quarters", 0)) * len(days), "free_days": r["free_days"], "keep_bp": r["keep_bp"]}
            except LS.Bad as e: raise Refused(str(e))
        if what == "release": r["taken"] = {k: v for k, v in r["taken"].items() if k != ref}; return True
        if not enough(): raise Refused("few")
        r["taken"] = {**r["taken"], ref: [o["day"], o["last"], dict(ask)]}; return True

    # ---- after the sale
    def open_template(s, ref, who, i, now=None):
        """The buyer opens it: now it is sold, and the copy is the buyer's own."""
        O = s.p.layout_orders; r = O._host(ref, who); p = O._do(LO_get, r["order"], i)
        if p["earning"] != "E6" or p["state"] not in ("booked", "done"): raise Refused("state")
        if p["state"] == "booked": O.done(ref, i, now)
        x = s.t.get(r["extra"][i]["list"]); return large(x["book"])

    def accept(s, ref, who, i, now=None):
        """The host is content with the planner's or the workers' work: only then it is earned."""
        O = s.p.layout_orders; r = O._host(ref, who)
        if O._do(LO_get, r["order"], i)["earning"] not in ("E7", "E15"): raise Refused("none")
        return O.done(ref, i, now)

    def seated(s, m, by, ref, i, now=None):
        """The restaurant seated the guests: nobody who stayed away costs anything."""
        s.p.layout_money._may(m, by); O = s.p.layout_orders
        if O._do(LO_get, O._get(ref)["order"], i)["seller"] != m: raise Refused("none")
        o = O.done(ref, i, now); s.p.layout_money.cash(f"{ref}|{i}", m, by, now) if O._do(LO_get, o, i)["pay"] == "cash" else None; return o

    def try_hall(s, ref, hall, who, day, need, area="", now=None):
        """E17: a visitor to a hall's own page made a layout and asks for a day. The hall's own customer: LynkOmni takes nothing of it."""
        O = s.p.layout_orders; x = O.h.get(hall)
        if x is None or not x.get("try"): raise Refused("none")
        O.make(ref, who, day, need, area, {"hall": {"earning": "E2", "seller": x["m"], "hall": hall, "source": "own_link"}}, now=now); return O.send(ref, who, now)

    def tick(s, now):
        """The day after a market or an event: what was booked for it has taken place, unless the business said that it did not."""
        t = int(now); n = 0; O = s.p.layout_orders
        for ref, r in list(O.o.items()):
            if (r["last"] + 1) * DAY - LM.ZONE > t: continue
            for p in r["order"]["parts"]:
                if p["state"] == "booked" and p["earning"] in LS.SELL["day_done"] and p["amount"] <= p["taken"] + (p["amount"] if p["pay"] == "cash" else 0): O.done(ref, p["id"], t); n += 1
        return n


from core.layout_order import _get as LO_get  # noqa: E402
