"""LynkQuery's enterprise tasks on the working service: every one goes through the door a real device uses (services/query_door.py), on made-up
websites, with each expected figure worked out by hand beside it. The engines alone are proven in ts/test/johnny_qry.test.ts; the tasks a
device does by itself in ts/test/query_tasks.test.ts. A made-up website never proves a task against the real web."""
import gzip
import json
import types
import unittest

from services import query as Q
from services.query_partners import SandboxAnswerSource, SandboxPopularityBands
from tests.test_query import platform

T, DAY = 1798156800, 86400                      # 2026-12-25
A = "johnny-bakery.example"


class Service:
    def __init__(s, tier="max"):
        s.pages, s.asked, s.n, s.t = {}, [], {}, T; s.p = platform(tier); s.q = Q.QueryCloud(s.p, s.visit); s.db = s.q.db

    def visit(s, a):
        s.asked.append(a); base = {"address": a, "hops": [], "headers": {"content-type": "text/html; charset=utf-8"}, "body": b"", "ms": 30, "loop": False}
        if a.endswith("/robots.txt"): return {**base, "status": 200, "headers": {"content-type": "text/plain"}, "body": b"User-agent: *\nAllow: /\n"}
        p = s.pages.get(a); return {**base, "status": 404} if p is None else {**base, "status": 200, "body": p.encode()}

    def go(s, *changes, asks=(), site=A, who="Johnny", role="owner", client=None, device="desk"):
        """Changes and requests exactly as a device sends them; every one must be taken."""
        c = [{"seq": s.next(device), "at": s.t, "kind": k, "data": {"site": site, **d}} for k, d in changes]; a = [{"id": s.next(device), "kind": k, "data": {"site": site, **d}} for k, d in asks]
        r = s.q.door.call(types.SimpleNamespace(owner="m", name=who, role=role, device=device, team=[("Johnny", "owner"), ("Ana", "manager")], client=client), {"visit": "v" * 20, "site": site, "changes": c, "asks": a, "have": None}, s.t)
        bad = [x for x in r["changes"] + r["asks"] if x["state"] != "accepted"]; assert not bad, bad[:3]
        return r["screen"]

    def next(s, device): s.n[device] = s.n.get(device, 0) + 1; return s.n[device]

    def run(s, rounds, step=20):
        for _ in range(rounds): s.t += step; s.q.check.step(s.t)

    def start(s, site=A, google=True):
        s.go(("site", {"address": "https://" + site, "client": None}), site=site); s.db.execute("update qy_site set proven=1, google_ref=? where site=?", ("secret://g" if google else None, site)); s.db.commit(); return s


def html(title, body="", lang="en", head=""): return f'<!doctype html><html lang="{lang}"><head><title>{title}</title>{head}</head><body><h1>{title}</h1>{body}</body></html>'


