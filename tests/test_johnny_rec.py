"""Johnny's REC-01 to REC-20 (section 14, beat the leader for LynkRecover): twenty difficult days with payments that did not go through, on
LynkRecover's own engine, used on its own. Johnny works at Microsoft; shops, customers and figures are invented samples in cents. Every
expected figure is worked by hand beside it (TST-001)."""
import json, os, unittest, uuid
from datetime import datetime, timezone

from core import recovery as V

at = lambda y, m, d, h=12, i=0: datetime(y, m, d, h, i, tzinfo=timezone.utc).timestamp()
say = lambda t: datetime.fromtimestamp(t, timezone.utc).strftime("%m-%d %H")
T0, DAY, HOUR = at(2027, 3, 1), 86400, 3600                                                    # a Monday, noon
BASE = {"window_days": 21, "grace_days": 7, "at_end": "pause", "messages_on_days": [0, 3, 7, 14]}


class Rec(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.r = self.p.recovery; self.m = self.shop()
    def shop(self): m = str(uuid.uuid4()); self.p.business.create(m, "Contoso Cloud", "shop", "XX", "USD", now=T0); return m
    def way(self, who="ann", way="visa", **k): return self.r.agree(self.m, who, way, k.pop("provider", "alpha"), **k)
    def fail(self, reason="insufficient_funds", who="ann", ref="inv-1", amount=4900, way="visa", t=T0, **k): return self.r.failed(self.m, who, ref, amount, "USD", reason, way, k.pop("provider", "alpha"), now=t, **k)
    def due(self, t): return self.r.due(self.m, now=t)
    def case(self, i): return self.r.cases[i]
    def ask(self, i, t, ok, reason=None): q = next(x for x in self.due(t) if x["case"] == i); return self.r.answer(q["id"], ok, reason, now=t)

    def test_rec_01_no_money_on_monday_paid_a_week_later(self):
        """Failed 1 March at noon. Tries on day 3 (4 March), 5 more (9 March): the second goes through. One case, two requests, won after 7 whole days."""
        self.way(); i = self.fail(last_ok=at(2027, 2, 1, 9)); self.assertEqual(self.fail(), i); self.assertEqual(self.due(at(2027, 3, 4, 8)), [])
        self.assertEqual(say(self.case(i)["next_at"]), "03-04 09"); self.assertEqual(self.ask(i, at(2027, 3, 4, 9), False, "insufficient_funds"), "failed"); self.assertEqual(say(self.case(i)["next_at"]), "03-09 09")
        self.assertEqual(self.ask(i, at(2027, 3, 9, 9), True), "confirmed"); c = self.case(i); self.assertEqual((c["state"], c["won_by"], c["days"]), ("won", "try_again", 7))    # 1 March noon to 9 March 09:00 is 7 whole days

    def test_rec_02_a_closed_card_goes_to_the_way_she_agreed_to_next(self):
        """Her card is closed. She agreed to mobile money as her second way: it is asked at once, the card never again."""
        self.way(); self.way(way="momo", kind="wallet", provider="beta"); i = self.fail("way_closed"); q = self.due(T0); self.assertEqual([(x["way"], x["provider"]) for x in q], [("momo", "beta")])
        self.r.answer(q[0]["id"], True, now=T0 + 60); self.assertEqual((self.case(i)["won_by"], self.case(i)["won_way"]), ("other_way", "momo")); self.assertEqual(self.due(T0 + 40 * DAY), [])

    def test_rec_03_nothing_beyond_her_cap_and_nothing_after_she_ends_it(self):
        """Her cap is 50.00. 49.00 may be asked, 51.00 never. She ends the instruction on day 2: the try of day 3 is not made."""
        self.way(cap=5000); a, b = self.fail(ref="a", amount=4900), self.fail(ref="b", amount=5100); self.assertEqual((self.case(a)["state"], self.case(b)["state"]), ("trying", "waiting_customer"))
        self.r.take_back(self.m, "ann", "visa", now=T0 + 2 * DAY); self.assertEqual(self.due(T0 + 4 * DAY), []); self.assertEqual(self.case(a)["state"], "waiting_customer")

    def test_rec_04_she_pays_by_link_while_the_card_is_being_asked(self):
        """The try is on its way when she pays with the link. The card's late yes is money owed back, never a second payment."""
        self.way(); i = self.fail(); q = self.due(T0 + 4 * DAY)[0]; self.assertTrue(self.r.paid_elsewhere(self.m, "inv-1", now=T0 + 4 * DAY + 30)); self.assertEqual(self.case(i)["won_by"], "customer")
        self.assertEqual(self.r.answer(q["id"], True, now=T0 + 4 * DAY + 60), "refund_due"); self.assertEqual(self.r.answer(q["id"], True), "refund_due"); self.assertFalse(self.r.paid_elsewhere(self.m, "inv-1"))

    def test_rec_05_the_network_is_down_for_a_night(self):
        """A fault of the network waits 1, 6, then 24 hours and never counts as a try of hers. The count stays 1 (the first), so three real tries are left."""
        self.way(); i = self.fail("network"); want = [T0 + HOUR, T0 + 7 * HOUR, T0 + 31 * HOUR]
        for t in want: self.assertEqual(self.case(i)["next_at"], t); self.ask(i, t, False, "network")
        self.assertEqual(self.case(i)["tries"]["visa"], 1); self.assertEqual(self.ask(i, T0 + 55 * HOUR, True), "confirmed")

    def test_rec_06_the_provider_falls_over_and_two_hundred_tries_wait(self):
        """Five of six answers in the hour are the provider's own fault: 8,333 of 10,000, over 8,000. Every due try waits an hour, the owner hears once, nobody's tries are used up."""
        for k in range(200): self.way(f"c{k}"); self.fail(who=f"c{k}", ref=f"r{k}")
        t = at(2027, 3, 4); self.r.tries["alpha"] = [(t - 600 + k, "network" if k else None) for k in range(6)]; self.assertEqual(self.due(t), []); self.assertEqual({c["state"] for c in self.r.cases.values()}, {"held"}); self.assertEqual(len(self.r.faults), 1)
        self.assertEqual(len(self.due(t + HOUR + 1)), 200); self.assertEqual({c["tries"]["visa"] for c in self.r.cases.values()}, {1})

    def test_rec_07_two_policies_for_small_and_large(self):
        """From 1,000.00 up: 45 days and the amount stays owed. 999.99 follows the small policy and is paused after 10 days."""
        big, small = {**BASE, "window_days": 45, "grace_days": 30, "at_end": "keep_and_owe", "least": 100_000}, {**BASE, "window_days": 10, "messages_on_days": [0, 5]}; self.r.set_policy(self.m, "owner", [small, big]); self.way(); self.way("bob")
        a, b = self.fail(ref="a", amount=100_000), self.fail(ref="b", who="bob", amount=99_999); t = T0 + 11 * DAY; self.assertTrue(any(x["message"] == "payment_ended" and x["case"] == b for x in self.r.tick(self.m, now=t)))
        self.assertEqual((self.case(a)["state"], self.case(b)["state"], self.case(b)["end"]), ("trying", "lost", "pause")); self.assertTrue(self.r.service_on(a, now=t)); self.assertFalse(self.r.service_on(b, now=t))
        with self.assertRaises(PermissionError): self.r.set_policy(self.m, "cashier", [])
        for bad in ({**BASE, "window_days": 61}, {**BASE, "grace_days": 22}, {**BASE, "messages_on_days": [0, 1]}, {**BASE, "at_end": "shame"}):
            with self.assertRaises(ValueError): self.r.set_policy(self.m, "owner", [bad])

    def test_rec_08_the_best_hour_comes_from_the_shops_own_answers(self):
        """At 08 h 9 of 10 went through, at 15 h 4 of 10: together 13 of 20, 6,500 of 10,000. 08 h has 9,000, clearly better, so the next try is at 08. With 19 answers there is no history yet and the hour of her last payment, 14, stays."""
        h = [(at(2027, 2, d, 8), d != 3) for d in range(1, 11)] + [(at(2027, 2, d, 15), d <= 4) for d in range(1, 11)]; self.assertEqual(V.best_hour(h, 0, at(2027, 2, 1, 14)), 8); self.assertEqual(V.best_hour(h[:19], 0, at(2027, 2, 1, 14)), 14)
        self.assertEqual(V.best_hour([(at(2027, 2, d, 3), True) for d in range(1, 21)], 0, at(2027, 2, 1, 23)), 21)                                              # never at night, however well nights went

    def test_rec_09_the_day_wages_come(self):
        """After an empty account, tries on the 25th went through 9 of 10 times, other days 2 of 10. Failed on 18 March: the plain day is the 21st; the 25th is within the week, so she is asked then. Failed on 1 March, the 25th is too far: the 4th stays."""
        h = [(at(2026, m, 25), m != 3) for m in range(1, 11)] + [(at(2026, m, 10), m <= 2) for m in range(1, 11)]; self.assertEqual(V.best_days(h), [25])
        go = lambda t: say(V.next_try("insufficient_funds", 1, t, t, 21, 9, [25])); self.assertEqual(go(at(2027, 3, 18)), "03-25 09"); self.assertEqual(go(T0), "03-04 09")

    def test_rec_10_never_more_than_eight_tries_in_thirty_days(self):
        """Two subscriptions on one card: seven tries were used by the first. The second case's first failure is the eighth, so the card is not asked again until the oldest is thirty days old."""
        self.way(); self.r.asked[(self.m, "ann", "visa")] = [T0 - k * HOUR for k in range(1, 8)]; i = self.fail(ref="second"); self.assertEqual(self.case(i)["state"], "waiting_customer"); self.assertTrue(V.way_open(self.r.ways[(self.m, "ann")][0], 100, T0 + 30 * DAY, self.r.asked[(self.m, "ann", "visa")]))

    def test_rec_11_the_bank_sends_a_new_card(self):
        """The card had ended. On day 4 the provider reports the renewed card: it is tried at once and goes through, and counts as brought back by the new card."""
        self.way(ends=T0 - DAY); i = self.fail("expired"); self.assertEqual(self.case(i)["state"], "waiting_customer"); self.r.way_updated(self.m, "ann", "visa", ends=T0 + 900 * DAY, now=T0 + 4 * DAY)
        self.assertEqual(self.ask(i, T0 + 4 * DAY, True), "confirmed"); self.assertEqual((self.case(i)["won_by"], self.case(i)["days"]), ("new_way", 4))

    def test_rec_12_a_safety_stop_and_a_dispute_are_never_asked_again(self):
        """A payment stopped for safety and one she disputed: no try, no second way, no message."""
        self.way(); self.way(way="momo"); a, b = self.fail("stopped_for_safety", ref="a"), self.fail("disputed", ref="b"); self.assertEqual({self.case(x)["state"] for x in (a, b)}, {"stopped"}); self.assertEqual(self.due(T0 + 9 * DAY), []); self.assertEqual(self.r.tick(self.m, now=T0 + 9 * DAY), [])

    def test_rec_13_four_messages_at_most_and_none_once_paid(self):
        """Messages on days 0, 3, 7 and 14. The round did not run from day 1 to day 8: on day 8 one message goes, not two. Paid on day 9: day 14 is silent."""
        self.way(); i = self.fail("way_closed"); n = lambda d: len(self.r.tick(self.m, now=T0 + d * DAY + 60)); self.assertEqual([n(0), n(0), n(1), n(8), n(8)], [1, 0, 0, 1, 0]); self.r.paid_elsewhere(self.m, "inv-1", now=T0 + 9 * DAY); self.assertEqual(n(14), 0)
        x = self.fail("way_closed", ref="two", t=T0 + 20 * DAY); said = self.r.tick(self.m, now=T0 + 20 * DAY)[0]; self.assertEqual((said["case"], said["needs_you"], said["then"]), (x, True, "pause"))

    def test_rec_14_she_pays_in_three_parts(self):
        """100.00 in three parts a fortnight apart: 33.34, 33.33, 33.33, together 100.00. The large try stops. Nobody else may choose for her."""
        self.way(); i = self.fail(amount=10_000)
        with self.assertRaises(PermissionError): self.r.choose(i, "bob", "parts", n=3, gap_days=14)
        c = self.r.choose(i, "ann", "parts", now=T0, n=3, gap_days=14); self.assertEqual([(x["day"], x["amount"]) for x in c["plan"]], [("2027-03-01", 3334), ("2027-03-15", 3333), ("2027-03-29", 3333)]); self.assertEqual(self.due(T0 + 9 * DAY), [])
        for bad in ({"n": 5, "gap_days": 14}, {"n": 2, "gap_days": 10}):
            with self.assertRaises(ValueError): self.r.choose(i, "ann", "parts", now=T0, **bad)

    def test_rec_15_ask_me_on_the_fifth_and_the_thirty_first(self):
        """She asks for the 5th: the try is on 5 March. The 31st is 30 days away, past the 21 days: refused. Moving a due day: 31 becomes 28 February, and 5 after 31 January becomes 5 February."""
        self.way(); i = self.fail(last_ok=at(2027, 2, 1, 9)); self.r.choose(i, "ann", "day", now=T0, day=5); self.assertEqual(say(self.case(i)["next_at"]), "03-05 09")
        with self.assertRaises(ValueError): self.r.choose(i, "ann", "day", now=T0, day=31)
        self.assertEqual((V.move_day("2027-02-10", 31), V.move_day("2027-01-31", 5), V.move_day("2027-12-31", 1)), ("2027-02-28", "2027-02-05", "2028-01-01"))

    def test_rec_15b_he_pauses_for_thirty_days(self):
        """A 30-day pause from 1 March ends 31 March (31 days in March). Quiet and no service meanwhile; the 7 days of grace and the 21 days to pay come after it: 7 + 30 = day 37, 21 + 30 = day 51. A second pause is refused, and so is one for an order."""
        self.way(); i = self.fail(); self.r.choose(i, "ann", "pause", now=T0, days=30); on = lambda d: self.r.service_on(i, now=T0 + d * DAY + 60)
        self.assertEqual((self.due(T0 + 29 * DAY), self.r.tick(self.m, now=T0 + 20 * DAY), [on(1), on(31), on(36), on(38)]), ([], [], [False, True, True, False])); self.assertEqual(self.case(i)["next_at"], T0 + 30 * DAY)
        for bad in (30, 45):
            with self.assertRaises(ValueError): self.r.choose(i, "ann", "pause", now=T0, days=bad)
        self.assertEqual([x["message"] for x in self.r.tick(self.m, now=T0 + 50 * DAY)], ["payment_not_through"]); self.assertEqual([x["message"] for x in self.r.tick(self.m, now=T0 + 51 * DAY + 60)], ["payment_ended"])

    def test_rec_16_a_shop_nine_hours_ahead(self):
        """The shop's clock is nine hours ahead. Failed 1 March 20:00 UTC is 2 March there. The third day is 5 March, 09:00 there, 00:00 UTC."""
        self.r.set_policy(self.m, "owner", [BASE], offset=540); self.way(); i = self.fail(t=at(2027, 3, 1, 20), last_ok=at(2027, 2, 1, 0)); self.assertEqual(say(self.case(i)["next_at"]), "03-05 00")

    def test_rec_17_the_owner_reads_the_truth(self):
        """Six customers, 10.00 to 60.00. Won: 10, 20 and 30 (two by trying again, one by herself). Lost: 40 and 50. Open: 60. Rate 3 of 5: 6,000. Amount 60.00 of 150.00: 4,000. Failed 210.00. Four customers in another shop see no figures."""
        for k in range(6): self.way(f"c{k}"); self.fail(who=f"c{k}", ref=f"r{k}", amount=(k + 1) * 1000)
        ids = [self.r.by_ref[(self.m, f"r{k}")] for k in range(6)]; qs = {q["case"]: q["id"] for q in self.due(T0 + 4 * DAY)}; [self.r.answer(qs[ids[k]], True, now=T0 + 4 * DAY) for k in (0, 1)]; self.r.paid_elsewhere(self.m, "r2", now=T0 + 4 * DAY)
        for k in (3, 4): self.case(ids[k])["state"] = "lost"
        f = self.r.figures(self.m, "owner")["USD"]; self.assertEqual((f["failed"], f["failed_amount"], f["won"], f["won_amount"], f["open"], f["rate_bp"], f["amount_rate_bp"], f["by"]), (6, 21_000, 3, 6000, 1, 6000, 4000, {"customer": 1, "try_again": 2}))
        self.assertIsNone(V.figures([c for c in self.r.cases.values() if c["amount"] <= 4000])["USD"])
        with self.assertRaises(PermissionError): self.r.figures(self.m, "cashier")

    def test_rec_18_the_call_list_starts_with_the_largest(self):
        """Only what machines did not bring back: 500.00 and 20.00 wait for the customer, 90.00 has had three tries. The order is 500, 90, 20."""
        for who, a, why in (("a", 2000, "expired"), ("b", 50_000, "way_closed"), ("c", 9000, "declined"), ("d", 70_000, "limit")): self.way(who); self.fail(why, who=who, ref=who, amount=a)
        c = self.r.by_ref[(self.m, "c")]; [self.ask(c, self.case(c)["next_at"], False, "declined") for _ in range(2)]; self.assertEqual([x["amount"] for x in self.r.call_list(self.m, "support")][:3], [50_000, 9000, 2000])

    def test_rec_19_a_card_that_ends_soon_is_told_before_it_fails(self):
        """Ends in 29 days: told once. Ends in 31 days: not yet. An instruction she ended: never."""
        self.way(ends=T0 + 29 * DAY); self.way("bob", ends=T0 + 31 * DAY); self.way("cy", ends=T0 + 5 * DAY); self.r.take_back(self.m, "cy", "visa", now=T0)
        self.assertEqual([x["customer"] for x in self.r.ends_soon(self.m, now=T0)], ["ann"]); self.assertEqual(self.r.ends_soon(self.m, now=T0 + DAY), []); self.assertEqual([x["customer"] for x in self.r.ends_soon(self.m, now=T0 + 2 * DAY)], ["bob"])

    def test_rec_20_offline_payments_left_waiting_and_a_silent_log(self):
        """Two payments queued offline on Friday: one answered, one not. The owner hears about the second after 24 hours, once a day. The whole log holds no customer, card, reason or amount."""
        self.r.queued(self.m, "off-1", now=T0); self.r.queued(self.m, "off-2", now=T0); self.r.queue_answer(self.m, "off-1", True); self.assertEqual(self.r.queue_answer(self.m, "off-1", False), "confirmed")
        self.assertEqual([self.r.left_waiting(self.m, now=T0 + h * HOUR) for h in (23, 24, 30, 48)], [[], ["off-2"], [], ["off-2"]])
        self.way("ann-lee"); self.fail(who="ann-lee", amount=123_456); log = json.dumps(self.p.c.store.since(self.m)); self.assertIn("RecoveryMoved", log)
        for word in ("ann-lee", "visa", "123456", "insufficient", "alpha"): self.assertNotIn(word, log)

    def test_the_automations_ask_inside_the_agreement_and_tell_every_time(self):
        """LynkFlow runs them: the try of day 3 is asked once although the hour comes round twice, she hears on day 1 and day 4, and the end of her card is told once."""
        self.p.billing.set_plan(self.m, "lynkpos", "max"); self.way(ends=T0 + 20 * DAY); self.fail(); tick = lambda kind, t: self.p.flow.tick(kind, [self.m], now=t); kinds = lambda: sorted(x["kind"] for x in self.p.notifier.lines.values() if x["kind"] in ("payment_not_through", "way_ends_soon", "payment_ended"))
        tick("daily", T0 + DAY); self.assertEqual(kinds(), ["payment_not_through", "way_ends_soon"]); tick("hourly", at(2027, 3, 4, 11)); tick("hourly", at(2027, 3, 4, 13)); self.assertEqual(len(self.r.requests), 1)
        self.r.answer(next(iter(self.r.requests)), False, "insufficient_funds", now=at(2027, 3, 4, 14)); tick("daily", T0 + 4 * DAY); self.assertEqual(kinds(), ["payment_not_through"] * 2 + ["way_ends_soon"])


if __name__ == "__main__": unittest.main()
