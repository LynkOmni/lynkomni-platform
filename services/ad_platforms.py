"""Outside advertising platforms (LynkAds, owner 25 December 2026; build section 12): Facebook and Instagram, Google and YouTube, TikTok and
every other platform of catalog/ad-formats.v1.json sit behind this one interface. A new platform is a new connection, never new pages.
Until a platform is signed (ledger ad_platforms, country flag ads_outside) its places say Coming to your country soon.

Rules every connection keeps: the business's own account at the platform is used and the platform charges the business directly, so
LynkOmni pays nothing and holds nothing; every request carries a key and the same key never does a thing twice; only the platform's own
answer counts; a refusal comes back as a reason code; nothing about a customer is sent; keys are kept only as references."""

import time

from core import ad_areas as AREAS
from core.ad_campaign import C
from services.ads import REPORT_MIN
from services.billing import PRICE_CURRENCY


class AdPlatformDown(Exception):
    """No answer. The request may or may not have arrived: the same key is asked again."""


class AdPlatform:
    def join(self, org, account_ref):
        """The business connects its own account there: {"ok", "currency", "per_cent": [smallest units, US cents]}."""
        raise NotImplementedError

    def faces(self, account_ref):
        """The pages or profiles this account may speak as: [{"ref", "name"}]; [] where the platform has only one or does not say."""
        return []

    def put(self, account_ref, key, adverts, limit):
        """Create the campaign with its adverts [{format, words, files, link, avoid: {subjects, sites} it never stands beside}] and its limit for the whole time, in the account's own smallest
        units. {"ref"} when taken; {"refused": code} when not."""
        raise NotImplementedError

    def set_limit(self, ref, key, limit):
        """A new limit; 0 stops it. {"ok": True} or {"refused": code}."""
        raise NotImplementedError

    def running(self, account_ref):
        """The campaigns that run in this account already, made elsewhere: [{ref, name, limit, spent, results}] in the account's smallest units. LynkAds
        can take them over as they are; nothing is made again and nothing stops."""
        return []

    def products(self, account_ref, key, rows):
        """The shop's products there: {id: [price in the shop's smallest units, in stock] or None when it is gone}. {"ok": True}."""
        raise NotImplementedError

    def price(self, account_ref, formats, countries, limit):
        """What booked places (TV, radio, street screens, cinema) cost before anybody says yes: {"id", "cents": for 1,000 times shown, "least": the smallest order, "until": seconds}, and for a place on fixed days {"first", "last", "book_by", "cancel_by"}: days, the last ones to book and to cancel. None
        where the platform sells by its own auction."""
        return None

    def met(self, ref, word):
        """How many times it was shown and, where the partner allows it, its sample of scrambled viewers for this campaign's own word (core/ad_meet.py): {"seen", "marks" or None}."""
        return None

    def areas(self, ref, key, adverts):
        """Other areas for a running campaign: adverts as in put(), each with "without", the areas it must not use. Unticked means zero there: a platform's
        offer to spend a little in left-out places is never asked for. {"ok": True} or {"refused": code}."""
        raise NotImplementedError

    def guess(self, account_ref, adverts, limit):
        """The platform's own estimate for this money: {"seen": [low, high], "clicks": [low, high]}, or None where its connection gives none."""
        return None

    def has(self, account_ref, kind, subjects):
        """Which of these subjects (LynkOmni's own names) the platform has a choice of its own for."""
        raise NotImplementedError

    def result_costs(self, account_ref, who, goal):
        """What the platform itself says one result costs with this audience, [low, high] in cents, or None: never worked out here."""
        return None

    def size(self, account_ref, who, goal):
        """How many people the platform itself says this audience holds, [low, high], or None where its connection gives none: never worked out here."""
        return None

    def look(self, ref):
        """What the platform says now: {"limit", "spent", "results", "claimed", "seen" and "clicks" where the platform says them, "state": "checking"|"running"|"refused"|"stopped"|"blocked", "why", "adverts": {format: reason code}};
        "without", "limited" (true when it spends a little in left-out places) and "areas": {area: {"seen", "clicks", "results", "spent"}} where the platform says them."""
        raise NotImplementedError

    def detail(self, ref):
        """What the platform says about this campaign beyond look(), each part only where it gives it: {"age"|"gender"|"device"|"hour": {key: [spent,
        results or None]}, "video": [started, a quarter, half, three quarters, the end], "judged": {"fit"|"pull"|"page": 1, 2 or 3}}, or None."""
        return None

    def counts(self, ref, key, click, view):
        """For how many days after a click or a view a sale still counts there, from now on. {"ok", "was": [results, claimed], "now": [results, claimed]}: the
        same moment counted the old and the new way, so that older reports keep their figures; or {"refused": code}."""
        raise NotImplementedError

    def shop(self, ref):
        """The platform's own shop for this campaign, in the account's smallest units: {"shop": all customers paid there, "ads": what the ad says it brought in,
        "orders": [{"id", "paid", "tax", "help", "back", "coupon", "creator", "fees", "own"}]} (core/ad_shopsum.py), or None where it has no shop."""
        return None

    def crowd_like(self, account_ref, who):
        """What the platform says about the people of an audience, each in per cent: {"age"|"gender"|"interests": {name: per cent}}, or None. Totals only."""
        return None

    def both(self, account_ref, a, b):
        """How many of a hundred people in audience a are also in audience b, as the platform says, or None."""
        return None

    def advice(self, ref):
        """What the platform itself suggests for this campaign: [{"id", "kind": "budget"|"bid"|"people"|"picture"|"words", "n": the new amount in the account's
        smallest units where it has one}]. It is shown as the platform's word; nothing is done by it."""
        return []

    def printed(self, account_ref, key, link):
        """The platform's own code to print for this link (a Snapcode): {"picture": the address of its picture}, or None where it makes none."""
        return None

    gives = ()                                                                        # kinds of ad its connection offers beyond what every business has (Grok's answers at X)

    def events(self, account_ref, countries, first, last):
        """The events the platform itself lists there between these days: [{"id", "name", "start", "end"}], days counted since 1970."""
        return []

    def offers_now(self):
        """What the platform's connection lists today: {"choices": [LynkOmni's own names], "formats": [ids]}, each only where it lists them, or None. Asked once a week."""
        return None

    def claim(self, ref, key, clicks, times):
        """Asks for the money of clicks that look false, with their minutes as the proof: {"back": smallest units}, {"refused": True, "why"} or {"wait": True}."""
        raise NotImplementedError

    def unbook(self, ref, key):
        """Cancel a booked place there: {"ok": True}, or {"refused": "late" or another code}."""
        raise NotImplementedError

    def permit(self, account_ref, key):
        """Its own yes to ads about homes and loans, where it wants to give one: {"state": "yes"|"no"|"asked"}."""
        raise NotImplementedError

    # ---- what people write under the adverts; a platform without this simply has nothing to say
    def comments(self, ref):
        """Everything written under these adverts so far: [{"id", "kind": "comment"|"message", "who", "text", "at"}]."""
        return []

    def hide(self, ref, key, comment, on):
        """Hide a comment there, or show it again: {"ok": True} or {"refused": code}."""
        raise NotImplementedError

    def reply(self, ref, key, comment, text):
        """The business's own answer, under its own account there: {"ok": True} or {"refused": code}."""
        raise NotImplementedError

    def people(self, account_ref, key, list_ref, kind, add, remove):
        """Lists of people who said yes to exactly this (services/ad_lists.py). kind: show or leave. add and remove: scrambled marks, never an
        address. {"ref"} of the list there."""
        raise NotImplementedError


