"""Cold goods in LynkStock (67.3; services/cold_goods.py)."""
import unittest

from services.platform import Platform

T = 1_800_000_000


class Cold(unittest.TestCase):
    def setUp(self):
        self.p = Platform()
        for m in ("m1", "m2"):
            self.p.register(m, "RW")
            self.p.billing.set_plan(m, "lynkstock", "pro")
        self.c = self.p.cold
        self.c.set_place("m1", "f1", "Milk fridge", 20, 80, 600, "owner", T)          # 2 to 8 degrees; a door may stay open ten minutes

    def told(self):
        return [e["payload"]["detail"]["what"] for e in self.p.c.store.since("m1") if e["type"] == "AlertSent"]

    def go(self, *rows):
        for t, d in rows:
            self.c.read("m1", "f1", [{"t": T + t, "d": d}], T + t)
            self.p.flow.tick("minutely", ["m1"], now=T + t)

    def test_an_open_door_is_not_an_alarm_and_a_crossing_is_told_once(self):
        self.go((0, 40), (300, 95), (600, 60))
        self.assertEqual(self.told(), [])
        self.go((900, 90), (1200, 96), (1499, 99))
        self.assertEqual((self.told(), self.c.look("m1", "f1", T + 1499)["says"]), ([], "door"), "599 seconds outside")
        self.go((1500, 99), (1800, 110), (2100, 79), (2400, 120), (2700, 50), (3000, 19), (3600, 10))
        self.assertEqual(self.told(), ["outside", "outside"], "told at 600 s outside, then again after it was well: too cold for 600 s")
        self.assertEqual(self.c.look("m1", "f1", T + 3600)["since"], T + 3000)

    def test_a_silent_sensor_is_told_and_never_counts_as_cold(self):
        self.go((0, 40))
        self.p.flow.tick("minutely", ["m1"], now=T + 1800)
        self.assertEqual(self.told(), [])
        for t in (1860, 1920, 9000):
            self.p.flow.tick("minutely", ["m1"], now=T + t)
        self.assertEqual(self.told(), ["silent"])
        self.go((9060, 40))
        self.assertEqual(self.c.look("m1", "f1", T + 9060)["says"], "inside")

    def test_the_inspectors_record_is_worked_from_the_readings_alone(self):
        self.c.read("m1", "f1", [{"t": T + t, "d": d} for t, d in ((600, 90), (0, 40), (300, 85), (900, 70), (3000, 30), (3000, 99))] + [{"t": T + 1, "d": 4.5}, {"t": T + 9999, "d": 5}], T + 3000)
        r = self.c.report("m1", "f1", T, T + 3000)
        # outside from 0 to 900: 40 -> 85 (300 s), 85 -> 90 (300 s), 90 -> 70 (300 s); 900 to 3000 is 2 100 s, more than 1 800 s: a gap
        self.assertEqual((r["readings"], r["lowest"], r["highest"], r["outside_s"], r["gaps"]), (5, 30, 90, 900, [{"from": T + 900, "to": T + 3000}]))
        self.assertNotIn("verdict", r)

    def test_only_the_business_itself_and_only_a_manager_sets_limits(self):
        with self.assertRaises(PermissionError):
            self.c.set_place("m1", "f2", "Freezer", -250, -180, 0, "cashier", T)
        for low, high, name in ((80, 20, "a"), (2.0, 8, "a"), (1, 2, " ")):
            with self.assertRaises(ValueError):
                self.c.set_place("m1", "f2", name, low, high, 0, "owner", T)
        with self.assertRaises(KeyError):
            self.c.look("m2", "f1", T)


if __name__ == "__main__":
    unittest.main()
