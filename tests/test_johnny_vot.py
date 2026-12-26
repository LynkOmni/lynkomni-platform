"""Johnny's LynkVote tasks (beat the leader, blueprint 112). Every figure is worked by hand beside it; names and figures are invented."""
import itertools, json, unittest
from unittest import mock

from core import vote_crypto as V, vote_voter as R
from core.vote_count import borda, irv, stv
from services.assist_account import AccountAssist
from tests import test_my_data as M, test_vote_service as S, test_vote_voter as VV

H, DAY = 3600, 86400


class Vot(VV.Voter):
    def every_row(self):
        """Every word the cloud keeps outside the vault."""
        out = []
        for (t,) in self.p.c.store.db.execute("select name from sqlite_master where type='table' and name<>'pii_vault'").fetchall(): out += [str(r) for r in self.p.c.store.db.execute(f"select * from {t}")]
        return "\n".join(out)
    def recount(self, vid, totals):
        """Someone outside: the counted ballots multiplied together, opened with the trustees' published parts, give the published totals."""
        v = self.v.votes.get(vid); b = self.v._counted(vid); cts = [V.multiply([x[0]["cts"][i] for x in b]) for i in range(len(totals))]
        self.assertEqual(cts, [tuple(c) if isinstance(cts[0], tuple) else c for c in v["opening"]["cts"]]); parts = {j: self.v.trustee_open(v["publics"], j, self.keys[j], cts, vid, self.rng) for j in (2, 3)}
        self.assertEqual([V.combine(ct, [parts[2][i], parts[3][i]], 100) for i, ct in enumerate(cts)], totals)


for _n in [n for n in dir(VV.Voter) if n.startswith("test")]: setattr(Vot, _n, None)


