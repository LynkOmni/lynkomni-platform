"""The one button in the cloud (LynkAds; owner 25 December 2026, project doc ONE BUTTON; build section 12), on core/ad_areas.py: On LynkOmni, Outside
LynkOmni or Everywhere, with every area ticked that can be used. A campaign sent this way is an ordinary campaign of services/ad_outside.py: the same
budget, roles, second person, staff look and history. Here lives only which areas it may use, and how that changes while it runs."""
import time

from core import ad_areas as B, ad_campaign as K, ad_formats as F, ad_learn as L, ad_reach as Q, ad_sales as S
from core.ad_campaign import C as CAMP
from core.regions import enabled


class AdButton:
    def __init__(self, outside): self.x, self.list, self.sets, self.locks, self.notes, self.said = outside, B.listed(), {}, {}, {}, {}

    # ---- the list
    def _ctx(self, org, country, seen=None, goal=""):
        """seen: who the business chose to see it; a platform that cannot keep to it is not used (core/ad_choices.py)."""
        cannot = sorted(p for p in {a["platform"] for a in self.list} if self.x.lists.turned(org, p, seen, goal)[2]) if seen else []
        o = self.x._row(org); booked, ask = self.x.agreed(org); return {"lands": list((seen or {}).get("countries") or [country]), "cannot": cannot, "booked": booked, "ask": ask, "plan": o["plan"], "live": self.x.live(o["country"]), "mine": list(o["accounts"]), "refused": [], "on": enabled(country, "ads"), "locked": sorted(self.locks.get(org, set()))}

    def areas(self, who, brief, off=(), country=None, seen=None, goal=""):
        """Every area with its reason when it cannot be used, and whether it is ticked."""
        org = self.x._org(who); return B.rows(self.list, brief, self._ctx(org, country or self.x._row(org)["country"], seen, goal), off)

    def lock(self, who, what, on=True):
        """An area, or "group:...", that the owner or the head office closes for good; it stops in running adverts too."""
        org = self.x._org(who); self.x.control._may(who, "settings")
        if not any(what in (a["id"], f"group:{a['group']}") for a in self.list): raise ValueError("area")
        now = self.locks.setdefault(org, set()); was = what in now
        if was == on: return
        now.add(what) if on else now.discard(what); self.x.control._keep(org, who, "area_lock", "", int(was), int(on), area=what)
        for i, c in self.x.camps.items():
            if c["org"] == org and c["button"] and not c["over"]: self._apply(i)

    def keep_set(self, who, name, side, off):
        """My usual places, under a name of the business."""
        s = self.sets.setdefault(self.x._org(who), {}); self.x.control._may(who, "start"); name = name.strip()
        if not name or side not in B.SIDES: raise ValueError("set")
        if name not in s and len(s) >= B.A["sets"]: return "many"
        s[name] = {"side": side, "off": sorted(off)}; return ""

    # ---- the money
    def paid(self, org, but=None):
        """What is paid ahead for LynkOmni's own places and not promised to another campaign yet; with a signed agreement, what its limit leaves."""
        sales = self.x.p.ad_sales
        if org in sales.terms: return max(0, sales.terms[org] - sales._owes(org))
        n = sales.purse(org).free()
        for i, c in self.x.camps.items():
            if c["org"] != org or c["over"] or i == but: continue
            for k, x in c["reach"].p.items():
                if K.platform_of(k) == "lynkomni" and x["state"] != "failed": n -= max(0, (c["reach"].kept or {}).get(k, x["want"]) - self._held(c, k))
        return max(0, n)

    def _held(self, c, k):
        if k not in c["refs"]: return 0
        h = self.x.p.ad_sales.purse(c["org"]).held; return sum(h.get(i, 0) for i in self.x.world["lynkomni"].camps[c["refs"][k]]["ads"])

    def known(self, org, today): return {k: v[:2] for k, v in L.base(self.x._runs(org), today).items()}

    def _best(self, ids, brief, goal, c):
        return B.best(self.list, ids, [f for f, m in F.spread(brief, c["plan"], c["live"], c["mine"], c["refused"], c["booked"], c["ask"]).items() if not m], CAMP["own"], goal)

    def _share(self, org, ids, brief, goal, total, country, today, much=(), known=None, but=None, tops=()):
        """({platform: cents}, platforms that wait for results, what each is sent, cents that need a payment ahead first)."""
        formats, fit = self._best(ids, brief, goal, self._ctx(org, country)); sent = B.sent(self.list, ids, formats); order = B.best_first(list(sent), self.known(org, today) if known is None else known, fit)
        cents, later, over = B.share(total, order, dict(much), self.paid(org, but), CAMP["least"], S.P["day_min"])
        if tops and cents and sum(cents.values()) == total:
            t = {k: n for k, n in dict(tops).items() if k in cents}
            if "lynkomni" in cents: t["lynkomni"] = min(t.get("lynkomni", total), self.paid(org, but))
            cents = B.capped(cents, t)
        return cents, later, sent, over

    def estimate(self, who, brief, total, days, off=(), goal="visits", country=None, much=(), today=None, tops=(), seen=None):
        """What the budget may bring for each of the three choices, side by side: {side: {areas, cents, seen, clicks, results, silent (platforms that
        give no estimate), later, pay (what must be paid ahead first), least}} and the one recommendation."""
        org = self.x._org(who); country = country or self.x._row(org)["country"]; today = int(time.time()) // 86400 if today is None else today
        rows = self.areas(who, brief, off, country, seen, goal); known = L.base(self.x._runs(org), today); out = {}
        idx = [x["index"] for x in self.x.p.ad_sales.countries([country]).values()] or [100]; at = {a["id"]: a["stream"] for a in self.list}
        for side in B.SIDES:
            ids = B.chosen(rows, side); cents, later, sent, pay = self._share(org, ids, brief, goal, total, country, today, much, {k: v[:2] for k, v in known.items()}, tops=tops); parts, silent, crowd = [], [], []
            for k, n in cents.items():
                if k == "lynkomni": parts.append(B.own_estimate(n, {at[p] for p in sent[k]["places"]}, idx)); continue
                acc = self.x._row(org)["accounts"][k]; g = self.x.world[k].guess(acc["ref"], [{"format": f, "without": sent[k]["without"]} for f in sent[k]["formats"]], Q.abroad(n, acc["rate"]))
                parts.append(g) if g else silent.append(k); crowd.append((g or {}).get("people"))
            streams = {at[p] for p in sent.get("lynkomni", {}).get("places", [])}
            out[side] = {"areas": len(ids), "cents": cents, **B.together(parts), "people": B.people(crowd), "results": L.guess(known, cents, days) if cents else None, "silent": silent, "later": later, "pay": pay, "least": B.least(streams, days, S.P["day_min"]) if side == "in" else CAMP["least"]}
        out["advice"] = list(B.advice({k: v[:2] for k, v in known.items()}, self.x._row(org)["accounts"])); return out

    def right(self, who, today=None):
        """How right the earlier estimates were: [inside the range, finished campaigns that had one]."""
        org = self.x._org(who); r = [g["low"] <= g["got"] <= g["high"] for i, c in self.x.camps.items() if c["org"] == org and c["over"] and c.get("guess") and (g := self.x.guess_checked(i))]
        return [sum(r), len(r)]

    # ---- sending
    def send(self, who, brief, side, total, days, off=(), goal="visits", name="", category="other", media=None, lang="en", link="", country=None, much=(), tops=(), pace=False, today=None, seen=None, about=None):
        """One press. Returns (its id, what is wrong). A choice that needs money paid ahead first says how much; nothing is sent then."""
        org = self.x._org(who); country = country or self.x._row(org)["country"]; today = int(time.time()) // 86400 if today is None else today
        if side not in B.SIDES: raise ValueError("side")
        seen = {**(seen or {}), "countries": [country]}; rows = self.areas(who, brief, off, country, seen, goal); ids = B.chosen(rows, side)
        if not ids: return None, [[-1, "areas", "none"]]
        if any(n < CAMP["least"] for n in dict(tops).values()): return None, [[-1, "most", "least"]]
        cents, later, sent, pay = self._share(org, ids, brief, goal, total, country, today, much, tops=tops)
        if not cents or pay or (sum(cents.values()) < total and not tops): return None, [[-1, "paid", pay or total]] if pay else [[-1, "total", "least"]]
        own = [f for f in self.x.plan(who, brief)["ready"] if f in CAMP["own"] and not self.x.plan(who, brief)["ready"][f]][:1]; formats = [f for k in cents for f in (own if k == "lynkomni" else sent[k]["formats"])]; text = brief["words"]["text"][0]
        button = {"side": side, "off": sorted(off), "past": [], "list": [dict(a) for a in self.list], "sent": sent, "later": later, "goal": goal, "country": country, "much": dict(much), "had": {}, "small": [], "why": {}, "tops": dict(tops), "seen": seen}
        i, bad, _ = self.x.campaign(who, {"name": name or text[:40], "about": about, "goal": goal, "total": total, "start": today, "end": today + days - 1, "pace": pace, "groups": [{"formats": formats, "weight": 1, "hours": [], "who": seen}]}, brief, link,
                                    inside={"category": category, "words": {lang: text}, "media": media}, today=today, shared=cents, button=button)
        if i:
            r = self.x.camps[i]["reach"]
            for k, n in dict(tops).items(): r.most(k, n)
            self._top(i)
            self.x._log("adbutton.sent", campaign=i, side=side, areas=len(ids))
        return i, bad

    def asks(self, c, k):
        """What an advert carries for the platform about its areas."""
        b = c.get("button"); s = b and b["sent"].get(K.platform_of(k))
        if not s: return {"without": list(w)} if (w := (c.get("without") or {}).get(K.platform_of(k))) else {}                      # one place less, in one half of a test
        return {"places": s["places"], "at": {a["id"]: a["stream"] for a in self.list if a["side"] == "in"}, "small": [p for p in b["small"] if p in s["places"]]} if K.platform_of(k) == "lynkomni" else {"without": list(s["without"])}

    def differs(self, c, k, a):
        """The nightly comparison: a platform that uses an area it was told to leave, or spends a little in left-out places, is named and can be put right."""
        b = c.get("button"); p = K.platform_of(k)
        if not b or p not in b["sent"] or c["reach"].p[k]["state"] in ("failed", "stopped") or k in c["reach"].off: return {}
        if p == "lynkomni": extra = sorted(set(a.get("places", [])) - set(b["sent"][p]["places"]))
        else: extra = sorted(set(b["sent"][p]["without"]) - set(a["without"])) if a.get("without") is not None else []
        return {"areas": extra, "limited": bool(a.get("limited"))} if extra or a.get("limited") else {}

    # ---- while it runs
    def tick(self, who, i, what, on):
        """One area or a whole group, ticked or unticked in a running advert. Undo brings the list before back."""
        c = self._mine(who, i); b = c["button"]
        if not any(what in (a["id"], f"group:{a['group']}") for a in self.list): raise ValueError("area")
        new = B.turn(self.list, b["off"], what, on)
        if new == b["off"]: return "same"
        if not on and not B.chosen([r for r in self._rows(c) if B.ticked(r, new)], b["side"]): return "last"      # the last one is stopped with Stop, never by a tick
        b["past"].append(b["off"]); b["off"] = new; self.x.control._keep(c["org"], who, "areas", i, int(not on), int(on), area=what); self._apply(i); return ""

    def undo(self, who, i):
        c = self._mine(who, i); b = c["button"]
        if not b["past"]: return "nothing"
        b["off"] = b["past"].pop(); self.x.control._keep(c["org"], who, "areas_back", i, "", ""); self._apply(i); return ""

    def _mine(self, who, i):
        c = self.x.control._here(who, i); self.x.control._may(who, "budget")
        if not c.get("button"): raise ValueError("button")
        return c

    def _rows(self, c): return B.rows(self.list, c["brief"], self._ctx(c["org"], c["button"]["country"], c["button"].get("seen"), c["button"]["goal"]), c["button"]["off"])

    def _apply(self, i, fresh=()):
        """Brings a running campaign to its list of areas. fresh: areas that joined by themselves; they begin small."""
        c = self.x.camps[i]; b, r = c["button"], c["reach"]
        if c["over"] or r.stopping: return
        ids = B.chosen(self._rows(c), b["side"]); ctx = self._ctx(c["org"], b["country"]); old = b["sent"]
        formats, _ = self._best(ids, c["brief"], b["goal"], ctx); new = B.sent(self.list, ids, formats); b["small"] = sorted({*b["small"], *(a for a in fresh if a in ids)}); b["sent"] = new
        if not new: self.x.rest(i, "no_area"); return
        self.x.rest(i, "no_area", False)
        for k in list(r.p):
            if k not in new and k not in r.off and r.p[k]["state"] not in ("failed", "stopped"): b["had"][k] = max(0, r._plan()[k] - r.p[k]["spent"]); r.drop(k)
        b["later"] = [k for k in b["later"] if k in new]
        for k, s in new.items():
            if k in r.p and k not in r.off:
                if k in c["refs"] and s != old.get(k): c["by"][k] = s["formats"] or c["by"][k]; self.x.steady.due(i, k, k in old and set(s["without"]) < set(old[k]["without"]))
            elif k in r.off: self._join(i, k, b["had"].pop(k, 0))
            elif k not in b["later"]: b["later"].append(k)
        for k in [k for k in b["later"] if k in {a["platform"] for a in self.list if a["id"] in fresh}]:
            if self._join(i, k): b["later"].remove(k)
        for _ in range(2): self.x.turn(i)                                                # what one platform lets go is asked for at the others right after

    def _left(self, c): r = c["reach"]; now = r._plan(); return sum(max(0, now[k] - r.p[k]["spent"]) for k in r.p if r._live(k))

    def _join(self, i, k, cents=None):
        """A platform joins with cents, or with the small part of a new area; False when too little is left for that."""
        c = self.x.camps[i]; b, r = c["button"], c["reach"]; least = S.P["day_min"] if k == "lynkomni" else CAMP["least"]; n = B.newcomer(self._left(c), least) if cents is None else cents
        if k == "lynkomni": self._top(i); n = min(n, self.paid(c["org"], i))
        if cents is None and n < least: return False
        first = next(iter(c["of"].values())); c["of"].setdefault(k, first); c["by"][k] = b["sent"][k]["formats"] or [f for f in CAMP["own_first"] if f in CAMP["own"] and not F.misses(f, c["brief"])][:1] or ["lynk_words"]
        if k == "lynkomni":
            from services.ad_platforms import LynkOmniPlaces
            self.x.world.setdefault("lynkomni", LynkOmniPlaces(self.x.p.ad_sales))
        r.add(k, n)
        if k in c["refs"]: self.x.steady.due(i, k)
        self.x._log("adbutton.joined", campaign=i, platform=k, cents=n); return True

    def _top(self, i):
        """LynkOmni's part may never pass what is paid ahead, nor the most its owner allows, also when money moves there by its results."""
        c = self.x.camps[i]; r = c["reach"]; k = next((k for k in r.p if K.platform_of(k) == "lynkomni"), None)
        if k: n = max(r.p[k]["spent"], self._held(c, k)) + self.paid(c["org"], i); r.most(k, min(n, c["button"].get("tops", {}).get("lynkomni", n)))

    def day(self, i):
        """Before the day's move of money: what LynkOmni may take at most, and the next waiting area once those that run have brought results."""
        c = self.x.camps[i]; b = c.get("button")
        if not b or c["over"] or c["reach"].stopping: return
        self._top(i); r = c["reach"]
        if (ref := c["refs"].get("lynkomni")) and "lynkomni" not in r.off: self.x.world["lynkomni"].learn(ref)
        if b["later"] and r.kept is None and all(c["seen"].get(k, {}).get("results", 0) >= Q.RULE["judge_results"] or r.p[k]["state"] == "failed" for k in r.p if k not in r.off):
            k = B.best_first(b["later"], self.known(c["org"], int(time.time()) // 86400), {})[0]
            if self._join(i, k): b["later"].remove(k)

    def refresh(self, places=None, platforms=None, never=()):
        """The registers changed: areas joined or left. Every running advert follows by itself, and each business is told once, with what it can undo.
        Returns {campaign: {came, asks, left}}."""
        was, self.list = self.list, B.listed(places, platforms, never); out = {}
        for i, c in list(self.x.camps.items()):
            b = c.get("button")
            if not b or c["over"] or c["reach"].stopping: continue
            d = B.changed(was, self.list, b["off"]); side = {a["id"]: a["side"] for a in [*was, *self.list]}; ok = {r["id"] for r in self._rows(c) if not r["why"]}; mine = {p for s in b["sent"].values() for p in s["places"]} | {a["id"] for a in was if a["side"] == "out" and a["platform"] in b["sent"] and a["id"] not in b["sent"][a["platform"]]["without"]}
            d = {"came": [a for a in d["came"] if a in ok and b["side"] in ("all", side[a])], "asks": [a for a in d["asks"] if a in ok and b["side"] in ("all", side[a])], "left": [a for a in d["left"] if a in mine]}
            if d["came"] or d["left"]: self._apply(i, d["came"])
            if any(d.values()): out[i] = d; self.notes.setdefault(c["org"], []).append({"campaign": i, **d}); self.x._log("adbutton.areas_changed", campaign=i, **{k: len(v) for k, v in d.items()})
        return out

    def told(self, shop):
        """What changed by itself since the last time, for each business of this shop; told once."""
        out = []
        for org, n in self.notes.items():
            if self.x._row(org)["shop"] == shop: out += n[self.said.get(org, 0):]; self.said[org] = len(n)
        return out

    # ---- what the business sees
    def state(self, who, i, now=None):
        """Every area of a running advert: [{id, state, why, until}]. State: shows, waits (no yes yet), later (a small budget has not come to it), refused
        (why), off, stopping (unticked, but not confirmed yet). until: the last minute a screen without internet may still show it there."""
        c = self.x.control._here(who, i); b, r = c["button"], c["reach"]; now = int(time.time()) // 60 if now is None else now; out = []
        for a, row in zip(self.list, self._rows(c)):
            if b["side"] not in ("all", a["side"]): continue
            k = a["platform"]; x = r.p.get(k); on = bool(row["on"]); v = {"id": a["id"], "state": "off", "why": row["why"], "until": None}
            if on:
                bad = c["seen"].get(k, {})
                v["state"] = "later" if k in b["later"] or x is None else "refused" if x["state"] == "failed" else "stopped" if x["state"] == "stopped" else "waits" if x["state"] in ("queued", "sent") or k in c["due"] or bad.get("state") == "checking" else "shows"
                if k == "lynkomni" and k in c["refs"] and v["state"] in ("shows", "waits"):          # each kind of place is looked at on its own
                    there, v["why"] = self.x.world[k].look(c["refs"][k])["places"].get(a["id"], ["later", ""]); v["state"] = {"approved": "shows", "checking": "waits", "refused": "refused", "change": "refused", "ended": "stopped", "paused": "shows"}.get(there, "later")
                if x and x["state"] == "failed": v["why"] = x["why"]
            elif x and k in c["refs"] and x["state"] not in ("failed", "stopped") and (k in c["due"] or (k in r.off and (x["asked"] is not None or x["has"]))) and self._was_on(c, a): v["state"] = "stopping"
            if not on and a["side"] == "in": v["until"] = self.x.p.ad_sales.until(self.x.world["lynkomni"].camps[c["refs"][k]]["ads"], a["id"], now) if k in c["refs"] else None
            out.append(v)
        return out

    def _was_on(self, c, a): return bool(c["button"]["past"]) and B.ticked(a, c["button"]["past"][-1])

    def results(self, who, i):
        """What each area brought, the best first: [[area, seen, clicks]]; an area whose platform does not say is not made up."""
        c = self.x.control._here(who, i); out = []
        for k, v in c["seen"].items():
            for a, n in (v.get("areas") or {}).items(): out.append([a, n.get("seen"), n.get("clicks")])
        return sorted(out, key=lambda r: (-(r[2] or 0), -(r[1] or 0), r[0]))
