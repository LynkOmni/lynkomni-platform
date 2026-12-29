"""Advertising (master blueprint sections 21 and 79, ADS UPDATE 2026-11-19). Every rule comes from catalog/ads.v1.json: ads show
only in the places listed there (an allow-list), matched to the screen's subject and never to the person, always labelled,
capped, never in the never list, never on a paid tier, never for a child or in a household workspace. Off per country until
legal and policy sign-off. Offline: devices cache a bundle, and their impressions sync later. Only impressions that were really
seen count; devices never bill; advertisers see totals only, and never below the report minimum."""
import json, os, time, uuid
from datetime import date
from core.locale import t
from core.regions import country
from services.control import COMPANY

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "ads.v1.json"), encoding="utf-8") as _f:
    REGISTER = json.load(_f)
PLACES = {p["id"]: p for p in REGISTER["places"]}
SURFACES = set(PLACES)
BLOCKED_SCREENS = set(REGISTER["never"])
NEVER_AUDIENCES = set(REGISTER["never_audiences"])
CATS = REGISTER["categories"]
BASELINE_BLOCKED = set(CATS["blocked"])                  # never accepted anywhere
AGE_SENSITIVE = set(CATS["age_sensitive"])               # only where the country pack allows it, never for children
REGULATED = set(CATS["regulated"])                       # need a licensed advertiser in every target country
SHARE_BPS = {k: p["share_bps"] for k, p in PLACES.items() if p["share_bps"]}   # merchant share of ad income: PLACEHOLDERS
CAPS = REGISTER["caps"]
DAILY_CAP = CAPS["per_campaign_per_merchant_per_day"]
VIEW = REGISTER["viewability"]
REPORT_MIN = REGISTER["report_minimum"]
HOSTED_BY_CHOICE = {k for k, p in PLACES.items() if p["owner"] == "merchant" and p["audience"] in ("customer", "public")}


def may_show(place, screen=None, audience=None, workspace=None, ad_free=False, hosting=False, lite=False, country_on=False, held=None, at=0):
    """The device-side rule a screen asks before it draws an ad slot (ts/src/ads.ts agrees on contract/vectors/ads.v1.json):
    only a registered place; never on a blocked screen, for children or in a household or school workspace; never in lite mode,
    on an ad-free (paid) plan or in a country whose ads are still off; a customer-facing place the merchant owns only once switched on.
    held: without internet, the paid allowance of core/ad_lent.py this screen holds, {left, until}; at: the minute now. Used up or over, nothing shows."""
    if place not in SURFACES:
        raise ValueError(f"unknown ad place {place}")
    if screen in BLOCKED_SCREENS or audience in NEVER_AUDIENCES or workspace in NEVER_AUDIENCES or workspace == "school":
        return False
    if held is not None and (held["left"] <= 0 or at > held["until"]):
        return False
    if lite or ad_free or not country_on:
        return False
    return bool(hosting) if place in HOSTED_BY_CHOICE else True


def counts(visible_pct, visible_ms):
    """An impression counts only when at least half the ad was on screen for at least a second."""
    return (visible_pct or 0) >= VIEW["min_visible_pct"] and (visible_ms or 0) >= VIEW["min_visible_ms"]
BILLABLE = {"cpm": "ad.impression", "cpc": "ad.click", "cpa": "ad.conversion", "share": "ad.conversion", "month": None}   # share: a part of a confirmed sale's value; month: a sponsor's fixed fee
def _id(): return uuid.uuid4().hex
def _when(e): return e["payload"].get("at") or e["ts"]


