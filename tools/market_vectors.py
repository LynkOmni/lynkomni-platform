"""Writes ts/src/market.generated.ts and contract/vectors/market.v1.json from catalog/market.v1.json and core/market.py, so the
TypeScript port (ts/src/market.ts) and the Python rules stay the same. `--check` fails when either file is out of date."""
import itertools
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import market as M, market_rules as X, picture_look as PL      # noqa: E402
from core import market_choices as MC  # noqa: E402
from core.readable import item_id, item_part, readable      # noqa: E402

NOW = 1_800_000_000


def offer_cases():
    """Baskets and offers made by a fixed draw, so both languages meet every kind and mix (core/offers.py, core/market_offers.py)."""
    import random
    from core import market_offers as MO
    from core import offers as OE
    r, D = random.Random(20261229), 86400; mix, ids = [], "abcdef"
    for _ in range(80):
        lines = [{"id": s, "sku": s, "qty": r.choice([1000, 2000, 3000, 5000, 1250]), "unit": r.randrange(50, 3000), "group": r.choice(["g", "h"]), "no_offers": r.random() < .1} for s in r.sample(ids, r.randrange(1, 5))]
        offers = []
        for n in range(r.randrange(1, 7)):
            k = r.choice(["n_for", "n_pay", "percent", "amount", "together", "spend"]); size = r.randrange(2, 5)
            o = {"id": f"o{n}", "kind": k, "from": 0, "to": 10, **r.choice([{}, {"skus": r.sample(ids, 3)}, {"groups": ["g"]}])}
            o.update({"n_for": {"n": size, "price": r.randrange(100, 4000)}, "n_pay": {"n": size, "pay": size - 1}, "percent": {"bp": r.randrange(100, 6000)}, "amount": {"off": r.randrange(1, 900)}, "together": {"with": r.sample(ids, 2), "price": r.randrange(100, 3000)}, "spend": {"least": r.randrange(500, 6000), **r.choice([{"bp": r.randrange(100, 3000)}, {"off": r.randrange(10, 500)}])}}[k])
            if r.random() < .15: o["code"] = "SAVE"
            offers.append(o)
        codes = ["SAVE"] if r.random() < .5 else []; mix.append({"lines": lines, "offers": offers, "codes": codes, "out": OE.apply(lines, offers, {"at": 5, "day": 1, "minute": 0, "codes": codes})})
    x = lambda i, price=1000, cat="fashion", listed=0, prices=(): {"id": i, "name": i, "shop": "s", "category": cat, "price": price, "currency": "KES", "live": True, "listed": listed, "prices": [list(p) for p in prices]}
    A, B, W, N = x("a", 1000, prices=[(50 * D, 1200), (70 * D, 900)]), x("b", 3000, "electronics"), x("w", 800, "alcohol"), x("n", 500, listed=100 * D); all_ = [A, B, W, N]
    of = lambda k, **m: {"id": "o", "kind": k, "from": 90 * D, "to": 110 * D, **m}; now = 100 * D
    kinds = [of("percent", bp=2000), of("percent", bp=2000, skus=["a"], code="SAVE20"), of("amount", off=300, skus=["a"]), of("n_pay", n=2, pay=1), of("n_for", n=3, price=2500, skus=["a"]), of("together", skus=["a"], price=3500, **{"with": ["b"]}), of("spend", least=5000, bp=1000), of("spend", least=5000, off=700, code="BIG")]
    bad = [of("gift"), of("percent", bp=50), of("percent", bp=9500), of("amount", off=1000, skus=["a"]), of("amount", off=0), of("percent", bp=2000, skus=["w"]), of("percent", bp=2000, skus=["zz"]), of("n_pay", n=2, pay=2), of("n_pay", n=1, pay=1), of("n_for", n=3, price=3000, skus=["a"]), of("n_for", n=3, price=0, skus=["a"]), of("together", skus=["a"], price=4000, **{"with": ["b"]}), of("together", skus=["a"], price=400), of("spend", least=0, off=5), of("spend", least=500, off=500), of("spend", least=500, bp=9900), {**of("percent", bp=2000), "to": 200 * D}, {**of("percent", bp=2000), "to": 80 * D}, of("percent", bp=2000, code="ab"), of("percent", bp=2000, most=0)]
    used = {"o": 5}; lines = [{"listing": "a", "qty_milli": 2000}, {"listing": "b", "qty_milli": 1000}, {"listing": "w", "qty_milli": 3000}]; L = lambda ls: [(next(y for y in all_ if y["id"] == l["listing"]), l["qty_milli"]) for l in ls]
    older = {**of("percent", bp=3000), "id": "old", "from": 75 * D, "to": 80 * D}
    return {"mix": mix, "items": all_, "now": now, "problems": [{"offer": o, "out": MO.problem(o, all_)} for o in kinds + bad],
            "off": [{"offers": [o], "lines": lines, "codes": c, "out": MO.off(L(lines), [o], now, c)} for o in kinds for c in ([], ["SAVE20"])],
            "codes": [{"offers": [o], "typed": c, "lines": ls, "at": at, "used": u, "before": b, "out": MO.code_answer([o], c, L(ls), at, u, b)} for o, c, ls, at, u, b in (
                (kinds[1], "save-20", lines, now, {}, []), (kinds[1], "SAVE21", lines, now, {}, []), (kinds[1], "SAVE20", lines, 80 * D, {}, []), (kinds[1], "SAVE20", lines, 110 * D, {}, []), ({**kinds[1], "most": 5}, "SAVE20", lines, now, used, []),
                ({**kinds[1], "once": True}, "SAVE20", lines, now, {}, ["o"]), (kinds[1], "SAVE20", lines[1:], now, {}, []), (kinds[7], "BIG", lines[:1], now, {}, []), (kinds[7], "BIG", [{"listing": "b", "qty_milli": 2000}], now, {}, []))],
            "shown": [{"item": y, "offers": os, "out": MO.shown(y, os, now)} for y in all_ for os in ([], [kinds[0]], [kinds[1]], [kinds[2]], [kinds[0], older], [{**kinds[0], "bp": 500}])],
            "steps": [{"price": p, "steps": st, "qty_milli": q, "out": MO.step_price(p, st, q), "problem": MO.steps_problem(p, st)} for p, st, q in ((1000, [{"from": 10, "price": 900}, {"from": 50, "price": 800}], 10000), (1000, [{"from": 10, "price": 900}], 9999), (1000, [], 5000), (1000, [{"from": 10, "price": 1000}], 10000), (1000, [{"from": 1, "price": 900}], 1000), (1000, [{"from": 5, "price": 900}, {"from": 5, "price": 800}], 5000), (1000, [{"from": n + 2, "price": 900 - n} for n in range(6)], 1000))],
            "estimate": [{"offer": o, "orders": [lines, lines[1:], lines[:1]], "out": MO.estimate(o, [L(lines), L(lines[1:]), L(lines[:1])])} for o in kinds]}


