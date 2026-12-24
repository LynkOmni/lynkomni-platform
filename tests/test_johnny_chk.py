"""Johnny's LynkCheck tasks (blueprint 117.15). Every figure is worked by hand beside it; names and figures are invented."""
import unittest

from core import checkcodes as C
from core import checkcases as K
from tests.test_check_cases import Desk
from tests.test_check_codes import D, T0, Shop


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
        self.assertEqual(self.k.see(self.m, "r", "reviewer", ids[6], now=T0)["signs"], ["recent_sim_change", "shared_device", "shared_face"]); o = self.shop("other.bank", "Other Bank"); self.assertNotEqual(self.k.mark(o, "one phone"), self.k.mark(self.m, "one phone")); self.assertEqual(self.k.together(o, "owner"), [])


if __name__ == "__main__": unittest.main()
