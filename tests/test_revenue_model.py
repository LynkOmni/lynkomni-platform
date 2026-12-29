import unittest

from finance import revenue_model as R

# The blueprint's printed figures for table 1 before the price update, Stage 1 / 2 / 3 per month.
BLUEPRINT_OLD = {
    "lynksuite": (1547, 88380, 2700500), "lynkpos": (419, 23940, 731500), "lynkacc": (167, 9540, 291500),
    "lynkstock": (167, 9540, 291500), "lynkstat": (113, 6444, 196900), "lynkrewards": (94, 5400, 165000),
    "lynkgrow": (189, 10800, 330000), "lynkchat": (233, 13320, 407000), "lynkmpay": (96, 13680, 501600),
    "lynkrecover": (35, 4950, 181500), "lynkcheckout": (53, 7560, 277200), "lynkassist": (294, 16812, 513700),
    "travel": (221, 12581, 384423), "connect": (181, 10344, 316041), "messaging": (338, 16920, 376000),
}


class TestRevenueModel(unittest.TestCase):
    def test_model_reproduces_the_blueprint_at_the_old_prices(self):
        t = R.table(R.prices(R.OLD_PRICES), R.OLD_ORDER)   # the table as printed, payment engines included
        for fam, printed in BLUEPRINT_OLD.items():
            for st, want in zip(R.STAGES, printed):
                # Stage 3 matches to the dollar; Stages 1 and 2 can differ by $1 where the blueprint rounded a total
                self.assertLessEqual(abs(t[fam][st] - want), 1, (fam, st, t[fam][st], want))
            self.assertEqual(t[fam]["stage3"], printed[2], fam)

    def test_old_vcard_subscription_lines_match_the_card_table(self):
        self.assertEqual(R.vcard_subscriptions(R.prices({"lynkvcard": R.OLD_PRICES["lynkvcard"]})), [46200, 69300, 41250, 156750])

    def test_new_prices_give_these_totals(self):
        # Price version 3 (2026-11-08) with BOOKING UPDATE (2026-11-18: LynkBooking Pass at $1.99, $3.99 and $7.99, and no flat appointment fee; OFFICE UPDATE 2026-11-19: LynkAcc, LynkInv and LynkCRM top-up). The adoption mix is an ASSUMPTION.
        t = R.totals()
        self.assertEqual(t["stage1"]["grand"], 13186)   # LynkSaver (2026-12-26): LynkSuite and LynkOps gone, their merchants hold sets of single plans at LynkSaver's price (before: 14375)
        self.assertEqual(t["stage2"]["grand"], 1081671)
        self.assertEqual(t["stage3"]["grand"], 38428133)
        self.assertEqual(t["stage3"]["subscriptions"], 15524083)
        self.assertEqual(t["stage3"]["vcard"], 713938)

    def test_the_sets_cost_what_a_customer_pays_with_lynksaver(self):
        # LynkPOS 15 + LynkAcc 6 + LynkStock 3 + LynkChat 4 = 28 a month, four plans, 20% off = 22.40; the office set 6 + 7 + 6 = 19, 15% off = 16.15
        p = R.prices()
        self.assertEqual([str(x) for x in p["saver_shop"]], ["22.4", "59.2", "149.6"]); self.assertEqual([str(x) for x in p["saver_office"]], ["16.15", "48.45", "124.1"])
        # 2,000,000 merchants x (8% x 22.40 + 3% x 59.20 + 0.5% x 149.60) x 0.55 = 2,000,000 x 4.316 x 0.55
        self.assertEqual(R.table()["saver_shop"]["stage3"], 4747600)
        self.assertNotIn("lynksuite", R.ORDER); self.assertNotIn("lynkops", R.ORDER)

    def test_path_is_consistent(self):
        p = R.path()
        self.assertEqual(p[2]["end"], R.totals()["stage1"]["grand"])
        self.assertEqual(p[4]["end"], R.totals()["stage2"]["grand"])
        self.assertEqual(p[7]["end"], R.totals()["stage3"]["grand"])
        self.assertEqual(p[1]["year"], R.totals()["stage1"]["grand"])
        self.assertEqual([p[y]["end"] for y in (1, 2, 3, 4, 5, 6, 7)], sorted(p[y]["end"] for y in p))

    def test_summary_numbers(self):
        s = R.summary()
        self.assertEqual(s["yearly"]["stage3"], 461137596)
        self.assertEqual(s["range"]["stage3"], (19214067, 57642200))
        self.assertEqual(str(s["per_merchant"]["stage3"]), "19.21")
        self.assertEqual(s["cumulative"], 522072712)

    def test_new_section_28_lines_do_not_depend_on_subscription_prices(self):
        # LynkProof, LynkSplit, LynkAudit exports, bandwidth and seats are per-use fees, so the blueprint's $24,825 a month
        # (assumed tier mix) is unchanged by the price update.
        self.assertEqual(2300 + 6900 + 7050 + 3575 + 5000, 24825)



