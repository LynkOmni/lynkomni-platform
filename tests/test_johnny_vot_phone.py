"""Johnny's LynkVote tasks for phones with no apps (blueprint 68.14, build section 9). Every figure is worked by hand beside it; names invented."""
import json, unittest

from core import channels as C, vote_voter as R
from services.vote_phone import VoteSession, answer_text, sheet_lines
from tests.test_johnny_vot import Vot

WAYS = ("online_link", "basic_phone_menu", "phone_call")
SAY = {"vb_vote": "Vote", "vb_arrived_ask": "Did my vote arrive?", "vb_type_code": "Type my code", "vb_blank": "Leave my ballot blank", "vb_p_number": "Sheet number {number}", "vb_p_pin": "PIN {pin}", "vb_p_choice": "{name}: code {code}, check number {check}"}


class Phone(Vot):
    def sheets(self, vid, refs, second=False, first=1):
        """Sheets made by the printer (maker) and given out by the clerk: what is on each paper, by voter."""
        v = self.v.votes.get(vid); made = [R.make_phone_sheet(self.v.key(v), vid, v["rules"]["contests"][0], f"{4_000_000_000 + first + i}", self.rng, second) for i in range(len(refs))]
        self.assertEqual(self.x.load_phone_sheets("m1", vid, [json.loads(json.dumps(m["sent"])) for m in made], "printer"), len(refs))
        for r, m in zip(refs, made): self.x.give_phone_sheet("m1", vid, m["made"]["number"], r, "clerk")
        return {r: m["made"] for r, m in zip(refs, made)}
    def go(self, paper, option, line="shared", channel="ussd", pin=0, code=None):
        """A whole session: Vote, the number, the PIN, Type my code, the code. Returns the last page."""
        s = VoteSession(self.x, line, channel, SAY.get); [s.reply(t) for t in ("1", paper["number"], paper["pins"][pin])]
        if s.state["screen"] != "choices": return s.page()
        s.reply("1"); return s.reply(code or self.row(paper, option)["code"])
    @staticmethod
    def row(paper, option): return next(p for p in paper["paper"] if p["option"] == option)
    def took(self, paper, option, page): self.assertEqual(page[:2], [("vb_done", {}), ("vb_compare", {"check": self.row(paper, option)["check"]})])


for _n in [n for n in dir(Vot) if n.startswith("test")]: setattr(Phone, _n, None)


