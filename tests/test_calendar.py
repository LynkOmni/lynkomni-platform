"""CALENDAR (owner, 29 December 2026): every date is chosen from LynkOmni's one calendar (ts/src/calendar.ts), never from the browser's own
date box and never from drop-downs for the day, the month and the year (catalog/calendar.v1.json)."""
import glob
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = [p for pat in ("ts/src/*.ts", "web/emulators/*/app.ts", "web/emulators/*/shell.html", "sdk/*/*.ts", "sdk/*/*.js") for p in glob.glob(os.path.join(ROOT, pat)) if not p.endswith("generated.ts")]


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


class Calendar(unittest.TestCase):
    def test_no_page_uses_the_browsers_own_date_box(self):
        bad = [os.path.relpath(p, ROOT) for p in PAGES if not p.endswith("calendar.ts") and re.search(r"""type=\\?["'](date|datetime-local|month|week)\\?["']""", read(p))]
        self.assertEqual(bad, [], 'a date box is type="text" with data-date="day", "when" or "month"; the shared calendar does the rest')

    def test_no_page_draws_a_calendar_of_its_own(self):
        bad = [os.path.relpath(p, ROOT) for p in PAGES if not p.endswith("calendar.ts") and not p.endswith("chooser.ts") and re.search(r"class=\"cd-(pop|grid)", read(p))]
        self.assertEqual(bad, [])

    def test_date_cells_of_tables_and_every_page_have_it(self):
        self.assertIn('data-date="day"', read(os.path.join(ROOT, "ts/src/datagrid.ts")))
        build = read(os.path.join(ROOT, "web/build.mjs"))
        self.assertIn('"ts/src/calendar.generated.js", "ts/src/calendar.js"', build)
        self.assertIn('"web/shell/calendar.css"', build)

    def test_the_languages_without_names_of_their_own_in_browsers_carry_them(self):
        reg, made = json.loads(read(os.path.join(ROOT, "catalog/calendar.v1.json"))), read(os.path.join(ROOT, "ts/src/calendar.generated.ts"))
        names = json.loads(re.search(r"CAL_NAMES[^=]*= (\{.*\});", made).group(1))
        self.assertEqual(sorted(names), sorted(reg["own_names"]["languages"]))
        for lang, (months, days, short) in names.items():
            self.assertEqual((len(set(months)), len(set(days)), len(set(short))), (12, 7, 7), lang)
            self.assertEqual(sorted(re.sub("[^dmy]", "", reg["order"][lang])), ["d", "m", "y"], lang)


if __name__ == "__main__":
    unittest.main()
