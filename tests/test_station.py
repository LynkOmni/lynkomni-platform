"""LynkStation (STATION UPDATE, master blueprint section 88): the register holds, core/station.py is the reference, and the shared cases
and the TypeScript copy are in step. The figures below are worked by hand."""
import copy
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import station as S  # noqa: E402
from tools import station_vectors as V  # noqa: E402


class Station(unittest.TestCase):
    def test_register_and_generated_files(self):
        r = subprocess.run([sys.executable, "tools/station_vectors.py", "--check"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_every_country_has_its_settings_and_none_is_invented(self):
        r = subprocess.run([sys.executable, "tools/country_station.py", "--check"], cwd=ROOT, capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout)
        import json
        for n in os.listdir(os.path.join(ROOT, "contract", "country-packs")):
            with open(os.path.join(ROOT, "contract", "country-packs", n), encoding="utf-8") as f: x = json.load(f)["station"]
            self.assertTrue(x["confirmed"] or all(v is None for k, v in x.items() if k not in ("confirmed", "note")), n)

    def test_the_check_really_catches_a_broken_register(self):
        for change in (lambda r: r["pay"]["offline"].remove("cash"), lambda r: r["pay"]["offline"].append("card"), lambda r: r["roles"]["decide"].append("cashier"), lambda r: r["prices"].update(regulated_people=1),
                       lambda r: r["tanks"]["leak"].update(days_min=3), lambda r: r["tanks"].update(allow_bp=0.5), lambda r: r.update(rule="")):
            r = copy.deepcopy(S.REG); change(r); self.assertTrue(V.problems(r))

    def test_prices_with_more_decimals_than_money(self):
        self.assertEqual(S.amount(10_000, 349_900), 3499)                        # 10 gallons at $3.499
        self.assertEqual(S.amount(12_345, 349_900), 4320)                        # 12.345 x 349.9 = 4 319.5155 cents
        q = S.stop_at(2000, 349_900); self.assertEqual((q, S.amount(q, 349_900), S.amount(q + 1, 349_900)), (5717, 2000, 2001))      # 5.717 x 349.9 = 2 000.3783; 5.718 gives 2 000.7282

    def test_a_leak_is_told_from_days_that_go_both_ways(self):
        both = [9000, -11_000, 8000, -9000, 10_000, -12_000, 7000] * 5
        self.assertFalse(S.leak(both)); self.assertTrue(S.leak([x - 9000 for x in both])); self.assertFalse(S.leak([-9000] * 13))

    def test_the_last_cars_wait_rather_than_pass_the_limit(self):
        self.assertEqual(S.share_power(3000, [{"id": c, "most": 7400} for c in "abc"]), {"a": 1500, "b": 1500, "c": 0})
        self.assertEqual(S.share_power(20_000, [{"id": "a", "most": 3000}, {"id": "b", "most": 22_000}, {"id": "c", "most": 22_000}]), {"a": 3000, "b": 8500, "c": 8500})


    def test_two_readings_in_the_same_second_lose_no_energy(self):
        one = {"bands": [{"from_min": 0, "to_min": 0, "kwh": 42_000}], "minute": 0, "start": 0, "idle_minute": 0, "idle_free_s": 0}
        self.assertEqual(S.charge_bill([[100, 0], [100, 12_400]], one)["total"], 521)                       # 12.4 kWh at 0.42 = 5.208
        self.assertEqual(S.charge_bill([[100, 0], [7300, 9000], [7300, 11_000]], one)["total"], 462)        # 11 kWh at 0.42 = 4.62


class OnABasicPhone(unittest.TestCase):
    """core/station_phone.py: LynkStation by USSD, text or a call."""
    def test_the_vectors_are_current(self):
        import subprocess, sys
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "station_phone_vectors.py"), "--check"]).returncode, 0)

    def test_the_stations_own_figures_need_the_pin_and_every_page_fits_one_screen(self):
        sys_path = os.path.join(ROOT, "web"); from core import channels as C, station_phone as B
        words = {}
        for f in ("station", "pos", "shell"): words.update(json.load(open(os.path.join(sys_path, f, "strings.en.json"), encoding="utf-8")))
        d = json.load(open(os.path.join(ROOT, "contract", "vectors", "station-phone.v1.json"), encoding="utf-8")); seen = set()
        for c in d["cases"]:
            for a, b in zip(c["steps"], c["steps"][1:]):
                keys = {k for k, _ in b["page"]}; seen |= keys
                self.assertLessEqual(len(C.render(b["page"], words)), C.USSD_MAX, b["page"])
                if "fu_b_read" in keys and "fu_b_read" not in {k for k, _ in a["page"]} and "fu_b_line" not in {k for k, _ in a["page"]}: self.assertIn(b["input"], (d["pin"], d["duress"]))
        self.assertTrue({"fu_w_reading", "fu_b_code", "fu_b_address", "fu_o_cancelled"} <= seen)
        s = B.start(); s, _, act = B.step(s, "1", {"can": ["tanks"], "pin_ok": lambda t: False}); s, _, act = B.step(s, "0000", {"can": ["tanks"], "pin_ok": lambda t: False}); self.assertEqual((s["screen"], act), ("menu", None))


if __name__ == "__main__":
    unittest.main()
