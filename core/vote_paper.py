"""Paper ballots counted together with the online ones (LynkVote, build section 13; rules in catalog/vote.v1.json paper). The scanning table
(ts/src/votepaper.ts) and the cloud (services/vote_paper.py) decide alike; shared cases in contract/vectors/vote-paper.v1.json."""
import hashlib, re

from core import vote_voter as R
from core.vote_crypto import VOTE

RULES = VOTE["paper"]


def read(ballot, options, marks, sure, seats=1, top=None, points=None, blank=False):
    """What the scanner may do with one paper by itself: {"state": counts | blank | person, "values"}. Anything it is not sure of, or that the
    rules do not allow, goes to people; it never sets a paper aside alone."""
    if isinstance(sure, bool) or not isinstance(sure, int) or not RULES["sure"] <= sure <= 100: return {"state": "person", "values": None}
    x = R.look(ballot, options, marks, seats, top, points, True if ballot == "choose" else blank)
    if x["stop"] or x["warn"] == "points_left": return {"state": "person", "values": None}
    if not any(x["values"]): return {"state": "blank" if blank else "person", "values": x["values"] if blank else None}
    return {"state": "counts", "values": x["values"]}


def settle(says):
    """People decide on a paper: two who agree, or a third who agrees with one of them; a paper no two read alike is
    set aside as not clear. says: [{"who", "values" or None, "aside" or None}].
    Returns {"done", "need", "values", "aside"}."""
    if len({x["who"] for x in says}) != len(says): return {"done": False, "need": "someone_else", "values": None, "aside": None}
    for i, a in enumerate(says):
        for b in says[i + 1:]:
            if a["values"] == b["values"] and a["aside"] == b["aside"]: return {"done": True, "need": None, "values": a["values"], "aside": a["aside"]}
    return {"done": False, "need": "second" if len(says) < 2 else "third", "values": None, "aside": None} if len(says) < 3 else {"done": True, "need": None, "values": None, "aside": "unclear"}


def figures(given, back, counted, aside):
    """Where every paper is: given out = counted + set aside + came back unused + missing. A minus means more papers than were given."""
    return {"given": given, "back": back, "counted": counted, "aside": aside, "missing": given - back - counted - aside}


def draw(seed, papers, least=RULES["audit_least"], bp=RULES["audit_bp"]):
    """The papers to read by hand: a share of them, never fewer than least, in the order the public number gives. The same number always draws
    the same papers, so anyone can work it out again."""
    n = min(len(papers), max(least, -(-len(papers) * bp // 10000)))
    return sorted(sorted(papers, key=lambda x: hashlib.sha256(f"{seed}|{x}".encode()).hexdigest())[:n])


def public_number(text):
    """The number thrown in public: digits only, long enough that nobody could have planned it."""
    d = re.sub(r"[\s.-]", "", str(text or "")); return d if d.isascii() and d.isdigit() and len(d) >= RULES["draw_least"] else None
