"""LynkStatus register (build section 6): catalog/status.v1.json keeps its promises and the TypeScript copy is current."""
import copy
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, ROOT)
import status_register  # noqa: E402
from services import billing  # noqa: E402

with open(os.path.join(ROOT, "catalog", "status.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)


class StatusRegister(unittest.TestCase):
    def test_the_register_is_sound_and_the_copy_is_current(self):
        self.assertEqual(status_register.problems(REG), [])
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "status_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_every_service_of_billing_is_on_the_page_once(self):
        listed = [f for s in status_register.services() for f in s["families"]]
        self.assertEqual(sorted(listed), sorted(billing.SERVICES))
        self.assertEqual(len(listed), len(set(listed)))

    def test_a_broken_register_is_refused(self):
        def broken(change):
            r = copy.deepcopy(REG)
            change(r)
            return status_register.problems(r)
        self.assertTrue(broken(lambda r: r["roles"]["signal"].append("confirm")))             # a signal never confirms
        self.assertTrue(broken(lambda r: r["follow"]["channels"].append("text")))             # never by text
        self.assertTrue(broken(lambda r: r["works"]["search"].remove("cash")))                # cash always still works
        self.assertTrue(broken(lambda r: r["moves"]["resolved"].append("monitoring")))        # resolved never moves again
        self.assertTrue(broken(lambda r: r["lost_bp"].update(planned_work=100)))              # planned work is counted apart
        self.assertTrue(broken(lambda r: r["planned"].update(urgent_needs_reason=False)))
        self.assertTrue(broken(lambda r: r["lost_bp"].update(partly_down=0.5)))               # no decimals


class ServiceLine(unittest.TestCase):
    """The service line (ts/src/statusline.ts) is for the people of a business and for a person's own account, never for customers' displays."""
    def test_customers_displays_never_show_it(self):
        for p in ['customer-display', 'lynk-kiosk', 'health-board', 'button-phone', 'gate-kiosk', 'booking-check-in-kiosk', 'order-board', 'gate-sign', 'lynk-dscreen', 'booking-arrivals-board', 'cctv-wall', 'guard-monitoring-wall', 'health-checkin']:
            with open(os.path.join(ROOT, "web", "emulators", p, "shell.html"), encoding="utf-8") as f:
                self.assertIn('id="screen" data-status="off"', f.read(), p)


if __name__ == "__main__":
    unittest.main()
