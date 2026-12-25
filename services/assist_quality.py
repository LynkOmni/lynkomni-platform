"""LynkAssist's quality desk in the cloud (platform.assist_quality; build section 12, table 75.9), on core/assist_quality.py.

A service sends only totals for the day by service and language. Answers that people read are kept without the asker: public help only,
with emails and long numbers hidden, until the week after. The safety switches are read by services/assist_register.py at every
decision and every answer, so an off switch works everywhere at once. Every switch is written in LynkOmni's own log."""
import json, os, re

from core import assist_quality as AQ
from services import assist_register as AR
from services.control import COMPANY

FIELDS = ("answers", "solved", "handed", "said", "read", "wrong", "rated", "happy")
SKILL = ("runs", "accepted", "wrong")
_SAFE = json.load(open(os.path.join(AQ.ROOT, "design", "fonts", "scripts.v1.json"), encoding="utf-8"))["languages"]
_REASONS = AQ.AT.TRUST["wrong"]["reasons"]
AREAS = {a["area"] for a in AR.REG["actions"]}


def known(target):
    """Is this something a switch can turn off? all, an action, an area, topic:<id>, language:<code> or country:<XX>."""
    from core.regions import COUNTRIES
    kind, _, name = target.partition(":")
    if not name:
        return target == "all" or target in AR.ACTIONS or target in AREAS
    return {"topic": name in AR.REG["topics"], "language": name in _SAFE, "country": name in COUNTRIES}.get(kind, False)


def hide(text):
    """Emails and runs of four digits or more, in any script, are hidden (the same rule as ts/src/wronglive.ts wrHide)."""
    return re.sub(r"\d(?:[\s-]?\d){3,}", "••••", re.sub(r"\S+@\S+", "••••", str(text))).strip()


class AssistQuality:
    def __init__(self, platform):
        self.c, self.switches = platform.c, AQ.Switches(known)
        self.weeks, self.skills, self.pool, self.items = {}, {}, {}, {}
        for e in self.c.store.of(COMPANY, "assist.switched"):              # a restart never forgets a switch
            p = e["payload"]
            if p["on"]: self.switches.off_.pop(p["target"], None)
            else: self.switches.off_[p["target"]] = {"who": p["by"], "why": p["why"], "at": e["ts"]}
        AR.set_staff_off(self.switches.targets)

    # ---- totals and scores
    def receive(self, week, service, language, counts):
        """Totals only; anything that is not a known field with a whole count of 0 or more is refused."""
        if service not in AREAS or language not in _SAFE: raise ValueError("unknown service or language")
        if set(counts) - set(FIELDS) or any(isinstance(n, bool) or not isinstance(n, int) or n < 0 for n in counts.values()): raise ValueError("totals only")
        box = self.weeks.setdefault(week, {}).setdefault((service, language), dict.fromkeys(FIELDS, 0))
        for k, n in counts.items(): box[k] += n

    def ran(self, service, **counts):
        """How a service's skills did: runs, accepted and wrong."""
        if service not in AREAS or set(counts) - set(SKILL): raise ValueError("unknown service or count")
        box = self.skills.setdefault(service, dict.fromkeys(SKILL, 0))
        for k, n in counts.items(): box[k] += n

    def _sum(self, week, at, key):
        out = dict.fromkeys(FIELDS, 0)
        for k, box in self.weeks.get(week, {}).items():
            if k[at] == key:
                for f in FIELDS: out[f] += box[f]
        return out

    def rows(self, by, week, before):
        """by: service or language."""
        at = ("service", "language").index(by)
        keys = sorted({k[at] for w in (week, before) for k in self.weeks.get(w, {})})
        return [{"id": k, "now": self._sum(week, at, k), "before": self._sum(before, at, k)} for k in keys]

    def scorecards(self, role, by, week, before):
        self._may(role, "read")
        return [AQ.card(r) for r in self.rows(by, week, before)]

    def release(self, week, before):
        """The release gate: every service and every language."""
        return AQ.release([{**r, "id": f"{by}:{r['id']}"} for by in ("service", "language") for r in self.rows(by, week, before)])

    # ---- the answers people read
    def offer(self, week, answer_id, service, language, answer_class, title, question, sentences, source, version):
        """An answer that could be read. Only public help; the asker is never passed in."""
        if answer_class not in AQ.Q["sample"]["classes"]: return False
        self.pool.setdefault(week, {}).setdefault((service, language), {})[answer_id] = {"id": answer_id, "service": service, "language": language, "title": title,
            "question": hide(question), "sentences": [hide(x) for x in sentences], "source": source, "version": version}
        return True

    def draw(self, week):
        """Picks the week's sample and forgets every other answer."""
        for box in self.pool.pop(week, {}).values():
            for i in AQ.pick(week, list(box)): self.items[i] = {**box[i], "week": week, "read": None}
        for i in [i for i, x in self.items.items() if x["week"] < week]: del self.items[i]
        return len([x for x in self.items.values() if x["week"] == week])

    def read(self, who, role, answer_id, verdict):
        """verdict: right, or one of the reasons an answer is wrong. Read once, by one person."""
        self._may(role, "read")
        x = self.items.get(answer_id)
        if x is None: return "missing"
        if x["read"]: return "already"
        if verdict != "right" and verdict not in _REASONS: return "verdict"
        x["read"] = {"by": who, "verdict": verdict}
        self.receive(x["week"], x["service"], x["language"], {"read": 1, "wrong": int(verdict in AQ.Q["counts_wrong"])})
        self.c.store.append(COMPANY, "server", "assist.answer_read", {"answer": answer_id, "service": x["service"], "language": x["language"], "verdict": verdict, "by": who})
        return ""

    # ---- the safety switches
    def switch_off(self, who, role, target, why, at):
        r = self.switches.off(who, role, target, why, at)
        if not r: self._told(target, False, who, why)
        return r

    def switch_on(self, who, role, target, why, week=None):
        ready = target.startswith("language:") and week is not None and AQ.language_ok(self._sum(week, 1, target.partition(":")[2]))
        r = self.switches.on(who, role, target, why, ready)
        if not r: self._told(target, True, who, why)
        return r

    def _told(self, target, on, who, why):
        self.c.store.append(COMPANY, "server", "assist.switched", {"target": target, "on": on, "by": who, "why": str(why).strip()})

    def _may(self, role, what):
        if not AQ.may(role, what): raise PermissionError("only LynkAssist's quality team and the owner")