class LynkOmniPlaces(AdPlatform):
    """LynkOmni's own places in the same campaign: the shared budget covers search results, screens, receipts and the rest beside the outside
    platforms. It asks services/ad_sales.py, which keeps every rule of its own: a person looks first, only seen adverts cost, never one cent
    over. extra: what LynkOmni's places need beside the words: {category, countries, start, end, lang, media, licensed}."""
    WHOLE = 9_500                                                                      # the part of an advert that did not begin small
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
        at = extra.get("at") or {}
        if at: streams = sorted({at[p] for p in extra["places"]})                        # the one button names the places themselves
        streams = streams[:max(1, limit // A.P["day_min"])]
        ids, c = [], self.sales.countries(extra["countries"])
        for st, share in split(limit, {s: 1 for s in streams}).items():
            m = extra.get("media") if extra.get("media") and extra["media"]["format"] in AM.M["streams"][st]["formats"] else None
            how = A.S[st]["how"][0]; ad = {"name": extra["name"], "stream": st, "how": how, "places": [p for p in extra["places"] if at[p] == st] if at else list(A.S[st]["places"]), "countries": extra["countries"], "category": extra["category"], "licensed": extra.get("licensed", []),
                                           "price": A.floor(st, how, [x["index"] for x in c.values()] or [100]), "day": min(share, max(A.P["day_min"], -(-share // self._days(extra)))), "total": share, "start": extra["start"], "end": extra["end"], "words": extra["words"], "managed": False, "media": m}
            i = self.sales.draft(who, ad); r = self.sales.send(who, i, extra.get("now"))
            if r:
                bad = self.sales.check(i, extra.get("now"))
                for k in [*ids, i]: self.sales.end(who, k)
                self.done[key] = {"refused": bad[0][1] if bad else r}; return self.done[key]
            ids.append(i)
        if extra.get("hours"):
            for i in ids: self.sales.hours[i] = extra["hours"]
        ref = f"lynkomni-{len(self.camps) + 1}"; self.camps[ref] = {"ads": ids, "who": who, "limit": limit, "w": {}, "extra": extra}; self.sales.shared |= set(ids)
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
        more = split(max(0, left), {i: c["w"].get(i, self.WHOLE) for i in live}) if live else {}
        for i in live:
            if not more[i]: x.held.add(i); continue
            x.held.discard(i); a = x.desk.ads[i]; a["total"] = spent[i] + more[i]
            a["day"] = min(a["total"], max(1, -(-a["total"] // self._days(a)))); a["told"] = [k for k in a["told"] if k != "low"]
            if i in x.camp: x._sync(i)
        c["limit"] = limit; self.done[key] = {"ok": True}; return self.done[key]

    def areas(self, ref, key, adverts):
        """Other places for a running campaign. A place whose advert is approved for the same kind joins it at once; a new one (extra "small") gets an
        advert of its own with a small part of the money, looked at by a person like every other."""
        if key in self.done: return self.done[key]
        from core import ad_sales as A
        from core.ad_reach import split
        c, x, extra = self.camps[ref], self.sales, adverts[0]["extra"]; at = extra["at"]; want = [p for p in extra["places"] if p in at]
        alone = c.setdefault("alone", {}); small = [p for p in extra.get("small", ()) if p in want and not any(p in x.desk.ads[i]["places"] for i in c["ads"])]
        for i in c["ads"]:
            a = x.desk.ads[i]
            if a["state"] in ("ended", "refused"): continue
            now = [p for p in want if p == alone[i]] if i in alone else [p for p in want if at[p] == a["stream"] and p not in small and p not in alone.values()]
            w = c["w"].get(i, self.WHOLE)
            if not now and w: c.setdefault("was", {})[i] = w
            c["w"][i] = 0 if not now else w or c["was"][i]
            if now and now != a["places"]:
                a["places"] = now
                if i in x.camp: x._sync(i)
        left = max(0, c["limit"] - sum(self._spent(i) for i in c["ads"])); mine = {at[p] for p in want if any(p in x.desk.ads[i]["places"] and c["w"].get(i, self.WHOLE) for i in c["ads"])}
        fresh = [[p] for p in small] + [ps for st in sorted({at[p] for p in want if p not in small} - mine) if (ps := [p for p in want if at[p] == st and p not in small])]
        for ps in fresh:
            st, share = at[ps[0]], AREAS.newcomer(left, A.P["day_min"])
            if not share: continue                                                      # too little is left for one more place; it waits (state "money")
            how = A.S[st]["how"][0]; cs = x.countries(extra["countries"]); today = max(extra["start"], (extra.get("now") or int(time.time())) // 86400)
            i = x.draft(c["who"], {"name": extra["name"], "stream": st, "how": how, "places": ps, "countries": extra["countries"], "category": extra["category"], "licensed": extra.get("licensed", []), "price": A.floor(st, how, [y["index"] for y in cs.values()] or [100]),
                                   "day": share, "total": share, "start": today, "end": extra["end"], "words": extra["words"], "managed": False, "media": None})
            if x.send(c["who"], i, extra.get("now")): x.end(c["who"], i); continue
            live = sum(c["w"].get(k, self.WHOLE) for k in c["ads"]) or self.WHOLE; c["ads"].append(i); c["w"][i] = max(1, live * AREAS.A["start_pct"] // (100 - AREAS.A["start_pct"])); x.shared.add(i)
            if ps[0] in small: alone[i] = ps[0]
        self._again(ref); self.done[key] = {"ok": True}; return self.done[key]

    def _again(self, ref):
        """The same limit, shared anew over the adverts here: one without a place keeps only what it has spent."""
        c = self.camps[ref]; self._k = getattr(self, "_k", 0) + 1
        if c["limit"]: self.set_limit(ref, f"again:{ref}:{self._k}", c["limit"])

    def learn(self, ref):
        """A place that began small gets more only by its own results: twice its part when a click costs no more there than in the others."""
        c = self.camps[ref]; cost = {i: (self._spent(i), sum(e["type"] == "ad.click" for e in self.sales._events(i)) if i in self.sales.camp else 0) for i in c["ads"]}
        top = max([c["w"].get(i, self.WHOLE) for i in c["ads"]], default=100); grown = []
        for i in c["ads"]:
            w = c["w"].get(i, self.WHOLE); others = [cost[k] for k in c["ads"] if k != i and c["w"].get(k, self.WHOLE) and cost[k][1]]; s, n = cost[i]
            if 0 < w < top and n >= 5 and others and s * sum(o[1] for o in others) <= sum(o[0] for o in others) * n: c["w"][i] = min(top, 2 * w); grown.append(i)
        if grown: self._again(ref)
        return grown

    def close(self, ref):
        for i in self.camps[ref]["ads"]: self.sales.end(self.camps[ref]["who"], i); self.sales.held.discard(i)

    def look(self, ref):
        c = self.camps[ref]; ads = [self.sales.desk.ads[i] for i in c["ads"]]; seen = {"clicks": 0}
        for i in c["ads"]:
            if i in self.sales.camp: seen["clicks"] += sum(e["type"] == "ad.click" for e in self.sales._events(i))
        no = [a for a in ads if a["state"] in ("refused", "change")]
        state = "refused" if len(no) == len(ads) else "checking" if any(a["state"] == "checking" for a in ads) else "stopped" if all(a["state"] == "ended" for a in ads) else "resting" if all(i in self.sales.held for i in c["ads"]) else "running"
        return {"limit": c["limit"], "spent": sum(self._spent(i) for i in c["ads"]), "results": seen["clicks"], "claimed": 0, "state": state, "why": no[0]["rule"] if state == "refused" else "", "adverts": {}, "limited": False, "areas": self._by_place(c),
                "places": {p: [a["state"], a["rule"]] for i, a in zip(c["ads"], ads) if c["w"].get(i, self.WHOLE) for p in a["places"]}}

    def _by_place(self, c):
        """Seen and clicks by place, nothing under the smallest number that may be shown."""
        out = {}
        for i in c["ads"]:
            for e in self.sales._events(i) if i in self.sales.camp else ():
                n = {"ad.impression": "seen", "ad.click": "clicks"}.get(e["type"])
                if n: r = out.setdefault(e["payload"]["surface"], {"seen": 0, "clicks": 0}); r[n] += 1
        return {p: {k: n if n >= REPORT_MIN else None for k, n in r.items()} for p, r in out.items()}


class SandboxAdPlatform(AdPlatform):
    """SANDBOX: no platform is connected yet. A small world of its own that takes campaigns, spends no money and can be told to be down, late,
    refuse or block, so every hard day can be practised."""
    def __init__(self, name, currency="USD", per_cent=(1, 1)):
        self.name, self.currency, self.per_cent = name, currency, list(per_cent)
        self.camps, self.done, self.down, self.refuse, self.no_words, self.lose_answers, self.asked, self.lists = {}, {}, False, "", {}, 0, 0, {}; self.offer, self.crowd = None, None

    def price(self, account_ref, formats, countries, limit): return self.offer
    def met(self, ref, word): return self.crowd and self.crowd(word)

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
            self.camps[ref] = {"limit": limit, "spent": 0, "results": 0, "claimed": 0, "state": "running", "why": "", "talk": {}, "without": list(adverts[0].get("without", [])), "limited": False, "areas": {}, "adverts": {a["format"]: self.no_words.get(a["format"], "") for a in adverts}, "sent": adverts}
            return {"ref": ref}
        return self._once(key, do)

    def set_limit(self, ref, key, limit):
        def do():
            c = self.camps[ref]
            if c["state"] == "blocked": return {"refused": "blocked"}
            c["limit"] = limit; c["state"] = "stopped" if not limit else "running"
            return {"ok": True}
        return self._once(key, do)

    def areas(self, ref, key, adverts):
        def do(): self.camps[ref].update(without=list(adverts[0].get("without", [])), limited=False, sent=adverts); return {"ok": True}
        return self._once(key, do)

    def products(self, account_ref, key, rows):
        def do():
            g = self.__dict__.setdefault("shelf", {})
            for i, v in rows.items():
                if v is None: g.pop(i, None)
                else: g[i] = tuple(v)
            return {"ok": True}
        return self._once(key, do)

    def running(self, account_ref):
        if self.down: raise AdPlatformDown(self.name)
        return [{"ref": ref, "name": c.get("name", ref), "limit": c["limit"], "spent": c["spent"], "results": c["results"]} for ref, c in self.camps.items() if c["state"] == "running"]

    lacks = ()                                                                        # a test may say which subjects it does not have
    def has(self, account_ref, kind, subjects): return [s for s in subjects if s not in self.lacks]

    says_so, prints = None, None
    def advice(self, ref): return self.says_so(ref) if self.says_so else []
    def printed(self, account_ref, key, link): return self._once(key, lambda: {"picture": f"https://{self.name}.example/{len(self.done)}.png"}) if self.prints else None

    sums, alike, over = None, None, None                                                 # a test may give it a shop, what people are like and how two audiences overlap
    def shop(self, ref):
        if self.down: raise AdPlatformDown(self.name)
        return self.sums(ref) if self.sums else None
    def crowd_like(self, account_ref, who): return self.alike(who) if self.alike else None
    def both(self, account_ref, a, b): return self.over(a, b) if self.over else None

    lists_events, says_yes, lists_now, can_unbook = (), "asked", None, True
    def offers_now(self):
        if self.down: raise AdPlatformDown(self.name)
        return self.lists_now
    gives_back = None
    def claim(self, ref, key, clicks, times):
        if self.down: raise AdPlatformDown(self.name)
        return {"wait": True} if self.gives_back is None else self._once(key, lambda: {"back": self.gives_back(clicks)} if self.gives_back(clicks) else {"refused": True, "why": "clean"})
    def unbook(self, ref, key): return self._once(key, lambda: {"ok": True} if self.can_unbook else {"refused": "late"})
    def events(self, account_ref, countries, first, last): return [dict(e) for e in self.lists_events if e["end"] >= first and e["start"] <= last]
    def permit(self, account_ref, key): self.permit_asked = key; return {"state": self.says_yes}

    each = None
    def result_costs(self, account_ref, who, goal): return self.each(who) if self.each else None

    heads = None                                                                      # a test may say how many people an audience holds: a function of who sees it
    def size(self, account_ref, who, goal): return self.heads(who) if self.heads else None

    says = None                                                                       # a test may give it an estimate: (low, high) seen and clicks for each dollar
    def guess(self, account_ref, adverts, limit): return {k: [n * limit // 100 for n in v] for k, v in self.says.items()} if self.says else None

    def look(self, ref):
        if self.down: raise AdPlatformDown(self.name)
        return {k: v for k, v in self.camps[ref].items() if k not in ("sent", "talk")}

    more = None                                                                       # a test may give it the parts of its answer: a function of the campaign's own name there
    def detail(self, ref):
        if self.down: raise AdPlatformDown(self.name)
        return self.more(ref) if self.more else None

    def sells(self, ref, sales):
        """People buy some days after they clicked or saw the ad; only those inside the days this campaign counts are in its figures."""
        c = self.camps[ref]; c.setdefault("sales", []).extend(sales); c["results"] = c["claimed"] = self._inside(c, *c.get("counts", (7, 1)))

    @staticmethod
    def _inside(c, click, view): return sum((a is not None and a <= click) or (b is not None and view > 0 and b <= view) for a, b in c.get("sales", []))

    def counts(self, ref, key, click, view):
        def do():
            c = self.camps[ref]; was = self._inside(c, *c.get("counts", (7, 1))); now = self._inside(c, click, view)
            if c["state"] == "blocked": return {"refused": "blocked"}
            c["counts"] = (click, view)
            if "sales" in c: c["results"] = c["claimed"] = now
            return {"ok": True, "was": [was, was], "now": [now, now]}
        return self._once(key, do)

    def comments(self, ref):
        if self.down: raise AdPlatformDown(self.name)
        return [{k: v[k] for k in ("id", "kind", "who", "text", "at")} for v in self.camps[ref]["talk"].values()]

    def hide(self, ref, key, comment, on):
        def do(): self.camps[ref]["talk"][comment]["hidden"] = on; return {"ok": True}
        return self._once(key, do)

    def reply(self, ref, key, comment, text):
        def do(): self.camps[ref]["talk"][comment]["replies"].append(text); return {"ok": True}
        return self._once(key, do)

    # ---- the practice world
    def spend(self, units, results=0, claimed=None):
        """Every running campaign spends up to its limit there, never above."""
        for c in self.camps.values():
            if c["state"] == "running": c["spent"] = min(c["limit"], c["spent"] + units); c["results"] += results; c["claimed"] += results if claimed is None else claimed

    def people(self, account_ref, key, list_ref, kind, add, remove):
        def do():
            ref = list_ref or f"people-{len(self.lists) + 1}"; self.lists[ref] = (self.lists.get(ref, set()) | set(add)) - set(remove)
            return {"ref": ref}
        return self._once(key, do)

    def write(self, ref, cid, text, at, who="Ana", kind="comment"):
        """Somebody writes under an advert there."""
        self.camps[ref]["talk"][cid] = {"id": cid, "kind": kind, "who": who, "text": text, "at": at, "hidden": False, "replies": []}

    def block(self):
        for c in self.camps.values(): c.update(state="blocked", why="account_blocked")
