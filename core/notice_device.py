"""NOTICE part 2 (owner 2026-12-29, points 142 to 149): one device, from setting it up to giving it away. The reference for
ts/src/noticedevices.ts; contract/vectors/notice.v1.json (tools/notice_vectors.py) proves the two agree. Rules only in
catalog/notice.v1.json device. Everything is worked out on the device; nothing about it is sent."""
import datetime

from core import notice as N

R = N.REG["device"]


def setup(allowed, can=True, sounds=False, install="none", privacy=False, tested=False):
    """The steps of Set up this device: [(step, done or open)]. allowed: granted, denied, ask or None; can: this browser can show
    notifications; install: how this browser installs LynkOmni ("none": it is there already or cannot); the rest: whether the person has
    been through that step. A step that cannot be done here is left out."""
    done = {"notifications": allowed == "granted", "sounds": sounds, "install": False, "privacy": privacy, "test": tested}
    out = {"notifications": not can, "install": install == "none", "test": allowed != "granted"}
    return [(s, "done" if done[s] else "open") for s in R["setup"]["steps"] if not out.get(s)]


def next_step(steps):
    return next((s for s, d in steps if d == "open"), None)


def lost(before, now):
    """The browser took the permission back by itself or the person blocked it: to be said once. The caller then keeps `now` as before."""
    return before == "granted" and now in ("ask", "denied")


def too_old(browser, version, today, last_said=None, ending=None):
    """What to tell the owner of a browser that will soon be too old, or None. {on, days, ways}; days below 0: the day is past."""
    e = next((x for x in (R["too_old"]["ending"] if ending is None else ending) if x["browser"] == browser and version is not None and version < x["below"]), None)
    if e is None:
        return None
    day = datetime.date.fromisoformat
    left = (day(e["on"]) - day(today)).days
    if left > R["too_old"]["warn_days"] or (last_said and (day(today) - day(last_said)).days < R["too_old"]["every_days"]):
        return None
    return {"on": e["on"], "days": left, "ways": list(R["too_old"]["ways"])}


def hand_on(unsent, online=True):
    """What giving the device away does now: ("wait", unsent) while something has not been sent, else ("go", the steps in order)."""
    return ("send" if online else "offline", unsent) if unsent > 0 else ("go", list(R["hand_on"]["order"]))


def beside(me, phones, kind, now):
    """ring or light for this phone. phones: every phone of the counter this one knows, itself included:
    [{id, role, used, heard}] (used: when a person last touched it; heard: when it last spoke on the local link)."""
    mine = next(p for p in phones if p["id"] == me)
    if N.family(kind) not in R["beside"]["families"]:
        return "ring"
    near = [p for p in phones if p["role"] == mine["role"] and (p["id"] == me or 0 <= now - p["heard"] <= R["beside"]["heard_s"])]
    return "ring" if min(near, key=lambda p: (-p["used"], p["id"]))["id"] == me else "light"


def may_copy(kind, what, value, words="full", private=False, own_hosts=()):
    """Whether the copy icon stands beside a code or link in the top bar. words: what the place shows (N.present words); private: the
    record itself is private. Never money, health, sign-in or anything of a sensitive area, and never a stranger's link."""
    if what not in R["copy"]["kinds"] or words != "full" or not value or private or kind.startswith("health_") or N.REG["areas"][N.KINDS[kind]["area"]]["sensitive"]:
        return False
    if what != "link":
        return True
    host = value[8:].split("/")[0].split("?")[0].split("#")[0] if value.startswith("https://") else ""
    return host in own_hosts


def plain_letter(title, line, address, tag, lang, rtl, silent, stay):
    """The part a browser can show alone (declarative web push): the plain line only, never the words. address: whole, LynkOmni's own."""
    return {"web_push": R["plain"]["number"], "notification": {"title": title, "body": line, "navigate": address, "tag": tag, "lang": lang, "dir": "rtl" if rtl else "ltr", "silent": silent, "requireInteraction": stay}, "mutable": True}
