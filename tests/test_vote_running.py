"""Running a vote (services/vote_running.py, core/vote_running.py; LynkVote, every option on screen, piece 3)."""
import json, os, subprocess, sys, unittest

from core import vote_ballot as BL, vote_crypto as V
from tests import test_vote_service as S
from tests.test_vote_service import ROOT

DAY = 86400


class Base(unittest.TestCase):
    def setUp(self):
        S.Base.setUp(self); self.t = 1_800_000_000; self.v.now = lambda: self.t; self.r = self.p.vote_running
        self.make()
    def make(self, method="plurality", people=6, names=("Ama", "Ben", "Cy"), **kw):
        self.vid = self.v.create("m1", "Olga", "election_one_seat", method, list(names), opens_at=self.t + DAY, closes_at=self.t + 9 * DAY, **{"vote_again": False, **kw}); self.v.show("m1", self.vid, [{"title": "Chair"}]); self.keys = self.v.key_ceremony("m1", self.vid, self.rng)
        self.codes = self.v.import_roll("m1", self.vid, "upload", S.HEADER, [[f"M{i + 1}", f"Person {i + 1}", "" if i == 5 else f"m{i + 1}@example.org", "North" if i < 4 else "South", ""] for i in range(people)], "consent-1")["codes"]; self.v.lock_roll("m1", self.vid)
    def cast(self, code, values):
        v = self.v.votes.get(self.vid); b = V.public_ballot(V.lock_ballot(self.v.key(v), self.vid, self.v.ballot_contests("m1", self.vid, code), [values], self.rng)); return self.v.cast("m1", self.vid, code, b)
    def tally(self):
        self.v.close("m1", self.vid); cts = self.v.to_open("m1", self.vid, self.rng); v = self.v.votes.get(self.vid); return self.v.publish_tally("m1", self.vid, {j: self.v.trustee_open(v["publics"], j, self.keys[j], cts, self.vid, self.rng) for j in (1, 2)})
    def do(self, name, *a, role="owner", by="Olga", **kw): return getattr(self.r, name)("m1", self.vid, role, by, *a, **{"now": self.t, **kw})
    def words(self): return json.dumps([e["payload"] for e in self.p.c.store.since("m1")])


