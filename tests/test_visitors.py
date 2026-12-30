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
        self.assertEqual(read("ts/src/visitors.generated.ts"), VV.register()); self.assertEqual(json.loads(read("contract/vectors/visitors.v1.json")), json.loads(json.dumps({**VV.cases(), "more": VV.more()})))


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


class InFull(unittest.TestCase):
    """EVERY OPTION, piece 3: kinds and questions, coming every week, without an invitation, the list, corrections, deleting and parcels."""
    setUp0, person, sync, events, setUp, invite, enter, log, come, inside = TA.AttendanceTests.setUp, TA.AttendanceTests.person, TA.AttendanceTests.sync, TA.AttendanceTests.events, Visits.setUp, Visits.invite, Visits.enter, Visits.log, Visits.come, Visits.inside
    Q = [{"id": "a", "text": "Which company?", "type": "text", "must": True, "alert": ""}, {"id": "b", "text": "Are you well?", "type": "yes_no", "must": True, "alert": "no"}]
    def put(self, **k):
        d = self.v.settings(self.m); next(x for x in d["kinds"] if x["id"] == "contractor")["questions"] = self.Q; self.v.set_settings(self.m, self.boss, {**d, **k})
    def test_a_kind_has_its_questions_and_paper_and_an_answer_asks_for_a_manager(self):
        from contract.tools.validate_contract import uuid7 as uuid4
        with self.assertRaises(PermissionError): self.v.set_settings(self.m, self.staff, self.v.settings(self.m))
        self.put(); self.v.set_paper(self.m, self.boss, "Site rules", "Wear a helmet.", kind="contractor"); self.assertIsNone(self.v.paper(self.m)); at = T0 + 2 * 3600
        with self.assertRaisesRegex(ValueError, "kind"): self.invite(kind="spy")
        with self.assertRaisesRegex(ValueError, "answers"): self.invite(kind="contractor", answers={"b": "perhaps"})
        a = self.invite(kind="contractor", paper=True, answers={"a": "Sun Ltd"}, group="Roof team", tell=[self.staff], hosts=[self.person("C5550001", name="Lea M.", contact="lea@example.org")[0]])[0]; r = self.enter(a["code"], at); self.assertEqual(([q["id"] for q in r["questions"]], r["paper"]["title"]), (["b"], "Site rules")); self.v.sign(self.m, a["id"], "Ama Mensah", r["paper"]["mark"], now=at)
        with self.assertRaisesRegex(ValueError, "questions"): self.v.arrive(self.m, a["id"], "x", "official", now=at)
        with self.assertRaisesRegex(ValueError, "people"): self.v.arrive(self.m, a["id"], "x", "official", now=at, people=21, answers={"b": "yes"})
        x = uuid4(); self.assertTrue(self.v.arrive(self.m, a["id"], x, "official", now=at, people=2, answers={"b": "no", "a": "Moon", "z": "?"})); self.box._emit("VisitorSignedIn", {"visitor_id": x, "place_id": self.place, "host_id": self.host, "id_document": "official"}); self.sync(now=at); self.assertEqual(self.inside(), [])
        self.a.decide_visitor(self.m, x, "allow", self.boss, now=at); self.assertEqual([v["people"] for v in self.a.inside(self.m, self.place)["visitors"]], [2]); self.assertEqual(self.v.also(x), self.v._get(self.m, a["id"])["hosts"] + [self.staff])
        row = self.v.entries(self.m, self.boss, self.place)[0]; self.assertEqual((row["name"], row["answers"], row["state"], row["day"]), ("Ama Mensah", {"a": "Sun Ltd", "b": "no"}, "inside", D(0))); self.assertEqual(self.v.entries(self.m, self.staff, self.place)[0]["answers"], {})
        for w in ("Mensah", "Sun Ltd", "Roof team", "Are you well", a["code"]): self.assertNotIn(w, self.log())
    def test_every_week_on_the_same_day(self):
        c = self.invite(last=14, every=7)[0]["code"]; h = lambda d: T0 + 2 * 3600 + d * DAY; self.assertEqual([self.enter(c, h(d))["say"] for d in (0, 1, 7, 13, 14, 15)], ["ok", "other_day", "ok", "other_day", "ok", "ask"])
    def test_without_an_invitation_a_manager_is_always_asked_and_the_answer_never_tells_who_works_here(self):
        with self.assertRaises(PermissionError): self.v.walk_in(self.m, self.place, "Tom", "Musa", now=T0)
        with self.assertRaisesRegex(ValueError, "fallback"): self.put(walk_in=True)
        self.put(walk_in=True, fallback=self.host); a, b = self.v.walk_in(self.m, self.place, "Tom Okello", "musa", now=T0), self.v.walk_in(self.m, self.place, "Tom Okello", "Zed Nobody", now=T0); self.assertEqual({k for k in a}, {k for k in b}); host = lambda x: self.v._get(self.m, x["visit"])["host"]; self.assertEqual((host(a), host(b)), (self.staff, self.host))
        self.assertEqual({**a, "visit": 0, "code": 0}, {**b, "visit": 0, "code": 0}); self.assertEqual(self.v.expected(self.m, self.place, now=T0), []); self.assertTrue(self.v.arrive(self.m, a["visit"], "v1", "official", now=T0)); self.assertEqual(self.enter(a["code"], T0), {"say": "inside", "visit": a["visit"]}); self.assertEqual(self.v.leave(self.m, a["visit"]), "v1")
        self.assertEqual(self.v.forget(T0), 0); self.assertEqual(self.v.forget(T0 + DAY), 1)                             # Tom's second try, never finished, is gone the next day
    def test_the_list_a_correction_and_deleting_when_asked(self):
        from contract.tools.validate_contract import uuid7 as uuid4
        a = self.invite(names=["Ama Mensa"])[0]; at = T0 + 2 * 3600; x = uuid4(); self.come(a, x, "official", at); self.assertEqual(self.v.overdue(self.m, self.place, now=T0 + 4 * 3600), []); self.assertEqual(self.v.overdue(self.m, self.place, now=T0 + 4 * 3600 + 60), [x])    # until 12:00
        with self.assertRaises(ValueError): self.v.forget_visitor(self.m, self.boss, x)
        self.box._emit("VisitorSignedOut", {"visitor_id": x}); self.sync(now=at + 1800); e = lambda *k: self.v.entries(self.m, self.boss, self.place, *k); self.assertEqual([len(e("mensa a")), len(e("zz")), len(e("", D(1))), len(e("", D(0), "left"))], [1, 0, 0, 1])
        with self.assertRaises(PermissionError): self.v.fix(self.m, self.staff, x, {"name": "Ama Mensah", "why": "typed wrong"})
        with self.assertRaisesRegex(ValueError, "why"): self.v.fix(self.m, self.boss, x, {"name": "Ama Mensah", "why": ""})
        self.v.fix(self.m, self.boss, x, {"name": "Ama Mensah", "why": "typed wrong"}, now=at + 3600); r = e()[0]; self.assertEqual((r["name"], [w["name"] for w in r["was"]]), ("Ama Mensah", ["Ama Mensa"])); has = lambda: json.dumps(self.p.c.store.db.execute("select value from pii_vault").fetchall()); self.assertIn("Ama Mensa", has())
        self.v.forget_visitor(self.m, self.boss, x); self.assertNotIn("Ama Mensa", has()); self.assertEqual((e()[0]["name"], e()[0]["was"], len(e())), ("", [], 1)); self.assertEqual(self.enter(a["code"], at)["say"], "ask")
    def test_a_parcel_is_handed_over_once_with_a_name(self):
        with self.assertRaises(PermissionError): self.v.parcel(self.m, "nobody", self.place, self.host)
        i = self.v.parcel(self.m, self.staff, self.place, self.host, "Post office", now=T0); self.assertEqual([(p["from"], p["given"]) for p in self.v.parcels(self.m, self.staff, self.place)], [("Post office", None)])
        with self.assertRaises(ValueError): self.v.give_parcel(self.m, self.staff, i, " ")
        self.v.give_parcel(self.m, self.staff, i, "Eric", now=T0 + 60)
        with self.assertRaises(ValueError): self.v.give_parcel(self.m, self.staff, i, "Musa")
        self.assertEqual(self.v.parcels(self.m, self.staff, self.place)[0]["to"], "Eric"); self.assertEqual([self.v.forget(T0 + d * DAY) for d in (30, 32)], [0, 1]); self.assertEqual(self.v.parcels(self.m, self.staff, self.place), [])


if __name__ == "__main__": unittest.main()
