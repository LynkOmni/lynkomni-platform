"""A shop on a platform beside its ad and the books (LynkAds, ADS piece 9; improvement 192), on core/ad_shopsum.py: the platform's connection gives its two totals and
its orders, LynkAcc and LynkStock what each order cost. An order is counted once, by its number there; nothing about a customer comes in."""
from core import ad_shopsum as S
from core.ad_campaign import platform_of
from services.ad_platforms import AdPlatformDown

FROM_THERE = ("paid", "tax", "help", "back", "coupon", "creator", "fees")


class AdShopSum:
    def __init__(self, outside): self.x, self.last, self.costs = outside, {}, {}

    def cost(self, org, order, goods, delivery):
        """What one order of the shop there cost: from LynkStock and LynkAcc, whenever they know it; the latest word counts."""
        if any(type(n) is not int or n < 0 for n in (goods, delivery)): raise ValueError("cost")
        self.costs[(org, str(order))] = (goods, delivery)

    def says(self, who, i, k):
        """The three figures of this ad at platform k with every step between them, or None where the platform has no shop for it. "late": it did not answer now."""
        c = self.x._mine(who, i)
        if k not in c["refs"]: raise ValueError("platform")
        late = False
        try: self.last[(i, k)] = (self.x.world[platform_of(k)].shop(c["refs"][k]), c["reach"].p[k]["spent"])
        except AdPlatformDown: late = True
        a, spent = self.last.get((i, k), (None, 0))
        if not a: return None
        here = lambda n: self.x._cents(c, k, n); rows = {}  # noqa: E731
        for o in a["orders"]:
            goods, way = self.costs.get((c["org"], str(o["id"])), (None, None))
            rows[str(o["id"])] = {**{f: None if o.get(f) is None else here(o[f]) for f in FROM_THERE}, "goods": goods, "delivery": way, "own": bool(o.get("own"))}
        return {**S.three(here(a["shop"]), here(a["ads"]), spent, list(rows.values())), "late": late}