class Ads:
    sales = None     # set by the platform: services/ad_sales.py says whether an advert it sold may be handed out now (dates, day's budget, unpaid invoices)
    billing = None   # set by the platform: ads show on a product's place only while that product is on its Free tier
    SURFACE_PRODUCT = {k: p["family"] for k, p in PLACES.items() if p["family"] not in ("platform", "storefront")}
    def __init__(s, c, control): s.c, s.control = c, control

    # advertiser side
    def create_campaign(s, advertiser, category, creative, countries, model, price_minor, budget_minor, currency,
                        surfaces=None, licensed_in=(), merchant_types=None, contexts=None, day_minor=None, not_types=(), not_contexts=()):
        cid = _id()
        s.c.store.append(COMPANY, "server", "ad.campaign", {"id": cid, "advertiser": advertiser, "category": category, "creative": creative,
                         "countries": list(countries), "model": model, "price_minor": price_minor, "budget_minor": budget_minor,
                         "currency": currency, "surfaces": list(surfaces or SURFACES), "licensed_in": list(licensed_in),
                         "merchant_types": merchant_types, "contexts": contexts, **({"not_types": sorted(not_types)} if not_types else {}), **({"not_contexts": sorted(not_contexts)} if not_contexts else {}), **({"day_minor": day_minor} if day_minor else {})})
        return cid
    def review(s, cid, reviewer="policy"):
        c = s._all()[cid]; reason = None
        packs = [country(k) for k in c["countries"]]
        blocked = BASELINE_BLOCKED | {x for p in packs for x in p.get("blocked_ad_categories", ())}
        if c["category"] in blocked:
            reason = "category not allowed"
        elif c["category"] in AGE_SENSITIVE and not all(c["category"] in p.get("allowed_ad_categories", ()) for p in packs):
            reason = "age-sensitive category: allowed only where every target country allows it"
        elif c["category"] in REGULATED and not set(c["countries"]) <= set(c["licensed_in"]):
            reason = "regulated category: advertiser must be licensed in every target country"
        s.c.store.append(COMPANY, reviewer, "ad.reviewed", {"id": cid, "approved": reason is None, "reason": reason, "by": reviewer})
        return {"approved": reason is None, "reason": reason}
    def _all(s): return {e["payload"]["id"]: e["payload"] for e in s.c.store.of(COMPANY, "ad.campaign")}
    def _active(s):
        ok = {e["payload"]["id"]: e["payload"]["approved"] for e in s.c.store.of(COMPANY, "ad.reviewed")}
        d = s.desk()
        return {k: v for k, v in s._all().items() if ok.get(k) and d.shows(k)}       # approved, and not paused, changed or stopped at the desk

    # merchant controls (register merchant_controls)
    def set_ad_free(s, m, on=True): s.c.store.append(m, "server", "ad.plan", {"ad_free": on})
    def ad_free(s, m):
        e = s.c.store.of(m, "ad.plan"); return bool(e and e[-1]["payload"]["ad_free"])
    def opt_out(s, m, category): s.c.store.append(m, "server", "ad.optout", {"category": category})
    LESS_DAYS = 30
    def see_less(s, m, category, today=None):
        """See less of this: for 30 days the shop's screens show this subject far less often. Nothing about a person is kept."""
        if category not in {c["category"] for c in s._all().values()}: raise ValueError("no such subject")
        s.c.store.append(m, "server", "ad.less", {"category": category, "until": (date.fromisoformat(today or time.strftime("%Y-%m-%d", time.gmtime())).toordinal() + s.LESS_DAYS)})
    def less(s, m, today):
        d = date.fromisoformat(today).toordinal(); return {e["payload"]["category"] for e in s.c.store.of(m, "ad.less") if e["payload"]["until"] > d}
    def block_advertiser(s, m, advertiser): s.c.store.append(m, "server", "ad.block", {"advertiser": advertiser})
    def set_hosting(s, m, place, on=True):
        """Customer-facing places the merchant owns (receipts, the customer display, in-store screens, offers) show ads only
        after the merchant switches them on; the merchant earns the share there."""
        if place not in HOSTED_BY_CHOICE:
            raise ValueError(f"{place} is not a place the merchant chooses to host")
        s.c.store.append(m, "server", "ad.hosting", {"place": place, "on": on})
    def hosting(s, m, place):
        if place not in HOSTED_BY_CHOICE:
            return True
        on = False
        for e in s.c.store.of(m, "ad.hosting"):
            if e["payload"]["place"] == place:
                on = e["payload"]["on"]
        return on
    def earnings(s, m):
        """The merchant's ad share, for LynkAcc (income) and the earnings card."""
        out = {}
        for e in s.c.store.of(m, "ad.share.earned"):
            cur = e["payload"]["currency"]; out[cur] = out.get(cur, 0) + e["payload"]["amount_minor"]
        return out

    def earned_by(s, m, a, b):
        """What each ad brought the shop from day a to day b (YYYY-MM-DD): {currency: {"ads": {ad: cents}, "days": {day: cents}}}, each adding up to the same sum."""
        out = {}
        for e in s.c.store.of(m, "ad.share.earned"):
            day, p = e["ts"][:10], e["payload"]
            if not a <= day <= b: continue
            r = out.setdefault(p["currency"], {"ads": {}, "days": {}})
            for k, v in (("ads", p["campaign_id"]), ("days", day)): r[k][v] = r[k].get(v, 0) + p["amount_minor"]
        return out

    def record_earnings(s, m, period):
        """Once a month: the merchant's ad share for the period (YYYY-MM), per currency, written as AdEarningsRecorded and posted to
        LynkAcc as other income (4200) held in the payments clearing account (1010) until the payout. Each period and currency once."""
        done = {(e["payload"]["period"], e["payload"]["currency"]) for e in s.c.store.of(m, "AdEarningsRecorded")}
        totals = {}
        for e in s.c.store.of(m, "ad.share.earned"):
            if e["ts"][:7] == period:
                cur = e["payload"]["currency"]; totals[cur] = totals.get(cur, 0) + e["payload"]["amount_minor"]
        shown = sum(1 for e in s.c.store.of(m, "ad.impression") if e["ts"][:7] == period)
        out = []
        for cur, amount in sorted(totals.items()):
            if amount <= 0 or (period, cur) in done:
                continue
            s.c.store.append(m, "server", "AdEarningsRecorded", {"period": period, "amount": amount, "currency": cur, "impressions": shown})
            if getattr(s, "books", None):
                s.books._post_journal(m, "ads", [("1010", amount, 0), ("4200", 0, amount)], "lynkads")
            out.append({"currency": cur, "amount": amount})
        return out

    # person controls
    def why(s, cid, context=None):
        """Why am I seeing this? The answer names the screen's subject and country, never anything about the person."""
        c = s._all()[cid]
        return {"advertiser": c["advertiser"], "because": ["this screen's subject" if context else "this kind of screen", "your country"],
                "never": "your personal data, history or position"}
    # the Report this ad desk (79.10; core/ad_desk.py): the stored events are replayed, so the desk and the screens never disagree
    def desk(s):
        from core.ad_desk import AdDesk
        d, all_ = AdDesk(), s._all()
        for e in s.c.store.all_of("ad.reviewed", "ad.reported", "ad.decided", "ad.resent", "ad.appealed", "ad.appeal_answered"):
            p, at = e["payload"], int(e["payload"].get("at", 0))
            cid = p.get("campaign_id") or p.get("id")
            if e["type"] == "ad.reviewed":
                if p["approved"] and cid not in d.ads: d.add(cid, all_[cid]["advertiser"], p.get("by", "policy"))
            elif e["type"] == "ad.reported": d.report(cid, e["merchant"], p["reason"], at)
            elif e["type"] == "ad.decided": d.decide(p["by"], cid, p["outcome"], p["rule"], p["why"], at)
            elif e["type"] == "ad.resent": d.resend(cid, at)
            elif e["type"] == "ad.appealed": d.appeal(cid, at)
            else: d.answer(p["by"], cid, p["answer"], p["why"], at)
        return d
    def _try(s, do):
        """Tries the step on the desk as it stands; a refused step is never written."""
        d = s.desk(); why = do(d)
        if why: raise {"missing": KeyError, "own": PermissionError}.get(why, ValueError)(why)
        return d
    def report_ad(s, m, cid, reason, at=None):
        """One report per shop for each look; reports from several different shops pause the advert until a person decides."""
        at = int(time.time() // 60) if at is None else at
        d = s.desk(); why = d.report(cid, m, reason, at)
        if why == "reason": raise ValueError("choose a reason from the list")
        if not why: s.c.store.append(m, "server", "ad.reported", {"campaign_id": cid, "reason": reason, "at": at})
        return {"paused": cid in d.ads and not d.shows(cid), "counted": not why}
    def decide_ad(s, who, cid, outcome, rule, why, at):
        s._try(lambda d: d.decide(who, cid, outcome, rule, why, at))
        s.c.store.append(COMPANY, "server", "ad.decided", {"campaign_id": cid, "by": who, "outcome": outcome, "rule": rule, "why": why, "at": at})
    def resend_ad(s, advertiser, cid, creative, at):
        """The advertiser changes the words of an advert it was asked to change; it stays off until a person has looked."""
        c = s._all()[cid]
        if c["advertiser"] != advertiser: raise PermissionError("not your advert")
        s._try(lambda d: d.resend(cid, at))
        s.c.store.append(COMPANY, "server", "ad.campaign", {**c, "creative": creative})
        s.c.store.append(COMPANY, "server", "ad.resent", {"campaign_id": cid, "at": at})
    def appeal_ad(s, advertiser, cid, at):
        if s._all()[cid]["advertiser"] != advertiser: raise PermissionError("not your advert")
        s._try(lambda d: d.appeal(cid, at))
        s.c.store.append(COMPANY, "server", "ad.appealed", {"campaign_id": cid, "at": at})
    def answer_appeal(s, who, cid, answer, why, at):
        s._try(lambda d: d.answer(who, cid, answer, why, at))
        s.c.store.append(COMPANY, "server", "ad.appeal_answered", {"campaign_id": cid, "by": who, "answer": answer, "why": why, "at": at})
    def for_advertiser(s, advertiser):
        """The advertiser support desk: each of an advertiser's adverts as the advertiser itself reads it; never who reported it."""
        d = s.desk()
        return {cid: d.told_advertiser(cid) if cid in d.ads else {"state": "not_approved"} for cid, c in s._all().items() if c["advertiser"] == advertiser}

    # serving
    def select(s, m, surface, screen=None, lang="en", context=None, merchant_type=None, today=None, audience=None, workspace=None, now=None):
        if surface not in SURFACES:
            raise ValueError(f"unknown ad surface {surface}")   # ads only in registered places
        if screen in BLOCKED_SCREENS or audience in NEVER_AUDIENCES or workspace in NEVER_AUDIENCES:
            return None  # never in payments, voids, counts, refunds, fiscal data, private chats, children's or household places...
        s.c.gate(m, "ads")
        pr, today = s.c.profile(m), today or time.strftime("%Y-%m-%d", time.gmtime())
        if s.ad_free(m) or not s.hosting(m, surface):
            return None
        fam = s.SURFACE_PRODUCT.get(surface)
        if fam and s.billing and not s.billing.ads_enabled(m, fam):
            return None
        out = {e["payload"]["category"] for e in s.c.store.of(m, "ad.optout")}
        blocked_by = {e["payload"]["advertiser"] for e in s.c.store.of(m, "ad.block")}
        less = s.less(m, today)
        best, best_score = None, -1
        for cid, c in s._active().items():
            if pr["country"] not in c["countries"] or surface not in c["surfaces"] or c["category"] in out or c["advertiser"] in blocked_by:
                continue
            if c["category"] in country(pr["country"]).get("blocked_ad_categories", ()):
                continue
            if lang not in c["creative"] and "en" not in c["creative"]:
                continue
            if (c["contexts"] and context not in c["contexts"]) or (c["merchant_types"] and merchant_type not in c["merchant_types"]):
                continue
            if merchant_type in c.get("not_types", ()) or context in c.get("not_contexts", ()):
                continue                                                               # kinds of shops and subjects the advertiser leaves out
            if s.sales and s.sales.leaves(cid, m): continue
            if s.sales and not s.sales.serves(cid, now, pr["country"]):
                continue
            if c["model"] != "month" and s._cost(c, s._valid(cid)) >= c["budget_minor"]:
                continue
            shown = sum(1 for e in s.c.store.of(m, "ad.impression") if e["payload"]["campaign_id"] == cid and e["ts"][:10] == today)
            if shown >= DAILY_CAP:
                continue
            score = c["price_minor"] * (2 if c["contexts"] and context in c["contexts"] else 1) // (4 if c["category"] in less else 1)   # relevance doubles the bid; "see less of this" leaves a quarter
            if score > best_score:
                best, best_score = c, score
        if best is None:
            return None
        return {"campaign_id": best["id"], "surface": surface, "label": t(lang, "sponsored"), "text": best["creative"].get(lang) or best["creative"]["en"], **(s.sales.left(best["id"], now) if s.sales else {})}
    def bundle(s, m, surfaces, lang="en", **kw):
        """Ads a device caches so it can show them offline (no network call while a screen draws). One per place."""
        return [a for sf in surfaces if (a := s.select(m, sf, lang=lang, **kw))]
    def impression(s, m, device, cid, surface, visible_pct=None, visible_ms=None, at=None):
        """at: when a screen without internet showed it, told once it is back; the caps and the day count by that time."""
        s.c.store.append(m, device, "ad.impression", {"campaign_id": cid, "surface": surface, "visible_pct": visible_pct, "visible_ms": visible_ms, **({"at": at} if at else {})})
    def click(s, m, device, cid, surface): s.c.store.append(m, device, "ad.click", {"campaign_id": cid, "surface": surface})
    def conversion(s, m, cid, surface, value_minor=0): s.c.store.append(m, "server", "ad.conversion", {"campaign_id": cid, "surface": surface, **({"value_minor": value_minor} if value_minor else {})})
    def take_off(s, cid, events, by, why, at):
        """Clicks or showings a person found invalid: they never count again, for the advertiser's cost or for anyone's share."""
        s.c.store.append(COMPANY, "server", "ad.invalid", {"campaign_id": cid, "events": sorted(events), "by": by, "why": why, "at": at})
    def receipt_footer(s, m, lang="en", **kw):
        """The labelled ad for a receipt, or None. Pass it to receipt_text(ad=...); it prints last and never on a fiscal document."""
        return s.select(m, "receipt_footer", screen="receipt", lang=lang, **kw)

    # measurement and money
    @staticmethod
    def _seen(p):
        return (p.get("visible_pct") or 0) >= VIEW["min_visible_pct"] and (p.get("visible_ms") or 0) >= VIEW["min_visible_ms"]
    def _valid(s, cid):
        off = {x for e in s.c.store.of(COMPANY, "ad.invalid") if e["payload"]["campaign_id"] == cid for x in e["payload"]["events"]}
        own = s.sales.own(cid) if s.sales else set()
        seen, per_hour, imp_merchants, out = {}, {}, set(), []
        for e in s.c.store.all_of("ad.impression", "ad.click", "ad.conversion"):
            if e["payload"]["campaign_id"] != cid or e["id"] in off or e["merchant"] in own:
                continue
            if e["type"] == "ad.impression":
                if not s._seen(e["payload"]):
                    continue  # not really seen: not billable
                ts = _when(e); k = (e["merchant"], ts[:10]); seen[k] = seen.get(k, 0) + 1
                h = (e["merchant"], e.get("device"), ts[:13]); per_hour[h] = per_hour.get(h, 0) + 1
                if seen[k] > DAILY_CAP or per_hour[h] > CAPS["per_device_per_hour"]:
                    continue  # beyond a cap: not billable
                imp_merchants.add(e["merchant"])
            elif e["merchant"] not in imp_merchants:
                continue      # a click or conversion with no counted impression is not billable
            out.append(e)
        return out
    @staticmethod
    def _cost(c, ev):
        if not c.get("day_minor"):
            n = sum(1 for e in ev if e["type"] == BILLABLE[c["model"]])
            return min(n * c["price_minor"] // (1000 if c["model"] == "cpm" else 1), c["budget_minor"])
        from core.ad_sales import spent                                      # sold through the portal: never above the budget for a day either
        return spent({"how": c["model"], "price": c["price_minor"], "day": c["day_minor"], "total": c["budget_minor"]}, Ads.by_day(c, ev)) // 1000
    @staticmethod
    def by_day(c, ev):
        """{day since 1970: [how many count, their value]} of the events this campaign pays for."""
        out = {}
        for e in ev:
            if e["type"] == BILLABLE[c["model"]]:
                d = out.setdefault(date.fromisoformat(_when(e)[:10]).toordinal() - 719163, [0, 0]); d[0] += 1; d[1] += int(e["payload"].get("value_minor", 0))
        return out
    def report(s, cid):
        """Totals only. Below the report minimum the counts are withheld, so no single shop or person can be picked out."""
        c, ev = s._all()[cid], s._valid(cid)
        imp, clk = sum(e["type"] == "ad.impression" for e in ev), sum(e["type"] == "ad.click" for e in ev)
        if imp < REPORT_MIN:
            return {"impressions": None, "clicks": None, "ctr": None, "spend_minor": s._cost(c, ev), "note": f"fewer than {REPORT_MIN}"}
        return {"impressions": imp, "clicks": clk if clk >= REPORT_MIN else None, "ctr": round(clk / imp, 3) if clk >= REPORT_MIN else None,
                "spend_minor": s._cost(c, ev)}
    def settle(s, cid):
        c, ev = s._all()[cid], s._valid(cid)
        done = sum(e["payload"]["spend_minor"] for e in s.c.store.of(COMPANY, "ad.settled") if e["payload"]["campaign_id"] == cid)
        due = s._cost(c, ev) - done
        bill = [e for e in ev if e["type"] == BILLABLE[c["model"]]]
        if due <= 0 or not bill:
            return {"settled_minor": 0}
        per, extra = divmod(due, len(bill)); shares, company = {}, {}
        for i, e in enumerate(bill):
            amt = per + (extra if i == 0 else 0)
            cut = amt * SHARE_BPS.get(e["payload"]["surface"], 0) // 10000
            shares[e["merchant"]] = shares.get(e["merchant"], 0) + cut
            cc = s.c.profile(e["merchant"])["country"]; company[cc] = company.get(cc, 0) + amt - cut
        for m, cut in shares.items():
            if cut:
                s.c.store.append(m, "server", "ad.share.earned", {"campaign_id": cid, "amount_minor": cut, "currency": c["currency"]})
        for cc, amt in company.items():
            s.control.record_revenue(c["advertiser"], "advertising", amt, c["currency"], cc)
        s.c.store.append(COMPANY, "server", "ad.settled", {"campaign_id": cid, "spend_minor": due})
        return {"settled_minor": due, "merchant_shares_minor": sum(shares.values())}
