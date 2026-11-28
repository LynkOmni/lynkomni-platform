"""When hardware fails, the work still comes in (DRIVER UPDATE part C, master blueprint section 95, D18 to D24, D59): the ladder in
catalog/drivers.v1.json read through core/drivers.py (TypeScript ts/src/drivers.ts, shared vectors contract/vectors/drivers.v1.json),
and the cloud service services/hardware_intake.py.

The ladder keeps its order and never skips a working step; typing by hand needs a reason, a second person for money and stock (never the
one who typed it) and a manager's PIN at a door; money, law, identity and safety readings never take a shortcut; a file's type comes
from its bytes and programs and archives are refused; nothing joins while its report shows an error; rows hold whole numbers only;
accepted rows become the hardware's own events marked how they came in; records join once by device and sequence number."""
import json, unittest

from core import drivers as D
from services.platform import Platform

CSV = b"sku,qty\n1,2\n"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 8
EXE = b"MZ\x90\x00\x03"
ZIP = b"PK\x03\x04\x14\x00"
P = "01890a5d-ac96-774b-bcce-b302099a8057"


class Ladder(unittest.TestCase):
    def test_order_and_how_it_came_in(self):
        self.assertEqual(D.ladder_walk("scanner", {"hardware": True})["came_in"], "hardware")
        self.assertEqual(D.ladder_walk("scanner", {"nearby_device": True})["step"], "nearby_device")
        s = D.ladder_walk("scanner", {})
        self.assertEqual((s["step"], s["came_in"], s["stand_in"]), ("stand_in", "stand_in", "camera_scanner"))
        s = D.ladder_walk("scanner", {"stand_in": False})
        self.assertEqual((s["step"], s["needs"]), ("by_hand", ["reason", "second_person"]))
        s = D.ladder_walk("scanner", {"stand_in": False, "by_hand": False})
        self.assertEqual((s["step"], s["came_in"], s["file"], s["paper"]), ("file_or_paper", "file", "count_file", "stock_count_sheet"))

    def test_money_law_and_identity_never_take_a_shortcut(self):
        s = D.ladder_walk("card_reader", {"stand_in": False})
        self.assertEqual((s["step"], s["rule"]), (None, "other_payment_ways"))      # the other ways to pay, cash always among them
        for kind in ("card_reader", "fiscal_device", "ballot_scanner", "security_key"):
            self.assertIn(kind, D.BY_HAND["never"])
            self.assertEqual(D.by_hand_problems(kind, {"reason": "other", "by": "a", "checked_by": "b"}), ["never_by_hand"])
        self.assertEqual(D.check_file("ballot_scanner", "file", CSV, [{"at": 1}])["errors"][0]["code"], "never_by_file")
        self.assertEqual(D.NO_SHORTCUT["condition_sensor"], "reading_missing")       # a missing reading is never made up

    def test_typing_by_hand(self):
        self.assertEqual(D.by_hand_problems("scale", {}), ["reason_missing", "second_person_missing"])
        self.assertEqual(D.by_hand_problems("scale", {"reason": "hardware_down", "by": "a", "checked_by": "a"}), ["second_person_is_same"])
        self.assertEqual(D.by_hand_problems("scale", {"reason": "hardware_down", "by": "a", "checked_by": "b"}), [])
        self.assertEqual(D.by_hand_problems("door_access", {"reason": "other", "by": "a", "pin_role": "cashier"}), ["manager_pin_missing"])
        self.assertEqual(D.by_hand_problems("camera", {"reason": "other", "by": "a"}), [])

    def test_files_are_checked_by_their_bytes(self):
        self.assertEqual([D.sniff(x) for x in (CSV, PNG, EXE, ZIP, b"<html></html>")], ["csv", "png", "program", "archive", "unknown"])
        ok = D.check_file("barcode_scanner", "file", CSV, [{"at": 1, "qty": 2}])
        self.assertEqual((ok["errors"], ok["accepted"], ok["needs_second"]), ([], 1, True))
        self.assertEqual(D.check_file("barcode_scanner", "file", EXE, [{"at": 1}])["errors"][0]["code"], "type_refused")
        self.assertEqual(D.check_file("barcode_scanner", "file", PNG, [{"at": 1}])["errors"][0]["code"], "type_not_allowed")
        self.assertEqual(D.check_file("barcode_scanner", "paper", PNG, [{"at": 1}])["errors"], [])
        self.assertEqual(D.check_file("barcode_scanner", "file", CSV, [{"at": 1, "qty": 1.5}])["errors"][0]["code"], "row_not_whole")
        self.assertEqual(D.check_file("receipt_printer", "file", CSV, [{"at": 1}])["errors"][0]["code"], "no_file_for_kind")
        self.assertFalse(D.may_join(ok, "a", "a")); self.assertTrue(D.may_join(ok, "a", "b"))

    def test_memory_joins_once(self):
        out = D.join_memory([("d1", 1)], [{"device": "d1", "seq": 2}, {"device": "d1", "seq": 1}, {"device": "d1", "seq": 2}])
        self.assertEqual((out["joined"], out["duplicates"]), ([{"device": "d1", "seq": 2}], 2))

    def test_every_kind_that_records_has_a_way_in_after_the_stand_in(self):
        for k in D.REGISTER["kinds"]:
            fi = k.get("file_instead")
            if fi not in (None, "never"):
                self.assertIn(fi, D.FILES["types"], k["id"])