class Tasks(Vot):
    def test_vot01_a_yearly_meeting_from_the_first_code_to_an_outside_recount(self):
        """20 on the roll. M1 to M8 choose A, M9 to M13 B, M14 and M15 C, M16 blank: 16 ballots. M1 then moves to B and M14 to A.
        A: 8 - 1 + 1 = 8; B: 5 + 1 = 6; C: 2 - 1 = 1; blank 1; 8 + 6 + 1 + 1 = 16. 2 replaced. 18 on the list. Turnout 16 of 20 = 80.00%. Reminders go to 20 - 16 = 4."""
        vid = self.start(n=20, vote_again=True, blank=True); pick = lambda n: [1, 0, 0] if n <= 8 else [0, 1, 0] if n <= 13 else [0, 0, 1] if n <= 15 else [0, 0, 0]
        for n in range(1, 17): self.vote(vid, f"M{n}", pick(n)); self.t += 1
        self.assertEqual(self.x.results(vid), {"state": "waiting"}); self.vote(vid, "M1", [0, 1, 0]); self.vote(vid, "M14", [1, 0, 0]); self.assertEqual(self.v.remind("m1", vid, 1), 4)
        r = self.count(vid); self.assertEqual((r["totals"], r["blank"], r["winners"]), ({"A": 8, "B": 6, "C": 1}, 1, ["A"])); p = self.x.results(vid); self.assertEqual((p["ballots"], p["not_counted"], p["turnout_bp"], len(self.v.public_list(vid)["codes"])), (16, 2, 8000, 18))
        self.recount(vid, [8, 6, 1]); self.assertEqual(len(self.v.not_counted_for("m1", vid, "observer")), 2)

    def test_vot02_a_dishonest_device_is_caught_and_its_ballot_never_counts(self):
        """The screen shows A, the device locks B. The second device reads B. 5 tests a day; the 6th waits. The honest vote after it is the only one counted: 1."""
        vid = self.start(); c = self.codes["M1"]; bad = self.lock(vid, c, [0, 1, 0], "evil"); i = self.x.test("m1", vid, c, bad); t = self.x.tested(i)
        self.assertEqual(R.read_test("evil" + c, t["key"], t["vote_id"], t["contests"], t["ballot"]), [[0, 1, 0]])                       # not what the screen showed
        self.assertIsNone(R.read_test("a seed made up to hide it", t["key"], t["vote_id"], t["contests"], t["ballot"]))                  # and it cannot lie about it
        for who in ("M1", "M2"):
            with self.assertRaises(PermissionError): self.v.cast("m1", vid, self.codes[who], bad)
        for k in range(4): self.x.test("m1", vid, c, self.lock(vid, c, [1, 0, 0], f"t{k}"))
        with self.assertRaisesRegex(PermissionError, "too_many"): self.x.test("m1", vid, c, self.lock(vid, c, [1, 0, 0], "t9"))
        self.vote(vid, "M1", [1, 0, 0]); self.assertEqual(self.count(vid)["totals"], {"A": 1, "B": 0, "C": 0}); self.assertNotIn("evil", self.every_row())

    def test_vot03_ten_forgeries_and_none_gets_in(self):
        """10 tries: two choices at once, a choice worth 2, two choices with a hidden minus one whose proof is left out, a swapped choice, a ballot for another vote, another contest, one choice too few, a copy of
        somebody's ballot, a made-up code, and a code of another vote. 10 refused; the 1 honest ballot stands."""
        vid, codes, keys = self.start(), self.codes, self.keys; other = self.start(); theirs = self.codes; self.codes, self.keys = codes, keys; c = codes["M1"]; o = self.x.open("m1", vid, c); con = o["contests"][0]
        wide = {**con, "totals": [1, 2], "values": [0, 1, 2]}; raw = lambda con_, vals: V.public_ballot(V.lock_ballot(o["key"], vid, [con_], [vals], self.rng)); good = self.lock(vid, codes["M2"], [0, 0, 1]); self.v.cast("m1", vid, codes["M2"], good)
        lose = raw({**con, "values": [0, 1, -1]}, [1, 1, -1]); lose[0]["proofs"] = [x[:2] for x in lose[0]["proofs"]]; lose[0]["proofs"] = lose[0]["proofs"][:-1]; swap = raw(con, [1, 0, 0]); swap[0]["cts"] = [swap[0]["cts"][1], swap[0]["cts"][0], swap[0]["cts"][2]]; name = raw(con, [1, 0, 0]); name[0]["contest"] = "second"; few = raw(con, [1, 0, 0]); few[0]["cts"] = few[0]["cts"][:2]
        far = V.public_ballot(V.lock_ballot(self.x.open("m1", other, theirs["M1"])["key"], other, [con], [[1, 0, 0]], self.rng)); mine = raw(con, [1, 0, 0])
        tries = [(c, raw(wide, [1, 1, 0])), (c, raw(wide, [2, 0, 0])), (c, lose), (c, swap), (c, far), (c, name), (c, few), (c, good), ("made-up", mine), (theirs["M1"], mine)]; no = 0
        for code, b in tries:
            try: self.v.cast("m1", vid, code, b)
            except (ValueError, PermissionError, IndexError, KeyError): no += 1
        self.assertEqual((len(tries), no, len(self.v.public_list(vid)["codes"])), (10, 10, 1)); self.assertEqual(self.count(vid)["totals"], {"A": 0, "B": 0, "C": 1})

    def test_vot04_a_bad_line_sends_the_same_ballot_thirty_times(self):
        """The answer was lost, so the device sends 30 times: 1 ballot, 30 times the same receipt, 1 BallotCast event. It then votes again for B; a late copy of the first changes nothing."""
        vid = self.start(vote_again=True); c = self.codes["M1"]; b = self.lock(vid, c, [1, 0, 0]); got = {self.v.cast("m1", vid, c, b) for _ in range(30)}; self.assertEqual(len(got), 1); self.assertEqual(len(self.p.c.store.of("m1", "BallotCast")), 1)
        new = self.vote(vid, "M1", [0, 1, 0]); self.assertEqual(self.v.cast("m1", vid, c, b), got.pop()); self.assertNotIn(new, got); r = self.count(vid); self.assertEqual((r["totals"], self.x.results(vid)["not_counted"]), ({"A": 0, "B": 1, "C": 0}, 1))

    def test_vot05_shareholders_with_very_different_shares(self):
        """8 holders: 400, 250, 120, 90, 60, 40, 25, 15 = 1,000 shares. For: 400 + 90 + 25 = 515. Against: 250 + 120 + 60 = 430. 40 + 15 = 55 stayed away. 515 of 945 = 54.50%."""
        w = [400, 250, 120, 90, 60, 40, 25, 15]; vid = self.v.create("m1", "owner", "resolution", "weighted", ["for", "against"]); self.keys = self.v.key_ceremony("m1", vid, self.rng); rows = [S.roll(1, start=i + 1, weight=str(x))[0] for i, x in enumerate(w)]
        self.codes = self.v.import_roll("m1", vid, "lynkacc", S.HEADER, rows, "c")["codes"]; self.v.lock_roll("m1", vid); self.v.open("m1", vid)
        with self.assertRaises(ValueError): self.lock(vid, self.codes["M8"], [400, 0])                                                      # 15 shares never vote as 400
        for n, yes in ((1, 1), (2, 0), (3, 0), (4, 1), (5, 0), (7, 1)): self.vote(vid, f"M{n}", [w[n - 1], 0] if yes else [0, w[n - 1]])
        r = self.count(vid); self.assertEqual((r["totals"], r["winners"]), ({"for": 515, "against": 430}, ["for"])); self.assertEqual(self.x.results(vid)["rows"][0]["share_bp"], 5450); self.assertNotRegex(self.words(), r"(?<![0-9a-f])400(?![0-9a-f])", r"(?<![0-9a-f])400(?![0-9a-f])")    # the number itself, never three signs inside a random code

    def test_vot06_three_ranked_methods_disagree_and_the_secret_count_agrees_with_paper(self):
        """9 ballots: 4 A>C>B, 3 B>C>A, 2 C>B>A. First choices 4, 3, 2: C goes, its 2 move to B: B 5, A 4: B wins by rounds. By points (2, 1, 0): A 8; B 6 + 2 = 8; C 4 + 3 + 4 = 11: C wins.
        On the voter's page the order A>C>B is locked as [1, 3, 2]."""
        kinds = [([0, 2, 1], 4), ([1, 2, 0], 3), ([2, 1, 0], 2)]; marks = [m for m, n in kinds for _ in range(n)]; vals = [R.look("rank", 3, m)["values"] for m in marks]; self.assertEqual(vals[0], [1, 3, 2])
        _, a, _, _ = self.run_vote("irv", ["A", "B", "C"], vals); _, b, _, _ = self.run_vote("borda", ["A", "B", "C"], vals); self.assertEqual((a["winners"], b["winners"], a["spoilt"]), (["B"], ["C"], 0))
        paper = [["ABC"[i] for i in m] for m in marks]; self.assertEqual((irv(paper, list("ABC"))["winners"], borda(paper, list("ABC"))["winners"]), (["B"], ["C"])); self.assertEqual(len(stv(paper, list("ABC"), 2)["winners"]), 2)

    def test_vot07_a_small_branch_is_never_worked_out_from_the_total(self):
        """4 branches: 9, 6, 5 and 3 votes, 23 in all. A: 6 + 2 + 3 + 0 = 11, B: 3 + 4 + 2 + 3 = 12. The branch of 3 is under 5, so the smallest other one, 5, hides with it: 2 shown, 2 hidden.
        What is left over is 23 - 15 = 8 votes of two branches together."""
        sizes = {"b1": (6, 3), "b2": (2, 4), "b3": (3, 2), "b4": (0, 3)}; fid = self.v.create_federation("m1", "owner", "election_one_seat", "plurality", ["A", "B"])
        for b, (x, y) in sizes.items(): self.p.register(b, "RW"); self.v.link_branch("m1", fid, b, "c-" + b); self.run_vote("plurality", ["A", "B"], [[1, 0]] * x + [[0, 1]] * y, m=b, federation_id=fid)
        r = self.v.federation_result("m1", fid); self.assertEqual((r["score"], r["winners"], r["branches"], r["hidden"]), ({"A": 11, "B": 12}, ["B"], 4, 2)); self.assertEqual(sorted(sum(x["totals"].values()) for x in r["shown"]), [6, 9]); self.assertEqual(23 - sum(sum(x["totals"].values()) for x in r["shown"]), 8)

    def test_vot08_code_sheets_when_no_device_is_trusted(self):
        """6 sheets of 3 codes = 18 codes, all different. A device that sends M2's code for C instead of A gets C's check number back, not the one printed beside A. Counted: A 2, B 1, C 2."""
        vid = self.start(assurance="high", vote_again=True); key, con = self.v.key(self.v.votes.get(vid)), self.v.votes.get(vid)["rules"]["contests"][0]; made = {f"M{n}": R.make_sheet(key, vid, con, f"S-{n}", self.rng) for n in range(1, 7)}
        paper = {r: s["paper"] for r, s in made.items()}; codes = [p["code"] for s in paper.values() for p in s]; self.assertEqual((len(codes), len(set(codes))), (18, 18)); self.x.load_sheets("m1", vid, {r: {"sheet": s["sheet"], "rows": s["rows"], "spare": s["spare"]} for r, s in made.items()})
        go = lambda r, i: self.x.cast_by_sheet("m1", vid, self.codes[r], paper[r][i]["code"]); swapped = go("M2", 2); self.assertNotEqual(swapped["check"], paper["M2"][0]["check"]); self.assertEqual(swapped["check"], paper["M2"][2]["check"]); self.assertEqual(go("M2", 0)["check"], paper["M2"][0]["check"])
        for r, i in (("M1", 0), ("M3", 1), ("M4", 2), ("M5", 2)): self.assertEqual(go(r, i)["check"], paper[r][i]["check"])
        kept = self.every_row(); self.assertFalse([c for c in codes if c in kept or c.replace("-", "") in kept]); self.assertEqual(self.count(vid)["totals"], {"A": 2, "B": 1, "C": 2})

    def test_vot09_a_watcher_learns_nothing_from_a_voter_under_pressure(self):
        """3 voters are made to vote C in front of someone, with their second code: 3 receipts on the list, 3 pages that say voted. At home they vote A. 3 others vote B, B, C. A 3, B 2, C 1; 3 set aside of 9."""
        vid = self.start(pressure=True); fake = {r: self.x.pressure_code("m1", vid, self.codes[r]) for r in ("M1", "M2", "M3")}; seen = [self.vote(vid, r, [0, 0, 1], f) for r, f in fake.items()]
        self.assertTrue(all(self.x.check(vid, x) == {"on_list": True, "state": "open", "copies": 0} for x in seen)); self.assertTrue(all(self.x.open("m1", vid, f)["voted"] for f in fake.values()))
        for r in fake: self.vote(vid, r, [1, 0, 0])
        for r, vals in (("M4", [0, 1, 0]), ("M5", [0, 1, 0]), ("M6", [0, 0, 1])): self.vote(vid, r, vals)
        pub = self.v.public_list(vid); self.assertEqual((len(pub["codes"]), pub["not_counted"]), (9, None)); types = {e["type"] for e in self.p.c.store.since("m1")}; self.assertNotIn("BallotReplaced", types); self.assertNotIn("pressure", self.words())
        self.assertEqual(self.count(vid)["totals"], {"A": 3, "B": 2, "C": 1}); self.assertEqual(self.x.results(vid)["not_counted"], 3)
        with self.assertRaises(PermissionError): self.v.not_counted_for("m1", vid, "organiser")

    def test_vot10_a_thief_asks_for_two_hundred_lost_codes(self):
        """200 tries over the roll from one device: 9 a day are looked at, all 200 answers are the same, 0 codes sent. The real voter asks once and gets 1; the old code stops."""
        vid = self.start(n=50); same = {json.dumps(self.x.lost("m1", vid, f"M{n % 60}", f"m{n % 60}@evil.example", "thief")) for n in range(200)}; self.assertEqual((len(same), len(self.x.outbox)), (1, 0))
        self.x.lost("m1", vid, "M7", "M7@example.org ", "home"); [x] = self.x.outbox; self.assertEqual(self.p.vault.get(x["to"]), "m7@example.org")
        with self.assertRaises(PermissionError): self.vote(vid, "M7", [1, 0, 0])
        self.vote(vid, "M7", [1, 0, 0], x["code"]); self.assertNotIn(x["code"], self.every_row())

    def test_vot11_passed_votes_at_a_busy_meeting(self):
        """8 members. M1 to M6 pass their vote to M8, who may accept 5. M1 votes themselves after M8 voted for them. Yes: M8 + M2 + M3 = 3. No: M1, M4, M5 by M8 and M7 = 4. M6 was the 6th: not accepted."""
        vid = self.start("yes_no", ("yes", "no"), n=8, kind="motion"); c = self.codes; x = self.x
        for n in range(1, 7): x.pass_to("m1", vid, c[f"M{n}"], "M8")
        got = {y["from"]: y["id"] for y in x.passed_to_me("m1", vid, c["M8"])}; say = [x.answer_pass("m1", vid, c["M8"], got[f"M{n}"], True) for n in range(1, 6)]; self.assertEqual(len(say), 5)
        with self.assertRaisesRegex(PermissionError, "too_many"): x.answer_pass("m1", vid, c["M8"], got["M6"], True)
        go = lambda n, vals: x.cast_for("m1", vid, c["M8"], got[f"M{n}"], self.lock(vid, c["M8"], vals, f"for{n}"))
        for n, vals in ((1, [1, 0]), (2, [1, 0]), (3, [1, 0]), (4, [0, 1]), (5, [0, 1])): go(n, vals)
        self.vote(vid, "M1", [0, 1]); self.vote(vid, "M8", [1, 0]); self.vote(vid, "M7", [0, 1])
        with self.assertRaises(PermissionError): go(6, [1, 0])
        with self.assertRaises(PermissionError): go(1, [1, 0])
        r = self.count(vid); self.assertEqual((r["totals"], r["passed"]), ({"yes": 3, "no": 4}, False))

    def test_vot12_early_voting_to_the_second_and_a_cloud_that_forgot_to_close(self):
        """North votes from 08:00, everyone from 12:00, closing 18:00:00. 07:59:59 no; 08:00:00 north yes, south no; 12:00:00 south yes; 17:59:59 yes; 18:00:00 no, though nobody has closed it yet. 3 ballots."""
        day = self.t; vid = self.start(opens_at=day + 12 * H, early_from=day + 8 * H, early_groups=["north"], closes_at=day + 18 * H); tried = [(8 * H - 1, "M1", 0), (8 * H, "M1", 1), (8 * H, "M2", 0), (12 * H, "M2", 1), (18 * H - 1, "M3", 1), (18 * H, "M4", 0)]; n = 0      # odd numbers are north
        for at, ref, ok in tried:
            self.t = day + at
            if ok: self.vote(vid, ref, [1, 0, 0]); n += 1
            else:
                with self.assertRaises(PermissionError): self.vote(vid, ref, [1, 0, 0])
        self.assertEqual((n, self.v.votes.get(vid)["state"], self.x.open("m1", vid, self.codes["M4"])["when"]), (3, "open", "closed")); self.assertEqual(self.count(vid)["totals"]["A"], 3)

    def test_vot13_a_petition_with_five_thousand_names(self):
        """5,000 people sign, 700 of them twice: 5,000. Regions: 3,000 + 1,500 + 497 + 3. The 3 are under 5, so 497 hides with them: 2 shown, 2 hidden. Goal 5,000 with 1,000 from each of two regions.
        10 take their name back: 4,990 = 99.80%, goal no longer reached. 12 show their name: 12 names."""
        x = self.x; i = x.petition("m1", "Bus to the clinic", "Every hour, seven days.", 5000, self.t + 30 * DAY, {"north": 1000, "south": 1000}); region = lambda n: "north" if n < 3000 else "south" if n < 4500 else "east" if n < 4997 else "west"
        with mock.patch.object(self.p.account, "display_name", lambda p: {"name": p}):
            new = sum(x.sign(i, f"p{n}", region(n), n < 12) for n in range(5000)); again = sum(x.sign(i, f"p{n}", region(n)) for n in range(700)); v = x.petition_view(i)
        self.assertEqual((new, again, v["signed"], v["share_bp"], v["reached"], v["regions"], v["regions_hidden"], len(v["names"])), (5000, 0, 5000, 10000, True, {"north": 3000, "south": 1500}, 2, 12))
        for n in range(100, 110): x.unsign(i, f"p{n}")
        with mock.patch.object(self.p.account, "display_name", lambda p: {"name": p}): v = x.petition_view(i)
        self.assertEqual((v["signed"], v["share_bp"], v["reached"]), (4990, 9980, False)); self.assertNotIn("Bus to", self.words())

    def test_vot14_forty_voices_against_three_get_equal_space(self):
        """40 reasons for, 3 against, over 24 hours: 3 and 3 shown every hour, 24 x 3 = 72 places a side. Each of the 3 is seen 24 times; no reason for is seen more than a third of the hours by luck alone. 6 with contact details are refused."""
        vid = self.start(n=43, kind="deliberation", method="yes_no", cands=("yes", "no")); x = self.x; ids = {n: x.argue("m1", vid, self.codes[f"M{n}"], "for" if n <= 40 else "against", f"Reason number {n}") for n in range(1, 44)}
        for bad in ("Call 0788 123 456", "write to me@example.org", "4111 1111 1111 1111", "ring 07 88 12 34 56", "a@b", "tel 0123456789"):
            with self.assertRaises(ValueError): x.argue("m1", vid, self.codes["M1"], "against", bad)
        for i in ids.values(): x.settle_argument("m1", vid, i, True)
        seen = {}
        for h in range(24):
            t = x.talk(vid, self.t + h * H); self.assertEqual((len(t["for"]), len(t["against"])), (3, 3))
            for r in t["for"] + t["against"]: seen[r["id"]] = seen.get(r["id"], 0) + 1
        self.assertEqual([seen[ids[n]] for n in (41, 42, 43)], [24, 24, 24]); pro = [seen.get(ids[n], 0) for n in range(1, 41)]; self.assertEqual(sum(pro), 72); self.assertLessEqual(max(pro), 8); self.assertGreaterEqual(sum(n > 0 for n in pro), 25)

    def test_vot15_a_paid_contest_where_the_money_comes_late(self):
        """Buyers: 60 confirmed, 40 failed, 30 confirmed one second after the close: owed back. 3 people use the free vote on 2 days: 6. A 60 + 2 = 62, B 4, C 0.
        LynkOmni's 5% of a 50 cent vote is 2.5, so 3 cents: 60 x 3 = 180."""
        vid = self.start(kind="contest", closes_at=self.t + 2 * DAY); x = self.x; t0 = self.t
        with mock.patch("services.vote_voter.providers.ready", return_value=(True, [])):
            a, b, late = (x.buy("m1", vid, p, c, n, 50, "USD") for p, c, n in (("p1", "A", 60), ("p2", "B", 40), ("p3", "B", 30)))
            with self.assertRaises(PermissionError): x.buy("m1", vid, "p1", "A", 41, 50, "USD")                                                  # 60 + 41 is over 100
            for f in (0, 1): self.t = t0 + f * DAY; self.assertEqual([x.free_vote("m1", vid, p, c) for p, c in (("q1", "A"), ("q2", "B"), ("q3", "B"), ("q1", "A"))], [True, True, True, False])
            self.assertTrue(x.provider_answer(a, True)); x.provider_answer(b, False); self.t = t0 + 2 * DAY + 1; self.assertTrue(x.provider_answer(late, True)); self.assertFalse(x.provider_answer(late, True))
            with self.assertRaises(PermissionError): x.buy("m1", vid, "p9", "A", 1, 50, "USD")                                                  # past the time, though nobody has closed it
            with self.assertRaises(PermissionError): x.free_vote("m1", vid, "q9", "A")
        self.assertEqual([x.buys[i]["state"] for i in (a, b, late)], ["confirmed", "failed", "refund_due"]); self.v.close("m1", vid); self.assertEqual(x.contest_totals("m1", vid), {"A": 62, "B": 4, "C": 0}); self.assertEqual(x.share_cents(50, 60), 180)

    def test_vot16_three_hundred_reports_from_polling_places(self):
        """60 devices, 5 each = 300; the 6th from each is refused: 60. Kinds in turn: closed, long wait, pressure, other, materials = 60 each. Urgent ones, closed and pressure = 120, stand first. Settling 20 urgent ones leaves 100 at the top."""
        vid, x = self.start(), self.x; kinds = ("closed", "long_wait", "pressure", "other", "materials"); no = 0
        for d in range(60):
            for k in kinds: self.t += 1; x.report("m1", vid, k, f"Hall {d}", "Card 4111 1111 1111 1111" if d == 0 else "", f"d{d}")
            try: x.report("m1", vid, "other", "", "", f"d{d}")
            except PermissionError: no += 1
        r = x.reports_for("m1", vid); self.assertEqual((len(r), no), (300, 60)); self.assertTrue(all(y["urgent"] for y in r[:120])); self.assertFalse(any(y["urgent"] for y in r[120:])); self.assertNotIn("4111 1111", self.every_row())
        for y in r[:20]: x.move_report("m1", y["id"], "seen"); x.move_report("m1", y["id"], "settled")
        r = x.reports_for("m1", vid); self.assertTrue(all(y["urgent"] and y["state"] == "sent" for y in r[:100])); self.assertFalse(r[100]["urgent"]); self.assertEqual([y["state"] for y in r[-20:]], ["settled"] * 20)

    def test_vot17_every_counting_method_works_on_the_voters_page(self):
        """23 methods. For each, what the page lets through always fits what the ballot may hold, and a mistake is stopped before anything is locked. 3 choices."""
        reg, seen = V.VOTE["methods"], 0; ok = {"choose": [[0], [2]], "approve": [[], [0, 2], [0, 1, 2]], "rank": [[2, 0, 1], [1]], "scores": [{0: 5, 1: 0, 2: 3}, {1: 2}], "points": [{0: 2, 2: 1}, {1: 3}], "grades": [{0: 5, 1: 1, 2: 0}], "credits": [{0: 3, 1: 1}]}
        bad = {"choose": [[], [0, 1], [3]], "approve": [[1, 1], [9]], "rank": [[1, 1], [4]], "scores": [{0: 6}, {0: -1}], "points": [{0: 2}, {0: 4}], "grades": [{0: 9}], "credits": [{0: 4}]}
        for name, m in reg.items():
            [con] = self.v.contests_for(name, ["A", "B", "C"], points=3 if m["ballot"] == "points" else None); top = max(con["values"]) if m["ballot"] in ("scores", "grades", "credits") else None; seen += 1
            for marks in ok[m["ballot"]]: got = R.look(m["ballot"], 3, marks, top=top, points=3); self.assertIsNone(got["stop"], name); self.assertTrue(set(got["values"]) <= set(con["values"]) and sum(got["values"]) in con["totals"], (name, marks))
            for marks in bad[m["ballot"]]: self.assertIsNotNone(R.look(m["ballot"], 3, marks, top=top, points=3)["stop"], (name, marks))
        self.assertEqual(seen, 23)

    def test_vot18_what_is_left_behind_after_a_vote(self):
        """5 vote, 1 of them twice. After the count nothing the cloud keeps ties a ballot to a person: 0 links, 0 codes, 0 contacts, 0 choices in an event; 6 codes on the list."""
        vid = self.start(vote_again=True); r = [self.vote(vid, f"M{n}", [1, 0, 0]) for n in range(1, 6)]; r.append(self.vote(vid, "M2", [0, 1, 0])); self.assertEqual(self.count(vid)["totals"], {"A": 4, "B": 1, "C": 0}); kept = self.every_row().split("\n")
        self.assertEqual(len(self.v.links.items()), 0); self.assertFalse([c for c in self.codes.values() for row in kept if c in row]); self.assertFalse([row for row in kept if "@example.org" in row or "Member " in row])
        self.assertFalse([1 for code in r for row in kept if code in row and any(f'"M{n}"' in row for n in range(1, 7)) and '"roll"' not in row]); self.assertEqual(len(self.v.public_list(vid)["codes"]), 6)

    def test_vot19_two_trustees_lose_their_keys_and_one_lies(self):
        """5 trustees, 3 needed. 2 lost their keys: 3 left. One of them sends a false part: refused, by name. With the true part, 3 open it: A 2, B 1. 2 alone never can; there are 10 ways to pick 3 of 5 and all give the same."""
        vid = self.start(trustees=5, threshold=3)
        for ref, vals in (("M1", [1, 0, 0]), ("M2", [1, 0, 0]), ("M3", [0, 1, 0])): self.vote(vid, ref, vals)
        self.v.close("m1", vid); cts = self.v.to_open("m1", vid, self.rng); pub = self.v.votes.get(vid)["publics"]; part = {j: self.v.trustee_open(pub, j, self.keys[j], cts, vid, self.rng) for j in range(1, 6)}; lie = [{**p, "d": p["d"] * V.G % V.P} for p in part[4][:1]] + part[4][1:]
        with self.assertRaises(PermissionError): self.v.publish_tally("m1", vid, {j: part[j] for j in (1, 3)})
        for bad in (lie, [{**p, "d": V.P - p["d"]} for p in part[4]], part[3]):                                                              # a false part, one from outside the group, and somebody else's part
            with self.assertRaisesRegex(ValueError, "4"): self.v.publish_tally("m1", vid, {1: part[1], 3: part[3], 4: bad})
        ways = [[V.combine(ct, [part[j][i] for j in js], 10) for i, ct in enumerate(cts)] for js in itertools.combinations(range(1, 6), 3)]; self.assertEqual((len(ways), {tuple(w) for w in ways}), (10, {(2, 1, 0)}))
        self.assertEqual(self.v.publish_tally("m1", vid, {j: part[j] for j in (1, 3, 4)})["totals"], {"A": 2, "B": 1, "C": 0})


