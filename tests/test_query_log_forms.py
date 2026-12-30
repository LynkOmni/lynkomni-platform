"""The same eight visits in every form a server's log is written in give the same totals, in the cloud and on the device (ts/test/query_logs.test.ts).

    python3 tests/test_query_log_forms.py --write      writes contract/vectors/query-logs.v1.json

Worked out by hand: 8 visits, 2 of them by people (one came from a page whose address names Googlebot). Googlebot 5: four from Google's own
addresses (/rye twice, /old, /cakes) and one false. Wasted: a gone page, a moved page, an address with extras. GPTBot 1, on the front page.

The forms follow what their makers publish: nginx.org's own package (main), Microsoft (W3C), AWS (CloudFront standard logs, load balancers),
Cloudflare (Logpush http_requests). The JSON of other servers is read by the names of its fields (catalog/query.v1.json logs.json)."""
import gzip
import json
import os
import sys
import unittest
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_logs as G  # noqa: E402

FILE = os.path.join(ROOT, "contract", "vectors", "query-logs.v1.json")
DAY, T = "2026-12-28", 1798459200 + 7200                                # 28 December 2026, 14:00
GOOGLE, GPT, MAN = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/133.0"
RANGES = {"Googlebot": ["66.249.64.0/19", "2001:4860:4801::/48"], "GPTBot": ["20.15.240.64/28"]}
VISITS = [("66.249.66.1", "/rye", "", 200, "-", GOOGLE), ("66.249.66.1", "/old/page", "", 404, "-", GOOGLE), ("66.249.66.2", "/rye", "sort=1", 200, "-", GOOGLE), ("203.0.113.9", "/rye", "", 200, "-", GOOGLE), ("20.15.240.70", "/", "", 200, "-", GPT),
          ("2001:4860:4801:10::1", "/cakes", "", 301, "-", GOOGLE), ("198.51.100.7", "/rye", "", 200, "https://search.example/?q=Googlebot", MAN), ("198.51.100.8", "/order", "", 200, "-", MAN)]
WANT = {"lines": 9, "broken": 1, "people": 2, "robots": {"Googlebot": {"unchecked": 0, "real": 4, "fake": 1, "wasted": {"status_404": 1, "address_with_extras": 1, "status_301": 1}, "pages": {"/rye": 2, "/old": 1, "/cakes": 1}},
        "GPTBot": {"unchecked": 0, "real": 1, "fake": 0, "wasted": {}, "pages": {"/": 1}}}}


