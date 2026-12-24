"""The staff review of display names and pictures (catalog/look-review.v1.json; build section 12, tables 103.9 and 106.9): what is
hidden until a person looks, who gets which case, the decision, and the one other look its owner may ask for. ts/src/lookreview.ts is
the same; both are held to contract/vectors/look-review.v1.json (`python3 tools/look_review_vectors.py`). Whole minutes since 1970."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = json.load(open(os.path.join(ROOT, "catalog", "look-review.v1.json"), encoding="utf-8"))


def may(role, what):
    return role in R["roles"].get(what, [])


class Desk:
    """people: {id: role}. One case for each picture or name, however many reasons and reports it gathers."""
    def __init__(self, people):
        self.people, self.cases = dict(people), {}

    def tell(self, case_id, kind, why, at, by="", owner=""):
        """A reason to look. by: a code for who reported it (never shown). "" when it counts, "settled" when a person has already
        answered it, or why it was refused."""
        w = R["why"].get(why)
        if kind not in R["kinds"] or w is None or kind not in w["for"]: return "why"
        if by and by == owner: return "own"
        x = self.cases.get(case_id)
        if x is not None and x["kind"] != kind: return "why"
        if x is not None and x["state"] == "closed":
            if x["outcome"] != "fine": return "settled"
            if by and by not in x["later"]: x["later"].append(by)
            if len(x["later"]) < R["reopen_after_people"]: return "settled"
            x.update(state="waiting", why=[], by=list(x["later"]), later=[], due=0, outcome="", reason="", hidden=False)
        if x is None:
            x = self.cases[case_id] = {"id": case_id, "kind": kind, "owner": owner, "why": [], "by": [], "later": [], "at": at, "due": 0, "state": "waiting", "hidden": False,
                                       "holder": "", "held": 0, "not_for": [owner] if owner else [], "looks": [], "outcome": "", "reason": "", "closed": 0, "again": ""}
        if why not in x["why"]: x["why"].append(why)
        if by and by not in x["by"]: x["by"].append(by)
        due = at + w["hours"] * 60
        x["due"] = min(x["due"], due) if x["due"] else due
        if kind == "picture" and (w["hide"] or len(x["by"]) >= R["hide_after_people"]): x["hidden"] = True
        return ""

    def _can(self, who, x):
        return who not in x["not_for"] and all(k["who"] != who for k in x["looks"])

    def give_back(self, at):
        for x in self.cases.values():
            if x["state"] == "held" and at >= x["held"] + R["hold_minutes"]: x["state"], x["holder"] = "waiting", ""

    def done_today(self, who, at):
        return sum(1 for x in self.cases.values() for k in x["looks"] if k["who"] == who and k["at"] // 1440 == at // 1440)

    def next(self, who, at):
        """The one case this person looks at now: (id, "") or ("", why)."""
        self.give_back(at)
        role = self.people.get(who, "")
        if not may(role, "look") and not may(role, "lead"): return "", "role"
        mine = [x["id"] for x in self.cases.values() if x["state"] == "held" and x["holder"] == who]
        if mine: return mine[0], ""
        if self.done_today(who, at) >= R["day_limit"]: return "", "limit"
        free = [x for x in self.cases.values() if x["state"] == "waiting" and self._can(who, x)]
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

    def _close(self, x, who, outcome, reason, words, at):
        x["looks"].append({"who": who, "outcome": outcome, "reason": reason, "words": words, "at": at})
        if x["again"] == "asked": x["again"] = "kept" if outcome != "fine" else "restored"
        x.update(state="closed", holder="", outcome=outcome, reason=reason, closed=at, hidden=outcome != "fine" and x["kind"] == "picture")
        return ""

    def decide(self, who, case_id, outcome, reason, words, at):
        """"" when it is decided, or why it was refused."""
        x = self._mine(who, case_id, at)
        if x is None: return "case"
        if outcome not in R["outcomes"]: return "outcome"
        if reason not in R["outcomes"][outcome][x["kind"]]: return "reason"
        if not str(words).strip(): return "words"
        return self._close(x, who, outcome, reason, str(words).strip(), at)

    def danger(self, who, case_id, sign, at):
        """A child or a person may be in danger: it leaves this desk for LynkSafety, hidden and kept."""
        x = self._mine(who, case_id, at)
        if x is None: return "case"
        if sign not in R["danger"]: return "reason"
        return self._close(x, who, "safety", sign, "", at)

    def again(self, case_id, owner, at):
        """The owner asks, once, for another look."""
        x = self.cases.get(case_id)
        if x is None or not owner or x["owner"] != owner or x["state"] != "closed" or x["outcome"] != "not_fine": return "case"
        if x["again"]: return "once"
        if at - x["closed"] > R["again_days"] * 1440: return "late"
        x.update(again="asked", state="waiting", due=at + 72 * 60)
        return ""

    def over(self, at):
        """Refused pictures nobody can ask about any more: their files are deleted now. Safety's own are kept by LynkSafety."""
        return sorted(x["id"] for x in self.cases.values() if x["kind"] == "picture" and x["state"] == "closed" and x["outcome"] == "not_fine"
                      and (x["again"] == "kept" or at - x["closed"] > R["again_days"] * 1440))

    def drop(self, case_id):
        """Its owner took the picture away or chose another name: nothing is left to look at."""
        x = self.cases.get(case_id)
        if x is None or x["outcome"] == "safety": return False
        del self.cases[case_id]
        return True

    def board(self, at):
        live = [x for x in self.cases.values() if x["state"] != "closed"]
        return {"picture": sum(1 for x in live if x["kind"] == "picture"), "name": sum(1 for x in live if x["kind"] == "name"),
                "late": sum(1 for x in live if at > x["due"]), "again": sum(1 for x in live if x["again"] == "asked")}
