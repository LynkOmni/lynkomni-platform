"""LynkSaver over time: which plans an entity holds on each day, what is charged when, and the state it is in (SAVER parts 2c, 5, 10.2).

One rule covers every date, tier change, yearly plan, late payment and return: EACH DAY STANDS ALONE. For each day the price of the
whole set of plans held that day is worked out (core/saver.py); what is already paid for that day is taken off; the rest is charged.
So nothing paid is ever charged again, and no discount outlives the plans that earned it. A yearly plan enters each month at a
twelfth of its yearly price (10 months for 12). Gifts, on purpose only: 7 days for a late payment, and once a year, after 12 months
with LynkSaver, 30 days more at the same step when a plan goes (the soft landing). Whole minor units; fractions are kept exact and
rounded once on each bill."""
import calendar
from datetime import date, timedelta
from fractions import Fraction
from core import saver

GRACE_DAYS, SOFT_DAYS, SOFT_AFTER_MONTHS = 7, 30, 12
YEAR_PAYS, YEAR_HAS = 10, 12
FINE = 120                                                                    # a price in 120ths: a twelfth for 10 and every 5% step stay whole
DAY = timedelta(days=1)


def month_on(start, n):
    """The day n months after start: the same day of the month, or the month's last day."""
    y, m = divmod(start.year * 12 + start.month - 1 + n, 12)
    return date(y, m + 1, min(start.day, calendar.monthrange(y, m + 1)[1]))


