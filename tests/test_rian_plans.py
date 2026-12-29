"""LynkRian Zap on LynkOmni's own plans: the price list answers, in every finished language, and nothing else is taken for a plan question."""
import os, subprocess, sys, unittest

from core import rian_plans as P, rian_zap as Z
from services import billing
from tools import rian_plans_vectors as V, rian_zap_vectors as ZV

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class RianPlans(unittest.TestCase):
    def test_files_are_current(self):
        self.assertEqual(0, subprocess.run([sys.executable, "tools/rian_plans_vectors.py", "--check"], cwd=ROOT).returncode)

    def test_every_way_of_asking_in_every_language_never_the_wrong_product(self):
        for lang in V.langs():
            w, usual, right, n = V.words(lang), Z.common(Z.index(ZV.pack(lang))), 0, 0
            for fam, q, key in V.asked(lang):
                r = P.find(q, w, usual)
                n += 1
                if r is not None:
                    self.assertEqual(fam, r["family"], (lang, q))
                    self.assertEqual("gives" if key is None else "has", r["kind"], (lang, q))
                right += r is not None and (key is None or key in r["keys"])
            self.assertGreaterEqual(100 * right, 95 * n, lang)

    def test_other_questions_go_to_the_chat(self):
        w, usual = V.words("en"), Z.common(Z.index(ZV.pack("en")))
        for q in ("Write a post about LynkPOS barcodes", "Is LynkPOS better than LynkInv?", "My LynkPOS printer is broken", "Tell me a joke about LynkPOS Max", "How do I cancel LynkPOS Pro?", "who sees my LynkCRM customers",
                  "LynkPOS receipts are not printing", "What do I get with Pro?", "Where is LynkPOS?", "does lynkbooking have reminders"):
            self.assertIsNone(P.find(q, w, usual), q)

    def test_what_a_plan_adds_is_what_billing_says(self):
        for fam in billing.FEATURES:
            if fam not in billing.FAMILIES:
                continue
            list_ = P.features(fam)
            for i in range(len(list_)):
                for k in P.added(list_, i):
                    self.assertTrue(any(k == x for d in list_[:i + 1] for x, _ in d), (fam, i, k))


if __name__ == "__main__":
    unittest.main()
