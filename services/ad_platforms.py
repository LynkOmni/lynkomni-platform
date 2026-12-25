"""Outside advertising platforms (LynkAds, owner 25 December 2026; build section 12): Facebook and Instagram, Google and YouTube, TikTok and
every other platform of catalog/ad-formats.v1.json sit behind this one interface. A new platform is a new connection, never new pages.
Until a platform is signed (ledger ad_platforms, country flag ads_outside) its places say Coming to your country soon.

Rules every connection keeps: the business's own account at the platform is used and the platform charges the business directly, so
LynkOmni pays nothing and holds nothing; every request carries a key and the same key never does a thing twice; only the platform's own
answer counts; a refusal comes back as a reason code; nothing about a customer is sent; keys are kept only as references."""

from core.ad_campaign import C
from services.billing import PRICE_CURRENCY


class AdPlatformDown(Exception):
    """No answer. The request may or may not have arrived: the same key is asked again."""


class AdPlatform:
    def join(self, org, account_ref):
        """The business connects its own account there: {"ok", "currency", "per_cent": [smallest units, US cents]}."""
        raise NotImplementedError

    def put(self, account_ref, key, adverts, limit):
        """Create the campaign with its adverts [{format, words, files, link}] and its limit for the whole time, in the account's own smallest
        units. {"ref"} when taken; {"refused": code} when not."""
        raise NotImplementedError

    def set_limit(self, ref, key, limit):
        """A new limit; 0 stops it. {"ok": True} or {"refused": code}."""
        raise NotImplementedError

    def look(self, ref):
        """What the platform says now: {"limit", "spent", "results", "claimed", "state": "checking"|"running"|"refused"|"stopped"|"blocked", "why", "adverts": {format: reason code}}."""
        raise NotImplementedError


