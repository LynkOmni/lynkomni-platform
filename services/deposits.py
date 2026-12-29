"""Deposits that a licensed payment partner keeps free on the customer's own card (section 8; blueprint 64.12.12; ledger entry card_acquirer): for a rented vehicle and for a stay.

- LynkOmni never holds a deposit and it is never income: the money stays on the customer's card, set aside by the partner. Only the partner's answer, written by the cloud alone (`answer`), makes it
  held, given free or taken; the same answer twice changes nothing.
- The customer sees the amount before booking and sets it aside themselves, on the partner's own page. The page's code is given once and kept only as a digest.
- It is given free by itself when the time is over and nothing is open, or at once by a desk or when the booking is cancelled.
- Something is taken only for what was shown and proven: a vehicle's own bill after the return, or a damage the guest said yes to or a second person of the business decided. Never more than that, never
  more than the deposit, once; the rest is free at once."""
import hashlib
import secrets

from core.bookings import DAY, no
from core.shows import whole
from services.improvements import Table

FREE_AFTER = {"rental": 2 * DAY, "stay": 3 * DAY}                                  # as long as a damage can still be written down, and a night more


class DepositHold:
    """The licensed partner that sets money aside on a card. Every answer comes later, through Deposits.answer."""
    def ask(self, hold, country, amount, currency): raise NotImplementedError
    def free(self, hold, reference): raise NotImplementedError
    def take(self, hold, reference, amount): raise NotImplementedError


class SandboxDepositHold(DepositHold):
    """SANDBOX: hears every question and answers "pending"; nothing is set aside, freed or taken here."""
    def ask(self, hold, country, amount, currency): return {"ok": bool(hold and amount > 0), "state": "pending"}
    def free(self, hold, reference): return {"ok": bool(hold and reference), "state": "pending"}
    def take(self, hold, reference, amount): return {"ok": bool(hold and reference and amount > 0), "state": "pending"}


