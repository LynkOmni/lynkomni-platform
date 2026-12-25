"""The three tracking automations of build section 7 (TRACKING UPDATE, blueprint 72.4): the delay notice to the person waiting,
a reached step drafting the next thing, and closing the loop when an item ends."""
import json
import os
import unittest
import uuid

from core import track_automations as R
from contract.tools.validate_contract import uuid7
from tests.deliverer_ok import ready
from services import tracking as T

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T0 = T.epoch("2026-11-09T10:00:00Z")


class Rules(unittest.TestCase):
    def test_every_start_names_a_real_kind_step_and_thing(self):
        with open(os.path.join(ROOT, "catalog", "tracking.v1.json"), encoding="utf-8") as f:
            kinds = {k["id"]: {s["id"]: s for s in k["steps"]} for k in json.load(f)["kinds"]}
        for s in R.RULES["next"]["starts"]:
            self.assertIn(s["step"], kinds[s["kind"]], s); self.assertIn(s["next"], R.RULES["next"]["things"], s)
        for k in R.RULES["loop"]["ask_review"] + R.RULES["loop"]["evidence_kinds"]: self.assertIn(k, kinds)
        with open(os.path.join(ROOT, "catalog", "files.v1.json"), encoding="utf-8") as f:
            files = json.load(f)
        self.assertIn(R.RULES["loop"]["evidence"]["record_kind"], files["record_kinds"]); self.assertIn(R.RULES["loop"]["evidence"]["kind"], files["kinds"])

    def test_a_delay_is_told_once_per_change_and_never_as_a_flood(self):
        eta = T0 + 600
        self.assertIsNone(R.delay_reason(eta, T0, False, []))                                   # still on time
        self.assertIsNone(R.delay_reason(None, T0 + 9999, False, []))                           # no estimate: nothing to be late against
        self.assertEqual(R.delay_reason(eta, eta + 1, False, []), "past_promise")
        self.assertIsNone(R.delay_reason(eta, eta + 1, True, []))                               # it ended
        told = [{"at": eta + 1, "eta": eta, "reason": "past_promise"}]
        self.assertIsNone(R.delay_reason(eta, eta + 7200, False, told))                         # the same delay is never told twice
        self.assertIsNone(R.delay_reason(eta + 900, eta + 60, False, told))                     # a new time, but too soon after the last notice
        self.assertEqual(R.delay_reason(eta + 900, eta + 1 + 30 * 60, False, told), "later_time")
        later = told + [{"at": eta + 1801, "eta": eta + 7200, "reason": "later_time"}]
        self.assertIsNone(R.delay_reason(eta + 5400, eta + 3700, False, later))                 # an earlier time is good news, not a delay
        self.assertEqual(R.delay_reason(eta + 7200, eta + 7201, False, later), "past_promise")  # the new time passed too: told once more
        three = [{"at": T0 + i * 3600, "eta": eta + i * 900, "reason": "later_time"} for i in range(3)]
        self.assertIsNone(R.delay_reason(eta + 9000, T0 + 99999, False, three))                 # at most three notices for one item

    def test_the_next_thing_follows_the_step(self):
        self.assertIsNone(R.next_thing("payment", "confirmed"))                                 # a counter sale drafts nothing
        self.assertEqual(R.next_thing("payment", "confirmed", has_order=True), "start_picking")
        self.assertEqual(R.next_thing("order", "ready", has_delivery=True), "ask_rider")
        self.assertEqual(R.next_thing("order", "ready"), "tell_collect")
        self.assertEqual(R.next_thing("delivery", "delivered"), "ask_rating")
        self.assertEqual(R.next_thing("signature_request", "signed"), "update_record")
        self.assertIsNone(R.next_thing("delivery", "failed")); self.assertIsNone(R.next_thing("order", "placed"))

    def test_figures_are_worked_by_hand(self):
        # requested 10:00, assigned 10:10 (10 of 15 minutes), on the way 10:25 (15 of 20), delivered 11:40 (75 of 60: late)
        reached = [("requested", T0), ("assigned", T0 + 600), ("on_the_way", T0 + 1500), ("delivered", T0 + 6000)]
        promise = {"requested": 15, "assigned": 20, "on_the_way": 60}
        self.assertEqual(R.loop_figures(reached, promise, T0 + 6000), {"minutes": 100, "steps": 4, "on_time": False})
        quick = [("requested", T0), ("assigned", T0 + 600), ("on_the_way", T0 + 1500), ("delivered", T0 + 5100)]   # 60 of 60: on time
        self.assertEqual(R.loop_figures(quick, promise, T0 + 5100), {"minutes": 85, "steps": 4, "on_time": True})
        self.assertEqual(R.loop_figures([], promise, T0), {"minutes": 0, "steps": 0, "on_time": True})
        self.assertTrue(R.asks_review("delivery", "confirmed", True))
        self.assertFalse(R.asks_review("delivery", "failed", True)); self.assertFalse(R.asks_review("delivery", "confirmed", False)); self.assertFalse(R.asks_review("payment", "confirmed", True))

    def test_the_evidence_text_holds_steps_and_times_only(self):
        text = R.evidence_text("delivery", "LODLV-1", [("requested", T0), ("delivered", T0 + 3600)], "delivered", {"minutes": 60, "steps": 2, "on_time": True})
        self.assertIn("requested\t2026-11-09T10:00:00Z", text); self.assertIn("minutes: 60", text); self.assertIn("on_time: yes", text)