def forms():
    out, S = {}, "amas-bread.example"
    def put(name, line, before=()): out[name] = [*before, *(line(i, ip, p + (f"?{q}" if q else ""), p, q or "-", st, ref, ua) for i, (ip, p, q, st, ref, ua) in enumerate(VISITS)), "hello world"]
    web = lambda ip, a, st, ref, ua: f'{ip} - - [28/Dec/2026:13:55:36 +0000] "GET {a} HTTP/1.1" {st} 512 "{ref}" "{ua}"'
    put("combined", lambda i, ip, a, p, q, st, ref, ua: web(ip, a, st, ref, ua))
    put("nginx main", lambda i, ip, a, p, q, st, ref, ua: web(ip, a, st, ref, ua) + ' "-"')
    put("nginx main behind a proxy", lambda i, ip, a, p, q, st, ref, ua: web(ip, a, st, ref, ua) + ' "192.0.2.4, 10.0.0.1"')
    put("nginx with times behind it", lambda i, ip, a, p, q, st, ref, ua: web(ip, a, st, ref, ua) + ' rt=0.012 uct="0.001"')
    put("host in front", lambda i, ip, a, p, q, st, ref, ua: f"{S}:443 " + web(ip, a, st, ref, ua))
    put("quotes inside", lambda i, ip, a, p, q, st, ref, ua: web(ip, a, st, ref.replace("-", 'https://a.example/\\"b\\"'), ua))
    put("windows line ends", lambda i, ip, a, p, q, st, ref, ua: web(ip, a, st, ref, ua) + "\r")
    put("iis", lambda i, ip, a, p, q, st, ref, ua: f"{DAY} 13:55:36 10.0.0.4 GET {p} {q} 443 - {ip} {ua.replace(' ', '+')} {ref} {st} 0 0 31", ["#Software: Microsoft Internet Information Services 10.0", "#Version: 1.0", f"#Date: {DAY} 00:00:01", "#Fields: date time s-ip cs-method cs-uri-stem cs-uri-query s-port cs-username c-ip cs(User-Agent) cs(Referer) sc-status sc-substatus sc-win32-status time-taken"])
    put("iis without a day", lambda i, ip, a, p, q, st, ref, ua: f"13:55:36 {ip} GET {p} {q} {st} {ua.replace(' ', '+')}", [f"#Date: {DAY} 00:00:01", "#Fields: time c-ip cs-method cs-uri-stem cs-uri-query sc-status cs(User-Agent)"])
    head = ["#Version: 1.0", "#Fields: date time x-edge-location sc-bytes c-ip cs-method cs(Host) cs-uri-stem sc-status cs(Referer) cs(User-Agent) cs-uri-query cs(Cookie) x-edge-result-type"]
    for name, code in (("cloudfront", lambda u: urllib.parse.quote(u, "()/;+:.")), ("cloudfront, older", lambda u: urllib.parse.quote(urllib.parse.quote(u, "()/;+:."), "()/;+:."))):
        put(name, lambda i, ip, a, p, q, st, ref, ua, code=code: "\t".join([DAY, "13:55:36", "KGL50-P1", "512", ip, "GET", "d111111abcdef8.cloudfront.net", p, str(st), ref, code(ua), q, "-", "Hit"]), head)
    port = lambda ip, i: f"[{ip}]:{2800 + i}" if ":" in ip else f"{ip}:{2800 + i}"
    put("aws load balancer", lambda i, ip, a, p, q, st, ref, ua: f'h2 {DAY}T13:55:36.186641Z app/my-loadbalancer/50dc6c495c0c9188 {port(ip, i)} 10.0.0.66:9000 0.000 0.002 0.000 {st} {st} 5 257 "GET https://{S}:443{a} HTTP/2.0" "{ua}" ECDHE-RSA-AES128-GCM-SHA256 TLSv1.2 arn:aws:x:y "Root=1-58337327" "-" "-" 1 {DAY}T13:55:36.186641Z "forward" "-" "-" "10.0.0.66:9000" "200" "-" "-" TID_1234 "-" "-" "-"')
    put("aws classic balancer", lambda i, ip, a, p, q, st, ref, ua: f'{DAY}T13:55:36.186641Z my-loadbalancer {port(ip, i)} 10.0.0.1:80 0.000073 0.001048 0.000057 {st} {st} 0 29 "GET http://{S}:80{a} HTTP/1.1" "{ua}" - -')
    js = lambda f: lambda *x: json.dumps(f(*x))
    put("cloudflare", js(lambda i, ip, a, p, q, st, ref, ua: {"ClientIP": ip, "ClientRequestHost": S, "ClientRequestMethod": "GET", "ClientRequestURI": a, "EdgeStartTimestamp": 1798466136000000000 + i, "EdgeResponseStatus": st, "ClientRequestReferer": ref, "ClientRequestUserAgent": ua, "CacheResponseStatus": 0}))
    put("cloudflare, day in words", js(lambda i, ip, a, p, q, st, ref, ua: {"EdgeStartTimestamp": f"{DAY}T13:55:36Z", "ClientRequestUserAgent": ua, "EdgeResponseStatus": st, "ClientRequestURI": a, "ClientIP": ip}))
    put("google cloud", js(lambda i, ip, a, p, q, st, ref, ua: {"insertId": "x", "timestamp": f"{DAY}T13:55:36.1Z", "severity": "INFO", "httpRequest": {"requestMethod": "GET", "requestUrl": f"https://{S}{a}", "status": st, "userAgent": ua, "remoteIp": ip, "referer": ref}}))
    put("azure", js(lambda i, ip, a, p, q, st, ref, ua: {"time": f"{DAY}T13:55:36.1Z", "category": "FrontdoorAccessLog", "properties": {"httpMethod": "GET", "requestUri": f"https://{S}:443{a}", "clientIp": ip, "httpStatusCode": str(st), "userAgent": ua, "referer": ref}}))
    put("caddy", js(lambda i, ip, a, p, q, st, ref, ua: {"level": "info", "ts": 1798466136.52, "request": {"remote_ip": ip, "client_ip": ip, "method": "GET", "host": S, "uri": a, "headers": {"User-Agent": [ua], "Referer": [ref]}}, "status": st, "size": 512}))
    put("traefik", js(lambda i, ip, a, p, q, st, ref, ua: {"ClientHost": ip, "DownstreamStatus": st, "RequestMethod": "GET", "RequestPath": a, "StartUTC": f"{DAY}T13:55:36.1Z", "request_User-Agent": ua, "time": f"{DAY}T13:55:37Z"}))
    put("akamai datastream", js(lambda i, ip, a, p, q, st, ref, ua: {"version": "1", "streamId": "12345", "reqTimeSec": "1798466136.520", "cliIP": ip, "statusCode": str(st), "proto": "HTTPS", "reqHost": S, "reqMethod": "GET", "reqPath": p[1:], **({"queryStr": q} if q != "-" else {}), "UA": urllib.parse.quote_plus(ua)}))
    put("fastly", js(lambda i, ip, a, p, q, st, ref, ua: {"timestamp": f"{DAY}T13:55:36+0000", "client_ip": ip, "host": S, "url": a, "request_method": "GET", "request_protocol": "HTTP/2", "request_referer": ref, "request_user_agent": ua, "response_state": "HIT", "response_status": st, "response_reason": None}))
    put("nginx json", js(lambda i, ip, a, p, q, st, ref, ua: {"time_iso8601": f"{DAY}T13:55:36+00:00", "remote_addr": ip, "request": f"GET {a} HTTP/2.0", "status": str(st), "http_user_agent": ua}))
    return out


