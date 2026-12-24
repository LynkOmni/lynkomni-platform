"""Customer data under purpose limits (catalog/customer-data.v1.json; enterprise step 11, task CRM-07B; CDP-001, CDP-002, PRV-001)."""
import importlib.util
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_s = importlib.util.spec_from_file_location("customer_data_register", os.path.join(ROOT, "tools", "customer_data_register.py"))
tool = importlib.util.module_from_spec(_s)
_s.loader.exec_module(tool)


def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return f.read()


class CustomerData(unittest.TestCase):
    def setUp(self):
        self.r = json.loads(read("catalog", "customer-data.v1.json"))

    def test_register_and_its_copy_agree(self):
        self.assertEqual(tool.problems(self.r), [])
        self.assertEqual(tool.main(["--check"]), 0)

    def test_the_checker_refuses_loose_rules(self):
        for change in (lambda r: r["purposes"]["offers"].update(basis="contract"), lambda r: r["match"]["evidence"].update(email=90), lambda r: r["requests"].update(second_person=[]),
                       lambda r: r["decide"].append("staff"), lambda r: r["audience"]["moves"]["draft"].append("approved"), lambda r: r.update(undo_days=5)):
            r = json.loads(json.dumps(self.r))
            change(r)
            self.assertTrue(tool.problems(r))

    def test_the_engine_brings_in_no_service_as_running_code(self):
        src = read("ts", "src", "cdplive.ts")
        self.assertEqual(re.findall(r'^import \{[^}]*\} from "([^"]+)"', src, re.M), ["./customerdata.generated.js"])

    def test_no_country_is_written_in_the_engine_or_the_register(self):
        self.assertEqual(re.findall(r'"[A-Z]{2}"', read("ts", "src", "cdplive.ts") + json.dumps(self.r)), [])


if __name__ == "__main__":
    unittest.main()
