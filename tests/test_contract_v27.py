"""Contract version 27 (master blueprint sections 124, 125, 64 and 80, 2026-12-25): why a conversation went where it went, a booking that
moved, shared chats and agreements, the product card and LynkSchool's staff phone. Nothing older changes; the lists only grow."""
import json, pathlib, subprocess, sys, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from contract.tools import build_v27 as B
from contract.upcast import CURRENT, upcast
from merchant.cloud import SIGNALS
from services.platform import Platform
from tests.test_contract_v26 import PERSONAL, ids_marked, load

V26, V27 = load("event-payloads.v26.json"), load("event-payloads.v27.json")
M1 = "11111111-1111-7111-8111-111111111111"
CONV = "22222222-2222-7222-8222-222222222222"


class ContractV27(unittest.TestCase):
    def test_built_from_v26_and_current(self):
        r = subprocess.run([sys.executable, str(ROOT / "contract" / "tools" / "build_v27.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertGreaterEqual(CURRENT, 27)
        was, now = load("command-policy-register.v26.json")["commands"], load("command-policy-register.v27.json")["commands"]
        self.assertEqual(now[:len(was)], was); self.assertEqual({c["emits"][0] for c in now[len(was):]}, {n for n, e in B.EVENTS.items() if "device" in e["origins"]})

    def test_nothing_older_changes_but_lists_that_grow_and_optional_fields(self):
        self.assertEqual(set(V27["events"]) - set(V26["events"]), set(B.EVENTS))
        for name, e in V26["events"].items():
            now, was = V27["events"][name]["payload"], e["payload"]
            self.assertEqual(now.get("required"), was.get("required"), name)
            for f, rule in was.get("properties", {}).items():
                if isinstance(rule, dict) and "enum" in rule: self.assertEqual(now["properties"][f]["enum"][:len(rule["enum"])], rule["enum"], f"{name}.{f}")
                else: self.assertEqual(now["properties"][f], rule, f"{name}.{f}")
            new = set(now.get("properties", {})) - set(was.get("properties", {}))
            self.assertEqual(new, {"ConversationRouted": {"shift_end"}, "ConversationHandedOver": {"shift_end", "reason"}}.get(name, set()), name)

    def test_only_the_school_s_phone_writes_from_a_device_and_none_says_who(self):
        for n in B.EVENTS:
            e = V27["events"][n]; self.assertEqual("device" in e["origins"], n in ("RegisterMarked", "LearnerLeftEarly", "VisitorArrived", "VisitorLeft", "RollCallStarted", "RollCallTicked", "RollCallEnded",
                                                                                   "BusTripStarted", "BusBoarded", "BusLeft", "BusTripEnded", "MealServed"), n); self.assertFalse(e["payload"]["additionalProperties"], n); self.assertNotIn(n, SIGNALS)
            self.assertFalse(PERSONAL & {w for f in e["payload"]["properties"] for w in f.split("_")}, n)

    def test_the_frozen_lists_are_the_registers(self):
        s, w, c = load("support.v1.json", "catalog"), load("chat-world.v1.json", "catalog"), load("chat.v1.json", "catalog")
        desks = {d["id"] for d in s["desks"]} if isinstance(s["desks"], list) else set(s["desks"])
        self.assertLessEqual(desks, set(V27["events"]["ConversationHandedOver"]["payload"]["properties"]["desk"]["enum"]))
        self.assertEqual(V27["events"]["RegisterMarked"]["payload"]["properties"]["mark"]["enum"], load("school.v1.json", "catalog")["record"]["attendance"]["marks"])
        self.assertEqual(B.HANDED[:len(s["desk_team"]["pass_reasons"])], s["desk_team"]["pass_reasons"]); self.assertEqual(B.SHARED_ABOUT, w["shared"]["about"])
        self.assertEqual(sorted(ids_marked(load("emulators.v1.json", "catalog"), 27)), sorted(B.EMULATORS))
        self.assertLessEqual(set(ids_marked(load("tracking.v1.json", "catalog"), 27)), set(B.TRACKING_KINDS))
        self.assertEqual([k for k, x in c["cards"]["kinds"].items() if x.get("contract_since") == 27], B.CARDS)

    def test_each_event_is_checked(self):
        p = Platform()
        p.cloud.write(M1, "BookingRescheduled", {"booking_id": CONV, "starts_at": "2026-12-25T10:00:00Z", "by": "customer"})
        p.cloud.write(M1, "SharedChatOpened", {"chat": "ab" * 8, "about": "trip"}); p.cloud.write(M1, "SharedChatEnded", {"chat": "ab" * 8, "why": "matter_ended"})
        p.cloud.write(M1, "ChatAgreementMade", {"conversation_id": CONV, "agreement": "cd" * 8, "terms_sha256": "e" * 64, "amount": 120000, "currency": "RWF"})
        p.cloud.write(M1, "ConversationHandedOver", {"conversation_id": CONV, "from": "helper", "to": "helper", "desk": "billing", "reason": "shift_end", "shift_end": True})
        for name, bad in (("BookingRescheduled", {"booking_id": CONV, "starts_at": "2026-12-25T10:00:00Z", "by": "customer", "guest": "Ama"}), ("SharedChatOpened", {"chat": "ab" * 8, "about": "friends"}),
                          ("ChatAgreementMade", {"conversation_id": CONV, "agreement": "cd" * 8, "terms": "two chairs"})):
            with self.assertRaises(ValueError): p.cloud.write(M1, name, bad)

    def test_an_older_event_still_reads(self):
        old = {"schema_version": 26, "type": "ConversationHandedOver", "payload": {"conversation_id": CONV, "from": "staff", "to": "desk"}}
        self.assertEqual((upcast(old)["schema_version"], upcast(old)["payload"]), (CURRENT, old["payload"]))


if __name__ == "__main__":
    unittest.main()
