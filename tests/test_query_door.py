"""LynkQuery's one door for the screens: who is asking comes from the session, work counts once, and nobody gets another's website."""
import json
import types
import unittest

from services import query as Q
from tests.test_query import platform
from tests.test_query_screen import web

T, V, A, B = 1798156800, "visit" + "0" * 15, "ama-cafe.example", "hill.example"


class Door(unittest.TestCase):
    def setUp(self):
        self.p = platform("pro"); self.q = Q.QueryCloud(self.p, web); self.d = self.q.door

    def me(self, name="Ama", role="owner", client=None, owner="m", device="phone"): return types.SimpleNamespace(owner=owner, name=name, role=role, device=device, team=[("Ama", "owner"), ("Joel", "manager")], client=client)

    def call(self, me=None, **body): return self.d.call(me or self.me(), {"visit": V, "site": None, "changes": [], "asks": [], "have": None, **body}, T)

    def change(self, seq, kind, **data): return {"seq": seq, "at": T, "kind": kind, "data": data}

    def test_a_business_without_a_website_begins_and_grows(self):
        r = self.call(); self.assertEqual((r["state"], r["site"], r["screen"]["kept"]["sites"], r["screen"]["world"]["all"]), ("ok", "", [], [])); self.assertEqual(r["screen"]["kept"]["plan"], "pro"); self.assertEqual(self.q.sites("x"), [])
        r = self.call(changes=[self.change(1, "site", address="https://" + A, client=None)]); self.assertEqual((r["changes"][0]["state"], r["site"]), ("accepted", A))
        self.assertIsNone(self.call(have=self.call()["version"])["screen"]); self.assertEqual(self.call(site="none.example")["site"], A)

    def test_the_same_again_counts_once(self):
        c = [self.change(1, "site", address="https://" + A, client=None), self.change(2, "follow", site=A, words=["rye"])]; a = [{"id": 1, "kind": "check", "data": {"site": A}}]
        one, two = self.call(changes=c, asks=a), self.call(changes=c, asks=a); self.assertEqual((one["changes"], one["asks"]), (two["changes"], two["asks"])); self.assertEqual(self.q.db.execute("select count(*) from qy_run").fetchone()[0], 1)
        self.assertEqual(self.q.db.execute("select count(*) from qy_log where what='follow'").fetchone()[0], 1)

    def test_a_clients_person_never_sees_or_touches_another_website(self):
        self.q.add_site("m", "https://" + A); self.q.add_site("m", "https://" + B); self.call(changes=[self.change(1, "client", id="cabc", name="Hill")]); self.q.db.execute("update qy_site set client='cabc' where site=?", (B,))
        cora = self.me("Cora", "client", "cabc", device="tablet"); r = self.call(cora, site=A); self.assertEqual(r["site"], B); self.assertNotIn(A, json.dumps(r["screen"]))
        r = self.call(cora, asks=[{"id": 1, "kind": "check", "data": {"site": A}}, {"id": 2, "kind": "log_key", "data": {"site": B}}], changes=[self.change(1, "follow", site=B, words=["x"])])
        self.assertEqual([x["why"] for x in r["asks"]], ["not_yours", "not_allowed"]); self.assertEqual(r["changes"][0]["why"], "not_allowed"); self.assertEqual(self.call(self.me("Zed", "client", "none", device="z"))["state"], "closed")
        self.assertEqual(self.call(self.me("Out", None))["state"], "closed")

    def test_the_body_never_says_who_is_asking(self):
        self.q.add_site("m", "https://" + A); r = self.call(self.me("Keza", "staff"), role="owner", name="Ama", owner="other", changes=[self.change(1, "counter", site=A, on=True)]); self.assertEqual(r["changes"][0]["why"], "not_allowed"); self.assertEqual((r["screen"]["kept"]["who"], r["screen"]["kept"]["role"]), ("Keza", "staff"))
        self.assertEqual(self.call(self.me(owner="n"))["site"], "")

    def test_a_strange_body_is_refused_whole(self):
        for bad in ({"visit": "short"}, {"visit": 5}, {"changes": {"a": 1}}, {"changes": [{"seq": "1"}]}, {"changes": [{"seq": True}]}, {"asks": [{"id": 0}]}, {"asks": [{"id": i + 1} for i in range(21)]}):
            with self.assertRaises(ValueError, msg=str(bad)): self.call(**bad)
        r = self.call(asks=[{"id": 1, "kind": "delete", "data": {"site": A}}, {"id": 2}, {"id": 3, "kind": "check", "data": []}]); self.assertEqual({x["state"] for x in r["asks"]}, {"failed"})

    def test_a_key_is_shown_once_and_kept_nowhere(self):
        self.q.add_site("m", "https://" + A); self.q.db.execute("update qy_site set proven=1"); a = [{"id": 1, "kind": "log_key", "data": {"site": A}}]; key = self.call(asks=a)["asks"][0]["key"]; self.assertNotIn("key", self.call(asks=a)["asks"][0]); self.assertNotIn(key, "\n".join(self.q.db.iterdump()))
        self.q.forget("m"); self.assertEqual(self.q.db.execute("select count(*) from qy_asked").fetchone()[0], 0)


if __name__ == "__main__":
    unittest.main()
