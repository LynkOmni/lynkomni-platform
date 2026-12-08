"""Enterprise requirements and Johnny's tasks (owner, 2026-12-02; catalog/requirements.v1.json).

LynkAcc and LynkCRM are the enterprise hubs; their parts branch to LynkInv, LynkProj, LynkHR, LynkStock and the other related
products. Every requirement of both specifications has a home product, the products that must offer it on their own (one engine,
many doors), a build step and at least one Johnny task that proves it. Nothing is accepted until its task has passed with a report;
a requirement marked partial names the code that exists."""
import json, os, unittest

from services import billing

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = json.load(open(os.path.join(ROOT, "catalog", "requirements.v1.json"), encoding="utf-8"))
REQS = {r["id"]: r for r in REG["requirements"]}
TASKS = {t["id"]: t for t in REG["tasks"]}
STEPS = {s["n"] for s in REG["steps"]}
HOMES = set(billing.SERVICES) | set(REG["shared_homes"])
SECTIONS = {"erp": {"4", "5", "6", "7.1", "7.2", "7.3", "7.4", "7.5", "7.6", "7.7", "7.8", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26", "27", "29", "30"},
            "crm": {"6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26", "30"}}
RAISED = {"lynkinv", "lynkstock", "lynkhr", "lynkproject", "lynkgrow", "lynkchat", "lynksurvey", "lynkfiles", "lynkstat", "lynkassist", "lynkflow"}


class Requirements(unittest.TestCase):
    def test_ids_are_unique(self):
        self.assertEqual(len(REQS), len(REG["requirements"]))
        self.assertEqual(len(TASKS), len(REG["tasks"]))

    def test_every_requirement_has_a_home_doors_and_a_step(self):
        for r in REG["requirements"]:
            with self.subTest(r=r["id"]):
                self.assertIn(r["home"], HOMES)
                self.assertTrue(set(r["doors"]) <= HOMES)
                self.assertNotIn(r["home"], r["doors"], "the home product is not also a door")
                self.assertIn(r["step"], STEPS)
                self.assertIn(r["status"], REG["statuses"])
                self.assertGreater(len(r["text"]), 20)

    def test_every_section_of_both_specs_is_covered(self):
        for spec, secs in SECTIONS.items():
            have = {r["section"] for r in REG["requirements"] if r["spec"] == spec}
            self.assertEqual(secs - have, set(), f"{spec}: sections with no requirement")

    def test_every_requirement_is_proved_by_a_johnny_task(self):
        proved = {p for t in REG["tasks"] for p in t["proves"]}
        self.assertEqual(set(REQS) - proved, set(), "every aspect is built and tested with a real task")

    def test_tasks_are_complete(self):
        for t in REG["tasks"]:
            with self.subTest(t=t["id"]):
                self.assertTrue(set(t["proves"]) <= set(REQS))
                self.assertTrue(set(t["products"]) <= HOMES)
                self.assertIn(t["step"], STEPS)
                self.assertTrue(t["does"] and t["passes"])
                self.assertIn(t["status"], ("due", "passed", "failed"))
                if t["status"] != "due":
                    self.assertTrue(t["report"], "a run is written up like tests 001 to 005")

    def test_every_requirement_is_proved_in_its_own_step_or_earlier(self):
        # a step can only close if the tasks that prove its requirements run in that step, never in a later one
        for r in REG["requirements"]:
            with self.subTest(r=r["id"]):
                steps = [t["step"] for t in REG["tasks"] if r["id"] in t["proves"]]
                self.assertLessEqual(min(steps), r["step"], f"{r['id']} (step {r['step']}) is proved only in a later step")

    def test_steps_close_in_order(self):
        # owner, 2026-12-03: nothing in a later step passes while an earlier step still has a task due or failed
        open_steps = {t["step"] for t in REG["tasks"] if t["status"] != "passed"}
        first_open = min(open_steps) if open_steps else max(STEPS) + 1
        for t in REG["tasks"]:
            with self.subTest(t=t["id"]):
                if t["status"] == "passed":
                    self.assertLessEqual(t["step"], first_open, f"{t['id']} passed in step {t['step']} while step {first_open} is still open")
        for r in REG["requirements"]:
            with self.subTest(r=r["id"]):
                if r["status"] == "accepted":
                    self.assertLessEqual(r["step"], first_open, f"{r['id']} accepted in step {r['step']} while step {first_open} is still open")

    def test_a_closed_step_has_nothing_left(self):
        # a step counts as closed only when every task of it passed and every requirement of it is accepted or not applicable
        for n in STEPS:
            tasks = [t for t in REG["tasks"] if t["step"] == n]
            if tasks and all(t["status"] == "passed" for t in tasks):
                left = [r["id"] for r in REG["requirements"] if r["step"] == n and r["status"] not in ("accepted", "not_applicable")]
                self.assertEqual(left, [], f"step {n}: every task passed but these are not accepted")

    def test_partial_names_its_code_and_accepted_needs_a_passed_task(self):
        for r in REG["requirements"]:
            with self.subTest(r=r["id"]):
                if r["status"] == "partial":
                    text = open(os.path.join(ROOT, r["evidence"]["file"]), encoding="utf-8").read()
                    self.assertIn(r["evidence"]["marker"], text)
                if r["status"] == "accepted":
                    self.assertTrue(any(r["id"] in t["proves"] and t["status"] == "passed" for t in REG["tasks"]))

    def test_every_raised_product_has_its_own_standalone_task(self):
        for p in RAISED:
            with self.subTest(product=p):
                self.assertTrue(any(t["products"] == [p] or (t["products"][0] == p) for t in REG["tasks"]),
                                f"{p} is raised to enterprise level, so a task proves it on its own")

    def test_both_hubs_serve_each_other(self):
        self.assertTrue(any(r["home"] == "lynkcrm" and "lynkacc" in r["doors"] for r in REG["requirements"]))
        self.assertTrue(any(r["home"] == "lynkacc" and "lynkcrm" in r["doors"] for r in REG["requirements"]))

    def test_it_is_a_rule_for_every_service(self):
        uni = json.load(open(os.path.join(ROOT, "catalog", "universal.v1.json"), encoding="utf-8"))
        self.assertIn("enterprise_requirements", [e["id"] for e in uni["everywhere"]])


if __name__ == "__main__":
    unittest.main()
