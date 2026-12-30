"""Stock photos (owner, 30 December 2026): every service is decided, photos match their purpose, and LynkOmni's own drawing
always steps in. Nothing here uses the network."""
import copy, hashlib, os, sys, tempfile, unittest
from unittest import mock
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import json
import visuals
from core import photos as PH
from tools.photos import design as DS
from tools.photos import gather as G


def hit(i=1, tags="warehouse, shelves, boxes", **k):
    return {"id": i, "type": "photo", "tags": tags, "imageWidth": 4000, "imageHeight": 2600, "likes": 5, **k}


class Register(unittest.TestCase):
    def test_every_product_and_engine_is_decided(self):
        with open(os.path.join(ROOT, "catalog", "products.v1.json"), encoding="utf-8") as f:
            p = json.load(f)
        want = {x["family"] for x in p["products"] + p["engines"]}
        self.assertEqual(want - {u["family"] for u in PH.uses()}, set(), "decide photo or drawing in catalog/photos.v1.json")

    def test_every_use_is_complete_and_has_a_real_drawing(self):
        self.assertEqual(len(PH.USES), len(PH.P["uses"]))
        for u in PH.uses():
            visuals.get(u["fallback"], "light"); visuals.get(u["fallback"], "dark")
            if u["use"] == "photo":
                self.assertTrue(u["purpose"] and u["search"] and len(u["needs"]) >= 2, u["id"])
                self.assertIn(u["place"], PH.P["places"], u["id"])
                wanted = {w for g in u["needs"] for w in g}
                self.assertEqual(wanted & (set(PH.P["refuse"]) | set(u.get("refuse", ()))), set(), u["id"] + " refuses what it needs")
            else:
                self.assertEqual(u["use"], "drawing"); self.assertGreater(len(u["why"]), 20, u["id"])

    def test_it_is_free_and_shows_no_face(self):
        self.assertIs(PH.P["source"]["paid"], False)
        self.assertIs(PH.P["people"]["faces"], False)


class Match(unittest.TestCase):
    U = PH.USES["lynkstock"]

    def test_only_what_fits_the_purpose(self):
        self.assertTrue(PH.match(self.U, "Warehouse, Shelves")[0])
        self.assertFalse(PH.match(self.U, "warehouse, sunset")[0])            # one group is not enough
        self.assertFalse(PH.match(self.U, "warehouse, boxes, woman")[0])      # a person
        self.assertFalse(PH.match(self.U, "abandoned warehouse, shelves")[0]) # this use refuses it
        self.assertTrue(PH.match(self.U, "warehouse, boxes, manual")[0])      # whole words only: manual is not man

    def test_best_first_and_nothing_unfit(self):
        good = hit(1, "warehouse, shelves, boxes, logistics")
        out = PH.choose(self.U, [hit(2, "warehouse, boxes, cat, sun, tree"), good, good, hit(3, isAiGenerated=True),
                                 hit(4, imageWidth=900), hit(5, imageWidth=2600, imageHeight=4000), hit(6, "sea, beach")])
        self.assertEqual([h["id"] for h in out], [1, 2])


