"""Johnny's LynkCheck tasks (blueprint 117.15). Every figure is worked by hand beside it; names and figures are invented."""
import unittest

from core import checkcodes as C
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


if __name__ == "__main__": unittest.main()
