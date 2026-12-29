"""Paper ballots counted together with the online ones (LynkVote, build section 13): core/vote_paper.py and services/vote_paper.py. Every
expected figure is worked by hand beside it."""
import json, os, unittest

from core import vote_crypto as V, vote_paper as P, vote_voter as R
from tools import vote_paper_vectors
from tests import test_vote_voter as T

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Rules(unittest.TestCase):
    def test_the_scanner_never_decides_what_it_is_not_sure_of(self):
        self.assertEqual(P.read("choose", 3, [1], 99), {"state": "counts", "values": [0, 1, 0]})
        for marks, sure in (([1], 94), ([0, 1], 99), ([5], 99), ([], 99), ([1], True), ([1], 101)): self.assertEqual(P.read("choose", 3, marks, sure)["state"], "person", (marks, sure))
        self.assertEqual(P.read("choose", 3, [], 99, blank=True), {"state": "blank", "values": [0, 0, 0]}); self.assertEqual(P.read("rank", 3, [2, 0], 95)["values"], [2, 0, 1])
        self.assertEqual(P.read("points", 3, {0: 2}, 99)["state"], "person")                                           # 1 of 3 points not given: a person looks
    def test_two_agree_or_a_third(self):
        a, b, c = ({"who": w, "values": v, "aside": x} for w, v, x in (("ana", [1, 0], None), ("bo", None, "unclear"), ("cy", [1, 0], None)))
        self.assertEqual([P.settle(x)["need"] for x in ([], [a], [a, b], [a, a], [a, b, {**c, "values": [0, 1]}])], ["second", "second", "third", "someone_else", None]); self.assertEqual(P.settle([a, b, c])["values"], [1, 0])
    def test_the_draw_is_the_same_for_everyone(self):
        ps = [f"A|{i}" for i in range(1, 601)]; one = P.draw("s", ps); self.assertEqual((len(one), one), (12, P.draw("s", ps[::-1])))      # 2 % of 600
        self.assertEqual((len(P.draw("s", ps[:100])), len(P.draw("s", ps[:3]))), (5, 3)); self.assertNotEqual(one, P.draw("t", ps))              # never fewer than 5, or all of them
        self.assertEqual([P.public_number(x) for x in ("4 71-82.93 1", "1234567", "12345678x", "")], ["47182931", None, None, None])
    def test_vectors_are_current(self): self.assertEqual(open(vote_paper_vectors.OUT, encoding="utf-8").read(), vote_paper_vectors.text())


