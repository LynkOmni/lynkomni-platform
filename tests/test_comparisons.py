"""Comparisons with kinds of tools, LynkAssist's public quality page, and who reads each public page again (blueprint 71.9)."""
import datetime
import os
import sys
import unittest

from core import claims, page_reviews as P
from services import billing

SITE = P.load("catalog", "site.v1.json")
EN = P.load("web", "emulators", "website", "strings.en.json")


class Comparisons(unittest.TestCase):
    def test_every_kind_is_complete_honest_and_names_no_company(self):
        c, paths = SITE["comparisons"], P.load("catalog", "addresses.v1.json")["website_paths"]
        others = claims.leaders(claims.load("catalog", "claims.v1.json"))[0]
        for p in c["pages"]:
            self.assertIn(p["path"], paths)
            self.assertIn(p["path"], SITE["built"])
            self.assertEqual(set(p["values"]), set(c["columns"]))
            self.assertTrue(set(p["values"].values()) <= {"yes", "no", "some"})
            self.assertIn("yes", p["values"].values(), "the other way is good at something too")
            self.assertTrue(set(p["families"]) <= set(billing.FAMILIES))
            for k in ("", "_enough", "_helps"):
                self.assertFalse([o for o in others if claims.has(EN[f"ws_cq_{p['id']}{k}"], o)])
        self.assertEqual(set(c["lynkomni"]), set(c["columns"]))
        self.assertIn("no", c["lynkomni"].values(), "LynkOmni's own weak side is shown")

    def test_the_quality_page_reads_the_real_bars_and_claims_no_score(self):
        sys.path.insert(0, os.path.join(P.ROOT, "web", "emulators"))
        import build_data
        q, reg = build_data._assist_quality(), P.load("catalog", "assist-trust.v1.json")["quality"]
        self.assertEqual((q["samples"], q["solved"], q["wrong"]), tuple(reg["language_bar"][k] for k in ("min_samples", "solved_alone_min_bp", "wrong_max_bp")))
        self.assertEqual((q["runs"], q["accepted"]), (reg["new_skill"]["act_after"]["runs"], reg["new_skill"]["act_after"]["accepted_min_bp"]))
        self.assertEqual(reg["new_skill"]["starts"], "suggest")
        self.assertIn("no scores yet", EN["ws_aq_none"])


class Reviews(unittest.TestCase):
    def test_every_built_page_has_an_owner_and_a_day(self):
        for path, kind in P.pages().items():
            role, days = P.owner(kind)
            self.assertTrue(role and 30 <= days <= 365, path)

    def test_what_is_due(self):
        day, pages = datetime.date(2027, 1, 10), {"/pricing": "pricing", "/trust": "trust", "/": "home", "/faq": "help"}
        read = P.record({}, "/pricing", "pricing", "product_lead", datetime.date(2026, 10, 12), "aa", day)          # 90 days before: due today
        read = P.record(read, "/trust", "trust", "security_lead", datetime.date(2026, 10, 13), "bb", day)            # 89 days: not yet
        read = P.record(read, "/faq", "help", "support_lead", day, "cc", day)
        self.assertEqual(P.due(day, read, pages, {"/faq": "dd", "/trust": "bb"}), [("/", "website_editor", "never_read"), ("/faq", "support_lead", "words_changed"), ("/pricing", "product_lead", "time")])

    def test_only_the_owner_reads_and_never_ahead(self):
        day = datetime.date(2027, 1, 10)
        with self.assertRaises(ValueError):
            P.record({}, "/pricing", "pricing", "website_editor", day, "aa", day)
        with self.assertRaises(ValueError):
            P.record({}, "/pricing", "pricing", "product_lead", day + datetime.timedelta(1), "aa", day)

    def test_nothing_is_recorded_that_no_person_read(self):
        for path, r in P.load("catalog", "page-reviews.v1.json")["read"].items():
            self.assertIn(path, P.pages())
            self.assertLessEqual(datetime.date.fromisoformat(r["on"]), datetime.date.today())


if __name__ == "__main__":
    unittest.main()
