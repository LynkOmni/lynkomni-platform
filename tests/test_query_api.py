"""LynkQuery through LynkAPI, on the real front door. Its row waits for the family to be registered, so the test puts it in place for itself."""
import json
import os
import sys
import types
import unittest
from urllib.parse import quote
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import api_fields as F, developers as D  # noqa: E402
from services import query as Q, query_api as QA  # noqa: E402
from services.query_screen import screen  # noqa: E402
from tests.test_api_routes import Base, T  # noqa: E402

CARRIED = "query" in D.APIS                     # Lynk Build M has moved the row and the fields into the shared lists
DAY = "2027-01-15"                              # the day of T
LAST = "2027-01-14"                             # the day before
PAGE = b"<html><title>Bread</title></html>"


class QueryBase(Base):
    def setUp(self):
        if not CARRIED:
            for where, more in ((D.APIS, {"query": QA.MINE["row"]}), *((F.F[k], v) for k, v in QA.MINE["fields"].items())):
                x = mock.patch.dict(where, more); x.start(); self.addCleanup(x.stop)
        super().setUp()
        self.p.query = Q.QueryCloud(self.p, visit=lambda url, *a: {"status": 200, "headers": {}, "body": b"" if url.endswith("robots.txt") else PAGE, "hops": [], "loop": False, "ms": 80})
        tier = self.p.billing.tier
        self.p.billing.tier = lambda who, fam, *a, **k: "pro" if fam == "lynkquery" else tier(who, fam, *a, **k)
        self.joined = QA.register(self.p, now=lambda: T)
        self.scopes = [f"query:{x}" for x in self.joined]
        self.app = self.d.create_app("dev", "Search report", self.scopes, now=T)
        for m in ("m1", "m2"):
            self.d.allow(m, self.app, self.scopes, m, now=T)
        self.key = self.d.new_key(self.app, "dev", "live", token="x", now=T)["key"]

    def add(self, address="https://www.bakery.example.com/", m="m1"):
        return self.ok("query:websites.write", "POST", body={"address": address}, m=m)["id"]


