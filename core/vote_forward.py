"""Putting people forward before a vote (LynkVote, every option on screen, piece 2; catalog/vote.v1.json forward): who may put whom forward,
the person's own yes, the organiser's look, and the names that become the ballot. Pure, so the organiser's and the voters' devices
(ts/src/voteforward.ts) and the cloud (services/vote_forward.py) decide alike; shared cases in contract/vectors/vote-forward.v1.json."""
from core import vote_ballot as BL, vote_crypto as V

F = V.VOTE["forward"]


def _t(x): return " ".join(str(x or "").split())
def key(x): return _t(x).casefold()


def settings_problem(s, questions, opens_at):
    """Why names cannot be collected like this, or None. s: {starts, ends, answer_by, asks_for: [question ids], each, needs, own, asks}."""
    if not s.get("asks_for") or any(q not in questions for q in s["asks_for"]): return "questions"
    if not s["starts"] < s["ends"] <= s["answer_by"] < opens_at: return "dates"
    for k in ("each", "needs"):
        if isinstance(s.get(k), bool) or not isinstance(s.get(k), int) or not F[k]["least"] <= s[k] <= F[k]["most"]: return k
    return "asks" if any(a not in F["asks"] for a in s.get("asks") or []) else None


def find(roll, name, ref=""):
    """The reference of the one person meant, or None. roll: [(reference, name)]. A number wins; a name alone must belong to one person only."""
    if _t(ref):
        hit = [r for r, _ in roll if key(r) == key(ref)]; return hit[0] if len(hit) == 1 else None
    hit = [r for r, n in roll if _t(name) and key(n) == key(name)]; return hit[0] if len(hit) == 1 else None


def when(s, now): return "early" if now < s["starts"] else "open" if now < s["ends"] else "answers" if now < s["answer_by"] else "over"


def state(x, needs, over):
    """Where one name stands. x: {supporters, said: None|"yes"|"no", back, kept: None|"listed"|"refused"}."""
    if x.get("back"): return "withdrawn"
    if x.get("kept"): return x["kept"]
    if x.get("said") == "no": return "no"
    if x.get("said") == "yes": return "yes"
    if x["supporters"] < needs: return "silent" if over else "gathering"
    return "silent" if over else "asked"


def put_problem(s, now, question, own, mine, same):
    """Why a voter cannot put this name forward. mine: how many they put forward for this question already; same: this name is one of them;
    own: it is the voter themself."""
    if when(s, now) != "open": return when(s, now)
    if question not in s["asks_for"]: return "questions"
    if own and not s.get("own"): return "own"
    if same: return "twice"
    return "most" if mine >= s["each"] else None


def answer_problem(s, now, st, yes, shown):
    """Why the person's answer is not taken. A yes may still become a no, and a listed person may step back, until the ballot is made."""
    if when(s, now) == "over" and yes: return "over"
    if st not in ("asked", "yes", "no", "listed"): return "state"
    if yes and st == "listed": return "state"
    return None if not yes else shown_problem(shown)


def shown_problem(shown):
    bad = BL.show_problems([{"names": [shown]}], [{"candidates": ["x"]}]) if shown else []
    return f"{bad[0][2]}_{bad[0][3]}" if bad else None


def decide_problem(st, ok, reason):
    if st not in ("yes", "listed", "refused"): return "state"
    n = len(_t(reason)); return None if ok or F["reason"]["least"] <= n <= F["reason"]["most"] else "reason"


def ballot(listed):
    """The names of one question from A to Z with what stands beside each: [{name, about, photo, video, paper}]. Two people of one name
    get their number beside it, so a voter can tell them apart."""
    names = [key(x["name"]) for x in listed]; out = [{**{k: x.get(k) for k in F["asks"] if x.get(k)}, "name": f"{_t(x['name'])} ({x['ref']})" if names.count(key(x["name"])) > 1 else _t(x["name"])} for x in listed]
    return sorted(out, key=lambda x: (key(x["name"]), x["name"]))


def ready(listed, seats):
    """What the organiser is told before the names become the ballot: "too_few" (fewer than two: nothing to choose), "as_many" (not more
    people than seats: everybody would be elected) or None."""
    return "too_few" if len(listed) < 2 else "as_many" if len(listed) <= seats else None