class Running(Base):
    def test_a_message_with_own_words_on_its_day(self):
        self.assertEqual([self.do("plan", "invitation", self.t + DAY, "Vote!", "Vote at www.bad.example today").get("refused"), self.do("plan", "reminder", self.t, "", "").get("refused"), self.do("plan", "reminder", self.t + 3 * DAY, to="group", group="West").get("refused")], ["address", "dates", "group"])
        with self.assertRaises(PermissionError): self.do("plan", "reminder", self.t + 3 * DAY, role="staff", by="Vic")
        self.assertIn("id", self.do("plan", "invitation", self.t + DAY, "Dear {name}", "Please vote in {vote}: we choose our chair.")); one = self.do("plan", "reminder", self.t + 3 * DAY)["id"]; self.assertEqual(self.do("plan", "reminder", self.t + 3 * DAY + 3600).get("refused"), "too_close")
        self.v.open("m1", self.vid); self.t += DAY; self.assertEqual(len(self.r.due("m1")), 1); self.assertEqual(self.r.send("m1", self.r.due("m1")[0]), 5); first = self.r.outbox[0]; self.assertEqual((first["subject"], first["words"]), ("Dear Person 1", "Please vote in Chair: we choose our chair."))
        self.t += 2 * DAY; self.cast(first["code"], [1, 0, 0])                                                  # the link of the message opens the voter's one place
        with self.assertRaises(PermissionError): self.cast(self.codes["M1"], [1, 0, 0])
        self.assertEqual([x["people"] for x in self.r.planned("m1", self.vid, "owner", "Olga")], [5, 4]); self.assertEqual(self.r.send("m1", one), 4); self.assertNotIn("m1@example.org", [self.p.vault.get(x["to"]) for x in self.r.outbox[5:]]); self.assertEqual(self.r.send("m1", one), 0)
        w = self.words(); self.assertFalse([x for x in ("Person", "example.org", "our chair", first["code"], "M1\"") if x in w])
        late = self.do("plan", "reminder", self.t + 5 * DAY)["id"]; self.t += 7 * DAY; self.assertEqual(self.r.due("m1"), []); self.assertEqual(self.r.msgs.get(late)["state"], "stopped")

    def test_a_voter_is_corrected_and_added_by_two_people(self):
        self.v.open("m1", self.vid); self.t += 2 * DAY; self.r.delivered("m1", self.vid, "M2", False); self.assertEqual(self.r.not_reached("m1", self.vid, "owner", "Olga"), ["M2", "M6"]); old = self.v.link(self.vid, "M2")
        self.assertEqual(self.do("ask_change", {"kind": "contact", "ref": "m2", "contact": "new@example.org"}).get("refused"), "reason"); i = self.do("ask_change", {"kind": "contact", "ref": "m2", "contact": "new@example.org", "reason": "It came back"})["id"]
        self.assertEqual([self.do("answer_change", i, True).get("refused"), self.do("answer_change", i, True, by="Paul", role="manager")], ["two_people", {}]); new = self.r.outbox[-1]; self.assertEqual(self.p.vault.get(new["to"]), "new@example.org")
        for dead in (old, self.codes["M2"]):
            with self.assertRaises((PermissionError, TypeError)): self.p.vote_voter.open("m1", self.vid, dead)
        self.cast(new["code"], [0, 1, 0]); j = self.do("ask_change", {"kind": "add", "ref": "M7", "name": "Zed", "contact": "+250788000111", "group": "South", "reason": "Joined before the day"})["id"]; self.assertEqual([x["name"] for x in self.r.asked("m1", self.vid, "owner", "Olga")], ["Zed"])
        self.assertEqual(self.do("answer_change", j, True, by="Paul", role="manager"), {}); self.cast(self.r.outbox[-1]["code"], [0, 1, 0]); self.assertEqual(len(self.v.votes.get(self.vid)["roll"]), 7); self.assertEqual(self.r.not_reached("m1", self.vid, "owner", "Olga"), ["M6"])
        k = self.do("ask_change", {"kind": "contact", "ref": "M7", "contact": "z@example.org", "reason": "Wrong number"})["id"]; self.do("answer_change", k, True, by="Paul", role="manager")
        with self.assertRaises(PermissionError): self.cast(self.r.outbox[-1]["code"], [0, 1, 0])                    # a new address never gives a second vote
        w = self.words(); self.assertFalse([x for x in ("Zed", "example.org", "M7", "came back", "250788") if x in w])

    def test_a_name_steps_back(self):
        self.v.open("m1", self.vid); self.t += 2 * DAY
        for ref, x in zip(("M1", "M2", "M3", "M4", "M5"), ([0, 1, 0], [0, 1, 0], [0, 1, 0], [1, 0, 0], [1, 0, 0])): self.cast(self.codes[ref], x)
        self.assertEqual([self.do("step_back", "main", "Zed", "She moved").get("refused"), self.do("step_back", "main", "Ben", "He moved away").get("refused"), self.do("answer_step", True).get("refused"), self.do("answer_step", True, by="Paul", role="manager")], ["state", None, "two_people", {}])
        self.assertEqual(self.do("step_back", "main", "Ben", "Again").get("refused"), "state"); got = self.tally(); self.assertEqual((got["winners"], got["totals"], got["stepped_back"]), (["Ama"], {"Ama": 2, "Cy": 0}, {"Ben": 3})); lines = [json.dumps(x) for x in self.v.record(self.vid)]
        out = subprocess.run(["node", os.path.join(ROOT, "web/site/developers/vote-check/check-vote.mjs"), "/dev/stdin"], input="\n".join(lines), capture_output=True, text=True); self.assertEqual(out.returncode, 0, out.stdout + out.stderr)

    def test_an_order_moves_up_when_a_name_steps_back(self):
        self.make("irv"); self.v.open("m1", self.vid); self.t += 2 * DAY
        for ref, x in zip(("M1", "M2", "M3", "M4", "M5"), ([0, 1, 2], [0, 1, 2], [2, 1, 3], [1, 2, 3], [1, 0, 0])): self.cast(self.codes[ref], x)
        self.do("step_back", "main", "Ben", "He moved away"); self.do("answer_step", True, by="Paul", role="manager"); got = self.tally(); self.assertEqual((got["winners"], got["stepped_back"], got["spoilt"]), (["Ama"], {"Ben": 3}, 0))          # Ama 1 + 1 + 1, Cy 2

    def test_results_are_shown_and_taken_back_and_the_book_holds(self):
        self.v.open("m1", self.vid); self.t += 2 * DAY; self.cast(self.codes["M1"], [1, 0, 0]); self.assertEqual(self.do("plan", "results", 0, "The result", "Thank you all for voting.").get("refused"), None); self.tally()
        self.assertEqual([self.do("show", True).get("refused"), self.r.results(self.vid)["state"]], ["confirm_first", "waiting"]); self.p.vote_desk.certify("m1", self.vid, "manager", "Paul"); self.assertEqual(self.do("show", True), {}); self.assertEqual((self.r.results(self.vid)["winners"], self.r.outbox[-1]["subject"], self.r.outbox[-1]["code"]), (["Ama"], "The result", None))
        self.assertEqual([self.do("show", False).get("refused"), self.do("show", False, "Two people were on the list twice"), self.r.results(self.vid)], ["reason", {}, {"state": "taken_back", "why": "Two people were on the list twice"}])
        self.assertEqual(self.do("give", "Nia", "observer"), {}); b = self.r.book("m1", self.vid, "staff", "nia"); self.assertEqual((b["wrong"], [x["kind"] for x in b["lines"]]), (0, ["message", "shown", "taken_back", "people"]))
        with self.assertRaises(PermissionError): self.r.plan("m1", self.vid, "staff", "Nia", "results")
        with self.assertRaises(PermissionError): self.r.book("m1", self.vid, "staff", "Vic")
        rows = b["lines"]; rows[1]["words"] = "x"; self.r.lines.put(self.vid, {"rows": rows}); self.assertEqual(self.r.book("m1", self.vid, "owner", "Olga")["wrong"], 2)
        self.assertEqual([self.do("put_away"), self.r.list("m1"), self.r.list("m1", True), self.do("put_away", False)], [{}, [], [self.vid], {}])

    def test_a_question_only_for_some_voters(self):
        self.make(more=[{"method": "plurality", "candidates": ["Kay", "Lee"], "only": ["north"]}]); self.assertEqual([x for x in self.p.vote_desk.look("m1", self.vid, now=self.t) if x["what"] in ("few_asked", "no_question")], [{"what": "few_asked", "n": 1}])
        self.v.open("m1", self.vid); self.t += 2 * DAY; o = [self.p.vote_voter.open("m1", self.vid, self.codes[r]) for r in ("M1", "M5")]; self.assertEqual([[q["id"] for q in x["questions"]] for x in o], [["main", "q2"], ["main"]]); v = self.v.votes.get(self.vid); lock = lambda code, values: V.public_ballot(V.lock_ballot(self.v.key(v), self.vid, self.v.ballot_contests("m1", self.vid, code), values, self.rng))
        with self.assertRaises(ValueError): self.v.cast("m1", self.vid, self.codes["M5"], lock(self.codes["M1"], [[1, 0, 0], [1, 0]]))
        for ref, x in (("M1", [[1, 0, 0], [1, 0]]), ("M2", [[1, 0, 0], [0, 1]]), ("M3", [[0, 1, 0], [0, 1]]), ("M5", [[0, 1, 0]]), ("M6", [[0, 1, 0]])): self.v.cast("m1", self.vid, self.codes[ref], lock(self.codes[ref], x))
        got = self.tally()["questions"]; self.assertEqual([(x["winners"], x["totals"]) for x in got], [(["Ben"], {"Ama": 2, "Ben": 3, "Cy": 0}), (["Lee"], {"Kay": 1, "Lee": 2})]); lines = [json.dumps(x) for x in self.v.record(self.vid)]; self.assertEqual(json.loads(lines[0])["asked"], [6, 4])
        out = subprocess.run(["node", os.path.join(ROOT, "web/site/developers/vote-check/check-vote.mjs"), "/dev/stdin"], input="\n".join(lines), capture_output=True, text=True); self.assertEqual(out.returncode, 0, out.stdout + out.stderr)

    def test_the_days_never_point_at_somebody(self):
        self.make(people=20); self.v.open("m1", self.vid)
        for day, n in ((1, 6), (2, 3), (3, 7)):
            self.t += DAY
            for _ in range(n): self.cast(self.codes[f"M{self.n + 1}"], [1, 0, 0]); self.n += 1
        self.assertEqual(self.r.days("m1", self.vid, "owner", "Olga"), {"days": [[3, 7]], "hidden": 2})
    n = 0

    def test_the_shared_cases_are_up_to_date(self): self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "vote_running_vectors.py"), "--check"], capture_output=True).returncode, 0)


if __name__ == "__main__": unittest.main()
