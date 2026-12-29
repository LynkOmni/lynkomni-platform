"""The recorder looks after itself (CCTV UPDATE, master blueprint section 89; improvements 24 and 26; catalog/cctv.v1.json care): which new
software may go in, on which recorder or camera, in what order and when it comes out again, and what the health page says to do."""
import base64
import hashlib
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "cctv.v1.json"), encoding="utf-8") as _f:
    CARE = json.load(_f)["care"]
VERSION = re.compile(r"^\d{1,4}\.\d{1,4}\.\d{1,4}$")


def newer(a, b):
    """Whether version a is newer than b."""
    if not VERSION.match(a) or not VERSION.match(b):
        raise ValueError("a version is three numbers")
    return tuple(map(int, a.split("."))) > tuple(map(int, b.split(".")))


def text(note):
    """What is signed: the note without its signature, always written the same way."""
    return json.dumps({k: v for k, v in note.items() if k != "sig"}, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def may_install(note, files, now, keys):
    """Why this software may not go in, or None. note: {version, for, files: {name: sha256}, key, sig}; files: {name: bytes}; now: the
    version that runs; keys: {name: public key} known since the recorder was set up."""
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
    try:
        Ed25519PublicKey.from_public_bytes(base64.b64decode(keys[note["key"]])).verify(base64.b64decode(note["sig"]), text(note))
    except (KeyError, TypeError, ValueError, InvalidSignature):
        return "not_signed"
    if note.get("for") != "recorder":
        return "not_for_this"
    if not VERSION.match(note.get("version", "")) or not newer(note["version"], now):
        return "not_newer"                               # an old version with an old fault never comes back in this way
    want = note.get("files") or {}
    if not want or set(want) != set(files) or any(hashlib.sha256(files[n]).hexdigest() != d for n, d in want.items()):
        return "not_whole"
    return None


def together(count):
    """How many are changed at the same time: a tenth of them, at least one."""
    return max(1, count * CARE["together_bp"] // 10_000)


def next_ones(units, alarm_open):
    """Which are updated now. units: [{id, spare, state}] with state waiting, trying, done, back (put back) or failed. One failure stops the
    rest until a person has looked; nothing starts while an alarm is open."""
    if alarm_open or any(u["state"] in ("trying", "back", "failed") for u in units):
        return []
    wait = sorted((u for u in units if u["state"] == "waiting"), key=lambda u: not u.get("spare"))
    if not wait:
        return []
    if any(u["state"] == "waiting" and u.get("spare") for u in units):
        return [wait[0]["id"]]                           # the spare first and alone, so somebody can always take over
    return [u["id"] for u in wait[:together(len(units))]] if any(u["state"] == "done" for u in units) else [wait[0]["id"]]       # the very first one is alone too


def after(began, now, was, is_, answers):
    """What becomes of one being tried: "done", "back" or None (still trying). was, is_: the cameras it watched before and watches now."""
    if answers and set(was) <= set(is_):
        return "done"
    return "back" if now - began >= CARE["trial_s"] else None


def health(f):
    """The health page: {"state": ok, look or danger, "todo": [...]}, the most pressing first. f: used_bp, disk_ok, heat_tenths_c (or None when
    the computer does not say), busy_bp, late_s, lost_bp, spare_quiet_s (None: no spare), clock_ok."""
    L, D, out = CARE["look"], CARE["danger"], []

    def see(what, value, limit):
        if value is not None and value >= L[limit]:
            out.append(("danger" if value >= D[limit] else "look", what))
    if not f["disk_ok"]:
        out.append(("danger", "disk_failing"))
    see("disk_full", f["used_bp"], "disk_bp")
    see("too_hot", f["heat_tenths_c"], "hot_tenths_c")
    see("too_busy", f["busy_bp"], "busy_bp")
    see("pictures_late", f["late_s"], "late_s")
    see("pictures_lost", f["lost_bp"], "lost_bp")
    if f["spare_quiet_s"] is None:
        out.append(("look", "no_spare"))
    else:
        see("spare_quiet", f["spare_quiet_s"], "alone_s")
    if not f["clock_ok"]:
        out.append(("look", "clock_off"))
    out.sort(key=lambda x: x[0] != "danger")
    return {"state": "danger" if any(s == "danger" for s, _ in out) else "look" if any(w != "no_spare" for _, w in out) else "ok", "todo": [w for _, w in out]}