class Answers(QueryBase):
    def test_a_long_list_goes_on_where_it_stopped_and_never_shows_another_business(self):
        a, b = self.add(), self.add("https://other.example/"); q, n = self.p.query, D.REG["practice"]["page"]
        q.db.executemany("insert into qy_word values(?,?,?,?)", [("m1", a, f"word {i:03}", 1) for i in range(n + 5)] + [("m1", b, "word 001", 1), ("m2", "x.example", "secret", 1)])
        q.db.executemany("insert into qy_found values('m1',?,?,?,'{\"count\": 1}','low',1,1,'open',0,?,null)", [(a, f"https://{a}/{i:03}", c, i) for i in range(n) for c in ("title_missing", "h1_none")])
        for scope, whole in (("query:words.read", n + 6), ("query:findings.read", 2 * n)):
            seen, after = [], None
            while True:
                r = self.ok(scope, tail="?after=" + quote(after) if after else ""); seen += [x["id"] for x in r["records"]]; after = r["next"]
                if not after: break
            self.assertEqual((len(seen), len(set(seen))), (whole, whole), scope); self.assertFalse(any("secret" in x for x in seen))
            self.assertEqual(self.ok(scope, tail="/" + quote(seen[7], safe=""))["id"], seen[7])

    def test_every_permission_of_the_row_answers_and_is_empty_at_first(self):
        self.assertEqual(self.joined, sorted(QA.MINE["row"]["scopes"]))
        for s in self.scopes:
            if not D.is_write(s):
                self.assertEqual(self.ok(s), {"records": [], "next": None}, s)

    def test_a_website_is_added_once_its_pages_are_read_and_shown(self):
        site = self.add()
        self.assertEqual((site, self.add(), len(self.ok("query:websites.read")["records"])), ("bakery.example.com", site, 1), "the same website twice is one")
        r = self.ok("query:websites.write", "PATCH", f"/{site}", {"pages": ["https://bakery.example.com/rye", "https://bakery.example.com/cakes", "https://bakery.example.com/rye"]})
        self.assertEqual((r["pages_waiting"], r["pages_left_this_month"], r["proven"], r["state"]), (2, 250_000, False, "well"))
        for i in range(5):                       # the robots file first, then one page at a time at this website's pace
            self.p.query.step(T + 60 * i)
        l = self.ok("query:pages.read")["records"]
        self.assertEqual([(x["id"], x["status"], x["bytes"], x["closed_by_robots"]) for x in l], [("https://bakery.example.com/cakes", 200, len(PAGE), False), ("https://bakery.example.com/rye", 200, len(PAGE), False)])
        self.assertEqual(self.ok("query:pages.read", tail="/https%3A%2F%2Fbakery.example.com%2Frye"), l[1], "one page by its address")
        w = self.ok("query:websites.read", tail=f"/{site}")
        self.assertEqual((w["pages_waiting"], w["pages_left_this_month"]), (0, 249_998))

    def test_visits_and_searches_are_totals_only(self):
        site, q = self.add(), self.p.query
        say = lambda k, **b: getattr(q, k)(key, "https://bakery.example.com", "Mozilla", json.dumps(b), T)
        q.db.execute("update qy_site set proven=1"); key = q.switch_on("m1", site, "owner", T)
        for first in (True, False, False):
            say("count", page="/rye", kind_of_source="search", kind_of_device="phone", first=first)
        for word, n, found in (("rye bread", 5, True), ("gluten free", 6, False), ("birthday", 4, False)):
            for _ in range(n):
                say("found", word=word, found=found)
        self.assertEqual(self.ok("query:visits.read")["records"], [{"id": f"{site} {DAY}", "website": site, "by": "day", "part": DAY, "visits": 1, "views": 3}])
        self.assertEqual([(r["part"], r["visits"], r["views"]) for r in self.ok("query:visits.read", tail=f"?by=device&website={site}&from={DAY}&to={DAY}")["records"]], [("phone", 1, 3)])
        self.assertEqual([(r["word"], r["found"], r["times"]) for r in self.ok("query:searches.read")["records"]], [("rye bread", True, 5), ("gluten free", False, 6)], "4 times is too few to show")
        self.assertEqual(self.ok("query:visits.read", tail="?from=2026-01-01&to=2026-01-31")["records"], [])

    def test_speed_moves_listings_rivals_and_reports(self):
        site = self.add(); q = self.p.query; F = f"https://{site}/"; go = lambda i, k, **d: self.assertEqual(q.keep.apply("m1", "Ama", "owner", "phone", [{"seq": i, "at": T, "kind": k, "data": {"site": site, **d}}], T)[0]["state"], "accepted", k)
        go(1, "moved", pairs=[[F + "old", F + "rye"]]); go(2, "listing", address="https://map.example/b"); go(3, "rival", address="https://good.example/"); go(4, "sheet", name="Hill", note="", parts=["visits"], monthly=True); go(5, "fix", page=F, check="title", before="", after="Bread in Kigali")
        q.db.execute("insert into qy_speed values('m1',?,?,'/','phone','shown',2500,20)", (site, DAY)); q.db.execute("insert into qy_done values('m1',?,?,'/','call',2)", (site, LAST)); one = lambda s: self.ok(f"query:{s}.read")["records"]
        self.assertEqual([(r["page"], r["visits"], r["shown_within_ms"], r["answered_within_ms"]) for r in one("speed")], [("", 20, 2500, None), ("/", 20, 2500, None)])
        self.assertEqual([one("moves")[0][k] for k in ("old", "state", "looked_on")], [F + "old", None, None]); self.assertEqual([one("listings")[0][k] for k in ("address", "missing")], ["https://map.example/b", []])
        self.assertEqual([one("rivals")[0][k] for k in ("rival", "among_most_visited", "visits_low")], ["good.example", None, None]); self.assertEqual([one("reports")[0][k] for k in ("name", "parts", "monthly")], ["Hill", ["visits"], True]); self.assertEqual([one("fixes")[0][k] for k in ("kind", "page", "becomes")], ["title", F, "Bread in Kigali"])

    def test_branches_in_the_map(self):
        site, q = self.add(), self.p.query; l = [("m1", {"place_id": f"b{i}", "kind": "branch", "name": "Ama's Bread", "at": [-1_950_000 + i * 50_000, 30_060_000], "landmark": ""}) for i in range(60)]; q.near.places = types.SimpleNamespace(own=lambda o: [p for _, p in l], everyone=lambda: l)
        self.assertEqual(self.ok("query:branches.read")["records"], []); q.keep.apply("m1", "Ama", "owner", "phone", [{"seq": 1, "at": T, "kind": "near", "data": {"site": site, "word": "bread", "on": True}}], T)
        got, tail = [], ""
        while True:
            r = self.ok("query:branches.read", tail=tail); got += r["records"]
            if not r.get("next"): break
            tail = "?after=" + quote(r['next'])
        self.assertEqual((len(got), len({x["id"] for x in got})), (60, 60)); self.assertEqual((got[0]["branch"], got[0]["word"], got[0]["first_three"], len(got[0]["spots"])), ("Ama's Bread", "bread", 49, 49))

    def test_what_changed_on_own_pages(self):
        site, q = self.add(), self.p.query; self.assertEqual(self.ok("query:changes.read")["records"], [])
        q.db.executemany("insert into qy_own(owner, site, address, path, day, what, was, now) values('m1',?,?,?,?,'title_changed','A','B')", [(site, f"https://{site}/{i}", f"/{i}", DAY) for i in range(60)]); got, tail = [], ""
        while True:
            r = self.ok("query:changes.read", tail=tail); got += r["records"]
            if not r.get("next"): break
            tail = "?after=" + quote(r["next"])
        self.assertEqual((len(got), len({x["id"] for x in got})), (60, 60)); self.assertEqual({k: got[0][k] for k in ("website", "page", "seen_on", "change", "was", "now")}, {"website": site, "page": f"https://{site}/0", "seen_on": DAY, "change": "title_changed", "was": "A", "now": "B"})

    def test_more_visits_and_own_checks(self):
        site, q = self.add(), self.p.query; self.assertEqual((self.ok("query:chances.read")["records"], self.ok("query:checks.read")["records"]), ([], [])); q.keep.anew("m1", site)
        q.desk._shown("m1", site, [(f"https://{site}/", "bread", LAST, 300, 9), (f"https://{site}/order", "bread", LAST, 200, 4)]); q.db.execute("insert into qy_rule(owner, site, part, how, words, at) values('m1',?,'','say','Kigali',0)", (site,)); q.db.commit()
        self.assertEqual(self.ok("query:trends.read")["records"], []); K = q.keep; K.arrivals = lambda *a: {"new": {"all": 1, "rows": [["bun", 40, 3]]}, "lost": {"all": 1, "rows": [["roll", 9, 1]]}}; K.page_search = lambda *a: {"up": {"all": 0, "rows": []}, "down": {"all": 1, "rows": [["/rye", 5, 40, 90, 2, "rye"]]}, "top": {"all": 1, "rows": [["/", 9, 9, 9, 1, "x"]]}}
        self.assertEqual([[r[k] for k in ("kind", "word", "page", "visits", "visits_before", "shown")] for r in self.ok("query:trends.read")["records"]], [["word_new", "bun", None, 3, 0, 40], ["word_gone", "roll", None, 0, 1, 0], ["page_loses", "rye", "/rye", 5, 40, 90]]); del K.arrivals, K.page_search
        got = self.ok("query:chances.read")["records"]; self.assertEqual([(r["kind"], r["word"], r["page"], r["shown"], r["clicked"]) for r in got], [("pages_compete", "bread", "/", 300, 9), ("pages_compete", "bread", "/order", 200, 4)])
        q.see.db.executemany("insert into qy_writing values('m1',?,?,?,?,'Ama',null,'')", [(site, "rye", "2030-01", ""), (site, "bun", "2029-12", "/bun")]); r = self.ok("query:writing.read")["records"]
        self.assertEqual([(x["word"], x["month"], x["page"], x["visits"]) for x in r], [("bun", "2029-12", "/bun", None), ("rye", "2030-01", None, None)]); self.assertFalse(any("Ama" in str(x) for x in r), "never who planned it")
        self.assertEqual(self.ok("query:actions.read")["records"], []); day = LAST; q.db.execute("insert into qy_done values('m1',?,?,'/','call',4)", (site, day)); q.db.execute("insert into qy_camp values('m1',?,?,'market',5)", (site, day)); self.assertEqual([(r["kind"], r["name"], r["count"], r["count_before"]) for r in self.ok("query:actions.read")["records"]], [("shared_link", "market", 5, None), ("done", "call", 4, None)])
        q.see.db.execute("insert into qy_bunch values('m1',?,'Bread','[\"/rye\"]')", (site,)); g = self.ok("query:groups.read")["records"]; self.assertEqual([(r["name"], r["begins"], r["website"]) for r in g], [("Bread", ["/rye"], site)])
        self.assertEqual({k: v for k, v in self.ok("query:checks.read")["records"][0].items() if k != "id"}, {"website": site, "must": "say", "words": "Kigali", "addresses_from": "/", "pages": None, "broken": None})

    def test_a_fix_is_shown_and_never_approved_by_an_app(self):
        self.add(); i = self.p.query.draft("m1", "redirect", {"from": "/old", "to": "/rye"}, T)
        self.assertEqual(self.ok("query:fixes.read")["records"], [{"id": str(i), "kind": "redirect", "state": "draft", "made_at": T, "page": None, "was": "/old", "becomes": "/rye"}])
        self.assertFalse([s for s in QA.MINE["row"]["scopes"] if s.startswith("fixes") and D.is_write(s)])
        for how in ("POST", "PATCH", "DELETE"):
            self.assertGreaterEqual(self.ask("query:fixes.read", how, f"/{i}", {"state": "approved"})[0], 400, how)
        self.assertEqual(self.ok("query:fixes.read")["records"][0]["state"], "draft")


