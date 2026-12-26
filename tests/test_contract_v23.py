"""Contract version 23 (LOCATION UPDATE, master blueprint section 91, build section 7B): the events of the 7B links and the rest of the
7B emulator ids. Nothing older changes; no event carries a position, a plate, a name or anyone's words; a safe stop is never queued."""
import json, pathlib, subprocess, sys, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from contract.upcast import CURRENT, upcast


def load(name): return json.loads((ROOT / "contract" / name).read_text())
V22, V23 = load("event-payloads.v22.json"), load("event-payloads.v23.json")
REG22, REG23 = load("command-policy-register.v22.json"), load("command-policy-register.v23.json")
NEW = {"UnitAdded", "TripStarted", "TripEnded", "ExpenseClaimDrafted", "FieldTaskDone", "RouteDeviated", "ManOverboard", "AnchorDragged", "FlightPlanFiled",
       "FlightOverdue", "TamperDetected", "TheftModeOn", "ImmobiliseRequested", "ImmobiliseAnswered"}
CLOUD_ONLY = {"FlightOverdue", "ImmobiliseAnswered"}
PERSONAL = ("name", "contact", "phone", "email", "plate", "registration", "lat", "lon", "position", "location", "place", "address", "text", "words", "note", "pin")
EMULATORS = ["motion.map", "motion.tracker_phone", "motion.dispatch_desk", "motion.bridge", "motion.crew_phone", "motion.shore_office", "motion.cockpit",
             "motion.flight_ops", "motion.drone_pilot", "motion.hangar", "sentry.control_room"]


def without(e, *keys): return {k: v for k, v in e.items() if k not in keys}


class ContractV23(unittest.TestCase):
    def test_built_from_v22_and_current(self):
        r = subprocess.run([sys.executable, str(ROOT / "contract" / "tools" / "build_v23.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertGreaterEqual(CURRENT, 23)

    def test_nothing_older_changes_but_the_emulator_ids_grow(self):
        self.assertEqual(set(V23["events"]) - set(V22["events"]), NEW)
        for name, e in V22["events"].items():
            now, was = json.loads(json.dumps(V23["events"][name])), json.loads(json.dumps(e))
            ids = now["payload"].get("properties", {}).get("emulator", {}).get("enum")
            if ids:
                old = was["payload"]["properties"]["emulator"]["enum"]
                self.assertEqual(ids, old + EMULATORS, name)
                now["payload"]["properties"]["emulator"]["enum"] = old
            self.assertEqual(without(now, "schema_version"), without(was, "schema_version"), name)

    def test_the_new_events_carry_no_position_plate_name_or_words(self):
        for n in NEW:
            for field in V23["events"][n]["payload"]["properties"]:
                self.assertFalse(any(p in field.split("_") for p in PERSONAL), f"{n}.{field}")
            self.assertFalse(V23["events"][n]["payload"]["additionalProperties"], n)
        self.assertEqual(V23["events"]["ImmobiliseRequested"]["payload"]["properties"]["reason_sha256"], {"$ref": "#/$defs/sha256"})
        self.assertEqual(set(V23["events"]["ManOverboard"]["payload"]["properties"]), {"incident_id", "vessel_id", "spot_marked", "side", "came_in", "intake_id"})

    def test_the_cloud_alone_writes_an_overdue_flight_and_what_became_of_a_safe_stop(self):
        for n in NEW:
            self.assertEqual(V23["events"][n]["origins"] == ["server"], n in CLOUD_ONLY, n)
        self.assertEqual(V23["events"]["ImmobiliseAnswered"]["payload"]["properties"]["result"]["enum"], ["sent", "confirmed", "failed", "dropped"])

    def test_a_safe_stop_is_never_queued_offline(self):
        stop = [c for c in REG23["commands"] if "ImmobiliseRequested" in c["emits"]]
        self.assertEqual([(c["name"], c["class"], c["offline"]["allowed"]) for c in stop], [("RequestSafeStop", "C", False)])
        self.assertIn("offline_not_possible", stop[0]["local_rejections"])
        self.assertNotIn("came_in", V23["events"]["ImmobiliseRequested"]["payload"]["properties"], "never typed in, sent as a file or on paper")
        self.assertNotIn("api", stop[0]["channels"])

    def test_commands_only_grow(self):
        self.assertEqual(REG23["commands"][: len(REG22["commands"])], REG22["commands"])
        added = {c["name"] for c in REG23["commands"][len(REG22["commands"]):]}
        self.assertEqual(added, {f"Record{n}" for n in NEW - CLOUD_ONLY - {"ImmobiliseRequested"}} | {"RequestSafeStop"})

    def test_the_emulator_ids_are_the_registers_7b_emulators(self):
        reg = json.loads((ROOT / "catalog" / "emulators.v1.json").read_text())["emulators"]
        self.assertEqual([e["id"] for e in reg if e.get("contract_since") == 23], EMULATORS)
        self.assertTrue(all(e["build_section"] == "7B" for e in reg if e.get("contract_since") == 23))

    def test_every_7b_link_has_its_events_in_the_contract(self):
        links = json.loads((ROOT / "catalog" / "connections.v1.json").read_text())
        found = []

        def walk(o):
            if isinstance(o, dict):
                # LynkMap's links (MAP, 24 December 2026) joined after this version; their events wait for the next contract version.
                if o.get("build_section") == "7B" and "planned_events" in o and not o.get("id", "").endswith("-map"):
                    found.append(o)
                for v in o.values():
                    walk(v)
            elif isinstance(o, list):
                for v in o:
                    walk(v)
        walk(links)
        self.assertEqual(len(found), 13)                  # the ten first ones, attend-sentry (who is asked if they are safe), sentry-chat (the alert card) and vote-sentry (people sent out to work)
        for l in found:
            self.assertEqual(l["planned_events"], [], l["id"])
            for e in l["events"]:
                self.assertIn(e, V23["events"], f"{l['id']}: {e}")

    def test_a_version_22_event_reads_as_version_23_unchanged(self):
        ev = {"schema_version": 22, "type": "SaleRecorded", "payload": {"sale_id": "x"}}
        up = upcast(dict(ev))
        self.assertEqual((up["schema_version"], up["payload"]), (CURRENT, ev["payload"]))


if __name__ == "__main__":
    unittest.main()
