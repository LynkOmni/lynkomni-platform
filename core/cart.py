"""LynkCart's basket before paying (section 7, beat the leader for LynkCart), on catalog/checkout.v1.json cart: one summary that adds up
exactly, discount codes, items offered beside the order, gift cards and store credit with another way, the ways to pay in this country,
saved ways, a price in the buyer's own currency, subscriptions with a trial, a seller's own domain, and figures with a fair test of two
layouts. Whole minor units only; nothing here asks a provider. services/cart.py runs it, ts/src/cart.ts is the port."""
import re

from core.checkout import RULES, whole
from core.market import regular_day

CART = RULES["cart"]
DAY = 86400


def _half_up(top, bottom):
    return (2 * top + bottom) // (2 * bottom)


# ---- the summary ------------------------------------------------------------------------------------------------------------------
def spread(amount, over):
    """Shares an amount over whole numbers in proportion, adding up exactly: what does not divide goes to the largest remainders, the
    earlier first."""
    total = sum(over)
    if not amount or not total: return [0] * len(over)
    out = [amount * x // total for x in over]
    order = sorted(range(len(over)), key=lambda i: (-(amount * over[i] % total), i))
    for i in order[:amount - sum(out)]: out[i] += 1
    return out


def off(goods, promo):
    """What a discount takes off these goods: {off_bp} a share of them or {off} an amount, never more than they cost."""
    if not promo: return 0
    return min(goods, _half_up(goods * promo["off_bp"], 10000) if promo.get("off_bp") is not None else promo["off"])


def summary(lines, included, promo=None, delivery=0, tip=0):
    """{lines, goods, discount, tax, included, delivery, tip, total}. lines: [{price, qty, tax_bp}], qty in thousandths. Each line rounds once,
    half up; the discount is shared over the lines so each line's tax is right. `included`: the prices already hold the tax, which is
    then shown and never added."""
    if not lines or len(lines) > CART["most_lines"]: raise ValueError("a basket has between 1 and %d lines" % CART["most_lines"])
    goods = [_half_up(whole(l["price"], 0) * whole(l["qty"]), 1000) for l in lines]
    whole(delivery, 0); whole(tip, 0)          # a tip is the buyer's own choice: never suggested in advance, never taxed or discounted here
    cut, out = spread(off(sum(goods), promo), goods), []
    for l, g, d in zip(lines, goods, cut):
        bp = l.get("tax_bp", 0); net = g - d
        if isinstance(bp, bool) or not isinstance(bp, int) or not 0 <= bp <= 10000: raise ValueError("a tax rate is whole hundredths of a per cent")
        tax = net - _half_up(net * 10000, 10000 + bp) if included else _half_up(net * bp, 10000)
        out.append({"goods": g, "discount": d, "tax": tax, "total": net if included else net + tax})
    tax = sum(x["tax"] for x in out)
    return {"lines": out, "goods": sum(goods), "discount": sum(cut), "tax": tax, "included": bool(included), "delivery": delivery, "tip": tip, "total": sum(x["total"] for x in out) + delivery + tip}


# ---- discount codes ---------------------------------------------------------------------------------------------------------------
def code_text(text):
    """A typed code as it is compared: capitals, no spaces or hyphens; None when it cannot be one."""
    t = re.sub(r"[\s\-]", "", str(text or "")).upper()
    return t if CART["codes"]["shortest"] <= len(t) <= CART["codes"]["longest"] and re.fullmatch(r"[A-Z0-9]+", t) else None


def code_problem(promo, goods, uses, mine, now):
    """Why this code cannot be used now, or None. promo: {off_bp | off, least, ends_at, most_uses, each_once}."""
    if promo is None: return "unknown"
    if promo.get("ends_at") is not None and now >= promo["ends_at"]: return "ended"
    if promo.get("most_uses") is not None and uses >= promo["most_uses"]: return "used_up"
    if promo.get("each_once") and mine: return "already_used"
    if goods < (promo.get("least") or 0): return "too_small"
    return None


# ---- items offered beside the order -----------------------------------------------------------------------------------------------
def offers(offered, basket, step):
    """The items shown beside the order: at most three, never one already in the basket, never on the pay step. None is ever ticked."""
    return [] if step != "basket" else [o for o in offered if o not in basket][:CART["offers"]["most"]]


# ---- gift card or store credit, and another way for the rest -----------------------------------------------------------------------
def card_code(card_id):
    """The code printed under a gift card's square code: the last twelve letters and digits of its number, in fours."""
    t = re.sub(r"[^0-9a-f]", "", str(card_id).lower())[-CART["stored"]["code_length"]:].upper()
    return "-".join(t[i:i + 4] for i in range(0, len(t), 4))


def split(total, stored):
    """{parts: [{id, amount}], rest}: the stored values in the buyer's order, each up to what it holds, then what another way pays."""
    left, parts = whole(total, 0), []
    if len(stored) > CART["stored"]["most"] or len({s["id"] for s in stored}) != len(stored): raise ValueError("up to %d different cards" % CART["stored"]["most"])
    for s in stored:
        n = min(left, max(0, s["held"]))
        if n: parts.append({"id": s["id"], "amount": n}); left -= n
    return {"parts": parts, "rest": left}


# ---- ways to pay -------------------------------------------------------------------------------------------------------------------
def ways(country, signed, used):
    """The country's own ways that its signed provider offers, the ones this buyer paid with first (the latest first), then the country's
    order. `used` is the buyer's own history, newest last."""
    can = [w for w in country if w in signed]
    mine = [w for w in dict.fromkeys(reversed(used)) if w in can]
    return mine + [w for w in can if w not in mine]


def saved_use(saved, amount, now):
    """"one_tap" for a way the buyer saved and uses, "step_up" when they first prove it is them: a way not used for a while or never yet,
    or an amount well above what they have paid with it."""
    if not saved["most_paid"] or now >= saved["last_used"] + CART["saved"]["idle_days"] * DAY: return "step_up"
    return "step_up" if amount > saved["most_paid"] * CART["saved"]["above_times"] else "one_tap"


# ---- the buyer's own currency -----------------------------------------------------------------------------------------------------
def quote(amount, rate, now):
    """{amount, until} in the buyer's currency from a known rate {num, den, at}: num/den of their minor units for each of the seller's.
    None without a rate, or when it is too old: a price is never guessed."""
    if not rate or now >= rate["at"] + CART["rate"]["oldest_hours"] * 3600 or now < rate["at"]: return None
    return {"amount": max(1, _half_up(whole(amount) * whole(rate["num"]), whole(rate["den"]))), "until": now + CART["rate"]["hold_minutes"] * 60}


def quote_open(q, now): return bool(q) and now < q["until"]


# ---- subscriptions with a trial --------------------------------------------------------------------------------------------------
def plan_ok(every, trial_days, amount, most):
    """Why a subscription cannot start, or None: the buyer's instruction must cover the price."""
    if every not in CART["plan"]["every"]: return "every"
    if isinstance(trial_days, bool) or not isinstance(trial_days, int) or not 0 <= trial_days <= CART["plan"]["longest_trial_days"]: return "trial"
    return "over_most" if whole(amount) > whole(most) else None


def plan_day(start, trial_days, every, n):
    """The day (from 1 January 1970) of the n-th payment; the first comes when the trial ends."""
    return regular_day(start + trial_days, "month", 12 * n) if every == "year" else regular_day(start + trial_days, every, n)


def plan_year(every, amount):
    """What 12 months of it cost, or None where the payments do not fit 12 months exactly (weeks)."""
    return {"month": 12, "year": 1}.get(every, 0) * whole(amount) or None


def plan_other(every, amount, other):
    """Why the other rhythm a seller offers beside the first cannot be, or None."""
    if other["every"] == every or plan_year(other["every"], 1) is None or plan_year(every, 1) is None: return "every"
    return "over_most" if whole(other["amount"]) > whole(other["most"]) else None


def plan_compare(every, amount, other):
    """The same 12 months both ways: {this, other, less}. `less` is what the cheaper one spares, 0 when neither is cheaper."""
    a, b = plan_year(every, amount), plan_year(other["every"], other["amount"])
    return {"this": a, "other": b, "less": abs(a - b)}


def free_due(end, today, told):
    """Free days without a way to pay: "tell" once in the last days, "end" on the day they are over, or None."""
    if today >= end: return "end"
    return "tell" if not told and end - today <= CART["plan"]["tell_days"] else None


def plan_due(day, today, told_amount, amount, most):
    """"tell" in the days before a payment, "pay" on its day when the person was told this amount, "hold" when they were not told or it is
    above what they agreed to, or None."""
    if today < day: return "tell" if day - today <= CART["plan"]["tell_days"] and told_amount is None else None
    if today > day: return "missed"
    return "hold" if amount > most or told_amount is None or amount > told_amount else "pay"


# ---- a seller's own domain --------------------------------------------------------------------------------------------------------
_LABEL = re.compile(r"^(?!-)[a-z0-9-]{1,63}(?<!-)$")


def domain(text):
    """The host a seller typed, as it is kept (small letters), or None: at least a name and an ending, never an address of LynkOmni, a
    number address or a path."""
    h = str(text or "").strip().lower().rstrip(".")
    parts = h.split(".")
    if len(h) > 253 or len(parts) < 2 or not all(_LABEL.match(p) for p in parts) or parts[-1].isdigit() or "lynkomni" in h or "cruxomni" in h: return None
    return h


# ---- figures and a fair test of two layouts ---------------------------------------------------------------------------------------
def funnel(rows):
    """[{key, opened, went_on, asked, paid}] with how many of each hundred opened were paid, in tenths; a group below five is not shown and
    is counted in `hidden`."""
    least, steps = CART["figures"]["smallest"], CART["figures"]["steps"]
    show = [r for r in rows if r["opened"] >= least]
    return {"rows": [{**r, "paid_of_100": _half_up(1000 * r["paid"], r["opened"]), "lost_at": max(steps[1:], key=lambda s: (r[steps[steps.index(s) - 1]] - r[s], -steps.index(s))) if r["opened"] > r["paid"] else None} for r in show],
            "hidden": sum(r["opened"] for r in rows if r["opened"] < least)}


def layout(digest):
    """Which of the two layouts a visit sees: decided by its digest alone, so the same visit always sees the same one."""
    return CART["layout_test"]["layouts"][int(digest[:8], 16) % 2]


def compare(a, b):
    """The fair result of a test, {n, paid} each: "too_few", "no_difference", "a" or "b". A winner is named only when chance would do this
    less than once in twenty (z squared above 3.8416), worked in whole numbers."""
    T = CART["layout_test"]
    if min(a["n"], b["n"]) < T["least_each"]: return "too_few"
    n, p = a["n"] + b["n"], a["paid"] + b["paid"]
    d = a["paid"] * b["n"] - b["paid"] * a["n"]
    if not p or p == n or d * d * n * 10000 < T["sure"] * a["n"] * b["n"] * p * (n - p): return "no_difference"
    return "a" if d > 0 else "b"
