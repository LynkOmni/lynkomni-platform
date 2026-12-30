"""Keeping track for LynkEssential (blueprint 85; catalog/essential.v1.json keep), on the rules of core/essential.py: looking back, what one
number cost, leaving a regular purchase out or changing it, reminders of a person's own, a bill paid elsewhere, a plan that ends, and bills
paid together. Only its own person sees any of it; no event carries a word, a number or an amount."""
import time

from contract.tools.validate_contract import uuid7
from core import essential as E


class EssentialKeep:
    def __init__(s, essential): s.k = essential; s.reminders, s.elsewhere = {}, {}          # reminder id -> reminder; person -> {(saved id, due day)}

    @staticmethod
    def _today(now): return int((time.time() if now is None else now) // E.DAY)

    def _rows(s, person): return [{k: b[k] for k in ("id", "service", "detail", "total", "currency", "at", "state", "delivered_at")} | {"days": b.get("days")} for b in s.k._own(person)]
    def look_back(s, person, month=None, service=None): return E.look_back(s._rows(person), month, service)

    def cost(s, person, saved, now=None):
        x = next(x for x in s.k.saved.get(person, []) if x["id"] == saved); return E.by_month(s._rows(person), x["service"], x["detail"], E.month_of(time.time() if now is None else now))

    def plans_end(s, person, now=None): return E.plans_end(s._rows(person), s._today(now))

    # ---- regular purchases
    def _regular(s, person, i):
        r = s.k.regular.get(i)
        if not r or r["person"] != person or not r["on"]: raise ValueError("unknown")
        return r

    def leave_out(s, person, i):
        """The next one is left out; the one after it stays as planned. Returns its day."""
        r = s._regular(person, i); r["n"] += 1; r["told"] = None; return E.next_day(r["first"], r["every"], r["n"])

    def change(s, person, i, every, most, now=None):
        """Another rhythm or another limit. The next planned day stays; the limit is never below what it costs today."""
        r = s._regular(person, i); q = r["q"]; new = s.k.quote(person, q["provider"], q["service"], q["country"], r["detail"], q["offer"], q["amount"], q["mine"], now)
        if every not in E.RULES["regular"]["every"] or not E.whole(most) or "refused" in new or most < new["total"]: raise ValueError("terms")
        r["first"], r["n"], r["every"], r["most"], r["told"] = E.next_day(r["first"], r["every"], r["n"]), 0, every, most, None

    # ---- reminders of the person's own
    def remind(s, person, name, every, first, now=None):
        name = str(name).strip()
        if not name or len(name) > E.RULES["keep"]["name"] or every not in ("once", *E.RULES["regular"]["every"]) or not E.whole(first) or first < s._today(now): raise ValueError("terms")
        if sum(1 for x in s.reminders.values() if x["person"] == person) >= E.RULES["keep"]["reminders"]: raise ValueError("full")
        i = uuid7(); s.reminders[i] = {"id": i, "person": person, "name": name, "every": every, "first": first, "n": 0}; return i

    def reminders_for(s, person, now=None):
        """Those whose day has come and are not done yet."""
        return [{"id": x["id"], "name": x["name"], "day": E.remind_day(x)} for x in s.reminders.values() if x["person"] == person and E.remind_day(x) is not None and E.remind_day(x) <= s._today(now)]

    def done(s, person, i, now=None):
        """Done for this time: the next one is after today, so days that were missed never come back one by one."""
        x = s.reminders[i]
        if x["person"] != person: raise ValueError("unknown")
        x["n"] += 1
        while x["every"] != "once" and E.remind_day(x) <= s._today(now): x["n"] += 1
        if E.remind_day(x) is None: del s.reminders[i]

    def forget(s, person, i):
        if s.reminders[i]["person"] != person: raise ValueError("unknown")
        del s.reminders[i]

    # ---- bills
    def paid_elsewhere(s, person, saved, day): s.elsewhere.setdefault(person, set()).add((saved, day))

    def pay_together(s, person, quotes, key, confirmed=(), now=None):
        """Several bills with one yes: each is its own payment and its own purchase, so one that fails gives back only its own money."""
        rows = [s.k.quotes.get(q) for q in quotes]
        if not rows or len(rows) > E.RULES["keep"]["pay_together"] or len(set(quotes)) != len(quotes) or any(not q or q["person"] != person for q in rows): return {"refused": "ask_again"}
        if len({q["currency"] for q in rows}) != 1: return {"refused": "currencies"}
        if len({(q["service"], q["detail"]) for q in rows}) != len(rows): return {"refused": "same_again"}
        return {"purchases": [s.k.buy(person, q["id"], f"{key}:{q['id']}", confirmed, now=now) for q in rows]}
