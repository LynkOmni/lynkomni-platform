"""What LynkCCTV sees, in rules (CCTV UPDATE, master blueprint section 89; catalog/eyes.v1.json). Only whole numbers and plain lists, so
every rule here is checked without a picture or a model: where something moved, which part of the picture to look at, which boxes are the
same thing, which sight goes to the alarm engine, how many cameras a computer can watch, and how well a model did on a test set.
services/camera_eyes.py runs the model on the site's own computer. It says what a thing looks like, never who somebody is."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "eyes.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
LOOK, BAR = REG["look"], REG["bar"]


class Refused(Exception):
    """A model that is not in the register, or not under a licence it allows."""


def model(mid):
    """The register's entry of a model, or a refusal: nothing else is ever loaded."""
    m = next((x for x in REG["models"] if x["id"] == mid), None)
    if not m:
        raise Refused(f"{mid} is not in the register")
    if m["licence"] not in REG["licences"]:
        raise Refused(f"{mid} is under {m['licence']}")
    return m


def kind_of(trained_on, cls):
    """What a model's own class is for LynkCCTV, or None: a thing nobody asked about is never reported."""
    return next((k for k, v in REG["kinds"][trained_on].items() if cls in v), None)


def sub_of(trained_on, cls):
    """Which kind of vehicle it looks like (car, truck, bus, motorcycle), only to help a search; None when the model cannot say."""
    return next((k for k, v in REG["subs"].get(trained_on, {}).items() if cls in v), None)


# ---- a box is (left, top, right, bottom) in whole pixels
def overlap_bp(a, b):
    w, h = min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])
    if w <= 0 or h <= 0:
        return 0
    both = w * h
    return both * 10_000 // ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - both)


