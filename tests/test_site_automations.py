"""The website's two automations (build section 5): the plan finder and LynkAssist's answers to product questions.
Every expected figure is worked by hand in the comment beside it, from the locked prices (tests/test_price_lock.py)."""
import json
import os
import unittest
import uuid

from core import plan_finder as pf
from services import billing, site_automations as sa
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def load(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f: return json.load(f)
T0 = 1_797_000_000


class PlanFinder(unittest.TestCase):
    def test_the_bundle_of_four_beats_buying_the_four_apart(self):
        # 6.00 + 7.00 + 6.00 + 12.00 = 31.00 apart; the bundle is 21.00; 10.00 saved
        r = pf.find({"lynkacc": "plus", "lynkinv": "plus", "lynkcrm": "plus", "lynkstat": "plus"})
        self.assertEqual((r["separate_cents"], r["total_cents"], r["saves_cents"]), (3100, 2100, 1000))
        self.assertEqual([p["family"] for p in r["picks"]], ["lynkops"])

    def test_the_whole_suite_wins_once_the_till_joins(self):
        # the four (31.00) and the till at Plus (15.00) are 46.00 apart; bundle of four and the till 36.00; the suite 32.00
        r = pf.find({"lynkacc": "plus", "lynkinv": "plus", "lynkcrm": "plus", "lynkstat": "plus", "lynkpos": "plus"})
        self.assertEqual((r["separate_cents"], r["total_cents"]), (4600, 3200))
        self.assertEqual([p["family"] for p in r["picks"]], ["lynksuite"])
        ops = [o for o in r["options"] if (o["bundle"], o["tier"]) == ("lynkops", "plus")][0]
        self.assertEqual(ops["more_cents"], 400)                                      # 36.00 - 32.00

    def test_an_included_plan_is_never_paid_twice_and_the_highest_tier_wins(self):
        self.assertEqual(pf.find({"lynkpos": "pro", "lynkrewards": "plus"})["total_cents"], 3500)      # the till at Pro includes loyalty at Plus
        self.assertEqual(pf.find({"lynkpos": "pro", "lynkrewards": "max"})["total_cents"], 5700)       # 35.00 + 22.00: Max is above what is included
        r = pf.find({"lynkacc": "max", "lynkinv": "plus", "lynkcrm": "plus", "lynkstat": "plus"})
        self.assertEqual(r["total_cents"], 7000)                                      # 49.00 beside the bundle at 21.00

    def test_a_year_is_ten_months_and_free_needs_nothing(self):
        self.assertEqual(pf.find({"lynkacc": "plus"}, yearly=True)["total_cents"], 6000)               # 6.00 x 10
        r = pf.find({"lynkacc": "free", "lynkpos": "free"})
        self.assertEqual((r["picks"], r["total_cents"]), ([], 0))

    def test_what_is_not_sold_is_refused_never_guessed(self):
        r = pf.find({"lynksuite": "plus", "lynkacc": "gold", "nothing": "plus"})
        self.assertFalse(r["ok"]); self.assertEqual(len(r["problems"]), 3)

    def test_the_shared_cases_are_current(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("pfv", os.path.join(ROOT, "tools", "plan_finder_vectors.py")); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
        on_disk = load("contract", "vectors", "plan-finder.v1.json")
        self.assertEqual(json.loads(json.dumps(m.cases(), sort_keys=True)), on_disk, "run python3 tools/plan_finder_vectors.py")

    def test_no_money_is_a_float(self):
        r = pf.find({f: "max" for f in billing.SUITE_MEMBERS}, yearly=True)
        for k in ("total_cents", "separate_cents", "saves_cents"): self.assertIs(type(r[k]), int)
        self.assertTrue(all(type(p["cents"]) is int for p in r["picks"]))


class SalesQuestions(unittest.TestCase):
    def test_a_product_question_is_answered_from_the_registers(self):
        a = sa.answer("How much is LynkAcc?")
        self.assertEqual((a["kind"], a["family"], a["page"], a["from_cents"], a["free_plan"]), ("product", "lynkacc", "/accounting", 600, True))
        self.assertEqual(a["labelled"], "suggestion")
        self.assertEqual(sa.answer("what does invoicing cost")["family"], "lynkinv")              # by its plain word

    def test_a_question_in_another_language_matches_the_plain_word_of_that_language(self):
        fr = load("web", "names", "i18n", "fr.json")["texts"]["nm_acc"]
        self.assertEqual(sa.answer(f"Combien coûte {fr.lower()} ?", lang="fr")["family"], "lynkacc")

    def test_a_larger_buyer_is_handed_to_a_person_and_never_quoted_a_price(self):
        to = [a["address"] for g in load("catalog", "contacts.v1.json").values() if isinstance(g, list) for a in g if isinstance(a, dict) and a.get("shown_on") == "/enterprise"][0]
        for kw in ({"people": 250}, {"places": 10}, {}):
            q = "How much is LynkAcc?" if kw else "Do you have an Enterprise plan for LynkAcc?"
            a = sa.answer(q, **kw)
            self.assertEqual((a["kind"], a["to"], a["page"]), ("hand_over", to, "/enterprise"))
            self.assertNotIn("from_cents", a)
        self.assertEqual(sa.answer("How much is LynkAcc?", people=249, places=9)["kind"], "product")

    def test_two_products_or_none_are_not_guessed(self):
        self.assertEqual(sa.answer("LynkAcc or LynkInv?")["kind"], "not_sure")
        a = sa.answer("What is the weather?")
        self.assertEqual((a["kind"], a["next"]), ("not_sure", ["/faq", "/contact"]))

    def test_a_name_that_begins_another_is_not_mistaken_for_it(self):
        self.assertEqual(sa.answer("LynkAcademy for our school")["family"], "lynkacademy")           # LynkAcc is inside LynkAcademy

    def test_the_shared_cases_are_current(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("sav", os.path.join(ROOT, "tools", "sales_ask_vectors.py")); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
        self.assertEqual(json.loads(json.dumps(m.cases(), sort_keys=True)), load("contract", "vectors", "sales-ask.v1.json"), "run python3 tools/sales_ask_vectors.py")

    def test_the_engines_are_never_offered_as_products(self):
        for name in ("LynkMPay", "LynkCheckout", "LynkRecover"): self.assertEqual(sa.answer(f"How much is {name}?")["kind"], "not_sure")


class ApiPriceList(unittest.TestCase):
    def test_every_api_price_and_included_amount_has_its_row_on_the_pricing_page(self):
        import re
        src = open(os.path.join(ROOT, "ts", "src", "site.ts"), encoding="utf-8").read()
        rows = re.findall(r'\["([a-z0-9_]+_cents)", "(ws_ap_[a-z0-9]+)", "[a-z]+", "([a-z_]*)"\]', src)
        self.assertEqual(sorted(r[0] for r in rows), sorted(billing.API_PRICES), "a price in billing API_PRICES needs its row in ts/src/site.ts API_ROWS")
        self.assertEqual(sorted(r[2] for r in rows if r[2]), sorted(billing.API_FREE_MONTHLY))
        words = load("web", "emulators", "website", "strings.en.json")
        for _, label, _ in rows: self.assertIn(label, words)
        self.assertNotRegex(src[src.index("function apiPricesHtml"):src.index("/** The plan finder on the Pricing page")], r"\$\d")   # no price typed in the page

    def test_the_page_data_carries_billing_exactly(self):
        import sys
        sys.path.insert(0, os.path.join(ROOT, "web", "emulators"))
        import build_data
        api = build_data.site()["site"]["api"]
        self.assertEqual(api["prices"], billing.API_PRICES); self.assertEqual(api["free"], billing.API_FREE_MONTHLY)
        self.assertEqual(api["discount_bps"], billing.API_BUSINESS_DISCOUNT_BPS)
        self.assertIn(api["discount_tier"], billing.FAMILIES[api["family"]][2])
        self.assertTrue(all(type(v) is int for v in api["prices"].values()))


class MarketPages(unittest.TestCase):
    def test_the_share_of_a_delivery_fee_is_billing_s_and_never_typed(self):
        import sys
        sys.path.insert(0, os.path.join(ROOT, "web", "emulators"))
        import build_data
        site = build_data.site()["site"]
        self.assertEqual(site["deliveryShareBps"], billing.SERVICE_FEES["delivery_share_bps"])
        with open(os.path.join(ROOT, "ts", "src", "site.ts"), encoding="utf-8") as f: src = f.read()
        self.assertNotRegex(src[src.index("export function marketHtml"):src.index("export function supportHtml")], r"\d\s*%")
        self.assertIn("{percent}", load("web", "emulators", "website", "strings.en.json")["ws_dv_j4"])

    def test_every_kind_of_customer_has_its_own_page(self):
        pages = {p["path"] for p in load("catalog", "site.v1.json")["solutions"]["pages"]}
        for path in ("individuals", "companies", "organisations", "schools", "public-bodies", "large-organisations"): self.assertIn(f"/solutions/{path}", pages)


class PolicyAndDevicePages(unittest.TestCase):
    def test_every_kind_of_ad_in_the_register_has_its_words(self):
        words = load("web", "emulators", "website", "strings.en.json"); cats = load("catalog", "ads.v1.json")["categories"]
        for k in ("blocked", "age_sensitive", "regulated"):
            self.assertIn(f"ws_po_{k}", words)
            for c in cats[k]: self.assertIn(f"ws_po_cat_{c}", words, "a new kind of ad needs its words on the ad policy page")

    def test_the_device_page_checks_what_the_emulator_register_asks_for(self):
        import re, sys
        sys.path.insert(0, os.path.join(ROOT, "web", "emulators"))
        import build_data
        runs = build_data.site()["site"]["runs"]; words = load("web", "emulators", "website", "strings.en.json")
        self.assertEqual({r["id"] for r in runs}, {e["id"] for e in load("catalog", "emulators.v1.json")["emulators"] if not e["planned"]})
        for need in {o for r in runs for o in r["outputs"]} | {"remote_or_keys", "screen"}: self.assertIn(f"ws_wk_need_{need}", words)
        with open(os.path.join(ROOT, "ts", "src", "site.ts"), encoding="utf-8") as f: src = f.read()
        sides = [int(x) for x in re.findall(r"\w+: (\d+)", src[src.index("const DEV_SIDE"):].split("};")[0])]
        self.assertGreaterEqual(max(sides), max(r["min_short_side_px"] for r in runs)); self.assertEqual(sides, sorted(sides))


class VotePages(unittest.TestCase):
    PAGES = ("security", "demo", "verify", "directory", "oversight", "transparency")

    def test_the_numbers_come_from_the_registers(self):
        import sys
        sys.path.insert(0, os.path.join(ROOT, "web", "emulators"))
        import build_data
        v, reg = build_data.site()["site"]["vote"], load("catalog", "vote.v1.json")
        self.assertEqual(v["trustees"], [reg["trustees"]["min"], reg["trustees"]["max"]]); self.assertEqual(v["small"], reg["small_group_min"])
        self.assertIn(v["host"], [h["host"] for h in load("catalog", "addresses.v1.json")["hosts"]])
        paths = load("catalog", "addresses.v1.json")["website_paths"]; built = load("catalog", "site.v1.json")["built"]
        for p in self.PAGES: self.assertIn(f"/voting/{p}", paths); self.assertIn(f"/voting/{p}", built)

    def test_honest_words_in_every_language(self):
        never = load("catalog", "vote.v1.json")["honest_words"]["never"]
        d = os.path.join(ROOT, "web", "emulators", "website", "i18n")
        for f in sorted(os.listdir(d)):
            texts = load("web", "emulators", "website", "i18n", f)["texts"]
            for k, x in texts.items():
                if k.startswith("ws_vt_"):
                    for w in never: self.assertNotIn(w, x.lower(), f"{f} {k}")

    def test_nothing_that_does_not_exist_is_shown(self):
        words = load("web", "emulators", "website", "strings.en.json")
        self.assertIn("no public votes yet", words["ws_vt_dir_none"]); self.assertIn("not chosen yet", words["ws_vt_ov_none"]); self.assertIn("no report yet", words["ws_vt_tr_none"])


class AddressPages(unittest.TestCase):
    def test_every_product_has_its_pricing_page_in_the_sitemap_in_small_letters(self):
        import re
        with open(os.path.join(ROOT, "web", "site", "sitemap.xml"), encoding="utf-8") as f: xml = f.read()
        for p in load("catalog", "products.v1.json")["products"]:
            if p["page"].startswith("/"): self.assertIn(f"<loc>https://lynkomni.com{p['page']}/pricing</loc>", xml)
        locs = re.findall(r"<loc>([^<]+)</loc>", xml)
        self.assertEqual([x for x in locs if x != x.lower()], [], "every address is in small letters, the language folder too")
        self.assertEqual(len(locs), len(set(locs))); self.assertLess(len(locs), 50000, "one sitemap holds at most 50,000 addresses")
        self.assertFalse([x for x in locs if "/features/" in x], "feature pages are not for search until they have text of their own")

    def test_a_feature_never_shares_its_address_with_another(self):
        import sys
        sys.path.insert(0, os.path.join(ROOT, "web", "emulators"))
        import build_data
        for p in build_data.site()["site"]["products"]:
            keys = list(dict.fromkeys(k for d in p.get("features", []) for k, _ in d)); slugs = [k.replace("_", "-") for k in keys]
            self.assertEqual(len(slugs), len(set(slugs)), p["family"])


class FreeTools(unittest.TestCase):
    def test_every_tool_has_its_page_words_and_product(self):
        words = load("web", "emulators", "website", "strings.en.json"); paths = load("catalog", "addresses.v1.json")["website_paths"]
        fams = {p["family"] for p in load("catalog", "products.v1.json")["products"]}
        for x in load("catalog", "site.v1.json")["tools"]["list"]:
            self.assertIn(x["path"], paths); self.assertIn(x["family"], fams)
            for k in ("nav", "lead"): self.assertIn(f"ws_tl_{x['id']}_{k}", words)

    def test_the_sums_never_send_or_keep_anything(self):
        with open(os.path.join(ROOT, "ts", "src", "freetools.ts"), encoding="utf-8") as f: src = f.read()
        for w in ("fetch(", "localStorage", "keepValue", "parseFloat", "Math.round", "sendBeacon"): self.assertNotIn(w, src)


class IndustriesAndGlossary(unittest.TestCase):
    def test_every_page_and_word_comes_from_the_register(self):
        words = load("web", "emulators", "website", "strings.en.json"); paths = load("catalog", "addresses.v1.json")["website_paths"]; site = load("catalog", "site.v1.json")
        fams = {p["family"] for p in load("catalog", "products.v1.json")["products"]}
        for x in site["industries"]["pages"]:
            self.assertIn(f"/industries/{x['id']}", paths); self.assertIn(f"/industries/{x['id']}", site["built"]); self.assertTrue(set(x["families"]) <= fams)
            for k in (f"ws_ind_{x['id']}", f"ws_ind_{x['id']}_lead"): self.assertIn(k, words)
        for x in site["glossary"]["terms"]:
            self.assertIn(x["family"], fams)
            for k in (f"ws_gl_{x['id']}", f"ws_gl_{x['id']}_is"): self.assertIn(k, words)
        self.assertFalse({x["id"] for x in site["industries"]["pages"]} & {x["id"] for x in site["solutions"]["pages"]}, "one page for one search")

    def test_the_examples_are_right(self):
        words = load("web", "emulators", "website", "strings.en.json")      # buy at 80, sell at 100: 20 of 100 is 20%, 20 of 80 is 25%
        self.assertIn("20%", words["ws_gl_margin_is"]); self.assertIn("25%", words["ws_gl_markup_is"])


class FreeTemplates(unittest.TestCase):
    def test_every_template_has_its_page_words_and_product(self):
        words = load("web", "emulators", "website", "strings.en.json"); paths = load("catalog", "addresses.v1.json")["website_paths"]; site = load("catalog", "site.v1.json")
        fams = {p["family"] for p in load("catalog", "products.v1.json")["products"]}; own = {"delivery_note", "payslip", "timesheet"}
        for x in site["templates"]["list"]:
            self.assertIn(x["path"], paths); self.assertIn(x["path"], site["built"]); self.assertIn(x["family"], fams)
            pre = "ws_tp_" if x["id"] in own else "ws_gl_"
            for k in (pre + x["id"], f"{pre}{x['id']}_is"): self.assertIn(k, words)
            self.assertNotIn("tax invoice", words[pre + x["id"]].lower())

    def test_nothing_typed_is_sent_or_kept_and_no_sum_uses_floats(self):
        with open(os.path.join(ROOT, "ts", "src", "doctemplates.ts"), encoding="utf-8") as f: src = f.read()
        for w in ("fetch(", "localStorage", "keepValue", "parseFloat", "Math.round", "sendBeacon"): self.assertNotIn(w, src)


class OnLynkFlow(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None); self.p = Platform(); self.v = str(uuid.uuid4())

    def test_the_plan_finder_runs_from_the_pricing_page(self):
        ran = self.p.flow.user_action(self.v, "pricing", {"needs": {"lynkacc": "plus", "lynkinv": "plus", "lynkcrm": "plus", "lynkstat": "plus"}}, now=T0)
        self.assertEqual(len(ran), 1)
        self.assertEqual((ran[0]["automation"], ran[0]["level"], ran[0]["total_cents"], ran[0]["labelled"]), ("plan-finder", "inform", 2100, "suggestion"))

    def test_a_question_is_answered_and_its_words_are_never_kept(self):
        q = "How much is LynkAcc? My name is Sample Person."
        ran = self.p.flow.user_action(self.v, "chat", {"question": q}, now=T0)
        self.assertEqual((ran[0]["automation"], ran[0]["kind"], ran[0]["family"]), ("sales-questions", "product", "lynkacc"))
        log = json.dumps([dict(e) if not isinstance(e, dict) else e for e in self.p.flow.c.store.since(self.v)], default=str)
        self.assertNotIn("Sample Person", log); self.assertIn("question_sha256", log)

    def test_a_hand_over_writes_no_address_and_no_price_to_the_log(self):
        ran = self.p.flow.user_action(self.v, "chat", {"question": "LynkAcc for our group", "people": 5000}, now=T0)
        self.assertEqual(ran[0]["kind"], "hand_over"); self.assertNotIn("to", ran[0]); self.assertNotIn("from_cents", ran[0])

    def test_both_are_marked_built_in_the_register(self):
        reg = {a["id"]: a for a in load("catalog", "automations.v1.json")["automations"]}
        for aid in ("plan-finder", "sales-questions"):
            self.assertTrue(reg[aid]["implemented_by"]); self.assertEqual(reg[aid]["level"], "inform"); self.assertFalse(reg[aid]["customer_message"])


if __name__ == "__main__":
    unittest.main()
