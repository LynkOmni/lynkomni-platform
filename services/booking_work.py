"""Booking for work in LynkBooking (section 8; master blueprint 64.9): a company's own travel rules, over every business its people book with.

- The company is a workspace; its people are those with a role there, asked anew each time. An owner or a manager sets the rules and answers.
- Inside the rules a trip is approved at once; above them somebody else says yes first; beyond the most it never is. Nobody approves their own trip.
- The trip keeps only the booking's long id and who asked; the reason is kept in the vault. Two currencies are never compared: a booking in another one always waits for a person.
- A held place is kept as long as its business allows while somebody is asked. A trip that is refused is cancelled at once, by the rules of its business. This file never books a place.
The rules are those of ts/src/bookplus.ts (forWork, decide), which refuses another currency on samples; here it waits for a person."""
import time

from core import bookings as B
from services.improvements import Table

APPROVE = tuple(B.R["plus"]["company"]["approve"])
KINDS = {k for l in B.R["way_kinds"].values() for k in l}


def answer(c, total, currency, kind, why):
    """The rule alone: {"ok", "state"} or why not."""
    if c["kinds"] and kind not in c["kinds"]: return B.no("kind")
    if currency != c["currency"]: return {"ok": True, "state": "asked"} if why.strip() else B.no("reason")
    if c["most"] is not None and total > c["most"]: return B.no("too_much")
    if c["free_to"] is not None and total <= c["free_to"]: return {"ok": True, "state": "approved"}
    return {"ok": True, "state": "asked"} if why.strip() else B.no("reason")


