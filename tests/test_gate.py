"""LynkGate (GATE UPDATE, master blueprint section 90): the register holds, core/gate.py is the reference for prices and codes, and
the shared cases and the TypeScript copy are in step."""
import copy
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import gate as G  # noqa: E402
from services import billing  # noqa: E402
from tools import gate_vectors as V  # noqa: E402


class Gate(unittest.TestCase):
    def test_register_and_generated_files(self):
        r = subprocess.run([sys.executable, "tools/gate_vectors.py", "--check"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_the_check_really_catches_a_broken_register(self):
        for change in (lambda r: r["types"].pop("qr"), lambda r: r["pay"]["offline"].append("wallet"), lambda r: r["roles"]["money"].append("guard"),
                       lambda r: r["reversible"]["steps"].remove("empty"), lambda r: r["clone"].update(max_kmh=0.5), lambda r: r["plate"]["confused"].append("0D")):
            r = copy.deepcopy(G.REG)
            change(r)
            self.assertTrue(V.problems(r))

    def test_plans_agree_with_billing(self):
        rows, last = [], {}
        for r in billing.FEATURES["lynkgate"]:                                              # each tier adds to the one below it
            last = {**last, **r}
            rows.append(last)
        for i, tier in enumerate(G.REG["tiers"]):
            row = rows[i]
            for t in ("tag", "plate", "contactless"):
                self.assertEqual(bool(row["tags_plates_contactless"]), i >= G.REG["tiers"].index(G.REG["types"][t]["tier"]), (tier, t))
            for t in ("weight", "distance", "fleet", "dynamic"):
                self.assertEqual(bool(row["weight_distance_fleet_dynamic"]), i >= G.REG["tiers"].index(G.REG["types"][t]["tier"]), (tier, t))
            for t in ("free_flow", "congestion", "emission"):
                self.assertEqual(bool(row["free_flow_and_zones"]), i >= G.REG["tiers"].index(G.REG["types"][t]["tier"]), (tier, t))

    def test_prices_worked_by_hand(self):
        self.assertEqual(G.parking(V.P1, 0, 900), 0)                                      # the free minutes
        self.assertEqual(G.parking(V.P1, 0, 5 * 3600 + 1800), 800)                         # 500 + 3 started hours
        self.assertEqual(G.parking(V.P1, 0, 26 * 3600), 2000)                              # 1500 + 500
        # Monday 08:00 local (UTC+1), car, 10 km, nearly full, unknown emission: (100 + 70) x 1.5 x 2 x 1.3 = 663
        self.assertEqual(G.toll(V.T1, dict(cls="car", t=V.MON + 7 * 3600, metres=10_000, used_bp=9500))["price"], 663)
        self.assertEqual(G.split(100, [3333, 3333, 3334]), [33, 33, 34])
        with self.assertRaises(ValueError):
            G.toll(V.T1, dict(cls="car", t=V.MON, metres=1.5))

    def test_a_plate_is_never_kept_as_written(self):
        code = G.plate_code("k", "RAB 123 C")
        self.assertRegex(code, r"^[0-9a-f]{64}$")
        self.assertNotEqual(code, G.plate_code("another", "RAB 123 C"))
        self.assertIsNone(G.plate_code("k", " - "))

    def test_no_country_or_currency_in_the_engines(self):
        for f in ("gate", "gatelive", "gateflowlive", "gateplacelive", "gatedesklive", "gateroadlive", "gatespotslive"):
            with open(os.path.join(ROOT, "ts", "src", f + ".ts"), encoding="utf-8") as h:
                src = h.read()
            self.assertIsNone(re.search(r'"(USD|EUR|XAF|RWF|NGN|KES)"', src), f)
            self.assertNotIn("Math.random", src)


if __name__ == "__main__":
    unittest.main()
