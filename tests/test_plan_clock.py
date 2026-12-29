"""LynkSaver over time: tests 1 to 9 and 19 of SAVER part 10.11, every expected figure worked by hand beside it."""
import itertools, os, random, sys, unittest
from datetime import date, timedelta
from fractions import Fraction
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import saver
from core.plan_clock import PlanClock, month_on
from services import billing as b
from tools.saver_vectors import plan_items
PLANS = plan_items()
PLANS["support"] = {"plus": 1500, "pro": 4900, "max": 14900}                   # LynkSupport's own prices join with its family
J1 = date(2027, 1, 1)
D = lambda y, m, d: date(y, m, d)
clock = lambda **k: PlanClock(PLANS, b.PLAN_DEALS, **k)


class Clock(unittest.TestCase):
    def test_1_up_from_one_to_six_and_back(self):
        c = clock()                                                           # all bought on 1 January, all monthly
        got = [c.buy(J1, p, t)["amount"] for p, t in [("lynkqueue", "pro"), ("lynkgate", "plus"), ("support", "plus"), ("lynkpos", "pro"), ("lynkstock", "max"), ("lynkmap", "plus")]]
        # 115; 144 x .9 = 129.60; 159 x .85 = 135.15; then the dearest first, the last one at a quarter where that is more:
        # 179 x .85 + 3.75 = 155.90 (194 x .8 = 155.20); 201 x .8 + 3.75 = 164.55 (216 x .75 = 162); 225 x .75 = 168.75
        self.assertEqual(got, [11500, 1460, 555, 2075, 865, 420])
        c.drop(J1, "lynkmap")
        self.assertEqual(sum(x["amount"] for x in c.run(D(2027, 2, 1))), 16455)                       # five left
        months = [("lynkstock", 3, 15590), ("lynkpos", 4, 13515), ("support", 5, 12960), ("lynkgate", 6, 11500)]
        for p, m, want in months:
            c.drop(D(2027, m - 1, 2), p)
            self.assertEqual(sum(x["amount"] for x in c.run(D(2027, m, 1))), want, p)
        self.assertEqual(c.look(D(2027, 6, 1))["state"], "off")

    def test_2_all_27_mixes_over_three_services(self):
        for a, q, g in itertools.product(("plus", "pro", "max"), repeat=3):
            c = clock()
            for p, t in (("lynkgate", a), ("lynkstat", q), ("lynkpos", g)):
                c.buy(J1, p, t)
            x = sorted((PLANS["lynkgate"][a], PLANS["lynkstat"][q], PLANS["lynkpos"][g]), reverse=True)
            one = Fraction(x[0])                                              # the simple way: the dearest first, each next one at least a quarter
            two = max(Fraction((x[0] + x[1]) * 90, 100), one + Fraction(x[1], 4))
            three = max(Fraction(sum(x) * 85, 100), two + Fraction(x[2], 4))
            self.assertEqual(c.charged, int(three + Fraction(1, 2)), (a, q, g))

    def test_3_one_large_and_four_small(self):
        c = clock()
        for p, t in [("lynkqueue", "max"), ("support", "plus"), ("lynkpos", "plus"), ("lynkstat", "plus"), ("lynkmap", "plus")]:
            c.buy(J1, p, t)
        # 300 x .75 = 225 is less than 249 + a quarter of 51 = 261.75
        self.assertEqual((c.charged, c.look(J1)["saved"], c.look(J1)["percent"]), (26175, 3825, 12))

    def test_4_a_pair_deal_the_school_deal_and_lynksaver(self):
        c = clock(deals={"lynkgate": b.SECURITY_DISCOUNTS_BPS["sector"]})
        for p in ("lynkattend", "lynkqueue", "lynkgate"):
            c.buy(J1, p, "plus")
        self.assertEqual(c.charged, 3960 + 4400 + 2030)                        # 20%, 20% and the school's 30%, never added to the 15%

    def test_5_and_6_ten_in_a_day_in_any_order(self):
        ten = [("lynkqueue", "pro"), ("lynkgate", "plus"), ("lynkpos", "max"), ("lynkstat", "pro"), ("lynkmap", "plus"), ("lynkhr", "pro"), ("lynkfiles", "plus"), ("lynkvote", "max"), ("lynkcrm", "pro"), ("lynkacc", "max")]
        r, seen = random.Random(5), set()
        for _ in range(12):
            r.shuffle(ten)
            c = clock()
            for p, t in ten:
                c.buy(J1, p, t)
            seen.add(c.charged)
        self.assertEqual(len(seen), 1)

    def test_7_a_late_payment(self):
        for day, ok in ((6, True), (7, True), (8, False)):
            c = clock()
            c.buy(J1, "lynkqueue", "pro"); c.buy(J1, "lynkgate", "plus")
            c.run(D(2027, 2, 1), fails=("lynkgate",))
            self.assertEqual((c.look(D(2027, 2, 3))["state"], c.look(D(2027, 2, 3))["count"]), ("late", 2))
            when = D(2027, 2, day)                                            # the bill was due on 1 February: day 7 is 7 February
            if ok:
                c.pay_late(when, "lynkgate")
                self.assertEqual(c.charged, 2 * 12960, day)
                self.assertEqual(c.look(when)["state"], "on")
            else:
                with self.assertRaises(ValueError):
                    c.pay_late(when, "lynkgate")
                self.assertEqual(c.look(when)["count"], 1)
                # Queue's February was billed after Gate's 7 days were counted: 7 of 28 days beside Gate, 21 alone
                self.assertEqual(c.charged, 12960 + round(12960 * 7 / 28 - 2900 * 7 / 28 + 11500 * 21 / 28))

    def test_8_monthly_and_yearly_mixed(self):
        c = clock()
        self.assertEqual(c.buy(J1, "lynkqueue", "max", "year")["amount"], 249000)
        c.buy(J1, "support", "pro")                                           # (207.50 + 49) x .9 = 230.85, less 207.50 = 23.35
        self.assertEqual(c.charged, 249000 + 2335)
        got = c.buy(D(2027, 1, 16), "lynkgate", "plus")["amount"]
        # 16 days of January's 31 beside both, then 15 February days of 28 beside Queue alone (Support's February is not paid yet)
        both, alone = Fraction(28550 * 85, 100) - Fraction(23085), max(Fraction(23650 * 90, 100), 20750 + Fraction(2900, 4)) - 20750
        self.assertEqual(got, round((both * 16 + alone * 15) / 31))           # Gate's own month runs from 16 January to 16 February: 31 days
        c.drop(D(2027, 1, 20), "support")
        c.run(D(2027, 2, 1))
        self.assertEqual(c.look(D(2027, 2, 2))["count"], 2)

    def test_9_a_refund_after_the_discount_changed(self):
        c = clock()
        for p, t in (("lynkqueue", "pro"), ("lynkgate", "plus"), ("support", "plus")):
            c.buy(J1, p, t)
        self.assertEqual(c.give_back(J1, "lynkgate")["amount"], 11875 - 13515)  # kept: 115 + 3.75 = 118.75 (130 x .9 = 117); paid 135.15; back 16.40
        self.assertEqual(c.give_back(J1, "lynkqueue")["amount"], 1500 - 11875)
        self.assertEqual(c.give_back(J1, "support")["amount"], -1500)
        self.assertEqual(c.charged, 0)

    def test_19_a_yearly_plan_beside_monthly_ones_that_stop(self):
        c = clock()
        c.buy(J1, "lynkqueue", "max", "year")
        four = [("support", "plus"), ("lynkpos", "plus"), ("lynkstat", "plus"), ("lynkmap", "plus")]
        for p, t in four:
            c.buy(J1, p, t)
        # 207.50 + 51 = 258.50 x .75 = 193.875 is less than 207.50 + 12.75 = 220.25, so the four cost 12.75
        self.assertEqual(c.charged, 249000 + 1275)
        for p, _ in four:
            c.drop(J1, p)
        c.run(D(2027, 12, 31))
        self.assertEqual(c.charged, 249000 + 1275)                            # no gift is left and nothing is charged again

    def test_all_three_yearly(self):
        c = clock()
        for p, t in (("lynkqueue", "max"), ("support", "pro"), ("lynkgate", "plus")):
            c.buy(J1, p, t, "year")
        self.assertEqual(c.charged, 277950)

    def test_the_soft_landing(self):
        c = clock()
        for p, t in (("lynkqueue", "pro"), ("lynkgate", "plus"), ("support", "plus")):
            c.buy(J1, p, t)
        c.run(D(2028, 1, 5))
        was = c.charged
        self.assertEqual(was, 13 * 13515)
        c.drop(D(2028, 1, 6), "lynkgate")
        c.run(D(2028, 2, 1))
        self.assertEqual(c.look(D(2028, 2, 10))["state"], "landing")
        # February 2028 has 29 days, all inside the 30: 130.00 stays at 15%, so 110.50 in place of 118.75
        self.assertEqual(c.charged - was, 11050)
        c.run(D(2028, 3, 2))                                                  # March: 1 day more at 110.50, 30 days at 118.75
        self.assertEqual(c.charged - was, 11050 + round((11050 + 30 * 11875) / 31))
        self.assertEqual(c.look(D(2028, 3, 5))["state"], "on")

    def test_a_year_of_anything_charges_the_fair_price_of_each_day(self):
        r = random.Random(9)
        for n in range(300):
            c, day, fam = clock(), J1, r.sample(sorted(PLANS), 7)
            for _ in range(40):                                               # all on one renewal day: the first of a month
                day = month_on(day, 1) if r.random() < .5 else day
                p = r.choice(fam)
                c.run(day)
                if p not in c.plans:
                    if day.day == 1:
                        c.buy(day, p, r.choice(sorted(PLANS[p])), r.choice(("month", "month", "year")))
                elif r.random() < .5:
                    c.drop(day, p)
                elif c.plans[p]["on"]:
                    c.change(day, p, r.choice(sorted(PLANS[p])))
            c.run(day)
            fair = Fraction(0)
            for d, held in c.days.items():
                if held:
                    if c.soft.get(d):                                 # the soft landing: never above the plain price of that day
                        self.assertTrue(c._q(held, 1) <= c.paid[d] <= c._q(held), n)
                    fair += (c.paid[d] if c.soft.get(d) else c._q(held)) / ((month_on(D(d.year, d.month, 1), 1) - D(d.year, d.month, 1)).days)
            self.assertLessEqual(abs(fair - c.charged), Fraction(1, 2), n)
            self.assertEqual([x for x in c.bills if x["amount"] < 0], [], n)


if __name__ == "__main__":
    unittest.main()
