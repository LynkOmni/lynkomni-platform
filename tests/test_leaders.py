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

    # More than twenty only where the owner asked for more (25 December 2026); LynkChat: 50, and 20 for its second step, people to people.
    MORE_TASKS = {"lynksupport": 48, "lynkcctv": 40, "lynkchat": 70, "lynkbooking": 510}

    def test_twenty_tasks_each(self):
        for e in REG["entries"]:
            self.assertEqual(e["tasks_target"], self.MORE_TASKS.get(e["id"], 20), e["id"])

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
                self.assertGreaterEqual(len(passed), e["tasks_target"], f"{e['id']} passes only when all its tasks have passed with reports")
                self.assertTrue(all(g.get("built") for g in e["gaps"]), f"{e['id']}: every gap is built first")

    def test_rule_everywhere(self):
        uni = json.loads((ROOT / "catalog/universal.v1.json").read_text(encoding="utf-8"))
        self.assertIn("beat_the_leader", {r["id"] for r in uni["everywhere"]})


class NothingLeftOut(unittest.TestCase):
    """Owner, 18 December 2026 ("Ensure nothing gets left out"): every comparison and every feature still to build has a firm,
    open place in the build order, and nothing can be locked or closed while one of them is still waiting there."""

    @classmethod
    def setUpClass(cls):
        from core import build_sections as B
        cls.order = [str(x) for x in B.ORDER]
        cls.locked = {str(sec["n"]) for sec in B.SECTIONS if sec.get("status") == "locked"}
        steps = {}
        for t in REQ["tasks"]:
            steps.setdefault(f"step {t['step']}", []).append(t.get("status") == "passed")
        cls.open_steps = {k for k, v in steps.items() if not all(v)}
        cls.all_steps = set(steps)

    def test_every_entry_has_a_real_home(self):
        bad = [e["id"] for e in REG["entries"] if str(e.get("home_section")) not in self.order]
        self.assertEqual(bad, [], "every entry names a build section of the one build order as its home")

    def test_no_locked_section_leaves_a_comparison_undone(self):
        bad = [e["id"] for e in REG["entries"] if e["status"] == "to_find" and str(e.get("home_section")) in self.locked]
        self.assertEqual(bad, [], "a section cannot be locked while a service whose home it is has no leader recorded")

    def test_every_gap_still_to_build_has_an_open_place(self):
        bad = []
        for e in REG["entries"]:
            for g in e.get("gaps", []):
                if g.get("built"):
                    continue
                b = str(g.get("build_in") or "")
                if b in self.order:
                    if b in self.locked:
                        bad.append(f"{e['id']}.{g['id']}: section {b} is locked")
                elif b in self.all_steps:
                    if b not in self.open_steps:
                        bad.append(f"{e['id']}.{g['id']}: {b} is closed")
                else:
                    bad.append(f"{e['id']}.{g['id']}: no build section or open enterprise step ({b or 'none'})")
        self.assertEqual(bad, [], "a feature still to build names an open build section or an open enterprise step; a section "
                                 "or step cannot close while a feature it was promised is still waiting")

    def test_every_service_s_twenty_tasks_have_an_open_place(self):
        """The 20 real-life enterprise tasks Johnny must pass for each service are run in its home section, or where tasks_in
        says when the home is already locked; that place cannot lock or close while the service has fewer than 20 passed."""
        bad = []
        for e in REG["entries"]:
            passed = [t for t in e["johnny_tasks"] if TASKS[t].get("status") == "passed" and TASKS[t].get("report")]
            if len(passed) >= e["tasks_target"]:
                continue
            place = str(e.get("tasks_in") or e.get("home_section"))
            if place in self.order:
                if place in self.locked:
                    bad.append(f"{e['id']}: {len(passed)} of {e['tasks_target']} tasks, but section {place} is locked (set tasks_in)")
            elif place in self.all_steps:
                if place not in self.open_steps:
                    bad.append(f"{e['id']}: {len(passed)} of {e['tasks_target']} tasks, but {place} is closed")
            else:
                bad.append(f"{e['id']}: its remaining tasks have no build section or open step ({place})")
        self.assertEqual(bad, [], "every service's remaining Johnny tasks have an open place that cannot close before they pass")


if __name__ == "__main__":
    unittest.main()

