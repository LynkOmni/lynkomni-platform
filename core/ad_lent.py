"""Adverts on a screen without internet (LynkAds, the one button; owner 25 December 2026; build section 12), on areas.lent of
catalog/ad-formats.v1.json: every screen holds a small paid allowance with an end time, so all screens together never pass the budget, and what
was seen is counted once when the line returns. The cloud lends; a screen only reports. Python reference; ts/src/adlent.ts must agree on
contract/vectors/ad-lent.v1.json. Money in thousandths of a cent, times in minutes since 1970."""
from core.ad_areas import A, PLACES

L, VIEW_MS = A["lent"], PLACES["viewability"]["min_visible_ms"]


class Lent:
    """What one advert may still cost on all screens together. budget: thousandths of a cent; price: of one showing."""
    def __init__(s, budget, price): s.budget, s.price, s.paid, s.free, s.open, s.told, s.off = budget, price, 0, 0, {}, set(), set()

    def held(s): return sum(x["n"] * s.price for x in s.open.values())
    def left(s): return s.budget - s.paid - s.held()

    def lend(s, now, key, screen, place, want=None):
        """A new allowance: how many showings, and until when. 0 when the place is unticked, the money is used up or the screen has one already."""
        s.sweep(now)
        if place in s.off or key in s.open or any(x["screen"] == screen and x["until"] > now for x in s.open.values()): return 0
        n = max(0, min(L["cents"] * 1000 // s.price, s.left() // s.price, L["cents"] * 1000 // s.price if want is None else want))
        if n: s.open[key] = {"screen": screen, "place": place, "n": n, "until": now + L["minutes"]}
        return n

    def seen(s, now, key, batch, n, last=False):
        """A screen's report of n showings; the same batch counts once, also when it comes twice. Returns how many are paid: more than was lent, or later
        than the last day, is free for the business. last: the screen shows nothing more under this allowance."""
        s.sweep(now)
        if (key, batch) in s.told: return 0
        s.told.add((key, batch)); x = s.open.get(key); pay = min(n, x["n"]) if x else 0
        s.paid += pay * s.price; s.free += n - pay
        if x:
            x["n"] -= pay
            if last or not x["n"]: del s.open[key]
        return pay

    def sweep(s, now):
        """An allowance nobody reported in time goes back; until then its money is held, because the screen may have shown it all."""
        for k in [k for k, x in s.open.items() if now > x["until"] + L["late"]]: del s.open[k]

    def untick(s, place, on=False):
        """No new allowance for this place. Screens that hold one stop when they connect, or at its end time at the latest."""
        s.off.discard(place) if on else s.off.add(place)

    def until(s, place, now):
        """The latest minute a screen without internet may still show it in this place, or None."""
        t = [x["until"] for x in s.open.values() if x["place"] == place and x["until"] > now]; return max(t) if t else None
