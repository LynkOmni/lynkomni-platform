"""Looking after real cameras (LynkCCTV, CCTV UPDATE, master blueprint section 89; improvement 24; catalog/cctv.v1.json camera_care): a new
password and new software, one camera at a time, tried again at once. Runs on the site's recorder only. A password is returned once to the
recorder, which locks it away; it is never logged."""
import hashlib
import secrets
import time
import urllib.error
import urllib.request
from urllib.parse import urlsplit

from core import onvif as O
from core.cctv import REG as CCTV
from services.camera_connect import Camera, connect

RULES = CCTV["camera_care"]
SMALL, BIG, DIGIT = "abcdefghijkmnopqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789"      # nothing that looks like something else on paper


def make_password():
    """Long and by chance, with every kind of character older cameras insist on."""
    while True:
        p = "".join(secrets.choice(SMALL + BIG + DIGIT) for _ in range(RULES["password"]))
        if all(any(c in kind for c in p) for kind in (SMALL, BIG, DIGIT)):
            return p


def _signs_in(address, user, password, nets, now):
    try:
        Camera(address, user, password, nets, now).ask(address, O.WHO)
        return True
    except O.Trouble as e:
        return False if e.why in ("wrong_password", "locked") else None


def change_password(address, user, password, nets=(), open_line=False, now=time.time):
    """{"ok": True, "password": the new one} or {"ok": False, "why"}. The old one still works unless the answer is "unsure"."""
    if urlsplit(address).scheme != "https" and not open_line:
        return {"ok": False, "why": "not_private"}
    new = make_password()
    try:
        cam = Camera(address, user, password, nets, now)
        cam.ask(address, O.WHO)                          # the old password first: a wrong one stops here
        said = None
        try:
            cam.ask(address, O.user_ask(user, new))
        except O.Trouble as e:
            said = e.why
    except O.Trouble as e:
        return {"ok": False, "why": e.why}
    if _signs_in(address, user, new, nets, now):         # what the camera does counts, not what it said
        return {"ok": True, "password": new}
    if said == "no_standard" or _signs_in(address, user, password, nets, now):
        return {"ok": False, "why": "not_taken"}
    return {"ok": False, "why": "unsure", "password": new}      # both are kept and shown to the owner: nobody is locked out by silence


def update_software(address, user, password, file, sha256, nets=(), now=time.time, sleep=time.sleep):
    """The maker's own file, checked against its fingerprint before a byte leaves. {"ok": True, "before", "after"} or {"ok": False, "why"}."""
    if len(file) > RULES["most_bytes"]:
        return {"ok": False, "why": "too_big"}
    if not file or hashlib.sha256(file).hexdigest() != sha256.strip().lower():
        return {"ok": False, "why": "wrong_file"}
    try:
        cam = Camera(address, user, password, nets, now)
        before = O.who(cam.ask(address, O.WHO))["software"]
        try:
            to = O.upgrade(cam.ask(address, O.UPGRADE), cam.host)
        except O.Trouble as e:
            return {"ok": False, "why": "no_way" if e.why in ("no_standard", "bad_answer") else e.why}
        try:
            with cam.open(urllib.request.Request(to, file, {"Content-Type": "application/octet-stream"}), timeout=RULES["back_s"]):
                pass
        except urllib.error.HTTPError:
            return {"ok": False, "why": "not_taken"}
        except (OSError, urllib.error.URLError):
            pass                                         # many cameras hang up while they start again: whether it worked is seen below
    except O.Trouble as e:
        return {"ok": False, "why": e.why}
    for _ in range(0, RULES["back_s"], RULES["look_s"]):
        sleep(RULES["look_s"])
        r = connect(address, user, password, nets, now)
        if r["ok"]:                                      # signed in and showing a whole picture again
            return {"ok": True, "before": before, "after": r["software"]} if r["software"] != before else {"ok": False, "why": "same_as_before"}
    return {"ok": False, "why": "not_back"}
