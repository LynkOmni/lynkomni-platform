"""LynkQuery's whole-website check in the cloud, on a made-up website served by the test: it finds the pages by itself, keeps to the plan
and the robots file, judges with the same checks as the screens, and says what is new, fixed and back."""
import datetime as dt
import gzip
import json
import time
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
        self.jar = {}; self.asked, self.pages = [], {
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
        return {**(answer(200, self.pages[path], headers={"content-type": "text/html; charset=utf-8", **({"set-cookie": self.jar[path], "date": "Tue, 29 Dec 2026 10:00:00 GMT"} if path in self.jar else {})}) if path in self.pages else answer(404, b"no")), "address": a}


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
        self.assertNotIn("/secret", asked); self.assertEqual(asked.count("/rye"), 1); self.assertEqual([a for a in self.w.asked if "other.example" in a], ["https://other.example/robots.txt", "https://other.example/"], "of another website only whether the page linked to is there"); self.assertEqual(asked.count("/cakes"), 1, "tracking extras are not another page")
        self.assertIn("hidden_from_search", self.ids("/cakes")); self.assertNotIn("hidden_from_search", self.ids("/rye")); self.assertEqual({x for x in self.ids("/old") if "h1" in x or "title" in x}, set(), "an old address is judged by its way, not by the page behind it")
        self.assertTrue(0 < r["last"]["health"] <= 100); self.assertGreater(r["last"]["asked"], 500); self.assertEqual(r["last"]["new"], len(r["findings"])); self.assertFalse(r["running"])
        self.assertEqual(self.q.left("m", self.t), Q.REG["plans"]["plus"]["pages"] - 5, "the probes cost no pages; five pages were read, the menu file too")
        self.assertEqual(self.q.db.execute("select count(*) from qy_part").fetchone()[0], 0, "nothing of a page's text or parts stays"); self.assertNotIn("sun is up", " ".join(str(x) for t in ("qy_run", "qy_found", "qy_page") for x in self.q.db.execute(f"select * from {t}").fetchall()))

    def test_new_fixed_and_back(self):
        self.run_all(); before = self.ids("/rye"); self.w.pages["/rye"] = html("Rye bread every morning", "Rye. " + LONG).replace(b"<h1>", b"<h2>").replace(b"</h1>", b"</h2>"); self.run_all()
        came = self.ids("/rye") - before; self.assertEqual(len(came), self.c.report("m", SITE)["last"]["new"]); self.assertTrue(came); one = sorted(came)[0]
        self.w.pages["/rye"] = html("Rye bread every morning", "Rye. " + LONG); self.run_all(); self.assertEqual((self.ids("/rye"), self.c.report("m", SITE)["last"]["fixed"]), (before, len(came)))
        # what was done: the faults that went away, on the day they did; health before and after; a live text; a page that was written
        day = lambda n: Q.time.strftime("%Y-%m-%d", Q.time.gmtime(self.t + n * 86400)); made = lambda a=0, b=0: self.c.made("m", SITE, day(a), day(b)); m = made(); h = [x["health"] for x in self.c.report("m", SITE)["history"]]
        self.assertEqual((m["gone"]["all"], {(f["id"], n) for f, n in m["gone"]["rows"]} <= {(i, 1) for i in came}, m["health"], m["live"]["all"], m["pages"]["all"]), (len(came), True, [None, h[-1]], 0, 0)); self.assertEqual((made(1, 5)["gone"]["all"], made(-5, -1)["gone"]["all"], made(1, 5)["health"]), (0, 0, [h[-1]] * 2))
        x = self.q.db.execute; x("insert into qy_fix(owner, site, page, part, state, live_at) values('m',?,?,'title','live',?)", (SITE, AT + "/rye", self.t)); x("insert into qy_fix(owner, site, page, part, state, live_at) values('m',?,?,'title','undone',?)", (SITE, AT + "/", self.t))
        x("insert into qy_writing values('m',?,'rye bread','2026-12','/rye','Ama',?,'')", (SITE, day(0))); m = made(); self.assertEqual((m["live"], m["pages"]), ({"all": 1, "rows": [["/rye", "title"]]}, {"all": 1, "rows": [["rye bread", "/rye"]]}))
        self.w.pages["/rye"] = self.w.pages["/rye"].replace(b"<h1>", b"<h2>").replace(b"</h1>", b"</h2>"); self.run_all(); self.assertEqual(self.c.report("m", SITE)["last"]["back"], len(came)); self.assertEqual(made()["gone"]["all"], 0, "what came back was not done"); self.assertEqual(len(self.c.report("m", SITE)["history"]), 4)
        row = next(r for r in self.c.rows("m") if r["id"] == f"{one} {AT}/rye"); self.assertEqual((row["state"], row["came_back"]), ("open", 1)); self.assertGreater(row["first_seen"], T)

    def test_told_when_much_of_a_text_changed_at_once(self):
        """By hand: 40 words, 10 of them other ones = 25 of 100; the order does not count; a short text says nothing. 40 of 80 words of a page are other ones: 50."""
        W = lambda a, b: " ".join(f"word{i}" for i in range(a, b)); self.assertEqual([C.apart(W(0, 40), W(10, 50)), C.apart(W(0, 40), " ".join(reversed(W(0, 40).split()))), C.apart(W(0, 40), W(0, 40) + " " + W(50, 90)), C.apart("a b", "c d"), C.apart("今日は良い天気です" * 4, "明日は良い天気です" * 4)], [25, 0, 50, None, 12])
        page = lambda a, b: f'<html lang="en"><head><title>Rye bread of the bakery</title></head><body><main><h1>Rye</h1><p>{W(a, b)}</p></main></body></html>'.encode()
        n = [0]
        def go(v): n[0] += 1; r = self.q.keep.apply("m", "Ama", "owner", "phone", [{"seq": n[0], "at": T + n[0], "kind": "scope", "data": {"site": SITE, "leave": [], "most": None, "every": "week", "share": v}}], T + 900)[0]; return r["why"] or r["state"]
        told = lambda: self.q.db.execute("select path, now from qy_own where what='text_much' order by id").fetchall()
        self.assertEqual([go(5), go("25"), go(25)], ["not_complete", "not_complete", "accepted"]); self.assertEqual(self.c.scope("m", SITE)["share"], 25)
        self.w.pages["/rye"] = page(0, 80); self.run_all(); self.assertEqual(told(), []); self.t += 7 * 86400; self.w.pages["/rye"] = page(8, 88); self.run_all(); self.assertEqual(told(), [], "a tenth is under the limit")
        self.t += 7 * 86400; self.w.pages["/rye"] = page(48, 128); self.run_all(); self.assertEqual(told(), [("/rye", "50%")]); self.t += 7 * 86400; self.run_all(); self.assertEqual(len(told()), 1, "told once")
        self.assertIn("text_much", [r["what"] for r in self.c.own_changes("m", SITE, self.t)]); go(None); self.t += 7 * 86400; self.w.pages["/rye"] = page(300, 400); self.run_all(); self.assertEqual(len(told()), 1, "nothing is told when it was not asked for")

    def test_texts_nobody_changed_and_few_own_links(self):
        """The text counts from the day it was last different; a price that changes starts it again; menus do not count."""
        P = lambda text, menu="": f'<html lang="en"><head><title>Rye bread of the bakery</title></head><body><nav>{menu}</nav><main><h1>Rye</h1><p>{text}</p></main></body></html>'
        x = {"owner": "m", "site": SITE, "address": f"https://{SITE}/still"}; day = lambda d: time.strftime("%Y-%m-%d", time.gmtime(T + d * 86400)); self.q.keep.apply("m", "Ama", "owner", "x", [], T); had = self.q.db.execute("select kept from qy_print where address=?", (x["address"],)).fetchone(); self.assertIsNone(had)
        def look(html, d, status=200): self.c._daily_seen({**x, "answer": {"status": status, "hops": [], "loop": False, "address": x["address"], "body": html.encode(), "headers": {"content-type": "text/html; charset=utf-8"}, "ms": 100}}, T + d * 86400)
        since = lambda: json.loads(self.q.db.execute("select kept from qy_print where address=?", (x["address"],)).fetchone()[0])["since"]
        look(P("A loaf costs 1,200 francs."), 0); look(P("A loaf costs 1,200 francs.", "Home"), 5); look("", 6, 503); self.assertEqual(since(), day(0)); s = self.c.still("m", SITE, {"/still": 4}, day(364)); self.assertEqual((s["months"], s["all"]), (12, 0))
        s = self.c.still("m", SITE, {"/still": 4}, day(367)); self.assertEqual((s["from"], s["rows"]), (day(0), [["/still", day(0), 4]])); look(P("A loaf costs 1,300 francs."), 20); self.assertEqual(since(), day(20))
        n = [0]
        def go(**d): n[0] += 1; r = self.q.keep.apply("m", "Ama", "owner", "phone", [{"seq": n[0], "at": T + n[0], "kind": "scope", "data": {"site": SITE, "leave": [], "most": None, "every": "week", **d}}], T + 900)[0]; return r["why"] or r["state"]
        self.assertEqual([go(still=4), go(few=0), go(few=21), go(still="3"), go(still=3, few=2)], ["not_complete"] * 4 + ["accepted"]); c = self.c.scope("m", SITE); self.assertEqual((c["still"], c["few"]), (3, 2))
        self.q.db.execute("delete from qy_web"); [self.q.db.execute("insert into qy_web(owner, site, address, path, links, taps) values('m',?,?,?,?,?)", (SITE, p, p, l, t)) for p, l, t in (("/", 0, 0), ("/a", 1, 1), ("/b", 2, 1), ("/lost", 0, None))]
        w = self.c.web("m", SITE, day(-27)); self.assertEqual(w["few"], {"n": 2, "all": 1, "rows": [["/a", 1, 0]]})

    def test_a_finding_set_aside_until_a_day(self):
        self.q.keep.apply("m", "Ama", "owner", "x", [], T); n = [0]; self.run_all(); one = self.c.report("m", SITE)["findings"][0]; health = self.c.report("m", SITE)["last"]["health"]; day = lambda d: time.strftime("%Y-%m-%d", time.gmtime(T + d * 86400))
        def do(until, one=one): n[0] += 1; return self.q.keep.apply("m", "Ama", "owner", "phone", [{"seq": n[0], "at": T + n[0], "kind": "aside", "data": {"site": SITE, "id": one["id"], "page": "", "why": "New shop in spring", "on": True, "until": until}}], T + 900)[0]["why"]
        for bad in (day(0), day(-1), day(800), "soon", 7): self.assertEqual(do(bad), "not_complete", bad)
        self.assertIsNone(do(day(10))); self.assertEqual(self.c.asides("m", SITE)[0]["until"], day(10)); self.assertGreaterEqual(self.c.report("m", SITE)["last"]["health"], health, "one light finding may be less than a whole point")
        self.c.aside_day("m", T + 9 * 86400); self.assertEqual(len(self.c.asides("m", SITE)), 1); self.c.aside_day("m", T + 10 * 86400); self.assertEqual((self.c.asides("m", SITE), self.c.report("m", SITE)["last"]["health"]), ([], health)); self.assertIn(one["id"], {f["id"] for f in self.c.report("m", SITE)["findings"]})
        for f in self.c.report("m", SITE)["findings"]: self.assertIsNone(do(day(20), f))
        self.assertGreater(self.c.report("m", SITE)["last"]["health"], health); self.c.aside_day("m", T + 20 * 86400); self.assertEqual(self.c.report("m", SITE)["last"]["health"], health, "all together move it, and all come back")

    def test_a_finding_set_aside_no_longer_counts(self):
        """The health is worked out by hand from the findings: high 5, medium 2, low 1, taken from what was asked."""
        self.q.keep.apply("m", "Ama", "owner", "x", [], T); n = [0]
        def do(i, page="", on=True, why="We sell only online", who="Ama", role="owner"):
            n[0] += 1; return self.q.keep.apply("m", who, role, "phone", [{"seq": n[0], "at": T + n[0], "kind": "aside", "data": {"site": SITE, "id": i, "page": page, "why": why, "on": on, "who": "Somebody else"}}], T + 900)[0]["why"]
        def r(): x = self.c.report("m", SITE); return x["last"], x["findings"], x["all"]
        cost = lambda l: sum({"high": 5, "medium": 2, "low": 1}[f["level"]] for f in l)
        self.run_all(); last, found, many = r(); asked, lost = last["asked"], cost(found); self.assertEqual(last["health"], (asked - lost) * 100 // asked, "nothing twice on one page here")
        by = {}; [by.setdefault(f["id"], []).append(f) for f in found]; i = max(by, key=lambda k: (len(by[k]), cost(by[k]))); self.assertGreater(len(by[i]), 1); one = by[i][0]
        self.assertEqual((do(i, role="staff"), do(i, why=" "), do("never_found"), do(i, "https://other.example/")), ("not_allowed", "not_complete", "not_found", "not_complete")); self.assertEqual(r()[2], many)
        self.assertIsNone(do(i, one["page"])); last, found, now = r(); self.assertEqual((now, last["health"]), (many - 1, (asked - lost + cost([one])) * 100 // asked)); self.assertNotIn((i, one["page"]), {(f["id"], f["page"]) for f in found})
        self.assertIsNone(do(i)); last, found, now = r(); self.assertEqual((now, last["health"]), (many - len(by[i]), (asked - lost + cost(by[i])) * 100 // asked)); a = self.c.asides("m", SITE); self.assertEqual([(x["page"], x["why"], x["who"], x["n"]) for x in a], [("", "We sell only online", "Ama", len(by[i])), (one["page"], "We sell only online", "Ama", 1)], "who did it comes from the session")
        health = last["health"]; self.run_all(); last = r()[0]; self.assertEqual((last["health"], last["new"], last["fixed"], last["back"], r()[2]), (health, 0, 0, 0, now), "the next check leaves it aside")
        row = next(x for x in self.c.rows("m") if x["id"] == f"{i} {one['page']}"); self.assertEqual(row["state"], "set_aside")
        self.assertIsNone(do(i, on=False)); self.assertEqual(r()[2], many - 1, "the one page is still set aside"); self.assertIsNone(do(i, one["page"], on=False)); last, found, now = r(); self.assertEqual((now, last["health"]), (many, (asked - lost) * 100 // asked)); self.assertEqual(do(i, on=False), "not_found")
        # a page that hides itself is still told as hidden, whoever set the finding aside
        self.assertIsNone(do("hidden_from_search")); self.assertEqual(self.q.db.execute("select state from qy_found where id='hidden_from_search'").fetchall(), [("aside",)]); self.assertNotIn(AT + "/cakes", self.q.see.page_list("m", SITE))
        self.c.forget("m"); self.assertEqual(self.q.db.execute("select count(*) from qy_aside").fetchone(), (0,))

    def test_what_changed_on_the_own_website(self):
        """Worked out by hand: three checks on 21 December, 22 December and 12 January; 10 visits a day to /rye before the change, 4 after it."""
        own = lambda: [(r["day"], r["what"], r["n"], [x["address"][len(AT):] for x in r["pages"]]) for r in self.c.own_changes("m", SITE, self.t)]
        self.w.pages["/"] = self.w.pages["/"].replace(b"</p></main>", b"".join(b'<a href="/n%d">More bread number %d</a> ' % (i, i) for i in range(8)) + b"</p></main>"); self.w.pages.update({f"/n{i}": html(f"Bread number {i}", LONG) for i in range(8)})
        self.run_all(); self.assertEqual(own(), [], "at the first check nothing is new")
        d1 = Q.time.strftime("%Y-%m-%d", Q.time.gmtime(self.t)); day = lambda n: (C.dt.date.fromisoformat(d2) + C.dt.timedelta(days=n)).isoformat()
        self.t += 86400; d2 = Q.time.strftime("%Y-%m-%d", Q.time.gmtime(self.t)); self.assertLess(d1, d2)
        self.w.pages["/rye"] = html("Rye bread from 3,500", "Rye. " + LONG).replace(b"<h1>Rye bread from 3,500", b"<h1>Rye bread every morning").replace(b"About Rye bread from 3,500", b"About Rye bread every morning")   # the title alone
        self.w.pages["/cakes"] = html("Birthday cakes made to order", "Cakes. " + LONG)                                # may be found again
        self.w.pages["/n0"] = html("Bread number 0", "Short.").replace(b"</h1>", b" now</h1>")                         # another heading and almost no text
        self.w.pages["/n1"] = html("Bread number 1", LONG, '<meta name="robots" content="noindex">')
        del self.w.pages["/n2"]; self.w.moved["/n3"] = "/rye"; self.w.pages["/new"] = html("New bread", LONG); self.w.pages["/n4"] = html("Bread number 4", LONG + '<a href="/new">New bread</a>')
        self.run_all(); got = own(); self.assertEqual({(w, n, *p) for _, w, n, p in got}, {("title_changed", 1, "/rye"), ("shown", 1, "/cakes"), ("heading_changed", 1, "/n0"), ("text_cut", 1, "/n0"), ("hidden", 1, "/n1"), ("gone", 1, "/n2"), ("moved", 1, "/n3"), ("new", 1, "/new")})
        self.assertEqual({d for d, *_ in got}, {d2}); one = lambda w: next(r for r in self.c.own_changes("m", SITE, self.t) if r["what"] == w)
        self.assertEqual(one("title_changed")["pages"], [{"address": AT + "/rye", "was": "Rye bread every morning", "now": "Rye bread from 3,500"}]); self.assertEqual(one("moved")["pages"][0]["now"], AT + "/rye"); self.assertIsNone(one("title_changed")["visits"], "too early to say anything about visits")
        # 21 days later: 20 whole days after the change, 20 before; the day itself counts on neither side
        self.t = T + 21 * 86400 + (self.t - T) % 86400 + 86400 * ((self.t - T) // 86400 - 1); n = (C.dt.date.fromisoformat(Q.time.strftime("%Y-%m-%d", Q.time.gmtime(self.t))) - C.dt.date.fromisoformat(d2)).days; self.assertEqual(n, 20)
        for i in range(-40, n + 1): self.q.db.execute("insert into qy_visit(owner, site, day, page, source, visits) values('m',?,?,'/rye','search',?)", (SITE, day(i), 10 if i < 0 else 99 if i == 0 else 4))
        self.assertEqual(one("title_changed")["visits"], {"days": 19, "before": 190, "after": 76})
        # a server that fails for a moment changes nothing; the same check again finds nothing; a page that is there again is back
        self.w.pages["/n2"] = html("Bread number 2", LONG); self.run_all(); self.assertEqual([x[1:] for x in own() if x[0] != d2], [("back", 1, ["/n2"])]); before = len(own()); self.t += 86400; self.run_all(); self.assertEqual(len(own()), before)
        # a new template: every page gets another description on one day, and that is one line
        self.t += 86400; self.w.pages = {k: v.replace(b'content="About ', b'content="All about ') for k, v in self.w.pages.items()}; self.run_all(); top = own()[0]; self.assertEqual((top[1], top[2]), ("desc_changed", 11)); self.assertEqual(top[3][0], "/rye", "the most visited first"); self.assertEqual(len(top[3]), 3)
        rows = self.c.own_rows("m", SITE); self.assertEqual(len(rows), 8 + 1 + 11); self.assertEqual(self.c.own_rows("m", one=rows[3]["id"]), [rows[3]]); self.assertEqual(self.c.own_rows("m", after=rows[17]["id"]), rows[18:]); self.assertEqual(self.c.own_rows("m", one="x y"), [])
        with self.assertRaises(Exception): self.c.own_changes("other", SITE, self.t)
        self.c.forget("m"); self.assertEqual(self.q.db.execute("select (select count(*) from qy_own) + (select count(*) from qy_print)").fetchone()[0], 0)

    def test_a_businesss_own_checks(self):
        """Worked out by hand on four pages that open: /, /rye, /cakes and /sale; /old sends on to /rye and is not asked."""
        n = [0]
        def go(kind="rule", role="staff", part="", how="say", words=""): n[0] += 1; r = self.q.keep.apply("m", "Keza", role, "phone", [{"seq": n[0], "at": self.t, "kind": kind, "data": {"site": SITE, "part": part, "how": how, "words": words}}], self.t)[0]; return r["why"] or r["state"]
        self.w.pages["/"] = self.w.pages["/"].replace(b"Our menu", b"Our menu</a> <a href='/sale'>Big sale"); self.w.pages["/sale"] = html("Big sale", LONG + "<b>Free</b>  delivery &amp; more<script>track('AB-77')</script><!-- Coming soon -->")
        for x in (dict(words="free delivery & more"), dict(how="not_say", words="coming soon"), dict(how="code", words="ab-77", part="/sale"), dict(how="not_code", words="Coming soon"), dict(words="Rye", part="/ry"), dict(words="x", part="/nowhere")): self.assertEqual(go(**x), "accepted")
        for bad in (dict(words=" "), dict(how="maybe", words="x"), dict(part="shop", words="x"), dict(words="x" * 201)): self.assertEqual(go(**bad), "not_complete", bad)
        self.assertEqual(go(role="viewer", words="x"), "not_allowed"); see = lambda: [(r["pages"], r["broken"], r["shown"]) for r in self.c.rules("m", SITE)]; self.assertEqual(see(), [(None, None, [])] * 6)
        self.t += 60; self.run_all(); self.assertEqual(see(), [(4, 3, ["/", "/cakes", "/rye"]), (4, 0, []), (1, 0, []), (4, 1, ["/sale"]), (1, 0, []), (0, 0, [])])
        # a check made later knows nothing before the next website check; one taken away leaves nothing; a page that is gone counts no more
        self.assertEqual(go(how="not_say", words="cakes"), "accepted"); self.assertEqual(see()[-1], (None, None, [])); self.assertEqual(go("rule_out", part="/nowhere", words="x"), "accepted"); del self.w.pages["/sale"]; self.t += 86400; self.run_all()
        self.assertEqual(see()[0], (3, 3, ["/", "/cakes", "/rye"])); self.assertEqual(see()[-1][:2], (3, 2)); self.assertEqual(len(see()), 6); self.c.forget("m"); self.assertEqual(self.q.db.execute("select (select count(*) from qy_rule) + (select count(*) from qy_rulehit)").fetchone(), (0,))

    def test_one_thing_taken_from_every_page(self):
        """By hand: / says no price, /rye says Price: 3,500 RWF, /cakes says it in its code only; the marks are found whatever their capitals."""
        n = [0]
        def go(kind="rule", **d): n[0] += 1; r = self.q.keep.apply("m", "Keza", "staff", "phone", [{"seq": n[0], "at": self.t, "kind": kind, "data": {"site": SITE, "part": "", "how": "take", **d}}], self.t)[0]; return r["why"] or r["state"]
        self.w.pages["/rye"] = html("Rye bread every morning", "Rye. " + LONG + "<p>PRICE: <b>3,500</b> RWF</p>"); self.w.pages["/cakes"] = html("Birthday cakes", "Cakes. " + LONG, '<meta name="price" content="Price: 9,000 RWF">')
        for bad in ("Price:", "Price: … ", "… RWF", "a … b … c"): self.assertEqual(go(words=bad), "not_complete", bad)
        self.assertEqual(go(words="Price: … RWF"), "accepted"); self.run_all(); r = self.c.rules("m", SITE)[0]
        self.assertEqual((r["pages"], r["broken"], r["shown"], r["taken"]), (3, 1, ["/"], [["3,500", 1, "/rye"], ["9,000", 1, "/cakes"]]))
        self.w.pages["/rye"] = self.w.pages["/rye"].replace(b"3,500", b"3,900") if isinstance(self.w.pages["/rye"], bytes) else self.w.pages["/rye"].replace("3,500", "3,900"); self.t += 8 * 86400; self.run_all()
        self.assertEqual(self.q.db.execute("select path, was, now from qy_own where what='taken'").fetchall(), [("/rye", "3,500", "3,900")], "told once, with the price before; the first check told nothing"); self.t += 8 * 86400; self.run_all(); self.assertEqual(self.q.db.execute("select count(*) from qy_own where what='taken'").fetchone(), (1,))
        self.assertEqual(go("rule_out", words="Price: … RWF"), "accepted"); self.assertEqual(self.q.db.execute("select count(*) from qy_taken").fetchone(), (0,))

    def test_how_soon_a_kind_of_fault_is_to_be_fixed(self):
        """The health follows the business's own choice: a kind that takes 2 for each page takes 5 or 1 instead; the usual choice brings the old number back."""
        n = [0]
        def go(level, i, role="manager"): n[0] += 1; r = self.q.keep.apply("m", "Joel", role, "phone", [{"seq": n[0], "at": self.t, "kind": "soon", "data": {"site": SITE, "id": i, "level": level}}], self.t)[0]; return r["why"] or r["state"]
        self.run_all(); one = lambda sql, *a: self.q.db.execute(sql, a).fetchall(); health, asked, lost = one("select health, asked, json_extract(facts,'$.lost') from qy_run order by id desc limit 1")[0]; self.assertEqual(health, (asked - lost) * 100 // asked)
        i, k = one("select id, sum(coalesce(json_extract(about,'$.same'),1)) from qy_found where state='open' and level='medium' group by id order by count(*) desc, id limit 1")[0]; now = lambda: one("select health from qy_run order by id desc limit 1")[0][0]
        self.assertEqual([go("high", i, "staff"), go("now", i), go("high", "nothing")], ["not_allowed", "not_complete", "not_found"]); before = one("select page, id, about, place from qy_found order by page, id")
        self.assertEqual(go("high", i), "accepted"); self.assertEqual(now(), (asked - lost - 3 * k) * 100 // asked); self.assertEqual({r[0] for r in one("select level from qy_found where id=?", i)}, {"high"}); self.assertEqual(self.c.soon("m", SITE), {i: "high"})
        self.t += 8 * 86400; self.run_all(); self.assertEqual({r[0] for r in one("select level from qy_found where id=? and state='open'", i)}, {"high"}, "the next check keeps it"); self.assertEqual(now(), (asked - lost - 3 * k) * 100 // asked)
        self.assertEqual(go("low", i), "accepted"); self.assertEqual(now(), (asked - lost + k) * 100 // asked); self.assertEqual(go("medium", i), "accepted"); self.assertEqual(now(), health); self.assertEqual(self.c.soon("m", SITE), {}); self.assertEqual([r[2] for r in before], [r[2] for r in one("select page, id, about, place from qy_found order by page, id")])

    def test_the_robots_file_and_the_page_list_are_watched(self):
        see = lambda: self.q.db.execute("select what, was, now from qy_own where what like 'robots%' or what='list_changed' order by id").fetchall(); look = lambda text: self.c.robots_seen("m", SITE, text, self.t); self.run_all(); self.assertEqual(see(), [], "the first look only remembers")
        self.q.db.execute("delete from qy_frame"); look("User-agent: *\nDisallow: /cart"); look("# a note\nUser-agent: *\nDisallow:  /cart"); self.assertEqual(see(), [], "a note and a blank change nothing")
        look("User-agent: *\nDisallow: /cart\nDisallow: /old"); look("User-agent: *\nDisallow: /"); look(""); self.assertEqual(see(), [("robots_changed", "", "Disallow: /old"), ("robots_closed", "", "Disallow: /"), ("robots_changed", "User-agent: * · Disallow: /", "")])
        fr = lambda n, st=200: self.c._frames("m", SITE, {"robots_status": 0, "list_ok": n is not None, "list_n": n, "list_status": st}, self.t); [fr(100), fr(110), fr(None, 503), fr(80), fr(None, 404)]
        self.assertEqual(see()[3:], [("list_changed", "110", "80"), ("list_changed", "80", "0")], "100 to 110 is little; no answer says nothing")

    def test_what_the_pages_say_most_often(self):
        """Sentences are not crossed, little words never stand at an edge, what stands on every page is left out, and only the longest group is named."""
        body = {"/": "Our shop. Fresh rye bread with seeds. Order here today.", "/a": "Fresh rye bread with seeds is baked. Order here today.", "/b": "We sell Fresh Rye Bread. Honey cake. Order here today.", "/c": "Honey cake with nuts. Order here today.", "/d": "Honey. Cake. Order here today."}
        run = self.q.db.execute; [run("insert into qy_web(owner, site, address, path, links) values('m',?,?,?,1)", (SITE, AT + p, p)) for p in body]; [self.q._keep_page("m", AT + p, "t", "", w, False, T) for p, w in body.items()]; self.c._phrases("m", SITE)
        self.assertEqual(run("select phrase, pages, n from qy_phrase order by pages desc, n desc, phrase").fetchall(), [("fresh rye bread", 3, 3), ("fresh rye bread with seeds", 2, 2), ("honey cake", 2, 2)])

    def test_what_differs_from_the_check_before(self):
        self.run_all(); web = lambda: self.c._web("m", SITE, "2026-01-01"); self.assertIsNone(web()["differ"], "one check has nothing beside it")
        self.w.pages["/rye"] = html("Rye bread every morning", "Rye. " + LONG[:200]); self.w.pages["/"] = html("Fresh bread in Kigali", LONG + '<a href="/cakes">Cakes page</a> <a href="/new">New page</a>'); self.w.pages["/new"] = html("New page", LONG + '<a href="/rye">Rye bread page</a>'); self.t += 8 * 86400; self.run_all()
        d = {p: x for p, *x in web()["differ"]["rows"]}; self.assertEqual(d["/rye"][2], [1, 2]); a, b = d["/rye"][0]; self.assertGreater(a, 100); self.assertLess(b, 60); self.assertNotIn("/new", d, "nothing stands beside a new page"); self.assertIsNone(d["/rye"][1])
        self.t += 8 * 86400; self.run_all(); self.assertEqual(web()["differ"], {"all": 0, "rows": []})

    def test_styles_and_scripts_that_could_be_smaller(self):
        self.assertEqual([C.loose("a{\n  b: c;\n\n  /* a note\n  goes on */\n}\n", "css"), C.loose("/*! keep */\nx();", "js"), C.loose("  // off\nx('// in');", "js"), C.loose("  // stays\nx", "css")], [29, 0, 9, 2])
        css = ("body {\n" + "          color: red;\n" * 200 + "}\n").encode(); self.w.files = {"/big.css": css, "/own.js": b"x();" * 500}; old = self.w.__class__.__call__
        def call(a):
            p = "/" + a.split("/", 3)[3]
            if a.startswith(AT) and p in self.w.files: self.w.asked.append(a); return {**answer(200, self.w.files[p], headers={"content-type": "text/plain"}), "address": a}
            return old(self.w, a)
        self.q.visit = self.q.peek = call; self.w.pages["/rye"] = html("Rye bread every morning", "Rye. " + LONG, '<link rel=stylesheet href="/big.css"><script src="/own.js"></script><link rel=stylesheet href="https://other.example/x.css">'); self.run_all(); used = self.q.db.execute("select sum(pages) from qy_used").fetchone()
        for i in range(10): self.c.step(self.t + 60 * i)
        got = self.c._web("m", SITE, "2026-01-01")["looser"]; self.assertEqual(got, {"all": 1, "rows": [[AT + "/big.css", 3, 5, 1]]}); self.assertEqual(self.q.db.execute("select sum(pages) from qy_used").fetchone(), used, "costs no page of the plan"); n = self.w.asked.count(AT + "/big.css")
        self.t += 8 * 86400; self.run_all()
        for i in range(10): self.c.step(self.t + 60 * i)
        self.assertEqual(self.w.asked.count(AT + "/big.css"), n + 1, "the same size is not read again, only looked at")

    def test_a_sharing_picture_that_is_gone(self):
        """It is looked at like the other files, and never counted into the weight of the page."""
        self.w.pages["/rye"] = html("Rye bread every morning", "Rye. " + LONG, '<meta property="og:image" content="/gone-share.jpg">'); self.run_all()
        self.assertIn("share_picture_broken", self.ids("/rye")); self.assertNotIn("picture_broken", self.ids("/rye")); self.assertNotIn("share", [r[0] for r in self.c._web("m", SITE, "2026-01-01")["files"]["rows"]])

    def test_chosen_pages_are_read_every_day(self):
        n = [0]
        def go(role="manager", **d): n[0] += 1; r = self.q.keep.apply("m", "Joel", role, "phone", [{"seq": n[0], "at": self.t, "kind": "daily", "data": {"site": SITE, "on": True, **d}}], self.t)[0]; return r["why"] or r["state"]
        self.assertEqual([go(path=p) for p in ("/rye", "rye", "//x", "/a b")] + [go("viewer", path="/x"), go(path="/no", on=False)], ["accepted", "not_complete", "not_complete", "not_complete", "not_allowed", "not_found"]); self.run_all(); told = lambda: self.q.db.execute("select path, what from qy_own order by id").fetchall(); self.assertEqual(told(), [])
        used = lambda: self.q.db.execute("select sum(pages) from qy_used").fetchone()[0]; before = used(); self.w.pages["/rye"] = html("Rye bread and rolls every day", "Rye. " + LONG); self.w.pages["/cakes"] = html("Other cakes now", "Cakes. " + LONG)
        self.t += 86400; self.c.daily_day("m", self.t); self.c.daily_day("m", self.t)
        for i in range(20): self.c.step(self.t + 30 * i)
        self.assertEqual({p for p, _ in told()}, {"/rye"}, "only the chosen page"); self.assertIn(("/rye", "title_changed"), told()); self.assertEqual(used() - before, 1); k = len(told()); self.t += 86400; self.c.daily_day("m", self.t)
        for i in range(20): self.c.step(self.t + 30 * i)
        self.assertEqual((len(told()), used() - before), (k, 2), "the same page again says nothing"); self.assertEqual(go(path="/rye", on=False), "accepted"); self.assertEqual(self.c.dailies("m", SITE), [])

    def test_kinds_of_faults_by_the_visits_on_their_pages(self):
        self.run_all(); run = self.q.db.execute; run("delete from qy_found"); [run("insert into qy_found(owner, site, page, id, about, level, state) values('m',?,?,?,'{}','low','open')", (SITE, AT + p, i)) for p, i in (("/rye", "title_long"), ("/cakes", "title_long"), ("/rye", "slow_start"), ("/none", "page_gone"))]
        [run("insert into qy_visit(owner, site, day, page, source, device, visits, views) values('m',?,'2026-12-20',?,'search','phone',?,?)", (SITE, p, v, v)) for p, v in (("/rye", 30), ("/cakes", 12))]
        self.assertEqual(self.c._web("m", SITE, "2026-12-01")["risk"], [["title_long", 2, 42], ["slow_start", 1, 30]])

    def test_pages_without_the_visitor_counter(self):
        """With the counter off nothing is said; with it on, pages whose code does not hold the business's own key are named."""
        self.run_all(); web = lambda: self.c._web("m", SITE, "2026-01-01")["way"]["blind"]; self.assertIsNone(web())
        self.q.db.execute("insert into qy_key values('k77','m',?,0)", (SITE,)); self.w.pages["/rye"] = html("Rye bread every morning", "Rye. " + LONG + '<script defer src="https://a.example/lynk.js" data-to="https://a.example/k77"></script>'); self.t += 8 * 86400; self.run_all()
        got = web(); self.assertEqual(got["all"], len(got["rows"])); self.assertIn("/cakes", got["rows"]); self.assertNotIn("/rye", got["rows"])

    def test_words_that_may_be_typed_wrong(self):
        """The three pages that open all say collect, morning and order; /rye alone says colect and mornings. Another ending is no slip, a name with a capital neither."""
        self.w.pages["/rye"] = html("Rye bread every morning", "Rye. " + LONG + " You colect it on mornings. Sunrsie orders. Orderd by Morring.")
        self.w.pages["/cakes"] = html("Birthday cakes", "Cakes. " + LONG); self.run_all(); self.assertEqual(self.c.slips("m", SITE), {"all": 1, "rows": [["colect", "collect", "/rye"]]})
        put = lambda i, role="owner", on=True: (lambda r: r["why"] or r["state"])(self.q.keep.apply("m", "Ama", role, "phone", [{"seq": 100 + len(i) + on, "at": self.t, "kind": "aside", "data": {"site": SITE, "id": i, "page": "", "why": "Right", "on": on}}], self.t)[0])
        self.assertEqual(put("word:nothing"), "not_found"); self.assertEqual(put("word:colect"), "accepted"); self.assertEqual(self.c.slips("m", SITE)["all"], 0)

    def test_the_language_a_website_is_asked_for(self):
        self.assertEqual(self.c.scope("m", SITE)["lang"], ""); go = lambda n, lang: (lambda r: r["why"] or r["state"])(self.q.keep.apply("m", "Ama", "owner", "phone", [{"seq": n, "at": self.t, "kind": "scope", "data": {"site": SITE, "leave": [], "most": None, "every": "week", "lang": lang}}], self.t)[0])
        for i, bad in enumerate(("french", "fr\r\nX: 1", 5)): self.assertEqual(go(i + 1, bad), "not_complete")
        self.assertEqual(go(9, "pt-BR"), "accepted"); said = []; was = self.q.visit; self.q.visit = lambda a, **more: (said.append(more.get("lang")), was(a))[1]; self.run_all(); self.assertIn("pt-BR", said)

    def test_an_own_check_for_one_group_of_pages(self):
        """The group holds /rye and /cakes of the three pages that open; /cakes alone says cakes. Without the group the check goes too."""
        n = [0]
        def go(kind, **d): n[0] += 1; r = self.q.keep.apply("m", "Keza", "staff", "phone", [{"seq": n[0], "at": self.t, "kind": kind, "data": {"site": SITE, **d}}], self.t)[0]; return r["why"] or r["state"]
        rule = lambda part: go("rule", part=part, how="say", words="cakes"); self.assertEqual(rule("group:Sweet"), "not_found"); self.assertEqual(go("bunch", name="Sweet", begins=["/rye", "/cakes"]), "accepted"); self.assertEqual(rule("group:Sweet"), "accepted")
        self.run_all(); r = self.c.rules("m", SITE)[0]; self.assertEqual((r["part"], r["pages"], r["broken"], r["shown"]), ("group:Sweet", 2, 1, ["/rye"])); self.assertEqual(go("bunch", name="Sweet", begins=["/cakes"]), "accepted"); self.t += 86400; self.run_all(); self.assertEqual([(x["pages"], x["broken"]) for x in self.c.rules("m", SITE)], [(1, 0)])
        self.assertEqual(go("bunch_out", name="Sweet"), "accepted"); self.assertEqual(self.c.rules("m", SITE), []); self.assertEqual(self.q.db.execute("select count(*) from qy_rulehit").fetchone(), (0,))

    def test_only_some_pages_extras_a_slow_pace_and_an_own_hour(self):
        """By hand: only /cakes and what begins with it; the very pages /rye and /; extras named go away; Tuesday 05:00 in Kigali is 03:00 in London's winter."""
        n = [0]
        def go(**d): n[0] += 1; r = self.q.keep.apply("m", "Joel", "manager", "phone", [{"seq": n[0], "at": self.t, "kind": "scope", "data": {"site": SITE, "leave": [], "most": None, "every": "week", **d}}], self.t)[0]; return r["why"] or r["state"]
        for bad in (dict(only=["shop"]), dict(only=["/x"] * 1001), dict(drop=["a b"]), dict(day=7, hour=1, zone="UTC"), dict(day=1), dict(day=1, hour=3, zone="Moon/Base"), dict(day=1, hour=True, zone="UTC")): self.assertEqual(go(**bad), "not_complete", bad)
        read = lambda: {p for p, in self.q.db.execute("select path from qy_web where owner='m'")}; self.run_all(); before = read(); self.assertEqual(before, {"/", "/cakes", "/rye"})
        self.assertEqual(go(only=["/cakes"]), "accepted"); self.t += 86400; self.run_all(); self.assertEqual(read(), {p for p in before if p == "/" or p.startswith("/cakes")}); self.assertEqual(self.c.report("m", SITE)["last"]["fixed"], 0); self.assertFalse(self.q.db.execute("select 1 from qy_found where page=?", (AT + "/rye",)).fetchone())
        self.assertEqual(go(only=["/rye"], exact=True), "accepted"); self.t += 86400; self.run_all(); self.assertEqual(read(), {"/", "/rye"})
        self.assertEqual([C.strip("https://a.example/x?utm_source=b&id=4&session=9", ["utm_*", "session"]), C.strip("https://a.example/x?utm_source=b", ["*"]), C.strip("https://a.example/x", ["*"])], ["https://a.example/x?id=4", "https://a.example/x", "https://a.example/x"])
        at = lambda y, m, d, h, mi=0: int(dt.datetime(y, m, d, h, mi, tzinfo=dt.timezone.utc).timestamp()); self.q.db.execute("update qy_run set began=0"); self.assertEqual(go(day=1, hour=5, zone="Africa/Kigali"), "accepted"); due = lambda t: self.c.due("m", SITE, t)
        self.assertEqual([due(at(2030, 1, 1, 2, 59)), due(at(2030, 1, 1, 3)), due(at(2030, 1, 2, 2)), due(at(2030, 1, 2, 4))], [False, True, True, False], "1 January 2030 is a Tuesday; late by at most a day"); self.q.db.execute("update qy_run set began=?", (at(2030, 1, 1, 3, 1),)); self.assertFalse(due(at(2030, 1, 1, 9)), "once for each time")
        self.assertEqual(go(every="month", day=1, hour=5, zone="Africa/Kigali"), "accepted"); self.assertEqual([due(at(2030, 1, 8, 3)), due(at(2030, 1, 29, 3))], [False, True])

    def test_how_far_a_check_is_and_two_checks_side_by_side(self):
        self.assertIsNone(self.c.report("m", SITE)["far"]); self.c.start("m", "staff", SITE, self.t); f = self.c.report("m", SITE, now=self.t)["far"]; self.assertEqual((f["read"], f["found"], f["left_s"]), (0, 1, None)); self.run_all()
        r = self.c.report("m", SITE); self.assertIsNone(r["far"]); want = dict(self.q.db.execute("select id, count(*) from qy_found where state='open' group by id")); self.assertEqual((r["history"][-1]["counts"], r["history"][-1]["pages"]), (want, r["last"]["pages"])); self.assertNotIn("facts", r["last"])

    def test_what_a_check_reads(self):
        """Leaving /r out: /rye is not read again and its findings go, nothing is called fixed or gone; at most 2 pages; and how often it runs by itself."""
        n = [0]
        def go(role="manager", leave=(), most=None, every="week"): n[0] += 1; r = self.q.keep.apply("m", "Joel", role, "phone", [{"seq": n[0], "at": self.t, "kind": "scope", "data": {"site": SITE, "leave": list(leave), "most": most, "every": every}}], self.t)[0]; return r["why"] or r["state"]
        self.run_all(); on = lambda p: self.q.db.execute("select count(*) from qy_found where page=?", (AT + p,)).fetchone()[0]; read = lambda: {p for p, in self.q.db.execute("select path from qy_web where owner='m'")}; self.assertTrue(on("/rye")); self.assertIn("/rye", read())
        for bad in (dict(leave=["r"]), dict(leave=["/"]), dict(most=0), dict(most="5"), dict(every="hour"), dict(leave=["/x"] * 21)): self.assertEqual(go(**bad), "not_complete", bad)
        self.assertEqual(go("staff"), "not_allowed"); self.assertEqual(go(leave=["/r"]), "accepted"); self.assertEqual(on("/rye"), 0); self.assertTrue(on("/")); self.w.asked.clear(); fixed = self.c.report("m", SITE)["last"]["fixed"]
        self.t += 86400; self.run_all(); self.assertNotIn(AT + "/rye", self.w.asked); self.assertEqual((on("/rye"), "/rye" in read()), (0, False)); self.assertIn("/", read()); self.assertEqual(self.c.report("m", SITE)["last"]["fixed"], 0, fixed); self.assertFalse([r for r in self.c.own_changes("m", SITE, self.t) if r["what"] == "gone"])
        self.assertEqual(go(most=2), "accepted"); self.t += 86400; self.run_all(); self.assertEqual(self.q.db.execute("select pages from qy_run order by id desc").fetchone()[0], 2)
        a = Q.QueryAutomations(self.p, self.q); runs = lambda: self.q.db.execute("select count(*) from qy_run").fetchone()[0]; had = runs()
        self.assertEqual(go(every="ask"), "accepted"); a.weekly_check("m", {}, self.t + 40 * 86400); self.assertEqual(runs(), had); go(every="month"); a.weekly_check("m", {}, self.t + 7 * 86400); self.assertEqual(runs(), had); a.weekly_check("m", {}, self.t + 28 * 86400); self.assertEqual(runs(), had + 1)

    def test_what_the_pages_lead_to_and_bring_along(self):
        """By hand: /a leads to two gone pages, a silent one and one that turns robots away; the big picture stands on two pages; one script is missing. Each is asked once for all pages, costs no page and is not asked again next day."""
        out = {"https://x.example/gone": 404, "https://x.example/fine": 200, "https://y.example/silent": 0, "https://z.example/shut": 403, "https://y.example/old": 410}; asked, was = [], self.w.__call__
        def visit(a):
            asked.append(a); path = "/" + a.split("/", 3)[3]
            if path == "/big.jpg": return {**answer(200, b"", headers={"content-type": "image/jpeg", "content-length": "1234567"}), "address": a}
            if path == "/small.png": return {**answer(200, b"x" * 500, headers={"content-type": "image/png"}), "address": a}
            return {**answer(out[a], b"hello"), "address": a} if a in out else was(a) if a.startswith(AT) else {**answer(404, b""), "address": a}
        self.q.visit = self.q.peek = visit; links = "".join(f'<a href="{a}">out</a>' for a in out) + '<a href="https://www.google.com/search?q=x">look</a>'
        self.w.pages = {"/": html("Start", LONG + '<a href="/a">a</a><a href="/nowhere">n</a><img src="/big.jpg" alt="Oven">'), "/a": html("Page a", LONG + links + '<img src="/big.jpg" alt="Oven"><img src="/small.png" alt="Bun"><img src="data:image/gif;base64,AA" alt="Dot"><script src="/lost.js"></script>')}; self.w.moved = {}
        self.run_all(); w = self.c.web("m", SITE, "2000-01-01"); read = {x.split("/", 3)[3] for x in asked if x.startswith(AT)} - {"big.jpg", "small.png", "lost.js", "robots.txt", "llms.txt", "list.xml.gz"}; self.assertEqual(self.q.left("m", self.t), Q.REG["plans"]["plus"]["pages"] - len({x for x in read if not x.startswith("lynk-")}), "the pages alone count"); self.assertFalse([a for a in asked if "google" in a]); self.assertEqual(asked.count(AT + "/big.jpg"), 1)
        self.assertEqual([(x["site"], x["n"]) for x in w["out"]["rows"]], [("x.example", 1), ("y.example", 1), ("z.example", 1)], "a page counts once for a website"); self.assertEqual(w["gone"], {"all": 2, "rows": [{"address": "https://x.example/gone", "status": 404, "n": 1, "pages": ["/a"]}, {"address": "https://y.example/old", "status": 410, "n": 1, "pages": ["/a"]}]}); self.assertEqual(w["heavy"], {"all": 1, "rows": [{"address": AT + "/big.jpg", "kb": 1235, "n": 2, "pages": ["/", "/a"]}]})
        got = lambda p: {f["id"]: f["count"] for f in self.c.report("m", SITE)["findings"] if f["page"] == AT + p}; a, front = got("/a"), got("/"); self.assertEqual((a["link_out_broken"], a["script_broken"], a["picture_heavy"], front["picture_heavy"], front["link_broken"]), (2, 1, 1, 1, 1)); self.assertFalse({"picture_broken", "style_broken", "link_broken"} & {*a}); self.assertNotIn("link_out_broken", front)
        asked.clear(); self.t += 86400; self.run_all(); self.assertEqual({x for x in asked if x in out}, {"https://y.example/silent"}, "only the silent one is asked again"); self.assertEqual({x["address"]: x["status"] for x in self.c.web("m", SITE, "2000-01-02")["gone"]["rows"]}, {"https://x.example/gone": 404, "https://y.example/old": 410, "https://y.example/silent": 0})
        self.w.pages["/a"] = html("Page a", LONG); self.t += 86400; self.run_all(); self.assertEqual((self.c.web("m", SITE, "2000-01-03")["gone"]["all"], self.q.db.execute("select count(*) from qy_file").fetchone()[0]), (0, 1), "what no page uses any more is forgotten")

    def test_how_the_own_pages_hang_together(self):
        """Worked out by hand: / -> /a -> /b -> /c -> /d -> /e, every page back to /, /lone only in the list of pages, and /gone does not open."""
        go = lambda *to: "".join(f'<a href="{x}">Go to {x}</a> ' for x in to)
        self.w.pages = {"/": html("Start", LONG + go("/a", "/gone")), "/a": html("Page a", LONG + go("/", "/b")), "/b": html("Page b", LONG + go("/", "/c")), "/c": html("Page c", LONG + go("/", "/d")),
                        "/d": html("Page d", LONG + go("/", "/e")), "/e": html("Page e", LONG + go("/", "/a")), "/lone": html("Alone", LONG + go("/"))}; self.w.moved = {}
        self.w.list = gzip.compress(("<urlset>" + "".join(f"<url><loc>{AT}{x}</loc></url>" for x in ("/", "/lone")) + "</urlset>").encode())
        see = lambda: self.c.web("m", SITE, "2000-01-01"); self.assertIsNone(see()); self.q.db.execute("insert into qy_visit(owner, site, day, page, source, visits) values('m',?,'2026-12-20','/e','search',9)", (SITE,)); self.run_all(); w = see()
        self.assertEqual(w["taps"], [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [None, 1]]); row = lambda p, n, d, v=0: {"path": p, "links": n, "taps": d, "visits": v}
        self.assertEqual(w["top"][:3], [row("/", 6, 0), row("/a", 2, 1), row("/b", 1, 2)]); self.assertEqual((w["far"], w["far_n"]), ([row("/e", 1, 5, 9), row("/d", 1, 4)], 2)); self.assertEqual((w["alone"], w["alone_n"]), ([row("/lone", 0, None)], 1))
        self.assertEqual(w["twins"], {"all": 2, "rows": [{"n": 2, "pages": [["/e", 9], ["/d", 0]]}, {"n": 5, "pages": [["/", 0], ["/a", 0], ["/b", 0], ["/c", 0], ["/lone", 0]]}]})      # the group with visits first
        one = lambda p: next(x for x in self.q.page_rows("m", SITE) if x["id"] == AT + p); self.assertEqual([(one(p)["own_links"], one(p)["taps"]) for p in ("/a", "/lone", "/gone")], [(2, 1), (0, None), (None, None)])
        # phone numbers and email addresses people can tap: the most used first; /gone and hidden texts give none
        tap = lambda *l: "".join(f'<a href="{x}">x</a>' for x in l).encode(); had = dict(self.w.pages)
        for i, p in enumerate(("/", "/a", "/b", "/c")): self.w.pages[p] += tap("tel:+250 788 000 000", *(["tel:0788000009", "mailto:Shop@a.example"] if p == "/c" else []))
        self.t += 86400; self.run_all(); self.assertEqual(see()["reach"], {"all": 3, "rows": [{"said": "+250788000000", "n": 4, "pages": ["/", "/a", "/b", "/c"]}, {"said": "0788000009", "n": 1, "pages": ["/c"]}, {"said": "shop@a.example", "n": 1, "pages": ["/c"]}]}); self.w.pages = had
        # the products the pages name in their data: what is missing, and the list for shops; a hidden page and another website's product are not in it
        rye = {"@type": "Product", "name": "Rye", "description": "Baked\tdaily", "image": "/rye.jpg", "sku": "R1", "brand": {"@type": "Brand", "name": "Ama"}, "gtin13": "4006381333931", "offers": {"@type": "Offer", "price": "3500", "priceCurrency": "RWF", "availability": "https://schema.org/InStock"}}
        had = dict(self.w.pages); data = lambda *l: "".join(f'<script type="application/ld+json">{json.dumps({"@context": "https://schema.org", **x})}</script>' for x in l).encode(); self.w.pages["/a"] += data(rye); self.w.pages["/b"] += data({**rye, "gtin13": "4006381333932", "offers": {"@type": "Offer", "price": "3,500", "priceCurrency": "RWF"}}); self.t += 86400; self.run_all()
        self.assertEqual(see()["goods"], {"all": 2, "ready": 1, "lacks": [["code", 1], ["price", 1], ["stock", 1]], "rows": [["/b", "Rye", "", ["price", "stock", "code"]], ["/a", "Rye", "3500 RWF", []]]})
        n, of, text = self.c.goods_file("m", SITE); self.assertEqual((n, of, [x.split("\t") for x in text.splitlines()][1]), (1, 2, ["R1", "Rye", "Baked daily", AT + "/a", AT + "/rye.jpg", "in_stock", "3500 RWF", "Ama", "4006381333931", "new"])); self.w.pages = had; self.t += 86400; self.run_all(); self.assertIsNone(see()["goods"])
        # every cookie the pages set, the unprotected ones first; what is inside is kept nowhere
        self.w.jar = {"/a": "sid=hush1; Secure; HttpOnly\ncart=hush2; Max-Age=86400", "/b": "sid=hush3; Secure; HttpOnly\ncart=hush4; Secure; Max-Age=172800"}; self.t += 86400; self.run_all()
        self.assertEqual(see()["cookies"], {"all": 2, "rows": [{"name": "cart", "n": 2, "days": 2, "safe": False, "shut": False, "pages": ["/a", "/b"]}, {"name": "sid", "n": 2, "days": None, "safe": True, "shut": True, "pages": ["/a", "/b"]}]})
        self.assertFalse(any("hush" in x for x in self.q.db.iterdump())); self.assertEqual([p for p, in self.q.db.execute("select page from qy_found where id='cookie_unsafe' and state='open'")], [AT + "/a"], "the unprotected one stood second"); self.w.jar = {}
        # how a page looks when somebody shares it: what it asks for itself, otherwise its own title and description
        head = lambda p, x: self.w.pages[p].replace(b"</title>", b"</title>" + x.encode(), 1); og = lambda k, v: f'<meta property="og:{k}" content="{v}">'
        self.w.pages["/e"] = head("/e", og("title", "Page e for friends") + og("image", "/pic/e.png")); self.w.pages["/a"] = head("/a", og("image", f"{AT}/pic/e.png") + og("description", "All of a")); self.t += 86400; self.run_all(); x = see()["share"]
        self.assertEqual([x[k] for k in ("pages", "no_picture", "no_title", "no_text")], [7, 5, 6, 6]); self.assertEqual(x["rows"][0], {"path": "/e", "title": "Page e for friends", "text": "About Page e", "own_title": True, "own_text": False, "picture": AT + "/pic/e.png", "visits": 9, "same": 2})
        self.assertEqual(next(r for r in x["rows"] if r["path"] == "/")["title"], "Start"); self.assertEqual(next(r for r in x["rows"] if r["path"] == "/a")["text"], "All of a")
        # a link to the lonely page brings it near at the next check, and nothing old is left
        self.w.pages["/"] = html("Start", LONG + go("/a", "/lone")); self.t += 86400; self.run_all(); w = see(); self.assertEqual((w["alone"], w["taps"][1]), ([], [1, 2])); self.c.forget("m"); self.assertEqual(self.q.db.execute("select count(*) from qy_web").fetchone(), (0,))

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
