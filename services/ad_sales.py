"""Selling adverts in the cloud (platform.ad_sales; build section 12, blueprint 67.14, 79.10, 93.6), on core/ad_sales.py. The advertiser's
portal, the look before an advert shows, the odd-clicks desk and the month's invoices. What an advert showed and what it cost comes only
from services/ads.py; this service never counts by itself, and it never takes a payment: the payment partner's answer calls paid().
The log holds codes and whole numbers, never an advert's words."""
import time
from datetime import datetime
from zoneinfo import ZoneInfo

from core import ad_campaign, ad_lent, ad_media, ad_prepaid, ad_sales as A
from core.regions import COUNTRIES, country, enabled
from services.ad_files import AdFiles, FileRefused
from services.ads import REPORT_MIN
from services.control import COMPANY


def _min(now): return int(time.time() if now is None else now) // 60


def _week(code, minute):
    """The minute of the week in that country's own time, summer time included."""
    t = datetime.fromtimestamp(minute * 60, ZoneInfo(country(code)["tz"]))
    return t.weekday() * 1440 + t.hour * 60 + t.minute


def _day_there(code, minute): return datetime.fromtimestamp(minute * 60, ZoneInfo(country(code)["tz"])).date().toordinal() - 719_163      # days since 1970 on that country's calendar


