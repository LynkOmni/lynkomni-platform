"""LynkQuery's one public route (services/query_public.py), as a customer's website and server call it."""
import gzip
import json
import os
import sys
import time
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_public as P  # noqa: E402
from tests.test_query import platform  # noqa: E402
from tests.test_query_screen import F, S, web  # noqa: E402

T = 1798156800
FROM = {"Origin": f"https://{S}", "User-Agent": "Mozilla/5.0", "Cookie": "a=b"}


class Public(unittest.TestCase):
    def setUp(self):
        self.q = Q.QueryCloud(platform("pro"), web); self.q.add_site("m", F); self.q.db.execute("update qy_site set proven=1"); self.key = self.q.switch_on("m", S, "owner", T)

    def ask(self, method, path, body=None, headers=FROM, now=T):
        st, h, b = P.answer(self.q, method, path, headers, json.dumps(body).encode() if isinstance(body, dict) else body or b"", now)
        self.assertNotIn("set-cookie", {k.lower() for k in h}); self.assertEqual(h["access-control-allow-origin"], "*"); self.assertNotIn("access-control-allow-credentials", h)
        return st, json.loads(b) if h.get("content-type", "").startswith("application/json") else b

    def test_visits_and_searches_are_counted_and_the_answer_never_tells(self):
        v = {"page": "/rye", "kind_of_source": "search", "kind_of_device": "phone", "first": True}
        for h in (FROM, {**FROM, "Origin": "https://thief.example"}, {**FROM, "User-Agent": "SomeBot"}): self.assertEqual(self.ask("POST", f"/{self.key}/count", v, h), (204, b""))
        self.assertEqual(self.ask("POST", "/abcdefghijklmnop/count", v), (204, b""), "a key that opens nothing gets the same answer")
        self.assertEqual(self.ask("POST", f"/{self.key}/found", {"word": "rye", "found": False}), (204, b"")); self.assertEqual(self.ask("POST", f"/{self.key}/speed", {"page": "/rye", "kind_of_device": "phone", "shown": 900}), (204, b""))
        db = self.q.db.execute; self.assertEqual(db("select sum(visits) from qy_visit").fetchone()[0], 1); self.assertEqual(db("select word, n from qy_find").fetchall(), [("rye", 1)]); self.assertEqual(db("select count(*) from qy_speed").fetchone()[0], 1)

    def test_the_script_and_the_lists_it_reads(self):
        st, b = self.ask("GET", "/lynk.js?v=2"); self.assertEqual(st, 200); self.assertIn(b"lynk-search", b); self.assertEqual(P.answer(self.q, "GET", f"/{self.key}/products.txt", {})[1]["content-type"], "text/tab-separated-values; charset=utf-8"); self.assertEqual(P.answer(self.q, "GET", "/nobody-has-this/products.txt", {})[0], 404); self.assertEqual(self.ask("GET", f"/{self.key}/fixes.json"), (200, {})); self.assertEqual(self.ask("GET", f"/{self.key}/pages.json")[0], 200)
        for method, path, want in (("GET", "/abcdefghijklmnop/pages.json", 404), ("POST", f"/{self.key}/pages.json", 405), ("GET", f"/{self.key}/count", 405), ("GET", "/", 404), ("GET", f"/{self.key}/../log", 404), ("GET", f"/{self.key}/pages.json/abcdefghijklmnop", 404), ("PUT", "/lynk.js", 405), ("OPTIONS", f"/{self.key}/check", 204)): self.assertEqual(self.ask(method, path)[0], want, path)

    def test_the_search_box_reads_the_pages_the_check_found(self):
        self.q.check.start("m", "owner", S, T)
        for i in range(60): self.q.check.step(T + 30 * i)
        l = self.ask("GET", f"/{self.key}/pages.json", now=T + 4000)[1]; self.assertIn(F + "rye", [p["address"] for p in l]); self.assertTrue(all(p["title"] and p["text"] for p in l))
        self.assertFalse([p for p in l if p["address"] in {a for a, in self.q.db.execute("select page from qy_found where id='hidden_from_search'")}], "a hidden page is not in it")
        self.q.db.execute("insert into qy_list select owner, 'https://ama-cafe.example/old', site, title, heads, words, read_at from qy_list limit 1"); self.q.check.start("m", "owner", S, T + 8 * Q.DAY)
        for i in range(60): self.q.check.step(T + 8 * Q.DAY + 30 * i)
        self.assertNotIn(F + "old", [p["address"] for p in self.ask("GET", f"/{self.key}/pages.json")[1]], "a page that is gone goes")

    def test_the_free_check_from_question_to_answer(self):
        st, r = self.ask("POST", f"/{self.key}/check", {"address": "good-oven.example", "lang": "en"}); self.assertEqual((st, r["state"]), (200, "wait")); at = f"/{self.key}/check/{r['ticket']}"; self.assertEqual(self.ask("GET", at), (200, {"state": "wait"}))
        for i in range(5): self.q.check.step(T + 30 * i)
        self.assertEqual(self.ask("GET", at, now=T + 150)[1]["state"], "done"); self.assertEqual(self.ask("GET", at, now=T + 151), (404, {"state": "fault"}), "told once"); self.assertEqual(self.ask("POST", at)[0], 405)

    def test_a_server_sends_its_log_with_its_key(self):
        k = self.q.logs.make_key("m", "owner", "Ama", S, T); line = b'66.249.66.1 - - [25/Dec/2026:00:00:01 +0000] "GET /rye HTTP/1.1" 200 5 "-" "Mozilla/5.0 (compatible; Googlebot/2.1)"\n'; auth = {"Authorization": f"Bearer {k}"}
        self.assertEqual(self.ask("POST", "/log", gzip.compress(line), {**auth, "Content-Encoding": "gzip"}, T), (200, {"lines": 1, "robots": 1})); self.assertEqual(self.ask("POST", "/log", line, auth)[1]["lines"], 0, "the same batch counts once")
        for h in ({}, {"Authorization": "Bearer lqlog_wrongwrong"}, {"Authorization": k}): self.assertEqual(self.ask("POST", "/log", line, h)[0], 401)
        self.assertEqual(self.ask("POST", "/log", b"x" * (Q.REG["logs"]["batch_bytes"] + 1), auth)[0], 413); self.assertEqual(self.ask("GET", "/log", headers=auth)[0], 405)


