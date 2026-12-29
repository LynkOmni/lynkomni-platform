"""Who gets the credit for a sale that several ads led to (LynkAds, ADS-15; build section 12). The rule is the business's own choice and always stands
beside the figures. Only what one person agreed to be remembered for is counted; the credit is shared to the last cent and never adds up to more."""
from fractions import Fraction as Fr

from core.ad_reach import split

RULES = ("last", "first", "even", "ends", "near")                                      # ends: 40 of 100 to the first and to the last, 20 to those between; near: half as much for each 30 days further away
KEEP_DAYS = 400


def credit(touches, rule, cents, sold):
    """touches: [[ad code, day]]; sold: the day of the sale. {ad code: cents}, all of them together exactly cents; {} when no ad came before it."""
    if rule not in RULES: raise ValueError("rule")
    t = sorted(([c, d] for c, d in touches if sold - KEEP_DAYS <= d <= sold), key=lambda x: x[1]); n = len(t)
    if not n: return {}
    if rule == "last": w = [0] * (n - 1) + [1]
    elif rule == "first": w = [1] + [0] * (n - 1)
    elif rule == "even": w = [1] * n
    elif rule == "ends": w = [1] if n == 1 else [1, 1] if n == 2 else [2 * (n - 2)] + [1] * (n - 2) + [2 * (n - 2)]
    else: far = max((sold - d) // 30 for _, d in t); w = [2 ** (far - (sold - d) // 30) for _, d in t]
    out = {}
    for i, n_ in split(cents, dict(enumerate(w))).items():
        if w[i]: out[t[i][0]] = out.get(t[i][0], 0) + n_
    return out


def worth(value, rate, up=False):
    """An amount in a currency's smallest units as US cents by its dated rate [units, cents]: sales rounded down and costs up, so a profit never looks better."""
    x = Fr(value * rate[1], rate[0]); return -(-x.numerator // x.denominator) if up else x.numerator // x.denominator
