"""The published vote checking tool (sdk/vote-check, ts/src/votecheck.ts) against the real service's records: an honest vote passes in every kind of
count, and every kind of cheating is caught by name, with nothing but the one file and Node.js."""
import copy, json, os, subprocess, tempfile, unittest

from core import vote_crypto as V
from tests.test_vote_service import Base, ROOT

TOOL = os.path.join(ROOT, "web", "site", "developers", "vote-check", "check-vote.mjs")
CH = ["Ada", "Béa", "Carlos"]


class Checker(Base):
    def record(self, vid): return json.loads(json.dumps(list(self.v.record(vid)), ensure_ascii=False))
    def run_tool(self, lines, *more):
        with tempfile.TemporaryDirectory() as d:                                     # an empty folder: the tool needs no other file
            with open(os.path.join(d, "record.jsonl"), "w", encoding="utf-8") as f: f.write("\n".join(json.dumps(x, ensure_ascii=False) for x in lines))
            r = subprocess.run(["node", TOOL, "record.jsonl", "--json", *more], cwd=d, capture_output=True, text=True, timeout=600)
        return r.returncode, {s["step"]: s["ok"] for s in json.loads(r.stdout)["steps"]} if r.stdout else r.stderr
    def failed(self, lines): c, s = self.run_tool(lines); self.assertEqual(c, 1, s); return [k for k, ok in s.items() if ok is False]

    def test_an_honest_vote_passes_and_each_way_of_cheating_is_named(self):
        vid, res, keys, _ = self.run_vote("plurality", CH, [[1, 0, 0], [0, 1, 0], [1, 0, 0]]); rec = self.record(vid)
        code, steps = self.run_tool(rec); self.assertEqual((code, set(steps.values())), (0, {True}), steps); self.assertEqual(len(steps), 10)
        text = json.dumps(rec); self.assertFalse([w for w in ("M1", "Member", "example.org", "online_link\", \"code", "merchant") if w in text.replace('"ways": ["online_link"]', "")])
        at = [i for i, l in enumerate(rec) if l["line"] == "ballot"]
        def with_(change): x = copy.deepcopy(rec); change(x); return x
        self.assertEqual(self.failed(with_(lambda x: x.pop(at[1]))), ["chain", "opening", "values", "result"], "a ballot dropped")
        self.assertIn("opening", self.failed(with_(lambda x: x[at[1]].update(counts=False))), "a ballot quietly left out")
        self.assertIn("result", self.failed(with_(lambda x: x[-1]["results"].update(winners=["Carlos"]))), "another winner")
        def moved(x): x[-1]["opened"] = [1, 2, 0]
        self.assertIn("values", self.failed(with_(moved)), "a vote moved between two people")
        def swap(x): c = x[at[0]]["ballot"][0]; c["cts"][0], c["cts"][1] = c["cts"][1], c["cts"][0]
        got = self.failed(with_(swap)); self.assertTrue({"chain", "ballots"} <= set(got), got)
        self.assertEqual(self.failed(with_(lambda x: x[0]["rules"].update(threshold=3)))[0], "rules", "the rules changed after they were locked")
        self.assertEqual(self.failed(with_(lambda x: x[0].update(voters=2))), ["voters"], "more ballots than people")
        self.assertIn("trustees", self.failed(with_(lambda x: x[0]["trustees"][0]["proof"].update(z="5")))); self.assertIn("certificate", self.failed(with_(lambda x: x[-1].update(certificate_sha256="0" * 64))))

    def test_a_ballot_worth_two_is_caught_even_when_the_server_let_it_in(self):
        """The organiser and the server work together: they accept a ballot worth 2. Everything after it is honest, so only the ballot's own proof can tell."""
        vid = self.v.create("m1", "owner", "election_one_seat", "plurality", CH); keys = self.v.key_ceremony("m1", vid, self.rng); rep = self.v.import_roll("m1", vid, "lynkcrm", ["ref", "name", "email", "group", "weight"], [[f"M{i}", "x", f"{i}@example.org", "g", ""] for i in (1, 2)], "c1")
        self.v.lock_roll("m1", vid); self.v.open("m1", vid); v = self.v.votes.get(vid); big = [{"id": "main", "options": 3, "values": [0, 2], "totals": [2]}]; ok = V.check_ballot
        for ref, con, vals in (("M1", v["rules"]["contests"], [1, 0, 0]), ("M2", big, [0, 2, 0])):
            V.check_ballot = lambda *a: True
            try: self.v.cast("m1", vid, rep["codes"][ref], V.public_ballot(V.lock_ballot(self.v.key(v), vid, con, [vals], self.rng)))
            finally: V.check_ballot = ok
        self.v.close("m1", vid); cts = self.v.to_open("m1", vid, self.rng); pubs = self.v.votes.get(vid)["publics"]
        res = self.v.publish_tally("m1", vid, {j: self.v.trustee_open(pubs, j, keys[j], cts, vid, self.rng) for j in (1, 2)}); self.assertEqual(res["totals"], {"Ada": 1, "Béa": 2, "Carlos": 0})
        self.assertEqual(self.failed(self.record(vid)), ["ballots"])

    def test_ballots_that_are_read_one_by_one(self):
        vid, res, _, _ = self.run_vote("irv", CH, [[1, 2, 3], [2, 1, 0], [3, 2, 1]]); rec = self.record(vid); code, steps = self.run_tool(rec); self.assertEqual((code, steps["shuffle"]), (0, True), steps)
        few = [l for l in rec if l["line"] != "round"]; self.assertIn("shuffle", self.failed(few), "a mixing without its proof is no proof")
        x = copy.deepcopy(rec); r = next(l for l in x if l["line"] == "rows"); r["rows"][0] = r["rows"][1]; self.assertIn("shuffle", self.failed(x), "one ballot twice, another gone")

    def test_several_questions_are_each_checked(self):
        from tests.test_vote_service import HEADER
        more = [{"method": "irv", "candidates": ["Red", "Blue", "Green"]}, {"method": "yes_no", "candidates": ["Yes", "No"], "blank": True}, {"method": "approval", "candidates": ["Park", "Well", "Road"], "least": 1, "most": 2}]
        vid = self.v.create("m1", "owner", "election_one_seat", "plurality", CH, more=more); keys = self.v.key_ceremony("m1", vid, self.rng); rep = self.v.import_roll("m1", vid, "lynkcrm", HEADER, [[f"M{i}", "a", f"a{i}@example.org", "g", "100"] for i in range(3)], "c1"); self.v.lock_roll("m1", vid); self.v.open("m1", vid); v = self.v.votes.get(vid)
        for i, vals in enumerate(([[1, 0, 0], [1, 2, 3], [1, 0], [1, 1, 0]], [[0, 1, 0], [2, 1, 3], [0, 0], [0, 1, 0]], [[1, 0, 0], [3, 1, 2], [0, 1], [0, 1, 1]])): c = rep["codes"][f"M{i}"]; self.v.cast("m1", vid, c, V.public_ballot(V.lock_ballot(self.v.key(v), vid, self.v.ballot_contests("m1", vid, c), vals, self.rng)))
        self.v.close("m1", vid); cts = self.v.to_open("m1", vid, self.rng); pubs = self.v.votes.get(vid)["publics"]; self.v.publish_tally("m1", vid, {j: self.v.trustee_open(pubs, j, keys[j], cts, vid, self.rng) for j in (2, 3)})
        rec = self.record(vid); code, steps = self.run_tool(rec); self.assertEqual((code, steps["shuffle"], steps["ballots"], steps["result"]), (0, True, True, True), steps)
        x = copy.deepcopy(rec); x[-1]["results"]["questions"][3]["winners"] = ["Road"]; self.assertEqual([k for k in self.failed(x) if k != "certificate"], ["result"], "another winner of the last question")
        self.assertIn("shuffle", self.failed([l for l in rec if l["line"] != "round"]))

    def test_shares_on_a_motion_count_what_each_person_holds(self):
        from tests.test_vote_service import HEADER
        # 60 + 25 of 100 for: above two thirds, though only two of three people said yes
        self.assertRaises(ValueError, self.v.create, "m1", "owner", "election_one_seat", "approval", CH, weights=True); more = [{"method": "plurality", "candidates": ["Rita", "Sam"]}]
        vid = self.v.create("m1", "owner", "election_one_seat", "yes_no", ["yes", "no", "abstain"], majority="two_thirds", weights=True, more=more); keys = self.v.key_ceremony("m1", vid, self.rng); rep = self.v.import_roll("m1", vid, "lynkcrm", HEADER, [["M1", "a", "a@example.org", "g", "60"], ["M2", "b", "b@example.org", "g", "25"], ["M3", "c", "c@example.org", "g", "15"]], "c1"); self.v.lock_roll("m1", vid); self.v.open("m1", vid); v = self.v.votes.get(vid)
        for ref, vals in (("M1", [[60, 0, 0], [60, 0]]), ("M2", [[25, 0, 0], [0, 25]]), ("M3", [[0, 15, 0], [0, 15]])): c = rep["codes"][ref]; self.v.cast("m1", vid, c, V.public_ballot(V.lock_ballot(self.v.key(v), vid, self.v.ballot_contests("m1", vid, c), vals, self.rng)))
        self.v.close("m1", vid); cts = self.v.to_open("m1", vid, self.rng); pubs = self.v.votes.get(vid)["publics"]; got = self.v.publish_tally("m1", vid, {j: self.v.trustee_open(pubs, j, keys[j], cts, vid, self.rng) for j in (2, 3)})["questions"]
        self.assertEqual((got[0]["totals"], got[0]["passed"], got[1]["winners"]), ({"yes": 85, "no": 15, "abstain": 0}, True, ["Rita"])); code, steps = self.run_tool(self.record(vid)); self.assertEqual((code, steps["ballots_left"], steps["values"], steps["result"]), (0, None, True, True), steps)

    def test_every_method_counted_from_totals_or_rows_gives_the_same_result_again(self):
        one = lambda i: [int(k == i) for k in range(3)]
        for method, choices, kw in (("yes_no", [[1, 0, 0], [0, 1, 0], [1, 0, 0]], {"candidates": ["yes", "no", "abstain"]}), ("approval", [[1, 1, 0], [0, 1, 0]], {}), ("cumulative", [[2, 1, 0], [0, 3, 0]], {"points": 3}),
                                    ("largest_remainder_hare", [one(0), one(2), one(1)], {"seats": 2}), ("budget", [[2, 1, 0], [0, 1, 2]], {"points": 3, "costs": {"Ada": 500, "Béa": 300, "Carlos": 400}, "budget_total": 800}),
                                    ("star", [[5, 3, 0], [1, 4, 2]], {}), ("stv", [[1, 2, 3], [2, 1, 3], [1, 0, 0]], {"seats": 2})):
            with self.subTest(method):
                kw = dict(kw); vid, _, _, _ = self.run_vote(method, kw.pop("candidates", CH), choices, **kw); code, steps = self.run_tool(self.record(vid)); self.assertEqual(code, 0, (method, steps))

    def test_a_weighted_vote_says_what_cannot_be_checked(self):
        from tests.test_vote_service import HEADER
        vid = self.v.create("m1", "owner", "election_one_seat", "weighted", CH); keys = self.v.key_ceremony("m1", vid, self.rng); rep = self.v.import_roll("m1", vid, "lynkcrm", HEADER, [["M1", "a", "a@example.org", "g", "300"], ["M2", "b", "b@example.org", "g", "125"]], "c1"); self.v.lock_roll("m1", vid); self.v.open("m1", vid); v = self.v.votes.get(vid)
        for ref, vals in (("M1", [0, 300, 0]), ("M2", [125, 0, 0])): c = rep["codes"][ref]; self.v.cast("m1", vid, c, V.public_ballot(V.lock_ballot(self.v.key(v), vid, self.v.ballot_contests("m1", vid, c), [vals], self.rng)))
        self.v.close("m1", vid); cts = self.v.to_open("m1", vid, self.rng); pubs = self.v.votes.get(vid)["publics"]; self.v.publish_tally("m1", vid, {j: self.v.trustee_open(pubs, j, keys[j], cts, vid, self.rng) for j in (2, 3)})
        code, steps = self.run_tool(self.record(vid)); self.assertEqual((code, steps["ballots_left"], steps["values"]), (0, None, True), steps); self.assertNotIn("weight\"", json.dumps(self.record(vid)))

    def test_a_large_vote_by_chance_and_a_record_that_is_no_record(self):
        vid, _, _, _ = self.run_vote("plurality", CH, [[1, 0, 0]] * 4); rec = self.record(vid); code, steps = self.run_tool(rec, "--sample", "2"); self.assertEqual((code, steps["ballots"], steps["ballots_left"]), (0, True, None))
        for bad in ([{"line": "ballot"}], [{"hello": 1}], rec[:3], [{**rec[0], "format": 2}], [rec[0], rec[0]]): code, why = self.run_tool(bad); self.assertEqual(code, 2, why); self.assertNotIn("at ", why.split("\n")[0][:3])
        with self.assertRaises(PermissionError): list(self.v.record(self.v.create("m1", "owner", "election_one_seat", "plurality", CH)))

    def test_the_api_gives_the_same_record_page_by_page(self):
        from tests.test_api_routes import Base as Api
        a = Api("setUp"); a.setUp(); self.p, self.v = a.p, a.p.vote; vid, _, _, _ = self.run_vote("irv", CH, [[1, 2, 3], [2, 1, 0]]); got, after = [], "0"
        while after is not None: r = a.ok("voting:proofs.read", tail=f"/{vid}?with=record&after={after}"); got += r["records"]; after = r["next"]
        self.assertEqual(got, self.record(vid)); self.assertGreater(len(got), 40); a.d.allow("m2", a.app, a.scopes, "m2", now=1_800_000_000); self.assertEqual(a.ask("voting:proofs.read", tail=f"/{vid}?with=record", m="m2")[0], 404)
        early = self.v.create("m1", "owner", "election_one_seat", "plurality", CH); self.assertEqual(a.ask("voting:proofs.read", tail=f"/{early}?with=record")[0], 404)

    def test_the_tool_never_goes_online(self):
        import re
        with open(TOOL, encoding="utf-8") as f: src = f.read()
        self.assertEqual(sorted(set(re.findall(r'from "([^"]+)"', src))), ["node:crypto", "node:fs", "node:readline"]); self.assertEqual(re.findall(r"\bfetch\(|WebSocket|XMLHttpRequest|\bimport\(|\brequire\(|child_process|\beval\(", src), [])

    @unittest.skipUnless(os.path.isdir(os.path.join(ROOT, "ts", "dist", "src")), "the compiled TypeScript is needed; the TypeScript job of ci.yml runs this check")
    @unittest.skipUnless(os.path.isdir(os.path.join(ROOT, "ts", "dist", "src")), "made from the compiled TypeScript: ts/test/tools.test.ts checks it where that is built")
    def test_the_published_file_is_the_present_one(self):
        with open(os.path.join(ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8") as f: ci = f.read()
        for tool in ("vote-check", "track-pass"): self.assertIn(f"node sdk/{tool}/build.mjs --check", ci)
        self.assertEqual(subprocess.run(["node", os.path.join(ROOT, "sdk", "vote-check", "build.mjs"), "--check"], capture_output=True).returncode, 0)


if __name__ == "__main__": unittest.main()
