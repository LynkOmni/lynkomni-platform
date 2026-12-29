"""Being served by video in LynkQueue: the same line, exactly two in the room, nothing recorded, off until a partner is signed."""
import json, unittest
from unittest import mock
from core import queue_video as V
from tests import test_queue as T

NOW = T.T0 + 60


class Video(unittest.TestCase):
    sync, give = T.QueueTests.sync, T.QueueTests.give
    def setUp(self):
        T.QueueTests.setUp(self); self.v = self.p.queue_video; on = mock.patch("people.queue_video.ready", lambda *a: (True, [])); on.start(); self.addCleanup(on.stop)
        self.v.switch(self.m, self.place, "GEN", True, self.boss)

    def phone(self):
        j = self.q.join(self.m, self.place, "GEN", "link", T.PHONE, now=T.T0); tk = self.k.issue("GEN", via="smartphone"); self.q.joined(j["join_id"], tk["ticket_id"]); self.sync(now=T.T0); return tk["ticket_id"]

    def test_the_cases_are_the_ones_on_file(self):
        with open(V.PATH, encoding="utf-8") as f: self.assertEqual(json.load(f), json.loads(json.dumps(V.vectors())))

    def test_a_visit_from_the_ask_to_the_minutes(self):
        tk = self.phone(); self.assertEqual(self.v.ask(tk), "video"); self.assertEqual(self.v.look(tk)["state"], "video"); self.assertIsNone(self.v.room(tk, NOW))
        self.k.counter_state(self.c1, "open", by=self.staff); self.k.call_next(self.c1); self.sync(now=NOW); codes = self.v.room(tk, NOW); self.assertEqual(set(codes), {"person", "counter"}); self.assertIsNone(self.v.room(tk, NOW + 5))
        self.assertEqual(self.v.enter(tk, "guess", "x", NOW), "no"); self.assertEqual(self.v.enter(tk, codes["counter"], "till", NOW), "in"); self.assertEqual(self.v.look(tk, NOW + 1)["state"], "waiting")
        self.assertEqual(self.v.enter(tk, codes["person"], "phone", NOW + 10), "in"); self.assertEqual(self.v.enter(tk, codes["person"], "other", NOW + 11), "other_device"); self.assertEqual(self.v.look(tk, NOW + 12)["state"], "open")
        self.k.served(self.c1); self.sync(now=NOW + 80); self.assertEqual(self.v.look(tk, NOW + 80)["state"], "over"); self.assertEqual(self.v.enter(tk, codes["person"], "phone", NOW + 81), "over")
        self.assertEqual(self.p.c.store.db.execute("select minutes from qv_visits").fetchall(), [(2,)]); self.assertEqual(self.v.report(self.m, self.place, self.boss), {"visits": None, "minutes_each": None})
        for x in codes.values(): self.assertNotIn(x, " ".join(self.p.c.store.db.iterdump()))

    def test_who_may_and_when(self):
        with self.assertRaises(PermissionError): self.v.switch(self.m, self.place, "GEN", False, self.staff)
        with self.assertRaises(ValueError): self.v.switch(self.m, self.place, "XXX", True, self.boss)
        t = self.k.issue("GEN")["ticket_id"]; self.sync(now=T.T0); self.assertEqual(self.v.ask(t), "no_phone")
        with mock.patch("people.queue_video.ready", lambda *a: (False, ["x"])): self.assertEqual(self.v.ask(self.phone()), "coming_soon")

    def test_the_wish_outlives_a_restart(self):
        from people.queue_video import QueueVideo
        tk = self.phone(); self.v.ask(tk); self.assertEqual(QueueVideo(self.p).look(tk)["state"], "video"); self.v.ask(tk, False); self.assertEqual(QueueVideo(self.p).look(tk)["state"], "in_person")

    def test_off_until_signed(self):
        from providers import ready
        self.assertFalse(ready("queue_video", "CM")[0]); self.assertTrue(ready("queue", "CM")[0])


if __name__ == "__main__": unittest.main()