class AdSales:
    def __init__(self, platform):
        self.p, self.c, self.ads = platform, platform.c, platform.ads
        self.desk, self.camp, self.shops, self.files, self.n = A.Sales({}), {}, {}, {}, 0
        self.ads.sales, self.studio = self, AdFiles(platform)
        self.purses, self.terms, self.settled = {}, {}, set()                                              # paid ahead by each advertiser; a signed agreement with its limit instead
        self.hours, self.shared, self.held, self.lent, self.nl = {}, set(), set(), {}, 0                                         # adverts of one campaign over many platforms: its budget is the campaign's; held: nothing left for it now

    def _log(self, what, **more): self.c.store.append(COMPANY, "server", what, more)

    def team(self, person, advertiser, shops=()):
        """Who works for which advertiser ("staff" for LynkOmni's own people; an agency's person only with the advertiser's yes, given in
        its own settings). shops: the advertiser's own accounts, whose clicks never count. An empty advertiser takes the person off."""
        if not advertiser: self.desk.teams.pop(person, None); return
        self.desk.teams[person] = advertiser
        if shops: self.shops[advertiser] = set(shops)

    def countries(self, codes):
        out = {}
        for k in codes:
            if k not in COUNTRIES: continue
            c = country(k)
            out[k] = {"index": int(round(c.get("price_index", 1.0) * 100)), "blocked": list(c.get("blocked_ad_categories", ())), "allowed": list(c.get("allowed_ad_categories", ())), "on": bool(enabled(k, "ads"))}
        return out

    # ---- paid before it shows (core/ad_prepaid.py)
    def purse(self, org): return self.purses.setdefault(org, ad_prepaid.Purse())

    def agreement(self, who, org, limit):
        """A large customer with a signed agreement pays by the monthly invoice, up to its limit (US cents); 0 takes it back. LynkOmni's people only."""
        if self.desk.teams.get(who) != "staff": return "role"
        if limit: self.terms[org] = limit
        else: self.terms.pop(org, None)
        self._log("adsale.agreement", advertiser=org, by=who, limit=limit); return ""

    def add_money(self, who, key, cents):
        """The person pays ahead through the payment partner; nothing counts before its answer."""
        org = self.desk.teams.get(who)
        if not org or org == "staff": return "not_yours"
        r = self.purse(org).ask(key, cents)
        if not r: self._log("adsale.money_asked", advertiser=org, key=key, cents=cents)
        return r

    def money_answer(self, org, key, ok):
        """Only the payment partner's own answer calls this."""
        r = self.purse(org).answer(key, ok)
        if not r: self._log("adsale.money_answered", advertiser=org, key=key, ok=ok)
        return r

    def money_disputed(self, org, key):
        """The payment partner says that the bank took this payment back. Its ads rest at once; what they had used already is owed, and the next
        payment covers it first. A shop that showed them keeps its share."""
        r = self.purse(org).disputed(key, self.used(org))
        if not r: self._log("adsale.money_disputed", advertiser=org, key=key)
        return r

    def dispute_won(self, org, key):
        r = self.purse(org).won(key)
        if not r: self._log("adsale.dispute_won", advertiser=org, key=key)
        return r

    def money_back(self, who, key, cents):
        """A person of the advertiser asks for money nobody uses; it is returned only when the partner says so."""
        org = self.desk.teams.get(who)
        if not org or org == "staff": return "not_yours"
        r = self.purse(org).back(key, cents)
        if not r: self._log("adsale.back_asked", advertiser=org, key=key, cents=cents)
        return r

    def back_answer(self, org, key, ok):
        r = self.purse(org).back_answer(key, ok)
        if not r: self._log("adsale.back_answered", advertiser=org, key=key, ok=ok)
        return r

    def used(self, org): return {i: ad_prepaid.gross(self.cents(i), self.desk.ads[i]["managed"]) for i in self.camp if self.desk.ads[i]["advertiser"] == org}
    def balance(self, org):
        p, u = self.purse(org), self.used(org)
        return {"left": p.left(u), "free": p.free(), "low": p.low(u), "owed": p.owed(u), "waiting": sum(c for c, st in p.asked.values() if st == "asked")}

    def _owes(self, org):
        """What a customer with an agreement has not paid yet: open invoices, and what no invoice holds so far."""
        docs = [d for d in self.desk.docs if d["org"] == org]; billed = sum(l["amount"] for d in docs for l in d["lines"]); cost = 0
        for i, cid in self.camp.items():
            a = self.desk.ads[i]
            if a["advertiser"] == org and a["how"] != "month": cost += A.spent(a, self.ads.by_day({"model": a["how"]}, self.ads._valid(cid))) // 1000
        return max(0, cost - billed) + sum(d["total"] for d in docs if d["kind"] == "invoice" and d["paid"] is None)

    def _cap(self, i, raw):
        """The most this advert may cost now, in cents: its budget, or what is held for it out of the money paid ahead. raw: cents it would
        cost by its own budget alone; a showing that no money covers is free for the advertiser and never billed."""
        a = self.desk.ads[i]; org = a["advertiser"]
        if org in self.terms:
            return a["total"] if self._owes(org) < self.terms[org] else raw
        p = self.purse(org)
        if i not in self.settled: p.step(i, ad_prepaid.gross(a["total"], a["managed"]), ad_prepaid.gross(raw, a["managed"]))
        return min(a["total"], ad_prepaid.net(p.held.get(i, 0), a["managed"]))

    # ---- the advertiser
    def _settled(self, who, media, advertiser=None):
        org = self.desk.teams.get(who, "")
        return self.studio.settle(advertiser if org == "staff" and advertiser else org, media)

    def draft(self, who, ad, i=None):
        ad = {**ad, "media": self._settled(who, ad.get("media"), ad.get("advertiser"))}
        if i is None: self.n += 1; i = f"ad{self.n}"
        r = self.desk.draft(who, i, ad)
        if r: raise PermissionError(r) if r == "not_yours" else ValueError(r)
        return i

    def check(self, i, now=None):
        a = self.desk.ads[i]
        return A.problems(a, self.countries(a["countries"]), _min(now) // A.DAY)

    def send(self, who, i, now=None):
        a = self.desk.ads.get(i, {"countries": []})
        r = self.desk.send(who, i, self.countries(a["countries"]), _min(now))
        if not r: self._log("adsale.sent", ad=i)
        return r

    def words(self, who, i, words, now=None, media=None):
        if media:
            try: media = {"now": self._settled(who, media["now"])}
            except FileRefused as e: return e.reason
        r = self.desk.words(who, i, words, _min(now), media)
        if not r: self._log("adsale.words_sent", ad=i)
        return r

    def pause(self, who, i, on=True): return self._do("adsale.paused" if on else "adsale.resumed", i, self.desk.pause(who, i, on))
    def end(self, who, i): return self._do("adsale.ended", i, self.desk.end(who, i))
    def budget(self, who, i, day, total):
        if i in self.shared: return "campaign"                                        # one shared budget is changed in one place, or it could be passed
        r = self.desk.budget(who, i, day, total, self.milli(i)[1])
        if not r and i in self.camp: self._sync(i)
        return self._do("adsale.budget", i, r)

    def _do(self, what, i, r):
        if not r: self._log(what, ad=i)
        return r

    def report(self, who, i):
        """Totals only, and nothing below the smallest number that may be shown; the cost is always shown, because it is their bill."""
        a = self.desk.ads.get(i)
        if not a or self.desk.teams.get(who) not in (a["advertiser"], "staff"): raise PermissionError("not_yours")
        if i not in self.camp: return {"seen": None, "clicks": None, "sales": None, "spent": 0}
        ev = self.ads._valid(self.camp[i])
        def n(k): x = sum(e["type"] == k for e in ev); return x if x >= REPORT_MIN else None
        return {"seen": n("ad.impression"), "clicks": n("ad.click"), "sales": n("ad.conversion"), "spent": self.cents(i)}

    # ---- LynkOmni's people look
    def waiting(self, now=None):
        """What waits for a person, the soonest due first, with the signs LynkAssist found (automation ads-prescreen: a draft, never a decision)."""
        return [{"id": i, "due": self.desk.ads[i]["due"], "signs": sorted(A.signs(self.desk.ads[i]["new"] or self.desk.ads[i]["words"], self.media(i)) + self.p.ad_outside.rest_.signs(i)), "changed": sorted(l for l, w in (self.desk.ads[i]["new"] or {}).items() if self.desk.ads[i]["words"].get(l) != w)} for i in self.desk.waiting()]

    def media(self, i):
        """The files a person looks at: the new ones when the advertiser changed them, otherwise those it has."""
        a = self.desk.ads[i]
        return a["new_media"]["now"] if a["new_media"] else a["media"]

    def look(self, who, i, outcome, rule="", why="", now=None):
        a = self.desk.ads.get(i)
        first = bool(a and a["state"] == "checking")
        files = self.media(i) if a else None
        r = self.desk.look(who, i, outcome, rule, why, _min(now))
        if r: return r
        self._log("adsale.looked", ad=i, by=who, outcome=outcome, rule=rule)
        if outcome == "approved":
            self.studio.looked(files, who)
            self._sync(i, who) if first else self._sync(i)
        return ""

    def _sync(self, i, reviewer=None):
        """The advert as services/ads.py serves it. Its number stays the same when words or budget change."""
        a = self.desk.ads[i]
        if reviewer:
            self.files[i] = a["media"]
            self.camp[i] = self.ads.create_campaign(a["advertiser"], a["category"], a["words"], a["countries"], a["how"], a["price"], a["total"], "USD", a["places"], a["licensed"], day_minor=a["day"] or None, not_types=a.get("leave", ()))
            self.ads.review(self.camp[i], reviewer)
            return
        self.files[i] = a["media"]
        self.c.store.append(COMPANY, "server", "ad.campaign", {**self.ads._all()[self.camp[i]], "creative": a["words"], "budget_minor": a["total"], "day_minor": a["day"] or None, "surfaces": a["places"]})

    # ---- showing and cost
    def drawn(self, cid, stock=None, lite=False):
        """What a screen draws for this campaign beside its words: only files a person has approved, never a sold-out product, and words
        alone in lite mode (core/ad_media.py shown). None when the campaign is not sold here."""
        i = next((k for k, v in self.camp.items() if v == cid), None)
        if i is None: return None
        m = self.files.get(i) if not lite and self.studio.may_show(self.files.get(i)) else None
        return {**ad_media.shown(m, stock or {}, lite), "media": m, "plays_itself": ad_media.plays_itself(self.desk.ads[i]["stream"])}

    def files_used(self, org):
        """The files of this advertiser's adverts that run, wait or are kept as drafts."""
        out = set()
        for a in self.desk.ads.values():
            if a["advertiser"] == org and a["state"] not in ("ended", "refused"):
                for m in (a["media"], a["new_media"] and a["new_media"]["now"]): out |= set(self.studio.ids(m))
        return out

    def remove_file(self, who, i): return self.studio.remove(self.desk.teams.get(who, ""), i, self.files_used(self.desk.teams.get(who, "")))

    def _events(self, i): return self.ads._valid(self.camp[i])

    def own(self, cid):
        """The advertiser's own shops: what they show or press never counts."""
        i = next((k for k, v in self.camp.items() if v == cid), None)
        return self.shops.get(self.desk.ads[i]["advertiser"], set()) if i else set()

    def milli(self, i, day=None):
        """(spent on that day, spent in all), in thousandths of a cent."""
        a = self.desk.ads[i]
        if i not in self.camp or a["how"] == "month": return 0, 0
        days = self.ads.by_day({"model": a["how"]}, self._events(i)); cap = self._cap(i, -(-A.spent(a, days) // 1000)) * 1000
        return (min(cap, A.spent(a, {day: days[day]})) if day in days else 0), min(cap, A.spent(a, days))

    def cents(self, i, day=None):
        a = self.desk.ads[i]
        if a["how"] != "month": return self.milli(i)[1] // 1000
        if i not in self.camp: return 0
        n = a["price"] * len(a["countries"])                                          # a sponsor pays each month as it starts
        due = min(a["total"], n * max(0, ((_min(None) // A.DAY if day is None else day) - a["start"]) // A.R["days"]["month"] + 1)) if (day is None or day >= a["start"]) else 0
        return min(due, self._cap(i, due))

    def left(self, cid, now=None):
        """{"left": days} for an ad whose advertiser wants a countdown to its last day; 0 on that day."""
        i = next((k for k, v in self.camp.items() if v == cid), None); a = self.desk.ads.get(i)
        return {"left": max(0, a["end"] - _min(now) // A.DAY)} if a and a.get("count") else {}

    def leaves(self, cid, shop):
        """True when this shop goes without the ad, so its effect can be measured (services/ad_rest.py)."""
        i = next((k for k, v in self.camp.items() if v == cid), None); return bool(i and self.p.ad_outside.rest_.rests(i, shop))

    def serves(self, cid, now=None, land=None):
        """land: the country the screen stands in; its clock decides the first and last day and the hours. Without it, the ad's first country."""
        i = next((k for k, v in self.camp.items() if v == cid), None)
        if i is None: return True                                                     # not sold here (LynkOmni's own managed set-up)
        if i in self.held: return False
        if not self.p.ad_outside.rest_.may_show([] if not self.files.get(i) else self.studio.ids(self.files[i]), _min(now) // A.DAY): return False      # the right to a photo or video is over
        if self.p.ad_outside.stops.shuts(land or (self.desk.ads[i]["countries"] or ["XX"])[0], self.desk.ads[i]["advertiser"]): return False      # LynkOmni stopped it there
        at = _min(now); a = self.desk.ads[i]; so = self.milli(i)[1]; land = land or (a["countries"] or ["XX"])[0]
        if a["how"] == "month": due = min(a["total"], a["price"] * len(a["countries"]) * max(1, (at // A.DAY - a["start"]) // A.R["days"]["month"] + 1)); ok = self._cap(i, due) >= due
        else: ok = so + (self.lent[i].held() if i in self.lent else 0) < self._cap(i, -(-so // 1000)) * 1000
        if not ok: return False                                                       # nothing is paid for it now
        if i in self.hours and not ad_campaign.on_now(self.hours[i], _week(land, at)): return False
        return self.desk.running(i, at, *self.milli(i, at // A.DAY), _day_there(land, at))

    # ---- screens without internet (core/ad_lent.py)
    def _lent(self, i):
        """The allowances of this advert, over the money it has not used and nobody holds. What came online is taken off first."""
        q = self.lent.setdefault(i, ad_lent.Lent(0, max(1, self.desk.ads[i]["price"]))); a = self.desk.ads[i]; so = self.milli(i)[1]
        if a["advertiser"] not in self.terms: self.purse(a["advertiser"]).step(i, ad_prepaid.gross(a["total"], a["managed"]), ad_prepaid.gross(-(-(so + q.held()) // 1000), a["managed"]))
        most = a["total"] if a["advertiser"] in self.terms else min(a["total"], ad_prepaid.net(self.purse(a["advertiser"]).held.get(i, 0), a["managed"]))
        q.budget = most * 1000 - so + q.paid; return q

    def lend(self, i, screen, place, now=None):
        """A screen takes its next small paid allowance: (how many showings, until which minute), or (0, None)."""
        a = self.desk.ads[i]; at = _min(now)
        if a["how"] != "cpm" or i not in self.camp or place not in a["places"] or not self.serves(self.camp[i], now): return 0, None
        q = self._lent(i); self.nl += 1; n = q.lend(at, f"{i}:{self.nl}", screen, place); return (n, q.open[f"{i}:{self.nl}"]["until"]) if n else (0, None)

    def lent_to(self, i, screen): return next((k for k, x in self._lent(i).open.items() if x["screen"] == screen), None)

    def seen_offline(self, i, key, merchant, device, hour, n, last=False, now=None):
        """What a screen showed in one hour (hours since 1970) without internet, told once it is back. Each hour counts once; only what was lent can cost anything."""
        q = self._lent(i); place = q.open[key]["place"] if key in q.open else None; pay = q.seen(_min(now), key, hour, n, last)
        for _ in range(pay): self.ads.impression(merchant, device, self.camp[i], place, 100, ad_lent.VIEW_MS, time.strftime("%Y-%m-%dT%H:00:00", time.gmtime(hour * 3600)))
        return pay

    def until(self, ads, place, now):
        t = [u for i in ads if i in self.lent and (u := self.lent[i].until(place, now))]; return max(t) if t else None

    def alerts(self, now=None):
        """[(advert, "low" or "ended")]: what each advertiser is told now, each once."""
        d, out = _min(now) // A.DAY, []
        for i in sorted(self.camp):
            k = self.desk.tell(i, d, self.milli(i)[1])
            if k: out.append((i, k)); self._log("adsale.told", ad=i, told=k)
        return out

    # ---- the odd-clicks desk
    def odd(self, i):
        ev, seen = self._events(i), {}
        for e in ev:
            if e["type"] == "ad.impression": seen[e["merchant"]] = seen.get(e["merchant"], 0) + 1
        done = {x for e in self.c.store.of(COMPANY, "adsale.kept") if e["payload"]["ad"] == i for x in e["payload"]["events"]}
        rows = [[e["id"], e["merchant"], e.get("device") or "", int(datetime.fromisoformat(e["ts"].replace("Z", "+00:00")).timestamp()) // 60] for e in ev if e["type"] == "ad.click" and e["id"] not in done]
        return A.odd(rows, seen)

    def odd_decide(self, who, i, clicks, outcome, why, now=None):
        """A person, never the one who approved the advert, takes the clicks off or lets them count."""
        if self.desk.teams.get(who) != "staff": return "role"
        if who == self.desk.ads[i]["by"]: return "own"
        if outcome not in A.R["invalid"]["outcomes"]: return "outcome"
        if not why.strip(): return "why"
        if not clicks or not set(clicks) <= {x for f in self.odd(i) for x in f["clicks"]}: return "missing"
        if outcome == "take_off": self.ads.take_off(self.camp[i], clicks, who, why.strip(), _min(now))
        else: self._log("adsale.kept", ad=i, events=sorted(clicks), by=who, why=why.strip())
        return ""

    # ---- invoices
    def close_month(self, advertiser, month, now=None):
        """The month's one document, or None. Its number is LynkOmni's own running number, its public id the invoice kind."""
        at = _min(now)
        mine = [i for i in sorted(self.camp) if self.desk.ads[i]["advertiser"] == advertiser]
        d = self.desk.close_month(advertiser, month, {i: self.cents(i, at // A.DAY) for i in mine}, at)
        if d is None: self._free_up(advertiser); return None
        if advertiser not in self.terms and d["kind"] == "invoice": self.desk.paid(d["n"], at)       # it was paid before it showed
        d["id"] = self.p.ids.assign("INV", f"adsale-{d['n']}"); d["to"] = self.p.ad_outside.brought.on_bill(advertiser)
        self._log("adsale.document", n=d["n"], id=d["id"], kind=d["kind"], advertiser=advertiser, month=month, total=d["total"])
        for l in d["lines"]:                                                          # shares go to the owners of the places; a sponsor's and the service fee are LynkOmni's
            a = self.desk.ads[l["id"]]
            if a["how"] != "month": self.ads.settle(self.camp[l["id"]])
            own = l["fee"] + (l["amount"] if a["how"] == "month" else 0)
            if own > 0: self.p.control.record_revenue(advertiser, "advertising", own, "USD", a["countries"][0])
        self._free_up(advertiser)
        return d

    def _free_up(self, org):
        """What an advert that is over did not use, and clicks taken off, are free for the next advert or can go back."""
        u = self.used(org)
        for i in u:
            if self.desk.ads[i]["state"] in ("ended", "refused"): self.purse(org).done(i, u[i]); self.settled.add(i)

    def paid(self, n, now=None):
        r = self.desk.paid(n, _min(now))
        if not r: self._log("adsale.paid", n=n)
        return r

    def documents(self, who):
        org = self.desk.teams.get(who)
        return [d for d in self.desk.docs if org == "staff" or d["org"] == org]

    def totals(self, day=None):
        """For the Control Center: how many adverts run, wait and are owed; totals only."""
        a = list(self.desk.ads.values())
        return {"running": sum(x["state"] == "approved" for x in a), "waiting": len(self.desk.waiting()), "advertisers": len({x["advertiser"] for x in a if x["state"] in ("approved", "paused")}),
                "owed": sum(d["total"] for d in self.desk.docs if d["kind"] == "invoice" and d["paid"] is None)}
