"""Putting people forward before a vote (services/vote_forward.py, core/vote_forward.py; LynkVote, every option on screen, piece 2)."""
import json, os, subprocess, sys, unittest

from core import vote_ballot as BL
from tests import test_vote_service as S
from tests.test_vote_service import ROOT

DAY = 86400


class Base(unittest.TestCase):
    def setUp(self):
        S.Base.setUp(self); self.t = 1_800_000_000; self.v.now = lambda: self.t; self.f = self.p.vote_forward
        self.vid = self.v.create("m1", "Olga", "election_one_seat", "plurality", [], names_later=True, opens_at=self.t + 20 * DAY, closes_at=self.t + 22 * DAY, more=[{"method": "approval", "candidates": [], "seats": 2}, {"method": "yes_no", "candidates": ["yes", "no"]}])
        self.v.show("m1", self.vid, [{"title": "Chair"}, {"title": "Board"}, {"title": "Fee"}]); self.keys = self.v.key_ceremony("m1", self.vid, self.rng); names = ["Ama Keza", "Ben Uwase", "Cy Mora", "Dina Sol", "Eva Lind", "Dina Sol"]
        self.codes = self.v.import_roll("m1", self.vid, "upload", S.HEADER, [[f"M{i + 1}", n, f"m{i + 1}@example.org", "", ""] for i, n in enumerate(names)], "consent-1")["codes"]
    def plan(self, **kw): return self.f.plan("m1", self.vid, "owner", now=self.t, **{"starts": self.t, "ends": self.t + 5 * DAY, "answer_by": self.t + 8 * DAY, "needs": 2, **kw})
    def put(self, who, q, name="", ref=""): return self.f.put("m1", self.vid, self.codes[who], q, name, ref, now=self.t).get("refused")
    def names(self): return {(x["ref"], x["q"]): x for x in self.f.look("m1", self.vid, "owner", now=self.t)["names"]}
    def told(self, kind=None): return [x for x in self.f.outbox if kind in (None, x["kind"])]
    def yes(self, ref, q, **shown): code = next(x["code"] for x in reversed(self.f.outbox) if self.f.codes.get(__import__("hashlib").sha256(x["code"].encode()).hexdigest()) and self.f.codes[__import__("hashlib").sha256(x["code"].encode()).hexdigest()]["name"] == self.names()[(ref, q)]["id"]); return code, self.f.answer("m1", code, True, shown, now=self.t).get("refused")
    def words(self): return json.dumps([e["payload"] for e in self.p.c.store.since("m1")])


