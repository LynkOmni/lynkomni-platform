"""Every check of the website check fires through the service itself, on made-up websites with the fault: what the reader can judge is of no use when the service never hands it over."""
import json
import os
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import warnings

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from services import query as Q  # noqa: E402
from tests.test_query import answer, platform  # noqa: E402

T = 1_798_156_800
WORDS = lambda n, w="word": " ".join(f"{w}{i}" for i in range(n))
BAD = ('<html lang="xx-yyyyyyy"><head><meta name="viewport" content="width=900, user-scalable=no"><meta name="viewport" content="x"><!--' + "-" * 1100 + '--><meta charset="utf-8">'
  '<title>BREAD BREAD BREAD SHOP WITH A VERY LONG TITLE THAT GOES ON AND ON AND ON</title><title>two</title><meta name="description" content="short"><meta name="description" content="b">'
  '<meta http-equiv="refresh" content="0;url=/x"><link rel="canonical" href="//other.example/x#part"><link rel="canonical" href="/b"><link rel="alternate" hreflang="zz-q" href="/fr"><link rel="alternate" hreflang="fr" href="/fr"><link rel="alternate" hreflang="fr" href="/fr2">'
  '<meta property="og:image" content="/i.png"><meta property="og:url" content="https://bad.example/else"><style>' + "a" * 50_001 + '</style><script>' + "b" * 100_001 + '</script>'
  + "".join(f'<script src="https://cdn{i}.example/a.js"></script>' for i in range(16)) + "".join(f'<link rel="stylesheet" href="/s{i}.css">' for i in range(7)) + "".join(f'<link rel="preload" as="font" href="/f{i}.woff2">' for i in range(5)) +
  '<script src="http://bad.example/unsafe.js"></script><script src="/shut/a.js"></script><script type="application/ld+json">{broken</script>'
  '<script type="application/ld+json">[{"@type":"Product","name":"Bread &amp; Cake","url":"/p","offers":{"@type":"Offer","price":"12,50 euro","priceCurrency":"EURO","availability":"Maybe"}},{"@type":"Product","offers":{"@type":"Offer","price":"98765.00"}},{"@type":"Article","datePublished":"2026-13-40"},{"@type":"AggregateRating","ratingValue":"9"}]</script><div>in head</div></head>'
  '<body><title>late</title><link rel="canonical" href="/late"><h1>' + "long " * 20 + '</h1><h1>b</h1><h4></h4><p>Lorem ipsum. Call +250 788 000 000</p><p style="text-indent:-9999px">hidden</p><object></object><marquee>go</marquee>'
  '<img src="http://bad.example/a.gif" loading="lazy"><img alt="photo.jpg" src="/gone.png"><img alt="' + "x" * 251 + '" src="/big.png"><img alt="" src=""><img alt="d" src="data:image/png;base64,' + "A" * 8_001 + '">' + "<img alt='x' src='/ok.png'>" * 11 +
  '<a href="/gone">gone</a><a href="/moved">moved</a><a href="https://dead.example/">dead</a><a href="/e"></a><a href="/c">Click here</a><a href="javascript:go()">go</a><a href="http://bad.example/old">old</a><a href="/n" rel="nofollow">n</a><a href="http://localhost/x">test</a><a href="#nothing">part</a><a href="/a b">space</a><a href="tel:abc">call</a><a href="mailto:x">mail</a><a href="https://o.example/" target="_blank">o</a><a href="/s1">same</a><a href="/s2">same</a>'
  + "".join(f'<a href="/l{i}">l{i}</a>' for i in range(301)) + '<form action="http://bad.example/send"><input><input type="email"></form><button></button><iframe src="http://bad.example/f"></iframe><table><tr><td>1</table><i id="z"></i><i id="z"></i><i tabindex="3"></i><video src="v.mp4" autoplay></video><i role="wizard"></i><i role="checkbox">x</i><i aria-labelledby="gone">y</i><a href="/h" aria-hidden="true">h</a>'
  + "<div>" * 40 + "<i>x</i>" * 1_200 + "</body></html>")
TWO = "<title>Same</title><meta name=description content='Same text'><h1>Same</h1>"


