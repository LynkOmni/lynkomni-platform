"""Every service works in real life (owner rule 2026-12-02, catalog/universal.v1.json everywhere real_use).

A working service's screens show only figures that came from data entered or received: its view never passes a typed number
to the money formatter, and every page it draws comes from its working engine. LynkAcc is the first service moved onto a working
engine (ts/src/acclive.ts and ts/src/accview.ts); each service joins WORKING in the change that makes it work end to end."""
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# service -> (engine, view, the pages the view draws)
WORKING = {"lynkacc": ("ts/src/acclive.ts", "ts/src/accview.ts", "ACC_PAGES"), "lynkcrm": ("ts/src/crmlive.ts", "ts/src/crmview.ts", "CRM_PAGES"),
           "lynkinv": ("ts/src/invlive.ts", "ts/src/invview.ts", "INV_PAGES")}


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


class RealUse(unittest.TestCase):
    def test_the_rule_is_registered_for_every_service(self):
        with open(os.path.join(ROOT, "catalog", "universal.v1.json"), encoding="utf-8") as f:
            ids = [r["id"] for r in json.load(f)["everywhere"]]
        self.assertIn("real_use", ids)

    def test_working_views_never_show_a_typed_figure(self):
        for svc, (_, view, _) in WORKING.items():
            src = read(view)
            typed = re.findall(r"money\(\s*-?\d", src)
            self.assertEqual(typed, [], f"{svc}: {view} passes a typed number to money(); every figure must come from the books")

    def test_every_page_of_a_working_service_is_drawn_by_its_view(self):
        office = read("ts/src/officepages.ts")
        for svc, (engine, view, pages) in WORKING.items():
            src = read(view)
            listed = re.search(pages + r"\s*=\s*\[([^\]]*)\]", src)
            self.assertIsNotNone(listed, f"{svc}: {view} must export {pages}")
            ids = re.findall(r'"([a-z_]+)"', listed.group(1))
            for page in ids:
                self.assertIn(f'case "{page}"', src, f"{svc}: {page} is listed but not drawn by {view}")
                self.assertIn(f'id: "{page}"', office, f"{svc}: {page} is not reachable from the office pages")
            self.assertIn({"lynkacc": "class LiveBooks", "lynkcrm": "class LiveCRM", "lynkinv": "class LiveInvoices"}.get(svc, "class "), read(engine))


if __name__ == "__main__":
    unittest.main()
