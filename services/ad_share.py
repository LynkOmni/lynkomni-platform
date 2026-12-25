"""One advert paid by several, and tests with and without adverts, in the cloud (LynkAds; build section 12), on core/ad_share.py and
core/ad_lift.py. The payer's own accounts are charged by the platforms; the others get its invoice (LynkInv), sent only by a person."""
import time

from contract.tools.validate_contract import uuid7
from core import ad_lift as L, ad_share as S


class AdShare:
    def __init__(self, outside): self.x, self.deals, self.of = outside, {}, {}

    def propose(self, who, name, parts, most=None):
        """The payer names who shares: {business: part}, itself among them, and the most each one ever owes. Nobody is in before its own yes."""
        org = self.x._org(who); self.x.control._may(who, "settings"); most = dict(most or {}); bad = S.wrong(org, parts, most)
        if bad: return None, bad
        i = uuid7(); self.deals[i] = {"payer": org, "name": name, "parts": dict(parts), "most": most, "said": {org: "yes"}, "camps": [], "cuts": [], "since": 0, "billed": {}, "ended": False}
        self.x._log("adshare.proposed", deal=i, parts=len(parts)); return i, []

    def say(self, who, i, yes):
        """Each business's owner, for itself only. A no after a yes is leaving: it owes its part of what was spent until now, and nothing later."""
        org, d = self.x._org(who), self.deals.get(i)
        if not d or org not in d["parts"] or org == d["payer"]: raise PermissionError("not_yours")
        self.x.control._may(who, "settings")
        if d["ended"] or (d["said"].get(org) == "yes") == yes: return "same"
        self._cut(d); d["said"][org] = "yes" if yes else "no"; self.x._log("adshare.said", deal=i, business=org, yes=yes); return ""

    def waiting(self, i): d = self.deals[i]; return [k for k in d["parts"] if k not in d["said"]]
    def _in(self, d): return {k: n for k, n in d["parts"].items() if d["said"].get(k) == "yes"}
    def _spent(self, d): return sum(p["spent"] for c in d["camps"] for p in self.x.camps[c]["reach"].p.values())
    def _cut(self, d):
        """Closes the stretch with today's members: what comes later is shared by those who are in then."""
        now = self._spent(d)
        if now > d["since"]: d["cuts"].append([now - d["since"], self._in(d)]); d["since"] = now

    def use(self, who, i, camp):
        """From now on this campaign's cost is shared. Everybody asked has said yes or no first; a campaign has one deal, and what it spent before stays the payer's."""
        d = self._payer(who, i); c = self.x._mine(who, camp)
        if self.waiting(i): return "waiting"
        if camp in self.of or c["over"]: return "used" if camp in self.of else "over"
        self._cut(d); before = sum(p["spent"] for p in c["reach"].p.values()); d["camps"].append(camp); self.of[camp] = i
        if before: d["cuts"].append([before, {d["payer"]: 1}]); d["since"] += before
        self.x._log("adshare.used", deal=i, campaign=camp); return ""

    def owes(self, who, i):
        """What each one owes so far; a member sees its own line and the sum only, never the others'."""
        d = self.deals.get(i); org = self.x._org(who)
        if not d or org not in d["parts"]: raise PermissionError("not_yours")
        self._cut(d); due = S.owed(d["cuts"], d["payer"], d["most"]); return {"spent": self._spent(d), "owes": due if org == d["payer"] else {org: due.get(org, 0)}, "billed": dict(d["billed"]) if org == d["payer"] else {org: d["billed"].get(org, 0)}}

    def bills(self, shop, last=False):
        """Each month: what the payer can send now, as drafts."""
        out = []
        for i, d in self.deals.items():
            if self.x._row(d["payer"])["shop"] != shop or not d["camps"]: continue
            self._cut(d); b = S.bills(S.owed(d["cuts"], d["payer"], d["most"]), d["billed"], d["payer"], last or d["ended"])
            if b: out.append({"deal": i, "name": d["name"], "bills": b})
        return out

    def send(self, who, i, customers, rate=(1, 1)):
        """A person sends them: one invoice from the payer's own LynkInv for each member. customers: {business: its customer record}; rate: [the smallest
        units of the payer's money, US cents], as the payer agreed with its members. Returns {business: invoice or "credit"}; who has no customer record waits."""
        d = self._payer(who, i, True); self.x.control._may(who, "start"); shop = self.x._row(d["payer"])["shop"]; out = {}
        if min(rate) < 1: raise ValueError("rate")
        for b in self.bills(shop):
            if b["deal"] != i: continue
            for k, n in b["bills"].items():
                if k not in customers: continue
                units = n * rate[0] // rate[1]
                if n > 0 and units < 1: continue                                       # less than one coin in that money waits for the next month
                out[k] = self.x.p.invoicing.issue(shop, customers[k], [{"name": d["name"], "qty_milli": 1000, "unit_minor": units}])["id"] if n > 0 else "credit"
                d["billed"][k] = d["billed"].get(k, 0) + n; self.x._log("adshare.billed", deal=i, business=k, cents=n)
        return out

    def end(self, who, i):
        d = self._payer(who, i); self._cut(d); d["ended"] = True
        for c in d["camps"]: self.of.pop(c, None)                                      # what runs on is the payer's alone
        self.x._log("adshare.ended", deal=i); return self.bills(self.x._row(d["payer"])["shop"])

    def _payer(self, who, i, after=False):
        d = self.deals.get(i)
        if not d or d["payer"] != self.x._org(who): raise PermissionError("not_yours")
        if d["ended"] and not after: raise ValueError("ended")
        return d