class Fallback(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.TemporaryDirectory(); self.addCleanup(self.d.cleanup)
        body = b"picture"
        with open(os.path.join(self.d.name, "a.webp"), "wb") as f:
            f.write(body)
        self.doc = copy.deepcopy(PH.P); self.doc["status"] = "live"
        self.doc["approved"] = [{"use": "lynkstock", "file": "a.webp", "sha256": hashlib.sha256(body).hexdigest()}]

    def show(self, use="lynkstock", **k):
        return PH.show(use, doc=self.doc, store=self.d.name, **k)

    def test_an_approved_whole_photo_shows(self):
        self.assertEqual(self.show()["kind"], "photo")

    def test_the_drawing_steps_in_every_other_time(self):
        self.assertEqual(self.show("lynkvote")["why"], "decided")
        self.assertEqual(self.show("lynkpos")["why"], "none_approved")
        self.assertEqual(self.show(screen="payment")["why"], "protected_screen")
        self.assertEqual(self.show(lite=True)["why"], "lite")
        self.assertEqual(self.show(contrast=True)["why"], "contrast")
        with open(os.path.join(self.d.name, "a.webp"), "wb") as f:
            f.write(b"changed")
        self.assertEqual(self.show(), {"kind": "drawing", "visual": "product-stock", "why": "file_missing_or_changed"})
        os.remove(os.path.join(self.d.name, "a.webp"))
        self.assertEqual(self.show()["visual"], "product-stock")
        self.doc["approved"][0]["file"] = "../../etc/passwd"
        self.assertEqual(self.show()["kind"], "drawing")

    def test_nothing_shows_before_the_owner_says_so(self):
        for u in PH.uses("photo"):
            if PH.P["status"] != "live":
                self.assertEqual(PH.show(u["id"])["kind"], "drawing")


class Key(unittest.TestCase):
    def test_a_failure_never_says_the_key_or_the_address(self):
        secret = "00000000-notarealkey"
        with tempfile.TemporaryDirectory() as d, mock.patch.object(G, "PAUSE", 0), \
                mock.patch.object(G, "_open", side_effect=OSError("https://x/?key=" + secret)):
            with self.assertRaises(G.SourceFailed) as e:
                G.Source(secret, d).search("warehouse")
        self.assertNotIn(secret, str(e.exception)); self.assertNotIn("http", str(e.exception))
        self.assertIsNone(e.exception.__cause__); self.assertTrue(e.exception.__suppress_context__)

    def test_only_the_source_s_own_hosts_are_fetched(self):
        for u in ("http://pixabay.com/a.jpg", "https://pixabay.com.evil.example/a.jpg", "file:///etc/passwd"):
            with self.assertRaises(G.SourceFailed):
                G.host_ok(u)
        G.host_ok("https://pixabay.com/get/a.jpg"); G.host_ok("https://cdn.pixabay.com/video/a.mp4")


class Enhance(unittest.TestCase):
    def picture(self, lo, hi, size=(1280, 853)):
        from PIL import Image
        im = Image.linear_gradient("L").resize(size).point(lambda v: lo + v * (hi - lo) // 255)
        return im.convert("RGB")

    def test_a_dark_flat_picture_gets_better(self):
        from PIL import ImageStat
        before = self.picture(20, 70); after, done = G.enhance(before)
        a, b = ImageStat.Stat(before.convert("L")), ImageStat.Stat(after.convert("L"))
        self.assertIn("contrast", done); self.assertGreater(b.stddev[0], a.stddev[0])
        dark = self.picture(0, 90); after, done = G.enhance(dark)
        self.assertGreater(ImageStat.Stat(after.convert("L")).mean[0], ImageStat.Stat(dark.convert("L")).mean[0])

    def test_a_good_picture_is_left_alone(self):
        self.assertEqual(G.enhance(self.picture(0, 255))[1], [])

    def test_every_screen_gets_its_own_shape_and_no_more_size_than_is_honest(self):
        for pl in PH.P["places"].values():
            self.assertEqual(set(pl["shapes"]), set(pl["words"]))
            for sh in pl["shapes"].values():
                im, _ = G.shape(self.picture(0, 255), sh, (0.5, 0.5))
                self.assertLessEqual(abs(im.width * sh["ratio"][1] / sh["ratio"][0] - im.height), 1)
                self.assertLessEqual(im.width, sh["widths"][-1])


class Design(unittest.TestCase):
    def test_the_cut_keeps_the_subject(self):
        from PIL import Image, ImageDraw
        im = Image.new("RGB", (1200, 800), "#888888")
        d = ImageDraw.Draw(im)
        for i in range(0, 200, 20):
            d.rectangle((900 + i, 300, 910 + i, 500), fill="black")
        at = DS.focus(im)
        self.assertGreater(at[0], 0.7)
        self.assertLess(DS.cut(im, (4, 5), at).convert("L").getextrema()[0], 10)

    def test_words_always_reach_their_contrast(self):
        from PIL import Image
        for colour in ("black", "white", "#777777"):
            im = Image.new("RGB", (600, 400), colour)
            for theme in ("light", "dark"):
                v = DS.veil(im, "start", theme)
                base, ink, c = DS.rgb(theme, "bg-base"), DS.rgb(theme, "text-primary"), im.getpixel((0, 0))
                self.assertIsNotNone(v, (colour, theme))
                self.assertGreaterEqual(DS.contrast(ink, tuple(round((a * (100 - v) + b * v) / 100) for a, b in zip(c, base))), 4.5)
        self.assertEqual(DS.veil(Image.new("RGB", (60, 40), "white"), "end", "light"), 0)      # nothing added where nothing is needed

    def test_the_layer_uses_only_the_design_tokens_and_stops_moving_when_asked(self):
        import re
        with open(os.path.join(ROOT, "web", "photos", "photo.css"), encoding="utf-8") as f:
            css = f.read()
        self.assertIsNone(re.search(r"#[0-9a-fA-F]{3,8}\b|rgba?\(", css))
        self.assertIn("prefers-reduced-motion", css); self.assertIn("lite", css); self.assertIn("rtl", css)


if __name__ == "__main__":
    unittest.main()
