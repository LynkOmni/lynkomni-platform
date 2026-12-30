"""A watch on the platforms (LynkAds, ADS piece 12; improvement 228), on core/ad_better.py compare: each week a platform's own list of choices and kinds of ads is
compared with the register. What is new or gone waits as a draft for a person at LynkOmni. When a choice ends, every ad that uses it is listed with its fix;
nobody's ad is ever shown to more people because a platform took something away: without an answer that platform stops there on the day."""
import time

from core import ad_better as Z, ad_choices as CH, ad_formats as F
from core.ad_campaign import platform_of
from services.ad_platforms import AdPlatformDown


class AdWatch:
    def __init__(self, outside): self.x, self.drafts, self.going, self.seen = outside, {}, {}, {}

    # ---- the weekly look
    def look(self, today=None, now_=False):
        """Compare every connected platform once a week. Returns the new drafts [{n, platform, kind, id, what}]. A platform that does not answer is looked at again next time."""
        today = int(time.time()) // 86400 if today is None else today; out = []; known = {f: x["platform"] for f, x in F.FORMAT.items()}
        for p, w in self.x.world.items():
            if p == "lynkomni" or (not now_ and today - self.seen.get(p, -99) < Z.R["watch"]["days"]): continue
            try: says = w.offers_now()
            except AdPlatformDown: continue                                            # no answer: nothing is concluded from it
            if says is None: continue
            self.seen[p] = today; going = {i for (q, i) in self.going if q == p} | {f for f in self.x.leaving if known.get(f) == p}
            for kind, i, what in Z.compare(p, says.get("choices"), says.get("formats"), known, going):
                if any((d["platform"], d["kind"], d["id"], d["what"]) == (p, kind, i, what) and d["state"] == "waits" for d in self.drafts.values()): continue
                n = len(self.drafts) + 1; self.drafts[n] = {"platform": p, "kind": kind, "id": i, "what": what, "found": today, "state": "waits"}; out.append({"n": n, **self.drafts[n]}); self.x._log("adwatch.found", n=n, platform=p, kind=kind, id=i, what=what)
        return out

    def _staff(self, who):
        if self.x.p.ad_sales.desk.teams.get(who) != "staff": raise PermissionError("staff")

    def waiting(self, who): self._staff(who); return [{"n": n, **d, "ads": self._ads(d)} for n, d in self.drafts.items() if d["state"] == "waits"]
    def _ads(self, d): return sum(1 for o in {c["org"] for c in self.x.camps.values()} for x in (self.touched(o, {(d["platform"], d["id"])}) if d["kind"] == "choice" else [y for y in self._using(o, d["id"])])) if d["what"] == "gone" else 0
    def _using(self, org, f): return [i for i, c in self.x.camps.items() if c["org"] == org and not c["over"] and not c["reach"].stopping for k, fs in c["by"].items() if f in fs and c["reach"]._live(k)]

    def decide(self, who, n, yes, day=None, today=None):
        """A person at LynkOmni confirms what was found, or says that it is not so. gone: from which day; new: it goes to the team that keeps the register."""
        self._staff(who); d = self.drafts[n]; today = int(time.time()) // 86400 if today is None else today
        if d["state"] != "waits": return "gone"
        if yes and d["what"] == "gone":
            if type(day) is not int or day < today: raise ValueError("day")
            if d["kind"] == "format": self.x.format_ends(d["id"], day)
            else: self.going[(d["platform"], d["id"])] = day
        d.update(state=("noted" if d["what"] == "new" else "ends") if yes else "no", by=who, day=day if yes else None); self.x._log("adwatch.decided", n=n, yes=yes, day=day if yes else None); return ""

    def stays(self, who, platform, choice):
        """The platform keeps it after all."""
        self._staff(who); self.going.pop((platform, choice), None); self.x._log("adwatch.stays", platform=platform, id=choice)

    # ---- the ads it touches
    def gone(self, platform, last):
        """The choices that end there on or before this day: a new ad that would still run then does not take them."""
        return [c for (p, c), day in self.going.items() if p == platform and day <= last]

    def _uses(self, c, k): return CH.used({**self.x.lists.as_choices(c["of"][k]["who"]), **CH.money(c, k)})
    def touched(self, org, which=None):
        """Every running ad that uses a choice which ends: [{campaign, platform, choice, day, fix}], the soonest first. fix: "without" shows it to more people there and is only
        for a person to choose; "stop" ends it at that platform and its unused money goes to the others."""
        out = []
        for i, c in self.x.camps.items():
            if c["org"] != org or c["over"] or c["reach"].stopping: continue
            for k in c["by"]:
                if platform_of(k) == "lynkomni" or not c["reach"]._live(k): continue
                on = self._uses(c, k)
                for (p, ch) in (self.going if which is None else which):
                    if p == platform_of(k) and ch in on: out.append({"campaign": i, "platform": k, "choice": ch, "day": self.going.get((p, ch)), "fix": ["without", "stop"] if CH.CHOICES[ch]["kind"] == "who" else ["stop"]})
        return sorted(out, key=lambda x: (x["day"] or 0, x["campaign"], x["platform"], x["choice"]))

    def fix(self, who, i, k, choice, how):
        """The person's own answer for one ad at one platform."""
        c = self.x._mine(who, i); self.x.control._may(who, "start")
        row = next((r for r in self.touched(c["org"]) if (r["campaign"], r["platform"], r["choice"]) == (i, k, choice)), None)
        if row is None: return "nothing"
        if how not in row["fix"]: return "how"
        if how == "stop": self._leave(i, k)
        else:
            g = c["of"][k]; f = CH.CHOICES[choice]["field"]; w = dict(g["who"])
            if f in ("lists", "lists_out"):
                kind = "leave" if f == "lists_out" else "show"; w["lists"] = [n for n in w.get("lists", []) if self.x.lists.lists.get(n, {}).get("kind") != kind]
                if not w["lists"]: del w["lists"]
            else: w.pop(f, None)
            c["of"][k] = {**{x: y for x, y in g.items() if x != "aud"}, "who": w}
            if k in c["refs"]: self.x.steady.due(i, k)
        self.x.control._keep(c["org"], who, "choice_ended", i, choice, how, platform=k); self.x._log("adwatch.fixed", campaign=i, platform=k, choice=choice, how=how)
        for _ in range(2): self.x.turn(i)
        return ""

    def _leave(self, i, k):
        r = self.x.camps[i]["reach"]; r.drop(k)
        if not any(r._live(q) for q in r.p): self.x.rest(i, "no_area")

    def ended(self, i, today):
        """The day has come and nobody chose: that platform stops, never a wider ad. Its unused money goes to the others."""
        c = self.x.camps[i]
        if c["over"] or c["reach"].stopping or not self.going: return []
        out = []
        for k in list(c["by"]):
            if platform_of(k) == "lynkomni" or not c["reach"]._live(k): continue
            hit = [ch for (p, ch), day in self.going.items() if p == platform_of(k) and day <= today and ch in self._uses(c, k)]
            if hit: self._leave(i, k); c["notes"].append({"what": "choice_ended", "platform": k, "choice": hit[0]}); out.append(k)
        if out: [self.x.turn(i) for _ in range(2)]
        return out
