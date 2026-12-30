"""Photos and files between a website visitor and the team in the cloud (30 December 2026): each checked before anybody else sees it, held ones shown to
nobody but their sender and a lead, taken back and deleted with their message, and only where the business takes files. Sample people only."""
import hashlib, json, unittest

from tests.test_attachments_cloud import jpeg_with_place
from tests.test_chat_one_inbox import SHOP, Base, M, T
from tests.test_chat_visit import TODAY

PDF = b"%PDF-1.7 menu"


class Files(Base):
    def setUp(self):
        super().setUp(); self.a = self.p.attachments; self.a.now = lambda: T + 60; self.who = lambda i: {"id": i, "side": "staff", "business": SHOP}
    def up(self, aid, name, data, g=None):
        g = g or self.g; r = self.c.guest_file(g, aid, name, len(data), hashlib.sha256(data).hexdigest(), M); return self.c.guest_piece(g, aid, 0, data) if r.get("state") == "uploading" else r
    def send(self, text="", files=(), ref="1", at=M, g=None): return self.c.guest_write(g or self.g, ref, text, at, files=files)

    def test_a_photo_before_the_first_word_reaches_the_team_without_its_place(self):
        r = self.up("p1", "door.jpg", jpeg_with_place()); self.assertTrue(r["ok"], r); self.assertEqual(len(self.b.convs), 0); c = self.send(files=["p1"])["conv"]; self.assertEqual([x["files"][0]["name"] for x in self.page(c)], ["door.jpg"]); m = self.b.of(c)[0]
        self.assertEqual((m["text"], m["files"][0]["kind"], m["files"][0]["state"]), ("", "photo", "safe")); got = self.a.open("p1", self.who("ama")); self.assertNotIn(b"GPS", got["data"]); self.assertRaises(PermissionError, self.a.open, "p1", {"id": "ama", "side": "staff", "business": "other"}); self.assertRaises(PermissionError, self.a.open, "p1", {"id": self.visitor("x"), "side": "person"})
        self.assertEqual(self.a.open("p1", {"id": self.g, "side": "person"})["name"], "door.jpg"); self.assertNotIn("door.jpg", json.dumps([e["payload"] for e in self.p.c.store.of(SHOP, "MessagePosted")]))
    def page(self, conv): return self.c.read(SHOP, conv)

    def test_a_program_or_a_strangers_file_never_goes(self):
        self.assertFalse(self.up("e1", "setup.exe", b"MZ\x90\x00" + b"0" * 60)["ok"]); self.assertEqual(self.send("Look", ["e1"])["why"], "file"); self.up("p1", "menu.pdf", PDF); h = self.visitor("h"); self.assertEqual(self.send("Mine", ["p1"], g=h)["why"], "file"); self.assertEqual(self.send("No", ["none"])["why"], "file"); self.assertEqual(self.b.convs, {})
        self.assertFalse(self.c.guest_piece(h, "p1", 0, PDF)["ok"]); self.assertEqual(self.c.guest_file("nobody", "z", "a.pdf", 5, "0" * 64, M)["why"], "guest")

    def test_only_where_the_business_takes_files_and_only_so_many(self):
        look = {"picture": "sign", "side": "right", "size": "medium"}; self.assertTrue(self.c.set_site(SHOP, {**look, "files": False}, TODAY)["ok"]); self.assertEqual(self.up("p1", "a.pdf", PDF)["why"], "no_files"); self.assertEqual(self.send("Hi", ["p1"])["why"], "no_files"); self.c.set_site(SHOP, look, TODAY)
        for n in range(10): self.assertTrue(self.up(f"f{n}", f"{n}.pdf", PDF + bytes([48 + n]))["ok"])
        self.assertEqual(self.up("f10", "10.pdf", PDF)["why"], "files"); self.assertTrue(self.send("All", [f"f{n}" for n in range(10)])["ok"]); self.assertTrue(self.up("f10", "10.pdf", PDF)["ok"], "sent ones make room")

    def test_a_held_file_shows_its_name_to_nobody_until_a_lead_lets_it_through(self):
        self.up("p1", "menu.pdf", PDF); f = self.a.files.get("p1"); f.update(state="held", why="macros"); c = self.send("Here", ["p1"])["conv"]; self.assertEqual((self.page(c)[0]["files"][0]["name"], self.b.of(c)[0]["files"][0]["name"]), ("", "")); self.assertRaises(PermissionError, self.a.open, "p1", self.who("ama")); self.assertRaises(PermissionError, self.a.decide, "p1", self.who("ama"), True)
        self.assertEqual([x["id"] for x in self.a.held(SHOP, self.who("lea"))], ["p1"]); self.a.decide("p1", self.who("lea"), True); self.assertEqual((self.page(c)[0]["files"][0]["name"], self.b.of(c)[0]["files"][0]["name"]), ("menu.pdf", "menu.pdf")); self.assertEqual(self.a.open("p1", self.who("ama"))["data"], PDF)

    def test_the_team_sends_a_file_and_the_visitor_opens_it(self):
        c = self.say("Can I see the menu?")["conv"]; self.assertEqual(self.k.answer(SHOP, c, "ama", "See", files=["t1"], now=T + 60)["why"], "file"); self.a.start(c, self.who("ama"), "t1", "menu.pdf", len(PDF), hashlib.sha256(PDF).hexdigest()); self.a.piece("t1", self.who("ama"), 0, PDF)
        self.assertTrue(self.k.answer(SHOP, c, "ama", "", files=["t1"], now=T + 60)["ok"]); self.assertEqual(self.page(c)[-1]["files"][0]["name"], "menu.pdf"); self.assertEqual(self.a.open("t1", {"id": self.g, "side": "person"})["data"], PDF); self.assertRaises(PermissionError, self.a.open, "t1", {"id": self.visitor("x"), "side": "person"})

    def test_taking_back_and_forgetting_take_the_file_for_good(self):
        self.up("p1", "rose-lane.pdf", PDF); c = self.send("Here", ["p1"])["conv"]; self.assertTrue(self.c.change(SHOP, c, f"{self.g}|1", self.g, None, M + 1)["ok"]); self.assertNotIn("files", self.page(c)[0]); self.assertNotIn("files", self.b.of(c)[0]); self.assertRaises(PermissionError, self.a.open, "p1", self.who("ama"))
        self.up("p2", "rose-lane.pdf", PDF + b"2"); self.send("Again", ["p2"], "2", M + 2); self.assertTrue(self.c.forget(SHOP, c)["ok"]); self.assertNotIn("rose-lane", "\n".join(self.p.c.store.db.iterdump())); self.assertRaises(PermissionError, self.a.open, "p2", self.who("ama"))

    def test_the_same_message_twice_is_one_and_a_pause_holds_for_files_too(self):
        self.up("p1", "a.pdf", PDF); c = self.send("Here", ["p1"])["conv"]; self.assertTrue(self.send("Here", ["p1"])["again"]); self.assertEqual(len(self.b.of(c)), 1)
        for n in range(2, 6): self.say("You are an idiot", str(n), M + n * 2)
        self.assertFalse(self.up("p2", "b.pdf", PDF + b"3")["ok"])


class FilesKept(Base):
    def test_a_file_is_still_there_after_a_new_start(self):
        import os, tempfile
        with tempfile.TemporaryDirectory() as d:
            self.path = os.path.join(d, "x.db"); self.setUp(); self.c.guest_file(self.g, "p1", "menu.pdf", len(PDF), hashlib.sha256(PDF).hexdigest(), M); self.start(); self.assertTrue(self.c.guest_piece(self.g, "p1", 0, PDF)["ok"]); c = self.c.guest_write(self.g, "1", "", M, files=["p1"])["conv"]; self.start()
            self.assertEqual(self.b.of(c)[0]["files"][0]["name"], "menu.pdf"); self.assertEqual(self.p.attachments.open("p1", {"id": "ama", "side": "staff", "business": SHOP})["data"], PDF); self.p.c.store.db.close()


if __name__ == "__main__": unittest.main()
