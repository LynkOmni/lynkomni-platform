"""Full translation testing (owner 2026-12-10, master blueprint 111.4; catalog/translation-quality.v1.json).

No native-speaker review, now or later, for every interface language and every country: each language is translated by the system
and passes eleven checks. This test keeps the register whole, runs the quick automatic checks on every pack of every language,
checks that every kept record still matches the texts it checked, that a language not yet fully tested is due in a real build
section, that the records cannot be faked or kept while an automatic check fails, and that native-speaker review is gone."""
import json, os, shutil, tempfile, unittest

from core import build_sections as b
from core import translation_quality as q

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Register(unittest.TestCase):
    def test_the_eleven_checks(self):
        ids = [c["id"] for c in q.REGISTER["checks"]]
        self.assertEqual(len(ids), 11)
        self.assertEqual(len(set(ids)), 11)
        for c in q.REGISTER["checks"]:
            self.assertIn(c["how"], ("automatic", "recorded"), c["id"])
            self.assertTrue(c["name"] and c["what"], c["id"])
        self.assertEqual(sorted(q.RECORDED), ["counts", "crucial", "glossary", "meaning", "two_passes", "voice"])

    def test_lists_are_filled(self):
        for key in ("glossary_terms", "count_placeholders", "crucial_words"):
            self.assertTrue(q.REGISTER[key], key)
            self.assertEqual(len(set(q.REGISTER[key])), len(q.REGISTER[key]), key)

    def test_crucial_and_counted_texts_are_found(self):
        self.assertTrue(q.crucial("Enter your PIN"))
        self.assertTrue(q.crucial("The payment failed"))
        self.assertFalse(q.crucial("Good morning"))
        self.assertTrue(q.counted("{n} items in the basket"))
        self.assertFalse(q.counted("Hello {name}"))


class EveryLanguage(unittest.TestCase):
    def test_every_pack_of_every_language_passes_the_quick_automatic_checks(self):
        for lang in q.languages():
            for pid, folder in q.packs().items():
                with self.subTest(lang=lang, pack=pid):
                    self.assertEqual(q.automatic_problems(lang, folder, deep=False), [])

    def test_a_language_not_fully_tested_is_due_in_a_real_section(self):
        order = [str(n) for n in b.ORDER]
        for lang in q.languages():
            with self.subTest(lang=lang):
                if not q.tested(lang):
                    self.assertIn(q.due_section(lang), order)

    def test_every_planned_language_has_a_section_too(self):
        waves = json.load(open(os.path.join(ROOT, "design", "fonts", "language_waves.v1.json"), encoding="utf-8"))
        order = [str(n) for n in b.ORDER]
        for w in waves["waves"]:
            for x in w["languages"]:
                self.assertIn(q.due_section(x["code"]), order, x["code"])

    def test_every_kept_record_is_current(self):
        if not os.path.isdir(q.RECORDS):
            return
        for name in sorted(os.listdir(q.RECORDS)):
            lang = name[:-5]
            rec = q.record_of(lang)
            self.assertEqual(rec["lang"], lang)
            for pid in rec["packs"]:
                with self.subTest(lang=lang, pack=pid):
                    self.assertIn(pid, q.packs())
                    self.assertEqual(q.pack_state(lang, pid, q.packs()[pid]), "current",
                                     "the texts changed since they were checked: run the recorded checks again and "
                                     "tools/translation/quality.py record")


class Apostrophes(unittest.TestCase):
    def test_a_plain_apostrophe_never_stands_for_a_letter(self):
        self.assertTrue(q._APOS.search("Fa'afetai"))
        self.assertTrue(q._APOS.search("o le 'au"))
        self.assertFalse(q._APOS.search("Faʻafetai"))
        self.assertFalse(q._APOS.search("Total: {n}"))


class Records(unittest.TestCase):
    def setUp(self):
        self.old = q.RECORDS
        self.tmp = tempfile.mkdtemp()
        q.RECORDS = self.tmp

    def tearDown(self):
        q.RECORDS = self.old
        shutil.rmtree(self.tmp)

    def test_a_record_needs_every_recorded_check_and_goes_stale_when_a_text_changes(self):
        lang, pid = "fr", "outlink"
        folder = q.packs()[pid]
        self.assertEqual(q.pack_state(lang, pid, folder), "missing")
        with self.assertRaises(ValueError):
            q.write_record(lang, pid, 0, checks=["meaning"])
        with self.assertRaises(ValueError):
            q.write_record(lang, pid, 0, glossary={"sale": "vente"})
        q.write_record(lang, pid, 3, voice="vous")
        self.assertEqual(q.pack_state(lang, pid, folder), "current")
        rec = q.record_of(lang)
        rec["packs"][pid]["fingerprint"] = "0" * 64
        with open(os.path.join(self.tmp, f"{lang}.json"), "w", encoding="utf-8") as f:
            json.dump(rec, f)
        self.assertEqual(q.pack_state(lang, pid, folder), "stale")
        self.assertFalse(q.tested(lang))

    def test_fully_tested_needs_every_pack_the_voice_and_the_glossary(self):
        lang = "fr"
        self.assertFalse(q.tested(lang))
        for pid in q.packs():
            q.write_record(lang, pid, 0)
        self.assertFalse(q.tested(lang), "no voice and no glossary yet")
        q.write_record(lang, "outlink", 0, voice="vous", glossary={t: t for t in q.REGISTER["glossary_terms"]})
        self.assertTrue(q.tested(lang))


class NoNativeSpeakerReview(unittest.TestCase):
    def test_the_later_item_is_gone_and_the_rule_is_everywhere(self):
        ledger = json.load(open(os.path.join(ROOT, "providers", "registry.v1.json"), encoding="utf-8"))
        self.assertNotIn("native_speaker_review", [x["id"] for x in ledger["later"]])
        universal = json.load(open(os.path.join(ROOT, "catalog", "universal.v1.json"), encoding="utf-8"))
        rule = [x for x in universal["everywhere"] if x["id"] == "translation_quality"]
        self.assertEqual(len(rule), 1)
        self.assertEqual(rule[0]["enforced_by"], "tests/test_translation_quality.py")

    def test_no_text_still_waits_for_a_review(self):
        for rel in ("README.md", "core/locale.py", "ts/src/footer.ts", "CLAUDE.md"):
            text = open(os.path.join(ROOT, rel), encoding="utf-8").read().lower()
            for phrase in ("needing native-speaker review", "needs native-speaker review", "pending native-speaker review",
                           "native_speaker_review"):
                self.assertNotIn(phrase, text, rel)

    def test_every_wave_must_pass_it(self):
        rows = next(t for t in b.TABLES if t["id"] == "111.3")["rows"]
        for r in rows:
            if "passes the" in r["part"]:
                self.assertIn("full translation testing", r["part"], r["sections"])
        self.assertIn("14", [s for r in next(t for t in b.TABLES if t["id"] == "111.4")["rows"] for s in r["sections"]])


if __name__ == "__main__":
    unittest.main()


class EveryPackIsTested(unittest.TestCase):
    def test_every_word_pack_is_in_the_testing(self):
        """A word pack (any folder with i18n packs under web/) is never left out of the full translation testing."""
        import glob as _g
        have = {os.path.abspath(f) for f in q.packs().values()}
        missing = sorted(os.path.relpath(os.path.dirname(d), ROOT) for d in _g.glob(os.path.join(ROOT, "web", "**", "i18n"), recursive=True)
                         if os.path.abspath(os.path.dirname(d)) not in have)
        self.assertEqual(missing, [])
