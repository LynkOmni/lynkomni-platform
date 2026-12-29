"""An answer that goes out later, a chat put aside and a task from a message, in the cloud (core/chat_later.py, services/chat_world.py). Sample people only."""
import unittest

from core import chat_later as T
from services.platform import Platform

NOON = 29_970_000 // 1440 * 1440 + 720


class Later(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); w = self.w = self.p.chat_world; self.p.billing.set_plan("shop", "lynkchat", "max"); link = w.add_link("shop", "window", "Window")["id"]
        self.g = w.scan("shop", link, "phone-1", "en", NOON)["guest"]; self.c = w.guest_write(self.g, "1", "Is my order ready?", NOON)["conv"]; w.staff("shop", "ama", True, NOON); w.staff("shop", "ben", True, NOON)

    def says(self): return [m["text"] for m in self.w.read("shop", self.c)]

    def test_it_goes_out_once_at_its_time_and_answers_the_customer(self):
        w = self.w; self.assertEqual(w.answer_later("shop", self.c, "a1", "ama", "It is ready now", NOON + 60, NOON), {"ok": True, "at": NOON + 60}); self.assertTrue(w.answer_later("shop", self.c, "a1", "ama", "It is ready now", NOON + 60, NOON)["again"])
        self.assertEqual(w.answer_later("shop", self.c, "a2", "ben", "Yes", NOON + 90, NOON)["why"], "one"); self.assertEqual(w.later_tick(NOON + 59), 0); self.assertEqual(w.later_tick(NOON + 60), 1); self.assertEqual(w.later_tick(NOON + 61), 0)
        self.assertEqual(self.says(), ["Is my order ready?", "It is ready now"]); self.assertTrue(w.read("shop", self.c)[0]["answered"])

    def test_it_stops_when_the_customer_writes_first(self):
        w = self.w; w.answer_later("shop", self.c, "a1", "ama", "Still packing", NOON + 60, NOON); w.guest_write(self.g, "2", "I have it, thank you", NOON + 5); self.assertEqual(w.later_tick(NOON + 6), 0)
        got = w.later("shop", "ama")[0]; self.assertEqual((got["state"], got["why"], got["text"]), ("stopped", "customer", ""), "the words of an answer that is not sent do not stay"); w.later_tick(NOON + 99); self.assertNotIn("Still packing", self.says())

    def test_it_stops_when_a_colleague_answers_or_the_writer_leaves(self):
        w = self.w; w.answer_later("shop", self.c, "a1", "ama", "Soon", NOON + 60, NOON); w.answer("shop", self.c, "b1", "ben", "Yes, it is", NOON + 1); w.later_tick(NOON + 60); self.assertEqual(w.later("shop", "ben")[0]["why"], "answered")
        w.answer_later("shop", self.c, "a2", "ama", "Anything else?", NOON + 90, NOON + 61); w.staff("shop", "ama", False, NOON + 62); w.later_tick(NOON + 90); self.assertEqual([x["why"] for x in w.later("shop", "ben")], ["answered", "left"]); self.assertEqual(w.later("shop", "ama"), [])

    def test_never_at_night(self):
        night = NOON + 10 * 60                                                                                                   # 22:00, inside 21:00 to 08:00
        self.assertEqual(T.by_day(night, 0), NOON + 20 * 60, "08:00 the next morning"); self.assertEqual(self.w.answer_later("shop", self.c, "a1", "ama", "Good evening", night, NOON)["at"], NOON + 20 * 60)
        self.assertEqual(T.by_day(night, -120), night, "20:00 on their clock")

    def test_put_aside_until_its_time_or_until_the_customer_writes(self):
        w = self.w; self.assertTrue(w.put_aside("shop", self.c, "ama", NOON + 600, NOON)["ok"]); self.assertEqual(len(w.aside("shop", "ben", NOON + 1)), 1); w.guest_write(self.g, "2", "Hello?", NOON + 2); self.assertEqual(w.aside("shop", "ben", NOON + 3), [])
        w.put_aside("shop", self.c, "ama", NOON + 600, NOON + 4); self.assertEqual(w.aside("shop", "ama", NOON + 600), []); self.assertEqual(w.put_aside("shop", self.c, "ama", NOON, NOON)["why"], "past"); self.assertEqual(w.put_aside("shop", self.c, "eve", NOON + 9, NOON)["why"], "role")

    def test_a_task_belongs_to_someone_who_works_here_and_goes_with_the_chat(self):
        w, day = self.w, NOON // 1440; ref = w.read("shop", self.c)[0]["ref"]; self.assertEqual(w.task("shop", self.c, ref, "ama", "eve", "Call", day, day)["why"], "person"); n = w.task("shop", self.c, ref, "ama", "ben", "Call back", day + 1, day)["id"]
        w.task("shop", self.c, ref, "ama", "ama", "Pack it", day, day); self.assertEqual([t["text"] for t in w.tasks("shop", "ben")], ["Pack it", "Call back"]); self.assertTrue(w.task_done("shop", n, "ben")["ok"]); self.assertFalse(w.task_done("shop", n, "ben")["ok"])
        w.answer_later("shop", self.c, "a1", "ama", "Soon", NOON + 60, NOON); w.forget("shop", self.c); self.assertEqual((w.tasks("shop", "ben"), w.later("shop", "ben")), ([], [])); self.assertEqual(w.later_tick(NOON + 60), 0)


if __name__ == "__main__":
    unittest.main()
