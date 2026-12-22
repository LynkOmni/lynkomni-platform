"""The shared location core (LOCATION UPDATE, master blueprint section 91; catalog/location.v1.json, core/location.py)."""
import contextlib
import io
import math
import random
import unittest

from core import location as L
from tools import location_vectors as V

NOW = V.NOW
BASE = (4_050_000, 9_700_000)


def fix(seq, t, north_m=0, acc=5, **more):
    """A position north_m metres north of the base: at this latitude one metre is 9.0434 micro-degrees (110 577 m a degree)."""
    return dict({"device": "d", "seq": seq, "t": NOW - 20_000 + t, "lat": BASE[0] + round(north_m * 1_000_000 / 110_577), "lon": BASE[1], "acc_m": acc}, **more)


def kept(fixes, kind="vehicle"):
    return L.join(fixes, kind, NOW, 86_400)["kept"]


class Location(unittest.TestCase):
    def test_register_port_and_vectors_are_current(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = V.main(["--check"])
        self.assertEqual(code, 0, out.getvalue())

    def test_distances_match_the_known_earth(self):
        # One degree along the equator is a x pi / 180 = 6 378 137 x 0.0174532925 = 111 319.49 m.
        self.assertEqual(L.distance_mm((0, 0), (0, 1_000_000)) // 10, 11_131_949)
        # One degree of latitude at the equator is 110 574.4 m on the WGS 84 ellipsoid (to a metre).
        self.assertAlmostEqual(L.distance_m((-500_000, 0), (500_000, 0)), 110_574, delta=1)
        # Half way round the mean sphere is pi x 6 371 008.771 = 20 015 114.35 m.
        self.assertAlmostEqual(L.distance_m((90_000_000, 0), (-90_000_000, 0)), 20_015_114, delta=1)
        g = random.Random(5)
        for _ in range(200):
            a = (g.randrange(-80_000_000, 80_000_000), g.randrange(-180_000_000, 180_000_000))
            b = (g.randrange(-80_000_000, 80_000_000), g.randrange(-180_000_000, 180_000_000))
            p, q, d = (math.radians(x / 1e6) for x in (a[0], b[0], b[1] - a[1]))
            want = 2 * 6_371_008.771 * math.asin(math.sqrt(math.sin((q - p) / 2) ** 2 + math.cos(p) * math.cos(q) * math.sin(d / 2) ** 2))
            self.assertAlmostEqual(L.distance_mm(a, b) / 1000, want, delta=0.02)

    def test_a_customer_and_support_never_get_a_position_and_a_child_is_never_kept(self):
        for viewer in ("customer", "customer_served", "support", "staff", "partner"):
            for subject in L.REG["subjects"]:
                self.assertNotEqual(L.may_see(viewer, subject, serving=True, share_on=True), "position")
        self.assertEqual(L.may_see("customer_served", "asset", serving=True), "trip_share")
        self.assertEqual(L.may_see("customer_served", "asset"), "nothing")
        self.assertEqual(L.may_see("share_grantee", "person"), "nothing")
        self.assertEqual(L.may_store("child", owned=True, consent=True, on_shift=True, share_on=True), "never")
        self.assertEqual(L.may_store("worker", consent=True), "off_shift")
        self.assertEqual(L.may_store("worker", on_shift=True), "no_consent")

    def test_late_and_repeated_positions_give_the_same_trip(self):
        run = [fix(i, i * 30, i * 300) for i in range(11)]                      # 300 m each 30 s = 10 m/s, ten steps
        shuffled = run[6:] + run[:6] + run[3:5]
        random.Random(1).shuffle(shuffled)
        a, b = L.trips(kept(run), "vehicle"), L.trips(kept(shuffled), "vehicle")
        self.assertEqual(a, b)
        # The first position has no speed yet, so the trip starts at the second: nine steps of 300 m = 2 700 m in 270 s.
        self.assertAlmostEqual(a[0]["distance_m"], 2_700, delta=1)
        self.assertEqual((a[0]["duration_s"], a[0]["open"]), (270, True))

    def test_a_delivery_round_is_worked_out_by_hand(self):
        s = dict(speed_mms=10_000, engine_on=True)
        still = dict(speed_mms=0, engine_on=True)
        f = [fix(0, 0, 0, **s), fix(1, 60, 600, **s), fix(2, 120, 1200, **s),            # 1 200 m
             fix(3, 180, 1203, **still), fix(4, 270, 1198, **still),                     # a stop from 120 to 270 = 150 s
             fix(5, 330, 1800, **s), fix(6, 390, 2400, **s),                             # 1 200 m more, last move at 390
             fix(7, 450, 2402, **still), fix(8, 700, 2399, **still), fix(9, 1000, 2400, speed_mms=0)]
        got = L.trips(kept(f), "vehicle")
        self.assertEqual(len(got), 1)
        t = got[0]
        self.assertEqual((t["end"] - t["start"], t["stops"], t["stopped_s"], t["idle_s"], t["gaps"], t["open"]), (390, 1, 150, 150, 0, False))
        self.assertAlmostEqual(t["distance_m"], 2_400, delta=1)
        # The engine ran while standing from 180 to 270 (90 s, under a stop's length) and from 450 to 700 (250 s).
        self.assertEqual([x["s"] for x in L.idling(kept(f), "vehicle")], [250])

    def test_a_parked_unit_that_drifts_makes_no_trip(self):
        g = random.Random(3)
        f = [fix(i, i * 10, g.randrange(-9, 10), acc=12) for i in range(200)]
        self.assertEqual(L.trips(kept(f), "vehicle"), [])

    def test_a_stray_position_never_moves_a_zone_and_a_real_new_place_is_accepted(self):
        zone = {"shape": "circle", "lat": BASE[0], "lon": BASE[1], "radius_m": 500}
        f = [fix(0, 0), fix(1, 60), fix(2, 120, 900_000), fix(3, 180), fix(4, 240)]
        k = kept(f)
        self.assertEqual([x["state"] for x in k], ["ok", "ok", "jump", "ok", "ok"])
        self.assertEqual(L.zone_moves(k, zone), [])
        f = [fix(0, 0), fix(1, 60)] + [fix(i, i * 60, 900_000) for i in range(2, 7)]
        k = kept(f)
        self.assertEqual([x["state"] for x in k], ["ok", "ok", "jump", "jump", "ok", "ok", "ok"])
        self.assertEqual([m["what"] for m in L.zone_moves(k, zone)], ["left"])
        one_out = [fix(0, 0), fix(1, 60), fix(2, 120, 700), fix(3, 180), fix(4, 240)]
        self.assertEqual(L.zone_moves(kept(one_out), zone), [], "one position outside is not leaving")

    def test_a_stay_too_long_is_told_once_a_visit(self):
        zone = {"shape": "circle", "lat": BASE[0], "lon": BASE[1], "radius_m": 500}
        got = L.zone_moves(kept([fix(i, i * 300) for i in range(12)]), zone, 1200)
        self.assertEqual([m["what"] for m in got], ["stayed_too_long"])
        self.assertEqual(got[0]["t"], NOW - 20_000 + 1500)

    def test_battery_and_silence(self):
        self.assertEqual([L.battery_says(a, b) for a, b in ((25, 20), (20, 19), (12, 9), (7, 5), (5, 4), (30, 4))],
                         ["warn_20", None, "warn_10", "last_message", None, "last_message"])
        self.assertEqual(L.silence(NOW - 899, 60, NOW), "reporting")
        self.assertEqual(L.silence(NOW - 900, 60, NOW), "silent")
        self.assertEqual(L.silence(NOW - 900, 60, NOW, 5), "battery")
        self.assertEqual(L.report_every("free", False, 5, sos=True), 1)

    def test_every_location_plan_says_how_long_history_is_kept(self):
        from services import billing
        for fam in billing.MOTION_FAMILIES + ("lynktrace", "lynkguard"):
            self.assertTrue(all("history_days" in t for t in billing.FEATURES[fam]), fam)
        self.assertEqual(L.keep_days(1095, 365), 365)


if __name__ == "__main__":
    unittest.main()
