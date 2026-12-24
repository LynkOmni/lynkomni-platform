"""LynkAssist's quality desk (catalog/assist-quality.v1.json; build section 12, table 75.9): the sample people read, the scores for each
service and language, and the safety switches. The bars themselves are catalog/assist-trust.v1.json quality (core/assist_trust.py).
ts/src/assistquality.ts is the same; both are held to contract/vectors/assist-quality.v1.json (`python3 tools/assist_quality_vectors.py`)."""
import hashlib, json, os

from core import assist_trust as AT

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Q = json.load(open(os.path.join(ROOT, "catalog", "assist-quality.v1.json"), encoding="utf-8"))


def _bp(part, whole, up):
    """Basis points. A good figure is rounded down and a bad one up, so neither looks better than it is."""
    return part * 10_000 // whole if up else -(-part * 10_000 // whole)


def scores(x):
    """One service's or language's totals: answers, solved, handed, said (reports), read, wrong (among the ones read), rated, happy.
    A figure with too few behind it is left out."""
    out = {}
    if x["answers"] >= Q["min_answers"]:
        out["solved_alone"] = _bp(x["solved"], x["answers"], True)
        out["hand_overs"] = _bp(x["handed"], x["answers"], False)
        out["that_is_wrong"] = _bp(x["said"], x["answers"], False)
    if x["read"] >= Q["min_read"]:
        out["wrong"] = _bp(x["wrong"], x["read"], False)
    if x["rated"] >= Q["min_rated"]:
        out["satisfaction"] = _bp(x["happy"], x["rated"], True)
    return out


def card(row):
    """{"id", "now", "before"} as totals: the scores of both, which got worse, and the state (few, fine or worse)."""
    now, before = scores(row["now"]), scores(row["before"])
    g = AT.gate(before, now)
    return {"id": row["id"], "now": now, "before": before, "worse": g["worse"], "state": "few" if not now else "fine" if g["pass"] else "worse"}


def release(rows):
    """May a new version go out? Not while any service or language is worse."""
    worse = [c["id"] for c in (card(r) for r in rows) if c["state"] == "worse"]
    return {"go": not worse, "worse": worse}


def language_ok(x):
    """A language's bar needs enough answers, enough solved alone and few wrong ones among those read."""
    s = scores(x)
    return "solved_alone" in s and "wrong" in s and AT.language_ready(x["answers"], s["solved_alone"], s["wrong"])


def skill(x):
    """A service's skills: {"runs", "accepted", "wrong"}. They suggest until they have proved themselves."""
    return AT.skill_level(x["runs"], _bp(x["accepted"], x["runs"], True) if x["runs"] else 0, _bp(x["wrong"], x["runs"], False) if x["runs"] else 0)


def pick(week, ids):
    """The answers of one service and language that people read this week: by chance, the same on every run, at least `least` where there
    are as many and never more than `most`."""
    s = Q["sample"]
    n = min(max(-(-len(ids) * s["share_bp"] // 10_000), s["least"]), s["most"], len(ids))
    return sorted(ids, key=lambda i: hashlib.sha256(f"{week}|{i}".encode()).hexdigest())[:n]


def may(role, what):
    return role in Q["roles"].get(what, [])


class Switches:
    """The safety switches: off in one step by one person, on again only by someone else who may."""
    def __init__(self, known=lambda target: True):
        self.off_, self.known = {}, known

    def off(self, who, role, target, why, at):
        if not may(role, "off"): return "role"
        if not self.known(target): return "target"
        if target in self.off_: return "already"
        if not str(why).strip(): return "reason"
        self.off_[target] = {"who": who, "why": str(why).strip(), "at": at}
        return ""

    def on(self, who, role, target, why, ready=True):
        """ready: for a language, whether it passes its bar now."""
        x = self.off_.get(target)
        if x is None: return "already"
        if not may(role, "on"): return "role"
        if x["who"] == who: return "same"
        if target.startswith("language:") and not ready: return "bar"
        if not str(why).strip(): return "reason"
        del self.off_[target]
        return ""

    def targets(self):
        return frozenset(self.off_)
