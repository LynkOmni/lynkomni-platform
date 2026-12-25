"""Official warnings (core/hazards.py; section 7B): read as their service published them, refused with a reason, never guessed."""
import json
import os
import unittest

import providers
from core import hazards as H, regions
from services import movement_partners as M

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AREA = "<area><areaDesc>Valley</areaDesc><polygon>-1.5,30.0 -1.5,30.2 -1.7,30.2 -1.7,30.0 -1.5,30.0</polygon></area>"


def cap(kind="Alert", ident="a1", status="Actual", scope="Public", refs="", info=None, area=AREA, extra=""):
    info = info if info is not None else (f"<info><language>en-GB</language><category>Met</category><event>Heavy rain</event><severity>Severe</severity><onset>2026-12-24T12:00:00+01:00</onset>"
                                          f"<expires>2026-12-24T18:00:00+01:00</expires><senderName>National weather service</senderName><headline>Heavy rain warning</headline><instruction>Stay indoors.</instruction>{area}</info>")
    return (f'<?xml version="1.0" encoding="UTF-8"?>{extra}<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>{ident}</identifier><sender>met@example.org</sender>'
            f"<sent>2026-12-24T09:00:00Z</sent><status>{status}</status><msgType>{kind}</msgType><scope>{scope}</scope>{f'<references>{refs}</references>' if refs else ''}{info}</alert>")


class Hazards(unittest.TestCase):
    def test_a_warning_is_read_in_whole_numbers_and_its_own_words(self):
        w = H.read_cap(cap())["warning"]
        # 24 December 2026 00:00 UTC is 1 798 070 400; 12:00 at +01:00 is 11:00 UTC (39 600 s), 18:00 is 17:00 UTC (61 200 s)
        self.assertEqual((w["made"], w["from"], w["until"]), (1798070400 + 32400, 1798070400 + 39600, 1798070400 + 61200))
        self.assertEqual((w["id"], w["severity"], w["event"], w["title"], w["advice"], w["source"]),
                         ("met@example.org:a1", "severe", "weather", "Heavy rain warning", "Stay indoors.", "National weather service"))
        self.assertEqual(w["area"], [{"shape": "polygon", "points": [[-1500000, 30000000], [-1500000, 30200000], [-1700000, 30200000], [-1700000, 30000000]]}])

    def test_circles_are_kilometres_and_a_very_fine_shape_becomes_its_box(self):
        w = H.read_cap(cap(area="<area><circle>-1.5,30.1 2.5</circle></area>"))["warning"]
        self.assertEqual(w["area"], [{"shape": "circle", "lat": -1500000, "lon": 30100000, "radius_m": 2500}])
        fine = " ".join(f"{i / 1000},{(i * 7 % 100) / 100}" for i in range(300))
        box = H.read_cap(cap(area=f"<area><polygon>{fine}</polygon></area>"))["warning"]["area"][0]["points"]
        self.assertEqual(box, [[0, 0], [0, 990000], [299000, 990000], [299000, 0]])

    def test_what_is_not_a_public_real_warning_is_refused_with_its_reason(self):
        for text, why in ((cap(status="Exercise"), "not_actual"), (cap(status="Test"), "not_actual"), (cap(scope="Private"), "not_public"), (cap(kind="Ack"), "not_a_warning"),
                          (cap(area="<area><areaDesc>By name only</areaDesc></area>"), "no_area"), (cap(info=""), "nothing_said"), ("hello", "unreadable"), ("<rss/>", "unreadable"),
                          (cap(extra='<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]>'), "not_allowed"), (cap(area="x" * 600_000), "too_big"),
                          (cap().replace("2026-12-24T18:00:00+01:00", "2026-12-24T11:00:00+01:00"), "time"), (cap(kind="Cancel"), "nothing_to_end")):
            self.assertEqual(H.read_cap(text), {"ok": False, "why": why}, why)

    def test_an_update_or_a_cancellation_takes_away_what_it_names_in_any_order(self):
        ref = "met@example.org,a1,2026-12-24T09:00:00Z"
        got = H.read_all([cap("Update", "a2", refs=ref), cap(), cap("Cancel", "a4", refs="met@example.org,a3,2026-12-24T09:00:00Z"), cap(ident="a3"), "bad"])
        self.assertEqual([w["id"] for w in got["warnings"]], ["met@example.org:a2"])
        self.assertEqual(got["refused"], {"unreadable": 1})

    def test_the_readers_language_first_and_flood_is_flood(self):
        two = "".join(f"<info><language>{lang}</language><category>Met</category><event>{e}</event><severity>Unknown</severity><headline>{h}</headline>{AREA}</info>" for lang, e, h in (("en", "Flash flood", "Flood"), ("fr-FR", "Inondation", "Crue")))
        self.assertEqual(H.read_cap(cap(info=two), "fr")["warning"]["title"], "Crue")
        w = H.read_cap(cap(info=two), "sw")["warning"]
        self.assertEqual((w["title"], w["event"], w["severity"], w["until"] - w["made"]), ("Flood", "flood", "moderate", 86400))

    def test_the_words_agree_with_the_register_and_the_partner_stays_off_until_agreed(self):
        with open(os.path.join(ROOT, "catalog", "protection.v1.json"), encoding="utf-8") as f:
            r = json.load(f)["hazards"]
        self.assertLessEqual(set(H.EVENTS.values()) | {v for _, v in H.WORDS} | {"other"}, set(r["events"]))
        self.assertEqual(set(H.SEVERITY.values()), set(r["severities"]))
        self.assertEqual(H.MAX_POINTS, r["max_area_points"])
        self.assertFalse(regions.DEFAULT_FLAGS["official_warnings"])
        self.assertFalse(providers.ready("official_warnings", "RW")[0])
        a = M.SandboxWarnings().messages("RW", 1798070400)
        got = H.read_all(a["messages"])["warnings"][0]
        self.assertEqual((got["source"], got["event"], got["from"], got["until"], got["area"][0]["radius_m"]), ("Sample weather service", "flood", 1798070400, 1798070400 + 14400, 5000))
        self.assertFalse(M.SandboxWarnings().messages("Rwanda", 0)["ok"])


if __name__ == "__main__":
    unittest.main()
