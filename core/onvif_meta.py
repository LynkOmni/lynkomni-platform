"""What a camera's own recognition says (CCTV UPDATE, master blueprint section 89; improvement 4): the scene description of the ONVIF
standard (Profile M), read into the same sights as LynkCCTV's own eyes, so old and new cameras work side by side. A camera's text is never
trusted: too long, not well formed, or with a document type inside, it is refused. Only kinds LynkCCTV knows are taken, never a face, an
age or a gender that a camera may send along."""
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from fractions import Fraction

NS = "{http://www.onvif.org/ver10/schema}"
MOST_BYTES = 262_144
KINDS = {"Human": "person", "Person": "person", "Vehicle": "vehicle", "Vehical": "vehicle", "Car": "vehicle", "Bus": "vehicle", "Truck": "vehicle", "Motorcycle": "vehicle", "Bicycle": "bicycle", "Animal": "animal", "Bag": "bag", "Luggage": "bag"}
NUMBER = re.compile(r"^-?\d{1,6}(\.\d{1,12})?$")


class BadScene(Exception):
    pass


def _exact(v):
    """A number of the standard exactly as it is written, never a float."""
    v = (v or "").strip()
    if not NUMBER.match(v):
        raise BadScene("a place that is not a number")
    return Fraction(v)


def _sure(v):
    n = _exact(v if v else "0")
    if not 0 <= n <= 1:
        raise BadScene("a likelihood outside 0 to 1")
    return int(n * 100)


def _seconds(v):
    try:
        d = datetime.fromisoformat((v or "").replace("Z", "+00:00"))
    except ValueError:
        raise BadScene("a time that is not a time") from None
    return int((d if d.tzinfo else d.replace(tzinfo=timezone.utc)).timestamp())


def sights(camera, text, by):
    """The sights of one message: [{id, camera, t, track, kind, at, sure, by}]. by: the camera's maker and model, so an alarm can say who saw it."""
    if len(text) > MOST_BYTES:
        raise BadScene("too long")
    if "<!DOCTYPE" in text or "<!ENTITY" in text:
        raise BadScene("a document type is never read")
    try:
        root = ET.fromstring(text)
    except ET.ParseError:
        raise BadScene("not well formed") from None
    out = []
    for frame in root.iter(f"{NS}Frame"):
        t = _seconds(frame.get("UtcTime"))
        move, scale = frame.find(f"{NS}Transformation/{NS}Translate"), frame.find(f"{NS}Transformation/{NS}Scale")
        mx, my = (_exact(move.get("x")), _exact(move.get("y"))) if move is not None else (0, 0)
        sx, sy = (_exact(scale.get("x")), _exact(scale.get("y"))) if scale is not None else (1, 1)
        for o in frame.iter(f"{NS}Object"):
            look = o.find(f"{NS}Appearance")
            box = look.find(f"{NS}Shape/{NS}BoundingBox") if look is not None else None
            if box is None:
                continue
            best = max(((_sure(k.get("Likelihood")), KINDS.get((k.text or "").strip())) for k in look.iter(f"{NS}Type") if k.get("Likelihood")), default=(0, None), key=lambda x: x[0])
            if not best[1]:
                for c in look.iter(f"{NS}ClassCandidate"):                                    # cameras older than 2019 write it this way
                    k, n = KINDS.get((c.findtext(f"{NS}Type") or "").strip()), _sure(c.findtext(f"{NS}Likelihood"))
                    if k and n > best[0]:
                        best = (n, k)
            if not best[1]:
                continue
            x = (_exact(box.get("left")) + _exact(box.get("right"))) / 2 * sx + mx
            y = _exact(box.get("bottom")) * sy + my
            at = [min(10_000, max(0, int((x + 1) * 5_000))), min(10_000, max(0, int((1 - y) * 5_000)))]   # the standard counts up from the middle, LynkCCTV down from the top left
            oid = o.get("ObjectId") or "0"
            out.append({"id": f"{camera}:{t}:c{oid}", "camera": camera, "t": t, "track": f"c{oid}", "kind": best[1], "at": at, "sure": best[0], "by": by})
    return out
