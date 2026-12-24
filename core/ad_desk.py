"""The Report this ad desk (ADS UPDATE, master blueprint 79.10; build section 6), on catalog/ads.v1.json `review`. This module is the
Python reference; ts/src/addesk.ts must agree on every step of contract/vectors/ad-desk.v1.json (python3 tools/ads_vectors.py after a
change). services/ads.py replays the stored events through it, so the desk and what shows on screens can never disagree.

Times are minutes since 1970. An action returns "" when it was done, otherwise a short code of why not."""
import json, os

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "ads.v1.json"), encoding="utf-8") as _f:
    _REG = json.load(_f)
R, PAUSE_AT = _REG["review"], _REG["caps"]["reports_before_pause"]
DAY = 1440


class AdDesk:
    def __init__(s): s.ads, s.stops = {}, []

    def add(s, ad, advertiser, approver):
        """An advert a person approved: it shows from now on."""
        s.ads[ad] = {"id": ad, "advertiser": advertiser, "approver": approver, "state": "showing", "reasons": {}, "shops": [], "first": None, "due": None, "urgent": False,
                     "rule": "", "why": "", "by": "", "decided": None, "appeal": None, "heard": []}

    def report(s, ad, shop, reason, at):
        a = s.ads.get(ad)
        if not a or a["state"] in ("stopped", "change"): return "missing"
        if reason not in R["reasons"]: return "reason"
        if shop in a["shops"]: return "twice"
        if not a["shops"]: a.update(first=at, due=at + R["hours"]["normal"] * 60, urgent=False)
        a["shops"].append(shop)
        a["reasons"][reason] = a["reasons"].get(reason, 0) + 1
        if reason in R["urgent"] and not a["urgent"]: a.update(urgent=True, due=min(a["due"], at + R["hours"]["urgent"] * 60))
        if len(a["shops"]) >= PAUSE_AT: a["state"] = "paused"
        return ""

    def shows(s, ad): return ad in s.ads and s.ads[ad]["state"] == "showing"

    def waiting(s):
        """What waits for a person: reported adverts and appeals, urgent first, then the soonest due."""
        rows = [a for a in s.ads.values() if a["shops"] or a["state"] == "resent" or (a["appeal"] and a["appeal"]["answer"] is None)]
        return [a["id"] for a in sorted(rows, key=lambda a: (not a["urgent"], a["due"], a["id"]))]

    def decide(s, who, ad, outcome, rule, why, at):
        a = s.ads.get(ad)
        if not a or not (a["shops"] or a["state"] == "resent"): return "missing"
        if outcome not in R["outcomes"]: return "outcome"
        if who == a["approver"]: return "own"
        if outcome in R["needs_rule"] and rule not in R["reasons"]: return "rule"
        if not why.strip(): return "why"
        a["heard"] = sorted(set(a["heard"]) | set(a["shops"]))
        a.update(state={"back": "showing", "change": "change", "stop": "stopped"}[outcome], rule=rule if outcome != "back" else "", why=why.strip(), by=who, decided=at,
                 reasons={}, shops=[], first=None, due=None, urgent=False, appeal=None)
        if outcome == "stop": s.stops.append({"ad": ad, "advertiser": a["advertiser"], "at": at})
        return ""

    def resend(s, ad, at):
        """The advertiser sends the changed advert: it stays off until a person has looked."""
        a = s.ads.get(ad)
        if not a or a["state"] != "change": return "missing"
        a.update(state="resent", first=at, due=at + R["hours"]["normal"] * 60)
        return ""

    def appeal(s, ad, at):
        a = s.ads.get(ad)
        if not a or a["state"] != "stopped": return "missing"
        if a["appeal"]: return "twice"
        if at >= a["decided"] + R["appeal_days"] * DAY: return "late"
        a["appeal"] = {"answer": None, "by": "", "why": ""}
        a["due"] = at + R["hours"]["normal"] * 60
        return ""

    def answer(s, who, ad, answer, why, at):
        a = s.ads.get(ad)
        if not a or not a["appeal"] or a["appeal"]["answer"] is not None: return "missing"
        if answer not in R["appeal_answers"]: return "outcome"
        if who in (a["by"], a["approver"]): return "own"
        if not why.strip(): return "why"
        a["appeal"] = {"answer": answer, "by": who, "why": why.strip()}
        a["due"] = None
        if answer == "restored":
            a.update(state="showing", rule="")
            s.stops = [x for x in s.stops if x["ad"] != ad]
        return ""

    def stopped_lately(s, advertiser, at):
        return sum(1 for x in s.stops if x["advertiser"] == advertiser and at - x["at"] < R["look_again"]["days"] * DAY)

    def look_at(s, advertiser, at): return s.stopped_lately(advertiser, at) >= R["look_again"]["stops"]

    def told_advertiser(s, ad):
        """What the advertiser reads: the state, the rule and why; never who reported or who decided."""
        a = s.ads[ad]
        return {"state": a["state"], "rule": a["rule"], "why": (a["appeal"] or {}).get("why") or (a["why"] if a["state"] in ("change", "stopped") else ""), "may_appeal": a["state"] == "stopped" and not a["appeal"]}

    def told_shop(s, ad, shop):
        """What a shop that reported reads once a person decided; "" while nobody has, or when it never reported."""
        a = s.ads[ad]
        return a["state"] if shop in a["heard"] and a["decided"] is not None and shop not in a["shops"] else ""
