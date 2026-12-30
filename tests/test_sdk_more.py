"""What a kit lets a developer set and see (LynkSDK beside its leader, 29 December 2026): something else for one call, a proxy, a watcher of every
try, a request the kit has no name for, a signature for your own tests, and asyncio in Python. The same in all seven languages, against the
reference cloud. Every expected figure is worked by hand and written beside it."""
import base64, http.client, http.server, os, shutil, socket, ssl, subprocess, sys, tempfile, threading, unittest, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from tests.sdk_help import KITS, LANGS, OUT, Cloud, Kit
from tests.test_api_routes import Base, T


class Proxy:
    """A proxy on this computer that asks for a name and a word, passes http on, and opens a tunnel for https."""
    def __init__(s, word="Basic " + base64.b64encode(b"till:p@ss").decode()):
        s.seen, s.tunnels = [], []; me = s
        class H(http.server.BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"
            def log_message(h, *a): pass
            def ask(h): h.send_response(407); h.send_header("Proxy-Authenticate", 'Basic realm="proxy"'); h.send_header("Content-Length", "0"); h.end_headers()
            def do_GET(h):
                if word and h.headers.get("Proxy-Authorization") != word: return h.ask()
                me.seen.append(h.path); u = urllib.parse.urlsplit(h.path)
                if u.hostname not in ("127.0.0.1", "localhost"): return h.send_error(403)                 # this proxy reaches only the test's own server on this computer
                keep = "".join(f"{k}: {v}\r\n" for k, v in h.headers.items() if k.lower() not in ("proxy-authorization", "proxy-connection", "connection", "accept-encoding"))
                with socket.create_connection(("127.0.0.1", u.port or 80)) as c:
                    c.sendall(f"GET {u.path or '/'}{'?' + u.query if u.query else ''} HTTP/1.1\r\n{keep}Connection: close\r\n\r\n".encode("latin-1")); r = http.client.HTTPResponse(c); r.begin(); raw = r.read()
                h.send_response(r.status); h.send_header("Content-Length", str(len(raw))); h.end_headers(); h.wfile.write(raw)
            def do_CONNECT(h):
                if word and h.headers.get("Proxy-Authorization") != word: return h.ask()
                me.tunnels.append((h.path, h.headers.get("Authorization"))); a = socket.create_connection(("127.0.0.1", int(h.path.rsplit(":", 1)[1]))); h.send_response(200); h.end_headers(); b = h.connection; h.close_connection = True
                def pump(x, y):
                    try:
                        while d := x.recv(65536): y.sendall(d)
                    except OSError: pass
                    for z in (x, y):
                        try: z.shutdown(2)
                        except OSError: pass
                t = threading.Thread(target=pump, args=(a, b), daemon=True); t.start(); pump(b, a); t.join(5); a.close()
        s.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); s.server.daemon_threads = True; threading.Thread(target=s.server.serve_forever, daemon=True).start(); s.at = f"127.0.0.1:{s.server.server_port}"
    def close(s): s.server.shutdown(); s.server.server_close()


