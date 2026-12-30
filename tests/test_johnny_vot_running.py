"""Johnny's LynkVote tasks for running a vote (leader's options, piece 3). Every figure is worked by hand beside it; names invented."""
import json, os, subprocess, unittest

from core import vote_crypto as V
from tests import test_vote_running as T
from tests.test_vote_service import ROOT

DAY = T.DAY


class Tasks(T.Base):
    def check(self):
        out = subprocess.run(["node", os.path.join(ROOT, "web/site/developers/vote-check/check-vote.mjs"), "/dev/stdin"], input="\n".join(json.dumps(x) for x in self.v.record(self.vid)), capture_output=True, text=True); self.assertEqual(out.returncode, 0, out.stdout + out.stderr)

    def test_vot45_an_address_that_came_back(self):
        """Six voters, M6 has no address: the invitation goes to 5. M2's comes back. M1 and M3 vote. The reminder: 6 - 2 who voted = 4, less M6 and M2 = 2. Paul agrees to M2's new address: one more message, and the letter that went astray opens nothing. M2 votes: 3 ballots. A new address after that opens no second vote: still 3."""
        self.do("plan", "invitation", self.t + DAY); self.do("plan", "reminder", self.t + 4 * DAY); self.v.open("m1", self.vid); self.t += DAY; self.assertEqual(self.r.send("m1", self.r.due("m1")[0]), 5); astray = next(x["code"] for x in self.r.outbox if self.p.vault.get(x["to"]) == "m2@example.org")
        self.r.delivered("m1", self.vid, "M2", False); self.t += DAY; links = {self.p.vault.get(x["to"]): x["code"] for x in self.r.outbox}; self.cast(links["m1@example.org"], [1, 0, 0]); self.cast(links["m3@example.org"], [0, 1, 0])
        self.t += 2 * DAY; self.assertEqual(self.r.send("m1", self.r.due("m1")[0]), 2); self.assertEqual({self.p.vault.get(x["to"]) for x in self.r.outbox[5:]}, {"m4@example.org", "m5@example.org"})
        i = self.do("ask_change", {"kind": "contact", "ref": "M2", "contact": "ben@example.org", "reason": "The email came back"})["id"]; self.assertEqual(self.do("answer_change", i, True, role="manager", by="Paul"), {}); self.assertEqual(len(self.r.outbox), 8)
        with self.assertRaises((PermissionError, TypeError)): self.cast(astray, [0, 0, 1])
        self.cast(self.r.outbox[-1]["code"], [1, 0, 0]); j = self.do("ask_change", {"kind": "contact", "ref": "M2", "contact": "ben2@example.org", "reason": "Changed again"})["id"]; self.do("answer_change", j, True, role="manager", by="Paul")
        with self.assertRaises(PermissionError): self.cast(self.r.outbox[-1]["code"], [0, 0, 1])
        got = self.tally(); self.assertEqual(got["totals"], {"Ama": 2, "Ben": 1, "Cy": 0}); self.check()

    def test_vot46_a_candidate_withdraws_on_the_last_day(self):
        """Nine put three names in order: Ben first 4 times (3 of them Cy next, 1 Ama next), Ama first 3 times, Cy first 2 times. Ben withdraws: Cy 2 + 3 = 5, Ama 3 + 1 = 4, so Cy wins; with Ben in, Cy would have gone out first. Ben's 4 are shown beside him. One person alone cannot do it, and the book has 3 lines about it that hold."""
        self.make("irv", people=10); self.v.open("m1", self.vid); self.t += 2 * DAY; rows = [[3, 1, 2]] * 3 + [[2, 1, 3]] + [[1, 2, 3]] * 3 + [[3, 2, 1]] * 2
        for i, x in enumerate(rows[:7]): self.cast(self.codes[f"M{i + 1}"], x)
        self.assertEqual(self.do("step_back", "main", "Ben", "Elected elsewhere"), {}); self.assertEqual(self.do("answer_step", True).get("refused"), "two_people"); self.assertEqual(self.do("answer_step", True, role="manager", by="Paul"), {})
        for i, x in zip((8, 9), rows[7:]): self.cast(self.codes[f"M{i}"], x)
        got = self.tally(); self.assertEqual((got["winners"], got["stepped_back"]), (["Cy"], {"Ben": 4})); self.check()
        self.p.vote_desk.certify("m1", self.vid, "manager", "Paul"); self.assertEqual(self.do("show", True), {}); b = self.r.book("m1", self.vid, "owner", "Olga"); self.assertEqual(([x["kind"] for x in b["lines"]], b["wrong"]), (["asked", "stepped_back", "shown"], 0)); self.assertNotIn("Elected elsewhere", self.words())

    def test_vot47_one_ballot_for_two_branches(self):
        """Eleven members: 6 North, 5 South. All elect a chair; only North votes on its own hall, which needs more than half of its members: 4 of 6. North: 4 yes, 1 no. South would make it 4 of 11 and fail. The chair: 9 ballots, Ama 5, Ben 4."""
        vid = self.vid = self.v.create("m1", "Olga", "election_one_seat", "plurality", ["Ama", "Ben"], opens_at=self.t + DAY, closes_at=self.t + 9 * DAY, more=[{"method": "yes_no", "candidates": ["yes", "no"], "majority": "absolute", "only": ["North"]}]); self.v.show("m1", vid, [{"title": "Chair"}, {"title": "Hall"}]); self.keys = self.v.key_ceremony("m1", vid, self.rng)
        codes = self.v.import_roll("m1", vid, "upload", T.S.HEADER, [[f"M{i + 1}", f"P{i + 1}", f"m{i + 1}@example.org", "North" if i < 6 else "South", ""] for i in range(11)], "consent-1")["codes"]; self.v.lock_roll("m1", vid); self.assertEqual([x for x in self.p.vote_desk.look("m1", vid, now=self.t) if x["what"] in ("few_asked", "no_question")], [])
        self.v.open("m1", vid); self.t += 2 * DAY; v = self.v.votes.get(vid)
        for ref, x in (("M1", [[1, 0], [1, 0]]), ("M2", [[1, 0], [1, 0]]), ("M3", [[1, 0], [1, 0]]), ("M4", [[0, 1], [1, 0]]), ("M5", [[0, 1], [0, 1]]), ("M7", [[1, 0]]), ("M8", [[1, 0]]), ("M9", [[0, 1]]), ("M10", [[0, 1]])):
            self.v.cast("m1", vid, codes[ref], V.public_ballot(V.lock_ballot(self.v.key(v), vid, self.v.ballot_contests("m1", vid, codes[ref]), x, self.rng)))
        chair, hall = self.tally()["questions"]; self.assertEqual((chair["winners"], chair["totals"]), (["Ama"], {"Ama": 5, "Ben": 4})); self.assertEqual((hall["passed"], hall["totals"]), (True, {"yes": 4, "no": 1})); self.check()


if __name__ == "__main__": unittest.main()
