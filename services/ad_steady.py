"""Letting a platform learn (LynkAds, ADS piece 4; improvements 174, 175, 176 and 221), on core/ad_choices.py: how an ad bids, how often one person
sees it, how far each platform is with its learning, and the changes that would start the learning again, kept together and sent at most once a day.
What stops an ad, leaves a place or costs less never waits."""
import time

from core import ad_choices as CH
from core.ad_campaign import platform_of


class AdSteady:
    def __init__(self, outside): self.x, self.clock, self.at, self.hold, self.raises = outside, time.time, {}, {}, {}

    # ---- learning
    def _got(self, i, k): return self.x.camps[i]["seen"].get(k, {}).get("results", 0)
    def begun(self, i, k): self.at[(i, k)] = (int(self.clock()), self._got(i, k))         # it runs there now, or its learning started again

    def learning(self, i):
        """{platform: [state, results still missing or None]} for every part that runs; a platform that says nothing about learning is not in it."""
        c = self.x.camps[i]; out = {}
        for k in c["refs"]:
            if (i, k) not in self.at or not c["reach"]._live(k) or c["reach"].stopping: continue
            at, was = self.at[(i, k)]; s = CH.learning(platform_of(k), max(0, self._got(i, k) - was), int(self.clock() - at) // 86400)
            if s[0]: out[k] = s
        return out

    def _when(self, i, k):
        if platform_of(k) not in CH.LEARN["platforms"] or (i, k) not in self.at: return int(self.clock())
        at, was = self.at[(i, k)]; return CH.send_at(max(0, self._got(i, k) - was), at, int(self.clock()))

    def warns(self, who, i):
        """Before a change that starts the learning again: {platform: the results it has since its last start}, for those that have any."""
        self.x._mine(who, i); c = self.x.camps[i]
        return {k: n for k in c["refs"] if platform_of(k) in CH.LEARN["platforms"] and c["reach"]._live(k) and (n := self._got(i, k) - self.at.get((i, k), (0, 0))[1]) > 0}

    # ---- changes, kept together
    def due(self, i, k, wait=False):
        """A change for one platform. wait: it would start the learning again, so it may wait for the others; one that may not takes the waiting ones along."""
        c = self.x.camps[i]; c["n"] += 1; c["due"][k] = f"{i}:{c['n']}"; at = self._when(i, k) if wait else 0
        if at > int(self.clock()): self.hold.setdefault((i, k), at)
        else: self.hold.pop((i, k), None)

    def held(self, i, k): return self.hold.get((i, k), 0) > int(self.clock())
    def landed(self, i, k, ok):
        self.hold.pop((i, k), None)
        if ok: self.begun(i, k)

    def waiting(self, i):
        """What waits: {platform: when it goes, in seconds}, and the higher budget under "budget"."""
        return {**{k: at for (n, k), at in self.hold.items() if n == i and k in self.x.camps[i]["due"] and at > int(self.clock())}, **({"budget": self.raises[i]["at"]} if i in self.raises else {})}

    def raise_later(self, who, i, was, total, second=None):
        """A budget that grows by more than the platforms take calmly waits like every other such change. True when it waits."""
        self.raises.pop(i, None)
        if total * 100 <= was * (100 + CH.LEARN["budget_pct"]): return False
        c = self.x.camps[i]; at = max([self._when(i, k) for k in c["refs"] if c["reach"]._live(k)], default=0)
        if at <= int(self.clock()): return False
        self.raises[i] = {"who": who, "total": total, "at": at, "second": second}; self.x._log("adsteady.waits", campaign=i, at=at); return True

    def _raise(self, i):
        r = self.raises.pop(i); why = self.x.control._budget(r["who"], i, r["total"], r["second"], now=True)
        if why: self.x.camps[i]["notes"].append({"what": "budget_not_raised", "why": why})
        else: [self.begun(i, k) for k in self.x.camps[i]["refs"]]

    def now(self, who, i):
        """The person says now: everything that waits goes at once."""
        self.x.control._here(who, i); self.x.control._may(who, "budget"); some = self.waiting(i)
        if not some: return "nothing"
        for k in list(some): self.hold.pop((i, k), None)
        if i in self.raises: self._raise(i)
        self.x.turn(i); return ""

    def run(self, ids=None):
        """Every hour: what has waited long enough goes out together. Returns the campaigns."""
        now, out = int(self.clock()), []
        for i in list(self.x.camps if ids is None else ids):
            c = self.x.camps[i]; ready = [k for (n, k), at in self.hold.items() if n == i and at <= now]; up = i in self.raises and self.raises[i]["at"] <= now
            if c["over"] or c["reach"].stopping: self.raises.pop(i, None); [self.hold.pop((i, k), None) for k in list(c["refs"])]; continue
            if not ready and not up: continue
            if up: self._raise(i)
            self.x.turn(i); out.append(i)
        return out

    # ---- how to bid, and how often one person sees it
    def touches(self, who, i, new):
        """What a new bid or number would stop: {platform: [[choice, why]]} for every platform that cannot keep to it."""
        c = self.x._mine(who, i); ask = CH.money({**{f: c.get(f) for f in ("goal", "about", "looks")}, **new})
        return {k: m for k in c["of"] if c["reach"]._live(k) and (m := self.x.lists.turned(c["org"], platform_of(k), {**c["of"][k]["who"], **ask}, c.get("goal", ""))[2])}

    def bid(self, who, i, bid=None, often=None, yes=()):
        """Another way to bid, or another number of times, for a running ad. yes: the platforms seen and agreed to that stop with it; without exactly
        those nothing changes and they are returned."""
        x = self.x; c = x.control._here(who, i); new = {"bid": bid, "often": often}
        if x.control._may(who, "budget") != "yes": raise PermissionError("role")
        if c["over"] or c["reach"].stopping: return "over"
        if bad := CH.money_wrong({**new, "goal": c.get("goal")}, c["whole"]): raise ValueError(bad[0])
        old = {"bid": c.get("bid"), "often": c.get("often")}
        if new == old: return "same"
        stops = self.touches(who, i, new)
        if set(yes) != set(stops): return stops
        c.update(new); wait = not CH.cheaper(old, new); c.pop("aims", None)
        if bid and bid["how"] == "profit": x.detail.follow(i)
        for k in stops: c["reach"].drop(k)
        for k in c["refs"]:
            if k not in stops and c["reach"]._live(k) and platform_of(k) != "lynkomni": self.due(i, k, wait)
        if not any(c["reach"]._live(k) for k in c["reach"].p): x.rest(i, "no_area")
        for _ in range(2): x.turn(i)
        x.control._keep(c["org"], who, "bid", i, 0, 1); return ""
