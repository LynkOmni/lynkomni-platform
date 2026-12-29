"""Changing ads that run, one or many at once, ads that are put away, the figures a business wants to see, the report by email and a preview before an ad
runs (LynkAds, EVERY OPTION piece 2), on core/ad_change.py. Nothing is sent anywhere while one platform could not take it."""
import time

from core import ad_change as G, ad_choices as CH, ad_extras as X, ad_formats as F
from core.ad_campaign import platform_of


class AdChange:
    def __init__(self, outside): self.x, self.away, self.chosen, self.mails, self.said = outside, set(), {}, {}, []

    # ---- a running ad
    def _brand(self, c, brief):
        x = self.x; lands = sorted({k for g in c["of"].values() for k in g["who"].get("countries", [])})
        bad = [e for e in x.waves.wrong(c["org"], brief, c["link"], lands, 0) if e[2] != "most"]; seems = x.fair.seems(c["org"], brief) if c.get("about") not in CH.FAIR["kinds"] else ""
        if seems in CH.FAIR["everybody"] and any(CH.shuts(x.lists.as_choices(g["who"])) for g in c["of"].values()): bad.append([-1, "about", seems])
        return bad, seems

    def looks_wrong(self, who, i, brief):
        """What stands in the way of new words or files, everywhere: the business's own rules, and each platform none of whose formats can take them."""
        c = self.x._mine(who, i); bad, _ = self._brand(c, brief); ready = self.x.plan(who, brief)["ready"]
        for k, fs in c["by"].items():
            if platform_of(k) == "lynkomni" or not c["reach"]._live(k) or any(F.FORMAT[f].get("post") for f in fs): continue
            miss = {f: ready.get(f, [["format", "closed", 0]]) for f in fs}
            if fs and all(miss.values()): bad.append([-1, "platform", platform_of(k), miss[fs[0]][0]])
        return bad

    def change(self, who, i, brief=None, last=None, today=None):
        """New words or files and a new last day for a running ad, everywhere in one go. Returns what is wrong; with nothing wrong it is sent."""
        x = self.x; c = x.control._here(who, i); today = int(time.time()) // 86400 if today is None else today; bad = []
        if x.control._may(who, "start") != "yes": raise PermissionError("role")
        if c["over"] or c["reach"].stopping: return [[-1, "ad", "over"]]
        if x._row(c["org"])["frozen"]: raise PermissionError("frozen")
        days = next((g["days"] for g in c["of"].values() if g["days"]), None)
        test = c.get("test") and not x.tests[c["test"]]["chosen"]
        if brief is not None:
            if test: bad.append([-1, "words", "held"])                                 # a test of two ads keeps both as they began, or it proves nothing
            bad += self.looks_wrong(who, i, brief)
        if last is not None:
            if (w := G.last_wrong(days[0], days[1], last, today, bool(test) or any(F.FORMAT[f]["buy"] == "booked" for fs in c["by"].values() for f in fs)) if days else "held"): bad.append([-1, "last", w])
        if bad: return bad
        if brief is not None:
            _, seems = self._brand(c, brief); c["looks"] = seems if seems in CH.FAIR["everybody"] else c.get("looks", "")
            own = [k for k in c["refs"] if platform_of(k) == "lynkomni"]
            for k in own: self._own_words(c, k, brief)
            c["brief"] = brief; ready = x.plan(who, brief)["ready"]
            for k, fs in c["by"].items():
                if platform_of(k) != "lynkomni": c["by"][k] = [f for f in fs if F.FORMAT[f].get("post") or not ready.get(f, [1])] or fs
            x.control._keep(c["org"], who, "words", i, 0, 1)
        if last is not None:
            was = days[1]; c["end"] = last; c["busy"] = G.busy_cut(c["busy"], last)
            for g in c["of"].values():
                if g["days"]: g["days"] = [g["days"][0], last]
            if c["inside"]: c["inside"]["end"] = last
            x.control._keep(c["org"], who, "last", i, was, last)
            for k in c["refs"]:
                if platform_of(k) == "lynkomni":
                    for n in x.world["lynkomni"].camps[c["refs"][k]]["ads"]: x.p.ad_sales.desk.ads[n]["end"] = last; n in x.p.ad_sales.camp and x.p.ad_sales._sync(n)
        for k in c["refs"]:
            if c["reach"]._live(k) and (platform_of(k) != "lynkomni" or last is not None): x.steady.due(i, k, brief is not None)
        x._log("adchange.sent", campaign=i, words=brief is not None, last=last is not None); x.advance(c["org"], today, i)
        for _ in range(2): x.turn(i)
        return []

    def _own_words(self, c, k, brief):
        """On LynkOmni a person looks at the new words, and the old ones go on showing until then."""
        text = (brief["words"].get("text") or [""])[0]; c["inside"]["words"] = {lang: text for lang in c["inside"]["words"]}
        for n in self.x.world["lynkomni"].camps[c["refs"][k]]["ads"]: self.x.p.ad_sales.words(c["who"], n, dict(c["inside"]["words"]))

    def leave_word(self, who, i, k, word):
        """A search that does not suit the ad is left out from now on, where the platform has such a list and the ad has search words. "" or why not."""
        x = self.x; c = x.control._here(who, i); f = {"google": "g_words", "microsoft": "m_words"}.get(platform_of(k)); ex = c.get("extras") or {}
        if x.control._may(who, "start") != "yes": raise PermissionError("role")
        if k not in c["refs"] or not c["reach"]._live(k): return "over"
        if not f or f not in ex: return "words"
        new = [*dict.fromkeys([*ex.get(f"{f}_no", []), word])]
        if bad := X.wrong(f"{f}_no", new, {"link": c["link"]}, ex): return bad[0]
        x.extras.begin(c, {**ex, f"{f}_no": new}); x.steady.due(i, k); x.control._keep(c["org"], who, "words", i, 0, 1); x._log("adchange.word_out", campaign=i, platform=k); x.turn(i); return ""

    # ---- many at once: first shown, then done
    def replace(self, who, a, b, ids, go=False, today=None):
        """One word or phrase for another in many ads. {ad: [words before, words after, what is wrong]} for those that hold it; go: those without anything wrong are sent."""
        if not a.strip() or max(len(a), len(b)) > G.R["swap"]["letters"]: raise ValueError("words")
        out = {}
        for i in ids:
            c = self.x._mine(who, i); w = c["brief"]["words"]; new = G.swap_all(w, a, b)
            if new == w or c["over"] or c["reach"].stopping: continue
            brief = {**c["brief"], "words": new}; bad = [[-1, "words", "held"]] if c.get("test") and not self.x.tests[c["test"]]["chosen"] else self.looks_wrong(who, i, brief)
            out[i] = [w, new, self.change(who, i, brief, today=today) if go and not bad else bad]
        return out

    def many(self, who, ids, way, n, go=False):
        """One change of the budget for many ads. {ad: [now, then, why not or "" or "asked"]}; each goes through the business's own second person and steps."""
        if G.amount_wrong(way, n): raise ValueError("amount")
        rows = {i: [c["whole"], sum(r["spent"] for r in c["reach"].p.values())] for i in ids if not (c := self.x._mine(who, i))["over"] and not c["reach"].stopping}; out = {}
        for i, (then, why) in G.many(rows, way, n).items(): out[i] = [rows[i][0], then, self.x.control.budget(who, i, then) if go and not why else why]
        return out

    # ---- put away
    def put_away(self, who, ids, on=True):
        """Ads that are over leave the list and come back when asked; nothing is deleted. Returns those that changed."""
        out = [i for i in ids if (self.x._mine(who, i)["over"] or not on) and (i in self.away) != on]
        self.away = self.away | set(out) if on else self.away - set(out)
        if out: self.x._log("adchange.away", n=len(out), on=on)
        return out

    # ---- figures
    def choose(self, who, wanted):
        org = self.x._org(who); self.chosen[org] = G.figures(wanted); return self.chosen[org]

    def seen(self, i, day):
        """Once a day: how often each platform says it was seen and pressed, None where it does not say."""
        c = self.x.camps[i]; c.setdefault("by_seen", {})[day] = {k: [c["seen"].get(k, {}).get(n) for n in ("seen", "clicks")] for k in c["refs"]}

    def table(self, who, by, a, b):
        """{platform or ad: its chosen figures in their order} between two days."""
        org = self.x._org(who); mine = {i: c for i, c in self.x.camps.items() if c["org"] == org}; look = G.looks([{"id": i, "days": c.get("by_seen", {})} for i, c in mine.items()], by, a, b)
        want = self.chosen.get(org, G.R["start"]); return {r[0]: [G.figure(k, r[1], r[2], *look.get(r[0], [None, None])) for k in want] for r in self.x.results(who, a, b)[by]}

    # ---- the report by email
    def mail(self, who, every, people=()):
        """Every week or month a link to the results for people of the team; None ends it. Only the owner or a manager, and only people who may read the ads."""
        org = self.x._org(who); self.x.control._may(who, "budget")
        if every is None: self.mails.pop(org, None); self.x._log("adchange.mail", on=False); return []
        team = [p for p, o in self.x.p.ad_sales.desk.teams.items() if o == org]; bad = G.mail_wrong(every, list(people), team)
        if not bad: self.mails[org] = {"every": every, "people": list(dict.fromkeys(people)), "last": int(time.time()) // 86400}; self.x._log("adchange.mail", on=True, every=every, people=len(self.mails[org]["people"]))
        return bad

    def mail_day(self, org, day):
        """The people who get a link today: once for each week or month, never one who left the team, and nothing when no ad ran."""
        m = self.mails.get(org)
        if not m or not G.mail_due(m["every"], m["last"], day): return []
        first = m["last"]; m["last"] = day; ran = any(c["org"] == org and any(first <= int(d) <= day for d in c["by_day"]) for c in self.x.camps.values())
        return [p for p in m["people"] if self.x.p.ad_sales.desk.teams.get(p) == org] if ran else []

    # ---- a preview before it runs
    def preview(self, who, data, days=None, password=None):
        """The pictures of an ad as people will see it, behind a link of LynkFiles that ends by itself. It holds the ad only: no money, no days, nobody it is for. Returns (link id, secret, file id)."""
        org = self.x._org(who); self.x.control._may(who, "start"); shop = self.x._row(org)["shop"]; days = G.R["preview"]["days"] if days is None else days
        if not shop: raise ValueError("shop")
        did = self.x.p.files.store(shop, who, "other", f"adpreview:{len(self.said) + 1}", "other", data); lid, secret = self.x.p.files.share(shop, did, who, "view", days, password)
        self.said.append(lid); self.x._log("adchange.preview", days=days, password=password is not None); return lid, secret, did