class More(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        def make():
            b = Base("setUp"); b.setUp(); b.p.billing.set_plan("m2", "lynkpos", "max"); b.d.allow("m2", b.app, ["pos:sales.read"], "m2", now=T); return b
        cls.c = Cloud(make); cls.t = cls.c.t; cls.c.now = T + 10
        for i in range(7): cls.t.sale(f"s{i}", "p1", 1000, 100, ts=f"2026-12-0{1 + i}T10:00:00Z")
        for i in range(3): cls.t.sale(f"other-{i}", "p1", 1000, 7, m="m2")
        cls.kits = {l: Kit(l, cls.c.url, cls.t.key, BUSINESS="m1") for l in LANGS}
    @classmethod
    def tearDownClass(cls):
        for k in cls.kits.values(): k.close()
        cls.c.close()
    def each(self):
        for lang, k in self.kits.items():
            self.c.breaks.clear(); self.c.seen.clear(); type(self).c.now += 5; self.lang = lang; yield lang, k
    def _formatMessage(self, msg, standard): return f"[{getattr(self, 'lang', '')}] {super()._formatMessage(msg, standard)}"

    def test_a_signature_made_in_one_language_is_trusted_in_every_other(self):
        body = '{"id":"n1","type":"SaleCompleted","name":"Été 日本"}'; made = {lang: k.ok("sign", secret="whsec_a", body=body, now=T) for lang, k in self.each()}
        self.assertEqual(len(set(made.values())), 1, made); one = made[LANGS[0]]
        for _, k in self.each():                                                                 # good for 300 seconds, not for 301, and never with another secret
            self.assertEqual([k.ok("trusted", secret=s, header=one, body=body, now=T + n) for s, n in (("whsec_a", 300), ("whsec_a", 301), ("whsec_b", 0))], [True, False, False])
    def test_a_request_the_kit_has_no_name_for(self):
        for _, k in self.each(): self.assertEqual(len(k.ok("raw", method="GET", path="/v1/pos/sales", query={"from": "2026-12-04"})["records"]), 4); self.assertIn("from=2026-12-04", self.c.seen[0]["path"]); self.assertEqual(k.no("raw", method="GET", path="/v1/pos/nothing")["status"], 404)
    def test_every_try_is_told_and_a_watcher_never_breaks_a_request(self):
        for lang, k in self.each():
            self.c.breaks[:] = [(503, {}, b"{}")] * 2; seen = k.ok("watched", api="pos", business="m2", tries=5)                  # two answers of 503 and then the records: 3 tries
            self.assertEqual([x[:4] for x in seen], [["GET", "/v1/pos/sales", 503, 1], ["GET", "/v1/pos/sales", 503, 2], ["GET", "/v1/pos/sales", 200, 3]]); self.assertEqual([x[4:] for x in seen], [[False, True], [False, True], [True, True]])
            self.assertTrue(all("business=m2" in x["path"] for x in self.c.seen)); self.assertEqual(len(k.ok("list", api="pos", rec="sales")["records"]), 7)                                  # the first kit still belongs to m1
            self.c.breaks[:] = ["before"] * 9; self.assertEqual([x[2:4] for x in k.ok("watched", api="pos", business="m2", tries=2)], [[0, 1], [0, 2]])                                        # no connection: status 0, and no more than 2 tries
    def test_your_own_way_of_sending_and_the_name_of_your_app(self):
        for lang, k in self.each(): self.assertEqual(k.ok("own", app="MyShop/1.2\r\nX-Bad: 1é"), [1, 7]); self.assertEqual(self.c.seen[0]["user-agent"], f"lynkomni-{lang}/1.1.0 MyShop/1.2X-Bad: 1"); self.assertNotIn("x-bad", self.c.seen[0]); self.assertEqual(k.ok("list", api="pos", rec="shifts")["records"], []); self.assertEqual(self.c.seen[1]["user-agent"], f"lynkomni-{lang}/1.1.0")      # one request, 7 sales; what is not plain text is left out
    def test_the_tries_of_one_call(self):
        for _, k in self.each(): self.c.breaks[:] = [(503, {}, b"{}")] * 9; self.assertEqual(len(k.ok("watched", api="pos", business="m2", tries=1)), 1); self.assertEqual(len(self.c.seen), 1)
    def test_through_a_proxy(self):
        for word, at in (({}, "till:p%40ss@"), ({"word": ""}, "")):                              # one that asks for a name and a word, and one that does not
            p = Proxy(**word)
            try:
                for _, k in self.each(): p.seen.clear(); self.assertEqual(k.ok("proxied", api="pos", proxy=f"http://{at}{p.at}"), 7); self.assertEqual((len(p.seen), len(self.c.seen)), (1, 1)); self.assertNotIn("proxy-authorization", self.c.seen[0])
            finally: p.close()
    @unittest.skipUnless(shutil.which("node") and shutil.which("openssl"), "needs node and openssl")
    def test_https_goes_through_a_tunnel_the_proxy_cannot_read(self):
        d = tempfile.mkdtemp(dir=OUT); subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "k.pem", "-out", "c.pem", "-days", "2", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"], cwd=d, check=True, capture_output=True); got = []
        class H(http.server.BaseHTTPRequestHandler):
            def log_message(h, *a): pass
            def do_POST(h): got.append((h.path, h.headers["Authorization"], h.rfile.read(int(h.headers["Content-Length"])).decode())); raw = b'{"ok":true}'; h.send_response(200); h.send_header("Content-Length", str(len(raw))); h.end_headers(); h.wfile.write(raw)
        s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); s.handle_error = lambda *a: None; x = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); x.minimum_version = ssl.TLSVersion.TLSv1_2; x.load_cert_chain(f"{d}/c.pem", f"{d}/k.pem"); s.socket = x.wrap_socket(s.socket, server_side=True); threading.Thread(target=s.serve_forever, daemon=True).start(); p = Proxy()
        code = f'import {{ LynkOmni }} from "{KITS}/javascript/lynkomni.mjs"; const k = new LynkOmni({{ key: "secret-key", base: "https://localhost:{s.server_port}", tries: 1, proxy: process.argv[1] }}); try {{ console.log(JSON.stringify(await k.request("POST", "/v1/a", {{ fields: {{ name: "Été" }} }}))); }} catch (e) {{ console.log(e.code); }}'
        run = lambda at, **env: subprocess.run(["node", "--input-type=module", "-e", code, at], capture_output=True, text=True, timeout=60, env={**{k: v for k, v in os.environ.items() if k != "NODE_EXTRA_CA_CERTS"}, **env}).stdout.strip()
        try:
            self.assertEqual(run(f"http://till:p%40ss@{p.at}", NODE_EXTRA_CA_CERTS=f"{d}/c.pem"), '{"ok":true}'); self.assertEqual(got, [("/v1/a", "Bearer secret-key", '{"name":"Été"}')]); self.assertEqual(p.tunnels, [(f"localhost:{s.server_port}", None)])
            self.assertEqual(run(f"http://till:wrong@{p.at}", NODE_EXTRA_CA_CERTS=f"{d}/c.pem"), "no_connection"); self.assertEqual(run(f"http://till:p%40ss@{p.at}"), "no_connection"); self.assertEqual(len(got), 1)       # a wrong word, and a certificate nobody vouches for
        finally: p.close(); s.shutdown(); s.server_close()
    @unittest.skipUnless("python" in LANGS, "needs python")
    def test_asyncio_goes_on_while_the_kit_waits(self): self.assertEqual(self.kits["python"].ok("aio"), [8 * 7, 7, True])               # eight pages of 7 at once, then 7 one by one


if __name__ == "__main__": unittest.main()
