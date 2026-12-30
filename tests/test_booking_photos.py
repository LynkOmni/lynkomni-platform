"""A business's own photos on LynkBooking (services/booking_photos.py): one intake, described before they show, the first one is the cover."""
import base64, io, json, unittest

from tests.test_booking_houses import House
from tests.test_lines_cloud import Base as Lines
from tools import picture_samples as PSM


def png(im): b = io.BytesIO(); im.save(b, "PNG"); return base64.b64encode(b.getvalue()).decode()


class Photos(House):
    def add(self, of, seed=1, size=(1200, 800), **x): return self.do(self.m, "photo_add", of=of, data=png(PSM.scene(*size, seed=seed)), **x)

    def test_shown_once_described_and_the_first_is_the_cover(self):
        of = f"service:{self.cut}"; self.assertEqual(self.do("cu1", "photo_add", of=of, data="")["why"], "not_allowed"); a = self.add(of); self.assertTrue(a["ok"], a); self.assertEqual(self.ok("cu1", "look")["more"]["photos"], {}, "nobody described it yet")
        self.ok(self.m, "photo_say", id=a["id"], alt="Two chairs by the window"); b = self.add(of, 7, alt="The front door"); l = self.ok("cu1", "look")["more"]["photos"][of]; self.assertEqual([x["alt"] for x in l], ["Two chairs by the window", "The front door"]); self.assertIsNone(l[0]["src"], "no host yet: the page keeps its drawing")
        self.ok(self.m, "photo_first", id=b["id"]); self.p.booking_photos.media = lambda i: f"https://media.example/{i}"; l = self.ok("cu2", "look")["more"]["photos"][of]; self.assertEqual((l[0]["id"], l[0]["src"]), (b["id"], f"https://media.example/{b['id']}")); self.assertEqual([x["at"] for x in self.ok(self.m, "photos")["photos"]], [0, 1]); self.assertEqual(len(self.ok("dee", "desk")["plus"]["photos"]), 2)
        self.ok(self.m, "photo_drop", id=b["id"]); self.assertEqual(len(self.ok("cu1", "look")["more"]["photos"][of]), 1); self.assertEqual(self.do(self.m, "photo_drop", id=b["id"])["why"], "none")

    def test_every_reason_at_once_and_only_the_own_things(self):
        of = f"service:{self.cut}"; r = self.add(of, size=(400, 400)); self.assertEqual({p["reason"] for p in r["problems"]} >= {"too_small", "wrong_shape"}, True, r); self.assertEqual(self.do(self.m, "photo_add", of=of, data="%%")["why"], "picture"); self.assertEqual(self.add("service:sv0")["why"], "none"); self.assertEqual(self.add("room:x|y")["why"], "none"); self.assertTrue(self.add(of)["ok"]); self.assertEqual([p["reason"] for p in self.add(of)["problems"]], ["duplicate"])
        self.ok(self.m, "house", place=self.place, house=self.house); self.assertTrue(self.add(f"place:{self.place}")["ok"]); self.assertTrue(self.add(f"room:{self.place}|double")["ok"])

    def test_anybody_reports_a_copied_one_and_it_is_hidden(self):
        of = f"service:{self.cut}"; a = self.add(of, alt="A chair")["id"]; self.assertEqual(self.b.call("cu1", "", "photo_report", {"id": a, "reason": "ugly"}, self.t)["why"], "none"); self.assertTrue(self.b.call("cu1", "", "photo_report", {"id": a, "reason": "copies_a_brand"}, self.t)["ok"]); self.assertEqual(self.ok("cu2", "look")["more"]["photos"], {}); self.assertNotIn("chair", json.dumps(self.log(), default=str))


class Line(Lines):
    def test_a_line_shows_its_own(self):
        P = self.p; P.booking_photos.media = lambda i: f"https://media.example/{i}"; ask = lambda of, **x: P.booking_photos.call(self.m, self.m, "photo_add", {"of": of, "data": png(PSM.scene(1200, 800, seed=3)), "alt": "A white bus", **x}, True)
        self.assertTrue(ask(f"line:{self.route}")["ok"]); self.assertEqual(ask("line:r99")["why"], "none"); self.assertEqual([x["alt"] for x in P.lines.call("cu1", self.m, "look", {}, self.t)["photos"][f"line:{self.route}"]], ["A white bus"])


if __name__ == "__main__": unittest.main()
