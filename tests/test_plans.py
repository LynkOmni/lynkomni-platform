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

    def test_the_team_asks_the_owner_for_a_plan_and_nothing_is_bought(self):
        a = self.shop("asks", "US"); d = self.d; d.want(a, "eva", "lynkhr", "plus"); d.want(a, "ben", "lynkhr", "pro"); self.assertEqual([(x["plan"], x["tier"], x["by"]) for x in d.wants(a)], [("lynkhr", "plus", "eva")]); self.assertEqual(d.look(a, "ana", J1)["price"], 0)
        with self.assertRaises(PermissionError): d.want(a, "stranger", "lynkhr", "plus")
        with self.assertRaises(ValueError): d.want(a, "eva", "lynkhr", "gold")
        with self.assertRaises(PermissionError): d.want_done(a, "eva", "lynkhr")
        d.want_done(a, "ana", "lynkhr"); self.assertEqual(d.wants(a), []); d.want(a, "ben", "lynkhr", "pro"); self.assertEqual(d.wants(a)[0]["by"], "ben")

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
        a, d = self.shop("more", "US"), self.d; self.do(a, "buy", "lynkqueue", "pro"); d.plan_for(a, "ana", D(2027, 1, 20), D(2027, 1, 2), "buy", "lynkgate", "plus"); self.do(a, "give_back", "lynkqueue", day=D(2027, 1, 10))          # alone LynkGate has no discount any more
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


    def test_15_a_bill_split_over_nine_branches_adds_up_to_the_cent(self):
        a, d = self.shop("nine", "US"), self.d
        for f, t in (("lynkqueue", "max"), ("lynksupport", "pro"), ("lynkgate", "plus")):
            self.do(a, "buy", f, t)                                           # 249 + 49 + 29 = 327.00, 15% off: 277.95
        shares = {"*": {f"b{i}": i + 1 for i in range(9)}, "lynkgate": {"b0": 1}}
        r = d.branches(a, "eva", J1, shares)
        self.assertEqual((r["pay"], sum(x["pay"] for x in r["lines"]), sum(x["normal"] for x in r["lines"]), sum(x["total"] for x in r["lines"])), (27795, 27795, 32700, r["total"]))
        b = {x["branch"]: x for x in r["lines"]}                              # LynkQueue 211.65 and LynkSupport 41.65 over 45 parts, LynkGate 24.65 to b0
        self.assertEqual((b["b0"]["pay"], b["b8"]["pay"]), (470 + 93 + 2465, 4233 + 833))   # 211.65/45 = 4.703, 41.65/45 = 0.926; 9 parts: 42.33 and 8.33
        self.assertEqual(saver.split(100, [1, 1, 1]), [33, 34, 33])
        with self.assertRaises(ValueError): d.branches(a, "ana", J1, {"lynkgate": {"b0": 1}})
        with self.assertRaises(PermissionError): d.branches(a, "ben", J1, shares)

    def test_two_yeses_above_the_business_s_own_limit(self):
        a, d = self.shop("two", "US"), self.d
        with self.assertRaises(PermissionError): d.set_second_over(a, "ben", 5000)
        d.set_second_over(a, "ana", 5000); d.name_manager(a, "ana", "ben")
        small = d.quote(a, "buy", "lynkacc", "plus", day=J1); self.assertEqual(d.accept(a, "ana", small["id"])["state"], "sent")
        q = d.quote(a, "buy", "lynkqueue", "pro", day=J1)
        self.assertEqual([d.accept(a, "ana", q["id"])["state"] for _ in range(2)], ["second_yes"] * 2)   # the same person twice is one yes
        self.assertEqual(d.accept(a, "ben", q["id"])["state"], "sent")

    def test_check_my_bill_with_a_code_and_an_accountant_s_clients(self):
        a, b, d = self.shop("one", "US"), self.shop("other", "AE"), self.d
        self.do(a, "buy", "lynkqueue", "pro"); self.do(a, "buy", "lynkgate", "plus"); self.do(b, "buy", "lynkinv", "plus", day=D(2027, 1, 3))
        code = d.check_code(a, "ana", D(2027, 1, 5)); r = d.bill_check(code, D(2027, 1, 20))
        self.assertEqual((r["state"], r["count"], r["pay"], len(r["lines"])), ("ok", 2, 12960, 2))
        self.assertNotIn(code, str(d.c.store.of(a, "plan.check_code")))
        self.assertEqual((d.bill_check(code, D(2027, 3, 1))["state"], d.bill_check("guess", J1)["state"]), ("no", "no"))
        with self.assertRaises(PermissionError): d.check_code(a, "eva", J1)
        got = d.clients("eva", [a, b], D(2027, 1, 5))
        self.assertEqual([(x["client"], x["count"], x["next_day"], x["together"]) for x in got], [("one", 2, D(2027, 2, 1), False), ("other", 1, D(2027, 2, 3), False)])
        self.assertEqual(d.clients("ben", [a, b], J1), [])

    def test_12_a_week_offline_with_a_plan_dropped_meanwhile(self):
        """The device keeps the last known set and works its price out; the cloud's own answer counts the moment it is back, and the device charged nothing."""
        import copy
        a, d = self.shop("away", "US"), self.d; self.do(a, "buy", "lynkqueue", "pro"); self.do(a, "buy", "lynkgate", "plus")
        device = copy.deepcopy(d.clock(a, D(2027, 1, 27)))
        self.do(a, "drop", "lynkgate", day=D(2027, 1, 28)); d.run(a, D(2027, 2, 1))
        device.run(D(2027, 2, 3)); self.assertEqual(device.look(D(2027, 2, 3))["price"], 12960)   # what it still believes: the last known price
        self.assertEqual((d.look(a, "ana", D(2027, 2, 3))["price"], d.look(a, "ana", D(2027, 2, 3))["state"]), (11500, "off"))
        q = d.quote(a, "change", "lynkqueue", "max", day=D(2027, 2, 3)); self.assertEqual(q["month_before"], 11500)   # a yes is given only to the cloud's price

    def test_staff_see_each_step_and_never_a_few_customers(self):
        for i in range(5): self.do(self.shop(f"q{i}", "US"), "buy", "lynkqueue", "pro")
        b = self.shop("two", "US"); self.do(b, "buy", "lynkqueue", "pro"); self.do(b, "buy", "lynkgate", "plus")
        r = self.d.of_steps(J1); self.assertEqual([(x["plans"], x["customers"], x["pay"], x["saved"]) for x in r], [(1, 5, 57500, 0), (2, None, None, None)])   # 5 x 115.00
        self.assertEqual(self.d.of_steps(J1, least=1)[1]["saved"], 1440)      # 144.00 less 10%

if __name__ == "__main__":
    unittest.main()
