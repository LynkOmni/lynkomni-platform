"""LynkCheck's rounds that confirm everyone on a list (CHECK UPDATE, blueprint 117.18 rows 71 to 73 and 99; section 9; catalog/checks.v1.json
confirm): the rules alone. A person is a number of the round; the organisation alone knows who the number is."""
import hashlib
from bisect import bisect_right
from itertools import accumulate

from core import checks as CK

R = CK.REGISTER["confirm"]
STATES = {x: i for i, x in enumerate(R["states"])}          # one byte for each person
DONE = tuple(STATES[x] for x in R["ways"])


def _num(key, what, n): return int.from_bytes(hashlib.blake2b(f"{what}{n}".encode(), key=key, digest_size=8).digest(), "big")


def code(key, n):
    """The code in the letter of person n. It is worked out from the round's key, so no list of codes is ever kept."""
    d = R["code_digits"]; return f"{_num(key, 'c', n) % 10 ** d:0{d}d}"


def line_mark(key, phone):
    """A phone number as 8 bytes that say nothing: enough to know the same phone again inside this round."""
    return _num(key, "p", "".join(c for c in str(phone) if c.isdigit()))


def in_person(key, n, share_bp):
    """Whether person n is one of the share asked to come in person, so a phone alone is never enough for a whole list. Always the same answer."""
    return _num(key, "s", n) % 10_000 < share_bp


def round_problem(x):
    """What is wrong with a round, or None. {people, areas: [[name, count]], ways, open_days, share_bp}"""
    if not isinstance(x.get("people"), int) or not 1 <= x["people"] <= R["most_people"]: return "people"
    a = x.get("areas") or []
    if any(not str(n).strip() or not isinstance(c, int) or c < 1 for n, c in a) or len({n for n, _ in a}) != len(a) or sum(c for _, c in a) != x["people"]: return "areas"
    if not x.get("ways") or set(x["ways"]) - set(R["ways"]): return "ways"
    if set(x["ways"]) == {"phone"} and x.get("share_bp"): return "in_person"           # those asked to come need a place to come to
    if not isinstance(x.get("open_days"), int) or not R["open_days"]["least"] <= x["open_days"] <= R["open_days"]["most"]: return "open_days"
    s, lim = x.get("share_bp"), R["in_person_share_bp"]
    return None if isinstance(s, int) and lim["least"] <= s <= lim["most"] else "share"


class Areas:
    """Which area a number belongs to, from the counts alone."""
    def __init__(s, areas): s.names, s.ends = [n for n, _ in areas], list(accumulate(c for _, c in areas))
    def of(s, n): return s.names[bisect_right(s.ends, n - 1)]
    def span(s, name): i = s.names.index(name); return (s.ends[i - 1] if i else 0) + 1, s.ends[i]


def counts(state):
    return {k: state.count(i) for k, i in STATES.items()}


def by_area(state, areas):
    """Counts for each area. A count that would point at a few people is left out, and with it the next smallest, so it cannot be worked out."""
    least, out = R["smallest_group"], {}
    for name in areas.names:
        a, b = areas.span(name); part = state[a - 1:b]; c = counts(part); done = sum(c[w] for w in R["ways"])
        out[name] = {"people": b - a + 1, "confirmed": done, "open": b - a + 1 - done}
    small = sorted((x["people"], n) for n, x in out.items())
    hide = [n for p, n in small if p < least]
    if len(hide) == 1 and len(small) > 1: hide = [n for _, n in small[:2]]
    return {"areas": {n: x for n, x in out.items() if n not in hide}, "hidden": len(hide)}


def vouch_problem(row, voucher, year_used, share, own, others):
    """Why this voucher cannot vouch for this person, or None. row: vouchers so far; own: the voucher's own number; others: numbers of those who vouched for them."""
    if voucher["state"] != "trusted": return "not_trusted"
    if voucher["id"] in row: return "twice"
    if own is not None and own == voucher.get("person"): return "yourself"
    if own in others: return "each_other"
    return "limit" if year_used >= share else None
