"""An item's own page on LynkMarket (LynkMarket options, piece 10): details, a longer page in parts, words LynkAssist drafts only from
what the shop filled in, and two versions that take turns by the hour with totals only."""
import json
import os
import unittest
import uuid

from core import market_page as MG

T0 = 1_790_000_000 // 3600 * 3600


class Page(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.g = self.p.market, self.p.market_page; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "KE", "KES", now=T0)
        self.rice = self.k.put(self.m, "Rice", "pantry", 500, on_hand_milli=900_000, now=T0)

    def test_nothing_is_kept_while_anything_is_wrong_and_the_buyer_sees_what_was_kept(self):
        why = self.g.keep(self.m, self.rice, {"contents": "call +254 712 345 678"}, [{"head": "", "text": "x"}])["why"]; self.assertEqual(why, [["contents", "contact"], ["part:0", "empty"]]); self.assertEqual(self.g.seen(self.rice, T0)["details"], {})
        self.assertEqual(self.g.keep(self.m, self.rice, {"contents": " White rice ", "care": ""}, [{"head": "Cook it", "text": "Rinse it"}]), {"kept": True})
        s = self.g.seen(self.rice, T0); self.assertEqual((s["details"], s["parts"]), ({"contents": "White rice"}, [{"head": "Cook it", "text": "Rinse it", "picture": None}]))
        self.assertEqual(self.g.keep(self.m, self.rice, {}, [{"head": "Look", "text": "", "picture": "not-mine"}])["why"], [["part:0", "picture"]])
        with self.assertRaises(ValueError): self.g.keep(str(uuid.uuid4()), self.rice, {}, [])
        with self.assertRaises(PermissionError): self.g.keep(self.m, self.rice, {}, [], role="cashier")

    def test_lynkassist_writes_only_what_the_shop_said_and_changes_nothing(self):
        from services.assist_market import SellerAssist
        a = SellerAssist(self.p, self.m, "o1"); run = lambda: a.do("d1", "o1", "owner", "market_item_words", listing=self.rice, lang="fr", now=T0)
        r = run()["result"]; self.assertEqual((r["text"], r["missing"]), ("", ["contents", "keep", "origin"])); self.g.keep(self.m, self.rice, {"contents": "Riz blanc"}, [])
        r = run()["result"]; self.assertEqual((r["text"], r["label"], r["missing"]), ("Rice\nCe qu’il contient: Riz blanc", "suggestion", ["keep", "origin"])); self.assertEqual(self.k.listings[self.rice]["text"], "")

    def test_two_versions_take_turns_for_everybody_and_only_totals_are_kept(self):
        self.assertEqual(self.g.start(self.m, self.rice, {"what": "price"})["why"], "what"); self.assertTrue(self.g.start(self.m, self.rice, {"what": "name", "name": "Long rice"}, now=T0)["started"]); self.assertEqual(self.g.start(self.m, self.rice, {"what": "name", "name": "Other"})["why"], "running")
        self.assertEqual([self.g.seen(self.rice, T0 + 3600 * h)["name"] for h in (0, 1, 2)], ["Rice", "Long rice", "Rice"])
        for n in range(99): self.k.saw(self.rice, f"v{n}", now=T0 + 10); self.k.saw(self.rice, f"w{n}", now=T0 + 3700)
        self.assertEqual((self.g.result(self.m, self.rice)["enough"], self.g.result(self.m, self.rice)["a"]), (False, None))                 # too few is said as too few
        for n in range(200): self.k.saw(self.rice, f"x{n}", now=T0 + 10); self.k.saw(self.rice, f"y{n}", now=T0 + 3700)
        for n in range(30): self.k.order(f"b{n}", self.m, [{"listing": self.rice, "qty_milli": 1000}], "pickup", "cash", 500, f"k{n}", now=T0 + 3700)
        r = self.g.result(self.m, self.rice); self.assertEqual((r["a"], r["b"], r["better"]), ({"seen": 299, "orders": 0}, {"seen": 299, "orders": 30}, "b")); self.assertNotIn("b1", json.dumps(self.g.tests)); self.assertEqual(self.k.listings[self.rice]["name"], "Rice")
        self.g.stop(self.m, self.rice, "b", now=T0 + 7200); self.assertEqual((self.k.listings[self.rice]["name"], self.g.result(self.m, self.rice)), ("Long rice", None))
        self.g.start(self.m, self.rice, {"what": "name", "name": "Rice"}, now=T0); self.g.tick(T0 + 29 * 86400); self.assertEqual(self.g.seen(self.rice, T0 + 3600)["name"], "Long rice")       # it ends by itself


if __name__ == "__main__":
    unittest.main()
