"""What a layout brings LynkOmni, in the cloud (LL piece 4; owner locked 26 December 2026; claude/lynkomni-lynklayout-earnings.md; section 8). The rules are
core/layout_money.py; the rates are the locked ones of services/billing.py. A sale carries the mark "lynklayout": it shows where the sale came from, never changes a price and
is never a second amount beside the commission itself. The seller sees price, charge, share and what is left before the yes, and nothing else is ever taken. Online only the
payment partner's own answer counts; in cash both the seller's receipt and the hand-over are needed. No record here says who the buyer is."""
import time

from core import layout_money as LM
from core.regions import country
from services import billing
from services.improvements import Table
from services.layouts import MAY, Refused


class LayoutMoney:
    def __init__(s, platform):
        db = platform.c.store.db; s.p, s.o, s.t = platform, Table(db, "lm_offers"), Table(db, "lm_sales"); s.R = LM.rates(billing)

    def _may(s, m, by, who=MAY):
        if s.p.shared.role(m, by) not in who: raise Refused("not_allowed")

    def _fixed(s, m):
        f = (country(s.p.c.profile(m)["country"]).get("booking") or {}).get("commission_fixed_minor") or {}
        return {k: v for k, v in f.items() if isinstance(v, int) and not isinstance(v, bool)}

    def _sale(s, ref):
        r = s.t.get(ref)
        if r is None: raise Refused("none")
        return r

    # ---- before the yes
    def offer(s, ref, seller, earning, amount, cur, how="online", source="lynkbooking", charge=0, guests=0, tickets=0, now=None):
        """The four figures the seller sees. The same order asked again gives the same offer; a different one under the same number is refused."""
        t = int(time.time() if now is None else now); was = s.o.get(ref)
        try: part = LM.share(s.R, earning, amount, source, s.p.billing.storefront_tier(seller), cur, s._fixed(seller), guests, tickets); terms = LM.terms(amount, part, charge, how == "cash" and LM.EARN[earning]["kind"] == "table")
        except LM.Bad as e: raise Refused(str(e))
        if how not in ("online", "cash"): raise Refused("how")
        x = {"ref": ref, "m": seller, "earning": earning, "cur": cur, "how": how, "mark": LM.LM["mark"], **terms}
        if was is not None:
            if {k: was[k] for k in x} != x: raise Refused("used")
            return dict(was)
        s.o.put(ref, {**x, "at": t, "yes": 0}); return dict(s.o.get(ref))

    def yes(s, ref, m, by, share, now=None):
        """The seller agrees to exactly what was shown."""
        s._may(m, by); o = s.o.get(ref)
        if o is None or o["m"] != m: raise Refused("none")
        if o["share"] != share: raise Refused("changed")
        if not o["yes"]:
            t = int(time.time() if now is None else now); o["yes"] = t
            s.t.put(ref, {**LM.entry(ref, o["earning"], o["how"], o["cur"], o["price"], o["share"], t, s.p.c.profile(m)["country"]), "m": m, "charge": o["charge"], "live": False, "done": 0, "refs": {}, "held": False})
        return dict(s.t.get(ref))

    def split(s, ref, takes):
        """One sale that is paid in several takes: each keeps its own part of the share, and together they are the same sale. takes: how, amount and share."""
        r = s._sale(ref)
        if r["live"] or sum(x["amount"] for x in takes) != r["amount"] or sum(x["share"] for x in takes) != r["share"]: raise Refused("amount")
        for k, x in enumerate(takes): s.t.put(f"{ref}#{k}", {**dict(r), **LM.entry(f"{ref}#{k}", r["earning"], x["how"], r["cur"], x["amount"], x["share"], r["at"], r["land"])})
        s.t.pop(ref); return [f"{ref}#{k}" for k in range(len(takes))]

    def parts(s, ref): return [ref] if s.t.get(ref) is not None else [k for k, _ in s.t.items() if k.startswith(ref + "#")]

    # ---- after it. paid(), given_back() and paid_out() are written only on the partner's own answer (services/partner_connections.py decides who that is)
    def paid(s, ref, answer, amount, now=None):
        r = s._sale(ref); t = int(time.time() if now is None else now)
        if r["channel"] != 1: raise Refused("how")
        if answer in r["refs"]: return dict(r)
        if r["live"] or amount != r["amount"]: raise Refused("amount")
        r["refs"] = {**r["refs"], answer: ["paid", amount]}; r["live"] = True; r["at"] = t; return s._earned(r)

    def cash(s, ref, m, by, now=None):
        """The seller wrote the receipt for money taken in person."""
        s._may(m, by); r = s._sale(ref)
        if r["m"] != m or r["channel"] != 2: raise Refused("how")
        if not r["live"]: r["live"] = True; r["at"] = int(time.time() if now is None else now)
        return s._earned(r)

    def done(s, ref, now=None):
        """Delivered, used, seen or done, as the service itself says."""
        r = s._sale(ref); r["done"] = r["done"] or int(time.time() if now is None else now); return s._earned(r)

    def _earned(s, r):
        if r["live"] and r["done"] and not r["earned_at"] and not r["held"]:
            e = LM.earn(dict(r), max(r["done"], r["at"])); r["earned_at"] = e["earned_at"]
            if r["earned_at"] and r["channel"] == 2 and LM.left(r): s.p.seller_bill.add(r["m"], "layout", r["ref"], LM.left(r), r["cur"], r["earned_at"])     # the customer paid the seller itself
        return dict(r)

    def hold(s, ref, on, now=None):
        """While the host and the seller do not agree, the partner keeps LynkOmni's share: it is not income yet, and no payout may hold it."""
        r = s._sale(ref); r["held"] = bool(on); return s._earned(r)

    def given_back(s, ref, answer, amount, now=None):
        """A refund the partner confirmed, or cash the seller gave back with a receipt. The share goes back in the same step."""
        r = s._sale(ref)
        if answer in r["refs"]: return dict(r)
        if not r["live"]: raise Refused("none")
        try: e = LM.refund(dict(r), amount, int(time.time() if now is None else now))
        except LM.Bad as x: raise Refused(str(x))
        for k in ("refunded", "back", "back_at"): r[k] = e[k]
        if r["channel"] == 2 and r["earned_at"] and e["back_at"][-1][1]: s.p.seller_bill.add(r["m"], "layout", f"{ref}|{answer}|back", -e["back_at"][-1][1], r["cur"], e["back_at"][-1][0])
        r["refs"] = {**r["refs"], answer: ["back", amount]}; return dict(r)

    def paid_out(s, payout, lines, now=None):
        """One payout of the partner to the company's own account, line by line. What does not agree is shown at once and never hidden."""
        wrong = []
        for ref, amount in lines:
            r = s.t.get(ref)
            if r is None: wrong.append([ref, "none"]); continue
            if payout in r["refs"]: continue
            if r["held"]: wrong.append([ref, "held", amount]); continue
            r["refs"] = {**r["refs"], payout: ["out", amount]}; e = LM.receive(dict(r), amount, int(time.time() if now is None else now)); r["received"], r["received_at"] = e["received"], e["received_at"]
            if r["received"] != LM.left(r): wrong.append([ref, "differs", LM.left(r) - r["received"]])
        if wrong: s.p.layout_books.wrong(LM.day_of(int(time.time() if now is None else now)), wrong)
        return wrong

    # ---- seen
    def state(s, ref):
        r = s._sale(ref); return LM.state(r) if r["live"] else "waiting"

    def mine(s, m, by): s._may(m, by); return [{**{k: r[k] for k in ("ref", "earning", "cur", "amount", "share", "charge", "back", "channel", "held")}, "state": LM.state(r) if r["live"] else "waiting"} for _, r in s.t.items() if r["m"] == m]
    def rows(s): return LM.rows([r for _, r in s.t.items() if r["live"]])
    def count(s, from_=0, to=2 ** 53): return LM.count([r for _, r in s.t.items() if r["live"]], from_, to)
