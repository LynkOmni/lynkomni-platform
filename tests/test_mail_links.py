"""Every service of LynkOmni works with the mail, or says why not (catalog/mail-links.v1.json; owner, 29 December 2026)."""
import json, os, re, unittest
from core import connections as C
from services import billing

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = json.load(open(os.path.join(ROOT, "catalog", "mail-links.v1.json"), encoding="utf-8"))


class MailLinks(unittest.TestCase):
    def test_every_service_is_in_the_list(self):
        self.assertEqual(sorted(set(billing.SERVICES) | set(C.PLATFORM) - {"mail"}), sorted(REG["services"]))
        for k, s in REG["services"].items():
            self.assertEqual(len({"ways", "none"} & set(s)), 1, k)
            self.assertTrue(s.get("ways") or len(s.get("none", "")) > 20, k)
            self.assertEqual(sorted(set(s.get("ways", [])) - set(REG["ways"])), [], k)

    def test_a_way_that_is_built_names_its_code_and_its_test(self):
        for k, w in REG["ways"].items():
            self.assertIn(w["state"], ("built", "due"), k)
            self.assertTrue(any(k in s.get("ways", []) for s in REG["services"].values()), f"{k} is used by no service")
            for f in (w["code"], w["test"]) if w["state"] == "built" else ():
                self.assertTrue(os.path.exists(os.path.join(ROOT, f)), f"{k}: {f}")

    def test_no_name_that_is_not_public_yet(self):
        self.assertIsNone(re.search(r"lynk" + r"e?mail|crux", json.dumps(REG), re.I))


if __name__ == "__main__":
    unittest.main()
