"""LynkChat for people, the post office (services/people_chats.py): it carries sealed messages, reads nothing and keeps nothing."""
import base64
import json
import os
import unittest

from core import people_chats as P
from services.platform import Platform
from tests.test_account import T0

T = 29_600_000
k = lambda n=65: base64.b64encode(os.urandom(n)).decode()
KEYS = lambda: {"ik": k(), "sign": k(), "spk": k(), "sig": k(64)}
SEAL = lambda: {"head": {"dh": k(), "pn": 0, "n": 0}, "body": k(176)}
GSEAL = lambda: {"key": k(16), "n": 0, "body": k(176), "sig": k(64)}


class Post(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.c = self.p.people_chats; self.c.open = True; self.who = {}
        for n in ("ana.k", "bea.k", "cy.k", "kid.k"): self.add(n)

    def add(self, n, guardian=None, start=True):
        a = self.p.account; self.who[n] = a.begin_sign_up(n, "en", T0, adult_confirmed=True)["person"]
        a.db.execute("update acct_people set status='active' where person=?", (self.who[n],))
        if start and n != "kid.k": self.assertTrue(self.c.start(self.who[n], guardian)["ok"]); self.assertTrue(self.c.publish(self.who[n], "d1", KEYS(), [(i, k()) for i in range(1, 4)])["ok"])
        return self.who[n]

    def put(self, a, b, at=T, dev="d1", **o): return self.c.put(self.who[a], dev, b, [{"device": "d1", "seal": SEAL()}], at, **o)
    def pair(self, a, b): self.put(a, b); self.assertTrue(self.c.answer(self.who[b], a, True, T)["ok"]); self.c.take(self.who[b], "d1", 10 ** 9)

    def test_it_is_closed_until_its_gates_are_done(self):
        self.c.open = P.RULES["opens"]["open"]; self.assertFalse(self.c.open)
        self.assertEqual([self.put("ana.k", "bea.k")["why"], self.c.start(self.who["cy.k"])["why"], self.c.put_group(self.who["ana.k"], "d1", "g", GSEAL(), T)["why"]], ["closed"] * 3)

    def test_a_request_a_yes_and_nothing_kept_once_it_arrived(self):
        self.assertTrue(self.put("ana.k", "@Bea.K")["ok"]); self.assertEqual(self.put("ana.k", "bea.k")["why"], "wait_for_yes"); b = self.who["bea.k"]; got = self.c.take(b, "d1")
        self.assertEqual([(m["from"], m["what"]) for m in got], [("ana.k", "request")]); self.assertEqual(self.c.take(b, "d1")[0]["n"], got[0]["n"], "a line that dropped loses nothing"); self.assertEqual(self.c.take(b, "d1", got[0]["n"]), [])
        self.assertEqual(self.c._one("select count(*) from pp_box")[0], 0); self.c.answer(b, "ana.k", True, T); self.assertTrue(self.put("ana.k", "bea.k")["ok"]); self.assertTrue(self.put("bea.k", "ana.k")["ok"]); self.assertEqual(self.c.take(b, "d1")[0]["what"], "message")

    def test_a_phone_number_never_tells_who_is_behind_it(self):
        db = self.p.account.auth.db; ref = {}
        for n in ("bea.k", "cy.k", "kid.k"):
            ref[n] = f"vault:{n}"; db.execute("insert or ignore into identities(person) values(?)", (self.who[n],)); db.execute("update identities set phone=? where person=?", (ref[n], self.who[n]))
        a = self.who["ana.k"]; self.c.start(self.who["kid.k"], self.who["ana.k"]); self.c.publish(self.who["kid.k"], "d1", KEYS()); self.c.by_phone(self.who["cy.k"], False)
        self.assertEqual([self.c.ask_by_phone(a, "d1", r, T) for r in (ref["bea.k"], ref["cy.k"], ref["kid.k"], "vault:nobody", ref["bea.k"])], [{"ok": True}] * 5)
        got = self.c.take(self.who["bea.k"], "d1"); self.assertEqual([(m["from"], m["what"], m["seal"]) for m in got], [("ana.k", "ask", None)], "once, without words"); self.assertEqual(self.c.take(self.who["cy.k"], "d1") + self.c.take(self.who["kid.k"], "d1"), [])
        self.assertTrue(self.c.answer(self.who["bea.k"], "ana.k", True, T)["ok"]); self.c.take(self.who["bea.k"], "d1", 10 ** 9); self.put("ana.k", "bea.k"); self.assertEqual(self.c.take(self.who["bea.k"], "d1")[0]["what"], "message")
        for _ in range(15): self.assertTrue(self.c.ask_by_phone(a, "d1", "vault:x", T)["ok"])
        self.assertEqual(self.c.ask_by_phone(a, "d1", "vault:x", T)["why"], "too_many_new")

    def test_a_no_a_block_and_a_report_are_told_to_nobody(self):
        b = self.who["bea.k"]; self.put("cy.k", "bea.k"); self.c.answer(b, "cy.k", False, T); self.c.take(b, "d1", 10 ** 9); self.assertEqual(self.put("cy.k", "bea.k", T + 1440), {"ok": True}); self.assertEqual(self.c.take(b, "d1"), []); self.c.db.execute("delete from pp_wait")
        self.assertTrue(self.put("cy.k", "bea.k", T + 30 * 1440)["ok"]); self.assertEqual(len(self.c.take(b, "d1")), 1, "after thirty days one may ask again"); self.pair("ana.k", "bea.k")
        self.put("ana.k", "bea.k"); r = self.c.report(b, "ana.k", "abuse", ["Kingfisher words (sample)"]); self.assertTrue(r["ok"]); self.assertEqual(self.c.take(b, "d1"), [], "a block clears what waited"); self.assertEqual(self.put("ana.k", "bea.k"), {"ok": True}); self.assertEqual(self.c.take(b, "d1"), [])
        e = [x["payload"] for x in self.p.c.store.of("_safety", "safety.report")][-1]; self.assertEqual((e["category"], e["details"]["picked"]), ("safety", 1)); self.assertNotIn("Kingfisher", json.dumps(e)); self.assertIn("Kingfisher", self.p.vault.get(e["details"]["words"]))
        self.assertEqual([self.c.report(b, "ana.k", "x", [])["why"], self.c.report(b, "ana.k", "spam", ["a"] * 21)["why"], self.c.report(b, "bea.k", "spam", [])["why"]], ["reason", "reason", "person"])

    def test_plain_words_can_never_travel_along(self):
        a = self.who["ana.k"]; good = SEAL()
        for bad in ({**good, "text": "hello"}, {**good, "body": "Hello Bea, it is me"}, {**good, "head": {**good["head"], "note": "x"}}, {"body": good["body"]}, "hello", {**good, "body": "A" * 65540}, {**good, "head": {**good["head"], "n": -1}}, {**good, "head": {**good["head"], "n": True}}):
            self.assertEqual(self.c.put(a, "d1", "bea.k", [{"device": "d1", "seal": bad}], T)["why"], "seal", bad)
        self.assertEqual(self.c.put(a, "d1", "bea.k", [{"device": "d1", "seal": good, "preview": "hello"}], T)["why"], "seal"); self.assertEqual(self.c.publish(a, "d9", {**KEYS(), "name": "x"}, by="d1", vouch=k(64))["why"], "keys")

    def test_devices_one_time_keys_and_a_lost_phone(self):
        a = self.who["ana.k"]; self.assertEqual(self.c.publish(a, "d2", KEYS())["why"], "older_device"); self.assertEqual(self.c.publish(a, "d2", KEYS(), by="d7", vouch=k(64))["why"], "older_device")
        for i in range(2, 6): self.assertTrue(self.c.publish(a, f"d{i}", KEYS(), by="d1", vouch=k(64))["ok"])
        self.assertEqual(self.c.publish(a, "d6", KEYS(), by="d1", vouch=k(64))["why"], "devices"); self.assertEqual(self.c.publish(a, "d1", KEYS(), by="d2", vouch=k(64))["why"], "exists", "nobody swaps a device's keys")
        ids = [self.c.devices("ana.k", True)[0]["keys"]["opk"] for _ in range(4)]; self.assertEqual([x and x["id"] for x in ids], [1, 2, 3, None]); self.assertEqual(self.c.keys_left(a, "d1"), 0); self.c.more_keys(a, "d1", [(3, k()), (4, k())]); self.assertEqual(self.c.devices("ana.k", True)[0]["keys"]["opk"]["id"], 4, "a used key never comes back")
        self.pair("bea.k", "ana.k"); self.put("bea.k", "ana.k"); self.assertTrue(self.c.close_device(a, "d1")["ok"]); self.assertEqual(self.c.take(a, "d1"), []); self.assertEqual(self.c.put(a, "d1", "bea.k", [{"device": "d1", "seal": SEAL()}], T)["why"], "device")

    def test_a_child_is_reached_only_through_the_parent_and_nobody_learns_why(self):
        kid = self.who["kid.k"]; self.assertEqual(self.c.start(kid, "nobody")["why"], "person"); self.assertTrue(self.c.start(kid, self.who["ana.k"])["ok"]); self.c.publish(kid, "d1", KEYS()); self.assertEqual(self.put("cy.k", "kid.k"), {"ok": True}); self.assertEqual(self.c.take(kid, "d1"), [])
        self.assertEqual(self.c.approve(self.who["cy.k"], kid, "cy.k")["why"], "guardian"); self.assertTrue(self.c.approve(self.who["ana.k"], kid, "bea.k")["ok"]); self.assertTrue(self.put("bea.k", "kid.k")["ok"]); self.assertEqual(self.c.take(kid, "d1")[0]["what"], "request")
        c = self.c; c.enter(self.who["bea.k"], "g1"); self.assertTrue(c.enter(kid, "g1")["ok"]); c.enter(self.who["cy.k"], "g1"); c.take(kid, "d1", 10 ** 9); c.put_group(self.who["cy.k"], "d1", "g1", GSEAL(), T); self.put("cy.k", "kid.k", group="g1"); self.assertEqual(c.take(kid, "d1"), [], "someone the parent does not know reaches the child in no group either")
        c.put_group(self.who["bea.k"], "d1", "g1", GSEAL(), T); self.assertEqual(len(c.take(kid, "d1")), 1); c.exit(kid, "g1"); self.assertTrue(c.enter(self.who["cy.k"], "g1")["ok"]); self.assertEqual(c.enter(kid, "g1")["why"], "guardian")

    def test_groups_reach_only_who_is_in_and_requests_have_a_daily_limit(self):
        c = self.c; g = "gr-1"; c.enter(self.who["ana.k"], g); c.enter(self.who["bea.k"], g); self.assertEqual(c.put_group(self.who["cy.k"], "d1", g, GSEAL(), T)["why"], "group"); self.assertEqual(c.put_group(self.who["ana.k"], "d1", g, {**GSEAL(), "text": "x"}, T)["why"], "seal"); self.assertTrue(c.put_group(self.who["ana.k"], "d1", g, GSEAL(), T)["ok"])
        self.assertEqual([len(c.take(self.who[n], "d1")) for n in ("ana.k", "bea.k", "cy.k")], [0, 1, 0]); self.assertTrue(self.put("ana.k", "bea.k", group=g)["ok"]); self.assertTrue(self.put("ana.k", "bea.k", group=g)["ok"], "people in one group hand each other keys without asking")
        c.db.execute("insert into pp_new values(?,?,20)", (self.who["cy.k"], T // 1440)); self.assertEqual(self.put("cy.k", "ana.k")["why"], "too_many_new"); self.assertTrue(self.put("cy.k", "ana.k", T + 1440)["ok"])

    def test_nothing_waits_longer_than_thirty_days_and_a_closed_account_leaves_nothing(self):
        self.pair("ana.k", "bea.k"); self.put("ana.k", "bea.k"); self.assertEqual(self.c.tidy(T + 30 * 1440 - 1), 0); self.assertEqual(self.c.tidy(T + 30 * 1440), 1); self.put("ana.k", "bea.k"); b = self.who["bea.k"]; self.assertEqual(self.c.held(b), {"devices": 1, "waiting_sealed": 1, "groups": 0, "words": None}); self.c.forget(b)
        for t, cols in (("pp_person", "person"), ("pp_device", "person"), ("pp_once", "person"), ("pp_box", "person"), ("pp_pair", "a||b"), ("pp_wait", "sender||reader"), ("pp_block", "person||who")): self.assertEqual(self.c._one(f"select count(*) from {t} where instr({cols}, ?)>0", b)[0], 0, t)
        self.assertEqual(self.put("ana.k", "bea.k")["why"], "person")


if __name__ == "__main__":
    unittest.main()
