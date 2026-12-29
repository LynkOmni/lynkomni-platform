"""LynkAttend on LynkMap (link attend-map): the door of a place of work and whether a door device stands at it; no position is ever kept."""
import json, unittest
from core import attend_place as D
from tests import test_attendance as T


class Place(unittest.TestCase):
    setUp = T.AttendanceTests.setUp

    def test_the_cases_are_the_ones_on_file(self):
        with open(D.PATH, encoding="utf-8") as f: self.assertEqual(json.load(f), json.loads(json.dumps(D.vectors())))

    def test_a_door_is_put_by_a_manager_and_reaches_the_door_device(self):
        a, place = self.a, self.a.db.execute("select place from at_devices where device_id=?", (self.dev,)).fetchone()[0]
        self.assertIsNone(a.door_pack(self.dev)["door"]); a.set_door(self.m, place, self.boss, (4_051_100, 9_767_900), 40)
        self.assertEqual(a.door_pack(self.dev)["door"], {"at": (4_051_100, 9_767_900), "radius_m": 40})
        with self.assertRaises(PermissionError): a.set_door(self.m, place, "somebody", (0, 0), 40)
        for at, r in (((0, 0), 5), ((91_000_000, 0), 40)):
            with self.assertRaises(ValueError): a.set_door(self.m, place, self.boss, at, r)

    def test_only_the_answer_is_kept_and_a_locked_device_is_refused(self):
        a = self.a; self.assertEqual([x["says"] for x in a.door_devices_say(self.m, self.boss)], [None]); a.door_device_says(self.dev, "away", now=9)
        self.assertEqual([(x["says"], x["at"]) for x in a.door_devices_say(self.m, self.boss)], [("away", 9)]); self.assertEqual([c[1] for c in a.db.execute("pragma table_info(at_door_says)")], ["device_id", "merchant", "says", "at"])
        with self.assertRaises(ValueError): a.door_device_says(self.dev, "4.05, 9.76")
        with self.assertRaises(PermissionError): a.door_devices_say(self.m, "somebody")
        a.lock_device(self.m, self.dev, self.boss)
        with self.assertRaises(PermissionError): a.door_device_says(self.dev, "there")


if __name__ == "__main__": unittest.main()
