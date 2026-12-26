"""Launches over many countries and the head office's locks in the cloud (LynkAds; build section 12), on core/ad_world.py. A launch holds no money:
each wave becomes a campaign of its own on its day (services/ad_outside.py), and after one that went wrong the next waits for a person."""
import time

from contract.tools.validate_contract import uuid7
from core import ad_where as WH, ad_campaign as K, ad_world as W


class AdWorld:
    def __init__(self, outside): self.x, self.brands, self.runs, self.team = outside, {}, {}, {}

    # ---- what the head office locks
    def lock(self, who, must=(), never=(), sites=(), most=None):
        """Only the owner. It counts for every advert sent from now on; those that run stay as they are."""
        org = self.x._org(who); self.x.control._may(who, "settings"); sites = [s.strip().lower() for s in sites]
        if len(must) > W.W["words"] or len(never) > W.W["words"] or any(W.host("https://" + s) != s for s in sites) or any(type(n) is not int or n < K.C["least"] for n in (most or {}).values()): raise ValueError("lock")
        self.brands[org] = {"must": list(must), "never": list(never), "sites": sites, "most": dict(most or {})}; self.x._log("adworld.locked", words=len(must) + len(never), sites=len(sites), countries=len(most or {}))

    def wrong(self, org, brief, link, countries, total):
        b = self.brands.get(org)
        if not b: return []
        run = {}
        for c in self.x.camps.values():
            if c["org"] == org:
                for k in {k for g in c["of"].values() for k in g["who"].get("countries", [])}: run[k] = run.get(k, 0) + self.x._whole(c)
        say = [t for w in (brief["words"], brief.get("more", {})) for v in w.values() for t in v]
        return [[-1, "brand", *e] for e in W.brand_wrong(b, say, link, countries, total, run)]

    def place(self, who, person, countries):
        """The owner gives a person the countries they work in; None is every country."""
        org = self.x._org(who); self.x.control._may(who, "settings")
        if self.x._org(person) != org: raise PermissionError("not_yours")
        if countries is None: self.team.pop((org, person), None)
        else: self.team[(org, person)] = set(countries)
        self.x.control._keep(org, who, "countries", "", None, len(countries or ()), person=person)

    def covers(self, who, org, countries):
        mine = self.team.get((org, who)); return mine is None or set(countries) <= mine

    # ---- waves
    def launch(self, who, c, brief, waves, most=None, link="", today=None):
        """c: a campaign as in core/ad_campaign.py; its countries come from the waves. Everything is checked for every wave before the first one
        starts. Returns (the launch's id, what is wrong). Its whole total goes through services/ad_control.py start() like any other."""
        org = self.x._org(who); today = int(time.time()) // 86400 if today is None else today; bad = [[n, "waves", e] for n, e in W.waves_wrong(waves, c["total"], c["end"] - c["start"] + 1)]
        if bad: return None, bad
        cents = W.money(c["total"], waves)
        for n, w in enumerate(waves): bad += [e for e in self._bad(org, who, self._camp(c, waves, cents, n, c["start"] + w["after"]), brief, link, today) if e not in bad]
        if bad: return None, bad
        i = uuid7(); self.runs[i] = {"org": org, "who": who, "c": c, "brief": brief, "link": link, "waves": [dict(w) for w in waves], "cents": cents, "most": most, "camps": [], "anyway": False, "off": False, "why": ""}
        self.x._log("adworld.launched", launch=i, waves=len(waves), total=c["total"]); self._open(i, today)
        if not self.runs[i]["camps"]: why = self.runs.pop(i)["why"]; return None, [[0, "waves", why]]
        return i, []

    def _camp(self, c, waves, cents, n, start):
        return {**c, "name": f"{c['name']} {n + 1}", "total": cents[n], "start": start, "groups": [{**g, "who": WH.only(g["who"], waves[n]["countries"])} for g in c["groups"]]}
    def _bad(self, org, who, c, brief, link, today):
        out = K.problems(c, today) + self.wrong(org, brief, link, c["groups"][0]["who"]["countries"], c["total"])
        return out + self.x.fair.wrong(org, c, brief)[1] + ([] if self.covers(who, org, c["groups"][0]["who"]["countries"]) else [[-1, "who", "country"]])

    def _open(self, i, today):
        r = self.runs[i]; n = len(r["camps"]); c = self._camp(r["c"], r["waves"], r["cents"], n, max(today, r["c"]["start"] + r["waves"][n]["after"]))
        try: k, bad, _ = self.x.campaign(r["who"], c, r["brief"], r["link"], today=today)
        except (ValueError, PermissionError) as e: k, bad = None, [[-1, "start", str(e)]]                       # no room under a ceiling or the plan, or the person has left: a person looks
        if not k: r["why"] = str(bad[0][2]) if bad else "formats"; r["anyway"] = False; return ""
        r["camps"].append(k); r.update(anyway=False, why=""); self.x._log("adworld.wave", launch=i, wave=n + 1, campaign=k); return k

    def state(self, who, i, today=None):
        """{step, why, waves: [{countries, cents, day, campaign}]}: step is done, wait, held or off."""
        r = self._mine(who, i); s = self._step(r, int(time.time()) // 86400 if today is None else today)
        return {"step": "off" if r["off"] else "held" if r["why"] else "wait" if s[0] == "open" else s[0], "why": r["why"] or s[1],
                "waves": [{"countries": w["countries"], "cents": r["cents"][n], "day": r["c"]["start"] + w["after"], "campaign": r["camps"][n] if n < len(r["camps"]) else ""} for n, w in enumerate(r["waves"])]}

    def _step(self, r, today):
        c = self.x.camps[r["camps"][-1]]; p = c["reach"].p.values()
        x = {"spent": sum(k["spent"] for k in p), "results": sum(v.get("results", 0) for v in c["seen"].values()), "states": [k["state"] for k in p], "stopped": c["reach"].stopping or "security" in c["why"]}
        last = W.went(x, r["most"]) if today >= r["c"]["start"] + (r["waves"][len(r["camps"])]["after"] if len(r["camps"]) < len(r["waves"]) else 0) else ""     # judged on the day the next one is due
        return W.step(r["waves"], len(r["camps"]), r["c"]["start"], today, last, r["anyway"])

    def run(self, shop, today):
        """Once a day: the waves that start, and those that wait for a person."""
        out = []
        for i, r in self.runs.items():
            if r["off"] or r["why"] or self.x._row(r["org"])["shop"] != shop or today > r["c"]["end"]: continue
            s, why = self._step(r, today)
            if s == "open": k = self._open(i, today); out.append({"launch": i, "wave": len(r["camps"]) + (not k), "did": "started" if k else "held", "why": r["why"]})
            elif s == "held": r["why"] = why; out.append({"launch": i, "wave": len(r["camps"]) + 1, "did": "held", "why": why})
        return out

    def go_on(self, who, i, today=None):
        """A person starts the next countries now, whatever the reason was."""
        r = self._mine(who, i); self.x.control._may(who, "start"); today = int(time.time()) // 86400 if today is None else today
        if r["off"] or len(r["camps"]) == len(r["waves"]) or today > r["c"]["end"]: return "over"
        r["why"] = ""; return "" if self._open(i, today) else r["why"]

    def call_off(self, who, i):
        """No more countries, and those that started stop too. Returns the platforms that have not said yes yet, by campaign."""
        r = self._mine(who, i); self.x.control._may(who, "stop"); r["off"] = True; self.x._log("adworld.off", launch=i)
        return {k: n for k in r["camps"] if (n := self.x.stop(who, k))}

    def _mine(self, who, i):
        r = self.runs.get(i)
        if not r or r["org"] != self.x._org(who): raise PermissionError("not_yours")
        return r
