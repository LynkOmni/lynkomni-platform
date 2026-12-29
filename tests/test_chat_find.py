"""The team's search and pins in the cloud (core/chat_find.py, services/chat_world.py find, pin). Sample people only."""
import json
import unittest

from core import chat_find as Q
from services.platform import Platform

ASK = {"words": [], "month": 0, "year": 0, "channel": "", "state": "", "lang": "en"}
AT = 29_970_000                                                                                                                 # 25 December 2026, UTC


def row(conv, msg, text, at=AT, who="", channel="chat", state="open"): return {"conv": conv, "msg": msg, "at": at, "text": text, "who": who, "channel": channel, "state": state}


class Find(unittest.TestCase):
    def test_every_word_must_fit_the_message_or_its_customer(self):
        rows = [row("a", "1", "Two bags of rice", who="Jane"), row("b", "2", "Two bags of rice", who="Paul"), row("a", "3", "Thank you", who="Jane")]
        got = Q.find(rows, {**ASK, "words": ["jane", "rice"]}); self.assertEqual([(h["conv"], h["msg"], h["n"]) for h in got], [("a", "1", 1)])
        self.assertEqual([h["n"] for h in Q.find(rows, {**ASK, "words": ["jane"]})], [2], "one hit for a chat, and how many messages fit")

    def test_the_start_of_a_word_is_enough_and_one_letter_is_not(self):
        rows = [row("a", "1", "Delivery on Friday")]
        self.assertTrue(Q.find(rows, {**ASK, "words": ["del"]})); self.assertFalse(Q.find(rows, {**ASK, "words": ["d"]})); self.assertFalse(Q.find(rows, {**ASK, "words": ["liver"]}))

    def test_nothing_asked_finds_nothing(self):
        self.assertEqual(Q.find([row("a", "1", "Hello")], ASK), []); self.assertEqual(len(Q.find([row("a", "1", "Hello")], {**ASK, "channel": "chat"})), 1)


class Cloud(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); w = self.w = self.p.chat_world; self.p.billing.set_plan("shop", "lynkchat", "max"); link = w.add_link("shop", "window", "Window")["id"]; self.conv = []
        for n, text in enumerate(("Do you have rice?", "Are the shoes in?")):
            g = w.scan("shop", link, f"phone-{n}", "en", AT + n)["guest"]; self.conv.append(w.guest_write(g, "1", text, AT + n)["conv"])
        w.staff("shop", "ama", True, AT)

    def test_only_someone_who_works_there_now_finds_anything(self):
        ask = {**ASK, "words": ["rice"]}; got = self.w.find("shop", "ama", ask); self.assertEqual([h["conv"] for h in got["hits"]], [self.conv[0]]); self.assertIsNone(got["older"])
        self.assertEqual(self.w.find("shop", "stranger", ask)["why"], "role"); self.w.staff("other", "ben", True, AT); self.assertEqual(self.w.find("shop", "ben", ask)["why"], "role"); self.assertEqual(self.w.find("other", "ben", ask)["hits"], [])
        self.w.staff("shop", "ama", False, AT + 9); self.assertEqual(self.w.find("shop", "ama", ask)["why"], "role", "she left")

    def test_a_long_history_is_looked_at_a_part_at_a_time(self):
        keep, Q.RULE["scan_max"] = Q.RULE["scan_max"], 1
        try:
            ask = {**ASK, "words": ["rice"]}; a = self.w.find("shop", "ama", ask); self.assertEqual(a["hits"], []); self.assertIsNotNone(a["older"])
            b = self.w.find("shop", "ama", ask, before=a["older"]); self.assertEqual(len(b["hits"]), 1); self.assertIsNone(self.w.find("shop", "ama", ask, before=b["older"])["older"])
        finally: Q.RULE["scan_max"] = keep

    def test_pins_are_on_every_device_at_most_three_and_go_with_their_message(self):
        w, c = self.w, self.conv[0]
        for n in range(4): w._keep("shop", c, f"a{n}", "ama", False, f"Line {n}", AT + 5 + n)
        self.assertEqual([w.pin("shop", c, f"a{n}", "ama", AT + 9)["ok"] for n in range(4)], [True, True, True, False]); self.assertTrue(w.pin("shop", c, "a0", "ama", AT + 9)["again"])
        self.assertEqual(w.pin("shop", self.conv[1], "a3", "ama", AT)["why"], "conversation"); self.assertEqual(w.pin("shop", c, "a3", "eve", AT)["why"], "role"); self.assertEqual(w.pins("shop", c, "eve"), [])
        with w.db: w.db.execute("delete from cw_msg where ref='a1'")
        self.assertEqual([x["msg"] for x in w.pins("shop", c, "ama")], ["a0", "a2"]); self.assertTrue(w.pin("shop", c, "a3", "ama", AT)["ok"], "a line that is gone holds no place")
        self.assertTrue(w.unpin("shop", c, "a0", "ama")["ok"]); self.assertFalse(w.unpin("shop", c, "a0", "ama")["ok"]); self.assertNotIn("Line", json.dumps(w.pins("shop", c, "ama")))


if __name__ == "__main__":
    unittest.main()
