"""One campaign on every platform, in the cloud (LynkAds; build section 12), on core/ad_formats.py and core/ad_reach.py and the platforms of
services/ad_platforms.py. It works for a business that uses nothing else of LynkOmni: orders come from LynkCart and LynkPOS when those are
joined, and otherwise from the business's own shop through order(). The log holds codes and whole numbers, never an advert's words."""
import time

from contract.tools.validate_contract import uuid7
from core import ad_formats as F, ad_reach as Q
from core.regions import enabled
from services.ad_platforms import AdPlatformDown, SandboxAdPlatform
from services.control import COMPANY


class AdOutside:
    def __init__(self, platform, platforms=None):
        self.p = platform
        self.world = platforms or {k: SandboxAdPlatform(k) for k in F.PLATFORM if k != "lynkomni"}
        self.orgs, self.camps, self.orders = {}, {}, {}

    def _log(self, what, **more): self.p.c.store.append(COMPANY, "server", what, more)
    def _org(self, who):
        o = self.p.ad_sales.desk.teams.get(who)
        if not o or o == "staff": raise PermissionError("not_yours")
        return o
    def _row(self, org): return self.orgs.setdefault(org, {"plan": "free", "country": "RW", "accounts": {}, "limit": None})

    def business(self, org, plan="free", country="RW", limit=None):
        """The business's plan, country and its own ceiling for all campaigns together (US cents; only its owner raises it)."""
        self._row(org).update(plan=plan, country=country, limit=limit)

    def live(self, country):
        """The platforms open in this country now."""
        return [k for k in self.world if enabled(country, "ads_outside")]

    # ---- connecting
    def connect(self, who, k, account_ref):
        o = self._row(self._org(who))
        if k not in self.live(o["country"]): return "coming"
        if k not in o["accounts"] and not F.may_join(o["plan"], o["accounts"]): return "plan"
        try: r = self.world[k].join(who, account_ref)
        except AdPlatformDown: return "down"
        if not r["ok"]: return "refused"
        o["accounts"][k] = {"ref": account_ref, "currency": r["currency"], "rate": r["per_cent"]}
        self._log("adplatform.connected", platform=k); return ""

    def leave(self, who, k):
        """Off again: its campaigns are asked to stop first, and it goes when each has said so."""
        org = self._org(who); used = [c for c in self.camps.values() if c["org"] == org and k in c["reach"].p and c["reach"].p[k]["state"] not in ("stopped", "failed")]
        if used: return "running"
        self._row(org)["accounts"].pop(k, None); self._log("adplatform.left", platform=k); return ""

    # ---- before sending: what fits where
    def plan(self, who, brief, refused=()):
        """{format: what the brief misses} for every format open to this business, and what is not open yet and why."""
        o = self._row(self._org(who)); live, mine = self.live(o["country"]), list(o["accounts"])
        return {"ready": F.spread(brief, o["plan"], live, mine, refused), "closed": {f: s for f in F.FORMAT if (s := F.status(f, o["plan"], live, mine, refused)) != "open"}}

    # ---- a campaign
    def start(self, who, name, brief, formats, total, weights=None, link="", refused=()):
        """Send one campaign. Returns (its id, {format: what it misses}); a format that misses something is left out and named."""
        org = self._org(who); o = self._row(org); ready = self.plan(who, brief, refused)["ready"]
        left = {f: ready.get(f, [["format", "closed", 0]]) for f in formats if ready.get(f, 1)}
        good = [f for f in formats if f not in left and F.FORMAT[f]["platform"] != "lynkomni"]
        if not good: return None, left
        if total <= 0: raise ValueError("budget")
        if o["limit"] is not None and sum(self._most(c) for c in self.camps.values() if c["org"] == org) + total > o["limit"]: raise ValueError("ceiling")
        n = F.limit(o["plan"], "running")
        if 0 <= n <= sum(c["org"] == org and not c["over"] for c in self.camps.values()): raise ValueError("plan")
        by = {}
        for f in good: by.setdefault(F.FORMAT[f]["platform"], []).append(f)
        w = {k: (weights or {}).get(k, 1) for k in by}
        i = uuid7()
        self.camps[i] = {"org": org, "name": name, "brief": brief, "by": by, "link": link, "reach": Q.Reach(total, Q.split(total, w)), "refs": {}, "keys": {}, "n": 0, "seen": {}, "over": False, "diff": {}, "stop_at": None}
        self._log("adreach.started", campaign=i, platforms=sorted(by), total=total)
        self.turn(i); return i, left

    def _most(self, c): return sum(c["reach"].held(k) for k in c["reach"].p) if c["over"] else c["reach"].total

    def _adverts(self, i, k):
        c = self.camps[i]
        return [{"format": f, "words": {p: c["brief"]["words"].get(p, []) for p in F.FORMAT[f]["words"]}, "files": [a.get("id") for a in c["brief"]["files"]], "link": f"{c['link']}?ad={i}.{k}" if c["link"] else ""} for f in c["by"][k]]

    def _units(self, c, k, cents): return Q.abroad(cents, self._row(c["org"])["accounts"][k]["rate"])
    def _cents(self, c, k, units):
        a, b = self._row(c["org"])["accounts"][k]["rate"]
        return -(-units * b // a)                                                    # rounded up: what was spent is never made to look smaller

    def turn(self, i):
        """Ask what must be asked, again with the same key where an answer never came, and take in the answers."""
        c = self.camps[i]; r = c["reach"]
        for k, cents in r.ask(): c["n"] += 1; c["keys"][k] = (f"{i}:{c['n']}", cents)
        for k in list(c["keys"]):
            key, cents = c["keys"][k]
            try:
                if k in c["refs"]: a = self.world[k].set_limit(c["refs"][k], key, self._units(c, k, cents))
                else: a = self.world[k].put(self._row(c["org"])["accounts"][k]["ref"], key, self._adverts(i, k), self._units(c, k, cents))
            except AdPlatformDown: continue
            del c["keys"][k]
            if a.get("ref"): c["refs"][k] = a["ref"]
            r.answer(k, "refused" not in a, a.get("refused", ""))
            self._log("adreach.answered", campaign=i, platform=k, ok="refused" not in a, why=a.get("refused", ""))
        if r.stopping and not c["keys"] and all(x["state"] in ("stopped", "failed") for x in r.p.values()): c["over"] = True

    def look(self, i):
        """Read every platform; a closed account leaves, a difference from what was agreed is kept for a person to see."""
        c = self.camps[i]; r = c["reach"]; c["diff"] = {}
        for k, ref in c["refs"].items():
            try: a = self.world[k].look(ref)
            except AdPlatformDown: c["seen"].setdefault(k, {})["late"] = True; continue
            c["seen"][k] = {**a, "late": False}; r.spent(k, self._cents(c, k, a["spent"]))
            if a["state"] == "blocked" and r.p[k]["state"] != "failed": c["keys"].pop(k, None); r.lose(k, a["why"]); self._log("adreach.lost", campaign=i, platform=k, why=a["why"])
            elif r.p[k]["asked"] is None and a["limit"] != self._units(c, k, r.p[k]["has"]) and a["state"] != "blocked": c["diff"][k] = {"agreed": self._units(c, k, r.p[k]["has"]), "there": a["limit"]}

    def day(self, i):
        """Once a day: look, move a little from the dearest to the cheapest result, and ask."""
        self.look(i); c = self.camps[i]
        m = c["reach"].move({k: v.get("results", 0) for k, v in c["seen"].items() if not v.get("late")})
        if m: self._log("adreach.moved", campaign=i, source=m[0], to=m[1], cents=m[2])
        self.turn(i); return m

    def put_right(self, who, i, k):
        """The one button for a difference: the limit LynkAds agreed is asked for again."""
        c = self._mine(who, i); 
        if k not in c["diff"]: return "nothing"
        c["n"] += 1; c["reach"].p[k]["asked"] = c["reach"].p[k]["has"]; c["keys"][k] = (f"{i}:{c['n']}", c["reach"].p[k]["has"]); self.turn(i); return ""

    def _mine(self, who, i):
        c = self.camps.get(i)
        if not c or c["org"] != self._org(who): raise PermissionError("not_yours")
        return c

    def stop(self, who, i, now=None):
        """Everywhere at once. Returns the platforms that have not said yes yet, by name: those are never shown as stopped."""
        c = self._mine(who, i)
        if c["stop_at"] is None: c["stop_at"] = int(time.time() if now is None else now); c["reach"].stop(); self._log("adreach.stopping", campaign=i)
        for _ in range(2): self.turn(i)                                              # a raise that was still open is answered first, then taken to nothing
        return self.not_stopped(i)

    def not_stopped(self, i): return [k for k, x in self.camps[i]["reach"].p.items() if x["state"] not in ("stopped",) and not (x["state"] == "failed" and k not in self.camps[i]["refs"])]

    def crisis(self, who, word="", product=""):
        """One word or product out of every campaign everywhere: {campaign: platforms that have not answered yet}."""
        org, out = self._org(who), {}
        for i, c in self.camps.items():
            text = " ".join(x for t in c["brief"]["words"].values() for x in t).casefold()
            if c["org"] == org and not c["over"] and ((word and word.casefold() in text) or (product and product in c["brief"]["products"])): out[i] = self.stop(who, i)
        return out

    # ---- orders and one honest count
    def order(self, org, order_id, code, state="confirmed"):
        """A confirmed sale, or its return. code: the ad code of the link the order began from ("" for none). The same order counts once."""
        self.orders.setdefault(org, {})[order_id] = {"id": order_id, "code": code, "state": state}

    def truth(self, who, i):
        c, org = self._mine(who, i), self._org(who)
        rows = [{"id": o["id"], "by": o["code"].split(".", 1)[1] if o["code"].startswith(i + ".") else "", "state": o["state"]} for o in self.orders.get(org, {}).values()]
        return Q.truth(rows, {k: v.get("claimed", 0) for k, v in c["seen"].items()})

    def report(self, who, i):
        c = self._mine(who, i); r = c["reach"]
        return {"total": r.total, "most": self._most(c), "spent": sum(x["spent"] for x in r.p.values()), "over": c["over"],
                "platforms": {k: {**x, "late": bool(c["seen"].get(k, {}).get("late")), "results": c["seen"].get(k, {}).get("results", 0), "adverts": {f: w for f, w in c["seen"].get(k, {}).get("adverts", {}).items() if w}} for k, x in r.p.items()}}
