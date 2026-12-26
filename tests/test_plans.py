"""An entity's plans in the cloud: test 10 of SAVER part 10.11 (currencies and tax), who may change plans, and price seen is price paid."""
import os, sys, unittest
from datetime import date
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import saver
from core.money import to_minor
from core.regions import country
from services import billing as B
from services.platform import Platform
D = date
J1 = D(2027, 1, 1)


class Plans(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        self.p = Platform()
        self.d = self.p.plans

    def shop(self, name, land):
        self.p.register(name, land)
        self.d.role = lambda account, person: {"ana": "owner", "ben": "manager", "eva": "accountant"}.get(person)
        return name

    def do(self, a, act, plan, tier=None, every="month", day=J1, who="ana", paid=True):
        q = self.d.quote(a, act, plan, tier, every, day)
        r = self.d.accept(a, who, q["id"])
        return self.d.provider_answer(a, q["id"], paid, day) if r["state"] == "sent" else r

    def test_the_basic_phone_page_has_the_number_the_real_saving_and_the_next_payment(self):
        a = self.shop("short", "US")
        self.do(a, "buy", "lynkqueue", "pro")                    # 115.00
        self.do(a, "buy", "lynkgate", "plus", day=D(2027, 1, 5))   # 29.00: together 144.00, 10% off, 129.60
        r = self.d.short(a, "ana", D(2027, 1, 6))
        self.assertEqual((r["count"], r["saved"], r["percent"], r["next_day"]), (2, 1440, 10, D(2027, 2, 1)))
        self.assertGreater(r["next_amount"], 0)
        self.assertEqual(self.d.look(a, "ana", D(2027, 1, 6))["price"], 12960)   # asking changes nothing

    def go(self, a, act, plan, day, **k):
        q = self.d.quote(a, act, plan, day=day, **k); r = self.d.accept(a, "ana", q["id"]); return self.d.provider_answer(a, q["id"], True, day) if r["state"] == "sent" else r

    def test_13_a_swap_and_a_planned_change_on_the_same_day(self):
        """LynkGate becomes LynkStat, which is cheaper, so money for the days left comes back; on the 16th the change planned before starts LynkGate again
        for exactly the price agreed that day."""
        a, d = self.shop("swap", "AE"), self.d; J = lambda n: D(2027, 1, n); self.do(a, "buy", "lynkqueue", "pro"); self.do(a, "buy", "lynkgate", "plus")
        before = d.look(a, "ana", J1)["price"]
        with self.assertRaises(ValueError): d.plan_for(a, "ana", J(5), J(5), "buy", "lynkstat", "plus")
        with self.assertRaises(PermissionError): d.plan_for(a, "ben", J(16), J(5), "buy", "lynkstat", "plus")
        r = self.go(a, "swap", "lynkgate", J(10), tier="plus", to="lynkstat"); self.assertEqual(r["state"], "confirmed"); self.assertLess(r["charged"], 0); self.assertEqual((self.p.billing.tier(a, "lynkgate"), self.p.billing.tier(a, "lynkstat")), ("free", "plus")); self.assertLess(d.look(a, "ana", J(10))["price"], before)
        x = d.plan_for(a, "ana", J(16), J(11), "buy", "lynkgate", "plus"); y = d.plan_for(a, "ana", J(16), J(11), "drop", "lynkqueue"); self.assertEqual([p["id"] for p in d.planned(a)], [x["id"], y["id"]]); self.assertTrue(d.unplan(a, "ana", y["id"])); self.assertFalse(d.unplan(a, "ana", y["id"])); self.assertEqual(d.planned_day(a, J(15)), [])
        got = d.planned_day(a, J(16)); self.assertEqual([(g["id"], g["state"]) for g in got], [(x["id"], "sent")]); self.assertEqual(got[0]["pay"], x["most_minor"]); self.assertEqual(d.provider_answer(a, got[0]["quote"], True, J(16))["charged"], x["most_minor"]); self.assertEqual((d.look(a, "ana", J(16))["count"], d.planned(a)), (3, []))

    def test_12_a_pause_closes_the_service_and_opens_it_again(self):
        a, d = self.shop("rest", "US"), self.d; self.do(a, "buy", "lynkqueue", "pro"); self.do(a, "buy", "lynkgate", "plus"); self.go(a, "pause", "lynkgate", D(2027, 1, 9), until=D(2027, 4, 1)); self.assertEqual(self.p.billing.tier(a, "lynkgate"), "plus")
        d.run(a, D(2027, 2, 1)); self.assertEqual((self.p.billing.tier(a, "lynkgate"), d.look(a, "ana", D(2027, 2, 1))["paused"]), ("free", ["lynkgate"])); d.run(a, D(2027, 4, 1)); self.assertEqual((self.p.billing.tier(a, "lynkgate"), d.look(a, "ana", D(2027, 4, 1))["count"]), ("plus", 2))

    def test_a_planned_change_that_would_cost_more_asks_again(self):
        a, d = self.shop("more", "US"), self.d; self.do(a, "buy", "lynkqueue", "pro"); d.plan_for(a, "ana", D(2027, 1, 20), D(2027, 1, 2), "buy", "lynkgate", "plus"); self.do(a, "buy", "lynkstat", "plus", day=D(2027, 1, 10))          # beside one plan it adds 14.60, beside two 18.30
        self.assertEqual(d.planned_day(a, D(2027, 1, 20))[0]["state"], "ask_again"); self.assertEqual((d.planned(a), self.p.billing.tier(a, "lynkgate")), ([], "free"))

    def test_10_five_currencies_and_three_tax_rules(self):
        three = (("lynkqueue", "pro"), ("lynkgate", "plus"), ("lynkstat", "plus"))   # 115 + 29 + 12 = 156, 15% off = 132.60
        for land in ("US", "RW", "KE", "DE", "AE", "JP"):                     # two coins after the point, none, and a currency with no known rate
            a = self.shop(f"s{land}", land)
            for p, t in three:
                self.do(a, "buy", p, t)
            cur, k = self.p.billing.bill_currency(a), country(land).get("price_index", 1.0)
            each = [self.p.c.fx.convert(to_minor(u * k, "USD"), "USD", cur) for u in (115, 29, 12)]
            two = max((each[0] + each[1]) * 90, each[0] * 100 + each[1] * 25)
            want = (max(sum(each) * 85, two + each[2] * 25) + 50) // 100
            look = self.d.look(a, "ana", J1)
            self.assertEqual((look["price"], look["normal"], look["currency"]), (want, sum(each), cur), land)
            why = self.d.why(a, "ana", J1)
            rate = B.country(land)["tax_rate"]
            self.assertEqual((sum(x["pay"] for x in why["lines"]), why["pay"], why["total"]), (want, want, want + why["tax"]), land)
            self.assertEqual(why["tax"], int(want * float(rate) + .5), land)
        self.assertEqual(self.p.billing.bill_currency("sJP"), "USD")           # no rate is known, so it stays in dollars, never a guess
        self.assertEqual(saver.with_tax(13260, 0), {"net": 13260, "tax": 0, "total": 13260})
        self.assertEqual(saver.with_tax(13260, 1800), {"net": 13260, "tax": 2387, "total": 15647})                  # 2,386.8
        self.assertEqual(saver.with_tax(15647, 1800, inside=True), {"net": 13260, "tax": 2387, "total": 15647})

    def test_the_bill_the_look_and_why_agree(self):
        a = self.shop("a", "US")
        for p, t in (("lynkpos", "pro"), ("lynkrewards", "pro"), ("lynkschool", "plus"), ("lynkacademy", "max"), ("lynkqueue", "pro"), ("lynkattend", "plus"), ("storefront", "plus")):
            self.do(a, "buy", p, t)
        look, bill, why = self.d.look(a, "ana", J1), self.p.billing.bill(a), self.d.why(a, "ana", J1)
        self.assertEqual((look["price"], look["count"], look["percent"]), (bill["total_minor"], bill["saver"]["count"], bill["saver"]["percent"]))
        self.assertEqual({x["plan"]: x["pay"] for x in why["lines"]}, {l["family"]: l["amount_minor"] for l in bill["lines"]})

    def test_only_the_owner_or_the_billing_manager(self):
        a = self.shop("a", "US")
        q = self.d.quote(a, "buy", "lynkpos", "pro", "month", J1)
        for who in ("ben", "eva", "zed"):
            with self.assertRaises(PermissionError):
                self.d.accept(a, who, q["id"])
            with self.assertRaises(PermissionError):
                self.d.look(a, who, J1)
        with self.assertRaises(PermissionError):
            self.d.name_manager(a, "ben", "ben")
        self.d.name_manager(a, "ana", "eva")
        self.assertEqual(self.d.accept(a, "eva", q["id"])["state"], "sent")
        self.assertEqual(self.p.billing.tier(a, "lynkpos"), "free")            # nothing opens before the partner confirms
        self.assertEqual(self.d.provider_answer(a, q["id"], True, J1)["charged"], 3500)
        self.assertEqual(self.p.billing.tier(a, "lynkpos"), "pro")
        self.assertEqual(self.d.provider_answer(a, q["id"], True, J1)["state"], "nothing_waiting")                  # a repeated answer
        q = self.d.quote(a, "buy", "lynkgate", "plus", "month", J1)
        self.d.accept(a, "eva", q["id"])
        self.assertEqual((self.d.provider_answer(a, q["id"], False, J1)["state"], self.d.look(a, "ana", J1)["count"]), ("failed", 1))

    def test_two_people_in_the_same_second_and_the_price_seen_is_the_price_paid(self):
        a = self.shop("a", "US")
        self.d.name_manager(a, "ana", "ben")
        self.do(a, "buy", "lynkqueue", "pro")
        one, two = self.d.quote(a, "buy", "lynkgate", "plus", "month", J1), self.d.quote(a, "buy", "lynkstat", "plus", "month", J1)
        self.assertEqual((one["now"]["total"], two["now"]["total"]), (1460, 300))      # 144 x .9 - 115; 115 + 3 (127 x .9 = 114.30)
        self.d.accept(a, "ana", one["id"]); self.d.accept(a, "ben", two["id"])
        self.d.provider_answer(a, one["id"], True, J1)
        r = self.d.provider_answer(a, two["id"], True, J1)
        self.assertEqual((r["charged"], r["moved"]), (300, False))                     # 129.60 + 3 = 132.60: the same either way
        self.assertEqual(self.d.look(a, "ana", J1)["price"], 13260)
        x = self.d.quote(a, "buy", "lynkhr", "plus", "month", J1)
        self.d.accept(a, "ana", x["id"])
        self.do(a, "buy", "lynkfiles", "plus")                                 # another plan is paid in between: HR's part goes up
        r = self.d.provider_answer(a, x["id"], True, J1)
        self.assertEqual(r["charged"], x["now"]["total"])
        self.assertEqual(len(self.p.c.store.of(a, "plan.price_moved")), int(r["moved"]))

    def test_a_dropped_plan_closes_at_its_end_and_a_late_one_after_seven_days(self):
        a = self.shop("a", "RW")
        for p, t in (("lynkqueue", "pro"), ("lynkgate", "plus"), ("lynkstat", "plus")):
            self.do(a, "buy", p, t)
        self.do(a, "drop", "lynkstat", day=D(2027, 1, 10))
        self.assertEqual(self.d.look(a, "ana", D(2027, 1, 20))["state"], "going_down")
        self.d.run(a, D(2027, 2, 1), fails=("lynkgate",))
        self.assertEqual([self.p.billing.tier(a, f) for f in ("lynkqueue", "lynkgate", "lynkstat")], ["pro", "plus", "free"])
        self.assertEqual(self.d.look(a, "ana", D(2027, 2, 5))["state"], "late")
        self.d.run(a, D(2027, 2, 8))
        self.assertEqual(self.p.billing.tier(a, "lynkgate"), "free")
        self.assertEqual(self.d.look(a, "ana", D(2027, 2, 8))["state"], "off")

    def test_a_refund_gives_back_the_tax_too(self):
        a = self.shop("a", "RW")
        self.do(a, "buy", "lynkqueue", "pro")
        paid = self.do(a, "buy", "lynkgate", "plus")["charged"]
        self.assertEqual(self.do(a, "give_back", "lynkgate")["charged"], -paid)
        self.assertEqual(self.p.billing.tier(a, "lynkgate"), "free")


if __name__ == "__main__":
    unittest.main()
