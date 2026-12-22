"""Nothing left out (owner hard rule; deep scan of 22 December 2026): an automation whose build section is locked is built. It names
its code in implemented_by, that file exists and holds the name it gives, and it is never still "planned". A section cannot lock
while one of its automations has no code (core/build_sections.py status; the lock is set in web/showcase/showcase.v1.json)."""
import json, os, re, unittest
from core import build_sections as bs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUTOS = json.load(open(os.path.join(ROOT, "catalog", "automations.v1.json"), encoding="utf-8"))["automations"]
LOCKED = {str(s) for s in bs.ORDER if bs.status(s) == "locked"}


class AutomationsOfLockedSectionsAreBuilt(unittest.TestCase):
    def test_no_automation_of_a_locked_section_is_unbuilt_or_planned(self):
        bad = [a["id"] for a in AUTOS if str(a["build_section"]) in LOCKED and (not a.get("implemented_by") or a["implemented_by"].startswith("planned"))]
        self.assertEqual(bad, [], "automations of a locked section with no code named")

    def test_the_code_an_automation_names_exists(self):
        bad = []
        for a in AUTOS:
            ib = a.get("implemented_by") or ""
            if not ib or ib.startswith(("planned", "built")): continue
            path = ib.split(" ")[0].split(":")[0]
            full = os.path.join(ROOT, path)
            if not os.path.exists(full): bad.append((a["id"], path)); continue
            m = re.match(r"\S+ ([A-Za-z_][A-Za-z_0-9]*)", ib)
            if m and path.endswith((".py", ".ts")) and m.group(1) not in open(full, encoding="utf-8").read(): bad.append((a["id"], m.group(1)))
        self.assertEqual(bad, [])

    def test_every_automation_names_a_real_build_section(self):
        order = {str(s) for s in bs.ORDER}
        self.assertEqual([a["id"] for a in AUTOS if str(a["build_section"]) not in order], [])


class NothingPlannedInALockedSection(unittest.TestCase):
    """The same rule for the other registers that park work in a build section: what is still planned names a section that is open."""
    def _load(self, name): return json.load(open(os.path.join(ROOT, "catalog", name), encoding="utf-8"))
    def _rows(self, d, key):
        rows = d[key]
        return rows if isinstance(rows, list) else [dict(v, id=k) for k, v in rows.items()]

    def test_planned_emulators_name_an_open_section(self):
        bad = [e["id"] for e in self._rows(self._load("emulators.v1.json"), "emulators")
               if (e.get("status") == "planned" or e.get("planned")) and str(e.get("build_section") or e.get("planned")) in LOCKED]
        self.assertEqual(bad, [])

    def test_planned_connection_events_name_an_open_section(self):
        bad = [l.get("id") for l in self._rows(self._load("connections.v1.json"), "links") if l.get("planned_events") and str(l.get("build_section")) in LOCKED]
        self.assertEqual(bad, [])

    def test_planned_tracking_kinds_name_an_open_section(self):
        bad = [k.get("id") for k in self._rows(self._load("tracking.v1.json"), "kinds")
               if (k.get("status") == "planned" or k.get("planned")) and str(k.get("build_section") or k.get("planned")) in LOCKED]
        self.assertEqual(bad, [])


if __name__ == "__main__":
    unittest.main()
