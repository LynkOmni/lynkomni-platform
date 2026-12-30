"""LynkSaver for a business's own customers, in the cloud (SAVER everywhere, parts 4, 7, 8 and 11), on the sums of core/saver_tool.py.

- An owner or a manager keeps a rule, sees what it does to the profit and LynkOmni's share, and only then says yes. A changed rule goes
  off again. Every seller is off until that yes, and every area until the lawyer's list has the country.
- A sale keeps the rule of its day, so what comes back is worked out by the same rule. The same sale counts once, from whichever till.
- LynkOmni's share: online the licensed payment partner takes it at the sale; for cash it joins the seller's own monthly LynkOmni bill.
  LynkOmni never holds the money. No event says who bought or what."""
import copy
import json
import time
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from core import regions, saver_tool as R
from core.money import NoRate
from core.secrethash import lookup_digest


class SaverTool:
    def __init__(s, platform): s.p, s.rules, s.sales, s.first, s.trials = platform, {}, {}, {}, {}      # merchant -> {rule id: rule}; -> {sale id: sale}; -> the day of the first yes

    # ---- the seller's side
    def _may(s, m, by): return s.p.shared.role(m, by) in R.TOOL["may"]
    def _emit(s, m, type_, payload, now=None): return s.p.cloud.signal(m, type_, payload, now=now)
    def _country(s, m): return s.p.c.profile(m)["country"]
    def tier(s, m, area):
        """The seller's plan for that service; LynkMarket goes by the Storefront plan."""
        if area.startswith("market."): t = s.p.billing.storefront_tier(m); return "max" if t == "enterprise" else t
        return s.p.billing.tier(m, area.split(".")[0])
    def day(s, m, now): return datetime.fromtimestamp(now, timezone.utc).astimezone(ZoneInfo(regions.country(s._country(m))["tz"])).date().isoformat()
    def _print(s, r): return lookup_digest(json.dumps({k: r[k] for k in R.FIELDS if k != "name"}, sort_keys=True))

    def ceiling(s, m):
        """The highest share of one sale in the seller's own money; None when no rate is known, and then no share is taken."""
        try: return s.p.c.fx.convert(R.CUT["ceiling_usd_cents"], "USD", s.p.c.profile(m)["currency"])
        except NoRate: return None

    def keep(s, m, by, rule, now=None):
        """Why it cannot be kept, or an empty list. A changed rule waits for a new look at its effect and a new yes."""
        if not s._may(m, by): return ["not_allowed"]
        mine = s.rules.setdefault(m, {}); r = {k: copy.deepcopy(rule[k]) for k in R.FIELDS}
        bad = R.problems(r, s.tier(m, r["area"]), sum(1 for k in mine if k != r["id"]))
        if bad: return bad
        old = mine.get(r["id"]); same = old is not None and s._print(old) == s._print(r)
        mine[r["id"]] = {**r, **({k: old[k] for k in ("on", "since", "seen", "agreed")} if same else {"on": False, "since": "", "seen": "", "agreed": 0})}
        s._emit(m, "SaverRuleKept", {"rule": r["id"], "area": r["area"], "steps": len(r["steps"])}, now); return []

    def effect(s, m, by, id_, baskets):
        """What the rule does to these sales (typed examples, or last month's from Pro): given, share and profit before and after. Changes no sale."""
        r = s.rules.get(m, {}).get(id_)
        if not r or not s._may(m, by): return None
        tier = s.tier(m, r["area"]); bps, top = R.full_rate(r["area"], tier), s.ceiling(m)
        out = {"sales": len(baskets), "touched": 0, "given": 0, "cut": 0, "profit_before": 0, "profit_after": 0, "cost_known": True, "rate": bps}
        for b in baskets:
            p, _ = R.price_with(r, b, tier); hit = p["count"] >= r["steps"][0][0] and p["pay"] < p["without_saver"]; pay = p["pay"] if hit else p["without_saver"]; cut = R.cut_of(p, bps, top) if hit else 0
            if hit: out["touched"] += 1; out["given"] += p["without_saver"] - pay; out["cut"] += cut
            if any(l.get("cost") is None for l in b): out["cost_known"] = False
            else: cost = sum(l["cost"] for l in b); out["profit_before"] += p["without_saver"] - cost; out["profit_after"] += pay - cut - cost
        r["seen"] = s._print(r); return out

    def switch_on(s, m, by, id_, agreed_rate, day, now=None):
        """The yes, to the rate that applies after the free days; "" when it is on, else why not."""
        r = s.rules.get(m, {}).get(id_)
        if not s._may(m, by): return "not_allowed"
        if not r: return "no_such_rule"
        if not R.is_open(r["area"], s._country(m)): return "law"
        if r["seen"] != s._print(r): return "see_effect"
        if agreed_rate != R.full_rate(r["area"], s.tier(m, r["area"])): return "see_cut"
        s.first.setdefault(m, day); r.update(on=True, since=day, agreed=agreed_rate); s._emit(m, "SaverSwitched", {"rule": id_, "on": True, "rate_bps": agreed_rate}, now); return ""

    def switch_off(s, m, by, id_, now=None):
        r = s.rules.get(m, {}).get(id_)
        if not r or not r["on"] or not s._may(m, by): return False
        r["on"] = False; s._emit(m, "SaverSwitched", {"rule": id_, "on": False, "rate_bps": r["agreed"]}, now); return True

    def compare(s, m, by, a, b, days, day):
        """Two discounts of one area take turns, one day each, so everybody sees the same price on the same day; "" when it began, else why not."""
        x, y = (s.rules.get(m, {}).get(i) for i in (a, b))
        if not s._may(m, by): return "not_allowed"
        if a == b or not x or not y or not x["on"] or not y["on"] or x["area"] != y["area"]: return "two_on"
        if not R.TOOL["tiers"][s.tier(m, x["area"])]["trials"]: return "plan_trials"
        if days not in R.TOOL["trial_lengths"]: return "not_whole"
        if R.turn(s.trials.get(m), day): return "running"
        s.trials[m] = {"a": a, "b": b, "from": day, "days": days}; return ""

    def end_compare(s, m, by): return bool(s._may(m, by) and s.trials.pop(m, None))

    # ---- the sale
    def given(s, m, id_, day):
        of = [x for x in s.sales.get(m, {}).values() if x["rule"] and x["rule"]["id"] == id_]
        return sum(x["saved"] for x in of if x["day"] == day), sum(x["saved"] for x in of if x["day"][:7] == day[:7])

    def quote(s, m, area, lines, day, branch=""):
        """The best price under the seller's own rules for this area, or None when none is on: the ordinary price then simply stays."""
        mine = [r for r in s.rules.get(m, {}).values() if r["area"] == area and r["on"]]
        T = s.trials.get(m); now = R.turn(T, day)                                    # two compared discounts take turns, one day each
        if now: mine = [r for r in mine if r["id"] not in (T["a"], T["b"]) or r["id"] == T[now]]
        if not mine: return None
        return R.quote(mine, lines, day=day, tier=s.tier(m, area), country=s._country(m), branch=branch, first=s.first.get(m, ""), ceiling=s.ceiling(m), given=lambda i, d: s.given(m, i, d))

    def sold(s, m, sale, area, lines, q, day, cash, now=None):
        """The sale at the price that was shown, once. `cash`: the share joins the seller's own bill; else the payment partner takes it."""
        mine = s.sales.setdefault(m, {})
        if sale in mine: return mine[sale]
        x = mine[sale] = {"id": sale, "day": day, "area": area, "tier": s.tier(m, area), "rule": copy.deepcopy(s.rules[m][q["rule"]]) if q and q["rule"] else None, "lines": copy.deepcopy(list(lines)),
                          "pay": q["pay"] if q else sum(l["price"] for l in lines), "saved": q["saved"] if q else 0, "cut": q["cut"] if q else 0, "rate": q["rate"] if q else 0, "cash": bool(cash)}
        s._share(m, x, x["cut"], day, now)
        if x["rule"]: s._emit(m, "SaverGiven", {"sale": sale, "rule": x["rule"]["id"], "area": area, "count": q["count"], "saved": x["saved"], "share": x["cut"], "taken_by": "bill" if cash else "partner"}, now)
        return x

    # ---- what one customer has in a month (contracts, units, permits, sites): each is billed on its own day at the price of the whole set
    def of_month(s, m, area, things, which, day):
        """The price of one of a customer's things under the seller's rule, counted with all it has now: {price, off, count, percent, share, rate,
        rule}, or None when nothing is taken off. The shares of all the things add up to the share of the set, under its one ceiling."""
        q = s.quote(m, area, things, day)
        if not q or not q["rule"]: return None
        i = next(k for k, x in enumerate(things) if x["id"] == which); before, upto = sum(q["lines"][:i]), sum(q["lines"][: i + 1])
        return {"price": q["lines"][i], "off": things[i]["price"] - q["lines"][i], "count": q["count"], "percent": q["percent"], "rate": q["rate"], "rule": q["rule"],
                "share": q["cut"] * upto // q["pay"] - q["cut"] * before // q["pay"] if q["pay"] else 0}

    def paid_of_month(s, m, ref, area, x, day, cash, now=None):
        """That one thing was really paid: only now does it count for the seller's figures and LynkOmni's share, once."""
        mine = s.sales.setdefault(m, {})
        if ref in mine: return
        r = s.rules.get(m, {}).get(x["rule"]) or {"id": x["rule"]}
        mine[ref] = y = {"id": ref, "day": day, "area": area, "tier": s.tier(m, area), "rule": copy.deepcopy(r), "lines": [], "pay": x["price"], "saved": x["off"], "cut": x["share"], "rate": x["rate"], "cash": bool(cash)}
        s._share(m, y, y["cut"], day, now); s._emit(m, "SaverGiven", {"sale": ref, "rule": x["rule"], "area": area, "count": x["count"], "saved": x["off"], "share": x["share"], "taken_by": "bill" if cash else "partner"}, now)

    # ---- what an engine says was really paid or came back (ts/src/saverdoor.ts SdFact): the parts of a visit, the courses of a month,
    # the children of a family, the permits of a firm, the invoices of an order. Each is paid on its own and counted with those that stay.
    def told(s, m, area, fact, now=None):
        """Books LynkOmni's share of one paid thing beside the paid ones it belongs with (rest), or takes it back in step. The engine only says what
        was paid; the share is worked out here, from the seller's own rule. The same fact twice changes nothing. Returns the change of the share."""
        mine = s.sales.setdefault(m, {}); x = mine.get(fact["ref"]); rest = [mine[r] for r in fact["rest"] if r in mine and r != fact["ref"] and mine[r].get("rows")]
        cut = lambda rule, rows, tier, rate: R.cut_of(R.price_with(rule, rows, tier)[0], rate, s.ceiling(m)) if rows else 0; had = [l for y in rest for l in y["rows"]]
        if fact["what"] == "paid":
            if x: return 0
            things = copy.deepcopy(list(fact["things"])); q = s.quote(m, area, had + things, fact["day"])
            if not q: return 0
            on = q["rule"] or next(r["id"] for r in s.rules[m].values() if r["area"] == area and r["on"]); rule, tier = s.rules[m][on], s.tier(m, area); full = sum(l["price"] for l in things); off = max(0, full - fact["pays"]) if q["rule"] and fact["saver"] else 0
            share = max(0, q["cut"] - cut(rule, had, tier, q["rate"])) if off else 0
            mine[fact["ref"]] = y = {"id": fact["ref"], "day": fact["day"], "area": area, "tier": tier, "rule": copy.deepcopy(rule), "lines": [], "rows": things, "pay": fact["pays"], "saved": off, "cut": share, "rate": q["rate"], "cash": bool(fact["cash"])}
            s._share(m, y, share, fact["day"], now)
            if off: s._emit(m, "SaverGiven", {"sale": fact["ref"], "rule": on, "area": area, "count": q["count"], "saved": off, "share": share, "taken_by": "bill" if fact["cash"] else "partner"}, now)
            return share
        if not x or not x.get("rows"): return 0
        x["rows"] = copy.deepcopy(list(fact["things"])); rows = x["rows"] + had; booked = x["cut"] + sum(y["cut"] for y in rest); left = back = max(0, booked - cut(x["rule"], rows, x["tier"], max(y["rate"] for y in [x, *rest])))
        for y in [x, *rest]:
            n = min(left, y["cut"])
            if n: s._share(m, y, -n, fact["day"], now); y["cut"] -= n; left -= n
        if not x["rows"]: x["saved"] = 0
        s._emit(m, "SaverGivenBack", {"sale": x["id"], "rule": x["rule"]["id"], "refund": fact["pays"], "share_back": back}, now); return -back

    def lines(s, m, sale): return s.sales[m][sale]["lines"]
    def price_of(s, m, sale, kept):
        """What the things that are kept cost by the rule of that day; nothing changes."""
        x = s.sales[m][sale]
        if not kept: return 0
        return min(R.price_with(x["rule"], kept, x["tier"])[0]["pay"] if x["rule"] else sum(l["price"] for l in kept), x["pay"])

    def give_back(s, m, sale, kept, now=None):
        """What is returned for the things that came back: what was paid, less the price of what is kept, by the rule of that day."""
        x = s.sales.get(m, {}).get(sale)
        if not x: raise ValueError("unknown sale")
        was = {}
        for l in x["lines"]: was[l["id"]] = was.get(l["id"], 0) + l["price"]
        now_kept = {}
        for l in kept: now_kept[l["id"]] = now_kept.get(l["id"], 0) + l["price"]
        if any(v > was.get(k, 0) for k, v in now_kept.items()): raise ValueError("more is kept than was bought")
        if x["rule"] and kept: p, _ = R.price_with(x["rule"], kept, x["tier"]); pay, cut, saved = p["pay"], R.cut_of(p, x["rate"], s.ceiling(m), x["cut"]), p["normal"] - p["pay"]
        else: pay, cut, saved = sum(l["price"] for l in kept), 0, 0
        pay = min(pay, x["pay"]); refund, back = x["pay"] - pay, x["cut"] - cut
        x.update(lines=copy.deepcopy(list(kept)), pay=pay, cut=cut, saved=saved)
        s._share(m, x, -back, s.day(m, time.time() if now is None else now), now)
        if x["rule"]: s._emit(m, "SaverGivenBack", {"sale": sale, "rule": x["rule"]["id"], "refund": refund, "share_back": back}, now)
        return {"refund": refund, "pay": pay, "share_back": back}

    # ---- LynkOmni's share: earned at the sale, less on the day something comes back
    def _share(s, m, x, amount, day, now):
        if not amount: return
        pr = s.p.c.profile(m)
        if x["cash"]:                                                        # the seller's one monthly LynkOmni bill (services/seller_bill.py): what goes back later comes off the next one
            x["n"] = x.get("n", 0) + 1; s.p.seller_bill.add(m, "saver", f"saver|{x['id']}|{x['n']}", amount, pr["currency"], int(datetime.fromisoformat(day + "T12:00:00+00:00").timestamp()), x["area"])
        s.p.control.saver_share(m, x["area"], amount, pr["currency"], pr["country"], not x["cash"], now)

    def month(s, m, month):
        """The seller's month: what it gave, and LynkOmni's share taken by the partner and still to come on the bill."""
        of = [x for x in s.sales.get(m, {}).values() if x["rule"] and x["day"].startswith(month)]
        return {"sales": len(of), "given": sum(x["saved"] for x in of), "partner": sum(x["cut"] for x in of if not x["cash"]), "bill": sum(x["cut"] for x in of if x["cash"])}
