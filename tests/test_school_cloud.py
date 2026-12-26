"""LynkSchool in the cloud (section 9B): the two automations. Every expected figure is worked by hand beside it."""
import json, os, unittest, uuid
os.environ["LYNK_MODE"] = "sandbox"

from core import school as R
from services import tracking as TK

NOON = int(TK.epoch("2026-11-09T10:00:00Z"))          # a Monday, inside the day
NIGHT = int(TK.epoch("2026-11-09T23:30:00Z"))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Absence(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.p.business.create(self.m, "School", "shop", "XX", "USD", now=NOON)
        self.s = self.p.school
        self.s.guardian(self.m, "zoe", "nadia", way="push", lang="fr"); self.s.guardian(self.m, "zoe", "paul", limit="no_contact", way="email")
        self.s.guardian(self.m, "kai", "ivo", limit="no_records"); self.s.guardian(self.m, "kai", "mia", way="sms")

    def told(self, what=None): return [e["payload"] for e in self.p.c.store.of(self.m, "GuardianTold") if what in (None, e["payload"]["what"])]
    def alerts(self): return [e["payload"] for e in self.p.c.store.of(self.m, "AlertSent") if e["payload"]["kind"] == "learner_absent_nobody_told"]
    def reg(self, away, day="2026-11-09", part=1, now=NOON): return self.s.register(self.m, "4A", day, part, away, now=now)

    def test_each_allowed_guardian_is_told_once_by_their_own_way(self):
        self.reg(["zoe", "kai"]); self.reg(["kai", "zoe"])
        # zoe: nadia only, paul may not be contacted; kai: ivo (no records, but still told) by the bell, and mia by text: 3 words
        self.assertEqual(sorted((t["learner"], t["channel"], t["lang"]) for t in self.told()), [("kai", "bell", "en"), ("kai", "sms", "en"), ("zoe", "push", "fr")])
        self.assertTrue(all(t["held_until"] is None for t in self.told()))
        self.assertNotIn("paul", json.dumps([e["payload"] for t in ("LearnerAbsent", "GuardianTold", "AutomationRan") for e in self.p.c.store.of(self.m, t)]))
        self.reg(["zoe"], part=2); self.assertEqual(len(self.told()), 4, "the afternoon is its own session: one more for zoe")

    def test_a_mark_put_right_takes_back_a_held_word_or_tells_those_told(self):
        self.reg(["zoe"]); self.reg([], now=NOON + 600)
        self.assertEqual([t["what"] for t in self.told()], ["absent", "put_right"])
        self.reg(["kai"], now=NIGHT); self.assertEqual(sum(1 for t in self.told("absent") if t["held_until"]), 2)
        self.reg([], now=NIGHT + 60); self.assertEqual(len(self.told("put_right")), 1, "both held words were taken back, nobody hears twice")

    def test_a_learner_nobody_can_be_told_about_reaches_the_office_once(self):
        self.reg(["lea"]); self.reg(["lea"])
        self.assertEqual([a["detail"]["learners"] for a in self.alerts()], [["lea"]]); self.assertEqual(self.told(), [])

    def test_a_register_from_days_without_internet_keeps_its_own_day(self):
        self.reg(["zoe"], day="2026-11-06"); self.assertEqual([t["day"] for t in self.told()], ["2026-11-06"], "three days late is still told")
        self.reg(["zoe"], day="2026-11-05"); self.assertEqual(len(self.told()), 1, "four days late is not")

    def test_a_whole_school_away_fits_the_day(self):
        for c in range(60):
            for l in range(40): self.s.guardian(self.m, f"c{c}l{l}", f"g{c}-{l}", way="push")
        for c in range(60): self.s.register(self.m, f"c{c}", "2026-11-09", 1, [f"c{c}l{l}" for l in range(40)], now=NOON)
        self.assertEqual(len(self.told()), 2400, "60 classes of 40: 60 runs, far under the day's limit, and never paused as unusual")
        self.assertEqual(sum(1 for e in self.p.c.store.of(self.m, "AlertSent") if e["payload"]["kind"] == "automation_unusual"), 1, "the owner hears once that it is a lot")


class Families(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.p.business.create(self.m, "School", "shop", "XX", "USD", now=NOON); self.s = self.p.school
        self.s.guardian(self.m, "zoe", "nadia", way="push", lang="fr"); self.s.guardian(self.m, "sam", "nadia", way="push", lang="fr"); self.s.guardian(self.m, "zoe", "paul", limit="no_contact", way="email"); self.s.guardian(self.m, "kai", "ivo", limit="no_records")

    def told(self, what="note"): return [e["payload"] for e in self.p.c.store.of(self.m, "SchoolNoteTold") if e["payload"]["what"] == what]
    def calls(self): return [e["payload"]["detail"]["people"] for e in self.p.c.store.of(self.m, "AlertSent") if e["payload"]["kind"] == "school_urgent_unread"]

    def test_a_newsletter_reaches_each_person_once_and_waits_for_the_morning(self):
        self.s.note_out(self.m, "n1", "newsletter", ["zoe", "sam", "kai"], now=NIGHT); self.s.note_out(self.m, "n1", "newsletter", ["zoe"], now=NIGHT)
        self.assertEqual(sorted((t["channel"], t["lang"]) for t in self.told()), [("bell", "en"), ("push", "fr")], "nadia has two children and hears once; ivo by the bell; paul nothing")
        self.assertTrue(all(t["held_until"] > NIGHT for t in self.told())); self.assertNotIn("paul", json.dumps([e["payload"] for t in ("SchoolNoteOut", "SchoolNoteTold", "AutomationRan") for e in self.p.c.store.of(self.m, t)]))
        with self.assertRaises(ValueError): self.s.note_out(self.m, "n2", "gossip", ["zoe"], now=NOON)

    def test_an_urgent_message_never_waits_and_the_office_hears_once_whom_to_call(self):
        self.s.note_out(self.m, "u1", "urgent", ["zoe", "sam", "kai"], now=NIGHT)
        self.assertEqual(sorted((t["channel"], t["held_until"]) for t in self.told()), [("bell", None), ("bell", None), ("push", None)], "nadia by the bell and push, ivo by the bell")
        self.assertTrue(self.s.read(self.m, "u1", "nadia", now=NIGHT + 60)); self.assertFalse(self.s.read(self.m, "u1", "paul", now=NIGHT + 60))
        for t in (1799, 1860, 3600): self.p.flow.tick("minutely", [self.m], now=NIGHT + t)
        self.assertEqual(self.calls(), [["ivo"]], "after half an hour, once")

    def test_a_question_without_an_answer_is_reminded_once_near_its_day(self):
        self.s.form(self.m, "f1", "2026-11-13", ["zoe", "sam", "kai"]); self.s.answered(self.m, "f1", "zoe", "nadia")
        for d in range(6): self.p.flow.tick("daily", [self.m], now=NOON + d * 86400)
        q = self.told("question"); self.assertEqual([(t["learner"], t["channel"]) for t in q], [("sam", "push")], "ivo may not answer, nadia answered for zoe and not for sam")
        at = [e for e in self.p.c.store.of(self.m, "AutomationRan") if e["payload"].get("automation") == "school-form-reminder"]; self.assertLessEqual(len(at), 6)
        self.s.answered(self.m, "f1", "sam", "nadia"); self.p.flow.tick("daily", [self.m], now=NOON + 4 * 86400 + 60); self.assertEqual(len(self.told("question")), 1)


class Links(unittest.TestCase):
    def test_what_the_links_did_is_written_once_and_holds_no_learner(self):
        from services.platform import Platform
        p = Platform(); m = str(uuid.uuid4()); p.business.create(m, "School", "shop", "XX", "USD", now=NOON)
        told = [{"ref": "b1", "event": "FeeInvoiced", "refs": {"amount": 34500, "currency": "USD"}}, {"ref": "c1|1", "event": "ClassSynced", "refs": {"class": "4A", "learners": 25}},
                {"ref": "w1|l1|5", "event": "MarkProposed", "refs": {"class": "4A", "proposal": "ab" * 32}}, {"ref": "c1|d|1|24", "event": "LessonAttended", "refs": {"class": "4A", "present": 24, "absent": 0}}]
        self.assertEqual(p.school.linked(m, told), 4); self.assertEqual(p.school.linked(m, told), 0, "sent again, nothing twice")
        with open(os.path.join(ROOT, "contract", "event-payloads.v27.json"), encoding="utf-8") as f: C = json.load(f)
        types = C.get("events") or C
        for x in told:
            e = p.c.store.of(m, x["event"]); self.assertEqual(len(e), 1); self.assertEqual(set(e[0]["payload"]), set(types[x["event"]]["payload"]["required"]), "exactly what the contract asks for")
        for bad in ({"ref": "x", "event": "LessonAttended", "refs": {"class": "4A", "present": 1, "absent": 0, "learner": "zoe"}}, {"ref": "x", "event": "SaleRecorded", "refs": {}}, {"ref": "x", "event": "ClassSynced", "refs": {"class": "4A", "learners": 1.5}}):
            with self.assertRaises(ValueError): p.school.linked(m, [bad])


class Comments(unittest.TestCase):
    def test_the_parts_of_a_comment(self):
        sub = lambda n, bp, miss=(): {"subject": n, "bp": bp, "missing": list(miss)}
        c = R.comment_parts([sub("Maths", 7500), sub("Art", 9100), sub("Music", 7499), sub("French", 4999), sub("Sport", 5000), sub("Science", None, ["Lab"])], 20, 9500)
        self.assertEqual(c, {"strong": ["Art", "Maths"], "grow": ["French"], "here_bp": 9500, "missing": 1})
        self.assertIsNone(R.comment_parts([], 0, 0)["here_bp"])
        self.assertEqual(len(R.comment_parts([sub(str(i), 9000) for i in range(5)], 1, 1)["strong"]), 3)

    def test_same_as_the_screen(self):
        with open(os.path.join(ROOT, "contract", "vectors", "school-comment.v1.json"), encoding="utf-8") as f: cases = json.load(f)["cases"]
        for v in cases:
            self.assertEqual(R.comment_parts(*v["in"]), v["out"])

    def test_the_drafts_wait_for_the_teacher(self):
        from services.platform import Platform
        p = Platform(); m = str(uuid.uuid4()); p.business.create(m, "School", "shop", "XX", "USD", now=NOON)
        ask = {"class": "4A", "term": "t1", "cards": [{"learner": "zoe", "subjects": [{"subject": "Maths", "bp": 8000, "missing": []}], "sessions": 2, "here_bp": 10000}, {"learner": "lea", "subjects": [], "sessions": 0, "here_bp": None}]}
        p.billing.set_plan(m, "lynkschool", "max")
        self.assertEqual(p.flow.user_action(m, "report_comments_asked", ask, now=NOON), [], "off until the school switches it on")
        p.flow.set_on(m, "school-report-comment-drafts")
        r = p.flow.user_action(m, "report_comments_asked", ask, now=NOON)
        self.assertEqual([d["learner"] for d in r[0]["drafts"]], ["zoe"], "nothing is written about a learner with nothing to say")
        self.assertEqual(sum(d["automation"] == "school-report-comment-drafts" for d in p.flow.drafts(m)), 1)


if __name__ == "__main__":
    unittest.main()
