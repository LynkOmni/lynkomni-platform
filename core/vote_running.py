"""Running a vote (LynkVote, every option on screen, piece 3; catalog/vote.v1.json running): own words and days for messages, who gets them,
voters corrected after the start, a name that steps back, the vote's own book, and who may do what. Pure, so the organiser's device
(ts/src/voterunning.ts) and the cloud (services/vote_running.py) decide alike; shared cases in contract/vectors/vote-running.v1.json."""
import hashlib, re

from core import vote_crypto as V
from core.vote_voter import groups_shown

N = V.VOTE["running"]
DAY = 86400
ADDRESS = re.compile(r"://|\bwww\.|[^\s@.]\.[a-z]{2,}/|@[^\s@]+\.[a-z]{2,}|[a-z0-9-]\.(?:com|org|net|info|io|app|link|ly|me|co|xyz|online|site|page|web)\b", re.I)


def _t(x): return " ".join(str(x or "").split())
def key(x): return _t(x).casefold()
def may(right, what): return what in N["rights"].get(right, [])


# ---- messages ------------------------------------------------------------------------------------------------------------------------
def words_problem(subject, words):
    """Why own words cannot go like this, or None. Empty words mean: ours, in each voter's language."""
    M, s, w = N["messages"], _t(subject), str(words or "").strip()
    if not s and not w: return None
    if not s or len(s) > M["subject_most"]: return "subject"
    if not M["words"]["least"] <= len(w) <= M["words"]["most"]: return "words"
    if ADDRESS.search(s) or ADDRESS.search(w): return "address"
    return "field" if any(f not in M["fields"] for f in re.findall(r"\{([^{}]*)\}", s + " " + w)) else None


def fill(words, values):
    """Own words with the voter's own name, the vote's title and its end in their places."""
    return re.sub(r"\{(name|vote|ends)\}", lambda m: str(values.get(m.group(1), "")), str(words or ""))


def day_problem(kind, at, now, opens, closes, others=()):
    """Why this message cannot go at this time. others: when the other reminders of the vote go or went."""
    M = N["messages"]
    if kind not in M["kinds"]: return "kind"
    if kind == "results": return None                                  # goes by itself when the results are shown
    if at < now or not (at < closes and (kind == "invitation" or at > opens)): return "dates"
    if kind != "reminder": return None
    if len(others) >= M["most_reminders"]: return "most"
    return "too_close" if any(abs(at - x) < M["gap_hours"] * 3600 for x in others) else None


def to_whom(kind, to, group, people):
    """people: [{ref, group, voted, contact, failed}]. Returns {"send": [refs], "no_address": n}: never by what somebody voted."""
    want = [x for x in people if (to != "group" or key(x.get("group")) == key(group)) and not (kind == "reminder" and x.get("voted"))]
    good = [x for x in want if _t(x.get("contact")) and not x.get("failed")]
    return {"send": [x["ref"] for x in good], "no_address": len(want) - len(good)}


# ---- the days ------------------------------------------------------------------------------------------------------------------------
def day_of(opens, now): return max(0, int(now - opens) // DAY) + 1
def days_shown(days):
    """How many voted on each day of the vote; a day with fewer than five is not shown, nor the one that would give it away."""
    shown, hidden = groups_shown({str(k): n for k, n in days.items()}); return {"days": sorted([int(k), n] for k, n in shown.items() if n), "hidden": hidden}


# ---- the voter list after the start --------------------------------------------------------------------------------------------------
def reason_problem(reason): return None if N["changes"]["reason"]["least"] <= len(_t(reason)) <= N["changes"]["reason"]["most"] else "reason"
def change_problem(c, refs):
    """Why this change of the list cannot be asked for. c: {kind, ref, name, contact, reason}."""
    if c.get("kind") not in N["changes"]["kinds"]: return "kind"
    if not key(c.get("ref")): return "ref"
    on = key(c["ref"]) in {key(r) for r in refs}
    if on == (c["kind"] == "add"): return "same_ref" if on else "not_on_roll"
    if c["kind"] != "contact" and not key(c.get("name")): return "name"
    if c["kind"] == "contact" and not key(c.get("contact")): return "contact"
    return reason_problem(c.get("reason"))
def agree_problem(asked_by, agreed_by): return "two_people" if not key(agreed_by) or key(asked_by) == key(agreed_by) else None


# ---- a name that steps back ----------------------------------------------------------------------------------------------------------
def gone_problem(method, candidates, gone, name, reason):
    if method in N["steps_back"]["never"]: return "no_people"
    if name not in candidates or name in gone: return "state"
    return "last_name" if len(candidates) - len(gone) < 2 else reason_problem(reason)


def leave_out(candidates, mode, rank, values, gone):
    """The names and the opened values without those who stepped back, and what those had been given: ([names], [values], {name: votes}).
    In an order the next name moves up; an order that was wrong stays wrong."""
    keep = [i for i, c in enumerate(candidates) if c not in gone]; names = [candidates[i] for i in keep]
    if len(keep) == len(candidates): return names, list(values), {}
    if mode == "totals": return names, [values[i] for i in keep], {c: values[i] for i, c in enumerate(candidates) if c in gone}
    w, out, had = len(candidates), [], {c: 0 for c in candidates if c in gone}
    for at in range(0, len(values), w):
        row = list(values[at:at + w])
        order = sorted(x for x in row if x); right = not rank or order == list(range(1, len(order) + 1))
        for i, c in enumerate(candidates):
            if c in had and right: had[c] += int(row[i] == 1) if rank else row[i]
        if rank:
            if not right: row = [2 if n == keep[0] else 0 for n in range(w)]
            else: row = [x and x - sum(1 for i, y in enumerate(row) if i not in keep and 0 < y < x) for x in row]
        out += [row[i] for i in keep]
    return names, out, had


# ---- the book ------------------------------------------------------------------------------------------------------------------------
def line_print(before, n, at, by, kind, words):
    return hashlib.sha256("\n".join([before, str(n), str(int(at)), _t(by), kind, _t(words)]).encode()).hexdigest()
def book_wrong(lines):
    """The number of the first line that does not fit the one before it, or 0. lines: [{n, at, by, kind, words, print}]."""
    before = ""
    for i, x in enumerate(lines, 1):
        if x["n"] != i or x["print"] != line_print(before, i, x["at"], x["by"], x["kind"], x["words"]): return i
        before = x["print"]
    return 0


# ---- results and old votes -----------------------------------------------------------------------------------------------------------
def show_problem(state, shown, on, reason):
    if state != "certified": return "confirm_first"
    if on == shown: return "state"
    return None if on else reason_problem(reason)
def people_problem(name, right, have):
    if right not in N["extra"]: return "kind"
    if not key(name): return "name"
    return "twice" if key(name) in {key(x) for x in have} else "most" if len(have) >= N["most_people"] else None
