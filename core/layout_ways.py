"""If A Supplier Fails and Pay In Parts, each country in its own way (LL piece 6: F11, F12; owner locked 26 December 2026; earnings doc part 12): the reference of
ts/src/layoutways.ts (contract/vectors/layout-ways.v1.json, `python3 tools/layout_ways_vectors.py` after a change). A plan is a list of takes: the day, the amount, whether it
is taken online or in person, and until which day the licensed partner keeps it (0: it goes to the seller at once). The total is the same in every way, to the last unit: no
interest and no fee. A country nobody confirmed has the last way of each; it is never opened by guess."""
from core.books import round_div
from core.layout_money import LM

W = LM["ways"]
LAST = {"fails": {"way": "C", "keep_days": None}, "parts": {"way": "D", "most_parts": None, "most_days": None, "notice": None, "withdraw_days": None, "partner": None}, "confirmed": False}


class Bad(ValueError):
    """What does not fit; the message is a short reason."""


def _whole(n, a=0): return isinstance(n, int) and not isinstance(n, bool) and a <= n < 2 ** 53


def ok(x):
    """A setting that may be used: complete for its way. What is incomplete never opens anything."""
    f, p = x.get("fails") or {}, x.get("parts") or {}
    if f.get("way") not in W["fails"] or p.get("way") not in W["parts"]: return False
    if f["way"] == "B" and not _whole(f.get("keep_days"), 1): return False
    if p["way"] == "B" and not (_whole(p.get("most_parts"), 1) and _whole(p.get("most_days"), 1) and p.get("notice") and _whole(p.get("withdraw_days"))): return False
    return p["way"] != "C" or bool(p.get("partner"))


def setting(x):
    """The country's own way, or the last one of each while it is not confirmed or not complete."""
    return x if x and x.get("confirmed") is True and ok(x) else LAST


def stricter(a, b):
    """The buyer and the seller are in two countries: the stricter way of each."""
    a, b = setting(a), setting(b); f, g, p, q = a["fails"], b["fails"], a["parts"], b["parts"]; F, P = W["fails"].index, W["parts"].index
    few = lambda u, v: min(x for x in (u, v) if x is not None) if u is not None or v is not None else None  # noqa: E731
    out_f = dict(f if F(f["way"]) > F(g["way"]) else g) if f["way"] != g["way"] else {"way": f["way"], "keep_days": few(f["keep_days"], g["keep_days"])}
    if p["way"] != q["way"]: out_p = dict(p if P(p["way"]) > P(q["way"]) else q)
    elif p["way"] == "C" and p["partner"] != q["partner"]: out_p = dict(LAST["parts"])                      # one lender is not licensed in the other country
    else: out_p = {"way": p["way"], "most_parts": few(p["most_parts"], q["most_parts"]), "most_days": few(p["most_days"], q["most_days"]), "notice": p["notice"] if p["notice"] == q["notice"] else " / ".join(x for x in (p["notice"], q["notice"]) if x) or None, "withdraw_days": max((x for x in (p["withdraw_days"], q["withdraw_days"]) if x is not None), default=None), "partner": p["partner"]}
    return {"fails": out_f, "parts": out_p, "confirmed": a["confirmed"] and b["confirmed"]}


def _take(day, amount, how="online", keep=0): return {"day": day, "amount": amount, "how": how, "keep": keep}


def deposit(amount, limit_bp=None, bp=None): return min(amount, round_div(amount * min(bp or W["deposit_bp"], limit_bp if limit_bp is not None else 10000), 10000))


def _keep(s, take, day):
    """Until when the partner may keep a payment made on that day, so that a failed seller cannot have it: 0 when it may not."""
    f = s["fails"]
    if f["way"] == "A": return day
    return day if f["way"] == "B" and day - take <= f["keep_days"] else 0


def once(s, amount, today, day, limit_bp=None):
    """Paid in full. A: all now, kept until hand-over. B: a deposit now and the rest inside the days the partner may keep it. C: a small deposit now, the rest in person."""
    if not _whole(amount, 1) or not _whole(today) or not _whole(day) or day < today: raise Bad("number")
    s = setting(s); way = s["fails"]["way"]
    if way == "A": return [_take(today, amount, keep=day)]
    first = deposit(amount, limit_bp)
    if way == "B":
        near = max(today, day - s["fails"]["keep_days"])
        if near == today: return [_take(today, amount, keep=day)]
        return [x for x in (_take(today, first, keep=0), _take(near, amount - first, keep=day)) if x["amount"]]
    return [x for x in (_take(today, first), _take(day, amount - first, "person")) if x["amount"]]


def in_parts(s, amount, today, day, n, first_bp=None, limit_bp=None):
    """A deposit and n - 1 equal parts on fixed days before the event. None: this country's way has no parts online (C without its lender's offer), and D is a deposit now and the
    rest at the venue. The last part is never later than a week before, so that a missed one can still be put right."""
    if not _whole(amount, 1) or not _whole(n, 2) or not _whole(today) or not _whole(day) or day < today: raise Bad("number")
    s = setting(s); p = s["parts"]
    if p["way"] == "C": return None
    if p["way"] == "D": return [x for x in (_take(today, deposit(amount, limit_bp), keep=_keep(s, today, day)), _take(day, amount - deposit(amount, limit_bp), "person")) if x["amount"]]
    last = day - W["last_days_before"]; most = min(W["most_parts"], n)
    if p["way"] == "B": most = min(most, p["most_parts"]); last = min(last, today + p["most_days"])
    k = min(most, (last - today) // W["between_days"] + 1)
    if k < 2: return None
    first = deposit(amount, limit_bp, first_bp or W["first_bp"]); rest = amount - first; out = [_take(today, first, keep=_keep(s, today, day))]; had = 0
    for i in range(1, k):
        d = today + (last - today) * i // (k - 1); upto = round_div(rest * i, k - 1); out.append(_take(d, upto - had, keep=_keep(s, d, day))); had = upto
    return [x for x in out if x["amount"]]


def shares(share, plan):
    """LynkOmni's share comes out of each part in proportion, and adds up exactly."""
    total = sum(x["amount"] for x in plan); had = upto = 0; out = []
    for x in plan: upto += x["amount"]; n = round_div(share * upto, total); out.append(n - had); had = n
    return out


def safe(plan, taken):
    """If the seller fails after the first `taken` parts: what comes back from the partner, and what the seller itself owes. Said to the host before paying."""
    l = plan[:taken]; back = sum(x["amount"] for x in l if x["keep"]); return {"back": back, "owes": sum(x["amount"] for x in l) - back}


def missed(day, now):
    """A part that was not paid on its day: told at once, then three days, then the seller's own cancelling rule."""
    return "open" if now < day else "remind" if now < day + W["miss_days"] else "over"
