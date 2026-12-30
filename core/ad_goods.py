"""A shop's products at every platform (LynkAds, ADS-03; build section 12): only what changed since the platform last said yes is sent, what is sold out
first, then prices, then the rest, so nothing sold out or wrongly priced stays up while a long list is still on its way."""
from itertools import chain, islice


class Goods:
    def __init__(s, batch=5_000): s.batch, s.now, s.there, s.line, s.asked, s.n = batch, {}, {}, ({}, {}, {}), None, 0

    def left(s): return sum(map(len, s.line))

    def set(s, i, price, stock):
        """What the shop says now. A product that is gone has stock None."""
        new = None if stock is None else (price, stock > 0); s.now[i] = new
        s._put(i)

    def _put(s, i):
        for x in s.line: x.pop(i, None)
        if s.there.get(i) != s.now.get(i): s.line[s._rank(i)][i] = None

    def _rank(s, i):
        new, old = s.now[i], s.there.get(i)
        if old and old[1] and not (new and new[1]): return 0                            # it shows there and must not
        return 1 if old and new and old[0] != new[0] else 2

    def next(s):
        """The next request: (its key, {product: [price, in stock] or None}), the same one again until it is answered; None when all is said."""
        if s.asked: return s.asked
        rows = list(islice(chain(*s.line), s.batch))
        if not rows: return None
        s.n += 1; s.asked = (f"goods:{s.n}", {i: s.now[i] and list(s.now[i]) for i in rows}); return s.asked

    def answered(s, key):
        """The platform has it. A product that changed again meanwhile stays to be said."""
        if not s.asked or s.asked[0] != key: return False
        for i, v in s.asked[1].items():
            s.there[i] = v and tuple(v)
            s._put(i)
            if v is None and s.now[i] is None: del s.there[i], s.now[i]
        s.asked = None; return True
