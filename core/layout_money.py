"""The money that a layout brings (LL piece 4; owner locked 26 December 2026; claude/lynkomni-lynklayout-earnings.md; section 8; blueprint 64.12.12): the reference of
ts/src/layoutmoney.ts (contract/vectors/layout-money.v1.json, `python3 tools/layout_money_vectors.py` after a change). Whole minor units; the share is worked out once, on the
final price, and rounded once; every rate is handed in from services/billing.py. LynkOmni never holds the seller's money: this only counts what is LynkOmni's own share."""
import json
import os

from core import booking
from core.books import round_div

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "layout-money.v1.json"), encoding="utf-8") as _f: LM = json.load(_f)
EARN = {x["id"]: x for x in LM["earnings"]}


class Bad(ValueError):
    """What does not fit; the message is a short reason."""


def _whole(n): return isinstance(n, int) and not isinstance(n, bool) and 0 <= n < 2 ** 53


def rates(b):
    """The locked rates by their names, out of services/billing.py (b), and nothing of its own."""
    return {"booking": dict(b.BOOKING_COMMISSION), "storefront": dict(zip(b.STOREFRONT_TIERS, b.STOREFRONT_SHARE_BPS)), "cap_usd_cents": b.STOREFRONT_SHARE_CAP_USD_CENTS["max"],
            "delivery": b.SERVICE_FEES["delivery_share_bps"]}


def share(R, earning, amount, source="lynkbooking", tier="free", cur="USD", fixed=None, guests=0, tickets=0):
    """LynkOmni's share of one sale. fixed: the fixed amounts in this currency ({"ticket", "guest", "cap", "store_cap"}); a currency without them is never guessed."""
    E = EARN.get(earning)
    if E is None: raise Bad("earning")
    if not _whole(amount): raise Bad("number")
    f = fixed or {}
    if E["rate"] == "booking":
        if source not in booking.SOURCES or source == "partner": raise Bad("source")
        if cur != "USD" and E["kind"] in ("event", "table") and source not in booking.OWN and ("ticket" if E["kind"] == "event" else "guest") not in f: raise Bad("fixed")
        return min(amount, booking.commission(R["booking"], E["kind"], source, amount, False, guests, tickets, f)) if E["kind"] != "table" else booking.commission(R["booking"], "table", source, amount, False, guests, 0, f)
    if E["rate"] == "storefront":
        if tier not in R["storefront"]: raise Bad("tier")
        n = round_div(amount * R["storefront"][tier], 10000)
        if tier != "max": return n
        cap = R["cap_usd_cents"] if cur == "USD" else f.get("store_cap")
        if cap is None: raise Bad("fixed")
        return min(n, cap)
    if E["rate"] == "delivery": return round_div(amount * R["delivery"], 10000)
    raise Bad("rate")


def terms(amount, part, charge=0):
    """What the seller sees before the yes: the price, the partner's own charge, LynkOmni's share and what is left."""
    if not _whole(amount) or not _whole(part) or not _whole(charge) or part + charge > amount: raise Bad("number")
    return {"price": amount, "charge": charge, "share": part, "gets": amount - part - charge}


def entry(ref, earning, how, cur, amount, part, at):
    """One share of one sale, by the order's own number. It begins as expected: booked, and still to come."""
    if earning not in EARN or how not in LM["channels"]: raise Bad("earning")
    if not _whole(amount) or not _whole(part) or not ref: raise Bad("number")
    return {"ref": ref, "earning": earning, "channel": LM["channels"][how], "cur": cur, "amount": amount, "share": part, "at": at, "refunded": 0, "back": 0, "back_at": [], "earned_at": 0, "received": 0}


def earn(e, at):
    """Delivered, used, seen or done. A second word changes nothing."""
    return e if e["earned_at"] or e["refunded"] >= e["amount"] > 0 else {**e, "earned_at": at}


def refund(e, amount, at):
    """The seller gave money back: the share goes back in the same proportion, worked out on all that went back, so that a full refund gives all of it."""
    if not _whole(amount) or amount == 0 or e["refunded"] + amount > e["amount"]: raise Bad("number")
    r = e["refunded"] + amount; b = round_div(e["share"] * r, e["amount"])
    return {**e, "refunded": r, "back": b, "back_at": e["back_at"] + [[at, b - e["back"]]]}


def receive(e, amount):
    """In the company's bank account, as the payout says. What was given back later comes off the next payout, so it may also be less than nothing."""
    if not isinstance(amount, int) or isinstance(amount, bool): raise Bad("number")
    return {**e, "received": e["received"] + amount}


def left(e): return e["share"] - e["back"]


def state(e):
    if e["share"] and e["back"] >= e["share"]: return "back"
    if e["received"] and e["received"] >= left(e): return "received"
    return "earned" if e["earned_at"] else "expected"


def count(l, from_=0, to=2 ** 53):
    """The four numbers for each currency, and the income by its line in the books. A share is income on the day it is earned and what goes back comes off on its own day."""
    out = {}
    for e in l:
        c = out.setdefault(e["cur"], {"expected": 0, "earned": 0, "received": 0, "back": 0, "income": 0, "lines": {k: 0 for k in LM["lines"]}, "channels": {str(k): 0 for k in (1, 2, 3, 4, 5)}, "by": {}})
        if from_ <= e["at"] < to and not e["earned_at"]: c["expected"] += left(e)
        c["received"] += e["received"] if from_ <= e["at"] < to else 0
        b = sum(n for t, n in e["back_at"] if from_ <= t < to); c["back"] += b
        inc = 0
        if e["earned_at"]:
            # what went back before the day of earning was never income; it is simply not earned
            if from_ <= e["earned_at"] < to: inc += e["share"] - sum(n for t, n in e["back_at"] if t <= e["earned_at"])
            c["earned"] += inc
            inc -= sum(n for t, n in e["back_at"] if t > e["earned_at"] and from_ <= t < to)
        c["income"] += inc; c["lines"][EARN[e["earning"]]["line"]] += inc; c["channels"][str(e["channel"])] += inc
        if inc: c["by"][e["earning"]] = c["by"].get(e["earning"], 0) + inc
    return {k: {**v, "by": dict(sorted(v["by"].items()))} for k, v in sorted(out.items())}
