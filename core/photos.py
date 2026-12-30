"""Stock photos for LynkOmni's own pages (owner, 30 December 2026; catalog/photos.v1.json).

Each use is decided on its own: a photo that matches its purpose, or LynkOmni's own drawing. show() is the only answer to
"what stands here?": an approved photo whose saved file is whole, and in every other case the drawing of visuals/. It never
asks the network for anything, so a failure of the photo source can never leave a page empty."""
import hashlib, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "photos.v1.json"), encoding="utf-8") as _f:
    P = json.load(_f)
USES = {u["id"]: u for u in P["uses"]}


def uses(kind=None):
    return [u for u in P["uses"] if kind is None or u["use"] == kind]


def words(tags):
    """The single words of a photo's tags, in small letters."""
    return set(re.findall(r"[a-z0-9]+", (tags or "").lower()))


def match(use, tags):
    """(fits, reason): a photo fits only when its tags meet every group of the use and hold no refused word."""
    w = words(tags)
    bad = sorted(w & (set(P["refuse"]) | set(use.get("refuse", ()))))
    if bad:
        return False, "refused word: " + ", ".join(bad)
    for group in use["needs"]:
        if not w & set(group):
            return False, "does not match the purpose: none of " + ", ".join(group)
    return True, ""


def strength(use, tags):
    """How well a fitting photo matches: every needed word it carries, less the words that have nothing to do with it."""
    w = words(tags)
    wanted = {x for g in use["needs"] for x in g} | {x for s in use["search"] for x in words(s)}
    return 10 * len(w & wanted) - len(w - wanted)


def choose(use, hits):
    """The fitting photos of a search, best match first; the same photo once. Never a machine-made or low-quality one."""
    t, seen, out = P["take"], set(), []
    for h in hits:
        if h.get("id") in seen or h.get("isAiGenerated") or h.get("isLowQuality") or h.get("type", "photo") != "photo":
            continue
        seen.add(h.get("id"))
        if h.get("imageWidth", 0) < t["min_width"] or h.get("imageHeight", 0) < t["min_height"] or h["imageWidth"] < h["imageHeight"]:
            continue
        if match(use, h.get("tags"))[0]:
            out.append(h)
    return sorted(out, key=lambda h: (-strength(use, h.get("tags")), -h.get("likes", 0), h["id"]))


def _whole(files, folder):
    """Every file is in the folder and is the very one that was approved."""
    base = os.path.realpath(folder)
    for f in files:
        path = os.path.realpath(os.path.join(base, f["file"]))
        if not path.startswith(base + os.sep):
            return False
        try:
            with open(path, "rb") as o:
                if hashlib.sha256(o.read()).hexdigest() != f["sha256"]:
                    return False
        except OSError:
            return False
    return bool(files)


def files_of(row, place=None):
    """The files of an approved photo (of one place) or video."""
    if row["kind"] == "video":
        return row["files"]
    return [f for p, shapes in row["places"].items() if place in (None, p) for s in shapes.values() for f in s["files"]]


def show(use_id, screen=None, lite=False, contrast=False, doc=None, root=ROOT):
    """{"kind": "photo", "photo": row, "video": row or None} or {"kind": "drawing", "visual": id, "why": reason}."""
    d = doc or P
    use = next(u for u in d["uses"] if u["id"] == use_id)

    def drawing(why):
        return {"kind": "drawing", "visual": use["fallback"], "why": why}
    if use["use"] != "photo":
        return drawing("decided")
    if screen in d["never_on"]:
        return drawing("protected_screen")
    if lite or contrast:
        return drawing("lite" if lite else "contrast")
    if d["status"] != "live":
        return drawing("not_live")
    mine = [r for r in d["approved"] if use_id in r["uses"]]
    rows = [r for r in mine if r["kind"] == "photo"]
    if not rows:
        return drawing("none_approved")
    video = next((r for r in mine if r["kind"] == "video" and _whole(files_of(r), os.path.join(root, d["store"]["videos"]))), None)
    for r in rows:
        if _whole(files_of(r, use["place"]), os.path.join(root, d["store"]["photos"])):
            return {"kind": "photo", "photo": r, "video": video}
    return drawing("file_missing_or_changed")
