"""LynkChat's figures (core/chat_figures.py, services/chat_world.py figures), every expected number worked by hand."""
import json
import unittest

from core import chat_figures as F
from services.platform import Platform

MON = 20829 * 1440                                                                    # Monday 11 January 2027


def row(n, hour, waited, day=0, channel="chat", lang="en"): return {"person": f"c{n}", "at": MON + day * 1440 + hour * 60, "channel": channel, "lang": lang, "waited": waited, "promised": 60, "answered": True}


class Figures(unittest.TestCase):
    def test_the_wait_shown_is_one_that_happened(self):
        got = F.figures([row(n, 9, w) for n, w in enumerate((2, 4, 6, 8, 10, 12, 14, 16, 18, 200))], MON, MON + 1440)["all"]
        self.assertEqual((got["half"], got["most"], got["late"]), (10, 18, 1), "5 of 10 waited 10 or less, 9 of 10 waited 18 or less, one more than 60")

    def test_the_slowest_hour_is_named_by_its_share_not_by_how_busy_it_is(self):
        rows = [row(n, 9, 90 if n < 4 else 5) for n in range(20)] + [row(n, 12, 90 if n < 3 else 5) for n in range(5)]                 # 9:00 4 of 20 late (20 %), 12:00 3 of 5 late (60 %)
        self.assertEqual(F.figures(rows, MON, MON + 1440)["slots"], [{"weekday": 1, "hour": 12, "late": 3, "chats": 5}, {"weekday": 1, "hour": 9, "late": 4, "chats": 20}])

    def test_few_people_are_hidden_and_cannot_be_worked_out(self):
        rows = [row(n, 9, 5) for n in range(9)] + [row(n + 20, 9, 5, lang="fr") for n in range(6)] + [row(50, 9, 5, lang="rw")]
        got = F.figures(rows, MON, MON + 1440); self.assertEqual([x["key"] for x in got["lang"]], ["en"], "French goes too, or Kinyarwanda would be the rest"); self.assertEqual(got["hidden"]["lang"], 2)
        self.assertEqual(F.figures([row(1, 9, 5)] * 30, MON, MON + 1440), {"all": None, "before": None, "hidden": {}, "slots": []}, "thirty chats of one person")

    def test_the_time_before_stands_beside_it(self):
        rows = [row(n, 9, 5) for n in range(8)] + [row(n, 9, 50, day=-1) for n in range(6)]; got = F.figures(rows, MON, MON + 1440); self.assertEqual((got["all"]["chats"], got["before"]["chats"], got["before"]["half"]), (8, 6, 50))

    def test_people_needed_come_from_the_same_hour_of_four_weeks(self):
        today = MON // 1440 + 28; rows = [row(n, 9, 1, day=7 * w) for w, many in enumerate((12, 6, 18, 12)) for n in range(many)] + [row(n, 10, 1, day=7 * w) for w in range(4) for n in range(12)]
        self.assertEqual(F.staff(rows, today, 6), [{"weekday": 1, "since": 9, "to": 11, "people": 2, "least": 1, "most": 3}], "48 in four weeks is 12 an hour: two people; the quietest week 6, the busiest 18")
        self.assertEqual(F.staff(rows, today, 20)[0]["people"], 1); self.assertIsNone(F.staff([r for r in rows if r["at"] >= MON + 7 * 1440], today, 6), "three weeks are too little to go by")

    def test_the_cloud_gives_the_same_and_names_nobody(self):
        p = Platform(); w = p.chat_world; p.billing.set_plan("shop", "lynkchat", "max"); link = w.add_link("shop", "window", "Window")["id"]
        for n in range(4): w.guest_write(w.scan("shop", link, f"phone-{n}", "en", MON + n)["guest"], "1", "Hello (sample)", MON + 540 + 7 * 1440 * n)
        self.assertEqual(w.staff_needed("shop", MON + 28 * 1440 + 5, 6), [{"weekday": 1, "since": 9, "to": 10, "people": 1, "least": 1, "most": 1}]); self.assertIsNone(w.staff_needed("shop", MON + 21 * 1440 + 5, 6)); self.assertIsNone(w.staff_needed("shop", MON + 28 * 1440, 7))

    def test_the_cloud_counts_chats_and_calls_and_names_nobody(self):
        p = Platform(); w = p.chat_world; p.billing.set_plan("shop", "lynkchat", "max"); link = w.add_link("shop", "window", "Window")["id"]
        for n in range(6):
            g = w.scan("shop", link, f"phone-{n}", "en", MON + n)["guest"]; c = w.guest_write(g, "1", "Hello (sample)", MON + 540)["conv"]
            if n < 4: w._keep("shop", c, f"a{n}", "ama", False, "Yes (sample)", MON + 540 + 10 * (n + 1))
        always = {"id": "a", "offset": 0, "days": [1, 2, 3, 4, 5, 6, 7], "open": 0, "close": 1440, "holidays": []}; w.phone_line("shop", "owner", "main", "Orders", always, ["ama"], 9)
        for n in range(5): w.phone_come("shop", "main", f"caller-{n}", f"r{n}", (MON + 600) * 60)                                       # nobody is there: five voice messages at once
        got = w.figures("shop", MON, MON + 1440, 60); self.assertEqual((got["all"]["chats"], got["all"]["answered"], got["all"]["people"]), (11, 4, 11)); self.assertEqual({x["key"]: (x["chats"], x["late"]) for x in got["channel"]}, {"chat": (6, 2), "phone": (5, 0)})
        self.assertFalse([x for x in ("ama", "caller", "phone-1") if x in json.dumps(got)])


if __name__ == "__main__":
    unittest.main()
