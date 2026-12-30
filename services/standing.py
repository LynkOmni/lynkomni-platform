"""WARNING in the cloud (platform.standing; owner, locked 2026-12-30), on core/standing.py: every service asks door() what is stopped for an account,
and never keeps a limit of its own. The log holds codes only: never the facts, an appeal's words, who reported, or a name. LynkOmni's checks may
only bring something in (found); a person decides. What a decision is told with comes with the screens (piece 3)."""
import json
import os
import time

from core import violations as V
from core.standing import Standing
from services.control import COMPANY

with open(os.path.join(V.ROOT, "catalog", "safety.v1.json"), encoding="utf-8") as _f:
    ROLES = json.load(_f)["desk"]["staff"]


def _min(now): return int(time.time() if now is None else now) // 60


class Standings:
    def __init__(self, platform):
        self.p, self.desk, self._said = platform, Standing(), set()

    def _log(self, what, case, **more): self.p.c.store.append(COMPANY, "server", what, {"case": case, **more})
    def _did(self, why, what, case, **more):
        if not why: self._log(what, case, **more)
        return why

    def staff(self, person, role):
        """Who works at the desk: a role of LynkSafety's desk; an empty one takes them off. What they decided stays theirs."""
        if role and role not in ROLES: raise ValueError("not a role of the safety desk")
        if role: self.desk.staff[person] = role == "safety_lead"
        else: self.desk.staff.pop(person, None)

    # ---- found by a service, a report or a check
    def found(self, account, violation, service, label, ref, joined, published=None, group="", because="", now=None):
        """joined and published are seconds. Returns the case, or raises when the violation does not belong to the service."""
        t = _min(now); known = len(self.desk.cases)
        id, why = self.desk.found(account, violation, service, label, str(ref), t, int(joined) // 60, None if published is None else int(published) // 60, group, because)
        if why: raise ValueError(why)
        if len(self.desk.cases) > known: self._log("standing.found", id, violation=violation, service=service, step=self.desk.find(id)["proposal"]["step"] or "none", paused=self.desk.find(id)["paused"] is not None)
        return id

    # ---- the desk
    def look(self, who, id, now=None): return self._did(self.desk.look(who, id, _min(now)), "standing.looked", id, by=who)

    def give(self, who, id, step, facts, reason="", now=None):
        c = self.desk.find(id)
        if c and c["account"] == who: return "own"
        why = self.desk.give(who, id, step, facts, _min(now), reason)
        if why: return why
        self._log("standing.asked_second" if c["waiting"] else "standing.given", id, by=who, step=step or "none", proposed=c["proposal"]["step"] or "none"); return ""

    def second(self, who, id, agree, now=None):
        c = self.desk.find(id)
        if c and c["account"] == who: return "own"
        return self._did(self.desk.second(who, id, agree, _min(now)), "standing.given" if agree else "standing.sent_back", id, by=who)

    def checked(self, who, id, right, now=None): return self._did(self.desk.checked(who, id, right, _min(now)), "standing.checked", id, by=who, right=bool(right))
    def take_back(self, who, id, why, now=None): return self._did(self.desk.take_back(who, id, why, _min(now)), "standing.taken_back", id, by=who)

    def answer(self, who, id, right, why, now=None):
        """The answer to an appeal. After a right one: the same mistake for others is on the lead's list at once, without waiting for their appeal."""
        c = self.desk.find(id)
        if c and c["account"] == who: return "own"
        no, again = self.desk.answer(who, id, right, why, _min(now))
        if no: return no
        self._log("standing.answered", id, by=who, right=bool(right), stage=len(c["appeals"]), lowered=again)
        same = self.desk.same_wrong(id)
        if same: self._log("standing.same_wrong", id, cases=same)
        return ""

    # ---- the person or business
    def put_right(self, account, id, now=None): return self._did(self.desk.put_right(account, id, _min(now)), "standing.put_right", id)
    def more_time(self, account, id, now=None): return self._did(self.desk.more_time(account, id, _min(now)), "standing.more_time", id)
    def lesson(self, account, id, passed, now=None): return self._did(self.desk.lesson(account, id, passed, _min(now)), "standing.lesson", id)
    def appeal(self, account, id, text, files=(), now=None): return self._did(self.desk.appeal(account, id, text, _min(now), files), "standing.appealed", id, files=len(files))
    def mine(self, account, now=None): return {"standing": self.desk.standing(account, _min(now)), "matters": self.desk.mine(account, _min(now)), "start_from": self.desk.start_from(account)}

    def ask_start(self, account, now=None): return self._did(self.desk.ask_start(account, _min(now)), "standing.start_asked", "")
    def answer_start(self, who, account, yes, now=None):
        if who == account: return "own"
        return self._did(self.desk.answer_start(who, account, yes, _min(now)), "standing.start_answered", "", by=who, yes=bool(yes))

    # ---- what every service asks
    def door(self, account, service, now=None):
        """The actions in force now for this account in this service (catalog/violations.v1.json actions); an empty list stops nothing. What is
        already under way, money earned, a person's own records, emergency help and the appeal are never behind this door (never_taken)."""
        if service not in V.REG["services"]: raise ValueError("unknown service")
        return self.desk.stopped(account, service, _min(now))

    def stops(self, account, service, action, now=None):
        if action not in V.REG["actions"]: raise ValueError("unknown action")
        d = self.door(account, service, now)
        return action in d or "pause_account" in d

    def tick(self, now=None):
        """Each thing once: severe danger nobody looked at within the hour, and a limit lifted because LynkOmni missed its own time."""
        t = _min(now)
        for c in self.desk.late(t): self._once("standing.late", c["id"])
        for c in self.desk.cases:
            if self.desk._lifted(c, t): self._once("standing.lifted", c["id"], stage=len(c["appeals"]))

    def _once(self, what, id, **more):
        k = (what, id, more.get("stage"))
        if k not in self._said: self._said.add(k); self._log(what, id, **more)
