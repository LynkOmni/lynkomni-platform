"""What each plan of LynkQuery promises, against what the service counts and refuses. Expected figures are worked by hand."""
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_partners as P  # noqa: E402
from services.billing import APPROVED_PLANS  # noqa: E402
from services.query_screen import screen  # noqa: E402
from tests.test_query import platform  # noqa: E402
from tests.test_query_screen import F, S, web  # noqa: E402

T, TIERS = 1798156800, ("free", "plus", "pro", "max")
THREE = [f"https://other{i}.example/x" for i in range(3)]


class Plans(unittest.TestCase):
    def setUp(self):
        self.p = platform("free"); self.q = Q.QueryCloud(self.p, web); self.q.add_site("m", F); self.db = self.q.db.execute

    def plan(self, tier): self.p.billing.tier = lambda o, f: tier
    def shown(self): return screen(self.q, "m", "Ama", "owner", S, [("Ama", "owner")], None, T)["kept"]

    def test_the_register_holds_exactly_the_approved_limits(self):
        l = APPROVED_PLANS["lynkquery"]["limits"]
        for i, tier in enumerate(TIERS): self.assertEqual(Q.REG["plans"][tier], {"keywords": l["keywords_followed"][i], "reports": l["reports_per_month"][i], "pages": l["pages_checked_per_month"][i], "sites": l["websites"][i]})

    def test_a_research_report_is_a_page_plan_a_meaning_or_a_first_draft(self):
        self.q.write.writer = P.SandboxTextWriter(); d = self.q.desk
        for i in range(4): d.outline("m", "owner", S, f"word {i}", THREE, T)
        for i in range(3): d.outline("m", "owner", S, "jaguar", THREE, T, ("DE", "FR", "GB")[i])
        plan = {"word": "rye", "lang": "en", "parts": ["What it is"], "words_low": 50, "words_high": 80}
        for i in range(3): self.q.write.draft("m", "owner", S, plan, T)
        self.assertEqual(self.shown()["used"]["reports"], 10, "4 + 3 + 3: all that Free has")
        for f in (lambda: d.outline("m", "owner", S, "one more", THREE, T), lambda: self.q.write.draft("m", "owner", S, plan, T)):
            with self.assertRaisesRegex(ValueError, "plan_limit"): f()
        self.assertEqual(self.q.reported("m", T), 10, "what was refused costs nothing")
        with self.assertRaises(ValueError): d.outline("m", "owner", S, "x", THREE[:2], T + 40 * Q.DAY)
        self.assertEqual(self.q.reported("m", T + 40 * Q.DAY), 0, "a new month, and a mistake costs nothing"); self.plan("plus"); d.outline("m", "owner", S, "one more", THREE, T)

    def test_a_check_ends_when_the_months_pages_are_used_and_a_website_can_still_be_proven(self):
        self.db("insert into qy_used values('m','2026-12',497)"); self.q.check.start("m", "owner", S, T)
        for i in range(60): self.q.check.step(T + 30 * i)
        self.assertIsNone(self.q.check.running("m", S)); self.assertEqual(self.db("select pages from qy_used").fetchone()[0], 500); self.assertEqual(self.q.check.report("m", S)["last"]["pages"], 3)
        with self.assertRaisesRegex(ValueError, "plan_limit"): self.q.check.start("m", "owner", S, T + 4000)
        self.db("insert into qy_wait(owner, site, address, why, tries, due) values('m',?,?,'prove',0,0)", (S, F)); seen = [x["why"] for i in range(3) for x in self.q.step(T + 5000 + 60 * i)]
        self.assertEqual(seen, ["prove"]); self.assertEqual(self.db("select pages from qy_used").fetchone()[0], 500, "proving costs no page")

    def test_two_checks_at_once_share_the_months_pages_and_both_end(self):
        self.plan("plus"); self.q.add_site("m", "https://good-oven.example/"); self.db("insert into qy_used values('m','2026-12',49996)")
        for s in (S, "good-oven.example"): self.q.check.start("m", "owner", s, T)
        for i in range(60): self.q.check.step(T + 30 * i)
        self.assertEqual(self.db("select count(*) from qy_run where ended is null").fetchone()[0], 0); self.assertEqual(self.db("select pages from qy_used").fetchone()[0], 50000)

    def test_a_smaller_plan_deletes_nothing_and_reads_only_what_it_reaches(self):
        self.plan("pro"); [self.q.add_site("m", f"https://{x}.example/") for x in ("aaa", "zzz")]; one = lambda s, w, at: self.db("insert into qy_word values('m',?,?,?)", (s, w, at))
        for i in range(150): one(S, f"word {i:03}", T + i)
        one("aaa.example", "early", T - 5); self.assertEqual(len(self.q.keep.followed("m")), 151)
        self.plan("free"); self.assertEqual(self.q.within("m"), [S], "the website added first, not the first letter"); k = self.shown()
        self.assertEqual({x["id"]: x["over"] for x in k["sites"]}, {S: False, "aaa.example": True, "zzz.example": True}); self.assertEqual((len(k["words"][S]), k["words"][S][-1]), (99, "word 098"), "100 oldest words, one of them on a website that waits")
        with self.assertRaisesRegex(ValueError, "plan_limit"): self.q.check.start("m", "owner", "aaa.example", T)
        with self.assertRaisesRegex(ValueError, "plan_limit"): self.q.desk.outline("m", "owner", "aaa.example", "x", THREE, T)
        self.plan("pro"); self.assertEqual(self.q.within("m"), sorted([S, "aaa.example", "zzz.example"])); self.assertEqual(len(self.shown()["words"][S]), 150, "all is there again")

    def test_a_list_cut_short_by_the_plan_forgets_no_page(self):
        self.q.check.start("m", "owner", S, T)
        for i in range(60): self.q.check.step(T + 30 * i)
        n = self.db("select count(*) from qy_list").fetchone()[0]; self.assertGreaterEqual(n, 2); self.db("update qy_used set pages=499"); self.q.check.start("m", "owner", S, T + 5000)
        for i in range(60): self.q.check.step(T + 5000 + 30 * i)
        self.assertEqual(self.db("select count(*) from qy_list").fetchone()[0], n)


if __name__ == "__main__":
    unittest.main()
