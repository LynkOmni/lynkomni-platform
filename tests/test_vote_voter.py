"""The voter's side of LynkVote (VOTE UPDATE 68.14, build section 7): core/vote_voter.py and services/vote_voter.py."""
import json, unittest
from unittest import mock

from core import vote_crypto as V, vote_voter as R
from tools import vote_voter_vectors
from tests import test_my_data as M, test_vote_service as S

DAY = 86400


class Voter(S.Base):
    def setUp(self):
        super().setUp(); self.t = 1_800_000_000; self.v.now = lambda: self.t; self.x = self.p.vote_voter

    def start(self, method="plurality", cands=("A", "B", "C"), n=6, **kw):
        kw.setdefault("kind", "election_one_seat"); vid = self.v.create("m1", "owner", kw.pop("kind"), method, list(cands), **kw); self.keys = self.v.key_ceremony("m1", vid, self.rng)
        self.codes = self.v.import_roll("m1", vid, "lynkcrm", S.HEADER, S.roll(n), "consent-1")["codes"]; self.v.lock_roll("m1", vid); self.v.open("m1", vid); return vid
    def lock(self, vid, code, vals, seed="s"):
        o = self.x.open("m1", vid, code); return V.public_ballot(R.locked_with(seed + code, o["key"], vid, o["contests"], [vals]))
    def vote(self, vid, ref, vals, code=None): c = code or self.codes[ref]; return self.v.cast("m1", vid, c, self.lock(vid, c, vals, str(self.t)))
    def count(self, vid):
        self.v.close("m1", vid); cts = self.v.to_open("m1", vid, self.rng); v = self.v.votes.get(vid); return self.v.publish_tally("m1", vid, {j: self.v.trustee_open(v["publics"], j, self.keys[j], cts, vid, self.rng) for j in (1, 3)})
    def words(self): return json.dumps([e["payload"] for e in self.p.c.store.since("m1")])

    def test_the_card_names_the_open_vote_and_nothing_about_a_voter(self):
        vid = self.start(closes_at=self.t + 1000); c = self.p.office_chat.open("m1"); card = self.p.office_chat.card("m1", c, "vote_invitation", vid)
        self.assertEqual((card["service"], card["body"], card["actions"]), ("lynkvote", {"vote": self.v.votes.get(vid)["public_id"], "kind": "election_one_seat", "closes_at": self.t + 1000}, ["open_vote"]))
        self.assertEqual(self.p.office_chat.act("m1", c, "vote_invitation", vid, "open_vote"), {"opens": "lynkvote", "address": "https://vote.lynkomni.com/my-ballot"})
        self.vote(vid, "M1", [1, 0, 0]); self.count(vid)
        with self.assertRaises(ValueError): self.p.office_chat.card("m1", c, "vote_invitation", vid)

    def test_vectors_are_current(self):
        self.assertEqual(open(vote_voter_vectors.OUT, encoding="utf-8").read(), json.dumps(vote_voter_vectors.build(), ensure_ascii=False, indent=1) + "\n")

    def test_the_page_knows_the_rules_and_nothing_about_the_voter(self):
        vid = self.start(blank=True, opens_at=self.t + 100, early_from=self.t, early_groups=["north"], closes_at=self.t + 1000); o = self.x.open("m1", vid, self.codes["M1"]); self.assertEqual((o["when"], self.x.open("m1", vid, self.codes["M2"])["when"]), ("early", "soon"))
        self.assertNotIn("M1", json.dumps(o, default=str)); self.assertNotIn("Member", json.dumps(o, default=str))
        with self.assertRaises(PermissionError): self.vote(vid, "M2", [1, 0, 0])
        self.vote(vid, "M1", [0, 0, 0]); self.t += 100; self.vote(vid, "M2", [1, 0, 0]); self.t += 900
        with self.assertRaises(PermissionError): self.vote(vid, "M3", [1, 0, 0])                                 # never late, even before the clean-up closes it
        r = self.count(vid); self.assertEqual((r["totals"], r["blank"]), ({"A": 1, "B": 0, "C": 0}, 1))

    def test_a_tested_ballot_shows_what_was_locked_and_is_never_cast(self):
        vid, c = self.start(), None; c = self.codes["M1"]; b = self.lock(vid, c, [0, 1, 0], "test"); i = self.x.test("m1", vid, c, b); t = self.x.tested(i)
        self.assertEqual(R.read_test("test" + c, t["key"], t["vote_id"], t["contests"], t["ballot"]), [[0, 1, 0]]); self.assertIsNone(R.read_test("wrong", t["key"], t["vote_id"], t["contests"], t["ballot"]))
        with self.assertRaises(PermissionError): self.v.cast("m1", vid, c, b)
        self.assertNotIn("code", t); self.t += 600
        with self.assertRaises(KeyError): self.x.tested(i)
        for k in range(4): self.x.test("m1", vid, c, self.lock(vid, c, [1, 0, 0], f"x{k}"))
        with self.assertRaisesRegex(PermissionError, "too_many"): self.x.test("m1", vid, c, self.lock(vid, c, [1, 0, 0], "y"))
        self.vote(vid, "M1", [1, 0, 0]); self.assertEqual(self.count(vid)["totals"]["A"], 1)

    def test_a_receipt_is_checked_and_says_nothing_more(self):
        vid = self.start(vote_again=True); a = self.vote(vid, "M1", [1, 0, 0]); self.t += 1; b = self.vote(vid, "M1", [0, 1, 0])
        self.assertEqual(self.x.check(vid, a), self.x.check(vid, b)); self.assertEqual(self.x.check(vid, a.upper())["on_list"], True); self.assertEqual((self.x.check(vid, "0" * 64)["on_list"], self.x.check("none", a)["on_list"], self.x.check(vid, a)["copies"]), (False, False, 0))

    def test_a_lost_code_never_says_who_is_on_the_roll(self):
        vid = self.start(); same = [self.x.lost("m1", vid, r, c, d) for r, c, d in (("M1", "m1@example.org", "a"), ("M1", "thief@example.org", "b"), ("M99", "m1@example.org", "c"))]
        self.assertEqual(len({json.dumps(x) for x in same}), 1); [x] = self.x.outbox; self.assertEqual((x["kind"], self.p.vault.get(x["to"])), ("new_code", "m1@example.org"))
        with self.assertRaises(PermissionError): self.vote(vid, "M1", [1, 0, 0])
        self.vote(vid, "M1", [1, 0, 0], x["code"]); self.x.lost("m1", vid, "M1", "m1@example.org", "a"); self.assertEqual(self.x.outbox[-1]["kind"], "already_voted"); [self.x.lost("m1", vid, "M1", "m1@example.org", "z") for _ in range(2)]; self.assertEqual(len(self.x.outbox), 3)       # three right tries a day; a stranger's wrong ones never use them up
        self.assertNotIn(x["code"], self.words())

    def test_a_pressure_code_looks_the_same_and_is_set_aside(self):
        vid = self.start(pressure=True); mine = self.codes["M1"]; fake = self.x.pressure_code("m1", vid, mine); self.assertEqual(self.x.open("m1", vid, mine), self.x.open("m1", vid, fake)); r = self.vote(vid, "M1", [0, 0, 1], fake)
        self.assertTrue(self.x.open("m1", vid, fake)["voted"]); self.assertTrue(self.x.check(vid, r)["on_list"]); self.vote(vid, "M1", [1, 0, 0]); self.assertEqual(self.v.remind("m1", vid, 1), 5); self.assertNotIn("pressure", self.words())
        self.assertTrue(self.x.pressure_code("m1", vid, fake)); self.assertEqual(sum(1 for _, y in self.v.voters.items() if y.get("pressure")), 1); self.assertEqual(self.count(vid)["totals"], {"A": 1, "B": 0, "C": 0}); self.assertEqual(self.x.results(vid)["not_counted"], 1)
        with self.assertRaises(PermissionError): self.x.pressure_code("m1", self.start(), self.codes["M1"])

    def test_a_code_sheet_votes_without_the_device_knowing(self):
        vid = self.start(assurance="high"); key = self.v.key(self.v.votes.get(vid)); con = self.v.votes.get(vid)["rules"]["contests"][0]; made = {r: R.make_sheet(key, vid, con, f"S-{r}", self.rng) for r in ("M1", "M2")}
        sent = {r: {"sheet": s["sheet"], "rows": s["rows"], "spare": s["spare"]} for r, s in made.items()}; self.assertFalse([p["code"] for s in made.values() for p in s["paper"] if p["code"].replace("-", "") in json.dumps(sent, default=str)])
        self.assertEqual(self.x.load_sheets("m1", vid, sent), 2); p = made["M1"]["paper"][2]; got = self.x.cast_by_sheet("m1", vid, self.codes["M1"], p["code"].lower()); self.assertEqual(got["check"], p["check"]); self.assertTrue(self.x.check(vid, got["receipt"])["on_list"])
        with self.assertRaises(ValueError): self.x.cast_by_sheet("m1", vid, self.codes["M2"], p["code"])                                     # another voter's sheet
        self.assertEqual(self.count(vid)["totals"], {"A": 0, "B": 0, "C": 1})

    def test_a_vote_passed_on_counts_once_and_the_voter_comes_first(self):
        vid = self.start("yes_no", ("yes", "no"), kind="motion"); c = self.codes; go = lambda n, vals: self.x.cast_for("m1", vid, c["M6"], n, self.lock(vid, c["M6"], vals, f"p{n}"))
        for r in ("M1", "M2", "M3"): self.x.pass_to("m1", vid, c[r], "M6")
        with self.assertRaises(ValueError): self.x.pass_to("m1", vid, c["M1"], "M1")
        got = {x["from"]: x["id"] for x in self.x.passed_to_me("m1", vid, c["M6"])}
        with self.assertRaises(PermissionError): go(got["M1"], [1, 0])
        for i in got.values(): self.x.answer_pass("m1", vid, c["M6"], i, True)
        self.assertTrue(self.x.take_back("m1", vid, c["M3"])); go(got["M1"], [1, 0]); go(got["M2"], [1, 0]); self.vote(vid, "M2", [0, 1]); self.vote(vid, "M6", [1, 0])
        with self.assertRaises(KeyError): go(got["M3"], [1, 0])
        with self.assertRaises(PermissionError): go(got["M2"], [1, 0])
        self.assertEqual(self.count(vid)["totals"], {"yes": 2, "no": 1})
        with self.assertRaises(PermissionError): self.x.pass_to("m1", self.start(), self.codes["M1"], "M2")

    def test_the_organisations_own_sign_in(self):
        vid = self.start(sign_in="directory"); self.x.directory.known[("m1", "answer-1")] = "M2"; code = self.x.sign_in_with_directory("m1", vid, "answer-1"); self.vote(vid, "M2", [1, 0, 0], code)
        again = self.x.sign_in_with_directory("m1", vid, "answer-1"); self.assertTrue(self.x.open("m1", vid, again)["voted"])
        with self.assertRaises(PermissionError): self.vote(vid, "M2", [1, 0, 0], again)
        for bad in ("made-up", None):
            with self.assertRaises(PermissionError): self.x.sign_in_with_directory("m1", vid, bad)

    def test_petitions_count_people_once_and_hide_small_regions(self):
        x = self.x; i = x.petition("m1", "A crossing", "Near the school.", 12, self.t + DAY, {"north": 6}); self.assertTrue(all(x.sign(i, f"p{n}", "north" if n < 7 else "south") for n in range(11))); self.assertFalse(x.sign(i, "p1", "north")); v = x.petition_view(i)
        self.assertEqual((v["signed"], v["regions"], v["regions_hidden"], v["share_bp"], v["reached"]), (11, {}, 2, 9167, False)); x.sign(i, "p20", "south"); self.assertTrue(x.petition_view(i)["reached"]); self.assertTrue(x.unsign(i, "p20")); self.t += DAY
        for f in (x.sign, x.unsign):
            with self.assertRaises(PermissionError): f(i, "p3")

    def test_equal_arguments_without_contact_details(self):
        vid = self.start(kind="deliberation", method="yes_no", cands=("yes", "no")); x, c = self.x, self.codes; ids = [x.argue("m1", vid, c[f"M{n}"], "for", f"Reason {n}") for n in range(1, 4)] + [x.argue("m1", vid, c["M5"], "against", "It costs too much")]
        for bad in ("Call 0788 123 456", "me@example.org", "", "x" * 401):
            with self.assertRaises(ValueError): x.argue("m1", vid, c["M4"], "for", bad)
        self.assertEqual(x.talk(vid), {"for": [], "against": []})
        for i in ids[1:]: x.settle_argument("m1", vid, i, True)
        with self.assertRaises(ValueError): x.settle_argument("m1", vid, ids[0], False, "I disagree")
        x.settle_argument("m1", vid, ids[0], False, "repeats"); t = x.talk(vid); self.assertEqual([len(t[k]) for k in ("for", "against")], [1, 1]); self.assertEqual((x.helped("m1", vid, c["M1"], ids[3]), x.helped("m1", vid, c["M1"], ids[3]), x.args[ids[3]]["helped"]), (True, False, 1))

    def test_a_problem_at_a_polling_place(self):
        vid = self.start(); a = self.x.report("m1", vid, "long_wait", "Hall 2", "Two hours", "d1"); b = self.x.report("m1", vid, "pressure", "Hall 1", "", "d1"); self.assertEqual([r["id"] for r in self.x.reports_for("m1", vid)], [b, a]); self.x.move_report("m1", b, "seen")
        with self.assertRaises(ValueError): self.x.move_report("m1", b, "sent")
        for _ in range(3): self.x.report("m1", vid, "other", "", "", "d1")
        with self.assertRaises(PermissionError): self.x.report("m1", vid, "other", "", "", "d1")

    def test_contest_votes_count_only_when_paid(self):
        vid = self.start(kind="contest"); x = self.x
        with self.assertRaisesRegex(PermissionError, "coming_soon"): x.buy("m1", vid, "p", "A", 5, 50, "USD")
        with mock.patch("services.vote_voter.providers.ready", return_value=(True, [])):
            a, b = x.buy("m1", vid, "p", "A", 60, 50, "USD"), x.buy("m1", vid, "p", "B", 40, 50, "USD")
            with self.assertRaisesRegex(PermissionError, "most"): x.buy("m1", vid, "p", "A", 1, 50, "USD")
            with self.assertRaisesRegex(PermissionError, "never buy"): x.buy("m1", self.start(), "p", "A", 1, 50, "USD")
        self.assertTrue(x.provider_answer(a, True)); self.assertFalse(x.provider_answer(a, False)); x.provider_answer(b, False); self.assertEqual((x.free_vote("m1", vid, "q", "C"), x.free_vote("m1", vid, "q", "C")), (True, False))
        with self.assertRaises(PermissionError): x.contest_totals("m1", vid)
        self.v.close("m1", vid); self.assertEqual(x.contest_totals("m1", vid), {"A": 60, "B": 0, "C": 1}); self.assertEqual((x.share_cents(50, 60), x.share_cents(500, 1)), (180, 10))    # 5% of 50 cents is 2.5, so 3; never above 10

    def test_results_hide_small_groups_and_wait_for_the_count(self):
        vid = self.start(n=11); self.assertEqual(self.x.results(vid), {"state": "waiting"})
        for n in range(1, 7): self.vote(vid, f"M{n}", [1, 0, 0] if n < 5 else [0, 1, 0])
        self.count(vid); r = self.x.results(vid); self.assertEqual([(x["name"], x["votes"], x["share_bp"]) for x in r["rows"]], [("A", 4, 6667), ("B", 2, 3333), ("C", 0, 0)]); self.assertEqual((r["on_roll"], r["ballots"], r["turnout_bp"], r["groups_hidden"]), (11, 6, 5455, 0)); self.assertEqual(r["groups"]["north"], {"on_roll": 6, "turnout_bp": 5000})


