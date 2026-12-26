"""One monthly LynkOmni bill for a seller (LL piece 7, channel 2; owner locked 26 December 2026; earnings doc part 7): the share of what the customer paid the seller itself.
The reference of ts/src/sellerbill.ts (contract/vectors/seller-bill.v1.json, `python3 tools/seller_bill_vectors.py` after a change). It is one bill for every source: a line
names its own (layout, saver, plan), and nobody builds a second one. Whole minor units, one currency on each bill."""
from core.layout_money import LM

B, DAY = LM["bill"], 86400


class Bad(ValueError):
    """What does not fit; the message is a short reason."""


def close(lines, least):
    """The end of a month. lines: [{"ref", "source", "amount"}], what goes back to the seller is below nothing. least: under this nobody gets a bill, and all of it waits for the next
    month. A month that ends below nothing waits too, for the seller."""
    if any(isinstance(x["amount"], bool) or not isinstance(x["amount"], int) for x in lines) or len({x["ref"] for x in lines}) != len(lines): raise Bad("number")
    n = sum(x["amount"] for x in lines); return {"total": n, "bill": bool(lines) and n >= max(1, least)}


def bill(seller, month, cur, lines, at): return {"seller": seller, "month": month, "cur": cur, "lines": [{**x, "state": "ok", "why": ""} for x in lines], "at": at, "paid": 0, "answers": {}, "told": []}


def due(b):
    """What is to be paid now. A line that the seller disputes waits, and the rest is paid meanwhile."""
    return max(0, sum(x["amount"] for x in b["lines"] if x["state"] == "ok") - b["paid"])


def waits(b): return sum(x["amount"] for x in b["lines"] if x["state"] == "disputed")


def dispute(b, ref, why):
    l = [dict(x) for x in b["lines"]]; x = next((x for x in l if x["ref"] == ref), None)
    if x is None or x["state"] != "ok" or not why.strip(): raise Bad("none")
    if b["paid"] >= sum(y["amount"] for y in l if y["state"] == "ok"): raise Bad("paid")
    x["state"] = "disputed"; x["why"] = why.strip()[:200]; return {**b, "lines": l}


def settle(b, ref, stays, at):
    """A person at LynkOmni decides. A line that stays starts its days again, so that nobody is late for asking."""
    l = [dict(x) for x in b["lines"]]; x = next((x for x in l if x["ref"] == ref and x["state"] == "disputed"), None)
    if x is None: raise Bad("none")
    x["state"] = "ok" if stays else "gone"; return {**b, "lines": l, "at": max(b["at"], at) if stays else b["at"], "told": [] if stays else b["told"]}


def paid(b, answer, amount):
    if answer in b["answers"]: return b
    if amount != due(b) or not amount: raise Bad("amount")
    return {**b, "paid": b["paid"] + amount, "answers": {**b["answers"], answer: amount}}


def state(b, now):
    """paid; open in its first days; late with its reminders; stopped after 30 days: no new customers through LynkOmni, and every booking already made is kept."""
    if not due(b): return "disputed" if waits(b) else "paid"
    d = (now - b["at"]) // DAY; return "open" if d <= B["grace_days"] else "late" if d <= B["stop_days"] else "stopped"


def remind(b, now):
    """The reminder that is due and was not sent yet, or 0."""
    if not due(b): return 0
    d = (now - b["at"]) // DAY; l = [x for x in B["reminders"] if x <= d and x not in b["told"]]; return max(l) if l else 0
