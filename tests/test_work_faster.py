"""Ways to work faster in every service (owner, 2026-12-02; catalog/work-faster.v1.json). Every service is listed; a way is
claimed built only where its code exists; a way left out of a service needs a written reason; every service that already works
for real (tests/test_real_use.py WORKING) has at least adding several at once, paste and sending finished results."""
import json, os, unittest

from services import billing
from tests.test_real_use import WORKING

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = json.load(open(os.path.join(ROOT, "catalog", "work-faster.v1.json"), encoding="utf-8"))
WAYS = {w["id"] for w in REG["ways"]}


class WorkFaster(unittest.TestCase):
    def test_every_service_is_listed(self):
        self.assertEqual(set(REG["services"]), set(billing.SERVICES), "every service (products and engines) is in the register")

    def test_every_way_says_what_it_is_and_which_part_does_it(self):
        for w in REG["ways"]:
            self.assertTrue(w["what"] and w["part"], w["id"])

    def test_claims_are_true_in_the_code(self):
        for svc, row in REG["services"].items():
            for c in row.get("built", []):
                with self.subTest(service=svc, way=c["way"]):
                    self.assertIn(c["way"], WAYS)
                    text = open(os.path.join(ROOT, c["file"]), encoding="utf-8").read()
                    self.assertIn(c["marker"], text, f"{svc}: {c['way']} is claimed in {c['file']} but its code is not there")

    def test_left_out_only_with_a_reason_and_the_rest_has_a_when(self):
        for svc, row in REG["services"].items():
            if "bundle" in row:
                self.assertTrue(row["bundle"]); continue
            for way, why in row.get("not_applicable", {}).items():
                self.assertIn(way, WAYS); self.assertGreater(len(why), 20, f"{svc} {way}: say why")
            built = {c["way"] for c in row.get("built", [])}
            if WAYS - built - set(row.get("not_applicable", {})):
                self.assertTrue(row.get("rest_with"), f"{svc}: say when the remaining ways arrive")

    def test_working_services_have_the_basics(self):
        for svc in WORKING:
            built = {c["way"] for c in REG["services"][svc].get("built", [])}
            self.assertTrue({"several_at_once", "paste", "send_and_export"} <= built, svc)

    def test_it_is_a_rule_for_every_service(self):
        uni = json.load(open(os.path.join(ROOT, "catalog", "universal.v1.json"), encoding="utf-8"))
        self.assertIn("work_faster", [e["id"] for e in uni["everywhere"]])


if __name__ == "__main__":
    unittest.main()