def L(i, shop, name, text, category, price, currency="KES", **k):
    return {"id": f"LOLST-{i}", "shop": shop, "name": name, "text": text, "category": category, "price": price, "currency": currency, "live": True, "in_stock": True, "listed": NOW - i * 3600, **k}


GOODS = [
    L(1, "Mama's Kitchen", "Grilled chicken", "With chips and salad", "restaurants", 85000, stars_sum=46, reviews=10, metres=900),
    L(2, "Corner Shop", "Rice 5 kg", "Long grain rice", "pantry", 90000, unit={"qty_milli": 5000, "per": "kg"}, stars_sum=20, reviews=4, metres=400),
    L(3, "Big Store", "Rice 2 kg", "Basmati rice", "pantry", 42000, unit={"qty_milli": 2000, "per": "kg"}, stars_sum=45, reviews=9, metres=5200),
    L(4, "Sound House", "Crème de la crème headphones", "Used once", "electronics", 250000, condition="used", ways=["pickup"]),
    L(5, "Sound House", "Headphones", "New, with a case", "electronics", 1999, "USD", condition="new", stars_sum=9, reviews=5),
    L(6, "Studio Nine", "Guitar lessons for beginners", "One hour", "lessons", 150000, ways=["at_customer", "online"]),
    L(7, "Paper & Co", "Recipe book", "200 recipes with rice", "ebooks_and_guides", 60000),
    L(8, "ร้านขนม", "ไอศกรีมมะพร้าว", "หวานเย็น", "bakery_and_sweets", 4500, "THB"),
    L(9, "Corner Shop", "Rice cooker", "1.8 litres", "home_and_garden", 350000, in_stock=False),
    L(10, "Old Shop", "Rice, closed listing", "", "pantry", 100, live=False),
    L(11, "Cellar", "Red wine", "", "alcohol", 100000),
    {**L(13, "Cellar", "White wine", "", "alcohol", 90000), "open": True},
    L(12, "Кафе Мир", "Борщ с чёрным хлебом", "Горячий суп", "restaurants", 45000, "UAH"),
]
LABELS = {"pantry": "Pantry", "electronics": "Electronics", "restaurants": "Restaurants"}
FINDS = [("", {}, "best"), ("rice", {}, "best"), ("RICE basmati", {}, "best"), ("ric", {}, "price_low"), ("creme", {}, "best"), ("headphones", {}, "best"), ("ไอศกรีม", {}, "best"),
         ("มะพร้าว", {}, "best"), ("черным", {}, "best"), ("pantry", {}, "best"), ("corner rice", {}, "best"), ("nothing like it", {}, "best"), ("!!!", {}, "best"),
         ("", {"group": "goods"}, "price_high"), ("", {"category": "pantry"}, "nearest"), ("", {"way": "online"}, "newest"), ("", {"way": "delivery", "in_stock": True}, "rating"),
         ("", {"currency": "KES", "price_from": 50000, "price_to": 100000}, "price_low"), ("headphones", {"currency": "USD", "price_to": 2500}, "best"), ("", {"condition": "used"}, "best"),
         ("", {"stars_from": 40}, "best"), ("", {"metres_to": 1000}, "nearest"), ("", {"currency": "THB"}, "price_low"), ("", {}, "price_low"), ("", {"category": "alcohol"}, "best"), ("", {}, "unknown")]
OWN = [{"rule": "free"}, {"rule": "fixed", "fee": 15000}, {"rule": "fixed", "fee": 15000, "free_from": 200000}, {"rule": "distance", "base": 5000, "per_km": 3000, "most_metres": 10000},
       {"rule": "area", "areas": {"centre": 10000, "north": 25000}}, {"rule": "gift"}]
OFFERS = [{"id": "rider-a", "verified": True, "fee": 12345, "minutes": 35, "stars": 47}, {"id": "firm-b", "verified": True, "fee": 9000, "minutes": 90, "stars": None}, {"id": "new-c", "verified": False, "fee": 100}]


def ruled():
    """Alcohol, pharmacy items, allergens, hot food and weights (core/market_rules.py; ts/src/marketrules.ts)."""
    law = {"allowed": True, "age": 18, "delivery": True, "hours": None, "day": 100}
    laws = [None, law, {**law, "allowed": False}, {**law, "age": None}, {**law, "delivery": False}, {**law, "hours": [480, 1320]}, {**law, "hours": [1200, 120]}]
    sell = [{"category": c, "law": l, "day": d, "minute": n, "until": u, "way": w} for c in ("alcohol", "pharmacy", "pantry") for l in laws for d, n, u, w in ((100, 479, 100, "pickup"), (464, 480, 500, "delivery"), (465, 600, 500, "pickup"), (101, 60, 100, "pickup"), (101, 1320, None, "pickup"))]
    facts = [{}, {"allergens": "ask"}, {"allergens": []}, {"allergens": ["milk", "egg"]}, {"allergens": ["milk", "milk"]}, {"allergens": ["love"]}, {"allergens": [], "hot_minutes": 9}, {"allergens": [], "hot_minutes": 10}, {"allergens": [], "hot_minutes": 121}]
    return {"sell": [{**x, "out": X.may_sell(x["category"], x["law"], x["day"], x["minute"], x["until"], x["way"])} for x in sell], "food": [{"category": c, "facts": f, "out": X.food_problem(c, f)} for c in ("restaurants", "alcohol", "pantry") for f in facts],
            "hot": [{"ready": NOW, "minutes": 45, "now": NOW + n, "out": X.hot_state(NOW, 45, NOW + n)} for n in (0, 2099, 2100, 2699, 2700)],
            "weighed": [{"line": {"price": p, "qty_milli": q}, "real": r, "out": X.weighed({"price": p, "qty_milli": q}, r)} for p, q in ((450, 1500), (99999, 333)) for r in (0, 299, 300, 333, 1349, 1350, 1420, 1500, 1800)],
            "most": [{"facts": f, "out": X.most_each(f)} for f in ({}, {"most_each_milli": 1000}, {"most_each_milli": 90000})]}


