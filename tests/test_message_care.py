"""What keeps messages arriving (71.7, build section 13): one door for messages, emails that come back, leaving the news and the providers' reports."""
import gzip, io, json, unittest, zipfile
from services import message_care as MC
from services.emails import EmailDesk, SandboxEmailDoor
from services.platform import Platform

T, DAY = 1_800_000_000, 86400


def report(number, domain="notify.lynkomni.com", rows=((900, "pass", "fail", "192.0.2.1"),), until=T, who="Sample Mail"):
    body = "".join(f"<record><row><source_ip>{ip}</source_ip><count>{n}</count><policy_evaluated><disposition>none</disposition><dkim>{d}</dkim><spf>{s}</spf></policy_evaluated></row></record>" for n, d, s, ip in rows)
    return f"<?xml version=\"1.0\"?><feedback><report_metadata><org_name>{who}</org_name><report_id>{number}</report_id><date_range><begin>{until - DAY}</begin><end>{until}</end></date_range></report_metadata><policy_published><domain>{domain}</domain></policy_published>{body}</feedback>".encode()


class Care(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.c = self.p.message_care
    def log(self): return json.dumps([list(r) for r in self.p.c.store.db.execute("select * from events").fetchall()])

    def test_one_door_chooses_the_way_and_never_twice(self):
        a = lambda **k: self.c.ask("confirm_your_number", "ama", "ev1", now=T, **k)
        self.assertEqual(a(), {"state": "shown", "channels": ["bell", "push"]}, "the cheapest outside way is enough")
        self.assertEqual(a()["state"], "duplicate")
        self.p.notifier.used("ama", "email", T); self.assertEqual(self.c.ask("confirm_your_number", "ama", "ev2", now=T + 60)["channels"], ["bell", "email"], "the way they really use comes first")
        self.p.account.ways.email_bounced("ama", T); self.assertEqual(self.c.ask("confirm_your_number", "ama", "ev3", now=T + 120)["channels"], ["bell", "push"], "never to an email that comes back")
        with self.assertRaises(KeyError): self.c.ask("made_up", "ama", "ev4", now=T)
        self.assertNotIn("confirm_your_number\", \"person", self.log())

    def test_an_address_that_does_not_exist_stops_at_once_and_a_full_one_after_five(self):
        self.assertTrue(self.c.bounced("Ama@example.com ", MC.HARD, person="ama", now=T)); self.assertTrue(self.c.stopped("ama@example.com")); self.assertFalse(self.p.account.ways.reachable("ama"))
        self.assertFalse(self.c.bounced("ama@example.com", MC.HARD, now=T), "said once")
        self.assertEqual([self.c.bounced("kofi@example.com", "full", now=T + i * DAY) for i in range(5)], [False] * 4 + [True])
        self.assertEqual([self.c.bounced("esi@example.com", "full", now=T + i * 9 * DAY) for i in range(6)], [False] * 6, "five in 30 days: here never more than four")
        self.assertNotIn("example.com", self.log()); self.c.works("ama@example.com", "ama"); self.assertFalse(self.c.stopped("ama@example.com")); self.assertTrue(self.p.account.ways.reachable("ama"))

    def test_the_email_door_asks_first(self):
        door = SandboxEmailDoor(); desk = EmailDesk(door, lambda who: {"to": f"{who}@example.com", "word": "river"}, stopped=self.c.stopped)
        self.assertEqual(desk.send("ama", "new_sign_in", "en"), "sent"); self.c.bounced("ama@example.com", MC.HARD, now=T)
        self.assertEqual((desk.send("ama", "new_sign_in", "en"), len(door.sent), desk.held), ("came_back", 1, [("new_sign_in", "came_back")]))

    def test_who_asks_to_stop_is_off_at_once_and_the_consent_stays_as_proof(self):
        n = self.p.newsletter; r = n.subscribe("ama@example.com", "en", "GH", ["product"], True, now=T); n.confirm(r["mail"]["confirm_token"], now=T + 60); self.assertEqual(n.state("ama@example.com"), "confirmed")
        self.assertEqual(self.c.leave("AMA@example.com", "unwanted", now=T + 120), self.c.leave("nobody@example.com", "reply", now=T + 120), "the answer never tells who was on the list")
        self.assertEqual(n.state("ama@example.com"), "unsubscribed"); self.assertTrue(n.db.execute("select consent_id from newsletter where email='ama@example.com'").fetchone()[0])
        did = self.p.c.store.db.execute("select did from flow_runs where automation='unsubscribe-within-a-day'").fetchall(); self.assertEqual(len(did), 1); self.assertEqual(json.loads(did[0][0])["how"], "unwanted")
        with self.assertRaises(ValueError): self.c.leave("ama@example.com", "guess")

    def test_the_reports_count_once_and_staff_hear_once_and_once_more_when_over(self):
        z = io.BytesIO()
        with zipfile.ZipFile(z, "w") as f: f.writestr("r.xml", report("2", rows=((70, "pass", "pass", "192.0.2.1"), (30, "fail", "fail", "198.51.100.9"))))
        self.c.reports.files = [report("1"), report("1"), gzip.compress(report("1")), z.getvalue(), b"hello"]
        r = self.c.read(T); self.assertEqual(r["unread"], 1); self.assertEqual(r["alerts"], [{"domain": "notify.lynkomni.com", "what": "mail_proof", "over": False, "messages": 1000, "passed": 970}])         # 30 of 1,000 is 3%, above 2%
        self.assertIsNone(self.c.read(T + 60), "said once"); self.c.reports.files = [report("3", rows=((1000, "fail", "pass", "192.0.2.1"),), until=T + DAY)]
        self.assertEqual([(x["what"], x["over"]) for x in self.c.read(T + DAY)["alerts"]], [("mail_proof", True)])                                                     # 30 of 2,000 is 1.5%
        self.assertEqual([(x["what"], x["over"]) for x in self.c.read(T + 5 * DAY)["alerts"]], [("mail_silent", False)]); self.c.reports.said["news.lynkomni.com"] = "low"
        self.assertEqual([(x["domain"], x["what"]) for x in self.c.read(T + 5 * DAY)["alerts"]], [("news.lynkomni.com", "mail_reputation")])
        self.assertEqual([x["automation"] for x in self.p.flow.tick("daily", ["lynkomni"], T + 6 * DAY) if x["automation"] == "dmarc-reading"], []); self.assertEqual(len(self.p.c.store.of("lynkomni", "control.alert")), 4)

    def test_a_harmful_or_wrong_file_is_refused(self):
        for bad in (b"<!DOCTYPE feedback [<!ENTITY a 'x'>]>" + report("9"), report("9").replace(b"900", b"-9"), report("9").replace(b"900", b"9.5"), report("").replace(b"Sample Mail", b""), b"\x1f\x8bbroken", b"PK\x03\x04broken", gzip.compress(b" " * (MC.R["max_kb"] * 1024 + 1))):
            with self.assertRaises(ValueError): MC.read_report(bad)

    def test_a_sending_domain_is_judged_by_hand_worked_lines(self):
        self.assertEqual(MC.judge("d", 99, 0, T, T), [], "too few to judge"); self.assertEqual(MC.judge("d", 100, 98, T, T), [], "2% is the line itself"); self.assertEqual(MC.judge("d", 100, 97, T, T, "bad"), ["mail_proof", "mail_reputation"])
        self.assertEqual(MC.judge("d", 0, 0, None, T), [], "no report yet: the domain has not started")


if __name__ == "__main__":
    unittest.main()
