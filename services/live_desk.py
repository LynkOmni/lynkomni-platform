"""What every live desk of LynkBooking shares (section 8; blueprint 64.12.12): one engine for each business kept in the cloud, acts that a desk did without internet counted once with the names
they already have, the provider's own answers, and names of people in the vault. services/rentals.py stands on it; services/lines.py came first and does the same for buses, trains and boats.
A service gives: PREFIX (its tables), KINDS and META (what its engine keeps), RECORD (the kind, or the kinds, a customer pays for), make(m, state) and tell(m, e, r, told)."""
import time

from contract.tools.validate_contract import uuid7
from core.bookings import DAY, no
from services.bookings import CART, CASH, People  # noqa: F401
from services.improvements import Table

BLOCK, BACK_DAYS, KEPT = 1_000_000, 14, 400 * DAY
WRONG = (KeyError, TypeError, ValueError, AttributeError, IndexError)


def words(x):
    if isinstance(x, str): return [x]
    if isinstance(x, dict): return [w for v in x.values() for w in words(v)]
    return [w for v in x for w in words(v)] if isinstance(x, list) else []




class LiveDesk:
    PREFIX, KINDS, META, RECORD = "", (), (), ""
    LEND_S = 7200                                                         # how long a place is kept while a lender decides

    def __init__(s, platform):
        s.p, db = platform, platform.c.store.db; s.rows, s.meta, s.pub, s.done, s.desks = (Table(db, f"{s.PREFIX}_{k}") for k in ("rows", "meta", "public", "acts", "desks")); s.live, s.t = {}, 0; s.over, s.ops, s.does = {}, {"number": s._number, "acts": s._acts}, {}
        links, auto = platform.booking_links, platform.booking_auto; paid, fee, options = links.paid_in_full, auto.fee, auto.options
        links.paid_in_full = lambda m, i: s._all_paid(m, i) if s.pub.get(i) else paid(m, i)
        auto.fee = lambda m, i: s.fee(m, i) if s.pub.get(i) else fee(m, i)
        auto.options = lambda m, i, after: [] if s.pub.get(i) else options(m, i, after)                    # another one is the business's to offer, never moved by itself

    # ---- kept and written
    def engine(s, m):
        e = s.live.get(m)
        if e is None:
            st = {**s.fresh(), **dict(s.meta.get(m) or {}), **{k: {} for k in s.KINDS}}
            for key, r in s.rows.items():
                own, kind, i = key.split("|", 2)
                if own == m: st[kind][i] = dict(r)
            for k in s.KINDS: st[k] = dict(sorted(st[k].items(), key=lambda y: y[1].get("seq") or int("".join(c for c in y[0] if c.isdigit()) or 0)))
            e = s.live[m] = s.make(m, st)
        return e
    def fresh(s): return {}
    def records(s): return s.RECORD if isinstance(s.RECORD, tuple) else (s.RECORD,)
    def rec(s, e, i): return next((e.s[k][i] for k in s.records() if i in e.s[k]), None)

    def _done(s, m, e):
        for i, kind in sorted({(i, k) for k, i in e.touched if k in s.records()}, key=lambda x: int(x[0].strip("abcdefghijklmnopqrstuvwxyz"))):
            r = e.s[kind][i]; told = r.setdefault("told", {"id": uuid7(), "state": "", "paid": 0, "back": 0, "in": False})
            if not s.pub.get(told["id"]): s.pub.put(told["id"], {"m": m, "id": i})
            s.tell(m, e, r, told); e.touched.add((kind, i))
        for k, i in e.touched:
            r = e.s[k].get(i)
            if r is None: s.rows.pop(f"{m}|{k}|{i}")
            else: s.rows.put(f"{m}|{k}|{i}", r)
        e.touched.clear(); e.made = []; s.meta.put(m, {k: e.s[k] for k in s.META})

    # ---- the ways in
    def call(s, person, m, op, a=None, now=None):
        """person: from the signed-in session, never from the page. m: the business; "" for what no single one answers."""
        s.t = int(time.time() if now is None else now); a = a or {}
        if not person or not isinstance(a, dict): return no("none")
        if op == "shelf": return {"ok": True, "rows": s.shelf(s.t)}
        if not m and (r := s.p.booking_person.call(person, op, a, s.t)) is not None: return r                             # saved things and followed prices lie with the person
        f = s.ops.get(op)
        if f is None or not m or s.p.business.db.execute("select 1 from biz where lynkoid=?", (m,)).fetchone() is None: return no("none")
        e = s.engine(m)
        try: r = f(e, m, person, a)
        except WRONG: s.live.pop(m, None); return no("none")               # nothing is half done
        s._done(m, e); return r

    def _cloud(s, pub, now, f):
        r = s.pub.get(pub)
        if r is None: return no("no_order")
        s.t = int(time.time() if now is None else now); e = s.engine(r["m"]); out = f(e, r["id"]); s._done(r["m"], e); return {k: v for k, v in out.items() if k != "id"}
    def paid(s, pub, amount, reference, now=None):
        """The provider's own answer, written by the cloud alone; the same answer twice changes nothing."""
        return s._cloud(pub, now, lambda e, i: e.paid(i, amount, reference))
    def refunded(s, pub, amount, reference, now=None): return s._cloud(pub, now, lambda e, i: e.refunded(i, amount, reference))
    def _all_paid(s, m, pub):
        x = s.p.booking_links.state(m, pub); s.paid(pub, x["amount"] - x["apart"], CART + x["link"], s.t or None)
        if x["apart"]: s.p.bookings.money.paid(s.PREFIX, m, pub, CART + x["link"], s.t)

    # ---- the cover, a lender and a gift beside something held (services/booking_money.py). `beside` says what it is: a desk that has it names its record
    beside = None
    def put_in(s, e, i, amount, ref): return e.paid(i, amount, ref)
    def put_out(s, e, i, amount, ref): return e.refunded(i, amount, ref)
    def money_ops(s): s.p.bookings.money.apps[s.PREFIX] = s._lent; return {"ways": s._ways, "cover": s._cover, "lend": s._lend, "gift_worth": s._gift_worth, "order_gift": s._gift, "gift_return": s._gift_return}
    def _besides(s, e, m, who, a): r, x = s.beside(e, m, who, a); return r, {"app": s.PREFIX, "m": m, "id": r["told"]["id"], "who": who, "now": s.t, **x}
    def _ways(s, e, m, who, a): return {"ok": True, **s.p.bookings.money.ways(s._besides(e, m, who, a)[1])}
    def _cover(s, e, m, who, a):
        r, x = s._besides(e, m, who, a)
        return s.p.bookings.money.cover(x, a.get("price")) if s.p.booking_links.drop(m, x["id"], who, s.t) else no("state")
    def _lend(s, e, m, who, a):
        r, x = s._besides(e, m, who, a)
        if not s.p.booking_links.drop(m, x["id"], who, s.t): return no("state")
        got = s.p.bookings.money.lend(x, a["plan"], a.get("yes"))
        if got["ok"]: r["until"] = max(r["until"], min(s.t + s.LEND_S, x["from"])); e._t(s._kind(e, r["id"]), r["id"])
        return got
    def _kind(s, e, i): return next(k for k in s.records() if i in e.s[k])
    def _lent(s, m, pub, amount, reference, now):
        s.t = int(now); e = s.engine(m); i = s.pub.get(pub)["id"]; e.sweep(); r = s.rec(e, i); x = s.beside(e, m, None, {"order": pub, "rec": r})[1]
        return bool(x["held"] and x["open"] == amount and s.paid(pub, amount, reference, now)["ok"])
    def _gift_worth(s, e, m, who, a): b = s.p.bookings; b.t = s.t; return b.orders._gift_worth(b.engine(m), m, who, a)
    def _gift(s, e, m, who, a):
        """A gift of this business pays what it can; what is over stays on a new code, given once."""
        r, x = s._besides(e, m, who, a); b = s.p.bookings; b.t = s.t
        if not x["held"] or x["open"] < 1 or b.money.asks(s.PREFIX, m, x["id"]) or not s.p.booking_links.drop(m, x["id"], who, s.t): return no("state")
        P, rest = b.engine(m), b.code(); g = P.plus.take(b._typed(a["code"]), x["open"], x["currency"], rest, x["id"])
        if not g["ok"]: return g
        b.more.put(m, P.s["plus"]); s.put_in(e, r["id"], g["amount"], f"gift:{g['id']}"); return {"ok": True, "paid": g["amount"], "left": g["rest"], **({"gift": rest} if g["rest"] else {})}
    def _gift_return(s, e, m, who, a):
        """What a gift paid for something that is not taken comes back as a gift, never as money."""
        r, x = s._besides(e, m, who, a); sum_ = lambda l: sum(y["amount"] for y in l if y["ref"].startswith("gift:")); acct = s.acct(r) if hasattr(s, "acct") else r; n = min(acct["owed_back"], sum_(acct["paid"]) - sum_(acct["back"]))
        if n < 1: return no("nothing_owed")
        b = s.p.bookings; b.t = s.t; P, code = b.engine(m), b.code(); i = P.plus._new(code, n, x["currency"], s.t + 365 * 86400, f"gift:back-{x['id']}"); b.more.put(m, P.s["plus"]); s.put_out(e, r["id"], n, f"gift:back-{i}"); return {"ok": True, "gifts": [{"code": code, "amount": n}]}

    def tick(s, now=None):
        """The clock: what nobody paid for in time is free again."""
        out = []
        for m, _ in list(s.meta.items()):
            s.t = int(time.time() if now is None else now); e = s.engine(m); l = s.clock(m, e); s._done(m, e)
            if l: out.append({"business": m, "released": [s.rec(e, i)["told"]["id"] for i in l]})
        return out

    def clock(s, m, e): return e.sweep()

    # ---- money of one record in the log, each thing once
    def money(s, m, r, told, total):
        O, ev = s.p.booking_office, lambda t, **x: s.p.cloud.event(m, t, {"booking_id": told["id"], **x}, now=s.t)
        for x in r["paid"][told["paid"]:]:
            told["paid"] += 1; had = sum(p["amount"] for p in r["paid"][:told["paid"]])
            if x["ref"].startswith(CASH): O.taken(m, told["id"], x["amount"], "1000")
            elif x["ref"].startswith("gift:"): O.taken(m, told["id"], x["amount"], "2200")
            elif not x["ref"].startswith(CART): ev("BookingPaid", part="full" if had >= total and told["paid"] == 1 else "balance", amount=x["amount"], currency=r["quote"]["currency"], provider_reference=x["ref"])
    def returned(s, m, r, told):
        for x in r["back"][told["back"]:]:
            told["back"] += 1; n = x["amount"] - x.get("apart", 0)      # apart: what friends paid for their part of a fare only passes through and never was income
            if x.get("apart"): s.p.booking_office.pass_back(m, x["apart"])
            if n and x["ref"].startswith(CASH): s.p.booking_office.back(m, told["id"], n, "1000")
            elif n and x["ref"].startswith("gift:"): s.p.booking_office.back(m, told["id"], n, "2200")
            elif n: s.p.cloud.event(m, "BookingRefunded", {"booking_id": told["id"], "amount": n, "currency": r["quote"]["currency"], "provider_reference": x["ref"]}, now=s.t)
    def ask_money(s, m, who, pub, due, until, n=1):
        """LynkCart's own page for what is due now, for one person or in parts; an older one for the same thing stops."""
        K, M = s.p.booking_links, s.p.bookings.money; c = M.due(s.PREFIX, m, pub); due += c                       # the insurer's price is asked for with it, and is no money of the business
        if M.asks(s.PREFIX, m, pub): return no("lender_asked")
        if not K.drop(m, pub, who, s.t): return no("state")
        try: got = K.make(m, pub, due, until, who, people=[str(j + 1) for j in range(n)] if n > 1 else None, now=s.t, apart=c)
        except (ValueError, KeyError): return no("cannot_pay")
        return {"ok": True, "order": pub, "pay": got["code"], "amount": due, "until": until}

    # ---- people
    def _person(s, who): return not who.startswith("pii_") and "#" not in who
    def _keep(s, m, name):
        name = str(name).strip()[:120]
        if not name: raise ValueError("a person needs a name")
        return s.p.vault.put(f"{s.PREFIX}|{m}", "customer_name", name)
    def _name(s, who):
        if who.startswith("pii_"): return s.p.vault.get(who) or ""
        person, _, n = who.partition("#"); return f"{s.p.bookings.name(person)}{f' ({n})' if n else ''}"
    def _own(s, e, m, who, a):
        r = s.pub.get(str(a["order"])); r = s.rec(e, r["id"]) if r and r["m"] == m else None
        if r is None or (r.get("customer") or r.get("guest")) != who: raise KeyError("not theirs")
        return r
    def open_to_all(s, m):
        """The business's name and handle when customers may see it: its owner's identity check is done and it is no practice copy."""
        b = s.p.business.db.execute("select name, username, practice from biz where lynkoid=?", (m,)).fetchone(); return None if not b or b[2] or not s.p.account.identity_confirmed(m) else {"business": m, "name": b[0], "handle": b[1] or ""}

    # ---- a business's desks
    def _number(s, e, m, who, a):
        """A number of its own for each device: what it makes without internet never has a name another desk gives."""
        if not e.may(who, "see"): return no("not_allowed")
        k = f"{m}|{str(a['device'])[:60]}"; had = s.desks.get(k)
        if had is None: had = {"n": 1 + sum(1 for x, _ in s.desks.items() if x.startswith(m + "|"))}; s.desks.put(k, had)
        return {"ok": True, "desk": had["n"]}
    def _acts(s, e, m, who, a):
        """What a desk did, perhaps without internet, in its order and at its own times. Each counts once. The names the desk gave stay (`n`, from its own block). When the cloud made something
        else than the desk did, what differs is remembered, and a later act on it is refused, so that nobody is ever mixed up with somebody else."""
        if not e.may(who, "see"): return no("not_allowed")
        out, now = [], s.t
        for x in a["list"][:200]:
            key = f"{m}|{str(x['key'])[:60]}"; had = s.done.get(key)
            if had is None:
                s.t = max(now - BACK_DAYS * DAY, min(now, int(x["t"]))); e = s.engine(m); was, n = e.s["n"], x.get("n"); mine = isinstance(n, int) and not isinstance(n, bool) and n >= BLOCK
                if mine: e.s["n"] = n
                e.made = []
                try:
                    if any(w in e.s["odd"] for w in words(x["a"])) or (x.get("made") and not mine): r = no("changed")
                    else: r = s.does[x["op"]](e, str(x["by"]), x["a"]) if e.may(str(x["by"]), "see") else no("not_allowed")
                except WRONG: s.live.pop(m, None); e = s.engine(m); r = no("none")
                if mine:
                    e.s["n"] = was                                                     # the cloud's own numbers go on where they were
                    e.s["odd"] = (e.s["odd"] + sorted({str(i) for i in x.get("made") or []} ^ set(e.made)))[-500:]
                if r.get("ok"): s.changed(m, e, x["op"], x["a"], r)
                had = {"ok": r.get("ok") is True, "why": r.get("why"), "left": bool(r.get("left_over"))}; s._done(m, e); s.done.put(key, had)
            out.append({"key": x["key"], **{k: had[k] for k in ("ok", "why", "left")}})
        s.t = now; return {"ok": True, "done": out}
    def changed(s, m, e, op, a, r): pass