class PlanClock:
    def __init__(s, prices, rules=(), steps=None, least=saver.LEAST, coin=1, deals=None, includes=None):
        """prices: {plan: {tier: whole minor units a month}} in the entity's own currency; deals: {plan: basis points it has anyway};
        includes: {(plan, tier): {plan: tier}}, what a plan carries inside it: that plan is not counted, only what is above it is paid."""
        s.prices, s.rules, s.least, s.coin, s.deals, s.includes = prices, rules, least, coin, deals or {}, includes or {}
        s.steps = steps or saver.REGISTER["own"]["plans"]["steps"]
        s.plans = {}                                                          # plan: start, end, n (periods done), tier, next_tier, every, on, due
        s.asleep = {}                                                         # a paused plan: tier, every, until (None: until the owner wakes it)
        s.days = {}                                                           # day: {plan: (tier, every)} held that day
        s.paid = {}                                                           # day: what is paid for that day, as a month's price
        s.soft = {}                                                           # day: plans that still count for the step in a soft landing
        s.soft_last, s.since, s.exact, s.charged, s.bills = None, None, Fraction(0), 0, []
        s._memo = {}

    # ---- the price of one day's set, as a month's price
    def price(s, held, parts=12, soft=0):
        """The set of a day on the one sum, a month's price in so many parts (a multiple of 12)."""
        things = [{"id": p, "tier": t, "deal": s.deals.get(p, 0), "tiers": {k: v * (parts * YEAR_PAYS // YEAR_HAS if e == "year" else parts) for k, v in s.prices[p].items()}}
                  for p, (t, e) in sorted(held.items())]
        steps = [[max(1, at - soft), bps] for at, bps in s.steps]
        steps = [x for i, x in enumerate(steps) if i + 1 == len(steps) or steps[i + 1][0] != x[0]]
        return saver.plans(things, steps, s.least, s.rules, s.includes, 1 if parts == FINE else parts)

    def _q(s, held, soft=0):
        key = (tuple(sorted(held.items())), soft)
        if key not in s._memo:
            s._memo[key] = Fraction(s.price(held, FINE, soft)["pay"], FINE)
        return s._memo[key]

    def _span(s, start, a, b):
        """Every day from a to b (b left out) with its share of a month, counted in the plan's own months from start."""
        n = 0
        while month_on(start, n + 1) <= a:
            n += 1
        d = a
        while d < b:
            lo, hi = month_on(start, n), month_on(start, n + 1)
            while d < min(hi, b):
                yield d, Fraction(1, (hi - lo).days)
                d += DAY
            n += 1

    def _set(s, plan, tier, a, b):
        """Puts a plan (or a tier; None takes it away) on the days a to b and returns what that costs or gives back, exactly."""
        p, total = s.plans[plan], Fraction(0)
        for d, share in s._span(p["start"], a, b):
            held = dict(s.days.get(d, {}))
            held.pop(plan, None)
            if tier is not None:
                held[plan] = (tier, p["every"])
            now = s._q(held, s.soft.get(d, 0)) if held else Fraction(0)
            if tier is not None and s.soft.get(d):                            # a soft landing lowers what is still to pay, never gives money out
                now = max(now, s.paid.get(d, Fraction(0)))
            total += (now - s.paid.get(d, Fraction(0))) * share
            s.days[d], s.paid[d] = held, now
        return total

    def _bill(s, day, plan, why, amount):
        """Rounded once: the running total never drifts by more than half a coin."""
        s.exact += amount
        c = Fraction(s.coin)
        now = int((s.exact / c + Fraction(1, 2)).__floor__()) * s.coin
        out = {"day": day, "plan": plan, "why": why, "amount": now - s.charged}
        s.charged = now
        s.bills.append(out)
        return out

    def _held(s, plan):
        if plan not in s.plans:
            raise ValueError("this plan is not held")
        return s.plans[plan]

    # ---- what an owner or billing manager does
    def buy(s, day, plan, tier, every="month"):
        """A plan starts when its payment is confirmed. The step of the whole set moves at once."""
        if tier not in s.prices[plan] or every not in ("month", "year"):
            raise ValueError("no such plan")
        s.run(day)
        if plan in s.plans:
            raise ValueError("one entity counts a plan once")
        s.asleep.pop(plan, None)
        end = month_on(day, YEAR_HAS if every == "year" else 1)
        s.plans[plan] = {"start": day, "end": end, "n": 1, "tier": tier, "next_tier": tier, "every": every, "on": True, "due": None}
        bill = s._bill(day, plan, "bought", s._set(plan, tier, day, end))
        s._watch(day)
        return bill

    def change(s, day, plan, tier):
        """A higher tier starts now and only the days left are charged; a lower tier starts with the next period."""
        s.run(day)
        p = s._held(plan)
        if s.prices[plan][tier] <= s.prices[plan][p["tier"]]:
            p["next_tier"] = tier
            return {"day": day, "plan": plan, "why": "lower_from_next_period", "amount": 0, "from": p["end"]}
        p["tier"] = p["next_tier"] = tier
        return s._bill(day, plan, "higher_tier", s._set(plan, tier, day, p["end"]))

    def drop(s, day, plan):
        """A dropped plan counts to the end of what is paid."""
        s.run(day)
        p = s._held(plan)
        p.pop("nap", None)
        if not p["on"]:
            return p["end"]
        p["on"] = False
        s._land(p["end"])
        return p["end"]

    def keep(s, day, plan):
        """The owner changed their mind before the end."""
        s.run(day)
        p = s._held(plan)
        p["on"] = True
        p.pop("nap", None)
        if s.soft_last == p["end"] and not any(not q["on"] and q["end"] == p["end"] for q in s.plans.values()):
            s.soft, s.soft_last = {d: n for d, n in s.soft.items() if d < p["end"]}, p.pop("soft_before", None)

    def swap(s, day, plan, to, tier):
        """One plan becomes another in the middle of a period: the days left move over, only the difference is paid or credited, and the
        number of plans, so the discount, does not drop in between."""
        if tier not in s.prices[to]:
            raise ValueError("no such plan")
        s.run(day)
        p = s._held(plan)
        if to in s.plans:
            raise ValueError("one entity counts a plan once")
        if p["due"] is not None or not p["on"]:
            raise ValueError("a plan that is late or ending is not swapped")
        s.plans[to] = {**p, "tier": tier, "next_tier": tier}
        total = Fraction(0)
        for d, share in s._span(p["start"], day, p["end"]):
            held = {k: v for k, v in s.days.get(d, {}).items() if k != plan}
            held[to] = (tier, p["every"])
            now = s._q(held, s.soft.get(d, 0))
            total += (now - s.paid.get(d, Fraction(0))) * share
            s.days[d], s.paid[d] = held, now
        del s.plans[plan]
        s.asleep.pop(to, None)
        return s._bill(day, to, "swapped", total)

    def pause(s, day, plan, until=None):
        """A pause for a season: the plan sleeps from the end of what is paid, does not count meanwhile, and its place is kept. It comes back
        by itself on the day named, or when the owner wakes it."""
        s.run(day)
        p = s._held(plan)
        if p["due"] is not None:
            raise ValueError("this plan waits for its payment")
        if until is not None and until <= p["end"]:
            raise ValueError("the pause starts at the end of what is paid")
        p["on"], p["nap"] = False, {"until": until}
        return p["end"]

    def wake(s, day, plan):
        """The paused plan is back today, as it was; the discount returns with it."""
        s.run(day)
        if plan in s.plans and "nap" in s.plans[plan]:
            s.keep(day, plan)
            return {"day": day, "plan": plan, "why": "back", "amount": 0}
        if plan not in s.asleep:
            raise ValueError("this plan is not paused")
        x = s.asleep[plan]
        return {**s.buy(day, plan, x["tier"], x["every"]), "why": "back"}

    def give_back(s, day, plan):
        """A refund: what was paid for the days left, minus the price of what is kept on those days. The plan ends today."""
        s.run(day)
        p = s._held(plan)
        out = s._bill(day, plan, "given_back", s._set(plan, None, day, p["end"]))
        del s.plans[plan]
        s._watch(day)
        return out

    def _land(s, end):
        """The soft landing: 30 days more at the same step, once a year, after 12 months with LynkSaver."""
        if s.since is None or month_on(s.since, SOFT_AFTER_MONTHS) > end or (s.soft_last and month_on(s.soft_last, 12) > end):
            return
        for q in s.plans.values():
            q["soft_before"] = s.soft_last
        s.soft_last = end
        for k in range(SOFT_DAYS):
            s.soft[end + k * DAY] = 1

    # ---- the clock
    def run(s, day, fails=()):
        """Brings everything to `day`: periods end, renew and are billed in the order of their dates. `fails` names plans whose renewal
        payment is refused: they stay on for 7 days, then stop."""
        out = []
        while True:
            ready = sorted([(p["end"] if p["due"] is None else p["due"]["until"], k) for k, p in s.plans.items()]
                           + [(x["until"], k) for k, x in s.asleep.items() if x["until"] is not None])
            if not ready or ready[0][0] > day:
                break
            at, plan = ready[0]
            if plan in s.asleep:                                               # the season starts again: its payment is a renewal like any other
                x = s.asleep.pop(plan)
                months = YEAR_HAS if x["every"] == "year" else 1
                if plan in fails:                                              # refused: it stays asleep until the owner wakes it
                    s.asleep[plan] = {**x, "until": None}
                    out.append({"day": at, "plan": plan, "why": "back_not_paid", "amount": 0})
                    continue
                end = month_on(at, months)
                s.plans[plan] = {"start": at, "end": end, "n": 1, "tier": x["tier"], "next_tier": x["tier"], "every": x["every"], "on": True, "due": None}
                out.append(s._bill(at, plan, "back", s._set(plan, x["tier"], at, end)))
                s._watch(at)
                continue
            p = s.plans[plan]
            if p["due"] is not None or not p["on"]:                            # seven days passed unpaid, or it was dropped
                if p["due"] is not None:
                    s.bills.append({"day": at, "plan": plan, "why": "never_paid", "amount": 0})
                if p["due"] is None and "nap" in p:
                    s.asleep[plan] = {"tier": p["next_tier"], "every": p["every"], "until": p["nap"]["until"]}
                del s.plans[plan]
                s._watch(at)
                continue
            p["tier"], months = p["next_tier"], YEAR_HAS if p["every"] == "year" else 1
            a, p["n"] = p["end"], p["n"] + 1
            total = (p["n"]) * months
            b = month_on(p["start"], total)
            if plan in fails:
                until = min(a + GRACE_DAYS * DAY, b)
                p["due"] = {"until": until, "end": b, "amount": s._set(plan, p["tier"], a, until)}
                p["end"] = until
                out.append({"day": a, "plan": plan, "why": "payment_late", "amount": 0, "until": until})
                continue
            p["end"] = b
            out.append(s._bill(a, plan, "renewed", s._set(plan, p["tier"], a, b)))
        return out

    def pay_late(s, day, plan):
        """Paid within the 7 days: the period runs from its own date, as if nothing had happened."""
        s.run(day)
        p = s.plans.get(plan)
        if p is None or p["due"] is None:
            raise ValueError("nothing is waiting for this plan")
        d = p["due"]
        amount = d["amount"] + s._set(plan, p["tier"], d["until"], d["end"])
        p["end"], p["due"] = d["end"], None
        return s._bill(day, plan, "paid_late", amount)

    def _watch(s, day):
        """Since when two or more plans have been held without a break."""
        n = len(s.days.get(day, {}))
        if n >= 2:
            s.since = s.since or day
        elif not s.soft.get(day):
            s.since = None

    def _full(s, held):
        return Fraction(s.price(held, FINE)["normal"], FINE)

    # ---- what the person sees
    def look(s, day):
        """The state on a day: off, on, late, going_down or landing, with the real saving a month and the next step."""
        held = s.days.get(day, {})
        n, soft = s.price(held, FINE)["count"], s.soft.get(day, 0)
        pay = s._q(held, soft) if held else Fraction(0)
        full = s._full(held)
        c = Fraction(s.coin)
        pay_c, full_c = (int((x / c + Fraction(1, 2)).__floor__()) * s.coin for x in (pay, full))
        late = sorted((p["due"]["until"], k) for k, p in s.plans.items() if p["due"])
        going = sorted((p["end"], k) for k, p in s.plans.items() if not p["on"] and k in held)
        saved = full_c - pay_c
        state = "late" if late else "landing" if soft and saved else "going_down" if going and n >= 2 else "on" if n >= 2 else "off"
        nx = next(({"more": at - n, "up_to_bps": bps} for at, bps in s.steps if at > n), None)
        out = {"state": state, "count": n, "price": pay_c, "normal": full_c, "saved": saved, "percent": saved * 100 // full_c if full_c else 0, "next": nx,
               "paused": sorted([*s.asleep, *(k for k, p in s.plans.items() if "nap" in p)])}
        if late:
            out["until"] = late[0][0]
        elif state == "landing":
            out["until"] = max(d for d in s.soft) + DAY
        elif state == "going_down":
            end = going[0][0]
            left = {k: v for k, v in held.items() if k not in {x for e, x in going if e == end}}
            f = s._full(left)
            out.update(until=end, then_saved=int(((f - (s._q(left) if left else 0)) / c + Fraction(1, 2)).__floor__()) * s.coin)
        return out