class Refusals(QueryBase):
    def why(self, *a, **k):
        s, b = self.ask(*a, **k); return s, b["error"]["message"]

    def test_another_business_never_sees_anything(self):
        site = self.add(); self.p.query.ask("m1", [f"https://{site}/rye"], now=T); self.p.query.draft("m1", "redirect", {"from": "/a", "to": "/b"}, T)
        for s in self.scopes:
            if not D.is_write(s):
                self.assertEqual(self.ok(s, m="m2")["records"], [], s)
        self.assertEqual(self.ask("query:websites.read", tail=f"/{site}", m="m2")[0], 404)
        self.assertEqual(self.ask("query:websites.write", "PATCH", f"/{site}", {"pages": [f"https://{site}/"]}, m="m2")[0], 404)
        self.assertEqual(self.ask("query:visits.read", tail=f"?website={site}", m="m2")[0], 404)

    def test_every_wrong_thing_is_said_plainly(self):
        site = self.add()
        for address in ("bakery", "ftp://bakery.example.com", "https://www.google.com/"):
            self.assertEqual(self.why("query:websites.write", "POST", body={"address": address}), (422, QA.SAYS["bad_address"]), address)
        for pages in ([], ["https://other.example.com/"], [7], [f"https://{site}/{i}" for i in range(101)], ["file:///etc/hosts"], [f"https://{site}@evil.example.org/"], ["http://[bad"]):
            self.assertEqual(self.why("query:websites.write", "PATCH", f"/{site}", {"pages": pages})[0], 422, pages[:1])
        self.assertEqual(self.p.query.waiting("m1"), 0, "nothing of a refused list is kept")
        for q in ("?by=visitor", "?from=yesterday", "?from=2027-02-01&to=2027-01-01", "?from=2020-01-01&to=2027-01-01"):
            self.assertEqual(self.why("query:visits.read", tail=q)[0], 422, q)
        self.assertEqual(self.why("query:pages.read", tail="?website=none.example.com")[0], 404)

    def test_the_plan_holds_so_many_websites(self):
        n = Q.REG["plans"]["pro"]["sites"]
        for i in range(n):
            self.add(f"https://shop{i}.example.com")
        self.assertEqual(self.why("query:websites.write", "POST", body={"address": "https://one-more.example.com"}), (422, QA.SAYS["plan_limit"]))

    def test_an_app_follows_a_word_and_never_sets_a_goal(self):
        site = self.add(); body = {"website": site, "word": " Rye  BREAD "}
        for _ in range(2): self.assertEqual(self.ask("query:words.write", "POST", body=body)[0], 200)
        self.assertEqual([w["word"] for w in self.ok("query:words.read")["records"]], ["rye bread"])
        for bad in ("???", "ama@x.example"): self.assertEqual(self.why("query:words.write", "POST", body={"website": site, "word": bad})[0], 422)
        self.assertEqual(self.why("query:words.write", "POST", body={"website": "none.example.com", "word": "x"})[0], 404); self.assertNotIn("goals.write", QA.MINE["row"]["scopes"])

    def test_nothing_answers_before_the_row_is_registered(self):
        with mock.patch.dict(D.APIS):
            del D.APIS["query"]
            self.assertEqual(QA.register(self.p), [])


