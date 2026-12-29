"""LynkOmni's plan payments that failed (automation dunning) and unusual patterns at agent points (automation fraud-signal), build section 12.
Every figure is worked by hand beside it."""
import unittest, uuid

from core import agent_watch as W, plan_dues as R
from merchant.agent import SandboxPartner
from services.platform import Platform

DAY, H = 86400, 3600
P1 = str(uuid.uuid4())
T0 = 20_800 * DAY + 15 * H                                                    # a day at 15:00 UTC


def shop(plans=(("lynkpos", "plus"), ("lynkinv", "pro"))):
    p, m = Platform(), str(uuid.uuid4())
    for f, t in plans: p.billing.set_plan(m, f, t)
    return p, m


class PlanDuesRules(unittest.TestCase):
    def test_three_tries_over_ten_days_in_the_morning(self):
        # failed at 15:00 on day 0: day 3, 6 and 10 at 09:00
        self.assertEqual([(R.try_at(T0, n) - 20_800 * DAY) / H for n in (1, 2, 3)], [3 * 24 + 9, 6 * 24 + 9, 10 * 24 + 9])
        self.assertEqual(R.reason("do_not_honour_51"), "other"); self.assertEqual(R.reason("card_expired"), "card_expired")
        for bad in (0, -1, 1.5, True, "5"):
            with self.assertRaises(ValueError): R.whole(bad)

    def test_nothing_is_asked_while_the_provider_is_silent(self):
        d = {"asking": "x", "tries": 1, "failed_at": T0}; self.assertEqual(R.step(d, T0 + 90 * DAY), "wait")
        d["asking"] = None; self.assertEqual(R.step(d, T0 + 5 * DAY), "wait"); self.assertEqual(R.step(d, T0 + 6 * DAY), "ask")
        d["tries"] = 3; self.assertEqual(R.step(d, T0 + 10 * DAY), "free")


class PlanDuesInTheCloud(unittest.TestCase):
    def setUp(self): self.p, self.m = shop(); self.d, self.asked = self.p.plan_dues, self.p.plan_dues.door.asked
    def told(self): return self.p.flow.history(self.m)

    def test_three_failures_then_free_and_nothing_deleted(self):
        self.d.failed(self.m, "2026-12", 4_200, "USD", "insufficient_funds", T0)
        self.assertEqual([h["automation"] for h in self.told()], ["dunning"]); self.assertEqual(self.told()[0]["did"]["tries_left"], 3)
        self.assertIsNone(self.d.failed(self.m, "2026-12", 4_200, "USD", "insufficient_funds", T0 + 5))     # the same notice twice
        for n, day in ((1, 3), (2, 6), (3, 10)):
            at = T0 + day * DAY; self.assertEqual(self.d.tick(at - 7 * H), []); self.assertEqual(self.d.tick(at), [(self.m, "ask", n)]); self.assertEqual(self.d.tick(at + 1), [])
            self.assertEqual(self.d.answer(self.asked[-1][0], False, "declined", at + 60), "failed"); self.assertIsNone(self.d.answer(self.asked[-1][0], False, "declined", at + 61))
        self.assertEqual([a[2:] for a in self.asked], [(4_200, "USD")] * 3); self.assertEqual(len({a[0] for a in self.asked}), 3)   # never more than the bill, each with its own key
        self.assertEqual(self.p.billing.tier(self.m, "lynkpos"), "plus")
        self.assertEqual(self.d.tick(T0 + 10 * DAY + 2 * H), [(self.m, "free", 3)]); self.assertEqual((self.p.billing.tier(self.m, "lynkpos"), self.p.billing.tier(self.m, "lynkinv")), ("free", "free"))
        self.assertEqual(self.p.billing.bill(self.m)["total_minor"], 0); self.assertEqual(self.d.open, {}); self.assertIsNone(self.d.failed(self.m, "2026-12", 4_200, "USD", "x", T0 + 11 * DAY))

    def test_paid_on_the_second_try_keeps_the_plans(self):
        self.d.failed(self.m, "2026-12", 4_200, "USD", "card_expired", T0); self.d.tick(T0 + 3 * DAY); self.d.answer(self.asked[0][0], False, "card_expired", T0 + 3 * DAY); self.d.tick(T0 + 6 * DAY)
        self.assertEqual(self.d.answer(self.asked[1][0], True, now=T0 + 6 * DAY), "paid"); self.assertEqual(self.d.tick(T0 + 30 * DAY), []); self.assertEqual(self.p.billing.tier(self.m, "lynkinv"), "pro")

    def test_paid_another_way_while_a_try_is_on_its_way_goes_back_once(self):
        self.d.failed(self.m, "2026-12", 4_200, "USD", "other", T0); self.d.tick(T0 + 3 * DAY); self.assertTrue(self.d.paid_another_way(self.m, T0 + 3 * DAY)); ref = self.asked[0][0]
        self.d.answer(ref, True, now=T0 + 4 * DAY); self.d.answer(ref, True, now=T0 + 4 * DAY); self.assertEqual(len(self.p.c.store.of(self.m, "plan_dues.refund_due")), 1); self.assertFalse(self.d.paid_another_way(self.m))

    def test_two_months_are_one_bill_and_choosing_free_ends_it(self):
        self.d.failed(self.m, "2026-11", 4_200, "USD", "other", T0); self.d.failed(self.m, "2026-12", 1_800, "USD", "other", T0 + DAY); self.d.tick(T0 + 3 * DAY); self.assertEqual(self.asked[0][2], 6_000)      # 42.00 and 18.00
        self.assertTrue(self.d.chose_free(self.m, T0 + 3 * DAY)); self.assertEqual(self.p.billing.tier(self.m, "lynkpos"), "free")