class Deposits:
    def __init__(s, platform, partner=None):
        db = platform.c.store.db; s.p, s.partner, s.rows, s.rules = platform, partner or SandboxDepositHold(), Table(db, "dp_holds"), Table(db, "dp_rules")

    # ---- what a house asks
    def ready(s, m): from core.regions import enabled; return enabled(s.p.business.db.execute("select country from biz where lynkoid=?", (m,)).fetchone()[0], "paylinks")
    def set_rule(s, m, service, amount):
        """The deposit of one service, 0 for none. services/bookings.py has made sure who asks."""
        if not whole(amount): return no("not_whole")
        s.rules.put(f"{m}|{service}", {"amount": amount}); return {"ok": True}
    def rule(s, m, service): return (s.rules.get(f"{m}|{service}") or {"amount": 0})["amount"]
    def of(s, m, pub): return sorted(({"id": k, **r} for k, r in s.rows.items() if r["m"] == m and r["pub"] == pub), key=lambda r: r["made"])
    def live(s, m, pub): return next((r for r in reversed(s.of(m, pub)) if r["state"] in ("held", "freeing", "taking")), None)
    def shown(s, m, pub):
        """What the customer reads on their ticket: never the partner's reference."""
        r = next(iter(reversed(s.of(m, pub))), None); return r and {"amount": r["amount"], "state": r["state"], "taken": r["taken"]}

    # ---- the steps
    def ask(s, m, pub, kind, who, amount, currency, t):
        if not s.ready(m): return no("soon")
        if s.live(m, pub): return no("already")
        code, i = secrets.token_urlsafe(18), f"dh_{secrets.token_hex(12)}"
        if not s.partner.ask(i, s.p.business.db.execute("select country from biz where lynkoid=?", (m,)).fetchone()[0], amount, currency)["ok"]: return no("cannot_pay")
        for r in s.of(m, pub):
            if r["state"] == "asked": s._put(r["id"], state="over")                 # an older page of the same deposit stops
        s.rows.put(i, {"m": m, "pub": pub, "kind": kind, "who": who, "amount": amount, "currency": currency, "state": "asked", "ref": "", "taken": 0, "want": 0, "why": "", "made": t, "code": hashlib.sha256(code.encode()).hexdigest()})
        return {"ok": True, "hold": code, "amount": amount}
    def _put(s, i, **x): r = {**s.rows.get(i), **x}; s.rows.put(i, r); return r
    def opened(s, code):
        """The partner's page asks what it is for, by the code of the customer's link."""
        d = hashlib.sha256(str(code).encode()).hexdigest(); return next(({"id": k, "amount": r["amount"], "currency": r["currency"]} for k, r in s.rows.items() if r["code"] == d and r["state"] == "asked"), None)
    def free(s, m, pub):
        """Nothing is owed: the partner lets it go."""
        r = s.live(m, pub)
        if not r or r["state"] != "held": return no("state")
        s.partner.free(r["id"], r["ref"]); s._put(r["id"], state="freeing"); return {"ok": True}
    def take(s, m, pub, amount, why):
        """A part of it for something proven. What it is for (`why`) is taken once."""
        r = s.live(m, pub)
        if not r or r["state"] != "held" or any(x["why"] == why and x["taken"] for x in s.of(m, pub)): return no("state")
        if not whole(amount, 1): return no("not_whole")
        a = min(amount, r["amount"]); s.partner.take(r["id"], r["ref"], a); s._put(r["id"], state="taking", want=a, why=why); return {"ok": True, "amount": a}

    def answer(s, i, what, reference="", now=None, free_on=None):
        """The partner's own answer, written by the cloud alone: held, refused, freed, taken or not_taken."""
        r = s.rows.get(i)
        if r is None: raise KeyError("no such deposit")
        t, m = now, r["m"]; turn = {"held": ("asked", "held"), "refused": ("asked", "refused"), "freed": ("freeing", "freed"), "taken": ("taking", "taken"), "not_taken": ("taking", "held")}[what]
        if r["state"] != turn[0]: return {"ok": True}
        if what in ("held", "taken") and not reference: return no("not_whole")
        r = {"id": i} | s._put(i, state=turn[1], **({"ref": reference} if what == "held" else {}), **({"taken": r["want"]} if what == "taken" else {}), **({"want": 0, "why": ""} if what == "not_taken" else {}))
        if r["kind"] == "rental": s.p.rentals.deposit_news(r, what, reference, t, free_on)
        else: s._stay(r, what, reference, t)
        if not r["who"].startswith("pii_") and "#" not in r["who"] and what != "not_taken": s.p.notifier.notify("booking_deposit", r["who"], f"deposit:{i}:{what}", t, business=m, record=r["pub"])
        return {"ok": True}
    def _stay(s, r, what, reference, t):
        """A stay's deposit in the records of its desks; what was taken pays the damage on the guest's bill."""
        D = s.p.desk_records; s.p.bookings.t = t
        if what == "held": D._put(r["m"], "homes", "deposits", r["pub"], {"amount": r["amount"], "ref": reference, "asks": r["m"]})
        elif what == "taken":
            k = f"dp-{r['id'][3:15]}"; line = {"booking": r["pub"], "t": t, "by": r["m"]}
            D._put(r["m"], "hotel", "items", k, {**line, "key": k, "kind": "damage", "name": "", "n": 1, "each": r["taken"], "amount": r["taken"], "to": [{"who": "guest", "amount": r["taken"]}]}); D._put(r["m"], "hotel", "paid", k, {**line, "key": k, "who": "guest", "way": "card", "amount": r["taken"], "ref": reference}); D._books(r["m"], r["pub"])
        if what in ("taken", "freed"): D._put(r["m"], "homes", "deposits", r["pub"], None)

    def claimed(s, m, claim):
        """A damage the guest said yes to, or that a second person decided: it comes out of the deposit, when there is one."""
        if claim["taken"] and s.live(m, claim["booking"]): s.take(m, claim["booking"], claim["taken"], f"claim:{claim['id']}")
    def tick(s, now):
        """The clock gives back what nobody has a reason to keep."""
        for i, r in list(s.rows.items()):
            if r["state"] != "held": continue
            end = s.p.rentals.deposit_ends(r) if r["kind"] == "rental" else s._stay_ends(r)
            if end is not None and now >= end: s.free(r["m"], r["pub"])
    def _stay_ends(s, r):
        b = s.p.bookings.by_public(r["m"], r["pub"])
        if b is None or b["state"] in ("cancelled", "released", "no_show"): return 0
        return None if any(c["booking"] == r["pub"] and c["state"] in ("asked", "disputed") for c in s.p.desk_records.all(r["m"], "hotel", "claims").values()) else b["to"] + FREE_AFTER["stay"]
