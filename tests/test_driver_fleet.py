"""LynkDriver's rules for whole organisations (catalog/driver-fleet.v1.json; the engine is ts/src/driverfleet.ts)."""
import json, os, subprocess, sys, unittest
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "driver-fleet.v1.json"), encoding="utf-8") as f: R = json.load(f)


class DriverFleet(unittest.TestCase):
    def test_the_screens_have_the_register_as_it_is(self): self.assertEqual(subprocess.run([sys.executable, "tools/driver_fleet_register.py", "--check"], cwd=ROOT, capture_output=True, text=True).returncode, 0)

    def test_a_sale_and_what_the_law_or_health_needs_never_stop_at_a_page_limit(self):
        for d in ("receipt", "kitchen_ticket", "queue_ticket", "label", "payslip", "health", "identity"): self.assertFalse(R["documents"][d]["limited"], d)

    def test_what_is_about_a_person_waits_for_its_owner(self):
        for d in ("payslip", "health", "identity", "contract", "other"): self.assertTrue(R["documents"][d]["private"], d)

    def test_an_update_begins_small_ends_with_everybody_and_never_enters_a_payment(self):
        u = R["updates"]; self.assertEqual(u["rings_percent"], sorted(u["rings_percent"])); self.assertEqual(u["rings_percent"][-1], 100); self.assertLessEqual(u["rings_percent"][0], 5)
        self.assertTrue({"payment", "cash_count", "signature"} <= set(u["never_during"])); self.assertLess(u["wait_hours"]["security"], u["wait_hours"]["normal"])


if __name__ == "__main__": unittest.main()
