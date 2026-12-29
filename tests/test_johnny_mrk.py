"""Johnny's MRK-01 to MRK-27 (section 7, beat the leader for LynkMarket): twenty-seven difficult days in a marketplace, on LynkMarket's real
engine, used on its own. Johnny works at Microsoft; the shops, buyers and figures are invented samples in US cents. Every expected figure
is worked by hand beside it (TST-001)."""
import json, os, unittest, uuid
from core import market as M
from services.assist_market import MarketAssist
from tests._signup import confirm_contacts
from tests.test_picture_search import RED, seen, thing

T0, MIN, H, D = 1_800_000_000, 60, 3600, 86400          # 15 January 2027, 08:00 UTC
DAY0 = T0 // D


class Mrk(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k = self.p.market; self.n = 0

    def shop(self, name="Contoso Shop", own=("fixed", 500), **k):
        m = str(uuid.uuid4()); self.p.business.create(m, name, "shop", "XX", "USD", now=T0)
        self.k.set_shop(m, own={"rule": own[0], "fee": own[1], "by": "own_rider"} if isinstance(own, tuple) else own, **{"show_offers": True, "returns": {"days": 30, "who_pays": "shop"}, **k}); return m
    def item(self, m, name, price, stock=None, category="pantry", **k): return self.k.put(m, name, category, price, on_hand_milli=stock, now=k.pop("now", T0), **k)
    def buy(self, who, m, items, total, way="pickup", pay="online", now=T0, key=None, **k):
        self.n += 1; return self.k.order(who, m, [{"listing": i, "qty_milli": q} for i, q in items], way, pay, total, key or f"k{self.n}", now=now, **k)
    def done(self, who, m, items, total, way="pickup", pay="online", now=T0, **k):
        """Ordered, paid, made ready and handed over on the buyer's code."""
        v = self.buy(who, m, items, total, way, pay, now, **k); self.assertNotIn("refused", v, v); o = v["order"]
        if pay == "online": self.assertEqual(self.k.provider_answer(v["payment"], True, now=now), "confirmed")
        for to in ("accepted", "ready") + (("on_the_way",) if way == "delivery" else ()): self.k.shop_moves(m, o, to, now=now)
        self.assertTrue(self.k.hand_over(m, o, self.k.hand_code(who, o), now=now)["ok"]); return o
    def of(self, m, kind): return [e["payload"] for e in self.p.c.store.of(m, kind)]
    def no(self, f, *a, **k):
        with self.assertRaises(ValueError) as e: f(*a, **k)
        return str(e.exception)

    def test_mrk_01_twenty_thousand_listings_and_money_never_moves_one(self):
        """200 shops with 100 items each. Every shop sells one Surface Mouse, at 2,000 + its number in cents."""
        shops = [self.shop(f"Shop {i}") for i in range(200)]
        for i, m in enumerate(shops):
            for j in range(100): self.item(m, "Surface Mouse" if j == 0 else f"Notebook {i} {j}", 2000 + i if j == 0 else 500 + j, category="electronics", now=T0 + i)
        all_ = list(self.k.listings.values()); self.assertEqual(len(all_), 20000)
        r = M.find(all_, "mouse", {"currency": "USD", "price_to": 2049}, "price_low"); self.assertEqual(len(r["ids"]), 50)               # 2,000 to 2,049: fifty
        self.assertEqual([self.k.listings[i]["price"] for i in r["ids"][:3]], [2000, 2001, 2002])
        self.assertEqual(self.k.listings[M.find(all_, "mouse", {}, "newest")["ids"][0]]["price"], 2199)          # the last shop listed it last
        paying = [{**x, "ads": 10 ** 9, "plan": "max"} for x in all_[:100]] + all_[100:]; self.assertEqual(M.find(paying, "mouse", {}, "best"), M.find(all_, "mouse", {}, "best"))          # what a shop pays changes nothing

    def test_mrk_02_one_order_however_often_the_button_is_tapped(self):
        m = self.shop(); a = self.item(m, "Keyboard", 4999, 5000, "electronics"); v = [self.buy("ana", m, [(a, 2000)], 9998, key="tap") for _ in range(6)]             # 2 x 49.99
        self.assertEqual(len({x["order"] for x in v}), 1); self.assertEqual(len(self.of(m, "MarketPaymentAsked")), 1); [self.k.provider_answer(v[0]["payment"], True, now=T0) for _ in range(3)]
        self.assertEqual(self.k.listings[a]["on_hand_milli"], 3000); self.assertEqual(self.k.view("ana", v[0]["order"])["paid"], 9998)
        self.k.put(m, "Keyboard", "electronics", 5499, on_hand_milli=3000, listing=a, now=T0); self.assertEqual(self.buy("ana", m, [(a, 1000)], 4999), {"refused": "price_changed", "total": 5499, "currency": "USD"})
        self.assertEqual(len(self.k.orders), 1)

    def test_mrk_03_three_left_and_ten_people(self):
        """Three are left. The first three hold them, seven hear it at once, one payment fails and only then may the next person have it."""
        m = self.shop(); a = self.item(m, "Xbox Controller", 5999, 3000, "electronics"); v = [self.buy(f"b{i}", m, [(a, 1000)], 5999) for i in range(10)]
        self.assertEqual([x.get("refused") for x in v], [None] * 3 + ["out_of_stock"] * 7); self.assertEqual({x["left_milli"] for x in v[3:]}, {0})
        self.k.provider_answer(v[0]["payment"], True, now=T0); self.k.provider_answer(v[1]["payment"], False, now=T0); late = self.buy("b9", m, [(a, 1000)], 5999); self.assertNotIn("refused", late)
        self.k.provider_answer(v[2]["payment"], True, now=T0); self.k.provider_answer(late["payment"], True, now=T0); self.assertEqual(self.k.listings[a]["on_hand_milli"], 0); self.assertFalse(self.k.listings[a]["in_stock"])
        self.assertEqual(self.buy("b5", m, [(a, 1000)], 5999)["refused"], "out_of_stock")

    def test_mrk_04_money_that_arrives_too_late_goes_back(self):
        """The provider answers after an hour, when the last one was sold for cash: the buyer is owed all 120.00 and gets it."""
        m = self.shop(); a = self.item(m, "Headset", 12000, 1000, "electronics"); v = self.buy("ana", m, [(a, 1000)], 12000); self.k.tick(T0 + H)
        w = self.buy("ben", m, [(a, 1000)], 12000, pay="cash", now=T0 + H); self.assertNotIn("refused", w); self.k.provider_answer(v["payment"], True, now=T0 + H + MIN)
        x = self.k.view("ana", v["order"]); self.assertEqual((x["step"], x["why"], x["owed_back"]), ("lapsed", "out_of_stock", 12000)); self.assertEqual(self.k.listings[a]["on_hand_milli"], 0)
        r = self.k.refund(m, v["order"]); self.k.provider_answer(r, False); self.assertEqual(self.k.view("ana", v["order"])["refund"], "due"); self.k.provider_answer(self.k.refund(m, v["order"]), True); self.assertEqual(self.k.view("ana", v["order"])["refund"], "returned")

    def test_mrk_05_a_week_of_food_from_three_shops_to_the_cent(self):
        """Weighed goods round once a line, half up; each shop brings its own order at its own price."""
        a, b, c = self.shop("Market", ("fixed", 350)), self.shop("Bakery", {"rule": "distance", "base": 100, "per_km": 75, "most_metres": 8000, "by": "own_rider"}), self.shop("Dairy", {"rule": "fixed", "fee": 400, "free_from": 2000, "by": "own_rider"})
        tom, rice, bread, milk = self.item(a, "Tomatoes", 333), self.item(a, "Rice", 1299), self.item(b, "Bread", 275), self.item(c, "Milk", 199)
        q = lambda m, items, **k: self.k.quote(m, [{"listing": i, "qty_milli": n} for i, n in items], "delivery", now=T0, **k)
        x = q(a, [(tom, 1350), (rice, 2500)]); self.assertEqual((x["goods"], x["delivery"], x["total"]), (3698, 350, 4048))         # 449.55 -> 450; 3,247.5 -> 3,248; 450 + 3,248 = 3,698
        y = q(b, [(bread, 4000)], metres=3001); self.assertEqual((y["goods"], y["delivery"]), (1100, 400))                                  # 100 + 4 started kilometres x 75
        z, z2 = q(c, [(milk, 10000)]), q(c, [(milk, 11000)]); self.assertEqual((z["total"], z2["total"]), (2390, 2189))                          # 1,990 + 400; from 20.00 it is free
        self.assertEqual(x["total"] + y["total"] + z2["total"], 7737); self.assertEqual(q(b, [(bread, 1000)], metres=8001), {"why": "no_delivery", "closed": "too_far"})         # 4,048 + 1,500 + 2,189

    def test_mrk_06_a_matched_rider_and_who_pays_what(self):
        """The fee is 7.55: the shop pays 2.00 of it, the buyer 5.55, and LynkOmni's 10% (75.5 -> 76) is part of the fee, never on top."""
        from services.deliverers import verify_in_sandbox; verify_in_sandbox(self.p.deliverers, "fast", now=T0)
        m = self.shop(own=("fixed", 900), pays_up_to=200); a = self.item(m, "Desk Lamp", 3000, 5000, "electronics"); offers = [{"id": "fast", "verified": True, "fee": 755, "minutes": 20}, {"id": "cheap", "verified": False, "fee": 1}]
        o = self.done("ana", m, [(a, 1000)], 3555, "delivery", "cash", choice="fast", offers=offers); e = self.of(m, "MarketOrderReceived")[0]
        self.assertEqual((e["cash"], e["cash_owed_to_shop"], e["delivery_share"]), (3555, True, 76)); self.assertEqual(self.buy("ana", m, [(a, 1000)], 3001, "delivery", choice="cheap", offers=offers)["refused"], "no_delivery")          # not verified: never offered
        v = self.buy("ben", m, [(a, 1000)], 3555, "delivery", choice="fast", offers=offers); self.k.provider_answer(v["payment"], True, now=T0); [self.k.shop_moves(m, v["order"], s, now=T0) for s in ("accepted", "ready", "on_the_way")]
        self.k.shop_moves(m, v["order"], "failed", "buyer_away", T0); self.assertEqual((self.k.orders[v["order"]]["share"], self.k.view("ben", v["order"])["owed_back"], self.k.orders[o]["share"]), (0, 3555, 76))

    def test_mrk_07_nobody_collects_a_parcel_by_guessing(self):
        m = self.shop(); a = self.item(m, "Laptop", 129900, 1000, "electronics"); v = self.buy("ana", m, [(a, 1000)], 129900); o = v["order"]; self.k.provider_answer(v["payment"], True, now=T0); self.k.shop_moves(m, o, "accepted", now=T0)
        self.no(self.k.hand_code, "ana", o); self.k.shop_moves(m, o, "ready", now=T0); self.assertEqual(self.k.hand_over(m, o, "000000", now=T0)["why"], "no_code"); code = self.k.hand_code("ana", o); wrong = "111111" if code != "111111" else "222222"
        self.assertEqual([self.k.hand_over(m, o, wrong, now=T0).get("left") for _ in range(5)], [4, 3, 2, 1, 0]); self.assertEqual(self.k.hand_over(m, o, code, now=T0)["why"], "locked"); self.no(self.k.hand_code, "ben", o)
        new = self.k.hand_code("ana", o); self.assertNotIn(new, json.dumps(self.p.c.store.since(m))); self.assertNotIn("hand", self.k.view("ana", o)); self.assertTrue(self.k.hand_over(m, o, new, now=T0)["ok"]); self.no(self.k.hand_over, m, o, new)

    def test_mrk_08_a_shop_asleep_costs_the_buyer_nothing(self):
        """Forty orders on a Sunday night, none answered: at 60 minutes, not one before, each ends, is owed back and the stock returns."""
        m = self.shop(); a = self.item(m, "Pizza", 1250, 100000, "restaurants"); v = [self.buy(f"b{i}", m, [(a, 2000)], 2500) for i in range(40)]; [self.k.provider_answer(x["payment"], True, now=T0 + i) for i, x in enumerate(v)]
        self.assertEqual(self.k.listings[a]["on_hand_milli"], 20000); self.assertEqual(len(self.k.tick(T0 + H - 1)), 0); self.assertEqual(len(self.k.tick(T0 + H + 9)), 10); self.assertEqual(len(self.k.tick(T0 + 2 * H)), 30)                    # paid second by second
        self.assertEqual(sum(self.k.view(f"b{i}", x["order"])["owed_back"] for i, x in enumerate(v)), 100000); self.assertEqual(self.k.listings[a]["on_hand_milli"], 100000); self.assertEqual(len(self.of(m, "MarketRefundDue")), 40)                    # 40 x 25.00

    def test_mrk_09_no_item_is_ever_paid_back_twice(self):
        """Three items for 100.00, 60.00 and 40.00 and 5.00 delivery. The charger is half refunded, then fully, then sent back; the rest follows."""
        m = self.shop(); a, b, c = (self.item(m, n, p, 5000, "electronics") for n, p in (("Dock", 10000), ("Charger", 6000), ("Cable", 4000))); o = self.done("ana", m, [(a, 1000), (b, 1000), (c, 1000)], 20500, "delivery")
        def settle(kind, picked, amount, h): p = self.k.report("ana", o, kind, picked, "refund", now=T0 + h * H); most = self.k.most_back(p); self.k.offer(m, p, "refund", amount, T0 + h * H); amount == most or self.k.answer_offer("ana", p, True, T0 + h * H); return most
        self.assertEqual(settle("damaged", [b], 3000, 1), 6000); self.assertEqual(settle("damaged", [b], 3000, 2), 3000)                    # 60.00, then the 30.00 still open
        p = self.k.report("ana", o, "wrong_item", [b], "refund", now=T0 + 3 * H); self.assertEqual(self.k.most_back(p), 0); self.no(self.k.offer, m, p, "refund", 1); self.k.offer(m, p, "nothing", now=T0 + 3 * H); self.k.answer_offer("ana", p, True, T0 + 3 * H)
        r = self.k.ask_return("ana", o, b, T0 + D); self.k.move_return(m, r, "accepted", now=T0 + D); self.k.move_return(m, r, "back", now=T0 + 2 * D); self.assertEqual(self.k.orders[o]["back"], 6000); self.assertEqual(self.k.listings[b]["on_hand_milli"], 5000)                    # it came back, no money twice
        self.assertEqual(settle("not_as_described", [a, b, c], 14500, 72), 14500); self.assertEqual(self.k.orders[o]["back"], 20500); self.assertEqual(sum(x["amount"] for x in self.of(m, "MarketBackDue")), 20500)                    # 100.00 + 40.00 + 5.00

    def test_mrk_10_a_dispute_is_settled_by_a_person_who_is_neither_side(self):
        m = self.shop(); a = self.item(m, "Monitor", 45000, 2000, "electronics"); o = self.done("ana", m, [(a, 1000)], 45000); p = self.k.report("ana", o, "not_as_described", [a], "refund", "My phone is 555 0100", T0 + H)
        self.no(self.k.decide, "sam", p, "refund", 45000, "early"); self.k.offer(m, p, "refund", 4500, T0 + 2 * H); self.assertEqual(self.k.answer_offer("ana", p, False, T0 + 3 * H), "with_support"); self.no(self.k.offer, m, p, "refund", 45000)
        for who in ("ana", m): self.no(self.k.decide, who, p, "refund", 45000, "mine")
        self.no(self.k.decide, "sam", p, "refund", 45001, "too much"); self.k.decide("sam", p, "refund", 22500, "The stand was missing; half back.", T0 + 4 * H); self.assertEqual(self.of(m, "MarketBackDue")[0]["amount"], 22500)
        self.assertNotIn("555 0100", json.dumps(self.p.c.store.since(m))); self.assertEqual(self.k.desk(m, T0 + 4 * H)["problems"][0]["reason"], "The stand was missing; half back.")

    def test_mrk_11_the_return_rule_of_the_day_it_was_bought(self):
        m = self.shop(returns={"days": 30, "who_pays": "shop"}); a, f = self.item(m, "Jacket", 8900, 9000, "fashion"), self.item(m, "Soup", 700, 9000, "restaurants"); o = self.done("ana", m, [(a, 2000), (f, 1000)], 18500)          # 2 x 89.00 + 7.00
        self.k.set_shop(m, own=None, returns={"days": 1, "who_pays": "buyer"}); self.assertEqual(self.no(self.k.ask_return, "ana", o, f, T0 + H), "not_this_kind"); self.assertEqual(self.no(self.k.ask_return, "ana", o, a, T0 + 30 * D), "too_late")
        r = self.k.ask_return("ana", o, a, T0 + 30 * D - 1); self.assertEqual(self.k.returns[r]["who_pays"], "shop"); self.no(self.k.move_return, m, r, "refused", "because"); self.k.move_return(m, r, "refused", "used"); r = self.k.ask_return("ana", o, a, T0 + 30 * D - 1)
        self.k.move_return(m, r, "accepted"); self.k.move_return(m, r, "back"); self.assertEqual((self.k.orders[o]["back"], self.k.listings[a]["on_hand_milli"]), (17800, 9000)); self.no(self.k.ask_return, "ana", o, a, T0 + 2 * D)

    def test_mrk_12_a_parcel_that_never_comes(self):
        """Nothing for a day, then everything back once; the shop's silence sends it to a person after 48 hours."""
        m = self.shop(); a = self.item(m, "Book", 1500, 5000, "books_and_stationery"); v = self.buy("ana", m, [(a, 3000)], 5000, "delivery"); o = v["order"]; self.k.provider_answer(v["payment"], True, now=T0); [self.k.shop_moves(m, o, s, now=T0) for s in ("accepted", "ready", "on_the_way")]
        self.assertEqual(self.no(self.k.report, "ana", o, "not_arrived", [], "refund", now=T0 + D - 1), "not_now"); p = self.k.report("ana", o, "not_arrived", [], "refund", now=T0 + D); self.no(self.k.report, "ana", o, "not_arrived", [], "refund", now=T0 + D)
        self.k.tick(T0 + 3 * D - 1); self.assertEqual(self.k.problems[p]["step"], "open"); self.k.tick(T0 + 3 * D); self.k.decide("sam", p, "refund", reason="No proof of a hand-over.", now=T0 + 3 * D)
        x = self.k.view("ana", o); self.assertEqual((x["step"], x["owed_back"]), ("failed", 5000)); self.assertEqual((len(self.of(m, "MarketRefundDue")), len(self.of(m, "MarketBackDue")), self.k.listings[a]["on_hand_milli"]), (1, 0, 5000))          # 3 x 15.00 + 5.00

    def test_mrk_13_reviews_that_can_be_believed(self):
        """Sixty people who really received it: 40 fives, 15 fours, 5 ones = 265 stars, 4.4. One is an insult and goes: 264 of 59, 4.5."""
        m = self.shop(); a = self.item(m, "Backpack", 6500, None, "fashion"); rids = [self.k.review(f"b{i}", self.done(f"b{i}", m, [(a, 1000)], 6500), a, 5 if i < 40 else 4 if i < 55 else 1, "Good bag" if i < 55 else "Bad", now=T0 + H + i) for i in range(60)]
        self.assertEqual((self.k.listings[a]["stars_sum"], M.stars_tenths(self.k.listings[a])), (265, 44)); v = self.buy("eve", m, [(a, 1000)], 6500); self.no(self.k.review, "eve", v["order"], a, 1); self.no(self.k.review, m, v["order"], a, 5)          # not received; not the shop itself
        o = self.done("zed", m, [(a, 1000)], 6500)
        for text in ("Write to me@fabrikam.example", "Call 0788 123 456", "www.fabrikam.example is cheaper"): self.no(self.k.review, "zed", o, a, 5, text)
        self.no(self.k.remove_review, m, rids[59], "insult"); self.no(self.k.remove_review, "sam", rids[59], "bad_for_business"); self.k.remove_review("sam", rids[59], "insult"); self.assertEqual(M.stars_tenths(self.k.listings[a]), 45)          # 264 / 59 = 4.47
        self.assertEqual(len(self.k.reviews_of(a)), 59); self.assertNotIn("b0", json.dumps(self.k.reviews_of(a)[-1])); self.no(self.k.review, "b1", self.k.reviews[rids[1]]["order"], a, 5, now=T0 + 91 * D)

    def test_mrk_14_coffee_every_month_until_it_costs_too_much(self):
        """From 31 January at 10% off: 2 x 12.95 -> 2 x 11.65 = 23.30 each time, on 31 January, 28 February and 31 March; at the April price nothing is ordered and the buyer is told."""
        m = self.shop(regular_off_bps=1000); a = self.item(m, "Coffee", 1295, None); first = DAY0 + 16; r = self.k.start_regular("ana", m, [{"listing": a, "qty_milli": 2000}], "pickup", "cash", "month", first, 2563, now=T0); self.assertEqual(r["total"], 2330)          # 129.5 -> 130 off each; most = 23.30 + 10%
        said = []
        for d in range(DAY0, DAY0 + 80):
            if d == DAY0 + 78: self.item(m, "Coffee", 1495, listing=a)          # 14.95 - 1.50 = 13.45; two are 26.90, over 25.63
            said += [(x["what"], x["day"] - DAY0, x.get("total"), x.get("why")) for x in self.k.regular_day(m, d * D + 9 * H)]
        self.assertEqual(said, [("soon", 16, 2330, None), ("placed", 16, 2330, None), ("soon", 44, 2330, None), ("placed", 44, 2330, None), ("soon", 75, 2330, None), ("placed", 75, 2330, None)])          # 31 January, 28 February, 31 March 2027
        said = [(x["what"], x["day"] - DAY0, x["total"], x["why"]) for d in range(DAY0 + 80, DAY0 + 107) for x in self.k.regular_day(m, d * D + 9 * H)]; self.assertEqual(said, [("held", 105, 2690, "over_most")]); self.assertEqual(len(self.k.orders), 3)          # 30 April
        self.k.stop_regular("ana", r["regular"]); self.assertEqual(self.k.regular_day(m, (DAY0 + 136) * D), [])

    def test_mrk_15_price_drops_told_once_and_only_to_those_who_asked(self):
        m = self.shop(); a = self.item(m, "Tablet", 40000, 5000, "electronics"); [self.k.alert(f"b{i}", a, "price_drop", now=T0) for i in range(300)]; self.k.alert("late", a, "back_in_stock", now=T0)
        put = lambda price, stock=5000: self.item(m, "Tablet", price, stock, "electronics", listing=a); due = lambda d: len(self.k.alerts_due(m, "price_drop", T0 + d * D))
        put(41000); self.assertEqual(due(1), 0); put(39000); self.assertEqual((due(2), due(2)), (300, 0)); put(39500); self.assertEqual(due(3), 0); put(38000, 0); self.assertEqual(due(4), 0); self.k.alert("b0", a, "price_drop", on=False); put(38000); self.assertEqual(due(5), 299)          # sold out is not a drop worth telling
        self.assertEqual(len(self.k.alerts_due(m, "back_in_stock", T0 + 5 * D)), 1); put(30000); self.assertEqual(due(180), 0); self.no(self.k.alert, "b1", a, "everything")          # asked for 180 days, no longer

    def test_mrk_16_a_wedding_list_shared_with_two_hundred_guests(self):
        m = self.shop(); ids = [self.item(m, f"Gift {i}", 1000 + i, 1000, "household_supplies") for i in range(201)]; l = self.k.new_list("ana", "Our wedding"); [self.k.save("ana", l, i) for i in ids[:200]]
        self.assertEqual(self.no(self.k.save, "ana", l, ids[200]), "full"); code = self.k.share_list("ana", l); [self.k.take_down(m, i) for i in ids[:25]]; s = self.k.shared_list(code); self.assertEqual((s["name"], len(s["items"])), ("Our wedding", 175)); self.assertEqual((set(s), s["got"], s["mine"]), ({"name", "items", "got", "adds", "mine"}, [], []))
        self.assertNotIn(code, json.dumps(self.k.lists, default=sorted)); self.no(self.k.share_list, "ben", l); new = self.k.share_list("ana", l); self.assertIsNone(self.k.shared_list(code)); self.k.share_list("ana", l, False); self.assertIsNone(self.k.shared_list(new)); self.assertIsNone(self.k.shared_list(""))

    def test_mrk_17_what_a_shop_may_know_about_its_buyers(self):
        """Lamp: 80 visits and 12 orders (15.0 of each 100, kept in tenths) now, 40 and 6 before. Vase: 4 visits, too few to say. Nobody is named."""
        m, other = self.shop(), self.shop("Fabrikam"); lamp, vase, theirs = self.item(m, "Lamp", 3500), self.item(m, "Vase", 2000), self.item(other, "Lamp", 3000); now, before = T0 + 40 * D, T0 + 5 * D
        for i in range(80): [self.k.saw(lamp, f"v{i}", now + s) for s in (0, 5, 9)]; self.k.looked_for("reading lamp", [lamp, theirs], f"v{i}", now)
        [self.k.saw(lamp, f"w{i}", before) for i in range(40)]; [self.k.saw(vase, f"v{i}", now) for i in range(4)]; [self.k.looked_for("call 0788 123 456", [lamp], f"v{i}", now) for i in range(9)]; [self.k.looked_for("gift for my sick aunt", [vase], f"v{i}", now) for i in range(4)]
        for i in range(18): self.done(f"b{i}", m, [(lamp, 1000)], 3500, pay="cash", now=now if i < 12 else before)
        f = self.k.figures(m, now + H); r = {x["name"]: x for x in f["items"]}; self.assertEqual((r["Lamp"]["seen"], r["Lamp"]["orders"], r["Lamp"]["money"], r["Lamp"]["per_hundred"]), (80, 12, 42000, 150)); self.assertEqual((r["Lamp"]["seen_change"], r["Lamp"]["orders_change"]), (100, 100)); self.assertIsNone(r["Vase"]["seen"])
        self.assertEqual((f["words"], f["few_words"]), ([{"word": "reading lamp", "visits": 80}], True)); t = json.dumps(f); [self.assertNotIn(x, t) for x in ("aunt", "0788", "b1", "3000")]

    def test_mrk_18_shopping_by_asking_and_by_picture(self):
        """LynkAssist reads what is needed, stays under the price, names the shop, repeats an order only after a yes and never sends a report."""
        a = self.p.account; who = a.begin_sign_up("johnny.a", "en", T0, adult_confirmed=True)["person"]; confirm_contacts(a, who, T0); a.finish_sign_up(who, "pk", "Phone", "pii_1", "pii_2", password="river stones under moonlight", now=T0); x = MarketAssist(a, self.k)
        m, n = self.shop("Contoso"), self.shop("Fabrikam"); bag, dear, dates = self.item(m, "Red Bag", 4500, 5000, "fashion", code="4006381333931"), self.item(n, "Leather Bag", 19900, 5000, "fashion"), self.item(n, "Dates 500 g", 600, 5000)
        ask = lambda t: (lambda r: (r["mode"], [(i["name"], i["shop"]) for i in r["items"]]))(x.do(who, "market_find", text=t, currency="USD", now=T0)["result"])
        self.assertEqual(ask("I am looking for a bag for work, up to 50"), ("all", [("Red Bag", "Contoso")])); self.assertEqual(ask("leather bag 150"), ("over", [("Leather Bag", "Fabrikam")])); self.assertEqual(ask("2 kg of dates"), ("all", [("Dates 500 g", "Fabrikam")]))
        o = self.done(who, m, [(bag, 1000)], 4500); self.item(m, "Red Bag", 4900, 5000, "fashion", listing=bag, code="4006381333931"); self.assertEqual(x.do(who, "market_reorder", order=o, now=T0)["needs"], "confirm"); r = x.do(who, "market_reorder", confirmed=True, order=o, now=T0)["result"]; self.assertEqual((r["items"][0]["price"], r["items"][0]["then"], len(self.k.orders)), (4900, 4500, 1))
        self.assertFalse(x.do(who, "market_report", order=o, text="The bag came damaged", now=T0 + H)["result"]["sent"]); self.assertEqual(self.k.problems, {}); self.assertEqual(self.k.with_picture(code="4006381333931")["same"], [bag])
        from tests import test_branding as TB
        self.p.images.add(m, "product_photo", TB.real(thing("bag", RED, size=(700, 700), noise=6)), for_id=bag); self.assertEqual(self.k.with_picture(look=seen(thing("bag", RED, light=0.8, back=(200, 190, 175), turn=5)))["alike"], [bag]); self.assertEqual(self.k.with_picture(look=seen(thing("bottle", (40, 150, 70))))["alike"], [])

    def test_mrk_19_everyone_tries_what_is_not_theirs(self):
        m, n = self.shop(), self.shop("Fabrikam"); a, b = self.item(m, "Mug", 900, 5000), self.item(n, "Mug", 800, 5000); o = self.done("ana", m, [(a, 1000)], 900); p = self.k.report("ana", o, "damaged", [a], "refund", now=T0 + H); l = self.k.new_list("ana", "Mine")
        for f, args in ((self.k.view, ("ben", o)), (self.k.cancel, ("ana", o)), (self.k.shop_moves, (n, o, "failed", "other")), (self.k.offer, (n, p, "refund", 900)), (self.k.answer_offer, ("ben", p, True)), (self.k.put, (n, "Mug", "pantry", 1, "", None, None, None, a)), (self.k.take_down, (n, a)), (self.k.save, ("ben", l, a)),
                        (self.k.report, ("ben", o, "damaged", [a], "refund")), (self.k.report, ("ana", o, "damaged", [b], "refund")), (self.k.ask_return, ("ben", o, a)), (self.k.review, ("ben", o, a, 5)), (self.k.refund, (m, o)), (self.k.put, (m, "Pills", "pharmacy", 500))): self.no(f, *args)
        self.assertEqual(self.buy("ana", m, [(b, 1000)], 800)["refused"], "unknown_item"); self.assertEqual(self.buy("ana", m, [(a, 1000)], 900, "online")["refused"], "other_way"); self.assertEqual(self.k.orders[o]["step"], "received"); self.assertEqual(self.k.listings[a]["price"], 900)

    def test_mrk_20_a_year_of_a_marketplace_with_every_cent_in_its_place(self):
        """2,000 orders over 20 shops, each 2 x 10.00 + its shop's number in cents. Of every ten: one is refused, one never paid, one refunded in full, one half refunded, six are simply received."""
        shops = [self.shop(f"S{i}") for i in range(20)]; items = [self.item(m, "Tea", 1000) for m in shops]; paid = due = 0
        for i in range(2000):
            s, t, who = i % 20, T0 + i * 4 * H, f"b{i % 97}"; m, k = shops[s], (i // 20) % 10; self.k.put(m, "Tea", "pantry", 1000 + s, listing=items[s], now=t) if i < 20 else None; total = 2 * (1000 + s)
            v = self.buy(who, m, [(items[s], 2000)], total, now=t); self.k.provider_answer(v["payment"], k != 1, now=t); paid += total if k != 1 else 0
            if k == 1: continue
            if k == 0: self.k.shop_moves(m, v["order"], "refused", "closed", t); self.k.provider_answer(self.k.refund(m, v["order"]), True, now=t); due += total; continue
            [self.k.shop_moves(m, v["order"], x, now=t) for x in ("accepted", "ready")]; self.k.hand_over(m, v["order"], self.k.hand_code(who, v["order"]), now=t)
            if k in (2, 3):
                p = self.k.report(who, v["order"], "damaged", [items[s]], "refund", now=t + H); part = total if k == 2 else total // 2; self.k.offer(m, p, "refund", part, t + H); k == 3 and self.k.answer_offer(who, p, True, t + H)
                b = [x for x, y in self.k.backs.items() if y["order"] == v["order"]][0]; self.k.provider_answer(self.k.give_back(m, b), True, now=t + H); due += part
        # ten orders for each of ten kinds in each shop; one shop's totals add up to 2 x (1,000 + s), all shops' to 2 x (20,000 + 190) = 40,380
        self.assertEqual(paid, 40380 * 90); self.assertEqual(due, 40380 * 10 + 40380 * 10 + 20190 * 10); ev = [e for m in shops for e in self.p.c.store.since(m)]; back = sum(e["payload"]["amount"] for e in ev if e["type"] in ("MarketRefundDue", "MarketBackDue")); self.assertEqual(back, due)
        kept = sum(o["paid"] - o["back"] - (o["paid"] if o["refund"] == "returned" else 0) for o in self.k.orders.values()); self.assertEqual((kept, paid - due), (2624700, 2624700)); self.assertEqual(sum(b["state"] == "returned" for b in self.k.backs.values()), 400)          # 3,634,200 - 1,009,500; 200 in full and 200 by half

    def _open(self, m, country, category, day0=DAY0, until=400, who=(), **law):
        x = self.p.market_rules; x.confirm_law(country, category, True, "sample act", "sample lawyer", day0, **law); [x.saw_licence(m, category, a, day0 + until, who) for a in ("amy", "ben")]
    def _in(self, name, country, currency):
        m = str(uuid.uuid4()); self.p.business.create(m, name, "shop", country, currency, now=T0); self.k.set_shop(m, own={"rule": "fixed", "fee": 500, "by": "own_rider"}); return m

    def test_mrk_21_one_wine_three_countries_and_three_hundred_buyers(self):
        """The same wine in three invented laws: 18 with delivery; 21, pickup only, sold from 10:00 to 20:00; and not at all. 300 people: 100 checked
        at 18, 100 checked at 21 and 100 who never passed a check."""
        a, b, c = self._in("Contoso Wines", "KE", "KES"), self._in("Fabrikam Cellar", "RW", "RWF"), self._in("Northwind Bar", "TZ", "TZS")
        self._open(a, "KE", "alcohol", age=18, delivery=True); self._open(b, "RW", "alcohol", age=21, delivery=False, hours=(600, 1200)); self.assertIn("law", self.no(self.item, c, "Red wine", 1800, category="alcohol"))
        wa, wb = self.item(a, "Red wine", 1800, category="alcohol"), self.item(b, "Red wine", 1800, category="alcohol")
        for i in range(200): self.p.check_cases.good[(f"p{i}", "over_age")] = {"check": "c", "at": T0, "until": T0 + 90 * D, "age": 18 if i < 100 else 21}
        go = lambda m, w, now, way="pickup", total=1800: [self.buy(f"p{i}", m, [(w, 1000)], total, way, "cash", now) for i in range(300)]; said = lambda v: (sum("refused" not in x for x in v), sorted({x["refused"] for x in v if "refused" in x}))
        self.assertEqual(said(go(a, wa, T0, "delivery", 2300)), (200, ["age_check"]))                                             # 18 is enough: the 18s and the 21s
        self.assertEqual(said(go(b, wb, T0)), (100, ["age_check"]))                                                                # 10:00 in Kigali: only the 21s
        self.assertEqual(said(go(b, wb, T0 - MIN)), (0, ["not_now"])); self.assertEqual(said(go(b, wb, T0 + 10 * H)), (0, ["not_now"])); self.assertEqual(said(go(b, wb, T0, "delivery", 2300)), (0, ["pickup_only"]))      # 09:59, 20:00 and to the door
        o = next(x for x in self.k.orders.values() if x["merchant"] == b)["id"]; [self.k.shop_moves(b, o, x, now=T0) for x in ("accepted", "ready")]; code = self.k.hand_code(self.k.orders[o]["buyer"], o)
        self.assertEqual(self.k.hand_over(b, o, code, T0)["why"], "look_at_id"); self.assertEqual(self.k.hand_over(b, o, code, T0, saw_id=True)["cash_taken"], 1800)

    def test_mrk_22_a_pharmacy_with_one_pharmacist_and_a_licence_that_ends(self):
        """200 orders of 1 to 4 boxes at 4.50; at most 3 in one order. The licence ends after day 10."""
        m = self._in("Woodgrove Pharmacy", "KE", "KES"); self._open(m, "KE", "pharmacy", until=10, who=("lea",), delivery=True); a = self.item(m, "Pain relief", 450, category="pharmacy")
        v = [self.buy(f"b{i}", m, [(a, (i % 4 + 1) * 1000)], 450 * (i % 4 + 1), pay="cash") for i in range(200)]; ok = [x for x in v if "refused" not in x]
        self.assertEqual((len(ok), {x["refused"] for x in v if "refused" in x}), (150, {"too_many"})); self.assertEqual(sum(x["total"] for x in ok), 50 * (450 + 900 + 1350))       # 50 each of 1, 2 and 3 boxes: 135,000
        for x in ok:
            with self.assertRaises(PermissionError): self.k.shop_moves(m, x["order"], "accepted", now=T0, staff="tom")
            self.assertEqual(self.k.shop_moves(m, x["order"], "accepted", now=T0, staff="lea"), "accepted")
        self.assertTrue(M.shown(self.k.listings[a])); self.k.tick(T0 + 10 * D); self.assertTrue(M.shown(self.k.listings[a])); self.k.tick(T0 + 11 * D); self.assertFalse(M.shown(self.k.listings[a]))
        self.assertFalse(M.may_repeat([self.k.listings[a]])); self.assertEqual(M.may_return({"days": 30, "who_pays": "shop"}, "pharmacy", T0, T0), "not_this_kind")

    def test_mrk_23_ninety_six_orders_on_a_butchers_scale(self):
        """800 g asked at 12.50 a kilo, 10.00 each. The scale says 800, 790 ... 730 g in turn, twelve times. A half cent goes up on what is paid, so
        what goes back is 0, 12, 25, 37, 50, 62, 75 and 87 cents: 3.48 for eight, 41.76 for all."""
        m = self.shop(); a = self.item(m, "Beef", 1250, category="fresh_food", facts={"by_weight": True, "allergens": []}); back = []
        for i in range(96):
            v = self.buy(f"b{i}", m, [(a, 800)], 1000); o = v["order"]; self.k.provider_answer(v["payment"], True, now=T0); self.k.shop_moves(m, o, "accepted", now=T0)
            self.assertEqual(self.p.market_rules.weigh(m, o, a, 719, T0), {"why": "too_light"}); back.append(self.p.market_rules.weigh(m, o, a, 800 - i % 8 * 10, T0)["back"]); self.k.shop_moves(m, o, "ready", now=T0); self.assertTrue(self.k.hand_over(m, o, self.k.hand_code(f"b{i}", o), T0)["ok"])
        self.assertEqual(back[:8], [0, 12, 25, 37, 50, 62, 75, 87]); due = self.of(m, "MarketBackDue"); self.assertEqual((sum(e["amount"] for e in due), len(due)), (4176, 84)); self.assertEqual(96 * 1000 - 4176, 91824)
        for e in due: self.k.provider_answer(self.k.give_back(m, e["back_id"], T0), True, now=T0)
        self.assertEqual(sum(o["back"] for o in self.k.orders.values()), 4176); self.assertEqual(self.of(m, "MarketFoodWaiting"), [])

    def test_mrk_24_five_hundred_rows_and_a_wrong_change_undone(self):
        """500 rows: row i costs 100 + i cents. Every tenth has no name (50), and two more are doubles of row 1."""
        m = self.shop(); rows = [{"name": "" if i % 10 == 0 else f"Pen {i}", "category": "books_and_stationery", "price": 100 + i, "on_hand_milli": 5000} for i in range(498)] + [{"name": "pen 1", "category": "books_and_stationery", "price": 1}] * 2
        out = self.p.market_items.put_many(m, rows, now=T0); self.assertEqual((sum("listing" in x for x in out), sum(x.get("why") == ["name"] for x in out), sum(x.get("why") == ["double"] for x in out)), (448, 50, 2))      # 498 - 50 = 448
        ids = [x["listing"] for x in out if "listing" in x]; before = sum(self.k.listings[i]["price"] for i in ids)
        self.assertEqual(before, 448 * 100 + sum(i for i in range(498) if i % 10)); c = {"what": "percent", "by": -90}; seen = self.p.market_items.change(m, ids, c, now=T0); self.assertEqual(sum(self.k.listings[i]["price"] for i in ids), before)      # shown, nothing changed
        d = self.p.market_items.change(m, ids, c, sure=True, now=T0); self.assertEqual(self.k.listings[ids[0]]["price"], 10)      # 101 less 90.9, half up 91: 10
        self.assertEqual(self.p.market_items.undo(m, d["id"], now=T0 + 29 * MIN), len(seen["rows"])); self.assertEqual(sum(self.k.listings[i]["price"] for i in ids), before)

    def test_mrk_25_a_name_is_never_better_by_chance(self):
        """400 visits each. 20 against 24 orders could be chance; 20 against 44 is not: (20x400 - 44x400)^2 x 800 / (400 x 400 x 64 x 736) = 9.8, over 3.84."""
        from core import market_page as MG
        self.assertEqual(MG.compare({"seen": 400, "orders": 20}, {"seen": 400, "orders": 24}), {"enough": True, "better": None}); self.assertEqual(MG.compare({"seen": 400, "orders": 20}, {"seen": 400, "orders": 44})["better"], "b")
        m = self.shop(); i = self.item(m, "Pen", 100, category="books_and_stationery"); g = self.p.market_page; g.start(m, i, {"what": "name", "name": "Blue pen"}, now=T0 // H * H)
        shown = [g.seen(i, T0 // H * H + h * H)["name"] for h in range(48)]; self.assertEqual((shown.count("Pen"), shown.count("Blue pen")), (24, 24)); self.assertTrue(all(shown[h] != shown[h + 24] for h in range(24)))      # each clock hour once with each
        self.assertEqual(self.no(g.stop, m, self.item(m, "Cap", 100, category="fashion"), "a"), "nothing to end")

    def test_mrk_26_a_month_of_payouts_adds_up_to_the_cent(self):
        """30 orders of 1,000 + i cents paid online; the partner takes 2% of each (whole cents down) and LynkOmni 5%. Three payouts of ten."""
        m = self.shop(); om = self.p.office_money
        for i in range(30):
            v = self.buy(f"p{i}", m, [(self.item(m, f"Pen {i}", 1000 + i, category="books_and_stationery"), 1000)], 1000 + i); self.k.provider_answer(v["payment"], True, f"PSP-{i:03d}", now=T0)
        line = lambda i: (1000 + i, (1000 + i) * 2 // 100, (1000 + i) * 5 // 100)
        for n in range(2):
            rows = [line(i) for i in range(10 * n, 10 * n + 10)]; om.provider_report(m, [{"provider_reference": f"PSP-{10 * n + j:03d}", "amount": a, "currency": "USD", "provider_fee": f, "lynkomni_part": p, "settled_on": "2027-01-15", "payout_id": f"PO-{n}"} for j, (a, f, p) in enumerate(rows)])
            om.payout_scheduled(m, f"PO-{n}", f"2027-01-{16 + n}", sum(a - f - p for a, f, p in rows), "USD")
        got = self.p.market_pay.payouts(m, "2027-01-17"); self.assertEqual([(len(p["rows"]), p["other"]) for p in got["payouts"]], [(10, 0), (10, 0)]); self.assertEqual(len(got["waiting"]), 10)
        self.assertEqual(sum(p["amount"] for p in got["payouts"]), sum(1000 + i for i in range(20)) - 20 * 20 - 20 * 50)      # 20,190 less 400 and 1,000: 18,790
        self.assertEqual(sum(p["amount"] for p in got["payouts"]), 18790)

    def test_mrk_27_a_parcel_abroad_with_nothing_to_pay_at_the_door(self):
        """3 caps of 2,000 and 700 g each: 6,000 goods; 2,100 g is three started kilograms, 900 + 2 x 400 = 1,700; duty 5% 300; tax 15% of 8,000 is 1,200; clearance 1% 60."""
        m = self.shop(); cap = self.item(m, "Cap", 2000, 9000, category="fashion", ways=["delivery"]); a = self.p.market_abroad; self.assertEqual(a.quote(m, [{"listing": cap, "qty_milli": 3000}], "FR", now=T0), {"why": "not_there"})
        a.set_countries(m, [{"to": "FR", "fee": 900, "more": 400, "days": [5, 9]}]); a.set_facts(m, cap, {"what": "Cotton cap", "origin": "KE", "grams": 700}); q = a.quote(m, [{"listing": cap, "qty_milli": 3000}], "FR", now=T0)
        self.assertEqual((q["delivery"], q["duty"], q["tax"], q["clearance"], q["total"]), (1700, 300, 1200, 60, 9260))
        self.assertEqual(self.buy("ana", m, [(cap, 3000)], 9260, "delivery", "cash", abroad=q["id"])["refused"], "cash_not_here"); o = self.done("ana", m, [(cap, 3000)], 9260, "delivery", abroad=q["id"])
        sale = [e for e in self.of(m, "journal.posted") if e["kind"] == "market_sale"]; self.assertEqual(sum(d for e in sale for x, d, c in e["lines"] if x == "1010"), 7700)      # 9,260 less the partner's 1,560
        self.assertEqual(a.partner.owes, {o: q["id"]})


if __name__ == "__main__":
    unittest.main()
