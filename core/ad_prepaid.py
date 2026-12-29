"""Paid before it shows (LynkAds; owner 25 December 2026, money rule 3; build section 12): what an advertiser paid ahead for LynkOmni's own
places, taken in small steps by each advert, and what is left given back. It counts money only once the payment partner has confirmed it.
Outside platforms are not here: they charge the business themselves. Python reference; ts/src/adprepaid.ts must agree on
contract/vectors/ad-prepaid.v1.json. Whole US cents; numbers in catalog/ad-sales.v1.json prepaid."""
from core.ad_sales import P, R

RULE = R["prepaid"]


def gross(cost, managed):
    """A cost with LynkOmni's service fee where it runs the campaign."""
    return cost + (cost * P["managed_bps"] // 10_000 if managed else 0)


def net(held, managed):
    """The most an advert may cost out of what is held for it, so that cost and fee together never pass it."""
    return held * 10_000 // (10_000 + P["managed_bps"]) if managed else held


class Purse:
    def __init__(s): s.asked, s.added, s.last, s.backs, s.held = {}, 0, 0, {}, {}

    def ask(s, key, cents):
        """The person pays; nothing counts before the partner's answer. The same key is one payment."""
        if key in s.asked: return "again"
        if cents < RULE["least"]: return "least"
        s.asked[key] = [cents, "asked"]; return ""

    def answer(s, key, ok):
        x = s.asked.get(key)
        if not x or x[1] != "asked": return "nothing"
        x[1] = "confirmed" if ok else "failed"
        if ok: s.added += x[0]; s.last = x[0]
        return ""

    def disputed(s, key, used):
        """The bank took a confirmed payment back. It counts no more, and every ad keeps only what it has used, so nothing goes on without money.
        What was used and is no longer covered is owed(); the next payment covers that first, because free() counts it."""
        x = s.asked.get(key)
        if not x or x[1] != "confirmed": return "nothing"
        x[1] = "disputed"; s.added -= x[0]
        for i in s.held: s.held[i] = min(s.held[i], used.get(i, 0))
        return ""

    def won(s, key):
        """The dispute was decided for the seller: the money is there again."""
        x = s.asked.get(key)
        if not x or x[1] != "disputed": return "nothing"
        x[1] = "confirmed"; s.added += x[0]; return ""

    def owed(s, used): return max(0, -s.left(used))

    def free(s): return s.added - sum(s.held.values()) - sum(c for c, st in s.backs.values() if st != "failed")

    def step(s, i, most, used):
        """Holds the next small step for an advert that comes near the end of its own. most: the most it may ever take (its budget with the
        fee); used: what it has taken so far. Returns what is held for it now."""
        h = s.held.get(i, 0)
        if h < most and (h - used) * 100 <= RULE["step"] * RULE["near_pct"]: h += max(0, min(max(RULE["step"], used - h), most - h, s.free())); s.held[i] = h
        return h

    def done(s, i, used):
        """The advert is over, or clicks were taken off it: what it did not use is free again."""
        if i in s.held: s.held[i] = min(s.held[i], used)

    def back(s, key, cents):
        """Money nobody uses goes back the way it came, asked by a person; it is gone only when the partner says so."""
        if key in s.backs: return "again"
        if not 0 < cents <= s.free(): return "free"
        s.backs[key] = [cents, "asked"]; return ""

    def back_answer(s, key, ok):
        x = s.backs.get(key)
        if not x or x[1] != "asked": return "nothing"
        x[1] = "confirmed" if ok else "failed"; return ""

    def left(s, used): return s.added - sum(used.values()) - sum(c for c, st in s.backs.values() if st != "failed")
    def low(s, used): return bool(s.last) and s.left(used) * 100 <= s.last * RULE["low_pct"]
