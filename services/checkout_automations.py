"""LynkCart's and LynkRecover's automations of build section 7 (blueprint 67.9 and 67.10), registered in
catalog/automations.v1.json and run by LynkFlow on services/checkout.py. Each tells a person something they agreed to hear,
once; only a subscription asks the provider for money, under the buyer's own capped instruction (services/cart.py), and no event carries a contact, a name or a link's code (codes go only to the message
engine's own hand-over, never into the log)."""
from merchant.cloud import SIGNALS


def _signal(f, subject, type_, payload, automation_id, now):
    if type_ not in SIGNALS: raise ValueError(f"{type_} is not a Business app signal")
    return f.emit(subject, type_, payload, automation_id, now)


def register(flow, platform):
    co = platform.checkout
    handover = platform.checkout_handover = {}       # event id -> the address the message engine sends; never written to the log

    def remind(kind, aid, why):
        def run(f, m, p, now):
            due = co.reminders_due(m, kind, now)
            for d in due:
                co.reminded(d["link"], d["member"])
                _signal(f, m, "CheckoutReminderSent", {"link": d["link"], "kind": kind, "channel": d["channel"], "lang": d["lang"]}, aid, now)
            return {"reminded": len(due), "why": why} if due else None
        return run

    def fix_my_payment(f, m, p, now):
        pay = co.pays.get(p["payment_id"])
        if pay is None or not pay["contact_ref"] or not pay["channel"]: return None      # nobody agreed to be reached: the page itself shows the reason
        made = co.fix_link(p["payment_id"], now)
        if made is None: return None
        eid = _signal(f, m, "FixLinkSent", {"payment_id": p["payment_id"], "fix": made["fix"], "reason": made["reason"], "channel": pay["channel"], "lang": pay["lang"]}, "fix-my-payment-link", now)
        handover[eid] = made["url"]
        return {"fix": made["fix"], "reason": made["reason"], "why": "a payment failed: the customer gets the Fix my payment link by the way they agreed to, with the plain reason and what to do"}

    def digital_goods(f, m, p, now):
        if p.get("to_status") != "confirmed": return None
        pay = co.pays.get(p["payment_id"])
        if pay is None or pay["merchant"] != m: return None
        made = co.deliver(p["payment_id"], now)
        if made is None: return None
        eid = _signal(f, m, "DigitalGoodsDelivered", {"payment_id": p["payment_id"], "link": pay["link"], "grant": made["grant"], "channel": pay["channel"], "lang": pay["lang"]}, "digital-goods-delivery", now)
        handover[eid] = made["url"]
        return {"grant": made["grant"], "why": "the provider confirmed the payment, so the digital goods are delivered, once"}

    def donor_receipt(f, m, p, now):
        if p.get("to_status") != "confirmed": return None
        pay = co.pays.get(p["payment_id"])
        if pay is None or pay["merchant"] != m or co.links[pay["link"]]["kind"] != "donation" or not pay["wants_receipt"] or not pay["channel"]: return None
        kind = co.receipt_kind(p["payment_id"])
        _signal(f, m, "DonorReceiptSent", {"payment_id": p["payment_id"], "link": pay["link"], "receipt_kind": kind, "channel": pay["channel"], "lang": pay["lang"]}, "donor-receipt", now)
        return {"receipt_kind": kind, "why": "the provider confirmed a donation and the donor asked for a receipt; it is a donor receipt only where the country's rule is confirmed, never called a tax receipt before that"}

    def pay_receipt(f, m, p, now):
        if p.get("to_status") != "confirmed": return None
        pay = co.pays.get(p["payment_id"])
        if pay is None or pay["merchant"] != m or co.links[pay["link"]]["kind"] in ("donation", "digital") or not pay["wants_receipt"] or not pay["channel"]: return None
        _signal(f, m, "PayReceiptSent", {"payment_id": p["payment_id"], "link": pay["link"], "channel": pay["channel"], "lang": pay["lang"]}, "pay-link-receipt", now)
        return {"why": "the provider confirmed the payment and the buyer left an email address for the receipt"}

    def subscription(f, m, p, now):
        done = platform.cart.plans_day(m, now)
        for d in done:
            x = platform.cart.plans[d["plan"]]; base = {"plan": d["plan"], "day": d["day"], "amount": d["amount"], "currency": x["currency"]}
            if d["what"] == "pay": _signal(f, m, "CartPlanAsked", base, "subscription-payment", now)
            else: _signal(f, m, "CartPlanTold", {**base, "why": d["why"], "channel": x["channel"], "lang": x["lang"]}, "subscription-payment", now)
        return {"done": len(done), "why": "a subscription tells the buyer before each payment, asks the provider only for what was told and agreed, and holds anything else"} if done else None

    for aid, fn in {
        "subscription-payment": subscription,
        "pay-link-reminder": remind("pay_link", "pay-link-reminder", "an unpaid pay link is reminded once, only to a payer who said yes to a reminder"),
        "basket-reminder": remind("basket", "basket-reminder", "an unpaid basket is reminded once, only to a buyer who said yes to a reminder"),
        "collect-reminder": remind("collect", "collect-reminder", "members who have not paid their share are reminded once"),
        "fix-my-payment-link": fix_my_payment, "digital-goods-delivery": digital_goods, "donor-receipt": donor_receipt, "pay-link-receipt": pay_receipt}.items():
        flow.handle(aid, fn)
