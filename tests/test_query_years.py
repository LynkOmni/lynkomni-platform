"""Three years of one business with a made-up clock: nothing grows without end, nothing a person set up is lost, and a page that disappears is noticed."""
import datetime as dt
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q  # noqa: E402
from services.query_partners import SandboxSearchFigures  # noqa: E402
from tests.test_query import platform  # noqa: E402
from tests.test_query_join import Joined, S as BAKERY  # noqa: E402
from tests.test_query_screen import F, S, web  # noqa: E402

T = 1798156800
day = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).date().isoformat()


class Years(Joined):
    def test_after_three_years_the_tables_hold_what_the_rule_says(self):
        self.begin(); q = self.j.q; q.db.execute("update qy_site set proven=1"); q.google.source = SandboxSearchFigures(BAKERY); self.j.google("ama", self.m, BAKERY, True, "secret://g"); key = q.switch_on(self.m, BAKERY, "owner", T)
        self.page("ama", "follow", {"words": ["rye bread"]}); self.page("ama", "mark", {"day": day(T), "text": "New oven"}); rows = lambda: {t: q.db.execute(f"select count(*) from {t}").fetchone()[0] for t in q.leave.tables()}
        size, n = {}, 0
        for w in range(157):
            t = T + w * 7 * Q.DAY; n += 1; q.count(key, f"https://{BAKERY}", "M", json.dumps({"page": "/", "kind_of_source": "search", "kind_of_device": "phone", "first": True}).encode(), t)
            for h in range(5): self.p.flow.tick("hourly", [self.m], now=t + h * 3600)
            for k in ("daily", "weekly"): self.p.flow.tick(k, [self.m], now=t + 20000)
            for i in range(6): q.check.step(t + 21000 + 60 * i)
            size[w] = rows()
        end = T + 156 * 7 * Q.DAY; more = {t: (size[130][t], x) for t, x in size[156].items() if x > size[130][t] + 3}; self.assertEqual(more, {}, "the last half year added nothing that did not also go")
        self.assertGreaterEqual(q.db.execute("select min(day) from qy_visit").fetchone()[0], day(end - 26 * 31 * Q.DAY)); self.assertGreater(q.db.execute("select count(*) from qy_visit").fetchone()[0], 100, "25 months of weeks are there")
        self.assertGreaterEqual(q.db.execute("select min(day) from qy_place").fetchone()[0], day(end - 775 * Q.DAY)); self.assertEqual(q.google.step(self.m, end + 21600)[0], {}, "what was deleted is not fetched again")
        x = self.page("ama", now=end + 30000)["screen"]; self.assertEqual(x["kept"]["words"][BAKERY], ["rye bread"]); self.assertEqual([m["text"] for m in x["kept"]["marks"]], ["New oven"], "a person's own note stays")


class Gone(unittest.TestCase):
    def setUp(self):
        self.shut = set(); self.q = Q.QueryCloud(platform("pro"), lambda a: {**web(a), "status": 404, "body": b""} if a in self.shut else web(a)); self.q.add_site("m", F); self.db = lambda x: self.q.db.execute(x).fetchall()

    def check(self, t):
        self.q.check.start("m", "owner", S, t)
        for i in range(80): self.q.check.step(t + 30 * i)
        self.assertIsNone(self.q.check.running("m", S))

    def test_a_page_nobody_links_to_any_more_is_still_looked_at(self):
        self.check(T); self.q.db.execute("insert into qy_page values('m',?,?,?,?)", (S, F + "forgotten", T, '{"status": 200}')); self.check(T + 7 * Q.DAY)
        self.assertEqual(json.loads(self.db(f"select answer from qy_page where address='{F}forgotten'")[0][0])["status"], 404, "known from before, gone now: not in the page list any more"); self.assertNotIn("forgotten", self.q.see.page_list("m", S))
        n = self.db("select pages from qy_used"); self.check(T + 14 * Q.DAY); self.assertEqual(self.db(f"select seen_at from qy_page where address='{F}forgotten'")[0][0] < T + 8 * Q.DAY, True, "a page that is gone is not asked for each week"); self.assertTrue(n)
        self.q.tidy_all(T + 100 * Q.DAY); self.assertTrue(self.db(f"select 1 from qy_page where address='{F}forgotten'")); self.q.tidy_all(T + 190 * Q.DAY); self.assertFalse(self.db(f"select 1 from qy_page where address='{F}forgotten'"))

    def test_the_clean_up_runs_once_a_day_for_everybody_and_keeps_what_waits(self):
        q = self.q; i = q.draft("m", "redirects", {"website": S}, T); q.db.execute("insert into qy_draft(owner, kind, about, made, state) values('m','x','{}',?,'refused')", (T,)); q.db.executemany("insert into qy_change values('m','d',?,'accepted',null)", [(k,) for k in range(1, 10_051)]); q.db.execute("insert into qy_change values('m','other',1,'accepted',null)")
        end = T + 27 * 31 * Q.DAY; q.tidy_all(end); self.assertEqual(self.db("select id from qy_draft"), [(i,)], "a draft nobody decided waits on"); self.assertEqual(self.db("select device, min(seq), max(seq) from qy_change group by device order by device"), [("d", 51, 10050), ("other", 1, 1)])
        q.db.execute("insert into qy_log(owner, at, who, what, about) values('m',?,'Ama','x','')", (T,)); q.tidy_all(end + 60); self.assertEqual(len(self.db("select 1 from qy_log")), 1, "not twice a day"); q.tidy_all(end + Q.DAY); self.assertEqual(self.db("select 1 from qy_log"), [])


if __name__ == "__main__":
    unittest.main()
