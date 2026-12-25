"""What the Partner Hub watches after a partner is connected (catalog/partner-watch.v1.json; build section 12, blueprint 44 G and table
117.16): its papers and their last days, its scorecard, and which partner takes the next request, with a backup when one stops
answering. ts/src/partnerwatch.ts is the same; both are held to contract/vectors/partner-watch.v1.json
(`python3 tools/partner_watch_vectors.py` after a change). Whole numbers only; times are whole minutes, days are whole days since 1970."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = json.load(open(os.path.join(ROOT, "catalog", "partner-watch.v1.json"), encoding="utf-8"))


def may(role, what):
    return role in R["roles"].get(what, [])


# ---- papers: {"ends": day or 0 (no last day), "by": who filed it, "signed": who checked it or ""}
def paper_state(p, day):
    """missing, waiting (nobody checked it yet), ended, ending (inside the first warning) or fine. It still counts on its last day."""
    if not p: return "missing"
    if p["ends"] and p["ends"] < day: return "ended"
    if not p["signed"]: return "waiting"
    return "ending" if p["ends"] and p["ends"] - day <= R["warn_days"][0] else "fine"


def lacking(papers, day):
    """The needed papers that do not count today."""
    return [k for k, r in R["papers"].items() if r["needed"] and paper_state(papers.get(k), day) not in ("ending", "fine")]


def warn(p, day, told):
    """What to tell about one paper today: 0 for "it ended", the days of the warning reached, or None. told: the last thing told (None
    before the first). Days nobody looked are made up for with one message, never several."""
    if not p or not p["ends"]: return None
    left = p["ends"] - day
    now = 0 if left < 0 else min((w for w in R["warn_days"] if left <= w), default=None)
    return None if now is None or (told is not None and now >= told) else now


# ---- scorecard
def between(part, good, total):
    """A share turned into 0 to 100: nothing at zero_bp or below, everything at full_bp or above; rounded down."""
    p, bp = R["score"]["parts"][part], good * 10_000 // total
    return max(0, min(100, (bp - p["zero_bp"]) * 100 // (p["full_bp"] - p["zero_bp"])))


def score(f, papers, day):
    """f: requests, answered, in_time, money_rows, money_right, troubles, promises, promises_kept, sudden_changes: whole numbers of the
    period. A part with too little behind it is None and leaves the total; without enough requests there is no score at all."""
    s, enough = R["score"], f["requests"] >= R["score"]["min"]
    states = [paper_state(papers.get(k), day) for k, r in R["papers"].items() if r["needed"]]
    parts = {"reliability": between("reliability", f["answered"], f["requests"]) if enough else None,
             "speed": between("speed", f["in_time"], f["answered"]) if f["answered"] >= s["min"] else None,
             "accuracy": between("accuracy", f["money_right"], f["money_rows"]) if f["money_rows"] >= s["min"] else None,
             "impact": between("impact", max(0, f["requests"] - f["troubles"]), f["requests"]) if enough else None,
             "compliance": 100 if all(x == "fine" for x in states) else 50 if all(x in ("fine", "ending") for x in states) else 0,
             "contract": between("contract", f["promises_kept"], f["promises"]) if f["promises"] else None,
             "ease": max(0, 100 - f["sudden_changes"] * s["parts"]["ease"]["each"])}
    if not enough: return {"parts": parts, "score": None, "suggest": ""}
    known = [k for k, v in parts.items() if v is not None]
    total = sum(parts[k] * s["parts"][k]["weight"] for k in known) // sum(s["parts"][k]["weight"] for k in known)
    return {"parts": parts, "score": total, "suggest": "keep" if total >= s["suggest"]["keep"] else "improve" if total >= s["suggest"]["improve"] else "replace"}


def best(order, facts):
    """The order from best to worst by price, speed and how many people got to the end. facts: {id: {"price", "speed", "finished_bp"}}; a
    figure nobody has yet (0) earns nothing. Equal ones keep the order people chose."""
    w, fs = R["best"], {i: facts.get(i, {"price": 0, "speed": 0, "finished_bp": 0}) for i in order}
    low = {k: min((f[k] for f in fs.values() if f[k] > 0), default=0) for k in ("price", "speed")}
    def points(i):
        f = fs[i]
        return sum(w[k] * (low[k] * 1000 // f[k] if f[k] > 0 else 0) for k in ("price", "speed")) + w["finished"] * f["finished_bp"] // 10
    return sorted(order, key=lambda i: (-points(i), order.index(i)))


class Routes:
    """Which partner takes the next request for one service in one country. conns: {id: "service|country"}."""
    def __init__(self, conns):
        self.conns, self.on, self.asked, self.state, self.seen, self.facts, self.requests, self.waiting = dict(conns), {}, {}, {}, {}, {}, {}, []

    # ---- the order, approved by two different people
    def propose(self, place, order, how, by):
        if how not in ("order", "best") or not order or len(set(order)) != len(order) or any(self.conns.get(i) != place for i in order): return "order"
        self.asked[place] = {"order": list(order), "how": how, "by": by}
        return ""

    def approve(self, place, by):
        a = self.asked.get(place)
        if not a: return "nothing"
        if a["by"] == by: return "same_person"
        self.on[place] = {"order": a["order"], "how": a["how"]}
        del self.asked[place]
        return ""

    # ---- is it answering?
    def st(self, i):
        return self.state.setdefault(i, {"is": "up", "at": 0, "by": "", "good": 0})

    def answer(self, i, at, how):
        """how: ok, error (it answered that it cannot) or silent. True when this was the moment it was judged down."""
        s, b = self.st(i), R["breaker"]
        if s["is"] != "up":
            s["good"] = s["good"] + 1 if how == "ok" else 0
            return False
        xs = self.seen[i] = [x for x in self.seen.get(i, []) if x[0] > at - b["minutes"]] + [[at, how]]
        bad = sum(1 for x in xs if x[1] != "ok")
        silent = len(xs) >= b["silent"] and all(x[1] == "silent" for x in xs[-b["silent"]:])
        if not silent and (len(xs) < b["min"] or bad * 10_000 < b["bad_bp"] * len(xs)): return False
        self.state[i], self.seen[i] = {"is": "down", "at": at, "by": "", "good": 0}, []
        return True

    def pause(self, i, by, at):
        """A person stops new requests at once; it is looked at again within a day."""
        if self.st(i)["is"] == "paused": return "already"
        self.state[i], self.seen[i] = {"is": "paused", "at": at, "by": by, "good": 0}, []
        return ""

    def back(self, i):
        """A person uses it again, once it answered well a few times in a row."""
        s = self.st(i)
        if s["is"] == "up": return "already"
        if s["good"] < R["breaker"]["good_again"]: return "try_first"
        self.state[i] = {"is": "up", "at": 0, "by": "", "good": 0}
        return ""

    def reviews(self, at):
        """People's stops nobody looked at within a day."""
        return sorted(i for i, s in self.state.items() if s["is"] == "paused" and at - s["at"] > R["pause_review_minutes"])

    # ---- who takes the next one. usable: ids that are live and have every needed paper
    def line(self, place):
        """Only what two people approved; before that, only the first connection, so nothing moves to a partner nobody approved."""
        r = self.on.get(place)
        if not r: return [i for i, p in self.conns.items() if p == place][:1]
        return best(r["order"], self.facts) if r["how"] == "best" else list(r["order"])

    def pick(self, place, usable):
        return next((i for i in self.line(place) if i in usable and self.st(i)["is"] == "up"), None)

    def send(self, request, place, usable):
        """The partner that takes this request, or None while it waits. Asked again, a request keeps the partner that has it."""
        if self.requests.get(request): return self.requests[request]
        i = self.pick(place, usable)
        if i is None:
            if [request, place] not in self.waiting: self.waiting.append([request, place])
            return None
        self.requests[request] = i
        self.waiting = [x for x in self.waiting if x[0] != request]
        return i

    def not_sent(self, request):
        """It never left LynkOmni (nothing reached the partner), so it may go to another. A lost answer is not this."""
        self.requests.pop(request, None)

    def drain(self, usable):
        """Waiting requests go out in the order they came as soon as a partner is back: [[request, id]]."""
        got = [[q, self.send(q, p, usable)] for q, p in list(self.waiting)]
        return [x for x in got if x[1] is not None]

    def needs_backup(self, place, month, usable):
        """A busy service with nobody approved to take over. month: requests of the last 30 days."""
        r = self.on.get(place)
        return month > R["backup_above"] and len([i for i in (r["order"] if r else []) if i in usable]) < 2
