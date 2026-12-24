"""The claims check of LynkReach (blueprint 97.6): nothing on a public page claims something untrue, and the facts page says only
what the registers say."""
import copy
import json
import os
import re
import unittest

from core import claims
from services import billing

ROOT = claims.ROOT
REG = claims.load("catalog", "claims.v1.json")
EN = claims.load("web", "emulators", "website", "strings.en.json")


class Claims(unittest.TestCase):
    def test_every_public_claim_has_its_proof(self):
        self.assertEqual(claims.problems(), [])

    def test_an_unproven_promise_or_figure_is_caught(self):
        for text in ("LynkOmni is always first.", "Used by 4000 shops.", "The best till.", "Your data is perfectly secure."):
            self.assertIsNotNone(claims.needs_proof(REG, text), text)
        self.assertIsNone(claims.needs_proof(REG, "Sell at the counter with {name}."))
        less = copy.deepcopy(REG)
        del less["claims"]["web/emulators/website"]["ws_profile_trust"]
        self.assertTrue(any(p.startswith("ws_profile_trust: says") for p in claims.problems(less)))

    def test_words_that_are_never_used_are_caught(self):
        for text in ("An unhackable vote.", "100% secure.", "The most popular plan.", "End-to-end encryption.", "A tax invoice.", "Not available here.", "The plan most shops choose."):
            self.assertTrue(claims.check_text(REG, "x", text), text)
        self.assertTrue(claims.check_text(REG, "x", "Plans from $15 a month."), "a typed price")
        names = claims.leaders(REG)
        self.assertTrue(claims.check_text(REG, "x", f"Better than {names[0][0]}.", names))
        self.assertEqual(claims.check_text(REG, "x", "Continue with Google.", names), [])

    def test_a_proof_that_is_gone_is_caught(self):
        for change in ({"file": "tests/no_such_file.py", "marker": "x"}, {"file": "services/billing.py", "marker": "no such words here"}):
            reg = copy.deepcopy(REG)
            reg["proofs"]["free_start"]["where"] = [change]
            self.assertTrue(any(p.startswith("proof free_start") for p in claims.problems(reg)))

    def test_the_words_other_registers_forbid_are_forbidden_here_too(self):
        said = {w.lower() for g in REG["never_say"] for w in g["words"]}
        for w in claims.load("catalog", "blog.v1.json")["banned"] + claims.load("catalog", "growth.v1.json")["pages"]["banned_claims"]:
            self.assertTrue(w.lower() in said or w == "100%", w)     # a bare 100% is a figure, so it needs a proof instead

    def test_every_product_starts_free(self):
        for fam, row in billing.FAMILIES.items():
            self.assertEqual(row[3][0], 0, fam)

    def test_the_worked_examples_are_right(self):
        for key, base, want in (("ws_gl_margin_is", 100, 20), ("ws_gl_markup_is", 80, 25)):
            buy, sell, pct = map(int, re.findall(r"\d+", EN[key]))
            self.assertEqual((buy, sell, pct), (80, 100, want))
            self.assertEqual((sell - buy) * 100, pct * base)

    def test_the_company_facts_agree_everywhere(self):
        c = claims.load("catalog", "site.v1.json")["company"]
        for v in (c["made_by"], str(c["founded"]), c["founder"], c["city"]):
            self.assertIn(v, EN["ws_ab_made"])
            self.assertIn(v, EN["ws_nr_boiler"])
        folder = os.path.join(ROOT, "web", "emulators", "website", "i18n")
        for f in os.listdir(folder):
            with open(os.path.join(folder, f), encoding="utf-8") as h:
                t = json.load(h)["texts"]["ws_ab_made"]
            self.assertIn("CruxOmni Group", t, f)
            self.assertIn("Marvin Nforlem", t, f)


if __name__ == "__main__":
    unittest.main()
