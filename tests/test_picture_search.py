"""LynkMarket's search with a picture (section 7): what a picture looks like (core/picture_look.py) and a product's own number. The
pictures are drawn here, as a shop would show an item and as a buyer would photograph it: other light, place, size, noise and background."""
import json, os, random, unittest
from PIL import Image, ImageDraw, ImageEnhance

from core import market as M, picture_look as PL
from tests import test_branding as TB
from tests.test_market_care import Care, T0

RED, BLUE, GREEN, YELLOW, BLACK, BROWN, WHITE = (200, 40, 40), (40, 80, 190), (40, 150, 70), (230, 190, 40), (30, 30, 34), (130, 80, 45), (245, 245, 245)


def thing(kind, colour, size=(320, 320), back=(250, 250, 250), at=(0.5, 0.5), scale=0.7, turn=0, light=1.0, noise=0, seed=1):
    W, H = size; im = Image.new("RGB", (400, 400), back); d = ImageDraw.Draw(im); dark = tuple(c * 6 // 10 for c in colour)
    if kind == "bag": d.rounded_rectangle([70, 140, 330, 370], 18, fill=colour); d.arc([130, 40, 270, 240], 180, 360, fill=colour, width=22); d.rectangle([70, 200, 330, 214], fill=dark)
    if kind == "bottle": d.rounded_rectangle([140, 130, 260, 385], 24, fill=colour); d.rectangle([176, 50, 224, 140], fill=colour); d.rectangle([170, 20, 230, 52], fill=dark); d.rectangle([140, 220, 260, 300], fill=(240, 240, 230))
    if kind == "shirt": d.polygon([(110, 60), (20, 140), (70, 200), (110, 165), (110, 370), (290, 370), (290, 165), (330, 200), (380, 140), (290, 60), (240, 60), (200, 95), (160, 60)], fill=colour)
    if kind == "shoe": d.polygon([(30, 150), (120, 140), (190, 220), (330, 250), (375, 300), (375, 330), (30, 330)], fill=colour); d.rectangle([30, 318, 375, 345], fill=dark)
    if kind == "ball": d.ellipse([50, 50, 350, 350], fill=colour); d.line([(60, 160), (340, 240)], fill=dark, width=14); d.line([(200, 50), (200, 350)], fill=dark, width=14)
    if kind == "phone": d.rounded_rectangle([120, 20, 280, 380], 26, fill=colour); d.rectangle([134, 50, 266, 350], fill=(200, 215, 235))
    im = im.rotate(turn, fillcolor=back); s = int(min(W, H) * scale * 1.15); part = im.resize((s, s)); out = Image.new("RGB", (W, H), back); out.paste(part, (int(W * at[0] - s / 2), int(H * at[1] - s / 2)))
    out = ImageEnhance.Brightness(out).enhance(light); r = random.Random(seed)
    if noise: px = out.load(); [px.__setitem__((x, y), tuple(max(0, min(255, c + r.randrange(-noise, noise + 1))) for c in px[x, y])) for x in range(W) for y in range(H)]
    return out


def seen(im): return PL.look(*im.size, im.convert("RGBA").tobytes())


KINDS = ["bag", "bottle", "shirt", "shoe", "ball", "phone"]
SHOP = {f"{k}-{n}": seen(thing(k, c)) for k in KINDS for n, c in (("red", RED), ("blue", BLUE), ("green", GREEN), ("black", BLACK))}
GOODS = [{"id": i, "category": "clothing", "live": True, "looks": [k]} for i, k in SHOP.items()]
PHOTOS = [{"light": 0.8, "noise": 12}, {"light": 1.12, "at": (0.42, 0.56), "scale": 0.5}, {"back": (205, 190, 170), "turn": 5, "noise": 8}, {"size": (480, 300), "at": (0.6, 0.5), "scale": 0.8, "turn": -4, "light": 0.9}]
COLOURS = {"red": RED, "blue": BLUE, "green": GREEN, "black": BLACK}


class Looks(unittest.TestCase):
    def test_a_photo_of_an_item_finds_that_item_first(self):
        wrong = []
        for i in SHOP:
            k, n = i.split("-")
            for q, o in enumerate(PHOTOS):
                got = PL.alike(seen(thing(k, COLOURS[n], **o)), GOODS, lambda x: True)
                if got[:1] != [i]: wrong.append((i, q, got[:3]))
        self.assertEqual(wrong, [])

    def test_something_no_shop_sells_finds_nothing(self):
        for k, c in (("shirt", YELLOW), ("phone", BROWN)):
            only = [g for g in GOODS if g["id"].split("-")[0] not in (k,)]
            self.assertEqual(PL.alike(seen(thing(k, c)), only, lambda x: True), [], k)

    def test_a_look_is_not_a_picture_and_nothing_else_passes_for_one(self):
        k = SHOP["bag-red"]; self.assertTrue(PL.valid(k)); self.assertLess(len(json.dumps(k)), 200)
        for bad in (None, {}, {**k, "name": "x"}, {**k, "colours": k["colours"][:3]}, {**k, "shape": "zz"}, {**k, "wide": True}, {**k, "colours": [-1] * 15}): self.assertFalse(PL.valid(bad))
        self.assertIsNone(PL.look(4, 4, b"\x00" * 64)); self.assertIsNone(PL.look(20, 20, b"\x00")); self.assertEqual(PL.apart(k, k), 0); self.assertTrue(PL.valid(PL.look(20, 20, b"\x00" * 1600)))

    def test_products_numbers(self):
        for good, out in (("4006381333931", "04006381333931"), ("0 36000-29145 2", "00036000291452"), ("036000291452", "00036000291452"), ("96385074", "00000096385074"), ("٤٠٠٦٣٨١٣٣٣٩٣١", "04006381333931")): self.assertEqual(M.product_code(good), out)
        for bad in ("4006381333932", "400638133393", "", None, "rice", "00000000", "0788123456"): self.assertIsNone(M.product_code(bad), bad)


class Served(Care):
    def test_the_cloud_gets_a_look_or_a_number_never_a_picture(self):
        k = self.k; k.put(self.m, "Rice", "pantry", 30000, on_hand_milli=9000, listing=self.rice, code="4006381333931", now=T0)
        self.assertEqual(k.with_picture(code="4006381333931"), {"same": [self.rice], "alike": []}); self.assertEqual(M.find(list(k.listings.values()), "4006381333931")["ids"], [self.rice]); self.assertEqual(k.with_picture(code="96385074")["same"], [])
        self.p.images.add(self.m, "product_photo", TB.real(thing("bag", RED, size=(700, 700), noise=6)), for_id=self.oil)
        near, far = seen(thing("bag", RED, light=0.85)), seen(thing("shoe", GREEN)); self.assertEqual(k.with_picture(look=near)["alike"], [self.oil]); self.assertEqual(k.with_picture(look=far)["alike"], [])
        k.take_down(self.m, self.oil); self.assertEqual(k.with_picture(look=near)["alike"], [])
        for bad in ({"look": {"src": "data:"}}, {"code": "12"}, {}):
            with self.assertRaises(ValueError): k.with_picture(**bad)
        with self.assertRaises(ValueError): k.put(self.m, "Tea", "pantry", 100, code="4006381333932")


for _n in [n for n in dir(Care) if n.startswith("test_") and n not in vars(Served)]: setattr(Served, _n, None)          # they run in tests/test_market_care.py