def vectors():
    by = {x["id"]: x for x in GOODS}
    pick = lambda *n: [by[f"LOLST-{i}"] for i in n]
    out = {"description": "Shared cases for LynkMarket's rules; written by tools/market_vectors.py", "goods": GOODS, "labels": LABELS}
    out["words"] = [{"in": s, "out": M.words(s)} for s in ("Crème Brûlée 50kg", "ไอศกรีม มะพร้าว", "Рис, 5 кг!", "أرز بسمتي", "चावल-बासमती", "米飯 5公斤", "", "  --  ")]
    out["ruled"] = ruled()
    out["open"] = {"all": M.open_categories(), "groups": {g: M.open_categories(g) for g in M.MARKET["groups"]}}
    out["counts"] = M.counts(GOODS)
    out["find"] = [{"q": q, "filters": f, "sort": s, "out": M.find(GOODS, q, f, s, LABELS)} for q, f, s in FINDS]
    out["public"] = [{"n": n, "out": M.public_page(n)} for n in (0, 4, 5, 6)]
    out["compare"] = [{"ids": [f"LOLST-{i}" for i in ids], "out": M.compare(pick(*ids))} for ids in ((2, 3), (2, 3, 9), (4, 5), (1, 2, 3, 6), (2,), (2, 2), (2, 11), (1, 2, 3, 4, 5))]
    out["basket"] = [{"ids": [f"LOLST-{i}" for i in ids], "out": M.basket_ways(pick(*ids))} for ids in ((1, 2), (2, 4), (4, 5), (2, 7), (6, 7), (), (11, 2))]
    places = [{"goods": g, "metres": m, "area": a} for g, (m, a) in itertools.product((50000, 200000), ((None, None), (400, "centre"), (1000, "north"), (1001, "south"), (10001, None)))]
    out["own_fee"] = [{"rule": r, **p, "out": M.own_fee(r, p["goods"], p["metres"], p["area"])} for r in OWN for p in places]
    shops = [{"own": {**OWN[1], "by": "own_rider", "minutes": 45}, "show_offers": True}, {"own": {**OWN[3], "by": "own_courier"}, "show_offers": False}, {"show_offers": True, "pays_up_to": 10000}, {}]
    out["choices"] = [{"shop": s, "goods": 50000, "metres": m, "offers": OFFERS, "share_bps": 1000, "out": M.delivery_choices(s, 50000, m, None, OFFERS, 1000)} for s in shops for m in (2500, 20000)]
    line = [{"price": 90000, "qty_milli": 2000}, {"price": 333, "qty_milli": 1500}]
    c = M.delivery_choices(shops[2], 180500, 2500, None, OFFERS, 1000)["choices"][0]
    out["totals"] = [{"lines": ls, "way": w, "choice": ch, "out": M.totals(ls, w, ch)} for ls, w, ch in ((line, "pickup", None), (line, "delivery", c), (line, "delivery", None), (line, "pickup", c), (line, "online", None), ([], "pickup", None),
                      ([{"price": 1, "qty_milli": 0}], "pickup", None), (line, "by_air", None))]
    a = {"kind": "price_drop", "asked": NOW, "price": 90000, "currency": "KES", "told": None}
    b = {"kind": "back_in_stock", "asked": NOW, "price": 350000, "currency": "KES", "told": None}
    rows = [(a, by["LOLST-2"], NOW), (a, {**by["LOLST-2"], "price": 89999}, NOW), ({**a, "told": 80000}, {**by["LOLST-2"], "price": 85000}, NOW), ({**a, "told": 80000}, {**by["LOLST-2"], "price": 79999}, NOW),
            (a, {**by["LOLST-2"], "price": 1, "currency": "USD"}, NOW), (a, {**by["LOLST-2"], "price": 1}, NOW + 180 * M.DAY), (a, {**by["LOLST-2"], "price": 1, "live": False}, NOW), (b, by["LOLST-9"], NOW),
            (b, {**by["LOLST-9"], "in_stock": True}, NOW), ({**b, "told": 1}, {**by["LOLST-9"], "in_stock": True}, NOW)]
    out["alerts"] = [{"alert": x, "listing": y, "now": n, "out": M.alert_due(x, y, n)} for x, y, n in rows]
    out["again"] = [{"line": ln, "listing": y, "out": M.buy_again(ln, y)} for ln, y in (({"price": 90000, "currency": "KES"}, by["LOLST-2"]), ({"price": 95000, "currency": "KES"}, by["LOLST-2"]), ({"price": 1, "currency": "KES"}, by["LOLST-2"]),
                    ({"price": 1, "currency": "USD"}, by["LOLST-2"]), ({"price": 1, "currency": "KES"}, by["LOLST-9"]), ({"price": 1, "currency": "KES"}, by["LOLST-10"]), ({"price": 1, "currency": "KES"}, None))]
    steps = list(M.ORDERS["steps"])
    out["moves"] = [{"step": a, "to": b, "who": w, "out": M.may_move(a, b, w)} for a in steps for b in steps for w in ("buyer", "shop", "cloud")]
    out["ends"] = [{"step": a, "owed_back": M.owed_back(67000, a), "shown": M.shown_state(a)} for a in steps]
    h, d, t = 3600, M.DAY, NOW
    out["problem_kinds"] = [{"step": a, "since": t, "now": n, "out": M.problem_kinds(a, t, n)} for a in steps for n in (t, t + 24 * h - 1, t + 24 * h, t + 30 * d - 1, t + 30 * d)]
    ln = [{"listing": "a", "price": 30000, "qty_milli": 2000}, {"listing": "b", "price": 333, "qty_milli": 1500}]
    out["most_back"] = [{"lines": ln, "delivery": 1500, "already": b, "picked": p, "out": M.most_back(ln, 1500, b, p)} for b in (0, 60000, 62000) for p in (["a"], ["b"], ["a", "b"], [])]
    out["most_back_given"] = [{"lines": ln, "delivery": 1500, "already": sum(g.values()), "picked": p, "given": g, "out": M.most_back(ln, 1500, sum(g.values()), p, g)} for g in ({}, {"a": 60000}, {"a": 100, "b": 500}) for p in (["a"], ["b"], ["a", "b"])]
    out["spread_back"] = [{"lines": ln, "picked": p, "amount": n, "given": g, "out": M.spread_back(ln, p, n, g)} for g in ({}, {"a": 59990}) for p in (["a"], ["b"], ["a", "b"]) for n in (0, 100, 62000)]
    out["may_return"] = [{"rule": r, "category": c, "received": t, "now": n, "out": M.may_return(r, c, t, n)} for r in (None, {"days": 14, "who_pays": "shop"}, {"days": 0, "who_pays": "shop"}, {"days": 366, "who_pays": "buyer"}, {"days": 14, "who_pays": "friend"}) for c in ("electronics", "restaurants", "courses") for n in (t, t + 14 * d - 1, t + 14 * d)]
    out["review"] = [{"stars": n, "text": x, "out": M.review_problem(n, x)} for n, x in ((5, ""), (0, ""), (6, ""), (3, "Fresh, 2 kg for 5000"), (4, "me@shop.example"), (4, "Call 0788 123 456"), (4, "٠٧٨٨١٢٣٤٥٦"), (4, "see www.x.example"), (1, "a" * 1000), (1, "a" * 1001), (1, "\U0001F600" * 1000))]
    out["may_review"] = [{"step": a, "received": t, "now": n, "out": M.may_review(a, t, n)} for a in ("received", "ready") for n in (t, t + 90 * d - 1, t + 90 * d)]
    out["regular_day"] = [{"first": f, "every": e, "n": n, "out": M.regular_day(f, e, n)} for f in (20848, 20849, 21243, 21244) for e in M.REGULAR["every"] for n in (0, 1, 2, 11, 12, 25)]
    out["regular_price"] = [{"price": p, "off": b, "out": M.regular_price(p, b)} for p in (0, 10, 333, 30000) for b in (0, 500, 1250, 5000)]
    out["regular_most"] = [{"total": n, "pct": c, "out": M.regular_most(n, c)} for n in (58000, 15) for c in M.REGULAR["most_choices_pct"]]
    out["may_repeat"] = [{"items": [{"category": c} for c in x], "out": M.may_repeat([{"category": c} for c in x])} for x in (["pantry"], ["pantry", "lessons"], ["courses"], [])]
    out["shop_next"] = [{"step": a, "way": w, "out": M.shop_next(a, w)} for a in steps for w in M.MARKET["ways"]]
    out["per_hundred"] = [{"part": a, "whole": b, "out": M.per_hundred(a, b)} for a, b in ((0, 0), (1, 4), (1, 5), (3, 40), (7, 6), (6, 6), (1, 3000))]
    out["change"] = [{"now": a, "before": b, "out": M.change(a, b)} for a, b in ((9, 4), (9, 5), (0, 8), (3, 8), (13, 8), (8, 8), (200, 7))]
    whole = {"category": "pantry", "in_stock": True, "text": "Long grain rice from Bugarama, cleaned and packed this week. Keeps for a year in a dry place.", "pictures": 3, "ways": ["pickup", "delivery"], "unit": {"qty_milli": 1000, "per": "kg"}, "seen": 400, "orders": 40, "problems": {}}
    out["coach"] = [{"facts": {**whole, **c}, "out": M.coach({**whole, **c})} for c in ({}, {"in_stock": False, "pictures": 0, "text": " ", "unit": None}, {"pictures": 1, "text": "Rice", "unit": None, "ways": ["pickup"]}, {"seen": 49, "orders": 0}, {"seen": 50, "orders": 0}, {"seen": 400, "orders": 7}, {"seen": 400, "orders": 8},
                     {"seen": None, "orders": 0}, {"problems": {"damaged": 3, "wrong_item": 3}}, {"problems": {"damaged": 2, "wrong_item": 4}}, {"problems": {"damaged": 2}}, {"category": "lessons", "ways": ["online"], "unit": None}, {"text": "米" * 80}, {"text": "🍚" * 79})]
    ch = lambda i, pick, price=2000, stock=True, live=True: {"id": i, "group": "g1", "title": "Shirt", "pick": pick, "price": price, "in_stock": stock, "live": live, "shop": "s", "name": i, "category": "fashion", "currency": "KES", "listed": 1}
    shirts = [ch("a", {"size": "M", "colour": "Blue"}), ch("b", {"size": "L", "colour": "Blue"}, 2200), ch("c", {"size": "S", "colour": "Blue"}, 2000, False), ch("d", {"size": "M", "colour": "Red"}, 1800), ch("e", {"size": "XL", "colour": "Red"}, 2500), ch("f", {"size": "XS", "colour": "Red"}, 100, True, False)]
    out["shop_offers"] = offer_cases()
    from core import market_talk as MT
    from core import market_times as MI
    week = {str(d): [[540, 780], [840, 1080]] for d in range(1, 6)}; T1 = {"hours": {**week, "6": [[600, 720]]}, "slot": 60, "ahead": 3, "lead": 90}; day = 20816
    bad = [{**T1, "hours": {}}, {**T1, "hours": {"1": [[540, 540]]}}, {**T1, "hours": {"8": [[1, 2]]}}, {**T1, "hours": {"1": [[540, 700], [600, 800]]}}, {**T1, "hours": {"7": [[0, 1441]]}}, {**T1, "slot": 45}, {**T1, "ahead": 5}, {**T1, "lead": 3000}, {**T1, "most": 0}]
    out["times"] = {"times": T1, "day": day, "weekday": MI.weekday(day), "problems": [{"in": x, "out": MI.times_problem(x)} for x in [T1, {**T1, "most": 2}, *bad]],
                    "away": [{"in": a, "out": MI.away_problem(a, day), "back": [MI.back_on(a, d) for d in range(day - 1, day + 4)]} for a in ({"from": day, "to": day + 1}, {"from": day - 3, "to": day}, {"from": day - 9, "to": day - 2}, {"from": day + 2, "to": day + 1}, {"from": day, "to": day + 90}, {"from": day + 400, "to": day + 401})],
                    "slots": [{"away": a, "minute": m, "most": n, "taken": k, "out": MI.slots({**T1, **({"most": n} if n else {})}, a, day, m, k)} for a, m, n, k in ((None, 0, None, {}), (None, 700, None, {}), ({"from": day, "to": day + 1}, 700, None, {}), (None, 1200, 2, {f"{day + 1}:540": 2, f"{day + 1}:600": 1}))],
                    "change": [{"step": a, "pay": b, "paid": c, "total": d, "out": MI.change_answer(a, b, c, d)} for a, b, c, d in (("placed", "online", 1000, 800), ("placed", "online", 1000, 1000), ("placed", "online", 1000, 1200), ("placed", "cash", 0, 1200), ("accepted", "cash", 0, 100))],
                    "words": [{"note": a, "gift": b, "out": MI.words_problem(a, b)} for a, b in (("", ""), ("x" * 201, ""), ("x" * 200, "y" * 201), ("  " + "x" * 200, "😀" * 200))]}
    revs = [{"id": f"r{i}", "stars": s, "at": a, "pictures": p} for i, (s, a, p) in enumerate(((5, 10, 0), (1, 20, 2), (3, 20, 0), (5, 30, 1), (4, 5, 0), (1, 20, 0)))]; ask = [{"id": i, "at": a, "answers": [{}] * n} for i, a, n in (("a", 5, 0), ("b", 9, 0), ("c", 1, 2), ("d", 1, 1), ("e", 7, 1))]
    out["talk"] = {"reviews": revs, "spread": MT.spread(revs), "pick": [{"sort": s, "stars": n, "pictures": p, "out": MT.pick(revs, s, n, p)} for s in ("newest", "highest", "lowest") for n, p in ((0, False), (5, False), (1, True), (2, False))],
                   "words": [{"text": t, "kind": k, "out": MT.words_problem(t, k)} for t, k in (("Is it cotton?", "question"), ("  Hi ", "question"), ("Yes", "answer"), ("", "answer"), ("Call me on 0712 345 678", "question"), ("See www.example.com", "answer"), ("Écrivez à a@b.co", "answer"), ("x" * 301, "question"), ("x" * 500, "answer"), ("😀" * 5, "question"))],
                   "questions": ask, "order": MT.order(ask)}
    out["item_choices"] = {
        "group": shirts, "rows": [{"here": x["id"], "out": MC.rows(shirts, x)} for x in shirts[:5]], "card": [{"ids": i, "out": MC.card([x for x in shirts if x["id"] in i])} for i in (["a", "b", "c", "d", "e", "f"], ["c"], ["c", "f"])],
        "order": [{"in": v, "out": MC.in_order(v)} for v in (["L", "s", "XXL", "M"], ["42", "38,5", "38", "9.5"], ["500 ml", "1 l", "250 ml"], ["Red", "Blue"], ["10", "Large"])],
        "problems": [{"kinds": k, "picks": p, "out": MC.problem(k, p)} for k, p in ((["size"], [{"size": "M"}, {"size": "L"}]), ([], [{}]), (["size", "size"], [{"size": "M"}]), (["taste"], [{"taste": "x"}]), (["size"], []), (["size", "colour"], [{"size": "M"}]), (["size"], [{"size": "M"}, {"size": " m "}]), (["size"], [{"size": "x" * 31}]), (["size"], [{"size": str(n)} for n in range(101)]))],
        "charts": [{"chart": c, "out": MC.chart_problem(c, ["M", "L"])} for c in ({"measures": ["chest", "length"], "rows": {"M": [980, 700], "l": [1040, 720]}}, {"measures": [], "rows": {}}, {"measures": ["chest"], "rows": {}}, {"measures": ["chest"], "rows": {"XL": [1]}}, {"measures": ["chest"], "rows": {"M": [0]}}, {"measures": ["chest"], "rows": {"M": [1, 2]}})],
        "measured": [{"mm": n, "unit": u, "out": MC.measured(n, u)} for n in (1, 980, 1040, 3000) for u in ("cm", "in")],
        "fit": [{"counts": c, "out": MC.fit(c)} for c in ({}, {"right": 4}, {"right": 3, "small": 2}, {"right": 2, "small": 3}, {"large": 3, "small": 3}, {"large": 5, "right": 5})],
        "exchange": [{"to": x, "paid": p, "qty_milli": q, "free": f, "out": MC.exchange_problem(shirts[0], p, next(y for y in shirts if y["id"] == x), q, f)} for x, p, q, f in (("d", 2000, 1000, None), ("b", 2000, 1000, None), ("c", 2000, 1000, None), ("a", 2000, 1000, None), ("f", 2000, 1000, None), ("d", 2000, 2000, 1000), ("b", 2200, 1000, 1000))]}
    held = ["Our blog", "Straße"]
    out["links"] = [{"held": h, "name": n, "address": a, "out": M.link_problem(h, n, a), "kept": M.link_address(a)} for h, n, a in (
        (held, "Our videos", "https://videos.example/kitchen"), (held, "Our videos", "  videos.example/kitchen "), (held, "our BLOG", "https://a.example"), (held, "STRASSE", "https://a.example"), (held, " ", "https://a.example"), (held, "x" * 41, "https://a.example"), (held, "é" * 40, "https://a.example"),
        (held, "Plain", "http://a.example"), (held, "Script", "javascript:alert(1)"), (held, "Mail", "mailto:a@a.example"), (held, "Alone", "localhost"), (held, "Port", "a.example:8443/x"), (held, "Gap", "https://a.example/a b"), (held, "Twin", "https://lynkornni.com/pay"), (held, "Twin", "https://user@a.example"),
        (held, "Pay", "https://pay.lynkomni.com/l/LOPAY-1"), (held, "Private", "https://account.lynkomni.com/orders"), (held, "Long", "https://a.example/" + "a" * 300), (held, "Empty", ""), ([str(i) for i in range(10)], "One more", "https://a.example"), ([], "رابط", "https://a.example"))]
    out["coach_words"] = [{"looked": a, "names": b, "out": M.coach_words(a, b)} for a, b in ((["rice", "basmati rice", "oil", "sugar", "salt", "tea"], ["Rice 1 kg", "Sunflower oil"]), (["Crème"], ["creme brulee"]), (["рис"], ["Рис 1 кг"]), ([], ["Rice"]), (["!!"], []), (["rice"], []))]
    ways = {"delivery": "Delivery", "pickup": "Pickup", "at_business": "At the business"}
    asks = [("I would like rice for the week, up to 1,000", 2), ("rice 5 kg", 2), ("rices and headphones under 2 500", 2), ("Delivery of rice for 420.50", 2), ("rice 300", 2), ("chicken, rice and a guitar", 2), ("something nice", 2), ("", 2), ("rice 5000", 0),
            ("rice 10.5", 0), ("อยากกินไอศกรีมมะพร้าว 45", 2), ("борщ до ٤٥٠", 2), ("rice 1.500", 0), ("PANTRY", 2), ("rice 0", 2), ("headphones 25", 2)]
    out["codes"] = [{"text": x, "out": M.product_code(x)} for x in ("4006381333931", "4006381333932", "0 36000-29145 2", "036000291452", "96385074", "٤٠٠٦٣٨١٣٣٣٩٣١", "", None, "rice", "00000000", "10012345000017", "400638133393\u00b2")]
    out["item_parts"] = [{"slug": readable(n), "id": "LOLST-7710-7148-3826", "part": item_part(n, "LOLST-7710-7148-3826")} for n in ("Рис 1 кг", "Crème brûlée", "!!!")]
    out["item_ids"] = [{"part": p, "out": item_id(p)} for p in ("ris-1-kg-LOLST-7710-7148-3826", "lolst-7710-7148-3826", "x--LOLST-7710-7148-3826", "LOLST-7710-7148-382", "rice", "", "LOLST-7710-7148-3826-x", "../LOLST-7710-7148-3826")]
    coded = [{**x, "code": c} for x, c in zip(GOODS, ("04006381333931", None, "4006381333931"))]
    out["find_code"] = [{"query": q, "goods": coded, "out": M.find(coded, q)} for q in ("4006381333931", "96385074", "400638133393")]
    def drawn(kind, r, g, b, w=40, h=36, back=(240, 236, 228), at=(8, 6)):          # small pictures worked out from numbers, so every language draws the same
        px = []
        for y in range(h):
            for x in range(w):
                u, v = x - at[0], y - at[1]
                on = (0 <= u < 22 and 0 <= v < 24) if kind == "box" else (u - 11) ** 2 + (v - 11) ** 2 < 121 if kind == "round" else 0 <= u < 26 and 0 <= v < 22 and u >= v
                c = (r, g, b) if on else back
                px += [max(0, min(255, k + (x * 7 + y * 5) % 9 - 4)) for k in (c if not (on and v in (9, 10, 11)) else (235, 235, 235))]
        return {"w": w, "h": h, "rgb": bytes(px).hex()}
    rgba = lambda p: b"".join(bytes.fromhex(p["rgb"])[i:i + 3] + b"\xff" for i in range(0, p["w"] * p["h"] * 3, 3))
    pics = [drawn("box", 200, 40, 40), drawn("box", 170, 34, 34, 48, 40, (200, 200, 200), (14, 9)), drawn("round", 40, 80, 190), drawn("wedge", 40, 150, 70), drawn("round", 30, 30, 34), drawn("box", 240, 236, 228), {"w": 9, "h": 8, "rgb": "10" * 216}, {"w": 7, "h": 9, "rgb": "10" * 189}, drawn("round", 220, 190, 40, 200, 110, (250, 250, 250), (60, 30))]
    looks = [PL.look(p["w"], p["h"], rgba(p)) for p in pics]; real = [k for k in looks if k]
    out["looks"] = [{"picture": p, "out": k} for p, k in zip(pics, looks)]
    out["apart"] = [{"a": a, "b": b, "out": PL.apart(a, b)} for a in real for b in real]
    sold = [{"id": f"L{i}", "category": "clothing", "live": i != 2, "looks": [k]} for i, k in enumerate(real)]
    out["alike"] = [{"mine": k, "sold": sold, "out": PL.alike(k, sold, lambda x: x["live"])} for k in [*real, None]]
    local = [("米 1 キロ", "1週間分のお米、5000まで"), ("米 1 キロ", "3キロの米"), ("食用油 1 リットル", "食用油 1 リットル"), ("大米 1 公斤", "5公斤大米，100以内"), ("சமையல் எண்ணெய் 1 லி", "சமையல் எண்ணெய் 1 லி, 500 வரை"), ("אורז 1 ק״ג", "אורז 2 ק״ג"), ("चावल 1 किलो", "5 किलो चावल"),
             ("샘플: 쌀 1킬로그램", "쌀 1킬로그램, 10 이하"), ("유기농 쌀 포대", "쌀을 5000까지"), ("Milk 500ml tea", "tea"), ("Rice 1 kg", "2 lb of rice for 9 pounds"), ("iPhone 15 case", "case"), ("ข้าว 5 กก.", "ข้าว5กก.ไม่เกิน200"), ("Reis 1 Kilogramm", "2 Kilogramm Reis")]
    out["help_local"] = [{"name": n, "text": s, "out": M.help_read(s, [{**GOODS[0], "name": n}], {}, {}, 2)} for n, s in local]
    out["help"] = [{"text": s, "decimals": d, "read": r, "out": {c: M.help_suggest(GOODS, r, c, LABELS) for c in ("KES", "USD")}} for s, d in asks for r in (M.help_read(s, GOODS, LABELS, ways, d),)]
    out["help_ways"] = ways
    out["help_say"] = [{"q": q, "text": x, "out": M.help_say(q, x)} for q, x in (("Does it come with a case?", "New, with a case. One year of warranty! Black."), ("warranty and case and black", "New, with a case. One year of warranty! Black."), ("Is it blue?", "Black."), ("มะพร้าว", "ทำจากมะพร้าวสด"), ("", "Black."), ("case", ""))]
    out["help_value"] = [{"id": x["id"], "out": M.help_value(x, GOODS)} for x in GOODS]
    kl = {"damaged": "It came damaged", "wrong_item": "It is the wrong item", "missing_items": "Something is missing", "not_arrived": "It did not arrive"}
    hl = [{"listing": "a", "name": "Rice 5 kg"}, {"listing": "b", "name": "Headphones"}]
    out["help_report"] = {"lines": hl, "labels": kl, "cases": [{"text": s, "out": M.help_report(s, hl, list(kl), kl)} for s in ("The headphones came damaged", "The rice is missing", "I am not happy", "", "wrong and damaged", "The rice and the headphone are the wrong item")]}
    from core import market_abroad as MA
    ro = lambda to, fee=1500, more=500, d=(6, 12): {"to": to, "fee": fee, "more": more, "days": list(d)}; fa = lambda **k: {"what": "Cotton shirt", "origin": "KE", "grams": 250, "code": "6105.10", **k}
    co = {"duty": 500, "tax": 1800, "clearance": 100}
    out["abroad"] = {"rows": [{"rows": r, "home": "KE", "out": MA.rows_problems(r, "KE")} for r in ([], [ro("FR"), ro("DE", 0, 0, (1, 90))], [ro("KE"), ro("FR"), ro("FR"), ro("fr"), ro("US", None), ro("IT", 5, None), ro("ES", d=(0, 4)), ro("PT", d=(5, 4)), ro("SE", d=(5, 91))])],
                     "facts": [{"category": c, "facts": f, "out": MA.facts_problems(c, f)} for c, f in (("fashion", fa()), ("fashion", fa(code="")), ("pantry", fa()), ("fashion", fa(what=" a ", origin="Kenya", grams=0, code="12 34")), ("fashion", fa(what="x" * 121, grams=30001, code="61051x")))],
                     "fee": [{"row": r, "lines": l, "grams": MA.weight(l), "out": MA.fee(r, MA.weight(l))} for r in ({"fee": 1500, "more": 500},) for l in ([{"grams": 250, "qty_milli": 1000}], [{"grams": 250, "qty_milli": 4000}], [{"grams": 250, "qty_milli": 4001}], [{"grams": 1001, "qty_milli": 2000}, {"grams": 1, "qty_milli": 500}])],
                     "totals": [{"goods": 10000, "fee": 1500, "costs": co, "out": MA.totals(10000, 1500, co)}]}
    from core import market_page as MG
    lab = {k: k.title() for k in MG.R["details"]}; det = {"made_of": " Cotton  and linen ", "care": "Wash at 30", "size": ""}; pr = lambda *a: {"head": a[0], "text": a[1], "picture": a[2]}
    out["page"] = {"missing": [{"category": c, "details": d, "out": MG.missing(c, d)} for c, d in (("fashion", det), ("pantry", {}), ("courses", {"use": "x"}), ("nothing", {}))],
                   "problems": [{"details": d, "parts": p, "pictures": ["p1", "p2"], "out": MG.page_problems(d, p, ["p1", "p2"])} for d, p in ((det, [pr("How it is made", "By hand", None), pr("Look", "", "p2")]), ({"colour": "x", "care": "a" * 161, "origin": "call +254 712 345 678"}, [pr("", "x", None), pr("Head", "", None), pr("Head", "x", "p9"), pr("h" * 61, "x", None), pr("Mail", "me@shop.example", None), pr("ok", "ok", None)]))],
                   "draft": [{"name": n, "details": d, "labels": lab, "out": MG.draft(n, d, lab)} for n, d in (("Shirt", det), ("Shirt", {}), ("", det), ("N", {k: "é" * 160 for k in MG.R["details"]}))],
                   "version": [{"v": v, "name": "Rice", "pictures": ["p1", "p2"], "out": MG.version_problem(v, "Rice", ["p1", "p2"])} for v in ({"what": "name", "name": "Long rice"}, {"what": "name", "name": " Rice "}, {"what": "name", "name": ""}, {"what": "picture", "picture": "p2"}, {"what": "picture", "picture": "p1"}, {"what": "price"})],
                   "turn": [{"started": 1000, "now": 1000 + 3600 * h, "out": MG.turn(1000, 1000 + 3600 * h)} for h in (-1, 0, 1, 2, 23, 24, 25, 48)],
                   "compare": [{"a": {"seen": a, "orders": b}, "b": {"seen": c, "orders": d}, "out": MG.compare({"seen": a, "orders": b}, {"seen": c, "orders": d})} for a, b, c, d in ((99, 5, 400, 40), (400, 20, 400, 24), (400, 20, 400, 44), (1000, 90, 1000, 40), (200, 0, 200, 0), (100, 100, 100, 100))]}
    from core import market_pay as MP
    po = [{"id": "p1", "expected_on": "2026-12-01", "amount": 9350, "currency": "KES", "state": "arrived", "day": "2026-12-01"}, {"id": "p2", "expected_on": "2026-12-08", "amount": 4000, "currency": "KES", "state": "late", "day": "2026-12-08"}]
    pl = [{"ref": "a", "amount": 10000, "provider_fee": 150, "lynkomni_part": 500, "payout": "p1"}, {"ref": "b", "amount": 5000, "provider_fee": 75, "lynkomni_part": 250, "payout": "p2"}, {"ref": "x", "amount": 700, "provider_fee": 0, "lynkomni_part": 0, "payout": "p2"}, {"ref": "c", "amount": 300, "provider_fee": 5, "lynkomni_part": 15, "payout": None}]
    oo = [{"ref": "a", "order": "o1", "paid": 10000}, {"ref": "b", "order": "o2", "paid": 5000}, {"ref": "c", "order": "o3", "paid": 300}, {"ref": None, "order": "o4", "paid": 900}]
    out["payouts"] = [{"payouts": a, "lines": b, "orders": c, "out": MP.payout_orders(a, b, c)} for a, b, c in ((po, pl, oo), ([], pl, oo), (po, [], []))]
    out["paying"] = {"company": [{"name": n, "number": x, "out": MP.company_problem(n, x)} for n, x in (("Kilimo Foods Ltd", "P051234567X"), ("Kilimo", ""), ("K", "1"), ("  a  ", ""), ("x" * 121, ""), ("Foods", "12-345/6.7 8"), ("Foods", "<b>"), ("Foods", "1" * 31), ("Foods", "1--2"), ("食品", "九一"))],
                     "back": [{"amount": a, "left": b, "out": MP.back_split(a, b)} for a, b in ((500, 1000), (500, 200), (500, 0), (0, 5), (500, -3))],
                     "spread": [{"off": a, "values": v, "out": MP.spread(a, v)} for a, v in ((500, [1000, 1000]), (100, [333, 333, 334]), (5, [1, 1, 1, 9]), (900, [100, 200]), (7, [0, 0]), (0, [5]), (299, [1, 298, 700]))]}
    from core import market_ahead as MA
    w3 = [{"id": "a", "at": 5, "qty_milli": 2000}, {"id": "b", "at": 3, "qty_milli": 3000}, {"id": "c", "at": 9, "qty_milli": 1000}, {"id": "d", "at": 3, "qty_milli": 1000}]
    out["ahead"] = {"not_yet": [{"day": d, "today": 100, "out": MA.not_yet(d, 100)} for d in (None, 99, 100, 101)], "day": [{"day": d, "today": 100, "moved": m, "out": MA.day_problem(d, 100, m)} for d, m in ((101, False), (100, False), (100, True), (99, True), (465, False), (466, False), (1.5, False))],
                    "price": [{"asked": a, "now": b, "out": MA.price(a, b)} for a, b in ((500, 700), (500, 300))], "serve": [{"waiting": w3, "free": f, "out": MA.serve(w3, f)} for f in (None, 0, 3000, 3999, 4000, 6500, 9000)]}
    so = [{"step": st, "late": l, "problem": p} for st, l, p in (("received", True, False), ("received", False, True), ("received", False, False), ("received", False, False), ("received", True, True), ("refused", False, False), ("lapsed", False, False), ("placed", False, False))]
    out["standing"] = [{"orders": x, "out": M.standing(x)} for x in ([], so[:4], so[:5], so)]
    from core import market_items as MIT
    good = {"name": "Tea", "category": "pantry", "price": 500}
    its = [good, {}, {**good, "name": "x" * 121}, {**good, "price": 0}, {**good, "price": 1.5}, {**good, "on_hand_milli": -1}, {**good, "on_hand_milli": 0, "unit": {"qty_milli": 500, "per": "kg"}}, {**good, "unit": {"qty_milli": 0, "per": "kg"}}, {**good, "unit": {"qty_milli": 5, "per": "oz"}}, {**good, "ways": ["pickup"]}, {**good, "ways": []}, {**good, "ways": ["online"]}, {**good, "code": "123"}, {**good, "code": "5901234123457"}, {**good, "text": "y" * 2001}, {**good, "category": "moon", "price": None}]
    ix = [{"id": "a", "price": 1000, "live": True, "on_hand_milli": 5000}, {"id": "b", "price": 1, "live": False, "on_hand_milli": None}, {"id": "c", "price": 333, "live": True, "on_hand_milli": 0}]
    ch = [{"what": "percent", "by": 10}, {"what": "percent", "by": -15}, {"what": "percent", "by": 0}, {"what": "percent", "by": 91}, {"what": "percent", "by": 1.5}, {"what": "amount", "by": -500}, {"what": "amount", "by": 7}, {"what": "amount"}, {"what": "stock", "by": 0}, {"what": "stock", "by": None}, {"what": "stock", "by": -1}, {"what": "on"}, {"what": "off"}, {"what": "gone"}]
    out["items"] = {"one": [{"item": x, "out": MIT.item_problems(x)} for x in its], "rows": {"rows": [good, {**good, "name": " tea "}, {**good, "category": "drinks"}, {}, {**good, "name": "Rice"}], "out": MIT.rows_problems([good, {**good, "name": " tea "}, {**good, "category": "drinks"}, {}, {**good, "name": "Rice"}])},
                    "changes": [{"change": c, "why": MIT.change_problem(c), "out": None if MIT.change_problem(c) else [MIT.changed(x, c) for x in ix]} for c in ch], "goods": ix}
    from core import market_around as MR
    ag = [{"id": i, "category": c, "price": p, "currency": cu, "live": True, "in_stock": st, "listed": li, **k} for i, c, p, cu, st, li, k in (
        ("a", "pantry", 300, "KES", True, 1, {"unit": {"qty_milli": 1000, "per": "kg"}, "stars_sum": 45, "reviews": 10}), ("b", "pantry", 1200, "KES", True, 2, {"unit": {"qty_milli": 5000, "per": "kg"}}), ("c", "pantry", 900, "KES", True, 3, {"stars_sum": 48, "reviews": 10}),
        ("d", "pantry", 500, "KES", True, 4, {"unit": {"qty_milli": 1000, "per": "l"}, "ways": ["pickup"]}), ("e", "pantry", 100, "KES", False, 5, {}), ("f", "pantry", 100, "USD", True, 6, {}), ("g", "drinks", 200, "KES", True, 7, {}), ("h", "drinks", 200, "KES", True, 8, {}),
        ("i", "fresh_food", 200, "KES", True, 9, {"group": "z"}), ("j", "fresh_food", 150, "KES", True, 10, {"group": "z"}), ("k", "pantry", 2500, "KES", True, 2, {}), ("l", "fashion", 100, "KES", True, 2, {}), ("m", "fashion", 100, "KES", True, 2, {}))]
    out["around"] = {"goods": ag, "topics": [{"id": t["id"], "out": MR.topic(ag, t["id"])} for t in MR.R["topics"]], "guide": [{"category": c, "currency": cu, "band": b, "way": w, "out": MR.guide(ag, c, cu, b, w)} for c, cu, b, w in (
        ("pantry", "KES", None, None), ("pantry", "KES", 0, None), ("pantry", "KES", 1, None), ("pantry", "KES", 2, None), ("pantry", "KES", 9, None), ("pantry", "KES", None, "pickup"), ("pantry", "KES", 0, "online"), ("pantry", "USD", None, None), ("fashion", "KES", None, None), ("drinks", "KES", None, None))],
        "bands": [{"prices": p, "out": MR.bands([{"id": str(i), "price": x} for i, x in enumerate(p)])} for p in ([1, 2, 3], [1, 1, 1, 1], [1, 1, 1, 9], [1, 9, 9, 9], [1, 2, 3, 4], [5, 4, 3, 2, 1, 6, 7], list(range(100, 1000, 100)))]}
    from core import market_carry as MCA
    ten = [{"by": b, "line": l} for _ in range(5) for b, l in (("carrier", "here"), ("carrier", "gate"))]
    out["carry"] = [{"by": b, "line": l, "step": st, "said": h, "out": MCA.line_problem(b, l, st, h)} for b, l, st, h in (("carrier", "here", "on_the_way", []), ("buyer", "here", "on_the_way", []), ("shop", "here", "on_the_way", []), ("buyer", "coming", "ready", []), ("carrier", "here", "on_the_way", ten[:1]),
                    ("carrier", "here", "on_the_way", ten[:1] + [{"by": "buyer", "line": "coming"}]), ("buyer", "coming", "on_the_way", ten), ("carrier", "late", "on_the_way", ten), ("carrier", "late", "on_the_way", ten[:9]))]
    from core import market_helps as MH
    hg = [{"id": i, "name": n, "title": t, "group": g, "category": c, "shop": sh, "price": 100, "currency": "KES", "live": True, "in_stock": st, "listed": li} for i, n, t, g, c, sh, st, li in (
        ("a", "Rice 5 kg", None, None, "pantry", "s", True, 1), ("b", "Red rice", None, None, "pantry", "s", True, 5), ("c", "Shirt (M, Blue)", "Shirt", "g", "fashion", "s", True, 2), ("d", "Shirt (L, Blue)", "Shirt", "g", "fashion", "s", True, 3),
        ("e", "Rice cooker", None, None, "electronics", "z", False, 9), ("f", "RED RICE", None, None, "pantry", "z", True, 4), ("g", "มะพร้าวน้ำหอม", None, None, "pantry", "z", True, 4), ("h", "Ricé pudding", None, None, "pantry", "z", True, 2))]
    hg = [{k: v for k, v in x.items() if v is not None} for x in hg]; hl2 = {"pantry": "Pantry", "fashion": "Fashion", "electronics": "Electronics"}
    wine = next(c for c, x in M.MARKET["categories"].items() if x.get("rules")); own = [x for x in hg if x["shop"] == "s"] + [{**hg[0], "id": "w", "name": "Wine", "category": wine}]
    pairs = [{**hg[0], "goes": ["b", "c", "e", "x", "f"]}, *hg[1:]]
    out["helps"] = {"goods": hg, "labels": hl2, "own": own, "pairs": pairs,
                    "suggest": [{"typed": q, "out": MH.suggest(hg, q, hl2)} for q in ("ri", "r", "", "rice re", "shirt", "pan", "พร้าว", "พ", "cooker", "fash", "!!", "e" * 200)],
                    "problems": [{"item": i, "ids": x, "out": MH.goes_problem(own, i, x)} for i, x in (("a", ["b", "c"]), ("a", []), ("a", ["a"]), ("a", ["b", "b"]), ("c", ["d"]), ("a", ["z"]), ("q", []), ("a", ["w"]), ("w", ["a"]), ("a", ["b", "c", "d", "w", "a"]))],
                    "goes": [{"item": i, "out": MH.goes(pairs, i)} for i in ("a", "b", "nobody")]}
    out["fewer"] = [{"n": n, "out": M.fewer(n)} for n in (0, 1, 4, 5)]
    return out


