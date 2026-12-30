"""Johnny's LynkVote tasks for what one ballot can ask (leader's options, piece 1). Every figure is worked by hand beside it; names invented."""
import json, unittest

from core import vote_crypto as V, vote_voter as R
from tests import test_vote_service as S
from tests.test_johnny_vot import Vot


class Tasks(Vot):
    def begin(self, method, cands, rows, **kw):
        vid = self.v.create("m1", "Olga", kw.pop("kind", "election_one_seat"), method, cands, **kw); self.keys = self.v.key_ceremony("m1", vid, self.rng); self.codes = self.v.import_roll("m1", vid, "upload", S.HEADER, rows, "consent-1")["codes"]; self.v.lock_roll("m1", vid); self.v.open("m1", vid); return vid
    def made(self, vid, ref, answers, contests=None):
        o = self.x.open("m1", vid, self.codes[ref]); return V.public_ballot(R.locked_with("s" + ref, o["key"], vid, contests or o["contests"], answers))
    def all_vote(self, vid, answers): [self.v.cast("m1", vid, self.codes[f"M{i + 1}"], self.made(vid, f"M{i + 1}", a)) for i, a in enumerate(answers)]
    def outsider(self, vid):
        from tests import test_vote_checker as C
        code, steps = C.Checker.run_tool(self, json.loads(json.dumps(list(self.v.record(vid)), ensure_ascii=False))); self.assertEqual(code, 0, steps); return steps

    def test_vot36_one_ballot_for_the_whole_meeting(self):
        """Three questions, five members, one receipt each. Chair in order: first places Ama 2, Bola 1, Chidi 2; Bola goes out, her voter's second is Chidi, so Chidi has 3 of 5. Fee: 3 yes, 1 no, 1 abstain; 3 of 4 is 75%, above two thirds. Works, up to two each: Roof 4, Garden 2, Library 2."""
        more = [{"method": "yes_no", "candidates": ["yes", "no", "abstain"], "majority": "two_thirds"}, {"method": "approval", "candidates": ["Roof", "Garden", "Library"], "least": 1, "most": 2}]; vid = self.begin("irv", ["Ama", "Bola", "Chidi"], S.roll(5), more=more)
        self.all_vote(vid, [[[1, 2, 3], [1, 0, 0], [1, 1, 0]], [[1, 3, 2], [1, 0, 0], [1, 0, 0]], [[0, 1, 2], [1, 0, 0], [0, 1, 1]], [[0, 0, 1], [0, 1, 0], [1, 0, 1]], [[3, 2, 1], [0, 0, 1], [1, 0, 0]]])
        q = self.count(vid)["questions"]; self.assertEqual((q[0]["winners"], q[1]["totals"], q[1]["passed"], q[2]["totals"], q[2]["winners"]), (["Chidi"], {"yes": 3, "no": 1, "abstain": 1}, True, {"Roof": 4, "Garden": 2, "Library": 2}, ["Roof"])); self.assertEqual(len(self.v.public_list(vid)["codes"]), 5); self.outsider(vid)

    def test_vot37_a_changed_page_asks_for_more_than_is_allowed(self):
        """Up to two of three may be ticked, at least one. Four forged ballots: three ticks with a proof made for three; none at all; the answers of two questions under each other's name; only one question answered. All 4 refused; the honest one counts, 1 vote."""
        more = [{"method": "approval", "candidates": ["X", "Y", "Z"], "least": 1, "most": 2}]; vid = self.begin("approval", ["Roof", "Garden", "Library"], S.roll(2), least=1, most=2, more=more); c = self.codes["M1"]; con = self.x.open("m1", vid, c)["contests"]
        wide = [{**k, "totals": [0, 1, 2, 3]} for k in con]; good = self.made(vid, "M1", [[1, 1, 0], [0, 0, 1]]); forged = [self.made(vid, "M1", [[1, 1, 1], [1, 0, 0]], wide), self.made(vid, "M1", [[0, 0, 0], [1, 0, 0]], wide), self.made(vid, "M1", [[1, 0, 0], [0, 1, 0]], [con[1], con[0]]), good[:1]]; no = 0
        for b in forged:
            with self.assertRaises((ValueError, PermissionError)): self.v.cast("m1", vid, c, b)
            no += 1
        self.assertEqual(no, 4); self.v.cast("m1", vid, c, good); q = self.count(vid)["questions"]; self.assertEqual([x["totals"] for x in q], [{"Roof": 1, "Garden": 1, "Library": 0}, {"X": 0, "Y": 0, "Z": 1}]); self.outsider(vid)

    def test_vot38_shares_not_heads(self):
        """1,000 shares: 510, 250 and 240. The motion needs more than half of all shares. Two people with 490 say yes, one with 510 says no: 490 is below 500, refused. When only the one with 510 says yes, 510 is above 500 and it passes, one person of three. Several ticks cannot be asked where people hold shares."""
        rows = [["M1", "a", "a@example.org", "", "510"], ["M2", "b", "b@example.org", "", "250"], ["M3", "c", "c@example.org", "", "240"]]
        for votes, totals, passed in (([[0, 510, 0], [250, 0, 0], [240, 0, 0]], {"yes": 490, "no": 510, "abstain": 0}, False), ([[510, 0, 0], [0, 250, 0], [0, 0, 240]], {"yes": 510, "no": 250, "abstain": 240}, True)):
            vid = self.begin("yes_no", ["yes", "no", "abstain"], rows, kind="bylaw", majority="absolute", weights=True); self.all_vote(vid, [[v] for v in votes]); r = self.count(vid); self.assertEqual((r["totals"], r["passed"]), (totals, passed)); self.outsider(vid)
        with self.assertRaises(ValueError): self.v.create("m1", "Olga", "election_one_seat", "approval", ["A", "B"], weights=True)
        vid = self.begin("yes_no", ["yes", "no", "abstain"], rows, kind="bylaw", weights=True)
        with self.assertRaises((ValueError, PermissionError)): self.v.cast("m1", vid, self.codes["M3"], self.made(vid, "M3", [[510, 0, 0]], [{**self.x.open("m1", vid, self.codes["M3"])["contests"][0], "values": [0, 510], "totals": [510]}]))

    def test_vot39_money_for_the_village(self):
        """10,000 to spend; Roof 5,000, Garden 3,000, Library 4,000, Benches 2,000. Three people with 10 points each: Roof 4 + 5 + 0 = 9, Garden 3 + 0 + 6 = 9, Library 3 + 5 + 0 = 8, Benches 0 + 0 + 4 = 4. Roof and Garden cost 8,000; Library would make 12,000 and is passed over; Benches make 10,000. Nothing is left."""
        vid = self.begin("budget", ["Roof", "Garden", "Library", "Benches"], S.roll(3), points=10, costs={"Roof": 5000, "Garden": 3000, "Library": 4000, "Benches": 2000}, budget_total=10000); self.all_vote(vid, [[[4, 3, 3, 0]], [[5, 0, 5, 0]], [[0, 6, 0, 4]]]); r = self.count(vid)
        self.assertEqual((r["totals"], sorted(r["funded"]), r["left"]), ({"Roof": 9, "Garden": 9, "Library": 8, "Benches": 4}, ["Benches", "Garden", "Roof"], 0)); self.outsider(vid)

    def test_vot40_strong_wishes_cost_their_square(self):
        """Nine points each. 2, 2 and 1 cost 4 + 4 + 1 = 9: allowed. 3 and 1 cost 10: the page stops it before anything is locked. A device that sends 3, 3, 3 (27) all the same is not counted and is told: 1. Left: Park 2 + 3 = 5, Well 2, Road 1."""
        self.assertEqual((R.look("credits", 3, {0: 2, 1: 2, 2: 1})["stop"], R.look("credits", 3, {0: 3, 1: 1})["stop"]), (None, "credits_over")); vid = self.begin("quadratic", ["Park", "Well", "Road"], S.roll(3)); self.all_vote(vid, [[[2, 2, 1]], [[3, 0, 0]], [[3, 3, 3]]]); r = self.count(vid)
        self.assertEqual((r["counts"], r["winners"], r["refused"]), ({"Park": 5, "Well": 2, "Road": 1}, ["Park"], 1)); self.outsider(vid)

    def test_vot41_nobody_above_half(self):
        """Seven votes: Ama 3, Bola 3, Chidi 1. Half of 7 is 3.5, so nobody is elected and Ama and Bola go on. In the second vote Chidi's voter chooses Bola: 4 to 3."""
        vid = self.begin("two_round", ["Ama", "Bola", "Chidi"], S.roll(7)); one = lambda i, n=3: [[int(k == i) for k in range(n)]]; self.all_vote(vid, [one(0)] * 3 + [one(1)] * 3 + [one(2)]); r = self.count(vid); self.assertEqual((r["winners"], sorted(r["second_round"])), ([], ["Ama", "Bola"])); self.outsider(vid)
        vid = self.begin("plurality", ["Ama", "Bola"], S.roll(7)); self.all_vote(vid, [one(0, 2)] * 3 + [one(1, 2)] * 4); r = self.count(vid); self.assertEqual((r["totals"], r["winners"]), ({"Ama": 3, "Bola": 4}, ["Bola"]))


for _n in [n for n in dir(Vot) if n.startswith("test")]: setattr(Tasks, _n, None)


if __name__ == "__main__":
    unittest.main()
