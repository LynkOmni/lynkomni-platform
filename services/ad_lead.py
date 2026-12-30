"""What people meet after an ad, in the cloud (LynkAds, EVERY OPTION piece 1): checked before it starts, sent to each platform as far as it has such a
choice, and changed while the ad runs. On core/ad_lead.py. The log says which parts there are, never a number, a name or a question."""
import time

from core import ad_formats as F, ad_lead as LEAD
from core.ad_campaign import platform_of


class AdLead:
    def __init__(self, outside): self.x = outside

    @staticmethod
    def opens(formats): return {o for f in formats for o in F.FORMAT[f].get("opens", [])}

    def wrong(self, c, lead):
        fs = [f for g in c["groups"] for f in g["formats"]]; lands = {k for g in c["groups"] for k in g["who"].get("countries", [])}
        return [[-1, "lead", *w] for w in LEAD.wrong(lead or {}, LEAD.needs(self.opens(fs), {F.FORMAT[f]["platform"] for f in fs}, lands))] if lead is not None else []

    def of(self, c, k, f):
        a = self.x._row(c["org"])["accounts"].get(platform_of(k), {}); return {**({"as": a["face"]} if a.get("face") else {}), **self._of(c, k, f)}

    def _of(self, c, k, f):
        if not c.get("lead"): return {}
        out = LEAD.sent(c["lead"], platform_of(k), F.FORMAT[f].get("opens", []), {x for g in c["of"].values() for x in g["who"].get("countries", [])})
        if "counts" in out and platform_of(k) not in self.x._row(c["org"]).get("tags", ()): del out["counts"]                     # without its own tag there a platform cannot see it; LynkOmni still counts it
        if "mine" in out:                                                                                                       # the shop's own name where it fits, and the logo that the scan let through
            name = str(self.x._row(c["org"]).get("shop") or ""); logo = [i["id"] for i in self.x.p.images.shown(c["org"], "logo")]; out["mine"] = {**({"name": name} if 0 < len(name) <= LEAD.R["mine"]["name"] else {}), **({"logo": logo[0]} if logo else {})}
            if not out["mine"]: del out["mine"]
        return out

    def face(self, who, platform, ref=None):
        """Which of the business's own pages or profiles speaks in its ads there: the list, and with ref the choice; new ads carry it."""
        self.x.control._may(who, "start"); a = self.x._row(self.x._org(who))["accounts"][platform]; all_ = self.x.world[platform].faces(a["ref"])
        if ref is not None:
            if ref not in {x["ref"] for x in all_}: raise ValueError("face")
            a["face"] = ref; self.x._log("adplatform.face", platform=platform)
        return all_, a.get("face") or (all_[0]["ref"] if all_ else "")

    def answers(self, who, lead_id):
        """What a person answered to the business's own questions; only for the business they answered."""
        x = self.x.leads.get(lead_id); return [list(a) for a in x["answers"]] if x and x["org"] == self.x._org(who) else []

    def old(self, day=None):
        """Answers leave after the days of the register; the customer's record in LynkCRM stays with its own rules."""
        day = int(time.time()) // 86400 if day is None else day
        for x in self.x.leads.values():
            if x.get("answers") and x["day"] + LEAD.FORM["keep_days"] < day: x["answers"] = []

    def change(self, who, i, lead):
        """Another page, button, number, form or greeting while the ad runs. The platforms are asked again; a page of another website waits for the staff look, as every moved link."""
        c = self.x._mine(who, i); self.x.control._may(who, "start")
        if c["over"]: return [[-1, "lead", "ad", "over"]]
        fs = [f for k in c["by"].values() for f in k]; lands = {x for g in c["of"].values() for x in g["who"].get("countries", [])}
        if bad := [[-1, "lead", *w] for w in LEAD.wrong(lead, LEAD.needs(self.opens(fs), {F.FORMAT[f]["platform"] for f in fs}, lands))]: return bad
        page = (lead.get("page") or c["link"]).strip()
        if bad := self.x.waves.wrong(c["org"], c["brief"], page, sorted(lands), 0): return bad
        moved = page != c["link"]; c["lead"] = dict(lead); parts = sorted(k for k, v in lead.items() if v)
        self.x._log("adlead.changed", campaign=i, parts=parts); self.x.control._keep(c["org"], who, "lead", i, 0, 1)
        if moved: old, c["link"] = c["link"], page; c["lands"] = c.get("lands") or old; self.x.link_moved(i, page)
        for k in c["refs"]:
            if c["reach"]._live(k): self.x.steady.due(i, k)
        self.x.turn(i); return []
