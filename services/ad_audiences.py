"""Saved audiences and how many people an audience holds (ADS piece 2; improvements 162 and 163). An audience is only where an ad shows and who sees it
(the fields of catalog/ad-choices.v1.json), under a name of the business; it never holds a person. A change names every running ad it touches first and
does nothing before the yes; a platform that cannot keep to the new one stops there, so nothing widens in silence."""
import copy

from core import ad_campaign as K, ad_choices as CH, ad_where as W


class AdAudiences:
    def __init__(self, outside): self.x, self.all, self.n = outside, {}, 0

    def _mine(self, who, i):
        a = self.all.get(i); org = self.x._org(who)
        if not a or a["org"] != org or not (a["shared"] or a["by"] == who or self.x.control.role(who) in ("owner", "manager")): raise ValueError("audience")
        return a

    def _good(self, name, seen):
        if not name.strip(): raise ValueError("name")
        if bad := K.who_wrong(seen): raise ValueError(bad[0][1])

    def save(self, who, name, seen):
        """Kept for this person until it is shared with the team. Returns its id, or "twice" when the business has one with this name already."""
        self.x.control._may(who, "draft"); self._good(name, seen); org = self.x._org(who)
        if any(a["org"] == org and W.fold(a["name"]) == W.fold(name) for a in self.all.values()): return "twice"
        self.n += 1; i = f"aud{self.n}"; self.all[i] = {"org": org, "by": who, "name": name.strip(), "who": copy.deepcopy(seen), "shared": False}; return i

    def rows(self, who):
        """What this person may use: own ones and those shared with the team, by name."""
        org = self.x._org(who); big = self.x.control.role(who) in ("owner", "manager")
        return sorted(({"id": i, "name": a["name"], "shared": a["shared"], "mine": a["by"] == who, "runs": len(self.used(i))} for i, a in self.all.items() if a["org"] == org and (a["shared"] or a["by"] == who or big)), key=lambda r: (W.fold(r["name"]), r["id"]))

    def use(self, who, i): return copy.deepcopy(self._mine(who, i)["who"])
    def share(self, who, i, on=True): self.x.control._may(who, "draft"); self._mine(who, i)["shared"] = bool(on)

    def used(self, i): return [c for c, v in self.x.camps.items() if v["org"] == self.all[i]["org"] and not v["over"] and not v["reach"].stopping and any(o.get("aud") == i for o in v["of"].values())]

    def touches(self, who, i, new):
        """The running ads a change would touch, before anything happens: [{campaign, name, stops: {platform: [[choice, why]]}}]."""
        org = self._mine(who, i)["org"]; out = []
        for c in self.used(i):
            v = self.x.camps[c]; stops = {K.platform_of(k): m for k, o in v["of"].items() if o.get("aud") == i and v["reach"]._live(k) and (m := self.x.lists.turned(org, K.platform_of(k), {**new, **CH.money(v)}, v.get("goal", ""))[2])}
            out.append({"campaign": c, "name": v["name"], "stops": stops})
        return out

    def change(self, who, i, new, yes=()):
        """yes: the running ads seen and agreed to, exactly those of touches(). Returns "" when done, or what is touched when the yes is missing or no longer fits."""
        a = self._mine(who, i); self._good(a["name"], new)
        if self.x.control._may(who, "budget") != "yes": raise PermissionError("role")
        now = self.touches(who, i, new)
        if sorted(yes) != sorted(t["campaign"] for t in now): return now
        wait = not CH.leaves(a["who"], new); a["who"] = copy.deepcopy(new)
        for t in now:
            c = self.x.camps[t["campaign"]]; r = c["reach"]
            for k, o in c["of"].items():
                if o.get("aud") != i or not r._live(k): continue
                if K.platform_of(k) in t["stops"]:
                    r.drop(k); continue
                c["of"][k] = {**o, "who": copy.deepcopy(new)}
                if k in c["refs"]: self.x.steady.due(t["campaign"], k, wait)
            if c.get("button"): c["button"]["seen"] = copy.deepcopy(new)
            if not any(r._live(k) for k in r.p): self.x.rest(t["campaign"], "no_area")
            for _ in range(2): self.x.turn(t["campaign"])                                # what one platform lets go is asked for at the others right after
        self.x.control._keep(a["org"], who, "audience", "", 0, len(now), name=a["name"]); return ""

    # ---- how many people
    def size(self, who, seen, goal=""):
        """How many people each connected platform says: {platform: [low, high], or None where it gives no figure}. A platform that cannot keep to the
        choice is not in it; LynkOmni follows nobody and counts no people."""
        return {p: x["people"] for p, x in self.look(who, seen, goal).items()}

    def look(self, who, seen, goal=""):
        """What each connected platform makes of an audience: {platform: {"people": its own count or None, "each": what it says one result costs or
        None, "less": what it takes only a part of}}. A platform that cannot keep to it is not there."""
        org = self.x._org(who); out = {}
        for p, a in sorted(self.x._row(org)["accounts"].items()):
            own, less, no = self.x.lists.turned(org, p, seen, goal)
            if not no: out[p] = {"people": self.x.world[p].size(a["ref"], own, goal), "each": self.x.world[p].result_costs(a["ref"], own, goal), "less": less}
        return out

    def changes(self, who, seen, new, goal=""):
        """What a choice costs before it is made (improvement 215): {platform: {"people": [before, after], "each": [before, after], "gone": True when
        the platform would drop out}}; a figure no platform gives stays None."""
        a, b = self.look(who, seen, goal), self.look(who, new, goal)
        return {p: {"people": [x["people"], b.get(p, {}).get("people")], "each": [x["each"], b.get(p, {}).get("each")], "gone": p not in b} for p, x in a.items()}
