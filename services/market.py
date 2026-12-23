"""LynkMarket's orders in the cloud (MARKETPLACE UPDATE, blueprint 104, 104.7 and 104.8; section 7), on the rules of core/market.py.

- The cloud works every amount out again from the shop's own listings. When it is not the amount the buyer saw, the buyer is asked
  again and nothing is charged.
- An order is paid only on the provider's answer (`provider_answer`, the cloud's alone); a repeated answer changes nothing. While the
  provider decides, the stock is held (core/reservations.py).
- Paid and not handed over is always owed back in full, and a refund is returned only on the provider's answer.
- A pickup or a delivery is received only on the buyer's own hand-over code, kept only as a salted hash and never in an event.
- The tracking code (LOORD-) is given only here; a courier reports its steps into it and never brings its own.
- LynkOmni never holds the money. Its share is part of a matched delivery's fee and is 0 when that delivery did not arrive.
- No event carries a buyer, a contact or an address: only references."""
import secrets
import time

from contract.tools.validate_contract import uuid7
from core import market as M
from core import regions
from core.reservations import Reservations
from core.secrethash import code_hash, code_matches

O = M.ORDERS


def _now(n): return time.time() if n is None else n


class Market:
    def __init__(s, platform):
        s.p = platform
        s.shops, s.listings, s.orders, s.asked = {}, {}, {}, {}        # merchant -> settings; listing id -> listing; order id -> order; (buyer, key) -> order id
        s.pays, s.holds, s.lists, s.alerts = {}, {}, {}, {}
        s.p.c.store.observers.append(s._follow)

    def _follow(s, m, type_, payload, ts):
        """Goods the shop received reach its listings by themselves: a listing linked to a product counts them."""
        if type_ != "StockReceived": return
        for l in payload.get("lines") or []:
            for x in s.listings.values():
                if x["merchant"] == m and x.get("product") == l.get("product_id") and x["on_hand_milli"] is not None and M.whole(l.get("quantity_milli")): s._stock(x, l["quantity_milli"])

    # ---- the shop
    def _biz(s, m):
        r = s.p.business.db.execute("select country, currency from biz where lynkoid=?", (m,)).fetchone()
        if not r: raise ValueError("unknown business")
        return {"country": r[0], "currency": r[1]}

    def _signal(s, m, type_, payload, t): return s.p.cloud.signal(m, type_, payload, now=t)

    def set_shop(s, m, own=None, show_offers=False, pays_up_to=0):
        """How this shop delivers: its own fee, whether buyers see the signed-up options, and how much of their fee it pays."""
        s._biz(m)
        if own is not None and (own.get("rule") not in M.MARKET["delivery"]["rules"] or own.get("by") not in ("own_rider", "own_courier")): raise ValueError("unknown delivery rule")
        if not M.whole(pays_up_to): raise ValueError("an amount is whole minor units")
        s.shops[m] = {"own": own, "show_offers": bool(show_offers), "pays_up_to": pays_up_to}

    def put(s, m, name, category, price, text="", ways=None, unit=None, on_hand_milli=None, listing=None, product=None, now=None):
        """Lists an item, or changes one of the shop's own. `on_hand_milli` None: the shop does not count this item's stock."""
        cur = s._biz(m)["currency"]
        if category not in M.open_categories(): raise ValueError("this category is not open yet")
        if not str(name).strip() or not M.whole(price): raise ValueError("a listing has a name and a whole price")
        old = s.listings.get(listing) if listing else None
        if listing and (not old or old["merchant"] != m): raise ValueError("unknown listing")
        id_ = listing or s.p.ids.assign("LST", uuid7())
        x = {"id": id_, "merchant": m, "shop": m, "name": str(name).strip(), "text": text, "category": category, "price": price, "currency": cur, "live": True,
             "listed": old["listed"] if old else _now(now), "ways": ways, "unit": unit, "product": product, "on_hand_milli": on_hand_milli, "in_stock": on_hand_milli is None or on_hand_milli > 0}
        if not M.ways_of(x): raise ValueError("say how this item is received")
        s.listings[id_] = x
        return id_

    def take_down(s, m, listing):
        x = s.listings.get(listing)
        if not x or x["merchant"] != m: raise ValueError("unknown listing")
        x["live"] = False

    def _free(s, x, t):
        return None if x["on_hand_milli"] is None else s._holds(x["merchant"]).free(x["id"], x["on_hand_milli"], t)

    def _holds(s, m):
        if m not in s.holds: s.holds[m] = Reservations(lambda type_, payload: s._signal(m, type_, payload, s._at))
        return s.holds[m]

    def _stock(s, x, milli):
        if x["on_hand_milli"] is not None:
            x["on_hand_milli"] += milli; x["in_stock"] = x["on_hand_milli"] > 0

    # ---- what the buyer would pay
    def quote(s, m, items, way, choice=None, metres=None, area=None, offers=(), now=None):
        """The full amount now, or {why}: unknown_item, out_of_stock, other_way, no_delivery. items: [{listing, qty_milli}]."""
        t, lines = _now(now), []
        if not items or len(items) > O["most_lines"]: raise ValueError("an order has between 1 and %d lines" % O["most_lines"])
        if len({i["listing"] for i in items}) != len(items): raise ValueError("one line for each item")
        for i in items:
            x = s.listings.get(i["listing"])
            if not x or x["merchant"] != m or not M.shown(x): return {"why": "unknown_item", "listing": i["listing"]}
            if not M.whole(i["qty_milli"]) or not i["qty_milli"]: raise ValueError("a quantity is a positive whole number of thousandths")
            free = s._free(x, t)
            if free is not None and free < i["qty_milli"]: return {"why": "out_of_stock", "listing": x["id"], "left_milli": max(0, free)}
            lines.append((x, i["qty_milli"]))
        if way not in M.basket_ways([x for x, _ in lines])["ways"]: return {"why": "other_way"}
        picked = None
        if way == "delivery":
            goods = sum(M.half_up(x["price"] * q, 1000) for x, q in lines)
            d = M.delivery_choices(s.shops.get(m) or {}, goods, metres, area, offers, regions_share())
            picked = next((c for c in d["choices"] if c["id"] == choice), None) if choice else (d["choices"] or [None])[0]
            if not picked: return {"why": "no_delivery", "closed": d["closed"]}
        t_ = M.totals([{"price": x["price"], "qty_milli": q} for x, q in lines], way, picked)
        return {**t_, "currency": lines[0][0]["currency"], "choice": picked, "lines": [{"listing": x["id"], "name": x["name"], "price": x["price"], "qty_milli": q} for x, q in lines]}

    # ---- ordering
    def order(s, buyer, m, items, way, pay, seen_total, key, choice=None, metres=None, area=None, offers=(), now=None):
        """Places an order. `seen_total` is the amount on the buyer's screen: a different one now is never charged, it is shown again.
        `key` is the buyer's device's own key for this tap: the same tap twice is one order."""
        t = s._at = _now(now)
        if (buyer, key) in s.asked: return s.view(buyer, s.asked[(buyer, key)], t)
        if pay not in ("online", "cash"): raise ValueError("unknown way to pay")
        q = s.quote(m, items, way, choice, metres, area, offers, t)
        if "why" in q: return {"refused": q["why"], **{k: v for k, v in q.items() if k != "why"}}
        if q["total"] != seen_total: return {"refused": "price_changed", "total": q["total"], "currency": q["currency"]}
        if pay == "cash" and not q["cash"]: return {"refused": "cash_not_here"}                   # nobody is there to take it
        if pay == "online" and not regions.enabled(s._biz(m)["country"], "paylinks"): return {"refused": "coming_soon"}
        oid = uuid7()
        o = {"id": oid, "merchant": m, "buyer": buyer, "code": s.p.ids.assign("ORD", oid), "way": way, "pay": pay, "lines": q["lines"], "goods": q["goods"], "delivery": q["delivery"], "total": q["total"],
             "currency": q["currency"], "choice": q["choice"], "step": "waiting_payment" if pay == "online" else "placed", "at": t, "placed_at": None if pay == "online" else t, "paid": 0, "refund": "none",
             "holds": [], "taken": False, "why": None, "hand": None, "tries": 0, "share": 0}
        for n, l in enumerate(q["lines"]):
            x = s.listings[l["listing"]]
            if x["on_hand_milli"] is None: continue
            rid = f"{oid}:{n}"; s._holds(m).reserve(rid, x["id"], l["qty_milli"], oid, x["on_hand_milli"], t); o["holds"].append(rid)
        s.orders[oid], s.asked[(buyer, key)] = o, oid
        if pay == "online":
            pid = uuid7(); o["payment"] = pid; s.pays[pid] = {"order": oid, "kind": "pay", "state": "asked"}
            s._signal(m, "MarketPaymentAsked", {"order_id": oid, "payment_id": pid, "amount": o["total"], "currency": o["currency"]}, t)
        else:
            s._take(o); s._placed(o, t)
        return s.view(buyer, oid, t)

    def _placed(s, o, t):
        o["placed_at"] = t
        s._signal(o["merchant"], "MarketOrderPlaced", {"order_id": o["id"], "way": o["way"], "pay": o["pay"], "total": o["total"], "currency": o["currency"], "lines": len(o["lines"])}, t)

    def _take(s, o):
        """The order's stock leaves the shelf once: held stock becomes sold stock."""
        for rid in o["holds"]:
            h = s._holds(o["merchant"]).holds[rid]
            if h["state"] == "held": h["state"] = "committed"; s._signal(o["merchant"], "StockReservationCommitted", {"reservation_id": rid, "product_id": h["product"], "quantity_milli": h["qty_milli"]}, s._at)
            s._stock(s.listings[h["product"]], -h["qty_milli"])
        o["taken"] = True

    def _give_back(s, o):
        if o["taken"]:
            for rid in o["holds"]:
                h = s._holds(o["merchant"]).holds[rid]; s._stock(s.listings[h["product"]], h["qty_milli"])
            o["taken"] = False
        else:
            for rid in o["holds"]: s._holds(o["merchant"]).on_payment(rid, "failed", s._at)

    # ---- the provider's answers (the cloud alone)
    def provider_answer(s, payment_id, confirmed, reference=None, now=None):
        """A payment or a refund was answered. A repeated answer changes nothing. Money that arrives for an order that already ended, or
        whose stock is gone meanwhile, is never kept: it is owed back at once."""
        p = s.pays.get(payment_id)
        if p is None: raise ValueError("unknown payment")
        if p["state"] != "asked": return p["state"]
        t = s._at = _now(now); o = s.orders[p["order"]]; m = o["merchant"]
        p["state"] = "confirmed" if confirmed else "failed"
        if p["kind"] == "refund":
            o["refund"] = "returned" if confirmed else "due"              # a refund that failed is still owed
            s._signal(m, "MarketRefundAnswered", {"order_id": o["id"], "payment_id": payment_id, "returned": bool(confirmed)}, t)
            return p["state"]
        payload = {"payment_id": payment_id, "from_status": "pending_confirmation", "to_status": p["state"], "source": "provider_callback", "side": "external"}
        if reference: payload["provider_reference"] = reference
        s.p.cloud.event(m, "PaymentStatusChanged", payload, now=t)
        if not confirmed:
            if o["step"] == "waiting_payment": s._end(o, "payment_failed", None, t)
            return p["state"]
        o["paid"] = o["total"]
        if o["step"] != "waiting_payment": s._owe(o, t); return p["state"]                       # it ended while the provider decided
        s._holds(m).expire(t)
        if any(s._holds(m).holds[r]["state"] == "released" and s._free(s.listings[s._holds(m).holds[r]["product"]], t) < s._holds(m).holds[r]["qty_milli"] for r in o["holds"]):
            s._end(o, "lapsed", "out_of_stock", t); return p["state"]
        s._take(o); o["step"] = "placed"; s._placed(o, t)
        return p["state"]

    # ---- moving an order
    def _move(s, o, to, who, why, t):
        no = M.may_move(o["step"], to, who)
        if no: raise ValueError(no)
        if not O["steps"][to]["to"] and to != "received": s._end(o, to, why, t); return
        o["step"] = to
        s._signal(o["merchant"], "MarketOrderMoved", {"order_id": o["id"], "to": to}, t)

    def _end(s, o, to, why, t):
        s._give_back(o); o["step"], o["why"], o["hand"] = to, why, None
        s._signal(o["merchant"], "MarketOrderMoved", {"order_id": o["id"], "to": to, **({"reason": why} if why else {})}, t)
        s._owe(o, t)

    def _owe(s, o, t):
        due = M.owed_back(o["paid"], o["step"])
        if due and o["refund"] == "none":
            o["refund"] = "due"
            s._signal(o["merchant"], "MarketRefundDue", {"order_id": o["id"], "amount": due, "currency": o["currency"], "reason": o["step"]}, t)

    def _shops_order(s, m, oid):
        o = s.orders.get(oid)
        if not o or o["merchant"] != m: raise ValueError("unknown order")
        return o

    def shop_moves(s, m, oid, to, reason=None, now=None):
        """The shop accepts, refuses, makes ready, sends out or says it could not hand over. Refusing and failing need a reason."""
        t, o = _now(now), s._shops_order(m, oid); s._at = t
        if to in ("refused", "failed") and reason not in O["refuse_reasons" if to == "refused" else "fail_reasons"]: raise ValueError("choose a reason")
        if to == "on_the_way" and o["way"] != "delivery": raise ValueError("not_now")
        s._move(o, to, "shop", reason, t)
        return o["step"]

    def cancel(s, buyer, oid, now=None):
        o = s._own(buyer, oid); s._at = _now(now); s._move(o, "cancelled", "buyer", None, s._at)
        return s.view(buyer, oid, now)

    def tick(s, now=None):
        """The minute clock: a hold that ran out is freed, and an order the shop never answered ends and is owed back."""
        t = s._at = _now(now); out = []
        for m, h in s.holds.items(): h.expire(t)
        for o in s.orders.values():
            if o["step"] == "placed" and t >= o["placed_at"] + M.ANSWER_S: s._end(o, "lapsed", None, t); out.append(o["id"])
        return out

    # ---- handing over
    def hand_code(s, buyer, oid):
        """The buyer's own hand-over code, shown once the order is ready or on its way; asking again gives a new one and ends the old."""
        o = s._own(buyer, oid)
        if o["way"] == "online" or o["step"] not in ("ready", "on_the_way"): raise ValueError("not_now")
        code = "".join(secrets.choice("0123456789") for _ in range(O["code"]["digits"]))
        o["hand"], o["tries"] = code_hash(code), 0
        return code

    def hand_over(s, m, oid, code, now=None):
        """Received, only on the buyer's code. {ok} or {why}: no_code, wrong (with the tries left) or locked (the buyer asks for a new code)."""
        t, o = _now(now), s._shops_order(m, oid); s._at = t
        no = M.may_move(o["step"], "received", "cloud")
        if no: raise ValueError(no)
        if o["way"] == "delivery" and o["step"] != "on_the_way": raise ValueError("not_now")
        if not o["hand"]: return {"ok": False, "why": "no_code"}
        if o["tries"] >= O["code"]["most_tries"]: return {"ok": False, "why": "locked"}
        if not code_matches(str(code), o["hand"]):
            o["tries"] += 1
            return {"ok": False, "why": "wrong", "left": O["code"]["most_tries"] - o["tries"]}
        return s._received(o, t)

    def done_online(s, m, oid, now=None):
        """A service or a file given online has nobody to hand a code to: the shop says it is done, and the buyer can still report a problem."""
        t, o = _now(now), s._shops_order(m, oid); s._at = t
        if o["way"] != "online": raise ValueError("this order needs the buyer's code")
        no = M.may_move(o["step"], "received", "cloud")
        if no: raise ValueError(no)
        return s._received(o, t)

    def _received(s, o, t):
        o["step"], o["hand"] = "received", None
        c = o["choice"]
        if c and c["by"] == "matched": o["share"] = c["share"]             # earned only when the matched delivery arrived
        cash = o["total"] if o["pay"] == "cash" else 0
        s._signal(o["merchant"], "MarketOrderReceived", {"order_id": o["id"], "currency": o["currency"], "cash": cash, "cash_owed_to_shop": bool(cash and c and c["by"] == "matched"), "delivery_share": o["share"]}, t)
        return {"ok": True, "cash_taken": cash}

    # ---- giving money back
    def refund(s, m, oid, now=None):
        """Asks the provider to return what is owed; only its answer makes it returned."""
        o = s._shops_order(m, oid)
        if o["refund"] != "due": raise ValueError("nothing is owed")
        pid = uuid7(); s.pays[pid] = {"order": oid, "kind": "refund", "state": "asked"}; o["refund"] = "asked"
        s._signal(m, "MarketRefundAsked", {"order_id": oid, "payment_id": pid, "amount": M.owed_back(o["paid"], o["step"]), "currency": o["currency"]}, _now(now))
        return pid

    # ---- reading
    def _own(s, buyer, oid):
        o = s.orders.get(oid)
        if not o or o["buyer"] != buyer: raise ValueError("unknown order")
        return o

    def view(s, buyer, oid, now=None):
        """The buyer's own order: never the hand-over code, who brings it or anyone else's order."""
        o = s._own(buyer, oid)
        return {"order": oid, "code": o["code"] if o["placed_at"] else None, "payment": o.get("payment"), "step": o["step"], "shown": M.shown_state(o["step"]), "way": o["way"], "pay": o["pay"], "lines": [dict(x) for x in o["lines"]],
                "goods": o["goods"], "delivery": o["delivery"], "total": o["total"], "currency": o["currency"], "paid": o["paid"], "refund": o["refund"], "owed_back": M.owed_back(o["paid"], o["step"]) if o["refund"] in ("due", "asked") else 0,
                "why": o["why"], "may_cancel": M.may_move(o["step"], "cancelled", "buyer") is None}

    def shop_orders(s, m):
        return [{k: o[k] for k in ("id", "code", "step", "way", "pay", "total", "currency", "refund")} for o in s.orders.values() if o["merchant"] == m and o["placed_at"]]

    # ---- buying again, saved lists and messages the person asked for
    def buy_again(s, buyer, oid):
        """Today's price beside the price paid then, for every line; what can be bought again and what cannot, before anything is ordered."""
        o = s._own(buyer, oid)
        return [{"listing": l["listing"], "name": l["name"], "qty_milli": l["qty_milli"], "then": l["price"], **M.buy_again({"price": l["price"], "currency": o["currency"]}, s.listings.get(l["listing"]))} for l in o["lines"]]

    def _mine(s, buyer, lid):
        l = s.lists.get(lid)
        if not l or l["buyer"] != buyer: raise ValueError("unknown list")
        return l

    def new_list(s, buyer, name):
        name = str(name).strip()
        if not name or len(name) > M.MARKET["lists"]["longest_name"]: raise ValueError("a list needs a short name")
        if sum(1 for l in s.lists.values() if l["buyer"] == buyer) >= M.MARKET["lists"]["most"]: raise ValueError("full")
        lid = uuid7(); s.lists[lid] = {"buyer": buyer, "name": name, "items": [], "share": None}
        return lid

    def save(s, buyer, lid, listing, keep=True):
        l = s._mine(buyer, lid)
        if keep:
            if listing not in s.listings: raise ValueError("unknown listing")
            if listing not in l["items"]:
                if len(l["items"]) >= M.MARKET["lists"]["most_items"]: raise ValueError("full")
                l["items"].append(listing)
        elif listing in l["items"]: l["items"].remove(listing)
        return list(l["items"])

    def share_list(s, buyer, lid, on=True):
        """A link anyone with it can read (never change); its code is kept only as a digest, and switching it off ends it at once."""
        from core.secrethash import lookup_digest
        l = s._mine(buyer, lid)
        if not on: l["share"] = None; return None
        code = secrets.token_urlsafe(16); l["share"] = lookup_digest(code)
        return code

    def shared_list(s, code):
        """What a reader of the link sees: the list's name and its items still for sale. Never whose list it is."""
        from core.secrethash import lookup_digest
        d = lookup_digest(code or "")
        l = next((x for x in s.lists.values() if x["share"] == d), None)
        return None if l is None else {"name": l["name"], "items": [i for i in l["items"] if M.shown(s.listings[i])]}

    def alert(s, buyer, listing, kind, on=True, lang="en", now=None):
        """A price or back-in-stock message, only because the person asked for this item; off again in one tap."""
        x = s.listings.get(listing)
        if kind not in M.MARKET["alerts"]["kinds"] or not x: raise ValueError("unknown item or message")
        if not on: s.alerts.pop((buyer, listing, kind), None); return False
        if (buyer, listing, kind) not in s.alerts and sum(1 for k in s.alerts if k[0] == buyer) >= M.MARKET["alerts"]["most"]: raise ValueError("full")
        s.alerts[(buyer, listing, kind)] = {"kind": kind, "asked": _now(now), "price": x["price"], "currency": x["currency"], "told": None, "lang": lang}
        return True

    def alerts_due(s, m, kind, now=None):
        """One shop's messages of one kind that go out now, each once: marks them told, so a second run finds nothing."""
        t, out = _now(now), []
        for (buyer, listing, k), a in s.alerts.items():
            x = s.listings.get(listing)
            if k == kind and x and x["merchant"] == m and M.alert_due(a, x, t):
                a["told"] = x["price"]; out.append({"buyer": buyer, "listing": listing, "name": x["name"], "price": x["price"], "was": a["price"], "currency": x["currency"], "asked": int(a["asked"]), "lang": a["lang"]})
        return out


def regions_share():
    """LynkOmni's share of a matched delivery's fee, from billing alone."""
    from services.billing import SERVICE_FEES
    return SERVICE_FEES[M.MARKET["delivery"]["share_fee"]]
