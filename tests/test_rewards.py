"""LynkRewards for its members (section 7; SERVICES UPDATE 67.4). Every expected figure is worked by hand."""
import json, os, unittest, uuid
from datetime import datetime, timezone

from core import rewards as W

T0 = datetime(2027, 1, 10, 12, tzinfo=timezone.utc).timestamp(); DAY = 86400
PROG = {"points": {"every": 100, "give": 2, "months": 12}, "levels": [{"name": "Silver", "from": 100, "bonus_bp": 1000}, {"name": "Gold", "from": 500, "bonus_bp": 5000}],
        "stamps": [{"id": "coffee", "need": 3, "least": 300, "reward": "Free coffee"}], "rewards": [{"id": "mug", "name": "Mug", "cost": 150}], "cashback_bp": 100, "birthday_reward": "Cake", "club": {"month": 500, "year": 5000}}


class Members(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.w = self.p.rewards; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0)
        self.w.set_programme(self.m, "owner", PROG); self.ann = self.w.join("ann", self.m, True, now=T0)

    def told(self, k): return [x for x in self.p.notifier.lines.values() if x["kind"] == k]
    def buy(self, n, total, who="ann", t=T0, **kw): return self.w.sale(self.m, f"s{n}", who, total, now=t, **kw)

    def test_points_levels_and_the_bonus(self):
        self.assertEqual(self.buy(1, 4999)["points"], 98)                                   # 49 x 2
        self.assertEqual(self.buy(1, 4999)["points"], 98); self.assertEqual(self.w.balance("ann", self.m, T0), 98)      # the same sale once
        self.assertEqual(self.buy(2, 100)["points"], 2)                                     # 100 earned: Silver from now
        self.assertEqual([x["facts"]["level"] for x in self.told("reward_level_changed")], ["Silver"])
        self.assertEqual(self.buy(3, 20000)["points"], 440)                                 # 400 + 10%
        self.assertEqual([x["facts"]["level"] for x in self.told("reward_level_changed")], ["Silver", "Gold"])          # 98 + 2 + 400 = 500, bonus left out
        self.assertEqual(self.buy(4, 1000)["points"], 30); self.assertEqual(self.w.balance("ann", self.m, T0), 570)     # 20 + 50%; 98 + 2 + 440 + 30
        log = json.dumps([e["payload"] for e in self.p.c.store.of(self.m, "RewardLevelChanged", "AutomationRan", "StoreCreditIssued")]); self.assertNotIn('"ann"', log)

    def test_a_level_stays_a_year_and_then_follows_the_points(self):
        self.buy(1, 25000); self.assertEqual(self.w.mine("ann", T0)[0]["level"], "Gold")
        self.w.daily_levels(self.m, T0 + 365 * DAY); self.assertEqual(self.w.members[self.ann]["level"], 1)
        self.w.daily_levels(self.m, T0 + 366 * DAY); self.assertEqual(self.w.members[self.ann]["level"], -1)

    def test_a_refund_takes_its_points_back_and_never_money(self):
        self.buy(1, 10000); self.w.redeem("ann", self.m, "mug", T0)                          # 200 earned, 150 spent, 50 left
        self.assertEqual(self.w.refund(self.m, "s1", 5000, T0), 100); self.assertEqual(self.w.balance("ann", self.m, T0), 0)   # 100 due: 50 taken, 50 owed
        self.assertEqual(self.buy(2, 5000)["points"], 110)                                   # Silver was reached and stays: 100 + 10%
        self.assertEqual(self.w.balance("ann", self.m, T0), 60)                              # 110 less the 50 owed
        self.assertEqual(self.w.refund(self.m, "s1", 99999, T0), 100); self.assertEqual(self.w.refund(self.m, "s1", 1, T0), 0)   # never more than the sale gave

    def test_points_run_out_on_their_day_and_are_told_once(self):
        self.buy(1, 10000); self.buy(2, 10000, t=T0 + 30 * DAY)                              # 200 until 10 January 2028; 200 + 10% until 9 February 2028
        tick = lambda d: self.p.flow.tick("daily", [self.m], now=T0 + d * DAY)
        tick(350); self.assertEqual(self.told("points_expiring"), []); tick(351); tick(352)  # 27 December: 14 days before
        self.assertEqual([x["facts"] for x in self.told("points_expiring")], [{"points": 200, "day": "2028-01-10"}])
        self.assertEqual(self.w.balance("ann", self.m, T0 + 365 * DAY), 420); self.assertEqual(self.w.balance("ann", self.m, T0 + 366 * DAY), 220)

    def test_stamps_vouchers_and_store_credit(self):
        self.assertEqual(self.buy(0, 299)["vouchers"], []); got = [self.buy(i, 300, t=T0 + (i // 3) * DAY)["vouchers"] for i in range(1, 6)]
        self.assertEqual([len(x) for x in got], [0, 0, 1, 0, 0]); v = got[2][0]                 # 299 is under the least; the third stamp fills the card
        self.assertEqual([self.w.use(self.m, v, "till-1", T0 + DAY), self.w.use(self.m, v, "till-1", T0 + DAY), self.w.use(self.m, v, "till-2", T0 + DAY), self.w.use(str(uuid.uuid4()), v, "x", T0)], ["used", "used", "already_used", "unknown"])
        self.assertEqual(sum(e["payload"]["amount"] for e in self.p.c.store.of(self.m, "StoreCreditIssued")), 17); self.assertEqual(self.p.office_money.stored_value(self.m)["owed"]["store_credit"], 17)   # 1% rounded down: 2 + 5 x 3
        for i in range(10, 15): self.buy(i, 300, t=T0 + 9 * DAY)
        self.assertEqual(self.w.mine("ann", T0 + 9 * DAY)[0]["stamps"][0]["have"], 2)           # 2 + 3 a day at most = one full card and 2 again

    def test_family_giving_and_leaving(self):
        ben = self.w.join("ben", self.m, True, now=T0); cat = self.w.join("cat", self.m, True, now=T0); self.buy(1, 4000); self.buy(2, 4000, "ben")       # 80 each
        with self.assertRaises(ValueError): self.w.redeem("ann", self.m, "mug", T0)
        self.w.start_family("ann", self.m); self.w.ask_family("ann", self.m, ben); self.assertTrue(self.w.join_family("ben", self.m, True)); self.assertEqual(self.w.balance("ben", self.m, T0), 160)
        self.w.redeem("ben", self.m, "mug", T0); self.assertEqual([x["own_points"] for w in ("ann", "ben") for x in self.w.mine(w, T0)], [10, 0])          # Ben's 80 first, then 70 of Ann's
        self.w.leave_family("ann", self.m); self.assertEqual(self.w.balance("ben", self.m, T0), 0); self.assertFalse(self.w.join_family("cat", self.m, True))
        self.w.give("ann", self.m, cat, 10, T0 + DAY); self.assertEqual(self.w.members[cat]["lots"][0]["until"], "2028-01-10"); self.assertEqual(self.w.members[cat]["level"], -1)
        with self.assertRaises(ValueError): self.w.give("ann", self.m, self.ann, 1, T0)

    def test_birthdays_keep_no_year_and_come_once(self):
        with self.assertRaises(ValueError): self.w.set_birthday("ann", self.m, "02-30", True, T0)
        self.w.set_birthday("ann", self.m, "02-29", True, T0); tick = lambda iso: (self.p.flow.tick("daily", [self.m], now=datetime.fromisoformat(iso + "T13:00:00+00:00").timestamp()), len(self.told("birthday_reward")))[1]
        self.assertEqual([tick("2027-02-27"), tick("2027-02-28"), tick("2027-03-01"), tick("2028-02-28"), tick("2028-02-29")], [0, 1, 1, 1, 2])          # 2027 has no 29 February
        with self.assertRaises(PermissionError): self.w.set_birthday("ann", self.m, "03-05", True, T0 + 40 * DAY)
        self.assertNotIn("02-29", json.dumps([e["payload"] for e in self.p.c.store.of(self.m, "BirthdayRewardIssued", "AutomationRan")]))

    def test_a_club_counts_only_on_the_provider_s_word(self):
        a = self.w.ask_club("ann", self.m, "month"); self.assertFalse(self.w.in_club("ann", self.m, T0)); self.w.provider_answer(a["payment"], True, T0); self.w.provider_answer(a["payment"], True, T0)
        self.assertEqual(self.w.members[self.ann]["club"]["until"], "2027-02-10"); b = self.w.ask_club("ann", self.m, "year"); self.w.provider_answer(b["payment"], True, T0 + DAY)
        self.assertEqual(self.w.members[self.ann]["club"]["until"], "2028-02-10"); self.w.stop_club("ann", self.m); self.assertTrue(self.w.in_club("ann", self.m, T0 + 100 * DAY))
        c = self.w.ask_club("ann", self.m, "month"); self.w.leave("ann", self.m); self.assertEqual(self.w.provider_answer(c["payment"], True, T0), "refund_due")

    def test_a_voucher_goes_to_somebody_else_once_and_the_old_one_stops(self):
        self.buy(1, 30000); v = self.w.redeem("ann", self.m, "mug", T0); code = self.w.pass_on("ann", self.m, v, T0); self.assertEqual(len(code), 14); self.assertNotIn(v, self.w.vouchers); self.assertEqual(self.w.mine("ann", T0)[0]["vouchers"], [])
        self.assertNotIn(code.replace("-", ""), repr(self.w.__dict__)); i = self.w.by_code(code.lower()); self.assertEqual(self.w.vouchers[i]["member"], None)
        with self.assertRaises(PermissionError): self.w.take_in("zoe", code, False, T0)
        self.assertEqual(self.w.take_in("zoe", code, True, T0), i); self.assertEqual([x["id"] for x in self.w.mine("zoe", T0)[0]["vouchers"]], [i])
        for bad in (lambda: self.w.take_in("ann", code, True, T0), lambda: self.w.pass_on("zoe", self.m, i, T0)):
            with self.assertRaises(ValueError): bad()
        self.assertEqual(self.w.use(self.m, i, "till-1", T0), "used")

    def test_what_was_earned_and_used_adds_up_line_by_line(self):
        self.buy(1, 30000); self.w.redeem("ann", self.m, "mug", T0); self.w.refund(self.m, "s1", 30000, T0); x = self.w.members[self.ann]; self.assertEqual(sum(l["n"] for l in x["log"]), W.balance(x["lots"], "2027-01-10") - x["debt"]); self.assertEqual([l["what"] for l in x["log"]], ["sale", "reward", "refund"])

    def test_please_check_never_takes_anything_away(self):
        for i in range(12): self.buy(i, 100)
        self.buy(50, 100, served_by="ann"); self.assertEqual([c["why"] for c in self.w.figures(self.m)["please_check"]], ["many_sales", "own_sale"]); self.assertEqual(self.w.balance("ann", self.m, T0), 26); self.assertIsNone(self.w.figures(self.m)["members"])

    def test_the_plan_the_yes_and_a_programme_that_does_not_fit(self):
        with self.assertRaises(PermissionError): self.w.join("eve", self.m, False)
        for i in range(49): self.w.join(f"p{i}", self.m, True, now=T0)
        with self.assertRaises(PermissionError): self.w.join("eve", self.m, True, now=T0)       # 50 members on Free
        for bad in ({"points": {"every": 0, "give": 1}}, {"points": {"every": 100, "give": 1, "months": 1}}, {"levels": [{"name": "A", "from": 5, "bonus_bp": 0}, {"name": "B", "from": 5, "bonus_bp": 0}]}, {"stamps": [{"id": "x", "need": 2, "least": 0, "reward": "r"}]}, {"cashback_bp": 2001}): self.assertIsNotNone(W.programme_problem(bad), bad)
        other = str(uuid.uuid4())
        with self.assertRaises(PermissionError): self.w.share(other, self.m, True, False)
        self.w.share(other, self.m, True, True); self.assertEqual(self.w.balance("ann", other, T0), 0); self.p.rewards.gone("ann"); self.assertEqual(self.w.mine("ann"), [])

    def test_running_it_by_hand_and_together(self):
        u, w, m = self.p.reward_run, self.w, self.m; day = "2027-01-10"; w.join("ben", m, True, now=T0); ben = w._of("ben", m)["id"]
        with self.assertRaises(PermissionError): u.look(m, "cashier", "tom", ben, now=T0)
        self.assertNotIn("looks", w.members[ben]); u.look(m, "owner", "eve", ben, now=T0); self.assertEqual(w.members[ben]["looks"], [{"by": "eve", "day": day}]); self.assertEqual(next(x for x in w.mine("ben", now=T0))["looked"], [day])
        u.leave_out(m, "owner", ben, "staff", now=T0); self.assertEqual(w.sale(m, "x1", "ben", 9000, now=T0)["points"], 0); self.assertEqual(w.mine("ben", now=T0)[0]["out"], "staff"); u.leave_out(m, "owner", ben, None, now=T0)
        self.assertEqual(u.bring_old(m, "owner", [{"card": "A-1", "points": 40}]), 1); self.assertNotIn("A1", repr(u.old))                                             # the card's number is kept only as a digest
        with self.assertRaises(PermissionError): u.take_old(m, "ben", ben, "a 1", now=T0)
        self.assertEqual(u.take_old(m, "eve", ben, "a 1", now=T0), 40); self.assertEqual(w.balance("ben", m, T0), 40)
        with self.assertRaises(ValueError): u.take_old(m, "eve", ben, "a 1", now=T0)
        u.ask_two(m, "owner", self.ann, ben); self.assertFalse(u.say_two("ann", m, True, now=T0)); self.assertTrue(u.say_two("ben", m, True, now=T0)); self.assertEqual(w.balance("ann", m, T0), 40); self.assertEqual(w.mine("ben", now=T0), [])
        u.set_messages(m, "owner", ["points_expiring"]); self.assertFalse(u.may_tell(m, "points_expiring")); self.assertTrue(u.may_tell(m, "reward_nearly"))
        other = str(uuid.uuid4()); u.ask_share(other, "owner", m); self.assertEqual(w.home(other), other)
        with self.assertRaises(PermissionError): u.answer_share(m, "cashier", other, True)
        self.assertTrue(u.answer_share(m, "owner", other, True)); self.assertEqual(w.home(other), m); u.stop_share(other, "owner", other); self.assertEqual(w.home(other), other)

    def test_an_offer_for_quiet_hours_goes_by_the_shop_s_own_clock(self):
        from services import reward_offers as RO
        self.assertEqual([RO._hour(T0, z) for z in ("UTC", "Africa/Kigali", "Asia/Tokyo")], [12, 14, 21])

    def test_the_copies_for_devices_are_current(self):
        from tools import rewards_vectors as V
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        for path, want in V.files().items():
            with open(os.path.join(root, path), encoding="utf-8") as f: self.assertEqual(f.read(), want, f"{path}: run python3 tools/rewards_vectors.py")


if __name__ == "__main__":
    unittest.main()
