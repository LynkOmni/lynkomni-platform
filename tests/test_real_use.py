"""Every service works in real life (owner rule 2026-12-02, catalog/universal.v1.json everywhere real_use).

A working service's screens show only figures that came from data entered or received: its view never passes a typed number
to the money formatter, and every page it draws comes from its working engine. Each service joins WORKING in the change that makes it
work end to end (brought up to date on 18 December 2026, v0.209.2: every service whose working engine was built since)."""
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# service -> (engine, view, the pages the view draws)
# service -> (engine, view, the pages the view draws, the engine's class)
WORKING = {"lynkexchange": ("ts/src/xclive.ts", "ts/src/xcdesk.ts", "XD_PAGES", "LiveExchange"),
           "lynkacc": ("ts/src/acclive.ts", "ts/src/accview.ts", "ACC_PAGES", "LiveBooks"),
           "lynkcrm": ("ts/src/crmlive.ts", "ts/src/crmview.ts", "CRM_PAGES", "LiveCRM"),
           "lynkinv": ("ts/src/invlive.ts", "ts/src/invview.ts", "INV_PAGES", "LiveInvoices"),
           "lynkhr": ("ts/src/workforcelive.ts", "ts/src/workforceview.ts", "WORKFORCE_PAGES", "LiveWorkforce"),
           "lynkproject": ("ts/src/portlive.ts", "ts/src/portview.ts", "PORT_PAGES", "LivePortfolio"),
           "lynkfiles": ("ts/src/contractlive.ts", "ts/src/contractview.ts", "CONTRACT_PAGES", "LiveContracts"),
           "lynkstock": ("ts/src/stocklive.ts", "ts/src/stockview.ts", "STOCK_PAGES", "LiveStock"),
           "lynkchat": ("ts/src/inboxlive.ts", "ts/src/ccview.ts", "CC_PAGES", "LiveInbox"),
           "lynkgrow": ("ts/src/growlive.ts", "ts/src/growview.ts", "GR_PAGES", "LiveGrow"),
           "lynksurvey": ("ts/src/feedlive.ts", "ts/src/feedview.ts", "FB_PAGES", "LiveFeedback"),
           "lynkassist": ("ts/src/agentlive.ts", "ts/src/agentview.ts", "AG_PAGES", "LiveAgents"),
           "lynkstat": ("ts/src/boardlive.ts", "ts/src/boardview.ts", "BD_PAGES", "LiveBoard"),
           "lynkacademy": ("ts/src/academylive.ts", "ts/src/academyview.ts", "AC_PAGES", "LiveAcademy"),
           "lynkguard": ("ts/src/guardcare.ts", "ts/src/guardview.ts", "GD_PAGES", "LiveGuardCare"),
           "lynktrace": ("ts/src/tracewide.ts", "ts/src/traceview.ts", "TC_PAGES", "LiveTraceWide"),
           "lynkmotion_land": ("ts/src/coachlive.ts", "ts/src/coachview.ts", "DV_PAGES", "LiveCoach"),
           "lynkmotion_sea": ("ts/src/sealive.ts", "ts/src/seaairview.ts", "SEA_PAGES", "LiveSea"),
           "lynkbooking": ("ts/src/booklive.ts", "ts/src/bookview.ts", "BO_PAGES", "LiveBooking"),
           "lynkmotion_air": ("ts/src/airlive.ts", "ts/src/seaairview.ts", "AIR_PAGES", "LiveAir")}


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


class RealUse(unittest.TestCase):
    def test_the_rule_is_registered_for_every_service(self):
        with open(os.path.join(ROOT, "catalog", "universal.v1.json"), encoding="utf-8") as f:
            ids = [r["id"] for r in json.load(f)["everywhere"]]
        self.assertIn("real_use", ids)

    def test_working_views_never_show_a_typed_figure(self):
        for svc, (_, view, _, _) in WORKING.items():
            src = read(view)
            typed = re.findall(r"money\(\s*-?\d", src)
            self.assertEqual(typed, [], f"{svc}: {view} passes a typed number to money(); every figure must come from the books")

    def test_every_page_of_a_working_service_is_drawn_by_its_view(self):
        office = read("ts/src/officepages.ts")
        for svc, (engine, view, pages, cls) in WORKING.items():
            src = read(view)
            listed = re.search(pages + r"\s*=\s*\[([^\]]*)\]", src)
            self.assertIsNotNone(listed, f"{svc}: {view} must export {pages}")
            ids = re.findall(r'"([a-z_]+)"', listed.group(1))
            for page in ids:
                if len(ids) > 1:            # a view of one page draws it whole; a view of several picks each by its id
                    self.assertTrue(f'case "{page}"' in src or f'"{page}":' in src or f'=== "{page}"' in src, f"{svc}: {page} is listed but not drawn by {view}")
                self.assertIn(f'id: "{page}"', office, f"{svc}: {page} is not reachable from the office pages")
            self.assertIn(f"export class {cls} ", read(engine), f"{svc}: {engine} is its working engine")


if __name__ == "__main__":
    unittest.main()
