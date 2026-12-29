"""Device and browser access, and staff roles (PERMISSIONS UPDATE, owner 2026-12-08, master blueprint section 109).

The reference for ts/src/permissions.ts; contract/vectors/permissions.v1.json (tools/permissions_vectors.py) proves the two agree.
Everything comes from catalog/permissions.v1.json and, for the rights of each role, catalog/enterprise.v1.json."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "permissions.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
with open(os.path.join(ROOT, "catalog", "enterprise.v1.json"), encoding="utf-8") as _f:
    _ENT = json.load(_f)
KINDS = REG["kinds"]
BASE_ROLES = list(_ENT["roles"]["base"])
DEVICES = tuple(REG["devices"])


def decide(kind, device, screen=None, state="ask", where="browser"):
    """What happens when a feature needs an access.
    device: own, shared, customer or button_phone; screen: the protected screen it is on, if any; state: ask, allowed, blocked
    or not_on_device (what the device says); where: browser, android, ios or desktop.
    Returns one of: use (go ahead), card (show LynkOmni's card, then the system's question), instead (offer the other way),
    manager (a shared or customer device: the owner or a manager decides it in the device's settings), later (a protected screen:
    nothing is asked now)."""
    if kind not in KINDS:
        raise ValueError(f"{kind} is not an access in catalog/permissions.v1.json")
    if screen in REG["never_on"]:
        return "later"
    if device == "button_phone" or where not in KINDS[kind]["where"] or state == "not_on_device":
        return "instead"
    if state == "allowed":
        return "use"
    if state == "blocked":
        return "instead"
    if device in ("shared", "customer"):
        return "manager"
    return "card"


def place_says(state, error=0, acc_m=None, precise=True, background=False, scope="always"):
    """What a feature that needs a place says (MAP, when location is off).
    state: what the device says about location; error: 0 none, 1 not allowed, 2 no position, 3 too long; acc_m: how rough the
    position is; precise: the person allows the exact place; background and scope: a feature that goes on when the app is closed, and
    whether the person allowed that (always) or only while using the app (while_using)."""
    pl = REG["place"]
    if state == "not_on_device":
        return "not_on_device"
    if state == "blocked":
        return "blocked"
    if error == 1:
        return "switched_off" if state == "allowed" else "refused"
    if error == 2:
        return "switched_off"
    if error == 3 or acc_m is None:
        return "not_found" if state == "allowed" or error == 3 else "refused"
    if not precise:
        return "approximate_only"
    if acc_m > pl["rough_over_m"]:
        return "rough"
    return "only_while_open" if background and scope == "while_using" else "here"


def work_says(device_on, consent, on_shift, scope="always", app_open=True):
    """Whether a position may be kept while someone works, or the first thing that is missing (catalog at_work).
    device_on: the owner or a manager switched location on for this phone; scope: what the phone itself allows (always, while_using
    or none); app_open: the app is on the screen now."""
    if not device_on:
        return "device_off"
    if not consent:
        return "no_consent"
    if not on_shift:
        return "off_shift"
    if scope == "while_using":
        return "only_while_open" if app_open else "phone_refused"
    return "yes" if scope == "always" else "phone_refused"


def other_way(kind):
    return KINDS[kind]["instead"]


def rights(role, area):
    """A base role's rights in one area (catalog/enterprise.v1.json roles.base)."""
    return list(_ENT["roles"]["base"].get(role, {}).get(area, []))


def _own_base(role, area):
    return _ENT["roles"]["base"].get(role, {}).get(area, [])


def own_role_rights(role, area):
    """What an organisation's own role {base, perms} may do in an area: only what its base role still may."""
    base = _own_base(role["base"], area)
    return [p for p in base if p in (role["perms"].get(area) or [])]


def own_role_problems(role, taken=()):
    """Every problem at once with an own role {name, base, perms}: name, base, nothing, more, both (109.6, large organisations)."""
    O, out = REG["roles"]["own"], []
    name = (role.get("name") or "").strip()
    if not name or len(name) > O["name_letters"] or name.casefold() in {t.strip().casefold() for t in taken}: out.append("name")
    if role.get("base") not in O["base"]: return out + ["base"]
    perms = {a: list(v) for a, v in (role.get("perms") or {}).items() if v}
    if not perms: out.append("nothing")
    if any(p not in _own_base(role["base"], a) for a, v in perms.items() for p in v): out.append("more")
    if any(x in v and y in v for v in perms.values() for x, y in _ENT["roles"]["kept_apart"]): out.append("both")
    return out


def role_change(actor_id, actor_role, target_id, target_role, new_role, own=()):
    """None when the change may go ahead (after the step-up card), else the reason it may not. own: the ids of the organisation's own
    roles; whoever holds one changes nobody's role."""
    rr = REG["roles"]
    if (new_role not in BASE_ROLES and new_role not in own) or (target_role not in BASE_ROLES and target_role not in own):
        return "unknown_role"
    if actor_id == target_id:
        return "own_role"
    if actor_role not in rr["change_by"]:
        return "not_allowed"
    if (target_role == "owner" or new_role == "owner") and actor_role not in rr["owner_role_by"]:
        return "owner_only"
    if target_role == new_role:
        return "same_role"
    return None
