"""LynkQuery's register and its cloud side: what is never visited, one pace for each website, consent, drafts and the watch."""
import copy
import http.server
import json
import os
import socket
import sqlite3
import subprocess
import sys
import threading
import types
import time
import unittest
import zlib
from pathlib import Path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q  # noqa: E402
from tools import query_register as R  # noqa: E402

REG = json.loads(Path(ROOT, "catalog", "query.v1.json").read_text(encoding="utf-8"))
PUBLIC = lambda h, p, type=0: [(2, 1, 6, "", ("93.184.216.34", p))]


def platform(tier="plus"):
    db, said = sqlite3.connect(":memory:"), []
    store = types.SimpleNamespace(db=db, append=lambda *a: said.append(a))
    return types.SimpleNamespace(c=types.SimpleNamespace(store=store), billing=types.SimpleNamespace(tier=lambda o, f: tier), said=said)


def site(page, robots=lambda: answer(404)): return lambda a: robots() if a.endswith("/robots.txt") else page(a)


def answer(status=200, body=b"", ms=10, headers=None): return {"address": "", "status": status, "hops": [], "headers": headers or {}, "body": body, "ms": ms, "loop": False}


class Register(unittest.TestCase):
    def test_sound_and_fresh(self):
        self.assertEqual(R.problems(REG), [])
        self.assertEqual(subprocess.run([sys.executable, "tools/query_register.py", "--check"], cwd=ROOT).returncode, 0)
        self.assertGreaterEqual(R.total(REG), 350)

    def test_each_rule_is_guarded(self):
        def broken(change):
            r = copy.deepcopy(REG); change(r); return R.problems(r)
        for change in (lambda r: r["sources"]["google_console"].update(pool=True), lambda r: r["roles"]["approve"].append("staff"), lambda r: r["privacy"].update(min_group=3),
                       lambda r: r["fixes"]["moves"]["draft"].append("live"), lambda r: r["robot"].update(pace_ms=10), lambda r: r["checks"].append(r["checks"][0]), lambda r: r["assist"]["may"].append("send"),
                       lambda r: r["forecast"].update(spread_pct=1.5), lambda r: r["automations"][0].update(level="auto", assist="draft"), lambda r: r["plans"]["plus"].update(pages=1), lambda r: r.update(rule="")):
            self.assertTrue(broken(change))

    def test_no_leader_named_in_what_a_page_carries(self):
        for f in sorted(os.listdir(os.path.join(ROOT, "ts", "src"))):
            if f.startswith("query"):
                t = Path(ROOT, "ts", "src", f).read_text(encoding="utf-8").lower()
                for w in ("semrush", "ahrefs", "similarweb", "brightedge", "screaming frog", "majestic", "botify"): self.assertNotIn(w, t, f)


