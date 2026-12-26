"""Johnny's LynkCheck tasks (blueprint 117.15). Every figure is worked by hand beside it; names and figures are invented."""
import unittest

from core import checkcodes as C
from core import checkcases as K
from core import checkrounds as Q
from core import checksealed as Z
from services import sealing
from tests.test_check_cases import Desk
from tests.test_check_codes import D, T0, Shop

DAY = 86400


class Chk(Shop):
    def test_chk04_2000_receipts_on_a_kiosk_with_no_internet(self):
        """Receipt i is for 500 + 3 i: all 2,000 make 2,000 x 500 + 3 x (2,000 x 2,001 / 2) = 1,000,000 + 6,003,000 = 7,003,000."""
        papers = [(i, self.c.issue(self.m, "receipt", {"number": f"R-{i}", "total": 500 + 3 * i, "currency": "USD"}, now=T0)) for i in range(1, 2001)]
        roots = self.c.public_keys(); last, _ = self.c.news()                                                                             # the kiosk hears everything, then loses the internet
        cancelled = papers[1799][1]["code"]; self.c.cancel(self.m, "manager", cancelled, "wrong", T0 + 60)                               # receipt 1,800 is cancelled after that
        on_paper = {i: 500 + 3 * i for i, _ in papers}; on_paper[1204] = 9112                                                             # receipt 1,204 was 500 + 3,612 = 4,112
        self.assertEqual(sum(on_paper.values()), 7_008_000)                                                                               # 5,000 more than was sold
        def kiosk(news): return [i for i, x in papers for p in [C.read(x["page"], roots)] if not p or C.state(p, news.get(p["code"]), T0 + 90, {"facts": {"total": on_paper[i]}}) != "real"]
        self.assertEqual(kiosk({}), [1204]); self.assertEqual(sum(C.read(x["token"], roots)["facts"]["total"] for _, x in papers), 7_003_000)
        _, rows = self.c.news(last); self.assertEqual(len(rows), 1); self.assertEqual(kiosk({r["code"]: r["news"] for r in rows}), [1204, 1800])    # after the kiosk is back

    def test_chk09_60000_tickets_at_40_gates_offline(self):
        """40 gates x 1,500 people = 60,000. One copy: 60,001 scans, 60,000 first uses and 1 clash."""
        self.p.billing.set_plan(self.m, "lynkcheck", "max"); e = self.c.series(self.m, "ticket", {"title": "City final"}, 60_000, day="2027-01-15", now=T0); b = self.c.batches[e]; roots = self.c.public_keys()
        for g in range(40):                                                                                                                 # each gate checks real codes by their signature alone
            for n in (1, 750, 1500): self.assertEqual(C.state(C.read(self.c.item(e, g * 1500 + n)["token"], roots), None, T0, today="2027-01-15"), "first_use")
        code = lambda n: self.c._item_code(b, n); gates = {g: [{"code": code(g * 1500 + n), "where": f"gate-{g + 1}", "at": T0 + 600 + n} for n in range(1, 1501)] for g in range(40)}
        copied = code(777); gates[16].insert(0, {"code": copied, "where": "gate-17", "at": T0 + 540})                                    # the copy came 837 seconds before the real one: 600 + 777 - 540
        got = [self.c.arrive(self.m, f"scanner-{g + 1}", gates[g], T0 + 9000) for g in range(40)]                                       # gate 1 reports before gate 17
        self.assertEqual((sum(x["scans"] for x in got), sum(x["first"] for x in got), sum(x["again"] for x in got)), (60_001, 60_000, 1))
        [x] = self.c.clashes(self.m); self.assertEqual((x["code"], x["stands"]["where"], [u["where"] for u in x["later"]], x["later"][0]["at"] - x["stands"]["at"]), (copied, "gate-17", ["gate-1"], 837))
        self.assertEqual(self.c.arrive(self.m, "scanner-1", gates[0], T0 + 9100), {"scans": 1500, "first": 0, "again": 0})               # the same upload twice changes nothing
        r = self.c.check(copied, today="2027-01-15", now=T0 + 9200); self.assertEqual((r["native"], r["used"]["where"]), ("used", "gate-17")); self.assertEqual(len(self.of("CheckCodeUsed")), 1)

    def test_chk10_a_university_seals_30000_certificates(self):
        """1,200 checked: 5 other names + 4 other titles + 3 invented codes + 2 signed by a stranger = 14 false; 1,186 pass. One cancelled later: 1,185."""
        rows = [{"facts": {"title": "BSc Nursing" if i % 2 else "BSc Law", "day": "2026-11-20"}, "holder": f"Student Number{i}"} for i in range(30_000)]; self.p.billing.set_plan(self.m, "lynkcheck", "plus")
        with self.assertRaises(PermissionError): self.c.issue_many(self.m, "certificate", rows, now=T0)                                  # 5,000 a month on Plus: none is made
        self.assertEqual(self.c.codes, {}); self.p.billing.set_plan(self.m, "lynkcheck", "pro"); made = self.c.issue_many(self.m, "certificate", rows, now=T0); self.assertEqual(self.c.used_of_plan(self.m, T0), (30_000, 50_000))
        file = [{"code": made[i * 25]["code"], "name": f"student number{i * 25}", "facts": {"title": "BSc Nursing" if i * 25 % 2 else "BSc Law"}} for i in range(1200)]    # every 25th: 1,200 x 25 = 30,000
        for i in range(5): file[i]["name"] = "Somebody Else"
        for i in range(5, 9): file[i]["facts"] = {"title": "MSc Medicine"}
        for i in range(9, 12): file[i]["code"] = C.format_code(i)
        for i in range(12, 14): file[i]["code"] = C.token(C.new_key(), {"v": 1, "code": C.format_code(i), "what": "certificate", "by": "mamas.kitchen", "name": "Mama's Kitchen", "at": T0})
        got = [r["native"] for r in self.c.check_many(file, T0 + 5)]; self.assertEqual({k: got.count(k) for k in set(got)}, {"real": 1186, "altered": 9, "not_found": 3, "not_real": 2}); self.assertNotIn("real", got[:14])
        self.c.cancel(self.m, "owner", file[600]["code"], "withdrawn", T0 + D); r = self.c.check_many(file, T0 + 2 * D); self.assertEqual(sum(x["result"] == "passed" for x in r), 1185); self.assertEqual((r[600]["native"], r[600]["reason"]), ("cancelled", "withdrawn"))

    def test_chk16_a_medicine_maker_labels_500000_packs(self):
        """40 batches x 12,500 = 500,000. On Pro 50,000 labels a month hold 4 batches (4 x 12,500 = 50,000), so the fifth is refused."""
        self.p.billing.set_plan(self.m, "lynkcheck", "pro"); made = [self.c.batch(self.m, "Paracetamol 500 mg", f"B{i}", 12_500, until=T0 + 700 * D, now=T0) for i in range(1, 5)]
        with self.assertRaises(PermissionError): self.c.batch(self.m, "Paracetamol 500 mg", "B5", 12_500, now=T0)
        self.p.billing.set_plan(self.m, "lynkcheck", "max"); made += [self.c.batch(self.m, "Paracetamol 500 mg", f"B{i}", 12_500, until=T0 + 700 * D, now=T0) for i in range(5, 41)]
        self.assertEqual((len(made), self.c.used_of_plan(self.m, T0)), (40, (500_000, None))); roots = self.c.public_keys()
        for bid in made: p = C.read(self.c.item(bid, 12_500)["page"], roots); self.assertEqual((C.state(p, None, T0 + D), p["facts"]["serial"]), ("genuine", 12_500))         # a buyer with no internet
        copied = self.c.item(made[6], 4_321); r = [self.c.check(copied["code"], device=f"phone-{i % 200}", now=T0 + D + i)["result"] for i in range(3000)]
        self.assertEqual((r.count("passed"), r.count("please_check")), (30, 2970)); self.assertEqual(len(self.of("CheckFlagRaised")), 1)       # after 30 scans by 5 or more devices a person looks; the maker is told once
        self.assertEqual([(x["code"], x["scans"]) for x in self.c.please_check(self.m)], [(copied["code"], 3000)]); last, _ = self.c.news()
        self.c.recall(self.m, "owner", made[8], "The leaflet has a wrong dose. Bring the pack back to the shop.", T0 + 9 * D); _, rows = self.c.news(last); [x] = rows
        for n in (1, 6_000, 12_500): p = C.read(self.c.item(made[8], n)["token"], roots); self.assertEqual((p["code"][:4], C.state(p, x["news"], T0 + 9 * D)), (x["code"], "recalled"))        # one line of news recalls 12,500 packs
        self.assertEqual(self.c.check(self.c.item(made[8], 77)["code"], now=T0 + 9 * D)["recall"][:11], "The leaflet"); self.assertEqual(self.c.check(self.c.item(made[9], 77)["code"], now=T0 + 9 * D)["native"], "genuine")


