"""LynkRian Zap on a business's own records: a price, a stock figure or a debt, in every finished language, and never a guess."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_records as R  # noqa: E402
from tools import rian_plans_vectors as PV, rian_records_vectors as V  # noqa: E402


class RianRecords(unittest.TestCase):
    def test_files_are_current(self):
        self.assertEqual(0, subprocess.run([sys.executable, "tools/rian_records_vectors.py", "--check"], cwd=ROOT).returncode)

    def test_questions_as_people_type_them(self):
        for lang, asked in V.ASKED.items():
            for q, want in asked:
                self.assertEqual(want, R.find(q, V.words(lang), V.RECORDS), (lang, q))

    def test_where_is_my_order(self):
        for q, want in V.ASKED_WAITS:
            self.assertEqual(None if want is None else [["where", i] for i in want], R.find(q, V.words("en"), V.WAITS), q)
        import json
        for lang in PV.langs():                                                # the plain question of every language: its own word for an order beside a word that asks
            with open(os.path.join(ROOT, "web", "tracking", "strings.en.json" if lang == "en" else os.path.join("i18n", lang + ".json")), encoding="utf-8") as f:
                d = json.load(f)
            w, order = V.words(lang), d.get("texts", d)["trk_k_order"]
            for ask in w["rn_rq_where"].split(", ")[:2]:
                self.assertEqual([["where", "o"]], R.find(f"{ask} {order}?", w, [["track", "o", f"{order} · Umoja Shop {w['rn_rq_parcel']}"], ["track", "r", "Xyz · City"]]), (lang, ask, order))

    def test_every_language_asks_for_exactly_the_right_thing(self):
        for lang in PV.langs():
            w = V.words(lang)
            for k, (name, i) in V.OF.items():
                self.assertEqual([[k, i]], R.find(w[f"rn_rx_{k}"].replace("{name}", name), w, V.RECORDS), (lang, k))

    def test_what_the_business_itself_owes_is_never_answered_with_what_it_is_owed(self):
        for lang in PV.langs():
            w = V.words(lang)
            for said in w["rn_rq_not"].split(", "):
                self.assertIsNone(R.find(said + " Contoso", w, V.RECORDS), (lang, said))

    def test_too_many_answers_are_none(self):
        self.assertIsNone(R.find("price of rice", V.words("en"), [["item", str(n), f"Rice {n} kg"] for n in range(6)]))
        self.assertEqual(5, len(R.find("price of rice", V.words("en"), [["item", str(n), f"Rice {n} kg"] for n in range(5)])))
        self.assertIsNone(R.find("price of rice", V.words("en"), []))

    def test_a_profit_without_costs_is_doubted_in_every_language(self):
        from core import rian_chat as C
        for lang in PV.langs():
            w = PV.words(lang)
            for gain in w["rn_rq_gain"].split(", "):
                for cost in [None, *w["rn_rq_costs"].split(", ")]:
                    chat = C.new_chat("c", "ama", "2026-12-26")
                    C.say(chat, gain + "?", "2026-12-26", True)
                    records = [{"name": "Records", "text": "Rice 28,000 RWF" + (f" ({cost} 24,000 RWF)" if cost else "")}]
                    self.assertEqual(None if cost else "no_costs", C.doubt(chat, w["rn_rq_gain"], w["rn_rq_costs"], records), (lang, gain, cost))

    def test_one_product_sold(self):
        got = {q: r and r["items"] for lang, q, r in json.loads(V.files()["contract/vectors/rian-records.v1.json"])["sold"]}
        self.assertEqual(["r5", "r25"], got["How much rice did we sell last week?"])
        self.assertEqual([None] * 7, [got[q] for q in V.SOLD["en"] if q in ("How much sugar did we sell?", "How much did we sell last week?", "How much did we sell to Contoso last week?", "sugar traders sales last week", "costs of sugar last week", "How much flour did we sell last week?", "sales of 5 last week")])
        self.assertTrue(all(v for q, v in got.items() if q not in V.SOLD["en"]), got)

    def test_profit_and_comparing(self):
        v = json.loads(V.files()["contract/vectors/rian-records.v1.json"])
        no = {"How many bread did we make last week?", "How much did we sell last week?", "profit", "profit from Contoso last week", "profit after costs last month",
              "Did we sell more last month?", "Did we sell more than Contoso last month?", "Are sales this month better than last week?", "Is rice more than sugar?"}
        for kind in ("gain", "than"):
            for lang, q, r in v[kind]:
                self.assertEqual(q not in no, bool(r), (kind, lang, q))
        for lang in PV.langs():                                              # each language's own word for profit, for each time
            w = V.words(lang)
            for x in w["rn_rq_gain"].split(", "):
                q = f'{x} {w["rn_rq_last_month"].split(", ")[0]}'
                self.assertEqual({"from": "2026-11-01", "to": "2026-11-30"}, R.gain_asked(q, w, "2026-12-26"), (lang, q))

    def test_what_everyone_owes(self):
        got = {q: r for lang, q, r in json.loads(V.files()["contract/vectors/rian-records.v1.json"])["owed"]}
        self.assertEqual({"How much do we owe in total?", "What does Contoso owe?", "late", "Which orders are late?", "What do all customers owe since May?"}, {q for q, r in got.items() if not r})
        for lang in PV.langs():
            w = V.words(lang)
            for x in w["rn_rq_late"].split(", "):
                self.assertTrue(any(R.owed_asked(f"{x} {y}", w) for y in w["rn_rq_all"].split(", ")), (lang, x))
            for x in w["rn_rq_not"].split(", "):                             # what the business itself owes is never told as what others owe
                self.assertFalse(any(R.owed_asked(f"{x} {y}", w) for y in w["rn_rq_all"].split(", ")), (lang, x))

    def test_best_sellers(self):
        got = {q: bool(r) for lang, q, r in json.loads(V.files()["contract/vectors/rian-records.v1.json"])["top"]}
        no = {"best supplier last week", "What did we sell most?", "How much did we sell last week?", "most expensive sales last week"}
        self.assertEqual({q: q not in no for q in got}, got)
        for lang in PV.langs():                                              # every language's own words for it, beside its own word for sales
            w = V.words(lang)
            for x in w["rn_rq_top"].split(", "):
                q = f'{x} {w["rn_rq_sold"].split(", ")[-1]} {w["rn_rq_last_month"].split(", ")[0]}'
                if len(x) > 2:
                    self.assertTrue(R.top_asked(q, w, "2026-12-26") or R.day_asked(q, w, "2026-12-26"), (lang, q))

    def test_the_sales_of_a_day(self):
        got = {q: R.day_asked(q, V.words("en"), "2026-12-26") for q in V.DAYS["en"]}
        one, span = (lambda k, d: (k, d, d)), (lambda k, a, b: (k, a, b))
        self.assertEqual([one("sales", "2026-12-25"), one("sales", "2026-12-21"), one("costs", "2026-12-25"), one("sales", "2026-12-26"), None, None, None, None, one("sales", "2026-12-19"),
                          span("sales", "2026-12-14", "2026-12-20"), span("costs", "2026-11-01", "2026-11-30"), span("sales", "2026-12-01", "2026-12-26"), span("sales", "2026-12-21", "2026-12-26"),
                          span("sales", "2026-11-01", "2026-11-30"), span("costs", "2026-12-01", "2026-12-26"), None, None, None, None, None], [x and (x["what"], x["from"], x["to"]) for x in got.values()])
        self.assertEqual("2026-01-31", R.day_asked("sales last month", V.words("en"), "2026-02-01")["to"])
        self.assertEqual({"what": "sales", "from": "2025-12-01", "to": "2025-12-31"}, R.day_asked("sales in December", V.words("en"), "2026-01-15"))
        for lang, qs in V.DAYS.items():
            if lang != "en":
                for q in qs:
                    self.assertEqual("sales", (R.day_asked(q, V.words(lang), "2026-12-26") or {}).get("what"), (lang, q))
