"""Contract version 24 (MAP UPDATE, master blueprint section 120, 2026-12-24): the names of places that change, a signature request that is
cancelled, and six more tracking kinds. Nothing older changes; every new event is the cloud's alone and none carries a name or a position."""
import json, pathlib, subprocess, sys, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from contract.upcast import CURRENT, upcast
from services.platform import Platform
from services.map_cloud import DESK


def load(name): return json.loads((ROOT / "contract" / name).read_text())
V23, V24 = load("event-payloads.v23.json"), load("event-payloads.v24.json")
NEW = {"PlaceNameChanged", "PlaceNameUndone", "PlaceSucceeded", "SignatureRequestCancelled"}
KINDS = ["support_case", "safety_report", "market_order", "refund", "market_return", "market_problem"]
T0 = 1_797_000_000


def without(e, *keys): return {k: v for k, v in e.items() if k not in keys}


class ContractV24(unittest.TestCase):
    def test_built_from_v23_and_current(self):
        r = subprocess.run([sys.executable, str(ROOT / "contract" / "tools" / "build_v24.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertGreaterEqual(CURRENT, 24)

    def test_nothing_older_changes_but_the_tracking_kinds_grow(self):
        self.assertEqual(set(V24["events"]) - set(V23["events"]), NEW)
        for name, e in V23["events"].items():
            now, was = json.loads(json.dumps(V24["events"][name])), json.loads(json.dumps(e))
            if name == "TrackingStepMarked":
                old = was["payload"]["properties"]["kind"]["enum"]
                self.assertEqual(now["payload"]["properties"]["kind"]["enum"], old + KINDS); now["payload"]["properties"]["kind"]["enum"] = old
            self.assertEqual(without(now, "schema_version"), without(was, "schema_version"), name)
        self.assertEqual(load("command-policy-register.v24.json")["commands"], load("command-policy-register.v23.json")["commands"])

    def test_the_new_kinds_are_the_registers_and_every_kind_of_place_is_known(self):
        kinds = json.loads((ROOT / "catalog" / "tracking.v1.json").read_text())["kinds"]
        self.assertEqual([k["id"] for k in kinds if k.get("contract_since") == 24], KINDS)
        self.assertEqual(V24["events"]["PlaceNameChanged"]["payload"]["properties"]["kind"]["enum"], json.loads((ROOT / "catalog" / "map.v1.json").read_text())["names"]["kinds"])

    def test_only_the_cloud_writes_them_and_none_carries_a_name_or_a_position(self):
        for n in NEW:
            e = V24["events"][n]; self.assertEqual(e["origins"], ["server"], n); self.assertFalse(e["payload"]["additionalProperties"], n)
            for f in e["payload"]["properties"]: self.assertFalse({"name", "lat", "lon", "position", "text", "words", "by", "signer"} & set(f.split("_")), f"{n}.{f}")

    def test_a_version_23_event_reads_as_version_24_unchanged(self):
        up = upcast({"schema_version": 23, "type": "SaleRecorded", "payload": {"sale_id": "x"}})
        self.assertEqual((up["schema_version"], up["payload"]), (CURRENT, {"sale_id": "x"}))


class Names(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.c = self.p.map_cloud
        self.c.know("street-1", "street", now=T0); self.c.uses("m1", "lynkcrm", "customer-1", "customer", "street-1")

    def of(self, who, type_): return [e["payload"] for e in self.p.c.store.of(who, type_)]

    def test_a_wrong_name_is_taken_back_and_the_one_before_shows_again(self):
        a = self.c.say_name("street-1", "en", "Unity Road", "official", "council", now=T0); self.assertEqual(a["state"], "live")
        b = self.c.say_name("street-1", "en", "Untiy Road", "official", "council", now=T0 + 10); self.assertEqual(self.c.name("street-1"), "Untiy Road")
        with self.assertRaises(LookupError): self.c.undo_name(a["change_id"], "ama", "not the newest", now=T0 + 20)
        with self.assertRaises(ValueError): self.c.undo_name(b["change_id"], "ama", " ", now=T0 + 20)
        with self.assertRaises(PermissionError): self.c.undo_name(b["change_id"], "council", "a slip", now=T0 + 20)
        self.assertEqual(self.c.undo_name(b["change_id"], "ama", "a slip", now=T0 + 20), "Unity Road")
        for who in (DESK, "m1"):
            self.assertEqual(self.of(who, "PlaceNameUndone"), [{"change_id": b["change_id"], "place_ref": "street-1", "kind": "street"}]); self.assertEqual(len(self.of(who, "PlaceNameChanged")), 2)
        self.assertEqual(self.of("m2", "PlaceNameUndone"), [])
        with self.assertRaises(LookupError): self.c.undo_name(b["change_id"], "ama", "again", now=T0 + 30)

    def test_a_street_cut_in_two_points_to_what_it_became(self):
        for x in ("street-2", "street-3"): self.c.know(x, "street", now=T0)
        with self.assertRaises(PermissionError): self.c.became("street-1", "split", ["street-2", "street-3"], "ama", "ama", now=T0)
        for how, nxt in (("split", ["street-2"]), ("merged", ["street-2", "street-3"]), ("removed", ["street-2"]), ("merged", ["street-1"]), ("merged", ["nowhere"]), ("moved", [])):
            with self.assertRaises(ValueError, msg=(how, nxt)): self.c.became("street-1", how, nxt, "ama", "kofi", now=T0)
        self.c.became("street-1", "split", ["street-2", "street-3"], "ama", "kofi", now=T0)
        self.assertEqual(self.c.after("street-1"), {"how": "split", "next": ["street-2", "street-3"]})
        self.assertEqual(self.of("m1", "PlaceSucceeded"), [{"place_ref": "street-1", "how": "split", "next_refs": ["street-2", "street-3"]}])
        with self.assertRaises(LookupError): self.c.became("street-1", "removed", [], "ama", "kofi", now=T0)


if __name__ == "__main__":
    unittest.main()
