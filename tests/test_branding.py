"""PROFILE AND BRAND UPDATE (owner 2026-12-01, master blueprint 106, build table 106.9 section 5 row): the branding register, the palette
engine (one colour to an accessible light and dark palette, text always WCAG 2.2 AA), initials and the picture rules, with
TypeScript agreeing on the shared vectors, and the picture intake (type from bytes, no SVG or animation, location and camera data
removed, nothing shown before the safety scan)."""
import json, os, struct, subprocess, sys, unittest, zlib

from core import branding as BR
from services import images as I

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _chunk(t, d):
    return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)


def png(w, h, extra=b""):
    raw = b"".join(b"\x00" + b"\x80" * w * 3 for _ in range(h))
    return b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + extra + _chunk(b"IDAT", zlib.compress(raw)) + _chunk(b"IEND", b"")


def jpeg(w, h, app1=b""):
    sof = b"\xff\xc0" + struct.pack(">HBHHB", 11, 8, h, w, 1) + b"\x01\x11\x00"
    seg = (b"\xff\xe1" + struct.pack(">H", len(app1) + 2) + app1) if app1 else b""
    com = b"\xff\xfe" + struct.pack(">H", 9) + b"camera!"
    return b"\xff\xd8" + b"\xff\xe0" + struct.pack(">H", 16) + b"JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00" + seg + com + sof + b"\xff\xda\x00\x08\x01\x01\x00\x00\x3f\x00" + b"\x00" * 20 + b"\xff\xd9"


def webp(w, h, exif=b""):
    vp8x = bytes([0x08 if exif else 0]) + b"\x00\x00\x00" + (w - 1).to_bytes(3, "little") + (h - 1).to_bytes(3, "little")
    body = b"VP8X" + struct.pack("<I", 10) + vp8x
    vp8l = b"\x2f" + ((w - 1) | ((h - 1) << 14)).to_bytes(4, "little") + b"\x00" * 7
    body += b"VP8L" + struct.pack("<I", len(vp8l)) + vp8l + (b"\x00" if len(vp8l) & 1 else b"")
    if exif:
        body += b"EXIF" + struct.pack("<I", len(exif)) + exif + (b"\x00" if len(exif) & 1 else b"")
    return b"RIFF" + struct.pack("<I", 4 + len(body)) + b"WEBP" + body


sys.path.insert(0, os.path.join(ROOT, "tools"))
import picture_samples as PSM  # noqa: E402


def real(im, extra=b""):
    """A made-up picture that passes the scanner, as PNG bytes; extra chunks go after the header."""
    b = PSM.png_bytes(im)
    return b[:33] + extra + b[33:]


class Register(unittest.TestCase):
    def test_vectors_and_the_typescript_register_are_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "branding_vectors.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_every_plan_and_the_safe_screens(self):
        self.assertEqual(set(BR.B["plans"]["every_plan"]), {"avatar", "logo", "cover", "colours", "product_photo"})
        for place in ("payment", "refund", "void", "cash_count", "fiscal", "pin", "sign_in", "security", "app_chrome"):
            self.assertFalse(BR.themed(place), place)
        for place in ("storefront", "product_page", "kiosk", "customer_display", "queue_screen", "customer_email"):
            self.assertTrue(BR.themed(place), place)
        self.assertFalse(set(BR.B["themed_places"]) & set(BR.B["never_themed"]))
        self.assertEqual(BR.KINDS["product_photo"]["count"], 10)
        self.assertNotIn("svg", BR.B["pictures"]["accept"])

    def test_every_palette_keeps_text_readable(self):
        for r in range(0, 256, 51):
            for g in range(0, 256, 51):
                for b in range(0, 256, 51):
                    p = BR.palette("#%02X%02X%02X" % (r, g, b))
                    self.assertTrue(BR.all_pass(p), p)
        self.assertIsNone(BR.palette("red"))
        self.assertTrue(BR.palette("#FFD400")["adjusted"], "a light yellow is moved so its text is readable")

    def test_initials_keep_their_letters_and_case(self):
        self.assertEqual(BR.initials("Grace Uwase"), "GU")
        self.assertEqual(BR.initials("amal"), "a")
        self.assertEqual(BR.initials("李小龙"), "李")
        self.assertEqual(BR.initials("Ẹ̀mí Àdùkẹ́"), "Ẹ̀À")
        self.assertEqual(BR.initials("🙂"), "")


