"""Owner hard rule (2026-12-16): every LynkOmni service surpasses the global leader in its field,
proved by 20 difficult real-life tasks Johnny completes (catalog/leaders.v1.json)."""
import json
import unittest
from pathlib import Path

from services import billing

ROOT = Path(__file__).resolve().parents[1]
REG = json.loads((ROOT / "catalog/leaders.v1.json").read_text(encoding="utf-8"))
NAMES = json.loads((ROOT / "catalog/names.v1.json").read_text(encoding="utf-8"))["names"]
REQ = json.loads((ROOT / "catalog/requirements.v1.json").read_text(encoding="utf-8"))
TASKS = {t["id"]: t for t in REQ["tasks"]}


class Leaders(unittest.TestCase):
    def test_every_service_is_listed_once(self):
        ids = [e["id"] for e in REG["entries"]]
        self.assertEqual(len(ids), len(set(ids)))
        want = set(billing.SERVICES) | {n["id"] for n in NAMES if n.get("kind") == "service"}
        self.assertEqual(set(ids), want, "a new product, engine or platform service joins catalog/leaders.v1.json in the same change")

    def test_standalone_first(self):
        self.assertTrue(REG["must_cover"][0].startswith("standalone"))
        self.assertIn("standalone", REG["rule"])

    def test_twenty_tasks_each(self):
        for e in REG["entries"]:
            self.assertEqual(e["tasks_target"], 20, e["id"])

    def test_must_cover(self):
        text = " ".join(REG["must_cover"])
        for word in ("standalone", "connections", "automations", "internal", "external", "online", "offline", "API"):
            self.assertIn(word, text)

    def test_states_follow_the_evidence(self):
        for e in REG["entries"]:
            self.assertIn(e["status"], REG["statuses"], e["id"])
            for t in e["johnny_tasks"]:
                self.assertIn(t, TASKS, e["id"])
            if e["status"] != "to_find":
                self.assertTrue(e["leader"] and e["sources"], f"{e['id']}: a leader is recorded only with its sources")
            if e["status"] == "passed":
                passed = [t for t in e["johnny_tasks"] if TASKS[t].get("status") == "passed" and TASKS[t].get("report")]
                self.assertGreaterEqual(len(passed), 20, f"{e['id']} passes only when 20 tasks have passed with reports")
                self.assertTrue(all(g.get("built") for g in e["gaps"]), f"{e['id']}: every gap is built first")

    def test_rule_everywhere(self):
        uni = json.loads((ROOT / "catalog/universal.v1.json").read_text(encoding="utf-8"))
        self.assertIn("beat_the_leader", {r["id"] for r in uni["everywhere"]})


if __name__ == "__main__":
    unittest.main()
