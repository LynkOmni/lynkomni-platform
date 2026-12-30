"""The plans of the mail service (services/mail_plans.py): every bill to the cent, a bigger plan only for confirmed money, a smaller one
only when the paid time ends, one trial, and an old answer never beats a newer one. The prices here are made up."""
import datetime as dt, json, unittest

from services.mail_plans import DAY, GRACE_DAYS, MailPlans, bill, later
from services.mail_stops import seal

P = {"month": [0, 700, 2300, 9100], "boxes": [1, 2, 4, 6], "extra_box": [None, 310, 640, 1700], "most_boxes": [1, 8, None, None], "domains": [0, 1, 2, 9], "extra_domain": [None, 230, 170, 110], "most_domains": [0, 4, None, None], "year_months": 10, "trial_tier": 2}
LINE, T = "k" * 40, int(dt.datetime(2027, 1, 31, 9, tzinfo=dt.timezone.utc).timestamp())
day = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).date().isoformat()


class Plans(unittest.TestCase):
    def setUp(self):
        self.t, self.asked = T, []
        self.m = MailPlans(P, lambda b, o, c, standing: self.asked.append((o, c, standing)) or f"https://pay.example/{o}", lambda: self.t)
        self.m.connect("b1", LINE)

    def buy(self, *a):
        r = self.m.change("b1", *a); self.assertEqual(r["state"], "pay"); self.assertEqual(self.m.answered(r["order"], True), "paid"); return r["cents"]

    def test_bills_worked_by_hand(self):
        self.assertEqual(bill(P, 1, 5, 3)["cents"], 700 + 3 * 310 + 2 * 230)                    # 2,090
        self.assertEqual(bill(P, 2, 11, 4)["cents"], 2300 + 7 * 640 + 2 * 170)                   # 7,120
        self.assertEqual(bill(P, 3, 6, 9)["cents"], 9100); self.assertEqual(bill(P, 0, 1, 0)["cents"], 0)
        self.assertEqual(bill(P, 2, 11, 4, "year")["cents"], 71200); self.assertEqual(sum(x["cents"] for x in bill(P, 2, 11, 4, "year")["lines"]), 71200)
        for bad in ((0, 2, 0), (0, 1, 1), (1, 9, 1), (1, 2, 5)):
            with self.assertRaises(ValueError): bill(P, *bad)

    def test_a_bigger_plan_opens_only_for_confirmed_money(self):
        r = self.m.change("b1", 1, "month", 2, 1); self.assertEqual((r["state"], r["cents"], self.m.plan("b1")["tier"]), ("pay", 700, 0))
        self.assertEqual(self.m.answered(r["order"], False), "failed"); self.assertEqual(self.m.answered(r["order"], True), "refund_due", "paid after all: the money goes back and nothing opens"); self.assertEqual(self.m.plan("b1")["tier"], 0)
        a, b = self.m.change("b1", 1, "month", 2, 1), self.m.change("b1", 2, "month", 4, 2)
        self.assertEqual(self.m.answered(a["order"], True), "refund_due"); self.assertEqual(self.m.answered(b["order"], True), "paid"); n = self.m.plan("b1")["n"]
        self.assertEqual(self.m.answered(b["order"], True), "paid"); self.assertEqual((self.m.plan("b1")["tier"], self.m.plan("b1")["n"]), (2, n), "told twice, counted once")

    def test_more_in_the_middle_of_a_month_pays_only_the_rest(self):
        self.buy(1, "month", 2, 1); self.assertEqual(day(self.m.plan("b1")["until"]), "2027-02-28"); self.t = T + 14 * DAY                                        # half of 28 days
        self.assertEqual(self.buy(1, "month", 4, 1), (700 + 2 * 310) // 2 - 350); self.assertEqual(self.m.plan("b1")["boxes"], 4); self.assertEqual(day(self.m.plan("b1")["until"]), "2027-02-28")

    def test_less_begins_when_the_paid_time_ends_and_can_be_taken_back(self):
        self.buy(3, "month", 6, 9); r = self.m.change("b1", 1, "month", 2, 1); self.assertEqual(r["state"], "later"); self.assertEqual(self.m.plan("b1")["tier"], 3)
        self.m.change("b1", 3, "month", 6, 9); self.assertIsNone(self.m.plan("b1")["next"]); self.m.change("b1", 1, "month", 2, 1)
        self.t = self.m.plan("b1")["until"]; self.assertEqual(self.m.tick(), [("b1", "again")]); self.assertEqual(self.asked[-1][1:], (700, True)); self.m.answered(self.asked[-1][0], True); self.assertEqual(self.m.plan("b1")["tier"], 1)
        self.m.change("b1", 0, "month", 1, 0); self.t = self.m.plan("b1")["until"]; self.m.tick(); self.assertEqual(self.m.plan("b1")["tier"], 0)

    def test_every_month_is_paid_once_and_ends_on_the_same_day(self):
        self.buy(1, "month", 2, 1); ends = []
        for _ in range(5):
            self.t = self.m.plan("b1")["until"]; self.m.tick(); self.assertEqual(self.m.tick(), []); self.m.answered(self.asked[-1][0], True); ends.append(day(self.m.plan("b1")["until"])[5:])
        self.assertEqual(ends, ["03-31", "04-30", "05-31", "06-30", "07-31"]); self.assertEqual(len(self.asked), 6); self.assertEqual(day(later(T, "year")), "2028-01-31")

    def test_a_payment_that_fails_leaves_a_week_and_then_free(self):
        self.buy(2, "month", 5, 2); end = self.m.plan("b1")["until"]
        for k in range(GRACE_DAYS):
            self.t = end + k * DAY; self.assertEqual(self.m.tick(), [("b1", "again")]); self.m.answered(self.asked[-1][0], False); p = self.m.plan("b1"); self.assertEqual((p["tier"], p["late"]), (2, True))
        self.t = end + GRACE_DAYS * DAY; self.assertEqual(self.m.plan("b1")["tier"], 0); self.assertEqual(self.m.tick(), [("b1", "free")]); self.assertEqual(self.m.plan("b1")["boxes"], 1)

    def test_one_trial(self):
        p = self.m.try_it("b1"); self.assertEqual((p["tier"], p["trial"], p["boxes"]), (2, True, 4)); self.assertEqual(day(p["until"]), "2027-02-14")
        with self.assertRaises(ValueError): self.m.try_it("b1")
        self.t = p["until"]; self.assertEqual(self.m.plan("b1")["tier"], 0)
        self.buy(1, "month", 2, 1); self.assertFalse(self.m.plan("b1")["trial"])

    def test_the_line(self):
        def ask(**q):
            b, at = json.dumps(q), str(self.t); return self.m.answer("b1", b, at, seal(LINE, at, b))
        self.assertEqual(ask(ask="plan")["plan"]["tier"], 0); self.assertEqual(ask(ask="try")["plan"]["tier"], 2); self.assertEqual(ask(ask="try"), {"no": "trial_used"})
        self.assertEqual(ask(ask="change", tier=1, period="month", boxes=20, domains=1), {"no": "over_boxes"}); self.assertEqual(ask(ask="change", tier=9, period="month", boxes=1, domains=1), {"no": "wrong"})
        self.assertEqual(ask(ask="change", tier=1, period="month", boxes=2, domains=1)["state"], "pay")
        with self.assertRaises(PermissionError): self.m.answer("b1", "{}", str(self.t), "x")
        with self.assertRaises(ValueError): MailPlans({**P, "month": [0, 9, 8, 7]})

    def test_a_new_customer_asks_from_the_first_minute(self):
        import hashlib
        m = MailPlans(P, None, lambda: self.t, master="m" * 40); body = json.dumps({"ask": "plan"}); key = hashlib.sha256(("m" * 40 + "|new1").encode()).hexdigest()
        self.assertEqual(m.answer("new1", body, str(T), seal(key, str(T), body))["plan"]["tier"], 0)
        with self.assertRaises(PermissionError): m.answer("new2", body, str(T), seal(key, str(T), body))
        with self.assertRaises(ValueError): MailPlans(P, master="short")


if __name__ == "__main__":
    unittest.main()
