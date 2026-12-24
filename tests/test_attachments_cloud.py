"""Files in every chat and support request, in the cloud (ATTACH UPDATE, master blueprint 94; build section 6). Every figure is worked by hand."""
import hashlib, os, struct, sys, unittest, zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services.platform import Platform  # noqa: E402

DAY, T0 = 86400, 1_780_000_000                                 # T0 is day 20,601 (1,780,000,000 / 86,400 = 20,601.85)
PDF = b"%PDF-1.7 menu"
CARD = "4111 1111 1111 1111"                                    # passes the card check; a well-known test number
sha = lambda b: hashlib.sha256(b).hexdigest()


def jpeg_with_place():
    seg = lambda m, body: bytes([0xFF, m]) + struct.pack(">H", len(body) + 2) + body
    return b"\xff\xd8" + seg(0xE0, b"JFIF\x00") + seg(0xE1, b"Exif\x00\x00GPS 4.05N 9.70E") + b"\xff\xda" + b"picture" + b"\xff\xd9"


class Scanner:
    def __init__(s): s.bad = set()
    def scan(s, i, data): return {"state": "not_clean" if sha(data) in s.bad else "clean"}


class Base(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.p.register("shop", "RW"); self.a = self.p.attachments
        self.t = T0; self.a.now = lambda: self.t; self.a.scanner = Scanner()
        self.p.office_chat.convs.put("c1", {"merchant": "shop", "customer": "aline", "about": None, "side": "internal", "cards": []})
        self.aline = {"id": "aline", "side": "person"}
        self.grace = {"id": "grace", "side": "staff", "role": "cashier", "business": "shop"}; self.a.join("c1", "grace")
        self.jean = {"id": "jean", "side": "staff", "role": "manager", "business": "shop"}
        self.owner = {"id": "own", "side": "staff", "role": "owner", "business": "shop"}
        self.other = {"id": "zed", "side": "staff", "role": "owner", "business": "other"}

    def send(self, aid, name, data, who=None, conv="c1", **k):
        who = who or self.aline
        got = self.a.start(conv, who, aid, name, len(data), sha(data), **k)
        for n in range((len(data) + 524_287) // 524_288):
            if got["state"] != "uploading": break
            got = self.a.piece(aid, who, n, data[n * 524_288:(n + 1) * 524_288])
        return got

    def names(self, who, conv="c1"): return [(x["id"], x["state"]) for x in self.a.listed(conv, who)]


class Journey(Base):
    def test_a_file_carries_on_after_a_drop_and_a_piece_sent_twice_counts_once(self):
        data = b"%PDF-" + b"x" * 1_199_995                       # 1,200,000 bytes: 524,288 + 524,288 + 151,424
        got = self.a.start("c1", self.aline, "f1", "plan.pdf", len(data), sha(data))
        self.assertEqual((got["pieces"], got["next"], got["percent"]), (3, [0, 1, 2], 0))
        self.a.piece("f1", self.aline, 0, data[:524_288]); got = self.a.piece("f1", self.aline, 0, data[:524_288])
        self.assertEqual((got["next"], got["percent"]), ([1, 2], 33))
        self.assertEqual(self.names(self.grace), [])                # nobody else sees a file on its way
        again = self.a.start("c1", self.aline, "f1", "plan.pdf", len(data), sha(data))
        self.assertEqual(again["next"], [1, 2])
        with self.assertRaises(ValueError): self.a.piece("f1", self.aline, 2, data[:9])
        with self.assertRaises(PermissionError): self.a.piece("f1", self.grace, 1, data[524_288:1_048_576])
        self.a.piece("f1", self.aline, 2, data[1_048_576:]); got = self.a.piece("f1", self.aline, 1, data[524_288:1_048_576])
        self.assertEqual((got["state"], got["percent"]), ("safe", 100)); self.assertEqual(self.a.open("f1", self.grace)["data"], data)
        self.assertEqual(len(self.a.bits.items()), 0)

    def test_a_file_changed_on_the_way_starts_again(self):
        self.a.start("c1", self.aline, "f1", "menu.pdf", len(PDF), sha(PDF))
        self.assertEqual(self.a.piece("f1", self.aline, 0, b"%PDF-1.7 nemu")["why"], "changed_on_the_way")
        self.assertEqual(self.a.piece("f1", self.aline, 0, PDF)["state"], "safe")

    def test_one_id_is_one_file(self):
        self.send("f1", "menu.pdf", PDF)
        with self.assertRaises(ValueError): self.a.start("c1", self.aline, "f1", "menu.pdf", 5, sha(b"other"))

    def test_the_same_file_again_says_when_it_was_sent(self):
        self.send("f1", "menu.pdf", PDF); self.t += 3 * DAY
        self.assertEqual(self.a.start("c1", self.aline, "f2", "menu.pdf", len(PDF), sha(PDF))["sent_before"], T0)

    def test_size_and_storage_follow_the_plan(self):
        self.assertEqual(self.a.start("c1", self.grace, "big", "film.mp4", 104_857_601, sha(b"a"))["why"], "too_big")
        self.p.billing.set_plan("shop", "lynkchat", "plus")          # 500 MB a file
        self.assertEqual(self.a.start("c1", self.grace, "big2", "film.mp4", 104_857_601, sha(b"a"))["state"], "uploading")
        self.assertEqual(self.a.start("c1", self.aline, "big3", "film.mp4", 104_857_601, sha(b"a"))["why"], "too_big")
        self.send("f1", "menu.pdf", PDF); self.assertEqual(self.p.files.used("shop"), 13)


class Check(Base):
    def test_a_program_never_arrives(self):
        self.assertEqual(self.send("f1", "setup.exe", b"MZ")["why"], "program"); self.assertEqual(self.send("f2", "menu.pdf", b"MZ\x90\x00")["why"], "program")
        self.assertEqual(self.names(self.grace), []); self.assertEqual([x["why"] for x in self.a.listed("c1", self.aline)], ["program", "program"])
        self.assertEqual(len(self.a.blobs.items()), 0)

    def test_a_held_file_waits_for_a_person_who_may_decide(self):
        self.assertEqual(self.send("f1", "menu.pdf", b"\x89PNG\r\n\x1a\n")["state"], "held")
        self.assertEqual(self.names(self.grace), []); self.assertEqual(self.names(self.aline), [("f1", "held")])
        self.assertEqual([(x["id"], x["why"], x["check"]) for x in self.a.held("shop", self.jean)], [("f1", "mismatch", "please_check")])
        self.assertEqual(self.a.held("shop", self.grace), []); self.assertEqual(self.a.held("shop", self.other), [])
        for who in (self.grace, self.aline, self.other):
            with self.assertRaises(PermissionError): self.a.decide("f1", who, True)
        self.assertEqual(self.a.decide("f1", self.jean, True), "warned"); self.assertEqual(self.a.open("f1", self.grace)["warn"], "mismatch")

    def test_whoever_sent_it_never_lets_it_through(self):
        self.send("f1", "list.xlsm", b"PK\x03\x04", self.jean)
        self.assertEqual(self.a.held("shop", self.jean), [])
        with self.assertRaises(PermissionError): self.a.decide("f1", self.jean, True)
        self.assertEqual(self.a.decide("f1", self.owner, False), "refused"); self.assertEqual(len(self.a.blobs.items()), 0)

    def test_a_card_number_in_a_text_is_refused_and_in_a_list_the_sender_is_asked(self):
        self.assertEqual(self.send("f1", "note.txt", f"pay with {CARD}".encode())["why"], "card_number")
        self.assertEqual(self.send("f2", "list.csv", f"code\n{CARD}".encode())["state"], "asking"); self.assertEqual(self.names(self.grace), [])
        with self.assertRaises(PermissionError): self.a.answer_card_question("f2", self.grace, True)
        self.assertEqual(self.a.answer_card_question("f2", self.aline, True)["state"], "safe"); self.assertEqual(self.names(self.grace), [("f2", "safe")])
        self.send("f3", "more.csv", f"{CARD}".encode()); self.assertEqual(self.a.answer_card_question("f3", self.aline, False)["state"], "refused")
        self.assertNotIn("f3", self.a.blobs); self.assertNotIn("f1", self.a.blobs)

    def test_a_picture_loses_its_place_unless_the_sender_keeps_it(self):
        pic = jpeg_with_place()
        self.send("f1", "house.jpg", pic); self.assertNotIn(b"GPS", self.a.open("f1", self.grace)["data"]); self.assertIn(b"picture", self.a.open("f1", self.grace)["data"])
        self.send("f2", "house.jpg", pic, keep_place=True); self.assertIn(b"GPS", self.a.open("f2", self.grace)["data"])
        self.send("f3", "house.heic", b"\x00\x00\x00\x18ftypheic")
        self.assertEqual([x["place"] for x in self.a.listed("c1", self.aline)], ["removed", "kept", "may_hold"])

    def test_a_harmful_file_is_refused_and_an_unscanned_one_never_says_safe(self):
        self.a.scanner.bad.add(sha(PDF)); self.assertEqual(self.send("f1", "menu.pdf", PDF)["why"], "harmful")
        self.a.scanner = self.p.files.scanner                      # the test version never says clean
        self.send("f2", "other.pdf", b"%PDF-2"); self.assertEqual(self.a.listed("c1", self.grace)[0]["badges"], [])

    def test_a_business_is_only_ever_stricter(self):
        with self.assertRaises(ValueError): self.a.set_policy("shop", self.owner, macros="allow")
        with self.assertRaises(PermissionError): self.a.set_policy("shop", self.grace, archive="refuse")
        self.a.set_policy("shop", self.owner, archive="refuse"); self.assertEqual(self.send("f1", "all.zip", b"PK\x03\x04")["why"], "archive")


class Control(Base):
    def test_only_the_people_in_a_conversation(self):
        self.send("f1", "menu.pdf", PDF)
        for who in ({"id": "bob", "side": "person"}, {"id": "paul", "side": "staff", "role": "cashier", "business": "shop"}, self.other):
            with self.assertRaises(PermissionError): self.a.open("f1", who)
            with self.assertRaises(PermissionError): self.a.listed("c1", who)

    def test_view_only_an_end_day_and_stop(self):
        self.send("f1", "price.pdf", PDF, self.grace, controls={"view_only": True, "days": 3})
        self.assertTrue(self.a.open("f1", self.aline)["watermark"]); self.assertEqual(self.a.listed("c1", self.aline)[0]["badges"], ["safe", "view_only", "no_download", "ends_soon"])
        with self.assertRaises(PermissionError): self.a.open("f1", self.aline, download=True)
        self.t += 3 * DAY
        with self.assertRaises(PermissionError): self.a.open("f1", self.aline)
        x = self.a.listed("c1", self.aline)[0]; self.assertEqual((x["gone"], x["name"]), ("ended", None))
        self.send("f2", "other.pdf", b"%PDF-2", self.grace); self.a.open("f2", self.aline, download=True)
        self.assertTrue(self.a.stop("f2", self.grace))               # they had already downloaded it: the screen says so
        with self.assertRaises(PermissionError): self.a.open("f2", self.aline)

    def test_take_back_within_fifteen_minutes(self):
        self.send("f1", "menu.pdf", PDF); self.t += 15 * 60; self.a.take_back("f1", self.aline)
        self.assertEqual(self.names(self.grace), [("f1", "taken_back")]); self.assertNotIn("f1", self.a.blobs)
        self.send("f2", "menu.pdf", PDF); self.t += 16 * 60
        with self.assertRaises(PermissionError): self.a.take_back("f2", self.aline)

    def test_a_new_version_takes_its_place(self):
        self.send("q1", "quote.pdf", b"%PDF-1", self.grace); self.t += 60; self.send("q2", "quote.pdf", b"%PDF-2", self.grace, replaces="q1")
        self.assertEqual([(x["id"], x["version"], "replaced" in x["badges"]) for x in self.a.listed("c1", self.aline)], [("q1", 1, True), ("q2", 2, False)])
        with self.assertRaises(ValueError): self.send("q3", "quote.pdf", b"%PDF-3", self.grace, replaces="q1")
        with self.assertRaises(ValueError): self.send("q4", "quote.pdf", b"%PDF-4", self.aline, replaces="q2")

    def test_keep_in_lynkfiles_and_seal(self):
        self.send("f1", "bill.pdf", PDF); did = self.a.keep("f1", self.grace, "customer", "aline")
        self.assertEqual(self.p.files.open("shop", did, "own")["data"], PDF)
        with self.assertRaises(PermissionError): self.a.keep("f1", self.aline, "customer", "aline")
        code = self.a.seal("f1", self.aline)
        self.assertEqual(self.a.check_seal(code, PDF), {"result": "same", "sealed_at": T0}); self.assertEqual(self.a.check_seal(code, PDF + b" ")["result"], "changed")
        self.assertEqual(self.a.check_seal("nonsense", PDF)["result"], "unknown")

    def test_no_event_holds_a_name_a_caption_or_a_person(self):
        self.send("f1", "divorce papers.pdf", PDF, caption="please read this"); rid = self.a.ask("c1", self.grace, needs=["The blue letter"]); self.assertTrue(rid)
        seen = [e for e in self.p.c.store.since("shop") if e["type"].startswith("attachment.")]
        self.assertEqual(len(seen), 2)
        for word in ("divorce", "please read", "aline", "blue letter"): self.assertNotIn(word, str([e["payload"] for e in seen]))


class Asking(Base):
    def test_a_request_is_done_only_when_each_thing_passed(self):
        rid = self.a.ask("c1", self.grace, template="damage_photos", days=7); png = b"\x89PNG\r\n\x1a\n"
        self.send("f1", "a.png", png, need=(rid, "photo")); self.assertEqual(self.a.request(rid)["state"], "partly")
        self.send("f2", "b.exe", b"MZ", need=(rid, "photo_more")); self.assertEqual(self.a.request(rid)["again"], ["photo_more"])
        self.send("f3", "b.pdf", png, need=(rid, "photo_more")); self.assertEqual(self.a.request(rid)["state"], "looking")
        self.a.decide("f3", self.jean, True); self.assertEqual(self.a.request(rid)["state"], "done")
        self.assertEqual([e["payload"]["state"] for e in self.p.c.store.of("shop", "attachment.request_state")], ["asked", "partly", "looking", "done"])
        v = self.p.tracking.view("document_request", rid); self.assertEqual([x["id"] for x in v["steps"] if x.get("done") or x.get("at")], ["doc_asked", "doc_received", "doc_checked"])
        self.assertEqual([l["kind"] for l in self.p.notifier.lines.values() if l["person"] == "grace"], ["document_request_answered"])
        with self.assertRaises(PermissionError): self.send("f4", "c.png", png, need=(rid, "photo"))

    def test_identity_papers_and_card_numbers_are_never_asked_for(self):
        with self.assertRaises(PermissionError): self.a.ask("c1", self.grace, needs=["Passport"])
        with self.assertRaises(ValueError): self.a.ask("c1", self.grace, needs=["Receipt"], note=CARD)
        with self.assertRaises(PermissionError): self.a.ask("c1", self.aline, needs=["Receipt"])
        with self.assertRaises(ValueError): self.a.ask("c1", self.grace, needs=["Receipt", "Receipt"])

    def test_reminders_on_days_one_three_and_seven_once_each(self):
        self.a.ask("c1", self.grace, needs=["Receipt"]); got = []
        for d in range(9):
            self.t = T0 + d * DAY; got.append(len(self.a.remind())); self.assertEqual(self.a.remind(), [])
        self.assertEqual(got, [0, 1, 0, 1, 0, 0, 0, 1, 0])

    def test_a_link_needs_no_account_ends_and_opens_nothing_else(self):
        rid = self.a.ask("c1", self.grace, needs=["Meter photo"], note="The number must be easy to read"); tok = self.a.link(rid, self.grace)
        self.assertEqual(self.a.link_page(tok)["left"], ["Meter photo"]); self.assertNotIn("aline", str(self.a.link_page(tok))); self.assertNotIn(tok, str([dict(l) for _, l in self.a.links.items()]))
        self.t += 7 * DAY - 1; self.a.link_page(tok); self.t += 1
        with self.assertRaises(PermissionError): self.a.link_page(tok)
        tok = self.a.link(rid, self.grace); d = b"\x89PNG\r\n\x1a\n"
        self.assertEqual(self.a.link_start(tok, "l1", "m.png", len(d), sha(d), "Meter photo")["state"], "uploading")
        self.assertEqual(self.a.link_piece(tok, "l1", 0, d)["state"], "safe"); self.assertEqual(self.names(self.grace), [("l1", "safe")])
        with self.assertRaises(PermissionError): self.a.link_start(tok, "l2", "m.png", len(d), sha(d), "Meter photo")     # all received: it is closed
        with self.assertRaises(PermissionError): self.a.link_page("guess")

    def test_cancelling_stops_its_links(self):
        rid = self.a.ask("c1", self.grace, needs=["Receipt"]); tok = self.a.link(rid, self.grace)
        self.assertEqual(self.a.cancel(rid, self.grace), "cancelled")
        with self.assertRaises(PermissionError): self.a.link_page(tok)

    def test_files_that_come_by_email_are_checked_once_and_a_person_decides_in_doubt(self):
        desk = self.p.message_desk; addr = desk.reply_address("shop", "c1", T0); tok = addr.split("+", 1)[1].split("@")[0]
        mail = [("menu.pdf", PDF), ("run.exe", b"MZ"), ("list.csv", CARD.encode())]
        got = desk.reply_email(tok, "Here they are", T0 + 60, mail, "a@example.com", "mail-1")
        self.assertEqual([(x["state"], x["why"]) for x in got["files"]], [("safe", None), ("refused", "program"), ("held", "card_number")])
        again = desk.reply_email(tok, "Here they are", T0 + 90, mail, "a@example.com", "mail-1"); self.assertEqual([x["id"] for x in again["files"]], [x["id"] for x in got["files"]])
        self.assertEqual(len(self.a.files.items()), 3); self.assertEqual([x["state"] for x in self.a.listed("c1", self.grace)], ["safe"])
        inv = desk.reply_address("shop", "LOINV-1", T0).split("+", 1)[1].split("@")[0]
        self.assertEqual(desk.reply_email(inv, "x", T0, mail)["files_refused"], "no_conversation")


class Support(Base):
    def setUp(self):
        super().setUp(); sup = self.p.support
        for x, role in (("ann", "support_agent"), ("lea", "support_lead"), ("sam", "safety")): sup.register_agent(x, role, "safety" if x == "sam" else "technical")
        sup.set_available("lea", False); self.person = self.p.idp.register_person()["internal"]
        self.cv = sup.open_conversation(self.person, "technical"); self.me = {"id": self.person, "side": "person"}; self.ann = {"id": "ann", "side": "staff"}; self.lea = {"id": "lea", "side": "staff"}

    def test_the_case_waits_for_the_person_and_comes_back(self):
        sup = self.p.support; rid = self.a.ask(self.cv, self.ann, template="meter_photo"); self.assertEqual(sup.get(self.cv)["state"], "pending_customer")
        self.send("s1", "m.png", b"\x89PNG\r\n\x1a\n", self.me, self.cv, need=(rid, "photo")); self.assertEqual(sup.get(self.cv)["state"], "in_progress")
        mine = [l for l in self.p.notifier.lines.values() if l["person"] == self.person]; self.assertEqual([l["kind"] for l in mine], ["document_requested"])
        self.assertNotIn("text", mine[0]["channels"])                # LynkOmni's own messages are never texted

    def test_a_helper_sees_only_their_own_case_and_the_lead_decides(self):
        self.send("s1", "m.pdf", b"\x89PNG\r\n\x1a\n", self.me, self.cv)
        with self.assertRaises(PermissionError): self.a.decide("s1", {**self.ann, "role": "support_lead"}, True)      # a role is read from the desk, never believed
        self.assertEqual(self.a.decide("s1", self.lea, True), "warned"); self.assertEqual(self.names(self.ann, self.cv), [("s1", "warned")])
        with self.assertRaises(PermissionError): self.a.listed(self.cv, self.lea)

    def test_a_safety_file_is_decided_by_safety_only(self):
        cv = self.p.support.open_conversation(self.person, "safety"); self.send("s1", "m.pdf", b"\x89PNG\r\n\x1a\n", self.me, cv)
        with self.assertRaises(PermissionError): self.a.decide("s1", self.lea, True)
        self.assertEqual(self.a.decide("s1", {"id": "sam", "side": "staff"}, False), "refused")

    def test_device_details_go_only_with_a_yes_and_only_the_listed_facts(self):
        facts = {"app_version": "0.286.0", "connection": "3G", "errors": ["E-104"]}
        with self.assertRaises(ValueError): self.a.add_context(self.cv, self.me, "device_details", facts)
        self.a.add_context(self.cv, self.me, "device_details", facts, consent=True); self.assertEqual(self.a.context_of(self.cv, self.ann)[0]["facts"], facts)
        with self.assertRaises(ValueError): self.a.add_context(self.cv, self.me, "device_details", {"contacts": "all"}, consent=True)
        with self.assertRaises(PermissionError): self.a.add_context("c1", self.aline, "device_details", facts, consent=True)


if __name__ == "__main__":
    unittest.main()
