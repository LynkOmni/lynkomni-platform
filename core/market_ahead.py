"""Ordering an item before it is on sale (catalog/market.v1.json ahead). The same rules as ts/src/marketahead.ts;
contract/vectors/market.v1.json (ahead) proves both agree. A day is a whole number of days since 1970, the shop's own."""
from core import market as M

A = M.MARKET["ahead"]


def not_yet(day, today):
    """Whether an item with this first day of sale can only be ordered ahead."""
    return day is not None and day > today


def day_problem(day, today, moved=False):
    """Why a shop cannot say this first day, or None: day. An item already ordered ahead may be moved to today."""
    ok = M.whole(day) and (today if moved else today + 1) <= day <= today + A["latest_days"]; return None if ok else "day"


def price(asked, now):
    """What the person pays: the price they saw, or today's when it is lower."""
    return min(asked, now)


def serve(waiting, free_milli):
    """Whose item is here, in the order they asked: [ids]. waiting: [{id, at, qty_milli}]; free None: the shop does not count its stock.
    Nobody is passed over for a smaller order: whoever asked first waits first."""
    out = []
    for w in sorted(waiting, key=lambda w: (w["at"], w["id"])):
        if free_milli is not None:
            if w["qty_milli"] > free_milli: break
            free_milli -= w["qty_milli"]
        out.append(w["id"])
    return out
