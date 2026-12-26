"""LynkMarket's categories with their own rules in the cloud (MARKETPLACE UPDATE, blueprint 104.6 section 9), on core/market_rules.py:
alcohol, pharmacy items, allergens, hot food and things sold by weight.

- A country opens a category only with its lawyer's answer and that answer's source; a shop only after two different people at LynkOmni saw
  its licence. Both end by themselves.
- The buyer's age is only a yes from LynkCheck's passed check (services/check_cases.py); no age, date of birth or ID is ever here.
- An event says what happened to an order, never what medicine, what age or who."""
import time
from datetime import date, datetime

from core import market as M
from core import market_rules as X
from merchant.automations import _tz
from zoneinfo import ZoneInfo

EPOCH = date(1970, 1, 1).toordinal()
R = X.R


def _now(n): return time.time() if n is None else n


class MarketRules:
    def __init__(s, platform):
        s.p = platform; s.laws, s.licences, s.pharmacists = {}, {}, {}          # (country, category) -> law; (merchant, category) -> {until, by}; merchant -> staff ids

    # ---- who opens what
    def confirm_law(s, country, category, allowed, source, lawyer, day, age=None, delivery=False, hours=None):
        if not X.kind_of(category): raise ValueError("this category has no law of its own here")
        x = {"allowed": allowed, "age": age, "delivery": delivery, "hours": list(hours) if hours else None, "source": source, "lawyer": lawyer, "day": day}
        why = X.law_problem(x) or ("age" if allowed and X.kind_of(category) == "age_checked" and age is None else None)
        if why: raise ValueError(f"the law needs its {why}")
        s.laws[(country, category)] = x

    def saw_licence(s, m, category, staff, until_day, pharmacists=()):
        """One person at LynkOmni saw the shop's licence. It counts once a second one saw the same licence with the same last day."""
        if not X.kind_of(category): raise ValueError("this category needs no licence here")
        if X.kind_of(category) == "pharmacy" and not pharmacists: raise ValueError("a pharmacy names its pharmacists")
        l = s.licences.get((m, category))
        if not l or l["until"] != until_day or l["who"] != sorted(pharmacists): l = s.licences[(m, category)] = {"until": until_day, "who": sorted(pharmacists), "by": []}
        if staff not in l["by"]: l["by"].append(staff)
        return len(l["by"]) >= R["licence"]["people"]

    def end_licence(s, m, category): s.licences.pop((m, category), None)

    def _until(s, m, category):
        l = s.licences.get((m, category)); return l["until"] if l and len(l["by"]) >= R["licence"]["people"] else None

    def _clock(s, m, t):
        d = datetime.fromtimestamp(t, ZoneInfo(_tz(s.p.business, m))); return d.toordinal() - EPOCH, d.hour * 60 + d.minute

    def problem(s, m, category, way, now=None):
        """None when this shop may sell this now, otherwise why not."""
        if not X.kind_of(category): return None
        day, minute = s._clock(m, _now(now)); return X.may_sell(category, s.laws.get((s.p.market._biz(m)["country"], category)), day, minute, s._until(m, category), way)

    # ---- the listing
    def facts(s, category, facts):
        """What a listing says about itself, checked. A dish that does not say what it holds shows Ask the shop."""
        f = dict(facts or {})
        if set(f) - {"allergens", "hot_minutes", "by_weight", "most_each_milli"}: raise ValueError("unknown fact")
        if M.MARKET["categories"][category]["kind"] == "food" and not X.kind_of(category): f.setdefault("allergens", "ask")
        why = X.food_problem(category, f)
        if why: raise ValueError(f"say this dish's {why}")
        if f.get("most_each_milli") is not None and not (M.whole(f["most_each_milli"]) and 0 < f["most_each_milli"] <= R["pharmacy"]["most_each_top_milli"]): raise ValueError("the most of one item is too high")
        return f

    # ---- the order
    def lines_problem(s, m, lines, way, now=None):
        """The first line that cannot be ordered now, with why. lines: [(listing, qty_milli)]"""
        for x, q in lines:
            why = s.problem(m, x["category"], way, now)
            if why: return {"why": why, "listing": x["id"]}
            if X.kind_of(x["category"]) == "pharmacy" and q > X.most_each(x.get("facts") or {}): return {"why": "too_many", "listing": x["id"], "most_milli": X.most_each(x.get("facts") or {})}
        return None

    def age_problem(s, buyer, m, lines, now=None):
        """The age these lines need, when the buyer has no passed check for it; None when all is well."""
        ages = [s.laws[(s.p.market._biz(m)["country"], x["category"])]["age"] for x, _ in lines if X.kind_of(x["category"])]; need = max((a for a in ages if a), default=None)
        if need is None: return None
        g = s.p.check_cases._good(buyer, "over_age", _now(now)); return None if g and g.get("age", 0) >= need else need

    @staticmethod
    def kinds(o): return {X.kind_of(l["category"]) for l in o["lines"]} - {None}

    def may_accept(s, m, o, staff):
        """A pharmacist of the shop says yes to an order with a pharmacy item."""
        if "pharmacy" not in s.kinds(o): return True
        return any(staff in l["who"] for (mm, c), l in s.licences.items() if mm == m and X.kind_of(c) == "pharmacy" and len(l["by"]) >= R["licence"]["people"])

    def weigh(s, m, oid, listing, real_milli, now=None):
        """The shop's scale. What is less goes back once the buyer has it; the buyer never pays more than the weight asked."""
        o = s.p.market._shops_order(m, oid); l = next((x for x in o["lines"] if x["listing"] == listing), None)
        if not l or not l.get("by_weight"): raise ValueError("this is not sold by weight")
        if o["step"] != "accepted": raise ValueError("not_now")
        w = X.weighed(l, real_milli)
        if "why" in w: return w
        l["real_milli"], l["weighed_back"] = real_milli, w["back"]; return w

    def not_weighed(s, o): return [l["listing"] for l in o["lines"] if l.get("by_weight") and "real_milli" not in l]

    def hot(s, o, now=None):
        """fine, hurry or make_again for a prepared order with hot food; None when it has none."""
        n = [l["hot_minutes"] for l in o["lines"] if l.get("hot_minutes")]
        return X.hot_state(o["ready_at"], min(n), _now(now)) if n and o.get("ready_at") and o["step"] == "ready" else None

    def tick(s, t):
        """A law or a licence that ended closes its listings by itself. Hot food that waits too long: the shop is told once for each time it was made."""
        for x in s.p.market.listings.values():
            if X.kind_of(x["category"]): x["open"] = s.problem(x["merchant"], x["category"], "pickup", t) in (None, "not_now")
        for o in s.p.market.orders.values():
            if o["step"] == "ready" and o.get("hot_told") != o.get("ready_at") and s.hot(o, t) in ("hurry", "make_again"):
                o["hot_told"] = o["ready_at"]; s.p.market._signal(o["merchant"], "MarketFoodWaiting", {"order_id": o["id"], "minutes": int((t - o["ready_at"]) // 60)}, t)