class Forward(Base):
    def test_from_the_first_name_to_the_ballot(self):
        self.assertEqual(self.plan(), {}); self.assertEqual([self.put("M1", "main", "Ben Uwase"), self.put("M1", "main", "ben  uwase"), self.put("M3", "main", "", "m2"), self.put("M1", "q3", "Cy Mora")], [None, "twice", None, "questions"])
        self.assertEqual([x["kind"] for x in self.f.outbox], ["name_asked"]); self.assertEqual(self.p.vault.get(self.f.outbox[0]["to"]), "m2@example.org"); code, bad = self.yes("M2", "main", about="More light", photo="pic-1", other="x"); self.assertIsNone(bad)
        look = self.f.asked("m1", code, now=self.t); self.assertEqual((look["question"], look["supporters"], look["state"], look["shown"]), ("Chair", 2, "yes", {"about": "More light", "photo": "pic-1"}))
        for ref, q in (("M6", "main"), ("M1", "q2"), ("M5", "q2"), ("M4", "q2")): self.assertEqual(self.f.add("m1", self.vid, "owner", q, ref, now=self.t), {}); self.assertIsNone(self.yes(ref, q)[1])
        self.t += 6 * DAY; self.assertEqual(self.f.ballot("m1", self.vid, "owner", now=self.t), {"refused": "undecided"})
        for x in self.names().values(): self.assertEqual(self.f.decide("m1", self.vid, "owner", x["id"], x["ref"] != "M4", "Works for the auditor", now=self.t), {})
        self.assertEqual(self.f.ballot("m1", self.vid, "owner", now=self.t), {"ready": {"main": None, "q2": "as_many"}}); qs = BL.questions(self.v.votes.get(self.vid)["rules"]); self.assertEqual([q["candidates"] for q in qs], [["Ben Uwase", "Dina Sol"], ["Ama Keza", "Eva Lind"], ["yes", "no"]]); self.assertEqual(self.v.shown(self.vid)[0], {"title": "Chair", "names": [{"about": "More light", "photo": "pic-1"}, {}]})
        refused = next(x for x in self.told("name_decided") if self.p.vault.get(x["to"]) == "m4@example.org"); self.assertRaises(PermissionError, self.f.asked, "m1", refused["code"]); self.v.lock_roll("m1", self.vid); self.v.open("m1", self.vid); self.assertEqual(len(self.v.votes.get(self.vid)["rules"]["contests"]), 3)
        w = self.words(); self.assertFalse([x for x in ("Ben", "Uwase", "M2", "example.org", "auditor", "More light", code) if x in w]); self.assertEqual({tuple(x["by"]) for _, x in self.f.names.items()}, {()}); self.assertEqual(self.f.rounds.get(self.vid)["salt"], "")

    def test_a_stranger_learns_nothing_and_only_the_organiser_hears_it(self):
        self.plan(); self.assertEqual([self.put("M1", "main", "Zed Zero"), self.put("M1", "main", "Dina Sol"), self.put("M2", "main", "Ben Uwase", "M9")], [None, None, None]); lost = self.f.look("m1", self.vid, "owner", now=self.t)["lost"]; self.assertEqual(sorted((x["name"], x["ref"]) for x in lost), [("Ben Uwase", "M9"), ("Dina Sol", ""), ("Zed Zero", "")])
        page = self.f.open("m1", self.vid, self.codes["M1"], now=self.t); self.assertEqual(page["mine"], []); self.assertNotIn("Zed", self.words()); self.assertEqual(self.f.add("m1", self.vid, "owner", "main", "M4", lost=next(x["id"] for x in lost if x["name"] == "Dina Sol"), now=self.t), {}); self.assertEqual(len(self.f.look("m1", self.vid, "owner", now=self.t)["lost"]), 2)
        with self.assertRaises(PermissionError): self.f.look("m1", self.vid, "cashier")
        with self.assertRaises(PermissionError): self.f.put("m1", self.vid, "a-wrong-code", "main", "Ama Keza")
        self.assertEqual(self.f.look("m1", self.vid, "owner", now=self.t)["names"][0].keys(), {"id", "q", "ref", "name", "supporters", "state", "shown", "reason"}, "never who supports a name")

    def test_nobody_answers_for_somebody_else_and_an_old_address_stops(self):
        self.plan(needs=1); self.put("M1", "main", "Ben Uwase"); first = self.f.outbox[-1]["code"]; nid = self.names()[("M2", "main")]["id"]; self.assertTrue(self.f.ask("m1", nid)); self.assertRaises(PermissionError, self.f.asked, "m1", first); self.p.register("m2", "RW")
        with self.assertRaises(PermissionError): self.f.asked("m2", self.f.outbox[-1]["code"])
        self.assertEqual(self.f.unput("m1", self.vid, self.codes["M1"], nid, now=self.t), {"refused": "over"}, "he was asked already"); code = self.f.outbox[-1]["code"]; self.assertEqual(self.f.answer("m1", code, True, {"video": "http://x"}, now=self.t), {"refused": "video_address"}); self.assertEqual(self.f.answer("m1", code, False, now=self.t), {}); self.assertEqual(self.names()[("M2", "main")]["state"], "no")
        self.assertEqual(self.f.answer("m1", code, True, now=self.t), {}, "a no may still become a yes"); self.t += 9 * DAY; self.assertEqual(self.f.answer("m1", code, True, now=self.t), {"refused": "over"}); self.assertEqual(self.f.answer("m1", code, False, now=self.t), {}, "and a yes a no at any time")

    def test_one_reminder_a_day_before(self):
        self.plan(needs=1); self.put("M1", "main", "Ben Uwase"); self.put("M1", "main", "Cy Mora"); self.yes("M3", "main")
        self.t += 7 * DAY + 3600; [self.p.flow.tick("hourly", ["m1"], self.t + i * 3600) for i in range(3)]; self.assertEqual([self.p.vault.get(x["to"]) for x in self.told("name_reminder")], ["m2@example.org"])

    def test_a_vote_with_no_names_never_opens_and_plans_are_checked(self):
        self.v.lock_roll("m1", self.vid); self.assertRaises(ValueError, self.v.open, "m1", self.vid); self.assertRaises(ValueError, self.v.create, "m1", "Olga", "bylaw", "yes_no", [], names_later=True); self.assertRaises(ValueError, self.v.create, "m1", "Olga", "election_one_seat", "plurality", [])
        for kw, bad in (({"asks_for": ["q3"]}, "questions"), ({"answer_by": self.t + 20 * DAY}, "dates"), ({"each": 11}, "each"), ({"asks": ["age"]}, "asks")): self.assertEqual(self.plan(**kw), {"refused": bad})
        with self.assertRaises(PermissionError): self.f.plan("m1", self.vid, "cashier")
        self.assertEqual(self.f.open("m1", self.vid, self.codes["M1"], now=self.t), {"when": "over"})

    def test_the_shared_cases_are_current(self): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "vote_forward_vectors.py"), "--check"]).returncode, 0)


if __name__ == "__main__": unittest.main()
