"""Channels 3, 4 and 5 of LynkLayout's earnings in the cloud (LL piece 10; owner locked 26 December 2026; claude/lynkomni-lynklayout-earnings.md; section 8). The rules are
core/layout_ads.py. LynkAds sells the ads, holds the budgets and counts what was really seen, clicked or used (services/ads.py); this only writes down what of it came through a
layout, so that the page "Earned through LynkLayout" is right. The hall's part and a brand's money for the sellers are paid by the payment partner and are never LynkOmni's."""
import time

from core import layout_ads as LA
from core import layout_money as LM
from services.improvements import Table
from services.layouts import Refused

DAY = 86400


class LayoutAds:
    def __init__(s, platform):
        db = platform.c.store.db; s.p, s.b, s.t = platform, Table(db, "la_budgets"), Table(db, "la_travel"); s.h = Table(db, "la_halls"); s.R = LM.rates(platform_billing())["ads"]

    def _do(s, f, *a):
        try: return f(*a)
        except LM.Bad as e: raise Refused(str(e))

    # ---- channel 4: paid ahead, earned as it is used
    def host(s, m, by, on=True):
        """The hall itself switches the ads on its entrance screen on or off."""
        s.p.layout_money._may(m, by); s.h.put(m, {"on": bool(on), "by": by}); return bool(on)

    def may(s, earning, m, kind, answers=None, step="", category="", country_on=True):
        """Whether it may stand there now. m: the business whose layout or whose screen it is."""
        if not s.p.layout_links.on(m, "ads"): return False
        pr = s.p.c.profile(m); allowed = LM_country(pr["country"]).get("allowed_ad_categories", ())
        return LA.may_show(earning, kind, answers, step, s.p.saved_layouts.tier(m), bool((s.h.get(m) or {}).get("on")), category, allowed, False, country_on)

    def budget(s, ref, advertiser, earning, amount, cur, each=None, land="", now=None):
        """each: the price for 1,000 times seen, a click, or the value of one offer. It never goes below the price list, which is in US dollars; another currency needs its own floor."""
        t = int(time.time() if now is None else now)
        if earning not in LA.ADS["places"] or s.b.get(ref) is not None: raise Refused("used" if earning in LA.ADS["places"] else "earning")
        floor = {"E9": s.R["cpc"], "E10": s.R["cpm"], "E8": 1}[earning]; each = floor if each is None else each
        if not LM._whole(amount) or not amount or not LM._whole(each) or not each or (cur == "USD" and each < floor): raise Refused("number")
        s.b.put(ref, {"ref": ref, "m": advertiser, "earning": earning, "amount": amount, "cur": cur, "each": each, "land": land, "paid": False, "used": 0, "ours": 0, "back": 0, "seen": {}, "refs": {}, "owed": {}, "at": t}); return ref

    def _get(s, ref):
        r = s.b.get(ref)
        if r is None: raise Refused("none")
        return r

    def paid(s, ref, answer, amount):
        """The partner's own answer: only then may the ad show."""
        r = s._get(ref)
        if answer in r["refs"]: return True
        if r["paid"] or amount != r["amount"]: raise Refused("amount")
        r["refs"] = {**r["refs"], answer: amount}; r["paid"] = True; return True

    def shows(s, ref): r = s._get(ref); return r["paid"] and r["used"] + r["back"] < r["amount"]

    def used(s, ref, count, n, who="", now=None):
        """LynkAds' own count, once: n times seen, clicked or taken. who: the hall or the seller whose part it is. More than the budget is never charged."""
        r = s._get(ref); t = int(time.time() if now is None else now)
        if not r["paid"]: raise Refused("amount")
        if count in r["seen"]: return dict(r["seen"][count])
        x = s._do(LA.screens, n, r["each"]) if r["earning"] == "E10" else s._do(LA.clicks, n, r["each"]) if r["earning"] == "E9" else s._do(LA.offers, n, r["each"], s.R["offer_bp"])
        left = r["amount"] - r["used"] - r["back"]
        if x["pays"] > left:
            if r["earning"] == "E8": raise Refused("amount")                                                          # an offer that the budget does not hold was never to be given
            hall = LA.round_div(left * LA.ADS["hall_bp"], 10000) if r["earning"] == "E10" else 0; x = {"pays": left, "hall": hall, "ours": left - hall}
        r["used"] += x["pays"]; r["ours"] += x["ours"]; r["seen"] = {**r["seen"], count: x}; other = x.get("hall") or x.get("sellers") or 0
        if other: r["owed"] = {**r["owed"], who: r["owed"].get(who, 0) + other}                                       # for the partner to pay out
        if x["pays"]: k = f"ad|{ref}|{count}"; s._put(k, r["earning"], "ahead", r["cur"], x["pays"], x["ours"], t, r["land"], r["m"]); s.p.layout_money.done(k, t)
        return dict(x)

    def rest(s, ref, answer=None, amount=None):
        """What is left of a budget goes back when the advertiser asks; with the partner's answer it is gone."""
        r = s._get(ref); left = r["amount"] - r["used"] - r["back"] if r["paid"] else 0
        if answer is None or answer in r["refs"]: return left
        if amount != left or not left: raise Refused("amount")
        r["refs"] = {**r["refs"], answer: -amount}; r["back"] += amount; return 0

    # ---- channel 5: a plan that was taken from the calendar of suppliers, a hall's own page, or for other software
    def plan(s, ref, m, earning, amount, cur, day, days, answer, now=None):
        """The plan's own bill was paid: it is earned day by day. It is a source only: the plan's price is counted once, in the plan's own line."""
        if earning not in ("E11", "E16", "E17"): raise Refused("earning")
        if s.p.layout_money.t.get(f"plan|{ref}|0") is not None: return False
        t = int(time.time() if now is None else now)
        for i, n in enumerate(s._do(LA.by_day, amount, days)): k = f"plan|{ref}|{i}"; s._put(k, earning, "bill", cur, n, n, t, s.p.c.profile(m)["country"], m); s.p.layout_money.t.get(k)["from"] = day + i; s.p.layout_money.t.get(k)["refs"] = {answer: ["paid", n]}
        return True

    def _put(s, k, earning, how, cur, amount, share, t, land, m): s.p.layout_money.t.put(k, {**LM.entry(k, earning, how, cur, amount, share, t, land), "m": m, "charge": 0, "live": True, "done": 0, "refs": {}, "held": False})

    # ---- channel 3: a travel partner's commission, by its own contract
    def travelled(s, ref, partner, commission, cur, land="", now=None):
        """A booking through a travel partner took place. commission: by the partner's contract; without one there is nothing to expect and nothing is invented."""
        if not LM._whole(commission): raise Refused("number")
        if s.t.get(ref) is None: s.t.put(ref, {"ref": ref, "partner": partner, "n": commission, "cur": cur, "land": land, "at": int(time.time() if now is None else now), "seen": ""})
        return True

    def statement(s, partner, sid, cur, lines, now=None):
        """The partner's statement beside LynkOmni's own list of bookings that took place. Only what agrees is income; the rest is claimed or asked about."""
        t = int(time.time() if now is None else now); mine = {r["ref"]: r["n"] for _, r in s.t.items() if r["partner"] == partner and r["cur"] == cur and not r["seen"]}
        x = LA.match(mine, [[a, b] for a, b in lines if not (s.t.get(a) or {}).get("seen")])
        for ref in x["ok"]:
            r = s.t.get(ref); r["seen"] = sid; k = f"trip|{ref}"; s._put(k, "E3p", "statement", cur, r["n"], r["n"], t, r["land"], partner); s.p.layout_money.done(k, t)
        return x

    def tick(s, now):
        """Each plan day that has passed is earned."""
        t = int(now); n = 0
        for k, r in s.p.layout_money.t.items():
            if r.get("from") is not None and not r["done"] and (r["from"] + 1) * DAY - LM.ZONE <= t: s.p.layout_money.done(k, (r["from"] + 1) * DAY - LM.ZONE - 1); n += 1
        return n


def platform_billing():
    from services import billing
    return billing


from core.regions import country as LM_country  # noqa: E402
