"""LynkProperty in the cloud (section 9B): the two automations and the tenant's tracker, each on a real day."""
import json, os, unittest, uuid
os.environ["LYNK_MODE"] = "sandbox"

from services import tracking as TK

NOON = int(TK.epoch("2026-11-09T10:00:00Z"))
NIGHT = int(TK.epoch("2026-11-09T23:30:00Z"))


class PropertyInTheCloud(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.p.business.create(self.m, "House", "shop", "XX", "USD", now=NOON); self.s = self.p.property
        self.s.carer(self.m, "p1", "ann", way="push", lang="fr"); self.s.carer(self.m, "p1", "bob"); self.s.carer(self.m, "p2", "cy", way="sms")

    def of(self, t): return [e["payload"] for e in self.p.c.store.of(self.m, t)]

    def test_a_report_reaches_everyone_set_for_that_place_once(self):
        self.s.report(self.m, "j1", "p1", "plumbing", photos=2, now=NOON); self.s.report(self.m, "j1", "p1", "plumbing", photos=2, now=NOON + 5)
        self.assertEqual([(x["to"], x["channel"], x["lang"], x["photos"], x["held_until"]) for x in self.of("HomeRepairTold")], [("ann", "push", "fr", 2, None), ("bob", "bell", "en", 2, None)])

    def test_danger_is_never_held_for_the_night_and_the_rest_is(self):
        self.s.report(self.m, "j1", "p1", "gas", haste="normal", now=NIGHT); self.s.report(self.m, "j2", "p1", "plumbing", now=NIGHT)
        self.assertEqual([(x["job"], x["haste"], x["held_until"] is None) for x in self.of("HomeRepairTold") if x["to"] == "ann"], [("j1", "urgent", True), ("j2", "normal", False)])

    def test_nobody_set_for_a_place_is_said_and_not_passed_over(self):
        self.s.report(self.m, "j1", "p9", "other", now=NOON); self.assertEqual(self.of("HomeRepairTold"), [])
        self.assertEqual([a["ref"] for a in self.of("AlertSent") if a["kind"] == "home_repair_nobody_told"], ["j1"])

    def test_the_tenant_follows_it_and_never_sees_who_or_what_it_costs(self):
        self.s.report(self.m, "j1", "p1", "plumbing", now=NOON)
        for st in ("given", "time_agreed", "done", "given", "done", "closed"): self.assertTrue(self.s.move(self.m, "j1", st))
        self.assertFalse(self.s.move(self.m, "j1", "given"), "closed is the end")
        self.assertEqual(self.p.tracking.view("home_repair", TK.own_ref(self.m, "home_repair", "j1"), "person")["step"], "completed")
        self.s.report("another", "j1", "p1", "plumbing", now=NOON)      # another business has a j1 too: it has its own tracker
        self.assertEqual(self.p.tracking.view("home_repair", TK.own_ref("another", "home_repair", "j1"), "person")["step"], "received")
        with self.assertRaises(ValueError): self.s.move(self.m, "unknown", "given")

    def test_rent_is_announced_once_and_never_after_it_is_paid(self):
        b = lambda lease, due, open_=True: self.s.bill(self.m, lease, "tom", due, open_, way="email")
        b("l1", "2026-11-12"); b("l2", "2026-11-13"); b("l3", "2026-11-12"); b("l3", "2026-11-12", False)
        # 9 November, 10:00: the 12th is within three days, the 13th is not; l3 is paid
        self.p.flow.tick("daily", [self.m], now=NOON); self.assertEqual([(x["lease"], x["channel"]) for x in self.of("RentDue")], [("l1", "email")])
        b("l1", "2026-11-12"); self.p.flow.tick("daily", [self.m], now=NOON + 86400); self.assertEqual([x["lease"] for x in self.of("RentDue")], ["l1", "l2"])
        self.p.flow.tick("daily", [self.m], now=NOON + 2 * 86400); self.assertEqual(len(self.of("RentDue")), 2)

    def test_rent_by_itself_is_told_three_days_before_and_asked_for_once(self):
        got = []; self.s.provider = lambda ref, key: got.append((ref, key)); tick = lambda days: self.p.flow.tick("daily", [self.m], now=NOON + days * 86400)
        self.s.order(self.m, "l1", "tom", "mandate-7", way="push"); self.s.bill(self.m, "l1", "tom", "2026-11-12", True)
        tick(0); self.assertEqual([(x["says"], x["channel"]) for x in self.of("RentStandingTold")], [("soon", "push")]); self.assertEqual(self.of("RentDue"), [], "one message, not two")
        tick(1); tick(2); self.assertEqual(got, []); tick(3); tick(4); self.assertEqual(got, [("mandate-7", f"rent:{self.m}:l1:tom:2026-11-12")]); self.assertEqual(len(self.of("RentStandingAsked")), 1)

    def test_above_the_most_left_out_ended_or_paid_nothing_is_asked_for(self):
        got = []; self.s.provider = lambda ref, key: got.append(key); tick = lambda days: self.p.flow.tick("daily", [self.m], now=NOON + days * 86400)
        for l in ("over", "out", "ended", "paid"): self.s.order(self.m, l, "tom", "r"); self.s.bill(self.m, l, "tom", "2026-11-12", True)
        self.s.day_says(self.m, "over", "tom", "2026-11-12", "over"); tick(0); self.assertEqual({x["lease"]: x["says"] for x in self.of("RentStandingTold")}, {"over": "held", "out": "soon", "ended": "soon", "paid": "soon"})
        self.s.day_says(self.m, "out", "tom", "2026-11-12", "left_out"); self.s.order(self.m, "ended", "tom", "r", on=False); self.s.bill(self.m, "paid", "tom", "2026-11-12", False); tick(3); tick(4); self.assertEqual(got, [])

    def test_an_instruction_given_late_still_has_its_days(self):
        got = []; self.s.provider = lambda ref, key: got.append(key); tick = lambda days: self.p.flow.tick("daily", [self.m], now=NOON + days * 86400)
        self.s.order(self.m, "l1", "tom", "r"); self.s.bill(self.m, "l1", "tom", "2026-11-09", True); tick(0); tick(2); self.assertEqual(got, []); tick(3); self.assertEqual(len(got), 1)
        self.s.provider = None; self.s.bill(self.m, "l1", "tom", "2026-11-13", True); tick(4); tick(8); self.assertEqual(len(self.of("RentStandingAsked")), 1, "no provider: nothing is asked for")

    def test_no_event_carries_an_amount_a_word_or_an_address(self):
        self.s.report(self.m, "j1", "p1", "plumbing", now=NOON); self.s.bill(self.m, "l1", "tom", "2026-11-10", True); self.s.order(self.m, "l2", "tom", "r"); self.s.bill(self.m, "l2", "tom", "2026-11-10", True); self.p.flow.tick("daily", [self.m], now=NOON)
        for t in ("HomeRepairTold", "RentDue", "RentStandingTold", "home_repair.state"):
            for x in self.of(t): self.assertFalse(set(x) & {"amount", "name", "address", "words", "what", "phone", "email"}, json.dumps(x))


if __name__ == "__main__":
    unittest.main()
