"""Companies of one proven owner count their plans together (SAVER 7 number 13, 10.10; test 11 of part 10.11). Every figure is worked by hand."""
import os, sys, unittest
from datetime import date
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import saver
from core.plan_clock import PlanClock
from services.platform import Platform
D = date
J1 = D(2027, 1, 1)
P = {"queue": {"plus": 5500}, "gate": {"plus": 2900}}


def one(name, plan="queue", day=J1):
    k = PlanClock(P)
    k.buy(day, plan, "plus")
    return k.named(name)


class Clock(unittest.TestCase):
    def test_11_twelve_companies_and_one_is_sold(self):
        g, back = one("c00"), 0
        for i in range(1, 12):
            back += sum(b["amount"] for b in g.join(J1, one(f"c{i:02}")))
        # 12 x 55.00 = 660.00; with 25% off 495.00; the whole month is ahead, so 165.00 comes back
        self.assertEqual((back, g.look(J1)["price"], g.look(J1)["percent"], g.look(J1)["count"]), (-16500, 49500, 25, 12))
        sold = g.leave(D(2027, 1, 11), "c07")
        self.assertEqual((sold.look(D(2027, 1, 11))["price"], g.look(D(2027, 1, 11))["price"]), (5500, 45375))   # 11 x 55.00 less 25%
        self.assertEqual(sold.run(D(2027, 1, 31)) + g.run(D(2027, 1, 31)), [])                                       # nobody pays anything because of the sale
        self.assertEqual([b["amount"] for b in sold.run(D(2027, 2, 1))], [5500])                                    # from February it pays its own price
        self.assertEqual(sum(b["amount"] for b in g.run(D(2027, 2, 1))), 45375)

    def test_a_refund_after_a_sale_is_what_was_really_paid(self):
        g = one("a")
        for n in "bcde":
            g.join(J1, one(n))
        out = g.leave(D(2027, 1, 11), "e")                                    # five at 25% off: 41.25 was paid for its month, 21 of 31 days are left
        self.assertEqual(out.give_back(D(2027, 1, 11), "queue")["amount"], -2794)   # 41.25 x 21 / 31 = 27.943, never 55.00 x 21 / 31
        g2 = one("a")
        g2.join(J1, one("b"))
        out = g2.leave(D(2027, 1, 16), "b")                                   # 10% off: 49.50 paid; LynkGate added alone: 84.00 less 10% = 75.60
        self.assertEqual(out.buy(D(2027, 1, 16), "gate", "plus")["amount"], 2466)   # its month has 31 days: 16 at 75.60 - 55.00 = 10.632, then 15 in February, where only it is held so far, at 29.00 = 14.032
        self.assertGreaterEqual(out.charged, 0)

    def test_joining_in_the_middle_gives_the_difference_for_the_days_left_and_never_charges(self):
        a, b = one("a"), one("b", "gate")
        r = a.join(D(2027, 1, 16), b)                                        # 84.00 becomes 75.60: 8.40 less a month, 16 of 31 days left: 4.335
        self.assertEqual(-sum(x["amount"] for x in r), 434)
        self.assertTrue(all(x["amount"] <= 0 for x in r))
        self.assertEqual(sum(x["amount"] for x in a.run(D(2027, 2, 1))), 7560)

    def test_joining_and_leaving_again_and_again_gives_nothing_more(self):
        a = one("a")
        a.join(J1, one("b"))
        for d in range(2, 9):
            out = a.leave(D(2027, 1, d), "b").named("b")
            self.assertEqual(sum(x["amount"] for x in a.join(D(2027, 1, d), out)), 0)
        self.assertEqual(sum(x["amount"] for x in a.bills), 9900)            # 110.00 less 10%, once

    def test_plans_inside_each_other_stay_inside_their_own_company(self):
        k = PlanClock({"pos": {"pro": 3500}, "rewards": {"plus": 900}}, includes={("pos", "pro"): {"rewards": "plus"}})
        k.buy(J1, "pos", "pro")
        m = PlanClock({"pos": {"pro": 3500}, "rewards": {"plus": 900}}, includes={("pos", "pro"): {"rewards": "plus"}})
        m.buy(J1, "rewards", "plus")
        g = k.named("a")
        g.join(J1, m.named("b"))
        self.assertEqual((g.look(J1)["count"], g.look(J1)["price"]), (2, 3960))   # 44.00 less 10%: b still pays for its own