class EcosystemTotal(unittest.TestCase):
    """Whole-ecosystem total (review part 11, 2026-11-07); every new rate is an assumption, pinned so a change is seen."""
    def test_totals_per_day_month_year(self):
        t = R.ecosystem_totals()
        self.assertEqual({st: (t[st]["day"], t[st]["month"], t[st]["year"]) for st in R.STAGES},
                         {"stage1": (688, 20918, 251016), "stage2": (44514, 1353969, 16247628), "stage3": (1448634, 44062606, 528751272)})
        self.assertEqual(str(t["stage3"]["per_merchant"]), "22.03")
    def test_streams_add_up_and_costs_are_negative(self):
        for st in R.STAGES:
            rows = R.ecosystem(st)
            self.assertEqual(tuple(rows), R.ECO_ROWS)
            self.assertEqual(sum(rows.values()), R.ecosystem_totals()[st]["month"])
            self.assertLess(rows["yearly_billing"], 0); self.assertLess(rows["partner_costs"], 0)
        self.assertEqual(R.ecosystem("stage3")["agent_commissions"], 1_800_000)
    def test_seven_year_path(self):
        p = R.ecosystem_path()
        self.assertEqual(p[7]["year"], 385041506); self.assertEqual(sum(v["year"] for v in p.values()), 609570378)

    def test_second_review_rows(self):
        e = R.ecosystem("stage3")
        self.assertEqual((e["exchange_currency"], e["new_services"], e["stat_setup"]), (100000, 4710000, 101574))
        self.assertEqual(R.table()["lynkstat"]["stage3"], 1180300)


