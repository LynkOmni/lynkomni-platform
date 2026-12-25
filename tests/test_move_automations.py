"""The twenty automations of the location services (section 7B; NEW UPDATE 1, blueprint 49 D and 63.4): every expected figure is
worked by hand beside it."""
import json, os, unittest, uuid
os.environ["LYNK_MODE"] = "sandbox"

from core import move_automations as R
from contract.tools.validate_contract import uuid7
from services import tracking as TK

T0 = int(TK.epoch("2026-11-09T10:00:00Z")); H, D = 3600, 86400


class Rules(unittest.TestCase):
    def test_a_window_is_told_when_it_really_moves(self):
        first = [{"at": T0, "early": T0 + H, "late": T0 + 2 * H}]
        self.assertTrue(R.window_told(T0 + H, T0 + 2 * H, T0, []))
        self.assertFalse(R.window_told(T0 + H + 899, T0 + 2 * H, T0 + H, first))        # 14 min 59 s
        self.assertTrue(R.window_told(T0 + H + 900, T0 + 2 * H, T0 + 1800, first))
        self.assertFalse(R.window_told(T0 + 2 * H, T0 + 3 * H, T0 + 1799, first), "too soon after the last word")
        self.assertFalse(R.window_told(T0, T0 + 9 * H, T0 + 5 * H, first * 4), "at most four")

    def test_usual_is_this_units_own_middle_value(self):
        self.assertEqual((R.middle([9, 1, 5]), R.middle([4, 8]), R.middle([])), (5, 6, None))
        self.assertIsNone(R.still_too_long(4 * H, [], 4 * H))
        self.assertEqual(R.still_too_long(4 * H + 1, [H] * 4, 4 * H), {"rest_s": 4 * H + 1, "usual_s": None})
        self.assertIsNone(R.still_too_long(16 * H, [8 * H] * 5, 4 * H), "twice its usual 8 hours is 16")
        self.assertTrue(R.still_too_long(16 * H + 1, [8 * H] * 5, 4 * H))

    def test_reminders_limits_promises_and_tags(self):
        steps = [D, 2 * H]
        self.assertIsNone(R.reminder(T0 + D + 1, T0, steps, [])); self.assertEqual(R.reminder(T0 + D, T0, steps, []), D)
        self.assertIsNone(R.reminder(T0 + D, T0 + H, steps, [D])); self.assertEqual(R.reminder(T0 + 2 * H, T0, steps, [D]), 2 * H)
        self.assertIsNone(R.reminder(T0, T0, steps, []), "it ended")
        self.assertEqual([R.near_limit(x, 1000, 9000) for x in (899, 900, 1000)], [None, "near", "over"])
        self.assertEqual([R.at_risk(T0, *a) for a in ((T0 + 1, T0 - H), (T0, T0 - 60), (None, T0 - H), (None, T0 - H - 1), (T0, T0 + 1))], ["at_risk", None, "at_risk", None, "late"])
        self.assertEqual(R.tag_follows([(0, 0), (900, 600), (1800, 700)]), {"places": 3, "minutes": 30})
        self.assertIsNone(R.tag_follows([(0, 0), (900, 600), (1799, 700)])); self.assertIsNone(R.tag_follows([(0, 0), (900, 499), (1800, 700)])); self.assertIsNone(R.tag_follows([]))

    def test_the_next_rider_follows_the_owners_order(self):
        r = lambda i, **k: {"id": i, "free": True, "items": 0, "room": 10, "skills": ["cold"], "away_m": 500, "free_since": T0, **k}
        a, b = r("a", items=2, away_m=10), r("b", items=1)
        self.assertEqual(R.next_rider([a, b]), "b"); self.assertEqual(R.next_rider([a, b], order=["nearest"]), "a")
        self.assertIsNone(R.next_rider([r("c", free=False), r("d", room=1)], load=2)); self.assertIsNone(R.next_rider([a], needs=["heavy"]))


