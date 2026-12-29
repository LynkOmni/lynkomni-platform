"""LynkJobs' tools for the hiring team in the cloud (section 8B; services/job_tools.py, core/jobtools.py): who sees what, what is told and what goes."""
import os
import subprocess
import sys
import unittest

from tests import test_jobs_cloud as C
from tests.test_job_links import P

DAY, ROOT, T0 = C.DAY, C.ROOT, int(C.T0)


class Tools(unittest.TestCase):
    told, opened, act = C.Cloud.told, C.Cloud.opened, C.Cloud.act
    def raw(self): return "".join(str(r) for r in self.w.db.execute("select * from jobs_tools"))
    def setUp(self): C.Cloud.setUp(self); self.w = self.p.job_tools; self.p.job_links.keep("amina", {**P, "open": "everyone"}, now=T0)
    def ok(self, r): self.assertTrue(r["ok"], r); return r
    def why(self, r, w): self.assertEqual(r.get("why"), w, r)
    def applied(self, **more): i = self.opened(**more); return i, self.ok(self.p.job_links.apply("amina", f"{self.m}/{i}", {"early": "yes"}, now=T0))["id"]

    def test_the_same_cases_as_the_device(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "jobtools_vectors.py"), "--check"], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_note_tells_only_the_colleague_named_and_never_what_it_says(self):
        i, a = self.applied(blind=False); self.why(self.w.act(self.m, "eva", "note", a, "Calm", now=T0), "not_allowed"); self.ok(self.w.act(self.m, "rui", "note", a, "Calm under pressure", ["bo"], now=T0)); self.assertEqual([x["person"] for x in self.told("job_team_note")], ["bo"])
        self.assertNotIn("Calm under pressure", self.raw()); self.assertEqual([n["words"] for n in self.w.read(self.m, "bo", "notes_of", a, now=T0)], ["Calm under pressure"]); self.assertFalse(self.w.read(self.m, "amina", "notes_of", a, now=T0)); self.ok(self.w.act(self.m, "rui", "label", a, "Second shop", True, now=T0))
        self.assertEqual([len(self.w.read(self.m, "rui", "people_of", {"label": x}, now=T0)) for x in ("Second shop", "Other")], [1, 0]); self.assertNotIn("person", self.w.read(self.m, "rui", "people_of", {}, now=T0)[0]); own = self.w.about("amina", T0); self.assertEqual((own[0]["notes"], own[0]["labels"]), (["Calm under pressure"], ["Second shop"])); self.assertNotIn("rui", str(own))

    def test_what_was_written_goes_with_the_persons_details(self):
        i, a = self.applied(blind=False); self.ok(self.w.act(self.m, "rui", "note", a, "Calm", now=T0)); self.act("rui", "not_chosen", a, "not_reached", ""); self.p.flow.tick("daily", [], now=T0 + 179 * DAY); self.assertEqual(len(self.w.about("amina", T0 + 179 * DAY)), 1); self.p.flow.tick("daily", [], now=T0 + 181 * DAY); self.p.flow.tick("daily", [], now=T0 + 182 * DAY); self.assertEqual(self.w.about("amina", T0 + 182 * DAY), [])

    def test_a_friend_of_the_staff_is_named_and_never_judged_by_that_colleague(self):
        i = self.opened(blind=False); c = self.ok(self.w.act(self.m, "rui", "friend_link", i, now=T0))["id"]; a = self.ok(self.p.job_links.apply("amina", f"{self.m}/{i}", {"early": "yes"}, now=T0))["id"]; self.ok(self.w.came_through(self.m, c, a, now=T0)); self.assertEqual(self.w.read(self.m, "bo", "sent_by", a, now=T0), "rui")
        for s in ("shortlisted", "interview"): self.act("bo", "move", a, s)
        self.assertEqual(self.p.jobs.act(self.m, "bo", "meet", a, ["rui"], [{"from": T0 + DAY, "to": T0 + DAY + 1800}], now=T0)["why"], "tie")

    def test_somebody_from_the_counter_is_put_in_only_with_their_yes(self):
        i = self.opened(blind=False); d = {"name": "Vera B.", "skills": ["Baking"], "note": "", "way": "walk_in", "yes": False}; self.why(self.w.act(self.m, "rui", "by_hand", i, d, {"early": "yes"}, now=T0), "no_yes"); a = self.ok(self.w.act(self.m, "rui", "by_hand", i, {**d, "yes": True}, {"early": "yes"}, now=T0))["id"]
        self.assertTrue(self.w.read(self.m, "rui", "tell_them", a, now=T0)); self.assertEqual(self.p.jobs.look(self.m, "rui", a, now=T0)["gave"]["name"], "Vera B."); self.act("rui", "not_chosen", a, "not_reached", ""); self.assertEqual([x for x in self.told("application_update") if x["person"].startswith("hand:")], [])

    def test_a_kept_search_tells_once_a_day_and_only_when_somebody_new_fits(self):
        self.ok(self.w.act(self.m, "rui", "keep_search", "Bakers", ["Baking"], now=T0)); self.p.flow.tick("daily", [], now=T0 + DAY); self.assertEqual(self.told("job_people_new"), []); self.p.job_links.keep("ben", {**P, "name": "Ben", "open": "everyone"}, now=T0 + DAY); [self.p.flow.tick("daily", [], now=T0 + 2 * DAY) for _ in range(2)]; self.assertEqual([x["person"] for x in self.told("job_people_new")], ["rui"])


if __name__ == "__main__": unittest.main()
