"""Sample pictures for the picture scanner's tests and shared vectors (made here, never stock or web pictures, no people).
Needs Pillow. Every sample is drawn from numbers so it is the same on every machine."""
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont  # noqa: F401  (Image is used by tests too)


def font(size):
    return ImageFont.load_default(size=size)


def scene(w, h, seed=1, noise=0):
    """A made-up photo: soft colour shading with round shapes, a little blur and optional grain."""
    rnd = random.Random(seed)
    im = Image.new("RGB", (w, h))
    px = im.load()
    for y in range(h):
        for x in range(w):
            px[x, y] = (90 + 80 * x // w, 120 + 60 * y // h, 140)
    d = ImageDraw.Draw(im)
    for _ in range(25):
        x, y, r = rnd.randrange(w), rnd.randrange(h), rnd.randrange(max(2, w // 20), max(3, w // 5))
        d.ellipse([x - r, y - r, x + r, y + r], fill=(rnd.randrange(256), rnd.randrange(256), rnd.randrange(256)))
    im = im.filter(ImageFilter.GaussianBlur(1))
    if noise:
        px = im.load()
        for y in range(h):
            for x in range(w):
                n = rnd.randrange(-noise, noise + 1)
                r, g, b = px[x, y]
                px[x, y] = (max(0, min(255, r + n)), max(0, min(255, g + n)), max(0, min(255, b + n)))
    return im.convert("RGBA")


def with_text(im, text, xy, size, fill=(255, 255, 255, 255)):
    im = im.copy()
    ImageDraw.Draw(im).text(xy, text, font=font(size), fill=fill)
    return im


def with_faint_marks(im, text, size, alpha=40):
    over = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(over)
    for y in range(0, im.height, size * 2 + 10):
        d.text((im.width // 24, y), text, font=font(size), fill=(255, 255, 255, alpha))
    return Image.alpha_composite(im, over)


def qr_like(seed=2, mod=6, n=25):
    """A square code with the three corner squares a QR code has (made-up content)."""
    rnd = random.Random(seed)
    cells = [[rnd.random() < 0.5 for _ in range(n)] for _ in range(n)]
    for ox, oy in ((0, 0), (n - 7, 0), (0, n - 7)):
        for y in range(7):
            for x in range(7):
                cells[oy + y][ox + x] = x in (0, 6) or y in (0, 6) or (2 <= x <= 4 and 2 <= y <= 4)
    for i in range(8):
        for a, b in ((i, 7), (7, i), (n - 8 + i, 7), (n - 8, i), (i, n - 8), (7, n - 8 + i)):
            if 0 <= a < n and 0 <= b < n:
                cells[b][a] = False
    im = Image.new("RGBA", ((n + 8) * mod, (n + 8) * mod), (255, 255, 255, 255))
    d = ImageDraw.Draw(im)
    for y in range(n):
        for x in range(n):
            if cells[y][x]:
                d.rectangle([(x + 4) * mod, (y + 4) * mod, (x + 5) * mod - 1, (y + 5) * mod - 1], fill=(0, 0, 0, 255))
    return im


def bars(seed=3, w=300, h=120):
    rnd = random.Random(seed)
    im = Image.new("RGBA", (w, h), (255, 255, 255, 255))
    d = ImageDraw.Draw(im)
    x, dark = w // 15, True
    while x < w - w // 15:
        bw = rnd.choice([2, 4, 6, 8])
        if dark:
            d.rectangle([x, h // 6, x + bw - 1, h - h // 6], fill=(0, 0, 0, 255))
        x, dark = x + bw, not dark
    return im


def logo(lines_=("Mama Shop",), size=400):
    im = Image.new("RGBA", (size, size), (255, 255, 255, 255))
    d = ImageDraw.Draw(im)
    d.ellipse([size * 35 // 100, size * 15 // 100, size * 65 // 100, size * 45 // 100], fill=(10, 120, 60, 255))
    y = size * 55 // 100
    for t in lines_:
        d.text((size * 15 // 100, y), t, font=font(size // 10), fill=(10, 120, 60, 255))
        y += size * 13 // 100
    return im


def product(size=480):
    im = Image.new("RGBA", (size, size), (255, 255, 255, 255))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([size // 5, size // 8, size * 4 // 5, size * 7 // 8], size // 16, fill=(200, 40, 40, 255))
    d.ellipse([size * 37 // 100, size * 29 // 100, size * 63 // 100, size * 54 // 100], fill=(250, 220, 0, 255))
    return im


def framed(im, bar=0.17):
    out = Image.new("RGBA", im.size, (0, 0, 0, 255))
    inner = im.resize((im.width, int(im.height * (1 - 2 * bar))))
    out.paste(inner, (0, int(im.height * bar)))
    return out


def darker(im, by):
    return im.convert("RGB").point(lambda v: v // by).convert("RGBA")


def brighter(im):
    return im.convert("RGB").point(lambda v: 250 + v // 60).convert("RGBA")


def blurred(im, r=4):
    return im.filter(ImageFilter.GaussianBlur(r))


def pasted(im, part, xy):
    im = im.copy()
    im.paste(part, xy)
    return im


def png_bytes(im):
    import io
    b = io.BytesIO()
    im.save(b, "PNG")
    return b.getvalue()


def samples(size=480):
    """(name, kind, picture, the reasons expected) for the shared vectors and tests."""
    s = size
    base = scene(s, s)
    wide = scene(s, s // 3, seed=3)
    return [
        ("scene", "avatar", base, []),
        ("big_scene", "avatar", scene(2 * s + 17, 2 * s + 17, seed=4), []),
        ("writing", "avatar", with_text(base, "SALE 50% OFF", (s // 8, s * 42 // 100), s // 10), ["text"]),
        ("faint_marks", "avatar", with_faint_marks(base, "SAMPLE PREVIEW", s // 12), ["watermark"]),
        ("corner_mark", "avatar", with_text(base, "(c) studio pix", (s * 79 // 100, s * 95 // 100), max(9, s * 27 // 1000)), ["watermark"]),
        ("blurry", "avatar", blurred(base), ["blurry"]),
        ("blank", "avatar", Image.new("RGBA", (s, s), (200, 30, 30, 255)), ["blank"]),
        ("dark", "avatar", darker(base, 8), ["too_dark"]),
        ("bright", "avatar", brighter(base), ["too_bright"]),
        ("frame", "avatar", framed(base), ["frame"]),
        ("qr", "avatar", pasted(base, qr_like(mod=max(2, s // 80)).resize((s * 38 // 100, s * 38 // 100), Image.NEAREST), (s // 2, s // 2)), ["code"]),
        ("barcode", "product_photo", pasted(product(s), bars(w=s * 6 // 10, h=s // 4), (s // 5, s * 6 // 10)), ["code"]),
        ("cover", "cover", wide, []),
        ("cover_writing", "cover", with_text(wide, "OPEN DAILY 8 TO 8", (wide.width // 8, wide.height // 3), wide.height // 6), ["text"]),
        ("product", "product_photo", product(s), []),
        ("logo_name", "logo", logo(size=s), []),
        ("logo_two_lines", "logo", logo(("Mama Shop", "Kigali"), size=s), []),
        ("logo_wordy", "logo", logo(("Mama Shop", "Best prices", "Call us today"), size=s), ["text"]),
        ("logo_blurry", "logo", blurred(logo(size=s), 3), ["blurry"]),
    ]
