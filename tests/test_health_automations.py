"""The fifty automations of the health service (MED, section 9C; catalog/health-automations.v1.json). Invented people, medicines and
figures only. TST-001: every expected figure is worked by hand beside it."""
import datetime
import json
import os
import re
import unittest
import zoneinfo

os.environ["LYNK_MODE"] = "sandbox"

from core import health_automations as R
from services.flow import REGISTER
from services.platform import Platform

KGL = zoneinfo.ZoneInfo("Africa/Kigali")
H, D = 3600, 86400
MINE = {k: a for k, a in REGISTER.items() if a["area"] == "Health"}


def at(day, hour=9, minute=0, month=3):
    return int(datetime.datetime(2027, month, day, hour, minute, tzinfo=KGL).timestamp())


T0 = at(9)                                                     # Tuesday 9 March 2027, 09:00 in Kigali


class Rules(unittest.TestCase):
    def test_a_reminder_goes_once_for_each_step_and_never_after(self):
        s = [D, 2 * H]
        self.assertIsNone(R.step_due(T0 + D + 1, T0, s, []))
        self.assertEqual(R.step_due(T0 + D, T0, s, []), D)
        self.assertIsNone(R.step_due(T0 + 3 * H, T0, s, [D]))
        self.assertEqual(R.step_due(T0 + 2 * H, T0, s, [D]), 2 * H)
        self.assertEqual(R.step_due(T0 + H, T0, s, []), 2 * H, "booked an hour before: one reminder, not two")
        self.assertIsNone(R.step_due(T0, T0, s, []))

    def test_when_a_medicine_runs_out(self):
        self.assertFalse(R.runs_out(T0, 30, T0 + 25 * D - 1))                                           # 30 days less the last 5
        self.assertTrue(R.runs_out(T0, 30, T0 + 25 * D))
        self.assertFalse(R.runs_out(T0, None, T0 + 99 * D), "no length written: nothing is guessed")

    def test_an_unusual_rise(self):
        usual = {100 - 7 - i * 7: n for i, n in enumerate((2, 4, 3, 9))}                                # weeks of 2, 4, 3 and 9: the middle is (3 + 4) // 2 = 3
        self.assertIsNone(R.rise({**usual, 100: 6}, 100), "twice 3 is 6, and 6 is not more")
        self.assertEqual(R.rise({**usual, 100: 4, 94: 3}, 100), {"now": 7, "usual": 3})
        self.assertIsNone(R.rise({100: 4}, 100), "four is too few to ask about")
        self.assertEqual(R.rise({100: 5}, 100), {"now": 5, "usual": 0})

    def test_a_contribution_by_the_insurers_dates(self):
        self.assertEqual([R.cover_state(50, 10, d) for d in (42, 43, 49, 50, 51, 60, 61)], [None, ("due", 7), ("due", 1), None, ("late", 9), ("late", 0), ("ended", 0)])

    def test_small_groups_and_the_same_treatment(self):
        self.assertEqual([R.share(n) for n in (4, 5)], [None, 5])
        c = lambda r, m="M1", day=7: {"ref": r, "member": m, "code": "C1", "day": day}
        self.assertEqual(R.same_treatment([c("a"), c("b"), c("c", "M2"), c("d", day=8), c("a")]), [("a", "b")])