class Visits(unittest.TestCase):
    def test_never_inside_never_a_search_engine(self):
        for u in ("file:///etc/passwd", "https://me:pw@x.example/", "https://x.example:8080/", "https://www.google.com/search?q=x", "https://bing.com/", "ftp://x.example/"):
            with self.assertRaises(PermissionError): Q.fetch(u, resolve=PUBLIC)
        for ip in ("127.0.0.1", "10.0.0.8", "169.254.169.254", "192.168.1.1", "::1"):
            with self.assertRaises(PermissionError): Q.fetch("https://x.example/", resolve=lambda h, p, type=0, ip=ip: [(2, 1, 6, "", (ip, p))])

    def test_a_real_visit(self):
        seen = []
        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a): pass
            def do_GET(self):
                seen.append((self.path, self.headers["User-Agent"]))
                if self.path in ("/old", "/a", "/b", "/inside"):
                    self.send_response(301); self.send_header("Location", {"/old": "/new page#x", "/a": "/b", "/b": "/a", "/inside": "http://secret.internal/"}[self.path]); self.send_header("Content-Length", "0"); self.end_headers(); return
                z = zlib.compressobj(wbits=31); b = z.compress(b"<h1>hi</h1>" if "new" in self.path else b"0" * 50_000_000) + z.flush()
                self.send_response(200); self.send_header("Content-Encoding", "gzip"); self.send_header("Set-Cookie", "cart=1"); self.send_header("Set-Cookie", "sid=2; Secure"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            go = lambda u: Q.fetch(u, resolve=lambda h, p, type=0: [(2, 1, 6, "", ("10.0.0.1" if "internal" in h else "93.184.216.34", p))], connect=lambda a, t: socket.create_connection(srv.server_address, t))
            r = go("http://x.example/old"); self.assertEqual((r["status"], r["body"], len(r["hops"])), (200, b"<h1>hi</h1>", 1)); self.assertEqual(r["headers"]["set-cookie"], "cart=1\nsid=2; Secure", "every cookie, not only the last"); self.assertEqual(seen[-1][0], "/new%20page"); self.assertIn("LynkQueryBot", seen[-1][1])
            self.assertTrue(go("http://x.example/a")["loop"])
            with self.assertRaises(PermissionError): go("http://x.example/inside")
            self.assertEqual(len(go("http://x.example/big")["body"]), REG["robot"]["page_max_bytes"], "a small packed file never grows past the limit")
        finally:
            srv.shutdown(); srv.server_close()
        self.assertEqual(Q.fetch("https://x.example/", resolve=PUBLIC, connect=lambda a, t: (_ for _ in ()).throw(ConnectionRefusedError()))["status"], 0)


class Hostile(unittest.TestCase):
    """Websites that send nonsense, or never stop. Every one ends in a plain answer, in time."""
    def ask(self, *sends, whole=1.0, slow=None):
        """A raw website: each connection gets the next text, then, when slow, one letter now and then for as long as somebody listens."""
        srv, sends = socket.create_server(("127.0.0.1", 0)), list(sends)
        def serve():
            while sends:
                try: c, _ = srv.accept()
                except OSError: return
                try:
                    c.recv(4096); c.sendall(sends.pop(0))
                    while slow: c.sendall(slow); time.sleep(0.05)
                except OSError: pass
                finally: c.close()
        threading.Thread(target=serve, daemon=True).start(); t = time.monotonic()
        try: return Q.fetch("http://x.example/", resolve=PUBLIC, connect=lambda a, n: socket.create_connection(srv.getsockname(), n), whole=whole), time.monotonic() - t
        finally: srv.close()

    def test_a_website_that_never_finishes_is_let_go(self):
        for start, drop in ((b"HTTP/1.1 200 OK\r\nContent-Length: 1000000\r\n\r\n", b"a"), (b"HTTP/1.1 200 OK\r\n\r\n", b"a"), (b"HTTP/1.1 200 OK\r\nX: ", b"a"), (b"HTTP", b"1")):
            r, took = self.ask(start, slow=drop); self.assertEqual(r["status"], 0, start); self.assertLess(took, 3)

    def test_nonsense_is_a_plain_answer(self):
        go = lambda to: b"HTTP/1.1 302 Found\r\nLocation: " + to + b"\r\nContent-Length: 0\r\n\r\n"
        for x in (go(b"http://["), b"\x00\x01\x02", b"HTTP/1.1 999999 X\r\n\r\n", b"HTTP/1.1 200 OK\r\nContent-Length: -5\r\n\r\nhi", b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\nzz\r\n", b"HTTP/1.1 200 OK\r\n" + b"A: b\r\n" * 500 + b"\r\n", b""):
            r, _ = self.ask(x); self.assertIn(r["status"], (0, 200), x[:40]); self.assertLess(len(r["body"]), 10)
        for to in (b"http://x.example:99999/", b"http://x.example:abc/", b"http://" + b"a" * 300 + b".example/", b"file:///etc/passwd", b"http://169.254.169.254/latest"):
            try: r, _ = self.ask(go(to))
            except PermissionError: continue
            self.assertEqual(r["status"], 0, to)

    def test_one_bad_website_never_stops_the_others(self):
        def visit(a):
            if "bad" in a and not a.endswith("robots.txt"): raise PermissionError("not an address we visit")
            return answer(200, b"<h1>hi</h1>")
        q = Q.QueryCloud(platform(), visit=visit)
        for n in ("bad", "good"): q.add_site("m1", f"https://{n}.example/"); q.ask("m1", [f"https://{n}.example/a"], now=1)
        real, q.desk.take = q.desk.take, lambda x, text: (_ for _ in ()).throw(RecursionError()) if "good" in x["address"] else real(x, text)
        for t in range(2, 9): q.check.step(t)
        self.assertEqual((q.waiting("m1"), q.check.broke), (0, 1)); q.db.execute("insert into qy_mark values('m1','good.example','2026-12-01','still works')")


class Cloud(unittest.TestCase):
    def test_a_file_is_only_looked_at(self):
        """The head is enough; a server that does not answer that is asked once more for the first letter; gone is gone."""
        def server(head, get):
            asked = []
            def visit(a, most=None, how="GET"): asked.append((how, most)); return answer(head if how == "HEAD" else get)
            return Q.look("https://a.example/x.jpg", visit)["status"], asked
        self.assertEqual(server(200, 500), (200, [("HEAD", None)])); self.assertEqual(server(404, 200), (404, [("HEAD", None)])); self.assertEqual(server(405, 200), (200, [("HEAD", None), ("GET", 1)])); self.assertEqual(server(403, 403), (403, [("HEAD", None), ("GET", 1)]))

    def test_one_pace_for_a_website_whoever_asks(self):
        went = []; q = Q.QueryCloud(platform(), visit=site(lambda a: (went.append(a), answer())[1]))
        for o in ("m1", "m2"): q.add_site(o, "https://www.shop.example/"); self.assertEqual(q.ask(o, [f"https://shop.example/{o}/{i}" for i in range(3)] + ["https://other.example/"], now=100), 3)
        self.assertEqual(q.ask("m1", ["https://shop.example/m1/0"], now=100), 0, "waits once")
        self.assertEqual(q.step(now=99 + 1), [], "the robots file first")
        for t in range(101, 107): self.assertEqual(len(q.step(now=t)), 1)
        self.assertEqual((len(went), len(set(went)), q.waiting("m1"), q.waiting("m2")), (6, 6, 0, 0)); self.assertEqual(len(q.step(now=200)), 0)

    def test_busy_websites_are_left_alone(self):
        q = Q.QueryCloud(platform(), visit=site(lambda a: answer(429, headers={"retry-after": "30"}))); q.add_site("m", "https://a.example/"); q.ask("m", ["https://a.example/x"], now=0)
        q.step(now=0); self.assertEqual(q.step(now=1), []); self.assertEqual(q.step(now=30), []); self.assertEqual(q.waiting("m"), 1); q.step(now=31); q.step(now=90); self.assertEqual(q.waiting("m"), 1); self.assertEqual(q.step(now=91)[0]["status"], 429); self.assertEqual(q.waiting("m"), 0)

    def test_robots_file_is_obeyed(self):
        for c in json.loads(Path(ROOT, "contract", "vectors", "query.v1.json").read_text(encoding="utf-8"))["robots"]:
            x = Q.robots(c["text"]); self.assertEqual(x["delay_s"], c["delay"])
            self.assertEqual([p for p in c["open"] if not Q.allowed(x, "https://a.example" + p)] + [p for p in c["closed"] if Q.allowed(x, "https://a.example" + p)], [], c["text"])
        went, rob = [], [answer(503)]; q = Q.QueryCloud(platform(), visit=site(lambda a: (went.append(a), answer())[1], lambda: rob[0])); q.add_site("m", "https://a.example/"); q.ask("m", ["https://a.example/no/1", "https://a.example/yes", "https://a.example/yes2"], now=0)
        for t in (0, 1, 2, 3000): q.step(now=t)
        self.assertEqual(went, [], "a failing robots file keeps the crawler out"); rob[0] = answer(body=b"User-agent: *\nDisallow: /no\nCrawl-delay: 7")
        for t in range(3700, 3705): q.step(now=t)
        self.assertEqual(went, ["https://a.example/yes"]); q.step(now=3708); self.assertEqual(len(went), 1, "waits the seven seconds asked for"); q.step(now=3712); self.assertEqual(len(went), 2)

    def test_plan_pages(self):
        q = Q.QueryCloud(platform("free"), visit=site(lambda a: answer())); q.add_site("m", "https://a.example/")
        with self.assertRaises(ValueError): q.add_site("m", "https://b.example/")
        q.db.execute("insert into qy_used values('m','1970-01',499)"); q.ask("m", ["https://a.example/1", "https://a.example/2"], now=0); q.step(now=0); self.assertEqual(len(q.step(now=1)), 1); self.assertEqual(q.step(now=5), []); self.assertEqual((q.left("m", 5), q.waiting("m")), (0, 1))

    def test_consent_and_keys(self):
        mark = Q.QueryCloud.mark("m", "a.example"); page = [b""]; q = Q.QueryCloud(platform(), visit=lambda a: answer(body=page[0])); q.add_site("m", "https://a.example/")
        with self.assertRaises(PermissionError): q.connect_google("m", "a.example", "owner", True, "secret://x")
        self.assertFalse(q.prove("m", "a.example")); page[0] = f"<meta content='{mark}'>".encode(); self.assertTrue(q.prove("m", "a.example"))
        for role, yes, ref, e in (("manager", True, "secret://x", PermissionError), ("owner", False, "secret://x", PermissionError), ("owner", True, "ya29.key", ValueError)):
            with self.assertRaises(e): q.connect_google("m", "a.example", role, yes, ref)
        q.connect_google("m", "a.example", "owner", True, "secret://x"); q.end_google("m", "a.example", "owner"); self.assertIsNone(q._site("m", "a.example")["google_ref"])
        with self.assertRaises(LookupError): q._site("other", "a.example")

    def test_counter_keeps_totals_and_nobody(self):
        v = json.loads(Path(ROOT, "contract", "vectors", "query.v1.json").read_text(encoding="utf-8"))
        for a, b in v["pages"]: self.assertEqual(Q.clean_page(a), b)
        for a, b in v["typed"]: self.assertEqual(Q.clean_word(a), b, a)
        for a, b in v["names"]: self.assertEqual(Q.clean_name(a), b, a)
        q = Q.QueryCloud(platform(), visit=lambda a: answer(body=Q.QueryCloud.mark("m", "a.example").encode())); q.add_site("m", "https://a.example/")
        with self.assertRaises(PermissionError): q.switch_on("m", "a.example", "owner")
        q.prove("m", "a.example")
        with self.assertRaises(PermissionError): q.switch_on("m", "a.example", "manager")
        k = q.switch_on("m", "a.example", "owner"); self.assertEqual(k, q.switch_on("m", "a.example", "owner"))
        ok = {"page": "/rye?x=1", "kind_of_source": "search", "kind_of_device": "phone", "first": True}; T = 1798156800
        send = lambda b=ok, o="https://www.a.example", ua="Mozilla/5.0", key=k: q.count(key, o, ua, json.dumps(b).encode() if isinstance(b, dict) else b, now=T)
        send(); send({**ok, "first": False}); before = q.visits("m", "a.example", "2026-12-01", "2026-12-31")
        self.assertEqual(before, {"/rye": {"visits": 1, "views": 2}}); self.assertEqual(q.visits("m", "a.example", "2026-12-01", "2026-12-31", "source"), {"inside": {"visits": 0, "views": 1}, "search": {"visits": 1, "views": 1}})
        for bad in (dict(o="https://b.example"), dict(o=None), dict(o="https://a.example.evil.example"), dict(ua="Googlebot/2.1"), dict(key="x"), dict(b={**ok, "email": "x"}), dict(b={**ok, "kind_of_source": "Google"}), dict(b={**ok, "first": 1}), dict(b={**ok, "page": 5}), dict(b=b"[1]"), dict(b=b"{"), dict(b=b"[" * 1500), dict(b=b" " * 3000)): self.assertIsNone(send(**bad))
        self.assertEqual(q.visits("m", "a.example", "2026-12-01", "2026-12-31"), before)
        for i in range(5): q.found(k, "https://a.example", "", json.dumps({"word": "Rye Bread", "found": i < 9}).encode(), now=T)
        q.found(k, "https://a.example", "", json.dumps({"word": "rare", "found": True}).encode(), now=T); q.found(k, "https://a.example", "", json.dumps({"word": "0788 000 000", "found": False}).encode(), now=T)
        self.assertEqual(q.searches("m", "a.example", "2026-12-01", "2026-12-31", True), [("rye bread", 5)]); self.assertEqual(q.db.execute("select count(*) from qy_find").fetchone()[0], 2)
        q.db.execute("update qy_minute set n=?", (REG["counter"]["a_minute"],)); send(); self.assertEqual(q.visits("m", "a.example", "2026-12-01", "2026-12-31"), before, "a flood is not counted")
        cols = {c[1] for t in ("qy_visit", "qy_find", "qy_camp", "qy_done", "qy_land") for c in q.db.execute(f"pragma table_info({t})")}; self.assertFalse(cols & set(REG["privacy"]["never_kept"]))
        q.db.execute("delete from qy_minute")
        for i in range(6): send({**ok, "name": "Spring_Market 2026"}); q.done(k, "https://a.example", "", json.dumps({"page": "/rye?x=1", "kind": "call"}).encode(), now=T)
        send({**ok, "name": "+250 788 000 000"}); send({**ok, "first": False, "name": "inside"}); send({**ok, "name": "once"})
        for b in ({"page": "/never-opened", "kind": "call"}, {"page": "/rye", "kind": "bought"}, {"page": "/rye", "kind": "call", "to": "+250"}, {"page": 1, "kind": "call"}): q.done(k, "https://a.example", "", json.dumps(b).encode(), now=T)
        day = lambda n: Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T + n * 86400)); self.assertEqual(q.did("m", "a.example", day(0)), {"lands": [], "tongues": [], "month": {"call": 6, "write": 0, "file": 0, "away": 0, "form": 0}, "camps": [["spring market 2026", 6, None]], "acts": [["call", 6, None, [["/rye", 6]]]]}, "one visit alone names nobody, and nothing is compared before counting began")
        for i in range(4): q.done(k, "https://a.example", "", json.dumps({"page": "/rye", "kind": "file"}).encode(), now=T)
        for i in range(7): q.count(k, "https://a.example", "", json.dumps({**ok, "name": "spring market 2026"}).encode(), now=T + 30 * 86400)
        self.assertEqual(q.did("m", "a.example", day(0))["acts"][1], ["file", 4, None, []]); self.assertEqual(q.did("m", "a.example", day(30))["camps"], [["spring market 2026", 7, None]])
        q.db.execute("insert into qy_camp values('m','a.example',?,'old',1)", (day(-30),)); q.db.execute("insert into qy_visit values('m','a.example',?,'/','direct','phone',1,1)", (day(-30),)); self.assertEqual(q.did("m", "a.example", day(30))["camps"], [["spring market 2026", 7, 6]]); self.assertEqual(q.did("m", "a.example", day(30), [day(1)])["camps"], [["spring market 2026", 7, None]])
        for z, l, n in (("Africa/Kigali", "rw", 5), ("Asia/Calcutta", "en", 6), ("Mars/Base", "EN-us", 9), ("Africa/Douala", "fr", 4)):
            for i in range(n): q.count(k, "https://a.example", "", json.dumps({**ok, "zone": z, "language": l}).encode(), now=T)
        send({**ok, "first": False, "zone": "Africa/Kigali", "language": "rw"}); see = q.did("m", "a.example", day(0)); self.assertEqual((see["lands"], see["tongues"]), ([["IN", 6], ["RW", 5]], [["en", 6, None], ["rw", 5, None]]), "four of Cameroon are not shown, an unknown clock is nobody's country")
        q.db.execute("insert into qy_face values('m','a.example','https://a.example/','A','','','en-GB')"); self.assertEqual([x[2] for x in q.did("m", "a.example", day(0))["tongues"]], [True, False]); self.assertEqual({r[0] for r in q.db.execute("select kind from qy_land")}, {"country", "language"})
        q.db.execute("delete from qy_camp where day<?", (day(0),)); q.db.execute("delete from qy_visit where day<?", (day(0),))
        self.assertEqual(q.tidy(now=T + 24 * 31 * 86400), 0); self.assertGreater(q.tidy(now=T + 27 * 31 * 86400), 0)
        q.keep_page("m", "https://a.example/rye", "Rye", "", "Dark", False); q.keep_page("m", "https://a.example/secret", "No", "", "x", True); self.assertEqual([p["address"] for p in q.pages(k)], ["https://a.example/rye"])
        with self.assertRaises(LookupError): q.keep_page("m", "https://b.example/", "x", "", "", False)
        q.switch_off("m", "a.example", "owner"); self.assertIsNone(q.pages(k))

    def test_actions_a_business_names_itself(self):
        q = Q.QueryCloud(platform("pro"), visit=lambda a: answer(body=Q.QueryCloud.mark("m", "a.example").encode())); q.add_site("m", "https://a.example/"); q.prove("m", "a.example"); k = q.switch_on("m", "a.example", "owner"); T = 1798156800; day = "2026-12-25"
        q.count(k, "https://a.example", "Mozilla/5.0", json.dumps({"page": "/rye", "kind_of_source": "search", "kind_of_device": "phone", "first": True}).encode(), now=T)
        do = lambda **b: q.done(k, "https://a.example", "", json.dumps({"page": "/rye", **b}).encode(), now=T); kinds = lambda: [r[0] for r in q.db.execute("select kind from qy_done order by kind")]
        for _ in range(3): do(kind="own", name="Tour  Booked")
        self.assertEqual(q.db.execute("select kind, n from qy_done").fetchall(), [("own:tour booked", 3)])
        for bad in ({"kind": "own"}, {"kind": "own", "name": "ama@b.example"}, {"kind": "own", "name": "0788 000 000"}, {"kind": "call", "name": "x"}, {"kind": "own", "name": "x", "who": 1}, {"kind": "own", "name": 5}, {"kind": "own:x"}): do(**bad)
        self.assertEqual(kinds(), ["own:tour booked"], "nothing that could point at a person, and nothing half")
        for i in range(REG["counter"]["own_a_day"] + 5): do(kind="own", name="name " + "abcdefghijklmnopqrstuvwxyz"[i])
        self.assertEqual(len(kinds()), REG["counter"]["own_a_day"]); do(kind="own", name="tour booked"); self.assertEqual(q.db.execute("select n from qy_done where kind='own:tour booked'").fetchone()[0], 4)
        self.assertEqual(q.did("m", "a.example", day)["month"]["own:tour booked"], 4)
        go = lambda word, n: q.keep.apply("m", "Ama", "owner", "phone", [{"seq": n, "at": T, "kind": "goal", "data": {"site": "a.example", "kind": "done", "word": word, "target": 50, "by_day": "2027-06-30"}}], T)[0]
        self.assertEqual([go("own:tour booked", 1)["state"], go("own:never", 2)["why"]], ["accepted", "not_found"])

    def test_watch_and_automations(self):
        now = [answer(503)]; p = platform(); q = Q.QueryCloud(p, visit=site(lambda a: now[0])); q.add_site("m", "https://a.example/"); a = Q.QueryAutomations(p, q)
        self.assertIsNone(a.watch("m", {}), "one bad look proves nothing"); self.assertEqual(a.watch("m", {})["websites"][0]["kind"], "query_site_down"); self.assertIsNone(a.watch("m", {}), "told once"); now[0] = answer(); self.assertIsNone(a.watch("m", {}))
        now[0] = answer(body=b"<meta name='description' content='noindex is a word'><p>noindex</p>"); self.assertIsNone(a.watch("m", {})); now[0] = answer(body=b"<meta name=robots content='noindex'>"); a.watch("m", {}); self.assertEqual(a.watch("m", {})["websites"][0]["kind"], "query_site_hidden"); self.assertEqual(len(p.said), 2)
        self.assertEqual(a.weekly_check("m", {}, 0), {"waiting": 1}); went = []; step = q.check.step; q.check.step = lambda *x: went.extend(l := step(*x)) or l; a.crawl("m", {}, 0); self.assertIsNone(a.crawl("m", {}, 1), "no line in the history every minute"); self.assertEqual(len(went), 1); [a.crawl("m", {}, 60 * i) for i in range(1, 40)]; self.assertIsNone(a.crawl("m", {}, 3000)); self.assertFalse(q.check.running("m", q.sites("m")[0]))
        a.page_moved("m", {"from": "/a", "to": "/b"}); d = q.drafts("m")[0]; self.assertEqual(d["to"], "/b")
        for who, role in (("LynkAssist", "owner"), ("x", "staff")):
            with self.assertRaises(PermissionError): q.decide("m", d["id"], who, role, True)
        self.assertTrue(q.decide("m", d["id"], "ama", "manager", True)); self.assertEqual(q.drafts("m"), [])
        with self.assertRaises(LookupError): q.decide("m", d["id"], "ama", "manager", True)
        self.assertEqual(q.sites("m"), ["a.example"]); q.forget("m"); self.assertEqual(q.sites("m"), [])
        ids = {x["id"] for x in REG["automations"]}; self.assertTrue(set(a.handlers()) <= ids)


if __name__ == "__main__":
    unittest.main()
