"""Any tracker, one adapter (section 7B; core/tracker_in.py, catalog/trackers.v1.json) into the position store."""
import json
import unittest

from core import tracker_in as T
from services.movement_partners import SandboxVehicleData
from services.platform import Platform
from tools import trackers_vectors

NOW = 1_798_100_400
CSV = "lat,lon,time,speed\n" + "\n".join(f"-1.94,{30.06 + i / 1000:.3f},{NOW - 300 + i * 30},40" for i in range(5))


class TrackerIn(unittest.TestCase):
    def setUp(self):
        self.p = Platform()
        self.p.register("m1", "RW")
        self.s = self.p.location
        self.u = self.s.add_unit("m1", "asset", "vehicle", NOW)["unit"]
        self.s.add_device("m1", self.u, "t1")

    def test_the_register_and_its_copies_agree(self):
        self.assertEqual(trackers_vectors.main(["--check"]), 0)

    def test_a_file_sent_twice_is_kept_once_and_unread_lines_are_counted(self):
        self.assertEqual(self.s.receive_raw("m1", "t1", "csv", CSV + "\nnorth,1,2,3", now=NOW), {"kept": 5, "refused": {"no_place": 1}})
        self.assertEqual(self.s.receive_raw("m1", "t1", "csv", CSV, now=NOW), {"kept": 0, "refused": {"repeated": 5}})
        self.assertEqual(len(self.s.look("m1", "a", "owner", self.u, NOW - 999, NOW, NOW)), 5)

    def test_a_device_nobody_added_and_a_person_off_shift_send_nothing_in(self):
        with self.assertRaises(PermissionError):
            self.s.receive_raw("m1", "stranger", "csv", CSV, now=NOW)
        w = self.s.add_unit("m1", "worker", "person", NOW)["unit"]
        self.s.add_device("m1", w, "w1")
        self.assertEqual(self.s.receive_raw("m1", "w1", "csv", CSV, now=NOW)["kept"], 0)

    def test_the_makers_data_comes_the_same_way_and_ends_with_the_owners_consent(self):
        v = SandboxVehicleData()
        link = v.link("car-1", "consent-1")["link_id"]
        text, how = v.readings(link)
        self.assertEqual(self.s.receive_raw("m1", "t1", "fields", text, how, now=NOW)["kept"], 1)
        v.unlink(link)
        with self.assertRaises(PermissionError):
            v.readings(link)

    def test_unknown_sources_fields_and_units_are_refused(self):
        for source, how in (("fax", {}), ("fields", {"names": {"plate": "x"}}), ("fields", {"names": {}, "speed": "parsec"})):
            with self.assertRaises(ValueError):
                T.read(source, "d", json.dumps({}), how)


if __name__ == "__main__":
    unittest.main()