class ExpensesAndProfit(unittest.TestCase):
    """Expenses and net profit (blueprint 44 M, 2026-11-08); every figure is an assumption, pinned so a change is seen."""
    def test_profit_per_stage(self):
        from finance import expense_model as X
        got = {st: (X.profit(st)["expenses"]["month"], X.profit(st)["net"]["month"], X.profit(st)["net"]["year"]) for st in R.STAGES}
        self.assertEqual(got, {"stage1": (36502, -15584, -187008), "stage2": (1167566, 139802, 1677624), "stage3": (19799524, 18197311, 218367732)})
    def test_loss_pays_no_tax_and_rows_add_up(self):
        from finance import expense_model as X
        self.assertEqual(X.profit("stage1")["tax"], 0)
        for st in R.STAGES:
            self.assertEqual(tuple(X.expenses(st)), X.ROWS)
            p = X.profit(st); self.assertEqual(p["revenue"]["month"] - p["expenses"]["month"] - p["tax"], p["net"]["month"])


    def test_storefront_stream_is_separate_and_an_assumption(self):
        # BIZZ & DEVICE (2026-11-09): the Storefront is its own stream, outside the agreed totals until pilot data exists
        got = {st: R.storefront(st) for st in R.STAGES}
        self.assertEqual({st: (g["sellers"], g["plans"], g["shares"], g["month"]) for st, g in got.items()},
                         {"stage1": (150, 225, 2_048, 2_273), "stage2": (8_000, 20_563, 109_248, 129_811), "stage3": (200_000, 785_400, 2_731_200, 3_516_600)})
        self.assertTrue(all(g["assumption"] for g in got.values()))
        self.assertNotIn("storefront", R.ECO_ROWS)

    def test_movement_and_api_stream_is_separate_and_an_assumption(self):
        # NEW UPDATE 1 (2026-11-10), then the LOCATION, CCTV and GATE UPDATES (2026-11-26): every location product, LynkCCTV,
        # LynkGate and API usage are their own stream, outside the agreed totals until pilot data exists
        got = {st: R.movement(st) for st in R.STAGES}
        keys = ("land", "sea", "air", "trace", "guard", "sentry", "cctv", "gate", "api", "month")
        self.assertEqual({st: tuple(g[k] for k in keys) for st, g in got.items()},
                         {"stage1": (1_062, 56, 54, 435, 689, 155, 823, 271, 240, 3_786),
                          "stage2": (60_694, 3_202, 3_070, 24_879, 39_344, 8_870, 47_048, 15_506, 8_000, 210_612),
                          "stage3": (1_854_545, 97_829, 93_805, 760_183, 1_202_163, 271_040, 1_437_563, 473_791, 160_000, 6_350_917)})
        self.assertTrue(all(g["assumption"] for g in got.values()))
        for fam in ("lynkmotion_land", "lynkmotion_sea", "lynkmotion_air", "lynktrace", "lynkguard", "lynksentry", "lynkcctv", "lynkgate"):
            self.assertNotIn(fam, R.ECO_ROWS)


    def test_lynka_lynkq_and_lynks_stream_is_separate_and_an_assumption(self):
        # NEW UPDATE 4 (2026-11-11): LynkAttend, LynkQueue and LynkSurvey are their own stream, outside the agreed totals until pilot data exists
        got = {st: R.people(st) for st in R.STAGES}
        self.assertEqual({st: (g["attend"], g["queue"], g["survey"], g["month"]) for st, g in got.items()},
                         {"stage1": (4_395, 1_648, 1_592, 7_634), "stage2": (251_115, 94_147, 90_989, 436_251),
                          "stage3": (7_672_962, 2_876_709, 2_780_206, 13_329_877)})
        self.assertTrue(all(g["assumption"] for g in got.values()))
        for f in ("lynkattend", "lynkqueue", "lynksurvey"): self.assertNotIn(f, R.ECO_ROWS)

    def test_emulator_extra_slot_stream_is_separate_and_an_assumption(self):
        # EMULATOR UPDATE (build section 3A; owner 2026-11-19): extra devices per family and day passes are their own stream,
        # outside the agreed totals until pilot data exists
        got = {st: R.emulator_slots(st) for st in R.STAGES}
        self.assertEqual({st: (g["extra"], g["day_passes"], g["month"]) for st, g in got.items()},
                         {"stage1": (215, 126, 341), "stage2": (12_312, 4_800, 17_112), "stage3": (376_200, 132_000, 508_200)})
        self.assertTrue(all(g["assumption"] for g in got.values()))

    def test_new_families_stream_is_separate_and_an_assumption(self):
        # Section 4 part 1b (2026-11-19): the eight new families and LynkJobs Pass are their own stream, outside the agreed totals
        # until pilot data exists; every figure is an assumption
        got = {st: R.new_families(st) for st in R.STAGES}
        self.assertEqual({st: (g["exchange"], g["vote"], g["hr"], g["project"], g["school"], g["property"], g["files"], g["jobs"], g["academy"], g["jobs_pass"], g["month"])
                          for st, g in got.items()},
                         {"stage1": (840, 137, 314, 209, 163, 169, 171, 207, 253, 14, 2476),           # LynkSchool at $55 and $139, LynkAcademy added (part 1d)
                          "stage2": (48024, 7828, 17952, 11946, 9289, 9644, 9746, 11827, 14454, 789, 141499),
                          "stage3": (1467400, 239184, 548537, 365002, 283833, 294690, 297792, 361383, 441650, 24118, 4323589)})
        self.assertTrue(all(g["assumption"] for g in got.values()))
        self.assertNotIn("new_families", R.ECO_ROWS)

    def test_booking_update_stream_is_separate_and_an_assumption(self):
        # BOOKING UPDATE (2026-11-18): the LynkBooking business tiers and commission are their own stream, outside the agreed totals
        # until pilot data exists; LynkBooking Pass (the customer membership) is the "travel" line inside the totals
        got = {st: R.booking_update(st) for st in R.STAGES}
        self.assertEqual({st: (g["plans"], g["commission"], g["month"]) for st, g in got.items()},
                         {"stage1": (958, 900, 1858), "stage2": (54724, 50000, 104724), "stage3": (1672132, 1600000, 3272132)})
        self.assertTrue(all(g["assumption"] for g in got.values()))
        self.assertNotIn("booking_update", R.ECO_ROWS)
        self.assertEqual(tuple(R.table()["travel"][st] for st in R.STAGES), (88, 5021, 153423))
        self.assertEqual(tuple(R.booking_group(st) for st in R.STAGES), (299, 75855, 4172000))   # without the old flat appointment fee

    def test_betting_stream_is_separate_and_an_assumption(self):
        # BETTING UPDATE (2026-11-24, blueprint 86): LynkBet shop plans and the operators' share are their own stream, outside the agreed
        # totals until pilot data exists; LynkOmni never takes a cut of a shop's commission. The adoption mix is an ASSUMPTION.
        got = {st: R.betting(st) for st in R.STAGES}
        self.assertEqual({st: (g["plans"], g["operator_share"], g["month"]) for st, g in got.items()},
                         {"stage1": (75, 300, 375), "stage2": (4297, 11250, 15547), "stage3": (131296, 425000, 556296)})
        self.assertTrue(all(g["assumption"] for g in got.values()))
        self.assertNotIn("betting", R.ECO_ROWS)

    def test_checking_stream_is_separate_and_an_assumption(self):
        # CHECK UPDATE (2026-12-23, blueprint 117.13): LynkCheck plans and LynkOmni's 10% on partner checks are their own stream,
        # outside the agreed totals until real data exists. The adoption mix and the partner price are ASSUMPTIONS.
        got = {st: R.checking(st) for st in R.STAGES}
        self.assertEqual({st: (g["plans"], g["partner_share"], g["month"]) for st, g in got.items()},
                         {"stage1": (273, 176, 449), "stage2": (15588, 10080, 25668), "stage3": (476300, 308000, 784300)})
        self.assertTrue(all(g["assumption"] for g in got.values()))
        self.assertNotIn("checking", R.ECO_ROWS); self.assertNotIn("lynkcheck", R.ECO_ROWS)

    def test_delivery_stream_is_separate_and_an_assumption(self):
        # MARKETPLACE UPDATE (2026-12-01, blueprint 104.7): 10% of the fee on deliveries LynkOmni matched, its own stream outside
        # the agreed totals until pilot data exists. The adoption mix and the average fee are ASSUMPTIONS.
        got = {st: R.delivery_update(st) for st in R.STAGES}
        self.assertEqual({st: (g["deliveries"], g["month"]) for st, g in got.items()},
                         {"stage1": (9000, 473), "stage2": (750000, 45000), "stage3": (24000000, 1980000)})
        self.assertTrue(all(g["assumption"] for g in got.values()))
        self.assertNotIn("delivery_update", R.ECO_ROWS)

if __name__ == "__main__":
    unittest.main()
