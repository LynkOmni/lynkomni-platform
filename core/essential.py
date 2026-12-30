"""Pay a provider (PAY A PROVIDER UPDATE, blueprint 85; build table 85.6): the rules of everything a person buys from a provider, on
catalog/essential.v1.json. Money is whole minor units, a rate is a fraction of two whole numbers with its source, and nothing here is a
price of LynkOmni's: offers, fees and commission are the provider's. The port is ts/src/essential.ts (`python3 tools/essential_vectors.py`
after a change); the cloud service is services/essential.py."""
import datetime
import json
import time
import os

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "essential.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)
SERVICES = {x["id"]: x for x in RULES["services"]}
SHOWN = RULES["shown"]
DAY = 86400


def whole(n): return isinstance(n, int) and not isinstance(n, bool)


def may_move(a, b): return b in RULES["states"].get(a, ())


# ---- the price -------------------------------------------------------------------------------------------------------------------------
def price(amount, currency, mine, rate=None, fee=0, now=0):
    """What the person pays, before anything is asked of them. `rate` is {"num", "den", "source", "at"} from `currency` to `mine`; without
    one the price stays in the provider's own currency, never a guess. `fee` is the partner's, in the currency paid."""
    if not whole(amount) or amount <= 0 or not whole(fee) or fee < 0: raise ValueError("amount")
    if currency == mine or not rate: return {"pay": amount, "currency": currency, "fee": fee, "total": amount + fee, "until": None}
    if not (whole(rate["num"]) and whole(rate["den"]) and rate["num"] > 0 and rate["den"] > 0): raise ValueError("rate")
    pay = max(1, (2 * amount * rate["num"] + rate["den"]) // (2 * rate["den"]))          # rounded once, half up, never to nothing
    return {"pay": pay, "currency": mine, "fee": fee, "total": pay + fee, "until": rate["at"] + RULES["rate_hold_s"]}


def held(p, now): return p["until"] is None or now < p["until"]


# ---- the offers ------------------------------------------------------------------------------------------------------------------------
def best_value(offers, size=None, days=None):
    """The offers that cover what the person needs, cheapest first; the first is the best value. Without a need: the least money for each
    unit of size. Only offers in the one currency most of them are in are compared, because a comparison across currencies needs a rate."""
    every = {}
    for o in offers: every[o["currency"]] = every.get(o["currency"], 0) + 1
    ok = [o for o in offers if o.get("size") and (size is None or o["size"] >= size) and (days is None or o.get("days") is None or o["days"] >= days)]
    if not ok: return []
    count = {}
    for o in ok: count[o["currency"]] = count.get(o["currency"], 0) + 1
    cur = sorted(count, key=lambda c: (-count[c], -every[c], c))[0]; ok = [o for o in ok if o["currency"] == cur]
    if size is not None or days is not None: return sorted(ok, key=lambda o: (o["amount"], -o["size"], o["id"]))
    import functools
    def less(a, b):                                                                        # amount/size compared across, with whole numbers only
        x, y = a["amount"] * b["size"], b["amount"] * a["size"]
        return -1 if x < y else 1 if x > y else (-1 if (a["amount"], a["id"]) < (b["amount"], b["id"]) else 1 if a["id"] != b["id"] else 0)
    return sorted(ok, key=functools.cmp_to_key(less))


def offers_age(at, now):
    """How old the kept offers are, in whole days, and whether they may still be shown while there is no internet."""
    d = max(0, (now - at) // DAY); return {"days": d, "show": d <= RULES["offers"]["offline_days"]}


# ---- the details -----------------------------------------------------------------------------------------------------------------------
def detail_problem(kind, text, rule=None):
    """Why this detail cannot be right, or None. `rule` is the provider's own: {"lengths": [11, 13], "digits": true, "check": "luhn"}.
    A phone number is checked by core/phone.py before it comes here."""
    t = "".join(str(text or "").split()).replace("-", "")
    if kind == "none": return None
    if not t: return "missing"
    r = rule or {}
    if r.get("digits") and not (t.isascii() and t.isdigit()): return "only_digits"
    if r.get("lengths") and len(t) not in r["lengths"]: return "length"
    if r.get("check") == "luhn" and not luhn(t): return "check_digit"
    return None


def luhn(t):
    s = 0
    for i, c in enumerate(reversed(t)):
        n = int(c) * (2 if i % 2 else 1); s += n - 9 if n > 9 else n
    return s % 10 == 0


# ---- the safety checks -----------------------------------------------------------------------------------------------------------------
def signs(buy, past, now):
    """What to tell the person before they pay: never a refusal and never an accusation. `buy`: service, detail (a digest), total,
    currency, name_known, moved; `past`: the person's purchases {"service", "detail", "total", "currency", "at", "state"}."""
    C, out, done = RULES["checks"], [], [x for x in past if x["state"] not in ("payment_failed", "stopped", "refunded")]
    same = [x for x in done if x["service"] == buy["service"] and x["detail"] == buy["detail"]]
    if any(x["total"] == buy["total"] and now - x["at"] < C["same_again_s"] for x in same): out.append("same_again")
    if buy["detail"] and not same: out.append("new_detail")
    if sum(now - x["at"] < DAY for x in done) >= C["many_in_day"]: out.append("many_today")
    usual = sorted(x["total"] for x in done if x["service"] == buy["service"] and x["currency"] == buy["currency"])
    if len(usual) >= C["usual_needs"] and buy["total"] > usual[len(usual) // 2] * C["larger_than_usual"]: out.append("larger_than_usual")
    if buy.get("name_known") is False: out.append("name_unknown")
    if SERVICES[buy["service"]].get("warn"): out.append(SERVICES[buy["service"]]["warn"])
    if buy.get("moved"): out.append("moved_network")
    return out


def must_confirm(found):
    """The signs that need one more yes before paying."""
    return [x for x in found if x in ("same_again", "larger_than_usual", "name_unknown", "nobody_asks")]


# ---- after paying ----------------------------------------------------------------------------------------------------------------------
def ask_again_at(paid_at, asked):
    """When to ask the provider again what happened to a purchase it has not answered; None when a person at LynkOmni takes it."""
    waits = RULES["asking"]["again_after_s"]; return paid_at + waits[asked] if asked < len(waits) else None


def health(answers, said=None):
    """How a provider is doing, from its own last answers: "down" when it says so itself or half of them failed, "slow" from a fifth,
    "ok" otherwise, and "unknown" with too few answers to say."""
    H = RULES["health"]
    if said == "down": return "down"
    last = answers[-H["last"]:]
    if len(last) < H["least"]: return "unknown"
    bad = sum(a != "delivered" for a in last) * 10000
    return "down" if bad >= H["down_bp"] * len(last) else "slow" if bad >= H["slow_bp"] * len(last) else "ok"


# ---- regular purchases, a household and many at once ------------------------------------------------------------------------------------
def next_day(first, every, n):
    """The day of the n-th regular purchase, counted from the first. A month keeps the first one's day, or ends on its last."""
    if every != "month": return first + RULES["regular"]["days"][every] * n
    d = datetime.date(1970, 1, 1) + datetime.timedelta(days=first); m = d.month - 1 + n; y, m = d.year + m // 12, m % 12 + 1
    last = (datetime.date(y + m // 12, m % 12 + 1, 1) - datetime.timedelta(days=1)).day
    return (datetime.date(y, m, min(d.day, last)) - datetime.date(1970, 1, 1)).days


def habit(past, regular=()):
    """What a person buys again and again: the same service and number at least habit.times times, about a week, two weeks or a month
    apart each time. `past`: {"service", "detail", "day"} of what was delivered; `regular`: (service, detail) already bought regularly.
    Returns [{"service", "detail", "every"}], the most recent first. It is only a suggestion; nothing is set up by it."""
    regular = [tuple(x) for x in regular]; H, found = RULES["habit"], []; spans = {**RULES["regular"]["days"], "month": H["month_days"]}
    for k in dict.fromkeys((x["service"], x["detail"]) for x in sorted(past, key=lambda x: -x["day"])):
        days = sorted(x["day"] for x in past if (x["service"], x["detail"]) == k)[-H["times"]:]
        if k in regular or not k[1] or len(days) < H["times"]: continue
        gaps = [b - a for a, b in zip(days, days[1:])]; fits = [e for e in RULES["regular"]["every"] if all(abs(g - spans[e]) <= H["slack_days"] for g in gaps)]
        every = min(fits, key=lambda e: abs(sum(gaps) - spans[e] * len(gaps)), default=None)      # 28 days for a prepaid pack or a month: the nearer one
        if every: found.append({"service": k[0], "detail": k[1], "every": every})
    return found


def regular_due(total, told, most):
    """May this regular purchase go ahead by itself? Only at or below what the person was told and their own limit; else it asks again."""
    return "ask" if told is None or total > told or total > most else "go"


def budget(spent, limit, add=0):
    """A household's month: what is left, and whether to tell (near or over). It never blocks; over it asks the one who pays."""
    after = spent + add; return {"left": limit - after, "near": after * 10000 >= limit * RULES["household"]["near_bp"], "over": after > limit}


def bulk_check(rows):
    """Every row's own problems before anyone pays: {"rows": [[n, why], ...], "total", "ok"}. Rows: {"detail", "amount", "currency"}."""
    bad, seen, total = [], {}, 0
    if not rows or len(rows) > RULES["bulk"]["most_rows"]: return {"rows": [[0, "rows"]], "total": 0, "ok": False}
    cur = rows[0].get("currency")
    for i, r in enumerate(rows, 1):
        why = "missing" if not r.get("detail") else "amount" if not whole(r.get("amount")) or r["amount"] <= 0 else "currency" if r.get("currency") != cur else "twice" if r["detail"] in seen else r.get("why")
        if why: bad.append([i, why])
        else: total += r["amount"]
        seen[r.get("detail")] = i
    return {"rows": bad, "total": total, "ok": not bad}


def may_report(state, reason, delivered_at, now):
    """May the person say something is wrong with this purchase now?"""
    P = RULES["problems"]
    return reason in P["reasons"] and state == "delivered" and delivered_at is not None and now - delivered_at <= P["within_s"]


# ---- links to somebody else, and what a plan holds (catalog/essential.v1.json links and plans)
def hide(detail):
    """What anybody else sees of a number: its last digits only, and nothing at all of a short one."""
    n = RULES["links"]["hide"]; t = "".join(c for c in str(detail or "") if c.isalnum())
    return f"\u2022\u2022\u2022\u2022 {t[-n:]}" if len(t) >= 2 * n else "\u2022\u2022\u2022\u2022" if t else ""


def link_problem(kind, name, note, day=None, today=0):
    """Why a link cannot be made, or None. A present opens today at the earliest and within the days ahead."""
    L = RULES["links"]; k = L[kind]
    if not str(name).strip(): return "name"
    if len(str(name).strip()) > L["name"] or len(str(note or "").strip()) > k["note"]: return "long"
    if day is not None and (not whole(day) or day < today or day > today + k.get("ahead_days", 0)): return "day"
    return None


def link_ends(kind, day): return day + RULES["links"][kind]["days"]          # the last day it opens; a present counts from the day it opens first


def link_state(x, today):
    """ended | used | waits | open: what a link is on a day."""
    if x["stopped"]: return "ended"
    if x["used"]: return "used"
    if x["day"] is not None and today < x["day"]: return "waits"
    return "ended" if today > x["ends"] else "open"


def plans(offers, kind=None, days=None):
    """The offers of one kind and at least this length. An offer whose provider does not say its kind or length is kept: nothing is hidden by a guess."""
    return [o for o in offers if (kind is None or o.get("kind") in (None, kind)) and (days is None or o.get("days") is None or o["days"] >= days)]


def more_now(offer, today):
    """What the operator adds just now, in hundredths of a percent, or 0 once its last day is over."""
    m = offer.get("more"); return m["bp"] if m and today <= m["until"] else 0


# ---- looking back and keeping track (catalog/essential.v1.json keep)
def month_of(at): return time.strftime("%Y-%m", time.gmtime(at))


def look_back(rows, month=None, service=None):
    """The purchases of a month and a kind, newest first, and what they cost: only what arrived, each currency for itself."""
    got = sorted((x for x in rows if (month is None or month_of(x["at"]) == month) and (service is None or x["service"] == service)), key=lambda x: (-x["at"], x["id"])); sums = {}
    for x in got:
        if x["state"] == "delivered": sums[x["currency"]] = sums.get(x["currency"], 0) + x["total"]
    return {"ids": [x["id"] for x in got], "sums": [[c, sums[c]] for c in sorted(sums)]}


def by_month(rows, service, detail, month):
    """What one number or meter cost in each of the last months, ending with `month`, in the currency it was bought in most often."""
    y, m = (int(v) for v in month.split("-")); names = []
    for n in range(RULES["keep"]["months"]): k = y * 12 + m - 1 - n; names.append(f"{k // 12:04d}-{k % 12 + 1:02d}")
    own = [x for x in rows if x["state"] == "delivered" and x["service"] == service and x["detail"] == detail and month_of(x["at"]) in names]
    if not own: return None
    count = {}
    for x in own: count[x["currency"]] = count.get(x["currency"], 0) + 1
    cur = sorted(count, key=lambda c: (-count[c], c))[0]
    return {"currency": cur, "months": [[n, sum(x["total"] for x in own if x["currency"] == cur and month_of(x["at"]) == n)] for n in reversed(names)]}


def plans_end(rows, today):
    """Plans that end within the days before: the last day of the newest one for each number, soonest first."""
    last = {}
    for x in rows:
        if x["state"] != "delivered" or not x.get("days") or x.get("delivered_at") is None: continue
        k, end = (x["service"], x["detail"]), x["delivered_at"] // DAY + x["days"]
        if k not in last or end > last[k][0]: last[k] = (end, x["id"])
    return [{"id": i, "day": end} for end, i in sorted(last.values()) if 0 <= end - today <= RULES["keep"]["ends_before_days"]]


def remind_day(r):
    """The next day of a reminder of the person's own, or None once a single one is done."""
    if r["every"] == "once": return r["first"] if r["n"] == 0 else None
    return next_day(r["first"], r["every"], r["n"])
