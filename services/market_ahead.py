"""Ordering ahead on LynkMarket, in the cloud (LynkMarket options, piece 6), on core/market_ahead.py. Nothing is paid before the item is
here; then it is kept for the person for some days, at the price they saw or a lower one."""
import time
import uuid

from core import market as M
from core import market_ahead as MA


def _now(n): return time.time() if n is None else n


class MarketAhead:
    def __init__(s, platform): s.p, s.all = platform, {}               # id -> {person, listing, merchant, qty_milli, price, at, state: waiting | here, until}

    @property
    def k(s): return s.p.market
    def _today(s, m, t): return s.p.market_wishes.clock(m, t)[0]
    def _moved(s, x, state, t): s.k._signal(x["merchant"], "PreOrderMoved", {"state": state, "pre_order": x["id"]}, t)

    # ---- the shop
    def set_day(s, m, listing, day, role="owner", now=None):
        """The first day an item is on sale; None or today: it is on sale now. Everybody waiting is told when the day moves."""
        if role not in ("owner", "manager"): raise ValueError("an owner or a manager says the day")
        t = _now(now); x = s.k.listings.get(listing)
        if not x or x["merchant"] != m: raise ValueError("unknown listing")
        today, waits = s._today(m, t), any(w["listing"] == listing and w["state"] == "waiting" for w in s.all.values())
        if day is not None and day != today and MA.day_problem(day, today, waits): raise ValueError("day")
        was = x.get("from_day"); x["from_day"] = None if day == today else day
        if waits and day is not None and day != was and day != today: s.k._signal(m, "PreOrderDayMoved", {"listing": listing, "day": day}, t)
        if x["from_day"] is None: s.serve(listing, t)

    def desk(s, m):
        """For the shop: how many of each item are ordered ahead, never by whom."""
        out = {}
        for w in s.all.values():
            if w["merchant"] == m: r = out.setdefault(w["listing"], {"listing": w["listing"], "day": s.k.listings[w["listing"]].get("from_day"), "people": 0, "qty_milli": 0}); r["people"] += 1; r["qty_milli"] += w["qty_milli"]
        return list(out.values())

    # ---- the buyer
    def order(s, person, listing, qty_milli, seen_price, now=None):
        """{id} or {refused}: not_ahead (it is on sale), price_changed, full."""
        t = _now(now); x = s.k.listings.get(listing)
        if not x or not M.shown(x) or x["merchant"] == person: raise ValueError("unknown listing")
        if not M.whole(qty_milli) or not 0 < qty_milli <= MA.A["most_each"] * 1000: raise ValueError("up to %d of one item" % MA.A["most_each"])
        if not MA.not_yet(x.get("from_day"), s._today(x["merchant"], t)): return {"refused": "not_ahead"}
        if x["price"] != seen_price: return {"refused": "price_changed", "price": x["price"], "currency": x["currency"]}
        have = next((w for w in s.all.values() if w["person"] == person and w["listing"] == listing), None)
        if have: have["qty_milli"], have["price"] = qty_milli, min(have["price"], seen_price); return {"id": have["id"]}                   # asked again: one order ahead, with the new number
        if sum(w["person"] == person for w in s.all.values()) >= MA.A["most_open"]: return {"refused": "full"}
        i = str(uuid.uuid4()); s.all[i] = {"id": i, "person": person, "listing": listing, "merchant": x["merchant"], "qty_milli": qty_milli, "price": seen_price, "at": t, "state": "waiting", "until": None}; s._moved(s.all[i], "waiting", t); return {"id": i}

    def let_go(s, person, i, now=None):
        x = s.all.get(i)
        if not x or x["person"] != person: raise ValueError("unknown order")
        t = _now(now); del s.all[i]; s._moved(x, "cancelled", t); s.serve(x["listing"], t)

    def mine(s, person):
        return [{"id": w["id"], "listing": w["listing"], "name": x["name"], "qty_milli": w["qty_milli"], "price": MA.price(w["price"], x["price"]), "currency": x["currency"], "day": x.get("from_day"), "state": w["state"], "until": w["until"]}
                for w in s.all.values() if w["person"] == person for x in [s.k.listings[w["listing"]]]]

    # ---- in an order
    def at(s, person, x, t):
        """The item as this person may order it now, or {why: not_yet, day}."""
        if MA.not_yet(x.get("from_day"), s._today(x["merchant"], t)): return {"why": "not_yet", "day": x["from_day"], "listing": x["id"]}
        w = s._here(person, x["id"], t); return {**x, "price": MA.price(w["price"], x["price"])} if w else x

    def _here(s, person, listing, t): return next((w for w in s.all.values() if w["listing"] == listing and w["person"] == person and w["state"] == "here" and t < w["until"]), None)
    def kept(s, person, listing, t):
        """How much of an item is kept for others now."""
        return sum(w["qty_milli"] for w in s.all.values() if w["listing"] == listing and w["state"] == "here" and t < w["until"] and w["person"] != person)

    def ordered(s, person, lines, t):
        for l in lines:
            w = s._here(person, l["listing"], t)
            if w: del s.all[w["id"]]; s._moved(w, "collected", t)

    # ---- the clock
    def serve(s, listing, t):
        x = s.k.listings[listing]; free = s.k._free(x, t); free = None if free is None else free - s.kept(None, listing, t)
        if MA.not_yet(x.get("from_day"), s._today(x["merchant"], t)) or not M.shown(x): return
        for i in MA.serve([w for w in s.all.values() if w["listing"] == listing and w["state"] == "waiting"], free): w = s.all[i]; w["state"], w["until"] = "here", t + MA.A["kept_days"] * M.DAY; s._moved(w, "arrived", t)

    def tick(s, t):
        for w in [w for w in s.all.values() if w["state"] == "here" and t >= w["until"]]: del s.all[w["id"]]; s._moved(w, "cancelled", t)
        for listing in {w["listing"] for w in s.all.values() if w["state"] == "waiting"}: s.serve(listing, t)

    def gone(s, person): s.all = {i: w for i, w in s.all.items() if w["person"] != person}