class Rounds(Desk):
    def test_chk18_a_ministry_confirms_2000000_people(self):
        """40 areas x 50,000. In each: 1,500 with no paper, 37,500 with a phone, 11,000 without; 1,000 of those never answer.
        No paper: 40 x 1,500 = 60,000, two vouch for each: 120,000 / 50 a year = 2,400 trusted people, 60 in each area.
        Phone: 40 x 37,500 = 1,500,000, one in twenty asked to come. Agent points: 40 x 10,000 = 400,000 and those asked to come.
        Unanswered: 40,000. Confirmed: 60,000 + 1,500,000 + 400,000 = 1,960,000; 40,000 + 1,960,000 = 2,000,000."""
        q = self.p.check_rounds; A = 50_000; areas = [[f"District {i}", A] for i in range(1, 41)]; ways = ["phone", "agent", "vouched"]; go = lambda keep="country", role="owner", **k: q.start(self.m, role, "Ada", "Pension 2027", "RW", 40 * A, areas, ways, 90, keep, now=T0)
        with self.assertRaisesRegex(PermissionError, "higher plan"): go()
        self.p.billing.set_plan(self.m, "lynkcheck", "max")
        with self.assertRaisesRegex(PermissionError, "law_not_reviewed"): go()
        self.k.confirm_rule("RW", "vouched", True, "Social protection law, article 9", "Lawyer Uwase", now=T0)
        with self.assertRaisesRegex(PermissionError, "no_store_there"): go()                                                             # the records must stay in the country, and LynkOmni has no store there yet
        q.stores.add("country:RW"); r = go(); x = q.rounds[r]; key = x["key"]; code = lambda n: Q.code(key, n); at = lambda a, i: a * A + i; phone = lambda n: f"+250788{n:07d}"
        q.lines(self.m, "owner", r, (phone(n) if 1500 < (n - 1) % A + 1 <= 39_000 else "" for n in range(1, 40 * A + 1)))
        self.assertEqual(q.letters(self.m, "manager", r, 77, 78), [(77, code(77)), (78, code(78))])
        asked = [n for a in range(40) for n in range(at(a, 1501), at(a, 39_001)) if q.by_phone(r, phone(n), n, code(n), T0 + DAY) == "in_person"]                                  # 1,500,000 calls
        self.assertAlmostEqual(len(asked), 75_000, delta=2_000)                                                                          # 5% of 1,500,000; which ones is fixed by the round's own key
        self.assertEqual(q.by_phone(r, phone(9), at(0, 1501), code(at(0, 1501)), T0 + DAY), "confirmed" if at(0, 1501) not in asked else "in_person")
        agents = [q.add_agent(self.m, "owner", "Ada", r, f"Point {a}-{j}") for a in range(40) for j in range(5)]                          # 200 points: 10,000 / 5 = 2,000 people each, 100 a day for 20 days
        for a in range(40):
            for i in range(10_000): self.assertEqual(q.in_person(agents[a * 5 + i // 2000], at(a, 39_001 + i), code(at(a, 39_001 + i)), "national_id", T0 + (2 + i % 2000 // 100) * DAY), "confirmed")
        for k, n in enumerate(asked): self.assertEqual(q.in_person(agents[k % 200], n, code(n), "voter_card", T0 + (30 + k // 200 // 100) * DAY), "confirmed")
        self.k.good.update({(f"v{i}", "identity"): {"check": "c", "at": T0, "until": T0 + 400 * DAY} for i in range(2400)}); V = []
        with self.assertRaisesRegex(PermissionError, "identity_first"): q.add_voucher(self.m, "owner", "Ada", "Nobody", "village_head", "stranger", r, now=T0)
        for i in range(2400): V.append(q.add_voucher(self.m, "owner", "Ada", f"Head {i}", "village_head", f"v{i}", r, now=T0))
        with self.assertRaisesRegex(PermissionError, "two_people"): q.trust(self.m, "owner", "Ada", V[0])
        for v in V: q.trust(self.m, "manager", "Ben", v)
        t = T0 + 40 * DAY
        for a in range(40):
            for i in range(1500):
                n, g = at(a, i + 1), a * 60 + i % 30 * 2; self.assertEqual((q.vouch(V[g], n, code(n), True, t), q.vouch(V[g + 1], n, code(n), True, t)), ("one_more", "vouched"))      # 30 pairs in each area x 50 = 1,500
        with self.assertRaisesRegex(PermissionError, "limit"): q.vouch(V[0], at(0, 49_500), code(at(0, 49_500)), True, t)                # the 51st this year
        f = q.figures(self.m, "auditor", r); self.assertEqual((f["phone"], f["agent"], f["vouched"], f["waiting"]), (1_500_000 - len(asked), 400_000 + len(asked), 60_000, 40_000)); self.assertEqual(f["areas"]["District 7"], {"people": 50_000, "confirmed": 49_000, "open": 1_000})
        self.assertEqual(q.stop(self.m, "owner", V[2], t), 50); self.assertEqual(len(q.held(self.m, "reviewer", r)), 50); n = q.held(self.m, "reviewer", r)[0]["number"]    # one trusted person was false: 50 get a look, nobody loses anything
        self.assertEqual(q.decide(self.m, "reviewer", "Cleo", r, n, "confirmed", "seen at home", t), "confirmed")
        k = q.give_inspector(self.m, "owner", "Ada", r, "Audit Office", 30, t); i = q.inspect(k, t + DAY); self.assertEqual((i["people"], i["please_check"], i["vouchers"], sum(i["agents"].values())), (2_000_000, 49, 2400, 400_000 + len(asked)))
        with self.assertRaisesRegex(PermissionError, "stays_there"): q.export(k, "region:europe", t + DAY)
        head, body, digest = q.export(k, "country:RW", t + DAY); self.assertEqual((len(body), len(digest), body[at(0, 49_500) - 1]), (2_000_000, 64, f"{at(0, 49_500)},waiting,,"))
        with self.assertRaisesRegex(PermissionError, "ended"): q.inspect(k, t + 30 * DAY)
        self.assertEqual([(l["what"], l["seen"]) for l in q.looks], [("counts", True), ("export", False), ("export", True), ("counts", False)])
        self.assertEqual(q.close(self.m, r, T0 + 90 * DAY), {"confirmed": 1_959_951, "please_check": 49, "waiting": 40_000}); self.assertEqual(len(q.still_open(self.m, "owner", r, at(3, 1), 1000)), 1000)      # 1,960,000 - 50 + 1
        self.assertEqual(q.by_phone(r, phone(at(0, 49_500)), at(0, 49_500), code(at(0, 49_500)), T0 + 90 * DAY), "closed"); self.assertNotIn("+250", str(self.of("ConfirmRoundOpened") + self.of("ConfirmHeld") + self.of("ConfirmRoundClosed")))


class Cases(Desk):
    def test_chk01_a_bank_with_5000_customers_in_12_countries(self):
        """5,000 = 12 x 416 + 8, so countries 0 to 7 have 417 customers and 8 to 11 have 416. No partner in 9, 10 and 11: 3 x 416 = 1,248 wait; 3,752 are asked.
        Steps: 417 x 3 + 417 x 1 + (6 x 417 + 416) x 2 = 1,251 + 417 + 5,836 = 7,504. Customers 7, 57, 107... fail: 17 + 17 + 16 + 16 = 66 of them in the open countries."""
        cc = ["AA", "AB", "AC", "AD", "AE", "AF", "AG", "AH", "AI", "AJ", "AK", "AL"]; [self.k.add_partner("bank id", c, {"identity": 100, "address": 40, "over_age": 20}) for c in cc[:9]]
        f = self.flow(["identity", "address"], countries={"AA": ["identity", "address", "over_age"], "AB": ["identity"]}); soon = steps = 0
        for i in range(5000):
            r = self.ask(f"c{i}", f, country=cc[i % 12])
            if r.get("refused"): self.assertEqual((r["refused"], r["steps"]), ("coming_soon", ["identity", "address"])); soon += 1; continue
            steps += len(r["steps"]); self.k.agree(f"c{i}", r["check"], now=T0); [self.answer(r["check"], "failed" if i % 50 == 7 and x == "identity" else "passed", x) for x in r["steps"]]
        g = self.k.figures(self.m, "owner"); self.assertEqual((soon, g["cases"], steps, g["not_passed"], g["passed"], g["paid_checks"]), (1248, 3752, 7504, 66, 3686, 7504))
        # 3,752 identity x 100 + (3,752 - 417) address x 40 + 417 over age x 20 = 375,200 + 133,400 + 8,340 = 516,940 cents, and 10% of each
        self.assertEqual((g["partner_cents"], g["share_cents"]), (516_940, 51_694)); self.assertEqual(self.k.counted[(self.m, "2027-01")], 3752)

    def test_chk02_a_check_for_a_job_is_used_again_for_a_home(self):
        """The job pays 132 for the identity; the landlord only 66 for the address (60 + 6). After the ID expires the identity is checked again: 132. Together 330."""
        home = self.shop("green.homes", "Green Homes"); self.p.billing.set_plan(home, "lynkcheck", "plus"); fh = self.flow(["identity", "address"], m=home)
        job = self.go(); self.answer(job, until=T0 + 180 * D); r = self.ask(f=fh, m=home, now=T0 + 90 * D); self.assertEqual(r["can_reuse"], ["identity"])
        self.k.agree("ana", r["check"], reuse=["identity"], now=T0 + 90 * D); self.answer(r["check"], step="address", now=T0 + 90 * D); self.assertEqual(self.state(r["check"]), "passed"); self.assertTrue(self.k.see(home, "h", "owner", r["check"], now=T0)["steps"]["identity"]["reused"])
        late = self.ask(f=fh, m=home, now=T0 + 200 * D); self.assertEqual(late["can_reuse"], ["address"])                                    # the ID has expired, the address has not
        with self.assertRaises(ValueError): self.k.agree("ana", late["check"], reuse=["identity"], now=T0 + 200 * D)
        self.k.agree("ana", late["check"], reuse=["address"], now=T0 + 200 * D); self.answer(late["check"], now=T0 + 200 * D); self.assertEqual([x["price"] + x["share"] for x in self.k.fees], [132, 66, 132])
        other = self.ask("ana", now=T0 + 200 * D); self.k.agree("ana", other["check"], now=T0 + 200 * D); self.assertEqual(self.state(other["check"]), "running")      # never used again without her yes

    def test_chk03_three_layers_of_owners(self):
        """Ana 30%; Ben 70% x 40% = 28%; Cat 70% x 60% x 80% = 33.6%; Dan 70% x 60% x 20% = 8.4%, who is not in control."""
        self.k.add_partner("registry", "KE", {"owners": 300, "identity": 90}); f = self.flow(["owners"]); c = self.go("LOACC-company", f, country="KE")
        tree = {"Company": [("Ana", 3000), ("Holding 1", 7000)], "Holding 1": [("Ben", 4000), ("Holding 2", 6000)], "Holding 2": [("Cat", 8000), ("Dan", 2000)]}
        found = self.k.owners(c, "system", "Company", tree, self.f, lambda p: "RW", T0); self.assertEqual([(x["who"], x["share_bp"]) for x in found], [("Cat", 3360), ("Ana", 3000), ("Ben", 2800)])
        for x in found: self.k.agree(x["who"], x["check"], now=T0); self.assertEqual(self.state(c), "running"); self.answer(x["check"], "failed" if x["who"] == "Ben" else "passed")
        self.assertEqual(self.state(c), "review"); [q] = [q for q in self.k.desk(self.m, "reviewer") if q["check"] == c]; self.assertEqual((q["needs"], q["steps"]), (2, ["owners"]))
        self.assertEqual(self.k.decide(self.m, "rita", "reviewer", c, False, "not_this_person", T0 + 9), "waiting"); self.assertEqual(self.k.decide(self.m, "sam", "manager", c, False, "not_this_person", T0 + 9), "not_passed")

    def test_chk06_200_candidates_in_6_countries(self):
        """200 = 6 x 33 + 2: countries 0 and 1 have 34. A record check is lawful there: 68; forbidden in 2, 3 and 4: 99 are asked without it; not confirmed in 5: 33 wait.
        Candidates 0, 30, 60... 180 have a record to look at: 7. None of them is refused by itself."""
        cc = ["BA", "BB", "BC", "BD", "BE", "BF"]; [self.k.add_partner("records", c, {"identity": 100, "background": 400}) for c in cc]; [self.k.confirm_rule(c, "background", i < 2, "Labour law", "A. Lawyer") for i, c in enumerate(cc[:5])]
        f = self.flow(["identity", "background"]); done, soon, without = {}, 0, 0
        for i in range(200):
            r = self.ask(f"p{i}", f, country=cc[i % 6])
            if r.get("refused"): soon += 1; continue
            without += r["left_out"] == ["background"]; self.k.agree(f"p{i}", r["check"], now=T0); self.answer(r["check"]); done[i] = r["check"]
            if "background" in r["steps"]: self.answer(r["check"], "failed" if i % 10 == 0 else "passed", "background")
        g = self.k.figures(self.m, "owner"); self.assertEqual((soon, without, sum(x["step"] == "background" for x in self.k.fees), g["review"], g["not_passed"], g["passed"]), (33, 99, 68, 7, 0, 160))      # 167 - 7
        c = done[30]; [self.k.decide(self.m, w, "reviewer", c, False, "does_not_match", T0 + 9) for w in ("rita", "sam")]; self.assertEqual(self.k.mine("p30", T0 + 9)[0]["decided"], ["does_not_match"] * 2)
        self.k.dispute("p30", c, "The record is my brother's", T0 + 20); [self.k.decide(self.m, w, "reviewer", c, True, "not_this_person", T0 + 30) for w in ("tom", "uma")]; me = self.k.mine("p30", T0 + 30)[0]; self.assertEqual((me["state"], me["disputes"]), ("passed", ["not_this_person"]))

    def test_chk07_a_tenant_withdraws_half_way(self):
        """Identity was done: 120 + 12 = 132. The right to rent was already at the partner and done: 80 + 8 = 88. The address was not done: 0. Together 220."""
        self.k.confirm_rule("RW", "identity", True, "Tenancy law", "A. Lawyer", keep_months=6); c = self.go("ten", self.flow(["identity", "right_to_work", "address"])); two, three = self.request(c, "right_to_work"), self.request(c, "address"); self.answer(c)
        gone = self.k.withdraw("ten", c, T0 + D); self.assertEqual(gone, T0 + 6 * K.MONTH); self.assertEqual(self.k.see(self.m, "boss", "owner", c, now=T0 + D), {"check": c, "state": "withdrawn"})
        self.assertEqual((self.k.partner_answer(two, "passed", now=T0 + D + 5), self.k.partner_answer(three, "not_done", now=T0 + D + 5)), ("dropped", "dropped")); self.assertEqual(self.k.spent(self.m, T0), 220); self.assertIsNone(self.k._good("ten", "right_to_work", T0 + 2 * D))
        self.k.tick(gone - 1); self.assertIn(c, self.k.cases); self.k.tick(gone); self.assertNotIn(c, self.k.cases); self.assertEqual(self.k.mine("ten", gone), [])

    def test_chk13_a_person_deletes_their_checks(self):
        """Three finished checks: two go at once, the one the law keeps goes by itself on its day."""
        self.k.confirm_rule("RW", "address", True, "Banking law", "A. Lawyer", keep_months=12); a, b = self.go(), self.go(); c = self.go(f=self.flow(["address"])); self.answer(a); self.answer(b, "failed"); self.answer(c, step="address")
        self.assertEqual([x["state"] for x in self.k.mine("ana", T0 + 99)], ["passed", "not_passed", "passed"]); self.assertEqual([self.k.forget("ana", x, T0 + 100) for x in (a, b, c)], [None, None, T0 + 12 * K.MONTH])
        self.assertEqual([x["kept_until"] for x in self.k.mine("ana", T0 + 100)], [T0 + 12 * K.MONTH]); self.k.tick(T0 + 12 * K.MONTH); self.assertEqual(self.k.cases, {})
        with self.assertRaises(ValueError): self.k.forget("ben", c, T0)

    def test_chk15_one_device_and_one_face_across_40_sign_ups(self):
        """100 sign-ups: 40 share a phone and a face. The first two pass before there is a pattern of 3; 38 wait for a person, and nobody is refused."""
        ids = []
        for i in range(100):
            same = i % 5 < 2; c = self.go(f"u{i}", signs=["recent_sim_change"] if same else [], marks={"device": self.k.mark(self.m, "one phone" if same else f"phone {i}"), "face": self.k.mark(self.m, "one face" if same else f"face {i}")}); self.answer(c); ids.append(c)
        [g] = self.k.together(self.m, "reviewer"); self.assertEqual((len(g["cases"]), g["shared"]), (40, ["device", "face"])); x = self.k.figures(self.m, "owner"); self.assertEqual((x["passed"], x["review"], x["not_passed"]), (62, 38, 0))
        self.assertEqual(self.k.see(self.m, "r", "reviewer", ids[6], now=T0)["signs"], ["recent_sim_change", "shared_device", "shared_face"]); o = self.shop("other.bank", "Other Bank"); self.p.billing.set_plan(o, "lynkcheck", "pro"); self.assertNotEqual(self.k.mark(o, "one phone"), self.k.mark(self.m, "one phone")); self.assertEqual(self.k.together(o, "owner"), [])


class Papers(Desk):
    def setUp(self): super().setUp(); self.r = self.p.check_papers

    def paper(self, who, kind, until): self.r.decide(self.m, "office", "manager", self.r.add(self.m, who, kind, "ab", until, who), True, day=0)

    def test_chk05_800_riders_whose_papers_end(self):
        """Licences of riders 1 to 40 and insurance of riders 31 to 50 end on day 30: 50 riders stop that day. Licences of 41 to 60 end on day 45: 10 more stop.
        Reminders in days 0 to 29: 60 papers at 30, 14, 7 and 1 days = 240, and the 20 licences of day 45 at 30 days = 20. Together 260."""
        R = range(1, 801); self.r.need(self.m, "owner", "rider", ["driving_licence", "insurance", "vehicle_papers"]); badge = {}
        for i in R:
            w = f"r{i}"; self.r.join(self.m, w, "rider"); badge[i] = self.r.badge(self.m, "manager", w, "rider"); self.paper(w, "driving_licence", 30 if i <= 40 else 45 if i <= 60 else 400); self.paper(w, "insurance", 30 if 31 <= i <= 50 else 400); self.paper(w, "vehicle_papers", 400)
        told = 0
        for d in range(30): x = self.r.day(self.m, d); told += len(x["remind"]); self.assertEqual(x["gone"], [])
        self.assertEqual(told, 260); self.assertEqual(self.r.day(self.m, 29)["remind"], []); works = lambda d: [i for i in R if self.r.works_here(badge[i], self.r.face(badge[i], T0), d, T0 + 5)["yes"]]
        self.assertEqual(len(works(29)), 800); x = self.r.day(self.m, 30); self.assertEqual([g["holder"] for g in x["gone"]], sorted(f"r{i}" for i in range(1, 51))); self.assertEqual(works(30), list(range(51, 801)))
        self.assertEqual(next(g for g in x["gone"] if g["holder"] == "r35")["lacks"], ["driving_licence", "insurance"]); [self.paper(f"r{i}", "driving_licence", 400) for i in range(1, 11)]; self.assertEqual(len(self.r.day(self.m, 31)["back"]), 10)
        [self.r.day(self.m, d) for d in range(32, 45)]; self.assertEqual(len(self.r.day(self.m, 45)["gone"]), 10); self.assertEqual(len(works(45)), 750); self.assertEqual(len(self.of("CheckMarkRemoved")), 60)      # 800 - 50 + 10 - 10

    def test_chk08_a_school_term(self):
        """60 staff: one clearance ends on day 40 of the term. Three people come for one child: only the one a parent named and who was checked takes the child."""
        self.r.need(self.m, "owner", "school_staff", ["child_clearance"])
        for i in range(60): self.r.join(self.m, f"t{i}", "school_staff"); self.paper(f"t{i}", "child_clearance", 40 if i == 7 else 300)
        self.assertEqual(self.r.day(self.m, 1)["gone"], []); self.assertEqual([g["holder"] for g in self.r.day(self.m, 40)["gone"]], ["t7"]); self.assertFalse(self.r.marked(self.m, "t7", 40)); self.assertEqual(sum(self.r.marked(self.m, f"t{i}", 40) for i in range(60)), 59)
        with self.assertRaises(PermissionError): self.r.decide(self.m, "t7", "manager", self.r.add(self.m, "t7", "child_clearance", "cd", 400, "t7"), True)                      # nobody clears themselves
        c = self.go("gran"); self.answer(c); self.r.named(self.m, "child-1", "mother", ["gran", "neighbour"]); take = lambda who: self.r.may_take(self.m, "child-1", who, T0 + 99)
        self.assertEqual([(take(w)["result"], take(w)["acts_alone"]) for w in ("gran", "neighbour", "stranger")], [("passed", True), ("please_check", False), ("please_check", False)])
        self.k.refuse("visitor", self.ask("visitor")["check"], T0); self.assertNotIn("child-1", str([e["payload"] for e in self.p.c.store.since(self.m)]))

    def test_chk11_corrected_results(self):
        """A survey result of 62% was 58%, and a vote of 1,204 to 1,189 was 1,204 to 1,198: the old links say Replaced, why, and where the new one is."""
        old = [self.c.issue(self.m, "result", {"title": "Staff survey", "total": "62%"}, now=T0), self.c.issue(self.m, "result", {"title": "Board vote", "total": "1204 / 1189"}, now=T0)]; new = [self.c.replace(self.m, "owner", x["code"], "corrected", {"title": t, "total": v}, now=T0 + D) for x, t, v in zip(old, ("Staff survey", "Board vote"), ("58%", "1204 / 1198"))]
        for o, n in zip(old, new):
            r = self.c.check(o["page"], now=T0 + 2 * D); self.assertEqual((r["result"], r["native"], r["reason"], r["to"]), ("not_passed", "replaced", "corrected", n["page"])); self.assertEqual(self.c.check(r["to"], now=T0 + 2 * D)["result"], "passed")
        self.assertEqual(self.c.check(new[1]["code"], now=T0 + 2 * D)["facts"]["total"], "1204 / 1198")

    def test_chk12_who_sees_what_and_who_still_needs_it(self):
        """120 accesses: Ada answers for 70 and ends 4 of them; Ben answers 41 of his 50. Kept 66 + 41 = 107, ended 4, paused 9: 120."""
        north, south = self.go("ana", branch="north"), self.go("ben", branch="south"); [self.answer(c, "unclear") for c in (north, south)]; self.k.add_picture(south, "identity", "vault:pic", T0); see = lambda role, c, b=None: self.k.see(self.m, "x", role, c, b, T0)
        see("manager", north, "north")
        with self.assertRaises(PermissionError): see("manager", south, "north")
        for role in ("support", "staff"):
            with self.assertRaises(PermissionError): see(role, south)
            with self.assertRaises(PermissionError): self.k.picture(self.m, "sue", role, south, "identity", T0)
        self.assertEqual(self.k.picture(self.m, "rita", "reviewer", south, "identity", T0), "vault:pic"); self.k.decide(self.m, "rita", "reviewer", south, True, "matches", T0)
        with self.assertRaises(PermissionError): self.k.picture(self.m, "sam", "reviewer", south, "identity", T0)                                                            # the case is over: the picture is closed
        self.assertEqual((len(self.k.looks), sum(l["seen"] for l in self.k.looks)), (8, 2)); self.assertEqual([x["check"] for x in self.k.desk(self.m, "reviewer", "north")], [north]); self.assertEqual(self.k.tick(T0 + 30 * D)["pictures"], 1)
        a = [self.r.grant(self.m, "owner", f"s{i}", "books", "ada" if i < 70 else "ben") for i in range(120)]; q = self.r.open_round(self.m, "owner", 0); [self.r.answer(q, "ada", x, i >= 4) for i, x in enumerate(a[:70])]; [self.r.answer(q, "ben", x, True) for x in a[70:111]]
        with self.assertRaises(PermissionError): self.r.answer(q, "ada", a[115], True)
        with self.assertRaises(ValueError): self.r.close_round(q, 13)
        self.assertEqual(self.r.close_round(q, 14), {"kept": 107, "ended": 4, "paused": 9})
        with self.assertRaises(PermissionError): self.r.restore(self.m, "s115", "manager", a[115])
        self.r.restore(self.m, "ada", "manager", a[115]); self.assertEqual(sum(x["state"] == "on" for x in self.r.access.values()), 108)

    def test_chk19_a_tender_with_35_sealed_bids(self):
        """35 bidders, one of whom sends a second bid: 36 boxes, 35 that count. The 36th bidder comes one second late. Bid i is 100,000 + 1,000 x i; the least is 101,000."""
        z = self.p.check_sealed; close = T0 + 10 * D; tid, parts = z.tender(self.m, "owner", "School roof", close, ["ama", "kofi", "esi"], now=T0); lock = lambda words: sealing.seal(words.encode(), bytes.fromhex(z.tenders[tid]["public"]))
        got = [z.bid(tid, f"b{i}", lock(f"b{i}: {100_000 + 1000 * i}"), T0 + i) for i in range(1, 36)]; again = z.bid(tid, "b9", lock("b9: 108500"), close - 1); self.assertEqual(z.bid(tid, "b36", lock("b36: 1"), close), {"refused": "closed"})
        self.assertNotIn("CheckCodeIssued", [e["type"] for e in self.p.c.store.since(self.m)])                                                                             # nobody hears that bids came
        with self.assertRaises(PermissionError): z.give(tid, "ama", parts["ama"]["kofi"], "kofi", close - 1)
        with self.assertRaises(PermissionError): z.give(tid, "eve", "00" * 32, "kofi", close)
        z.give(tid, "ama", parts["ama"]["kofi"], "kofi", close)
        with self.assertRaises(ValueError): z.give(tid, "kofi", parts["kofi"]["esi"], "ama", close)                                                                         # the wrong part opens nothing
        z.give(tid, "esi", parts["esi"]["ama"], "ama", close); show = z.give(tid, "ama", parts["ama"]["esi"], "esi", close + 60)
        self.assertEqual((len(show["rows"]), len(show["counts"])), (36, 35)); count = {show["bids"][b].split(":")[0]: int(show["bids"][b].split(": ")[1]) for b in show["counts"]}; self.assertEqual((min(count.values()), count["b9"], sum(count.values())), (101_000, 108_500, 4_129_500))      # 35 x 100,000 + 1,000 x 630 = 4,130,000, less 500
        self.assertEqual(Z.opening_problems(show, [*got, again]), []); self.assertEqual(self.c.check(got[3]["code"], {"file": Z.digest(got[3]["bid"], got[3]["box"], str(got[3]["at"]))}, now=close + 99)["result"], "passed")
        lost = {**show, "rows": show["rows"][1:]}; self.assertEqual(Z.opening_problems(lost, got), ["chain", f"receipt:{got[0]['bid']}"]); changed = {**show, "bids": {**show["bids"], got[4]["bid"]: "b5: 1"}}; self.assertEqual(Z.opening_problems(changed), [f"bid:{got[4]['bid']}"])


class Fees(Desk):
    def test_chk14_partner_fees_for_10000_checks_with_a_cap(self):
        """$1.20 + 10% = $1.32 a check. The cap of $10,000.00 lets 7,575 start (7,575 x 132 = 999,900; one more is 1,000,032); 2,425 wait for a yes.
        300 are never done by the partner and cost nothing: 9,700 x 120 = 1,164,000 + 9,700 x 12 = 116,400 = 1,280,400 cents."""
        self.p.billing.set_plan(self.m, "lynkcheck", "max"); self.k.set_cap(self.m, "owner", 1_000_000); self.p.shared.set_link(self.m, "check-acc", True, "boss")
        ids = [self.go(f"p{i}") for i in range(10_000)]; st = lambda c: self.k.cases[c]["steps"]["identity"]["state"]; self.assertEqual([st(c) for c in ids].count("needs_yes"), 2_425); self.assertEqual({st(c) for c in ids[:7_575]}, {"sent"})
        for i, c in enumerate(ids[:7_575]): self.answer(c, "not_done" if i % 25 == 0 and i < 7_500 else "passed")                                      # every 25th of 7,500 = 300
        self.assertEqual(self.k.spent(self.m, T0), 7_275 * 132); self.assertEqual([a["detail"]["cap_cents"] for a in self.of("AlertSent") if a["kind"] == "check_cap"], [1_000_000])                    # told once: 960,300 spent
        with self.assertRaises(PermissionError): self.k.approve_spend(self.m, "hr", "owner", ids[-1], T0)                                            # who asked does not approve the cost
        for c in ids[7_575:]: self.k.approve_spend(self.m, "mia", "manager", c, T0 + 90); self.answer(c)
        n = self.k.figures(self.m, "owner"); self.assertEqual((n["paid_checks"], n["partner_cents"], n["share_cents"], n["passed"], n["review"]), (9_700, 1_164_000, 116_400, 9_700, 300))
        run = lambda t: [r for r in self.p.flow.tick("daily", [self.m], now=t) if r["automation"] == "check-partner-fee"]; [r] = run(T0 + D); [b] = r["bills"]; self.assertEqual((r["checks"], r["price_cents"], r["share_cents"]), (9_700, 1_164_000, 116_400))
        self.assertEqual({k: self.p.books.bills[b][k] for k in ("total", "account", "state")}, {"total": 1_280_400, "account": "6100", "state": "draft"}); self.assertEqual(run(T0 + 2 * D), []); self.assertEqual({f["payer"] for f in self.k.fees}, {"business"})      # LynkOmni pays nothing

    def test_chk20_the_identity_partner_goes_down_at_midday(self):
        """1,000 checks under way, 400 answered by the first partner: 400 x 132 = 52,800. The other 600 move to the second at $1.10 + $0.11 = $1.21: 600 x 121 = 72,600. Together 125,400."""
        self.k.add_partner("second", "RW", {"identity": 110}); ids = [self.go(f"p{i}") for i in range(1_000)]; [self.answer(c) for c in ids[:400]]; old = {c: self.request(c) for c in ids[400:]}
        board = lambda: [(x["service"], x["state"]) for x in self.p.status.public_view()]; self.assertEqual(board(), []); self.assertEqual(self.k.partner_down("first", "RW", T0 + 100), 600); self.assertEqual(board(), [("LynkCheck", "monitoring")])
        self.assertEqual({self.k.partner_answer(r, "passed", now=T0 + 110) for r in old.values()}, {"late"}); self.assertEqual(len(self.k.fees), 400)                    # the first partner wakes up too late: nothing counts twice
        mid = {c: self.request(c) for c in ids[400:]}; self.k.partner_down("second", "RW", T0 + 200); self.assertEqual(board(), [("LynkCheck", "confirmed")]); self.assertEqual({self.k.cases[c]["steps"]["identity"]["state"] for c in ids[400:]}, {"queued"})
        self.assertEqual(self.k.partner_up("second", "RW", T0 + 300), 600); self.assertEqual({self.k.partner_answer(r, "passed", now=T0 + 310) for r in mid.values()}, {"late"}); [self.answer(c, now=T0 + 400) for c in ids[400:]]
        self.assertEqual((sum(self.state(c) == "passed" for c in ids), len(self.k.fees), sum(f["price"] + f["share"] for f in self.k.fees)), (1_000, 1_000, 125_400)); self.assertEqual(len({f["check"] for f in self.k.fees}), 1_000)
        self.assertEqual(board(), [("LynkCheck", "monitoring")]); self.k.partner_up("first", "RW", T0 + 500); self.assertEqual(board(), [("LynkCheck", "resolved")]); self.assertNotIn("first", self.p.status.public_view()[0]["title"])
        [a, b] = [x for x in self.of("AlertSent") if x["kind"] == "check_partner_slow"]; self.assertEqual((a["detail"], b["detail"]), ({"waiting": 0, "with_another": 600}, {"waiting": 600, "with_another": 0}))


if __name__ == "__main__": unittest.main()
