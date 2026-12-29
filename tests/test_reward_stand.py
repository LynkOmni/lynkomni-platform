"""The LynkRewards stand (core/reward_stand.py, services/reward_stand.py). Every figure is worked by hand beside it."""
import json, os, unittest, uuid
from core import reward_stand as C

T0, D = 1_800_000_000, 86400
PROG = {"points": {"every": 100, "give": 1, "months": 12}, "stamps": [{"id": "coffee", "need": 3, "least": 500, "reward": "Coffee"}], "rewards": [{"id": "cake", "name": "Cake", "cost": 50}]}


class Stand(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.r, self.s = self.p.rewards, self.p.reward_stand; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0); self.r.set_programme(self.m, "owner", PROG)

    def test_the_phone_says_yes_and_the_stand_never_learns_a_name(self):
        c = self.s.code(self.m, "st1", T0); self.assertEqual(self.s.read("ama", c, T0), {"shop": "Shop", "member": False}); self.assertIsNone(self.s.view("st1", T0))
        with self.assertRaises(PermissionError): self.s.say_yes("ama", c, False, now=T0)
        self.s.say_yes("ama", c, True, now=T0); self.r.sale(self.m, "s1", "ama", 6000, now=T0); v = self.s.view("st1", T0)
        self.assertEqual((v["points"], v["card"], v["stamps"], v["rewards"][0]["enough"]), (60, False, [{"reward": "Coffee", "have": 1, "need": 3}], True))           # 6000 / 100
        self.assertNotIn("ama", json.dumps(v)); self.assertNotIn(c, json.dumps(self.p.c.store.since(self.m)))
        with self.assertRaises(ValueError): self.s.say_yes("ben", c, True, now=T0)                                                                                     # used
        old = self.s.code(self.m, "st1", T0); new = self.s.code(self.m, "st1", T0 + 5); self.assertIsNone(self.s.read("ben", old, T0 + 6)); self.assertIsNone(self.s.read("ben", new, T0 + 5 + 120)); self.assertTrue(self.s.read("ben", new, T0 + 5 + 119))

    def test_a_reward_costs_its_points_once_and_the_visit_ends_by_itself(self):
        self.s.say_yes("ama", self.s.code(self.m, "st1", T0), True, now=T0); self.r.sale(self.m, "s1", "ama", 6000, now=T0); i = self.s.take("st1", "cake", T0 + 1); self.assertEqual(self.r.use(self.m, i, "s2", T0 + 2), "used")
        self.assertEqual(self.s.view("st1", T0 + 2)["points"], 10)                                                                                                     # 60 - 50
        with self.assertRaises(ValueError): self.s.take("st1", "cake", T0 + 3)
        self.assertIsNone(self.s.view("st1", T0 + 1 + 120))
        with self.assertRaises(ValueError): self.s.take("st1", "cake", T0 + 130)

    def test_a_paper_card_works_like_cash_and_goes_into_an_account_once(self):
        card = self.s.new_card(self.m, "st1", T0); self.assertRegex(card, r"^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$"); self.assertNotIn(card.replace("-", ""), json.dumps([k for k in map(str, self.r.by)])); self.s.end("st1")
        who = self.s._card(self.m, card); [self.r.sale(self.m, f"c{n}", who, 2000, now=T0 + n * D) for n in range(2)]; self.s.read_card(self.m, "st1", card.lower(), T0 + D); self.assertEqual(self.s.view("st1", T0 + D)["points"], 40)      # 20 + 20
        self.r.join("ama", self.m, True, now=T0); self.r.sale(self.m, "a1", "ama", 3000, now=T0)                                                                       # 30 points, 1 stamp
        self.s.keep_card("ama", self.m, card, True, T0 + 2 * D); x = self.r._of("ama", self.m); self.assertEqual((self.r.balance("ama", self.m, T0 + 2 * D), x["stamps"]["coffee"]), (70, 0))   # 30 + 40; 1 + 2 stamps = a full card
        self.assertEqual([v["what"] for v in self.r.vouchers.values() if v["member"] == x["id"]], ["Coffee"])
        with self.assertRaises(ValueError): self.s.keep_card("ben", self.m, card, True, T0 + 2 * D)
        self.assertEqual(self.r.refund(self.m, "c0", 2000, T0 + 3 * D), 20); self.assertEqual(self.r.balance("ama", self.m, T0 + 3 * D), 50)                           # goods bought with the card came back

    def test_guessing_cards_stops_the_stand_for_a_while(self):
        for n in range(5): self.assertRaises(ValueError, self.s.read_card, self.m, "st1", "AAAA-BBBB-CCCC", T0 + n)
        card = self.s.new_card(self.m, "st2", T0)
        with self.assertRaisesRegex(ValueError, "locked"): self.s.read_card(self.m, "st1", card, T0 + 5)
        self.s.read_card(self.m, "st1", card, T0 + 600); self.assertEqual(self.s.view("st1", T0 + 600)["points"], 0)

    def test_a_card_of_another_shop_is_not_known_here(self):
        o = str(uuid.uuid4()); self.p.business.create(o, "Other", "shop", "XX", "USD", now=T0); self.r.set_programme(o, "owner", PROG); card = self.s.new_card(o, "x", T0)
        with self.assertRaisesRegex(ValueError, "card"): self.s.read_card(self.m, "st1", card, T0)
        self.assertEqual(C.clean(" abcd-efgh jkmn"), "ABCDEFGHJKMN")


if __name__ == "__main__": unittest.main()
