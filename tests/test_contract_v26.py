"""Contract version 26 (master blueprint sections 117, 78 and 90, 2026-12-25): LynkCheck, four things LynkVote's voters do, one chat card
and LynkGate's staff screens. Nothing older changes but the ballot that was replaced, which is no longer named."""
import json, pathlib, subprocess, sys, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from contract.tools import build_v26 as B
from contract.upcast import CURRENT, upcast
from merchant.cloud import SIGNALS
from services.platform import Platform


def load(name, folder="contract"): return json.loads((ROOT / folder / name).read_text())
V25, V26 = load("event-payloads.v25.json"), load("event-payloads.v26.json")
REG25, REG26 = load("command-policy-register.v25.json"), load("command-policy-register.v26.json")
PERSONAL = {"name", "contact", "phone", "email", "plate", "code", "person", "holder", "voter", "choice", "candidate", "lat", "lon", "position", "address", "text", "words", "note", "pin", "partner"}


def ids_marked(o, since):
    if isinstance(o, dict):
        if o.get("contract_since") == since and "id" in o: yield o["id"]
        for v in o.values(): yield from ids_marked(v, since)
    elif isinstance(o, list):
        for v in o: yield from ids_marked(v, since)


class ContractV26(unittest.TestCase):
    def test_built_from_v25_and_current(self):
        r = subprocess.run([sys.executable, str(ROOT / "contract" / "tools" / "build_v26.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertGreaterEqual(CURRENT, 26)

    def test_nothing_older_changes_but_two_lists_and_the_replaced_ballot(self):
        self.assertEqual(set(V26["events"]) - set(V25["events"]), set(B.EVENTS))
        for name, e in V25["events"].items():
            now, was = json.loads(json.dumps(V26["events"][name])), json.loads(json.dumps(e))
            for field, more in (("emulator", B.EMULATORS), ("card", B.CARDS if name == "ConversationCardSent" else [])):
                old = was["payload"].get("properties", {}).get(field)
                if more and isinstance(old, dict) and "enum" in old:
                    self.assertEqual(now["payload"]["properties"][field]["enum"], old["enum"] + more, name); now["payload"]["properties"][field] = old
            if name == "BallotReplaced":
                self.assertEqual(set(was["payload"]["required"]) - set(now["payload"]["required"]), {"tracking_code"}); now["payload"]["required"] = was["payload"]["required"]
            now.pop("schema_version"); was.pop("schema_version"); self.assertEqual(now, was, name)

    def test_the_cloud_alone_writes_them_and_none_says_who(self):
        for n in B.EVENTS:
            e = V26["events"][n]; self.assertEqual(e["origins"], ["server"], n); self.assertFalse(e["payload"]["additionalProperties"], n); self.assertNotIn(n, SIGNALS)
            self.assertFalse(PERSONAL & {w for f in e["payload"]["properties"] for w in f.split("_")}, n)
        self.assertEqual(REG26["commands"], REG25["commands"])

    def test_the_frozen_lists_are_the_registers(self):
        c, v = load("checks.v1.json", "catalog"), load("vote.v1.json", "catalog")
        self.assertEqual((B.CODES, B.CODE_REASONS, B.STEPS), (c["codes"]["documents"] + ["ticket", "label"], c["codes"]["reasons"], [s["id"] for s in c["cases"]["steps"]]))
        self.assertEqual((B.PAPERS, B.REGISTRY_NEWS, B.DETAILS, B.QUESTIONS), (c["papers"]["kinds"], c["watch"]["registry"], list(c["watch"]["details"]), list(c["yes_no"]["questions"])))
        self.assertIn(json.dumps(B.PROBLEMS), json.dumps(v)); self.assertEqual(sorted(ids_marked(load("emulators.v1.json", "catalog"), 26)), sorted(B.EMULATORS))
        self.assertEqual([k for k, x in load("chat.v1.json", "catalog")["cards"]["kinds"].items() if x.get("contract_since") == 26], B.CARDS)

    def test_a_check_event_is_checked_against_the_contract_and_a_signal_against_its_own_register(self):
        p = Platform(); m = "11111111-1111-7111-8111-111111111111"
        p.cloud.write(m, "CheckYesReceived", {"question": "adult"}); p.cloud.write(m, "CheckCodesArrived", {"scans": 2, "first": 2, "again": 0})
        with self.assertRaises(ValueError): p.cloud.write(m, "CheckYesReceived", {"question": "adult", "person": "ama"})
        with self.assertRaises(ValueError): p.cloud.write(m, "CheckCodesArrived", {"holder": "ama"})

    def test_an_older_replaced_ballot_still_reads(self):
        old = {"schema_version": 25, "type": "BallotReplaced", "payload": {"vote_id": "x", "tracking_code": "y", "by": "vote_again"}}
        self.assertEqual((upcast(old)["schema_version"], upcast(old)["payload"]), (CURRENT, old["payload"]))


if __name__ == "__main__":
    unittest.main()
