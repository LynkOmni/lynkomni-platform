"""Email as a way into a business's own help desk (SUPPORT; core/mail_in.py, services/own_help_mail.py)."""
import json, unittest

from core import mail_in as I
from services import emails as S
from services.platform import Platform

MON = 1799139600.0                                 # Tuesday 5 January 2027, 09:00 UTC
PDF = b"%PDF-1.7 sample"


class Words(unittest.TestCase):
    def test_only_the_new_words_are_read(self):
        for text, want in (("Hello\n\nOn Monday Ama wrote:\n> Is the light on?\n> Ama", "Hello"), ("Merci\r\n\r\nLe lun. 4 janv. 2027 à 10:00, Kivu Fresh Market\r\n<shop@example.com> a écrit :\r\n> Bonjour", "Merci"),
                           ("It is red\n-- \nJean\n+250 788 000 111", "It is red"), ("Yes\n\n-----Ursprüngliche Nachricht-----\nVon: x", "Yes"), ("Yes\n________________________________\nFrom: x", "Yes"),
                           ("My list:\n- a\n- b", "My list:\n- a\n- b"), ("I ask:", "I ask:"), ("> only a quote", ""), ("a\n\n\n\n\nb", "a\n\nb"), ("", "")):
            self.assertEqual(I.own_words(text), want, text)
    def test_the_subject_joins_when_it_says_more(self):
        self.assertEqual(I.question({"subject": "Re: AW: Late order", "text": "Where is it?"}), "Late order\nWhere is it?"); self.assertEqual(I.question({"subject": "late order", "text": "My Late Order is late"}), "My Late Order is late"); self.assertEqual(I.question({"subject": "Refund", "text": ""}), "Refund")
    def test_a_machine_is_never_a_person(self):
        m = lambda frm="jean@example.com", **h: I.automatic({"from": frm, "headers": {k.replace("_", "-"): v for k, v in h.items()}})
        self.assertIsNone(m()); self.assertIsNone(m("Jean <Jean@Example.com>", Auto_Submitted="no"))
        self.assertEqual([m(Auto_Submitted="auto-replied"), m(Precedence="bulk"), m(List_Id="<x>"), m("mailer-daemon@example.com"), m(Return_Path="<>"), m("not an address"), m("no-reply@example.com"), m("notifications@notify.lynkomni.com")], ["automatic", "list", "list", "no_person", "no_person", "no_person", "no_person", "ours"])
    def test_the_address_names_the_business_and_the_brand(self):
        P = "{username}+help@in.lynkomni.com"; self.assertEqual(I.box("Kivu.Fresh+help@in.lynkomni.com", P), ("kivu.fresh", "main")); self.assertEqual(I.box("<kivu.fresh+help-b2@in.lynkomni.com>", P), ("kivu.fresh", "b2"))
        for x in ("kivu.fresh+bills@in.lynkomni.com", "kivu.fresh+help@in.lynkomni.com.example.com", "x+help-@in.lynkomni.com", None): self.assertIsNone(I.box(x, P), x)


