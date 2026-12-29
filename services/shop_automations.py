"""The shop's own automations: LynkPOS's promotions, held items and cash to the safe; LynkStock's recall list, planned count, slow stock
and back-orders; LynkGrow's win-back, planned posts, listings and campaign ideas (section 14). Each is registered in
catalog/automations.v1.json and run by LynkFlow; the numbers are catalog/shop-automations.v1.json.

Stock is read from the event log (core/stock_view.py). A customer is a reference in the PII vault, a post is a LynkFiles reference with its
fingerprint: no name, contact or word is kept here. Outside pages and listings change only on their partner's own answer."""
import datetime as dt
import hashlib
import json
import os
import time

from contract.tools.validate_contract import uuid7
from core import stock_view
from core.regions import country
from services.flow import REGISTER
from services.improvements import Table
from services.services_partners import SandboxListingConnector, SandboxSocialPage

ROOT, DAY = os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 86400
with open(os.path.join(ROOT, "catalog", "shop-automations.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)
BOSSES = ("owner", "manager")


def _now(now): return int(time.time() if now is None else now)
def _epoch(ts): return int(dt.datetime.fromisoformat(ts.replace("Z", "+00:00")).timestamp()) if isinstance(ts, str) else int(ts)
def _day(t): return time.strftime("%Y-%m-%d", time.gmtime(t))
def _whole(n, least=0, what="amount"):
    if type(n) is not int or n < least: raise ValueError(f"{what}: a whole number, {least} or more")
    return n
def _boss(role):
    if role not in BOSSES: raise PermissionError("only an owner or a manager does this")


class ShopAutomations:
    def __init__(s, flow, platform):
        s.f, s.p, db = flow, platform, platform.c.store.db
        s.promos, s.holds, s.tills, s.lots, s.shelves, s.orders, s.posts, s.listings, s.words, s.done = (
            Table(db, f"shop_{n}") for n in ("promos", "holds", "tills", "lots", "shelves", "orders", "posts", "listings", "words", "done"))
        s.pages, s.sites = SandboxSocialPage(), SandboxListingConnector()
        platform.c.store.observers.append(s._follow)
        for aid, fn in {"promotion-schedule": s.promotion, "hold-balance-reminder": s.hold_reminder, "cash-to-safe": s.cash_high, "recall-list": s.recall_list,
                        "planned-count": s.planned_count, "slow-stock-price-cut": s.slow_stock, "back-order-fill": s.fill_orders, "win-back": s.win_back,
                        "social-post-schedule": s.post_due, "listing-sync": s.sync_listing, "campaign-ideas": s.ideas}.items():
            flow.handle(aid, fn)
        flow.on_tick.append(s._clock)

    # ---- plumbing
    def _once(s, *key):
        k = "|".join(map(str, key))
        if k in s.done: return False
        s.done.put(k, {}); return True

    def _mine(s, table, m, i, what):
        x = table.get(i)
        if x is None or x["m"] != m: raise KeyError(f"no {what} with that id")
        return x

    def _country(s, m):
        """The business's own country: from its registration, or from when it was set up in the Business app."""
        made = s.p.c.store.of(m, "BusinessCreated")
        return s.p.c.profile(m)["country"] or (made[-1]["payload"].get("country") if made else None)

    def _clock(s, kind, subjects, now):
        """What has its own time, to the minute: each start, end and post is its own run, so an owner may switch it off like any other."""
        if kind != "minutely": return []
        ran = []
        for aid, table, marks in (("promotion-schedule", s.promos, (("starts", "waiting"), ("ends", "on"))), ("social-post-schedule", s.posts, (("at", "approved"),))):
            for i, x in table.items():
                if x["m"] in subjects:
                    for field, state in marks:
                        if x["state"] == state and now >= x[field]: ran += s.f._run(REGISTER[aid], x["m"], {"id": i, "mark": field}, f"{aid}:{i}:{field}", now=now)
        return ran

    def _follow(s, m, type_, payload, ts):
        if type_ in ("ShiftOpened", "PaymentRecorded"): s._till(m, _epoch(ts) if ts else None)

    # ---- promotions and price lists (LynkPOS)
    def plan_promotion(s, m, prices, starts, ends, role, now=None):
        """Prices by product in whole minor units, from a time to a time. The ordinary prices are never touched."""
        _boss(role)
        if not prices or ends <= max(starts, _now(now)): raise ValueError("prices, and an end after the start")
        for v in prices.values(): _whole(v, what="price")
        for _, x in s.promos.items():
            if x["m"] == m and x["state"] in ("waiting", "on") and set(x["prices"]) & set(prices) and starts < x["ends"] and x["starts"] < ends: raise ValueError("another promotion has one of these products at that time")
        i = uuid7(); s.promos.put(i, {"m": m, "prices": dict(prices), "starts": int(starts), "ends": int(ends), "state": "waiting"}); return i

    def promotion(s, f, m, p, now):
        x = s._mine(s.promos, m, p["id"], "promotion"); x["state"] = "on" if p["mark"] == "starts" and now < x["ends"] else "over"
        return {"promotion": p["id"], "state": x["state"], "undo": "stop_promotion", "why": "the time the owner set came; the ordinary prices are kept and come back by themselves"}

    def stop_promotion(s, m, i, role):
        _boss(role); x = s._mine(s.promos, m, i, "promotion")
        if x["state"] == "over": raise ValueError("it is over")
        x["state"] = "over"

    def price(s, m, product, ordinary):
        """What an item costs now: the running promotion's price, or the ordinary one."""
        return next((x["prices"][product] for _, x in s.promos.items() if x["m"] == m and x["state"] == "on" and product in x["prices"]), ordinary)

    # ---- held items (LynkPOS)
    def hold(s, m, product, total, until, who=None, lang="en", now=None):
        now = _now(now)
        if not now < until <= now + RULES["hold"]["max_days"] * DAY: raise ValueError("a day ahead, inside the longest time")
        i = uuid7(); s.holds.put(i, {"m": m, "product": product, "total": _whole(total, 1), "paid": 0, "until": int(until), "who": who, "lang": lang, "state": "held"}); return i

    def paid_on_hold(s, m, i, amount):
        """A part that was really received (cash in the hand, or confirmed by the provider). Never more than is owed."""
        x = s._mine(s.holds, m, i, "held item")
        if x["state"] != "held" or _whole(amount, 1) > x["total"] - x["paid"]: raise ValueError("not more than is still to pay")
        x["paid"] += amount
        if x["paid"] == x["total"]: x["state"] = "paid"
        return x["total"] - x["paid"]

    def hold_reminder(s, f, m, p, now):
        told, over = 0, []
        for i, x in s.holds.items():
            if x["m"] != m or x["state"] != "held": continue
            if now >= x["until"]: x["state"] = "lapsed"; over.append(i); continue             # a person decides what happens to what was paid
            left = (x["until"] - now + DAY - 1) // DAY; mark = min((d for d in RULES["hold"]["remind_days"] if left <= d), default=None)
            if mark is None or not x["who"] or not s._once("hold", i, mark): continue
            s.p.notifier.notify("hold_balance_due", x["who"], f"hold:{i}:{mark}", now, facts={"left_minor": x["total"] - x["paid"], "until": _day(x["until"])}, record=i, lang=x["lang"], business=m); told += 1
        if over: s.f.emit(m, "AlertSent", {"kind": "hold_lapsed", "ref": over[0], "detail": {"held": over}}, "hold-balance-reminder", now)
        return {"told": told, "lapsed": over, "why": "a held item is nearly at its day; the customer hears what is left to pay, and a person decides about one whose day has passed"} if told or over else None

    # ---- cash to the safe (LynkPOS)
    def till_line(s, m, most, role):
        _boss(role); s.tills.put(m, {"most": _whole(most, 1), "safe": [], "times": 0, "over": False})

    def to_safe(s, m, amount, now=None):
        """Cash carried from the till to the safe. It stays the shop's cash; only its place changed."""
        x = s.tills[m]
        if _whole(amount, 1) > s.in_till(m): raise ValueError("more than the till holds")
        x["safe"] = x["safe"] + [[_now(now), amount]]; s._till(m, now)

    def in_till(s, m):
        """The float of the open shift, its cash sales and what went to the safe since."""
        n = since = 0
        for e in s.p.c.store.of(m, "ShiftOpened", "ShiftClosed", "PaymentRecorded"):
            x, t = e["payload"], e["type"]
            if t == "ShiftOpened": n, since = x["float_amount"], _epoch(e["ts"])
            elif t == "ShiftClosed": n, since = 0, _epoch(e["ts"])
            elif x["status"] == "cash_received": n += x["amount"]
        return n - sum(a for at, a in (s.tills.get(m) or {"safe": []})["safe"] if at >= since)

    def _till(s, m, now):
        x = s.tills.get(m)
        if x is None: return
        over = s.in_till(m) > x["most"]
        if over and not x["over"]: x["times"] += 1; x["over"] = True; s.f.metric("till_cash_over_float", m, {"most": x["most"]}, x["times"], now=now)
        elif not over and x["over"]: x["over"] = False

    def cash_high(s, f, m, p, now):
        n = s.in_till(m); s.f.emit(m, "AlertSent", {"kind": "cash_to_safe", "ref": m, "detail": {"over_minor": n - p["most"]}}, "cash-to-safe", now)
        return {"in_till": n, "why": "the till holds more cash than the owner's line; selling goes on and the cashier is told once"}

    # ---- batches and recalls (LynkStock)
    def lot_in(s, m, product, lot, quantity):
        k = f"{m}|{product}|{lot}"; x = s.lots.get(k)
        if x is None: s.lots.put(k, {"m": m, "product": product, "lot": lot, "came": _whole(quantity, 1), "sold": []})
        else: x["came"] += _whole(quantity, 1)

    def lot_sold(s, m, product, lot, quantity, sale, who=None):
        x = s.lots.get(f"{m}|{product}|{lot}")
        if x is None: raise KeyError("no batch with that name")
        x["sold"] = x["sold"] + [{"sale": sale, "n": _whole(quantity, 1), "who": who}]

    def recall(s, m, product, lot, reason, role, now=None):
        _boss(role)
        if f"{m}|{product}|{lot}" not in s.lots: raise KeyError("no batch with that name")
        if not reason.strip(): raise ValueError("a reason")
        return s.f.user_action(m, "recall", {"product": product, "lot": lot}, now=now)

    def recall_list(s, f, m, p, now):
        x = s.lots[f"{m}|{p['product']}|{p['lot']}"]; sold = sum(l["n"] for l in x["sold"]); known = sorted({l["who"] for l in x["sold"] if l["who"]})
        s.f.emit(m, "DraftCreated", {"kind": "recall", "ref": p["product"], "lines": [f"to_tell:{len(known)}", f"on_the_shelf_milli:{max(x['came'] - sold, 0)}"]}, "recall-list", now)
        return {"product": p["product"], "lot": p["lot"], "came": x["came"], "sold": sold, "on_the_shelf": max(x["came"] - sold, 0), "to_tell": known,
                "sales_without_a_customer": [l["sale"] for l in x["sold"] if not l["who"]], "why": "every sale of this batch; the messages are drafts a person sends, and sales without a known customer are listed so a sign can be put up"}

    # ---- the planned count (LynkStock)
    def set_shelf(s, m, shelf, products, role):
        _boss(role); s.shelves.put(f"{m}|{shelf}", {"m": m, "shelf": shelf, "products": list(products)})

    def planned_count(s, f, m, p, now):
        """The shelf counted longest ago comes first; one with something below nothing comes before them all."""
        counted = {}
        for e in s.p.c.store.of(m, "StockCounted"): counted[e["payload"]["product_id"]] = _epoch(e["ts"])
        level, due = stock_view.levels(s.p.c.store, m), []
        for _, x in s.shelves.items():
            if x["m"] != m or not x["products"]: continue
            last = min(counted.get(q, 0) for q in x["products"]); below = any(level.get(q, 0) < 0 for q in x["products"])
            if below or now - last >= RULES["count"]["again_after_days"] * DAY: due.append((not below, last, x["shelf"]))
        pick = [d[2] for d in sorted(due)[:RULES["count"]["shelves_a_day"]]]
        return {"shelves": pick, "why": "the shelves nobody counted for the longest time, and first any with an item below nothing"} if pick else None

    # ---- slow stock (LynkStock)
    def slow_stock(s, f, m, p, now):
        came, sold, cost, price = {}, {}, {}, {}
        for e in s.p.c.store.of(m, "StockReceived", "SaleRecorded"):
            for l in e["payload"].get("lines", []):                  # a sale rung up as one amount has no lines
                q = l["product_id"]
                if e["type"] == "StockReceived": came.setdefault(q, _epoch(e["ts"])); cost[q] = l.get("unit_cost", cost.get(q))
                else: sold[q] = _epoch(e["ts"]); price[q] = l["unit_price"]
        out = []
        for q, n in sorted(stock_view.levels(s.p.c.store, m).items()):
            if n <= 0 or q not in came: continue
            still = (now - max(sold.get(q, 0), came[q])) // DAY; step = next((r for r in RULES["slow"] if still >= r["days"]), None)
            if step is None: continue
            new = None if q not in price else price[q] - price[q] * step["cut_bp"] // 10_000
            if new is not None and cost.get(q) is not None: new = max(new, cost[q])
            if new is not None and new >= price[q]: new = None                                # already at what it cost: no cut is suggested, only told
            out.append({"product": q, "left": n, "days_still": still, "price": price.get(q), "suggested": new})
        return {"items": out, "why": "nothing of these was sold for 60 days or more; the suggested price is never under what the item cost, and the owner decides"} if out else None

    # ---- back-orders (LynkStock)
    def back_order(s, m, product, quantity, who=None, now=None):
        i = uuid7(); s.orders.put(i, {"m": m, "product": product, "n": _whole(quantity, 1), "who": who, "at": _now(now), "state": "waiting"}); return i

    def order_filled(s, m, i): s._mine(s.orders, m, i, "back-order")["state"] = "filled"

    def fill_orders(s, f, m, p, now):
        """Oldest first, and only what is really there. An order that does not fit waits; a smaller one behind it is not put in front."""
        level, out = stock_view.levels(s.p.c.store, m), []
        for q in dict.fromkeys(l["product_id"] for l in p["lines"]):
            free = max(level.get(q, 0), 0)
            for i, x in sorted(s.orders.items(), key=lambda kv: kv[1]["at"]):
                if x["m"] != m or x["product"] != q or x["state"] != "waiting": continue
                if x["n"] > free: break
                free -= x["n"]; out.append({"order": i, "product": q, "quantity": x["n"]})
        return {"fill": out, "why": "stock arrived that people were waiting for; the oldest order comes first and a person confirms each one"} if out else None

    # ---- customers who stopped coming (LynkGrow)
    def win_back_message(s, m, text_sha256, role):
        """The owner's own message, kept in LynkGrow; only its fingerprint is here. Without it nothing is sent."""
        _boss(role)
        if len(text_sha256) != 64: raise ValueError("the message's fingerprint")
        s.words.put(m, {"sha256": text_sha256})

    def win_back(s, f, m, p, now):
        words, r = s.words.get(m), RULES["win_back"]
        if words is None: return None
        told = 0
        for rid, x in s.p.crm.recs.items():
            if x["merchant"] != m or x.get("merged_into") or x.get("kind") != "customer": continue
            at = [_epoch(e["at"]) if isinstance(e["at"], (int, float)) or "T" in str(e["at"]) else _epoch(f"{str(e['at'])[:10]}T00:00:00Z") for e in x.get("timeline") or []]
            way = next((c for c in ("chat", "email", "sms") if s.p.crm.may_message(m, rid, c, True)), None)
            if not at or way is None or now - max(at) < r["after_days"] * DAY: continue
            last = s.done.get(f"winback|{rid}")
            if last is not None and now - last["at"] < r["again_after_days"] * DAY: continue
            got = s.p.notifier.notify("win_back", rid, f"winback:{rid}:{now // DAY}", now, facts={"message": words["sha256"][:16]}, record=rid, business=m, consent=True, country=s._country(m))
            if got["state"] not in ("refused", "suppressed", "duplicate"): s.done.put(f"winback|{rid}", {"at": now}); told += 1
        return {"told": told, "why": "they have not come for three months and agreed to hear from this business; once in half a year at most, outside quiet hours"} if told else None

    # ---- planned posts on the business's own pages (LynkGrow)
    def plan_post(s, m, page, file_id, sha256, at, by, now=None):
        now = _now(now)
        if len(sha256) != 64 or not now < at <= now + RULES["post"]["max_ahead_days"] * DAY: raise ValueError("a finished post, and a time ahead")
        i = uuid7(); s.posts.put(i, {"m": m, "page": page, "file": file_id, "sha256": sha256, "at": int(at), "by": by, "state": "waiting"}); return i

    def approve_post(s, m, i, sha256, role, by):
        """Somebody other than who wrote it says yes to exactly this post."""
        _boss(role); x = s._mine(s.posts, m, i, "post")
        if by == x["by"]: raise PermissionError("somebody other than who wrote it")
        if x["state"] != "waiting" or sha256 != x["sha256"]: raise ValueError("the post changed, or it was decided already")
        x["state"] = "approved"

    def post_due(s, f, m, p, now):
        x = s._mine(s.posts, m, p["id"], "post"); got = s.pages.post(p["id"], x["page"], x["file"], x["sha256"]); x["state"] = "asked" if got["ok"] else "failed"
        return {"post": p["id"], "state": x["state"], "undo": "take_down", "why": "an approved post reached its time; it counts as posted only when the page itself says so"}

    def post_answer(s, m, i, state):
        """CLOUD ONLY: the page's own answer. A repeated or late answer changes nothing."""
        x = s._mine(s.posts, m, i, "post")
        if state not in ("posted", "failed", "taken_down"): raise ValueError("not an answer a page gives")
        if x["state"] == ("taking_down" if state == "taken_down" else "asked"): x["state"] = state
        return x["state"]

    def take_down(s, m, i, role):
        _boss(role); x = s._mine(s.posts, m, i, "post")
        if x["state"] in ("waiting", "approved"): x["state"] = "stopped"
        elif x["state"] in ("asked", "posted"): s.pages.take_down(i, x["page"]); x["state"] = "taking_down"
        else: raise ValueError("there is nothing to take down")
        return x["state"]

    # ---- listings (LynkGrow)
    def join_listing(s, m, sites, role): _boss(role); s.listings.put(m, {"sites": list(sites), "before": None, "now": None, "state": {}})

    def details_changed(s, m, details, now=None):
        """The business changed something the public may see. Only what changed is named in the event, never what it is."""
        bad = set(details) - set(RULES["listing_fields"])
        if bad: raise ValueError(f"not for a listing: {sorted(bad)}")
        x = s.listings.get(m)
        if x is not None: x["before"], x["now"] = x["now"], {**(x["now"] or {}), **details}
        s.p.cloud.signal(m, "BusinessDetailsChanged", {"fields": sorted(details)}, now=now)

    def sync_listing(s, f, m, p, now):
        x = s.listings.get(m)
        if x is None or not x["sites"]: return None
        x["state"] = dict(s.sites.sync(m, x["sites"])["sites"])
        return {"sites": x["state"], "fields": p["fields"], "undo": "undo_listing", "why": "the business's own details changed, so its listings were asked to change too; each one counts only when that site says so"}

    def undo_listing(s, m, role, now=None):
        _boss(role); x = s.listings[m]
        if x["before"] is None: raise ValueError("nothing to undo")
        x["now"], x["before"] = x["before"], None; x["state"] = dict(s.sites.sync(m, x["sites"])["sites"])

    # ---- ideas for the coming weeks (LynkGrow)
    def ideas(s, f, m, p, now):
        r, h, today = RULES["ideas"], (country(s._country(m)).get("holidays") if s._country(m) else None) or {}, dt.date.fromisoformat(_day(now)); out = []
        for year in sorted(h.get("years") or {}):
            for d, name in sorted(h["years"][year].items()):
                left = (dt.date.fromisoformat(d) - today).days
                if r["from_days"] <= left <= r["to_days"] and s._once("idea", m, d): out.append({"day": d, "holiday": name, "days_left": left})
        out = out[:r["at_most"]]
        return {"ideas": out, "days_confirmed": bool(h.get("confirmed")), "why": "these holidays of the business's country come soon; check the day, then write the campaign or drop the idea"} if out else None


def register(flow, platform):
    platform.shop_auto = ShopAutomations(flow, platform)
    return platform.shop_auto
