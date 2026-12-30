"""Voting in a room, on paper and in a meeting, and the organisation's own page (LynkVote, every option on screen, piece 5;
catalog/vote.v1.json room). Pure, so the tablet, the organiser's pages (ts/src/voteroom.ts) and the cloud (services/vote_room.py) decide
alike; shared cases in contract/vectors/vote-room.v1.json."""
from core import vote_ballot as BL, vote_crypto as V

R = V.VOTE["room"]
ALPHABET = V.VOTE["voter"]["sheet"]["alphabet"]


def _k(x): return " ".join(str(x or "").split()).casefold()
def tidy_code(typed): return "".join(ch for ch in str(typed or "").upper() if ch in ALPHABET)
def new_code(rng, length=None): return "".join(ALPHABET[rng() % len(ALPHABET)] for _ in range(length or R["code"]["length"]))
def show_code(code): return f"{code[:len(code) // 2]} {code[len(code) // 2:]}"


# ---- the room ------------------------------------------------------------------------------------------------------------------------------
def room_problem(state, ways, when):
    """Why nobody can be let in now: "off", "state", "soon" or "closed"."""
    if R["way"]["room"] not in ways: return "off"
    if state != "open": return "state"
    return when if when in ("soon", "closed") else None


def let_in_problem(used, again):
    """used: False, True, "proxy" or "paper". A vote somebody else cast for this person is replaced by their own."""
    if used == "paper": return "paper"
    return "voted" if used is True and not again else None


def wait_left(wrong, last, now):
    """How long this tablet waits after too many wrong codes; the waits never lock a voter out."""
    n = wrong // R["code"]["wrong"]
    return 0 if not n or wrong % R["code"]["wrong"] else max(0, int(last) + R["code"]["wait_seconds"] * min(n, 10) - int(now))


# ---- paper -----------------------------------------------------------------------------------------------------------------------------------
def paper_problem(rules):
    """Why a vote cannot be on paper: the size of a vote, or which questions a ballot holds, could tell who filled it in."""
    if rules.get("weights") or rules["method"] == "weighted": return "weights"
    return "only" if any(q.get("only") for q in BL.questions(rules)) else None


def to_paper_problem(used, state, again):
    if state not in ("roll_ready", "open"): return "state"
    if used == "paper": return "asked"
    return "voted" if used is True else None                                                    # the online vote stands; it is on the public list already


def ballot_problem(qs, answers):
    """Why a typed paper ballot cannot be: "questions", or None. answers: one list of numbers for each question."""
    if len(answers) != len(qs): return "questions"
    for q, vals in zip(qs, answers):
        con = BL.contest(q, q["id"])
        if len(vals) != con["options"] or any(isinstance(v, bool) or not isinstance(v, int) or v not in con["values"] for v in vals) or sum(vals) not in con["totals"]: return "marks"
        if BL.kind(q["method"]) == "rank" and sorted(v for v in vals if v) != list(range(1, sum(1 for v in vals if v) + 1)): return "marks"
        if BL.kind(q["method"]) == "credits" and sum(v * v for v in vals) > (q.get("top") or 3) ** 2: return "marks"
    return None


def pile_problem(asked, joined, typed):
    """Why a pile cannot join: "empty", "long" or "many" (more paper than people who asked for it). joined counts the spoilt ones too."""
    if typed < 1: return "empty"
    if typed > R["paper"]["most_in_pile"]: return "long"
    return "many" if joined + typed > asked else None


def pile_differs(a, b):
    """The numbers of the ballots, from 1, that two people typed differently. A ballot is None (spoilt) or {"answers", "names", "comment"}."""
    same = lambda x, y: x is y is None or (x is not None and y is not None and x["answers"] == y["answers"] and [[_k(n) for n in q] for q in x.get("names") or []] == [[_k(n) for n in q] for q in y.get("names") or []] and _k(x.get("comment")) == _k(y.get("comment")))
    return [i + 1 for i in range(max(len(a), len(b))) if i >= len(a) or i >= len(b) or not same(a[i], b[i])]


# ---- a meeting and the organisation's own page ------------------------------------------------------------------------------------------------
def meeting_problem(minutes):
    m = R["meeting"]["minutes"]
    return None if isinstance(minutes, int) and not isinstance(minutes, bool) and m["least"] <= minutes <= m["most"] else "minutes"


def home_rows(votes, now):
    """The votes on the organisation's own page, open ones first, then coming, then results, each group by its day.
    votes: [{"id", "title", "state", "opens", "closes", "listed", "shown"}]."""
    out = []
    for v in votes:
        if not v.get("listed"): continue
        if v["state"] == "open" and v["opens"] <= now < v["closes"]: out.append((0, v["closes"], v["id"], "open"))
        elif v["state"] in ("set_up", "ready", "open") and now < v["opens"]: out.append((1, v["opens"], v["id"], "soon"))
        elif v["state"] == "certified" and v.get("shown"): out.append((2, -v["closes"], v["id"], "results"))
    return [[i, w] for _, _, i, w in sorted(out)]
