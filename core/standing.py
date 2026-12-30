"""WARNING's working cases in the cloud (owner, locked 2026-12-30), on the rules of core/violations.py: the twin of ts/src/standinglive.ts.
contract/vectors/standing.v1.json (tools/standing_vectors.py) replays the same steps in both and proves they agree. The report behind a case stays
in LynkSafety and is never kept here. Times are whole minutes since 1970 (UTC). An answer is "" for yes, otherwise a short code.

A case: {id, account, violation, service, label, refs, found, joined, published, group, because, proposal, waiting, by, decided, facts, mark, fix_by,
fixed, asked, appeals, paused, looked, log}."""
from core import violations as V

R, DAY = V.REG, V.DAY
PAUSE = R["steps"]["suspended"]["days"][0] * DAY


def _sev(c): return R["violations"][c["violation"]]["severity"]
def _blocks(step): return R["steps"][step]["blocks"]


class Standing:
    def __init__(self, staff=None):
        """staff: {person: is a lead}."""
        self.staff, self.cases, self.starts = dict(staff or {}), [], []

    def find(self, id): return next((c for c in self.cases if c["id"] == id), None)
    def marks(self, account): return [c["mark"] for c in self.cases if c["account"] == account and c["mark"]]
    @staticmethod
    def _log(c, who, what, at): c["log"].append({"who": who, "what": what, "at": at})

    # ---- found and decided
    def found(self, account, violation, service, label, ref, at, joined, published=None, group="", because=""):
        """(id, "") or ("", why). Things that come from one mistake join one case; severe danger is paused at once, until a person looks."""
        if not account or not ref: return "", "empty"
        same = next((c for c in self.cases if group and c["account"] == account and c["group"] == group and c["violation"] == violation and c["service"] == service
                     and not (c["mark"] and c["mark"]["state"] == "overturned")), None)
        if same:
            if ref not in same["refs"]:
                same["refs"].append(ref)
                if same["fixed"] is not None:
                    same["fixed"] = None
                    if same["mark"] and same["mark"]["state"] == "fixed": same["mark"]["state"] = "on"
                    days = V.severity(violation)["fix_days"]; same["fix_by"] = at + days * DAY if days else None
            return same["id"], ""
        p = V.propose(violation, service, at, joined, self.marks(account), published, group, because)
        if p["why"] == "not_here": return "", "not_here"
        c = {"id": f"st{len(self.cases) + 1}", "account": account, "violation": violation, "service": service, "label": label, "refs": [ref], "found": at, "joined": joined, "published": published,
             "group": group, "because": because, "proposal": p, "waiting": None, "by": [], "decided": None, "facts": "", "mark": None, "fix_by": None, "fixed": None, "asked": 0, "appeals": [], "paused": None, "looked": None, "log": []}
        self.cases.append(c)
        if _sev(c) == "severe" and p["step"]: c["paused"] = at
        self._log(c, "lynkomni", "found", at); return c["id"], ""

    def queue(self): return sorted((c for c in self.cases if c["decided"] is None), key=lambda c: (_sev(c) != "severe", c["found"]))
    def late(self, at): return [c for c in self.cases if c["paused"] is not None and c["looked"] is None and c["decided"] is None and at > c["paused"] + R["severe"]["look_minutes"]]

    def look(self, who, id, at):
        c = self.find(id)
        if not c or who not in self.staff: return "unknown"
        if c["looked"] is None: c["looked"] = at
        self._log(c, who, "looked", at); return ""

    def like(self, id, most=5):
        c = self.find(id)
        return sorted((o for o in self.cases if o["id"] != id and o["violation"] == c["violation"] and o["decided"] is not None), key=lambda o: -o["decided"])[:most] if c else []

    def give(self, who, id, step, facts, at, reason=""):
        """A person gives a step, or None for nothing. To close, a second person agrees."""
        c = self.find(id)
        if not c or who not in self.staff: return "unknown"
        if c["decided"] is not None or c["waiting"]: return "step"
        if c["looked"] is None: c["looked"] = at
        if step is None: self._settle(c, None, [who], "", at); return ""
        if step not in V.STEPS: return "unknown"
        if c["because"] in R["never_counts"]: return c["because"]
        if not facts.strip(): return "facts"
        c["proposal"] = V.propose(c["violation"], c["service"], at, c["joined"], self.marks(c["account"]), None if c["published"] is None else c["published"] + at - c["found"], "", c["because"])
        if V.rank(step) > V.rank(V.highest(c["violation"])): return "highest"
        no = V.may_choose(c["proposal"]["step"], step, self.staff[who], reason)
        if no: return no
        if R["steps"][step]["people"] > 1: c["waiting"] = {"step": step, "by": who, "facts": facts.strip(), "reason": reason.strip()}; self._log(c, who, "asked_second", at); return ""
        self._settle(c, step, [who], facts.strip(), at); return ""

    def second(self, who, id, agree, at):
        c = self.find(id)
        if not c or who not in self.staff: return "unknown"
        if not c["waiting"]: return "step"
        if c["waiting"]["by"] == who: return "same_person"
        w, c["waiting"] = c["waiting"], None
        if agree: self._settle(c, w["step"], [w["by"], who], w["facts"], at)
        else: self._log(c, who, "sent_back", at)
        return ""

    def _settle(self, c, step, by, facts, at):
        c.update(decided=at, by=by, facts=facts, paused=None); p = c["proposal"]
        if step:
            lengths = R["steps"][step].get("days")
            c["mark"] = {"id": c["id"], "violation": c["violation"], "service": c["service"], "step": step, "days": p["days"] if step == p["step"] else lengths[0] if lengths else 0, "at": at, "state": "on", "group": c["group"]}
        c["fix_by"] = None if step == "closed" else p["fix_by"]
        for w in by: self._log(c, w, step or "nothing", at)

    # ---- the person's side
    def _mine(self, account, id):
        c = self.find(id); return c if c and c["account"] == account and c["decided"] is not None else None

    def put_right(self, account, id, at):
        c = self._mine(account, id)
        if not c: return "unknown"
        if c["fixed"] is not None: return "once"
        if R["violations"][c["violation"]]["fix"] == "none": return "no_fix"
        c["fixed"], m = at, c["mark"]
        if m and m["state"] == "on" and c["fix_by"] is not None and at <= c["fix_by"] and not _blocks(m["step"]): m["state"] = "fixed"
        self._log(c, "owner", "put_right", at); return ""

    def checked(self, who, id, right, at):
        """A person looked at what was put right: yes ends a limit or suspension early, though it still counts; no sends it back."""
        c = self.find(id)
        if not c or who not in self.staff: return "unknown"
        if c["fixed"] is None: return "step"
        m = c["mark"]
        if right:
            if m and m["step"] != "closed" and V.in_force(m, at): m["days"] = max(1, -(-(at - m["at"]) // DAY))
        else:
            c["fixed"] = None
            if m and m["state"] == "fixed": m["state"] = "on"
        self._log(c, who, "checked" if right else "not_right", at); return ""

    def more_time(self, account, id, at):
        c = self._mine(account, id)
        if not c: return "unknown"
        if c["fixed"] is not None or c["fix_by"] is None or at > c["fix_by"]: return "late"
        to = V.more_time(c["violation"], c["asked"], c["fix_by"])
        if to is None: return "once"
        c["fix_by"], c["asked"] = to, c["asked"] + 1; self._log(c, "owner", "more_time", at); return ""

    def _last_lesson(self, account, violation):
        return max((l["at"] for c in self.cases if c["account"] == account and c["violation"] == violation and c["mark"] and c["mark"]["state"] == "learned" for l in c["log"] if l["what"] == "lesson"), default=None)

    def lesson(self, account, id, passed, at):
        c = self._mine(account, id)
        if not c or not c["mark"]: return "unknown"
        if not V.lesson_ok(c["mark"], at, self._last_lesson(account, c["violation"])): return "not_now"
        if not passed: return "not_passed"
        c["mark"]["state"] = "learned"; self._log(c, "owner", "lesson", at); return ""

    # ---- appeals
    def appeal(self, account, id, text, at, files=()):
        c = self._mine(account, id)
        if not c or not c["mark"]: return "unknown"
        if not text.strip(): return "empty"
        last = c["appeals"][-1] if c["appeals"] else None
        if last and last["answer"] is None: return "waiting"
        if last and last["answer"] == "right": return "done"
        if len(c["appeals"]) >= 2: return "twice"
        stage = len(c["appeals"]) + 1
        if not V.may_appeal(stage, last["answered"] if last else c["decided"], at): return "late"
        c["appeals"].append({"stage": stage, "at": at, "text": text.strip(), "files": list(files), "by": "", "answer": None, "why": "", "answered": None}); self._log(c, "owner", "appealed", at); return ""

    def may_answer(self, who, c): return who in self.staff and who not in c["by"] and all(a["by"] != who for a in c["appeals"])
    def appeals(self, who): return sorted((c for c in self.cases if c["appeals"] and c["appeals"][-1]["answer"] is None and self.may_answer(who, c)), key=lambda c: V.answer_by(c["mark"]["step"], c["appeals"][-1]["at"]))

    def answer(self, who, id, right, why, at):
        """("", cases that came down) or (code, []). A right appeal puts everything back, also what only rose because of it."""
        c = self.find(id); a = c["appeals"][-1] if c and c["appeals"] else None
        if not a or a["answer"] is not None: return "step", []
        if who not in self.staff: return "unknown", []
        if not self.may_answer(who, c): return "same_person", []
        if not why.strip(): return "reason", []
        a.update(by=who, answer="right" if right else "kept", why=why.strip(), answered=at); self._log(c, who, a["answer"], at)
        if not right: return "", []
        c["mark"]["state"] = "overturned"; return "", self._lower_after(c)

    def _lower_after(self, c):
        return [o["id"] for o in self.cases if o["account"] == c["account"] and o["id"] != c["id"] and o["mark"] and o["mark"]["state"] == "on" and o["decided"] >= c["decided"] and self._lower(o)]

    def _lower(self, c):
        m = c["mark"]; p = V.propose(c["violation"], c["service"], m["at"], c["joined"], [x for x in self.marks(c["account"]) if x["id"] != m["id"] and x["at"] < m["at"]], None, "", c["because"])
        if p["step"] is None or V.rank(p["step"]) > V.rank(m["step"]) or (p["step"] == m["step"] and p["days"] >= m["days"]): return False
        m["step"], m["days"] = p["step"], p["days"]; self._log(c, "lynkomni", "lowered", m["at"]); return True

    def same_wrong(self, id):
        c = self.find(id)
        if not c or not c["mark"] or c["mark"]["state"] != "overturned" or not c["group"]: return []
        return [o["id"] for o in self.cases if o["id"] != id and o["mark"] and o["mark"]["state"] == "on" and o["violation"] == c["violation"] and o["service"] == c["service"] and o["group"] == c["group"]]

    def take_back(self, who, id, why, at):
        c = self.find(id)
        if not c or not c["mark"] or who not in self.staff: return "unknown"
        if not self.staff[who]: return "lead"
        if not why.strip(): return "reason"
        c["mark"]["state"] = "overturned"; self._log(c, who, "taken_back", at); self._lower_after(c); return ""

    # ---- what a service and the person ask
    def _lifted(self, c, at):
        a = c["appeals"][-1] if c["appeals"] else None
        return bool(c["mark"] and a) and V.lifted(c["violation"], c["mark"]["step"], a["at"], a["answer"] is not None, at)

    def stopped(self, account, service, at):
        """The actions in force now for this account in this service, in the order they began to hold."""
        out = []
        for c in self.cases:
            acts, m = R["violations"][c["violation"]]["actions"], c["mark"]
            if c["account"] != account or ("pause_account" not in acts and c["service"] != service): continue
            if (c["paused"] is not None and c["paused"] <= at < c["paused"] + PAUSE) or (m and V.in_force(m, at, self._lifted(c, at))): out += acts
            elif m and m["state"] == "on" and c["fixed"] is None and c["fix_by"] is not None and at > c["fix_by"] and "hide" in acts: out.append("hide")
        return list(dict.fromkeys(out))

    def standing(self, account, at):
        mine = [c for c in self.cases if c["account"] == account]
        if any(c["paused"] is not None and at < c["paused"] + PAUSE for c in mine): return "suspended"
        return V.standing([c["mark"] for c in mine if c["mark"] and not (_blocks(c["mark"]["step"]) and self._lifted(c, at))], at)

    def mine(self, account, at):
        """Account standing: everything open or kept about this account, the newest first. Never who decided, never a report."""
        out = []
        for c in self.cases:
            m = c["mark"]
            if c["account"] != account or not (c["paused"] is not None or (c["decided"] is not None and (m or c["fix_by"] is not None))): continue
            a, stage, lifted = (c["appeals"][-1] if c["appeals"] else None), len(c["appeals"]) + 1, self._lifted(c, at)
            if not m: ap = "no"
            elif a and a["answer"] is None: ap = "waiting"
            elif (a and a["answer"] == "right") or m["state"] == "overturned": ap = "done"
            elif stage > 2 or not V.may_appeal(stage, a["answered"] if a else c["decided"], at): ap = "no"
            else: ap = "may" if stage == 1 else "again"
            nxt = V.propose(c["violation"], c["service"], at, c["joined"], self.marks(account))["step"] if m and m["state"] == "on" and V.counts(m, at) else None
            open_fix = c["fixed"] is None and c["fix_by"] is not None
            out.append({"id": c["id"], "label": c["label"], "items": len(c["refs"]), "violation": c["violation"], "service": c["service"], "step": m["step"] if m else "suspended" if c["paused"] is not None else None, "facts": c["facts"], "day": c["decided"],
                        "fix_by": c["fix_by"] if c["fixed"] is None else None, "fixed": c["fixed"] is not None, "ends": m["at"] + m["days"] * DAY if m and _blocks(m["step"]) and m["days"] > 0 else None,
                        "stops": list(R["violations"][c["violation"]]["actions"]) if c["paused"] is not None or (m and V.in_force(m, at, lifted)) else [], "next": nxt,
                        "more_time": open_fix and at <= c["fix_by"] and V.more_time(c["violation"], c["asked"], c["fix_by"]) is not None, "lesson": bool(m) and V.lesson_ok(m, at, self._last_lesson(account, c["violation"])),
                        "appeal": ap, "answer_by": V.answer_by(m["step"], a["at"]) if ap == "waiting" else None, "lifted": lifted, "state": m["state"] if m else None})
        return out[::-1]

    # ---- a new start after closing
    def _closed(self, account):
        cs = [c for c in self.cases if c["account"] == account and c["mark"] and c["mark"]["step"] == "closed" and c["mark"]["state"] == "on"]
        return max(cs, key=lambda c: c["mark"]["at"]) if cs else None

    def start_from(self, account):
        c = self._closed(account)
        if not c or any(o["account"] == account and o["mark"] and o["mark"]["step"] == "closed" and o["mark"]["state"] == "on" and _sev(o) == "severe" for o in self.cases): return None
        no = [s for s in self.starts if s["account"] == account and s["answer"] is False]
        return V.new_start_from(c["violation"], c["mark"]["at"], no[-1]["answered"] if no else None)

    def ask_start(self, account, at):
        frm = self.start_from(account)
        if frm is None: return "never"
        if at < frm: return "early"
        if any(s["account"] == account and s["answer"] is None for s in self.starts): return "waiting"
        if any(s["account"] == account and s["answer"] is True for s in self.starts): return "done"
        self.starts.append({"account": account, "at": at, "yes": [], "answer": None, "answered": None}); return ""

    def answer_start(self, who, account, yes, at):
        s = next((x for x in self.starts if x["account"] == account and x["answer"] is None), None); c = self._closed(account)
        if not s or who not in self.staff: return "unknown"
        if who in s["yes"] or (c and who in c["by"]): return "same_person"
        if not yes: s.update(answer=False, answered=at); return ""
        s["yes"].append(who)
        if len(s["yes"]) >= R["new_start"]["people"]:
            s.update(answer=True, answered=at)
            if c: c["mark"]["days"] = max(1, (at - c["mark"]["at"]) // DAY)
        return ""
