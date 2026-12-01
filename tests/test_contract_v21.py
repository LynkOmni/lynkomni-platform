"""Contract version 21 (DRIVER UPDATE part C, master blueprint section 95): every event a device may write may say how it came in (D59), and
the events of typing by hand, files, photos and paper forms and device memory (D18 to D22). Nothing older changes."""
import json, pathlib, subprocess, sys, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from contract.upcast import CURRENT, upcast
from core import drivers as D


def load(name): return json.loads((ROOT / "contract" / name).read_text())
V20, V21 = load("event-payloads.v20.json"), load("event-payloads.v21.json")
REG20, REG21 = load("command-policy-register.v20.json"), load("command-policy-register.v21.json")
NEW = {"HardwareEntryTyped", "HardwareEntryChecked", "HardwareIntakeSent", "HardwareIntakeChecked", "HardwareIntakeJoined", "HardwareMemoryRead"}
PERSONAL = ("name", "contact", "phone", "email", "photo", "value", "content", "filename", "file_name", "text")


class ContractV21(unittest.TestCase):
    def test_built_from_v20_and_current(self):
        r = subprocess.run([sys.executable, str(ROOT / "contract" / "tools" / "build_v21.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertGreaterEqual(CURRENT, 21)

    def test_every_device_event_may_say_how_it_came_in(self):
        self.assertEqual(set(V21["events"]) - set(V20["events"]), NEW)
        for name, e in V20["events"].items():
            b = V21["events"][name]
            self.assertEqual(b["origins"], e["origins"], name)
            props = b["payload"]["properties"]
            if "device" in e["origins"]:
                self.assertEqual(props["came_in"]["enum"], D.REGISTER["came_in"], name)
                self.assertNotIn("came_in", b["payload"].get("required", []), name)    # optional: older events never get one
                rest = {k: v for k, v in props.items() if k not in ("came_in", "intake_id")}
                self.assertEqual(rest, e["payload"]["properties"], name)
            else:
                self.assertEqual(b["payload"], e["payload"], name)

    def test_the_new_events_carry_nothing_personal(self):
        for n in NEW:
            for field in V21["events"][n]["payload"]["properties"]:
                self.assertFalse(any(p in field for p in PERSONAL), f"{n}.{field}")
        self.assertEqual(V21["events"]["HardwareIntakeChecked"]["origins"], ["server"])
        self.assertEqual(V21["events"]["HardwareIntakeJoined"]["origins"], ["server"])
        self.assertEqual(V21["events"]["HardwareMemoryRead"]["origins"], ["server"])

    def test_commands_only_grow(self):
        self.assertEqual(REG21["commands"][: len(REG20["commands"])], REG20["commands"])
        added = {c["name"] for c in REG21["commands"][len(REG20["commands"]):]}
        self.assertEqual(added, {"RecordHardwareEntryTyped", "RecordHardwareEntryChecked", "RecordHardwareIntakeSent"})

    def test_a_version_20_event_reads_as_version_21_unchanged(self):
        ev = {"schema_version": 20, "type": "SaleRecorded", "payload": {"sale_id": "x"}}
        up = upcast(dict(ev))
        self.assertEqual((up["schema_version"], up["payload"]), (CURRENT, ev["payload"]))
        self.assertNotIn("came_in", up["payload"])


if __name__ == "__main__":
    unittest.main()