class Tasks(Phone):
    def test_vot21_a_village_votes_on_one_phone(self):
        """8 voters, one phone. M1 to M4 choose A, M5 and M6 B, M7 C, M8 leaves it blank: A 4, B 2, C 1, blank 1; 4 + 2 + 1 + 1 = 8. The network sends M1's code twice more: still 8 on the list.
        Every check number is the printed one. Nothing kept holds a code, a PIN or the phone's number."""
        vid = self.start(n=8, ways=WAYS, blank=True); papers = self.sheets(vid, [f"M{n}" for n in range(1, 9)]); picks = [0, 0, 0, 0, 1, 1, 2, None]
        for (r, p), i in zip(papers.items(), picks): self.took(p, i, self.go(p, i, "+250780000001"))
        m1 = papers["M1"]; again = [self.x.phone_vote(m1["number"], m1["pins"][0], self.row(m1, 0)["code"], "basic_phone_menu", "+250780000001") for _ in range(2)]; self.assertEqual(again, [{"check": self.row(m1, 0)["check"]}] * 2)
        self.assertEqual(self.go(m1, 1), [("vb_no_voted", {}), ("ch_back", {"n": 0}), ("ch_main_menu", {"n": "00"})]); self.assertEqual(len(self.v.public_list(vid)["codes"]), 8)
        kept = self.every_row(); self.assertNotIn("780000001", kept); self.assertFalse([1 for p in papers.values() for x in p["paper"] if x["code"].replace(" ", "") in kept or x["code"] in kept]); self.assertFalse([1 for p in papers.values() if f'"{p["pins"][0]}"' in kept])
        r = self.count(vid); self.assertEqual((r["totals"], r["blank"]), ({"A": 4, "B": 2, "C": 1}, 1)); self.recount(vid, [4, 2, 1])

    def test_vot22_the_maker_never_hands_a_sheet_over_and_a_lost_one_stops(self):
        """The printer cannot give out its own sheet. M1 loses sheet 1 before voting and gets sheet 2: 1 stops, 2 votes once. A sheet is given once; a stranger to the roll gets none. A 1, all others 0."""
        vid = self.start(ways=WAYS); v = self.v.votes.get(vid); a, b = [R.make_phone_sheet(self.v.key(v), vid, v["rules"]["contests"][0], str(5_000_000_001 + i), self.rng) for i in range(2)]; self.x.load_phone_sheets("m1", vid, [a["sent"], b["sent"]], "printer"); give = lambda s, r, by="clerk": self.x.give_phone_sheet("m1", vid, s["made"]["number"], r, by)
        with self.assertRaisesRegex(PermissionError, "two_people"): give(a, "M1", "printer")
        with self.assertRaises(ValueError): give(a, "M77")
        self.assertEqual(self.go(a["made"], 0)[0][0], "vb_no_wrong")                                              # nobody has it yet: the same answer as a wrong PIN
        give(a, "M1")
        with self.assertRaises(ValueError): give(a, "M2")
        give(b, "M1"); self.assertEqual(self.go(a["made"], 1)[0][0], "vb_no_wrong"); self.took(b["made"], 0, self.go(b["made"], 0)); self.assertNotIn("M1", json.dumps(a["sent"]) + json.dumps(b["sent"]))
        with self.assertRaises(ValueError): self.x.load_phone_sheets("m1", vid, [a["sent"]], "printer")          # a number is used once
        self.assertEqual(self.count(vid)["totals"], {"A": 1, "B": 0, "C": 0})

    def test_vot23_a_guesser_with_a_found_sheet_number(self):
        """5 wrong PINs: the sheet waits 900 seconds, even for the right PIN. 5 more: 3,600. 5 more: 86,400. 15 wrong in all, no vote taken, nothing wiped: the owner votes after the wait.
        Another thief tries 30 numbers nobody has: 20 get the usual answer, the last 10 are told to stop. The owner's own phone still works."""
        vid = self.start(ways=WAYS); p = self.sheets(vid, ["M1"])["M1"]; bad = lambda n, line: [self.x.phone_look(p["number"], "wrong!", f"{line}{i}")["refused"] for i in range(n)]; right = lambda: self.x.phone_look(p["number"], p["pins"][0], "home")
        for wait in (900, 3600, 86400):
            self.assertEqual(bad(5, wait), ["wrong"] * 5); self.assertEqual(right(), {"refused": "wait"}); self.t += wait - 1; self.assertEqual(right(), {"refused": "wait"}); self.t += 1
        thief = [self.x.phone_look(str(9_000_000_000 + i), "123456", "thief")["refused"] for i in range(30)]; self.assertEqual((thief.count("wrong"), thief.count("too_many")), (20, 10))
        self.took(p, 2, self.go(p, 2, "home")); self.assertEqual(self.count(vid)["totals"], {"A": 0, "B": 0, "C": 1})

    def test_vot24_pressed_at_home_and_a_change_of_mind(self):
        """M1 is pressed to vote C by phone and uses the second PIN: the same pages, the same check number, set aside. Alone, M1 votes A. M2 votes A, then C, then A again: 2 ballots on the list, A counts.
        List: M1 2 + M2 2 = 4, no ballot twice. Counted: A 2. Set aside: 4 - 2 = 2. Only accredited observers can work the count out again; anyone else would see whose was set aside."""
        vid = self.start(ways=WAYS, pressure=True, vote_again=True); papers = self.sheets(vid, ["M1", "M2"], second=True); m1, m2 = papers.values()
        self.took(m1, 2, self.go(m1, 2, pin=1)); pages = []
        for k in (0, 1):
            s = VoteSession(self.x, "watcher", "ussd", SAY.get); [s.reply(t) for t in ("2", m1["number"], m1["pins"][k])]; pages.append(s.page()[0][0])
        self.assertEqual(pages, ["vb_not_in", "vb_in"]); self.took(m1, 0, self.go(m1, 0))
        for i in (0, 2, 0): self.took(m2, i, self.go(m2, i))
        self.assertEqual(len(self.v.public_list(vid)["codes"]), 4); prints = [R.ballot_print(b["ballot"]) for _, b in self.v.ballots.items()]; self.assertEqual(len(set(prints)), 4); self.assertNotIn("pressure", self.words())
        self.assertEqual(self.count(vid)["totals"], {"A": 2, "B": 0, "C": 0}); self.assertEqual(self.x.results(vid)["not_counted"], 2)
        with self.assertRaises(PermissionError): list(self.v.record(vid))
        lines = [x for x in self.v.record(vid, "observer") if x["line"] == "ballot"]; self.assertEqual(sum(x["counts"] for x in lines), 2); last = "start"
        for x in lines:                                                                                           # still in the order they came: each linked to the one before
            from core import vote_crypto as V
            last = V.tracking_code(last, vid, [{"contest": c["contest"], "cts": [tuple(int(n, 16) for n in ct) for ct in c["cts"]], "proofs": [[[int(n, 16) for n in b] for b in pr] for pr in c["proofs"]], "total_proof": [[int(n, 16) for n in b] for b in c["total_proof"]]} for c in x["ballot"]]); self.assertEqual(last, x["code"])

    def test_vot25_an_audio_ballot_for_someone_who_cannot_read(self):
        """The call reads 3 choices and Leave my ballot blank. The voter says the name, then the code aloud: neither is taken. The keys are. The maker's device turned the sheet into 2 + 4 = 6 spoken lines, digits in twos.
        A 0, B 1, C 0."""
        vid = self.start(ways=WAYS, blank=True); p = self.sheets(vid, ["M3"])["M3"]; s = VoteSession(self.x, "+44", "voice", SAY.get); [s.reply(t) for t in ("1", p["number"], p["pins"][0])]; page = s.page()
        self.assertEqual({x[1]["name"] for x in page if x[0] == "vb_line"}, {"A", "B", "C", "Leave my ballot blank"}); self.assertEqual(s.reply("B"), page); s.reply("1"); ask = s.page(); self.assertEqual(s.reply("two two three three"), ask); self.assertEqual(s.reply("back"), page); s.reply("1")
        self.took(p, 1, s.reply(self.row(p, 1)["code"])); self.assertEqual(self.p.c.store.since("m1")[-1]["payload"]["way"], "phone_call")
        lines = sheet_lines(p, ["A", "B", "C"], SAY.get); c = self.row(p, 1); d = c["code"].replace(" ", ""); self.assertEqual(len(lines), 6); self.assertEqual(lines[3], f"B: code {d[:2]} {d[2:4]} {d[4:6]} {d[6:]}, check number {c['check'][:2]} {c['check'][2:]}"); self.assertEqual(self.count(vid)["totals"], {"A": 0, "B": 1, "C": 0})

    def test_vot26_votes_by_text_message(self):
        """5 texts: a vote with dashes, the same text delivered again, a code that is not on the sheet, a message that is no vote, a vote after closing. Taken: 1 ballot. Every answer asks to delete the message."""
        vid = self.start(ways=WAYS, closes_at=1_800_000_100); p, q = self.sheets(vid, ["M1", "M2"]).values(); text = f"vote {p['number'][:3]}-{p['number'][3:]} {p['pins'][0]} {self.row(p, 1)['code']}"; got = [answer_text(self.x, x, "+1") for x in (text, text, f"VOTE {q['number']} {q['pins'][0]} 22222222", "SELL 1 2")]
        self.assertEqual(got[0], got[1]); self.took(p, 1, got[0]); self.assertEqual((got[2][0][0], got[3]), ("vb_no_code", None)); self.assertTrue(all(g[-1] == ("vb_delete", {}) for g in got[:3])); self.t += 100
        self.assertEqual(answer_text(self.x, f"VOTE {q['number']} {q['pins'][0]} {self.row(q, 0)['code']}", "+1")[0][0], "vb_no_closed"); self.assertEqual(self.count(vid)["totals"], {"A": 0, "B": 1, "C": 0})

    def test_vot27_a_bad_batch_from_the_printer(self):
        """4 batches with one fault each: a ballot worth two, a sheet with a choice missing, a number used twice, no second PIN where the vote offers one. 4 refused whole: 0 sheets kept. A vote that is not open to phones takes none; ranked ballots neither."""
        vid = self.start(ways=WAYS, pressure=True); v = self.v.votes.get(vid); con = v["rules"]["contests"][0]; mk = lambda n, second=True: R.make_phone_sheet(self.v.key(v), vid, con, str(n), self.rng, second)["sent"]; good = mk(6_000_000_001)
        from core import vote_crypto as V
        two = mk(6_000_000_002); two["rows"][1][0]["ballot"] = V.public_ballot(V.lock_ballot(self.v.key(v), vid, [{**con, "totals": [1, 2]}], [[1, 1, 0]], self.rng)); few = mk(6_000_000_003); few["rows"][0].pop()
        for batch in ([good, two], [good, few], [good, good], [good, mk(6_000_000_004, False)]):
            with self.assertRaises(ValueError): self.x.load_phone_sheets("m1", vid, batch, "printer")
        self.assertEqual(self.x.phone.items(), [])
        for vid2 in (self.start(), self.start("irv", ways=WAYS)):
            with self.assertRaises(PermissionError): self.x.load_phone_sheets("m1", vid2, [good], "printer")

    def test_vot28_after_closing_nothing_ties_a_voter_to_a_ballot(self):
        """3 vote by phone, 1 by code sheet, 1 online. Before closing the cloud can place 4 sheets; after it, 0. The numbers answer only that the vote closed. A 5."""
        vid = self.start(ways=WAYS, assurance="high"); papers = self.sheets(vid, ["M1", "M2", "M3"]); v = self.v.votes.get(vid); s = R.make_sheet(self.v.key(v), vid, v["rules"]["contests"][0], "S-4", self.rng); self.x.load_sheets("m1", vid, {"M4": s})
        for p in papers.values(): self.took(p, 0, self.go(p, 0))
        self.x.cast_by_sheet("m1", vid, self.codes["M4"], s["paper"][0]["code"]); self.vote(vid, "M5", [1, 0, 0]); held = lambda: len(self.x.sheets.items()) + sum(1 for _, x in self.x.phone.items() if not x["over"]); self.assertEqual(held(), 4)
        self.assertEqual(self.count(vid)["totals"], {"A": 5, "B": 0, "C": 0}); self.assertEqual(held(), 0); self.assertEqual(self.go(papers["M1"], 0)[0][0], "vb_no_closed"); self.assertNotIn("M1", json.dumps([dict(x) for _, x in self.x.phone.items()]))


if __name__ == "__main__":
    unittest.main()
