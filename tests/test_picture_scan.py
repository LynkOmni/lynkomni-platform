"""Picture rules and LynkOmni's own scanner (owner request 2026-12-01): every upload shows its best, smallest and largest size, file
size and shape first; a picture that breaks any rule (size, dimensions, shape, writing, watermark, code, frame, blank, dark, bright,
blurry or a double) is refused with every reason at once and keeps nothing; the device and the cloud give the same answer."""
import os, subprocess, sys, unittest

from core import branding as BR, picture_scan as P
from services import images as I

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import picture_samples as PSM  # noqa: E402


def png(im):
    return PSM.png_bytes(im)


class Rules(unittest.TestCase):
    def test_vectors_are_current(self):
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "picture_scan_vectors.py"), "--check"], check=True)

    def test_every_kind_states_its_sizes_and_checks(self):
        for kind, k in BR.KINDS.items():
            for key in ("best", "min", "max", "max_bytes", "ratio"):
                self.assertIn(key, k, f"{kind} {key}")
            self.assertLessEqual(k["min"][0], k["best"][0]); self.assertLessEqual(k["best"][0], k["max"][0])
            self.assertEqual(BR.picture_problems(kind, k["best"][0], k["best"][1], k["max_bytes"]), [], f"the best size of {kind} passes")
            self.assertIn(kind, P.CHECKS, "every kind of picture is scanned")
            for c in ("blurry", "text", "watermark", "code", "blank"):
                self.assertIn(c, P.CHECKS[kind], f"{kind} {c}: owner, 2026-12-01")
            rules = BR.size_rules(kind)
            self.assertEqual(rules["best"], k["best"])
        reasons = BR.B["pictures"]["reasons"]
        for kind in P.CHECKS:
            for c in P.CHECKS[kind]:
                self.assertIn(c, reasons, f"{c} has its fix")

    def test_every_size_rule_broken_is_said_at_once(self):
        got = [p["reason"] for p in BR.picture_problems("cover", 1100, 600, 9_000_000)]
        self.assertEqual(got, ["too_heavy", "too_small", "wrong_shape"])
        small = BR.picture_problems("avatar", 200, 300, 10)
        self.assertEqual(small[0], {"reason": "too_small", "have": [200, 300], "need": [256, 256]})

    def test_samples_give_their_reasons(self):
        for name, kind, im, expect in PSM.samples():
            got = [p["reason"] for p in P.scan(kind, im.width, im.height, im.tobytes())["problems"]]
            self.assertEqual(got, expect, name)


class Intake(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform()
        self.im = self.p.images

    def refused(self, kind, data, **kw):
        with self.assertRaises(I.PictureRefused) as e:
            self.im.add("m1", kind, data, **kw)
        return [p["reason"] for p in e.exception.problems]

    def test_writing_watermarks_codes_and_blur_are_refused_and_nothing_is_kept(self):
        base = PSM.scene(480, 480)
        self.assertEqual(self.refused("avatar", png(PSM.with_text(base, "SALE 50% OFF", (60, 200), 48))), ["text"])
        self.assertEqual(self.refused("avatar", png(PSM.with_faint_marks(base, "SAMPLE PREVIEW", 40))), ["watermark"])
        self.assertEqual(self.refused("avatar", png(PSM.blurred(base))), ["blurry"])
        self.assertEqual(self.refused("logo", png(PSM.blurred(PSM.logo(size=400), 3))), ["blurry"])
        self.assertEqual(self.im.shown("m1", "avatar"), [])
        self.assertFalse(self.im.store.files, "a refused picture keeps nothing")
        self.assertFalse([e for e in self.p.c.store.since("m1") if e["type"].startswith("Picture")])
        self.assertGreaterEqual(self.im.refusal_totals()["text"], 1, "only counts by reason are kept")

    def test_size_and_content_problems_come_together(self):
        bad = PSM.with_text(PSM.scene(240, 240), "SALE 50% OFF", (20, 100), 30)
        got = self.refused("avatar", png(bad))
        self.assertEqual(got[0], "too_small")
        self.assertIn("text", got, "every reason at once")

    def test_a_logos_own_name_is_fine_but_not_a_wall_of_writing(self):
        self.assertEqual(self.im.add("m1", "logo", png(PSM.logo(("Mama Shop", "Kigali"), size=400)))["state"], "confirmed")
        self.assertEqual(self.refused("logo", png(PSM.logo(("Mama Shop", "Best prices", "Call us today"), size=400))), ["text"])

    def test_the_same_product_photo_is_not_added_twice(self):
        item = "0190f0c0-0000-7000-8000-000000000002"
        self.im.add("m1", "product_photo", png(PSM.scene(800, 800, seed=7)), for_id=item)
        self.assertEqual(self.refused("product_photo", png(PSM.scene(800, 800, seed=7)), for_id=item), ["duplicate"])

    def test_ask_for_a_check_keeps_it_hidden_until_a_person_decides(self):
        data = png(PSM.with_text(PSM.scene(480, 480), "SALE 50% OFF", (60, 200), 48))
        r = self.im.add("m1", "avatar", data, ask_for_check=True)
        self.assertEqual(r["state"], "accepted")
        self.assertEqual(self.im.shown("m1", "avatar", viewer="self"), [], "never shown before a person decides")
        with self.assertRaises(PermissionError):
            self.im.decide(r["picture_id"], True, by_staff=False)
        self.im.decide(r["picture_id"], True, by_staff=True)
        self.assertEqual(self.im.shown("m1", "avatar", viewer="self"), [r["picture_id"]])
        self.assertEqual(self.refused("avatar", png(PSM.Image.new("RGBA", (400, 400), (9, 9, 9, 255))), ask_for_check=True), ["too_dark"],
                         "only scan reasons a person may look at again can be asked about")


if __name__ == "__main__":
    unittest.main()