def row(service="cash_withdrawal", amount=1_000, state="confirmed", customer="", at=0): return {"service": service, "amount": amount, "state": state, "customer": customer, "at": at}


class AgentSigns(unittest.TestCase):
    LIMIT = {"cash_withdrawal": 200_000, "cash_deposit": 200_000}
    def test_each_sign_at_its_line_and_not_under_it(self):
        near = [row(amount=180_000) for _ in range(5)]                          # 180,000 is nine tenths of 200,000
        self.assertEqual(W.signs(near, [], self.LIMIT), [("just_under_limit", 5)]); self.assertEqual(W.signs(near[:4] + [row(amount=179_999)], [], self.LIMIT), [])
        day = [row(amount=5_000) for _ in range(10)]                            # 50,000 today; the middle of ten past days is 10,000: five times
        self.assertEqual(W.signs(day, [10_000] * 10, self.LIMIT), [("far_above_usual", 5)]); self.assertEqual(W.signs(day, [10_000] * 9, self.LIMIT), []); self.assertEqual(W.signs(day, [10_001] * 10, self.LIMIT), [])
        self.assertEqual(W.signs([row(customer="a") for _ in range(6)], [], self.LIMIT), [("same_customer", 6)]); self.assertEqual(W.signs([row(customer=c) for c in "aaaaabb"], [], self.LIMIT), [])
        self.assertEqual(W.signs([row(state="failed")] * 5 + [row()] * 5, [], self.LIMIT), [("many_failed", 5)]); self.assertEqual(W.signs([row(state="failed")] * 4 + [row()] * 6, [], self.LIMIT), [])
        pairs = [x for n in range(5) for x in (row("cash_deposit", 7_000 + n, at=n * 1000), row(amount=7_000 + n, at=n * 1000 + 600))]
        self.assertEqual(W.signs(pairs, [], self.LIMIT), [("fast_in_and_out", 5)]); late = [dict(r, at=r["at"] + (1 if r["service"] == "cash_withdrawal" and r["amount"] == 7_000 else 0)) for r in pairs]; self.assertEqual(W.signs(late, [], self.LIMIT), [])

    def test_the_partner_is_told_once_and_nothing_is_blocked_or_named(self):
        p, m = shop((("lynkpos", "max"),)); gw = SandboxPartner(P1, float_minor=9_000_000); p.agent.add_partner(P1, gw); p.agent.approve_agent(m, P1); now = T0
        def ask(n, who="ref-secret-1"):
            from contract.tools.validate_contract import uuid7
            rid = uuid7(); return p.agent.handle_request(m, {"event_id": uuid7(), "payload": {"request_id": rid, "partner_id": P1, "service": "cash_withdrawal", "amount": 1_000, "fee": 0, "currency": "RWF", "customer_reference": who}}, now=now + n)
        for n in range(6): self.assertEqual(ask(n), "confirmed")
        p.flow.tick("hourly", [m], now + 100); p.flow.tick("hourly", [m], now + 4000)
        self.assertEqual([x[2:] for x in gw.patterns], [("same_customer", 6)]); self.assertEqual(ask(9), "confirmed")
        kept = str([e["payload"] for e in p.c.store.of(m, "UnusualAgentPattern")]) + str(p.agent.db.execute("select * from ag_who").fetchall()); self.assertNotIn("ref-secret", kept)


if __name__ == "__main__":
    unittest.main()
