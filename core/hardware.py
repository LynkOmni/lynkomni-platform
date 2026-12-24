"""One page for all hardware (DRIVER UPDATE, master blueprint section 95; catalog/hardware.v1.json): who may change it, warnings before
a device stops, the morning check, plain mode, what a device can do, every script on paper, and a device kept in its own lane.
The reference for ts/src/hwrules.ts; shared cases contract/vectors/hardware.v1.json (python3 tools/hardware_vectors.py after a change).
The page itself runs on ts/src/hwlive.ts. Whole numbers only; nothing personal is read, kept or returned."""
import hashlib, json, os

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "hardware.v1.json"), encoding="utf-8") as _f:
    REGISTER = json.load(_f)
_W = REGISTER["warnings"]


def may_change(role):
    """Adding, moving, replacing and removing hardware (D38): the owner or a manager, never the person serving."""
    return role in REGISTER["may_change"]


def may_allow_again(role):
    """Hardware reported lost or stolen connects again only when the owner says so (D33)."""
    return role in REGISTER["may_allow_again"]


def warnings(readings, last_seen, now):
    """The early warnings of one device, most urgent first (D27). A reading the device does not give is never guessed."""
    out = []
    for w in _W["order"]:
        if w == "quiet":
            if now - last_seen > _W["quiet_hours"] * 3600: out.append(w)
            continue
        lim = _W["limits"][w]; v = readings.get(lim["reading"])
        if v is None: continue
        if ("at_most" in lim and v <= lim["at_most"]) or ("at_least" in lim and v >= lim["at_least"]): out.append(w)
    return out


def morning(devices, now):
    """The manager's one line at opening (D49): ready, or each device with what to fix first."""
    fix = []
    for d in devices:
        w = ["not_working"] if d.get("broken") else warnings(d["readings"], d["last_seen"], now)
        if w: fix.append({"id": d["id"], "fix": w[0]})
    return {"ready": not fix, "fix": fix}


def signature(settings):
    """The mark of a profile's content. The real signing key lives in secure hardware (ledger later item); this is the content check."""
    return hashlib.sha256(json.dumps(settings, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")).hexdigest()


def abilities(profile):
    """What a device can do (D45): its profile's settings when the signature matches (D34), otherwise plain mode (D8)."""
    if profile and profile.get("signature") == signature(profile["settings"]): return {"plain": False, **profile["settings"]}
    return {"plain": True, **REGISTER["profiles"]["plain"]}


def offers(can, ability):
    """May a screen offer this? Never something the device does not have."""
    return bool(can.get(ability))


def print_as(can, script):
    """Every language on paper (D46): text where the printer knows the script, a sharp picture where it does not."""
    return "text" if script in (can.get("scripts") or []) else "picture"


def lane(restarts, now):
    """A device that hangs (D44): restart it, or hand its work to the stand-in after too many restarts in the window."""
    recent = [t for t in restarts if now - t <= REGISTER["lane"]["window_s"]]
    return "stand_in" if len(recent) >= REGISTER["lane"]["restarts"] else "restart"


def problems():
    """What is wrong with the register (an empty list when it is sound)."""
    from core import drivers
    out = []
    roles = drivers.REGISTER["roles"]
    out += [f"{r}: no test" for r in roles if r not in REGISTER["tests"]] + [f"{r}: a test for no known role" for r in REGISTER["tests"] if r not in roles]
    out += [f"{w}: no limit" for w in _W["order"] if w != "quiet" and w not in _W["limits"]]
    if not set(REGISTER["may_allow_again"]) <= set(REGISTER["may_change"]): out.append("who may allow again must also be able to change")
    return out
