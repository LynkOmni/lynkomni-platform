"""One campaign on every platform, in the cloud (LynkAds; build section 12), on core/ad_formats.py and core/ad_reach.py and the platforms of
services/ad_platforms.py. It works for a business that uses nothing else of LynkOmni: orders come from LynkCart and LynkPOS when those are
joined, and otherwise from the business's own shop through order(). The log holds codes and whole numbers, never an advert's words."""
import secrets, time

from contract.tools.validate_contract import uuid7
from core import ad_campaign as K, ad_choices as CH, ad_credit as CREDIT, ad_cut as CUT, ad_extras as X, ad_formats as F, ad_goods as GOODS, ad_insight as N, ad_law as LAW, ad_lead as LEAD, ad_learn as L, ad_manage as M, ad_meet as MEET, ad_plan as P, ad_ready as READY, ad_reach as Q, ad_results as T
from core.regions import country, enabled
from services.ad_audiences import AdAudiences
from services.ad_platforms import AdPlatformDown, LynkOmniPlaces, SandboxAdPlatform
from services.ad_button import AdButton
from services.ad_creators import AdCreators
from services.ad_control import AdControl
from services.ad_better import AdBetter
from services.ad_booked import AdBooked
from services.ad_fair import AdFair
from services.ad_more import AdMore
from services.ad_rest import AdRest
from services.ad_stop import AdStop
from services.ad_watch import AdWatch
from services.ad_inbox import AdInbox
from services.ad_letters import AdLetters
from services.ad_lists import AdLists
from services.ad_steady import AdSteady
from services.ad_site import AdSite
from services.ad_detail import AdDetail
from services.ad_extras import AdExtras
from services.ad_change import AdChange
from services.ad_lead import AdLead
from services.ad_own import AdOwn
from services.ad_shopsum import AdShopSum
from services.ad_codes import AdCodes
from services.ad_share import AdLift, AdShare
from services.ad_world import AdWorld
from services.control import COMPANY


