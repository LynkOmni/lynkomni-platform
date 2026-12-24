"""Readable item addresses (build table 110.9): any script in plain Latin letters, at most 60 characters, and the id decides."""
import json, os, unittest
from core.readable import MOST, item_id, readable
from tests.test_market_care import Care, T0
from services import translation

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Names(unittest.TestCase):
    def test_every_script_reads_in_latin_letters(self):
        for name, out in (("Рис 1 кг", "ris-1-kg"), ("Crème brûlée, 2 kg", "creme-brulee-2-kg"), ("大米 5公斤", "dami-5gongjin"), ("쌀", "ssal"), ("ข้าว", "khaw"), ("ሩዝ", "ruz"), ("Straße & Co", "strasse-co"), ("!!!", ""), ("", ""), (None, "")): self.assertEqual(readable(name), out, name)
        for lang in translation.languages():
            with open(os.path.join(ROOT, "web", "pos", *(("strings.en.json",) if lang == "en" else ("i18n", f"{lang}.json"))), encoding="utf-8") as f: w = json.load(f)
            for k in ("p_rice", "p_oil", "p_soap"): self.assertRegex(readable(w.get("texts", w)[k]), r"^[a-z0-9]+(-[a-z0-9]+)*$", f"{lang} {k}")

    def test_never_too_long_and_never_half_a_word(self):
        self.assertEqual(readable("a very long name that goes on and on and on until sixty letters are passed"), "a-very-long-name-that-goes-on-and-on-and-on-until-sixty"); self.assertEqual(len(readable("A" * 90)), MOST)
        self.assertEqual(readable("b" * 60 + " c"), "b" * 60)

    def test_the_id_is_read_in_any_case_and_nothing_else_passes(self):
        self.assertEqual(item_id("ris-1-kg-lolst-7710-7148-3826"), "LOLST-7710-7148-3826")
        for bad in ("rice", "LOLST-7710-7148", "a_b-LOLST-7710-7148-3826", "<b>-LOLST-7710-7148-3826"): self.assertIsNone(item_id(bad), bad)


class Addresses(Care):
    def test_an_old_name_a_wrong_shop_or_small_letters_lead_to_todays_address(self):
        k = self.k
        with self.assertRaises(ValueError): k.address(self.rice)
        self.p.business.take_username(self.m, "mamas.kitchen", now=T0); old = k.address(self.rice); self.assertEqual(old, f"/mamas.kitchen/pantry/rice-{self.rice}"); self.assertEqual(k.at_address(old), {"listing": self.rice})
        k.put(self.m, "Rice, long grain", "pantry", 30000, on_hand_milli=9000, listing=self.rice, now=T0); new = f"/mamas.kitchen/pantry/rice-long-grain-{self.rice}"
        for p in (old, f"/mamas.kitchen/pantry/{self.rice}", f"/someone.else/drinks/rice-long-grain-{self.rice}", new.lower()): self.assertEqual(k.at_address(p), {"moved": new}, p)
        self.assertEqual(k.at_address(new + "?step=picture"), {"listing": self.rice}); k.take_down(self.m, self.rice); self.assertEqual(k.at_address(new), {"gone": self.rice})
        for p in ("/mamas.kitchen/pantry/rice", "/mamas.kitchen/pantry/rice-LOLST-0000-0000-0000", "/", "/a/b"): self.assertIsNone(k.at_address(p), p)


for _n in [n for n in dir(Care) if n.startswith("test_") and n not in vars(Addresses)]: setattr(Addresses, _n, None)          # they run in tests/test_market_care.py
