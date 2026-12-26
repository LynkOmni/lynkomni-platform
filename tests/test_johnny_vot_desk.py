"""Johnny's LynkVote tasks for the organiser's side (blueprint 68.14, build section 14). Every figure is worked by hand; names invented."""
import json, unittest
from unittest import mock

from core import vote_crypto as V, vote_desk as D
from tests import test_vote_service as S
from tests.test_johnny_vot import Vot
from tools import vote_desk_vectors

DAY = 86400


class Desk(Vot):
    def setUp(self): super().setUp(); self.d = self.p.vote_desk
    def ready(self, n=6, rows=None, trustees=("Rita", "Sam", "Tom"), days=14, lock=True, **kw):
        """A vote set up but not opened: opens in `days`, lasts two days."""
        kw = {"opens_at": self.t + days * DAY, "closes_at": self.t + (days + 2) * DAY, "quorum": 3, **kw}; vid = self.v.create("m1", "Olga", "election_one_seat", "plurality", ["Ama", "Bola", "Chidi"], **kw)
        self.d.people("m1", vid, "owner", trustees=list(trustees), maker="Uma", giver="Vic"); self.keys = self.v.key_ceremony("m1", vid, self.rng)
        self.codes = self.v.import_roll("m1", vid, "upload", S.HEADER, rows or S.roll(n), "consent-1")["codes"]; self.v.lock_roll("m1", vid) if lock else None; return vid
    def found(self, vid): return {x["what"]: x["n"] for x in self.d.look("m1", vid)}


for _n in [n for n in dir(Vot) if n.startswith("test")]: setattr(Desk, _n, None)


