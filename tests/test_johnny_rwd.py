"""Johnny's RWD-01 to RWD-20 (section 14, beat the leader for LynkRewards): twenty difficult days in loyalty programmes, on LynkRewards' own
engine, used on its own. Johnny works at Microsoft; shops, members and figures are invented samples in cents. Every expected figure is worked
by hand beside it (TST-001)."""
import json, os, unittest, uuid
from datetime import datetime, timezone

from core import reward_offers as O
from core import rewards as W

at = lambda y, m, d, h=12: datetime(y, m, d, h, tzinfo=timezone.utc).timestamp()
T0, DAY = at(2027, 3, 1), 86400                                                                # a Monday
PROG = {"points": {"every": 100, "give": 1, "months": 12}, "levels": [{"name": "Silver", "from": 500, "bonus_bp": 1000}, {"name": "Gold", "from": 2000, "bonus_bp": 2500}], "rewards": [{"id": "mug", "name": "Mug", "cost": 200}, {"id": "bag", "name": "Bag", "cost": 1000}]}
offer = lambda i, kind="times", value=2, **k: {"id": i, "name": i.title(), "kind": kind, "value": value, "from": "2027-03-01", "to": "2027-03-31", "pot": 100_000, **k}


class Rwd(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.r, self.w = self.p.reward_offers, self.p.rewards; self.m = self.shop(); self.n = 0
        self.ann = self.w.join("ann", self.m, True, now=T0)
    def shop(self, prog=PROG):
        m = str(uuid.uuid4()); self.p.business.create(m, "Contoso Coffee", "shop", "XX", "USD", now=T0); self.p.billing.set_plan(m, "lynkrewards", "max"); self.p.billing.set_plan(m, "lynkacc", "max"); self.w.set_programme(m, "owner", prog); return m
    def buy(self, total, who="ann", t=T0, m=None, **k): self.n += 1; return self.r.sale(m or self.m, f"s{self.n}", who, total, now=t, **k)
    def bal(self, who="ann", t=T0): return self.w.balance(who, self.m, t)
    def join(self, *names, t=T0): return [self.w.join(x, self.m, True, now=t) for x in names]

    def test_rwd_01_double_points_and_a_bigger_offer_on_one_sale(self):
        """Double points and 50 extra run together. A 30.00 sale has 30 points: doubled gives 30 more, the other 50 more. She gets the better one, once: 80. At 80.00: 80 + 80 = 160."""
        self.r.set_offer(self.m, "owner", offer("double")); self.r.set_offer(self.m, "manager", offer("fifty", "extra", 50))
        g = self.buy(3000); self.assertEqual((g["points"], g["offer"]), (80, "Fifty")); g = self.buy(8000); self.assertEqual((g["points"], g["offer"]), (160, "Double"))
        self.assertEqual(self.r.sale(self.m, "s2", "ann", 8000, now=T0)["points"], 160); self.assertEqual(self.bal(), 240)          # the same sale once more changes nothing
        with self.assertRaises(PermissionError): self.r.set_offer(self.m, "cashier", offer("x"))

    def test_rwd_02_happy_hour_on_tuesdays_for_tea_in_one_branch(self):
        """Only Tuesday, 15 to 18, tea, at the harbour, from 5.00. Six sales miss by one thing each; the seventh fits: 5 + 10 = 15 points."""
        self.r.set_offer(self.m, "owner", offer("tea", "times", 3, weekdays=[1], hours=[15, 18], items=["tea"], places=["harbour"], least=500)); tue = at(2027, 3, 2, 15); ok = dict(items={"tea": 1}, place="harbour")
        miss = [self.buy(500, t=at(2027, 3, 3, 15), **ok), self.buy(500, t=at(2027, 3, 2, 14), **ok), self.buy(500, t=at(2027, 3, 2, 18), **ok), self.buy(500, t=tue, items={"cake": 1}, place="harbour"), self.buy(500, t=tue, items={"tea": 1}, place="station"), self.buy(499, t=tue, **ok)]
        self.assertEqual([g["points"] for g in miss], [5, 5, 5, 5, 5, 4]); self.assertEqual(self.buy(500, t=tue, **ok)["points"], 15)

    def test_rwd_03_the_pot_runs_dry_at_noon(self):
        """A pot of 100 points, 40 extra a sale: 40, 40, then the last 20, then nothing. A refund of the first sale puts 40 back for the next member."""
        self.r.set_offer(self.m, "owner", offer("pot", "extra", 40, pot=100)); self.assertEqual([self.buy(1000)["points"] for _ in range(4)], [50, 50, 30, 10])
        self.assertEqual(self.r.refund(self.m, "s1", 1000, T0), 50); self.assertEqual(self.bal(), 90); self.assertEqual(self.buy(1000)["points"], 50); self.assertEqual(self.buy(1000)["points"], 10)
        with self.assertRaises(ValueError): self.r.set_offer(self.m, "owner", offer("pot", "extra", 400, pot=9000))
        self.r.end_offer(self.m, "owner", "pot")

    def test_rwd_04_half_a_basket_comes_back(self):
        """60.00 with double points: 60 + 60. Two refunds of 15.00 each take a quarter: 15 + 15, twice. She had spent 100, so 20 left − 30 leaves 10 owed, then 40, never money; the next 30.00 (60 points) pays it and leaves 20."""
        self.r.set_offer(self.m, "owner", offer("double")); self.buy(6000); W.take(self.w.members[self.ann]["lots"], 100, "2027-03-01")
        self.assertEqual(self.r.refund(self.m, "s1", 1500, T0), 30); x = self.w.members[self.ann]; self.assertEqual((self.bal(), x["debt"]), (0, 10)); self.assertEqual(self.r.refund(self.m, "s1", 1500, T0), 30); self.assertEqual(x["debt"], 40)
        self.buy(3000); self.assertEqual((self.bal(), x["debt"]), (20, 0))

    def test_rwd_05_a_streak_of_four_weeks(self):
        """Weeks 1, 2, then a missed week 3, then 4, 5, 6 and 7. The streak starts again after the miss and is won in week 7: 500 points once."""
        self.r.set_challenge(self.m, "owner", {"id": "four", "name": "Four weeks", "kind": "weeks", "need": 4, "from": "2027-03-01", "to": "2027-05-31", "points": 500}); self.r.join_challenge("ann", self.m, "four", T0); have = []
        for w in (0, 1, 3, 4, 5, 6): self.buy(1000, t=T0 + w * 7 * DAY); have.append(self.r.standing("ann", self.m, T0 + w * 7 * DAY)[0]["have"])
        self.assertEqual(have, [1, 2, 1, 2, 3, 4]); self.assertEqual(self.bal(t=T0 + 42 * DAY), 6 * 10 + 500); self.buy(1000, t=T0 + 49 * DAY); self.assertEqual(self.bal(t=T0 + 49 * DAY), 570)
        with self.assertRaises(ValueError): self.r.set_challenge(self.m, "owner", {"id": "no", "name": "Too short", "kind": "weeks", "need": 9, "from": "2027-03-01", "to": "2027-03-31", "points": 5})

    def test_rwd_06_a_challenge_won_with_goods_that_came_back(self):
        """Spend 100.00 for a voucher. 60 + 40 wins it; the 40.00 comes back and the unused voucher goes. She buys 40.00 again and wins it once more."""
        self.r.set_challenge(self.m, "owner", {"id": "hundred", "name": "Hundred", "kind": "spend", "need": 10_000, "from": "2027-03-01", "to": "2027-03-31", "reward": "Free cake"}); self.r.join_challenge("ann", self.m, "hundred", T0)
        self.buy(6000); self.assertEqual(self.w.vouchers, {}); self.buy(4000); self.assertEqual(len(self.w.vouchers), 1); self.r.refund(self.m, "s2", 4000, T0); self.assertEqual((len(self.w.vouchers), self.r.standing("ann", self.m, T0)[0]["have"]), (0, 6000))
        self.buy(4000); self.assertEqual(len(self.w.vouchers), 1)
        with self.assertRaises(ValueError): self.r.set_challenge(self.m, "owner", {"id": "hundred", "name": "Harder", "kind": "spend", "need": 20_000, "from": "2027-03-01", "to": "2027-03-31", "points": 1})      # never changed for who joined

    def test_rwd_07_a_friend_is_brought_and_waited_for(self):
        """Both get 100 once ben's purchase is 14 days old and kept. A purchase given back does not count; his next one does."""
        self.r.set_referral(self.m, "owner", 100, 100, 1000); code = self.r.invite("ann", self.m, T0); ben = self.r.brought("ben", self.m, f"{code[:4]}-{code[4:].lower()}", True, T0); self.buy(1000, "ben"); self.r.refund(self.m, "s1", 1000, T0 + DAY)
        self.assertEqual(self.r.referrals_due(self.m, T0 + 14 * DAY), []); self.buy(2500, "ben", T0 + 15 * DAY); self.assertEqual(self.r.referrals_due(self.m, T0 + 28 * DAY), []); self.assertEqual(self.r.referrals_due(self.m, T0 + 29 * DAY), [{"by": self.ann, "friend": ben}])
        self.assertEqual((self.bal(t=T0 + 29 * DAY), self.bal("ben", T0 + 29 * DAY), self.r.referrals_due(self.m, T0 + 30 * DAY)), (100, 125, []))

    def test_rwd_08_someone_farms_friends(self):
        """Ann cannot bring herself or a member, nor the same person twice. Twenty friends count in a month; the twenty-first is a please check, and nothing is taken away."""
        self.r.set_referral(self.m, "owner", 10, 0); code = self.r.invite("ann", self.m, T0)
        with self.assertRaises(ValueError): self.r.brought("ann", self.m, code, True, T0)
        for i in range(21): self.r.brought(f"f{i}", self.m, code, True, T0); self.buy(1000, f"f{i}")
        self.assertEqual(len(self.r.referrals_due(self.m, T0 + 14 * DAY)), 20); self.assertEqual(self.bal(t=T0 + 14 * DAY), 200); self.assertEqual([c["why"] for c in self.w.checks], ["many_friends"])
        self.w.leave("f0", self.m)
        with self.assertRaises(ValueError): self.r.brought("f0", self.m, code, True, T0 + 15 * DAY)
        with self.assertRaises(PermissionError): self.r.brought("new", self.m, code, False, T0)

    def test_rwd_09_points_for_a_review_never_for_its_stars(self):
        """The marketplace says a review happened: 15 points, once for each. What a person claims, a twice sent review and the fourth thing in a day give nothing."""
        self.r.set_actions(self.m, "owner", {"review": 15, "survey": 10}); h = lambda ref, src="market", t=T0, k="review": self.r.happened(self.m, "ann", k, ref, src, t)
        self.assertEqual([h("r1"), h("r1"), h("r2", "ann"), h("q1", "survey", k="survey"), h("r3"), h("r4")], [15, 0, 0, 10, 15, 0]); self.assertEqual(h("r4", t=T0 + DAY), 15); self.assertEqual(self.bal(t=T0 + DAY), 55)
        with self.assertRaises(ValueError): self.r.set_actions(self.m, "owner", {"five_stars": 100})

    def test_rwd_10_the_receipt_in_the_coat_pocket(self):
        """A forgotten purchase of 42.00 is claimed on day 29 with the receipt's code: 42 points, dated the day it was made. Ben cannot use the code again; day 30 is too late; a member's own sale is never open."""
        self.join("ben"); self.r.receipt(self.m, "old1", "QK7M-22", 4200, T0); self.r.receipt(self.m, "old2", "QK7M-23", 4200, T0); self.assertEqual(self.r.claim("ann", self.m, "QK7M-22", T0 + 29 * DAY)["points"], 42)
        for who, code, t in (("ben", "QK7M-22", 29), ("ben", "QK7M-23", 30), ("ben", "NOPE", 1)):
            with self.assertRaises(ValueError): self.r.claim(who, self.m, code, T0 + t * DAY)
        self.assertEqual(self.w.members[self.ann]["lots"][0]["until"], "2028-03-01")

    def test_rwd_11_a_cashier_who_is_generous(self):
        """Up to 500 points alone, with a reason. 501 waits for a second person who did not ask; nobody touches their own; taking off never goes below nothing."""
        tom = self.join("tom")[0]; c = self.r.care; self.assertEqual(c(self.m, "tom", "cashier", self.ann, 500, "missing_points", T0)["state"], "done"); big = c(self.m, "tom", "cashier", self.ann, 501, "goodwill", T0); self.assertEqual((big["state"], self.bal()), ("waiting", 500))
        for who, role in (("tom", "manager"), ("eva", "cashier")):
            with self.assertRaises(PermissionError): self.r.care_yes(self.m, big["id"], who, role, T0)
        self.r.care_yes(self.m, big["id"], "eva", "manager", T0); self.assertEqual(self.bal(), 1001); self.assertEqual(self.r.care_yes(self.m, big["id"], "eva", "manager", T0)["state"], "done"); self.assertEqual(self.bal(), 1001)
        with self.assertRaises(PermissionError): c(self.m, "tom", "cashier", tom, 5, "goodwill", T0)
        with self.assertRaises(ValueError): c(self.m, "tom", "cashier", self.ann, 5, "because", T0)
        low = c(self.m, "tom", "cashier", self.ann, -400, "mistake", T0); self.assertEqual((low["points"], self.bal()), (-400, 601)); self.w.redeem("ann", self.m, "mug", T0); w = c(self.m, "tom", "cashier", self.ann, -450, "mistake", T0); self.assertEqual((w["points"], self.bal()), (-401, 0))

    def test_rwd_12_twenty_five_ask_for_twenty_bags(self):
        """20 bags, one each, for Silver and up. 25 Silver members ask: 20 get one, 5 keep their points. A member without the level and a second bag are refused before a point is taken."""
        self.r.set_stock(self.m, "owner", "bag", left=20, level=0, each=1); ids = self.join(*[f"p{i}" for i in range(25)])
        for i in range(25): self.buy(100_000, f"p{i}")                                        # 1,000 points and Silver
        got = 0
        for i in range(25):
            try: self.r.redeem(f"p{i}", self.m, "bag", T0); got += 1
            except ValueError: self.assertEqual(self.bal(f"p{i}"), 1000)
        self.assertEqual(got, 20); self.r.set_stock(self.m, "owner", "mug", left=None, level=1); self.buy(30_000)
        with self.assertRaises(PermissionError): self.r.redeem("ann", self.m, "mug", T0)
        self.assertEqual(self.bal(), 300)

    def test_rwd_13_the_auditor_asks_what_the_points_are_worth(self):
        """100 points are worth 1.00. 1,000 given: 200 used, 0 ran out, so 800 are left, worth 8.00; used share 200/200 = 100%. A year later the 800 ran out and 600 new ones came: the share is 200/1,000 = 20%, so 6.00 × 20% = 1.20."""
        self.r.set_worth(self.m, "owner", 100); self.buy(100_000); self.r.redeem("ann", self.m, "mug", T0); self.assertEqual(self.r.liability(self.m, T0), {"points": 800, "worth": 800, "used_share_bp": 10_000, "expected": 800, "too_little_history": False})
        t = at(2028, 4, 1); self.w.members[self.ann]["level"] = -1; self.w.members[self.ann]["level_until"] = None; self.buy(60_000, t=t); d = self.r.liability(self.m, t); self.assertEqual((d["points"], d["worth"], d["used_share_bp"], d["expected"]), (600, 600, 2000, 120))
        m = self.shop(); self.r.set_worth(m, "owner", 100); self.w.join("ann", m, True, now=T0); self.r.sale(m, "z", "ann", 5000, now=T0); self.assertTrue(self.r.liability(m, T0)["too_little_history"]); self.assertEqual(self.r.liability(m, T0)["expected"], 50)

    def test_rwd_14_the_books_get_a_draft_for_a_second_person(self):
        """8.00 owed in points goes from sales to what is owed, as a draft the preparer cannot post. Next time only the change goes: 90.00 more gives 90 points and the Silver 10%: 0.99."""
        self.r.set_worth(self.m, "owner", 100); self.buy(80_000); d = self.r.draft(self.m, "owner", "ann", T0); self.assertEqual((d["change"], d["owed"], d["journal"]["state"]), (800, 800, "awaiting_approval"))
        with self.assertRaises(PermissionError): self.p.books.approve_journal(self.m, d["journal"]["pending"], "ann")
        self.p.books.approve_journal(self.m, d["journal"]["pending"], "eva"); self.assertIsNone(self.r.draft(self.m, "owner", "ann", T0)); self.buy(9_000); self.assertEqual(self.r.draft(self.m, "owner", "ann", T0)["change"], 99)   # Silver now: 90 + 10% = 99

    def test_rwd_15_try_the_generous_programme_on_last_quarter(self):
        """Ten sales of 50.00: today 50 points each, 500 in all, worth 5.00, 1% of 500.00. With 3 points a dollar: Silver (500) is reached after four sales, so 4 × 150 + 6 × 165 = 1,590 points, 15.90, 3.18%. Nothing is written."""
        self.r.set_worth(self.m, "owner", 100); [self.buy(5000, t=T0 + i * DAY) for i in range(10)]; was = self.bal(t=T0 + 10 * DAY); new = {**PROG, "points": {"every": 100, "give": 3, "months": 12}}; d = self.r.trial(self.m, "owner", new, 90, T0 + 10 * DAY)
        self.assertEqual((d["now"]["points"], d["cost_now_bp"], d["new"]["points"], d["new"]["worth"], d["cost_new_bp"]), (500, 100, 1590, 1590, 318)); self.assertEqual(self.bal(t=T0 + 10 * DAY), was); self.assertEqual(self.w.programmes[self.m], PROG)
        with self.assertRaises(ValueError): self.r.trial(self.m, "owner", {"points": {"every": 0, "give": 1}}, 90, T0)

    def test_rwd_16_does_the_offer_work_or_would_they_have_come_anyway(self):
        """A fifth of 100 members never gets the offer, chosen by chance and always the same ones. Those with it spend 30.00, those without 20.00: 10.00 more, shown as a view. Four members are never shown."""
        o = offer("test", hold_bp=2000); self.r.set_offer(self.m, "owner", o); ids = dict(zip([f"q{i}" for i in range(100)], self.join(*[f"q{i}" for i in range(100)]))); held = {k for k, i in ids.items() if O.held_back(o, i)}
        self.assertEqual(held, {k for k, i in ids.items() if O.held_back(o, i)}); self.assertTrue(5 <= len(held) <= 40, len(held))
        for k in ids: g = self.buy(2000 if k in held else 3000, k); self.assertEqual("offer" in g, k not in held)
        spent = {i: 2000 if k in held else 3000 for k, i in ids.items()}; self.assertEqual(O.proof(o, spent)["difference"], 1000); d = self.r.proof(self.m, "owner", "test"); self.assertEqual(d["with_n"] + d["without_n"], 101)      # ann is a member too and bought nothing
        self.assertIsNone(O.proof(o, {i: 1 for i in list(spent)[:4]}))

    def test_rwd_17_only_when_it_is_really_close(self):
        """Silver is 500: at 400 (80%) she hears 100 to go, at 399 nothing. Told once in thirty days, whatever happens."""
        self.join("ben", "cy"); self.buy(40_000); self.buy(39_900, "ben"); self.buy(16_000, "cy"); self.assertEqual({(x["what"], x["name"], x["left"]) for x in self.r.close_by(self.m, T0)}, {("level", "Silver", 100), ("reward", "Mug", 40)})
        self.assertEqual(self.r.close_by(self.m, T0 + 29 * DAY), []); self.assertEqual(len(self.r.close_by(self.m, T0 + 30 * DAY)), 2)

    def test_rwd_18_points_for_the_school_roof(self):
        """The shop promised 0.50 for 100 points. Ann gives 300, ben 101: 401 points are worth 2.00 to the roof (200.5 rounded down once), owed by the shop. LynkOmni holds nothing."""
        self.join("ben"); self.r.set_cause(self.m, "owner", "roof", "School roof", 50); self.buy(30_000); self.buy(20_000, "ben"); self.assertEqual(self.r.give_to_cause("ann", self.m, "roof", 300, T0), 150); self.assertEqual(self.r.give_to_cause("ben", self.m, "roof", 101, T0), 200)
        self.assertEqual((self.bal(), self.bal("ben")), (0, 99))
        with self.assertRaises(ValueError): self.r.give_to_cause("ben", self.m, "roof", 100, T0)

    def test_rwd_19_a_family_across_two_shops(self):
        """Two shops share one programme. Offers of the home shop count in both, a challenge counts places, and the family spends together: 210 + 30 = 240, ben takes the mug with his own 30 and 170 of hers."""
        two = self.shop(); self.w.programmes.pop(two); self.w.share(two, self.m, True, True); self.join("ben"); self.r.set_challenge(self.m, "owner", {"id": "both", "name": "Both shops", "kind": "places", "need": 2, "from": "2027-03-01", "to": "2027-03-31", "points": 10}); self.r.join_challenge("ann", self.m, "both", T0)
        self.buy(10_000); self.buy(10_000, m=two); self.assertEqual(self.bal(), 210); self.buy(3000, "ben", m=two); self.w.start_family("ann", self.m); self.w.ask_family("ann", self.m, self.w.by[(self.m, "ben")]); self.w.join_family("ben", self.m, True); self.assertEqual(self.bal(), 240)
        self.r.redeem("ben", two, "mug", T0); self.assertEqual((W.balance(self.w._of("ben", two)["lots"], "2027-03-01"), W.balance(self.w.members[self.ann]["lots"], "2027-03-01")), (0, 40))      # ben's own 30 first, then 170 of ann's 210

    def test_rwd_20_a_member_leaves_and_nothing_of_theirs_stays(self):
        """Ann leaves on the day of a refund. Her points, vouchers and place in the challenge end; the pot gets its points back; no event ever carried her name, a code or a contact."""
        self.r.set_offer(self.m, "owner", offer("double")); self.r.set_referral(self.m, "owner", 5, 5); code = self.r.invite("ann", self.m, T0); self.buy(5000); given = dict(self.r.given); self.w.leave("ann", self.m); self.assertEqual(self.r.refund(self.m, "s1", 5000, T0), 0)
        self.assertEqual((sum(given.values()), sum(self.r.given.values())), (50, 0)); self.assertRaises(KeyError, self.r.standing, "ann", self.m, T0); log = json.dumps([e["payload"] for e in self.p.c.store.since(self.m)]); self.assertNotIn('"ann"', log); self.assertNotIn(code, log); self.assertNotIn(code, str(self.r.codes))

    def test_the_automations_tell_only_who_agreed_and_take_nothing(self):
        """LynkFlow runs them once a day: a friend's points are told to both, a please check reaches the owner once."""
        self.r.set_referral(self.m, "owner", 10, 20); self.r.brought("ben", self.m, self.r.invite("ann", self.m, T0), True, T0); self.buy(1000, "ben", served_by="ben"); day = lambda n: self.p.flow.tick("daily", [self.m], now=T0 + n * DAY)
        day(1); day(14); day(15); self.assertEqual((self.bal(t=T0 + 15 * DAY), self.bal("ben", T0 + 15 * DAY)), (10, 30)); self.assertEqual(sorted(x["kind"] for x in self.p.notifier.lines.values() if x["kind"] == "friend_points_given"), ["friend_points_given"] * 2)
        self.assertEqual([c.get("said") for c in self.w.checks], [True])


if __name__ == "__main__":
    unittest.main()
