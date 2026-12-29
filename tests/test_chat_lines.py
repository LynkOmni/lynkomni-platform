"""LynkChat's phone lines in the cloud (CHAT 37; core/chat_lines.py, services/chat_world.py phone_*): one fair order, a call back that keeps
its place, a request to write in the chat, and a record that never says who called."""
import json
import unittest

from core import chat_lines as L
from services.platform import Platform

MON = 1_799_661_600                                                                  # a Monday, 10:00 UTC
CAL = {"id": "shop", "offset": 0, "days": [1, 2, 3, 4, 5], "open": 480, "close": 1020, "holidays": []}


class PhoneLines(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.w = self.p.chat_world; self.p.billing.set_plan("shop", "lynkchat", "max")
        self.assertTrue(self.w.phone_line("shop", "manager", "main", "Orders", CAL, ["ama", "ben"], 3)["ok"])

    def come(self, who, at, ref=None): return self.w.phone_come("shop", "main", who, ref or f"{who}-{at}", at)
    def step(self, step, at, **k): return self.w.phone_step("shop", step, at, **k)

    def test_first_come_first_helped_and_the_next_call_rings_at_once(self):
        self.w.phone_sign("shop", "ama", True, MON); a = self.come("jane", MON); self.assertEqual((a["go"], a["rings"]), ("wait", [[a["id"], "ama"]]))
        b, c = self.come("paul", MON + 5), self.come("rose", MON + 6); self.assertEqual((b["place"], c["place"], c["about"]), (1, 2, None)); self.assertTrue(self.step("answer", MON + 8, call=a["id"], who="ama")["ok"])
        self.assertEqual(self.step("end", MON + 60, call=a["id"])["rings"], [], "a moment to write the notes"); self.assertEqual([list(x) for x in self.step("ready", MON + 70, who="ama")["rings"]], [[b["id"], "ama"]])

    def test_nobody_ever_rings_into_nothing(self):
        self.assertEqual(self.come("jane", MON)["why"], "nobody"); self.w.phone_sign("shop", "ama", True, MON); self.assertEqual(self.come("jane", MON + 8 * 3600)["why"], "closed"); self.assertEqual(self.come("jane", MON + 5 * 86400)["why"], "closed")
        for n in range(4): self.come(f"c{n}", MON + 1)
        self.assertEqual(self.come("late", MON + 2)["why"], "full"); r = self.w.phone_tick("shop", MON + 60); self.w.phone_tick("shop", MON + 120)       # Ama left her desk: two rings nobody took, then the line is empty
        self.assertEqual(self.w.phone_report("shop", "main", 0, MON + 999)["open"], 0, r)

    def test_a_call_back_keeps_the_place_and_is_tried_twice(self):
        self.w.phone_sign("shop", "ama", True, MON); a, b, c = (self.come(x, MON + n) for n, x in enumerate(("jane", "paul", "rose"))); self.step("answer", MON + 5, call=a["id"], who="ama"); self.assertTrue(self.step("back", MON + 6, call=b["id"])["ok"])
        self.step("end", MON + 60, call=a["id"]); self.assertEqual([list(x) for x in self.w.phone_tick("shop", MON + 90)["rings"]], [[b["id"], "ama"]]); self.step("answer", MON + 91, call=b["id"], who="ama")
        self.assertEqual([list(x) for x in self.step("no_reply", MON + 120, call=b["id"])["rings"]], [[c["id"], "ama"]], "the others do not wait for it"); self.step("answer", MON + 121, call=c["id"], who="ama"); self.step("end", MON + 200, call=c["id"])
        self.assertEqual(self.w.phone_tick("shop", MON + 300)["rings"], []); self.assertEqual(len(self.w.phone_tick("shop", MON + 720)["rings"]), 1); self.step("answer", MON + 721, call=b["id"], who="ama"); self.step("no_reply", MON + 750, call=b["id"])
        got = self.w.phone_report("shop", "main", 0, MON + 999); self.assertEqual((got["answered"], got["not_reached"], got["calls"]), (2, 1, 3))

    def test_the_same_call_told_twice_is_one_and_a_dropped_call_keeps_its_place(self):
        self.w.phone_sign("shop", "ama", True, MON); a = self.come("x", MON); self.step("answer", MON, call=a["id"], who="ama"); b = self.come("jane", MON + 1, "r1"); self.assertEqual(self.come("jane", MON + 2, "r1")["id"], b["id"]); self.come("paul", MON + 3)
        self.step("end", MON + 9, call=b["id"]); self.assertEqual(self.come("jane", MON + 30)["place"], 1); self.step("end", MON + 31, call="pc-4"); self.assertEqual(self.come("jane", MON + 1000)["place"], 2, "ten minutes later it is a new call")

    def test_only_the_largest_plan_and_only_a_manager(self):
        self.assertEqual(self.w.phone_line("shop", "cashier", "x", "X", CAL, ["ama"], 3)["why"], "role"); self.p.billing.set_plan("shop", "lynkchat", "pro"); self.assertEqual(self.come("jane", MON)["why"], "plan")

    def test_the_log_says_how_it_ended_once_and_never_who(self):
        self.w.phone_sign("shop", "ama", True, MON); a = self.come("jane-kivu", MON); self.step("answer", MON + 7, call=a["id"], who="ama"); self.step("end", MON + 67, call=a["id"]); self.w.phone_tick("shop", MON + 100)
        log = [e["payload"] for e in self.p.c.store.since("shop") if e["type"] == "PhoneCallEnded"]; self.assertEqual([(x["how"], x["waited"], x["talked"], x["called_back"]) for x in log], [("answered", 7, 60, False)])
        self.assertFalse([w for w in ("jane", "ama") if w in json.dumps(log)])

    def test_the_hours_follow_the_place_when_its_clock_changes(self):
        cal = {**CAL, "changes": [{"from": MON // 60 - 30, "offset": -180}]}; self.assertTrue(L.open_at(CAL, MON)); self.assertFalse(L.open_at(cal, MON), "10:00 has become 07:00 there")


if __name__ == "__main__":
    unittest.main()
