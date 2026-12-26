"""Johnny's tasks for LynkChat for people at the cloud's own door (claude/lynkomni-chat-people.md): PPL-02, 08, 09, 10, 11 and 20.
The devices' side of PPL-01 to 19 is in ts/test/johnny_ppl.test.ts and ts/test/peopletogether.test.ts. Every figure is worked by hand."""
import json
import unittest

from core import people_chats as P
from tests import test_people_chats_cloud as cloud
from tests.test_people_chats_cloud import GSEAL, KEYS, SEAL, T, k


class Johnny(unittest.TestCase):
    setUp, add, put, pair = cloud.Post.setUp, cloud.Post.add, cloud.Post.put, cloud.Post.pair

    def crowd(self, n):
        """People who are already here, put straight into the tables: the sign-up itself is another test's work."""
        for i in range(n):
            self.who[f"s{i}"] = f"crowd{i}"
        with self.c.db:
            row = self.c.db.execute("select * from acct_people where person=?", (self.who["ana.k"],)); cols = [d[0] for d in row.description]; one = dict(zip(cols, row.fetchone()))
            for i in range(n):
                x = {**one, "person": f"crowd{i}", "username": f"s{i}"}
                self.c.db.execute(f"insert into acct_people({','.join(cols)}) values({','.join('?' * len(cols))})", [x[c] for c in cols])
        for i in range(n):
            self.assertTrue(self.c.start(f"crowd{i}")["ok"])

    def test_ppl_02_the_stolen_store_holds_sealed_boxes_and_nothing_else(self):
        self.pair("ana.k", "bea.k")
        for _ in range(50): self.assertTrue(self.put("ana.k", "bea.k")["ok"])
        cols = {t: [c[1] for c in self.c.db.execute(f"pragma table_info({t})")] for (t,) in self.c.db.execute("select name from sqlite_master where name like 'pp_%'").fetchall()}
        self.assertFalse([c for t in cols.values() for c in t if c in ("text", "words", "message", "name", "phone", "email")])
        self.assertEqual(self.c._one("select count(*) from pp_box")[0], 50); self.c.take(self.who["bea.k"], "d1", 10 ** 9); self.assertEqual(self.c._one("select count(*) from pp_box")[0], 0)
        self.assertEqual(self.c.put(self.who["ana.k"], "d1", "bea.k", [{"device": "d1", "seal": {"head": {"dh": k(), "pn": 0, "n": 0}, "body": "plain words"}}], T)["ok"], False)

    def test_ppl_08_and_09_a_thousand_strangers_and_five_thousand_tries(self):
        self.crowd(1000); b = self.who["bea.k"]
        for i in range(1000): self.assertTrue(self.put(f"s{i}", "bea.k", dev="d1")["ok"] if self.c.publish(f"crowd{i}", "d1", KEYS())["ok"] else False)
        for i in range(0, 1000, 100): self.assertEqual(self.put(f"s{i}", "bea.k")["why"], "wait_for_yes")
        got, last = 0, 0
        while (m := self.c.take(b, "d1", last)): got += len(m); last = m[-1]["n"]; self.assertEqual({x["what"] for x in m}, {"request"})
        self.assertEqual(got, 1000)
        # 5,000 tries on five days at 1,000 people: 20 a day, 100 in all; the other 4,900 are refused
        ok = why = 0
        for day in range(5):
            for i in range(1000):
                r = self.put("cy.k", f"s{i}", T + (day + 1) * 1440); ok += r["ok"]; why += r.get("why") in ("too_many_new", "wait_for_yes")
        self.assertEqual((ok, why), (100, 4900))

    def test_ppl_10_and_11_a_child_and_a_group_with_somebody_unapproved(self):
        mum, kid = self.who["ana.k"], self.who["kid.k"]; self.assertTrue(self.c.start(kid, mum)["ok"]); self.assertTrue(self.c.publish(kid, "d1", KEYS(), [(1, k())])["ok"])
        self.assertTrue(self.c.approve(mum, kid, "ana.k")["ok"]); self.assertEqual(self.c.approve(self.who["cy.k"], kid, "cy.k")["why"], "guardian", "nobody approves himself")
        self.assertEqual(self.put("cy.k", "kid.k"), {"ok": True}, "and he is told nothing"); self.assertEqual(self.c.take(kid, "d1"), [])
        g = "gr-family1"; self.assertTrue(self.c.enter(mum, g)["ok"]); self.assertTrue(self.c.enter(kid, g)["ok"]); self.assertEqual(self.c.enter(self.who["cy.k"], g), {"ok": False, "why": "ended"})
        self.assertFalse(self.c.put_group(self.who["cy.k"], "d1", g, GSEAL(), T)["ok"]); self.assertTrue(self.c.put_group(kid, "d1", g, GSEAL(), T)["ok"]); self.assertEqual(self.c.take(self.who["cy.k"], "d1"), []); self.assertEqual(len(self.c.take(mum, "d1")), 1)
        self.assertTrue(self.c.approve(mum, kid, "cy.k")["ok"]); self.assertTrue(self.c.enter(self.who["cy.k"], g)["ok"])
        self.assertTrue(self.c.approve(mum, kid, "cy.k", False)["ok"]); self.c.take(kid, "d1", 10 ** 9); self.c.put_group(self.who["cy.k"], "d1", g, GSEAL(), T); self.assertEqual(self.c.take(kid, "d1"), [], "a parent's no counts at once"); self.c.take(self.who["cy.k"], "d1", 10 ** 9); self.c.put_group(kid, "d1", g, GSEAL(), T); self.assertEqual(self.c.take(self.who["cy.k"], "d1"), [], "both ways")

    def test_ppl_20_the_police_ask_and_get_what_there_is(self):
        self.pair("ana.k", "bea.k"); self.put("ana.k", "bea.k"); self.put("ana.k", "bea.k"); self.c.enter(self.who["bea.k"], "gr-friends1")
        h = self.c.held(self.who["bea.k"]); self.assertEqual(h, {"devices": 1, "waiting_sealed": 2, "groups": 1, "words": None})
        self.assertNotIn(SEAL()["body"], json.dumps(h)); self.assertIn("a back door", P.RULES["never"])


if __name__ == "__main__":
    unittest.main()
