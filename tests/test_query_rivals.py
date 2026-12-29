"""LynkQuery's rivals: watched pages, popularity steps, ranges from Fair Compare that never give a member away, places checked by hand."""
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_partners as P, query_rivals as R  # noqa: E402
from tests.test_query import answer, platform  # noqa: E402

T, S = 1798156800, "bakery.example"


class Bands(P.PopularityBands):
    def __init__(self): self.m, self.l, self.asked = "2026-11", {"oven.example": 10_000, S: 10_000}, 0
    def month(self): return self.m
    def bands(self, hosts): self.asked += 1; return {h: self.l[h] for h in hosts if h in self.l}


class Rivals(unittest.TestCase):
    def setUp(self):
        self.web, self.n, self.t = {"https://oven.example/": "<title>Good Oven</title><h1>Bread</h1><p>" + "word " * 200}, 0, T
        self.p = platform("pro"); self.q = Q.QueryCloud(self.p, self.visit); self.r = self.q.rivals; self.r.bands = Bands(); self.q.add_site("m", f"https://{S}")

    def visit(self, a):
        if a.endswith("/robots.txt"): return {**answer(200, b"User-agent: *\nDisallow: /secret"), "address": a}
        return {**(answer(200, self.web[a].encode(), headers={"content-type": "text/html"}) if a in self.web else answer(404, b"")), "address": a}

    def go(self, kind, role="owner", **d):
        self.n += 1; r = self.q.keep.apply("m", "Ama", role, "phone", [{"seq": self.n, "at": self.t, "kind": kind, "data": {"site": S, **d}}], self.t)[0]; return r["why"] or r["state"]

    def week(self):
        self.t += 7 * Q.DAY; self.r.week("m", self.t)
        for _ in range(30): self.t += 60; self.q.check.step(self.t)

    def test_what_a_rival_changed(self):
        self.assertEqual([self.go("rival", address=a) for a in ("https://www.oven.example/x", f"https://{S}/", "https://www.google.com/", "nope")], ["accepted", "not_yours", "bad_address", "bad_address"]); self.assertEqual(self.go("rival", "viewer", address="https://x.example"), "not_allowed")
        self.assertEqual([self.go("watch", address=a) for a in ("https://oven.example/rye", "https://oven.example/secret", "https://other.example/")], ["accepted", "accepted", "not_found"]); self.week(); r = self.r.report("m", S, self.t)["rivals"][0]
        self.assertEqual((r["changes"], {p["address"][20:]: p.get("title") for p in r["pages"]}), ([], {"/": "Good Oven", "/rye": "", "/secret": None})); self.assertEqual(self.q.page_rows("m"), [])
        self.web = {"https://oven.example/": "<title>Good Oven, baked at night</title><meta name=robots content=noindex><p>short", "https://oven.example/rye": "<title>Rye</title><p>new"}; self.week(); r = self.r.report("m", S, self.t)["rivals"][0]
        self.assertEqual({(c["address"][20:], c["what"]) for c in r["changes"]}, {("/", "hidden"), ("/", "title_changed"), ("/", "text_cut"), ("/rye", "back"), ("/rye", "title_changed")}); self.assertFalse([x for x in self.q.db.iterdump() if "word word" in x], "no text is kept")
        self.assertEqual(self.go("rival_out", rival="oven.example"), "accepted"); self.assertEqual(self.r.report("m", S)["rivals"], []); self.assertEqual(self.r.week("m", self.t), 0)

    def test_popularity_once_a_month(self):
        self.go("rival", address="https://oven.example"); self.go("rival", address="https://small.example"); self.assertEqual(self.r.month(), 3); self.assertEqual(self.r.month(), 0); self.assertEqual(self.r.band("small.example")["band"], None)
        self.r.bands.m, self.r.bands.l = "2026-12", {"oven.example": 5_000}; self.r.month(); self.assertEqual(self.r.band("oven.example"), {"month": "2026-12", "band": 5_000, "before": 10_000}); self.assertIsNone(self.r.band("never.example"))

    def test_days_on_which_the_search_engine_changed(self):
        """24 December 2026. Near a fall: whatever ended within 35 days (19 November) or still goes on."""
        U = lambda i, b, e: {"id": i, "name": f"Update {i}", "begin": b, "end": e}; src = self.r.updates = P.SandboxSearchUpdates(U("a", "2026-11-01", "2026-11-18"), U("b", "2026-11-10", "2026-11-27"), U("c", "2026-12-20", None)); auto = Q.QueryAutomations(self.p, self.q); names = lambda t=T: [x["name"][-1] for x in self.r.engine_days(t)]
        for m in ("m", "n", "o"): auto.engine_days(m, None, T)
        self.assertEqual((src.asked, names()), (1, ["c", "b"]), "asked once a day, however many businesses there are"); self.assertEqual(self.r.engine_days(T)[0]["end"], None)
        src.rows[2]["end"] = "2026-12-25"; src.rows.pop(1); auto.engine_days("m", None, T + Q.DAY); self.assertEqual((src.asked, [x["end"] for x in self.r.engine_days(T + Q.DAY)]), (2, ["2026-12-25"]), "it ended, and one that was taken back is gone")
        src.since = lambda d: setattr(src, "asked", src.asked + 1); t = T + 2 * Q.DAY; [auto.engine_days("m", None, t + 60 * i) for i in range(5)]; self.assertEqual((src.asked, names(t)), (3, ["c"]), "nothing could be read: asked once an hour, and what is known stays"); auto.engine_days("m", None, t + 3600); self.assertEqual(src.asked, 4)

    def test_the_status_page_is_read_with_care(self):
        import json
        row = {"id": "x1", "service_name": "Ranking", "external_desc": "November 2026 core update", "begin": "2026-11-10T17:00:00+00:00", "end": "2026-11-28T02:00:00-08:00", "affected_products": [{"title": "Ranking"}]}
        got = lambda *l, st=200, raw=None: P.GoogleSearchStatus(lambda a: (st, raw if raw is not None else json.dumps(list(l)).encode())).since("2026-10-01")
        self.assertEqual(got(row, {**row, "id": "x2", "external_desc": "Ranking is experiencing an ongoing issue"}, {**row, "id": "x3", "service_name": "Crawling", "affected_products": []}, {**row, "id": "x4", "end": "2026-09-01T00:00:00Z", "begin": "2026-08-20T00:00:00Z"}, {**row, "id": "x5", "begin": "soon"}, "?", None),
                         [{"id": "x1", "name": "November 2026 core update", "begin": "2026-11-10", "end": "2026-11-28"}]); self.assertEqual(got({**row, "end": None})[0]["end"], None)
        self.assertEqual([got(st=503), got(raw=b"<html>"), got(raw=b"{}"), got()], [None, None, None, []])

    def test_a_range_needs_enough_members_and_gives_nobody_away(self):
        self.go("rival", address="https://oven.example"); self.r.month()
        def member(i, visits, join=True):
            o, h = f"o{i}", f"s{i}.example"; self.q.add_site(o, f"https://{h}"); self.q.db.execute("insert into qy_band values(?,?,?)", (h, "2026-11", 10_000)); self.q.db.execute("insert into qy_visit values(?,?,?,?,?,?,?,?)", (o, h, "2026-11-05", "/", "search", "phone", visits, visits))
            if join: self.q.db.execute("insert into qy_club values(?,?,?)", (o, h, "2026-10-01"))
        for i in range(9): member(i, 1_234 + i * 700)
        member(20, 99_999_999, join=False); self.assertIsNone(self.r.visits("oven.example", T), "nine members are too few, and who did not join never counts"); member(9, 8_765)
        v = self.r.visits("oven.example", T); self.assertEqual((v["low"], v["high"], v["owners"]), (1_000, 9_000, 10)); self.assertNotIn(1_234, v.values()); self.assertEqual(R.out_wide(7, 12), (7, 20))
        self.q.db.execute("update qy_club set since='2026-11-20' where owner='o9'"); self.assertIsNone(self.r.visits("oven.example", T), "a month counts only when the member was in for all of it")

    def test_hand_places_and_a_rivals_words(self):
        self.go("rival", address="https://oven.example"); self.assertEqual([self.go("hand", word="Bread", who=w, place=p, day=d) for w, p, d in (("oven.example", 2, "2026-12-20"), ("", 5, "2026-12-20"), ("x.example", 1, "2026-12-20"), ("", 0, "2026-12-20"), ("", 1, "2027-01-20"))], ["accepted", "accepted", "not_found", "fields", "fields"])
        self.assertEqual(self.go("rival_words", rival="oven.example", rows=[["Rye Bread", 900], ["cake", 100]]), "accepted"); r = self.r.report("m", S, T); self.assertEqual([(p["who"], p["place"]) for p in r["places"]], [("oven.example", 2), ("", 5)]); self.assertEqual([w["word"] for w in r["words"]], ["rye bread", "cake"])
        self.assertEqual(self.go("rival_words", rival="oven.example", rows=[["Rye Bread", 900, 3, "/rye"], ["cake", 100, 7], ["tart", 40]]), "accepted"); w = {x["word"]: x for x in self.r.report("m", S, T)["words"]}
        self.assertEqual((w["rye bread"]["place"], w["rye bread"]["page"], w["cake"]["place"], "page" in w["cake"], "place" in w["tart"]), (3, "/rye", 7, False, False))
        for bad in (["a", 1, 0], ["a", 1, 2, "https://other.example/x"], ["a", 1, 2, "/x", 5], ["a", 1, 2, "/a b"], ["a", 1, "2"], ["a", 1, 2, 9]): self.assertNotEqual(self.go("rival_words", rival="oven.example", rows=[bad]), "accepted", bad)
        self.assertEqual(self.go("club", "staff", on=True), "not_allowed"); self.go("club", on=True); self.assertTrue(self.r.report("m", S, T)["club"]); self.q.forget("m"); self.assertFalse([t for t in R.QueryRivals.TABLES if self.q.db.execute(f"select 1 from {t} where owner='m'").fetchone()])

    def test_what_moved_between_two_lists_of_a_rival(self):
        self.go("rival", address="https://oven.example"); m = lambda: self.r.report("m", S, self.t)["rivals"][0]["moves"]; put = lambda *l: self.go("rival_words", rival="oven.example", rows=[list(x) for x in l])
        put(("rye", 900, 4), ("cake", 100, 2), ("tart", 40, 8)); self.assertIsNone(m()); put(("rye", 900, 4), ("cake", 100, 2), ("tart", 40, 8), ("bun", 5, 1)); self.assertIsNone(m(), "the same day only mends the list"); one = self.t; self.t += 30 * Q.DAY
        put(("rye", 900, 1), ("cake", 100, 2), ("roll", 70)); x = m(); self.assertEqual((x["new"], x["gone"], x["moved"]), ([["roll", 70, None]], [["tart", 40, 8], ["bun", 5, 1]], [["rye", 1, 4]])); self.assertLess(x["from"], x["to"]); self.t += Q.DAY; put(("other", 1, 1)); self.assertIsNone(m(), "nothing in common says nothing")
        self.go("rival_out", rival="oven.example"); self.assertIsNone(self.q.db.execute("select 1 from qy_rivalwas").fetchone())

    def test_any_website_is_looked_up_once_a_month(self):
        self.assertEqual(self.r.known(["a.example"]), {} if not self.r.bands else self.r.known(["a.example"]))
        class B:
            n = 0
            def month(s): return "2026-12"
            def bands(s, l): s.n += 1; return {"a.example": 5000}
        self.r.bands = b = B(); self.assertEqual((self.r.known(["a.example", "b.example"]), self.r.known(["b.example", "a.example"]), b.n), ({"a.example": 5000, "b.example": None}, {"a.example": 5000, "b.example": None}, 1))

    def test_ads_from_the_public_record(self):
        from services.query_partners import GoogleAdRecords, SandboxAdRecords
        row = lambda i, first, last, **k: {"id": i, "link": f"https://record.example/{i}", "kind": "text", "first": first, "last": last, "lands": ["DE", "TR"], "low": 10, "high": 20, **k}
        self.go("rival", address="https://oven.example"); rec = self.r.records = SandboxAdRecords({"good oven ltd": [row("a", "2026-12-10", "2026-12-20"), row("b", "2026-01-10", "2026-02-01", kind="video", low=None, high=None), row("c", "2024-01-01", "2024-02-01"), row("d", "2026-12-01", "2026-12-02", link="javascript:x")]})
        ads = lambda: self.r.report("m", S, self.t)["rivals"][0]["ads"]; self.assertIsNone(ads()); self.assertEqual(self.r.ads(self.t), 0); self.assertEqual(rec.asked, [])
        self.assertEqual([self.go("advertiser", rival=r, name=n) for r, n in (("oven.example", " Good  Oven Ltd "), ("x.example", "X"), ("oven.example", "a@b.example"), ("oven.example", "x" * 121))], ["accepted", "not_found", "not_complete", "not_complete"])
        self.assertEqual((ads()["name"], ads()["read"]), ("Good Oven Ltd", None)); self.assertEqual(self.r.ads(self.t), 1); a = ads(); self.assertEqual((a["all"], a["now"], a["new"], a["kinds"], [x["last"] for x in a["rows"]], a["rows"][0]["lands"], a["rows"][1]["low"]), (2, 1, 1, {"text": 1, "video": 1}, ["2026-12-20", "2026-02-01"], ["DE", "TR"], None))
        self.assertEqual((self.r.ads(self.t + 3 * Q.DAY), self.r.ads(self.t + 7 * Q.DAY), len(rec.asked)), (0, 1, 2), "once a week for everybody together"); self.assertEqual(self.go("advertiser", rival="oven.example", name=""), "accepted"); self.assertIsNone(ads()); self.r.ads(self.t + 8 * Q.DAY); self.assertEqual(self.q.db.execute("select count(*) from qy_ad_seen").fetchone()[0], 0)
        asked = []; g = GoogleAdRecords(lambda q, v: asked.append(v) or [{"creative_id": "CR1", "creative_page_url": "https://record.example/CR1", "ad_format_type": "IMAGE", "name": "good oven ltd", "region_stats": [{"region_code": "EEA", "first_shown": "2026-11-01", "last_shown": "2026-12-01", "times_shown_lower_bound": 1000, "times_shown_upper_bound": 2000}, {"region_code": "DE", "first_shown": "2026-11-01", "last_shown": "2026-11-20", "times_shown_lower_bound": 900, "times_shown_upper_bound": 1000}, {"region_code": "TR", "first_shown": "2026-10-01", "last_shown": "2026-10-20", "times_shown_lower_bound": 5, "times_shown_upper_bound": 10}]}, {"creative_id": "CR2", "ad_format_type": "OTHER", "name": "x", "region_stats": []}])
        self.assertEqual(g.ads({"good oven ltd"}, "2026-01-01"), {"good oven ltd": [{"id": "CR1", "link": "https://record.example/CR1", "kind": "picture", "first": "2026-10-01", "last": "2026-12-01", "lands": ["DE", "TR"], "low": 1005, "high": 2010}]}); self.assertEqual(asked, [{"names": ["good oven ltd"], "since": "2026-01-01"}])


if __name__ == "__main__": unittest.main()
