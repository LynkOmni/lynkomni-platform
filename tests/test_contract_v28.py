"""Contract version 28 (master blueprint sections 64, 65, 89 and 125, 2026-12-25): LynkBooking's travel, stays and trips, LynkCCTV, more of
LynkExchange and LynkChat. Nothing older changes; two lists grow."""
import json, pathlib, subprocess, sys, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from contract.tools import build_v28 as B
from contract.upcast import CURRENT, upcast
from merchant.cloud import SIGNALS
from services.platform import Platform
from tests.test_contract_v26 import PERSONAL, ids_marked, load

V27, V28 = load("event-payloads.v27.json"), load("event-payloads.v28.json")
M1, REF = "11111111-1111-7111-8111-111111111111", "22222222-2222-7222-8222-222222222222"
DEVICE = {"TripLuggageMoved", "CameraAdded", "CameraHealthChanged", "CameraAlarmRaised", "CameraAlarmStepped", "CameraAlarmClosed", "CameraSiteModeSet",
          "VideoPiecePacked", "RecorderSoftwareChanged"}


class ContractV28(unittest.TestCase):
    def test_built_from_v27_and_current(self):
        r = subprocess.run([sys.executable, str(ROOT / "contract" / "tools" / "build_v28.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertGreaterEqual(CURRENT, 28)
        was, now = load("command-policy-register.v27.json")["commands"], load("command-policy-register.v28.json")["commands"]
        self.assertEqual(now[:len(was)], was); self.assertEqual({c["emits"][0] for c in now[len(was):]}, DEVICE)

    def test_nothing_older_changes_but_two_lists_that_grow(self):
        self.assertEqual(set(V28["events"]) - set(V27["events"]), set(B.EVENTS)); self.assertEqual(len(B.EVENTS), 49)
        for name, e in V27["events"].items():
            now, was = json.loads(json.dumps(V28["events"][name])), json.loads(json.dumps(e))
            for field, more in (("emulator", B.EMULATORS), ("kind", B.TRACKING_KINDS if name == "TrackingStepMarked" else [])):
                old = was["payload"].get("properties", {}).get(field)
                if more and isinstance(old, dict) and "enum" in old:
                    self.assertEqual(now["payload"]["properties"][field]["enum"], old["enum"] + more, name); now["payload"]["properties"][field] = old
            now.pop("schema_version"); was.pop("schema_version"); self.assertEqual(now, was, name)

    def test_who_may_write_them_and_none_says_who_or_where(self):
        for n in B.EVENTS:
            e = V28["events"][n]; self.assertEqual("device" in e["origins"], n in DEVICE, n); self.assertFalse(e["payload"]["additionalProperties"], n); self.assertNotIn(n, SIGNALS)
            self.assertFalse(PERSONAL & {w for f in e["payload"]["properties"] for w in f.split("_")}, n)

    def test_the_frozen_lists_are_the_registers(self):
        c, x, w = load("cctv.v1.json", "catalog"), load("exchange.v1.json", "catalog"), load("chat-world.v1.json", "catalog")
        self.assertEqual((B.CAMERA_STATES, B.ALARMS, sorted(B.LEVELS), B.OUTCOMES, B.MODES), (c["health"]["states"], [k for k in c["alarm_kinds"] if c.get("alarm_kinds_since", {}).get(k, 28) <= 28], sorted(c["levels"]), c["alarm"]["outcomes"], c["modes"]))
        self.assertEqual((B.REQUESTS, B.REQUEST_STATES), (c["requests"]["kinds"], c["requests"]["states"])); self.assertEqual(set(B.CAMERA_PLACES), set(c["places"]) - {"never"})
        self.assertEqual((B.FLAGS, B.LINK_PLACES), (x["flags"]["kinds"], w["reach"]["link_places"]))
        self.assertLessEqual(set(ids_marked(load("emulators.v1.json", "catalog"), 28)), set(B.EMULATORS)); self.assertEqual(set(ids_marked(load("tracking.v1.json", "catalog"), 28)), set(B.TRACKING_KINDS))

    def test_each_event_is_checked(self):
        p = Platform()
        p.cloud.write(M1, "TravelOrderPlaced", {"booking_id": REF, "kind": "flight", "total": 41250, "currency": "EUR"}); p.cloud.write(M1, "TravelTicketed", {"booking_id": REF})
        p.cloud.write(M1, "TripSettled", {"trip_ref": "t-9", "income": 90000, "commission": 4500, "costs": 91000, "owner_gets": -5500, "currency": "XAF"})
        p.cloud.write(M1, "VideoDeleted", {"site_id": "s1", "camera_id": "c1", "start": "2026-12-25T10:00:00Z", "end": "2026-12-25T10:01:00Z", "digest": "a" * 64, "why": "time"})
        p.cloud.write(M1, "ExchangePayeeStepped", {"payee_id": "p1", "step": "stopped", "usable_from": None})
        p.cloud.write(M1, "AgreementProposed", {"agreement": "ag-1", "version": 1, "terms_sha256": "e" * 64, "amount": 0, "currency": "RWF"})
        for name, bad in (("TravelTicketed", {"booking_id": REF, "ticket": "ABC123"}), ("ExchangePayeeStepped", {"payee_id": "Ama Owusu", "step": "added", "usable_from": None}),
                          ("VideoDeleted", {"site_id": "s1", "camera_id": "c1", "why": "time"}), ("ChatOfferSent", {"offer": "o1", "sent": -1})):
            with self.assertRaises(ValueError, msg=name): p.cloud.write(M1, name, bad)

    def test_an_older_event_still_reads(self):
        old = {"schema_version": 27, "type": "SharedChatOpened", "payload": {"chat": "ab" * 8, "about": "trip"}}
        self.assertEqual((upcast(old)["schema_version"], upcast(old)["payload"]), (CURRENT, old["payload"]))


if __name__ == "__main__":
    unittest.main()
