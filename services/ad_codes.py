"""Codes on paper (LynkAds, ADS piece 10; improvement 202): a flyer, a bag or a poster has a code of its own that leads to the ad's page. Each counts its own scans
and orders and nobody is followed. Where the platform makes such a code itself (a Snapcode) its own picture is used, never a drawing of ours."""
from core.ad_campaign import platform_of
from services.ad_platforms import AdPlatformDown


class AdCodes:
    def __init__(self, outside): self.x, self.codes = outside, {}

    def make(self, who, i, name, k=""):
        """A code for one place of campaign i. k: the platform whose own code it shall be, "" for an ordinary one. Returns the code's row, or what is wrong."""
        c = self.x._mine(who, i); self.x.control._may(who, "draft"); name = name.strip()
        if not 1 <= len(name) <= 80: raise ValueError("name")
        if not c["link"]: return "link"
        mine = [r for r in self.codes.values() if r["camp"] == i]
        if any(r["name"].casefold() == name.casefold() for r in mine): return "twice"
        if len(mine) >= 200: return "many"
        code = f"{i}.print~{len(mine) + 1}"; r = {"code": code, "camp": i, "name": name, "link": f"{c['link']}{'&' if '?' in c['link'] else '?'}ad={code}", "picture": None, "scans": 0}
        if k:
            if k not in c["refs"]: raise ValueError("platform")
            try: a = self.x.world[platform_of(k)].printed(self.x._row(c["org"])["accounts"][platform_of(k)]["ref"], f"print:{code}", r["link"])
            except AdPlatformDown: return "later"
            if not a: return "none"
            r["picture"] = a["picture"]
        self.codes[code] = r; self.x._log("adcode.made", campaign=i, code=code, platform=platform_of(k) if k else ""); return dict(r)

    def scanned(self, code):
        """The page was opened from this code: one more, and nothing about who it was."""
        if code in self.codes: self.codes[code]["scans"] += 1

    def rows(self, who, i):
        """[{name, scans, orders}], the most orders first: orders only as LynkOmni's own books confirm them, returned ones taken off."""
        org = self.x._mine(who, i)["org"]; sold = [o["code"] for o in self.x.orders.get(org, {}).values() if o["state"] == "confirmed"]
        return sorted(({**{k: r[k] for k in ("code", "name", "link", "picture", "scans")}, "orders": sold.count(c)} for c, r in self.codes.items() if r["camp"] == i), key=lambda r: (-r["orders"], -r["scans"], r["code"]))
