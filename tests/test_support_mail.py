"""LynkOmni's own support by email (SUPPORT; services/support_mail.py)."""
import json, unittest

from services import emails as S, support_mail as M
from services.platform import Platform

MON = 1799139600.0                                 # Tuesday 5 January 2027, 09:00 UTC


class SupportByEmail(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.m = self.p.support_mail; self.m.clock = lambda: MON + 300; self.door = S.SandboxEmailDoor(); self.p.notifier.sender = S.EmailDesk(self.door, lambda p: {"to": f"{p}@example.org"}, about=self.p.own_help.letter); self.n = 0
        self.S = self.p.support; self.S.register_agent("ann", "support_agent", "general"); self.S.set_available("ann", True)
    def mail(self, text="How do I print a receipt?", subject="A question", at=MON, to="support@lynkomni.com", **x):
        self.n += 1; return M.arrives(self.p, {"to": to, "from": "Jean <jean@example.com>", "subject": subject, "text": text, "id": f"<{self.n}@example.com>", "proven": True, **x}, at)
    def out(self): return [m for _, m in self.door.sent]
    def text(self, m): return m.get_body(("plain",)).get_content()
    def conv(self, ref): return self.m._case(ref)["conv"]
    def words(self, ref): return [w["text"] for w in self.m.desk.words(self.conv(ref))]

    def test_from_the_email_to_the_answer_and_back(self):
        r = self.mail("How do I print? My card 4111 1111 1111 1111"); c = self.m._case(r["ticket"]); self.assertEqual((r["state"], c["category"], c["owner"], c["authenticated"], c["account"]), ("opened", "general", "ann", 0, None))
        self.assertNotIn("4111 1111", json.dumps(self.words(r["ticket"]))); a = self.out()[0]; self.assertEqual((a["To"], a["Subject"]), ("jean@example.com", "We have your request")); self.assertIn(r["ticket"], self.text(a)); self.assertIn("need a sign-in", self.text(a))
        self.m.desk.answer("ann", c["conv"], "Open the sale.\nPress Print.", MON + 60); b = self.out()[1]; self.assertEqual(b["Subject"], "LynkSupport answered your request"); self.assertIn("Press Print.", self.text(b)); self.assertEqual(self.S.get(c["conv"])["state"], "pending_customer")
        back = lambda text, **x: self.mail(text, to=b["Reply-To"], at=MON + 300, **x)
        self.assertEqual(back("It works, and copies?\n\nAnn wrote:\n> Press Print.")["state"], "landed"); self.assertEqual(self.words(r["ticket"])[-1], "It works, and copies?"); self.assertEqual(self.S.get(c["conv"])["state"], "in_progress")
        self.S.resolve(c["conv"], "ann", True); self.p.flow.tick("minutely", [], MON + 360) if hasattr(self.p.flow, "tick") else self.m.post(now=MON + 360); self.assertEqual(self.out()[-1]["Subject"], "Your request is solved"); n = len(self.out()); self.m.post(now=MON + 420); self.assertEqual(len(self.out()), n)
        self.assertEqual(back("I am away", headers={"Auto-Submitted": "auto-replied"})["state"], "nobody"); self.assertEqual(self.S.get(c["conv"])["state"], "resolved", "an automatic answer opens nothing again")
        back("Not solved"); self.assertEqual(self.S.get(c["conv"])["state"], "in_progress"); self.S.resolve(c["conv"], "ann", True); self.S.close(c["conv"], "ann"); back("Again"); self.assertNotEqual(self.conv(r["ticket"]), None)
        self.assertEqual(self.p.c.store.db.execute("select count(*) from convs").fetchone()[0], 2, "after it is closed a new ticket opens"); self.assertEqual(self.S.get(c["conv"])["state"], "closed")

    def test_a_question_written_down_for_somebody(self):
        with self.assertRaises(PermissionError): self.m.open_for("jean", "eva@example.com", "The lamp")
        self.assertEqual([self.m.open_for("ann", "not one", "x")["state"], self.m.open_for("ann", "eva@example.com", " ")["state"]], ["nobody", "empty"])
        r = self.m.open_for("ann", "Eva@Example.com", "How do I print?", "fr", MON); c = self.m._case(r["ticket"]); self.assertEqual((c["category"], c["authenticated"], c["language"], c["owner"]), ("general", 0, "fr", "ann")); self.assertEqual([m["To"] for m in self.out()], ["eva@example.com"])
        self.assertEqual(self.m.open_for("ann", "eva@example.com", "How do I print?", "fr", MON)["state"], "opened"); self.m.desk.answer("ann", c["conv"], "Press Print.", MON + 60); self.assertIn("Press Print.", self.text(self.out()[-1]))
        self.assertNotIn("eva@", json.dumps([e["payload"] for e in self.p.c.store.since("_support", 0)]))

    def test_each_address_has_its_desk_and_the_same_first_words_for_everybody(self):
        got = {to: self.m._case(self.mail(to=f"{to}@lynkomni.com", frm=to, **{"from": f"{to}@example.com"})["ticket"])["category"] for to in ("support", "billing", "privacy", "security", "accessibility")}
        self.assertEqual(got, {"support": "general", "billing": "billing", "privacy": "privacy", "security": "security", "accessibility": "general"})
        said = {self.text(m).replace(self.m._case(x)["case_id"], "") for m, x in zip(self.out(), [r[0] for r in self.p.c.store.db.execute("select case_id from convs order by created, rowid")])}; self.assertEqual(len(said), 1)
        for to in ("safety@lynkomni.com", "someone@example.com", ""): self.assertEqual(self.mail(to=to)["state"], "nobody", to)

    def test_nothing_about_an_account_is_said_to_an_email(self):
        r = self.mail("What is my balance?", to="billing@lynkomni.com"); self.S.register_agent("bo", "support_agent", "billing"); self.S.set_available("bo", True); cv = self.conv(r["ticket"]); self.S.take_from_queue("bo", cv)
        with self.assertRaises(PermissionError): self.S.agent_action(cv, "bo", "view_status")

    def test_the_number_joins_only_for_its_own_proven_sender(self):
        r = self.mail(); ref = r["ticket"]; self.assertEqual(self.mail("One more thing", subject=f"Re: {ref}")["state"], "joined")
        for x in ({"from": "kofi@example.com"}, {"proven": False}): self.assertEqual(self.mail("Tell me", subject=f"Re: {ref}", **x)["state"], "opened")
        self.assertEqual(len(self.words(ref)), 2); self.assertEqual(len([m for m in self.out() if m["Subject"] == "We have your request"]), 2, "a sender who is not proven gets no automatic answer")

    def test_twice_is_once_and_machines_are_set_aside_for_a_lead(self):
        self.mail(id="<x@example.com>"); self.assertEqual(self.mail(id="<x@example.com>")["state"], "again"); a = self.mail("Out of office", headers={"Auto-Submitted": "auto-replied"}); self.assertEqual((a["state"], a["why"]), ("aside", "automatic"))
        with self.assertRaises(PermissionError): self.m.aside("_support", "ann")
        self.S.register_agent("lea", "support_lead", "general"); self.assertEqual([x["text"] for x in self.m.aside("_support", "lea")], ["Out of office"]); self.assertEqual(self.m.make_ticket("_support", "lea", a["id"], MON)["state"], "opened"); self.assertEqual(self.m.aside("_support", "lea"), [])
        n = [self.mail(f"line {i}")["state"] for i in range(25)]; self.assertIn("aside", n); self.assertLessEqual(n.count("opened"), 20); self.m.tidy(now=MON + 31 * 86400); self.assertEqual(self.m.aside("_support", "lea"), [])

    def test_what_did_not_go_is_tried_again(self):
        r = self.mail(); self.door.down = True; self.m.desk.answer("ann", self.conv(r["ticket"]), "Press Print.", MON + 60); self.assertEqual(len(self.out()), 1); self.door.down = False; self.m.post(now=MON + 120); self.m.post(now=MON + 180); self.assertEqual(len(self.out()), 2)

    def test_an_account_holder_is_told_that_an_answer_waits_and_may_answer_by_email(self):
        d = self.m.desk; d.ask("eva", "general", "", "Help me", "en", None, "k1", MON); cv = d.mine("eva", lambda k: k)[0]["id"]; d.answer("ann", cv, "The secret word", MON + 60)
        line = [x for x in self.p.notifier.lines.values() if x["kind"] == "support_answered"]; self.assertEqual([x["person"] for x in line], ["eva"]); self.p.notifier.sender.deliver("email", "eva", "support_answered", "en"); m = self.out()[-1]
        self.assertNotIn("secret", self.text(m)); self.assertEqual(self.mail("Thank you", to=m["Reply-To"], at=MON + 300)["state"], "landed"); self.assertEqual(d.words(cv)[-1]["text"], "Thank you"); self.assertEqual(self.S.get(cv)["customer"], "eva")

    def test_a_file_is_checked_and_the_address_goes_when_it_is_over(self):
        r = self.mail(files=[("page.pdf", b"%PDF-1.7 sample"), ("run.exe", b"MZ\x90\x00")]); self.assertEqual(len(r["files"]), 2); self.assertEqual(r["files"][1], "refused"); cv = self.conv(r["ticket"])
        self.assertNotIn("jean@example.com", json.dumps([tuple(x) for t in ("convs", "cases", "support_mail", "support_phone", "support_phone_of") for x in self.p.c.store.db.execute(f"select * from {t}")]))
        self.assertNotIn("print a receipt", json.dumps([e["payload"] for e in self.p.c.store.of("_support", "support.audit")])); self.assertEqual(self.m.forget("Jean@Example.com"), 1); self.assertEqual(self.m.desk.words(cv), []); self.assertEqual(self.S.get(cv)["customer"], "forgotten")

    def test_a_helpers_file_goes_after_its_check(self):
        import hashlib; pdf = b"%PDF-1.7 sample"; r = self.mail(); cv = self.conv(r["ticket"]); A = self.p.attachments; ann = {"id": "ann", "side": "staff"}; A.start(cv, ann, "g1", "steps.pdf", len(pdf), hashlib.sha256(pdf).hexdigest()); self.assertEqual(len(self.out()), 1)
        A.put_all("g1", ann, pdf); self.m.post(now=MON + 60); self.assertEqual(len(self.out()), 2); self.assertEqual([x.get_filename() for x in self.out()[1].iter_attachments()], ["steps.pdf"])

    def test_a_business_is_reached_through_the_same_door(self):
        self.p.shared.set_role("kivu", "ama", "owner", "platform"); self.p.business.db.execute("insert into biz(lynkoid, username) values('kivu','kivu.fresh')"); self.p.own_help.start("kivu", "ama", "Ama", ["en"], "Help", "Shop", 0, MON)
        self.assertEqual(self.mail(to="Kivu <Kivu.Fresh+help@in.lynkomni.com>")["state"], "opened"); self.assertEqual(len(self.p.own_help.of("kivu").tickets), 1)


if __name__ == "__main__": unittest.main()
