"""What stands beside the price of something booked on LynkBooking (section 8; blueprint 64.12.12): the insurer's cover to cancel for any reason, and paying in parts through a licensed
lender. One place for every kind of booking: a service hands in what its order is (`x`), and is told when the lender paid.

- The insurer names its price and the lender names its plans; neither is ever worked out here. Nothing is chosen for the person, and nothing is asked of a partner before their yes.
- The cover is paid with the booking on LynkCart's page and is no money of the business. It counts only once the insurer confirmed it; refused, its price is owed back in full.
- Cancelling: what the business keeps is claimed from the insurer, and only the insurer's answer says that it is paid. Free cancelling within the days to think gives the cover's price back.
- The lender alone decides and pays the business. While it decides the place is kept as long as the business allows; a yes that comes too late is given back to the lender at once.
- Partners know a person only by a reference of ours. No event carries any of this."""
import json
import os
import time

from core.regions import enabled
from services.improvements import Table

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RULES = json.load(open(os.path.join(ROOT, "catalog", "offers.v1.json"), encoding="utf-8"))["cover"]
LATE, THINK, KEPT = RULES["late_h"] * 3600, RULES["think_days"] * 86400, 400 * 86400


def no(why, **x): return {"ok": False, "why": why, **x}


class BookingMoney:
    def __init__(s, platform, insurer=None, lender=None):
        from services.services_partners import SandboxPayInParts
        from services.travel_partners import SandboxCoverPartner
        s.p, s.insurer, s.lender = platform, insurer or SandboxCoverPartner(), lender or SandboxPayInParts()
        s.c, s.l, s.apps = Table(platform.c.store.db, "bm_cover"), Table(platform.c.store.db, "bm_loan"), {}

    # ---- x: {"app", "m", "id", "who", "total", "open", "currency", "from", "until", "held", "free"}; free: until when cancelling costs nothing anyway, 0: never.
    # A cover that could never pay is not offered.
    @staticmethod
    def _k(app, m, i): return f"{app}|{m}|{i}"
    def _on(s, m, what): return enabled(s.p.bookings._home(m)[0] or "", what)

    def ways(s, x):
        """What the partners offer for this order now; nothing where none is signed."""
        out = {"cover": None, "plans": []}
        if not x["held"] or x["open"] != x["total"] or x["total"] < 1: return out
        if x["from"] - LATE > max(s._t(x), x["free"]) and s._on(x["m"], "travel_cover"):
            q = s.insurer.quote(x["id"], x["total"], x["currency"])
            if q.get("ok"): out["cover"] = {"price": q["price_minor"], "most": x["total"], "name": q["name"]}
        if s._on(x["m"], "pay_in_parts") and not s.due(x["app"], x["m"], x["id"]): out["plans"] = s.lender.plans(x["total"], x["currency"])
        return out
    @staticmethod
    def _t(x): return x["now"]

    def card(s, app, m, i):
        """What the person sees of it."""
        c, l = s.c.get(s._k(app, m, i)), s.l.get(s._k(app, m, i)); out = {}
        if c: out["cover"] = {k: c[k] for k in ("price", "name", "state", "most", "back", "claim")} | ({"returned": True} if c.get("returned") else {})
        if l: out["loan"] = {k: l[k] for k in ("name", "n", "each", "total", "state")}
        return out

    # ---- the cover
    def cover(s, x, price):
        """price: the one that was seen, or None: no cover after all."""
        k = s._k(x["app"], x["m"], x["id"]); had = s.c.get(k)
        if had and had["state"] != "chosen": return no("state")
        if price is None:
            if had: s.c.pop(k)
            return {"ok": True}
        if not x["held"] or x["open"] != x["total"] or s.asks(x["app"], x["m"], x["id"]): return no("state")
        w = s.ways(x)["cover"]
        if w is None: return no("no_cover")
        if price != w["price"]: return no("changed", price=w["price"])
        s.c.put(k, {"m": x["m"], "who": x["who"], "price": price, "most": x["total"], "name": w["name"], "from": x["from"], "state": "chosen", "t": x["now"], "quote": "", "ref": "", "back": 0, "claim": 0}); return {"ok": True}

    def due(s, app, m, i):
        """What the cover adds to the payment that is asked for now."""
        c = s.c.get(s._k(app, m, i)); return c["price"] if c and c["state"] == "chosen" else 0

    def paid(s, app, m, i, ref, now):
        """The payment with the cover in it is confirmed: the insurer is asked for it."""
        k = s._k(app, m, i); c = s.c.get(k)
        if not c or c["state"] != "chosen": return
        q = s.insurer.quote(i, c["most"], ""); r = s.insurer.bind(q.get("quote_id") or i, [f"vault:{app}-{i}"]) if q.get("ok") else {"ok": False}
        c |= {"state": "asked", "ref": ref, "t": now, "quote": q.get("quote_id") or ""}; s.c.put(k, c)
        if not r.get("ok"): s.cover_answer(app, m, i, False)

    def cover_answer(s, app, m, i, yes):
        """The insurer's own answer, written by the cloud alone: the cover stands, or its price is owed back."""
        k = s._k(app, m, i); c = s.c.get(k)
        if not c or c["state"] != "asked": return no("state")
        c |= {"state": "on"} if yes else {"state": "refused", "back": c["price"]}; s.c.put(k, c); return {"ok": True}

    def helps(s, app, m, i, fee, now):
        """What the insurer would pay of this fee now."""
        c = s.c.get(s._k(app, m, i)); return min(fee, c["most"]) if c and c["state"] == "on" and now <= c["from"] - LATE else 0

    def cancelled(s, app, m, i, fee, now):
        k = s._k(app, m, i); c = s.c.get(k)
        if not c or c["state"] in ("refused", "ended", "claimed", "settled", "denied"): return
        if c["state"] == "chosen": s.c.pop(k); return
        n = s.helps(app, m, i, fee, now)
        if n:
            c |= {"state": "claimed", "claim": n}; s.c.put(k, c)
            if not s.insurer.claim(c["quote"], n).get("ok"): s.claim_answer(app, m, i, False)
            return
        c |= {"state": "ended", "back": c["price"] if not fee and now <= c["t"] + THINK else 0}; s.c.put(k, c)
        if c["back"]: s.insurer.cancel(c["quote"])

    def off(s, app, m, i):
        """The business itself could not keep the booking: there is nothing left to cover, and all of the cover's price goes back."""
        k = s._k(app, m, i); c = s.c.get(k)
        if c and c["state"] in ("asked", "on"): c |= {"state": "ended", "back": c["price"]}; s.c.put(k, c); s.insurer.cancel(c["quote"])

    def claim_answer(s, app, m, i, yes):
        k = s._k(app, m, i); c = s.c.get(k)
        if not c or c["state"] != "claimed": return no("state")
        c["state"] = "settled" if yes else "denied"; s.c.put(k, c); return {"ok": True}

    def owed(s): return [{"key": k, "business": c["m"], "amount": c["back"], "reference": c["ref"]} for k, c in s.c.items() if c["back"] and not c.get("returned")]
    def refunded(s, key, reference):
        """The payment partner gave the cover's price back."""
        c = s.c.get(key)
        if not c or not c["back"]: return no("state")
        c["returned"] = reference; s.c.put(key, c); return {"ok": True}

    # ---- the lender
    def lend(s, x, plan, consent):
        """The person's own yes to this lender and this plan; the lender decides."""
        k = s._k(x["app"], x["m"], x["id"]); had = s.l.get(k)
        if consent is not True: return no("consent")
        if had and had["state"] == "asked": return {"ok": True}
        w = next((y for y in s.ways(x)["plans"] if y["id"] == plan), None)
        if w is None: return no("no_plan")
        i = f"loan-{x['id']}"; r = s.lender.apply(i, x["total"], x["currency"], f"vault:{x['app']}-{x['id']}", f"consent-{x['id']}")
        s.l.put(k, {"m": x["m"], "who": x["who"], "amount": x["total"], "t": x["now"], "state": "asked" if r.get("ok") else "no", "ref": "", **{y: w[y] for y in ("name", "n", "each", "total")}}); return {"ok": True}

    def loan_answer(s, app, m, i, yes, reference, now):
        """The lender's own answer, written by the cloud alone. Yes: it paid the business, and the place is booked like any other payment."""
        k = s._k(app, m, i); l = s.l.get(k)
        if not l or l["state"] != "asked": return no("state")
        if not yes: l["state"] = "no"; s.l.put(k, l); return {"ok": True}
        if not s.apps[app](m, i, l["amount"], reference, now):
            l["state"] = "late"; s.l.put(k, l); s.lender.give_back(f"loan-{i}", l["amount"]); return no("hold_over")
        l |= {"state": "yes", "ref": reference}; s.l.put(k, l); return {"ok": True}
    def asks(s, app, m, i): l = s.l.get(s._k(app, m, i)); return bool(l and l["state"] == "asked")

    def forget(s, person):
        for t in (s.c, s.l):
            for k, r in t.items():
                if r["who"] == person: r["who"] = ""; t.put(k, r)            # money may still be owed; whose it was is gone
    def tick(s, now=None):
        now = time.time() if now is None else now
        for t in (s.c, s.l):
            for k, r in t.items():
                if now > r["t"] + KEPT: t.pop(k)