class Fields(QueryBase):
    def test_every_answer_has_exactly_its_fields(self):
        site, q = self.add(), self.p.query
        q.ask("m1", [f"https://{site}/"], now=T); q.step(T); q.step(T + 60); q.draft("m1", "redirect", {"from": "/a", "to": "/b"}, T)
        q.db.execute("insert into qy_visit values('m1',?,?,'/','search','phone',3,1)", (site, DAY)); q.db.execute("insert into qy_find values('m1',?,?,'rye',1,5)", (site, DAY))
        self.assertEqual(self.ask("query:words.write", "POST", body={"website": site, "word": "Rye Bread"})[0], 200)
        q.keep.apply("m1", "Ama", "owner", "phone", [{"seq": 1, "at": T, "kind": "goal", "data": {"site": site, "kind": "visits", "target": 9, "by_day": "2099-01-01"}}], T)
        q.db.execute("insert into qy_found values('m1',?,?,'title_missing',?,'high',?,?,'open',0,0,null)", (site, f"https://{site}/", json.dumps({"count": 1}), T, T))
        q.db.execute("insert into qy_own(owner, site, address, path, day, what, was, now) values('m1',?,?,'/',?,'title_changed','A','B')", (site, f"https://{site}/", DAY))
        q.db.execute("insert into qy_speed values('m1',?,?,'/','phone','shown',2500,20)", (site, DAY)); q.db.execute("insert into qy_done values('m1',?,?,'/','call',2)", (site, LAST)); q.see.db.execute("insert into qy_writing values('m1',?,'bun','2029-12','','Ama',null,'')", (site,)); q.see.db.execute("insert into qy_bunch values('m1',?,'Bread','[\"/rye\"]')", (site,))
        q.desk._shown("m1", site, [(f"https://{site}/", "bread", LAST, 300, 9), (f"https://{site}/order", "bread", LAST, 200, 4)]); q.db.execute("insert into qy_rule(owner, site, part, how, words, at) values('m1',?,'','say','Kigali',0)", (site,))
        l = [("m1", {"place_id": "b1", "kind": "branch", "name": "Ama's Bread", "at": [-1_950_000, 30_060_000], "landmark": ""})]; q.near.places = types.SimpleNamespace(own=lambda o: [p for _, p in l], everyone=lambda: l)
        for i, (k, d) in enumerate((("moved", {"pairs": [[f"https://{site}/a", f"https://{site}/b"]]}), ("listing", {"address": "https://map.example/b"}), ("rival", {"address": "https://good.example/"}), ("sheet", {"name": "Hill", "note": "", "parts": ["visits"], "monthly": True}), ("near", {"word": "bread", "on": True}))): self.assertEqual(q.keep.apply("m1", "Ama", "owner", "phone", [{"seq": 2 + i, "at": T, "kind": k, "data": {"site": site, **d}}], T)[0]["state"], "accepted")
        q.keep.arrivals = lambda *a: {"new": {"all": 1, "rows": [["bun", 40, 3]]}, "lost": {"all": 0, "rows": []}}
        for scope, want in QA.MINE["fields"]["gives"].items():
            r = self.ok(scope)["records"] if not D.is_write(scope) else [q.keep.words("m1")[0]]
            self.assertTrue(r, scope); self.assertEqual(set(r[0]), set(want), scope)
            for k, kind in want.items():
                v = r[0][k]
                self.assertTrue(v is None and kind.endswith("?") or type(v) is {"text": str, "yesno": bool, "list": list}.get(kind.rstrip("?"), int), (scope, k, v))
        self.assertEqual(F.problems(), [])