class Desk(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.k = self.p.own_help; self.p.shared.set_role("kivu", "ama", "owner", "platform"); self.k.clock = lambda: MON
        self.p.business.db.execute("insert into biz(lynkoid, username) values('kivu','kivu.fresh')") if not self.p.business.db.execute("select 1 from biz where username='kivu.fresh'").fetchone() else None
        self.k.start("kivu", "ama", "Ama", ["en"], "Help", "Shop", 0, MON); self.door = S.SandboxEmailDoor(); self.p.notifier.sender = S.EmailDesk(self.door, lambda p: {}); self.M = self.k.mail; self.n = 0
    def mail(self, text="Where is my order?", subject="Order", at=MON, **x):
        self.n += 1; return self.M.arrive({"to": self.M.address("kivu"), "from": "Jean <jean@example.com>", "name": "Jean", "subject": subject, "text": text, "id": f"<{self.n}@example.com>", "proven": True, **x}, now=at)
    def out(self): return [m for _, m in self.door.sent]
    def text(self, m): return m.get_body(("plain",)).get_content()
    def tickets(self): return self.k.of("kivu").tickets

    def test_from_the_email_to_the_answer_and_back(self):
        self.assertEqual(self.M.address("kivu"), "kivu.fresh+help@in.lynkomni.com"); r = self.mail("It was due on Monday. My card 4111 1111 1111 1111"); t = self.tickets()[0]
        self.assertEqual((r["state"], t["way"], t["name"], t["helper"]), ("opened", "email", "Jean", "ama")); self.assertNotIn("4111 1111", json.dumps(t)); self.assertTrue(t["text"].startswith("Order\nIt was due"))
        self.assertEqual([m["To"] for m in self.out()], ["jean@example.com"]); self.assertIn(t["ref"], self.text(self.out()[0]))
        self.assertTrue(self.k.say("kivu", "ama", t["id"], "It left today.\nIt comes at three.", 9, now=MON + 60)["ok"]); self.assertTrue(self.k.say("kivu", "ama", t["id"], "Call the door 12.", 9, now=MON + 120)["ok"])
        a, b = self.out()[1:]; self.assertIn("It left today.", self.text(a)); self.assertIn("It comes at three.", self.text(a)); self.assertIn("Call the door 12.", self.text(b)); self.assertNotIn("It left", self.text(b))
        tok = a["Reply-To"].split("+")[1].split("@")[0]; back = lambda text, ev: self.p.message_desk.reply_email(tok, text, MON + 180, event_id=ev)
        self.assertEqual(back("Thank you\n\nOn Tuesday Ama wrote:\n> It left today.", "e1")["state"], "landed"); back("Thank you", "e1"); self.assertEqual([m["text"] for m in t["messages"] if m["from"] == "customer"][1:], ["Thank you"])
        self.k.do("kivu", "ama", "solve", t["id"], now=MON + 240); n = len(self.out()); self.M.post("kivu", MON + 300); self.assertEqual((n, len(self.out())), (4, 4)); back("Still not here", "e2"); self.assertEqual((t["step"], len(self.tickets())), ("with_helper", 1))
        log = json.dumps([e["payload"] for e in self.p.c.store.of("_own_help", "own_help.step")]) + json.dumps([e["payload"] for e in self.p.c.store.since("kivu", 0)] if hasattr(self.p.c.store, "since") else []); [self.assertNotIn(w, log) for w in ("jean@", "Jean", "Monday")]

    def test_the_same_email_twice_an_automatic_one_and_a_flood(self):
        same = {"id": "<x@example.com>"}; self.assertEqual([self.mail(**same)["state"], self.mail(**same)["state"]], ["opened", "again"])
        self.assertEqual(self.mail(headers={"Auto-Submitted": "auto-replied"})["why"], "automatic"); self.assertEqual(self.mail("", "")["why"], "empty"); self.assertEqual(self.mail(to="nobody.here+help@in.lynkomni.com")["state"], "nobody")
        for i in range(30): last = self.mail(f"Question {i}", at=MON + i)
        self.assertEqual(last["why"], "too_many"); self.assertLessEqual(len(self.tickets()), I.R["an_hour"] + 1); self.assertEqual(self.mail("Later", at=MON + 4000)["state"], "opened")
        rows = self.M.aside("kivu", "ama", MON); self.assertEqual(rows[-1]["why"], "automatic"); had = len(self.tickets()); self.assertEqual(self.M.make_ticket("kivu", "ama", rows[-1]["id"], MON + 5000)["state"], "opened"); self.assertEqual((len(self.tickets()), len(self.M.aside("kivu", "ama", MON))), (had + 1, len(rows) - 1))
        with self.assertRaises(PermissionError): self.M.aside("kivu", "stranger", MON)

    def test_two_emails_put_together_are_answered_once(self):
        self.mail("Where is it?", "First"); self.mail("Still nothing", "Second", at=MON + 60); a, b = self.tickets(); n = len(self.out()); do = lambda *x, at=MON + 120: self.k.do("kivu", "ama", *x, now=at)
        self.k.say("kivu", "ama", b["id"], "I look now.", 9, now=MON + 90); self.assertTrue(do("merge", a["id"], b["id"])["ok"]); self.M.post("kivu", MON + 130); self.assertEqual(len(self.out()), n + 1)
        self.k.say("kivu", "ama", a["id"], "It comes at three.", 9, now=MON + 180); last = self.text(self.out()[-1]); self.assertIn("It comes at three.", last); self.assertNotIn("I look now.", last); self.assertEqual(len(self.out()), n + 2)
        self.assertEqual([m["text"].split("\n")[-1] for m in a["messages"]], ["Where is it?", "Still nothing", "I look now.", "It comes at three."]); self.assertEqual(self.k.of("kivu").for_customer(b["customer"], b["id"])["merged"], a["ref"])

    def test_a_question_written_down_for_somebody(self):
        ask = lambda **x: self.k.open_for("kivu", "ama", {"name": "Eva", "text": "The lamp is broken", "lang": "en", **x}, now=MON); self.assertEqual([ask()["why"], ask(email="not one")["why"], ask(customer="stranger")["why"]], ["not_found"] * 3)
        self.assertEqual(self.k.open_for("kivu", "stranger", {"name": "Eva", "text": "x", "email": "eva@example.com"}, now=MON)["why"], "rights"); self.assertFalse(self.p.c.store.db.execute("select 1 from own_help_mail").fetchone())
        self.assertTrue(ask(email="Eva@Example.com")["ok"]); t = self.tickets()[0]; self.assertEqual((t["way"], t["helper"], t["by"]), ("email", "ama", "ama")); self.assertEqual([m["To"] for m in self.out()], ["eva@example.com"])
        self.assertTrue(ask(customer=t["customer"], text="And the cable")["ok"]); self.assertNotIn("eva@", json.dumps(self.k.of("kivu").state(), ensure_ascii=False))
        r = self.k.do("kivu", "ama", "add_ready", {"title": "Done", "text": {"en": "It is done, {name}"}}, now=MON); self.k.do("kivu", "ama", "set_macro", r["id"], {"then": "solve", "kind": ""}, now=MON)
        n = len(self.out()); self.assertTrue(self.k.say_ready("kivu", "ama", t["id"], r["id"], "It is done, Eva", 9, "o1", now=MON + 60)["ok"]); self.assertEqual(t["step"], "solved"); self.assertIn("It is done, Eva", " ".join(self.text(m) for m in self.out()[n:]))
        x = self.tickets()[1]; self.k.say("kivu", "ama", x["id"], "It comes", 9, now=MON + 60); self.assertEqual(self.k.do("kivu", "ama", "many", [x["id"], t["id"]], "solve", "", "", now=MON + 90)["left"], [{"id": t["id"], "why": "step"}]); self.assertEqual(x["step"], "solved")

    def test_a_sender_nobody_could_prove(self):
        ref = self.tickets()[0]["ref"] if self.mail()["state"] == "opened" else ""; n = len(self.out()); r = self.mail("Send it to another address", f"Re: {ref}", proven=False)
        self.assertEqual((r["state"], len(self.tickets()), len(self.out())), ("opened", 2, n)); self.assertFalse(self.tickets()[1]["mail"]["sure"]); self.assertEqual(len(self.tickets()[0]["messages"]), 1)
        self.assertEqual(self.mail("The blue one", f"Re: {ref}")["state"], "joined"); self.assertEqual(self.mail("Me too", f"Re: {ref}", **{"from": "eve@example.com"})["state"], "opened"); self.assertEqual(len(self.tickets()[0]["messages"]), 2)

    def test_an_answer_that_could_not_go_is_tried_again_and_nothing_is_left_out(self):
        self.mail(); t = self.tickets()[0]; self.door.down = True; self.k.say("kivu", "ama", t["id"], "\n".join(f"Step {i}" for i in range(1, 9)), 9, now=MON + 60); self.k.say("kivu", "ama", t["id"], "And the last", 9, now=MON + 70); self.assertEqual(len(self.out()), 1)
        self.door.down = False; self.k.tick("kivu", MON + 120); self.assertEqual(len(self.out()), 2); [self.assertIn(w, self.text(self.out()[1])) for w in ("Step 1", "Step 8", "And the last")]; self.k.tick("kivu", MON + 180); self.assertEqual(len(self.out()), 2)

    def test_files_and_a_new_start_of_the_cloud(self):
        r = self.mail("See the paper", files=[("paper.pdf", PDF), ("bad.exe", b"MZ\x90\x00" + b"0" * 60)]); self.assertEqual(len(r["files"]), 2); self.assertIn(r["files"][0], ("safe", "warned")); self.assertEqual(r["files"][1], "refused")
        t = self.tickets()[0]; self.assertEqual([m["file"]["name"] for m in t["messages"] if "file" in m][0], "paper.pdf"); self.assertEqual(self.k.send_file("kivu", "ama", t["id"], "f9", "x.pdf", 11 * 1048576, "0" * 64, now=MON)["why"], "too_big")
        import hashlib; n = len(self.out()); self.assertTrue(self.k.send_file("kivu", "ama", t["id"], "f8", "plan.pdf", len(PDF), hashlib.sha256(PDF).hexdigest(), now=MON)["ok"]); self.assertEqual(len(self.out()), n, "nothing goes before the check")
        self.door.down = True; self.p.attachments.put_all("f8", {"id": "ama", "side": "staff"}, PDF); self.assertEqual(len(self.out()), n); self.door.down = False; self.M.post("kivu", MON + 60); self.M.post("kivu", MON + 120); self.assertEqual(len(self.out()), n + 1)
        self.assertEqual([(x.get_filename(), x.get_content()) for x in self.out()[-1].iter_attachments()], [("plan.pdf", PDF)])
        self.k.desks.clear(); self.k.say("kivu", "ama", t["id"], "Seen", 9, now=MON + 60); self.assertIn("Seen", self.text(self.out()[-1]))

    def test_an_email_sent_on_becomes_the_ticket_of_the_person_who_wrote_it(self):
        r = self.mail("Please help him\n\n---- Forwarded ----\nFrom: Paul K <paul@shop.example>\n\nMy reader broke", subject="Fwd: Broken", **{"from": "Ben <ben@kivu.example>", "name": "Ben"}); t = self.tickets()[0]; self.assertIn("My reader broke", t["text"]); was = t["customer"]; n = len(self.out())
        self.assertFalse(self.M.for_writer("kivu", "zoe", t["id"], now=MON)["ok"]); self.assertTrue(self.M.for_writer("kivu", "ama", t["id"], now=MON)["ok"]); self.assertNotEqual(t["customer"], was); self.assertEqual((t["name"], t["mail"]["sure"]), ("Paul K", False)); self.assertNotIn("paul@", json.dumps(self.p.own_help.of("kivu").log)); self.assertEqual(len(self.out()), n)
        self.assertTrue(self.k.say("kivu", "ama", t["id"], "Charge it first.", 9, now=MON + 60)["ok"]); self.assertEqual(self.out()[-1]["To"], "paul@shop.example"); self.assertIn("Charge it first.", self.text(self.out()[-1])); self.assertFalse(self.M.for_writer("kivu", "ama", t["id"], now=MON + 61)["ok"])
        self.assertEqual(self.M.returned("Paul <paul@shop.example>", MON + 70), 1); self.assertIn("back", t["mail"]); self.assertEqual(self.M.returned("nobody@shop.example", MON + 70), 0); self.k.say("kivu", "ama", t["id"], "Another way?", 9, now=MON + 80); self.assertNotIn("back", t["mail"])
    def test_a_desk_that_takes_no_files(self):
        self.k.do("kivu", "ama", "set_basic", "files", "signed", now=MON); r = self.mail("See the photo", files=[("a.pdf", PDF)]); self.assertNotIn("file", json.dumps(self.tickets()[0]["messages"][-1])); self.assertEqual(len(r["files"]), 1)
    def test_forgotten_means_the_address_too(self):
        self.mail(); vault = lambda: self.p.c.store.db.execute("select count(*) from own_help_mail").fetchone()[0]; self.assertEqual(vault(), 1); self.assertEqual(self.M.forget("Jean@example.com"), 1); self.assertEqual(vault(), 0); self.assertNotIn("jean", json.dumps(self.tickets()))


if __name__ == "__main__":
    unittest.main()
