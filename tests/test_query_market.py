"""LynkQuery and the business's own shop, with LynkMarket's real cloud side: searches that found it, its reviews, and what is out of stock."""
import json
import os
import sys
import types
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_market as K  # noqa: E402
from services.query_screen import screen  # noqa: E402
from tests.test_market_care import Care, D, T0  # noqa: E402

S = "rice-shop.example"


class Shop(Care):
    def setUp(self):
        super().setUp(); self.q = Q.QueryCloud(self.p, lambda a: None); self.q.tier = lambda o: "pro"; self.q.add_site(self.m, f"https://{S}"); self.q.shop.shop = K.MarketDoor(self.k)

    def ask(self, i, site=S, role="owner"):
        me = types.SimpleNamespace(owner=self.m, name="Ama", role=role, device="d1", team=[], client=None)
        return self.q.door.call(me, {"visit": "a" * 20, "site": S, "changes": [], "asks": [{"id": i, "kind": "reviews", "data": {"site": site}}], "have": None}, T0 + D)["asks"][0]

    def test_searches_from_five_people_become_a_source_of_their_own(self):
        """By hand: 7 people looked for rice, 4 for oil and 9 typed a phone number: only rice arrives, with 7."""
        for w, n in (("Basmati rice", 7), ("oil", 4), ("0788 123 456", 9)): [self.k.looked_for(w, [self.rice, self.oil], f"{w}{i}", T0) for i in range(n)]
        a = Q.QueryAutomations(self.p, self.q); self.assertEqual(a.own_searches(self.m, {}, T0), {"words": 1}); self.assertEqual([(f["source"], f["value"]) for f in self.q.keep.figures(self.m, "basmati rice")], [("lynkomni_searches", 7)])
        w = screen(self.q, self.m, "Ama", "owner", S, (), None, T0)["world"]; self.assertEqual([x["word"] for x in w["words"]], ["basmati rice"], "seen without being followed"); self.assertNotIn("0788", json.dumps(w))
        self.assertIsNone(a.own_searches(self.m, {}, T0 + 40 * D), "old searches go"); self.assertEqual(self.q.keep.figures(self.m, "basmati rice"), []); self.assertIsNone(a.own_searches("somebody", {}, T0))

    def test_reviews_come_when_asked_without_who_wrote_them(self):
        o = self.bought(); self.k.review("b1", o, self.rice, 5, "Very good\nrice.", T0 + 1); self.k.review("b1", o, self.oil, 2, "Leaks.", T0 + 2); self.assertEqual(self.q.shop.report(self.m, S, T0)["reviews"], 2)
        r = self.ask(1); self.assertEqual((r["state"], r["reviews"]), ("accepted", ["Leaks.", "Very good rice."])); self.assertEqual(self.ask(2, role="viewer")["state"], "failed"); self.assertNotIn("b1", json.dumps(r))

    def test_what_is_out_of_stock_is_named_until_it_is_back(self):
        out = lambda: self.q.shop.report(self.m, S, T0)["out"]; self.assertEqual(out(), []); self.k.put(self.m, "Oil", "pantry", 50000, on_hand_milli=0, listing=self.oil, now=T0); self.assertEqual(out(), ["Oil"])
        self.k.put(self.m, "Oil", "pantry", 50000, on_hand_milli=2000, listing=self.oil, now=T0); self.assertEqual(out(), [])

    def test_a_clients_website_and_a_business_without_a_shop_get_nothing(self):
        self.q.db.execute("insert into qy_site(owner, site, front, client) values(?,'client.example','https://client.example/','c1')", (self.m,)); self.q.db.commit(); self.assertIsNone(self.q.shop.report(self.m, "client.example")); self.assertEqual(self.ask(3, "client.example")["state"], "failed")
        self.assertIsNone(screen(self.q, self.m, "Bo", "client", "client.example", (), "c1", T0)["world"]["shop"]); self.q.add_site("n", "https://none.example"); self.assertEqual(self.q.shop.report("n", "none.example", T0), {"reviews": 0, "out": []})
        self.q.shop.shop = None; self.assertIsNone(self.q.shop.report(self.m, S)); self.assertEqual(self.q.shop.week(self.m, T0), 0)


if __name__ == "__main__": unittest.main()
