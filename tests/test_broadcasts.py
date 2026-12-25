"""Ships and aircraft on the open radio (section 7B; core/broadcasts.py, catalog/broadcasts.v1.json)."""
import unittest

from core import broadcasts as B
from services.movement_partners import SandboxTransportData
from tools import broadcasts_vectors as V


class Broadcasts(unittest.TestCase):
    def test_the_register_and_its_copies_agree(self):
        self.assertEqual(V.main(["--check"]), 0)

    def test_two_published_messages_read_as_everyone_reads_them(self):
        one = B.read("ais", V.SEATTLE, 1)["heard"][0]
        self.assertEqual((one["id"], one["lat"], one["lon"], one["course_cdeg"], one["status"]), ("477553000", 47582833, -122345833, 5100, "moored"))
        self.assertEqual(B.read("ais", V.EVER, 1)["heard"], [{"kind": "vessel", "id": "351759000", "t": 1, "name": "EVER DIADEM"}])

    def test_a_place_that_is_not_known_is_never_shown_as_one(self):
        gone = V.sentence(V.bits((1, 6), (0, 2), (675000123, 30), (0, 4), (0, 8), (1023, 10), (0, 1), (108_600_000, 28), (54_600_000, 27), (3600, 12), (511, 9), (60, 6), (0, 25)))
        self.assertEqual(B.read("ais", gone, 1)["heard"], [{"kind": "vessel", "id": "675000123", "t": 1, "status": "under_way"}])

    def test_the_partner_answers_in_the_same_formats(self):
        p = SandboxTransportData()
        for kind in ("vessel", "aircraft"):
            source, text = p.around(kind, 1_000_000, 2_000_000, 3_000_000, 4_000_000)
            got = B.read(source, text, 9)
            self.assertEqual((len(got["heard"]), got["bad"], got["heard"][0]["kind"]), (1, [], kind))
        self.assertEqual((got["heard"][0]["lat"], got["heard"][0]["lon"]), (2_000_000, 3_000_000))
        with self.assertRaises(ValueError):
            p.around("person", 1, 2, 3, 4)


if __name__ == "__main__":
    unittest.main()
