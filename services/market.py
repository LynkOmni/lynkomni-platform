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
from core import my_data
from core import picture_look as PL
from core import market as M
from core import regions
from core.readable import item_id, item_part, readable
from core.reservations import Reservations
from core.saver_areas import MARKET_GOODS
from services.saver_joint import JointSale
from core.secrethash import code_hash, code_matches, lookup_digest

O = M.ORDERS


def _now(n): return time.time() if n is None else n


class Market:
    def __init__(s, platform):
        s.p = platform
        s.shops, s.listings, s.orders, s.asked = {}, {}, {}, {}        # merchant -> settings; listing id -> listing; order id -> order; (buyer, key) -> order id
        s.pays, s.holds, s.lists, s.alerts = {}, {}, {}, {}
        s.regular, s.closed = {}, set()                                   # closed: shops whose Storefront was deleted for good
        s.backs, s.problems, s.returns, s.reviews = {}, {}, {}, {}
        s.visits, s.words, s.today = {}, {}, {}                          # the shop's figures: (merchant, day, listing) -> visits; (merchant, day, digest) -> {n, word}; (day, digest) marks, deleted when their day ends
        s.p.c.store.observers.append(s._follow)

    def _follow(s, m, type_, payload, ts):
        """Goods the shop received reach its listings by themselves: a listing linked to a product counts them."""
        if type_ != "StockReceived": return
        for l in payload.get("lines") or []:
            for x in s.listings.values():
                if x["merchant"] == m and x.get("product") == l.get("product_id") and x["on_hand_milli"] is not None and M.whole(l.get("quantity_milli")): s._stock(x, l["quantity_milli"])

    # ---- the shop
    def _biz(s, m):
        r = s.p.business.db.execute("select country, currency, name from biz where lynkoid=?", (m,)).fetchone()
        if not r: raise ValueError("unknown business")
        return {"country": r[0], "currency": r[1], "name": r[2]}

    def shop_name(s, m): return s._biz(m)["name"]

    def _signal(s, m, type_, payload, t): return s.p.cloud.signal(m, type_, payload, now=t)

    def set_shop(s, m, own=None, show_offers=False, pays_up_to=0, returns=None, regular_off_bps=None, place=None):
        """How this shop delivers: its own fee, whether buyers see the signed-up options, and how much of their fee it pays."""
        s._biz(m)
        if own is not None and (own.get("rule") not in M.MARKET["delivery"]["rules"] or own.get("by") not in ("own_rider", "own_courier")): raise ValueError("unknown delivery rule")
        if not M.whole(pays_up_to): raise ValueError("an amount is whole minor units")
        if returns is not None and not M.return_rule_ok(returns): raise ValueError("a return rule has a number of days and who pays")
        if regular_off_bps is not None and (not M.whole(regular_off_bps) or regular_off_bps > M.REGULAR["most_off_bps"]): raise ValueError("a discount is between nothing and half the price")
        if place is not None and not my_data.pin_ok(place): raise ValueError("a place is two whole millionths of a degree")
        s.shops[m] = {"place": place, "regular_off_bps": regular_off_bps, "returns": returns, "own": own, "show_offers": bool(show_offers), "pays_up_to": pays_up_to}

    def close(s, m, now=None):
        """A deleted Storefront: nothing is on offer any more, and every regular order ends with its instruction."""
        t = _now(now); s.closed.add(m)
        for x in s.listings.values():
            if x["merchant"] == m: x["live"] = False
        for rid, r in s.regular.items():
            if r["merchant"] == m and r["state"] != "stopped": s.stop_regular(r["buyer"], rid, t)

    def put(s, m, name, category, price, text="", ways=None, unit=None, on_hand_milli=None, listing=None, product=None, code=None, now=None):
        """Lists an item, or changes one of the shop's own. `on_hand_milli` None: the shop does not count this item's stock; `code` is the
        number under the product's barcode."""
        if m in s.closed: raise ValueError("this Storefront was deleted")
        if code and not M.product_code(code): raise ValueError("this is not a product's barcode number: check each digit")
        cur = s._biz(m)["currency"]
        if category not in M.open_categories(): raise ValueError("this category is not open yet")
        if not str(name).strip() or not M.whole(price): raise ValueError("a listing has a name and a whole price")
        old = s.listings.get(listing) if listing else None
        if listing and (not old or old["merchant"] != m): raise ValueError("unknown listing")
        id_ = listing or s.p.ids.assign("LST", uuid7())
        x = {"id": id_, "merchant": m, "shop": m, "name": str(name).strip(), "text": text, "category": category, "price": price, "currency": cur, "live": True,
             "listed": old["listed"] if old else _now(now), "ways": ways, "unit": unit, "product": product, "code": M.product_code(code) if code else None, "slug": readable(name), "on_hand_milli": on_hand_milli, "in_stock": on_hand_milli is None or on_hand_milli > 0}
        if old:
            x.update({k: old[k] for k in ("stars_sum", "reviews") if k in old})          # a changed listing keeps what buyers said
            x["prices"] = old.get("prices", []) if old["price"] == price else (old.get("prices", []) + [[_now(now), old["price"]]])[-M.FIGURES["price_changes"]:]
        if not M.ways_of(x): raise ValueError("say how this item is received")
        s.listings[id_] = x
        return id_

    def address(s, listing):
        """An item's one address on shop.lynkomni.com: its shop, its category and its readable name with the id that decides."""
        x = s.listings[listing]; shop = s.p.business.db.execute("select username from biz where lynkoid=?", (x["merchant"],)).fetchone()[0]
        if not shop: raise ValueError("this shop has no handle yet")
        return f"/{shop}/{x['category'].replace('_', '-')}/{item_part(x['name'], x['id'])}"

    def at_address(s, path):
        """What an item's address opens: {listing}, {moved: today's address} when anything before the id is old or wrong, {gone} for an
        item no longer sold, or None when there never was one."""
        part = str(path).split("?")[0].split("#")[0].strip("/").split("/"); i = item_id(part[-1]) if len(part) == 3 else None; x = s.listings.get(i) if i else None
        if not x: return None
        if not M.shown(x): return {"gone": i}
        now = s.address(i)
        return {"listing": i} if now == "/" + "/".join(part) else {"moved": now}

    def with_picture(s, look=None, code=None):
        """Search with a picture: the device sends only the look or the number it read, never the picture, and nothing is kept. A number
        finds exactly that product; a look finds what is most like it (core/picture_look.py), from pictures already checked and shown."""
        if code:
            if not M.product_code(code): raise ValueError("this is not a product's barcode number")
            return {"same": M.find(list(s.listings.values()), code)["ids"], "alike": []}
        if not PL.valid(look): raise ValueError("this is not a picture's look")
        return {"same": [], "alike": PL.alike(look, [{**x, "looks": s._looks(x)} for x in s.listings.values() if x["live"]], M.shown)}

    def _looks(s, x):
        return [r["look"] for _, r in s.p.images.pics.items() if r["kind"] == "product_photo" and r["owner"] == x["merchant"] and r["state"] == "confirmed" and r.get("look") and r.get("for_id") in (x["id"], x["product"] or x["id"])]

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
    def quote(s, m, items, way, choice=None, metres=None, area=None, offers=(), now=None, _off=0, _joint=None):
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
        lines, saver, off = s._saved(m, lines, _off, t, _joint)
        if way not in M.basket_ways([x for x, _ in lines])["ways"]: return {"why": "other_way"}
        picked = None
        if way == "delivery":
            goods = sum(M.half_up(x["price"] * q, 1000) - f for (x, q), f in zip(lines, off))
            d = M.delivery_choices(s.shops.get(m) or {}, goods, metres, area, s.p.deliverers.offers(offers, now), regions_share())   # who is checked is said by the checks alone (services/deliverers.py), never by the caller
            picked = next((c for c in d["choices"] if c["id"] == choice), None) if choice else (d["choices"] or [None])[0]
            if not picked: return {"why": "no_delivery", "closed": d["closed"]}
        t_ = M.totals([{"price": x["price"], "qty_milli": q, "off": f} for (x, q), f in zip(lines, off)], way, picked)
        return {**t_, "currency": lines[0][0]["currency"], "choice": picked, "saver": {k: saver["q"][k] for k in ("count", "saved", "percent", "next")} if saver else None, "_saver": saver,
                "lines": [{"listing": x["id"], "name": x["name"], "category": x["category"], "price": x["price"], "qty_milli": q, **({"off": f} if f else {})} for (x, q), f in zip(lines, off)]}

    # ---- one basket with things of several shops (SAVER everywhere, part 5: offers shops make together)
    def together(s, shops, now=None, buyer=None):
        """Each shop's own full amount now, with the shops' joint offer where it gives the buyer more than each shop's own discount: {"shops": {shop:
        quote}, "saver": {count, saved, percent, offer} or None}. shops: {shop: {items, way, choice, metres, area, offers, address}}. Each shop is ordered,
        paid and delivered for itself; no shop sees what was bought elsewhere."""
        t = _now(now); shops = {m: {k: v for k, v in x.items() if k != "address"} | ({"metres": s.metres(buyer, m, x["address"])} if x.get("address") is not None and x["way"] == "delivery" else {}) for m, x in shops.items()}
        alone = {m: s.quote(m, now=t, **x) for m, x in shops.items()}
        if len(shops) < 2 or any("why" in q for q in alone.values()): return {"shops": alone, "saver": None}
        rows = {m: s._rows([(s.listings[i["listing"]], i["qty_milli"]) for i in x["items"]]) for m, x in shops.items()}; best = None
        for id_ in s.p.saver_joint.offers:
            if s.p.saver_joint.offers[id_]["rule"]["area"] != "market.basket": continue
            q = s.p.saver_joint.quote(id_, rows, s.p.saver_tool.day(next(iter(shops)), t))
            if q and q["pay"] < sum(alone[m]["goods"] for m in q["parts"]) and (best is None or q["saved"] > best["saved"]): best = q
        if not best: return {"shops": alone, "saver": None}
        out = {m: s.quote(m, now=t, _joint={**best, "sale": None}, **x) if m in best["parts"] else alone[m] for m, x in shops.items()}
        if any("why" in q for q in out.values()): return {"shops": alone, "saver": None}
        return {"shops": out, "saver": {k: best[k] for k in ("offer", "count", "saved", "percent")}, "_joint": best}

    def order_together(s, buyer, shops, pay, seen, key, now=None):
        """The yes to all of them at the amounts on the screen: {shop: order}, or what is refused before anything is ordered. The same tap twice is one."""
        t = _now(now); q = s.together(shops, t, buyer)
        if not all((buyer, f"{key}:{m}") in s.asked for m in shops):
            for m, x in q["shops"].items():
                if "why" in x: return {"refused": x["why"], "shop": m}
                if x["total"] != seen.get(m): return {"refused": "price_changed", "totals": {k: v["total"] for k, v in q["shops"].items()}}
                if pay == "cash" and not x["cash"]: return {"refused": "cash_not_here", "shop": m}
                if pay == "online" and not regions.enabled(s._biz(m)["country"], "paylinks"): return {"refused": "coming_soon", "shop": m}
        j = {**q["_joint"], "sale": f"{buyer}:{key}"} if q["saver"] else None
        return {"orders": {m: s.order(buyer, m, x["items"], x["way"], pay, seen[m], f"{key}:{m}", x.get("choice"), x.get("metres"), x.get("area"), x.get("offers", ()), t, _joint=j if j and m in j["parts"] else None, address=x.get("address")) for m, x in shops.items()}}

    def _desk(s, o):
        """Who works out what a return is worth: the shop's own rule, or the joint offer the order was part of."""
        j = o["saver"].get("joint"); return JointSale(s.p.saver_joint, j["offer"], j["sale"]) if j else s.p.saver_tool

    def _rows(s, lines): return [{"id": x["id"], "price": M.half_up(x["price"] * q, 1000), **({"goods": MARKET_GOODS[x["category"]]} if x["category"] in MARKET_GOODS else {})} for x, q in lines]

    def _saved(s, m, lines, _off, t, _joint=None):
        """LynkSaver on one shop's basket: (the lines at their price, the cloud's answer, what comes off each line). A regular order's own
        discount never adds up with it: the bigger one counts."""
        S, rows = s.p.saver_tool, s._rows(lines)
        if _joint:
            x = _joint["parts"][m]; return lines, {"q": {"rule": _joint["offer"], "count": _joint["count"], "pay": x["pay"], "saved": x["saved"], "percent": x["saved"] * 100 // x["normal"], "next": None}, "rows": rows, "joint": _joint}, [r["price"] - p for r, p in zip(rows, x["lines"])]
        q = S.quote(m, "market.basket", rows, S.day(m, t)); less = [({**x, "price": M.regular_price(x["price"], _off)}, n) for x, n in lines] if _off else lines
        plain = sum(M.half_up(x["price"] * n, 1000) for x, n in less)
        if q and q["rule"] and q["pay"] < plain: return lines, {"q": q, "rows": rows}, [r["price"] - p for r, p in zip(rows, q["lines"])]
        return less, None if not q or _off else {"q": {**q, "rule": None, "saved": 0, "percent": 0}, "rows": rows}, [0] * len(lines)

    def metres(s, person, m, address):
        """How far this person's address is from the shop; None when one of them has no pin."""
        return s.p.my_addresses.metres(person, address, (s.shops.get(m) or {}).get("place"))

    def where(s, oid, who):
        """The address of an order for this viewer now: the buyer always, whoever brings it only while carrying it, the shop never."""
        return s.p.my_addresses.for_order(oid, who, s.orders[oid]["step"])

    # ---- ordering
    def order(s, buyer, m, items, way, pay, seen_total, key, choice=None, metres=None, area=None, offers=(), now=None, _off=0, _regular=None, _joint=None, address=None):
        """Places an order. `seen_total` is the amount on the buyer's screen: a different one now is never charged, it is shown again.
        `key` is the buyer's device's own key for this tap: the same tap twice is one order."""
        t = s._at = _now(now)
        if (buyer, key) in s.asked: return s.view(buyer, s.asked[(buyer, key)], t)
        if pay not in ("online", "cash"): raise ValueError("unknown way to pay")
        if way == "delivery" and address is not None: metres = s.metres(buyer, m, address)      # worked out here from the two places, never taken from the page
        q = s.quote(m, items, way, choice, metres, area, offers, t, _off, _joint)
        if "why" in q: return {"refused": q["why"], **{k: v for k, v in q.items() if k != "why"}}
        if q["total"] != seen_total: return {"refused": "price_changed", "total": q["total"], "currency": q["currency"]}
        if pay == "cash" and not q["cash"]: return {"refused": "cash_not_here"}                   # nobody is there to take it
        if pay == "online" and not regions.enabled(s._biz(m)["country"], "paylinks"): return {"refused": "coming_soon"}
        oid = uuid7()
        o = {"id": oid, "merchant": m, "buyer": buyer, "code": s.p.ids.assign("ORD", oid), "way": way, "pay": pay, "lines": q["lines"], "goods": q["goods"], "delivery": q["delivery"], "total": q["total"],
             "currency": q["currency"], "choice": q["choice"], "step": "waiting_payment" if pay == "online" else "placed", "at": t, "placed_at": None if pay == "online" else t, "paid": 0, "refund": "none",
             "holds": [], "taken": False, "why": None, "hand": None, "tries": 0, "share": 0, "received_at": None, "back": 0, "given": {}, "saver": q["_saver"] if q["_saver"] and q["_saver"]["q"]["rule"] else None, "sent_back": [], "returns": (s.shops.get(m) or {}).get("returns")}
        for n, l in enumerate(q["lines"]):
            x = s.listings[l["listing"]]
            if x["on_hand_milli"] is None: continue
            rid = f"{oid}:{n}"; s._holds(m).reserve(rid, x["id"], l["qty_milli"], oid, x["on_hand_milli"], t); o["holds"].append(rid)
        s.orders[oid], s.asked[(buyer, key)] = o, oid
        if way == "delivery" and address is not None: s.p.my_addresses.lend(buyer, address, oid)      # the order's own copy: a later change never moves it
        if pay == "online":
            pid = uuid7(); o["payment"] = pid; s.pays[pid] = {"order": oid, "kind": "pay", "state": "asked"}
            s._signal(m, "MarketPaymentAsked", {"state": "waiting_payment", "order_id": oid, "payment_id": pid, "amount": o["total"], "currency": o["currency"], **({"regular_id": _regular} if _regular else {})}, t)
        else:
            s._take(o); s._placed(o, t)
        return s.view(buyer, oid, t)

    def _placed(s, o, t):
        o["placed_at"] = t
        if o["saver"] and o["saver"].get("joint"):
            j, m = o["saver"]["joint"], o["merchant"]; s.p.saver_joint.sold(j["sale"], {m: o["saver"]["rows"]}, {**j, "parts": {m: j["parts"][m]}}, s.p.saver_tool.day(m, t), o["pay"] == "cash", t)
        elif o["saver"]: s.p.saver_tool.sold(o["merchant"], o["id"], "market.basket", o["saver"]["rows"], o["saver"]["q"], s.p.saver_tool.day(o["merchant"], t), o["pay"] == "cash", t)
        s._signal(o["merchant"], "MarketOrderPlaced", {"state": "placed", "order_id": o["id"], "way": o["way"], "pay": o["pay"], "total": o["total"], "currency": o["currency"], "lines": len(o["lines"])}, t)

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
        t = s._at = _now(now); p["state"] = "confirmed" if confirmed else "failed"
        if p["kind"] == "instruction":                                          # the partner accepted the buyer's own instruction, or not
            r = s.regular[p["regular"]]
            if r["state"] == "waiting": s._regular_to(p["regular"], "on" if confirmed else "stopped", t)
            return p["state"]
        o = s.orders[p["order"]]; m = o["merchant"]
        if p["kind"] == "back":
            s.backs[p["back"]]["state"] = "returned" if confirmed else "due"
            s._signal(m, "MarketRefundAnswered", {"state": "returned" if confirmed else "requested", "refund_id": p["back"], "order_id": o["id"], "payment_id": payment_id, "returned": bool(confirmed)}, t)
            return p["state"]
        if p["kind"] == "refund":
            o["refund"] = "returned" if confirmed else "due"              # a refund that failed is still owed
            s._signal(m, "MarketRefundAnswered", {"state": "returned" if confirmed else "requested", "refund_id": o["refund_id"], "order_id": o["id"], "payment_id": payment_id, "returned": bool(confirmed)}, t)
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
        s._signal(o["merchant"], "MarketOrderMoved", {"state": "prepared" if to == "ready" and o["way"] == "delivery" else to, "order_id": o["id"], "to": to}, t)

    def _end(s, o, to, why, t):
        s._give_back(o); o["step"], o["why"], o["hand"] = to, why, None; s.p.my_addresses.ended(o["id"], t)
        if o["saver"] and o["placed_at"]: s._desk(o).give_back(o["merchant"], o["id"], [], t)          # nothing was sold: LynkOmni keeps no share
        s._signal(o["merchant"], "MarketOrderMoved", {"state": "cancelled" if to == "lapsed" else "failed" if to == "payment_failed" else to, "order_id": o["id"], "to": to, **({"reason": why} if why else {})}, t)
        s._owe(o, t)

    def _owe(s, o, t):
        due = M.owed_back(o["paid"], o["step"])
        if due and o["refund"] == "none":
            o["refund"], o["refund_id"] = "due", uuid7()
            s._signal(o["merchant"], "MarketRefundDue", {"state": "requested", "refund_id": o["refund_id"], "order_id": o["id"], "amount": due, "currency": o["currency"], "reason": o["step"]}, t)

    def _shops_order(s, m, oid):
        o = s.orders.get(oid)
        if not o or o["merchant"] != m: raise ValueError("unknown order")
        return o

    def shop_moves(s, m, oid, to, reason=None, now=None):
        """The shop accepts, refuses, makes ready, sends out or says it could not hand over. Refusing and failing need a reason."""
        t, o = _now(now), s._shops_order(m, oid); s._at = t
        if to in ("refused", "failed") and reason not in O["refuse_reasons" if to == "refused" else "fail_reasons"]: raise ValueError("choose a reason")
        if to == "on_the_way" and o["way"] != "delivery": raise ValueError("not_now")
        if to == "on_the_way" and (o["choice"] or {}).get("by") == "matched" and not s.p.deliverers.may_deliver(o["choice"]["id"], t): raise ValueError("deliverer_not_checked")   # a check may have ended since the order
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
        s._forget(t); s.p.my_addresses.tick(t)
        for i, p in s.problems.items():
            if p["step"] == "open" and M.overdue(p["at"], t): s._problem_to(i, "with_support", "cloud", t)      # the shop did not answer in time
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
        o["step"], o["hand"], o["received_at"] = "received", None, t; s.p.my_addresses.ended(o["id"], t)
        c = o["choice"]
        if c and c["by"] == "matched": o["share"] = c["share"]             # earned only when the matched delivery arrived
        cash = o["total"] if o["pay"] == "cash" else 0
        s._signal(o["merchant"], "MarketOrderReceived", {"state": "received", "order_id": o["id"], "currency": o["currency"], "cash": cash, "cash_owed_to_shop": bool(cash and c and c["by"] == "matched"), "delivery_share": o["share"]}, t)
        return {"ok": True, "cash_taken": cash}

    # ---- giving money back
    def refund(s, m, oid, now=None):
        """Asks the provider to return what is owed; only its answer makes it returned."""
        o = s._shops_order(m, oid)
        if o["refund"] != "due": raise ValueError("nothing is owed")
        pid = uuid7(); s.pays[pid] = {"order": oid, "kind": "refund", "state": "asked"}; o["refund"] = "asked"
        s._signal(m, "MarketRefundAsked", {"state": "sent", "refund_id": o["refund_id"], "order_id": oid, "payment_id": pid, "amount": M.owed_back(o["paid"], o["step"]), "currency": o["currency"]}, _now(now))
        return pid

    def _give(s, o, amount, why, t, picked):
        """Money owed back on an order the buyer received: through the provider when it was paid that way, by hand when it was cash."""
        if not amount: return None
        o["back"] += amount; o["given"] = M.spread_back(o["lines"], picked, amount, o["given"]); bid = uuid7(); by_hand = o["pay"] == "cash"
        everything = o["back"] == o["total"]
        if o["saver"]: s._kept(o, t)
        if everything: o["share"] = 0                                            # LynkOmni keeps nothing of a delivery that was given back
        s.backs[bid] = {"order": o["id"], "amount": amount, "state": "due", "by_hand": by_hand}
        s._signal(o["merchant"], "MarketBackDue", {"state": "requested", "refund_id": bid, "order_id": o["id"], "back_id": bid, "amount": amount, "currency": o["currency"], "why": why, "by_hand": by_hand, "delivery_share": o["share"]}, t)
        return bid

    def _kept(s, o, t):
        """LynkOmni's share goes back in step: only what the buyer still has, and has not been paid back for, counts."""
        gone = set(o["sent_back"]) | {l["listing"] for l in o["lines"] if o["given"].get(l["listing"], 0) >= M.line_value(l)} if o["back"] < o["total"] else {l["listing"] for l in o["lines"]}
        kept = [r for r in o["saver"]["rows"] if r["id"] not in gone]
        if len(kept) < len(s._desk(o).lines(o["merchant"], o["id"])): s._desk(o).give_back(o["merchant"], o["id"], kept, t)

    def give_back(s, m, bid, now=None):
        """Asks the provider to return it. Cash is handed over by the shop and counts only when the buyer says so (`got_back`)."""
        b = s.backs.get(bid); o = s._shops_order(m, b["order"]) if b else None
        if not b or b["state"] != "due": raise ValueError("nothing is owed")
        if b["by_hand"]: raise ValueError("cash goes back by hand")
        pid = uuid7(); s.pays[pid] = {"order": o["id"], "kind": "back", "back": bid, "state": "asked"}; b["state"] = "asked"
        s._signal(m, "MarketRefundAsked", {"state": "sent", "refund_id": bid, "order_id": o["id"], "payment_id": pid, "amount": b["amount"], "currency": o["currency"]}, _now(now))
        return pid

    def got_back(s, buyer, bid, now=None):
        b = s.backs.get(bid); o = s._own(buyer, b["order"]) if b else None
        if not b or not b["by_hand"] or b["state"] != "due": raise ValueError("nothing is owed by hand")
        b["state"] = "returned"; s._signal(o["merchant"], "MarketCashBackConfirmed", {"state": "returned", "refund_id": bid, "order_id": o["id"], "back_id": bid}, _now(now))

    # ---- a problem with an order
    def _lines(s, o, picked):
        ids = {l["listing"] for l in o["lines"]}
        if not picked or not set(picked) <= ids: raise ValueError("choose items of this order")
        return set(picked)

    def report(s, buyer, oid, kind, picked, want, text="", now=None):
        """The buyer says what went wrong. One open problem for each order; the words stay with the problem and are never in an event."""
        t, o = _now(now), s._own(buyer, oid); s._at = t
        if kind not in M.problem_kinds(o["step"], o["received_at"] or o["placed_at"] or t, t): raise ValueError("not_now")
        if want not in M.PROBLEMS["wants"] or len(text) > M.PROBLEMS["longest_text"]: raise ValueError("say what you would like, in fewer words")
        if any(p["order"] == oid and p["step"] != "settled" for p in s.problems.values()): raise ValueError("this order already has an open problem")
        ids = {l["listing"] for l in o["lines"]} if kind == "not_arrived" else s._lines(o, picked)
        pid = uuid7(); s.problems[pid] = {"order": oid, "buyer": buyer, "merchant": o["merchant"], "kind": kind, "picked": ids, "want": want, "text": text, "step": "open", "at": t, "offer": None, "outcome": None}
        s._signal(o["merchant"], "MarketProblemReported", {"state": "open", "problem_id": pid, "order_id": oid, "kind": kind, "want": want}, t)
        return pid

    def _problem_to(s, pid, to, by, t, outcome=None, amount=0):
        p = s.problems[pid]
        if to not in M.PROBLEMS["steps"][p["step"]]: raise ValueError("not_now")
        p["step"] = to
        s._signal(p["merchant"], "MarketProblemMoved", {"state": to, "problem_id": pid, "order_id": p["order"], "to": to, "by": by, **({"outcome": outcome} if outcome else {})}, t)
        if to != "settled": return None
        p["outcome"] = outcome; o = s.orders[p["order"]]
        if outcome != "refund": return None
        if o["step"] != "received": s._end(o, "failed", "not_arrived", t); return None     # not handed over: everything paid is owed back
        return s._give(o, amount, "problem", t, p["picked"])

    def most_back(s, pid):
        p = s.problems[pid]; o = s.orders[p["order"]]
        return M.most_back(o["lines"], o["delivery"], o["back"], p["picked"], o["given"])

    def _amount(s, pid, outcome, amount):
        if outcome not in M.PROBLEMS["outcomes"]: raise ValueError("unknown outcome")
        if outcome != "refund": return 0
        most = s.most_back(pid)
        if s.problems[pid]["kind"] == "not_arrived": return most
        if not M.whole(amount) or not 0 < amount <= most: raise ValueError("an amount up to %d" % most)
        return amount

    def offer(s, m, pid, outcome, amount=None, now=None):
        """The shop's answer. What the buyer asked for in full settles it at once; anything less waits for the buyer's yes."""
        p, t = s.problems.get(pid), _now(now); s._at = t
        if not p or p["merchant"] != m: raise ValueError("unknown problem")
        if p["step"] != "open": raise ValueError("not_now")
        a = s._amount(pid, outcome, amount); p["offer"] = {"outcome": outcome, "amount": a}
        s._problem_to(pid, "offered", "shop", t)
        if outcome == p["want"] and (outcome != "refund" or a == s.most_back(pid)): s._problem_to(pid, "settled", "shop", t, outcome, a)
        return p["step"]

    def answer_offer(s, buyer, pid, yes, now=None):
        p, t = s.problems.get(pid), _now(now); s._at = t
        if not p or p["buyer"] != buyer: raise ValueError("unknown problem")
        if p["step"] != "offered": raise ValueError("not_now")
        if yes: s._problem_to(pid, "settled", "buyer", t, p["offer"]["outcome"], p["offer"]["amount"])
        else: s._problem_to(pid, "with_support", "buyer", t)
        return p["step"]

    def decide(s, staff, pid, outcome, amount=None, reason="", now=None):
        """A person at LynkOmni decides, with a reason both sides can read; never the buyer or the shop."""
        p, t = s.problems.get(pid), _now(now); s._at = t
        if not p or p["step"] != "with_support": raise ValueError("not_now")
        if staff in (p["buyer"], p["merchant"]) or not str(reason).strip(): raise ValueError("someone else decides, with a reason")
        a = s._amount(pid, outcome, amount); p["reason"] = str(reason).strip()
        s._problem_to(pid, "settled", "support", t, outcome, a)
        return p["step"]

    # ---- sending an item back, by the shop's rule on the day it was bought
    def ask_return(s, buyer, oid, listing, now=None):
        t, o = _now(now), s._own(buyer, oid); line = next((l for l in o["lines"] if l["listing"] == listing), None)
        if o["step"] != "received" or not line: raise ValueError("not_now")
        no = M.may_return(o["returns"], line["category"], o["received_at"], t)
        if no: raise ValueError(no)
        if any(r["order"] == oid and r["listing"] == listing and r["step"] not in ("refused", "cancelled") for r in s.returns.values()): raise ValueError("this item already has a return")
        rid = uuid7(); s.returns[rid] = {"order": oid, "buyer": buyer, "merchant": o["merchant"], "listing": listing, "step": "asked", "who_pays": o["returns"]["who_pays"], "why": None}
        s._signal(o["merchant"], "MarketReturnMoved", {"state": "asked", "return_id": rid, "order_id": oid, "to": "asked"}, t)
        return rid

    def move_return(s, who, rid, to, reason=None, now=None):
        """The shop accepts, refuses with a reason or has the item back (its price is then owed back at once); the buyer may cancel."""
        r, t = s.returns.get(rid), _now(now)
        side = "shop" if r and r["merchant"] == who else "buyer" if r and r["buyer"] == who else None
        if not side: raise ValueError("unknown return")
        if to not in M.RETURNS["by"][side] or to not in M.RETURNS["steps"][r["step"]]: raise ValueError("not_now")
        if to == "refused" and reason not in M.RETURNS["refuse_reasons"]: raise ValueError("choose a reason")
        r["step"], r["why"] = to, reason; o = s.orders[r["order"]]
        s._signal(r["merchant"], "MarketReturnMoved", {"state": to, "return_id": rid, "order_id": r["order"], "to": to, **({"reason": reason} if reason else {})}, t)
        if to != "back": return None
        line = next(l for l in o["lines"] if l["listing"] == r["listing"]); s._stock(s.listings[r["listing"]], line["qty_milli"])
        worth = M.line_value(line)
        if o["saver"]:                                                               # with LynkSaver: what was paid, less the price of what is kept
            left = [x for x in o["saver"]["rows"] if x["id"] not in o["sent_back"]]; o["sent_back"].append(r["listing"]); S = s._desk(o)
            worth = S.price_of(o["merchant"], o["id"], left) - S.price_of(o["merchant"], o["id"], [x for x in left if x["id"] != r["listing"]])
        return s._give(o, max(0, min(worth - o["given"].get(r["listing"], 0), o["total"] - o["back"])), "return", t, {r["listing"]})      # the item's price, less what already went back for it; the delivery was done

    # ---- reviews, only from people who received the item
    def review(s, buyer, oid, listing, stars, text="", now=None, show_name=False, lang=None):
        """One review for each item received. Nobody sees who wrote it unless the writer chooses to show the name others know them by."""
        t, o = _now(now), s._own(buyer, oid); text = str(text).strip()
        if buyer == o["merchant"] or not any(l["listing"] == listing for l in o["lines"]) or not M.may_review(o["step"], o["received_at"], t): raise ValueError("not_now")
        no = M.review_problem(stars, text)
        if no: raise ValueError(no)
        if any(r["order"] == oid and r["listing"] == listing for r in s.reviews.values()): raise ValueError("one review for each order")
        i = uuid7(); rid = s.p.ids.assign("REV", i)
        s.reviews[rid] = {"order": oid, "listing": listing, "merchant": o["merchant"], "stars": stars, "text": text, "at": t, "answer": None, "removed": None, "named": bool(show_name), **({"lang": lang} if lang else {})}
        s._count(listing, stars, 1); s._signal(o["merchant"], "MarketReviewPublished", {"review_id": rid, "listing": listing, "stars": stars}, t)
        return rid

    def _count(s, listing, stars, n):
        x = s.listings[listing]; x["stars_sum"], x["reviews"] = x.get("stars_sum", 0) + n * stars, x.get("reviews", 0) + n

    def stars_of(s, m):
        """(reviews, all stars given) of a shop's own listings, for LynkMap: never who wrote them."""
        own = [x for x in s.listings.values() if x["merchant"] == m]
        return sum(x.get("reviews", 0) for x in own), sum(x.get("stars_sum", 0) for x in own)

    def name_review(s, buyer, rid, show, now=None):
        """The writer shows or hides their name on it, at any time."""
        r = s.reviews.get(rid)
        if not r or r["removed"] or s.orders[r["order"]]["buyer"] != buyer: raise ValueError("not_now")
        r["named"] = bool(show)

    def answer_review(s, m, rid, text, now=None):
        r = s.reviews.get(rid); text = str(text).strip()
        if not r or r["merchant"] != m or r["removed"] or r["answer"]: raise ValueError("not_now")
        if not text or M.review_problem(1, text): raise ValueError(M.review_problem(1, text) or "empty")
        r["answer"] = text; s._signal(m, "MarketReviewAnswered", {"review_id": rid, "listing": r["listing"]}, _now(now))

    def remove_review(s, staff, rid, reason, now=None):
        """Only a person at LynkOmni, only for a stated reason; the shop can never do it."""
        r = s.reviews.get(rid)
        if not r or r["removed"] or staff == r["merchant"] or reason not in M.REVIEWS["remove_reasons"]: raise ValueError("not_now")
        r["removed"] = reason; s._count(r["listing"], r["stars"], -1)
        for pid in s._review_pics(rid): s.p.images.remove(s.orders[r["order"]]["buyer"], pid)
        s._signal(r["merchant"], "MarketReviewRemoved", {"review_id": rid, "listing": r["listing"], "reason": reason}, _now(now))

    # pictures in a review: the buyer's own, checked and cleaned like every picture; nothing shows before the scan is clean
    def _review_pics(s, rid):
        return [k for k, x in s.p.images.pics.items() if x["kind"] == M.REVIEWS["pictures"]["kind"] and x.get("for_id") == rid and not x.get("removed")]

    def _shown_pics(s, rid): return s.p.images.shown(s.orders[s.reviews[rid]["order"]]["buyer"], M.REVIEWS["pictures"]["kind"], rid)

    def add_review_picture(s, buyer, rid, data, ask_for_check=False, now=None):
        """One picture of the item, by the person who wrote the review, while they may still review it."""
        t, r = _now(now), s.reviews.get(rid); o = s.orders.get(r["order"]) if r else None
        if not r or r["removed"] or o["buyer"] != buyer or not M.may_review(o["step"], o["received_at"], t): raise ValueError("not_now")
        x = s.p.images.add(buyer, M.REVIEWS["pictures"]["kind"], data, for_id=rid, ask_for_check=ask_for_check)
        s._signal(r["merchant"], "MarketReviewPictureAdded", {"review_id": rid, "picture_id": x["picture_id"], "result": "shown" if x["state"] == "confirmed" else "held"}, t)
        return x

    def remove_review_picture(s, buyer, rid, pid, now=None):
        r = s.reviews.get(rid)
        if not r or s.orders[r["order"]]["buyer"] != buyer or pid not in s._review_pics(rid): raise ValueError("not_now")
        s.p.images.remove(buyer, pid); s._signal(r["merchant"], "MarketReviewPictureRemoved", {"review_id": rid, "picture_id": pid}, _now(now))

    def report_review_picture(s, rid, pid, reason, now=None):
        """Anyone who sees it; whoever reports never sees it again, and a person at LynkOmni looks. Nobody is told who reported it."""
        r = s.reviews.get(rid)
        if not r or r["removed"] or pid not in s._shown_pics(rid): raise ValueError("not_now")
        if reason not in M.REVIEWS["pictures"]["report_reasons"]: raise ValueError("unknown reason")
        x = s.p.images.report(pid, reason); s._signal(r["merchant"], "MarketReviewPictureReported", {"review_id": rid, "picture_id": pid, "reason": reason}, _now(now)); return x

    def report_review(s, rid, reason, who, now=None):
        """Anyone who reads it, once for each person; a person at LynkOmni looks (remove_review), and nobody is told who reported it. It stays where it is until then."""
        r = s.reviews.get(rid)
        if not r or r["removed"]: raise ValueError("not_now")
        if reason not in M.REVIEWS["remove_reasons"]: raise ValueError("unknown reason")
        k = lookup_digest(f"{rid}|{who}"); told = r.get("reported") or {}
        if k in told: return False
        r["reported"] = {**told, k: reason}; s._signal(r["merchant"], "MarketReviewReported", {"review_id": rid, "reason": reason}, _now(now)); return True

    def reported_reviews(s):
        """For LynkOmni's own people, the most reported first: which review, how many people and why, never who."""
        out = [{"id": k, "listing": r["listing"], "stars": r["stars"], "text": r["text"], "people": len(r["reported"]), "why": {w: list(r["reported"].values()).count(w) for w in M.REVIEWS["remove_reasons"] if w in r["reported"].values()}} for k, r in s.reviews.items() if r.get("reported") and not r["removed"]]
        return sorted(out, key=lambda x: (-x["people"], x["id"]))

    def reviews_of_shop(s, m, most=50):
        """What people wrote about any of a shop's items, newest first, for its card on LynkMap."""
        return sorted((r for l, x in s.listings.items() if x["merchant"] == m for r in s.reviews_of(l)), key=lambda r: -r["at"])[:most]

    def _by(s, r):
        who = s.p.account.shown_as(s.orders[r["order"]]["buyer"]) if r.get("named") else None; return {"by": who} if who else {}

    def reviews_of(s, listing):
        """What everyone sees, newest first: never which order it was, and who wrote it only when the writer chose to show their name
        (read from their account each time, so a changed name, or a closed account, shows here too)."""
        return [{"id": k,  "stars": r["stars"], "text": r["text"], "at": r["at"], "answer": r["answer"], "pictures": s._shown_pics(k), **({"lang": r["lang"]} if r.get("lang") else {}), **s._by(r)} for k, r in sorted(s.reviews.items(), key=lambda x: -x[1]["at"]) if r["listing"] == listing and not r["removed"]]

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

    # ---- the shop's desk: everything that waits on it, never who bought
    def desk(s, m, now=None):
        """The shop's orders, problems, returns and reviews with what it may do next. No name, contact, address or hand-over code."""
        s._biz(m); t = _now(now); name = lambda i: s.listings[i]["name"]
        orders = [{"id": o["id"], "code": o["code"], "step": o["step"], "way": o["way"], "pay": o["pay"], "total": o["total"], "currency": o["currency"], "at": o["placed_at"], "why": o["why"], "refund": o["refund"],
                   "answer_by": o["placed_at"] + M.ANSWER_S if o["step"] == "placed" else None, "next": M.shop_next(o["step"], o["way"]),
                   "lines": [{"listing": l["listing"], "name": l["name"], "qty_milli": l["qty_milli"], "price": l["price"], "off": l.get("off", 0)} for l in o["lines"]]} for o in s.orders.values() if o["merchant"] == m and o["placed_at"]]
        problems = [{"id": i, "order": s.orders[p["order"]]["code"], "kind": p["kind"], "want": p["want"], "text": p["text"], "step": p["step"], "offer": p["offer"], "outcome": p["outcome"], "reason": p.get("reason"), "items": sorted(name(x) for x in p["picked"]),
                     "most": s.most_back(i) if p["step"] == "open" else 0, "currency": s.orders[p["order"]]["currency"], "answer_by": p["at"] + 3600 * M.PROBLEMS["answer_hours"] if p["step"] == "open" else None} for i, p in s.problems.items() if p["merchant"] == m]
        returns = [{"id": i, "order": s.orders[r["order"]]["code"], "item": name(r["listing"]), "step": r["step"], "who_pays": r["who_pays"], "why": r["why"],
                    "next": [x for x in M.RETURNS["steps"][r["step"]] if x in M.RETURNS["by"]["shop"]]} for i, r in s.returns.items() if r["merchant"] == m]
        reviews = [{"id": i, "item": name(r["listing"]), "stars": r["stars"], "text": r["text"], "answer": r["answer"], "pictures": s._shown_pics(i)} for i, r in s.reviews.items() if r["merchant"] == m and not r["removed"]]
        owed = [{"id": i, "order": s.orders[b["order"]]["code"], "amount": b["amount"], "currency": s.orders[b["order"]]["currency"], "by_hand": b["by_hand"], "state": b["state"]} for i, b in s.backs.items() if s.orders[b["order"]]["merchant"] == m and b["state"] != "returned"]
        return {"orders": sorted(orders, key=lambda o: (not o["next"], o["answer_by"] or t + 1e9, -o["at"])), "problems": sorted(problems, key=lambda p: (p["step"] != "open", p["answer_by"] or 0)), "returns": returns, "reviews": reviews, "owed": owed,
                "waiting": sum(o["step"] == "placed" for o in orders) + sum(p["step"] == "open" for p in problems) + sum(r["step"] == "asked" for r in returns)}

    # ---- the shop's figures
    def _once(s, day, *what):
        d = lookup_digest("|".join(map(str, (day, *what))))
        if (day, d) in s.today: return False
        s.today[(day, d)] = True; return True

    def _forget(s, t):
        day = int(t // M.DAY)
        for k in [k for k in s.today if k[0] < day]: del s.today[k]
        old = day - 2 * M.FIGURES["days"]
        for table in (s.visits, s.words):
            for k in [k for k in table if k[1] < old]: del table[k]

    def saw(s, listing, visit, now=None):
        """An item was opened. `visit` is the page's own random mark for this visit; it is kept only as today's digest."""
        x, day = s.listings.get(listing), int(_now(now) // M.DAY)
        if x and s._once(day, "saw", listing, visit): k = (x["merchant"], day, listing); s.visits[k] = s.visits.get(k, 0) + 1

    def looked_for(s, query, found, visit, now=None):
        """A search that found something. Its words count once for each shop whose items it found, and are kept as words only from the smallest group up."""
        w, day = " ".join(M.words(query)), int(_now(now) // M.DAY)
        if not w or len(w) > M.FIGURES["longest_word"] or M.review_problem(1, query): return
        for m in {s.listings[i]["merchant"] for i in found if i in s.listings}:
            if not s._once(day, "word", m, w, visit): continue
            k = (m, day, lookup_digest(m + "|" + w)); r = s.words.setdefault(k, {"n": 0, "word": None}); r["n"] += 1
            span = sum(v["n"] for (a, d, h), v in s.words.items() if a == m and h == k[2] and d > day - M.FIGURES["days"])
            if span >= M.FIGURES["smallest"]: r["word"] = w

    def figures(s, m, now=None):
        """The last days against the days before: what was looked for, seen and bought in this shop. Too few is said as too few."""
        s._biz(m); day = int(_now(now) // M.DAY); n = M.FIGURES["days"]
        spans = {"now": range(day - n + 1, day + 1), "before": range(day - 2 * n + 1, day - n + 1)}; sold = {}
        for o in s.orders.values():
            if o["merchant"] != m or not o["placed_at"] or o["step"] in ("refused", "cancelled", "lapsed", "failed", "payment_failed"): continue
            for span, days in spans.items():
                if int(o["placed_at"] // M.DAY) not in days: continue
                for l in o["lines"]: c = sold.setdefault((l["listing"], span), {"orders": 0, "qty_milli": 0, "money": 0}); c["orders"] += 1; c["qty_milli"] += l["qty_milli"]; c["money"] += M.line_value(l)
        zero, rows = {"orders": 0, "qty_milli": 0, "money": 0}, []
        for i, x in s.listings.items():
            if x["merchant"] != m: continue
            seen = {k: sum(s.visits.get((m, d, i), 0) for d in days) for k, days in spans.items()}; a, b = sold.get((i, "now"), zero), sold.get((i, "before"), zero)
            stars = [r["stars"] for r in s.reviews.values() if r["listing"] == i and not r["removed"] and int(r["at"] // M.DAY) in spans["now"]]
            was = next((p for t_, p in x.get("prices", []) if int(t_ // M.DAY) in spans["now"]), None)
            rows.append({"listing": i, "name": x["name"], "seen": None if M.fewer(seen["now"]) else seen["now"], "seen_change": None if M.fewer(seen["now"]) else M.change(seen["now"], seen["before"]), "orders": a["orders"], "orders_change": M.change(a["orders"], b["orders"]), "qty_milli": a["qty_milli"], "money": a["money"], "currency": x["currency"],
                         "per_hundred": M.per_hundred(a["orders"], seen["now"]), "reviews": len(stars), "stars": M.half_up(10 * sum(stars), len(stars)) if len(stars) >= M.FIGURES["smallest"] else None, "price": x["price"], "price_was": was if was != x["price"] else None})
        words = {}
        for (a, d, h), r in s.words.items():
            if a == m and d in spans["now"]: w = words.setdefault(h, {"n": 0, "word": None}); w["n"] += r["n"]; w["word"] = r["word"] or w["word"]
        top = sorted(({"word": w["word"], "visits": w["n"]} for w in words.values() if w["word"] and w["n"] >= M.FIGURES["smallest"]), key=lambda w: (-w["visits"], w["word"]))
        return {"days": n, "items": sorted(rows, key=lambda r: (-r["money"], -(r["seen"] or 0), r["name"])), "words": top[:M.FIGURES["most_words"]], "few_words": len(words) > len(top)}

    # ---- regular orders, only under the buyer's own instruction
    def _regular_to(s, rid, state, t):
        r = s.regular[rid]
        if state not in M.REGULAR["states"][r["state"]]: raise ValueError("not_now")
        r["state"] = state; s._signal(r["merchant"], "MarketRegularChanged", {"regular_id": rid, "state": state}, t)

    def _regular_quote(s, r, t):
        return s.quote(r["merchant"], r["items"], r["way"], None, r["metres"], r["area"], (), t, (s.shops.get(r["merchant"]) or {}).get("regular_off_bps") or 0)

    def start_regular(s, buyer, m, items, way, pay, every, first_day, most, metres=None, area=None, lang="en", now=None):
        """The buyer asks for these items again and again, at the shop's discount, up to `most` each time. Paid online it waits until the
        payment partner has accepted the buyer's instruction; in cash it starts at once."""
        t = s._at = _now(now); today = int(t // 86400); shop = s.shops.get(m) or {}
        if shop.get("regular_off_bps") is None or every not in M.REGULAR["every"] or pay not in ("online", "cash"): raise ValueError("this shop takes no regular orders")
        if not M.whole(first_day) or first_day < today + M.REGULAR["tell_days"]: raise ValueError("too_soon")            # there is always time to tell them first
        if sum(1 for r in s.regular.values() if r["buyer"] == buyer and r["state"] != "stopped") >= M.REGULAR["most"]: raise ValueError("full")
        r = {"buyer": buyer, "merchant": m, "items": [dict(i) for i in items], "way": way, "pay": pay, "every": every, "first": first_day, "n": 0, "most": most, "metres": metres, "area": area, "lang": lang,
             "state": "waiting" if pay == "online" else "on", "told": None, "orders": []}
        q = s._regular_quote(r, t)
        if "why" in q: return {"refused": q["why"]}
        if not M.may_repeat([s.listings[i["listing"]] for i in items]): return {"refused": "not_this_kind"}
        if not M.whole(most) or most < q["total"]: return {"refused": "over_most", "total": q["total"]}
        if pay == "cash" and not q["cash"]: return {"refused": "cash_not_here"}
        if pay == "online" and not regions.enabled(s._biz(m)["country"], "paylinks"): return {"refused": "coming_soon"}
        rid = uuid7(); s.regular[rid] = r
        s._signal(m, "MarketRegularChanged", {"regular_id": rid, "state": r["state"]}, t)
        if pay == "online":
            pid = uuid7(); r["instruction"] = pid; s.pays[pid] = {"regular": rid, "kind": "instruction", "state": "asked"}
            s._signal(m, "MarketInstructionAsked", {"regular_id": rid, "payment_id": pid, "most": most, "currency": q["currency"], "every": every}, t)
        return {"regular": rid, "total": q["total"], "state": r["state"]}

    def _my_regular(s, buyer, rid):
        r = s.regular.get(rid)
        if not r or r["buyer"] != buyer: raise ValueError("unknown regular order")
        return r

    def skip_regular(s, buyer, rid, now=None):
        """Leaves out the next one only."""
        r = s._my_regular(buyer, rid)
        if r["state"] == "stopped": raise ValueError("not_now")
        r["n"], r["told"] = r["n"] + 1, None
        return M.regular_day(r["first"], r["every"], r["n"])

    def stop_regular(s, buyer, rid, now=None):
        """Ends it at once, and the partner's instruction with it; an order already placed keeps its own rules."""
        r, t = s._my_regular(buyer, rid), _now(now); s._regular_to(rid, "stopped", t)
        if r["pay"] == "online": s._signal(r["merchant"], "MarketInstructionEnded", {"regular_id": rid, "payment_id": r["instruction"]}, t)

    def my_regular(s, buyer, now=None):
        t = _now(now); out = []
        for i, r in s.regular.items():
            if r["buyer"] != buyer: continue
            q = s._regular_quote(r, t)
            out.append({"regular": i, "state": r["state"], "every": r["every"], "next_day": None if r["state"] == "stopped" else M.regular_day(r["first"], r["every"], r["n"]), "most": r["most"], "total": q.get("total"), "why": q.get("why") or ("over_most" if q["total"] > r["most"] else None)})
        return out

    def regular_day(s, m, now=None):
        """The day's work for one shop: tells each buyer what comes, places what is due, and says so when nothing is ordered. A run
        that comes late never orders the missed ones at once: it goes on with the next day still to come."""
        t = s._at = _now(now); today, out = int(t // 86400), []
        for rid, r in s.regular.items():
            if r["merchant"] != m or r["state"] != "on": continue
            due = M.regular_day(r["first"], r["every"], r["n"])
            while due < today: r["n"], r["told"] = r["n"] + 1, None; due = M.regular_day(r["first"], r["every"], r["n"])
            say = lambda what, **k: out.append({"what": what, "regular": rid, "buyer": r["buyer"], "lang": r["lang"], "day": due, **k})
            q = s._regular_quote(r, t); why = q.get("why") or ("over_most" if q["total"] > r["most"] else None)
            if due > today:
                if r["told"] is None and due - today <= M.REGULAR["tell_days"]:
                    r["told"] = {"total": None if why else q["total"]}; say("held" if why else "soon", total=q.get("total"), currency=q.get("currency"), why=why)
                continue
            told = (r["told"] or {}).get("total")
            if not why and told is None: why = "not_told"
            if not why and q["total"] > told: why = "dearer_than_told"
            if why:
                if r["told"] is None or told is not None: say("held", total=q.get("total"), currency=q.get("currency"), why=why)       # told once, not twice
            else:
                v = s.order(r["buyer"], m, r["items"], r["way"], r["pay"], q["total"], f"regular:{rid}:{r['n']}", None, r["metres"], r["area"], (), t, (s.shops.get(m) or {}).get("regular_off_bps") or 0, rid)
                if "refused" in v: say("held", total=q["total"], currency=q["currency"], why=v["refused"])
                else: r["orders"].append(v["order"]); say("placed", total=q["total"], currency=q["currency"], order=v["order"])
            r["n"], r["told"] = r["n"] + 1, None
        return out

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