class OnThePlatform(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4())
        self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0)

    def deliver(self, eta_s=600):
        from merchant.delivery import SandboxDeliveryPartner
        a = str(uuid.uuid4()); self.p.deliveries.add_partner(a, SandboxDeliveryPartner(a, eta_s=eta_s)); ready(self.p, a, T0)
        d, o = uuid7(), uuid7()
        self.code = self.p.deliveries.handle_request(self.m, {"event_id": uuid7(), "type": "DeliveryRequested", "payload": {"delivery_id": d, "order_id": o, "partner_id": a, "own_rider": False, "price": 1500, "currency": "USD"}}, now=T0)["code"]
        return d, o

    def of(self, type_): return [e["payload"] for e in self.p.c.store.of(self.m, type_)]

    def test_every_section_7_tracking_automation_has_its_code(self):
        from services.flow import REGISTER
        for aid in ("tracking-delay-notice", "tracking-step-starts-next", "tracking-close-the-loop"):
            self.assertIn(aid, self.p.flow.handlers); self.assertTrue(REGISTER[aid]["implemented_by"].startswith("services/track_automations.py"), aid)

    def test_the_person_waiting_is_told_of_a_delay_once_and_only_if_they_chose_a_way(self):
        d, _ = self.deliver(eta_s=600)
        ta = self.p.track_automations
        self.assertEqual(ta.watch(self.m, T0 + 3600), [])                                       # late, but nobody chose to hear
        self.p.tracking.subscribe(self.m, "delivery", d, "sms", "fr", now=T0 + 3600)
        self.assertEqual(ta.watch(self.m, T0 + 300), [])                                        # on time
        ran = ta.watch(self.m, T0 + 3700)
        self.assertEqual(len(ran), 1)
        told = self.of("TrackingDelayTold")
        self.assertEqual([(x["kind"], x["record"], x["reason"], x["channel"], x["lang"]) for x in told], [("delivery", d, "past_promise", "sms", "fr")])
        self.assertIsNone(told[0]["held_until"])                                                # midday in the sample country
        self.assertEqual(ta.watch(self.m, T0 + 3760), []); self.assertEqual(ta.watch(self.m, T0 + 9000), [])   # the same delay is never told twice
        self.assertEqual(len(self.of("TrackingDelayTold")), 1)
        self.p.deliveries.partner_step(self.m, d, "picked_up", T0 + 9100)                       # a step reached changes nothing about the delay
        self.assertEqual(len(self.of("TrackingDelayTold")), 1)
        for x in told: self.assertEqual(set(x) - {"kind", "record", "step", "reason", "new_time", "channel", "lang", "held_until", "by_automation"}, set())

    def test_a_step_message_and_a_delay_notice_never_go_out_for_the_same_event(self):
        d, _ = self.deliver(eta_s=600)
        self.p.tracking.subscribe(self.m, "delivery", d, "sms", "en", now=T0)
        self.p.deliveries.partner_step(self.m, d, "picked_up", T0 + 3600)                       # late, and a step the customer is told about
        self.assertEqual(len(self.of("TrackingUpdateSent")), 1); self.assertEqual(self.of("TrackingDelayTold"), [])
        ran = self.p.flow.tick("minutely", [self.m], now=T0 + 3660)                             # the minute clock tells the delay, on its own
        self.assertEqual([x["automation"] for x in ran if x["automation"] == "tracking-delay-notice"], ["tracking-delay-notice"])
        self.assertEqual(len(self.of("TrackingDelayTold")), 1)
        self.assertEqual([c for c in self.p.flow.clashes(self.m) if "tracking-delay-notice" in (c["a"], c["b"])], [])

    def test_a_delay_at_night_waits_for_quiet_hours_to_end(self):
        d, _ = self.deliver(eta_s=600)
        self.p.tracking.subscribe(self.m, "delivery", d, "push", "en", now=T0)
        night = T.epoch("2026-11-09T23:30:00Z")
        self.p.track_automations.watch(self.m, night)
        self.assertEqual(self.of("TrackingDelayTold")[0]["held_until"], T.epoch("2026-11-10T07:00:00Z"))

    def test_a_practice_item_is_never_told_drafted_or_closed(self):
        d, _ = self.deliver()
        self.p.tracking.subscribe(self.m, "delivery", d, "sms", "en", now=T0)
        for r in self.p.tracking.t.recs.values(): r["practice"] = True
        self.assertEqual(self.p.track_automations.watch(self.m, T0 + 3700), [])
        self.p.deliveries.partner_step(self.m, d, "picked_up", T0 + 3800); self.p.deliveries.partner_step(self.m, d, "delivered", T0 + 3900, code=self.code)
        self.assertEqual(self.of("TrackingDelayTold"), []); self.assertEqual(self.of("TrackingLoopClosed"), [])
        self.assertEqual([x for x in self.p.flow.drafts(self.m) if x["automation"] == "tracking-step-starts-next"], [])

    def test_delivered_drafts_the_rating_and_nothing_starts_until_a_person_confirms(self):
        d, _ = self.deliver()
        self.p.deliveries.partner_step(self.m, d, "picked_up", T0 + 60); self.p.deliveries.partner_step(self.m, d, "delivered", T0 + 900, code=self.code)
        drafts = [x for x in self.p.flow.drafts(self.m) if x["automation"] == "tracking-step-starts-next"]
        self.assertEqual([(x["did"]["next"], x["did"]["kind"], x["did"]["record"]) for x in drafts], [("ask_rating", "delivery", d)])
        self.assertEqual(drafts[0]["state"], "waiting")

    def test_an_ended_item_closes_its_loop_once_with_its_evidence_and_figures(self):
        d, o = self.deliver()
        self.p.tracking.subscribe(self.m, "delivery", d, "sms", "en", now=T0)
        self.p.deliveries.partner_step(self.m, d, "picked_up", T0 + 600); self.p.deliveries.partner_step(self.m, d, "delivered", T0 + 1500, code=self.code)
        closed = {x["kind"]: x for x in self.of("TrackingLoopClosed")}
        c = closed["delivery"]
        # requested and assigned at 10:00, on the way at 10:10, delivered at 10:25: 25 minutes, 4 steps, each inside its promise
        self.assertEqual((c["ending"], c["state"], c["minutes"], c["steps"], c["on_time"], c["ask"]), ("delivered", "confirmed", 25, 4, True, "review"))
        doc = self.p.files.docs.get(c["evidence"])
        self.assertEqual((doc["record_kind"], doc["record_id"], doc["type"]), ("other", d, "text"))
        self.assertIsNone(closed["order"]["ask"])                                               # nobody chose to follow the order itself
        n = len(self.of("TrackingLoopClosed"))
        self.p.track_automations.close_loop(self.p.flow, self.m, {"kind": "delivery", "record": d, "step": "delivered"}, T0 + 2000)
        self.assertEqual(len(self.of("TrackingLoopClosed")), n)                                 # closed once

    def test_a_counter_payment_never_makes_a_loop_record_or_a_draft(self):
        pay = uuid7()
        self.p.c.store.append(self.m, "device", "PaymentRecorded", {"payment_id": pay, "status": "cash_received", "amount": 500, "currency": "USD"})
        self.assertEqual(self.p.tracking.t.state("payment", pay), "confirmed")
        self.assertEqual(self.of("TrackingLoopClosed"), [])
        self.assertEqual([x for x in self.p.flow.drafts(self.m) if x["automation"] == "tracking-step-starts-next"], [])

    def test_a_failed_delivery_closes_without_asking_for_a_review(self):
        d, _ = self.deliver()
        self.p.tracking.subscribe(self.m, "delivery", d, "sms", "en", now=T0)
        self.p.cloud.event(self.m, "DeliveryFailed", {"delivery_id": d, "reason_code": "timeout"}, now=T0 + 600)
        c = next(x for x in self.of("TrackingLoopClosed") if x["kind"] == "delivery")
        self.assertEqual((c["state"], c["ask"]), ("failed", None))


if __name__ == "__main__":
    unittest.main()