class Misuse(unittest.TestCase):
    """What a stranger can do with the code that stands open in a website's page."""
    def setUp(self):
        self.q = Q.QueryCloud(platform("free"), web); self.q.add_site("m", F); self.q.db.execute("update qy_site set proven=1"); self.key = self.q.switch_on("m", S, "owner", T); self.db = lambda x: self.q.db.execute(x).fetchone()[0]

    def ask(self, what, body, now=T): return json.loads(P.answer(self.q, "POST", f"/{self.key}/{what}", FROM, json.dumps(body).encode(), now)[2] or b"null")

    def check(self, a, now=T): return self.ask("check", {"address": a, "lang": "en"}, now)["state"]

    def test_the_free_check_never_uses_up_the_month(self):
        self.assertEqual([self.check(f"shop{i}.example") for i in range(12)], ["wait"] * 10 + ["later"] * 2, "ten in a minute"); n = 10
        for d in range(1, 4):
            for i in range(200): n += self.check(f"shop{d}-{i}.example", T + d * Q.DAY + i * 61) == "wait"
        self.assertEqual(n, 100, "20 % of the 500 pages that Free has in a month"); self.assertEqual(self.check("late.example", T + 40 * Q.DAY), "wait", "a new month")

    def test_the_free_check_carries_no_message_of_a_stranger(self):
        for a in ("https://shop.example/?delete=1", "shop.example/#x", "https://shop.example/a%27--", "https://shop.example/../etc", "https://me:pw@shop.example/", "https://shop.example:8080/", "https://shop.example/<script>", "https://shop.example/" + "a" * 300, "https://www.google.com/search"): self.assertEqual(self.check(a), "bad_address", a)
        for a in ("shop.example", "https://www.shop2.example/", "http://shop3.example/cakes/rye-bread_1.html", "https://bücher.example/größe", "https://brot.example/gr%C3%B6%C3%9Fe"): self.assertEqual(self.check(a), "wait", a)

    def test_a_flood_of_made_up_words_pages_and_visits_stays_small(self):
        for i in range(2600): self.ask("found", {"word": f"word number {i}", "found": False}, T + i // 1000 * 60)
        self.assertEqual(self.db("select count(*) from qy_find"), 2000); self.ask("found", {"word": "word number 5", "found": False}, T + 600); self.assertEqual(self.db("select n from qy_find where word='word number 5'"), 2, "a word that is known still counts")
        for i in range(5300): self.ask("count", {"page": f"/x{i}", "kind_of_source": "search", "kind_of_device": "phone", "first": True}, T + 1200 + i // 2500 * 60)
        self.assertEqual(self.db("select count(distinct page) from qy_visit"), 5001, "5,000 pages and one line for the rest"); self.assertEqual(self.db("select sum(visits) from qy_visit"), 5300)
        for i in range(3200): self.ask("count", {"page": "/", "kind_of_source": "search", "kind_of_device": "phone", "first": True}, T + 6000)
        self.assertEqual(self.db("select sum(visits) from qy_visit"), 8300, "3,000 in one minute at most")

    def test_hostile_log_lines_are_read_quickly(self):
        k, t = self.q.logs.make_key("m", "owner", "Ama", S, T), time.monotonic()
        for line in ('a "' * 6000, 'a ' + '[' * 19000, 'a "b" 200 ' + '"' * 19000, 'a "b" 200 "' + ' ' * 19000 + 'x', 'a ' + ' ' * 19000, '"" 200 ' * 2500): self.q.logs.receive(k, (line + "\n").encode() * 20, "", T)
        self.assertLess(time.monotonic() - t, 5)


if __name__ == "__main__":
    unittest.main()
