"""Best areas, own ads after the same people, how often over all platforms, tired groups and what worked (LynkAds, ADS piece 12; improvements 218 to 220, 225 and 226),
on core/ad_better.py. Totals only, nobody is followed, and nothing is chosen, joined or moved without a person."""
import time

from core import ad_better as Z, ad_campaign as K
from core.ad_campaign import platform_of
from services.ad_platforms import AdPlatformDown


class AdBetter:
    def __init__(self, outside): self.x, self.came, self.left_alone, self.now = outside, {}, set(), {}

    # ---- where the orders come from
    def orders_from(self, org, rows):
        """The shop's own orders by place, as totals (LynkMarket, LynkTrace, LynkPOS deliveries): {place: orders}. Never an address and never a person."""
        self.came[org] = {str(p): int(n) for p, n in rows.items() if int(n) > 0}
    def areas(self, who, chosen=()): return Z.best_areas(self.came.get(self.x._org(who), {}), set(chosen))

    # ---- own ads after the same people
    def _ads(self, org):
        out = []
        for i, c in self.x.camps.items():
            if c["org"] != org or c["over"] or c["reach"].stopping: continue
            days = next(iter(c["of"].values()))["days"] or [0, 10 ** 6]
            out.append({"id": i, "start": days[0], "end": days[1], "of": c.get("test", ""), "groups": [{"who": self.x.lists.as_choices(g["who"]), "hours": g["hours"], "platforms": [platform_of(k)]} for k, g in c["of"].items() if c["reach"]._live(k)]})
        return out

    def pairs(self, who):
        """[[older ad, newer ad, platforms, the choices they share]], without those a person has looked at and left as they are."""
        return [p for p in Z.same_people(self._ads(self.x._org(who))) if (p[0], p[1]) not in self.left_alone]

    def leave(self, who, a, b): self.x._mine(who, a); self.x._mine(who, b); self.left_alone.add((a, b))

    def join(self, who, a, b):
        """One ad out of two: the newer stops, and what it did not use goes to the older one. Money is asked for only once no platform can spend it twice: until every
        platform of the newer has confirmed its stop this returns "waits", and is asked again. "" when done, or why not."""
        ca, cb = self.x._mine(who, a), self.x._mine(who, b); self.x.control._may(who, "budget")
        if ca["over"] or ca["reach"].stopping: return "over"
        if not cb["reach"].stopping and not cb["over"]: self.x.control.stop(who, b)
        self.x.turn(b)
        if self.x.not_stopped(b): return "waits"
        self.x.look(b); left = cb["whole"] - sum(x["spent"] for x in cb["reach"].p.values()); key = (a, b, "joined")
        if key in self.left_alone or left <= 0: return ""
        why = self.x.control.budget(who, a, ca["whole"] + left)
        if why and why != "asked": return why
        self.left_alone.add(key); self.x._log("adbetter.joined", into=a, out=b, cents=left); return why

    def apart(self, who, a, b):
        """Both run on, never at the same hours: every other day. Only for two ads without hours of their own; others are changed by hand."""
        ca, cb = self.x._mine(who, a), self.x._mine(who, b); self.x.control._may(who, "start")
        if any(g["hours"] for c in (ca, cb) for g in c["of"].values()): return "hours"
        for i, c, h in zip((a, b), (ca, cb), Z.apart()):
            for k in c["of"]:
                c["of"][k] = {**c["of"][k], "hours": [list(x) for x in h]}
                if k in c["refs"] and platform_of(k) != "lynkomni": self.x.steady.due(i, k)
            self.x.control._keep(c["org"], who, "hours", i, 0, 1); self.x.turn(i)
        return ""

    # ---- how often one person may have seen it
    def times(self, who, i):
        """([low, high] in hundredths or None, the platforms that do not say how many people)."""
        c = self.x._mine(who, i); rows = {}
        for k in c["refs"]: v = c["seen"].get(k, {}); r = rows.setdefault(platform_of(k), [0, 0]); r[0] += v.get("seen") or 0; n = v.get("people"); r[1] = None if r[1] is None or not n else max(r[1], n) if r[1] else n
        return Z.times(rows)

    # ---- tired by audience
    def note(self, i, day):
        """Kept once a day: what each platform says by age and by women and men so far (services/ad_detail.py)."""
        rows, one, c = self.now.setdefault(i, {}), {}, self.x.camps[i]
        for k, ref in c["refs"].items():
            if platform_of(k) == "lynkomni" or not ref: continue
            try: d = self.x.world[platform_of(k)].detail(ref) or {}
            except AdPlatformDown: return                                              # half a picture would look like a change
            for part in ("age", "gender"):
                for g, v in (d.get(part) or {}).items(): r = one.setdefault(f"{part}:{g}", [0, 0]); r[0] += self.x._cents(c, k, v[0]); r[1] += v[1] or 0
        if one: rows[day] = one
        for d in [d for d in rows if d < day - 2 * Z.R["tired"]["days"]]: del rows[d]

    def tired(self, who, i, today=None):
        """{"age:18-24": "tired" | "fresh" | "few"} from two stretches of days beside each other; {} while there are not two of them."""
        self.x._mine(who, i); today = int(time.time()) // 86400 if today is None else today; rows = self.now.get(i, {}); n = Z.R["tired"]["days"]
        at = lambda d: next((rows[x] for x in sorted(rows, reverse=True) if x <= d), None); a, b, c = at(today - 2 * n), at(today - n), at(today)  # noqa: E731
        if not (a and b and c): return {}
        diff = lambda p, q: {k: [v[0] - p.get(k, [0, 0])[0], v[1] - p.get(k, [0, 0])[1]] for k, v in q.items()}; return Z.tired(diff(a, b), diff(b, c))  # noqa: E731

    # ---- what worked
    def worked(self, who, goal):
        """The audiences that brought the cheapest results in this business's own ads that are over: [[who sees it, spent, results]]."""
        org = self.x._org(who); return Z.worked([{"goal": c.get("goal", ""), "who": {f: v for f, v in c["of"][k]["who"].items() if f not in ("events",)}, "spent": x["spent"], "results": c["seen"].get(k, {}).get("results", 0)} for c in self.x.camps.values() if c["org"] == org and c["over"] for k, x in c["reach"].p.items() if k in c["of"]], goal)
