"""LynkMarket's checks for fake goods (build section 12): the register, and what LynkSafety's decision does to an offer."""
import json, os, subprocess, sys, unittest, uuid
from core import market as M

ROOT, T0 = os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 1_800_000_000


class Register(unittest.TestCase):
    def test_the_copy_for_the_pages_is_fresh_and_the_rules_hold(self):
        self.assertEqual(subprocess.run([sys.executable, "tools/goods_checks_register.py", "--check"], cwd=ROOT, capture_output=True).returncode, 0)

    def test_a_weak_rule_is_refused(self):
        sys.path.insert(0, os.path.join(ROOT, "tools")); import goods_checks_register as G
        r, safety = (json.load(open(os.path.join(ROOT, "catalog", f), encoding="utf-8")) for f in ("goods-checks.v1.json", "safety.v1.json")); self.assertEqual(G.problems(r, safety), [])
        for part, key, value in (("brands", "approvals", 1), ("far_below", "shops", 4), ("decisions", "two_people", ["remove"])): self.assertTrue(G.problems({**r, part: {**r[part], key: value}}, safety))
        self.assertTrue(G.problems({**r, "signs": {**r["signs"], "far_below": {"points": 2, "why": "x"}}}, safety))


class Offers(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k = self.p.market; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0); self.p.business.db.execute("update biz set username=? where lynkoid=?", ("shop.one", self.m))
        self.bag = self.k.put(self.m, "Leather bag", "fashion", 30000, now=T0)

    def found(self): return M.find(list(self.k.listings.values()), "bag")["ids"]

    def test_two_people_and_never_the_shop(self):
        for by in (["omar"], ["omar", "omar"], ["omar", self.m], ["omar", " "]):
            with self.assertRaises(ValueError): self.k.safety_step(self.bag, "remove", "case1", by)
        with self.assertRaises(ValueError): self.k.safety_step(self.bag, "restore", "case1", ["nia"])
        with self.assertRaises(ValueError): self.k.safety_step(self.bag, "remove", " ", ["nia", "omar"])
        self.assertEqual(self.found(), [self.bag])

    def test_a_hidden_offer_leaves_search_and_still_opens_by_its_address(self):
        at = self.k.address(self.bag); self.k.safety_step(self.bag, "hide", "case1", ["nia", "omar"], T0); self.assertEqual(self.found(), []); self.assertEqual(M.counts(list(self.k.listings.values())), {}); self.assertEqual(self.k.at_address(at), {"listing": self.bag})
        self.k.put(self.m, "Leather bag, brown", "fashion", 30000, listing=self.bag, now=T0); self.assertEqual(self.found(), [])                              # a changed offer stays hidden
        self.k.safety_step(self.bag, "restore", "case1", ["tom"], T0); self.assertEqual(self.found(), [self.bag])

    def test_a_removed_offer_never_comes_back_by_the_shop_and_only_another_look_gives_it_back(self):
        at = self.k.address(self.bag); self.k.safety_step(self.bag, "remove", "case1", ["nia", "omar"], T0); self.assertEqual(self.found(), []); self.assertEqual(self.k.at_address(at), {"gone": self.bag})
        with self.assertRaises(ValueError): self.k.put(self.m, "Leather bag", "fashion", 30000, listing=self.bag, now=T0)
        with self.assertRaises(ValueError): self.k.safety_step(self.bag, "hide", "case1", ["nia", "omar"], T0)
        self.k.safety_step(self.bag, "restore", "case1", ["tom"], T0); self.assertEqual(self.found(), [self.bag])
        said = [e["payload"] for e in self.p.c.store.since(self.m) if e["type"] == "MarketOfferDecided"]; self.assertEqual([(x["step"], set(x)) for x in said], [("remove", {"listing", "step", "case"}), ("restore", {"listing", "step", "case"})])

    def test_what_the_shop_had_taken_down_itself_stays_down_after_another_look(self):
        self.k.take_down(self.m, self.bag); self.k.safety_step(self.bag, "remove", "case1", ["nia", "omar"], T0); self.k.safety_step(self.bag, "restore", "case1", ["tom"], T0); self.assertEqual(self.found(), [])


if __name__ == "__main__":
    unittest.main()