class Case(unittest.TestCase):
    def setUp(self):
        self.p = Platform()
        self.p.business.create("m-clinic", "North Clinic", "shop", "RW", "RWF", now=T0)
        self.h, self.a, self.f = self.p.health, self.p.health_auto, self.p.flow
        self.now = T0
        self.h.now = lambda: self.now
        self.place = self.h.open_place("m-clinic", "RW")
        for who, role in (("own", "owner"), ("cleo", "clinical_lead"), ("ama", "doctor"), ("nia", "nurse"), ("pia", "pharmacist"), ("lab", "laboratory"), ("rex", "reception"), ("bo", "billing"), ("com", "community"), ("pri", "privacy")):
            self.h.add_staff(self.place, who, role, "own", now=0)
        self.h.add_device(self.place, "tab", "staff", "own", now=0)
        self.n = 0
        self.ann, self.ben = self.person(), self.person()

    def person(self):
        p = f"d1-P{self.n + 1}"
        self.add("rex", "patient", {"ref": f"v-{self.n}"}, p)
        self.a.hears(self.a.ref(self.place, p), "sms", "rw", survey=True)
        return p

    def add(self, by, kind, d, p="", when=None):
        self.n += 1
        e = {"id": f"d1:{self.n}", "at": (when or self.now) // 60, "by": by, "p": p, "kind": kind, "d": d}
        self.assertEqual(self.h.take("tab", [e], now=self.now)["aside"], [])
        return e["id"]

    def ref(self, p):
        return self.a.ref(self.place, p)

    def clock(self, kind="hourly", now=None, who="m-clinic"):
        self.now = now or self.now
        return self.f.tick(kind, [who], now=self.now)

    def fact(self, kind, ref, **d):
        return self.a.fact(self.place, kind, ref, self.now, **d)

    def told(self, what=None, who="m-clinic"):
        return [e["payload"] for e in self.p.c.store.of(who, "HealthTold") if what in (None, e["payload"]["what"])]

    def tasks(self, kind, by="own", place=None):
        return [t for t in self.a.tasks(place or self.place, by, self.now) if t["kind"] == kind]

    def ran(self, aid, who="m-clinic"):
        return [r for r in self.f.history(who, 200) if r["automation"] == aid]

    def insurer(self):
        self.h.org_asks("ins", "insurer", "RW", T0 + 900 * D)
        for x in ("ann", "ben"):
            self.h.org_yes("ins", x)


class People(Case):
    def test_the_places_own_calendar_reminds_moves_and_calls_off(self):
        """The clinic's own appointment (kind appt): told at once, reminded a day before, moved without a second reminder, and called off."""
        when = at(11, 10) // 60                                # Thursday 10:00, as a minute
        a = self.add("rex", "appt", {"at": when, "minutes": 20, "who": "ama", "room": "1"}, self.ann)
        self.assertEqual([p["at"] for p in self.told("appointment")], [when * 60])
        self.assertEqual(self.h.coming("nobody"), [])
        b = self.add("rex", "appt", {"at": when + 60, "minutes": 20, "who": "ama", "room": "1", "moves": a}, self.ann)
        self.assertEqual([(f["ref"], f["at"]) for f in self.a._facts(self.place, "BookingMade")], [(b, (when + 60) * 60)])
        self.clock(now=at(10, 11))                             # a day before 11:00
        self.assertEqual(len(self.told("appointment")), 3, "booked, moved, and one reminder for the new time only")
        self.add("rex", "appt_off", {"appt": b, "why": "place"}, self.ann)
        self.assertEqual((len(self.told("appointment_off")), self.a._facts(self.place, "BookingMade"), self.a._facts(self.place, "BookingCancelled")), (1, [], []))
        self.clock(now=at(11, 9))
        self.assertEqual(len(self.told("appointment")), 3, "nobody is reminded of what was called off")
        c = self.add("rex", "appt", {"at": at(12) // 60, "minutes": 20, "who": "", "room": ""}, self.ben)
        self.now = at(12, 10)
        self.add("rex", "appt_off", {"appt": c, "why": "missed"}, self.ben)
        self.assertEqual(len(self.told("appointment_missed")), 1)
        self.assertEqual(self.told("appointment_off")[0].keys() & {"why", "who"}, set(), "never why")

    def test_an_appointment_called_off_on_another_tablet_first_is_never_told(self):
        """The two came together, the calling off first: nothing is booked."""
        i = [{"id": f"d1:{90 + n}", "at": self.now // 60, "by": "rex", "p": self.ann, "kind": k, "d": d} for n, (k, d) in enumerate((("appt_off", {"appt": "d1:91", "why": "person"}), ("appt", {"at": at(12) // 60, "minutes": 20, "who": "", "room": ""})))]
        self.assertEqual(self.h.take("tab", i, now=self.now)["aside"], [])
        self.assertEqual((self.a._facts(self.place, "BookingMade"), self.told("appointment")), ([], []))

    def test_reminders_a_day_and_two_hours_before_and_a_freed_place(self):
        when = at(11, 10)                                      # Thursday 10:00
        self.fact("BookingMade", "b1", who=self.ref(self.ann), at=when, ticket="A-K7M2QX")
        self.assertEqual([(t["ticket"], t["lang"]) for t in self.told("appointment")], [("A-K7M2QX", "rw")])
        self.clock(now=when - D - 60)
        self.assertEqual(len(self.told("appointment")), 1)
        for x in (when - D, when - D + H, when - 2 * H, when - H, when + H):
            self.clock(now=x)
        self.assertEqual(len(self.told("appointment")), 3)                                              # made, a day, two hours
        self.now = at(12)
        self.fact("WaitingForPlace", "w1", who=self.ref(self.ann), since=20)
        self.fact("WaitingForPlace", "w2", who=self.ref(self.ben), since=10)
        self.fact("BookingCancelled", "b2", at=at(13))
        self.clock()
        self.assertEqual([t["record"] for t in self.told("place_offered")], [self.ref(self.ben)], "who waited longest")
        self.clock(now=self.now + H)
        self.assertEqual(len(self.told("place_offered")), 1)

    def test_a_missed_visit(self):
        self.fact("VisitMissed", "b1", who=self.ref(self.ann), important=True)
        self.fact("VisitMissed", "b2", who=self.ref(self.ben), important=False)
        self.assertEqual(len(self.told("appointment_missed")), 2)
        self.clock(now=T0 + D - 1)
        self.assertEqual(self.tasks("missed_visit"), [])
        self.clock(now=T0 + D + H)
        self.assertEqual([t["record"] for t in self.tasks("missed_visit")], [self.ref(self.ann)])

    def test_somebody_who_booked_again_makes_no_task(self):
        self.fact("VisitMissed", "b1", who=self.ref(self.ann), important=True)
        self.fact("BookingMade", "b9", who=self.ref(self.ann), at=T0 + 5 * D)
        self.clock(now=T0 + D + H)
        self.assertEqual(self.tasks("missed_visit"), [])

    def test_a_date_for_mother_or_child(self):
        due = T0 + 10 * D
        self.fact("DateDue", "v1", who=self.ref(self.ann), at=due)
        for d in range(0, 18):
            self.clock("daily", T0 + d * D)
        self.assertEqual(len(self.told("visit_due")), 2)                                                # seven days and one day before
        self.assertEqual([t["made"] for t in self.tasks("date_passed", "com")], [due + 7 * D])

    def test_order_referral_delay_and_the_way_home(self):
        self.fact("OrderReady", "o1", who=self.ref(self.ann), way="collect")
        self.fact("OrderReady", "o2", who=self.ref(self.ann), way="delivered")
        self.fact("ReferralAccepted", "r1", who=self.ref(self.ann), at=T0 + 3 * D)
        self.assertEqual([t["what"] for t in self.told()], ["order_ready", "order_delivered", "referral_date"])
        today, tomorrow = at(9, 15), at(10, 15)
        self.fact("BookingMade", "b1", who=self.ref(self.ann), at=today)
        self.fact("BookingMade", "b2", who=self.ref(self.ben), at=tomorrow)
        self.fact("ClinicLate", "l1", minutes=14, day="2027-03-09")
        self.assertEqual(self.told("appointment_time"), [])
        self.fact("ClinicLate", "l2", minutes=40, day="2027-03-09")
        self.assertEqual([t["at"] for t in self.told("appointment_time")], [today + 2400])              # 40 minutes
        self.fact("HomeVisitOnWay", "h1", who=self.ref(self.ann), early=T0 + 600, late=T0 + 1800)
        self.assertEqual(self.a.arrival(self.place, "h1"), {"early": T0 + 600, "late": T0 + 1800})
        self.fact("HomeVisitStarted", "h1")
        self.assertIsNone(self.a.arrival(self.place, "h1"))

    def test_a_result_is_never_in_the_message_and_quiet_hours_are_kept(self):
        self.now = at(9, 23)
        o = self.add("ama", "order", {"test": "sugar", "urgent": False}, self.ann)
        self.add("lab", "result", {"order": o, "value": 51, "critical": False}, self.ann)
        t = self.told()
        self.assertEqual([(x["what"], x["record"]) for x in t], [("message_waiting", self.ref(self.ann))])
        self.assertGreater(t[0]["held_until"], self.now)

    def sent(self):
        return [(c, p, k, l) for c, p, k, l in self.p.notifier.sender.sent if k.startswith("health_")]

    def test_every_neutral_word_is_a_real_message_in_every_language(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        kinds = {k["id"] for k in json.load(open(os.path.join(root, "catalog", "messages.v1.json"), encoding="utf-8"))["kinds"]}
        folder = os.path.join(root, "web", "email", "i18n")
        for what in R.RULES["says"]:
            self.assertIn(f"health_{what}", kinds)
        for f in os.listdir(folder):
            words = json.load(open(os.path.join(folder, f), encoding="utf-8"))["texts"]
            for what in R.RULES["says"]:
                self.assertTrue(words.get(f"em_health_{what}"), f"{f} {what}")

    def test_a_message_goes_only_by_the_way_the_person_chose_and_waits_for_the_morning(self):
        self.a.hears(self.ref(self.ben), "email", "fr")
        self.fact("OrderReady", "o1", who=self.ref(self.ann), way="collect")
        self.fact("OrderReady", "o2", who=self.ref(self.ben), way="collect")
        self.assertEqual(self.sent(), [("text", self.ref(self.ann), "health_order_ready", "rw"), ("email", self.ref(self.ben), "health_order_ready", "fr")])
        self.now = at(9, 23)
        self.fact("OrderReady", "o3", who=self.ref(self.ann), way="collect")
        self.fact("HomeVisitOnWay", "h1", who=self.ref(self.ann), early=self.now + 600, late=self.now + 1800)
        self.clock("minutely", self.now + 60)
        self.assertEqual(len(self.sent()), 2, "nobody is woken")
        held = self.told("order_ready")[-1]["held_until"]
        self.clock("minutely", held - 1)
        self.assertEqual(len(self.sent()), 2)
        for x in (held, held + 60):
            self.clock("minutely", x)
        self.assertEqual([k for _, _, k, _ in self.sent()][2:], ["health_order_ready"], "once, and the visit of last night is not told in the morning")

    def test_an_erased_person_hears_nothing_more(self):
        self.now = at(9, 23)
        self.fact("OrderReady", "o1", who=self.ref(self.ann), way="collect")
        self.h.erase(self.place, self.ann, "own", "cleo", now=self.now)
        self.clock("minutely", at(10, 12))
        self.assertEqual(self.sent(), [])

    def test_a_survey_only_with_a_yes_and_never_after_a_sensitive_visit_or_a_death(self):
        self.f.set_on("m-clinic", "health-visit-survey")
        cat, dan, eve = self.person(), self.person(), self.person()
        self.a.hears(self.ref(dan), "sms", "rw")                                                        # no yes to surveys
        from core.health_cloud import CARE
        for p in (self.ann, self.ben, cat, dan, eve):
            self.add("ama", "seen", {}, p)
        self.add("ama", "note", {"text": "x", "topic": CARE["locked_topics"][0]}, self.ben)
        self.fact("Died", self.ref(cat))
        for h in (23, 24, 25, 60, 90):
            self.clock(now=T0 + h * H)
        self.assertEqual(sorted(t["record"] for t in self.told("survey")), sorted([self.ref(self.ann), self.ref(eve)]))

    def test_school_day_sponsor_and_shares(self):
        self.fact("SchoolDay", "s1", at=T0 + 9 * D, children=3)
        self.assertEqual(len(self.tasks("school_consent")), 1)
        self.assertEqual(self.told("consent_asked"), [], "a draft sends nothing")
        g = [self.ref(self.ann), self.ref(self.ben)]
        with self.assertRaises(PermissionError):
            self.a.school_ask(self.place, "rex", "s1", g, self.now)
        self.assertEqual(self.a.school_ask(self.place, "nia", "s1", g, self.now), 2)
        self.fact("SchoolAnswer", f"s1|{g[0]}", yes=True)
        self.assertEqual(self.a.school_ask(self.place, "nia", "s1", g, self.now + D), 1, "only who has not answered")
        self.fact("SchoolDone", "s1", given=1)
        self.assertEqual(self.a.school_counts(self.place, "s1"), {"yes": 1, "no": 0, "given": 1})

    def test_shared_access_ends_and_a_new_contact_is_passed_on(self):
        code = self.h.person_code(self.place, "rex", self.ann, now=self.now)
        self.h.link("acc-1", code, now=self.now)
        other = self.h.open_place("m-two", "RW")
        self.h.add_staff(other, "o2", "owner", "o2", now=0)
        self.h.share("acc-1", other, T0 + 10 * D, now=self.now)
        self.clock(now=T0 + 7 * D - H, who="m-two")
        self.assertEqual(self.told(who="acc-1"), [])
        for x in (0, H):
            self.clock(now=T0 + 7 * D + x, who="m-two")
        self.assertEqual([t["what"] for t in self.told(who="acc-1")], ["share_ending"])
        r = self.f.user_action("acc-1", "health_contact_changed", {"account": "acc-1"}, now=self.now)
        self.assertEqual(r[0]["places"], 1)
        self.assertEqual(self.tasks("contact_changed", "o2", other), [], "nothing before the person confirms")
        self.assertEqual(self.a.contact_send("acc-1", [other, "HP-none"], self.now), 1)
        self.assertEqual(len(self.tasks("contact_changed", "o2", other)), 1)


class Safety(Case):
    def test_a_danger_sign(self):
        self.add("nia", "signs", {"colour": "green"}, self.ben)
        self.assertEqual(self.tasks("danger_sign", "nia"), [])
        self.add("nia", "signs", {"colour": "red"}, self.ann)
        self.assertEqual([(t["record"], t["p"]) for t in self.tasks("danger_sign", "nia")], [(self.ref(self.ann), self.ann)])

    def critical(self):
        o = self.add("ama", "order", {"test": "potassium", "urgent": True}, self.ann)
        self.add("lab", "result", {"order": o, "value": 71, "critical": True}, self.ann)
        return o

    def calls(self):
        return [(e["payload"]["calls"], e["payload"]["role"]) for e in self.p.c.store.of("m-clinic", "HealthTask") if e["payload"]["kind"] == "critical_result"]

    def test_a_dangerous_result_calls_until_somebody_says_what_was_done(self):
        o = self.critical()
        for m in range(1, 16):
            self.clock("minutely", T0 + m * 60)
        self.assertEqual(self.calls(), [(1, "doctor"), (2, "doctor"), (3, "clinical_lead"), (4, "clinical_lead")])   # now, 5, 10 and 15 minutes
        self.assertEqual(self.told(), [], "the person hears it from a person")
        with self.assertRaisesRegex(PermissionError, "answer"):
            self.a.finish(self.place, "ama", self.tasks("critical_result", "ama")[0]["id"], "Seen", self.now)
        self.add("ama", "answered", {"order": o, "what": "going"}, self.ann)
        q = self.a._quiet()
        self.clock("minutely", T0 + 15 * 60 + (q - 1) * 60)
        self.assertEqual(len(self.calls()), 4)
        self.clock("minutely", T0 + 15 * 60 + q * 60)
        self.assertEqual(len(self.calls()), 5, "going is not done")
        self.add("ama", "answered", {"order": o, "what": "done", "note": "Seen"}, self.ann)
        self.clock("minutely", self.now + H)
        self.assertEqual((len(self.calls()), [t["what"] for t in self.told()]), (5, ["message_waiting"]))

    def test_a_result_and_its_answer_from_a_tablet_that_was_offline_ring_nobody(self):
        o = self.add("ama", "order", {"test": "potassium", "urgent": True}, self.ann)
        m = self.now // 60
        self.h.take("tab", [{"id": "d1:900", "at": m, "by": "lab", "p": self.ann, "kind": "result", "d": {"order": o, "value": 71, "critical": True}},
                            {"id": "d1:901", "at": m, "by": "ama", "p": self.ann, "kind": "answered", "d": {"order": o, "what": "done", "note": "Seen"}}], now=self.now)
        self.assertEqual(self.calls(), [])

    def test_the_safety_ones_cannot_be_switched_off_or_limited(self):
        on = [k for k, a in MINE.items() if a.get("always_on")]
        self.assertEqual(sorted(on), sorted(R.RULES["always_on"]))
        self.assertEqual({k for k, a in REGISTER.items() if a.get("always_on")}, set(on))
        self.f.set_off("m-clinic", "health-critical-result")
        self.critical()
        self.assertEqual(len(self.calls()), 1)

    def test_a_follower_that_fails_is_tried_again_and_the_record_is_kept(self):
        real, self.a.f = self.a.f, None                        # the automations are broken for a moment
        try:
            with self.assertLogs("lynkomni.health", "ERROR") as log:
                self.critical()
        finally:
            self.a.f = real
        self.assertNotIn("potassium", " ".join(log.output))
        self.assertEqual(self.calls(), [])
        self.clock("minutely", T0 + 60)
        self.assertEqual(len(self.calls()), 1)
        self.assertEqual(self.h.db.execute("select count(*) from hc_fresh").fetchone()[0], 0)

    def test_a_held_batch_names_everybody_who_still_has_it(self):
        far = (T0 + 400 * D) // 60
        self.add("pia", "batch", {"item": "Sample A", "batch": "B1", "expiry": far, "qty": 100})
        cat = self.person()
        for p in (self.ann, self.ben, cat):
            rx = self.add("ama", "rx", {"item": "Sample A", "qty": 10, "warned": [], "reason": None}, p)
            self.add("pia", "dispensed", {"rx": rx, "item": "Sample A", "batch": "B1", "qty": 10}, p)
            if p == self.ben:
                self.add("pia", "unpacked", {"rx": rx, "item": "Sample A", "batch": "B1", "qty": 10}, p)
        self.add("pia", "hold", {"batch": "B1", "why": "recall"})
        t, = self.tasks("reach_people", "pia")
        self.assertEqual(t["people"], sorted([self.ann, cat]), "Ben brought it all back")

    def test_a_fridge_an_incident_and_a_lost_line(self):
        self.fact("FridgeAlarm", "f1", batches=["B1", "B2"])
        self.clock("minutely", T0 + 299)
        self.assertEqual([t["calls"] for t in self.tasks("fridge_alarm", "pia")], [1])
        self.clock("minutely", T0 + 300)
        t, = self.tasks("fridge_alarm", "pia")
        self.assertEqual((t["calls"], t["batches"]), (2, ["B1", "B2"]))
        with self.assertRaisesRegex(ValueError, "note"):
            self.a.finish(self.place, "pia", t["id"], " ", self.now)
        self.a.finish(self.place, "pia", t["id"], "Moved to the second fridge", self.now)
        self.clock("minutely", T0 + H)
        self.assertEqual(self.tasks("fridge_alarm", "pia"), [])
        self.fact("SafetyIncident", "i1", owner="cleo")
        self.assertEqual([(x["due"], len(x["evidence"])) for x in self.tasks("safety_incident", "cleo")], [(self.now + 3 * D, 3)])
        self.fact("SiteOffline", "x1", keeper="tab", works=["queue", "notes"])
        self.assertEqual(self.tasks("site_offline")[0]["keeper"], "tab")


class Inside(Case):
    def test_a_refill_is_a_draft_five_days_before_the_end(self):
        rx = self.add("ama", "rx", {"item": "Sample A", "qty": 30, "days": 30, "warned": [], "reason": None}, self.ann)
        self.add("pia", "dispensed", {"rx": rx, "item": "Sample A", "batch": "B1", "qty": 30}, self.ann)
        self.clock("daily", T0 + 24 * D)
        self.assertEqual(self.tasks("refill", "pia"), [])
        for d in (25, 26):
            self.clock("daily", T0 + d * D)
        self.assertEqual([t["item"] for t in self.tasks("refill", "pia")], ["Sample A"])

    def test_stock_under_its_level(self):
        m = lambda d: (T0 + d * D) // 60
        self.add("pia", "level", {"item": "Sample A", "min": 50, "up_to": 200})
        self.add("pia", "batch", {"item": "Sample A", "batch": "B1", "expiry": m(400), "qty": 60})
        self.clock("daily")
        self.assertEqual(self.tasks("order_stock", "pia"), [])
        self.add("pia", "written_off", {"batch": "B1", "qty": 15, "why": "broken"})
        self.add("pia", "batch", {"item": "Sample A", "batch": "B2", "expiry": m(0), "qty": 500})
        self.clock("daily", T0 + D)
        self.assertEqual(self.tasks("order_stock", "pia")[0]["lines"], [{"item": "Sample A", "qty": 155}])       # 200 less (60 less 15); the ended batch does not count

    def test_beds_and_going_home(self):
        self.fact("BedWanted", self.ref(self.ann), since=20)
        self.fact("BedWanted", self.ref(self.ben), since=10)
        self.add("nia", "bed_clean", {"bed": "W1"})
        self.assertEqual([t["record"] for t in self.tasks("give_bed")], [self.ref(self.ben)])
        self.add("ama", "rx", {"item": "Sample A", "qty": 5, "warned": [], "reason": None}, self.ann)
        bill = self.add("bo", "bill", {"cents": 9000, "code": "C1"}, self.ann)
        self.add("bo", "cash", {"bill": bill, "cents": 4000}, self.ann)
        self.add("ama", "ward_may_leave", {}, self.ann)
        t, = self.tasks("going_home")
        self.assertEqual((t["medicines"], t["tests"], t["owed_cents"]), (1, 0, 5000))
        self.add("nia", "discharged", {}, self.ann)
        self.assertEqual((len(self.tasks("book_follow_up", "rex")), self.told("follow_up")), (1, []), "no yes, no word to the family")

    def test_licences_stop_only_their_own_task(self):
        end = T0 + 40 * D
        self.fact("Expires", "ama", what="licence", ends=end, stops="prescribe")
        for d in range(0, 41):
            self.clock("daily", T0 + d * D)
        made = [e["payload"]["kind"] for e in self.p.c.store.of("m-clinic", "HealthTask")]
        self.assertEqual(made.count("stopped"), 1)
        self.assertEqual(len(self.ran("health-licence-expires")), 4)                                    # 60 at once (40 days left), 30, 7 and the end
        self.assertEqual((self.a.may(self.place, "ama", "prescribe", end - 1), self.a.may(self.place, "ama", "prescribe", end), self.a.may(self.place, "ama", "note", end)), (True, False, True))

    def test_staff_new_absent_queue_service_delivery(self):
        self.fact("StaffNew", "zoe", licence_ok=True, training_ok=False, role="nurse")
        self.assertEqual((self.tasks("give_access"), self.tasks("staff_incomplete")[0]["lack"]), ([], ["training_ok"]))
        with self.assertRaises(PermissionError):
            self.a.give_access(self.place, "own", "zoe", self.now)
        self.now += 60
        self.fact("StaffNew", "zoe", licence_ok=True, training_ok=True, role="nurse")
        self.assertEqual((len(self.tasks("give_access")), self.tasks("staff_incomplete")), (1, []))
        self.assertIsNone(self.h.role_at(self.place, "zoe", self.now), "only the owner gives access")
        with self.assertRaises(PermissionError):
            self.a.give_access(self.place, "nia", "zoe", self.now)
        self.a.give_access(self.place, "own", "zoe", self.now)
        self.assertEqual(self.h.role_at(self.place, "zoe", self.now), "nurse")
        self.fact("StaffFree", "zoe", role="nurse", day="d1")
        self.fact("StaffFree", "pia", role="pharmacist", day="d1")
        self.fact("StaffAbsent", "nia", role="nurse", day="d1", bookings=6)
        t, = self.tasks("find_cover")
        self.assertEqual((t["free"], t["bookings"]), (["zoe"], 6))
        for n in (20, 21):
            self.f.metric("health_waiting", "m-clinic", {"place": self.place, "waiting": n, "limit": 20}, f"h{n}", now=self.now)
        self.assertEqual([x["waiting"] for x in self.tasks("open_desk")], [21])
        self.fact("EquipmentDue", "e1", at=T0 + 5 * D, spare="e2")
        self.fact("DeliveryArrived", "s1", supplier="sup", lines=[{"item": "Sample A", "batch": "B9", "qty": 40}])
        self.assertEqual((self.tasks("engineer_visit")[0]["spare"], len(self.tasks("receive_stock", "pia")[0]["lines"])), ("e2", 1))
        self.fact("InspectionDue", "fire", at=T0 + 7 * D)
        self.clock("daily")
        self.assertEqual(len(self.tasks("book_inspection")), 1)

    def test_a_visit_without_a_bill_is_drafted_once(self):
        self.add("rex", "arrived", {}, self.ann)
        self.add("ama", "seen", {}, self.ann)
        self.add("ama", "seen", {}, self.ann)
        self.assertEqual(len(self.tasks("visit_bill", "bo")), 1)
        self.add("rex", "arrived", {}, self.ben)
        self.add("bo", "bill", {"cents": 100, "code": "C1"}, self.ben)
        self.add("ama", "seen", {}, self.ben)
        self.assertEqual(len(self.tasks("visit_bill", "bo")), 1)

    def test_counts_for_the_ministry_the_owner_and_a_sponsor(self):
        self.now = at(28, 9, month=2)
        self.add("rex", "arrived", {}, self.ann)
        self.now = at(9)
        for p in (self.ann, self.ben):
            self.add("rex", "arrived", {}, p)
        self.add("nia", "signs", {"colour": "red"}, self.ann)
        self.add("bo", "bill", {"cents": 900, "code": "C1"}, self.ann)
        self.add("bo", "cash", {"cents": 400}, self.ann)
        for i, n in enumerate((3, 4)):
            self.fact("Sponsored", f"x{i}", sponsor="sp1", visits=n)
        self.fact("Sponsored", "x9", sponsor="sp2", visits=4)
        self.clock("daily", at(31))
        self.assertEqual(self.tasks("ministry_return"), [])
        self.clock("daily", at(1, month=4))
        t, = self.tasks("ministry_return")
        self.assertEqual((t["record"], t["visits"], t["vaccines"], t["red"]), ("2027-03", 2, 0, 1), "February's visit is not March's")
        o, = self.tasks("month_summary")
        self.assertEqual((o["billed_cents"], o["cash_cents"], o["staff"]), (900, 400, 10))
        self.assertEqual(sorted((s["record"], s["visits"]) for s in self.tasks("sponsor_report")), [("sp1|2027-03", 7), ("sp2|2027-03", None)])

    def test_please_check_a_rise_and_odd_looks(self):
        day = T0 // D
        for i in range(6):
            self.fact("DiseaseCount", f"c{i}", code="S1", day=day - i, n=1)
        for i in range(3):
            self.add("nia", "look", {}, (self.ann, self.ben, self.person())[i])
        self.add("ama", "look", {}, self.ann)
        self.add("rex", "look", {}, self.ann)
        self.clock("daily", T0 + D)
        self.assertEqual([(t["this_week"], t["usual"]) for t in self.tasks("unusual_rise", "cleo")], [(6, 0)])
        self.assertEqual([(t["by"], t["records"]) for t in self.tasks("please_check_looks", "pri")], [("nia", 3)])
        self.assertEqual(self.tasks("please_check_looks", "nia"), [], "never shown to the person it is about")
        for i in range(3):
            self.add("cleo", "look", {}, (self.ann, self.ben, self.person())[i], when=T0 + D)
        self.clock("daily", T0 + 2 * D)
        self.assertEqual(([t["by"] for t in self.tasks("please_check_looks", "cleo")], sorted(t["by"] for t in self.tasks("please_check_looks", "pri"))), (["nia"], ["cleo", "nia"]))

    def test_referrals_and_who_has_not_come(self):
        a = self.add("ama", "referral", {"to": "HP-x", "why": "x"}, self.ann)
        b = self.add("ama", "referral", {"to": "HP-x", "why": "x"}, self.ben)
        self.add("ama", "referral_closed", {"id": b}, self.ben)
        self.add("nia", "field", {"field": "conditions", "value": ["Sample"], "on": []}, self.ann)
        self.add("rex", "arrived", {}, self.ann)
        self.add("rex", "arrived", {}, self.ben)
        self.clock("daily", T0 + 13 * D)
        self.assertEqual(self.tasks("referral_waits", "ama"), [])
        self.clock("daily", T0 + 14 * D)
        self.assertEqual([t["record"] for t in self.tasks("referral_waits", "ama")], [a])
        self.clock("daily", T0 + 179 * D)
        self.assertEqual(self.tasks("recall_list", "nia"), [])
        for d in (180, 181):
            self.clock("daily", T0 + d * D)
        self.assertEqual([t["p"] for t in self.tasks("recall_list", "nia")], [self.ann])


class Cover(Case):
    def setUp(self):
        super().setUp()
        self.insurer()
        self.member = self.a.ref("ins", "member", "M-1")
        self.a.hears(self.member, "email", "fr")

    def claim(self, i, day=20000):
        self.h.send(self.place, "claim", "ins", {"id": i, "member": "M-1", "code": "C1", "day": day, "cents": 5000}, now=self.now)

    def test_a_claim_from_sending_to_the_money(self):
        for i, d in (("K1", 1), ("K2", 2), ("K3", 3)):
            self.claim(i, d)
        self.h.answer("ins", "claim", "K1", self.place, "asked", {"why": "The care note", "by": "ines"}, now=self.now)
        self.assertEqual([t["needs"] for t in self.tasks("claim_needs", "bo")], ["The care note"])
        self.assertEqual(self.told(), [])
        self.h.answer("ins", "claim", "K2", self.place, "refused", {"why": "Not in this plan", "by": "ines"}, now=self.now)
        self.assertEqual([t["why"] for t in self.tasks("claim_refused", "bo")], ["Not in this plan"])
        self.h.answer("ins", "claim", "K3", self.place, "approved", {"pays": 4000, "by": "ines"}, now=self.now)
        self.assertEqual([(t["record"], t["cents"]) for t in self.tasks("books_line", "bo")], [("K3", 4000)])
        self.assertEqual([(t["what"], t["record"]) for t in self.told()], [("message_waiting", self.member)] * 2)

    def test_the_insurers_payment_agrees_or_becomes_a_task(self):
        self.claim("K1")
        self.h.answer("ins", "claim", "K1", self.place, "approved", {"pays": 4000, "by": "ines"}, now=self.now)
        run = self.h.prepare_pay("ins", self.place, "ines", now=self.now)
        self.fact("PaymentNotice", run["ref"], cents=4000)
        self.assertEqual(self.tasks("payment_differs", "bo"), [])
        self.now += 60
        self.fact("PaymentNotice", run["ref"], cents=3900)
        self.fact("PaymentNotice", "unknown", cents=100)
        self.assertEqual(sorted((t["difference_cents"], t["known"]) for t in self.tasks("payment_differs", "bo")), [(-100, True), (100, False)])

    def test_the_same_treatment_twice_and_an_approval_that_waits(self):
        self.claim("K1")
        self.claim("K2")
        self.claim("K3", 20001)
        self.h.send(self.place, "approval", "ins", {"id": "A1", "member": "M-1", "code": "C1", "cents": 100, "emergency": False}, now=self.now)
        for k in ("daily", "hourly"):
            self.clock(k, T0 + 2 * H, "ins")
        t, = self.tasks("same_treatment", "ines", "ins")
        self.assertEqual(t["claims"], [f"K1|{self.place}", f"K2|{self.place}"])
        self.assertEqual(self.tasks("approval_waits", "ines", "ins"), [])
        self.clock("hourly", T0 + D, "ins")
        self.assertEqual(len(self.tasks("approval_waits", "ines", "ins")), 1)
        self.assertEqual(self.h._letter("claim", "K2", self.place, "ins")["state"], "sent", "nothing is refused by itself")

    def test_contribution_limit_renewal_network_and_employer(self):
        d = T0 // D
        self.fact("Contribution", "c1", who=self.member, due=d + 10, grace_days=10)
        for i in range(0, 25):
            self.clock("daily", T0 + i * D)
        self.assertEqual((len(self.told("cover_due")), len(self.told("cover_late"))), (2, 3))            # 7 and 1 day before; the first day late, one day left, and the end of the grace
        self.fact("CoverLimit", "l1", who=self.member, used=79_999, limit=100_000)
        self.assertEqual(self.told("cover_limit"), [])
        self.now += 60
        self.fact("CoverLimit", "l1", who=self.member, used=80_000, limit=100_000)
        self.assertEqual(len(self.told("cover_limit")), 1)
        base = self.now
        self.fact("CoverRenewal", "r1", who=self.member, ends=base + 31 * D, cents=100, currency="RWF")
        self.fact("NetworkLicence", "n1", ends=base + 8 * D, insurer="ins")
        for i in (1, 2, 3):
            self.clock("daily", base + i * D)
        self.assertEqual(len(self.told("cover_renewal")), 1)
        self.assertEqual((len(self.tasks("network_licence")), len(self.tasks("network_licence", "ines", "ins"))), (1, 1))
        self.fact("EmployerChange", "e1", insurer="ins", change="add")
        self.assertEqual([t["change"] for t in self.tasks("employer_change", "ines", "ins")], ["add"])


class Private(Case):
    def test_fifty_and_each_has_its_own_handler(self):
        self.assertEqual(len(MINE), 50)
        self.assertEqual(len({a["implemented_by"] for a in MINE.values()}), 50)
        for k in MINE:
            self.assertIn(k, self.f.handlers)

    def test_a_large_hospital_is_not_cut_off_or_paused(self):
        self.assertEqual(self.f.daily_limit("m-clinic", "health-visit-bill"), 20_000)
        with self.assertRaises(ValueError):
            self.f.configure("m-clinic", "health-visit-bill", "own", daily_limit=20_001)
        for i in range(40):
            self.now += 60
            self.fact("OrderReady", f"o{i}", who=self.ref(self.ann), way="collect")
        self.assertEqual(len(self.ran("health-order-ready")), 40, "a busy first day is not unusual")

    def test_every_task_has_its_words_on_the_screens(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        read = lambda *p: open(os.path.join(root, *p), encoding="utf-8").read()
        src, ts = read("services", "health_automations.py"), read("ts", "src", "medtodo.ts")
        mine = set(re.findall(r's\.task\([^\n]*?, "([a-z_]+)", "', src)) | set(re.findall(r'"health-[a-z-]+", "([a-z_]+)", "owner"\)', src)) | set(re.findall(r'health_auto\.task\([^\n]*?, "([a-z_]+)", "', read("services", "health.py")))
        shown = dict(re.findall(r'(\w+): "(td_\w+)"', ts))
        self.assertEqual(mine - {"critical_result"}, set(shown), "a dangerous result has its own card")
        self.assertLessEqual(set(shown.values()), set(json.loads(read("web", "todo", "strings.en.json"))))

    def test_no_event_says_who_or_what(self):
        o = self.add("ama", "order", {"test": "potassium", "urgent": True}, self.ann)
        self.add("lab", "result", {"order": o, "value": 71, "critical": True}, self.ann)
        self.add("pia", "level", {"item": "Sample A", "min": 50, "up_to": 200})
        self.add("rex", "arrived", {}, self.ann)
        self.add("ama", "seen", {}, self.ann)
        self.clock("daily")
        said = json.dumps(self.p.c.store.since("m-clinic", 0), default=str)
        kept = "".join(str(r) for t in ("ha_tasks", "ha_facts", "hc_fresh") for r in self.a.db.execute(f"select * from {t}"))
        for w in ("potassium", "Sample A", self.ann, "v-0"):
            self.assertNotIn(w, said)
            self.assertNotIn(w, kept)

    def test_a_fact_takes_only_the_registers_fields_and_no_free_words(self):
        for kind, d in (("Diagnosed", {}), ("BookingMade", {"who": "R1", "illness": "x"}), ("BookingMade", {"who": "Ann from the market"}), ("CoverLimit", {"used": 1.5})):
            with self.assertRaises(ValueError):
                self.fact(kind, "x", **d)
        with self.assertRaises(ValueError):
            self.a._tell("m-clinic", self.ref(self.ann), "your_result", "health-result-released", T0)

    def test_people_see_only_their_own_roles_tasks_and_strangers_none(self):
        self.fact("FridgeAlarm", "f1", batches=["B1"])
        self.assertEqual(self.tasks("fridge_alarm", "rex"), [])
        self.assertEqual(len(self.tasks("fridge_alarm", "cleo")), 1)
        with self.assertRaises(PermissionError):
            self.a.tasks(self.place, "nobody", self.now)

    def test_an_erased_record_leaves_no_task(self):
        self.add("nia", "signs", {"colour": "red"}, self.ann)
        self.assertEqual(len(self.tasks("danger_sign")), 1)
        old = self.ref(self.ann)
        self.h.erase(self.place, self.ann, "own", "cleo", now=self.now)
        self.assertEqual(self.tasks("danger_sign"), [])
        self.assertEqual(self.a.db.execute("select count(*) from ha_ways where ref=?", (old,)).fetchone()[0], 0)

    def test_nobody_is_told_who_chose_no_way(self):
        self.fact("BookingMade", "b1", who="R-nobody", at=T0 + D)
        self.assertEqual(self.told(), [])


if __name__ == "__main__":
    unittest.main()
