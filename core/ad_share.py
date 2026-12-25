"""One advert paid by several (LynkAds; build section 12): a head office and its shops, a brand and its dealers, or neighbours in one street.
One of them pays the platforms; the others owe it their part. LynkOmni pays nothing and holds nothing. Python reference; ts/src/adshare.ts must
agree on contract/vectors/ad-share.v1.json. Whole US cents; parts are whole numbers, so 60 to 40 over 1,200 shops is exact."""
from core.ad_formats import R
from core.ad_reach import split

S = R["share"]


def wrong(payer, parts, most):
    """parts: {business: part}, the payer among them; most: {business: the most it ever owes}. What is wrong, once each."""
    out = []
    if payer not in parts: out.append("payer")
    if len(parts) < 2: out.append("alone")
    if len(parts) > S["parts"]: out.append("many")
    if any(type(n) is not int or n < 1 for n in parts.values()): out.append("part")
    if payer in most or any(k not in parts or type(n) is not int or n < 1 for k, n in most.items()): out.append("most")
    return out


def owed(cuts, payer, most):
    """What each one owes of everything spent so far, to the last cent. cuts: [[cents spent, {business: part}]], one for each stretch of time with
    the same members; stretches with the same members and parts are split as one sum, so equal parts never drift more than a cent apart. What goes over somebody's own most falls to the payer: nobody ever owes more than they said yes to."""
    out, same = {}, {}
    for cents, parts in cuts: x = same.setdefault(tuple(sorted(parts.items())), [0, parts]); x[0] += cents
    for cents, parts in same.values():
        for k, n in split(cents, parts).items(): out[k] = out.get(k, 0) + n
    over = 0
    for k, n in most.items():
        if out.get(k, 0) > n: over += out[k] - n; out[k] = n
    if over: out[payer] = out.get(payer, 0) + over
    return out


def bills(due, billed, payer, last):
    """What to send now: {business: cents}. due: what each owes so far; billed: what it was sent before. A figure that fell since waits for the next
    bill; only at the end (last) it goes back, as a credit note (a number below nothing)."""
    out = {}
    for k in sorted(set(due) | set(billed)):
        n = due.get(k, 0) - billed.get(k, 0)
        if k != payer and (n > 0 or (n < 0 and last)): out[k] = n
    return out
