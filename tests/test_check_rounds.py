"""LynkCheck's rounds that confirm everyone on a list (blueprint 117.18 rows 71 to 73 and 99; section 9)."""
import unittest

from core import checkrounds as Q
from tests.test_check_cases import Desk
from tests.test_check_codes import T0

DAY = 86400


class Rounds(Desk):
    def setUp(self):
        super().setUp(); self.p.billing.set_plan(self.m, "lynkcheck", "max"); self.q = self.p.check_rounds; self.k.confirm_rule("RW", "vouched", True, "article 9", "Lawyer Uwase", now=T0)
        self.r = self.start(); self.code = lambda n, r=None: Q.code(self.q.rounds[r or self.r]["key"], n)

    def start(self, areas=(("North", 20), ("South", 10)), ways=("phone", "agent", "home", "vouched"), share=0, role="owner", days=30, keep="africa"):
        return self.q.start(self.m, role, "Ada", "Pension", "RW", sum(c for _, c in areas), [list(a) for a in areas], list(ways), days, keep, share, T0)

    def agent(self, name="Post office", **k): return self.q.add_agent(self.m, "owner", "Ada", self.r, name, **k)
    def voucher(self, i, own=None, **k):
        self.k.good[(f"v{i}", "identity")] = {"check": "c", "at": T0, "until": T0 + 400 * DAY}; v = self.q.add_voucher(self.m, "owner", "Ada", f"Head {i}", "village_head", f"v{i}", self.r, own, now=T0, **k); self.q.trust(self.m, "manager", "Ben", v); return v

    def test_what_a_round_needs(self):
        for bad in (dict(areas=(("North", 0),)), dict(areas=(("N", 5), ("N", 5))), dict(ways=()), dict(ways=("email",)), dict(days=5), dict(share=20_000), dict(ways=("phone",), share=500)):
            with self.assertRaises(ValueError): self.start(**bad)
        with self.assertRaises(PermissionError): self.start(role="staff")
        self.assertEqual(self.q.rounds[self.r]["kept"], "region:africa")

    def test_a_phone_guesses_five_times_a_day(self):
        self.q.lines(self.m, "owner", self.r, [f"0788{i:06d}" for i in range(1, 31)]); wrong = "000000" if self.code(3) != "000000" else "111111"
        for _ in range(5): self.assertEqual(self.q.by_phone(self.r, "0788000003", 3, wrong, T0), "code")
        self.assertEqual(self.q.by_phone(self.r, "0788000003", 3, self.code(3), T0), "code"); self.assertEqual(self.q.by_phone(self.r, "0788000003", 3, self.code(3), T0 + DAY), "confirmed")
        self.assertEqual(self.q.by_phone(self.r, "0788 000 004", 5, self.code(5), T0), "in_person")                                      # not the phone on record: come in person, nothing is lost
        self.assertEqual(self.q.by_phone(self.r, "0788000099", 31, "123456", T0), "code"); self.assertNotIn("0788", str(self.q.rounds[self.r]["lines"]))

    def test_two_places_and_the_day_limit_go_to_a_person(self):
        a, b = self.agent(day_limit=2), self.agent("Town hall"); go = lambda who, n, at=T0: self.q.in_person(who, n, self.code(n), "passport", at)
        self.assertEqual([go(a, n) for n in (1, 2, 3)], ["confirmed", "confirmed", "held"]); self.assertEqual(go(a, 4, T0 + DAY), "confirmed"); self.assertEqual(go(a, 1), "confirmed"); self.assertEqual(go(b, 1), "held")
        self.assertEqual({x["number"]: x["why"] for x in self.q.held(self.m, "owner", self.r)}, {1: "two_places", 3: "over_limit"})
        with self.assertRaises(PermissionError): self.q.decide(self.m, "owner", "Post office", self.r, 3, "confirmed", "seen")
        self.q.decide(self.m, "reviewer", "Cleo", self.r, 3, "confirmed", "letter and passport seen")
        with self.assertRaises(ValueError): self.q.decide(self.m, "reviewer", "Cleo", self.r, 3, "not_confirmed", "again")
        self.assertEqual(self.q.stop(self.m, "owner", a, T0), 2)                                                                        # numbers 2 and 4; a person already answered for 3
        with self.assertRaises(PermissionError): go(a, 9)

    def test_vouching_has_its_limits(self):
        a, b, c = self.voucher(1, own=7), self.voucher(2, own=8), self.voucher(3, year_limit=1); say = lambda v, n: self.q.vouch(v, n, self.code(n), True, T0)
        with self.assertRaisesRegex(PermissionError, "yourself"): say(a, 7)
        self.assertEqual(say(a, 8), "one_more")
        with self.assertRaisesRegex(PermissionError, "each_other"): say(b, 7)
        with self.assertRaisesRegex(PermissionError, "twice"): say(a, 8)
        self.assertEqual(say(c, 8), "vouched")
        with self.assertRaisesRegex(PermissionError, "limit"): say(c, 9)
        with self.assertRaises(ValueError): self.q.vouch(a, 9, self.code(9), False, T0)
        self.q.stop(self.m, "owner", c, T0); self.assertEqual(self.q.held(self.m, "owner", self.r)[0]["why"], "voucher_stopped")

    def test_small_areas_point_at_nobody(self):
        r = self.start((("North", 20), ("South", 10), ("Island", 3))); f = self.q.figures(self.m, "owner", r); self.assertEqual((list(f["areas"]), f["hidden"]), (["North"], 2))

    def test_closing_refuses_nobody(self):
        with self.assertRaises(ValueError): self.q.close(self.m, self.r, T0 + DAY)
        self.assertEqual(self.q.due(T0 + 23 * DAY), [(self.m, self.r, 7, 30)]); self.assertEqual(self.q.close(self.m, self.r, T0 + 30 * DAY), {"confirmed": 0, "please_check": 0, "waiting": 30})
        self.q.decide(self.m, "owner", "Ada", self.r, 5, "not_confirmed", "died, family brought the paper"); self.assertEqual(self.q.figures(self.m, "owner", self.r)["not_confirmed"], 1)

    def test_the_owner_hears_before_the_end_and_it_closes_on_its_day(self):
        run = lambda day: self.p.flow.tick("daily", [self.m], T0 + day * DAY)
        told = lambda: [e for e in self.of("AlertSent") if e["kind"] == "check_confirm_round"]
        run(10); self.assertEqual(told(), []); run(23); run(23); self.assertEqual([(e["detail"]["days"], e["detail"]["open"]) for e in told()], [(7, 30)])
        run(30); run(31); self.assertEqual(len(told()), 2); self.assertTrue(self.q.rounds[self.r]["closed"]); self.assertEqual(len(self.of("ConfirmRoundClosed")), 1)

    def test_another_business_sees_nothing(self):
        with self.assertRaises(ValueError): self.q.figures("someone-else", "owner", self.r)


if __name__ == "__main__": unittest.main()
