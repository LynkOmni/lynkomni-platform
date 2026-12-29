"""LynkAcademy with other tools (build section 11): what devices send, what LynkAPI answers, a course that comes in, and the public check of a certificate."""
import json, os, subprocess, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import academy as AC
from tests.test_api_routes import T, Base  # noqa: E402

L, C = "a" * 20, "0123456789abcdef"
def rec(kind, at=1, **f): return {"at": at, "kind": kind, "fields": f}
def course(at=1, **x): return rec("course", at, **{"id": "ac.c1", "title": "Fire safety", "state": "published", "version": 1, "langs": ["en"], "lessons": 3, **x})
def cert(at=1, **x): return rec("certificate", at, **{"id": "ac.k1", "course": "ac.c1", "learner": L, "day": "2026-10-01", "until": "2027-10-01", "code": C, "state": "valid", **x})


class Cloud(Base):
    def setUp(self):
        super().setUp(); self.p.business.db.execute("insert or ignore into biz(lynkoid,country,currency) values('m1','RW','RWF')"); self.p.business.take_username("m1", "cornershop"); self.a = self.p.academy

    def test_records_join_once_the_newest_stays_and_a_name_cannot_slip_in(self):
        got = self.a.take("m1", "lead", "d1", [course(5), course(5), course(4, title="Old"), {**course(6), "fields": {**course()["fields"], "name": "Ama"}}, rec("person", 1, id="x"), cert(5), cert(5, day="2026-02-30", id="ac.k2"), course(True), cert(5, code="AMA MENSAH", id="ac.k3")])
        self.assertEqual((got["joined"], got["again"], len(got["refused"])), (2, 2, 5)); self.assertEqual(self.ok("academy:courses.read")["records"][0]["title"], "Fire safety")
        self.a.take("m1", "owner", "d2", [course(7, state="archived", version=2)]); [c] = self.ok("academy:courses.read")["records"]; self.assertEqual((c["state"], c["version"]), ("archived", 2))
        with self.assertRaises(PermissionError): self.a.take("m1", "learner", "d1", [course(9)])
        with self.assertRaises(ValueError): self.a.take("m1", "owner", "d1", [course(9)] * 501)

    def test_learners_and_results_by_code_only_and_only_the_own_organisation(self):
        self.a.take("m1", "lead", "d1", [course(), rec("enrol", 1, id="ac.e1", course="ac.c1", learner=L, started="2026-09-20", done="2026-10-01", lessons_done=3, lessons_all=3), rec("result", 1, id="ac.t1", course="ac.c1", learner=L, lesson="Quiz", mark_bp=6666, passed=True, day="2026-10-01"), cert()])
        [e] = self.ok("academy:learners.read", tail=f"?learner={L}")["records"]; self.assertEqual((e["done"], e["lessons_done"]), ("2026-10-01", 3)); self.assertEqual(self.ok("academy:learners.read", tail="?course=other")["records"], [])
        r = self.ok("academy:results.read")["records"]; self.assertEqual([(x["kind"], x["mark_bp"], x["certificate"]) for x in r], [("mark", 6666, None), ("certificate", None, C)]); self.assertEqual(len(self.ok("academy:results.read", tail="?kind=certificate")["records"]), 1)
        self.assertEqual(self.a.all("m2", "course"), [])

    def test_a_course_from_another_tool_is_a_draft_until_a_person_takes_it(self):
        b = {"title": " Till basics ", "lang": "fr", "lessons": [{"title": "Open the till", "text": "Count the float.", "minutes": 4}, {"title": "Close", "text": "Count again."}]}
        x = self.ok("academy:courses.write", "POST", body=b); self.assertEqual((x["title"], x["state"], x["version"], x["lessons"], x["langs"]), ("Till basics", "draft", 0, 2, ["fr"])); self.assertEqual(self.ok("academy:courses.read", tail="?state=draft")["records"], [x])
        for bad, why in (({"title": " "}, "title"), ({"lang": "xx"}, "lang"), ({"lessons": [{"title": "a", "text": " "}]}, "lessons"), ({"lessons": [{"title": "a", "text": "b", "minutes": 601}]}, "minutes")):
            s, r = self.ask("academy:courses.write", "POST", body={**b, **bad}); self.assertEqual((s, r["error"]["message"]), (422, AC.SAYS[why]))
        with self.assertRaises(PermissionError): self.a.taken("m1", "learner", "amina", x["id"], "ac.c9")
        with self.assertRaises(KeyError): self.a.taken("m2", "lead", "jean", x["id"], "ac.c9")
        self.assertEqual(self.a.waiting("m1")[0]["lessons"][1]["minutes"], 5); self.assertTrue(self.a.taken("m1", "author", "rita", x["id"], "ac.c9")); self.assertEqual(self.ok("academy:courses.read")["records"], [])

    def test_anybody_can_check_a_certificate_and_learns_nothing_of_the_person(self):
        self.a.take("m1", "lead", "d1", [course(), cert()]); see = lambda d, c=C: self.a.check(c, d)
        self.assertEqual(see("2026-12-01"), {"state": "valid", "course": "Fire safety", "organisation": "@cornershop", "day": "2026-10-01", "until": "2027-10-01"}); self.assertEqual([see(d)["state"] for d in ("2027-08-01", "2027-08-02", "2027-10-01", "2027-10-02")], ["valid", "expiring", "expiring", "expired"])
        self.assertIsNone(see("2026-12-01", "f" * 16)); self.assertEqual(see("2026-12-01", f" {C.upper()} ")["state"], "valid"); self.a.take("m1", "lead", "d1", [cert(2, state="withdrawn")]); self.assertEqual(see("2026-12-01")["state"], "withdrawn")

    def test_what_the_page_sends_is_what_the_cloud_takes(self):
        f = os.path.join(tempfile.mkdtemp(), "x.json"); js = os.path.join(ROOT, "ts", "dist", "test", "academystd.test.js")
        if not os.path.exists(js): self.skipTest("TypeScript is not built here")
        subprocess.run(["node", "--test", js], env={**os.environ, "AS_OUT": f}, capture_output=True); l = json.load(open(f)); got = self.a.take("m1", "owner", "d1", l); self.assertEqual((got["joined"], got["refused"]), (len(l), []))


if __name__ == "__main__": unittest.main()
