"""The last small parts of LynkAds in the cloud (ADS piece 13), on core/ad_rest.py: signs of a copied photo or a borrowed name, the public list of ads, the book of
rights, shops that go without an ad so its effect can be measured, and a practice world for people who learn. Nothing here names a person or decides by itself."""
import time, unicodedata, re

from core import ad_rest as Z
from core.picture_scan import distance
from core.usernames import skeleton


def _bare(x): return skeleton(re.sub(r"[\s._\-·|]", "", unicodedata.normalize("NFKC", x)).lower())
def _day(now): return int(time.time() if now is None else now) // 86400


class AdRest:
    def __init__(self, outside): self.x, self.names, self.rights, self.learning, self.school = outside, {}, {}, set(), None

    # ---- what a person at LynkOmni is told beside an ad (improvement 63)
    def called(self, org, name):
        """The name a business shows; kept here only to compare it with others."""
        self.names[org] = name
    def signs(self, i):
        """["copied"] when another business used this photo first, ["alike"] when its name looks like another's. Signs only."""
        s = self.x.p.ad_sales; a = s.desk.ads[i]; out = []; m = s.media(i)
        ids = [f for f in s.studio.ids(m) if f in dict(s.studio.t.items())] if m else []; prints = self.x.p.images.pics
        def mark(f): return (prints.get(f) or {}).get("fingerprint")
        others = [(f, x) for f, x in s.studio.t.items() if x["org"] != a["advertiser"] and x["what"] == "photo" and not x["gone"]]
        if any(f < g and mark(f) and mark(g) and distance(mark(f), mark(g)) <= Z.R["copies"]["bits"] for g in ids for f, _ in others): out.append("copied")     # ids run with time: the smaller one came first
        me = self.names.get(a["advertiser"])
        if me and any(o != a["advertiser"] and n != me and _bare(n) == _bare(me) for o, n in self.names.items()): out.append("alike")
        return out

    # ---- the public list (improvement 57)
    def public(self, country=None, find="", now=None):
        """Every ad LynkOmni sold that shows or showed in the last year, for anybody to read: who, what it said, where and when, and why one was stopped. Never money,
        numbers or who saw it. An ad nobody approved never stood anywhere, so it is not here."""
        s, d, out = self.x.p.ad_sales, _day(now), []
        for i in s.camp:
            a = s.desk.ads[i]
            if (country and country not in a["countries"]) or a["start"] > d or d - min(a["end"], d) > Z.R["list"]["days"]: continue
            who = self.names.get(a["advertiser"], a["advertiser"])
            if find and find.lower() not in " ".join([who, *a["words"].values()]).lower(): continue
            out.append({"ad": i, "who": who, "words": dict(a["words"]), "countries": sorted(a["countries"]), "from": a["start"], "to": a["end"], "now": a["state"] == "approved" and a["start"] <= d <= a["end"], "stopped": a["rule"]})
        return sorted(out, key=lambda r: (not r["now"], -r["from"], r["ad"]))[:Z.R["list"]["most"]]

    # ---- the book of rights (improvement 77)
    def write(self, who, file, name, kind, made_by="", until=None):
        """Who made a file, how the business may use it, and until which day (days since 1970; None: without an end)."""
        org = self.x._org(who); self.x.control._may(who, "draft"); f = self.x.p.ad_sales.studio.t.get(file)
        if not f or f["org"] != org or f["gone"]: raise ValueError("file")
        if kind not in Z.R["rights"]["kinds"] or not name.strip() or (kind == "bought" and until is None and not made_by.strip()): raise ValueError("right")
        self.rights[file] = {"org": org, "name": name.strip(), "kind": kind, "made_by": made_by.strip(), "until": until}; self.x._log("adfile.right", file=file, kind=kind, until=until)
    def book(self, who, now=None):
        org = self.x._org(who); return Z.book([{"file": f, **{k: v for k, v in r.items() if k != "org"}} for f, r in self.rights.items() if r["org"] == org], _day(now))
    def may_show(self, files, day): return all(Z.right(self.rights[f]["until"], day) != "over" for f in files if f in self.rights)

    # ---- some shops go without it (improvement 48)
    def without(self, who, i, pct):
        """This share of LynkOmni's own shops never shows the ad; only before it has begun, so both groups are the same all through."""
        s = self.x.p.ad_sales; a = s.desk.ads.get(i)
        if not a or s.desk.teams.get(who) != a["advertiser"]: raise PermissionError("not_yours")
        if pct not in Z.R["without"]["choices"]: raise ValueError("share")
        if i in s.camp: return "begun"
        a["without"] = pct; s._log("adsale.without", ad=i, pct=pct); return ""
    def rests(self, i, shop): return Z.rests(i, shop, self.x.p.ad_sales.desk.ads[i].get("without", 0))
    def measured(self, who, i, orders):
        """orders: {shop: orders} from the business's own books, for shops that could have shown it."""
        s = self.x.p.ad_sales; a = s.desk.ads[i]
        if s.desk.teams.get(who) != a["advertiser"]: raise PermissionError("not_yours")
        return Z.compared(orders, {m for m in orders if self.rests(i, m)})

    # ---- practice for a team (improvement 159)
    def practise(self, who, person, on=True):
        """The owner or a manager lets a person learn; a person may always switch it on for themself."""
        if self.x._org(person) != self.x._org(who): raise ValueError("person")
        if who != person or not on: self.x.control._may(who, "settings")
        (self.learning.add if on else self.learning.discard)(person); self.x._log("adteam.practice", on=on)
    def desk(self, who):
        """The LynkAds this person works in: the real one, or a world of its own that sends nothing, spends nothing and writes no event."""
        if who not in self.learning: return self.x
        if self.school is None:
            self.school = type(self.x)(self.x.p); self.school.closed_in = True; self.school._log = lambda what, /, **more: None
        row = self.x._row(self.x._org(who)); mine = self.school._row(self.x._org(who)); mine.update(plan=row["plan"], country=row["country"]); mine["accounts"].update({k: v for k, v in row["accounts"].items() if k not in mine["accounts"]}); return self.school
