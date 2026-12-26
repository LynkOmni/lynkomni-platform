"""One switch at LynkOmni that stops a business or a whole country everywhere (LynkAds, ADS piece 13; improvement 64). A country needs two different people, to stop it
and to open it again; a business one. Nothing is deleted: every ad rests at once, inside LynkOmni and outside, and its owner reads that LynkOmni stopped it."""
WHY = "stopped"


class AdStop:
    def __init__(self, outside): self.x, self.lands, self.orgs, self.asks = outside, set(), set(), {}

    def _staff(self, who):
        if self.x.p.ad_sales.desk.teams.get(who) != "staff": raise PermissionError("staff")
    def _shut(self, i):
        c = self.x.camps[i]; return c["org"] in self.orgs or any(k in self.lands for g in c["of"].values() for k in g["who"].get("countries", []))
    def _all(self): return [i for i in self.x.camps if self._shut(i) != (WHY in self.x.camps[i]["why"]) and self.x.rest(i, WHY, self._shut(i))]
    def hold(self, i):
        """A new ad where everything is stopped rests before it shows once."""
        return self._shut(i) and self.x.rest(i, WHY)

    def ask(self, staff, kind, what, on, why):
        """on: stop it; else open it again. A business is done at once; a country waits for a second person. Returns the number that waits, or None when it is done."""
        self._staff(staff)
        if kind not in ("business", "country") or not str(what).strip(): raise ValueError("what")
        if not why.strip(): raise ValueError("why")
        if (what in (self.lands if kind == "country" else self.orgs)) == on: return None                                           # it is so already
        if kind == "business": self._do(kind, what, on, [staff], why); return None
        if n := next((n for n, a in self.asks.items() if a["what"] == what and a["on"] == on and a["state"] == "waits"), None): return n
        n = len(self.asks) + 1; self.asks[n] = {"what": what, "on": on, "by": staff, "why": why.strip(), "state": "waits"}; self.x._log("adstop.asked", n=n, country=what, on=on); return n

    def answer(self, staff, n, yes):
        """The second person, never the one who asked: "" when done, else why not."""
        self._staff(staff); a = self.asks[n]
        if a["state"] != "waits": return "gone"
        if yes and staff == a["by"]: return "second"
        a.update(state="yes" if yes else "no", second=staff)
        if yes: self._do("country", a["what"], a["on"], [a["by"], staff], a["why"])
        else: self.x._log("adstop.refused", n=n)
        return ""

    def _do(self, kind, what, on, people, why):
        s = self.lands if kind == "country" else self.orgs; (s.add if on else s.discard)(what); self.x._log("adstop.on" if on else "adstop.off", kind=kind, what=what, by=people); return self._all()

    def waiting(self, staff): self._staff(staff); return [{"n": n, **a} for n, a in self.asks.items() if a["state"] == "waits"]
    def shuts(self, land, org=""): return land in self.lands or org in self.orgs
