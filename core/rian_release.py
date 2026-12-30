"""When a LynkRian version may take over from the one in use, and which scores the public may see (catalog/rian-release.v1.json; owner, 25
December 2026). Whole numbers only. Staff and build machines use it; no customer screen does."""
import json, os

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-release.v1.json"), encoding="utf-8") as _f:
    RELEASE = json.load(_f)


def compare(old, new):
    """Why a new version may not take over: [] when it may. Scores: {bank: {"language/service": {"right", "unsure", "wrong"}}}. Shares are compared
    by multiplying across, so nothing is rounded away."""
    why = []
    for bank, rule in RELEASE["banks"].items():
        was, now = old.get(bank, {}), new.get(bank, {})
        for place in sorted(set(was) | set(now)):
            n = now.get(place)
            if n is None:
                why.append([bank, place, "not_run"])
                continue
            asked = n["right"] + n["unsure"] + n["wrong"]
            if asked < rule["least"]:
                why.append([bank, place, "too_few"])
            if "wrong_max" in rule and n["wrong"] > rule["wrong_max"]:
                why.append([bank, place, "wrong"])
            o = was.get(place)
            if o:
                before = o["right"] + o["unsure"] + o["wrong"]
                if before and asked and (n["right"] * before + rule.get("drop_bp", 0) * asked * before // 10000 < o["right"] * asked or n["wrong"] * before > o["wrong"] * asked):
                    why.append([bank, place, "lower"])
        if not now:
            why.append([bank, "", "not_run"])
    return why


class Versions:
    """The versions of one model: which one serves people, and the way back."""

    def __init__(self, serving, scores):
        self.serving, self.before, self.log = serving, None, []
        self.scores = {serving: scores}

    def release(self, name, scores, maker, by, day):
        why = [["", "", "own_work"]] if by == maker else compare(self.scores[self.serving], scores)
        self.log.append({"day": day, "version": name, "by": by, "ok": not why, "why": why})
        if not why:
            self.scores[name] = scores
            self.before, self.serving = self.serving, name
        return why

    def back(self, by, day, reason):
        """The version before serves again at once; a reason is always written down."""
        if self.before is None or not reason.strip():
            return False
        self.log.append({"day": day, "version": self.before, "by": by, "ok": True, "why": [["", "", reason.strip()]]})
        self.serving, self.before = self.before, None
        return True


def public(scores, version, day):
    """What the page may show for each language: right answers of all asked, or that there is not enough yet. Weak ones are never left out."""
    out = []
    for place, n in sorted(scores.get("answers", {}).items()):
        asked = n["right"] + n["unsure"] + n["wrong"]
        row = {"place": place, "version": version, "day": day, "asked": asked}
        out.append({**row, "enough": False} if asked < RELEASE["public"]["least"] else {**row, "enough": True, **n})
    return out