class World:
    """One made-up website: pages by path, and whatever else its server says."""
    def __init__(s, pages, site="bad.example", robots="User-agent: *\nDisallow: /shut\nUser-agent: Googlebot\nDisallow: /shut\nDisallow: /private\n", listed=None, robots_status=200, scheme="https", other_host=False, http_open=False, unknown=404, llms=404, list_status=200):
        s.pages, s.site, s.robots, s.listed, s.robots_status, s.scheme, s.other_host, s.http_open, s.unknown, s.llms, s.list_status = pages, site, robots, listed, robots_status, scheme, other_host, http_open, unknown, llms, list_status

    def __call__(s, a):
        scheme, _, host, path = a.split("/", 3); path = "/" + path; at = f"{s.scheme}://{s.site}"
        def say(status, body=b"", **k): return {**answer(status, body if isinstance(body, bytes) else body.encode(), **k), "address": a}
        if host == s.site and scheme == s.scheme + ":":
            if path == "/robots.txt": return say(s.robots_status, s.robots, headers={"content-type": "text/plain"})
            if path == "/sitemap.xml": return say(s.list_status, s.listed or "", headers={"content-type": "application/xml"})
            if path == "/llms.txt": return say(s.llms)
            if path.startswith("/lynk-"): return say(s.unknown, "<title>Hello</title>")
            x = s.pages.get(path)
            if x is None: return say(404, "no")
            return {**say(x.get("status", 200), x["html"], headers={"content-type": "text/html", **x.get("headers", {})}), "ms": x.get("ms", 1), **{k: x[k] for k in ("hops", "loop", "address") if k in x}}
        if host == s.site: return say(200, "<title>x</title>") if s.http_open else {**say(200, s.pages["/"]["html"]), "address": at + "/", "hops": [{"from": a, "status": 301}]}
        if host == "www." + s.site: return say(200, "<title>x</title>") if s.other_host else {**say(200, s.pages["/"]["html"]), "address": at + "/", "hops": [{"from": a, "status": 301}]}
        return say(404)


def page(html, **k): return {"html": html, **k}


def fired(w, seen=None):
    """One check of a made-up website through the service. seen: what the tests answer for files, for the drawn page and for the website's own door."""
    seen = seen or {}
    p = platform("max"); q = Q.QueryCloud(p, w); c = q.check; q.add_site("m", f"{w.scheme}://{w.site}"); t, files = T, seen.get("files", {})
    q.peek = lambda a: {**answer(files[a][0], b"", headers={"content-length": str(files[a][1])}), "address": a} if a in files else w(a)
    c.drawer = Drawer(seen["draw"]) if "draw" in seen else None; q.wire = (lambda host, now: seen["door"]) if "door" in seen else None
    if "most" in seen: q.db.execute("insert into qy_scope(owner, site, leave, most, every) values('m',?,'[]',?,'week')", (w.site, seen["most"]))
    c.start("m", "staff", w.site, t)
    for _ in range(5000):
        t += seen.get("pace", 2); c.step(t, 500)
        if not c.running("m", w.site): break
    assert not c.running("m", w.site), "the check ended"
    return {i for i, in q.db.execute("select distinct id from qy_found where state='open'")}


class Drawer:
    def __init__(s, pages): s.pages = pages
    def draw(s, a): return {"ok": True, "html": s.pages[a]} if a in s.pages else {"ok": False}


