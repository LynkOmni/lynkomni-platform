"""Suggested connections (owner, locked 2026-12-16; catalog/suggest.v1.json, master blueprint section 113)."""
import json
import unittest
from pathlib import Path

from core import suggest as S
from services import billing

ROOT = Path(__file__).resolve().parents[1]
VEC = json.loads((ROOT / "contract/vectors/suggest.v1.json").read_text(encoding="utf-8"))
GEN = (ROOT / "ts/src/suggest.generated.ts").read_text(encoding="utf-8")


class Suggest(unittest.TestCase):
    def test_all_32_improvements_are_locked(self):
        self.assertEqual(len(S.REG["improvements"]), 32)
        for i, line in enumerate(S.REG["improvements"], 1):
            self.assertTrue(line.startswith(f"{i} "), line)

    def test_only_real_links_between_products(self):
        conn = {l["id"] for l in json.loads((ROOT / "catalog/connections.v1.json").read_text())["links"]}
        for l in S.LINKS:
            self.assertIn(l["id"], conn)
            self.assertIn(l["to"], billing.FAMILIES)
            self.assertNotIn(l["to"], billing.ENGINES, "the payment engines are internal and never suggested")
        self.assertGreater(len(S.LINKS), 50)

    def test_betting_is_never_suggested(self):
        for l in S.LINKS:
            self.assertNotIn("lynkbet", (l["from"], l["to"]))

    def test_every_product_with_a_link_can_be_reached(self):
        reached = {l["from"] for l in S.LINKS} | {l["to"] for l in S.LINKS}
        self.assertGreaterEqual(len(reached & set(billing.FAMILIES)), 25)

    def test_quiet_and_safe_by_default(self):
        caps = S.REG["caps"]
        self.assertEqual((caps["per_day"], caps["per_week"], caps["decline_limit"]), (1, 3, 2))
        for screen in ("payment", "refund", "void", "cash_count", "pin", "sign_in", "signature", "ballot", "fiscal"):
            self.assertIn(screen, S.REG["protected_screens"])
            self.assertEqual(S.may_show({"moment": "after_save", "screen": screen, "role": "owner"}), "protected")
        for who in ("child", "pupil", "customer_screen"):
            self.assertEqual(S.may_show({"moment": "after_save", "audience": who, "role": "owner"}), "audience")
        self.assertEqual(S.may_show({"moment": "typing", "role": "owner"}), "moment")
        self.assertEqual(S.may_show({"moment": "after_save", "role": "owner", "shown_today": 1}), "cap")
        self.assertEqual(S.may_show({"moment": "asked", "role": "owner", "shown_today": 1}), "yes")
        self.assertEqual(S.may_show({"moment": "after_save", "role": "cashier"}), "send_to_owner")

    def test_one_off_actions_never_trigger_a_card(self):
        self.assertEqual(S.candidates("lynkinv", set(), {"inv-acc": S.REG["caps"]["min_pattern"] - 1}), [])
        self.assertTrue(S.candidates("lynkinv", set(), {}, moment="first_open"))

    def test_in_plan_first_then_value(self):
        cards = S.candidates("lynkinv", set(), {"inv-acc": 9, "crm-inv": 4}, {"lynkcrm"})
        self.assertEqual(cards[0]["to"], "lynkcrm")
        cards = S.candidates("lynkinv", set(), {"inv-acc": 9, "crm-inv": 4})
        self.assertEqual(cards[0]["to"], "lynkacc")

    def test_turned_down_twice_is_never_again_unless_asked(self):
        st = S.choose({}, "lynkacc", "not_now")
        st = S.choose(st, "lynkacc", "not_now")
        ctx = {"moment": "after_save", "role": "owner"}
        card, _ = S.pick("lynkinv", ctx, set(), {"inv-acc": 9}, state=st)
        self.assertIsNone(card)
        card, _ = S.pick("lynkinv", dict(ctx, moment="asked"), set(), {"inv-acc": 9}, state=st)
        self.assertEqual(card["to"], "lynkacc")

    def test_fits_the_kind_of_workspace(self):
        self.assertFalse(S.fits("lynkschool", "business"))
        self.assertTrue(S.fits("lynkschool", "school"))
        first = [c["to"] for c in S.candidates("lynkinv", set(), {}, moment="first_open", kind="business")]
        self.assertNotIn("lynkschool", first)
        self.assertTrue(set(first) <= set(S.KIND_SUGGESTED["business"]))

    def test_reports_hide_small_groups(self):
        rows = [{"link": "inv-acc", "choice": "try"}] * 4 + [{"link": "crm-inv", "choice": "try"}] * 5
        self.assertEqual(S.report(rows), {"crm-inv:try": 5})

    def test_not_adverts(self):
        ads = (ROOT / "catalog/ads.v1.json").read_text(encoding="utf-8")
        self.assertNotIn("suggest", json.loads(ads).get("places", {}) if isinstance(json.loads(ads).get("places"), dict) else [])
        self.assertIn("ads.v1.json does not apply", S.REG["not_adverts"])

    def test_vectors_are_current(self):
        for c in VEC["candidates"]:
            self.assertEqual(S.candidates(c["service"], set(c["on"]), c["counts"], set(c["in_plan"]), c["moment"], c["kind"]), c["out"])
        for c in VEC["gates"]:
            self.assertEqual(S.may_show(c["ctx"]), c["out"])
        self.assertIn(json.dumps(S.REG, ensure_ascii=False), GEN, "run python3 tools/suggest_vectors.py")

    def test_rule_for_every_service(self):
        uni = json.loads((ROOT / "catalog/universal.v1.json").read_text(encoding="utf-8"))
        self.assertIn("suggest_connected", {r["id"] for r in uni["everywhere"]})


if __name__ == "__main__":
    unittest.main()
