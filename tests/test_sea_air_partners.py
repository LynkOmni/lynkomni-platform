"""The weather and drone zone partners of LynkMotion Sea and Air (LOCATION UPDATE, section 7B; services/movement_partners.py)."""
import unittest

import providers
from core import regions
from services import movement_partners as M


class SeaAirPartners(unittest.TestCase):
    def test_both_parts_stay_off_until_a_partner_is_signed(self):
        for part in ("weather_data", "drone_zones"):
            self.assertIn(part, regions.SERVICES)
            self.assertFalse(regions.DEFAULT_FLAGS[part])
            self.assertFalse(providers.ready(part, "RW")[0])
            item = next(i for i in providers.items() if i["id"] == part)
            self.assertEqual((item["status"], item["who_pays"]), ("sandbox", "user"))

    def test_the_sample_weather_is_labelled_and_whole(self):
        w = M.SandboxWeather()
        self.assertEqual(w.forecast([], 0, 3600)["reason"], "nothing_asked")
        self.assertEqual(w.forecast([(91_000_000, 0)], 0, 3600)["reason"], "place")
        f = w.forecast([(0, 0), (0, 500_000)], 1000, 1000 + 2 * 3600 + 1)
        self.assertEqual((f["source"], f["status"], len(f["hours"])), ("Sample", "sandbox", 4))
        self.assertTrue(all(isinstance(v, int) for h in f["hours"] for v in h.values()))
        self.assertEqual(len(w.forecast([(0, 0)], 0, 1000 * 3600)["hours"]), 73)

    def test_the_sample_zone_is_labelled_and_inside_the_box(self):
        z = M.SandboxDroneZones()
        self.assertEqual(z.zones(10, 0, 5, 20)["reason"], "box")
        a = z.zones(0, 0, 20_000, 40_000)
        self.assertEqual((a["source"], a["status"]), ("Sample", "sandbox"))
        self.assertEqual((a["zones"][0]["zone"]["lat"], a["zones"][0]["zone"]["lon"]), (10_000, 20_000))


if __name__ == "__main__":
    unittest.main()
