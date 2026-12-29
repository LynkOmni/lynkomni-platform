"""The wide pictures behind LynkBooking's main pages (1600 x 720): one for each page, in day (light) and night (dark).

Same rules as every other illustration: only token colours, no words, no faces and no people. Parts that move carry a
class (bk-…); web/shell/booksite.css moves them, and nothing moves under reduced motion or in light mode."""
import math
from .kit import el, group, path, circ, rr, line, n
from .scenes import scene

W, H = 1600, 720


class Sky:
    """The colours of one hero, day or night, all from the tokens."""

    def __init__(s, p):
        from design import generate as g
        t = g.resolved(p.theme); s.t, s.night = t, p.theme in ("dark", "contrast-dark")
        c = lambda a, b: t[b] if s.night else t[a]
        s.top, s.mid, s.low = c("vcard-hub-accent", "vcard-hub-deep"), c("brand-subtle", "vcard-hub-bg"), c("status-warning-bg", "vcard-core-bg")
        s.sun, s.glow = c("vcard-gold-light", "vcard-silver-light"), c("status-warning-border", "vcard-hub-light")
        s.far, s.hill, s.near = c("status-info-border", "status-info-bg"), c("chat-line-rule", "brand-subtle"), c("brand-primary", "chat-own-bg")
        s.deep, s.brand, s.soft = c("brand-ink", "vcard-core-deep"), t["brand-primary"], c("chat-own-bg", "chat-line-rule")
        s.cloud, s.shade = c("bg-surface", "chat-own-bg"), c("vcard-silver-light", "status-info-bg")
        s.water, s.wave = c("accent-booking", "vcard-hub-bg"), c("vcard-hub-accent", "accent-booking")
        s.body, s.under = c("bg-surface", "vcard-silver-light"), c("vcard-hub-accent", "vcard-silver-dark")
        s.glass, s.lamp = c("vcard-hub-light", "vcard-hub-deep"), c("accent-exchange", "accent-exchange")
        s.leaf, s.leaf2, s.gold = c("accent-essential", "status-success-bg"), c("status-success-text", "status-success-border"), t["vcard-omni-accent"]
        s.wall, s.wall2, s.dark = c("bg-surface", "status-info-bg"), c("chat-own-bg", "chat-own-bg"), c("text-primary", "vcard-core-deep")
        s.red, s.blue, s.teal = c("status-danger-border", "status-danger-border"), t["vcard-hub-light"], t["vcard-edge-light"]
        s.window = c("vcard-hub-accent", "accent-exchange")


def plain(*body, **kw): return group(*body, stroke="none", **kw)
def cls(name, *body, **kw): return group(*body, class_=name, **kw)
def at(x, y, body, s=1.0): return group(body, transform=f"translate({n(x)} {n(y)})" + (f" scale({n2(s)})" if s != 1 else ""))
def n2(x): return f"{x:.2f}".rstrip("0").rstrip(".")


def fade(i, a, b, y=False, oa="1", ob="1"):
    return el("linearGradient", el("stop", offset="0", stop_color=a, stop_opacity=oa), el("stop", offset="1", stop_color=b, stop_opacity=ob), id=i, x1="0", y1="0", x2="0" if y else "1", y2="1" if y else "0")


def sky(k, s, sx=1230, sy=190, r=84):
    g = el("linearGradient", el("stop", offset="0", stop_color=s.top), el("stop", offset=".55", stop_color=s.mid), el("stop", offset="1", stop_color=s.low), id=f"{k}s", x1="0", y1="0", x2="0", y2="1")
    halo = el("radialGradient", el("stop", offset="0", stop_color=s.glow, stop_opacity=".8"), el("stop", offset="1", stop_color=s.glow, stop_opacity="0"), id=f"{k}h")
    stars = "".join(circ((i * 197 + 61) % W, (i * 89 + 23) % 330, 1.4 + i % 3 * .7, s.sun, opacity=".8") for i in range(46)) if s.night else ""
    return el("defs", g, halo) + rr(0, 0, W, H, 0, f"url(#{k}s)") + (cls("bk-twinkle", stars) if stars else "") + circ(sx, sy, r * 3, f"url(#{k}h)") + cls("bk-sun", circ(sx, sy, r, s.sun) + (circ(sx + 26, sy - 18, r * .16, s.under, opacity=".5") + circ(sx - 22, sy + 20, r * .22, s.under, opacity=".4") if s.night else ""))


def cloud(x, y, k, s, o=1):
    b = path("M40 90a40 40 0 0 1 6-79 62 62 0 0 1 116-14 48 48 0 0 1 78 34 30 30 0 0 1-8 59z", fill=s.cloud) + path("M40 90a40 40 0 0 1-30-34c40 24 180 24 250 2a30 30 0 0 1-28 32z", fill=s.shade, opacity=".55")
    return at(x, y, b, k) if o == 1 else group(at(x, y, b, k), opacity=str(o))


def clouds(s, rows):
    return "".join(cls(f"bk-drift{i + 1}", "".join(cloud(x, y, k, s, o) for x, y, k, o in r)) for i, r in enumerate(rows))


def ridge(pts, fill, base=H, **kw):
    d = f"M0 {base}V{pts[0]}" + "".join(f"C{n((i + .5) * W / (len(pts) - 1))} {pts[i]} {n((i + .5) * W / (len(pts) - 1))} {pts[i + 1]} {n((i + 1) * W / (len(pts) - 1))} {pts[i + 1]}" for i in range(len(pts) - 1)) + f"V{base}z"
    return path(d, fill=fill, **kw)


def peaks(pts, fill, snow=None, base=H):
    out = path("M0 %d" % base + "".join(f"L{x} {y}" for x, y in pts) + f"L{W} {base}z", fill=fill)
    if snow:
        for i in range(1, len(pts) - 1):
            (x0, y0), (x, y), (x1, y1) = pts[i - 1], pts[i], pts[i + 1]
            if y < y0 and y < y1:
                a, b = .24, .24
                out += path(f"M{x} {y}L{n(x + (x0 - x) * a)} {n(y + (y0 - y) * a)}l{n((x - x0) * a * .5)} -10l{n((x - x0) * a * .5 + (x1 - x) * b * .5)} 16L{n(x + (x1 - x) * b)} {n(y + (y1 - y) * b)}z", fill=snow, opacity=".9")
    return out