def scenes():
    """Small websites, each with some of the faults; what is linked from the front page is found by itself."""
    lead = lambda pages, more="": {"/": page("<title>Front</title>" + more + "".join(f'<a href="{p}">{p.strip("/")[:20]} page</a>' for p in pages)), **pages}
    kinds = Q.REG["page_data"]; data = lambda x: f'<script type="application/ld+json">{x}</script>'
    long = f"/Bad//x_x/x/x/d/e/f%20g/{'y' * 80}?a=1&b=2&PHPSESSID=9"
    bad = {long: page(BAD, ms=2000, headers={"x-robots-tag": "index", "server": "nginx/1.2", "set-cookie": "a=b"}), "/gone": page("", status=404), "/moved": page("<title>m</title>", hops=[{"from": "x", "status": 302}] * 2, address="http://bad.example/m2"), "/loop": page("", status=302, hops=[{"from": "x", "status": 302}] * 2, loop=True),
        "/404": page("<title>Page not found</title><p>Sorry</p>"), "/none": page(""), "/call": page("<title>Call</title><p>Call +250 788 000 000 today</p>"), "/list?page=2": page("<title></title><meta name=description content=''><link rel=canonical href='/list'>"),
        "/story": page(f'<html lang=en><head><title>{"A title that is much too long for any result page " * 2}</title><meta name=description content="{"d" * 170}"><meta property="og:url" content="https://bad.example/z"><link rel=canonical href="https://bad.example/story"><link rel=alternate hreflang=fr href="https://bad.example/story"></head><article><h1>Story</h1>{WORDS(850)} {"same " * 200}</article>'),
        "/unsafe-main": page("<title>Same words</title><meta name=description content='Same words'><link rel=canonical href='http://bad.example/unsafe-main'>"), "/heavy": page(f"<title>t</title><p>{WORDS(20)}</p><!--{'x' * 160_000}-->"), "/data": page("<title>t</title><script type='application/ld+json'>{\"name\":\"x\"}</script><video muted></video>"),
        "/hidden": page('<title>h</title><meta name="robots" content="noindex,nofollow,nosnippet,noai,no-index">', headers={"x-robots-tag": "index"}), "/shut/x": page("<title>shut</title>"), "/private": page("<title>p</title><meta name=robots content=noindex>"), "/s500": page("", status=500), "/s403": page("", status=403), "/s429": page("", status=429), "/s0": page("", status=0)}
    yield "faults of a page", World(lead(bad), listed="<urlset><url><loc>https://bad.example/shut/x</loc></url><url><loc>https://bad.example/moved</loc></url><url><loc>https://bad.example/gone</loc></url><url><loc>https://bad.example/hidden</loc></url><url><loc>https://bad.example/unsafe-main</loc></url></urlset>"), None
    files = {"https://bad.example/gone.png": (404, 0), "https://bad.example/big.png": (200, 2_000_000), "https://cdn1.example/a.js": (200, 600_000), "https://cdn2.example/a.js": (404, 0), "https://bad.example/s1.css": (200, 200_000), "https://bad.example/s2.css": (404, 0), "https://dead.example/": (404, 0)}
    yield "files", World(lead({"/x": bad[long]})), {"files": files}
    yield "too long, marked and said twice", World(lead({"/long": page(f"<title>long</title><meta name=robots content='unavailable_after: 2027-01-01'><meta property=og:title content=a><meta property=og:title content=b><meta property=og:image content=/gone.png><a href='/a?utm_source=news'>a</a><!--{'x' * 2_000_001}-->"), "/a": page("<title>a</title>"), "/?s=bread": page("<title>found</title>"), "/hid": page("<title>h</title><meta name=robots content=noindex><a href=/only>o</a>")}) | {"/only": page("<title>only</title>")}), {"files": files}
    yield "page data", World(lead({f"/{t}": page(f'<title>x</title>{data(json.dumps({"@context": "https://schema.org", "@graph": [{"@type": t}]}))}') for t in kinds})), None
    text = WORDS(600, "loaf"); chain = {f"/deep{i}": page(f'<title>deep {i}</title><a href="/deep{i + 1}">next</a>') for i in range(8)}
    whole = {"/a": page(f"{TWO}<p>{text}</p>"), "/b": page(f"{TWO}<p>{text}</p>"), "/c": page(f"<title>Near</title><p>{text} extra</p>"), "/hid": page("<title>h</title><meta name=robots content=noindex>"), "/moved": page("<title>m</title>", hops=[{"from": "x", "status": 301}], address="https://bad.example/a"), "/broken": page("", status=404),
        "/nm": page("<title>nm</title><link rel=canonical href=/a>"), "/c1": page("<title>1</title><link rel=canonical href=/broken>"), "/c2": page("<title>2</title><link rel=canonical href=/moved>"), "/c3": page("<title>3</title><link rel=canonical href=/hid>"), "/c4": page("<title>4</title><link rel=canonical href=/nm>"),
        "/rtl": page("<html lang=ar><title>rtl</title>"),
        "/hl": page("<html lang=en><title>hl</title>" + "".join(f"<link rel=alternate hreflang={k} href={h}>" for k, h in (("en", "/hl"), ("fr", "/a"), ("de", "/broken"), ("es", "/moved"), ("it", "/hid"), ("pt", "/nm")))), "/deep0": chain["/deep0"]}
    w = lead(whole); w.update(chain); w["/alone"] = page("<title>Alone</title>")
    yield "a whole website", World(w, robots="User-agent: *\nCrawl-delay: 30\nSitemap: https://bad.example/sitemap.xml\n", listed="".join(["<urlset>", *(f"<url><loc>https://bad.example{p}</loc></url>" for p in ("/", "/hid", "/moved", "/broken", "/nm", "/alone")), "</urlset>"]), other_host=True, http_open=True, unknown=200), None
    one = {"/": page("<title>Front</title>")}; many = "<urlset>" + "".join(f"<url><loc>https://bad.example/{i}</loc><lastmod>2027-01-01</lastmod></url>" for i in range(3)) + "</urlset>"
    yield "no robots file", World(one, robots_status=404, list_status=404), None
    yield "not a list of pages", World(one, listed="<html>hello</html>", robots="Disallow: /early\nUser-agent: *\nNoindex: /x\nSitemap: /sitemap.xml\n"), None
    yield "days to come", World(one, listed=many), None
    yield "the robots file fails", World(one, robots_status=503), {"pace": 600}
    yield "the safe door", World(one), {"door": {"cert_days": 5, "old_tls": True}}
    yield "a list too long", World(one, listed="<urlset>" + "".join(f"<url><loc>https://bad.example/{i}</loc></url>" for i in range(50_001)) + "</urlset>"), {"most": 3}
    yield "robots shut out", World(one, robots="User-agent: Googlebot\nDisallow: /\n" + "".join(f"User-agent: {b}\nDisallow: /\n" for b in Q.REG["answers_robots"])), None
    yield "not safe", World(lead({"/in": page("<title>In</title><input type=password>")}), scheme="http"), None
    yield "scripts", World(lead({"/app": page("<title>Wait</title><script src=/a.js></script><link rel=canonical href=/app>")})), {"draw": {"https://bad.example/app": f"<title>App</title><link rel=canonical href=/other><meta name=robots content=noindex><h1>App</h1><a href=/z>z</a>{WORDS(100)}<script type='application/ld+json'>{{}}</script>"}}


