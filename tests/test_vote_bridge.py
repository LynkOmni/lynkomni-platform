"""A house's secret decision and a school's election go through LynkVote (services/vote_bridge.py; section 9B)."""
import json, unittest

from core import vote_crypto as V


class Bridge(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.p.register("m1", "RW"); self.b, self.v = self.p.vote_bridge, self.p.vote; self.rng = V.seeded_rng("bridge")

    def run_(self, made, choices):
        """Opens, casts (by reference), closes, counts with two trustees and certifies."""
        vid = made["vote"]; keys = self.v.key_ceremony("m1", vid, self.rng); self.v.lock_roll("m1", vid); self.v.open("m1", vid); v = self.v.votes.get(vid)
        for ref, vals in choices.items():
            code = made["codes"][ref]; b = V.lock_ballot(self.v.key(v), vid, self.v.ballot_contests("m1", vid, code), [vals], self.rng); self.v.cast("m1", vid, code, V.public_ballot(b))
        self.v.close("m1", vid); cts = self.v.to_open("m1", vid, self.rng); v = self.v.votes.get(vid)
        self.v.publish_tally("m1", vid, {j: self.v.trustee_open(v["publics"], j, keys[j], cts, vid, self.rng) for j in (1, 3)})

    def test_a_weighted_secret_decision_comes_back_as_totals_only_once_certified(self):
        w = {"u1": 40, "u2": 35, "u3": 25, "u4": 10}; made = self.b.motion("m1", "t1", "mia", w, {"u1": "Ann", "u2": "Ben", "u3": "Eve"}, None, "consent-1")
        self.assertEqual(sorted(made["codes"]), ["u1", "u2", "u3"], "a home nobody speaks for has no ballot"); self.assertEqual(self.b.motion("m1", "t1", "mia", w, {}, None, "c"), {"vote": made["vote"], "codes": {}})
        self.run_(made, {"u1": [40, 0], "u3": [0, 25]}); self.assertIsNone(self.b.motion_result("m1", "t1"), "counted is not yet certified")
        self.v.certify("m1", made["vote"]); self.assertEqual(self.b.motion_result("m1", "t1"), {"yes": 40, "no": 25, "here": 65}); self.assertIsNone(self.b.motion_result("m2", "t1"))

    def test_an_election_gives_only_who_was_chosen_and_a_draw_names_nobody_twice(self):
        made = self.b.leader("m1", "e1", "ama", ["l1", "l2"], ["l3", "l4", "l5"], None, "consent-2"); self.run_(made, {"l3": [1, 0], "l4": [1, 0], "l5": [0, 1]}); self.v.certify("m1", made["vote"]); self.assertEqual(self.b.leader_result("m1", "e1"), "l1")
        text = json.dumps([e["payload"] for e in self.p.c.store.since("m1")]); self.assertNotIn("l3", text)

    def test_too_few_ballots_no_yes_or_one_name_start_nothing(self):
        with self.assertRaises(ValueError): self.b.motion("m1", "t2", "mia", {"u1": 1, "u2": 1}, {"u1": "A", "u2": "B"}, None, "c")
        with self.assertRaises(PermissionError): self.b.leader("m1", "e2", "ama", ["a", "b"], ["x", "y", "z"], None, "")
        with self.assertRaises(ValueError): self.b.leader("m1", "e2", "ama", ["a", "a"], ["x", "y", "z"], None, "c")


if __name__ == "__main__":
    unittest.main()
