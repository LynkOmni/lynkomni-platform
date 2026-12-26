"""LynkMPay's rules (blueprint 67.8, section 14; catalog/mpay.v1.json): what a payment costs, which provider is asked first, what may be
charged, given back or disputed, what a payout should hold and what a list of people to pay must pass. Whole minor units only; times are
seconds. Nothing here asks a provider or writes an event."""
import json, os

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "mpay.v1.json"), encoding="utf-8") as _f: R = json.load(_f)
HOUR, DAY, FULL = 3600, 86400, 10_000
whole = lambda x: isinstance(x, int) and not isinstance(x, bool) and x >= 0
part = lambda amount, bp: (amount * bp + FULL // 2) // FULL                       # a share of an amount, rounded once, half up


def fee(rule, amount):
    """What a provider charges: a share plus a fixed part, at least and at most what it says."""
    f = part(amount, rule.get("bp", 0)) + rule.get("fixed", 0); f = max(f, rule.get("least", 0)); return min(f, rule["most"]) if rule.get("most") is not None else f


def rate(answers, provider, way, now):
    """How often a provider said yes to this way in the last days, in basis points; None before there are enough answers. An answer is
    (time, provider, way, yes or no); a request that never reached the provider, or that nobody knows, is not an answer."""
    q = R["routing"]; mine = [ok for t, p, w, ok in answers if p == provider and w == way and 0 <= now - t < q["days"] * DAY]
    return None if len(mine) < q["min_answers"] else sum(mine) * FULL // len(mine)


def serves(p, way, amount, currency, now): return bool(p.get("live")) and way in p["ways"] and currency in p["currencies"] and p.get("least_amount", 1) <= amount <= p.get("most_amount", 2 ** 53 - 1) and now >= p.get("fault_until", 0)


def route(providers, way, amount, currency, answers, now):
    """The providers that can take this payment, best first: the ones close to the best rate are equal, the cheapest of them first."""
    q = R["routing"]; can = [p for p in providers if serves(p, way, amount, currency, now)]; known = {p["id"]: rate(answers, p["id"], way, now) for p in can}
    best = max([r for r in known.values() if r is not None], default=None)
    close = lambda p: best is None or known[p["id"]] is None or known[p["id"]] >= best - q["close_bp"]
    return [p["id"] for p in sorted(can, key=lambda p: (not close(p), fee(p["fee"], amount) if close(p) else -known[p["id"]], fee(p["fee"], amount), p["id"]))]


def ask_again_at(sent, asked):
    """When the provider is asked once more what happened to a request nobody knows about."""
    q = R["unknown"]["ask_after_seconds"]; return sent + (q[asked] if asked < len(q) else q[-1] + (asked - len(q) + 1) * 6 * HOUR)


def charge_problem(hold, amount, final=False):
    """Why this much may not be charged from a hold, or None. hold: held, charged, charges, over_bp, most_charges."""
    if not whole(amount) or not amount: return "amount"
    if hold.get("most_charges") is not None and hold["charges"] >= hold["most_charges"]: return "no_more_charges"
    if hold["charged"] + amount > hold["held"] + part(hold["held"], hold.get("over_bp", 0)): return "above_held"
    return None


def give_back_left(p): return p["charged"] - p["given_back"] - p["waiting_back"] - p["disputed"]


def extra_charge(amount, cost, country_rule, way):
    """What may be added for a way to pay: nothing until the country's rule is confirmed, never above the real cost or the country's cap."""
    if way == "cash" or not country_rule or not country_rule.get("confirmed") or not country_rule.get("allowed"): return 0
    cap = country_rule.get("most_bp"); return cost if cap is None else min(cost, amount * cap // FULL)


def evidence_missing(reason, have): return [e for e in R["disputes"]["evidence"].get(reason, R["disputes"]["evidence"]["other"]) if e not in have]


def risk(x, usual):
    """The signals of one payment and what follows. usual: the business's own confirmed amounts, oldest first. x: amount, failed (times of
    failed tries on this device), ways (how many different ways this customer tried within the hour), customer_paid (their own confirmed
    payments here), country, home, disputed, now."""
    q, s = R["risk"], []; g = q["signals"]
    if sum(1 for t in x.get("failed", []) if 0 <= x["now"] - t < g["many_failed"]["minutes"] * 60) >= g["many_failed"]["tries"]: s.append("many_failed")
    if x.get("ways", 1) >= g["many_ways"]["ways"]: s.append("many_ways")
    if len(usual) >= g["far_above_usual"]["history"]:
        mid = sorted(usual)[(len(usual) - 1) // 2]                                  # the lower middle of the sorted amounts, always a real one
        if x["amount"] >= mid * g["far_above_usual"]["times"]: s.append("far_above_usual")
        elif not x.get("customer_paid") and x["amount"] >= mid * g["new_and_large"]["times"]: s.append("new_and_large")
    if x.get("country") and x.get("home") and x["country"] != x["home"]: s.append("other_country")
    if x.get("disputed"): s.append("earlier_dispute")
    n = sum(g[k]["points"] for k in s); out = "please_check" if n >= q["check_from"] else "confirm" if n >= q["confirm_from"] else "passed"
    if out == "please_check" and len(s) < 2: out = "confirm"
    return {"signals": s, "points": n, "outcome": out}


def compare(ours, theirs):
    """Our confirmed payments against the provider's list for a day, by reference: what agrees, what differs, what one side misses."""
    a, b = {x["ref"]: x for x in ours}, {}; twice = []
    for x in theirs: twice.append(x["ref"]) if x["ref"] in b else b.__setitem__(x["ref"], x)
    both = [r for r in a if r in b]; same = lambda r: (a[r]["amount"], a[r]["currency"]) == (b[r]["amount"], b[r]["currency"])
    return {"agree": sorted(r for r in both if same(r)), "differ": sorted((r, a[r]["amount"], b[r]["amount"]) for r in both if not same(r)), "not_theirs": sorted(r for r in a if r not in b), "not_ours": sorted(r for r in b if r not in a), "twice": sorted(twice)}


def payout_expected(lines):
    """What a payout should hold: payments in, everything else out. A line: kind (payment, refund, dispute, fee, dispute_won), amount."""
    if any(not whole(x["amount"]) for x in lines): raise ValueError("amount")
    return sum(x["amount"] if x["kind"] in ("payment", "dispute_won") else -x["amount"] for x in lines)


def list_problems(lines, currency):
    """Why a list of people to pay cannot go out yet: every reason with its line, the first line is 1. Two lines for the same person and
    amount are named, never dropped."""
    out, seen = [], {}
    if not lines: return [(0, "empty")]
    if len(lines) > R["sending"]["most_lines"]: return [(0, "too_many")]
    for n, x in enumerate(lines, 1):
        if not whole(x.get("amount")) or not x["amount"]: out.append((n, "amount"))
        if not x.get("to"): out.append((n, "to"))
        if x.get("currency", currency) != currency: out.append((n, "currency"))
        k = (x.get("to"), x.get("amount"))
        if x.get("to") and k in seen and not x.get("meant"): out.append((n, "same_as_line", seen[k]))
        seen.setdefault(k, n)
    return out