class AdOutside:
    closed_in = False                                                                    # True only in the practice world of services/ad_rest.py
    def __init__(self, platform, platforms=None):
        self.p = platform
        self.world = platforms or {k: SandboxAdPlatform(k) for k in F.PLATFORM if k != "lynkomni"}
        self.orgs, self.camps, self.orders, self.leads, self.waits, self.tests = {}, {}, {}, {}, {}, {}; self.leaving = {}; self.laws = {}; self.prices = {}; self.audiences = AdAudiences(self); self.steady = AdSteady(self); self.changes = AdChange(self); self.brought = AdOwn(self); self.lead_ = AdLead(self); self.fair = AdFair(self); self.better = AdBetter(self); self.changed = AdWatch(self); self.stops = AdStop(self); self.more = AdMore(self); self.rest_ = AdRest(self); self.booked = AdBooked(self); self.site = AdSite(self); self.detail = AdDetail(self); self.shopsum = AdShopSum(self); self.codes = AdCodes(self); self.extras = AdExtras(self); self.letters = AdLetters(self); self.creators = AdCreators(self); self.goods = {}; self.inbox, self.lists, self.control = AdInbox(self), AdLists(self), AdControl(self); self.button = AdButton(self); self.waves, self.shares, self.lifts = AdWorld(self), AdShare(self), AdLift(self)

    def _log(self, what, /, **more): self.p.c.store.append(COMPANY, "server", what, more)
    def _org(self, who):
        o = self.p.ad_sales.desk.teams.get(who)
        if not o or o == "staff": raise PermissionError("not_yours")
        return self.control.acting(who) or o
    def _row(self, org): return self.orgs.setdefault(org, {"plan": "free", "country": "RW", "accounts": {}, "limit": None, "shop": org, "clients": {}, "frozen": False, "caps": {"day": None, "month": None}})

    def business(self, org, plan="free", country="RW", limit=None, shop=None):
        """The business's plan, country and its own ceiling for all campaigns together (US cents; only its owner raises it).
        shop: its merchant account in LynkOmni, whose stock, queue, books and orders the links read; a business without one uses LynkAds alone."""
        self._row(org).update(plan=plan, country=country, limit=limit, shop=shop or org)

    def live(self, country):
        """The platforms open in this country now."""
        return [x for k, w in self.world.items() if k != "lynkomni" and enabled(country, "ads_outside") for x in (k, *w.gives)]

    # ---- connecting
    def connect(self, who, k, account_ref):
        o = self._row(self._org(who))
        if k not in self.world or k not in self.live(o["country"]): return "coming"
        if k not in o["accounts"] and not F.may_join(o["plan"], o["accounts"]): return "plan"
        try: r = self.world[k].join(who, account_ref)
        except AdPlatformDown: return "down"
        if not r["ok"]: return "refused"
        o["accounts"][k] = {"ref": account_ref, "currency": r["currency"], "rate": r["per_cent"], "until": r.get("until")}
        self._log("adplatform.connected", platform=k); return ""

    def leave(self, who, k):
        """Off again: its campaigns are asked to stop first, and it goes when each has said so."""
        org = self._org(who); used = [c for c in self.camps.values() if c["org"] == org and any(K.platform_of(q) == k and x["state"] not in ("stopped", "failed") for q, x in c["reach"].p.items())]
        if used: return "running"
        if not self.lists.empty(org, k): return "running"                                # nobody stays on a list at a platform that is left
        self._row(org)["accounts"].pop(k, None); self._log("adplatform.left", platform=k); return ""

    # ---- before sending: what fits where
    def plan(self, who, brief, refused=(), booked=None):
        """{format: what the brief misses} for every format open to this business, and what is not open yet and why."""
        org = self._org(who); o = self._row(org); live, mine = self.live(o["country"]), list(o["accounts"]); ok, ask = self.agreed(org); ask = [k for k in ask if k not in (booked or ())]; ok = [*ok, *(booked or ())]
        return {"ready": F.spread(brief, o["plan"], live, mine, refused, ok, ask), "closed": {f: s for f in F.FORMAT if (s := F.status(f, o["plan"], live, mine, refused, ok, ask)) != "open"}}

    def bring_in(self, who, text, today=None):
        """Rows pasted from a spreadsheet, as a check report: nothing starts here; each good row can then be started with campaign()."""
        o = self._row(self._org(who)); known = {}
        for k in ("lynkomni", *o["accounts"]):
            for n in (k, *F.PLATFORM[k]["name"].split(",")): known[n.strip().lower()] = k
        return M.rows(text, known, int(time.time()) // 86400 if today is None else today)

    def state(self, who, i, now=None):
        """The one true reason why this campaign shows or does not; its hours are read in the clock of now (minutes since 1970 of the shop's own place)."""
        c = self._mine(who, i); now = int(time.time()) // 60 if now is None else now; day = now // 1440; r = c["reach"]; days = c["of"][next(iter(c["of"]))]["days"] or [day, day]
        return M.state({"start": days[0], "end": days[1], "total": c["whole"], "spent": sum(x["spent"] for x in r.p.values()), **({"out": self._now(c)} if self._now(c) < c["whole"] else {}), "stopping": r.stopping, "why": c["why"], "rows": [{"state": x["state"], "hours": c["of"][k]["hours"]} for k, x in r.p.items()]}, day, (now + 3 * 1440) % K.WEEK)

    # ---- a campaign
    def start(self, who, name, brief, formats, total, weights=None, link="", refused=(), inside=None, groups=None, days=None, pace=False, busy=(), today=None, shared=None, button=None, booked=(), asks=None):
        """Send one campaign. Returns (its id, {format: what it misses}); a format that misses something is left out and named.
        inside: what LynkOmni's own places need (services/ad_platforms.py LynkOmniPlaces); without it the campaign is outside only.
        pace: the money goes day by day, more of it on busy days (core/ad_plan.py); without it, and without a ceiling, all of it is usable at once."""
        org = self._org(who); o = self._row(org); ready = self.plan(who, brief, refused, booked)["ready"]
        left = {f: ready.get(f, [["format", "closed", 0]]) for f in formats if ready.get(f, 1)}
        now_ = int(time.time()) // 86400 if today is None else today; left.update({f: [["format", "ended", 0]] for f in formats if self.leaving.get(f, now_ + 1) <= now_})
        if self.closed_in: inside = None                                                 # a practice world never reaches LynkOmni's own places
        if inside:
            self.world.setdefault("lynkomni", LynkOmniPlaces(self.p.ad_sales)); inside = {"name": name, **inside}
        good = [f for f in formats if f not in left and (F.FORMAT[f]["platform"] != "lynkomni" or (inside and f in LynkOmniPlaces.STREAM))]
        if not good: return None, left
        if o["frozen"]: raise PermissionError("frozen")
        if total <= 0: raise ValueError("budget")
        if o["limit"] is not None and sum(self._whole(c) for c in self.camps.values() if c["org"] == org) + total > o["limit"]: raise ValueError("ceiling")
        n = F.limit(o["plan"], "running")
        if 0 <= n <= sum(c["org"] == org and not c["over"] for c in self.camps.values()): raise ValueError("plan")
        by, of = {}, {}
        for n, g in enumerate(groups or [{"formats": good, "hours": [], "who": {}}]):
            for f in g["formats"]:
                if f in good: by.setdefault(q := K.key(F.FORMAT[f]["platform"], n), []).append(f); of[q] = {"hours": g["hours"], "who": g["who"], "days": days, **({"aud": g["aud"]} if g.get("aud") else {})}
        if shared: first = {k: n for k, n in shared.items() if k in by}                # the one button has shared it already (services/ad_button.py)
        elif groups: first = K.shares(total, [{**g, "formats": [f for f in g["formats"] if f in good]} for g in groups]); by = {k: by[k] for k in first}
        else: first = Q.split(total, {k: (weights or {}).get(k, 1) for k in by})
        least = K.C["least"] * len(first); out = min(total, P.released(total, *days, busy, today, least) if pace and days else total)
        if any(n is not None for n in o["caps"].values()):
            rows = self._holds(org, today) if self._capped(org) else {}; rows = {k: {**x, "plan": x["now"]} for k, x in rows.items()}; rows[""] = {"plan": out, "now": 0, "most": 0, "spent": 0, "base": {"day": 0, "month": 0}, "open": True}
            if (out := P.grant(rows, o["caps"])[""]) < min(total, least): raise ValueError("ceiling")
        if out < total: first = Q.split(out, first)
        i = uuid7()
        self.camps[i] = {"whole": total, "pace": bool(pace and days), "opened": {int(time.time()) // 86400 if today is None else today: 0}, "busy": [list(b) for b in busy], "org": org, "name": name, "brief": brief, "by": by, "link": link, "of": of, "first": dict(first), "reach": Q.Reach(out, first), "refs": {}, "keys": {}, "n": 0, "seen": {}, "over": False, "diff": {}, "stop_at": None, "inside": inside, "who": self.control.hand(who), "why": [], "anyway": [], "watch": {}, "days": {}, "by_day": {}, "notes": [], "button": button, "due": {}}
        self.camps[i].update(asks or {}); self.extras.begin(self.camps[i], self.camps[i].get("extras"), today); self._log("adreach.started", campaign=i, platforms=sorted(by), total=total)
        self.detail.follow(i); self.turn(i); return i, left

    def campaign(self, who, c, brief, link="", refused=(), inside=None, today=None, shared=None, button=None, prices=None, now=None, extras=None, lead=None):
        """A whole campaign: one goal, one budget, its days and its groups (core/ad_campaign.py). Returns (its id, what is wrong, {format: what
        it misses}); nothing starts while anything is wrong. prices: {platform: the id of the booked price that was seen and said yes to}."""
        bad = K.problems(c, int(time.time()) // 86400 if today is None else today)
        if any(k in X.E and X.E[k]["kind"] == "post" for k in extras or {}): brief = {**brief, "post": True}
        c, unfair = self.fair.wrong(self._org(who), c, brief); bad += unfair
        bad += self.lists.wrong(who, c) + [[-1, "busy", x] for x in P.busy_wrong(c.get("busy", []), c["start"], c["end"])]
        link = (lead or {}).get("page") or link; bad += self.extras.wrong(self._org(who), c, extras, link, None if now is None else int(now) // 60) + self.lead_.wrong(c, lead)
        lands = list(dict.fromkeys(k for g in c["groups"] for k in g["who"].get("countries", []))); bad += self.waves.wrong(self._org(who), brief, link, lands, c["total"]) + ([] if self.waves.covers(who, self._org(who), lands) else [[-1, "who", "country"]])
        if not bad and (seen := self.offers(who, [f for g in c["groups"] for f in g["formats"]], lands, c["total"])):
            part = {}
            for k, n in K.shares(c["total"], c["groups"]).items(): part[K.platform_of(k)] = part.get(K.platform_of(k), 0) + n
            prices = {**self.prices.get(self._org(who), {}), **(prices or {})}; bad = [[-1, "price", k, why] for k, why in MEET.agreed(seen, prices or {}, time.time() if now is None else now)] or [[-1, "price", k, "least"] for k, x in seen.items() if part.get(k, 0) < x["least"]]
        out = self.cannot(c, self._org(who)); gone = {}; seen = self.offers(who, [f for g in c["groups"] for f in g["formats"]], lands, c["total"]) if prices else {}
        for n, g in enumerate(c["groups"]):
            keep = [f for f in g["formats"] if K.platform_of(F.FORMAT[f]["platform"]) not in out.get(n, {})]
            if g["formats"] and not keep and not any(b[0] == n and b[1] == "who" for b in bad): bad += [[n, "who", "choice", k, *x] for k, v in out[n].items() for x in v]
            gone.update({f: [["who", *out[n][F.FORMAT[f]["platform"]][0]]] for f in g["formats"] if f not in keep})
        if bad: return None, bad, {}
        c = {**c, "groups": [{**g, "formats": [f for f in g["formats"] if F.FORMAT[f]["platform"] not in out.get(n, {})]} for n, g in enumerate(c["groups"])]}; gone = {f: x for f, x in gone.items() if not any(f in g["formats"] for g in c["groups"])}
        inside = inside and {"category": "other", "countries": c["groups"][0]["who"]["countries"], **inside, "start": c["start"], "end": c["end"]}
        i, left = self.start(who, c["name"], brief, list(dict.fromkeys(f for g in c["groups"] for f in g["formats"])), c["total"], link=link, refused=refused, inside=inside, groups=c["groups"], days=[c["start"], c["end"]], shared=shared, button=button, pace=bool(c.get("pace") or c.get("busy")), busy=c.get("busy", []), booked=tuple(prices or ()), today=today, asks={**{f: c.get(f) for f in ("goal", "bid", "often", "about", "looks", "without")}, "extras": extras, "lead": dict(lead) if lead else None})
        if i:
            self.stops.hold(i); x = self.camps[i]; self.booked.begin(i, seen if prices else {}); known = L.base(self._runs(x["org"]), today_ := int(time.time()) // 86400 if today is None else today)
            x.update(goal=c["goal"], end=c["end"], known=known, guess=L.guess(known, Q.split(c["total"], {k: r["has"] or r["asked"] or 0 for k, r in x["reach"].p.items()}), c["end"] - today_ + 1))
        return i, [], {**gone, **left}

    def cannot(self, c, org):
        """What a platform cannot keep to, by group: {group: {platform: [[choice, why]]}} (core/ad_choices.py). Such a platform never gets that group's ad."""
        out = {}
        for n, g in enumerate(c["groups"]):
            for p in sorted({F.FORMAT[f]["platform"] for f in g["formats"]}):
                if x := self.lists.turned(org, p, {**g["who"], **CH.money(c), **({"run": [c["start"], c["end"]], "gone": self.changed.gone(p, c["end"])} if "start" in c else {})}, c["goal"])[2]: out.setdefault(n, {})[p] = x
        return out

    def offers(self, who, formats, countries, total):
        """The price of every booked place in it, before the yes: {platform: {id, cents, least, until}}."""
        o, out = self._row(self._org(who)), {}
        for k in sorted({F.FORMAT[f]["platform"] for f in formats} & set(o["accounts"])):
            x = self.world[k].price(o["accounts"][k]["ref"], [f for f in formats if F.FORMAT[f]["platform"] == k], countries, total)
            if x: out[k] = x
        return out
    def agree(self, who, k, price):
        """Yes to the price of a booked place that was seen, by its id: "" or "changed" when it is another one by now."""
        org = self._org(who); self.control._may(who, "budget"); a = self._row(org)["accounts"].get(k); x = a and self.world[k].price(a["ref"], [], [], 0)
        if not x or x["id"] != price: return "changed"
        self.prices.setdefault(org, {})[k] = price; self._log("adprice.agreed", platform=k, cents=x["cents"]); return ""
    def agreed(self, org, now=None):
        """(platforms whose price was agreed and still holds, those whose price has to be agreed first)."""
        yes, now, ok, ask = self.prices.get(org, {}), time.time() if now is None else now, [], []
        for k, a in self._row(org)["accounts"].items():
            if k in self.world and (x := self.world[k].price(a["ref"], [], [], 0)): (ok if yes.get(k) == x["id"] and now <= x["until"] else ask).append(k)
        return ok, ask
    def people_met(self, who, i):
        """Different people over all partners that allow counting them, the others beside it (core/ad_meet.py)."""
        c = self._mine(who, i); word = c.setdefault("word", secrets.token_hex(16)); rows = {}
        for k, ref in c["refs"].items():
            if ref and K.platform_of(k) in self.world and (r := self.world[K.platform_of(k)].met(ref, word)): rows[k] = r
        return MEET.together(rows)

    # ---- a law that changes while the ads run
    def law_look(self, who, i, rules, today=None):
        """Asked whenever a country's rules change: a campaign of by_law() whose countries would now be treated differently stops everywhere at once, and only when no platform can spend
        any more the rest begins again under the new rules with exactly what was not spent. None when nothing changed, else {stopped, new, held}."""
        z = self.laws.get(i); c = self._mine(who, i)
        if not z or c["over"] and not z.get("late"): return None
        r = LAW.split(z["lands"], z["category"], z["brief"], z["formats"], rules)
        if not z.get("late"):
            if not r["held"] and len(r["go"]) == 1 and [r["go"][0][k] for k in ("brief", "formats", "age")] == z["now"]: return None
            z["late"] = True; self.stop(who, i); self._log("adlaw.changed", campaign=i)
        if self.not_stopped(i): self.turn(i)
        self.look(i); shut = [k for k in self.not_stopped(i) if c["seen"].get(k, {}).get("state") == "blocked"]                                    # an account the platform itself closed runs nothing: what it still holds is set aside
        if set(self.not_stopped(i)) - set(shut): return {"stopped": False, "new": {}, "held": r["held"]}
        left = z["c"]["total"] - sum(c["reach"].held(k) if k in shut else x["spent"] for k, x in c["reach"].p.items()); del self.laws[i]
        if not r["go"] or left <= 0: return {"stopped": True, "new": {}, "held": r["held"]}
        day = int(time.time()) // 86400 if today is None else today; new, held, bad = self.by_law(who, {**z["c"], "total": left, "start": max(day, z["c"]["start"])}, z["brief"], z["category"], z["link"], today, rules)
        return {"stopped": True, "new": new, "held": held, **({"wrong": bad} if bad else {})}

    def _runs(self, org): return [{"id": i, "days": c["by_day"]} for i, c in self.camps.items() if c["org"] == org]
    def guess(self, who, money, days, today=None):
        """What this money could bring, from this business's own last days only; None when they say too little."""
        return L.guess(L.base(self._runs(self._org(who)), int(time.time()) // 86400 if today is None else today), money, days)
    def guess_checked(self, i):
        """The guess beside what came, for the money really spent."""
        c = self.camps[i]; return L.check(c["known"], {k: x["spent"] for k, x in c["reach"].p.items()}, {k: v.get("results", 0) for k, v in c["seen"].items()}) if c.get("guess") else None

    # ---- a test of two adverts
    def test(self, who, c, a, b, days, today=None):
        """Two adverts side by side with half the money each. a and b: {brief, link, inside, groups}; exactly one thing differs. days: how long the
        test runs, fixed now. Returns (its id, what is wrong); nothing starts unless both can."""
        org = self._org(who); o = self._row(org); today = int(time.time()) // 86400 if today is None else today
        arms = [{"link": "", "inside": None, "groups": c["groups"], **x} for x in (a, b)]
        said = [{"words": x["brief"]["words"].get("text"), "headline": x["brief"]["words"].get("headline"), "files": x["brief"]["files"], "link": x["link"], "places": [[g["formats"] for g in x["groups"]], x.get("without")], "hours": [g["hours"] for g in x["groups"]], "who": [g["who"] for g in x["groups"]], "bid": x.get("bid", c.get("bid"))} for x in arms]
        bad = [] if len(L.differs(*said)) == 1 else [[-1, "test", "one"]]
        if not L.T["days"][0] <= days <= min(L.T["days"][1], c["end"] - c["start"] + 1): bad.append([-1, "test", "days"])
        money = Q.split(c["total"], {0: 1, 1: 1}); bad += [x for x in K.problems({**c, "total": min(money.values())}, today)]
        bad += [[-1, y, y] for x in arms if "bid" in x for y in CH.money_wrong({"bid": x["bid"], "often": c.get("often"), "goal": c["goal"]}, min(money.values())) if [-1, y, y] not in bad]
        for x in arms:
            ready = self.plan(who, x["brief"])["ready"]; bad += [e for e in self.fair.wrong(org, {**c, "groups": x["groups"]}, x["brief"])[1] if e not in bad]
            if any(ready.get(f, 1) for g in x["groups"] for f in g["formats"]): bad.append([-1, "test", "fit"])
        n = F.limit(o["plan"], "running")
        if 0 <= n < 2 + sum(x["org"] == org and not x["over"] for x in self.camps.values()): bad.append([-1, "test", "plan"])
        if bad: return None, bad
        ids = []
        try:
            for k, x in enumerate(arms): ids.append(self.campaign(who, {**c, "name": f"{c['name']} {'AB'[k]}", "total": money[k], "groups": x["groups"], **({"bid": x["bid"]} if "bid" in x else {}), "without": x.get("without")}, x["brief"], x["link"], inside=x["inside"], today=today, lead=x.get("lead"))[0])
        except ValueError:
            for i in ids: self.stop(who, i)                                            # never half a test
            raise
        t = uuid7(); self.tests[t] = {"org": org, "arms": ids, "first": c["start"], "last": c["start"] + days - 1, "part": L.differs(*said)[0], "chosen": ""}
        for i in ids: self.camps[i]["test"] = t
        self._log("adtest.started", test=t, part=self.tests[t]["part"], days=days); return t, []

    def test_says(self, t, today=None):
        """{verdict, rows by platform, sums}: running until its last day is over, whatever the figures look like before."""
        x = self.tests[t]; today = int(time.time()) // 86400 if today is None else today; a, b = (self.camps[i]["by_day"] for i in x["arms"])
        rows = L.pairs(a, b, x["first"], min(x["last"], today)); over = today > x["last"] or all(self.camps[i]["over"] for i in x["arms"])
        return {"verdict": L.verdict(rows, over), "rows": rows, "sum": [sum(r[n] for r in rows.values()) for n in range(4)]}

    def choose(self, who, t, side, today=None):
        """The person keeps one advert and the other stops everywhere; its unused money is not spent. Nothing chooses by itself."""
        x = self.tests.get(t)
        if not x or x["org"] != self._org(who): raise PermissionError("not_yours")
        if self.test_says(t, today)["verdict"] == "running": return "early"
        if x["chosen"]: return "done"
        x["chosen"] = "ab"[side]; self._log("adtest.chosen", test=t, side=x["chosen"]); self.stop(who, x["arms"][1 - side]); return ""

    def spot(self, who, words, total, days, lang="en", goal="visits", files=(), country="RW", category="other", media=None, link="", today=None, about=None):
        """LynkAds Spot: one advert from one screen. LynkAds picks the places that suit it, LynkOmni's own first; everything can be changed later."""
        o = self._row(self._org(who)); today = int(time.time()) // 86400 if today is None else today
        have = ["words"] + (["photo"] if any(not f.get("ms") for f in files) else []) + (["video"] if any(f.get("ms") for f in files) else [])
        own = [f for f in LynkOmniPlaces.STREAM if enabled(country, "ads")]
        brief = {"files": list(files), "words": {"text": [words], "headline": [words[:30]], "description": [words[:90]]}, "products": []}
        ready = [f for f, miss in self.plan(who, brief)["ready"].items() if not miss]
        chosen = [f for f in K.spot(goal, have, o["plan"], self.live(o["country"]), list(o["accounts"]), total, [f for f in own if f in ready]) if f in ready]
        return self.campaign(who, {"name": words[:40], "about": about, "goal": goal, "total": total, "start": today, "end": today + days - 1, "groups": [{"formats": chosen, "weight": 1, "hours": [], "who": {"countries": [country]}}]},
                             brief, link, inside={"category": category, "words": {lang: words}, "media": media}, today=today)

    def _most(self, c): return sum(c["reach"].held(k) for k in c["reach"].p) if c["over"] else c["reach"].total

    def _whole(self, c): return self._most(c) if c["over"] else c["whole"]
    def _now(self, c): r = c["reach"]; return r.goal if r.goal is not None else r.total

    # ---- days, ceilings and the calendar
    def _holds(self, org, today, only=None):
        """What core/ad_plan.py grant() must know of every campaign of this business. only: this campaign alone, enough where no ceiling binds them together."""
        today = int(time.time()) // 86400 if today is None else today; out = {}
        for i, c in (self.camps.items() if only is None else [(only, self.camps[only])]):
            if c["org"] != org: continue
            days = c["of"][next(iter(c["of"]))]["days"]; least = K.C["least"] * len(c["by"]); spent = sum(x["spent"] for x in c["reach"].p.values())
            out[i] = {"plan": P.released(c["whole"], *days, c["busy"], today, least) if c["pace"] else c["whole"], "now": self._most(c) if c["over"] else self._now(c), "most": self._most(c), "spent": spent,
                      "base": {s: P.base(c["opened"], P.first_of(s, today)) for s in P.SPANS}, "open": not c["over"] and not c["reach"].stopping}
        return out

    def _capped(self, org): return any(n is not None for n in self._row(org)["caps"].values())

    def advance(self, org, today=None, only=None):
        """Let go what the days allow by now, and never more than the business's ceilings leave. Returns the campaigns that changed."""
        rows = self._holds(org, today, None if self._capped(org) else only); new = P.grant(rows, self._row(org)["caps"]); out = []
        for i, n in new.items():
            if n != rows[i]["now"] and not self.camps[i]["reach"].resize(n): out.append(i); self.turn(i)
        return out

    def ceilings(self, who, day=None, month=None, today=None):
        """The most in one day and in one calendar month over all campaigns together (US cents), None for none; asked through services/ad_control.py."""
        org = self._org(who)
        if any(n is not None and (type(n) is not int or n < K.C["least"]) for n in (day, month)): raise ValueError("least")
        self._row(org)["caps"] = {"day": day, "month": month}; self._log("adreach.ceilings", day=day, month=month); return self.advance(org, today)

    def rebudget(self, i, total, today=None):
        """A new budget for the whole campaign: "" or why not. Its days and the ceilings still hold what is not due yet."""
        c = self.camps[i]; r = c["reach"]; capped = self._capped(c["org"])
        if total < sum(x["spent"] for x in r.p.values()): return "spent"
        if (total < self._now(c) or not (c["pace"] or capped)) and (bad := r.resize(total)): return bad
        c["whole"] = total; self.advance(c["org"], today, i); self.turn(i); return ""

    def calendar(self, who, first, n):
        """{days: [[day, campaigns, the money of that day]], clashes: [[campaign, campaign, platforms]]}: own adverts that make each other dearer are named."""
        org, rows = self._org(who), []
        for i, c in self.camps.items():
            if c["org"] != org or c["over"] or c["reach"].stopping: continue
            days = next(iter(c["of"].values()))["days"]; days = days or [first, first + n - 1]
            rows.append({"id": i, "start": days[0], "end": days[1], "of": c.get("test", ""), "total": c["whole"], "busy": c["busy"],
                         "groups": [{"places": [K.platform_of(k)], "countries": g["who"].get("countries", []), "near": P.one_place(g["who"]), "hours": g["hours"]} for k, g in c["of"].items()]})
        events = sorted({(K.platform_of(k), e["name"], *CH.open_days(K.platform_of(k), [e], -10 ** 9, 10 ** 9)) for c in self.camps.values() if c["org"] == org and not c["over"] for k, g in c["of"].items() if K.platform_of(k) != "lynkomni" and "opens" in CH.entry(K.platform_of(k), "events") for e in g["who"].get("events") or []}, key=lambda x: (x[2], x[0], x[1]))
        return {"days": P.ahead(rows, first, n), "clashes": P.clashes(rows), **({"events": e} if (e := [list(x) for x in events if x[2] < first + n and x[3] >= first]) else {})}

    def events(self, who, lands, first, last):
        """What each connected platform itself lists as events in these countries that may be chosen for these days: {platform: [{id, name, start, end, "open": [first, last day]}]}."""
        o, out = self._row(self._org(who)), {}
        for p, a in o["accounts"].items():
            e = CH.entry(p, "events")
            if "opens" not in e: continue
            out[p] = [{**x, "open": w} for x in self.world[p].events(a["ref"], lands, first - e["closes"], last + e["opens"]) if (w := CH.open_days(p, [x], -10 ** 9, 10 ** 9))[0] <= last and w[1] >= first]
        return out

    def _adverts(self, i, k):
        c = self.camps[i]
        g = c["of"][k]; own = self.lists.turned(c["org"], K.platform_of(k), {**g["who"], **CH.money(c, k), **({"run": list(g["days"])} if g["days"] else {})}, c.get("goal", ""))[0] or {"countries": []}; ask = {x["field"]: own.pop(x["field"]) for x in CH.R["choices"] if x["kind"] in ("goal", "money") and x["field"] in own and not (x["field"] == "bid_each" and (c.get("bid") or {}).get("how") == "profit" and k not in c.get("aims", {}) and own.pop("bid_each"))}; named = [{"ref": (l := self.lists.lists[n])["ref"], "kind": l["kind"]} for n in [*own.pop("lists", []), *own.pop("lists_out", [])]]
        when = {"hours": g["hours"], "who": {**own, **({"lists": named} if named else {}), **({"similar": [self.lists.lists[n]["ref"] for n in own["similar"]]} if own.get("similar") else {})}, "days": CH.open_days(K.platform_of(k), own["events"], *g["days"]) if own.get("events") and g["days"] else g["days"]}
        if K.platform_of(k) == "lynkomni": return [{"format": f, "extra": {**c["inside"], **self.button.asks(c, k), **({"countries": own["countries"]} if own["countries"] else {}), "hours": g["hours"]}} for f in c["by"][k]]
        post = lambda f: F.FORMAT[f].get("post"); ai = any(a.get("ai") for a in c["brief"]["files"])  # noqa: E731
        return [{"format": f, "words": {} if post(f) else F.words(f, c["brief"]), "files": [] if post(f) else [a.get("id") for a in c["brief"]["files"]], "cuts": [] if post(f) else [self._cut(f, a) for a in c["brief"]["files"]], **({"ai": True} if ai and not post(f) else {}), "link": LEAD.link(c["link"], (c.get("lead") or {}).get("tags"), f"{i}.{k}"), **self.lead_.of(c, k, f), **self._wants(c, k, ask), **when, "avoid": self._avoid(c["org"], K.platform_of(k)), **({"extras": e} if (e := self.extras.of(c, f)) else {}), **self.button.asks(c, k)} for f in c["by"][k]]

    def _wants(self, c, k, ask):
        """The goal, and the bid in the account's own money: rounded down, so it never asks for more than the business said."""
        a, b = self._rate(c, k); bid = next(({"how": h, "n": ask[f"bid_{h}"] if h == "back" else max(1, ask[f"bid_{h}"] * a // b)} for h in ("each", "top", "back") if f"bid_{h}" in ask), None)
        return {**({"about": c["about"]} if c.get("about") in CH.FAIR["kinds"] else {}), **({"goal": c["goal"]} if c.get("goal") else {}), **({"bid": bid} if bid else {}), **({"often": ask["often"]} if "often" in ask else {})}

    def _avoid(self, org, platform): x = self._row(org).get("avoid", {"subjects": [], "sites": []}); return {"subjects": READY.avoid(x["subjects"]), "sites": list(x["sites"]), **CH.beside(platform, x)[0]}

    def _cut(self, f, a):
        """What each shape of this format shows of a file: as the business moved it, else around what it marked (core/ad_cut.py)."""
        own = F.cuts(f, a["w"], a["h"], a.get("crop")); return {s: CUT.place(s, a["w"], a["h"], a["keep"]) if a.get("keep") and s not in (a.get("crop") or {}) else {"how": "cut", "box": b[:4], "fine": b[4]} for s, b in own.items()}

    # ---- one campaign under each country's own rules, and a long list of products
    def by_law(self, who, c, brief, category, link="", today=None, rules=None):
        """The campaign once for each group of countries that need the same words and age, its budget shared by their number. Countries where it may
        not run are named with the reason and get nothing. rules: from the country packs (ads_rules). Returns ({campaign: countries}, held, wrong)."""
        lands = list(dict.fromkeys(k for g in c["groups"] for k in g["who"].get("countries", []))); formats = list(dict.fromkeys(f for g in c["groups"] for f in g["formats"]))
        rules = {k: country(k).get("ads_rules") for k in lands} if rules is None else rules; r = LAW.split(lands, category, brief, formats, rules); out, bad = {}, []
        money = Q.split(c["total"], {n: len(g["lands"]) for n, g in enumerate(r["go"])}) if r["go"] else {}
        for n, g in enumerate(r["go"]):
            one = {**c, "name": f"{c['name']} {n + 1}" if len(r["go"]) > 1 else c["name"], "total": money[n], "groups": [{**x, "formats": [f for f in x["formats"] if f in g["formats"]], "who": {**x["who"], "countries": [k for k in x["who"]["countries"] if k in g["lands"]], **({"adults": True} if g["age"] else {})}} for x in c["groups"]]}
            one["groups"] = [x for x in one["groups"] if x["formats"] and x["who"]["countries"]]; i, wrong, _ = self.campaign(who, one, g["brief"], link, today=today)
            if i: out[i] = g["lands"]; self.laws[i] = {"c": {**c, "total": money[n], "groups": [{**x, "who": {**x["who"], "countries": [k for k in x["who"]["countries"] if k in g["lands"]]}} for x in c["groups"]]}, "lands": g["lands"], "brief": brief, "category": category, "link": link, "formats": formats, "now": [g[k] for k in ("brief", "formats", "age")]}
            else: bad += wrong
        self._log("adlaw.split", campaigns=len(out), held=len(r["held"])); return out, r["held"], bad

    def avoid(self, who, subjects=None, sites=None, words=None, accounts=None, level=None):
        """The subjects, sites, words and accounts this business's ads never stand beside, and how strict a platform is about it (core/ad_ready.py, core/ad_choices.py
        beside): kept for the business, sent with every ad to each platform that can keep to it, and said again at once for what already runs. cannot: what a
        connected platform does not keep to. Without anything new it only reads them."""
        org = self._org(who); o = self._row(org); now = o.setdefault("avoid", {"subjects": [], "sites": []}); R_ = CH.R["beside"]
        if all(x is None for x in (subjects, sites, words, accounts, level)):
            return {"subjects": READY.avoid(now["subjects"]), "sites": list(now["sites"]), **{k: list(now[k]) for k in ("words", "accounts") if now.get(k)}, **({"level": "strict"} if now.get("level") == "strict" else {}), **({"cannot": no} if (no := {p: x for p in o["accounts"] if (x := CH.beside(p, now)[1])}) else {})}
        self.control._may(who, "settings"); clean = [READY.site(x) for x in (now["sites"] if sites is None else sites)]
        if not all(clean): raise ValueError("site")
        said = list(dict.fromkeys(" ".join(str(w).split()) for w in (now.get("words", []) if words is None else words))); names = list(dict.fromkeys(CH.handle(a) for a in (now.get("accounts", []) if accounts is None else accounts)))
        if any(not 0 < len(w) <= R_["letters"] for w in said): raise ValueError("words")
        if not all(names): raise ValueError("account")
        if len(said) > R_["words"] or len(names) > R_["accounts"]: raise ValueError("too_many")
        if level is not None and level not in R_["levels"]: raise ValueError("level")
        strict = (now.get("level") if level is None else level) == "strict"; clean = list(dict.fromkeys(clean)); new = {**({"words": said} if said else {}), **({"accounts": names} if names else {}), **({"level": "strict"} if strict else {}), "subjects": [k for k in READY.A["choose"] if k in (now["subjects"] if subjects is None else subjects)], "sites": clean}
        if len(clean) > READY.A["sites"]: raise ValueError("too_many")
        if new != now:
            o["avoid"] = new; self._log("ads.avoid", org=org, subjects=len(new["subjects"]), sites=len(clean))
            for i, c in self.camps.items():
                if c["org"] == org and not c["over"] and not c["reach"].stopping:
                    for k in c["refs"]:
                        if K.platform_of(k) != "lynkomni": self.steady.due(i, k)
                    self.turn(i)
        return self.avoid(who)

    def stock(self, who_org, k):
        """The product list of a business at one platform (core/ad_goods.py)."""
        return self.goods.setdefault((who_org, k), GOODS.Goods())
    def send_goods(self, org, k, most=100):
        """Says every change to the platform, the most urgent first; what gets no answer is asked again with the same key. Returns how many are still to be said."""
        g = self.stock(org, k); a = self._row(org)["accounts"][k]
        for _ in range(most):
            if (n := g.next()) is None: return 0
            try: self.world[k].products(a["ref"], *n)
            except AdPlatformDown: break
            g.answered(n[0])
        return g.left()

    # ---- moving in from another tool
    def adopt(self, who, k):
        """Takes over what runs at a platform already, made there or with another tool: same campaign, same limit, same money spent; nothing is made
        again and nothing stops. Returns {ids: ours, limit, spent, results: the platform's own totals, in its smallest units}."""
        org = self._org(who); o = self._row(org); self.control._may(who, "settings"); a = o["accounts"].get(k)
        if not a: raise ValueError("account")
        have = {c["refs"].get(k) for c in self.camps.values() if c["org"] == org}; rows = [r for r in self.world[k].running(a["ref"]) if r["ref"] not in have]; n = F.limit(o["plan"], "running")
        if 0 <= n < sum(c["org"] == org and not c["over"] for c in self.camps.values()) + len(rows): raise ValueError("plan")
        cents = [-(-r["limit"] * a["rate"][1] // a["rate"][0]) for r in rows]
        if o["limit"] is not None and sum(self._whole(c) for c in self.camps.values() if c["org"] == org) + sum(cents) > o["limit"]: raise ValueError("ceiling")
        out = {"ids": [], **{x: sum(r[x] for r in rows) for x in ("limit", "spent", "results")}}; day = int(time.time()) // 86400
        for r, total in zip(rows, cents):
            i = uuid7(); q = Q.Reach(total, {k: total}); q.p[k].update(has=total, state="confirmed")
            self.camps[i] = {"whole": total, "pace": False, "opened": {day: 0}, "busy": [], "org": org, "name": r["name"], "brief": {"files": [], "words": {}, "products": []}, "by": {k: []}, "link": "", "of": {k: {"hours": [], "who": {}, "days": None}}, "first": {k: total},
                             "reach": q, "refs": {k: r["ref"]}, "keys": {}, "n": 0, "seen": {}, "over": False, "diff": {}, "stop_at": None, "inside": None, "who": self.control.hand(who), "why": [], "anyway": [], "watch": {}, "days": {}, "by_day": {}, "notes": [], "button": None, "due": {},
                             "exact": {k: (total, r["limit"])}}
            self.look(i); out["ids"].append(i)
        self.control._keep(org, who, "moved_in", "", 0, len(rows), platform=k); self._log("adreach.adopted", platform=k, campaigns=len(rows)); return out

    def _rate(self, c, k): return [1, 1] if (p := K.platform_of(k)) == "lynkomni" else self._row(c["org"])["accounts"][p]["rate"]
    def _units(self, c, k, cents): x = c.get("exact", {}).get(k); return x[1] if x and x[0] == cents else Q.abroad(cents, self._rate(c, k))      # a limit taken over stays exactly what it was
    def _cents(self, c, k, units):
        a, b = self._rate(c, k)
        return -(-units * b // a)                                                    # rounded up: what was spent is never made to look smaller

    def turn(self, i):
        """Ask what must be asked, again with the same key where an answer never came, and take in the answers."""
        c = self.camps[i]; r = c["reach"]
        for k, cents in r.ask(): c["n"] += 1; c["keys"][k] = (f"{i}:{c['n']}", cents)
        for k in list(c["keys"]):
            key, cents = c["keys"][k]; p = K.platform_of(k); there = self.world[p]
            try:
                if k in c["refs"]: a = there.set_limit(c["refs"][k], key, self._units(c, k, cents))
                else: a = there.put(c["who"] if p == "lynkomni" else self._row(c["org"])["accounts"][p]["ref"], key, self._adverts(i, k), self._units(c, k, cents))
            except AdPlatformDown: continue
            del c["keys"][k]
            if a.get("ref"): c["refs"][k] = a["ref"]; self.steady.begun(i, k)
            r.answer(k, "refused" not in a, a.get("refused", ""))
            self._log("adreach.answered", campaign=i, platform=k, ok="refused" not in a, why=a.get("refused", ""))
        for k in list(c["due"]):                                                         # areas ticked or unticked while it runs
            if k not in c["refs"] or r.stopping: del c["due"][k]; continue
            if self.steady.held(i, k): continue                                          # it waits for the others of the day (services/ad_steady.py)
            try: a = self.world[K.platform_of(k)].areas(c["refs"][k], c["due"][k], self._adverts(i, k))
            except AdPlatformDown: continue
            del c["due"][k]; self.steady.landed(i, k, "refused" not in a); self._log("adreach.areas", campaign=i, platform=k, ok="refused" not in a, why=a.get("refused", ""))
        if r.stopping and not c["keys"] and all(x["state"] in ("stopped", "failed") for x in r.p.values()):
            c["over"] = True
            for k, ref in c["refs"].items():
                if K.platform_of(k) == "lynkomni": self.world["lynkomni"].close(ref)

    def look(self, i):
        """Read every platform; a closed account leaves, a difference from what was agreed is kept for a person to see."""
        c = self.camps[i]; r = c["reach"]; c["diff"] = {}; wait = self.detail.settle(i)
        for k, ref in c["refs"].items():
            if k in wait: c["seen"].setdefault(k, {})["late"] = True; continue
            try: a = self.world[K.platform_of(k)].look(ref)
            except AdPlatformDown: c["seen"].setdefault(k, {})["late"] = True; continue
            self.more.answered(K.platform_of(k)); was = c["seen"].get(k, {}); a = self.detail.shifted(c, k, a)
            if a["results"] < was.get("results", 0) or a["claimed"] < was.get("claimed", 0): c["notes"].append({"what": "corrected", "platform": k, "from": [was["results"], was["claimed"]], "to": [a["results"], a["claimed"]]})
            c["seen"][k] = {**a, "late": False}; r.spent(k, self._cents(c, k, a["spent"]))
            if a["state"] in ("blocked", "refused") and r.p[k]["state"] not in ("failed", "stopped"): c["keys"].pop(k, None); r.lose(k, a["why"]); self._log("adreach.lost", campaign=i, platform=k, why=a["why"])
            elif r.p[k]["asked"] is None and a["limit"] != self._units(c, k, r.p[k]["has"]) and a["state"] != "blocked": c["diff"][k] = {"agreed": self._units(c, k, r.p[k]["has"]), "there": a["limit"]}
            if k not in c["due"] and (w := self.button.differs(c, k, a)): c["diff"].setdefault(k, {}).update(w)

        self.inbox.gather(i)

    def rest(self, i, why, on=True):
        """Rest for a reason (sold out, too busy, a wrong price), and wake once no reason is left; the owner sees each one."""
        c = self.camps[i]
        if c["over"] or c["reach"].stopping or (why in c["why"]) == on or (on and why in c["anyway"]): return False
        c["why"] = c["why"] + [why] if on else [w for w in c["why"] if w != why]
        c["reach"].rest(bool(c["why"])); self._log("adreach.resting" if on else "adreach.awake", campaign=i, why=why); self.turn(i); return True

    def run_anyway(self, who, i, why):
        """The person's undo: this reason no longer rests this campaign. A freeze for safety is lifted only by thaw(),
        a link that leads somewhere else only by link_look()."""
        c = self._mine(who, i)
        if why in ("security", "link", "stopped") or (why == "rights" and any(X.E[k]["kind"] == "post" for k in c.get("extras") or {})): return why
        if why not in c["why"]: return "nothing"
        c["anyway"].append(why); self.rest(i, why, False); return ""

    def pause(self, who, ids, on=True):
        """The person's own pause, for one campaign or many at once; every other reason to rest stays as it is. Returns those that changed."""
        ids = [ids] if isinstance(ids, str) else list(ids)
        for i in ids: self._mine(who, i)                                               # all of them are theirs before any of them changes
        return [i for i in ids if self.rest(i, "paused", on)]

    def watch(self, who, i, **what):
        """What this campaign follows in the business: listing (LynkMarket and LynkStock), price (the one its words name), page (checked by its
        address), queue {place, section, most} in minutes, rights (the last day its photo, song or creator may be used), loss (cents without an order)."""
        c = self._mine(who, i)
        if set(what) - {"listing", "price", "page", "queue", "rights", "loss"}: raise ValueError("watch")
        c["watch"].update(what)

    def freeze(self, org, why="security"):
        """A strange sign-in with a new card and a big budget: everything of this business rests until its owner has proved who they are."""
        self._row(org)["frozen"] = True; self._log("adreach.frozen", why=why)
        return [i for i, c in self.camps.items() if c["org"] == org and self.rest(i, why)]

    def link_moved(self, i, where):
        """Where the link of an ad ends now (its site and page). The first answer is kept; another one later rests the ad everywhere until a person
        at LynkOmni has looked, also when it changes back meanwhile. True when it rests for this now."""
        c = self.camps[i]
        if c.get("lands") is None: c["lands"] = where; return False
        if where == c["lands"]: return False
        c["moved"] = where; return self.rest(i, "link")

    def link_waiting(self): return [{"campaign": i, "was": c["lands"], "now": c["moved"]} for i, c in self.camps.items() if "link" in c["why"] and not c["over"]]

    def link_look(self, who, i, ok, why=""):
        """A person at LynkOmni looked at the new page: the ad goes on with it, or stops everywhere for good."""
        if self.p.ad_sales.desk.teams.get(who) != "staff": return "role"
        c = self.camps[i]
        if "link" not in c["why"]: return "nothing"
        if not ok and not why.strip(): return "why"
        self._log("adreach.link_looked", campaign=i, by=who, ok=bool(ok))
        if ok: c["lands"] = c.pop("moved"); self.rest(i, "link", False)
        else:
            c["stop_at"] = int(time.time()) if c["stop_at"] is None else c["stop_at"]; c["reach"].stop()
            for _ in range(2): self.turn(i)
        return ""

    def thaw(self, who, step_up, now=None):
        """step_up: the pass of the step-up card (unlock everything), checked by identity for this very person; without it nothing is lifted."""
        org = self._org(who)
        if not self.p.account.ways.step_up_valid(step_up, "unlock_everything", now=now, person=who): return "step_up"
        self._row(org)["frozen"] = False
        for i, c in self.camps.items():
            if c["org"] == org: self.rest(i, "security", False)
        return ""

    def lead(self, org, lead_id, code, name=None, phone=None, email=None, agreed=False, talk=None, answers=None):
        """talk: (campaign, platform key, message id) where the person wrote inside the platform, so an answer can go there. A contact form of a platform. It is kept only with the person's own yes, in LynkCRM and its vault; the log holds its number and the advert."""
        if not agreed or lead_id in self.leads: return False
        self.leads[lead_id] = {"org": org, "code": code, "name": name, "phone": phone, "email": email, "record": None, "talk": talk, "answers": [list(x) for x in answers or []], "day": int(time.time()) // 86400}
        self.p.flow.on_event(self._row(org)["shop"], {"id": f"lead:{lead_id}", "type": "AdLeadReceived", "payload": {"lead": lead_id}}); return True

    def from_advert(self, org, order_id, code):
        """The page hands over the advert's code with the order; it counts only when LynkOmni's own books say the order is paid."""
        self.waits[order_id] = (org, code)

    def day(self, i, day=None):
        """Once a day: look, move a little from the dearest to the cheapest result, and ask."""
        self.look(i); c = self.camps[i]
        c["opened"].setdefault(int(time.time()) // 86400 if day is None else day, sum(r["spent"] for r in c["reach"].p.values()))
        x = [sum(r["spent"] for r in c["reach"].p.values()), sum(v.get("results", 0) for v in c["seen"].values())]
        if not c["days"] or list(c["days"].values())[-1] != x or day is not None: c["days"][len(c["days"]) if day is None else day] = x
        c["by_day"][int(time.time()) // 86400 if day is None else day] = {k: [x["spent"], c["seen"].get(k, {}).get("results", 0)] for k, x in c["reach"].p.items() if k in c["refs"]}
        self.lead_.old(); self.button.day(i); self.detail.follow(i); self.extras.follow(i, day)
        m = None if c.get("test") and not self.tests[c["test"]]["chosen"] and not c["over"] else c["reach"].move({k: v.get("results", 0) for k, v in c["seen"].items() if not v.get("late")}, {k: Q.lately(c["by_day"], k) for k in c["refs"] if any(k in v for v in c["by_day"].values())})
        today_ = int(time.time()) // 86400 if day is None else day; self._ended(i, today_); self.changed.ended(i, today_); self.better.note(i, today_); self.changes.seen(i, today_)
        self.advance(c["org"], day, i)
        if m: self._log("adreach.moved", campaign=i, source=m[0], to=m[1], cents=m[2])
        self.turn(i); return m

    def put_right(self, who, i, k):
        """The one button for a difference: the limit LynkAds agreed is asked for again."""
        c = self._mine(who, i); 
        if k not in c["diff"]: return "nothing"
        if "areas" in c["diff"][k]: self.steady.due(i, k)
        if "agreed" not in c["diff"][k]: self.turn(i); return ""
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

    # ---- a platform ends a kind of ad
    def format_ends(self, f, day):
        """A platform said that it takes this kind of ad away: from this day it shows nowhere. None: it stays after all."""
        if f not in F.FORMAT: raise ValueError("format")
        self.leaving.pop(f, None) if day is None else self.leaving.__setitem__(f, day); self._log("adformat.ends", format=f, day=day)

    def _instead(self, c, k, f, day=None):
        """The kinds this campaign could use there instead: ready as it is and not ending themselves, the same family first."""
        o = self._row(c["org"]); ready = F.spread(c["brief"], o["plan"], self.live(o["country"]), list(o["accounts"])); p = K.platform_of(k)
        return sorted((g for g, miss in ready.items() if not miss and F.FORMAT[g]["platform"] == p and g not in self.leaving and g not in c["by"][k]), key=lambda g: (F.FORMAT[g]["family"] != F.FORMAT[f]["family"], g))

    def ending(self, org):
        """Every running ad that uses a kind which ends: [{campaign, platform, format, day, instead}], the soonest first."""
        out = [{"campaign": i, "platform": k, "format": f, "day": self.leaving[f], "instead": self._instead(c, k, f)} for i, c in self.camps.items() if c["org"] == org and not c["over"] and not c["reach"].stopping
               for k, fs in c["by"].items() if c["reach"].p[k]["state"] != "failed" and k not in c["reach"].off for f in fs if f in self.leaving]
        return sorted(out, key=lambda x: (x["day"], x["campaign"], x["platform"], x["format"]))

    def swap(self, who, i, f, g):
        """Another kind in place of one that ends, in the running ad: same money, same days, nothing stops."""
        c = self._mine(who, i); self.control._may(who, "start"); k = next((k for k, fs in c["by"].items() if f in fs), None)
        if k is None: return "nothing"
        if g not in self._instead(c, k, f): return "format"
        self._swap(i, k, f, g); self.control._keep(c["org"], who, "format", i, f, g); return ""

    def _swap(self, i, k, f, g):
        c = self.camps[i]; c["by"][k] = [x for x in c["by"][k] if x != f] + ([g] if g else [])
        if k in c["refs"]: self.steady.due(i, k)
        self._log("adformat.changed", campaign=i, was=f, now=g or ""); self.turn(i)

    def _ended(self, i, today):
        """Nobody changed it in time: the kind goes; what the campaign has beside it runs on, else the nearest kind takes its place, else this
        platform is left and its unused money goes to the others."""
        c = self.camps[i]
        if c["over"] or c["reach"].stopping: return
        for k in list(c["by"]):
            if k in c["reach"].off or c["reach"].p[k]["state"] == "failed": continue
            for f in [f for f in c["by"][k] if self.leaving.get(f, today + 1) <= today]:
                g = None if len(c["by"][k]) > 1 else next(iter(self._instead(c, k, f)), None)
                if g or len(c["by"][k]) > 1: self._swap(i, k, f, g); continue
                c["reach"].drop(k); c["notes"].append({"what": "format_ended", "platform": k, "format": f}); [self.turn(i) for _ in range(2)]

    def fix(self, who, i, brief):
        """The corrected ad to every platform that refused it, all in one go, each with the part of the budget it began with; the total never grows.
        Returns {again: platforms asked again, still: {format: what it misses}, closed: platforms that closed the account: those are appealed
        there and never tried another way, own: LynkOmni's own places, whose new words go through the staff look (services/ad_sales.py)}."""
        c = self._mine(who, i); self.control._may(who, "start"); r = c["reach"]; org = c["org"]
        if c["over"] or r.stopping: raise ValueError("over")
        if self._row(org)["frozen"]: raise PermissionError("frozen")
        lands = {k for g in c["of"].values() for k in g["who"].get("countries", [])}
        if bad := [e for e in self.waves.wrong(org, brief, c["link"], sorted(lands), 0) if e[2] != "most"]: raise ValueError(bad[0][2])
        seems = self.fair.seems(org, brief) if c.get("about") not in CH.FAIR["kinds"] else ""
        if seems in CH.FAIR["everybody"] and any(CH.shuts(self.lists.as_choices(g["who"])) for g in c["of"].values()): raise ValueError("fair")
        c["looks"] = seems if seems in CH.FAIR["everybody"] else c.get("looks", "")
        ready = self.plan(who, brief)["ready"]; out = {"again": [], "still": {}, "closed": [], "own": []}
        no = [k for k, x in r.p.items() if x["state"] == "failed" and k not in r.off]
        for k in no:
            if K.platform_of(k) == "lynkomni": out["own"].append(k); continue
            if c["seen"].get(k, {}).get("state") == "blocked": out["closed"].append(k); continue
            miss = {f: m for f in c["by"][k] if (m := ready.get(f, [["format", "closed", 0]]))}
            if miss: out["still"].update(miss)
            if len(miss) == len(c["by"][k]): continue
            c["by"][k] = [f for f in c["by"][k] if f not in miss]; out["again"].append(k)
        if not out["again"]: return out
        c["brief"] = brief
        for k in out["again"]:
            r.back(k)
            if k in c["refs"]: self.steady.due(i, k); continue
            r.off.add(k)
        r.join({k: c["first"][k] for k in out["again"] if k not in c["refs"]})
        self.control._keep(org, who, "fixed", i, "", ""); self._log("adreach.fixed", campaign=i, platforms=sorted(out["again"]))
        for _ in range(2): self.turn(i)                                                  # what the others give back is confirmed first, then asked for here
        return out

    def crisis(self, who, word="", product=""):
        """One word or product out of every campaign everywhere: {campaign: platforms that have not answered yet}."""
        org, out = self._org(who), {}
        for i, c in self.camps.items():
            text = " ".join(x for w in (c["brief"]["words"], c["brief"].get("more", {})) for t in w.values() for x in t).casefold()
            if c["org"] == org and not c["over"] and ((word and word.casefold() in text) or (product and product in c["brief"]["products"])): out[i] = self.stop(who, i)
        return out

    # ---- orders and one honest count
    def order(self, org, order_id, code, state="confirmed", money=None, first=None, kind="sale", of=None, rate=None):
        """A confirmed sale, or its return. code: the ad code of the link the order began from ("" for none). The same order counts once.
        money: {value, goods, delivery, fees, tax} in US cents, what is not known yet left out; a later call adds to it.
        first: whether the shop's own records say this is this customer's first order here; only that yes or no is kept, never who.
        kind: sale (till or online), booking, sign_up, basket or form (on the business's own website), call or visit (a visit the shop itself wrote down with the ad's code; never a position); a call or visit is counted beside the orders, never as one. of: the order this belongs to (a till that hands over an
        online order), so it is no second one. rate: [units, US cents] of that day when money is in another currency's smallest units."""
        if kind not in ("sale", "booking", "call", "visit", "sign_up", "basket", "form"): raise ValueError("kind")
        if of is not None and of in self.orders.get(org, {}): return
        if set(money or ()) - {"value", *N.COSTS} or any(not isinstance(v, int) or v < 0 for v in (money or {}).values()): raise ValueError("money")
        was = self.orders.setdefault(org, {}).get(order_id, {})
        self.orders[org][order_id] = {**was, **({k: CREDIT.worth(v, rate, k != "value") for k, v in (money or {}).items()} if rate else money or {}), "kind": kind, **({} if first is None else {"first": bool(first)}), "id": order_id, "code": code, "state": state}

    def kinds(self, who, i):
        """What came of one campaign, each once: {sale, booking, call, visit, returned}."""
        c = self._mine(who, i); out = {"sale": 0, "booking": 0, "call": 0, "visit": 0, "sign_up": 0, "basket": 0, "form": 0, "returned": 0}
        for o in self.orders.get(c["org"], {}).values():
            if o["code"].startswith(i + "."):
                if o["state"] == "confirmed": out[o.get("kind", "sale")] += 1
                elif o["state"] == "returned": out["returned"] += 1
        return out

    # ---- a sale long after the ads that led to it
    def rule_of_credit(self, who, rule):
        org = self._org(who); self.control._may(who, "settings")
        if rule not in CREDIT.RULES: raise ValueError("rule")
        self.control._keep(org, who, "credit", "", self._row(org).get("credit", "last"), rule); self._row(org)["credit"] = rule
    def touched(self, org, lead_id, code, day):
        """An ad that somebody came through who has agreed to be written to: kept with their contact, by its number only."""
        x = self.leads.get(lead_id)
        if not x or x["org"] != org: return False
        x.setdefault("touches", []).append([code, day]); return True
    def signed(self, org, lead_id, cents, day):
        """The contract with this contact is signed. {rule, credit: {ad code: cents}}, by the rule the business chose."""
        x = self.leads.get(lead_id); rule = self._row(org).get("credit", "last")
        if not x or x["org"] != org or x.get("signed"): return None
        x["signed"] = {"rule": rule, "credit": CREDIT.credit(x.get("touches", []), rule, cents, day)}; self._log("adcredit.signed", rule=rule, ads=len(x["signed"]["credit"])); return x["signed"]

    def truth(self, who, i):
        self._mine(who, i); return self.truth_of(i)

    def truth_of(self, i):
        c = self.camps[i]; org = c["org"]; want = (c.get("lead") or {}).get("counts") or "order"; want = ("sale", "booking") if want == "order" else (want,)
        rows = [{"id": o["id"], "by": o["code"].split(".", 1)[1] if o["code"].startswith(i + ".") else "", "state": o["state"]} for o in self.orders.get(org, {}).values() if o.get("kind", "sale") in want]
        return Q.truth(rows, {k: v.get("claimed", 0) for k, v in c["seen"].items()})

    def advice(self, who, i):
        """What each platform suggests itself, as its own word beside LynkAds' own (improvement 203): {platform: [{id, kind, cents or None}]}. A person decides; nothing is done by it."""
        c = self._mine(who, i); out = {}
        for k, ref in c["refs"].items():
            if K.platform_of(k) == "lynkomni" or not c["reach"]._live(k): continue
            try: rows = self.world[K.platform_of(k)].advice(ref)
            except AdPlatformDown: continue
            rows = [{"id": str(r["id"]), "kind": r["kind"], "cents": self._cents(c, k, r["n"]) if type(r.get("n")) is int else None} for r in rows if r.get("kind") in ("budget", "bid", "people", "picture", "words")]
            if rows: out[k] = rows
        return out

    def customers(self, who): return N.customers([{"by": o["code"], "state": o["state"], "first": o.get("first")} for o in self.orders.get(self._org(who), {}).values()])

    def results(self, who, a, b):
        """Every campaign of this business from day a to day b, by platform, campaign and day, beside the same length of time before it, and what
        LynkOmni's own books say about orders beside what each platform says."""
        org = self._org(who); mine = {i: c for i, c in self.camps.items() if c["org"] == org}; runs = [{"id": i, "days": c["by_day"]} for i, c in mine.items()]
        truth = {}
        for i in mine:
            for k, r in self.truth_of(i)["platforms"].items(): t = truth.setdefault(K.platform_of(k), [0, 0]); t[0] += r["counted"]; t[1] += r["claimed"]
        return {**{by: T.table(runs, by, a, b) for by in ("platform", "campaign", "day")}, "total": T.total(runs, a, b), "before": T.total(runs, 2 * a - b - 1, a - 1), "orders": truth}

    def report_link(self, who, a, b, days=7, password=None, names=None):
        """A report for a client or a partner behind a link of LynkFiles that ends by itself: totals by platform from day a to day b, never a
        campaign's name, a customer or an order. names: the words of its table in the reader's language. Returns (link id, its secret, file id)."""
        org = self._org(who); shop = self._row(org)["shop"]; self.control._may(who, "budget"); w = {"platform": "Platform", "spent": "Spent (USD)", "results": "Results", "all": "All together", **(names or {})}
        if not shop: raise ValueError("shop")
        if b < a: raise ValueError("days")
        r = self.results(who, a, b); usd = lambda c: f"{c // 100}.{c % 100:02d}"; when = lambda d: time.strftime("%Y-%m-%d", time.gmtime(d * 86400))                       # noqa: E731
        cell = lambda x: '"' + str(x).lstrip("=+-@\t\r").replace('"', '""') + '"'                                                                                       # noqa: E731 nothing in it can run as a formula
        rows = [[f"{when(a)} / {when(b)}"], [w["platform"], w["spent"], w["results"]], *([p, usd(c), n] for p, c, n, _ in r["platform"]), [w["all"], usd(r["total"][0]), r["total"][1]]]
        did = self.p.files.store(shop, who, "other", f"adreport:{uuid7()}", "statement", "\n".join(",".join(map(cell, x)) for x in rows).encode())
        lid, secret = self.p.files.share(shop, did, who, "view", days, password); self._log("adreach.report_shared", days=days, password=password is not None); return lid, secret, did

    def left(self, who):
        """What is left after goods, delivery, fees, tax and the adverts themselves, by campaign, the best first."""
        org = self._org(who); rows = N.left([{**{k: o.get(k) for k in ("value", *N.COSTS)}, "by": o["code"].split(".", 1)[0], "state": o["state"]} for o in self.orders.get(org, {}).values()],
                                            {i: sum(x["spent"] for x in c["reach"].p.values()) for i, c in self.camps.items() if c["org"] == org})
        return [[i, *rows[i]] for i in N.best(rows)]

    def why(self, who, a, b):
        """Why the results from day a to day b differ from the same length of time before."""
        org = self._org(who); runs = [{"id": i, "days": c["by_day"]} for i, c in self.camps.items() if c["org"] == org]; was, now = ({r[0]: [r[1], r[2]] for r in T.table(runs, "platform", *d)} for d in ((2 * a - b - 1, a - 1), (a, b)))
        w = N.why(was, now); return {**w, "says": N.says(w, sum(v[1] for v in was.values()))}

    def path(self, who, i):
        """From seen to ordered for one campaign: [seen, clicks, orders, platforms that do not say]."""
        c = self._mine(who, i); rows = {}
        for k, v in c["seen"].items():
            r = rows.setdefault(K.platform_of(k), {"seen": 0, "clicks": 0})
            for n in ("seen", "clicks"): r[n] = None if r[n] is None or v.get(n) is None else r[n] + v[n]
        seen, clicks, silent = N.path(rows); return [seen, clicks, sum(r["counted"] for r in self.truth_of(i)["platforms"].values()), silent]

    def report(self, who, i):
        c = self._mine(who, i); r = c["reach"]
        return {"total": self._whole(c), "most": self._whole(c), "now": self._most(c), "spent": sum(x["spent"] for x in r.p.values()), "over": c["over"],
                "platforms": {k: {**x, "late": bool(c["seen"].get(k, {}).get("late")), "results": c["seen"].get(k, {}).get("results", 0), "adverts": {f: w for f, w in c["seen"].get(k, {}).get("adverts", {}).items() if w}} for k, x in r.p.items()}}
