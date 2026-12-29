"""Ready for an ad: what an ad never stands beside goes with every ad, a day off is told once, and a product list is looked at first. By hand."""
from datetime import datetime, timezone

from core import ad_ready as Y
from tests.test_ad_automations import World as Base, ran


def at(y, m, d): return int(datetime(y, m, d, 9, tzinfo=timezone.utc).timestamp())


class Ready(Base):
    def _said(self, k): return self.x.world[k].camps[self.x.camps[self.i]["refs"][k]]["sent"][0]["avoid"]

    def test_what_an_ad_stays_away_from_goes_to_every_platform_and_to_what_runs(self):
        self.assertEqual(self._said("google"), {"subjects": ["adult", "hate", "violence"], "sites": []})                              # refused for every business, chosen by nobody
        self.assertEqual(self.x.avoid("una", ["news", "made up"], ["https://www.Example.com/x", "example.com"]), {"subjects": ["adult", "hate", "violence", "news"], "sites": ["example.com"]})
        self.x.look(self.i)
        for k in ("google", "microsoft"): self.assertEqual(self._said(k), {"subjects": ["adult", "hate", "violence", "news"], "sites": ["example.com"]})
        n = self.x.camps[self.i]["n"]; self.x.avoid("una", ["news"], ["example.com"]); self.assertEqual(self.x.camps[self.i]["n"], n)      # nothing changed, so nothing is said again
        self.assertRaises(ValueError, self.x.avoid, "una", None, ["not a site"]); self.assertRaises(PermissionError, self.x.avoid, "nia", ["news"])
        self.assertRaises(ValueError, self.x.avoid, "una", None, [f"s{n}.example" for n in range(501)]); self.assertEqual(self.x.avoid("una")["sites"], ["example.com"])

    def test_a_day_off_is_told_once_thirty_days_before(self):
        # In this country's own list, 25 and 26 December are days off next to each other: one season, not two.
        r = ran(self.f.tick("weekly", ["m1"], now=at(2026, 12, 1)), "ads-season-plan"); day = at(2026, 12, 25) // 86400
        self.assertIn({"business": "m1", "day": day, "first": day - 7, "estimated": False}, r["drafts"]); self.assertNotIn(day + 1, [d["day"] for d in r["drafts"]])
        again = ran(self.f.tick("weekly", ["m1"], now=at(2026, 12, 8)), "ads-season-plan"); self.assertNotIn(day, [d["day"] for d in (again or {"drafts": []})["drafts"]])

    def test_a_product_list_looked_at_first(self):
        g = lambda i, name, cents=100, left=3, photo=True: {"id": i, "name": name, "cents": cents, "left": left, "photo": photo}  # noqa: E731
        self.assertEqual(Y.doctor([g("a", "Bread"), g("b", " bread "), g("c", "ORANGE JUICE", 0), g("d", "", left=0, photo=False), g("e", "Tea", None, None, None), g("f", "x" * 151)]),
                         {"a": ["same_name"], "b": ["same_name"], "c": ["capitals", "no_price"], "d": ["no_name", "no_photo", "none_left"], "f": ["long_name"]})


del Base
