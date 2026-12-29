"""LynkJobs in the cloud (section 8B; services/jobs.py, core/jobs.py): who may do what, what is kept, who is told, and what never leaves."""
import json
import os
import subprocess
import sys
import unittest
import uuid
from datetime import datetime, timezone

from core import jobs as J

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T0 = datetime(2026, 12, 29, 12, tzinfo=timezone.utc).timestamp(); DAY = 86400
JOB = {"title": "Baker", "words": "You bake bread from four in the morning.", "kind": "full_time", "where": "on_site", "country": "RW", "town": "Riverside", "spot": None, "pay": {"min": 42000, "max": 56000, "currency": "USD", "per": "month"},
       "must": ["Baking"], "nice": [], "langs": ["en"], "hours": 36, "start": None, "asks": [{"id": "early", "kind": "yes_no", "text": "Can you start at four?", "must": "yes"}], "criteria": ["Baking test"], "blind": True, "free": True, "places": 1,
       "last": "2027-02-01", "staffFirst": None, "client": None, "abroad": None, "permit": False, "access": []}
ME = {"name": "Amina Keza", "school": "Town school", "skills": ["Baking"], "proved": [], "langs": ["en"], "note": "I love early mornings."}


class Cloud(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.j = self.p.jobs; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Umber Bakery", "shop", "RW", "RWF", now=T0)
        for who, role in (("bo", "owner"), ("eve", "manager"), ("rui", "staff"), ("pia", "staff"), ("sam", "staff")): self.p.shared.roles.put(f"{self.m}|{who}", {"role": role})
        self.assertTrue(self.j.start(self.m, "bo", "Umber Bakery", "RW", answer_days=7, now=T0)["ok"]); self.j.set_part(self.m, "bo", "rui", "recruiter"); self.j.set_part(self.m, "eve", "pia", "interviewer")
        self.j.business_checked(self.m, True, now=T0)

    def act(self, by, step, *a, t=T0): return self.j.act(self.m, by, step, *a, now=t)
    def opened(self, **more):
        i = self.act("rui", "write", {**JOB, **more})["id"]; self.assertEqual(self.act("rui", "open", i)["why"], "not_allowed"); self.assertTrue(self.act("eve", "open", i)["ok"]); return i
    def sent(self, job, who="amina", t=T0, **more): return self.j.apply(who, f"{self.m}/{job}", {**ME, **more}, {"early": "yes"}, now=t)
    def told(self, k, who=None): return [x for x in self.p.notifier.lines.values() if x["kind"] == k and who in (None, x["person"])]

    def test_the_same_cases_as_the_device(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "jobs_vectors.py"), "--check"], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout)

    def test_from_the_first_application_to_the_yes(self):
        """29 December: applied. 7 days to answer: 5 January. Two interviewers mark 4 and 5: 4.50. Offer 500.00 inside 420.00 to 560.00, so the manager may say yes."""
        i = self.opened(); r = self.sent(i); self.assertEqual(self.j.mine("amina", T0)[0]["due"], "2027-01-05"); a = r["id"]
        self.assertEqual(sorted(x["person"] for x in self.told("application_new")), ["bo", "eve", "rui"])                                   # never the interviewer or other staff
        x = self.j.look(self.m, "rui", a, T0); self.assertEqual(x["stage"], "seen"); self.assertNotIn("name", x["gave"]); self.assertNotIn("person", x)                     # names wait until somebody is chosen
        self.assertTrue(self.act("rui", "move", a, "shortlisted")["ok"]); self.assertEqual(self.j.look(self.m, "rui", a, T0)["gave"]["name"], "Amina Keza"); self.act("rui", "move", a, "interview")
        m = self.act("rui", "meet", a, ["eve", "pia"], [{"from": int(T0 + DAY), "to": int(T0 + DAY + 1800)}])["id"]; self.assertTrue(self.j.mine_do("amina", f"{self.m}/{m}", "pick", 0, now=T0)["ok"])
        later = T0 + 2 * DAY; self.act("pia", "mark", a, [4], t=later); self.assertIsNone(self.j.look(self.m, "bo", a, later)["score"]); self.act("eve", "mark", a, [5], t=later); self.assertEqual(self.j.look(self.m, "bo", a, later)["score"]["all"], 450)
        self.act("rui", "move", a, "offer", t=later); o = self.act("rui", "offer", a, 50000, "2027-02-10", t=later)["id"]; self.assertEqual(self.j.mine("amina", later)[0]["offers"], []); self.assertEqual(self.act("rui", "approve_offer", o, t=later)["why"], "not_allowed")
        self.assertTrue(self.act("eve", "approve_offer", o, t=later)["ok"]); self.assertEqual(self.j.mine("amina", later)[0]["offers"][0]["amount"], 50000)
        self.assertEqual(self.j.mine_do("ben", f"{self.m}/{o}", "answer_offer", True, now=later)["why"], "not_yours"); self.assertTrue(self.j.mine_do("amina", f"{self.m}/{o}", "answer_offer", True, True, now=later)["ok"])
        self.assertEqual(self.j.page(f"{self.m}/{i}", later)["state"], "ended"); self.assertEqual(self.j.open_jobs(now=later), []); self.assertEqual(len(self.j.hired), 1)
        steps = [e["payload"]["step"] for e in self.p.c.store.of(self.m, "ApplicationStateChanged")]; self.assertEqual(steps, ["seen", "shortlisted", "interview", "offer", "offer_ready"])
        self.assertEqual([x["person"] for x in self.told("application_update")], ["amina"])                                                    # one line that is brought up to date

    def test_words_for_this_job_and_a_cv_file_go_only_where_they_may(self):
        i = self.opened(); r = self.j.apply("amina", f"{self.m}/{i}", {**ME, "letter": "I live next door."}, {"early": "yes"}, now=T0, cv=("Amina Keza.pdf", b"MZ program")); self.assertEqual(r["why"], "file")                     # a program with a paper's name
        a = self.j.apply("amina", f"{self.m}/{i}", {**ME, "letter": "I live next door."}, {"early": "yes"}, now=T0, cv=("Amina Keza.pdf", b"%PDF-1.7 my work"))["id"]
        x = self.j.look(self.m, "rui", a, T0)["gave"]; self.assertEqual(x["letter"], "I live next door."); self.assertNotIn("file", x); self.assertIsNone(self.j.cv(self.m, "rui", a, T0))                              # the file would say the name
        self.act("rui", "move", a, "shortlisted"); self.assertEqual(self.j.cv(self.m, "rui", a, T0)["data"], b"%PDF-1.7 my work"); self.assertIsNone(self.j.cv(self.m, "pia", a, T0)); self.assertIsNone(self.j.cv(self.m, "sam", a, T0))
        log = json.dumps([e["payload"] for e in self.p.c.store.of(self.m, "DocumentFiled")]); self.assertNotIn("Amina", log); self.assertNotIn("amina", str([v["versions"] for _, v in self.p.files.docs.items()]))
        ref = self.j._engine(self.m, T0).app(a)["gave"]["file"]["ref"]; self.act("rui", "not_chosen", a, "another_chosen"); self.j.tidy(T0 + 179 * DAY); self.assertFalse(self.p.files.docs.get(ref).get("deleted")); self.j.tidy(T0 + 180 * DAY); self.assertTrue(self.p.files.docs.get(ref)["deleted"])

    def test_the_person_asks_for_other_times_and_to_change_the_offer(self):
        i = self.opened(); a = self.sent(i)["id"]
        for x in ("seen", "shortlisted", "interview"): self.act("rui", "move", a, x)
        m = self.act("rui", "meet", a, ["eve"], [{"from": int(T0 + DAY), "to": int(T0 + DAY + 1800)}])["id"]; self.assertTrue(self.j.mine_do("amina", f"{self.m}/{m}", "ask_times", "Mornings, please.", now=T0)["ok"]); self.assertEqual(self.j.mine("amina", T0)[0]["interviews"][0]["asked"], "Mornings, please.")
        m = self.act("rui", "meet", a, ["eve"], [{"from": int(T0 + DAY + 3600), "to": int(T0 + DAY + 5400)}])["id"]; self.assertEqual(len(self.j.mine("amina", T0)[0]["interviews"]), 1); self.j.mine_do("amina", f"{self.m}/{m}", "pick", 0, now=T0)
        t = T0 + 2 * DAY; self.act("eve", "mark", a, [4], t=t); self.act("rui", "move", a, "offer", t=t); o = self.act("rui", "offer", a, 50000, "2027-02-10", t=t)["id"]; self.act("eve", "approve_offer", o, t=t)
        self.assertEqual(self.act("rui", "keep_offer", o, t=t)["why"], "nothing_waiting"); self.assertTrue(self.j.mine_do("amina", f"{self.m}/{o}", "ask_offer", 52000, None, "", now=t)["ok"]); self.assertTrue(self.act("rui", "keep_offer", o, t=t)["ok"])
        self.assertEqual([e["payload"]["step"] for e in self.p.c.store.of(self.m, "ApplicationStateChanged")][-1], "offer_same"); self.assertTrue(self.j.mine_do("amina", f"{self.m}/{o}", "answer_offer", True, now=t)["ok"])

    def test_no_event_message_or_table_says_who_applied_or_what_they_wrote(self):
        i = self.opened(); a = self.sent(i)["id"]; self.act("rui", "not_chosen", a, "another_chosen", "Thank you for coming")
        log = json.dumps([e["payload"] for e in self.p.c.store.of(self.m, "ApplicationStateChanged", "AutomationRan")]) + json.dumps([x["facts"] for x in self.p.notifier.lines.values()])
        for w in ("amina", "Amina", "early mornings", "Thank you", "rui"): self.assertNotIn(w, log)
        raw = "".join(str(r) for t in ("jobs_business", "jobs_open", "jobs_mine") for r in self.j.db.execute(f"select * from {t}"))
        for w in ("amina", "Amina", "early mornings", "Thank you"): self.assertNotIn(w, raw)
        mine = json.dumps(self.j.mine("amina", T0)); self.assertIn("Thank you", mine); self.assertNotIn("rui", mine)

    def test_who_may_do_what(self):
        i = self.opened(); a = self.sent(i)["id"]
        for who in ("pia", "sam", "stranger"): self.assertEqual(self.act(who, "move", a, "seen")["why"], "not_allowed"); self.assertIsNone(self.j.look(self.m, who, a, T0))
        with self.assertRaises(PermissionError): self.j.set_part(self.m, "eve", "eve", "recruiter")
        with self.assertRaises(PermissionError): self.j.set_part(self.m, "rui", "sam", "recruiter")
        with self.assertRaises(PermissionError): self.j.set_part(self.m, "bo", "stranger", "recruiter")
        with self.assertRaises(ValueError): self.act("bo", "looked", i, "bo", True)
        with self.assertRaises(ValueError): self.j.mine_do("amina", f"{self.m}/{a}", "move", "hired", now=T0)
        self.p.shared.roles.pop(f"{self.m}|rui"); self.assertEqual(self.act("rui", "move", a, "seen")["why"], "not_allowed")                    # who left the business can do nothing the same moment
        other = str(uuid.uuid4()); self.p.business.create(other, "Other", "shop", "RW", "RWF", now=T0); self.p.shared.roles.put(f"{other}|zed", {"role": "owner"}); self.j.start(other, "zed", "Other", "RW", now=T0)
        self.assertEqual(self.j.act(other, "zed", "move", a, "seen", now=T0)["why"], "not_allowed"); self.assertIsNone(self.j.look(self.m, "zed", a, T0))

    def test_anybody_reads_open_jobs_and_nothing_else(self):
        i = self.opened(); d = self.act("rui", "write", {**JOB, "title": "Secret plan"})["id"]; l = self.j.open_jobs("bak", "RW", now=T0); self.assertEqual([x["title"] for x in l], ["Baker"]); self.assertEqual(self.j.page(f"{self.m}/{d}", T0), {"state": "none"})
        self.assertEqual(self.j.page("nobody/j1", T0), {"state": "none"}); self.assertNotIn("must\": \"yes", json.dumps(l)); self.assertEqual(self.j.open_jobs("chef", now=T0), []); self.assertEqual(self.j.open_jobs(remote=True, now=T0), [])
        end = datetime(2027, 2, 1, 23, tzinfo=timezone.utc).timestamp(); self.assertEqual(len(self.j.open_jobs(now=end)), 1); self.assertEqual(self.j.open_jobs(now=end + 3600), []); self.act("eve", "pause", i, True); self.assertEqual(self.j.open_jobs(now=T0), [])

    def test_the_plan_an_unchecked_business_and_details_that_go(self):
        """Free holds 2 open jobs. An unchecked business holds 1 and waits for a person. Details go 180 days after the answer."""
        self.opened(); self.opened(); i = self.act("rui", "write", JOB)["id"]; self.assertEqual(self.act("bo", "open", i)["why"], "plan")
        a = self.sent("j1")["id"]; self.act("rui", "not_chosen", a, "another_chosen"); self.j.tidy(T0 + 179 * DAY); self.assertEqual(self.j.mine("amina", T0 + 179 * DAY)[0]["gave"]["name"], "Amina Keza"); self.j.tidy(T0 + 180 * DAY); self.assertEqual(self.j.mine("amina", T0 + 180 * DAY)[0]["gave"]["name"], "")
        n = str(uuid.uuid4()); self.p.business.create(n, "New", "shop", "RW", "RWF", now=T0); self.p.shared.roles.put(f"{n}|una", {"role": "owner"}); self.j.start(n, "una", "New", "RW", now=T0); k = self.j.act(n, "una", "write", JOB, now=T0)["id"]
        self.assertEqual(self.j.act(n, "una", "open", k, now=T0)["n"], 0); self.assertEqual(self.j.page(f"{n}/{k}", T0), {"state": "none"}); self.j.looked(n, k, "staff-1", True, T0); self.assertEqual(self.j.page(f"{n}/{k}", T0)["state"], "open")

    def test_a_second_look_and_a_job_taken_away_reach_the_person(self):
        i = self.opened(); a = self.sent(i)["id"]; b = self.sent(i, "ben", name="Ben")["id"]; self.act("rui", "not_chosen", a, "another_chosen"); self.assertTrue(self.j.mine_do("amina", f"{self.m}/{a}", "ask_second", now=T0)["ok"])
        self.assertEqual(self.act("rui", "second_look", a, False, "x")["why"], "own_work"); self.assertTrue(self.act("bo", "second_look", a, False, "We read it again")["ok"]); self.assertIsNone(self.j.mine("amina", T0)[0]["end"])
        self.j.removed(self.m, i, "safety-1", T0); self.assertEqual({x["end"] for w in ("amina", "ben") for x in self.j.mine(w, T0)}, {"job_ended"}); self.assertEqual(len(self.told("application_update", "ben")), 1); self.assertTrue(b)

    def test_a_person_with_a_basic_phone_applies_picks_a_time_and_says_yes(self):
        from core import channels as C
        i = self.opened(criteria=["Baking test"]); self.opened(asks=[{"id": "why", "kind": "text", "text": "Why?"}]); t = [T0]
        def call(*keys):
            ctx, refs = self.j.phone("amina", "Amina K.", lambda k, **v: k + "".join(f" {x}" for x in v.values()), lambda n, c: f"{n} {c}", str, now=t[0]); ctx["pin_ok"] = lambda x: x == "1234"; st, did = C.jobs_start(), None
            for x in keys:
                st, _, a = C.jobs_step(st, x, ctx); did = a or did
            return C.jobs_page(st, ctx), did and self.j.phone_did("amina", "Amina K.", refs, did, now=t[0])
        jobs = [x["what"] + ("*" if x["web"] else "") for x in self.j.phone("amina", "A", lambda k, **v: k, lambda n, c: "", str, now=T0)[0]["jobs"]]; self.assertEqual(sorted(jobs), ["Baker", "Baker*"]); n = str(jobs.index("Baker") + 1)
        page, r = call("1", n, "1", "1", "1234"); self.assertEqual(page[0][0], "ch_j_told"); self.assertTrue(r["ok"]); a = self.j.mine("amina", T0)[0]; self.assertEqual((a["answers"], a["stage"]), ({"early": "yes"}, "sent"))
        self.assertEqual(self.j.figures(self.m, "bo", i, T0)["all"], 1); self.assertEqual(call("1", n)[0][1][0], "ch_j_sent_before"); app = a["ref"].split("/")[1]
        for s in ("shortlisted", "interview"): self.act("rui", "move", app, s)
        self.act("rui", "meet", app, ["eve"], [{"from": int(T0 + DAY), "to": int(T0 + DAY + 1800)}, {"from": int(T0 + 2 * DAY), "to": int(T0 + 2 * DAY + 1800)}]); self.assertTrue(call("2", "1", "2")[1]["ok"]); self.assertEqual(self.j.mine("amina", T0)[0]["interviews"][0]["picked"]["from"], int(T0 + 2 * DAY))
        t[0] = T0 + 3 * DAY; self.act("eve", "mark", app, [5], t=t[0]); self.act("rui", "move", app, "offer", t=t[0]); o = self.act("rui", "offer", app, 42000, "2027-02-10", t=t[0])["id"]; self.act("bo", "approve_offer", o, t=t[0])
        self.assertEqual(call("2", "1")[0][1], ("ch_j_offer", {"offer": "42000 USD, 2027-02-10"})); self.assertIsNone(call("2", "1", "1", "9999")[1]); self.assertTrue(call("2", "1", "1", "1234")[1]["ok"]); self.assertEqual(self.j.mine("amina", t[0])[0]["stage"], "hired")


if __name__ == "__main__":
    unittest.main()