class Intake(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        from services.platform import Platform
        self.p = Platform(); self.p.register("m1", "RW"); self.im = self.p.images

    def test_type_from_the_bytes(self):
        for bad, why in ((b"<svg xmlns='x'></svg>", "svg_or_markup"), (b"GIF89a" + b"\x00" * 40, "gif"), (b"MZ\x90\x00 logo.png", "program"),
                         (b"PK\x03\x04 archive", "program"), (b"hello", "not_a_picture"), (png(200, 200, _chunk(b"acTL", b"\x00" * 8)), "animated")):
            with self.assertRaises(I.PictureRefused) as e:
                I.inspect(bad)
            self.assertEqual(e.exception.reason, why)
        self.assertEqual(I.inspect(png(300, 200)), ("png", 300, 200))
        self.assertEqual(I.inspect(jpeg(640, 480)), ("jpeg", 640, 480))
        self.assertEqual(I.inspect(webp(512, 512)), ("webp", 512, 512))

    def test_location_camera_and_comments_are_removed(self):
        p = png(200, 200, _chunk(b"tEXt", b"GPSLatitude\x001.95") + _chunk(b"eXIf", b"Exif-camera"))
        self.assertNotIn(b"GPSLatitude", I.strip("png", p)); self.assertNotIn(b"Exif-camera", I.strip("png", p))
        self.assertEqual(I.inspect(I.strip("png", p)), ("png", 200, 200))
        j = jpeg(640, 480, b"Exif\x00\x00GPS-here")
        out = I.strip("jpeg", j)
        self.assertNotIn(b"GPS-here", out); self.assertNotIn(b"camera!", out); self.assertIn(b"JFIF", out)
        self.assertEqual(I.inspect(out), ("jpeg", 640, 480))
        w = webp(512, 512, b"Exif\x00\x00GPS")
        out = I.strip("webp", w)
        self.assertNotIn(b"EXIF", out); self.assertEqual(out[20] & 0x08, 0, "the EXIF flag goes with its chunk")
        self.assertEqual(I.inspect(out), ("webp", 512, 512))

    def test_nothing_shows_before_the_scan_and_events_carry_no_picture(self):
        held = real(PSM.logo(size=400), _chunk(b"tEXt", b"x\x00hold"))
        self.im.safety = I.SandboxPictureSafety(hold={__import__("hashlib").sha256(I.strip("png", held)).hexdigest()})
        r = self.im.add("m1", "logo", held)
        self.assertEqual(r["state"], "accepted")
        self.assertEqual(self.im.shown("m1", "logo"), [], "a held picture waits for a person")
        ok = self.im.add("m1", "logo", real(PSM.logo(size=256)))
        self.assertEqual(self.im.shown("m1", "logo"), [ok["picture_id"]], "one logo: the old one is deleted")
        for e in self.p.c.store.since("m1"):
            if e["type"].startswith("Picture"):
                self.assertFalse(any(isinstance(v, (bytes, bytearray)) for v in e["payload"].values()))
                self.assertNotIn("position", e["payload"])

    def test_product_photos_up_to_ten_in_order(self):
        item = "0190f0c0-0000-7000-8000-000000000001"
        ids = [self.im.add("m1", "product_photo", real(PSM.scene(600 + i, 600 + i, seed=10 + i)), for_id=item)["picture_id"] for i in range(10)]
        with self.assertRaises(I.PictureRefused) as e:
            self.im.add("m1", "product_photo", real(PSM.scene(700, 700, seed=99)), for_id=item)
        self.assertEqual(e.exception.reason, "too_many")
        self.im.reorder("m1", item, list(reversed(ids)))
        self.assertEqual(self.im.shown("m1", "product_photo", item)[0], ids[-1], "the first is the cover")
        self.im.remove("m1", ids[0])
        self.assertEqual(len(self.im.shown("m1", "product_photo", item)), 9)
        with self.assertRaises(PermissionError):
            self.im.describe("m1", ids[1], "A red mug", by_person=False)
        self.im.describe("m1", ids[1], "A red mug on a wooden table")

    def test_sizes_and_shapes(self):
        for kind, data, why in (("logo", png(40, 40), "too_small"), ("cover", png(500, 600), None), ("avatar", png(100, 100), "too_small")):
            if why:
                with self.assertRaises(I.PictureRefused) as e:
                    self.im.add("m1", kind, data)
                self.assertEqual(e.exception.reason, why)

    def test_pictures_need_no_partner_anywhere(self):
        """Owner, 2026-12-01: pictures are LynkOmni's own work in every country (own storage and own scan), never a partner."""
        from core import regions
        import providers
        self.assertNotIn("pictures", regions.SERVICES)
        self.assertFalse([i for i in providers.items() if i["id"].startswith("picture")])
        self.assertTrue({"picture_storage", "picture_safety_scan", "picture_processing"} <= {x["id"] for x in providers.registry()["later"]})
        self.assertEqual(self.im.add("m1", "logo", real(PSM.logo(size=256)))["state"], "confirmed")

    def test_brand_colours_and_where_they_show(self):
        out = self.im.set_colours("m1", "#ffd400", "#0A7D3B")
        self.assertTrue(BR.all_pass(out["main"]))
        self.assertTrue(self.im.look("m1", "storefront")["themed"])
        pay = self.im.look("m1", "payment")
        self.assertEqual((pay["themed"], pay["palette"]), (False, None), "payment screens keep LynkOmni's look")
        ev = [e for e in self.p.c.store.since("m1") if e["type"] == "BrandColoursSet"][-1]["payload"]
        self.assertEqual((ev["main"], ev["second"], ev["adjusted"]), ("#FFD400", "#0A7D3B", True))
        self.im.set_colours("m1", None)
        self.assertIsNone(self.im.look("m1", "storefront")["palette"])

    def test_a_persons_picture_follows_their_choice(self):
        person = self.p.account.begin_sign_up("grace.k", "en", 1_800_000_000, adult_confirmed=True)["person"]
        r = self.im.add(person, "avatar", real(PSM.scene(512, 512)))
        self.assertEqual(self.im.shown(person, "avatar", viewer="anyone"), [], "default: only businesses the person deals with")
        self.assertEqual(self.im.shown(person, "avatar", viewer="business"), [r["picture_id"]])
        self.im.set_visibility(person, "nobody")
        self.assertEqual(self.im.shown(person, "avatar", viewer="business"), [])
        self.assertEqual(self.im.shown(person, "avatar", viewer="self"), [r["picture_id"]])
        types = [e["type"] for e in self.p.c.store.since(person)]
        self.assertIn("ProfilePictureChanged", types)


if __name__ == "__main__":
    unittest.main()
