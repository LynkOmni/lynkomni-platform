"""What a buyer adds to an order of LynkMarket and changing one, in the cloud (LynkMarket options, piece 5), on core/market_times.py.

- The shop says when it hands over, how many orders fit one time, when it is away, and what wrapping costs.
- A gift's words and a note are kept in the vault for this order only, seen by the buyer and the shop, and deleted after it ended.
- An order changes only until the shop accepts it. One paid online never becomes dearer; what is less is owed back at once."""
import json, time
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from contract.tools.validate_contract import uuid7
from core import market as M
from core import market_times as MI
from core import my_data as D
from merchant.automations import _tz

W = MI.W
OVER = ("payment_failed", "refused", "cancelled", "lapsed", "failed", "received")


def _now(n): return time.time() if n is None else n


class MarketWishes:
    def __init__(s, platform): s.p, s.shop = platform, {}              # merchant -> {times, away, wrap}

    @property
    def k(s): return s.p.market

    def _set(s, m, role, what, value, now):
        if role not in ("owner", "manager"): raise ValueError("an owner or a manager says when the shop is there")
        s.k._biz(m); s.shop.setdefault(m, {"times": None, "away": None, "wrap": None})[what] = value
        s.k._signal(m, "ShopTimesChanged", {"change": what, "on": value is not None, "role": role}, _now(now))

    def set_times(s, m, times, role="owner", now=None):
        if times is not None and (no := MI.times_problem(times)): raise ValueError(no)
        s._set(m, role, "times", times, now)

    def set_away(s, m, away, role="owner", now=None):
        if away is not None and (no := MI.away_problem(away, s.clock(m, _now(now))[0])): raise ValueError(no)
        s._set(m, role, "away", away, now)

    def set_wrap(s, m, price, role="owner", now=None):
        """What wrapping a gift costs, nothing for free, None: this shop does not wrap."""
        if price is not None and not M.whole(price): raise ValueError("a whole price")
        s._set(m, role, "wrap", price, now)

    def of(s, m): return s.shop.get(m) or {"times": None, "away": None, "wrap": None}

    def clock(s, m, t): return s.p.market_rules._clock(m, t)

    def _at(s, m, slot):
        """The moment a chosen time begins, in the shop's own clock."""
        return (datetime(1970, 1, 1, tzinfo=ZoneInfo(_tz(s.p.business, m))) + timedelta(days=slot[0], minutes=slot[1])).timestamp()

    def slots(s, m, now=None, but=None):
        day, minute = s.clock(m, _now(now)); x, taken = s.of(m), {}
        for i, o in s.k.orders.items():
            if o["merchant"] == m and o.get("slot") and o["step"] not in OVER and i != but: key = f"{o['slot'][0]}:{o['slot'][1]}"; taken[key] = taken.get(key, 0) + 1
        return MI.slots(x["times"], x["away"], day, minute, taken)

    def problem(s, m, slot, gift, note, t, but=None, there=None):
        """Why this order cannot go like this: {why: away, back_on}, {why: time} or {why: nobody_there} (there: when somebody is at the address); None when it can. Words that are too long are the page's fault."""
        if MI.words_problem(note, (gift or {}).get("words")): raise ValueError("too many words")
        if gift and gift.get("wrap") and s.of(m)["wrap"] is None: raise ValueError("this shop does not wrap")
        if slot is not None: return {"why": "time"} if list(slot) not in s.slots(m, t, but) else None if D.open_at(there, MI.weekday(slot[0]), slot[1], slot[2]) else {"why": "nobody_there"}
        back = MI.back_on(s.of(m)["away"], s.clock(m, t)[0]); return {"why": "away", "back_on": back} if back else None

    def wrap(s, m, gift): return s.of(m)["wrap"] or 0 if gift and gift.get("wrap") else 0

    def keep(s, o, slot, gift, note):
        """The words go to the vault; the order keeps only where they are."""
        if slot is not None: o["slot"] = list(slot)
        words = {k: v for k, v in (("note", str(note or "").strip()), ("gift", str((gift or {}).get("words") or "").strip())) if v}
        if gift: o["gift"] = {"wrap": bool(gift.get("wrap"))}
        if words: o["words"] = s.p.vault.put(o["buyer"], "order_words", json.dumps(words, ensure_ascii=False))

    def seen(s, o):
        """For the buyer and the shop alike."""
        words = json.loads(s.p.vault.get(o["words"]) or "{}") if o.get("words") else {}
        return {"slot": o.get("slot"), "gift": {**o["gift"], "words": words.get("gift", "")} if o.get("gift") else None, "note": words.get("note", ""), "wrap": o.get("wrap", 0)}

    def ready(s, o, ready_by): return max(ready_by, s._at(o["merchant"], o["slot"])) if o.get("slot") else ready_by

    def tick(s, now=None):
        t = _now(now)
        for o in s.k.orders.values():
            if o.get("words") and o["step"] in OVER:
                end = o.setdefault("words_until", t + W["delete_after_end_days"] * M.DAY)
                if t >= end: s.p.vault.db.execute("delete from pii_vault where ref=?", (o.pop("words"),)); s.p.vault.db.commit()

    # ---- changing an order
    def change(s, buyer, oid, items, way, seen_total, choice=None, metres=None, area=None, offers=(), address=None, slot=None, now=None):
        """Fewer or more of what is in the order, another way, place or time. `seen_total` is the amount on the buyer's screen. {order} or
        {refused}: not_now, dearer, price_changed, or why the shop cannot do it like this; then nothing changed."""
        k, t = s.k, _now(now); o = k._own(buyer, oid); m = o["merchant"]; k._at = t
        if o["step"] not in W["change_steps"]: return {"refused": "not_now"}
        if not {i["listing"] for i in items} <= {l["listing"] for l in o["lines"]}: raise ValueError("only what is in the order")
        no = s.problem(m, slot, None, None, t, but=oid, there=None if way != "delivery" else s.p.my_addresses.open_of(buyer, address) if address is not None else s.p.my_addresses.order_open(oid))
        if no and not (no["why"] == "away" and slot is None): return {"refused": no["why"]}
        if way == "delivery" and address is not None: metres = k.metres(buyer, m, address)
        gift = o.get("gift"); had, used, taken = list(o["holds"]), o["offers"], o["taken"]
        if taken: k._give_back(o)
        o["offers"] = {}                                                      # its own offers are free for the new count

        def restore(why):
            o["offers"] = used
            if taken:
                for rid in had: h = k._holds(m).holds[rid]; k._stock(k.listings[h["product"]], -h["qty_milli"])
                o["taken"] = True
            return why
        q = k.quote(m, items, way, choice, metres, area, offers, t, code=o.get("typed"), buyer=buyer, wrap=s.wrap(m, gift), reward=o.get("reward"), order=o["id"])
        if "why" in q: return restore({"refused": q["why"], **{a: b for a, b in q.items() if a != "why"}})
        sp = k.p.market_pay.again(o, q["total"]) if o["stored"] else {"parts": [], "rest": q["total"]}
        ans = MI.change_answer(o["step"], "online" if o["pay"] == "cards" else o["pay"], o["paid"], sp["rest"])
        if "why" in ans: return restore({"refused": ans["why"]})
        if q["total"] != seen_total: return restore({"refused": "price_changed", "total": q["total"], "currency": q["currency"]})
        if o["pay"] == "cash" and not q["cash"]: return restore({"refused": "cash_not_here"})
        o.update({"lines": q["lines"], "goods": q["goods"], "delivery": q["delivery"], "total": q["total"], "offers": q["offers"], "stored": sp["parts"], "rest": sp["rest"], "way": way, "choice": q["choice"], "holds": [], "taken": False, "slot": list(slot) if slot else None})
        k._hold(o, t); k._take(o)
        if way != "delivery": s.p.my_addresses.ended(oid, t)
        elif address is not None: s.p.my_addresses.lend(buyer, address, oid)
        if o["pay"] == "online": o["paid"] = sp["rest"]
        if ans["back"]: k._due(o, ans["back"], "changed", t)
        k._signal(m, "MarketOrderChanged", {"order_id": oid, "total": o["total"], "currency": o["currency"], "lines": len(o["lines"]), "back": ans["back"]}, t)
        return {"order": oid, "total": o["total"], "back": ans["back"]}
