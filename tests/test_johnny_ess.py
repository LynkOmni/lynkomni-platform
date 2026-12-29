"""Johnny's ESS-01 to ESS-20 (section 9, beat the leader for LynkEssential): twenty difficult real days of buying from providers, on
LynkEssential's own engine, used on its own. Johnny works at Microsoft; the providers, people and figures are invented samples. Money is
whole US cents unless a line says otherwise. Every expected figure is worked by hand beside it (TST-001)."""
import json, os, re, unittest, uuid
from core import essential as E
from core.channels import USSD_MAX, render
from services.essential_partners import SandboxEssential

T0, H, D = 1_800_000_000, 3600, 86400          # 15 January 2027, 08:00 UTC
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

plain = lambda text: re.sub(r"[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}", "", text)      # without the random ids, where any digits can stand by chance


class Ess(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        from services.essential import Essential
        self.p = Platform(); self.k = Essential(self.p, ready=lambda slot, country: country in ("RW", "KE")); self.n = 0
        self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Contoso Foundation", "shop", "XX", "USD", now=T0)
        self.meters = {f"{n:06d}": f"Holder {n}" for n in range(100000, 100600)}
        self.power = SandboxEssential({}, {"power_token": {"digits": True, "lengths": [6], "least": 100, "most": 100000, "fee": 25}}, self.meters, commission_bps=200)
        self.k.add("p1", "Sample Power", ("power_token",), ("RW",), self.power, "USD")

    def q(self, who="johnny", detail="100000", amount=5000, now=T0, pid="p1", service="power_token", country="RW", **k): return self.k.quote(who, pid, service, country, detail, amount=amount, now=now, **k)
    def got(self, who="johnny", detail="100000", amount=5000, now=T0, paid=True, buy=None, **k):
        self.n += 1; q = self.q(who, detail, amount, now, **k); self.assertNotIn("refused", q, q); r = self.k.buy(who, q["id"], f"k{self.n}", confirmed=q["must_confirm"], now=now, **(buy or {})); self.assertIn("purchase", r, r)
        if paid and r["payment"]: self.k.payment_answer(r["payment"], True, now)
        return r["purchase"]
    def state(self, i): return self.k.buys[i]["state"]
    def owed(self): return sum(b["total"] for b in self.k.buys.values() if b["state"] in ("refund_due", "refund_asked"))
    def no(self, kind, f, *a, **k):
        with self.assertRaises(kind) as e: f(*a, **k)
        return str(e.exception)
    def lines(self): return [tuple(l) for e in self.p.c.store.since(self.m) if e["type"] == "journal.posted" for l in e["payload"]["lines"]]

    def test_ess_01_four_thousand_purchases_on_a_day_the_provider_stumbles(self):
        """4,000 people buy 50.00 of electricity. Of every ten, the provider delivers 9 and says no to 1."""
        self.power.plan = (["delivered"] * 9 + ["failed"]) * 400; ids = [self.got(who=f"p{n}") for n in range(4000)]
        states = [self.state(i) for i in ids]; self.assertEqual((states.count("delivered"), states.count("refund_asked")), (3600, 400))
        self.assertEqual(self.owed(), 2010000)                                                  # 400 × 50.25, the fee too
        self.assertEqual(sum(b["commission"] for b in self.k.buys.values()), 360000)            # 3,600 × 1.00 (2 % of 50.00)
        self.assertEqual(self.power.calls, 4000)

    def test_ess_02_the_network_repeats_everything(self):
        """The phone sends the same purchase five times, the payment partner answers five times, the provider's answer comes twice."""
        q = self.q(); rs = [self.k.buy("johnny", q["id"], "same", now=T0 + n) for n in range(5)]; self.assertEqual(len({r["purchase"] for r in rs}), 1)
        for n in range(5): self.k.payment_answer(rs[0]["payment"], True, T0 + n)
        self.assertEqual((len(self.k.buys), self.power.calls, self.state(rs[0]["purchase"])), (1, 1, "delivered")); self.k.tick(T0 + D); self.assertEqual(self.power.calls, 1)

    def test_ess_03_the_provider_goes_silent_after_the_money_was_taken(self):
        """No answer: asked again after 30 seconds, 2 minutes, 10 minutes, 1 hour and 6 hours, never bought again; the late yes counts."""
        self.power.plan = ["unknown", "unknown"]; a, b = self.got(who="a"), self.got(who="b"); self.assertEqual((self.state(a), self.state(b)), ("asking", "asking"))
        for t in (30, 120, 600): self.k.tick(T0 + t)
        self.power.settle(a, "delivered"); self.power.settle(b, "failed"); self.k.tick(T0 + 3600); self.assertEqual((self.state(a), self.state(b), self.power.calls), ("delivered", "refund_asked", 2)); self.assertEqual(self.owed(), 5025)

    def test_ess_04_money_home_to_another_country_while_the_rate_moves(self):
        """Johnny in the US tops up in a country whose provider sells for 2,900 francs. 1 franc is 1/14.5 of a cent: 200 cents. The rate is held 10 minutes."""
        abroad = SandboxEssential({}, {"airtime": {"least": 100, "most": 100000}}); self.k.add("ke", "Sample Mobile", ("airtime",), ("KE",), abroad, "RWF"); rate = [(10, 145)]
        self.k.rate = lambda a, b, t: {"num": rate[0][0], "den": rate[0][1], "source": "sample", "at": t}
        q = self.q(detail="+254700000001", amount=2900, pid="ke", service="airtime", country="KE", mine="USD"); self.assertEqual((q["pay"], q["currency"], q["total"], q["until"]), (200, "USD", 200, T0 + 600))      # 2,900 × 10 ÷ 145
        rate[0] = (10, 116); r = self.k.buy("johnny", q["id"], "a", confirmed=q["must_confirm"], now=T0 + 599); self.assertEqual(self.k.buys[r["purchase"]]["total"], 200)      # held, though 250 now
        q = self.q(detail="+254700000002", amount=2900, pid="ke", service="airtime", country="KE", mine="USD"); self.assertEqual(q["total"], 250)      # 2,900 × 10 ÷ 116
        self.assertEqual(self.k.buy("johnny", q["id"], "b", confirmed=q["must_confirm"], now=T0 + 600), {"refused": "rate_ended"})

    def test_ess_05_the_best_data_offer_of_forty(self):
        """Four providers with ten offers each. For 5,000 MB the least money wins, then the least for each MB; what a provider pays LynkOmni never counts."""
        for n in range(4):
            offers = [{"id": f"o{i}", "amount": 1000 + 100 * i + 10 * n, "currency": "USD", "size": 1000 * (i + 1), "days": 30} for i in range(10)]
            self.k.add(f"d{n}", f"Sample Net {n}", ("data",), ("KE",), SandboxEssential({"data": offers}, commission_bps=2000 if n == 3 else 0), "USD")
        rows = self.k.compare("data", "KE", 5000, now=T0); self.assertEqual(rows[0]["id"], "d0/o4")      # 5,000 MB for 14.00 at provider 0; provider 3 pays 20 % and asks 14.30
        self.assertNotIn("o3", {r["id"].split("/")[1] for r in rows})                                     # 4,000 MB is too little
        self.assertEqual(self.k.compare("data", "KE", 20000, now=T0), [])

    def test_ess_06_a_household_of_three_and_a_very_hot_month(self):
        """Each of two children may spend 120.00 a month. Two purchases of 50.25 fit (100.50); the third (150.75) asks the parent; the new month starts at zero."""
        self.p.billing.set_plan("mum", "lynkessential", "pro"); self.k.set_home("mum", {"ada": 12000, "ben": 12000}); self.no(PermissionError, self.k.set_home, "mum", {"ada": 1, "ben": 1, "eve": 1})
        a = [self.got("ada", f"10000{n}", now=T0 + n * D) for n in range(3)]; self.assertEqual([self.state(i) for i in a], ["delivered", "delivered", "approval"]); self.assertEqual(self.state(self.got("ben", "100009")), "delivered")
        self.k.home_answer("mum", a[2], False, T0 + 3 * D); self.assertEqual(self.state(a[2]), "stopped"); self.assertEqual(self.state(self.got("ada", "100000", now=T0 + 17 * D)), "delivered")      # 1 February

    def test_ess_07_five_hundred_staff_get_airtime_and_one_row_is_wrong(self):
        """A list of 500 rows of 10.00. One meter is unknown: nothing is sent. Corrected, approved by someone else: 5,000.00 and 500 fees of 0.25; 20 fail and come back."""
        self.p.billing.set_plan(self.m, "lynkessential", "max"); rows = [{"detail": f"{100000 + n}", "amount": 1000, "currency": "USD"} for n in range(500)]; rows[316]["detail"] = "999999"
        self.assertEqual(self.k.bulk(self.m, "ann", "accountant", "p1", "power_token", "RW", rows, T0)["rows"], [[317, "not_known"]]); rows[316]["detail"] = "100550"
        b = self.k.bulk(self.m, "ann", "accountant", "p1", "power_token", "RW", rows, T0); self.assertEqual((b["ok"], b["total"]), (True, 500000)); self.no(PermissionError, self.k.bulk_approve, b["bulk"], "ann", "owner", T0)
        ids = self.k.bulk_approve(b["bulk"], "bob", "manager", T0); self.power.plan = ["delivered"] * 480 + ["failed"] * 20
        for i in ids: self.k.payment_answer(self.k.buys[i]["payment"], True, T0)
        self.assertEqual(self.owed(), 20500)                                                     # 20 × 10.25
        L = self.lines(); self.assertEqual((sum(d for a, d, c in L if a == "6000"), sum(d for a, d, c in L if a == "6100"), sum(c - d for a, d, c in L if a == "1010")), (480000, 12000, 492000))      # 480 × 10.00, 480 × 0.25

    def test_ess_08_cash_at_an_agent_point_all_day(self):
        """An agent takes cash 40 times for 50.25: 2,010.00 in the till and owed to the partner, never the shop's income. One goes wrong and its cash is given back."""
        ids = [self.got(who=f"c{n}", detail=f"{100000 + n}", buy={"taken_by": (self.m, "ann")}) for n in range(40)]; bal = lambda a: sum(d - c for x, d, c in self.lines() if x == a)
        self.assertEqual((bal("1000"), bal("2000")), (201000, -201000)); self.k.report("c7", ids[7], "does_not_work", T0 + H); self.k.report_answer(ids[7], True, "staff", T0 + H); self.k.payment_answer(self.k.buys[ids[7]]["payment"], True, T0 + H)
        self.assertEqual((bal("1000"), bal("2000"), self.state(ids[7])), (195975, -195975, "refunded"))      # 2,010.00 less 50.25

    def test_ess_09_a_stranger_on_the_phone_asks_for_a_voucher_code(self):
        """The oldest trick: 'buy vouchers and read me the codes'. Every voucher needs its own yes to the warning, however often it is pressed."""
        self.k.add("v", "Sample Vouchers", ("voucher",), ("RW",), SandboxEssential({"voucher": [{"id": "g", "amount": 10000, "currency": "USD", "name": "Sample Gift"}]}), "USD")
        for n in range(3):
            q = self.q(detail="", amount=None, pid="v", service="voucher", offer="g", now=T0 + n * H); self.assertIn("nobody_asks", q["must_confirm"]); self.assertEqual(self.k.buy("johnny", q["id"], f"v{n}", now=T0 + n * H)["refused"], "confirm")
        self.assertEqual(len(self.k.buys), 0)

    def test_ess_10_a_slip_of_the_finger(self):
        """The usual purchase is 50.25; a zero too many makes 500.25, above five times the usual (251.25). The same purchase twice in ten minutes is asked about too."""
        for n in range(3): self.got(now=T0 + n * D)
        self.assertEqual(self.q(amount=50000, now=T0 + 3 * D)["must_confirm"], ["larger_than_usual"]); self.assertEqual(self.q(amount=25100, now=T0 + 3 * D)["must_confirm"], [])      # 251.25 is not above
        self.assertEqual(self.q(now=T0 + 2 * D + 599)["must_confirm"], ["same_again"]); self.assertEqual(self.q(now=T0 + 2 * D + 600)["must_confirm"], [])

    def test_ess_11_a_year_of_regular_purchases_from_the_31st(self):
        """Every month from 31 January 2027: the last day where a month is shorter. In May the fee rises after the notice, so May is asked and not bought."""
        self.p.billing.set_plan("johnny", "lynkessential", "pro"); first = T0 // D + 16; self.k.start_regular("johnny", self.q()["id"], "month", first, 9000); days = []
        for d in range(T0 // D, T0 // D + 365):
            if d == E.next_day(first, "month", 4): self.power._rules["power_token"]["fee"] = 30
            for x in self.k.regular_tick(d * D + H):
                if x["what"] in ("go", "ask", "missed"): days.append((x["day"] - first, x["what"], x["total"]))
        import datetime; date = lambda n: (datetime.date(2027, 1, 31) + datetime.timedelta(days=n)).isoformat()
        self.assertEqual([(date(n), w) for n, w, _ in days][:6], [("2027-01-31", "go"), ("2027-02-28", "go"), ("2027-03-31", "go"), ("2027-04-30", "go"), ("2027-05-31", "ask"), ("2027-06-30", "go")])
        self.assertEqual((len(days), sum(t for _, w, t in days if w == "go")), (12, 4 * 5025 + 7 * 5030))      # January to April, then June to December

    def test_ess_12_a_prepaid_pack_of_28_days(self):
        """Bought by hand on days 0, 28 and 56: LynkAssist suggests every four weeks, not every month; set up, it stays 28 days apart."""
        for n in (0, 28, 56): self.got(now=T0 + n * D)
        self.assertEqual([x["every"] for x in self.k.habits("johnny")], ["four_weeks"]); self.assertEqual([E.next_day(100, "four_weeks", n) for n in (1, 2, 13)], [128, 156, 464])      # 100 + 13 × 28
        from services.assist_essential import EssentialAssist
        from tests._signup import confirm_contacts
        a = self.p.account; who = a.begin_sign_up("grace.k", "en", T0, adult_confirmed=True)["person"]; confirm_contacts(a, who, T0); a.finish_sign_up(who, "pk-1", "Phone", "pii_1", "pii_2", password="river stones under moonlight", now=T0)
        x = EssentialAssist(a, self.k); [self.got(who, now=T0 + n * D) for n in (0, 7, 14)]; out = x.do(who, "essential_regular_suggest", now=T0 + 15 * D); self.assertEqual([(r["every"], r["label"]) for r in out["result"]], [("week", "suggestion")]); self.assertEqual([e["result"] for e in x.history[who] if e["id"] == out["entry"]], [{"items": 1}])
        self.assertEqual(self.k.regular, {})

    def test_ess_13_electricity_that_never_runs_out_but_money_that_does(self):
        """Under 5.00 left, buy 50.00, never above 160.00 in a month: three times 50.25 is 150.75; a fourth would be 201.00. The meter reports every hour."""
        self.p.billing.set_plan("johnny", "lynkessential", "pro"); f = self.k.save("johnny", "Home", "power_token", "p1", "RW", "100000"); w = self.k.watch("johnny", f, 500, amount=5000, month_most=16000)
        self.assertEqual([self.k.top_up("johnny", w, T0 + n * D)["what"] for n in range(4)], ["bought", "bought", "bought", "ask"]); self.assertEqual(self.k.top_up("johnny", w, T0 + 17 * D)["what"], "bought")      # 1 February

    def test_ess_14_splitting_a_bill_that_does_not_divide(self):
        """100.00 and a fee of 0.25 for seven friends: 14.32 each is 100.24; the cent over stays with the one who paid."""
        i = self.got(amount=10000); self.p.essential.shares, self.p.essential.buys = self.k.shares, self.k.buys; s = self.k.split("johnny", i, [f"f{n}" for n in range(6)], T0); self.assertEqual((s["f0"], s["johnny"], sum(s.values())), (1432, 1433, 10025))

    def test_ess_15_a_provider_that_breaks_and_comes_back(self):
        """Ten answers, half of them no: the provider is shown as having a problem and sells nothing; an hour later it may try again."""
        self.power.plan = ["failed", "delivered"] * 5
        for n in range(10): self.got(who=f"w{n}")
        self.assertEqual(self.q(who="new"), {"refused": "provider_down"}); self.assertEqual(self.q(who="new", now=T0 + H - 1), {"refused": "provider_down"}); self.assertIn("id", self.q(who="new", now=T0 + H))

    def test_ess_16_bought_by_the_simplest_phone(self):
        """No smartphone, no internet: 16 screens by USSD, each within 182 characters; the total is read before the yes and the code is read again later."""
        from services.essential_phone import PhoneSession
        W = {}
        for f in ("web/essential", "web/pos"): W.update(json.load(open(os.path.join(ROOT, f, "strings.en.json"), encoding="utf-8")))
        call = lambda key: PhoneSession(self.k, "gran", "+250780000001", "RW", lambda k: W[k], lambda n, c: f"{n // 100}.{n % 100:02d}", lambda x, c: int(x) * 100 if x.isdigit() else None, key, clock=lambda: T0)
        a = call("1"); seen = [a.page()] + [a.reply(x) for x in ("1", "1", "1", "abc", "2", "0", "50", "1234567", "0", "100000", "1", "1")]; b = call("2")
        self.assertEqual(self.state(a.bought), "waiting_payment"); self.k.payment_answer(self.k.buys[a.bought]["payment"], True, T0); seen += [b.page(), b.reply("2"), b.reply("1")]
        self.assertEqual(len(seen), 16); self.assertLessEqual(max(len(render(p, W)) for p in seen), USSD_MAX); self.assertIn("50.25", render(seen[11], W)); self.assertIn(self.k.buys[a.bought]["result"]["text"], render(seen[-1], W)); self.assertEqual(len(self.k.buys), 1)

    def test_ess_17_nothing_private_in_the_log(self):
        """200 purchases, complaints and refunds later: no meter, no holder, no amount and no code in any event."""
        for n in range(200):
            i = self.got(who=f"p{n % 7}", detail=f"{100000 + n}", amount=7777, now=T0 + n * H)
            if n % 10 == 0: self.k.report(f"p{n % 7}", i, "does_not_work", T0 + n * H); self.k.report_answer(i, True, "s", T0 + n * H)
        log = plain("".join(json.dumps(self.p.c.store.since(f"p{n}")) for n in range(7))); self.assertIn("ProviderPurchaseMoved", log)
        for secret in ("Holder", "SAMPLE", "7802", "7777", '"100000"', "100199"): self.assertFalse(secret in log, secret)

    def test_ess_18_the_wrong_person_at_every_door(self):
        """Somebody else's quote, purchase, household, watch and list: every one is refused, and none of it changes anything."""
        q = self.q(); self.assertEqual(self.k.buy("eve", q["id"], "x", now=T0)["refused"], "ask_again"); i = self.got(); self.no(ValueError, self.k.report, "eve", i, "does_not_work", T0); self.no(ValueError, self.k.split, "eve", i, ["a"], T0); self.no(ValueError, self.k.stop, "eve", i, T0)
        self.p.billing.set_plan("johnny", "lynkessential", "pro"); f = self.k.save("johnny", "Home", "power_token", "p1", "RW", "100000"); w = self.k.watch("johnny", f, 500, amount=5000, month_most=9000); self.assertIsNone(self.k.top_up("eve", w, T0)); self.assertEqual(self.k.mine("eve"), [])
        self.assertEqual((len(self.k.buys), self.state(i)), (1, "delivered"))

    def test_ess_19_the_price_changes_under_the_finger(self):
        """Quoted 50.25. The provider raises its fee to 0.75 before the yes: the new 50.75 is shown and nothing is bought until it is accepted. An offer that ended is refused."""
        q = self.q(); self.power._rules["power_token"]["fee"] = 75; r = self.k.buy("johnny", q["id"], "a", now=T0 + 5); self.assertEqual((r["changed"]["total"], len(self.k.buys)), (5075, 0))
        i = self.k.buy("johnny", r["changed"]["id"], "b", now=T0 + 6)["purchase"]; self.assertEqual(self.k.buys[i]["total"], 5075); self.assertEqual(self.k.buy("johnny", q["id"], "late", now=T0 + 1800)["refused"], "ask_again")

    def test_ess_20_the_books_of_a_foundation_after_a_quarter(self):
        """Joined with LynkAcc: 90 days of one 20.00 purchase with a fee of 0.25 for the clinic's meter; every tenth fails and comes back. 81 × 20.25 = 1,640.25 spent, 9 × 20.25 = 182.25 returned."""
        self.power.plan = (["delivered"] * 9 + ["failed"]) * 9
        for n in range(90): self.got(who="nurse", detail="100001", amount=2000, now=T0 + n * D, buy={"merchant": self.m})
        for i, b in list(self.k.buys.items()):
            if b["state"] == "refund_asked": self.k.payment_answer(b["payment"], True, T0 + 91 * D)
        bal = lambda a: sum(d - c for x, d, c in self.lines() if x == a); self.assertEqual((bal("6000"), bal("6100"), bal("1010")), (162000, 2025, -164025)); self.assertEqual(sum(b["total"] for b in self.k.buys.values() if b["state"] == "refunded"), 18225)
        self.assertEqual(sum(1 for _, x in self.p.files.docs.items() if x["merchant"] == self.m and x["kind"] == "receipt"), 81)


if __name__ == "__main__": unittest.main()
