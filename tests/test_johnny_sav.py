"""Johnny's 20 difficult tasks for LynkSaver (SAV-01 to SAV-20; the beat the leader rule). Johnny runs a group of companies in several countries;
all names and amounts are invented. Every expected figure is worked by hand and written beside it."""
import copy, os, sys, unittest
from datetime import date as D
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import saver, saver_areas, saver_tool as R
from services.platform import Platform

J1, AREA = D(2027, 1, 1), "lynkcheckout.basket"
F1, M1 = D(2027, 2, 1), D(2027, 3, 1)


class Johnny(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None); self.p = Platform(); self.d, self.t = self.p.plans, self.p.saver_tool
        self.d.role = lambda account, person: {"johnny": "owner", "ben": "manager", "eva": "accountant"}.get(person)
        q = mock.patch.dict(saver_areas.REGISTER["law_checked"], {"US": [AREA], "RW": [AREA]}); q.start(); self.addCleanup(q.stop)

    def shop(self, name, land="US"):
        self.p.register(name, land); self.p.shared.set_role(name, "ana", "manager", "boss"); return name
    def do(self, a, act, plan, tier=None, every="month", day=J1, paid=True, **k):
        q = self.d.quote(a, act, plan, tier, every, day, **k); r = self.d.accept(a, "johnny", q["id"]); return self.d.provider_answer(a, q["id"], paid, day) if r["state"] == "sent" else r
    def price(self, a, day=J1): return self.d.look(a, "johnny", day)["price"]
    def rule_on(self, m, tier="pro", steps=((2, 500), (3, 1000)), day="2027-01-01", **more):
        self.t.tier = lambda a, b: tier; r = {**R.start(AREA, "r1", "Take three"), "steps": [list(x) for x in steps], **more}
        self.assertEqual(self.t.keep(m, "ana", r), []); self.t.effect(m, "ana", "r1", []); self.assertEqual(self.t.switch_on(m, "ana", "r1", R.full_rate(AREA, tier), day), "")

    def test_sav_01_three_plans_up_and_down_again(self):
        a = self.shop("a"); got = []
        for f, t in (("lynkqueue", "pro"), ("lynkgate", "plus"), ("lynksupport", "plus")): self.do(a, "buy", f, t); got.append(self.price(a))
        for f in ("lynksupport", "lynkgate"): self.do(a, "give_back", f); got.append(self.price(a))
        self.assertEqual(got, [11500, 12960, 13515, 12960, 11500])            # 115.00; 144.00 less 10%; 159.00 less 15%; and the same way back

    def test_sav_02_a_cheap_plan_never_makes_the_bill_smaller(self):
        a = self.shop("a"); self.do(a, "buy", "lynkqueue", "max"); self.do(a, "buy", "lynkgate", "pro"); self.assertEqual(self.price(a), 30420)   # 338.00 less 10%
        self.do(a, "buy", "lynksupport", "plus"); self.assertEqual(self.price(a), 30795)   # 353.00 less 15% would be 300.05; a quarter of 15.00 is added instead: 3.75

    def test_sav_03_two_deals_on_one_bill_and_never_both_on_one_plan(self):
        a = self.shop("a"); self.do(a, "buy", "lynkattend", "plus"); self.do(a, "buy", "lynkqueue", "plus"); self.assertEqual(self.price(a), 8360)   # 104.50 less 20%, better than 10%
        self.do(a, "buy", "lynkgate", "plus"); self.assertEqual(self.price(a), 10825)   # LynkGate 29.00 less 15% = 24.65

    def test_sav_04_a_year_paid_ahead(self):
        a = self.shop("a"); paid = sum(self.do(a, "buy", f, t, "year")["charged"] for f, t in (("lynkqueue", "max"), ("lynksupport", "pro"), ("lynkgate", "plus")))
        net = 277950                                                          # 12 months for the price of 10: 3,270.00 less 15% = 2,779.50
        self.assertEqual(self.d.clock(a, J1).charged, net); self.assertAlmostEqual(paid, self.d._taxed(a, net)["total"], delta=3)
        self.assertEqual(sum(b["amount"] for b in self.d.run(a, D(2027, 12, 31))), 0)

    def test_sav_05_five_plans_in_one_day(self):
        a = self.shop("a")
        for f in ("lynkacc", "lynkinv", "lynkcrm", "lynkstat"): self.do(a, "buy", f, "plus")
        self.assertEqual(self.price(a), 2480)                                 # 31.00 less 20%
        self.do(a, "buy", "lynkqueue", "plus"); self.assertEqual(self.price(a), 6590)   # best of all ways: 55 + 12 + 7 less 15% = 62.90, and a quarter of 6 + 6 = 3.00; 25% off everything is only 64.50

    def test_sav_06_a_payment_that_comes_late(self):
        for day, state in ((D(2027, 2, 7), "on"), (D(2027, 2, 9), "off")):
            a = self.shop(f"late{day.day}"); self.do(a, "buy", "lynkqueue", "pro"); self.do(a, "buy", "lynkgate", "plus"); self.d.run(a, F1, fails=("lynkgate",)); self.assertEqual(self.d.look(a, "johnny", F1)["state"], "late")
            if day.day == 7: self.d.paid_late(a, "lynkgate", day)
            else: self.d.run(a, day)
            self.assertEqual((self.d.look(a, "johnny", day)["state"], self.price(a, day)), (state, 12960 if day.day == 7 else 11500))   # day 6 is in time; after 7 days the plan stops

    def test_sav_07_a_group_of_twelve_and_one_is_sold(self):
        names = [self.shop(f"c{i:02}") for i in range(12)]
        for a in names: self.do(a, "buy", "lynkqueue", "plus"); self.d.owner_answer(a, "LOVER-1", "johnny")
        for a in names[1:]: self.d.join(names[0], "johnny", a, J1)
        self.assertEqual(self.price("c05"), 49500)                            # 12 x 55.00 = 660.00 less 25%
        self.d.owner_answer("c05", "LOVER-2", "somebody else"); self.assertEqual(self.d.owners_day("c05", D(2027, 1, 20))["state"], "apart")
        self.assertEqual((self.price("c05", D(2027, 1, 20)), self.price("c00", D(2027, 1, 20)), self.d.run("c05", D(2027, 1, 31))), (5500, 45375, []))   # 11 x 55.00 less 25%; nothing charged for the sale

    def test_sav_08_two_people_change_plans_at_the_same_moment(self):
        a = self.shop("a"); self.do(a, "buy", "lynkqueue", "pro"); q = self.d.quote(a, "buy", "lynkgate", "plus", day=J1); self.d.accept(a, "johnny", q["id"])
        self.do(a, "buy", "lynksupport", "plus"); r = self.d.provider_answer(a, q["id"], True, J1)
        # alone LynkGate added 14.60; after LynkSupport (130.00 less 10% = 117.00) it adds 18.15: the lower price that was shown counts
        self.assertEqual((r["moved"], r["charged"], self.price(a)), (True, q["now"]["total"], 13515)); self.assertEqual(len(self.p.c.store.of(a, "plan.price_moved")), 1)

    def test_sav_09_one_plan_becomes_another(self):
        a = self.shop("a"); self.do(a, "buy", "lynkqueue", "plus"); self.do(a, "buy", "lynkgate", "plus"); r = self.do(a, "swap", "lynkgate", "plus", day=D(2027, 1, 17), to="lynkstat")
        self.assertLess(r["charged"], 0); self.assertEqual((self.d.look(a, "johnny", D(2027, 1, 17))["count"], self.price(a, D(2027, 1, 17))), (2, 6030))   # 55.00 + 12.00 less 10%

    def test_sav_10_a_season_without_a_plan(self):
        a = self.shop("a"); self.do(a, "buy", "lynkqueue", "pro"); self.do(a, "buy", "lynkgate", "plus"); self.do(a, "pause", "lynkgate", day=D(2027, 1, 10), until=D(2027, 4, 1)); got = []
        for m in (2, 3, 4): self.d.run(a, D(2027, m, 1)); got.append(self.price(a, D(2027, m, 1)))
        self.assertEqual(got, [11500, 11500, 12960])

    def test_sav_11_the_bill_over_three_branches(self):
        a = self.shop("a"); self.do(a, "buy", "lynkqueue", "pro"); self.do(a, "buy", "lynkgate", "plus"); r = self.d.branches(a, "eva", J1, {"*": {"north": 1, "south": 1, "west": 1}, "lynkgate": {"west": 1}})
        self.assertEqual([(x["branch"], x["pay"]) for x in r["lines"]], [("north", 3450), ("south", 3450), ("west", 6060)])   # 103.50 in three = 34.50; LynkGate 26.10 to west
        self.assertEqual(sum(x["total"] for x in r["lines"]), r["total"])

    def test_sav_12_a_second_person_above_a_limit(self):
        a = self.shop("a"); self.d.set_second_over(a, "johnny", 10000); self.d.name_manager(a, "johnny", "ben"); q = self.d.quote(a, "buy", "lynkqueue", "pro", day=J1)
        self.assertEqual([self.d.accept(a, x, q["id"])["state"] for x in ("johnny", "johnny", "ben")], ["second_yes", "second_yes", "sent"])

    def test_sav_13_an_accountant_works_the_bill_out_again(self):
        a = self.shop("a"); self.do(a, "buy", "lynkqueue", "pro"); self.do(a, "buy", "lynkgate", "plus"); code = self.d.check_code(a, "johnny", J1); r = self.d.bill_check(code, D(2027, 1, 9))
        self.assertEqual((r["normal"], r["step_bps"], r["pay"], [x["pay"] for x in r["lines"]]), (14400, 1000, 12960, [2610, 10350]))
        with self.assertRaises(PermissionError): self.d.quote(a, "drop", "lynkgate", day=J1) and self.d.accept(a, "eva", self.d.quote(a, "drop", "lynkgate", day=J1)["id"])

    def three(self): return [{"id": x, "price": 2000} for x in "abc"]
    def test_sav_14_a_basket_a_return_and_the_share(self):
        m = self.shop("m"); self.rule_on(m); q = self.t.quote(m, AREA, self.three(), "2027-03-01"); self.assertEqual((q["pay"], q["cut"]), (5400, 36))   # 1% of 36.00, the dearest thing left out
        self.t.sold(m, "s1", AREA, self.three(), q, "2027-03-01", True); b = self.t.give_back(m, "s1", self.three()[:2]); self.assertEqual((b["refund"], b["pay"], b["share_back"]), (1600, 3800, 17))   # 38.00 is kept; 1% of 19.00 = 0.19

    def test_sav_15_two_shops_and_one_basket(self):
        a, b = self.shop("bread"), self.shop("fruit"); self.t.tier = lambda m, x: "max"; j = self.p.saver_joint; i = j.propose(a, "ana", "Kivu Street", AREA, [[2, 500], [3, 1000]], [b], "2027-01-01")["offer"]
        for m in (a, b): j.answer(m, "ana", i, True, 50, "2027-01-01")
        q = j.quote(i, {a: self.three()[:2], b: [{"id": "z", "price": 1000}]}, "2027-03-01"); self.assertEqual((q["pay"], q["parts"][a]["pay"], q["parts"][b]["pay"]), (4500, 3600, 900))   # 50.00 less 10%

    def test_sav_16_wine_medicine_and_somebody_else_s_goods_stay_out(self):
        m = self.shop("m"); self.rule_on(m); L = [*self.three(), {"id": "med", "price": 5000, "goods": "medicines"}, {"id": "air", "price": 1000, "partner": True}]
        q = self.t.quote(m, AREA, L, "2027-03-01"); self.assertEqual((q["count"], q["pay"], q["lines"][3:]), (3, 5400 + 6000, [5000, 1000]))

    def test_sav_17_a_currency_without_cents(self):
        m = self.shop("kigali", "RW"); self.rule_on(m); q = self.t.quote(m, AREA, [{"id": x, "price": 3333} for x in "abc"], "2027-03-01")
        self.assertEqual((q["pay"], sum(q["lines"]), q["percent"]), (8999, 8999, 10))   # 9,999 less 10% = 8,999.1; whole francs, and the lines add up

    def test_sav_18_thirty_days_without_a_share_and_never_below_cost(self):
        m = self.shop("m"); self.rule_on(m); self.assertEqual([self.t.quote(m, AREA, self.three(), d)["cut"] for d in ("2027-01-30", "2027-01-31")], [0, 36])   # the 31st day pays
        q = self.t.quote(m, AREA, [{**x, "cost": 1900} for x in self.three()], "2027-03-01"); self.assertGreaterEqual(q["pay"] - q["cut"], 5700)

    def test_sav_19_a_week_offline(self):
        a = self.shop("a"); self.do(a, "buy", "lynkqueue", "pro"); self.do(a, "buy", "lynkgate", "plus"); device = copy.deepcopy(self.d.clock(a, D(2027, 1, 28))); self.do(a, "drop", "lynkgate", day=D(2027, 1, 29)); self.d.run(a, F1)
        device.run(D(2027, 2, 4)); self.assertEqual((device.look(D(2027, 2, 4))["price"], self.price(a, D(2027, 2, 4))), (12960, 11500)); self.assertEqual(self.d.quote(a, "change", "lynkqueue", "max", day=D(2027, 2, 4))["month_before"], 11500)

    def test_sav_20_a_month_later_the_year_plan_keeps_no_gift(self):
        a = self.shop("a"); self.do(a, "buy", "lynkqueue", "max", "year")
        for f in ("lynksupport", "lynkattend"): self.do(a, "buy", f, "plus")
        self.d.run(a, J1); had = self.d.clock(a, J1).charged
        for f in ("lynksupport", "lynkattend"): self.do(a, "drop", f, day=D(2027, 1, 5))
        self.d.run(a, M1); k = self.d.clock(a, M1); self.assertEqual((k.charged, k.look(M1)["price"]), (had, 20750))   # 2,490.00 a year is 207.50 a month; nothing is charged again and nothing given
        self.assertLess(had - 249000, 1500 + 4950)                            # the two monthly plans were cheaper for that month only


if __name__ == "__main__": unittest.main()
