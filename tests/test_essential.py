"""Pay a provider (blueprint 85): the rules and the cloud. Every figure is worked by hand beside it."""
import json, os, re, unittest, uuid
from core import essential as E
from services.essential_partners import SandboxEssential

T0, H, D = 1_800_000_000, 3600, 86400

plain = lambda x: re.sub(r"[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}", "", json.dumps(x))      # without the random ids


class Rules(unittest.TestCase):
    def test_the_price_and_its_rate(self):
        self.assertEqual(E.price(5000, "USD", "USD", None, 50), {"pay": 5000, "currency": "USD", "fee": 50, "total": 5050, "until": None})
        r = {"num": 13057, "den": 1000, "source": "x", "at": T0}                                      # 9.99 dollars at 1,305.7 francs, a franc without cents: 999 * 13.057 = 13,043.943
        self.assertEqual(E.price(999, "USD", "RWF", r, 100, T0), {"pay": 13044, "currency": "RWF", "fee": 100, "total": 13144, "until": T0 + 600})
        self.assertEqual(E.price(999, "USD", "RWF", None)["currency"], "USD")                          # no rate: never a guess
        for bad in (0, -1, 9.99, True):
            with self.assertRaises(ValueError): E.price(bad, "USD", "USD")

    def test_the_best_value(self):
        o = lambda i, a, s, d, c="USD": {"id": i, "amount": a, "size": s, "days": d, "currency": c}
        rows = [o("a", 500, 1000, 7), o("b", 900, 2000, 30), o("c", 1600, 3000, 30), o("d", 1, 9000, 30, "EUR")]
        self.assertEqual([x["id"] for x in E.best_value(rows)], ["b", "a", "c"])                       # for 1,000 MB: 4.50, 5.00, 5.33; the euro one is not compared
        self.assertEqual([x["id"] for x in E.best_value(rows, size=2500)], ["c"]); self.assertEqual([x["id"] for x in E.best_value(rows, size=1500, days=20)], ["b", "c"])

    def test_the_details(self):
        r = {"digits": True, "lengths": [11], "check": "luhn"}
        self.assertIsNone(E.detail_problem("meter", "7992 7398 713", r)); self.assertEqual(E.detail_problem("meter", "79927398714", r), "check_digit")
        self.assertEqual(E.detail_problem("meter", "7992739871", r), "length"); self.assertEqual(E.detail_problem("meter", "7992739871A", r), "only_digits"); self.assertEqual(E.detail_problem("meter", " ", r), "missing")

    def test_days(self):
        d = lambda y, m, x: (__import__("datetime").date(y, m, x) - __import__("datetime").date(1970, 1, 1)).days
        self.assertEqual([E.next_day(d(2027, 1, 31), "month", n) for n in (0, 1, 2, 12)], [d(2027, 1, 31), d(2027, 2, 28), d(2027, 3, 31), d(2028, 1, 31)]); self.assertEqual(E.next_day(d(2027, 1, 31), "week", 2), d(2027, 2, 14))


