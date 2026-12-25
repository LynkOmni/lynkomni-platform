"""The voter's side of LynkVote: the rules (VOTE UPDATE 68.14, build section 7; catalog/vote.v1.json voter). Pure, so the voter's device
(ts/src/votevoter.ts) and the cloud (services/vote_voter.py) decide alike; shared cases in contract/vectors/vote-voter.v1.json."""
import hashlib, hmac

from core import vote_crypto as V

REG = V.VOTE
RULES = REG["voter"]
SMALL = REG["small_group_min"]


def _hash(*xs): return hashlib.sha256("|".join(xs).encode()).hexdigest()


# ---- what a voter marks ------------------------------------------------------------------------------------------------------------
def look(ballot, options, marks, seats=1, top=None, points=None, blank=False):
    """Looks at the marks before anything is locked: {"values", "stop", "warn"}. marks: for choose the picked options, for approve the
    approved ones, for rank the options in order, otherwise {option: number}."""
    n = range(options); out = lambda values, stop=None, warn=None: {"values": None if stop else values, "stop": stop, "warn": warn}
    if ballot in ("choose", "approve", "rank"):
        if any(isinstance(m, bool) or not isinstance(m, int) or m not in n for m in marks): return out(None, "not_allowed")
        if len(set(marks)) != len(marks): return out(None, "rank_twice" if ballot == "rank" else "not_allowed")
        if not marks: return out([0] * options, None, "blank") if blank or ballot != "choose" else out(None, "too_few")
        if ballot == "choose" and len(marks) > 1: return out(None, "too_many")
        if ballot == "rank": return out([marks.index(i) + 1 if i in marks else 0 for i in n], None, "only_some" if len(marks) < options else None)
        return out([int(i in marks) for i in n])
    vals = [marks.get(i, 0) for i in n]
    if any(isinstance(v, bool) or not isinstance(v, int) or v < 0 for v in vals): return out(None, "not_allowed")
    if ballot == "points":
        have = points or options; used = sum(vals)
        return out(None, "points_over") if used > have else out(None, "points_left") if used < have else out(vals)
    most = top or (3 if ballot == "credits" else 5)
    if max(vals) > most: return out(None, "not_allowed")
    given = sum(i in marks for i in n)
    return out(vals, None, "blank" if not given else "only_some" if ballot != "credits" and given < options else None)


def order(candidates, seed):
    """A fair order for one screen: the seed is made on the voter's device, so no candidate is always first."""
    return sorted(range(len(candidates)), key=lambda i: _hash("order", seed, str(candidates[i])))


def window(opens_at, closes_at, now, early_from=None, early_groups=(), group=None):
    """Whether this voter may vote now: soon, early, open or closed."""
    if closes_at is not None and now >= closes_at: return "closed"
    if opens_at is None or now >= opens_at: return "open"
    return "early" if early_from is not None and now >= early_from and (not early_groups or group in early_groups) else "soon"


# ---- the second device -------------------------------------------------------------------------------------------------------------
def locked_with(seed, h, vote_id, contests, choices):
    """Locks a ballot whose every random number comes from one seed made on the voter's device, so a second device can open a test."""
    return V.lock_ballot(h, vote_id, contests, choices, V.seeded_rng(seed))


def read_test(seed, h, vote_id, contests, ballot):
    """The second device: works out every random number again from the seed and reads what was really locked. None when the ballot was
    not locked with this seed or holds a value outside the rules."""
    rng, out = V.seeded_rng(seed), []
    if len(ballot) != len(contests): return None
    for con, c in zip(contests, ballot):
        rs = [rng() for _ in range(con["options"])]; vals = []
        if c["contest"] != con["id"] or len(c["cts"]) != con["options"]: return None
        for r, (a, b) in zip(rs, c["cts"]):
            v = next((v for v in con["values"] if V.encrypt(h, v, r) == [a, b]), None)
            if v is None: return None
            vals.append(v)
        for _ in range(con["options"] * (2 * len(con["values"]) - 1) + 2 * len(con["totals"]) - 1): rng()       # the numbers the proofs used
        out.append(vals)
    return out


