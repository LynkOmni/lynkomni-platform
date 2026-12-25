"""LynkCheck's staff review desk in the cloud (platform.check_desk; build section 12, table 117.16), on core/check_desk.py.

A service hands over a case with codes only: its own record, the kind of case and why it is here, never a name, number, face, ID
number or document. The outcome goes back to the service that asked, which acts on it; the desk itself changes nothing. Every case,
look and pass is written in LynkOmni's own log."""
from core import check_desk as CD, checks as CK
from services.control import COMPANY


class CheckDesk:
    def __init__(self, platform):
        self.c, self.desk, self.back, self.where = platform.c, CD.Desk({}), {}, {}

    def staff(self, person, role):
        """Who works at the desk; an empty role takes them off, and a case they hold goes back."""
        if role and role not in {r for rs in CD.D["roles"].values() for r in rs}: raise ValueError("not a role of this desk")
        if role: self.desk.people[person] = role; return
        self.desk.people.pop(person, None)
        for x in self.desk.cases.values():
            if x["holder"] == person: x["state"], x["holder"] = "waiting", ""

    def when_decided(self, topic, fn):
        """fn(case id, "fine" or "not_fine", changed) is called when a case of this kind is decided, and again when a second look changed it."""
        if topic not in CD.D["topics"]: raise ValueError("unknown kind of case")
        self.back[topic] = fn

    def hand_over(self, case_id, topic, service, signs, at, not_for=(), country=""):
        """at: whole minutes since 1970. country: where the case belongs; without it no regulator's view ever shows it."""
        if any(isinstance(n, bool) or not isinstance(n, int) or n < 1 for n in signs.values()): raise ValueError("a sign is a code and a whole number")
        r = self.desk.open(case_id, topic, service, signs, at, not_for)
        if not r:
            self.where[case_id] = country
            self._log("check.desk_opened", case_id, topic=topic, service=service, signs=dict(signs), country=country)
        return r

    def result_is_wrong(self, case_id, kind, service, at, not_for=(), country=""):
        """A person says a result about them is wrong; the sensitive kinds need two people."""
        two = CK.kind(kind)["id"] in CK.REGISTER["help"]["dispute"]["two_people"]
        return self.hand_over(case_id, "result_sensitive" if two else "result", service, {"says_wrong": 1}, at, not_for, country)

    def next(self, who, at):
        held = {k for k, x in self.desk.cases.items() if x["holder"] == who and x["state"] == "held"}
        got, why = self.desk.next(who, at)
        if got and got not in held: self._log("check.desk_looked", got, by=who)      # every look is logged
        return got, why

    def know(self, who, case_id, at):
        r = self.desk.know(who, case_id, at)
        if not r: self._log("check.desk_passed", case_id, by=who)
        return r

    def ask(self, who, case_id, at):
        r = self.desk.ask(who, case_id, at)
        if not r: self._log("check.desk_asked", case_id, by=who)
        return r

    def answered(self, case_id, at): return self.desk.answered(case_id, at)

    def decide(self, who, case_id, outcome, reason, words, ticks, at):
        x = self.desk.cases.get(case_id)
        told = bool(x and x["closed"])
        r = self.desk.decide(who, case_id, outcome, reason, words, ticks, at)
        if r not in ("", "more"): return r
        self._log("check.desk_decided", case_id, by=who, outcome=outcome, reason=reason, final=r == "")
        if r == "" and (not told or x["changed"]) and x["topic"] in self.back: self.back[x["topic"]](case_id, x["outcome"], x["changed"])
        return r

    def in_time(self, since, until): return self.desk.in_time(since, until)

    def board(self, role, at):
        if not CD.may(role, "board"): raise PermissionError("only the lead of the review desk and the owner")
        return self.desk.board(at)

    def _log(self, what, case_id, **more):
        self.c.store.append(COMPANY, "server", what, {"case": case_id, **more})