class Cloud(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        from services.essential import Essential
        self.p = Platform(); self.k = Essential(self.p, ready=lambda slot, country: country == "RW"); self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0)
        self.power = SandboxEssential({"data": [{"id": "d1", "amount": 500, "currency": "USD", "name": "Sample 1", "size": 1000, "days": 7}]}, {"power_token": {"digits": True, "lengths": [6], "least": 100, "most": 100000, "fee": 25}},
                                      {"111111": "A. S.", "222222": "B. T.", "333333": "C. U.", "0780": "D."}, commission_bps=200)
        self.other = SandboxEssential({"data": [{"id": "x", "amount": 900, "currency": "USD", "name": "Sample 2", "size": 2000, "days": 30}]})
        self.k.add("p1", "Sample Power", ("power_token", "data"), ("RW",), self.power, "USD"); self.k.add("p2", "Sample Net", ("data",), ("RW",), self.other, "USD"); self.n = 0

    def q(self, detail="111111", amount=5000, who="g", now=T0, **k): return self.k.quote(who, "p1", "power_token", "RW", detail, amount=amount, now=now, **k)
    def got(self, who="g", detail="111111", amount=5000, now=T0, paid=True, **k):
        self.n += 1; q = self.q(detail, amount, who, now); r = self.k.buy(who, q["id"], f"k{self.n}", confirmed=q["must_confirm"], now=now, **k)
        if paid and r.get("payment"): self.k.payment_answer(r["payment"], True, now)
        return r["purchase"]
    def state(self, i): return self.k.buys[i]["state"]

    def test_from_the_country_to_the_token(self):
        self.assertEqual(next(x for x in self.k.services("KE") if x["id"] == "power_token")["open"], False); self.assertEqual([x["name"] for x in self.k.find("data", "RW")], ["Sample Net", "Sample Power"])
        q = self.q(); self.assertEqual((q["pay"], q["fee"], q["total"], q["holder"], q["signs"], q["must_confirm"]), (5000, 25, 5025, "A. S.", ["new_detail"], []))
        r = self.k.buy("g", q["id"], "k", now=T0); i = r["purchase"]; self.assertEqual((self.state(i), self.power.calls), ("waiting_payment", 0))      # nothing is asked of the provider before it is paid
        self.k.payment_answer(r["payment"], True, T0); self.assertEqual((self.state(i), self.k.buys[i]["result"]["kind"], self.k.buys[i]["commission"]), ("delivered", "token", 100))    # 2 % of 50.00
        self.k.payment_answer(r["payment"], True, T0); self.assertEqual(self.power.calls, 1); self.assertEqual(self.k.buy("g", q["id"], "k", now=T0), r)
        x = self.k.mine("g")[0]; self.assertEqual((x["shown"], x["detail"]), ("confirmed", "•••• 1111")); self.assertEqual(self.k.mine("somebody"), [])
        log = plain(self.p.c.store.since("g")); self.assertIn("ProviderPurchaseMoved", log)
        for secret in ("111111", "SAMPLE", "A. S.", "5025"): self.assertNotIn(secret, log)

    def test_the_price_is_the_clouds_and_never_the_devices(self):
        q = self.q(); self.assertEqual(self.k.buy("other", q["id"], "k", now=T0), {"refused": "ask_again"}); self.assertEqual(self.k.buy("g", q["id"], "k", now=T0 + 1800), {"refused": "ask_again"})
        o = self.k.quote("g", "p1", "data", "RW", "0780", offer="d1", now=T0); self.power._offers["data"][0]["amount"] = 550; r = self.k.buy("g", o["id"], "k2", now=T0)
        self.assertEqual((r["changed"]["total"], self.k.buy("g", r["changed"]["id"], "k3", now=T0).keys() >= {"purchase"}), (550, True))
        self.assertEqual(self.k.quote("g", "p1", "data", "RW", "0780", offer="gone", now=T0), {"refused": "offer_gone"})
        for d, a, why in (("999999", 5000, "not_known"), ("11111", 5000, "length"), ("111111", 99, "amount"), ("111111", 100001, "amount"), ("111111", 10.5, "amount")): self.assertEqual(self.q(d, a), {"refused": why})
        self.assertEqual(self.k.quote("g", "p1", "power_token", "KE", "111111", amount=5000, now=T0), {"refused": "coming_soon"})

    def test_a_basic_phone_buys_once_and_reads_its_code_again(self):
        from services.essential_phone import PhoneSession
        from core.channels import USSD_MAX, render
        W = {}
        for f in ("web/essential", "web/pos"): W.update(json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), f, "strings.en.json"), encoding="utf-8")))
        now = [T0]; call = lambda key: PhoneSession(self.k, "g", "+250780000001", "RW", lambda k: W[k], lambda n, c: f"{n // 100}.{n % 100:02d}", lambda x, c: int(x) * 100 if x.isdigit() else None, key, clock=lambda: now[0])
        c = call("s1"); pages = [c.page()]
        for x in ("1", "2", "1", "50"): pages.append(c.reply(x))                                       # prepaid electricity is the second of the two sold here
        self.assertEqual(pages[-1][0][0], "es_d_meter"); self.assertEqual(c.reply("11111")[0][0], "es_n_length"); c.reply("0")
        self.assertEqual(c.reply("111111")[1][0], "es_c_new_detail"); p = c.reply("1"); pages.append(p); self.assertEqual([v.get("level") for _, v in p[:4]], ["Sample Power", "A. S.", "0.25", "50.25"])   # 50.00 and a fee of 0.25
        self.assertEqual(c.reply("1")[0][0], "es_t_waiting"); self.assertTrue(c.ended); c.reply("1"); self.assertEqual((len(self.k.buys), self.power.calls), (1, 0))
        self.k.payment_answer(self.k.buys[c.bought]["payment"], True, T0); d = call("s2"); d.reply("2"); code = d.reply("1"); self.assertEqual(code[1][1]["level"], self.k.buys[c.bought]["result"]["text"])
        for pg in pages: self.assertLessEqual(len(render(pg, W)), USSD_MAX)
        e = call("s3"); e.reply("1"); e.reply("2"); e.reply("1"); e.reply("50"); e.reply("111111"); self.power._rules["power_token"]["fee"] = 75     # the provider raises its fee while the page is open
        while e.state["screen"] != "asked" and e.state["screen"] != "check": e.reply("1")
        self.assertEqual(e.reply("1")[-3][1].get("level"), "50.75"); self.assertFalse(e.ended); self.assertEqual(len(self.k.buys), 1)

    def test_a_rate_is_held_ten_minutes(self):
        self.k.rate = lambda a, b, t: {"num": 13, "den": 1, "source": "Sample", "at": t}; q = self.q(mine="RWF"); self.assertEqual((q["pay"], q["total"], q["until"]), (65000, 65025, T0 + 600))      # 5,000 * 13
        self.assertEqual(self.k.buy("g", q["id"], "a", now=T0 + 600), {"refused": "rate_ended"}); self.k.rate = lambda a, b, t: {"num": 14, "den": 1, "source": "Sample", "at": t}
        self.assertEqual(self.k.buys[self.k.buy("g", q["id"], "b", now=T0 + 599)["purchase"]]["total"], 65025)            # the rate that was shown, while it is held

    def test_paid_and_not_delivered_goes_back_by_itself(self):
        self.power.plan = ["failed"]; i = self.got(); self.assertEqual(self.state(i), "refund_asked"); pay = self.k.buys[i]["payment"]
        self.k.payment_answer(pay, False, T0); self.assertEqual(self.state(i), "refund_due"); self.k.tick(T0 + 3599); self.assertEqual(self.state(i), "refund_due")
        self.k.tick(T0 + 3600); self.assertEqual(self.state(i), "refund_asked"); self.k.payment_answer(self.k.buys[i]["payment"], True, T0 + 3700); self.assertEqual(self.state(i), "refunded"); self.k.tick(T0 + D); self.assertEqual(self.power.calls, 1)

    def test_an_answer_that_is_not_clear_is_asked_about_and_never_bought_twice(self):
        self.power.plan = ["unknown"]; i = self.got(); self.assertEqual(self.state(i), "asking"); self.k.tick(T0 + 29); self.assertEqual(self.k.buys[i]["asked"], 0); self.k.tick(T0 + 30); self.assertEqual(self.k.buys[i]["asked"], 1)
        self.power.settle(i, "delivered"); self.k.tick(T0 + 120); self.assertEqual((self.state(i), self.power.calls), ("delivered", 1))
        self.power.plan = ["unknown"]; j = self.got(detail="222222")
        for t in (30, 120, 600, 3600, 21600, D): self.k.tick(T0 + t)
        self.assertEqual((self.state(j), self.k.staff), ("asking", [j]))
        with self.assertRaises(ValueError): self.k.staff_settle(j, False, "staff-1", " ")
        self.k.staff_settle(j, False, "staff-1", "The provider says it was not received.", T0 + D); self.assertEqual((self.state(j), self.k.staff), ("refund_asked", []))

    def test_a_payment_that_failed_or_was_stopped(self):
        i = self.got(paid=False); self.k.payment_answer(self.k.buys[i]["payment"], False, T0); self.assertEqual((self.state(i), self.power.calls), ("payment_failed", 0))
        j = self.got(paid=False); pay = self.k.buys[j]["payment"]; self.k.stop("g", j, T0); self.k.payment_answer(pay, True, T0); self.assertEqual((self.state(j), self.power.calls), ("refund_asked", 0))
        with self.assertRaises(ValueError): self.k.stop("g", self.got(), T0)

    def test_what_needs_a_second_look(self):
        self.got(); q = self.q(now=T0 + 60); self.assertEqual(q["must_confirm"], ["same_again"]); self.assertEqual(self.k.buy("g", q["id"], "z", now=T0 + 60), {"refused": "confirm", "signs": ["same_again"]})
        self.assertEqual(self.q(now=T0 + 600)["signs"], [])
        for n in (1, 2): self.got(now=T0 + n * D)
        self.assertEqual(self.q(amount=30000, now=T0 + 3 * D)["signs"], ["larger_than_usual"])                    # 300.25 is above five times the usual 50.25 (251.25)

    def test_a_provider_that_fails_is_shown_and_asked_again_an_hour_later(self):
        self.power.plan = ["failed"] * 5 + ["delivered"] * 5
        for n in range(10): self.got(who=f"w{n}")
        self.assertEqual(self.k.health("p1", T0), "down"); self.assertEqual(self.q(who="new"), {"refused": "provider_down"}); self.assertEqual([x["id"] for x in self.k.compare("data", "RW", now=T0)], ["p2/x"]); self.assertEqual([x["id"] for x in self.k.compare("data", "RW", now=T0 + H)], ["p2/x", "p1/d1"])
        self.assertEqual(self.k.health("p1", T0 + H), "unknown"); self.assertIn("id", self.q(who="new", now=T0 + H)); self.k.said["p2"] = "down"; self.assertEqual(self.k.health("p2", T0), "down")

    def test_favourites_and_problems(self):
        f = self.k.save("g", " Mum's meter ", "power_token", "p1", "RW", "111111"); self.assertEqual(self.k.save("g", "Mum", "power_token", "p1", "RW", "111111"), f); self.assertEqual([x["name"] for x in self.k.saved["g"]], ["Mum"]); self.k.forget("g", f); self.assertEqual(self.k.saved["g"], [])
        i = self.got(); r = self.k.report("g", i, "does_not_work", T0 + H); self.assertEqual(r["answer_by"], T0 + H + 3 * D); self.assertEqual(self.k.report("g", i, "not_received", T0 + 2 * H), r)
        with self.assertRaises(ValueError): self.k.report("somebody", i, "does_not_work", T0 + H)
        self.assertEqual(self.k.report_answer(i, True, "staff-1", T0 + D), "given_back"); self.assertEqual(self.state(i), "refund_asked"); self.k.report_answer(i, True, "staff-1", T0 + D); self.assertEqual(sum(p["kind"] == "refund" for p in self.k.pays.values()), 1)

    def test_a_regular_purchase_never_more_than_was_told(self):
        with self.assertRaises(PermissionError): self.k.start_regular("g", self.q()["id"], "week", 0, 9999)        # regular purchases are on Pro
        self.p.billing.set_plan("g", "lynkessential", "pro"); day = T0 // D; q = self.q(); r = self.k.start_regular("g", q["id"], "week", day + 7, 5025)
        with self.assertRaises(ValueError): self.k.start_regular("g", self.q()["id"], "week", day, 5024)
        self.assertEqual(self.k.regular_tick(T0 + 3 * D), []); self.assertEqual([(x["what"], x["total"]) for x in self.k.regular_tick(T0 + 4 * D)], [("tell", 5025)]); self.assertEqual(self.k.regular_tick(T0 + 5 * D), [])
        self.assertEqual([x["what"] for x in self.k.regular_tick(T0 + 7 * D)], ["go"]); self.assertEqual(len(self.k.buys), 1); self.assertEqual(self.k.regular_tick(T0 + 7 * D + H), [])
        self.k.regular_tick(T0 + 11 * D); self.power._rules["power_token"]["fee"] = 26; self.assertEqual([x["what"] for x in self.k.regular_tick(T0 + 14 * D)], ["ask"]); self.assertEqual(len(self.k.buys), 1)
        self.assertEqual([x["what"] for x in self.k.regular_tick(T0 + 22 * D)], ["missed"]); self.k.stop_regular("g", r); self.assertEqual(self.k.regular_tick(T0 + 28 * D), [])

    def test_a_household(self):
        with self.assertRaises(PermissionError): self.k.set_home("mum", {"son": 10000})                     # LynkEssential's household is on Pro
        self.p.billing.set_plan("mum", "lynkessential", "pro"); self.k.set_home("mum", {"son": 10000}); a = self.got("son", now=T0); self.assertEqual(self.state(a), "delivered")
        b = self.got("son", "222222", now=T0); self.assertEqual((self.state(b), self.k.buys[b]["asks"]), ("approval", "mum"))      # 50.25 + 50.25 is above 100.00
        with self.assertRaises(PermissionError): self.k.home_answer("son", b, True, T0)
        self.k.home_answer("mum", b, True, T0); self.k.payment_answer(self.k.buys[b]["payment"], True, T0); self.assertEqual(self.state(b), "delivered")
        c = self.got("son", "333333", now=T0); self.k.home_answer("mum", c, False, T0); self.assertEqual(self.state(c), "stopped")

    def lines(self): return [l for e in self.p.c.store.since(self.m) if e["type"] == "journal.posted" for l in e["payload"]["lines"]]

    def test_many_at_once_for_a_business(self):
        self.p.billing.set_plan(self.m, "lynkessential", "max"); rows = [{"detail": "111111", "amount": 5000, "currency": "USD"}, {"detail": "999999", "amount": 100, "currency": "USD"}]
        self.assertEqual(self.k.bulk(self.m, "ann", "accountant", "p1", "power_token", "RW", rows, T0)["rows"], [[2, "not_known"]]); rows[1]["detail"] = "222222"
        b = self.k.bulk(self.m, "ann", "accountant", "p1", "power_token", "RW", rows, T0); self.assertEqual((b["ok"], b["total"]), (True, 5100))
        for who, role in (("ann", "owner"), ("bob", "accountant")):
            with self.assertRaises(PermissionError): self.k.bulk_approve(b["bulk"], who, role, T0)
        ids = self.k.bulk_approve(b["bulk"], "bob", "manager", T0); self.power.plan = ["delivered", "failed"]
        for i in ids: self.k.payment_answer(self.k.buys[i]["payment"], True, T0)
        self.assertEqual([self.state(i) for i in ids], ["delivered", "refund_asked"]); self.assertEqual([list(l) for l in self.lines()], [["6000", 5000, 0], ["6100", 25, 0], ["1010", 0, 5025]])
        with self.assertRaises(ValueError): self.k.bulk_approve(b["bulk"], "bob", "manager", T0)

    def test_cash_in_person_is_owed_to_the_partner(self):
        i = self.got(taken_by=(self.m, "ann")); self.assertEqual((self.state(i), [list(l) for l in self.lines()]), ("delivered", [["1000", 5025, 0], ["2000", 0, 5025]]))
        self.k.report("g", i, "does_not_work", T0); self.k.report_answer(i, True, "staff", T0); self.k.payment_answer(self.k.buys[i]["payment"], True, T0); self.assertEqual([list(l) for l in self.lines()[2:]], [["1000", 0, 5025], ["2000", 5025, 0]])

    def test_a_shop_gives_points_on_what_it_earned_and_files_its_own_receipts(self):
        self.p.rewards.set_programme(self.m, "owner", {"points": {"every": 100, "give": 1, "months": 12}}); self.p.rewards.join("g", self.m, True, now=T0)
        self.got(taken_by=(self.m, "ann")); self.assertEqual(self.p.rewards.balance("g", self.m, T0), 1)                    # 2 % of 50.00 is 1.00 earned: 1 point, not 50
        self.got(who="stranger", detail="222222", taken_by=(self.m, "ann")); i = self.got(who="ben", detail="333333", merchant=self.m)
        d = [x for x in (v for _, v in self.p.files.docs.items()) if x["record_id"] == i]; self.assertEqual([(x["kind"], x["merchant"]) for x in d], [("receipt", self.m)])
        text = self.p.files.open(self.m, d[0]["id"], "owner")["data"].decode(); self.assertIn("5025 USD", text); self.assertNotIn("SAMPLE", text)

    def test_what_is_bought_every_month_is_only_suggested(self):
        for n in (0, 30, 61): self.got(now=T0 + n * D)
        for n in (0, 1, 2): self.got(detail="222222", now=T0 + n * D)
        h = self.k.habits("g", T0 + 62 * D); self.assertEqual([(x["service"], x["every"], x["label"]) for x in h], [("power_token", "month", "suggestion")]); self.assertEqual(self.k.buys[h[0]["purchase"]]["detail"], "111111")
        self.assertEqual((self.k.regular, self.k.habits("somebody")), ({}, []))

    def test_a_low_balance_is_told_or_topped_up_inside_the_persons_limit(self):
        f = self.k.save("g", "Home", "power_token", "p1", "RW", "111111"); w = self.k.watch("g", f, 500); ran = lambda: [e["payload"]["automation"] for e in self.p.c.store.since("g") if e["type"] == "AutomationRan"]
        self.k.balance(w, 501, T0); self.assertEqual(ran(), []); self.k.balance(w, 499, T0); self.k.balance(w, 400, T0 + 60); self.assertEqual(ran(), ["usage-low-alert"])
        with self.assertRaises(PermissionError): self.k.watch("g", f, 500, amount=5000, month_most=11000)
        self.p.billing.set_plan("g", "lynkessential", "pro"); k = self.k; w = k.watch("g", f, 500, amount=5000, month_most=11000)
        self.assertEqual([k.top_up("g", w, T0 + n * H)["what"] for n in range(3)], ["bought", "bought", "ask"])      # 50.25 + 50.25 = 100.50; a third would be 150.75, above 110.00
        self.assertIsNone(k.top_up("somebody", w, T0)); self.assertEqual({b["state"] for b in k.buys.values()}, {"waiting_payment"})

    def test_bills_due_and_splitting_one(self):
        self.power._due["111111"] = (7000, T0 // D + 3); self.k.save("g", "Home", "power_token", "p1", "RW", "111111", remind=True); self.assertEqual([(x["day"], x["total"]) for x in self.k.bills_due("g", T0)], [(T0 // D + 3, 7000)]); self.assertEqual(self.k.bills_due("g", T0 - D), [])
        i = self.got(); self.p.essential.shares, self.p.essential.buys = self.k.shares, self.k.buys
        self.assertEqual(self.k.split("g", i, ["b", "a", "g", "a"], T0), {"g": 1675, "a": 1675, "b": 1675})          # 50.25 for three
        with self.assertRaises(ValueError): self.k.split("g", i, ["c"], T0)
        self.assertNotIn("5025", plain(self.p.c.store.since("g")))


if __name__ == "__main__": unittest.main()