class Service(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.p.register("m1", "RW"); self.h = self.p.hardware_intake

    def types(self):
        return [e["type"] for e in self.p.c.store.since("m1")]

    def rows(self, t):
        return [json.loads(e["payload"]) if isinstance(e["payload"], str) else e["payload"] for e in self.p.c.store.since("m1") if e["type"] == t]

    def test_a_stock_count_file_waits_for_a_second_person_then_joins_once(self):
        row = {"what": "StockCounted", "device": "d1", "seq": 5, "at": 10, "count_id": P, "product_id": P, "counted_milli": 3000, "device_view_milli": 2000}
        r = self.h.send("m1", "d1", "ana", "barcode_scanner", "file", CSV, [row])
        self.assertEqual((r["state"], r["report"]["needs_second"]), ("sent", True))
        self.assertNotIn("StockCounted", self.types())
        with self.assertRaises(PermissionError):
            self.h.check_intake("m1", r["intake_id"], "ana")                          # never the person who sent it
        self.assertEqual(self.h.check_intake("m1", r["intake_id"], "ben"), "accepted")
        counted = self.rows("StockCounted")
        self.assertEqual(counted[0]["came_in"], "file"); self.assertEqual(counted[0]["intake_id"], r["intake_id"])
        self.assertEqual(self.h.memory_read("m1", "d1", "fingerprint_reader", [{"what": "StockCounted", "seq": 5, "at": 10, "count_id": P, "product_id": P,
                                                                              "counted_milli": 3000, "device_view_milli": 2000}]), {"joined": 0, "duplicates": 1})
        self.assertEqual(len(self.rows("StockCounted")), 1)

    def test_a_program_never_joins(self):
        r = self.h.send("m1", "d1", "ana", "barcode_scanner", "file", EXE, [{"what": "StockCounted", "at": 1}])
        self.assertEqual(r["state"], "failed")
        self.assertIn("HardwareIntakeChecked", self.types()); self.assertNotIn("HardwareIntakeSent", self.types())
        with self.assertRaises(PermissionError):
            self.h.check_intake("m1", r["intake_id"], "ben")

    def test_typed_by_hand(self):
        with self.assertRaises(PermissionError):
            self.h.type_entry("m1", "d1", "ana", "card_reader", "hardware_down", {"what": "StockCounted"})
        with self.assertRaises(PermissionError):
            self.h.type_entry("m1", "d1", "ana", "door_access", "other", {"what": "CheckedIn"}, pin_role="cashier")
        row = {"what": "StockCounted", "at": 1, "count_id": P, "product_id": P, "counted_milli": 1000, "device_view_milli": 1000}
        e = self.h.type_entry("m1", "d1", "ana", "barcode_scanner", "hardware_down", row)
        self.assertEqual(e["state"], "queued")
        with self.assertRaises(PermissionError):
            self.h.check_entry("m1", "d1", e["entry_id"], "ana")
        self.assertEqual(self.h.check_entry("m1", "d1", e["entry_id"], "ben"), "joined")
        self.assertEqual(self.rows("StockCounted")[0]["came_in"], "by_hand")

    def test_events_carry_no_content_or_names(self):
        self.h.send("m1", "d1", "ana", "barcode_scanner", "paper", PNG, [{"what": "StockCounted", "at": 1, "count_id": P, "product_id": P, "counted_milli": 1, "device_view_milli": 1}])
        sent = self.rows("HardwareIntakeSent")[0]
        self.assertEqual((sent["came_in"], sent["form"], sent["file_type"]), ("paper", "stock_count_sheet", "png"))
        blob = json.dumps(self.rows("HardwareIntakeSent") + self.rows("HardwareIntakeChecked"))
        self.assertNotIn("ana", blob); self.assertNotIn("sku", blob)


if __name__ == "__main__":
    unittest.main()