def tower(x, w, h, fill, s, base, lit=0, step=26, roof=""):
    win = "".join(rr(x + 10 + c * 22, base - h + 16 + r * step, 10, 13, 2, s.window if (r * 3 + c * 5 + int(x)) % 4 else s.wall, opacity=".9" if (r + c + int(x)) % 3 else ".45", class_="bk-lit" if (r * 7 + c * 3 + int(x)) % 11 == lit else None) for r in range(int((h - 24) // step)) for c in range(int((w - 14) // 22)))
    top = {"dome": path(f"M{n(x)} {n(base - h)}a{n(w / 2)} {n(w / 2)} 0 0 1 {n(w)} 0z", fill=fill), "spire": path(f"M{n(x + w / 2)} {n(base - h - 70)}L{n(x + w)} {n(base - h)}H{n(x)}z", fill=fill), "step": rr(x + w * .22, base - h - 26, w * .56, 30, 2, fill)}.get(roof, "")
    return top + rr(x, base - h, w, h + 6, 3, fill) + win


def city(s, base, spec, fills, x0=0):
    out, x = "", x0
    for i, (w, h, r) in enumerate(spec): out += tower(x, w, h, fills[i % len(fills)], s, base, i % 11, roof=r); x += w + 6
    return out


def tree(x, y, k, s, c=None):
    return at(x, y, rr(-5, -46, 10, 48, 4, s.deep) + circ(0, -78, 40, c or s.leaf) + circ(-22, -58, 26, c or s.leaf) + circ(24, -60, 28, s.leaf2) + circ(-8, -92, 16, s.soft, opacity=".25"), k)


def palm(x, y, k, s):
    fr = "".join(path(f"M0 -190C{a} {-230 - abs(b) * .1:.0f} {c} {b - 200} {d} {b - 170}C{c * .8:.0f} {b - 180} {a} -200 0 -190z", fill=f) for a, b, c, d, f in ((-30, -10, -90, -120, s.leaf2), (-26, 34, -72, -92, s.leaf), (30, -10, 90, 120, s.leaf), (26, 34, 72, 92, s.leaf2), (0, -60, -40, -66, s.leaf), (0, -60, 40, 66, s.leaf2)))
    return at(x, y, path("M-9 0C-6 -70 -14 -130 -4 -190h9C2 -130 12 -70 11 0z", fill=s.deep) + cls("bk-sway", fr) + circ(-6, -184, 8, s.lamp) + circ(8, -182, 8, s.lamp), k)


def plane(s):
    wins = "".join(rr(146 + i * 21, 45, 10, 14, 4, s.glass) for i in range(15))
    return (path("M262 40L206 -34h34l108 72z", fill=s.under) + path("M28 40L-14 -62h50L112 34z", fill=s.brand) + path("M-14 -62h50l8 10H-10z", fill=s.gold) +
            path("M16 34C30 28 60 26 96 26H430c66 0 104 20 118 38-12 18-52 30-118 30H176C104 94 44 70 16 34z", fill=s.body) + path("M46 58c40 24 86 36 130 36h254c66 0 106-12 118-30-30 12-70 14-118 14H176C122 78 82 70 46 58z", fill=s.under) + wins +
            rr(112, 40, 16, 30, 4, "none", stroke=s.under, stroke_width="3") + path("M478 42c22 2 38 8 48 15l-14 4c-14 2-28 0-38-3z", fill=s.glass) + path("M36 52L-22 74h34l66-14z", fill=s.brand) +
            path("M258 70L120 176h62L372 74z", fill=s.soft) + path("M258 70l-22 17h58l24-15z", fill=s.near, opacity=".5") + path("M120 176l-14 -26 10 -2 40 28z", fill=s.brand) + rr(206, 100, 74, 30, 14, s.brand) + rr(268, 102, 12, 26, 6, s.dark))


def pin(x, y, s, c=None, k=1.0):
    return at(x, y, el("ellipse", cx="0", cy="2", rx="14", ry="5", fill=s.dark, opacity=".22") + cls("bk-bob", path("M0 0C-22 -30 -30 -42 -30 -58a30 30 0 0 1 60 0c0 16-8 28-30 58z", fill=c or s.brand) + circ(0, -58, 12, s.body)), k)


@scene("hero-flight")
def _flight(p):
    s = Sky(p)
    route = path("M150 500C420 150 1010 110 1430 392", stroke=s.brand, stroke_width="4", stroke_dasharray="4 16", stroke_linecap="round", opacity=".7", class_="bk-dash")
    trail = path("M-700 60C-420 44 -200 46 20 46v14C-200 62 -420 70 -700 78z", fill=s.body, opacity=".5") + path("M-560 92C-300 78 -100 74 40 72v9C-100 86 -300 96 -560 106z", fill=s.body, opacity=".32")
    town = city(s, 640, [(70, 150, ""), (54, 220, "spire"), (92, 120, "step"), (66, 260, ""), (80, 180, "dome"), (58, 130, ""), (96, 210, "step"), (62, 300, "spire"), (84, 150, ""), (70, 230, ""), (90, 120, "dome"), (60, 190, ""), (78, 260, "step"), (66, 140, ""), (92, 200, ""), (58, 280, "spire"), (86, 150, ""), (74, 210, "step"), (68, 130, "")], [s.far, s.hill, s.far])
    return plain(sky("f", s) + clouds(s, [[(90, 120, .7, .8), (980, 70, .6, .7), (1330, 300, .5, .6)]]) + peaks([(0, 520), (140, 420), (300, 520), (470, 380), (650, 520), (860, 400), (1040, 510), (1230, 370), (1420, 500), (1600, 410)], s.hill, s.cloud) +
                 cls("bk-town", town) + ridge([640, 610, 640, 600, 630, 606], s.near) + ridge([680, 660, 676, 650, 672, 656], s.deep) + route + pin(150, 506, s) + pin(1430, 398, s, s.lamp) +
                 cls("bk-fly", at(930, 236, trail + plane(s), 1)) + clouds(s, [[], [(240, 340, 1.05, 1), (1210, 460, 1.2, .95)], [(-60, 540, 1.6, .95), (760, 585, 1.5, .9), (1330, 580, 1.4, .95)]]))


@scene("hero-stays")
def _stays(p):
    s = Sky(p)
    sea = rr(0, 470, W, 260, 0, s.water) + "".join(rr((i * 233) % 1560, 490 + (i * 37) % 120, 60 + i % 4 * 26, 4, 2, s.wave, opacity=".55", class_=f"bk-wave{i % 3 + 1}") for i in range(22))
    def hotel(x, y):
        fl = "".join(rr(x + 24 + c * 62, y - 372 + r * 62, 44, 40, 6, s.window, opacity=".95" if (r + c) % 3 else ".5", class_="bk-lit" if (r * 5 + c) % 7 == 2 else None) + rr(x + 20 + c * 62, y - 332 + r * 62, 52, 8, 3, s.near) for r in range(5) for c in range(6))
        return rr(x + 60, y - 436, 290, 50, 8, s.soft) + rr(x, y - 396, 410, 400, 12, s.wall) + rr(x, y - 396, 410, 14, 6, s.brand) + fl + rr(x + 150, y - 70, 110, 74, 8, s.glass) + path(f"M{x + 120} {y - 74}h170l20 -30H{x + 100}z", fill=s.brand) + rr(x + 203, y - 66, 4, 70, 0, s.wall)
    house = lambda x, y, k: at(x, y, path("M-20 -120L90 -200 200 -120z", fill=s.near) + rr(0, -122, 180, 124, 6, s.wall) + rr(22, -96, 44, 44, 6, s.window, class_="bk-lit") + rr(112, -96, 44, 44, 6, s.window) + rr(72, -62, 38, 64, 5, s.brand) + rr(146, -196, 20, 40, 3, s.deep) + cls("bk-smoke", circ(158, -214, 10, s.cloud, opacity=".7") + circ(170, -236, 14, s.cloud, opacity=".5") + circ(186, -264, 18, s.cloud, opacity=".3")), k)
    pool = el("ellipse", cx="800", cy="676", rx="250", ry="34", fill=s.body) + el("ellipse", cx="800", cy="674", rx="234", ry="27", fill=s.wave) + "".join(rr(660 + i * 64, 664 + i % 3 * 9, 40, 3, 2, s.body, opacity=".8", class_=f"bk-wave{i % 3 + 1}") for i in range(5))
    shade = lambda x, y, c: at(x, y, rr(-3, -92, 6, 94, 3, s.body) + path("M-70 -88C-60 -140 60 -140 70 -88z", fill=c) + path("M-24 -88C-20 -140 20 -140 24 -88z", fill=s.body) + rr(-64, -14, 90, 9, 4, s.body) + path("M-64 -14l-24 -30 8 -5 26 32z", fill=s.body))
    return plain(sky("t", s, 760, 330, 92) + clouds(s, [[(160, 90, .8, .8), (1040, 60, .7, .8)], [(520, 150, .55, .7), (1380, 170, .6, .7)]]) + ridge([400, 440, 390, 450, 420, 440, 400], s.far, 500) + sea + cls("bk-float", at(560, 520, path("M0 0h150l-22 34H22z", fill=s.body) + path("M70 -110V-6h-60z", fill=s.brand) + path("M80 -120V-6h66z", fill=s.soft))) +
                 ridge([600, 588, 610, 596, 604, 590], s.gold, opacity=".85") + hotel(1040, 640) + house(210, 632, 1.15) + ridge([660, 646, 654, 640, 652, 644], s.leaf2) + pool + shade(560, 664, s.brand) + shade(1010, 670, s.lamp) + palm(130, 690, 1.3, s) + palm(1500, 690, 1.35, s) + palm(960, 652, .95, s) + tree(470, 660, .8, s))


def wheel(x, y, r, s): return at(x, y, circ(0, 0, r, s.dark) + cls("bk-spin", circ(0, 0, r * .58, s.under) + "".join(rr(-r * .06, -r * .56, r * .12, r * 1.12, 1, s.dark, transform=f"rotate({a})") for a in (0, 60, 120)) + circ(0, 0, r * .16, s.brand)))


def car(s, c, taxi=False):
    return (path("M10 92C10 66 26 60 60 56L108 16C116 8 128 6 142 6h104c18 0 30 6 42 18l34 34c44 4 62 14 64 38v14c0 8-4 10-12 10H22C12 120 10 112 10 92z", fill=c) + path("M122 24c4-4 10-6 18-6h40v40H86z", fill=s.glass) + path("M190 18h54c12 0 20 4 28 12l28 28H190z", fill=s.glass) +
            path("M96 54l34-32h12L108 54z", fill=s.body, opacity=".35") + rr(204, 70, 28, 6, 3, s.dark, opacity=".4") + path("M352 72c18 2 28 6 32 16h-32z", fill=s.sun) + rr(12, 72, 14, 18, 4, s.red) + rr(10, 104, 376, 12, 5, s.dark, opacity=".35") + (rr(160, -12, 60, 20, 6, s.sun) if taxi else "") +
            wheel(92, 118, 34, s) + wheel(306, 118, 34, s))


@scene("hero-cars")
def _cars(p):
    s = Sky(p)
    road = rr(0, 600, W, 120, 0, s.dark) + rr(0, 596, W, 6, 0, s.under) + cls("bk-road", "".join(rr(-200 + i * 160, 656, 84, 8, 4, s.sun) for i in range(13)))
    lamps = "".join(at(x, 600, rr(-3, -170, 6, 170, 3, s.deep) + path("M0 -168h50v8H0z", fill=s.deep) + rr(34, -162, 34, 10, 5, s.sun) + path("M36 -152h30l34 152H0z", fill=s.sun, opacity=".12" if s.night else "0")) for x in (190, 760, 1330))
    return plain(sky("c", s, 1180, 200, 78) + clouds(s, [[(120, 90, .8, .85), (860, 70, .7, .8)], [(480, 170, .55, .7), (1360, 130, .7, .8)]]) + peaks([(0, 470), (180, 330), (360, 460), (560, 300), (780, 470), (980, 340), (1180, 460), (1390, 310), (1600, 450)], s.far, s.cloud) +
                 cls("bk-town", city(s, 560, [(80, 120, ""), (60, 200, "step"), (90, 150, ""), (64, 240, "spire"), (84, 110, "dome"), (70, 180, "")], [s.hill, s.soft], 560)) + ridge([520, 480, 530, 470, 520, 486, 520], s.hill) + ridge([580, 540, 576, 530, 570, 540], s.leaf2) +
                 cls("bk-trees", "".join(tree(60 + i * 220, 604, .8 + i % 3 * .16, s, s.leaf if i % 2 else None) for i in range(9))) + road + lamps + cls("bk-drive2", at(170, 500, car(s, s.lamp, True), .72)) + cls("bk-drive", at(760, 522, car(s, s.brand), 1.16)) + pin(1440, 596, s, s.brand, 1.3))


@scene("hero-tickets")
def _tickets(p):
    s = Sky(p)
    piers = "".join(path(f"M{x} 470h200v170h-34v-66a66 66 0 0 0-132 0v66h-34z", fill=s.soft) for x in range(-60, 1600, 200)) + rr(0, 452, W, 22, 0, s.deep) + rr(0, 446, W, 6, 0, s.under)
    def coach(x, head=False):
        w = "".join(rr(24 + i * 58, 24, 44, 34, 7, s.glass) for i in range(5)) if not head else "".join(rr(20 + i * 58, 24, 44, 34, 7, s.glass) for i in range(3)) + path("M204 24h30c20 4 34 18 44 34h-74z", fill=s.glass)
        b = path("M0 14C0 6 6 0 14 0h196c52 0 88 34 104 78 2 10-2 18-12 18H0z", fill=s.body) if head else rr(0, 0, 320, 96, 10, s.body)
        return at(x, 348, b + rr(0, 66, 320 if not head else 306, 12, 0, s.brand) + w + rr(14, 94, 290, 8, 4, s.dark) + "".join(circ(c, 98, 10, s.dark) for c in (50, 84, 236, 270)))
    train = cls("bk-train", coach(-330) + coach(0) + coach(330) + coach(660, True))
    bus = at(1010, 556, rr(0, 0, 300, 112, 18, s.lamp) + "".join(rr(18 + i * 52, 18, 42, 40, 7, s.glass) for i in range(5)) + rr(278, 22, 18, 44, 6, s.glass) + rr(0, 74, 300, 8, 0, s.body) + rr(228, 64, 34, 46, 5, s.glass) + rr(286, 84, 14, 10, 4, s.sun) + wheel(64, 112, 24, s) + wheel(232, 112, 24, s))
    ferry = cls("bk-float", at(150, 560, path("M0 60h420l-42 62H44z", fill=s.brand) + path("M0 60h420l-6 10H6z", fill=s.body) + rr(60, 14, 290, 48, 8, s.body) + "".join(rr(78 + i * 38, 26, 24, 20, 5, s.glass) for i in range(7)) + rr(110, -26, 170, 42, 8, s.body) + "".join(rr(126 + i * 38, -14, 24, 18, 5, s.glass) for i in range(4)) + rr(220, -78, 36, 54, 4, s.brand) + rr(220, -62, 36, 10, 0, s.body) + cls("bk-smoke", circ(240, -96, 12, s.cloud, opacity=".7") + circ(226, -120, 17, s.cloud, opacity=".5") + circ(204, -150, 22, s.cloud, opacity=".3"))))
    sea = rr(0, 620, 900, 110, 0, s.water) + "".join(rr((i * 133) % 860, 632 + (i * 31) % 76, 50 + i % 4 * 18, 4, 2, s.wave, opacity=".6", class_=f"bk-wave{i % 3 + 1}") for i in range(16))
    land = path("M860 720C880 650 930 640 1000 640H1600v80z", fill=s.leaf2) + rr(950, 664, 700, 56, 0, s.dark) + cls("bk-road", "".join(rr(960 + i * 160, 690, 84, 6, 3, s.sun) for i in range(6)))
    return plain(sky("k", s, 400, 180, 74) + clouds(s, [[(640, 90, .8, .8), (1200, 60, .7, .8)], [(120, 200, .6, .7), (980, 190, .6, .7)]]) + peaks([(0, 430), (200, 300), (400, 420), (640, 270), (860, 430), (1080, 290), (1300, 420), (1480, 310), (1600, 400)], s.far, s.cloud) + ridge([420, 440, 400, 436, 410, 440], s.hill) + train + piers + sea + land + ferry + bus + tree(1440, 660, .9, s) + tree(1540, 666, .7, s, s.leaf))


@scene("hero-events")
def _events(p):
    s = Sky(p)
    beams = "".join(cls(f"bk-beam{i % 3 + 1}", path(f"M{x} 90L{x - 190 + i * 40} 640h{230}z", fill=c, opacity=".22" if s.night else ".3")) for i, (x, c) in enumerate(((330, s.brand), (560, s.lamp), (800, s.blue), (1040, s.lamp), (1270, s.brand))))
    truss = rr(210, 74, 1180, 12, 3, s.deep) + rr(210, 108, 1180, 8, 3, s.deep) + "".join(path(f"M{x} 110l28 -30 28 30", stroke=s.deep, stroke_width="5") for x in range(212, 1380, 56)) + rr(210, 74, 22, 560, 4, s.deep) + rr(1368, 74, 22, 560, 4, s.deep) + "".join(at(x, 116, rr(-20, 0, 40, 34, 8, s.dark) + circ(0, 34, 14, s.sun)) for x in (330, 560, 800, 1040, 1270))
    screen = rr(470, 180, 660, 330, 16, s.dark) + rr(484, 194, 632, 302, 10, s.near if not s.night else s.t["vcard-core-bg"]) + "".join(rr(520 + i * 38, 400 - h, 24, h, 6, c, class_=f"bk-eq{i % 3 + 1}") for i, (h, c) in enumerate(((70, s.gold), (130, s.soft), (180, s.lamp), (110, s.body), (160, s.gold), (90, s.soft), (190, s.lamp), (140, s.body), (80, s.gold), (170, s.soft), (120, s.lamp), (60, s.body), (150, s.gold), (100, s.soft), (130, s.lamp))))
    spk = lambda x: at(x, 0, rr(0, 330, 110, 270, 10, s.dark) + circ(55, 400, 34, s.near) + circ(55, 400, 15, s.dark) + circ(55, 510, 42, s.near) + circ(55, 510, 20, s.dark))
    keys = at(700, 500, rr(0, 0, 200, 26, 6, s.body) + "".join(rr(8 + i * 19, 4, 11, 13, 1, s.dark) for i in range(10)) + path("M20 26l-24 92M180 26l24 92", stroke=s.dark, stroke_width="8")) + at(560, 480, rr(-3, 0, 6, 130, 3, s.under) + el("ellipse", cx="0", cy="130", rx="34", ry="7", fill=s.under) + rr(-9, -34, 18, 40, 9, s.dark)) + at(1000, 520, circ(0, 40, 50, s.brand) + circ(0, 40, 40, s.body) + circ(-70, 60, 28, s.lamp) + circ(72, 58, 30, s.lamp) + path("M-96 -20h60M40 -30h70", stroke=s.gold, stroke_width="8", stroke_linecap="round"))
    conf = "".join(rr((i * 173 + 40) % W, -40 - (i * 97) % 240, 12, 18, 3, (s.brand, s.lamp, s.leaf, s.blue, s.gold)[i % 5], transform=f"rotate({i * 37 % 90} {(i * 173 + 40) % W} 0)", class_=f"bk-fall{i % 3 + 1}") for i in range(40))
    balloon = lambda x, y, c, k: at(x, y, cls("bk-bob", el("ellipse", cx="0", cy="0", rx="34", ry="42", fill=c) + path("M0 42l-7 10h14z", fill=c) + path("M0 52C-12 90 12 120 0 160", stroke=s.under, stroke_width="2.5") + el("ellipse", cx="-12", cy="-14", rx="7", ry="12", fill=s.body, opacity=".5")), k)
    return plain(sky("e", s, 1480, 130, 50) + cls("bk-town", city(s, 620, [(80, 180, "step"), (64, 250, ""), (90, 150, "")], [s.far, s.hill], 0) + city(s, 620, [(70, 220, "spire"), (90, 160, ""), (60, 230, "")], [s.far, s.hill], 1390)) + at(450, 158, beams + truss + screen + rr(160, 606, 1280, 34, 8, s.brand) + rr(160, 640, 1280, 90, 0, s.deep) + "".join(rr(200 + i * 124, 664, 78, 40, 6, s.near, opacity=".6") for i in range(10)) + spk(290) + spk(1200) + keys, .78) +
                 balloon(300, 500, s.brand, 1.2) + balloon(370, 450, s.lamp, 1) + balloon(250, 560, s.leaf, .9) + balloon(1500, 330, s.blue, 1.15) + balloon(1450, 400, s.gold, .95) + conf)


def hotair(x, y, k, a, b, s):
    return at(x, y, cls("bk-bob", path("M0 -150C-86 -150 -120 -84 -108 -30C-98 14 -46 52 -26 78H26C46 52 98 14 108 -30C120 -84 86 -150 0 -150z", fill=a) + path("M0 -150C-40 -150 -56 -84 -50 -30C-46 14 -22 52 -12 78H12C22 52 46 14 50 -30C56 -84 40 -150 0 -150z", fill=b) + path("M-24 78L-20 108M24 78L20 108", stroke=s.deep, stroke_width="3") + rr(-24, 106, 48, 34, 7, s.gold) + rr(-24, 116, 48, 5, 0, s.deep, opacity=".5")), k)


@scene("hero-tours")
def _tours(p):
    s = Sky(p)
    lake = path("M420 610C640 566 1080 566 1330 606C1240 660 560 668 420 610z", fill=s.water) + "".join(rr(560 + i * 74, 594 + i % 3 * 16, 52, 4, 2, s.wave, opacity=".7", class_=f"bk-wave{i % 3 + 1}") for i in range(9))
    boat = cls("bk-float", at(820, 590, path("M0 0h130l-20 26H22z", fill=s.brand) + path("M60 -94v88H4z", fill=s.body) + path("M68 -100v94h54z", fill=s.lamp)))
    tent = at(260, 640, path("M0 0L100 -130 200 0z", fill=s.lamp) + path("M100 -130L74 0h52z", fill=s.dark, opacity=".5") + path("M100 -130L200 0h-74z", fill=s.gold)) + at(500, 646, path("M-26 0l52 -14M-26 -14l52 14", stroke=s.deep, stroke_width="8", stroke_linecap="round") + cls("bk-fire", path("M0 -10C-24 -30 -6 -44 0 -70C8 -48 24 -34 0 -10z", fill=s.lamp) + path("M0 -12C-10 -24 -2 -32 1 -44C6 -32 10 -24 0 -12z", fill=s.sun)))
    trail = path("M1500 720C1300 690 1380 640 1220 610S1120 520 1010 480", stroke=s.body, stroke_width="7", stroke_dasharray="3 18", stroke_linecap="round", class_="bk-dash")
    return plain(sky("u", s, 520, 200, 80) + clouds(s, [[(700, 100, .8, .8), (1240, 70, .8, .8)], [(80, 180, .7, .8), (1000, 210, .5, .7)]]) + peaks([(0, 480), (170, 320), (330, 470), (560, 250), (800, 480), (1010, 230), (1240, 470), (1420, 300), (1600, 460)], s.hill, s.cloud) + peaks([(0, 560), (240, 430), (460, 560), (700, 440), (940, 560), (1200, 410), (1440, 550), (1600, 480)], s.near, None) +
                 ridge([590, 560, 600, 570, 590, 556], s.leaf) + lake + boat + ridge([680, 636, 668, 660, 640, 676], s.leaf2) + tent + trail + pin(1010, 486, s, s.brand, 1.1) + tree(90, 690, 1.3, s) + tree(1490, 676, 1.25, s, s.leaf) + tree(1390, 690, .9, s) + hotair(1330, 340, 1.05, s.brand, s.lamp, s) + hotair(860, 330, .7, s.blue, s.body, s) + hotair(1100, 250, .5, s.leaf, s.gold, s))


@scene("hero-tables")
def _tables(p):
    s = Sky(p)
    pane = "".join(rr(x, 90, 14, 400, 4, s.deep) for x in (120, 540, 960, 1380)) + rr(120, 80, 1274, 16, 4, s.deep) + rr(100, 486, 1314, 20, 6, s.deep)
    lamp = lambda x, h, c, i: at(x, 0, cls(f"bk-swing{i}", rr(-2, 0, 4, h, 0, s.dark) + path(f"M-62 {h + 50}C-58 {h + 4} -30 {h} 0 {h}S58 {h + 4} 62 {h + 50}z", fill=c) + el("ellipse", cx="0", cy=n(h + 50), rx="62", ry="9", fill=s.sun) + path(f"M-56 {h + 54}L-170 {h + 330}h340L56 {h + 54}z", fill=s.sun, opacity=".16")))
    steam = lambda x, y: at(x, y, cls("bk-steam", "".join(path(f"M{d} 0C{d - 14} -22 {d + 14} -40 {d} -64S{d + 12} -98 {d} -120", stroke=s.body, stroke_width="6", stroke_linecap="round", opacity=".7") for d in (-26, 0, 26))))
    plate = lambda x, y, k, food: at(x, y, el("ellipse", cx="0", cy="8", rx="118", ry="20", fill=s.dark, opacity=".18") + el("ellipse", cx="0", cy="0", rx="118", ry="22", fill=s.body) + el("ellipse", cx="0", cy="-3", rx="84", ry="14", fill=s.under) + food, k)
    grill = path("M-62 -8C-64 -46 60 -52 64 -10C40 4 -40 4 -62 -8z", fill=s.lamp) + path("M-40 -28l22 18M-12 -34l22 20M18 -34l20 18", stroke=s.deep, stroke_width="5", stroke_linecap="round") + circ(-58, -14, 13, s.leaf) + circ(62, -16, 12, s.red) + circ(44, -10, 9, s.leaf2)
    bowl = path("M-86 -30H86C80 22 44 34 0 34S-80 22 -86 -30z", fill=s.brand) + el("ellipse", cx="0", cy="-30", rx="86", ry="15", fill=s.gold) + "".join(circ(x, y, r, c) for x, y, r, c in ((-40, -34, 12, s.leaf), (-8, -38, 14, s.red), (26, -34, 12, s.leaf2), (52, -32, 9, s.body)))
    glass = lambda x, y, c: at(x, y, path("M-30 -120h60c4 44-8 66-24 70v44h22v8h-56v-8h22v-44C-22 -54 -34 -76 -30 -120z", fill=s.body, opacity=".75") + path("M-29 -96h58c0 28-12 40-24 43h-10C-17 -56 -29 -68 -29 -96z", fill=c))
    fork = lambda x: at(x, 610, path("M-9 -84v26c0 8 4 12 6 13v60h6v-60c2-1 6-5 6-13v-26h-4v24h-3v-24h-4v24h-3v-24z", fill=s.under))
    return plain(sky("r", s, 1160, 230, 66) + cls("bk-town", city(s, 500, [(80, 150, ""), (60, 230, "step"), (94, 120, "dome"), (70, 270, "spire"), (84, 180, ""), (60, 130, ""), (90, 220, "step"), (66, 160, ""), (84, 260, ""), (72, 140, "dome"), (92, 200, ""), (62, 280, "spire"), (80, 150, ""), (76, 220, "step"), (88, 130, "")], [s.far, s.hill, s.soft], 130)) +
                 rr(0, 0, 120, 720, 0, s.wall2) + rr(1394, 0, 206, 720, 0, s.wall2) + rr(0, 0, W, 82, 0, s.wall2) + rr(0, 504, W, 220, 0, s.wall2) + pane + rr(0, 590, W, 26, 6, s.near) + rr(0, 612, W, 120, 0, s.deep) + rr(180, 596, 1240, 60, 10, s.body, opacity=".14") +
                 plate(480, 586, 1.25, grill) + steam(480, 540) + at(850, 566, bowl, 1.15) + steam(850, 512) + plate(1200, 588, 1.1, path("M-50 -6L0 -70 50 -6z", fill=s.gold) + path("M-50 -6h100l-6 -10h-88z", fill=s.red) + circ(0, -74, 9, s.red)) + glass(640, 592, s.red) + glass(1030, 592, s.lamp) + glass(270, 594, s.leaf) + fork(320) + fork(1360) +
                 lamp(480, 130, s.brand, 1) + lamp(850, 90, s.lamp, 2) + lamp(1210, 140, s.brand, 3) + at(60, 720, rr(-34, -70, 68, 72, 8, s.brand) + "".join(path(f"M0 -70C{a} -130 {b} -170 {c} -210C{b - 10} -160 {a - 10} -110 0 -70z", fill=f) for a, b, c, f in ((-40, -60, -70, s.leaf), (30, 50, 64, s.leaf2), (-6, 0, 4, s.leaf)))) + at(1520, 720, rr(-40, -80, 80, 82, 8, s.lamp) + "".join(path(f"M0 -80C{a} -150 {b} -190 {c} -240C{b + 14} -180 {a + 14} -120 0 -80z", fill=f) for a, b, c, f in ((-46, -66, -74, s.leaf2), (34, 54, 70, s.leaf), (-4, 2, 6, s.leaf2)))))


@scene("hero-visits")
def _visits(p):
    s = Sky(p)
    done = {8, 9, 11, 15, 17, 18}
    cal = at(790, 150, rr(12, 18, 470, 400, 24, s.dark, opacity=".14") + rr(0, 0, 470, 400, 24, s.wall) + path("M24 0h422c14 0 24 10 24 24v62H0V24C0 10 10 0 24 0z", fill=s.brand) + "".join(rr(x, -20, 14, 46, 7, s.deep) for x in (90, 366)) + rr(34, 34, 150, 18, 9, s.body, opacity=".9") + rr(34, 60, 90, 10, 5, s.body, opacity=".5") +
             "".join(rr(30 + c * 60, 110 + r * 56, 48, 44, 10, s.brand if (r * 7 + c) == 17 else s.wall2, opacity="1" if (r * 7 + c) in done else ".6") + (path(f"M{42 + c * 60} {133 + r * 56}l9 9 16 -18", stroke=s.body if (r * 7 + c) == 17 else s.deep if not s.night else s.soft, stroke_width="5", stroke_linecap="round", stroke_linejoin="round") if (r * 7 + c) in done else "") for r in range(5) for c in range(7)))
    clock = at(1430, 280, circ(8, 12, 112, s.dark, opacity=".14") + circ(0, 0, 112, s.brand) + circ(0, 0, 94, s.wall) + "".join(rr(-3, -86, 6, 16, 3, s.near if not s.night else s.soft, transform=f"rotate({a})") for a in range(0, 360, 30)) + cls("bk-hour", rr(-5, -50, 10, 56, 5, s.dark if not s.night else s.body)) + cls("bk-minute", rr(-3.5, -74, 7, 82, 3.5, s.lamp)) + circ(0, 0, 9, s.brand))
    chair = at(250, 640, rr(-8, -80, 16, 70, 4, s.under) + el("ellipse", cx="0", cy="-4", rx="80", ry="12", fill=s.under) + rr(-86, -130, 172, 54, 22, s.brand) + path("M-86 -120C-110 -220 -96 -300 -70 -300h40c14 0 10 90 14 180z", fill=s.near) + rr(56, -170, 34, 66, 14, s.near) + rr(-100, -330, 66, 46, 18, s.brand)) + at(250, 640, rr(110, -400, 170, 260, 80, s.under) + rr(122, -388, 146, 236, 70, s.wave) + path("M150 -340l50 -30M150 -300l90 -54", stroke=s.body, stroke_width="8", stroke_linecap="round", opacity=".7") + rr(100, -140, 200, 14, 6, s.deep) + rr(130, -186, 20, 48, 6, s.lamp) + rr(160, -170, 24, 32, 6, s.leaf) + rr(194, -196, 18, 58, 6, s.brand))
    mat = at(1180, 650, path("M-190 0h380l40 34H-230z", fill=s.leaf) + path("M-190 0h380l6 6H-196z", fill=s.leaf2) + circ(-120, -50, 52, s.lamp) + path("M-160 -80C-140 -98 -110 -100 -92 -92", stroke=s.sun, stroke_width="7", stroke_linecap="round") + rr(110, -70, 34, 72, 10, s.blue) + rr(118, -84, 18, 16, 4, s.body) + rr(20, -26, 60, 28, 8, s.brand))
    chips = cls("bk-bob", at(1190, 470, rr(0, 0, 190, 60, 30, s.body) + circ(30, 30, 18, s.leaf) + path("M21 30l7 7 12 -13", stroke=s.body, stroke_width="5", stroke_linecap="round", stroke_linejoin="round") + rr(60, 18, 104, 9, 4, s.near) + rr(60, 34, 70, 8, 4, s.soft)))
    plant = at(1500, 660, path("M-46 -90h92l-14 92h-64z", fill=s.lamp) + cls("bk-sway", "".join(path(f"M0 -90C{a} -170 {b} -220 {c} -280C{b + 26} -220 {a + 26} -160 0 -90z", fill=f) for a, b, c, f in ((-60, -84, -92, s.leaf2), (-30, -40, -36, s.leaf), (10, 14, 18, s.leaf2), (44, 66, 84, s.leaf)))))
    return plain(sky("a", s, 1440, 130, 46) + clouds(s, [[(90, 80, .7, .7), (1000, 60, .6, .7)]]) + rr(0, 560, W, 170, 0, s.wall2) + rr(0, 556, W, 8, 0, s.near, opacity=".5") + el("ellipse", cx="800", cy="650", rx="620", ry="46", fill=s.soft, opacity=".45") + chair + cal + clock + chips + mat + plant)


# ---- small pictures of kinds of places, for the cards on the same pages (640 x 420)
def small(k, s, body, sx=500, sy=110, r=44):
    """The same sky, cut to a card: the wide scene's lower half scaled, so a card and its hero belong together."""
    g = el("linearGradient", el("stop", offset="0", stop_color=s.top), el("stop", offset=".6", stop_color=s.mid), el("stop", offset="1", stop_color=s.low), id=f"{k}s", x1="0", y1="0", x2="0", y2="1")
    halo = el("radialGradient", el("stop", offset="0", stop_color=s.glow, stop_opacity=".8"), el("stop", offset="1", stop_color=s.glow, stop_opacity="0"), id=f"{k}h")
    stars = "".join(circ((i * 97 + 31) % 640, (i * 53 + 17) % 190, 1.2 + i % 3 * .6, s.sun, opacity=".8") for i in range(22)) if s.night else ""
    return plain(el("defs", g, halo) + rr(0, 0, 640, 420, 0, f"url(#{k}s)") + stars + circ(sx, sy, r * 3, f"url(#{k}h)") + circ(sx, sy, r, s.sun) + body)


def bank(pts, fill, base=420): return at(0, 0, ridge(pts, fill, base).replace(f"V{base}z", f"V{base}z"))


@scene("place-city")
def _p_city(p):
    s = Sky(p)
    return small("pa", s, cloud(60, 60, .5, s, .9) + cloud(300, 40, .4, s, .8) + city(s, 400, [(60, 170, ""), (52, 250, "spire"), (70, 140, "step"), (56, 290, ""), (66, 200, "dome"), (50, 330, "spire"), (72, 180, ""), (58, 240, "step"), (80, 150, "")], [s.far, s.hill, s.soft], -6) + rr(0, 340, 640, 80, 0, s.water) + "".join(rr(30 + i * 62, 356 + i % 3 * 16, 44, 4, 2, s.wave, opacity=".7") for i in range(10)) + at(80, 318, path("M0 0h480v14H0z", fill=s.deep) + "".join(path(f"M{x} 14v30h12v-30z", fill=s.deep) for x in (40, 230, 420)) + path("M46 0C120 -84 160 -84 236 0C312 -84 352 -84 426 0", stroke=s.brand, stroke_width="6")))


@scene("place-beach")
def _p_beach(p):
    s = Sky(p)
    return small("pb", s, cloud(90, 70, .5, s, .9) + rr(0, 230, 640, 190, 0, s.water) + "".join(rr((i * 91) % 600, 244 + (i * 23) % 70, 46, 4, 2, s.wave, opacity=".7") for i in range(12)) + path("M420 232C450 180 520 170 560 200C600 190 640 210 640 232z", fill=s.leaf2) + at(250, 226, path("M0 0h90l-14 22H14z", fill=s.body) + path("M42 -72V-4H4z", fill=s.brand) + path("M48 -78V-4h42z", fill=s.lamp)) + path("M0 420V350C160 300 420 300 640 346v74z", fill=s.gold) + palm(110, 400, .95, s) + palm(560, 404, .8, s) + at(330, 396, rr(-3, -92, 6, 94, 3, s.body) + path("M-70 -88C-60 -140 60 -140 70 -88z", fill=s.brand) + path("M-24 -88C-20 -140 20 -140 24 -88z", fill=s.body) + rr(-64, -14, 90, 9, 4, s.body)), 470, 130, 46)


@scene("place-mountains")
def _p_mountains(p):
    s = Sky(p)
    far = path("M0 320L110 170 210 300 330 120 470 310 560 190 640 300V420H0z", fill=s.hill) + path("M330 120l-34 54 18-8 16 16 20-20 22 12z", fill=s.cloud) + path("M110 170l-26 36 14-6 12 12 16-14 14 6z", fill=s.cloud) + path("M560 190l-22 30 12-6 10 10 12-12 12 4z", fill=s.cloud)
    return small("pc", s, far + path("M0 420V330C140 280 220 340 340 316S560 270 640 310V420z", fill=s.leaf) + path("M0 420V376C180 340 360 390 640 356V420z", fill=s.leaf2) + hotair(170, 150, .62, s.brand, s.lamp, s) + tree(90, 392, .8, s) + tree(560, 388, .9, s, s.leaf) + at(300, 380, path("M0 0L52 -66 104 0z", fill=s.lamp) + path("M52 -66L38 0h28z", fill=s.dark, opacity=".5")), 480, 90, 40)


@scene("place-savannah")
def _p_savannah(p):
    s = Sky(p)
    acacia = lambda x, y, k: at(x, y, path("M-6 0C-4 -60 -2 -80 -30 -110l8 -4C-6 -96 0 -90 2 -80C6 -96 14 -104 34 -116l6 6C14 -88 8 -60 8 0z", fill=s.deep) + path("M-110 -112C-90 -150 -30 -162 10 -156C60 -162 100 -140 112 -112C60 -100 -60 -100 -110 -112z", fill=s.leaf2) + path("M-70 -126C-50 -152 20 -160 50 -146C30 -128 -40 -118 -70 -126z", fill=s.leaf), k)
    gir = lambda x, y, k: at(x, y, path("M0 0V-70C0 -86 8 -92 24 -92h40L92 -190h16l8 10h20l4 12-24 6L98 -76V0H88V-52H22V0z", fill=s.lamp) + "".join(circ(a, b, 6, s.deep, opacity=".55") for a, b in ((14, -70), (34, -80), (52, -66), (74, -78), (86, -110), (96, -140), (92, -60))) + path("M108 -190l-2 -16M116 -188l2 -16", stroke=s.deep, stroke_width="4", stroke_linecap="round") + path("M0 -80C-14 -70 -14 -50 -12 -36", stroke=s.deep, stroke_width="4", stroke_linecap="round"), k)
    return small("pd", s, path("M0 420V270L120 220 260 260 380 214 520 262 640 236V420z", fill=s.far) + path("M0 420V310C180 280 420 330 640 296V420z", fill=s.gold) + acacia(480, 360, 1.05) + acacia(110, 330, .6) + gir(230, 384, .95) + gir(150, 370, .62) + path("M0 420V384C200 360 440 400 640 376V420z", fill=s.leaf2), 330, 150, 62)


@scene("place-oldtown")
def _p_old(p):
    s = Sky(p)
    house = lambda x, w, h, c, r: rr(x, 390 - h, w, h + 6, 2, c) + path(f"M{x - 8} {392 - h}L{n(x + w / 2)} {392 - h - 44}L{x + w + 8} {392 - h}z", fill=r) + "".join(rr(x + 14 + q * 34, 390 - h + 18 + v * 46, 20, 28, 10, s.window) for q in range(int((w - 14) // 34)) for v in range(int((h - 50) // 46))) + rr(x + w / 2 - 13, 350, 26, 44, 13, s.deep)
    church = rr(270, 170, 74, 226, 3, s.wall) + path("M264 172L307 70 350 172z", fill=s.brand) + circ(307, 210, 20, s.gold) + path("M307 210v-12M307 210h9", stroke=s.deep, stroke_width="3.5", stroke_linecap="round") + rr(292, 262, 30, 50, 15, s.window) + rr(290, 340, 34, 56, 17, s.deep)
    return small("pe", s, cloud(70, 60, .5, s, .9) + path("M0 420V300C160 250 480 250 640 296V420z", fill=s.hill) + house(30, 84, 150, s.soft, s.lamp) + house(120, 76, 200, s.wall, s.near) + house(200, 72, 140, s.gold, s.deep) + church + house(356, 82, 180, s.soft, s.lamp) + house(444, 90, 146, s.wall, s.brand) + house(540, 78, 196, s.gold, s.near) + rr(0, 392, 640, 28, 0, s.near), 520, 90, 40)


@scene("place-lake")
def _p_lake(p):
    s = Sky(p)
    return small("pf", s, path("M0 300L130 170 250 280 380 150 520 290 640 210V420H0z", fill=s.far) + path("M0 420V300C180 260 440 270 640 290V420z", fill=s.leaf2) + rr(0, 306, 640, 114, 0, s.water) + "".join(rr((i * 83) % 600, 318 + (i * 19) % 84, 46, 4, 2, s.wave, opacity=".7") for i in range(13)) + at(330, 320, path("M-14 -86L80 -140 174 -86z", fill=s.brand) + rr(0, -88, 160, 76, 4, s.wall) + rr(18, -70, 34, 34, 4, s.window) + rr(108, -70, 34, 34, 4, s.window) + rr(64, -60, 32, 48, 4, s.lamp) + rr(-30, -14, 220, 10, 4, s.deep) + "".join(rr(x, -6, 8, 34, 2, s.deep) for x in (-16, 40, 110, 168))) + at(120, 366, path("M0 0h110l-20 20H20z", fill=s.lamp) + path("M34 -2l44 -40", stroke=s.deep, stroke_width="5", stroke_linecap="round")) + tree(40, 312, .9, s) + tree(600, 310, 1, s, s.leaf), 250, 100, 42)


# ---- vehicles to rent, one picture for each size (640 x 420)
def _road(k, s, back, body):
    """A quiet street of the same town, with the vehicle standing in front."""
    return small(k, s, back + rr(0, 330, 640, 90, 0, s.dark) + rr(0, 326, 640, 6, 0, s.under) + "".join(rr(-30 + i * 130, 376, 70, 6, 3, s.sun) for i in range(6)) + el("ellipse", cx="320", cy="352", rx="240", ry="12", fill=s.deep, opacity=".35") + body)


def _hills(s): return path("M0 340L120 220 230 310 350 190 480 310 640 210V340z", fill=s.far) + path("M0 340V300C160 250 460 330 640 280V340z", fill=s.leaf2) + tree(70, 328, .8, s) + tree(586, 328, .95, s, s.leaf)
def _town(s): return city(s, 330, [(70, 110, ""), (60, 170, "step"), (80, 90, "dome"), (56, 190, "spire"), (76, 130, ""), (66, 160, "step"), (90, 100, "")], [s.hill, s.soft], 40)
def _shore(s): return rr(0, 250, 640, 80, 0, s.water) + "".join(rr((i * 91) % 600, 262 + (i * 17) % 56, 46, 4, 2, s.wave, opacity=".7") for i in range(11)) + palm(70, 330, .85, s) + palm(590, 330, .7, s)


def _small_car(s, c): return path("M8 92C8 62 22 54 52 50L84 14C92 4 104 0 120 0h66c20 0 32 8 42 22l24 32c34 4 48 16 50 42v12c0 8-4 10-12 10H20C10 118 8 110 8 92z", fill=c) + path("M98 20c4-6 10-8 20-8h30v38H72z", fill=s.glass) + path("M158 12h26c14 0 24 6 32 18l14 20h-72z", fill=s.glass) + path("M82 48l26-34h10L94 48z", fill=s.body, opacity=".35") + rr(168, 62, 26, 6, 3, s.dark, opacity=".4") + path("M280 66c12 2 18 6 20 16h-26z", fill=s.sun) + rr(10, 66, 13, 18, 4, s.red) + wheel(74, 116, 31, s) + wheel(240, 116, 31, s)


def _suv(s, c): return path("M8 100V60C8 48 16 42 30 40L58 2C64 -6 74 -10 88 -10h176c16 0 26 6 36 18l30 32c40 4 58 14 60 40v34c0 8-4 10-12 10H22C10 126 8 118 8 100z", fill=c) + path("M76 6c4-4 8-6 16-6h46v40H52z", fill=s.glass) + path("M148 0h54v40h-54z", fill=s.glass) + path("M212 0h48c12 0 20 4 28 12l26 28H212z", fill=s.glass) + rr(70, -22, 190, 7, 3, s.dark) + rr(90, -18, 6, 10, 2, s.dark) + rr(234, -18, 6, 10, 2, s.dark) + rr(224, 54, 28, 6, 3, s.dark, opacity=".4") + path("M360 62c16 2 26 8 28 20h-30z", fill=s.sun) + rr(10, 60, 13, 24, 4, s.red) + rr(8, 108, 382, 16, 5, s.dark, opacity=".45") + wheel(88, 124, 40, s) + wheel(312, 124, 40, s)


def _van(s, c): return path("M6 110V-14C6 -28 14 -34 28 -34h210c22 0 36 8 46 24l34 52c32 6 46 18 48 42v26c0 8-4 12-12 12H18C10 122 6 118 6 110z", fill=c) + path("M222 -18h18c14 0 22 4 30 16l26 44h-74z", fill=s.glass) + "".join(rr(28 + i * 64, -14, 50, 38, 5, s.glass) for i in range(3)) + rr(216, 58, 28, 6, 3, s.dark, opacity=".4") + path("M340 66c14 2 22 8 24 18h-28z", fill=s.sun) + rr(8, 50, 12, 30, 4, s.red) + rr(6, 100, 360, 14, 5, s.dark, opacity=".35") + wheel(84, 118, 36, s) + wheel(296, 118, 36, s)


def _plug(s): return rr(0, -120, 58, 124, 9, s.body) + rr(10, -106, 38, 34, 5, s.window) + path("M32 -64l-14 26h10l-6 20 18-28H30l8-18z", fill=s.brand) + path("M58 -80C96 -80 70 -20 112 -26", stroke=s.deep, stroke_width="6", fill="none", stroke_linecap="round")


def _lorry(s, c): return rr(0, -92, 268, 190, 8, s.body) + rr(0, -92, 268, 26, 8, c) + rr(14, 84, 390, 18, 4, s.dark) + path("M276 98V-22c0-10 6-16 16-16h58c12 0 18 6 24 16l26 50c12 4 18 12 18 26v44z", fill=c) + path("M296 -22h46c8 0 12 4 16 12l18 36h-80z", fill=s.glass) + path("M396 60c12 0 18 4 20 14h-20z", fill=s.sun) + wheel(74, 108, 34, s) + wheel(150, 108, 34, s) + wheel(346, 108, 34, s)


def _moto(s, c): return path("M60 90L118 30h92l40 60", stroke=s.dark, stroke_width="12", fill="none", stroke_linejoin="round") + path("M104 34C112 8 150 4 190 10l24 22-20 26h-68z", fill=c) + path("M40 24h72c8 0 10 14 0 16H64z", fill=s.deep) + rr(120, 56, 66, 40, 10, s.under) + path("M206 30L262 100M206 30l-6-34h28", stroke=s.dark, stroke_width="9", fill="none", stroke_linecap="round") + circ(222, 12, 13, s.sun) + path("M60 100h84", stroke=s.under, stroke_width="11", stroke_linecap="round") + wheel(50, 100, 42, s) + wheel(264, 100, 42, s)


def _bike(s, c):
    rim = lambda x: circ(x, 84, 56, "none", stroke=s.dark, stroke_width="8") + "".join(path(f"M{n(x + 52 * math.cos(a))} {n(84 + 52 * math.sin(a))}L{n(x - 52 * math.cos(a))} {n(84 - 52 * math.sin(a))}", stroke=s.under, stroke_width="2") for a in (0, .8, 1.6, 2.4)) + circ(x, 84, 8, s.dark)
    return rim(62) + rim(258) + path("M62 84L118 6h104L142 84zM118 6l24 78M222 6l36 78", stroke=c, stroke_width="10", fill="none", stroke_linejoin="round") + path("M96 -16h42M118 -14v20M222 6l-6-30h34", stroke=s.dark, stroke_width="9", fill="none", stroke_linecap="round") + circ(142, 84, 14, s.deep)


@scene("car-small")
def _c_small(p): s = Sky(p); return _road("ca", s, _town(s), at(150, 214, _small_car(s, s.lamp), 1.1))
@scene("car-family")
def _c_family(p): s = Sky(p); return _road("cb", s, _hills(s), at(110, 208, car(s, s.brand), 1.06))
@scene("car-suv")
def _c_suv(p): s = Sky(p); return _road("cc", s, _hills(s), at(108, 192, _suv(s, s.leaf), 1.04))
@scene("car-van")
def _c_van(p): s = Sky(p); return _road("cd", s, _shore(s), at(118, 196, _van(s, s.body), 1.1))
@scene("car-electric")
def _c_electric(p): s = Sky(p); return _road("ce", s, _town(s), at(500, 332, _plug(s)) + at(96, 212, car(s, s.teal), 1.02))
@scene("car-premium")
def _c_premium(p): s = Sky(p); return _road("cf", s, _shore(s), at(110, 208, car(s, s.near), 1.06))
@scene("car-truck")
def _c_truck(p): s = Sky(p); return _road("cg", s, _town(s), at(110, 224, _lorry(s, s.brand), 1))
@scene("car-motorbike")
def _c_moto(p): s = Sky(p); return _road("ch", s, _hills(s), at(156, 206, _moto(s, s.red), 1.05))
@scene("car-bicycle")
def _c_bike(p): s = Sky(p); return _road("ci", s, _shore(s), at(160, 206, _bike(s, s.brand), 1.02))


# ---- what can be booked for a day or an hour, one picture for each kind (640 x 420): outside in the same town, or a room that looks onto it
def _room(k, s, body, view=None, wall=None):
    """A room with one wide window onto the same town, a floor and what stands in it."""
    win = rr(356, 46, 236, 170, 8, s.under) + rr(366, 56, 216, 150, 4, s.mid) + at(366, 56, plain(view or city(s, 150, [(34, 60, ""), (30, 96, "step"), (40, 50, "dome"), (28, 110, "spire"), (40, 74, ""), (36, 90, "step")], [s.far, s.hill], 0))) + rr(470, 56, 8, 150, 0, s.under)
    return small(k, s, rr(0, 0, 640, 420, 0, wall or s.wall2) + win + rr(0, 330, 640, 90, 0, s.hill if not s.night else s.near) + rr(0, 326, 640, 7, 0, s.near) + body)


def _lamp(x, h, c, s): return rr(x - 1.5, 0, 3, h, 0, s.dark) + path(f"M{x - 40} {h + 34}C{x - 38} {h + 4} {x - 20} {h} {x} {h}S{x + 38} {h + 4} {x + 40} {h + 34}z", fill=c) + el("ellipse", cx=x, cy=h + 34, rx="40", ry="6", fill=s.sun)
def _plant(x, y, s, c=None): return at(x, y, rr(-22, -44, 44, 46, 6, c or s.lamp) + "".join(path(f"M0 -44C{a} -86 {b} -112 {d} -140C{b + 14} -108 {a + 14} -78 0 -44z", fill=f) for a, b, d, f in ((-28, -42, -48, s.leaf2), (-6, 0, 4, s.leaf), (22, 34, 44, s.leaf2))))
def _table(k, s, food, lamp=None, view=None): return _room(k, s, _lamp(150, 46, lamp or s.brand, s) + _lamp(262, 26, s.lamp, s) + rr(0, 296, 640, 124, 0, s.deep) + rr(0, 292, 640, 14, 4, s.near) + el("ellipse", cx="310", cy="332", rx="196", ry="34", fill=s.dark, opacity=".3") + el("ellipse", cx="310", cy="322", rx="190", ry="34", fill=s.body) + el("ellipse", cx="310", cy="318", rx="138", ry="22", fill=s.under) + food + at(560, 306, path("M-24 -96h48c3 36-6 52-19 56v34h17v7h-44v-7h17v-34C-18 -44 -27 -60 -24 -96z", fill=s.body, opacity=".8") + path("M-23 -78h46c0 22-10 32-19 34h-8C-13 -46 -23 -56 -23 -78z", fill=lamp or s.red)) + at(76, 330, path("M-9 -70v24c0 8 4 12 6 13v50h6v-50c2-1 6-5 6-13v-24h-4v22h-3v-22h-4v22h-3v-22z", fill=s.under), 1.3), view)
def _bed(s, c): return rr(110, 262, 300, 34, 12, s.body) + rr(110, 284, 300, 20, 6, c) + "".join(rr(x, 300, 14, 56, 4, s.under) for x in (128, 378)) + rr(118, 238, 74, 30, 14, s.sun)
def _seat(x, s, c): return at(x, 352, rr(-6, -58, 12, 54, 3, s.under) + el("ellipse", cx="0", cy="-2", rx="50", ry="8", fill=s.under) + rr(-56, -96, 112, 38, 15, c) + path("M-56 -88C-70 -154 -60 -206 -44 -206h26c10 0 6 62 8 118z", fill=c) + rr(-70, -224, 44, 32, 12, s.near))
def _screen(x, y, w, h, s, c): return rr(x, y, w, h, 8, s.dark) + rr(x + 8, y + 8, w - 16, h - 16, 4, c)
def _shelf(x, y, w, s, l): return rr(x, y, w, 8, 2, s.near) + "".join(rr(x + 10 + i * 26, y - h, 18, h, 4, c) for i, (h, c) in enumerate(l))
def _grass(s): return rr(0, 300, 640, 120, 0, s.leaf2)


OFFER_PICS = {
    "tour-walk": lambda k, s: _road(k, s, _town(s), at(320, 338, rr(-5, -210, 10, 210, 3, s.dark) + rr(-34, -262, 68, 74, 12, s.dark) + rr(-24, -252, 48, 54, 6, s.sun) + path("M-40 -262L0 -296 40 -262z", fill=s.brand)) + at(440, 336, rr(-4, -120, 8, 120, 2, s.under) + path("M0 -120h96l-18 20 18 20H0z", fill=s.lamp)) + at(150, 340, rr(-50, -40, 100, 10, 4, s.near) + rr(-42, -30, 8, 30, 2, s.dark) + rr(34, -30, 8, 30, 2, s.dark) + rr(-50, -70, 100, 10, 4, s.near))),
    "tour-food": lambda k, s: _road(k, s, _town(s), at(170, 334, rr(0, -96, 300, 96, 6, s.lamp) + rr(0, -104, 300, 14, 4, s.near) + rr(14, -230, 10, 130, 2, s.dark) + rr(276, -230, 10, 130, 2, s.dark) + "".join(path(f"M{i * 50 - 10} -230h50v26a25 25 0 0 1 -50 0z", fill=(s.brand if i % 2 else s.body)) for i in range(6)) + path("M-10 -230L10 -262H278L290 -230z", fill=s.brand) + "".join(circ(40 + i * 34, -116, 14, c) for i, c in enumerate((s.red, s.leaf, s.gold, s.red, s.leaf2, s.gold, s.lamp))) + "".join(circ(20 + i * 52, -182, 6, s.sun) for i in range(6)))),
    "tour-water": lambda k, s: small(k, s, _hills(s) + rr(0, 262, 640, 160, 0, s.water) + "".join(rr((i * 97) % 600, 282 + (i * 23) % 120, 54, 4, 2, s.wave, opacity=".7") for i in range(16)) + at(170, 330, path("M0 0h300l-40 48H40z", fill=s.brand) + path("M0 0h300l-6 9H6z", fill=s.body) + path("M140 -190v176H30z", fill=s.body) + path("M152 -200v186h100z", fill=s.lamp) + rr(143, -210, 7, 212, 2, s.dark)), 480, 120),
    "tour-nature": lambda k, s: small(k, s, peaks([(0, 300), (120, 190), (240, 290), (380, 150), (520, 290), (640, 200)], s.hill, s.cloud, 420) + _grass(s) + tree(90, 330, 1.3, s) + tree(560, 336, 1.5, s, s.leaf) + at(330, 330, path("M-90 20C-60 -10 60 -10 90 20z", fill=s.water) + rr(-4, -110, 8, 90, 2, s.near) + path("M-70 -96C-60 -140 60 -140 70 -96z", fill=s.leaf)) + at(200, 350, _suv(s, s.gold), .42), 470, 90),
    "tour-museum": lambda k, s: _room(k, s, rr(60, 70, 120, 96, 4, s.gold) + rr(70, 80, 100, 76, 2, s.water) + path("M70 156L110 110 132 134 148 118 170 156z", fill=s.leaf) + rr(210, 90, 90, 116, 4, s.gold) + rr(219, 99, 72, 98, 2, s.brand) + circ(255, 146, 24, s.sun) + at(180, 336, rr(-40, -90, 80, 92, 4, s.body) + path("M-22 -90C-40 -130 -24 -160 -12 -166h24C24 -160 40 -130 22 -90z", fill=s.lamp) + rr(-13, -178, 26, 14, 4, s.near)) + at(470, 348, "".join(rr(x, -66, 8, 66, 3, s.gold) for x in (-90, 82)) + path("M-86 -56C-40 -16 40 -16 86 -56", stroke=s.red, stroke_width="7", fill="none"))),
    "tour-adventure": lambda k, s: small(k, s, peaks([(0, 330), (150, 160), (290, 320), (440, 130), (640, 310)], s.far, s.cloud, 420) + ridge([330, 280, 300, 250, 290, 320], s.leaf, 420).replace("H1600", "H640") + path("M0 380C160 330 300 380 420 340S600 330 640 320V420H0z", fill=s.leaf2) + at(180, 246, _bike(s, s.lamp), .95) + tree(560, 330, 1.2, s)),
    "table-grill": lambda k, s: _table(k, s, path("M212 306C206 258 410 250 416 304C380 326 250 326 212 306z", fill=s.lamp) + path("M250 278l34 28M294 270l34 30M340 270l30 26", stroke=s.deep, stroke_width="8", stroke_linecap="round") + circ(216, 296, 18, s.leaf) + circ(414, 294, 17, s.red)),
    "table-fish": lambda k, s: _table(k, s, path("M196 300C230 256 340 254 380 296L424 268v60l-44 -26C340 336 230 336 196 300z", fill=s.blue) + circ(232, 294, 6, s.dark) + "".join(path(f"M{x} 282q12 16 0 34", stroke=s.body, stroke_width="5") for x in (270, 300, 330)) + circ(440, 310, 16, s.sun), s.teal, _shore_v(s)),
    "table-african": lambda k, s: _table(k, s, path("M222 262H398C404 312 366 330 310 330S216 312 222 262z", fill=s.near) + el("ellipse", cx="310", cy="262", rx="88", ry="16", fill=s.lamp) + "".join(circ(x, y, 10, c) for x, y, c in ((276, 260, s.red), (304, 266, s.leaf), (334, 258, s.gold), (358, 264, s.red))) + rr(206, 266, 22, 12, 5, s.near) + rr(392, 266, 22, 12, 5, s.near), s.lamp),
    "table-italian": lambda k, s: _table(k, s, el("ellipse", cx="310", cy="308", rx="122", ry="24", fill=s.gold) + el("ellipse", cx="310", cy="304", rx="104", ry="18", fill=s.red) + "".join(circ(x, y, 9, c) for x, y, c in ((250, 302, s.body), (282, 310, s.leaf), (312, 298, s.body), (342, 310, s.leaf), (370, 302, s.body))) + path("M310 304L420 318 402 326z", fill=s.under), s.red),
    "table-asian": lambda k, s: _table(k, s, path("M210 268H410C400 312 364 330 310 330S220 312 210 268z", fill=s.brand) + el("ellipse", cx="310", cy="268", rx="100", ry="17", fill=s.gold) + path("M240 266c20 12 30 -8 50 4s30 -8 48 4 26 -6 40 0", stroke=s.body, stroke_width="6", fill="none") + rr(330, 176, 6, 110, 2, s.lamp, transform="rotate(24 330 280)") + rr(350, 176, 6, 110, 2, s.lamp, transform="rotate(30 350 280)") + circ(280, 258, 12, s.leaf), s.lamp),
    "table-vegetarian": lambda k, s: _table(k, s, path("M214 276H406C396 314 362 330 310 330S224 314 214 276z", fill=s.body) + el("ellipse", cx="310", cy="276", rx="96", ry="16", fill=s.leaf2) + "".join(circ(x, y, r, c) for x, y, r, c in ((252, 264, 18, s.leaf), (288, 254, 20, s.leaf2), (324, 262, 17, s.red), (356, 256, 19, s.leaf), (306, 272, 12, s.gold))), s.leaf),
    "table-cafe": lambda k, s: _table(k, s, path("M236 236H352V290C352 314 334 322 294 322S236 314 236 290z", fill=s.brand) + el("ellipse", cx="294", cy="238", rx="58", ry="11", fill=s.near) + path("M352 250c44 -4 44 48 0 44", stroke=s.brand, stroke_width="11", fill="none") + "".join(path(f"M{x} 216c-10 -18 10 -30 0 -50", stroke=s.body, stroke_width="6", stroke_linecap="round", opacity=".8", fill="none") for x in (276, 306)) + path("M392 314C384 286 440 272 452 302C446 318 404 324 392 314z", fill=s.gold), s.sun),
    "appointment-hair": lambda k, s: _room(k, s, rr(70, 60, 130, 190, 65, s.under) + rr(80, 70, 110, 170, 55, s.wave) + rr(44, 262, 190, 12, 4, s.near) + "".join(rr(62 + i * 34, 262 - h, 20, h, 5, c) for i, (h, c) in enumerate(((50, s.brand), (36, s.lamp), (58, s.leaf), (30, s.red), (44, s.blue)))) + _seat(330, s, s.brand) + _plant(560, 352, s)),
    "appointment-nails": lambda k, s: _room(k, s, rr(60, 268, 380, 16, 5, s.near) + rr(84, 284, 12, 68, 2, s.under) + rr(404, 284, 12, 68, 2, s.under) + "".join(at(110 + i * 52, 268, rr(-14, -36, 28, 36, 7, c) + rr(-7, -66, 14, 32, 4, s.dark)) for i, c in enumerate((s.red, s.brand, s.lamp, s.leaf, s.blue, s.gold))) + _lamp(180, 60, s.lamp, s) + _plant(550, 352, s, s.brand)),
    "appointment-massage": lambda k, s: _room(k, s, _bed(s, s.leaf) + at(500, 340, rr(-54, -40, 108, 10, 3, s.near) + el("ellipse", cx="-20", cy="-48", rx="24", ry="9", fill=s.dark) + el("ellipse", cx="-20", cy="-62", rx="17", ry="8", fill=s.soft) + rr(18, -72, 22, 32, 4, s.body) + path("M29 -72c-8 -12 0 -18 0 -26c8 10 8 18 0 26z", fill=s.sun) + rr(-44, -30, 8, 34, 2, s.under) + rr(36, -30, 8, 34, 2, s.under)) + _plant(60, 352, s), _shore_v(s)),
    "appointment-dentist": lambda k, s: _room(k, s, at(220, 350, rr(-10, -62, 20, 60, 4, s.under) + el("ellipse", cx="0", cy="0", rx="64", ry="9", fill=s.under) + path("M-130 -76C-134 -96 -120 -104 -100 -100L40 -84 96 -176c8 -14 34 -8 30 8L82 -64c-6 14 -20 16 -34 14L-110 -62c-12 -2 -18 -6 -20 -14z", fill=s.teal)) + at(360, 60, rr(-3, 0, 6, 60, 2, s.under) + path("M0 60L-70 106", stroke=s.under, stroke_width="7") + el("ellipse", cx="-80", cy="112", rx="38", ry="15", fill=s.sun)) + _plant(560, 352, s) + path("M96 88c14 -14 26 -4 32 -4s18 -10 32 4c16 20 2 52 -4 78c-6 22 -16 18 -18 2c-2 -14 -4 -22 -10 -22s-8 8 -10 22c-2 16 -12 20 -18 -2c-6 -26 -20 -58 -4 -78z", fill=s.body)),
    "appointment-doctor": lambda k, s: _room(k, s, rr(60, 262, 250, 16, 5, s.near) + rr(80, 278, 14, 74, 2, s.under) + rr(276, 278, 14, 74, 2, s.under) + _screen(110, 176, 110, 78, s, s.wave) + rr(158, 252, 14, 12, 0, s.dark) + rr(236, 236, 44, 26, 4, s.body) + rr(70, 60, 92, 92, 14, s.body) + rr(106, 78, 20, 56, 4, s.red) + rr(88, 96, 56, 20, 4, s.red) + _seat(420, s, s.leaf) + _plant(580, 352, s)),
    "appointment-photo": lambda k, s: _room(k, s, path("M70 60h200v220q0 60 -40 72H30q40 -20 40 -72z", fill=s.body) + rr(60, 52, 220, 12, 4, s.dark) + rr(150, 262, 60, 72, 6, s.near) + at(420, 350, path("M0 -120L-44 0M0 -120L44 0M0 -120V0", stroke=s.dark, stroke_width="8", stroke_linecap="round") + rr(-52, -186, 104, 68, 10, s.dark) + circ(0, -152, 25, s.near) + circ(0, -152, 15, s.wave) + rr(-14, -200, 32, 16, 4, s.dark)) + at(560, 350, rr(-3, -170, 6, 170, 2, s.dark) + path("M-46 -230h92l-22 62h-48z", fill=s.sun))),
    "appointment-car-care": lambda k, s: _road(k, s, _town(s), at(110, 208, car(s, s.blue), 1.06) + "".join(circ(x, y, r, s.body, opacity=".9") for x, y, r in ((170, 300, 26), (206, 316, 20), (420, 308, 28), (460, 320, 18), (320, 322, 22), (270, 314, 16), (380, 236, 14), (230, 226, 17))) + at(556, 336, path("M-30 -56h60l-8 56h-44z", fill=s.lamp) + path("M-28 -56c4 -34 52 -34 56 0", stroke=s.dark, stroke_width="5", fill="none"))),
    "class-yoga": lambda k, s: small(k, s, _shore(s) + rr(0, 330, 640, 90, 0, s.gold) + "".join(at(x, 372, path("M-80 0h140l22 26h-176z", fill=c)) for x, c in ((150, s.brand), (330, s.leaf), (510, s.lamp))) + at(250, 356, circ(0, -30, 30, s.lamp) + path("M-20 -46c10 -12 26 -12 34 -6", stroke=s.sun, stroke_width="5", fill="none")), 320, 130, 52),
    "class-gym": lambda k, s: _room(k, s, rr(60, 190, 260, 10, 4, s.under) + "".join(rr(x, 150, 16, 90, 6, c) for x, c in ((74, s.dark), (94, s.brand), (268, s.brand), (288, s.dark))) + rr(110, 268, 160, 22, 8, s.near) + rr(126, 290, 12, 62, 2, s.under) + rr(242, 290, 12, 62, 2, s.under) + rr(84, 110, 10, 242, 3, s.under) + rr(286, 110, 10, 242, 3, s.under) + "".join(at(410 + i * 74, 352, rr(-26, -30, 14, 30, 4, c) + rr(12, -30, 14, 30, 4, c) + rr(-12, -20, 24, 9, 2, s.under)) for i, c in enumerate((s.lamp, s.leaf, s.red)))),
    "class-dance": lambda k, s: _room(k, s, "".join(circ(70 + i * 52, 60 + (i % 2) * 16, 9, c) for i, c in enumerate((s.sun, s.lamp, s.brand, s.sun, s.leaf))) + path("M44 52C140 92 240 40 326 82", stroke=s.dark, stroke_width="3", fill="none") + rr(60, 210, 260, 9, 4, s.near) + rr(70, 219, 8, 40, 2, s.under) + rr(300, 219, 8, 40, 2, s.under) + at(200, 372, path("M-70 -16C-60 -48 -30 -34 -10 -14L22 -8c8 2 8 14 0 14h-84c-8 0 -10 -10 -8 -22z", fill=s.red) + rr(-70, 4, 10, 18, 2, s.dark) + at(130, -10, path("M-50 -16C-44 -44 -20 -34 -4 -14L32 -8c8 2 8 14 0 14h-76c-8 0 -8 -12 -6 -22z", fill=s.dark))) + at(520, 350, rr(-44, -110, 88, 112, 8, s.dark) + circ(0, -74, 18, s.near) + circ(0, -28, 24, s.near))),
    "class-language": lambda k, s: _room(k, s, rr(46, 60, 270, 160, 8, s.near) + rr(56, 70, 250, 140, 4, s.leaf2) + "".join(rr(76, 92 + i * 28, w, 9, 4, s.body) for i, w in enumerate((150, 190, 120, 170))) + at(180, 350, rr(-90, -72, 180, 12, 4, s.near) + rr(-76, -60, 10, 62, 2, s.under) + rr(66, -60, 10, 62, 2, s.under) + rr(-60, -84, 70, 12, 3, s.brand) + rr(-54, -96, 60, 12, 3, s.lamp) + rr(-58, -108, 66, 12, 3, s.leaf)) + at(470, 350, path("M-80 -140h130a18 18 0 0 1 18 18v44a18 18 0 0 1 -18 18h-90l-32 28v-28h-8a18 18 0 0 1 -18 -18v-44a18 18 0 0 1 18 -18z", fill=s.body) + "".join(circ(x, -100, 9, s.brand) for x in (-52, -16, 20)))),
    "class-cooking": lambda k, s: _room(k, s, rr(0, 270, 420, 14, 3, s.near) + rr(0, 284, 420, 70, 0, s.under) + at(120, 270, rr(-54, -70, 108, 70, 8, s.red) + rr(-60, -78, 120, 12, 5, s.dark) + circ(0, -84, 8, s.dark) + rr(-74, -52, 20, 10, 4, s.dark) + rr(54, -52, 20, 10, 4, s.dark)) + at(290, 270, rr(-70, -12, 140, 12, 4, s.gold) + circ(-34, -24, 15, s.red) + circ(0, -22, 13, s.leaf) + rr(22, -20, 44, 9, 4, s.lamp)) + rr(40, 96, 250, 7, 3, s.dark) + "".join(at(70 + i * 48, 103, rr(-3, 0, 6, 40, 2, s.dark) + c) for i, c in enumerate((circ(0, 52, 17, s.under), rr(-12, 38, 24, 32, 7, s.under), circ(0, 50, 14, s.gold), rr(-9, 38, 18, 40, 5, s.under), circ(0, 52, 16, s.under)))) + _plant(540, 352, s, s.brand)),
    "class-art": lambda k, s: _room(k, s, at(170, 352, path("M0 -230L-60 0M0 -230L60 0", stroke=s.near, stroke_width="9", stroke_linecap="round") + rr(-80, -200, 160, 120, 4, s.body) + path("M-80 -80L-30 -140 6 -110 34 -136 80 -80z", fill=s.leaf) + circ(40, -168, 15, s.sun) + rr(-84, -82, 168, 9, 2, s.near)) + at(430, 352, el("ellipse", cx="0", cy="-66", rx="70", ry="13", fill=s.under) + rr(-8, -60, 16, 60, 3, s.dark) + path("M-34 -72C-60 -112 -40 -140 -20 -144h40C40 -140 60 -112 34 -72z", fill=s.lamp) + el("ellipse", cx="0", cy="-144", rx="22", ry="6", fill=s.near)) + "".join(rr(530 + i * 18, 280 - i % 3 * 12, 7, 60, 2, c) for i, c in enumerate((s.red, s.brand, s.leaf, s.gold))) + rr(520, 316, 80, 40, 7, s.blue)),
    "space-meeting": lambda k, s: _room(k, s, _screen(60, 70, 230, 134, s, s.wave) + "".join(rr(90 + i * 44, 180 - h, 28, h, 3, c) for i, (h, c) in enumerate(((40, s.brand), (64, s.leaf), (52, s.lamp), (84, s.brand)))) + rr(80, 288, 480, 18, 8, s.near) + rr(150, 306, 16, 56, 3, s.under) + rr(474, 306, 16, 56, 3, s.under) + "".join(at(x, 380, rr(-30, -96, 60, 58, 12, s.brand) + rr(-4, -40, 8, 34, 2, s.under)) for x in (140, 250, 390, 500))),
    "space-party": lambda k, s: _room(k, s, "".join(path(f"M0 {y}C160 {y + 60} 300 {y + 60} 640 {y - 10}", stroke=s.dark, stroke_width="2.5", fill="none") for y in (24, 60)) + "".join(circ(30 + i * 62, 48 + (i * 37) % 44, 8, s.sun) for i in range(10)) + "".join(at(x, 362, el("ellipse", cx="0", cy="-60", rx="84", ry="15", fill=s.body) + path("M-84 -60C-80 -30 -86 -10 -76 2H76C86 -10 80 -30 84 -60C70 -46 -70 -46 -84 -60z", fill=s.body) + rr(-10, -96, 20, 32, 4, s.brand) + "".join(circ(a, b, 10, c) for a, b, c in ((-12, -102, s.red), (4, -110, s.lamp), (14, -98, s.leaf)))) for x in (150, 350, 540))),
    "space-studio": lambda k, s: _room(k, s, path("M40 40h250v240q0 70 -50 90H-20q60 -30 60 -90z", fill=s.body) + rr(30, 32, 270, 12, 4, s.dark) + "".join(at(x, 352, rr(-3, -190, 6, 190, 2, s.dark) + path("M-24 0L0 -40 24 0", stroke=s.dark, stroke_width="6", fill="none") + path("M-44 -250h88l-20 60h-48z", fill=c)) for x, c in ((390, s.sun), (560, s.lamp))) + rr(140, 270, 70, 70, 8, s.near)),
    "space-sport": lambda k, s: small(k, s, _town(s) + rr(0, 318, 640, 110, 0, s.leaf) + path("M0 356H640M320 318V420", stroke=s.body, stroke_width="5") + el("ellipse", cx="320", cy="368", rx="90", ry="26", fill="none", stroke=s.body, stroke_width="5") + rr(60, 210, 7, 112, 2, s.body) + rr(214, 210, 7, 112, 2, s.body) + rr(60, 206, 161, 7, 2, s.body) + "".join(rr(78 + i * 18, 213, 2, 106, 0, s.body, opacity=".5") for i in range(8)) + at(410, 384, circ(0, 0, 21, s.body) + path("M0 -9l9 6 -4 10h-10l-4 -10z", fill=s.dark)) + "".join(at(x, 322, rr(-4, -210, 8, 210, 2, s.dark) + rr(-30, -228, 60, 24, 5, s.dark) + "".join(circ(a, -216, 8, s.sun) for a in (-18, 0, 18))) for x in (580, 30))),
    "space-work": lambda k, s: _room(k, s, rr(60, 264, 520, 16, 5, s.near) + rr(84, 280, 14, 74, 2, s.under) + rr(540, 280, 14, 74, 2, s.under) + _screen(210, 176, 130, 78, s, s.wave) + rr(190, 254, 170, 11, 4, s.under) + rr(400, 226, 30, 38, 5, s.lamp) + path("M430 234c18 -2 18 22 0 20", stroke=s.lamp, stroke_width="6", fill="none") + at(130, 264, rr(-28, -8, 56, 8, 3, s.dark) + path("M0 -8L-24 -66 26 -104", stroke=s.dark, stroke_width="6", fill="none") + path("M10 -124L54 -96 36 -80 4 -104z", fill=s.sun)) + _seat(300, s, s.brand).replace("translate(300 352)", "translate(300 392)") + _plant(480, 264, s)),
}


def _shore_v(s): return rr(0, 96, 216, 54, 0, s.water) + "".join(rr(12 + (i * 53) % 180, 104 + (i * 13) % 40, 26, 3, 1, s.wave) for i in range(8)) + path("M0 96C50 60 90 84 130 70S190 80 216 66V96z", fill=s.far)


def _offer_scene(name, i):
    @scene(name)
    def draw(p): return OFFER_PICS[name](f"o{i}", Sky(p))
    return draw


for _i, _n in enumerate(OFFER_PICS): _offer_scene(_n, _i)


# ---- evenings out: a stage in the hall for each kind of event, and a film on the screen of a cinema (640 x 420)
def _stage(k, s, body, out=False):
    seats = "".join(rr(30 + i * 74 + (j % 2) * 20, 338 + j * 34, 52, 40, 12, s.brand if (i + j) % 3 else s.near) for j in range(2) for i in range(8))
    if out: return small(k, s, _town(s) + rr(0, 322, 640, 100, 0, s.leaf) + body)
    return small(k, s, rr(0, 0, 640, 420, 0, s.deep) + "".join(path(f"M{x} 0L{x - 90 + i * 30} 330h{130}z", fill=c, opacity=".28") for i, (x, c) in enumerate(((120, s.brand), (250, s.lamp), (390, s.blue), (520, s.lamp)))) + rr(40, 286, 560, 40, 6, s.lamp) + rr(40, 286, 560, 8, 3, s.sun) + body + rr(0, 326, 640, 94, 0, s.dark, opacity=".55") + seats)


def _curtain(s, c): return "".join(path(f"M{x} 0h70c-4 120 -30 210 {d} 286H{x}z", fill=c, transform=t) for x, d, t in ((0, "-52", ""), (0, "-52", "translate(640 0) scale(-1 1)"))) + rr(0, 0, 640, 34, 0, c) + "".join(path(f"M{i * 80} 34h80c-10 26 -70 26 -80 0z", fill=c) for i in range(8))
def _film(k, s, scene_): return small(k, s, rr(0, 0, 640, 420, 0, s.deep) + rr(60, 30, 520, 252, 8, s.dark) + rr(70, 40, 500, 232, 4, s.water) + at(70, 40, scene_) + path("M70 272L10 420H630L570 272z", fill=s.sun, opacity=".12") + "".join(rr(24 + i * 76 + (j % 2) * 24, 322 + j * 40, 56, 48, 13, s.brand if j else s.near) for j in range(2) for i in range(8)))


OFFER_PICS.update({
    "event-concert": lambda k, s: _stage(k, s, at(320, 286, rr(-150, -70, 120, 60, 8, s.brand) + "".join(rr(-146 + i * 14, -66, 10, 26, 2, s.body) for i in range(8)) + rr(-144, -10, 8, 10, 1, s.dark) + rr(-44, -10, 8, 10, 1, s.dark) + circ(90, -44, 44, s.red) + circ(90, -44, 32, s.body) + circ(150, -28, 26, s.gold) + rr(10, -120, 6, 120, 2, s.under) + rr(3, -146, 20, 34, 10, s.under))),
    "event-theatre": lambda k, s: _stage(k, s, at(320, 286, rr(-90, -58, 180, 10, 3, s.near) + rr(-78, -48, 10, 48, 2, s.under) + rr(68, -48, 10, 48, 2, s.under) + rr(-40, -96, 76, 40, 6, s.lamp) + rr(-14, -106, 24, 12, 4, s.near) + circ(150, -200, 34, s.sun)) + _curtain(s, s.red)),
    "event-comedy": lambda k, s: _stage(k, s, rr(150, 70, 340, 190, 8, s.near) + "".join(rr(156 + (i % 6) * 56 - (j % 2) * 20, 78 + j * 30, 46, 22, 3, s.brand, opacity=".45") for j in range(6) for i in range(6)) + at(320, 286, rr(-3, -130, 6, 130, 2, s.under) + el("ellipse", cx="0", cy="0", rx="30", ry="6", fill=s.under) + rr(-11, -166, 22, 42, 11, s.dark) + at(90, 0, rr(-26, -64, 52, 8, 3, s.gold) + rr(-22, -56, 7, 56, 2, s.gold) + rr(15, -56, 7, 56, 2, s.gold)))),
    "event-festival": lambda k, s: _stage(k, s, at(120, 330, path("M0 0L110 -120 220 0z", fill=s.lamp) + path("M110 -120L80 0h60z", fill=s.dark, opacity=".5") + path("M110 -120v-26h40l-10 12 10 12h-40", fill=s.brand)) + at(390, 330, path("M0 0V-110C20 -160 180 -160 200 -110V0z", fill=s.brand) + rr(20, -96, 160, 82, 4, s.sun) + rr(0, -10, 200, 12, 3, s.near)) + "".join(circ(20 + i * 52, 60 + (i * 31) % 40, 7, (s.brand, s.lamp, s.leaf, s.blue)[i % 4]) for i in range(12)) + path("M0 66C160 110 420 40 640 96", stroke=s.dark, stroke_width="2.5", fill="none"), True),
    "event-match": lambda k, s: _stage(k, s, rr(0, 344, 640, 5, 0, s.body) + "".join(rr(40 + i * 56, 262 - (i % 2) * 8, 40, 60, 6, c) for i, c in enumerate((s.brand, s.lamp, s.brand, s.body, s.lamp, s.brand, s.lamp, s.body, s.brand, s.lamp))) + rr(20, 310, 600, 14, 3, s.near) + at(320, 382, circ(0, 0, 25, s.body) + path("M0 -11l11 8 -5 12h-12l-5 -12z", fill=s.dark)) + "".join(rr(x, 80, 8, 240, 2, s.dark) + rr(x - 28, 62, 64, 26, 5, s.dark) + "".join(circ(x + a, 75, 9, s.sun) for a in (-14, 4, 22)) for x in (36, 590)), True),
    "event-talk": lambda k, s: _stage(k, s, rr(230, 50, 330, 200, 8, s.dark) + rr(238, 58, 314, 184, 4, s.mid if s.night else s.brand) + "".join(circ(250 + (i * 71) % 290, 70 + (i * 43) % 160, 2 + i % 3, s.sun) for i in range(22)) + path("M300 200L360 130 430 160 500 90", stroke=s.sun, stroke_width="2.5", fill="none") + at(150, 286, path("M-40 0l8 -90h64l8 90z", fill=s.near) + rr(-44, -100, 88, 14, 4, s.lamp) + path("M0 -100c0 -20 14 -20 14 -36", stroke=s.under, stroke_width="4", fill="none") + circ(14, -140, 7, s.under))),
    "cinema-action": lambda k, s: _film(k, s, rr(0, 0, 500, 232, 4, s.lamp) + city(s, 180, [(60, 70, ""), (50, 120, "step"), (70, 60, ""), (50, 140, "spire"), (70, 80, "")], [s.near, s.deep], 20) + rr(0, 180, 500, 52, 0, s.dark) + at(150, 146, _small_car(s, s.red), .56) + path("M20 170h110M50 190h80M10 206h120", stroke=s.body, stroke_width="5", stroke_linecap="round", opacity=".8")),
    "cinema-drama": lambda k, s: _film(k, s, rr(0, 0, 500, 232, 4, s.mid) + circ(390, 60, 30, s.sun) + path("M0 180C120 140 260 200 500 150V232H0z", fill=s.near) + at(170, 176, rr(0, -76, 130, 80, 2, s.body) + path("M-14 -76L65 -130 144 -76z", fill=s.red) + rr(54, -44, 26, 48, 2, s.near) + rr(16, -56, 24, 24, 2, s.sun) + rr(94, -56, 24, 24, 2, s.sun)) + tree(400, 178, .8, s)),
    "cinema-animation": lambda k, s: _film(k, s, rr(0, 0, 500, 150, 4, s.wave) + rr(0, 150, 500, 82, 0, s.water) + at(250, 154, path("M-90 0h180l-26 34H-64z", fill=s.red) + rr(-30, -58, 60, 58, 10, s.brand) + rr(-22, -100, 44, 38, 9, s.near) + circ(-9, -82, 6, s.sun) + circ(9, -82, 6, s.sun) + rr(-2, -114, 4, 14, 1, s.dark) + circ(0, -117, 5, s.lamp) + path("M30 -40L92 -84V40", stroke=s.dark, stroke_width="4", fill="none")) + path("M330 196c16 -14 34 -14 46 0c-12 14 -30 14 -46 0zM376 196l14 -10v20z", fill=s.gold)),
    "cinema-documentary": lambda k, s: _film(k, s, rr(0, 0, 500, 232, 4, s.leaf2) + "".join(at(x, 214, rr(-9, -190 * h, 18, 190 * h, 4, s.near) + path(f"M-60 {-150 * h}C-70 {-230 * h} 70 {-230 * h} 60 {-150 * h}z", fill=s.leaf)) for x, h in ((60, .9), (170, 1), (300, .85), (430, 1))) + rr(0, 206, 500, 26, 0, s.deep) + path("M210 206c0 -26 20 -30 34 -30l6 -16 8 16c12 2 20 12 20 30z", fill=s.gold)),
})
for _i, _n in enumerate([x for x in OFFER_PICS if x.startswith(("event-", "cinema-"))], 40): _offer_scene(_n, _i)
