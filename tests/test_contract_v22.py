"""Contract version 22 (PROFILE AND BRAND UPDATE, master blueprint section 106): a business's pictures and brand colours. Nothing older
changes; no event carries a picture, a description's words or a name."""
import json, pathlib, subprocess, sys, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from contract.upcast import CURRENT, upcast


def load(name): return json.loads((ROOT / "contract" / name).read_text())
V21, V22 = load("event-payloads.v21.json"), load("event-payloads.v22.json")
REG21, REG22 = load("command-policy-register.v21.json"), load("command-policy-register.v22.json")
NEW = {"PictureAdded", "PictureChecked", "PictureRemoved", "PicturesReordered", "PictureDescribed", "BrandColoursSet", "BrandLookReset"}
PERSONAL = ("name", "contact", "phone", "email", "photo", "bytes", "data", "content", "text", "words", "position", "location")


class ContractV22(unittest.TestCase):
    def test_built_from_v21_and_current(self):
        r = subprocess.run([sys.executable, str(ROOT / "contract" / "tools" / "build_v22.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertGreaterEqual(CURRENT, 22)

    def test_nothing_older_changes(self):
        self.assertEqual(set(V22["events"]) - set(V21["events"]), NEW)
        for name, e in V21["events"].items():
            self.assertEqual({k: v for k, v in V22["events"][name].items() if k != "schema_version"}, {k: v for k, v in e.items() if k != "schema_version"}, name)

    def test_the_new_events_carry_nothing_personal(self):
        for n in NEW:
            for field in V22["events"][n]["payload"]["properties"]:
                self.assertFalse(any(p in field for p in PERSONAL), f"{n}.{field}")
        self.assertEqual(V22["events"]["PictureChecked"]["origins"], ["server"], "only the scan decides what shows")
        self.assertEqual(V22["events"]["PicturesReordered"]["payload"]["properties"]["order"]["maxItems"], 10)

    def test_commands_only_grow(self):
        self.assertEqual(REG22["commands"][: len(REG21["commands"])], REG21["commands"])
        added = {c["name"] for c in REG22["commands"][len(REG21["commands"]):]}
        self.assertEqual(added, {f"Record{n}" for n in NEW - {"PictureChecked"}})

    def test_a_version_21_event_reads_as_version_22_unchanged(self):
        ev = {"schema_version": 21, "type": "SaleRecorded", "payload": {"sale_id": "x"}}
        up = upcast(dict(ev))
        self.assertEqual((up["schema_version"], up["payload"]), (CURRENT, ev["payload"]))


if __name__ == "__main__":
    unittest.main()