class LynkOmniPlaces(AdPlatform):
    """LynkOmni's own places in the same campaign: the shared budget covers search results, screens, receipts and the rest beside the outside
    platforms. It asks services/ad_sales.py, which keeps every rule of its own: a person looks first, only seen adverts cost, never one cent
    over. extra: what LynkOmni's places need beside the words: {category, countries, start, end, lang, media, licensed}."""
    STREAM = C["own"]                                                                # format -> stream of catalog/ad-sales.v1.json

    def __init__(self, sales): self.sales, self.camps, self.done, self.per_cent = sales, {}, {}, [1, 1]
    def join(self, org, account_ref): return {"ok": True, "currency": PRICE_CURRENCY, "per_cent": [1, 1]}

    def _days(self, x): return max(1, x["end"] - x["start"] + 1)

    def put(self, account_ref, key, adverts, limit):
        if key in self.done: return self.done[key]
        from core import ad_media as AM, ad_sales as A
        from core.ad_reach import split
        extra, who = adverts[0]["extra"], account_ref
        streams = sorted({self.STREAM[a["format"]] for a in adverts if a["format"] in self.STREAM})
        streams = streams[:max(1, limit // A.P["day_min"])]
        ids, c = [], self.sales.countries(extra["countries"])
        for st, share in split(limit, {s: 1 for s in streams}).items():
            m = extra.get("media") if extra.get("media") and extra["media"]["format"] in AM.M["streams"][st]["formats"] else None
            how = A.S[st]["how"][0]; ad = {"name": extra["name"], "stream": st, "how": how, "places": list(A.S[st]["places"]), "countries": extra["countries"], "category": extra["category"], "licensed": extra.get("licensed", []),
                                           "price": A.floor(st, how, [x["index"] for x in c.values()] or [100]), "day": min(share, max(A.P["day_min"], -(-share // self._days(extra)))), "total": share, "start": extra["start"], "end": extra["end"], "words": extra["words"], "managed": False, "media": m}
            i = self.sales.draft(who, ad); r = self.sales.send(who, i, extra.get("now"))
            if r:
                bad = self.sales.check(i, extra.get("now"))
                for k in [*ids, i]: self.sales.end(who, k)
                self.done[key] = {"refused": bad[0][1] if bad else r}; return self.done[key]
            ids.append(i)
        if extra.get("hours"):
            for i in ids: self.sales.hours[i] = extra["hours"]
        ref = f"lynkomni-{len(self.camps) + 1}"; self.camps[ref] = {"ads": ids, "who": who, "limit": limit}; self.sales.shared |= set(ids)
        self.done[key] = {"ref": ref}; return self.done[key]

    def _spent(self, i): return -(-self.sales.milli(i)[1] // 1000)

    def set_limit(self, ref, key, limit):
        """The new limit is shared over the adverts here. One with nothing left to spend waits (AdSales.held), so a rest can end again; the
        advert itself is ended only when the whole campaign is over (close)."""
        if key in self.done: return self.done[key]
        from core.ad_reach import split
        c, x = self.camps[ref], self.sales
        spent = {i: self._spent(i) for i in c["ads"]}; left = limit - sum(spent.values())
        if limit and left < 0: return {"refused": "spent"}                             # not kept under the key: asked again with the newer figure
        live = [i for i in c["ads"] if x.desk.ads[i]["state"] in ("approved", "paused", "checking")]
        more = split(max(0, left), {i: 1 for i in live}) if live else {}
        for i in live:
            if not more[i]: x.held.add(i); continue
            x.held.discard(i); a = x.desk.ads[i]; a["total"] = spent[i] + more[i]
            a["day"] = min(a["total"], max(1, -(-a["total"] // self._days(a)))); a["told"] = [k for k in a["told"] if k != "low"]
            if i in x.camp: x._sync(i)
        c["limit"] = limit; self.done[key] = {"ok": True}; return self.done[key]

    def close(self, ref):
        for i in self.camps[ref]["ads"]: self.sales.end(self.camps[ref]["who"], i); self.sales.held.discard(i)

    def look(self, ref):
        c = self.camps[ref]; ads = [self.sales.desk.ads[i] for i in c["ads"]]; seen = {"clicks": 0}
        for i in c["ads"]:
            if i in self.sales.camp: seen["clicks"] += sum(e["type"] == "ad.click" for e in self.sales._events(i))
        no = [a for a in ads if a["state"] in ("refused", "change")]
        state = "refused" if len(no) == len(ads) else "checking" if any(a["state"] == "checking" for a in ads) else "stopped" if all(a["state"] == "ended" for a in ads) else "resting" if all(i in self.sales.held for i in c["ads"]) else "running"
        return {"limit": c["limit"], "spent": sum(self._spent(i) for i in c["ads"]), "results": seen["clicks"], "claimed": 0, "state": state, "why": no[0]["rule"] if state == "refused" else "", "adverts": {}}


class SandboxAdPlatform(AdPlatform):
    """SANDBOX: no platform is connected yet. A small world of its own that takes campaigns, spends no money and can be told to be down, late,
    refuse or block, so every hard day can be practised."""
    def __init__(self, name, currency="USD", per_cent=(1, 1)):
        self.name, self.currency, self.per_cent = name, currency, list(per_cent)
        self.camps, self.done, self.down, self.refuse, self.no_words, self.lose_answers, self.asked = {}, {}, False, "", {}, 0, 0

    def _once(self, key, do):
        if self.down: raise AdPlatformDown(self.name)
        self.asked += 1
        if key not in self.done: self.done[key] = do()
        if self.lose_answers > 0: self.lose_answers -= 1; raise AdPlatformDown(self.name)       # it did the work, and the answer got lost
        return self.done[key]

    def join(self, org, account_ref):
        if self.down: raise AdPlatformDown(self.name)
        return {"ok": bool(account_ref), "currency": self.currency, "per_cent": self.per_cent, "status": "sandbox"}

    def put(self, account_ref, key, adverts, limit):
        def do():
            if self.refuse: return {"refused": self.refuse}
            ref = f"{self.name}-{len(self.camps) + 1}"
            self.camps[ref] = {"limit": limit, "spent": 0, "results": 0, "claimed": 0, "state": "running", "why": "", "adverts": {a["format"]: self.no_words.get(a["format"], "") for a in adverts}, "sent": adverts}
            return {"ref": ref}
        return self._once(key, do)

    def set_limit(self, ref, key, limit):
        def do():
            c = self.camps[ref]
            if c["state"] == "blocked": return {"refused": "blocked"}
            c["limit"] = limit; c["state"] = "stopped" if not limit else "running"
            return {"ok": True}
        return self._once(key, do)

    def look(self, ref):
        if self.down: raise AdPlatformDown(self.name)
        return {k: v for k, v in self.camps[ref].items() if k != "sent"}

    # ---- the practice world
    def spend(self, units, results=0, claimed=None):
        """Every running campaign spends up to its limit there, never above."""
        for c in self.camps.values():
            if c["state"] == "running": c["spent"] = min(c["limit"], c["spent"] + units); c["results"] += results; c["claimed"] += results if claimed is None else claimed

    def block(self):
        for c in self.camps.values(): c.update(state="blocked", why="account_blocked")
