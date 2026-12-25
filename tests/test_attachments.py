"""The attachment engine (ATTACH UPDATE, master blueprint 94; build section 6). Every expected answer here is worked by hand; the shared
cases in contract/vectors/attachments.v1.json keep ts/src/attachments.ts the same."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import attachments as A  # noqa: E402
from core import checks as CK  # noqa: E402

PDF, PNG, EXE, ZIP, TXT, AMR = b"%PDF-1.7", b"\x89PNG\r\n\x1a\n", b"MZ\x90\x00", b"PK\x03\x04", b"hello", b"#!AMR\n"
BUILT = ("3", "4", "5", "6")
ids = lambda m: [x["id"] for x in m]
j = lambda *a, **k: tuple(A.judge(*a, **k).values())


class Register(unittest.TestCase):
    def test_the_register_is_sound(self):
        with open(os.path.join(ROOT, "catalog", "chat.v1.json"), encoding="utf-8") as f: cards = json.load(f)["cards"]["kinds"]
        self.assertEqual(A.problems(cards, {i["icon"] for i in A.REG["items"]} | set(A.REG["badges"].values())), [])
        self.assertEqual(A.problems(cards, set())[0], "icon product-booking is not in the release")

    def test_the_shared_cases_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "attachment_vectors.py"), "--check"]).returncode, 0)

    def test_what_each_judgement_means_comes_from_the_check_engine(self):
        self.assertEqual([CK.result("attachment.scan", o) for o in ("safe", "warned", "held", "refused", "waiting")], ["passed", "passed", "please_check", "not_passed", "waiting"])


class Menu(unittest.TestCase):
    def test_a_customer_never_sees_the_businesss_tools(self):
        self.assertEqual(ids(A.menu("business", "person", built=BUILT, has=("camera", "microphone"))), ["camera", "photos", "files", "voice", "from_lynkfiles"])

    def test_the_owners_old_button_row_is_in_the_menu(self):
        got = ids(A.menu("business", "staff", built=BUILT, has=("camera", "microphone")))
        for x in ("product", "quote", "pay_link", "receipt", "saved_reply", "photos", "voice"): self.assertIn(x, got)
        self.assertNotIn("booking", got)                       # its service is not built yet

    def test_support_tools_show_only_in_support(self):
        got = ids(A.menu("support", "person", built=BUILT, has=("screen",)))
        self.assertEqual(got, ["photos", "files", "this_screen", "pick_payment", "device_details", "record_screen", "show_screen"])
        self.assertNotIn("record_screen", ids(A.menu("support", "person", built=BUILT)))      # a device that cannot record its screen

    def test_offline_a_pay_link_is_not_offered_and_a_photo_waits_in_the_queue(self):
        m = {x["id"]: x["state"] for x in A.menu("business", "staff", online=False, built=BUILT)}
        self.assertNotIn("pay_link", m); self.assertEqual((m["photos"], m["survey"], m["saved_reply"]), ("ready", "waits", "ready"))


class Judge(unittest.TestCase):
    def test_a_program_is_refused_whatever_its_name(self):
        self.assertEqual(j("menu.pdf", EXE, 900, 100), ("refused", "program"))
        self.assertEqual(j("invoice.pdf.exe", PDF, 900, 100), ("refused", "program"))
        self.assertEqual(j("photo", b"\x7fELF", 900, 100), ("refused", "program"))

    def test_bytes_that_do_not_match_the_name_are_held_never_lost(self):
        self.assertEqual(j("menu.pdf", PNG, 900, 100), ("held", "mismatch"))
        self.assertEqual(j("photo.png", b"\x01\x02\x03", 900, 100), ("held", "mismatch"))
        self.assertEqual(j("list.xlsx", ZIP, 900, 100), ("safe", None))

    def test_macros_are_held_and_a_business_can_only_be_stricter(self):
        self.assertEqual(j("list.xlsm", ZIP, 900, 100), ("held", "macros"))
        self.assertEqual(j("list.xlsm", ZIP, 900, 100, {"macros": "allow"}), ("held", "macros"))
        self.assertEqual(j("list.xlsm", ZIP, 900, 100, {"macros": "refuse"}), ("refused", "macros"))

    def test_size_is_exact_to_the_byte_and_follows_the_plan(self):
        self.assertEqual(j("a.pdf", PDF, 104_857_600, 100), ("safe", None)); self.assertEqual(j("a.pdf", PDF, 104_857_601, 100), ("refused", "too_big"))
        self.assertEqual([A.limit_mb("staff", t) for t in ("free", "plus", "pro", "max")] + [A.limit_mb("person")], [100, 500, 2048, 5120, 100])

    def test_a_voice_note_that_begins_like_a_script_is_still_a_voice_note(self):
        self.assertEqual(j("voice.amr", AMR, 900, 100), ("safe", None))
        self.assertEqual(j("tidy.py", b"#!/usr/bin/python3", 900, 100), ("warned", "active"))
        self.assertEqual(j("menu.pdf", b"#!/bin/sh", 900, 100), ("refused", "program"))

    def test_an_empty_file_and_an_unknown_kind(self):
        self.assertEqual(j("a.pdf", b"", 0, 100), ("refused", "empty")); self.assertEqual(j("plan.xyz", b"\x01\x02", 9, 100), ("safe", None))

    def test_the_picture_of_a_file(self):
        self.assertEqual(A.tile("Menu.PDF"), {"family": "pdf", "band": "red", "short": "PDF"})
        self.assertEqual(A.tile("prices.numbers"), {"family": "sheet", "band": "green", "short": "NUMBE"})
        self.assertEqual(A.tile("README"), {"family": "unknown", "band": "neutral", "short": "FILE"})


class Journey(unittest.TestCase):
    def test_an_upload_carries_on_where_it_stopped(self):
        size = 3_000_000                                       # 524,288 bytes a piece: five whole ones and a last one
        self.assertEqual(A.upload(size, [0, 1, 3]), {"pieces": 6, "next": [2, 4, 5], "percent": 50, "done": False, "wait_s": 0})
        self.assertEqual(A.upload(size, range(6))["percent"], 100); self.assertTrue(A.upload(size, range(6))["done"])
        self.assertEqual([A.upload(size, [], f)["wait_s"] for f in range(6)], [0, 2, 5, 15, 60, None])

    def test_versions_and_the_same_file_again(self):
        self.assertEqual(A.versions([{"id": "q1"}, {"id": "q2", "replaces": "q1"}, {"id": "p"}]), [{"id": "q1", "version": 1, "replaced": True}, {"id": "q2", "version": 2, "replaced": False}, {"id": "p", "version": 1, "replaced": False}])
        with self.assertRaises(ValueError): A.versions([{"id": "a"}, {"id": "b", "replaces": "a"}, {"id": "c", "replaces": "a"}])
        self.assertEqual(A.sent_before("s", [{"sha256": "s", "at": 3}, {"sha256": "s", "at": 8}, {"sha256": "t", "at": 9}]), 8)

    def test_badges(self):
        self.assertEqual(A.badges({"result": "safe", "until": 103, "signed": True}, 100), ["safe", "ends_soon", "signed"])
        self.assertEqual(A.badges({"result": "held"}, 100), ["held"]); self.assertEqual(A.badges({"result": "safe", "uploading": True}, 100), ["uploading"])

    def test_a_request_is_done_only_when_everything_passed(self):
        r = lambda got, day=101, **k: A.request_state(["front", "back"], got, 100, day, 107, **k)
        self.assertEqual(r({}), {"state": "asked", "left": ["front", "back"], "again": [], "remind": True})
        self.assertEqual(r({"front": "safe", "back": "refused"}, 102), {"state": "partly", "left": ["back"], "again": ["back"], "remind": False})
        self.assertEqual(r({"front": "safe", "back": "held"})["state"], "looking"); self.assertEqual(r({"front": "safe", "back": "warned"})["state"], "done")
        self.assertEqual(r({}, 107)["state"], "ended"); self.assertEqual(r({"front": "safe", "back": "safe"}, 200)["state"], "done"); self.assertEqual(r({}, cancelled=True)["state"], "cancelled")


if __name__ == "__main__":
    unittest.main()
