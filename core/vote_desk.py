"""The organiser's side of LynkVote: what is looked at before a vote opens (VOTE UPDATE 68.14, build section 14; catalog/vote.v1.json
desk). Pure, so the organiser's screen (ts/src/votedesk.ts) and the cloud (services/vote_desk.py) say the same; shared cases in
contract/vectors/vote-desk.v1.json."""
from core import vote_crypto as V

REG = V.VOTE
DESK = REG["desk"]
SMALL = REG["small_group_min"]


def _same(names):
    """How many of these are written the same as an earlier one (spaces and capitals do not count)."""
    seen, n = set(), 0
    for x in names:
        k = " ".join(str(x or "").lower().split())
        if not k: continue
        n += k in seen; seen.add(k)
    return n
def _key(x): return " ".join(str(x or "").lower().split())


def look(vote, roll, bylaws, now, plan_most=None):
    """vote: choices, ballot, quorum_bp, majority, opens, closes (seconds), ways, trustees (names), threshold, maker and giver of voting
    sheets, tested. roll: ref, contact, group, weight. bylaws: quorum_bp, majority, notice_days, or None. Returns [{what, n}], errors
    first, in the register's order."""
    out, ch, tr, order = {}, vote["choices"], [_key(x) for x in vote["trustees"] if _key(x)], DESK["majority_order"]
    say = lambda what, n=0: out.__setitem__(what, n)
    named = [x for x in ch if _key(x)]
    if len(named) < 2: say("few_choices", len(named))
    if _same(named): say("same_choice", _same(named))
    for q in vote.get("more") or []:                                                                    # each further question is looked at like the first
        mine = [x for x in q["choices"] if _key(x)]
        if len(mine) < 2: say("few_choices", len(mine))
        if _same(mine): say("same_choice", out.get("same_choice", 0) + _same(mine))
    if vote.get("numbers_wrong"): say("number_wrong", vote["numbers_wrong"])
    held = sum(1 for x in roll if (x.get("weight") or 1) > 1)
    if held and vote.get("not_choose"): say("weight_choose", held)            # people with several votes mark one choice
    if vote.get("unequal"): say("unequal_words", vote["unequal"])
    if vote["closes"] <= vote["opens"]: say("closes_first")
    elif vote["closes"] - vote["opens"] < DESK["short_window_hours"] * 3600: say("short_window", (vote["closes"] - vote["opens"]) // 3600)
    if vote["closes"] <= now and "closes_first" not in out: say("opened_late")
    if not roll: say("empty_roll")
    alone, few = vote.get("only") or (0, 0)                                                              # questions that are only for some groups
    if alone: say("no_question", alone)
    if few: say("few_asked", few)
    same_ref = _same([x["ref"] for x in roll])
    if same_ref: say("same_ref", same_ref)
    if len(tr) < REG["trustees"]["min"]: say("few_trustees", REG["trustees"]["min"] - len(tr))
    if _same(tr): say("same_trustee", _same(tr))
    if not len(tr) // 2 < vote["threshold"] <= len(tr): say("threshold", len(tr) // 2 + 1)
    both = len(set(tr) & {_key(x) for x in [*ch, *(c for q in vote.get("more") or [] for c in q["choices"])]})
    if both: say("candidate_trustee", both)
    phone = any(w in REG["voter"]["phone"]["ways"] for w in vote["ways"])
    if phone and _key(vote.get("maker")) and _key(vote.get("maker")) == _key(vote.get("giver")): say("same_giver")
    if phone and (vote.get("more") or vote.get("written") or vote["ballot"] not in REG["voter"]["phone"]["methods"]): say("phone_one_choice")
    if plan_most is not None and len(roll) > plan_most: say("over_plan", len(roll) - plan_most)
    if bylaws:
        days = max(0, vote["opens"] - now) // 86400
        if days < bylaws["notice_days"]: say("short_notice", bylaws["notice_days"])
        if (vote["quorum_bp"] or 0) < bylaws["quorum_bp"]: say("low_quorum", bylaws["quorum_bp"])
        if order.index(vote["majority"]) < order.index(bylaws["majority"]): say("weak_majority", order.index(bylaws["majority"]))
    none = sum(1 for x in roll if not _key(x.get("contact")))
    if none: say("no_contact", none)
    if _same([x.get("contact") for x in roll]): say("same_contact", _same([x.get("contact") for x in roll]))
    groups, weights = {}, {}
    for x in roll:
        if x.get("group"): groups[x["group"]] = groups.get(x["group"], 0) + 1
        w = x.get("weight") or 1; weights[w] = weights.get(w, 0) + 1
    small = sum(1 for n in groups.values() if n < SMALL)
    if small: say("small_group", small)
    alone = sum(1 for n in weights.values() if n == 1)
    if len(weights) > 1 and alone: say("share_shows", alone)
    if not vote.get("tested"): say("not_tested")
    return [{"what": w, "n": out[w]} for w in DESK["errors"] + DESK["warnings"] if w in out]


def stops(found): return [x for x in found if x["what"] in DESK["errors"]]


def test_choices(options): return [0, *range(options)]                                    # the test's ballots: one more for the first choice
def test_right(totals): return len(totals) > 1 and totals[0] == 2 and all(n == 1 for n in totals[1:])


def later(closes, new, reason, asked_by, agreed_by):
    """Closing later than announced. Returns why not, or None."""
    if new <= closes: return "earlier"
    if len(str(reason or "").strip()) < 3: return "reason"
    return "two_people" if not agreed_by or _key(asked_by) == _key(agreed_by) else None