class BookingWork:
    def __init__(s, platform): s.p, db = platform, platform.c.store.db; s.c, s.t = Table(db, "bw_companies"), Table(db, "bw_trips")
    def _role(s, company, who): return "owner" if who == company else s.p.shared.role(company, who)

    def rules(s, company, by, free_to, most, currency, kinds=()):
        if s._role(company, by) not in APPROVE: return B.no("not_allowed")
        if any(n is not None and not B.whole(n) for n in (free_to, most)) or (most is not None and free_to is not None and free_to > most) or set(kinds) - KINDS or not currency: return B.no("rules")
        s.c.put(company, {"free_to": free_to, "most": most, "currency": currency, "kinds": list(kinds)}); return {"ok": True}

    def _booking(s, booking):
        """One view of a booking or of tickets on a line (services/lines.py): whose it is, where it stands, what it costs. None when there is none."""
        r = s.p.bookings.pub.get(booking)
        if r is not None:
            m = r["m"]; e = s.p.bookings.engine(m); b = e.get(r["id"]); v = e.service(b["service"]); q = b["quote"]
            return {"m": m, "customer": b["customer"], "state": b["state"], "total": q["total"], "fee": b["fee"], "currency": q["currency"], "from": b["from"], "until": b["until"], "kind": v["kind"], "what": v["name"], "zone": e.zone(v), "keep": lambda who: (e.keep(b["id"], who), s.p.bookings._done(m, e)), "stop": lambda who, now: s.p.bookings.call(who, m, "cancel", {"booking": booking}, now)}
        r = s.p.lines.pub.get(booking)
        if r is None: return s.p.rentals.view(booking) or s.p.rides.view(booking) or s.p.shows.view(booking)
        m = r["m"]; e = s.p.lines.engine(m); o = e.order(r["id"]); l = [e.ticket(k) for k in o["tickets"]]; t = next((x for x in l if x["state"] in ("live", "boarded")), None); first = t or l[0]; trip = e.trip(first["trip"]); x = e.route(trip)
        state = o["state"] if o["state"] != "confirmed" else "cancelled" if t is None else "checked_in" if any(y["state"] == "boarded" for y in l) else "confirmed"
        return {"m": m, "customer": o["customer"], "state": state, "total": e.due(o) if o["state"] == "confirmed" else o["total"], "fee": e.due(o), "currency": o["currency"], "from": e.at(first["trip"], first["from"]), "until": o["until"] if o["state"] == "held" else None, "kind": "transport", "what": x["name"], "zone": x["stops"][first["from"]]["zone"],
                "keep": lambda who: None, "stop": lambda who, now: s.p.lines.call(who, m, "cancel", {"order": booking}, now)}

    def ask(s, company, who, booking, why="", now=None):
        """A person says that a booking of their own is for work."""
        c, b = s.c.get(company), s._booking(booking)
        if c is None or b is None or s._role(company, who) is None or b["customer"] != who: return B.no("not_allowed")
        if s.t.get(booking) is not None: return B.no("already")
        if b["state"] not in ("held", "asked", "confirmed"): return B.no("state")
        r = answer(c, b["total"], b["currency"], b["kind"], str(why))
        if not r["ok"]: return r
        s.t.put(booking, {"company": company, "who": who, "state": r["state"], "by": None, "t": int(time.time() if now is None else now), "why": s.p.vault.put(f"trip|{company}", "trip_reason", str(why).strip()[:500]) if str(why).strip() else None})
        if r["state"] == "asked" and b["state"] == "held": b["keep"](who)
        if r["state"] == "asked":
            for by in [company, *(k.split("|", 1)[1] for k, x in s.p.shared.roles.items() if k.startswith(company + "|") and x["role"] in APPROVE)]:
                if by != who: s.p.notifier.notify("booking_work_waits", by, f"work:{booking}", int(time.time() if now is None else now), business=company, record=booking)
        return {**r, "until": s._booking(booking)["until"]}

    def mine(s, who):
        """The companies this person may book for, and what they said of this person's trips."""
        co = [{"id": c, "name": (s.p.business.db.execute("select name from biz where lynkoid=?", (c,)).fetchone() or [""])[0]} for c, _ in s.c.items() if s._role(c, who)]
        return {"ok": True, "companies": sorted(co, key=lambda x: x["name"].casefold()), "trips": {i: t["state"] for i, t in s.t.items() if t["who"] == who}}

    def call(s, who, company, op, a, now=None):
        """The page's door; the person comes from the signed-in session."""
        try:
            if op == "rules": return s.rules(company, who, a.get("free_to"), a.get("most"), str(a["currency"]), a.get("kinds") or ())
            if op == "ask": return s.ask(company, who, a["booking"], a.get("why") or "", now)
            if op == "decide": return s.decide(company, who, a["booking"], a["yes"] is True, now)
            if op == "mine": return s.mine(who)
            if op == "waits": return s.waits(company, who)
            if op == "month": return s.month(company, who, str(a["month"]))
        except (KeyError, TypeError, ValueError, AttributeError): pass
        return B.no("none")

    def decide(s, company, by, booking, yes, now=None):
        t = s.t.get(booking)
        if t is None or t["company"] != company or t["state"] != "asked": return B.no("state")
        if s._role(company, by) not in APPROVE: return B.no("not_allowed")
        if t["who"] == by: return B.no("someone_else")
        s.t.put(booking, {**t, "state": "approved" if yes else "refused", "by": by}); s.p.notifier.notify("booking_work_yes" if yes else "booking_work_no", t["who"], f"work:{booking}:said", int(time.time() if now is None else now), business=company, record=booking)
        if not yes:
            b = s._booking(booking)
            if b["state"] in ("held", "asked", "confirmed"): b["stop"](t["who"], now)
        return {"ok": True}

    def _card(s, booking, t):
        b = s._booking(booking); return {"booking": booking, "who": t["who"], "name": s.p.bookings.name(t["who"]), "business": b["m"], **{k: b[k] for k in ("what", "from", "total", "currency", "kind")}, "zone": b["zone"]}

    def waits(s, company, by):
        """What waits for an answer; a person sees their own, an owner or a manager everyone's, with the reason."""
        role = s._role(company, by)
        if role is None: return B.no("not_allowed")
        return {"ok": True, "rules": s.c.get(company), "trips": [{**s._card(i, t), "why": s.p.vault.get(t["why"]) if t["why"] else ""} for i, t in s.t.items() if t["company"] == company and t["state"] == "asked" and (role in APPROVE or t["who"] == by)]}

    def month(s, company, by, month):
        """What the company's trips of a month cost, by currency: approved ones that stand, and the fee of a late cancellation. The month is that of the place."""
        if s._role(company, by) not in (*APPROVE, "accountant"): return B.no("not_allowed")
        rows, sums = [], {}
        for i, t in s.t.items():
            if t["company"] != company or t["state"] != "approved": continue
            b = s._booking(i); n = b["total"] if b["state"] in ("confirmed", "checked_in") else b["fee"] if b["state"] in ("cancelled", "no_show") else 0; cur = b["currency"]
            if n and B.date_of(b["from"], b["zone"]).startswith(month): rows.append({**s._card(i, t), "total": n}); sums[cur] = sums.get(cur, 0) + n
        return {"ok": True, "trips": rows, "totals": sums}
