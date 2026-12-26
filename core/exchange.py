"""LynkExchange's price and book-value rules (EXCHANGE UPDATE, master blueprint 65; section 4 step E4b). The levels and each
tier's part are the locked services/billing.py EXCHANGE_LEVELS and FEATURES lynkexchange, passed in by the caller.

This module is the Python reference; ts/src/exchange.ts must agree on every case of contract/vectors/exchange.v1.json
(python3 tools/exchange_vectors.py after a change). Money is whole minor units and a rate is a fraction of whole numbers
(to-currency minor units per from-currency minor unit), never a decimal.

- part_bps: LynkOmni's part, the lower of the tier's part and the level reached by the last 30 days' volume.
- quote: one full price. The customer pays `amount`; LynkOmni's part is taken first, then the partner's rate converts the rest,
  rounded down so the receiver is never promised more than arrives.
- above_mid_bps: how far the full price is from the mid-market rate, in basis points, so it can be shown beside it.
- net_need: the least a person pays so that at least `want` arrives, the way's fee and LynkOmni's part included.
- why: what the full price is made of, in the to currency: the parts add up exactly to the distance from the mid-market rate.
- cross: a rate worked out through a common currency, as the shortest fraction. - reached: has a rate reached a target?
- shares: an amount shared by weights so that it adds up exactly and nobody is a whole unit away from their exact share.
- cost_out: the book value of foreign money spent, at its average cost.
"""
import json
import os
from math import gcd

from core.books import round_div

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "exchange.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
SAFE = 2 ** 53 - 1


def level_bps(levels, volume_30d_minor):
    """The level's part for the last 30 days' volume (in USD cents): the last level whose start the volume reached."""
    if volume_30d_minor < 0:
        raise ValueError("a volume is never negative")
    bps = levels[0][1]
    for start, part in levels:
        if volume_30d_minor >= start:
            bps = part
    return bps


def part_bps(tier_bps, levels, volume_30d_minor):
    return min(tier_bps, level_bps(levels, volume_30d_minor))


def quote(amount, rate_num, rate_den, part):
    """{"part": LynkOmni's part in the from currency, "to_amount": what arrives}. amount and the rate are whole numbers."""
    for v in (amount, rate_num, rate_den, part):
        if isinstance(v, bool) or not isinstance(v, int):
            raise ValueError("whole numbers only")
    if amount <= 0 or rate_num <= 0 or rate_den <= 0 or not 0 <= part < 10000:
        raise ValueError("an amount and a rate are more than nothing, and a part is below 100%")
    fee = round_div(amount * part, 10000)
    return {"part": fee, "to_amount": (amount - fee) * rate_num // rate_den}


def above_mid_bps(amount, to_amount, mid_num, mid_den):
    """Basis points between what the mid-market rate would give and what arrives (0 or more), rounded."""
    at_mid = amount * mid_num // mid_den
    if at_mid <= 0:
        raise ValueError("the mid-market rate gives nothing for this amount")
    return max(0, round_div((at_mid - to_amount) * 10000, at_mid))


def cost_out(held, held_cost, spent):
    """The book value of `spent` foreign money out of `held` that cost `held_cost` in the book currency (average cost)."""
    if not 0 < spent <= held:
        raise ValueError("spend more than nothing and at most what is held")
    return held_cost if spent == held else round_div(held_cost * spent, held)


def _whole(*v):
    if not all(isinstance(x, int) and not isinstance(x, bool) for x in v):
        raise ValueError("whole numbers only")


def arrives(amount, fee, rate_num, rate_den, part):
    """What arrives when the way it is sent costs `fee` too (from currency): 0 when nothing is left to change."""
    _whole(amount, fee, rate_num, rate_den, part)
    if amount <= 0 or fee < 0 or rate_num <= 0 or rate_den <= 0 or not 0 <= part <= 1000:
        raise ValueError("an amount and a rate are more than nothing, a fee is never negative and a part is at most 10%")
    return max(0, amount - round_div(amount * part, 10000) - fee) * rate_num // rate_den


def net_need(want, fee, rate_num, rate_den, part):
    _whole(want)
    if want <= 0:
        raise ValueError("more than nothing is wanted")
    arrives(1, fee, rate_num, rate_den, part)
    net = -(-want * rate_den // rate_num) + fee
    a = max(1, net * 10000 // (10000 - part) - 2)
    while arrives(a, fee, rate_num, rate_den, part) < want:
        a += 1
    while a > 1 and arrives(a - 1, fee, rate_num, rate_den, part) >= want:
        a -= 1
    return a


def why(amount, fee, rate, mid, part):
    """{"at_mid", "arrives", "part", "way", "partner"}: at_mid = arrives + part + way + partner. partner may be below 0 when the
    partner's rate is better than the mid-market rate shown."""
    got = arrives(amount, fee, rate[0], rate[1], part)
    at = amount * mid[0] // mid[1]
    ours = round_div(amount * part, 10000) * mid[0] // mid[1]
    way = fee * mid[0] // mid[1]
    return {"at_mid": at, "arrives": got, "part": ours, "way": way, "partner": at - got - ours - way}


def cross(a, b):
    """The rate from A to C out of A to B and B to C."""
    _whole(*a, *b)
    if min(*a, *b) <= 0:
        raise ValueError("a rate is more than nothing")
    n, d = a[0] * b[0], a[1] * b[1]
    g = gcd(n, d)
    n, d = n // g, d // g
    if max(n, d) > SAFE:
        raise ValueError("too long for a rate")
    return [n, d]


def reached(rate, target):
    _whole(*rate, *target)
    return rate[0] * target[1] >= target[0] * rate[1]


def shares(total, weights):
    _whole(total, *weights)
    if total < 0 or not weights or min(weights) <= 0:
        raise ValueError("an amount and every share are more than nothing")
    w = sum(weights)
    out = [total * x // w for x in weights]
    left = sorted(range(len(weights)), key=lambda i: (-(total * weights[i] % w), i))
    for i in left[:total - sum(out)]:
        out[i] += 1
    return out
