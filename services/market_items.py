"""The shop's own items on LynkMarket, in the cloud (LynkMarket options, piece 9), on core/market_items.py. Every item goes through the one
way in (services/market.py put), so its rules, its price record and its brand checks are the same however it came."""
import time
import uuid

from core import market as M
from core import market_items as MI


class MarketItems:
    def __init__(s, platform): s.p, s.done = platform, {}              # change id -> {merchant, at, was: {listing: before}, now: {listing: after}}

    @property
    def k(s): return s.p.market

    def _may(s, m, role):
        if role not in ("owner", "manager", "stock_staff"): raise PermissionError("an owner, a manager or the person of the stock changes items")
        s.k._biz(m)

    def mine(s, m):
        """The shop's items, on sale or not, never one that was removed for a brand."""
        return [{k: x.get(k) for k in ("id", "name", "text", "category", "price", "currency", "live", "on_hand_milli", "unit", "ways", "code")} for x in s.k.listings.values() if x["merchant"] == m and not x.get("down")]

    def put_many(s, m, rows, role="owner", now=None):
        """[{listing} or {why: [...]}] for each row, in order; good rows are kept whatever the others are."""
        s._may(m, role)
        if len(rows) > MI.R["most_at_once"]: raise ValueError("up to %d rows at once" % MI.R["most_at_once"])
        out = []
        for x, why in zip(rows, MI.rows_problems(rows)):
            if why: out.append({"why": why}); continue
            try: out.append({"listing": s.k.put(m, x["name"], x["category"], x["price"], text=str(x.get("text") or "").strip(), ways=x.get("ways"), unit=x.get("unit"), on_hand_milli=x.get("on_hand_milli"), code=x.get("code") or None, listing=x.get("listing"), now=now)})
            except ValueError as no: out.append({"why": ["not_here"], "says": str(no)})                # its country, its licence, a brand
        return out

    def change(s, m, ids, c, role="owner", sure=False, now=None):
        """{rows: [{listing, was, now}], same: n}; made only when `sure`, and then with an `id` to undo it."""
        s._may(m, role); why = MI.change_problem(c)
        if why: raise ValueError(why)
        t, rows, same, L = time.time() if now is None else now, [], 0, s.k.listings
        for i in dict.fromkeys(ids):
            x = L.get(i)
            if not x or x["merchant"] != m or x.get("down"): raise ValueError("unknown listing")
            to = MI.changed(x, c)
            if to is None: same += 1; continue
            rows.append({"listing": i, "was": {k: x[k] for k in to}, "now": to})
        out = {"rows": rows, "same": same}
        if sure and rows:
            for r in rows: s._set(r["listing"], r["now"], t)
            out["id"] = str(uuid.uuid4()); s.done[out["id"]] = {"merchant": m, "at": t, "rows": rows}
        return out

    def _set(s, i, to, t):
        x = s.k.listings[i]
        if "price" in to:
            s.k.put(x["merchant"], x["name"], x["category"], to["price"], text=x["text"], ways=x["ways"], unit=x["unit"], on_hand_milli=x["on_hand_milli"], listing=i, product=x["product"], code=x["code"], now=t); s.k.listings[i]["live"] = x["live"]; return
        x.update(to)
        if "on_hand_milli" in to: x["in_stock"] = to["on_hand_milli"] is None or to["on_hand_milli"] > 0

    def undo(s, m, id_, role="owner", now=None):
        """How many items are as before; one that somebody changed since stays as it is now."""
        s._may(m, role); t = time.time() if now is None else now; d = s.done.get(id_)
        if not d or d["merchant"] != m or t > d["at"] + 60 * MI.R["undo_minutes"]: raise ValueError("too late to undo")
        del s.done[id_]; n = 0
        for r in d["rows"]:
            x = s.k.listings.get(r["listing"])
            if x and all(x[k] == v for k, v in r["now"].items()): s._set(r["listing"], r["was"], t); n += 1
        return n
