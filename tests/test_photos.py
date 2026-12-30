"""Stock photos (owner, 30 December 2026): every service is decided, photos match their purpose, and LynkOmni's own drawing
always steps in. Nothing here uses the network."""
import copy, datetime, hashlib, os, sys, tempfile, unittest
from unittest import mock
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import json
import visuals
from core import photos as PH
from services.photo_switch import PhotoSwitch, Refused
from tools.photos import design as DS
from tools.photos import gather as G
from tools.photos import keep as K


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

    def test_only_the_engines_nobody_sees_are_left_to_drawings(self):      # owner, 30 December 2026, 10:28
        with open(os.path.join(ROOT, "catalog", "products.v1.json"), encoding="utf-8") as f:
            engines = {e["family"] for e in json.load(f)["engines"]}
        self.assertEqual({u["family"] for u in PH.uses("drawing")}, engines)

    def test_the_careful_ones_stay_careful(self):
        for use, tags in (("lynkbet", "football, stadium, money"), ("lynkbet", "casino, football, ball"), ("lynkvote", "vote, ballot, box, flag"),
                          ("lynkvote", "vote, box, trump"), ("lynkvcard", "card, payment, visa"), ("lynkexchange", "coins, money, bitcoin")):
            self.assertFalse(PH.match(PH.USES[use], tags)[0], (use, tags))
        for use, tags in (("lynkbet", "football, stadium, grass"), ("lynkvote", "vote, ballot box"), ("lynkvcard", "card, contactless, payment")):
            self.assertTrue(PH.match(PH.USES[use], tags)[0], (use, tags))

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
    """From a gathered photo, through the shared library, to what a page shows."""

    def setUp(self):
        self.d = tempfile.TemporaryDirectory(); self.addCleanup(self.d.cleanup)
        self.root, self.got = os.path.join(self.d.name, "repo"), os.path.join(self.d.name, "got")
        os.makedirs(self.root); os.makedirs(self.got)
        body = b"picture"
        for n in ("a.webp", "v.mp4", "v.webp"):
            with open(os.path.join(self.got, n), "wb") as f:
                f.write(body)
        photo = {"use": "lynkstock", "id": 7, "maker": "m", "page": "p", "tags": "warehouse, boxes, goods, market", "taken_on": "d", "enhanced": [], "subject_at": [0.5, 0.5], "first_look": "",
                 "shapes": {"phone": {"veil": {}, "files": [{"file": "a.webp", "width": 480, "bytes": 7, "sha256": hashlib.sha256(body).hexdigest()}]}}}
        video = {"use": "market", "id": 8, "maker": "m", "page": "p", "tags": "market, fruit", "taken_on": "d", "seconds": 9, "file": "v.mp4", "still": "v.webp"}
        with open(os.path.join(self.got, "photos.json"), "w") as f:
            json.dump({"uses": [{"photos": [photo], "videos": [video]}]}, f)
        self.doc = copy.deepcopy(PH.P); self.doc.update(status="live", approved=[])
        K.keep(self.got, ["lynkstock:7", "market:8"], self.doc, self.root)

    def show(self, use="lynkstock", **k):
        return PH.show(use, doc=self.doc, root=self.root, **k)

    def test_the_library_holds_each_once_in_the_owner_s_two_folders(self):
        self.assertTrue(os.path.exists(os.path.join(self.root, "lynkphotos", "pixabay", "7.section.phone.480.webp")))
        self.assertTrue(os.path.exists(os.path.join(self.root, "lynkvideos", "pixabay", "8.mp4")))
        self.doc["uses"].append({**PH.USES["lynkstock"], "id": "again"})
        K.keep(self.got, ["again:7"], self.doc, self.root)
        self.assertEqual([r["uses"] for r in self.doc["approved"]], [["lynkstock", "again"], ["market"]])
        self.assertEqual(self.show("again")["picture"]["id"], 7)

    def test_only_a_fitting_unchanged_photo_goes_in(self):
        for pick in ("lynkmpay:7", "booking_flights:7", "lynkpos:7"):
            with self.assertRaises(ValueError):
                K.keep(self.got, [pick], self.doc, self.root)
        with open(os.path.join(self.got, "a.webp"), "wb") as f:
            f.write(b"other")
        self.doc["approved"] = []
        with self.assertRaises(ValueError):
            K.keep(self.got, ["lynkstock:7"], self.doc, self.root)

    def test_an_approved_whole_photo_shows(self):
        self.assertEqual(self.show()["kind"], "photo")

    def test_the_drawing_steps_in_every_other_time(self):
        self.assertEqual(self.show("lynkmpay")["why"], "decided")
        self.assertEqual(self.show("lynkpos")["why"], "none_approved")
        self.assertEqual(self.show("market")["kind"], "video")
        self.assertEqual(self.show(screen="payment")["why"], "protected_screen")
        self.assertEqual(self.show(lite=True)["why"], "lite")
        self.assertEqual(self.show(contrast=True)["why"], "contrast")
        path = os.path.join(self.root, "lynkphotos", "pixabay", "7.section.phone.480.webp")
        with open(path, "wb") as f:
            f.write(b"changed")
        self.assertEqual(self.show(), {"kind": "drawing", "visual": "product-stock", "why": "file_missing_or_changed"})
        os.remove(path)
        self.assertEqual(self.show()["visual"], "product-stock")
        self.doc["approved"][0]["places"]["section"]["phone"]["files"][0]["file"] = "../../../got/a.webp"
        self.assertEqual(self.show()["kind"], "drawing")

    def test_the_library_and_its_index_agree(self):
        for kind in ("photo", "video"):
            for sub in (PH.P["store"][kind + "s"], PH.P["uploads"][kind + "s"]):
                folder = os.path.join(ROOT, sub)
                have = set(os.listdir(folder)) if os.path.isdir(folder) else set()
                self.assertEqual(have, {f["file"] for r in PH.P["approved"] if r["kind"] == kind and PH.folder_of(r, PH.P) == sub for f in PH.files_of(r)}, folder)

    def test_nothing_shows_before_the_owner_says_so(self):
        for u in PH.uses("photo"):
            if PH.P["status"] != "live":
                self.assertEqual(PH.show(u["id"])["kind"], "drawing")


