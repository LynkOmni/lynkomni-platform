"""Contract version 29 (master blueprint sections 85, 89 and 124, 2026-12-26): a business's own help desk, three more kinds of camera alarm,
LynkGate's control room and the trackers of a purchase from a provider and of a request about video. Nothing older changes; three lists grow."""
import json, pathlib, subprocess, sys, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from contract.tools import build_v29 as B
from contract.upcast import CURRENT, upcast
from merchant.cloud import SIGNALS
from services.platform import Platform
from tests.test_contract_v26 import PERSONAL, ids_marked, load

V28, V29 = load("event-payloads.v28.json"), load("event-payloads.v29.json")
M1 = "11111111-1111-7111-8111-111111111111"


class ContractV29(unittest.TestCase):
    def test_built_from_v28_and_current(self):
        r = subprocess.run([sys.executable, str(ROOT / "contract" / "tools" / "build_v29.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertGreaterEqual(CURRENT, 29)
        self.assertEqual(load("command-policy-register.v29.json")["commands"], load("command-policy-register.v28.json")["commands"])

    def test_nothing_older_changes_but_three_lists_that_grow(self):
        self.assertEqual(set(V29["events"]) - set(V28["events"]), set(B.EVENTS))
        for name, e in V28["events"].items():
            now, was = json.loads(json.dumps(V29["events"][name])), json.loads(json.dumps(e))
            for field, more in (("emulator", B.EMULATORS), ("kind", {"TrackingStepMarked": B.TRACKING_KINDS, "CameraAlarmRaised": B.ALARMS}.get(name, []))):
                old = was["payload"].get("properties", {}).get(field)
                if more and isinstance(old, dict) and "enum" in old:
                    self.assertEqual(now["payload"]["properties"][field]["enum"], old["enum"] + more, name); now["payload"]["properties"][field] = old
            now.pop("schema_version"); was.pop("schema_version"); self.assertEqual(now, was, name)

    def test_only_the_cloud_writes_it_and_it_says_nobody(self):
        for n in B.EVENTS:
            e = V29["events"][n]; self.assertEqual(e["origins"], ["server"], n); self.assertFalse(e["payload"]["additionalProperties"], n); self.assertNotIn(n, SIGNALS)
            self.assertFalse(PERSONAL & {w for f in e["payload"]["properties"] for w in f.split("_")}, n)

    def test_the_frozen_lists_are_the_registers(self):
        c = load("cctv.v1.json", "catalog"); self.assertEqual({k for k, n in c["alarm_kinds_since"].items() if n == 29}, set(B.ALARMS)); self.assertLessEqual(set(B.ALARMS), set(c["alarm_kinds"]))
        self.assertEqual(set(ids_marked(load("emulators.v1.json", "catalog"), 29)), set(B.EMULATORS)); self.assertLessEqual(set(ids_marked(load("tracking.v1.json", "catalog"), 29)), set(B.TRACKING_KINDS))

    def test_each_event_is_checked(self):
        p = Platform(); p.cloud.write(M1, "OwnTicketMoved", {"ticket": "LOCASE-1234-5678-9012", "step": "opened"})
        for bad in ({"ticket": "Ama's printer", "step": "opened"}, {"ticket": "LOCASE-1234-5678-9012", "step": "angry"}, {"ticket": "LOCASE-1234-5678-9012"}, {"ticket": "LOCASE-1234-5678-9012", "step": "rated", "stars": 5}):
            with self.assertRaises(ValueError): p.cloud.write(M1, "OwnTicketMoved", bad)

    def test_an_older_event_still_reads(self):
        old = {"schema_version": 28, "type": "TravelTicketed", "payload": {"booking_id": M1}}
        self.assertEqual((upcast(old)["schema_version"], upcast(old)["payload"]), (CURRENT, old["payload"]))


if __name__ == "__main__":
    unittest.main()
