"""The business's own Google search figures from start to finish on a made-up account (services/query_google.py). Expected figures are worked by hand."""
import datetime as dt
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_partners as P, query_screen as V  # noqa: E402
from services.query_google import R, fits  # noqa: E402
from tests.test_query import platform  # noqa: E402
from tests.test_query_screen import F, S, web  # noqa: E402

T, KEY = 1798156800, "secret://google/ama"
TODAY = dt.datetime.fromtimestamp(T, dt.timezone.utc).date()
day = lambda n: (TODAY - dt.timedelta(days=n)).isoformat()


class Google(unittest.TestCase):
    def setUp(self):
        self.p = platform("pro"); self.q = Q.QueryCloud(self.p, web); self.src = self.q.google.source = P.SandboxSearchFigures(S)
        self.q.add_site("m", F); self.q.db.execute("update qy_site set proven=1"); self.g, self.db = self.q.google, self.q.db.execute

    def on(self, ref=KEY): self.g.connect("m", "owner", S, True, ref)
    def one(self, sql): return self.db(sql).fetchone()[0]

    def test_who_may_connect_and_what_the_account_must_be_able_to_read(self):
        for role, yes, ref, e in (("staff", True, KEY, PermissionError), ("owner", False, KEY, PermissionError), ("owner", True, "ya29.key", ValueError)):
            with self.assertRaises(e): self.g.connect("m", role, S, yes, ref)
        self.src.names = ["sc-domain:somebody-else.example"]
        with self.assertRaisesRegex(LookupError, "not_shared"): self.on()
        self.src.why = "busy"
        with self.assertRaisesRegex(LookupError, "again"): self.on()
        self.assertIsNone(self.q._site("m", S)["google_ref"]); self.g.source = None; self.assertEqual((self.g.state("m", S), self.g.step("m", T)), ("soon", ({}, [])))
        with self.assertRaisesRegex(LookupError, "no_door"): self.on()

    def test_the_accounts_name_for_the_website(self):
        for names, front, want in ((["https://www.a.example/", "sc-domain:a.example"], "https://a.example/", "sc-domain:a.example"), (["https://www.a.example/", "https://a.example/"], "https://www.a.example/", "https://www.a.example/"), (["http://a.example/"], "https://a.example/", "http://a.example/"), (["sc-domain:a.example.evil", "https://b.a.example/"], "https://a.example/", None)):
            self.assertEqual(fits(names, "a.example", front), want)

    def test_days_come_newest_first_each_once_until_the_history_is_in(self):
        self.on(); self.assertEqual(self.g.step("m", T), ({S: 10}, [])); self.assertEqual({d for d, _, _ in self.src.asked}, {day(n) for n in range(2, 12)})
        self.assertEqual(self.one("select count(*) from qy_place"), 30, "3 words on 10 days"); self.assertEqual(self.one("select sum(clicks) from qy_shown"), 300)
        n = 10
        while self.g.step("m", T)[0]: n += 10; self.assertLess(n, 1000)
        self.assertEqual((n, len(self.src.asked), len(set(self.src.asked))), (R["history_days"], 960, 960), "480 days, two questions a day, none asked twice")
        self.g.step("m", T + Q.DAY); self.assertEqual({d for d, _, _ in self.src.asked[960:]}, {day(1)}, "the next day only the new day")

    def test_a_day_is_whole_or_not_there_and_never_added_twice(self):
        self.on(); real = self.src.rows; self.src.rows = lambda *a: {"ok": False, "why": "busy"} if a[3] == "page" else real(*a)
        self.assertEqual(self.g.step("m", T), ({}, [])); self.assertEqual(self.one("select (select count(*) from qy_place)+(select count(*) from qy_shown)+(select count(*) from qy_gday)"), 0)
        self.src.rows = real; self.g.step("m", T); self.db("delete from qy_gday"); self.g.step("m", T); self.assertEqual(self.one("select sum(shows) from qy_place"), 3000)

    def test_a_search_that_could_name_a_person_is_not_kept_and_rows_stop_at_the_limit(self):
        self.on(); real = self.src.rows; bad = "ama@home.example"
        self.src.rows = lambda ref, n, d, by, start: {"ok": True, "rows": [(bad, "phone", 9, 9, 10), ("rye", "phone", 5, 1, 20)] if by == "word" else [(F + "rye", bad, 9, 9), (F + "rye", "rye", 5, 1), ("https://other.example/x", "rye", 5, 1)]}
        self.g.step("m", T); self.assertEqual({w for w, in self.db("select word from qy_place union select word from qy_shown")}, {"rye"}); self.assertEqual({p for p, in self.db("select page from qy_shown")}, {F + "rye"})
        self.db("delete from qy_gday"); self.src.rows = lambda ref, n, d, by, start: {"ok": True, "rows": [(f"bread {start + i}", "phone", 1, 0, 10) if by == "word" else (F, f"bread {start + i}", 1, 0) for i in range(R["page_rows"])]}
        self.g._day("m", S, KEY, "x", day(2)); self.assertEqual(self.one(f"select count(*) from qy_place where day='{day(2)}'"), R["rows_a_day"]); self.src.rows = real

    def test_a_refused_key_stops_keeps_the_figures_and_is_told_once(self):
        self.on(); self.g.step("m", T); self.src.why = "busy"; self.assertEqual(self.g.step("m", T + Q.DAY), ({}, [])); self.assertEqual(self.g.state("m", S), "on")
        self.src.why = "key"; self.assertEqual(self.g.step("m", T + Q.DAY), ({}, [S])); self.assertEqual(self.g.step("m", T + Q.DAY), ({}, []), "once"); self.assertEqual(self.g.state("m", S), "key")
        self.assertEqual(self.one("select count(*) from qy_place"), 30); gone = []; self.q.let_go = gone.append; self.src.why = None; self.on("secret://google/new"); self.assertEqual((gone, self.g.state("m", S)), ([KEY], "on"), "the old key is forgotten")

    def test_a_fall_is_worked_out_only_over_days_that_were_read(self):
        self.on()
        for _ in range(6): self.g.step("m", T)
        self.assertEqual(self.g.until("m", S, day(0)), day(1)); a, n = V.drops(self.q, "m", S, T, 5); self.assertEqual((n, a[0]["before"]["clicks"], a[0]["after"]["clicks"]), (0, 560, 560), "/bread is found for two words: 28 days of 20 on both sides: Google's two late days are not a fall")
        self.assertEqual(V.drops(self.q, "m", S, T + 5 * Q.DAY, 5)[1], 0, "nothing came for five days: still no fall"); self.assertEqual(V.drops(self.q, "m", S, T + 30 * Q.DAY, 5), ([], 0), "too long: nothing is said")
        self.g.step("m", T + 30 * Q.DAY); self.assertEqual(V.drops(self.q, "m", S, T + 30 * Q.DAY, 5), ([], 0), "10 of the 30 missed days are back: a gap is no fall")
        for _ in range(2): self.g.step("m", T + 30 * Q.DAY)
        self.assertEqual(V.drops(self.q, "m", S, T + 30 * Q.DAY, 5)[1], 0); self.assertEqual(self.g.until("m", S, day(-30)), day(-29))

    def test_what_a_label_brings_from_search(self):
        """Worked out by hand: rye bread brings 3 a day now and 2 before, bread kigali 1, cakes 50."""
        self.on(); K = self.q.keep
        for w in ("rye bread", "bread kigali", "cakes"): self.db("insert into qy_word values('m',?,?,?)", (S, w, T))
        self.db("delete from qy_place"); n = 240
        for i in range(1, n + 1):
            self.db("insert into qy_gday values('m',?,?)", (S, day(i)))
            for w, c in (("rye bread", 3 if i <= 28 else 2), ("bread kigali", 1), ("cakes", 50)): self.db("insert into qy_place values('m',?,?,'phone',?,10,100,?)", (S, w, day(i), c))
        self.db("update qy_google set last=?", (day(1),)); i = [0]
        def tag(w, l, on=True):
            i[0] += 1; r = K.apply("m", "Ama", "owner", "phone", [{"seq": i[0], "at": T, "kind": "tag", "data": {"site": S, "word": w, "tag": l, "on": on}}], T)[0]; self.assertEqual(r["state"], "accepted", r)
        today = day(0); self.assertEqual(K.label_visits("m", S, today), {}); tag("rye bread", "Loaves"); tag("bread kigali", "Loaves"); tag("cakes", "Sweet"); r = K.label_visits("m", S, today)
        self.assertEqual([(r[k]["now"], r[k]["before"]) for k in ("Loaves", "Sweet")], [(28 * 4, 28 * 3), (28 * 50, 28 * 50)])
        import calendar; months = r["Sweet"]["months"]; self.assertEqual(len(months), 6); self.assertEqual(months, [[m, 50 * calendar.monthrange(int(m[:4]), int(m[5:]))[1]] for m, _ in months]); self.assertLess(months[-1][0], today[:7], "the month under way is not a month yet")
        self.db("delete from qy_gday where day=?", (day(40),)); K.anew("m", S); r = K.label_visits("m", S, today); self.assertEqual((r["Loaves"]["now"], r["Loaves"]["before"]), (112, None), "a day that was not read: nothing is said, never less"); self.assertNotIn(day(40)[:7], [m for m, _ in r["Loaves"]["months"]])
        tag("bread kigali", "Loaves", False); self.assertEqual(K.label_visits("m", S, today)["Loaves"]["now"], 84, "always the words that carry the label now")

    def test_how_far_pages_get_and_the_page_wanted_for_a_word(self):
        """By hand: six pages read, /hid not allowed in search; /a shown and visited, /b shown only, /c, /d and / never (/d has most links). A stretch with a day that was not read says nothing about the last two steps."""
        self.on(); K, today, first = self.q.keep, day(0), day(27); self.db("delete from qy_shown"); at = lambda p: f"https://{S}{p}"
        for p, n in (("/", 1), ("/a", 9), ("/b", 2), ("/c", 3), ("/d", 7), ("/hid", 8)):
            self.db("insert or replace into qy_web values('m',?,?,?,?,1,'','','','','')", (S, at(p), p, n))
            if p != "/hid": self.db("insert or replace into qy_list values('m',?,?,'','','',1)", (at(p), S))
        for i in range(1, 57): self.db("insert or ignore into qy_gday values('m',?,?)", (S, day(i)))
        for p, w, n, c in (("/a", "rye", 600, 3), ("/b", "rye", 200, 0), ("/b", "bun", 900, 0)): self.db("insert into qy_shown values('m',?,?,?,?,?,?)", (S, at(p), w, day(5), n, c))
        self.db("insert or ignore into qy_place values('m',?,'bread','phone',?,10,1,1)", (S, day(56)))
        self.db("insert into qy_shown values('m',?,?,'oven',?,300,0)", (S, at("/"), day(5))); K.anew("m", S); self.assertEqual(self.q.desk.chances("m", S, today)["front"], ["oven"]); self.db("delete from qy_shown where word='oven'")
        self.db("insert into qy_shown values('m',?,?,'rye',?,5,1)", (S, at("/c"), day(50))); self.db("update qy_google set last=?", (day(1),)); K.anew("m", S); full = lambda: self.q.check.web("m", S, first)["way"]; see = lambda: {k: v for k, v in full().items() if k not in ("read", "unread", "blind")}; self.assertEqual((full()["read"], full()["unread"]), (None, None), "no server log, so nothing is said")
        self.db("insert into qy_robot_day values('m',?,?,'Googlebot','/','real',0,1)", (S, "2026-01-01")); [self.db("insert into qy_robot_page values('m',?,?,?,2)", (S, p, first)) for p in ("/a", "/c", "/hid")]; self.q.logs.pages = lambda *x: {"/a", "/c", "/hid"}; K.anew("m", S); self.assertEqual((full()["read"], full()["unread"]), (2, {"all": 3, "rows": [["/d", 7], ["/b", 2], ["/", 1]]}))
        self.assertEqual(see(), {"all": 6, "open": 5, "shown": 2, "came": 1, "never": {"all": 3, "rows": [["/d", 7], ["/c", 3], ["/", 1]]}})
        self.db("delete from qy_gday where day=?", (day(9),)); K.anew("m", S); x = see(); self.assertEqual((x["open"], x["shown"], x["came"], x["never"]), (5, None, None, None)); self.db("insert into qy_gday values('m',?,?)", (S, day(9)))
        n = [900]
        def aim(role="owner", **d): n[0] += 1; r = K.apply("m", "Ama", role, "phone", [{"seq": n[0], "at": T + n[0], "kind": "aim", "data": {"site": S, **d}}], T + n[0])[0]; return r["why"] or r["state"]
        self.assertEqual(aim(word="rye", page="/b"), "not_found", "only a followed word")
        for w in ("rye", "bun"): self.db("insert or ignore into qy_word values('m',?,?,?)", (S, w, T))
        self.assertEqual([aim(word="rye", page="b"), aim(word="rye", page=5), aim("viewer", word="rye", page="/b"), aim(word="rye", page="/b"), aim(word="bun", page="/b")], ["not_complete", "not_complete", "not_allowed", "accepted", "accepted"])
        self.assertEqual(self.q.desk.chances("m", S, today)["aim"], [{"word": "rye", "want": "/b", "path": "/a", "shows": 800}], "bun already leads where it should"); self.assertEqual(self.q.desk.chances("m", S, today)["front"], []); self.assertEqual(self.q.see.aims("m", S), {"bun": "/b", "rye": "/b"})
        self.assertEqual(aim(word="rye", page=""), "accepted"); self.assertEqual(self.q.desk.chances("m", S, today)["aim"], []); K.apply("m", "Ama", "owner", "phone", [{"seq": 990, "at": T + 990, "kind": "unfollow", "data": {"site": S, "word": "bun"}}], T + 990); self.assertEqual(self.q.see.aims("m", S), {})

    def test_what_each_page_brings_and_which_really_win_or_lose(self):
        """By hand, 28 days each: / 84 now, 84 before; /rye 56 and 28: 28 x 28 = 784 > 4 x 84; /tea 9 and 5: 16 < 56, chance; /cakes 0 and 28; /new 4 and 0: fewer than 5; /old only shown."""
        self.on(); K = self.q.keep; today = day(0); self.db("delete from qy_shown")
        for i in range(1, 57):
            self.db("insert into qy_gday values('m',?,?)", (S, day(i))); now = i <= 28; put = lambda p, w, n, c: self.db("insert into qy_shown values('m',?,?,?,?,?,?)", (S, f"https://{S}{p}", w, day(i), n, c)); put("/", "bread", 10, 2); put("/", "rolls", 5, 1); put("/rye", "rye", 9, 2 if now else 1)
            if i in (1, 2, 3, 4, 5, 6, 7, 8, 9) or 30 <= i <= 34: put("/tea", "tea", 2, 1)
            if not now: put("/cakes", "cake", 3, 1)
            if i <= 4: put("/new", "fair", 1, 1)
            if i == 7: put("/old", "x", 8, 0)
        self.db("insert or ignore into qy_place values('m',?,'bread','phone',?,10,1,1)", (S, day(56))); self.db("update qy_google set last=?", (day(1),)); K.anew("m", S); r = K.page_search("m", S, today)
        self.assertEqual(r, {"shown": 702, "up": {"all": 1, "rows": [["/rye", 56, 28, 252, 1, "rye"]]}, "down": {"all": 1, "rows": [["/cakes", 0, 28, 0, 0, ""]]}, "top": {"all": 4, "rows": [["/", 84, 84, 420, 2, "bread"], ["/rye", 56, 28, 252, 1, "rye"], ["/tea", 9, 5, 18, 1, "tea"], ["/new", 4, 0, 4, 1, "fair"]]}})
        self.db("delete from qy_gday where day=?", (day(40),)); K.anew("m", S); self.assertIsNone(K.page_search("m", S, today))

    def test_words_new_in_search_and_words_that_left_it(self):
        """By hand: a shown 1 a day in the last 28 days only (28, clicked 28); b twice in them (chance); c before only, 3 x 10 shown, clicked 0; d on both sides; e now, one day, 5 shown and never clicked."""
        self.on(); K = self.q.keep; self.db("delete from qy_place"); today = day(0)
        for i in range(1, 57):
            self.db("insert into qy_gday values('m',?,?)", (S, day(i))); put = lambda w, n, c: self.db("insert into qy_place values('m',?,?,'phone',?,10,?,?)", (S, w, day(i), n, c)); put("d", 5, 1)
            if i <= 28: put("a", 1, 1)
            if i in (3, 4): put("b", 1, 0)
            if i in (30, 40, 56): put("c", 10, 0)
            if i == 28: put("e", 5, 0)
        self.db("update qy_google set last=?", (day(1),)); want = {"new": {"all": 2, "rows": [["a", 28, 28], ["e", 5, 0]]}, "lost": {"all": 1, "rows": [["c", 30, 0]]}}
        self.assertEqual(K.arrivals("m", S, today), want); self.db("delete from qy_gday where day=?", (day(40),)); K.anew("m", S); self.assertIsNone(K.arrivals("m", S, today), "a day was not read: a word may only seem new"); self.assertIsNone(K.arrivals("other", S, today))

    def test_ending_it_takes_everything_that_came_through_it(self):
        self.on(); self.g.step("m", T); self.q.end_google("m", S, "owner")
        self.assertEqual([self.one(f"select count(*) from {t}") for t in ("qy_place", "qy_shown", "qy_google", "qy_gday")], [0] * 4); self.assertEqual(self.g.state("m", S), "off"); self.src.asked = []; self.assertEqual((self.g.step("m", T), self.src.asked), (({}, []), []))


