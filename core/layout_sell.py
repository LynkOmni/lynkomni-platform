"""More sellers around a layout (LL piece 9: E4 stalls, E5 places still free, E6 templates by designers, E7 a planner, E15 workers for the day, E17 Try Our Hall; owner locked
26 December 2026; section 8; blueprint 64.12.12): the reference of ts/src/layoutsell.ts (contract/vectors/layout-sell.v1.json, `python3 tools/layout_sell_vectors.py` after a
change). Whole minor units and quarters of an hour; a price is rounded once. The share itself is worked out only by core/layout_money.py."""
from core.books import round_div
from core.layout_money import LM, Bad, _whole

SELL = LM["sell"]


def workers(rates, ask, quarters):
    """The price of workers for the day. rates: what one person of each kind of work costs for an hour. ask: how many of each. quarters: how long, in quarters of an hour."""
    if not _whole(quarters) or not SELL["least_quarters"] <= quarters <= SELL["most_quarters"]: raise Bad("hours")
    if not ask or any(r not in SELL["roles"] or r not in rates or not _whole(n) or n < 1 for r, n in ask.items()) or sum(ask.values()) > SELL["most_people"]: raise Bad("people")
    return round_div(sum(rates[r] * n for r, n in ask.items()) * quarters, SELL["quarters"])


def offered(places, keep, taken=()):
    """The places that a business offers to people who look for something that day: of its free ones, without those it keeps for its own guests at the door. places: [name, access]
    in the order in which they are given. A wheelchair place is never given to fill a hall: it stays for who needs it."""
    if not _whole(keep): raise Bad("number")
    free = [n for n, access in places if n not in taken and not access]; return free[:max(0, len(free) - keep)]


def shape(book):
    """What a template is made of, without its names, prices, guests and place on the page, so that a ready free one is never sold as somebody's own work."""
    l = [{k: v for k, v in sorted(p.items()) if k not in ("id", "name", "x", "y", "price", "colour", "section", "lock")} for p in book.get("parts", [])]
    return sorted(repr(sorted(x.items())) for x in l)


def own_work(book, ready): return bool(book.get("parts")) and all(shape(book) != shape(r) for r in ready)


def figures(places, price, part):
    """What a business sees before it switches on: for one place, and if all of them are taken."""
    if not _whole(places) or not _whole(price) or not _whole(part): raise Bad("number")
    return {"one": price, "share": part, "gets": max(0, price - part), "all": places * price, "all_share": places * part, "all_gets": places * max(0, price - part)}
