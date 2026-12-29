"""Lists made together on LynkMarket (services/market.py; core/market_around.py)."""
import os
import unittest
import uuid

T0 = 1_800_000_000


class Around(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k = self.p.market; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "KE", "KES", now=T0)
        self.g = [self.k.put(self.m, f"Tea {i}", "pantry", 100 + i, on_hand_milli=9000, now=T0) for i in range(4)]
        self.l = self.k.new_list("ana", "Party"); self.k.save("ana", self.l, self.g[0]); self.code = self.k.share_list("ana", self.l)

    def test_others_add_only_when_the_owner_says_so_and_take_off_only_their_own(self):
        k, g, c = self.k, self.g, self.code
        self.assertEqual(k.add_to_list("ben", c, g[1]), {"refused": "closed"}); self.assertTrue(k.open_list("ana", self.l)); self.assertRaises(ValueError, k.open_list, "ben", self.l)
        self.assertEqual(k.add_to_list("ben", c, g[1]), {"added": g[1]}); self.assertEqual(k.add_to_list("cy", c, g[1]), {"refused": "twice"}); self.assertEqual(k.add_to_list("cy", c, "nothing"), {"refused": "unknown"})
        self.assertEqual((k.shared_list(c, "ben")["mine"], k.shared_list(c, "cy")["mine"]), ([g[1]], [])); self.assertNotIn("ben", str(k.shared_list(c)))
        self.assertFalse(k.take_off_list("cy", c, g[1])); self.assertFalse(k.take_off_list("ben", c, g[0])); self.assertTrue(k.got_on_list(c, g[0])); self.assertEqual(k.shared_list(c)["got"], [g[0]]); self.assertTrue(k.take_off_list("ben", c, g[1]))

    def test_stopping_ends_it_at_once_and_forgets_who_added_what(self):
        k, g, c = self.k, self.g, self.code; k.open_list("ana", self.l); k.add_to_list("ben", c, g[1]); k.got_on_list(c, g[0]); k.share_list("ana", self.l, on=False)
        self.assertIsNone(k.shared_list(c)); self.assertEqual(k.add_to_list("ben", c, g[2]), {"refused": "closed"}); self.assertNotIn("ben", str(k.lists[self.l])); self.assertEqual(k.lists[self.l]["items"], g[:2])
        self.assertRaises(ValueError, k.open_list, "ana", self.l)

    def test_topics_never_hold_items_with_their_own_rules(self):
        from core import market as M, market_around as R
        for t in R.R["topics"]:
            for c in t["categories"]: self.assertNotIn("rules", M.MARKET["categories"][c], c)
        ids = {t["id"] for t in R.R["topics"]}; self.assertFalse(ids & (set(M.MARKET["categories"]) | {"offers"})); self.assertEqual(len(ids), len(R.R["topics"]))


if __name__ == "__main__":
    unittest.main()
