"""The seller's one monthly LynkOmni bill in the cloud (LL piece 7, channel 2; owner locked 26 December 2026; section 8), on core/seller_bill.py. Every source adds its lines
with add(): a layout's cash sales here, and the LynkSaver cut or a plan later; nobody builds a second bill. A month is closed once, a bill never changes its lines, what was given
back after a bill comes off the next one, and only the payment partner's or the bank's own answer pays it. After 30 days unpaid a seller gets no new customers through LynkOmni;
every booking already made is kept."""
import time
from datetime import datetime, timedelta, timezone

from core import seller_bill as SB
from core.regions import country
from services.improvements import Table
from services.layouts import MAY, Refused


def month_of(t): return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m")


class SellerBill:
    def __init__(s, platform):
        db = platform.c.store.db; s.p, s.l, s.b, s.m = platform, Table(db, "sb_lines"), Table(db, "sb_bills"), Table(db, "sb_months")
        s.invoice = lambda seller, bill: None                                           # LynkInv's own document in the company's books (services/layout_books.py)

    def add(s, seller, source, ref, amount, cur, at, what=""):
        """One line, by its own number. A repeated one changes nothing."""
        if isinstance(amount, bool) or not isinstance(amount, int) or not amount or source not in ("layout", "saver", "plan"): raise Refused("number")
        k = f"{seller}|{ref}"
        if s.l.get(k) is None: s.l.put(k, {"seller": seller, "ref": ref, "source": source, "amount": amount, "cur": cur, "month": month_of(at), "what": what, "bill": ""})

    def least(s, seller, cur):
        """About five dollars, by the country's own price level and in the bill's currency. Where the rate is not known there is no limit: it is never guessed."""
        usd = round(SB.B["least_usd_cents"] * country(s.p.c.profile(seller)["country"]).get("price_index", 1.0)); return usd if cur == "USD" else s.p.c.fx.try_convert(usd, "USD", cur) or 0

    def close(s, month, now=None):
        """The month is over: one bill for each seller and currency, or everything moves on when it is too small."""
        t = int(time.time() if now is None else now)
        if month >= month_of(t): raise Refused("early")
        if s.m.get(month) is not None: return []
        groups, made = {}, []
        for _, x in s.l.items():
            if not x["bill"] and x["month"] <= month: groups.setdefault((x["seller"], x["cur"]), []).append(x)
        for (seller, cur), l in sorted(groups.items()):
            if not SB.close([{"ref": x["ref"], "amount": x["amount"]} for x in l], s.least(seller, cur))["bill"]: continue
            i = f"{seller}|{month}|{cur}"; b = SB.bill(seller, month, cur, [{"ref": x["ref"], "source": x["source"], "amount": x["amount"], "what": x["what"]} for x in l], t); s.b.put(i, b)
            for x in l: x["bill"] = i
            b = s.b.get(i); b["invoice"] = s.invoice(seller, dict(b)); made.append(i); s.p.notifier.notify("seller_bill_ready", seller, f"bill:{i}", t, record=i, facts={})
        s.m.put(month, {"at": t}); return made

    def _mine(s, i, m, by):
        b = s.b.get(i)
        if b is None or b["seller"] != m: raise Refused("none")
        if s.p.shared.role(m, by) not in MAY: raise Refused("not_allowed")
        return b

    def _do(s, i, f, *a):
        try: b = f(dict(s.b.get(i)), *a)
        except SB.Bad as e: raise Refused(str(e))
        s.b.put(i, b); return b

    def dispute(s, i, m, by, ref, why): s._mine(i, m, by); return s._do(i, SB.dispute, ref, why)
    def settle(s, i, ref, stays, now=None): return s._do(i, SB.settle, ref, stays, int(time.time() if now is None else now))            # a person at LynkOmni; the Control Center's own role check stands before it

    def paid(s, i, answer, amount, now=None):
        """The partner's or the bank's own answer. Each line of a layout is then money that arrived."""
        if s.b.get(i) is None: raise Refused("none")
        was = s.b.get(i)["paid"]; b = s._do(i, SB.paid, answer, amount)
        if b["paid"] != was:
            s.p.layout_books.paid(i, answer, amount); home = s.p.c.profile(b["seller"])["country"]
            for x in b["lines"]:
                if x["source"] == "saver" and x["state"] == "ok": s.p.control.saver_received(b["seller"], x["what"], x["amount"], b["cur"], home, now)          # LynkSaver's share is received only now
                if x["source"] == "layout" and x["state"] == "ok" and not x["ref"].endswith("|back") and x["ref"] in s.p.layout_money.t: s.p.layout_money.paid_out(f"{answer}|{x['ref']}", [[x["ref"], x["amount"]]], now)
        return b

    def of(s, m, by):
        if s.p.shared.role(m, by) not in MAY: raise Refused("not_allowed")
        return [{**dict(b), "id": i, "due": SB.due(b)} for i, b in s.b.items() if b["seller"] == m]

    def stopped(s, seller, now=None): t = int(time.time() if now is None else now); return any(b["seller"] == seller and SB.state(b, t) == "stopped" for _, b in s.b.items())

    def tick(s, now):
        """Closes the month that is over, and reminds a seller on its days, once each."""
        t = int(now); first = datetime.fromtimestamp(t, timezone.utc).replace(day=1); s.close((first - timedelta(days=1)).strftime("%Y-%m"), t); n = 0
        for i, b in s.b.items():
            d = SB.remind(b, t)
            if d: b["told"] = [x for x in SB.B["reminders"] if x <= d]; n += 1; s.p.notifier.notify("seller_bill_late", b["seller"], f"bill:{i}:{d}", t, record=i, facts={"days": max(0, SB.B["stop_days"] - (t - b["at"]) // 86400)})
        return n
