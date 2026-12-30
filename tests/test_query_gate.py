"""LynkQuery's pages behind a password: only the owner, only one's own website, only on a safe address and below the folder, and never told on."""
import base64
import http.server
import json
import socket
import threading
import time
import types
import unittest
from unittest import mock

from services import query as Q
from services.query_gate import goes
from tests.test_query import platform

T, S, OK = 1798156800, "bakery.example", b"<html><title>Staff</title><h1>Staff rye list</h1></html>"


class Gate(unittest.TestCase):
    def setUp(self):
        self.asked, self.box, self.right = [], {}, True

        def visit(a, sign=None, **_):
            self.asked.append((a, sign and sign[2])); shut = a.startswith(f"https://{S}/staff") and not (sign and self.right)
            return {"address": a, "status": 404 if a.endswith("robots.txt") else 401 if shut else 200, "hops": [], "headers": {}, "body": b"" if shut or a.endswith("robots.txt") else OK, "ms": 5, "loop": False}
        self.q = Q.QueryCloud(platform("pro"), visit); self.q.add_site("m", f"https://{S}"); self.g = self.q.gate; self.gone = []; self.q.let_go = self.gone.append
        self.g.safe = lambda o, v: self.box.setdefault(f"secret://{len(self.box)}", v) and f"secret://{len(self.box) - 1}"; self.g.unlock = self.box.get

    def own(self): self.q.db.execute("update qy_site set proven=1"); self.q.db.commit()
    def put(self, role="owner", site=S, name="ama", password="bread:1é", folder="/staff/", consent=True): self.g.set("m", role, "Ama", site, name, password, folder, consent, T)

    def test_only_the_owner_for_an_own_website_with_a_yes(self):
        with self.assertRaises(PermissionError): self.put()                         # not proven yet
        self.own()
        for k in ({"role": "manager"}, {"consent": False}, {"consent": 1}):
            with self.assertRaises(PermissionError): self.put(**k)
        for k in ({"name": ""}, {"name": "a:b"}, {"password": "x\r\nHost: y"}, {"folder": "staff"}, {"folder": "/a/../b"}, {"name": None}):
            with self.assertRaises(ValueError): self.put(**k)
        self.assertEqual(self.box, {}); self.put(); self.assertEqual(self.g.state("m", S), {"folder": "/staff/", "state": "on"}); self.assertNotIn("bread", "".join(self.q.db.iterdump())); self.assertEqual(self.g.state("other", S), None)
        self.put(password="new"); self.assertEqual(self.gone, ["secret://0"])

    def test_a_new_website_below_a_proven_one(self):
        self.own(); self.q.add_site("m", f"https://new.{S}"); self.put(site=f"new.{S}", folder="/"); self.assertEqual(self.g.state("m", f"new.{S}")["state"], "on")
        self.q.add_site("m", f"https://not{S}")
        with self.assertRaises(PermissionError): self.put(site=f"not{S}", folder="/")

    def test_without_a_safe_nothing_is_taken(self):
        self.own(); self.g.safe = None
        with self.assertRaises(LookupError): self.put()
        self.assertIsNone(self.g.state("m", S))

    def test_where_a_login_may_go(self):
        for a, yes in ((f"https://{S}/staff/", 1), (f"https://{S}/staff/a?b=1", 1), (f"https://{S}/staffroom", 0), (f"https://{S}/", 0), (f"http://{S}/staff/", 0), (f"https://x.{S}/staff/", 0), (f"https://{S}:8443/staff/", 0), (f"https://{S}/staff/../x", 0), (f"https://{S}/staff/%2e%2e/x", 0), (f"https://{S}@evil.example/staff/", 0)):
            self.assertEqual(goes(a, S, "/staff/"), bool(yes), a)

    def test_the_reader_signs_in_only_there_and_stops_at_a_no(self):
        self.own(); self.put(); want = "Basic " + base64.b64encode("ama:bread:1é".encode()).decode(); t = T
        def read(*l):
            nonlocal t; self.q.ask("m", [f"https://{S}{p}" for p in l], "run", t); out = []
            for _ in range(20): t += 60; out += self.q.step(t)
            return {x["address"][len(f"https://{S}"):]: x["status"] for x in out}
        self.assertEqual(read("/", "/staff/a"), {"/": 200, "/staff/a": 200}); d = dict(self.asked); self.assertEqual((d[f"https://{S}/"], d[f"https://{S}/staff/a"], d[f"https://{S}/robots.txt"]), (None, want, None))
        self.right = False; self.assertEqual(read("/staff/b", "/staff/c"), {"/staff/b": 401, "/staff/c": 401}); self.assertEqual(self.g.state("m", S)["state"], "key"); self.assertEqual([s is not None for a, s in self.asked if a.endswith(("/b", "/c"))], [True, False], "one no is enough")
        self.right = True; self.put(); self.assertEqual(read("/staff/d"), {"/staff/d": 200})

    def test_it_never_travels_on_with_a_page_that_leads_away(self):
        seen = []

        class H(http.server.BaseHTTPRequestHandler):
            def do_GET(h):
                seen.append((h.headers["Host"], h.path, h.headers.get("Authorization"))); away = h.path == "/staff/old"
                h.send_response(302 if away else 200); h.send_header(*(("Location", "https://other.example/staff/x") if away else ("Content-Type", "text/html"))); h.send_header("Content-Length", "0"); h.end_headers()
            def log_message(h, *a): pass
        srv = http.server.HTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            with mock.patch.object(Q.ssl, "create_default_context", lambda *a, **k: types.SimpleNamespace(wrap_socket=lambda c, server_hostname: c)):
                a = Q.fetch(f"https://{S}/staff/old", resolve=lambda h, p, type=0: [(2, 1, 6, "", ("93.184.216.34", p))], connect=lambda a, t: socket.create_connection(srv.server_address, t), sign=(S, "/staff/", "Basic x"))
        finally: srv.shutdown(); srv.server_close()
        self.assertEqual((a["status"], [(p, s) for _, p, s in seen]), (200, [("/staff/old", "Basic x"), ("/staff/x", None)]))

    def test_the_lines_a_shop_asks_for(self):
        """Its server stops robots it does not know: the owner's lines go with every page of that website, open public pages, and a no is shown but locks nothing."""
        L = [["Signature-Input", f'sig1=("@authority");expires={T + 40 * Q.DAY};tag="web-bot-auth"'], ["Signature", "sig1=:abc=:"]]; g = lambda l=L, role="owner", yes=True: self.g.lines("m", role, "Ama", S, l, yes, T)
        with self.assertRaises(PermissionError): g()                                # not proven yet
        self.own()
        for k in ({"role": "manager"}, {"yes": False}):
            with self.assertRaises(PermissionError): g(**k)
        for l in ([], L * 3, [L[0], ["signature-input", "x"]], [["Host", "evil.example"]], [["Cookie", "a=b"]], [["User-Agent", "Googlebot"]], [["X-Forwarded-For", "1.2.3.4"]], [["X A", "b"]], [["X", "a\r\nHost: b"]], [["X", ""]], [["X", "é"]], [["X"]], [["X", 1]], "X"):
            with self.assertRaises(ValueError): g(l)
        self.assertEqual(self.box, {}); g(); self.assertEqual(self.g.state("m", S), {"folder": "/", "state": "on", "lines": ["Signature-Input", "Signature"], "until": time.strftime("%Y-%m-%d", time.gmtime(T + 40 * Q.DAY))}); self.assertNotIn("abc", "".join(self.q.db.iterdump()))
        page = f"https://{S}/shop/a"; self.assertEqual(self.g.sign("m", S, page), (S, "/", L)); self.assertFalse(self.g.hidden("m", S, page)); self.assertIsNone(self.g.sign("m", S, "https://other.example/a")); self.assertIsNone(self.g.sign("other", S, page) if self.q.sites("other") else None)
        for status, state in ((429, "key"), (404, "key"), (200, "on"), (403, "key")): self.g.answered("m", S, status); self.assertEqual(self.g.state("m", S)["state"], state)
        self.assertEqual(self.g.sign("m", S, page)[2], L, "a no locks nothing: the next page asks again"); g([["X-Shop", "1"]]); self.assertIsNone(self.g.state("m", S)["until"]); self.put(); self.assertTrue(self.g.hidden("m", S, f"https://{S}/staff/")); self.assertNotIn("lines", self.g.state("m", S)); self.assertEqual(self.gone, ["secret://0", "secret://1"])
        self.g.answered("m", S, 403); self.assertEqual(self.g.state("m", S)["state"], "on", "one closed page says nothing about a login")

    def test_the_lines_travel_as_they_are_and_only_there(self):
        seen = []

        class H(http.server.BaseHTTPRequestHandler):
            def do_GET(h):
                seen.append((h.path, h.headers.get("Signature"), h.headers.get("Authorization"), h.headers["User-Agent"])); away = h.path == "/old"
                h.send_response(302 if away else 200); h.send_header(*(("Location", "https://other.example/x") if away else ("Content-Type", "text/html"))); h.send_header("Content-Length", "0"); h.end_headers()
            def log_message(h, *a): pass
        srv = http.server.HTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            with mock.patch.object(Q.ssl, "create_default_context", lambda *a, **k: types.SimpleNamespace(wrap_socket=lambda c, server_hostname: c)):
                Q.fetch(f"https://{S}/old", resolve=lambda h, p, type=0: [(2, 1, 6, "", ("93.184.216.34", p))], connect=lambda a, t: socket.create_connection(srv.server_address, t), sign=(S, "/", [["Signature", "sig1=:abc=:"]]))
        finally: srv.shutdown(); srv.server_close()
        self.assertEqual(seen, [("/old", "sig1=:abc=:", None, Q.AGENT), ("/x", None, None, Q.AGENT)])

    def test_the_lines_through_the_door(self):
        self.own(); me = types.SimpleNamespace(owner="m", name="Ama", role="owner", device="phone", team=[("Ama", "owner")], client=None)
        r = self.q.door.call(me, {"visit": "visit" + "0" * 15, "site": S, "changes": [], "have": None, "asks": [{"id": 1, "kind": "gate", "data": {"site": S, "lines": [["X-Shop", "rye-secret"]], "consent": True}}]}, T)
        self.assertEqual((r["asks"][0]["state"], [x["gate"] for x in r["screen"]["kept"]["sites"]]), ("accepted", [{"folder": "/", "state": "on", "lines": ["X-Shop"], "until": None}])); self.assertNotIn("rye-secret", json.dumps(r)); self.assertTrue(self.g._end("m", S)); self.assertEqual(self.gone, ["secret://0"])

    def test_the_door_the_end_and_leaving(self):
        self.own(); me = types.SimpleNamespace(owner="m", name="Ama", role="owner", device="phone", team=[("Ama", "owner")], client=None)
        r = self.q.door.call(me, {"visit": "visit" + "0" * 15, "site": S, "changes": [], "have": None, "asks": [{"id": 1, "kind": "gate", "data": {"site": S, "name": "ama", "password": "bread", "folder": "/", "consent": True}}]}, T)
        self.assertEqual((r["asks"][0]["state"], [x["gate"] for x in r["screen"]["kept"]["sites"]]), ("accepted", [{"folder": "/", "state": "on"}])); self.assertNotIn("bread", json.dumps(r).replace("bakery", "")); self.assertNotIn("secret://", json.dumps(r))
        cut = lambda n: self.q.keep.apply("m", "Ama", "owner", "p", [{"seq": n, "at": T, "kind": "cut", "data": {"what": "gate", "site": S}}], T)[0]; self.assertEqual((cut(1)["state"], cut(2)["why"], self.gone), ("accepted", "already_done", ["secret://0"]))
        self.put(); self.q.leave.remove("m", S, T); self.assertEqual(self.gone[-1], "secret://1"); self.q.add_site("m", f"https://{S}"); self.own(); self.put(); self.q.forget("m"); self.assertEqual(self.gone[-1], "secret://2"); self.assertIsNone(self.q.db.execute("select 1 from qy_gate").fetchone())


if __name__ == "__main__": unittest.main()
