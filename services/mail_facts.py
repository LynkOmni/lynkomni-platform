"""What an automatic email is about, as plain facts beside its words (catalog/emails.v1.json facts).

A mailbox that can read them (mail/src/card.ts, and most other mail services) shows the receipt, the bill or the booking as a neat
card. The facts are written in the open standard schema.org and are read from the event log of the business at the moment the email
leaves: the number, the state, the total and the time. Never the goods, a customer's name or a contact, because an email may be read
over a shoulder and what somebody bought is theirs. An email without such facts goes out as it always did."""
import json
import time
from datetime import datetime, timedelta

from core import emails as E
from core.money import CURRENCIES
from providers.connect import major_string

REG = E.REG["facts"]


def _amount(total, currency):
    return major_string(total, currency) if isinstance(total, int) and not isinstance(total, bool) and total >= 0 and currency in CURRENCIES else None


def card(shape, number, seller, state=None, total=None, currency=None, start=None, end=None, due=None):
    """One card in the open standard, or None when it would say nothing. Only whole, checked values go in."""
    s = REG["shapes"][shape]
    price, who = _amount(total, currency), {"@type": "Organization", "name": seller} if seller else None
    if shape == "booking":
        if not start:
            return None
        out = {"@type": "EventReservation", "reservationNumber": number, "reservationStatus": s["states"][state or "confirmed"],
               "reservationFor": {"@type": "Event", "name": seller, "startDate": start, **({"endDate": end} if end else {})}}
        if price:
            out |= {"totalPrice": price, "priceCurrency": currency}
    else:
        if not price:
            return None
        out = {"@type": "Invoice", "confirmationNumber": number, "paymentStatus": s["states"][state or "due"],
               "totalPaymentDue": {"@type": "PriceSpecification", "price": price, "priceCurrency": currency}, **({"paymentDueDate": due} if due else {})}
    if not number or not seller:
        return None
    return {"@context": "http://schema.org", **out, "provider": who}


def script(c):
    """The card as it stands in an email. Nothing in it can end the script early."""
    return '<script type="application/ld+json">' + json.dumps(c, ensure_ascii=False).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026") + "</script>"


class MailFacts:
    def __init__(s, p):
        s.p = p

    def of(s, business, kind, record, seller):
        """The card for one email of this business, or None."""
        how = REG["kinds"].get(kind)
        if not how or not business or not record:
            return None
        got = getattr(s, "_" + how["from"])(business, str(record))
        return card(how["shape"], seller=seller, **got) if got else None

    def _last(s, m, field, record, *types):
        out = {}
        for e in s.p.c.store.of(m, *types):
            if e["payload"].get(field) == record:
                out[e["type"]] = e["payload"]
        return out

    def _booking(s, m, record):
        e = s._last(m, "booking_id", record, "BookingConfirmed", "BookingRescheduled", "BookingCancelled")
        b = e.get("BookingConfirmed")
        if not b:
            return None
        now = {**b, **{k: v for k, v in e.get("BookingRescheduled", {}).items() if k in ("starts_at", "minutes")}}
        begin = datetime.strptime(now["starts_at"][:19], "%Y-%m-%dT%H:%M:%S")
        z = lambda t: t.strftime("%Y-%m-%dT%H:%M:%SZ")                                                  # noqa: E731
        return {"number": record, "state": "cancelled" if "BookingCancelled" in e else "confirmed", "total": b["total"], "currency": b["currency"], "start": z(begin), "end": z(begin + timedelta(minutes=now["minutes"]))}

    def _receipt(s, m, record):
        """`record` is the receipt or the sale itself."""
        sale = s._last(m, "receipt_id", record, "ReceiptIssued").get("ReceiptIssued", {}).get("sale_id", record)
        e = s._last(m, "sale_id", sale, "SaleRecorded", "SaleVoided")
        b = e.get("SaleRecorded")
        return None if not b else {"number": b["receipt_number_local"], "state": "cancelled" if "SaleVoided" in e else "paid", "total": b["total"], "currency": b["currency"]}

    def _invoice(s, m, record):
        v = s.p.invoicing.inv.get(record)
        if not v or v["merchant"] != m:
            return None
        left, state = s.p.invoicing.outstanding(record), s.p.invoicing.state(record)
        return {"number": v["number"], "state": "paid" if left <= 0 else "late" if state == "overdue" else "due", "total": v["total_minor"] if left <= 0 else left, "currency": v["currency"], "due": time.strftime("%Y-%m-%d", time.gmtime(v["due_at"])) if v.get("due_at") else None}
