"""LynkEssential keeps track (blueprint 85): looking back, reminders, bills together. Every figure is worked by hand beside it."""
import unittest
import tests.test_essential as X
from core import essential as E

D, T0 = X.D, X.T0
DAY = T0 // D                                                                                         # 15 January 2027


class Keep(unittest.TestCase):
    setUp = X.Cloud.setUp; q = X.Cloud.q; got = X.Cloud.got; state = X.Cloud.state

    def test_what_came_back_is_not_counted(self):
        self.got(amount=1000); self.got(amount=2000, detail="222222"); self.power.plan.append("failed"); self.got(amount=3000, detail="333333"); self.got(amount=4000, now=T0 + 20 * D)
        self.assertEqual(self.k.keep.look_back("g", "2027-01")["sums"], [["USD", 1025 + 2025]]); self.assertEqual(len(self.k.keep.look_back("g", "2027-01")["ids"]), 3); self.assertEqual(self.k.keep.look_back("g")["sums"], [["USD", 1025 + 2025 + 4025]]); self.assertEqual(self.k.keep.look_back("other")["ids"], [])
        f = self.k.save("g", "Home", "power_token", "p1", "RW", "111111"); c = self.k.keep.cost("g", f, T0 + 20 * D); self.assertEqual(c["months"][-2:], [["2027-01", 1025], ["2027-02", 4025]]); self.assertEqual(len(c["months"]), 6); self.assertEqual(c["months"][0], ["2026-09", 0])

    def test_leaving_one_out_and_changing(self):
        from unittest import mock
        q = self.q(amount=1000)
        with mock.patch.object(self.k, "_plan"): i = self.k.start_regular("g", q["id"], "month", DAY + 16, 1025)
        self.assertEqual(self.k.keep.leave_out("g", i), E.next_day(DAY + 16, "month", 1)); self.assertEqual([x["what"] for x in self.k.regular_tick(T0 + 14 * D)], [])                       # 31 January is left out, 28 February stays
        with self.assertRaises(ValueError): self.k.keep.change("g", i, "week", 1024, T0)                 # it costs 10.25 today
        self.k.keep.change("g", i, "week", 1100, T0); r = self.k.regular[i]; self.assertEqual((r["first"], r["n"], r["most"]), (E.next_day(DAY + 16, "month", 1), 0, 1100))
        with self.assertRaises(ValueError): self.k.keep.leave_out("other", i)

    def test_reminders_of_ones_own(self):
        i = self.k.keep.remind("g", " Rent ", "month", DAY, T0); j = self.k.keep.remind("g", "Passport", "once", DAY + 2, T0); self.assertEqual([x["name"] for x in self.k.keep.reminders_for("g", T0)], ["Rent"])
        self.k.keep.done("g", i, T0 + 40 * D); self.assertEqual(E.remind_day(self.k.keep.reminders[i]), E.next_day(DAY, "month", 2))                       # 24 February: 15 February was missed, next is 15 March
        self.k.keep.done("g", j, T0 + 2 * D); self.assertNotIn(j, self.k.keep.reminders); self.assertEqual(self.k.keep.reminders_for("other", T0), [])
        for a in ((" ", "week", DAY), ("x" * 41, "week", DAY), ("Rent", "yearly", DAY), ("Rent", "week", DAY - 1)):
            with self.assertRaises(ValueError): self.k.keep.remind("g", *a, T0)

    def test_a_plan_that_ends_is_told_from_the_persons_own_purchase(self):
        q = self.k.quote("g", "p1", "data", "RW", "0780", offer="d1", now=T0); r = self.k.buy("g", q["id"], "d", confirmed=q["must_confirm"], now=T0); self.k.payment_answer(r["payment"], True, T0)
        self.assertEqual(self.k.keep.plans_end("g", T0 + 3 * D), []); self.assertEqual(self.k.keep.plans_end("g", T0 + 4 * D), [{"id": r["purchase"], "day": DAY + 7}]); self.assertEqual(self.k.keep.plans_end("g", T0 + 8 * D), [])

    def test_a_bill_paid_elsewhere_is_not_reminded_again(self):
        self.power._due["111111"] = (4200, DAY + 2); f = self.k.save("g", "Home", "power_token", "p1", "RW", "111111", remind=True); self.assertEqual([x["day"] for x in self.k.bills_due("g", T0)], [DAY + 2]); self.k.keep.paid_elsewhere("g", f, DAY + 2); self.assertEqual(self.k.bills_due("g", T0), [])
        self.power._due["111111"] = (3900, DAY + 32); self.assertEqual([x["total"] for x in self.k.bills_due("g", T0 + 30 * D)], [3900])                                       # the next bill is told again

    def test_bills_together_are_separate_payments(self):
        a, b = self.q("111111", 1000), self.q("222222", 2000); self.assertEqual(self.k.keep.pay_together("g", [a["id"], a["id"]], "k", now=T0), {"refused": "ask_again"}); self.assertEqual(self.k.keep.pay_together("other", [a["id"]], "k", now=T0), {"refused": "ask_again"})
        r = self.k.keep.pay_together("g", [a["id"], b["id"]], "k", now=T0)["purchases"]; self.k.payment_answer(r[0]["payment"], True, T0); self.k.payment_answer(r[1]["payment"], False, T0); self.assertEqual([self.state(x["purchase"]) for x in r], ["delivered", "payment_failed"]); self.assertEqual(self.k.keep.pay_together("g", [a["id"], b["id"]], "k", now=T0)["purchases"], r, "the same yes twice is one")


if __name__ == "__main__": unittest.main()
