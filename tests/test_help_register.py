"""LynkFAQ register (build section 6): catalog/help.v1.json keeps its promises and the TypeScript copy is current."""
import copy
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, ROOT)
import help_register  # noqa: E402

with open(os.path.join(ROOT, "catalog", "help.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)


class HelpRegister(unittest.TestCase):
    def test_the_register_is_sound_and_the_copy_is_current(self):
        self.assertEqual(help_register.problems(REG), [])
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "help_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_broken_register_is_refused(self):
        def broken(change):
            r = copy.deepcopy(REG)
            change(r)
            return help_register.problems(r)
        self.assertTrue(broken(lambda r: r["roles"]["writer"].append("approve")))            # a writer never approves
        self.assertTrue(broken(lambda r: r["moves"]["draft"].append("published")))           # nothing published before approval
        self.assertTrue(broken(lambda r: r["helpful"].update(hide_below=3)))                 # hidden below 5
        self.assertTrue(broken(lambda r: r["search"].update(title=1)))                       # a title counts most
        self.assertTrue(broken(lambda r: r["kinds"].update(money=400)))                      # money is reviewed soonest
        self.assertTrue(broken(lambda r: r["answer"].update(min_score=1)))
        self.assertTrue(broken(lambda r: r["kinds"].update(about=1.5)))                      # no decimals
        self.assertTrue(broken(lambda r: r["articles"].append({**r["articles"][0], "id": "ghost"})))   # listed but never written
        self.assertTrue(broken(lambda r: r["articles"].pop()))                               # written but not listed
        self.assertTrue(broken(lambda r: r["articles"][0].update(topic="nowhere")))

    def test_the_structured_data_is_current_and_only_for_everyone(self):
        import help_site_data
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "help_site_data.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)
        everyone = [a["id"] for a in REG["articles"] if a["audience"] == "everyone"]
        with open(os.path.join(ROOT, REG["articles_from"], "strings.en.json"), encoding="utf-8") as f:
            words = json.load(f)
        en = json.loads(help_site_data.files()["en.json"])
        self.assertEqual([q["name"] for q in en["mainEntity"]], [words[f"hp_a_{i}_t"] for i in everyone])
        text = json.dumps(en, ensure_ascii=False)
        for a in REG["articles"]:
            if a["audience"] != "everyone":
                self.assertNotIn(words[f"hp_a_{a['id']}_t"], text)
        self.assertNotIn("{", "".join(q["name"] + q["acceptedAnswer"]["text"] for q in en["mainEntity"]))


if __name__ == "__main__":
    unittest.main()
