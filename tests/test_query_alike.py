"""Addresses like the business's own, linking websites on one server, own lengths, links of a page with their place, power, and the copy of the own website."""
import io
import json
import os
import sys
import unittest
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_alike as A  # noqa: E402
from services.query_keep import Refused  # noqa: E402
from tests.test_query import platform  # noqa: E402

T, S, F = 1798156800, "bakery.co.rw", "https://bakery.co.rw/"
HTML = '<html lang="en"><head><title>Rye bread of the bakery in Kigali</title></head><body><nav><a href="/">Home</a><a href="/cakes">Cakes</a></nav><main><h1>Rye</h1><p>Our <a href="/cakes">cakes</a> and the <a href="https://mill.example/a">mill</a>.</p><img src="/big.jpg" alt="Bread"></main><aside><a href="/news">News</a></aside><footer><a href="/terms">Terms</a></footer></body></html>'


def web(url, *a, **k):
    b = HTML.encode() if url in (F, F + "cakes", F + "news", F + "terms") else b"x" * 10
    return {"address": url, "status": 200 if url in (F, F + "cakes", F + "news", F + "terms") else 200 if url.endswith("big.jpg") else 404, "headers": {"content-type": "text/html", **({"content-length": "1000000"} if url.endswith("big.jpg") else {})}, "body": b, "ms": 10, "hops": [], "loop": False}


class Alike(unittest.TestCase):
    def setUp(self):
        self.q = Q.QueryCloud(platform("pro"), web); self.q.peek = web; self.q.add_site("m", F); self.n = 0

    def scope(self, **d): return self.q.check._scope("m", {"site": S, "leave": [], "most": None, "every": "week", **d}, T, T)

    def check(self, t=T):
        self.q.check.start("m", "owner", S, t)
        for i in range(400):
            self.q.check.step(t + i * 2)
            if not self.q.check.running("m", S): return t + i * 2
        self.fail("never ended")

    def test_names_one_slip_or_one_ending_away(self):
        self.assertEqual([A.split(x) for x in ("bakery.co.rw", "bakery.example", "shop.bakery.example", "localhost")], [("bakery", "co.rw"), ("bakery", "example"), ("bakery", "example"), ("", "localhost")])
        l = A.near(S); self.assertNotIn(S, l); self.assertEqual(len(l), len(set(l))); self.assertLessEqual(len(l), A.R["most"])
        for x in ("bakry.co.rw", "abkery.co.rw", "bbakery.co.rw", "b4kery.co.rw", "bakery.com", "bakery.shop"): self.assertIn(x, l)
        self.assertIn("mybakery.example", A.near("my-bakery.example")); self.assertTrue(all(x.startswith("cup.") for x in A.near("cup.example")), "a short name has too many neighbours")

    def test_only_those_that_exist_and_only_every_four_weeks(self):
        self.assertFalse(self.q.alike.look("m", S, T)); self.assertIsNone(self.q.alike.report("m", S)["alike"]); asked = []
        def book(n):
            asked.append(n)
            if n.endswith(".store") or n in ("bakery.com", "bakry.co.rw"): return "10.0.0.1"           # .store answers for any name, so it says nothing
            raise OSError("no such name")
        self.q.alike.resolve = book; self.assertTrue(self.q.alike.look("m", S, T)); self.assertEqual(self.q.alike.report("m", S)["alike"], {"day": "2026-12-25", "all": 2, "rows": ["bakry.co.rw", "bakery.com"]})
        n = len(asked); self.assertFalse(self.q.alike.look("m", S, T + 27 * Q.DAY)); self.assertEqual(len(asked), n); self.assertTrue(self.q.alike.look("m", S, T + 28 * Q.DAY))

    def test_linking_websites_on_one_server(self):
        c = [r[1] for r in self.q.db.execute("pragma table_info(qy_linklist)")]; self.q.db.execute(f"insert into qy_linklist({','.join(c)}) values({','.join('?' * len(c))})", [{"owner": "m", "site": S, "of": "", "day": "2026-12-20", "last_day": "2026-12-20"}.get(x, 0) for x in c])
        for h in ("a", "b", "c", "d"): self.q.db.execute("insert into qy_link(owner, site, of, address, target, last_day) values('m',?,'',?,?,'2026-12-20')", (S, f"https://{h}.example/x", F))
        def book(n):
            if n[2:] == "example": return "10.0.0.9" if n[0] != "d" else "10.0.0.8"
            raise OSError
        self.q.alike.resolve = book; self.q.alike.look("m", S, T); self.assertEqual(self.q.alike.report("m", S)["servers"], {"all": 1, "rows": [[3, ["a.example", "b.example", "c.example"]]]})

    def test_links_with_their_place_power_and_the_copy(self):
        self.scope(copy=True); t = self.check(); out = self.q.see._links_of("m", S, F + "cakes")
        self.assertEqual(out, [["/cakes", "cakes", 200, ""], ["https://mill.example/a", "mill", 404, ""], ["/", "Home", 200, "menu"], ["/news", "News", 200, "side"], ["/terms", "Terms", 200, "foot"]])
        p = self.q.check.web("m", S, "2026-12-01")["power"]; self.assertEqual((p["all"], p["rows"][0][1]), (4, 1001)); f = io.BytesIO(); self.q.leave.write("m", S, f); z = zipfile.ZipFile(f)
        names = [x for x in z.namelist() if x.startswith("website/")]; self.assertEqual(len(names), 5); self.assertIn(b"Rye bread of the bakery", z.read(next(x for x in names if "cakes" in x))); self.assertIn(F + "cakes", z.read("website/pages.csv").decode("utf-8-sig"))
        self.scope(); self.assertEqual(self.q.db.execute("select count(*) from qy_copy").fetchone()[0], 0, "switched off: gone"); self.check(t + Q.DAY * 8); self.assertEqual(self.q.db.execute("select count(*) from qy_copy").fetchone()[0], 0)

    def test_own_lengths(self):
        found = lambda: {json.loads(a)["id"] for a, in self.q.db.execute("select about from qy_found where state='open'")}; t = self.check(); self.assertNotIn("title_long", found())
        self.scope(limits={"title_long": 20}); self.check(t + 8 * Q.DAY); self.assertIn("title_long", found())
        for bad in ({"title_long": 1}, {"title_long": 501}, {"title_long": "20"}, {"else": 20}, [1]):
            with self.assertRaises(Refused): self.scope(limits=bad)


if __name__ == "__main__": unittest.main()