class AdLift:
    def __init__(self, outside): self.x, self.tests, self.sales = outside, {}, {}

    def sold(self, org, place, day, n=1):
        """The shop's own confirmed orders by place and day; a return is taken off with a number below nothing. Never who bought."""
        r = self.sales.setdefault(org, {}); k = (place.strip().lower(), day); r[k] = r.get(k, 0) + n
    def _count(self, org, place, a, b): return sum(n for (p, d), n in self.sales.get(org, {}).items() if p == place and a <= d <= b)

    def plan(self, who, name, places, country, first, days, before, today=None):
        """Fixed now: the pairs, the side of each (by chance, from the test's own number) and the days. Returns (its id, what is wrong)."""
        org = self.x._org(who); self.x.control._may(who, "start"); today = int(time.time()) // 86400 if today is None else today; places = list(dict.fromkeys(p.strip().lower() for p in places if p.strip()))
        usual = {p: self._count(org, p, first - before, first - 1) for p in places}; bad = L.wrong(usual, before, days) + (["past"] if first < today else [])
        if bad: return None, bad
        i = uuid7(); two = L.pairs(usual, i); self.tests[i] = {"org": org, "name": name, "country": country, "pairs": two, "first": first, "last": first + days - 1, "before": before, "days": days, "camps": []}
        self.x._log("adlift.planned", test=i, pairs=len(two), days=days); return i, []

    def places(self, who, i): t = self._mine(who, i); return {"with": [a for a, _ in t["pairs"]], "without": [b for _, b in t["pairs"]]}

    def _reach(self, t, c):
        """The test's places this campaign reaches; one without a place reaches all of its country."""
        out = set()
        for g in c["of"].values():
            if t["country"] in g["who"].get("countries", []): near = (g["who"].get("near") or {}).get("place", "").strip().lower(); out |= {near} if near else {p for x in t["pairs"] for p in x}
        return out & {p for x in t["pairs"] for p in x}

    def use(self, who, i, camp):
        """This campaign is part of the test: it may reach only places that get adverts, and starts with the test."""
        t, c = self._mine(who, i), self.x._mine(who, camp); reach = self._reach(t, c)
        if not reach or reach & {b for _, b in t["pairs"]}: return "places"
        if camp not in t["camps"]: t["camps"].append(camp)
        return ""

    def says(self, who, i, today=None):
        """running, spoiled (another advert of this business reached a place that should have none, or a place with adverts never got any), or core/ad_lift.py result()."""
        t = self._mine(who, i); today = int(time.time()) // 86400 if today is None else today
        if today <= t["last"]: return {"verdict": "running", "until": t["last"]}
        none, got, spent = {b for _, b in t["pairs"]}, set(), 0
        for k, c in self.x.camps.items():
            if c["org"] != t["org"]: continue
            days = next(iter(c["of"].values()))["days"] or [t["first"], t["last"]]
            if days[0] > t["last"] or days[1] < t["first"] or not sum(p["spent"] for p in c["reach"].p.values()): continue
            if self._reach(t, c) & none: return {"verdict": "spoiled", "campaign": k}
            if k in t["camps"]: got |= self._reach(t, c); spent += sum(p["spent"] for p in c["reach"].p.values())
        if got != {a for a, _ in t["pairs"]}: return {"verdict": "spoiled", "campaign": ""}
        rows = [[n for p in pair for n in (self._count(t["org"], p, t["first"] - t["before"], t["first"] - 1), self._count(t["org"], p, t["first"], t["last"]))] for pair in t["pairs"]]
        return {**L.result(rows, t["before"], t["days"], spent), "spent": spent, "pairs": len(rows)}

    def _mine(self, who, i):
        t = self.tests.get(i)
        if not t or t["org"] != self.x._org(who): raise PermissionError("not_yours")
        return t
