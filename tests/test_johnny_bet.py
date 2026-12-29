"""Johnny's BET-01 to BET-20 (section 9, beat the leader for LynkBet): twenty difficult days in betting shops, on LynkBet's own engine, used
on its own. Johnny works at Microsoft; the operators, shops, tickets and figures are invented samples in cents. Every expected figure is
worked by hand beside it (TST-001)."""
import json, os, re, unittest, uuid
from core import betting as B
from services.betting_partners import SandboxBettingOperator

T0, MIN, H, D = 1_800_000_000, 60, 3600, 86400
TERMS = {"min_stake": 100, "max_stake": 1_000_000, "max_win": 100_000_000, "slips": {"on": True, "lead_min": 30, "slip_cap": 5000, "shop_cap": 20000}, "cancel": {"on": True, "minutes": 10}, "report_at": 100_000}
pick = lambda odds, n=1, **k: {"game": f"g{n}", "pick": "home", "odds": odds, "starts_in": 120, **k}


class Bet(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        from services.betting import Betting
        self.p = Platform(); self.p.betting.ready = lambda country: country == "RW"; self.k = self.p.betting; self.n = 0; self.op = SandboxBettingOperator()
        self.oid = str(uuid.uuid4()); self.k.add_operator(self.oid, "Sample Operator", "LIC-SAMPLE-1", self.op, ("RW", "KE"), TERMS); self.m = self.shop()

    def shop(self, tier="max", owner_amount=50_000, shop_max=200_000, till=100_000):
        m = str(uuid.uuid4()); self.p.business.create(m, "Contoso Betting", "shop", "XX", "USD", now=T0); self.p.billing.set_plan(m, "lynkbet", tier)
        self.k.open_shop(m, "RW", owner_amount=owner_amount); self.k.shop_status(m, self.oid, "approved", shop_max, T0); self.k.open_till(m, "c1", "ann", till, T0); return m
    def bet(self, picks=None, unit=1000, m=None, now=T0, key=None, type="multiple", kind="sports", age=True, method="cash", staff="ann", **k):
        self.n += 1; picks = picks or [pick(2000, 1), pick(1500, 2)]; return self.k.bet(m or self.m, "c1", staff, self.oid, kind, type, picks, unit, method, key or f"b{self.n}", age, now=now, **k)
    def won(self, amount, m=None, now=T0, **k):
        """A ticket the operator has decided: won, for `amount`."""
        c = self.bet(m=m, now=now, **k)["ticket"]; self.op.settle(c, "won", amount); return c
    def cash(self, m=None): return self.k.tills[(m or self.m, "c1")]["cash"]
    def of(self, kind, m=None): return [e["payload"] for e in self.p.c.store.of(m or self.m, kind)]

    def test_bet_01_a_derby_saturday(self):
        """600 bets of 10.00 at odds of 2.00 × 1.50; 90 win 30.00 and are paid. The drawer: 1,000.00 + 6,000.00 − 2,700.00 = 4,300.00."""
        t = [self.bet(now=T0 + n)["ticket"] for n in range(600)]; self.assertEqual(self.k.bets[self.k.tickets[t[0]]]["possible_win"], 3000)      # 10.00 × 3.000
        for c in t[:90]: self.op.settle(c, "won"); self.assertEqual(self.k.pay(self.m, "c1", "ann", c, now=T0 + H)["paid"], 3000)
        self.assertEqual(self.cash(), 430_000); r = self.k.report(self.m, T0, T0 + D, T0 + D); self.assertEqual((r["bets"], r["stakes"], r["payouts"], r["kept_for_operators"]), (600, 600_000, 270_000, 330_000)); self.assertEqual(self.k.close_till(self.m, "c1", 429_500, "bob")["difference"], -500)

    def test_bet_02_one_ticket_shown_at_three_counters(self):
        """The winner and two copies arrive together: the first is paid, the others hear already paid. A ticket still in play is paid early only at the operator's offer of that moment, once."""
        c = self.won(3000); self.k.open_till(self.m, "c2", "ben", 100_000, T0); self.k.open_till(self.m, "c3", "cy", 100_000, T0)
        self.assertEqual([self.k.pay(self.m, x, s, c, now=T0 + n).get("paid", "no") for n, (x, s) in enumerate((("c1", "ann"), ("c2", "ben"), ("c3", "cy")))], [3000, "no", "no"])
        e = self.bet()["ticket"]; self.assertEqual(self.k.pay_early(self.m, "c1", "ann", e, 1500, now=T0)["refused"], "not_payable"); self.op.offer_early(e, 1500); self.assertEqual(self.k.early(self.m, e)["amount"], 1500); self.op.offer_early(e, 1400)      # the match turned before the yes
        self.assertEqual(self.k.pay_early(self.m, "c1", "ann", e, 1500, now=T0), {"refused": "changed", "amount": 1400}); self.assertEqual((self.k.pay_early(self.m, "c1", "ann", e, 1400, now=T0)["paid"], self.k.pay_early(self.m, "c1", "ann", e, 1400, now=T0)["refused"]), (1400, "not_payable"))
        self.assertEqual(self.k.check(self.m, "c2", c, T0 + 9)["answer"], "already_paid"); d = self.won(3000); self.assertEqual(self.k.check(self.m, "c1", d, T0, copy=True)["answer"], "not_valid"); self.assertEqual(len(self.of("BetPaidOut")), 2)

    def test_bet_03_the_link_drops_with_the_money_on_the_counter(self):
        """The operator does not answer. The same bet sent four times is one bet; it is asked about, and the late yes prints one ticket."""
        self.op.plan = ["unknown"]; rs = [self.bet(key="same", now=T0 + n) for n in range(4)]; self.assertEqual({r["state"] for r in rs}, {"sent"}); self.assertEqual((self.op.calls, self.cash()), (1, 101_000))
        self.k.tick(T0 + 10); self.op.answer_late(rs[0]["bet"], True); self.k.tick(T0 + 40); self.assertEqual(self.bet(key="same")["state"], "confirmed"); self.assertEqual((self.op.calls, len(self.of("BetConfirmed"))), (1, 1))
        self.op.plan = ["unknown"]; r = self.bet(key="b", now=T0); self.op.answer_late(r["bet"], False); self.k.tick(T0 + 10); self.assertEqual((self.bet(key="b")["reason"], self.cash()), ("timeout", 101_000))      # refused in the end: 10.00 given back

    def test_bet_04_an_evening_without_internet(self):
        """Slips of 50.00 (the operator's cap) for games in two hours: four fit the shop's 200.00, a live one never. When the link is back two are taken, two refused: 100.00 back."""
        send = lambda n, now=T0 + H, **k: self.k.slip(self.m, "c1", "ann", self.oid, k.pop("kind", "sports"), "multiple", [pick(2000, 1), pick(1500, 2)], k.pop("unit", 5000), "cash", f"s{n}", True, T0, now=now)
        self.op.plan = ["confirmed", "partner_declined", "confirmed", "limit_exceeded"]; r = [send(n) for n in range(4)]; self.assertEqual([x["state"] for x in r], ["confirmed", "failed", "confirmed", "failed"]); self.assertEqual(self.cash(), 120_000)
        live, big, late = send(5, kind="live"), send(6, unit=5001), send(7, now=T0 + 2 * H); self.assertEqual([x["reason"] for x in (live, big, late)], ["partner_declined", "limit_exceeded", "game_started"]); self.assertEqual(self.op.calls, 4)
        due = [i for i, b in self.k.bets.items() if b["refund_due"]]; self.assertEqual(len(due), 5)
        for i in due: self.k.give_back(self.m, i, "c1", "ann", T0 + 3 * H)
        self.assertEqual(self.cash(), 110_000)                                                    # only the two accepted stakes stay
        with self.assertRaises(ValueError): self.k.give_back(self.m, due[0], "c1", "ann")

    def test_bet_05_a_win_larger_than_the_drawer(self):
        """12,000.00 won, the shop may pay 2,000.00: referred with photos only the operator sees, moved step by step, never skipped, paid by the operator."""
        c = self.won(1_200_000); self.assertEqual(self.k.pay(self.m, "c1", "ann", c, now=T0)["refused"], "refer"); self.assertEqual(self.k.refer(self.m, "c1", "ann", c, "bank", None, T0)["refused"], "photos_missing")
        i = self.k.refer(self.m, "c1", "ann", c, "bank", "EV-1", T0)["referral"]
        with self.assertRaises(ValueError): self.k.referral_answer(i, "paid", T0)
        for s in ("checking", "checking", "approved", "paid", "refused"): self.k.referral_answer(i, s, T0)
        self.assertEqual([x["step"] for x in self.of("BetReferralAnswered")], ["checking", "approved", "paid"]); self.assertEqual(self.cash(), 101_000)
        s = self.shop(till=5000); d = self.won(9000, m=s); self.assertEqual(self.k.check(s, "c1", d, T0)["answer"], "short_of_cash")      # 50.00 + the stake of 10.00

    def test_bet_06_the_cashier_and_a_friend(self):
        """From 500.00 a second person is needed: never the cashier, never another cashier. Below it the cashier pays alone."""
        c = self.won(60_000); pay = lambda second=None, code=c: self.k.pay(self.m, "c1", "ann", code, second, T0); self.assertEqual([pay(x).get("refused") for x in (None, ("ann", "owner"), ("ben", "cashier"))], ["second_person"] * 3)
        self.assertEqual(pay(("mia", "manager"))["paid"], 60_000); self.k.bring_cash(self.m, "c1", "ann", 20_000, None, T0); self.assertEqual(pay(code=self.won(49_999))["paid"], 49_999)
        with self.assertRaises(PermissionError): self.k.bring_cash(self.m, "c1", "ann", -10_000, ("ann", "manager"))
        with self.assertRaises(ValueError): self.k.bring_cash(self.m, "c1", "ann", -10_000_000, ("mia", "manager"))

    def test_bet_07_a_system_on_a_long_slip(self):
        """Six picks at 2.00 in doubles and trebles: 15 + 20 = 35 lines of 1.00. Doubles pay 4.00 and trebles 8.00: 60.00 + 160.00 = 220.00. Each way doubles the lines."""
        r = self.bet([pick(2000, n) for n in range(6)], 100, type="system", sizes=(2, 3)); self.assertEqual((r["stake"], r["possible_win"]), (3500, 22_000))
        self.assertEqual((B.lines("each_way", [1] * 3), B.lines("system", [1] * 6, (2, 3), True), B.lines("pool", [3] * 8)), (6, 70, 6561))
        with self.assertRaises(ValueError): B.lines("pool", [3] * 9)                             # 19,683 lines are above the most
        with self.assertRaises(ValueError): self.bet([pick(2000)], type="system", sizes=(2,))

    def test_bet_08_somebody_who_asked_not_to_bet(self):
        """Self-excluded with the operator: refused at the counter before any cash moves, in every shop. A daily limit of 25.00 lets two bets of 10.00 through, not three."""
        self.k.safer(self.oid, "cust-1", "exclude", True); self.assertEqual(self.bet(customer="cust-1"), {"refused": "self_excluded"}); s = self.shop(); self.assertEqual(self.bet(m=s, customer="cust-1"), {"refused": "self_excluded"})
        self.k.safer(self.oid, "cust-2", "limit", 2500); self.assertEqual([self.bet(customer="cust-2").get("refused") for _ in range(3)], [None, None, "personal_limit"]); self.k.safer(self.oid, "cust-3", "break", 7); self.assertEqual(self.bet(customer="cust-3"), {"refused": "self_excluded"})
        with self.assertRaises(ValueError): self.k.safer(self.oid, "cust-3", "break", 2)
        self.assertEqual(self.cash(), 102_000)

    def test_bet_09_a_boy_with_his_father_s_money(self):
        """No proof of age, no bet; credit is never a way to pay; a country without a signed operator is closed."""
        self.assertEqual([self.bet(age=False), self.bet(method="credit"), self.bet(method="card")], [{"refused": "age"}, {"refused": "method"}, {"refused": "method"}]); self.k.ready = lambda c: False; self.assertEqual(self.bet(), {"refused": "coming_soon"}); self.assertEqual((self.op.calls, self.cash()), (0, 100_000))

    def test_bet_10_the_odds_move_while_the_customer_counts_coins(self):
        """2.00 became 1.80: nothing is taken, the cash goes back, and the new odds need a new yes."""
        self.op.plan = [{"odds": [1800, 1500]}]; r = self.bet(); self.assertEqual((r["state"], r["reason"], r["odds"], self.cash()), ("failed", "odds_changed", [1800, 1500], 100_000)); r = self.bet([pick(1800, 1), pick(1500, 2)]); self.assertEqual(r["possible_win"], 2700)      # 10.00 × 2.700

    def test_bet_11_a_bet_on_the_wrong_team(self):
        """Within 10 minutes, before the game, with a manager who is not serving: 10.00 back. The 11th minute, a started game, the cashier alone or a second time: no."""
        c = self.bet()["ticket"]; go = lambda who=("mia", "manager"), t=T0 + 9 * MIN, code=c: self.k.cancel(self.m, "c1", "ann", code, who, t)
        self.assertEqual([go(None), go(("ann", "manager")), go(t=T0 + 11 * MIN)], [{"refused": "manager_needed"}, {"refused": "manager_needed"}, {"refused": "too_late"}]); self.assertEqual((go(), self.cash()), ({"refund": 1000}, 100_000)); self.assertEqual(go()["refused"], "game_started")
        self.assertEqual(self.k.check(self.m, "c1", c, T0)["answer"], "already_paid"); d = self.bet([pick(2000, started=True)], type="single", kind="live")["ticket"]; self.assertEqual(go(code=d), {"refused": "game_started"})

    def test_bet_12_a_man_with_bags_of_cash(self):
        """The law's reporting amount is 1,000.00. Three stakes of 950.00 on one day are 90 to 100% of it: the owner is told to check, and nothing is blocked."""
        for n in range(3): self.assertEqual(self.bet(unit=95_000, now=T0 + n * H)["state"], "confirmed")
        self.assertEqual(self.of("BetFlagRaised"), [{"flag": "stake_splitting", "count": 3}]); self.bet(unit=95_000, now=T0 + 4 * H); self.assertEqual(len(self.of("BetFlagRaised")), 1)
        s = self.shop()
        for n in range(3): self.bet(m=s, unit=89_999, now=T0)
        self.assertEqual(self.of("BetFlagRaised", s), [])

    def test_bet_13_the_same_ticket_scanned_all_day(self):
        """A pending ticket scanned three times is one Please check, not three; many payouts at 80% of the shop's limit are another."""
        c = self.bet()["ticket"]; [self.k.check(self.m, "c1", c, T0 + n) for n in range(6)]; self.assertEqual([x["flag"] for x in self.of("BetFlagRaised")], ["repeat_scans"]); self.k.bring_cash(self.m, "c1", "ann", 900_000, None, T0)
        for n in range(3): self.k.pay(self.m, "c1", "ann", self.won(160_000, now=T0 + n), ("mia", "manager"), T0 + n)
        self.assertEqual([x["flag"] for x in self.of("BetFlagRaised")], ["repeat_scans", "many_big_payouts"])

    def test_bet_14_the_operator_s_statement_does_not_match(self):
        """The shop took 100 × 10.00 and paid 300.00. The operator says 990.00, 300.00 and 5% commission (49.50): net 640.50 owed. The 10.00 missing is said, and the books are posted once."""
        t = [self.bet()["ticket"] for _ in range(100)]
        for c in t[:10]: self.op.settle(c, "won"); self.k.pay(self.m, "c1", "ann", c, now=T0)
        x = [self.k.statement(self.m, self.oid, T0, T0 + D, 99_000, 30_000, 4950, "W1", T0 + D) for _ in range(2)][0]; self.assertEqual((x["net"], x["differences"], len(self.k.statements)), (64_050, {"stakes": -1000}, 1))
        L = [tuple(l) for e in self.p.c.store.since(self.m) if e["type"] == "journal.posted" for l in e["payload"]["lines"]]; self.assertEqual(L, [("1000", 69_000, 0), ("4100", 0, 4950), ("2000", 0, 64_050)])
        y = self.k.statement(self.m, self.oid, T0 + D, T0 + 2 * D, 0, 90_000, 0, "W2", T0 + 2 * D); self.assertEqual(y["net"], -90_000)                             # a bad week for the operator: it owes the shop

    def test_bet_15_forty_shops_and_one_head_office(self):
        """Forty shops take 5 bets of 10.00 each: 2,000.00 in all. The head sees figures only; a Pro shop has no head office."""
        shops = [self.shop() for _ in range(40)]; [self.bet(m=m) for m in shops for _ in range(5)]; self.k.set_head(shops[0], shops); r = self.k.head_office(shops[0], T0, T0 + D, T0 + D); self.assertEqual((len(r), sum(x["stakes"] for x in r.values())), (40, 200_000))
        self.assertNotIn("SAMPLE", json.dumps(r)); self.p.billing.set_plan(shops[1], "lynkbet", "pro")
        with self.assertRaises(PermissionError): self.k.set_head(shops[1], shops)

    def test_bet_16_the_regulator_at_the_door(self):
        """An inspector gets a read-only look for two hours: licence, age and figures. The regulator's list has every bet and nobody's name."""
        self.bet(customer="cust-9"); code = self.k.let_inspector_in(self.m, "owner", 2, T0); v = self.k.inspect(code, T0, T0 + D, T0 + H); self.assertEqual((v["licences"], v["age"], v["figures"]["stakes"]), (["LIC-SAMPLE-1"], 18, 1000))
        for bad in (lambda: self.k.inspect(code, T0, T0 + D, T0 + 2 * H), lambda: self.k.inspect("guess", T0, T0 + D, T0), lambda: self.k.let_inspector_in(self.m, "cashier", 2), lambda: self.k.let_inspector_in(self.m, "owner", 25)): self.assertRaises(PermissionError, bad)
        rows = self.k.export(self.m, T0, T0 + D); self.assertEqual((len(rows), rows[0]["stake"]), (1, 1000)); self.assertNotIn("cust-9", json.dumps(rows))

    def test_bet_17_a_ticket_kept_on_the_phone(self):
        """Grace keeps her ticket in her account and asks for the result: told once, only won or lost. Ben did not ask and is not told."""
        a, b = self.bet()["ticket"], self.bet()["ticket"]; self.k.keep_ticket("grace", a, True); self.k.keep_ticket("ben", b); self.assertEqual(self.k.results(), []); self.op.settle(a, "won"); self.op.settle(b, "lost"); self.assertEqual([(x["person"], x["result"]) for x in self.k.results()], [("grace", "won")]); self.assertEqual(self.k.results(), [])
        self.assertEqual([(x["result"], x["payable"]) for x in self.k.mine("grace")], [("won", 3000)]); self.k.pay(self.m, "c1", "ann", a, now=T0); self.assertEqual(self.k.mine("grace")[0]["result"], "paid"); self.assertRaises(ValueError, self.k.keep_ticket, "eve", "SAMPLE99999999")

    def test_bet_18_picks_prepared_at_home(self):
        """A booking code holds picks for seven days: no stake, no odds, no name, and it opens in small letters with spaces too."""
        code = self.k.booking_code([pick(2000, n) for n in range(3)], T0); self.assertEqual([p["game"] for p in self.k.open_code(f"{code[:4]} {code[4:]}".lower(), T0 + 7 * D - 1)], ["g0", "g1", "g2"]); self.assertIsNone(self.k.open_code(code, T0 + 7 * D)); self.assertNotIn("odds", json.dumps(self.k.open_code(code, T0))); self.assertEqual((self.op.calls, len(self.k.bets)), (0, 0))
        self.assertRaises(ValueError, self.k.booking_code, [pick(2000, n) for n in range(41)])

    def test_bet_19_the_operator_closes_the_shop(self):
        """Paused on Friday evening: no new bets, but Thursday's winners are still paid. On Free one operator and one counter, not two."""
        c = self.won(3000); self.k.shop_status(self.m, self.oid, "paused", now=T0); self.assertRaises(ValueError, self.bet); self.assertEqual(self.k.pay(self.m, "c1", "ann", c, now=T0)["paid"], 3000); s = self.shop("free"); self.assertRaises(PermissionError, self.k.open_till, s, "c2", "ben", 0)
        o2 = str(uuid.uuid4()); self.k.add_operator(o2, "Other", "L2", SandboxBettingOperator(), ("RW",), TERMS); self.assertRaises(PermissionError, self.k.shop_status, s, o2, "approved", 1)

    def test_bet_20_nothing_private_in_a_month_of_events(self):
        """Bets, refusals, payouts, cancellations, a referral and a dispute: no customer reference, no staff name and no booking code in any event."""
        code = self.k.booking_code([pick(2000)], T0)
        for n in range(60):
            r = self.bet(customer=f"cust-{n}", now=T0 + n * H)
            if n % 3 == 0: self.op.settle(r["ticket"], "won"); self.k.pay(self.m, "c1", "ann", r["ticket"], now=T0 + n * H)
            if n % 7 == 1: self.k.cancel(self.m, "c1", "ann", r["ticket"], ("mia", "manager"), T0 + n * H)
        i = self.k.dispute(self.m, r["ticket"], T0); self.assertEqual([self.k.dispute_answer(i, x) for x in ("upheld", "refused")], ["upheld", "upheld"])
        log = json.dumps(self.p.c.store.since(self.m)); self.assertIn("BetPaidOut", log)
        for secret in ("cust-", '"ann"', '"mia"', code): self.assertFalse(secret in log, secret)


if __name__ == "__main__": unittest.main()
