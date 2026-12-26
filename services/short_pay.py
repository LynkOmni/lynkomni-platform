"""What a short pay address opens (ADDRESS SYSTEM, blueprint 110.6 and 110.9; core/short_pay.py; catalog/addresses.v1.json "short").

Somebody scans the QR code on a printed receipt, invoice or quote, with no account. They see only what the paper's holder may know:
the business, the amount, the day and the state. Never who the customer is, never what was bought, and nothing at all for a number
that is wrong, unknown or private: all three get the same answer. Wrong numbers slow the asker down (kept only as a digest)."""
import time

from core import regions, short_pay as S
from core.secrethash import lookup_digest


def _now(n): return time.time() if n is None else n
def _day(t): return time.strftime("%Y-%m-%d", time.gmtime(t))


class ShortPay:
    def __init__(s, platform):
        s.p, s.wrong, s.receipts, s.voided = platform, {}, {}, set()
        for e in s.p.c.store._rows("select seq,id,device,type,ts,payload,merchant from events where type in ('ReceiptIssued','SaleVoided') order by seq", ()):
            s._follow(e["merchant"], e["type"], e["payload"], e["ts"])
        s.p.c.store.observers.append(s._follow); s.links = {}                                      # link id -> (merchant, invoice id): the links made from paper
        s.p.checkout.on_answer.append(s._answered)

    def _follow(s, m, type_, payload, ts):
        if type_ == "ReceiptIssued": s.receipts.setdefault(payload["receipt_id"], (m, payload["sale_id"], ts[:10]))      # a copy is the same receipt
        elif type_ == "SaleVoided": s.voided.add(payload["sale_id"])

    def _shop(s, m):
        r = s.p.business.db.execute("select name, country, currency from biz where lynkoid=?", (m,)).fetchone()
        return {"shop": r[0], "country": r[1], "currency": r[2]} if r else None

    # ---- opening
    def open(s, asker, text, now=None):
        """{"state": "open", "kind", "page", "shows": {...}, "pay_ready"} or {"state": "not_found"} or {"state": "wait", "until"}."""
        t, who = _now(now), lookup_digest(str(asker)); R = S.SHORT
        late = [x for x in s.wrong.get(who, []) if x > t - R["wait_minutes"] * 60]
        if len(late) >= R["wrong_tries"]: s.wrong[who] = late; return {"state": "wait", "until": int(late[0] + R["wait_minutes"] * 60) + 1}
        got = S.read(text)
        if got and got["kind"] == "l": return {"state": "open", "kind": "l", "page": got["path"], "shows": {}, "pay_ready": False}      # the pay link page reads its own code
        facts = getattr(s, f"_{got['kind']}")(got["id"]) if got else None
        if facts is None:
            s.wrong[who] = late + [t]; return {"state": "not_found"}
        if not late: s.wrong.pop(who, None)
        ready = facts.pop("pay", False) and regions.enabled(facts.pop("country"), "paylinks"); facts.pop("country", None)
        return {"state": "open", "kind": got["kind"], "page": got["path"], "currency": facts.pop("currency"), "shows": {k: facts[k] for k in R["shows"][got["kind"]]}, "pay_ready": ready}

    def _r(s, id_):
        row = s.p.ids.lookup(id_); inside = row and row["internal_id"]
        if inside in s.receipts:                                                                     # a till receipt
            m, sale, day = s.receipts[inside]; shop = s._shop(m)
            got = next((e["payload"] for e in s.p.c.store.of(m, "SaleRecorded") if e["payload"]["sale_id"] == sale), None)
            return {**shop, "currency": got["currency"], "amount": got["total"], "day": day, "state": "voided" if sale in s.voided else "real"} if shop and got else None
        d = s.p.invoicing.docs.get(id_)                                                              # a receipt made by LynkInv
        shop = s._shop(d["merchant"]) if d and d["kind"] == "receipt" else None
        return {**shop, "amount": d["total_minor"], "day": _day(d["issued_at"]), "state": "real"} if shop else None

    def _i(s, id_):
        v = s.p.invoicing.inv.get(id_); shop = s._shop(v["merchant"]) if v else None
        if not shop or v["sent_state"] != "accepted": return None                                    # not in the cloud yet: nothing to show
        due = max(0, s.p.invoicing.outstanding(id_)); closed = v["state"] in ("paid", "void", "credited", "written_off")
        state = v["state"] if closed else "part_paid" if v["paid_minor"] or v["credited_minor"] else "to_pay"
        return {**shop, "currency": v["currency"], "number": f"{v['series']}-{v['number']}", "amount": v["total_minor"], "due": 0 if closed else due, "due_on": _day(v["due_at"]), "state": state, "pay": not closed and due > 0}

    def _q(s, id_):
        d = s.p.invoicing.docs.get(id_); shop = s._shop(d["merchant"]) if d and d["kind"] == "quote" else None
        return {**shop, "amount": d["total_minor"], "state": "accepted" if d.get("invoice") else "open"} if shop else None

    def _s(s, id_):
        d = s.p.invoicing.subs.get(id_); shop = s._shop(d["merchant"]) if d else None
        return {**shop, "amount": d["price"], "every": d["period_days"], "state": d["state"]} if shop else None

    # ---- paying
    def pay(s, asker, text, now=None):
        """The pay link for an invoice somebody holds on paper: only while it is owed and electronic payment is on in the business's
        country. The payment itself is LynkCart's, and counts only on the provider's answer."""
        got = s.open(asker, text, now)
        if got["state"] != "open" or got["kind"] != "i" or not got["pay_ready"]: raise PermissionError("there is nothing to pay here")
        id_ = S.read(text)["id"]; m = s.p.invoicing.inv.get(id_)["merchant"]
        made = s.p.checkout.make(m, "pay_link", "invoice", amount=got["shows"]["due"], ref=id_, now=now); s.links[made["link"]] = (m, id_)
        return made

    def _answered(s, p, now):
        """The provider confirmed a payment made from paper: the invoice counts it once. What is more than is still owed (two people
        paid the same paper) is the customer's credit, never income."""
        if p["state"] != "confirmed" or p["link"] not in s.links: return
        (m, id_), V = s.links[p["link"]], s.p.invoicing; owed = max(0, V.outstanding(id_)); part = min(p["amount"], owed)
        if part: V.record_payment(m, id_, "provider", part, provider_confirmed=True, payment_ref=p["id"])
        over = p["amount"] - part
        if over: V._journal(m, [[V._money_in("provider"), over, 0], ["2510", 0, over]], "staff"); V._credit(m, V.inv.get(id_)["customer"], over, "overpayment", id_)
