"""Public questions on an item and reading reviews on LynkMarket: who may answer, what nobody learns, and who hears of an answer."""
import json
import os
import unittest
import uuid

T0 = 1_800_000_000
D = 86400


class Talk(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.q = self.p.market, self.p.market_talk; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shirts", "shop", "XX", "USD", now=T0)
        self.p.business.db.execute("update biz set username='shirts' where lynkoid=?", (self.m,))
        self.g = self.k.put_choices(self.m, "Shirt", "fashion", ["size"], [{"pick": {"size": s}, "price": 2000} for s in "ML"], now=T0); self.a, self.b = [x["id"] for x in self.k.listings.values()]

    def buy(self, who, listing, key):
        i = [{"listing": listing, "qty_milli": 1000}]; o = self.k.order(who, self.m, i, "pickup", "cash", 2000, key, now=T0)["order"]
        for to in ("accepted", "ready"): self.k.shop_moves(self.m, o, to, now=T0)
        self.k.hand_over(self.m, o, self.k.hand_code(who, o), now=T0); return o

    def lines(self, kind): return [l["person"] for l in self.p.notifier.lines.values() if l["kind"] == kind]

    def test_only_the_shop_and_who_received_it_answer_each_once_and_nobody_is_named(self):
        i = self.q.ask("ana", self.a, "Is it cotton?", tell=True, now=T0); self.buy("ben", self.b, "k")                                     # another size is the same item
        for who in ("cy", "ana"):
            with self.assertRaises(ValueError): self.q.answer(who, i, "Yes", now=T0)
        self.assertTrue(self.q.public(self.b, "ben")[0]["may"]); self.q.answer("ben", i, "Yes, all of it.", now=T0 + 1); self.q.answer(self.m, i, "Yes.", now=T0 + 2)
        with self.assertRaises(ValueError): self.q.answer("ben", i, "Again", now=T0 + 3)
        seen = self.q.public(self.a); self.assertEqual([(a["by"], a["text"]) for a in seen[0]["answers"]], [("buyer", "Yes, all of it."), ("shop", "Yes.")]); self.assertFalse({"ana", "ben"} & set(json.dumps([seen, self.q.desk(self.m)]).replace('"', " ").split()))
        self.assertEqual(self.lines("item_answered"), ["ana", "ana"]); self.assertEqual(self.lines("item_question"), [self.m])

    def test_contact_details_too_many_and_the_shop_itself_are_refused(self):
        for bad, why in (("Hi", "short"), ("Write to a@b.co please", "contact_details")):
            with self.assertRaises(ValueError) as e: self.q.ask("ana", self.a, bad, now=T0)
            self.assertEqual(str(e.exception), why)
        with self.assertRaises(ValueError): self.q.ask(self.m, self.a, "Is it nice?", now=T0)
        for n in range(5): self.q.ask("ana", self.a, f"Question number {n}", now=T0)
        with self.assertRaises(ValueError): self.q.ask("ana", self.a, "One more question", now=T0)
        self.q.ask("ana", self.a, "One more question", now=T0 + D); self.assertEqual(self.lines("item_answered"), [])

    def test_words_go_at_once_when_their_writer_wants_and_only_people_at_lynkomni_remove_others(self):
        i = self.q.ask("ana", self.a, "Is it cotton?", now=T0); self.buy("ben", self.a, "k"); a = self.q.answer("ben", i, "No idea", now=T0)
        with self.assertRaises(ValueError): self.q.take_back("cy", i, a)
        self.q.report(i, "not_about_the_item", a, now=T0); self.assertEqual(len(self.q.public(self.a)[0]["answers"]), 1)                    # a report changes nothing by itself
        self.q.remove("staff-1", i, "not_about_the_item", a, now=T0); self.assertEqual((self.q.public(self.a)[0]["answers"], self.q.reports), ([], []))
        with self.assertRaises(ValueError): self.q.remove("staff-1", i, "it is a low review")
        self.q.take_back("ana", i); self.assertEqual(self.q.public(self.a), []); self.assertEqual(self.lines("item_answered"), [])             # not ticked, never told

    def test_reviews_are_spread_over_all_and_sorted_as_asked(self):
        for n, (who, l, stars) in enumerate((("ana", self.a, 5), ("ben", self.b, 1), ("cy", self.a, 4))): self.k.review(who, self.buy(who, l, f"k{n}"), l, stars, f"Text {n}", now=T0 + n)
        r = self.q.reviews(self.b, "lowest"); self.assertEqual(([x["stars"] for x in r["rows"]], r["spread"]), ([1, 4, 5], [[5, 1], [4, 1], [3, 0], [2, 0], [1, 1]])); self.assertEqual(len(self.q.reviews(self.a, stars=4)["rows"]), 1); self.assertEqual(self.q.reviews(self.a, pictures=True)["rows"], [])

    def test_a_price_message_hears_of_an_offer_too(self):
        self.k.alert("ana", self.a, "price_drop", now=T0); self.p.market_offers.make(self.m, {"kind": "percent", "bp": 1000, "skus": [self.a], "from": T0, "to": T0 + D}, now=T0)
        self.assertEqual([(d["price"], d["buyer"]) for d in self.k.alerts_due(self.m, "price_drop", now=T0 + 10)], [(1800, "ana")])
