"""What each platform says about an ad beyond spent and results, for how many days a sale counts there, and the target of an ad that bids for profit
(LynkAds, ADS piece 7; improvements 179 to 182 and 222), on core/ad_detail.py. A platform that does not answer is asked again later; older reports
never change; the target never touches a budget."""
import time

from core import ad_detail as D, ad_choices as CH
from core.ad_campaign import platform_of
from services.ad_platforms import AdPlatformDown


class AdDetail:
    def __init__(self, outside): self.x, self.last, self.asks = outside, {}, {}

    # ---- 179 to 181
    def says(self, who, i):
        """{platform: {"age", "gender", "device", "hour": parts, "video", "judged", "counts": [click, view] or None, "asked": the same while it waits, "late": it did
        not answer now and this is its last word}} for every outside platform of this campaign."""
        c = self.x._mine(who, i); out = {}
        for k, ref in c["refs"].items():
            p = platform_of(k)
            if p == "lynkomni": continue
            late = False
            try:
                a = self.x.world[p].detail(ref); self.last[(i, k)] = [a, c["seen"].get(k, {}).get("results", 0), c["reach"].p[k]["spent"]]
            except AdPlatformDown: late = True
            a, n, spent = self.last.get((i, k), (None, 0, 0)); a = a or {}; e = D.P.get(p, {}); seen = c["seen"].get(k, {}).get("seen"); r = {"late": late}
            for kind in e.get("kinds", ()):
                if a.get(kind): r[kind] = D.parts(kind, {y: [self.x._cents(c, k, v[0]), v[1]] for y, v in a[kind].items()}, spent, n)
            if e.get("video") and (v := D.video(a.get("video"))): r["video"] = v
            if (j := D.judged(p, a.get("judged"), seen)): r["judged"] = j
            out[k] = {**r, "counts": self.days(i, k), "asked": self.asks.get((i, k), [None, None])[1]}
        return out

    # ---- 182
    def days(self, i, k):
        """[days after a click, days after a view] as this platform counts now; None where nobody knows."""
        c, e = self.x.camps[i], D.P.get(platform_of(k)); past = c.get("counts", {}).get(k); return past[-1][1:] if past else list(e["start"]) if e else None

    def count(self, who, i, k, click, view, today=None):
        """A sale counts for other days at this platform, from now on. What the reports said before stays as it is."""
        x = self.x; c = x.control._here(who, i); p = platform_of(k)
        if x.control._may(who, "budget") != "yes": raise PermissionError("role")
        if k not in c["refs"]: raise ValueError("platform")
        if c["over"] or not c["reach"]._live(k): return "over"
        if not D.days_ok(p, click, view): raise ValueError("days")
        if self.days(i, k) == [click, view] and (i, k) not in self.asks: return "same"
        c["n"] += 1; self.asks[(i, k)] = [f"{i}:{c['n']}", [click, view], who, today]; x.look(i); return "waits" if (i, k) in self.asks else c["count_no"].pop(k, "") if c.get("count_no") else ""

    def alike(self, who, i, today=None):
        """The same days at every platform that can, so that their figures may be compared. {platform: what became of it}, those that count so already left out."""
        c = self.x._mine(who, i); w = CH.REPORT["alike"]
        return {k: self.count(who, i, k, *w, today=today) if D.days_ok(platform_of(k), *w) else "platform" for k in list(c["refs"]) if platform_of(k) in D.P and c["reach"]._live(k) and self.days(i, k) != w}

    def settle(self, i):
        """Before every look: the change of days that still waits is asked for again with the same key. Returns the platforms that did not answer; their
        figures are left alone, because nobody knows yet which way they were counted."""
        c, wait = self.x.camps[i], []
        for (n, k), (key, w, who, today) in list(self.asks.items()):
            if n != i: continue
            try: a = self.x.world[platform_of(k)].counts(c["refs"][k], key, *w)
            except AdPlatformDown: wait.append(k); continue
            del self.asks[(n, k)]
            if "refused" in a: c.setdefault("count_no", {})[k] = a["refused"]; continue
            d = int(time.time()) // 86400 if today is None else today; e = D.P[platform_of(k)]["start"]
            past = c.setdefault("counts", {}).setdefault(k, [[d, *e]]); past.append([d, *w]); s = c.setdefault("shift", {}).setdefault(k, [0, 0])
            for m in (0, 1): s[m] += a["now"][m] - a["was"][m]
            self.x.control._keep(c["org"], who, "count", i, past[-2][1], w[0], platform=k); self.x._log("addetail.counts", campaign=i, platform=k, click=w[0], view=w[1])
        return wait

    def shifted(self, c, k, a):
        """The platform's figures, less what only came in or went out because the days were changed."""
        s = c.get("shift", {}).get(k); return {**a, "results": max(0, a["results"] - s[0]), "claimed": max(0, a["claimed"] - s[1])} if s else a

    def counted(self, who, a, b):
        """For the result page: {platform: [[click, view], …]}, the days a sale counted for between day a and day b, over all campaigns of the business."""
        org, out = self.x._org(who), {}
        for i, c in self.x.camps.items():
            if c["org"] != org: continue
            for k in c["refs"]:
                p = platform_of(k)
                if p in D.P:
                    for w in D.counted(c.get("counts", {}).get(k) or [[a, *D.P[p]["start"]]], a, b):
                        if w not in out.setdefault(p, []): out[p].append(w)
        return out

    # ---- 222
    def left(self, i):
        """What the latest sales left before the ad was paid: [cents, sales] of this ad, else of all this business's ads, else None."""
        c = self.x.camps[i]; rows = [o for o in reversed(list(self.x.orders.get(c["org"], {}).values())) if o["code"] and o.get("kind", "sale") in ("sale", "booking")]
        return D.margin([o for o in rows if o["code"].startswith(i + ".")]) or D.margin(rows)

    def follow(self, i):
        """Once a day, and when costs change: the target of an ad that bids for profit follows what a sale leaves. Returns {platform: [old, new]} for those that moved."""
        c = self.x.camps[i]; b = c.get("bid") or {}
        if b.get("how") != "profit" or c["over"] or c["reach"].stopping: return {}
        m, out, aims = self.left(i), {}, c.setdefault("aims", {}); true = self.x.truth_of(i)["platforms"]
        if m and c["refs"]: self.x.rest(i, "no_profit", m[0] <= 0)
        if m and m[0] <= 0: return {}
        for k in c["of"]:
            if platform_of(k) == "lynkomni" or not c["reach"]._live(k): continue
            t = true.get(k, {"counted": 0, "claimed": 0}); new = D.aim(m, b["n"], t["counted"], t["claimed"]); old = aims.get(k)
            if new is not None: new = min(new, self.x._whole(c))
            if new is None or not D.moves(old, new): continue
            aims[k] = new; out[k] = [old, new]
            if k in c["refs"]: self.x.steady.due(i, k, old is not None and new > old)
            self.x._log("adprofit.aim", campaign=i, platform=k, was=old or 0, now=new)
        return out

    def aim(self, who, i):
        """For the page: {"left": what one sale leaves in cents, or None, "sales": of how many, "aims": {platform: the most one result may cost}}."""
        c = self.x._mine(who, i); m = self.left(i); return {"left": m and m[0] // m[1], "sales": m[1] if m else 0, "aims": dict(c.get("aims", {}))}
