"""What one ballot holds (LynkVote, every option on screen, piece 1; catalog/vote.v1.json ballot): several questions under one receipt, how
many may be chosen, and the words, photos and papers beside the names. Pure, so the organiser's and the voter's devices
(ts/src/voteballot.ts) and the cloud (services/vote.py) decide alike; shared cases in contract/vectors/vote-ballot.v1.json."""
import re

from core import vote_crypto as V, vote_written as WN

REG = V.VOTE
B = REG["ballot"]
L = B["longest"]


def _int(x, lo, hi): return isinstance(x, int) and not isinstance(x, bool) and lo <= x <= hi
def _t(x): return " ".join(str(x or "").split())


def kind(method): return REG["methods"][method]["ballot"]


def number_problem(q):
    """Why "at least" and "at most" cannot be, or None. Only a ballot where names are ticked or put in order may have them."""
    n, least, most = len(q["candidates"]) + WN.allowed(q), q.get("least"), q.get("most")
    if least is None and most is None: return None
    if kind(q["method"]) not in B["own_number"]["ballots"]: return "kind"
    if any(x is not None and not _int(x, 1, n) for x in (least, most)): return "number"
    return "number" if (least or 1) > (most or n) else None


def contest(q, cid="main", weight=1):
    """What the ballot's proof holds a voter to: the values each name may have and the sums they may make together."""
    w = WN.allowed(q); n, b, blank = len(q["candidates"]) + w, kind(q["method"]), bool(q.get("blank"))        # each name a voter may write has its own place after the others
    row = lambda values, totals: {"id": cid, "options": n, "values": values, "totals": totals, **({"text": w} if w else {})}
    own = q.get("least") is not None or q.get("most") is not None; lo, hi = q.get("least") or 1, q.get("most") or n; nothing = [0] if blank or not own else []
    if b == "choose": return row([0, weight], [0, weight] if blank else [weight])
    if b == "approve": return row([0, 1], nothing + list(range(lo, hi + 1)))
    if b == "rank":                                                                  # first, second, third: 1 + 2 + 3, so the sum tells how many were put in order
        return row(list(range(n + 1)), nothing + [r * (r + 1) // 2 for r in range(lo, hi + 1)] if own else list(range(n * (n + 1) // 2 + 1)))
    if b == "scores": top = q.get("top") or 5; return row(list(range(top + 1)), list(range(top * n + 1)))
    if b == "points": p = q.get("points") or n; return row(list(range(p + 1)), [p])
    if b in ("grades", "credits"): top = q.get("top") or (5 if b == "grades" else 3); return row(list(range(top + 1)), list(range(top * n + 1)))
    raise ValueError(f"ballot type {b} is built with its method's screens")


def questions(rules):
    """The questions of a vote, the first one from the vote's own rules."""
    first = {k: v for k, v in rules.items() if k not in ("more", "contests")}
    return [{**first, "id": "main"}] + [{**first, "least": None, "most": None, "top": None, "points": None, "costs": None, "budget_total": None, "seats": 1, "blank": False, "majority": "simple", "only": None, "written": 0, **q} for q in rules.get("more") or []]


def _k(x): return _t(x).casefold()
def asked(qs, group):
    """The questions this voter is asked: all of them, or only those for their group."""
    return [q for q in qs if not q.get("only") or _k(group) in {_k(g) for g in q["only"]}]
def only_problem(qs, roll):
    """(how many voters have no question at all, how many questions fewer than five are asked). roll: their groups."""
    if not any(q.get("only") for q in qs): return 0, 0
    counts = [sum(1 for g in roll if asked([q], g)) for q in qs]
    return sum(1 for g in roll if not asked(qs, g)), sum(1 for q, n in zip(qs, counts) if q.get("only") and n < REG["small_group_min"])
def seated(people, seats):
    """The people of a list who are in, from the top of the list as it stood on the ballot."""
    return [_t(x) for x in (people or []) if _t(x)][:max(0, seats)]


COMMENT = {"id": "comment", "options": 0, "values": [0], "totals": [0], "text": WN.C["blocks"]}
def contests(rules):
    """What a ballot holds: its questions, and room for one comment where the organiser asks for it."""
    return [contest(q, q["id"]) for q in questions(rules)] + ([dict(COMMENT)] if rules.get("comment") else [])


def too_few_or_many(q, marked):
    """For the voter's page: "fewer" or "more" than the organiser allows, or None. Nothing marked is a blank vote where that is allowed."""
    if q.get("least") is None and q.get("most") is None: return None
    if not marked and q.get("blank"): return None
    return "fewer" if marked < (q.get("least") or 1) else "more" if marked > (q.get("most") or len(q["candidates"]) + WN.allowed(q)) else None


def show_problems(show, qs):
    """[[question, name or None, part, why]] for the words, photos and papers of a ballot. show: one {title, words, photo, note, order,
    papers: [{name, file}], names: [{about, photo, video, paper}]} for each question."""
    out = []
    if len(show) != len(qs): return [[0, None, "questions", "number"]]
    for i, (x, q) in enumerate(zip(show, qs)):
        if i and not _t(x.get("title")): out.append([i, None, "title", "empty"])
        if len(x.get("papers") or []) > B["most_papers"]: out.append([i, None, "papers", "number"])
        if any(len(_t(p.get("name"))) > L["paper"] or not _t(p.get("name")) for p in x.get("papers") or []): out.append([i, None, "papers", "long"])
        for k in ("title", "words", "note"):
            if len(str(x.get(k) or "").strip()) > L[k]: out.append([i, None, k, "long"])
        if (x.get("order") or "each") not in B["order_ways"]: out.append([i, None, "order", "kind"])
        names = x.get("names") or []
        if len(names) > len(q["candidates"]): out.append([i, None, "names", "number"])
        for n, y in enumerate(names):
            if len(str(y.get("about") or "").strip()) > L["about"]: out.append([i, n, "about", "long"])
            if _t(y.get("video")) and not web_page(y["video"]): out.append([i, n, "video", "address"])
            if len(_t((y.get("paper") or {}).get("name"))) > L["paper"]: out.append([i, n, "paper", "long"])
            if len(y.get("people") or []) > B["most_people"] or any(len(_t(z)) > L["person"] for z in y.get("people") or []): out.append([i, n, "people", "long"])
    return out


def web_page(text):
    from core.checkout_link import web_page as page
    return page(text)


def unequal(show, qs):
    """How many names have less beside them than the others of their question: words, a photo, a video or a paper that others have."""
    out = 0
    for x, q in zip(show, qs):
        names = (x.get("names") or []) + [{}] * (len(q["candidates"]) - len(x.get("names") or []))
        has = [{p for p in B["parts"] if y.get(p)} for y in names]; all_ = set().union(*has) if has else set()
        out += sum(1 for h in has if h != all_)
    return out


def standing(names, way, seed, shuffled):
    """The places of the names on one screen: a different order for each voter, from A to Z, or as the organiser wrote them."""
    if way == "fixed": return list(range(len(names)))
    if way == "alphabet": return sorted(range(len(names)), key=lambda i: (str(names[i]).casefold(), i))
    return shuffled(names, seed)