class Desk(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        self.p = Platform()
        self.d = self.p.plans
        self.d.role = lambda account, person: {"ana": "owner", "ben": "manager"}.get(person)
        for a, land in (("north", "US"), ("south", "US"), ("east", "US"), ("dubai", "AE")):
            self.p.register(a, land)

    def buy(self, a, plan, tier, day=J1):
        q = self.d.quote(a, "buy", plan, tier, day=day)
        self.d.accept(a, "ana", q["id"])
        return self.d.provider_answer(a, q["id"], True, day)

    def test_only_a_proven_same_owner_joins_and_everything_is_shown_first(self):
        d = self.d
        self.buy("north", "lynkqueue", "plus"), self.buy("south", "lynkqueue", "plus")
        self.assertEqual(d.join("north", "ana", "south", J1), {"state": "no", "why": "owner_not_proven"})
        d.owner_answer("north", "LOVER-1", "person-1"), d.owner_answer("south", "LOVER-2", "person-2")
        self.assertEqual(d.see_join("north", "ana", "south", J1)["why"], "other_owner")
        d.owner_answer("south", "LOVER-3", "person-1"), d.owner_answer("dubai", "LOVER-4", "person-1")
        self.assertEqual(d.see_join("north", "ana", "dubai", J1)["why"], "other_currency")
        with self.assertRaises(PermissionError):
            d.see_join("north", "ben", "south", J1)
        see = d.see_join("north", "ana", "south", J1)
        self.assertEqual((see["month_now"], see["month_after"], see["month_less"], see["count"]), (11000, 9900, 1100, 2))
        self.assertEqual(d.look("north", "ana", J1)["price"], 5500)          # only seen, nothing changed
        self.assertEqual(d.join("north", "ana", "south", J1)["state"], "together")
        self.assertEqual((d.look("north", "ana", J1)["price"], d.look("south", "ana", J1)["count"]), (9900, 2))
        self.assertEqual(d.join("south", "ana", "north", J1)["why"], "already_together")
        self.assertNotIn("person-1", str(d.c.store.of("north", "plan.owner")))

    def test_a_change_in_one_company_a_renewal_and_a_sale(self):
        d, F1 = self.d, D(2027, 2, 1)
        for a in ("north", "south", "east"):
            self.buy(a, "lynkqueue", "plus")
            d.owner_answer(a, "LOVER-1", "person-1")
        d.join("north", "ana", "south", J1), d.join("south", "ana", "east", J1)
        self.assertEqual(d.look("east", "ana", J1)["price"], 14025)          # 165.00 less 15%
        self.buy("east", "lynkgate", "plus")                                  # 194.00 less 20%
        self.assertEqual(d.look("north", "ana", J1)["price"], 15520)
        self.assertEqual((self.p.billing.tier("east", "lynkgate"), self.p.billing.tier("north", "lynkgate")), ("plus", "free"))   # a plan opens only in its own company
        self.assertEqual({x["company"] for x in d.why("north", "ana", J1)["lines"]}, {"north", "south", "east"})
        out = d.run("south", F1)
        self.assertEqual((sorted((x["company"], x["plan"]) for x in out), sum(x["amount"] for x in out)), ([("east", "lynkgate"), ("east", "lynkqueue"), ("north", "lynkqueue"), ("south", "lynkqueue")], 15520))
        self.assertEqual(d.run("north", F1), [])                              # renewed once, whichever company is asked first
        see = d.see_leave("east", "ana", F1)
        self.assertEqual((see["month_now"], see["company"], see["others"], see["month_more"]), (15520, 7560, 9900, 1940))
        d.owner_answer("east", "LOVER-9", "person-7")                         # sold
        self.assertIsNone(d.owners_day("north", F1))
        self.assertEqual(d.owners_day("east", F1)["state"], "apart")
        self.assertEqual((d.look("east", "ana", F1)["price"], d.look("north", "ana", F1)["price"]), (7560, 9900))
        self.assertEqual(sum(x["amount"] for x in d.run("east", D(2027, 3, 1))), 7560)
        self.assertEqual(sum(x["amount"] for x in d.run("north", D(2027, 3, 1))), 9900)

    def test_leaving_a_group_of_two_leaves_no_group(self):
        d = self.d
        for a in ("north", "south"):
            self.buy(a, "lynkqueue", "plus")
            d.owner_answer(a, "LOVER-1", "person-1")
        d.join("north", "ana", "south", J1)
        d.leave("south", "ana", D(2027, 1, 5))
        self.assertEqual((d.see_leave("north", "ana", D(2027, 1, 5))["why"], d.at("north", D(2027, 1, 5))[2]), ("not_together", ["north"]))
        self.assertEqual([x["plan"] for x in d.run("north", D(2027, 2, 1))], ["lynkqueue"])
        d.join("south", "ana", "north", D(2027, 2, 1))
        self.assertEqual(d.look("north", "ana", D(2027, 2, 1))["price"], 9900)


if __name__ == "__main__":
    unittest.main()