def close_bp(a, b, steps=1):
    """How near two boxes of the same kind are, for a thing that walked on between two looks: full when they lie on each other, nothing when
    their middles are more than one body height apart for each look since, or one is much taller than the other."""
    ha, hb = a[3] - a[1], b[3] - b[1]
    if min(ha, hb) * 10_000 < max(ha, hb) * LOOK["same_height_bp"]:
        return 0
    far, reach = abs(a[0] + a[2] - b[0] - b[2]) + abs(a[3] - b[3]) * 2, 2 * max(ha, hb) * min(3, max(1, steps))
    return max(0, 10_000 - far * 10_000 // reach)


def one_each(found):
    """Several boxes on one thing become the surest one. found: {box, kind, sure}."""
    out = []
    for f in sorted(found, key=lambda x: (-x["sure"], x["box"])):
        if not any(o["kind"] == f["kind"] and overlap_bp(o["box"], f["box"]) >= LOOK["overlap_bp"] for o in out):
            out.append(f)
    return out


def stands_at(box, width, height):
    """Where a thing stands: the middle of its lower edge, in ten thousandths of the picture, as every zone of LynkCCTV is drawn."""
    return [min(10_000, max(0, (box[0] + box[2]) * 5_000 // width)), min(10_000, max(0, box[3] * 10_000 // height))]


# ---- looking only where something moved
def moved(before, now):
    """The cells whose light changed. before and now: rows of whole numbers 0 to 255. When the light changes everywhere at once (a lamp, a
    cloud), the step is measured from that common change, so a lamp is not a crowd."""
    n = [b - a for x, y in zip(before, now) for a, b in zip(x, y)]
    common = sorted(n)[len(n) // 2]
    wide = len(now[0])
    return [(i % wide, i // wide) for i, d in enumerate(n) if abs(d - common) >= LOOK["light_step"]]


def look_at(cells, width, height):
    """The part of the picture to look at: around the cells that moved, with room beside them; the whole picture when that is most of it;
    None when too little moved."""
    if len(cells) < LOOK["least_cells"]:
        return None
    cw, ch = LOOK["cells"]
    x0, y0 = min(c[0] for c in cells) * width // cw, min(c[1] for c in cells) * height // ch
    x1, y1 = (max(c[0] for c in cells) + 1) * width // cw, (max(c[1] for c in cells) + 1) * height // ch
    side = max(x1 - x0, y1 - y0)
    room = side * LOOK["margin_bp"] // 10_000 + 1
    part = (max(0, x0 - room), max(0, y0 - room), min(width, x1 + room), min(height, y1 + room))
    return (0, 0, width, height) if (part[2] - part[0]) * (part[3] - part[1]) * 10_000 >= width * height * LOOK["whole_bp"] else part


def _next(x, t):
    """Where a thing would be now if it went on the way it went."""
    step = x.get("step")
    return x["box"] if not step else tuple(b + (step[0] + step[2]) // 2 * (t - x["t"]) if i % 2 == 0 else b + step[3] * (t - x["t"]) for i, b in enumerate(x["box"]))


class Tracks:
    """The same thing in one look after another keeps its number, so one person crossing a yard is one alarm. It follows a box, never a
    face or a body, and forgets it a few seconds after it is gone."""

    def __init__(self):
        self.live, self.n = [], 0

    def join(self, found, t):
        self.live = [x for x in self.live if t - x["t"] <= LOOK["keep_track_s"]]
        pairs = sorted(((close_bp(_next(x, t), f["box"], (t - x["t"]) + 1), x["id"], i) for x in self.live for i, f in enumerate(found) if x["kind"] == f["kind"]), key=lambda p: (-p[0], p[1], p[2]))
        ids, used = {}, set()
        for bp, tid, i in pairs:
            if bp >= LOOK["same_track_bp"] and tid not in used and i not in ids:
                ids[i] = tid
                used.add(tid)
        out = []
        for i, f in enumerate(found):
            if i not in ids:
                self.n += 1
                ids[i] = self.n
                self.live.append({"id": self.n})
            x = next(x for x in self.live if x["id"] == ids[i])
            if "box" in x and t > x["t"]:
                x["step"] = [(n - o) // (t - x["t"]) for n, o in zip(f["box"], x["box"])]
            x.update(box=f["box"], kind=f["kind"], t=t)
            out.append({**f, "track": ids[i]})
        return out

    def waiting(self, t):
        """Something was there a moment ago: keep looking, though it stands still."""
        return any(t - x["t"] <= LOOK["keep_track_s"] for x in self.live)


class Lying:
    """Who lies still, by the spot and not by the person: when somebody falls, the box changes so much that it may get a new number."""

    def __init__(self):
        self.spots = []

    def join(self, found, t):
        """The same things, with "lies": how many seconds so far, once it is long enough."""
        self.spots = [s for s in self.spots if t - s["t"] <= REG["lying"]["gone_s"]]
        out = []
        for f in found:
            w, h = f["box"][2] - f["box"][0], f["box"][3] - f["box"][1]
            if f["kind"] == "person" and w * 100 >= h * REG["lying"]["wide_pc"]:
                s = max(self.spots, key=lambda s: overlap_bp(s["box"], f["box"]), default=None)
                if not s or overlap_bp(s["box"], f["box"]) < REG["lying"]["same_bp"]:       # compared with where it began, so somebody who crawls away starts again
                    s = {"box": f["box"], "since": t}
                    self.spots.append(s)
                s["t"] = t
                if t - s["since"] >= REG["lying"]["still_s"]:
                    f = {**f, "lies": t - s["since"]}
            out.append(f)
        return out


def on_trial(found, rows=None):
    """Marks what may not call anybody yet, because its kind did not pass its bar in every group (may_call)."""
    rows = REG["measured"] if rows is None else rows
    kinds = {k: bool(may_call(rows, k)) for k in {f["kind"] for f in found} | {"lying"}}
    return [{**f, **({"trial": True} if kinds[f["kind"]] else {}), **({"lies_trial": True} if f.get("lies") and kinds["lying"] else {})} for f in found]


def sights(camera, found, t, width, height, by):
    """What goes to the alarm engine (ts/src/camalarmlive.ts sight), and why: what was seen, how sure, and which model said so."""
    return [{"id": f"{camera}:{t}:{f['track']}", "camera": camera, "t": t, "track": str(f["track"]), "kind": f["kind"], "at": stands_at(f["box"], width, height), "sure": f["sure"], "by": by, **({"sub": f["sub"]} if f.get("sub") else {}), **({"look": f["look"], "colour": f["colour"]} if f.get("look") else {}), **{k: f[k] for k in ("lies", "trial", "lies_trial") if f.get(k)}} for f in found]


# ---- how many cameras a computer can watch
def cameras_for(look_ms, cores, busy_bp=10_000):
    """Said before the owner relies on it. look_ms: the slowest usual look (nine out of ten are faster); busy_bp: how much of the time
    something moves; a part of the computer is always kept free for recording. Rounded down."""
    if look_ms <= 0 or cores <= 0:
        raise ValueError("measure first")
    free = cores * 1000 * (10_000 - LOOK["reserve_bp"])                                   # thousandths of a core-second in each second, times 10,000
    need = look_ms * 1000 * max(1, busy_bp) // LOOK["every_ms"]
    return max(0, free // need)


# ---- how well a model does, measured and never claimed
def measure(pictures):
    """pictures: {group, truth: [{box, kind}], found: [{box, kind, sure}]}. For each group and kind: how many were there, found, and how
    many of the calls were right. A thing is found once; a second box on it is a wrong call."""
    out = {}
    for p in pictures:
        left = list(p["truth"])
        for x in left:
            out.setdefault((p["group"], x["kind"]), {"there": 0, "found": 0, "calls": 0, "right": 0})["there"] += 1
        for f in sorted(p["found"], key=lambda x: -x["sure"]):
            row = out.setdefault((p["group"], f["kind"]), {"there": 0, "found": 0, "calls": 0, "right": 0})
            row["calls"] += 1
            best = max((x for x in left if x["kind"] == f["kind"]), key=lambda x: overlap_bp(x["box"], f["box"]), default=None)
            if best and overlap_bp(best["box"], f["box"]) >= BAR["match_bp"]:
                left.remove(best)
                row["found"] += 1
                row["right"] += 1
    return [{"group": g, "kind": k, **v, "found_bp": v["found"] * 10_000 // v["there"] if v["there"] else None, "right_bp": v["right"] * 10_000 // v["calls"] if v["calls"] else None} for (g, k), v in sorted(out.items())]


def weakest(rows, kind):
    L = [r for r in rows if r["kind"] == kind and r["found_bp"] is not None]
    return min(L, key=lambda r: (r["found_bp"], r["group"])) if L else None


def may_call(rows, kind):
    """May this kind call somebody? Only when every group was measured on enough things and each one passed. Otherwise the reasons."""
    why = []
    for g in BAR["groups"]:
        r = next((x for x in rows if x["group"] == g and x["kind"] == kind), None)
        if not r or r["there"] < BAR["least_shown"]:
            why.append(f"{g}: not measured")
        elif r["found_bp"] < BAR["found_bp"][g] or (r["right_bp"] or 0) < BAR["right_bp"]:
            why.append(f"{g}: below the bar")
    return why


def problems(r=None):
    r, out = r or REG, []
    for m in r["models"]:
        if m["licence"] not in r["licences"]:
            out.append(f"{m['id']}: licence {m['licence']} is not allowed")
        if len(m["sha256"]) != 64 or not m["url"].startswith("https://") or not m["licence_at"].startswith("https://"):
            out.append(f"{m['id']}: its fingerprint, address and licence page are needed")
        if m["trained_on"] not in r["kinds"]:
            out.append(f"{m['id']}: what its classes mean is not written")
    if len({m["id"] for m in r["models"]}) != len(r["models"]):
        out.append("a model twice")
    if set(r["bar"]["found_bp"]) != set(r["bar"]["groups"]):
        out.append("every group has a bar")
    return out
