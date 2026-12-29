"""One own page looked at once more right after it was mended (services/query_check.py again)."""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q  # noqa: E402
from tests.test_query import platform  # noqa: E402

T, S, F = 1798156800, "bakery.example", "https://bakery.example/"


class Again(unittest.TestCase):
    def setUp(self):
        self.title, self.status, self.more = "", 200, ""; self.q = Q.QueryCloud(platform("pro"), self.web); self.q.peek = self.web; self.q.add_site("m", F); self.t = T; c = self.q.check; c.start("m", "owner", S, T)
        while c.running("m", S): self.t += 2; c.step(self.t)
        self.t += 60

    def web(self, url, *a, **k):
        ok = url in (F, F + "rye"); b = f'<html lang="en"><head><title>{self.title}</title></head><body><h1>Rye bread</h1><p>{"We bake rye bread every day in Kigali. " * 20}</p><a href="/rye">Rye</a><a href="/lost">Lost</a>{self.more}</body></html>'
        return {"address": url, "status": self.status if ok else 404, "headers": {"content-type": "text/html"}, "body": b.encode() if ok else b"", "ms": 5, "hops": [], "loop": False}

    def of(self, i): return self.q.db.execute("select state, times_back from qy_found where page=? and id=?", (F + "rye", i)).fetchone()

    def test_what_was_mended_goes_and_what_was_not_looked_at_stays(self):
        self.assertEqual(self.of("title_empty")[0], "open"); self.assertEqual(self.of("link_broken")[0], "open"); self.title = "Rye bread from our bakery in Kigali"; r = self.q.check.again("m", "owner", S, "/rye", self.t)
        self.assertGreaterEqual(r["gone"], 1); self.assertEqual(self.of("title_empty")[0], "fixed"); self.assertEqual(self.of("link_broken")[0], "open", "it needs the whole website"); self.assertEqual(r["left"], self.q.db.execute("select count(*) from qy_found where page=? and state='open'", (F + "rye",)).fetchone()[0])
        self.title = ""; self.q.check.again("m", "owner", S, "/rye", self.t + 60); self.assertEqual(self.of("title_empty"), ("open", 1))

    def test_how_deep_a_check_goes(self):
        """/ leads to /rye, /rye to /deep: with one tap /deep is not read, and what was known of it stays as it was."""
        c, go = self.q.check, lambda d, **x: self.q.keep.apply("m", "Ama", "owner", "phone", [{"seq": d, "at": self.t, "kind": "scope", "data": {"site": S, "leave": [], "most": None, "every": "week", **x}}], self.t)[0]["state"]
        web = {F: '<title>Front page here</title><a href="/rye">r</a>', F + "rye": '<title>Rye bread here</title><a href="/deep">d</a>', F + "deep": "<p>no title</p>"}; asked = []
        def visit(url, *a, **k): asked.append(url); return {"address": url, "status": 200 if url in web else 404, "headers": {"content-type": "text/html"}, "body": web.get(url, "").encode(), "ms": 5, "hops": [], "loop": False}
        self.q.visit = visit
        def check():
            self.t += 8 * Q.DAY; asked.clear(); c.start("m", "owner", S, self.t)
            while c.running("m", S): self.t += 2; c.step(self.t)
            return F + "deep" in asked
        self.assertTrue(check()); state = lambda: self.q.db.execute("select state from qy_found where page=? and id='title_missing'", (F + "deep",)).fetchone()[0]; self.assertEqual(state(), "open")
        self.assertEqual([go(1, deep=21), go(2, deep="1"), go(3, deep=1)], ["failed"] * 2 + ["accepted"]); self.assertFalse(check()); self.assertEqual(state(), "open", "not read is not mended"); self.assertEqual(self.q.db.execute("select count(*) from qy_own where path='/deep' and what='gone'").fetchone()[0], 0)
        self.assertEqual(go(4, deep=2), "accepted"); self.assertTrue(check())

    def test_a_link_nobody_expected_is_told_at_the_next_check(self):
        c = self.q.check; self.more = '<a href="https://cheap-pills.example/x">y</a><script type="application/ld+json">{"@type": "Product", "name": "Rye"}</script>'; self.t += 8 * Q.DAY; c.start("m", "owner", S, self.t)
        while c.running("m", S): self.t += 2; c.step(self.t)
        got = {(p, w): n for p, w, n in self.q.db.execute("select path, what, now from qy_own")}; self.assertEqual(got[("/rye", "links_new")], "cheap-pills.example"); self.assertEqual(got[("/rye", "data_changed")], "Product")

    def test_what_is_refused(self):
        with self.assertRaises(PermissionError): self.q.check.again("m", "viewer", S, "/rye", self.t)
        self.q.check.again("m", "owner", S, "/rye", self.t)
        with self.assertRaisesRegex(ValueError, "wait"): self.q.check.again("m", "owner", S, "/rye", self.t)
        self.status = 503
        with self.assertRaisesRegex(ValueError, "again"): self.q.check.again("m", "owner", S, "/rye", self.t + 60)
        self.assertEqual(self.of("title_empty")[0], "open"); self.q.check.start("m", "owner", S, self.t + 90)
        with self.assertRaisesRegex(ValueError, "wait"): self.q.check.again("m", "owner", S, "/rye", self.t + 120)

    def test_a_page_that_is_gone_says_so(self):
        self.status = 404; self.q.check.again("m", "owner", S, "/rye", self.t); self.assertIn("page_gone", {json.loads(a)["id"] for a, in self.q.db.execute("select about from qy_found where page=? and state='open'", (F + "rye",))})


if __name__ == "__main__": unittest.main()
