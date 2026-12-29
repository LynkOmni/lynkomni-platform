"""Everything left to build belongs to one build session (owner, 24 December 2026: "everything is channelled to a session ... and
nothing is left out"; catalog/lanes.v1.json). LynkStation was approved and had no leader, no tasks and no session, and no test saw it."""
import json
import re
import unittest
from pathlib import Path

from core import build_sections as B
from core import lanes

ROOT = Path(__file__).resolve().parents[1]


def load(name):
    return json.loads((ROOT / "catalog" / name).read_text(encoding="utf-8"))


class Lanes(unittest.TestCase):
    def test_nothing_is_left_without_a_session(self):
        lost = [w for w in lanes.open_work() if w[3] not in lanes.SESSIONS]
        self.assertEqual(lost, [], "give each piece a session in catalog/lanes.v1.json")

    def test_every_open_section_has_a_lead(self):
        self.assertEqual([str(n) for n in B.ORDER if B.status(n) != "locked" and str(n) not in lanes.SECTIONS], [])
        self.assertEqual(sorted(set(lanes.SECTIONS) - {str(n) for n in B.ORDER}), [], "a section that does not exist")

    def test_every_service_has_one_owner(self):
        self.assertEqual(set(lanes.SERVICES), {e["id"] for e in load("leaders.v1.json")["entries"]},
                         "a new service gets its session in the change that adds it")

    def test_every_session_named_exists(self):
        named = set(lanes.SERVICES.values()) | set(lanes.REG["across"].values()) | {w["session"] for w in lanes.WAITING}
        named |= {x for k in ("services", "tables", "features") for x in lanes.OWN[k].values()}
        for s in lanes.SECTIONS.values():
            named |= {s["lead"], *s.get("services", {}).values(), *s.get("tables", {}).values()}
        self.assertEqual(named - set(lanes.SESSIONS), set())
        tables = {t["id"] for t in B.TABLES}
        for n, s in lanes.SECTIONS.items():
            self.assertEqual(set(s.get("tables", {})) - tables, set(), f"section {n} names a build table that does not exist")
            self.assertEqual(set(s.get("services", {})) - set(lanes.SERVICES), set(), n)

    def test_a_session_of_its_own_comes_before_the_section(self):
        for n in ("7", "8", "9", "14"):
            self.assertEqual([lanes.session_for(n, x) for x in ("lynkbooking", "lynksupport", "lynkchat")], ["BOOK", "SUP", "CHAT"], n)
            self.assertEqual([lanes.session_for_table(n, t) for t in ("64.11", "64.12")], ["BOOK", "BOOK"], n)
        self.assertEqual({x: lanes.SERVICES[x] for x in lanes.OWN["services"]}, lanes.OWN["services"])

    def test_an_approved_service_is_registered_or_waiting(self):
        """A service named in a build table is in the names register, or listed under waiting with its session, tasks and leader."""
        names = {n["name"] for n in load("names.v1.json")["names"]}
        waiting = {w["name"] for w in lanes.WAITING}
        not_a_service = {"LynkOmni", "LynkReach", "LynkGPS", "LynkOps", "LynkSuite"}      # the platform, a staff tool and retired names
        found = set(re.findall(r"\bLynk[A-Z]\w*", (ROOT / "catalog/build-tables.v1.json").read_text(encoding="utf-8")))
        self.assertEqual(found - names - waiting - not_a_service, set(), "an approved service that nobody was given")
        self.assertEqual(waiting & names, set(), "registered now: take it out of waiting")
        for w in lanes.WAITING:
            self.assertIn(w["section"], lanes.SECTIONS)
            self.assertTrue(w["tasks"] and w["leader_recorded_in"] and w["waits_for"], w["name"])


if __name__ == "__main__":
    unittest.main()
