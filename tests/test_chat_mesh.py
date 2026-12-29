"""LynkChat's answers without internet, brought by a nearby device (services/chat_world.py from_mesh; ts/src/chatmesh.ts makes the packets)."""
import json
import unittest

from services.platform import Platform

AT = 29_900_000


class ChatMesh(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.w = self.p.chat_world; self.w._keep("shop", "c1", "q1", "c1", True, "Do you have rice? (sample)", AT)

    def packet(self, ref, text, seen, heard=(), conv="c1", before=()):
        return json.dumps({"v": 1, "answers": [*before, {"ref": ref, "conv": conv, "person": "ana", "text": text, "at": AT + 5, "seen": seen}], "heard": list(heard)})

    def test_in_any_order_and_twice_each_is_in_once(self):
        q2 = {"ref": "q2", "conv": "c1", "text": "And beans? (sample)", "at": AT + 2}; one, two = self.packet("a1", "Ten bags (sample)", "q1"), self.packet("a2", "Beans too (sample)", "q2", [q2], before=[{"ref": "a1", "conv": "c1", "person": "ana", "text": "Ten bags (sample)", "at": AT + 1, "seen": "q1"}])
        for x in (two, one, two, one): self.assertTrue(self.w.from_mesh("shop", "till", x))
        got = self.w.read("shop", "c1"); self.assertEqual(sorted(m["text"] for m in got if not m["customer"]), ["Beans too (sample)", "Ten bags (sample)"]); self.assertEqual(sum(m["customer"] for m in got), 2)

    def test_a_colleague_was_first_and_what_is_not_whole_is_refused(self):
        self.w.answer("shop", "c1", "b1", "ben", "Yes (sample)", AT + 1, "q1"); self.assertFalse(self.w.from_mesh("shop", "till", self.packet("a1", "Ten bags (sample)", "q1")))
        self.assertTrue(self.w.release("shop", "a1", "ana", True, AT + 9)["ok"]); n = len(self.w.read("shop", "c1"))
        for bad in ("", "[]", "null", "{}", '{"v":1,"heard":[{"ref":"x"}]}', self.packet("a9", "x", "q1", conv="nobody")): self.assertFalse(self.w.from_mesh("shop", "till", bad))
        self.assertTrue(self.w.from_mesh("shop", "till", json.dumps({"v": 1, "answers": [], "heard": [{"ref": "q9", "conv": "nobody", "text": "x", "at": AT}]}))); self.assertEqual(self.w.read("shop", "nobody"), [], "never a new conversation this way"); self.assertEqual(len(self.w.read("shop", "c1")), n)


if __name__ == "__main__":
    unittest.main()