class Switches(unittest.TestCase):
    """The owner's three switches: everything, each service, each picture (30 December 2026)."""

    def setUp(self):
        self.d = tempfile.TemporaryDirectory(); self.addCleanup(self.d.cleanup)
        self.doc = copy.deepcopy(PH.P); self.doc.update(status="live", approved=[])
        for n in (1, 2, 3):
            self.add("photo", n)
        self.add("video", 9)
        self.day = datetime.datetime(2026, 12, 30, tzinfo=datetime.timezone.utc)
        self.s = PhotoSwitch(self.doc, self.d.name, lambda: self.day)

    def add(self, kind, n, **k):
        body = f"{kind}{n}".encode(); f = {"file": f"{n}.x", "sha256": hashlib.sha256(body).hexdigest()}
        row = {"id": n, "kind": kind, "uses": ["lynkstock", "lynkpos"], **k}
        row.update({"places": {"section": {"phone": {"files": [f]}}}} if kind == "photo" else {"files": [f]})
        folder = os.path.join(self.d.name, PH.folder_of(row, self.doc)); os.makedirs(folder, exist_ok=True)
        with open(os.path.join(folder, f["file"]), "wb") as o:
            o.write(body)
        self.doc["approved"].append(row); return row

    def kinds(self, use="lynkstock"):
        """What stands there over twelve days."""
        out = set()
        for i in range(12):
            self.day += datetime.timedelta(days=1); out.add(self.s.show(use)["kind"])
        return out

    def test_all_seven_choices(self):
        want = {"photos_videos": {"photo", "video"}, "photos": {"photo"}, "videos": {"video"}, "lynkomni": {"drawing"},
                "photos_videos_lynkomni": {"photo", "video", "drawing"}, "photos_lynkomni": {"photo", "drawing"}, "videos_lynkomni": {"video", "drawing"}}
        self.assertEqual(set(want), set(self.doc["switch"]["modes"]))
        for mode, kinds in want.items():
            self.s.choose("lynkstock", mode, "Ama", "owner")
            self.assertEqual(self.kinds(), kinds, mode)
        self.assertEqual(self.kinds("lynkpos"), {"photo", "video"})           # another service keeps its own choice

    def test_a_removed_picture_is_replaced_in_the_same_moment_everywhere(self):
        for left in (3, 2, 1, 0):
            now = self.s.show("lynkstock")
            self.assertEqual(now["kind"] != "drawing", True)
            k = PH.key(now["picture"])
            after = self.s.remove(k, "Ama", "owner", "not good")
            self.assertEqual(set(after), {"lynkstock", "lynkpos"})
            for x in after.values():
                self.assertEqual(x["kind"] == "drawing", left == 0)
                self.assertNotEqual(x["kind"] != "drawing" and PH.key(x["picture"]), k)
        self.s.put_back(k, "Ama", "owner")
        self.assertEqual(PH.key(self.s.show("lynkstock")["picture"]), k)

    def test_an_own_picture_takes_its_place_first(self):
        row = self.add("photo", "own1", source="lynkomni")
        self.s.uploaded(row, "Ama", "owner")
        for i in range(5):
            self.day += datetime.timedelta(days=1)
            self.assertEqual(self.s.show("lynkstock")["picture"]["id"], "own1")
        self.s.remove(PH.key(row), "Ama", "owner", "old")
        self.assertNotEqual(self.s.show("lynkstock")["picture"]["id"], "own1")

    def test_the_main_switch_and_the_page_before_its_service(self):
        self.s.choose("lynkstock", "videos", "Ama", "owner")
        self.s.set_main(False, "Ama", "owner")
        self.assertEqual(self.kinds(), {"drawing"})
        self.s.set_main(True, "Ama", "owner")
        self.assertEqual(self.kinds(), {"video"})
        sw = {"chosen": {"lynkbooking": "photos", "booking_flights": "lynkomni"}}
        self.assertEqual(PH.mode_of(PH.USES["booking_flights"], sw, self.doc), "lynkomni")
        self.assertEqual(PH.mode_of(PH.USES["booking_stays"], sw, self.doc), "photos")

    def test_who_may_and_what_is_written_down(self):
        for act in (lambda: self.s.set_main(False, "Kofi", "staff"), lambda: self.s.choose("lynkstock", "photos", "Kofi", "staff"),
                    lambda: self.s.remove("photo:pixabay:1", "Kofi", "staff", "x"), lambda: self.s.remove("photo:pixabay:1", "Ama", "owner", " "),
                    lambda: self.s.choose("nothing", "photos", "Ama", "owner"), lambda: self.s.choose("lynkstock", "nothing", "Ama", "owner")):
            with self.assertRaises(Refused):
                act()
        self.assertEqual(self.s.log, [])
        self.s.remove("photo:pixabay:1", "Ama", "owner", "blurred")
        self.assertEqual({k: self.s.log[0][k] for k in ("act", "who", "why")}, {"act": "remove", "who": "Ama", "why": "blurred"})
        self.assertIn("lynkmap", self.s.reserves()); self.assertNotIn("lynkstock", self.s.reserves())