class Console(unittest.TestCase):
    """What is asked of Google and how its answers are read, on made-up answers in the form its own page describes."""
    def test_the_questions_and_the_answers(self):
        asked, answers = [], []
        g = P.GoogleConsole(lambda *a: (asked.append(a), answers.pop(0))[1])
        answers += [(200, {"siteEntry": [{"siteUrl": "sc-domain:a.example", "permissionLevel": "siteOwner"}, {"siteUrl": "https://b.example/", "permissionLevel": "siteUnverifiedUser"}]}), (200, {"rows": [{"keys": ["2026-12-22"]}, {"keys": ["2026-12-23"]}]}), (200, {}),
                    (200, {"rows": [{"keys": ["rye bread", "MOBILE"], "clicks": 3.0, "impressions": 40.0, "ctr": 0.075, "position": 4.25}, {"keys": ["rye bread", "DESKTOP"], "clicks": 0, "impressions": 2, "position": 11.04}]}), (200, {"rows": [{"keys": ["https://a.example/rye", "rye bread"], "clicks": 3, "impressions": 42, "position": 4.5}]})]
        self.assertEqual(g.sites("r"), {"ok": True, "sites": ["sc-domain:a.example"]}); self.assertEqual(g.last("r", "sc-domain:a.example", "2026-12-26")["day"], "2026-12-23"); self.assertEqual(g.last("r", "x", "2026-12-26"), {"ok": True, "day": None})
        self.assertEqual(g.rows("r", "sc-domain:a.example", "2026-12-23", "word", 0)["rows"], [("rye bread", "phone", 40, 3, 43), ("rye bread", "computer", 2, 0, 110)], "4.25 is 43 tenths, 11.04 is 110")
        self.assertEqual(g.rows("r", "sc-domain:a.example", "2026-12-23", "page", 25000)["rows"], [("https://a.example/rye", "rye bread", 42, 3)])
        self.assertEqual(asked[-1][2], "https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aa.example/searchAnalytics/query"); self.assertEqual(asked[-1][3], {"startDate": "2026-12-23", "endDate": "2026-12-23", "dimensions": ["page", "query"], "type": "web", "dataState": "final", "rowLimit": 25000, "startRow": 25000})
        for answer, why in (((401, {}), "key"), ((400, {"error": "invalid_grant"}), "key"), ((403, {"error": {"errors": [{"reason": "quotaExceeded"}]}}), "busy"), ((403, {"error": {"message": "User does not have sufficient permission"}}), "access"), ((404, {}), "access"), ((429, {}), "busy"), ((500, "x"), "busy")):
            answers.append(answer); self.assertEqual(g.sites("r"), {"ok": False, "why": why}, answer)


if __name__ == "__main__":
    unittest.main()
