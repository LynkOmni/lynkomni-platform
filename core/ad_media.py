"""Photos, videos, cards and collections in adverts (LynkAds Studio, owner 25 December 2026; build section 12), on the media block of
catalog/ad-sales.v1.json. Python reference; ts/src/admedia.ts must agree on contract/vectors/ad-sales.v1.json.

A media block: {format, files, cover, cut, quiet, captions, products}. A file is {type, w, h, bytes, alt, crop, ...}: crop holds, for each
shape, [x, y, zoom] in hundredths; a video adds {ms, codec, sound}; a card adds {words, to}. None means the advert is words."""
import json, os

from core import branding as BR

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "ad-sales.v1.json"), encoding="utf-8") as _f:
    M = json.load(_f)["media"]
FORMATS = ("photo", "video", "cards", "collection")


def cut(shape, w, h, crop=None):
    """The part of a file shown in this shape, [left, top, width, height], and whether that part is big enough for it."""
    s = M["shapes"][shape]
    x, y, zoom = crop or [50, 50, 100]
    box = BR.crop_box("ad_photo", w, h, min(zoom, M["zoom_max"]), x, y, s["ratio"])
    return list(box), box[2] >= s["min"][0] and box[3] >= s["min"][1]


def fits(stream, media):
    """{shape: big enough} for every shape this stream shows; cards and the collection only ever use the square."""
    if not media or not media["files"]: return {}
    f = media["files"][0]
    return {s: cut(s, f["w"], f["h"], f["crop"].get(s))[1] for s in M["streams"][stream]["shapes"] if media["format"] in ("photo", "video") or s == "square"}


def _photo(f, name, shapes, out):
    if f["type"] not in BR.B["pictures"]["accept"]: out.append([name, "type"]); return
    if BR.picture_problems("ad_photo", f["w"], f["h"], f["bytes"]): out.append([name, "picture"])
    elif shapes and not any(cut(s, f["w"], f["h"], f["crop"].get(s))[1] for s in shapes): out.append([name, "small"])
    n = len(f["alt"].strip())
    if not n or n > M["description_max"]: out.append([name, "description"])


def _video(m, shapes, out):
    v, f = M["video"], m["files"][0]
    if f["type"] not in v["types"] or f["codec"] not in v["codecs"]: out.append(["file0", "codec"])
    if f["bytes"] > v["max_bytes"]: out.append(["file0", "heavy"])
    if max(f["w"], f["h"]) > v["max_side"] or (shapes and not any(cut(s, f["w"], f["h"], f["crop"].get(s))[1] for s in shapes)): out.append(["file0", "video_size"])
    n = len(f["alt"].strip())
    if not n or n > M["description_max"]: out.append(["file0", "description"])
    a, z = m["cut"]
    if not (0 <= a < z <= f["ms"] and v["seconds"][0] * 1000 <= z - a <= v["seconds"][1] * 1000): out.append(["cut", "length"])
    if not m["cover"]: out.append(["cover", "cover"])
    else: _photo({**m["cover"], "alt": m["cover"]["alt"] or f["alt"]}, "cover", shapes, out)
    lines = m["captions"]
    if len(lines) > M["captions"]["lines"] or any(not x.strip() or len(x) > M["captions"]["max"] for x in lines): out.append(["captions", "captions_long"])
    elif f["sound"] and not m["quiet"] and not lines: out.append(["captions", "captions"])


def problems(stream, media):
    """Everything still wrong with the files, all at once, as [field, code]."""
    if media is None: return []
    st, k, out = M["streams"][stream], media["format"], []
    if k not in st["formats"]: return [["format", "format"]]
    shapes, files = st["shapes"] if k in ("photo", "video") else ["square"], media["files"]
    if k == "cards":
        if not M["cards"][0] <= len(files) <= M["cards"][1]: out.append(["files", "cards"])
    elif len(files) != 1: return [["files", "file"]]
    if k == "video": _video(media, shapes, out); return out
    for i, f in enumerate(files):
        _photo(f, f"file{i}", shapes, out)
        if k == "cards" and not 0 < len(f["words"].strip()) <= M["card_words_max"]: out.append([f"file{i}", "card_words"])
    if k == "collection" and (not M["products"][0] <= len(media["products"]) <= M["products"][1] or len(set(media["products"])) < len(media["products"])): out.append(["products", "products"])
    return out


def signs(media):
    """What LynkAssist points out about the files to the person who looks: signs only."""
    if not media: return []
    all_ = media["files"] + ([media["cover"]] if media["cover"] else [])
    out = {"asked"} if any(f.get("asked") for f in all_) else set()
    if media["format"] == "video" and media["files"] and media["files"][0]["sound"] and media["quiet"]: out.add("listen")
    return sorted(out)


def texts(media):
    """Every piece of writing that goes with the files, so the same signs are looked for in it as in the advert's words."""
    return [] if not media else [x for f in media["files"] for x in (f.get("words", ""), f["alt"]) if x] + list(media["captions"])


def shown(media, stock, lite):
    """What a screen really draws now: {format, files, products}. stock: {product: how many are left}; a product that is not in it is not
    counted. Sold out is never shown: its card goes, a collection with too few left shows its cover alone. Lite mode shows words."""
    words = {"format": "words", "files": [], "products": []}
    if not media or lite: return words
    def left(p): return not p or stock.get(p, 1) > 0
    k, files, n = media["format"], list(range(len(media["files"]))), [p for p in media["products"] if left(p)]
    if k == "cards":
        files = [i for i in files if left(media["files"][i]["to"])]
        return words if not files else {"format": "cards" if len(files) >= M["cards"][0] else "photo", "files": files, "products": []}
    if k == "collection": return {"format": k if len(n) >= M["products"][0] else "photo", "files": files, "products": n if len(n) >= M["products"][0] else []}
    return {"format": k, "files": files, "products": []}


def caption(media, at):
    """The caption to show at this moment of the cut video (milliseconds from its first picture); the lines share the time evenly."""
    a, z = media["cut"]
    n = len(media["captions"])
    return media["captions"][at * n // (z - a)] if n and 0 <= at < z - a else ""


def plays_itself(stream): return stream in M["plays_itself"]