class Tasks(Desk):
    def test_vot29_a_union_vote_with_five_things_wrong(self):
        """A union asks 14 days of notice and half of its members. The vote opens in 10 days with no least turnout, the choice Ama is also a trustee, and the sheets are made and given by one person: 2 errors stop it, 3 warnings (notice 14, quorum 5,000, not tested) are told.
        Put right one by one: half of 6 is 3 voters; 5, 4, 3, 2, 1, 0 left; then it opens on its day."""
        self.v.set_up_governance("m1", "Olga", "union"); vid = self.ready(days=10, quorum=None, rows=[[f"M{i}", f"Member {i}", f"m{i}@example.org", "", "1"] for i in range(1, 7)], trustees=("ama", "Sam", "Tom"), ways=("online_link", "basic_phone_menu")); self.d.people("m1", vid, "manager", maker="Uma", giver="UMA"); left = []
        self.assertEqual(self.found(vid), {"candidate_trustee": 1, "same_giver": 0, "short_notice": 14, "low_quorum": 5000, "not_tested": 0}); left.append(5)
        with self.assertRaisesRegex(ValueError, "candidate_trustee,same_giver"): self.d.open("m1", vid, "owner")
        self.d.people("m1", vid, "owner", giver="Vic"); left.append(len(self.found(vid))); k = self.d._k(vid); self.d.kept.put(vid, {**k, "trustees": ["Rita", "Sam", "Tom"]}); left.append(len(self.found(vid)))
        self.v.change_rules("m1", vid, {"quorum": 3}, "", ["Olga"]); left.append(len(self.found(vid))); self.v.change_rules("m1", vid, {"opens_at": self.t + 14 * DAY, "closes_at": self.t + 16 * DAY}, "", ["Olga"]); left.append(len(self.found(vid)))
        self.assertEqual(self.d.test("m1", vid, "owner", self.rng), {"right": True, "totals": [2, 1, 1]}); left.append(len(self.found(vid))); self.assertEqual(left, [5, 4, 3, 2, 1, 0]); self.d.open("m1", vid, "owner"); self.assertEqual(self.v.votes.get(vid)["state"], "open")

    def test_vot30_the_test_before_the_vote(self):
        """3 choices: 4 test ballots, 2 + 1 + 1. A name corrected afterwards makes the test old. A machine that adds one too many shows 3, 2, 2 and is not right. Nothing of a test is on the vote's own list or in the log."""
        vid = self.ready(); before = len(self.p.c.store.since("m1")); self.assertEqual(D.test_choices(3), [0, 0, 1, 2]); self.assertTrue(self.d.test("m1", vid, "owner", self.rng)["right"]); self.assertNotIn("not_tested", self.found(vid))
        self.v.change_rules("m1", vid, {"candidates": ["Ama", "Bola", "Chidinma"]}, "", ["Olga"]); self.assertIn("not_tested", self.found(vid)); real = V.combine
        with mock.patch.object(V, "combine", lambda *a: real(*a) + 1): self.assertEqual(self.d.test("m1", vid, "owner", self.rng), {"right": False, "totals": [3, 2, 2]})
        self.assertIn("not_tested", self.found(vid)); self.assertEqual((len(self.p.c.store.since("m1")), self.v.ballots.items()), (before, []))
        with self.assertRaises(PermissionError): self.d.test("m1", vid, "cashier", self.rng)

    def test_vot31_a_storm_on_the_last_day(self):
        """The vote closes at hour 48. At hour 47 Olga asks for 24 hours more. Her own yes does not count, a wrong hour is refused, Paul's yes does: it closes at hour 72. M1 votes at hour 60. At hour 72 M2 is too late. Counted: 1."""
        vid = self.ready(days=0); self.d.open("m1", vid, "owner"); end = self.t + 48 * 3600; self.t += 47 * 3600; ask = lambda at, why: self.d.ask_later("m1", vid, "owner", "Olga", at, why)
        for at, why in ((end - 3600, "storm"), (end, "storm"), (end + DAY, " ")):
            with self.assertRaises(ValueError): ask(at, why)
        ask(end + DAY, "storm, no power in the north")
        with self.assertRaisesRegex(PermissionError, "two_people"): self.d.agree_later("m1", vid, "owner", "olga ")
        self.d.agree_later("m1", vid, "manager", "Paul"); self.t += 13 * 3600; self.vote(vid, "M1", [1, 0, 0]); self.t += 12 * 3600
        with self.assertRaises(PermissionError): self.vote(vid, "M2", [1, 0, 0])
        self.assertEqual(self.count(vid)["totals"], {"Ama": 1, "Bola": 0, "Chidi": 0}); e = next(x["payload"] for x in self.p.c.store.since("m1") if x["type"] == "VoteRulesChanged"); self.assertEqual(e["approvers"], 2)

    def test_vot32_live_turnout_points_at_nobody(self):
        """North 12, South 8, Office 3: 23 voters. 6, 4 and 2 vote: 12 of 23 = 52.17%. Office is under 5; hidden alone it could be worked out, so South hides with it. Shown: North 6 of 12. Reminders go to 23 - 12 = 11."""
        rows = [[f"M{i}", f"Member {i}", f"m{i}@example.org", "North" if i <= 12 else "South" if i <= 20 else "Office", "1"] for i in range(1, 24)]; vid = self.ready(rows=rows, days=0); self.d.open("m1", vid, "owner")
        for i in [*range(1, 7), *range(13, 17), 21, 22]: self.vote(vid, f"M{i}", [1, 0, 0])
        t = self.d.turnout("m1", vid); self.assertEqual(t, {"voters": 23, "voted": 12, "share_bp": 5217, "groups": {"North": [6, 12]}, "hidden": 2}); self.assertNotIn("Member", json.dumps(t)); self.assertEqual(self.v.remind("m1", vid, 1), 11); self.assertEqual(self.found(vid)["small_group"], 1)

    def test_vot33_who_may_say_the_result_is_official(self):
        """Olga set the vote up: her own yes is refused, a cashier's too; Paul's makes it official. 2 of 3 for Ama. Certified once."""
        vid = self.ready(days=0, n=3); self.d.open("m1", vid, "owner")
        for r, v in (("M1", [1, 0, 0]), ("M2", [1, 0, 0]), ("M3", [0, 1, 0])): self.vote(vid, r, v)
        self.assertEqual(self.count(vid)["winners"], ["Ama"]); go = lambda role, by: self.d.certify("m1", vid, role, by)
        for role, by in (("owner", "Olga"), ("owner", " OLGA"), ("cashier", "Paul")):
            with self.assertRaises(PermissionError): go(role, by)
        self.assertEqual(len(go("manager", "Paul")["certificate_sha256"]), 64)
        with self.assertRaises(ValueError): go("manager", "Paul")

    def test_vot34_a_roll_from_an_old_file(self):
        """9 members: M8 and M9 have no way to be reached, M2 and M3 share an email, and two shareholders are the only ones with 7 and 12 shares. Told: 2, 1 and 2; nothing stops the vote. The log names nobody."""
        rows = [[f"M{i}", f"Member {i}", "" if i > 7 else "m2@example.org" if i == 3 else f"m{i}@example.org", "", {5: "7", 6: "12"}.get(i, "1")] for i in range(1, 10)]; vid = self.ready(rows=rows); f = self.found(vid)
        self.assertEqual({k: f[k] for k in ("no_contact", "same_contact", "share_shows")}, {"no_contact": 2, "same_contact": 1, "share_shows": 2}); self.assertEqual(D.stops(self.d.look("m1", vid)), []); self.assertNotIn("Rita", self.words()); self.assertNotIn("example.org", self.words())

    def test_vot35_more_than_half_of_all_members(self):
        """A by-law change needs more than half of all 6 members, not of those who came. 3 yes, 0 no: 3 is half, not more, so it fails. 4 yes, 1 no: passes. An outsider's own check of the record says the same."""
        from tests.test_vote_checker import Checker
        for yes, no, passes in ((3, 0, False), (4, 1, True)):
            vid = self.v.create("m1", "Olga", "bylaw", "yes_no", ["yes", "no", "abstain"], majority="absolute"); keys = self.v.key_ceremony("m1", vid, self.rng); codes = self.v.import_roll("m1", vid, "upload", S.HEADER, S.roll(6), "c")["codes"]; self.v.lock_roll("m1", vid); self.v.open("m1", vid)
            for i in range(yes + no): c = codes[f"M{i + 1}"]; self.v.cast("m1", vid, c, self.lock(vid, c, [1, 0, 0] if i < yes else [0, 1, 0], str(i)))
            self.codes, self.keys = codes, keys; self.assertIs(self.count(vid)["passed"], passes); code, steps = Checker.run_tool(self, json.loads(json.dumps(list(self.v.record(vid))))); self.assertEqual(code, 0, steps)

    def test_the_shared_cases_are_current(self):
        self.assertEqual(open(vote_desk_vectors.OUT, encoding="utf-8").read(), json.dumps(vote_desk_vectors.build(), ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    unittest.main()
