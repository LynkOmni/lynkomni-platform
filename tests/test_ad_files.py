"""Photos and videos of adverts in the cloud (LynkAds Studio; build section 12), on real files, every size worked by hand."""
import base64, json, os, unittest, zlib

from services.ad_files import FileRefused
from services.control import COMPANY
from services.images import PictureRefused
from services.platform import Platform
from tests.test_ad_sales import T0, plan
from tools import picture_samples as PSA

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "contract", "vectors", "video-read.v1.json"), encoding="utf-8") as _f:
    VIDEOS = {v["name"]: (zlib.decompress(base64.b64decode(v["z"])), v["out"]) for v in json.load(_f)["videos"]}
PHOTO = PSA.png_bytes(PSA.scene(1200, 900))


def block(kind, f, **kw):
    return {"format": kind, "files": [{**f, "alt": "A loaf of bread", "crop": {}}], "cover": None, "cut": [0, 0], "quiet": False, "captions": [], "products": [], **kw}


class Intake(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.p = Platform(); self.x = self.p.ad_sales; self.s = self.x.studio
        for m in ("m1",): self.p.register(m, "RW")
        self.x.team("una", "acme"); self.x.team("kai", "zeta"); self.x.team("nia", "staff"); self.x.team("ola", "staff")
    def tearDown(self): os.environ.pop("LYNK_MODE", None)

    def live(self, media):
        i = self.x.draft("una", plan(media=media)); self.assertEqual(self.x.check(i, T0), []); self.assertEqual(self.x.send("una", i, T0), "")
        return i

    def test_the_cloud_reads_the_file_itself(self):
        f = self.s.photo("acme", PHOTO)
        self.assertEqual((f["type"], f["w"], f["h"], f["bytes"]), ("png", 1200, 900, len(PHOTO)))
        lie = {**f, "w": 9000, "h": 9000, "bytes": 5, "type": "webp", "src": "data:x"}
        i = self.x.draft("una", plan(media=block("photo", lie))); kept = self.x.desk.ads[i]["media"]["files"][0]
        self.assertEqual((kept["w"], kept["h"], kept["bytes"], kept["type"], kept["alt"]), (1200, 900, len(PHOTO), "png", "A loaf of bread")); self.assertNotIn("src", kept)

    def test_a_file_belongs_to_one_advertiser(self):
        f = self.s.photo("acme", PHOTO)
        with self.assertRaises(FileRefused): self.x.draft("kai", plan(media=block("photo", f)))
        with self.assertRaises(FileRefused): self.x.draft("una", plan(media=block("photo", {**f, "id": "x"})))
        with self.assertRaises(FileRefused): self.x.draft("una", plan(media=block("video", f)))       # a photo is not a video
        self.assertEqual(len(self.s.library("acme")), 1); self.assertEqual(self.s.library("zeta"), [])

    def test_a_photo_that_breaks_a_rule_is_refused_with_its_reasons(self):
        with self.assertRaises(PictureRefused) as e: self.s.photo("acme", PSA.png_bytes(PSA.scene(500, 400)))
        self.assertIn("too_small", [p["reason"] for p in e.exception.problems])
        with self.assertRaises(PictureRefused): self.s.photo("acme", b"MZ not a picture")

    def test_a_photo_asked_about_waits_for_the_look_and_never_joins_another_desk(self):
        blurry = PSA.png_bytes(PSA.blurred(PSA.scene(1200, 900), 12))
        with self.assertRaises(PictureRefused): self.s.photo("acme", blurry)
        f = self.s.photo("acme", blurry, ask=True); self.assertTrue(f["asked"])
        self.assertNotIn(f["id"], self.p.look_review.desk.cases)
        i = self.live(block("photo", f)); self.assertIn("asked", self.x.waiting(T0)[0]["signs"])
        self.assertEqual(self.x.look("nia", i, "approved", now=T0), "")
        self.assertEqual(self.p.images.pics.get(f["id"])["state"], "confirmed"); self.assertEqual(self.x.drawn(self.x.camp[i])["format"], "photo")

    def test_a_running_advert_goes_back_to_words_when_its_photo_is_hidden(self):
        f = self.s.photo("acme", PHOTO); i = self.live(block("photo", f)); self.x.look("nia", i, "approved", now=T0); cid = self.x.camp[i]
        self.assertEqual(self.x.drawn(cid)["format"], "photo"); self.assertEqual(self.x.drawn(cid, lite=True)["format"], "words")
        self.p.images.pics.get(f["id"])["state"] = "accepted"                                       # hidden after a report
        self.assertEqual((self.x.drawn(cid)["format"], self.x.drawn(cid)["media"]), ("words", None))

    def test_a_file_in_use_stays_until_its_advert_ends(self):
        f = self.s.photo("acme", PHOTO); i = self.live(block("photo", f))
        self.assertEqual(self.x.remove_file("kai", f["id"]), "file"); self.assertEqual(self.x.remove_file("una", f["id"]), "used")
        self.x.end("una", i); self.assertEqual(self.x.remove_file("una", f["id"]), ""); self.assertEqual(self.s.library("acme"), [])

    def test_videos(self):
        seen = 0
        for name, (data, out) in VIDEOS.items():
            why = "refused" in out or out["ms"] < 5000 or out["codec"] not in ("h264", "vp8", "vp9", "av1")
            if why:
                with self.assertRaises(FileRefused): self.s.video("acme", data)
            else:
                f = self.s.video("acme", data); seen += 1; self.assertEqual({k: f[k] for k in out}, out)
        for bad in (b"", b"MZ123", PHOTO):
            with self.assertRaises(FileRefused): self.s.video("acme", bad)
        self.assertEqual(len(self.s.library("acme")), seen)

    def test_new_words_and_files_wait_while_the_old_ones_show(self):
        f, g = self.s.photo("acme", PHOTO), self.s.photo("acme", PSA.png_bytes(PSA.scene(1000, 1000, seed=5)))
        i = self.live(block("photo", f)); self.x.look("nia", i, "approved", now=T0); cid = self.x.camp[i]
        self.assertEqual(self.x.words("una", i, {"en": "Warm bread"}, T0, {"now": block("photo", {**g, "id": "gone"})}), "file")
        self.assertEqual(self.x.words("una", i, {"en": "Warm bread"}, T0, {"now": block("photo", g)}), "")
        self.assertEqual(self.x.drawn(cid)["media"]["files"][0]["id"], f["id"])
        self.x.look("nia", i, "approved", now=T0); self.assertEqual(self.x.drawn(cid)["media"]["files"][0]["id"], g["id"])

    def test_the_log_holds_no_words_or_file_bytes(self):
        self.s.photo("acme", PHOTO)
        e = self.p.c.store.of(COMPANY, "adfile.added")
        self.assertEqual(set(e[0]["payload"]), {"file", "kind", "held"})


if __name__ == "__main__": unittest.main()