class Own(unittest.TestCase):
    def test_an_upload_passes_the_same_checks(self):
        from PIL import Image, ImageFilter
        doc = copy.deepcopy(PH.P); doc["approved"] = []
        with tempfile.TemporaryDirectory() as d, mock.patch.object(G, "faces", return_value=0):
            good = os.path.join(d, "a.png")
            Image.effect_noise((40, 26), 90).resize((1600, 1040), Image.BICUBIC).convert("RGB").save(good)
            with mock.patch.object(G, "scanner", return_value=([], 0)):
                row = K.own(good, ["lynkstock"], doc, d)
                self.assertTrue(os.listdir(os.path.join(d, "lynkphotos", "lynkomni")))
                doc["status"] = "live"
                self.assertEqual(PH.show("lynkstock", doc=doc, root=d)["picture"]["id"], row["id"])
            with mock.patch.object(G, "faces", return_value=1), self.assertRaisesRegex(ValueError, "face"):
                K.own(good, ["lynkstock"], doc, d)
            small = os.path.join(d, "s.png"); Image.new("RGB", (300, 200)).save(small)
            with self.assertRaisesRegex(ValueError, "smaller"):
                K.own(small, ["lynkstock"], doc, d)
            with open(small, "wb") as f:
                f.write(b"<svg>")
            with self.assertRaisesRegex(ValueError, "not a PNG"):
                K.own(small, ["lynkstock"], doc, d)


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