class Paper(T.Voter):
    def setUp(self): super().setUp(); self.x2 = self.p.vote_paper
    def begin(self, **kw): kw.setdefault("ways", ("online_link", "paper_scan", "postal")); return self.start(**kw)
    def locked(self, vid, vals, seed): v = self.v.votes.get(vid); return V.public_ballot(R.locked_with(seed, self.v.key(v), vid, v["rules"]["contests"], [vals]))
    def scan(self, vid, name, papers):
        self.x2.batch("m1", vid, "ana", name, len(papers))
        for i, vals in enumerate(papers, 1):
            if isinstance(vals, str): self.x2.paper("m1", vid, name, i, aside=vals, people=("ana", "bo"))
            else: self.x2.paper("m1", vid, name, i, self.locked(vid, vals, f"{name}{i}"))
        return self.x2.close_batch("m1", vid, name, "cy")
    def hand(self, vid, paper, vals, seed=None): n = paper.replace("|", ""); return self.x2.by_hand("m1", vid, paper, seed or n, [{"who": w, "values": vals, "aside": None} for w in ("ana", "bo")])

    def test_paper_and_online_make_one_result(self):
        """Online: A, A, B. Paper: B, B, C, one torn. A 2, B 1 + 2 = 3, C 1: B wins, 6 ballots counted."""
        vid = self.begin(n=8)
        for r, x in (("M1", [1, 0, 0]), ("M2", [1, 0, 0]), ("M3", [0, 1, 0])): self.vote(vid, r, x)
        for r in ("M4", "M5", "M6"): self.x2.give("m1", vid, r, "ana")
        self.x2.give("m1", vid, "M7", "ana", way="postal")
        with self.assertRaises(PermissionError): self.vote(vid, "M4", [1, 0, 0])                                       # voted on paper, then tries online
        with self.assertRaises(PermissionError): self.x2.give("m1", vid, "M1", "ana")                                  # voted online, then asks for paper
        with self.assertRaises(PermissionError): self.x2.give("m1", vid, "M4", "bo")
        with self.assertRaisesRegex(ValueError, "4 paper"): self.v.close("m1", vid)
        self.assertEqual(self.scan(vid, "North 1", [[0, 1, 0], [0, 1, 0], [0, 0, 1], "torn"]), 4); self.assertEqual(self.x2.sums("m1", vid), {"given": 4, "back": 0, "counted": 3, "aside": 1, "missing": 0})
        res = self.count(vid); self.assertEqual((res["totals"], res["winners"]), ({"A": 2, "B": 3, "C": 1}, ["B"]))
        with self.assertRaisesRegex(ValueError, "not checked by hand"): self.v.certify("m1", vid)
        self.assertEqual(self.x2.draw("m1", vid, "4718 2931"), ["North 1|1", "North 1|2", "North 1|3"])                 # 3 papers: all of them
        with self.assertRaises(ValueError): self.x2.draw("m1", vid, "99999999")                                        # thrown once
        for p, x in (("North 1|1", [0, 1, 0]), ("North 1|2", [0, 1, 0])): self.assertTrue(self.hand(vid, p, x))
        with self.assertRaisesRegex(ValueError, "1 papers still wait"): self.v.certify("m1", vid)
        self.assertTrue(self.hand(vid, "North 1|3", [0, 0, 1])); self.v.certify("m1", vid)
        self.assertNotIn("M4", self.words()); self.assertEqual(sum(e["type"] == "BallotCast" and e["payload"]["way"] == "paper_scan" for e in self.p.c.store.since("m1")), 3)

    def test_a_wrong_reading_holds_the_result_until_it_is_right(self):
        """Paper: A, A, B, but the second was locked as B. Counted A 1, B 2; put right A 2, B 1."""
        vid = self.begin(cands=("A", "B"), n=4)
        for r in ("M1", "M2", "M3"): self.x2.give("m1", vid, r, "ana")
        self.scan(vid, "S", [[1, 0], [0, 1], [0, 1]]); self.assertEqual(self.count(vid)["totals"], {"A": 1, "B": 2}); self.x2.draw("m1", vid, "12345678")
        self.assertFalse(self.hand(vid, "S|2", [1, 0])); self.assertEqual([e["payload"]["kind"] for e in self.p.c.store.of("m1", "VoteAnomalyFlagged")], ["batch_clash"])
        b = self.locked(vid, [1, 0], "again")
        with self.assertRaisesRegex(ValueError, "whole pile"): self.x2.put_right("m1", vid, "S|2", b, ("ana", "bo"))
        self.hand(vid, "S|1", [1, 0]); self.hand(vid, "S|3", [0, 1])
        with self.assertRaisesRegex(ValueError, "not official"): self.v.certify("m1", vid)
        with self.assertRaises(PermissionError): self.x2.put_right("m1", vid, "S|2", b, ("ana", "ana"))
        self.x2.put_right("m1", vid, "S|2", b, ("ana", "bo")); cts = self.v.to_open("m1", vid, self.rng); v = self.v.votes.get(vid)
        res = self.v.publish_tally("m1", vid, {j: self.v.trustee_open(v["publics"], j, self.keys[j], cts, vid, self.rng) for j in (1, 3)}); self.assertEqual(res["totals"], {"A": 2, "B": 1}); self.v.certify("m1", vid)
        self.assertEqual(self.v.public_list(vid)["not_counted"], 1)

    def test_a_wrong_number_never_opens_a_paper(self):
        vid = self.begin(cands=("A", "B")); self.x2.give("m1", vid, "M1", "ana"); self.scan(vid, "S", [[1, 0]]); self.count(vid); self.x2.draw("m1", vid, "12345678"); self.assertFalse(self.hand(vid, "S|1", [1, 0], "other"))

    def test_changing_between_paper_and_online(self):
        """Where the vote allows changing: online A, then paper B: only the paper counts. B 1."""
        vid = self.begin(cands=("A", "B"), vote_again=True); self.vote(vid, "M1", [1, 0]); self.x2.give("m1", vid, "M1", "ana")
        with self.assertRaises(PermissionError): self.vote(vid, "M1", [1, 0])
        self.scan(vid, "S", [[0, 1]]); self.assertEqual(self.count(vid)["totals"], {"A": 0, "B": 1})

    def test_a_paper_that_came_back(self):
        vid = self.begin(cands=("A", "B")); self.x2.give("m1", vid, "M1", "ana"); self.x2.came_back("m1", vid, "M1", "ana"); self.vote(vid, "M1", [1, 0]); self.assertEqual(self.x2.sums("m1", vid)["missing"], 0); self.assertEqual(self.count(vid)["totals"], {"A": 1, "B": 0}); self.v.certify("m1", vid)

    def test_papers_out_of_nowhere_and_papers_that_vanish(self):
        vid = self.begin(cands=("A", "B")); self.x2.give("m1", vid, "M1", "ana"); self.x2.give("m1", vid, "M2", "ana"); self.x2.batch("m1", vid, "ana", "S", 3); L = lambda i: self.locked(vid, [1, 0], f"S{i}")
        one = self.x2.paper("m1", vid, "S", 1, L(1)); self.assertEqual(self.x2.paper("m1", vid, "S", 1, L(1)), one)                       # sent twice, counted once
        with self.assertRaises(ValueError): self.x2.paper("m1", vid, "S", 1, L(9))
        with self.assertRaises(PermissionError): self.x2.paper("m1", vid, "S", 2, L(1))                                                 # the same locked ballot on another paper
        self.x2.paper("m1", vid, "S", 2, L(2))
        with self.assertRaisesRegex(ValueError, "more papers"): self.x2.paper("m1", vid, "S", 3, L(3))                                   # 3 papers, 2 given out
        with self.assertRaises(ValueError): self.x2.close_batch("m1", vid, "S", "cy")
        with self.assertRaises(PermissionError): self.x2.paper("m1", vid, "S", 3, aside="not_ours", people=("ana", "ana"))
        self.x2.paper("m1", vid, "S", 3, aside="not_ours", people=("ana", "bo")); self.x2.close_batch("m1", vid, "S", "cy"); self.assertEqual(self.x2.sums("m1", vid)["missing"], -1)      # 2 given, 2 counted, 1 not ours

    def test_missing_papers_need_two_people_and_a_reason(self):
        vid = self.begin(cands=("A", "B"))
        for r in ("M1", "M2"): self.x2.give("m1", vid, r, "ana")
        self.scan(vid, "S", [[1, 0]])
        with self.assertRaises(ValueError): self.v.close("m1", vid)
        with self.assertRaises(PermissionError): self.x2.explain("m1", vid, ("ana",), "Taken home")
        self.assertEqual(self.x2.explain("m1", vid, ("ana", "bo"), "Taken home"), 1); self.count(vid); self.assertEqual(self.x2.report("m1", vid)["why"][0]["missing"], 1)

    def test_what_paper_is_never_for(self):
        vid = self.start()
        with self.assertRaises(PermissionError): self.x2.give("m1", vid, "M1", "ana")
        vid = self.begin(closes_at=self.t + 100); self.x2.give("m1", vid, "M1", "ana"); self.t += 200
        with self.assertRaises(PermissionError): self.x2.give("m1", vid, "M2", "ana")
        self.x2.give("m1", vid, "M3", "ana", way="postal"); self.assertEqual(self.scan(vid, "S", [[1, 0, 0], [1, 0, 0]]), 2)                 # posted in time and scanned after the end
