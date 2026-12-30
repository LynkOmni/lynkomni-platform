"""Johnny's LynkVote tasks for putting people forward (leader's options, piece 2). Every figure is worked by hand beside it; names invented."""
import json, unittest

from core import vote_ballot as BL
from tests import test_vote_service as S
from tests import test_vote_forward as T

DAY = T.DAY


class Tasks(T.Base):
    def code(self, ref):
        return next(x["code"] for x in reversed(self.f.outbox) if self.p.vault.get(x["to"]) == f"{ref.lower()}@example.org")

    def test_vot42_a_board_of_two_from_the_first_name_to_the_count(self):
        """Three supporters are needed. Ben gets 3 (M1, M3, M4), Cy 3 (M1, M2, M5), Eva 3 (M2, M3, M4), Dina M4 only 2. Asked: 3 people, 3 messages. Ben and Eva say yes, Cy no. On the ballot: 2 of 4 names. Six vote: Ben 4, Eva 2."""
        self.v.change_rules("m1", self.vid, {"more": []}, "", ["Olga"]); self.v.show("m1", self.vid, [{}]); self.assertEqual(self.plan(needs=3, each=3), {})
        for who, name, ref in (("M1", "Ben Uwase", ""), ("M3", "ben uwase", ""), ("M4", "", "M2"), ("M1", "Cy Mora", ""), ("M2", "Cy Mora", ""), ("M5", "", "m3"), ("M2", "Eva Lind", ""), ("M3", "Eva Lind", ""), ("M4", "Eva Lind", ""), ("M1", "", "M4"), ("M5", "", "M4")): self.assertIsNone(self.put(who, "main", name, ref))
        self.assertEqual({r: (x["supporters"], x["state"]) for (r, _), x in self.names().items()}, {"M2": (3, "asked"), "M3": (3, "asked"), "M5": (3, "asked"), "M4": (2, "gathering")}); self.assertEqual(len(self.told("name_asked")), 3)
        for ref, yes in (("M2", True), ("M5", True), ("M3", False)): self.assertEqual(self.f.answer("m1", self.code(ref), yes, now=self.t), {})
        self.t += 9 * DAY; [self.f.decide("m1", self.vid, "owner", self.names()[(r, "main")]["id"], True, now=self.t) for r in ("M2", "M5")]; self.assertEqual(self.f.ballot("m1", self.vid, "owner", now=self.t), {"ready": {"main": None}}); self.assertEqual(self.v.votes.get(self.vid)["rules"]["candidates"], ["Ben Uwase", "Eva Lind"])
        self.v.lock_roll("m1", self.vid); self.v.open("m1", self.vid); self.t += 12 * DAY; v = self.v.votes.get(self.vid); from core import vote_crypto as V
        for i in range(6): c = self.codes[f"M{i + 1}"]; self.v.cast("m1", self.vid, c, V.public_ballot(V.lock_ballot(self.v.key(v), self.vid, self.v.ballot_contests("m1", self.vid, c), [[int(i < 4), int(i >= 4)]], self.rng)))
        self.v.close("m1", self.vid); cts = self.v.to_open("m1", self.vid, self.rng); pubs = self.v.votes.get(self.vid)["publics"]; self.assertEqual(self.v.publish_tally("m1", self.vid, {j: self.v.trustee_open(pubs, j, self.keys[j], cts, self.vid, self.rng) for j in (2, 3)})["totals"], {"Ben Uwase": 4, "Eva Lind": 2})

    def test_vot43_a_snooper_looks_for_members(self):
        """Somebody with one code types 10 names, 5 of members and 5 invented, two at a time over five questions. Every answer is the same, 10 of 10, and the page never shows which were found; the organiser alone sees the 5 invented ones."""
        self.v.change_rules("m1", self.vid, {"more": [{"id": f"q{i}", "method": "plurality", "candidates": [], "seats": 1} for i in range(2, 6)]}, "", ["Olga"]); self.v.show("m1", self.vid, [{"title": f"T{i}"} for i in range(5)]); self.assertEqual(self.plan(each=2), {}); real = ["Ben Uwase", "Cy Mora", "Eva Lind", "Ben Uwase", "Cy Mora"]
        said = [self.f.put("m1", self.vid, self.codes["M1"], q, n, now=self.t) for i, q in enumerate(["main", "q2", "q3", "q4", "q5"]) for n in (real[i], f"Nobody {i}")]; self.assertEqual(said, [{}] * 10); look = self.f.look("m1", self.vid, "manager", now=self.t); self.assertEqual((len(look["names"]), len(look["lost"])), (5, 5)); self.assertNotIn("Nobody", self.words())

    def test_vot44_pressed_to_stand_and_a_late_change_of_mind(self):
        """Dina is put forward by one person, says yes, is listed, and steps back a day later: she is off the list, the reason is asked of nobody, and the ballot has 2 of 3. Her old answer cannot be brought back by the organiser."""
        self.v.change_rules("m1", self.vid, {"more": []}, "", ["Olga"]); self.v.show("m1", self.vid, [{}]); self.plan(needs=1)
        for r in ("M2", "M3", "M4"): self.assertEqual(self.f.add("m1", self.vid, "owner", "main", r, now=self.t), {}); self.assertEqual(self.f.answer("m1", self.code(r), True, {"about": f"Plan {r}"}, now=self.t), {}); self.f.decide("m1", self.vid, "owner", self.names()[(r, "main")]["id"], True, now=self.t)
        self.t += DAY; self.assertEqual(self.f.answer("m1", self.code("M4"), False, now=self.t), {}); self.assertEqual(self.names()[("M4", "main")]["state"], "withdrawn"); self.assertEqual(self.f.decide("m1", self.vid, "owner", self.names()[("M4", "main")]["id"], True, now=self.t), {"refused": "state"})
        self.t += 8 * DAY; self.assertEqual(self.f.ballot("m1", self.vid, "owner", now=self.t), {"ready": {"main": None}}); self.assertEqual(BL.questions(self.v.votes.get(self.vid)["rules"])[0]["candidates"], ["Ben Uwase", "Cy Mora"]); self.assertNotIn("Dina", json.dumps(self.v.shown(self.vid)) + self.words())


if __name__ == "__main__":
    unittest.main()
