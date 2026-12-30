"""LynkAPI's front door as a developer sees it (services/dev_safe.py): blocked addresses, unsafe live keys and what is left today. Figures worked by hand."""
import json, unittest

from core import developers as D
from tests.test_dev_desk import DAY, SALES, T, Desk


class Safe(unittest.TestCase):
    setUp, live, call, kid = Desk.setUp, Desk.live, Desk.call, Desk.kid
    @property
    def s(self): return self.d.safe

    def test_a_blocked_address_is_never_answered_until_the_owner_takes_it_off(self):
        key = self.live(networks=["203.0.113.0/24"]); at = lambda x: (lambda r: (r["status"], r["body"].get("error", {}).get("code")))(self.call(key, address=x))
        self.assertEqual(self.s.block(self.app, self.dev, ["203.0.113.7", " 198.51.100.0/24 ", "203.0.113.7"], T), ["203.0.113.7", "198.51.100.0/24"]); self.assertEqual([at("203.0.113.7"), at("203.0.113.8")[0], at("198.51.100.9")], [(403, "address_blocked"), 200, (403, "address_blocked")])
        own = self.d.http("POST", "https://api.lynkomni.com/v1/app/events", {"Authorization": f"Bearer {key}"}, b'{"name":"x.y"}', "203.0.113.7", now=T); self.assertEqual((own[0], json.loads(own[2])["error"]["code"]), (403, "address_blocked"))
        with self.assertRaises(PermissionError): self.s.block(self.app, "ben", ["203.0.113.9"], T)
        with self.assertRaises(PermissionError): self.s.unblock(self.app, "ben", "203.0.113.7", T)
        for bad in ([], ["here"], [f"10.0.0.{i}" for i in range(49)]):
            with self.assertRaises(Exception): self.s.block(self.app, self.dev, bad, T)                  # 49 and the 2 that are there are 51
        self.s.unblock(self.app, self.dev, "203.0.113.7", T); self.assertEqual(at("203.0.113.7")[0], 200)
        with self.assertRaises(KeyError): self.s.unblock(self.app, self.dev, "203.0.113.7", T)

    def test_an_unsafe_live_key_is_shown_with_its_reason(self):
        key = self.live(scopes=[SALES]); i = self.kid(); look = lambda t: [(x["risk"], x["n"]) for x in self.s.look(self.app, "ben", t) if x["key"] == i]; self.assertEqual(look(T), [("networks", 0)])
        for n in range(1, 5): self.call(key, address=f"10.0.0.{n}")
        self.call(key, address="10.0.0.9", shop="nobody"); self.assertEqual(look(T + 1), [("networks", 0)], "a refused one does not count"); self.call(key, address="10.0.0.5"); self.assertEqual(look(T + 1), [("many", 5), ("networks", 0)])
        self.k.edit_key(i, self.dev, networks=["10.0.0.0/24"], now=T); self.assertEqual([look(T + DAY + 1), look(T + 90 * DAY), look(T + 90 * DAY + 1)], [[], [], [("idle", 90)]]); self.d.stop_key(i, self.dev, T); self.assertEqual(look(T + 90 * DAY + 1), [])
        with self.assertRaises(PermissionError): self.s.look(self.app, "stranger", T)

    def test_a_live_answer_says_what_is_left_today(self):
        key = self.live(); one, two = self.call(key)["headers"], self.call(key)["headers"]; limit = int(one["RateLimit-Limit"]); self.assertEqual((int(one["RateLimit-Remaining"]) - int(two["RateLimit-Remaining"]), limit - int(one["RateLimit-Remaining"])), (1, 1))
        self.assertEqual(int(one["RateLimit-Reset"]), DAY - T % DAY); test = self.d.new_key(self.app, self.dev, "test", now=T)["key"]; self.assertNotIn("RateLimit-Limit", self.d.call(test, SALES, "", now=T)["headers"])

    def test_a_body_too_big_or_too_deep_is_refused_before_it_is_looked_at(self):
        go = lambda raw: self.d.http("POST", "https://api.lynkomni.com/v1/invoicing/invoices?business=" + self.shop, {"Authorization": "Bearer nothing"}, raw, now=T); deep = lambda n: b'{"a":' * n + b"1" + b"}" * n
        code = lambda r: json.loads(r[2])["error"]["code"]; self.assertEqual([(go(x)[0], code(go(x))) for x in (deep(20), deep(21), deep(200_000), b'"' + b"x" * 14_000_000 + b'"')], [(401, "bad_key")] + [(413, "body_too_big")] * 3)
        self.assertEqual([D.deeper(x, 2) for x in (1, {}, {"a": [1]}, {"a": [{}]}, [[[]]])], [False, False, False, True, True])


if __name__ == "__main__": unittest.main()