class Account(M.Kept):
    def test_my_votes(self):
        p, x = self.p, self.p.vote_voter; p.register("m1", "RW"); p.vote.now = lambda: M.T0; rng = V.seeded_rng("mine")
        self.a.set_legal_name(self.me, "Grace Mukamana", p.vault.put(self.me, "legal_name", "Grace Mukamana")); vid = p.vote.create("m1", "owner", "election_one_seat", "plurality", ["A", "B"]); p.vote.key_ceremony("m1", vid, rng); code = x.join_account("m1", vid, "M1", self.me)
        self.assertEqual((x.mine(self.other), x.mine(self.me)[0]["when"]), ([], "soon")); p.vote.lock_roll("m1", vid); p.vote.open("m1", vid); o = x.open("m1", vid, code); r = p.vote.cast("m1", vid, code, V.public_ballot(R.locked_with("s", o["key"], vid, o["contests"], [[1, 0]])))
        self.assertFalse(x.keep_receipt(self.other, vid, r)); self.assertFalse(x.keep_receipt(self.me, vid, "0" * 64)); self.assertTrue(x.keep_receipt(self.me, vid, r)); [m] = x.mine(self.me); self.assertEqual((m["voted"], m["receipt"], m["when"]), (True, r, "open"))
        self.assertFalse(x.forget_receipt(self.other, vid)); self.assertTrue(x.forget_receipt(self.me, vid)); self.assertFalse(x.forget_receipt(self.me, vid)); [m] = x.mine(self.me); self.assertEqual((m["voted"], m["receipt"]), (True, None))   # their vote stays


for _n in [n for n in dir(M.Kept) if n.startswith("test")]: setattr(Account, _n, None)


class Helping(unittest.TestCase):
    """LynkAssist's skill for voters (row 75.9) and the invitation card in a chat (row 74.9)."""
    def test_it_explains_and_never_suggests(self):
        from services import assist_register as AR
        self.assertEqual((AR.ACTIONS["vote_help"]["status"], AR.ACTIONS["vote_help"]["roles"], AR.ACTIONS["vote_help"]["touches"]), ("built", ["person"], []))
        words = json.load(open("web/vote/strings.en.json", encoding="utf-8"))
        for t in R.RULES["helper"]["topics"]: h = R.helper(t["id"]); self.assertIn(h["question"], words); self.assertIn(h["answer"], words)
        self.assertIn("never suggests a choice", words[R.helper("who")["answer"]])
        with self.assertRaises(KeyError): R.helper("winner")

    def test_a_card_says_what_and_until_when_and_opens_the_own_ballot(self):
        from core import chat as CH
        self.assertNotIn("ballot", CH.CARDS); self.assertTrue(CH.card_action("vote_invitation", "open_vote")); self.assertFalse(CH.card_action("vote_invitation", "pay"))


if __name__ == "__main__":
    unittest.main()
