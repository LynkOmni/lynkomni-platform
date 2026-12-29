"""The timetable for map apps (LynkMotion, section 13): sent by one, published by another, fetched by anybody (Johnny's MOT-32)."""
import csv
import io
import subprocess
import sys
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from core import linefeed as F  # noqa: E402
from services.line_feed import LineFeed  # noqa: E402
from tools.linefeed_vectors import GOOD, bad  # noqa: E402
from services.platform import Platform  # noqa: E402

T = 1_796_000_000                    # 30 November 2026, 00:53 UTC


class TimetableForMapApps(unittest.TestCase):
    def setUp(s):
        s.p = Platform()
        s.L = s.p.line_feed
        s.assertIsInstance(s.L, LineFeed)

    def publish(s, m="lines", day="2026-12-01", book=GOOD):
        n = s.L.send(m, "ana", "manager", book, day)["n"]
        s.assertEqual(s.L.publish(m, "ben", "owner", n, T), {"ok": True})
        return n

    def test_one_sends_and_another_publishes(s):
        s.assertIsNone(s.L.feed("lines", now=T))
        n = s.L.send("lines", "ana", "manager", GOOD, "2026-12-01")["n"]
        s.assertIsNone(s.L.feed("lines", now=T))
        s.assertEqual(s.L.publish("lines", "ana", "manager", n, T)["why"], "same_person")
        for who in (lambda: s.L.send("lines", "dee", "driver", GOOD, "2026-12-01"), lambda: s.L.publish("lines", "dee", "driver", n, T)):
            s.assertRaises(PermissionError, who)
        s.assertTrue(s.L.publish("lines", "ben", "owner", n, T)["ok"])
        s.assertEqual(s.L.publish("lines", "ben", "owner", n, T)["why"], "already")
        s.assertEqual(s.L.send("lines", "ana", "manager", bad(lambda b: b["agency"].update(tz="")), "2026-12-01")["wrong"][0]["why"], "zone")
        old = s.L.send("lines", "ana", "manager", GOOD, "2026-11-29")["n"]
        s.assertEqual(s.L.publish("lines", "ben", "owner", old, T)["why"], "day")

    def test_the_file_opens_and_is_not_sent_twice(s):
        s.publish()
        got = s.L.feed("lines", now=T)
        with zipfile.ZipFile(io.BytesIO(got["data"])) as z:
            s.assertIsNone(z.testzip())
            times = list(csv.DictReader(io.StringIO(z.read("stop_times.txt").decode())))
            stops = list(csv.DictReader(io.StringIO(z.read("stops.txt").decode())))
        s.assertEqual([t["departure_time"] for t in times], ["08:00:00", "08:06:00", "08:11:00", "23:55:00", "24:07:00"])
        s.assertEqual([x["stop_id"] for x in stops], ["A", "B", "C"])
        s.assertIsNone(s.L.feed("lines", known=got["mark"], now=T)["data"])
        s.assertIsNone(s.L.feed("other", now=T))

    def test_the_newest_begun_timetable_counts(s):
        s.publish()
        s.publish(day="2026-12-10", book=bad(lambda b: b["lines"][0].update(name="New way")))
        text = lambda now: F.files(s.L._on("lines", now)[1]["book"], "")[2][1]
        s.assertNotIn("New way", text("2026-12-09"))
        s.assertIn("New way", text("2026-12-10"))

    def test_live_times_hold_no_place_and_no_person(s):
        s.publish()
        start = F.at("2026-12-01", 0, "Europe/Paris")
        now = start + 8 * 3600
        for x in ({"place": [1, 2]}, {"driver": "Eric"}, {"calls": [{"call": 1, "lat": 4}]}):
            s.assertRaises(ValueError, s.L.know, "lines", [{"run": "r1", "day": "2026-12-01", "heard": now, **x}], now)
        s.L.know("lines", [{"run": "r1", "day": "2026-12-01", "heard": now - 10, "calls": [{"call": 1, "arrive": now + 480}]}], now)
        first = s.L.live("lines", now)["data"]
        s.assertIn(b"r1|2026-12-01", first)
        s.L.know("lines", [{"run": "r1", "day": "2026-12-01", "heard": now - 60, "calls": [{"call": 1, "arrive": now}]}], now)
        s.assertEqual(s.L.live("lines", now)["data"], first)                                     # the older word came late
        s.assertNotIn(b"r1|", s.L.live("lines", now + 600)["data"])                              # ten minutes of silence: nothing is said
        s.assertIsNone(s.L.live("other", now))

    def test_the_vectors_are_fresh(s):
        s.assertEqual(subprocess.run([sys.executable, str(ROOT / "tools/linefeed_vectors.py"), "--check"], capture_output=True).returncode, 0)


if __name__ == "__main__":
    unittest.main()