def vectors(): return {"rule": __doc__.split("\n\n")[0] + " Written by tests/test_query_log_forms.py; never by hand.", "ranges": RANGES, "want": WANT, "forms": forms()}


class Forms(unittest.TestCase):
    def cloud(self):
        from tests.test_query import platform
        from tests.test_query_screen import F, S, web
        q = Q.QueryCloud(platform("pro"), web); q.add_site("m", F); q.db.execute("update qy_site set proven=1"); q.see.robots = lambda t: RANGES
        return q, S, q.logs.make_key("m", "owner", "Ama", S, T)

    def totals(self, q):
        out = {}
        for robot, part, kind, waste, n in q.db.execute("select robot, part, kind, wasted, n from qy_robot_day where day=?", (DAY,)): out[robot, part, kind, waste] = out.get((robot, part, kind, waste), 0) + n
        return out

    def test_the_shared_examples_are_fresh(self):
        with open(FILE, encoding="utf-8") as f: self.assertEqual(json.load(f), json.loads(json.dumps(vectors())), "run python3 tests/test_query_log_forms.py --write")

    def test_every_form_gives_the_same_totals_in_the_cloud(self):
        want = {("Googlebot", "/rye", "real", 0): 1, ("Googlebot", "/rye", "real", 1): 1, ("Googlebot", "/old", "real", 1): 1, ("Googlebot", "/cakes", "real", 1): 1, ("Googlebot", "/rye", "fake", 0): 1, ("GPTBot", "/", "real", 0): 1}
        for name, lines in forms().items():
            q, S, key = self.cloud(); self.assertEqual(q.logs.receive(key, "\n".join(lines).encode(), "", T), {"lines": 8, "robots": 6}, name); self.assertEqual(self.totals(q), want, name)
            left = " ".join(str(r) for (t,) in q.db.execute("select name from sqlite_master where type='table'") for r in q.db.execute(f"select * from {t}")); self.assertFalse([ip for ip, *_ in VISITS if ip in left], f"{name}: no visitor's address is kept")

    def test_a_packed_file_is_read_whether_it_says_so_or_not_and_several_behind_one_another(self):
        l = forms()["cloudfront"]; a, b = gzip.compress("\n".join(l[:6]).encode() + b"\n"), gzip.compress("\n".join(l[6:]).encode())
        for how in ("gzip", ""): q, S, key = self.cloud(); self.assertEqual(q.logs.receive(key, a + b, how, T)["lines"], 8, how)

    def test_what_cloudflare_sends_first_to_try_the_address_is_taken_quietly(self):
        q, S, key = self.cloud(); self.assertEqual(q.logs.receive(key, gzip.compress(b'{"content":"tests"}'), "gzip", T), {"lines": 0, "robots": 0})

    def test_which_own_pages_search_robots_read(self):
        """By hand: Googlebot reads /rye once plainly; its second visit has extras, one is false, /old is gone, /cakes is moved; GPTBot is no search robot."""
        q, S, key = self.cloud(); [q.db.execute("insert into qy_web(owner, site, address, path) values('m',?,?,?)", (S, "https://" + S + p, p)) for p in ("/rye", "/", "/cakes")]
        q.logs.receive(key, "\n".join(forms()["combined"]).encode(), "", T); self.assertEqual(q.db.execute("select path, week, n from qy_robot_page").fetchall(), [("/rye", "2026-12-28", 1)]); self.assertIsNone(q.logs.pages("m", S, "2026-12-01"), "the log does not reach back that far")
        self.assertEqual(q.db.execute("select path, n from qy_airobot_page").fetchall(), [("/", 1)], "GPTBot, kept apart from the search robots"); self.assertIsNone(q.logs.by_assistants("m", S, "2026-12-01"))
        q.db.execute("insert into qy_robot_day values('m',?,'2026-11-30','Googlebot','/','real',0,1)", (S,)); self.assertEqual(q.logs.pages("m", S, "2026-12-01"), {"/rye"}); self.assertEqual(q.logs.by_assistants("m", S, "2026-12-01").get("/"), 1)
        more = forms()["combined"][0].replace("/rye", "/strange"); q.logs.receive(key, more.encode(), "", T); self.assertEqual(q.db.execute("select count(*) from qy_robot_page").fetchone()[0], 1, "an address the check does not know is not kept"); q.logs.tidy(T + 61 * 7 * 86400); self.assertEqual(q.db.execute("select count(*) from qy_robot_page").fetchone()[0], 0)

    def test_strange_lines_break_nothing(self):
        f = G.LogForm()
        for x in ("", " ", "{", "{}", "[", '{"a":{"b":{"c":{"d":{"e":1}}}}}', '"', '" "', "#", "#Fields:", '{"agent":1,"path":2,"status":3}', '{"ts":1e400,"uri":"/","status":200,"agent":"x"}', '- "GET / HTTP/1.1" 200 1 "-" "%zz%"', '"\\', '{"date":99999999999999999999,"uri":"/","status":"200","agent":"a"}', "x" * 20000): G.LogForm().read(x); f.read(x)


if __name__ == "__main__":
    if "--write" in sys.argv:
        with open(FILE, "w", encoding="utf-8") as f: json.dump(vectors(), f, ensure_ascii=False, indent=1); f.write("\n")
        print("wrote", os.path.relpath(FILE, ROOT))
    else: unittest.main()