class Tasks(unittest.TestCase):
    def test_03_one_word_in_two_countries(self):
        s = Service().start(); land = {}
        for c, l in (("GB", ["Jaguar car dealer", "Used Jaguar engine", "Jaguar the animal"]), ("BR", ["Jaguar wild cat", "The jaguar, an animal of the forest", "Jaguar car"])):
            for i, h in enumerate(l): s.pages[f"https://{c.lower()}{i}.example/jaguar"] = html(h)
            land[c] = [f"https://{c.lower()}{i}.example/jaguar" for i in range(3)]
        s.go(("meaning", {"word": "Jaguar", "lines": [["car", ["car", "engine", "dealer"]], ["animal", ["animal", "wild cat"]]]}), asks=[("outline", {"word": "jaguar", "addresses": a, "country": c}) for c, a in land.items()] + [("outline", {"word": "jaguar", "addresses": land["GB"]})])
        self.assertEqual({(x["country"], x["waiting"]) for x in s.go()["world"]["lands"]}, {("GB", 3), ("BR", 3)})
        s.run(12); r = s.go(); got = {x["country"]: x for x in r["world"]["lands"]}
        self.assertEqual({c: (x["waiting"], len(x["results"])) for c, x in got.items()}, {"GB": (0, 3), "BR": (0, 3)}, "three pages each, neither mixed with the page plan")
        self.assertIn("Used Jaguar engine", " ".join(x["heads"] for x in got["GB"]["results"])); self.assertEqual(r["kept"]["meanings"][0]["lines"][1], ["animal", ["animal", "wild cat"]])

    def test_05_two_halves_of_the_world(self):
        """Two years by month: the north peaks in July (400 against 100), the south in January. Two months ahead is May and November."""
        s = Service().start(); year = lambda peak: [[m, 400 if m == peak else 100] for m in range(1, 13)]
        s.go(("follow", {"words": ["ice cream", "warm soup"]}), ("history", {"tool": "Old", "kind": "searches", "rows": [[w, "", f"{y}-{m:02d}-01", v] for w, p in (("ice cream", 7), ("warm soup", 1)) for y in (2024, 2025) for m, v in year(p)]}))
        at = lambda y, m: Q.time.mktime((y, m, 5, 0, 0, 0, 0, 0, 0)); self.assertEqual(s.q.keep.seasons("m", at(2026, 5)), [{"word": "ice cream", "peak": 7}]); self.assertEqual(s.q.keep.seasons("m", at(2026, 11)), [{"word": "warm soup", "peak": 1}]); self.assertEqual(s.q.keep.seasons("m", at(2026, 3)), [])

    def test_06_forty_countries(self):
        """Forty countries, thirty with a figure of their own (100 to 129): thirty shown, each its own, and ten are absent, never 0."""
        s = Service().start(); C = "RW KE UG TZ BI CD ET SS SO DJ ER SD EG LY TN DZ MA MR SN GM GN SL LR CI GH TG BJ NG CM GA CG AO NA BW ZA ZW ZM MW MZ MG".split()
        for i, c in enumerate(C[:30]): s.go(("figures", {"source": "planner_file", "country": c, "rows": [["bread", 100 + i, "2026-12-01"]]}))
        x = s.go(("follow", {"words": ["bread"]})); f = {y["country"]: y["value"] for y in x["world"]["words"][0]["figs"]}; self.assertEqual(f, {c: 100 + i for i, c in enumerate(C[:30])}); self.assertFalse(set(C[30:]) & set(f))

    def test_07_two_sources_that_disagree(self):
        """12,000 by one tool and 8,000 by another on the same day: both are there with their names, and 10,000 is nowhere."""
        s = Service().start(); x = s.go(*[("history", {"tool": n, "kind": "searches", "rows": [["bread", "", "2025-11-01", v]]}) for n, v in (("Tool A", 12_000), ("Tool B", 8_000))])
        self.assertEqual({(h["tool"], h["list"][0][3][1]) for h in x["kept"]["history"]}, {("Tool A", 12_000), ("Tool B", 8_000)}); self.assertNotIn("10000", json.dumps(x))

    def test_08_a_trend_in_two_sources(self):
        """Ten a week in the own search box, then 25 and 30, and the topic list rises too: early. A word that rises in one source only is not told."""
        s = Service().start(); s.q.begin.topics = types.SimpleNamespace(weeks=lambda w, n: [100] * (n - 2) + ([260, 300] if w == "sourdough" else [100, 100])); s.go(("follow", {"words": ["sourdough", "baguette"]}))
        for w in ("sourdough", "baguette"):
            for i in range(1, 13): s.db.execute("insert into qy_find(owner, site, day, word, found, n) values('m',?,?,?,0,?)", (A, Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T - (i * 7 - 3) * DAY)), w, {1: 30, 2: 25}.get(i, 10)))
        self.assertEqual(s.q.begin.week("m", s.t), ["sourdough"]); r = s.go()["world"]["rising"]; self.assertEqual([(x["word"], len(x["sources"])) for x in r], [("sourdough", 2)])

    def test_10_what_a_rival_changed(self):
        """The rival's page had 400 words and another title; a week later 100 words. Both changes are told with their day. Why its visits fell is not known, and is not said."""
        s = Service().start(); R = "https://oven.example/"; s.pages[R] = html("Oven bread", "<p>" + "bread " * 400 + "</p>"); s.go(("rival", {"address": R})); s.q.rivals.week("m", s.t); s.run(5)
        s.t += 7 * DAY; s.pages[R] = html("New oven", "<p>" + "bread " * 100 + "</p>"); s.q.rivals.week("m", s.t); s.run(5); c = s.go()["world"]["rivals"][0]["changes"]; self.assertEqual({x["what"] for x in c}, {"title_changed", "text_cut"}); self.assertEqual({x["day"] for x in c}, {"2027-01-01"})

    def test_21_a_check_stopped_halfway(self):
        """600 pages in a chain of links. The service is started again after about 200 pages: every page is read once, never two in one second."""
        s = Service().start(); F = f"https://{A}/"; s.pages.update({F + (f"p{i}" if i else ""): html(f"Page {i}", "".join(f'<a href="/p{k}">{k}</a>' for k in (2 * i + 1, 2 * i + 2) if k < 600)) for i in range(600)})
        s.go(asks=[("check", {})]); times = []
        def beat(n):
            for _ in range(n): s.t += 1; before = len(s.asked); s.q.check.step(s.t); times.append(len([a for a in s.asked[before:] if a in s.pages]))
        beat(420); half = len({a for a in s.asked if a in s.pages}); self.assertTrue(100 < half < 500, half); s.q = Q.QueryCloud(s.p, s.visit)      # a new program on the same records
        beat(1500); read = [a for a in s.asked if a in s.pages]; self.assertEqual((len(set(read)), max(times)), (600, 1)); self.assertEqual(s.go()["world"]["report"]["last"]["pages"] if "pages" in (s.go()["world"]["report"]["last"] or {}) else len(s.go()["world"]["pages"]), 600)
        self.assertLessEqual(len(read) - 600, 6, "only the two spellings of the front page are asked again")

    def test_24_forty_languages(self):
        """40 pages, each naming all 40 languages: 40 x 39 = 1,560 return links. Seven are left out; exactly those seven are found."""
        L = "af am ar az be bg bn bs ca cs cy da de el en es et eu fa fi fr ga gl gu ha he hi hr hu hy id ig is it ja ka kk km kn ko".split(); gone = {("af", "am"), ("ar", "en"), ("de", "fr"), ("fr", "de"), ("ja", "ko"), ("it", "es"), ("ko", "af")}; F = f"https://{A}/"; s = Service().start()
        s.pages = {F + l: html(l, lang=l, head="".join(f'<link rel="alternate" hreflang="{o}" href="{F}{o}">' for o in L if (l, o) not in gone)) for l in L}; s.pages[F] = html("Start", "".join(f'<a href="/{l}">{l}</a>' for l in L)); s.go(asks=[("check", {})]); s.run(120)
        f = [x for x in s.go()["world"]["findings"] if x["id"] == "other_language_no_return"]; self.assertEqual(sum(x["count"] for x in f), 7)

    def test_25_the_server_log(self):
        """10,000 lines: 6,000 of the real robot (one third of them wasted: 2,000), 2,000 from a wrong address, 2,000 of people. The same batch again changes nothing."""
        s = Service().start(); key = s.q.logs.make_key("m", "owner", "Johnny", A, s.t); s.q.see.robots = lambda now=None: {"Googlebot": ["66.249.64.0/19"]}; G = "Mozilla/5.0 (compatible; Googlebot/2.1)"
        L = lambda ip, p, st, ua: f'{ip} - - [25/Dec/2026:00:00:00 +0000] "GET {p} HTTP/1.1" {st} 12 "-" "{ua}"'; five = [L("66.249.66.1", "/a/1", 200, G), L("66.249.95.255", "/a/2", 404, G), L("66.249.66.2", "/b", 200, G), L("9.9.9.9", "/a", 200, G), L("8.8.8.8", "/a", 200, "Mozilla/5.0 Safari")]
        body = gzip.compress("\n".join(five * 2_000).encode()); self.assertEqual(s.q.logs.receive(key, body, "gzip", s.t), {"lines": 10_000, "robots": 8_000}); self.assertEqual(s.q.logs.receive(key, body, "gzip", s.t)["lines"], 0)
        self.assertEqual(s.go()["world"]["server_log"], [{"name": "Googlebot", "real": 6_000, "fake": 2_000, "unchecked": 0, "wasted": 2_000}]); self.assertNotIn("66.249", "\n".join(s.db.iterdump()), "no address is kept")

    def test_26_why_visits_fell(self):
        """Before and after from the own account. /gone answered 404: 300 clicks. /shut is hidden from search: 200. Both causes come from the check, never a guess."""
        s = Service().start(); F = f"https://{A}/"; s.pages = {F: html("Start", '<a href="/gone">g</a><a href="/shut">s</a><a href="/same">m</a>'), F + "shut": html("Shut", head='<meta name="robots" content="noindex">'), F + "same": html("Same")}; s.go(asks=[("check", {})]); s.run(20)
        s.q.desk.shown("m", A, [(F + "gone", "w", "2026-11-10", 1000, 300), (F + "shut", "w", "2026-11-10", 1000, 250), (F + "shut", "w", "2026-12-10", 100, 50), (F + "same", "w", "2026-11-10", 500, 50), (F + "same", "w", "2026-12-10", 500, 50)])
        d = {x["page"]: x for x in s.go()["world"]["drop"]}; self.assertEqual([(d[p]["status"], d[p]["hidden"], d[p]["before"]["clicks"] - d[p]["after"]["clicks"]) for p in ("/gone", "/shut")], [(404, False, 300), (200, True, 200)]); self.assertNotIn("/same", d, "a page that lost nothing is not sent")

    def test_28_forty_websites_each_its_own(self):
        """40 websites, 50 words, two devices: 4,000 places. A word both on phone (2.0, shown 300 times) and computer (6.0, 100 times) is at (2 x 300 + 6 x 100) / 400 = 3.0."""
        s = Service()
        for i in range(40):
            h = f"s{i}.example"; s.start(h); s.go(("follow", {"words": [f"s{i} w{k}" for k in range(50)]}), site=h); s.q.keep.places("m", h, [(f"s{i} w{k}", d, "2026-12-24", x, n, 1) for k in range(50) for d, x, n in (("phone", 20, 300), ("computer", 60, 100))])
        self.assertEqual(s.db.execute("select count(*) from qy_place").fetchone()[0], 4_000); x = s.go(site="s7.example")["world"]["words"]; self.assertEqual(len(x), 50); self.assertTrue(all(w["word"].startswith("s7 ") and w["now"] == 30 for w in x))

    def test_29_share_of_searches(self):
        """300 of 1,000 and 200 of 2,000 and 0 of 500: a word without own clicks is still searched, so it counts in the whole: 500 of 3,500 is 14.29 %."""
        s = Service().start(); s.go(("follow", {"words": ["a1", "b1", "c1"]}), ("figures", {"source": "planner_file", "rows": [["a1", 1000, "2026-12-01"], ["b1", 2000, "2026-12-01"], ["c1", 500, "2026-12-01"]]})); s.q.keep.places("m", A, [("a1", "phone", "2026-12-20", 20, 900, 300), ("b1", "phone", "2026-12-20", 20, 900, 200), ("c1", "phone", "2026-12-20", 90, 10, 0)])
        self.assertEqual({(v["word"], v["mine"], v["all"]) for v in s.go()["world"]["voice"]}, {("a1", 300, 1000), ("b1", 200, 2000), ("c1", 0, 500)})

    def test_31_assistants_asked_by_themselves(self):
        """40 questions, two assistants, four weeks: 40 x 2 x 4 = 320 answers, each assistant 160, with the lowest and the highest day; one day alone gives no range."""
        s = Service().start(); s.q.asks.source = SandboxAnswerSource(); s.go(("name", {"name": "Ama's Bread", "mine": True}), ("name", {"name": "Good Oven", "mine": False}), *[("question", {"question": f"Who bakes {i}?", "fact": None}) for i in range(40)])
        for a in ("sample-a", "sample-b"): s.q.asks.connect("m", "owner", "Johnny", a, "secret://k", 1000, True, s.t)
        for week in range(4):
            for _ in range(5): s.q.asks.step("m", s.t, 20)
            if not week: self.assertIsNone(s.go()["world"]["ai"]["result"]["assistants"][0]["low_bp"])
            s.t += 7 * DAY
        r = s.go()["world"]["ai"]["result"]; self.assertEqual((r["asked"], [x["asked"] for x in r["assistants"]]), (320, [160, 160])); self.assertTrue(all(0 <= x["low_bp"] <= x["high_bp"] <= 10_000 for x in r["assistants"])); self.assertEqual({x["name"] for x in r["rivals"]}, {"Good Oven"})

    def test_32_a_wrong_price(self):
        """The assistant says 3,000, the business says 3,500; the own page /old still says 3,000. The page is found, and after the correction it is asked again two weeks later."""
        s = Service().start(); F = f"https://{A}/"; s.pages = {F: html("Start", '<a href="/old">o</a>'), F + "old": html("Old", "<p>Rye is 3,000 today</p>")}
        s.go(("fact", {"name": "Price", "value": "3,500", "source": F}), ("answer", {"assistant": "Assistant A", "question": "How much?", "named": True, "fact": "Price", "said": "3,000", "day": "2026-12-25"}), asks=[("check", {})]); s.run(20)
        w = s.q.desk.wrong("m", A); self.assertEqual(len(w), 1); self.assertIn(F + "old", json.dumps(w)); self.assertIn("3000", s.go()["world"]["texts"][0]["text"]); s.go(("corrected", {"assistant": "Assistant A", "fact": "Price", "day": "2026-12-25"})); self.assertEqual(s.q.desk.ask_again("m", T + 10 * DAY), []); self.assertEqual(len(s.q.desk.ask_again("m", T + 15 * DAY)), 1)

    def test_34_old_pages_that_the_law_keeps(self):
        s = Service().start(); F = f"https://{A}/"; s.pages = {F: html("Start", '<a href="/terms">t</a><a href="/dead">d</a>'), F + "terms": html("Terms"), F + "dead": html("Dead")}; s.go(("law", {"page": F + "terms", "on": True}), asks=[("check", {})]); s.run(20)
        x = {p["address"]: p for p in s.go()["world"]["old"]}; self.assertEqual((x[F + "terms"]["law"], x[F + "dead"]["law"], x[F + "dead"]["sales"]), (True, False, None), "what is not known is null, never 0")

    def test_36_twelve_languages(self):
        """Twelve plans, each from four pages in its own language: every heading list is that language's, none is another's."""
        L = "en fr rw sw ar es pt de hi zh ja ko".split(); s = Service().start()
        for l in L:
            a = [f"https://{l}{i}.example/bread" for i in range(4)]; s.pages.update({x: html(f"{l} {i}", f"<h2>{l} price</h2><p>" + "w " * 200 + "</p>", lang=l) for i, x in enumerate(a)}); s.go(asks=[("outline", {"word": f"bread {l}", "addresses": a})])
        s.run(30); o = {x["word"]: x for x in s.go()["world"]["outlines"]}; self.assertEqual(len(o), 12)
        for l in L: self.assertEqual((o[f"bread {l}"]["waiting"], {r["lang"] for r in o[f"bread {l}"]["results"]}, all(f"{l} price" in json.dumps(r["headings"]) for r in o[f"bread {l}"]["results"])), (0, {l}, True))

    def test_37_every_client_only_its_own(self):
        """40 clients, 40 websites. On the 1st each gets one draft with its own website only; the second look makes none; a client's person sees one website."""
        s = Service()
        for i in range(40): s.go(("client", {"id": f"c{i:03d}", "name": f"Client {i}", "send": True}), site=""); s.go(("site", {"address": f"https://k{i}.example", "client": f"c{i:03d}"}), site=f"k{i}.example")
        first = T + 8 * DAY; r = s.q.keep.client_reports("m", first); self.assertEqual(len(r or []), 40); self.assertFalse(s.q.keep.client_reports("m", first)); d = s.q.keep._drafts("m"); self.assertTrue(all(list(x["websites"]) == [f"k{int(x['client'][1:])}.example"] for x in d))
        x = s.go(site="k3.example", who="Cora", role="client", client="c003", device="cora"); self.assertEqual([y["id"] for y in x["kept"]["sites"]], ["k3.example"]); self.assertNotIn("k4.example", json.dumps(x)); self.assertNotIn("Client 4", json.dumps(x))

    def test_38_five_years_move_in(self):
        """60 months, 50 words, two tools: 6,000 rows, all there; one word differs every month (60 clashes) and both values stay."""
        s = Service().start(); R = lambda tool: [[f"w{w}", "RW", f"{y}-{m:02d}-01", 900 if tool == "B" and w == 0 else 1000] for y in range(2021, 2026) for m in range(1, 13) for w in range(50)]
        x = s.go(*[("history", {"tool": t, "kind": "searches", "rows": R(t)}) for t in "AB"]); h = {y["tool"]: {(w, d, p[i]): p[i + 1] for w, _, d, p in y["list"] for i in range(0, len(p), 2)} for y in x["kept"]["history"]}; self.assertEqual((len(h["A"]), len(h["B"])), (3_000, 3_000)); self.assertEqual(sum(h["A"][k] != h["B"][k] for k in h["A"]), 60)

    def test_39_a_free_source_stops(self):
        """The popularity list and the assistants stop. The own figures go on, the last known step keeps standing, and nothing is made up or bought."""
        s = Service().start(); s.q.rivals.bands = SandboxPopularityBands(); s.go(("rival", {"address": "https://oven.example"})); s.q.rivals.month(s.t); was = s.go()["world"]["rivals"][0]["band"]; s.q.rivals.bands = None; s.q.asks.source = None; self.assertEqual(s.q.rivals.month(s.t), 0); self.assertEqual(s.q.asks.step("m", s.t), 0)
        x = s.go(("follow", {"words": ["bread"]}), ("figures", {"source": "planner_file", "rows": [["bread", 900, "2026-12-25"]]})); self.assertEqual((x["world"]["rivals"][0]["band"], x["world"]["words"][0]["figs"][0]["value"], x["world"]["ai"]["assistants"]), (was, 900, []))


if __name__ == "__main__":
    unittest.main()
