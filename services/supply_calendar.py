"""The Suppliers' Calendar in the cloud (LL piece 3, E16; owner 26 December 2026; section 8): what a business hires out, how many are free on each day, and who has them. The
rules are core/supply_calendar.py. The cloud alone holds and confirms, one request after the other, so that two hosts who ask for the last 100 chairs never both get them.
Nothing here takes money and no record says who the host is: only the order's own number."""
import time

from core import supply_calendar as SC
from services.improvements import Table
from services.layouts import MAY, Refused


class SupplyCalendar:
    def __init__(s, platform):
        db = platform.c.store.db; s.p, s.x, s.u = platform, Table(db, "sc_things"), Table(db, "sc_uses")

    def _may(s, m, by):
        if s.p.shared.role(m, by) not in MAY: raise Refused("not_allowed")

    def _thing(s, i):
        x = s.x.get(i)
        if x is None: raise Refused("none")
        return x

    def _uses(s, thing): return [dict(u) for _, u in s.u.items() if u["thing"] == thing]

    def put(s, m, by, x, now=None):
        """Something to hire out, or a change to it. Fewer than promised is allowed, because things break; the days that no longer fit come back for a person to settle."""
        s._may(m, by); i = f"{m}|{x['id']}"; x = {**x, "id": i, "by": m, "gap": x.get("gap", 0), "out": x.get("out", 0), "size": x.get("size", 0)}
        if not SC.thing_ok(x): raise Refused("number")
        s.x.put(i, x); return {"id": i, "short": SC.short(x, s._uses(i), time.time() if now is None else now)}

    def free(s, i, from_, to=None, now=None): return SC.free(s._thing(i), s._uses(i), from_, from_ if to is None else to, time.time() if now is None else now)

    def month(s, i, from_, days=31, now=None):
        """Free on each day, for the supplier's own page and for a host who looks: never who has them."""
        return [{"day": d, "free": s.free(i, d, d, now)} for d in range(from_, from_ + min(days, 62))]

    def hold(s, ref, i, n, from_, to, now=None):
        t = time.time() if now is None else now; why = SC.bad(n, from_, to, t); x = s._thing(i)
        if why: raise Refused(why)
        was = s.u.get(ref)
        if was is not None and SC.live(was, t):
            if (was["thing"], was["n"], was["from"], was["to"]) == (i, n, from_, to): return dict(was)
            raise Refused("used")
        free = SC.free(x, s._uses(i), from_, to, t, ref)
        if free < n: raise Refused("few", [free])
        u = {"ref": ref, "thing": i, "n": n, "from": from_, "to": to, "state": "held", "until": t + SC.SC["hold_min"] * 60}; s.u.put(ref, u); return u

    def confirm(s, ref, now=None):
        """Paid, or agreed with the supplier: promised for good. A repeated answer changes nothing; one that came too late is taken only when the things are still free."""
        t = time.time() if now is None else now; u = s.u.get(ref)
        if u is None: raise Refused("none")
        if u["state"] == "booked": return dict(u)
        free = SC.free(s._thing(u["thing"]), s._uses(u["thing"]), u["from"], u["to"], t, ref)
        if not SC.live(u, t) and free < u["n"]: raise Refused("few", [free])
        u["state"] = "booked"; s.u.put(ref, dict(u)); return dict(u)

    def release(s, ref): return s.u.pop(ref) is not None

    def offers(s, item, n, from_, to, size=0, now=None):
        """Who has enough of it in those days, the cheapest first."""
        l = [(x["price"] * n * (to - from_ + 1), x["size"], i, x) for i, x in s.x.items() if x["item"] == item and x["size"] >= size and s.free(i, from_, to, now) >= n]
        return [{"thing": i, "by": x["by"], "name": x["name"], "size": x["size"], "total": total} for total, _, i, x in sorted(l, key=lambda r: r[:3])]

    def tick(s, now):
        """Holds that ran out go away."""
        gone = [r for r, u in s.u.items() if not SC.live(u, now)]
        for r in gone: s.u.pop(r)
        return len(gone)
