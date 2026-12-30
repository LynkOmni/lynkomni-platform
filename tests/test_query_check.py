"""LynkQuery's whole-website check in the cloud, on a made-up website served by the test: it finds the pages by itself, keeps to the plan
and the robots file, judges with the same checks as the screens, and says what is new, fixed and back."""
import gzip
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_check as C  # noqa: E402
from tests.test_query import answer, platform  # noqa: E402

T, SITE, AT = 1798156800, "bakery.example", "https://bakery.example"
LONG = "We bake every morning before the sun is up and you can collect your order warm from seven. " * 6


def html(title, body, head=""): return f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{title}</title><meta name="viewport" content="width=device-width"><meta name="description" content="About {title}">{head}</head><body><main><h1>{title}</h1><p>{body} {title}</p></main></body></html>'.encode()


class Site:
    """A website in memory. Anything not on it answers 404."""

    def __init__(self):
        self.asked, self.pages = [], {
            "/": html("Fresh bread in Kigali", LONG + '<a href="/rye">Rye bread page</a> <a href="/cakes?utm_source=x">Cakes page</a> <a href="/secret">Secret page</a> <a href="/menu.pdf">Our menu</a> <a href="https://other.example/">Elsewhere</a>'),
            "/rye": html("Rye bread every morning", "Rye. " + LONG), "/cakes": html("Birthday cakes made to order", "Cakes. " + LONG, '<meta name="robots" content="noindex">'), "/secret": html("Secret", LONG)}
        self.moved = {"/old": "/rye"}; self.robots = f"User-agent: *\nDisallow: /secret\nSitemap: {AT}/list.xml.gz"
        self.list = gzip.compress(f"<urlset><url><loc>{AT}/</loc><lastmod>2026-12-01</lastmod></url><url><loc>{AT}/old</loc></url></urlset>".encode())

    def __call__(self, a):
        self.asked.append(a); host, path = a.split("/", 3)[2], "/" + a.split("/", 3)[3]
        if path == "/robots.txt": return {**answer(200, self.robots.encode(), headers={"content-type": "text/plain"}), "address": a}
        if a.startswith("http:") or host != SITE: return {**answer(200, self.pages["/"]), "address": AT + "/", "hops": [{"from": a, "status": 301}]}
        if path == "/list.xml.gz": return {**answer(200, self.list, headers={"content-type": "application/gzip"}), "address": a}
        if path == "/menu.pdf": return {**answer(200, b"%PDF", headers={"content-type": "application/pdf"}), "address": a}
        if path in self.moved: return {**answer(200, self.pages[self.moved[path]], headers={"content-type": "text/html"}), "address": AT + self.moved[path], "hops": [{"from": a, "status": 301}]}
        return {**(answer(200, self.pages[path], headers={"content-type": "text/html; charset=utf-8"}) if path in self.pages else answer(404, b"no")), "address": a}


