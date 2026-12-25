"""LynkProperty's register (blueprint 69.6, section 9B): the rules hold, only people decide, and the TypeScript copy is up to date."""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "property.v1.json"), encoding="utf-8") as f:
    REG = json.load(f)


class PropertyRegister(unittest.TestCase):
    def test_the_register_is_sound_and_its_copy_is_up_to_date(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "property_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_who_a_person_is_may_never_be_asked(self):
        self.assertFalse(set(REG["applying"]["asks"]) & set(REG["applying"]["never_ask"]))
        self.assertLessEqual({"race", "religion", "nationality", "disability", "health"}, set(REG["applying"]["never_ask"]))

    def test_no_leaders_name_and_no_country_or_currency_is_written_in_the_engine(self):
        for name in ("propertylive", "propertyspace", "propertycare", "propertyahead"):
            with open(os.path.join(ROOT, "ts", "src", name + ".ts"), encoding="utf-8") as f:
                text = f.read()
            for bad in ("Yardi", "AppFolio", "RealPage", '"USD"', '"US"'):
                self.assertNotIn(bad, text)


if __name__ == "__main__":
    unittest.main()
