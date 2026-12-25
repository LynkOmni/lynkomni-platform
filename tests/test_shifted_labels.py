"""Labels that once slipped to the line beside them stay in their place (found 2026-12-25 in 37 languages: "Works at" said "Referred by", and "Own roles" and
"Move in" had changed places). tools/translation/alignment.py looks for the same slip in every list of a language."""
import glob
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# key -> a piece of the right words, in languages whose lists had slipped
RIGHT = {
    "fr": {"of_rel_works_at": "Travaille", "of_rel_branch_of": "Agence", "of_relations": "Liens", "of_page_ent_roles": "Rôles", "of_page_ent_movein": "Importer"},
    "de": {"of_rel_works_at": "Arbeitet", "of_rel_branch_of": "Filiale", "of_relations": "Verbindungen", "of_page_ent_roles": "Rollen", "of_page_ent_movein": "übernehmen"},
    "es": {"of_rel_works_at": "Trabaja", "of_rel_branch_of": "Sucursal", "of_relations": "Vínculos", "of_page_ent_roles": "Roles", "of_page_ent_movein": "Traer"},
    "ar": {"of_rel_works_at": "يعمل", "of_rel_branch_of": "فرع", "of_relations": "الروابط"},
    "sw": {"of_rel_works_at": "Anafanya kazi", "of_rel_branch_of": "Tawi", "of_relations": "Viungo"},
    "zh-Hans": {"of_rel_works_at": "任职", "of_rel_branch_of": "分支", "of_relations": "关联"},
}


class Labels(unittest.TestCase):
    def test_each_label_is_in_its_own_place(self):
        for lang, keys in RIGHT.items():
            with open(os.path.join(ROOT, "web/office/i18n", lang + ".json"), encoding="utf-8") as f:
                texts = json.load(f)["texts"]
            for key, piece in keys.items():
                self.assertIn(piece, texts[key], (lang, key))

    def test_move_in_has_one_name(self):
        for path in glob.glob(os.path.join(ROOT, "web/office/i18n/*.json")):
            with open(path, encoding="utf-8") as f:
                texts = json.load(f)["texts"]
            self.assertEqual(texts["of_page_ent_movein"], texts["of_page_crm_move_in"], path)
            self.assertNotEqual(texts["of_page_ent_movein"], texts["of_page_ent_roles"], path)

    def test_the_tool_finds_no_slip_in_french(self):
        done = subprocess.run([sys.executable, os.path.join(ROOT, "tools/translation/alignment.py"), "fr"], capture_output=True, text=True, timeout=300)
        self.assertEqual(done.stdout.strip(), "fr: done", done.stdout + done.stderr)


if __name__ == "__main__":
    unittest.main()
