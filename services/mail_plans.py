"""The plans of the mail service that LynkOmni sells: which plan a business has, what it costs to the cent, a trial, and moving up or down.

LynkOmni keeps the plan and takes the money through its payment engine; the mail system (mail/src/plans.ts) asks over the business's own
sealed line which plan counts, and lives by the answer. A bigger plan opens only when the payment provider has confirmed the money. A
smaller plan starts when the paid time ends, and nothing is ever deleted: what is over the new limit can still be read. A payment that
fails is tried again for a week while everything goes on; then the business is on the free plan until it pays.

The prices are given from outside (`prices`), because they are not public yet. All amounts are whole cents."""
import calendar, datetime as dt, hashlib, hmac, json, time

from services.mail_stops import KEY_LEAST, LATE_S, seal

FREE, TIERS, PERIODS = 0, 4, ("month", "year")
TRIAL_DAYS, GRACE_DAYS, DAY = 14, 7, 86_400
NEEDED = ("month", "boxes", "extra_box", "most_boxes", "domains", "extra_domain", "most_domains")


def check_prices(p):
    """A price list that can't be right is never used."""
    for k in NEEDED:
        if len(p[k]) != TIERS or any(x is not None and (type(x) is not int or x < 0) for x in p[k]):
            raise ValueError("wrong price list: " + k)
    if p["month"][FREE] != 0 or sorted(p["month"]) != p["month"] or type(p["year_months"]) is not int or not 1 <= p["year_months"] <= 12 or not 1 <= p["trial_tier"] < TIERS:
        raise ValueError("wrong price list")
    return p


def bill(p, tier, boxes, domains, period="month"):
    """Every line of what a business pays for one month or one year. `boxes` and `domains` are all it has, the included ones among them."""
    if period not in PERIODS or tier not in range(TIERS) or type(boxes) is not int or type(domains) is not int or boxes < 1 or domains < 0:
        raise ValueError("this can't be worked out")
    lines = [{"what": "plan", "count": 1, "each": p["month"][tier]}]
    for what, have in (("box", boxes), ("domain", domains)):
        many = what + ("es" if what == "box" else "s")
        extra, most, each = max(0, have - p[many][tier]), p["most_" + many][tier], p["extra_" + what][tier]
        if (most is not None and have > most) or (extra and each is None):
            raise ValueError("over_" + many)
        if extra:
            lines.append({"what": what, "count": extra, "each": each})
    times = p["year_months"] if period == "year" else 1
    lines = [{**x, "cents": x["count"] * x["each"] * times} for x in lines]
    return {"lines": lines, "cents": sum(x["cents"] for x in lines)}


def later(t, period, first=None):
    """One month or one year on. A plan begun on the 31st ends on the last day of a shorter month, and on the 31st again after it."""
    a = dt.datetime.fromtimestamp(t, dt.timezone.utc)
    m = a.month - 1 + (12 if period == "year" else 1)
    y, m = a.year + m // 12, m % 12 + 1
    return int(a.replace(year=y, month=m, day=min(first or a.day, calendar.monthrange(y, m)[1])).timestamp())