class OnePerson(M.Kept):
    def test_vot20_eight_organisations_one_person(self):
        """8 votes: 3 open, 1 already voted in, 2 to come, 2 closed. Open ones first, soonest to close on top; the file to take away holds 8, 1 receipt; deleting the receipt leaves the vote. LynkAssist lists 8, never a choice."""
        p, x, rng = self.p, self.p.vote_voter, V.seeded_rng("eight"); now = [M.T0]; p.vote.now = lambda: now[0]; self.a.set_legal_name(self.me, "Grace Mukamana", p.vault.put(self.me, "legal_name", "Grace Mukamana")); made = {}
        plan = [("a", "open", 5), ("b", "open", 1), ("c", "open", 3), ("d", "voted", 2), ("e", "soon", 9), ("f", "soon", 8), ("g", "closed", 1), ("h", "closed", 1)]
        for org, state, days in plan:
            p.register(org, "RW"); vid = p.vote.create(org, "owner", "election_one_seat", "plurality", ["Amina", "Bruno"], opens_at=M.T0 + DAY if state == "soon" else None, closes_at=M.T0 + days * DAY); p.vote.key_ceremony(org, vid, rng); code = x.join_account(org, vid, "M1", self.me); p.vote.lock_roll(org, vid); p.vote.open(org, vid); made[org] = vid
            if state == "voted": o = x.open(org, vid, code); r = p.vote.cast(org, vid, code, V.public_ballot(R.locked_with("s", o["key"], vid, o["contests"], [[1, 0]]))); self.assertTrue(x.keep_receipt(self.me, vid, r))
            if state == "closed": p.vote.close(org, vid)
        got = [next(k for k, i in made.items() if i == y["vid"]) for y in x.mine(self.me)]; self.assertEqual(got[:3], ["b", "c", "a"]); self.assertEqual(got[3:5], ["f", "e"]); self.assertEqual((set(got[5:7]), got[7]), ({"g", "h"}, "d")); self.assertEqual(x.mine(self.other), [])
        self.assertEqual(next(k for k in self.a.my_data.kept(self.me, M.T0) if k["kind"] == "votes")["count"], 8); rows = self.a.take._rows(self.me, "votes", M.T0); self.assertEqual((len(rows), [r["receipt"] for r in rows if r["receipt"]]), (8, [r])); self.assertNotIn("Amina", json.dumps(rows))
        said = AccountAssist(self.a).do(self.me, "vote_help", now=M.T0)["result"]; self.assertEqual(len(said["votes"]), 8); self.assertNotIn("Amina", json.dumps(said)); self.assertTrue(x.forget_receipt(self.me, made["d"])); self.assertTrue(x.check(made["d"], r)["on_list"])


for _n in [n for n in dir(M.Kept) if n.startswith("test")]: setattr(OnePerson, _n, None)


if __name__ == "__main__":
    unittest.main()
