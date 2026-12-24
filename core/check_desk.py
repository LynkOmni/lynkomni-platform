"""LynkCheck's staff review desk (catalog/check-desk.v1.json; build section 12, table 117.16): who gets which case, two people for the
sensitive ones, the hidden second look, training first, and the figures. ts/src/checkdesk.ts is the same; both are held to
contract/vectors/check-desk.v1.json (`python3 tools/check_desk_vectors.py`). Times are whole minutes since 1970."""
import hashlib, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = json.load(open(os.path.join(ROOT, "catalog", "check-desk.v1.json"), encoding="utf-8"))


def may(role, what):
    return role in D["roles"].get(what, [])


def looked_again(case_id):
    """Is this case given to a second person without saying so? By chance, the same on every run."""
    return int(hashlib.sha256(f"again|{case_id}".encode()).hexdigest()[:8], 16) % 10_000 < D["again"]["share_bp"]


class Desk:
    """people: {id: role}. again: decides the hidden second look (looked_again in real use)."""
    def __init__(self, people, again=looked_again):
        self.people, self.again, self.cases, self.trained = dict(people), again, {}, {}

    # ---- training
    def train(self, who, right):
        """One training case answered, right or not. Passed once enough of the last ones are right."""
        t = self.trained.setdefault(who, [])
        t.append(bool(right))
        return self.ready(who)

    def ready(self, who):
        t = self.trained.get(who, [])[-D["training"]["cases"]:]
        return len(t) == D["training"]["cases"] and sum(t) >= D["training"]["right"]

    # ---- cases
    def open(self, case_id, topic, service, signs, at, not_for=()):
        """signs: {sign: number}. not_for: who it is about and who decided before."""
        t = D["topics"].get(topic)
        if t is None or case_id in self.cases: return "case"
        if not signs or set(signs) - set(t["signs"]): return "sign"
        self.cases[case_id] = {"id": case_id, "topic": topic, "service": service, "signs": dict(signs), "at": at, "due": at + t["hours"] * 60, "state": "waiting",
                               "need": t["people"], "lead": False, "holder": "", "held": 0, "asked": 0, "paused": 0, "not_for": sorted(set(not_for)), "looks": [], "outcome": "", "closed": 0, "second": "no", "changed": False}
        return ""

    def _can(self, who, x):
        role = self.people.get(who, "")
        if x["lead"] and not may(role, "lead"): return False
        return who not in x["not_for"] and all(k["who"] != who for k in x["looks"])

    def give_back(self, at):
        """A case held too long goes back, with nothing decided."""
        for x in self.cases.values():
            if x["state"] == "held" and at >= x["held"] + D["hold_minutes"]: x["state"], x["holder"] = "waiting", ""

    def done_today(self, who, at):
        return sum(1 for x in self.cases.values() for k in x["looks"] if k["who"] == who and k["at"] // 1440 == at // 1440)

    def next(self, who, at):
        """The one case this person looks at now: (id, "") or ("", why)."""
        self.give_back(at)
        role = self.people.get(who, "")
        if not may(role, "look") and not may(role, "lead"): return "", "role"
        mine = [x["id"] for x in self.cases.values() if x["state"] == "held" and x["holder"] == who]
        if mine: return mine[0], ""
        if may(role, "look") and not self.ready(who): return "", "training"
        if self.done_today(who, at) >= D["day_limit"]: return "", "limit"
        free = [x for x in self.cases.values() if x["state"] == "waiting" and self._can(who, x) and (x["lead"] or may(role, "look"))]
        if not free: return "", "none"
        x = min(free, key=lambda c: (c["due"], c["id"]))
        x["state"], x["holder"], x["held"] = "held", who, at
        return x["id"], ""

    def _mine(self, who, case_id, at):
        self.give_back(at)
        x = self.cases.get(case_id)
        return x if x and x["state"] == "held" and x["holder"] == who else None

    def know(self, who, case_id, at):
        """I know this person: someone else looks, and no reason is asked."""
        x = self._mine(who, case_id, at)
        if x is None: return "case"
        x["not_for"], x["state"], x["holder"] = sorted({*x["not_for"], who}), "waiting", ""
        return ""

    def ask(self, who, case_id, at):
        """Asks the person or the source for more. The clock stops until the answer comes."""
        x = self._mine(who, case_id, at)
        if x is None: return "case"
        if x["second"] == "open": return "second"                         # the person has their answer already
        x["state"], x["asked"], x["holder"] = "asked", at, ""
        return ""

    def answered(self, case_id, at):
        x = self.cases.get(case_id)
        if x is None or x["state"] != "asked": return "case"
        x["due"], x["paused"], x["state"] = x["due"] + at - x["asked"], x["paused"] + at - x["asked"], "waiting"
        return ""

    def decide(self, who, case_id, outcome, reason, words, ticks, at):
        """"" when it is decided, "more" when another person looks next, or why it was refused."""
        x = self._mine(who, case_id, at)
        if x is None: return "case"
        if outcome not in D["outcomes"]: return "outcome"
        if set(D["topics"][x["topic"]]["ticks"]) - set(ticks): return "ticks"
        if reason not in D["outcomes"][outcome]: return "reason"
        if not str(words).strip(): return "words"
        x["looks"].append({"who": who, "outcome": outcome, "reason": reason, "words": str(words).strip(), "at": at})
        x["holder"] = ""
        if x["second"] == "open": return self._second(x, outcome, at)
        if not x["lead"]:
            if len(x["looks"]) < x["need"]: x["state"] = "waiting"; return "more"
            if len({k["outcome"] for k in x["looks"]}) > 1: x["state"], x["lead"] = "waiting", True; return "more"
        x["state"], x["outcome"], x["closed"] = "closed", outcome, at
        if x["need"] == 1 and not x["lead"] and self.again(x["id"]): x["state"], x["second"], x["due"] = "waiting", "open", at + D["again"]["hours"] * 60
        return ""

    def _second(self, x, outcome, at):
        if outcome != x["outcome"] and not x["lead"]: x["state"], x["lead"] = "waiting", True; return "more"
        x["changed"] = outcome != x["outcome"]                             # only a lead's look gets here with another answer
        x["state"], x["second"], x["outcome"] = "closed", "done", outcome
        return ""

    # ---- figures, as totals
    def in_time(self, since, until):
        """Cases decided between two moments, and how many of them by their day."""
        xs = [x for x in self.cases.values() if x["closed"] and since <= x["closed"] < until]
        return {"good": sum(1 for x in xs if x["closed"] <= x["at"] + D["topics"][x["topic"]]["hours"] * 60 + x["paused"]), "all": len(xs)}

    def board(self, at):
        live = [x for x in self.cases.values() if x["state"] != "closed" and x["second"] != "open"]
        seen = [x for x in self.cases.values() if x["second"] == "done"]
        n = D["again"]["min_group"]
        return {"topics": {t: sum(1 for x in live if x["topic"] == t) for t in D["topics"]}, "late": sum(1 for x in live if x["state"] != "asked" and at > x["due"]),
                "asked": sum(1 for x in live if x["state"] == "asked"), "lead": sum(1 for x in live if x["lead"]),
                "again": {"all": len(seen), "same": sum(1 for x in seen if not x["changed"])} if len(seen) >= n else None,
                "people": {p: self.done_today(p, at) for p, r in sorted(self.people.items()) if may(r, "look")}}
