"""An interview by video in LynkJobs: only who was invited, one device each, open around the time, nothing kept, off until a partner is signed."""
import json
import unittest
from unittest import mock

from core import job_video as V
from providers import ready
from tests import test_jobs_cloud as C
from tests.test_job_links import P

T0, DAY = int(C.T0), C.DAY


class Video(unittest.TestCase):
    told, opened, act = C.Cloud.told, C.Cloud.opened, C.Cloud.act
    def setUp(self): C.Cloud.setUp(self); self.v = self.p.job_video; self.p.job_links.keep("amina", {**P, "open": "everyone"}, now=T0)
    def planned(self, how="video"):
        i = self.opened(blind=False); a = self.p.job_links.apply("amina", f"{self.m}/{i}", {"early": "yes"}, now=T0)["id"]
        for s in ("shortlisted", "interview"): self.act("rui", "move", a, s)
        r = self.p.jobs.act(self.m, "rui", "meet", a, ["eve"], [{"from": T0 + DAY, "to": T0 + DAY + 1800}], {"how": how, "place": "Riverside 1"}, now=T0); self.assertTrue(r["ok"], r); self.p.jobs.mine_do("amina", f"{self.m}/{r['id']}", "pick", 0, now=T0); return r["id"]

    def test_the_cases_are_the_ones_on_file(self):
        with open(V.PATH, encoding="utf-8") as f: self.assertEqual(json.load(f), json.loads(json.dumps(V.vectors())))

    def test_only_who_was_invited_and_nothing_is_kept(self):
        k, at = self.planned(), T0 + DAY; self.assertEqual(self.v.enter(self.m, k, "amina", "phone", at), "coming_soon"); before = "".join(self.p.c.store.db.iterdump())
        with mock.patch("services.job_video.ready", lambda *a: (True, [])):
            self.assertEqual([self.v.enter(self.m, k, w, d, t) for w, d, t in (("amina", "phone", at - 601), ("amina", "phone", at - 600), ("rui", "pc", at), ("eve", "pc", at), ("amina", "other", at))], ["early", "in", "no", "in", "other_device"]); self.assertEqual(self.v.look(self.m, k, "eve", at), "open"); self.assertIsNone(self.v.look(self.m, k, "rui", at))
            self.assertNotIn("amina", str(self.v.partner.rooms)); self.assertFalse(self.v.end(self.m, k, "amina", at)); self.assertTrue(self.v.end(self.m, k, "eve", at)); self.assertEqual(self.v.enter(self.m, k, "amina", "phone", at + 5), "over")
        self.assertEqual("".join(self.p.c.store.db.iterdump()), before)

    def test_only_an_interview_planned_by_video_has_a_room_and_the_person_reads_how_and_where(self):
        k = self.planned("in_person"); x = self.p.jobs.mine("amina", T0)[0]["interviews"][0]; self.assertEqual((x["how"], x["place"]), ("in_person", "Riverside 1")); self.assertEqual(self.v.enter(self.m, k, "amina", "phone", T0 + DAY), "no")

    def test_off_until_signed(self): self.assertFalse(ready("jobs_video", "CM")[0]); self.assertTrue(ready("jobs", "CM")[0])


if __name__ == "__main__": unittest.main()
