"""LynkOmni's own books for what a layout brings (LL piece 8; owner locked 26 December 2026; section 8). Each share is posted once in LynkAcc, on its own day, to the line it
already belongs to (LynkBooking commission, Storefront share, delivery share, plans, ads, developers); "LynkLayout" is only the source, never a second amount. What waits for the
seller's monthly bill stands as not billed yet until LynkInv makes the bill. Every day the orders, the partner's payouts and the books are compared, a difference is shown and
never hidden, and a month closes only when all agree to the last unit. The account numbers are in catalog/layout-money.v1.json."""
import time

from core import layout_money as LM
from services.improvements import Table
from services.layouts import Refused

ACC = LM.LM["accounts"]


class LayoutBooks:
    def __init__(s, platform):
        db = platform.c.store.db; s.p, s.j, s.w = platform, Table(db, "lb_posted"), Table(db, "lb_wrong"); s.company = None    # the company's own workspace, set once its books exist
        platform.seller_bill.invoice = s._invoice

    def _to_books(s, n, cur):
        """In the books' own currency at the day's rate. Without a rate it waits and is said; it is never guessed."""
        own = s.p.c.profile(s.company)["currency"]; return n if cur == own else s.p.c.fx.try_convert(n, cur, own)

    def _steps(s, e):
        side = ACC["unbilled"] if e["channel"] == 2 else ACC["clearing"]; line = ACC[LM.EARN[e["earning"]]["line"]]
        for k, (t, what, x) in enumerate(LM.steps(e)):
            if what == "earned" and x["income"]: yield f"{e['ref']}|earned", t, side, line, x["income"], what
            if what == "back_later" and x["back"]: yield f"{e['ref']}|back{k}", t, line, side, x["back"], what
            if what == "received" and x["received"] and e["channel"] != 2: a, b = (ACC["bank"], side) if x["received"] > 0 else (side, ACC["bank"]); yield f"{e['ref']}|in{k}", t, a, b, abs(x["received"]), what

    def post(s, now=None):
        """All that happened and is not in the books yet, one journal for each step. A second run posts nothing."""
        if s.company is None: return {"posted": 0, "waits": 0}
        n = waits = 0
        for _, e in s.p.layout_money.t.items():
            if not e["live"]: continue
            for key, t, debit, credit, amount, what in s._steps(e):
                if key in s.j: continue
                own = s._to_books(amount, e["cur"])
                if own is None: waits += 1; continue
                s.p.books._post_journal(s.company, "platform_share", [(debit, own, 0), (credit, 0, own)], "lynklayout", date=time.strftime("%Y-%m-%d", time.gmtime(LM.day_of(t) * 86400)))
                s.j.put(key, {"day": LM.day_of(t), "line": LM.EARN[e["earning"]]["line"], "cur": e["cur"], "amount": amount if what != "back_later" else -amount, "what": what, "own": own}); n += 1
        return {"posted": n, "waits": waits}

    def _invoice(s, seller, bill):
        """LynkInv makes the bill in the company's own books. Its layout lines were income already, so what stood as not billed yet goes out against LynkInv's own posting."""
        if s.company is None: return None
        lines = [{"name": f"{x['source']}: {x['ref']}", "qty_milli": 1000, "unit_minor": x["amount"]} for x in bill["lines"] if x["amount"] > 0]; less = -sum(x["amount"] for x in bill["lines"] if x["amount"] < 0); lay = s._to_books(sum(x["amount"] for x in bill["lines"] if x["source"] == "layout"), bill["cur"])
        r = s.p.invoicing.issue(s.company, seller, lines, due_days=LM.LM["bill"]["grace_days"])
        if less: s.p.invoicing.credit_note(s.company, r["id"], less, "Given back after an earlier bill")
        if lay: s.p.books._post_journal(s.company, "platform_share", [(ACC["invoiced"], lay, 0), (ACC["unbilled"], 0, lay)] if lay > 0 else [(ACC["unbilled"], -lay, 0), (ACC["invoiced"], 0, -lay)], "lynklayout")
        return r["id"]

    def paid(s, bill_id, answer, amount):
        """The bill was paid: LynkInv's own payment, once."""
        i = (s.p.seller_bill.b.get(bill_id) or {}).get("invoice")
        if s.company is not None and i: s.p.invoicing.record_payment(s.company, i, "bank_transfer", amount, True, answer)

    # ---- the daily match
    def wrong(s, day, l):
        """Kept from a payout that did not agree (services/layout_money.py paid_out)."""
        for x in l: s.w.put(f"{day}|{x[0]}", {"day": day, "ref": x[0], "why": x[1], "by": x[2] if len(x) > 2 else 0, "open": True})

    def settled(s, day, ref): r = s.w.get(f"{day}|{ref}"); r["open"] = False

    def match(s, upto):
        """Orders, payouts and books up to a day. Nothing in the answer means that all agree."""
        out = [{"what": "payout", "ref": x["ref"], "by": x["by"]} for _, x in s.w.items() if x["open"] and x["day"] <= upto]; want, have = {}, {}
        for _, e in s.p.layout_money.t.items():
            if e["live"]:
                for _, t, _, _, amount, what in s._steps(e):
                    if LM.day_of(t) <= upto and what != "received": k = (LM.EARN[e["earning"]]["line"], e["cur"]); want[k] = want.get(k, 0) + (amount if what == "earned" else -amount)
        for _, x in s.j.items():
            if x["day"] <= upto and x["what"] != "received": k = (x["line"], x["cur"]); have[k] = have.get(k, 0) + x["amount"]
        return out + [{"what": "books", "ref": f"{k[0]} {k[1]}", "by": want.get(k, 0) - have.get(k, 0)} for k in sorted(set(want) | set(have)) if want.get(k, 0) != have.get(k, 0)]

    def close(s, day):
        """The last day of a month: only when nothing differs."""
        s.post(); l = s.match(day)
        if l: raise Refused("differs", l)
        return True

    def tick(s, now): return s.post(now)["posted"]
