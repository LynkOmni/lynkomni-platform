"""Johnny's LynkVote tasks for a room, paper and a meeting (leader's options, piece 5). Every figure is worked by hand beside it; names invented."""
import json, os, subprocess, unittest

from core import vote_crypto as V
from tests import test_vote_running as T
from tests.test_vote_service import ROOT

DAY = T.DAY
WAYS = ("online_link", "supervised", "postal")


class Tasks(T.Base):
    def setUp(self): super().setUp(); self.z = self.p.vote_room
    def zo(self, name, *a, role="owner", by="Olga", **kw): return getattr(self.z, name)("m1", self.vid, role, by, *a, **{**({"now": self.t} if name not in ("rooms_of", "sums", "waiting", "list_vote") else {}), **kw})
    def locked(self, vals): v = self.v.votes.get(self.vid); return V.public_ballot(V.lock_ballot(self.v.key(v), self.vid, v["rules"]["contests"], vals, self.rng))
    def check(self):
        out = subprocess.run(["node", os.path.join(ROOT, "web/site/developers/vote-check/check-vote.mjs"), "/dev/stdin"], input="\n".join(json.dumps(x) for x in self.v.record(self.vid)), capture_output=True, text=True); self.assertEqual(out.returncode, 0, out.stdout + out.stderr)

    def test_vot51_a_village_votes_online_in_a_hall_and_on_paper(self):
        """Twelve voters. Online M1 Ama, M2 Ben. In the hall M3 Ama, M4 Ama, M5 Cy. Four ask for paper: three come back, Ama, Ben and one with
        two crosses. Ama 1 + 2 + 1 = 4, Ben 1 + 1 = 2, Cy 1: 7 ballots count; 4 - 2 - 1 spoilt = 1 paper ballot never came."""
        self.make(people=12, ways=WAYS); hall = self.zo("open_room", "Village hall")
        self.assertEqual(self.z.let_in("m1", self.vid, hall["id"], "owner", "Olga", "M3", self.t), {"refused": "state"}); self.v.open("m1", self.vid); self.t += 2 * DAY
        self.cast(self.codes["M1"], [1, 0, 0]); self.cast(self.codes["M2"], [0, 1, 0]); let = lambda ref, **k: self.z.let_in("m1", self.vid, hall["id"], k.get("role", "owner"), k.get("by", "Olga"), ref, self.t)
        with self.assertRaises(PermissionError): let("M3", role="staff", by="Vic")
        self.assertEqual([let("M1")["refused"], let("M99")["refused"]], ["voted", "ref"])
        for ref, vals in (("M3", [1, 0, 0]), ("M4", [1, 0, 0]), ("M5", [0, 0, 1])):
            code = let(ref)["code"]; seen = self.z.enter(hall["id"], hall["key"], code.lower(), self.t); self.assertNotIn(ref, json.dumps(seen, default=str)); self.z.cast(hall["id"], hall["key"], self.locked([vals]))
            self.assertEqual(self.z.enter(hall["id"], hall["key"], code, self.t), {"refused": "code"}, "a code opens once")
            with self.assertRaises(PermissionError): self.z.cast(hall["id"], hall["key"], self.locked([[0, 1, 0]]))
        late = let("M6")["code"]; self.assertEqual(self.z.enter(hall["id"], hall["key"], late, self.t + 601), {"refused": "code"}); self.assertEqual(self.z.enter(hall["id"], hall["key"], "AAAAAA", self.t + 601)["refused"], "wait" if self.z.rooms.get(hall["id"])["wrong"] % 5 == 0 else "code")
        with self.assertRaises(PermissionError): self.z.enter(hall["id"], "another tablet", late, self.t)
        self.assertEqual([self.zo("to_paper", r) for r in ("M7", "M8", "M9", "M10")] + [self.zo("to_paper", "M1"), self.zo("to_paper", "M7")], [{}] * 4 + [{"refused": "voted"}, {"refused": "asked"}])
        with self.assertRaises(PermissionError): self.cast(self.codes["M7"], [1, 0, 0])
        self.assertEqual(let("M7"), {"refused": "paper"}); pile = [{"answers": [[1, 0, 0]]}, {"answers": [[0, 1, 0]]}, None]; i = self.zo("type_pile", pile)["id"]
        self.assertEqual(self.zo("type_pile", pile, i, by="Paul", role="manager"), {"joined": 2, "spoilt": 1}); self.assertEqual(self.zo("sums"), {"asked": 4, "joined": 2, "spoilt": 1, "left": 1})
        self.assertEqual(self.zo("back_online", "M7"), {"refused": "state"}, "a paper has no name: once some are counted nobody goes back online")
        self.t += 9 * DAY; got = self.tally(); self.assertEqual((got["totals"], got["winners"]), ({"Ama": 4, "Ben": 2, "Cy": 1}, ["Ama"])); self.check()
        book = json.dumps(self.r.book("m1", self.vid, "owner", "Olga"), default=str); self.assertFalse([x for x in ("M3", "M4", "M5", "M7") if f'"{x}' in book], "the book never says who")
        self.assertFalse(self.z.rooms.get(hall["id"])["open"], "every room closes with the vote")

    def test_vot52_two_people_type_a_pile(self):
        """Five ask for paper; five ballots of two questions. Paul's second and fifth differ from Olga's: both numbers are named, nothing joins. Six ballots for five people are too many. After Paul looks again all 5 join: chair Ama 3, Ben 2; fee yes 4, no 1."""
        self.make(people=8, ways=WAYS, more=[{"method": "yes_no", "candidates": ["Yes", "No"]}]); self.v.show("m1", self.vid, [{"title": "Chair"}, {"title": "Fee"}]); self.v.open("m1", self.vid); self.t += 2 * DAY
        for i in range(1, 6): self.zo("to_paper", f"M{i}")
        A, B, Y, N = [1, 0, 0], [0, 1, 0], [1, 0], [0, 1]; mine = [{"answers": x} for x in ([A, Y], [B, Y], [A, N], [B, Y], [A, Y])]; his = [dict(x) for x in mine]; his[1] = {"answers": [A, Y]}; his[4] = None
        self.assertEqual(self.zo("type_pile", mine + mine[:1]), {"refused": "many"}); self.assertEqual(self.zo("type_pile", [{"answers": [[1, 1, 0], Y]}]), {"refused": "marks", "numbers": [1]}); i = self.zo("type_pile", mine)["id"]; self.assertEqual(self.zo("type_pile", mine[:1]), {"refused": "many"}, "a pile that waits counts too")
        self.assertEqual(self.zo("waiting"), [{"id": i, "by": "Olga", "many": 5}]); self.assertEqual(self.zo("type_pile", his, i, role="manager", by="Paul"), {"refused": "differs", "numbers": [2, 5]}); self.assertEqual(self.zo("sums")["joined"], 0)
        self.assertEqual(self.zo("back_online", "M1"), {}); self.assertEqual(self.zo("type_pile", mine, i, role="manager", by="Paul"), {"refused": "many"}); self.assertEqual(self.zo("to_paper", "M1"), {})
        self.assertEqual(self.zo("type_pile", mine, i, role="manager", by="Paul"), {"joined": 5, "spoilt": 0}); self.assertEqual(self.zo("back_online", "M1"), {"refused": "state"})
        got = self.tally()["questions"]; self.assertEqual((got[0]["totals"], got[1]["totals"]), ({"Ama": 3, "Ben": 2, "Cy": 0}, {"Yes": 4, "No": 1})); self.check()
        for kw in ({"weights": True}, {"only": ["North"]}):
            with self.assertRaises(ValueError): self.v.create("m1", "Olga", "election_one_seat", "plurality", ["A", "B"], ways=WAYS, **kw)

    def test_vot53_ten_minutes_in_a_meeting(self):
        """Six members, open for 10 minutes. The screen says how many voted only from 5 up: after 4 nothing, after 5 five. A stranger with the code gets the same answer as a member and no link; M2 gets a new link at the address on the list. The own page shows the vote as open, then its result."""
        self.make(people=6); self.assertEqual(self.zo("meet", 1), {"refused": "minutes"}); self.t += DAY; self.assertEqual(self.zo("meet", 10)["refused"], "not_ready"); self.assertEqual(self.v.votes.get(self.vid)["rules"]["closes_at"], self.t + 8 * DAY); d = self.p.vote_desk; k = d._k(self.vid); k["trustees"] = ["Rita", "Sam", "Tom"]; d.kept.put(self.vid, k); self.p.vote_desk.test("m1", self.vid, "owner", self.rng); self.zo("list_vote", True); code = self.zo("meet", 10)["code"]
        self.assertEqual(self.z.screen(code.lower(), self.t)["closes_at"], self.t + 600); self.assertEqual(self.z.screen("ZZZZZZ", self.t), {"state": "none"}); self.assertEqual([x["is"] for x in self.z.home("m1", self.t)], ["open"])
        a = self.z.ask_link(code, "M2", "m2@example.org", "dev-1", self.t); b = self.z.ask_link(code, "M9", "stranger@example.org", "dev-2", self.t); self.assertEqual(a, b); out = [x for x in self.p.vote_voter.outbox if x["kind"] == "new_code"]; self.assertEqual(len(out), 1)
        for r in ("M1", "M3", "M4", "M5"): self.cast(self.codes[r], [1, 0, 0])
        self.assertIsNone(self.z.screen(code, self.t)["voted"]); self.cast(out[0]["code"], [0, 1, 0]); self.assertEqual(self.z.screen(code, self.t)["voted"], 5)
        self.t += 601; got = self.tally(); self.assertEqual(got["totals"], {"Ama": 4, "Ben": 1, "Cy": 0}); self.v.certify("m1", self.vid); self.assertEqual(self.z.home("m1", self.t), []); self.do("show", True); self.assertEqual([x["is"] for x in self.z.home("m1", self.t)], ["results"]); self.check()


if __name__ == "__main__": unittest.main()
