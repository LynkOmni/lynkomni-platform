"""Visitors invited before the day (build section 13): the shared cases and the cloud side, with every time worked by hand."""
import json, os, unittest
from datetime import datetime, timezone

from core import visitors as V
from people.attendance import DAY
import tests.test_attendance as TA
from tools import visitors_vectors as VV

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda *p: open(os.path.join(ROOT, *p), encoding="utf-8").read()
T0 = 1_800_000_000.0 - 1_800_000_000.0 % DAY + 8 * 3600        # 08:00, Friday 15 January 2027
D = lambda n: datetime.fromtimestamp(T0 + n * DAY, tz=timezone.utc).date().isoformat()


class Shared(unittest.TestCase):
    def test_generated_files_are_fresh(self):
        self.assertEqual(read("ts/src/visitors.generated.ts"), VV.register()); self.assertEqual(json.loads(read("contract/vectors/visitors.v1.json")), json.loads(json.dumps(VV.cases())))


class Visits(unittest.TestCase):
    setUp0, person, sync, events = TA.AttendanceTests.setUp, TA.AttendanceTests.person, TA.AttendanceTests.sync, TA.AttendanceTests.events
    def setUp(self):
        self.setUp0(); self.v = self.p.visits; self.host, _ = self.person("A6F87399"); self.staff, _ = self.person("B7741205", name="Musa K.", contact="musa@example.org")
    def invite(self, by=None, names=("Ama Mensah",), first=0, last=0, start=600, end=720, **k): return self.v.invite(self.m, by or self.boss, self.place, list(names), self.host, D(first), D(last), start, end, now=T0, **k)
    def enter(self, code, at, dev="kiosk"): return self.v.enter(self.m, self.place, dev, code, now=at)
    def states(self, at=T0): return [x["state"] for x in self.v.expected(self.m, self.place, now=at)]
    def log(self): return json.dumps([list(r) for r in self.p.c.store.db.execute("select * from events").fetchall()])

    def test_what_staff_invite_waits_for_a_manager(self):
        a = self.invite(self.staff)[0]; self.assertEqual(self.states(), ["waiting"]); self.assertEqual(self.enter(a["code"], T0 + 2 * 3600), {"say": "ask"})
        with self.assertRaises(PermissionError): self.v.decide(self.m, a["id"], self.staff, True, now=T0)
        self.v.decide(self.m, a["id"], self.boss, True, now=T0); self.assertEqual(self.states(), ["expected"]); self.assertEqual(self.enter(a["code"], T0 + 2 * 3600)["say"], "ok")
        with self.assertRaises(ValueError): self.v.decide(self.m, a["id"], self.boss, False, now=T0)
        b = self.invite(self.staff)[0]; self.v.decide(self.m, b["id"], self.boss, False, now=T0); self.assertEqual(self.states(), ["expected", "refused"])
        self.assertEqual([e["payload"]["state"] for e in self.events("VisitPlanned")], ["waiting", "expected", "waiting", "refused"])
    def test_the_code_opens_only_its_own_time(self):
        c = self.invite(first=1, last=2)[0]["code"]; h = lambda d, m: T0 - 8 * 3600 + d * DAY + m * 60                 # 10:00 to 12:00, tomorrow and the day after
        self.assertEqual(self.enter(c, T0), {"say": "other_day", "from": D(1), "start": 600}); self.assertEqual(self.enter(c, h(1, 539))["say"], "early"); self.assertEqual(self.enter(c, h(1, 540))["say"], "ok")
        self.assertEqual([self.enter(c, h(2, 720))["say"], self.enter(c, h(2, 721))["say"], self.enter(c, h(3, 600))["say"]], ["ok", "ask", "ask"])
    def test_wrong_codes_pause_the_kiosk_and_say_nothing(self):
        c = self.invite()[0]["code"]; at = T0 + 2 * 3600; bad = "000000" if c != "000000" else "111111"
        self.assertEqual([self.enter(bad, at)["say"] for _ in range(5)], ["ask"] * 4 + ["pause"]); self.assertEqual(self.enter(c, at + 59)["say"], "pause"); self.assertEqual(self.enter(c, at + 1, "other")["say"], "ok"); self.assertEqual(self.enter(c, at + 60)["say"], "ok")
    def test_a_lost_code_stops_when_a_new_one_is_made_and_a_cancelled_visit_opens_nothing(self):
        a = self.invite()[0]; at = T0 + 2 * 3600; n = self.v.new_code(self.m, a["id"], self.host); self.assertEqual((self.enter(a["code"], at)["say"], self.enter(n, at)["say"]), ("ask", "ok"))
        with self.assertRaises(PermissionError): self.v.cancel(self.m, a["id"], self.staff, now=T0)
        self.v.cancel(self.m, a["id"], self.host, now=T0); self.assertEqual(self.enter(n, at)["say"], "ask")
        with self.assertRaises(ValueError): self.v.cancel(self.m, a["id"], self.host, now=T0)
    def test_the_paper_is_signed_once_for_each_version(self):
        with self.assertRaises(ValueError): self.invite(paper=True)
        with self.assertRaises(PermissionError): self.v.set_paper(self.m, self.staff, "Rules", "x")
        self.assertEqual([self.v.set_paper(self.m, self.boss, "House rules", "No photos."), self.v.set_paper(self.m, self.boss, " House rules", "No photos. ")], [1, 1])
        a = self.invite(paper=True, last=3)[0]; at = T0 + 2 * 3600; r = self.enter(a["code"], at); self.assertEqual(r["paper"]["text"], "No photos.")
        with self.assertRaisesRegex(ValueError, "paper"): self.v.arrive(self.m, a["id"], "v1", "official", now=at)
        self.v.set_paper(self.m, self.boss, "House rules", "No photos. No pets.")
        with self.assertRaisesRegex(ValueError, "read it again"): self.v.sign(self.m, a["id"], "Ama Mensah", r["paper"]["mark"], now=at)
        r = self.enter(a["code"], at); self.v.sign(self.m, a["id"], "Ama Mensah", r["paper"]["mark"], now=at); self.assertIsNone(self.enter(a["code"], at)["paper"]); self.assertEqual(self.v.expected(self.m, self.place, now=at)[0]["signed"], 2)
        self.assertNotIn("Mensah", self.log()); self.assertNotIn(a["code"], self.log())
    def come(self, a, visitor, document, at):
        """The kiosk's side: the cloud's answer and the sign-in the device writes."""
        wait = self.v.arrive(self.m, a["id"], visitor, document, now=at); self.box._emit("VisitorSignedIn", {"visitor_id": visitor, "place_id": self.place, "host_id": self.host, "id_document": document}); self.sync(now=at); return wait
    def inside(self): return [x["visitor_id"] for x in self.a.inside(self.m, self.place)["visitors"]]
    def test_in_and_out_and_back_the_next_day(self):
        from contract.tools.validate_contract import uuid7 as uuid4
        a = self.invite(last=1)[0]; at = T0 + 2 * 3600; x, y = uuid4(), uuid4(); self.assertFalse(self.come(a, x, "official", at)); self.assertEqual(self.inside(), [x]); self.assertEqual(self.states(at), ["inside"]); self.assertEqual(self.enter(a["code"], at)["say"], "inside")
        self.box._emit("VisitorSignedOut", {"visitor_id": x}); self.sync(now=at + 60); self.assertEqual((self.inside(), self.states(at)), ([], ["expected"])); self.assertFalse(self.come(a, y, "work", at + DAY)); self.assertEqual(self.inside(), [y])
    def test_a_name_to_check_and_no_id_document_wait_for_a_manager_and_the_visitor_is_not_told_why(self):
        from contract.tools.validate_contract import uuid7 as uuid4
        with self.assertRaises(PermissionError): self.v.names(self.m, self.staff)
        i = self.v.check_name(self.m, self.boss, "MENSAH, Ama", "Took a badge home in May", D(0)); at = T0 + 2 * 3600; a, b = self.invite(names=["Ama Mensah", "Kofi Boateng"]); self.assertNotIn("listed", json.dumps(self.enter(a["code"], at))); x, y = uuid4(), uuid4()
        self.assertTrue(self.come(a, x, "official", at)); self.assertTrue(self.come(b, y, "none", at)); self.assertEqual(self.inside(), [])
        self.a.decide_visitor(self.m, x, "allow", self.boss, now=at); self.a.decide_visitor(self.m, y, "refuse", self.boss, now=at); self.assertEqual(self.inside(), [x]); self.assertEqual(self.states(at), ["inside", "expected"])
        self.v.forget_name(self.m, self.boss, i); self.assertEqual(self.v.names(self.m, self.boss), []); self.assertNotIn("badge", json.dumps(self.p.c.store.db.execute("select value from pii_vault").fetchall()))
    def test_everything_is_forgotten_after_thirty_days(self):
        a = self.invite()[0]; self.v.check_name(self.m, self.boss, "Kofi", "x", D(0)); has = lambda: json.dumps(self.p.c.store.db.execute("select value from pii_vault").fetchall()); self.assertEqual(self.v.forget(T0 + 30 * DAY), 0); self.assertIn("Ama Mensah", has())
        self.assertEqual(self.v.forget(T0 + 31 * DAY), 1); self.assertNotIn("Ama Mensah", has()); self.assertEqual((self.v.forget(T0 + 365 * DAY), self.v.forget(T0 + 366 * DAY)), (0, 1)); self.assertNotIn("Kofi", has())
    def test_another_business_and_an_outsider_reach_nothing(self):
        a = self.invite()[0]
        for f in (lambda: self.v.cancel("other", a["id"], self.boss), lambda: self.v.expected("other", self.place)):
            with self.assertRaises(KeyError): f()
        with self.assertRaises(PermissionError): self.invite("nobody")


if __name__ == "__main__": unittest.main()
