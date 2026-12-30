"""Johnny's LynkVote tasks for written names and comments (leader's options, piece 4). Every figure is worked by hand beside it; names invented."""
import json, os, subprocess, unittest

from core import vote_crypto as V, vote_written as W
from tests.test_vote_service import Base, HEADER, ROOT


class Tasks(Base):
    def make(self, method, people, **kw):
        self.vid = self.v.create("m1", "owner", "election_one_seat", method, ["Ama", "Ben"], **kw); self.keys = self.v.key_ceremony("m1", self.vid, self.rng)
        self.codes = self.v.import_roll("m1", self.vid, "lynkcrm", HEADER, [[f"M{i}", "x", f"m{i}@example.org", "North", "1"] for i in range(1, people + 1)], "c")["codes"]; self.v.lock_roll("m1", self.vid); self.v.open("m1", self.vid)
    def lock(self, who, vals, texts=None): return V.public_ballot(V.lock_ballot(self.v.key(self.v.votes.get(self.vid)), self.vid, self.v.ballot_contests("m1", self.vid, self.codes[who]), vals, self.rng, texts))
    def cast(self, who, vals, name="", comment=""):
        return self.v.cast("m1", self.vid, self.codes[who], self.lock(who, vals, {"main": [W.name_block(name)], "comment": W.comment_blocks(comment)} if comment is not None else {"main": [W.name_block(name)]}))
    def tally(self):
        self.v.close("m1", self.vid); cts = self.v.to_open("m1", self.vid, self.rng); pubs = self.v.votes.get(self.vid)["publics"]
        return self.v.publish_tally("m1", self.vid, {j: self.v.trustee_open(pubs, j, self.keys[j], cts, self.vid, self.rng) for j in (1, 3)})
    def check(self, change=None):
        rec = json.loads(json.dumps(list(self.v.record(self.vid)), ensure_ascii=False))
        if change: change(rec)
        out = subprocess.run(["node", os.path.join(ROOT, "web/site/developers/vote-check/check-vote.mjs"), "/dev/stdin", "--json"], input="\n".join(json.dumps(x, ensure_ascii=False) for x in rec), capture_output=True, text=True); self.assertTrue(out.stdout, out.stderr)
        return rec, {s["step"]: s["ok"] for s in json.loads(out.stdout)["steps"]}

    def test_vot48_the_winner_was_not_on_the_ballot(self):
        """Ten ballots: Ama 3, Ben 2, one blank, four write a name: Nia Okoro twice, nia okoro once, Nia Okoroh once. Spelling by letters: 2 + 1 = 3
        and 1, so Ama and Nia Okoro stand at 3 each. The organiser and Paul join Nia Okoroh: 3 + 1 = 4 against 3 and 2; 10 - 3 - 2 - 4 = 1 blank."""
        self.make("plurality", 10, written=1, blank=True, comment=True)
        for i in (1, 2, 3): self.cast(f"M{i}", [[1, 0, 0], []], comment="Please repair the gate.\nThank you." if i == 2 else "")
        for i in (4, 5): self.cast(f"M{i}", [[0, 1, 0], []])
        for i, n in ((6, "Nia Okoro"), (7, " Nia  Okoro"), (8, "nia okoro"), (9, "Nia Okoroh")): self.cast(f"M{i}", [[0, 0, 1], []], n, "شكرا جزيلا" if i == 9 else "")
        self.cast("M10", [[0, 0, 0], []]); got = self.tally()
        self.assertEqual((got["totals"], got["written"], got["blank"], got["unnamed"]), ({"Ama": 3, "Ben": 2, "Nia Okoro": 3, "Nia Okoroh": 1}, {"Nia Okoro": 3, "Nia Okoroh": 1}, 1, 0))
        self.assertEqual({k: v for k, v in W.for_everybody(got).items() if k in ("totals", "other_names")}["other_names"], sum(v for n, v in got["written"].items() if n not in got["winners"]))
        r = self.p.vote_running; o, p = ("m1", self.vid, "owner", "Olga"), ("m1", self.vid, "manager", "Paul"); self.assertEqual(r.written(*o)["main"], {"names": [["Nia Okoro", 3], ["Nia Okoroh", 1]], "joined": []})
        self.assertEqual([r.ask_join(*o, "main", "Ama", "Nia Okoro").get("refused"), r.ask_join(*o, "main", "Nia Okoro", "").get("refused"), r.ask_join(*o, "main", "Nia Okoroh", "Nia Okoro"), r.answer_join(*o, True).get("refused")], ["unknown", "reason", {}, "two_people"])
        with self.assertRaises(PermissionError): r.comments("m1", self.vid, "staff", "Vic")
        said = r.comments(*o); self.assertEqual((said["state"], sorted(said["list"])), ("ready", sorted(["Please repair the gate.\nThank you.", "شكرا جزيلا"]))); self.assertEqual(self.p.vote_voter.results(self.vid)["result"]["other_names"], 1 if got["winners"] == ["Nia Okoro"] else 4)
        self.assertEqual(r.answer_join(*p, True), {}); got = self.v.votes.get(self.vid)["results"]; self.assertEqual([x["words"] for x in r.book(*o)["lines"]][-1] if isinstance(r.book(*o), dict) else r.book(*o)[-1]["words"], "Nia Okoroh = Nia Okoro"); self.assertEqual((got["winners"], got["totals"], got["blank"]), (["Nia Okoro"], {"Ama": 3, "Ben": 2, "Nia Okoro": 4}, 1))
        rec, steps = self.check(); self.assertNotIn(False, steps.values(), steps); self.assertEqual((steps["shuffle"], steps["values"], steps["result"], steps["joined"], steps["comments"]), (True, True, True, None, None))
        self.assertNotIn("gate", json.dumps(rec)); self.assertEqual(len(next(x for x in rec if x["line"] == "opening")["parts"]), 2 + 10 * 2, "the openings of the comments are never published")
        def other(x): x[-1]["results"]["joined"] = []
        self.assertIs(self.check(other)[1]["result"], False, "a join that is hidden shows")
        def renamed(x): o = x[-1]["opened"]; o[next(i for i, v in enumerate(o) if v == "t:nia okoro")] = "t:Ama"
        self.assertIs(self.check(renamed)[1]["values"], False, "a written name changed after the count")

    def test_vot49_a_written_name_in_an_order(self):
        """Five put names in order: Ama alone twice, Kofi then Ben twice, Ben then Kofi once. First: Ama 2, Kofi 2, Ben 1; Ben goes out and passes 1 to Kofi: 3 against 2."""
        self.make("irv", 5, written=1)
        for who, vals, n in (("M1", [1, 0, 0], ""), ("M2", [1, 0, 0], ""), ("M3", [0, 2, 1], "Kofi A."), ("M4", [0, 2, 1], "kofi a."), ("M5", [0, 1, 2], "Kofi A.")): self.cast(who, [vals], n, None)
        got = self.tally(); self.assertEqual((got["winners"], got["written"], got["spoilt"]), (["Kofi A."], {"Kofi A.": 2}, 0)); _, steps = self.check(); self.assertEqual(set(steps.values()), {True}, steps)

    def test_vot50_nobody_reads_another_voters_words_by_copying_them(self):
        """Two questions and a comment. M2 puts M1's locked answer to one question, or M1's locked comment, on a ballot of their own: every try is refused, and M2's own ballot still arrives."""
        self.make("plurality", 3, written=1, comment=True, more=[{"method": "yes_no", "candidates": ["Yes", "No"]}]); words = {"main": [W.name_block("Zoë")], "comment": W.comment_blocks("Only the organiser may know this.")}
        first = self.lock("M1", [[0, 0, 1], [1, 0], []], words); self.v.cast("m1", self.vid, self.codes["M1"], first); mine = self.lock("M2", [[1, 0, 0], [0, 1], []])
        for k in range(3):
            copied = [first[i] if i == k else c for i, c in enumerate(mine)]
            with self.assertRaises(PermissionError, msg=k): self.v.cast("m1", self.vid, self.codes["M2"], copied)
        swapped = [{**mine[0], "text": first[0]["text"], "text_proofs": first[0]["text_proofs"]}, *mine[1:]]
        with self.assertRaises(ValueError): self.v.cast("m1", self.vid, self.codes["M2"], swapped)
        half = [*mine[:2], {**mine[2], "text": [first[2]["text"][0], *mine[2]["text"][1:]], "text_proofs": [first[2]["text_proofs"][0], *mine[2]["text_proofs"][1:]]}]
        with self.assertRaises(ValueError): self.v.cast("m1", self.vid, self.codes["M2"], half)
        self.assertTrue(self.v.cast("m1", self.vid, self.codes["M2"], mine)); self.assertEqual({len(c.get("text") or []) for c in (first[0], mine[0])}, {1}, "a ballot without a name looks like one with a name")
        for kw in ({"method": "yes_no", "written": 1}, {"method": "plurality", "written": 2}, {"method": "plurality", "written": 1, "weights": True}):
            with self.assertRaises(ValueError): self.v.create("m1", "owner", "motion", kw.pop("method"), ["Yes", "No"], **kw)


if __name__ == "__main__": unittest.main()
