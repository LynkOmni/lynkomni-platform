"""Sending without a network (blueprint section 49; core/location_send.py, services/location_send.py)."""
import hashlib
import json
import os
import unittest
from unittest import mock

from core import location_send as LS
from services.location import DAY
from services.location_send import seal_batch
from services.platform import Platform
from services.sealing import seal
from tools import location_send_vectors as V

T = 1_800_000_000
LAT, LON = 4_050_123, 9_700_456


def recs(n, first=1, t=T, **more):
    return [dict({"seq": first + i, "t": t + i * 60, "lat": LAT + i * 3000, "lon": LON, "acc_m": 5}, **more) for i in range(n)]


class Sending(unittest.TestCase):
    def setUp(self):
        off = mock.patch.dict(os.environ)
        off.start()
        self.addCleanup(off.stop)
        os.environ.pop("LYNK_MODE", None)                          # as in real use: a way waits for its signed partner
        self.p = Platform()
        self.p.register("m1", "RW")
        self.s, self.calls = self.p.sending, []
        self.s.on_alert = lambda *a: self.calls.append(a)

    def unit(self, device="t1", subject="asset", kind="vehicle"):
        u = self.p.location.add_unit("m1", subject, kind, T)["unit"]
        return u, self.s.add_device("m1", u, device)

    def seen(self, u, now=T + 9000):
        return self.p.location.look("m1", "o", "owner", u, T - DAY, now, now)

    def test_files_are_current(self):
        self.assertEqual(V.main(["--check"]), 0)
        broken = json.loads(json.dumps(LS.SEND))
        broken["kinds"].append("safe_stop")
        self.assertTrue(V.problems(broken))

    def test_late_records_join_once_and_the_device_lets_go_of_what_is_settled(self):
        u, k = self.unit()
        b = seal_batch(k["key"], k["cloud"], "t1", recs(5), T + 7200)
        r = self.s.receive_batch(b, "network", T + 7200)
        self.assertEqual((r["kept"], r["settled"]), (5, [1, 2, 3, 4, 5]))
        again = self.s.receive_batch(b, "mesh", T + 7300)          # the answer was lost, and another phone carried the same upload too
        self.assertEqual((again["kept"], again["refused"], again["settled"]), (0, {"repeated": 5}, [1, 2, 3, 4, 5]))
        self.assertEqual({x["via"] for x in self.seen(u)}, {"network"})
        self.assertNotIn(str(LAT), json.dumps(self.p.c.store.since("m1"), default=str))

    def test_a_wrong_device_clock_is_put_right_only_over_a_direct_network(self):
        u, k = self.unit()
        ahead = recs(2, clock="device", t=T + 3600)                # the clock is one hour ahead
        over = self.s.receive_batch(seal_batch(k["key"], k["cloud"], "t1", ahead, T + 3700), "mesh", T + 100)
        self.assertEqual((over["kept"], over["settled"]), (0, []), "it waits on the device for a network")
        self.s.receive_batch(seal_batch(k["key"], k["cloud"], "t1", ahead, T + 3700), "network", T + 100)
        self.assertEqual([x["t"] for x in self.seen(u)], [T, T + 60])

    def test_a_phone_nearby_carries_it_without_reading_it(self):
        u, k = self.unit()
        box, r = seal_batch(k["key"], k["cloud"], "t1", recs(3), T + 200), self.s.relay(now=lambda: T + 300)
        h = hashlib.sha256(box).hexdigest()
        self.assertEqual(r.submit("boat-2", "t1", h, box)["state"], "queued")
        self.assertEqual((r.ui_state(h), str(LAT).encode() in box), ("sent", False))
        r.forward(lambda b: b)
        self.assertEqual((r.ui_state(h), len(self.seen(u))), ("accepted", 3))
        bad = box[:-1] + bytes([box[-1] ^ 1]); hb = hashlib.sha256(bad).hexdigest()
        r.submit("boat-2", "t1", hb, bad); r.forward(lambda b: b)
        self.assertEqual(r.ui_state(hb), "failed")
        self.assertEqual(r.submit("boat-2", "t1", "x", b'{"lat": 1}')["state"], "refused")

    def test_only_the_device_itself_is_believed(self):
        u, k = self.unit()
        _, other = self.unit("t2")
        with self.assertRaises(PermissionError):
            self.s.receive_batch(seal_batch(other["key"], k["cloud"], "t1", recs(1), T), "network", T)
        self.p.location.drop_device("m1", u, "t1")
        with self.assertRaises(PermissionError):
            self.s.receive_batch(seal_batch(k["key"], k["cloud"], "t1", recs(1), T), "network", T)

    def test_one_text_carries_two_places_sealed_and_waits_for_its_partner(self):
        u, k = self.unit()
        a = recs(2, speed_mms=13_900)
        text = LS.to_text(seal(LS.pack(k["key"], "t1", "position", a[::-1], 55), k["cloud"]))
        self.assertLessEqual(len(text), 160)
        self.assertNotIn("text", self.s.ways_open("m1"))
        with self.assertRaises(PermissionError):
            self.s.receive_small(text, "text", T + 100)
        with mock.patch.dict(os.environ, LYNK_MODE="sandbox"):
            r = self.s.receive_small(text, "text", T + 100)
        self.assertEqual((r["kept"], r["battery"], [(x["seq"], x["lat"], x["speed_mms"], x["via"]) for x in self.seen(u)]), (2, 55, [(1, LAT, 13_900, "text"), (2, LAT + 3000, 13_900, "text")]))

    def test_an_sos_goes_every_way_is_raised_once_and_needs_no_place_or_plan(self):
        u, k = self.unit("w1", "worker", "person")                 # never agreed and not on shift: no position may be kept
        msg = seal(LS.pack(k["key"], "w1", "sos", recs(1, first=9)), k["cloud"])
        with mock.patch.dict(os.environ, LYNK_MODE="sandbox"):
            self.assertIn("satellite_tracker", self.s.ways_open("m1", "sos"))
            self.assertNotIn("satellite_tracker", self.s.ways_open("m1", "position"))
            one = self.s.receive_small(msg, "satellite_phone", T + 5)
            two = self.s.receive_small(LS.to_text(msg), "text", T + 60)
            bare = self.s.receive_small(seal(LS.pack(k["key"], "w1", "sos", [{"seq": 10, "t": T + 30}]), k["cloud"]), "satellite_phone", T + 90)
        self.assertEqual((one["raised"], one["kept"], one["refused"]), (True, 0, {"no_consent": 1}))
        self.assertEqual((two["raised"], bare["raised"], bare["kept"]), (False, True, 0))
        self.assertEqual(self.calls, [("m1", u, "sos", T), ("m1", u, "sos", T + 30)])
        self.assertEqual(LS.ways("sos", ["mesh", "text", "satellite_phone"]), ["mesh", "text", "satellite_phone"])
        self.assertEqual(LS.ways("position", ["mesh", "text"]), ["mesh"])
        for never in LS.SEND["never"]:
            with self.assertRaises(ValueError):
                LS.ways(never, ["network"])

    def test_broadcasts_fill_only_the_silence_of_the_businesss_own_ship(self):
        u, k = self.unit("v1", "asset", "vessel")
        van, _ = self.unit("t9")
        self.s.receive_batch(seal_batch(k["key"], k["cloud"], "v1", recs(2), T + 100), "network", T + 100)
        rows = [{"t": T + d, "lat": LAT, "lon": LON, "acc_m": 20} for d in (60, 900, 960, 3000)]     # own positions at 0 and 60 s: free from 960 s on
        with self.assertRaises(PermissionError):
            self.s.receive_broadcast("m1", u, "sample", rows, T + 4000)
        self.p.billing.set_plan("m1", "lynkguard", "max")
        with mock.patch.dict(os.environ, LYNK_MODE="sandbox"):
            r = self.s.receive_broadcast("m1", u, "sample", rows, T + 4000)
            with self.assertRaises(ValueError):
                self.s.receive_broadcast("m1", van, "sample", rows, T + 4000)
        self.assertEqual((r["kept"], r["own_first"]), (2, 2))
        self.assertEqual([x["via"] for x in self.seen(u)], ["network", "network", "broadcast", "broadcast"])

    def test_a_full_device_never_lets_go_of_a_call_for_help(self):
        q = [{"seq": i, "kind": "sos" if i in (3, 5) else "position"} for i in range(40)]
        stay, gone = LS.let_go(q, 10)
        self.assertEqual(len(stay) + gone, 40)
        self.assertTrue({0, 3, 5, 39} <= {x["seq"] for x in stay})


if __name__ == "__main__":
    unittest.main()