def ballot_print(ballot):
    """One fingerprint of a locked ballot, whoever sends it: a tested ballot is known again and never cast."""
    return _hash("ballot", *[format(x, "x") for c in ballot for ct in c["cts"] for x in ct])


# ---- code sheets -------------------------------------------------------------------------------------------------------------------
def tidy_code(typed): return "".join(ch for ch in str(typed or "").upper() if ch in RULES["sheet"]["alphabet"])
def sheet_print(vote_id, sheet, code): return _hash("sheet", vote_id, sheet, tidy_code(code))
def _check_number(vote_id, sheet, code):
    d = RULES["sheet"]["confirm_digits"]; return int(hmac.new(tidy_code(code).encode(), f"check|{vote_id}|{sheet}".encode(), hashlib.sha256).hexdigest()[:12], 16) % 10 ** d
def seal_number(vote_id, sheet, code, number):
    """The check number hidden under its own code: whoever has only the fingerprint cannot read it before the voter types the code."""
    d = RULES["sheet"]["confirm_digits"]; return f"{(number + _check_number(vote_id, sheet, code)) % 10 ** d:0{d}d}"
def open_number(vote_id, sheet, code, sealed):
    d = RULES["sheet"]["confirm_digits"]; return f"{(int(sealed) - _check_number(vote_id, sheet, code)) % 10 ** d:0{d}d}"


def make_sheet(h, vote_id, contest, sheet, rng):
    """One voter's sheet, made on the organiser's own printer with no internet: the paper, and what the cloud gets (no choice in it)."""
    al, paper, rows = RULES["sheet"]["alphabet"], [], []
    if contest["values"][0] != 0 or len(contest["totals"]) > 2 or max(contest["totals"]) != contest["values"][-1]: raise ValueError("code sheets are for ballots with one choice")
    for i in range(contest["options"]):
        code = "".join(al[rng() % len(al)] for _ in range(RULES["sheet"]["code_length"])); number = rng() % 10 ** RULES["sheet"]["confirm_digits"]
        vals = [contest["values"][-1] if k == i else 0 for k in range(contest["options"])]
        ballot = V.public_ballot(V.lock_ballot(h, vote_id, [contest], [vals], rng))
        paper.append({"option": i, "code": f"{code[:4]}-{code[4:]}", "check": f"{number:0{RULES['sheet']['confirm_digits']}d}"})
        rows.append({"print": sheet_print(vote_id, sheet, code), "ballot": ballot, "sealed": seal_number(vote_id, sheet, code, number)})
    return {"sheet": sheet, "paper": paper, "rows": sorted(rows, key=lambda r: r["print"])}                    # sorted, so the order says nothing


# ---- groups, sides and shares -------------------------------------------------------------------------------------------------------
def groups_shown(counts, least=SMALL):
    """Counts by group: one below the smallest size is hidden, and when only one is hidden the next smallest hides with it, so the total
    never gives it away. Returns ({group: count}, how many groups are hidden)."""
    hide = {g for g, n in counts.items() if 0 < n < least}
    if len(hide) == 1 and len(counts) > 1:
        rest = sorted((n, g) for g, n in counts.items() if g not in hide and n > 0)
        if rest: hide.add(rest[0][1])
    return {g: n for g, n in counts.items() if g not in hide}, len(hide)


def equal_space(sides, seed, most=5):
    """As many arguments of one side as of the other, in an order nobody chose. sides: {"for": [id], "against": [id]}."""
    n = min([most, *(len(v) for v in sides.values())])
    return {k: sorted(v, key=lambda i: _hash("talk", str(seed), str(i)))[:n] for k, v in sides.items()}


def share_bp(count, total): return 0 if not total else (count * 10000 * 2 + total) // (2 * total)


def helper(topic):
    """LynkAssist's words for a voter's question (catalog/vote.v1.json voter.helper): a word name each, never a choice."""
    t = next((x for x in RULES["helper"]["topics"] if x["id"] == topic), None)
    if t is None: raise KeyError(topic)
    return {"topic": topic, "question": t["q"], "answer": t["a"]}
