"""Taking everything along and leaving LynkQuery: nothing of a business stays behind in any table, nothing of another is touched, and the
file holds all that is the business's own and no secret."""
import csv
import io
import types
import unittest
import zipfile

from services import query as Q
from services.query_leave import FILES, INSIDE, R
from tests.test_query_screen import S, T, full

OTHER, DAY = "hill.example", 86400


class Leave(unittest.TestCase):
    def setUp(self): self.q = full(); self.l, self.db = self.q.leave, self.q.db

    def go(self, who="Ama", role="owner", now=T, **d): self.n = getattr(self, "n", 900) + 1; r = self.q.keep.apply("m", who, role, "phone", [{"seq": self.n, "at": now, "kind": "site_out", "data": d}], now)[0]; return r["why"] or r["state"]

    def left(self, owner="m", site=None):
        return {t: n for t, c in self.l.tables().items() if (site is None or "site" in c) and (n := self.db.execute(f"select count(*) from {t} where owner=?" + (" and site=?" if site else ""), (owner, *([site] if site else []))).fetchone()[0])}

    def file(self, site=S):
        f = io.BytesIO(); name = self.l.take(self.l.ticket("m", "owner", site, T), f, T); z = zipfile.ZipFile(f); return name, {n: list(csv.reader(io.StringIO(z.read(n).decode("utf-8-sig")))) for n in z.namelist()}

    def test_every_table_is_given_along_or_has_its_reason(self):
        self.assertEqual(set(self.l.tables()), set(FILES) | set(INSIDE)); self.assertFalse(set(FILES) & set(INSIDE)); self.assertEqual(len(set(FILES.values())), len(FILES), "no two files of one name")

    def test_the_file_holds_everything_and_no_secret(self):
        name, f = self.file(); self.assertEqual(name, f"lynkquery {S} 2026-12-25.zip"); raw = str(f)
        self.assertEqual({r[f["followed words.csv"][0].index("word")] for r in f["followed words.csv"][1:]}, {w for w, in self.db.execute("select word from qy_word where owner='m' and site=?", (S,))})
        self.assertEqual(len(f["places.csv"]) - 1, self.db.execute("select count(*) from qy_place where owner='m' and site=?", (S,)).fetchone()[0]); self.assertGreater(len(f), 25)
        for secret in ("secret://", "sampleKey0000001"): self.assertNotIn(secret, raw)
        self.assertTrue(all(OTHER not in str(r) for n in ("websites.csv", "followed words.csv") for r in f[n])); self.assertRegex(raw, r"2026-12-2\d \d\d:\d\d:\d\d")
        self.db.execute("insert into qy_mark values('m',?,'2026-12-01','=1+1')", (S,)); self.assertIn("'=1+1", [c for r in self.file()[1]["notes on days.csv"] for c in r], "no cell runs as a formula")

    def test_a_code_works_once_for_minutes_and_for_the_owner_alone(self):
        for role in ("manager", "staff", "viewer", "client"): self.assertRaises(PermissionError, self.l.ticket, "m", role, S, T)
        self.assertRaises(LookupError, self.l.ticket, "m", "owner", "other.example", T); c = self.l.ticket("m", "owner", S, T); self.assertNotIn(c, str(self.db.execute("select * from qy_ticket").fetchall()))
        self.assertIsNone(self.l.take(c, io.BytesIO(), T + R["ticket_minutes"] * 60)); self.assertTrue(self.l.take(c, io.BytesIO(), T + 60)); self.assertIsNone(self.l.take(c, io.BytesIO(), T + 61)); self.assertIsNone(self.l.take("no", io.BytesIO(), T))

    def test_a_website_goes_after_seven_days_and_can_be_kept_until_then(self):
        self.assertEqual(self.go(who="Joel", role="manager", site=S, on=True), "not_allowed"); self.assertEqual(self.go(site=S, on=True), "accepted"); self.assertEqual(self.l.waits("m"), {S: "2027-01-01"}); self.assertEqual(self.l.day("m", T + 7 * DAY - 1), [])
        self.assertEqual(self.go(site=S, on=False), "accepted"); self.assertEqual(self.go(site=S, on=False), "already_done"); self.assertEqual(self.l.day("m", T + 9 * DAY), []); self.assertEqual(self.q.keep.history("m")[0]["what"] if "what" in self.q.keep.history("m")[0] else self.db.execute("select what from qy_log order by id desc limit 1").fetchone()[0], "site_kept")
        self.q.add_site("n", "https://" + S); self.db.execute("insert into qy_word values('n',?,'rye bread',1)", (S,)); self.db.execute("insert into qy_word values('m',?,'hill bread',1)", (OTHER,)); used, n = self.db.execute("select pages from qy_used where owner='m'").fetchall(), self.left("n"); self.assertTrue(used)
        self.go(site=S, on=True); a = Q.QueryAutomations(types.SimpleNamespace(c=self.q.p.c), self.q); a.site_day("m", {}, T + 7 * DAY)
        self.assertEqual(self.left("m", S), {}); self.assertNotIn(S, self.q.sites("m")); self.assertIn(OTHER, self.q.sites("m")); self.assertEqual(self.db.execute("select count(*) from qy_word where owner='m' and site=? and word='hill bread'", (OTHER,)).fetchone()[0], 1)
        self.assertEqual(self.db.execute("select pages from qy_used where owner='m'").fetchall(), used, "removing and adding again gives no new pages"); self.assertEqual(self.left("n"), n, "the same website at another business is untouched"); self.assertEqual(self.db.execute("select count(*) from qy_minute").fetchone()[0], 0)
        self.assertTrue(all(S not in d for d, in self.db.execute("select about from qy_draft where owner='m'"))); self.assertEqual(self.db.execute("select what, about from qy_log order by id desc limit 1").fetchone(), ("site_gone", S))

    def test_a_website_rests_and_wakes_with_its_figures(self):
        rest = lambda on, who="Ama", role="owner": self.q.keep.apply("m", who, role, "tab", [{"seq": 700 + len(self.did), "at": T, "kind": "site_rest", "data": {"site": S, "on": on}}], T)[0]; self.did = []
        def go(*a): r = rest(*a); self.did.append(r); return r["why"] or r["state"]
        before, reach = self.left("m", S), self.q.within("m"); self.assertIn(S, reach); self.assertEqual(go(True, "Joel", "manager"), "not_allowed"); self.assertEqual(self.l.resting("m"), set()); self.assertEqual(go(True), "accepted")
        self.assertEqual(self.q.within("m"), [x for x in reach if x != S]); self.assertFalse([w for w, _ in self.q.keep.followed("m") if w == S]); self.assertTrue([w for w, _ in self.q.keep.followed("m", True) if w == S], "its words stay to be seen"); self.assertEqual({k: v for k, v in self.left("m", S).items() if k not in ("qy_resting", "qy_log", "qy_last")}, {k: v for k, v in before.items() if k not in ("qy_log", "qy_last")}, "not one figure goes")
        self.db.execute("delete from qy_run where owner='m'")
        with self.assertRaisesRegex(ValueError, "^rests$"): self.q.check.start("m", "owner", S, T)
        n = self.db.execute("select count(*) from qy_run").fetchone()[0]; a = Q.QueryAutomations(types.SimpleNamespace(c=self.q.p.c), self.q); a.weekly_check("m", {}, T); self.assertEqual(self.db.execute("select count(*) from qy_run where owner='m' and site=?", (S,)).fetchone()[0], 0, "nothing starts by itself"); self.assertGreaterEqual(self.db.execute("select count(*) from qy_run").fetchone()[0], n)
        self.assertEqual(self.q.add_site("m", "https://" + S), S); self.assertEqual(len(self.q.sites("m")), len(set(self.q.sites("m")))); self.assertEqual(go(False), "accepted"); self.assertEqual(self.q.within("m"), reach); self.assertTrue(self.q.check.start("m", "owner", S, T))

    def test_a_business_that_leaves_leaves_nothing(self):
        self.q.add_site("n", "https://" + S); n = self.left("n"); self.assertGreater(len(self.left("m")), 35); self.q.forget("m"); self.assertEqual(self.left("m"), {}); self.assertEqual(self.left("n"), n)


if __name__ == "__main__": unittest.main()
