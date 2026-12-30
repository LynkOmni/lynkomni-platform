"""LynkBooking with LynkCart (section 8; link booking-checkout of catalog/connections.v1.json; blueprints 64.4 and 67.10): one held
booking that several people pay, each their own part, or that someone else pays.

LynkCart owns the link, the parts, their states and the pay page (services/checkout.py); LynkBooking owns the place and how long it is
kept. This file only joins them, and each side is read through its own functions:

- A booking has one link at a time, for exactly what is owed on it. The link's code is given once.
- A part counts only when LynkCart holds the provider's confirmation. When every part is in, LynkBooking is told once (`paid_in_full`)
  and confirms the place; the parts are then written as BookingPaid, after BookingConfirmed, so the books always know the booking first.
- When the place is no longer kept, the link stops. What was paid by then is owed back in full: this file names it, a person or the
  licensed provider gives it back, and LynkOmni never holds the money."""
import calendar
import time

from services.improvements import Table


def _now(n): return time.time() if n is None else n


class BookingLinks:
    def __init__(s, platform):
        s.p, s.t = platform, Table(platform.c.store.db, "bl_links")
        s.paid_in_full = None                               # LynkBooking confirms the place: fn(merchant, booking)
        platform.c.store.observers.append(s._follow)

    def make(s, merchant, booking, amount, until, by, people=None, now=None, apart=0):
        """people: the references of those who pay (2 or more), or None when one other person pays it all. apart: what of it is an insurer's, not the business's."""
        t = _now(now)
        old = s.t.get(f"{merchant}|{booking}")
        if old and not old["over"]: raise ValueError("already has a link")
        if until <= t: raise ValueError("the place is no longer kept")
        got = s.p.checkout.make(merchant, "collect" if people else "pay_link", by, amount=amount, members=people, ref=booking, days=1, now=t)
        s.t.put(f"{merchant}|{booking}", {"m": merchant, "booking": booking, "link": got["link"], "amount": amount, "until": until, "paid": 0, "parts": [], "told": False, "over": False, "back": 0, **({"apart": apart} if apart else {})})
        return got

    def drop(s, merchant, booking, by, now=None):
        """Another way of paying was chosen: the link stops, only while nobody paid a part of it."""
        r = s.t.get(f"{merchant}|{booking}")
        if r is None or r["over"]: return True
        if r["paid"]: return False
        s.p.checkout.stop(merchant, r["link"], by, now=_now(now)); r["over"] = True; s.t.put(f"{merchant}|{booking}", r); return True

    def state(s, merchant, booking):
        r = s.t.get(f"{merchant}|{booking}")
        return None if r is None else {k: r[k] for k in ("link", "amount", "paid", "until", "over", "back")} | {"apart": r.get("apart", 0)}

    def _follow(s, m, type_, p, at):
        if type_ == "BookingConfirmed": return s._write(m, p["booking_id"], at)
        if type_ != "PaymentStatusChanged" or p.get("to_status") != "confirmed": return
        pay = s.p.checkout.payment(p["payment_id"])
        if pay is None: return
        for key, r in s.t.items():
            if r["link"] != pay["link"] or any(x["id"] == pay["payment_id"] for x in r["parts"]): continue
            r["parts"] = r["parts"] + [{"id": pay["payment_id"], "amount": pay["amount"], "currency": pay["currency"], "ref": p.get("provider_reference") or pay["payment_id"]}]
            r["paid"] = r["paid"] + pay["amount"]
            if r["over"]: r["back"] = r["back"] + pay["amount"]                 # it came after the place went: owed back in full
            full = not r["over"] and r["paid"] == r["amount"]
            if full: r["over"] = True
            s.t.put(key, r)
            if full and s.paid_in_full:
                s.paid_in_full(m, r["booking"])
                if (s.p.booking_office.bk.get(f"{m}|{r['booking']}") or {}).get("confirmed"): s._write(m, r["booking"], at)          # the rest of something booked before: the books know the booking already

    def _write(s, m, booking, at):
        r = s.t.get(f"{m}|{booking}")
        if r is None or r["told"] or r["paid"] != r["amount"] or r["back"]: return
        when = calendar.timegm(time.strptime(at, "%Y-%m-%dT%H:%M:%SZ"))
        r["told"] = True; s.t.put(f"{m}|{booking}", r); last, apart = len(r["parts"]) - 1, r.get("apart", 0)
        for i, x in enumerate(r["parts"]):
            off = min(apart, x["amount"] - 1); apart -= off
            s.p.cloud.event(m, "BookingPaid", {"booking_id": booking, "part": "full" if not last else "balance" if i == last else "deposit", "amount": x["amount"] - off, "currency": x["currency"], "provider_reference": x["ref"]}, now=when)

    def tick(s, now=None):
        """Stops every link whose place is no longer kept, once; gives back what is owed on each."""
        t, out = _now(now), []
        for key, r in s.t.items():
            if r["over"] or r["until"] > t: continue
            r["over"], r["back"] = True, r["paid"]; s.t.put(key, r)
            s.p.checkout.stop(r["m"], r["link"], "clock", now=t)
            out.append({"merchant": r["m"], "booking": r["booking"], "refund_due": r["back"]})
        return out
