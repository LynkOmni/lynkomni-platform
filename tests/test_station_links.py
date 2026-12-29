"""LynkStation with its partners: asked once, only a clear answer counts, and nothing is asked where nobody is signed
(services/station_links.py; STATION UPDATE 88)."""
import os, unittest
from unittest import mock

os.environ["LYNK_MODE"] = "sandbox"
from services import station_partners as P
from services.station_cloud import StationRefused
from services.station_links import StationLinks
from tests.test_station_cloud import Dev, T0, setup


class Links(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        p = Platform(); self.c = p.station; p.c.store.append("m", "server", "merchant.registered", {"country": "DE", "currency": "EUR"}); self.c.now = lambda: T0; self.c.site("m", setup(), ["till"])
        self.card, self.sup = P.SandboxPumpPayment(["unknown", "yes", "no"]), P.SandboxFuelSuppliers(); self.l = StationLinks(self.c, {"pay_at_pump": self.card, "fuel_suppliers": self.sup}, enabled=lambda c, part: True, now=lambda: T0)
    def refused(self, why, f, *a):
        with self.assertRaises(StationRefused) as x: f(*a)
        self.assertEqual(str(x.exception), why)

    def test_nothing_is_asked_where_nobody_is_signed(self):
        d = Dev("till").w("prepaid", pump="P1", grade="petrol", money=5_000, way="card", pay="c1"); self.c.take("m", "A", "till", d.out); live = mock.patch.dict(os.environ, {"LYNK_MODE": "live"}); live.start(); self.addCleanup(live.stop)
        l = StationLinks(self.c); self.assertEqual(l.pump_cards("m", "A"), {"state": "soon"}); self.assertEqual(l.order_fuel("m", "A", "o", "d", [{"tank": "T1", "qty": 5}], 1, "max"), {"state": "soon"}); self.assertEqual(l.fuel_orders("m", "A"), {}); self.assertFalse(self.c.record("A").now["P1"]["held"])

    def test_a_card_at_the_till_is_not_the_pumps(self):
        d = Dev("till").w("prepaid", "cy", pump="P1", grade="petrol", money=5_000, way="card", pay="c1"); self.c.take("m", "A", "till", d.out); self.assertEqual(self.l.pump_cards("m", "A"), {"state": "done", "waits": []}); self.assertEqual(self.card.asked, {})

    def test_a_card_at_the_pump_from_the_hold_to_what_was_filled(self):
        d = Dev("till").w("prepaid", pump="P1", grade="petrol", money=5_000, way="card", pay="c1"); self.c.take("m", "A", "till", d.out); r = self.c.record("A")
        self.assertEqual(self.l.pump_cards("m", "A")["waits"], ["c1"]); self.assertFalse(r.now["P1"]["held"])                                     # not clear: the pump stands still
        self.assertEqual(self.l.pump_cards("m", "A")["waits"], []); self.assertTrue(r.now["P1"]["held"])
        d.w("nozzle_up", key="u", pump="P1", nozzle="P1-1", meter=0).w("nozzle_down", key="dn", pump="P1", meter=18_000); self.c.take("m", "A", "till", d.out)
        for _ in range(2): self.assertEqual(self.l.pump_cards("m", "A"), {"state": "done", "waits": []})
        self.assertEqual(self.card.taken, {"A/c1": 3_600}); self.assertEqual(self.c.refunds("A"), []); self.assertEqual(r.takings(), {"card": 3_600})       # 18 litres at 2.00, 14.00 let go
        d.w("prepaid", pump="P2", grade="petrol", money=1_000, way="card", pay="c2"); self.c.take("m", "A", "till", d.out); self.l.pump_cards("m", "A"); self.assertIsNone(r.now["P2"]["need"])      # the partner says no

    def test_a_card_is_let_go_when_nothing_was_filled(self):
        self.card.plan = ["yes"]; d = Dev("till").w("prepaid", pump="P1", grade="petrol", money=5_000, way="card", pay="c1"); self.c.take("m", "A", "till", d.out); self.l.pump_cards("m", "A")
        d.w("nozzle_up", key="u", pump="P1", nozzle="P1-1", meter=0).w("nozzle_down", key="dn", pump="P1", meter=0); self.c.take("m", "A", "till", d.out); self.l.pump_cards("m", "A")
        self.assertEqual(self.card.taken, {"A/c1": 0}); self.assertEqual(self.c.refunds("A"), []); self.assertEqual(self.c.record("A").takings(), {})

    def test_another_companys_card_for_one_fill(self):
        d = Dev("till").w("outside.asked", id="o1", what="fleet_card", at="P1", ref="SAMPLE-1", grade="petrol", odometer=5); self.c.take("m", "A", "till", d.out); cards = self.l.with_["fleet_cards"]; cards.plan = ["unknown", "yes"]
        self.assertEqual(self.l.outside("m", "A"), ["o1"]); self.assertEqual(self.l.outside("m", "A"), []); [e] = self.c.since("m", "A", "till", {"till": 1}); self.assertEqual((e["kind"], e["by"], e["d"]["ok"], e["d"]["most"]), ("outside.said", "provider", True, 100_000))
        d.w("authorised", pump="P1", stop=100_000, off=0, only="petrol").w("outside.open", id="o1").w("nozzle_up", key="u", pump="P1", nozzle="P1-1", meter=0).w("nozzle_down", key="dn", pump="P1", meter=30_000); self.c.take("m", "A", "till", d.out); r = self.c.record("A"); self.assertEqual(r.takings(), {})
        for _ in range(2): self.assertEqual(self.l.outside("m", "A"), [])
        self.assertEqual(r.takings(), {"fleet_card": 6_000}); self.assertEqual(cards.sales, {"A/o1": (30_000, 6_000, "EUR")})                    # 30 litres at 2.00, sent once

    def test_a_driver_of_another_network_and_a_car_that_pays_by_itself(self):
        plan = {"bands": [{"from_min": 0, "to_min": 0, "kwh": 40_000}], "minute": 0, "start": 0, "idle_minute": 0, "idle_free_s": 0}
        for i, what in (("o1", "roaming"), ("o2", "plug_and_charge")):
            d = Dev("till") if i == "o1" else d; d.w("outside.asked", id=i, what=what, at="E1", ref="SAMPLE-1"); self.c.take("m", "A", "till", d.out); self.l.outside("m", "A"); self.assertEqual(self.c.record("A").outside[i]["state"], "allowed")
            d.w("charge.start", id=f"c{i}", point="E1", meter=0, plan=plan).w("outside.open", id=i, charge=f"c{i}").w("charge.end", id=f"c{i}", wh=10_000, t=T0 + 600).w("charge.left", id=f"c{i}", t=T0 + 700).w("charge.paid", id=f"c{i}", way="network", amount=400, pay=f"c{i}-p1").w("outside.done", id=i); self.c.take("m", "A", "till", d.out)
            for _ in range(2): self.assertEqual(self.l.outside("m", "A"), [])
        self.assertEqual(self.c.record("A").taken()["charging"], 800); self.assertEqual({k: (v["amount"], v["end"] - v["start"]) for k, v in self.l.with_["charge_roaming"].records.items()}, {"A/o1": (400, 700), "A/o2": (400, 700)})      # 10 kWh at 0.40

    def test_nobody_is_left_waiting(self):
        d = Dev("till").w("outside.asked", id="o1", what="fleet_card", at="P1", ref="X", grade="petrol").w("outside.asked", id="o2", what="roaming", at="E1", ref="SAMPLE", t=T0 - 181); self.c.take("m", "A", "till", d.out); self.l.outside("m", "A")
        self.assertEqual([e["d"]["why"] for e in self.c.since("m", "A", "till", {"till": 2})], ["not_known", "too_late"]); l = StationLinks(self.c, enabled=lambda c, part: False, now=lambda: T0); d.w("outside.asked", id="o3", what="fleet_card", at="P1", ref="SAMPLE", grade="petrol"); self.c.take("m", "A", "till", d.out); l.outside("m", "A"); self.assertEqual(self.c.since("m", "A", "till", {"till": 3})[-1]["d"]["why"], "soon")

    def test_an_order_of_fuel_becomes_the_tanker_at_the_station_once(self):
        self.sup.plan = ["unknown", "yes"]; lines = [{"tank": "T1", "qty": 700_000}, {"tank": "T2", "qty": 90_000}]
        self.refused("fu_why_role", self.l.order_fuel, "m", "A", "o1", "Depot", lines, 9, "nobody"); self.refused("fu_why_room", self.l.order_fuel, "m", "A", "o1", "Depot", [{"tank": "T1", "qty": 1_000_001}], 9, "max"); self.refused("fu_why_amount", self.l.order_fuel, "m", "A", "o1", "Depot", [{"tank": "X", "qty": 1}], 9, "max")
        self.assertEqual([self.l.order_fuel("m", "A", "o1", "Depot", lines, 9, "max")["state"] for _ in range(3)], ["unknown", "accepted", "accepted"]); self.refused("fu_why_twice", self.l.order_fuel, "m", "A", "o1", "Depot", lines, 10, "max")
        self.assertEqual(self.l.fuel_orders("m", "A"), {"o1": "accepted"}); self.sup.send("A|o1", [{"id": "1", "grade": "petrol", "qty": 400_000, "tenths": 180}, {"id": "2", "grade": "petrol", "qty": 300_000, "tenths": 180}, {"id": "3", "grade": "diesel", "qty": 90_000, "tenths": 170}])
        for _ in range(2): self.assertEqual(self.l.fuel_orders("m", "A"), {"o1": "on_the_way"})
        [e] = self.c.since("m", "A", "till", {}); self.assertEqual((e["kind"], e["by"], [(c["id"], c["tank"], c["noted"]) for c in e["d"]["comps"]]), ("tank.truck", "max", [("1", "T1", 400_000), ("2", "T1", 300_000), ("3", "T2", 90_000)])); self.assertEqual(self.c.record("A").trucks["o1"]["state"], "on_the_way")

    def test_a_fuel_nobody_ordered_waits_for_a_person(self):
        self.l.order_fuel("m", "A", "o1", "Depot", [{"tank": "T1", "qty": 5_000}], 9, "max"); self.sup.send("A|o1", [{"id": "1", "grade": "diesel", "qty": 5_000, "tenths": 180}]); self.assertEqual(self.l.fuel_orders("m", "A"), {"o1": "check"}); self.assertEqual(self.c.since("m", "A", "till", {}), [])


if __name__ == "__main__":
    unittest.main()
