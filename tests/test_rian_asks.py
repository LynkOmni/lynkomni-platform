"""The records for a phone's question come from the Business app at that moment, by the asker's role, or not at all."""
import threading, unittest

from services.rian_asks import HOLD_S, Asks


class RianAsks(unittest.TestCase):
    def app(self, a, answer):
        t = threading.Thread(target=lambda: (lambda q: q and answer(q))(a.next(5)), daemon=True); t.start()
        while a.app_at is None: pass
        return t

    def test_the_app_reads_for_the_person_who_asks(self):
        a, seen = Asks(5), []; t = self.app(a, lambda q: (seen.append(q), a.tell(q["id"], [{"name": "Stock", "text": "Rice: 9"}])))
        self.assertEqual([{"name": "Stock", "text": "Rice: 9"}], a.read("cashier", "Huye", "ama", "How much rice?", "And beans?")); t.join(5); self.assertEqual("And beans?", seen[0]["before"])
        self.assertEqual(("cashier", "Huye", "ama", "How much rice?"), tuple(seen[0][k] for k in ("role", "branch", "person", "question"))); self.assertEqual({}, a.open); self.assertFalse(a.tell(seen[0]["id"], [])["ok"])

    def test_no_app_no_waiting_and_a_slow_one_is_left(self):
        now = [0]; a = Asks(0.05, lambda: now[0]); self.assertEqual([], a.read("owner", "", "eve", "x")); self.assertIsNone(a.next(0.01)); self.assertEqual([], a.read("owner", "", "eve", "x")); self.assertEqual({}, a.open)
        now[0] = HOLD_S + 11; a.wait = 60; self.assertEqual([], a.read("owner", "", "eve", "x"))                          # an app that was closed long ago

    def test_what_is_no_record_is_not_used(self):
        for bad in ("x", [{"name": "a"}], [{"name": "a", "text": 5}], [{"name": "a", "text": "x" * 6001}], [{"name": "a", "text": "b"}] * 13):
            a = Asks(5); told = []; t = self.app(a, lambda q: told.append(a.tell(q["id"], bad))); self.assertEqual([], a.read("owner", "", "eve", "x")); t.join(5); self.assertEqual([{"ok": False}], told)
        self.assertFalse(Asks().tell(1, [])["ok"]); self.assertFalse(Asks().tell("1", [])["ok"])

    def test_two_phones_at_once_get_their_own(self):
        a, got = Asks(5), {}
        apps = [self.app(a, lambda q: a.tell(q["id"], [{"name": q["person"], "text": q["question"]}])) for _ in range(2)]
        ask = [threading.Thread(target=lambda p=p: got.update({p: a.read("owner", "", p, f"for {p}")})) for p in ("eve", "joe")]
        for t in ask + apps: t.start() if not t.is_alive() and t in ask else None
        for t in ask + apps: t.join(5)
        self.assertEqual({p: [{"name": p, "text": f"for {p}"}] for p in ("eve", "joe")}, got)


if __name__ == "__main__":
    unittest.main()