class MailPlans:
    def __init__(s, prices=None, pay=None, now=time.time, master=None):
        """pay(business, order, cents, standing) asks the payment engine and gives the page where a person pays, or None for a standing one.
        master: the secret both sides hold. Each business's own key is made from it, so a new customer's mail can ask from its first minute."""
        if master is not None and len(master) < KEY_LEAST:
            raise ValueError("the secret needs at least %d characters" % KEY_LEAST)
        s.prices, s.pay, s.now = check_prices(prices) if prices else None, pay, now
        s.keys, s.plans, s.orders, s.master = {}, {}, {}, master

    def connect(s, business, key):
        if not isinstance(key, str) or len(key) < KEY_LEAST:
            raise ValueError("the key needs at least %d characters" % KEY_LEAST)
        s.keys[business] = key
        s._of(business)

    def _of(s, business):
        return s.plans.setdefault(business, {"tier": FREE, "boxes": 1, "domains": 0, "period": "month", "paid_until": 0, "day": 0, "paid": 0, "trial_until": 0, "tried": False, "next": None, "order": None, "n": 1})

    # ---- which plan counts
    def plan(s, business):
        """The plan the mail system lives by, with a number that only grows, so an old answer never beats a newer one."""
        p, t = s._of(business), int(s.now())
        paid = p["tier"] if p["tier"] and t < p["paid_until"] + GRACE_DAYS * DAY else FREE
        trying = t < p["trial_until"] and s.prices and s.prices["trial_tier"] > paid
        tier = s.prices["trial_tier"] if trying else paid
        own = trying or paid == FREE
        return {"tier": tier, "boxes": s.prices["boxes"][tier] if own and s.prices else p["boxes"], "domains": s.prices["domains"][tier] if own and s.prices else p["domains"], "period": p["period"],
                "until": p["trial_until"] if trying else p["paid_until"] if paid else 0, "trial": bool(trying), "late": bool(paid and t >= p["paid_until"]), "tried": p["tried"], "next": p["next"], "n": p["n"]}

    def try_it(s, business):
        """The trial: once for a business, without a payment, and never on top of a plan that is as good."""
        p = s._of(business)
        if p["tried"] or p["tier"] or not s.prices:
            raise ValueError("trial_used")
        p.update(tried=True, trial_until=int(s.now()) + TRIAL_DAYS * DAY, n=p["n"] + 1)
        return s.plan(business)

    # ---- changing it
    def change(s, business, tier, period, boxes, domains):
        """A person asks for another plan. What costs more waits for the money; what costs less starts when the paid time ends."""
        if not s.prices:
            raise ValueError("no_prices")
        p, t = s._of(business), int(s.now())
        new = {"tier": tier, "period": period, "boxes": boxes, "domains": domains}
        full = bill(s.prices, tier, boxes, domains, period)["cents"]
        if s._live(p, t) and tier == p["tier"] and period == p["period"] and (boxes, domains) == (p["boxes"], p["domains"]):
            p.update(next=None, n=p["n"] + 1)                                     # stays as it is: a smaller plan that was asked for is off again
            return {"state": "done", "plan": s.plan(business)}
        if s._live(p, t) and (tier < p["tier"] or (period == p["period"] and full <= p["paid"]) or (period == "month" and p["period"] == "year")):
            p.update(next=new, n=p["n"] + 1)
            return {"state": "later", "from": p["paid_until"], "plan": s.plan(business)}
        if tier == FREE:
            return {"state": "done", "plan": s.plan(business)}
        same = s._live(p, t) and period == p["period"]
        left = p["paid"] * (p["paid_until"] - t) // (p["paid_until"] - p["begun"]) if s._live(p, t) else 0     # what is left of the money already paid, rounded once
        due = max(0, full * (p["paid_until"] - t) // (p["paid_until"] - p["begun"]) - left) if same else max(0, full - left)
        return s._order(business, new, full, due, "more" if same else "new")

    @staticmethod
    def _live(p, t):
        return p["tier"] != FREE and t < p["paid_until"]

    def _order(s, business, new, full, due, kind):
        p, order = s._of(business), f"{business}.{len(s.orders) + 1}"
        s.orders[order] = {"business": business, "new": new, "full": full, "due": due, "kind": kind, "state": "waits"}
        p["order"] = order                                                       # the newest wish counts; an older order that is paid after all is answered with a refund
        if due == 0:
            s.answered(order, True)
            return {"state": "done", "plan": s.plan(business)}
        if s.pay is None:
            raise ValueError("pay_away")
        return {"state": "pay", "cents": due, "order": order, "link": s.pay(business, order, due, kind == "again")}

    def answered(s, order, paid):
        """The payment provider's own answer. Nothing else opens a plan. The same answer twice changes nothing."""
        o = s.orders[order]
        if o["state"] == "failed" and paid:
            o["state"] = "refund_due"                                            # called failed and paid after all: nothing opens by itself, the money goes back
        if o["state"] != "waits":
            return o["state"]
        p, t = s._of(o["business"]), int(s.now())
        if not paid:
            o["state"] = "failed"
            return "failed"
        if p["order"] != order:
            o["state"] = "refund_due"
            return "refund_due"
        o["state"], new = "paid", o["new"]
        if o["kind"] == "more":
            p.update(**new, paid=o["full"])
        else:
            begun = p["paid_until"] if o["kind"] == "again" and t < p["paid_until"] + GRACE_DAYS * DAY else t
            day = p["day"] if o["kind"] == "again" else dt.datetime.fromtimestamp(begun, dt.timezone.utc).day
            p.update(**new, paid=o["full"], begun=begun, day=day, paid_until=later(begun, new["period"], day))
        p.update(next=None, order=None, trial_until=0, n=p["n"] + 1)
        return "paid"

    def tick(s):
        """Once an hour: a paid time that ends is paid again by the standing order the person gave, or the smaller plan begins."""
        t, out = int(s.now()), []
        for business, p in s.plans.items():
            if p["tier"] == FREE or t < p["paid_until"]:
                continue
            new = p["next"] or {k: p[k] for k in ("tier", "period", "boxes", "domains")}
            if new["tier"] == FREE or t >= p["paid_until"] + GRACE_DAYS * DAY:
                p.update(tier=FREE, boxes=1, domains=0, paid=0, next=None, order=None, n=p["n"] + 1)
                out.append((business, "free"))
            elif not (p["order"] and s.orders[p["order"]]["state"] == "waits") and t >= p.get("asked", 0) + DAY:
                p["asked"] = t
                full = bill(s.prices, new["tier"], new["boxes"], new["domains"], new["period"])["cents"]
                s._order(business, new, full, full, "again")
                out.append((business, "again"))
        return out

    # ---- the line of the business's mail
    def answer(s, business, body, at, sealed):
        key = s.keys.get(business) or (hashlib.sha256(f"{s.master}|{business}".encode()).hexdigest() if s.master and str(business).isascii() and 0 < len(str(business)) <= 60 else None)
        if not key or not str(at).isdigit() or abs(s.now() - int(at)) > LATE_S or not hmac.compare_digest(seal(key, at, body), str(sealed)):
            raise PermissionError("not sealed by this business's mail")
        q = json.loads(body)
        try:
            if q.get("ask") == "plan":
                return {"plan": s.plan(business), "prices": s.prices}
            if q.get("ask") == "try":
                return {"plan": s.try_it(business)}
            if q.get("ask") == "change":
                return s.change(business, *(q.get(k) for k in ("tier", "period", "boxes", "domains")))
        except ValueError as e:
            return {"no": str(e) if str(e) in ("trial_used", "no_prices", "pay_away", "over_boxes", "over_domains") else "wrong"}
        raise ValueError("this question can't be read")