class OnThePlatform(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.m, self.a = str(uuid.uuid4()), None
        self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0); self.a = self.p.move_auto
        for f in ("lynktrace", "lynkmotion_land", "lynkguard", "lynksentry", "lynkattend", "lynkpos", "lynkfiles"): self.p.billing.set_plan(self.m, f, "max")

    def ev(self, type_, t=T0, **p):
        from merchant.cloud import _ts
        self.p.cloud.device_event(self.m, {"event_id": uuid7(), "type": type_, "payload": p}, now=t)

    def told(self, what=None, who=None): return [e["payload"] for e in self.p.c.store.of(who or self.m, "MoveTold") if what in (None, e["payload"]["what"])]
    def alerts(self, kind): return [e["payload"] for e in self.p.c.store.of(self.m, "AlertSent") if e["payload"]["kind"] == kind]
    def ran(self, aid, who=None): return [h for h in self.p.flow.history(who or self.m, 200) if h["automation"] == aid]

    def ship(self, pieces=1, follow=True):
        s = uuid7(); self.ev("ShipmentCreated", shipment_id=s, order_id=str(uuid.uuid4()), carrier="own_rider", pieces=pieces)
        if follow: self.a.follow(self.m, s, "push", "fr")
        return s

    def scan(self, s, step, piece=1, t=T0): self.ev("ShipmentScanned", t, shipment_id=s, scan_id=uuid7(), piece=piece, step=step)
    def hand(self, s, t=T0): self.ev("ShipmentHandedOver", t, shipment_id=s, handover_id=uuid7(), from_role="rider", to_role="receiver", method="code", seal="a" * 64)

    def test_windows_are_told_to_who_follows_and_only_on_the_plan(self):
        s = self.ship()
        self.a.estimate(self.m, s, T0 + H, T0 + 2 * H, "plan", now=T0); self.a.estimate(self.m, s, T0 + H + 60, T0 + 2 * H, "plan", now=T0 + H)
        self.a.estimate(self.m, s, T0 + 3 * H, T0 + 4 * H, "history", now=T0 + H)
        t = self.told("arrival_window"); self.assertEqual([x["early"] - T0 for x in t], [H, 3 * H]); self.assertEqual((t[0]["lang"], t[0]["channel"]), ("fr", "push"))
        quiet = self.ship(follow=False); self.a.estimate(self.m, quiet, T0 + H, T0 + 2 * H, "plan", now=T0); self.assertEqual(len(self.told()), 2)
        self.p.billing.set_plan(self.m, "lynktrace", "free")
        self.a.estimate(self.m, self.ship(), T0 + H, T0 + 2 * H, "plan", now=T0); self.assertEqual(len(self.told()), 2, "from Plus up")

    def test_a_problem_reaches_both_sides_once(self):
        s = self.ship(); self.ev("ShipmentExceptionRaised", shipment_id=s, exception="weather", next_step="wait")
        self.assertEqual(self.told("shipment_problem")[0]["next_steps"], ["wait"]); self.assertEqual(len(self.alerts("shipment_problem")), 1)
        self.ev("ShipmentExceptionRaised", shipment_id=s, exception="nobody_home"); self.ev("DeliveryAttempted", shipment_id=s, attempt=1, outcome="missed")
        self.assertEqual(len(self.told("shipment_problem")), 1, "the new time is offered instead")
        d = [x for x in self.p.flow.drafts(self.m) if x["automation"] == "redelivery-offer"]; self.assertEqual(len(d), 1); self.assertEqual(self.ran("redelivery-offer")[0]["did"]["offer"], ["new_time", "pickup_point"])
        self.ev("DeliveryAttempted", shipment_id=s, attempt=2, outcome="refused"); self.assertEqual(len(self.ran("redelivery-offer")), 1)
        self.p.billing.set_plan(self.m, "lynktrace", "free")
        self.ev("ShipmentExceptionRaised", shipment_id=s, exception="nobody_home"); self.assertEqual(len(self.told("shipment_problem")), 2, "with no offer on Free, the receiver still hears it")

    def test_ready_only_when_every_piece_is_there_and_says_pay_first(self):
        s, pay = self.ship(pieces=2), uuid7(); self.a.pay_on_delivery(self.m, s, pay)
        self.scan(s, "at_pickup_point", 1, T0 + 1); self.assertEqual(self.told("ready_to_collect"), [])
        self.scan(s, "at_pickup_point", 2, T0 + 2); self.scan(s, "at_pickup_point", 2, T0 + 3)
        self.assertEqual([x["next_steps"] for x in self.told("ready_to_collect")], [["pay_first"]])

    def test_pay_on_delivery_waits_for_cash_or_the_provider(self):
        s, pay = self.ship(), uuid7(); self.a.pay_on_delivery(self.m, s, pay); self.assertFalse(self.a.may_hand_over(self.m, s))
        self.ev("PaymentStatusChanged", payment_id=pay, from_status="pending_confirmation", to_status="confirmed", source="owner_manual"); self.assertFalse(self.a.may_hand_over(self.m, s), "only the provider's own word")
        self.hand(s); self.assertEqual(len(self.alerts("handed_over_unpaid")), 1)
        self.ev("PaymentStatusChanged", payment_id=pay, from_status="pending_confirmation", to_status="confirmed", source="provider_callback"); self.assertTrue(self.a.may_hand_over(self.m, s))
        c, cash = self.ship(), uuid7(); self.a.pay_on_delivery(self.m, c, cash); self.ev("PaymentRecorded", payment_id=cash, sale_id=uuid7(), method="cash", amount=500, status="cash_received")
        self.hand(c); self.assertEqual(len(self.alerts("handed_over_unpaid")), 1)

    def test_zones_move_stock_and_say_almost_there(self):
        s, unit, depot, door, area = self.ship(), *(str(uuid.uuid4()) for _ in range(4))
        self.a.zone(self.m, depot, "depot"); self.a.zone(self.m, door, "customer"); self.a.zone(self.m, area, "keep_in", unit); self.a.load(self.m, unit, [s])
        self.ev("ZoneLeft", zone_id=depot, subject_kind="asset", subject_id=unit); self.assertTrue(self.a.ships[s]["transit"])
        self.a.undo_transit(self.m, s, now=T0); self.assertFalse(self.a.ships[s]["transit"])
        with self.assertRaises(ValueError): self.a.undo_transit(self.m, s)
        for _ in range(2): self.ev("ZoneEntered", zone_id=door, subject_kind="asset", subject_id=unit)
        self.assertEqual(len(self.told("almost_there")), 1); self.assertNotIn(door, json.dumps(self.told()))
        self.ev("ZoneLeft", zone_id=area, subject_kind="asset", subject_id=str(uuid.uuid4())); self.assertEqual(self.alerts("left_its_area"), [])
        self.ev("ZoneLeft", zone_id=area, subject_kind="asset", subject_id=unit); self.assertEqual(len(self.alerts("left_its_area")), 1)

    def test_standing_and_promises_are_said_once(self):
        u, s = str(uuid.uuid4()), self.ship(); self.ev("TripEnded", T0, trip_id=uuid7(), unit_id=u, distance_m=1000, duration_s=60)
        self.p.flow.tick("minutely", [self.m], now=T0 + 4 * H); self.assertEqual(self.alerts("standing_too_long"), [])
        for i in (1, 2, 3): self.p.flow.tick("minutely", [self.m], now=T0 + 4 * H + 60 * i)
        self.assertEqual([x["ref"] for x in self.alerts("standing_too_long")], [u])
        self.p.flow.tick("minutely", [self.m], now=T0 + D + 60); self.assertEqual(self.alerts("standing_too_long")[-1]["ref"], s, "a day with no scan")
        self.a.promise(self.m, s, T0 + 2 * D); self.a.estimate(self.m, s, T0 + 2 * D, T0 + 2 * D + 60, "plan", now=T0 + D + 61)
        for i in (2, 3): self.p.flow.tick("minutely", [self.m], now=T0 + D + 60 * i)
        self.assertEqual([x["detail"]["state"] for x in self.alerts("promise_at_risk")], ["at_risk"])
        self.p.flow.tick("minutely", [self.m], now=T0 + 2 * D + 60); self.assertEqual(self.alerts("promise_at_risk")[-1]["detail"]["state"], "late")

    def test_the_proof_joins_the_invoice_with_no_name(self):
        c = self.p.crm.create(self.m, "u1", "customer", name="Amina"); inv = self.p.invoicing.issue(self.m, c, [{"name": "Box", "qty_milli": 1000, "unit_minor": 500}])["id"]
        s = self.ship(); self.a.bill(self.m, s, inv); self.hand(s, T0 + H)
        r = self.ran("proof-onto-invoice")[0]["did"]; self.assertTrue(r["filed"]); self.assertEqual(r["invoice"], inv); self.assertEqual(self.p.files.docs.get(r["document"])["merchant"], self.m)

    def test_an_urgent_alarm_reaches_the_owner_and_accepted_contacts_only(self):
        al = lambda alert, level="urgent": self.ev("ProtectionAlertRaised", alert_id=uuid7(), subject_id=str(uuid.uuid4()), alert=alert, level=level)
        self.p.account.safe.trusted = lambda person: ["friend"] if person == "omar" else []
        al("towed"); self.a.alert_contacts_of(self.m, "omar"); al("tamper"); al("sos"); al("crash"); al("tamper", "warning")
        self.assertEqual([x["detail"]["contacts"] for x in self.alerts("protection_alert")], [0, 1]); self.assertEqual(len(self.told("protection_alert", "friend")), 1)

    def test_a_rental_is_reminded_twice_and_never_after_it_is_back(self):
        r = self.a.rent(self.m, "van", T0 + 2 * D, "sms", "rw")
        for h in range(0, 60): self.p.flow.tick("hourly", [self.m], now=T0 + h * H)
        self.assertEqual(self.a.rentals[r]["told"], [D, 2 * H]); self.assertEqual(len(self.told("rental_ending")), 2)
        q = self.a.rent(self.m, "car", T0 + 4 * D, "sms"); self.a.returned(self.m, q)
        self.p.flow.tick("hourly", [self.m], now=T0 + 4 * D - H); self.assertEqual(len(self.told("rental_ending")), 2)

    def test_a_person_hears_about_a_strange_tag_and_an_ending_share(self):
        seen = [(T0, 0), (T0 + 900, 600), (T0 + 1800, 600)]
        self.a.tag_seen("rose", "f" * 16, seen, now=T0 + 1800); self.assertEqual(self.a.tag_seen("rose", "f" * 16, seen, now=T0 + 1900), [])
        self.assertEqual(self.told("unknown_tag", "rose")[0]["next_steps"], ["find_it", "report_it", "get_help"])
        db = self.p.account.safe.db; db.execute("insert into safe_shares values('sh1','rose','x','l','live',?,?,null,null)", (T0, T0 + 2 * H))
        self.p.flow.tick("hourly", [], now=T0 - 1); self.assertEqual(self.told("share_ending", "rose"), [])
        for i in (0, 1): self.p.flow.tick("hourly", [], now=T0 + i * H)
        self.assertEqual(len(self.told("share_ending", "rose")), 1)

    def test_service_and_driving_hours_only_against_own_figures(self):
        u = self.p.location.add_unit(self.m, "asset", "vehicle", now=T0 - D)["unit"]; self.p.location.assign(self.m, u, "paul", now=T0 - D); self.a.service_every(self.m, u, 10_000)
        self.ev("TripEnded", T0, trip_id=uuid7(), unit_id=u, distance_m=9_000, duration_s=8 * H); self.p.flow.tick("daily", [self.m], now=T0 + 60)
        self.assertEqual(self.alerts("service_due")[0]["detail"]["state"], "near"); self.assertEqual(self.alerts("driving_hours"), [], "no limit was given, so nothing is said")
        self.a.own_rule(self.m, "drive_day_s", 8 * H, "Our own policy"); self.p.flow.tick("daily", [self.m], now=T0 + D + 60)
        self.assertEqual([(x["ref"], x["detail"]["state"]) for x in self.alerts("driving_hours")], [("paul", "over")]); self.assertEqual(len(self.alerts("service_due")), 1)
        with self.assertRaises(ValueError): self.a.own_rule(self.m, "drive_day_s", 8 * H, " ")
        self.a.serviced(self.m, u); self.ev("TripEnded", T0 + 2 * D, trip_id=uuid7(), unit_id=u, distance_m=9_500, duration_s=60); self.p.flow.tick("daily", [self.m], now=T0 + 2 * D + 60)
        self.assertEqual(len(self.alerts("service_due")), 2, "after a service it counts again")

    def test_the_days_summary_adds_up_and_keeps_currencies_apart(self):
        a, b, c = self.ship(), self.ship(), self.ship(); unit = str(uuid.uuid4()); self.a.load(self.m, unit, [a, b])
        self.ev("TripEnded", T0, trip_id=uuid7(), unit_id=unit, distance_m=12_345, duration_s=60)
        self.a.promise(self.m, a, T0 + H); self.a.promise(self.m, b, T0 + H); self.a.cost(self.m, a, 500, "USD"); self.a.cost(self.m, b, 700, "RWF"); self.a.cost(self.m, b, 100, "USD")
        self.a.own_rule(self.m, "carbon_g_km", 200, "Maker's figure"); self.hand(a, T0 + H); self.hand(b, T0 + 2 * H)
        self.p.flow.tick("daily", [self.m], now=T0 + 3 * H); f = self.alerts("delivery_day")[0]["detail"]
        self.assertEqual({k: f[k] for k in ("delivered", "on_time", "late", "open", "costs")}, {"delivered": 2, "on_time": 1, "late": 1, "open": 1, "costs": {"USD": 600, "RWF": 700}})
        self.assertEqual(f["carbon"]["grams"], 4_938)                                   # 24 690 m x 200 g / 1 000

    def test_a_field_shift_needs_the_workers_own_yes_and_ends_with_the_shift(self):
        u = self.p.location.add_unit(self.m, "worker", "person", now=T0)["unit"]; self.a.field_worker(self.m, "rose", u); inn = dict(record_id=uuid7(), member_id="rose", device_id=str(uuid.uuid4()), means="hand")
        self.ev("CheckedIn", **inn); self.assertEqual(self.ran("attend-field-shift"), [], "off until the owner switches it on")
        self.p.flow.set_on(self.m, "attend-field-shift"); self.ev("CheckedIn", T0 + 1, **inn); self.assertEqual(len(self.ran("attend-field-shift")), 1)
        self.assertFalse(self.p.location._during(u, "shift", u, T0 + 5))
        with self.assertRaises(PermissionError): self.a.start_field_shift(self.m, "rose", "mia", now=T0 + 2)
        self.a.start_field_shift(self.m, "rose", u, now=T0 + 2); self.assertTrue(self.p.location._during(u, "shift", u, T0 + 5))
        self.ev("CheckedOut", T0 + 10, record_id=inn["record_id"], member_id="rose", device_id=inn["device_id"], means="hand", minutes=0); self.assertFalse(self.p.location._during(u, "shift", u, T0 + 11))

    def test_a_fire_list_files_how_many_never_who(self):
        self.p.attendance.inside = lambda m, place: {"staff": [{"member_id": "rose"}, {"member_id": "paul"}], "visitors": [{"visitor_id": "v"}]}
        self.p.flow.set_on(self.m, "attend-fire-list-incident"); self.ev("FireListOpened", place_id=str(uuid.uuid4()), by=str(uuid.uuid4()))
        f = [e["payload"] for e in self.p.c.store.of(self.m, "FireListFiled")]; self.assertEqual(f[0]["inside"], 3); self.assertNotIn("rose", json.dumps(f))

    def test_the_next_rider_gets_it_and_a_failed_one_is_planned_again(self):
        for r in ("rose", "paul"): self.p.deliveries.add_rider(self.m, r); self.a.rider(self.m, r, away_m=100 if r == "paul" else 900, now=T0)
        def ask(own=True, partner=None):
            d = uuid7(); self.p.deliveries.handle_request(self.m, {"event_id": uuid7(), "type": "DeliveryRequested", "payload": {"delivery_id": d, "order_id": uuid7(), "partner_id": partner, "own_rider": own, "price": 100, "currency": "USD"}}, now=T0); return d
        d1 = ask(); d2 = ask(); self.assertEqual([self.a.jobs[x]["who"] for x in (d1, d2)], ["paul", "rose"], "nearest first, then the one with nothing")
        self.a.undo_assign(self.m, d1); self.assertNotIn(d1, self.a.jobs); self.assertEqual(self.a.riders[f"{self.m}|paul"]["items"], 0)
        bad = ask(own=False, partner=str(uuid.uuid4())); self.assertNotIn(bad, self.a.jobs)
        r = self.ran("tracking-replan-failed"); self.assertEqual((r[0]["did"]["record"], r[0]["did"]["offer"]), (bad, ["new_time", "pickup_point"]))

    def test_nothing_said_carries_a_place_a_name_or_a_code(self):
        self.test_zones_move_stock_and_say_almost_there(); self.test_ready_only_when_every_piece_is_there_and_says_pay_first()
        for e in self.p.c.store.since(self.m):
            if e["type"] in ("MoveTold", "StockInTransit"):
                self.assertFalse(set(e["payload"]) & {"name", "contact", "code", "lat", "lon", "zone_id", "plate", "rider"}, e)


if __name__ == "__main__":
    unittest.main()