class EveryCheck(unittest.TestCase):
    def test_every_check_fires_through_the_service(self):
        """366 checks in all. Ten once never fired here although the reader knew them, because the service did not hand over what they need."""
        r = Q.REG; every = [c["id"] for c in r["checks"]] + [f"data_{t}_{p}" for t, v in r["page_data"].items() for p in v] + [f"reader_{b}" for b in r["answers_robots"]]; self.assertEqual(len(every), 366)
        got = {}
        for name, w, seen in scenes(): got[name] = fired(w, seen)
        self.assertEqual([i for i in every if not any(i in g for g in got.values())], []); self.assertEqual(set().union(*got.values()) - set(every), set())
        self.assertEqual(got["the robots file fails"], {"robots_file_fails"}, "nothing else is said of a website nobody could read")

    @unittest.skipUnless(shutil.which("openssl"), "makes its own certificate")
    def test_the_safe_door_of_a_website(self):
        """A real greeting on this computer: a certificate of ten days, one that ended, a server that lets the old kind in, and one nobody answers."""
        with tempfile.TemporaryDirectory() as d:
            key, crt = os.path.join(d, "k"), os.path.join(d, "c")
            def ask(old, now, names="x.example"):
                subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", crt, "-days", "10", "-subj", f"/CN={names}", "-addext", f"subjectAltName=DNS:{names}"], check=True, capture_output=True)
                c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain(crt, key); srv = socket.create_server(("127.0.0.1", 0))
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore"); c.set_ciphers("ALL:@SECLEVEL=0" if old else "DEFAULT"); c.minimum_version = ssl.TLSVersion.TLSv1 if old else ssl.TLSVersion.TLSv1_2
                def serve():
                    for _ in range(2):
                        try: raw, _ = srv.accept(); c.wrap_socket(raw, server_side=True).close()
                        except OSError: pass
                th = threading.Thread(target=serve, daemon=True); th.start()
                try: return Q.door("x.example", now, resolve=lambda h, p, type=0: [(2, 1, 6, "", ("93.184.216.34", p))], connect=lambda a, t: socket.create_connection(srv.getsockname(), t), trust=crt)
                finally: srv.close()
            now = time.time(); a = ask(False, now); self.assertEqual((a["cert_days"] in (9, 10), a.get("old_tls", False)), (True, False)); self.assertEqual(ask(False, now + 20 * 86400)["cert_days"], 0); self.assertIn(ask(True, now).get("old_tls", True), (True,)); self.assertNotIn("cert_days", ask(False, now, "other.example"))
        def nobody(a, t): raise ConnectionRefusedError()
        self.assertEqual(Q.door("x.example", 0, resolve=lambda h, p, type=0: [(2, 1, 6, "", ("93.184.216.34", p))], connect=nobody), {})
        self.assertEqual(Q.door("x.example", 0, resolve=lambda h, p, type=0: [(2, 1, 6, "", ("127.0.0.1", p))], connect=lambda a, t: self.fail("never into a private network")), {})


if __name__ == "__main__":
    unittest.main()
