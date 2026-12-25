"""The staff review of display names and pictures in the cloud (platform.look_review; build section 12, tables 103.9 and 106.9), on
core/look_review.py. services/images.py and identity/account.py tell it what needs a person; it tells them what a person decided. The log
holds codes only: never a name, a picture, or who reported it. The owner is told through the message register."""
import hashlib, time

from core import look_review as LR
from services.control import COMPANY

REPORT = {"harmful": "harmful", "adult": "adult", "copies_a_brand": "copies", "not_theirs": "not_theirs", "other": "other"}


def _min(now): return int(time.time() if now is None else now) // 60


class LookReview:
    def __init__(self, platform, words=None):
        """words: the word check for names (services/assist_partners.py ContentSafety)."""
        from services.assist_partners import SandboxContentSafety
        self.p, self.c, self.desk, self.words, self.names = platform, platform.c, LR.Desk({}), words or SandboxContentSafety(), {}
        platform.images.review, platform.account.name_review = self.picture, self.name_chosen

    def _log(self, what, case_id, **more):
        self.c.store.append(COMPANY, "server", what, {"case": case_id, **more})

    def staff(self, person, role):
        """Who works at the desk; an empty role takes them off, and a case they hold goes back."""
        if role and role not in {r for rs in LR.R["roles"].values() for r in rs}: raise ValueError("not a role of this desk")
        if role: self.desk.people[person] = role; return
        self.desk.people.pop(person, None)
        for x in self.desk.cases.values():
            if x["holder"] == person: x["state"], x["holder"] = "waiting", ""

    def _tell(self, case_id, kind, why, owner, by, now):
        r = self.desk.tell(case_id, kind, why, _min(now), hashlib.sha256(f"look|{case_id}|{by}".encode()).hexdigest()[:16] if by and by != owner else by, owner)
        if not r: self._log("look.told", case_id, kind=kind, why=why)
        return r

    # ---- pictures (services/images.py calls it)
    def picture(self, picture_id, owner, why, by="", now=None):
        """True while the picture stays hidden."""
        self._tell(picture_id, "picture", REPORT.get(why, why), owner, by, now)
        x = self.desk.cases.get(picture_id)
        return bool(x and x["hidden"])

    # ---- names (identity/account.py calls name_chosen)
    def name_chosen(self, person, name, lang="en", now=None):
        """A name that is new: whatever was asked about the old one is over, and the word check may ask a person to look. It never
        refuses a name by itself."""
        self.desk.drop(f"name:{person}"); self.names.pop(person, None)
        if _harm(name) or self.words.check(name, lang).get("categories"):
            self.names[person] = name; self._tell(f"name:{person}", "name", "doubtful", person, "", now)

    def report_name(self, person, why, by, now=None):
        """Report this name. Its owner is never told who did."""
        d = self.p.account.display_name(person, now)
        if d is None: raise KeyError("no such account")
        self.names.setdefault(person, d["name"])
        return self._tell(f"name:{person}", "name", why, person, by, now)

    # ---- the desk
    def next(self, who, now=None):
        held = {k for k, x in self.desk.cases.items() if x["holder"] == who and x["state"] == "held"}
        got, why = self.desk.next(who, _min(now))
        if got and got not in held: self._log("look.opened", got, by=who)                     # every look is logged
        return got, why

    def seen(self, who, case_id, now=None):
        """What the person who holds the case sees; nobody else gets anything."""
        x = self.desk.cases.get(case_id)
        if not x or x["state"] != "held" or x["holder"] != who: raise PermissionError("only the person who holds this case sees it")
        out = {"kind": x["kind"], "why": list(x["why"]), "people": len(x["by"]), "hidden": x["hidden"], "again": x["again"] == "asked", "due": x["due"]}
        if x["kind"] == "name":
            return {**out, "name": self.names.get(x["owner"], ""), "earlier": [r["name"] for r in self.p.account.past_display_names(x["owner"], now)]}
        r = self.p.images.pics.get(case_id)
        return {**out, "picture": case_id, "of": r["kind"], "found": list(r.get("asked_about") or [])}

    def know(self, who, case_id, now=None):
        r = self.desk.know(who, case_id, _min(now))
        if not r: self._log("look.passed", case_id, by=who)
        return r

    def decide(self, who, case_id, outcome, reason, words, now=None):
        r = self.desk.decide(who, case_id, outcome, reason, words, _min(now))
        if r: return r
        x = self.desk.cases[case_id]; self._log("look.decided", case_id, by=who, outcome=outcome, reason=reason, again=x["again"])
        fine = outcome == "fine"
        if x["kind"] == "picture": self.p.images.decided(case_id, fine); told = "picture_may_show" if fine else "picture_hidden"
        else:
            name = self.names.get(x["owner"], "")
            (self.p.account.restore_display_name if fine else self.p.account.refuse_display_name)(x["owner"], name, now); told = "name_not_used"
        if not fine or x["again"] or (x["kind"] == "picture" and {"asked", "held"} & set(x["why"])):
            if x["kind"] == "name" and fine: told = "name_may_stay"
            self.p.notifier.notify(told, x["owner"], f"{case_id}:{len(x['looks'])}", _sec(now), facts={"reason": reason})
        self._clear(now)
        return ""

    def danger(self, who, case_id, sign, now=None):
        """A child or a person may be in danger: LynkSafety has it at once, with its number and nothing typed again."""
        r = self.desk.danger(who, case_id, sign, _min(now))
        if r: return r, ""
        x = self.desk.cases[case_id]
        if x["kind"] == "picture": self.p.images.decided(case_id, False)
        rid = self.p.safety.report("staff", sign, {"thing": x["kind"], "ref": case_id, "from": "look_review"}); self._log("look.to_safety", case_id, by=who, sign=sign, report=rid)
        return "", rid

    def again(self, case_id, owner, now=None):
        r = self.desk.again(case_id, owner, _min(now))
        if not r: self._log("look.again", case_id)
        return r

    def gone(self, picture_id):
        """Its owner took the picture away or added another. False when LynkSafety needs it kept."""
        x = self.desk.cases.get(picture_id)
        return self.desk.drop(picture_id) or not (x and x["outcome"] == "safety")

    def _clear(self, now=None):
        for i in self.desk.over(_min(now)): self.p.images.forget(i); self.desk.drop(i)

    def tidy(self, now=None): self._clear(now)

    def board(self, role, now=None):
        if not LR.may(role, "lead"): raise PermissionError("only the lead of the review desk and the owner")
        return self.desk.board(_min(now))


def _sec(now): return time.time() if now is None else now


def _harm(name):
    """LynkOmni's own first check, in English (catalog/agents.v1.json harmful); other languages go through the partner."""
    import json, os
    global _TERMS
    if _TERMS is None:
        with open(os.path.join(LR.ROOT, "catalog", "agents.v1.json"), encoding="utf-8") as f: _TERMS = [w for ws in json.load(f)["harmful"]["terms"].values() for w in ws]
    t = " ".join(name.lower().split())
    return any(w in t for w in _TERMS)


_TERMS = None
