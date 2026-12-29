"""LynkJobs for the person in the cloud and its links (section 8B; services/job_links.py, core/jobseek.py)."""
import hashlib
import json
import os
import subprocess
import sys
import unittest
from unittest import mock

from tests import test_jobs_cloud as C

DAY, ROOT, T0 = C.DAY, C.ROOT, C.T0

P = {"name": "Amina Keza", "school": "", "skills": ["Baking"], "langs": ["en"], "note": "", "country": "RW", "spot": {"lat": -1_940_000, "lon": 30_060_000}, "far": 5000, "kinds": [], "remote": False, "pay": None, "from": None, "hours": None, "permits": ["RW"], "access": [], "open": "checked_employers", "hide": [], "worksAt": None}
AT = int(T0 + DAY)


class Links(unittest.TestCase):
    opened, act, told = C.Cloud.opened, C.Cloud.act, C.Cloud.told
    def setUp(self): C.Cloud.setUp(self); self.l = self.p.job_links
    def raw(self): return "".join(str(tuple(r)) for t in ("jobs_seek", "jobs_rated", "jobs_link") for r in self.l.db.execute(f"select * from {t}"))

    def offered(self, who="amina", yes=None):
        """An application that reached an approved offer of 500.00 a month from 10 February; yes: the answer and whether details may go to LynkHR."""
        self.l.keep(who, P, now=T0); i = self.opened(spot=P["spot"], places=2); a = self.l.apply(who, f"{self.m}/{i}", {"early": "yes"}, now=T0)["id"]
        for x in ("seen", "shortlisted", "interview"): self.act("rui", "move", a, x)
        m = self.act("rui", "meet", a, ["eve"], [{"from": AT, "to": AT + 1800}])["id"]; self.jobs_do(who, m, "pick", 0); self.a, self.i = a, i
        self.act("eve", "mark", a, [5], t=T0 + 2 * DAY); self.act("rui", "move", a, "offer", t=T0 + 2 * DAY); o = self.act("rui", "offer", a, 50000, "2027-02-10", t=T0 + 2 * DAY)["id"]; self.assertTrue(self.act("eve", "approve_offer", o, t=T0 + 2 * DAY)["ok"])
        if yes is not None: self.assertTrue(self.jobs_do(who, o, "answer_offer", True, yes, t=T0 + 2 * DAY)["ok"])
        return o
    def jobs_do(self, who, i, step, *a, t=T0): return self.j.mine_do(who, f"{self.m}/{i}", step, *a, now=t)

    def test_the_same_cases_as_the_device(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "jobseek_vectors.py"), "--check"], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_person_finds_work_near_home_and_is_told_once(self):
        self.assertTrue(self.l.keep("amina", {**P, "worksAt": self.m}, now=T0)["ok"]); self.assertIsNone(self.l.profile("amina", T0)["worksAt"])                    # saying one works there opens nothing
        i = self.opened(spot=P["spot"]); ref = f"{self.m}/{i}"; self.assertEqual(self.l.find({"near": P["spot"], "within": 1000}, "amina", T0)["jobs"], [{"id": ref, "far": 0}]); self.assertEqual(self.l.for_me("amina", T0), [ref]); self.assertEqual(self.l.fit("amina", ref, T0)["has"], ["Baking"])
        self.assertTrue(self.l.alert("amina", {"words": "bak"}, now=T0)["ok"]); self.p.flow.tick("daily", [], now=T0 + DAY); self.assertEqual(self.told("job_alert"), [])                                 # what was there already is not news
        self.opened(); self.p.flow.tick("daily", [], now=T0 + 2 * DAY); self.p.flow.tick("daily", [], now=T0 + 3 * DAY); self.assertEqual([x["person"] for x in self.told("job_alert")], ["amina"])
        for w in ("amina", "Amina", "Baking"): self.assertNotIn(w, self.raw())
        self.assertTrue(self.l.apply("amina", ref, {"early": "yes"}, now=T0)["ok"]); self.l.forget("amina", T0); self.assertEqual(self.raw(), ""); self.assertEqual(self.j.mine("amina", T0)[0]["end"], "withdrawn")

    def test_a_business_sees_a_number_and_a_name_only_after_a_yes(self):
        self.l.keep("amina", P, now=T0); self.l.keep("sam", P, now=T0); self.l.keep("ben", {**P, "open": "nobody"}, now=T0); got = self.l.people(self.m, "rui", {"skills": ["baking"]}, T0); self.assertEqual(len(got), 2); self.assertNotIn("amina", json.dumps(got)); self.assertNotIn("Amina", json.dumps(got))
        self.assertEqual(self.l.people(self.m, "pia", {}, T0), []); self.assertEqual([x["key"] for x in self.l.people(self.m, "rui", {}, T0)], [x["key"] for x in got])                    # the number stays
        self.assertEqual(self.l.write(self.m, "rui", got[0]["key"], "Come and bake", T0)["why"], "plan")                                                            # until the plans say how many letters
        with mock.patch.object(self.p.billing, "entitlement", lambda m, f: {"open_jobs": None, "profile_contacts": 1}):
            self.assertTrue(self.l.write(self.m, "rui", got[0]["key"], "Come and bake", T0)["ok"]); self.assertEqual(self.l.write(self.m, "rui", got[1]["key"], "Come and bake", T0)["why"], "plan")
        self.assertEqual([x["name"] for x in self.l.answered(self.m, "rui", T0)], [None]); who = next(p for p in ("amina", "sam") if self.l.notes(p, T0)); n = self.l.notes(who, T0)[0]; self.assertEqual(n["business"], "Umber Bakery"); self.assertTrue(self.l.say(who, n["id"], True, T0)["ok"]); self.assertEqual([x["name"] for x in self.l.answered(self.m, "rui", T0)], ["Amina Keza"])

    def test_the_interview_leaves_as_a_calendar_file_at_its_hour(self):
        self.offered(); f = self.l.calendar("amina", T0); self.assertIn("DTSTART:20261230T120000Z", f); self.assertIn("DTEND:20261230T123000Z", f); self.assertIn("SUMMARY:Baker\\, Umber Bakery", f); self.assertEqual(self.l.calendar("ben", T0).count("BEGIN:VEVENT"), 0)

    def test_lynkhr_gets_the_details_only_with_the_persons_yes(self):
        self.offered(yes=False); self.assertEqual(self.l.starters(self.m, "bo", T0), [])
        self.setUp(); o = self.offered(yes=True); self.assertEqual(self.l.starters(self.m, "rui", T0), []); x = self.l.starters(self.m, "eve", T0); self.assertEqual((x[0]["name"], x[0]["start"], x[0]["amount"]), ("Amina Keza", "2027-02-10", 50000))
        self.assertEqual(self.l.add_to_staff(self.m, "rui", o, now=T0)["why"], "not_allowed"); r = self.l.add_to_staff(self.m, "eve", o, now=T0); self.assertTrue(r["pay_written"]); s = self.p.hr.staff.get(r["staff"]); self.assertEqual((s["salary"], s["start"], s["merchant"]), (50000, "2027-02-10", self.m)); self.assertEqual(s["kind"], "permanent")
        self.assertEqual(self.l.add_to_staff(self.m, "eve", o, now=T0)["why"], "not_allowed"); self.assertEqual(self.l.starters(self.m, "eve", T0), [])                                             # once only

    def test_every_kind_of_job_has_its_kind_of_colleague_in_lynkhr(self):
        from core import hr, jobs
        self.assertEqual(set(jobs.JOBS["links"]["hr_worker"]), set(jobs.JOB["kinds"])); self.assertLessEqual(set(jobs.JOBS["links"]["hr_worker"].values()), set(hr.HR["workers"]))

    def test_a_check_waits_for_an_offer_and_for_the_persons_yes(self):
        c = self.p.check_cases; f = c.set_flow(self.m, "owner", {"name": "Work", "steps": ["reference"], "keep_months": 6, "payer": "business"}); i = self.opened(); self.l.keep("ben", P, now=T0); early = self.l.apply("ben", f"{self.m}/{i}", {"early": "yes"}, now=T0)["id"]
        self.assertEqual(self.l.check(self.m, "bo", early, f, "Before you start", T0)["why"], "order"); self.offered(); self.assertEqual(self.l.check(self.m, "rui", self.a, f, "Before you start", T0)["why"], "not_allowed")
        r = self.l.check(self.m, "bo", self.a, f, "Before you start", T0); self.assertTrue(r["ok"], r); self.assertEqual(self.l.check(self.m, "bo", self.a, f, "Before you start", T0)["check"], r["check"]); self.assertEqual([x["state"] for x in self.l.checks(self.m, "bo", self.a, T0)], ["asked"])
        self.assertEqual(self.l.checks(self.m, "rui", self.a, T0), []); c.refuse("amina", r["check"], T0); self.assertEqual([x["state"] for x in self.l.checks(self.m, "bo", self.a, T0)], ["refused"]); self.assertEqual(self.j.mine("amina", T0)[0]["stage"], "offer")                # a no moves nothing

    def test_the_offer_letter_is_signed_in_lynkfiles_by_the_person_alone(self):
        o = self.offered(); pdf = b"%PDF-1.4\noffer\n%%EOF"; self.assertEqual(self.l.letter(self.m, "rui", o, pdf, T0)["why"], "not_allowed"); self.p.files.now = lambda: T0 + 2 * DAY; t = T0 + 2 * DAY
        self.assertTrue(self.l.letter(self.m, "eve", o, pdf, t)["ok"]); first = self.l.my_letters("amina", t)[0]["sign"]; new = pdf.replace(b"offer", b"better"); self.assertTrue(self.l.letter(self.m, "eve", o, new, t)["ok"]); x = self.l.my_letters("amina", t)[0]; self.assertNotEqual(x["sign"], first)
        with self.assertRaises(Exception): self.p.files.sign(first, hashlib.sha256(pdf).hexdigest())
        self.p.files.sign(x["sign"], hashlib.sha256(new).hexdigest()); self.assertEqual(self.l.letter_state(self.m, "eve", o), "completed"); self.assertEqual(self.l.letter(self.m, "eve", o, pdf, t)["why"], "ended"); self.assertEqual(self.l.my_letters("ben", t), []); self.assertNotIn(x["sign"], self.raw())

    def test_a_letter_nobody_needs_any_more_can_no_longer_be_signed(self):
        o = self.offered(); t = T0 + 2 * DAY; self.p.files.now = lambda: t; self.l.letter(self.m, "eve", o, b"%PDF-1.4\noffer\n%%EOF", t); self.jobs_do("amina", o, "answer_offer", False, t=t); self.l.daily(t + DAY); self.assertEqual(self.l.letter_state(self.m, "eve", o), "cancelled")

    def test_the_passport_and_the_rating_come_from_real_work_only(self):
        self.assertEqual(self.l.course_done("amina", "Food safety", "2026-05-01", "town-school", False, now=T0)["why"], "no_yes"); self.assertTrue(self.l.course_done("amina", "Food safety", "2026-05-01", "town-school", True, now=T0)["ok"]); self.assertEqual(self.l.course_done("amina", "Food safety", "2026-05-01", "town-school", True, now=T0)["why"], "twice")
        self.offered(); t = T0 + 60 * DAY; self.assertEqual(self.l.confirm(self.m, "eve", self.a, "job", "Baker", "2027-02-10", now=t)["why"], "not_worked")
        self.setUp(); self.offered(yes=False); self.assertEqual(self.l.confirm(self.m, "rui", self.a, "job", "Baker", "2027-02-10", now=t)["why"], "not_allowed"); self.assertEqual(self.l.rate("amina", self.m, 5, now=t)["why"], "not_worked")
        self.assertTrue(self.l.confirm(self.m, "eve", self.a, "job", "Baker", "2027-02-10", now=t)["ok"]); self.assertEqual(self.l.passport("amina", t)[0]["what"], "Baker"); self.assertTrue(self.l.rate("amina", self.m, 5, "Fair hours", t)["ok"]); self.assertEqual(self.l.rate("amina", self.m, 5, "", t)["why"], "twice"); self.assertIsNone(self.l.rating(self.m, t))      # below five nothing shows

    def test_a_reference_is_written_by_the_person_named_and_ends_when_they_say(self):
        for who, name in (("acc-bo", "bo.lind"),): self.p.account.db.execute("insert or replace into acct_people(person, username, lang, status) values(?,?,?,?)", (who, name, "en", "active"))
        self.l.keep("amina", P, now=T0); self.assertEqual(self.l.ask_ref("amina", "@nobody.here", "My first manager", now=T0)["why"], "nobody"); r = self.l.ask_ref("amina", "@Bo.Lind", "My first manager", now=T0); self.assertTrue(r["ok"])
        x = self.l.asked_of("acc-bo", T0); self.assertEqual([(y["name"], y["how"]) for y in x], [("Amina Keza", "My first manager")]); self.assertEqual(self.l.asked_of("eve", T0), []); self.assertEqual(self.l.say_ref("eve", r["id"], True, "Hello", now=T0)["why"], "not_yours")
        self.assertTrue(self.l.say_ref("acc-bo", r["id"], True, "Always on time.", now=T0)["ok"]); i = self.opened(spot=P["spot"]); a = self.l.apply("amina", f"{self.m}/{i}", {"early": "yes"}, now=T0)["id"]; self.assertNotIn("refs", self.j.look(self.m, "rui", a, T0)["gave"])          # names are hidden at first
        self.act("rui", "move", a, "shortlisted"); self.assertEqual(self.j.look(self.m, "rui", a, T0)["gave"]["refs"], [{"name": "@bo.lind", "how": "My first manager", "words": "Always on time."}])
        self.assertNotIn("Always on time", self.raw()); self.l.forget("acc-bo", T0); self.assertEqual(self.l.asked_of("acc-bo", T0), []); e = self.l._seek(T0, "amina")[0]; self.assertNotIn("refs", e.gives("amina"))

    def test_own_work_is_shown_with_checked_pictures_only(self):
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools")); import picture_samples as PS  # noqa: E401, E702
        self.l.keep("amina", P, now=T0); self.assertEqual(self.l.show("amina", {"what": "Wedding bread", "words": "", "link": "http://bread.example"}, now=T0)["why"], "link"); i = self.l.show("amina", {"what": "Wedding bread", "words": "Forty loaves", "link": ""}, now=T0)["id"]
        self.assertEqual(self.l.add_work_picture("ben", i, b"x", now=T0)["why"], "not_yours"); x = self.l.add_work_picture("amina", i, PS.png_bytes(PS.scene(1200, 900)), now=T0); self.assertTrue(x["ok"]); self.assertEqual(self.l.showing("amina", T0)[0]["pics"], [] if x["held"] else [x["picture"]])
        self.p.images.pics.get(x["picture"])["state"] = "accepted"; self.p.images.pics.put(x["picture"], {**self.p.images.pics.get(x["picture"]), "state": "accepted"}); self.assertEqual(self.l.showing("amina", T0)[0]["pics"], [])
        self.assertTrue(self.l.unshow("amina", i, now=T0)["ok"]); self.assertTrue(self.p.images.pics.get(x["picture"])["removed"]); self.assertEqual(self.l.showing("amina", T0), [])

    def test_other_sites_wait_for_a_signed_partner_and_end_with_the_job(self):
        i = self.opened()
        with mock.patch("services.job_links.regions.enabled", lambda c, x: False): self.assertEqual(self.l.publish(self.m, "eve", i, ["site_a"], T0)["why"], "coming_soon")
        with mock.patch("services.job_links.regions.enabled", lambda c, x: True):
            self.assertEqual(self.l.publish(self.m, "rui", i, ["site_a"], T0)["why"], "not_allowed"); self.assertEqual(self.l.publish(self.m, "eve", i, ["site_a", "site_b"], T0)["sites"], {"site_a": "asked", "site_b": "asked"}); self.assertEqual(self.l.publish(self.m, "eve", i, ["public", "site_a"], T0)["why"], "what")
        self.l.site_answer(self.m, i, "site_a", True, T0); self.l.site_answer(self.m, i, "site_b", False, T0); self.assertEqual(self.l.site_answer(self.m, i, "site_a", False, T0)["why"], "nothing_waiting"); self.assertEqual(self.l.sites(self.m, i), {"site_a": "shown", "site_b": "refused"})
        self.act("eve", "close", i); self.l.daily(T0 + DAY); self.assertEqual(self.l.sites(self.m, i)["site_a"], "ending"); self.l.site_answer(self.m, i, "site_a", False, T0); self.assertEqual(self.l.sites(self.m, i)["site_a"], "ending"); self.l.site_answer(self.m, i, "site_a", True, T0); self.assertEqual(self.l.sites(self.m, i)["site_a"], "ended")

    def test_an_ad_for_a_job_stops_with_the_job(self):
        i = self.opened(); self.assertIsNone(self.l.ad_words(self.m, "rui", i, T0)); self.assertEqual(self.l.ad_words(self.m, "eve", i, T0)["about"], "jobs"); x = self.p.ad_outside; self.p.ad_sales.desk.teams["eve"] = "shop-1"; stopped = []
        x.camps["c1"] = {"org": "shop-1", "about": "jobs"}; x.camps["c2"] = {"org": "shop-1"}; x.camps["c3"] = {"org": "other", "about": "jobs"}
        self.assertEqual([self.l.advertise(self.m, "eve", i, c, T0).get("why") for c in ("c1", "c2", "c3")], [None, "what", "not_yours"])
        with mock.patch.object(x, "stop", lambda who, c, now=None: stopped.append((who, c))): self.l.daily(T0 + DAY); self.assertEqual(stopped, []); self.act("eve", "close", i); self.l.daily(T0 + DAY); self.l.daily(T0 + 2 * DAY)
        self.assertEqual(stopped, [("eve", "c1")])


if __name__ == "__main__":
    unittest.main()
