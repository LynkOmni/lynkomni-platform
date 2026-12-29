"""Fair and lawful ads (LynkAds, ADS piece 5; improvements 184 and 223), on core/ad_choices.py: an ad about a home, a job, a loan or politics is named
before it is sent. One that shuts out an age, a gender or an area is stopped with the reason, whatever its maker says it is about, until a person at
LynkOmni has looked at the words. Politics waits for the country's own confirmed rules."""
import hashlib, json

from core import ad_choices as CH
from core.regions import country


def texts(brief): return [t for part in (brief.get("words", {}), brief.get("more", {})) for v in part.values() for t in v]


class AdFair:
    def __init__(self, outside): self.x, self.said, self.asks = outside, set(), {}

    def _key(self, org, brief): return org, hashlib.sha256(json.dumps(sorted(texts(brief)), ensure_ascii=False).encode()).hexdigest()
    def seems(self, org, brief):
        """What the words look like, unless a person at LynkOmni has said that these words are not that."""
        return "" if self._key(org, brief) in self.said else CH.looks(texts(brief))

    def wrong(self, org, c, brief, rules=None):
        """(the campaign with what it is about, what is wrong): about is a kind, "none", or nothing said yet."""
        about, seems = c.get("about") or "", self.seems(org, brief); bad = []
        if about not in ("", "none", *CH.FAIR["kinds"]): return c, [[-1, "about", "about"]]
        if not about and seems: bad.append([-1, "about", "looks", seems])
        c = {**c, "looks": seems if about in ("", "none") and seems in CH.FAIR["everybody"] else ""}
        if about == "politics":
            for k in dict.fromkeys(k for g in c["groups"] for k in g["who"].get("countries", [])):
                r = (country(k).get("ads_rules") if rules is None else rules.get(k)) or {}
                if not r.get("confirmed") or "political" in r.get("off", ()): bad.append([-1, "about", "law", k])
        if (about if about in CH.FAIR["everybody"] else c["looks"]):
            for n, g in enumerate(c["groups"]): bad += [[n, "who", "fair", x] for x in CH.shuts(self.x.lists.as_choices(g["who"]))]
        return c, bad

    def permit(self, who, platform):
        """Ask a platform that wants to say yes itself before it shows ads about a home or a loan, or hear how far it is: "yes", "no", "asked", or "" where none is needed."""
        org = self.x._org(who); self.x.control._may(who, "settings"); row = self.x._row(org); a = row["accounts"].get(platform)
        if not a or not any(e.get("asks") for e in CH.FAIR["platforms"].get(platform, [])): return ""
        s = self.x.world[platform].permit(a["ref"], f"permit:{org}:{platform}")["state"]; was = row.setdefault("permits", {}).get(platform)
        if s not in ("yes", "no", "asked"): raise ValueError("state")
        if s != was: row["permits"][platform] = s; self.x._log("adfair.permit", platform=platform, state=s)
        return s

    def ask(self, who, brief):
        """The maker says that the words are about something else: a person at LynkOmni looks. Returns the number, or None when nothing looks like it."""
        org = self.x._org(who); self.x.control._may(who, "draft"); seems = self.seems(org, brief)
        if not seems: return None
        key = self._key(org, brief); had = next((n for n, a in self.asks.items() if a["key"] == key), None)
        if had: return had
        n = len(self.asks) + 1; self.asks[n] = {"key": key, "who": who, "seems": seems, "words": texts(brief), "state": "waits"}; self.x._log("adfair.asked", n=n, seems=seems); return n

    def decide(self, staff, n, other, why):
        """The word of a person at LynkOmni, never of the maker: other is True when the words are about something else. Always with a reason."""
        a = self.asks[n]
        if self.x.p.ad_sales.desk.teams.get(staff) != "staff" or staff == a["who"]: raise PermissionError("staff")
        if a["state"] != "waits": return "gone"
        if not why.strip(): raise ValueError("why")
        a.update(state="other" if other else "same", by=staff, why=why.strip())
        if other: self.said.add(a["key"])
        self.x._log("adfair.decided", n=n, other=other); return ""
