"""LynkStation's five partner parts: off until signed, one request number for one answer, and never more taken than was held
(services/station_partners.py; STATION UPDATE 88)."""
import unittest

import providers
from core import regions
from services import station_partners as P

PARTS = ("pay_at_pump", "charge_roaming", "plug_and_charge", "fleet_cards", "fuel_suppliers")


class StationPartners(unittest.TestCase):
    def test_every_part_is_off_until_signed_and_the_business_pays_its_bill(self):
        for part in PARTS:
            self.assertFalse(regions.DEFAULT_FLAGS[part])
            for c in ("CM", "US", "DE", "IN"): self.assertFalse(providers.ready(part, c)[0])
            item = next(i for i in providers.items() if i["id"] == part); self.assertEqual((item["status"], item["who_pays"]), ("sandbox", "user"))

    def test_an_amount_is_held_once_and_never_more_is_taken(self):
        p = P.SandboxPumpPayment(["yes", "no", "unknown", "yes"])
        self.assertEqual([p.hold("a", 5_000, "EUR", "P1")["state"] for _ in range(3)], ["yes"] * 3); self.assertEqual(p.plan, ["no", "unknown", "yes"])
        self.assertEqual(p.hold("a", 6_000, "EUR", "P1")["why"], "asked_differently"); self.assertEqual(p.hold("b", 5_000, "EUR", "P1")["state"], "no")
        self.assertEqual([p.hold("c", 5_000, "EUR", "P1")["state"] for _ in range(3)], ["unknown", "yes", "yes"])                         # asked again until it is clear
        self.assertEqual(p.take("a", 5_001)["why"], "nothing_held"); self.assertEqual(p.take("b", 1)["why"], "nothing_held"); self.assertEqual([p.take("a", 3_210)["state"] for _ in range(2)], ["yes", "yes"]); self.assertEqual(p.take("a", 3_211)["why"], "asked_differently")
        for bad in (0, -1, 2.5, True): self.assertEqual(p.hold("z", bad, "EUR", "P1")["state"], "no", bad)

    def test_a_driver_a_contract_and_a_card_nobody_knows_are_a_no(self):
        for ask in (P.SandboxChargeRoaming().may_charge, P.SandboxPlugAndCharge().contract): self.assertEqual(ask("1", "X", "E1")["state"], "no"); self.assertEqual(ask("1", "SAMPLE-7", "E1")["state"], "yes")
        f = P.SandboxFleetCards(); ask = {"grade": "diesel", "place": "P1", "odometer": 5}; self.assertEqual(f.may_fill("1", "X", ask)["state"], "no"); self.assertEqual(f.may_fill("1", "SAMPLE-1", ask)["most"], 100_000)
        self.assertEqual(f.filled("1", "diesel", 100_001, 1, "EUR")["state"], "no"); self.assertEqual(f.filled("1", "petrol", 5, 1, "EUR")["state"], "no"); self.assertEqual([f.filled("1", "diesel", 40_000, 7_200, "EUR")["state"] for _ in range(2)], ["yes", "yes"]); self.assertEqual(f.filled("1", "diesel", 40_000, 7_201, "EUR")["why"], "asked_differently")
        r = P.SandboxChargeRoaming(); self.assertEqual([r.finished("1", {"kwh": 1})["state"], r.finished("1", {"kwh": 1})["state"], r.finished("1", {"kwh": 2})["state"]], ["yes", "yes", "no"])

    def test_an_order_of_fuel_is_sent_once(self):
        s = P.SandboxFuelSuppliers(["unknown", "yes"]); lines = [{"grade": "diesel", "qty": 10_000_000}]
        self.assertEqual([s.order("1", "d", lines, 5)["state"] for _ in range(3)], ["unknown", "yes", "yes"]); self.assertEqual(s.order("1", "d", lines, 6)["why"], "asked_differently"); self.assertIsNone(s.note("1")); self.assertEqual(s.order("2", "d", [], 5)["state"], "no")


if __name__ == "__main__":
    unittest.main()
