#!/usr/bin/env python3
"""Gathers stock photos and videos for LynkOmni's own pages, for the owner to look at (catalog/photos.v1.json).

    python3 tools/photos/gather.py test             one search; says only whether the key works
    python3 tools/photos/gather.py <folder>         finds, checks and enhances, and writes <folder>/look.html
    python3 tools/photos/gather.py <folder> --only lynkpos,market

Needs PIXABAY_API_KEY, PHOTO_FACE_MODEL (the face finder's file), pillow and opencv. The key travels in the address of a search,
so no error, log or file ever holds an address of one. One use failing never stops the others: it keeps its drawing."""
import argparse, base64, collections, hashlib, html, io, json, os, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import photos as PH
from core.picture_scan import distance
from tools.photos import design as DS

P = PH.P
PAUSE = 60 / P["source"]["per_minute"]
HOSTS = ("pixabay.com", "cdn.pixabay.com")


class SourceFailed(RuntimeError):
    """The source could not be used. Its words are fixed: never an address, never the key."""


def host_ok(url):
    u = urllib.parse.urlsplit(url)
    if u.scheme != "https" or u.hostname not in HOSTS:
        raise SourceFailed("an address outside the photo source")


class _Same(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        host_ok(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _open(url, limit):
    req = urllib.request.Request(url, headers={"User-Agent": "LynkOmni photo job"})
    with urllib.request.build_opener(_Same).open(req, timeout=40) as r:
        body = r.read(limit + 1)
    if len(body) > limit:
        raise SourceFailed("a file over its size limit")
    return body


class Source:
    def __init__(self, key, cache):
        self.key, self.cache = key, cache
        os.makedirs(cache, exist_ok=True)

    def _get(self, url, limit):
        host_ok(url)
        for n in range(3):
            time.sleep(PAUSE)
            try:
                return _open(url, limit)
            except SourceFailed:
                raise
            except urllib.error.HTTPError as e:
                code = e.code
                if code in (400, 401, 403):
                    raise SourceFailed(f"the source refused the request ({code}): check the key") from None
                if code == 429:
                    time.sleep(60 if PAUSE else 0)
                why = f"the source answered {code}"
            except Exception:
                why = "the source could not be reached"
        raise SourceFailed(why) from None

    def search(self, q, video=False):
        name = hashlib.sha256(json.dumps([q, video, P["source"]["per_page"]]).encode()).hexdigest()[:24] + ".json"
        path = os.path.join(self.cache, name)
        if os.path.exists(path) and time.time() - os.path.getmtime(path) < P["source"]["cache_hours"] * 3600:
            with open(path, encoding="utf-8") as f:
                return json.load(f)
        ask = {"key": self.key, "q": q, "lang": "en", "safesearch": "true", "per_page": P["source"]["per_page"]}
        ask.update({"video_type": "film"} if video else {"image_type": "photo", "orientation": "horizontal"})
        body = self._get(P["source"]["videos" if video else "images"] + "?" + urllib.parse.urlencode(ask), 5_000_000)
        try:
            hits = json.loads(body)["hits"]
        except (ValueError, KeyError, TypeError):
            raise SourceFailed("the source gave an answer that cannot be read") from None
        with open(path, "w", encoding="utf-8") as f:
            json.dump(hits, f)
        return hits


# ---------------------------------------------------------------- looking at a picture
_FACE = {}


def faces(im):
    """How many faces are in the picture, big enough to matter. It only counts; it never knows whose they are."""
    import cv2, numpy as np
    if "m" not in _FACE:
        _FACE["m"] = cv2.FaceDetectorYN.create(os.environ["PHOTO_FACE_MODEL"], "", (320, 320), 0.6)
        _FACE["old"] = [cv2.CascadeClassifier(cv2.data.haarcascades + f"haarcascade_{n}.xml") for n in ("frontalface_alt2", "profileface")]
    a = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
    _FACE["m"].setInputSize((a.shape[1], a.shape[0]))
    _, found = _FACE["m"].detect(a)
    n = 0 if found is None else sum(1 for f in found if f[3] >= 14)      # under 14 px high nobody can be known
    grey = cv2.cvtColor(a, cv2.COLOR_BGR2GRAY)
    return n + sum(len(c.detectMultiScale(grey, 1.1, 8, minSize=(48, 48))) for c in _FACE["old"])


def scanner(im):
    """The reasons of LynkOmni's own picture scanner."""
    from core import picture_scan
    s = im.convert("RGBA"); s.thumbnail((480, 480))
    r = picture_scan.scan("cover", s.width, s.height, s.tobytes())
    return [p["reason"] for p in r["problems"]], r["fingerprint"]


def enhance(im):
    """(picture, what was done): contrast and light, only where they are poor. It never paints anything in."""
    import math
    from PIL import Image, ImageOps, ImageStat
    e, done = P["enhance"], []
    st = ImageStat.Stat(im.convert("L")); mean = st.mean[0]
    lo, hi = e["light_mean"]
    if st.stddev[0] < e["contrast_min"]:
        im = Image.blend(im, ImageOps.autocontrast(im, cutoff=0.5, preserve_tone=True), 0.6); done.append("contrast")
        mean = ImageStat.Stat(im.convert("L")).mean[0]
    if not lo <= mean <= hi:
        g = math.log((lo if mean < lo else hi) / 255) / math.log(max(1, min(254, mean)) / 255)
        g = max(0.65, min(1.4, g))
        im = im.point([round(255 * (v / 255) ** g) for v in range(256)] * 3); done.append("light")
    return im, done


def shape(im, sh, at):
    """(picture, larger): one screen's cut around the subject, as large as that screen needs and the photo honestly allows, sharp."""
    from PIL import Image, ImageFilter
    e, (rw, rh) = P["enhance"], sh["ratio"]
    c = DS.cut(im, sh["ratio"], at)
    want = min(sh["widths"][-1], c.width * e["most_larger_x100"] // 100)
    larger = want > c.width
    c = c.resize((want, round(want * rh / rw)), Image.LANCZOS)
    return c.filter(ImageFilter.UnsharpMask(e["sharp_radius_x10"] / 10, e["sharp_percent"], 3)), larger


def opened(body):
    from PIL import Image, ImageOps
    im = Image.open(io.BytesIO(body))
    if im.format not in ("JPEG", "PNG", "WEBP"):
        raise ValueError("not a photo")
    return ImageOps.exif_transpose(im).convert("RGB")                    # a new picture: place and camera data stay behind


def frames(path):
    """Eight moments spread over a video."""
    import cv2
    from PIL import Image
    v = cv2.VideoCapture(path); n = int(v.get(cv2.CAP_PROP_FRAME_COUNT)); out = []
    for i in range(8):
        v.set(cv2.CAP_PROP_POS_FRAMES, n * (2 * i + 1) // 16)
        ok, a = v.read()
        if ok:
            out.append(Image.fromarray(cv2.cvtColor(a, cv2.COLOR_BGR2RGB)))
    v.release()
    return out


# ---------------------------------------------------------------- the work
MAYBE = {"text", "watermark", "code", "frame"}                            # the scanner may take shelves or fences for these: a person looks


def finish(im, base, place, folder):
    """The finished files of one picture for one kind of place, or the reasons it is refused after enhancing."""
    better, done = enhance(im)
    after = set(scanner(better)[0]) - MAYBE
    if after:
        return None, sorted(after)
    pl, at, shapes = P["places"][place], DS.focus(better), {}
    for name, sh in pl["shapes"].items():
        full, larger = shape(better, sh, at); files = []
        if larger and "larger" not in done:
            done.append("larger")
        for w in sorted({min(w, full.width) for w in sh["widths"]}):
            kb = next(v for k, v in P["budgets_kb"].items() if int(k) >= w)
            body = DS.fitted(full.resize((w, round(w * full.height / full.width))), kb); f = f"{base}.{name}.{w}.webp"
            with open(os.path.join(folder, f), "wb") as o:
                o.write(body)
            files.append({"file": f, "width": w, "bytes": len(body), "fits": len(body) <= kb * 1024, "sha256": hashlib.sha256(body).hexdigest()})
        shapes[name] = {"files": files, "veil": DS.veils(full, pl["words"][name])}
    return {"enhanced": done, "subject_at": at, "first_look": DS.first_look(better), "shapes": shapes}, []


def one_use(src, use, folder, today, taken):
    rows, later, left, t = [], [], [], P["take"]
    hits = [h for q in use["search"] for h in src.search(q)]

    def add(h, im, print_, closely):
        if any(distance(print_, x) <= P["duplicate_bits"] for x in taken.values()):
            left.append((h["id"], "double")); return
        base = f"{use['id']}-{h['id']}"
        made, why = finish(im, base, use["place"], folder)
        if why:
            left.append((h["id"], ", ".join(why))); return
        taken[h["id"]] = print_
        im.save(os.path.join(folder, base + ".before.webp"), quality=88)
        rows.append({"use": use["id"], "id": h["id"], "page": h["pageURL"], "maker": h.get("user", ""), "tags": h["tags"], "taken_on": today, "look_closely": closely,
                     "before": base + ".before.webp", **made})
    for h in [h for h in PH.choose(use, hits) if h["id"] not in taken][:t["try"]]:
        if len(rows) >= t["keep"]:
            break
        body = src._get(h["largeImageURL"], t["max_bytes"])
        try:
            im = opened(body)
        except Exception:
            left.append((h["id"], "cannot be read")); continue
        why, print_ = scanner(im)
        if faces(im):
            left.append((h["id"], "face")); continue
        if not why:
            add(h, im, print_, [])
        elif set(why) <= MAYBE and len(later) < t["keep"]:
            later.append((h, im, print_, why))
        else:
            left.append((h["id"], why[0]))
    for x in later:
        if len(rows) < t["keep"]:
            add(*x)
    return rows, left, len(hits)


def one_video(src, use, folder, today):
    t = P["take"]; lo, hi = t["video_seconds"]
    fit = [h for q in use["search"] + ([use["search"][0].split()[0]] if len(use["search"]) == 1 else []) for h in src.search(q, True)
           if lo <= h.get("duration", 0) <= hi and not h.get("isAiGenerated") and PH.match(use, h.get("tags"))[0]]
    for h in sorted(fit, key=lambda h: (-PH.strength(use, h["tags"]), h["id"]))[:8]:
        v = h["videos"].get("small") or {}
        if not v.get("url") or v.get("width", 0) <= v.get("height", 0) or v.get("size", 0) > t["video_max_bytes"]:
            continue
        name = f"{use['id']}-{h['id']}.mp4"; path = os.path.join(folder, name)
        with open(path, "wb") as f:
            f.write(src._get(v["url"], t["video_max_bytes"]))
        fr = frames(path)
        if len(fr) < 6 or any(faces(x) for x in fr) or any(set(scanner(x)[0]) - MAYBE - {"blurry"} for x in fr[1:-1:2]):
            os.remove(path); continue
        fr[3].save(os.path.join(folder, name + ".webp"), quality=80)
        return [{"use": use["id"], "id": h["id"], "page": h["pageURL"], "maker": h.get("user", ""), "tags": h["tags"], "taken_on": today,
                 "seconds": h["duration"], "file": name, "still": name + ".webp"}]
    return []


def small(path, w=760):
    from PIL import Image
    im = Image.open(path).convert("RGB"); im.thumbnail((w, w)); b = io.BytesIO(); im.save(b, "WEBP", quality=74)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()


def framed(folder, p, name, side, theme, words):
    sh = p["shapes"][name]; v = sh["veil"][theme][side]; x = html.escape
    pic = small(os.path.join(folder, sh["files"][-1]["file"]), 720)
    if v is None:
        return f'<div data-theme="{theme}"><figure class="ph"><img alt="" src="{pic}"></figure><p class="s">{name}, {theme}: words stand beside this photo, not on it.</p></div>'
    return (f'<div data-theme="{theme}"><figure class="ph" data-words="{side}" style="--ph-{theme}:{v}"><img alt="" src="{pic}"><div class="ph-words"><b>{x(words)}</b></div></figure>'
            f'<p class="s">{name}, {theme}</p></div>')


def look(folder, report):
    """One page that opens on a phone without the internet: every use, original and finished, light and dark, or its drawing."""
    import visuals
    x = html.escape; out = []
    for r in report["uses"]:
        u = PH.USES[r["use"]]; body = ""
        for n, p in enumerate(r["photos"], 1):
            one = "bottom" if u["place"] == "section" else "start"
            body += (f'<h3>Choice {n}</h3><div class="p"><div><img class="o" alt="The original photo" src="{small(os.path.join(folder, p["before"]), 560)}"><p class="s">Original</p></div>'
                     + framed(folder, p, "computer", one, "light", "Sample words") + framed(folder, p, "computer", one, "dark", "Sample words")
                     + (framed(folder, p, "phone", "bottom", "light", "Sample words") if u["place"] == "hero" else "")
                     + f'</div><p class="s">{"<b>Look closely: there may be writing or a brand in it.</b> " if p["look_closely"] else ""}Better: {x(", ".join(p["enhanced"]) or "it was good already")}. Photo {p["id"]} by {x(p["maker"])} on Pixabay. {x(p["tags"])}</p>')
        for v in r["videos"]:
            body += f'<div class="p"><div><img class="o" alt="A moment of the video" src="{small(os.path.join(folder, v["still"]), 560)}"><p class="s">Video {v["id"]}, {v["seconds"]} seconds, by {x(v["maker"])} on Pixabay (one moment)</p></div></div>'
        draw = base64.b64encode(visuals.svg_text(u["fallback"], "light").encode()).decode()
        why = "LynkOmni drawing, shown whenever the photo cannot be" if r["photos"] else "LynkOmni drawing. " + (r.get("problem") or u.get("why") or "No photo passed every check.")
        body += f'<div class="d"><img alt="{x(visuals.alt(u["fallback"]))}" src="data:image/svg+xml;base64,{draw}"><p class="s">{x(why)}</p></div>'
        out.append(f'<section><h2>{x(r["use"])}</h2><p>{x(u.get("purpose", ""))}</p>{body}</section>')
    css = "".join((f':root,[data-theme="{t}"]' if t == "light" else f'[data-theme="{t}"]') + "{" + "".join(f"--{k}:{DS.THEMES[t][k][0]};" for k in ("bg-base", "bg-subtle", "text-primary", "text-secondary", "brand-glow")) + "}" for t in ("light", "dark"))
    with open(os.path.join(ROOT, "web", "photos", "photo.css"), encoding="utf-8") as f:
        css += ":root{--radius-card:16px}" + f.read()
    page = ('<!DOCTYPE html><html lang="en" dir="ltr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LynkOmni photos</title><style>' + css +
            'body{font:16px/1.5 system-ui,sans-serif;max-width:1200px;margin:auto;padding:16px;color:#18181B;background:#FAFAFA}section{border-top:1px solid #ddd;padding:16px 0}'
            '.p{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;align-items:start}.o{width:100%;border-radius:16px;display:block}.d{display:flex;gap:12px;align-items:center}'
            '.d img{width:96px}.ph-words b{font-size:clamp(18px,3vw,28px);line-height:1.2}.s{font-size:14px;color:#52525B;overflow-wrap:anywhere;margin:6px 0}</style><h1>LynkOmni photos to look at</h1>' + "".join(out) + "</html>")
    with open(os.path.join(folder, "look.html"), "w", encoding="utf-8") as f:
        f.write(page)


def main(argv=None):
    a = argparse.ArgumentParser(); a.add_argument("to"); a.add_argument("--only", default=""); a.add_argument("--cache", default=".photo-answers")
    a = a.parse_args(argv)
    key = os.environ.get("PIXABAY_API_KEY", "").strip()
    if not key:
        print("No key: PIXABAY_API_KEY is empty. Every page keeps LynkOmni's own drawing."); return 1
    src = Source(key, a.cache)
    try:
        n = len(src.search("warehouse shelves"))
    except SourceFailed as e:
        print(f"The key test failed: {e}. Every page keeps LynkOmni's own drawing."); return 1
    print(f"The key works: one search gave {n} photos.")
    if a.to == "test":
        return 0
    os.makedirs(a.to, exist_ok=True)
    only, today = {x for x in a.only.split(",") if x}, time.strftime("%Y-%m-%d", time.gmtime())
    report, taken = {"made_on": today, "uses": []}, {}
    for u in PH.uses():
        if only and u["id"] not in only:
            continue
        r = {"use": u["id"], "photos": [], "videos": []}
        if u["use"] == "photo":
            try:
                r["photos"], left, r["found"] = one_use(src, u, a.to, today, taken)
                r["left_out"] = [list(x) for x in left]
                if u.get("video"):
                    r["videos"] = one_video(src, u, a.to, today)
            except SourceFailed as e:
                r["problem"] = str(e)
            except Exception as e:                                        # its name only: a message could carry an address
                r["problem"] = "stopped by " + type(e).__name__
        report["uses"].append(r)
        print(f"{u['id']}: " + ("drawing (decided)" if u["use"] == "drawing" else f"{len(r['photos'])} photos, {len(r['videos'])} videos, {len(r.get('left_out', []))} left out of {r.get('found', 0)} found" + (f"; {r['problem']}" if r.get("problem") else "") + "".join(f"; {k} {n}" for k, n in sorted(collections.Counter(w for _, w in r.get("left_out", [])).items())) + (f"; {sum(bool(x['look_closely']) for x in r['photos'])} to look at closely" if any(x["look_closely"] for x in r["photos"]) else "")))
    with open(os.path.join(a.to, "photos.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    look(a.to, report)
    return 0


if __name__ == "__main__":
    sys.exit(main())
