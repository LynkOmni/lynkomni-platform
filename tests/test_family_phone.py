"""My family and my home on a basic phone: the menu (core/channels.py fam_*) on the cloud's own answers (services/family_phone.py; section 9B)."""
import json, os, unittest, uuid
from unittest import mock

from core import channels as C

NOW, TODAY = 1_794_200_000, "2026-11-09"
EN = {k: v for f in ("web/pos", "web/shell", "web/emulators/button-phone") for k, v in json.load(open(f"{f}/strings.en.json", encoding="utf-8")).items()}
NAMES = {"card": "Report card", "work": "Homework", "pay": "Pay", "report": "Report a problem", "repairs": "My repairs", "yes": "Yes"}


class Words(dict):
    def __missing__(self, k): return k


class FamilyPhone(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        old = mock.patch.dict(os.environ, {"LYNK_MODE": "sandbox"}); old.start(); self.addCleanup(old.stop)
        self.p = Platform(); self.f = self.p.family_phone; self.m, self.h = str(uuid.uuid4()), str(uuid.uuid4())
        for m, n in ((self.m, "School"), (self.h, "House")): self.p.business.create(m, n, "shop", "XX", "USD", now=NOW)
        for who, limit in (("mum", "none"), ("dad", "no_records"), ("out", "no_contact")):
            self.p.school.guardian(self.m, "ana", who, limit); self.f.put(self.m, "learner", "ana", who, "Ana")
            self.f.say(self.m, "learner", "ana", who, owed=4000, due="2026-11-30", day="late", on=TODAY, card=74)
        self.f.put(self.h, "home", "a1", "mum", "River House A1"); self.f.say(self.h, "home", "a1", "mum", owed=90000, due="2026-12-01")

    def ctx(self, who, today=TODAY):
        return self.f.context(who, today, Words(), NAMES, lambda t: {"1357": "ok", "8642": "duress"}.get(t, "wrong"), lambda n, c: f"{c} {n // 100}.{n % 100:02d}", lambda d: d)

    def go(self, who, *typed, today=TODAY, session="s1"):
        ctx, st, out = self.ctx(who, today), C.fam_start(), []
        for t in typed:
            st, _, act = C.fam_step(st, t, ctx)
            if act: out.append(self.f.act(who, act, session, now=NOW))
        page = C.fam_page(st, ctx); self.assertLessEqual(len(C.render(page, EN)), C.USSD_MAX, page)
        return page, out

    def names(self, page): return [v["name"] for k, v in page if k == "ch_s_choice"]

    def test_a_day_a_card_and_a_bill_each_to_the_right_person(self):
        self.assertEqual(self.names(self.go("mum", "1357")[0]), ["Ana", "River House A1"])
        page, _ = self.go("mum", "1357", "1"); self.assertEqual(page[:2], [("fp_day_late", {"name": "Ana"}), ("fp_owed", {"amount": "USD 40.00", "day": "2026-11-30"})]); self.assertEqual(self.names(page), ["Report card", "Pay"])
        self.assertEqual(self.go("mum", "1357", "1", "1")[0][0], ("fp_card", {"name": "Ana", "n": 74}))
        page, _ = self.go("dad", "1357", "1"); self.assertEqual(page[0][0], "fp_day_none"); self.assertEqual(self.names(page), ["Pay"])     # no records: the bill only
        for who in ("out", "stranger"): self.assertEqual(self.go(who, "1357")[0][0][0], "fp_none", who)
        self.assertEqual(self.go("mum", "1357", "1", today="2026-11-10")[0][0][0], "fp_day_none", "yesterday's register is not today's")
        with self.assertRaises(PermissionError): self.f.act("stranger", {"pay": f"{self.h}|home|a1|mum"}, "x", now=NOW)

    def test_nothing_before_the_pin_and_a_duress_pin_shows_an_empty_list(self):
        self.assertEqual(self.go("mum")[0][0][0], "ppl_door_pin"); self.assertEqual(self.go("mum", "0000")[0][0][0], "bp_wrong_pin")
        page, out = self.go("mum", "8642", "1"); self.assertEqual((page[0][0], out), ("fp_none", [{"duress": True}]))

    def test_paying_asks_once_and_only_the_provider_lowers_the_bill(self):
        key = f"{self.h}|home|a1|mum"
        (one,), (two,) = self.go("mum", "1357", "2", "1", "1")[1], [self.f.act("mum", {"pay": key}, "s2", now=NOW)]; self.assertEqual(one, two)
        page, _ = self.go("mum", "1357", "2"); self.assertEqual(page[1][1]["amount"], "USD 900.00"); self.assertNotIn("Pay", self.names(page))        # on its way: not asked twice
        self.p.checkout.provider_answer(one["pay"], False, "declined", now=NOW); self.assertIn("Pay", self.names(self.go("mum", "1357", "2")[0]))
        three = self.f.act("mum", {"pay": key}, "s3", now=NOW)["pay"]; self.assertNotEqual(three, one["pay"])
        for _ in range(2): self.p.checkout.provider_answer(three, True, now=NOW)
        self.assertEqual(self.go("mum", "1357", "2")[0][1], ("fp_nothing", {}))
        with self.assertRaises(ValueError): self.f.act("mum", {"pay": key}, "s4", now=NOW)

    def test_where_no_provider_is_signed_the_bill_is_told_and_nothing_is_asked(self):
        with mock.patch.dict(os.environ, {"LYNK_MODE": "production"}):
            page, _ = self.go("mum", "1357", "2"); self.assertEqual(page[1][0], "fp_owed"); self.assertEqual(self.names(page), ["Report a problem"])

    def test_a_repair_reaches_the_landlord_once_and_only_its_teller_follows_it(self):
        self.p.property.carer(self.h, "a1", "ann", way="sms"); self.f.put(self.h, "home", "a1", "dad", "River House A1")
        typed = ("1357", "2", "2", "1", "1")                                                              # gas is first: danger before everything
        page, out = self.go("mum", *typed); self.assertEqual(page, [("fp_sent", {})]); self.assertEqual(self.go("mum", *typed)[1], out)
        told = [e["payload"] for e in self.p.c.store.of(self.h, "HomeRepairTold")]; self.assertEqual([(t["to"], t["kind"], t["haste"], t["held_until"]) for t in told], [("ann", "gas", "urgent", None)])
        self.p.property.move(self.h, out[0]["report"], "given"); self.assertEqual(self.names(self.go("mum", "1357", "2", "3")[0]), ["gas: given"])
        self.assertNotIn("My repairs", self.names(self.go("dad", "1357", "2")[0]))
        self.assertIn(("fp_danger", {}), self.go("mum", "1357", "2", "2", "1")[0]); self.assertNotIn(("fp_danger", {}), self.go("mum", "1357", "2", "2", "9", "2")[0])

    def test_homework_with_its_lesson_is_read_page_by_page_and_never_to_a_guardian_without_records(self):
        text = "A half is one of two equal parts of a whole. " * 5
        for who in ("mum", "dad"): self.f.say(self.m, "learner", "ana", who, work=[["Fractions", text]])
        self.assertEqual(self.names(self.go("mum", "1357", "1")[0]), ["Report card", "Homework", "Pay"]); self.assertEqual(self.names(self.go("dad", "1357", "1")[0]), ["Pay"])
        pages = C.fam_pages(text); self.assertEqual(" ".join(pages), text.strip()); self.assertGreater(len(pages), 1)
        for i in range(len(pages)):
            page, _ = self.go("mum", "1357", "1", "2", "1", *["9"] * i); self.assertEqual(page[0], ("fp_words", {"text": pages[i]})); self.assertEqual(any(k == "ch_more" for k, _ in page), i + 1 < len(pages))
        with self.assertRaises(ValueError): self.f.say(self.m, "learner", "ana", "mum", work=[["Fractions", ""]])

    def test_no_event_holds_a_name_and_a_line_taken_off_is_gone(self):
        self.go("mum", "1357", "2", "1", "1"); self.go("mum", "1357", "2", "1", "1")
        text = json.dumps([[e["payload"] for e in self.p.c.store.since(m, 0)] for m in (self.m, self.h)]); self.assertNotIn("River House", text); self.assertNotIn("Ana", text)
        self.f.put(self.h, "home", "a1", "mum", ""); self.assertEqual(self.names(self.go("mum", "1357")[0]), ["Ana"])
        for bad in ({"owed": 1.5}, {"owed": 5, "due": None}, {"card": 101}, {"day": "sick"}, {"name": "x"}):
            with self.assertRaises(ValueError): self.f.say(self.m, "learner", "ana", "mum", **bad)


if __name__ == "__main__":
    unittest.main()