def files():
    reg = {k: v for k, v in M.MARKET.items() if k not in ("version", "agreed", "description", "rule")}
    ts = "// GENERATED by tools/market_vectors.py from catalog/market.v1.json. Do not edit by hand.\nexport const MARKET = " + json.dumps(reg, ensure_ascii=False, separators=(",", ":")) + " as const;\n"
    carry = "// GENERATED by tools/market_vectors.py from catalog/market.v1.json. Do not edit by hand.\nexport const CARRY = " + json.dumps({k: v for k, v in M.MARKET["carry"].items() if k != "note"}, separators=(",", ":")) + " as const;\n"
    return {os.path.join(ROOT, "ts", "src", "market.generated.ts"): ts, os.path.join(ROOT, "ts", "src", "marketcarry.generated.ts"): carry,
            os.path.join(ROOT, "contract", "vectors", "market.v1.json"): json.dumps(vectors(), ensure_ascii=False, indent=1) + "\n"}


if __name__ == "__main__":
    stale = []
    for path, text in files().items():
        old = open(path, encoding="utf-8").read() if os.path.isfile(path) else None
        if old != text:
            stale.append(os.path.relpath(path, ROOT))
            if "--check" not in sys.argv:
                with open(path, "w", encoding="utf-8") as f:
                    f.write(text)
                print("wrote", os.path.relpath(path, ROOT))
    if stale and "--check" in sys.argv:
        sys.exit("out of date, run python3 tools/market_vectors.py: " + ", ".join(stale))
