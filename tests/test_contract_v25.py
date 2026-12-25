"""Contract version 25 (master blueprint sections 90, 91, 94 and 95, 2026-12-24): patrols, loans, calls for help, jobs, voyages, the hangar,
gates, files in conversations and hardware. Nothing older changes; no event carries a position, a plate, a name, a code or anyone's words."""
import json, pathlib, subprocess, sys, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from contract.tools import build_v25 as B
from contract.upcast import CURRENT, upcast


def load(name, folder="contract"): return json.loads((ROOT / folder / name).read_text())
V24, V25 = load("event-payloads.v24.json"), load("event-payloads.v25.json")
REG24, REG25 = load("command-policy-register.v24.json"), load("command-policy-register.v25.json")
PERSONAL = {"name", "contact", "phone", "email", "plate", "tag", "code", "lat", "lon", "position", "location", "place", "port", "address", "text", "words", "note", "pin", "driver", "borrower", "who"}


def without(e, *keys): return {k: v for k, v in e.items() if k not in keys}


class ContractV25(unittest.TestCase):
    def test_built_from_v24_and_current(self):
        r = subprocess.run([sys.executable, str(ROOT / "contract" / "tools" / "build_v25.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertGreaterEqual(CURRENT, 25)

    def test_nothing_older_changes_but_three_lists_grow(self):
        self.assertEqual(set(V25["events"]) - set(V24["events"]), set(B.EVENTS))
        for name, e in V24["events"].items():
            now, was = json.loads(json.dumps(V25["events"][name])), json.loads(json.dumps(e))
            for field, more in (("emulator", B.EMULATORS), ("kind", B.TRACKING_KINDS if name == "TrackingStepMarked" else []), ("card", B.CARDS if name == "ConversationCardSent" else [])):
                old = was["payload"].get("properties", {}).get(field)
                if more and isinstance(old, dict) and "enum" in old:
                    self.assertEqual(now["payload"]["properties"][field]["enum"], old["enum"] + more, name); now["payload"]["properties"][field] = old
            self.assertEqual(without(now, "schema_version"), without(was, "schema_version"), name)

    def test_no_new_event_can_say_who_where_or_what_was_written(self):
        for n in B.EVENTS:
            e = V25["events"][n]; self.assertFalse(e["payload"]["additionalProperties"], n)
            for f in e["payload"]["properties"]: self.assertFalse(PERSONAL & set(f.split("_")), f"{n}.{f}")

    def test_the_frozen_lists_are_the_registers(self):
        kinds = load("tracking.v1.json", "catalog")["kinds"]; self.assertEqual(sorted(k["id"] for k in kinds if k.get("contract_since") == 25), sorted(B.TRACKING_KINDS))
        p, m, g = load("protection.v1.json", "catalog"), load("motion.v1.json", "catalog"), load("gate.v1.json", "catalog")
        self.assertEqual((B.POST_PROBLEMS, B.SOS_SOURCES, B.SOS_WAYS), (p["gate"]["problems"], p["sos"]["sources"], p["sos"]["ways"]))
        self.assertEqual((["waiting"] + B.JOB_STATES, B.CHECK_ITEMS), (m["jobs"]["states"], m["checks"]["items"]))
        self.assertEqual((B.PASS_KINDS, B.OPENED, B.GATE_FLAGS, B.URGENT), (g["pass_kinds"], g["opened"], g["flags"], g["emergency"]["kinds"]))
        a = load("attachments.v1.json", "catalog")
        self.assertEqual(({n for n, e in B.EVENTS.items() if e["blueprint"].startswith("94") and "device" in e["origins"]}, {n for n, e in B.EVENTS.items() if e["blueprint"].startswith("94") and e["origins"] == ["server"]}),
                         (set(a["events"]["device"]), set(a["events"]["cloud"])))

    def test_opening_a_gate_from_afar_is_never_queued_and_never_by_the_api(self):
        self.assertEqual([c["name"] for c in REG25["commands"]][:len(REG24["commands"])], [c["name"] for c in REG24["commands"]])
        c = next(c for c in REG25["commands"] if "GateOpenedRemotely" in c["emits"])
        self.assertEqual((c["name"], c["class"], c["offline"]["allowed"]), ("RequestGateOpen", "C", False)); self.assertNotIn("api", c["channels"])
        self.assertNotIn("came_in", V25["events"]["GateOpenedRemotely"]["payload"]["properties"])

    def test_a_call_for_help_and_an_emergency_opening_always_work_without_a_network(self):
        for n in ("HelpCalled", "EmergencyOpenUsed"):
            c = next(c for c in REG25["commands"] if n in c["emits"]); self.assertEqual((c["offline"]["allowed"], c["cloud_may_reject"]), (True, False), n)

    def test_a_version_24_event_reads_as_version_25_unchanged(self):
        up = upcast({"schema_version": 24, "type": "SaleRecorded", "payload": {"sale_id": "x"}})
        self.assertEqual((up["schema_version"], up["payload"]), (CURRENT, {"sale_id": "x"}))


if __name__ == "__main__":
    unittest.main()