class Check(unittest.TestCase):
    def setUp(self):
        self.w, self.p = Site(), platform("plus"); self.q = Q.QueryCloud(self.p, self.w); self.c = self.q.check; self.q.add_site("m", AT); self.t = T

    def run_all(self, owner="m"):
        i = self.c.start(owner, "staff", SITE, self.t)
        for _ in range(60):
            self.t += 60; self.c.step(self.t)
            if not self.c.running(owner, SITE): return i
        self.fail("the check never ended")

    def ids(self, page): return {f["id"] for f in self.c.report("m", SITE)["findings"] if f["page"] == AT + page}

    def test_it_finds_the_pages_by_itself_and_judges_them(self):
        self.run_all(); r = self.c.report("m", SITE); asked = [a[len(AT):] for a in self.w.asked if a.startswith(AT)]
        self.assertEqual(r["last"]["pages"], 4, "the front page, rye, cakes and the old address; the closed page and the menu file are not pages of the check")
        self.assertNotIn("/secret", asked); self.assertEqual(asked.count("/rye"), 1); self.assertFalse([a for a in self.w.asked if "other.example" in a]); self.assertEqual(asked.count("/cakes"), 1, "tracking extras are not another page")
        self.assertIn("hidden_from_search", self.ids("/cakes")); self.assertNotIn("hidden_from_search", self.ids("/rye")); self.assertEqual({x for x in self.ids("/old") if "h1" in x or "title" in x}, set(), "an old address is judged by its way, not by the page behind it")
        self.assertTrue(0 < r["last"]["health"] <= 100); self.assertGreater(r["last"]["asked"], 500); self.assertEqual(r["last"]["new"], len(r["findings"])); self.assertFalse(r["running"])
        self.assertEqual(self.q.left("m", self.t), Q.REG["plans"]["plus"]["pages"] - 5, "the probes cost no pages; five pages were read, the menu file too")
        self.assertEqual(self.q.db.execute("select count(*) from qy_part").fetchone()[0], 0, "nothing of a page's text or parts stays"); self.assertNotIn("sun is up", " ".join(str(x) for t in ("qy_run", "qy_found", "qy_page") for x in self.q.db.execute(f"select * from {t}").fetchall()))

    def test_new_fixed_and_back(self):
        self.run_all(); before = self.ids("/rye"); self.w.pages["/rye"] = html("Rye bread every morning", "Rye. " + LONG).replace(b"<h1>", b"<h2>").replace(b"</h1>", b"</h2>"); self.run_all()
        came = self.ids("/rye") - before; self.assertEqual(len(came), self.c.report("m", SITE)["last"]["new"]); self.assertTrue(came); one = sorted(came)[0]
        self.w.pages["/rye"] = html("Rye bread every morning", "Rye. " + LONG); self.run_all(); self.assertEqual((self.ids("/rye"), self.c.report("m", SITE)["last"]["fixed"]), (before, len(came)))
        self.w.pages["/rye"] = self.w.pages["/rye"].replace(b"<h1>", b"<h2>").replace(b"</h1>", b"</h2>"); self.run_all(); self.assertEqual(self.c.report("m", SITE)["last"]["back"], len(came)); self.assertEqual(len(self.c.report("m", SITE)["history"]), 4)
        row = next(r for r in self.c.rows("m") if r["id"] == f"{one} {AT}/rye"); self.assertEqual((row["state"], row["came_back"]), ("open", 1)); self.assertGreater(row["first_seen"], T)

    def test_a_website_that_does_not_answer_keeps_its_last_result(self):
        self.run_all(); good = self.c.report("m", SITE); self.q.visit = lambda a: {**answer(503), "address": a}; self.t += 2 * 86400; self.c.start("m", "owner", SITE, self.t)
        for _ in range(300):
            self.t += 3600; self.c.step(self.t)
            if not self.c.running("m", SITE): break
        r = self.c.report("m", SITE); self.assertEqual(r["findings"], good["findings"]); self.assertEqual(r["last"], good["last"])

    def test_the_plan_the_role_and_one_at_a_time(self):
        with self.assertRaises(PermissionError): self.c.start("m", "viewer", SITE, T)
        with self.assertRaises(LookupError): self.c.start("m", "owner", "none.example", T)
        self.assertEqual(self.c.start("m", "owner", SITE, T), self.c.start("m", "owner", SITE, T + 1)); self.q.forget("m"); self.assertIsNone(self.c.running("m", SITE)); self.q.add_site("m", AT)
        self.q.db.execute("insert into qy_used values('m','2026-12',?)", (Q.REG["plans"]["plus"]["pages"] - 2,)); self.run_all(); self.assertEqual(self.c.report("m", SITE)["last"]["pages"], 2); self.assertEqual(self.q.left("m", T), 0)
        with self.assertRaises(ValueError): self.c.start("m", "owner", SITE, self.t)

    def test_a_hostile_page_never_stops_the_check(self):
        self.w.pages["/rye"] = b"<script>" * 20000 + b"\x00\xff" + b"<div>" * 20000; self.w.pages["/cakes"] = b""; self.run_all(); self.assertEqual(self.c.report("m", SITE)["last"]["pages"], 4)
        self.assertIsNone(C.node({"do": "none of these"})); self.assertIsNone(C.node({"do": "list", "xml": "x" * 10}, seconds=0.001))
        for body, head, want in ((b"caf\xe9", "text/html; charset=ISO-8859-1", "café"), ("é".encode(), "text/html", "é"), (b'<meta charset="windows-1251">\xff', "", "я"), (b"a", "text/html; charset=nonsense", "a"), (b"a", "text/html; charset=base64", "a")): self.assertIn(want, C.text_of(body, {"content-type": head}))

    def test_an_endless_calendar_is_cut_short(self):
        n = iter(range(10 ** 6)); real = self.w.__call__
        self.q.visit = lambda a: {**answer(200, html(f"Day {a[-6:]}", LONG + "".join(f'<a href="/day?d={next(n)}">next</a>' for _ in range(9))), headers={"content-type": "text/html"}), "address": a} if "/day" in a or a == AT + "/" else real(a)
        self.t = T; self.c.start("m", "owner", SITE, T)
        for _ in range(200):
            self.t += 60; self.c.step(self.t)
            if not self.c.running("m", SITE): break
        self.assertFalse(self.c.running("m", SITE)); self.assertLessEqual(self.c.report("m", SITE)["last"]["pages"], C.SAME_PATH + 3)

    def test_the_week_starts_it_and_the_minute_carries_it_on(self):
        self.q.db.execute("insert into qy_visit(owner, site, day, page, source, device, visits) values('m', ?, '2020-01-01', '/', 'direct', 'phone', 5)", (SITE,)); a = Q.QueryAutomations(self.p, self.q); self.addCleanup(lambda: self.assertEqual(self.q.db.execute("select count(*) from qy_visit").fetchone()[0], 0, "old totals go by themselves")); self.assertEqual(a.weekly_check("m", {}, T), {"waiting": 1})
        for i in range(1, 40): a.crawl("m", {}, T + 60 * i)
        self.assertTrue(self.c.report("m", SITE)["last"])

    def test_the_line_on_the_front_page_proves_the_website(self):
        k, n = self.q.keep, [0]

        def go(kind, role="owner", **d):
            n[0] += 1; r = k.apply("m", "Ama", role, "phone", [{"seq": n[0], "at": T, "kind": kind, "data": {"site": SITE, **d}}], T)[0]; return r["state"] if r["state"] == "accepted" else r["why"]
        def look(s): [self.c.step(T + s + i * 5) for i in range(6)]
        self.q.db.execute("delete from qy_wait"); self.assertEqual(self.q.proof("m", SITE), "not_asked"); self.assertEqual(go("counter", on=True), "prove_first"); self.assertNotEqual(go("prove", role="manager"), "accepted")
        self.assertEqual(go("prove"), "accepted"); self.assertEqual(self.q.proof("m", SITE), "waiting"); look(10); self.assertEqual(self.q.proof("m", SITE), "not_found")
        front = self.w.pages["/"]; self.w.pages["/"] = front.replace(b"<main>", self.q.mark("other", SITE).encode()); go("prove"); look(60); self.assertEqual(self.q.proof("m", SITE), "not_found", "another business's line proves nothing")
        self.w.pages["/"] = front.replace(b"<main>", self.q.mark("m", SITE).encode()); go("prove"); self.c.start("m", "owner", SITE, T + 100); look(110); self.assertEqual(self.q.proof("m", SITE), "proven", "read by the check that began at the same moment")
        for i in range(80): self.c.step(T + 200 + i * 20)
        self.assertEqual(self.c.report("m", SITE)["last"]["pages"], 4, "and the check still read every page"); self.assertEqual(go("prove"), "already_done")
        self.assertEqual(go("counter", on=True), "accepted"); self.assertEqual(self.q.db.execute("select count(*) from qy_key").fetchone()[0], 1); self.assertEqual(go("counter", on=False), "accepted"); self.assertEqual(self.q.db.execute("select count(*) from qy_key").fetchone()[0], 0)


if __name__ == "__main__":
    unittest.main()
