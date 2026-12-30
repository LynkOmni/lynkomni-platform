"""One stop list for a business's offers (services/mail_stops.py with mail/src/stops.ts): a stop in the business's mail counts in
every LynkOmni service and the other way round; receipts still go; the line is sealed; a person's own address is never given away."""
import json, os, unittest

from services.mail_stops import ROUND, seal
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEY, T = "k" * 40, 1_800_014_400


class Stops(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.p.register("m1", "RW"); self.p.register("m2", "RW")
        self.s, self.n, self.t = self.p.mail_stops, self.p.notifier, T
        self.s.now = lambda: self.t
        self.s.connect("m1", KEY)
        self.kofi = self.p.crm.create("m1", "u1", "customer", name="Kofi", email="Kofi@far.example")
        self.mei = self.p.crm.create("m1", "u1", "customer", name="Mei", email="mei@far.example")

    def ask(self, changes=(), since="", business="m1", key=KEY, at=None):
        body, at = json.dumps({"company": "c1", "since": since, "changes": list(changes)}), str(at or self.t)
        return self.s.answer(business, body, at, seal(key, at, body))

    def offer(self, person, wanted=True, event="e1"):
        from services import messages as M
        k = next(k["id"] for k in M.REG["kinds"] if (k["basis"] == "opt_in") == wanted and k["area"] not in ("security", "safety"))
        return self.n.notify(k, person, event, self.t, business="m1", consent=True)

    def test_the_seal_is_the_same_as_the_mail_systems(self):
        self.assertEqual(seal(KEY, "1800014400", '{"company":"c1","since":"","changes":[]}'), "259b946a379fe37f0687242e90ac591f3ea2d082eed83a433193cd57c185662e")
        with open(os.path.join(ROOT, "mail", "test", "stops.test.ts"), encoding="utf-8") as f:
            self.assertIn("259b946a379fe37f0687242e90ac591f3ea2d082eed83a433193cd57c185662e", f.read())

    def test_a_stop_in_the_mail_ends_the_offers_here_and_receipts_still_go(self):
        self.ask([{"address": "KOFI@far.example", "on": True, "at": self.t * 1000}])
        self.assertEqual(self.offer(self.kofi)["reason"], "stopped")
        self.assertNotEqual(self.offer(self.mei).get("reason"), "stopped")
        self.assertNotEqual(self.offer(self.kofi, False).get("reason"), "stopped")
        self.assertTrue(self.s.stopped("m1", "kofi@far.example")); self.assertFalse(self.s.stopped("m2", "kofi@far.example"))
        self.assertEqual(self.ask()["changes"], [], "nobody hears their own words back")
        self.ask([{"address": "kofi@far.example", "on": False, "at": self.t * 1000 + 5}])
        self.assertNotEqual(self.offer(self.kofi, event="e2").get("reason"), "stopped")

    def test_a_stop_here_is_told_to_the_mail_once_and_the_newest_wish_counts(self):
        self.n.stop(self.kofi, "m1"); self.n.stop(self.kofi, "m1")
        a = self.ask(); self.assertEqual([(c["address"], c["on"]) for c in a["changes"]], [("Kofi@far.example", True)]); self.assertFalse(a["more"])
        self.assertEqual(self.ask(since=a["next"])["changes"], [])
        self.ask([{"address": "kofi@far.example", "on": False, "at": self.t * 1000 - 50}], a["next"])
        self.assertTrue(self.s.stopped("m1", "kofi@far.example"), "an older wish never beats a newer one")
        self.n.opt_in_again(self.kofi, "m1"); self.assertEqual([c["on"] for c in self.ask(since=a["next"])["changes"]], [False])

    def test_a_long_list_comes_in_rounds(self):
        for i in range(ROUND + 3):
            self.s.log.setdefault("m1", []).append(("x", self.mei))
        self.n.stop(self.mei, "m1")
        a = self.ask(); self.assertTrue(a["more"]); b = self.ask(since=a["next"]); self.assertFalse(b["more"]); self.assertEqual(len(b["changes"]), 1)

    def test_a_persons_own_address_goes_only_to_a_business_that_already_has_it(self):
        who = "person-grace"; self.p.account.auth.register(who, self.p.vault.put(who, "phone", "+250780000001"), self.p.vault.put(who, "email", "grace@far.example"))
        self.n.stop(who, "m1"); self.assertEqual(self.ask()["changes"], []); self.assertTrue(self.s.stopped("m1", "grace@far.example"))
        self.n.opt_in_again(who, "m1"); self.p.crm.create("m1", "u1", "customer", name="Grace", email="grace@far.example"); self.t += 1
        self.n.stop(who, "m1"); self.assertEqual([c["address"] for c in self.ask()["changes"]], ["grace@far.example"])

    def test_the_line_is_closed_to_everybody_else(self):
        for bad in ({"key": "x" * 40}, {"at": T - 400}, {"business": "m2"}):
            with self.assertRaises(PermissionError):
                self.ask(**bad)
        self.s.disconnect("m1")
        with self.assertRaises(PermissionError):
            self.ask()
        with self.assertRaises(ValueError):
            self.s.connect("m1", "short")

    def test_odd_changes_are_left_out_and_no_event_carries_an_address(self):
        self.ask([None, {"address": "nobody", "on": True, "at": 5}, {"address": "mei@far.example", "on": "yes", "at": 5}, {"address": "mei@far.example", "on": True, "at": True},
                  {"address": "mei@far.example", "on": True, "at": (T + 9999) * 1000}, {"address": "new@far.example", "on": False, "at": 5}])
        self.assertEqual(self.s.wish, {})
        for body in ({"since": "x"}, {"since": "", "changes": 5}, {"since": "", "changes": [None] * (ROUND + 1)}):
            b = json.dumps(body)
            with self.assertRaises(ValueError):
                self.s.answer("m1", b, str(T), seal(KEY, str(T), b))
        self.n.stop(self.kofi, "m1"); self.ask([{"address": "mei@far.example", "on": True, "at": T * 1000}])
        self.assertNotIn("far.example", json.dumps([e for e in self.p.c.store.since("m1", 0)], default=str))


if __name__ == "__main__":
    unittest.main()