class SameAsTheScreens(QueryBase):
    def test_the_app_and_the_screens_say_the_same_for_the_same_days(self):
        site, q = self.add(), self.p.query; put = q.db.execute; days = {"2026-12-18": 900, "2026-12-19": 7, "2027-01-15": 5}          # by hand: 28 days from 19 December to 15 January, 7 + 5 = 12
        for d, n in days.items(): put("insert into qy_visit values('m1',?,?,'/rye','search','phone',?,?)", (site, d, n, n)); put("insert into qy_find values('m1',?,?,'rye',0,?)", (site, d, n))
        put("insert into qy_word values('m1',?,'rye',1)", (site,)); put("insert into qy_place values('m1',?,'rye','phone','2027-01-10',31,40,4)", (site,)); put("insert into qy_place values('m1',?,'rye','computer','2027-01-10',58,10,4)", (site,)); put("insert into qy_goal values('m1',?,'visits','',20,'2027-02-01',1,'',0)", (site,))
        w = screen(q, "m1", "Ama", "owner", site, [("Ama", "owner")], None, T); all_ = lambda scope, tail="": self.ok(scope, tail=tail)["records"]
        since = "2026-12-19"; seen = {by: sum(r[4] for r in w["kept"]["visits"] if r[0] >= since) for by in "x"}["x"]; self.assertEqual(seen, 12); self.assertEqual(w["world"]["all"][0]["visits"], 12)
        for by in QA.PARTS: self.assertEqual(sum(r["visits"] for r in all_("query:visits.read", f"?by={by}")), 12, by)
        self.assertEqual([(r["word"], r["times"]) for r in all_("query:searches.read")], [(x, n) for x, _, n in w["kept"]["finds"]]); self.assertEqual(all_("query:searches.read")[0]["times"], 12)
        self.assertEqual(all_("query:words.read")[0]["place_x10"], 36, "(31 x 40 + 58 x 10) / 50 = 36.4"); self.assertEqual(w["world"]["words"][0]["now"], 36); self.assertEqual(all_("query:goals.read")[0]["now_x10"], 50, "January only: 5 visits")

    def test_a_smaller_plan_reaches_the_same_words_and_websites_in_both(self):
        a, b = self.add("https://zebra.example/"), self.add("https://apple.example/"); q = self.p.query
        q.db.executemany("insert into qy_word values('m1',?,?,?)", [(a, f"w{i:03}", 200 - i) for i in range(120)] + [(b, "late", 1)]); tier = self.p.billing.tier; self.p.billing.tier = lambda who, fam, *x, **k: "free" if fam == "lynkquery" else tier(who, fam, *x, **k)
        got, after = [], None
        while True:
            r = self.ok("query:words.read", tail="?after=" + quote(after) if after else ""); got += [x["word"] for x in r["records"]]; after = r["next"]
            if not after: break
        self.assertEqual(got, sorted(w for x, w in q.keep.followed("m1"))); self.assertEqual((len(got), got[0]), (99, "w021"), "the 100 oldest are late and w021 to w119; late stands on a website that waits")
        self.assertEqual(Refusals.why(self, "query:websites.write", "PATCH", f"/{b}", {"pages": ["https://apple.example/x"]}), (422, QA.SAYS["waits"]))

    def test_a_prepared_report_is_no_fix(self):
        site, q = self.add(), self.p.query; q.draft("m1", "own_report", {"website": site, "name": "x", "month": "2026-12"}, T); i = q.draft("m1", "redirects", {"website": site, "redirects": [{"from": "/a", "to": "/b"}, {"from": "/c", "to": "/d"}], "ask": ["/e"]}, T)
        self.assertEqual([(r["id"], r["kind"], r["was"], r["becomes"]) for r in self.ok("query:fixes.read")["records"]], [(f"{i} 1", "redirect", "/a", "/b"), (f"{i} 2", "redirect", "/c", "/d")])


if __name__ == "__main__":
    unittest.main()
